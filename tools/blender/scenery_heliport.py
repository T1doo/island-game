"""The two landing pads of the island's helicopters. The stone plinth under them is laid in code (TerraceMason in src/world/Terraces.ts).

helipadDeck  the round deck, its top at y = 0: hardwood planks along Z with the ring and the H painted on them, ten brass lamp
             housings let into the stone rim (LAMPS on a circle of LAMP_R, the first on +Z)
padLenses    the glass of those ten lamps, drawn by the game with a light of its own
padPost      standing on the rim, its door to +Z: the lamp switch in a painted cabinet under a copper roof, a fire extinguisher beside it
padLever     the lever of the switch, turning about its origin (at LEVER on the post), pointing up when the lamps are off
windMast     the mast with its stone foot, ladder rungs and stays, the sock's swivel at (0, MAST, 0)
windSock     hanging from the swivel at the origin, blown towards +Z
"""
import math
import random

import numpy as np
from bay_gate import BRASS, STONE, Z3
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, out
from scenery_pots import cord
from scenery_tower import beam
from skit import DARK, IRON, PAINT_WHITE, ROPE, WARM, lathe, sheet, sphere, torus

DECK_R, LAMP_R, LAMPS = 5.08, 5.37, 10
LEVER, MAST = v3(0.12, 1.18, 0.1), 5.3
LIFT = 0.2                                   # the cabinet is drawn this much lower than it hangs
YELLOW, WHITE, TEAL, RED = hexc('#e8b52a'), hexc('#ece9de'), hexc('#2f8f96'), hexc('#c23b2e')
# the paint, from the middle outwards: (radius to, colour), and the bars of the H as (x from, x to, z half length)
RINGS = ((3.45, None), (3.78, WHITE), (4.68, None), (4.92, YELLOW), (DECK_R, None))
BARS = ((-1.32, -0.86, 1.95), (0.86, 1.32, 1.95), (-0.86, 0.86, 0.23))


def deck(emit, far=False):
    """`far`: for a look from more than 24 m away, broader planks with whole paint."""
    rng = random.Random(8)
    wood, solid = MB(), MB()
    n, gap = (22, 0.012) if far else (62, 0.007)
    wide = 2 * DECK_R / n
    cuts = sorted({round(s * r, 4) for r, _ in RINGS for s in (-1, 1)} | {round(x, 4) for a, b, _ in BARS for x in (a, b)})

    def edge(r, x):
        return math.sqrt(max(0.0, r * r - x * x))

    def paint(x, z):
        for a, b, h in BARS:
            if a < x < b and abs(z) < h:
                return WHITE
        d = math.hypot(x, z)
        return next((c for r, c in RINGS if d < r), None)

    for i in range(n):
        x0, x1 = -DECK_R + wide * i + gap / 2, -DECK_R + wide * (i + 1) - gap / 2
        tone, along, across = shade(WARM, rng.uniform(0.82, 1.08)), rng.uniform(0, 9), rng.uniform(0, 9)
        ends = [] if far else sorted(rng.uniform(-3.4, 3.4) for _ in range(1 if abs(x0) > 3 else 2))       # where two planks meet end to end
        xs = [x0] + [c for c in cuts if x0 + 0.004 < c < x1 - 0.004] + [x1]
        # near the sides of a ring its edge runs almost along the plank: more points there
        fine = []
        for a, b in zip(xs, xs[1:]):
            k = 2 if far else 3 if any(0.75 * r < abs(a) <= r for r, _ in RINGS[1:]) else 1
            fine += [a + (b - a) * j / k for j in range(k)]
        fine.append(x1)
        for a, b in zip(fine, fine[1:]):
            lines = [(edge(DECK_R, a), edge(DECK_R, b))]
            for r, _ in RINGS[:-1]:
                if max(abs(a), abs(b)) <= r + 1e-3:
                    lines.append((edge(r, a), edge(r, b)))
            mid = (a + b) / 2
            for p, q, h in BARS:
                if p < mid < q:
                    lines.append((h, h))
            levels = [(-p, -q) for p, q in lines] + lines
            levels += [(e, e) for e in ends]
            worn = [] if far else [rng.uniform(-4.9, 4.9) for _ in range(9)]                               # paint is touched up in short strokes
            levels += [(e, e) for e in worn]
            lim = lines[0]
            levels = sorted((max(-lim[0], min(lim[0], p)), max(-lim[1], min(lim[1], q))) for p, q in levels)
            for (p0, q0), (p1, q1) in zip(levels, levels[1:]):
                if p1 - p0 + q1 - q0 < 0.004:
                    continue
                zc = (p0 + p1 + q0 + q1) / 4
                c = paint(mid, zc)
                if c is not None and not far and max(p1 - p0, q1 - q0) < 0.4 and rng.random() < 0.08:
                    c = None
                mb, col = (wood, tone) if c is None else (solid, shade(mix(c, WARM, rng.uniform(0.02, 0.13)), rng.uniform(0.93, 1.0)))
                drop = [0.0, 0.0, 0.0, 0.0]
                ids = [mb.add(v3(x, d, z), UP, col, (0, 0), Z3, (across + x, along + z), True) for (x, z), d in zip(((a, p0), (a, p1), (b, q1), (b, q0)), drop)]
                mb.quad(*ids)
        # the worn long edges, and the joints end to end
        for x, s in ((x0, -1), (x1, 1)):
            z = edge(DECK_R, x)
            if z < 0.1 or far:
                continue
            c, k = shade(tone, 0.5), v3(s, 0.35, 0)
            ids = [wood.add(p, norm(k), c, (0, 0), Z3, (across + p[1], along + p[2]), True) for p in (v3(x, 0, -z), v3(x, 0, z), v3(x - s * 0.001, -0.03, z), v3(x - s * 0.001, -0.03, -z))]
            wood.quad(*(ids if s > 0 else ids[::-1]))
        for z in ends:
            if abs(z) < edge(DECK_R, max(abs(x0), abs(x1))) - 0.1:
                box(solid, v3((x0 + x1) / 2, 0.0004, z), ((x1 - x0) / 2, 0.0008, 0.0035), shade(DARK, 0.35), ch=0)
                for s in (-1, 1):
                    for t in (-1, 1):
                        cylinder(solid, v3((x0 + x1) / 2 + t * 0.045, 0, z + s * 0.05), v3((x0 + x1) / 2 + t * 0.045, 0.0025, z + s * 0.05), 0.008, 0.006, 6, shade(BRASS, 0.7))
    # what the joints show, and a brass band round the edge
    lathe(solid, [(DECK_R, -0.028), (0.001, -0.026)], 48, shade(DARK, 0.28))
    if far:
        for kind, mb in (('tri-wood', wood), ('solid', solid)):
            emit('helipadDeck', kind, 1, mb, **HARD)
        return
    torus(solid, (0, -0.004, 0), DECK_R + 0.008, 0.009, shade(BRASS, 0.75), 72, 5)
    # ---- the housings of the lamps, let into the rim
    for k in range(LAMPS):
        a = math.tau * k / LAMPS
        at = (math.sin(a) * LAMP_R, 0, math.cos(a) * LAMP_R)
        lathe(solid, [(0.125, -0.01), (0.125, 0.016), (0.112, 0.024), (0.082, 0.026), (0.078, 0.02)], 18, BRASS, at=at)
        for j in range(3):                                                  # a guard of three bars over the glass
            b = math.tau * j / 6
            d = v3(math.cos(b), 0, math.sin(b))
            tube(solid, [np.array(at) + d * 0.092 + UP * 0.02, np.array(at) + d * 0.075 + UP * 0.07, np.array(at) + UP * 0.092, np.array(at) - d * 0.075 + UP * 0.07, np.array(at) - d * 0.092 + UP * 0.02], [0.0055] * 5, 5, [shade(BRASS, 0.9)] * 5, [Z3] * 5)
    out(emit, 'helipadDeck', tri_planks=wood, solid=solid)

    glass = MB()
    for k in range(LAMPS):
        a = math.tau * k / LAMPS
        lathe(glass, [(0.078, 0.012), (0.078, 0.03), (0.066, 0.058), (0.04, 0.078), (0.001, 0.085)], 14, WHITE, at=(math.sin(a) * LAMP_R, 0, math.cos(a) * LAMP_R))
    out(emit, 'padLenses', solid=glass)


def cabinet(emit):
    wood, solid = MB(), MB()
    box(solid, v3(0, 0.012, 0), (0.12, 0.012, 0.12), IRON)
    for sx in (-1, 1):
        for sz in (-1, 1):
            cylinder(solid, v3(sx * 0.095, 0.02, sz * 0.095), v3(sx * 0.095, 0.036, sz * 0.095), 0.012, 0.009, 6, shade(IRON, 1.5))
    box(wood, v3(0, 0.66, -0.02), (0.05, 0.64, 0.05), shade(WARM, 0.9))
    # ---- the cabinet: a box with a framed door, hinges, a keyhole; a roof of copper gone green
    low = len(solid.v)
    box(solid, v3(0, 0.99, 0.03), (0.2, 0.2, 0.07), TEAL)
    for x, y, hx, hy in ((-0.165, 0.99, 0.022, 0.185), (0.02, 0.99, 0.014, 0.16), (0.0, 1.162, 0.187, 0.02), (0.0, 0.818, 0.187, 0.02), (0.176, 0.99, 0.012, 0.185)):
        box(solid, v3(x, y, 0.104), (hx, hy, 0.006), PAINT_WHITE)
    for y in (0.89, 1.09):
        cylinder(solid, v3(-0.196, y - 0.028, 0.108), v3(-0.196, y + 0.028, 0.108), 0.009, 0.009, 8, BRASS)
    for s in (-1, 1):
        M = rot_z(-s * 0.42)
        box(solid, v3(s * 0.118, 1.252, 0.03), (0.135, 0.009, 0.115), shade(hexc('#5fa08c'), 1.0 - 0.06 * s), M=M)
    for z, d in ((0.1, 1), (-0.04, -1)):                                     # the gables under it
        ids = [solid.add(v3(x, y, z), v3(0, 0, d), shade(TEAL, 0.9), fix=True) for x, y in ((-0.2, 1.185), (0.2, 1.185), (0.0, 1.292))]
        solid.tri(*(ids if d > 0 else ids[::-1]))
    cylinder(solid, v3(0, 1.303, -0.09), v3(0, 1.303, 0.15), 0.013, 0.013, 8, shade(BRASS, 0.8))
    # an H in a ring on the door, the slot with the lever beside it
    M = rot_x(math.pi / 2)
    lathe(solid, [(0.001, 0.0), (0.072, 0.0), (0.072, 0.006), (0.001, 0.006)], 24, hexc('#1f5d86'), at=(-0.072, 1.0, 0.1), M=M)
    torus(solid, (-0.072, 1.0, 0.107), 0.066, 0.005, PAINT_WHITE, 24, 5, M=M)
    for x, y, hx, hy in ((-0.095, 1.0, 0.0065, 0.036), (-0.049, 1.0, 0.0065, 0.036), (-0.072, 1.0, 0.02, 0.006)):
        box(solid, v3(x, y, 0.108), (hx, hy, 0.003), PAINT_WHITE, ch=0)
    box(solid, v3(LEVER[0] - 0.025, LEVER[1] - LIFT, 0.103), (0.028, 0.085, 0.004), shade(IRON, 0.8))
    cylinder(solid, v3(LEVER[0] - 0.045, LEVER[1] - LIFT, 0.1), v3(LEVER[0] + 0.02, LEVER[1] - LIFT, 0.1), 0.016, 0.016, 12, BRASS)
    solid.v[low:] = [(x, y + LIFT, z) for x, y, z in solid.v[low:]]
    # the cable down the post
    cord(solid, [v3(0.03, 1.0, 0.04), v3(0.034, 0.6, 0.036), v3(0.03, 0.3, 0.036), v3(0.034, 0.03, 0.04)], 0.009, IRON)
    # ---- the extinguisher on its bracket
    c = v3(-0.17, 0.42, 0.0)
    for y in (0.36, 0.56):
        box(solid, v3(-0.075, y, 0), (0.06, 0.012, 0.01), IRON)
        torus(solid, (c[0], y, 0), 0.074, 0.007, IRON, 20, 5)
    lathe(solid, [(0.055, 0.2), (0.068, 0.206), (0.071, 0.222), (0.071, 0.6), (0.066, 0.635), (0.045, 0.668), (0.022, 0.685), (0.022, 0.71), (0.001, 0.712)], 20, RED, at=(c[0], 0, 0),
          cols=[shade(RED, 0.7)] * 2 + [RED] * 5 + [shade(IRON, 1.3)] * 2)
    lathe(solid, [(0.0722, 0.38), (0.0726, 0.385), (0.0726, 0.5), (0.0722, 0.505)], 20, PAINT_WHITE, at=(c[0], 0, 0))
    beam(solid, c + v3(0, 0.3, -0.02), c + v3(0, 0.335, 0.085), 0.011, 0.007, IRON); beam(solid, c + v3(0, 0.275, -0.01), c + v3(0, 0.28, 0.08), 0.01, 0.006, IRON)
    tube(solid, [c + v3(-0.02, 0.27, 0), c + v3(-0.08, 0.27, 0.02), c + v3(-0.1, 0.18, 0.04), c + v3(-0.09, 0.02, 0.04), c + v3(-0.082, -0.1, 0.03)], [0.009, 0.009, 0.009, 0.01, 0.018], 8, [shade(IRON, 0.7)] * 5, [Z3] * 5)
    out(emit, 'padPost', tri_planks=wood, solid=solid)

    mb = MB()
    cylinder(mb, v3(-0.014, 0, 0), v3(0.014, 0, 0), 0.02, 0.02, 14, shade(BRASS, 0.85))
    tube(mb, [v3(0, 0, 0.0), v3(0, 0.03, 0.03), v3(0, 0.09, 0.06)], [0.009, 0.008, 0.007], 8, [BRASS] * 3, [Z3] * 3)
    sphere(mb, v3(0, 0.103, 0.066), 0.021, RED, 12)
    out(emit, 'padLever', solid=mb)


def mast(emit):
    wood, solid, stone = MB(), MB(), MB()
    # ---- a stepped stone foot
    for y, h, r in ((0.0, 0.42, 0.42), (0.13, 0.1, 0.33)):
        box(stone, v3(0, y - (0.12 if not y else 0), 0), (r, h / 2, r), shade(STONE, 0.9 if not y else 1.0))
    lathe(solid, [(0.16, 0.18), (0.16, 0.2), (0.1, 0.215), (0.082, 0.3), (0.09, 0.31), (0.09, 0.33), (0.07, 0.34)], 18, IRON)
    for k in range(6):
        a = math.tau * k / 6
        cylinder(solid, v3(0.135 * math.cos(a), 0.2, 0.135 * math.sin(a)), v3(0.135 * math.cos(a), 0.222, 0.135 * math.sin(a)), 0.014, 0.011, 6, shade(IRON, 1.5))
    # ---- the mast in bands of white and red, thinner upwards
    ys = [0.3 + (MAST - 0.36) * k / 7 for k in range(8)]
    for k in range(7):
        r0, r1 = 0.066 - 0.0045 * k, 0.066 - 0.0045 * (k + 1)
        lathe(solid, [(r0, ys[k]), (r1, ys[k + 1])], 14, RED if k % 2 else PAINT_WHITE)
    for k in range(12):                                                     # rungs left and right
        y, s = 0.75 + 0.3 * k, 1 if k % 2 else -1
        tube(solid, [v3(s * 0.04, y, 0), v3(s * 0.17, y, 0), v3(s * 0.19, y + 0.035, 0)], [0.0085] * 3, 6, [shade(IRON, 1.1)] * 3, [Z3] * 3)
    # ---- the head: a swivel, a small brass cap
    lathe(solid, [(0.045, MAST - 0.075), (0.058, MAST - 0.06), (0.058, MAST - 0.035), (0.03, MAST - 0.03), (0.02, MAST + 0.13), (0.032, MAST + 0.14), (0.03, MAST + 0.17), (0.001, MAST + 0.2)], 16, BRASS)
    # ---- three stays to rings in the ground, each with a turnbuckle
    torus(solid, (0, MAST * 0.66, 0), 0.052, 0.009, IRON, 16, 5)
    for k in range(3):
        a = math.tau * k / 3 + 0.5
        d = v3(math.cos(a), 0, math.sin(a))
        top, foot = d * 0.05 + UP * MAST * 0.66, d * 1.45 + UP * 0.12
        tube(solid, [top, foot], [0.0065] * 2, 5, [shade(IRON, 1.4)] * 2, [Z3] * 2)
        q = foot + (top - foot) * 0.13
        tube(solid, [q, q + norm(top - foot) * 0.2], [0.018] * 2, 8, [BRASS] * 2, [Z3] * 2)
        cylinder(solid, d * 1.45 - UP * 0.35, d * 1.45 + UP * 0.09, 0.022, 0.016, 8, IRON)
        torus(solid, tuple(d * 1.45 + UP * 0.115), 0.026, 0.007, IRON, 12, 5, M=rot_y(-a) @ rot_x(math.pi / 2))
    out(emit, 'windMast', solid=solid, **{'tri-stone': stone})

    mb = MB()
    # ---- the arm and hoop that hold the mouth open
    tube(mb, [v3(0, 0.05, 0), v3(0, 0.05, 0.16)], [0.011] * 2, 8, [IRON] * 2, [Z3] * 2)
    lathe(mb, [(0.032, 0.0), (0.036, 0.004), (0.036, 0.096), (0.032, 0.1)], 14, shade(BRASS, 0.9))
    C = v3(0, 0.0, 0.42)
    torus(mb, tuple(C), 0.27, 0.011, shade(IRON, 1.2), 28, 6, M=rot_x(math.pi / 2))
    for k in range(4):
        a = math.tau * k / 4 + math.pi / 4
        cord(mb, [v3(0, 0.05, 0.16), C + v3(0.27 * math.cos(a), 0.27 * math.sin(a), 0)], 0.0055)
    # ---- the sock: seven bands, sagging a little, with soft folds that grow towards the tail; seen from inside too
    L = 1.95

    def P(u, v, grow=0.0):
        a = -math.tau * u
        r = (0.272 - 0.142 * v) * (1 + 0.055 * v * math.sin(3 * a + 5 * v) + 0.03 * v * math.sin(5 * a - 9 * v)) + grow
        return C + v3(r * math.cos(a) + 0.03 * v * math.sin(6 * v), r * math.sin(a) * (1 - 0.1 * v) - 0.2 * v * v, L * v)

    for k in range(7):
        c = hexc('#f1ede2') if k % 2 else hexc('#e8622a')
        sheet(mb, lambda u, v: P(u, (k + v) / 7), 22, 3, lambda u, v: shade(c, 0.93 + 0.07 * math.sin(3 * math.tau * u)))
        sheet(mb, lambda u, v: P(u, (k + v) / 7, -0.004), 22, 2, shade(c, 0.6), flip=True)
    for v in (1 / 7, 2 / 7, 3 / 7, 4 / 7, 5 / 7, 6 / 7):                                 # the seams
        tube(mb, [P(u / 20, v, 0.001) for u in range(21)], [0.0035] * 21, 4, [hexc('#c9502a')] * 21, [Z3] * 21, cap=False)
    out(emit, 'windSock', solid=mb)


def build_heliport(emit):
    deck(emit)
    deck(emit, far=True)
    cabinet(emit)
    mast(emit)
