"""Round the plunge pool under the mountain's waterfall: the swing's rope and creepers for the cliff. Part of forest.glb. The tree and
the bathing deck are in wood_pool.py, the jumping rock in stonework.py; places and measures in src/world/Pool.ts."""
import math
import random

import numpy as np
from forest_banyan import card
from kit import MB, cylinder, hexc, mix, norm, shade, tube, v3
from scenery_beach import out
from skit import ROPE, torus

BARK = hexc('#b8a892')
#: the rope hangs from here in the tree's own space (+Z is the way one swings)
KNOT = v3(0.0, 6.3, 7.2)
#: hands on the rope, metres below the knot
HOLD = 5.28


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


def creeper(emit, name, seed, half, length, strands):
    """Hangs down a wall behind it (the wall at -Z): origin at the top."""
    for lod in (0, 1):
        rng, leaf, stems = random.Random(seed), MB(), MB()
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
                tube(stems, [v3(x, 0.2, 0.05), v3(x + 0.05, -L * 0.5, 0.1), v3(x, -L * 0.96, 0.12)], [0.02, 0.014, 0.006], 4, [hexc('#6a5a3c')] * 3, [(0, 0)] * 3)
        emit(name, 'leaf', lod, leaf); emit(name, 'solid', lod, stems)


def build_pool(emit):
    swing_rope(emit)
    creeper(emit, 'creeperA', 5, 1.7, 6.4, 13)
    creeper(emit, 'creeperB', 9, 1.1, 3.8, 9)
