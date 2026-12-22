"""Things that stand all over the island and along its harbours: the tents, the old
pier with its houses, the landing on the lagoon, dressed stone for terraces and quays. Exported as
public/models/harbor.glb (see build_scenery.py). Part kinds are listed in scenery_beach.py.
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rock, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, out
from scenery_props import bind
from scenery_lagoon import dock
from scenery_pier import fish_house, pier
from scenery_tent import tent
from scenery_wind import wind_pavilion
from scenery_tower import beam
from skit import DARK, IRON, PAINT_WHITE, ROPE, STONE, WARM, WHITE, lathe, rope, sheet, sphere, torus

STAIN = (0.56, 0.47, 0.41)


def prism(mb, poly, z, col, bevel=0.0, M=None, at=(0, 0, 0), grain_x=True):
    """A flat piece cut to the outline `poly` ((x, y), anticlockwise), from -z to z, its edges taken off by `bevel`."""
    from kit import grain_offset
    P = [np.array(p, dtype=float) for p in poly]
    n = len(P)
    at = np.array(at, dtype=float)
    ga, gl = grain_offset(at + v3(P[0][0], P[0][1], 0))
    mid = sum(P) / n

    def inner(i, d):
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]
        e0, e1 = (b - a) / np.linalg.norm(b - a), (c - b) / np.linalg.norm(c - b)
        n0, n1 = np.array([-e0[1], e0[0]]), np.array([-e1[1], e1[0]])
        m = n0 + n1
        return b + m * d / max(0.3, float(np.dot(m, n0)))

    def put(q, zz, nrm, c):
        p, nn = v3(q[0], q[1], zz), np.array(nrm, dtype=float)
        if M is not None:
            p, nn = M @ p, M @ nn
        g = (ga + q[1], gl + q[0]) if grain_x else (ga + q[0], gl + q[1])
        return mb.add(at + p, nn, c, (0, 0), (0, 0), g, True)
    for s in (1, -1):
        ids = [put(inner(i, bevel), s * z, (0, 0, s), col) for i in range(n)]
        c = put(mid, s * z, (0, 0, s), col)
        for i in range(n):
            j = (i + 1) % n
            mb.tri(*((c, ids[i], ids[j]) if s > 0 else (c, ids[j], ids[i])))
        if bevel:
            for i in range(n):
                j = (i + 1) % n
                e = (P[j] - P[i]) / np.linalg.norm(P[j] - P[i])
                nr = norm(v3(e[1], -e[0], s))
                q = [put(inner(i, bevel), s * z, nr, shade(col, 1.12)), put(P[i], s * (z - bevel), nr, shade(col, 1.12)), put(P[j], s * (z - bevel), nr, shade(col, 1.12)), put(inner(j, bevel), s * z, nr, shade(col, 1.12))]
                mb.quad(*(q if s > 0 else q[::-1]))
    for i in range(n):
        j = (i + 1) % n
        e = (P[j] - P[i]) / np.linalg.norm(P[j] - P[i])
        nr = (e[1], -e[0], 0)
        q = [put(P[i], -(z - bevel), nr, shade(col, 0.85)), put(P[j], -(z - bevel), nr, shade(col, 0.85)), put(P[j], z - bevel, nr, shade(col, 0.85)), put(P[i], z - bevel, nr, shade(col, 0.85))]
        mb.quad(*q)


# ------------------------------------------------------------------ fingerposts
POST_TOP = 3.12


def step_stones(emit):
    """Flat field stones to walk on, about 0.6 m across, about 0.1 m thick above the ground plane."""
    for name, seed, w, d in (('stepStoneA', 5, 0.34, 0.27), ('stepStoneB', 11, 0.3, 0.3)):
        emit(name, 'rock', 0, rock(random.Random(seed), (w, 0.12, d), 3, 9, 0.16, tuple(0.95 * c for c in STONE)), **HARD)


def build_harbor(emit):
    step_stones(emit)
    tent(emit)
    pier(emit)
    fish_house(emit)
    dock(emit)
    wind_pavilion(emit)
