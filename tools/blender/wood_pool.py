"""Round the plunge pool under the mountain's waterfall: the old tree that leans out over the water with the rope tied to
its limb, and the bathing deck built about its foot. Upper deck with a shingled shelter and a bench that looks at the
fall, stairs, a lower deck just over the water with steps that go on down into it.

The space is that of the tree (ROPE in src/world/Pool.ts): origin at the foot of its deck, +Z the way one swings, water
at y = WATER. The game relies on: top of the upper deck y = TOP with its edge at z = EDGE, top of the lower deck LOW, the
rope's knot KNOT, the peg it waits at (0.68, 1.6, 3.65), the bench (BENCH) and what else is listed in Pool.ts.
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD
from scenery_camp import pillow
from scenery_props import bind
from scenery_tower import beam
from skit import DARK, IRON, ROPE, WARM, lathe, no_veins, sheet, sphere, torus
from wood_kit import OLD, PEELED, bolt, buttress, coil_round, crown, deck, fern, pole, rail, shingles, stem, vine
from wood_treehouse import lantern

TOP, EDGE, LOW, WATER = 0.45, 3.78, -1.25, -1.65
KNOT = v3(0.0, 6.3, 7.2)
UPPER = [(-4.3, -0.1), (2.1, -0.1), (2.1, EDGE), (-4.3, EDGE)]
LOWER = [(-4.3, 5.88), (-1.5, 5.88), (-1.5, 8.2), (-4.3, 8.2)]
STAIR = (-4.2, -3.2, 8)                                   # x from, to, number of rises
BENCH = (-0.4, 1.75, 0.38, TOP + 0.45)                    # x from, to, z of the seat's middle, its height
F = lambda x, z, y=TOP: v3(x, y, z)


def tree(emit):
    rng = random.Random(41)
    bark, leaf, far, bloom, tie = MB(), MB(), MB(), MB(), MB()
    path = [(-1.72, -2.2, -0.3), (-1.75, -0.5, -0.1), (-1.76, 0.5, 0.1), (-1.72, 1.9, 0.6), (-1.5, 3.7, 1.7), (-1.0, 5.3, 3.4), (-0.42, 6.2, 5.3), (0.0, 6.52, 7.2), (0.4, 6.85, 9.2)]
    P, R = stem(bark, path, [0.72, 0.6, 0.46, 0.41, 0.36, 0.31, 0.24, 0.175, 0.09], 18, 4, 0.1, 5, 5, moss=0.75)
    buttress(bark, (-1.75, -0.35, 0.0), 0.5, [0.5, 1.5, 2.5, 3.4, 4.3, 5.3], 4, 1.5, 1.05)
    arms = []
    for s, pts, r in ((3, [(-1.55, 3.3, 1.45), (-2.2, 4.6, 1.2), (-2.8, 5.8, 0.3), (-3.1, 6.9, -0.6)], [0.25, 0.22, 0.17, 0.12]),
                      (5, [(-1.1, 5.0, 3.1), (-0.3, 5.9, 3.2), (0.7, 6.8, 3.3), (1.6, 7.7, 3.4)], [0.22, 0.18, 0.14, 0.1]),
                      (7, [(-1.3, 4.4, 2.4), (-2.2, 5.6, 3.0), (-2.7, 6.8, 3.9), (-3.1, 7.9, 4.7)], [0.21, 0.18, 0.14, 0.1])):
        S, _ = stem(bark, pts, r, 10, s, 0.09, 4, 3, moss=0.7)
        arms.append((np.array(S[-1]), r[-1]))
    arms.append((v3(0.1, 6.62, 7.7), 0.12))
    LOBES = [(-3.4, 8.7, -0.9, 2.9, 1.5, 2.8, 0), (1.9, 9.1, 3.3, 2.6, 1.35, 2.6, 1), (-3.4, 9.6, 5.1, 2.5, 1.3, 2.5, 2), (0.9, 8.2, 9.7, 2.2, 1.05, 2.1, 3), (-0.8, 10.2, 2.0, 2.4, 1.2, 2.4, 1)]
    crown(leaf, bark, LOBES, arms, 77, 1.9, 9, 10, 6.75)
    crown(far, None, LOBES, arms, 77, 1.9, 9, 10, 6.75, lod=1, twigs=False)
    for p, s in ((v3(-1.62, 4.35, 1.75), 0.42), (v3(-1.15, 5.85, 3.5), 0.36), (v3(-2.6, -0.1, -0.7), 0.6), (v3(-0.9, -0.35, -0.6), 0.5)):
        fern(bloom, rng, p, s, 9)
    for a0, k0, k1, turn, bl in ((2.6, 11, 24, 2.4, None), (0.7, 13, 30, -1.7, [hexc('#e0479a'), hexc('#fff2e6')])):
        pts = []
        for i in range(k0, min(k1, len(P) - 1)):
            a = a0 + turn * (i - k0) / (k1 - k0)
            pts.append(np.array(P[i]) + (v3(math.cos(a), 0, 0) + norm(np.cross(np.array(P[i + 1]) - P[i], v3(1, 0, 0))) * math.sin(a)) * (R[i] * 1.12 + 0.015))
        vine(bloom, rng, pts, 0.016, 34, 0.1, bl)
    for x, y, z, L in ((-2.9, 6.5, 0.0, 1.9), (0.3, 6.55, 8.7, 1.3), (-2.8, 7.0, 4.3, 1.6), (-0.7, 5.6, 4.6, 1.0)):
        vine(bloom, rng, [v3(x, y, z), v3(x + 0.08, y - L * 0.5, z + 0.05), v3(x + 0.02, y - L, z - 0.03)], 0.011, int(9 * L), 0.1, None, 1.0)
    d = norm(np.array(path[-1]) - np.array(path[-3]))
    q = np.column_stack([v3(1, 0, 0), d, norm(np.cross(v3(1, 0, 0), d))])
    for k in range(9):                                    # the turns of rope round the limb, over a strip of old canvas
        torus(tie, KNOT + v3(0, 0.215, 0) + d * (0.034 * (k - 4)), 0.194, 0.018, shade(ROPE, 0.86 + 0.14 * (k % 2)), 18, 6, M=q)
    torus(tie, KNOT + v3(0, 0.0, 0), 0.03, 0.017, shade(ROPE, 0.95), 12, 6, M=rot_x(math.pi / 2))
    emit('poolTree', 'bark', 0, bark); emit('poolTree', 'leaf', 0, leaf); emit('poolTree', 'leaf', 2, far)
    emit('poolTree', 'solid-deco', 0, bloom); emit('poolTree', 'solid', 0, tie)


def posts(wood, solid, xs, zs, top, foot, r=0.085):
    """Round posts that stand in the bank or the pool, with a dark foot where the water reaches, braced across."""
    for i, x in enumerate(xs):
        for k, z in enumerate(zs):
            pole(wood, v3(x, foot, z), v3(x, top, z), r, shade(DARK, 1.0), r * 0.92, 10, 0.006, i * 3 + k, 3)
            bolt(solid, v3(x + math.copysign(r, x + 1), top - 0.1, z), v3(x + 1, 0, 0), 0.03)


def shelter(wood, solid, glow, rng):
    """A small shingled roof over the bench, a board for its name in front."""
    x0, x1, zb, zf = -0.62, 1.95, 0.02, 1.42
    zr, yr, over = 0.72, TOP + 2.95, 0.4
    for x in (x0, x1):
        for z in (zb, zf):
            box(wood, v3(x, TOP + 1.13, z), (0.06, 1.15, 0.06), shade(DARK, 1.4), ch=0.014)
            box(wood, v3(x, TOP + 0.06, z), (0.085, 0.06, 0.085), shade(DARK, 1.2), ch=0.014)
        beam(wood, v3(x, TOP + 2.3, zb - 0.32), v3(x, TOP + 2.3, zf + 0.32), 0.05, 0.06, shade(DARK, 1.35), ch=0.012)
        beam(wood, v3(x, TOP + 2.3, zr), v3(x, yr - 0.12, zr), 0.045, 0.045, shade(DARK, 1.35), ch=0.01)
        for z, sg in ((zb, 1), (zf, -1)):
            pts = [v3(x, TOP + 1.72, z + sg * 0.05), v3(x, TOP + 1.95, z + sg * 0.12), v3(x, TOP + 2.24, z + sg * 0.38)]
            tube(wood, pts, [0.032, 0.036, 0.032], 6, [shade(DARK, 1.6)] * 3, [(0, 0)] * 3)
    for z in (zb, zf):
        beam(wood, v3(x0 - 0.3, TOP + 2.41, z), v3(x1 + 0.3, TOP + 2.41, z), 0.05, 0.055, shade(DARK, 1.45), ch=0.012)
        for x in (x0, x1):
            bolt(solid, v3(x, TOP + 2.41, z + math.copysign(0.052, z - zr)), v3(0, 0, z - zr), 0.026)
        for x, sg in ((x0, 1), (x1, -1)):
            pts = [v3(x + sg * 0.05, TOP + 1.86, z), v3(x + sg * 0.14, TOP + 2.1, z), v3(x + sg * 0.42, TOP + 2.36, z)]
            tube(wood, pts, [0.032, 0.036, 0.032], 6, [shade(DARK, 1.6)] * 3, [(0, 0)] * 3)
    beam(wood, v3(x0 - 0.3, yr - 0.1, zr), v3(x1 + 0.3, yr - 0.1, zr), 0.05, 0.06, shade(DARK, 1.3), ch=0.012)
    run, u0, u1 = zf - zr + over, x0 - 0.38, x1 + 0.38
    um = (u0 + u1) / 2

    def surf(sg):
        return lambda u, t: v3(u, yr + 0.05 * ((u - um) / 1.6) ** 2 - 0.62 * t * run + 0.13 * t * t, zr + sg * t * run)
    for sg in (-1, 1):
        S = surf(sg)
        shingles(wood, rng, S, u0, u1, 7, moss=0.75 if sg < 0 else 0.45)
        for f in (False, True):
            sheet(wood, lambda u, v: S(u0 + (u1 - u0) * u, v) + UP * (0.0 if f else -0.026), 3, 4, shade(WARM, 0.75), flip=f if sg < 0 else not f)
        for x in np.linspace(u0 + 0.1, u1 - 0.1, 7):
            for i in range(3):
                beam(wood, S(x, 0.02 + i * 0.32) - UP * 0.07, S(x, 0.02 + (i + 1) * 0.32) - UP * 0.07, 0.024, 0.036, shade(DARK, 1.4), ch=0)
        for x in (u0 - 0.015, u1 + 0.015):
            for i in range(4):
                beam(wood, S(x, i / 4) - UP * 0.015, S(x, (i + 1) / 4 + 0.012) - UP * 0.015, 0.016, 0.075, shade(DARK, 1.65), ch=0.004)
    for i in range(8):                                    # ridge boards
        a, b = u0 - 0.03 + (u1 - u0 + 0.06) * i / 8, u0 - 0.03 + (u1 - u0 + 0.06) * (i + 1) / 8 + 0.025
        for sg in (-1, 1):
            box(wood, v3((a + b) / 2, surf(1)((a + b) / 2, 0)[1] + 0.03, zr + sg * 0.062), ((b - a) / 2, 0.011, 0.078), shade(OLD, 0.95 + 0.1 * (i % 2)), M=rot_x(sg * 0.56), ch=0.004)
    # the board with the name of the place
    for s in (-1, 1):
        cylinder(solid, v3(um + s * 0.42, TOP + 2.2, zf + 0.07), v3(um + s * 0.42, TOP + 2.38, zf + 0.07), 0.006, 0.006, 5, IRON)
    box(wood, v3(um, TOP + 2.09, zf + 0.07), (0.54, 0.135, 0.02), shade(WARM, 0.86), ch=0.012)
    lantern(solid, glow, v3(um, TOP + 2.22, zr), 1.1, 0.34)
    # ---- the bench: seat boards on three trestles, a back that leans
    bx0, bx1, bz, by = BENCH
    for k, z in enumerate((-0.17, -0.055, 0.06, 0.175)):
        box(wood, v3((bx0 + bx1) / 2, by - 0.02, bz + z), ((bx1 - bx0) / 2, 0.02, 0.053), shade(WARM, (0.92, 1.0, 0.95, 1.05)[k]), ch=0.008)
    for x in (bx0 + 0.14, (bx0 + bx1) / 2, bx1 - 0.14):
        box(wood, v3(x, by - 0.075, bz), (0.03, 0.035, 0.21), shade(DARK, 1.3), ch=0.006)
        for z in (-0.16, 0.16):
            box(wood, v3(x, (by + TOP) / 2 - 0.05, bz + z), (0.03, (by - TOP) / 2 - 0.05, 0.03), shade(DARK, 1.3), ch=0.006)
        beam(wood, v3(x, by - 0.12, bz - 0.17), v3(x, by + 0.46, bz - 0.29), 0.024, 0.026, shade(DARK, 1.35), ch=0.006)
    for k, y in enumerate((0.16, 0.29, 0.42)):
        box(wood, v3((bx0 + bx1) / 2, by + y, bz - 0.205 - y * 0.205), ((bx1 - bx0) / 2, 0.05, 0.013), shade(WARM, (0.95, 1.02, 0.9)[k]), M=rot_x(-0.2), ch=0.007)


def towels(wood, solid, cloth, rng):
    """A bar between the posts at the shelter's end with two towels over it, and hooks with a straw hat and a bag."""
    x, y = 1.95, TOP + 1.42
    pole(wood, v3(x, y, 0.0), v3(x, y, 1.44), 0.022, PEELED, 0.022, 8, 0.003, 2, 2)
    for z in (0.02, 1.42):
        bind(solid, v3(x, y, z + (0.075 if z < 1 else -0.075)), v3(0, 0, 1), 0.024, 3, 0.007)
    for zc, w, a, b, cols in ((0.42, 0.23, 0.66, 0.5, ('#f4ead2', '#3f8f8a')), (1.0, 0.21, 0.5, 0.62, ('#f7efe0', '#e2624a'))):
        L = a + b + 0.075

        def hang(u, v, t):
            s = v * L
            z = zc + (2 * u - 1) * w * (1 - 0.03 * abs(math.sin(s * 4)))
            fold = 0.012 * math.sin(u * 13 + zc * 7) * min(1, abs(s - a) * 4)
            if s < a:
                return v3(x - 0.026 - t - fold, y - (a - s), z)
            if s > a + 0.075:
                return v3(x + 0.026 + t + fold, y - (s - a - 0.075), z)
            q = math.pi * (s - a) / 0.075
            return v3(x - math.cos(q) * (0.026 + t), y + math.sin(q) * (0.026 + t), z)
        for f in (False, True):
            sheet(cloth, lambda u, v: hang(u, v, 0.004 if f else 0.0), 8, 22, lambda u, v, c=cols: hexc(c[1]) if any(abs(v * L - q) < 0.035 for q in (0.09, 0.19, L - 0.09, L - 0.19)) else hexc(c[0]), flip=not f, flat=True,
                  wind=lambda u, v: (0.05 * abs(v * 2 - 1), 0.3))


def stairs(wood, solid):
    x0, x1, n = STAIR
    h = (TOP - LOW) / n
    run = 0.3
    for k in range(1, n):
        y, z = TOP - h * k, EDGE + run * (k - 0.5)
        for dz in (-0.075, 0.075):
            box(wood, v3((x0 + x1) / 2, y - 0.022, z + dz + 0.005), ((x1 - x0) / 2, 0.022, 0.071), shade(WARM, 0.86 + 0.07 * ((k + (dz > 0)) % 3)), ch=0.008)
        for x in (x0 + 0.03, x1 - 0.03):
            for dz in (-0.06, 0.07):
                bolt(solid, v3(x + math.copysign(0.1, x - (x0 + x1) / 2), y - 0.05, z + dz), v3(x - (x0 + x1) / 2, 0, 0), 0.014)
    for x in (x0 - 0.03, x1 + 0.03):
        beam(wood, v3(x, TOP - 0.17, EDGE + 0.02), v3(x, LOW - 0.12, EDGE + run * n - 0.28), 0.03, 0.13, shade(DARK, 1.35), ch=0.01)
    a, b = F(x0 - 0.03, EDGE + 0.1, TOP - 0.05), F(x0 - 0.03, EDGE + run * (n - 1) + 0.12, LOW + 0.05)
    rail(wood, solid, a, b, 11, 0.98, posts=(False, True))
    return x0, x1


def bath(emit):
    rng = random.Random(8)
    wood, solid, glow, cloth, bloom = MB(), MB(), MB(), MB(), MB()
    # ---- what carries the upper deck
    J = (0.06, 0.95, 1.9, 2.85, 3.68)
    posts(wood, solid, (-4.05, -2.6, -0.95, 0.55, 1.95), (1.9, 3.55), TOP - 0.28, -3.0)
    posts(wood, solid, (-0.95, 0.55, 1.95), (0.1,), TOP - 0.28, -1.6)
    for z in (1.9, 3.55):
        beam(wood, v3(-4.25, TOP - 0.2, z), v3(2.08, TOP - 0.2, z), 0.06, 0.08, shade(DARK, 1.2), ch=0.014)
    beam(wood, v3(-1.0, TOP - 0.2, 0.1), v3(2.08, TOP - 0.2, 0.1), 0.06, 0.08, shade(DARK, 1.2), ch=0.014)
    for x in (-4.05, -2.6, -0.95, 0.55, 1.95):
        beam(wood, v3(x, -1.0, 2.0), v3(x, TOP - 0.3, 3.3), 0.036, 0.05, shade(DARK, 1.3), ch=0.008)
    for a, b in ((-4.05, -2.6), (0.55, 1.95)):
        beam(wood, v3(a, -1.15, 3.62), v3(b, TOP - 0.35, 3.62), 0.03, 0.045, shade(DARK, 1.3), ch=0.008)
        beam(wood, v3(b, -1.15, 3.66), v3(a, TOP - 0.35, 3.66), 0.03, 0.045, shade(DARK, 1.2), ch=0.008)
        bolt(solid, v3((a + b) / 2, -0.52, 3.7), v3(0, 0, 1), 0.026)
    for x in np.linspace(-4.2, 2.0, 9):
        if abs(x + 1.76) > 0.62:
            beam(wood, v3(x, TOP - 0.1, 0.0), v3(x, TOP - 0.1, 3.72), 0.032, 0.045, shade(DARK, 1.25), ch=0)
    hole = (-1.76, 0.12, 0.62)
    deck(wood, solid, UPPER, TOP, 3, hole, w=0.16, joints=J)
    for (ax, az), (bx, bz) in (((-4.3, -0.1), (-2.38, -0.1)), ((-1.14, -0.1), (2.1, -0.1)), ((2.1, -0.1), (2.1, EDGE)), ((2.1, EDGE), (-3.17, EDGE)), ((-4.3, EDGE), (-4.3, -0.1))):
        o = norm(np.cross(v3(bx - ax, 0, bz - az), UP))
        o = o if np.dot(o, v3((ax + bx) / 2 + 1.1, 0, (az + bz) / 2 - 1.8)) > 0 else -o
        beam(wood, v3(ax, TOP - 0.085, az) + o * 0.018, v3(bx, TOP - 0.085, bz) + o * 0.018, 0.019, 0.085, shade(DARK, 1.65), ch=0.006)
    arc = [v3(hole[0] + math.cos(a) * 0.61, TOP + 0.025, hole[1] + math.sin(a) * 0.61) for a in np.linspace(-0.34, math.pi + 0.34, 27)]
    tube(solid, arc, [0.026] * 27, 6, [shade(ROPE, 0.82 + 0.14 * (k % 2)) for k in range(27)], [(0, 0)] * 27)
    # a step up from the bank at the open corner
    for k in range(2):
        box(wood, v3(-4.44 - 0.15 * k, 0.2, 0.42), (0.071, 0.028, 0.5), shade(WARM, 0.85 + 0.08 * k), ch=0.008)
    for z in (0.05, 0.8):
        box(wood, v3(-4.5, -0.08, z), (0.14, 0.26, 0.04), shade(DARK, 1.2), ch=0.008)
    # ---- railings
    e = 0.085
    rail(wood, solid, F(-4.3 + e, 1.05), F(-4.3 + e, EDGE - e), 1)
    rail(wood, solid, F(-3.12, EDGE - e), F(-1.0, EDGE - e), 2)
    rail(wood, solid, F(2.1 - e, 1.62), F(2.1 - e, EDGE - e), 3, posts=(True, False))
    rail(wood, solid, F(0.88 + 0.1, EDGE - e - 0.045), F(2.1 - e, EDGE - e), 4, posts=(False, False))
    # the post with the peg where the rope waits
    pole(wood, v3(0.88, -1.8, 3.65), v3(0.88, TOP + 1.42, 3.65), 0.07, OLD, 0.058, 10, 0.004, 3, 3)
    sphere(wood, v3(0.88, TOP + 1.42, 3.65), 0.062, OLD, 9, squash=(1, 0.5, 1))
    cylinder(solid, v3(0.88, 1.52, 3.65), v3(0.68, 1.6, 3.65), 0.017, 0.014, 8, hexc('#b98146'))
    sphere(solid, v3(0.68, 1.6, 3.65), 0.019, hexc('#b98146'), 8)
    coil_round(solid, (0.88, 1.2, 3.65), 0.068, 4)
    # the tall corner post, lamps on a cord to the roof and to the tree
    c = v3(2.1 - e, 0, EDGE - e)
    pole(wood, c + UP * (TOP - 0.34), c + UP * (TOP + 2.95), 0.055, OLD, 0.034, 9, 0.008, 5, 5)
    sphere(solid, c + UP * (TOP + 2.97), 0.045, hexc('#d9a13a'), 10)
    for a, b, sag, n in ((v3(1.3, TOP + 2.83, 1.95), c + UP * (TOP + 2.8), 0.16, 4), (c + UP * (TOP + 2.8), v3(-1.02, 4.0, 1.86), 0.34, 7)):
        f = lambda t: a + (b - a) * t - UP * sag * 4 * t * (1 - t)
        tube(solid, [f(k / 16) for k in range(17)], [0.0055] * 17, 4, [hexc('#3a352e')] * 17, [(0, 0)] * 17, cap=False)
        for k in range(n):
            p = f((k + 0.5) / n)
            cylinder(solid, p, p - UP * 0.045, 0.012, 0.014, 7, IRON)
            lathe(glow, [(0.0, -0.105), (0.02, -0.095), (0.026, -0.07), (0.013, -0.042)], 8, hexc('#ffd68a'), at=p)
    # a life ring on the rail over the pool
    m = v3(-2.06, TOP + 0.62, EDGE - e + 0.075)
    for k in range(4):
        a0 = k * math.pi / 2 + 0.3
        for q, (w, col) in enumerate(((1.16, '#e2564a'), (0.41, '#f6efe0'))):
            s0 = a0 + (0 if q == 0 else 1.16)
            pts = [m + v3(math.cos(s0 + w * i / 7), math.sin(s0 + w * i / 7), 0) * 0.25 for i in range(8)]
            tube(solid, pts, [0.058 + 0.003 * q] * 8, 10, [hexc(col)] * 8, [(0, 0)] * 8, cap=False)
        g = a0 + 1.36
        pts = [m + v3(math.cos(g + (math.pi / 2) * i / 6), math.sin(g + (math.pi / 2) * i / 6), 0) * (0.315 + 0.035 * math.sin(math.pi * i / 6)) for i in range(7)]
        tube(solid, pts, [0.008] * 7, 5, [ROPE] * 7, [(0, 0)] * 7, cap=False)
    shelter(wood, solid, glow, rng)
    towels(wood, solid, cloth, rng)

    # ---- down to the water
    stairs(wood, solid)
    posts(wood, solid, (-4.12, -1.68), (6.05, 8.0), LOW - 0.26, -4.2)
    for z in (6.05, 8.0):
        beam(wood, v3(-4.3, LOW - 0.17, z), v3(-1.5, LOW - 0.17, z), 0.055, 0.07, shade(DARK, 1.1), ch=0.012)
    for x in (-4.12, -3.3, -2.5, -1.68):
        beam(wood, v3(x, LOW - 0.085, 5.92), v3(x, LOW - 0.085, 8.15), 0.03, 0.035, shade(DARK, 1.2), ch=0)
    deck(wood, solid, LOWER, LOW, 7, w=0.156, tone=(0.8, 1.0), joints=(6.05, 7.0, 8.0))
    for (ax, az), (bx, bz) in (((-4.3, 8.2), (-1.5, 8.2)), ((-1.5, 8.2), (-1.5, 5.88)), ((-4.3, 5.88), (-4.3, 8.2)), ((-3.1, 5.88), (-1.5, 5.88))):
        o = v3(0, 0, math.copysign(1, az - 7)) if az == bz else v3(math.copysign(1, ax + 2.9), 0, 0)
        beam(wood, v3(ax, LOW - 0.075, az) + o * 0.018, v3(bx, LOW - 0.075, bz) + o * 0.018, 0.019, 0.075, shade(DARK, 1.55), ch=0.006)
    rail(wood, solid, F(-3.05, 5.88 + e, LOW), F(-1.5 - e, 5.88 + e, LOW), 6)
    rail(wood, solid, F(-1.5 - e, 5.88 + e, LOW), F(-1.5 - e, 8.2 - e, LOW), 7, posts=(False, True))
    # broad steps that go on under the water, a pole on either side to hold on to
    for k in range(1, 6):
        y, x = LOW - 0.21 * k, -4.3 - 0.29 * (k - 0.5)
        for dx in (-0.073, 0.073):
            box(wood, v3(x + dx, y - 0.022, 6.6), (0.069, 0.022, 0.52), shade(WARM, (0.85 if k == 1 else 0.6) + 0.05 * ((k + (dx > 0)) % 2)), ch=0.008)
    for z in (6.05, 7.15):
        beam(wood, v3(-4.28, LOW - 0.22, z), v3(-5.7, LOW - 1.2, z), 0.028, 0.11, shade(DARK, 1.0), ch=0.01)
        pole(wood, v3(-5.62, -3.4, z), v3(-5.62, LOW + 0.18, z), 0.05, shade(OLD, 0.8), 0.045, 9, 0.005, z, 3)
        sphere(wood, v3(-5.62, LOW + 0.18, z), 0.048, OLD, 8, squash=(1, 0.55, 1))
        pole(wood, v3(-4.3 + e, LOW - 0.3, z), v3(-4.3 + e, LOW + 0.98, z), 0.05, OLD, 0.044, 9, 0.004, z + 1, 2)
        sphere(wood, v3(-4.3 + e, LOW + 0.98, z), 0.047, OLD, 8, squash=(1, 0.55, 1))
        pole(wood, v3(-4.3 + e, LOW + 0.9, z), v3(-5.62, LOW + 0.1, z), 0.032, PEELED, 0.03, 8, 0.008, z, 4)
        bind(solid, v3(-4.3 + e, LOW + 0.87, z), UP, 0.047, 4, 0.008); bind(solid, v3(-5.62, LOW + 0.08, z), UP, 0.05, 4, 0.008)
    # the lantern on the corner post
    p = v3(-1.5 - e, LOW + 1.13, 8.2 - e)
    lathe(solid, [(0.0, 0.0), (0.075, 0.0), (0.07, 0.02), (0.0, 0.024)], 12, IRON, at=p - UP * 0.02)
    lantern(solid, glow, p + UP * 0.13, 1.1, 0.01)
    # a bathing mat to lie on, its end rolled up under the head
    mx, m0, m1 = -2.2, 6.25, 7.98
    STR = [hexc(k) for k in ('#f4ead2', '#f4ead2', '#e5b04a', '#f4ead2', '#3f8f8a', '#f4ead2', '#f4ead2')]
    for f in (False, True):
        sheet(cloth, lambda u, v: v3(mx + (2 * u - 1) * 0.36, LOW + 0.008 + (0.004 if f else 0) + 0.004 * math.sin(v * 23 + u * 3) * (1 - abs(2 * u - 1)), m0 + (m1 - m0) * v), 6, 28,
              lambda u, v: STR[int(v * 27.99) % 7], flip=f, flat=True, wind=lambda u, v: (0.0, 0.0))
    for k in range(3):
        r = 0.066 - 0.018 * k
        lathe(cloth, [(r, -0.35), (r * 1.03, 0.0), (r, 0.35), (r - 0.012, 0.35), (r - 0.012, -0.35)], 16, STR[(0, 2, 0)[k]], at=(mx, LOW + 0.076, m0 + 0.06), M=rot_z(math.pi / 2))
    # what grows between the posts and at the foot of the stairs
    for p, s in ((v3(-2.2, -0.85, 1.4), 0.5), (v3(-4.75, -0.75, 2.3), 0.55), (v3(-4.9, -1.25, 3.5), 0.45), (v3(2.55, -0.95, 1.1), 0.6), (v3(2.7, -1.35, 2.7), 0.5), (v3(-2.5, -1.55, 4.35), 0.4)):
        fern(bloom, rng, p, s, 9)
    vine(bloom, rng, [v3(1.95, TOP + 0.05, -0.08), v3(1.99, TOP + 1.0, -0.06), v3(1.92, TOP + 1.9, -0.07), v3(1.6, TOP + 2.35, -0.09), v3(0.7, TOP + 2.45, -0.1)], 0.012, 44, 0.08, [hexc('#e0479a'), hexc('#ff8fb8')])
    emit('poolDeck', 'tri-wood', 0, wood, **HARD); emit('poolDeck', 'solid', 0, solid, **HARD); emit('poolDeck', 'glow', 0, glow)
    emit('poolDeck', 'canvas', 0, no_veins(cloth)); emit('poolDeck', 'solid-deco', 0, bloom)


def scores(emit):
    """`score2`, `score8`, `score9`, `score10`: a painted board on a stick, held in the right fist: origin in the fist, +Y up the
    stick, the figure towards +Z."""
    arc = lambda x, y, rx, ry, a, b, n=14: [(x + rx * math.cos(a + (b - a) * i / n), y + ry * math.sin(a + (b - a) * i / n)) for i in range(n + 1)]
    FIG = {'0': [arc(0, 0, 0.034, 0.055, 0.4, 0.4 + math.tau, 22)], '1': [[(-0.02, 0.032), (0.004, 0.055), (0.004, -0.055)], [(-0.018, -0.055), (0.026, -0.055)]],
           '2': [arc(0, 0.024, 0.032, 0.031, 2.9, -0.7) + [(-0.034, -0.055), (0.036, -0.053)]],
           '8': [arc(0, 0.028, 0.026, 0.027, 0.3, 0.3 + math.tau, 18), arc(0, -0.027, 0.033, 0.029, 0.3, 0.3 + math.tau, 18)],
           '9': [arc(0, 0.022, 0.03, 0.032, 0, math.tau, 18), [(0.03, 0.022), (0.026, -0.015), (0.012, -0.055)]]}
    for text, col in (('2', '#3a6ea5'), ('8', '#3f8f6a'), ('9', '#d9862f'), ('10', '#d8402f')):
        wood, solid = MB(), MB()
        pole(wood, v3(0, -0.09, 0), v3(0, 0.36, -0.004), 0.0105, PEELED, 0.009, 8, 0.002, 1, 3)
        box(wood, v3(0, 0.29, 0.008), (0.15, 0.118, 0.005), (0.62, 0.5, 0.36), ch=0.004)
        box(solid, v3(0, 0.29, 0.0125), (0.138, 0.106, 0.0022), hexc('#f7f0de'), ch=0.0015)
        for i, ch in enumerate(text):
            x = (i - (len(text) - 1) / 2) * 0.095
            for line in FIG[ch]:
                pts = [v3(x + a * 1.28, 0.29 + b * 1.28, 0.0152) for a, b in line]
                tube(solid, pts, [0.0105] * len(pts), 6, [hexc(col)] * len(pts), [(0, 0)] * len(pts), squash=[(1, 1)] * len(pts))
        for x in (-0.12, 0.12):                           # nail heads
            sphere(solid, v3(x, 0.375, 0.015), 0.0035, IRON, 6)
        emit(f'score{text}', 'solid', 0, solid, **HARD); emit(f'score{text}', 'tri-wood', 0, wood, **HARD)


def build_pool_deck(emit):
    scores(emit)
    tree(emit)
    bath(emit)
