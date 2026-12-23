"""Builds public/models/held.glb: everything the player holds, eats, catches or wears, with baked textures.

Run:  python tools/held/build.py                 the whole pack (about ten minutes), then: node tools/held/pack.mjs
      python tools/held/build.py pals             what the dog and the cat wear and the eye patch (public/models/pals.glb), after: node tools/fauna/skins.mjs
      python tools/held/build.py finds            what lies in the later chests (public/models/finds.glb); its pictures: build.py icons hatExplorer ...
      HELD_SIZE=1024 python tools/held/build.py lamp    the hand lantern (public/models/lamp.glb), seven minutes; its picture: build.py icons lantern
      python tools/held/build.py catch            roasting stick, fish bones, what the trading boat sells to wear (public/models/catch.glb)
      python tools/held/build.py music            guitar, ukulele, their stands, marimba, steel pan and mallets (public/models/music.glb; src/game/music)
      HELD_MODULES=strings,court python tools/held/build.py court    flute, harmonica, erhu, pipa, bronze bells and what they stand on (public/models/court.glb)
      python tools/held/build.py look banana rod  renders of single items to shots/held/ (seconds), nothing is written to public/
      python tools/held/build.py icons [id...]    the pictures for the hotbar, the bag and the found card, also collected by pack.mjs
Needs `pip install bpy numpy`.
"""
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *  # noqa: E402,F403
import lib  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = os.environ.get('HELD_OUT', '/tmp/held'); os.makedirs(OUT, exist_ok=True)
SIZE = int(os.environ.get('HELD_SIZE', 2048))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'AUTO'; sc.view_settings.view_transform = 'Standard'

MODULES = tuple(os.environ.get('HELD_MODULES', 'food,tackle,fish,climb,air,wear,pals,finds,catch,lamp,strings,tuned,court').split(','))          # HELD_MODULES=food,wear,finds: only these, when working on a few things
for name in MODULES:
    if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), name + '.py')): __import__(name).build()


def realise(node, atlas, density, angle, out, parent=None):
    """Objects for a node and everything below it."""
    ob = to_object(node, density) if node.parts else bpy.data.objects.new(node.name, None)
    if not node.parts: sc.collection.objects.link(ob)
    else:
        bpy.context.view_layer.objects.active = ob; bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle), keep_sharp_edges=False)
    ob.name = node.name; ob['only'] = node.only or ''; ob['atlas'] = atlas; ob['apart'] = node.apart
    for k, v in node.extras.items(): ob[k] = v
    if parent: ob.parent = parent
    ob.matrix_local = blender_matrix(node.M); out.append(ob)
    for name, M4 in node.dots:
        e = bpy.data.objects.new(f'{node.name}__at_{name}', None); sc.collection.objects.link(e); e.parent = ob; e.matrix_local = blender_matrix(M4); out.append(e)
    for k in node.kids: realise(k, atlas, density, angle, out, ob)
    return ob


SKY = ((0.35, 0.3, 0.22), (0.95, 0.95, 0.9), (0.35, 0.6, 1.0), 0.9)          # ground, horizon, zenith, strength


def stage(size, at, dist, yaw, pitch, name, w=900, h=700, samples=48, alpha=False, lens=60):
    """Small studio: sky light, a warm sun, a camera on a circle round the thing."""
    for o in list(sc.objects):
        if o.get('stage'): bpy.data.objects.remove(o)
    if not sc.world:
        sc.world = bpy.data.worlds.new('W'); sc.world.use_nodes = True; t = sc.world.node_tree; bg = t.nodes.get('Background') or t.nodes.new('ShaderNodeBackground')
        g = t.nodes.new('ShaderNodeTexGradient'); c = t.nodes.new('ShaderNodeTexCoord'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, math.pi / 2, 0); r = t.nodes.new('ShaderNodeValToRGB')
        t.links.new(c.outputs['Generated'], mp.inputs[0]); t.links.new(mp.outputs[0], g.inputs[0]); t.links.new(g.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], bg.inputs[0])
        e = r.color_ramp.elements; e[0].position = 0.35; e[0].color = (*SKY[0], 1); e[1].position = 0.75; e[1].color = (*SKY[2], 1); m = e.new(0.52); m.color = (*SKY[1], 1); bg.inputs[1].default_value = SKY[3]
        if not any(n.type == 'OUTPUT_WORLD' for n in t.nodes): o = t.nodes.new('ShaderNodeOutputWorld'); t.links.new(bg.outputs[0], o.inputs[0])
    from mathutils import Vector
    C = Vector((at[0], -at[2], at[1])); d = Vector((math.sin(yaw) * math.cos(pitch), -math.cos(yaw) * math.cos(pitch), math.sin(pitch)))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam['stage'] = 1; sc.collection.objects.link(cam); cam.location = C + d * dist; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = lens; cam.data.clip_start = 0.001; sc.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun['stage'] = 1; sun.data.energy = 3.2; sun.data.angle = 0.05; sun.data.color = (1, 0.95, 0.86); sc.collection.objects.link(sun); sun.rotation_euler = (0.75, 0.25, yaw + 0.6)
    sc.render.resolution_x, sc.render.resolution_y = w, h; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.render.film_transparent = alpha; sc.render.image_settings.color_mode = 'RGBA' if alpha else 'RGB'; sc.render.filepath = name; bpy.ops.render.render(write_still=True)


def bounds(objs):
    p = []
    for o in objs:
        if o.type == 'MESH':
            m = np.array(o.matrix_world); v = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', v); v = v.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]; p.append([v.min(0), v.max(0)])
    p = np.array(p); a, b = p[:, 0].min(0), p[:, 1].max(0); return v3(a[0], a[2], -b[1]), v3(b[0], b[2], -a[1])


args = sys.argv[1:]
if args and args[0] == 'look':
    os.makedirs(os.path.join(ROOT, 'shots', 'held'), exist_ok=True); yaw = float(os.environ.get('YAW', 0.6)); pitch = float(os.environ.get('PITCH', 0.35)); zoom = float(os.environ.get('ZOOM', 1)); px = int(os.environ.get('PX', 700))
    for name in args[1:]:
        for o in list(sc.objects): bpy.data.objects.remove(o)
        it = next(i for i in ITEMS if i.name == name); obs = []; realise(it, it.atlas, 1, it.angle, obs); bpy.context.view_layer.update(); a, b = bounds(obs); size = float(np.linalg.norm(b - a))
        c = (a + b) / 2 + np.array([float(x) for x in os.environ.get('SHIFT', '0,0,0').split(',')])
        t0 = time.time(); stage(size, c, size * 1.75 / zoom, yaw, pitch, os.path.join(ROOT, 'shots', 'held', name + os.environ.get('TAG', '') + '.png'), px, px, int(os.environ.get('SPP', 24)))
        tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in obs if o.type == 'MESH'); print('LOOK', name, tris, 'tris', [round(float(x), 3) for x in b - a], round(time.time() - t0, 1), 's', flush=True)
    sys.exit()


# ---------------------------------------------------------------- icons
if args and args[0] == 'icons':
    import json
    import mats as M
    SKY = ((0.55, 0.42, 0.28), (1.0, 0.97, 0.90), (0.92, 0.96, 1.0), 1.25)
    ICONS = {'ropegun': ('ropegun', -2.2, 0.16, 1.0), 'piton': ('piton', 0.75, 0.35, 1.0), 'glider': ('glider', 0.35, -0.12, 1.12), 'jetpack': ('jetpack', 3.55, 0.12, 1.05), 'gloves': ('gloves', 0.0, 0.12, 1.12), 'map': ('map', 0.0, 0.85, 1.12), 'coin': ('coins3', 0.4, 0.42, 1.15), 'hatPirate': ('hatPirate', 0.35, 0.14, 1.15), 'crown': ('crown', 0.25, 0.22, 1.1), 'lei': ('lei', 0.0, 0.75, 1.1), 'necklace': ('necklace', 0.0, 0.55, 1.1), 'shades': ('shades', 0.4, 0.12, 1.2), 'flower': ('flower', 1.1, 0.1, 1.05), 'eyepatch': ('eyepatch', 0.5, 0.16, 1.15),
             'hatExplorer': ('hatExplorer', 0.45, 0.22, 1.1), 'featherBand': ('featherBand', 0.25, 0.14, 1.0), 'goggles': ('goggles', 0.40, 0.18, 1.1), 'toothNecklace': ('toothNecklace', 0.0, 0.55, 1.1), 'fins': ('fins', 0.0, 0.85, 1.1),
             'keepWatch': ('keepWatch', 0.15, 0.85, 1.0), 'keepLog': ('keepLog', 0.45, 0.70, 1.05), 'keepBottle': ('keepBottle', 0.25, 0.22, 1.0), 'keepCrystal': ('keepCrystal', 0.35, 0.28, 1.05), 'keepWhistle': ('keepWhistle', 0.2, 0.85, 1.05),
             'keepBell': ('keepBell', 0.3, 0.16, 1.0), 'keepLadle': ('keepLadle', 0.15, 0.38, 1.0), 'keepSpyglass': ('keepSpyglass', 0.25, 0.30, 1.0), 'keepLantern': ('keepLantern', 0.35, 0.18, 1.0), 'lantern': ('lantern', 0.42, 0.16, 1.0),
             'hatDouli': ('hatDouli', 0.35, 0.24, 1.15), 'scarfIndigo': ('scarfIndigo', 0.35, 0.22, 1.1), 'glassesRound': ('glassesRound', 0.4, 0.14, 1.2), 'pinCamellia': ('pinCamellia', 1.1, 0.1, 1.1), 'coconut': ('coconut', 0.5, 0.3, 1.0), 'banana': ('banana', 0.6, 0.15, 1.1),
             **{i.name: (i.name, 0.12, 0.10, 1.25) for i in ITEMS if i.name.startswith('fish_')}}
    os.makedirs(os.path.join(OUT, 'icons'), exist_ok=True); from wear import coin_geo; pile = item('coins3', 'none'); coin = M.painted('coin', 'coin_h', 0.16, 0.0016, None, 1.0)
    for k in range(5): pile.add(coin_geo(), coin, T(0.0025 * math.sin(k * 3), 0.0032 + 0.0066 * k, 0.002 * math.cos(k * 5)) @ RY(k * 1.3))
    for k in range(2): pile.add(coin_geo(), coin, T(0.060 + 0.001 * k, 0.0032 + 0.0066 * k, 0.020) @ RY(k + 0.5))
    pile.add(coin_geo(), coin, T(0.012, 0.031, 0.046) @ RY(0.3) @ RX(1.30) @ RY(0.15))
    for k, (name, yaw, pitch, zoom) in ICONS.items():
        if args[1:] and k not in args[1:]: continue
        for o in list(sc.objects): bpy.data.objects.remove(o)
        it = next(i for i in ITEMS if i.name == name)
        if name == 'lantern':          # lit, and behind real glass
            from finds import _raw; g_ = it.kids[0]; g_.parts = [(g, _raw('lampglass', '#fff2d8', 0.03), d) for g, _, d in g_.parts]; F_ = it.dots[0][1]
            it.add(sphere(1, 16, 14).at(S(0.0085, 0.0190, 0.0060)), _raw('flame', '#ffb23a', 0.4, False, 9.0), F_ @ T(0, -0.0010, 0)); it.add(sphere(1, 12, 10).at(S(0.0040, 0.0095, 0.0030)), _raw('flame_core', '#fff6c8', 0.4, False, 20.0), F_ @ T(0, -0.0070, 0))
        if name == 'glider':
            cloth = next(c for c in it.kids if c.name.endswith('canopy')); skin_ = M.painted('canopy', rough=0.7); cloth.parts = [(g, skin_, d) for g, _, d in cloth.parts]; L = json.loads(it.extras['lines'])
            for key in ('main', 'brakeL', 'brakeR'): q = np.array(L[key]).reshape(-1, 2, 3); [it.add(sweep(s_, 0.012, 5), M.plain('#f4efe2')) for s_ in q]
        obs = []; realise(it, it.atlas, 1, it.angle, obs); bpy.context.view_layer.update(); a, b = bounds(obs); size = float(np.linalg.norm(b - a)); stage(size, (a + b) / 2, size * 1.9 / zoom, yaw, pitch, os.path.join(OUT, 'icons', k + '.png'), 384, 384, 64, True); print('ICON', k, flush=True)
    sys.exit()

# ---------------------------------------------------------------- bake: every item of an atlas unwrapped into one sheet, then colour, roughness and metal, normals, occlusion
SPP = int(os.environ.get('HELD_SPP', 24)); only = args[0].split(',') if args else ('food', 'gear'); sc.render.bake.margin = 0
if not sc.world: sc.world = bpy.data.worlds.new('W')
sc.world.light_settings.distance = 0.12; from PIL import Image  # noqa: E402



def uv_area(obs):
    t = 0.0
    for o in obs:
        me = o.data; uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['atlas'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        for p in me.polygons: q = uv[p.loop_start:p.loop_start + p.loop_total]; t += abs(np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1])) / 2
    return t



def spread(p, covered):
    """Grow every chart into the empty space round it. Blender's own margin writes over the neighbours when several objects share a picture."""
    p, c = p.copy(), covered.copy()
    for _ in range(24):
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)):
            q = np.roll(c, d, ax) & ~c; p[q] = np.roll(p, d, ax)[q]; c = c | q
    return p


GAP = float(os.environ.get('HELD_GAP', 4))          # texels between two charts: too few and neighbours show as coloured seams on things seen from afar


def say(*a): print('BAKE', round(time.time() - T0, 1), *a, flush=True)


T0 = time.time(); roots = []; ALL = []
for i, it in enumerate(q for q in ITEMS if q.atlas in only):
    obs = []; roots.append(realise(it, it.atlas, it.density, it.angle, obs)); roots[-1].location = ((i % 8) * 9, (i // 8) * 9, 0); ALL += obs          # far apart, so that nothing shades its neighbour
for atlas in only:
    A = [o for o in ALL if o.type == 'MESH' and o['atlas'] == atlas and not o['only']]; rest = [o for o in ALL if o.type == 'MESH' and o not in A]
    for o in rest: o.hide_render = True
    bpy.ops.object.select_all(action='DESELECT')
    for o in A: o.select_set(True); o.hide_render = False; o.data.uv_layers['atlas'].active = True
    bpy.context.view_layer.objects.active = A[0]; before = sum(p.area for o in A for p in o.data.polygons)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=GAP / 2048, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT'); say(atlas, len(A), 'meshes packed,', round(before, 2), 'square metres,', round(2048 * math.sqrt(uv_area(A) / before)), 'texels a metre')
    if os.environ.get('HELD_PACK'): continue
    mats = {s.material for o in A for s in o.material_slots}
    def bake(kind, name, src, spp, normal=False):
        im = bpy.data.images.new(f'{atlas}_{name}', SIZE, SIZE, alpha=False, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; sc.cycles.samples = spp
        for m in mats:
            t = m.node_tree; n = t.nodes['BAKE']; n.image = im; t.nodes.active = n
            t.links.new(t.nodes[src].outputs[0], t.nodes['OUT'].inputs[0])
        bpy.ops.object.bake(type=kind, use_clear=True); p = np.empty(SIZE * SIZE * 4, np.float32); im.pixels.foreach_get(p); bpy.data.images.remove(im); say(atlas, name); return p.reshape(SIZE, SIZE, 4)[::-1, :, :3].copy()
    col = bake('EMIT', 'colour', 'E_COL', SPP); orm = bake('EMIT', 'orm', 'E_ORM', SPP); nor = bake('NORMAL', 'normal', 'P', max(1, SPP // 2)) 
    for o in A:          # parts that come away in the game are lit as if they already had
        if o.get('apart'): o.location.x += o['apart']
    ao = bake('AO', 'ao', 'P', SPP * 2)[..., :1]
    for o in A:
        if o.get('apart'): o.location.x -= o['apart']
    covered = orm.max(-1) > 0; say(atlas, f'{covered.mean():.0%} of the picture used'); col, orm, nor, ao = (spread(q, covered) for q in (col, orm, nor, ao))
    ao = np.clip(ao, 0, 1); orm[..., :1] = ao; col = np.clip(col * (0.70 + 0.30 * ao), 0, 1); col = np.where(col <= 0.0031308, col * 12.92, 1.055 * np.maximum(col, 1e-6) ** (1 / 2.4) - 0.055)
    for name, p in (('colour', col), ('orm', orm), ('normal', nor)): Image.fromarray((p.clip(0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, f'{atlas}_{name}.png'))
    for o in rest: o.hide_render = False

# ---------------------------------------------------------------- export: one plain material per sheet, pictures are added by pack.mjs
plain = {}
for r in roots: r.location = (0, 0, 0)
for o in ALL:
    kind = o.get('only') or o['atlas'] if o.type == 'MESH' else None
    if kind:
        if kind not in plain: plain[kind] = bpy.data.materials.new(kind); plain[kind].use_nodes = True
        me = o.data; me.materials.clear(); me.materials.append(plain[kind]); me.polygons.foreach_set('material_index', np.zeros(len(me.polygons), np.int32)); me.uv_layers.remove(me.uv_layers['src']); me.attributes.remove(me.attributes['tint'])
    for k in ('only', 'atlas', 'apart'):
        if k in o: del o[k]
from air import canopy_picture  # noqa: E402
Image.fromarray((canopy_picture() * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, 'cloth_colour.png'))
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'raw_' + '_'.join(only) + '.glb'), export_format='GLB', export_yup=True, export_extras=True, export_materials='EXPORT', export_image_format='NONE', export_animations=False, export_apply=False, export_normals=True, export_texcoords=True, export_tangents=False)
say('exported', sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in ALL if o.type == 'MESH'), 'triangles')
