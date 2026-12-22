"""Things that stand all over the island and along its harbours: the fingerposts at the junctions of the paths, the old
pier with its houses, the landing on the lagoon, dressed stone for terraces and quays. Exported as
public/models/harbor.glb (see build_scenery.py). Part kinds are listed in scenery_beach.py.
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import out
from scenery_props import bind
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


def finger_post(emit):
    """The post of a signpost, 3.1 m to the eaves of its little roof, on a footing of dressed stone. The boards are a
    model of their own (`fingerBoard`), let into the post at any height: src/world/Signposts.ts."""
    wood, solid, paint = MB(), MB(), MB()
    rng = random.Random(5)
    # two courses of dressed stone and a sloping cap
    for k, (h, y0, y1) in enumerate(((0.25, -0.5, 0.13), (0.195, 0.13, 0.3))):
        for sx in (-1, 1):
            for sz in (-1, 1):
                a, b = (h * rng.uniform(0.9, 1.1), h * 2 - 0) if k else (h * rng.uniform(0.85, 1.15), h * 2)
                box(solid, v3(sx * h / 2, (y0 + y1) / 2, sz * h / 2), (h / 2 - 0.004, (y1 - y0) / 2 - 0.003, h / 2 - 0.004), shade(STONE, rng.uniform(0.82, 1.08)), ch=0.012)
    for h, y0, y1 in ((0.17, 0.29, 0.35), (0.125, 0.35, 0.4)):
        box(solid, v3(0, (y0 + y1) / 2, 0), (h, (y1 - y0) / 2, h), shade(STONE, 1.08), ch=0.025)
    # the post: squared, its corners taken off between two stops, pegged and banded
    box(wood, v3(0, 0.52, 0), (0.078, 0.22, 0.078), DARK, ch=0.008)
    lathe(wood, [(0.092, 0.72), (0.083, 0.78), (0.083, 1.62), (0.092, 1.68)], 8, DARK, M=rot_y(math.pi / 8))
    box(wood, v3(0, 2.39, 0), (0.078, 0.73, 0.078), DARK, ch=0.008)
    for y in (0.76, 1.65):
        box(wood, v3(0, y, 0), (0.088, 0.02, 0.088), shade(DARK, 1.3), ch=0.006)
    for y in (0.47, 1.74):
        box(solid, v3(0, y, 0), (0.0815, 0.018, 0.0815), IRON, ch=0.003)
        for a in range(4):
            sphere(solid, rot_y(a * math.pi / 2) @ v3(0, 0, 0.083) + UP * y, 0.012, shade(IRON, 1.3), 5)
    # brackets, wall plate and a small hipped roof of shingles with a turned finial
    for a in range(4):
        M = rot_y(a * math.pi / 2)
        beam(wood, M @ v3(0, POST_TOP - 0.24, 0.07), M @ v3(0, POST_TOP - 0.03, 0.25), 0.02, 0.022, shade(DARK, 1.15))
        box(wood, M @ v3(0, POST_TOP, 0.24) , (0.29, 0.022, 0.024), shade(DARK, 1.2), M=M)
        rows, half, rise = 4, 0.38, 0.3
        for k in range(rows):
            t0, t1 = k / rows, (k + 1.35) / rows
            t1 = min(t1, 1.0)
            r0, r1 = half * (1 - t0), half * (1 - t1)
            y0, y1 = POST_TOP + 0.03 + rise * t0 + 0.024, POST_TOP + 0.03 + rise * t1 + 0.004
            m = max(1, round(r0 * 2 / 0.13))
            for i in range(m):
                f = rng.uniform(0.78, 1.08)
                xa, xb = -1 + 2 * i / m, -1 + 2 * (i + 1) / m
                q = [M @ v3(xa * r0 + 0.003, y0, r0), M @ v3(xb * r0 - 0.003, y0, r0), M @ v3(xb * r1, y1, r1), M @ v3(xa * r1, y1, r1)]
                nn = norm(np.cross(q[1] - q[0], q[2] - q[0]))
                from kit import grain_offset
                ga, gl = grain_offset(q[0] + v3(i, k, a))
                c = shade((0.78, 0.6, 0.48), f)
                ids = [wood.add(p, nn, c, g=(ga + 0.1 * (j in (1, 2)), gl + 0.12 * (j > 1)), fix=True) for j, p in enumerate(q)]
                wood.quad(*ids)
                lo = [wood.add(q[j] - UP * 0.02, M @ v3(0, 0, 1), shade(c, 0.7), g=(ga + 0.1 * j, gl), fix=True) for j in (0, 1)]
                hi = [wood.add(q[j], M @ v3(0, 0, 1), shade(c, 0.7), g=(ga + 0.1 * j, gl + 0.02), fix=True) for j in (0, 1)]
                wood.quad(lo[0], lo[1], hi[1], hi[0])
        q = [M @ v3(-half, POST_TOP + 0.032, half), M @ v3(half, POST_TOP + 0.032, half), v3(0, POST_TOP + 0.05, 0)]
        ids = [wood.add(p, -UP, shade(DARK, 0.8), g=(12 + p[0], p[2]), fix=True) for p in q]
        wood.tri(ids[1], ids[0], ids[2])
    lathe(solid, [(0.055, 0.0), (0.05, 0.03), (0.022, 0.05), (0.036, 0.085), (0.04, 0.115), (0.024, 0.15), (0.008, 0.2), (0.0, 0.22)], 10, hexc('#b8843a'), at=(0, POST_TOP + 0.3, 0))
    out(emit, 'fingerPost', tri_planks=wood, solid=solid, paint=paint)


def finger_board(emit):
    """One arm of a signpost, let into the post at the origin and pointing along +X. The game writes on both faces:
    x 0.16 .. 0.98, y -0.1 .. 0.1, z = ±0.0205."""
    wood, paint, solid = MB(), MB(), MB()
    h = 0.12
    prism(wood, [(0.05, -h * 0.72), (0.12, -h), (1.03, -h), (1.03, h), (0.12, h), (0.05, h * 0.72)], 0.02, STAIN, 0.007)
    prism(paint, [(1.032, -h), (1.075, -h), (1.225, 0), (1.075, h), (1.032, h)], 0.02, PAINT_WHITE, 0.007)
    for s in (-1, 1):                                                             # a painted line along both edges
        for y in (-h + 0.016, h - 0.016):
            box(paint, v3(0.585, y, s * 0.0203), (0.42, 0.0028, 0.0006), shade(PAINT_WHITE, 0.95), ch=0)
        for y in (-0.055, 0.055):
            sphere(solid, v3(0.115, y, s * 0.021), 0.009, shade(IRON, 1.3), 5)
    beam(solid, v3(0.07, -0.125, 0), v3(0.34, -0.125, 0), 0.007, 0.005, IRON, ch=0)      # iron strap under the arm
    out(emit, 'fingerBoard', tri_planks=wood, paint=paint, solid=solid)


def build_harbor(emit):
    finger_post(emit)
    finger_board(emit)
