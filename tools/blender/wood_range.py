"""The archery range in the western forest, built the way the watchtower and the climbers' shelter are: the pavilion one
shoots from, straw butts on oak easels under small roofs, the target on its rail, the arbour with the gourds and the
long roofed wall of straw at the far end.

The game relies on (src/world/Range.ts, src/world/Landmarks.ts, src/game/play/Archery.ts):
  archeryShed  +Z looks down the range; floor F over the ground, paving PAVE; bows on the rack at x -0.75 + 0.5 k, z -0.79
  strawButt    the face looks to +Z, its middle at (0, 1.2, 0.08), radius 0.6
  slideRail    a rail along X at y = 1.95, 6.8 m clear; slideTarget hangs from its origin on the rail
  gourdFrame   the bar the gourds hang from at y = 2.12
  strawBank    14.4 m along X, the straw at z = 0.42, its roof from (y 2.2, z 0.95) up to (y 3.0, z 0)
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, fnoise, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD
from scenery_tower import beam
from skit import DARK, IRON, PAINT_WHITE, ROPE, WARM, lathe, rope, sheet, torus
from wood_kit import OLD, bolt, coil_round, fern, shingles, vine
from wood_treehouse import lantern

F, PAVE = 0.16, 0.03
OAK, OAK2 = shade(DARK, 1.45), shade(DARK, 1.7)
RED, GOLD, LEATHER = hexc('#b5302a'), hexc('#e9b52c'), hexc('#7a4526')
#: the painted rings, from the middle: outer radius and colour
RINGS = [(0.1, '#efbe32'), (0.2, '#cf3a2c'), (0.3, '#2f7fbd'), (0.4, '#2b2d33'), (0.5, '#f1ecdf')]


def out(emit, name, wood=None, solid=None, stone=None, straw=None, glow=None, green=None):
    for kind, mb, kw in (('tri-wood', wood, HARD), ('solid', solid, HARD), ('tri-stone', stone, HARD), ('tri-thatch', straw, HARD), ('glow', glow, {}), ('solid-deco', green, {})):
        if mb is not None:
            emit(name, kind, 0, mb, **kw)


def grey(rng, a=0.72, b=0.9):
    g = rng.uniform(a, b)
    return (g, g, g * 0.97)


def straw_tone(rng, a=0.8, b=1.04):
    return shade(mix((1.0, 1.0, 1.0), (0.95, 0.9, 0.74), rng.random()), min(1.0, rng.uniform(a, b) * 1.12))


# ------------------------------------------------------------------ straw
def boss(straw, solid, c, R, depth, seed):
    """A target of straw rope: the coil in front, the lapped rounds of its edge, stitched through with cord."""
    rng = random.Random(seed)
    w = 0.05
    for k in range(int(R / w)):
        r = R - w * (k + 0.5)
        n = max(12, int(44 * r / R))
        torus(straw, c - v3(0, 0, 0.02), r, w * 0.58, None, n, 6, M=rot_x(math.pi / 2), cols=[straw_tone(rng) for _ in range(n + 1)])
    rounds = max(2, round(depth / 0.055))
    for k in range(rounds):
        torus(straw, c - v3(0, 0, 0.03 + (depth - 0.03) * k / rounds), R - 0.01, 0.034, None, 44, 7, M=rot_x(math.pi / 2), cols=[straw_tone(rng, 0.72, 1.0) for _ in range(45)])
    lathe(straw, [(R - 0.01, 0), (0.0, 0.004)], 28, (0.6, 0.55, 0.45), at=tuple(c - v3(0, 0, depth)), M=rot_x(-math.pi / 2))
    n = 18
    for k in range(n):                                               # cord sewn over the edge
        a = (k + 0.5) / n * math.tau
        d, s = v3(math.cos(a), math.sin(a), 0), v3(-math.sin(a), math.cos(a), 0) * 0.03
        tube(solid, [c + d * (R - 0.075) + v3(0, 0, 0.012), c + d * (R + 0.018) + s * 0.4 + v3(0, 0, 0.004), c + d * (R + 0.027) + s - v3(0, 0, depth * 0.5), c + d * (R + 0.01) + s * 1.6 - v3(0, 0, depth)], [0.0055] * 4, 5, [hexc('#8a5f30')] * 4, [(0, 0)] * 4, cap=False)


def face(mb, c, scale, seed):
    """The painted canvas on a boss: five rings with fine lines between them, frayed at its edge, pinned with four pegs."""
    n = 64
    edge = lambda k: 1 + 0.008 * math.sin(k * 2.3 + seed) + 0.006 * math.sin(k * 5.1)
    r0 = 0.0
    bands = []
    for r1, col in RINGS:
        bands += [(r0, r1 - 0.004, hexc(col)), (r1 - 0.004, r1, hexc('#f4efe2') if r1 in (0.4,) else hexc('#25262b'))] if r1 < 0.5 else [(r0, r1 - 0.012, hexc(col)), (r1 - 0.012, r1 + 0.012, hexc('#d9cfb6'))]
        r0 = r1
    for a, b, col in bands:
        rows = []
        for r in ((a, b) if b - a < 0.03 else (a, (a + b) / 2, b)):
            row = []
            for k in range(n):
                t = k / n * math.tau
                e = edge(k) if r > 0.5 else 1.0
                p = c + v3(math.cos(t) * r * scale * e, math.sin(t) * r * scale * e, 0.012 - 0.006 * (r / 0.5) ** 2 + 0.0025 * math.sin(r * 60))
                wear = max(0.0, fnoise(p + v3(seed, 0, 0), 9.0, 3))
                row.append(mb.add(p, v3(0, 0, 1), shade(mix(col, hexc('#cdbb92'), min(0.4, 0.05 + wear * 0.55)), 1.0 - 0.06 * (r / 0.5)), (-1, 0)))
            rows.append(row)
        for p, q in zip(rows, rows[1:]):
            for k in range(n):
                m = (k + 1) % n
                mb.quad(p[k], q[k], q[m], p[m])
    for k in range(4):
        t = math.pi / 4 + k * math.pi / 2
        p = c + v3(math.cos(t), math.sin(t), 0) * 0.485 * scale + v3(0, 0, 0.006)
        cylinder(mb, p, p + v3(0, 0, 0.012), 0.011, 0.009, 8, hexc('#8d5a2c'))


def cap_roof(wood, rng, u, run, y0, y1, rows=2, z=0.0, moss=0.3, rafters=5):
    """A small roof of split shakes along X: ridge at y1, eaves at y0, `run` to either side."""
    for sg in (1, -1):
        S = lambda a, t, sg=sg: v3(a, y1 - (y1 - y0) * (t * 1.18 - 0.18 * t * t), z + sg * run * t)
        shingles(wood, rng, S, -u, u, rows, moss=moss, wide=(0.11, 0.21))
        for f in (False, True):
            sheet(wood, lambda a, b: S(-u + 2 * u * a, b) + UP * (0.013 if f else -0.008), 2, 3, shade(WARM, 0.62 if f else 0.8), flip=f if sg < 0 else not f)
        for x in np.linspace(-u + 0.06, u - 0.06, rafters):
            beam(wood, S(x, 0.02) - UP * 0.035, S(x, 1.0) - UP * 0.035, 0.017, 0.025, OAK, ch=0)
        for x in (-u - 0.01, u + 0.01):
            beam(wood, S(x, 0.0) - UP * 0.01, S(x, 1.02) - UP * 0.01, 0.012, 0.045, OAK2, ch=0.004)
    n = max(2, round(2 * u / 0.5))
    for i in range(n):
        a, b = -u - 0.03 + (2 * u + 0.06) * i / n, -u - 0.03 + (2 * u + 0.06) * (i + 1) / n + 0.02
        for sg in (-1, 1):
            box(wood, v3((a + b) / 2, y1 + 0.028, z + sg * 0.045), ((b - a) / 2, 0.009, 0.058), shade(OLD, 0.92 + 0.12 * (i % 2)), M=rot_x(sg * 0.55), ch=0.003)


def footing(stone, rng, x, z, top=0.1, r=0.13, deep=0.5):
    box(stone, v3(x, top - deep / 2, z), (r, deep / 2, r), grey(rng, 0.78, 0.92), ch=0.022)


# ------------------------------------------------------------------ the targets
def butt(emit):
    rng = random.Random(4)
    wood, solid, stone, straw = MB(), MB(), MB(), MB()
    c = v3(0, 1.2, 0.08)
    boss(straw, solid, c, 0.6, 0.17, 1)
    face(solid, c, 1.0, 1.0)
    X = 0.74
    for s in (-1, 1):
        footing(stone, rng, s * X, -0.05)
        beam(wood, v3(s * X, 0.08, -0.05), v3(s * X, 2.12, -0.05), 0.042, 0.042, OAK, ch=0.01)
        beam(wood, v3(s * X, 1.5, -0.08), v3(s * X, -0.1, -0.78), 0.03, 0.036, OAK, ch=0.008)
        beam(wood, v3(s * X, 0.42, -0.07), v3(s * X, 0.42, -0.52), 0.022, 0.03, OAK2, ch=0.006)
        beam(wood, v3(s * X, 1.84, -0.05), v3(s * (X - 0.24), 2.08, -0.05), 0.022, 0.026, OAK2, ch=0.005)
        for y in (0.54, 2.02):
            bolt(solid, v3(s * X, y, -0.006), v3(0, 0, 1), 0.02)
        bolt(solid, v3(s * (X + 0.034), 1.42, -0.11), v3(s, 0, 0), 0.022)
        # the boss hangs in cords from the bar and is lashed to the posts
        for x in (0.2, 0.27):
            rope(solid, v3(s * x, 2.06, -0.03), c + v3(s * (x + 0.02), 0.54, -0.1), 0, 0.0085, 3, 6)
        coil_round(solid, v3(s * 0.235, 2.055, -0.05), 0.044, 4, 0.0085, M=rot_z(math.pi / 2))
        rope(solid, v3(s * X, 1.2, -0.05), c + v3(s * 0.585, 0, -0.09), 0.004, 0.0085, 3, 6)
        coil_round(solid, v3(s * X, 1.2, -0.05), 0.052, 5, 0.0085)
    beam(wood, v3(-X - 0.1, 2.055, -0.05), v3(X + 0.1, 2.055, -0.05), 0.034, 0.04, OAK, ch=0.009)
    beam(wood, v3(-X - 0.07, 0.54, -0.05), v3(X + 0.07, 0.54, -0.05), 0.036, 0.042, OAK, ch=0.009)
    for s in (-1, 1):
        beam(wood, v3(s * 0.33, 0.58, -0.05), v3(s * 0.33, 0.68, -0.02), 0.05, 0.07, OAK2, ch=0.008)
    for s in (-1, 1):
        beam(wood, v3(s * X, 2.13, -0.4), v3(s * X, 2.13, 0.3), 0.03, 0.032, OAK, ch=0.007)
    cap_roof(wood, rng, 0.98, 0.48, 2.12, 2.42, 3, -0.05)
    out(emit, 'strawButt', wood, solid, stone, straw)


def slider(emit):
    rng = random.Random(12)
    wood, solid, stone = MB(), MB(), MB()
    H, X = 1.95, 3.6
    for s in (-1, 1):
        footing(stone, rng, s * X, 0, 0.12, 0.17)
        beam(wood, v3(s * X, 0.1, 0), v3(s * X, 2.36, 0), 0.062, 0.062, OAK, ch=0.014)
        for z in (-1, 1):
            beam(wood, v3(s * X, 1.0, z * 0.05), v3(s * X, -0.1, z * 0.7), 0.034, 0.04, OAK, ch=0.009)
            footing(stone, rng, s * X, z * 0.68, 0.04, 0.1, 0.4)
            beam(wood, v3(s * X, 2.02, z * 0.05), v3(s * X, 2.3, z * 0.25), 0.024, 0.026, OAK2, ch=0.005)
        beam(wood, v3(s * (X - 0.05), 2.0, 0), v3(s * (X - 0.5), 2.32, 0), 0.03, 0.036, OAK2, ch=0.008)
        beam(wood, v3(s * X, 2.33, -0.3), v3(s * X, 2.33, 0.3), 0.034, 0.034, OAK, ch=0.007)
        bolt(solid, v3(s * (X + 0.062), 0.94, 0), v3(s, 0, 0), 0.028)
        # the rail sits in an iron shoe
        box(solid, v3(s * (X - 0.075), H, 0), (0.022, 0.085, 0.07), IRON, ch=0.006)
        # a pulley under it
        cylinder(solid, v3(s * 3.42, H - 0.16, -0.045), v3(s * 3.42, H - 0.16, 0.045), 0.014, 0.014, 8, IRON)
        lathe(solid, [(0.02, -0.02), (0.08, -0.02), (0.085, -0.012), (0.07, -0.004), (0.07, 0.004), (0.085, 0.012), (0.08, 0.02), (0.02, 0.02)], 22, hexc('#8a5a32'), at=(s * 3.42, H - 0.16, 0), M=rot_x(math.pi / 2))
        for z in (-0.035, 0.035):
            box(solid, v3(s * 3.485, H - 0.16, z), (0.085, 0.014, 0.004), IRON, ch=0)
    cylinder(solid, v3(-X + 0.06, H, 0), v3(X - 0.06, H, 0), 0.036, 0.036, 12, shade(IRON, 1.5))
    beam(wood, v3(-X - 0.2, 2.35, 0), v3(X + 0.2, 2.35, 0), 0.045, 0.055, OAK, ch=0.011)
    for dy in (-0.075, 0.075):
        rope(solid, v3(-3.42, H - 0.16 + dy, 0), v3(3.42, H - 0.16 + dy, 0), 0.016, 0.007, 10, 5)
    # the winch that draws it, on the post at the end
    w = v3(X, 0.74, 0.16)
    for x in (-0.13, 0.13):
        box(wood, v3(X + x, 0.74, 0.12), (0.016, 0.07, 0.12), OAK2, ch=0.005)
    cylinder(wood, w - v3(0.115, 0, 0), w + v3(0.115, 0, 0), 0.05, 0.05, 14, shade(WARM, 1.05))
    for k in range(9):
        torus(solid, w + v3(-0.075 + 0.0165 * k, 0, 0), 0.055, 0.0075, shade(ROPE, 0.9 + 0.1 * (k % 2)), 14, 5, M=rot_z(math.pi / 2))
    tube(solid, [w + v3(0.13, 0, 0), w + v3(0.18, 0, 0), w + v3(0.19, 0.03, 0.02), w + v3(0.19, 0.16, 0.06), w + v3(0.2, 0.18, 0.066), w + v3(0.24, 0.18, 0.066)], [0.011] * 6, 8, [IRON] * 6, [(0, 0)] * 6)
    cylinder(wood, w + v3(0.23, 0.18, 0.066), w + v3(0.33, 0.18, 0.066), 0.017, 0.014, 10, shade(WARM, 1.1))
    rope(solid, w + v3(0.02, 0.05, 0.02), v3(3.42, H - 0.24, 0.0), 0, 0.007, 4, 5)
    cap_roof(wood, rng, X + 0.38, 0.36, 2.38, 2.62, 2, rafters=12)
    out(emit, 'slideRail', wood, solid, stone)
    solid, straw = MB(), MB()
    c = v3(0, -0.62, 0.04)
    for s in (-1, 1):
        lathe(solid, [(0.02, -0.016), (0.058, -0.016), (0.062, -0.01), (0.046, 0.0), (0.062, 0.01), (0.058, 0.016), (0.02, 0.016)], 18, shade(IRON, 1.2), at=(s * 0.2, 0.078, 0), M=rot_x(math.pi / 2))
        for z in (-0.026, 0.026):
            box(solid, v3(s * 0.2, -0.05, z), (0.014, 0.15, 0.004), IRON, ch=0)
        cylinder(solid, v3(s * 0.2, 0.078, -0.034), v3(s * 0.2, 0.078, 0.034), 0.01, 0.01, 8, IRON)
        cylinder(solid, v3(s * 0.2, -0.185, -0.034), v3(s * 0.2, -0.185, 0.034), 0.01, 0.01, 8, IRON)
        rope(solid, v3(s * 0.2, -0.185, 0), c + v3(s * 0.21, 0.35, -0.05), 0, 0.009, 2, 6)
    boss(straw, solid, c, 0.42, 0.12, 2)
    face(solid, c, 0.7, 2.0)
    out(emit, 'slideTarget', None, solid, None, straw)


def arbour(emit):
    rng = random.Random(23)
    wood, solid, stone, green = MB(), MB(), MB(), MB()
    X, Zz, T = 1.72, 0.5, 2.3
    for s in (-1, 1):
        for z in (-Zz, Zz):
            footing(stone, rng, s * X, z, 0.1, 0.12)
            beam(wood, v3(s * X, 0.08, z), v3(s * X, T, z), 0.044, 0.044, OAK, ch=0.011)
            tube(wood, [v3(s * (X - 0.03), T - 0.42, z), v3(s * (X - 0.12), T - 0.18, z), v3(s * (X - 0.36), T + 0.02, z)], [0.024, 0.03, 0.024], 8, [OAK2] * 3, [(0, 0)] * 3)
        for y in (0.45, T - 0.12):
            beam(wood, v3(s * X, y, -Zz), v3(s * X, y, Zz), 0.024, 0.034, OAK2, ch=0.007)
        for k in range(3):                                           # lattice at the ends
            z = -Zz + Zz * (k + 1) / 2
            beam(wood, v3(s * X, 0.45, z), v3(s * X, T - 0.12, z), 0.011, 0.014, OAK2, ch=0)
        for y in (0.85, 1.25, 1.65):
            beam(wood, v3(s * X, y, -Zz), v3(s * X, y, Zz), 0.011, 0.014, OAK2, ch=0)
        coil_round(solid, v3(s * 1.6, 2.12, 0), 0.036, 5, 0.008, M=rot_z(math.pi / 2))
    for z in (-Zz, Zz):
        beam(wood, v3(-X - 0.28, T + 0.045, z), v3(X + 0.28, T + 0.045, z), 0.034, 0.05, OAK, ch=0.01)
        for s in (-1, 1):
            bolt(solid, v3(s * X, T + 0.045, z + math.copysign(0.036, z)), v3(0, 0, z), 0.02)
    for x in np.linspace(-X - 0.1, X + 0.1, 11):
        beam(wood, v3(x, T + 0.125, -Zz - 0.22), v3(x, T + 0.125, Zz + 0.22), 0.018, 0.032, OAK2, ch=0.005)
    cylinder(wood, v3(-X - 0.02, 2.12, 0), v3(X + 0.02, 2.12, 0), 0.032, 0.032, 12, shade(WARM, 1.05))
    # the vine: up two posts, over the top, a few ends hanging down
    top = T + 0.18
    bloom = [hexc('#f6f0dc'), hexc('#f3e6b0')]
    for s, z0 in ((-1, Zz), (1, -Zz)):
        x = s * X
        vine(green, rng, [v3(x + s * 0.12, 0.0, z0 * 1.15), v3(x + s * 0.06, 0.6, z0 * 1.1), v3(x - s * 0.06, 1.2, z0 * 0.92), v3(x + s * 0.06, 1.8, z0 * 1.1), v3(x - s * 0.02, top, z0)], 0.017, 64, 0.15, None, 1.1, True)
        for k in range(5):
            z1 = -z0 * (0.2 + 0.24 * k) + z0 * 0.5
            vine(green, rng, [v3(x, top, z0), v3(x - s * 0.7, top + 0.05, (z0 + z1) / 2), v3(x - s * 1.5, top + 0.02, z1), v3(x - s * 2.5, top + 0.04, z1 * 0.8 + 0.1 * rng.uniform(-1, 1)), v3(x - s * 3.4, top, z1 * rng.uniform(0.4, 1.1))], 0.011, 50, 0.18, bloom, 1.2, True)
    for x, z in ((-1.5, 0.72), (-0.75, 0.74), (0.35, 0.72), (1.35, 0.74), (-1.1, -0.72), (0.0, -0.73), (0.9, -0.72)):
        L = rng.uniform(0.28, 0.5)
        vine(green, rng, [v3(x, top, z * 0.8), v3(x + 0.03, top - 0.05, z), v3(x - 0.02, top - L, z + 0.02)], 0.007, 12, 0.13, bloom, 1.3, True)
    for x, z, s in ((-1.22, 0.66, 0.6), (0.62, 0.68, 0.72), (1.1, -0.64, 0.6), (-0.4, -0.66, 0.66)):      # young green ones
        prof = [(0.0, -0.39), (0.06, -0.385), (0.1, -0.35), (0.12, -0.3), (0.11, -0.24), (0.075, -0.19), (0.05, -0.165), (0.058, -0.13), (0.066, -0.1), (0.055, -0.06), (0.03, -0.03), (0.012, -0.01), (0.008, 0.08)]
        lathe(green, [(r * s, y * s) for r, y in prof], 16, hexc('#93b25a'), at=(x, T + 0.09, z), cols=[shade(mix(hexc('#a9c46c'), hexc('#7d9f48'), i / 12), 1.0) for i in range(13)])
    out(emit, 'gourdFrame', wood, solid, stone, None, None, green)


# ------------------------------------------------------------------ the wall of straw
def bank(emit):
    rng = random.Random(7)
    wood, solid, stone, straw, green = MB(), MB(), MB(), MB(), MB()
    HX, bays = 7.2, 6
    step = 2 * HX / bays
    # footing: two courses of hewn stone, deep enough for the ground that falls away behind
    for row in range(5):
        y = 0.2 - 0.3 * row
        for zf, s in ((0.5, 1), (-0.5, -1)):
            x = -HX - 0.16
            while x < HX + 0.15:
                w = min(rng.uniform(0.45, 0.85), HX + 0.16 - x)
                w = HX + 0.16 - x if HX + 0.16 - x - w < 0.3 else w
                box(stone, v3(x + w / 2, y - 0.15, zf - s * 0.16 + s * 0.02 * row), (w / 2 - 0.005, 0.145, 0.16), grey(rng, 0.68, 0.86), ch=0.02 if row < 2 or (s < 0 and row < 4) else 0)
                x += w
        for s in (-1, 1):
            box(stone, v3(s * (HX + 0.01 + 0.02 * row), y - 0.15, 0), (0.15, 0.145, 0.33), grey(rng, 0.68, 0.86), ch=0.02)
    box(stone, v3(0, 0.17, 0), (HX, 0.02, 0.34), (0.6, 0.6, 0.58), ch=0)
    posts = [-HX + step * k for k in range(bays + 1)]
    for x in posts:
        for z, y in ((0.36, 2.34), (-0.36, 2.34)):
            beam(wood, v3(x, 0.2, z), v3(x, y, z), 0.052, 0.052, OAK, ch=0.012)
        beam(wood, v3(x, 2.32, -0.95), v3(x, 2.32, 0.95), 0.042, 0.048, OAK, ch=0.01)
        beam(wood, v3(x, 2.36, 0), v3(x, 2.92, 0), 0.04, 0.04, OAK, ch=0.009)
        for s in (-1, 1):
            tube(wood, [v3(x, 1.86, s * 0.4), v3(x, 2.1, s * 0.5), v3(x, 2.27, s * 0.78)], [0.026, 0.032, 0.026], 8, [OAK2] * 3, [(0, 0)] * 3)
    for z, y in ((0.36, 2.4), (-0.36, 2.4)):
        beam(wood, v3(-HX - 0.3, y, z), v3(HX + 0.3, y, z), 0.04, 0.05, OAK, ch=0.009)
    # rolls of straw laid between the posts, bound with cord, their loose ends sticking out
    rows, r = 6, 0.172
    for b in range(bays):
        a, e = posts[b] + 0.055, posts[b + 1] - 0.055
        for k in range(rows):
            y = 0.2 + r * 0.95 + k * r * 1.94
            sag = rng.uniform(-0.01, 0.01)
            n = 13
            cords = [a + (e - a) * t for t in (0.13, 0.38, 0.62, 0.87)]
            pts, rad, cols = [], [], []
            for i in range(n):
                x = a + (e - a) * i / (n - 1)
                near = min(abs(x - q) for q in cords)
                pts.append(v3(x, y + sag + 0.006 * math.sin(i * 1.7 + k), 0.235 + 0.008 * math.sin(i * 2.1 + b + k)))
                rad.append(r * (0.93 if near < 0.09 else 1.03) * rng.uniform(0.985, 1.02))
                cols.append(straw_tone(rng, 0.84, 1.06))
            tube(straw, pts, rad, 12, cols, [(0, 0)] * n)
            tube(straw, [p * v3(1, 1, -1) for p in pts], rad, 8, cols, [(0, 0)] * n)
            for q in cords:
                arc = [v3(q + 0.012 * (t % 2), y + sag + math.sin(t / 8 * math.pi - math.pi / 2) * r * 0.965, 0.235 + math.cos(t / 8 * math.pi - math.pi / 2) * r * 0.965) for t in range(9)]
                tube(solid, arc, [0.0105] * 9, 5, [shade(hexc('#8a5f30'), rng.uniform(0.85, 1.1))] * 9, [(0, 0)] * 9, cap=False)
            for _ in range(12):
                x, t = rng.uniform(a, e), rng.uniform(-0.9, 0.9)
                p = v3(x, y + math.sin(t) * r, 0.235 + math.cos(t) * r)
                d = norm(v3(rng.choice((-1, 1)) * rng.uniform(0.7, 1.2), math.sin(t) * 0.5 - 0.2, math.cos(t) * 0.5))
                cylinder(straw, p - d * 0.03, p + d * rng.uniform(0.05, 0.11), 0.0045, 0.0025, 3, straw_tone(rng, 0.95, 1.15), cap=False)
    # the roof, a little lifted towards both ends
    y0, y1 = 2.24, 2.98
    lift = lambda x: 0.12 * max(0.0, abs(x) / (HX + 0.5) - 0.45) ** 2 / 0.3
    U = HX + 0.5
    for sg in (1, -1):
        S = lambda a, t, sg=sg: v3(a, y1 + lift(a) * (0.6 + 0.6 * t) - (y1 - y0) * (t * 1.24 - 0.24 * t * t), sg * 1.12 * t)
        shingles(wood, rng, S, -U, U, 5, moss=0.4, wide=(0.15, 0.32))
        for f in (False, True):
            sheet(wood, lambda a, b: S(-U + 2 * U * a, b) + UP * (0.013 if f else -0.012), 14, 3, shade(WARM, 0.62 if f else 0.8), flip=f if sg < 0 else not f)
        for x in np.linspace(-U + 0.1, U - 0.1, 31):
            beam(wood, S(x, 0.03) - UP * 0.045, S(x, 1.0) - UP * 0.045, 0.021, 0.03, OAK, ch=0)
        for i in range(14):
            a, b = -U + 2 * U * i / 14, -U + 2 * U * (i + 1) / 14
            beam(wood, S(a, 1.0) - UP * 0.035, S(b + 0.01, 1.0) - UP * 0.035, 0.014, 0.04, OAK2, ch=0)
        for x in (-U - 0.014, U + 0.014):
            for i in range(3):
                beam(wood, S(x, i / 3) - UP * 0.015, S(x, (i + 1) / 3 + 0.02) - UP * 0.015, 0.015, 0.065, OAK2, ch=0.004)
    beam(wood, v3(-HX - 0.1, 2.9, 0), v3(HX + 0.1, 2.9, 0), 0.04, 0.05, OAK, ch=0)
    n = 24
    for i in range(n):
        a, b = -U - 0.03 + (2 * U + 0.06) * i / n, -U - 0.03 + (2 * U + 0.06) * (i + 1) / n + 0.02
        m = (a + b) / 2
        for sg in (-1, 1):
            box(wood, v3(m, y1 + lift(m) * 0.6 + 0.036, sg * 0.06), ((b - a) / 2, 0.011, 0.078), shade(OLD, 0.92 + 0.12 * (i % 2)), M=rot_x(sg * 0.6) @ rot_z(math.copysign(0.02, m) * (abs(m) > 4)), ch=0.003)
    for x, z, s in ((-7.0, 0.72, 0.5), (-3.1, 0.7, 0.36), (3.4, 0.7, 0.4), (7.1, 0.74, 0.52)):
        fern(green, rng, v3(x, 0.0, z), s, 8)
    out(emit, 'strawBank', wood, solid, stone, straw, None, green)


# ------------------------------------------------------------------ the pavilion
def arrow_in(solid, p, d, col):
    """The feathered end of an arrow that stands in a tub or a quiver; p: where it comes out, d: up along it."""
    d = norm(d)
    cylinder(solid, p, p + d * 0.27, 0.005, 0.005, 6, hexc('#c08a4c'), cap=False)
    cylinder(solid, p + d * 0.262, p + d * 0.282, 0.0062, 0.0062, 6, RED)
    s0 = norm(np.cross(d, v3(0.3, 0.1, 1)))
    s1 = np.cross(d, s0)
    for k in range(3):
        a = k * math.tau / 3
        o = s0 * math.cos(a) + s1 * math.sin(a)
        nn = np.cross(d, o)
        prof = [(0.12, 0.005), (0.17, 0.022), (0.23, 0.028), (0.25, 0.02), (0.256, 0.005)]
        for s in (-1, 1):
            lo = [solid.add(p + d * z + o * 0.004, nn * s, shade(col, 0.8), (-1, 0)) for z, _ in prof]
            hi = [solid.add(p + d * z + o * r, nn * s, col if k else hexc('#f4efe2'), (-1, 0)) for z, r in prof]
            for i in range(len(prof) - 1):
                f = (lo[i], lo[i + 1], hi[i + 1], hi[i])
                solid.quad(*(f if s < 0 else f[::-1]))


def quiver(solid, rng, p, col):
    """A leather quiver on its strap, hung from a peg at p."""
    a, b = p + v3(0.07, -0.16, 0.05), p + v3(-0.05, -0.68, 0.045)
    d = norm(b - a)
    tube(solid, [a, a + d * 0.02, a + d * 0.05, a + d * 0.07, a + d * 0.3, b - d * 0.05, b - d * 0.02, b], [0.066, 0.068, 0.068, 0.062, 0.058, 0.054, 0.057, 0.045], 16,
         [shade(col, 0.7), shade(col, 0.7), shade(col, 0.7), col, shade(col, 1.08), col, shade(col, 0.7), shade(col, 0.6)], [(0, 0)] * 8, squash=[(1.0, 0.8)] * 8)
    for t, s in ((0.1, 0.0605), (0.4, 0.0585)):
        q = a + d * t
        tube(solid, [q, q + d * 0.012], [s, s], 16, [GOLD] * 2, [(0, 0)] * 2, squash=[(1.0, 0.8)] * 2)
    for k in range(5):
        o = v3(rng.uniform(-0.035, 0.035), 0, rng.uniform(-0.025, 0.025))
        arrow_in(solid, a + o - d * 0.01, -d + v3(rng.uniform(-0.05, 0.05), 0, rng.uniform(-0.03, 0.05)), rng.choice((RED, GOLD, hexc('#3f7fae'))))
    tube(solid, [a + d * 0.06 - v3(0, 0, 0.03), p + v3(0.045, -0.05, 0.02), p + v3(0, 0.014, 0.025), p + v3(-0.05, -0.08, 0.02), p + v3(-0.09, -0.4, 0.02), b - d * 0.08 - v3(0.03, 0, 0.02)], [0.012] * 6, 6, [shade(col, 0.75)] * 6, [(0, 0)] * 6, squash=[(1.0, 0.3)] * 6)


def slate(wood, solid, c):
    """The score board: a framed slate with chalk strokes counted in fives, as 正."""
    box(solid, c, (0.27, 0.19, 0.008), hexc('#2c3230'), ch=0)
    for s in (-1, 1):
        box(wood, c + v3(s * 0.285, 0, 0.004), (0.02, 0.222, 0.015), OAK2, ch=0.004)
        box(wood, c + v3(0, s * 0.205, 0.004), (0.27, 0.02, 0.015), OAK2, ch=0.004)
    chalk = hexc('#e9e6dc')
    strokes = [((-0.5, 0.5), (0.5, 0.5)), ((0.02, 0.5), (0.02, -0.5)), ((0.02, 0.03), (0.42, 0.03)), ((-0.32, 0.1), (-0.32, -0.5)), ((-0.6, -0.5), (0.6, -0.5))]
    rng = random.Random(3)
    for row, count in enumerate((13, 9, 5)):
        y = c[1] + 0.115 - 0.115 * row
        cylinder(solid, v3(c[0] - 0.225, y, c[2] + 0.008), v3(c[0] - 0.225, y, c[2] + 0.0105), 0.017, 0.017, 10, (RED, GOLD, hexc('#4a93bd'))[row])
        for k in range(count):
            (x0, y0), (x1, y1) = strokes[k % 5]
            o = v3(c[0] - 0.13 + 0.105 * (k // 5), y, c[2] + 0.0095)
            a, b = o + v3(x0, y0, 0) * 0.07 + v3(1, 1, 0) * rng.uniform(-0.002, 0.002), o + v3(x1, y1, 0) * 0.07
            beam(solid, a, b, 0.0042, 0.001, chalk, ch=0) if abs(a[0] - b[0]) < 0.01 else box(solid, (a + b) / 2, (abs(b[0] - a[0]) / 2, 0.0042, 0.001), chalk, ch=0)
    box(wood, c + v3(0, -0.235, 0.03), (0.2, 0.008, 0.03), OAK2, ch=0.002)
    for x, col in ((-0.08, chalk), (0.02, RED)):
        cylinder(solid, c + v3(x, -0.22, 0.03), c + v3(x + 0.055, -0.22, 0.036), 0.007, 0.007, 7, col)


def pavilion(emit):
    rng = random.Random(16)
    wood, solid, stone, glow, green, straw = MB(), MB(), MB(), MB(), MB(), MB()
    X, ZB, ZF = 2.5, -1.3, 1.3
    # ---- kerb of hewn stone, floor
    for ax in ('x', 'z'):
        for s in (-1, 1):
            half = X + 0.16 if ax == 'x' else 1.3
            t = -half
            while t < half - 0.05:
                w = min(rng.uniform(0.5, 0.9), half - t)
                w = half - t if half - t - w < 0.35 else w
                p, h = (v3(t + w / 2, -0.12, s * 1.38), (w / 2 - 0.004, 0.24, 0.08)) if ax == 'x' else (v3(s * (X + 0.08), -0.12, t + w / 2), (0.08, 0.24, w / 2 - 0.004))
                box(stone, p, h, grey(rng), ch=0.018)
                t += w
    n = 15
    for k in range(n):
        z = ZB + (k + 0.5) * (ZF - ZB) / n
        cut = rng.uniform(-0.9, 0.9)
        for a, b in ((-X, cut), (cut, X)):
            box(wood, v3((a + b) / 2, F - 0.03 + rng.uniform(-0.002, 0.001), z), ((b - a) / 2 - 0.003, 0.03, 1.3 / n - 0.004), shade(WARM, rng.uniform(0.86, 1.06)), ch=0.006)
            for x in (a + 0.06, b - 0.06):
                for s in (-0.04, 0.04):
                    box(solid, v3(x, F + 0.0005, z + s), (0.006, 0.002, 0.006), (0.09, 0.08, 0.075), ch=0)
    # ---- where one stands: paving, and the line in pale and red stone
    z = 1.5
    for d in (0.42, 0.36, 0.42):
        x = -1.9
        while x < 1.85:
            w = min(rng.uniform(0.45, 0.8), 1.9 - x)
            w = 1.9 - x if 1.9 - x - w < 0.3 else w
            box(stone, v3(x + w / 2, PAVE - 0.1, z + d / 2), (w / 2 - 0.006, 0.1, d / 2 - 0.006), grey(rng, 0.8, 0.98), ch=0.012)
            x += w
        z += d
    for k in range(9):
        x = -1.9 + 3.8 * (k + 0.5) / 9
        box(stone, v3(x, PAVE - 0.07, z + 0.08), (3.8 / 18 - 0.004, 0.1, 0.075), (0.92, 0.3, 0.24) if k % 2 else (1.12, 1.1, 1.04), ch=0.014)
    # ---- frame
    px, zb, zf, zr = 2.3, -1.1, 0.95, -0.3
    yb, yf, yr = 2.3, 2.46, 3.08
    for sx in (-1, 1):
        x = sx * px
        for zz, y in ((zb, yb), (zf, yf)):
            box(stone, v3(x, F + 0.05, zz), (0.115, 0.06, 0.115), grey(rng, 0.84, 0.94), ch=0.02)
            box(wood, v3(x, (F + 0.1 + y) / 2, zz), (0.062, (y - F - 0.1) / 2, 0.062), shade(DARK, rng.uniform(1.3, 1.45)), ch=0.015)
            s = 1 if zz < 0 else -1
            tube(wood, [v3(x, y - 0.55, zz + s * 0.05), v3(x, y - 0.28, zz + s * 0.12), v3(x, y - 0.04, zz + s * 0.38)], [0.032, 0.039, 0.031], 8, [OAK2] * 3, [(0, 0)] * 3)
            tube(wood, [v3(x - sx * 0.05, y - 0.48, zz), v3(x - sx * 0.13, y - 0.22, zz), v3(x - sx * 0.42, y + 0.04, zz)], [0.032, 0.039, 0.031], 8, [OAK2] * 3, [(0, 0)] * 3)
        beam(wood, v3(x, yb - 0.02, zb - 0.28), v3(x, yf - 0.02, zf + 0.3), 0.05, 0.062, OAK, ch=0.013)
        beam(wood, v3(x, 2.4, zr), v3(x, yr - 0.08, zr), 0.045, 0.045, OAK, ch=0.01)
        for z0 in (zb + 0.25, zf - 0.4):
            beam(wood, v3(x, 2.4, z0), v3(x, 2.78, zr + (z0 - zr) * 0.12), 0.028, 0.032, OAK2, ch=0.007)
        bolt(solid, v3(x + sx * 0.052, 2.38, zr), v3(sx, 0, 0), 0.026)
    for zz, y in ((zb, yb), (zf, yf)):
        beam(wood, v3(-px - 0.4, y + 0.09, zz), v3(px + 0.4, y + 0.09, zz), 0.05, 0.056, OAK, ch=0.013)
        for sx in (-1, 1):
            bolt(solid, v3(sx * px, y + 0.09, zz + math.copysign(0.053, zz)), v3(0, 0, zz), 0.024)
    beam(wood, v3(-px - 0.4, yr - 0.07, zr), v3(px + 0.4, yr - 0.07, zr), 0.05, 0.06, OAK, ch=0.013)
    # ---- roof
    u0, u1 = -px - 0.48, px + 0.48
    bend = lambda u: 0.07 * (abs(u) / 2.6) ** 3
    for sg, run, d_plate, y_plate, rows in ((1, zf - zr + 0.5, zf - zr, yf + 0.18, 9), (-1, zr - zb + 0.42, zr - zb, yb + 0.18, 7)):
        c = 0.13
        a = (yr - y_plate + c * (d_plate / run) ** 2) / (d_plate / run)
        S = lambda u, t, sg=sg, run=run, a=a: v3(u, yr + bend(u) * (0.6 + 0.7 * t) - a * t + c * t * t, zr + sg * t * run)
        shingles(wood, rng, S, u0, u1, rows, moss=0.3 if sg > 0 else 0.5)
        for f in (False, True):
            sheet(wood, lambda u, v: S(u0 + (u1 - u0) * u, v) + UP * (0.012 if f else -0.014), 6, 5, shade(WARM, 0.62 if f else 0.82), flip=f if sg < 0 else not f)
        for x in np.linspace(u0 + 0.12, u1 - 0.12, 11):
            for i in range(3):
                beam(wood, S(x, i / 3) - UP * 0.055, S(x, (i + 1) / 3) - UP * 0.055, 0.025, 0.038, OAK, ch=0)
        for x in (u0 - 0.016, u1 + 0.016):
            for i in range(5):
                beam(wood, S(x, i / 5) - UP * 0.02, S(x, (i + 1) / 5 + 0.01) - UP * 0.02, 0.016, 0.075, OAK2, ch=0.005)
        for i in range(6):
            a0, a1 = u0 + (u1 - u0) * i / 6, u0 + (u1 - u0) * (i + 1) / 6
            beam(wood, S(a0, 1.0) - UP * 0.045, S(a1, 1.0) - UP * 0.045, 0.015, 0.046, OAK2, ch=0)
    for i in range(10):
        a, b = u0 - 0.03 + (u1 - u0 + 0.06) * i / 10, u0 - 0.03 + (u1 - u0 + 0.06) * (i + 1) / 10 + 0.025
        m = (a + b) / 2
        for sg in (-1, 1):
            box(wood, v3(m, yr + bend(m) * 0.6 + 0.035, zr + sg * 0.065), ((b - a) / 2, 0.012, 0.084), shade(OLD, 0.95 + 0.1 * (i % 2)), M=rot_x(sg * 0.5), ch=0.004)
    # ---- the name under the front eave
    for s in (-1, 1):
        cylinder(solid, v3(s * 0.44, 2.33, zf + 0.38), v3(s * 0.44, 2.6, zf + 0.38), 0.006, 0.006, 6, IRON)
    box(wood, v3(0, 2.3, zf + 0.38), (0.6, 0.15, 0.022), shade(WARM, 1.4), ch=0.012)
    # ---- back wall: boards to the height of the hips, an open lattice over them
    n, wall = 17, zb
    w = 2 * (px - 0.06) / n
    for i in range(n):
        x = -px + 0.06 + (i + 0.5) * w
        box(wood, v3(x, F + 0.42, wall - 0.02), (w / 2 - 0.003, 0.4, 0.012), shade(WARM, rng.uniform(0.82, 1.0)), ch=0)
        if i:
            box(wood, v3(x - w / 2, F + 0.42, wall), (0.017, 0.4, 0.009), shade(WARM, rng.uniform(0.7, 0.82)), ch=0)
    for y, h in ((F + 0.05, 0.035), (F + 0.84, 0.035), (2.12, 0.03)):
        beam(wood, v3(-px, y, wall), v3(px, y, wall), 0.03, h, OAK, ch=0.008)
    for x in (-0.95, 0.95):
        beam(wood, v3(x, F, wall), v3(x, yb, wall), 0.036, 0.036, OAK, ch=0.009)
    for (a, b) in ((-px + 0.06, -0.98), (0.98, px - 0.06)):          # a lattice of squares in the outer bays
        for k in range(1, 6):
            x = a + (b - a) * k / 6
            box(wood, v3(x, 1.55, wall), (0.011, 0.53, 0.012), OAK2, ch=0)
        for k in range(1, 5):
            y = 1.03 + 1.06 * k / 5
            box(wood, v3((a + b) / 2, y, wall + 0.004), ((b - a) / 2, 0.011, 0.012), OAK2, ch=0)
    # ---- the rack: the bows stand in forks
    for sx in (-1, 1):
        beam(wood, v3(sx * 1.06, F, -0.9), v3(sx * 1.06, 1.78, -0.93), 0.03, 0.034, OAK, ch=0.008)
        beam(wood, v3(sx * 1.06, F + 0.025, -1.04), v3(sx * 1.06, F + 0.025, -0.64), 0.034, 0.026, OAK, ch=0.008)
        box(solid, v3(sx * 1.06, 1.79, -0.93), (0.036, 0.012, 0.04), RED, ch=0.004)
    for y, zz in ((0.55, -0.875), (1.42, -0.905)):
        beam(wood, v3(-1.06, y, zz), v3(1.06, y, zz), 0.017, 0.034, shade(WARM, 1.05), ch=0.007)
        for k in range(4):
            for s in (-1, 1):
                x = -0.75 + 0.5 * k + s * 0.036
                cylinder(wood, v3(x, y, zz + 0.012), v3(x + s * 0.004, y + 0.02, zz + 0.12), 0.0095, 0.008, 8, shade(WARM, 1.2))
    # ---- the tub of arrows
    tx, tz = 1.68, -0.62
    m = 14
    for k in range(m):
        a = math.tau * k / m
        o = v3(math.cos(a), 0, math.sin(a))
        lo, hi = v3(tx, F, tz) + o * 0.155, v3(tx, F + 0.48, tz) + o * 0.19
        d, sd = norm(hi - lo), norm(v3(-o[2], 0, o[0]))
        box(wood, (lo + hi) / 2, (0.04, 0.242, 0.011), shade(WARM, 0.88 + 0.12 * ((k * 5) % 3) / 2), M=np.column_stack([sd, d, norm(np.cross(sd, d))]), ch=0.003)
    for y, r in ((F + 0.09, 0.175), (F + 0.4, 0.199)):
        lathe(solid, [(r, -0.012), (r + 0.004, -0.011), (r + 0.004, 0.011), (r, 0.012)], 24, IRON, at=(tx, y, tz))
    lathe(straw, [(0.18, 0.0), (0.0, 0.012)], 18, (0.8, 0.75, 0.62), at=(tx, F + 0.4, tz))
    for k in range(13):
        a, r = k * 2.4, 0.15 * math.sqrt((k + 0.5) / 13)
        o = v3(math.cos(a) * r, 0, math.sin(a) * r)
        arrow_in(solid, v3(tx, F + 0.42, tz) + o, UP + o * 1.3, (RED, GOLD, hexc('#3f7fae'), hexc('#6f9a4a'))[k % 4])
    # ---- a bench under the quivers
    bx0, bx1, bz, by = -2.16, -1.2, -0.68, F + 0.45
    for k, dz in enumerate((-0.165, -0.055, 0.055, 0.165)):
        box(wood, v3((bx0 + bx1) / 2, by - 0.018, bz + dz), ((bx1 - bx0) / 2, 0.018, 0.05), shade(WARM, (0.94, 1.03, 0.97, 1.05)[k]), ch=0.007)
    for x in (bx0 + 0.12, bx1 - 0.12):
        box(wood, v3(x, by - 0.068, bz), (0.028, 0.032, 0.19), OAK, ch=0.006)
        for s in (-1, 1):
            beam(wood, v3(x, by - 0.09, bz + s * 0.12), v3(x, F, bz + s * 0.18), 0.026, 0.026, OAK, ch=0.006)
    beam(wood, v3(bx0 + 0.12, F + 0.16, bz), v3(bx1 - 0.12, F + 0.16, bz), 0.016, 0.022, OAK2, ch=0.005)
    for x, col in ((-1.95, LEATHER), (-1.5, hexc('#4f3a2c'))):
        lathe(wood, [(0.013, 0.0), (0.011, 0.07), (0.018, 0.09), (0.018, 0.1), (0.0, 0.106)], 10, shade(WARM, 1.1), at=v3(x, 2.1, wall + 0.03), M=rot_x(math.pi / 2 - 0.12))
        quiver(solid, rng, v3(x, 2.115, wall + 0.045), col)
    slate(wood, solid, v3(1.62, 1.62, wall + 0.045))
    lantern(solid, glow, v3(0, 2.22, 0.1), 1.6, 0.4)
    for x, zz, s in ((2.78, -1.2, 0.5), (-2.75, -1.35, 0.55), (-2.78, 0.9, 0.36)):
        fern(green, rng, v3(x, 0.0, zz), s, 8)
    out(emit, 'archeryShed', wood, solid, stone, straw, glow, green)


def build_range(emit):
    butt(emit)
    slider(emit)
    arbour(emit)
    bank(emit)
    pavilion(emit)
