"""What stands on and beside 林中湖 and is walked, sat or ridden on: the jetty 映月渡, the plank bridge over the brook and the
water slide 飞花滑道. In woodwork.glb.

The game relies on (src/world/Lake.ts, src/world/Landmarks.ts, src/game/play/Lake.ts):
  lakeJetty    origin at (JETTY.x, shore), y = 0 the water, deck at y = 0.55; the walk towards -Z, 7 m, then the platform;
               lanterns at (-2.2, 2.38, -10.5) and (2.2, 2.38, -7.12); the lotus lanterns taken from the basket at the edge
  brookBridge  4.6 m along Z, climbing 0.8 m from +Z to -Z, y = 0 at the middle of the deck
  waterSlide   SLIDE and BORE repeat src/world/Lake.ts, HELD the height of the ground there: change them together
"""
import math
import random

import numpy as np
from forest_lake import CANE, CANE_GREEN, CANE_OLD, cane, paper, petal, tie
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_tower import beam
from skit import IRON, ROPE, WARM, lathe, rope, torus
from wood_kit import OLD, bolt, coil_round, fern, vine
from wood_range import OAK, OAK2, cap_roof, grey, out, straw_tone

WET = (0.4, 0.44, 0.34)


def boards(wood, solid, rng, x0, x1, z0, z1, top, w=0.145, cut=False, joists=()):
    """Boards along X, nailed where they cross the joists (their x)."""
    n = max(1, round((z1 - z0) / w))
    w = (z1 - z0) / n
    for k in range(n):
        z = z0 + (k + 0.5) * w
        e = rng.uniform(-0.012, 0.012)
        m = rng.choice(joists[1:-1]) if cut and len(joists) > 2 else None
        for a, b in (((x0 + e, m), (m, x1 + e)) if m is not None else ((x0 + e, x1 + e),)):
            box(wood, v3((a + b) / 2, top - 0.026 + rng.uniform(-0.002, 0.002), z), ((b - a) / 2 - 0.002, 0.026, w / 2 - 0.0045), shade(WARM, rng.uniform(0.84, 1.08)), ch=0.006)
        for x in joists:
            for s in (-0.27, 0.27):
                box(solid, v3(x, top + 0.0005, z + s * w), (0.006, 0.002, 0.006), (0.09, 0.08, 0.075), ch=0)


def pile(wood, x, z, y0, y1, r=0.095):
    """A round pile, dark and mossy where the water reaches."""
    ys = [y for y in (y0, -0.5, -0.05, 0.07, 0.2, (0.2 + y1) / 2, y1) if y0 <= y <= y1]
    cols = [WET if y < 0.1 else shade(OAK, 0.78) if y < 0.25 else OAK for y in ys]
    tube(wood, [v3(x, y, z) for y in ys], [r * (1.05 - 0.02 * i) for i in range(len(ys))], 12, cols, [(0, 0)] * len(ys))


def knob_post(wood, solid, x, z, y0, y1, h=0.05, col=OAK):
    """A squared post with a carved head and a collar of rope."""
    box(wood, v3(x, (y0 + y1) / 2, z), (h, (y1 - y0) / 2, h), col, ch=0.012)
    lathe(wood, [(h * 0.8, 0.0), (h * 0.62, 0.018), (h * 0.7, 0.032), (h * 1.12, 0.06), (h * 1.15, 0.085), (h * 0.8, 0.115), (0.0, 0.13)], 14, shade(col, 1.1), at=(x, y1 - 0.004, z))


# ------------------------------------------------------------------ the jetty
def jetty(emit):
    rng = random.Random(41)
    wood, solid, stone, straw, glow = MB(), MB(), MB(), MB(), MB()
    Y, L, W, PX, PZ = 0.55, 7.0, 1.05, 2.9, 3.6
    boards(wood, solid, rng, -W, W, -L, 0.4, Y, joists=(-0.85, 0.85))
    boards(wood, solid, rng, -PX, PX, -L - PZ, -L, Y, cut=True, joists=(-2.72, -1.2, 0.0, 1.2, 2.72))
    for x in (-0.85, 0.85):
        beam(wood, v3(x, Y - 0.13, 0.36), v3(x, Y - 0.13, -L), 0.05, 0.08, OAK, ch=0.01)
    for x in (-2.72, -1.2, 0, 1.2, 2.72):
        beam(wood, v3(x, Y - 0.13, -L - 0.04), v3(x, Y - 0.13, -L - PZ + 0.04), 0.045, 0.075, OAK, ch=0.01)
    for a, b in (((-PX, -L), (-PX, -L - PZ)), ((PX, -L), (PX, -L - PZ)), ((-PX, -L - PZ), (PX, -L - PZ)), ((-PX, -L), (-W, -L)), ((W, -L), (PX, -L))):
        d = 0.012
        beam(wood, v3(a[0], Y - 0.085, a[1]), v3(b[0], Y - 0.085, b[1]), 0.016, 0.075, OAK2, ch=0.006)
    for s in (-1, 1):
        beam(wood, v3(s * (W + 0.006), Y - 0.085, 0.38), v3(s * (W + 0.006), Y - 0.085, -L), 0.016, 0.075, OAK2, ch=0.006)
    # piles, their heads tied by beams and braced
    walk = [(-0.5, -0.5), (-2.4, -1.6), (-4.3, -2.4), (-6.2, -3.0)]
    for z, y0 in walk:
        for s in (-1, 1):
            pile(wood, s * 1.0, z, y0 - 0.4, Y - 0.2, 0.085)
        beam(wood, v3(-1.2, Y - 0.25, z), v3(1.2, Y - 0.25, z), 0.05, 0.055, OAK, ch=0.01)
        for s in (-1, 1):
            bolt(solid, v3(s * 1.0, Y - 0.25, z + 0.052), v3(0, 0, 1), 0.022)
    for z in (-L - 0.22, -L - 1.8, -L - PZ + 0.22):
        for x in (-2.7, 0, 2.7):
            pile(wood, x, z, -3.6, Y - 0.2)
        beam(wood, v3(-PX + 0.02, Y - 0.26, z), v3(PX - 0.02, Y - 0.26, z), 0.055, 0.06, OAK, ch=0.011)
        for s in (-1, 1):
            tube(wood, [v3(s * 2.7, -0.45, z), v3(s * 1.75, Y - 0.3, z)], [0.04, 0.036], 8, [WET, OAK], [(0, 0)] * 2)
    # ropes from post to post along the walk and round to the platform
    H = 0.86
    for s in (-1, 1):
        line = [(s * 1.12, z) for z, _ in walk[1:]] + [(s * 1.12, -L + 0.05), (s * 2.02, -L + 0.05), (s * (PX - 0.06), -L + 0.05)]
        for x, z in line:
            knob_post(wood, solid, x, z, Y - 0.36, Y + H, 0.045)
            for y in (0.42, H - 0.09):
                coil_round(solid, v3(x, Y + y, z), 0.058, 3, 0.011, seg=12, sides=4)
        for a, b in zip([(s * 1.14, -0.5)] + line, line):
            for y, sag, r in ((H - 0.09, 0.06, 0.019), (0.42, 0.045, 0.014)):
                rope(solid, v3(a[0], Y + y, a[1]), v3(b[0], Y + y, b[1]), sag, r, 9, 7)
    # the gate over the shore end
    gz = -0.5
    for s in (-1, 1):
        x = s * 1.2
        beam(wood, v3(x, -1.0, gz), v3(x, Y + 2.72, gz), 0.062, 0.062, OAK, ch=0.014)
        for y in (Y + 0.02, Y + 0.09):
            box(wood, v3(x, y, gz), (0.08, 0.02, 0.08), OAK2, ch=0.006)
        tube(wood, [v3(x - s * 0.04, Y + 2.0, gz), v3(x - s * 0.13, Y + 2.24, gz), v3(x - s * 0.36, Y + 2.42, gz)], [0.027, 0.034, 0.027], 8, [OAK2] * 3, [(0, 0)] * 3)
        beam(wood, v3(x, Y + 2.68, gz - 0.34), v3(x, Y + 2.68, gz + 0.34), 0.032, 0.036, OAK, ch=0.008)
        bolt(solid, v3(x + s * 0.062, Y + 2.5, gz), v3(s, 0, 0), 0.024)
        coil_round(solid, v3(x, Y + 1.5, gz), 0.082, 5, 0.013, seg=12, sides=4)
        coil_round(solid, v3(x, Y + H - 0.09, gz), 0.08, 3, 0.011, seg=12, sides=4)
    beam(wood, v3(-1.62, Y + 2.5, gz), v3(1.62, Y + 2.5, gz), 0.045, 0.06, OAK, ch=0.012)
    cap_roof(wood, rng, 1.66, 0.52, Y + 2.72, Y + 3.08, 3, gz, 0.4, 8)
    box(wood, v3(0, Y + 2.44, gz + 0.066), (0.56, 0.155, 0.02), shade(WARM, 1.4), ch=0.012)
    for s in (-1, 1):                                                 # paper lanterns under its eaves
        p = v3(s * 1.45, Y + 2.05, gz)
        rope(solid, p + UP * 0.38, p + UP * 0.1, 0, 0.005, 2, 5)
        paper(solid, glow, p, 0.105)
    # posts of the platform: two tall ones with a lantern on an arm, low ones to moor to
    for x, z, tall in ((-2.8, -L - PZ + 0.1, 1), (2.8, -L - 0.12, 1), (2.8, -L - PZ + 0.1, 0), (-2.8, -L - 0.12, 0), (2.8, -L - 1.9, 0)):
        if not tall:
            pile(wood, x, z, -3.4, Y + 0.4, 0.085)
            lathe(wood, [(0.09, 0.0), (0.1, 0.015), (0.1, 0.05), (0.06, 0.085), (0.0, 0.095)], 14, OAK2, at=(x, Y + 0.395, z))
            coil_round(solid, v3(x, Y + 0.2, z), 0.092, 5, 0.013, seg=12, sides=4)
            continue
        beam(wood, v3(x, Y - 0.5, z), v3(x, Y + 2.35, z), 0.055, 0.055, OAK, ch=0.012)
        pile(wood, x, z, -3.4, Y - 0.3, 0.09)
        lathe(wood, [(0.07, 0.0), (0.085, 0.02), (0.085, 0.035), (0.03, 0.09), (0.035, 0.11), (0.0, 0.15)], 14, OAK2, at=(x, Y + 2.35, z))
        d = -1 if x > 0 else 1
        tube(wood, [v3(x, Y + 2.0, z), v3(x + d * 0.16, Y + 2.17, z), v3(x + d * 0.4, Y + 2.24, z), v3(x + d * 0.68, Y + 2.2, z)], [0.028, 0.032, 0.028, 0.016], 9, [OAK2] * 4, [(0, 0)] * 4)
        beam(wood, v3(x, Y + 2.24, z), v3(x + d * 0.42, Y + 2.255, z), 0.022, 0.024, OAK2, ch=0.005)
        coil_round(solid, v3(x, Y + 2.0, z), 0.066, 5, 0.01, seg=12, sides=4)
        rope(solid, v3(x + d * 0.6, Y + 2.2, z), v3(x + d * 0.6, Y + 1.97, z), 0, 0.006, 2, 5)
        paper(solid, glow, v3(x + d * 0.6, Y + 1.83, z), 0.14)
    # round straw mats where one sits with the feet in the water
    for x, z in ((-2.63, -8.8), (0.8, -L - PZ + 0.27)):
        for k in range(6):
            torus(straw, v3(x, Y + 0.013, z), 0.225 - 0.04 * k, 0.0215, None, max(10, 30 - 4 * k), 6, M=np.diag([1.0, 0.6, 1.0]), cols=[straw_tone(rng, 0.8, 1.0) for _ in range(31)])
    # a ladder into the water, a coil of rope, the basket of lotus lanterns
    lz = -L - PZ - 0.05
    for s in (-1, 1):
        x = 2.0 + s * 0.2
        tube(solid, [v3(x, -1.0, lz - 0.03), v3(x, Y + 0.3, lz - 0.03), v3(x, Y + 0.62, lz + 0.03), v3(x, Y + 0.7, lz + 0.16), v3(x, Y + 0.62, lz + 0.3), v3(x, Y + 0.02, lz + 0.33)], [0.018] * 6, 9, [shade(IRON, 1.5)] * 6, [(0, 0)] * 6)
        cylinder(solid, v3(x, Y, lz + 0.33), v3(x, Y + 0.014, lz + 0.33), 0.042, 0.04, 12, IRON)
    for k in range(5):
        box(wood, v3(2.0, Y - 0.22 - 0.27 * k, lz - 0.03), (0.2, 0.014, 0.042), shade(WARM, 0.9) if k < 2 else WET, ch=0.004)
    for k in range(5):
        torus(solid, (2.38, Y + 0.018 + k * 0.03, -L - 2.95), 0.2 - 0.014 * (k % 2), 0.0175, shade(ROPE, 0.9 + 0.08 * (k % 2)), 22, 6)
    tube(solid, [v3(2.56, Y + 0.02, -L - 2.9), v3(2.62, Y + 0.02, -L - 2.5), v3(2.7, Y + 0.1, -L - 2.0), v3(2.74, Y + 0.2, -L - 1.92)], [0.0165] * 4, 6, [ROPE] * 4, [(0, 0)] * 4)
    B, reed = v3(-1.5, Y, -L - 3.1), hexc('#b08a52')
    lathe(solid, [(0.0, 0.012), (0.24, 0.012), (0.3, 0.09), (0.33, 0.24), (0.31, 0.24), (0.27, 0.06), (0.0, 0.04)], 22, reed, at=tuple(B), cols=[shade(reed, f) for f in (0.6, 0.75, 1.0, 1.05, 0.9, 0.55, 0.5)])
    for k in range(6):                                                # its weave
        y, r = 0.03 + 0.036 * k, 0.25 + 0.085 * (k / 5) ** 0.7
        torus(solid, B + v3(0, y, 0), r, 0.0125, None, 32, 5, cols=[shade(reed, 1.12 if (i + k) % 2 else 0.78) for i in range(33)])
    torus(solid, B + v3(0, 0.243, 0), 0.325, 0.017, hexc('#8c6a3a'), 26, 6)
    for s in (-1, 1):
        tube(solid, [B + v3(s * 0.32, 0.23, -0.07), B + v3(s * 0.37, 0.31, -0.04), B + v3(s * 0.37, 0.31, 0.04), B + v3(s * 0.32, 0.23, 0.07)], [0.011] * 4, 6, [hexc('#8c6a3a')] * 4, [(0, 0)] * 4)
    for k, (dx, dz) in enumerate(((-0.13, 0.06), (0.13, 0.08), (0.01, -0.13))):
        c = B + v3(dx, 0.13 + 0.03 * k, dz)
        for ring, (n, l, tilt) in enumerate(((8, 0.15, 0.95), (6, 0.12, 0.5))):
            for q in range(n):
                petal(solid, c, (q + ring * 0.5) / n * math.tau, l, l * 0.32, tilt, 0.5, hexc('#ffe3b8'), hexc('#ee5f8e'), 4)
    out(emit, 'lakeJetty', wood, solid, None, straw, glow)


# ------------------------------------------------------------------ the bridge over the brook
def brook_bridge(emit):
    rng = random.Random(28)
    wood, solid, stone, green = MB(), MB(), MB(), MB()
    k0 = 0.8 / 4.6
    M = rot_x(math.atan(k0))
    P = lambda x, y, z: v3(x, y - z * k0, z)
    n = 30
    for k in range(n):
        z = -2.3 + (k + 0.5) * 4.6 / n
        x = rng.uniform(-0.015, 0.015)
        box(wood, P(x, -0.028, z), (0.87, 0.028, 4.6 / n / 2 - 0.0045), shade(WARM, rng.uniform(0.84, 1.08)), M=M, ch=0.006)
        for s in (-1, 1):
            for q in (-0.03, 0.03):
                box(solid, P(s * 0.62, 0.0006, z + q), (0.006, 0.002, 0.006), (0.09, 0.08, 0.075), M=M, ch=0)
    for x in (-0.62, 0.62):                                           # two whole trunks carry it
        tube(wood, [P(x, -0.17, z) for z in (-2.6, -1.2, 0, 1.2, 2.6)], [0.115, 0.12, 0.123, 0.12, 0.112], 14, [shade(OAK, 0.85), OAK, shade(OAK, 0.92), OAK, shade(OAK, 0.85)], [(0, 0)] * 5)
    for z in (-1.4, 0, 1.4):
        beam(wood, P(-1.0, -0.33, z), P(1.0, -0.33, z), 0.05, 0.05, OAK2, ch=0.01)
    X, H = 0.96, 0.95
    zs = (-2.1, -0.7, 0.7, 2.1)
    for s in (-1, 1):
        x = s * X
        beam(wood, P(x - s * 0.06, -0.06, -2.34), P(x - s * 0.06, -0.06, 2.34), 0.02, 0.075, OAK2, ch=0.006)
        for i, z in enumerate(zs):
            e = i in (0, 3)
            q = P(x, 0, z)
            knob_post(wood, solid, x, z, q[1] - 0.42, q[1] + H + (0.14 if e else 0.02), 0.05 if e else 0.04)
            bolt(solid, q + v3(s * (0.05 if e else 0.04), -0.1, 0), v3(s, 0, 0), 0.02)
        for a, b in zip(zs, zs[1:]):
            beam(wood, P(x, H - 0.05, a), P(x, H - 0.05, b), 0.034, 0.026, shade(WARM, 0.98), ch=0.008)
            for y in (0.13, 0.7):
                beam(wood, P(x, y, a), P(x, y, b), 0.018, 0.022, OAK2, ch=0.005)
            m = (a + b) / 2                                           # a crossed lath and a square in every bay
            for u, v in ((0.15, 0.68), (0.68, 0.15)):
                beam(wood, P(x + 0.006 * (1 if u < v else -1), u, a + 0.05), P(x + 0.006 * (1 if u < v else -1), v, b - 0.05), 0.009, 0.016, OAK2, ch=0)
            box(wood, P(x, 0.415, m), (0.016, 0.055, 0.055), shade(WARM, 1.05), M=M @ rot_x(math.pi / 4), ch=0.006)
    # what it rests on: three courses of hewn stone at each end
    for e in (-1, 1):
        for row in range(4):
            y = -0.12 - 0.27 * row
            t = -1.3
            while t < 1.25:
                w = min(rng.uniform(0.45, 0.75), 1.3 - t)
                w = 1.3 - t if 1.3 - t - w < 0.28 else w
                if row or abs(t + w / 2) > 0.0:
                    box(stone, P(t + w / 2, y - 0.14 - (0.14 if row == 0 else 0), e * (2.46 - 0.05 * row + (0.12 if row == 0 else 0))), (w / 2 - 0.005, 0.13, 0.2 if row else 0.1), grey(rng, 0.66, 0.84), ch=0.02)
                t += w
        for s in (-1, 1):                                             # a guard stone beside each end post
            box(stone, P(s * 1.13, -0.02, e * 2.42), (0.11, 0.3, 0.13), grey(rng, 0.74, 0.88), ch=0.03)
            fern(green, rng, P(s * 1.32, -0.28, e * 2.2), 0.34, 7)
    out(emit, 'brookBridge', wood, solid, stone, None, None, green)


# ------------------------------------------------------------------ the water slide
SLIDE = [(-210.6, 33.1, -114.8), (-208.6, 32.85, -115.9), (-204, 31.7, -118.3), (-197.5, 30, -119.6), (-191.4, 28.1, -117), (-188.2, 26.2, -112), (-190.2, 24.3, -107), (-193.6, 22.75, -102.9), (-195.2, 22.15, -99.4), (-195.4, 22.05, -97.6)]
#: where it is held up: position along SLIDE and the ground (or lake bed) there
HELD = [(1, 31.9), (1.6, 28.0), (2, 25.98), (2.5, 24.79), (3, 24.63), (3.5, 24.27), (4, 23.82), (4.5, 23.29), (5, 23.24), (5.5, 22.5), (6, 21.83), (6.5, 21.09), (7, 20.45), (8, 19.3)]
BORE, WATER = 0.52, 21.5


def slide_at(s):
    i = min(len(SLIDE) - 2, int(s))
    t = s - i
    a, b, c, d = (np.array(SLIDE[k]) for k in (max(0, i - 1), i, i + 1, min(len(SLIDE) - 1, i + 2)))
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)


def top_house(wood, solid, stone):
    """Where one sits down, in its own frame: +Z down the slide, +X to the rider's left, y = 0 the lowest line of the pipe."""
    rng = random.Random(9)
    F, X, Z0, Z1 = -0.04, 1.22, -2.5, -0.02
    boards(wood, solid, rng, -X, X, Z0, Z1, F, joists=(-1.0, 0.0, 1.0))
    for x in (-X - 0.01, X + 0.01):
        beam(wood, v3(x, F - 0.07, Z0), v3(x, F - 0.07, Z1), 0.018, 0.075, OAK2, ch=0.006)
    for s in (-1, 1):
        t = Z0 - 0.05
        while t < 0.0:
            w = rng.uniform(0.4, 0.7)
            box(stone, v3(s * (X + 0.12), F - 0.2, t + w / 2), (0.1, 0.18, w / 2 - 0.005), grey(rng), ch=0.018)
            t += w
    for k in range(4):                                                # a step of hewn stone at the back
        box(stone, v3(-0.93 + 0.62 * k, F - 0.17, Z0 - 0.17), (0.305, 0.15, 0.16), grey(rng, 0.8, 0.95), ch=0.018)
    px, zb, zf, top = 1.14, -2.38, -0.12, 2.36
    for sx in (-1, 1):
        x = sx * px
        for z, s in ((zb, 1), (zf, -1)):
            box(stone, v3(x, F + 0.03, z), (0.1, 0.05, 0.1), grey(rng, 0.85, 0.95), ch=0.018)
            beam(wood, v3(x, F + 0.06, z), v3(x, top, z), 0.056, 0.056, OAK, ch=0.013)
            tube(wood, [v3(x, top - 0.5, z + s * 0.05), v3(x, top - 0.24, z + s * 0.12), v3(x, top - 0.02, z + s * 0.36)], [0.027, 0.034, 0.027], 8, [OAK2] * 3, [(0, 0)] * 3)
            tube(wood, [v3(x - sx * 0.05, top - 0.44, z), v3(x - sx * 0.12, top - 0.2, z), v3(x - sx * 0.36, top + 0.02, z)], [0.027, 0.034, 0.027], 8, [OAK2] * 3, [(0, 0)] * 3)
            coil_round(solid, v3(x, F + 1.02, z), 0.075, 4, 0.012, seg=12, sides=4)
            coil_round(solid, v3(x, F + 0.56, z), 0.075, 4, 0.012, seg=12, sides=4)
        beam(wood, v3(x, top + 0.02, zb - 0.32), v3(x, top + 0.02, zf + 0.32), 0.042, 0.05, OAK, ch=0.011)
        for y, r in ((1.02, 0.021), (0.56, 0.016)):
            rope(solid, v3(x, F + y, zb), v3(x, F + y, zf), 0.06, r, 10, 7)
        cylinder(wood, v3(x - sx * 0.24, F + 0.5, zf + 0.02), v3(x - sx * 0.24, F + 0.98, zf + 0.02), 0.019, 0.019, 9, shade(WARM, 1.1))      # a grip on each side of the start
        for y in (0.55, 0.93):
            cylinder(wood, v3(x, F + y, zf + 0.02), v3(x - sx * 0.245, F + y, zf + 0.02), 0.014, 0.014, 8, OAK2)
    for z in (zb, zf):
        beam(wood, v3(-px - 0.36, top + 0.11, z), v3(px + 0.36, top + 0.11, z), 0.045, 0.05, OAK, ch=0.011)
        for sx in (-1, 1):
            bolt(solid, v3(sx * px, top + 0.11, z + math.copysign(0.046, z - zb - 0.1)), v3(0, 0, z - zb - 0.1), 0.022)
    zm = (zb + zf) / 2
    for x in (-px, 0, px):
        beam(wood, v3(x, top + 0.14, zm), v3(x, 3.02, zm), 0.036, 0.036, OAK, ch=0.009)
    beam(wood, v3(-px - 0.36, 3.0, zm), v3(px + 0.36, 3.0, zm), 0.04, 0.045, OAK, ch=0.01)
    cap_roof(wood, rng, 1.6, 1.62, top + 0.02, 3.12, 7, zm, 0.45, 8)
    # the name, read by those who come up the path
    for s in (-1, 1):
        cylinder(solid, v3(s * 0.44, top - 0.02, zb - 0.3), v3(s * 0.44, top + 0.26, zb - 0.3), 0.006, 0.006, 6, IRON)
    box(wood, v3(0, top - 0.1, zb - 0.3), (0.6, 0.15, 0.022), shade(WARM, 1.4), ch=0.012)
    # rain from the roof: a split cane under the eave, a butt on a stand, a spout into the slide
    gz, gy = zm + 1.66, top - 0.04
    g = [v3(-1.6 + 3.36 * i / 12, gy - 0.06 * i / 12, gz) for i in range(13)]
    for f in (0.052, 0.044):
        rows = [[p + v3(0, -math.cos(a) * f, math.sin(a) * f) for a in np.linspace(-1.75, 1.75, 9)] for p in g]
        for i in range(12):
            for j in range(8):
                q = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]]
                nn = norm(np.cross(q[1] - q[0], q[3] - q[0])) * (1 if f > 0.05 else -1)
                ids = [solid.add(p, nn, shade(CANE_OLD, 0.75 if i % 4 == 0 else 1.0), (-1, 0)) for p in q]
                solid.quad(*(ids if f > 0.05 else ids[::-1]))
    for x in (-1.2, 0.0, 1.2):
        torus(solid, v3(x, gy - 0.03, gz), 0.057, 0.006, IRON, 14, 5, M=rot_z(math.pi / 2))
    bx, bz, by = 1.72, 0.06, 0.62
    cane(solid, [v3(1.72, gy - 0.1, gz), v3(1.72, gy - 0.35, gz - 0.02), v3(bx, by + 0.98, bz + 0.02), v3(bx, by + 0.8, bz)], 0.036, CANE_OLD, 9, 0.38)
    for sx in (-1, 1):
        for sz in (-1, 1):
            beam(wood, v3(bx + sx * 0.3, -0.35, bz + sz * 0.3), v3(bx + sx * 0.24, by - 0.05, bz + sz * 0.24), 0.034, 0.034, OAK, ch=0.008)
        beam(wood, v3(bx + sx * 0.27, 0.2, bz - 0.27), v3(bx + sx * 0.27, 0.2, bz + 0.27), 0.018, 0.026, OAK2, ch=0.005)
    for k in range(5):
        box(wood, v3(bx, by - 0.025, bz - 0.28 + 0.14 * k), (0.34, 0.022, 0.064), shade(WARM, 0.9 + 0.05 * (k % 3)), ch=0.005)
    m = 18
    prof = [(0.0, 0.255), (0.24, 0.292), (0.48, 0.292), (0.74, 0.262)]
    for k in range(m):
        a = math.tau * k / m
        o, sd = v3(math.cos(a), 0, math.sin(a)), v3(-math.sin(a), 0, math.cos(a))
        col = shade(WARM, 0.8 + 0.14 * ((k * 5) % 3) / 2)
        for (y0, r0), (y1, r1) in zip(prof, prof[1:]):
            lo, hi = v3(bx, by + y0, bz) + o * r0, v3(bx, by + y1, bz) + o * r1
            d = norm(hi - lo)
            box(wood, (lo + hi) / 2, (0.05, (y1 - y0) / 2 + 0.002, 0.012), col, M=np.column_stack([sd, d, norm(np.cross(sd, d))]), ch=0)
    for y, r in ((0.07, 0.283), (0.3, 0.307), (0.44, 0.307), (0.68, 0.284)):
        lathe(solid, [(r, -0.014), (r + 0.004, -0.013), (r + 0.004, 0.013), (r, 0.014)], 26, IRON, at=(bx, by + y, bz))
    lathe(solid, [(0.258, 0.0), (0.0, 0.0)], 20, hexc('#2f6f7c'), at=(bx, by + 0.68, bz))
    cane(solid, [v3(bx - 0.27, by + 0.2, bz + 0.05), v3(0.42, 0.66, 0.34)], 0.036, CANE_GREEN, 10, 0.34)
    cylinder(solid, v3(bx - 0.62, 0.0, bz + 0.18), v3(bx - 0.62, 0.72, bz + 0.18), 0.02, 0.02, 7, CANE_OLD)
    w0, col = v3(0.43, 0.655, 0.337), hexc('#cfeef2')
    pts = [w0 + v3(-0.2 * t, -0.62 * t * t, 0.07 * t) for t in np.linspace(0, 1, 8)]
    tube(solid, pts, [0.024, 0.022, 0.02, 0.019, 0.02, 0.021, 0.024, 0.03], 8, [mix(col, (1, 1, 1), 0.3 * (i % 2)) for i in range(8)], [(0, 0)] * 8)


def slide(emit):
    """The flume: split canes laid lengthwise round a half pipe, bound to hoops, on trestles with their feet on stone."""
    rng = random.Random(6)
    wood, solid, stone, green = MB(), MB(), MB(), MB()
    O = np.array(SLIDE[0])
    N = 9 * 6
    S = [k / 6 for k in range(N + 1)]
    pts = [slide_at(s) - O for s in S]
    T = [norm(pts[min(k + 1, N)] - pts[max(k - 1, 0)]) for k in range(N + 1)]
    side = [norm(np.cross(UP, t)) for t in T]                       # to the rider's left
    nrm = [norm(np.cross(t, l)) for t, l in zip(T, side)]
    n = 14
    tones = [CANE, shade(CANE, 1.07), mix(CANE, CANE_GREEN, 0.7), CANE_OLD, mix(CANE, CANE_GREEN, 0.35)]
    for q in range(n + 1):
        a = math.pi * (0.5 + 1.0 * (q / n - 0.5) * 1.05)
        rim = q in (0, n)
        r = 0.078 if rim else 0.0725
        line = [p + l * math.cos(a) * (BORE + r) + m * (BORE - math.sin(a) * (BORE + r)) for p, l, m in zip(pts, side, nrm)]
        col, f = (CANE_OLD, 1.0) if rim else (tones[(q * 3) % 5], rng.uniform(0.92, 1.06))
        node = lambda k: (k * 2 + q * 3) % 9 == 0
        tube(solid, line, [r * (1.1 if node(k) else 1.0) for k in range(N + 1)], 9 if rim else 7, [shade(col, 0.66 * f if node(k) else f * rng.uniform(0.94, 1.03)) for k in range(N + 1)], [(0, 0)] * (N + 1), start_normal=nrm[0])

    def frame(s):
        p = slide_at(s) - O
        t = norm(slide_at(min(8.999, s + 0.02)) - slide_at(max(0, s - 0.02)))
        l = norm(np.cross(UP, t))
        return p, t, l, norm(np.cross(t, l))

    def hoop(s, r=0.032):
        p, t, l, m = frame(s)
        ring = [p + l * math.cos(a) * (BORE + 0.165) + m * (BORE - math.sin(a) * (BORE + 0.165)) for a in np.linspace(-0.08, math.pi + 0.08, 17)]
        tube(solid, ring, [r] * 17, 7, [CANE_OLD] * 17, [(0, 0)] * 17, squash=[(1.5, 0.7)] * 17)
        for e in (0, 16):                                             # its ends lashed over the rim
            c = p + l * (1 if e == 0 else -1) * 0.596 + m * 0.567          # (the middle of the rim's cane)
            for d in (-0.014, 0.014):
                torus(solid, c + t * d, 0.09, 0.0135, shade(ROPE, 0.95 + 3 * d), 11, 4, M=np.column_stack([l, t, m]))
    for k in range(1, 27):
        hoop(k / 3)
    hoop(0.03); hoop(8.96)
    for i, (s, ground) in enumerate(HELD):
        p, t, l, m = frame(s)
        gy, low_ = ground - O[1], p[1] - 0.17
        flat = norm(v3(t[0], 0, t[2]))
        high = low_ - gy
        wet = ground < WATER
        c0 = shade(OAK, 1.05)
        # a saddle: the bearer below the pipe and a cheek at each side of it
        beam(wood, v3(p[0], low_ - 0.03, p[2]) - l * 0.86, v3(p[0], low_ - 0.03, p[2]) + l * 0.86, 0.055, 0.06, OAK, ch=0.012)
        feet = []
        for e in (-1, 1):
            head = v3(p[0], low_ + 0.62, p[2]) + l * e * (BORE + 0.235)
            foot = v3(p[0], gy - (0.5 if wet else 0.02), p[2]) + l * e * (BORE + 0.3 + high * 0.11)
            beam(wood, foot, head, 0.052, 0.052, c0, ch=0.012)
            feet.append((foot, head))
            tube(wood, [v3(p[0], low_ + 0.0, p[2]) + l * e * 0.42, v3(p[0], low_ + 0.1, p[2]) + l * e * 0.6, v3(p[0], low_ + 0.34, p[2]) + l * e * 0.72], [0.03, 0.036, 0.028], 8, [OAK2] * 3, [(0, 0)] * 3)
            bolt(solid, v3(p[0], low_ - 0.03, p[2]) + l * e * (BORE + 0.25) + flat * 0.056, flat, 0.026)
            lathe(wood, [(0.06, 0.0), (0.066, 0.015), (0.05, 0.05), (0.0, 0.065)], 10, OAK2, at=tuple(head))
            if not wet:
                box(stone, foot - UP * 0.16, (0.14, 0.24, 0.14), grey(rng, 0.76, 0.92), M=np.column_stack([l, UP, flat]), ch=0.024)

        def on(e, y):
            foot, head = feet[e]
            return foot + (head - foot) * ((y - foot[1]) / (head[1] - foot[1]))
        if high > 1.7:
            top, low = low_ - 0.22, max(gy + 0.45, low_ - 3.0)
            for d, (a, b) in ((0.045, ((0, low), (1, top))), (-0.045, ((1, low), (0, top)))):
                beam(wood, on(*a) + flat * d, on(*b) + flat * d, 0.02, 0.036, OAK2, ch=0.006)
            beam(wood, on(0, low - 0.08) - l * 0.12, on(1, low - 0.08) + l * 0.12, 0.034, 0.042, OAK, ch=0.009)
            bolt(solid, (on(0, low) + on(1, low) + on(0, top) + on(1, top)) / 4 + flat * 0.066, flat, 0.022)
            for e in (0, 1):
                for y in (low, top):
                    bolt(solid, on(e, y) + flat * 0.068, flat, 0.02)
            if low - gy > 1.6:                                        # a second storey under the tallest
                beam(wood, on(0, gy + 0.4) - l * 0.12, on(1, gy + 0.4) + l * 0.12, 0.034, 0.042, OAK, ch=0.009)
                for d, (a, b) in ((0.045, ((0, gy + 0.5), (1, low - 0.2))), (-0.045, ((1, gy + 0.5), (0, low - 0.2)))):
                    beam(wood, on(*a) + flat * d, on(*b) + flat * d, 0.02, 0.036, OAK2, ch=0.006)
        elif high > 0.9:
            beam(wood, on(0, gy + high * 0.45) - l * 0.08, on(1, gy + high * 0.45) + l * 0.08, 0.026, 0.036, OAK2, ch=0.007)
        if i in (2, 5, 8):                                            # creepers on a few of them
            e = i % 2
            f, h = feet[e]
            d = (h - f)
            vine(green, rng, [f + flat * 0.12, f + d * 0.25 - flat * 0.08, f + d * 0.5 + flat * 0.09, f + d * 0.75 - flat * 0.07, h + flat * 0.05, h + l * (0.05 if e else -0.05) + flat * 0.6 - UP * 0.15], 0.011, 60, 0.11, [hexc('#f7f2e4'), hexc('#f0b7cf'), hexc('#e87aa6')], 0.8)
            fern(green, rng, f + flat * 0.3 - UP * 0.05, 0.42, 8)
    house = [MB(), MB(), MB()]
    top_house(*house)
    f = norm(v3(T[0][0], 0, T[0][2]))
    M = np.column_stack([norm(np.cross(UP, f)), UP, f])
    for to, mb in zip((wood, solid, stone), house):
        to.merge(mb, M)
    out(emit, 'waterSlide', wood, solid, stone, None, None, green)


def build_wood_lake(emit):
    jetty(emit)
    brook_bridge(emit)
    slide(emit)
