"""The archery range in the western forest: bow (in parts, so that it can bend), arrow, straw butts, the sliding target, gourds,
the shed with the rack. Part of forest.glb. Used by src/game/play/Archery.ts; GRIP, NOCK and the origins are repeated there."""
import math
import random

import numpy as np
from forest_lake import cane, tie
from kit import MB, UP, box, cylinder, fnoise, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, out
from skit import DARK, ROPE, WARM, lathe, rope, sphere, torus

STRAW, STRAW2 = hexc('#d9b765'), hexc('#a98240')
RED, IRON = hexc('#b5302a'), hexc('#4a4a4e')
WOOD, HONEY = hexc('#7a4a28'), hexc('#c08a4c')
#: the painted rings: outer radius and colour
RINGS = [(0.10, '#f2c230'), (0.2, '#d8372c'), (0.3, '#2f83c4'), (0.4, '#2b2d33'), (0.5, '#f2ede0')]


def bow(emit):
    """Recurve bow standing along Y, the archer on the -Z side. `bowGrip`: origin in the fist. `bowLimb`: the upper limb from its root
    (0, 0.17, 0) with its origin there, tip 0.62 above and drawn back; the lower one is the same, turned round Z."""
    mb = MB()
    pts = [v3(0, y, z) for y, z in ((-0.2, 0.012), (-0.13, 0.03), (-0.06, 0.012), (0, 0.0), (0.06, 0.012), (0.13, 0.03), (0.2, 0.012))]
    tube(mb, pts, [0.017, 0.022, 0.0185, 0.018, 0.0185, 0.022, 0.017], 12, [shade(WOOD, 1.0 + 0.08 * (i % 2)) for i in range(7)], [(0, 0)] * 7)
    for k in range(11):                         # leather round the grip
        torus(mb, (0, -0.05 + 0.01 * k, 0.004 + 0.0032 * abs(k - 5) * 0.35), 0.0185, 0.0052, shade(hexc('#8c3a2a'), 0.92 + 0.1 * (k % 2)), 12, 5)
    box(mb, v3(0.018, 0.066, 0.018), (0.012, 0.004, 0.012), HONEY, ch=0.002)          # the shelf the arrow lies on
    for y in (-0.168, 0.168):
        for k in range(3):
            torus(mb, (0, y + 0.009 * (k - 1), 0.019), 0.0195, 0.0042, RED, 12, 5)
    emit('bowGrip', 'solid', 0, mb, **HARD)
    mb = MB()
    n = 13
    pts, rad, sq = [], [], []
    for i in range(n):
        t = i / (n - 1)
        y = 0.62 * t - 0.02
        z = 0.016 - 0.21 * t ** 1.55 + 0.17 * max(0, t - 0.74) ** 1.25 * 2.2
        pts.append(v3(0, y, z)); rad.append(0.018 - 0.0075 * t); sq.append((1.05, 0.55))
    cols = [mix(WOOD, HONEY, 0.35 + 0.5 * math.sin(i / (n - 1) * math.pi)) for i in range(n)]
    tube(mb, pts, rad, 10, cols, [(0, 0)] * n, squash=sq)
    for i, h in ((3, 0.03), (10, 0.02)):
        for k in range(3):
            torus(mb, tuple(pts[i] + v3(0, h * (k - 1) * 0.35, 0)), rad[i] * 0.95, 0.0032, RED if i == 3 else hexc('#e8d9b0'), 10, 4)
    sphere(mb, pts[-1], 0.0115, hexc('#efe3c4'), 8)
    print('bow tip', pts[-1])
    emit('bowLimb', 'solid', 0, mb, **HARD)
    mb = MB()                                   # one half of the string, a metre long, stretched and turned in the game
    cylinder(mb, v3(0, 0, 0), v3(0, 1, 0), 0.0028, 0.0028, 5, hexc('#efe6d0'), cap=False)
    emit('bowString', 'solid', 0, mb)


def arrow(emit):
    """Origin at the nock, point at z = +0.78."""
    mb = MB()
    cylinder(mb, v3(0, 0, 0.0), v3(0, 0, 0.72), 0.0052, 0.0052, 7, HONEY)
    cylinder(mb, v3(0, 0, -0.006), v3(0, 0, 0.02), 0.0064, 0.0062, 7, RED)
    tube(mb, [v3(0, 0, 0.71), v3(0, 0, 0.735), v3(0, 0, 0.78)], [0.0062, 0.0085, 0.0008], 7, [IRON, hexc('#8d8f96'), hexc('#b9bcc4')], [(0, 0)] * 3)
    for k in range(3):
        a = k / 3 * math.tau + math.pi / 2
        d, side = v3(math.cos(a), math.sin(a), 0), v3(-math.sin(a), math.cos(a), 0)
        col = RED if k == 0 else hexc('#f4efe2')
        prof = [(0.03, 0.006), (0.045, 0.026), (0.07, 0.03), (0.11, 0.022), (0.15, 0.006)]
        for s in (-1, 1):
            low = [mb.add(d * 0.005 + v3(0, 0, z) + side * 0.0006 * s, side * s, shade(col, 0.8), (-1, 0)) for z, _ in prof]
            top = [mb.add(d * r + v3(0, 0, z) + side * 0.0006 * s, side * s, col, (-1, 0)) for z, r in prof]
            for i in range(len(prof) - 1):
                f = (low[i], low[i + 1], top[i + 1], top[i])
                mb.quad(*(f if s < 0 else f[::-1]))
    for z in (0.026, 0.156):
        torus(mb, (0, 0, z), 0.0058, 0.0014, hexc('#e8d9b0'), 8, 4, M=rot_x(math.pi / 2))
    emit('arrow', 'solid', 0, mb)


def face(mb, c, scale=1.0, bulge=0.0):
    """The painted rings, facing +Z, with a worn middle."""
    r0 = 0.0
    for i, (r1, col) in enumerate(RINGS):
        n = 40
        rows = []
        for r in (r0, (r0 + r1) / 2, r1):
            row = []
            for k in range(n):
                a = k / n * math.tau
                p = c + v3(math.cos(a) * r * scale, math.sin(a) * r * scale, bulge * (1 - (r / 0.5) ** 2) + 0.004)
                w = fnoise(p * 1.0, 16.0, 3)
                row.append(mb.add(p, (0, 0, 1), mix(hexc(col), hexc('#d8c493'), max(0, min(0.55, 0.12 + w * 0.7))), (-1, 0)))
            rows.append(row)
        for a, b in zip(rows, rows[1:]):
            for k in range(n):
                q = (k + 1) % n
                mb.quad(a[k], b[k], b[q], a[q]) if r0 > 0 or a is not rows[0] else mb.tri(a[k], b[k], b[q])
        r0 = r1


def boss(mb, c, R, depth):
    """A coil of straw rope sewn into a disc, its face at z = 0 (facing +Z)."""
    rng = random.Random(int(R * 100))
    turns = int(R / 0.052)
    for k in range(turns):
        r = R - 0.026 - 0.052 * k
        n = max(10, int(38 * r / R))
        torus(mb, tuple(c + v3(0, 0, -0.02)), r, 0.03, STRAW, n, 6, M=rot_x(math.pi / 2), cols=[shade(mix(STRAW, STRAW2, rng.random() * 0.6), rng.uniform(0.86, 1.08)) for _ in range(9)])
    for k in range(3):
        n = 40
        torus(mb, tuple(c + v3(0, 0, -0.045 - (depth - 0.05) * k / 3)), R - 0.012, 0.034, STRAW, n, 6, M=rot_x(math.pi / 2), cols=[shade(mix(STRAW, STRAW2, rng.random() * 0.7), rng.uniform(0.8, 1.05)) for _ in range(11)])
    lathe(mb, [(R - 0.02, 0), (0.0, 0.002)], 24, shade(STRAW2, 0.8), at=tuple(c - v3(0, 0, depth)), M=rot_x(-math.pi / 2))
    for k in range(14):
        a = k / 14 * math.tau
        d = v3(math.cos(a), math.sin(a), 0)
        cylinder(mb, c + d * (R + 0.018) - v3(0, 0, 0.012), c + d * (R + 0.012) - v3(0, 0, depth), 0.008, 0.008, 5, hexc('#7e5a2c'), cap=False)


def butt(emit):
    """Straw butt on a trestle: the face looks to +Z, its middle at (0, 1.2, 0.08)."""
    solid = MB()
    c = v3(0, 1.2, 0.08)
    boss(solid, c, 0.6, 0.17)
    face(solid, c + v3(0, 0, 0.012), 1.0, 0.0)
    for s in (-1, 1):
        cane(solid, [v3(s * 0.62, -0.35, 0.2), v3(s * 0.33, 1.9, -0.16)], 0.036, HONEY, 9, 0.44)
        tie(solid, v3(s * 0.355, 1.72, -0.13), UP, 0.048, 0.12)
    cane(solid, [v3(0, -0.35, -0.95), v3(0, 1.92, -0.17)], 0.036, shade(HONEY, 0.95), 9, 0.44)
    cane(solid, [v3(-0.68, 0.56, 0.02), v3(0.68, 0.56, 0.02)], 0.034, shade(HONEY, 1.05), 9, 0.42)
    cane(solid, [v3(-0.5, 1.74, -0.14), v3(0.5, 1.74, -0.14)], 0.028, HONEY, 8, 0.42)
    cane(solid, [v3(-0.5, 0.5, 0.02), v3(0.0, 0.36, -0.62)], 0.022, HONEY, 7, 0.42)
    cane(solid, [v3(0.5, 0.5, 0.02), v3(0.0, 0.36, -0.62)], 0.022, HONEY, 7, 0.42)
    for s in (-1, 1):
        tie(solid, v3(s * 0.505, 0.56, 0.05), UP, 0.05, 0.12)
        rope(solid, v3(s * 0.36, 1.74, -0.14), c + v3(s * 0.32, 0.5, -0.1), 0, 0.009, 3, 5)
    emit('strawButt', 'solid', 0, solid, **HARD)


def slider(emit):
    """The sliding target: `slideRail`, 7 m along X on posts, a pulley wheel at each end; `slideTarget` hangs from its origin on the rail, middle of
    the face 0.62 below it, looking to +Z."""
    planks, solid = MB(), MB()
    H = 1.95
    for s in (-1, 1):
        cylinder(planks, v3(s * 3.6, -0.5, 0), v3(s * 3.6, H + 0.3, 0), 0.075, 0.066, 10, DARK)
        for z in (-1, 1):
            cylinder(planks, v3(s * 3.6, 0.95, 0), v3(s * 3.6, -0.2, z * 0.62), 0.038, 0.044, 8, shade(DARK, 0.92))
        torus(solid, (s * 3.42, H - 0.16, 0.0), 0.075, 0.016, IRON, 16, 6, M=rot_x(math.pi / 2))
        cylinder(solid, v3(s * 3.42, H - 0.16, -0.05), v3(s * 3.42, H - 0.16, 0.05), 0.02, 0.02, 8, IRON)
        for y in (0.2, H - 0.42):
            tie(solid, v3(s * 3.6, y, 0), UP, 0.086, 0.14)
        lathe(solid, [(0.078, 0), (0.09, 0.02), (0.05, 0.09), (0, 0.12)], 10, RED, at=(s * 3.6, H + 0.29, 0))
    cylinder(planks, v3(-3.75, H, 0), v3(3.75, H, 0), 0.042, 0.042, 10, WARM)
    for dy in (-0.085, 0.075):
        rope(solid, v3(-3.42, H - 0.16 + dy, 0.0), v3(3.42, H - 0.16 + dy, 0.0), 0.02, 0.007, 8, 4)
    out(emit, 'slideRail', tri_planks=planks, solid=solid)
    solid = MB()
    for s in (-1, 1):
        torus(solid, (s * 0.2, 0, 0), 0.062, 0.012, IRON, 14, 6, M=rot_z(math.pi / 2))
        cylinder(solid, v3(s * 0.2, -0.06, 0), v3(s * 0.2, -0.32, -0.02), 0.01, 0.01, 6, IRON)
    c = v3(0, -0.62, 0.04)
    boss(solid, c, 0.42, 0.12)
    face(solid, c + v3(0, 0, 0.012), 0.7)
    emit('slideTarget', 'solid', 0, solid, **HARD)


def gourds(emit):
    """`gourdFrame`: a bar 3 m long at y = 2.1 on two pairs of canes; `gourd` hangs from its origin on a 0.4 m cord, middle about 0.62 below."""
    solid = MB()
    for s in (-1, 1):
        for z in (-1, 1):
            cane(solid, [v3(s * 1.7, -0.35, z * 0.55), v3(s * 1.5, 2.3, -z * 0.06)], 0.034, HONEY, 9, 0.44)
        tie(solid, v3(s * 1.515, 2.1, 0), (1, 0, 0), 0.075, 0.16)
        cane(solid, [v3(s * 1.655, 0.4, -0.5), v3(s * 1.655, 0.4, 0.5)], 0.024, HONEY, 7, 0.42)
    cane(solid, [v3(-1.78, 2.12, 0), v3(1.78, 2.12, 0)], 0.038, shade(HONEY, 1.06), 9, 0.46)
    emit('gourdFrame', 'solid', 0, solid, **HARD)
    mb = MB()
    tube(mb, [v3(0, 0, 0), v3(0, -0.4, 0)], [0.0055] * 2, 5, [RED] * 2, [(0, 0)] * 2, cap=False)
    emit('gourdCord', 'solid', 0, mb)
    mb = MB()                                   # origin where the cord is tied
    prof = [(0.0, -0.395), (0.05, -0.39), (0.1, -0.36), (0.126, -0.3), (0.12, -0.24), (0.085, -0.19), (0.052, -0.165), (0.06, -0.135), (0.075, -0.1), (0.066, -0.06), (0.036, -0.03), (0.016, -0.012), (0.012, 0.0)]
    cols = [shade(mix(hexc('#d8892e'), hexc('#f0b04a'), 0.5 + 0.5 * math.sin(i * 0.9)), 0.9 + 0.02 * i) for i in range(len(prof))]
    lathe(mb, prof, 18, cols[0], cols=cols)
    tube(mb, [v3(0, -0.01, 0), v3(0.006, 0.02, 0.004), v3(0.022, 0.045, 0.01)], [0.011, 0.009, 0.007], 7, [hexc('#6c7a3a')] * 3, [(0, 0)] * 3)
    torus(mb, (0, -0.165, 0), 0.054, 0.0085, RED, 16, 6)
    for s in (-1, 1):
        tube(mb, [v3(0.0, -0.165, 0.058), v3(s * 0.02, -0.19, 0.095), v3(s * 0.03, -0.26, 0.128)], [0.007, 0.007, 0.004], 5, [RED] * 3, [(0, 0)] * 3)
    emit('gourd', 'solid', 0, mb)


def bank(emit):
    """Straw bales stacked as a wall behind the targets: 3 m along X, 2.1 m high, the front at z = 0.4."""
    rng = random.Random(3)
    solid = MB()
    for row in range(3):
        n = 3 if row % 2 == 0 else 2
        xs = [-1.0, 0.0, 1.0] if n == 3 else [-0.5, 0.5]
        for x in xs + ([-1.25, 1.25] if n == 2 else []):
            half = 0.485 if abs(x) < 1.2 else 0.235
            y = 0.34 + 0.68 * row
            c = v3(x, y, rng.uniform(-0.03, 0.03))
            M = rot_y(rng.uniform(-0.03, 0.03))
            col = mix(shade(STRAW, 1.08), STRAW2, rng.uniform(0.0, 0.35))
            box(solid, c, (half, 0.335, 0.37), col, M=M, top_col=shade(col, 1.08), ch=0.05)
            for t in range(int(half * 74)):      # stalks standing out of the front and the top
                px, top = rng.uniform(-half, half) * 0.96, rng.random() < 0.3
                p = c + M @ (v3(px, 0.33, rng.uniform(-0.3, 0.36)) if top else v3(px, rng.uniform(-0.31, 0.31), 0.365))
                d = norm(v3(rng.uniform(-0.8, 0.8), rng.uniform(0.1, 0.7) if top else rng.uniform(-0.7, 0.3), 0.1 if top else rng.uniform(0.1, 0.5)))
                cylinder(solid, p, p + d * rng.uniform(0.05, 0.13), 0.005, 0.003, 3, shade(STRAW, rng.uniform(0.85, 1.2)), cap=False)
            for sx in (-0.5, 0.5):
                if half > 0.3:
                    q = 0.374
                    ring = [v3(sx * half, -0.342, -q), v3(sx * half, 0.342, -q), v3(sx * half, 0.342, q), v3(sx * half, -0.342, q), v3(sx * half, -0.342, -q)]
                    tube(solid, [c + M @ p for p in ring], [0.009] * 5, 5, [hexc('#8a4a2a')] * 5, [(0, 0)] * 5, cap=False)
    for s in (-0.9, 0.9):
        cane(solid, [v3(s, -0.4, -0.5), v3(s, 2.25, -0.42)], 0.04, HONEY, 8, 0.45)
    out(emit, 'strawBank', solid=solid)


def shed(emit):
    """Where one shoots from: a deck 5 x 2.6 m (top at y = 0.16), open towards +Z, a thatched roof over the back half, a rack with bows,
    a tub of arrows. One stands at z = 2.4, behind the log on the ground."""
    planks, solid, thatch = MB(), MB(), MB()
    for k in range(13):
        z = -1.3 + 0.2 * k + 0.1
        box(planks, v3(0, 0.13, z), (2.5, 0.028, 0.094), shade(WARM, 0.9 + 0.12 * ((k * 5) % 3) / 2))
    for x in (-2.3, -0.8, 0.8, 2.3):
        box(planks, v3(x, 0.02, 0), (0.05, 0.085, 1.28), DARK)
        for z in (-1.15, 0, 1.15):
            cylinder(planks, v3(x, -0.6, z), v3(x, 0.04, z), 0.06, 0.055, 8, shade(DARK, 0.9))
    # the line to shoot from: a painted log half sunk in the ground
    cylinder(planks, v3(-1.7, 0.03, 2.8), v3(1.7, 0.03, 2.8), 0.07, 0.066, 12, shade(WARM, 1.1))
    for k in range(5):
        cylinder(solid, v3(-1.42 + 0.7 * k, 0.03, 2.8), v3(-1.36 + 0.7 * k + 0.06, 0.03, 2.8), 0.0725, 0.0725, 12, hexc('#efe6d0') if k % 2 else RED)
    for sx in (-1, 1):
        cylinder(planks, v3(sx * 2.32, 0.1, -1.1), v3(sx * 2.32, 2.2, -1.1), 0.065, 0.058, 10, DARK)
        cylinder(planks, v3(sx * 2.32, 0.1, 0.1), v3(sx * 2.32, 2.62, 0.1), 0.065, 0.058, 10, DARK)
        cylinder(planks, v3(sx * 2.32, 1.95, -1.1), v3(sx * 2.32, 2.46, 0.1), 0.035, 0.035, 8, WARM)
        for y in (2.12,):
            tie(solid, v3(sx * 2.32, y, -1.1), UP, 0.075, 0.12)
        tie(solid, v3(sx * 2.32, 2.5, 0.1), UP, 0.075, 0.12)
    cylinder(planks, v3(-2.75, 2.2, -1.1), v3(2.75, 2.2, -1.1), 0.05, 0.05, 9, WARM)
    cylinder(planks, v3(-2.75, 2.62, 0.1), v3(2.75, 2.62, 0.1), 0.05, 0.05, 9, WARM)
    a, b = v3(0, 2.05, -1.62), v3(0, 2.86, 0.66)                 # the slope of the roof
    for k in range(9):
        x = -2.6 + 0.65 * k
        cylinder(planks, a + v3(x, 0.02, 0), b + v3(x, 0.02, 0), 0.028, 0.028, 7, shade(WARM, 0.92))
    thatched(thatch, solid, a + UP * 0.07, b + UP * 0.07, 2.85)
    # the rack: two posts, two notched bars; the bows on it are bows like the one in the hand
    for sx in (-1, 1):
        cylinder(planks, v3(sx * 1.05, 0.15, -0.9), v3(sx * 1.05, 1.72, -0.98), 0.04, 0.036, 9, shade(DARK, 1.0))
    for y, z in ((0.55, -0.86), (1.42, -0.9)):
        box(planks, v3(0, y, z), (1.15, 0.035, 0.03), WARM)
        for k in range(4):
            for s in (-1, 1):
                cylinder(solid, v3(-0.75 + 0.5 * k + s * 0.034, y, z + 0.02), v3(-0.75 + 0.5 * k + s * 0.036, y + 0.018, z + 0.11), 0.009, 0.009, 6, HONEY)
    # a tub of arrows
    lathe(planks, [(0.17, 0.16), (0.2, 0.3), (0.21, 0.5), (0.2, 0.62)], 16, WARM, at=(1.75, 0, -0.55))
    lathe(solid, [(0.185, 0.56), (0.0, 0.56)], 14, hexc('#3a2a1c'), at=(1.75, 0, -0.55))
    for y, r in ((0.27, 0.197), (0.53, 0.212)):
        torus(solid, (1.75, y, -0.55), r, 0.011, IRON, 20, 5)
    out(emit, 'archeryShed', tri_planks=planks, solid=solid, tri_thatch=thatch)


def thatched(mb, solid, a, b, hx):
    """Thatch on one slope from a (low, back) to b (high, front), in overlapping rows of bundles."""
    rng = random.Random(5)
    d, L = norm(b - a), np.linalg.norm(b - a)
    n = norm(np.cross(d, v3(1, 0, 0)))
    n = n if n[1] > 0 else -n
    rows = 7
    for r in range(rows):
        p0 = a + d * (L * r / rows - 0.1) + n * (0.015 + 0.012 * r * 0)
        for k in range(int(hx * 2 / 0.16) + 1):
            x = -hx + 0.16 * k + rng.uniform(-0.02, 0.02)
            q0 = p0 + v3(x, 0, 0) - d * rng.uniform(0, 0.07) + n * rng.uniform(0.06, 0.085)
            q1 = p0 + v3(x + rng.uniform(-0.02, 0.02), 0, 0) + d * 0.5 + n * 0.035
            c = shade(mix((1.0, 1.0, 1.0), (0.78, 0.74, 0.62), rng.random()), rng.uniform(0.85, 1.05))
            tube(mb, [q0, (q0 + q1) / 2 + n * 0.012, q1], [0.056, 0.058, 0.04], 6, [shade(c, 0.72), c, shade(c, 0.95)], [(0, 0)] * 3, squash=[(1.5, 0.8)] * 3)
            if r == 0 or k % 3 == 0:
                for q in range(3):
                    s = q0 + v3(rng.uniform(-0.07, 0.07), 0, 0)
                    cylinder(mb, s, s - d * rng.uniform(0.08, 0.18) - UP * 0.03, 0.007, 0.003, 4, c, cap=False)
    cane(solid, [b + v3(-hx - 0.1, 0.05, 0), b + v3(hx + 0.1, 0.05, 0)], 0.045, HONEY, 9, 0.5)


def build_range(emit):
    bow(emit)
    arrow(emit)
    butt(emit)
    slider(emit)
    gourds(emit)
    bank(emit)
    shed(emit)
