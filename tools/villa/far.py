"""The far model of a house: what one sees of it from across the bay, from a ship, from the air, and until the house itself has loaded.

    python tools/villa/far.py a [b …]          # writes $VILLA_TMP/<id>_lod.glb; then node tools/villa/pack.mjs <tmp>/<id>_lod.glb public/villa/<id>_lod.glb

`build_villa.py` calls it for every house it builds. It starts from the finished house, so a new building needs nothing of its own:
  - faces that can be seen from outside are kept, and of those the ones that show most (area times how open they lie), up to MAX_TRIS;
  - tiled and thatched roofs become plain planes whose courses are only shaded;
  - every corner carries the colour of its surface and the baked light at that place: how much sky it sees, and the glow of the lamps;
  - a window becomes a closed sheet that carries the colours and the lamplight of the room behind it, mirrors the sky, and glows at night;
  - the big pieces on the terraces (parasols, loungers, planters) are a mesh of their own, so the game can also draw them alone.

One material, no textures; the game joins the two meshes. Attributes: COLOR_0 = square root of the linear colour, and 1 for glass; _LIGHT = lamp light
(square root of value / LAMP_RANGE, as in the light maps) and the sky (square root of the visibility).
"""
import importlib
import json
import math
import os
import struct
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

import core  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'villa')
MAX_TRIS = 5000          # the house
YARD_TRIS = 1000         # what stands on its terraces
STEP = 4.4               # longest edge between two samples of the light, metres
PANE = 1.5               # the same for windows
AIRY = ('curtain', 'pendant', 'chandelier', 'string', 'canopy', 'net', 'plant', 'hanging', 'shower')       # mostly air: a box in their place would hide the room
GLASS = ('glass', 'glass_frost')
SKY = np.array([0.42, 0.55, 0.68])                     # colour of the sky seen straight through a house


def linear(c):
    c = np.asarray(c, float)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


class Colours:
    """Mean colour of every material (linear), and how bright it glows by itself."""

    def __init__(self):
        self.spec = json.load(open(os.path.join(OUT, 'mat', 'materials.json')))
        self.known = {}

    def __call__(self, mat):
        if mat not in self.known:
            s = self.spec.get(mat, {'color': [1, 1, 1]})
            mean = linear(s['avg']) if 'avg' in s else 1.0
            if 'art' in s:                                          # a painting or a sign
                from PIL import Image
                mean = linear(np.asarray(Image.open(os.path.join(OUT, 'mat', f'art{s["art"]}.webp')).convert('RGB').resize((32, 32)), float) / 255).mean(axis=(0, 1))
            self.known[mat] = np.clip(np.array(s['color'][:3], float) * mean, 0, 1)
        return self.known[mat]

    def glow(self, mat):
        e = self.spec.get(mat, {}).get('emit')
        return np.array(e, float) if e else None


class Light:
    """The baked light of a house: maps for the shell, probes for everything else."""

    def __init__(self, name):
        from PIL import Image
        self.maps = self.up = None
        base = os.path.join(OUT, name)
        info = json.load(open(base + '.json')) if os.path.exists(base + '.json') else {}
        if info.get('lightmaps') and os.path.exists(base + '_sky.webp'):
            self.maps = [np.asarray(Image.open(f'{base}_{k}.webp').convert('RGB'), np.float32) / 255 for k in ('lamp', 'sky')]
        if info.get('probe'):
            p = info['probe']
            nx, ny, nz = p['size']
            raw = np.frombuffer(open(base + '_probe.bin', 'rb').read(), np.uint8).reshape(2, nz, ny, nx, 4) / 255
            self.up, self.down = raw
            self.min, self.cell, self.n = np.array(p['min']), np.array(p['cell']), (nx, ny, nz)

    def at_uv(self, uv):
        """Lamp (3) and sky (1) at a place of the light map, square roots like the files. The rows of the files run against v."""
        if self.maps is None:
            return np.array([0, 0, 0, 0.8])
        s = self.maps[0].shape[0]
        x, y = int(np.clip(uv[0] * s, 1, s - 2)), int(np.clip((1 - uv[1]) * s, 1, s - 2))
        lamp, sky = (m[y - 1:y + 2, x - 1:x + 2].mean(axis=(0, 1)) for m in self.maps)
        return np.array([*lamp, sky.mean()])

    def at(self, p, n):
        """The same from the probes, as the game reads them."""
        if self.up is None:
            return np.array([0, 0, 0, 0.8])
        q = np.clip((np.asarray(p) - self.min) / self.cell, 0, np.array(self.n) - 1.001)
        i, f = q.astype(int), q - q.astype(int)
        w, out = n[1] * 0.5 + 0.5, np.zeros(4)
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    k = (f[0] if dx else 1 - f[0]) * (f[1] if dy else 1 - f[1]) * (f[2] if dz else 1 - f[2])
                    j = tuple(np.minimum((i[2] + dz, i[1] + dy, i[0] + dx), (self.n[2] - 1, self.n[1] - 1, self.n[0] - 1)))
                    out += k * (self.up[j] * w + self.down[j] * (1 - w))
        return out


class Face:
    __slots__ = ('p', 'n', 'mat', 'lm', 'kind', 'area', 'seen', 'tint', 'inner')

    def __init__(self, pts, mat, kind, lm=None, tint=None):
        self.p = np.array(pts, float)
        self.mat, self.kind, self.tint = mat, kind, tint
        self.lm = None if lm is None else np.array(lm, float)
        c = np.zeros(3)
        for i in range(1, len(self.p) - 1):
            c += np.cross(self.p[i] - self.p[0], self.p[i + 1] - self.p[0])
        ln = np.linalg.norm(c)
        self.area = ln / 2
        lo, hi = self.p.min(axis=0), self.p.max(axis=0)
        self.inner = lo + np.minimum(0.25, (hi - lo) * 0.3), hi - np.minimum(0.25, (hi - lo) * 0.3)      # the face without its rim
        self.n = c / ln if ln > 1e-12 else np.array([0, 1.0, 0])


def pieces(faces):
    """Faces that share corners, as one piece each."""
    up = {}

    def find(a):
        while up[a] != a:
            up[a] = up[up[a]]
            a = up[a]
        return a
    keys = [[tuple(int(round(c * 500)) for c in p) for p in f[0]] for f in faces]
    for ks in keys:
        for k in ks:
            up.setdefault(k, k)
        for k in ks[1:]:
            up[find(k)] = find(ks[0])
    out = {}
    for f, ks in zip(faces, keys):
        out.setdefault(find(ks[0]), []).append(f)
    return list(out.values())


def coarse(faces, kind):
    """Leaves out rods, knobs and beads: they are thinner than a pixel."""
    out = []
    for group in pieces(faces):
        e = np.sort(np.ptp(np.concatenate([np.array(f[0]) for f in group]), axis=0))
        if e[2] < 0.45 or e[1] < 0.042 or (e[1] < 0.09 and e[2] < 1.1):
            continue
        for f in group:
            q = np.array(f[0])
            if len(q) == 4 and min(np.linalg.norm(q[1] - q[0]), np.linalg.norm(q[2] - q[1])) < 0.02:
                continue
            out.append(Face(f[0], f[1], kind))
    return out


def clip(poly, d, keep):
    """The part of a polygon where the distances `d` of its corners are on one side of 0."""
    out = []
    for i in range(len(poly)):
        a, b, da, db = poly[i], poly[(i + 1) % len(poly)], d[i] * keep, d[(i + 1) % len(poly)] * keep
        if da >= 0:
            out.append(a)
        if da * db < 0:
            out.append(a + (b - a) * (da / (da - db)))
    return out


def roof(corners, mat, rnd):
    """A roof plane in courses about 60 cm deep: each is darker towards its lower edge, as the shadow of a lap makes it."""
    p = np.array(corners, float)
    e = p[1] - p[0]
    e /= np.linalg.norm(e)
    n = np.cross(p[1] - p[0], p[2] - p[0])
    n /= np.linalg.norm(n)
    if n[1] < 0:
        n = -n
    up = np.cross(n, e)
    if up[1] < 0:
        up = -up
    h = (p - p[0]) @ up
    m = max(1, round((h.max() - h.min()) / 0.6))
    step = (h.max() - h.min()) / m
    out = []
    for j in range(m):
        lo, hi = h.min() + j * step, h.min() + (j + 1) * step
        q = clip(list(p), h - lo, 1)
        q = clip(q, (np.array(q) - p[0]) @ up - hi, -1) if len(q) > 2 else []
        if len(q) < 3:
            continue
        q = np.array(q)
        t = ((q - p[0]) @ up - lo) / step
        f = Face(q, mat, 'roof', tint=(0.74 + 0.36 * t) * rnd.uniform(0.93, 1.07))
        if f.n @ n < 0:
            f.p, f.n, f.tint = f.p[::-1], -f.n, f.tint[::-1]
        out.append(f)
    return out


def split(f, step):
    """Quads with long sides in several parts, so that the light has places to sit. The corners keep their order."""
    if len(f.p) != 4 or f.kind == 'roof':
        return [f]
    a, b, c, d = f.p
    nu, nv = max(1, math.ceil(np.linalg.norm(b - a) / step)), max(1, math.ceil(np.linalg.norm(d - a) / step))
    if nu * nv == 1:
        return [f]

    def at(q, u, v):
        return q[0] * (1 - u) * (1 - v) + q[1] * u * (1 - v) + q[2] * u * v + q[3] * (1 - u) * v
    out = []
    for i in range(nu):
        for j in range(nv):
            uv = [(i / nu, j / nv), ((i + 1) / nu, j / nv), ((i + 1) / nu, (j + 1) / nv), (i / nu, (j + 1) / nv)]
            g = Face([at(f.p, *q) for q in uv], f.mat, f.kind, None if f.lm is None else [at(f.lm, *q) for q in uv])
            g.seen, g.inner = f.seen, f.inner
            out.append(g)
    return out


def directions(count, seed=5):
    r = np.random.default_rng(seed)
    d = r.normal(size=(count, 3))
    return d / np.linalg.norm(d, axis=1)[:, None]


def furniture(v, built):
    """Boxes the size of the furniture, enough for what one makes out of it through a window: (corners, colour)."""
    colour, out, sizes = Colours(), [], {}
    for it in v.col.items:
        k = built[it['n']]
        if it['n'] not in sizes:
            p = np.array([tuple(q) for q in k.V]) if k.V else np.zeros((1, 3))
            tint, w = np.zeros(3), 1e-9
            for f, m in zip(k.F, k.FM):
                q = p[f[:3]]
                a = np.linalg.norm(np.cross(q[1] - q[0], q[2] - q[0]))
                tint += colour(k.mats[m]) * a
                w += a
            sizes[it['n']] = (p.min(axis=0), p.max(axis=0), tint / w)
        lo, hi, tint = sizes[it['n']]
        if it.get('o') or any(w in it['n'] for w in AIRY) or np.linalg.norm(hi - lo) < 0.7:
            continue
        lo, hi = lo + (hi - lo) * 0.06, hi - (hi - lo) * 0.06
        g = core.Geo('box')
        g.box(*lo, *hi, 'white')
        cs, sn = math.cos(it['r']), math.sin(it['r'])
        for f in g.faces:
            out.append(([(it['p'][0] + x * cs + z * sn, it['p'][1] + y, it['p'][2] - x * sn + z * cs) for x, y, z in f[0]], tint))
    return out


def lighter(k, want, rnd):
    """A furniture item with about `want` triangles: [corners, material]. Boards and cushions become boxes, foliage fewer and
    larger leaves, and everything else is thinned out."""
    p = [tuple(q) for q in k.V]
    parts = []
    for group in pieces([([p[i] for i in f], k.mats[m]) for f, m in zip(k.F, k.FM)]):
        fs = [Face(*f, 'yard') for f in group]
        parts.append((sum(f.area for f in fs), fs))
    parts.sort(key=lambda q: -q[0])
    total = sum(a for a, _ in parts)
    if len(parts) > 150:                                            # foliage: some of the leaves, grown until they cover as much as all did
        n, areas = max(6, int(want)), np.array([a for a, _ in parts])
        out = []
        for i in rnd.choice(len(parts), n, p=areas / areas.sum()):
            f = max(parts[i][1], key=lambda f: f.area)
            c, q = f.p.mean(axis=0), f.p[:3]
            area = Face(q, f.mat, 'yard').area
            if area > 1e-6:
                q = c + (q - c) * min(math.sqrt(total * 0.45 / n / area), 0.36 / max(np.ptp(q, axis=0).max(), 1e-3))
                out.append((q, f.mat))
        return out
    out = []
    for area, fs in parts:
        q = np.concatenate([f.p for f in fs])
        lo, hi = q.min(axis=0), q.max(axis=0)
        e = hi - lo
        around = 2 * (e[0] * e[1] + e[1] * e[2] + e[0] * e[2])
        if np.sort(e)[1] < 0.05 and out:
            continue
        mat = max({f.mat for f in fs}, key=lambda m: sum(f.area for f in fs if f.mat == m))
        if sum(len(f.p) - 2 for f in fs) <= 12:
            new = [(f.p[[0, i, i + 1]], f.mat) for f in fs for i in range(1, len(f.p) - 1)]
        elif 0.7 < area / max(around, 1e-6) < 1.15:
            g = core.Geo('box')
            g.box(*lo, *hi, mat, skip='D' if e[1] > 0.06 else 'DEWNS')
            new = [(np.array(f[0])[[0, i, i + 1]], mat) for f in g.faces for i in (1, 2)]
        else:
            me = bpy.data.meshes.new('part')
            me.from_pydata([tuple(c) for f in fs for c in f.p], [], [tuple(range(j, j + len(f.p))) for j, f in zip(np.cumsum([0] + [len(f.p) for f in fs[:-1]]), fs)])
            ob = bpy.data.objects.new('part', me)
            bpy.context.scene.collection.objects.link(ob)
            ob.modifiers.new('weld', 'WELD').merge_threshold = 0.004
            m = ob.modifiers.new('less', 'DECIMATE')
            m.ratio = min(1.0, max(12, want * area / total) / sum(len(f.p) - 2 for f in fs))
            low = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
            low.calc_loop_triangles()
            new = [(np.array([low.vertices[i].co[:] for i in t.vertices]), mat) for t in low.loop_triangles]
            bpy.data.objects.remove(ob)
            bpy.data.meshes.remove(me)
        if out and len(out) + len(new) > want * 1.15:
            continue
        if out and e.min() < 0.05:                                  # a painting on a board: clear of it, or the two flicker from afar
            new = [(q + Face(q, m, 'yard').n * 0.12, m) for q, m in new]
        out += new
    return out


def yard(v, built, budget):
    """The big things on the terraces with few triangles."""
    todo = [it for it in v.col.items if it.get('o')]
    names, size, rnd = {}, {}, np.random.default_rng(11)
    for it in todo:
        names[it['n']] = names.get(it['n'], 0) + 1
    for n in names:
        p = np.array([tuple(q) for q in built[n].V]) if built[n].V else np.zeros((1, 3))
        e = np.sort(np.ptp(p, axis=0))
        size[n] = e[2] * e[1]                                       # its outline from the side where it is largest
    chosen, count = [], 0                                           # the largest first, as many as the budget allows with 12 triangles each at least
    for n in sorted(names, key=lambda n: -size[n]):
        if size[n] > 0.55 and not n.startswith(('setting', 'string', 'rug', 'hanging')) and (count + names[n]) * 12 <= budget:
            chosen.append(n)
            count += names[n]
    total = sum(math.sqrt(size[n]) * names[n] for n in chosen) or 1
    out, plain, spent = [], {}, 0
    for n in chosen:
        low = lighter(built[n], max(12, min(120, budget * math.sqrt(size[n]) / total)), rnd)
        if spent + len(low) * names[n] <= budget * 1.15:
            plain[n] = low
            spent += len(low) * names[n]
    for it in todo:
        cs, sn = math.cos(it['r']), math.sin(it['r'])
        for pts, mat in plain.get(it['n'], ()):
            f = Face([(it['p'][0] + x * cs + z * sn, it['p'][1] + y, it['p'][2] - x * sn + z * cs) for x, y, z in pts], mat, 'yard')
            if f.area > 0.002 and mat not in GLASS:
                out.append(f)
    for p in v.col.pools:                                           # the water of the pools (the game draws the real one only from nearby)
        x0, z0, x1, z1 = p['rect']
        out.append(Face([(x0, p['level'], z0), (x0, p['level'], z1), (x1, p['level'], z1), (x1, p['level'], z0)], 'pool_tile', 'pool'))
    return out


def build(name, v, built, path):
    """`v` is the finished villa (light map packed, hidden faces dropped), `built` its furniture by name."""
    t0 = time.time()
    colour, light, rnd = Colours(), Light(name), np.random.default_rng(7)
    faces = [Face(f[0], f[1], 'shell', f[4]) for f in v.shell.faces]
    faces += coarse(v.trim.faces, 'trim')
    panes = [Face(f[0], f[1], 'glass') for f in v.glass.faces if f[1] in GLASS]
    for g, _ in v.doors:
        faces += coarse([f for f in g.faces if f[1] not in GLASS], 'door')
        panes += [Face(f[0], f[1], 'glass') for f in g.faces if f[1] in GLASS]
    panes = [f for f in panes if f.area > 0.06]

    # roofs: the planes instead of their tiles
    roofs = [f for corners, mat in v.roofs for f in roof(corners, mat, rnd)]
    if v.roofs:
        planes = []
        for corners, mat in v.roofs:
            f = Face(corners, mat, 'roof')
            planes.append((f.p[0], f.n if f.n[1] > 0 else -f.n, f.p.min(axis=0) - 0.35, f.p.max(axis=0) + 0.35))
        mats = {m for _, m in v.roofs} | {'terracotta'}

        def tile(f):
            c = f.p.mean(axis=0)
            return any(-0.3 < (c - o) @ n < 0.3 and (c > lo).all() and (c < hi).all() and (f.mat in mats or f.mat.removesuffix('_dark') in mats or abs(f.n @ n) > 0.99 and f.kind == 'trim') for o, n, lo, hi in planes)
        faces = [f for f in faces if f.kind == 'shell' or not tile(f)]
        caps = core.Geo('caps')
        for a, b, w, mat in v.ridges:
            v.beam(np.array(a) + [0, 0.04, 0], np.array(b) + [0, 0.04, 0], w, 0.09, mat, geo=caps)
        faces += [Face(f[0], f[1], 'roof', tint=np.full(4, 0.8)) for f in caps.faces]
    faces += roofs

    # what a ray meets behind a window
    solid, tints = [f.p for f in faces], [None] * len(faces)
    for pts, tint in furniture(v, built):
        solid.append(np.array(pts))
        tints.append(tint)
    verts, polys = [], []
    for p in solid:
        polys.append(tuple(range(len(verts), len(verts) + len(p))))
        verts.extend(Vector(q) for q in p)
    room = BVHTree.FromPolygons(verts, polys)
    affine = {}

    def lit(i, p):
        """Colour and light (lamp, sky; not square roots) of the thing the ray met."""
        tint = tints[i]
        if tint is not None or faces[i].lm is None:
            n = np.array([0, 0.3, 0]) if tint is not None else faces[i].n
            l = light.at(p + n * 0.2, n)
            c = tint if tint is not None else colour(faces[i].mat)
            g = colour.glow(faces[i].mat) if tint is None else None
            return c, (l ** 2 if g is None else np.array([*g, l[3] ** 2]))
        f = faces[i]
        if i not in affine:
            e1, e2 = f.p[1] - f.p[0], f.p[2] - f.p[0]
            affine[i] = (e1, e2, np.linalg.pinv(np.array([[e1 @ e1, e1 @ e2], [e1 @ e2, e2 @ e2]])))
        e1, e2, inv = affine[i]
        a, b = inv @ np.array([(p - f.p[0]) @ e1, (p - f.p[0]) @ e2])
        return colour(f.mat), light.at_uv(f.lm[0] + (f.lm[1] - f.lm[0]) * a + (f.lm[2] - f.lm[0]) * b) ** 2

    # windows: which side is the room, and what does it look like
    look = directions(44, 3) * [1, 0.45, 1] - [0, 0.22, 0]          # a little downwards: one sees the floor of a room before its ceiling
    look /= np.linalg.norm(look, axis=1)[:, None]

    def through(p, n):
        """Mean colour, lamp light and sky of what lies behind `p`, looking against `n`; and the share of the rays that meet nothing."""
        c, lamp, sky, free, w = np.zeros(3), np.zeros(3), 0.0, 0.0, 0.0
        for d in look:
            k = d @ n
            d, k = (-d, k) if k > 0 else (d, -k)
            if k < 0.25:
                continue
            hit, _, i, dist = room.ray_cast(Vector(p - n * 0.12), Vector(d))                    # from behind its frame
            w += k
            if hit is None:
                free += k
                c += SKY * k
                sky += k
                continue
            q, l = lit(i, np.array(hit))
            c += q * k
            lamp += q * l[:3] * k
            sky += q.mean() * l[3] * k
        c /= w
        return c, lamp / w / np.maximum(c, 0.02), sky / w / max(c.mean(), 0.02), free / w

    whole = list(verts), list(polys)
    for f in panes:
        whole[1].append(tuple(range(len(whole[0]), len(whole[0]) + len(f.p))))
        whole[0].extend(Vector(q) for q in f.p)
    whole = BVHTree.FromPolygons(*whole)

    def balustrade(f):
        """Nothing stands on it: one can reach across its upper edge."""
        lo, hi = f.p.min(axis=0), f.p.max(axis=0)
        if hi[1] - lo[1] > 1.5 or abs(f.n[1]) > 0.5:
            return False
        for up in (0.14, 0.3):
            o = np.array([(lo[0] + hi[0]) / 2 + (hi[0] - lo[0]) * 0.03, hi[1] + up, (lo[2] + hi[2]) / 2 + (hi[2] - lo[2]) * 0.03])
            if whole.ray_cast(Vector(o - f.n * 0.25), Vector(f.n), 0.5)[0] is not None:
                return False
        return True

    windows = []
    for f in panes:
        c = f.p.mean(axis=0)
        if balustrade(f) or min(through(c, n)[3] for n in (f.n, -f.n)) > 0.5:         # (or a screen one looks past)
            continue
        if len(f.p) == 4:                                          # it reaches behind its frame, so that no light shows between the two
            f = Face([c + (p - c) + 0.06 * np.sign(np.round(p - c, 3)) * (np.abs(f.n) < 0.5) for p in f.p], f.mat, 'glass')
        for g in (f, Face(f.p[::-1], f.mat, 'glass')):
            windows.append(g)

    # what can be seen from outside
    closed = list(verts), list(polys)
    for f in windows[::2]:
        closed[1].append(tuple(range(len(closed[0]), len(closed[0]) + len(f.p))))
        closed[0].extend(Vector(q) for q in f.p)
    house = BVHTree.FromPolygons(*closed)
    rays = directions(40)
    rays = rays[rays[:, 1] > -0.75]

    def seen(f):
        c, n = f.p.mean(axis=0), 0.0
        spots = [c] + [c * 0.25 + q * 0.75 for q in f.p]
        for s in spots:
            o = Vector(s + f.n * 0.006)
            for d in rays:
                k = d @ f.n
                if k > 0.05 and house.ray_cast(o, Vector(d))[0] is None:
                    n += k * (1.5 if abs(d[1]) < 0.35 else 0.7)
        return n / len(spots) / len(rays) * 4
    kept = []
    for f in faces + windows:
        f.seen = seen(f)
        if f.seen > 0.012:
            kept.append(f)
    # of a bar only the two sides that show most: from afar it is a line
    bars = {}
    for f in kept:
        if len(f.p) == 4 and f.kind in ('trim', 'door'):
            a, b = f.p[1] - f.p[0], f.p[2] - f.p[1]
            la, lb = np.linalg.norm(a), np.linalg.norm(b)
            if min(la, lb) < 0.17 and max(la, lb) > 4 * min(la, lb):
                d = np.abs(a / la if la > lb else b / lb).round(1)
                bars.setdefault((*d, *(f.p.mean(axis=0) / 0.2).round()), []).append(f)
    drop = {id(f) for group in bars.values() for f in sorted(group, key=lambda f: -f.area * f.seen * (4 if f.seen >= max(g.seen for g in group) else 1))[2:]}
    kept = [f for f in kept if id(f) not in drop]
    parts = []
    for f in kept:
        parts += split(f, PANE if f.kind == 'glass' else STEP)

    # the ones that show most
    def size(f):
        """Area, but a bar counts as at least 16 cm wide: it is the lines that make a front."""
        if len(f.p) == 4 and f.kind in ('trim', 'door'):
            a, b = sorted((np.linalg.norm(f.p[1] - f.p[0]), np.linalg.norm(f.p[2] - f.p[1])))
            return max(a, 0.16) * b
        return f.area

    frames = [(f.p.min(axis=0) - 0.16, f.p.max(axis=0) + 0.16) for f in windows[::2]]

    def weight(f):
        if f.kind in ('glass', 'roof'):
            return 4
        return 3 if f.kind == 'shell' else (3 if any((f.p >= lo).all() and (f.p <= hi).all() for lo, hi in frames) else 1) + 5 * max(0.0, 0.6 - float(np.sqrt(colour(f.mat).mean())))        # dark frames and rails draw the lines of a house
    # every window stays: without one, one looks right through the house
    parts.sort(key=lambda f: (f.kind != 'glass', -(size(f) ** 0.85) * min(f.seen, 0.5) * weight(f)))
    tris, chosen = 0, []
    for f in parts:
        tris += len(f.p) - 2
        if tris > MAX_TRIS:
            tris -= len(f.p) - 2
            break
        chosen.append(f)
    things = yard(v, built, YARD_TRIS)
    if os.environ.get('FAR_STATS'):
        import collections
        n = collections.Counter()
        for i, f in enumerate(parts):
            n[f.kind, f.mat, i < len(chosen)] += len(f.p) - 2
        print('  '.join(f'{k}/{m}{"" if c else " LEFT OUT"} {t}' for (k, m, c), t in n.most_common(36)))

    pos, nor, col, lit_, index = [], [], [], [], []
    start = 0
    for f in chosen + things:
        if f.kind in ('yard', 'pool') and not start:
            start = len(index)
        base, c = len(pos), f.p.mean(axis=0)
        for j, p in enumerate(f.p):
            q = p + (c - p) * min(0.3, 0.14 / max(np.linalg.norm(c - p), 1e-6))
            if f.kind == 'glass':
                tint, lamp, sky, _ = through(np.clip(p, *f.inner), f.n)
                l = np.sqrt(np.clip(np.array([*lamp, sky]), 0, 1))
            else:
                tint = colour(f.mat) * (1 if f.tint is None else f.tint[j])
                if f.lm is not None:
                    l = light.at_uv(f.lm[j] + (f.lm.mean(axis=0) - f.lm[j]) * min(0.3, 0.14 / max(np.linalg.norm(c - p), 1e-6)))
                else:
                    l = light.at(q + f.n * 0.3, f.n)
                    if f.kind == 'roof':
                        l[3] = max(l[3], 0.92)
                if f.kind == 'pool':
                    tint = tint * [0.45, 0.95, 1.0]
                g = colour.glow(f.mat)
                if g is not None:
                    l = np.array([*np.sqrt(np.clip(g, 0, 1)), l[3]])
            pos.append(p - f.n * 0.05 if f.kind == 'glass' else p)          # glass a little back, or it flickers through its bars
            nor.append(f.n)
            col.append([*np.sqrt(np.clip(tint, 0, 1)), {'glass': 1.0, 'pool': 0.6}.get(f.kind, 0.0)])
            lit_.append(np.clip(l, 0, 1))
        for i in range(1, len(f.p) - 1):
            index += [base, base + i, base + i + 1]
    write(path, np.array(pos), np.array(nor), np.array(col), np.array(lit_), np.array(index), start or len(index))
    print(f'  far model: {len(kept)} faces show, {tris} triangles for the house, {sum(1 for f in chosen if f.kind == "glass")} window parts, {len(things)} on the terraces; {time.time() - t0:.0f}s')


def write(path, pos, nor, col, light, index, yard):
    """A plain glTF file (Blender's exporter has no place for the light). Two meshes: the house, and from `yard` on in the index its terraces."""
    blobs, views, acc = [], [], []

    def add(a, kind, target, **kw):
        views.append(dict(buffer=0, byteOffset=sum(map(len, blobs)), byteLength=a.nbytes, target=target))
        blobs.append(a.tobytes() + b'\0' * (-a.nbytes % 4))
        acc.append(dict(bufferView=len(views) - 1, componentType={'f': 5126, 'B': 5121, 'H': 5123}[a.dtype.char], count=len(a), type=kind, **kw))
        return len(acc) - 1
    byte = lambda a: (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)                       # noqa: E731
    meshes = []
    for name, part in (('far', index[:yard]), ('yard', index[yard:])):
        if not len(part):
            continue
        used, idx = np.unique(part, return_inverse=True)
        p = pos[used].astype(np.float32)
        assert len(p) < 65536
        attrs = dict(POSITION=add(p, 'VEC3', 34962, min=p.min(axis=0).tolist(), max=p.max(axis=0).tolist()), NORMAL=add(nor[used].astype(np.float32), 'VEC3', 34962),
                     COLOR_0=add(byte(col[used]), 'VEC4', 34962, normalized=True), _LIGHT=add(byte(light[used]), 'VEC4', 34962, normalized=True))
        meshes.append(dict(name=name, primitives=[dict(attributes=attrs, indices=add(idx.reshape(-1).astype(np.uint16), 'SCALAR', 34963), material=0)]))
    gltf = dict(asset=dict(version='2.0', generator='island-game far.py'), scene=0, scenes=[dict(nodes=list(range(len(meshes))))],
                nodes=[dict(mesh=i, name=m['name']) for i, m in enumerate(meshes)], meshes=meshes,
                materials=[dict(name='far')], buffers=[dict(byteLength=sum(map(len, blobs)))], bufferViews=views, accessors=acc)
    j = json.dumps(gltf, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    b = b''.join(blobs)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(b)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(b), 0x004E4942) + b)


def main():
    import build_villa
    tmp = os.environ.get('VILLA_TMP', '/tmp/villa')
    os.makedirs(tmp, exist_ok=True)
    for name in sys.argv[1:]:
        core.reset_scene()
        core._mat_cache.clear()
        v = importlib.import_module(f'villa_{name}').build()
        built = build_villa.expand_items(v)
        core.pack_lightmap(v.shell, build_villa.LM_SIZE)
        core.drop_buried(v.shell)
        print(name)
        build(name, v, built, os.path.join(tmp, f'{name}_lod.glb'))


if __name__ == '__main__':
    main()
