"""Builds one villa: python tools/villa/build_villa.py a [--preview dir] [--no-bake]

Outputs public/villa/<name>.glb (+ .json, lightmaps, probe volume). Needs ASSET_CACHE with the ambientCG materials
(node tools/villa/fetch.mjs) and, for the final GLB, `node tools/villa/pack.mjs`.
"""
import importlib
import json
import math
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402

import core  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'villa')
LM_SIZE = 2048


def expand_items(v):
    """Kit items bring their own collision boxes, seats, lamps, screens and switches: put them in villa space."""
    import bath_items  # noqa: F401
    import decor  # noqa: F401
    import dining  # noqa: F401
    import furniture  # noqa: F401
    import kit
    import piano  # noqa: F401
    built = {}
    c = v.col
    tvs, switches = [], []
    for it in c.items:
        name = it['n']
        if name not in built:
            built[name] = kit.build(name)
        k = built[name]
        x, y, z = it['p']
        cs, sn = math.cos(it['r']), math.sin(it['r'])

        def tw(px, py, pz):
            return (x + px * cs + pz * sn, y + py, z - px * sn + pz * cs)
        for b in k.cols:
            pts = [tw(px, 0, pz) for px in (b[0], b[3]) for pz in (b[2], b[5])]
            c.box(min(p[0] for p in pts), y + b[1], min(p[2] for p in pts), max(p[0] for p in pts), y + b[4], max(p[2] for p in pts), cam=bool(b[6] & 1), clear=bool(b[6] & 4))
        for (kind, sx, sy, sz, yaw, label) in k.seats:
            p = tw(sx, sy, sz)
            c.seats.append(dict(k=kind, p=[round(q, 3) for q in p], r=round(math.radians(yaw) + it['r'], 4), f=round(y, 3), **({'label': label} if label else {})))
        for (lx, ly, lz, power, color, radius) in k.lamps:
            c.lamps.append(dict(p=[round(q, 3) for q in tw(lx, ly, lz)], power=power, color=list(color), radius=radius))
        for (tx, ty, tz, w, h) in k.tvs:
            tvs.append(dict(p=[round(q, 3) for q in tw(tx, ty, tz)], r=it['r'], w=w, h=h))
        for (sx, sy, sz) in k.switches:
            switches.append(dict(p=[round(q, 3) for q in tw(sx, sy, sz)]))
    if tvs:
        c.extra['tvs'] = tvs
    if switches:
        c.extra['switches'] = switches
    return built


def place_items(v, built):
    """Stand the furniture in the Blender scene (shadows and bounce light in the bake, previews)."""
    objs = []
    meshes = {}
    for it in v.col.items:
        name = it['n']
        if name not in meshes:
            ob = built[name].to_object()
            meshes[name] = ob.data
            bpy.data.objects.remove(ob)
        ob = bpy.data.objects.new(name, meshes[name])
        ob.location = core.B(it['p'])
        ob.rotation_euler = (0, 0, it['r'])
        bpy.context.scene.collection.objects.link(ob)
        objs.append(ob)
    return objs


def main():
    name = sys.argv[1]
    args = sys.argv[2:]
    preview = args[args.index('--preview') + 1] if '--preview' in args else None
    t0 = time.time()
    core.reset_scene()
    mod = importlib.import_module(f'villa_{name}')
    v = mod.build()
    built = expand_items(v)
    density = core.pack_lightmap(v.shell, LM_SIZE)
    print(f'shell faces {len(v.shell.faces)}, trim {len(v.trim.faces)}, glass {len(v.glass.faces)}, doors {len(v.doors)}; lightmap {density:.1f} texels/m')
    print('hidden faces: %d removed, %d trimmed' % core.drop_buried(v.shell))
    objs = {'shell': v.shell.to_object(), 'trim': v.trim.to_object(), 'glass': v.glass.to_object()}
    door_objs = [g.to_object() for g, _ in v.doors]
    print(f'geometry {time.time() - t0:.1f}s')
    if preview:
        import previews
        place_items(v, built)
        previews.run(name, v, objs, door_objs, preview, [a for a in args if a.startswith('shot=')])
        return
    os.makedirs(OUT, exist_ok=True)
    tmp = os.environ.get('VILLA_TMP', '/tmp/villa')
    os.makedirs(tmp, exist_ok=True)
    export_glb(os.path.join(tmp, f'{name}.glb'), [o for o in objs.values() if o] + door_objs)
    c = v.col
    extra = dict(c.extra)
    if '--bake' in args:
        import bake
        size = int(args[args.index('--size') + 1]) if '--size' in args else LM_SIZE
        samples = int(args[args.index('--samples') + 1]) if '--samples' in args else 64
        if size != LM_SIZE:
            print('note: baking at', size, '(the atlas was packed for', LM_SIZE, ')')
        place_items(v, built)
        bake.see_through()
        bake.see_through(getattr(mod, 'SHADES', ()))        # lanterns closed all round
        for o in [objs['glass']] + [o for o, (g, meta) in zip(door_objs, v.doors) if meta.get('type') == 'slide']:
            if o:
                o.hide_render = True
        sky, lamp = bake.lightmaps(objs['shell'], c.lamps, size, samples, OUT, name, v.shell.lm_rects if size == LM_SIZE else None)
        extra['lightmaps'] = True
        extra['probe'] = bake.probes(v, sky, lamp, c.lamps, OUT, name, mod.PROBE_BOUNDS)
    else:
        old = os.path.join(OUT, f'{name}.json')
        if os.path.exists(old):          # geometry-only rebuild: keep pointing at the light that was baked before
            prev = json.load(open(old))
            for key in ('lightmaps', 'probe'):
                if key in prev:
                    extra[key] = prev[key]
    data = dict(name=name, boxes=c.boxes, ramps=c.ramps, cyls=c.cyls, pools=c.pools, lamps=[dict(p=l['p']) for l in c.lamps], seats=c.seats, items=c.items,
                doors=[dict(node=g.name, **meta) for g, meta in v.doors], **extra)
    with open(os.path.join(OUT, f'{name}.json'), 'w') as f:
        json.dump(data, f, separators=(',', ':'))
    import far
    far.build(name, v, built, os.path.join(tmp, f'{name}_lod.glb'))          # reads the light that was just baked, so it comes last
    print(f'exported in {time.time() - t0:.1f}s: {len(c.boxes)} boxes, {len(c.items)} items, {len(c.lamps)} lamps, {len(c.seats)} seats')


def export_glb(path, objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                              export_materials='EXPORT', export_image_format='NONE', export_normals=True, export_texcoords=True, export_cameras=False,
                              export_lights=False, export_animations=False, export_extras=False)


if __name__ == '__main__':
    main()
