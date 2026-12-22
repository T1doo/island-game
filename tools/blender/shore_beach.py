"""Beach furniture and boats: loungers, parasols, daybeds, hammocks, bean bags, towels, coolers, floats, canoes, torches.

Same part kinds as scenery_beach.py; several of these replace the first version of a model there by carrying the same name
(shore.glb is loaded last). Everything faces +Z with its origin on the sand. Sitting heights the game uses are in the docstrings.
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import out
from shore_kit import ALU, BLACK, STEEL, coil, disc, pipe, plate, soft
from shore_tower import CORAL, CREAM, NAVY, SKY, SUN
from skit import (DARK, FLAME, IRON, PAINT_WHITE, ROPE, TEAL, WARM, WHITE, WOOD, WOOD_PALE, lashing, lathe, post, rope, sheet, sphere, torus)

PINK = hexc('#f28fa3')
LEAF = hexc('#5f9a57')
SAND = hexc('#e2cd9f')
SAND_WET = hexc('#c9ad7c')
GLASS = hexc('#9fd0c4')


# ------------------------------------------------------------------ small things that lie about
def flip_flops(mb, c, col, yaw=0.0, strap=CREAM):
    M0 = rot_y(yaw)
    c = np.array(c, dtype=float)
    for s in (-1, 1):
        M = M0 @ rot_y(0.12 * s)
        o = c + M0 @ v3(s * 0.065, 0, 0.02 * s)
        soft(mb, o + UP * 0.011, (0.043, 0.011, 0.125), col, e=(0.8, 0.5), seg=(16, 4), M=M)
        for q in (-1, 1):
            pipe(mb, [o + M @ v3(0, 0.02, 0.06), o + M @ v3(q * 0.026, 0.045, 0.02), o + M @ v3(q * 0.037, 0.018, -0.035)], 0.005, strap, 5, bend=0.02)


def bottle(mb, c, col, h=0.2, r=0.03, M=None, cap=CREAM, label=None):
    M = M if M is not None else np.eye(3)
    prof = [(r * 0.7, 0), (r, h * 0.04), (r, h * 0.55), (r * 0.92, h * 0.64), (r * 0.42, h * 0.8), (r * 0.4, h * 0.94), (r * 0.48, h * 0.945), (r * 0.48, h)]
    cols = [shade(col, 0.8), col, col, col, shade(col, 1.1), col, cap, cap]
    lathe(mb, prof, 12, col, at=c, M=M, cols=cols, cap=True)
    if label is not None:
        lathe(mb, [(r * 1.02, h * 0.16), (r * 1.02, h * 0.46)], 12, label, at=c, M=M)


def book(mb, c, col, yaw=0.0, open_=False):
    M = rot_y(yaw)
    c = np.array(c, dtype=float)
    if not open_:
        box(mb, c + UP * 0.014, (0.075, 0.011, 0.105), CREAM, M=M)
        for y in (0.002, 0.027):
            box(mb, c + UP * y, (0.079, 0.002, 0.11), col, M=M, top_col=col)
        return
    for s in (-1, 1):
        box(mb, c + UP * 0.006 + M @ v3(s * 0.077, 0, 0), (0.079, 0.003, 0.11), col, M=M @ rot_z(0.04 * s))
        sheet(mb, lambda u, v, s=s: c + M @ v3(s * 0.15 * u, 0.012 + 0.03 * math.sin(math.pi * min(1, u * 1.25)) * (1 - u * 0.6), 0.1 * (2 * v - 1)), 7, 7,
              lambda u, v: shade(CREAM, 0.8) if int(v * 14) % 2 and 0.15 < u < 0.85 else CREAM, flip=s > 0)


def straw_hat(mb, c, M=None, band=CORAL):
    M = M if M is not None else np.eye(3)
    straw = hexc('#e6c983')
    lathe(mb, [(0.24, 0.0), (0.245, 0.006), (0.13, 0.012), (0.105, 0.02), (0.1, 0.075), (0.085, 0.105), (0.04, 0.115)], 24, straw, at=c, M=M, cap=True,
          cols=[shade(straw, 0.8), shade(straw, 0.9), straw, band, band, straw, shade(straw, 1.05)])
    for r in (0.155, 0.185, 0.215):
        torus(mb, np.array(c) + M @ v3(0, 0.0105, 0), r, 0.003, shade(straw, 0.85), 24, 4, M=M)


def beach_bag(mb, c, col, yaw=0.0):
    M = rot_y(yaw)
    c = np.array(c, dtype=float)
    rows = [(0.0, 0.15, 0.075), (0.03, 0.17, 0.09), (0.16, 0.185, 0.095), (0.3, 0.2, 0.085), (0.31, 0.19, 0.075), (0.12, 0.16, 0.06)]
    ids = []
    for k, (y, a, b) in enumerate(rows):
        ids.append([mb.add(c + M @ v3(a * math.copysign(abs(math.cos(t)) ** 0.6, math.cos(t)), y + (0.012 * math.cos(2 * t) if k in (3, 4) else 0), b * math.copysign(abs(math.sin(t)) ** 0.6, math.sin(t))),
                            M @ v3(math.cos(t), 0.1 if k < 4 else 1.0, math.sin(t)), (col if k % 2 else CREAM) if k < 5 else shade(col, 0.4), (-1, 0)) for t in [math.tau * i / 20 for i in range(20)]])
    for a, b in zip(ids, ids[1:]):
        for i in range(20):
            j = (i + 1) % 20
            mb.quad(a[i], b[i], b[j], a[j])
    for s in (-1, 1):
        pipe(mb, [c + M @ v3(-0.1, 0.26, s * 0.085), c + M @ v3(-0.09, 0.42, s * 0.06), c + M @ v3(0.09, 0.42, s * 0.06), c + M @ v3(0.1, 0.26, s * 0.085)], 0.009, hexc('#b98b58'), 6, bend=0.07)
    soft(mb, c + M @ v3(0.03, 0.3, 0), (0.12, 0.05, 0.05), SUN, e=(0.7, 0.8), seg=(14, 6), M=M @ rot_z(0.2))


def towel_sheet(paint, w, l, y=0.012, z0=0.0, stripes=None, seed=1, fringe=None):
    """A towel spread on the sand with soft folds; stripes(v) picks the shade of the tint."""
    rng = random.Random(seed)
    ph = [rng.uniform(0, 6) for _ in range(4)]
    stripes = stripes or (lambda v: 1.0 if int(v * 12) % 2 else 0.62)

    def P(u, v):
        x, z = (u - 0.5) * w, z0 + (v - 0.5) * l
        edge = min(u, 1 - u, v, 1 - v)
        lift = 0.014 * max(0, math.sin(x * 9 + z * 3 + ph[0])) * max(0, math.sin(z * 4 + ph[1])) + 0.02 * max(0, 1 - edge * 14) * max(0, math.sin((u + v) * 11 + ph[2]))
        return v3(x + 0.012 * math.sin(z * 6 + ph[3]), y + lift, z + 0.01 * math.sin(x * 8 + ph[0]))
    sheet(paint, P, 16, 36, lambda u, v: shade(PAINT_WHITE, stripes(v)), flat=False)
    for v in (0.0, 1.0):
        for i in range(34):
            p = P((i + 0.5) / 34, v)
            box(paint, p + v3(rng.uniform(-0.004, 0.004), -0.003, 0.028 * (1 if v else -1)), (0.004, 0.0025, 0.028), PAINT_WHITE, M=rot_y(rng.uniform(-0.2, 0.2)), ch=0)
    return P


def towels(emit):
    # A: striped, with flip-flops and a paperback; B: a chequered border, bag, hat, sun cream; C: two rolled towels in a basket
    paint, solid = MB(), MB()
    towel_sheet(paint, 0.98, 1.9, seed=3)
    flip_flops(solid, v3(0.72, 0, 0.55), SUN, 0.2)
    book(solid, v3(0.7, 0.01, -0.2), CORAL, 0.5, open_=True)
    bottle(solid, v3(-0.68, 0.0, -0.62), hexc('#f0a23c'), 0.17, 0.028, cap=CREAM, label=CREAM)
    pipe(solid, [v3(0.62, 0.02, -0.7), v3(0.68, 0.045, -0.74), v3(0.74, 0.02, -0.72)], 0.005, BLACK, 5, bend=0.02)      # sunglasses
    for s in (-1, 1):
        cylinder(solid, v3(0.68 + s * 0.035, 0.035, -0.72 + s * 0.008), v3(0.685 + s * 0.035, 0.037, -0.712 + s * 0.008), 0.026, 0.026, 12, BLACK)
    out(emit, 'towel', paint=paint, solid=solid)
    paint, solid = MB(), MB()
    towel_sheet(paint, 1.05, 1.95, seed=8, stripes=lambda v: 0.6 if v < 0.12 or v > 0.88 or 0.17 < v < 0.2 or 0.8 < v < 0.83 else 1.0)
    beach_bag(solid, v3(0.78, 0, -0.62), CORAL, 0.4)
    straw_hat(solid, v3(-0.8, 0.01, -0.55), rot_z(0.06), band=NAVY)
    flip_flops(solid, v3(-0.74, 0, 0.4), SKY, -0.4)
    bottle(solid, v3(0.6, 0, -0.3), SKY, 0.22, 0.034, cap=PAINT_WHITE)
    out(emit, 'towelB', paint=paint, solid=solid)
    # basket of rolled towels
    solid, paint = MB(), MB()
    wick = [hexc('#c49a62'), hexc('#a97f4b'), hexc('#d5ae76')]
    for k in range(11):
        y = 0.02 + k * 0.032
        r = 0.27 + 0.05 * k / 10
        pts = [v3(math.cos(a) * (r + 0.01 * (1 if (i + k) % 2 else -1)), y, math.sin(a) * (r + 0.01 * (1 if (i + k) % 2 else -1))) for i, a in enumerate(np.linspace(0, math.tau, 29))]
        tube(solid, pts, [0.018] * 29, 5, [wick[(k + i // 2) % 3] for i in range(29)], [(0, 0)] * 29, cap=False)
    disc(solid, v3(0, 0.05, 0), 0.27, shade(wick[1], 0.5), 20)
    for s in (-1, 1):
        pipe(solid, [v3(s * 0.32, 0.3, -0.1), v3(s * 0.4, 0.46, -0.07), v3(s * 0.4, 0.46, 0.07), v3(s * 0.32, 0.3, 0.1)], 0.016, wick[1], 7, bend=0.06)
    rng = random.Random(5)
    for k, (x, z) in enumerate(((0, 0), (0.15, 0.06), (-0.14, 0.09), (0.03, -0.16), (-0.13, -0.1), (0.05, 0.17), (0.17, -0.11))):
        M = rot_z(rng.uniform(-0.2, 0.2)) @ rot_x(rng.uniform(-0.2, 0.2))
        tgt = paint if k % 2 == 0 else solid
        col = PAINT_WHITE if tgt is paint else CREAM
        c = v3(x, 0.08, z)
        lathe(tgt, [(0.068, 0), (0.072, 0.02), (0.072, 0.42), (0.066, 0.44)], 14, col, at=c, M=M, cols=[col, col, col, shade(col, 0.95)], cap=True)
        for r in (0.02, 0.036, 0.052):
            torus(tgt, c + M @ v3(0, 0.442, 0), r, 0.005, shade(col, 0.82), 14, 4, M=M)
    out(emit, 'towelBasket', solid=solid, paint=paint)


# ------------------------------------------------------------------ places to lie and sit
def lounger(emit):
    """Teak lounger on wheels with a buttoned mattress. Lying surface 0.275 at the hinge z = -0.07, back raised 0.62 rad (the 'lounge' pose)."""
    planks, paint, solid = MB(), MB(), MB()
    tilt = 0.62
    Mb = rot_x(tilt)
    hinge = v3(0, 0.2, -0.07)
    for s in (-1, 1):
        box(planks, v3(s * 0.36, 0.165, 0.17), (0.026, 0.042, 1.02), WARM)
        for z in (1.02, 0.98):
            pass
        box(planks, v3(s * 0.36, 0.06, 1.05), (0.03, 0.13, 0.035), WARM)
        # wheels at the head end
        cylinder(planks, v3(s * 0.4, 0.09, -0.7), v3(s * 0.455, 0.09, -0.7), 0.115, 0.115, 20, WHITE)
        cylinder(solid, v3(s * 0.395, 0.09, -0.7), v3(s * 0.465, 0.09, -0.7), 0.03, 0.026, 12, hexc('#c89b4a'))
        torus(solid, v3(s * 0.428, 0.09, -0.7), 0.117, 0.012, BLACK, 24, 6, M=rot_z(math.pi / 2))
        box(planks, hinge + Mb @ v3(s * 0.33, -0.032, -0.46), (0.022, 0.03, 0.47), WARM, M=Mb)
        # armrests
        pipe(planks, [v3(s * 0.4, 0.19, 0.24), v3(s * 0.42, 0.42, 0.2)], 0.018, WARM, 7)
        pipe(planks, [v3(s * 0.4, 0.19, -0.3), v3(s * 0.42, 0.42, -0.26)], 0.018, WARM, 7)
        box(planks, v3(s * 0.42, 0.432, -0.03), (0.034, 0.013, 0.31), WHITE)
        # the prop with its notched rail
        cylinder(planks, v3(s * 0.31, 0.13, -0.72), hinge + Mb @ v3(s * 0.31, -0.05, -0.62), 0.014, 0.014, 7, WARM)
    cylinder(solid, v3(-0.4, 0.09, -0.7), v3(0.4, 0.09, -0.7), 0.011, 0.011, 8, STEEL)
    for z in (-0.72, 1.16):
        box(planks, v3(0, 0.165, z), (0.34, 0.032, 0.022), WARM)
    for i in range(13):
        box(planks, v3(0, 0.197, 0.0 + i * 0.093), (0.355, 0.009, 0.036), shade(WHITE, 0.9 + 0.1 * (i % 2)))
    for i in range(10):
        box(planks, hinge + Mb @ v3(0, 0.0, -0.05 - i * 0.095), (0.33, 0.009, 0.036), shade(WHITE, 0.9 + 0.1 * (i % 2)), M=Mb)
    # mattress in four tufted sections, piping, ties, a head roll
    rounded = dict(e=(0.16, 0.55), seg=(28, 8))
    for z0, z1 in ((-0.05, 0.36), (0.37, 0.76), (0.77, 1.15)):
        soft(paint, v3(0, 0.243, (z0 + z1) / 2), (0.325, 0.037, (z1 - z0) / 2), PAINT_WHITE, pucker=0.35, **rounded)
        pipe(solid, [v3(x * 0.327, 0.243, (z0 + z1) / 2 + z * (z1 - z0) / 2 * 1.005) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))], 0.005, CREAM, 5, bend=0.05)
        sphere(solid, v3(0, 0.27, (z0 + z1) / 2), 0.013, CREAM, 8, squash=(1, 0.5, 1))
    for z0, z1 in ((-0.03, -0.47), (-0.48, -0.93)):
        c = hinge + Mb @ v3(0, 0.045, (z0 + z1) / 2)
        soft(paint, c, (0.325, 0.037, (z0 - z1) / 2), PAINT_WHITE, M=Mb, pucker=0.35, **rounded)
        pipe(solid, [c + Mb @ v3(x * 0.327, 0, z * (z0 - z1) / 2 * 1.005) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))], 0.005, CREAM, 5, bend=0.05)
        sphere(solid, c + Mb @ v3(0, 0.027, 0), 0.013, CREAM, 8, squash=(1, 0.5, 1))
    soft(solid, hinge + Mb @ v3(0, 0.1, -0.8), (0.25, 0.042, 0.085), CREAM, e=(0.4, 0.9), seg=(20, 8), M=Mb, seam=SUN)
    out(emit, 'lounger', tri_planks=planks, paint=paint, solid=solid)


def side_table(emit):
    """Little round teak table with a drink, sun cream and a paperback. Top at 0.42."""
    planks, solid = MB(), MB()
    lathe(planks, [(0.24, 0.395), (0.25, 0.402), (0.25, 0.418), (0.242, 0.424)], 26, WARM, cap=True, cols=[WARM, WHITE, WHITE, WHITE])
    for k in range(3):
        a = k * math.tau / 3 + 0.3
        cylinder(planks, v3(math.cos(a) * 0.21, -0.12, math.sin(a) * 0.21), v3(-math.cos(a) * 0.12, 0.4, -math.sin(a) * 0.12), 0.017, 0.016, 8, WARM)
    torus(solid, v3(0, 0.17, 0), 0.045, 0.009, hexc('#c89b4a'), 16, 6)
    glass(solid, v3(0.09, 0.424, 0.06), hexc('#f39a3a'))
    bottle(solid, v3(-0.1, 0.424, -0.08), hexc('#f0a23c'), 0.16, 0.026, label=CREAM)
    book(solid, v3(-0.07, 0.426, 0.09), NAVY, 0.6)
    out(emit, 'sideTable', tri_planks=planks, solid=solid)


def glass(mb, c, col, umbrella=True):
    """Tall drink: the glass is drawn as its contents with a pale rim, ice, a slice of orange, straw and paper umbrella."""
    c = np.array(c, dtype=float)
    lathe(mb, [(0.024, 0), (0.028, 0.004), (0.03, 0.02), (0.037, 0.115), (0.038, 0.128), (0.034, 0.128), (0.033, 0.112)], 14, col, at=c,
          cols=[GLASS, GLASS, shade(col, 0.85), mix(col, SUN, 0.5), CREAM, CREAM, mix(col, SUN, 0.6)], cap=True)
    for k in range(3):
        box(mb, c + v3(0.012 * math.cos(k * 2.1), 0.113, 0.012 * math.sin(k * 2.1)), (0.008, 0.007, 0.008), hexc('#eaf6f6'), M=rot_y(k) @ rot_x(0.4), ch=0)
    M = rot_z(-0.25)
    cylinder(mb, c + v3(-0.01, 0.02, 0.005), c + v3(0.028, 0.2, 0.012), 0.0035, 0.0035, 6, CORAL)
    cylinder(mb, c + v3(0.034, 0.128, -0.012) + v3(-0.003, 0, 0), c + v3(0.034, 0.128, -0.012) + v3(0.003, 0, 0), 0.024, 0.024, 14, hexc('#f28c28'), col1=SUN)
    if umbrella:
        o = c + v3(-0.02, 0.19, -0.01)
        cylinder(mb, c + v3(-0.005, 0.09, 0), o, 0.0018, 0.0018, 4, WOOD_PALE)
        lathe(mb, [(0.044, -0.018), (0.02, -0.004), (0.002, 0.004)], 10, PINK, at=o, M=M, cap=True, cols=[PINK, CREAM, PINK])


def parasols(emit):
    """Beach parasol in parts: the pole with its crank and stone foot, the open canopy and the furled one. The canopy hangs from y = 2.62."""
    planks, solid = MB(), MB()
    lathe(solid, [(0.27, -0.05), (0.28, 0.03), (0.25, 0.07), (0.07, 0.085), (0.055, 0.2)], 24, hexc('#cfc8b8'), cols=[hexc('#a8a294'), hexc('#cfc8b8'), hexc('#ddd7c8'), hexc('#cfc8b8'), STEEL])
    cylinder(planks, v3(0, 0.05, 0), v3(0, 1.32, 0), 0.03, 0.03, 12, WARM)
    cylinder(planks, v3(0, 1.32, 0), v3(0, 2.64, 0), 0.026, 0.024, 12, WARM)
    lathe(solid, [(0.036, 1.26), (0.04, 1.28), (0.04, 1.36), (0.034, 1.38)], 12, hexc('#c89b4a'))
    pipe(solid, [v3(0.03, 1.31, 0), v3(0.085, 1.31, 0), v3(0.085, 1.24, 0), v3(0.12, 1.24, 0)], 0.008, STEEL, 7, bend=0.02)
    sphere(solid, v3(0.125, 1.24, 0), 0.017, CREAM, 8)
    out(emit, 'parasolPole', tri_planks=planks, solid=solid)

    N, R, y0, drop = 8, 1.5, 2.62, 0.5
    for name in ('parasolOpen', 'parasolShut'):
        cloth, canvas, planks, solid = MB(), MB(), MB(), MB()
        shut = name == 'parasolShut'

        def P(a, t):
            """t: 0 at the crown, 1 at the hem."""
            if shut:
                f = (a * N / math.tau) % 1.0
                r = 0.05 + 0.075 * math.sin(math.pi * min(1, t * 1.05)) + 0.05 * t + 0.035 * math.sin(math.pi * f) * t * (1 - 0.6 * math.exp(-60 * (t - 0.62) ** 2))
                r *= 1 - 0.42 * math.exp(-60 * (t - 0.62) ** 2)
                return v3(math.cos(a + 0.5 * t) * r, y0 + 0.02 - 1.52 * t, math.sin(a + 0.5 * t) * r)
            f = (a * N / math.tau) % 1.0
            sag = 0.055 * math.sin(math.pi * f)
            chord = math.cos(math.pi / N) / math.cos((f - 0.5) * math.tau / N)            # straight between the ribs at the hem
            r = R * t * (1 + (chord - 1) * t)
            return v3(math.cos(a) * r, y0 - drop * t ** 1.35 - sag * t * (1 - 0.3 * t), math.sin(a) * r)
        for k in range(N):
            tgt = cloth if k % 2 == 0 else canvas
            a0, a1 = k * math.tau / N, (k + 1) * math.tau / N
            t0 = 0.03
            wind = lambda u, v: ((0.03 + 0.1 * v * math.sin(math.pi * u)) * (0.2 if shut else 1.0), 0.1 * k)
            sheet(tgt, lambda u, v: P(a0 + (a1 - a0) * u * 0.9999, t0 + (1 - t0) * v), 6, 14 if shut else 8, lambda u, v: shade(PAINT_WHITE, 1.0 - 0.1 * v), wind=wind, flip=True)
            if not shut:                               # scalloped valance with a band
                def V(u, v):
                    p = P(a0 + (a1 - a0) * u * 0.9999, 1.0)
                    d = 0.13 + 0.05 * abs(math.sin(u * math.pi * 2))
                    return p + v3(math.cos((a0 + a1) / 2) * 0.015 * v, -d * v, math.sin((a0 + a1) / 2) * 0.015 * v)
                sheet(canvas if tgt is cloth else cloth, V, 12, 3, lambda u, v: shade(PAINT_WHITE, 0.92 if v < 0.7 else 1.0), wind=lambda u, v: (0.06 + 0.25 * v, 0.12 * k), flip=True)
                tip = P(a0, 1.0)
                pts = [P(a0, t) - UP * 0.018 for t in np.linspace(0.04, 1.0, 7)]
                tube(planks, pts, [0.009] * 7, 6, [WARM] * 7, [(0, 0)] * 7)
                mid = P(a0, 0.52) - UP * 0.02
                cylinder(planks, v3(math.cos(a0) * 0.04, y0 - 0.62, math.sin(a0) * 0.04), mid, 0.008, 0.007, 6, WARM)
                sphere(solid, tip + v3(math.cos(a0) * 0.012, -0.012, math.sin(a0) * 0.012), 0.018, hexc('#c89b4a'), 8)
        if shut:
            torus(solid, v3(0, y0 - 1.52 * 0.62 + 0.02, 0), 0.088, 0.012, CREAM, 18, 6)
        else:
            lathe(solid, [(0.05, y0 - 0.66), (0.055, y0 - 0.64), (0.055, y0 - 0.6), (0.04, y0 - 0.58)], 12, hexc('#c89b4a'))
        lathe(canvas, [(0.17, y0 - 0.015), (0.09, y0 + 0.04), (0.03, y0 + 0.06)], 16, PAINT_WHITE) if not shut else None
        lathe(solid, [(0.03, y0 + 0.03), (0.036, y0 + 0.06), (0.02, y0 + 0.08), (0.034, y0 + 0.11), (0.026, y0 + 0.145), (0.006, y0 + 0.17)], 12, hexc('#c89b4a'), cap=True)
        parts = dict(cloth=cloth, canvas=canvas, solid=solid)
        if not shut:
            parts['tri_planks'] = planks
        out(emit, name, **parts)


def daybed(emit):
    """Four-post bed 2.3 x 2.2 with a gauze roof and tied curtains. Mattress top at 0.56; heads go to -Z."""
    planks, canvas, cloth, solid, paint = MB(), MB(), MB(), MB(), MB()
    X, Z, H = 1.15, 1.1, 2.5
    for sx in (-1, 1):
        for sz in (-1, 1):
            box(planks, v3(sx * X, H / 2 - 0.15, sz * Z), (0.052, H / 2 + 0.15, 0.052), WARM)
            box(planks, v3(sx * X, 0.06, sz * Z), (0.075, 0.075, 0.075), DARK)
            sphere(planks, v3(sx * X, H + 0.045, sz * Z), 0.05, WARM, 10)
        box(planks, v3(sx * X, H - 0.05, 0), (0.035, 0.05, Z - 0.05), WARM)
        box(planks, v3(sx * X, 0.3, 0), (0.035, 0.09, Z - 0.05), WARM)
        for k in range(9):
            box(planks, v3(sx * X, 0.78 - 0.0, -Z + 0.18 + k * 0.12), (0.016, 0.24, 0.024), WHITE)
        box(planks, v3(sx * X, 1.03, -Z + 0.62), (0.036, 0.022, 0.6), WARM)
        box(planks, v3(sx * X, 0.72, -0.0 + 0.1), (0.036, 0.32, 0.03), WARM)
    for sz in (-1, 1):
        box(planks, v3(0, H - 0.05, sz * Z), (X - 0.05, 0.05, 0.035), WARM)
        box(planks, v3(0, 0.3, sz * Z), (X - 0.05, 0.09, 0.035), WARM)
    for k in range(15):                                         # headboard slats under a curved rail
        x = -X + 0.13 + k * (2 * X - 0.26) / 14
        h = 0.33 + 0.12 * math.cos(x / X * 1.4)
        box(planks, v3(x, 0.4 + h, -Z), (0.03, h, 0.014), WHITE)
    tube(planks, [v3(x, 0.4 + 2 * (0.33 + 0.12 * math.cos(x / X * 1.4)), -Z) for x in np.linspace(-X + 0.03, X - 0.03, 13)], [0.034] * 13, 8, [WARM] * 13, [(0, 0)] * 13)
    for k in range(12):
        box(planks, v3(0, 0.345, -Z + 0.14 + k * (2 * Z - 0.28) / 11), (X - 0.04, 0.012, 0.06), shade(WARM, 0.9))
    soft(solid, v3(0, 0.46, 0.0), (X - 0.06, 0.1, Z - 0.06), CREAM, e=(0.12, 0.4), seg=(44, 10), seam=hexc('#d8c8a8'))
    for i in range(4):
        for j in range(4):
            sphere(solid, v3(-0.78 + i * 0.52, 0.562, -0.75 + j * 0.5), 0.016, hexc('#d8c8a8'), 8, squash=(1, 0.4, 1))
    # a runner folded over the foot end, cushions at the head
    def R(u, v):
        x = -X - 0.02 + (2 * X + 0.04) * u
        over = max(0.0, abs(x) - (X - 0.12))
        return v3(math.copysign(min(abs(x), X - 0.05), x), 0.572 + 0.006 * math.sin(x * 11 + v * 5) - over * 1.2, 0.42 + 0.5 * v + 0.012 * math.sin(x * 5))
    sheet(paint, R, 30, 9, lambda u, v: shade(PAINT_WHITE, 0.7 if int(v * 9) in (1, 7) else 1.0), flip=False)
    pil = [(-0.72, 0.74, -0.84, 0.3, 0), (0.0, 0.74, -0.86, 0.3, 1), (0.72, 0.74, -0.84, 0.3, 0), (-0.38, 0.68, -0.62, 0.22, 2), (0.36, 0.68, -0.6, 0.22, 3)]
    for i, (x, y, z, s, k) in enumerate(pil):
        M = rot_y(0.12 * (i - 2)) @ rot_x(-0.42)
        tgt = paint if k in (0, 3) else solid
        col = PAINT_WHITE if tgt is paint else (CREAM if k == 1 else SUN)
        soft(tgt, v3(x, y, z), (s, s * 0.66, 0.085), col, e=(0.45, 0.45), seg=(22, 12), M=M, seam=CREAM)
    # gauze roof: drapes between the rails in three swags, with a hem all round
    def T(u, v):
        x, z = (2 * u - 1) * (X + 0.05), (2 * v - 1) * (Z + 0.05)
        return v3(x, H + 0.02 - 0.17 * abs(math.sin(math.pi * 3 * v)) ** 0.8 * (1 - 0.15 * (2 * u - 1) ** 2), z)
    sheet(canvas, T, 14, 36, lambda u, v: shade(CREAM, 1.04), wind=lambda u, v: (0.06 * abs(math.sin(math.pi * 3 * v)), 0.2))
    for sz in (-1, 1):
        sheet(cloth, lambda u, v, sz=sz: v3((2 * u - 1) * (X + 0.06), H + 0.03 - (0.2 + 0.03 * abs(math.sin(u * math.pi * 9))) * v, sz * (Z + 0.06) + 0.012 * math.sin(u * 40) * v), 54, 3, lambda u, v: shade(PAINT_WHITE, 1.0), wind=lambda u, v: (0.02 + 0.16 * v, 0.1))
    for sx in (-1, 1):
        sheet(cloth, lambda u, v, sx=sx: v3(sx * (X + 0.06) + 0.012 * math.sin(u * 40) * v, H + 0.03 - (0.2 + 0.03 * abs(math.sin(u * math.pi * 9))) * v, (2 * u - 1) * (Z + 0.06)), 54, 3, lambda u, v: shade(PAINT_WHITE, 1.0), wind=lambda u, v: (0.02 + 0.16 * v, 0.3))
    # curtains gathered at every post, tied at half height
    for sx in (-1, 1):
        for sz in (-1, 1):
            def C(u, v, sx=sx, sz=sz):
                y = H - 0.08 - (H - 0.2) * v
                tie = math.exp(-((v - 0.55) / 0.1) ** 2)
                w = (0.17 + 0.32 * (1 - v) ** 2 + 0.12 * max(0, v - 0.55)) * (1 - 0.75 * tie)
                fold = 0.045 * math.sin(u * math.pi * 7) * (1 - 0.6 * tie)
                x = X - 0.03 - w * u * (1.0 if True else 0)
                return v3(sx * x, y, sz * (Z - 0.075 - fold))
            sheet(canvas, C, 22, 22, lambda u, v: shade(CREAM, 0.93 + 0.12 * math.sin(u * math.pi * 7) ** 2), wind=lambda u, v: (0.04 + 0.16 * v * v, 0.2 * sx + 0.1 * sz))
            cylinder(paint, v3(sx * (X - 0.02), 1.13, sz * (Z - 0.075)), v3(sx * (X - 0.02), 1.19, sz * (Z - 0.075)), 0.075, 0.07, 12, PAINT_WHITE)
    out(emit, 'daybed', tri_planks=planks, canvas=canvas, cloth=cloth, solid=solid, paint=paint)


def bean_bag(emit):
    """Slumped bean bag with stitched panels and a handle. Sitting point 0.4 high in the hollow, back towards -Z."""
    paint, solid = MB(), MB()
    n, m = 32, 18

    def P(a, t):
        ca, sa = math.cos(a), math.sin(a)
        r = 0.5 * math.sin(math.pi * min(1, 0.03 + 0.97 * t)) ** 0.55 * (1 - 0.35 * t)
        crease = 1 - 0.03 * math.exp(-((((a / math.tau * 6) % 1) - 0.5) / 0.09) ** 2)
        y = 0.62 * (0.5 - 0.5 * math.cos(math.pi * t)) ** 0.9
        x, z = ca * r * 1.02 * crease, sa * r * crease
        back = max(0, -z / 0.5)
        y = y * (0.72 + 0.62 * back) - 0.1 * math.exp(-((x / 0.24) ** 2 + ((z - 0.06) / 0.24) ** 2)) * t ** 3
        return v3(x, max(0.0, y), z - 0.12 * back * t)
    ids = [[None] * n for _ in range(m + 1)]
    for j in range(m + 1):
        for i in range(n):
            a, t = math.tau * i / n, j / m
            p, q, s = P(a, t), P(a + 0.02, t), P(a, min(1, t + 0.02) if t < 0.98 else t - 0.02)
            nn = np.cross(s - p, q - p) * (1 if t < 0.98 else -1)
            nn = norm(nn) if np.linalg.norm(nn) > 1e-9 else UP
            ids[j][i] = paint.add(p, nn, shade(PAINT_WHITE, (0.72 + 0.3 * t) * (0.86 if int(a / math.tau * 6) % 2 else 1.0)), (-1, 0))
    for j in range(m):
        for i in range(n):
            k = (i + 1) % n
            paint.quad(ids[j][i], ids[j + 1][i], ids[j + 1][k], ids[j][k])
    for k in range(6):
        a = math.tau * (k + 0.0) / 6
        tube(solid, [P(a, t) + norm(P(a, t) - v3(0, 0.25, 0)) * 0.002 for t in np.linspace(0.06, 0.99, 16)], [0.0065] * 16, 5, [CREAM] * 16, [(0, 0)] * 16)
    top = P(math.tau * 0.75, 0.9)
    pipe(solid, [top + v3(-0.07, 0, -0.02), top + v3(-0.05, 0.075, -0.05), top + v3(0.05, 0.075, -0.05), top + v3(0.07, 0, -0.02)], 0.012, CREAM, 6, bend=0.04)
    out(emit, 'beanBag', paint=paint, solid=solid)


def hammock(emit):
    """Woven hammock with spreader bars, a fringe and a pillow between two raking posts along X. Lying height 0.66 at the middle, which hangs nearly flat so that a straight body rests on it; the head goes to -X."""
    planks, cloth, canvas, solid = MB(), MB(), MB(), MB()
    for sx in (-1, 1):
        pts = [v3(sx * 1.98, -0.6, 0), v3(sx * 1.86, 0.5, 0), v3(sx * 1.66, 1.9, 0)]
        tube(planks, pts, [0.1, 0.088, 0.072], 10, [DARK, WARM, WARM], [(0, 0)] * 3)
        sphere(planks, v3(sx * 1.65, 1.92, 0), 0.07, WARM, 10, squash=(1, 0.5, 1))
        lashing(solid, v3(sx * 1.708, 1.56, 0), 0.084, ROPE, 0.15)
        torus(solid, v3(sx * 1.6, 1.55, 0), 0.04, 0.01, STEEL, 14, 6, M=rot_x(math.pi / 2))
        cylinder(planks, v3(sx * 1.88, 0.15, 0), v3(sx * 1.45, -0.1, 0), 0.05, 0.045, 7, DARK)
    L, W = 1.02, 0.44

    def P(u, v):
        s = 2 * v - 1
        x = (2 * u - 1) * L
        return v3(x, 1.02 - 0.44 * (1 - abs(x / L) ** 3.2) + 0.13 * s * s * (1 - (x / L) ** 2) - 0.0 * s, W * s * (1 - 0.1 * (1 - (x / L) ** 2)))
    band = [1.0, 1.0, 0.62, 1.0, 0.8, 0.62, 0.8, 1.0, 0.62, 1.0, 1.0]
    sheet(cloth, P, 30, 11, lambda u, v: shade(PAINT_WHITE, band[min(10, int(v * 11))] * (0.94 + 0.06 * (int(u * 30) % 2))), wind=lambda u, v: (0.03 * math.sin(math.pi * u), 0.0), flat=True)
    for sx in (-1, 1):
        e = P(0 if sx < 0 else 1, 0.5)
        cylinder(planks, v3(e[0], 1.022, -W - 0.05), v3(e[0], 1.022, W + 0.05), 0.02, 0.02, 9, WHITE)
        for s in (-1, 1):
            sphere(planks, v3(e[0], 1.022, s * (W + 0.055)), 0.028, WARM, 8)
        for k in range(9):
            z = -W + 2 * W * k / 8
            rope(solid, v3(e[0], 1.022, z), v3(sx * 1.57, 1.55, 0), 0.015, 0.0065, 4, 4)
    for s in (0.0, 1.0):                                       # macrame fringe on both long edges
        for i in range(44):
            u = (i + 0.5) / 44
            p = P(u, s)
            q = P(min(1, u + 0.5 / 44), s)
            l = 0.13 + 0.05 * abs(math.sin(u * math.pi * 11))
            sheet(canvas, lambda a, b: p + (q - p) * 1.4 * (a - 0.5) + v3(0, -l * b, 0.012 * (1 if s else -1)), 1, 3, lambda a, b: shade(CREAM, 1.02 - 0.15 * (b < 0.2)), wind=lambda a, b: (0.03 + 0.3 * b, 0.05 * i))
    soft(solid, P(0.17, 0.5) + v3(0.0, 0.02, 0), (0.15, 0.045, 0.27), CREAM, e=(0.4, 0.65), seg=(20, 8), M=rot_z(-0.25), seam=CORAL)
    out(emit, 'hammock', tri_planks=planks, cloth=cloth, canvas=canvas, solid=solid)


# ------------------------------------------------------------------ cool boxes, floats, balls
def coolers(emit):
    """Rounded cool box; the lid is its own model (origin on the hinge, at (0, 0.36, -0.2) of the box)."""
    paint, solid = MB(), MB()
    soft(paint, v3(0, 0.19, 0), (0.36, 0.17, 0.225), PAINT_WHITE, e=(0.22, 0.2), seg=(32, 10))
    box(solid, v3(0, 0.33, 0), (0.345, 0.02, 0.21), CREAM)
    box(solid, v3(0, 0.352, 0), (0.31, 0.003, 0.175), hexc('#dcecef'))
    rng = random.Random(6)
    for k in range(34):
        box(solid, v3(rng.uniform(-0.28, 0.28), 0.358 + rng.uniform(0, 0.012), rng.uniform(-0.145, 0.145)), (0.022, 0.018, 0.02), shade(hexc('#e3f3f7'), rng.uniform(0.92, 1.08)), M=rot_y(rng.random() * 3) @ rot_x(rng.random()), ch=0)
    for k, (x, z, c) in enumerate(((-0.2, 0.05, hexc('#4f9a63')), (-0.08, -0.06, hexc('#c9663a')), (0.05, 0.07, hexc('#4f9a63')), (0.2, -0.04, hexc('#3f8fb4')))):
        bottle(solid, v3(x, 0.27, z), c, 0.22, 0.033, M=rot_z(0.25 * (1 if k % 2 else -1)) @ rot_x(0.3), cap=[SUN, CREAM][k % 2])
    for s in (-1, 1):
        pipe(solid, [v3(s * 0.36, 0.24, -0.1), v3(s * 0.405, 0.24, -0.1), v3(s * 0.405, 0.24, 0.1), v3(s * 0.36, 0.24, 0.1)], 0.014, CREAM, 7, bend=0.03)
        for z in (-0.12, 0.12):
            box(solid, v3(s * 0.26, 0.015, z), (0.04, 0.018, 0.03), BLACK)
        box(solid, v3(s * 0.2, 0.3, 0.226), (0.028, 0.045, 0.01), CREAM)
    box(solid, v3(0, 0.19, 0.227), (0.12, 0.05, 0.006), CREAM)
    for k in range(3):
        box(solid, v3(0, 0.165 + k * 0.025, 0.235), (0.09 - 0.018 * k, 0.007, 0.003), SKY, ch=0)
    cylinder(solid, v3(0.28, 0.07, 0.22), v3(0.28, 0.07, 0.25), 0.017, 0.015, 9, CREAM)
    out(emit, 'cooler', paint=paint, solid=solid)
    lid = MB(); trim = MB()
    soft(lid, v3(0, 0.035, 0.2), (0.372, 0.052, 0.238), PAINT_WHITE, e=(0.22, 0.35), seg=(32, 8))
    soft(trim, v3(0, 0.012, 0.2), (0.376, 0.016, 0.242), CREAM, e=(0.22, 0.4), seg=(32, 4))
    pipe(trim, [v3(-0.12, 0.075, 0.2), v3(-0.1, 0.12, 0.2), v3(0.1, 0.12, 0.2), v3(0.12, 0.075, 0.2)], 0.013, CREAM, 7, bend=0.03)
    out(emit, 'coolerLid', paint=lid, solid=trim)


def floats(emit):
    """Swim ring like an iced doughnut, a flamingo for the shallows, an air bed, a proper beach ball."""
    ring = MB()
    R, r, n, m = 0.36, 0.125, 40, 16
    rng = random.Random(3)
    ids = []
    for i in range(n):
        a = math.tau * i / n
        row = []
        for j in range(m):
            b = math.tau * j / m
            d = v3(math.cos(a) * math.cos(b), math.sin(b), math.sin(a) * math.cos(b))
            drip = 0.1 + 0.22 * math.sin(a * 7 + 1) + 0.12 * math.sin(a * 11)
            iced = math.sin(b) > drip - 0.1
            c = hexc('#f59ab0') if iced else hexc('#e9b872')
            rr = r * (1.0 if iced else 0.955)
            row.append(ring.add(v3(math.cos(a) * R, 0.12, math.sin(a) * R) + d * rr, d, shade(c, 0.86 + 0.14 * (d[1] + 1) / 2), (-1, 0)))
        ids.append(row)
    for i in range(n):
        for j in range(m):
            ring.quad(ids[i][j], ids[i][(j + 1) % m], ids[(i + 1) % n][(j + 1) % m], ids[(i + 1) % n][j])
    for k in range(46):
        a, b = rng.random() * math.tau, rng.uniform(0.75, 2.4)
        d = v3(math.cos(a) * math.cos(b), math.sin(b), math.sin(a) * math.cos(b))
        c = v3(math.cos(a) * R, 0.12, math.sin(a) * R) + d * r
        t = norm(np.cross(d, v3(rng.random() - 0.5, rng.random() - 0.5, rng.random() - 0.5)))
        cylinder(ring, c - t * 0.017, c + t * 0.017, 0.006, 0.006, 5, rng.choice([SUN, PAINT_WHITE, SKY, CORAL, LEAF]))
    cylinder(ring, v3(R + r, 0.09, 0), v3(R + r + 0.018, 0.088, 0), 0.013, 0.01, 8, CREAM)
    out(emit, 'swimRing', solid=ring)

    fl, bits = MB(), MB()
    pk, dk = hexc('#f48ba2'), hexc('#e4687f')
    torus(fl, v3(0, 0.02, 0), 0.52, 0.19, pk, 40, 14)
    disc(fl, v3(0, -0.02, 0), 0.4, shade(pk, 0.9), 28)
    for s in (-1, 1):                                          # wings
        for k in range(4):
            soft(fl, v3(s * (0.62 + 0.02 * k), 0.16 + 0.045 * (3 - k), -0.12 - 0.12 * k), (0.07, 0.1 - 0.012 * k, 0.25), mix(pk, PAINT_WHITE, 0.12 * k), e=(0.8, 0.8), seg=(16, 8), M=rot_y(s * 0.25) @ rot_z(-s * 0.35))
    for k in range(5):                                         # tail
        soft(fl, v3((k - 2) * 0.07, 0.24, -0.62), (0.05, 0.15, 0.045), mix(pk, dk, (k % 2) * 0.6), e=(0.9, 0.9), seg=(12, 8), M=rot_z(-(k - 2) * 0.22) @ rot_x(-0.45))
    neck = [v3(0, 0.05, 0.5), v3(0, 0.36, 0.66), v3(0, 0.66, 0.62), v3(0, 0.92, 0.46), v3(0, 1.13, 0.47), v3(0, 1.22, 0.6), v3(0, 1.17, 0.73)]
    fine = []
    for i in range(len(neck) - 1):
        p0, p1, p2, p3 = neck[max(0, i - 1)], neck[i], neck[i + 1], neck[min(len(neck) - 1, i + 2)]
        for t in np.linspace(0, 1, 6, endpoint=False):
            fine.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    fine.append(neck[-1])
    rr = [0.17 - 0.09 * min(1, i / 18) for i in range(len(fine))]
    tube(fl, fine, rr, 14, [pk] * len(fine), [(0, 0)] * len(fine))
    soft(fl, v3(0, 1.17, 0.68), (0.1, 0.1, 0.14), pk, e=(0.95, 0.95), seg=(18, 12), M=rot_x(0.35))
    tube(bits, [v3(0, 1.14, 0.78), v3(0, 1.1, 0.88), v3(0, 1.0, 0.94), v3(0, 0.93, 0.92)], [0.055, 0.05, 0.035, 0.012], 12, [CREAM, CREAM, BLACK, BLACK], [(0, 0)] * 4)
    for s in (-1, 1):
        sphere(bits, v3(s * 0.085, 1.21, 0.72), 0.02, BLACK, 10)
        sphere(bits, v3(s * 0.097, 1.217, 0.728), 0.006, PAINT_WHITE, 6)
    out(emit, 'flamingo', solid=fl, solid_b=bits)

    bed, trim = MB(), MB()
    for k in range(6):
        x = -0.375 + k * 0.15
        soft(bed, v3(x, 0.07, 0.12), (0.078, 0.065, 0.92), PAINT_WHITE if k % 2 else shade(PAINT_WHITE, 0.72), e=(0.35, 0.95), seg=(16, 10))
    soft(bed, v3(0, 0.12, -0.92), (0.44, 0.095, 0.17), PAINT_WHITE, e=(0.35, 0.95), seg=(28, 10))
    cylinder(trim, v3(0.42, 0.14, -0.92), v3(0.435, 0.16, -0.92), 0.014, 0.01, 8, CREAM)
    out(emit, 'airBed', paint=bed, solid=trim)

    ball = MB()
    cols = [CORAL, PAINT_WHITE, SUN, PAINT_WHITE, SKY, PAINT_WHITE]
    seg, rings = 48, 20
    for j in range(seg):
        ids = []
        for i in range(rings + 1):
            th = math.pi * i / rings
            row = []
            for jj in (j, j + 1):
                ph = math.tau * jj / seg
                d = v3(math.sin(th) * math.cos(ph), math.cos(th), math.sin(th) * math.sin(ph))
                row.append(ball.add(v3(0, 0.28, 0) + d * 0.28, d, PAINT_WHITE if i <= 1 or i >= rings - 1 else cols[(j // 8) % 6], (-1, 0)))
            ids.append(row)
        for i in range(rings):
            ball.quad(ids[i][0], ids[i][1], ids[i + 1][1], ids[i + 1][0])
    for k in range(6):
        a = math.tau * k / 6
        tube(ball, [v3(0, 0.28, 0) + v3(math.sin(t) * math.cos(a), math.cos(t), math.sin(t) * math.sin(a)) * 0.2805 for t in np.linspace(0.15, math.pi - 0.15, 17)], [0.0025] * 17, 4, [shade(CREAM, 0.85)] * 17, [(0, 0)] * 17, cap=False)
    cylinder(ball, v3(0, 0.555, 0), v3(0, 0.566, 0), 0.014, 0.01, 10, CREAM)
    emit('beachBall', 'solid', 0, ball)


# ------------------------------------------------------------------ boats on the sand
def hull_surface(mb, L, beam, depth, sheer, keel, col, inner=False, n=36, m=14, off=0.0, sharp=2.4):
    """Lofted double-ended hull along X, the sections from gunwale to gunwale; off moves it inwards."""
    rows = []
    for i in range(n + 1):
        t = 2 * i / n - 1
        w = beam * max(0.0, 1 - abs(t) ** sharp) ** 0.75 - off
        w = max(w, 0.004)
        top = sheer(t)
        bot = keel(t) + off
        row = []
        for j in range(m + 1):
            a = math.pi * j / m
            z = -math.cos(a) * w
            y = top - (top - bot) * math.sin(a) ** 0.72
            row.append((v3(t * (L / 2 - off), y, z), i / n, j / m))
        rows.append(row)
    pts = [[r[0] for r in row] for row in rows]
    ids = []
    for i, row in enumerate(rows):
        line = []
        for j, (p, u, v) in enumerate(row):
            du = pts[min(n, i + 1)][j] - pts[max(0, i - 1)][j]
            dv = pts[i][min(m, j + 1)] - pts[i][max(0, j - 1)]
            nn = np.cross(du, dv)
            nn = nn / (np.linalg.norm(nn) + 1e-9) * (1 if not inner else -1)
            line.append(mb.add(p, nn, col(u, v), (-1, 0)))
        ids.append(line)
    for i in range(n):
        for j in range(m):
            q = (ids[i][j], ids[i + 1][j], ids[i + 1][j + 1], ids[i][j + 1])
            mb.quad(*(q if not inner else q[::-1]))
    return pts


def canoe(emit, loose=False):
    """Outrigger canoe 5.4 m long, painted hull with a cream band and an eye on the bow, thwarts, paddles, a lashed float.
    `loose`: ready to be paddled, with a slatted floor, and the paddle and the chocks as models of their own."""
    paint, solid, planks = MB(), MB(), MB()
    oar, blocks = (MB(), MB()) if loose else (planks, planks)
    L = 5.4
    sheer = lambda t: 0.5 + 0.3 * abs(t) ** 3.2
    keel = lambda t: 0.02 + 0.34 * abs(t) ** 5
    hull_surface(paint, L, 0.38, 0.5, sheer, keel, lambda u, v: shade(PAINT_WHITE, 0.62) if 0.3 < v < 0.7 else shade(PAINT_WHITE, 1.0), n=44)
    hull_surface(planks, L, 0.38, 0.5, sheer, keel, lambda u, v: shade(WARM, 0.8 + 0.2 * abs(2 * v - 1)), inner=True, off=0.026, n=44)
    for s in (-1, 1):                                          # gunwales and the painted band below them
        pts = [v3(t * L / 2, sheer(t) + 0.008, s * (0.38 * max(0, 1 - abs(t) ** 2.4) ** 0.75 + 0.004)) for t in np.linspace(-1, 1, 41)]
        tube(planks, pts, [0.022] * 41, 7, [WHITE] * 41, [(0, 0)] * 41)
        pts = [v3(t * L / 2 * 0.985, sheer(t) - 0.075, s * (0.38 * max(0, 1 - abs(t) ** 2.4) ** 0.75 + 0.004)) for t in np.linspace(-0.97, 0.97, 41)]
        tube(solid, pts, [0.013] * 41, 6, [CREAM] * 41, [(0, 0)] * 41)
    for s in (-1, 1):                                          # raised end pieces with a carved scroll
        e = v3(s * L / 2, 0.8, 0)
        tube(planks, [e + v3(-s * 0.3, -0.12, 0), e + v3(-s * 0.05, 0.02, 0), e + v3(s * 0.12, 0.2, 0), e + v3(s * 0.1, 0.36, 0), e + v3(-s * 0.02, 0.38, 0), e + v3(-s * 0.04, 0.29, 0)], [0.05, 0.055, 0.05, 0.04, 0.032, 0.018], 9, [WARM] * 6, [(0, 0)] * 6)
        lashing(solid, e + v3(0.0, 0.05, 0), 0.06, ROPE, 0.06)
        for k in range(5):
            a = v3(s * (L / 2 - 0.62 - 0.1 * k), sheer(1 - 0.25 - 0.037 * k) - 0.0, 0)
        for z in (-1, 1):
            c = v3(s * 2.2, 0.47, z * 0.2)
    for x in (-1.5, -0.45, 0.6, 1.6):                           # thwarts
        w = 0.38 * (1 - abs(2 * x / L) ** 2.4) ** 0.75
        box(planks, v3(x, 0.42, 0), (0.09, 0.014, w - 0.022), WHITE)
    # outrigger on two curved arms (on the -Z side)
    fl = [v3(x, 0.1 + 0.16 * abs(x / 1.6) ** 4, -1.35) for x in np.linspace(-1.6, 1.6, 17)]
    tube(paint, fl, [0.03 + 0.07 * (1 - abs(x / 1.6) ** 3) for x in np.linspace(-1.6, 1.6, 17)], 10, [PAINT_WHITE] * 17, [(0, 0)] * 17)
    for x in (-0.95, 0.95):
        pts = [v3(x, 0.55, 0.5), v3(x, 0.6, 0.1), v3(x, 0.62, -0.5), v3(x, 0.5, -1.05), v3(x, 0.2, -1.35)]
        fine = [pts[0]]
        for i in range(4):
            p0, p1, p2, p3 = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(4, i + 2)]
            for t in (0.25, 0.5, 0.75, 1.0):
                fine.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
        tube(planks, fine, [0.032] * len(fine), 8, [WARM] * len(fine), [(0, 0)] * len(fine))
        for z in (0.36, -0.36):
            for d in (-0.03, 0.03):
                torus(solid, v3(x + d, 0.56, z), 0.055, 0.011, ROPE, 12, 5, M=rot_z(math.pi / 2))
        torus(solid, v3(x, 0.17, -1.35), 0.1, 0.012, ROPE, 14, 5, M=rot_z(math.pi / 2))
        torus(solid, v3(x + 0.03, 0.17, -1.35), 0.1, 0.012, ROPE, 14, 5, M=rot_z(math.pi / 2))
    # two paddles inside, a bailer, a coiled painter
    for k, (y, r) in enumerate(((0.47, 0.05), (0.49, -0.07))):
        if loose and k:
            break
        M = np.eye(3) if loose else rot_y(r) @ rot_z(0.02)
        o = v3(0, 0, 0) if loose else v3(-0.1, y, 0.05 - 0.12 * k)      # by itself: along X, its blade at +X, the grip at x = -0.76
        cylinder(oar, o + M @ v3(-0.75, 0, 0), o + M @ v3(0.42, 0, 0), 0.015, 0.015, 8, WHITE)
        soft(oar, o + M @ v3(0.7, 0, 0), (0.3, 0.012, 0.085), WARM, e=(0.75, 0.6), seg=(18, 4), M=M)
        cylinder(oar, o + M @ v3(-0.76, 0, -0.05), o + M @ v3(-0.76, 0, 0.05), 0.013, 0.013, 7, WARM)
    if loose:                                                  # bottom boards above the bilge, so the sea is never seen inside
        for x in np.linspace(-1.79, 1.79, 21):
            w = 0.38 * (1 - abs(2 * x / L) ** 2.4) ** 0.75
            box(planks, v3(x, 0.2 + 0.05 * abs(x / 2) ** 4, 0), (0.082, 0.009, w * 0.74), shade(WARM, 0.86 + 0.14 * ((x * 7.3) % 1)))
    coil(solid, v3(2.0, 0.45, 0), 0.12, 0.013, 4, ROPE, thick=0.02)
    for s in (-1, 1):                                          # eyes on the bow
        c = v3(2.13, 0.54, s * 0.222)
        n = norm(v3(0.35, 0.05, s))
        disc(solid, c + n * 0.006, 0.062, CREAM, 18, n=n)
        disc(solid, c + n * 0.009, 0.034, BLACK, 14, n=n)
    # chocks that keep it upright on the sand
    for x in (-1.3, 1.3):
        for s in (-1, 1):
            box(blocks, v3(x, 0.05, s * 0.27), (0.07, 0.1, 0.05), DARK, M=rot_x(-s * 0.5))
    out(emit, 'canoe', paint=paint, solid=solid, tri_planks=planks)
    if loose:
        out(emit, 'canoePaddle', tri_wood_whole=oar)
        out(emit, 'canoeChocks', tri_planks=blocks)


def kayak(emit, loose=False):
    """Sea kayak 4 m long: moulded hull, deck with two hatches, seat, bungee lines and a two-bladed paddle (`loose`: a model of its own)."""
    paint, solid = MB(), MB()
    oar = MB() if loose else solid
    L = 4.0
    sheer = lambda t: 0.27 + 0.13 * abs(t) ** 3
    keel = lambda t: 0.0 + 0.3 * abs(t) ** 4.5
    hull_surface(paint, L, 0.33, 0.28, sheer, keel, lambda u, v: shade(PAINT_WHITE, 0.95), n=40, sharp=2.0)
    n, m = 40, 12
    beam = lambda t: 0.33 * max(0.0, 1 - abs(t) ** 2.0) ** 0.75
    crown = lambda t: 0.1 * (1 - 0.5 * abs(t))
    P = lambda t, s: v3(t * L / 2, sheer(t) + crown(t) * (1 - s * s) * min(1, beam(t) / 0.12), s * max(0.004, beam(t)))
    ids = [[None] * (m + 1) for _ in range(n + 1)]
    for i in range(n + 1):
        for j in range(m + 1):
            t, s = 2 * i / n - 1, 2 * j / m - 1
            ids[i][j] = paint.add(P(t, s), norm(v3(0, 1, s * 0.7)), shade(PAINT_WHITE, 1.05) if abs(s) > 0.5 or t < 0.35 else PAINT_WHITE, (-1, 0))
    for i in range(n):
        for j in range(m):
            t, s = 2 * (i + 0.5) / n - 1, 2 * (j + 0.5) / m - 1
            if ((t * L / 2 + 0.1) / 0.4) ** 2 + (s * beam(t) / 0.22) ** 2 < 1:
                continue
            paint.quad(ids[i][j], ids[i][j + 1], ids[i + 1][j + 1], ids[i + 1][j])
    for s in (-1, 1):                                          # the seam between hull and deck
        pts = [v3(t * L / 2, sheer(t), s * (beam(t) + 0.004)) for t in np.linspace(-1, 1, 41)]
        tube(solid, pts, [0.011] * 41, 6, [CREAM] * 41, [(0, 0)] * 41)
    # cockpit: rim, tub, seat with a back
    rim = [v3(-0.1 + math.cos(a) * 0.43, 0.372 - 0.02 * math.cos(a), math.sin(a) * 0.235) for a in np.linspace(0, math.tau, 33)]
    tube(solid, rim, [0.018] * 33, 7, [BLACK] * 33, [(0, 0)] * 33, cap=False)
    low = [v3(-0.1 + math.cos(a) * 0.4, 0.1, math.sin(a) * 0.2) for a in np.linspace(0, math.tau, 33)]
    for s in (1, -1):                                          # the wall of the tub, seen from inside and from below
        A, B = ([solid.add(p, norm(v3(-0.1, 0.4, 0) - p) * s, c, (-1, 0)) for p in ring] for ring, c in ((rim, hexc('#2f363b')), (low, hexc('#1c2024'))))
        for i in range(32):
            q = (A[i], B[i], B[i + 1], A[i + 1])
            solid.quad(*(q if s > 0 else q[::-1]))
    lathe(solid, [(0.42, 0.1), (0.001, 0.1)], 24, hexc('#1c2024'), at=(-0.1, 0, 0), M=np.diag([1.0, 1.0, 0.5]))
    soft(solid, v3(-0.18, 0.12, 0), (0.24, 0.03, 0.18), hexc('#3a4248'), e=(0.3, 0.6), seg=(18, 6))
    soft(solid, v3(-0.43, 0.29, 0), (0.028, 0.14, 0.16), hexc('#3a4248'), e=(0.5, 0.5), seg=(16, 8), M=rot_z(0.22))
    for x, r in ((0.98, 0.13), (-1.05, 0.15)):
        y = P(x * 2 / L, 0)[1]
        cylinder(solid, v3(x, y - 0.03, 0), v3(x, y + 0.012, 0), r, r * 0.94, 22, BLACK)
        for k in range(3):
            box(solid, v3(x, y + 0.017, 0), (r * 0.75, 0.005, 0.009), hexc('#3a4248'), M=rot_y(k * math.pi / 3), ch=0)
    for x0, x1 in ((0.45, 0.62), (0.62, 0.45), (0.62, 0.8), (0.8, 0.62)):
        a, b = P(x0 * 2 / L, 0.75), P(x1 * 2 / L, -0.75)
        c = P((x0 + x1) / L, 0)
        pipe(solid, [a + UP * 0.012, c + UP * 0.014, b + UP * 0.012], 0.005, BLACK, 5)
    for t in (-0.93, 0.93):
        p = P(t, 0)
        pipe(solid, [p + v3(-0.04, 0.0, 0), p + v3(-0.02, 0.06, 0), p + v3(0.02, 0.06, 0), p + v3(0.04, 0, 0)], 0.007, CORAL, 6, bend=0.02)
    M = np.eye(3) if loose else rot_y(0.42)
    o = v3(0, 0, 0) if loose else v3(0.35, 0.425, 0)
    cylinder(oar, o + M @ v3(-0.85, 0, 0), o + M @ v3(0.85, 0, 0), 0.0155, 0.0155, 9, BLACK)
    for s in (-1, 1):
        soft(oar, o + M @ v3(s * 1.06, 0, 0), (0.24, 0.012, 0.09), SUN, e=(0.7, 0.6), seg=(18, 4), M=M @ rot_x(0.5 * s + 0.3))
        torus(oar, o + M @ v3(s * 0.8, 0, 0), 0.019, 0.006, CREAM, 12, 5, M=M @ rot_z(math.pi / 2))
    out(emit, 'kayak', paint=paint, solid=solid)
    if loose:
        out(emit, 'kayakPaddle', solid=oar)


def anchor(emit):
    """Old admiralty anchor half sunk in the sand with a length of chain running off into it."""
    solid, planks = MB(), MB()
    M = rot_z(1.02) @ rot_x(0.3)
    o = v3(-0.55, 0.12, 0)
    rust, dark = hexc('#7a4a34'), hexc('#4a3a34')
    n = 14
    pts = [o + M @ v3(0, 1.75 * i / n, 0) for i in range(n + 1)]
    tube(solid, pts, [0.075 - 0.028 * i / n for i in range(n + 1)], 8, [rust if i % 3 else dark for i in range(n + 1)], [(0, 0)] * (n + 1))
    lathe(solid, [(0.075, 1.62), (0.085, 1.66), (0.085, 1.76), (0.07, 1.8)], 10, dark, at=o, M=M, cap=True)
    torus(solid, o + M @ v3(0, 1.93, 0), 0.15, 0.027, rust, 22, 8, M=M @ rot_x(math.pi / 2))
    tube(planks, [o + M @ v3(0, 1.52, z) for z in (-0.72, -0.35, 0, 0.35, 0.72)], [0.045, 0.062, 0.078, 0.062, 0.045], 8, [DARK, WARM, WARM, WARM, DARK], [(0, 0)] * 5)
    for z in (-0.42, -0.14, 0.14, 0.42):
        cylinder(solid, o + M @ v3(0, 1.52, z - 0.02), o + M @ v3(0, 1.52, z + 0.02), 0.077, 0.077, 10, dark, cap=False)
    for s in (-1, 1):
        arc = [o + M @ v3(s * 0.82 * math.sin(a), 0.8 - 0.8 * math.cos(a), 0) for a in np.linspace(0, 1.3, 11)]
        tube(solid, arc, [0.078 - 0.035 * i / 10 for i in range(11)], 8, [dark if i % 3 else rust for i in range(11)], [(0, 0)] * 11)
        tip = o + M @ v3(s * 0.82 * math.sin(1.18), 0.8 - 0.8 * math.cos(1.18), 0)
        F = M @ rot_z(s * 1.18)
        plate_mb = MB()
        plate(plate_mb, [(-0.02, -0.17), (0.2, -0.02), (0.24, 0.0), (0.2, 0.02), (-0.02, 0.17), (-0.1, 0.0)], 0.035, rust)
        solid.merge(plate_mb, M=F @ (rot_y(0) if s > 0 else rot_y(math.pi)) @ rot_x(math.pi / 2), t=tip)
    # chain: links every 0.115 m along a curve that drops to the sand and wanders off
    p = o + M @ v3(0, 2.06, 0)
    path = [p, p + v3(0.1, -0.3, 0.05), v3(p[0] + 0.2, 0.05, 0.16), v3(p[0] + 0.5, 0.025, 0.36), v3(p[0] + 0.72, 0.025, 0.24), v3(p[0] + 0.98, 0.0, 0.42), v3(p[0] + 1.2, -0.1, 0.6)]
    acc, k = 0.0, 0
    for a, b in zip(path, path[1:]):
        l = float(np.linalg.norm(b - a))
        d = (b - a) / l
        side = norm(np.cross(d, UP if abs(d[1]) < 0.9 else v3(1, 0, 0)))
        up = np.cross(side, d)
        while acc < l:
            T = np.column_stack([d, up, side] if k % 2 else [d, side, -up])
            torus(solid, a + d * acc, 0.05, 0.0135, rust if k % 3 else dark, 12, 6, M=T @ np.diag([1.45, 1.0, 0.85]))
            acc += 0.1
            k += 1
        acc -= l
    rng = random.Random(4)
    for k in range(16):                                        # barnacles
        q = o + M @ v3(rng.uniform(-0.06, 0.06), rng.uniform(0.1, 1.2), 0.06)
        lathe(solid, [(0.02, 0), (0.012, 0.018), (0.006, 0.012)], 7, CREAM, at=q, M=M @ rot_x(math.pi / 2))
    out(emit, 'anchor', solid=solid, tri_planks=planks)


# ------------------------------------------------------------------ light, carving, thatch, washing
def tiki_torch(emit):
    bamboo, solid, glow, planks = MB(), MB(), MB(), MB()
    for k in range(4):
        y0, y1 = (-0.4, 0.3, 0.82, 1.28)[k], (0.3, 0.82, 1.28, 1.6)[k]
        cylinder(bamboo, v3(0, y0, 0), v3(0, y1, 0), 0.031, 0.029, 10, shade(WHITE, 0.95 + 0.04 * (k % 2)))
        lathe(bamboo, [(0.031, y1 - 0.012), (0.036, y1), (0.031, y1 + 0.012)], 10, shade(WHITE, 0.75))
    wick = [hexc('#b98b52'), hexc('#8f6538'), hexc('#d3a869')]
    for k in range(12):                                        # woven basket
        y = 1.55 + k * 0.021
        r = 0.045 + 0.05 * math.sin(math.pi * min(1, 0.15 + k / 15)) + 0.012 * (k > 9)
        pts = [v3(math.cos(a) * (r + 0.005 * (1 if (i + k) % 2 else -1)), y, math.sin(a) * (r + 0.005 * (1 if (i + k) % 2 else -1))) for i, a in enumerate(np.linspace(0, math.tau, 19))]
        tube(solid, pts, [0.0115] * 19, 5, [wick[(k + i // 2) % 3] for i in range(19)], [(0, 0)] * 19, cap=False)
    lathe(solid, [(0.06, 1.62), (0.066, 1.78), (0.058, 1.8), (0.02, 1.8)], 14, IRON, cap=True)
    cylinder(solid, v3(0, 1.79, 0), v3(0, 1.835, 0), 0.016, 0.014, 8, hexc('#3a3230'))
    lashing(solid, v3(0, 1.5, 0), 0.038, ROPE, 0.07)
    lathe(glow, [(0.022, 1.815), (0.05, 1.86), (0.055, 1.9), (0.036, 1.98), (0.014, 2.06), (0.003, 2.12)], 10, FLAME, cols=[hexc('#ff7a1a'), hexc('#ff9a2e'), hexc('#ffb347'), hexc('#ffd66b'), hexc('#fff0a8'), hexc('#fff6cc')], cap=True)
    lathe(glow, [(0.012, 1.83), (0.028, 1.88), (0.016, 1.96), (0.002, 2.02)], 8, FLAME, at=(0.03, 0, 0.012), cols=[hexc('#ff7a1a'), hexc('#ffb347'), hexc('#ffd66b'), hexc('#fff0a8')], cap=True)
    out(emit, 'tikiTorch', tri_bamboo=bamboo, solid=solid, glow=glow)


def tiki_totem(emit, name, seed):
    """Carved pole of three stacked masks: brows, almond eyes, cheeks, bared teeth, ears with rings, a feather crest."""
    rng = random.Random(seed)
    planks, solid = MB(), MB()
    acc = [CORAL, SKY, SUN, PAINT_WHITE]
    lathe(planks, [(0.38, -0.4), (0.4, 0.02), (0.36, 0.08), (0.3, 0.12)], 14, DARK, cols=[DARK, DARK, WARM, WARM])
    y = 0.1
    for k in range(3):
        h = rng.uniform(0.78, 0.9)
        r = 0.31 - 0.022 * k
        tone = shade(WARM, (0.86, 1.0, 0.93)[(k + seed) % 3])
        lathe(planks, [(r * 0.9, y), (r * 1.0, y + 0.05), (r * 1.06, y + h * 0.3), (r * 1.0, y + h * 0.62), (r * 1.05, y + h * 0.86), (r * 0.92, y + h)], 18, tone)
        for dy in (0.02, h - 0.03):
            torus(solid, v3(0, y + dy, 0), r * 0.97, 0.024, acc[(seed + k) % 3], 20, 6)
        for i in range(12):                                    # carved notches between the masks
            a = math.tau * i / 12
            box(solid, v3(math.cos(a) * r * 1.0, y + h - 0.07, math.sin(a) * r * 1.0), (0.012, 0.022, 0.03), acc[3] if i % 2 else acc[(k + 1) % 3], M=rot_y(-a) @ rot_x(0.6), ch=0)
        fy = y + h * 0.6
        for s in (-1, 1):
            tube(planks, [v3(s * 0.02, fy + 0.1, r * 1.06), v3(s * r * 0.45, fy + 0.17, r * 0.98), v3(s * r * 0.92, fy + 0.08, r * 0.55)], [0.04, 0.052, 0.03], 8, [shade(tone, 0.8)] * 3, [(0, 0)] * 3)      # brow
            a = s * 0.48
            n = v3(math.sin(a), 0, math.cos(a))
            c = n * r * 1.0 + UP * (fy + 0.03)
            M = rot_y(a) @ rot_z(-s * 0.25)
            soft(solid, c, (0.085, 0.045 if k % 2 else 0.062, 0.03), acc[3], e=(0.95, 0.95), seg=(16, 8), M=M)
            soft(solid, c + n * 0.02, (0.036, 0.034, 0.02), acc[(seed + k + 1) % 3], e=(1, 1), seg=(12, 8), M=M)
            sphere(solid, c + n * 0.036, 0.015, BLACK, 8)
            soft(planks, v3(s * (r + 0.07), fy - 0.04, 0.0), (0.075, 0.16, 0.05), shade(tone, 0.9), e=(0.8, 0.8), seg=(14, 10), M=rot_z(s * 0.12))      # ears
            torus(solid, v3(s * (r + 0.1), fy - 0.19, 0.0), 0.04, 0.011, SUN, 14, 6, M=rot_x(math.pi / 2))
            for q in range(3):                                 # cheek stripes
                aa = s * (0.78 + 0.0 * q)
                box(solid, v3(math.sin(aa), 0, math.cos(aa)) * r * 1.045 + UP * (fy - 0.12 - q * 0.05), (0.07, 0.011, 0.008), acc[(seed + k) % 3], M=rot_y(aa) @ rot_z(s * 0.3), ch=0)
        tube(planks, [v3(0, fy + 0.1, r * 1.03), v3(0, fy, r * 1.12), v3(0, fy - 0.09, r * 1.2), v3(0, fy - 0.13, r * 1.1)], [0.03, 0.036, 0.058, 0.035], 9, [shade(tone, 1.05)] * 4, [(0, 0)] * 4)      # nose
        my = y + h * 0.22
        mw = 0.78 if k % 2 else 0.6
        lips = [v3(math.sin(a) * r * 1.05, my + (0.065 if t > 0 else -0.055) * math.cos(a / mw * math.pi / 2) ** 0.6 * 1.0, math.cos(a) * r * 1.05) for t in (1, -1) for a in (np.linspace(-mw, mw, 9) if t > 0 else np.linspace(mw, -mw, 9))]
        lips.append(lips[0])
        tube(solid, lips, [0.02] * len(lips), 6, [acc[(seed + k) % 3]] * len(lips), [(0, 0)] * len(lips), cap=False)
        for i in range(7):
            a = -mw * 0.8 + mw * 1.6 * i / 6
            for s in (1, -1):
                box(solid, v3(math.sin(a), 0, math.cos(a)) * r * 1.04 + UP * (my + s * 0.022), (0.022, 0.019, 0.016), PAINT_WHITE, M=rot_y(a))
        sheet(solid, lambda u, v: v3(math.sin(mw * (2 * u - 1) * 0.95) * r * 1.03, my + 0.045 * (2 * v - 1), math.cos(mw * (2 * u - 1) * 0.95) * r * 1.03), 8, 1, BLACK, flip=False)
        y += h
    lathe(planks, [(0.25, y), (0.27, y + 0.04), (0.2, y + 0.1)], 16, WARM, cap=True)
    for i in range(9):
        a = (i - 4) * 0.27
        l = 0.44 - 0.03 * abs(i - 4)
        d = v3(math.sin(a), math.cos(a), 0)
        soft(solid, v3(0, y + 0.02, 0) + d * l * 0.62, (0.05, l * 0.5, 0.012), acc[(i + seed) % 3], e=(0.7, 0.9), seg=(12, 10), M=rot_z(-a))
        sphere(solid, v3(0, y + 0.02, 0.012) + d * l * 0.95, 0.024, PAINT_WHITE, 8)
    out(emit, name, tri_planks=planks, solid=solid)


def thatch_cone(thatch, y0, y1, r0, r1, rng, tufts=46, dark=0.8, sides=26):
    """One shaggy course of thatch from the hem (r0, y0) up to (r1, y1), a ragged lower edge."""
    lathe(thatch, [(r0, y0), (r0 * 0.985 + r1 * 0.015, y0 + 0.045), ((r0 + r1) / 2, (y0 + y1) / 2 + 0.05), (r1, y1)], sides, WHITE, cols=[shade(WHITE, dark * 0.7), shade(WHITE, dark), shade(WHITE, dark + 0.1), shade(WHITE, dark + 0.16)])
    lathe(thatch, [(r1 * 0.98, y1 - 0.05), (r0 * 0.98, y0 - 0.0)][::1], sides, shade(WHITE, 0.45))
    for i in range(tufts):
        a = math.tau * (i + rng.random() * 0.6) / tufts
        d, t = v3(math.cos(a), 0, math.sin(a)), v3(-math.sin(a), 0, math.cos(a))
        q = d * r0 + UP * (y0 + 0.02)
        l = 0.12 + rng.random() * 0.13
        w = 0.055 + 0.02 * rng.random()
        pts = ((q - t * w, dark), (q + t * w, dark), (q + d * l * 0.35 - UP * l + t * rng.uniform(-0.03, 0.03), dark * 0.7))
        for s in (1, -1):
            A, B, C = (thatch.add(p, d * s + UP * 0.4, shade(WHITE, c)) for p, c in pts)
            thatch.tri(A, B, C) if s < 0 else thatch.tri(A, C, B)


def tiki_parasol(emit):
    """Thatched shade over a round table with three stools and drinks. Stools at 1.08 m, tops at 0.47."""
    planks, thatch, solid = MB(), MB(), MB()
    rng = random.Random(17)
    tube(planks, [v3(0.03, -0.6, 0), v3(0, 0.6, 0.015), v3(-0.02, 1.8, 0), v3(0, 3.05, 0)], [0.1, 0.09, 0.082, 0.07], 12, [DARK, WARM, WARM, WARM], [(0, 0)] * 4)
    for k in range(4):
        r0 = 1.85 - 0.44 * k
        r1 = max(0.06, r0 - 0.62)
        thatch_cone(thatch, 2.12 + 0.27 * k, 2.12 + 0.27 * k + 0.42, r0, r1, rng, tufts=int(62 - 12 * k), dark=0.78 + 0.05 * k)
    lathe(thatch, [(0.2, 3.24), (0.16, 3.36), (0.07, 3.5), (0.09, 3.6), (0.02, 3.72)], 12, WHITE, cols=[shade(WHITE, 0.7), shade(WHITE, 0.95), shade(WHITE, 0.8), WHITE, WHITE], cap=True)
    torus(solid, v3(0, 3.5, 0), 0.082, 0.016, ROPE, 14, 6)
    for k in range(10):
        a = k * math.tau / 10
        cylinder(planks, v3(math.cos(a) * 0.06, 2.95, math.sin(a) * 0.06), v3(math.cos(a) * 1.74, 2.14, math.sin(a) * 1.74), 0.024, 0.02, 6, DARK)
        cylinder(planks, v3(math.cos(a) * 0.08, 2.02, math.sin(a) * 0.08), v3(math.cos(a) * 0.95, 2.5, math.sin(a) * 0.95), 0.02, 0.018, 6, DARK) if k % 2 == 0 else None
    torus(planks, v3(0, 2.47, 0), 1.02, 0.022, WARM, 30, 6)
    lashing(solid, v3(0, 2.05, 0), 0.092, ROPE, 0.14)
    # table: a slab of planks with a rim, on brackets
    lathe(planks, [(0.2, 0.7), (0.63, 0.735), (0.66, 0.75), (0.66, 0.785), (0.645, 0.795)], 28, WARM, cols=[DARK, shade(WARM, 0.7), WARM, WHITE, WHITE])
    lathe(planks, [(0.645, 0.795), (0.08, 0.797)][::-1], 28, WHITE) if False else lathe(planks, [(0.645, 0.795), (0.3, 0.7965), (0.085, 0.797)], 28, WHITE)
    for k in range(4):
        a = k * math.tau / 4 + 0.4
        cylinder(planks, v3(math.cos(a) * 0.09, 0.38, math.sin(a) * 0.09), v3(math.cos(a) * 0.5, 0.73, math.sin(a) * 0.5), 0.028, 0.026, 7, DARK)
    for k in range(3):                                          # drum stools with a woven seat
        a = k * math.tau / 3 + 0.5
        c = v3(math.cos(a) * 1.08, 0, math.sin(a) * 1.08)
        lathe(planks, [(0.19, -0.15), (0.2, 0.05), (0.165, 0.22), (0.19, 0.4), (0.2, 0.43)], 16, WARM, at=c, cols=[DARK, WARM, WARM, WARM, WHITE], cap=True)
        for y in (0.07, 0.38):
            torus(solid, c + UP * y, 0.198 if y < 0.2 else 0.19, 0.013, ROPE, 20, 6)
        soft(solid, c + UP * 0.448, (0.2, 0.028, 0.2), [CORAL, SKY, SUN][k], e=(1.0, 0.7), seg=(22, 6), seam=CREAM)
        glass(solid, v3(math.cos(a + 0.25) * 0.45, 0.797, math.sin(a + 0.25) * 0.45), [hexc('#f39a3a'), hexc('#e2604a'), hexc('#6fbf73')][k])
    # a bowl of fruit
    lathe(planks, [(0.05, 0.797), (0.13, 0.83), (0.155, 0.87), (0.145, 0.87), (0.1, 0.83)], 18, WARM, at=(0.12, 0, -0.27))
    for k, c in enumerate((hexc('#e8a43a'), hexc('#c94f3c'), hexc('#8fae4a'), hexc('#e8a43a'), hexc('#c94f3c'))):
        a = k * math.tau / 5
        sphere(solid, v3(0.12 + 0.075 * math.cos(a), 0.88, -0.27 + 0.075 * math.sin(a)), 0.045, c, 10)
    out(emit, 'tikiParasol', tri_planks=planks, tri_thatch=thatch, solid=solid)


def clothesline(emit, loose=False):
    """Washing line between two forked poles: towels, a wetsuit, shorts, swimwear, each held by pegs. `loose`: the first towel is a model of its own (lineTowel)."""
    planks, solid, canvas = MB(), MB(), MB()
    for sx in (-1, 1):
        tube(planks, [v3(sx * 2.38, -0.5, 0), v3(sx * 2.34, 0.9, 0.02), v3(sx * 2.3, 1.95, 0)], [0.062, 0.055, 0.045], 9, [DARK, WARM, WARM], [(0, 0)] * 3)
        for z in (-1, 1):
            cylinder(planks, v3(sx * 2.31, 1.8, 0), v3(sx * 2.29, 2.12, z * 0.13), 0.032, 0.022, 7, WARM)
        rope(solid, v3(sx * 2.3, 1.95, 0), v3(sx * 3.0, 0.02, 0), 0.03, 0.009, 6, 5)
        cylinder(planks, v3(sx * 3.03, 0.14, 0), v3(sx * 2.96, -0.2, 0), 0.022, 0.016, 7, DARK)
        lashing(solid, v3(sx * 2.302, 1.9, 0), 0.055, ROPE, 0.08)
    Y = lambda x: 1.95 - 0.15 * (1 - (x / 2.3) ** 2)
    rope(solid, v3(-2.3, 1.95, 0), v3(2.3, 1.95, 0), 0.15, 0.008, 22, 5)

    def peg(x):
        box(solid, v3(x, Y(x) - 0.012, 0.009), (0.007, 0.036, 0.007), hexc('#e0bd84')); box(solid, v3(x, Y(x) - 0.012, -0.009), (0.007, 0.036, 0.007), hexc('#cfa86c'))

    def shape(x, outline, h, col, ph=0.0, nu=9, nv=12):
        """outline(v) → half width at height v; hung over the line by its top edge."""
        W = lambda u, v: v3(x + (2 * u - 1) * outline(v), Y(x + (2 * u - 1) * outline(v)) * (1 - v) + (Y(x) - h) * v + (0 if v else 0.004), 0.05 * math.sin(u * 7 + ph) * v + 0.014)
        sheet(canvas, W, nu, nv, col, wind=lambda u, v: (0.5 * v * v, ph), flat=True)
    st = lambda a, b, n: (lambda u, v: a if int(v * n) % 2 == 0 else b)
    if loose:
        rest, canvas = canvas, MB()
        shape(-1.72, lambda v: 0.36, 1.05, st(CORAL, CREAM, 9), 0.2, nu=11, nv=36)
        out(emit, 'lineTowel', canvas=canvas)
        canvas = rest
    else:
        shape(-1.72, lambda v: 0.36, 1.05, st(CORAL, CREAM, 9), 0.2, nv=18)
    for x in (-2.03, -1.42): peg(x)
    shape(-0.86, lambda v: 0.32, 0.95, lambda u, v: SKY if 0.12 < v < 0.88 else CREAM, 0.7)
    for x in (-1.13, -0.6): peg(x)
    suit = lambda v: 0.33 - 0.16 * min(1, v / 0.22) if v < 0.22 else 0.17 + 0.02 * math.sin(v * 6)
    shape(0.02, suit, 1.15, lambda u, v: NAVY if abs(u - 0.5) > 0.17 or v > 0.55 else SUN, 1.2, nv=16)
    for x in (-0.28, 0.32): peg(x)
    shape(0.78, lambda v: 0.2 + 0.07 * v, 0.5, lambda u, v: CREAM if v < 0.12 else mix(SUN, CORAL, 0.35 if (int(u * 6) + int(v * 6)) % 2 else 0), 1.9)
    for x in (0.61, 0.95): peg(x)
    shape(1.62, lambda v: 0.4, 0.85, st(CREAM, LEAF, 7), 2.6, nv=14)
    for x in (1.27, 1.97): peg(x)
    # wicker basket with the rest of the washing
    wick = [hexc('#c49a62'), hexc('#a97f4b'), hexc('#d5ae76')]
    for k in range(8):
        y, r = 0.02 + k * 0.034, 0.25 + 0.008 * k
        pts = [v3(1.1 + math.cos(a) * (r + 0.009 * (1 if (i + k) % 2 else -1)), y, 0.55 + math.sin(a) * (r + 0.009 * (1 if (i + k) % 2 else -1))) for i, a in enumerate(np.linspace(0, math.tau, 27))]
        tube(solid, pts, [0.019] * 27, 5, [wick[(k + i // 2) % 3] for i in range(27)], [(0, 0)] * 27, cap=False)
    for k, c in enumerate((CORAL, CREAM, SKY)):
        soft(solid, v3(1.02 + 0.09 * k, 0.25 + 0.02 * k, 0.5 + 0.06 * (k % 2)), (0.15, 0.07, 0.13), c, e=(0.8, 0.8), seg=(14, 8), M=rot_y(k) @ rot_z(0.2))
    out(emit, 'clothesline', tri_planks=planks, solid=solid, canvas=canvas)


def build_lounge(emit):
    for f in (towels, lounger, side_table, parasols, daybed, bean_bag, hammock, coolers, floats, canoe, kayak, anchor, tiki_torch, tiki_parasol, clothesline):
        f(emit)
    tiki_totem(emit, 'tikiTotemA', 5)
    tiki_totem(emit, 'tikiTotemB', 11)
