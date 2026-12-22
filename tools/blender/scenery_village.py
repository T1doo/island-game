"""What stands along the paths and in the market street, in the teak, brass and sea-green tiles of the bay (bay_gate.py):

boardwalk     4 m of the market street along X, 2.4 m wide, top at y = 0.14: boards in a herringbone between two borders
tikiTorch     a carved torch 2.2 m high; the flame stands at y = 1.95
noticeBoard   a board under a little tiled roof. Its dark panel, 1.5 x 1.05 centred at y = 1.4, faces +Z at z = 0.05 (the game writes on it)
signBoard     a folding board. Its panel, 0.56 x 0.8 centred at y = 0.55, leans back 0.2 rad, z = 0.21
swingFrame    a swing's frame with its bar along X at y = 2.9, where the game hangs the seat
swimPlatform  the bathing platform in the bay, origin at sea level: deck 4 x 4 at y = 0.85, a springboard to +Z (to z = 4.2),
              a ladder on the -X side
"""
import math
import random

import numpy as np
from bay_gate import BRASS, CREAM, STONE, TEAK, TEAK_D, TILE, TILE_HI, Z3, bloom_on, bracket, lantern, tile_roof, wave
from forest_plants import BOUGAIN, FRANGIPANI
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, out
from scenery_harbor import prism
from scenery_pier import coil, float_ball, life_ring, pile
from scenery_tent import face
from scenery_tower import beam
from shore_kit import soft
from skit import DARK, FLAME, IRON, PAINT_WHITE, RED, ROPE, lathe, rope, sphere, torus

SLATE = (0.3, 0.2, 0.15)
CORAL, SAND = hexc('#e0795f'), hexc('#efdfbe')


def clip(poly, x0, x1):
    """The part of a convex outline ((x, y), ...) between x0 and x1."""
    for s, lim in ((1, x0), (-1, -x1)):
        got = []
        for i, p in enumerate(poly):
            q = poly[(i + 1) % len(poly)]
            a, b = s * p[0] - lim, s * q[0] - lim
            if a >= 0:
                got.append(p)
            if (a < 0) != (b < 0):
                t = a / (a - b)
                got.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
        poly = got
        if len(poly) < 3:
            return None
    area = sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly))) / 2
    keep = [p for i, p in enumerate(poly) if math.dist(p, poly[i - 1]) > 0.012]
    return keep if abs(area) > 0.004 and len(keep) > 2 else None


def boardwalk(emit):
    rng = random.Random(4)
    wood, solid = MB(), MB()
    tone = lambda lo=0.84, hi=1.06: shade(mix((1.0, 0.86, 0.68), (0.8, 0.8, 0.8), rng.random() * 0.45), rng.uniform(lo, hi))
    flat = rot_x(-math.pi / 2)                       # an outline (x, y) comes to lie at (x, -z)
    n, w, gap = 24, 4 / 24, 0.004
    for s in (1, -1):
        for i in range(-7, n + 1):                   # herringbone: every board runs outwards at 45 degrees from the middle
            x = -2 + i * w
            p = [(x + gap, 0.0), (x + w - gap, 0.0), (x + w - gap + 0.95, 0.95), (x + gap + 0.95, 0.95)]
            p = clip(p, -1.935, 1.935)
            if p:
                p = [(a, b + 0.003) for a, b in p]
                # the outline is turned so that its first edge runs along the board: the grain follows it
                c, d = math.cos(math.pi / 4), math.sin(math.pi / 4)
                turned = [(c * a + d * b, -d * a + c * b) for a, b in p]
                M = flat @ rot_z(math.pi / 4)
                if s < 0:
                    turned = [(a, -b) for a, b in turned][::-1]
                    M = flat @ rot_z(-math.pi / 4)
                prism(wood, turned, 0.018, tone(), 0.004, M=M, at=(0, 0.122 + rng.uniform(-0.002, 0), 0))
        for a, b in ((-2, -0.68), (-0.68, 0.66), (0.66, 2)):          # the border: a broad board, a fine one of darker wood beside it
            box(wood, v3((a + b) / 2, 0.121, s * 1.085), ((b - a) / 2 - 0.002, 0.023, 0.1), tone(0.95, 1.08))
        box(wood, v3(0, 0.122, s * 0.968), (2, 0.021, 0.013), shade(TEAK_D, 0.8), ch=0)
        box(wood, v3(0, 0.03, s * 1.17), (2, 0.075, 0.022), shade(TEAK_D, 1.05))
        for x in (-1.9, -0.78, -0.58, 0.56, 0.76, 1.9):
            for z in (1.04, 1.13):
                lathe(solid, [(0.011, 0.143), (0.008, 0.1475), (0.001, 0.149)], 7, BRASS, at=(x, 0, s * z))
    for x in (-1.965, 1.965):                        # where two lengths meet, a board lies across
        box(wood, v3(x, 0.123, 0), (0.033, 0.021, 0.982), shade(TEAK_D, 0.9))
    for z in (-0.7, 0, 0.7):
        box(wood, v3(0, 0.03, z), (2.0, 0.07, 0.05), DARK, ch=0)
    out(emit, 'boardwalk', tri_planks=wood, solid=solid)


def tiki_torch(emit):
    rk, wood, solid, glow = MB(), MB(), MB(), MB()
    lathe(rk, [(0.17, -0.2), (0.17, 0.05), (0.15, 0.09), (0.1, 0.12), (0.085, 0.13)], 12, STONE)
    # a turned and carved post: rings, a twist in the middle
    lathe(wood, [(0.062, 0.12), (0.066, 0.2), (0.05, 0.25), (0.046, 0.46), (0.06, 0.5), (0.06, 0.55), (0.044, 0.59)], 12, TEAK)
    for k in range(4):
        a0 = k * math.tau / 4
        tube(wood, [v3(math.cos(a0 + t * 5.2) * 0.022, 0.58 + 0.62 * t, math.sin(a0 + t * 5.2) * 0.022) for t in np.linspace(0, 1, 13)], [0.023] * 13, 6, [shade(TEAK, 0.92 + 0.08 * (k % 2))] * 13, [Z3] * 13, cap=False)
    lathe(wood, [(0.044, 1.18), (0.06, 1.22), (0.06, 1.27), (0.044, 1.31), (0.042, 1.5), (0.055, 1.53)], 12, TEAK)
    for y in (0.525, 1.245):
        lathe(solid, [(0.061, y - 0.014), (0.067, y - 0.01), (0.067, y + 0.01), (0.061, y + 0.014)], 14, BRASS)
    # leaves of sea-green copper hold the fire bowl
    for k in range(7):
        a = k * math.tau / 7
        d, q = v3(math.cos(a), 0, math.sin(a)), v3(-math.sin(a), 0, math.cos(a))
        col = mix(TILE, TILE_HI, 0.35 + 0.4 * (k % 2))
        pts = [v3(0, 1.49, 0) + d * r + UP * h for r, h in ((0.045, 0.0), (0.09, 0.08), (0.115, 0.19), (0.135, 0.28), (0.175, 0.33))]
        ww = (0.022, 0.044, 0.05, 0.034, 0.004)
        for f in (1, -1):
            rows = [[solid.add(p + q * x * b + d * 0.004 * f + d * (0.012 if x == 0 else 0), norm(d * f + UP * 0.2), shade(col, 1.12 if x == 0 else 0.95), (-1, 0)) for x in (-1, 0, 1)] for p, b in zip(pts, ww)]
            for u, v in zip(rows, rows[1:]):
                for i in range(2):
                    ids = (u[i], u[i + 1], v[i + 1], v[i])
                    solid.quad(*(ids if f < 0 else ids[::-1]))
    lathe(solid, [(0.03, 1.52), (0.085, 1.58), (0.112, 1.68), (0.118, 1.76), (0.124, 1.775), (0.112, 1.782), (0.1, 1.75), (0.001, 1.72)], 16, BRASS, cols=[shade(BRASS, 0.7), shade(BRASS, 0.85), BRASS, BRASS, shade(BRASS, 1.2), shade(BRASS, 1.1), shade(BRASS, 0.4), hexc('#2a1c14')])
    for k in range(5):
        a = k * 1.2566
        cylinder(solid, v3(math.cos(a) * 0.06, 1.73, math.sin(a) * 0.06), v3(-math.cos(a) * 0.02, 1.81, -math.sin(a) * 0.02), 0.013, 0.01, 6, hexc('#33231a'))
    hot = [hexc('#ff6a14'), hexc('#ff8a22'), hexc('#ffb040'), hexc('#ffd66b'), hexc('#fff0a8')]
    for x, z, s, sway in ((0, 0, 1.0, 0.02), (0.045, 0.02, 0.66, 0.05), (-0.035, 0.035, 0.6, -0.04), (-0.01, -0.045, 0.56, 0.03)):
        pts = [v3(x + sway * t * t * s, 1.755 + 0.36 * s * t, z + 0.012 * math.sin(t * 5)) for t in np.linspace(0, 1, 7)]
        tube(glow, pts, [r * s for r in (0.03, 0.055, 0.06, 0.048, 0.032, 0.016, 0.003)], 8, [hot[min(4, i * 4 // 6)] for i in range(7)], [Z3] * 7)
    emit('tikiTorch', 'rock-lime', 0, rk, **HARD); emit('tikiTorch', 'glow', 0, glow)
    out(emit, 'tikiTorch', tri_planks=wood, solid=solid)


def notice_board(emit):
    rng = random.Random(12)
    rk, wood, solid, glow, bloom = MB(), MB(), MB(), MB(), MB()
    for s in (-1, 1):
        x = s * 0.95
        box(rk, v3(x, -0.05, 0), (0.16, 0.26, 0.18), shade(STONE, 0.94), ch=0.028)
        lathe(rk, [(0.125, 0.2), (0.13, 0.235), (0.1, 0.26)], 14, STONE, at=(x, 0, 0))
        lathe(wood, [(0.072, 0.25), (0.075, 0.3), (0.063, 0.34), (0.06, 2.3)], 12, TEAK, at=(x, 0, 0))
        for y in (0.34, 2.06):
            lathe(solid, [(0.063, y - 0.016), (0.071, y - 0.012), (0.071, y + 0.012), (0.063, y + 0.016)], 14, BRASS, at=(x, 0, 0))
        beam(wood, v3(x, 1.0, -0.06), v3(x, 0.2, -0.36), 0.028, 0.028, TEAK_D)
        bracket(wood, solid, x, 2.22, 0, 0.42)
    # the panel: dark wood in a moulded frame with brass corners
    for i in range(6):
        box(wood, v3(0, 0.86 + 1.08 * (i + 0.5) / 6, 0.012), (0.84, 0.0885, 0.026), shade(SLATE, rng.uniform(0.94, 1.06)), ch=0.003)
    for y in (0.83, 1.97):
        box(wood, v3(0, y, 0.02), (0.9, 0.042, 0.052), TEAK, ch=0.012)
    for s in (-1, 1):
        box(wood, v3(s * 0.815, 1.4, 0.02), (0.04, 0.54, 0.05), TEAK, ch=0.012)
        cylinder(solid, v3(s * 0.772, 0.878, 0.045), v3(s * 0.772, 1.922, 0.045), 0.006, 0.006, 6, BRASS)
        for y in (0.835, 1.965):
            box(solid, v3(s * 0.81, y, 0.073), (0.055, 0.05, 0.005), BRASS, ch=0.002)
            sphere(solid, v3(s * 0.81, y, 0.078), 0.011, shade(BRASS, 1.2), 6)
    for y in (0.877, 1.923):
        cylinder(solid, v3(-0.772, y, 0.045), v3(0.772, y, 0.045), 0.006, 0.006, 6, BRASS)
    # carved rail below, a trough of flowers on it
    box(wood, v3(0, 0.56, 0.02), (0.89, 0.03, 0.03), TEAK_D)
    box(wood, v3(0, 0.63, 0.13), (0.6, 0.085, 0.012), TEAK); box(wood, v3(0, 0.63, 0.0), (0.6, 0.085, 0.012), TEAK_D)
    for s in (-1, 1):
        box(wood, v3(s * 0.6, 0.63, 0.065), (0.012, 0.085, 0.075), TEAK)
    box(wood, v3(0, 0.56, 0.065), (0.6, 0.012, 0.07), TEAK_D); box(solid, v3(0, 0.69, 0.065), (0.585, 0.008, 0.052), hexc('#3b2a1e'), ch=0)
    spots = [(v3(rng.uniform(-0.54, 0.54), 0.74, 0.09), 0.1, BOUGAIN if k % 3 else FRANGIPANI) for k in range(16)]
    # the roof
    box(wood, v3(0, 2.3, 0), (1.12, 0.032, 0.045), TEAK, ch=0.008)
    tile_roof(solid, wood, 0, 2.43, 1.3, 0.5, 0.34, 0.14, step=0.175, rafters=False, r=0.048, waves=0.42, laps=3)
    for x in (-0.9, -0.3, 0.3, 0.9):                       # four rafters are enough at this size
        for s in (-1, 1):
            beam(wood, v3(x, 2.6, 0), v3(x, 2.4, s * 0.44), 0.022, 0.022, TEAK, 0)
    lantern(solid, glow, v3(1.14, 2.36, 0.2), 0.085, 0.28)
    beam(wood, v3(0.95, 2.3, 0.0), v3(1.16, 2.37, 0.22), 0.014, 0.014, TEAK_D, 0)
    bloom_on(bloom, rng, spots, [(v3(rng.uniform(-0.5, 0.5), 0.7, 0.15), 0.24) for _ in range(3)])
    emit('noticeBoard', 'rock-lime', 0, rk, **HARD); emit('noticeBoard', 'glow', 0, glow); emit('noticeBoard', 'leaf-bloom', 0, bloom)
    out(emit, 'noticeBoard', tri_planks=wood, solid=solid)


def sign_board(emit):
    wood, solid = MB(), MB()
    for sgn in (1, -1):
        M = rot_x(-sgn * 0.2)
        c = v3(0, 0.52, sgn * 0.1)
        P = lambda x, y, z=0.0: c + M @ v3(x, y, z * sgn)
        box(wood, P(0, 0.03), (0.285, 0.405, 0.012), SLATE, M=M, ch=0.003)
        for s in (-1, 1):
            box(wood, P(s * 0.31, -0.01), (0.026, 0.545, 0.024), TEAK, M=M, ch=0.007)
            for y in (-0.4, 0.46):
                box(solid, P(s * 0.305, y, 0.027), (0.036, 0.034, 0.004), BRASS, M=M, ch=0)
        for y, h in ((-0.41, 0.03), (0.465, 0.03)):
            box(wood, P(0, y), (0.3, h, 0.023), TEAK, M=M, ch=0.007)
        arch = [(-0.3, 0.0), (0.3, 0.0), (0.26, 0.05), (0.15, 0.085), (0.0, 0.1), (-0.15, 0.085), (-0.26, 0.05)]
        prism(wood, arch, 0.016, TEAK, 0.004, M=M, at=P(0, 0.49))
        wave(solid, P(-0.03, 0.51, 0.022), 1, 0.12)
    for s in (-1, 1):
        rope(solid, v3(s * 0.3, 0.3, 0.13), v3(s * 0.3, 0.3, -0.13), 0.03, 0.007, 6, 5)
        cylinder(solid, v3(s * 0.2, 1.02, -0.03), v3(s * 0.2, 1.02, 0.03), 0.013, 0.013, 9, BRASS)
    out(emit, 'signBoard', tri_planks=wood, solid=solid)


def swing(emit):
    rng = random.Random(5)
    rk, wood, solid, glow, bloom = MB(), MB(), MB(), MB(), MB()
    for sx in (-1, 1):
        for sz in (-1, 1):
            foot, top = v3(sx * 1.25, 0.08, sz * 1.12), v3(sx * 1.12, 2.92, sz * 0.09)
            pts = [foot + (top - foot) * t + v3(0, 0, -sz * 0.16 * math.sin(math.pi * t)) for t in np.linspace(0, 1, 8)]
            tube(wood, pts, list(np.linspace(0.082, 0.06, 8)), 10, [TEAK] * 8, [Z3] * 8)
            lathe(rk, [(0.18, -0.3), (0.18, 0.1), (0.15, 0.15), (0.105, 0.18)], 12, STONE, at=(foot[0], 0, foot[2]))
            lathe(solid, [(0.086, 0.18), (0.096, 0.19), (0.096, 0.225), (0.084, 0.235)], 12, BRASS, at=(foot[0], 0, foot[2] - sz * 0.02))
        tube(wood, [v3(sx * 1.21, 0.95 + 0.12 * (1 - t * t), 0.76 * t) for t in np.linspace(-1, 1, 9)], [0.036] * 9, 8, [TEAK_D] * 9, [Z3] * 9)
        # a sun of rays above the tie: carved, the same on both sides
        for k in range(5):
            a = math.pi * (k + 1) / 6
            cylinder(wood, v3(sx * 1.2, 1.12, 0) + v3(0, math.sin(a), math.cos(a)) * 0.13, v3(sx * 1.19, 1.12, 0) + v3(0, math.sin(a), math.cos(a) * 0.8) * 0.42, 0.017, 0.011, 7, TEAK_D)
        torus(solid, (sx * 1.2, 1.12, 0), 0.12, 0.014, BRASS, 18, 6, M=rot_z(math.pi / 2))
        beam(wood, v3(sx * 1.1, 2.36, 0), v3(sx * 0.72, 2.86, 0), 0.03, 0.036, TEAK)
        for z in (-0.1, 0.1):
            torus(solid, (sx * 1.12, 2.9, z * 0.2), 0.105 + 0.002 * (z > 0), 0.012, ROPE, 14, 5, M=rot_z(math.pi / 2 + z * 3))
        torus(solid, (sx * 0.3, 2.9, 0), 0.094, 0.013, shade(BRASS, 0.7), 14, 5, M=rot_z(math.pi / 2))
        sphere(solid, v3(sx * 1.52, 2.9, 0), 0.08, BRASS, 10, squash=(0.45, 1, 1))
        lantern(solid, glow, v3(sx * 1.38, 2.88, 0), 0.1, 0.3)
    cylinder(wood, v3(-1.5, 2.9, 0), v3(1.5, 2.9, 0), 0.076, 0.076, 14, TEAK)
    for x in (-1.1, 0, 1.1):
        beam(wood, v3(x, 2.95, 0), v3(x, 3.2, 0), 0.04, 0.05, TEAK_D)
        for s in (-1, 1):
            beam(wood, v3(x, 3.36, 0), v3(x, 3.16, s * 0.52), 0.024, 0.026, TEAK, 0)
    tile_roof(solid, wood, 0, 3.18, 1.62, 0.6, 0.4, 0.2, step=0.18, rafters=False, r=0.05, waves=0.5, laps=3)
    spots = []
    for sx in (-1, 1):                                     # flowers climb one leg on each side
        for k in range(22):
            t = rng.random() ** 1.3
            spots.append((v3(sx * (1.27 - 0.12 * t), 0.15 + 2.6 * t, sx * (1.1 - 1.02 * t)) + v3(rng.gauss(0, 0.05), 0, rng.gauss(0, 0.05)), 0.13, FRANGIPANI if sx > 0 else BOUGAIN))
    bloom_on(bloom, rng, spots)
    emit('swingFrame', 'rock-lime', 0, rk, **HARD); emit('swingFrame', 'glow', 0, glow); emit('swingFrame', 'leaf-bloom', 0, bloom)
    out(emit, 'swingFrame', tri_planks=wood, solid=solid)


def swim_platform(emit):
    rng = random.Random(9)
    wood, solid, glow, cloth = MB(), MB(), MB(), MB()
    D = 0.85
    pale = lambda lo=0.92, hi=1.08: shade(mix((0.95, 0.93, 0.88), (0.82, 0.88, 0.92), rng.random()), rng.uniform(lo, hi))
    # ---- deck: boards inside a mitred border, a compass rose let into the middle
    n = 22
    for i in range(n):
        z = -1.7 + 3.4 * (i + 0.5) / n
        cut = rng.uniform(-0.9, 0.9)
        for a, b in ((-1.7, cut), (cut, 1.7)):
            box(wood, v3((a + b) / 2, D - 0.022, z), ((b - a) / 2 - 0.002, 0.022, 1.7 / n - 0.004), pale())
    for k in range(4):
        M = rot_y(k * math.pi / 2)
        prism(wood, [(-1.71, 1.71), (1.71, 1.71), (2.02, 2.02), (-2.02, 2.02)], 0.026, (0.9, 0.72, 0.56), 0.006, M=M @ rot_x(-math.pi / 2), at=(0, D - 0.022, 0))
        box(wood, M @ v3(0, D - 0.17, 2.0), (2.0, 0.115, 0.03), shade(TEAK_D, 1.1), M=M)
        box(solid, M @ v3(0, D - 0.13, 2.036), (1.98, 0.03, 0.006), PAINT_WHITE, M=M, ch=0)
        for s in (-1, 1):                                  # rope fenders along the edge, where boats come alongside
            for x in (0.75,):
                p = M @ v3(s * x, D - 0.32, 2.07)
                if k in (0, 3):
                    continue
                lathe(solid, [(0.001, -0.2), (0.05, -0.17), (0.07, -0.05), (0.07, 0.08), (0.045, 0.18), (0.001, 0.2)], 10, ROPE, at=tuple(p), cols=[shade(ROPE, 0.8 + 0.1 * (j % 2)) for j in range(6)])
                cylinder(solid, p + UP * 0.18, p + UP * 0.36, 0.008, 0.008, 5, ROPE)
    for k in range(8):
        a = k * math.pi / 4
        l = 0.62 if k % 2 == 0 else 0.4
        for s in (-1, 1):
            tip, side, mid = v3(math.sin(a) * l, 0, math.cos(a) * l), v3(math.sin(a + s * 0.39) * 0.17, 0, math.cos(a + s * 0.39) * 0.17), v3(0, 0, 0)
            col = (hexc('#1f6d74') if s > 0 else hexc('#7fc4bd')) if k % 2 == 0 else (hexc('#c8553d') if s > 0 else SAND)
            ids = [solid.add(v3(0, D + 0.004 - 0.001 * (k % 2), 0) + p, UP, col, (-1, 0)) for p in (mid, side, tip)]
            solid.tri(*(ids if s < 0 else ids[::-1]))
    torus(solid, (0, D + 0.001, 0), 0.7, 0.012, BRASS, 40, 4)
    # ---- piles with rope and shells at the water, braces between them
    for sx in (-1, 1):
        for sz in (-1, 1):
            tall = 1.75 if sz < 0 else 0.95
            pile(wood, sx * 1.82, sz * 1.82, D + tall, rng, 0.13)
            for y in (D + tall - 0.24, D + 0.02):
                for r in range(4):
                    torus(solid, (sx * 1.82, y + 0.034 * r, sz * 1.82), 0.134, 0.018, shade(ROPE, 0.88 + 0.06 * (r % 3)), 14, 5)
            lathe(solid, [(0.14, D + tall - 0.03), (0.15, D + tall), (0.1, D + tall + 0.05), (0.001, D + tall + 0.07)], 12, hexc('#6fa39a'), at=(sx * 1.82, 0, sz * 1.82))
        beam(wood, v3(sx * 1.82, -1.6, -1.75), v3(sx * 1.82, D - 0.3, 1.75), 0.04, 0.06, TEAK_D)
    beam(wood, v3(-1.75, -1.6, -1.82), v3(1.75, D - 0.3, -1.82), 0.04, 0.06, TEAK_D)
    for z in (-1.2, 0, 1.2):
        box(wood, v3(0, D - 0.14, z), (1.95, 0.09, 0.05), DARK, ch=0)
    # ---- a sail for shade over the back half, held by the two tall piles and two slim masts
    q = [v3(-1.82, D + 1.68, -1.82), v3(1.82, D + 1.68, -1.82), v3(1.7, D + 2.25, 0.8), v3(-1.7, D + 2.05, 0.8)]
    for s, top in ((-1, q[3]), (1, q[2])):
        cylinder(wood, v3(s * 1.86, D - 0.1, 0.85), top + v3(s * 0.12, 0.12, 0.03), 0.045, 0.034, 10, (0.95, 0.8, 0.62))
        sphere(solid, top + v3(s * 0.12, 0.16, 0.03), 0.045, BRASS, 9)
        lathe(solid, [(0.075, 0), (0.08, 0.03), (0.055, 0.06)], 12, BRASS, at=(s * 1.86, D, 0.85))

    def sail(u, v):
        p = q[0] * (1 - u) * (1 - v) + q[1] * u * (1 - v) + q[2] * u * v + q[3] * (1 - u) * v
        edge = 1 - (4 * u * (1 - u)) * (4 * v * (1 - v))
        pull = v3((0.5 - u) * 0.5 * 4 * v * (1 - v), 0, (0.5 - v) * 0.36 * 4 * u * (1 - u))
        return p + pull - UP * 0.24 * (1 - edge)
    m = 7
    for i in range(m):                                     # sewn from strips, white and sea green by turns
        c = SAND if i % 2 == 0 else hexc('#5fb0a8')
        for f in (False, True):
            face(cloth, lambda a, b, i=i: sail((i + a) / m, b) + UP * (0.004 if f else 0), 2, 10, c, flip=f)
    for a, b in ((0, 1), (1, 2), (2, 3), (3, 0)):
        cs = ((0, 0), (1, 0), (1, 1), (0, 1))
        pts = [sail(cs[a][0] + (cs[b][0] - cs[a][0]) * t, cs[a][1] + (cs[b][1] - cs[a][1]) * t) for t in np.linspace(0, 1, 13)]
        tube(solid, pts, [0.011] * 13, 5, [PAINT_WHITE] * 13, [Z3] * 13)
    # ---- rail at the back: rope through the piles, a life ring, a brass bell-shaped lamp under the sail
    for h in (0.5, 0.95):
        for a, b in ((v3(-1.82, D + h, -1.82), v3(1.82, D + h, -1.82)), (v3(1.82, D + h, -1.82), v3(1.86, D + h, 0.85))):
            rope(solid, a, b, 0.07, 0.016, 10, 6)
    life_ring(solid, v3(0, D + 0.72, -1.88), 0.25, np.eye(3))
    lp = sail(0.5, 0.42) - UP * 0.05
    lantern(solid, glow, lp, 0.13, 0.28)
    # ---- the springboard: a tapered board on a chromed frame, a grip strip, two rails to hold
    pts = np.linspace(1.15, 4.2, 12)
    for a, b in zip(pts, pts[1:]):
        bend = lambda z: D + 0.1 + 0.035 * ((z - 1.15) / 3.05) ** 2
        beam(solid, v3(0, bend(a), a), v3(0, bend(b), b), 0.25, 0.024, PAINT_WHITE, 0)
        beam(solid, v3(0, bend(a) + 0.026, a), v3(0, bend(b) + 0.026, b), 0.2, 0.003, hexc('#5fb0a8'), 0)
    steel = hexc('#c5ccce')
    box(solid, v3(0, D + 0.04, 1.3), (0.28, 0.04, 0.09), steel); cylinder(solid, v3(-0.3, D + 0.05, 1.95), v3(0.3, D + 0.05, 1.95), 0.04, 0.04, 10, steel)
    for s in (-1, 1):
        tube(solid, [v3(s * 0.34, D, 1.2), v3(s * 0.34, D + 0.72, 1.2), v3(s * 0.34, D + 0.84, 1.32), v3(s * 0.34, D + 0.84, 1.95), v3(s * 0.34, D + 0.72, 2.05), v3(s * 0.34, D, 2.0)], [0.021] * 6, 8, [steel] * 6, [Z3] * 6)
    # ---- the ladder: steel hoops one can hold, broad steps
    for s in (-1, 1):
        tube(solid, [v3(-1.6, D, s * 0.32), v3(-1.6, D + 0.6, s * 0.32), v3(-1.72, D + 0.74, s * 0.32), v3(-1.98, D + 0.74, s * 0.32), v3(-2.12, D + 0.6, s * 0.32), v3(-2.14, D - 0.3, s * 0.32), v3(-2.3, -1.3, s * 0.32)], [0.022] * 7, 8, [steel] * 7, [Z3] * 7)
    for i in range(6):
        y = D - 0.14 - i * 0.34
        box(wood, v3(-2.15 - 0.16 * max(0, (0.55 - y) / 1.85), y, 0), (0.075, 0.018, 0.31), (0.95, 0.8, 0.62))
    # ---- what bathers leave: a crate as a low table with a drink and a folded towel, floats on the mooring pile
    c = v3(1.35, D, -1.35)
    for y in (0.05, 0.16, 0.27):
        for s in (-1, 1):
            box(wood, c + v3(0, y, s * 0.2), (0.26, 0.045, 0.012), pale(0.85, 1.0)); box(wood, c + v3(s * 0.25, y, 0), (0.012, 0.045, 0.2), pale(0.85, 1.0))
    for i in range(5):
        box(wood, c + v3(-0.22 + 0.11 * i, 0.33, 0), (0.05, 0.012, 0.22), pale())
    for i, col in enumerate((CORAL, SAND, hexc('#5fb0a8'))):
        soft(solid, c + v3(0.08, 0.375 + 0.05 * i, 0.02), (0.14, 0.028, 0.11), col, e=(0.25, 0.4), seg=(14, 5))
    lathe(solid, [(0.03, 0.342), (0.036, 0.46), (0.034, 0.46), (0.028, 0.36)], 10, hexc('#ff9d4d'), at=(c[0] - 0.16, D, c[2] - 0.06))
    cylinder(solid, c + v3(-0.16, 0.36, -0.06), c + v3(-0.12, 0.56, -0.05), 0.004, 0.004, 5, RED)
    coil(solid, v3(-1.4, D, -1.4), 0.2)
    for i, col in enumerate((RED, hexc('#f2b23c'))):
        float_ball(solid, v3(-1.97 - 0.02 * i, D + 0.3 - 0.3 * i, -1.9), 0.1, col)
    # a pennant on the taller mast
    base = q[2] + v3(0.12, 0.16, 0.03)
    for f in (False, True):
        face(cloth, lambda u, v: base + v3(0.62 * u, -0.02 - 0.2 * v * (1 - u) - 0.1 * u, 0.05 * math.sin(u * 7) * u), 8, 2, CORAL, flip=f)
    emit('swimPlatform', 'glow', 0, glow)
    out(emit, 'swimPlatform', tri_planks=wood, solid=solid, cloth=cloth)


def build_village(emit):
    boardwalk(emit)
    tiki_torch(emit)
    notice_board(emit)
    sign_board(emit)
    swing(emit)
    swim_platform(emit)
