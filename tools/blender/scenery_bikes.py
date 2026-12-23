"""Things for pastimes: where the bicycles stand, and the sticks for writing in wet sand.

bikeStand    y = 0 on the ground, +Z the way one comes from. A floor of flags, a rail with an iron cradle for the front wheel of each of two
             bicycles (SLOTS), behind it two posts with a tiled ridge over a name board (its face at BOARD, 0.92 x 0.2) and an enamel plate.
stickStand   y = 0 on the sand, +Z the side one takes a stick from: a crock of smooth driftwood sticks on a stump, a slate above it
             (its face at SLATE, leaning back).
writingStick one stick, its tip in the origin, the shaft along +Y, 0.95 m long.
"""
import math
import random

import numpy as np
from bay_gate import TEAK, TILE, tile_roof
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import out
from scenery_cable import flags
from scenery_tower import beam
from skit import IRON, PAINT_WHITE, ROPE, WARM, lathe, sphere, torus

Z3 = (0.0, 0.0)
BRASS, SLATE, CLAY = hexc('#c9a14a'), hexc('#2f3a40'), hexc('#b9714a')
SLOTS, RAIL_Z, FLOOR = (-0.52, 0.52), -0.62, 0.05
BACK = -0.95
DRIFT = [(1.0, 0.96, 0.88), (0.93, 0.88, 0.8), (1.02, 0.94, 0.82)]


def round_bar(solid, pts, r, col, sides=8):
    tube(solid, [np.array(p, float) for p in pts], [r] * len(pts), sides, [col] * len(pts), [Z3] * len(pts))


def bend(points, n=5, r=0.09):
    """Rounds the corners of a bar."""
    P = [np.array(p, float) for p in points]
    path = [P[0]]
    for a, b, c in zip(P, P[1:], P[2:]):
        u, w = norm(a - b), norm(c - b)
        k = min(r, float(np.linalg.norm(a - b)) * 0.48, float(np.linalg.norm(c - b)) * 0.48)
        for i in range(n + 1):
            t = i / n
            path.append((1 - t) ** 2 * (b + u * k) + 2 * t * (1 - t) * b + t * t * (b + w * k))
    return path + [P[-1]]


def bike_stand(emit):
    rng = random.Random(21)
    wood, solid, stone, tiles = MB(), MB(), MB(), MB()
    flags(stone, rng, -1.32, 1.32, -1.2, 1.12, FLOOR, 0.56, 0.17)
    for s in (-1, 1):                                                           # a kerb left and right, two bosses in front
        for k in range(3):
            box(stone, v3(s * 1.40, 0.0, -0.82 + 0.776 * k), (0.075, 0.13, 0.382), shade((0.84, 0.82, 0.78), rng.uniform(0.92, 1.06)), ch=0.016)
    # ---- posts on stone shoes
    for s in (-1, 1):
        x = s * 1.12
        box(stone, v3(x, 0.09, BACK), (0.125, 0.1, 0.125), (0.9, 0.87, 0.81), ch=0.02)
        box(stone, v3(x, 0.215, BACK), (0.098, 0.03, 0.098), (0.96, 0.93, 0.87), ch=0.012)
        box(wood, v3(x, 1.12, BACK), (0.055, 0.90, 0.055), TEAK, ch=0.009)
        for y in (0.275, 1.90):
            box(solid, v3(x, y, BACK), (0.059, 0.018, 0.059), IRON, ch=0.004)
        for d in (-1, 1):                                                       # braces up to the plate, and out to the eaves
            beam(wood, v3(x, 1.70, BACK), v3(x, 2.0, BACK + d * 0.27), 0.022, 0.026, shade(TEAK, 0.92))
        beam(wood, v3(x - s * 0.04, 1.62, BACK), v3(x - s * 0.36, 1.95, BACK), 0.022, 0.028, shade(TEAK, 0.92))
        beam(wood, v3(x, 2.02, BACK - 0.34), v3(x, 2.02, BACK + 0.34), 0.032, 0.036, TEAK)
    beam(wood, v3(-1.36, 1.965, BACK), v3(1.36, 1.965, BACK), 0.045, 0.05, shade(TEAK, 1.05))
    low = len(wood.v)
    tile_roof(tiles, wood, 0.0, 2.06, 1.42, 0.46, 0.2, lift=0.09, step=0.178, r=0.042, laps=3)
    # (the roof is made round z = 0)
    tiles.v = [(x, y, z + BACK) for x, y, z in tiles.v]
    wood.v[low:] = [(x, y, z + BACK) for x, y, z in wood.v[low:]]
    # ---- the name board hangs from the plate on two eyes, in a frame
    B = v3(0, 1.69, BACK + 0.02)
    box(wood, B, (0.50, 0.125, 0.014), WARM, ch=0.004)
    for sy in (-1, 1):
        box(wood, B + v3(0, sy * 0.132, 0.004), (0.53, 0.018, 0.024), shade(TEAK, 0.9), ch=0.004)
    for sx in (-1, 1):
        box(wood, B + v3(sx * 0.512, 0, 0.004), (0.018, 0.15, 0.024), shade(TEAK, 0.9), ch=0.004)
        for y in (0, 1):
            torus(solid, (sx * 0.4, 1.855 + 0.034 * y, BACK + 0.02), 0.018, 0.0045, IRON, 12, 5, M=(rot_x(math.pi / 2) if y else rot_z(math.pi / 2)))
        for sy in (-1, 1):
            sphere(solid, B + v3(sx * 0.472, sy * 0.1, 0.016), 0.0075, BRASS, 8, squash=(1, 1, 0.5))
    # ---- two rails between the posts, and the enamel plate: a wheel with eight spokes
    beam(wood, v3(-1.07, 1.12, BACK), v3(1.07, 1.12, BACK), 0.024, 0.04, shade(TEAK, 0.96))
    beam(wood, v3(-1.07, 0.52, BACK), v3(1.07, 0.52, BACK), 0.024, 0.04, shade(TEAK, 0.96))
    for k in range(9):
        x = -0.88 + 0.22 * k
        if abs(x) > 0.26:
            box(wood, v3(x, 0.82, BACK), (0.014, 0.262, 0.014), shade(TEAK, 0.86), ch=0)
    C = v3(0, 0.82, BACK)
    torus(solid, tuple(C), 0.235, 0.0125, IRON, 40, 8, M=rot_x(math.pi / 2))
    torus(solid, tuple(C), 0.205, 0.006, BRASS, 40, 6, M=rot_x(math.pi / 2))
    cylinder(solid, C - v3(0, 0, 0.03), C + v3(0, 0, 0.03), 0.026, 0.026, 16, BRASS)
    for k in range(12):
        a = math.tau * k / 12
        d = v3(math.cos(a), math.sin(a), 0)
        cylinder(solid, C + d * 0.02, C + d * 0.232, 0.0042, 0.0042, 6, shade(IRON, 1.5), cap=False)
    for s in (-1, 1):
        cylinder(solid, C + v3(s * 0.235, 0, 0), C + v3(s * 0.9, 0, 0), 0.008, 0.008, 8, IRON)
    # ---- a cradle of round iron for each front wheel, on a common rail let into the floor
    beam(solid, v3(-1.0, FLOOR + 0.02, RAIL_Z), v3(1.0, FLOOR + 0.02, RAIL_Z), 0.03, 0.02, IRON)
    beam(solid, v3(-1.0, FLOOR + 0.02, RAIL_Z + 0.42), v3(1.0, FLOOR + 0.02, RAIL_Z + 0.42), 0.03, 0.02, IRON)
    for cx in SLOTS:
        for s in (-1, 1):
            x = cx + s * 0.078
            hoop = bend([(x, FLOOR + 0.03, RAIL_Z), (x, FLOOR + 0.52, RAIL_Z + 0.03), (x, FLOOR + 0.44, RAIL_Z + 0.36), (x, FLOOR + 0.03, RAIL_Z + 0.42)], 6, 0.17)
            round_bar(solid, hoop, 0.0095, shade(IRON, 1.15), 9)
            for z in (RAIL_Z, RAIL_Z + 0.42):
                cylinder(solid, v3(x, FLOOR + 0.036, z), v3(x, FLOOR + 0.052, z), 0.018, 0.014, 10, BRASS)
        round_bar(solid, [(cx - 0.078, FLOOR + 0.30, RAIL_Z + 0.012), (cx + 0.078, FLOOR + 0.30, RAIL_Z + 0.012)], 0.008, shade(IRON, 1.15))
        # a groove of oak that the tyre rolls into
        for s in (-1, 1):
            box(wood, v3(cx + s * 0.052, FLOOR + 0.012, 0.22), (0.018, 0.014, 0.60), WARM, ch=0.004)
    for s in (-1, 1):
        for z in (RAIL_Z, RAIL_Z + 0.42):
            sphere(solid, v3(s * 0.96, FLOOR + 0.042, z), 0.013, BRASS, 8, squash=(1, 0.6, 1))
    out(emit, 'bikeStand', tri_planks=wood, solid=solid, solid_b=tiles, **{'tri-stone': stone})


def drift_stick(wood, a, b, r, col, seed, sides=8):
    """A stick the sea has worn smooth: a slight bow, a knot or two, a blunt tip at `a`."""
    rng = random.Random(seed)
    a, b = np.array(a, float), np.array(b, float)
    d = norm(b - a)
    side = norm(np.cross(d, v3(0.3, 0.2, 1)))
    other = np.cross(d, side)
    n = 11
    pts, rad = [], []
    for i in range(n):
        t = i / (n - 1)
        pts.append(a + (b - a) * t + side * 0.016 * math.sin(math.pi * t) + other * 0.006 * math.sin(math.tau * t * 1.4 + seed))
        rad.append(r * (0.42 if i == 0 else 0.74 + 0.36 * t ** 0.8) * (1 + (0.16 if i in (4, 8) else 0)))
    tube(wood, pts, rad, sides, [shade(col, (1.04 if i not in (4, 8) else 0.86) * (0.8 if i == 0 else 1)) for i in range(n)], [Z3] * n)
    k = pts[4] + side * r * 0.8
    sphere(wood, k, r * 0.5, shade(col, 0.72), 6)


def stick_stand(emit):
    wood, solid = MB(), MB()
    # ---- a stump of driftwood, sunk into the sand, with rings on top
    n = 20
    for y0, y1, r0, r1 in ((-0.35, 0.05, 0.235, 0.205), (0.05, 0.20, 0.205, 0.186), (0.20, 0.31, 0.186, 0.190)):
        prof = [(r0, y0), (r1, y1)]
        lathe(wood, prof, n, DRIFT[1])
    lathe(wood, [(0.190, 0.31), (0.182, 0.322), (0.001, 0.326)], n, DRIFT[0], cols=[DRIFT[1], DRIFT[0], DRIFT[2]])
    for r in (0.05, 0.09, 0.128, 0.16):
        torus(solid, (0.004, 0.3235, 0.003), r, 0.0016, hexc('#8a7558'), 26, 3)
    # ---- the crock: thrown clay with a glazed collar and two ears
    base = v3(0.0, 0.322, 0.03)
    lathe(solid, [(0.001, 0.0), (0.070, 0.0), (0.078, 0.010), (0.098, 0.075), (0.104, 0.135), (0.096, 0.190), (0.078, 0.225), (0.074, 0.240), (0.084, 0.256), (0.086, 0.264), (0.076, 0.266), (0.068, 0.240), (0.074, 0.18), (0.001, 0.12)], 28, CLAY, at=tuple(base),
          cols=[CLAY, shade(CLAY, 0.8), CLAY, shade(CLAY, 1.05), hexc('#3f8f96'), hexc('#4aa3a8'), hexc('#4aa3a8'), hexc('#3b8890'), hexc('#5bb3b5'), hexc('#5bb3b5'), hexc('#3b8890'), shade(CLAY, 0.6), shade(CLAY, 0.4), shade(CLAY, 0.3)])
    for k in range(18):                                                         # a wave scratched round its belly
        a, b = math.tau * k / 18, math.tau * (k + 0.55) / 18
        p = [base + v3(math.cos(q) * 0.1052, 0.105 + 0.010 * math.sin((q - a) / (b - a) * math.pi), math.sin(q) * 0.1052) for q in np.linspace(a, b, 5)]
        tube(solid, p, [0.0022] * 5, 4, [PAINT_WHITE] * 5, [Z3] * 5)
    for s in (-1, 1):
        tube(solid, [base + v3(s * 0.090, 0.205, 0), base + v3(s * 0.122, 0.215, 0), base + v3(s * 0.130, 0.180, 0), base + v3(s * 0.100, 0.150, 0)], [0.009, 0.0085, 0.0085, 0.009], 8, [hexc('#3f8f96')] * 4, [Z3] * 4)
    # ---- four sticks leaning in it
    for i, (ax, az, lx, lz, L) in enumerate(((0.032, 0.022, 0.16, 0.10, 0.86), (-0.036, 0.012, -0.2, 0.05, 0.92), (0.006, -0.034, 0.05, -0.12, 0.98), (-0.010, 0.036, -0.04, 0.2, 0.80))):
        foot = base + v3(-ax, 0.10, -az)
        d = norm(v3(lx, 1, lz))
        drift_stick(wood, foot, foot + d * L, 0.0125, DRIFT[i % 3], i + 3)
    # ---- the slate on two pegs behind it: framed, a stub of chalk on its ledge
    M = rot_x(-0.22)
    P = v3(0, 0.90, -0.165)
    for s in (-1, 1):
        beam(wood, v3(s * 0.17, 0.12, -0.10), v3(s * 0.185, 1.06, -0.215), 0.014, 0.016, DRIFT[2])
    box(solid, P, (0.215, 0.135, 0.007), SLATE, M=M)
    for sy in (-1, 1):
        box(wood, P + M @ v3(0, sy * 0.142, 0.002), (0.242, 0.014, 0.014), WARM, M=M)
    for sx in (-1, 1):
        box(wood, P + M @ v3(sx * 0.228, 0, 0.002), (0.014, 0.142, 0.014), WARM, M=M)
    box(wood, P + M @ v3(0, -0.150, 0.026), (0.12, 0.005, 0.014), WARM, M=M)
    c = P + M @ v3(0.05, -0.139, 0.027)
    cylinder(solid, c, c + v3(0.045, 0, 0.004), 0.0055, 0.005, 8, PAINT_WHITE)
    # a scallop shell and a starfish left on the stump
    S = v3(0.118, 0.326, 0.075)
    for k in range(9):
        a = -1.1 + 2.2 * k / 8
        tube(solid, [S, S + v3(math.sin(a) * 0.022, 0.012, math.cos(a) * 0.022), S + v3(math.sin(a) * 0.043, 0.004, math.cos(a) * 0.043)], [0.003, 0.0058, 0.0068], 6, [hexc('#f3c9b0'), hexc('#f0b79a'), hexc('#fbeadd')], [Z3] * 3)
    out(emit, 'stickStand', tri_planks=wood, solid=solid)

    one = MB()
    drift_stick(one, (0, 0, 0), (0, 0.95, 0), 0.0125, DRIFT[0], 5, 10)
    out(emit, 'writingStick', tri_planks=one)


def build_bikes(emit):
    bike_stand(emit)
    stick_stand(emit)
