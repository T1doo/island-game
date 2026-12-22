"""Soft and rounded shapes for the beach and climbing models (tools/blender/shore_*.py), on top of kit.py and skit.py."""
import math

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_axis, rot_x, rot_y, rot_z, shade, tube, v3  # noqa: F401
from skit import rope, sheet, sphere, torus  # noqa: F401

ALU = hexc('#b9bec2')
STEEL = hexc('#8b9196')
BLACK = hexc('#22252a')
CREAM = hexc('#efe6d2')


def spow(x, p):
    return math.copysign(abs(x) ** p, x)


def soft(mb, c, half, col, e=(0.35, 0.45), seg=(18, 10), M=None, bulge=None, seam=None, pucker=0.0):
    """Superellipsoid: a cushion, a bag, a pebble. e = (roundness from above, roundness from the side), 1 is an ellipsoid and
    0.2 nearly a box. bulge(d) scales the point in direction d. seam: colour of the piping round the middle."""
    c = np.array(c, dtype=float)
    n, m = seg
    rows = []

    def at(u, v):
        cu, su, cv, sv = math.cos(u), math.sin(u), math.cos(v), math.sin(v)
        p = v3(spow(cv, e[1]) * spow(cu, e[0]), spow(sv, e[1]), spow(cv, e[1]) * spow(su, e[0]))
        nn = v3(spow(cv, 2 - e[1]) * spow(cu, 2 - e[0]) / half[0], spow(sv, 2 - e[1]) / half[1], spow(cv, 2 - e[1]) * spow(su, 2 - e[0]) / half[2])
        if bulge:
            p = p * bulge(p)
        if pucker:                                                    # a button pressed into the middle
            p = v3(p[0], p[1] * (1 - pucker * math.exp(-14 * (p[0] ** 2 + p[2] ** 2))), p[2])
        return p * np.array(half), norm(nn)
    for j in range(m + 1):
        v = -math.pi / 2 + math.pi * j / m
        row = []
        for i in range(n):
            p, nn = at(math.tau * i / n, v)
            if M is not None:
                p, nn = M @ p, M @ nn
            cc = col(p, nn) if callable(col) else col
            row.append(mb.add(c + p, nn, shade(cc, 0.78 + 0.22 * (nn[1] * 0.5 + 0.5)), (-1, 0)))
        rows.append(row)
    for j in range(m):
        for i in range(n):
            k = (i + 1) % n
            mb.quad(rows[j][i], rows[j + 1][i], rows[j + 1][k], rows[j][k])
    if seam:
        pts = []
        for i in range(n * 2 + 1):
            p, _ = at(math.tau * i / (n * 2), 0)
            pts.append(c + (M @ p if M is not None else p) * 1.004)
        tube(mb, pts, [min(half) * 0.07 + 0.003] * len(pts), 5, [seam] * len(pts), [(0, 0)] * len(pts), cap=False)


def pipe(mb, pts, r, col, sides=8, bend=0.0, steps=4, cap=True):
    """Bent metal tube or rope through points; `bend` rounds the corners with that radius."""
    pts = [np.array(p, dtype=float) for p in pts]
    if bend > 0:
        out = [pts[0]]
        for a, b, c in zip(pts, pts[1:], pts[2:]):
            la, lc = np.linalg.norm(a - b), np.linalg.norm(c - b)
            d = min(bend, la * 0.45, lc * 0.45)
            p, q = b + (a - b) / la * d, b + (c - b) / lc * d
            for i in range(steps + 1):
                t = i / steps
                out.append(p * (1 - t) ** 2 + b * 2 * t * (1 - t) + q * t * t)
        out.append(pts[-1])
        pts = out
    tube(mb, pts, [r] * len(pts), sides, [col] * len(pts), [(0, 0)] * len(pts), cap=cap)
    return pts


def disc(mb, c, r, col, sides=16, n=UP, ring=None):
    """Flat round cap; ring: (inner radius share, colour) draws a coloured rim."""
    c, n = np.array(c, dtype=float), norm(np.array(n, dtype=float))
    a = norm(np.cross(n, v3(1, 0, 0) if abs(n[0]) < 0.9 else v3(0, 0, 1)))
    b = np.cross(n, a)
    rad = lambda k, q, cc: [mb.add(c + (a * math.cos(math.tau * i / sides) + b * math.sin(math.tau * i / sides)) * q, n, cc, (-1, 0)) for i in range(sides)]
    inner = r * ring[0] if ring else r
    I = rad(0, inner, col)
    m = mb.add(c, n, col, (-1, 0))
    for i in range(sides):
        mb.tri(m, I[i], I[(i + 1) % sides])
    if ring:
        A, B = rad(0, inner, ring[1]), rad(0, r, ring[1])
        for i in range(sides):
            mb.quad(A[i], B[i], B[(i + 1) % sides], A[(i + 1) % sides])


def coil(mb, c, R, r, turns, col, M=None, stripe=None, seg=20, thick=0.05, sides=5):
    """A coiled rope: turns that wander over each other."""
    pts, cols = [], []
    for i in range(turns * seg + 1):
        a = math.tau * i / seg
        t = i / (turns * seg)
        rr = R + thick * math.sin(a * 0.37 + t * 9)
        p = v3(math.cos(a) * rr, thick * math.sin(a * 0.61 + 1.3) + r * 0.6 * math.sin(t * 17), math.sin(a) * rr)
        pts.append(np.array(c, dtype=float) + (M @ p if M is not None else p))
        cols.append(stripe if stripe and i % 5 == 0 else shade(col, 0.88 + 0.16 * (i % 2)))
    tube(mb, pts, [r] * len(pts), sides, cols, [(0, 0)] * len(pts))


def plate(mb, pts, thick, col, side=None):
    """Flat polygon in the xy plane (counter-clockwise from +z), `thick` deep, centred on z = 0; returns nothing."""
    h = thick / 2
    c = np.mean(np.array(pts, dtype=float), axis=0)
    for s in (1, -1):
        ids = [mb.add(v3(p[0], p[1], s * h), v3(0, 0, s), col, (-1, 0)) for p in pts]
        m = mb.add(v3(c[0], c[1], s * h), v3(0, 0, s), col, (-1, 0))
        for i in range(len(pts)):
            j = (i + 1) % len(pts)
            mb.tri(m, ids[i], ids[j]) if s > 0 else mb.tri(m, ids[j], ids[i])
    for i in range(len(pts)):
        a, b = pts[i], pts[(i + 1) % len(pts)]
        n = norm(v3(b[1] - a[1], a[0] - b[0], 0))
        q = [mb.add(v3(p[0], p[1], z), n, side or shade(col, 0.8), (-1, 0)) for p, z in ((a, h), (a, -h), (b, -h), (b, h))]
        mb.quad(*q)


def moved(mb, src, t, M=None):
    mb.merge(src, M=M, t=np.array(t, dtype=float))
