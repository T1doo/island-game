"""New Year's nights at the bay: the raft with the countdown board and the mortars, red lanterns on bamboo poles, and the
table with sparklers.

`feastRaft`: origin on the waterline, deck top at y = 0.62, x from -5.2 to 5.2, z from -3.4 to 3.4; the board looks to +Z.
The lit panel itself is drawn by src/game/play/NewYear.ts: 5.7 x 2.5 m, its middle at (0, 4.05, 0.74).
`feastLantern`: a pole whose lantern hangs towards +Z; the light is at (0, 2.62, 0.62).
`sparklerTable`: top at y = 0.78, the jar with sparklers at (0.28, 0.78, 0). `sparkler`: held at the origin, burning end up +Y at 0.36.
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, out
from scenery_camp import BRASS, BRASS_D
from scenery_finery import STEEL, pipe
from scenery_mountain import GOLD, LACQUER, LACQUER_D
from scenery_props import bind
from scenery_tower import beam
from skit import DARK, IRON, RED, ROPE, WARM, WHITE, WOOD_DARK, WOOD_PALE, lathe, rope, sheet, sphere, torus

FLOOR = 0.62
SILK = hexc('#c4241c')
SILK_D = hexc('#8f1512')
SILK_L = hexc('#e8452c')
TEAL = hexc('#1f6b66')
TILE = hexc('#2c4a4c')
TILE_L = hexc('#3d6463')
BAMBOO = shade(WHITE, 0.95)


def lantern(solid, glow, c, r=0.3, tassel=0.42):
    """A round silk lantern with ribs, gilded caps and a tassel; `c` is its middle."""
    n, h = 24, r * 0.82
    prof = [(r * math.cos(a) * (1 - 0.0) + 0.02, h * math.sin(a)) for a in np.linspace(-1.12, 1.12, 11)]
    grid = []
    for (rr, y) in prof:
        ring = []
        for k in range(n + 1):
            a = k * math.tau / n
            rib = k % 2 == 0
            q = rr * (1.0 if rib else 0.972)
            heat = 0.55 + 0.45 * (1 - abs(y) / h)
            col = mix(SILK_D, SILK_L, heat) if not rib else mix(SILK_D, SILK, heat * 0.7)
            ring.append(glow.add(v3(c[0] + q * math.cos(a), c[1] + y, c[2] + q * math.sin(a)), norm(v3(math.cos(a), y / r, math.sin(a))), col))
        grid.append(ring)
    for a, b in zip(grid, grid[1:]):
        for k in range(n):
            glow.quad(a[k], b[k], b[k + 1], a[k + 1])
    e = prof[-1][0]
    for s in (1, -1):
        y = s * h * math.sin(1.12)
        p = [(e * 1.12, y - 0.02), (e * 1.22, y), (e * 1.12, y + 0.03), (e * 0.7, y + 0.045)]
        lathe(solid, p if s > 0 else [(q, 2 * y - w) for q, w in reversed(p)], 16, GOLD, at=tuple(c), cap=True)
    cylinder(solid, v3(c[0], c[1] + h * 0.9, c[2]), v3(c[0], c[1] + h + 0.16, c[2]), 0.007, 0.007, 5, GOLD)
    b = c[1] - h * 0.95
    sphere(solid, (c[0], b - 0.05, c[2]), 0.03, GOLD, 8)
    for k in range(9):
        a = k * math.tau / 9
        cylinder(solid, v3(c[0] + 0.012 * math.cos(a), b - 0.07, c[2] + 0.012 * math.sin(a)), v3(c[0] + 0.036 * math.cos(a), b - tassel, c[2] + 0.036 * math.sin(a)), 0.009, 0.007, 4, shade(SILK, 0.9 + 0.2 * (k % 2)))


def tiled_roof(solid, X, Z, y0, y1, z0):
    """A roof of glazed tiles along X: eaves at y0, ridge at y1, sagging slopes and corners that sweep up."""
    def at(x, t, s, up=0.0):          # t 0 at the ridge, 1 at the eaves
        lift = 0.34 * (abs(x) / X) ** 5 * (0.35 + 0.65 * t * t)
        return v3(x * (1 + 0.035 * t * (abs(x) / X) ** 6), y1 + (y0 - y1) * (1.28 * t - 0.28 * t * t) + lift + up, z0 + s * (0.05 + (Z - 0.05) * t))
    n = 58
    for s in (-1, 1):
        for up, col in ((0.0, TILE), (-0.05, hexc('#5c1713'))):
            sheet(solid, lambda u, v, up=up, s=s: at((2 * u - 1) * X, v, s, up), n, 7, lambda u, v, col=col: shade(col, 0.82 + 0.25 * v), flip=(s > 0) == (up < 0))
        for k in range(n // 2 + 1):   # rolls of half-round tiles, each ending in a round face
            x = (2 * k / (n // 2) - 1) * X
            pts = [at(x, t, s, 0.012) for t in np.linspace(0.02, 1.0, 8)]
            tube(solid, pts, [0.05] * 8, 8, [shade(TILE_L, 0.9 + 0.16 * ((k * 7 + i) % 3) / 2) for i in range(8)], [(0, 0)] * 8)
            e, d = pts[-1], norm(pts[-1] - pts[-2])
            cylinder(solid, e - d * 0.03, e + d * 0.02, 0.066, 0.066, 12, GOLD)
        tube(solid, [at(x, 1.0, s, -0.035) for x in np.linspace(-X, X, 31)], [0.035] * 31, 6, [GOLD] * 31, [(0, 0)] * 31)
        for e in (-1, 1):             # the sloping ridges at the two ends
            pts = [at(e * X, t, s, 0.05) for t in np.linspace(0, 1, 9)]
            tip = pts[-1] - pts[-2]
            pts += [pts[-1] + tip * 0.8 + UP * 0.1, pts[-1] + tip * 1.2 + UP * 0.26]
            tube(solid, pts, [0.075] * 9 + [0.055, 0.02], 10, [TILE_L] * 9 + [GOLD, GOLD], [(0, 0)] * 11)
    ridge = [at(x, 0, 1, 0.09) * np.array([1, 1, 0]) + v3(0, 0, z0) for x in np.linspace(-X, X, 25)]
    for up, r, col in ((0.0, 0.1, TILE), (0.12, 0.075, TILE_L), (0.215, 0.045, GOLD)):
        tube(solid, [p + UP * up for p in ridge], [r] * 25, 10, [col] * 25, [(0, 0)] * 25)
    for e in (-1, 1):                 # scrolls at the ends of the ridge
        c, pts = ridge[-1 if e > 0 else 0] + UP * 0.12, []
        for i in range(17):
            a = i / 16 * 4.4
            q = 0.3 * (1 - 0.72 * i / 16)
            pts.append(c + v3(e * (0.02 + 0.3 - 0.3 + q * math.sin(a) * 0.9), 0.3 - q * math.cos(a), 0))
        tube(solid, pts, [0.075 - 0.045 * i / 16 for i in range(17)], 9, [GOLD if i > 11 else TILE_L for i in range(17)], [(0, 0)] * 17)
    m = ridge[12] + UP * 0.26         # a gilded gourd in the middle
    lathe(solid, [(0.09, 0), (0.12, 0.03), (0.06, 0.07), (0.13, 0.16), (0.12, 0.22), (0.05, 0.29), (0.085, 0.36), (0.075, 0.41), (0.02, 0.47), (0.004, 0.6)], 14, GOLD, at=tuple(m))


def feast_raft(emit):
    planks, solid, glow = MB(), MB(), MB()
    rng = random.Random(12)
    X, Z = 5.2, 3.4
    # logs in the water, tied to cross timbers
    for i in range(15):
        z = -Z + 0.24 + i * (2 * Z - 0.48) / 14
        l = X + rng.uniform(-0.18, 0.16)
        cylinder(planks, v3(-l, 0.14, z), v3(l + rng.uniform(-0.1, 0.1), 0.14, z), 0.235, 0.215, 12, shade(DARK, rng.uniform(0.85, 1.1)))
    for x in (-4.4, -1.5, 1.5, 4.4):
        cylinder(planks, v3(x, 0.44, -Z + 0.05), v3(x, 0.44, Z - 0.05), 0.11, 0.1, 10, shade(WARM, 0.8))
        for i in range(0, 15, 2):
            z = -Z + 0.24 + i * (2 * Z - 0.48) / 14
            torus(solid, (x, 0.3, z), 0.245, 0.022, ROPE, 12, 5, M=rot_z(math.pi / 2))
    n = 34
    for i in range(n):                                                    # the deck
        x = -X + 0.2 + (i + 0.5) * (2 * X - 0.4) / n
        l = Z - 0.12 + rng.uniform(-0.05, 0.03)
        box(planks, v3(x, FLOOR - 0.03, 0), ((X - 0.2) / n - 0.007, 0.03, l), shade(WARM, rng.uniform(0.86, 1.08)), ch=0.006)
    for z in (-Z + 0.12, Z - 0.12):
        beam(planks, v3(-X + 0.15, FLOOR + 0.03, z), v3(X - 0.15, FLOOR + 0.03, z), 0.06, 0.05, DARK)
    # the gate that carries the board: red posts, a sweeping double beam with gilded ends, braced from behind
    for s in (-1, 1):
        x = s * 3.25
        lathe(solid, [(0.27, FLOOR), (0.28, FLOOR + 0.1), (0.21, FLOOR + 0.24), (0.17, FLOOR + 0.28)], 14, GOLD, at=(x, 0, 0.55))
        lathe(solid, [(0.155, FLOOR + 0.26), (0.15, 3.2), (0.135, 6.2)], 14, LACQUER, at=(x, 0, 0.55), cols=[LACQUER_D, LACQUER, LACQUER])
        for y in (2.35, 5.72):
            lathe(solid, [(0.15, y - 0.1), (0.175, y - 0.07), (0.175, y + 0.07), (0.15, y + 0.1)], 14, GOLD, at=(x, 0, 0.55))
        beam(planks, v3(x, FLOOR + 0.02, -1.9), v3(x, 4.7, 0.44), 0.065, 0.085, DARK)
        beam(planks, v3(x, 2.4, -0.7), v3(x, 2.4, 0.5), 0.045, 0.06, DARK)
        bind(solid, v3(x, 4.62, 0.5), (0, 1, 0), 0.15, 6, 0.014)
    for s in (-1, 1):                                                     # through beam with gilded ends
        cylinder(solid, v3(s * 3.75, 5.62, 0.55), v3(s * 3.87, 5.62, 0.55), 0.125, 0.125, 14, GOLD)
    cylinder(solid, v3(-3.75, 5.62, 0.55), v3(3.75, 5.62, 0.55), 0.105, 0.105, 14, LACQUER)
    for k in range(-4, 5):                                                # bracket sets that spread to carry the eaves
        x = k * 0.8
        box(solid, v3(x, 5.79, 0.55), (0.09, 0.05, 0.11), GOLD, ch=0.012)
        box(solid, v3(x, 5.88, 0.55), (0.055, 0.04, 0.3), TEAL, ch=0.01)
        box(solid, v3(x, 5.88, 0.55), (0.2, 0.04, 0.055), TEAL, ch=0.01)
        for q in (-0.27, 0, 0.27):
            box(solid, v3(x, 5.945, 0.55 + q), (0.06, 0.028, 0.06), GOLD, ch=0.01)
        box(solid, v3(x, 6.0, 0.55), (0.05, 0.035, 0.46), LACQUER, ch=0.01)
    for q in (-0.42, 0.42):
        box(solid, v3(0, 6.05, 0.55 + q), (3.7, 0.045, 0.05), LACQUER)
    tiled_roof(solid, 4.35, 0.98, 6.02, 6.86, 0.55)
    # frame of the board: dark panel, red mouldings, gilded corners and studs
    cy, hx, hy = 4.05, 2.98, 1.38
    box(solid, v3(0, cy, 0.6), (hx - 0.05, hy - 0.05, 0.05), hexc('#120a0c'))
    for s in (-1, 1):
        box(solid, v3(0, cy + s * hy, 0.64), (hx + 0.1, 0.1, 0.12), LACQUER, ch=0.03)
        box(solid, v3(s * hx, cy, 0.64), (0.1, hy + 0.1, 0.12), LACQUER, ch=0.03)
        box(solid, v3(0, cy + s * (hy - 0.115), 0.72), (hx - 0.09, 0.018, 0.03), GOLD)
        box(solid, v3(s * (hx - 0.115), cy, 0.72), (0.018, hy - 0.09, 0.03), GOLD)
        for t in (-1, 1):
            box(solid, v3(s * hx, cy + t * hy, 0.66), (0.17, 0.17, 0.13), GOLD, ch=0.03)
            sphere(solid, (s * hx, cy + t * hy, 0.8), 0.07, LACQUER, 10)
    for k in range(-6, 7):
        for s in (-1, 1):
            sphere(solid, (k * 0.43, cy + s * hy, 0.765), 0.032, GOLD, 8)
    for x in (-1.6, 0, 1.6):                                              # what holds it from behind
        beam(planks, v3(x, FLOOR, 0.3), v3(x, 5.5, 0.44), 0.05, 0.06, DARK)
    # lanterns: a row under the board's gate and two big ones at the ends of the beam
    for x in (-2.35, -1.2, 1.2, 2.35, 0):
        rope(solid, v3(x, 2.62, 0.66), v3(x, 2.44, 0.66), 0, 0.006, 2, 4, GOLD)
        lantern(solid, glow, (x, 2.16, 0.66), 0.21, 0.3)
    for s in (-1, 1):
        rope(solid, v3(s * 4.1, 6.3, 0.55), v3(s * 4.1, 5.5, 0.55), 0, 0.01, 2, 4, GOLD)
        lantern(solid, glow, (s * 4.1, 5.02, 0.55), 0.46, 0.62)
    # mortars behind the board: racks of tubes that fan out, and three big ones in a tub of sand
    for r, z in enumerate((-1.35, -2.35)):
        for s in (-1, 1):
            cx = s * 2.35
            for y in (FLOOR + 0.16, FLOOR + 0.62):
                for q in (-0.13, 0.13):
                    beam(planks, v3(cx - 1.35, y, z + q), v3(cx + 1.35, y, z + q), 0.02, 0.05, WARM)
            for x in (cx - 1.35, cx + 1.35):
                box(planks, v3(x, FLOOR + 0.38, z), (0.035, 0.38, 0.17), DARK)
            for k in range(7):
                t = (k - 3) / 3
                a = -t * 0.24
                p = v3(cx + t * 1.12, FLOOR + 0.02, z)
                d = v3(-math.sin(a), math.cos(a), 0)
                col = (SILK, hexc('#d9a640'), hexc('#2f5f8f'))[(k + r) % 3]
                cylinder(solid, p, p + d * 0.86, 0.082, 0.082, 12, col)
                for w, c2 in ((0.12, GOLD), (0.74, GOLD)):
                    cylinder(solid, p + d * w, p + d * (w + 0.05), 0.086, 0.086, 12, c2, cap=False)
                lathe(solid, [(0.082, 0.86), (0.064, 0.86), (0.06, 0.6)], 12, hexc('#171310'), at=tuple(p), M=rot_z(a))
    lathe(planks, [(0.62, FLOOR), (0.7, FLOOR + 0.5), (0.72, FLOOR + 0.55)], 22, shade(WARM, 0.9), at=(0, 0, -1.9))
    for y, rr in ((FLOOR + 0.1, 0.645), (FLOOR + 0.42, 0.7)):
        torus(solid, (0, y, -1.9), rr, 0.017, IRON, 26, 5)
    lathe(solid, [(0.7, FLOOR + 0.46), (0.3, FLOOR + 0.5), (0.0, FLOOR + 0.51)], 20, hexc('#cbb489'), at=(0, 0, -1.9))
    for k in range(3):
        a = k * math.tau / 3 + 0.4
        p = v3(0.32 * math.cos(a), FLOOR + 0.3, -1.9 + 0.32 * math.sin(a))
        cylinder(solid, p, p + UP * 0.95, 0.15, 0.15, 16, SILK_D)
        cylinder(solid, p + UP * 0.84, p + UP * 0.9, 0.158, 0.158, 16, GOLD, cap=False)
        lathe(solid, [(0.15, 0.95), (0.122, 0.95), (0.115, 0.7)], 16, hexc('#171310'), at=tuple(p))
    # a chest of shells, coiled rope, a fire bucket and the anchor line
    box(planks, v3(-4.35, FLOOR + 0.24, 1.9), (0.42, 0.24, 0.28), DARK, M=rot_y(0.2), ch=0.02)
    for s in (-0.3, 0.3):
        box(solid, v3(-4.35, FLOOR + 0.24, 1.9) + rot_y(0.2) @ v3(s, 0, 0), (0.03, 0.247, 0.288), BRASS_D, M=rot_y(0.2))
    for k in range(5):
        torus(solid, (4.35, FLOOR + 0.03 + 0.045 * k, 2.1), 0.3 - 0.012 * k, 0.026, shade(ROPE, 0.9 + 0.05 * (k % 2)), 22, 6)
    lathe(solid, [(0.13, FLOOR), (0.17, FLOOR + 0.3), (0.18, FLOOR + 0.31)], 14, RED, at=(4.4, 0, 1.2))
    for (x, z) in ((-X + 0.35, Z - 0.35), (X - 0.35, Z - 0.35), (-X + 0.35, -Z + 0.35), (X - 0.35, -Z + 0.35)):     # corner posts with a rope between
        lathe(planks, [(0.085, FLOOR), (0.075, FLOOR + 0.75), (0.09, FLOOR + 0.8), (0.03, FLOOR + 0.9)], 12, DARK, at=(x, 0, z))
    for s in (-1, 1):
        rope(solid, v3(s * (X - 0.35), FLOOR + 0.66, Z - 0.35), v3(s * (X - 0.35), FLOOR + 0.66, -Z + 0.35), 0.22, 0.018, 14, 6)
        rope(solid, v3(s * (X - 0.35), FLOOR + 0.2, Z - 0.3), v3(s * (X + 1.6), -1.4, Z + 2.2), 0.2, 0.022, 10, 6)
    out(emit, 'feastRaft', tri_planks=planks, solid=solid, glow=glow)


def feast_lantern(emit):
    solid, glow, bamboo = MB(), MB(), MB()
    pts = [v3(0, -0.4, 0), v3(0, 1.0, 0), v3(0, 2.2, 0.0), v3(0, 2.9, 0.05), v3(0, 3.22, 0.22), v3(0, 3.3, 0.46), v3(0, 3.26, 0.62)]
    fine = []
    for i in range(len(pts) - 1):
        a, b = pts[max(0, i - 1)], pts[i]
        c, d = pts[i + 1], pts[min(len(pts) - 1, i + 2)]
        for t in np.linspace(0, 1, 6)[:-1]:
            fine.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    fine.append(pts[-1])
    m = len(fine)
    tube(bamboo, fine, [0.047 - 0.026 * i / (m - 1) for i in range(m)], 10, [shade(BAMBOO, 0.88 + 0.12 * (i / m))] * m, [(0, 0)] * m)
    for y in (0.32, 0.78, 1.26, 1.74, 2.22, 2.66):                        # nodes of the bamboo
        torus(bamboo, (0, y, 0.0), 0.045 - 0.004 * y, 0.007, shade(BAMBOO, 0.72), 12, 5)
    for k in range(7):                                                    # stones round its foot
        a = k * math.tau / 7 + 0.2
        sphere(solid, (0.15 * math.cos(a), 0.02, 0.15 * math.sin(a)), 0.075 + 0.02 * (k % 3), shade(hexc('#8d8578'), 0.85 + 0.08 * (k % 4)), 9, squash=(1, 0.7, 1))
    bind(solid, v3(0, 1.98, 0), (0, 1, 0), 0.034, 5, 0.008)
    for s in (-1, 1):                                                     # a red ribbon tied under the bend
        sheet(solid, lambda u, v, s=s: v3(s * (0.03 + 0.06 * v + 0.02 * math.sin(v * 5)) + (u - 0.5) * 0.05, 1.96 - 0.42 * v, 0.045 + 0.02 * math.sin(v * 4 + s)), 1, 8, lambda u, v: SILK)
        sheet(solid, lambda u, v, s=s: v3(s * (0.03 + 0.06 * v + 0.02 * math.sin(v * 5)) + (0.5 - u) * 0.05, 1.96 - 0.42 * v, 0.044 + 0.02 * math.sin(v * 4 + s)), 1, 8, lambda u, v: SILK)
    cylinder(solid, v3(0, 3.26, 0.62), v3(0, 2.94, 0.62), 0.006, 0.006, 5, GOLD)
    lantern(solid, glow, (0, 2.62, 0.62), 0.3, 0.44)
    out(emit, 'feastLantern', solid=solid, glow=glow, tri_bamboo=bamboo)


def sparkler_table(emit):
    solid, planks, glow = MB(), MB(), MB()
    X, Z, H = 0.72, 0.4, 0.78
    for sx in (-1, 1):
        for sz in (-1, 1):
            lathe(planks, [(0.032, 0), (0.036, 0.1), (0.028, 0.16), (0.036, 0.4), (0.03, H - 0.06)], 10, DARK, at=(sx * (X - 0.08), 0, sz * (Z - 0.07)))
    box(planks, v3(0, H - 0.03, 0), (X, 0.02, Z), WARM, ch=0.008)
    # the cloth: over the top and hanging down all round in soft folds, with a gilded hem
    n = 72
    rim = []
    for k in range(n):
        t = k / n * 4
        i, f = int(t) % 4, t - int(t)
        c = [(-1, 1), (1, 1), (1, -1), (-1, -1)]
        a, b = c[i], c[(i + 1) % 4]
        rim.append(((a[0] + (b[0] - a[0]) * f) * (X + 0.012), (a[1] + (b[1] - a[1]) * f) * (Z + 0.012)))
    top = [solid.add(v3(x, H + 0.004, z), UP, SILK) for x, z in rim]
    mid = solid.add(v3(0, H + 0.004, 0), UP, shade(SILK, 1.05))
    for k in range(n):
        solid.tri(mid, top[k], top[(k + 1) % n])
    prev = None
    for row, (drop, col) in enumerate(((0.0, SILK), (0.12, SILK), (0.25, shade(SILK, 0.92)), (0.33, shade(SILK, 0.88)), (0.331, GOLD), (0.37, GOLD))):
        ring = []
        for k, (x, z) in enumerate(rim):
            o = v3(x / (X + 0.012), 0, z / (Z + 0.012))
            o = v3(o[0] if abs(o[0]) > 0.985 else 0, 0, o[2] if abs(o[2]) > 0.985 else 0)
            o = o / max(1e-6, np.linalg.norm(o))
            w = 0.018 * math.sin(k * 1.55) * min(1, drop / 0.15) + 0.03 * min(1, drop / 0.3)
            ring.append(solid.add(v3(x, H + 0.004 - drop, z) + o * w, norm(o + UP * 0.15), shade(col, 1.0 + 0.1 * math.sin(k * 1.55 + 0.6))))
        if prev:
            for k in range(n):
                solid.quad(prev[k], ring[k], ring[(k + 1) % n], prev[(k + 1) % n])
        prev = ring
    # a glazed jar full of sparklers
    J = (0.28, H + 0.004, 0.0)
    BLUE_G, CREAM = hexc('#2b5f7c'), hexc('#efe6d2')
    lathe(solid, [(0.075, 0), (0.1, 0.03), (0.115, 0.1), (0.1, 0.17), (0.085, 0.19), (0.094, 0.205), (0.08, 0.2), (0.075, 0.12)], 20, BLUE_G, at=J, cols=[BLUE_G, BLUE_G, CREAM, BLUE_G, BLUE_G, CREAM, hexc('#1a2a33'), hexc('#1a2a33')])
    rng = random.Random(5)
    for k in range(22):
        a, q = rng.uniform(0, math.tau), rng.uniform(0.01, 0.06)
        p = v3(J[0] + q * math.cos(a), H + 0.05, J[2] + q * math.sin(a))
        d = norm(v3(math.cos(a) * q * 3.4, 1, math.sin(a) * q * 3.4))
        L = rng.uniform(0.33, 0.39)
        cylinder(solid, p, p + d * L * 0.55, 0.0018, 0.0018, 4, shade(STEEL, 1.2))
        cylinder(solid, p + d * L * 0.5, p + d * L, 0.0042, 0.0038, 5, hexc('#8c8983') if k % 5 else hexc('#c9a24a'))
    # a flat box of them, open, and a little oil lamp to light them at
    bx = v3(-0.2, H + 0.02, 0.08)
    M = rot_y(0.25)
    box(planks, bx, (0.25, 0.012, 0.1), WOOD_PALE, M=M)
    for s in (-1, 1):
        box(planks, bx + M @ v3(0, 0.022, s * 0.095), (0.25, 0.022, 0.006), WOOD_PALE, M=M)
        box(planks, bx + M @ v3(s * 0.245, 0.022, 0), (0.006, 0.022, 0.1), WOOD_PALE, M=M)
    for k in range(13):
        z = -0.08 + 0.16 * k / 12
        p, q = bx + M @ v3(-0.21, 0.02 + 0.004 * (k % 2), z), bx + M @ v3(0.2, 0.02 + 0.004 * (k % 2), z)
        cylinder(solid, p, (p + q) / 2, 0.002, 0.002, 4, shade(STEEL, 1.2))
        cylinder(solid, (p + q) / 2, q, 0.0045, 0.004, 5, hexc('#8c8983'))
    L = (0.55, H + 0.004, 0.16)
    lathe(solid, [(0.055, 0), (0.06, 0.012), (0.035, 0.03), (0.05, 0.05), (0.052, 0.07), (0.02, 0.085), (0.016, 0.1)], 16, BRASS, at=L)
    lathe(solid, [(0.024, 0.1), (0.034, 0.118), (0.03, 0.12)], 14, BRASS_D, at=L)
    lathe(glow, [(0.004, 0.1), (0.012, 0.118), (0.008, 0.14), (0.0008, 0.168)], 8, hexc('#ffc46a'), at=L)
    out(emit, 'sparklerTable', tri_planks=planks, solid=solid, glow=glow)
    one = MB()
    cylinder(one, v3(0, -0.05, 0), v3(0, 0.17, 0), 0.0022, 0.0022, 5, shade(STEEL, 1.2))
    cylinder(one, v3(0, 0.15, 0), v3(0, 0.36, 0), 0.005, 0.0045, 6, hexc('#8c8983'))
    emit('sparkler', 'solid', 0, one, **HARD)


def build_new_year(emit):
    feast_raft(emit)
    feast_lantern(emit)
    sparkler_table(emit)
