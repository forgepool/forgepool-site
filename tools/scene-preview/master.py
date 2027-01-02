"""Build AP2.1 B from the packed AP2 file. Blender 4.3.2, world Z up."""
from pathlib import Path
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector, noise


EXTENT = 1.011
DEPTH = .021
HALF_WIDTH = .007
SOURCE = EXTENT - .010


def face(axis, sign, vertical, horizontal):
    """Cut through the perimeter or terminate inside the adjoining slot."""
    u, v = [i for i in range(3) if i != axis]
    for i, j, lines in [(u, v, vertical), (v, u, horizontal)]:
        for line in lines:
            c, a, b = line if isinstance(line, tuple) else (line, -EXTENT, EXTENT)
            box = np.zeros((3, 2))
            box[axis] = sorted([sign * EXTENT, sign * (EXTENT - DEPTH)])
            box[i] = [c - HALF_WIDTH, c + HALF_WIDTH]
            box[j] = [max(-EXTENT, a - HALF_WIDTH), min(EXTENT, b + HALF_WIDTH)]
            yield box


def slots():
    # Coordinates are world X/Z on front and back, Y/Z on sides, X/Y on caps.
    e = EXTENT
    yield from face(1, -1, [-.55, -.22, .33],
                    [-.31, (.1, -e, -.55), (.4, -.22, .33), (.17, .33, e)])
    yield from face(0, 1, [-.24, .43],
                    [-.31, (.17, -e, -.24), (.12, -.24, .43), (.03, .43, e)])
    yield from face(2, -1, [(-.55, -e, -.24), (-.22, -e, -.24), (-.33, -.24, e), .33],
                    [-.24, (.34, -e, .33), (.43, .33, e)])
    yield from face(1, 1, [-.33, .33],
                    [(.03, -e, -.33), (.4, -.33, .33), (.03, .33, e),
                     (-.31, -.33, e), (-.54, -e, -.33)])
    yield from face(0, -1, [-.24, .34],
                    [(.1, -e, .34), (-.31, -e, -.24), (.03, .34, e), (-.54, .34, e)])
    yield from face(2, 1, [(-.55, -e, -.24), (-.22, -e, .43), .33, (-.33, .34, e)],
                    [(-.24, -e, -.22), (-.24, .33, e), (.34, -e, -.22), (.43, -.22, e)])


def cut_block():
    # Partition only at cutter boundaries. Each transition between stone and
    # air contributes one oriented quad, including at crossed cuts and corners.
    cuts = np.array(list(slots()))
    axes = [np.unique(np.round(cuts[:, i, :], 6)) for i in range(3)]
    grid = np.ix_(*[(a[:-1] + a[1:]) / 2 for a in axes])
    solid = np.ones(tuple(len(a) - 1 for a in axes), bool)
    for box in cuts:
        inside = [(x > lo) & (x < hi) for x, (lo, hi) in zip(grid, box)]
        solid &= ~(inside[0] & inside[1] & inside[2])

    vertices, faces = {}, []
    for axis in range(3):
        border = [(0, 0)] * 3
        border[axis] = (1, 1)
        delta = np.diff(np.pad(solid.astype(int), border), axis=axis)
        for p in np.argwhere(delta):
            ids = []
            for a, b in [(0, 0), (1, 0), (1, 1), (0, 1)]:
                q = p + np.roll([0, a, b], axis)
                xyz = tuple(x[i] for x, i in zip(axes, q))
                ids.append(vertices.setdefault(xyz, len(vertices)))
            faces.append(ids if delta[tuple(p)] < 0 else ids[::-1])
    mesh = bpy.data.meshes.new('Rock047 cut block')
    mesh.from_pydata(list(vertices), [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.dissolve_limit(bm, angle_limit=.0001, verts=list(bm.verts), edges=list(bm.edges))
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def plate_maps(objects):
    """Recover the affine Rock047 projection from each AP2 outer plane."""
    maps = {}
    for obj in objects:
        if not obj.name.startswith('Stone'):
            continue
        axis = max(range(3), key=lambda a: abs(obj.location[a]))
        sign = int(np.sign(obj.location[axis]))
        poly = max(obj.data.polygons, key=lambda p: p.normal[axis] * sign)
        xy = [i for i in range(3) if i != axis]
        pts = np.array([list(obj.location + obj.data.vertices[v].co) for v in poly.vertices])[:, xy]
        uv = [list(obj.data.uv_layers.active.data[i].uv) for i in poly.loop_indices]
        transform = np.linalg.lstsq(np.c_[pts, np.ones(len(pts))], uv, rcond=None)[0]
        maps.setdefault((axis, sign), []).append((pts.min(0), pts.max(0), transform))
    return maps


def map_stone(mesh, maps):
    uv = mesh.uv_layers.new(name='Rock047 UV')
    mesh.update()
    for poly in mesh.polygons:
        n = np.array(poly.normal)
        axis = np.argmax(abs(n))
        xy = [i for i in range(3) if i != axis]
        center = np.array(poly.center)[xy]
        choices = maps[axis, int(np.sign(n[axis]))]
        _, _, mat = min(choices, key=lambda m: np.linalg.norm(center - np.clip(center, m[0], m[1])))
        # Stagger the scan origins on the three formerly undivided planes.
        offset = np.zeros(2)
        if len(choices) == 1:
            offset = np.mod(np.floor(center * 5) * [.173, .237], .46) - .23
        for i in poly.loop_indices:
            p = np.array(mesh.vertices[mesh.loops[i].vertex_index].co)[xy]
            uv.data[i].uv = np.r_[p, 1] @ mat + offset


def weather(obj):
    # Split long spans after beveling. One continuous 3D displacement field
    # keeps adjacent lips welded, even where three faces meet.
    bevel = obj.modifiers.new('Slot lips and perimeter', 'BEVEL')
    bevel.width = .0054
    bevel.segments = 3
    bevel.limit_method = 'ANGLE'
    graph = bpy.context.evaluated_depsgraph_get()
    bm = bmesh.new()
    bm.from_mesh(obj.evaluated_get(graph).data)
    obj.modifiers.clear()
    for axis in range(3):
        direction = np.eye(3)[axis]
        for x in np.linspace(-.956, .956, 23):
            if any(abs(v.co[axis] - x) < .003 for v in bm.verts):
                continue
            bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces],
                                   plane_co=x * direction, plane_no=direction, dist=.00001)
    for v in bm.verts:
        p = v.co.copy()
        # Flare the two upright slots and their matching cap cuts. A smooth
        # deformation avoids narrow slivers where different cutter widths meet.
        for axis, center in [(0, -.22), (1, .43)]:
            delta = p[axis] - center
            v.co[axis] += .55 * delta * np.exp(-(delta / .017) ** 2)
        for i in range(3):
            # Limit lateral movement at slots so the recessed source stays clear.
            amplitude = .0028 if abs(p[i]) > .98 else .0012
            v.co[i] += amplitude * noise.noise(p * 9 + Vector((i * 13, 0, 0)), noise_basis='PERLIN_NEW')
    bm.normal_update()
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    obj.modifiers.new('Preserve slate planes', 'WEIGHTED_NORMAL')


def add_paths(scene, material):
    r = SOURCE
    paths = {
        'V7': [(-.22, -r, r), (-.22, -r, -.31), (r, -r, -.31), (r, .43, -.31),
               (r, .43, r), (-.22, .43, r)],
        'Return': [(.33, r, -r), (.33, .34, -r), (-r, .34, -r), (-r, .34, .03),
                   (-r, r, .03), (-.33, r, .03), (-.33, r, .4), (.33, r, .4)],
    }
    collection = bpy.data.collections.new('B • recessed paths')
    scene.collection.children.link(collection)
    for name, points in paths.items():
        curve = bpy.data.curves.new(name, 'CURVE')
        curve.dimensions = '3D'
        curve.bevel_depth = .0035
        spline = curve.splines.new('POLY')
        spline.points.add(len(points) - 1)
        for p, xyz in zip(spline.points, points):
            p.co = (*xyz, 1)
        spline.use_cyclic_u = True
        curve.materials.append(material)
        collection.objects.link(bpy.data.objects.new(name, curve))


def build():
    scene = bpy.context.scene
    objects = list(scene.objects)
    maps = plate_maps(objects)
    stone = scene.objects['Stone front 00'].active_material
    emitter = next(o.active_material for o in objects if o.name.startswith('Cyan channel'))
    for obj in objects:
        if obj.type in ('MESH', 'CURVE'):
            bpy.data.objects.remove(obj, do_unlink=True)
    mesh = cut_block()
    obj = bpy.data.objects.new('Slate B', mesh)
    scene.collection.objects.link(obj)
    mesh.materials.append(stone)
    map_stone(mesh, maps)
    weather(obj)
    add_paths(scene, emitter)
    bpy.context.view_layer.update()
    out = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
    out.mkdir(parents=True, exist_ok=True)
    target = out / 'ForgePool-AP2.1-B.blend'
    if target.exists():
        raise FileExistsError(target)
    bpy.ops.wm.save_as_mainfile(filepath=str(target), copy=True)


build()
