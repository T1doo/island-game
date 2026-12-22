"""「林风阁」 in the forest clearing (site at x -95, z 106, turned once: +z looks east over the lawn to the trail).

An open timber pavilion of two floors under double eaves, on a stone terrace:
  ground floor  cookhouse and long tables, open on all sides
  first floor   tables for board games behind a lattice railing, lanterns under a tent of rafters
In front a pergola in flower leads from the terrace to the trail.
"""
import math
import random

import paving
from arch import Villa

F0, F1 = 0.0, 3.55
C0 = 3.27
A = 4.7                                         # posts of the ground floor: distance of the outer rows from the middle
B = 3.7                                         # posts of the first floor
TER = 6.3                                       # half width of the terrace
EAVE, SKIRT = 6.35, 0.42                        # the lower roof: reach of its eaves, fall per metre
Y1 = 2.62                                       # its underside at the eaves
TOPY, TOPR, TOPP = 6.05, 5.3, 0.62              # the upper roof: underside at the eaves, reach, fall
PERG = (8.2, 17.4)                              # the pergola, from .. to
PROBE_BOUNDS = (-7.5, -0.8, -7.5, 7.5, 10.5, 16.5)
STEP = 0.15
# the way of the stone trail past the clearing, as src/world/Trail.ts lays it (middle line, in the building's own metres), and half its width
TRAIL = [(106 - z, x + 95) for x, z in ((-79.01, 114.97), (-77.91, 113.29), (-76.91, 111.55), (-75.97, 109.73), (-75.11, 107.88), (-74.37, 106.05), (-73.75, 104.18), (-73.29, 102.22), (-72.98, 100.29), (-72.75, 98.31))]
TRAIL_HALF = 1.12
STAIR = (-4.62, -3.5, 3.1, -1.7)                # x0, x1, foot and head in z


def build():
    v = Villa('grove')
    terrace(v)
    frame(v)
    roofs(v)
    pergola(v)
    import shore_items  # noqa: F401
    import villa_grove_rooms
    villa_grove_rooms.furnish(v)
    v.col.extra['kit'] = 'shore_kit'
    return v


def terrace(v):
    S = 'fieldstone'
    v.slab(-TER, -TER, TER, TER, F0, 0.14, 'floor_stone', 'concrete', edge='travertine', lm_bottom=0, skip='D', lod='top')
    v.block(-TER + 0.08, -1.6, -TER + 0.08, TER - 0.08, F0 - 0.14, TER - 0.08, S, skip='UD', lm=0.35, lod=True)
    for k in range(3):                                                          # steps: front, and south towards the lawn
        q = TER + k * 0.36
        y = F0 - STEP * (k + 1)
        v.block(-2.0, -1.6, q, 2.0, y, q + 0.36, 'travertine', skip='D', lm=0.5)
        v.block(-q - 0.36, -1.6, -1.5, -q, y, 1.5, 'travertine', skip='D', lm=0.5)
    for (x, z) in ((-2.35, TER + 0.36), (2.35, TER + 0.36), (-TER - 0.36, -1.85), (-TER - 0.36, 1.85)):       # posts beside them
        v.block(x - 0.27, -1.6, z - 0.27, x + 0.27, F0 + 0.36, z + 0.27, S, skip='D', lm=0.5)
        v.trim.box(x - 0.31, F0 + 0.36, z - 0.31, x + 0.31, F0 + 0.44, z + 0.31, 'travertine')


def lattice(v, x0, z0, x1, z1, y, h=0.95):
    """Railing of slim bars crossing on the diagonal between posts, as in a garden pavilion."""
    L = 'larch'
    along_x = abs(z1 - z0) < 1e-6
    a, b = (min(x0, x1), max(x0, x1)) if along_x else (min(z0, z1), max(z0, z1))
    c = z0 if along_x else x0
    P = lambda s, yy, d=0.0: (s, yy, c + d) if along_x else (c + d, yy, s)      # noqa: E731
    v.beam(P(a, y + h - 0.03), P(b, y + h - 0.03), 0.09, 0.07, L)
    v.beam(P(a, y + 0.13), P(b, y + 0.13), 0.06, 0.06, L)
    v.beam(P(a, y + h - 0.2), P(b, y + h - 0.2), 0.045, 0.045, L)
    n = max(1, round((b - a) / 0.62))
    for i in range(n + 1):
        s = a + (b - a) * i / n
        v.beam(P(s, y + 0.1), P(s, y + h - 0.05), 0.045, 0.045, L, caps=False, up=(1, 0, 0) if not along_x else (0, 0, 1))
        if i < n:
            e = a + (b - a) * (i + 1) / n
            m, r, ym, ry = (s + e) / 2, (e - s) / 2, y + (h - 0.07) / 2, (h - 0.33) / 2
            for (p, q) in (((m - r, ym), (m, ym + ry)), ((m, ym + ry), (m + r, ym)), ((m + r, ym), (m, ym - ry)), ((m, ym - ry), (m - r, ym))):
                v.beam(P(*p), P(*q), 0.03, 0.03, L, caps=False)
    t = 0.1
    if along_x:
        v.col.box(a, y, c - t, b, y + h, c + t, False)
    else:
        v.col.box(c - t, y, a, c + t, y + h, b, False)


def frame(v):
    L, S = 'larch', 'travertine'
    grid = (-A, -A / 3, A / 3, A)
    outer = [(x, z) for x in grid for z in grid if abs(x) == A or abs(z) == A]
    for (x, z) in outer:
        v.block(x - 0.21, F0, z - 0.21, x + 0.21, F0 + 0.34, z + 0.21, S, skip='D', lm=0.6)
        v.trim.box(x - 0.11, F0 + 0.34, z - 0.11, x + 0.11, 3.0, z + 0.11, L)
        v.col.box(x - 0.12, F0 + 0.34, z - 0.12, x + 0.12, 3.0, z + 0.12, False)
        for (dx, dz) in ((0, 1), (0, -1), (1, 0), (-1, 0)):                       # curved-looking braces in two pieces
            if (abs(x) == A and dz and abs(z + dz * 0.8) <= A) or (abs(z) == A and dx and abs(x + dx * 0.8) <= A):
                v.beam((x, 2.35, z), (x + dx * 0.32, 2.72, z + dz * 0.32), 0.08, 0.1, L, up=(dz, 0, dx))
                v.beam((x + dx * 0.32, 2.72, z + dz * 0.32), (x + dx * 0.8, 2.93, z + dz * 0.8), 0.08, 0.1, L)
    for s in (-A, A):                                                           # ring beam
        v.beam((-A - 0.3, 3.0, s), (A + 0.3, 3.0, s), 0.17, 0.22, L)
        v.beam((s, 3.0, -A - 0.3), (s, 3.0, A + 0.3), 0.17, 0.22, L)
    x0, x1, zf, zh = STAIR
    hole = (x0 - 0.02, zh, x1 + 0.04, zf - 1.3)
    q = B + 0.55
    v.slab(-q - 0.42, -q, q, q, F1, 0.28, 'wood_floor', 'larch_board', edge=L, holes=[hole], lm_top=1.0, lod='side', shade=True)
    for z in (-3.6, -1.8, 0.0, 1.8, 3.6):                                       # joists
        v.trim.box(x1 + 0.1 if zh - 0.2 < z < zf - 1.2 else -q - 0.3, C0 - 0.19, z - 0.07, q, C0, z + 0.07, L, skip='U')
    v.stair(x0, x1, zf, zh, F0, F1, 21, axis='z', tread=L, open_sides=('+', '-'), through=True, timber=L)
    lattice(v, x1 + 0.06, zh, x1 + 0.06, zf - 1.3, F1)
    lattice(v, x0 - 0.02, zf - 1.28, x1 + 0.06, zf - 1.28, F1)
    # railing between the upper posts
    e = B + 0.32
    w = -e - 0.42
    for (xa, za, xb, zb) in ((w, e, e, e), (w, -e, e, -e), (e, -e, e, e), (w, -e, w, e)):
        lattice(v, xa, za, xb, zb, F1)
    for x in (w, -B / 3 - 0.1, B / 3, e):
        for z in (-e, e):
            v.trim.box(x - 0.085, F1, z - 0.085, x + 0.085, TOPY + 0.35, z + 0.085, L)
            v.col.box(x - 0.1, F1, z - 0.1, x + 0.1, TOPY, z + 0.1, False)
            for d in (-1, 1):
                if w - 0.1 < x + d * 0.6 < e + 0.1:
                    v.beam((x, TOPY - 0.5, z), (x + d * 0.6, TOPY + 0.12, z), 0.07, 0.08, L)
    for z in (-B / 3, B / 3):
        for x in (w, e):
            v.trim.box(x - 0.085, F1, z - 0.085, x + 0.085, TOPY + 0.35, z + 0.085, L)
            v.col.box(x - 0.1, F1, z - 0.1, x + 0.1, TOPY, z + 0.1, False)
    yb = TOPY + (TOPR - e) * TOPP - 0.2
    for s in (-e, e):
        v.beam((w - 0.3, yb, s), (e + 0.3, yb, s), 0.15, 0.2, L)
    for s in (w, e):
        v.beam((s, yb, -e - 0.3), (s, yb, e + 0.3), 0.15, 0.2, L)


def roofs(v):
    # lower roof: four planes that end under the railing of the first floor
    run = EAVE - (B + 0.6)
    for j, (dx, dz) in enumerate(((0, 1), (1, 0), (0, -1), (-1, 0))):
        rx, rz = dz, -dx                                                        # along the eave
        r = run if dx != -1 else run - 0.42
        e0, e1 = ((dx * EAVE + rx * s * EAVE, Y1, dz * EAVE + rz * s * EAVE) for s in (-1, 1))
        L = 2 * EAVE
        left = run if dx or dz != 1 else run
        shape = {0: [(0, 0), (L, 0), (L - run, run), (run - 0.42, run)], 1: [(0, 0), (L, 0), (L - run, run), (run, run)],
                 2: [(0, 0), (L, 0), (L - run + 0.42, run), (run, run)], 3: [(0, 0), (L, 0), (L - run, r), (run, r)]}[j]
        v.slope(e0, e1, (-dx, -dz), SKIRT, shape=shape, rafters=0.62, seed=20 + j, under='larch_board', timber='larch', collide=False)
        v.fascia(e0, e1, mat='larch')
    for (sx, sz) in ((-1, -1), (-1, 1), (1, -1), (1, 1)):
        inner = (sx * (B + 0.6) - (0.42 if sx < 0 else 0), Y1 + run * SKIRT, sz * (B + 0.6))
        v.ridge((sx * EAVE, Y1, sz * EAVE), inner)
        v.beam((sx * EAVE, Y1 - 0.12, sz * EAVE), (inner[0], inner[1] - 0.12, inner[2]), 0.12, 0.18, 'larch')
        upturn(v, sx * EAVE, Y1, sz * EAVE, sx, sz)
    # upper roof: a tent of four planes with a glazed lantern on top
    cx = -0.21
    v.hip_roof(cx - TOPR - 0.21, -TOPR, cx + TOPR + 0.21, TOPR, TOPY, TOPP, rafters=0.62, seed=31, under='larch_board', timber='larch')
    for (sx, sz) in ((-1, -1), (-1, 1), (1, -1), (1, 1)):
        upturn(v, cx + sx * (TOPR + 0.21), TOPY, sz * TOPR, sx, sz)
    top = TOPY + TOPR * TOPP + 0.3
    v.trim.box(cx - 0.36, top - 0.12, -0.2, cx + 0.36, top + 0.1, 0.2, 'larch')
    k = v.trim
    for (w, y0, y1) in ((0.15, top + 0.1, top + 0.32), (0.21, top + 0.32, top + 0.38), (0.1, top + 0.38, top + 0.62), (0.05, top + 0.62, top + 0.9)):
        k.box(cx - w, y0, -w, cx + w, y1, w, 'bronze')
    v.lod.box(cx - 0.36, top - 0.12, -0.2, cx + 0.36, top + 0.6, 0.2, 'bronze')


def upturn(v, x, y, z, sx, sz):
    """The corner of an eave curls upwards: three short pieces of hip, and a small bell below."""
    d = 1 / math.sqrt(2)
    P = lambda q, h: (x + sx * d * q, y + 0.2 + h, z + sz * d * q)              # noqa: E731
    pts = [P(-0.35, 0.02), P(0.0, -0.02), P(0.2, 0.06), P(0.36, 0.22)]
    for a, b in zip(pts, pts[1:]):
        v.beam(a, b, 0.16, 0.12, 'larch')
    v.trim.box(x - 0.006, y - 0.16, z - 0.006, x + 0.006, y + 0.12, z + 0.006, 'black_metal')
    v.trim.box(x - 0.05, y - 0.3, z - 0.05, x + 0.05, y - 0.16, z + 0.05, 'brass')


def pergola(v):
    """Beams on posts over a flagged walk from the steps to the trail."""
    L = 'larch'
    z0, z1 = PERG
    w, y = 1.55, -0.45
    n = 5
    for i in range(n):
        z = z0 + (z1 - z0) * i / (n - 1)
        for s in (-1, 1):
            v.block(s * w - 0.19, -1.6, z - 0.19, s * w + 0.19, y + 0.5, z + 0.19, 'fieldstone', skip='D', lm=0.5)
            v.trim.box(s * w - 0.22, y + 0.5, z - 0.22, s * w + 0.22, y + 0.57, z + 0.22, 'travertine')
            v.trim.box(s * w - 0.08, y + 0.57, z - 0.08, s * w + 0.08, y + 2.62, z + 0.08, L)
            v.col.box(s * w - 0.09, y + 0.5, z - 0.09, s * w + 0.09, y + 2.6, z + 0.09, False)
        v.beam((-w - 0.55, y + 2.92, z), (w + 0.55, y + 2.92, z), 0.09, 0.18, L)
        for s in (-1, 1):
            v.beam((s * w, y + 2.2, z), (s * (w - 0.5), y + 2.84, z), 0.07, 0.08, L)
    for s in (-1, 1):
        v.beam((s * w, y + 2.73, z0 - 0.45), (s * w, y + 2.73, z1 + 0.45), 0.12, 0.2, L)
    m = 24
    for i in range(m):
        z = z0 - 0.35 + (z1 - z0 + 0.7) * i / (m - 1)
        v.beam((-w - 0.35, y + 3.05, z), (w + 0.35, y + 3.05, z), 0.045, 0.07, L)
    rnd = random.Random(6)
    z = TER + 1.12
    while z < z1 + 3.4:                                                          # flagstones up to the kerb of the trail
        d = rnd.uniform(0.5, 0.72)
        x = -1.25
        while x < 1.2:
            b = min(1.25, x + rnd.uniform(0.55, 0.95))
            if 1.25 - b < 0.3:
                b = 1.25
            t = y + rnd.uniform(0.02, 0.035)
            paving.flag(v, [(x + 0.015, z + d - 0.015), (b - 0.015, z + d - 0.015), (b - 0.015, z + 0.015), (x + 0.015, z + 0.015)], t, y - 0.06, 'fieldstone', TRAIL, TRAIL_HALF, (0, 0))
            x = b
        z += d
