"""The tea house 听潮轩 on the summit of 石门岛: white walls and black tiles as they are built south of the Yangtze, stepped
"horse-head" gables, a round gate, a round window that frames the bay, and lattice windows open to the sea. With it its
furniture, a cup, and the bronze armillary sphere in the court. src/world/isles/TeaHouse.ts places it all.

The house has its middle at the origin and its floor at PLINTH. The gate is on the -X side, the round window on +Z.
"""
import math

import numpy as np
from kit import MB, UP, box as kit_box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_tower import beam
from scenery_trail import S as GRANITE, S2 as GRANITE_2, S3 as GRANITE_3
from skit import IRON, lathe, sheet, sphere, torus

HX, HZ, PLINTH = 2.8, 2.1, 0.34
EAVE, RISE, OUT = PLINTH + 2.55, 1.7, 2.78              # where the tiles end, how far they climb to the ridge, and how far out they reach
GATE = (0.0, PLINTH + 0.95, 1.12)                       # z, height, radius
MOON = (0.55, PLINTH + 1.5, 1.05)                       # x, height, radius
LIME, LIME_D = (0.98, 0.97, 0.94), (0.72, 0.71, 0.67)
TILE, TILE_L, TILE_D = hexc('#3d4347'), hexc('#5b6366'), hexc('#25292c')
BRICK, BRICK_L = hexc('#6f7879'), hexc('#8d9695')
WOOD, WOOD_D, WOOD_L = (0.52, 0.36, 0.26), (0.34, 0.24, 0.19), (0.74, 0.55, 0.4)
PAPER, BRONZE, BRONZE_L, BRONZE_D = hexc('#f6e7c4'), hexc('#5f4a2c'), hexc('#8d6d3c'), hexc('#35352a')
CELADON, CELADON_D, CLAY = hexc('#a9c9b4'), hexc('#7fa893'), hexc('#6d3f2c')
Z0 = (0.0, 0.0)
FINE = True


def box(mb, c, half, col, M=None, top_col=None, ch=None):
    kit_box(mb, c, half, col, M=M, top_col=top_col, ch=ch if FINE else 0)


def roof_y(z):
    return EAVE + RISE * max(0.0, 1 - abs(z) / OUT) ** 1.25


# ------------------------------------------------------------------ walls with openings
def round_hole(c, y, r):
    def f(a):
        d = r * r - (a - c) ** 2
        return None if d <= 0 else (y - math.sqrt(d), y + math.sqrt(d))
    return f, [c + r * math.sin(math.pi / 2 * k / 14) for k in range(-14, 15)]


def square_hole(a0, a1, y0, y1):
    return (lambda a: (y0, y1) if a0 < a < a1 else None), [a0, a1]


def wall(mb, axis, at, thick, a0, a1, top, holes=(), cuts=()):
    """A plastered wall along x (axis 'x', at z = `at`) or along z. `top(a)`: its height. It is a little grey near the
    ground. Openings are given as (span at a, break points)."""
    brk = sorted({round(b, 5) for b in [a0, a1, *cuts, *[a0 + (a1 - a0) * k / 12 for k in range(13)], *[p for _, ps in holes for p in ps]] if a0 - 1e-6 <= b <= a1 + 1e-6})
    P = (lambda a, y, d: v3(a, y, at + d)) if axis == 'x' else (lambda a, y, d: v3(at + d, y, a))
    y0 = PLINTH - 0.02

    def tone(a, y):
        stain = 0.5 * math.exp(-(y - y0) / 0.16) + 0.1 * abs(math.sin(a * 3.1 + 1.3)) * math.exp(-(y - y0) / 0.7)
        return mix(LIME, LIME_D, min(1.0, stain))

    def piece(p, q, l0, l1, h0, h1):
        """between a = p and a = q, from l0 / l1 up to h0 / h1"""
        if h0 - l0 < 1e-4 and h1 - l1 < 1e-4:
            return
        steps = [0.0, 0.12, 0.35, 1.0] if min(l0, l1) < y0 + 0.01 and max(h0, h1) - y0 > 0.5 else [0.0, 1.0]
        for s in (1, -1):
            d = s * thick / 2
            n = v3(0, 0, s) if axis == 'x' else v3(s, 0, 0)
            for u, v in zip(steps, steps[1:]):
                c = [(p, l0 + (h0 - l0) * u), (q, l1 + (h1 - l1) * u), (q, l1 + (h1 - l1) * v), (p, l0 + (h0 - l0) * v)]
                ids = [mb.add(P(a, y, d), n, tone(a, y), (-1, 0)) for a, y in c]
                mb.quad(*(ids if (s > 0) == (axis == 'x') else ids[::-1]))
            # inside the wall, where nobody sees it: what throws the shadow. The faces themselves lie too close to the corners of the room, the sun would leak in there
            ids = [mb.add(P(a, y, s * -0.02), n, LIME, (-1, 0)) for a, y in ((p, l0), (q, l1), (q, h1), (p, h0))]
            mb.quad(*(ids if (s > 0) == (axis == 'x') else ids[::-1]))
    for p, q in zip(brk, brk[1:]):
        m = (p + q) / 2
        hit = next(((f, f(m)) for f, _ in holes if f(m)), None)
        h = top(m)
        if not hit:
            piece(p, q, y0, y0, h, h)
            continue
        f = hit[0]
        e = 1e-7
        s0, s1 = f(p + e) or f(p - e) or (sum(f(m)) / 2,) * 2, f(q - e) or f(q + e) or (sum(f(m)) / 2,) * 2
        piece(p, q, y0, y0, max(y0, s0[0]), max(y0, s1[0]))
        piece(p, q, s0[1], s1[1], h, h)


def ring_frame(mb, axis, at, c, y, r, depth, wide=0.13, floor=None, n=44):
    """Dressed brick round a circular opening, standing a little proud of both faces of the wall."""
    n = n if FINE else 22
    for k in range(n):
        a = math.tau * (k + 0.5) / n
        mid = r + wide / 2 - 0.02
        u, v = math.sin(a) * mid, y + math.cos(a) * mid
        if floor is not None and v < floor + 0.02:
            continue
        w = math.pi * (r + wide) / n - 0.004
        M = rot_z(-a) if axis == 'x' else rot_x(a)
        half = (w, wide / 2, depth / 2) if axis == 'x' else (depth / 2, wide / 2, w)
        box(mb, v3(c + u, v, at) if axis == 'x' else v3(at, v, c + u), half, shade(BRICK_L, 0.92 + 0.14 * (k % 2)), M=M, ch=0.008)


# ------------------------------------------------------------------ tiles
def tiled(tl, base, x0, x1, side, step=0.165):
    """One slope of the roof between the gables: rows of half-round tiles over a dark bed; `side` +1 looks to +Z."""
    P = lambda x, t, dy=0.0: v3(x, roof_y(OUT * (1 - t)) + dy, side * OUT * (1 - t))
    sheet(base, lambda u, v: P(x0 + (x1 - x0) * u, v, 0.0), 4, 10, lambda u, v: shade(TILE_D, 0.9), flip=side > 0)
    sheet(base, lambda u, v: P(x0 + (x1 - x0) * u, v, -0.09), 4, 10, lambda u, v: LIME_D, flip=side < 0)
    sheet(tl, lambda u, v: P(x0 + (x1 - x0) * u, 0.0, -0.09 + 0.09 * v), 6, 1, TILE, flip=side > 0)
    n = int(round((x1 - x0) / step))
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        laps = 13 if FINE else 4
        tone = 0.86 + 0.26 * (abs(math.sin(i * 12.9 + side)) % 1)
        pts, rad, col = [], [], []
        for q in range(laps):
            for f, r in (((0.03, 0.044), (1.0, 0.055)) if FINE else ((1.0, 0.05),) if q else ((0.0, 0.05), (1.0, 0.05))):
                pts.append(P(x, 0.985 * (1 - (q + f) / laps), 0.014)); rad.append(r)
                col.append(shade(mix(TILE, TILE_L, 0.75 * (f == 1.0)), tone * (0.88 + 0.2 * (abs(math.sin(i * 4.1 + q * 7.7)) % 1))))
        tube(tl, pts, rad, 6 if FINE else 3, col, [Z0] * len(pts), cap=False, start_normal=UP)
        if FINE:
            d = norm(pts[-1] - pts[-2])
            M = rot_x(side * (math.pi / 2 + math.asin(max(-1, min(1, -d[1])))))
            lathe(tl, [(0.056, -0.012), (0.056, 0.006), (0.04, 0.01), (0.036, 0.004), (0.0, 0.006)], 9, TILE_L, at=pts[-1], M=M, cols=[TILE, TILE_L, TILE_L, TILE, TILE_L])
            if i < n:                                                       # drip tiles, a pointed leaf between two rows
                a, b = P(x + 0.045, 0, -0.005), P(x + (x1 - x0) / n - 0.045, 0, -0.005)
                m = (a + b) / 2 + v3(0, -0.085, side * 0.014)
                o = v3(0, -0.03, side * 0.012)
                ids = [tl.add(p, v3(0, 0.15, side), c) for p, c in ((a, TILE), (b, TILE), (b + o, TILE_L), (m, TILE_L), (a + o, TILE_L))]
                for t in ((0, 4, 3), (0, 3, 1), (1, 3, 2)):
                    tl.tri(*(t if side > 0 else t[::-1]))


def cap(tl, x, z0, z1, y, tip):
    """The little tiled roof along the top of one step of a gable. `tip` -1 / +1: which end sweeps up, 0: both."""
    w = 0.29
    for s in (-1, 1):
        n = max(2, int(round((z1 - z0) / 0.125)))
        ids = [tl.add(p, norm(v3(s * 0.5, 0.85, 0)), TILE_D) for p in (v3(x, y + 0.16, z0), v3(x, y + 0.16, z1), v3(x + s * w, y, z1), v3(x + s * w, y, z0))]
        tl.quad(*(ids if s > 0 else ids[::-1]))
        ids = [tl.add(p, v3(0, -1, 0), shade(LIME_D, 0.8)) for p in (v3(x, y - 0.012, z0), v3(x, y - 0.012, z1), v3(x + s * w, y - 0.012, z1), v3(x + s * w, y - 0.012, z0))]
        tl.quad(*(ids[::-1] if s > 0 else ids))
        for i in range(n + 1):
            z = z0 + 0.02 + (z1 - z0 - 0.04) * i / n
            tube(tl, [v3(x + s * 0.03, y + 0.165, z), v3(x + s * w * 0.55, y + 0.085, z), v3(x + s * (w + 0.015), y + 0.012, z)], [0.034, 0.038, 0.042], 6 if FINE else 3,
                 [TILE, shade(TILE_L, 0.9 + 0.1 * (i % 2)), TILE_L], [Z0] * 3, start_normal=UP)
    box(tl, v3(x, y - 0.045, (z0 + z1) / 2), (0.2, 0.035, (z1 - z0) / 2 - 0.02), BRICK, ch=0.006)
    box(tl, v3(x, y - 0.1, (z0 + z1) / 2), (0.165, 0.025, (z1 - z0) / 2 - 0.03), LIME, ch=0.004)
    box(tl, v3(x, y + 0.2, (z0 + z1) / 2), (0.045, 0.05, (z1 - z0) / 2), TILE, ch=0.012)
    for e in ((-1, 1) if tip == 0 else (tip,)):                              # the horse's head
        z = z1 if e > 0 else z0
        tube(tl, [v3(x, y + 0.2, z - e * 0.24), v3(x, y + 0.215, z - e * 0.06), v3(x, y + 0.29, z + e * 0.09), v3(x, y + 0.42, z + e * 0.17)], [0.055, 0.058, 0.05, 0.022], 7,
             [TILE, TILE, TILE_L, TILE_L], [Z0] * 4, squash=[(1, 0.8)] * 4)


STEPS = [(0.0, 0.78, PLINTH + 4.62), (0.78, 1.62, PLINTH + 3.98), (1.62, 2.5, PLINTH + 3.42)]      # |z| from, to, height of a gable


def gable(pl, st, tl, x, gate):
    top = lambda z: next((h for a, b, h in STEPS if a <= abs(z) < b), STEPS[-1][2])
    e = HZ + 0.13
    wall(pl, 'z', x, 0.26, -e, e, top, [round_hole(*GATE)] if gate else [], [s * a for a, _, _ in STEPS[1:] for s in (-1, 1)])
    for s in (-1, 1):
        for a, b, h in STEPS:                                                # the narrow sides of the steps
            low = STEPS[STEPS.index((a, b, h)) + 1][2] if b < 2 else None
            if low:
                box(pl, v3(x, (low + h) / 2, s * (b - 0.02)), (0.1295, (h - low) / 2, 0.02), LIME, ch=0)
        box(pl, v3(x, (PLINTH + EAVE) / 2 - 0.1, s * (e - 0.01)), (0.1295, (EAVE - PLINTH) / 2 - 0.1, 0.012), LIME, ch=0)
        # the end that carries the eave, stepping out over the corner
        for k, (z, y, h) in enumerate(((2.3, 2.2, 0.06), (2.36, 2.31, 0.05), (2.42, 2.41, 0.05))):
            box(st, v3(x, PLINTH + y, s * (z + e) / 2), (0.14 + 0.008 * k, h, (z - e) / 2 + 0.03), BRICK if k % 2 else BRICK_L, ch=0.01)
        box(pl, v3(x, (PLINTH + 2.46 + STEPS[-1][2]) / 2, s * (e + 2.48) / 2), (0.13, (STEPS[-1][2] - PLINTH - 2.46) / 2, (2.48 - e) / 2), LIME, ch=0.004)
    cap(tl, x, -0.86, 0.86, STEPS[0][2] + 0.12, 0)
    for s in (-1, 1):
        for a, b, h in STEPS[1:]:
            z0, z1 = sorted((s * (a - 0.0), s * (b + 0.1)))
            cap(tl, x, z0, z1, h + 0.12, s)


# ------------------------------------------------------------------ timber
def lattice(mb, axis, at, a0, a1, y0, y1, cell=0.17, t=0.011, col=WOOD_D, frame=0.03):
    """A window of thin bars: squares within squares, joined corner to corner."""
    P = (lambda a, y: v3(a, y, at)) if axis == 'x' else (lambda a, y: v3(at, y, a))
    H = (lambda ha, hy, d: (ha, hy, d)) if axis == 'x' else (lambda ha, hy, d: (d, hy, ha))
    ca, cy = (a0 + a1) / 2, (y0 + y1) / 2
    for s in (-1, 1):
        box(mb, P(ca + s * ((a1 - a0) / 2 - frame / 2), cy), H(frame / 2, (y1 - y0) / 2, 0.022), col, ch=0.005)
        box(mb, P(ca, cy + s * ((y1 - y0) / 2 - frame / 2)), H((a1 - a0) / 2 - frame, frame / 2, 0.022), col, ch=0.005)
    if not FINE:
        for k in range(1, 4):
            box(mb, P(a0 + (a1 - a0) * k / 4, cy), H(0.014, (y1 - y0) / 2, 0.01), col, ch=0)
        return
    a0, a1, y0, y1 = a0 + frame, a1 - frame, y0 + frame, y1 - frame
    nx, ny = max(1, round((a1 - a0) / cell)), max(1, round((y1 - y0) / cell))
    dx, dy = (a1 - a0) / nx, (y1 - y0) / ny
    for i in range(1, nx):
        box(mb, P(a0 + dx * i, cy), H(t / 2, (y1 - y0) / 2, 0.012), col, ch=0)
    for j in range(1, ny):
        box(mb, P(ca, y0 + dy * j), H((a1 - a0) / 2, t / 2, 0.011), col, ch=0)
    for i in range(nx):
        for j in range(ny):
            if (i + j) % 2:
                continue
            c = (a0 + dx * (i + 0.5), y0 + dy * (j + 0.5))
            for s in (-1, 1):
                box(mb, P(c[0] + s * dx * 0.24, c[1]), H(t / 2, dy * 0.24, 0.009), WOOD, ch=0)
                box(mb, P(c[0], c[1] + s * dy * 0.24), H(dx * 0.24, t / 2, 0.009), WOOD, ch=0)


def lantern(wood, glow, p, r=0.17, h=0.36):
    """A six-sided lantern of paper in a dark frame; `p`: where its cord is tied, the lantern hangs 0.35 m below."""
    x, y, z = p[0], p[1] - 0.35, p[2]
    cylinder(wood, v3(*p), v3(x, y, z), 0.006, 0.006, 4, IRON, cap=False)
    lathe(wood, [(0.02, y - 0.02), (r * 1.25, y - 0.1), (r * 1.3, y - 0.125), (r * 1.0, y - 0.13)], 6, WOOD_D, at=(x, 0, z), cap=False)
    lathe(wood, [(r * 0.9, y - 0.15 - h), (r * 1.06, y - 0.145 - h), (r * 1.06, y - 0.12 - h), (r * 0.9, y - 0.115 - h)], 6, WOOD_D, at=(x, 0, z), cap=True)
    lathe(glow, [(r * 0.78, y - 0.12 - h), (r * 0.94, y - 0.12 - h / 2), (r * 0.9, y - 0.125)], 6, PAPER, at=(x, 0, z), cols=[hexc('#ffce7c'), hexc('#ffe6b0'), hexc('#ffd48c')])
    for k in range(6):
        a = math.tau * k / 6
        d = v3(math.cos(a), 0, math.sin(a))
        c = v3(x, 0, z)
        tube(wood, [c + d * r * 0.82 + UP * (y - 0.12 - h), c + d * r * 0.98 + UP * (y - 0.12 - h / 2), c + d * r * 0.94 + UP * (y - 0.12)], [0.009] * 3, 4, [WOOD_D] * 3, [Z0] * 3, cap=False)
        if FINE:
            tube(wood, [c + d * r * 1.28 + UP * (y - 0.12), c + d * r * 1.42 + UP * (y - 0.11), c + d * r * 1.5 + UP * (y - 0.07)], [0.011, 0.009, 0.005], 5, [WOOD_D] * 3, [Z0] * 3)
    lathe(wood, [(0.004, y - 0.38 - h), (0.02, y - 0.36 - h), (0.014, y - 0.2 - h), (0.022, y - 0.17 - h), (0.008, y - 0.15 - h)], 7, hexc('#a63226'), at=(x, 0, z))


def house(emit, lod):
    stone, plaster, wood, tile, base, glow, solid = MB(), MB(), MB(), MB(), MB(), MB(), MB()
    # ---- plinth, floor, steps before the gate
    ex, ez = HX + 0.2, HZ + 0.2
    for y0, y1, o in ((-0.08, 0.08, 0.05), (0.08, PLINTH - 0.1, 0.0), (PLINTH - 0.1, PLINTH - 0.012, 0.05)):
        box(stone, v3(0, (y0 + y1) / 2, 0), (ex + o, (y1 - y0) / 2, ez + o), GRANITE_2 if o else GRANITE_3, ch=0.012)
    for i in range(2):
        d = 0.32 * (2 - i)
        box(stone, v3(-ex - d / 2 + 0.02, PLINTH * (i + 1) / 3 - 0.09, 0), (d / 2 + 0.02, 0.09, 1.0 - 0.0 * i), GRANITE, ch=0.015)
    n = 11
    for i in range(n):                                                    # square bricks, laid straight
        for j in range(8):
            w, d = 2 * (HX - 0.12) / n, 2 * (HZ - 0.06) / 8
            t = shade((0.6, 0.63, 0.63), 0.88 + 0.2 * (abs(math.sin(i * 7.3 + j * 3.9)) % 1))
            box(stone, v3(-HX + 0.12 + w * (i + 0.5), PLINTH - 0.018, -HZ + 0.06 + d * (j + 0.5)), (w / 2 - 0.003, 0.018, d / 2 - 0.003), t, ch=0.003)
    box(stone, v3(-HX, PLINTH - 0.014, 0), (0.2, 0.018, 0.62), GRANITE, ch=0.006)
    # ---- the gables, the wall with the round window
    gable(plaster, stone, tile, -HX, True)
    gable(plaster, stone, tile, HX, False)
    ring_frame(stone, 'z', -HX, *GATE, 0.36, floor=PLINTH)
    inner = lambda x: roof_y(HZ) - 0.1
    wall(plaster, 'x', HZ, 0.24, -HX, HX, inner, [round_hole(*MOON), square_hole(-2.05, -1.05, PLINTH + 1.05, PLINTH + 1.95)])
    ring_frame(stone, 'x', HZ, *MOON, 0.34)
    lattice(wood, 'x', HZ, -2.05, -1.05, PLINTH + 1.05, PLINTH + 1.95, cell=0.15)
    for s in (-1, 1):
        box(stone, v3(-1.55, PLINTH + 1.5 + s * 0.485, HZ), (0.57, 0.035, 0.16), BRICK_L, ch=0.008)
        box(stone, v3(-1.55 + s * 0.535, PLINTH + 1.5, HZ), (0.035, 0.45, 0.16), BRICK_L, ch=0.008)
    # ---- the side to the sea: posts, a low wall, lattice windows, the middle bay open
    bays = [-HX + 0.13, -0.95, 0.95, HX - 0.13]
    wall(plaster, 'x', -HZ, 0.2, -HX, HX, lambda x: PLINTH + 0.52)
    box(wood, v3(0, PLINTH + 0.545, -HZ), ((bays[3] - bays[0]) / 2, 0.028, 0.17), WOOD_L, ch=0.01)
    for x in bays[1:3]:
        lathe(stone, [(0.13, PLINTH - 0.01), (0.145, PLINTH + 0.05), (0.12, PLINTH + 0.1)], 14, GRANITE, at=(x, 0, -HZ + 0.02))
        cylinder(wood, v3(x, PLINTH + 0.08, -HZ + 0.02), v3(x, EAVE + 0.1, -HZ + 0.02), 0.085, 0.08, 14 if FINE else 7, WOOD, cap=False)
    for a, b in zip(bays, bays[1:]):
        beam(wood, v3(a, EAVE - 0.06, -HZ + 0.02), v3(b, EAVE - 0.06, -HZ + 0.02), 0.06, 0.1, WOOD)
        lattice(wood, 'x', -HZ + 0.02, a + 0.08, b - 0.08, EAVE - 0.55, EAVE - 0.18, cell=0.13)
        if a == bays[1]:
            continue
        m = 3
        for k in range(m):
            w = (b - a - 0.16) / m
            lattice(wood, 'x', -HZ + 0.02, a + 0.08 + w * k + 0.004, a + 0.08 + w * (k + 1) - 0.004, PLINTH + 0.575, EAVE - 0.56, cell=0.16)
    for s in (-1, 1):                                                       # the leaves of the middle bay, folded back against the posts
        z = -HZ + 0.33
        lattice(wood, 'z', s * 0.83, z - 0.24, z + 0.24, PLINTH + 0.6, EAVE - 0.56, cell=0.16)
    # ---- the frames under the roof: two beams with a post between them, purlins, rafters
    for x in (-0.95, 0.95):
        y = PLINTH + 2.52
        tube(wood, [v3(x, y, -HZ + 0.06), v3(x, y + 0.05, 0), v3(x, y, HZ - 0.06)], [0.1, 0.115, 0.1], 10 if FINE else 6, [WOOD, WOOD_L, WOOD], [Z0] * 3, squash=[(1.15, 0.85)] * 3)
        for s in (-1, 1):
            lathe(wood, [(0.1, y + 0.1), (0.12, y + 0.16), (0.085, y + 0.26), (0.08, roof_y(1.05) - 0.16)], 9, WOOD_L, at=(x, 0, s * 1.05))
        tube(wood, [v3(x, y + 0.55, -1.12), v3(x, y + 0.58, 0), v3(x, y + 0.55, 1.12)], [0.08, 0.09, 0.08], 9 if FINE else 5, [WOOD, WOOD_L, WOOD], [Z0] * 3)
        lathe(wood, [(0.09, y + 0.64), (0.11, y + 0.72), (0.075, y + 0.82), (0.07, roof_y(0) - 0.2)], 9, WOOD_L, at=(x, 0, 0))
    for z in (0.0, 1.05, -1.05, HZ - 0.02, -HZ + 0.02):
        cylinder(wood, v3(-HX + 0.1, roof_y(z) - 0.17, z), v3(HX - 0.1, roof_y(z) - 0.17, z), 0.07, 0.07, 9 if FINE else 5, WOOD, cap=False)
    m = 19 if FINE else 7
    for i in range(m):
        x = -HX + 0.22 + (2 * HX - 0.44) * i / (m - 1)
        for s in (-1, 1):
            zs = [0.0, 0.5, 1.05, 1.6, HZ, OUT - 0.06]
            for a, b in zip(zs, zs[1:]):
                beam(wood, v3(x, roof_y(a) - 0.115, s * a), v3(x, roof_y(b) - 0.115, s * b), 0.026, 0.02, WOOD_D, ch=0)
    for s in (-1, 1):
        box(wood, v3(0, roof_y(OUT) - 0.1, s * (OUT - 0.03)), (HX - 0.14, 0.035, 0.014), WOOD, ch=0)
    # ---- the roof
    for s in (-1, 1):
        tiled(tile, base, -HX + 0.17, HX - 0.17, s)
    y = roof_y(0)
    box(tile, v3(0, y + 0.05, 0), (HX - 0.14, 0.07, 0.085), TILE, ch=0.012)
    box(tile, v3(0, y + 0.14, 0), (HX - 0.14, 0.02, 0.1), TILE_L, ch=0.006)
    if FINE:                                                              # the ridge: tiles set on edge, thinning out to a flower in the middle
        for i in range(74):
            x = -HX + 0.2 + (2 * HX - 0.4) * i / 73
            if abs(x) > 0.2:
                box(tile, v3(x, y + 0.215, 0), (0.008, 0.06, 0.07), shade(TILE_L, 0.82 + 0.3 * (abs(math.sin(i * 5.7)) % 1)), M=rot_z(0.32 * (1 if x > 0 else -1)), ch=0)
        for k in range(6):
            a = math.tau * k / 6
            torus(tile, v3(0.1 * math.cos(a), y + 0.3 + 0.1 * math.sin(a), 0), 0.07, 0.016, LIME, 12, 5, M=rot_x(math.pi / 2))
        torus(tile, v3(0, y + 0.3, 0), 0.2, 0.022, TILE_L, 24, 6, M=rot_x(math.pi / 2))
    # ---- boards for the name and the two lines of verse (the letters come from src/world/Carving.ts)
    x = -HX - 0.13
    box(solid, v3(x - 0.05, PLINTH + 2.5, 0), (0.04, 0.2, 0.67), hexc('#1c2530'), ch=0.006)
    for s in (-1, 1):
        box(wood, v3(x - 0.05, PLINTH + 2.5 + s * 0.225, 0), (0.055, 0.028, 0.72), WOOD_D, ch=0.008)
        box(wood, v3(x - 0.05, PLINTH + 2.5, s * 0.7), (0.055, 0.2, 0.028), WOOD_D, ch=0.008)
        box(solid, v3(x - 0.02, PLINTH + 1.32, s * 1.56), (0.025, 0.86, 0.145), hexc('#1c2530'), ch=0.006)
        for q in (-1, 1):
            box(wood, v3(x - 0.02, PLINTH + 1.32 + q * 0.875, s * 1.56), (0.035, 0.022, 0.165), WOOD_D, ch=0.006)
    # ---- lanterns: one in the middle of the room, two before the gate
    lantern(wood, glow, v3(0, PLINTH + 3.0, 0), 0.2, 0.4)
    for s in (-1, 1):
        yy = PLINTH + 3.06
        beam(wood, v3(-HX - 0.1, yy, s * 1.56), v3(-HX - 0.5, yy + 0.03, s * 1.56), 0.018, 0.022, WOOD_D)
        lantern(wood, glow, v3(-HX - 0.44, yy + 0.02, s * 1.56), 0.125, 0.27)
    for name, kind, mb in (('teaHouse', 'tri-stone', stone), ('teaHouse', 'tri-plaster', plaster), ('teaHouse', 'tri-wood', wood), ('teaHouse', 'solid-cut', tile), ('teaHouse', 'glow', glow)):
        if kind == 'solid-cut':
            mb.merge(base); mb.merge(solid)
        emit(name, kind, lod, mb, custom_normals=True)


# ------------------------------------------------------------------ what stands inside
def stool(wood, solid, x, z):
    """A drum of celadon porcelain, pierced, with rows of studs."""
    y = PLINTH
    pro = [(0.13, 0.0), (0.145, 0.03), (0.175, 0.12), (0.19, 0.22), (0.178, 0.33), (0.155, 0.41), (0.15, 0.435), (0.13, 0.45)]
    lathe(solid, [(r, y + h) for r, h in pro], 18, CELADON, at=(x, 0, z), cap=True, cols=[CELADON_D, CELADON_D, CELADON, shade(CELADON, 1.06), CELADON, CELADON_D, CELADON, CELADON])
    for k in range(18):
        a = math.tau * k / 18
        for r, h in ((0.176, 0.09), (0.166, 0.38)):
            sphere(solid, v3(x + math.cos(a) * r, y + h, z + math.sin(a) * r), 0.011, CELADON_D, 5)
    for k in range(4):
        a = math.tau * (k + 0.5) / 4
        torus(solid, v3(x + math.cos(a) * 0.186, y + 0.225, z + math.sin(a) * 0.186), 0.05, 0.009, CELADON_D, 14, 5, M=rot_y(-a) @ rot_z(math.pi / 2))


def round_board(wood, x, z, r, top, thick, col, seg=56):
    """A round table top out of planks: the grain runs straight across it and round its moulded rim."""
    from kit import grain_offset
    ga, gl = grain_offset(v3(x, top, z))
    prof = [(r - 0.03, -thick, 0.0, -1.0), (r - 0.004, -thick + 0.012, 0.8, -0.6), (r, -thick * 0.5, 1.0, 0.0), (r - 0.004, -0.007, 0.85, 0.5), (r - 0.013, 0.0, 0.25, 0.97), (r - 0.05, 0.0, 0.0, 1.0)]
    rows, run = [], 0.0
    for i, (q, h, nr, ny) in enumerate(prof):
        run += math.hypot(q - prof[i - 1][0], h - prof[i - 1][1]) if i else 0
        row = []
        for k in range(seg):
            a = math.tau * k / seg
            g = (ga + math.cos(a) * q, gl + math.sin(a) * q) if i > 3 else (ga + 0.6 + run, gl + math.pi * r * (1 - abs(2 * k / seg - 1)))
            row.append(wood.add(v3(x + math.cos(a) * q, top + h, z + math.sin(a) * q), v3(math.cos(a) * nr, ny, math.sin(a) * nr), col, (-1.0, 0.0), (0.0, 0.0), g))
        rows.append(row)
        if i:
            for k in range(seg):
                wood.quad(rows[i - 1][k], row[k], row[(k + 1) % seg], rows[i - 1][(k + 1) % seg])
    c = wood.add(v3(x, top, z), UP, col, (-1.0, 0.0), (0.0, 0.0), (ga, gl))
    for k in range(seg):
        wood.tri(c, rows[-1][(k + 1) % seg], rows[-1][k])


def table_legs(wood, x, z, hx, hz, h, r=0.024, col=WOOD_D):
    for a in (-1, 1):
        for b in (-1, 1):
            p = v3(x + a * hx, PLINTH, z + b * hz)
            tube(wood, [p, p + UP * (h * 0.5), p + UP * h], [r * 0.9, r, r * 1.05], 7, [col] * 3, [Z0] * 3, cap=False)
    for b in (-1, 1):
        beam(wood, v3(x - hx, PLINTH + h * 0.88, z + b * hz), v3(x + hx, PLINTH + h * 0.88, z + b * hz), 0.012, 0.03, col)
        beam(wood, v3(x + b * hx, PLINTH + h * 0.88, z - hz), v3(x + b * hx, PLINTH + h * 0.88, z + hz), 0.012, 0.03, col)


QIN = dict(x=0.0, z=-1.36, top=0.66)                    # the zither's table: its middle and height above the floor
TEA = dict(x=1.93, z=0.3, r=0.43, top=0.68)


def qin(wood, solid, x, y, z):
    """The seven-stringed zither: 1.2 m of black lacquer, the player on its +Z side, its head to their right (-X before the turn... +X here)."""
    n = 24 if FINE else 8

    def w(t):                                                             # half its width along its length, with the two waists
        return 0.092 - 0.02 * t - 0.012 * math.exp(-((t - 0.3) / 0.035) ** 2) - 0.01 * math.exp(-((t - 0.8) / 0.045) ** 2)
    X = lambda t: x + 0.6 - 1.2 * t
    top = lambda u, v: v3(X(u), y + 0.075 + 0.018 * (1 - (2 * v - 1) ** 2), z + (2 * v - 1) * w(u))
    lac, lac2 = hexc('#2b1b17'), hexc('#4a2c20')
    sheet(solid, top, n, 6, lambda u, v: mix(lac, lac2, 0.5 + 0.5 * math.sin(u * 23) * math.sin(v * 9)), flip=True)
    for s in (0, 1):
        sheet(solid, lambda u, v: v3(X(u), y + 0.03 + 0.045 * v, z + (2 * s - 1) * w(u) * (0.94 + 0.06 * v)), n, 1, lac, flip=s == 0)
    for t in (0.0, 1.0):
        box(solid, v3(X(t), y + 0.055, z), (0.006, 0.028, w(t)), lac2, ch=0)
    box(solid, v3(X(0.07), y + 0.1, z), (0.008, 0.012, w(0.07)), WOOD_L, ch=0.003)
    box(solid, v3(X(0.985), y + 0.088, z), (0.008, 0.009, w(0.98)), WOOD_L, ch=0.003)
    for k in range(7):
        q = (k - 3) * 0.0195
        tube(solid, [v3(X(0.07), y + 0.113, z + q), v3(X(0.985), y + 0.099, z + q * 0.82)], [0.0014, 0.0014], 3, [hexc('#e9dcc0')] * 2, [Z0] * 2, cap=False)
    for k in range(13):                                                   # thirteen studs of mother-of-pearl on the far side
        t = 0.12 + 0.8 * (0.5 - 0.5 * math.cos(math.pi * (k + 0.5) / 13))
        p = top(t, 0.1)
        lathe(solid, [(0.006 if k != 6 else 0.009, 0.001), (0.0, 0.0022)], 8, hexc('#f3f0e2'), at=p, cap=False)
    for k in (0.2, 0.75):
        for s in (-1, 1):
            cylinder(solid, v3(X(k), y, z + s * 0.055), v3(X(k), y + 0.032, z + s * 0.055), 0.013, 0.013, 7, lac)
    for k in range(3):                                                    # tassels
        tube(solid, [v3(X(0.03), y + 0.04, z - 0.03 + 0.03 * k), v3(X(-0.02), y + 0.0, z - 0.03 + 0.03 * k), v3(X(-0.022), y - 0.2, z - 0.03 + 0.032 * k)], [0.004, 0.005, 0.011], 5, [hexc('#a63226')] * 3, [Z0] * 3)


def furniture(emit):
    wood, solid, glow = MB(), MB(), MB()
    y = PLINTH
    # ---- the bench before the round window
    x, z = MOON[0], HZ - 0.55
    box(wood, v3(x, y + 0.42, z), (0.72, 0.03, 0.21), WOOD_L, ch=0.012)
    for s in (-1, 1):
        box(wood, v3(x + s * 0.6, y + 0.2, z), (0.03, 0.2, 0.17), WOOD, ch=0.01)
        torus(wood, v3(x + s * 0.44, y + 0.3, z), 0.075, 0.012, WOOD_D, 14, 5, M=rot_x(math.pi / 2))
    box(wood, v3(x, y + 0.35, z), (0.6, 0.03, 0.02), WOOD_D, ch=0.006)
    for s in (-0.36, 0.36):
        box(solid, v3(x + s, y + 0.475, z), (0.26, 0.026, 0.19), hexc('#2f5d73'), ch=0.018)
    # ---- the zither and its table, a stool behind it, incense beside it
    q = QIN
    box(wood, v3(q['x'], y + q['top'] - 0.018, q['z']), (0.74, 0.018, 0.2), WOOD, ch=0.008)
    table_legs(wood, q['x'], q['z'], 0.66, 0.15, q['top'] - 0.03)
    for s in (-1, 1):
        tube(wood, [v3(q['x'] + s * 0.72, y + q['top'] - 0.01, q['z'] - 0.19), v3(q['x'] + s * 0.77, y + q['top'] + 0.015, q['z'] - 0.19), v3(q['x'] + s * 0.8, y + q['top'] + 0.05, q['z'] - 0.19)], [0.012] * 3, 5, [WOOD] * 3, [Z0] * 3)
    qin(wood, solid, q['x'], y + q['top'], q['z'])
    stool(wood, solid, q['x'], q['z'] + 0.66)
    # ---- the tea table and its things
    t = TEA
    round_board(wood, t['x'], t['z'], t['r'], y + t['top'], 0.042, WOOD_L)
    lathe(wood, [(0.17, y), (0.19, y + 0.03), (0.07, y + 0.1), (0.055, y + 0.3), (0.085, y + 0.42), (0.05, y + 0.5), (0.2, y + t['top'] - 0.04)], 16, WOOD, at=(t['x'], 0, t['z']))
    for dx, dz in ((-0.7, 0.0), (0.0, -0.7), (0.0, 0.7)):
        stool(wood, solid, t['x'] + dx, t['z'] + dz)
    ty = y + t['top']
    box(wood, v3(t['x'] + 0.03, ty + 0.012, t['z']), (0.15, 0.012, 0.1), WOOD_D, ch=0.006)                                  # the tray
    p = v3(t['x'] - 0.06, ty + 0.024, t['z'] - 0.05)                                                                       # a little pitcher
    lathe(solid, [(0.02, 0), (0.028, 0.02), (0.024, 0.045), (0.029, 0.058)], 12, CELADON, at=p)
    # a plate with pastries
    p = v3(t['x'] + 0.1, ty, t['z'] + 0.2)
    lathe(solid, [(0.04, 0.0), (0.045, 0.006), (0.085, 0.016), (0.08, 0.013), (0.0, 0.009)], 18, CELADON, at=p)
    for k in range(5):
        a = math.tau * k / 5
        o = v3(math.cos(a) * 0.043, 0.012, math.sin(a) * 0.043)
        lathe(solid, [(0.017, 0.0), (0.021, 0.008), (0.018, 0.019), (0.0, 0.021)], 9, [hexc('#e9c98a'), hexc('#d98f8f'), hexc('#a8bd7c')][k % 3], at=p + o)
    # ---- a long side table by the wall: a vase with a branch in flower, a bowl, two books
    x, z = HX - 0.35, -1.2
    box(wood, v3(x, y + 0.86, z), (0.18, 0.02, 0.66), WOOD, ch=0.008)
    table_legs(wood, x, z, 0.14, 0.58, 0.85)
    for s in (-1, 1):
        box(wood, v3(x, y + 0.9, z + s * 0.65), (0.17, 0.03, 0.02), WOOD_D, ch=0.008)
    v = v3(x, y + 0.88, z - 0.38)
    lathe(solid, [(0.04, 0.0), (0.05, 0.02), (0.085, 0.12), (0.078, 0.19), (0.03, 0.27), (0.026, 0.33), (0.04, 0.36)], 18, CELADON, at=v)
    rng = np.random.default_rng(5)
    for k in range(4):
        d = norm(v3(-0.35 + 0.22 * k, 1.5, -0.5 + 0.36 * k))
        pts = [v + UP * 0.3 + d * s + v3(0.03 * math.sin(s * 9 + k), 0, 0.03 * math.cos(s * 8 + k)) for s in np.linspace(0, 0.55 - 0.07 * k, 6)]
        tube(solid, pts, [0.008, 0.007, 0.006, 0.005, 0.004, 0.003], 5, [hexc('#4d382c')] * 6, [Z0] * 6)
        for p in pts[2:]:
            for _ in range(3):
                o = p + rng.normal(0, 0.022, 3)
                sphere(solid, o, 0.013, hexc('#f3b9c4') if rng.random() < 0.7 else hexc('#fdf0ee'), 5, squash=(1, 0.75, 1))
    lathe(solid, [(0.035, 0.0), (0.04, 0.015), (0.085, 0.06), (0.09, 0.075), (0.08, 0.07), (0.0, 0.025)], 16, hexc('#33536b'), at=v3(x, y + 0.88, z + 0.05))
    for k in range(3):
        box(solid, v3(x + 0.005 * k, y + 0.9 + 0.036 * k, z + 0.38), (0.085, 0.017, 0.12), [hexc('#2f4a63'), hexc('#7a2f27'), hexc('#c9b588')][k], M=rot_y(0.12 * (k - 1)), ch=0.004)
    # the hanging scroll above it (its writing comes from Carving.ts)
    zc = 0.3
    box(solid, v3(HX - 0.142, y + 1.72, zc), (0.006, 0.62, 0.27), hexc('#b7a27a'), ch=0)
    box(solid, v3(HX - 0.15, y + 1.72, zc), (0.004, 0.47, 0.225), hexc('#f4ecd8'), ch=0)
    for s in (-1, 1):
        cylinder(wood, v3(HX - 0.155, y + 1.72 + s * 0.62, zc - 0.31), v3(HX - 0.155, y + 1.72 + s * 0.62, zc + 0.31), 0.016, 0.016, 8, WOOD_D)
    # ---- shelves in the corner by the gate, with tea caddies; a stove with a kettle below the small window
    x, z = -HX + 0.35, -1.5
    for h in (0.12, 0.55, 0.98, 1.41, 1.76):
        box(wood, v3(x, y + h, z), (0.17, 0.014, 0.42), WOOD, ch=0.005)
    for a in (-1, 1):
        for b in (-1, 1):
            box(wood, v3(x + a * 0.155, y + 0.89, z + b * 0.41), (0.018, 0.89, 0.018), WOOD_D, ch=0.005)
    box(wood, v3(x, y + 1.19, z + 0.05), (0.16, 0.2, 0.01), WOOD, ch=0)
    pots = [(0.12, -0.25, 0.085, 0.26, hexc('#33536b')), (0.12, 0.1, 0.1, 0.22, CLAY), (0.55, -0.2, 0.07, 0.2, CELADON), (0.55, 0.05, 0.06, 0.15, hexc('#f2ede0')), (0.55, 0.26, 0.065, 0.2, CLAY),
            (0.98, -0.2, 0.08, 0.22, hexc('#f2ede0')), (0.98, 0.24, 0.055, 0.13, hexc('#33536b')), (1.41, 0.22, 0.075, 0.2, CELADON), (1.41, -0.22, 0.06, 0.16, hexc('#7a2f27'))]
    for h, dz, r, H, c in pots:
        lathe(solid, [(r * 0.62, 0), (r * 0.9, H * 0.2), (r, H * 0.5), (r * 0.8, H * 0.78), (r * 0.45, H * 0.86), (r * 0.5, H * 0.9), (r * 0.5, H * 0.97), (r * 0.15, H), (r * 0.12, H * 1.08), (0, H * 1.1)], 14, c, at=v3(x, y + h + 0.014, z + dz))
    x, z = -1.55, HZ - 0.42
    lathe(solid, [(0.13, 0.0), (0.15, 0.03), (0.17, 0.2), (0.15, 0.33), (0.165, 0.36), (0.13, 0.36), (0.12, 0.3)], 18, hexc('#a2705a'), at=v3(x, y, z))
    lathe(glow, [(0.12, 0.3), (0.06, 0.315), (0.0, 0.32)], 10, hexc('#ff7a35'), at=v3(x, y, z), cols=[hexc('#7a2410'), hexc('#ff7a35'), hexc('#ffb257')])
    for k in range(3):
        a = math.tau * k / 3
        box(solid, v3(x + math.cos(a) * 0.12, y + 0.385, z + math.sin(a) * 0.12), (0.018, 0.028, 0.018), hexc('#a2705a'), ch=0.005)
    k = v3(x, y + 0.41, z)
    lathe(solid, [(0.09, 0.0), (0.125, 0.03), (0.13, 0.09), (0.1, 0.145), (0.05, 0.165), (0.045, 0.175), (0.012, 0.185), (0.016, 0.2), (0.0, 0.205)], 18, IRON, at=k)
    tube(solid, [k + v3(0.11, 0.08, 0), k + v3(0.17, 0.12, 0), k + v3(0.19, 0.165, 0)], [0.022, 0.015, 0.011], 8, [IRON] * 3, [Z0] * 3)
    tube(solid, [k + v3(-0.09, 0.14, 0), k + v3(-0.085, 0.25, 0), k + v3(0, 0.3, 0), k + v3(0.085, 0.25, 0), k + v3(0.09, 0.14, 0)], [0.008] * 5, 6, [IRON] * 5, [Z0] * 5)
    for kind, mb in (('tri-wood-whole', wood), ('solid', solid), ('glow', glow)):
        emit('teaRoom', kind, 0, mb, custom_normals=True)


def pot(emit):
    """The pot of red clay, taken up by its handle to pour. Origin at its foot; the spout to -X, the handle to +X."""
    m = MB()
    lathe(m, [(0.034, 0.0), (0.05, 0.01), (0.062, 0.028), (0.064, 0.044), (0.055, 0.063), (0.036, 0.074), (0.032, 0.076)], 28, CLAY, cap=True)
    lathe(m, [(0.035, 0.0745), (0.034, 0.079), (0.02, 0.085), (0.007, 0.087), (0.006, 0.09), (0.0105, 0.096), (0.009, 0.102), (0.0, 0.104)], 22, shade(CLAY, 1.12))
    tube(m, [v3(-0.052, 0.03, 0), v3(-0.076, 0.04, 0), v3(-0.09, 0.056, 0), v3(-0.104, 0.076, 0)], [0.015, 0.0105, 0.0085, 0.007], 10, [CLAY] * 4, [Z0] * 4)
    tube(m, [v3(0.05, 0.062, 0), v3(0.074, 0.072, 0), v3(0.094, 0.062, 0), v3(0.097, 0.042, 0), v3(0.083, 0.024, 0), v3(0.058, 0.02, 0)], [0.007, 0.0068, 0.0064, 0.006, 0.006, 0.0066], 8, [CLAY] * 6, [Z0] * 6)
    torus(m, v3(0, 0.05, 0), 0.0625, 0.0016, shade(CLAY, 0.8), 28, 4)
    emit('teaPot', 'solid', 0, m, custom_normals=True)


def cup(emit):
    """A cup without a handle. Origin at its foot."""
    mb = MB()
    lathe(mb, [(0.017, 0.0), (0.019, 0.004), (0.03, 0.022), (0.036, 0.046), (0.0335, 0.046), (0.028, 0.024), (0.0, 0.012)], 18, CELADON, cols=[CELADON_D, CELADON, CELADON, shade(CELADON, 1.1), CELADON, CELADON, CELADON])
    emit('teaCup', 'solid', 0, mb)
    # the tea in it, a disc of one metre that the game sizes to the level, and the thread of tea out of the spout (one metre down)
    mb = MB(); lathe(mb, [(1.0, 0.0), (0.0, 0.0001)], 18, hexc('#b98a3c'))
    emit('teaFill', 'solid', 0, mb)
    mb = MB(); cylinder(mb, v3(0, -1, 0), v3(0, 0, 0), 0.0022, 0.0034, 7, hexc('#d3a558'))
    emit('teaStream', 'solid', 0, mb)


# ------------------------------------------------------------------ the armillary sphere
CENTRE = 1.5                                            # height of its middle above the paving


def armillary(emit):
    stone, bronze = MB(), MB()
    for r, h0, h1 in ((0.62, -0.05, 0.13), (0.52, 0.13, 0.24)):
        lathe(stone, [(r, h0), (r + 0.02, h0 + 0.03), (r + 0.02, h1 - 0.03), (r - 0.015, h1)], 8, GRANITE if r > 0.6 else GRANITE_2, cap=True)
    lathe(stone, [(0.42, 0.24), (0.44, 0.28), (0.34, 0.34), (0.3, 0.44), (0.36, 0.52), (0.42, 0.55), (0.42, 0.6), (0.4, 0.61)], 24, GRANITE, cap=True)
    for k in range(16):                                                   # petals round the foot
        a = math.tau * k / 16
        sphere(stone, v3(math.cos(a) * 0.385, 0.3, math.sin(a) * 0.385), 0.07, GRANITE_2, 7, squash=(0.8, 0.7, 0.8))
    R = 0.62
    for k in range(4):                                                    # four dragons-in-outline carry the horizon
        a = math.tau * (k + 0.5) / 4
        d = v3(math.cos(a), 0, math.sin(a))
        pts = [d * r + UP * h for r, h in ((0.28, 0.6), (0.4, 0.68), (0.53, 0.84), (0.55, 1.04), (0.5, 1.2), (0.56, 1.38), (R + 0.02, CENTRE - 0.02))]
        tube(bronze, pts, [0.04, 0.045, 0.042, 0.036, 0.032, 0.03, 0.028], 9, [BRONZE_D, BRONZE, BRONZE, BRONZE_L, BRONZE, BRONZE, BRONZE_L], [Z0] * 7)
        for q in range(5):
            p = pts[1] + (pts[4] - pts[1]) * q / 4 + d * (0.085 + 0.03 * math.sin(q * 1.4))
            tube(bronze, [p - d * 0.03, p + d * 0.02 + UP * 0.03, p + d * 0.03 + UP * 0.07], [0.014, 0.01, 0.003], 5, [BRONZE] * 3, [Z0] * 3)
        torus(bronze, pts[5] + d * 0.05, 0.05, 0.012, BRONZE_L, 12, 5, M=rot_y(-a) @ rot_x(math.pi / 2))
    cylinder(bronze, v3(0, 0.6, 0), v3(0, CENTRE - R - 0.02, 0), 0.07, 0.05, 12, BRONZE)
    lathe(bronze, [(0.07, 0.6), (0.1, 0.63), (0.06, 0.7), (0.08, 0.76), (0.05, 0.8)], 14, BRONZE_L)

    def band(mb, r, w, t, M, col, seg=64, ticks=0):
        """A flat ring round its own Y axis: `w` high, `t` thick."""
        prof = [(r, -w / 2), (r + t, -w / 2), (r + t, w / 2), (r, w / 2), (r, -w / 2)]
        for (r0, y0), (r1, y1) in zip(prof, prof[1:]):
            lathe(mb, [(r0, y0), (r1, y1)], seg, col, at=(0, CENTRE, 0), M=M)
        for k in range(ticks):
            a = math.tau * k / ticks
            c = M @ v3(math.cos(a) * (r + t + 0.002), 0, math.sin(a) * (r + t + 0.002)) + UP * CENTRE
            box(mb, c, (0.003, w * (0.42 if k % 3 == 0 else 0.25), 0.003), BRONZE_D, M=M @ rot_y(-a), ch=0)
    I = np.eye(3)
    band(bronze, R, 0.045, 0.05, I, BRONZE, ticks=48)                     # the horizon
    band(bronze, R - 0.035, 0.05, 0.03, rot_x(math.pi / 2), BRONZE_L, ticks=36)      # the meridian, standing in the X-Y plane
    emit('armillary', 'tri-stone', 0, stone, custom_normals=True)
    emit('armillary', 'solid', 0, bronze, custom_normals=True)
    # what turns: modelled about its own axis (Y) with its middle at the origin; the game tilts it to the pole
    a, b = MB(), MB()
    global_c = UP * CENTRE

    def loose(target, build):
        t = MB(); build(t); target.merge(t, t=-global_c)
    loose(a, lambda m: band(m, 0.535, 0.03, 0.02, I, BRONZE_L, ticks=24))                                   # equator
    loose(a, lambda m: band(m, 0.535, 0.03, 0.02, rot_x(math.pi / 2), BRONZE))                              # colures
    loose(a, lambda m: band(m, 0.535, 0.03, 0.02, rot_z(math.pi / 2), BRONZE))
    loose(a, lambda m: band(m, 0.52, 0.035, 0.022, rot_x(math.radians(23.5)), hexc('#a5823f'), ticks=24))        # the path of the sun
    for s in (-1, 1):
        cylinder(a, v3(0, s * 0.5, 0), v3(0, s * 0.6, 0), 0.022, 0.016, 9, BRONZE_L)
    loose(b, lambda m: band(m, 0.42, 0.028, 0.018, rot_x(math.pi / 2), BRONZE_L, ticks=24))                 # the inner ring with its sighting tube
    for s in (-1, 1):
        cylinder(b, v3(0, s * 0.42, 0), v3(0, s * 0.52, 0), 0.014, 0.014, 8, BRONZE)
        tube(b, [v3(0, s * 0.02, 0), v3(0, s * 0.36, 0), v3(0, s * 0.4, 0)], [0.02, 0.02, 0.028], 10, [BRONZE, BRONZE, BRONZE_L], [Z0] * 3)
    sphere(b, v3(0, 0, 0), 0.055, hexc('#3f7f8c'), 14)
    emit('armilOuter', 'solid', 0, a, custom_normals=True)
    emit('armilInner', 'solid', 0, b, custom_normals=True)
    s = MB(); sphere(s, v3(0, 0, 0), 0.03, hexc('#ffc14d'), 10)
    emit('armilSun', 'glow', 0, s)


def build_teahouse(emit):
    global FINE
    for lod in (0, 2):
        FINE = lod == 0
        house(emit, lod)
    FINE = True
    furniture(emit)
    pot(emit)
    cup(emit)
    armillary(emit)
