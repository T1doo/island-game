"""Builds the furniture kit: python tools/villa/build_kit.py [--sheet out.jpg name...]

Writes /tmp/villa/kit.glb (pack it with pack.mjs into public/villa/kit.glb) with the items the villas in
public/villa/*.json use (--all: every item), each with ambient occlusion in its vertex colours.
With --own foot it writes only the items of that building's own module (foot_items.py) to /tmp/villa/foot_kit.glb: a
building whose JSON names a `kit` loads that file next to the shared one.
With --sheet it renders the named items (or all) side by side instead, to look at them.
"""
import importlib
import json
import math
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

import core  # noqa: E402
import bath_items  # noqa: E402,F401
import decor  # noqa: E402,F401
import dining  # noqa: E402,F401
import furniture  # noqa: E402,F401
import kit  # noqa: E402
import piano  # noqa: E402,F401

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'villa')

# cosine-weighted directions for the ambient occlusion rays (z = along the normal)
_rs = np.random.RandomState(7)
_u, _v = _rs.rand(14), _rs.rand(14)
AO_DIRS = [(math.sqrt(u) * math.cos(2 * math.pi * v), math.sqrt(u) * math.sin(2 * math.pi * v), math.sqrt(1 - u)) for u, v in zip(_u, _v)]


def bake_ao(ob, reach=0.7, floor=True):
    """Per-corner ambient occlusion into the colour attribute: creases and undersides darken, the floor counts too."""
    me = ob.data
    n = len(me.vertices)
    co = np.empty(n * 3)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    polys = [tuple(p.vertices) for p in me.polygons]
    tree = BVHTree.FromPolygons([Vector(c) for c in co], polys, all_triangles=False, epsilon=0.0)
    normals = [Vector(cn.vector) for cn in me.corner_normals]
    attr = me.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
    cache = {}
    out = np.ones((len(me.loops), 4), np.float32)
    for li, loop in enumerate(me.loops):
        nrm = normals[li]
        key = (loop.vertex_index, round(nrm.x, 1), round(nrm.y, 1), round(nrm.z, 1))
        if key not in cache:
            p = Vector(co[loop.vertex_index]) + nrm * 0.004
            t = nrm.orthogonal().normalized()
            b = nrm.cross(t)
            occ = 0.0
            for (dx, dy, dz) in AO_DIRS:
                d = t * dx + b * dy + nrm * dz
                hit = tree.ray_cast(p, d, reach)
                dist = hit[3] if hit[0] is not None else None
                if floor and d.z < -0.05 and p.z > -0.01:        # Blender z is up: the floor
                    fd = p.z / -d.z
                    if fd < reach and (dist is None or fd < dist):
                        dist = fd
                if dist is not None:
                    occ += 1.0 - (max(dist, 0.0) / reach) ** 0.7
            cache[key] = 1.0 - 0.9 * occ / len(AO_DIRS)
        out[li, :3] = cache[key]
    # a picture is one large face whose corners sit in its frame: their shade would lie over all of it
    flat = [i for i, m in enumerate(me.materials) if m and m.name in kit.PICTURES]
    for p in me.polygons:
        if p.material_index in flat:
            out[p.loop_start:p.loop_start + p.loop_total, :3] = np.maximum(out[p.loop_start:p.loop_start + p.loop_total, :3], 0.93)
    attr.data.foreach_set('color', out.ravel())


def main():
    args = sys.argv[1:]
    t0 = time.time()
    core.reset_scene()
    own = args[args.index('--own') + 1] if '--own' in args else None
    shared = set(kit.ITEMS)
    if own or '--sheet' in args:
        for m in ([own] if own else ['foot', 'cafe', 'hotel', 'shore', 'e', 'mount', 'spring', 'study', 'star', 'teahill', 'pottery', 'village']):
            importlib.import_module(f'{m}_items')
        shared |= getattr(sys.modules[f'{own}_items'], 'SHARED', set()) if own else set()
    if '--sheet' in args:
        i = args.index('--sheet')
        return sheet(args[i + 1], args[i + 2:] or list(kit.ITEMS))
    # only what some villa uses goes into the download (--all keeps everything)
    used = set()
    for fn in os.listdir(OUT):
        if fn.endswith('.json'):
            used.update(it['n'] for it in json.load(open(os.path.join(OUT, fn))).get('items', []))
    names = [n for n in kit.ITEMS if n in used or '--all' in args or not used]
    if own:
        # `LOOSE` in the module: pieces the game itself places and moves, and nothing else; `ALSO`: such pieces beside those of the building
        names = getattr(sys.modules[f'{own}_items'], 'LOOSE', None) or [n for n in kit.ITEMS if n not in shared and (n in used or n in getattr(sys.modules[f'{own}_items'], 'ALSO', ()))]
    objs = []
    tris = 0
    for name in names:
        ob = kit.build(name).to_object()
        bake_ao(ob, floor=name not in kit.HANGING)
        objs.append(ob)
        tris += sum(len(p.vertices) - 2 for p in ob.data.polygons)
    tmp = os.environ.get('VILLA_TMP', '/tmp/villa')
    os.makedirs(tmp, exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=os.path.join(tmp, f'{own}_kit.glb' if own else 'kit.glb'), export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                              export_materials='EXPORT', export_image_format='NONE', export_normals=True, export_texcoords=True,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True,
                              export_cameras=False, export_lights=False, export_animations=False, export_extras=False)
    print(f'{len(objs)} items, {tris} triangles, {time.time() - t0:.1f}s')


def sheet(path, names, cols=None):
    cols = cols or min(len(names), 6)
    x = z = row_d = 0.0
    row_d0 = []
    placed = 0
    maxx = 0.0
    for name in names:
        k = kit.build(name)
        ob = k.to_object()
        xs = [v.x for v in k.V] or [0]
        zs = [v.z for v in k.V] or [0]
        ys = [v.y for v in k.V] or [0]
        w, d = max(xs) - min(xs), max(zs) - min(zs)
        ob.location = (x - min(xs), -(z - max(zs)), -min(min(ys), 0))
        x += w + 0.5
        row_d = max(row_d, d)
        if not row_d0 or placed < cols:
            row_d0[:] = [max(row_d0[0] if row_d0 else 0, d)]
        maxx = max(maxx, x)
        placed += 1
        if placed % cols == 0:
            x = 0.0
            z -= row_d + 1.2
            row_d = 0.0
    g = core.Geo('floor')
    g.box(-30, -0.02, -40, 40, 0, 30, 'plaster')
    g.to_object()
    core.sky_world(0.25, sun_elev=48, sun_rot=200)
    for m in bpy.data.materials:
        if m.name.startswith('glow'):
            m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 2.0
    z0, z1 = z - (row_d if placed % cols else 0), row_d0[0]
    cz = (z0 + z1) / 2
    span = max(maxx, (z1 - z0) * 1.6) + 0.5
    core.render(path, (maxx / 2 + span * 0.12, span * 0.5 + 0.6, z1 + span * 0.62), (maxx / 2, 0.35, cz), lens=36, res=(1400, 900), samples=24, exposure=-1.1)
    print('sheet', path)


if __name__ == '__main__':
    main()
