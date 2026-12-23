"""Villa construction kit on top of headless Blender (pip install bpy numpy pillow).

Everything is authored in game space: x east, y up, z south (the front of a villa faces +z).
`Geo` collects flat faces with tiling UVs and, for the lightmapped shell, a second UV set packed by `pack_lightmap`.
"""
import math
import os

import bpy  # isort: skip
import bmesh
import numpy as np

from materials import MATS

CACHE = os.environ.get('ASSET_CACHE', os.path.abspath('.cache/assets'))


def B(p):
    """game -> Blender coordinates (the glTF exporter turns them back)."""
    return (p[0], -p[2], p[1])


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images):
        for item in list(coll):
            coll.remove(item)


# ---------------------------------------------------------------- materials
_mat_cache = {}


def acg_file(asset, kind):
    d = os.path.join(CACHE, 'acg', asset, '1K-JPG')
    return os.path.join(d, f'{asset}_1K-JPG_{kind}.jpg')


def get_mat(name):
    """Blender material for a library entry. Only the base colour matters here (it tints the baked bounce light);
    the game builds its own materials from materials.json by name."""
    if name in _mat_cache:
        return _mat_cache[name]
    spec = MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    tint = spec.get('tint', spec.get('color', (1, 1, 1)))
    bsdf.inputs['Roughness'].default_value = spec.get('rough', 0.8)
    bsdf.inputs['Metallic'].default_value = spec.get('metal', 0.0)
    if 'acg' in spec or 'file' in spec or 'game' in spec:
        tex = nt.nodes.new('ShaderNodeTexImage')
        root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public')
        path = acg_file(spec['acg'], 'Color') if 'acg' in spec else spec['file'] if 'file' in spec else os.path.join(root, 'textures', spec['game'] + '_c.webp')
        if not os.path.exists(path):          # the downloads are not here: the packed picture has nearly the same colours
            path = os.path.join(root, 'villa', 'mat', spec.get('share', name) + '_c.webp')
        tex.image = bpy.data.images.load(path, check_existing=True)
        uvn = nt.nodes.new('ShaderNodeUVMap')        # always the tiling set, also while the lightmap set is active for a bake
        uvn.uv_map = 'UVMap'
        nt.links.new(uvn.outputs[0], tex.inputs[0])
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = 1.0
        nt.links.new(tex.outputs['Color'], mix.inputs[6])
        mix.inputs[7].default_value = (*tint, 1)
        nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
    else:
        bsdf.inputs['Base Color'].default_value = (*tint, 1)
    if spec.get('emit'):
        bsdf.inputs['Emission Color'].default_value = (*spec['emit'], 1)
        bsdf.inputs['Emission Strength'].default_value = 0.0      # lamps are lit by explicit lights in the bake
    if spec.get('alpha', 1) < 1:
        bsdf.inputs['Alpha'].default_value = spec['alpha']
    _mat_cache[name] = m
    return m


# ---------------------------------------------------------------- flat-faced geometry
class Geo:
    """A bag of flat polygons: [verts(game space), material name, uvs, lightmap weight]."""

    def __init__(self, name, lightmapped=False):
        self.name, self.lightmapped = name, lightmapped
        self.faces = []
        self.origin = (0.0, 0.0, 0.0)

    def poly(self, verts, mat, lm=1.0, tile=None, rot=None, normal=None):
        verts = [tuple(float(c) for c in v) for v in verts]
        a, b, c = np.array(verts[0]), np.array(verts[1]), np.array(verts[2])
        n = np.cross(b - a, c - a)
        ln = np.linalg.norm(n)
        if ln < 1e-12:
            return
        n /= ln
        if normal is not None and np.dot(n, normal) < 0:
            verts = verts[::-1]
            n = -n
        spec = MATS[mat]
        t = tile or spec.get('tile', 1.0)
        r = spec.get('rot', False) if rot is None else rot
        ax = int(np.argmax(np.abs(n)))
        uvs = []
        for v in verts:
            if ax == 1:
                u, w = v[0], v[2]
            elif ax == 0:
                u, w = v[2], v[1]
            else:
                u, w = v[0], v[1]
            uvs.append((w / t, u / t) if r else (u / t, w / t))
        self.faces.append([verts, mat, uvs, lm])

    def box(self, x0, y0, z0, x1, y1, z1, mat, skip='', lm=1.0, mats=None, tile=None, rot=None, lms=None):
        """Axis-aligned box. Faces are named E W (±x), U D (±y), S N (±z). `mats`/`lms` override per face."""
        if x1 < x0: x0, x1 = x1, x0
        if y1 < y0: y0, y1 = y1, y0
        if z1 < z0: z0, z1 = z1, z0
        if x1 - x0 < 1e-6 or y1 - y0 < 1e-6 or z1 - z0 < 1e-6:
            return
        F = {
            'E': ([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], (1, 0, 0)),
            'W': ([(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], (-1, 0, 0)),
            'U': ([(x0, y1, z0), (x0, y1, z1), (x1, y1, z1), (x1, y1, z0)], (0, 1, 0)),
            'D': ([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0)),
            'S': ([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1)),
            'N': ([(x0, y0, z0), (x0, y1, z0), (x1, y1, z0), (x1, y0, z0)], (0, 0, -1)),
        }
        for k, (verts, nrm) in F.items():
            if k in skip:
                continue
            m = (mats or {}).get(k, mat)
            if m is None:
                continue
            self.poly(verts, m, (lms or {}).get(k, lm), tile, rot, nrm)

    def to_object(self, lm_size=0):
        """Build the Blender object. Returns None when empty."""
        if not self.faces:
            return None
        ox, oy, oz = self.origin
        verts, polys, mat_names = [], [], []
        for f in self.faces:
            base = len(verts)
            verts.extend(B((v[0] - ox, v[1] - oy, v[2] - oz)) for v in f[0])
            polys.append(tuple(range(base, base + len(f[0]))))
            if f[1] not in mat_names:
                mat_names.append(f[1])
        me = bpy.data.meshes.new(self.name)
        me.from_pydata(verts, [], polys)
        for mn in mat_names:
            me.materials.append(get_mat(mn))
        uv = me.uv_layers.new(name='UVMap')
        lm = me.uv_layers.new(name='LM') if self.lightmapped else None
        k = 0
        for pi, f in enumerate(self.faces):
            me.polygons[pi].material_index = mat_names.index(f[1])
            for j in range(len(f[0])):
                uv.data[k].uv = f[2][j]
                if lm is not None:
                    lm.data[k].uv = f[4][j]
                k += 1
        me.update()
        ob = bpy.data.objects.new(self.name, me)
        ob.location = B(self.origin)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def drop_buried(geo):
    """Cuts away what two touching boxes hide between them (wall pieces around an opening, walls standing on walls).
    Those faces lie in the same plane, look at each other and can never be seen, but at a grazing angle their edge
    pixels show as dark hairlines along the joint. Call after `pack_lightmap`: the atlas keeps its layout, only the
    corners of the cut faces move. Returns (faces removed, faces trimmed)."""
    planes = {}
    info = []
    for i, f in enumerate(geo.faces):
        v = np.array(f[0])
        lo, hi = v.min(axis=0), v.max(axis=0)
        flat = [a for a in range(3) if hi[a] - lo[a] < 1e-6]
        ok = len(v) == 4 and len(flat) == 1 and all(min(abs(p[a] - lo[a]), abs(p[a] - hi[a])) < 1e-6 for p in v for a in range(3))
        if not ok:
            info.append(None)
            continue
        ax = flat[0]
        sign = 1 if np.cross(v[1] - v[0], v[2] - v[0])[ax] > 0 else -1
        a, b = [q for q in range(3) if q != ax]
        info.append((ax, sign, a, b, [lo[a], lo[b], hi[a], hi[b]]))
        planes.setdefault((ax, round(lo[ax], 4)), []).append(i)
    keep, removed, trimmed = [], 0, 0
    for i, f in enumerate(geo.faces):
        if info[i] is None:
            keep.append(f)
            continue
        ax, sign, a, b, r = info[i]
        r0 = list(r)
        r = list(r)
        covers = [info[j][4] for j in planes[(ax, round(f[0][0][ax], 4))] if info[j][1] == -sign]
        e, changed = 1e-5, True
        while changed and r[2] - r[0] > e and r[3] - r[1] > e:
            changed = False
            for c in covers:
                for p, q in ((0, 1), (1, 0)):              # p: the direction being shortened, q: covered from side to side
                    if c[q] <= r[q] + e and c[q + 2] >= r[q + 2] - e:
                        if c[p] <= r[p] + e and c[p + 2] > r[p] + e:
                            r[p], changed = c[p + 2], True
                        elif c[p + 2] >= r[p + 2] - e and c[p] < r[p + 2] - e:
                            r[p + 2], changed = c[p], True
        if r[2] - r[0] <= e or r[3] - r[1] <= e:
            removed += 1
            continue
        if r != r0:
            trimmed += 1
            old = [tuple(p) for p in f[0]]

            def moved(vals, t, u):
                # bilinear over the rectangle, from its four corner values
                out = np.zeros(2)
                for p, val in zip(old, vals):
                    wa = t if abs(p[a] - r0[2]) < 1e-6 else 1 - t
                    wb = u if abs(p[b] - r0[3]) < 1e-6 else 1 - u
                    out += wa * wb * np.array(val)
                return tuple(out)
            nv, nu, nl = [], [], []
            for p in old:
                q = list(p)
                q[a] = r[2] if abs(p[a] - r0[2]) < 1e-6 else r[0]
                q[b] = r[3] if abs(p[b] - r0[3]) < 1e-6 else r[1]
                t, u = (q[a] - r0[0]) / (r0[2] - r0[0]), (q[b] - r0[1]) / (r0[3] - r0[1])
                nv.append(tuple(q))
                nu.append(moved(f[2], t, u))
                if len(f) > 4:
                    nl.append(moved(f[4], t, u))
            f = [nv, f[1], nu, f[3]] + ([nl] if nl else [])
        keep.append(f)
    geo.faces = keep
    return removed, trimmed


def pack_lightmap(geo, size, pad=1):
    """Gives every face of `geo` its own rectangle in a size x size atlas, all at one texel density
    (scaled by the face's lightmap weight). Returns the density in texels per metre."""
    rects = []
    for f in geo.faces:
        v = np.array(f[0])
        e = v[1] - v[0]
        e /= np.linalg.norm(e)
        n = np.cross(v[1] - v[0], v[2] - v[0])
        n /= np.linalg.norm(n)
        t = np.cross(n, e)
        p = np.stack([(v - v[0]) @ e, (v - v[0]) @ t], axis=1)
        mn, mx = p.min(axis=0), p.max(axis=0)
        rects.append((p - mn, mx - mn, f[3]))

    def layout(d):
        blocks = []
        for i, (_, wh, w) in enumerate(rects):
            dd = d * w
            bw = max(2, math.ceil(wh[0] * dd)) + 2 * pad
            bh = max(2, math.ceil(wh[1] * dd)) + 2 * pad
            if bw > size or bh > size:
                return None
            blocks.append((bh, bw, i))
        blocks.sort(reverse=True)
        x = y = shelf = 0
        out = {}
        for bh, bw, i in blocks:
            if x + bw > size:
                x, y, shelf = 0, y + shelf, 0
            if y + bh > size:
                return None
            out[i] = (x, y, bw, bh)
            x += bw
            shelf = max(shelf, bh)
        return out

    lo, hi = 0.5, 64.0
    best = None
    for _ in range(18):
        mid = (lo + hi) / 2
        r = layout(mid)
        if r:
            best, lo = (mid, r), mid
        else:
            hi = mid
    d, placed = best
    for i, f in enumerate(geo.faces):
        p, wh, _ = rects[i]
        x, y, bw, bh = placed[i]
        sx = (bw - 2 * pad) / max(wh[0], 1e-6)
        sy = (bh - 2 * pad) / max(wh[1], 1e-6)
        uv = [((x + pad + q[0] * sx) / size, (y + pad + q[1] * sy) / size) for q in p]
        if len(f) > 4:
            f[4] = uv
        else:
            f.append(uv)
    geo.lm_rects = [(placed[i][0] + pad, placed[i][1] + pad, placed[i][2] - 2 * pad, placed[i][3] - 2 * pad) for i in range(len(geo.faces))]
    return d


# ---------------------------------------------------------------- collision + gameplay data
class Col:
    """Collision and gameplay data of one villa, in villa-local game coordinates."""

    def __init__(self):
        self.boxes = []      # [x0, y0, z0, x1, y1, z1, flags]   flags: 1 blocks the camera, 2 walkable top only (no side push)
        self.ramps = []      # [x0, z0, x1, z1, yA, yB, axis]    axis 0: y runs from x0 to x1, 1: from z0 to z1
        self.cyls = []       # [x, z, r, y0, y1]
        self.doors = []
        self.lamps = []
        self.seats = []
        self.pools = []
        self.items = []      # kit placements [name, x, y, z, yaw, scale]
        self.extra = {}

    def box(self, x0, y0, z0, x1, y1, z1, cam=True, top_only=False, clear=False):
        if x1 < x0: x0, x1 = x1, x0
        if y1 < y0: y0, y1 = y1, y0
        if z1 < z0: z0, z1 = z1, z0
        self.boxes.append([round(v, 3) for v in (x0, y0, z0, x1, y1, z1)] + [(1 if cam else 0) | (2 if top_only else 0) | (4 if clear else 0)])
        return len(self.boxes) - 1

    def ramp(self, x0, z0, x1, z1, ya, yb, axis):
        self.ramps.append([round(v, 3) for v in (x0, z0, x1, z1, ya, yb)] + [axis])

    def cyl(self, x, z, r, y0, y1):
        self.cyls.append([round(v, 3) for v in (x, z, r, y0, y1)])


# ---------------------------------------------------------------- preview renders
def setup_cycles(samples=48):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6
    sc.cycles.diffuse_bounces = 4
    sc.cycles.glossy_bounces = 2
    sc.cycles.transmission_bounces = 4
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.render.threads_mode = 'AUTO'
    return sc


def sky_world(strength=1.0, sun_elev=50, sun_rot=140):
    w = bpy.data.worlds.new('sky')
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes['Background']
    sky = nt.nodes.new('ShaderNodeTexSky')
    try:
        sky.sky_type = 'MULTIPLE_SCATTERING'
    except TypeError:
        sky.sky_type = 'NISHITA'
    sky.sun_elevation = math.radians(sun_elev)
    sky.sun_rotation = math.radians(sun_rot)
    nt.links.new(sky.outputs[0], bg.inputs[0])
    bg.inputs[1].default_value = strength
    bpy.context.scene.world = w
    return w


def flat_world(color=(1, 1, 1), strength=1.0):
    w = bpy.data.worlds.new('flat')
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = (*color, 1)
    bg.inputs[1].default_value = strength
    bpy.context.scene.world = w
    return w


def render(path, eye, target, lens=20, res=(960, 540), samples=40, exposure=0.0):
    sc = setup_cycles(samples)
    cam = bpy.data.objects.get('PreviewCam')
    if cam is None:
        cam = bpy.data.objects.new('PreviewCam', bpy.data.cameras.new('PreviewCam'))
        sc.collection.objects.link(cam)
    cam.data.lens = lens
    cam.data.clip_start = 0.05
    from mathutils import Vector
    e, t = Vector(B(eye)), Vector(B(target))
    cam.location = e
    cam.rotation_euler = (t - e).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.filepath = path
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.exposure = exposure
    sc.render.image_settings.file_format = 'JPEG'
    sc.render.image_settings.quality = 88
    bpy.ops.render.render(write_still=True)
