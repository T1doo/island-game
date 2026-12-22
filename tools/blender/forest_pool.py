"""Round the plunge pool under the mountain's waterfall: the leaning tree with its rope swing, the deck to start from, the rock to jump
from and creepers for the cliff. Part of forest.glb. Places and measures are repeated in src/world/Pool.ts."""
import math
import random

import numpy as np
from forest_banyan import crown, smooth
from forest_plants import limb
from forest_banyan import card
from kit import MB, UP, box, cylinder, fnoise, hexc, mix, norm, shade, tube, v3
from scenery_beach import out
from skit import DARK, ROPE, WARM, torus

BARK = hexc('#b8a892')
#: the rope hangs from here in the tree's own space (+Z is the way one swings)
KNOT = v3(0.0, 6.3, 7.2)
#: hands on the rope, metres below the knot
HOLD = 5.28


def tree(emit):
    for lod in (0, 1):
        rng = random.Random(41)
        bark, leaf, core, tie = MB(), MB(), MB(), MB()
        raw = [v3(-1.72, -2.2, -0.2), v3(-1.75, -0.3, -0.05), v3(-1.76, 0.5, 0.1), v3(-1.72, 1.9, 0.6), v3(-1.5, 3.7, 1.7), v3(-1.0, 5.3, 3.4), v3(-0.42, 6.2, 5.3), v3(0.0, 6.52, 7.2), v3(0.35, 6.75, 8.9)]
        rad = [0.62, 0.6, 0.47, 0.4, 0.34, 0.29, 0.23, 0.17, 0.1]
        pts, radii = smooth(raw, rad, 4 if lod == 0 else 1)
        n = len(pts)
        tube(bark, pts, radii, 12 if lod == 0 else 6, [shade(BARK, 0.74 + 0.3 * i / n) for i in range(n)], [(0.05 * (i / n) ** 2, 0.0) for i in range(n)], cap=True)
        if lod == 0:                                       # roots that hold it on the slope
            for k in range(6):
                a = 0.4 + k * math.tau / 6
                d = v3(math.cos(a), 0, math.sin(a))
                q = [v3(-1.75, 0.55, 0.1) + d * 0.3, v3(-1.75, 0.12, 0) + d * 0.75, v3(-1.75, -0.35, 0) + d * 1.5, v3(-1.75, -1.0, 0) + d * 2.1]
                p, r = smooth(q, [0.2, 0.17, 0.12, 0.05], 3)
                tube(bark, p, r, 7, [shade(BARK, 0.8)] * len(p), [(0, 0)] * len(p), cap=True)
        arms = [(v3(-1.55, 3.4, 1.5), v3(-3.1, 7.4, -0.4), (2.5, 1.7, 2.4), 0.2), (v3(-1.1, 5.0, 3.1), v3(1.6, 8.3, 3.6), (2.3, 1.5, 2.2), 0.17), (v3(-1.3, 4.5, 2.5), v3(-2.7, 8.4, 4.4), (2.2, 1.5, 2.1), 0.17), (v3(0.1, 6.6, 7.7), v3(0.7, 7.9, 9.4), (1.9, 1.2, 1.8), 0.1)]
        for i, (a, c, r3, r) in enumerate(arms):
            limb(bark, rng, a, c - UP * r3[1] * 0.3, r, r * 0.4, 8 if lod == 0 else 4, BARK, 0.1, 0.3, 0.08, 5 if lod == 0 else 2)
            if lod == 0:
                for k in range(4):
                    t = k * math.tau / 4 + rng.uniform(-0.4, 0.4)
                    limb(bark, rng, c - UP * r3[1] * 0.35, c + v3(math.cos(t) * r3[0] * 0.7, rng.uniform(-0.2, 0.4), math.sin(t) * r3[2] * 0.7), r * 0.4, 0.02, 5, BARK, 0.3, 0.5, 0.08, 3)
            crown(leaf, core, rng, c, r3, 1.0 if lod == 0 else 1.7, int((118 if lod == 0 else 30) * r3[0] / 2.2), rng.random())
        if lod == 0:
            for k in range(7):                             # the turns of rope round the limb
                torus(tie, tuple(KNOT + v3(0, 0.22, -0.09 + 0.03 * k)), 0.185, 0.017, shade(ROPE, 0.9 + 0.1 * (k % 2)), 16, 5)
        emit('poolTree', 'bark', lod, bark); emit('poolTree', 'leaf', lod, leaf)          # (the cores stay out: from below they showed as black balls)
        if lod == 0:
            out(emit, 'poolTreeTie', solid=tie)


def swing_rope(emit):
    """Hangs from its origin: 5.9 m with knots to hold on to and a worn, frayed end."""
    mb, n, L = MB(), 44, HOLD + 0.62
    for s in range(3):                                     # three strands laid round one another
        pts = [v3(0.0105 * math.cos(s * math.tau / 3 + i * 1.3), -L * i / n, 0.0105 * math.sin(s * math.tau / 3 + i * 1.3)) for i in range(n + 1)]
        tube(mb, pts, [0.0125] * (n + 1), 5, [shade(ROPE, 0.86 + 0.16 * ((i + s) % 3) / 2) for i in range(n + 1)], [(0, 0)] * (n + 1))
    for y in (HOLD - 0.34, HOLD + 0.2, L - 0.1):           # knots
        for k in range(3):
            torus(mb, (0.004 * (k - 1), -y - 0.018 * (k - 1), 0), 0.026, 0.017, shade(ROPE, 0.95 - 0.08 * k), 10, 6)
    rng = random.Random(3)
    for k in range(14):
        a = k * 2.4
        cylinder(mb, v3(0, -L + 0.02, 0), v3(0.035 * math.cos(a), -L - rng.uniform(0.06, 0.13), 0.035 * math.sin(a)), 0.004, 0.002, 4, shade(ROPE, rng.uniform(0.9, 1.15)), cap=False)
    out(emit, 'poolRope', solid=mb)


def deck(emit):
    """Planks from the foot of the tree out over the bank: 1.9 m wide, z 0.7 to 3.78, top at y = 0.45, one step up at the back."""
    planks, solid = MB(), MB()
    rng = random.Random(8)
    for k in range(15):
        z = 0.8 + 0.205 * k
        box(planks, v3(rng.uniform(-0.03, 0.03), 0.42, z), (0.97 + rng.uniform(-0.03, 0.05), 0.03, 0.096), shade(WARM, 0.88 + 0.2 * rng.random()))
    for x in (-0.75, 0.75):
        cylinder(planks, v3(x, 0.33, 0.55), v3(x, 0.33, 3.8), 0.065, 0.06, 9, DARK)
        for z in (0.9, 2.3, 3.6):
            cylinder(planks, v3(x, -3.2, z), v3(x, 0.34, z), 0.075, 0.066, 9, shade(DARK, 0.95))
        cylinder(planks, v3(x, -1.1, 2.3), v3(x, 0.3, 3.55), 0.04, 0.04, 7, DARK)
    for z in (0.32,):
        box(planks, v3(0, 0.2, z), (0.8, 0.035, 0.17), shade(WARM, 0.95))
        for x in (-0.55, 0.55):
            cylinder(planks, v3(x, -0.6, z), v3(x, 0.18, z), 0.05, 0.05, 8, DARK)
    # a post at the corner with a peg, where the rope waits
    cylinder(planks, v3(0.88, -1.5, 3.65), v3(0.88, 1.76, 3.65), 0.06, 0.052, 10, DARK)
    cylinder(solid, v3(0.88, 1.52, 3.65), v3(0.68, 1.6, 3.65), 0.016, 0.014, 8, hexc('#c08a4c'))
    for k in range(4):
        torus(solid, (0.88, 1.15 + 0.034 * k, 3.65), 0.063, 0.017, shade(ROPE, 0.9 + 0.1 * (k % 2)), 14, 5)
    out(emit, 'poolDeck', tri_planks=planks, solid=solid)


def block(mb, c, half, turn, seed, flat=1.0, n=(30, 18), rough=0.16):
    """A weathered block of stone: a rounded box, rough at the sides and nearly level on top."""
    c, off = np.array(c, float), v3(seed * 7.3, seed * 3.1, seed * 5.7)
    cs, sn = math.cos(turn), math.sin(turn)
    rows = []
    for j in range(n[1] + 1):
        ph = math.pi * j / n[1]
        row = []
        for i in range(n[0]):
            th = math.tau * i / n[0]
            d = v3(math.sin(ph) * math.cos(th), math.cos(ph), math.sin(ph) * math.sin(th))
            r = (abs(d[0]) ** 5 + abs(d[1]) ** 5 + abs(d[2]) ** 5) ** (-1 / 5)
            q = d * r
            up = max(0.0, q[1]) ** 6 * flat
            bump = fnoise(q * 1.1 + off, 1.0, 4) * rough + fnoise(q * 3.4 + off, 1.0, 3) * rough * 0.4
            q = q * (1 + bump * (1 - 0.93 * up))
            q = v3(q[0] * half[0], q[1] * half[1], q[2] * half[2])
            q = v3(q[0] * cs + q[2] * sn, q[1], -q[0] * sn + q[2] * cs) + c
            moss = max(0.0, min(1.0, (fnoise(q * 0.9 + 9, 1.0, 3) + 0.12) * 2.4)) * (0.25 + 0.75 * up) * (0.35 if up > 0.7 and flat > 0.9 else 1)
            wet = max(0.0, min(1.0, (q[1] + 4.0) / 1.6))              # dark and slick near the water, 4.65 m under the top
            col = shade(mix(hexc('#9a8a74'), hexc('#c9b89c'), 0.5 + 0.5 * fnoise(q * 1.7 + off, 1.0, 3)), (0.46 + 0.5 * wet) * (0.95 + 0.4 * bump / max(rough, 0.01) * 0.3))
            col = mix(col, hexc('#5f7a34'), 0.75 * moss * wet)
            row.append(mb.add(q, d, col, (0, 0), (0, 0)))
        rows.append(row)
    for j in range(n[1]):
        for i in range(n[0]):
            k = (i + 1) % n[0]
            mb.f.append((rows[j][i], rows[j][k], rows[j + 1][k], rows[j + 1][i]))


def jump_rock(emit):
    """Origin in the middle of the level top; +Z towards the water, steps down behind it, the foot 6.5 m below."""
    mb = MB()
    block(mb, (0, -0.8, 0.0), (1.35, 0.8, 1.4), 0.1, 1, n=(40, 22), rough=0.13)
    block(mb, (-0.15, -2.6, -0.15), (1.85, 1.45, 1.75), 0.5, 2, 0.5, rough=0.2)
    block(mb, (0.25, -4.9, 0.1), (2.3, 1.9, 2.1), -0.3, 3, 0.4, rough=0.2)
    block(mb, (1.75, -4.6, 0.9), (1.1, 1.25, 1.2), 0.7, 4, 0.5, (24, 14), 0.22)
    block(mb, (-1.7, -4.3, 1.1), (0.95, 1.0, 1.0), 0.2, 5, 0.5, (24, 14), 0.22)
    for k in range(5):
        y = -0.4 * (k + 1)
        block(mb, (0.12 * (-1) ** k, y - 0.7, -1.62 - 0.56 * k), (0.92 + 0.05 * (k % 2), 0.7, 0.62), 0.12 * (-1) ** k, 6 + k, n=(26, 14), rough=0.12)
    emit('jumpRock', 'rock', 0, mb, custom_normals=False, sharp_angle=50)


def creeper(emit, name, seed, half, length, strands):
    """Hangs down a wall behind it (the wall at -Z): origin at the top."""
    for lod in (0, 1):
        rng, leaf, core = random.Random(seed), MB(), MB()
        for s in range(strands if lod == 0 else strands // 2):
            x = -half + 2 * half * (s + 0.5) / (strands if lod == 0 else strands // 2) + rng.uniform(-0.15, 0.15)
            L, y, w, ph = length * rng.uniform(0.45, 1.0) * (1 - 0.35 * abs(x / half) ** 2), 0.25, 0.0, rng.random()
            size = 0.62 if lod == 0 else 1.05
            while y > -L:
                t = -y / L
                x += rng.uniform(-0.09, 0.09)
                sz = size * (1.12 - 0.45 * max(0, t)) * rng.uniform(0.85, 1.15)
                stem = norm(v3(rng.uniform(-0.5, 0.5), -1, rng.uniform(0.02, 0.3)))
                face = norm(v3(rng.uniform(-0.45, 0.45), 0.35, 1))
                face = norm(face - stem * float(np.dot(face, stem)))
                col = shade(mix(hexc('#8db06c'), hexc('#e2f2b8'), rng.random() * 0.7 + 0.3 * t), rng.uniform(0.82, 1.08))
                card(leaf, v3(x, y, 0.1 + 0.16 * rng.random()), stem, face, sz, col, rng.choice([0, 0, 2]), (0.05 + 0.4 * max(0, t), ph), rng.random() < 0.5, v3(0, 0, 1))
                y -= sz * (0.5 if lod == 0 else 0.62)
            if lod == 0:
                tube(core, [v3(x, 0.2, 0.05), v3(x + 0.05, -L * 0.5, 0.1), v3(x, -L * 0.96, 0.12)], [0.02, 0.014, 0.006], 4, [hexc('#6a5a3c')] * 3, [(0, 0)] * 3)
        emit(name, 'leaf', lod, leaf); emit(name, 'solid', lod, core)


def build_pool(emit):
    tree(emit)
    swing_rope(emit)
    deck(emit)
    jump_rock(emit)
    creeper(emit, 'creeperA', 5, 1.7, 6.4, 13)
    creeper(emit, 'creeperB', 9, 1.1, 3.8, 9)
