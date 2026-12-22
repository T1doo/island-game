"""Thatched roofs for the villa toolkit: reed laid in thick courses with ragged ends, over bamboo and round timbers.

The planes themselves are `Villa.slope` with `fringe=True`; here are the shapes put together from them.
"""
import math

import numpy as np

REED = dict(mat='thatch', under='bamboo', course=0.62, lip=0.085, thick=0.26, fringe=True, timber='larch')


def ridge_roll(v, p0, p1, r=0.26, bands=1.1):
    """Bound roll of reed over the line where two planes meet (points on the underside of the roof)."""
    a, b = np.array(p0, float), np.array(p1, float)
    d = b - a
    L = np.linalg.norm(d)
    d /= L
    side = np.cross((0, 1, 0), d)
    side /= np.linalg.norm(side)
    up = np.cross(d, side)
    a, b = a + up * 0.27, b + up * 0.27
    angles = [math.radians(q) for q in (-28, 10, 50, 90, 130, 170, 208)]

    def ring(c, q):
        return [tuple(c + side * math.cos(t) * q * 1.25 + up * math.sin(t) * q) for t in angles]

    def shellof(c0, c1, q, mat):
        for i, (m, n) in enumerate(zip(zip(ring(c0, q), ring(c1, q)), list(zip(ring(c0, q), ring(c1, q)))[1:])):
            t = (angles[i] + angles[i + 1]) / 2
            v.trim.poly([m[0], n[0], n[1], m[1]], mat, normal=tuple(side * math.cos(t) + up * math.sin(t)), rot=True)
    shellof(a - d * 0.12, b + d * 0.12, r, 'thatch')
    for c, s in ((a - d * 0.12, -1), (b + d * 0.12, 1)):                    # ends of the roll
        v.trim.poly(ring(c, r), 'thatch', normal=tuple(d * s))
    n = max(1, round(L / bands))
    for i in range(n + 1):
        c = a + d * L * i / n
        shellof(c - d * 0.035, c + d * 0.035, r + 0.018, 'rope')


def verge(v, p0, p1, out, thick=0.26, lip=0.085):
    """Closes the open end of a thatched plane: p0 (eave) to p1 (ridge) on its underside, `out` = horizontal (x, z) it faces."""
    a, b = np.array(p0, float), np.array(p1, float)
    d = (b - a) / np.linalg.norm(b - a)
    o = np.array([out[0], 0.0, out[1]])
    n = np.cross(o, d)
    n = n if n[1] > 0 else -n
    m = max(1, round(np.linalg.norm(b - a) / 0.62))
    for i in range(m):
        q0, q1 = a + (b - a) * i / m, a + (b - a) * (i + 1) / m
        v.trim.poly([q0 - n * 0.1, q1 - n * 0.1, q1 + n * thick, q0 + n * (thick + lip)], 'thatch', normal=tuple(o), rot=True)
    v.beam(a - n * 0.09 - o * 0.1, b - n * 0.09 - o * 0.1, 0.09, 0.16, 'larch', up=tuple(n))


def gable(v, cx, half, z0, z1, ridge_y, pitch, rafters=0.62, seed=1):
    """Two thatched planes over a ridge that runs along z: `half` = horizontal reach of each plane, heights on the underside."""
    ye = ridge_y - half * pitch
    v.slope((cx - half, ye, z0), (cx - half, ye, z1), (1, 0), pitch, run=half, rafters=rafters, seed=seed, **REED)
    v.slope((cx + half, ye, z1), (cx + half, ye, z0), (-1, 0), pitch, run=half, rafters=rafters, seed=seed + 1, **REED)
    for s in (-1, 1):
        for z, o in ((z0, -1), (z1, 1)):
            verge(v, (cx + s * half, ye, z), (cx, ridge_y, z), (0, o))
    ridge_roll(v, (cx, ridge_y, z0), (cx, ridge_y, z1))


def palapa(v, cx, cz, R, y, pitch, rafters=0.6, seed=1):
    """Eight thatched planes meeting in a point; R = distance from the centre to the middle of an eave, y = the underside there."""
    h = R * math.tan(math.pi / 8)
    top = y + R * pitch
    for k in range(8):
        a = k * math.pi / 4
        d, r = (math.sin(a), math.cos(a)), (math.cos(a), -math.sin(a))
        e0, e1 = ((cx + d[0] * R + r[0] * h * s, y, cz + d[1] * R + r[1] * h * s) for s in (-1, 1))
        v.slope(e0, e1, (-d[0], -d[1]), pitch, shape=[(0, 0), (2 * h, 0), (h, R)], rafters=rafters, seed=seed + k, collide=False, **REED)
        hip = (cx + (d[0] + r[0] * math.tan(math.pi / 8)) * R, y, cz + (d[1] + r[1] * math.tan(math.pi / 8)) * R)
        mid = tuple(hip[i] + ((cx, top, cz)[i] - hip[i]) * 0.9 for i in range(3))
        ridge_roll(v, hip, mid, r=0.13, bands=1.4)
        v.beam((hip[0], hip[1] - 0.1, hip[2]), (cx, top - 0.1, cz), 0.12, 0.18, 'larch')
    for (q0, y0, q1, y1) in ((1.15, -0.62, 0.62, 0.02), (0.68, -0.02, 0.0, 0.95)):       # cap of two reed skirts, and a finial
        for k in range(12):
            a, b, m = k * math.pi / 6, (k + 1) * math.pi / 6, (k + 0.5) * math.pi / 6
            P = lambda t, q, h: (cx + math.sin(t) * q, top + 0.36 + h, cz + math.cos(t) * q)      # noqa: E731
            v.trim.poly([P(a, q0, y0), P(b, q0, y0), P(b, max(q1, 0.02), y1), P(a, max(q1, 0.02), y1)], 'thatch', normal=(math.sin(m), 0.8, math.cos(m)))
            v.trim.poly([P(a, q0 * 0.93, y0 - 0.12), P(b, q0 * 0.93, y0 - 0.12), P(b, q0, y0), P(a, q0, y0)], 'thatch', normal=(math.sin(m), -0.3, math.cos(m)))
    v.trim.box(cx - 0.05, top + 1.1, cz - 0.05, cx + 0.05, top + 1.75, cz + 0.05, 'larch')
    v.trim.box(cx - 0.11, top + 1.42, cz - 0.11, cx + 0.11, top + 1.5, cz + 0.11, 'rope')
    r = 0.3                                                                 # collision: rings of boxes, closing upwards
    while r < R:
        q, yy = min(R, r + 0.8), y + (R - min(R, r + 0.8)) * pitch
        for (x0, z0, x1, z1) in ((-q, -q, q, -r), (-q, r, q, q), (-q, -r, -r, r), (r, -r, q, r)):
            if q * 1.0 > R * 0.93:                                          # the corners of the lowest ring stand free of the roof
                c = R * 0.45
                x0, x1 = (max(x0, -c), min(x1, c)) if abs(z0 + z1) > 1e-6 else (x0, x1)
                z0, z1 = (max(z0, -c), min(z1, c)) if abs(x0 + x1) > 1e-6 else (z0, z1)
            v.col.box(cx + x0, yy + 0.1, cz + z0, cx + x1, yy + 0.8 * pitch + 0.3, cz + z1)
        r = q
    return top
