"""The stones of the island: loose rocks, the long-faced statues, the standing stones with their signs, the dolmen, the natural arch,
the stones round the springs, the jumping rock at the plunge pool, the climbing boulders, stepping stones and the stones for stacking.
How a stone gets its shape is in stone.py. Built by build_stones.py into public/models/stones.glb.

Part names: `rock` for what Vegetation.ts scatters, `rock-live` for what is set out by Dressing.ts: both are drawn in the living
rock of the mountain (`live` in src/render/materials.ts)."""
import math
import random

import numpy as np

from kit import MB, hexc, mix, norm, v3
from kit import rot_x as rx, rot_z as rz
from scenery_stone import block, capsule, ellipsoid
from shore_cliff import HOLDS, hold
from stone import Carved, Rock, Weathered, at, carve, fbm, grad, meet, smax, smin, union, value

#: how these stones are shaded: soft over worn edges, crisp over broken ones
CRISP = dict(custom_normals=False, sharp_angle=38)
#: multiplies the grey of the ash the old ones hewed; the standing stones are bleached
GREY = (1.0, 1.0, 1.0)
PALE_GREY = (1.25, 1.24, 1.2)
PALE = (1.1, 1.16, 1.2)
LIVE = 'rock-live'
ASH = LIVE + '-ash'


def tipped(mb, M):
    out = MB()
    out.merge(mb, M=M)
    return out


# ------------------------------------------------------------------ loose rocks
# Small ones a metre long, middling ones of 2.6 m and big ones of 6 m; footprint and depth in the ground as src/world/Vegetation.ts expects them.
def small(emit):
    kinds = [(3, (0.5, 0.27, 0.36), 0.05, dict(taper=0.25)), (9, (0.5, 0.3, 0.48), 0.06, dict(beds=0.1, bed=0.17, taper=0.25)), (6, (0.4, 0.27, 0.5), 0.05, dict(wear=0.16, taper=0.2))]
    for i, (seed, h, y, kw) in enumerate(kinds):
        c = Carved(at(Rock(seed, h, joints=8, chips=3, cracks=2, **kw), (0, y, 0)), (-0.62, -0.26, -0.62), (0.62, 0.5, 0.62), 0.016, floor=-0.2)
        emit(f'rockS{i + 1}', 'rock', 0, c.mesh(420, reach=0.5), **CRISP); emit(f'rockS{i + 1}', 'rock', 1, c.mesh(90, reach=0.5), **CRISP)


def middling(emit):
    kinds = [(3, (1.08, 0.66, 1.3), 0.14, {}), (1, (1.3, 1.08, 1.18), 0.52, dict(chips=6)), (2, (1.32, 0.68, 0.94), 0.16, dict(beds=0.1, bed=0.42)), (4, (1.32, 0.6, 0.94), 0.12, dict(beds=0.08, bed=0.36))]
    for i, (seed, h, y, kw) in enumerate(kinds):
        c = Carved(at(Rock(seed, h, **kw), (0, y, 0)), (-1.55, -0.75, -1.55), (1.55, 1.8, 1.55), 0.028, floor=-0.5)
        emit(f'rockM{i + 1}', 'rock', 0, c.mesh(1700), **CRISP); emit(f'rockM{i + 1}', 'rock', 1, c.mesh(260), **CRISP)


def big(emit):
    """What is left of an outcrop: a main block, with others that have come away from it."""
    kinds = [
        union(at(Rock(14, (1.75, 1.45, 2.2), joints=9, chips=6, cracks=4), (-0.1, 0.55, 0.85), 0.1), at(Rock(23, (1.45, 0.95, 1.2)), (0.35, 0.1, -2.0), 0.5), at(Rock(5, (0.8, 0.6, 0.9)), (-1.25, -0.1, -1.5), 0.9)),
        union(at(Rock(12, (2.2, 1.6, 2.1), joints=9, chips=6, cracks=4, blocks=(2.2, 1.15, 1.8), shift=0.11), (-0.75, 0.6, -0.4), 0.2), at(Rock(2, (1.35, 1.1, 1.5), beds=0.07, bed=0.5), (1.85, 0.2, 0.75), 0.35), at(Rock(8, (0.95, 0.6, 0.8)), (-0.6, -0.1, 2.05), 0.6)),
        union(at(Rock(11, (1.7, 1.75, 2.1), joints=9, chips=6, cracks=4, beds=0.05, bed=0.75), (-0.15, 0.85, -0.6), -0.1), at(Rock(3, (1.3, 1.0, 1.1)), (0.45, 0.2, 1.75), -0.3)),
    ]
    for i, sdf in enumerate(kinds):
        c = Carved(sdf, (-3.6, -1.1, -3.6), (3.6, 2.95, 3.6), 0.062, floor=-0.75)
        emit(f'rockL{i + 1}', 'rock', 0, c.mesh(4200, reach=1.6), **CRISP); emit(f'rockL{i + 1}', 'rock', 1, c.mesh(650, reach=1.6), **CRISP)


# ------------------------------------------------------------------ the long-faced statues
def head_sdf(k, long_ears, hat):
    """The statue in units of `k` (3.4 high, face to +Z), sunk to the chest."""
    def f(p):
        p = p / k
        q = p * np.array([1, 1, 1.0]); ax = np.abs(p[..., 0])
        m = np.stack([ax, p[..., 1], p[..., 2]], -1)                       # left and right are the same
        skull = block(q, (0, 2.15, -0.02), (0.6, 1.2, 0.56), 0.3)
        skull = smin(skull, ellipsoid(q, (0, 2.0, -0.18), (0.63, 1.25, 0.55)), 0.15)
        neck = block(q, (0, 0.6, -0.08), (0.46, 0.75, 0.4), 0.24)
        chest = smin(ellipsoid(q, (0, -0.55, 0.0), (1.0, 0.75, 0.58)), ellipsoid(m, (0.72, -0.35, -0.05), (0.42, 0.42, 0.42)), 0.25)
        d = smin(smin(skull, neck, 0.16), chest, 0.32)
        # the face is hollowed under the brow, the cheeks run down in two long planes
        d = smax(d, -ellipsoid(m, (0.33, 2.22, 0.74), (0.27, 0.27, 0.25)), 0.09)
        d = smax(d, -ellipsoid(m, (0.44, 1.65, 0.86), (0.24, 0.62, 0.3)), 0.16)
        brow = block(m, (0.27, 2.52, 0.49), (0.34, 0.12, 0.17), 0.1, rz(-0.12) @ rx(0.3))
        d = smin(d, brow, 0.12)
        nose = capsule(q, (0, 2.5, 0.55), (0, 1.62, 0.8), 0.1, 0.15)
        nose = smin(nose, ellipsoid(m, (0.13, 1.56, 0.72), (0.11, 0.1, 0.14)), 0.06)
        d = smin(d, nose, 0.09)
        jaw = block(q, (0, 1.02, 0.3), (0.42, 0.17, 0.32), 0.13, rx(-0.18))
        d = smin(d, jaw, 0.12)
        for y, w, z in ((1.33, 0.3, 0.6), (1.19, 0.27, 0.585)):             # pursed lips and the line between them
            d = smin(d, block(q, (0, y, z), (w, 0.06, 0.1), 0.05), 0.05)
        d = smax(d, -block(q, (0, 1.26, 0.7), (0.29, 0.012, 0.09), 0.01), 0.02)
        ear = block(m, (0.635, 1.95 if long_ears else 2.05, -0.03), (0.07, 0.62 if long_ears else 0.45, 0.17), 0.06, rz(0.05))
        ear = smax(ear, -ellipsoid(m, (0.72, 2.05, 0.0), (0.05, 0.36, 0.08)), 0.03)
        d = smin(d, ear, 0.05)
        d = smax(d, -block(m, (0.14, 0.2, 0.62), (0.012, 0.5, 0.1), 0.01, rz(-0.25)), 0.03)       # collar bones
        return d * k * 0.8
    return f


def stone_head(emit, name, seed, h, long_ears, hat):
    """Statue `h` high with inlaid eyes. `<name>Eyes` is the light in its eyes, `<name>Lids` what shuts them: models of their own in the same place."""
    k = h / 3.4
    shape = head_sdf(k, long_ears, hat)
    rng = np.random.default_rng(seed)
    # hewn from volcanic ash: pitted, its beds just showing, a crack or two from top to toe
    cracks = [(norm(v3(rng.uniform(-0.4, 0.4), 1, rng.uniform(-0.6, 0.6))), y * k, 0.014 * k, 0.02 * k) for y in (0.45, 2.95)] + [(norm(v3(1, 0.35, rng.uniform(-0.3, 0.3))), (0.62 if long_ears else -0.1) * k, 0.012 * k, 0.018 * k)]
    body = Weathered(shape, seed, 0.5 * k, rough=0.04, pits=0.028, beds=0.012, bed=0.27 * k, up=(0.12, 1, 0.1), cracks=cracks)
    if hat:                                                                  # the topknot of red scoria, its knob on top
        def top(p):
            q = p / k
            r = np.linalg.norm(q[:, [0, 2]] - np.array([0, -0.04]), axis=1)
            d = smax(r - 0.72 + 0.12 * (q[:, 1] - 3.5) ** 2, np.abs(q[:, 1] - 3.5) - 0.32, 0.12)
            return smin(d, smax(r - 0.36, np.abs(q[:, 1] - 3.86) - 0.18, 0.08), 0.05) * k * 0.9
        body = union(body, Weathered(top, seed + 4, 0.5 * k, rough=0.07, pits=0.13))

    def paint(p, n):
        y = p[:, 1] / k + 0.05 * value(p * 3 / k)
        red = np.clip((y - 3.17) * 30, 0, 1) if hat else np.zeros(len(p))
        return np.tile((0.7, 0.5, 0.43), (len(p), 1)), red
    M = rz(0.03 * (1 if seed % 2 else -1)) @ rx(-0.05)
    rk = carve(body, (-1.45 * k, -0.95 * k, -0.95 * k), (1.45 * k, (4.2 if hat else 3.5) * k, 1.05 * k), 0.0185 * k, 11000, floor=-0.8 * k, tone=GREY, paint=paint, reach=0.8 * k)
    solid, glow, lids = MB(), MB(), MB()
    for sx in (-1, 1):                                                       # white coral, red stone in the middle
        c = v3(sx * 0.275 * k, 2.27 * k, 0.475 * k)
        eye(solid, c, 0.165 * k, 0.078 * k, 0.05 * k, [(0.6, 0.57, 0.5), (0.8, 0.77, 0.69)], sx)
        eye(solid, c + v3(0, 0.022 * k, 0.03 * k), 0.054 * k, 0.052 * k, 0.028 * k, [(0.1, 0.07, 0.06), (0.17, 0.1, 0.08)], sx)
        eye(glow, c + v3(0, 0, 0.012 * k), 0.163 * k, 0.077 * k, 0.066 * k, [hexc('#38e0c8'), hexc('#dffff6')], sx)
        eye(lids, c, 0.178 * k, 0.088 * k, 0.09 * k, [(0.34, 0.34, 0.34), (0.46, 0.46, 0.46)], sx)
    emit(name, ASH, 0, tipped(rk, M), **CRISP)
    emit(name, 'solid', 0, tipped(solid, M))
    emit(name + 'Eyes', 'glow', 0, tipped(glow, M))
    emit(name + 'Lids', ASH, 0, tipped(lids, M))


def eye(mb, c, rx, ry, rz, cols, sx):
    """Almond lens looking to +Z."""
    n, rings = 18, 4
    ids = []
    for i in range(1, rings + 1):
        e = i / rings
        row = []
        for j in range(n):
            a = j / n * math.tau
            x, y = math.cos(a) * e, math.sin(a) * e * (1 - 0.35 * abs(math.cos(a)) ** 3)
            z = math.sqrt(max(0.0, 1 - e * e))
            row.append(mb.add(c + v3(x * rx, y * ry, z * rz), norm(v3(x / rx, y / ry, z / rz + 1e-3)), mix(cols[1], cols[0], e)))
        ids.append(row)
    m = mb.add(c + v3(0, 0, rz), v3(0, 0, 1), cols[1])
    for j in range(n):
        j1 = (j + 1) % n
        mb.tri(m, ids[0][j], ids[0][j1])
        for i in range(rings - 1):
            mb.quad(ids[i][j], ids[i + 1][j], ids[i + 1][j1], ids[i][j1])


# ------------------------------------------------------------------ standing stones
def spiral(cx, cy, r, turns, n, a0=0.0, flip=1):
    return [(cx + flip * r * (i / n) ** 0.85 * math.cos(a0 + turns * math.tau * i / n), cy + r * (i / n) ** 0.85 * math.sin(a0 + turns * math.tau * i / n)) for i in range(2, n + 1)]


GLYPHS = {
    'monolithA': lambda: [spiral(0, 2.35, 0.27, 3.2, 90), [(0.0, 2.0), (0.02, 1.75), (-0.03, 1.5), (0.02, 1.25), (0, 1.0)]],
    'monolithB': lambda: [spiral(-0.17, 1.75, 0.19, 2.6, 70), spiral(0.2, 1.72, 0.19, 2.6, 70, math.pi, 1), spiral(0.0, 1.38, 0.18, 2.4, 60, 1.6)],
    'monolithC': lambda: [[(0.27 * math.cos(a) , 1.05 + 0.27 * math.sin(a)) for a in np.linspace(0, math.tau, 48)], [(0.16 * math.cos(a), 1.05 + 0.16 * math.sin(a)) for a in np.linspace(0, math.tau, 36)]]
                 + [[(math.cos(a) * 0.31, 1.05 + math.sin(a) * 0.31), (math.cos(a) * 0.41, 1.05 + math.sin(a) * 0.41)] for a in np.linspace(0, math.tau, 13)[:-1]],
    'monolithD': lambda: [[(0.16 * math.sin(t * 9.4) * (1 - 0.4 * t), 1.1 + 2.0 * t) for t in np.linspace(0, 1, 70)], spiral(0.0, 3.35, 0.2, 2.2, 60)],
}


CUT, HALF = 0.032, 0.036        # how deep and how wide (half) the signs are cut


def engraved(sdf, paths):
    """`sdf` with the lines of `paths` (x, y) cut into the side facing +Z."""
    segs = [(np.array(a), np.array(b)) for path in paths for a, b in zip(path[:-1], path[1:])]
    lo, hi = np.min([np.minimum(a, b) for a, b in segs], 0) - 0.1, np.max([np.maximum(a, b) for a, b in segs], 0) + 0.1

    def f(p):
        d = sdf(p)
        on = np.nonzero((p[:, 2] > 0) & (np.abs(d) < 0.09) & (p[:, 0] > lo[0]) & (p[:, 0] < hi[0]) & (p[:, 1] > lo[1]) & (p[:, 1] < hi[1]))[0]
        if len(on):
            q, best = p[on][:, :2], np.full(len(on), 9.0)
            for a, b in segs:
                ab = b - a
                t = np.clip(((q - a) @ ab) / (ab @ ab), 0, 1)
                best = np.minimum(best, ((q - a - t[:, None] * ab) ** 2).sum(1))
            d[on] += CUT * np.clip(1.25 * (1 - np.sqrt(best) / HALF), 0, 1)
        return d
    return f


def light_line(mb, sdf, path, w, col, lift, line):
    """A ribbon along `path`, lying in its groove."""
    P = np.array(path)
    T = np.gradient(P, axis=0)
    T = T / np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
    p = meet(sdf, np.column_stack([P, np.full(len(P), 1.2)]), np.tile((0, 0, -1.0), (len(P), 1)), 2.0)
    n = grad(sdf, p, 0.05)
    ids = [[mb.add(p[i] + v3(-T[i, 1], T[i, 0], 0) * w * s + n[i] * lift, n[i], col, (i / (len(P) - 1), float(line))) for i in range(len(P))] for s in (-1, 1)]
    for i in range(len(P) - 1):
        mb.quad(ids[0][i], ids[0][i + 1], ids[1][i + 1], ids[1][i])


def standing_stones(emit):
    """`monolithA..D` with signs cut into the side facing +Z; `<name>Sign` is the same line as light."""
    specs = {'monolithA': ((0.6, 1.95, 0.42), 0.04, 32), 'monolithB': ((0.76, 1.5, 0.44), -0.07, 38), 'monolithC': ((0.68, 1.02, 0.46), 0.05, 35), 'monolithD': ((0.52, 2.35, 0.4), -0.03, 41)}
    for name, (h, lean, seed) in specs.items():
        cy = h[1] * 0.78
        # tall slabs split from the cliff; the side with the sign has been dressed
        raw = at(Rock(seed, h, joints=5, chips=3, cracks=2, taper=0.2, rough=0.04, beds=0.02, bed=0.5, dip=0.3), (0, cy, 0))
        paths = GLYPHS[name]()
        reach = max(math.hypot(x, 0) for path in paths for x, _ in path) + 0.06
        y0, y1 = min(y for path in paths for _, y in path) - 0.08, max(y for path in paths for _, y in path) + 0.08
        panel = lambda p, raw=raw, r=reach, a=y0, b=y1, z=h[2] * 0.8, H=h: smax(smin(raw(p), smax(smax(np.abs(p[:, 0]) - min(r, H[0] * 0.86), np.abs(p[:, 1] - (a + b) / 2) - (b - a) / 2, 0.05), np.abs(p[:, 2]) - z * 0.95, 0.05), 0.12), p[:, 2] - z + 0.012 * fbm(p, 3.0, 3), 0.03)
        cut = engraved(panel, paths)

        def paint(p, n, panel=panel):                         # the cuts have kept their old dark filling
            return np.tile((0.3, 0.33, 0.36), (len(p), 1)), 0.85 * np.clip(-panel(p) / 0.012 - 0.35, 0, 1)
        rk = carve(cut, (-1.0, -0.55, -0.75), (1.0, h[1] * 1.95, 0.75), 0.014, 10000, floor=-0.5, tone=PALE_GREY, paint=paint, reach=0.7)
        glow = MB()
        for i, path in enumerate(paths):
            light_line(glow, panel, path, 0.017, hexc('#7ff5dc'), -0.004, i)
        M = rz(lean)
        emit(name, ASH, 0, tipped(rk, M), **CRISP)
        emit(name + 'Sign', 'glow', 0, tipped(glow, M))


def dolmen(emit):
    """A capstone on three uprights; one can walk in from the front (+Z) and sit on the flat stone inside (its top 0.34 m high)."""
    walls = [at(Rock(s, h, joints=5, chips=2, cracks=2, taper=0.1, rough=0.045), (x, 0.82, z), yaw) for x, z, h, yaw, s in ((-1.1, -0.35, (0.38, 1.2, 0.72), 0.2, 51), (1.1, -0.3, (0.4, 1.2, 0.68), -0.24, 57), (0.0, -1.2, (0.78, 1.2, 0.3), 0.05, 53))]
    cap = at(Rock(61, (1.98, 0.36, 1.62), joints=6, chips=3, cracks=2, stand=False, beds=0.09, bed=0.3, wear=0.14, dip=0.03), (0, 2.2, -0.32), 0.04, 0.05, 0.045)
    # cup marks on the capstone, where rain collects
    cups = [(-0.7, 0.1, 0.15), (-0.25, -0.35, 0.11), (0.2, 0.2, 0.13), (0.65, -0.3, 0.16), (0.9, 0.35, 0.1), (-1.05, -0.5, 0.1)]

    def capped(p):
        d = cap(p)
        for x, z, r in cups:
            d = np.maximum(d, (r - np.sqrt((p[:, 0] - x) ** 2 + (p[:, 2] - z) ** 2 + (p[:, 1] - 2.56 - 0.045 * x - r * 0.4) ** 2)))
        return d
    seat = at(Rock(66, (0.52, 0.22, 0.38), joints=4, chips=2, cracks=1, flat=True), (0, 0.12, 0.05))
    small = [at(Rock(70 + i, (r, r * 0.8, r * 0.85)), (x, y, z), i * 1.3) for i, (x, y, z, r) in enumerate([(-1.72, 0.02, 0.35, 0.3), (1.76, 0.0, 0.25, 0.34), (-1.62, 0.0, -1.25, 0.36), (1.5, 0.02, -1.45, 0.32), (0.55, 0.0, -1.85, 0.28), (-0.75, 1.93, -0.98, 0.17), (0.86, 1.94, -0.92, 0.16)])]
    emit('dolmen', ASH, 0, carve(union(capped, *walls, seat, *small), (-2.3, -0.4, -2.3), (2.3, 2.85, 1.6), 0.026, 13000, floor=-0.25, tone=GREY, reach=1.2), **CRISP)


# ------------------------------------------------------------------ the natural arch
def stone_arch(emit):
    """Arch of living rock about 11 m wide; the opening is roughly 5 m wide and 3.6 m high, along Z."""
    spine = np.array([(-5.2, -1.8, 0.4), (-4.65, 0.6, 0.2), (-4.0, 2.5, -0.1), (-2.75, 4.35, -0.2), (-1.0, 5.4, 0.05), (0.9, 5.5, 0.2), (2.6, 4.7, 0.15), (3.85, 2.8, -0.1), (4.5, 0.8, -0.2), (4.85, -1.8, 0.0)])
    rad = [2.35, 1.95, 1.6, 1.38, 1.28, 1.3, 1.42, 1.65, 1.9, 2.25]
    Z = np.array([1, 1, 1 / 1.3])

    def bow(p):
        q, d = p * Z, None
        for a, b, r, s in zip(spine[:-1] * Z, spine[1:] * Z, rad[:-1], rad[1:]):
            c = capsule(q, a, b, r, s)
            d = c if d is None else smin(d, c, 0.35)
        d = d + 0.42 * fbm(p, 0.42, 2, 5.0)
        # broken off along great joints, and level along the crown
        for n, c in (((0.1, 0.12, 1), 1.75), ((-0.12, 0.1, -1), 1.7), ((1, 0.32, 0.1), 6.1), ((-1, 0.3, 0.15), 6.3), ((0.05, 1, 0.03), 6.5)):
            n = norm(v3(*n))
            d = smax(d, p @ n - c, 0.12)
        return d
    body = Weathered(bow, 5, 1.3, rough=0.07, blocks=(2.3, 1.25, 1.9), shift=0.17, yaw=0.35, cracks=[(norm(v3(0.9, 0.5, 0.2)), 1.9, 0.05, 0.12), (norm(v3(-0.8, 0.6, -0.2)), 4.0, 0.05, 0.12)])
    beds = Weathered(lambda p: body(p) / 0.85, 6, 1.3, rough=0.0, beds=0.09, bed=0.62, up=(0.1, 1, -0.06))
    fallen = [at(Rock(80 + i, (r, r * f, r * 0.85), beds=0.06, bed=0.3), (x, 0.3 + r * f * 0.3, z), i * 1.9 + 0.4) for i, (x, z, r, f) in enumerate([(6.9, 1.7, 1.15, 0.65), (-7.1, -1.3, 1.25, 0.7), (-6.5, 2.3, 0.75, 0.65), (6.1, -2.5, 0.7, 0.8), (3.1, 2.75, 0.42, 0.75), (-3.0, -2.6, 0.5, 0.7), (7.6, -0.6, 0.55, 0.7)])]
    emit('stoneArch', LIVE, 0, carve(union(beds, *fallen), (-8.6, -1.6, -3.7), (8.4, 6.6, 3.7), 0.075, 16000, floor=-1.4, tone=PALE, reach=2.2), **CRISP)


# ------------------------------------------------------------------ water and rock
def spring(emit):
    """A small outcrop with a dark cleft where the mountain's water wells up. Origin at the foot of the cleft at the height of the basin;
    the water leaves towards +Z and falls 0.62 m from the lip (0, 0.62, 0.3). Places are repeated in src/world/Streams.ts."""
    main = [
        at(Rock(21, (1.12, 1.5, 1.2), chips=5, blocks=(1.5, 0.85, 1.2), shift=0.06), (-1.62, 0.75, -0.55), 0.35),
        at(Rock(27, (1.1, 1.35, 1.2), chips=5), (1.6, 0.6, -0.5), -0.4),
        at(Rock(61, (1.6, 0.5, 1.05), joints=5, stand=False, beds=0.1, bed=0.34, dip=0.04), (0.05, 1.9, -0.85), 0.08),
        at(Rock(29, (2.2, 1.5, 1.25), joints=6, chips=5, cracks=4, blocks=(1.9, 0.9, 1.4), shift=0.07), (0.2, 1.0, -2.35), 0.15),
    ]
    # the ledge the water runs out over is worn round and smooth
    ledge = at(lambda p: np.linalg.norm(np.maximum(np.abs(p) - v3(0.5, 0.26, 0.74), 0), axis=1) - 0.12 + 0.012 * fbm(p, 3.0, 2), (0.02, 0.2, -0.5), 0.05)
    small = [at(Rock(90 + i, (r, r * 0.72, r * 0.88), wear=0.2), (x, y, z), a) for i, (x, y, z, r, a) in enumerate([(-2.15, 0.12, 0.85, 0.66, 0.4), (2.1, 0.08, 0.95, 0.7, 1.1), (-1.75, -0.05, 1.95, 0.45, 0.9), (1.9, -0.05, 2.15, 0.5, 0.2),
                                                                                                                                              (-0.88, 0.05, 0.66, 0.32, 0.6), (0.95, 0.02, 0.74, 0.36, 1.4), (-2.65, 0.5, -0.1, 0.6, 0.2), (2.6, 0.42, 0.05, 0.65, 0.8)])]

    def paint(p, n):                                          # darkest where the water splashes it, green round the cleft
        wet = np.clip(1.15 - p[:, 1] * 0.75, 0, 1) * np.clip(1.7 - np.abs(p[:, 0]) * 0.75, 0, 1) * np.clip(p[:, 2] + 1.4, 0, 1)
        return np.tile((0.3, 0.36, 0.3), (len(p), 1)), 0.85 * wet
    emit('springRocks', LIVE, 0, carve(union(*main, ledge, *small), (-3.5, -1.1, -3.9), (3.5, 2.75, 2.8), 0.036, 11000, floor=-0.95, paint=paint, reach=1.2), **CRISP)
    # the cleft itself: a pocket of darkness, so that nothing behind the water shows
    dark, n = MB(), 10
    ring = [v3(0.52 * math.cos(math.tau * k / n), 0.98 + 0.5 * math.sin(math.tau * k / n), -0.62) for k in range(n)]
    c = dark.add(v3(0, 0.98, -0.62), v3(0, 0, 1), (0.012, 0.012, 0.01))
    ids = [dark.add(p, v3(0, 0, 1), (0.02, 0.018, 0.014)) for p in ring]
    for k in range(n):
        dark.tri(c, ids[k], ids[(k + 1) % n])
    emit('springRocks', 'solid', 0, dark)


def jump_rock(emit):
    """Origin in the middle of the level top; +Z towards the water, steps down behind it, the foot 6.5 m below."""
    flat = dict(flat=True, joints=4, chips=2)
    parts = [
        at(Rock(101, (1.42, 0.85, 1.46), **flat), (0, -0.85, 0), 0.1),
        at(Rock(102, (1.95, 1.5, 1.85), joints=8, chips=6, cracks=4, blocks=(2.0, 1.1, 1.7), shift=0.09), (-0.15, -2.6, -0.15), 0.5),
        at(Rock(103, (2.4, 1.95, 2.2), joints=8, chips=6, cracks=4, beds=0.05, bed=0.7), (0.25, -4.9, 0.1), -0.3),
        at(Rock(104, (1.15, 1.3, 1.25)), (1.75, -4.6, 0.9), 0.7), at(Rock(105, (1.0, 1.05, 1.05)), (-1.7, -4.3, 1.1), 0.2),
    ] + [at(Rock(110 + k, (0.98 + 0.05 * (k % 2), 0.7, 0.66), **flat), (0.12 * (-1) ** k, -0.4 * (k + 1) - 0.7, -1.62 - 0.56 * k), 0.12 * (-1) ** k) for k in range(5)]

    def paint(p, n):                                          # dark and slick near the water, 4.65 m under the top
        return np.tile((0.3, 0.34, 0.3), (len(p), 1)), 0.8 * np.clip((-3.4 - p[:, 1]) / 1.2, 0, 1)
    emit('jumpRock', LIVE, 0, carve(union(*parts), (-3.2, -7.0, -4.7), (3.4, 0.25, 2.9), 0.046, 11000, floor=-6.8, paint=paint, reach=1.4), **CRISP)


# ------------------------------------------------------------------ climbing boulders
def boulders(emit):
    """Two boulders to climb on with bolted holds: (a) wide and low, (b) a leaning tooth."""
    for name, seed, h, y, kw, cols in (('boulderA', 28, (1.95, 1.3, 1.45), 0.88, dict(chips=5, cracks=4), HOLDS[:2]), ('boulderB', 19, (1.35, 1.6, 1.45), 1.15, dict(chips=4, beds=0.05, bed=0.6), HOLDS[1:])):
        rock = at(Rock(seed, h, joints=9, **kw), (0, y, 0))
        body = carve(rock, (-2.3, -0.5, -1.9), (2.3, 3.1, 1.9), 0.036, 3200, floor=-0.3)
        solid, rng = MB(), random.Random(seed)
        for c, ang in zip(cols, (0.35, 2.4)):
            for k in range(13):                               # holds from knee height to the top, a hand apart, to the left and to the right
                y1, a = 0.35 + k * 0.17, ang + (0.24 if k % 2 else -0.24) + 0.16 * math.sin(k * 2.1 + ang)
                d = v3(math.sin(a), 0, math.cos(a))
                p = meet(rock, d * 3 + v3(0, y1, 0), -d, 5.0)
                n = grad(rock, p, 0.06)[0]
                if n[1] > 0.8 or float(p[0] @ d) < 0.15:
                    continue
                hold(solid, ['jug', 'sloper', 'pinch', 'crimp'][k % 4], c, p[0], n, rng.random() * 0.6 - 0.3, 0.9)
        emit(name, LIVE, 0, body, **CRISP)
        emit(name, 'solid', 0, solid, custom_normals=False, sharp_angle=40)


# ------------------------------------------------------------------ underfoot
def flagstone(seed, w, d, thick):
    """A slab with a broken outline, its top trodden smooth at `thick` above the ground."""
    rng = np.random.default_rng(seed)
    n = int(rng.integers(6, 8))
    ang = np.sort((np.arange(n) + rng.uniform(-0.28, 0.28, n)) / n * math.tau)
    sides = [(np.array([math.cos(a) / w, math.sin(a) / d]), rng.uniform(0.84, 1.0)) for a in ang]

    def f(p):
        e = None
        for s, c in sides:
            l = np.linalg.norm(s)
            k = (p[:, [0, 2]] @ s - c) / l
            e = k if e is None else smax(e, k, 0.03)
        e = e + 0.018 * fbm(p * v3(1, 0.4, 1), 9.0, 3, seed)
        worn = 0.012 * np.clip(1 - (p[:, 0] / w) ** 2 - (p[:, 2] / d) ** 2, 0, 1)
        step = 0.012 * (value(p * v3(4, 0, 4) + seed) > 0.25)              # a flake of the top layer has come off
        return smax(e + np.clip(0.06 - (thick - p[:, 1]), 0, 0.06) * 0.35, p[:, 1] - thick + worn + step + 0.006 * fbm(p, 12.0, 3), 0.02) * 0.8
    return f


def step_stones(emit):
    """Flat field stones to walk on, about 0.65 m across, 0.1 m above the ground plane."""
    for name, seed, w, d in (('stepStoneA', 5, 0.37, 0.3), ('stepStoneB', 12, 0.33, 0.34)):
        emit(name, LIVE + '-trod', 0, carve(flagstone(seed, w, d, 0.1), (-0.5, -0.26, -0.5), (0.5, 0.18, 0.5), 0.0125, 900, floor=-0.2, tone=(1.15, 1.28, 1.42), reach=0.35), **CRISP)


def cairn_stones(emit):
    """Six flattish stones for stacking, largest first: `cairnStone0` … `cairnStone5`, origin on the underside.
    `cairnBase` is the slab they are stacked on, with loose stones lying round it."""
    def pebble(seed, r, h):
        """From the river: worn round, level enough above and below to lie on another."""
        rng = np.random.default_rng(seed)
        a, o = rng.uniform(0.82, 1.0), rng.uniform(0, 30, 3)

        def f(p):
            q = p / v3(r, h, r * a) + 0.12 * np.stack([value(p * 0.9 / r + o), 0 * p[:, 0], value(p * 0.9 / r + o + 5)], 1)
            k = (np.abs(q[:, 0]) ** 2.3 + np.abs(q[:, 2]) ** 2.3) ** (2.6 / 2.3) + np.abs(q[:, 1]) ** 2.6
            return (k ** (1 / 2.6) - 1) * h * 0.8 + 0.01 * h * fbm(p, 6 / r, 2, o[0])
        return f
    tones = [(1.5, 1.4, 1.26), (1.95, 1.84, 1.66), (1.25, 1.2, 1.12), (2.0, 1.75, 1.45), (1.45, 1.4, 1.3), (2.2, 2.12, 1.95)]
    for i, (r, h) in enumerate([(0.3, 0.115), (0.25, 0.1), (0.21, 0.09), (0.17, 0.08), (0.135, 0.07), (0.105, 0.06)]):
        mb = carve(at(pebble(500 + i, r, h), (0, h, 0)), (-r * 1.3, -h * 0.4, -r * 1.3), (r * 1.3, h * 2.4, r * 1.3), h / 9, 420, tone=tones[i], reach=0.4)
        lo, hi = min(p[1] for p in mb.v), max(p[1] for p in mb.v)
        mb.v = [(x, (y - lo) / (hi - lo) * h * 2, z) for x, y, z in mb.v]
        emit(f'cairnStone{i}', 'tri-stone-whole', 0, mb,       # (they are carried about: their skin must go with them)
              custom_normals=False, sharp_angle=60)
    around = [at(pebble(600 + k, 0.1 + 0.011 * (k * 5 % 9), 0.05 + 0.004 * (k % 4)), (math.cos(k * 0.9 + 0.3) * (0.78 + 0.03 * (k * 3 % 7)), 0.03, math.sin(k * 0.9 + 0.3) * (0.78 + 0.03 * (k * 3 % 7))), k * 1.1) for k in range(7)]
    slab = at(Rock(9, (0.66, 0.24, 0.58), flat=True, joints=5, chips=2, cracks=1), (0, -0.04, 0))
    emit('cairnBase', LIVE, 0, carve(union(slab, *around), (-1.15, -0.3, -1.15), (1.15, 0.3, 1.15), 0.018, 2600, floor=-0.2, tone=PALE, reach=0.5), **CRISP)


#: what build_stones.py makes, the slowest first
PARTS = {
    'headA': lambda emit: stone_head(emit, 'stoneHeadA', 5, 3.4, True, True), 'headB': lambda emit: stone_head(emit, 'stoneHeadB', 8, 2.7, False, False),
    'arch': stone_arch, 'standing': standing_stones, 'spring': spring, 'jump': jump_rock, 'dolmen': dolmen,
    'big': big, 'middling': middling, 'small': small, 'boulders': boulders, 'steps': step_stones, 'cairn': cairn_stones,
}
