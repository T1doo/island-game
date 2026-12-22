"""What stands on and round the lake in the western forest: lotus, paper lanterns, the bamboo raft, the water slide, the
jetty, the plank bridge over the brook, frogs. Part of forest.glb. The slide's line and the ground under it repeat
SLIDE in src/world/Lake.ts and the height of the terrain there: change them together."""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import out
from skit import DARK, FLAME, IRON, ROPE, WARM, WHITE, WOOD, lashing, lathe, post, rope, sphere, torus

PLAIN = (-1, 0)
CANE, CANE_OLD, CANE_GREEN = hexc('#dcc583'), hexc('#c2a262'), hexc('#a8b55e')


def both(mb, rows, cols):
    """A thin curved surface through rows of points, seen from both sides."""
    n, m = len(rows), len(rows[0])
    P = [[np.array(p, dtype=float) for p in row] for row in rows]
    for side in (1, -1):
        ids = []
        for i in range(n):
            line = []
            for j in range(m):
                du = P[min(i + 1, n - 1)][j] - P[max(i - 1, 0)][j]
                dv = P[i][min(j + 1, m - 1)] - P[i][max(j - 1, 0)]
                c = np.cross(dv, du)
                nn = c / (np.linalg.norm(c) or 1) * side
                line.append(mb.add(P[i][j] + nn * 0.0008, nn, cols(i / (n - 1), j / (m - 1)), PLAIN))
            ids.append(line)
        for i in range(n - 1):
            for j in range(m - 1):
                q = (ids[i][j], ids[i + 1][j], ids[i + 1][j + 1], ids[i][j + 1])
                mb.quad(*q) if side < 0 else mb.quad(*q[::-1])


# ------------------------------------------------------------------ lotus
def pad(emit, name, seed, R, rim):
    """A leaf lying on the water, notched to the middle, veined, the edge curling up."""
    rng = random.Random(seed)
    mb = MB()
    n = 30
    g0, g1, red = hexc('#3f7a35'), hexc('#6aa347'), hexc('#8d5a3c')
    ph = rng.uniform(0, 6)
    rings = [0.0, 0.34, 0.68, 0.92, 1.0]
    ids = []
    for q, r in enumerate(rings):
        row = []
        for k in range(n + 1):
            a = 0.13 + (math.tau - 0.26) * k / n
            rr = R * r * (1 + 0.035 * math.sin(a * 5 + ph) * r)
            y = 0.012 + (rim * (r - 0.68) / 0.32 * (0.75 + 0.25 * math.sin(a * 3 + ph)) if r > 0.68 else 0) + 0.004 * (k % 2) * r
            vein = k % 3 == 0
            c = mix(g1, g0, 0.25 + 0.6 * r)
            c = shade(c, 1.22 if vein and r < 0.95 else 0.96 + rng.uniform(-0.05, 0.05))
            if r > 0.9:
                c = mix(c, red, 0.35 if r < 1 else 0.6)
            nn = norm(UP - v3(math.cos(a), 0, math.sin(a)) * (0.55 if r > 0.68 else 0.0) * rim / 0.06)
            row.append(mb.add(v3(math.cos(a) * rr, y, math.sin(a) * rr), nn, c, PLAIN))
        ids.append(row)
    for q in range(len(rings) - 1):
        for k in range(n):
            a, b, c, d = ids[q][k], ids[q][k + 1], ids[q + 1][k + 1], ids[q + 1][k]
            mb.tri(a, c, d) if q == 0 else mb.quad(a, b, c, d)
    # the underside of the curled edge
    low = [mb.add(v3(math.cos(0.13 + (math.tau - 0.26) * k / n) * R * 0.86, -0.02, math.sin(0.13 + (math.tau - 0.26) * k / n) * R * 0.86), v3(math.cos(0.13 + (math.tau - 0.26) * k / n), -0.3, math.sin(0.13 + (math.tau - 0.26) * k / n)), shade(red, 0.8), PLAIN) for k in range(n + 1)]
    top = [mb.add(mb.verts[ids[-1][k]] if hasattr(mb, 'verts') else v3(math.cos(0.13 + (math.tau - 0.26) * k / n) * R, 0.012 + rim, math.sin(0.13 + (math.tau - 0.26) * k / n) * R), v3(math.cos(0.13 + (math.tau - 0.26) * k / n), -0.1, math.sin(0.13 + (math.tau - 0.26) * k / n)), red, PLAIN) for k in range(n + 1)]
    for k in range(n):
        mb.quad(low[k], top[k], top[k + 1], low[k + 1])
    emit(name, 'solid', 0, mb)


def petal(mb, base, yaw, L, W, tilt, curl, c0, c1, seg=5):
    """One pointed, cupped petal that rises from `base` leaning out by `tilt` (0 upright, pi/2 flat)."""
    M = rot_y(yaw)
    rows = []
    for i in range(seg + 1):
        t = i / seg
        w = W * (math.sin(math.pi * min(1, t * 0.86 + 0.1)) ** 0.8) * (1 if t < 1 else 0.05)
        a = tilt - curl * t * t
        y, z = L * t * math.cos(a), L * t * math.sin(a)
        rows.append([np.array(base) + M @ v3(s * w, y + 0.28 * w * s * s, z - 0.5 * w * s * s) for s in (-1, 0, 1)])
    both(mb, rows, lambda u, v: shade(mix(c0, c1, u ** 1.6), 1.06 if v == 0.5 else 0.97))


def bloom(mb, at, size, open_, c0, c1, seed=0):
    rng = random.Random(seed)
    at = np.array(at, dtype=float)
    for ring, (n, L, W, tilt) in enumerate(((8, 1.0, 0.27, 1.22), (8, 0.95, 0.25, 0.86), (6, 0.8, 0.22, 0.5))):
        for k in range(n):
            petal(mb, at + UP * 0.05 * ring * size, (k + 0.5 * ring) / n * math.tau + rng.uniform(-0.08, 0.08), L * size * rng.uniform(0.94, 1.05), W * size, tilt * open_, 0.42, c0, c1)
    lathe(mb, [(0.02 * size, 0.02), (0.15 * size, 0.2 * size), (0.19 * size, 0.33 * size)], 12, hexc('#d9cf5a'), at=tuple(at), cols=[hexc('#a5b04a'), hexc('#cfd05e'), hexc('#e6de78')], cap=True)
    for k in range(18):
        a = k * 2.4
        d = v3(math.cos(a), 0, math.sin(a))
        cylinder(mb, at + d * 0.17 * size + UP * 0.12 * size, at + d * (0.27 + 0.04 * (k % 3)) * size + UP * 0.34 * size, 0.006 * size, 0.013 * size, 4, hexc('#f2c23c'), col1=hexc('#ffe27a'))


def lotus(emit):
    pad(emit, 'lotusPadA', 1, 0.5, 0.035)
    pad(emit, 'lotusPadB', 2, 0.62, 0.075)
    pad(emit, 'lotusPadC', 3, 0.36, 0.02)
    stem = hexc('#5b8a3e')
    for name, c0, c1, h, op in (('lotusPink', hexc('#fdeef2'), hexc('#ec6f9c'), 0.34, 1.0), ('lotusWhite', hexc('#fffdf2'), hexc('#fbe3ea'), 0.1, 1.08)):
        mb = MB()
        tube(mb, [v3(0.02, -0.6, 0), v3(0, 0, 0.01), v3(0, h, 0)], [0.012, 0.014, 0.016], 7, [stem] * 3, [(0, 0)] * 3)
        bloom(mb, (0, h, 0), 0.24, op, c0, c1, seed=5)
        emit(name, 'solid', 0, mb)
    mb = MB()                                   # a bud, and a leaf held above the water
    tube(mb, [v3(0, -0.6, 0), v3(0.03, 0.2, 0.02), v3(0.0, 0.52, 0.05)], [0.012, 0.012, 0.014], 7, [stem] * 3, [(0, 0)] * 3)
    for k in range(6):
        petal(mb, (0, 0.51, 0.05), k / 6 * math.tau, 0.2, 0.062, 0.34, 0.62, hexc('#e9f0c8'), hexc('#e2558a'))
    emit('lotusBud', 'solid', 0, mb)
    for name, h, R, seed in (('lotusLeafA', 0.62, 0.36, 4), ('lotusLeafB', 0.4, 0.3, 9)):
        rng = random.Random(seed)
        mb = MB()
        lean = v3(rng.uniform(-0.08, 0.08), 0, rng.uniform(-0.08, 0.08))
        tube(mb, [v3(0, -0.6, 0), lean * 0.4 + UP * h * 0.5, lean + UP * h], [0.013, 0.012, 0.011], 7, [stem] * 3, [(0, 0)] * 3)
        n = 22
        rows = []
        for r in (0.02, 0.4, 0.75, 1.0):
            rows.append([lean + v3(math.cos(k / n * math.tau) * R * r, h + 0.3 * R * r * r * (1 + 0.35 * math.sin(k / n * math.tau * 4 + seed)) - (0.12 * R if r == 1.0 else 0) * (k % 2) * 0.5, math.sin(k / n * math.tau) * R * r) for k in range(n + 1)])
        both(mb, rows, lambda u, v: shade(mix(hexc('#86b85a'), hexc('#4c8a3c'), 0.2 + 0.7 * u), 1.14 if round(v * 22) % 3 == 0 else 0.97))
        emit(name, 'solid', 0, mb)


def lantern(emit):
    """A paper lotus with a candle, 0.36 m across, floating: the water line is y = 0."""
    solid, glow = MB(), MB()
    lathe(solid, [(0.12, -0.03), (0.15, 0.0), (0.145, 0.025)], 14, hexc('#4f8a48'), cap=True)
    for k in range(8):
        petal(solid, (0, 0.012, 0), k / 8 * math.tau, 0.2, 0.062, 1.3, 0.5, hexc('#5fa052'), hexc('#8cc46c'), 4)
    for k in range(8):
        petal(glow, (0, 0.02, 0), (k + 0.5) / 8 * math.tau, 0.185, 0.058, 0.95, 0.55, hexc('#ffc27a'), hexc('#f2588a'), 4)
    for k in range(6):
        petal(glow, (0, 0.03, 0), k / 6 * math.tau, 0.15, 0.05, 0.5, 0.4, hexc('#ffe2a0'), hexc('#ff86a8'), 4)
    cylinder(solid, v3(0, 0.02, 0), v3(0, 0.09, 0), 0.022, 0.021, 10, hexc('#fff3dc'))
    lathe(glow, [(0.008, 0.092), (0.014, 0.108), (0.008, 0.13), (0.001, 0.15)], 7, FLAME, cols=[hexc('#ff9a3c'), hexc('#ffd66b'), hexc('#fff0a8'), hexc('#fff8d8')])
    out(emit, 'lotusLantern', solid=solid, glow=glow)


# ------------------------------------------------------------------ bamboo
def cane(mb, pts, r, col=CANE, sides=9, node=0.42, r1=None, coarse=False):
    """A bamboo pole through the points, thickened at its nodes."""
    pts = [np.array(p, dtype=float) for p in pts]
    seg = [np.linalg.norm(b - a) for a, b in zip(pts, pts[1:])]
    L = sum(seg)
    r1 = r if r1 is None else r1

    def at(s):
        for a, b, l in zip(pts, pts[1:], seg):
            if s <= l:
                return a + (b - a) * (s / l)
            s -= l
        return pts[-1]
    ss, rr, cc = [0.0], [r], [shade(col, 0.8)]
    s = node * 0.6
    while s < L - 0.06:
        rad = r + (r1 - r) * s / L
        for ds, f, c in ((-0.022, 0.97, 1.03), (0.0, 1.15, 0.72)) if coarse else ((-0.02, 0.98, 0.95), (0.0, 1.14, 0.72), (0.02, 0.98, 1.05)):
            ss.append(s + ds); rr.append(rad * f); cc.append(shade(col, c))
        s += node
    ss.append(L); rr.append(r1); cc.append(shade(col, 0.85))
    if len(pts) > 2:                              # keep the bends
        for k in range(1, len(pts) - 1):
            q = sum(seg[:k])
            if min(abs(q - x) for x in ss) > 0.03:
                i = next(i for i, x in enumerate(ss) if x > q)
                ss.insert(i, q); rr.insert(i, r + (r1 - r) * q / L); cc.insert(i, col)
    tube(mb, [at(x) for x in ss], rr, sides, cc, [(0, 0)] * len(ss))


def tie(mb, p, axis, r, h=0.1, col=ROPE):
    p, axis = np.array(p, dtype=float), norm(np.array(axis, dtype=float))
    for k in range(3 if h > 0.13 else 2):
        c = p + axis * (k - (1 if h > 0.13 else 0.5)) * h / 3
        cylinder(mb, c - axis * h * 0.16, c + axis * h * 0.16, r * (1.0 + 0.04 * (k % 2)), r, 8, shade(col, 0.92 + 0.08 * (k % 2)), cap=False)


def raft(emit):
    """Bamboo raft, bow to +Z, 4.4 m; floats with y = 0 on the water; the deck is at y = 0.13."""
    solid, glow = MB(), MB()
    cane_ = solid
    for k in range(-4, 5):
        x = k * 0.148
        up = 0.24 - 0.012 * k * k
        z0, z1 = -2.05 + 0.03 * (k * k % 5), 1.5
        cane(cane_, [v3(x, 0.055, z0), v3(x, 0.055, z1 - 0.3), v3(x, 0.1, z1 + 0.25), v3(x, 0.05 + up, z1 + 0.8)], 0.073, [CANE, CANE_OLD, CANE_GREEN][(k * 7) % 3], sides=10, node=0.5)
    for z in (-1.7, -0.55, 0.6, 1.45):
        y = 0.145 if z < 1.2 else 0.17
        cane(cane_, [v3(-0.7, y, z), v3(0.7, y, z)], 0.036, CANE_OLD, sides=8, node=0.35)
        for k in range(-4, 5, 2):
            for s in (-1, 1):
                rope(solid, v3(k * 0.148 - 0.06, y - 0.05, z + s * 0.05), v3(k * 0.148 + 0.06, y + 0.045, z - s * 0.02), -0.004, 0.011, 4, 5)
    # a stool of split cane, a creel, and a lantern on a bent rod over the stern
    for x in (-0.2, 0.2):
        for z in (-1.35, -1.05):
            cane(cane_, [v3(x, 0.13, z), v3(x, 0.42, z)], 0.02, CANE_OLD, sides=7, node=0.2)
    for k in range(6):
        cane(cane_, [v3(-0.25, 0.435, -1.38 + k * 0.072), v3(0.25, 0.435, -1.38 + k * 0.072)], 0.027, shade(CANE, 0.96 + 0.05 * (k % 2)), sides=7, node=0.24)
    lathe(solid, [(0.12, 0.13), (0.17, 0.24), (0.15, 0.36), (0.1, 0.42), (0.12, 0.45)], 14, hexc('#a97c45'), at=(-0.42, 0, 0.1), cols=[shade(hexc('#a97c45'), f) for f in (0.8, 1.0, 0.86, 1.05, 0.9)], cap=True)
    for y in (0.2, 0.3, 0.38):
        torus(solid, (-0.42, y, 0.1), 0.165 if y < 0.35 else 0.14, 0.009, hexc('#7d5a30'), 16, 5)
    cane(cane_, [v3(0.5, 0.1, -1.85), v3(0.5, 1.2, -1.92), v3(0.5, 1.72, -1.75), v3(0.5, 1.8, -1.45)], 0.02, CANE_GREEN, sides=7, node=0.3, r1=0.012)
    rope(solid, v3(0.5, 1.8, -1.46), v3(0.5, 1.63, -1.46), 0, 0.006, 2, 5)
    paper(solid, glow, v3(0.5, 1.47, -1.46), 0.12)
    out(emit, 'bambooRaft', solid=solid, glow=glow)
    p = MB()                                       # the pole: its foot at y = 0
    cane(p, [v3(0, 0, 0), v3(0, 3.7, 0)], 0.027, CANE_GREEN, sides=9, node=0.36, r1=0.019)
    out(emit, 'raftPole', solid=p)


def paper(solid, glow, c, r):
    """A round paper lantern hanging with its middle at c."""
    prof = [(r * math.sin(math.pi * (0.1 + 0.8 * k / 8)), -r * 0.95 * math.cos(math.pi * (0.1 + 0.8 * k / 8))) for k in range(9)]
    lathe(glow, prof, 16, hexc('#ffb85c'), at=tuple(c), cols=[hexc('#f08a3c') if k % 2 else hexc('#ffc873') for k in range(9)])
    for s in (-1, 1):
        lathe(solid, [(r * 0.36, 0), (r * 0.38, 0.02), (r * 0.3, 0.03)], 14, hexc('#5a2f22'), at=(c[0], c[1] + s * r * 0.92 - (0.0 if s > 0 else 0.025), c[2]), cap=True)
    for k in range(5):
        cylinder(solid, c - UP * r * 0.93 + v3(math.cos(k * 1.26), 0, math.sin(k * 1.26)) * 0.012, c - UP * (r * 0.93 + 0.09) + v3(math.cos(k * 1.26), 0, math.sin(k * 1.26)) * 0.02, 0.004, 0.003, 4, hexc('#c93f3a'))


def frog(emit):
    """Sitting frog, nose to +Z, 0.11 m."""
    mb = MB()
    g, belly, dark = hexc('#5fa53a'), hexc('#e6e5a8'), hexc('#3c7429')
    rows, n = 9, 14
    ids = []
    for i in range(rows + 1):
        t = i / rows
        z = -0.055 + 0.115 * t
        w = 0.036 * math.sin(math.pi * min(1, t * 0.93 + 0.05)) ** 0.6 * (1.05 if t < 0.6 else 1.0)
        cy = 0.028 + 0.022 * math.sin(t * 2.1)
        h = 0.028 * math.sin(math.pi * min(1, t * 0.9 + 0.06)) ** 0.7
        row = []
        for k in range(n):
            a = k / n * math.tau
            d = v3(math.cos(a), math.sin(a), 0)
            c = belly if d[1] < -0.25 else (dark if abs(abs(d[0]) - 0.45) < 0.14 and d[1] > 0 else g)
            row.append(mb.add(v3(d[0] * w, cy + d[1] * h, z), norm(d + v3(0, 0, (t - 0.5) * 1.6)), c, PLAIN))
        ids.append(row)
    for i in range(rows):
        for k in range(n):
            j = (k + 1) % n
            mb.quad(ids[i][k], ids[i][j], ids[i + 1][j], ids[i + 1][k])
    for s in (-1, 1):
        sphere(mb, v3(s * 0.021, 0.071, 0.03), 0.0115, g, 9)
        sphere(mb, v3(s * 0.026, 0.0725, 0.034), 0.0085, hexc('#e9c24a'), 9)
        sphere(mb, v3(s * 0.0305, 0.073, 0.037), 0.005, hexc('#17150f'), 7)
        sphere(mb, v3(s * 0.036, 0.024, -0.028), 0.021, g, 10, squash=(0.75, 0.8, 1.35))         # folded hind leg
        tube(mb, [v3(s * 0.04, 0.012, -0.048), v3(s * 0.05, 0.007, -0.012), v3(s * 0.056, 0.004, 0.012)], [0.007, 0.006, 0.004], 6, [g, dark, g], [(0, 0)] * 3)
        tube(mb, [v3(s * 0.026, 0.034, 0.022), v3(s * 0.037, 0.016, 0.031), v3(s * 0.036, 0.004, 0.042)], [0.009, 0.006, 0.0045], 6, [g, g, dark], [(0, 0)] * 3)
        for q in (-0.5, 0, 0.5):
            tube(mb, [v3(s * 0.036, 0.004, 0.042), v3(s * 0.036 + math.sin(q + s * 0.2) * 0.013, 0.002, 0.042 + math.cos(q) * 0.013)], [0.0028, 0.0034], 5, [dark, g], [(0, 0)] * 2)
            tube(mb, [v3(s * 0.056, 0.004, 0.012), v3(s * 0.056 + math.sin(q + s * 0.4) * 0.02, 0.002, 0.012 + math.cos(q) * 0.02)], [0.003, 0.004], 5, [dark, g], [(0, 0)] * 2)
    emit('frog', 'solid', 0, mb)


def build_lake(emit):
    lotus(emit)
    lantern(emit)
    raft(emit)
    frog(emit)
