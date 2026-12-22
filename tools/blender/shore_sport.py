"""The surf hut and the playthings of the beaches: volleyball, slackline, trampoline, ring toss, shower, sandcastle, digging, kites, radio.

Moving parts are models of their own (the game moves them, src/game/beach/). Everything faces +Z, origin on the sand.
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import out
from shore_beach import GLASS, LEAF, PINK, SAND, SAND_WET, bottle, book, flip_flops, glass, straw_hat, thatch_cone
from shore_kit import ALU, BLACK, STEEL, coil, disc, pipe, plate, soft
from shore_tower import CORAL, CREAM, NAVY, SKY, SKY_PALE, SUN, frame, frame_x, lap_wall
from skit import (DARK, FLAME, IRON, PAINT_WHITE, ROPE, WARM, WHITE, WOOD_PALE, lashing, lathe, rope, sheet, sphere, torus)

SHELL = hexc('#f3dccb')


# ------------------------------------------------------------------ surfboards
def board(mb, c, M, L=2.0, w=0.27, col=CREAM, deco=None, thick=0.032, tail='round', fins=True):
    """A surfboard along local Y (nose up), deck to +Z. deco(t, s): colour at t along the board and s across it."""
    c = np.array(c, dtype=float)
    n, m = 52, 14
    rows = []
    for i in range(n + 1):
        t = i / n
        y = L * (t - 0.5)
        k = max(0.0, math.sin(math.pi * (0.06 + 0.94 * t) ** 0.82)) ** 0.62
        if tail == 'square' and t < 0.08:
            k = max(k, 0.52)
        ww = max(0.003, w * k)
        rock = -0.13 * max(0, t - 0.62) ** 2 * 6.0 - 0.02 * max(0, 0.2 - t) * 5
        th = thick * min(1.0, 0.25 + 1.6 * k) * (0.5 if i in (0, n) else 1)
        row = []
        for j in range(m):
            a = math.tau * j / m
            s = math.copysign(abs(math.cos(a)) ** 0.55, math.cos(a))
            p = v3(ww * s, y, -rock * -1 + th * math.copysign(abs(math.sin(a)) ** 0.85, math.sin(a)))
            nn = norm(v3(math.cos(a) / w * 0.3, 0, math.sin(a) / thick * 0.1))
            cc = deco(t, s, math.sin(a) > 0) if deco else col
            row.append(mb.add(c + M @ p, M @ nn, cc, (-1, 0)))
        rows.append(row)
    for i in range(n):
        for j in range(m):
            k = (j + 1) % m
            mb.quad(rows[i][j], rows[i][k], rows[i + 1][k], rows[i + 1][j])
    if fins:
        for x in (-0.11, 0, 0.11):
            pts = [(-0.05, 0), (0.05, 0), (0.0, 0.085), (-0.035, 0.1)]
            f = MB()
            plate(f, pts, 0.008, BLACK)
            F = np.column_stack([v3(0, 1, 0), v3(0, 0, -1), v3(-1, 0, 0)])
            mb.merge(f, M=M @ F, t=c + M @ v3(x, -L / 2 + (0.17 if x == 0 else 0.27), -thick * 0.8))


def paint_sun(base, ring, core):
    def f(t, s, top):
        d = math.hypot((t - 0.66) * 2.0 / 0.27, s)
        if top and d < 0.62: return core
        if top and d < 0.85: return ring
        return ring if abs(s) > 0.93 else base
    return f


def paint_bands(base, a, b):
    return lambda t, s, top: a if 0.3 < t < 0.36 or 0.42 < t < 0.44 else b if 0.36 <= t <= 0.42 else base


def paint_wave(base, a, b):
    return lambda t, s, top: a if t < 0.3 + 0.09 * math.sin(s * 3.2) else b if t < 0.36 + 0.09 * math.sin(s * 3.2) else base


def paint_half(base, a, b):
    return lambda t, s, top: b if abs(s) < 0.06 else a if (s > 0) == (t > 0.5) else base


BOARDS = [(2.05, 0.275, paint_sun(CREAM, CORAL, SUN)), (2.5, 0.3, paint_bands(SKY, CREAM, NAVY)), (1.9, 0.265, paint_wave(CREAM, SKY, NAVY)),
          (2.3, 0.29, paint_half(CREAM, CORAL, SUN)), (2.65, 0.31, paint_bands(SUN, CORAL, CREAM)), (1.85, 0.26, paint_wave(PINK, CREAM, CORAL))]


def surfboards(emit):
    """Three boards stuck in the sand, with a leash and a bar of wax."""
    solid = MB()
    for k, (b, x, z, lean, yaw) in enumerate(((0, -0.72, 0, 0.1, 0.15), (1, 0.02, -0.06, -0.05, -0.05), (3, 0.74, 0.03, 0.13, 0.3))):
        L, w, deco = BOARDS[b]
        board(solid, v3(x - lean * 1.0, L / 2 - 0.36, z), rot_y(yaw) @ rot_z(lean) @ rot_x(-0.05), L, w, deco=deco)
        for i in range(9):                                      # the little heap of sand at its foot
            a = i * 0.7 + k
            soft(solid, v3(x + 0.24 * math.cos(a), -0.02, z + 0.14 * math.sin(a)), (0.13, 0.055, 0.1), hexc('#dcc797'), e=(1, 1), seg=(10, 5))
    pts = [v3(0.02 + 0.1 * math.cos(a), 0.62 - 0.028 * i, 0.1 + 0.04 * math.sin(a)) for i, a in enumerate(np.linspace(0, 12, 26))]
    tube(solid, pts, [0.006] * 26, 5, [BLACK] * 26, [(0, 0)] * 26)
    out(emit, 'surfboards', solid=solid)


def board_rack(emit):
    """Timber rack with five boards standing in it, wax and leashes on the rail."""
    planks, solid = MB(), MB()
    for sx in (-1, 1):
        cylinder(planks, v3(sx * 1.62, -0.45, -0.34), v3(sx * 1.55, 1.5, -0.2), 0.055, 0.048, 9, WARM)
        cylinder(planks, v3(sx * 1.62, -0.45, 0.42), v3(sx * 1.55, 0.5, 0.36), 0.055, 0.05, 9, WARM)
        cylinder(planks, v3(sx * 1.585, 0.42, 0.4), v3(sx * 1.565, 1.05, -0.25), 0.032, 0.03, 7, DARK)
        cylinder(planks, v3(sx * 1.6, 0.2, 0.4), v3(sx * 1.6, 0.2, -0.32), 0.035, 0.035, 7, DARK)
        lashing(solid, v3(sx * 1.553, 1.42, -0.206), 0.056, ROPE, 0.1)
        lashing(solid, v3(sx * 1.553, 0.45, 0.363), 0.057, ROPE, 0.08)
    for (y, z, r) in ((1.42, -0.2, 0.042), (0.45, 0.36, 0.042), (0.2, -0.3, 0.036)):
        cylinder(planks, v3(-1.8, y, z), v3(1.8, y, z), r, r * 0.95, 9, WARM)
    box(planks, v3(0, 0.12, 0.06), (1.6, 0.022, 0.2), WARM, top_col=WHITE)
    for i in range(6):                                          # padded pegs that part the boards
        x = -1.5 + i * 0.6
        cylinder(planks, v3(x, 1.42, -0.2), v3(x, 1.47, 0.14), 0.024, 0.02, 7, DARK)
        cylinder(solid, v3(x, 1.43, -0.12), v3(x, 1.467, 0.13), 0.032, 0.03, 8, CORAL)
    for i, b in enumerate((4, 2, 0, 1, 5)):
        L, w, deco = BOARDS[b]
        lean = -0.13
        M = rot_x(lean) @ rot_z(0.02 * (i % 3 - 1))
        board(solid, v3(-1.2 + i * 0.6, 0.15 + L / 2 * math.cos(lean), 0.14 + L / 2 * math.sin(lean)), M, L, w * 0.92, deco=deco)
    for k, x in enumerate((-1.68, 1.68)):
        coil(solid, v3(x, 1.22, -0.13), 0.1, 0.007, 5, [SUN, SKY][k], M=rot_x(math.pi / 2), thick=0.018, sides=5)
    out(emit, 'boardRack', tri_planks=planks, solid=solid)


# ------------------------------------------------------------------ the surf hut
def surf_shack(emit):
    """Surf hut 5 x 3.4 m on a low deck (floor 0.32): a doorway to walk through at x -2.0..-0.9, a counter hatch at x 0.1..2.1, a
    thatched roof carried on over the porch, a shaping bench, boards on racks. The name board above the porch: 2.3 x 0.44 at (0, 2.72, 3.07)."""
    solid, wall, planks, thatch, glow, canvas = MB(), MB(), MB(), MB(), MB(), MB()
    inside = MB()
    rng = random.Random(23)
    F = 0.32
    X, B, Fz = 2.5, -2.0, 1.2                                    # half width, back wall, front wall; the porch runs to 2.5
    H = 2.42
    top = F + H
    # deck and steps
    n = 26
    for i in range(n):
        z = B - 0.12 + (2.5 - B + 0.12) * (i + 0.5) / n
        box(planks, v3(rng.uniform(-0.02, 0.02), F - 0.022, z), (X + 0.25, 0.022, (2.62 - B) / n / 2 - 0.004), shade(WARM, rng.uniform(0.85, 1.03)), top_col=shade(WHITE, rng.uniform(0.86, 1.02)))
    for x in (-X - 0.1, -0.9, 0.9, X + 0.1):
        for z in (B + 0.1, 0.2, 2.35):
            cylinder(planks, v3(x, -0.6, z), v3(x, F - 0.06, z), 0.09, 0.085, 9, DARK)
    for z in (B, 2.44):
        box(planks, v3(0, F - 0.1, z), (X + 0.22, 0.07, 0.035), DARK)
    for sx in (-1, 1):
        box(planks, v3(sx * (X + 0.2), F - 0.1, 0.25), (0.035, 0.07, 2.3), DARK)
    box(planks, v3(-1.45, 0.13, 2.72), (0.75, 0.03, 0.17), WARM, top_col=WHITE)
    for x in (-2.1, -0.8):
        box(planks, v3(x, 0.02, 2.72), (0.035, 0.1, 0.15), DARK)
    # walls
    door, hatch = (0.5, 1.6, F, F + 2.12), (2.6, 4.6, F + 1.02, F + 2.0)
    lap_wall(wall, (-X, Fz), (X, Fz), F, top, [door, hatch], col=SKY_PALE, lining=inside, incol=CREAM, seed=31, out_side=-1, course=0.15)
    lap_wall(wall, (X, B), (X, Fz), F, top, [(1.0, 2.2, F + 1.05, F + 1.95)], col=SKY_PALE, lining=inside, seed=32, out_side=1, course=0.15)
    lap_wall(wall, (-X, B), (-X, Fz), F, top, [(1.0, 2.2, F + 1.05, F + 1.95)], col=SKY_PALE, lining=inside, seed=33, out_side=-1, course=0.15)
    lap_wall(wall, (-X, B), (X, B), F, top, [(1.9, 3.1, F + 1.25, F + 1.95)], col=SKY_PALE, lining=inside, seed=34, out_side=1, course=0.15)
    for sx in (-1, 1):
        for z in (B, Fz):
            box(solid, v3(sx * X, F + H / 2, z), (0.06, H / 2, 0.06), CORAL)
        frame_x(solid, B + 1.0, B + 2.2, sx * X, F + 1.05, F + 1.95, col=CORAL)
    frame(solid, -X + door[0], -X + door[1], Fz, door[2], door[3], col=CORAL, sill=False)
    frame(solid, -X + hatch[0], -X + hatch[1], Fz, hatch[2], hatch[3], col=CORAL)
    frame(solid, -X + 1.9, -X + 3.1, B, F + 1.25, F + 1.95, col=CORAL)
    box(planks, v3(1.1, F + 1.0, Fz + 0.16), (1.12, 0.024, 0.24), WARM, top_col=WHITE)         # counter
    for x in (0.2, 1.1, 2.0):
        pipe(planks, [v3(x, F + 0.62, Fz + 0.03), v3(x, F + 0.97, Fz + 0.34)], 0.022, DARK, 7)
    # hatch shutter held up as a small awning
    M = rot_x(-1.2)
    c = v3(1.1, F + 2.06, Fz + 0.07)
    for k in range(6):
        box(solid, c + M @ v3(-0.84 + k * 0.336, -0.45, 0), (0.163, 0.45, 0.014), CORAL if k % 2 else CREAM, M=M)
    for y in (-0.1, -0.8):
        box(solid, c + M @ v3(0, y, -0.022), (1.0, 0.03, 0.012), shade(CREAM, 0.95), M=M)
    for x in (-0.9, 0.9):
        cylinder(solid, c + M @ v3(x, -0.82, 0), v3(1.1 + x, F + 1.35, Fz + 0.05), 0.011, 0.011, 7, STEEL)
    # porch posts, beam, brackets
    for x in (-X - 0.05, -0.65, 2.3 + 0.25):
        tube(planks, [v3(x, F - 0.05, 2.32), v3(x + 0.02, F + 1.1, 2.32), v3(x, top - 0.12, 2.32)], [0.085, 0.078, 0.07], 10, [WARM] * 3, [(0, 0)] * 3)
        lashing(solid, v3(x, top - 0.28, 2.32), 0.082, ROPE, 0.13)
        for s in (-1, 1):
            if (x < -2 and s < 0) or (x > 2 and s > 0): continue
            cylinder(planks, v3(x, top - 0.6, 2.32), v3(x + s * 0.45, top - 0.14, 2.32), 0.036, 0.034, 7, DARK)
    cylinder(planks, v3(-X - 0.45, top - 0.06, 2.32), v3(X + 0.45, top - 0.06, 2.32), 0.08, 0.075, 10, WARM)
    # roof: rafters and thatch, ridge along X
    zr, yr = 0.15, top + 1.3
    eF, eB = 2.95, B - 0.55
    slope_f = (yr - (top + 0.02)) / (2.32 - zr)
    slope_b = (yr - (top + 0.02)) / (zr - B)
    R = lambda z: yr - (z - zr) * slope_f if z > zr else yr - (zr - z) * slope_b
    for i in range(9):
        x = -X - 0.3 + (2 * X + 0.6) * i / 8
        cylinder(planks, v3(x, R(zr), zr), v3(x, R(eF), eF), 0.042, 0.038, 7, WARM)
        cylinder(planks, v3(x, R(zr), zr), v3(x, R(eB), eB), 0.042, 0.038, 7, WARM)
    cylinder(planks, v3(-X - 0.6, yr + 0.02, zr), v3(X + 0.6, yr + 0.02, zr), 0.06, 0.06, 9, WARM)
    XX = X + 0.62
    for side, e, sl in ((1, eF, slope_f), (-1, eB, slope_b)):
        run = abs(e - zr)
        N = 5
        nn = norm(v3(0, 1, side * sl))
        for k in range(N):
            d0 = run * (1 - k / N) + 0.06
            d1 = max(-0.02, d0 - run * 1.5 / N)
            Y = lambda d, k=k: yr - d * sl + 0.07 + 0.022 * (k % 2)
            def S(u, v, d0=d0, d1=d1, Y=Y, side=side, k=k):
                d = d0 + (d1 - d0) * v
                return v3(-XX + 2 * XX * u, Y(d) + 0.1 * math.sin(math.pi * min(1, v * 1.3)) ** 0.8 + 0.012 * math.sin(u * 71 + k), zr + side * (d + 0.045 * math.sin(u * 53 + k * 2) * (1 - v)))
            sheet(thatch, S, 34, 5, lambda u, v: shade(WHITE, 0.8 + 0.2 * v), flip=side > 0)
            for i in range(84):
                u = (i + rng.random() * 0.6) / 84
                q = S(min(1, u), 0.02)
                l = 0.15 + rng.random() * 0.13
                tuft = ((q + v3(-0.045, 0.015, 0), 0.88), (q + v3(0.045, 0.015, 0), 0.88), (q + v3((rng.random() - 0.5) * 0.05, -l * 0.8, side * l * 0.4), 0.6))
                for s in (1, -1):
                    A, Bb, C = (thatch.add(p, v3(0, 0.6, 0.8 * s), shade(WHITE, t)) for p, t in tuft)
                    thatch.tri(A, C, Bb) if s > 0 else thatch.tri(A, Bb, C)
        sheet(thatch, lambda u, v, side=side, run=run, sl=sl: v3(-XX + 2 * XX * u, yr - run * v * sl + 0.045, zr + side * run * v), 8, 5, shade(WHITE, 0.5), flip=side > 0)
        # gable infill of bamboo-like slats
    for sx in (-1, 1):
        for i in range(13):
            z = B + 0.13 + i * (2.32 - B - 0.2) / 12
            h = min(R(z - 0.17), R(z + 0.17)) - top - 0.05
            if z < Fz + 0.02 and h > 0.05:
                box(wall, v3(sx * X, top + h / 2, z), (0.022, h / 2 + 0.02, (2.32 - B) / 24 - 0.006), shade(CORAL, 0.92 + 0.1 * (i % 2)))
    tube(thatch, [v3(x, yr + 0.17 + 0.012 * math.sin(x * 9), zr) for x in np.linspace(-XX - 0.05, XX + 0.05, 19)], [0.12] * 19, 10, [shade(WHITE, 0.9 + 0.1 * (i % 2)) for i in range(19)], [(0, 0)] * 19)
    for k in range(7):
        x = -XX + 0.3 + k * (2 * XX - 0.6) / 6
        torus(solid, v3(x, yr + 0.165, zr), 0.127, 0.012, ROPE, 16, 5, M=rot_z(math.pi / 2))
    # name board with ropes, shaped like a longboard
    pts = [(1.32 * math.copysign(abs(math.cos(a)) ** 0.75, math.cos(a)), 0.27 * math.copysign(abs(math.sin(a)) ** 0.8, math.sin(a))) for a in np.linspace(0, math.tau, 41)[:-1]]
    sb = MB(); plate(sb, pts, 0.05, NAVY); solid.merge(sb, t=v3(0, 2.72, 3.04))
    for x in (-0.8, 0.8):
        pipe(solid, [v3(x, R(2.4) - 0.06, 2.4), v3(x, 2.72, 3.0)], 0.022, STEEL, 7)
    sb = MB(); plate(sb, [(x * 1.03, y * 1.13) for x, y in pts], 0.03, SUN); solid.merge(sb, t=v3(0, 2.72, 3.025))
    # boards leaning along the front wall between door and hatch, and on the left side on brackets
    for k, (x, b) in enumerate(((-0.55, 3), (-0.12, 5))):
        L, w, deco = BOARDS[b]
        board(solid, v3(x, F + L / 2 * 0.985 + 0.02, Fz + 0.36 - 0.12), rot_x(-0.12), L, w * 0.72, deco=deco)
    for z in (-1.6, 0.6):
        for y in (F + 0.35, F + 0.74):
            pipe(solid, [v3(-X - 0.03, y, z), v3(-X - 0.42, y, z), v3(-X - 0.42, y + 0.09, z)], 0.017, STEEL, 7, bend=0.04)
    for k, b in enumerate((4, 1)):
        L, w, deco = BOARDS[b]
        board(solid, v3(-X - 0.22, F + 0.4 + 0.39 * k, -0.45), rot_x(math.pi / 2) @ rot_z(0.0) @ rot_y(0.0), L, w * 0.62, deco=deco)
    # wetsuits on hangers under the porch, right end
    rail = v3(2.55, F + 1.98, 0)
    cylinder(solid, v3(2.72, F + 1.98, 1.35), v3(2.72, F + 1.98, 2.25), 0.014, 0.014, 8, STEEL)
    for k, (z, c0, c1) in enumerate(((1.5, NAVY, SUN), (1.78, BLACK, CORAL), (2.06, NAVY, SKY))):
        pipe(solid, [v3(2.72, F + 1.99, z), v3(2.72, F + 1.9, z), v3(2.72, F + 1.82, z - 0.0), ], 0.006, STEEL, 5)
        pipe(solid, [v3(2.54, F + 1.76, z), v3(2.72, F + 1.83, z), v3(2.9, F + 1.76, z)], 0.008, STEEL, 5)
        for s in (-1, 1):
            w0 = lambda v: 0.21 if v < 0.16 else 0.14 if v < 0.5 else 0.15 + 0.02 * v
            sheet(canvas, lambda u, v, s=s: v3(2.72 + (2 * u - 1) * w0(v), F + 1.79 - 0.05 * abs(2 * u - 1) * (1 - v) - 1.12 * v, z + s * (0.035 * math.cos((2 * u - 1) * 1.4) * (1 - 0.3 * v) + 0.006)), 8, 14,
                  lambda u, v: c1 if abs(u - 0.5) > 0.36 and v < 0.62 else c0, wind=lambda u, v: (0.1 * v * v, 0.4 * k), flip=s > 0)
    # ---- inside: shaping stands with a half-finished board, tools, shelves of wax and fins, a till by the hatch, a stool, a lamp
    for x in (-1.55, -0.35):
        for s in (-1, 1):
            cylinder(planks, v3(x + s * 0.02, F, -1.25 + s * 0.24), v3(x, F + 0.8, -1.25 + s * 0.1), 0.026, 0.024, 8, WARM)
        soft(solid, v3(x, F + 0.835, -1.25), (0.045, 0.04, 0.26), CORAL, e=(0.4, 0.6), seg=(14, 6))
    board(solid, v3(-0.95, F + 0.915, -1.25), rot_z(-math.pi / 2) @ rot_y(0) @ rot_x(0) if False else np.column_stack([v3(0, 0, 1), v3(1, 0, 0), v3(0, 1, 0)]), 2.1, 0.27, col=hexc('#fbf8ee'),
          deco=lambda t, s, top_: hexc('#c9a878') if abs(s) < 0.04 else hexc('#fbf8ee'), fins=False)
    box(planks, v3(-0.7, F + 0.98, -1.2), (0.11, 0.022, 0.035), WARM, M=rot_y(0.5))                  # a plane and shavings
    sphere(planks, v3(-0.66, F + 1.02, -1.22), 0.022, WARM, 8)
    for k in range(18):
        a = rng.random() * 6.28
        torus(solid, v3(-0.9 + rng.uniform(-0.6, 0.6), F + 0.012, -1.25 + rng.uniform(-0.35, 0.35)), 0.022, 0.004, hexc('#f1e6cf'), 9, 4, M=rot_y(a) @ rot_x(1.2 * rng.random()))
    for y in (F + 0.5, F + 0.95, F + 1.4):
        box(planks, v3(2.28, y, -1.0), (0.17, 0.016, 0.85), WARM, top_col=WHITE)
    for z in (-1.84, -1.0, -0.16):
        box(planks, v3(2.28, F + 0.72, z), (0.17, 0.72, 0.015), WARM)
    items = [CORAL, SKY, SUN, CREAM, PINK, LEAF]
    for i in range(10):
        lathe(solid, [(0.045, 0), (0.05, 0.008), (0.05, 0.035), (0.045, 0.042)], 14, items[i % 6], at=(2.24, F + 0.966 + 0.044 * (i % 2), -1.72 + 0.13 * (i // 2)), cap=True)
        if i < 6:
            bottle(solid, v3(2.24 + 0.05 * (i % 2), F + 1.416, -1.7 + 0.1 * i), items[(i + 2) % 6], 0.17, 0.028, label=CREAM)
    for i in range(3):
        soft(solid, v3(2.26, F + 0.6 + 0.0, -1.55 + 0.42 * i), (0.14, 0.085, 0.17), items[i], e=(0.4, 0.6), seg=(16, 8), seam=CREAM)
        box(solid, v3(2.26, F + 1.02, -0.86 + 0.24 * i), (0.09, 0.055, 0.09), items[i + 3], top_col=CREAM)
    straw_hat(solid, v3(2.24, F + 1.416, -0.45), rot_z(0.05), band=CORAL)
    box(solid, v3(1.7, F + 1.1, Fz + 0.14), (0.12, 0.075, 0.1), hexc('#4d6b63')); box(solid, v3(1.7, F + 1.2, Fz + 0.09), (0.1, 0.04, 0.02), hexc('#dfe7d8'), M=rot_x(-0.4))
    for k in range(3):
        lathe(solid, [(0.045, 0), (0.05, 0.008), (0.05, 0.035), (0.045, 0.042)], 14, items[k], at=(0.45 + 0.13 * k, F + 1.026, Fz + 0.2), cap=True)
    glass(solid, v3(1.2, F + 1.025, Fz + 0.22), hexc('#6fbf73'))
    lathe(planks, [(0.17, F + 0.5), (0.18, F + 0.51), (0.18, F + 0.535), (0.17, F + 0.545)], 18, WARM, at=(1.2, 0, 0.55), cap=True)
    for k in range(4):
        a = k * math.tau / 4 + 0.4
        cylinder(planks, v3(1.2 + math.cos(a) * 0.19, F, 0.55 + math.sin(a) * 0.19), v3(1.2 + math.cos(a) * 0.1, F + 0.5, 0.55 + math.sin(a) * 0.1), 0.017, 0.017, 7, WARM)
    for x, z, yy in ((-0.2, 0.2, top + 0.55), (0.0, 2.32, top - 0.14)):
        pipe(solid, [v3(x, yy, z), v3(x, yy - 0.12 if z > 1 else yy - 0.5, z)], 0.006, IRON, 5)
        y = yy - (0.12 if z > 1 else 0.5)
        lathe(glow, [(0.04, y - 0.16), (0.06, y - 0.1), (0.04, y - 0.03)], 12, FLAME, at=(x, 0, z), cols=[hexc('#ffb347'), hexc('#ffd66b'), hexc('#fff0a8')])
        lathe(solid, [(0.11, y - 0.035), (0.07, y + 0.0), (0.02, y + 0.02)], 14, CORAL, at=(x, 0, z), cap=True)
    solid.merge(inside)
    out(emit, 'surfShack', solid=solid, solid_cut=wall, tri_planks=planks, tri_thatch=thatch, glow=glow, canvas=canvas)


# ------------------------------------------------------------------ volleyball
def volley(emit):
    """Net 9.2 m wide along X with padded posts and guy ropes; the court lines (16 x 8 m, webbing with sand anchors) are `courtLines`."""
    planks, net, canvas, solid = MB(), MB(), MB(), MB()
    for sx in (-1, 1):
        cylinder(planks, v3(sx * 4.6, -0.6, 0), v3(sx * 4.6, 2.62, 0), 0.062, 0.055, 12, WARM)
        sphere(solid, v3(sx * 4.6, 2.65, 0), 0.075, SUN, 12)
        soft(solid, v3(sx * 4.6, 0.9, 0), (0.125, 0.86, 0.125), NAVY, e=(0.9, 0.16), seg=(20, 12))
        for y in (0.35, 0.9, 1.45):
            lathe(solid, [(0.128, y - 0.03), (0.131, y), (0.128, y + 0.03)], 20, SUN, at=(sx * 4.6, 0, 0))
        for z in (-1, 1):
            rope(solid, v3(sx * 4.6, 2.5, 0), v3(sx * 5.9, 0.03, z * 1.0), 0.03, 0.009, 8, 5)
            cylinder(planks, v3(sx * 5.95, 0.16, z * 1.03), v3(sx * 5.86, -0.2, z * 0.98), 0.026, 0.018, 7, DARK)
        for y in (1.5, 2.44):
            rope(solid, v3(sx * 4.6, y, 0), v3(sx * 4.28, y - (0.0 if y < 2 else 0.02), 0), 0.0, 0.008, 2, 5)
            torus(solid, v3(sx * 4.6, y, 0), 0.066, 0.012, STEEL, 16, 5)
    sag = lambda u: 0.055 * math.sin(math.pi * u)
    sheet(net, lambda u, v: v3(-4.25 + 8.5 * u, 2.43 - 0.95 * v - sag(u), 0), 26, 5, CREAM, uv=lambda u, v: (u * 78, v * 9))
    for y, h, c in ((2.44, 0.045, SUN), (1.49, 0.032, SUN)):
        for s in (-1, 1):
            sheet(canvas, lambda u, v, y=y, h=h, s=s: v3(-4.28 + 8.56 * u, y - sag(u) + h * (2 * v - 1), s * 0.008), 26, 1, c, flip=s < 0)
    for x in (-4.24, -4.0, 4.0, 4.24):
        sheet(canvas, lambda u, v, x=x: v3(x + 0.028 * (2 * u - 1), 2.44 - 0.95 * v - sag((x + 4.25) / 8.5), 0.01), 1, 4, SUN if abs(x) > 4.1 else CORAL)
    for x in (-4.0, 4.0):                                       # antennas
        for k in range(6):
            cylinder(solid, v3(x, 1.45 + k * 0.3, 0.02), v3(x, 1.75 + k * 0.3, 0.02), 0.008, 0.008, 6, CORAL if k % 2 else PAINT_WHITE)
    out(emit, 'volleyNet', tri_planks=planks, net=net, canvas=canvas, solid=solid)


def umpire_chair(emit):
    """Tall umpire's chair with a ladder of steps and a small shade. Seat 1.42 high, facing +Z."""
    planks, solid, cloth, canvas = MB(), MB(), MB(), MB()
    for sx in (-1, 1):
        cylinder(planks, v3(sx * 0.42, -0.2, 0.5), v3(sx * 0.29, 1.4, 0.24), 0.038, 0.034, 9, WARM)
        cylinder(planks, v3(sx * 0.42, -0.2, -0.5), v3(sx * 0.29, 2.1, -0.24), 0.038, 0.034, 9, WARM)
        for y, z in ((0.35, 0.42), (0.9, 0.33)):
            cylinder(planks, v3(sx * (0.415 - 0.075 * y), y, z), v3(sx * (0.415 - 0.055 * y), y, -z), 0.022, 0.022, 7, DARK)
        box(planks, v3(sx * 0.32, 1.66, 0.0), (0.04, 0.014, 0.27), WHITE)
        cylinder(planks, v3(sx * 0.32, 1.4, 0.22), v3(sx * 0.32, 1.65, 0.24), 0.02, 0.02, 7, WARM)
    for k in range(4):
        y = 0.28 + k * 0.29
        box(planks, v3(0, y, 0.475 - 0.163 * y), (0.41 - 0.08 * y, 0.016, 0.05), WHITE)
    for k in range(5):
        box(planks, v3(0, 1.4, -0.2 + 0.1 * k), (0.3, 0.013, 0.044), WHITE)
    for k in range(4):
        box(planks, v3(0, 1.58 + 0.13 * k, -0.25 - 0.004 * k), (0.28, 0.05, 0.012), WHITE)
    soft(solid, v3(0, 1.435, 0.01), (0.27, 0.03, 0.22), CORAL, e=(0.3, 0.6), seg=(18, 6), seam=CREAM)
    for sx in (-1, 1):
        pipe(solid, [v3(sx * 0.29, 2.05, -0.24), v3(sx * 0.29, 2.78, -0.2)], 0.012, STEEL, 7)
    P = lambda u, v: v3((2 * u - 1) * 0.52, 2.78 - 0.13 * (2 * v - 1) - 0.05 * math.cos((2 * u - 1) * 1.5) * 0 + 0.05 * math.sin(math.pi * u), -0.42 + 0.95 * v)
    for k in range(6):
        sheet(cloth if k % 2 else canvas, lambda u, v, k=k: P((k + u) / 6, v), 2, 6, lambda u, v: PAINT_WHITE, wind=lambda u, v: (0.03 + 0.05 * v, 0.1))
    out(emit, 'umpireChair', tri_planks=planks, solid=solid, cloth=cloth, canvas=canvas)


# ------------------------------------------------------------------ slackline, trampoline, ring toss
def slackline(emit):
    """One end of the slackline: an A-frame with a sheave (line height 0.62), a ratchet and a buried anchor. The line leaves towards +X.
    `slackWeb` is a piece of webbing 1 m long along X, to be laid end to end by the game."""
    planks, solid = MB(), MB()
    for s in (-1, 1):
        cylinder(planks, v3(-0.06, -0.3, s * 0.5), v3(0.0, 0.78, s * -0.05), 0.05, 0.045, 10, WARM)
        soft(solid, v3(-0.05, 0.0, s * 0.42), (0.13, 0.03, 0.11), hexc('#dcc797'), e=(1, 1), seg=(12, 4))
    torus(solid, v3(0, 0.67, 0), 0.075, 0.016, ROPE, 16, 6, M=rot_z(0.2))
    torus(solid, v3(0.0, 0.7, 0), 0.075, 0.016, ROPE, 16, 6, M=rot_z(-0.15))
    cylinder(solid, v3(0, 0.6, -0.045), v3(0, 0.6, 0.045), 0.035, 0.035, 14, STEEL)
    box(solid, v3(-0.85, 0.3, 0), (0.98, 0.003, 0.025), SUN, M=rot_z(0.345), ch=0)
    box(solid, v3(-0.75, 0.355, 0), (0.09, 0.022, 0.032), STEEL, M=rot_z(0.345))
    pipe(solid, [v3(-0.8, 0.36, -0.03), v3(-0.62, 0.47, -0.03), v3(-0.62, 0.47, 0.03), v3(-0.8, 0.36, 0.03)], 0.008, CORAL, 6, bend=0.02)
    cylinder(planks, v3(-1.78, 0.03, -0.35), v3(-1.78, 0.03, 0.35), 0.07, 0.065, 10, DARK)
    out(emit, 'slackPost', tri_planks=planks, solid=solid)
    web = MB()
    box(web, v3(0.5, 0, 0), (0.5, 0.003, 0.027), SUN, ch=0)
    for s in (-1, 1):
        box(web, v3(0.5, 0.0005, s * 0.02), (0.5, 0.003, 0.004), CORAL, ch=0)
    out(emit, 'slackWeb', solid=web)


def trampoline(emit):
    """Sand trampoline: ring of tube at 0.5 m, padded rim, springs, a wooden step at the front. The mat (`trampMat`, a bowl of radius 1.42
    and depth 1 below y = 0) is scaled in height by the game as it gives."""
    solid, planks = MB(), MB()
    R, H = 1.85, 0.5
    torus(solid, v3(0, H - 0.05, 0), R, 0.03, STEEL, 40, 8)
    n = 32
    for k in range(n):                                          # segmented pad, coral and cream
        a0, a1 = math.tau * k / n, math.tau * (k + 1) / n
        col = CORAL if (k // 2) % 2 == 0 else CREAM
        prof = [(1.52, H - 0.02), (1.5, H + 0.012), (1.56, H + 0.035), (1.72, H + 0.042), (1.88, H + 0.03), (1.92, H + 0.0), (1.9, H - 0.05)]
        ids = []
        for a in (a0, (a0 + a1) / 2, a1):
            row = []
            for i, (r, y) in enumerate(prof):
                q0, q1 = prof[max(0, i - 1)], prof[min(6, i + 1)]
                nn = norm(v3(-(q1[1] - q0[1]) * math.cos(a), q1[0] - q0[0], -(q1[1] - q0[1]) * math.sin(a)))
                row.append(solid.add(v3(math.cos(a) * r, y, math.sin(a) * r), nn, col, (-1, 0)))
            ids.append(row)
        for i in range(2):
            for j in range(6):
                solid.quad(ids[i][j], ids[i + 1][j], ids[i + 1][j + 1], ids[i][j + 1])
        if k % 2 == 0:
            tube(solid, [v3(math.cos(a0) * r, y + 0.003, math.sin(a0) * r) for r, y in prof], [0.006] * 7, 5, [shade(CREAM, 0.85)] * 7, [(0, 0)] * 7)
    for k in range(48):                                         # springs
        a = math.tau * k / 48
        d = v3(math.cos(a), 0, math.sin(a))
        cylinder(solid, d * 1.4 + UP * (H - 0.025), d * 1.83 + UP * (H - 0.045), 0.011, 0.011, 6, STEEL if k % 2 else ALU)
    for k in range(6):
        a = math.tau * k / 6 + 0.26
        d = v3(math.cos(a), 0, math.sin(a))
        for s in (-1, 1):
            t = v3(-math.sin(a), 0, math.cos(a)) * s
            pipe(solid, [d * R + t * 0.3 + UP * (H - 0.06), d * (R + 0.03) + t * 0.27 + UP * 0.02], 0.024, STEEL, 8)
        pipe(solid, [d * (R + 0.03) + v3(-math.sin(a), 0, math.cos(a)) * s * 0.3 + UP * 0.02 for s in (-1, 1)], 0.026, STEEL, 8)
    for s in (-1, 1):
        box(planks, v3(s * 0.36, 0.1, 2.2), (0.03, 0.16, 0.17), DARK)
    box(planks, v3(0, 0.27, 2.2), (0.46, 0.022, 0.19), WARM, top_col=WHITE)
    out(emit, 'trampoline', solid=solid, tri_planks=planks)
    mat = MB()
    N, m = 40, 12
    rows = []
    for j in range(m + 1):
        r = 1.42 * j / m
        y = -(1 - (j / m) ** 2) ** 1.4
        col = lambda i: SUN if 0.28 < r < 0.36 else hexc('#33404a') if j < m else CREAM
        rows.append([mat.add(v3(math.cos(math.tau * i / N) * r, y, math.sin(math.tau * i / N) * r), UP, shade(col(i), 0.95 + 0.05 * ((i + j) % 2)), (-1, 0)) for i in range(N)])
    for j in range(m):
        for i in range(N):
            k = (i + 1) % N
            mat.quad(rows[j][i], rows[j][k], rows[j + 1][k], rows[j + 1][i])
    emit('trampMat', 'canvas', 0, mat)


def ring_toss(emit):
    """Ring toss: a painted turntable board with five pegs (heights 0.32; centre first), and the rope ring that is thrown."""
    planks, solid = MB(), MB()
    lathe(planks, [(0.7, 0.0), (0.73, 0.02), (0.73, 0.07), (0.7, 0.085)], 36, WARM, cols=[DARK, WARM, WARM, WHITE])
    for r0, r1, c in ((0.0, 0.17, SUN), (0.17, 0.42, CREAM), (0.42, 0.7, SKY)):
        lathe(solid, [(r1, 0.0855), (max(0.001, r0), 0.0865)], 36, c)
    for k in range(5):
        a = -math.pi / 2 + (k - 1) * math.tau / 4 + math.pi / 4
        x, z = (0, 0) if k == 0 else (math.cos(a) * 0.45, math.sin(a) * 0.45)
        c = [SUN, CORAL, NAVY, CORAL, NAVY][k]
        h = 0.36 if k == 0 else 0.27
        lathe(solid, [(0.055, 0.08), (0.055, 0.1), (0.026, 0.112), (0.021, 0.08 + h), (0.034, 0.1 + h), (0.03, 0.13 + h), (0.01, 0.145 + h)], 16, c, at=(x, 0, z), cols=[CREAM, CREAM, c, c, SUN, SUN, SUN], cap=True)
        for q in range(2):
            lathe(solid, [(0.0262, 0.15 + q * 0.08), (0.0255, 0.18 + q * 0.08)], 16, CREAM, at=(x, 0, z))
    for k in range(12):
        a = math.tau * k / 12
        sphere(solid, v3(math.cos(a) * 0.655, 0.09, math.sin(a) * 0.655), 0.016, CREAM, 8)
    out(emit, 'ringBoard', tri_planks=planks, solid=solid)
    ring = MB()
    n = 40
    for q in range(3):
        pts = [v3(math.cos(a) * (0.13 + 0.011 * math.cos(a * 9 + q * math.tau / 3)), 0.011 * math.sin(a * 9 + q * math.tau / 3), math.sin(a) * (0.13 + 0.011 * math.cos(a * 9 + q * math.tau / 3))) for a in np.linspace(0, math.tau, n + 1)]
        tube(ring, pts, [0.0105] * (n + 1), 5, [shade(PAINT_WHITE, 0.92 + 0.08 * q)] * (n + 1), [(0, 0)] * (n + 1), cap=False)
    wrap = MB()
    for a in (0.0, math.pi):
        cylinder(wrap, v3(math.cos(a) * 0.13, 0, math.sin(a) * 0.13 - 0.03), v3(math.cos(a) * 0.13, 0, math.sin(a) * 0.13 + 0.03), 0.025, 0.025, 10, CREAM)
    out(emit, 'tossRing', paint=ring, solid=wrap)
    stand = MB(); sp = MB()
    cylinder(sp, v3(0, -0.3, 0), v3(0, 0.95, 0), 0.03, 0.026, 9, WARM)
    cylinder(sp, v3(-0.2, 0.62, 0), v3(0.2, 0.62, 0), 0.018, 0.018, 8, WARM)
    box(sp, v3(0, 1.08, 0), (0.26, 0.14, 0.014), WARM)
    out(emit, 'ringStand', tri_planks=sp)


# ------------------------------------------------------------------ shower
def shower(emit):
    """Beach shower: a longboard as its back, copper pipe and rose at (0, 2.2, 0.42), pebbles in a teak tray, a chain to pull."""
    planks, solid = MB(), MB()
    L = 2.75
    board(solid, v3(0, L / 2 - 0.12, -0.16), np.eye(3), L, 0.4, deco=lambda t, s, top: CORAL if abs(s) > 0.9 or 0.24 < t < 0.27 else SUN if 0.27 <= t < 0.3 else SKY if t < 0.24 else CREAM, thick=0.04, fins=False)
    cu, dk = hexc('#c07a4a'), hexc('#8d5534')
    pipe(solid, [v3(0, 0.35, -0.08), v3(0, 2.36, -0.08), v3(0, 2.36, 0.42), v3(0, 2.26, 0.42)], 0.019, cu, 10, bend=0.13, steps=7)
    lathe(solid, [(0.12, 2.17), (0.125, 2.185), (0.06, 2.225), (0.024, 2.27)], 22, cu, at=(0, 0, 0.42), cols=[dk, cu, cu, cu])
    lathe(solid, [(0.119, 2.171), (0.001, 2.171)], 22, dk, at=(0, 0, 0.42))
    for y in (0.6, 1.3, 2.0):
        torus(solid, v3(0, y, -0.08), 0.022, 0.009, dk, 12, 5)
        box(solid, v3(0, y, -0.11), (0.05, 0.016, 0.012), dk)
    cylinder(solid, v3(-0.07, 1.08, -0.06), v3(0.07, 1.08, -0.06), 0.026, 0.026, 12, dk)
    for s in (-1, 1):
        lathe(solid, [(0.014, 0), (0.03, 0.012), (0.034, 0.03), (0.012, 0.04)], 12, CREAM, at=(s * 0.075, 1.08, -0.06), M=rot_z(-s * math.pi / 2), cap=True)
    rope(solid, v3(0.1, 2.34, 0.2), v3(0.1, 1.55, 0.2), 0, 0.006, 6, 5)
    torus(planks, v3(0.1, 1.5, 0.2), 0.045, 0.012, WHITE, 16, 6, M=rot_x(math.pi / 2))
    pipe(solid, [v3(0, 2.36, 0.2), v3(0.1, 2.34, 0.2)], 0.009, dk, 6)
    # tray
    for s in (-1, 1):
        box(planks, v3(s * 0.66, 0.05, 0.42), (0.04, 0.075, 0.68), WARM, top_col=WHITE)
        box(planks, v3(0, 0.05, 0.42 + s * 0.68), (0.7, 0.075, 0.04), WARM, top_col=WHITE)
    rng = random.Random(9)
    for k in range(150):
        soft(solid, v3(rng.uniform(-0.59, 0.59), 0.03 + rng.uniform(0, 0.02), 0.42 + rng.uniform(-0.61, 0.61)), (rng.uniform(0.03, 0.06), 0.022, rng.uniform(0.025, 0.045)), rng.choice([hexc('#b9b3a6'), hexc('#8f8d88'), hexc('#d8d0c0'), hexc('#7e8587'), hexc('#c9b79c')]), e=(1, 1), seg=(7, 4), M=rot_y(rng.random() * 3))
    for k in range(9):
        box(planks, v3(0, 0.085, 0.05 + k * 0.092), (0.42, 0.013, 0.034), WARM, top_col=WHITE)
    for s in (-1, 1):
        box(planks, v3(s * 0.33, 0.062, 0.42), (0.03, 0.014, 0.4), DARK)
    # shelf with soap, hooks with a towel, a post beside it
    cylinder(planks, v3(0.78, -0.4, -0.1), v3(0.78, 1.72, -0.1), 0.05, 0.045, 10, WARM)
    box(planks, v3(0.78, 1.12, 0.03), (0.15, 0.014, 0.1), WHITE)
    bottle(solid, v3(0.71, 1.134, 0.03), LEAF, 0.18, 0.03, label=CREAM); bottle(solid, v3(0.8, 1.134, 0.05), PINK, 0.16, 0.028, label=CREAM)
    soft(solid, v3(0.88, 1.15, 0.03), (0.035, 0.016, 0.025), CREAM, e=(0.6, 0.6), seg=(12, 6))
    pipe(solid, [v3(0.78, 1.55, -0.06), v3(0.78, 1.53, 0.05), v3(0.78, 1.58, 0.06)], 0.009, dk, 6, bend=0.02)
    canvas = MB()
    sheet(canvas, lambda u, v: v3(0.78 + (u - 0.5) * (0.12 + 0.3 * min(1, v * 2.2)), 1.56 - 0.86 * v, 0.055 + 0.03 * math.sin(u * 15) * min(1, 2 * v)), 12, 14, lambda u, v: SKY if int(v * 14) % 4 < 2 else CREAM, wind=lambda u, v: (0.22 * v * v, 0.5))
    out(emit, 'beachShower', tri_planks=planks, solid=solid, canvas=canvas)
    drop = MB()
    tube(drop, [v3(0, -0.05, 0), v3(0, -0.02, 0), v3(0, 0.05, 0)], [0.004, 0.0065, 0.0015], 5, [hexc('#e8f7fb')] * 3, [(0, 0)] * 3)
    out(emit, 'waterDrop', solid=drop)


# ------------------------------------------------------------------ sandcastle in four steps, digging
def crenels(mb, x, z, y, r, n=8, s=0.028, col=SAND):
    for k in range(n):
        a = math.tau * (k + 0.5) / n
        box(mb, v3(x + math.cos(a) * r, y + s, z + math.sin(a) * r), (s * 0.8, s, s * 0.8), col, M=rot_y(-a), ch=0.004)


def sand_tower(mb, x, z, y, r, h, spire=0.0, bands=2):
    lathe(mb, [(r * 1.16, y - 0.03), (r * 1.04, y + 0.03), (r * 0.95, y + h - 0.05), (r * 1.14, y + h - 0.015), (r * 1.16, y + h + 0.012), (r * 1.1, y + h + 0.016)], 18, SAND, at=(x, 0, z), cap=True,
          cols=[SAND_WET, mix(SAND, SAND_WET, 0.4), SAND, shade(SAND, 0.94), SAND, shade(SAND, 1.03)])
    for k in range(bands):
        torus(mb, v3(x, y + h * (0.35 + 0.3 * k), z), r * 0.995, 0.007, shade(SAND, 0.92), 18, 5)
    crenels(mb, x, z, y + h + 0.012, r * 1.02, 8, 0.024 + r * 0.03)
    if spire:
        lathe(mb, [(r * 0.86, y + h + 0.01), (r * 0.8, y + h + 0.05), (r * 0.42, y + h + spire * 0.6), (0.008, y + h + spire)], 16, SAND, at=(x, 0, z), cols=[SAND, SAND, shade(SAND, 0.97), SAND], cap=True)


def castle(emit):
    rng = random.Random(41)

    def step_a(sand, solid):                                    # moat, mound, bucket and spade
        lathe(sand, [(1.5, -0.03), (1.4, 0.055), (1.28, 0.075), (1.16, 0.03), (1.08, -0.02)], 40, SAND, cols=[SAND, SAND, shade(SAND, 1.03), SAND_WET, shade(SAND_WET, 0.85)])
        lathe(sand, [(1.09, -0.02), (0.98, 0.0), (0.9, 0.1), (0.8, 0.155), (0.001, 0.17)], 40, SAND, cols=[shade(SAND_WET, 0.85), SAND_WET, SAND, SAND, shade(SAND, 1.02)])
        for k in range(26):
            a = rng.random() * math.tau
            r = rng.uniform(1.3, 1.62)
            soft(sand, v3(math.cos(a) * r, 0.03, math.sin(a) * r), (0.06, 0.03, 0.05), SAND, e=(1, 1), seg=(8, 4), M=rot_y(a))
        c = v3(1.78, 0, 0.55)
        lathe(solid, [(0.11, 0.0), (0.115, 0.01), (0.15, 0.25), (0.165, 0.255), (0.165, 0.275), (0.145, 0.275), (0.14, 0.22)], 22, SKY, at=c, cols=[SKY] * 3 + [SUN] * 3 + [shade(SKY, 0.7)])
        lathe(solid, [(0.142, 0.21), (0.001, 0.235)], 18, SAND, at=c)
        torus(solid, c + v3(0, 0.27, 0.0), 0.155, 0.0065, SUN, 20, 5, M=rot_x(1.2))
        for k in range(5):
            a = k * math.tau / 5
            disc(solid, c + v3(math.cos(a) * 0.136, 0.13, math.sin(a) * 0.136), 0.03, CREAM, 10, n=v3(math.cos(a), -0.15, math.sin(a)))
        M = rot_z(-0.28) @ rot_x(0.1)
        o = v3(1.55, 0.0, 0.95)
        cylinder(solid, o + M @ v3(0, 0.1, 0), o + M @ v3(0, 0.46, 0), 0.013, 0.013, 8, SUN)
        cylinder(solid, o + M @ v3(-0.055, 0.47, 0), o + M @ v3(0.055, 0.47, 0), 0.015, 0.015, 8, CORAL)
        soft(solid, o + M @ v3(0, 0.04, 0), (0.06, 0.09, 0.012), CORAL, e=(0.5, 0.5), seg=(14, 8), M=M)

    def step_b(sand, solid):                                    # four towers and the walls between them, a gate in front
        for sx in (-1, 1):
            for sz in (-1, 1):
                sand_tower(sand, sx * 0.62, sz * 0.62, 0.13, 0.15, 0.36)
        for s in (-1, 1):
            for (c, h) in ((v3(s * 0.62, 0.25, 0), (0.06, 0.12, 0.48)), (v3(0, 0.25, -0.62), (0.48, 0.12, 0.06))):
                box(sand, c, h, SAND, top_col=shade(SAND, 1.04), ch=0.012)
            box(sand, v3(s * 0.31, 0.25, 0.62), (0.17, 0.12, 0.06), SAND, top_col=shade(SAND, 1.04), ch=0.012)
            for k in range(6):
                box(sand, v3(s * 0.62, 0.395, -0.4 + 0.16 * k), (0.045, 0.028, 0.042), SAND, ch=0.005)
                box(sand, v3(-0.4 + 0.16 * k, 0.395, -0.62), (0.042, 0.028, 0.045), SAND, ch=0.005)
        # gate house with an arch
        for s in (-1, 1):
            box(sand, v3(s * 0.16, 0.29, 0.64), (0.055, 0.17, 0.1), SAND, ch=0.01)
        box(sand, v3(0, 0.45, 0.64), (0.215, 0.05, 0.1), SAND, ch=0.01)
        torus(sand, v3(0, 0.34, 0.745), 0.105, 0.012, shade(SAND, 0.9), 20, 5, M=rot_x(math.pi / 2))
        for k in range(4):
            box(sand, v3(-0.165 + 0.11 * k, 0.525, 0.7), (0.03, 0.028, 0.035), SAND, ch=0.005)
        for k in range(9):                                      # a bridge of sticks over the moat
            cylinder(solid, v3(-0.14, 0.095 - 0.004 * abs(k - 4), 0.86 + k * 0.058), v3(0.14, 0.095 - 0.004 * abs(k - 4), 0.865 + k * 0.058), 0.018, 0.016, 7, hexc('#b39568') if k % 2 else hexc('#9c7f56'))

    def step_c(sand, solid):                                    # the keep on its terrace, with stairs and tall spires
        box(sand, v3(0, 0.27, -0.04), (0.38, 0.13, 0.36), shade(SAND, 0.98), top_col=shade(SAND, 1.03), ch=0.02)
        for k in range(5):
            box(sand, v3(0, 0.17 + 0.0 * k + 0.044 * (4 - k) / 2 + 0.01, 0.35 + 0.035 * k), (0.09, 0.03 + 0.022 * (4 - k), 0.0175), SAND, top_col=shade(SAND, 1.04), ch=0)
        sand_tower(sand, 0, -0.1, 0.38, 0.19, 0.5, spire=0.42, bands=3)
        for (x, z, r, h, sp) in ((-0.27, 0.16, 0.085, 0.27, 0.24), (0.27, 0.16, 0.085, 0.27, 0.24), (-0.28, -0.3, 0.095, 0.42, 0.28), (0.28, -0.3, 0.095, 0.34, 0.28)):
            sand_tower(sand, x, z, 0.36, r, h, spire=sp, bands=1)
        for a in range(5):                                      # buttresses round the keep
            t = a * math.tau / 5 + 0.3
            box(sand, v3(math.cos(t) * 0.2, 0.47, -0.1 + math.sin(t) * 0.2), (0.022, 0.09, 0.05), SAND, M=rot_y(-t + math.pi / 2), ch=0.004)

    def step_d(sand, solid, cloth):                             # windows, doors, shells, starfish, flags
        dark = hexc('#6b5436')
        for (x, y, z, w, h) in ((0, 0.66, 0.093, 0.028, 0.05), (-0.62, 0.35, 0.755, 0.02, 0.035), (0.62, 0.35, 0.755, 0.02, 0.035), (-0.27, 0.5, 0.232, 0.015, 0.03), (0.27, 0.5, 0.232, 0.015, 0.03)):
            soft(solid, v3(x, y, z), (w, h, 0.012), dark, e=(0.6, 0.6), seg=(12, 8))
        soft(solid, v3(0, 0.44, 0.325), (0.05, 0.075, 0.012), dark, e=(0.6, 0.7), seg=(14, 8))
        for k in range(22):                                     # shells pressed along the walls and the edge of the moat
            a = math.tau * k / 22
            fan(solid, v3(math.cos(a) * 1.27, 0.075, math.sin(a) * 1.27), 0.045, [SHELL, CREAM, PINK][k % 3], rot_y(-a + math.pi / 2) @ rot_x(-1.0))
        for s in (-1, 1):
            for k in range(5):
                fan(solid, v3(s * 0.688, 0.27, -0.36 + 0.18 * k), 0.034, [CREAM, SHELL][k % 2], rot_y(s * math.pi / 2))
            fan(solid, v3(s * 0.31, 0.27, 0.688), 0.04, PINK, np.eye(3))
        star(solid, v3(0, 0.56, 0.745), 0.05, CORAL, np.eye(3))
        star(solid, v3(0.95, 0.12, 0.1), 0.08, hexc('#f0a23c'), rot_z(-0.9) @ rot_x(-math.pi / 2))
        for (x, y, z, c, s) in ((0, 1.29, -0.1, CORAL, 1.0), (-0.28, 1.05, -0.3, SUN, 0.7), (0.28, 0.97, -0.3, SKY, 0.7), (-0.62, 0.52, 0.62, CORAL, 0.75), (0.62, 0.52, 0.62, CORAL, 0.75), (-0.62, 0.52, -0.62, SUN, 0.75), (0.62, 0.52, -0.62, SUN, 0.75)):
            cylinder(solid, v3(x, y - 0.02, z), v3(x, y + 0.24 * s, z), 0.0055, 0.0045, 6, WOOD_PALE)
            sheet(cloth, lambda u, v, x=x, y=y, z=z, s=s: v3(x + 0.005 + 0.17 * s * u, y + 0.235 * s - (0.11 * s * v) * (1 - u) - 0.055 * s * u, z + 0.012 * math.sin(u * 5)), 5, 3, lambda u, v, c=c: c, wind=lambda u, v: (0.35 * u, 0.1))
    steps = {}
    for name, f in (('castleA', step_a), ('castleB', step_b), ('castleC', step_c)):
        sand, solid = MB(), MB()
        f(sand, solid)
        steps[name] = (sand, solid)
        emit(name, 'solid', 0, sand, custom_normals=False, sharp_angle=40)
        if solid.tris():
            emit(name, 'solid-b', 0, solid, custom_normals=False, sharp_angle=40)
    sand, solid, cloth = MB(), MB(), MB()
    step_d(sand, solid, cloth)
    out(emit, 'castleD', solid=solid, canvas=cloth)
    # the finished castle as one piece, for the places where it is only looked at
    sand, bits, flags = MB(), MB(), MB()
    step_a(sand, bits); step_b(sand, bits); step_c(sand, bits); step_d(sand, bits, flags)
    out(emit, 'sandcastle', solid=sand, solid_b=bits, canvas=flags)


def fan(mb, c, r, col, M):
    """Scallop shell, open side down, facing local +Z."""
    c = np.array(c, dtype=float)
    n = 9
    for s in (1, -1):                                          # outside and inside of the shell
        hub = mb.add(c + M @ v3(0, -r * 0.55, 0.004), M @ v3(0, 0, s), shade(col, 0.85), (-1, 0))
        row = []
        for i in range(2 * n + 1):
            a = -1.25 + 2.5 * i / (2 * n)
            k = 1.0 if i % 2 else 0.93
            row.append(mb.add(c + M @ v3(math.sin(a) * r * k, -r * 0.55 + math.cos(a) * r * 1.35 * k, r * (0.32 if i % 2 else 0.22)), norm(M @ v3(math.sin(a) * 0.6, 0.4, 1)) * s, shade(col, 1.0 if i % 2 else 0.82), (-1, 0)))
        for i in range(2 * n):
            mb.tri(*((hub, row[i + 1], row[i]) if s > 0 else (hub, row[i], row[i + 1])))


def star(mb, c, r, col, M):
    """Starfish in the local xy plane."""
    c = np.array(c, dtype=float)
    top = mb.add(c + M @ v3(0, 0, r * 0.34), M @ v3(0, 0, 1), shade(col, 1.1), (-1, 0))
    for k in range(5):
        a = math.pi / 2 + math.tau * k / 5
        tip = v3(math.cos(a), math.sin(a), 0) * r
        l = v3(math.cos(a - math.pi / 5), math.sin(a - math.pi / 5), 0) * r * 0.4
        q = v3(math.cos(a + math.pi / 5), math.sin(a + math.pi / 5), 0) * r * 0.4
        mid = v3(math.cos(a), math.sin(a), 0) * r * 0.55 + v3(0, 0, r * 0.2)
        T, A, B, C = (mb.add(c + M @ p, M @ norm(p + v3(0, 0, r)), shade(col, s), (-1, 0)) for p, s in ((tip, 0.9), (l, 0.8), (q, 0.8), (mid, 1.05)))
        for t in ((A, T, C), (T, B, C), (A, C, top), (C, B, top)):
            mb.tri(*t)


def digging(emit):
    """Digging for finds: a cross of driftwood and shells marks the spot, the hole with its spoil heap, a spade, and what comes out."""
    solid, planks = MB(), MB()
    for s in (-1, 1):
        tube(planks, [v3(-s * 0.34, 0.02, -0.34), v3(0, 0.035 + 0.02 * s, 0.02), v3(s * 0.34, 0.02, 0.34)], [0.024, 0.032, 0.02], 8, [WHITE, WARM, WHITE], [(0, 0)] * 3)
    rng = random.Random(8)
    for k in range(12):
        a = math.tau * k / 12
        fan(solid, v3(math.cos(a) * 0.56, 0.018, math.sin(a) * 0.56), 0.05, [SHELL, CREAM, PINK][k % 3], rot_y(-a + math.pi / 2) @ rot_x(-1.25))
    out(emit, 'digMark', tri_planks=planks, solid=solid)
    hole = MB()
    n = 30
    prof = [(0.001, 0.012), (0.2, 0.012), (0.36, 0.014), (0.42, 0.05), (0.5, 0.115), (0.62, 0.075), (0.78, -0.03)]
    rings = []
    for i, (r, y) in enumerate(prof):
        rings.append([hole.add(v3(math.cos(t) * r * (1 + 0.05 * math.sin(3 * t + i)), y * (1 + 0.35 * math.sin(2 * t + 1) * (i > 2)), math.sin(t) * r * (1 + 0.05 * math.cos(2 * t))), UP, [hexc('#6e5a3c'), hexc('#7d6744'), hexc('#94794f'), SAND_WET, SAND, SAND, SAND][i], (-1, 0)) for t in [math.tau * j / n for j in range(n)]])
    for a, b in zip(rings, rings[1:]):
        for j in range(n):
            k = (j + 1) % n
            hole.quad(a[j], a[k], b[k], b[j])
    soft(hole, v3(0.82, 0.06, -0.35), (0.36, 0.2, 0.3), SAND, e=(1, 1), seg=(20, 8), bulge=lambda p: 1 + 0.06 * math.sin(p[0] * 9) * math.cos(p[2] * 7))
    for k in range(16):
        a = rng.random() * math.tau
        soft(hole, v3(math.cos(a) * rng.uniform(0.6, 0.95), 0.03, math.sin(a) * rng.uniform(0.6, 0.95)), (0.05, 0.03, 0.045), SAND_WET, e=(1, 1), seg=(8, 4))
    out(emit, 'digHole', solid=hole)
    clod = MB()                                                 # a lump of damp sand, for whatever flies off a spade
    for c, r in (((0, 0, 0), 0.03), ((0.024, 0.008, 0.01), 0.02), ((-0.018, 0.012, -0.014), 0.022)):
        soft(clod, v3(*c), (r, r * 0.8, r), SAND_WET, e=(0.9, 0.9), seg=(8, 5))
    out(emit, 'sandClod', solid=clod)
    sp, so = MB(), MB()                                         # spade standing in the sand, blade down, origin at the sand
    cylinder(sp, v3(0, 0.12, 0), v3(0, 0.92, 0), 0.017, 0.016, 10, WARM)
    pipe(so, [v3(0, 0.9, 0), v3(-0.055, 0.97, 0), v3(-0.055, 1.03, 0)], 0.01, STEEL, 7); pipe(so, [v3(0, 0.9, 0), v3(0.055, 0.97, 0), v3(0.055, 1.03, 0)], 0.01, STEEL, 7)
    cylinder(sp, v3(-0.062, 1.03, 0), v3(0.062, 1.03, 0), 0.016, 0.016, 10, WHITE)
    lathe(so, [(0.026, 0.06), (0.024, 0.24), (0.019, 0.26)], 12, STEEL)
    sheet(so, lambda u, v: v3((2 * u - 1) * 0.1 * (1 - 0.75 * max(0, v - 0.55) ** 1.5 * 3), 0.12 - 0.3 * v, 0.02 * (1 - (2 * u - 1) ** 2)), 8, 8, ALU, flip=False)
    sheet(so, lambda u, v: v3((2 * u - 1) * 0.1 * (1 - 0.75 * max(0, v - 0.55) ** 1.5 * 3), 0.12 - 0.3 * v, 0.02 * (1 - (2 * u - 1) ** 2) - 0.004), 8, 8, STEEL, flip=True)
    out(emit, 'spade', tri_planks=sp, solid=so)
    # ---- the finds
    gold, dk = hexc('#e8b93c'), hexc('#a87a24')
    m = MB()                                                    # a heap of old coins in a purse
    soft(m, v3(0, 0.05, 0), (0.12, 0.07, 0.1), hexc('#8a5a38'), e=(0.8, 0.8), seg=(20, 10), bulge=lambda p: 1 + 0.05 * math.sin(math.atan2(p[2], p[0]) * 9))
    for k in range(22):
        a, r = rng.random() * 6.28, rng.uniform(0, 0.1)
        T = rot_y(a) @ rot_x(rng.uniform(-0.5, 0.5))
        c = v3(math.cos(a) * r, 0.115 + rng.uniform(0, 0.03) - r * 0.3, math.sin(a) * r)
        lathe(m, [(0.027, -0.002), (0.028, 0.0), (0.027, 0.002), (0.021, 0.0015)], 14, gold, at=c, M=T, cols=[dk, gold, gold, dk], cap=True)
    out(emit, 'findCoins', solid=m)
    m = MB()                                                    # bottle post
    M = rot_z(1.15)
    lathe(m, [(0.045, 0), (0.052, 0.01), (0.052, 0.17), (0.04, 0.205), (0.017, 0.235), (0.016, 0.285), (0.021, 0.287), (0.021, 0.3)], 18, GLASS, at=(0.12, 0.05, 0), M=M, cols=[shade(GLASS, 0.7), GLASS, GLASS, GLASS, shade(GLASS, 1.1), GLASS, GLASS, GLASS], cap=True)
    cylinder(m, v3(0.12, 0.05, 0) + M @ v3(0, 0.29, 0), v3(0.12, 0.05, 0) + M @ v3(0, 0.325, 0), 0.016, 0.018, 10, hexc('#c49a62'))
    lathe(m, [(0.0535, 0.05), (0.0535, 0.13)], 18, CREAM, at=(0.12, 0.05, 0), M=M)
    torus(m, v3(0.12, 0.05, 0) + M @ v3(0, 0.09, 0), 0.0545, 0.004, CORAL, 18, 5, M=M)
    out(emit, 'findBottle', solid=m)
    m = MB()                                                    # great conch: a turning, tapering spiral
    pts, rad, cols = [], [], []
    for i in range(64):
        t = i / 63
        a = t * math.tau * 3.4
        r = 0.085 * (1 - t) ** 1.25 + 0.004
        pts.append(v3(math.cos(a) * r, 0.09 + 0.05 * t + 0.0, math.sin(a) * r) + v3(0.0, 0.1 * t, 0))
        rad.append(0.062 * (1 - t) ** 1.1 + 0.005)
        cols.append(mix(PINK if i < 5 else SHELL, hexc('#d99a6c'), 0.5 + 0.5 * math.sin(i * 1.1)))
    tube(m, pts, rad, 12, cols, [(0, 0)] * 64)
    lathe(m, [(0.012, -0.05), (0.035, 0.0), (0.075, 0.06), (0.09, 0.1), (0.06, 0.13)], 18, SHELL, cols=[SHELL, hexc('#d99a6c'), SHELL, hexc('#d99a6c'), SHELL], cap=True)
    for k in range(7):
        a = k * 0.8
        cylinder(m, v3(math.cos(a) * 0.1, 0.12, math.sin(a) * 0.1), v3(math.cos(a) * 0.165, 0.15, math.sin(a) * 0.165), 0.018, 0.002, 7, CREAM)
    out(emit, 'findConch', solid=m)
    m = MB()                                                    # brass compass
    lathe(m, [(0.07, 0.0), (0.083, 0.008), (0.086, 0.03), (0.08, 0.045), (0.072, 0.046), (0.07, 0.036)], 28, gold, cols=[dk, gold, gold, gold, dk, dk])
    disc(m, v3(0, 0.036, 0), 0.071, CREAM, 28)
    for k in range(16):
        a = math.tau * k / 16
        box(m, v3(math.cos(a) * 0.058, 0.038, math.sin(a) * 0.058), (0.008 if k % 4 == 0 else 0.004, 0.001, 0.0016), NAVY, M=rot_y(-a), ch=0)
    for s, c in ((1, CORAL), (-1, NAVY)):
        tip, w1, w2 = v3(0.0, 0.042, -0.055 * s), v3(0.009, 0.042, 0), v3(-0.009, 0.042, 0)
        for back in (False, True):
            ids = [m.add(p, UP, c, (-1, 0)) for p in (tip, w1, w2)]
            m.tri(*(ids[::-1] if back else ids))
    torus(m, v3(0, 0.02, -0.105), 0.02, 0.005, gold, 14, 6)
    out(emit, 'findCompass', solid=m)
    m = MB()                                                    # an old boot with a crab claw's worth of weed on it
    lea = hexc('#6d4a34')
    tube(m, [v3(0, 0.02, -0.05), v3(0, 0.1, -0.06), v3(0, 0.26, -0.065), v3(0, 0.3, -0.065)], [0.062, 0.058, 0.066, 0.07], 14, [lea, lea, shade(lea, 1.1), shade(lea, 1.25)], [(0, 0)] * 4, cap=False)
    lathe(m, [(0.066, 0.295), (0.055, 0.2)], 14, BLACK, at=(0, 0, -0.065))
    soft(m, v3(0, 0.055, 0.06), (0.056, 0.055, 0.13), lea, e=(0.8, 0.8), seg=(18, 10))
    soft(m, v3(0, 0.008, 0.03), (0.062, 0.014, 0.165), BLACK, e=(0.6, 0.5), seg=(18, 5))
    for k in range(4):
        pipe(m, [v3(-0.035, 0.12 + k * 0.035, 0.0 - k * 0.004), v3(0.035, 0.13 + k * 0.035, 0.002 - k * 0.004)], 0.005, CREAM, 5)
    for k in range(5):
        tube(m, [v3(0.03 * math.cos(k), 0.3, -0.06 + 0.03 * math.sin(k)), v3(0.075 * math.cos(k * 1.3), 0.27, -0.06 + 0.075 * math.sin(k * 1.3)), v3(0.085 * math.cos(k * 1.3), 0.13 + 0.02 * k, -0.06 + 0.085 * math.sin(k * 1.3))], [0.008, 0.012, 0.004], 5, [LEAF] * 3, [(0, 0)] * 3)
    out(emit, 'findBoot', solid=m)
    m = MB()                                                    # a pearl in its shell
    for s in (-1, 1):
        T = rot_x(-0.25 if s > 0 else -1.35)
        for k in range(9):
            a = -1.2 + 2.4 * k / 8
            soft(m, v3(0, 0.02, -0.07) + T @ v3(math.sin(a) * 0.05, 0.0, 0.03 + math.cos(a) * 0.055), (0.017, 0.012, 0.05), hexc('#b7a9b8') if s > 0 else hexc('#cfc0c8'), e=(1, 1), seg=(10, 6), M=T @ rot_y(a))
        soft(m, v3(0, 0.026, -0.07) + T @ v3(0, 0.008, 0.075), (0.062, 0.008, 0.06), hexc('#f1e4ea'), e=(1, 1), seg=(18, 6), M=T)
    sphere(m, v3(0, 0.052, 0.012), 0.024, hexc('#fffaf2'), 16)
    out(emit, 'findPearl', solid=m)


# ------------------------------------------------------------------ kites, radio, picnic, driftwood
def kites(emit):
    """A delta kite (origin at the bridle, nose to +Y, belly to +Z), one bow of its tail, the reel, and a rack with kites waiting on it."""
    def delta(cloth, canvas, solid, c=(0, 0, 0), M=np.eye(3), s=1.0):
        c = np.array(c, dtype=float)
        for sx in (-1, 1):
            def W(u, v, sx=sx):
                x = sx * 0.95 * u
                y0, y1 = 0.62 - 0.72 * u, -0.42 + 0.3 * u + 0.05 * math.sin(math.pi * u * 2)
                return c + M @ (v3(x, y0 + (y1 - y0) * v, -0.12 * u - 0.05 * math.sin(math.pi * u) * math.sin(math.pi * v)) * s)
            sheet(cloth, W, 12, 8, lambda u, v: PAINT_WHITE if (u < 0.3 or u > 0.55) else shade(PAINT_WHITE, 0.55), wind=lambda u, v: (0.02 + 0.1 * u * v, 0.2))
            K = lambda u, v, sx=sx: c + M @ (v3(sx * (0.42 * u * (1 - v)), 0.62 - 1.05 * (u * 0 + v) - 0.31 * u * (1 - v), 0.006 - 0.05 * u * (1 - v)) * s)
            sheet(canvas, K, 5, 6, lambda u, v: SUN, wind=lambda u, v: (0.02, 0.2))
            tube(solid, [c + M @ (v3(0, 0.63, 0.005) * s), c + M @ (v3(sx * 0.95, -0.1, -0.12) * s)], [0.007 * s] * 2, 6, [BLACK] * 2, [(0, 0)] * 2)
            cylinder(solid, c + M @ (v3(0, 0.12, 0.0) * s), c + M @ (v3(sx * 0.58, 0.18, -0.085) * s), 0.006 * s, 0.006 * s, 6, BLACK)
        cylinder(solid, c + M @ (v3(0, 0.63, 0.004) * s), c + M @ (v3(0, -0.45, 0.004) * s), 0.007 * s, 0.007 * s, 6, BLACK)
        sheet(canvas, lambda u, v: c + M @ (v3(0, 0.38 - 0.62 * u * 1.0 + 0.16 * v * (1 - abs(2 * u - 1)) * 0, 0.0 + 0.2 * v * (1 - abs(2 * u - 1) ** 1.3)) * s), 8, 3, lambda u, v: CORAL)      # keel
        for x in (-0.085, 0.085):
            disc(solid, c + M @ (v3(x, 0.24, 0.02) * s), 0.034 * s, CREAM, 14, n=M @ v3(0, 0, 1)); disc(solid, c + M @ (v3(x, 0.232, 0.025) * s), 0.017 * s, BLACK, 10, n=M @ v3(0, 0, 1))
    cloth, canvas, solid = MB(), MB(), MB()
    delta(cloth, canvas, solid)
    out(emit, 'kite', cloth=cloth, canvas=canvas, solid=solid)
    bow = MB()
    for s in (-1, 1):
        sheet(bow, lambda u, v, s=s: v3(s * 0.12 * u, 0.055 * (2 * v - 1) * u ** 0.6, 0.02 * math.sin(u * 4)), 4, 2, lambda u, v: PAINT_WHITE if v > 0.5 else shade(PAINT_WHITE, 0.8), wind=lambda u, v: (0.25 * u, 0.3))
    sphere(bow, v3(0, 0, 0), 0.014, PAINT_WHITE, 6)
    out(emit, 'kiteBow', cloth=bow)
    reel, rs = MB(), MB()
    for s in (-1, 1):
        lathe(reel, [(0.075, -0.008), (0.08, 0.0), (0.075, 0.008)], 20, WARM, at=(s * 0.06, 0, 0), M=rot_z(math.pi / 2), cap=True)
        cylinder(reel, v3(s * 0.06, 0, 0), v3(s * 0.17, 0, 0), 0.016, 0.014, 9, WHITE)
    cylinder(rs, v3(-0.055, 0, 0), v3(0.055, 0, 0), 0.052, 0.052, 18, CREAM)
    for k in range(7):
        torus(rs, v3(-0.042 + 0.014 * k, 0, 0), 0.052, 0.005, shade(CREAM, 0.9), 18, 4, M=rot_z(math.pi / 2))
    out(emit, 'kiteReel', tri_planks=reel, solid=rs)
    planks, solid, cloth, canvas = MB(), MB(), MB(), MB()
    for sx in (-1, 1):
        cylinder(planks, v3(sx * 1.35, -0.4, 0.3), v3(sx * 1.2, 1.95, 0), 0.045, 0.04, 9, WARM)
        cylinder(planks, v3(sx * 1.35, -0.4, -0.4), v3(sx * 1.2, 1.9, 0), 0.04, 0.036, 9, DARK)
        lashing(solid, v3(sx * 1.2, 1.85, 0), 0.055, ROPE, 0.1)
    for y in (1.78, 0.75):
        cylinder(planks, v3(-1.42, y, 0.03 if y > 1 else 0.17), v3(1.42, y, 0.03 if y > 1 else 0.17), 0.035, 0.033, 9, WARM)
    delta(cloth, canvas, solid, v3(-0.62, 1.22, 0.14), rot_x(-0.12) @ rot_z(0.06), 0.72)
    delta(cloth, canvas, solid, v3(0.68, 1.26, 0.15), rot_x(-0.12) @ rot_z(-0.08), 0.62)
    for k, c in enumerate((CORAL, SKY, SUN)):                   # windsocks on top
        x = -1.2 + 1.2 * k
        cylinder(solid, v3(x, 1.8, 0), v3(x, 2.5, 0), 0.01, 0.008, 6, CREAM)
        sheet(canvas, lambda u, v, x=x, c=c: v3(x + 0.03 + 0.5 * u, 2.44 + math.sin(v * math.tau) * (0.075 - 0.045 * u) - 0.1 * u * u, math.cos(v * math.tau) * (0.075 - 0.045 * u)), 8, 9, lambda u, v, c=c: c if int(u * 5) % 2 == 0 else CREAM, wind=lambda u, v: (0.1 + 0.6 * u, 0.3), flat=True)
    box(planks, v3(0, 0.28, 0.14), (1.2, 0.02, 0.16), WARM, top_col=WHITE)
    for k in range(3):
        o = v3(-0.7 + 0.7 * k, 0.38, 0.14)
        for s in (-1, 1):
            cylinder(planks, o + v3(s * 0.052, 0, 0), o + v3(s * 0.068, 0, 0), 0.078, 0.078, 16, WARM)
        cylinder(solid, o - v3(0.055, 0, 0), o + v3(0.055, 0, 0), 0.052, 0.052, 16, [CORAL, CREAM, SKY][k])
    out(emit, 'kiteRack', tri_planks=planks, solid=solid, cloth=cloth, canvas=canvas)


def radio(emit):
    """Portable radio with two speakers, a cassette door, dials, handle and aerial. 0.52 wide, origin under its middle."""
    s = MB()
    red, dark = CORAL, hexc('#2b2f33')
    soft(s, v3(0, 0.15, 0), (0.26, 0.145, 0.07), red, e=(0.16, 0.16), seg=(36, 12))
    box(s, v3(0, 0.16, 0.066), (0.238, 0.115, 0.007), CREAM)
    for sx in (-1, 1):
        c = v3(sx * 0.158, 0.135, 0.075)
        for r, col, d in ((0.077, STEEL, 0.0), (0.07, dark, 0.003), (0.052, hexc('#474d52'), 0.005), (0.024, STEEL, 0.009)):
            cylinder(s, c, c + v3(0, 0, 0.004 + d), r, r, 24, col)
        for k in range(8):
            a = math.tau * k / 8
            sphere(s, c + v3(math.cos(a) * 0.0735, math.sin(a) * 0.0735, 0.006), 0.004, dark, 6)
    box(s, v3(0, 0.12, 0.077), (0.066, 0.042, 0.006), dark)
    box(s, v3(0, 0.125, 0.084), (0.052, 0.026, 0.002), GLASS)
    for sx in (-1, 1):
        cylinder(s, v3(sx * 0.022, 0.125, 0.084), v3(sx * 0.022, 0.125, 0.088), 0.01, 0.01, 10, CREAM)
    box(s, v3(0, 0.24, 0.076), (0.15, 0.015, 0.004), dark)
    for k in range(9):
        box(s, v3(-0.13 + 0.0325 * k, 0.24, 0.081), (0.0012, 0.009, 0.001), CREAM, ch=0)
    box(s, v3(0.04, 0.24, 0.082), (0.002, 0.012, 0.001), CORAL, ch=0)
    for k in range(5):
        box(s, v3(-0.05 + 0.025 * k, 0.185, 0.078), (0.0095, 0.008, 0.008), [SUN, CREAM, CREAM, CREAM, CORAL][k])
    for sx in (-1, 1):
        cylinder(s, v3(sx * 0.2, 0.24, 0.07), v3(sx * 0.2, 0.24, 0.09), 0.018, 0.016, 14, STEEL)
    pipe(s, [v3(-0.21, 0.27, 0), v3(-0.21, 0.355, 0), v3(0.21, 0.355, 0), v3(0.21, 0.27, 0)], 0.012, dark, 8, bend=0.03)
    cylinder(s, v3(0.2, 0.29, -0.045), v3(0.36, 0.66, -0.06), 0.004, 0.0025, 6, ALU)
    sphere(s, v3(0.36, 0.66, -0.06), 0.006, ALU, 6)
    out(emit, 'beachRadio', solid=s)


def picnic(emit):
    """Chequered blanket 2.1 x 1.8 with a hamper, a melon, bread, glasses and two cushions."""
    paint, solid, planks = MB(), MB(), MB()
    sheet(paint, lambda u, v: v3((u - 0.5) * 2.1 + 0.015 * math.sin(v * 9), 0.014 + 0.016 * max(0, math.sin(u * 9 + v * 4)) * max(0, math.sin(v * 8)), (v - 0.5) * 1.8 + 0.015 * math.sin(u * 8)), 28, 24,
          lambda u, v: PAINT_WHITE if (int(u * 14) % 2) + (int(v * 12) % 2) == 0 else shade(PAINT_WHITE, 0.8 if (int(u * 14) % 2) + (int(v * 12) % 2) == 1 else 0.58), flat=True)
    wick = [hexc('#c49a62'), hexc('#a97f4b'), hexc('#d5ae76')]
    c = v3(-0.55, 0.02, -0.45)
    for k in range(9):
        y = 0.02 + k * 0.03
        w, d = 0.27 + 0.003 * k, 0.17 + 0.003 * k
        pts = [c + v3(w * math.copysign(abs(math.cos(a)) ** 0.35, math.cos(a)), y, d * math.copysign(abs(math.sin(a)) ** 0.35, math.sin(a))) for a in np.linspace(0, math.tau, 33)]
        tube(solid, pts, [0.0175] * 33, 5, [wick[(k + i // 2) % 3] for i in range(33)], [(0, 0)] * 33, cap=False)
    for s, a in ((-1, 0.0), (1, 0.65)):                         # two lids, one of them raised
        M = rot_z(a)
        for k in range(5):
            box(solid, c + v3(0, 0.292, 0) + M @ v3(s * (0.03 + 0.055 * k), 0.006, 0), (0.026, 0.009, 0.17), wick[k % 3], M=M)
    pipe(solid, [c + v3(0, 0.25, -0.18), c + v3(0, 0.5, -0.14), c + v3(0, 0.5, 0.14), c + v3(0, 0.25, 0.18)], 0.014, wick[1], 7, bend=0.12)
    bottle(solid, c + v3(0.12, 0.13, 0.03), LEAF, 0.3, 0.038, M=rot_z(-0.25), cap=SUN, label=CREAM)
    # melon: half and two slices
    red, rind = hexc('#e8524a'), hexc('#3f7a3c')
    o = v3(0.35, 0.03, 0.1)
    lathe(planks, [(0.2, 0.03), (0.21, 0.035), (0.21, 0.05)], 24, WARM, at=(0.35, 0, 0.1), cap=True)
    lathe(solid, [(0.02, 0.052), (0.1, 0.075), (0.14, 0.13), (0.15, 0.185), (0.138, 0.186)], 24, rind, at=(0.3, 0, 0.06), cols=[rind, hexc('#5f9a4a'), rind, hexc('#5f9a4a'), CREAM])
    lathe(solid, [(0.138, 0.186), (0.001, 0.19)], 24, red, at=(0.3, 0, 0.06))
    for k in range(14):
        a, r = k * 2.4, 0.03 + 0.007 * k
        soft(solid, v3(0.3 + math.cos(a) * r, 0.191, 0.06 + math.sin(a) * r), (0.004, 0.003, 0.007), BLACK, e=(1, 1), seg=(6, 4), M=rot_y(-a))
    for k in range(2):
        f = MB(); pts = [(math.cos(a) * 0.12, math.sin(a) * 0.12) for a in np.linspace(math.pi, math.tau, 13)]
        plate(f, pts, 0.028, red, side=rind)
        solid.merge(f, M=rot_y(0.7 + k * 0.6) @ rot_x(0.25), t=v3(0.46 + 0.07 * k, 0.165, 0.18 - 0.1 * k))
    soft(solid, v3(0.02, 0.06, 0.42), (0.2, 0.045, 0.055), hexc('#cf9a55'), e=(0.9, 0.9), seg=(20, 8), M=rot_y(0.4))
    for k in range(5):
        box(solid, v3(0.02, 0.1, 0.42) + rot_y(0.4) @ v3(-0.12 + 0.06 * k, 0, 0), (0.005, 0.003, 0.035), hexc('#f0d7a6'), M=rot_y(0.75), ch=0)
    glass(solid, v3(-0.1, 0.022, -0.1), hexc('#e2604a')); glass(solid, v3(0.02, 0.022, 0.0), hexc('#f39a3a'))
    for k, (x, z, col) in enumerate(((0.75, -0.55, SUN), (-0.8, 0.5, SKY))):
        soft(solid, v3(x, 0.09, z), (0.22, 0.075, 0.22), col, e=(0.4, 0.6), seg=(22, 8), M=rot_y(0.5 + k), seam=CREAM, pucker=0.4)
        sphere(solid, v3(x, 0.135, z), 0.015, CREAM, 8)
    out(emit, 'picnicBlanket', paint=paint, solid=solid, tri_planks=planks)


def driftwood(emit):
    """A great bleached trunk to sit on (seat 0.44 at x 0) and an arch of driftwood hung with shells and cloth."""
    pale = (0.98, 0.95, 0.92)
    planks, solid = MB(), MB()
    rng = random.Random(77)

    def limb(pts, r0, r1, col=pale, sides=10):
        fine = []
        P = [np.array(p, dtype=float) for p in pts]
        for i in range(len(P) - 1):
            p0, p1, p2, p3 = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
            for t in np.linspace(0, 1, 5, endpoint=False):
                fine.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
        fine.append(P[-1])
        n = len(fine)
        tube(planks, fine, [(r0 + (r1 - r0) * i / (n - 1)) * (1 + 0.07 * math.sin(i * 1.9)) for i in range(n)], sides, [shade(col, 0.9 + 0.1 * rng.random()) for _ in range(n)], [(0, 0)] * n)
    limb([(-1.7, 0.2, 0.1), (-0.9, 0.22, 0.0), (0, 0.23, 0.0), (0.9, 0.25, 0.04), (1.6, 0.38, 0.12)], 0.235, 0.15, sides=14)
    limb([(1.4, 0.34, 0.1), (1.75, 0.62, 0.0), (1.95, 0.95, -0.15), (1.9, 1.2, -0.1)], 0.1, 0.03)
    limb([(1.5, 0.36, 0.1), (1.9, 0.42, 0.3), (2.25, 0.35, 0.42)], 0.09, 0.03)
    limb([(-1.2, 0.3, 0.0), (-1.45, 0.62, -0.18), (-1.4, 0.82, -0.32)], 0.07, 0.022)
    for k in range(5):
        a = k * 1.3
        limb([(-1.62, 0.2, 0.1), (-1.95, 0.2 + 0.18 * math.sin(a), 0.1 + 0.2 * math.cos(a)), (-2.15, 0.2 + 0.36 * math.sin(a), 0.1 + 0.42 * math.cos(a))], 0.075, 0.018)
    out(emit, 'driftLog', tri_planks=planks, solid=solid) if solid.tris() else out(emit, 'driftLog', tri_planks=planks)
    planks, solid, canvas = MB(), MB(), MB()
    for s in (-1, 1):
        limb([(s * 1.62, -0.5, 0.0), (s * 1.5, 0.8, 0.05), (s * 1.42, 1.9, -0.03), (s * 1.22, 2.55, 0.0)], 0.1, 0.065)
        limb([(s * 1.72, -0.4, 0.22), (s * 1.6, 0.9, 0.16), (s * 1.45, 1.75, 0.05)], 0.06, 0.035)
        lashing(solid, v3(s * 1.36, 2.3, 0.0), 0.09, ROPE, 0.16)
    limb([(-1.85, 2.38, 0.0), (-0.8, 2.56, 0.04), (0.2, 2.62, -0.02), (1.1, 2.52, 0.03), (1.9, 2.32, 0.0)], 0.075, 0.055)
    limb([(-1.4, 2.5, 0.06), (0.0, 2.78, 0.02), (1.3, 2.52, 0.06)], 0.035, 0.028)
    for s, c in ((-1, CREAM), (1, hexc('#f2c9bd'))):            # drapes gathered on both posts
        def D(u, v, s=s):
            x = s * (0.15 + 1.16 * v ** 0.8)
            y = 2.62 - 0.12 * math.sin(math.pi * v) * 3.2 - 0.05 * v - (0.42 + 0.15 * math.sin(math.pi * v)) * u
            return v3(x, y, 0.09 + 0.035 * math.sin(u * 22))
        sheet(canvas, D, 14, 14, lambda u, v, c=c: shade(c, 0.93 + 0.1 * math.sin(u * 22) ** 2), wind=lambda u, v: (0.03 + 0.12 * u, 0.2))
        def T(u, v, s=s):
            return v3(s * (1.36 + 0.1 * v) + (u - 0.5) * (0.12 + 0.34 * v), 2.45 - 2.2 * v, 0.13 + 0.05 * math.sin(u * 16) * (0.4 + v) + 0.05 * v)
        sheet(canvas, T, 14, 18, lambda u, v, c=c: shade(c, 0.93 + 0.1 * math.sin(u * 16) ** 2), wind=lambda u, v: (0.03 + 0.4 * v * v, 0.3 + 0.2 * s))
    for k in range(9):                                          # strings of shells and sea glass
        x = -0.88 + k * 0.22
        n = 4 + (k * 5) % 4
        cylinder(solid, v3(x, 2.6, -0.02), v3(x, 2.6 - 0.11 * n, -0.02), 0.0025, 0.0025, 4, CREAM)
        for i in range(n):
            q = v3(x, 2.5 - 0.11 * i, -0.02)
            if (i + k) % 3 == 0: sphere(solid, q, 0.02, [GLASS, SKY, SUN][(i + k) // 3 % 3], 8)
            else: fan(solid, q, 0.036, [SHELL, CREAM, PINK][(i + k) % 3], rot_y(k * 0.7 + i))
    for s in (-1, 1):                                           # flowers and leaves on the corners
        for k in range(9):
            a = k * 0.9
            q = v3(s * (1.2 + 0.16 * math.cos(a)), 2.52 + 0.13 * math.sin(a), 0.12)
            for p in range(5):
                b = p * math.tau / 5 + k
                soft(solid, q + v3(math.cos(b), math.sin(b), 0) * 0.04, (0.034, 0.022, 0.01), [PINK, CREAM, CORAL][k % 3], e=(1, 1), seg=(8, 4), M=rot_z(b))
            sphere(solid, q + v3(0, 0, 0.012), 0.014, SUN, 6)
            soft(solid, q + v3(math.cos(a + 1) * 0.13, math.sin(a + 1) * 0.11, -0.03), (0.1, 0.028, 0.008), LEAF, e=(1.2, 1), seg=(10, 4), M=rot_z(a + 1))
    out(emit, 'driftArch', tri_planks=planks, solid=solid, canvas=canvas)


def build_sport(emit):
    for f in (surfboards, board_rack, surf_shack, volley, umpire_chair, slackline, trampoline, ring_toss, shower, castle, digging, kites, radio, picnic, driftwood):
        f(emit)
