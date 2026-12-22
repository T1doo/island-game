"""The tea bushes of the tea hill in the east: clipped rows that follow the terraces, in lengths of 1.2 m that run into one
another (along X). teaRowA and teaRowB are the same work with other twigs, so that no two lengths side by side look alike.

A clipped row is a table of leaves on a few crooked stems: twigs with leaves (cell 0 of leaves2.webp) stand close all over
the outside, those on the sides look outwards, those on top stand up to one height. The inside is filled with darker twigs.
Three models each, picked by distance in src/world/TeaHill.ts; the bright new shoots on top are put on there as well,
because they are picked and grow again.
"""
import math
import random

import numpy as np
from forest_trees import Spray, leafage, perp_to
from kit import MB, UP, hexc, mix, norm, shade, tube, v3

LONG, WIDE, HIGH = 1.2, 0.47, 0.72        # length, half the width, height of the clipped table
LO, HI, DARK = hexc('#6d9660'), hexc('#c0d886'), hexc('#2f4a33')


def rim(t):
    """Across the row: t = 0 at the foot of one side, 0.5 in the middle of the top, 1 at the other foot. Point and way out."""
    a = math.pi * t
    c, s = math.cos(a), math.sin(a)
    e = 0.62                                                                  # flat on top, upright at the sides
    z, y = WIDE * math.copysign(abs(c) ** e, c), HIGH * 0.12 + HIGH * 0.88 * abs(s) ** e
    return z, y, norm(v3(0, 0.35 + 1.1 * s, 1.15 * c))


def row(emit, name, seed):
    for lod, (count, size, rows, fill) in enumerate([(104, 0.36, 3, 26), (38, 0.5, 2, 8), (13, 0.86, 2, 3)]):
        rng = random.Random(seed)
        leaf, wood, sprays = MB(), MB(), []
        across = [7, 5, 3][lod]
        for k in range(count):
            t = (k % across + 0.5) / across + rng.uniform(-0.3, 0.3) / across
            x = ((k // across + 0.5) / math.ceil(count / across) - 0.5) * LONG + rng.uniform(-0.07, 0.07)
            z, y, out = rim(min(0.985, max(0.015, t)))
            up = max(0.0, 1 - abs(t - 0.5) * 2.6)
            d = norm(out + UP * (0.5 + 0.7 * up) + v3(rng.gauss(0, 0.3), 0, rng.gauss(0, 0.16)))
            s = size * rng.uniform(0.85, 1.15)
            p = v3(x, y, z) - d * s * 0.74
            p[1] = max(p[1], 0.03)
            sprays.append(Spray(p, d, perp_to(d, norm(out + UP * 0.4 + v3(rng.gauss(0, 0.35), 0, rng.gauss(0, 0.3)))), s, 0, norm(out + UP * 0.35), rng.random(), 0.0, rng.uniform(-1, 1)))
        for k in range(fill):                                                 # what one sees between them
            x = ((k + 0.5) / fill - 0.5) * LONG
            a = rng.uniform(0, 2 * math.pi)
            sprays.append(Spray(v3(x, 0.05, rng.uniform(-0.2, 0.2)), norm(v3(math.cos(a) * 0.4, 1, math.sin(a) * 0.4)), norm(v3(math.sin(a), 0.1, -math.cos(a))), size * 1.35, 0, UP * 0.6 + v3(0, 0, 0.1), rng.random(), 0.0, -0.8))
        leafage(leaf, sprays, LO, HI, DARK, rows, v3(0, 0.1, 0), np.array([1.4, 0.8, 0.6]), wind=0.16)
        emit(name, 'leaf', lod, leaf)
        if lod == 0:
            for k in range(3):
                x = (k - 1) * 0.4 + rng.uniform(-0.06, 0.06)
                for j in range(3):
                    a = rng.uniform(0, 2 * math.pi)
                    foot, tip = v3(x, -0.12, rng.uniform(-0.03, 0.03)), v3(x + math.cos(a) * 0.2, 0.42, math.sin(a) * 0.24)
                    pts = [foot, foot + v3(math.cos(a) * 0.03, 0.18, math.sin(a) * 0.03), (foot + tip) / 2 + v3(math.cos(a) * 0.05, 0.05, math.sin(a) * 0.05), tip]
                    tone = [shade(mix(hexc('#5b4a3a'), hexc('#7a6650'), rng.random()), 0.45 + 0.12 * i) for i in range(4)]
                    tube(wood, pts, [0.017, 0.014, 0.011, 0.007], 5, tone, [(0, 0)] * 4)
            emit(name, 'solid', 0, wood)


def build_tea(emit):
    row(emit, 'teaRowA', 71)
    row(emit, 'teaRowB', 173)
