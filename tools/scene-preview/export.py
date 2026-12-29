"""Blender 4.3.2, invoked on a fresh C.1 file. Write only to a separate directory."""
import gzip
import hashlib
from pathlib import Path
import struct
import subprocess
import sys

import bmesh
import bpy
import numpy as np


def prepare_plate(obj):
    # The C.1 face plane sits at 1.011. Let the perimeter meet its
    # neighbour inside the bevel. Leave internal joints at their original width.
    mesh = obj.data
    weights = mesh.attributes.new('bevel_weight_edge', 'FLOAT', 'EDGE')
    for vertex in mesh.vertices:
        for axis in range(3):
            value = vertex.co[axis] + obj.location[axis]
            if abs(abs(value) - .994) < .0001:
                vertex.co[axis] += .013 * np.sign(value)
    for edge in mesh.edges:
        ends = [mesh.vertices[i].co + obj.location for i in edge.vertices]
        perimeter = any(abs(abs(a) - 1.007) < .0001 and abs(a - b) < .0001
                        for a, b in zip(*ends))
        weights.data[edge.index].value = .42 if perimeter else 1
    obj.modifiers[0].limit_method = 'WEIGHT'
    mesh.update()


def validate(obj):
    mesh = bmesh.new()
    mesh.from_mesh(obj.data)
    assert obj.active_material and obj.data.uv_layers.active
    assert all(edge.is_manifold for edge in mesh.edges)
    assert mesh.calc_volume() > 0
    mesh.free()


def plate_mesh(obj, graph, core):
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(graph),
                                           preserve_all_data_layers=True, depsgraph=graph)
    copy = bpy.data.objects.new('Export', mesh)
    bpy.context.scene.collection.objects.link(copy)
    copy.matrix_world = obj.matrix_world
    if not core:
        reduce = copy.modifiers.new('Reduce evaluated triangles', 'DECIMATE')
        reduce.ratio = .055
        reduce.use_collapse_triangulate = True
    graph.update()
    result = copy.evaluated_get(graph).data
    result.calc_loop_triangles()
    positions = np.empty((len(result.vertices), 3), np.float32)
    result.vertices.foreach_get('co', positions.ravel())
    matrix = np.array(copy.matrix_world.to_3x3())
    positions = positions @ matrix.T + np.array(copy.location)
    normals = np.empty((len(result.loops), 3), np.float32)
    result.corner_normals.foreach_get('vector', normals.ravel())
    normals = normals @ matrix.T
    uv = np.zeros((len(result.loops), 2), np.float32)
    if not core:
        result.uv_layers['Rock047 UV'].data.foreach_get('uv', uv.ravel())
    loop = np.empty(len(result.loops), np.int32)
    result.loops.foreach_get('vertex_index', loop)
    tri = np.empty((len(result.loop_triangles), 3), np.int32)
    result.loop_triangles.foreach_get('loops', tri.ravel())
    if not core:
        # Only discard triangles wholly within the convex core's flat interior.
        inside = (np.abs(positions) < .9874).all(axis=1)
        flat = (np.abs(positions) < .9634).sum(axis=1) >= 2
        tri = tri[~(inside & flat)[loop[tri]].all(axis=1)]
    corners = tri.ravel()
    packed = np.zeros((len(corners), 16), np.uint8)
    assert np.abs(positions).max() < 1.09
    assert np.abs(uv).max() < 2.047
    packed[:, :6] = np.round(positions[loop[corners]] * 30000).astype('<i2').view(np.uint8)
    packed[:, 6:9] = np.round(normals[corners] * 127).astype(np.int8).view(np.uint8)
    packed[:, 9] = int(core)
    packed[:, 10:14] = np.round(uv[corners] * 16000).astype('<i2').view(np.uint8)
    data, indices = np.unique(packed.view('V16').ravel(), return_inverse=True)
    bpy.data.objects.remove(copy, do_unlink=True)
    bpy.data.meshes.remove(mesh)
    return data, indices.ravel()


def export_mesh(objects, target):
    graph = bpy.context.evaluated_depsgraph_get()
    vertices, indices = [], []
    count = 0
    for obj in objects:
        data, index = plate_mesh(obj, graph, obj.name == 'Monolithic core')
        vertices.append(data.tobytes())
        indices.append(index + count)
        count += len(data)
    index = np.concatenate(indices)
    assert index.max() < count
    assert count <= 65536, 'Mesh exceeds the WebGL Uint16 format'
    index = index.astype('<u2')
    data = struct.pack('<II', count, len(index)) + b''.join(vertices) + index.tobytes()
    target.write_bytes(gzip.compress(data, mtime=0))
    print('Vertices, triangles, last index:', count, len(index) // 3, index.max())


def bake(out):
    material = next(m for m in bpy.data.materials if 'Rock047' in m.name)
    nodes = material.node_tree.nodes
    ramp = nodes['ForgePool petrol tonal range'].color_ramp.elements

    def pixels(channel):
        image = nodes[channel].image
        data = np.empty((2048, 2048, 4), np.float32)
        image.pixels.foreach_get(data.ravel())
        return data[::-1].reshape(1024, 2, 1024, 2, 4).mean((1, 3))

    def encode(name, rgb, options):
        data = np.clip(np.round(rgb * 255), 0, 255).astype('u1')
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo',
                        '-pix_fmt', 'rgb24', '-s', '1024x1024', '-i', 'pipe:0',
                        *options, str(out / name)], input=data.tobytes(), check=True)

    luma = pixels('Color')[:, :, :3] @ np.array([.2126, .7152, .0722])
    base = np.stack([np.interp(luma, [e.position for e in ramp],
                               [e.color[i] for e in ramp]) for i in range(3)], axis=-1)
    srgb = np.where(base <= .0031308, 12.92 * base, 1.055 * base ** (1 / 2.4) - .055)
    encode('slate.webp', srgb, ['-c:v', 'libwebp', '-quality', '95', '-compression_level', '5'])
    height = pixels('Displacement')[:, :, 0]
    slope = .72 * (pixels('NormalGL')[:, :, :2] * 2 - 1)
    for channel, scale in enumerate([-.625, .375]):
        axis = 1 - channel
        gradient = (np.roll(height, -1, axis) - np.roll(height, 1, axis)) * .5
        slope[:, :, channel] += gradient * 1024 * .028 * .28 * scale
    normal = slope / np.sqrt(1 + np.sum(slope * slope, axis=2, keepdims=True))
    packed = np.concatenate([normal * .5 + .5, pixels('Roughness')[:, :, :1]], axis=2)
    encode('surface.png', packed, ['-vf', 'scale=768:768:flags=lanczos', '-compression_level', '9'])


if '--' not in sys.argv or len(sys.argv) != sys.argv.index('--') + 2:
    raise ValueError('Pass one output directory after --')
out = Path(sys.argv[-1]).resolve()
out.mkdir(parents=True, exist_ok=True)
scene = bpy.context.scene
scene.frame_set(96)
objects = [obj for obj in scene.objects if obj.type == 'MESH']
assert len(objects) == 33
for obj in objects:
    validate(obj)
    if obj.name.startswith('Stone'):
        prepare_plate(obj)
channels = [obj for obj in scene.objects if obj.name.startswith('Cyan channel')]
assert len(channels) == 4
for curve in channels:
    curve.data.bevel_depth = .0035
    nodes = curve.active_material.node_tree.nodes
    emitter = next(node for node in nodes if node.type == 'EMISSION')
    emitter.inputs['Strength'].default_value = 1.95
    emitter.inputs['Color'].default_value = [
        ((value / 255 + .055) / 1.055) ** 2.4 for value in (46, 150, 210)
    ] + [1]
bpy.context.view_layer.update()
for image in bpy.data.images:
    if image.source == 'FILE' and image.filepath and not image.packed_file:
        image.pack()
bpy.ops.wm.save_as_mainfile(filepath=str(out / 'ForgePool-AP2.blend'), copy=True)
export_mesh(objects, out / 'slate.bin')
bake(out)
for name in ['slate.bin', 'slate.webp', 'surface.png']:
    data = (out / name).read_bytes()
    print(name, len(data), hashlib.sha256(data).hexdigest())
