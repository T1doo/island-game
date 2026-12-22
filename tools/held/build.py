"""Builds public/models/held.glb: everything the player holds, eats, catches or wears, with baked textures.

Run:  python tools/held/build.py                 the whole pack (about ten minutes), then: node tools/held/pack.mjs
      python tools/held/build.py look banana rod  renders of single items to shots/held/ (seconds), nothing is written to public/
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

MODULES = ('food', 'tackle', 'fish', 'climb', 'air', 'wear')
for name in MODULES:
    if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), name + '.py')): __import__(name).build()


def realise(node, atlas, density, angle, out, parent=None):
    """Objects for a node and everything below it."""
    ob = to_object(node, density) if node.parts else bpy.data.objects.new(node.name, None)
    if not node.parts: sc.collection.objects.link(ob)
    else:
        bpy.context.view_layer.objects.active = ob; bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle), keep_sharp_edges=False)
    ob.name = node.name; ob['only'] = node.only or ''; ob['atlas'] = atlas
    if parent: ob.parent = parent
    ob.matrix_local = blender_matrix(node.M); out.append(ob)
    for name, M4 in node.dots:
        e = bpy.data.objects.new(f'{node.name}__at_{name}', None); sc.collection.objects.link(e); e.parent = ob; e.matrix_local = blender_matrix(M4); out.append(e)
    for k in node.kids: realise(k, atlas, density, angle, out, ob)
    return ob


def stage(size, at, dist, yaw, pitch, name, w=900, h=700, samples=48, alpha=False, lens=60):
    """Small studio: sky light, a warm sun, a camera on a circle round the thing."""
    for o in list(sc.objects):
        if o.get('stage'): bpy.data.objects.remove(o)
    if not sc.world:
        sc.world = bpy.data.worlds.new('W'); sc.world.use_nodes = True; t = sc.world.node_tree; bg = t.nodes.get('Background') or t.nodes.new('ShaderNodeBackground')
        g = t.nodes.new('ShaderNodeTexGradient'); c = t.nodes.new('ShaderNodeTexCoord'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, math.pi / 2, 0); r = t.nodes.new('ShaderNodeValToRGB')
        t.links.new(c.outputs['Generated'], mp.inputs[0]); t.links.new(mp.outputs[0], g.inputs[0]); t.links.new(g.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], bg.inputs[0])
        e = r.color_ramp.elements; e[0].position = 0.35; e[0].color = (0.35, 0.3, 0.22, 1); e[1].position = 0.75; e[1].color = (0.35, 0.6, 1.0, 1); m = e.new(0.52); m.color = (0.95, 0.95, 0.9, 1); bg.inputs[1].default_value = 0.9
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
