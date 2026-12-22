"""The working yard of the fishing hamlet beside the old pier, and the miller's cart.

netLoft    +Z looks to the sea. Deck x -4.3 .. 4.3, z -2.6 .. 2.6, top at y = 0; steps along the front and at the -X end (y = -0.2).
           An open shed over the back left: posts, a roof that rises to the front, a workbench, crab pots, floats, oars.
           The net mender's bench: seats at x = -3.1 and -2.2, z = 1.35, 0.45 high, facing +Z. A cable drum for a table at
           (2.75, 1.05) with two stools at x = 1.95 and 3.55. Lamp at (-1.4, 2.28, 0.05)
fishRack   a drying frame along X, 2.9 m wide, worked from +Z: fish on the upper rail; six free hooks on the lower one at
           x = -0.95 + 0.38 k, y = 1.4, z = 0.21; a tray of fresh fish below at y = 0.69, z = 0.18
dryFish    one split fish on its cord, hanging from the origin
rawFish    one fresh fish, hung by its tail from the origin
millCart   a hand cart with sacks of flour, its shafts to +Z
"""
import math
import random

import numpy as np
from bay_gate import BRASS, Z3
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_axis, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import out
from scenery_finery import hung_lamp
from scenery_pier import CREAM, GREY, coil, crab_pot, float_ball, life_ring, shingles
from scenery_tower import beam
from shore_kit import soft
from skit import DARK, IRON, PAINT_WHITE, RED, ROPE, WARM, lathe, rope, sheet, sphere, torus

SILVER, GOLDEN, RUST = hexc('#c4c9c6'), hexc('#d9a765'), hexc('#b9764a')
GLASS = [hexc('#6fb3a4'), hexc('#8cc4c9'), hexc('#4f8f8a'), hexc('#c9b063')]
SACK, TIE = hexc('#e2d3b0'), hexc('#a5452f')


def split_fish(mb, p, L, M, warm=0.0):
    """A fish opened flat and dried: two fillets either side of the spine, the tail still on. Hangs from p by the tail."""
    prof = [(0.0, 0.2), (0.04, 0.17), (0.11, 0.045), (0.2, 0.07), (0.36, 0.2), (0.55, 0.27), (0.75, 0.25), (0.9, 0.16), (1.0, 0.05)]
    skin, meat = mix(GOLDEN, RUST, warm), mix(hexc('#e7bf86'), RUST, warm * 0.8)
    for f in (1, -1):
        rows = []
        for t, w in prof:
            row = []
            for u in (-1, -0.5, 0, 0.5, 1):
                z = 0.03 * L * (1 - abs(u)) * f + 0.09 * L * u * u * math.sin(math.pi * min(1, t * 1.1))
                c = meat if f > 0 else skin
                c = shade(c, 0.72 if u == 0 and t > 0.2 else (1.06 if abs(u) == 0.5 else 0.88)) if t > 0.16 else shade(skin, 0.75)
                row.append(mb.add(p + M @ v3(u * w * L, -t * L, z), M @ norm(v3(-u * 0.5, 0, f)), c, (-1, 0)))
            rows.append(row)
        for a, b in zip(rows, rows[1:]):
            for i in range(4):
                q = (a[i], b[i], b[i + 1], a[i + 1])
                mb.quad(*(q if f > 0 else q[::-1]))


def fresh_fish(mb, p, L, M, back=hexc('#4f7f93')):
    """A whole fish along +X of M, nose first, lying on its side in the plane of M's X and Y."""
    prof = [(0.0, 0.02), (0.06, 0.075), (0.16, 0.125), (0.32, 0.155), (0.5, 0.14), (0.68, 0.09), (0.82, 0.04), (0.88, 0.032)]
    n, rows = 9, []
    for t, r in prof:
        row = []
        for j in range(n):
            a = math.tau * j / n
            y, z = math.sin(a), math.cos(a)
            c = mix(SILVER, back, min(1, max(0, y * 1.2 + 0.45))) if y > -0.35 else shade(SILVER, 1.15)
            row.append(mb.add(p + M @ v3((0.5 - t) * L, y * r * L, z * r * L * 0.5), M @ norm(v3(0, y * 0.6, z)), c, (-1, 0)))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for j in range(n):
            k = (j + 1) % n
            mb.quad(a[j], a[k], b[k], b[j])
    fin = shade(back, 0.8)
    for tri in (((-0.36, 0.0), (-0.52, 0.13), (-0.46, 0.0)), ((-0.36, 0.0), (-0.46, 0.0), (-0.52, -0.13)), ((0.14, 0.14), (-0.06, 0.23), (-0.14, 0.11)), ((0.05, -0.13), (-0.08, -0.2), (-0.1, -0.1))):
        for f in (1, -1):
            ids = [mb.add(p + M @ v3(x * L, y * L, 0.004 * f), M @ v3(0, 0, f), fin, (-1, 0)) for x, y in tri]
            mb.tri(*(ids if f > 0 else ids[::-1]))
    for f in (1, -1):
        sphere(mb, p + M @ v3(0.4 * L, 0.03 * L, f * 0.045 * L), 0.016 * L + 0.002, hexc('#1d2226'), 6)


def fish_rack(emit):
    rng = random.Random(31)
    wood, solid = MB(), MB()
    for s in (-1, 1):
        for z in (-1, 1):
            tube(wood, [v3(s * 1.36, -0.45, z * 0.52), v3(s * 1.33, 0.8, z * 0.26), v3(s * 1.3, 2.1, -z * 0.06)], [0.052, 0.047, 0.04], 9, [shade(WARM, 0.8)] * 3, [Z3] * 3)
        beam(wood, v3(s * 1.34, 0.6, -0.42), v3(s * 1.34, 0.6, 0.38), 0.024, 0.034, DARK)
        beam(wood, v3(s * 1.32, 1.43, -0.2), v3(s * 1.32, 1.43, 0.25), 0.02, 0.03, DARK)
        for k in range(4):
            torus(solid, (s * 1.305, 1.93 + 0.03 * k, 0), 0.075, 0.014, shade(ROPE, 0.86 + 0.07 * (k % 2)), 12, 5)
    cylinder(wood, v3(-1.5, 2.0, 0), v3(1.5, 2.0, 0), 0.036, 0.032, 10, WARM)
    cylinder(wood, v3(-1.46, 1.46, 0.2), v3(1.46, 1.46, 0.2), 0.026, 0.024, 9, WARM)
    for i in range(8):                                     # the catch of the last days, already golden
        x = -1.08 + i * 0.309
        for f in (-1, 1):
            cylinder(solid, v3(x, 2.03, f * 0.02), v3(x, 1.9, 0), 0.004, 0.004, 4, ROPE, cap=False)
        split_fish(solid, v3(x, 1.91, 0), rng.uniform(0.34, 0.42), rot_y(rng.uniform(-0.35, 0.35)) @ rot_x(rng.uniform(-0.06, 0.06)), rng.uniform(0.0, 0.7))
    for i in range(6):
        x = -0.95 + 0.38 * i
        torus(solid, (x, 1.46, 0.2), 0.03, 0.004, IRON, 9, 4, M=rot_y(math.pi / 2))
        tube(solid, [v3(x, 1.43, 0.2), v3(x, 1.4, 0.21), v3(x, 1.385, 0.225), v3(x, 1.405, 0.238)], [0.004] * 4, 4, [IRON] * 4, [Z3] * 4)
    # a slatted tray with fresh fish on leaves
    for z in np.linspace(0.0, 0.35, 4):
        box(wood, v3(0, 0.63, z), (1.33, 0.012, 0.045), shade(WARM, rng.uniform(0.85, 1.02)))
    for z in (-0.055, 0.405):
        box(wood, v3(0, 0.67, z), (1.33, 0.05, 0.014), shade(WARM, 0.8))
    for i in range(7):
        x = -1.02 + 0.34 * i
        soft(solid, v3(x, 0.652, 0.175), (0.17, 0.012, 0.19), hexc('#4f7f42') if i % 2 else hexc('#62924c'), e=(0.6, 0.9), seg=(10, 4), M=rot_y(rng.uniform(-0.3, 0.3)))
        if i in (0, 6) or i % 2:
            fresh_fish(solid, v3(x, 0.69, 0.175), rng.uniform(0.34, 0.4), rot_y(math.pi / 2 + rng.uniform(-0.2, 0.2)) @ rot_x(-math.pi / 2), rng.choice([hexc('#4f7f93'), hexc('#5f7a5a'), hexc('#a5543f')]))
    lathe(solid, [(0.13, 0.0), (0.17, 0.26), (0.18, 0.27), (0.165, 0.275), (0.12, 0.03), (0.001, 0.03)], 18, hexc('#5b7f8c'), at=(0.85, 0.01, -0.35))
    tube(solid, [v3(0.85 + 0.175 * math.cos(a), 0.27 - 0.0 + 0.17 * math.sin(a), -0.35) for a in np.linspace(0, math.pi, 9)], [0.006] * 9, 5, [IRON] * 9, [Z3] * 9)
    out(emit, 'fishRack', tri_planks=wood, solid=solid)

    one = MB()
    for f in (-1, 1):
        cylinder(one, v3(0, 0, f * 0.008), v3(0, -0.075, 0), 0.0035, 0.0035, 4, ROPE, cap=False)
    split_fish(one, v3(0, -0.06, 0), 0.36, np.eye(3), 0.1)
    out(emit, 'dryFish', solid=one)
    one = MB()
    fresh_fish(one, v3(0, -0.14, 0), 0.36, rot_z(-math.pi / 2))
    out(emit, 'rawFish', solid=one)


def net_loft(emit):
    rng = random.Random(77)
    wood, solid, glow, net = MB(), MB(), MB(), MB()
    grey = lambda lo=0.8, hi=1.0: shade(mix(WARM, GREY, rng.uniform(0.3, 0.9)), rng.uniform(lo, hi))
    X, Z = 4.3, 2.6
    # ---- the deck
    n = 27
    for i in range(n):
        z = -Z + 2 * Z * (i + 0.5) / n
        c0, c1 = sorted((rng.uniform(-3, -0.4), rng.uniform(0.6, 3.2)))
        for a, b in ((-X, c0), (c0, c1), (c1, X)):
            box(wood, v3((a + b) / 2, -0.024, z), ((b - a) / 2 - 0.002, 0.024, Z / n - 0.004), grey())
    for s in (-1, 1):
        box(wood, v3(0, -0.19, s * (Z + 0.03)), (X + 0.06, 0.19, 0.03), shade(DARK, 1.15)); box(wood, v3(s * (X + 0.03), -0.19, 0), (0.03, 0.19, Z), shade(DARK, 1.15))
        box(wood, v3(0, -0.55, s * (Z + 0.02)), (X + 0.04, 0.17, 0.026), shade(DARK, 0.95)); box(wood, v3(s * (X + 0.02), -0.55, 0), (0.026, 0.17, Z), shade(DARK, 0.95))
    for x in np.linspace(-X + 0.1, X - 0.1, 6):            # stubs of piles that hold the rim, their heads above the boards at the corners
        for s in (-1, 1):
            tall = abs(abs(x) - X) < 0.2
            cylinder(wood, v3(x, -1.0, s * (Z + 0.1)), v3(x, 0.34 if tall else -0.03, s * (Z + 0.1)), 0.09, 0.082, 11, shade(DARK, 1.3))
            if tall:
                for k in range(3):
                    torus(solid, (x, 0.17 + 0.032 * k, s * (Z + 0.1)), 0.088, 0.016, shade(ROPE, 0.85 + 0.07 * (k % 2)), 12, 5)
    box(wood, v3(0.6, -0.225, Z + 0.24), (3.3, 0.025, 0.17), grey()); box(wood, v3(0.6, -0.5, Z + 0.24), (3.2, 0.25, 0.13), shade(DARK, 0.9))
    box(wood, v3(-X - 0.23, -0.225, 0.9), (0.17, 0.025, 1.3), grey()); box(wood, v3(-X - 0.23, -0.5, 0.9), (0.13, 0.25, 1.2), shade(DARK, 0.9))
    # ---- the shed
    x0, x1, zb, zf = -4.05, 1.25, -2.45, -0.15
    roof = lambda z: 2.18 + (z - zb) * 0.27
    for x in (x0, (x0 + x1) / 2, x1):
        for z in (zb, zf):
            box(wood, v3(x, roof(z) / 2 - 0.06, z), (0.065, roof(z) / 2 - 0.06, 0.065), shade(WARM, 0.8))
        beam(wood, v3(x, roof(zb - 0.35) - 0.06, zb - 0.35), v3(x, roof(zf + 0.65) - 0.06, zf + 0.65), 0.045, 0.07, shade(WARM, 0.75))
        beam(wood, v3(x, 1.65, zf), v3(x, roof(zf + 0.5) - 0.12, zf + 0.5), 0.032, 0.036, shade(WARM, 0.75))
    for z in (zb, zf):
        beam(wood, v3(x0 - 0.3, roof(z) - 0.14, z), v3(x1 + 0.3, roof(z) - 0.14, z), 0.05, 0.07, shade(WARM, 0.8))
    for s, x in ((1, x0 + 0.75), (-1, x1 - 0.75)):
        beam(wood, v3(x - s * 0.72, 1.7, zf), v3(x, roof(zf) - 0.2, zf), 0.03, 0.036, shade(WARM, 0.75))
    m = 24                                                  # boarded behind and at the end, a slat over every joint; the top is left open for air
    for i in range(m):
        x = x0 + (x1 - x0) * (i + 0.5) / m
        box(wood, v3(x, 0.98, zb - 0.07), ((x1 - x0) / m / 2 - 0.002, 0.98, 0.012), grey(0.72, 0.92))
        if i:
            box(wood, v3(x0 + (x1 - x0) * i / m, 0.98, zb - 0.088), (0.016, 0.98, 0.008), grey(0.66, 0.8), ch=0)
    for i in range(10):
        z = zb + (zf - zb) * (i + 0.5) / 10
        box(wood, v3(x0 - 0.07, 0.98, z), (0.012, 0.98, 0.113), grey(0.72, 0.92))
    beam(wood, v3(x0, 1.99, zb - 0.06), v3(x1, 1.99, zb - 0.06), 0.035, 0.022, shade(WARM, 0.75))
    a, b = roof(zb - 0.42), roof(zf + 0.75)
    for i in range(17):                                     # roof boards from below, shingles above
        z = zb - 0.42 + (zf + 1.17 - zb) * (i + 0.5) / 17
        box(wood, v3((x0 + x1) / 2, roof(z) + 0.022, z), ((x1 - x0) / 2 + 0.33, 0.012, 0.1), shade(WARM, rng.uniform(0.66, 0.84)), M=rot_x(-math.atan(0.27)))
    tone = lambda rng, t: shade(mix((0.86, 0.9, 0.93), (0.62, 0.6, 0.57), rng.random()), rng.uniform(0.8, 1.05))
    shingles(wood, [v3(x1 + 0.36, a + 0.03, zb - 0.46), v3(x0 - 0.36, a + 0.03, zb - 0.46), v3(x0 - 0.36, b + 0.03, zf + 0.78), v3(x1 + 0.36, b + 0.03, zf + 0.78)], 0.27, 0.2, rng, tone, 0.012)
    beam(solid, v3(x0 - 0.38, b + 0.0, zf + 0.8), v3(x1 + 0.38, b + 0.0, zf + 0.8), 0.02, 0.07, hexc('#7fb0b3'))
    for x in (x0 - 0.38, x1 + 0.38):
        beam(solid, v3(x, a - 0.005, zb - 0.46), v3(x, b - 0.005, zf + 0.8), 0.018, 0.065, hexc('#7fb0b3'))
    # ---- the workbench with a vice, a spool, a half made pot; a shelf of glass floats above
    box(wood, v3(-3.1, 0.82, -2.08), (0.85, 0.035, 0.3), shade(WARM, 0.95))
    for x in (-3.82, -2.38):
        for z in (-2.3, -1.86):
            box(wood, v3(x, 0.4, z), (0.045, 0.4, 0.045), DARK)
    box(wood, v3(-3.1, 0.24, -2.08), (0.76, 0.016, 0.25), grey())
    box(solid, v3(-2.55, 0.9, -1.82), (0.07, 0.05, 0.05), IRON); cylinder(solid, v3(-2.55, 0.9, -1.76), v3(-2.55, 0.9, -1.6), 0.012, 0.012, 7, IRON); cylinder(solid, v3(-2.62, 0.9, -1.62), v3(-2.48, 0.9, -1.62), 0.008, 0.008, 6, IRON)
    for x, c in ((-3.55, ROPE), (-3.3, hexc('#3f7f86')), (-3.42, hexc('#c8553d'))):
        z = -2.16 if x != -3.42 else -1.94
        lathe(solid, [(0.05, 0.857), (0.05, 0.87), (0.024, 0.875), (0.045, 0.885), (0.048, 0.98), (0.024, 0.99), (0.05, 0.995), (0.05, 1.01), (0.001, 1.01)], 12, c, at=(x, 0, z), cols=[WARM, WARM, WARM, c, c, WARM, WARM, WARM, WARM])
    prism_needle = [v3(-2.95, 0.865, -1.98), v3(-2.72, 0.865, -2.05)]
    beam(wood, prism_needle[0], prism_needle[1], 0.018, 0.005, hexc('#e3c48d'), 0)
    coil(solid, v3(-3.5, 0.255, -2.08), 0.17, 4); float_ball(solid, v3(-2.75, 0.37, -2.05), 0.11, hexc('#e08a3c')); float_ball(solid, v3(-2.98, 0.36, -2.18), 0.1, RED)
    box(wood, v3(-3.1, 1.42, -2.28), (0.85, 0.018, 0.14), shade(WARM, 0.95))
    for x in (-3.75, -2.45):
        beam(wood, v3(x, 1.22, -2.4), v3(x, 1.4, -2.17), 0.014, 0.014, DARK, 0)
    for i in range(6):
        r = (0.1, 0.075, 0.09, 0.07, 0.1, 0.08)[i]
        c = v3(-3.78 + 0.27 * i, 1.44 + r, -2.27)
        sphere(solid, c, r, GLASS[i % 4], 14, col_top=shade(GLASS[i % 4], 1.35))
        for k in range(3):                                  # knotted cord round the glass
            torus(solid, tuple(c), r * 1.02, 0.0045, ROPE, 18, 3, M=rot_y(k * math.pi / 3) @ rot_x(math.pi / 2) @ rot_z(0))
        torus(solid, tuple(c), r * 1.02, 0.0045, ROPE, 18, 3)
    # ---- crab pots, three, two and one
    for i, (x, y) in enumerate(((-1.55, 0), (-0.95, 0), (-0.35, 0), (-1.25, 0.39), (-0.65, 0.39), (-0.95, 0.78))):
        crab_pot(wood, net, solid, v3(x, y, -1.92 + 0.04 * (i % 2)), rot_y(0.05 * (i % 3 - 1)))
    # ---- on the wall: oars, a ring, coils on pegs
    for i, x in enumerate((0.55, 0.78)):
        lean = 0.05 * (1 - 2 * i)
        cylinder(wood, v3(x, 0.05, -2.2), v3(x + lean, 1.95, -2.36), 0.022, 0.02, 8, shade(WARM, 1.0))
        box(solid, v3(x + lean * 1.0, 1.72, -2.33), (0.065, 0.26, 0.011), (hexc('#3f8f96'), CREAM)[i], M=rot_x(-0.08) @ rot_z(-lean / 1.9))
    life_ring(solid, v3(-1.98, 1.55, -2.38), 0.22, np.eye(3))
    for x in (0.05, 0.28):
        cylinder(wood, v3(x, 1.62, -2.42), v3(x, 1.66, -2.28), 0.014, 0.012, 6, DARK)
        for k in range(4):
            torus(solid, (x, 1.44 - 0.006 * k, -2.33 + 0.018 * k), 0.17 + 0.008 * (k % 2), 0.013, shade(ROPE, 0.84 + 0.08 * (k % 3)), 18, 5, M=rot_x(math.pi / 2))
    # ---- glass floats on a cord under the front beam, a lantern in the middle
    y = roof(zf) - 0.24
    for i in range(9):
        t = i / 8
        x = x0 + 0.5 + (x1 - x0 - 1.0) * t
        if i == 4:
            continue
        d = 0.16 + 0.1 * ((i * 5) % 3)
        r = 0.055 + 0.018 * ((i * 7) % 3)
        cylinder(solid, v3(x, y + 0.06, zf), v3(x, y - d + r, zf), 0.004, 0.004, 4, ROPE, cap=False)
        sphere(solid, v3(x, y - d, zf), r, GLASS[(i * 3) % 4], 12, col_top=shade(GLASS[(i * 3) % 4], 1.35))
        torus(solid, (x, y - d, zf), r * 1.02, 0.004, ROPE, 14, 3); torus(solid, (x, y - d, zf), r * 1.02, 0.004, ROPE, 14, 3, M=rot_x(math.pi / 2))
    hung_lamp(solid, glow, v3((x0 + x1) / 2, 2.28, 0.05), 1.0, 0.1)
    # ---- the open end: a net hung to dry over a long pole, corks along its foot
    for x in (1.75, 4.05):
        tube(wood, [v3(x, 0, -1.75), v3(x, 1.2, -1.75), v3(x, 2.25, -1.75)], [0.065, 0.058, 0.05], 10, [shade(WARM, 0.8)] * 3, [Z3] * 3)
        for k in range(3):
            torus(solid, (x, 2.06 + 0.03 * k, -1.75), 0.066, 0.013, ROPE, 12, 5)
        beam(wood, v3(x, 0.03, -2.3), v3(x, 0.03, -1.2), 0.04, 0.03, DARK)
        for s in (-1, 1):
            beam(wood, v3(x, 0.05, -1.75 + s * 0.5), v3(x, 0.7, -1.75), 0.024, 0.028, DARK, 0)
    cylinder(wood, v3(1.55, 2.12, -1.75), v3(4.25, 2.12, -1.75), 0.04, 0.036, 10, WARM)

    def P(u, v):
        s = 2 * v - 1
        fold = 0.09 * math.sin(u * math.pi * 5) * abs(s) + 0.03 * math.sin(u * 23) * abs(s)
        return v3(1.92 + 1.98 * u, 2.165 - 1.95 * abs(s) ** 1.05 + 0.12 * math.sin(u * math.pi * 3) * abs(s), -1.75 + (0.05 + 0.3 * abs(s)) * (1 if s > 0 else -1) * min(1, abs(s) * 6) + fold)
    sheet(net, P, 26, 18, hexc('#4f8a8a'), uv=lambda u, v: (u * 26, v * 52))
    for k in range(11):
        for v in (0.0, 1.0):
            q = P(k / 10, v)
            lathe(solid, [(0.001, -0.035), (0.03, -0.03), (0.034, 0), (0.03, 0.03), (0.001, 0.035)], 8, hexc('#c98f56') if k % 3 else hexc('#c8553d'), at=(q[0], q[1] + 0.02, q[2]))
    # ---- the mender's bench with a net across it
    for i in range(3):
        box(wood, v3(-2.65, 0.43, 1.2 + 0.13 * i), (0.95, 0.02, 0.06), grey(0.88, 1.04))
    for x in (-3.4, -1.9):
        box(wood, v3(x, 0.2, 1.33), (0.035, 0.205, 0.15), DARK)
    beam(wood, v3(-3.4, 0.2, 1.33), v3(-1.9, 0.2, 1.33), 0.02, 0.04, DARK)
    lay = lambda u, v: v3(-1.9 + 0.62 * u + 0.08 * math.sin(v * 9), 0.475 - max(0, v - 0.45) * 0.86 + 0.02 * math.sin(u * 11 + v * 7), 1.1 + min(v, 0.45) * 0.9 + max(0, v - 0.45) * 0.16)
    sheet(net, lay, 9, 12, hexc('#c8a45c'), uv=lambda u, v: (u * 9, v * 14))
    soft(solid, v3(-1.6, 0.05, 1.75), (0.36, 0.07, 0.24), hexc('#a98a52'), e=(0.8, 0.9), seg=(16, 5))
    # ---- a cable drum for a table: chart, mug, a bowl of floats; two stools
    c = v3(2.75, 0, 1.05)
    lathe(wood, [(0.4, 0.0), (0.41, 0.01), (0.41, 0.05), (0.2, 0.055), (0.2, 0.64), (0.46, 0.645), (0.47, 0.66), (0.47, 0.69), (0.46, 0.7), (0.001, 0.7)], 26, shade(WARM, 0.92), at=tuple(c), cols=[DARK, WARM, WARM, DARK, DARK, WARM, WARM, shade(WARM, 1.05), shade(WARM, 1.0), shade(WARM, 0.98)])
    for k in range(6):
        a = k * math.tau / 6
        sphere(solid, c + v3(math.cos(a) * 0.4, 0.703, math.sin(a) * 0.4), 0.014, IRON, 6)
    box(solid, c + v3(-0.05, 0.703, 0.05), (0.24, 0.002, 0.17), CREAM, M=rot_y(0.3), ch=0)
    for k in range(3):
        beam(solid, c + rot_y(0.3) @ v3(-0.2, 0.0, -0.1 + 0.09 * k) + v3(-0.05, 0.707, 0.05), c + rot_y(0.3) @ v3(0.16, 0.0, -0.06 + 0.07 * k) + v3(-0.05, 0.707, 0.05), 0.003, 0.0006, (hexc('#4f8fa0'), hexc('#c8553d'), hexc('#4f8fa0'))[k], 0)
    lathe(solid, [(0.036, 0.7), (0.04, 0.71), (0.04, 0.79), (0.034, 0.79), (0.032, 0.74), (0.001, 0.74)], 14, hexc('#3f7f86'), at=(c[0] + 0.24, 0, c[2] - 0.18))
    torus(solid, (c[0] + 0.285, 0.75, c[2] - 0.18), 0.024, 0.006, hexc('#3f7f86'), 10, 5, M=rot_x(math.pi / 2))
    for s in (-1, 1):
        q = c + v3(s * 0.8, 0, 0)
        lathe(wood, [(0.17, 0.0), (0.19, 0.2), (0.175, 0.4), (0.18, 0.41), (0.18, 0.445), (0.001, 0.45)], 16, shade(WARM, 0.9), at=tuple(q), cols=[DARK, shade(WARM, 0.85), shade(WARM, 0.85), WARM, WARM, WARM])
        for y in (0.08, 0.33):
            torus(solid, (q[0], y, q[2]), 0.183, 0.009, IRON, 20, 4)
    # ---- marker buoys with flags in the corner
    for i, (x, z, lean, col) in enumerate(((3.95, -0.75, 0.1, hexc('#e08a3c')), (4.1, -0.45, 0.04, RED), (3.8, -0.45, 0.14, hexc('#2f3a44')))):
        a, b = v3(x, 0.02, z), v3(x + 0.08, 2.15 - 0.12 * i, z - 1.2 + 0.12 * i)
        b = a + norm(v3(0.04 + 0.03 * i, 1.0, -0.42 - lean)) * 2.3
        cylinder(wood, a, b, 0.016, 0.013, 7, WARM)
        p = a + (b - a) * 0.3
        sphere(solid, p, 0.105, (PAINT_WHITE, hexc('#e08a3c'), RED)[i], 12, squash=(1, 1.35, 1))
        for f in (False, True):
            sheet(solid, lambda u, v: b - UP * (0.03 + 0.26 * v) + v3(0.34 * u, -0.05 * u * u, 0.03 * math.sin(u * 5 + i)), 6, 2, col, flip=f)
    beam(wood, v3(3.5, 0.92, -1.05), v3(4.25, 0.92, -1.05), 0.03, 0.03, DARK)
    for x in (3.52, 4.22):
        box(wood, v3(x, 0.46, -1.05), (0.03, 0.46, 0.03), DARK)
    coil(solid, v3(0.75, 0, -0.75), 0.24); coil(solid, v3(3.75, 0, 2.1), 0.2, 4, hexc('#4f8a8a'))
    emit('netLoft', 'glow', 0, glow)
    out(emit, 'netLoft', tri_planks=wood, solid=solid, net=net)


INK = hexc('#3f7189')


def mill_cart(emit):
    rng = random.Random(3)
    wood, solid, cloth = MB(), MB(), MB()
    tilt = rot_x(0.0)
    y = 0.66
    for i in range(6):
        box(wood, v3(-0.42 + 0.168 * i, y, 0), (0.081, 0.018, 0.8), shade(WARM, rng.uniform(0.8, 1.0)))
    for s in (-1, 1):
        beam(wood, v3(s * 0.46, y - 0.045, -0.88), v3(s * 0.4, y + 0.02, 1.75), 0.034, 0.04, shade(WARM, 0.75))
        cylinder(wood, v3(s * 0.4, y + 0.02, 1.7), v3(s * 0.4, y + 0.03, 1.95), 0.026, 0.024, 9, WARM)
        for z in (-0.78, 0.0, 0.78):
            box(wood, v3(s * 0.51, y + 0.16, z), (0.02, 0.21, 0.028), DARK)
        for k in range(2):
            box(solid if k else wood, v3(s * 0.485, y + 0.1 + 0.15 * k, 0), (0.013, 0.06, 0.8), hexc('#7fb0b3') if k else shade(WARM, 0.9))
        box(wood, v3(s * 0.3, 0.3, 0.72), (0.026, 0.32, 0.026), DARK)            # the legs it rests on
        # a wheel: rim with an iron tyre, eight turned spokes, a hub
        c = v3(s * 0.64, 0.44, -0.12)
        R = rot_z(math.pi / 2)
        torus(wood, tuple(c), 0.395, 0.034, shade(WARM, 0.8), 30, 7, M=R); torus(solid, tuple(c), 0.428, 0.012, IRON, 30, 5, M=R)
        for k in range(8):
            a = k * math.tau / 8
            d = v3(0, math.sin(a), math.cos(a))
            cylinder(wood, c + d * 0.05, c + d * 0.38, 0.02, 0.014, 7, shade(WARM, 0.95), cap=False)
        cylinder(wood, c - v3(0.075, 0, 0), c + v3(0.075, 0, 0), 0.07, 0.06, 14, DARK)
        for q in (-0.06, 0.06):
            torus(solid, (c[0] + q, c[1], c[2]), 0.067, 0.008, BRASS, 14, 5, M=R)
    cylinder(wood, v3(-0.6, 0.44, -0.12), v3(0.6, 0.44, -0.12), 0.034, 0.034, 9, DARK)
    for s in (-1, 1):
        box(wood, v3(s * 0.36, 0.54, -0.12), (0.03, 0.1, 0.06), DARK)
    box(wood, v3(0, y + 0.16, -0.8), (0.46, 0.14, 0.014), shade(WARM, 0.9)); box(wood, v3(0, y + 0.05, 0.8), (0.46, 0.04, 0.014), shade(WARM, 0.9))
    # sacks: plump, tied at the neck, the mill's mark on them
    def sack(c, M, s=1.0):
        soft(solid, c + M @ v3(0, 0.0, 0), (0.2 * s, 0.3 * s, 0.15 * s), shade(SACK, rng.uniform(0.9, 1.05)), e=(0.55, 0.55), seg=(20, 10), M=M)
        top = c + M @ v3(0, 0.31 * s, 0)
        for k in range(7):
            a = k * math.tau / 7
            tube(solid, [top + M @ v3(math.cos(a) * 0.05, -0.05, math.sin(a) * 0.045) * s, top + M @ v3(math.cos(a) * 0.022, 0.0, math.sin(a) * 0.02) * s, top + M @ v3(math.cos(a) * 0.07, 0.09, math.sin(a) * 0.05) * s], [0.028 * s, 0.017 * s, 0.022 * s], 6, [SACK, shade(SACK, 0.8), shade(SACK, 1.06)], [Z3] * 3)
        for k in range(2):
            torus(solid, tuple(top + M @ v3(0, 0.012 * k - 0.004, 0)), 0.04 * s, 0.009 * s, TIE, 12, 5, M=M)
        # an ear of wheat printed on the cloth
        at = lambda u, h: c + M @ v3(u * s, h * s, (0.1535 - 0.35 * u * u - 0.12 * h * h) * s)
        tube(solid, [at(0, -0.12), at(0.004, -0.03), at(0, 0.06)], [0.004 * s] * 3, 5, [INK] * 3, [Z3] * 3)
        for k in range(4):
            for e in (-1, 1):
                h = -0.035 + 0.03 * k
                tube(solid, [at(e * 0.006, h), at(e * 0.024, h + 0.018), at(e * 0.03, h + 0.044)], [0.003 * s, 0.009 * s, 0.002 * s], 5, [INK] * 3, [Z3] * 3)
        tube(solid, [at(0, 0.055), at(0, 0.075), at(0, 0.1)], [0.004 * s, 0.009 * s, 0.002 * s], 5, [INK] * 3, [Z3] * 3)
    sack(v3(-0.22, y + 0.31, -0.48), rot_y(0.2) @ rot_x(-0.1)); sack(v3(0.23, y + 0.31, -0.5), rot_y(-0.25) @ rot_x(-0.12))
    sack(v3(0.0, y + 0.3, -0.1), rot_y(0.1) @ rot_x(-0.16), 0.97)
    sack(v3(0.04, y + 0.17, 0.42), rot_y(1.45) @ rot_z(1.45), 0.95)
    out(emit, 'millCart', tri_planks=wood, solid=solid, cloth=cloth)


def build_yard(emit):
    net_loft(emit)
    fish_rack(emit)
    mill_cart(emit)
