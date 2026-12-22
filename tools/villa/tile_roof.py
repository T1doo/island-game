"""Curved roofs of grey half-round tiles, for the tea house: sagging slopes, corners that lift, ridges with rising ends.

`Plane` is one side of a roof over a level eave. A point on it is (u, r): u metres along the eave, r metres inwards.
Its height follows `f(r)` (flat at the eave, steep at the ridge) plus `lift`, which raises the eave near a corner and
depends on u alone, so that two planes that meet on a hip meet exactly. `lo(u)`..`hi(u)` is the part of the slope that exists:
hips, valleys and verges are nothing but these two functions.
"""
import math

import numpy as np

TILE, DARK, WOOD, BOARD = 'grey_tile', 'grey_tile_dark', 'tea_timber', 'tea_board'
THICK = 0.16                                     # from the boards below to the bed of the tiles


class Plane:
    def __init__(self, origin, along, into, L, y, f, hi, lo=None, lift=0.0, reach=3.0, ends=(True, True), cuts=()):
        self.o, self.e, self.i, self.L, self.y, self.f = origin, along, into, L, y, f
        self.hi, self.lo = hi, lo or (lambda u: 0.0)
        self.c, self.D, self.ends, self.cuts = lift, reach, ends, cuts

    def lift(self, u):
        d = min(u if self.ends[0] else 1e9, self.L - u if self.ends[1] else 1e9)
        return self.c * max(0.0, 1 - max(d, 0.0) / self.D) ** 2.2

    def h(self, u, r):
        return self.y + self.f(r) + self.lift(u)

    def P(self, u, r, up=0.0):
        return (self.o[0] + self.e[0] * u + self.i[0] * r, self.h(u, r) + up, self.o[1] + self.e[1] * u + self.i[1] * r)

    def normal(self, u, r):
        q = 0.02
        s = (self.f(r + q) - self.f(max(r - q, 0))) / (r + q - max(r - q, 0))
        k = math.sqrt(1 + s * s)
        return np.array([-self.i[0] * s / k, 1 / k, -self.i[1] * s / k])

    def steps(self):
        """Where the eave is divided: close together where it bends, once where it is straight."""
        us = {0.0, self.L, *self.cuts}
        n = 7
        if self.c:
            for k in range(n + 1):
                q = self.D * k / n
                if self.ends[0] and q < self.L / 2:
                    us.add(q)
                if self.ends[1] and q < self.L / 2:
                    us.add(self.L - q)
        return [u for i, u in enumerate(sorted(us)) if i == 0 or u - sorted(us)[i - 1] > 1e-5]

    def cell(self, u0, u1):
        """Outline of the slope between two divisions, as (u, r) points."""
        e = 1e-4
        a0, a1 = self.lo(u0 + e), self.lo(u1 - e)
        b0, b1 = self.hi(u0 + e), self.hi(u1 - e)
        pts = [(u0, a0), (u1, a1), (u1, max(b1, a1)), (u0, max(b0, a0))]
        return [p for k, p in enumerate(pts) if math.dist(p, pts[k - 1]) > 1e-3]


def clip(poly, lim, above):
    out = []
    for (u0, r0), (u1, r1) in zip(poly, poly[1:] + poly[:1]):
        a, b = (r0 - lim, r1 - lim) if above else (lim - r0, lim - r1)
        if a >= 0:
            out.append((u0, r0))
        if a * b < 0:
            t = a / (a - b)
            out.append((u0 + (u1 - u0) * t, r0 + (r1 - r0) * t))
    out = [q for k, q in enumerate(out) if math.dist(q, out[k - 1]) > 1e-4]
    return out if len(out) > 2 else []


def tris(poly):
    """A bent outline as flat pieces."""
    return [poly] if len(poly) == 3 else [[poly[0], poly[k], poly[k + 1]] for k in range(1, len(poly) - 1)]


def cover(v, p, rib=0.25, course=0.3, rafters=0.3, eave=True, inside=0.0, collide=True, lod=True):
    """Boards, bed of tiles, half-round cover tiles, eave ends and rafters of one plane."""
    T, S = v.trim, v.shell
    us = p.steps()
    top = max(p.hi(u + d) for u in us for d in (1e-4, -1e-4) if 0 <= u + d <= p.L)
    flat = lambda u0, u1: p.lift(u0) < 1e-6 and p.lift(u1) < 1e-6 and p.lift((u0 + u1) / 2) < 1e-6      # noqa: E731

    # boards seen from below, and a sheet high up in the roof that casts its shadow
    m = max(1, round(top / 0.85))
    for u0, u1 in zip(us, us[1:]):
        for j in range(m):
            band = clip(clip(p.cell(u0, u1), top * j / m, True), top * (j + 1) / m, False)
            if not band:
                continue
            n = p.normal((u0 + u1) / 2, top * (j + 0.5) / m)
            level = flat(u0, u1)
            for q in [band] if level else tris(band):
                (S if level and u1 - u0 > 1 else T).poly([p.P(u, r) for u, r in q], BOARD, normal=tuple(-n), rot=bool(abs(p.i[1]) > 0.5), **(dict(lm=0.6) if level and u1 - u0 > 1 else {}))
                T.poly([p.P(u, r, THICK - 0.02) for u, r in q], 'bronze', normal=tuple(-n))
                if lod:
                    v.lod.poly([p.P(u, r, THICK + 0.05) for u, r in q], TILE, normal=tuple(n))
    # the bed: lapped courses
    c = max(1, round(top / course))
    for j in range(c):
        ra, rb = top * j / c, top * (j + 1) / c
        for u0, u1 in zip(us, us[1:]):
            band = clip(clip(p.cell(u0, u1), ra, True), rb, False)
            if not band:
                continue
            n = p.normal((u0 + u1) / 2, (ra + rb) / 2)
            up = lambda r: THICK + 0.022 * (rb - r) / (rb - ra)                                              # noqa: E731
            for q in [band] if flat(u0, u1) else tris(band):
                T.poly([p.P(u, r, up(r)) for u, r in q], DARK, normal=tuple(n))
            low = sorted(u for u, r in band if r < ra + 1e-6)
            if len(low) >= 2 and j:
                a, b = low[0], low[-1]
                T.poly([p.P(a, ra, THICK), p.P(b, ra, THICK), p.P(b, ra, THICK + 0.022), p.P(a, ra, THICK + 0.022)], DARK, normal=(-p.i[0], 0, -p.i[1]))
    # half-round cover tiles, each lapped over the one below
    n = max(1, round(p.L / rib))
    arc = [(-0.066, 0.0), (-0.05, 0.05), (0.0, 0.074), (0.05, 0.05), (0.066, 0.0)]
    out = np.array([-p.i[0], 0.0, -p.i[1]])
    for k in range(n):
        u = (k + 0.5) * p.L / n
        a, b = p.lo(u), p.hi(u)
        if b - a < 0.12:
            continue
        first = a < 0.01
        w = max(1, round((b - a) / 0.44))
        for j in range(w):
            r0, r1 = a + (b - a) * j / w - (0.05 if first and j == 0 else 0.0), a + (b - a) * (j + 1) / w
            nn = p.normal(u, max(0, (r0 + r1) / 2))
            for (s0, h0), (s1, h1) in zip(arc, arc[1:]):
                T.poly([p.P(u + s0 * 1.08, r0, THICK + 0.014 + h0 * 1.12), p.P(u + s1 * 1.08, r0, THICK + 0.014 + h1 * 1.12), p.P(u + s1, r1, THICK + h1), p.P(u + s0, r1, THICK + h0)], TILE,
                       normal=tuple(nn + np.array([p.e[0], 0, p.e[1]]) * (s0 + s1) * 8))
        if first and eave:                                                    # round end of the lowest tile, and its rim
            g = p.P(u, -0.055, THICK + 0.03)
            ring = [np.array(g) + np.array([p.e[0], 0, p.e[1]]) * math.cos(q) * 0.078 + np.array([0, 1, 0]) * math.sin(q) * 0.078 for q in (i * math.pi / 4 for i in range(8))]
            inner = [np.array(g) + (q - np.array(g)) * 0.66 + out * 0.012 for q in ring]
            T.poly([tuple(q + out * 0.012) for q in ring], DARK, normal=tuple(out))
            T.poly([tuple(q + out * 0.008) for q in inner], TILE, normal=tuple(out))
        if eave and k < n - 1:                                                # drip tile between two of them: a pointed tongue
            m2 = u + p.L / n / 2
            if p.lo(m2) < 0.01:
                a0, a1 = u + 0.05, u + p.L / n - 0.05
                T.poly([p.P(a0, -0.03, THICK + 0.012), p.P(a1, -0.03, THICK + 0.012), p.P(a1 - 0.01, -0.045, THICK - 0.05), p.P(m2, -0.055, THICK - 0.115), p.P(a0 + 0.01, -0.045, THICK - 0.05)], TILE, normal=tuple(out))
    # eave board and rafters
    if eave:
        for u0, u1 in zip(us, us[1:]):
            if p.lo((u0 + u1) / 2) < 0.02:
                v.beam(p.P(u0, 0.03, THICK * 0.42), p.P(u1, 0.03, THICK * 0.42), 0.06, THICK * 0.95, WOOD, caps=False)
    if rafters:
        k = max(1, round(p.L / rafters))
        for q in range(k):
            u = (q + 0.5) * p.L / k
            a, b = p.lo(u), p.hi(u)
            if b - a < 0.25:
                continue
            z = max(1, round((b - a) / 1.3))
            for j in range(z):
                r0, r1 = a + (b - a) * j / z, a + (b - a) * (j + 1) / z
                v.beam(p.P(u, r0 + (0.05 if j == 0 else 0), -0.045), p.P(u, r1, -0.045), 0.075, 0.09, WOOD, up=tuple(p.normal(u, (r0 + r1) / 2)), caps=j == 0)
    # collision: boxes that climb with the slope
    if collide:
        r = 0.0
        while r < top - 0.05:
            q = min(r + 0.45, top)
            keep = [u for u in np.linspace(0.02, p.L - 0.02, 60) if p.lo(u) <= (r + q) / 2 <= p.hi(u) + 0.02]
            if keep:
                runs, s = [], keep[0]
                gap = (p.L - 0.04) / 59 * 1.5
                for x, y in zip(keep, keep[1:] + [1e9]):
                    if y - x > gap:
                        runs.append((s, x))
                        s = y
                for u0, u1 in runs:
                    a, b = p.P(u0, r), p.P(u1, q)
                    y0, y1 = p.y + p.f(r), p.y + p.f(q)
                    v.col.box(a[0], y0 - 0.02, a[2], b[0], (y0 + y1) / 2 + THICK + 0.09, b[2])
            r = q


def sweep(geo, pts, section, mat, scale=None, caps=True, side=None):
    """Draws a closed cross-section [(side, up), ...] along points in space, standing upright; `scale` per point."""
    pts = [np.array(q, float) for q in pts]
    scale = scale or [1.0] * len(pts)
    rings = []
    for k, q in enumerate(pts):
        d = pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]
        s = np.array(side, float) if side else np.cross((0, 1, 0), d)
        s /= np.linalg.norm(s)
        d /= np.linalg.norm(d)
        up = np.cross(d, s)
        up = up if up[1] > 0 else -up
        rings.append([q + (s * a + up * b) * scale[k] for a, b in section])
    n = len(section)
    for A, B, p0, p1 in zip(rings, rings[1:], pts, pts[1:]):
        mid = (sum(A) + sum(B)) / (2 * n)
        for k in range(n):
            q = [A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]]
            c = sum(q) / 4 - mid
            for t in (q[:3], [q[0], q[2], q[3]]):
                geo.poly([tuple(x) for x in t], mat, normal=tuple(c))
    if caps:
        for R, other in ((rings[0], rings[1]), (rings[-1], rings[-2])):
            geo.poly([tuple(x) for x in R], mat, normal=tuple(sum(R) / n - sum(other) / n))


def band(w, h, r=None):
    """Cross-section of a ridge: a wall of stacked tiles, a lip, and a half-round cap."""
    r = r or w * 0.62
    return [(-w * 0.62, -0.05), (-w * 0.5, 0.03), (-w * 0.5, h - 0.04), (-r, h - 0.03), (-r, h), (-r * 0.7, h + r * 0.62), (0, h + r * 0.86), (r * 0.7, h + r * 0.62), (r, h), (r, h - 0.03), (w * 0.5, h - 0.04), (w * 0.5, 0.03), (w * 0.62, -0.05)]


def hip(v, p, corner, r1, w=0.16, h=0.13, horn=0.5, rise=0.42):
    """Ridge on the hip that starts at the corner u=0 (`corner` 0) or u=L (1) of a plane, up to r1, with a curling horn."""
    u = (lambda r: r) if corner == 0 else (lambda r: p.L - r)
    n = max(3, round(r1 / 0.4))
    pts = [np.array(p.P(u(r1 * k / n), r1 * k / n, THICK + 0.01)) for k in range(n + 1)]
    d = pts[0] - pts[1]
    d[1] = 0
    d /= np.linalg.norm(d)
    tail = [pts[0] + d * horn * t + np.array([0, rise * t ** 1.8 + 0.02 * t, 0]) for t in (1.0, 0.8, 0.6, 0.4, 0.2)]
    scale = [0.3, 0.5, 0.66, 0.8, 0.92] + [1.0] * (n + 1)
    sweep(v.trim, tail + pts, band(w, h), TILE, scale)
    # the angle rafter below
    q = [p.P(u(r), r, -0.1) for r in (0.0, r1 * 0.5, r1)]
    tip = np.array(q[0]) + d * horn * 0.72 + np.array([0, rise * 0.55 + 0.02, 0])
    v.beam(tuple(tip), tuple(np.array(q[0]) + d * 0.12 + np.array([0, 0.05, 0])), 0.11, 0.13, WOOD)
    v.beam(tuple(np.array(q[0]) + d * 0.12 + np.array([0, 0.05, 0])), q[1], 0.13, 0.17, WOOD)
    v.beam(q[1], q[2], 0.13, 0.17, WOOD)
    v.lod.poly([tuple(pts[0]), tuple(pts[-1]), tuple(pts[-1] + np.array([0, 0.2, 0])), tuple(tail[0])], DARK)
    return tuple(tip)
