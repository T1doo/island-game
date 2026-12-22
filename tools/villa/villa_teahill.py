"""「云岫茶舍」 on the tea hill (+z looks south over the terraces to the station, +x east over the sea).

A tea house of dark timber, lime-washed walls and grey tiles on a stone platform:
  ground floor  hall with the brewing table before a painted scroll, counter and tea cabinet, a gallery all round
  west wing     the roasting room behind a moon gate: wok stove, withering racks, rolling table; open to the south
  first floor   one room open to the roof timbers, low tables, a zither; a balcony with leaning rails on three sides
In front a paved court with a small gate. Roofs: tile_roof.py. Items: teahill_items.py. Furnishing: villa_teahill_rooms.py.
"""
import contextlib
import math
import random

import numpy as np

from arch import Villa
from tile_roof import BOARD, DARK, THICK, TILE, WOOD, Plane, band, cover, hip, sweep

F0, F1 = 0.0, 4.2
C0 = F1 - 0.3                                   # underside of the first floor
CX, ZN, ZS = 6.2, -4.6, 4.0                     # the core: half width, north and south wall (middle of the wall)
ZM = -0.3                                       # the axis through both moon gates and the wing
RUN = 2.4                                       # how far the lower roof reaches out
GX, GN, GS = 7.9, -6.3, 5.7                     # posts of the gallery
BAYS = (-6.2, -3.72, -1.24, 1.24, 3.72, 6.2)
BAYZ = (-4.6, -1.73, 1.13, 4.0)
Y1 = 3.0                                        # underside of the lower roof at its eave
WX, WN, WS = -12.4, -2.9, 2.3                   # the wing: west wall, north wall, open south side
WY, WR = 2.6, 3.3                               # its eave height, and the reach of each slope
RX, RS = 4.7, 2.6                               # the room upstairs: half width, south wall
PX, PS = 6.03, 3.83                             # posts of the balcony
Y2, UA, UB, UC = 6.7, 7.2, 5.35, -0.35          # the upper roof: eave height, half sizes, middle in z
GABLE, VERGE = 1.9, 1.5                         # where its gables stand, and the edge of the slope over them
COURT = 12.6
PAV = (32.4, -4.5, 1.0)                          # rest pavilion on a terrace (world height of the terrace: 15.6)
PROBE_BOUNDS = (-13.6, -0.9, -7.2, 9.0, 10.8, 13.2)
STAIR = (4.9, -0.9, ZN + 0.17, ZN + 1.37)       # foot and head in x, z from .. to
HOLE = (-0.95, ZN + 0.15, 3.0, ZN + 1.4)
WALL, STONE = 'limewash', 'bluestone'


def low(r):
    return 0.24 * r + 0.04 * r * r


def upp(r):
    return 0.33 * r + 0.057 * r * r


def h_lower(x, z):
    """Underside of the lower roof."""
    r = min(CX + RUN - abs(x), z - (ZN - RUN), ZS + RUN - z)
    return Y1 + low(max(0.0, min(r, RUN)))


def h_wing(z):
    return WY + low(max(0.0, WR - abs(z - ZM)))


def h_upper(x, z):
    a, b = UB - abs(z - UC), UA - abs(x)
    return Y2 + upp(max(0.0, a if b >= GABLE else min(a, b)))


@contextlib.contextmanager
def dressed(v, **swap):
    """Whatever the wall helpers draw in here takes this house's materials instead of the villas'."""
    swap = dict(dict(bronze=WOOD, travertine=STONE, oak=WOOD, walnut=WOOD), **swap)
    n, d = [len(g.faces) for g in (v.trim, v.shell)], len(v.doors)
    yield
    for g, k in zip([v.trim, v.shell] + [q for q, _ in v.doors[d:]], n + [0] * 99):
        for f in g.faces[k:]:
            f[1] = swap.get(f[1], f[1])


def build():
    v = Villa('teahill')
    platform(v)
    ground_floor(v)
    wing(v)
    first_floor(v)
    lower_roof(v)
    wing_roof(v)
    upper_roof(v)
    court(v)
    pavilion(v)
    import teahill_items  # noqa: F401
    import villa_teahill_rooms
    villa_teahill_rooms.furnish(v)
    v.col.extra['indoor'] = [[-CX, ZN, CX, ZS], [WX, WN, -CX, WS]]
    v.col.extra['kit'] = 'teahill_kit'
    return v


# ================================================================ small joinery
def P3(along_x, s, y, d):
    return (s, y, d) if along_x else (d, y, s)


def bar(v, along_x, c, a, b, y0, y1, d=0.045, mat=WOOD):
    v._bx(v.trim, along_x, a, b, y0, y1, c - d / 2, c + d / 2, mat)


def lattice(v, along_x, c, a, b, y0, y1, t=0.024, step=0.115, d=0.05):
    """Window tracery of rectangles inside rectangles, tied together with short bars."""
    k, last = 1, 0.0
    ma, my = (a + b) / 2, (y0 + y1) / 2
    while min(b - a, y1 - y0) / 2 - k * step > 0.06:
        q = k * step
        A, B, U, W = a + q, b - q, y0 + q, y1 - q
        for (p0, p1, r0, r1) in ((A, B, U, U + t), (A, B, W - t, W), (A, A + t, U + t, W - t), (B - t, B, U + t, W - t)):
            bar(v, along_x, c, p0, p1, r0, r1, d)
        for s in ((0.5,) if k % 2 else (0.22, 0.78)):
            x, y = a + (b - a) * s, y0 + (y1 - y0) * s
            if A < x < B:
                bar(v, along_x, c, x - t / 2, x + t / 2, y0 + last, U, d)
                bar(v, along_x, c, x - t / 2, x + t / 2, W, y1 - last, d)
            if U < y < W:
                bar(v, along_x, c, a + last, A, y - t / 2, y + t / 2, d)
                bar(v, along_x, c, B, b - last, y - t / 2, y + t / 2, d)
        last = q
        k += 1
    q = last
    if b - a - 2 * q > 0.02 and q:                                              # a cross in the middle
        bar(v, along_x, c, ma - t / 2, ma + t / 2, y0 + q, y1 - q, d)
        bar(v, along_x, c, a + q, b - q, my - t / 2, my + t / 2, d)


def ice(v, along_x, c, outline, seed, size=0.2, t=0.026):
    """Cracked-ice tracery: the outline is split by slanting bars until no piece is wider than `size`."""
    rnd = random.Random(seed)
    todo, segs = [outline], []
    while todo:
        p = todo.pop()
        w = max(math.dist(q, r) for q in p for r in p)
        if w < size * rnd.uniform(1.5, 2.3) or len(segs) > 90:
            continue
        i = max(range(len(p)), key=lambda k: math.dist(p[k], p[(k + 1) % len(p)]))
        n = len(p)
        rest = sorted((k for k in range(n) if k != i), key=lambda k: -math.dist(p[k], p[(k + 1) % n]))
        j = rest[0] if n < 4 else rnd.choice(rest[:2])
        mix = lambda k, f: tuple(p[k][m] + (p[(k + 1) % n][m] - p[k][m]) * f for m in (0, 1))                # noqa: E731
        A, B = mix(i, rnd.uniform(0.36, 0.64)), mix(j, rnd.uniform(0.3, 0.7))
        segs.append((A, B))
        i, j, A, B = (i, j, A, B) if i < j else (j, i, B, A)
        todo += [p[i + 1:j + 1] + [B, A], p[j + 1:] + p[:i + 1] + [A, B]]
    for (a, b) in segs:
        if math.dist(a, b) > 0.02:
            v.beam(P3(along_x, a[0], a[1], c), P3(along_x, b[0], b[1], c), 0.045, t, WOOD, up=P3(along_x, 0.6, 0.8, 0), caps=False)


def frieze(v, along_x, c, a, b, top, h=0.3, drop=0.62, t=0.024):
    """Tracery that hangs between two posts below the beam, longer beside the posts."""
    B = lambda p, q, y0, y1: bar(v, along_x, c, p, q, y0, y1, 0.035)                                          # noqa: E731
    B(a, b, top - t, top)
    B(a, b, top - h * 0.5 - t / 2, top - h * 0.5 + t / 2)
    side = min(0.36, (b - a) * 0.2)
    B(a + side, b - side, top - h, top - h + t)
    n = max(4, 2 * round((b - a) / 0.42))
    for k in range(1, n):
        x = a + (b - a) * k / n
        up = k % 2
        B(x - t / 2, x + t / 2, *((top - h * 0.5, top - t) if up else (top - h + t, top - h * 0.5)))
    for (p, s) in ((a, 1), (b, -1)):
        q = p + s * side
        B(*sorted((q - t / 2, q + t / 2)), top - h, top - h * 0.5)
        B(*sorted((p, q)), top - h, top - h + t)
        B(*sorted((p, p + s * 0.2)), top - drop, top - drop + t)
        B(*sorted((p + s * 0.2 - t / 2, p + s * 0.2 + t / 2)), top - drop, top - h)
        B(*sorted((p, p + s * 0.2)), top - (h + drop) / 2 - t / 2, top - (h + drop) / 2 + t / 2)


def seat_rail(v, along_x, c, a, b, y, out):
    """Low bench between two posts of the gallery: a plank over a row of bars; one sits looking out."""
    v._bx(v.trim, along_x, a, b, y + 0.43, y + 0.48, c - 0.19, c + 0.19, WOOD, rot=not along_x)
    bar(v, along_x, c, a, b, y + 0.36, y + 0.43, 0.06)
    bar(v, along_x, c, a, b, y + 0.07, y + 0.11, 0.05)
    n = max(2, round((b - a) / 0.2))
    for k in range(n + 1):
        x = a + (b - a) * k / n
        bar(v, along_x, c, x - 0.014, x + 0.014, y + (0 if k in (0, n) else 0.11), y + 0.36, 0.035)
        if k < n and k % 2 == 0:
            m = (b - a) / n
            bar(v, along_x, c, x + 0.014, x + m - 0.014, y + 0.22, y + 0.246, 0.03)
    v._cbox(along_x, a, b, y, y + 0.48, c - 0.19, c + 0.19, cam=False)
    m = max(1, round((b - a) / 1.3))
    for k in range(m):
        s = a + (b - a) * (k + 0.5) / m
        p = P3(along_x, s, y + 0.48, c + out * 0.19)
        v.seat('chair', p[0], p[1], p[2], (0 if out > 0 else 180) if along_x else 90 * out, '坐在廊下')


def lean_rail(v, along_x, c, a, b, y, out):
    """The balcony's bench: a plank, and a back of curved bars that leans out over the eaves."""
    d = lambda q: c + out * q                                                                                # noqa: E731
    v._bx(v.trim, along_x, a, b, y + 0.42, y + 0.465, *sorted((d(-0.24), d(0.16))), WOOD, rot=not along_x)
    v._bx(v.trim, along_x, a, b, y + 0.0, y + 0.42, *sorted((d(0.02), d(0.05))), BOARD, rot=False)
    bar(v, along_x, d(0.035), a, b, y + 0.0, y + 0.08, 0.07)
    bar(v, along_x, d(0.035), a, b, y + 0.35, y + 0.42, 0.07)
    prof = [(0.12, 0.465), (0.2, 0.62), (0.21, 0.8), (0.3, 1.0)]
    n = max(2, round((b - a) / 0.145))
    for k in range(1, n):
        s = a + (b - a) * k / n
        for (q0, h0), (q1, h1) in zip(prof, prof[1:]):
            v.beam(P3(along_x, s, y + h0, d(q0)), P3(along_x, s, y + h1, d(q1)), 0.026, 0.03, WOOD, up=P3(along_x, 1, 0, 0), caps=False)
    for (q, h, w, t) in ((0.3, 1.02, 0.075, 0.05), (0.205, 0.73, 0.04, 0.03)):
        v.beam(P3(along_x, a, y + h, d(q)), P3(along_x, b, y + h, d(q)), w, t, WOOD)
    v._cbox(along_x, a, b, y, y + 0.465, *sorted((d(-0.24), d(0.16))), cam=False)
    v._cbox(along_x, a, b, y + 0.4, y + 1.05, *sorted((d(0.08), d(0.38))), cam=False)
    m = max(1, round((b - a) / 1.3))
    for k in range(m):
        s = a + (b - a) * (k + 0.5) / m
        p = P3(along_x, s, y + 0.465, d(-0.24))
        v.seat('chair', p[0], p[1], p[2], (180 if out > 0 else 0) if along_x else -90 * out, '靠着美人靠坐下')


def fill(v, along_x, c, a, b, y0, height, t=0.24, mats=(WALL, WALL), n=14, extra=()):
    """The part of a wall between its level top and the roof above it."""
    s = sorted({*(a + (b - a) * k / n for k in range(n + 1)), *(q for q in extra if a < q < b)})
    for side in (0, 1):
        d = c + (t / 2 if side else -t / 2)
        for p, q in zip(s, s[1:]):
            h0, h1 = max(height(p), y0), max(height(q), y0)
            pts = [(p, y0), (q, y0), (q, h1), (p, h0)]
            pts = [r for k, r in enumerate(pts) if math.dist(r, pts[k - 1]) > 1e-4]
            if len(pts) > 2:
                v.shell.poly([P3(along_x, u, w, d) for u, w in pts], mats[side], normal=P3(along_x, 0, 0, 1 if side else -1), lm=0.6)
    top = max(height(q) for q in s)
    v._cbox(along_x, a, b, y0, (top + y0) / 2, c - 0.15, c + 0.15)


def window(v, along_x, c, a, b, y0, y1, out, kind='box', seed=1, board=0.0):
    """Tracery over a pane, with a frame outside."""
    f = 0.055
    if kind == 'ice':
        ice(v, along_x, c, [(a + f, y0 + f), (b - f, y0 + f), (b - f, y1 - f), (a + f, y1 - f)], seed)
    else:
        lattice(v, along_x, c, a + f, b - f, y0 + f, y1 - f)
    for (p, q, r, s) in ((a - 0.07, b + 0.07, y1, y1 + 0.07), (a - 0.07, b + 0.07, y0 - 0.07, y0), (a - 0.07, a, y0, y1), (b, b + 0.07, y0, y1)):
        for sd in (-1, 1):
            v._bx(v.trim, along_x, p, q, r, s, *sorted((c + sd * 0.145, c + sd * 0.185)), WOOD, rot=q - p < 0.1 or None)


# ================================================================ platform and ground floor
def platform(v):
    x1, z0, z1 = 8.35, -6.75, 6.12
    v.slab(-x1, z0, x1, z1, F0, 0.14, STONE, 'concrete', edge=STONE, lm_bottom=0, skip='D', lod='top')
    v.finish(-CX, ZN, CX, ZS, F0 + 0.012, 'tea_brick')
    v.block(-x1 + 0.06, -1.7, z0 + 0.06, x1 - 0.06, F0 - 0.14, z1 - 0.06, 'fieldstone', skip='UD', lm=0.35, lod=True)
    v.slab(WX - 0.55, WN - 0.4, -x1, WS + 0.75, F0, 0.14, STONE, 'concrete', edge=STONE, lm_bottom=0, skip='D', lod='top')
    v.block(WX - 0.49, -1.7, WN - 0.34, -x1 + 0.06, F0 - 0.14, WS + 0.69, 'fieldstone', skip='UD', lm=0.35, lod=True)
    v.finish(WX, WN, -CX, WS, F0 + 0.012, 'tea_brick')
    J = v.trim                                                                   # joints of the gallery's slabs
    for x in np.arange(-7.45, 8, 0.93):
        J.box(x - 0.006, F0 - 0.01, ZS + 0.2, x + 0.006, F0 + 0.003, z1 - 0.02, 'grey_tile_dark', skip='D')
        J.box(x - 0.006, F0 - 0.01, z0 + 0.02, x + 0.006, F0 + 0.003, ZN - 0.2, 'grey_tile_dark', skip='D')
    for z in np.arange(-4.2, 4, 0.93):
        J.box(CX + 0.2, F0 - 0.01, z - 0.006, x1 - 0.02, F0 + 0.003, z + 0.006, 'grey_tile_dark', skip='D')
    for k in range(3):                                                          # steps to the court, and out of the wing
        y, q = F0 - 0.16 * (k + 1), z1 + k * 0.38
        if y > -0.47:
            v.block(-2.0, -1.7, q, 2.0, y, q + 0.38, STONE, skip='D', lm=0.5)
            v.block(-10.9, -1.7, WS + 0.75 + k * 0.38, -8.7, y, WS + 1.13 + k * 0.38, STONE, skip='D', lm=0.5)
            v.block(x1 + k * 0.38, -1.7, ZM - 1.1, x1 + 0.38 + k * 0.38, y, ZM + 1.1, STONE, skip='D', lm=0.5)
    for (x, z, a, b) in ((-2.2, z1 + 0.4, 0.2, 0.4), (2.2, z1 + 0.4, 0.2, 0.4)):  # cheeks beside the front steps
        v.block(x - a, -1.7, z - b, x + a, F0 + 0.02, z + b, STONE, skip='D', lm=0.5)


def ring_beam(v, y, h=0.2, w=0.13):
    for (x0, z0, x1, z1) in ((-GX, GS, GX, GS), (-GX, GN, GX, GN), (GX, GN, GX, GS), (-GX, GN, -GX, WN - 0.5), (-GX, WS + 0.5, -GX, GS)):
        v.beam((x0, y, z0), (x1, y, z1), w, h, WOOD)


def ground_floor(v):
    glass = dict(kind='glass', pane=9, sill=0.62, head=2.95)
    ss = [dict(at=BAYS[k] + 0.24, w=2.0, **glass) for k in (0, 1, 3, 4)]
    front = dict(at=-1.06, w=2.12, sill=0.0, head=2.95)
    gate = dict(at=ZM - 1.3, w=2.6, sill=-0.32, head=2.28, round=True)
    nw = [dict(at=1.0, w=1.3, kind='glass', pane=9, sill=2.35, head=3.25)]
    with dressed(v):
        v.wall(-CX, ZS, CX, ZS, F0, C0, 0.3, (WALL, WALL), ss + [front], lod='+', skirt=False)
        v.wall(-CX, ZN, CX, ZN, F0, C0, 0.3, (WALL, WALL), nw, lod='-', skirt=False)
        v.wall(CX, ZN, CX, ZS, F0, C0, 0.3, (WALL, WALL), [gate, dict(at=2.0, w=1.2, kind='glass', pane=9, sill=0.95, head=2.45), dict(at=-3.45, w=1.2, kind='glass', pane=9, sill=0.95, head=2.45)], lod='+', skirt=False)
        v.wall(-CX, ZN, -CX, ZS, F0, C0, 0.3, (WALL, WALL), [gate], lod='-', skirt=False)
    for (c, d) in ((CX - 0.15, -1), (-CX + 0.15, 1)):                           # stone ring on the hall's side of the moon gates
        n = 30
        P = lambda k, r, o: (c + d * o, 0.98 + r * math.sin(k * 2 * math.pi / n), ZM + r * math.cos(k * 2 * math.pi / n))      # noqa: E731
        for k in range(n):
            if P(k + 0.5, 1.4, 0)[1] < 0.02:
                continue
            e = 0.04
            a, b = k + e, k + 1 - e
            v.trim.poly([P(a, 1.3, 0.03), P(b, 1.3, 0.03), P(b, 1.44, 0.03), P(a, 1.44, 0.03)], STONE, normal=(d, 0, 0))
            for (r, sg) in ((1.3, -1), (1.44, 1)):
                v.trim.poly([P(a, r, 0), P(b, r, 0), P(b, r, 0.03), P(a, r, 0.03)], STONE, normal=(0, sg * math.sin((k + 0.5) * 2 * math.pi / n), sg * math.cos((k + 0.5) * 2 * math.pi / n)))
    for o in ss:
        lattice(v, True, ZS, o['at'] + 0.055, o['at'] + o['w'] / 2 - 0.02, 0.675, 2.45)
        lattice(v, True, ZS, o['at'] + o['w'] / 2 + 0.02, o['at'] + o['w'] - 0.055, 0.675, 2.45)
        lattice(v, True, ZS, o['at'] + 0.055, o['at'] + o['w'] - 0.055, 2.5, 2.9, step=0.09)
        bar(v, True, ZS, o['at'] + 0.05, o['at'] + o['w'] - 0.05, 2.45, 2.5, 0.09)
        bar(v, True, ZS, o['at'] + o['w'] / 2 - 0.02, o['at'] + o['w'] / 2 + 0.02, 0.675, 2.45, 0.08)
        for sd in (-1, 1):                                                      # panelled base under the windows
            f = ZS + sd * 0.15
            v.trim.box(o['at'] - 0.05, F0 + 0.02, min(f, f + sd * 0.025), o['at'] + o['w'] + 0.05, 0.62, max(f, f + sd * 0.025), BOARD)
            for (p, q, r, s) in ((-0.05, o['w'] + 0.05, 0.55, 0.65), (-0.05, o['w'] + 0.05, 0.0, 0.1), (-0.05, 0.05, 0.1, 0.55), (o['w'] / 2 - 0.05, o['w'] / 2 + 0.05, 0.1, 0.55), (o['w'] - 0.05, o['w'] + 0.05, 0.1, 0.55)):
                v.trim.box(o['at'] + p, r, min(f, f + sd * 0.05), o['at'] + q, s, max(f, f + sd * 0.05), WOOD)
    window(v, True, ZN, 1.0, 2.3, 2.35, 3.25, -1)
    window(v, False, CX, 2.0, 3.2, 0.95, 2.45, 1, 'ice', 5)
    window(v, False, CX, -3.45, -2.25, 0.95, 2.45, 1, 'ice', 9)
    frieze(v, True, ZS, -1.06, 1.06, 2.95, 0.34, 0.8)
    # timber on the walls: sills, head beams
    for (ax, c, a, b) in ((True, ZS, -CX, CX), (True, ZN, -CX, CX), (False, CX, ZN, ZS), (False, -CX, ZN, ZS)):
        for (y0, y1) in ((3.0, 3.2), (3.7, 3.9)):
            v._bx(v.trim, ax, a, b, y0, y1, c - 0.18, c + 0.18, WOOD)
    for c in (-CX, CX):
        for (a, b) in ((ZN, ZM - 1.5), (ZM + 1.5, ZS)):
            v._bx(v.trim, False, a, b, 0.0, 0.16, c - 0.17, c + 0.17, STONE)
    v._bx(v.trim, True, -CX, CX, 0.0, 0.16, ZN - 0.17, ZN + 0.17, STONE)
    for x in BAYS[1:-1]:                                                        # beams under the ceiling
        v.trim.box(x - 0.09, C0 - 0.24, ZN + 0.15, x + 0.09, C0, ZS - 0.15, WOOD, skip='U')
    for z in np.arange(ZN + 0.75, ZS - 0.2, 0.62):
        if not (HOLE[1] < z < HOLE[3]):
            v.trim.box(-CX + 0.15, C0 - 0.1, z - 0.045, CX - 0.15, C0, z + 0.045, WOOD, skip='U')
    # the gallery
    ring_beam(v, 2.86)
    posts = [(x, z) for z in (GN, GS) for x in (-GX, *BAYS, GX)] + [(GX, z) for z in BAYZ] + [(-GX, z) for z in (BAYZ[0], BAYZ[3])]
    v.gallery = posts
    for (x0, x1) in zip((-GX, *BAYS), (*BAYS, GX)):
        frieze(v, True, GS, x0 + 0.13, x1 - 0.13, 2.76)
        if x1 - x0 > 2 and abs(x0 + x1) > 1:
            seat_rail(v, True, GS, x0 + 0.13, x1 - 0.13, F0, 1)
    for (z0, z1) in zip((GN, *BAYZ), (*BAYZ, GS)):
        frieze(v, False, GX, z0 + 0.13, z1 - 0.13, 2.76)
        if z1 - z0 > 2 and abs(z0 + z1) > 1:
            seat_rail(v, False, GX, z0 + 0.13, z1 - 0.13, F0, 1)
    for (x, z) in posts:                                                        # tie beams back to the wall
        if x in (-GX, GX) and BAYZ[0] <= z <= BAYZ[3]:
            v.beam((x, 2.95, z), (math.copysign(CX, x), 2.95, z), 0.1, 0.16, WOOD)
        elif abs(x) <= CX:
            v.beam((x, 2.95, z), (x, 2.95, ZS if z > 0 else ZN), 0.1, 0.16, WOOD)
    stair(v)
    # screen behind the brewing table
    z = ZN + 1.72
    v.block(-1.6, F0, z - 0.05, 1.6, 3.05, z + 0.05, BOARD, skip='D', collide=False)
    v.col.box(-1.7, F0, z - 0.15, 1.7, 3.1, z + 0.15)
    for x in (-1.65, 1.65):
        v.trim.box(x - 0.07, F0, z - 0.07, x + 0.07, C0 - 0.24, z + 0.07, WOOD)
    for (y0, y1) in ((0.0, 0.14), (0.8, 0.88), (2.98, 3.1)):
        v.trim.box(-1.6, y0, z - 0.065, 1.6, y1, z + 0.065, WOOD)
    lattice(v, True, z, -1.55, 1.55, 3.12, C0 - 0.26, step=0.1)
    v.trim.box(-1.6, C0 - 0.27, z - 0.05, 1.6, C0 - 0.24, z + 0.05, WOOD)


def stair(v):
    x0, x1, za, zb = STAIR
    n = 23
    v.stair(za, zb, x0, x1, F0, F1, n, axis='x', tread=WOOD, open_sides=(), spine=WOOD)
    L = x0 - x1
    r, g = F1 / n, L / (n - 1)
    line = lambda q: q / g * r + r                                               # noqa: E731    height of the nosing line at q from the foot
    for z in (za + 0.03, zb - 0.03):
        v.beam((x0 + 0.03, line(0) - 0.17, z), (x1 - 0.02, line(L) - 0.17, z), 0.05, 0.32, WOOD)
    z = zb - 0.03
    for k in range(n - 1):
        q = (k + 0.5) * g
        v.trim.box(x0 - q - 0.016, line(q) - 0.1, z - 0.016, x0 - q + 0.016, line(q) + 0.86, z + 0.016, WOOD)
    v.beam((x0 + 0.05, line(0) + 0.86, z), (x1, line(L) + 0.86, z), 0.065, 0.055, WOOD)
    for (x, y0, y1) in ((x0 + 0.06, F0, 1.18), (x1 - 0.03, F1 - 0.3, F1 + 1.1)):
        v.trim.box(x - 0.05, y0, z - 0.05, x + 0.05, y1, z + 0.05, WOOD)
        v.trim.box(x - 0.065, y1, z - 0.065, x + 0.065, y1 + 0.03, z + 0.065, WOOD)
    m = 8
    for k in range(m):
        q0, q1 = L * k / m, L * (k + 1) / m
        v.col.box(x0 - q1, max(F0, line(q0) - 0.45), z - 0.1, x0 - q0, line(q1) + 0.8, z + 0.1, cam=False)


# ================================================================ wing
def wing(v):
    top = WY + low(0.7)
    side = [dict(at=-8.1, w=1.1, kind='glass', pane=9, sill=1.15, head=2.25)]
    with dressed(v):
        v.wall(WX, WN, -CX - 0.15, WN, F0, top, 0.3, (WALL, WALL), side, lod='-', skirt=False)
        v.wall(WX, WN - 0.15, WX, WS + 0.15, F0, top, 0.3, (WALL, WALL), [dict(at=ZM - 0.62, w=1.24, kind='glass', pane=9, sill=1.05, head=2.29, round=True)], lod='-', skirt=False)
    window(v, True, WN, -8.1, -7.0, 1.15, 2.25, -1, 'ice', 21)
    ice(v, False, WX, [(ZM + 0.56 * math.cos(q), 1.67 + 0.56 * math.sin(q)) for q in (k * math.pi / 8 for k in range(16))], 33)
    combo = lambda x: max(h_wing(WN), h_lower(x, WN)) if x > -CX - RUN else h_wing(WN)                       # noqa: E731
    fill(v, True, WN, WX, -CX - 0.1, top, combo, extra=(-CX - RUN,))
    fill(v, False, WX, WN - 0.15, WS + 0.15, top, h_wing, n=20, extra=(ZM,))
    v._bx(v.trim, True, WX, -CX, 0.0, 0.16, WN - 0.17, WN + 0.17, STONE)
    v._bx(v.trim, False, WN, WS, 0.0, 0.16, WX - 0.17, WX + 0.17, STONE)
    for (ax, c, a, b) in ((True, WN, WX, -CX), (False, WX, WN, WS)):
        v._bx(v.trim, ax, a, b, top - 0.2, top, c - 0.18, c + 0.18, WOOD)
    v.beam((WX, top - 0.12, WS), (-CX, top - 0.12, WS), 0.15, 0.22, WOOD)
    v.wing = [(x, WS) for x in (WX, -9.35)] + [(x, WN) for x in (WX, -9.35)]
    for (a, b) in ((WX + 0.14, -9.49), (-9.21, -CX - 0.2)):
        frieze(v, True, WS, a, b, top - 0.23, 0.26, 0.42)
    for x in (WX + 0.0, -9.35):                                                 # roof frames: tie beam, posts, ridge
        if x > WX + 0.1:
            v.beam((x, top - 0.02, WN), (x, top - 0.02, WS), 0.16, 0.22, WOOD)
            v.trim.box(x - 0.07, top + 0.08, ZM - 0.07, x + 0.07, WY + low(WR) - 0.18, ZM + 0.07, WOOD)
            for s in (-1, 1):
                v.trim.box(x - 0.06, top + 0.08, ZM + s * 1.35 - 0.06, x + 0.06, h_wing(ZM + 1.35) - 0.17, ZM + s * 1.35 + 0.06, WOOD)
            v.beam((x, h_wing(ZM + 1.35) - 0.25, ZM - 1.45), (x, h_wing(ZM + 1.35) - 0.25, ZM + 1.45), 0.12, 0.16, WOOD)
    for (z, y) in ((ZM, WY + low(WR) - 0.18), (ZM - 1.35, h_wing(ZM + 1.35) - 0.17), (ZM + 1.35, h_wing(ZM + 1.35) - 0.17)):
        v.beam((WX - 0.62, y, z), (-CX - 0.1 - (0.6 if z == ZM else 1.2), y, z), 0.13, 0.13, WOOD)
    # chimney at the closed end of the stove, through the north slope
    x, z = -10.9, WN + 0.36
    v.block(x - 0.17, F0, z - 0.19, x + 0.17, 4.35, z + 0.19, WALL, skip='D', lm=0.5)
    v.trim.box(x - 0.26, 4.35, z - 0.25, x + 0.26, 4.42, z + 0.25, 'grey_tile')
    for (dx, dz) in ((-0.17, -0.16), (0.17, -0.16), (-0.17, 0.16), (0.17, 0.16)):
        v.trim.box(x + dx - 0.035, 4.42, z + dz - 0.035, x + dx + 0.035, 4.58, z + dz + 0.035, 'grey_tile')
    v.trim.box(x - 0.27, 4.58, z - 0.26, x + 0.27, 4.64, z + 0.26, 'grey_tile')
    v.lod.box(x - 0.2, 3.0, z - 0.19, x + 0.2, 4.6, z + 0.19, WALL)


# ================================================================ first floor
def first_floor(v):
    q = 0.12
    v.slab(-CX - q, ZN - q, CX + q, ZS + q, F1, 0.3, 'tea_floor', BOARD, edge=WOOD, holes=[HOLE], lod='side', shade=True)
    top = 7.12
    g = dict(kind='glass', pane=9, sill=0.5, head=2.55)
    south = [dict(at=x, w=1.5, **g) for x in (-4.45, -2.7, 1.2, 2.95)] + [dict(at=-0.98, w=1.96, head=2.55)]
    side = [dict(at=-4.2, w=1.7, **g), dict(at=-2.1, w=1.5, head=2.55), dict(at=-0.2, w=1.15, **g), dict(at=1.15, w=1.15, **g)]
    north = [dict(at=x, w=1.3, kind='glass', pane=9, sill=0.95, head=2.35) for x in (-3.9, -0.65, 2.5)]
    with dressed(v):
        v.wall(-RX, RS, RX, RS, F1, top, 0.3, (WALL, WALL), south, lod='+', skirt=False)
        v.wall(-RX, ZN, RX, ZN, F1, top, 0.3, (WALL, WALL), north, lod='-', skirt=False)
        v.wall(RX, ZN, RX, RS, F1, top, 0.3, (WALL, WALL), side, lod='+', skirt=False)
        v.wall(-RX, ZN, -RX, RS, F1, top, 0.3, (WALL, WALL), side, lod='-', skirt=False)
    y0, ym, y1 = F1 + 0.555, F1 + 1.95, F1 + 2.495
    for (ax, c, ops) in ((True, RS, south), (False, RX, side), (False, -RX, side)):
        for o in ops:
            a, b = o['at'], o['at'] + o['w']
            if o.get('kind') != 'glass':
                frieze(v, ax, c, a, b, F1 + 2.55, 0.3, 0.66)
                continue
            lattice(v, ax, c, a + 0.055, (a + b) / 2 - 0.02, y0, ym)
            lattice(v, ax, c, (a + b) / 2 + 0.02, b - 0.055, y0, ym)
            lattice(v, ax, c, a + 0.055, b - 0.055, ym + 0.05, y1, step=0.09)
            bar(v, ax, c, a + 0.05, b - 0.05, ym, ym + 0.05, 0.09)
            bar(v, ax, c, (a + b) / 2 - 0.02, (a + b) / 2 + 0.02, y0, ym, 0.08)
            for sd in (-1, 1):
                f = c + sd * 0.15
                v._bx(v.trim, ax, a - 0.05, b + 0.05, F1 + 0.01, F1 + 0.5, *sorted((f, f + sd * 0.025)), BOARD, rot=False)
                for (p, r, s, t) in ((a - 0.06, b + 0.06, 0.43, 0.52), (a - 0.06, b + 0.06, 0.0, 0.09), (a - 0.06, a + 0.03, 0.09, 0.43), (b - 0.03, b + 0.06, 0.09, 0.43)):
                    v._bx(v.trim, ax, p, r, F1 + s, F1 + t, *sorted((f, f + sd * 0.045)), WOOD)
    for i, o in enumerate(north):
        window(v, True, ZN, o['at'], o['at'] + o['w'], F1 + 0.95, F1 + 2.35, -1, 'ice', 40 + i)
    for (ax, c, a, b) in ((True, RS, -RX, RX), (True, ZN, -RX, RX), (False, RX, ZN, RS), (False, -RX, ZN, RS)):
        for (p, r) in ((F1 + 2.6, F1 + 2.76), (top - 0.12, top + 0.06)):
            v._bx(v.trim, ax, a - 0.1, b + 0.1, p, r, c - 0.18, c + 0.18, WOOD)
    fill(v, True, RS, -RX, RX, top, lambda x: h_upper(x, RS))
    fill(v, True, ZN, -RX, RX, top, lambda x: h_upper(x, ZN))
    for s in (-1, 1):
        fill(v, False, s * RX, ZN, RS, top, lambda z: h_upper(RX, z), extra=(UC - UB + UA - RX, UC + UB - UA + RX, UC))
    # balcony: posts, beams, leaning rails
    xs = (-PX, -3.72, -1.24, 1.24, 3.72, PX)
    zs = (ZN + 0.15, -1.75, 1.05, PS)
    v.balcony = [(x, PS) for x in xs] + [(s * PX, z) for s in (-1, 1) for z in zs[:-1]]
    yb = h_upper(0, PS) - 0.19
    v.beam((-PX - 0.35, yb, PS), (PX + 0.35, yb, PS), 0.14, 0.16, WOOD)
    v.beam((-PX - 0.2, yb - 0.3, PS), (PX + 0.2, yb - 0.3, PS), 0.11, 0.16, WOOD)
    for s in (-1, 1):
        v.beam((s * PX, yb, ZN - 0.3), (s * PX, yb, PS + 0.35), 0.14, 0.16, WOOD)
        v.beam((s * PX, yb - 0.3, ZN), (s * PX, yb - 0.3, PS + 0.2), 0.11, 0.16, WOOD)
        for z in zs[:-1]:
            v.beam((s * RX, yb - 0.1, z), (s * PX, yb - 0.1, z), 0.09, 0.14, WOOD)
        for z0, z1 in zip(zs, zs[1:]):
            lean_rail(v, False, s * PX, z0 + 0.1, z1 - 0.1, F1, s)
            frieze(v, False, s * PX, z0 + 0.11, z1 - 0.11, yb - 0.38, 0.26, 0.52)
        lean_rail(v, True, ZN + 0.12, *sorted((s * (RX + 0.2), s * (PX - 0.12))), F1, -1)
    for x0, x1 in zip(xs, xs[1:]):
        lean_rail(v, True, PS, x0 + 0.1, x1 - 0.1, F1, 1)
        frieze(v, True, PS, x0 + 0.11, x1 - 0.11, yb - 0.38, 0.26, 0.52)
    # railing round the stair
    a, b, c, d = HOLE
    for (ax, k, p, r) in ((True, d + 0.03, a + 0.0, c + 0.06), (False, c + 0.03, b, d)):
        bar(v, ax, k, p, r, F1 + 0.9, F1 + 0.96, 0.07)
        bar(v, ax, k, p, r, F1 + 0.08, F1 + 0.12, 0.05)
        lattice(v, ax, k, p + 0.03, r - 0.03, F1 + 0.12, F1 + 0.9, step=0.13, d=0.032)
        for s in (p + 0.03, r - 0.03):
            bar(v, ax, k, s - 0.035, s + 0.035, F1, F1 + 1.0, 0.07)
        v._cbox(ax, p, r, F1, F1 + 1.0, k - 0.12, k + 0.12, cam=False)
    # roof timbers: two frames, purlins
    ty = h_upper(0, ZN) - 0.2                                                 # (the north wall stands where the roof is lowest)
    for x in (-1.9, 1.9):
        v.beam((x, ty, ZN), (x, ty, RS), 0.2, 0.28, WOOD)
        for r in (2.35, 3.8):
            za, zb = UC - UB + r, UC + UB - r
            y = Y2 + upp(r) - 0.2
            base = ty + 0.14 if r == 2.35 else Y2 + upp(2.35) - 0.12
            if r > 3:
                v.beam((x, base + 0.02, UC - UB + 2.35 - 0.2), (x, base + 0.02, UC + UB - 2.35 + 0.2), 0.16, 0.22, WOOD)
            for z in (za, zb):
                if y - base > 0.05 and ZN < z < RS:
                    v.trim.box(x - 0.08, base, z - 0.08, x + 0.08, y, z + 0.08, WOOD)
        y = Y2 + upp(3.8) - 0.16
        v.beam((x, y, UC - 1.7), (x, y, UC + 1.7), 0.14, 0.2, WOOD)
        v.trim.box(x - 0.08, y, UC - 0.08, x + 0.08, Y2 + upp(UB) - 0.2, UC + 0.08, WOOD)
    for (r, w) in ((2.35, 0.13), (3.8, 0.13), (UB, 0.15)):
        for s in (-1, 1) if r < UB else (1,):
            z = UC + s * (UB - r)
            v.beam((-UA + VERGE + 0.05, Y2 + upp(r) - 0.16, z), (UA - VERGE - 0.05, Y2 + upp(r) - 0.16, z), w, w, WOOD)


# ================================================================ roofs
def lower_roof(v):
    X, N, S = CX + RUN, ZN - RUN, ZS + RUN
    side = lambda L: (lambda u: min(RUN, u, L - u))                                                          # noqa: E731
    kw = dict(lift=0.42, reach=3.0)
    D = S - N

    def lo_w(u):
        """The west side starts where the roof of the wing sinks below it."""
        z = N + u
        if abs(z - ZM) >= WR:
            return 0.0
        h, r = h_wing(z), 0.0
        while r < RUN and Y1 + low(r) < h:
            r += 0.01
        return r
    west = Plane((-X, N), (0, 1), (1, 0), D, Y1, low, side(D), lo_w, cuts=[ZM - N + q for q in (-3.3, -2.9, -2.5, -2.2, -1.9, -1.5, -1.1, -0.7, -0.3, 0.3, 0.7, 1.1, 1.5, 1.9, 2.2, 2.5, 2.9, 3.3)], **kw)
    planes = [Plane((-X, S), (1, 0), (0, -1), 2 * X, Y1, low, side(2 * X), **kw), Plane((X, S), (0, -1), (-1, 0), D, Y1, low, side(D), **kw),
              Plane((X, N), (-1, 0), (0, 1), 2 * X, Y1, low, side(2 * X), **kw), west]
    for p in planes:
        cover(v, p)
    v.horns = []
    for p in planes:
        v.horns.append(hip(v, p, 0, RUN))
    q = 0.1                                                                     # ridge along the wall
    for (a, b) in (((-CX - q, ZS + q), (CX + q, ZS + q)), ((CX + q, ZS + q), (CX + q, ZN - q)), ((CX + q, ZN - q), (-CX - q, ZN - q)), ((-CX - q, ZN - q), (-CX - q, ZS + q))):
        y = Y1 + low(RUN) + THICK - 0.03
        sweep(v.trim, [(a[0], y, a[1]), (b[0], y, b[1])], band(0.17, 0.13), TILE)


def wing_roof(v):
    x0, x1 = WX - 0.62, -CX - 0.12
    L = x1 - x0

    def start(x):
        """Near the core the slopes begin where they rise out of the lower roof."""
        if x < -CX - RUN:
            return 0.0
        h, r = Y1 + low(x + CX + RUN), 0.0
        while r < WR and WY + low(r) < h:
            r += 0.01
        return r
    cuts = [-CX - RUN - x0 + q for q in (0.0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1)]
    s = Plane((x0, ZM + WR), (1, 0), (0, -1), L, WY, low, lambda u: WR, lambda u: start(x0 + u), lift=0.16, reach=1.6, ends=(True, False), cuts=cuts)
    n = Plane((x1, ZM - WR), (-1, 0), (0, 1), L, WY, low, lambda u: WR, lambda u: start(x1 - u), lift=0.16, reach=1.6, ends=(False, True), cuts=[L - c for c in cuts])
    for p in (s, n):
        cover(v, p)
    y = WY + low(WR) + THICK
    sweep(v.trim, [(x0 - 0.5, y + 0.36, ZM), (x0 - 0.2, y + 0.15, ZM), (x0 + 0.2, y + 0.04, ZM), (x0 + 0.9, y, ZM), (x1, y, ZM)], band(0.17, 0.24), TILE, [0.45, 0.75, 0.95, 1, 1])
    for (p, u) in ((s, 0.0), (n, L)):
        verge(v, p, u, 0.0, WR)


def verge(v, p, u, r0, r1, out=0.0):
    """Edge of a slope over a gable: a board below, a low ridge of tiles above, the slab's side closed."""
    d = np.array([p.e[0], 0, p.e[1]]) * (-1 if u < p.L / 2 else 1)
    n = 7
    rs = [r0 + (r1 - r0) * k / n for k in range(n + 1)]
    for a, b in zip(rs, rs[1:]):
        A, B = np.array(p.P(u, a)), np.array(p.P(u, b))
        lo, hi = -0.26, THICK + 0.01
        q = [A + [0, lo, 0], B + [0, lo, 0], B + [0, hi, 0], A + [0, hi, 0]]
        v.trim.poly([tuple(x + d * 0.045) for x in q], WOOD, normal=tuple(d))
        v.trim.poly([tuple(x) for x in q], WOOD, normal=tuple(-d))
        v.trim.poly([tuple(A + [0, lo, 0]), tuple(B + [0, lo, 0]), tuple(B + [0, lo, 0] + d * 0.045), tuple(A + [0, lo, 0] + d * 0.045)], WOOD, normal=(0, -1, 0))
    sweep(v.trim, [np.array(p.P(u, r, THICK - 0.01)) - d * 0.05 for r in rs], band(0.15, 0.1), TILE)
    A = np.array(p.P(u, r0))
    v.trim.poly([tuple(A + [0, -0.26, 0]), tuple(A + [0, THICK, 0]), tuple(A + [0, THICK, 0] + d * 0.045), tuple(A + [0, -0.26, 0] + d * 0.045)], WOOD, normal=(-p.i[0], 0, -p.i[1]))


def upper_roof(v):
    W, D = 2 * UA, 2 * UB
    N, S = UC - UB, UC + UB
    kw = dict(lift=0.62, reach=3.6)
    main_hi = lambda u: UB if min(u, W - u) >= VERGE else min(u, W - u)                                      # noqa: E731
    side_hi = lambda u: min(GABLE + 0.02, u, D - u)                                                          # noqa: E731
    planes = [Plane((-UA, S), (1, 0), (0, -1), W, Y2, upp, main_hi, cuts=(VERGE, W - VERGE), **kw), Plane((UA, S), (0, -1), (-1, 0), D, Y2, upp, side_hi, cuts=(GABLE, D - GABLE), **kw),
              Plane((UA, N), (-1, 0), (0, 1), W, Y2, upp, main_hi, cuts=(VERGE, W - VERGE), **kw), Plane((-UA, N), (0, 1), (1, 0), D, Y2, upp, side_hi, cuts=(GABLE, D - GABLE), **kw)]
    for p in planes:
        cover(v, p)
    for p in planes:
        v.horns.append(hip(v, p, 0, VERGE + 0.05, 0.18, 0.15, 0.62, 0.62))
    for p in (planes[0], planes[2]):
        for u in (VERGE, W - VERGE):
            verge(v, p, u, VERGE, UB)
    for s in (-1, 1):                                                           # gables
        x = s * (UA - GABLE)
        base = Y2 + upp(GABLE) + 0.02
        zs = np.linspace(UC - (UB - GABLE), UC + (UB - GABLE), 17)
        for sd in (-1, 1):
            for a, b in zip(zs, zs[1:]):
                f = lambda z: max(base, Y2 + upp(UB - abs(z - UC)))                                          # noqa: E731
                q = [(x + sd * 0.06, base, a), (x + sd * 0.06, base, b), (x + sd * 0.06, f(b), b), (x + sd * 0.06, f(a), a)]
                q = [t for k, t in enumerate(q) if math.dist(t, q[k - 1]) > 1e-4]
                if len(q) > 2:
                    v.shell.poly(q, WALL, normal=(sd, 0, 0), lm=0.5)
                    if sd == s:
                        v.lod.poly(q, WALL, normal=(sd, 0, 0))
        c = x + s * 0.075
        R = 0.46
        y = base + 0.95
        ring = [(UC + R * math.cos(k * math.pi / 8), y + R * math.sin(k * math.pi / 8)) for k in range(17)]
        for (a, b) in zip(ring, ring[1:]):
            v.beam((c, a[1], a[0]), (c, b[1], b[0]), 0.05, 0.07, WOOD, up=(0, a[1] + b[1] - 2 * y, a[0] + b[0] - 2 * UC), caps=False)
        ice(v, False, c, ring[:-1], 71 + s, 0.22)
        sweep(v.trim, [(x + s * 0.12, base + 0.1, zs[0] + 0.1), (x + s * 0.12, base + 0.1, zs[-1] - 0.1)], band(0.16, 0.1), TILE)
        e = s * (UA - VERGE + 0.05)                                             # the fish-shaped board under the point of the gable
        yt = Y2 + upp(UB) - 0.2
        for (w, a, b) in ((0.05, 0.0, 0.16), (0.12, 0.16, 0.27), (0.16, 0.27, 0.44), (0.1, 0.44, 0.56), (0.045, 0.56, 0.68)):
            v.trim.box(e - 0.02, yt - b, UC - w, e + 0.02, yt - a, UC + w, WOOD)
        v.col.box(x - 0.2, base, UC - 2.2, x + 0.2, base + 1.2, UC + 2.2)
    # main ridge with rising ends and a small jar in the middle
    y = Y2 + upp(UB) + THICK
    e = UA - VERGE
    pts = [(e + 0.62, y + 0.78, UC), (e + 0.5, y + 0.52, UC), (e + 0.25, y + 0.25, UC), (e - 0.15, y + 0.1, UC), (e - 0.9, y + 0.02, UC), (e - 2.2, y, UC)]
    sc = [0.3, 0.5, 0.75, 0.92, 1.0, 1.0]
    sweep(v.trim, pts + [(-a, b, c) for a, b, c in pts[::-1]], band(0.2, 0.32), TILE, sc + sc[::-1])
    v.lod.box(-e, y, UC - 0.1, e, y + 0.36, UC + 0.1, DARK)
    v.col.box(-e, y - 0.2, UC - 0.15, e, y + 0.4, UC + 0.15)
    finial(v, 0.0, y, UC)


def finial(v, x, y, z, s=1.0):
    """Small jar of grey tile in the middle of a ridge or on the point of a roof."""
    for (w, a, b) in ((0.17, 0.4, 0.46), (0.1, 0.46, 0.52), (0.15, 0.52, 0.6), (0.19, 0.6, 0.76), (0.14, 0.76, 0.84), (0.06, 0.84, 0.95), (0.1, 0.95, 1.03), (0.035, 1.03, 1.2)):
        w, a, b = w * s, a * s, b * s
        ring = [(math.cos(k * math.pi / 4 + 0.39) * w, math.sin(k * math.pi / 4 + 0.39) * w) for k in range(9)]
        for p, q in zip(ring, ring[1:]):
            v.trim.poly([(x + p[0], y + a, z + p[1]), (x + q[0], y + a, z + q[1]), (x + q[0], y + b, z + q[1]), (x + p[0], y + b, z + p[1])], TILE, normal=(p[0] + q[0], 0, p[1] + q[1]))
        v.trim.poly([(x + p[0], y + b, z + p[1]) for p in ring[:-1]], TILE, normal=(0, 1, 0))
        v.trim.poly([(x + p[0], y + a, z + p[1]) for p in ring[:-1]], TILE, normal=(0, -1, 0))


# ================================================================ rest pavilion on the third terrace
def pavilion(v):
    """Four posts under a pointed roof, benches on three sides from which one looks over the terraces to the sea."""
    x, y, z = PAV
    q, A, E = 2.05, 1.55, 2.45
    f = lambda r: 0.32 * r + 0.15 * r * r                                                                   # noqa: E731
    v.block(x - q, y - 0.7, z - q, x + q, y - 0.02, z + q, 'fieldstone', skip='D', lm=0.5, collide=False)
    v.slab(x - q - 0.05, z - q - 0.05, x + q + 0.05, z + q + 0.05, y, 0.12, STONE, STONE, edge=STONE, lm_bottom=0, lod='top')
    v.col.box(x - q, y - 0.7, z - q, x + q, y, z + q)
    v.block(x - q - 0.4, y - 0.7, z - 0.8, x - q - 0.05, y - 0.15, z + 0.8, STONE, skip='D', lm=0.5)
    for k in range(-2, 3):
        v.trim.box(x + k * 0.82 - 0.005, y - 0.01, z - q, x + k * 0.82 + 0.005, y + 0.003, z + q, 'grey_tile_dark', skip='D')
        v.trim.box(x - q, y - 0.01, z + k * 0.82 - 0.005, x + q, y + 0.003, z + k * 0.82 + 0.005, 'grey_tile_dark', skip='D')
    top = y + 2.62
    for s in (-1, 1):
        v.beam((x - A - 0.3, top - 0.1, z + s * A), (x + A + 0.3, top - 0.1, z + s * A), 0.12, 0.18, WOOD)
        v.beam((x + s * A, top - 0.1, z - A - 0.3), (x + s * A, top - 0.1, z + A + 0.3), 0.12, 0.18, WOOD)
        frieze(v, True, z + s * A, x - A + 0.12, x + A - 0.12, top - 0.19, 0.28, 0.6)
        frieze(v, False, x + s * A, z - A + 0.12, z + A - 0.12, top - 0.19, 0.28, 0.6)
        seat_rail(v, True, z + s * A, x - A + 0.12, x + A - 0.12, y, s)
    seat_rail(v, False, x + A, z - A + 0.12, z + A - 0.12, y, 1)
    v.pavilion = [(x + a * A, y, z + b * A) for a in (-1, 1) for b in (-1, 1)]
    ye = top - f(E - A) + 0.1
    kw = dict(lift=0.42, reach=1.9)
    side = lambda u: min(u, 2 * E - u)                                                                       # noqa: E731
    planes = [Plane((x - E, z + E), (1, 0), (0, -1), 2 * E, ye, f, side, cuts=(E,), **kw), Plane((x + E, z + E), (0, -1), (-1, 0), 2 * E, ye, f, side, cuts=(E,), **kw),
              Plane((x + E, z - E), (-1, 0), (0, 1), 2 * E, ye, f, side, cuts=(E,), **kw), Plane((x - E, z - E), (0, 1), (1, 0), 2 * E, ye, f, side, cuts=(E,), **kw)]
    for p in planes:
        cover(v, p, rafters=0.27)
        hip(v, p, 0, E - 0.02, 0.13, 0.09, 0.45, 0.46)
    yt = ye + f(E)
    v.trim.box(x - 0.09, yt - 0.62, z - 0.09, x + 0.09, yt + 0.02, z + 0.09, WOOD)
    v.trim.box(x - 0.13, yt - 0.72, z - 0.13, x + 0.13, yt - 0.62, z + 0.13, WOOD)
    finial(v, x, yt - 0.28, z, 1.15)


# ================================================================ court
def court(v):
    y = -0.47
    z0, z1 = 6.12 + 0.76, COURT
    rnd = random.Random(4)
    T = v.trim
    z = z0
    row = 0
    while z < z1 - 0.1:                                                         # paving in courses, a broad walk in the middle
        d = min(rnd.uniform(0.52, 0.78), z1 - z)
        if z1 - z - d < 0.3:
            d = z1 - z
        x = -7.0 + rnd.uniform(0, 0.2)
        while x < 6.95:
            w = rnd.uniform(0.6, 1.25)
            b = min(x + w, 7.0)
            for lim in (-1.5, 1.5):
                if x < lim < b:
                    b = lim if lim - x > 0.25 else b
            if 7.0 - b < 0.3:
                b = 7.0
            walk = -1.51 < x and b < 1.51
            t = y + (0.03 if walk else rnd.uniform(0.008, 0.024))
            T.box(x + 0.012, y - 0.12, z + 0.012, b - 0.012, t, z + d - 0.012, STONE if walk or rnd.random() < 0.8 else 'fieldstone', skip='D', rot=bool(rnd.randrange(2)))
            x = b
        z += d
        row += 1
    T.box(-7.0, y - 0.2, z0, 7.0, y - 0.005, z1, 'grey_tile_dark', skip='D')
    v.lod.box(-7.0, y - 0.2, z0, 7.0, y + 0.02, z1, STONE)
    v.col.box(-7.0, y - 0.4, z0, 7.0, y + 0.02, z1)
    # the gate
    zg = COURT - 0.55
    G = 1.32
    for s in (-1, 1):
        v.block(s * G - 0.2, y - 0.6, zg - 0.2, s * G + 0.2, y + 0.42, zg + 0.2, STONE, skip='D', lm=0.5)
        T.box(s * G - 0.1, y + 0.42, zg - 0.1, s * G + 0.1, y + 2.75, zg + 0.1, WOOD)
        v.col.box(s * G - 0.13, y + 0.4, zg - 0.13, s * G + 0.13, y + 2.75, zg + 0.13, False)
        v.beam((s * G, y + 2.25, zg), (s * (G - 0.42), y + 2.5, zg), 0.07, 0.09, WOOD)
        v.beam((s * G, y + 2.25, zg), (s * (G + 0.42), y + 2.5, zg), 0.07, 0.09, WOOD)
        for d in (-1, 1):
            v.beam((s * G, y + 2.2, zg), (s * G, y + 2.62, zg + d * 0.62), 0.07, 0.09, WOOD)
        a, b = sorted((s * (G + 0.2), s * (G + 2.7)))                           # short walls beside it
        v.block(a, y - 0.6, zg - 0.16, b, y + 1.42, zg + 0.16, WALL, skip='D', lod=True)
        T.box(a, y - 0.1, zg - 0.18, b, y + 0.2, zg + 0.18, STONE)
        m = (a + b) / 2
        q = [(m + math.cos(math.radians(k)) * w, y + 0.32 + math.sin(math.radians(k)) * w) for w, ks in ((0.92, range(50, 131, 16)), (0.42, range(130, 49, -16))) for k in ks]
        for sd in (-1, 1):                                                      # a fan-shaped window, blind, with tracery
            f = zg + sd * 0.166
            T.poly([(p[0], p[1], f) for p in q], 'grey_tile_dark', normal=(0, 0, sd))
            for p0, p1 in zip(q, q[1:] + q[:1]):
                v.beam((*p0, f + sd * 0.012), (*p1, f + sd * 0.012), 0.05, 0.05, STONE, up=(0, 0, 1), caps=False)
            for t in range(1, 6):
                r = math.radians(50 + 80 * t / 6)
                v.beam((m + math.cos(r) * 0.42, y + 0.32 + math.sin(r) * 0.42, f + sd * 0.008), (m + math.cos(r) * 0.92, y + 0.32 + math.sin(r) * 0.92, f + sd * 0.008), 0.024, 0.024, STONE, up=(0, 0, 1), caps=False)
        for sd in (-1, 1):                                                      # tiles along the top of the wall
            p = Plane((a - 0.06 if sd > 0 else b + 0.06, zg + sd * 0.36), (sd, 0), (0, -sd), b - a + 0.12, y + 1.38, lambda r: 0.45 * r, lambda u: 0.36, ends=(False, False))
            cover(v, p, rib=0.22, rafters=None, collide=False)
        sweep(T, [(a - 0.3, y + 1.38 + 0.162 + THICK + 0.1, zg), (a, y + 1.38 + 0.162 + THICK, zg), (b, y + 1.38 + 0.162 + THICK, zg), (b + 0.3, y + 1.38 + 0.162 + THICK + 0.1, zg)], band(0.14, 0.09), TILE, [0.6, 1, 1, 0.6])
        v.col.box(a, y + 1.4, zg - 0.36, b, y + 1.75, zg + 0.36, False)
    for (yy, h, e) in ((2.72, 0.2, 0.55), (2.3, 0.14, 0.12)):
        v.beam((-G - e, y + yy, zg), (G + e, y + yy, zg), 0.13, h, WOOD)
    for s in (-1, 1):
        v.beam((-G - 0.75, y + 2.72, zg + s * 0.62), (G + 0.75, y + 2.72, zg + s * 0.62), 0.09, 0.11, WOOD)
        p = Plane(((-G - 1.0) * s, zg + s * 1.02), (s, 0), (0, -s), 2 * G + 2.0, y + 2.66, lambda r: 0.36 * r + 0.16 * r * r, lambda u: 1.02, lift=0.3, reach=1.5)
        cover(v, p, rafters=0.24)
        for u in (0.0, p.L):
            verge(v, p, u, 0.0, 1.02)
    yr = y + 2.66 + 0.36 * 1.02 + 0.16 * 1.02 ** 2 + THICK
    e = G + 1.0
    pts = [(e + 0.3, yr + 0.62, zg), (e + 0.12, yr + 0.42, zg), (e - 0.15, yr + 0.24, zg), (e - 0.5, yr + 0.12, zg), (e - 1.2, yr + 0.0, zg)]
    sc = [0.35, 0.6, 0.85, 1, 1]
    sweep(T, pts + [(-a, b, c) for a, b, c in pts[::-1]], band(0.15, 0.18), TILE, sc + sc[::-1])
