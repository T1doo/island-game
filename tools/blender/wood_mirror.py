"""What is built on 镜海滩, the mirror beach: the arch of whale ribs, the boards out over the flat, the tide clock, the open hut of the
clam diggers, what is left of the old pier, and the small things for digging and cooking. In mirror.glb.

Set out in the beach's own axes, x = u (south along the shore) and z = w (out to the sea) of src/world/mirror/plan.ts; the numbers
below repeat that file. Origins: boards (0, 0) with y = 0 the sea level; hut (8, -0.5) and clock (-2.1, -0.6) with y = 0 the sand there;
old pier (-15, 22) with y = 0 the sand of the flat.
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD
from scenery_tower import beam
from skit import IRON, ROPE, WARM, WHITE, lathe, rope, sphere, torus
from wood_kit import OLD, PEELED, bolt, coil_round, pole
from wood_lake import boards
from wood_range import OAK, OAK2
from wood_turtles import BAMBOO, SILVER, bamboo, thatch, woven

Z0 = (0.0, 0.0)
BONE = hexc('#e9dfc8')
CREAM, BLUE, BRASS = hexc('#f4efe2'), hexc('#2f6f96'), hexc('#c99a45')
SALT = hexc('#8a8676')                     # where the sea reaches: dark, with weed and barnacles
# boards: half width, height on the sand and over the flat, where they begin, slope down, run level, widen to the stage and end
HALF, Y0, Y1, W0, WA, WB, WC, WD, STAGE = 0.85, 1.5, 0.64, -6.0, 0.0, 12.0, 31.0, 35.6, 2.3
ARM = (0.85, 4.75, 0.2, 0.65)             # from the boards to the hut: u, u, w, half
STEP = (0.42, 0.42)                        # the broad step round the stage: its height and depth
# hut: floor over the sand, half its length, half its depth
FL, HX, HZ = 0.35, 3.0, 2.1


def wall_y(z):
    """Height of the boards at z."""
    return Y0 if z <= WA else Y1 if z >= WB else Y0 + (Y1 - Y0) * (z - WA) / (WB - WA)


# ------------------------------------------------------------------ the boards, the ribs, the stage
def walk(emit):
    rng = random.Random(81)
    wood, solid, glow = MB(), MB(), MB()

    def planks(a, b, half, along=False):
        """Boards across the way from a to b."""
        a, b = np.array(a, float), np.array(b, float)
        L = float(np.linalg.norm(b - a))
        n = round(L / 0.172)
        d = (b - a) / L
        s = norm(np.cross(UP, d))
        M = np.column_stack([s, np.cross(d, s), d])
        for k in range(n):
            p = a + d * L * (k + 0.5) / n + s * rng.uniform(-0.03, 0.03) - UP * (0.024 + rng.uniform(0, 0.004))
            box(wood, p, (half + rng.uniform(-0.035, 0.025), 0.022, L / n / 2 - 0.006), shade(SILVER, rng.uniform(0.82, 1.12)), M=M @ rot_y(rng.uniform(-0.012, 0.012)), ch=0.007)
            for e in (-1, 1):
                box(solid, p + s * e * (half - 0.2) + UP * 0.0225, (0.007, 0.002, 0.007), (0.09, 0.08, 0.075), ch=0)
        for e in (-1, 1):
            beam(wood, a + s * e * (half - 0.2) - UP * 0.135 + d * 0.02, b + s * e * (half - 0.2) - UP * 0.135 - d * 0.02, 0.045, 0.09, OAK, ch=0.01)

    planks((0, Y0, W0), (0, Y0, WA), HALF); planks((0, Y0, WA), (0, Y1, WB), HALF); planks((0, Y1, WB), (0, Y1, WC), HALF)
    planks((ARM[0], Y0, ARM[2]), (ARM[1], Y0, ARM[2]), ARM[3])
    # the stage: long boards towards the sea
    n = round(2 * STAGE / 0.172)
    for k in range(n):
        x = -STAGE + 2 * STAGE * (k + 0.5) / n
        box(wood, v3(x, Y1 - 0.024 - rng.uniform(0, 0.004), (WC + WD) / 2 + rng.uniform(-0.015, 0.015)), (STAGE / n - 0.005, 0.022, (WD - WC) / 2), shade(SILVER, rng.uniform(0.84, 1.12)), ch=0.007)
        for z in (WC + 0.2, (WC + WD) / 2, WD - 0.2):
            box(solid, v3(x, Y1 - 0.0005, z), (0.007, 0.002, 0.007), (0.09, 0.08, 0.075), ch=0)
    for z in (WC + 0.2, (WC + WD) / 2, WD - 0.2):
        beam(wood, v3(-STAGE + 0.03, Y1 - 0.135, z), v3(STAGE - 0.03, Y1 - 0.135, z), 0.05, 0.09, OAK, ch=0.01)
    # one broad step round its three sides
    h, dp = STEP
    for (x0, z0, x1, z1) in ((-STAGE - dp, WD + dp / 2, STAGE + dp, WD + dp / 2), (STAGE + dp / 2, WC + 0.6, STAGE + dp / 2, WD), (-STAGE - dp / 2, WC + 0.6, -STAGE - dp / 2, WD)):
        L = math.hypot(x1 - x0, z1 - z0)
        d = v3((x1 - x0) / L, 0, (z1 - z0) / L)
        s = v3(-d[2], 0, d[0])
        c = v3((x0 + x1) / 2, h - 0.024, (z0 + z1) / 2)
        for k in (-1, 1):
            box(wood, c + s * k * dp / 4, (dp / 4 - 0.005, 0.024, L / 2), shade(SILVER, rng.uniform(0.86, 1.05)), M=np.column_stack([s, UP, np.cross(s, UP)]), ch=0.008)
        m = max(2, round(L / 1.5))
        for i in range(m + 1):
            box(wood, v3(x0, 0.2, z0) + d * (0.08 + (L - 0.16) * i / m), (0.05, 0.2, 0.05), shade(SALT, rng.uniform(0.8, 1.0)), ch=0.01)
    # what carries them: piles in pairs, dark and grown over as high as the tide comes
    def pile(x, z, top, r=0.075):
        ys = [-0.8, 0.12, 0.3, 0.44, 0.52, top]
        ys = [y for y in ys if y < top] + [top]
        g = rng.uniform(0.85, 1.1)
        tube(wood, [v3(x, y, z) for y in ys], [r * (1.06 - 0.02 * i) for i in range(len(ys))], 10, [shade(mix(SALT, hexc('#6a7a4a'), 0.4) if y < 0.4 else SALT if y < 0.5 else SILVER, g * (0.8 if y < 0.5 else 1)) for y in ys], [Z0] * len(ys))
        for _ in range(7):
            a, y = rng.uniform(0, math.tau), rng.uniform(0.2, 0.42)
            sphere(solid, v3(x + math.cos(a) * r * 1.02, y, z + math.sin(a) * r * 1.02), rng.uniform(0.009, 0.017), shade(hexc('#d8d2c4'), rng.uniform(0.8, 1.05)), 5)
    zs = [W0 + 0.3, -3.0] + [WA + 0.2 + 2.0 * i for i in range(16)]
    for z in zs:
        if z > WC - 0.6:
            break
        top = wall_y(z) - 0.22
        for s in (-1, 1):
            if top < 1.0:
                pile(s * (HALF - 0.08), z, top + 0.1)
            else:
                box(wood, v3(s * (HALF - 0.2), top - 0.45, z), (0.055, 0.45, 0.055), OAK2, ch=0.01)
        beam(wood, v3(-HALF + 0.02, top - 0.02, z), v3(HALF - 0.02, top - 0.02, z), 0.045, 0.06, OAK, ch=0.01)
    for x in (-STAGE + 0.12, 0, STAGE - 0.12):
        for z in (WC + 0.2, (WC + WD) / 2, WD - 0.2):
            pile(x, z, Y1 - 0.2)
    # two lantern posts where the stage begins, their lamps over the way (the light itself is LAMPS in plan.ts)
    for s in (-1, 1):
        x, z = s * (STAGE - 0.14), WC + 0.16
        pole(wood, v3(x, Y1 - 0.9, z), v3(x, Y1 + 2.02, z), 0.062, SILVER, 0.05, 11, 0.006, s * 1.7, 6)
        pole(wood, v3(x, Y1 + 1.9, z), v3(x - s * 0.52, Y1 + 2.0, z), 0.034, shade(SILVER, 0.94), 0.026, 8, 0.008, s, 3)
        pole(wood, v3(x, Y1 + 1.5, z), v3(x - s * 0.34, Y1 + 1.94, z), 0.022, shade(SILVER, 0.9), 0.018, 7, 0.006, s, 3)
        coil_round(solid, v3(x, Y1 + 1.86, z), 0.058, 4, 0.012, seg=12, sides=4)
        c = v3(x - s * 0.46, Y1 + 1.66, z)
        rope(solid, c + UP * 0.32, c + UP * 0.14, 0, 0.007, 2, 4)
        lathe(glow, [(0.0, -0.1), (0.05, -0.095), (0.082, -0.05), (0.09, 0.0), (0.08, 0.055), (0.045, 0.095)], 16, hexc('#ffd79a'), at=tuple(c), cols=[hexc('#f0b060'), hexc('#f7c77e'), hexc('#ffdca0'), hexc('#ffe8b8'), hexc('#fbd290'), hexc('#eeb468')])
        for j in range(8):                                         # the net round the glass float that shines
            a = math.tau * j / 8
            pts = [c + v3(math.cos(a + q * 0.35) * r, y, math.sin(a + q * 0.35) * r) for q, (r, y) in enumerate(((0.012, -0.108), (0.085, -0.055), (0.096, 0.0), (0.084, 0.06), (0.02, 0.125)))]
            tube(solid, pts, [0.0045] * 5, 4, [shade(ROPE, 0.9)] * 5, [Z0] * 5, cap=False)
        torus(solid, c + UP * 0.1, 0.045, 0.01, shade(ROPE, 0.8), 12, 4)
    for s in (-1, 1):                                              # low posts at the corners towards the sea, a rope lying round them
        x, z = s * (STAGE - 0.14), WD - 0.16
        pole(wood, v3(x, Y1 - 0.8, z), v3(x, Y1 + 0.46, z), 0.07, SILVER, 0.064, 11, 0.0, s, 3)
        sphere(wood, v3(x, Y1 + 0.46, z), 0.066, SILVER, 10, squash=(1, 0.5, 1))
        coil_round(solid, v3(x, Y1 + 0.3, z), 0.068, 4, 0.014, seg=14, sides=5)
    # a bench of driftwood that looks at the sea
    bz = WC + 1.25
    for s in (-1, 1):
        for q in (-0.13, 0.13):
            pole(wood, v3(s * 0.86, Y1 - 0.02, bz + q * 1.15), v3(s * 0.8, Y1 + 0.4, bz + q * 0.8), 0.04, OLD, 0.034, 8, 0.004, s + q, 3)
        beam(wood, v3(s * 0.8, Y1 + 0.385, bz - 0.17), v3(s * 0.8, Y1 + 0.385, bz + 0.17), 0.03, 0.026, OAK, ch=0.006)
    for q in (-0.105, 0.105):
        box(wood, v3(0, Y1 + 0.425, bz + q), (1.12, 0.022, 0.1), shade(SILVER, 1.0 - q * 0.5), M=rot_y(q * 0.05), ch=0.012)

    # ---- the arch: two pairs of ribs of a whale that was washed up here long ago, lashed together over the way
    gz = W0 + 0.45
    for dz, k, tone in ((0.0, 1.0, 1.0), (0.42, 0.93, 0.94)):
        for s in (-1, 1):
            base = v3(s * 1.52, 0.75, gz + dz)
            pts = [base, v3(s * 1.7, 1.55, gz + dz), v3(s * 1.76, 2.35, gz + dz), v3(s * 1.55, 3.25, gz + dz * 0.8), v3(s * 1.05, 4.02 * k + 0.1, gz + dz * 0.6), v3(s * 0.42, 4.5 * k, gz + dz * 0.5), v3(-s * 0.16, 4.66 * k, gz + dz * 0.5 + s * 0.05)]
            P = []
            for i in range(len(pts) - 1):                          # drawn finer, so that it bends
                p0, p1, p2, p3 = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
                for q in range(4):
                    t = q / 4
                    P.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
            P.append(pts[-1])
            m = len(P)
            rad = [0.135 * (1.0 - 0.52 * (i / (m - 1)) ** 1.4) * (1 + 0.05 * math.sin(i * 1.7 + s)) * k for i in range(m)]
            cols = [shade(mix(hexc('#b7ab8e'), BONE, min(1, i / 7)), tone * (0.95 + 0.07 * math.sin(i * 2.3 + s * 2))) for i in range(m)]
            tube(solid, P, rad, 12, cols, [Z0] * m, squash=[(1.0, 0.66)] * m, start_normal=v3(1, 0, 0))
    for y, r in ((4.52, 0.14), (4.2, 0.14)):
        coil_round(solid, v3(0.04, y - 0.02, gz + 0.02 + (4.52 - y) * 0.7), r * 0.8, 5, 0.016, seg=14, sides=4, M=rot_z(math.pi / 2))
    for s in (-1, 1):
        for k in range(5):
            a = k * 1.35 + s
            sphere(solid, v3(s * 1.52 + math.cos(a) * 0.24, 1.36 + 0.02 * (k % 2), gz + 0.2 + math.sin(a) * 0.36), 0.12 - 0.012 * k, shade(hexc('#a59c8c'), 0.86 + 0.06 * k), 9, squash=(1.2, 0.66, 1))
        rope(solid, v3(s * 0.5, 4.42, gz + 0.02), v3(s * 0.52, 4.03, gz + 0.02), 0, 0.011, 4, 5)
    box(wood, v3(0, 3.84, gz + 0.02), (0.74, 0.21, 0.024), shade(WARM, 1.25), ch=0.014)          # the board with the name
    for s in (-1, 1):
        torus(solid, v3(s * 0.52, 4.025, gz + 0.02), 0.022, 0.006, IRON, 10, 4, M=rot_x(math.pi / 2))
        for i in range(3):                                         # shells on strings at its ends
            x, L = s * (0.86 + 0.13 * i), (0.5, 0.72, 0.42)[i]
            top = v3(x, 4.52 - 0.42 * abs(x) ** 1.6, gz + 0.02)
            rope(solid, top, top - UP * (L + 0.1), 0, 0.005, 3, 4)
            for k in range(3):
                q = top - UP * (0.16 + k * L / 3)
                lathe(solid, [(0.0, -0.032), (0.024, -0.012), (0.03, 0.01), (0.015, 0.032), (0.0, 0.036)], 9, mix(hexc('#f6e2d0'), hexc('#e3a48c'), rng.random()), at=tuple(q))
    emit('mirrorWalk', 'solid', 0, solid, **HARD); emit('mirrorWalk', 'tri-wood', 0, wood, **HARD); emit('mirrorWalk', 'glow', 0, glow)


# ------------------------------------------------------------------ the tide clock
R = 0.62


def clock(emit):
    """The dial stands towards +z and -z; its middle is 2.3 over the sand. The hand is a model of its own (tideHand)."""
    rng = random.Random(82)
    wood, solid = MB(), MB()
    pole(wood, v3(0, -0.9, 0), v3(0, 3.18, 0), 0.105, SILVER, 0.085, 13, 0.004, 1.0, 9)
    lathe(wood, [(0.1, 0.0), (0.125, 0.03), (0.11, 0.07), (0.05, 0.12), (0.0, 0.13)], 14, shade(SILVER, 0.9), at=(0, 3.16, 0))
    c = v3(0, 2.3, 0)
    N = 96
    sea, deep, sand, wet = hexc('#7fc4cf'), hexc('#2f7f9e'), hexc('#f0d9a8'), hexc('#d9b77c')
    for side in (1, -1):
        z = side * 0.135
        # a drum of oak behind it, a rim of brass
        torus(solid, c + v3(0, 0, z), R + 0.012, 0.026, BRASS, 60, 8, M=rot_x(math.pi / 2))
        rows = []
        for r in (0.0, 0.3, 0.44, R):
            row = []
            for i in range(N):
                a = math.tau * i / N                               # clockwise from the top as seen from this side
                h = 12 * i / N
                low = 2.5 <= h <= 9.5
                col = mix(wet, sand, r / R) if low else mix(deep, sea, r / R)
                row.append(solid.add(c + v3(math.sin(a) * r * side, math.cos(a) * r, z), v3(0, 0, side), col))
            rows.append(row)
        for a_, b_ in zip(rows, rows[1:]):
            for i in range(N):
                j = (i + 1) % N
                q = (a_[i], b_[i], b_[j], a_[j])
                solid.quad(*q[::-1])                       # (turned round twice on the back: mirrored, and seen from behind)
        for i in range(24):                                        # the half hours
            a = math.tau * i / 24
            big = i % 4 == 0
            d = v3(math.sin(a) * side, math.cos(a), 0)
            M = np.column_stack([np.cross(d, v3(0, 0, 1)), d, v3(0, 0, 1)])
            box(solid, c + d * (R - (0.055 if big else 0.035)) + v3(0, 0, z + side * 0.003), (0.011 if big else 0.005, 0.045 if big else 0.024, 0.004), hexc('#3a4a52'), M=M, ch=0)
        # waves over the half with water, three ribs of sand over the other
        for k, (y, w) in enumerate(((0.33, 0.2), (0.4, 0.15))):
            pts = [c + v3((-w + 2 * w * i / 14) * side, y + 0.014 * math.sin(i * 1.35), z + side * 0.004) for i in range(15)]
            tube(solid, pts, [0.007] * 15, 4, [hexc('#f3f8f6')] * 15, [Z0] * 15)
        for k in range(3):
            w = 0.25 - 0.06 * k
            pts = [c + v3((-w + 2 * w * i / 10) * side, -0.36 - 0.045 * k + 0.012 * math.cos(i * math.pi / 5), z + side * 0.004) for i in range(11)]
            tube(solid, pts, [0.006] * 11, 4, [hexc('#a9814a')] * 11, [Z0] * 11)
        cylinder(solid, c + v3(0, 0, z - side * 0.01), c + v3(0, 0, z + side * 0.05), 0.03, 0.022, 12, BRASS)
    for k in range(24):
        a = math.tau * (k + 0.5) / 24
        box(wood, c + v3(math.cos(a) * (R - 0.02), math.sin(a) * (R - 0.02), 0), (0.018, math.pi * R / 24 + 0.002, 0.134), shade(OAK, rng.uniform(0.95, 1.15)), M=rot_z(a), ch=0.004)
    # a small roof over it, and the board underneath that says what it shows
    for s in (-1, 1):
        for k in range(3):
            t = 0.16 + 0.27 * k
            box(wood, v3(s * t, 3.2 - 0.36 * t - 0.012 * k, 0), (0.17, 0.013, 0.25), shade(SILVER, 0.8 + 0.08 * ((k + (s > 0)) % 2)), M=rot_z(-s * 0.35), ch=0.004)
    for z in (-1, 1):
        box(wood, v3(0, 1.36, z * 0.1), (0.52, 0.15, 0.016), shade(WARM, 1.22), ch=0.01)
        for s in (-1, 1):
            bolt(solid, v3(s * 0.45, 1.36, z * 0.116), v3(0, 0, z), 0.012)
    for k in range(6):
        a = k * 1.1
        sphere(solid, v3(math.cos(a) * 0.23, 0.02, math.sin(a) * 0.23), 0.11 - 0.01 * (k % 3), shade(hexc('#a59c8c'), 0.85 + 0.05 * k), 9, squash=(1.2, 0.7, 1))
    emit('tideClock', 'solid', 0, solid, **HARD); emit('tideClock', 'tri-wood', 0, wood, **HARD)
    hand = MB()                                                    # points up at the hour 0, faces +z
    tube(hand, [v3(0, -0.13, 0), v3(0, 0, 0), v3(0, 0.3, 0), v3(0, 0.4, 0)], [0.012, 0.016, 0.011, 0.008], 6, [hexc('#a8412f')] * 4, [Z0] * 4, squash=[(1, 0.5)] * 4)
    fish = [(0.0, 0.52), (0.034, 0.475), (0.04, 0.44), (0.022, 0.4), (0.008, 0.385), (0.034, 0.345), (0.0, 0.36)]
    for sg in (1, -1):
        ids = [hand.add(v3(x * q, y, sg * 0.005), v3(0, 0, sg), hexc('#c4513a')) for q in (1, -1) for x, y in fish]
        for q in (0, 7):
            for i in range(1, 6):
                t = (ids[q], ids[q + i], ids[q + i + 1])
                hand.tri(*(t if (sg > 0) != (q == 0) else t[::-1]))
    sphere(hand, v3(0, 0, 0.004), 0.034, BRASS, 12, squash=(1, 1, 0.5)); sphere(hand, v3(0, -0.14, 0), 0.02, hexc('#a8412f'), 10, squash=(1, 1, 0.4))
    emit('tideHand', 'solid', 0, hand, **HARD)


# ------------------------------------------------------------------ the hut
def hut(emit):
    rng = random.Random(83)
    wood, solid, straw, glow, glass = MB(), MB(), MB(), MB(), MB()
    F = lambda x, y, z: v3(x, FL + y, z)
    js = (-HX + 0.2, -1.5, 0.0, 1.5, HX - 0.2)
    boards(wood, solid, rng, -HX, HX, -HZ, HZ, FL, cut=True, joists=js)
    for x in js:
        beam(wood, v3(x, FL - 0.125, -HZ + 0.03), v3(x, FL - 0.125, HZ - 0.03), 0.045, 0.07, OAK, ch=0.01)
        for z in (-HZ + 0.25, 0, HZ - 0.25):
            box(wood, v3(x, -0.12, z), (0.07, 0.3, 0.07), OAK2, ch=0.01)
    for a, b in (((-HX, -HZ), (HX, -HZ)), ((-HX, HZ), (HX, HZ)), ((-HX, -HZ), (-HX, HZ)), ((HX, -HZ), (HX, HZ))):
        beam(wood, v3(a[0], FL - 0.085, a[1]), v3(b[0], FL - 0.085, b[1]), 0.016, 0.075, OAK2, ch=0.006)
    eave, ridge, EX, EZ, RX = 2.62, 4.0, HX + 0.62, HZ + 0.62, 1.25
    qx, qz = HX - 0.17, HZ - 0.17
    at_z = lambda z: ridge - (ridge - eave) * abs(z) / EZ
    at_x = lambda x: ridge - (ridge - eave) * max(0.0, abs(x) - RX) / (EX - RX)
    y_pl = min(at_z(qz), at_x(qx)) - 0.17
    for x in (-qx, 0.0, qx):                                       # six trunks of driftwood
        for z in (-qz, qz):
            if x == 0.0 and z > 0:
                continue                                           # nothing stands in the view
            pole(wood, v3(x, -0.6, z), v3(x, y_pl, z), 0.092, SILVER, 0.074, 11, 0.006, x + z * 3, 6)
            coil_round(solid, v3(x, y_pl - 0.12, z), 0.085, 5, 0.012, seg=12, sides=4)
            for s in (-1, 1):
                if abs(x + s * 0.5) < qx + 0.1:
                    pole(wood, v3(x, y_pl - 0.6, z), v3(x + s * 0.5, y_pl - 0.03, z), 0.032, shade(SILVER, 0.92), 0.028, 7, 0.01, x + s, 3)
    for z in (-qz, qz):
        pole(wood, v3(-qx - 0.4, y_pl, z), v3(qx + 0.4, y_pl, z), 0.07, shade(SILVER, 0.95), 0.062, 10, 0.004, z, 8)
    for x in (-qx, 0.0, qx):
        pole(wood, v3(x, y_pl + 0.09, -qz - 0.38), v3(x, y_pl + 0.09, qz + 0.38), 0.058, shade(SILVER, 0.92), 0.052, 9, 0.004, x, 6)
        pole(wood, v3(min(RX, max(-RX, x)), y_pl + 0.1, 0), v3(min(RX, max(-RX, x)), ridge - 0.12, 0), 0.045, shade(SILVER, 0.9), 0.04, 9, 0.003, x + 2, 3)
    pole(wood, v3(-RX - 0.12, ridge - 0.09, 0), v3(RX + 0.12, ridge - 0.09, 0), 0.06, shade(SILVER, 0.9), 0.055, 10, 0.004, 3.3, 5)
    # the thatch, hipped: two long slopes and two ends
    for sg in (1, -1):
        d = v3(0, eave - ridge, sg * EZ)
        run = float(np.linalg.norm(d))
        thatch(straw, wood, rng, v3(0, ridge + 0.02, 0), d, v3(1, 0, 0), lambda s, r=run: RX + 0.05 + (EX - RX) * max(0, s) / r, 6, 0.15, (-0.8, -0.4, 0.0, 0.4, 0.8))
        d = v3(sg * (EX - RX), eave - ridge, 0)
        run = float(np.linalg.norm(d))
        thatch(straw, wood, rng, v3(sg * RX, ridge + 0.02, 0), d, v3(0, 0, 1), lambda s, r=run: 0.06 + EZ * max(0, s) / r, 6, 0.15, (-0.7, 0.0, 0.7))
        for sz in (1, -1):                                         # rolls of straw over the hips
            a, b = v3(sg * RX, ridge + 0.17, 0), v3(sg * (EX - 0.03), eave + 0.17, sz * (EZ - 0.03))
            m = 9
            tube(straw, [a + (b - a) * i / m for i in range(m + 1)], [0.105 + 0.012 * (i % 2) for i in range(m + 1)], 9, [shade(WHITE, 0.78 + 0.12 * (i % 2)) for i in range(m + 1)], [Z0] * (m + 1))
            for i in range(1, m):
                p = a + (b - a) * i / m
                torus(solid, p, 0.118, 0.008, shade(ROPE, 0.85), 12, 4, M=np.column_stack([norm(np.cross(b - a, UP)), norm(b - a), np.cross(norm(np.cross(b - a, UP)), norm(b - a))]))
    n = 9                                                          # the ridge
    for i in range(n):
        x = -RX - 0.2 + (2 * RX + 0.4) * (i + 0.5) / n
        for sg in (1, -1):
            box(straw, v3(x, ridge + 0.16, sg * 0.16), ((RX + 0.2) / n + 0.02, 0.05, 0.23), shade(WHITE, rng.uniform(0.74, 0.92)), M=rot_x(sg * 0.62), ch=0.02)
    for i in range(4):
        x = -RX + 2 * RX * i / 3
        for sg in (1, -1):
            bamboo(wood, v3(x - sg * 0.1, ridge + 0.42, -sg * 0.12), v3(x + sg * 0.06, ridge + 0.04, sg * 0.4), 0.019, 0.9, 0.22)
        coil_round(solid, v3(x, ridge + 0.27, 0), 0.03, 3, 0.009, seg=8, sides=4, M=rot_x(math.pi / 2))
    # a lamp over the table: a glass float in its net (its light is in MirrorBeach.ts)
    rope(solid, v3(0, y_pl + 0.06, 0.62), F(0, 2.44, 0.62), 0, 0.006, 3, 5)
    c = F(0, 2.3, 0.62)
    lathe(glow, [(0.0, -0.13), (0.07, -0.12), (0.115, -0.06), (0.125, 0.0), (0.112, 0.07), (0.06, 0.125)], 18, hexc('#ffd79a'), at=tuple(c), cols=[hexc('#f0b060'), hexc('#f7c77e'), hexc('#ffdca0'), hexc('#ffe8b8'), hexc('#fbd290'), hexc('#eeb468')])
    for j in range(9):
        a = math.tau * j / 9
        pts = [c + v3(math.cos(a + q * 0.35) * r, y, math.sin(a + q * 0.35) * r) for q, (r, y) in enumerate(((0.014, -0.138), (0.112, -0.075), (0.131, 0.0), (0.116, 0.078), (0.024, 0.155)))]
        tube(solid, pts, [0.005] * 5, 4, [shade(ROPE, 0.9)] * 5, [Z0] * 5, cap=False)
    # ---- the back towards the palms: canes as high as the chest, a shelf on top
    zb = -qz
    m = 58
    for k in range(m):
        x = -qx + 0.1 + (2 * qx - 0.2) * k / (m - 1)
        bamboo(wood, F(x, 0.02, zb), F(x, 1.12 + 0.015 * math.sin(k * 2.1), zb), 0.0235, rng.uniform(0.82, 1.06), 0.3)
    for y in (0.22, 0.95):
        bamboo(wood, F(-qx, y, zb + 0.035), F(qx, y, zb + 0.035), 0.02, 0.9, 0.4)
    box(wood, F(0, 1.15, zb + 0.02), (qx + 0.02, 0.016, 0.11), shade(WARM, 1.08), ch=0.006)
    # ---- the end by the way in (-x): tools. A board with pegs, three long rakes, hats; under it a rack with buckets
    xl = -qx
    for y in (0.62, 1.52):
        beam(wood, F(xl, y, -qz), F(xl, y, 0.05), 0.022, 0.045, OAK, ch=0.006)
    pole(wood, F(xl, 0, 0.05), F(xl, 1.72, 0.05), 0.045, SILVER, 0.04, 9, 0.003, 4, 4)
    for i, z in enumerate((-1.45, -0.98, -0.5)):                   # rakes, their teeth up
        cylinder(wood, F(xl + 0.07, 0.03, z), F(xl + 0.05, 1.72, z), 0.015, 0.013, 8, shade(WARM, (1.0, 0.86, 1.1)[i]))
        box(wood, F(xl + 0.05, 1.72, z), (0.018, 0.02, 0.155), OAK, ch=0.004)
        for k in range(7):
            q = F(xl + 0.05, 1.72, z - 0.135 + 0.045 * k)
            tube(solid, [q, q + v3(0.045, 0.012, 0), q + v3(0.085, -0.02, 0)], [0.0055, 0.005, 0.002], 5, [IRON] * 3, [Z0] * 3)
        for y in (0.62, 1.52):
            cylinder(wood, F(xl + 0.02, y, z - 0.03), F(xl + 0.1, y + 0.012, z - 0.03), 0.008, 0.007, 6, OAK)
    for z, y in ((-1.2, 1.86), ):                                  # a straw hat on the plate
        M = rot_z(-1.2)
        prof = [(0.21, 0.0), (0.115, 0.018), (0.108, 0.085), (0.07, 0.115), (0.0, 0.12)]
        for (r0, h0), (r1, h1), c in zip(prof, prof[1:], (0.92, 0.6, 1.0, 1.04)):
            A_, B_ = [], []
            for i in range(24):
                a = math.tau * i / 24
                nn = norm(M @ v3(math.cos(a) * 0.5, 1, math.sin(a) * 0.5))
                A_.append(solid.add(F(xl + 0.06, y, z) + M @ v3(math.cos(a) * r0, h0, math.sin(a) * r0), nn, shade(hexc('#e2cd96') if c > 0.7 else hexc('#a8412f'), max(c, 0.9))))
                B_.append(solid.add(F(xl + 0.06, y, z) + M @ v3(math.cos(a) * r1, h1, math.sin(a) * r1), nn, shade(hexc('#e2cd96') if c > 0.7 else hexc('#a8412f'), max(c, 0.9))))
            for i in range(24):
                j = (i + 1) % 24
                solid.quad(A_[i], B_[i], B_[j], A_[j])
                solid.quad(A_[j], B_[j], B_[i], A_[i])
    # the low rack: buckets (the front one is the game's own, BUCKET in plan.ts), little rakes in a basket, a big jar of salt
    for z in (-1.62, -0.35):
        for x in (xl + 0.16, xl + 0.56):
            beam(wood, F(x, 0, z), F(x, 0.42, z), 0.024, 0.024, OAK, ch=0.006)
    for k in range(3):
        box(wood, F(xl + 0.22 + 0.14 * k, 0.435, -0.985), (0.066, 0.016, 0.72), shade(WARM, 0.98 + 0.08 * (k % 2)), ch=0.006)
    for z, n_ in ((-1.42, 2),):
        for k in range(n_):
            bucket(solid, F(xl + 0.36, 0.452 + 0.05 * k, z), bail=False, col=(hexc('#d9e6e2'), hexc('#f1d9a4'))[k])
    woven(solid, F(xl + 0.36, 0.452, -1.02), [(0.085, 0.0), (0.11, 0.06), (0.118, 0.11)], 18, 0.008)
    for k in range(3):
        a = 1.0 + k * 1.3
        q = F(xl + 0.36 + 0.03 * math.cos(a), 0.5, -1.02 + 0.03 * math.sin(a))
        e = q + v3(0.07 * math.cos(a), 0.2, 0.07 * math.sin(a))
        cylinder(wood, q, e, 0.012, 0.014, 7, shade(WARM, 0.9 + 0.1 * k)); sphere(wood, e, 0.016, shade(WARM, 0.9 + 0.1 * k), 7)
    lathe(solid, [(0.0, 0.002), (0.1, 0.004), (0.14, 0.08), (0.145, 0.17), (0.11, 0.25), (0.085, 0.27), (0.095, 0.29), (0.0, 0.29)], 22, hexc('#8a6a4c'), at=tuple(F(xl + 0.36, 0.0, -0.75)), cols=[shade(hexc('#7a5a42'), f) for f in (0.7, 0.8, 1.0, 1.1, 1.2, 1.0, 1.15, 1.1)])
    box(solid, F(xl + 0.36, 0.17, -0.606), (0.052, 0.036, 0.002), hexc('#efe3c4'), ch=0)
    # ---- the end with the stove (+x): a hearth of clay on a slab of stone (the pot is the game's own, STOVE in plan.ts)
    sx, sz = 2.2, -1.18
    box(solid, F(sx, 0.03, sz - 0.02), (0.56, 0.03, 0.52), hexc('#9b9384'), ch=0.012)
    prof = [(0.36, 0.06), (0.39, 0.1), (0.385, 0.58), (0.36, 0.665), (0.33, 0.7), (0.225, 0.705), (0.21, 0.67), (0.2, 0.3), (0.0, 0.28)]
    cl = hexc('#b9794f')
    seg = 40
    rows = []
    for r, y in prof:
        row = []
        for i in range(seg):
            a = math.tau * i / seg
            rr = r * (1 + 0.012 * math.sin(a * 5 + y * 9))
            n_ = norm(v3(math.cos(a), 0.25 if y < 0.5 else 1.2, math.sin(a))) if r > 0.22 else norm(v3(-math.cos(a), 0.3, -math.sin(a)))
            soot = 0.45 if (r < 0.24) else 1.0
            row.append(solid.add(F(sx + math.cos(a) * rr, y, sz + math.sin(a) * rr), n_, shade(cl, soot * (0.95 + 0.08 * math.sin(a * 3 + y * 6)))))
        rows.append(row)
    for a_, b_ in zip(rows, rows[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            solid.quad(a_[i], b_[i], b_[j], a_[j])
    # its mouth, towards the sea side, with a sill and wood in it
    for k in range(9):
        t = math.pi * k / 8
        p = F(sx + math.cos(t) * 0.125, 0.12 + 0.16 * math.sin(t) + 0.03, sz + 0.385)
        sphere(solid, p, 0.034, shade(cl, 0.8 + 0.06 * (k % 2)), 8, squash=(1, 1, 0.8))
    box(solid, F(sx, 0.17, sz + 0.375), (0.1, 0.09, 0.02), (0.05, 0.035, 0.03), ch=0)
    for k in range(3):
        cylinder(wood, F(sx - 0.05 + 0.05 * k, 0.12 + 0.02 * (k % 2), sz + 0.33), F(sx - 0.08 + 0.09 * k, 0.1, sz + 0.62), 0.021, 0.024, 7, shade(OAK2, 0.8 + 0.12 * k))
    for i in range(14):                                            # firewood along the wall
        x, y = sx + 0.02 - 0.09 * (i % 5) - 0.5, 0.06 + 0.085 * (i // 5)
        cylinder(wood, F(x + 0.02 * rng.uniform(-1, 1), y, zb + 0.09), F(x + 0.02 * rng.uniform(-1, 1), y, zb + 0.5), 0.042, 0.04, 8, shade(OAK, rng.uniform(0.75, 1.1)))
    # beside it a chopping block with a ladle and bowls
    bx = 2.55
    lathe(wood, [(0.0, 0.0), (0.19, 0.0), (0.18, 0.3), (0.185, 0.56), (0.0, 0.57)], 18, OAK, at=tuple(F(bx, 0, 0.12)), cols=[shade(OAK, f) for f in (0.7, 0.8, 0.95, 1.0, 1.35)])
    for k in range(3):
        bowl(solid, F(bx, 0.572 + 0.022 * k, 0.12), 0.085)
    # ---- the long table, and a bench behind it, both looking at the sea (SEATS and TABLE in plan.ts)
    tz, tx0, tx1 = 0.98, -1.55, 1.35
    for x in (tx0 + 0.22, tx1 - 0.22):
        for s in (-1, 1):
            pole(wood, F(x - s * 0.0, 0.0, tz + s * 0.27), F(x, 0.7, tz - s * 0.14), 0.036, OLD, 0.032, 8, 0.004, x + s, 3)
        beam(wood, F(x, 0.69, tz - 0.27), F(x, 0.69, tz + 0.27), 0.028, 0.03, OAK, ch=0.006)
    beam(wood, F(tx0 + 0.22, 0.35, tz), F(tx1 - 0.22, 0.35, tz), 0.02, 0.03, OAK2, ch=0.005)
    for k in range(4):
        box(wood, F((tx0 + tx1) / 2, 0.735, tz - 0.225 + 0.15 * k), ((tx1 - tx0) / 2 + rng.uniform(-0.02, 0.02), 0.02, 0.0725), shade(SILVER, 0.92 + 0.09 * (k % 2)), ch=0.007)
    hz = 0.34
    for x in (tx0 + 0.3, tx1 - 0.3):
        for s in (-1, 1):
            pole(wood, F(x, 0, hz + s * 0.15), F(x, 0.4, hz + s * 0.1), 0.032, OLD, 0.03, 8, 0.004, x + s, 3)
    for s in (-1, 1):
        box(wood, F((tx0 + tx1) / 2, 0.42, hz + s * 0.085), ((tx1 - tx0) / 2 - 0.06, 0.02, 0.08), shade(SILVER, 0.98 + 0.05 * s), ch=0.008)
    # on the table: a jug with a sprig, sauce dishes, chopsticks in a tube
    J = F(tx0 + 0.32, 0.755, tz + 0.1)
    lathe(glass, [(0.0, 0.002), (0.05, 0.004), (0.062, 0.05), (0.03, 0.12), (0.026, 0.17), (0.034, 0.18)], 14, hexc('#8fc4bd'), at=tuple(J))
    for k in range(5):
        a = k * 1.3
        e = J + v3(0.09 * math.cos(a), 0.34 + 0.02 * k, 0.09 * math.sin(a))
        tube(solid, [J + UP * 0.12, J + UP * 0.22 + (e - J) * 0.2, e], [0.004, 0.003, 0.002], 4, [hexc('#6f8a4a')] * 3, [Z0] * 3)
        for q in range(6):
            b = q * 2.4
            sphere(solid, e + v3(0.016 * math.cos(b), 0.014 - 0.011 * q, 0.016 * math.sin(b)), 0.0085, hexc('#a99bd0') if q % 2 else hexc('#c7bde6'), 6)
    T = F(tx1 - 0.2, 0.755, tz + 0.12)
    lathe(wood, [(0.0, 0.0), (0.034, 0.0), (0.034, 0.12), (0.028, 0.12), (0.026, 0.02), (0.0, 0.02)], 12, BAMBOO, at=tuple(T))
    for k in range(7):
        a = k * 0.9
        cylinder(wood, T + v3(0.01 * math.cos(a), 0.02, 0.01 * math.sin(a)), T + v3(0.026 * math.cos(a), 0.215, 0.026 * math.sin(a)), 0.0035, 0.003, 4, shade(hexc('#7a4a2c'), 0.9 + 0.1 * (k % 3)))
    for k in range(2):
        lathe(solid, [(0.0, 0.0), (0.024, 0.002), (0.038, 0.014), (0.035, 0.014), (0.022, 0.007), (0.0, 0.006)], 14, CREAM, at=tuple(F(-0.65 + 1.05 * k, 0.755, tz + 0.1)), cols=[CREAM, CREAM, BLUE, CREAM, hexc('#5a2a1a'), hexc('#5a2a1a')])
    # under the eave on the sea side: floats and shells on strings, a drying net between two posts at the back
    for i, x in enumerate((-2.45, -2.25, -2.02, 2.05, 2.27, 2.47)):
        L_ = (0.4, 0.62, 0.34, 0.32, 0.58, 0.44)[i]
        q = v3(x, y_pl - 0.06, qz)
        rope(solid, q, q - UP * L_, 0, 0.005, 2, 4)
        for k in range(3):
            y = 0.1 + k * (L_ - 0.08) / 2.4
            if (i + k) % 3 == 0:
                sphere(glass, q - UP * y, 0.046, (hexc('#4f9b90'), hexc('#5a86b0'))[i % 2], 12); torus(solid, q - UP * y, 0.048, 0.005, ROPE, 14, 4)
            else:
                lathe(solid, [(0.0, -0.03), (0.022, -0.012), (0.028, 0.008), (0.014, 0.03), (0.0, 0.034)], 9, mix(hexc('#f3dcc8'), hexc('#e0a08a'), rng.random()), at=tuple(q - UP * y))
    # two steps down to the sand on the sea side, and one at the back corner
    for (x, w_) in ((0.0, 1.1),):
        box(wood, v3(x, 0.17, HZ + 0.2), (w_, 0.022, 0.18), shade(WARM, 1.0), ch=0.008)
        for s in (-1, 1):
            beam(wood, v3(x + s * (w_ - 0.08), 0.24, HZ + 0.02), v3(x + s * (w_ - 0.08), 0.06, HZ + 0.36), 0.022, 0.06, OAK, ch=0.006)
    emit('clamHut', 'solid', 0, solid, **HARD); emit('clamHut', 'tri-wood', 0, wood, **HARD); emit('clamHut', 'tri-thatch', 0, straw, **HARD)
    emit('clamHut', 'solid-deco', 0, glass); emit('clamHut', 'glow', 0, glow)


def bowl(solid, c, r):
    lathe(solid, [(0.0, 0.0), (r * 0.45, 0.0), (r * 0.5, 0.008), (r * 0.86, r * 0.42), (r, r * 0.66), (r * 0.96, r * 0.66), (r * 0.82, r * 0.42), (r * 0.42, 0.014), (0.0, 0.012)], 22, CREAM, at=tuple(c), cols=[CREAM, CREAM, CREAM, BLUE, CREAM, BLUE, CREAM, CREAM, CREAM])


def bucket(mb, c, bail=True, col=None):
    """An enamelled pail, 0.21 high, its bail standing up."""
    col = hexc('#f2ede0') if col is None else col
    lathe(mb, [(0.0, 0.004), (0.088, 0.004), (0.094, 0.0), (0.098, 0.012), (0.128, 0.2), (0.134, 0.206), (0.134, 0.214), (0.125, 0.212), (0.094, 0.02), (0.0, 0.016)], 26, col, at=tuple(c),
          cols=[col, col, BLUE, col, col, BLUE, BLUE, shade(col, 0.95), shade(col, 0.8), shade(col, 0.8)])
    for s in (-1, 1):
        box(mb, np.array(c) + v3(s * 0.134, 0.185, 0), (0.006, 0.018, 0.014), BLUE, ch=0.002)
    if bail:
        pts = [np.array(c) + v3(0.138 * math.cos(math.pi * i / 14), 0.19 + 0.17 * math.sin(math.pi * i / 14), 0) for i in range(15)]
        tube(mb, pts, [0.0035] * 15, 5, [IRON] * 15, [Z0] * 15)
        cylinder(mb, np.array(c) + v3(-0.042, 0.36, 0), np.array(c) + v3(0.042, 0.36, 0), 0.012, 0.012, 9, hexc('#b07a45'))


# ------------------------------------------------------------------ what is left of the old pier
def pier(emit):
    rng = random.Random(84)
    wood, solid = MB(), MB()
    tops = {}
    for k in range(9):
        z = -9.0 + 2.35 * k
        bend = 0.028 * (z + 9) ** 1.55
        for s in (-1, 1):
            if (k, s) in ((3, 1), (6, -1), (7, -1)):
                continue
            h = max(0.35, 1.75 - 0.06 * k + rng.uniform(-0.55, 0.22) - (0.7 if (k, s) in ((5, 1), (2, -1)) else 0))
            lean = v3(rng.uniform(-0.07, 0.07), 0, rng.uniform(-0.06, 0.06)) * h
            x = -bend + s * 0.95
            r = rng.uniform(0.095, 0.125)
            ys = [y for y in (-0.8, 0.08, 0.24, 0.36, 0.5, 0.9) if y < h - 0.1] + [h - 0.05, h]
            tube(wood, [v3(x, y, z) + lean * max(0, y / h) for y in ys], [r * (1.05 - 0.05 * max(0, y) / h - (0.35 if i == len(ys) - 1 else 0)) for i, y in enumerate(ys)], 12,
                 [shade(mix(SALT, hexc('#5f7a48'), 0.5) if y < 0.3 else SALT if y < 0.42 else SILVER, rng.uniform(0.82, 1.02) * (0.72 if y < 0.42 else 1)) for y in ys], [Z0] * len(ys))
            tops[(k, s)] = v3(x, h, z) + lean
            for _ in range(16):
                a, y = rng.uniform(0, math.tau), rng.uniform(0.06, 0.38)
                sphere(solid, v3(x + math.cos(a) * r * 1.02, y, z + math.sin(a) * r * 1.02) + lean * (y / h), rng.uniform(0.01, 0.022), shade(hexc('#d8d2c4'), rng.uniform(0.75, 1.05)), 5)
            if rng.random() < 0.6:
                coil_round(solid, v3(x, h * 0.72, z) + lean * 0.72, r * 0.98, rng.randint(2, 4), 0.014, shade(ROPE, 0.75), seg=12, sides=4)
    for k in (0, 1, 4):                                            # beams that still lie across
        a, b = tops.get((k, -1)), tops.get((k, 1))
        if a is None or b is None:
            continue
        y = min(a[1], b[1]) - 0.13
        beam(wood, v3(a[0] - 0.22, y, a[2] + 0.12), v3(b[0] + 0.22, y + 0.02, b[2] + 0.12), 0.05, 0.075, shade(SILVER, 0.86), ch=0.012)
    a, b = tops[(0, 1)], tops[(1, 1)]
    y = min(a[1], b[1]) - 0.02
    beam(wood, v3(a[0] + 0.05, y, a[2] - 0.3), v3(b[0] + 0.03, y - 0.06, b[2] + 0.5), 0.055, 0.045, shade(SILVER, 0.95), ch=0.01)
    a, b = tops[(7, 1)], tops[(8, 1)]
    rope(solid, a - UP * 0.12, b - UP * 0.1, 0.3, 0.016, 12, 6, shade(ROPE, 0.8))
    a, b = tops[(8, 1)], tops[(8, -1)]
    rope(solid, a - UP * 0.1, b - UP * 0.14, 0.24, 0.016, 12, 6, shade(ROPE, 0.8))
    p = tops[(1, -1)]                                              # a last board hanging down into the water
    beam(wood, v3(p[0] + 0.1, p[1] - 0.18, p[2] + 0.1), v3(p[0] + 0.5, -0.05, p[2] + 1.7), 0.08, 0.022, shade(SILVER, 0.8), ch=0.008)
    emit('oldPier', 'solid', 0, solid, **HARD); emit('oldPier', 'tri-wood', 0, wood, **HARD)


# ------------------------------------------------------------------ small things
def valve(mb, c, M, s, tone, open_=0.0, inner=None):
    """One half of a clam: a domed fan with rings of growth, its hinge at the origin, opening along M's x; convex towards M's y."""
    rows = []
    N, K = 13, 6
    base = mix(hexc('#cdb58c'), hexc('#8b6a4c'), tone)
    for j in range(K + 1):
        t = j / K
        row = []
        for i in range(N + 1):
            a = -1.32 + 2.64 * i / N
            r = t * (1.0 - 0.1 * abs(a) ** 2)
            y = 0.36 * math.sin(math.pi * min(1, 0.12 + 0.88 * t)) * (1 - 0.25 * abs(a)) * (t > 0) + 0.0
            p = v3(r * math.cos(a) * 1.0, y * (1 - t ** 4) if t < 1 else 0.0, r * math.sin(a) * 1.08)
            nn = norm(v3(p[0] * 0.7 - 0.15, 0.9 - 0.4 * t, p[2] * 0.9))
            band = 0.78 if j % 2 else 1.08
            ray = 0.72 if math.sin(a * 9 + tone * 9) > 0.55 else 1.0
            row.append((c + M @ (p * s), M @ nn, shade(base, band * ray)))
        rows.append(row)
    for side in (1, -1):
        ids = [[mb.add(p - (0 if side > 0 else 1) * n * 0.0012, n * side, col if side > 0 else shade(hexc('#f4ead8') if inner is None else inner, 0.95)) for p, n, col in row] for row in rows]
        for a_, b_ in zip(ids, ids[1:]):
            for i in range(N):
                q = (a_[i], a_[i + 1], b_[i + 1], b_[i])
                mb.quad(*(q if side > 0 else q[::-1]))


def clam(mb, c, s, rng, gape=0.0, turn=0.0, roll=0.0, tone=None):
    tone = rng.random() if tone is None else tone
    B_ = rot_y(turn) @ rot_z(roll)
    valve(mb, np.array(c, float), B_ @ rot_z(gape / 2), s, tone); valve(mb, np.array(c, float), B_ @ rot_z(-gape / 2) @ np.diag([1.0, -1.0, 1.0]) @ np.diag([1, 1, -1.0]), s, tone)
    if gape > 0.4:                                                 # the cooked flesh
        sphere(mb, np.array(c) + B_ @ v3(s * 0.5, 0, 0), s * 0.26, hexc('#f0b45e'), 9, squash=(1.2, 0.7, 1.3)); sphere(mb, np.array(c) + B_ @ v3(s * 0.62, 0.01 * s, s * 0.12), s * 0.15, hexc('#e8894a'), 8)


def razor(mb, c, M, L=0.125, foot=0.0, gape=0.0):
    """A razor clam along M's y, its soft end up."""
    c = np.array(c, float)
    for side in (1, -1):
        rows = []
        K, N = 8, 6
        for j in range(K + 1):
            t = j / K
            row = []
            for i in range(N + 1):
                a = math.pi * i / N
                w = 0.0115 * (1 - 0.25 * abs(2 * t - 1) ** 5)
                p = v3(math.cos(a) * w, (t - 0.5) * L, side * math.sin(a) * 0.0068 + side * gape * 0.01 * (1 + math.cos(a)))
                n = norm(v3(math.cos(a) * 0.6, 0, side * (math.sin(a) + 0.25)))
                g = 0.82 + 0.26 * ((j + (i > 3)) % 2) * 0.6
                row.append(mb.add(c + M @ p, M @ n, shade(mix(hexc('#a68c56'), hexc('#d8c58e'), t), g)))
            rows.append(row)
        for a_, b_ in zip(rows, rows[1:]):
            for i in range(N):
                q = (a_[i], a_[i + 1], b_[i + 1], b_[i])
                mb.quad(*(q if side > 0 else q[::-1])); mb.quad(*(q[::-1] if side > 0 else q))
    soft = hexc('#f0dcc0') if gape == 0 else hexc('#f2cf9c')
    tube(mb, [c + M @ v3(0, L * 0.3, 0), c + M @ v3(0, L * 0.52, 0), c + M @ v3(0, L * (0.56 + 0.2 * foot), 0)], [0.006, 0.0075, 0.0052], 8, [soft, soft, shade(soft, 0.86)], [Z0] * 3)
    if foot:
        for s in (-1, 1):
            q = c + M @ v3(s * 0.003, L * (0.56 + 0.2 * foot), 0)
            tube(mb, [q, q + M @ v3(s * 0.003, 0.012, 0)], [0.0034, 0.0028], 6, [soft, hexc('#8a6a55')], [Z0] * 2)


def small(emit):
    rng = random.Random(85)
    b = MB(); bucket(b, v3(0, 0, 0)); emit('clamBucket', 'solid', 0, b, **HARD)
    h = MB()                                                       # what lies in it, 0.11 in radius, its foot at the origin
    for k in range(17):
        a, r = k * 2.4, 0.088 * math.sqrt((k + 0.4) / 17)
        clam(h, v3(math.cos(a) * r, 0.02 + 0.016 * (k % 3) + 0.02 * (1 - r / 0.09), math.sin(a) * r), rng.uniform(0.032, 0.04), rng, 0.05, rng.uniform(0, 6.28), rng.uniform(-0.6, 0.6))
    emit('clamHeap', 'solid', 0, h, sharp_angle=50)
    r_ = MB()
    for k in range(6):
        razor(r_, v3(-0.03 + 0.017 * k, 0.0 + 0.006 * (k % 2), 0.01 * (k % 3)), rot_z(0.5 - 0.09 * k) @ rot_x(-0.2 + 0.08 * k), 0.13)
    emit('razorHeap', 'solid', 0, r_, sharp_angle=50)
    c = MB(); clam(c, v3(-0.019, 0, 0), 0.04, rng, 0.04, 0, 0, 0.35); emit('clam', 'solid', 0, c, sharp_angle=50)
    z = MB(); razor(z, v3(0, 0, 0), np.eye(3), 0.125, 1.0); emit('razorClam', 'solid', 0, z, sharp_angle=50)
    k_ = MB(); clam(k_, v3(-0.019, 0, 0), 0.04, rng, 1.15, 0, 0, 0.35); emit('clamOpen', 'solid', 0, k_, sharp_angle=50)
    # the little rake: held at the origin, the handle along -z, the teeth ahead (+z) and down
    k = MB()
    tube(k, [v3(0, 0, -0.085), v3(0, 0, -0.03), v3(0, 0, 0.055)], [0.0135, 0.016, 0.012], 9, [hexc('#c4513a')] * 3, [Z0] * 3)
    tube(k, [v3(0, 0, 0.05), v3(0, 0.004, 0.15)], [0.005, 0.005], 6, [IRON] * 2, [Z0] * 2)
    for s in (-1, 0, 1):
        tube(k, [v3(0, 0.004, 0.14), v3(s * 0.028, 0.006, 0.18), v3(s * 0.034, -0.006, 0.225), v3(s * 0.034, -0.05, 0.245)], [0.0045, 0.0042, 0.004, 0.0018], 6, [shade(IRON, 1.4)] * 4, [Z0] * 4)
    emit('clamRake', 'solid', 0, k, **HARD)
    # the shaker of salt: a joint of bamboo with a pierced lid, held round its middle, the lid at +y
    j = MB()
    lathe(j, [(0.0, -0.075), (0.026, -0.075), (0.028, -0.068), (0.026, 0.0), (0.028, 0.05), (0.03, 0.054), (0.03, 0.068), (0.024, 0.076), (0.0, 0.078)], 16, BAMBOO, cols=[shade(BAMBOO, f) for f in (0.7, 0.8, 1.05, 1.0, 1.05)] + [hexc('#8a5a34')] * 4)
    for q in range(6):
        a = math.tau * q / 6
        sphere(j, v3(math.cos(a) * 0.013, 0.0765, math.sin(a) * 0.013), 0.0024, (0.06, 0.05, 0.04), 5)
    box(j, v3(0, -0.012, 0.0262), (0.014, 0.019, 0.0012), CREAM, ch=0)
    emit('saltShaker', 'solid', 0, j, **HARD)
    # a breathing hole: a low cone of sand, wet and dark, with two openings
    m = MB()
    N = 40
    rows = []
    wet = hexc('#c6ab80')
    def lump(a, r):                                                # slumped, never the same twice round
        return 1 + 0.07 * math.sin(a + 0.6) + 0.05 * math.sin(2 * a + 2.1) + 0.03 * math.sin(3 * a + 4.0) + 0.012 * math.sin(7 * a) * min(1, r / 0.05)
    prof = [(0.125, -0.02, 1.0), (0.108, -0.004, 1.0), (0.09, 0.005, 1.0), (0.07, 0.013, 1.01), (0.05, 0.021, 1.03), (0.034, 0.0265, 1.03), (0.023, 0.028, 0.98), (0.0155, 0.0245, 0.72), (0.011, 0.015, 0.36), (0.008, 0.002, 0.14), (0.0, 0.0, 0.1)]
    for q, (r, y, f) in enumerate(prof):
        b_, a_ = prof[max(0, q - 1)], prof[min(len(prof) - 1, q + 1)]
        dr, dy = a_[0] - b_[0], a_[1] - b_[1]
        row = []
        for i in range(N):
            a = math.tau * i / N
            row.append(m.add(v3(math.cos(a) * r * lump(a, r), y, math.sin(a) * r * lump(a, r)), norm(v3(math.cos(a) * dy, -dr, math.sin(a) * dy)), shade(wet, f * (1 + 0.03 * math.sin(5 * a + q)))))
        rows.append(row)
    for a_, b_ in zip(rows, rows[1:]):
        for i in range(N):
            q = (i + 1) % N
            m.quad(a_[i], b_[i], b_[q], a_[q])
    emit('sandHole', 'solid', 0, m, sharp_angle=80)
    # the pot, its lid, and what comes out of it
    p = MB()
    iron = hexc('#3a3a3d')
    lathe(p, [(0.0, 0.0), (0.12, 0.004), (0.2, 0.05), (0.235, 0.12), (0.238, 0.175), (0.25, 0.18), (0.25, 0.188), (0.228, 0.186), (0.222, 0.12), (0.18, 0.055), (0.0, 0.03)], 32, iron, cols=[shade(iron, f) for f in (0.8, 0.8, 0.9, 1.0, 1.1, 1.3, 1.3, 1.1, 1.0, 0.9, 0.8)])
    for s in (-1, 1):
        tube(p, [v3(s * 0.235, 0.15, -0.05), v3(s * 0.285, 0.165, -0.035), v3(s * 0.285, 0.165, 0.035), v3(s * 0.235, 0.15, 0.05)], [0.011] * 4, 7, [shade(iron, 1.2)] * 4, [Z0] * 4)
    emit('clamPot', 'solid', 0, p, sharp_angle=50)
    s_ = MB()                                                      # broth with open clams in it
    lathe(s_, [(0.215, 0.0), (0.12, 0.006), (0.0, 0.006)], 26, hexc('#e9dcae'), cols=[hexc('#cfc08c'), hexc('#efe3bb'), hexc('#efe3bb')])
    for q in range(13):
        a, r = q * 2.4, 0.18 * math.sqrt((q + 0.4) / 13)
        clam(s_, v3(math.cos(a) * r, 0.004 + 0.006 * (q % 2), math.sin(a) * r), 0.038, rng, 0.9, rng.uniform(0, 6.28), rng.uniform(-0.3, 0.3))
    for q in range(5):
        a = q * 1.9 + 0.5
        razor(s_, v3(math.cos(a) * 0.1, 0.016, math.sin(a) * 0.1), rot_y(q * 1.3) @ rot_z(math.pi / 2 - 0.12), 0.12, 0, 0.8)
    for q in range(16):
        a, r = q * 2.1, 0.19 * math.sqrt((q + 0.5) / 16)
        cylinder(s_, v3(math.cos(a) * r, 0.018, math.sin(a) * r), v3(math.cos(a) * r + 0.004, 0.022, math.sin(a) * r + 0.012), 0.004, 0.004, 5, hexc('#5fa044') if q % 4 else hexc('#d8452f'))
    emit('clamSoup', 'solid', 0, s_, sharp_angle=50)
    l_ = MB()
    LIDW = hexc('#a5764a')
    lathe(l_, [(0.245, 0.0), (0.24, 0.012), (0.13, 0.045), (0.03, 0.055), (0.0, 0.055)], 32, LIDW, cols=[shade(LIDW, f) for f in (0.8, 1.0, 1.12, 1.05, 1.0)]); lathe(l_, [(0.0, -0.004), (0.24, -0.004), (0.245, 0.0)][::1], 32, shade(LIDW, 0.7))
    lathe(l_, [(0.02, 0.054), (0.018, 0.07), (0.032, 0.084), (0.03, 0.1), (0.0, 0.106)], 14, shade(LIDW, 0.7))
    emit('clamLid', 'solid', 0, l_, **HARD)
    d = MB(); bowl(d, v3(0, 0, 0), 0.1)
    lathe(d, [(0.082, 0.045), (0.0, 0.047)], 20, hexc('#e9dcae'))
    emit('clamDish', 'solid', 0, d, sharp_angle=50)
    e = MB()                                                       # one empty half of a shell
    valve(e, v3(-0.019, 0, 0), np.diag([1.0, -1.0, 1.0]) @ np.diag([1, 1, -1.0]), 0.04, 0.4); emit('clamShell', 'solid', 0, e, sharp_angle=50)


def build_wood_mirror(emit):
    walk(emit); clock(emit); hut(emit); pier(emit); small(emit)
