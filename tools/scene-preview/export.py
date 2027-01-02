"""Validate and export the complete packed AP2.1 B master with Blender 4.3.2."""
import gzip
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import sys

import bmesh
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree


def validate(mesh):
    bm = bmesh.new()
    bm.from_mesh(mesh)
    assert all(v.is_manifold for v in bm.verts)
    assert all(e.is_manifold and e.is_contiguous for e in bm.edges)
    assert len(bm.verts) - len(bm.edges) + len(bm.faces) == 2
    volume = bm.calc_volume(signed=True)
    assert 8.2 < volume < 8.3
    print('Evaluated volume:', volume, 'vertices:', len(bm.verts))
    bm.free()
    assert mesh.materials[0] and mesh.uv_layers['Rock047 UV']
    assert all(p.material_index == 0 and p.area > 0 for p in mesh.polygons)


def export_paths(scene, stone, out):
    # Test the clearance against actual evaluated geometry, including the lips.
    tree = BVHTree.FromObject(stone, bpy.context.evaluated_depsgraph_get())
    paths = []
    for name in ['V7', 'Return']:
        obj = scene.objects[name]
        spline = obj.data.splines[0]
        assert spline.use_cyclic_u and obj.active_material
        points = [obj.matrix_world @ p.co.xyz for p in spline.points]
        points.append(points[0])
        clearance = min(tree.find_nearest(a.lerp(b, i / 256))[3]
                        for a, b in zip(points, points[1:]) for i in range(256))
        print(name, 'minimum sampled clearance', clearance)
        assert clearance > obj.data.bevel_depth
        assert abs(obj.data.bevel_depth - .0035) < 1e-7
        paths.append([[round(x, 6) for x in p] for p in points])
    data = '[\n' + ''.join('  [\n' + ''.join('    ' + json.dumps(p) + ',\n' for p in path)
                           + '  ],\n' for path in paths) + ']'
    (out / 'paths.mjs').write_text('// Generated from the two closed Blender splines by export.py.\n'
                                  'export const paths = ' + data + ';\n', encoding='utf8')


def export_mesh(obj, target):
    graph = bpy.context.evaluated_depsgraph_get()
    result = obj.evaluated_get(graph).data
    validate(result)
    assert obj.matrix_world.is_identity
    result.calc_loop_triangles()
    positions = np.empty((len(result.vertices), 3), np.float32)
    result.vertices.foreach_get('co', positions.ravel())
    normals = np.empty((len(result.loops), 3), np.float32)
    result.corner_normals.foreach_get('vector', normals.ravel())
    assert np.allclose(np.linalg.norm(normals, axis=1), 1, atol=.001)
    uv = np.zeros((len(result.loops), 2), np.float32)
    result.uv_layers['Rock047 UV'].data.foreach_get('uv', uv.ravel())
    loop = np.empty(len(result.loops), np.int32)
    result.loops.foreach_get('vertex_index', loop)
    tri = np.empty((len(result.loop_triangles), 3), np.int32)
    result.loop_triangles.foreach_get('loops', tri.ravel())
    corners = tri.ravel()
    packed = np.zeros((len(corners), 16), np.uint8)
    assert np.abs(positions).max() < 1.09
    assert np.abs(uv).max() < 2.047
    packed[:, :6] = np.round(positions[loop[corners]] * 30000).astype('<i2').view(np.uint8)
    packed[:, 6:9] = np.round(normals[corners] * 127).astype(np.int8).view(np.uint8)
    packed[:, 10:14] = np.round(uv[corners] * 16000).astype('<i2').view(np.uint8)
    data, indices = np.unique(packed.view('V16').ravel(), return_inverse=True)
    count = len(data)
    index = indices.ravel()
    assert index.max() < count
    assert count <= 65536, 'Mesh exceeds the WebGL Uint16 format'
    index = index.astype('<u2')
    data = struct.pack('<II', count, len(index)) + data.tobytes() + index.tobytes()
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
stone = scene.objects['Slate B']
assert len([o for o in scene.objects if o.type == 'MESH']) == 1
assert len([i for i in bpy.data.images if i.packed_file]) >= 4
export_mesh(stone, out / 'slate.bin')
export_paths(scene, stone, out)
bake(out)
for name in ['slate.bin', 'slate.webp', 'surface.png', 'paths.mjs']:
    data = (out / name).read_bytes()
    print(name, len(data), hashlib.sha256(data).hexdigest())
