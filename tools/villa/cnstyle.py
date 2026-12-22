"""Building parts in the Chinese manner for the houses on the mountain: curved roofs of grey tiles with swept corners,
lattice windows and doors, round posts on stone drums, bracket sets, carved railings. All of it works on an arch.Villa.

Names used here: S N E W are the sides a roof slopes to; `u` runs along an eave, `r` inwards from it.
"""
import math
import random

import numpy as np

import arch
from core import Geo

TILE, TILE_D, TILE_L = 'clay_grey', 'clay_grey_d', 'clay_grey_l'
WOOD, BOARD = 'rosewood', 'rosewood_board'


# ================================================================== roofs
class Roof:
    """A tiled roof over the rectangle of its eaves. `y` is the height of the eave (top of the boards), `rise` how far the
    ridge (or, for a skirt, the upper edge) stands above it. `gable` > 0 makes the two short sides stop there and closes
    them with a gable (歇山), 0 makes a full hip. With `run` it is a skirt: a roof that goes round a storey and ends
    at a wall. `sides` leaves sides out."""

    def __init__(self, v, x0, z0, x1, z1, y, rise, gable=0.0, run=None, lift=0.45, power=1.35, sides='NSEW', wall=1.0, row=0.21, lap=0.31, seed=1, soffit=BOARD, rafters=0.26,
                 gable_mat='limewash', ridge_h=0.3, collide=True):
        self.v, self.box, self.y, self.rise, self.gable, self.run, self.lift, self.power, self.sides = v, (x0, z0, x1, z1), y, rise, gable, run, lift, power, sides
        self.W, self.D = x1 - x0, z1 - z0
        self.along_x = self.W >= self.D
        self.T = run or min(self.W, self.D) / 2
        self.rnd = random.Random(seed)
        self.data = {'S': ((x0, z1), (1, 0), (0, -1), self.W, 'W', 'E'), 'N': ((x1, z0), (-1, 0), (0, 1), self.W, 'E', 'W'),
                     'E': ((x1, z1), (0, -1), (-1, 0), self.D, 'S', 'N'), 'W': ((x0, z0), (0, 1), (1, 0), self.D, 'N', 'S')}
        for s in sides:
            self._sheets(s, soffit)
            self._tiles(s, row, lap)
            self._eaves(s, rafters, wall)
            if collide:
                self._collide(s)
        self._hips()
        if not run:
            self._ridge(ridge_h, gable_mat)

    # ------------------------------------------------------------ the surface
    def hgt(self, r):
        return self.y + self.rise * (max(0.0, r) / self.T) ** self.power

    def long(self, s):
        return not self.run and (s in 'NS') == self.along_x

    def span(self, s, r):
        """From where to where the side reaches at the depth r."""
        L, a, b = self.data[s][3], self.data[s][4], self.data[s][5]
        q = min(r, self.gable) if self.gable and self.long(s) else r
        return (q if a in self.sides else 0.0), L - (q if b in self.sides else 0.0)

    def deep(self, s):
        return self.gable + 0.34 if self.gable and not self.long(s) else self.T

    def reach(self, s, u):
        """How deep the side is above the point u of its eave."""
        L, a, b = self.data[s][3], self.data[s][4], self.data[s][5]
        d = min(u if a in self.sides else 1e9, L - u if b in self.sides else 1e9)
        if self.gable:
            return self.T if self.long(s) and d >= self.gable else min(d, self.deep(s) if not self.long(s) else self.gable)
        return min(d, self.T)

    def P(self, s, u, r, up=0.0):
        (ox, oz), (ex, ez), (ix, iz), L, a, b = self.data[s]
        reach = min(2.6, L * 0.5)
        c = 0.0
        for d, side in ((u, a), (L - u, b)):
            if side in self.sides:
                c += max(0.0, 1 - max(0.0, d) / reach) ** 2.3
        c *= max(0.0, 1 - r / max(self.T, 1.2)) ** 2
        return (ox + ex * u + ix * r, self.hgt(r) + self.lift * c + up, oz + ez * u + iz * r)

    def _grid(self, s, step=0.55):
        L = self.data[s][3]
        n = max(4, math.ceil(L / step))
        # closer together near the corners, where the eave curves
        us = [0.5 - 0.5 * math.cos(math.pi * i / n) for i in range(n + 1)]
        us = [0.55 * t + 0.45 * i / n for i, t in enumerate(us)]
        D = self.deep(s)
        m = max(2, math.ceil(D / 0.45))
        return us, [D * j / m for j in range(m + 1)]

    def _sheets(self, s, soffit):
        T, us, rs = self.v.trim, *self._grid(s)
        (ix, iz) = self.data[s][2]
        rows = []
        for r in rs:
            lo, hi = self.span(s, min(r, self.gable) if self.gable and not self.long(s) else r)
            rows.append([lo + (hi - lo) * t for t in us])
        for j in range(len(rs) - 1):
            for i in range(len(us) - 1):
                q = [(rows[j][i], rs[j]), (rows[j][i + 1], rs[j]), (rows[j + 1][i + 1], rs[j + 1]), (rows[j + 1][i], rs[j + 1])]
                if abs(q[2][0] - q[3][0]) < 1e-4:
                    q = q[:3]
                T.poly([self.P(s, *p) for p in q], TILE_D, normal=(0, 1, 0))
                T.poly([self.P(s, *p, -0.09) for p in q], soffit, normal=(0, -1, 0), rot=bool(ix))      # also what the sun's shadow is drawn from
        for i in range(len(us) - 1):                                          # the edge of the boards
            a, b = rows[0][i], rows[0][i + 1]
            T.poly([self.P(s, a, 0, -0.09), self.P(s, b, 0, -0.09), self.P(s, b, 0), self.P(s, a, 0)], WOOD, normal=(-ix, 0, -iz))
        n, m = (4, 2)
        D = self.deep(s)
        for j in range(m):
            for i in range(n):
                q = []
                for (a, b) in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                    r = D * b / m
                    lo, hi = self.span(s, min(r, self.gable) if self.gable and not self.long(s) else r)
                    q.append(self.P(s, lo + (hi - lo) * a / n, r, 0.05))
                if math.dist(q[2], q[3]) < 1e-4:
                    q = q[:3]
                self.v.lod.poly(q, TILE, normal=(0, 1, 0))
                self.v.lod.poly([(p[0], p[1] - 0.15, p[2]) for p in q], WOOD, normal=(0, -1, 0))

    # ------------------------------------------------------------ what lies on it
    def _tiles(self, s, row, lap):
        T = self.v.trim
        (ox, oz), (ex, ez), (ix, iz), L = self.data[s][:4]
        n = max(2, round((L - 0.1) / row))
        w = (L - 0.1) / n
        arc = [(math.cos(q), math.sin(q)) for q in (math.pi * k / 3 for k in range(4))]
        for i in range(n + 1):
            u = 0.05 + i * w
            R = self.reach(s, u) - 0.03
            if R > 0.12:
                m = max(1, round(R / lap))
                for k in range(m):
                    r0, r1 = R * k / m - (0.045 if k == 0 else 0.03), R * (k + 1) / m
                    a, b = self.P(s, u, max(r0, 0)), self.P(s, u, r1)
                    if r0 < 0:
                        a = (a[0] + ix * r0, a[1] + r0 * 0.25, a[2] + iz * r0)
                    g = 0.069, 0.055
                    mat = TILE_L if self.rnd.random() < 0.16 else TILE
                    for (c0, h0), (c1, h1) in zip(arc, arc[1:]):
                        q = [(p[0] + ex * c * z, p[1] + h * z + 0.004, p[2] + ez * c * z) for p, z, c, h in ((a, g[0], c0, h0), (a, g[0], c1, h1), (b, g[1], c1, h1), (b, g[1], c0, h0))]
                        T.poly(q, mat, normal=(ex * (c0 + c1), h0 + h1 + 0.2, ez * (c0 + c1)))
                    if k == 0:                                               # the round end tile
                        T.poly([(a[0] + ex * 0.071 * math.cos(t), a[1] + 0.071 * math.sin(t) + 0.002, a[2] + ez * 0.071 * math.cos(t)) for t in (math.tau * q / 8 for q in range(8))], TILE_L, normal=(-ix, 0, -iz))
            if i < n and self.reach(s, u + w / 2) > 0.05:                    # the pointed drip tile between two rows
                p, q = self.P(s, u + 0.045, 0, 0.012), self.P(s, u + w - 0.045, 0, 0.012)
                e = 0.035
                p, q = [(c[0] - ix * e, c[1], c[2] - iz * e) for c in (p, q)]
                m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.095, (p[2] + q[2]) / 2)
                l0, l1 = [(c[0], c[1] - 0.045, c[2]) for c in (p, q)]
                T.poly([p, l0, m, l1, q], TILE_L, normal=(-ix, 0, -iz))

    def _eaves(self, s, gap, wall):
        """Two layers of rafters under the eave."""
        if not gap:
            return
        (ix, iz), L = self.data[s][2], self.data[s][3]
        n = round((L - 0.3) / gap)
        for i in range(n + 1):
            u = 0.15 + (L - 0.3) * i / n
            R = min(self.reach(s, u), wall)
            if R > 0.25:
                self.v.beam(self.P(s, u, 0.05, -0.125), self.P(s, u, min(R, 0.5), -0.125), 0.06, 0.07, WOOD, up=(0, 1, 0))
            if R > 0.4:
                self.v.beam(self.P(s, u, 0.3, -0.195), self.P(s, u, R, -0.195), 0.07, 0.07, WOOD, up=(0, 1, 0), caps=True)

    def _collide(self, s):
        (ox, oz), (ex, ez), (ix, iz), L = self.data[s][:4]
        D, q = self.deep(s), 0.0
        while q < D - 0.05:
            m = min(q + 0.5, D)
            lo, hi = self.span(s, min((q + m) / 2, self.gable) if self.gable and not self.long(s) else (q + m) / 2)
            xs, zs = [ox + ex * t + ix * r for t in (lo, hi) for r in (q, m)], [oz + ez * t + iz * r for t in (lo, hi) for r in (q, m)]
            self.v.col.box(min(xs), self.hgt(q) - 0.09, min(zs), max(xs), self.hgt((q + m) / 2) + 0.06, max(zs))
            q = m

    # ------------------------------------------------------------ ridges
    def _chain(self, pts, w, h, mat, taper=None):
        for i, (a, b) in enumerate(zip(pts, pts[1:])):
            k = 1.0 if taper is None else 1 - (1 - taper) * i / max(1, len(pts) - 2)
            a, b = np.array(a, float), np.array(b, float)
            self.v.beam(a, b + (b - a) / max(1e-6, np.linalg.norm(b - a)) * 0.02, w * k, h * k, mat)

    def _hips(self):
        for a, b in (('S', 'E'), ('E', 'N'), ('N', 'W'), ('W', 'S')):
            if a not in self.sides or b not in self.sides:
                continue
            L, top = self.data[a][3], (self.gable or self.T)
            pts = [self.P(a, L - r, r, 0.12) for r in (top * (1 - t / 7) for t in range(8))]
            d = np.array(pts[-1]) - np.array(pts[-2])
            d[1] = 0
            d /= np.linalg.norm(d)
            e = np.array(pts[-1])
            tail = [tuple(e + d * f + np.array([0, g, 0])) for f, g in ((0.16, 0.07), (0.29, 0.2), (0.35, 0.36))]
            self._chain(pts, 0.17, 0.2, TILE_L)
            self._chain([(p[0], p[1] + 0.12, p[2]) for p in pts], 0.1, 0.07, TILE)
            self._chain([pts[-1]] + tail, 0.15, 0.17, TILE_L, taper=0.35)
            for f in (0.5, 0.85, 1.2):                                        # three small beasts sit above the corner
                c = np.array(self.P(a, L - f, f, 0.27))
                self.v.beam(c, c + [0, 0.1, 0], 0.07, 0.09, TILE_D)
                self.v.beam(c + [0, 0.09, 0] + d * 0.02, c + [0, 0.16, 0] + d * 0.05, 0.05, 0.05, TILE_D)
            p = self.P(a, L, 0, -0.16)                                        # a wind bell
            T = self.v.trim
            T.box(p[0] - 0.005, p[1] - 0.12, p[2] - 0.005, p[0] + 0.005, p[1] + 0.05, p[2] + 0.005, 'black_metal')
            for w0, w1, y0, y1 in ((0.05, 0.035, -0.27, -0.16), (0.035, 0.012, -0.16, -0.12)):
                c = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
                for (x0, z0), (x1, z1) in zip(c, c[1:] + c[:1]):
                    T.poly([(p[0] + x0 * w0, p[1] + y0, p[2] + z0 * w0), (p[0] + x1 * w0, p[1] + y0, p[2] + z1 * w0), (p[0] + x1 * w1, p[1] + y1, p[2] + z1 * w1), (p[0] + x0 * w1, p[1] + y1, p[2] + z0 * w1)], 'brass', normal=(x0 + x1, 0.2, z0 + z1))

    def _ridge(self, h, gable_mat):
        v, T = self.v, self.v.trim
        x0, z0, x1, z1 = self.box
        g = (self.gable or self.T) if ('E' if self.along_x else 'N') in self.sides else 0.0      # the coping of a wall runs on to its ends
        half = (max(self.W, self.D) - 2 * g) / 2
        cx, cz, top = (x0 + x1) / 2, (z0 + z1) / 2, self.y + self.rise

        def Q(s, y, d=0.0):
            return (cx + s, y, cz + d) if self.along_x else (cx + d, y, cz + s)
        if half > 0.1:
            n = 8
            line = [Q(half * (2 * i / n - 1) * 1.02, top + 0.02 + 0.13 * abs(2 * i / n - 1) ** 3) for i in range(n + 1)]
            self._chain([(p[0], p[1] + h / 2, p[2]) for p in line], 0.17, h, TILE_L)
            self._chain([(p[0], p[1] + 0.03, p[2]) for p in line], 0.27, 0.1, TILE)
            self._chain([(p[0], p[1] + h + 0.02, p[2]) for p in line], 0.23, 0.07, TILE)
            for s in (-1, 1):                                                # the ends curl up and look inwards
                e = half * 1.02
                pts = [Q(s * (e + f), top + 0.15 + g2) for f, g2 in ((-0.12, h * 0.6), (0.05, h * 0.6 + 0.12), (0.12, h * 0.6 + 0.32), (0.05, h * 0.6 + 0.5), (-0.12, h * 0.6 + 0.56), (-0.22, h * 0.6 + 0.47))]
                self._chain(pts, 0.17, 0.26, TILE_L, taper=0.3)
        else:                                                                # a tent: a finial of bronze on top
            for (w, a, b) in ((0.24, 0.0, 0.16), (0.15, 0.16, 0.34), (0.2, 0.34, 0.4), (0.12, 0.4, 0.6), (0.05, 0.6, 0.86)):
                T.box(cx - w, top + a, cz - w, cx + w, top + b, cz + w, 'brass' if a > 0.1 else TILE_L)
        if not self.gable:
            return
        for s in (-1, 1):
            out = Q(s, 0)
            nrm = (out[0] - cx, 0, out[2] - cz)
            e = half - 0.3
            rs = [g + (self.T - g) * k / 6 for k in range(7)]
            prof = [(-(self.T - r), self.hgt(r)) for r in rs] + [((self.T - r), self.hgt(r)) for r in reversed(rs[:-1])]
            tri = [Q(s * e, y - 0.05, d) for d, y in prof]
            base = self.hgt(g) - 0.1
            T.poly([Q(s * e, base, prof[0][0])] + tri + [Q(s * e, base, prof[-1][0])], gable_mat, normal=nrm)
            T.poly([Q(s * (e - 0.04), base, prof[0][0])] + [Q(s * (e - 0.04), y - 0.05, d) for d, y in prof] + [Q(s * (e - 0.04), base, prof[-1][0])], BOARD, normal=(-nrm[0], 0, -nrm[2]))
            v.lod.poly(tri, gable_mat, normal=nrm)
            for q in (prof[:7], prof[6:]):                                   # barge boards, and the ridges that come down over the edge
                self._chain([Q(s * (half - 0.03), y - 0.12, d) for d, y in q], 0.05, 0.24, WOOD)
                self._chain([Q(s * (half - 0.1), y + 0.1, d) for d, y in (q if q[0][1] > q[-1][1] else q[::-1])], 0.16, 0.18, TILE_L)
            y = self.hgt(self.T)                                             # the hanging fish of carved wood
            for (w, a, b) in ((0.05, -0.2, -0.36), (0.13, -0.36, -0.5), (0.09, -0.5, -0.62), (0.035, -0.62, -0.74)):
                p, q = Q(s * (half - 0.03), y + a, -w), Q(s * (half + 0.02), y + b, w)
                T.box(*p, *q, WOOD)


# ================================================================== lattice
def bars(v, along_x, c, a, b, y0, y1, kind='rows', mat=WOOD, geo=None, t=0.026, d=0.036, seed=1, cell=0.3):
    """Lattice in an opening from a to b along the wall whose middle is c. 'rows': upright bars bound by three groups of
    rails; 'step': frames within frames; 'ice': cracked ice."""
    g = geo or v.trim

    def bx(p, q, ya, yb):
        v._bx(g, along_x, p, q, ya, yb, c - d / 2, c + d / 2, mat)
    W, H = b - a, y1 - y0
    if kind == 'rows':
        n = max(2, round(W / 0.125))
        for k in range(1, n):
            m = a + W * k / n
            bx(m - t / 2, m + t / 2, y0, y1)
        for ym in (y0 + 0.1, y0 + 0.2, (y0 + y1) / 2 - 0.05, (y0 + y1) / 2 + 0.05, y1 - 0.2, y1 - 0.1):
            bx(a, b, ym - t / 2, ym + t / 2)
    elif kind == 'step':
        i1, i2 = min(W, H) * 0.14, min(W, H) * 0.31
        for i in (i1, i2):
            for m in (a + i, b - i):
                bx(m - t / 2, m + t / 2, y0 + i - t / 2, y1 - i + t / 2)
            for m in (y0 + i, y1 - i):
                bx(a + i, b - i, m - t / 2, m + t / 2)
        for f in (0.36, 0.64):
            m = a + W * f
            for p, q in ((y0, y0 + i2), (y1 - i2, y1)):
                bx(m - t / 2, m + t / 2, p, q)
        for f in (0.2, 0.5, 0.8) if H > W * 1.2 else (0.36, 0.64):
            m = y0 + H * f
            for p, q in ((a, a + i2), (b - i2, b)):
                bx(p, q, m - t / 2, m + t / 2)
    else:
        rnd = random.Random(seed)

        def cut(poly):
            xs, ys = [p[0] for p in poly], [p[1] for p in poly]
            w, h = max(xs) - min(xs), max(ys) - min(ys)
            if w * h < cell * cell * rnd.uniform(0.8, 1.9) or len(poly) < 3:
                return
            i = max(range(len(poly)), key=lambda k: math.dist(poly[k], poly[(k + 1) % len(poly)]))
            j = (i + max(1, len(poly) // 2) + (rnd.random() < 0.4 and len(poly) > 4)) % len(poly)
            if j == i:
                j = (i + 1) % len(poly)

            def at(k):
                f = rnd.uniform(0.32, 0.68)
                p, q = poly[k], poly[(k + 1) % len(poly)]
                return (p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f)
            p, q = at(i), at(j)
            P3 = (lambda s, y: (s, y, c)) if along_x else (lambda s, y: (c, y, s))
            if math.dist(p, q) > 0.03:
                v.beam(P3(*p), P3(*q), d, t, mat, geo=g, caps=False, up=(0, 1, 0) if abs(p[0] - q[0]) > abs(p[1] - q[1]) else ((1, 0, 0) if along_x else (0, 0, 1)))
            one, two, k = [p], [q], (i + 1) % len(poly)
            while k != (j + 1) % len(poly):
                one.append(poly[k])
                k = (k + 1) % len(poly)
            one.append(q)
            while k != (i + 1) % len(poly):
                two.append(poly[k])
                k = (k + 1) % len(poly)
            two.append(p)
            cut(one)
            cut(two)
        cut([(a, y0), (b, y0), (b, y1), (a, y1)])


def hung_door(v, k, along_x, c, a, b, y0, y1, out, way, lat, seed=1, t=0.2):
    """Turns the door leaf number k into one that hangs from a rail on the `out` side of the wall and slides towards `way`:
    on a narrow gallery a leaf that swings would bar the way."""
    was, meta = v.doors[k]
    g = Geo(was.name)
    a, b = a - 0.02, b + 0.02
    d = c + out * (t / 2 + 0.035 + 0.016 + 0.024)                            # clear of the posts and casings beside it
    w = b - a

    def bx(p, q, ya, yb, half, m=WOOD, geo=g):
        v._bx(geo, along_x, p, q, ya, yb, d - half, d + half, m)
    lo, hi = y0 + 0.012, y1 + 0.03
    for (p, q) in ((a, a + 0.075), (b - 0.075, b)):
        bx(p, q, lo, hi, 0.021)
    for (ya, yb) in ((lo, lo + 0.09), (hi - 0.09, hi), (y0 + 0.86, y0 + 0.94)):
        bx(a + 0.075, b - 0.075, ya, yb, 0.021)
    bx(a + 0.075, b - 0.075, lo + 0.09, y0 + 0.86, 0.011)
    bx(a + 0.15, b - 0.15, lo + 0.17, y0 + 0.78, 0.018)
    v._pane(g, along_x, a + 0.06, b - 0.06, y0 + 0.92, hi - 0.07, d)
    bars(v, along_x, d, a + 0.075, b - 0.075, y0 + 0.94, hi - 0.09, lat or 'rows', geo=g, seed=seed, d=0.03)
    h = a + 0.0375 if way > 0 else b - 0.0375                                # a brass pull on the edge that leads
    for s in (-1, 1):
        v._bx(g, along_x, h - 0.014, h + 0.014, y0 + 0.98, y0 + 1.16, *sorted((d + s * 0.021, d + s * 0.028)), 'brass')
    for m in (a + 0.15, b - 0.15):                                           # hangers
        bx(m - 0.02, m + 0.02, hi, hi + 0.05, 0.008, 'black_metal')
    r0, r1 = (a - 0.04, b + w * 0.98) if way > 0 else (a - w * 0.98, b + 0.04)
    v._bx(v.trim, along_x, r0, r1, hi + 0.045, hi + 0.075, d - 0.014, d + 0.014, 'black_metal')
    for m in (r0 + 0.06, (a + b) / 2, r1 - 0.06):
        v._bx(v.trim, along_x, m - 0.02, m + 0.02, hi + 0.04, hi + 0.08, *sorted((c + out * t / 2, d)), 'black_metal')
    g.origin = (a, y0, d) if along_x else (d, y0, a)
    travel = way * (w - 0.05)
    v.doors[k] = (g, dict(type='slide', slide=[round(travel, 3), 0.0] if along_x else [0.0, round(travel, 3)], box=meta['box'], at=meta['at'], y=y0, w=w, label=meta['label']))


def wall(v, x0, z0, x1, z1, y0, y1, openings=(), lattice='rows', **kw):
    """`Villa.wall` whose windows and doors carry lattices: an opening may name its own with lat=... (None for clear glass). A door
    with hung=(side of the wall, way) slides along it instead of swinging."""
    along_x, c = abs(z1 - z0) < 1e-6, z0 if abs(z1 - z0) < 1e-6 else x0
    first = len(v.doors)
    ops = []
    for o in openings:
        o = dict(o)
        if o.get('kind') == 'door':
            o.setdefault('mat', WOOD)
            o['style'] = 'glass'
        ops.append(o)
    was, arch.FRAME = arch.FRAME, WOOD
    v.wall(x0, z0, x1, z1, y0, y1, openings=ops, **kw)
    arch.FRAME = was
    k = first
    for i, o in enumerate(sorted(ops, key=lambda q: q['at'])):
        kind, lat = o.get('kind'), o.get('lat', lattice)
        a, b, lo, hi = o['at'], o['at'] + o['w'], y0 + o.get('sill', 0.0), y0 + o.get('head', 2.4)
        if kind == 'glass' and not o.get('round'):                           # casing: wood round the opening, through the wall
            e = kw.get('t', 0.2) / 2 + 0.012
            for (p0, p1, q0, q1) in ((a - 0.05, a + 0.012, lo, hi), (b - 0.012, b + 0.05, lo, hi), (a - 0.05, b + 0.05, hi - 0.012, hi + 0.05)) + (((a - 0.05, b + 0.05, lo - 0.05, lo + 0.012),) if lo > y0 + 0.2 else ()):
                v._bx(v.trim, along_x, p0, p1, q0, q1, c - e, c + e, WOOD)
        if kind == 'glass' and lat:
            n = o.get('panes') or 1
            for q in range(n):
                p0, p1 = a + (b - a) * q / n, a + (b - a) * (q + 1) / n
                if lo < y0 + 0.5:                                            # a tall leaf: boards below, lattice above
                    v._bx(v.trim, along_x, p0 + 0.05, p1 - 0.05, lo + 0.05, lo + 0.72, c - 0.02, c + 0.02, WOOD)
                    for side in (-1, 1):
                        v._bx(v.trim, along_x, p0 + 0.16, p1 - 0.16, lo + 0.17, lo + 0.6, *sorted((c + side * 0.02, c + side * 0.032)), WOOD)
                    v._bx(v.trim, along_x, p0 + 0.05, p1 - 0.05, lo + 0.72, lo + 0.79, c - 0.035, c + 0.035, WOOD)
                    bars(v, along_x, c, p0 + 0.05, p1 - 0.05, lo + 0.79, hi - 0.05, lat, seed=i * 7 + q)
                else:
                    bars(v, along_x, c, p0 + 0.05, p1 - 0.05, lo + 0.05, hi - 0.05, lat, seed=i * 7 + q)
        elif kind == 'door' and o.get('hung'):
            hung_door(v, k, along_x, c, a, b, lo, hi, *o['hung'], lat, seed=i + 40, t=kw.get('t', 0.2))
            k += 1
        elif kind == 'door':
            g = v.doors[k][0]
            k += 1
            v._bx(g, along_x, a + 0.13, b - 0.13, lo + 0.08, lo + 0.86, c - 0.016, c + 0.016, WOOD)
            for side in (-1, 1):
                v._bx(g, along_x, a + 0.2, b - 0.2, lo + 0.2, lo + 0.72, *sorted((c + side * 0.016, c + side * 0.028)), WOOD)
            v._bx(g, along_x, a + 0.13, b - 0.13, lo + 0.86, lo + 0.94, c - 0.022, c + 0.022, WOOD)
            if lat:
                bars(v, along_x, c, a + 0.14, b - 0.14, lo + 0.94, hi - 0.15, lat, geo=g, seed=i + 40)
        elif kind == 'slider':
            k += len(o.get('slide', {0: 1}))


# ================================================================== round openings
def moon_wall(v, x0, x1, z, y0, y1, cx, cy, r, t=0.3, mat='limewash', ring='stone_grey', n=28, lm=0.8):
    """Garden wall along x with a round gate at (cx, cy): its stone surround stands a little proud on both faces."""
    S, T = v.shell, v.trim
    h = t / 2
    low = max(-1.0, (y0 - cy) / r)
    a0 = math.asin(low)                                                      # where the circle meets the ground
    m = max(2, round(n * -a0 / math.pi)) if a0 < 0 else 0
    arc = ([a0 * (1 - k / m) for k in range(m)] if m else []) + [math.pi * k / n for k in range(n + 1)]
    arc += [math.pi - a0 * k / m for k in range(1, m + 1)] if m else []
    pts = [(cx + r * math.cos(a), cy + r * math.sin(a)) for a in arc]        # from the right foot over the top to the left foot
    for s in (-1, 1):
        c, nrm = z + s * h, (0, 0, s)
        S.poly([(cx + r, y0, c), (x1, y0, c), (x1, y1, c), (cx + r, y1, c)], mat, normal=nrm, lm=lm)
        S.poly([(x0, y0, c), (cx - r, y0, c), (cx - r, y1, c), (x0, y1, c)], mat, normal=nrm, lm=lm)
        for p, q in zip(pts, pts[1:]):
            if min(p[1], q[1]) >= cy - 1e-6:                                 # above the middle: up to the coping
                S.poly([(p[0], p[1], c), (q[0], q[1], c), (q[0], y1, c), (p[0], y1, c)], mat, normal=nrm, lm=lm)
            else:                                                            # below it: out to the side
                e = cx + math.copysign(r, p[0] + q[0] - 2 * cx)
                S.poly([(p[0], p[1], c), (q[0], q[1], c), (e, q[1], c), (e, p[1], c)], mat, normal=nrm, lm=lm)
        e = c + s * 0.025
        for p, q in zip(arc, arc[1:]):
            P = [(cx + k * math.cos(a), cy + k * math.sin(a), e) for (k, a) in ((r, p), (r + 0.2, p), (r + 0.2, q), (r, q))]
            T.poly(P, ring, normal=nrm)
            for k in (r + 0.2,):
                T.poly([(cx + k * math.cos(p), cy + k * math.sin(p), c), (cx + k * math.cos(q), cy + k * math.sin(q), c), (cx + k * math.cos(q), cy + k * math.sin(q), e), (cx + k * math.cos(p), cy + k * math.sin(p), e)], ring, normal=(math.cos(p), math.sin(p), 0))
    for p, q in zip(arc, arc[1:]):
        a, b = (cx + r * math.cos(p), cy + r * math.sin(p)), (cx + r * math.cos(q), cy + r * math.sin(q))
        T.poly([(*a, z - h - 0.025), (*b, z - h - 0.025), (*b, z + h + 0.025), (*a, z + h + 0.025)], ring, normal=(cx - a[0], cy - a[1], 0))
    for (a, b) in ((x0, -1), (x1, 1)):
        S.poly([(a, y0, z - h), (a, y0, z + h), (a, y1, z + h), (a, y1, z - h)], mat, normal=(b, 0, 0), lm=lm)
    foot = r * math.cos(a0)
    v.col.box(x0, y0, z - h, cx - foot - 0.02, y1, z + h)
    v.col.box(cx + foot + 0.02, y0, z - h, x1, y1, z + h)
    for k in range(6):                                                       # the part over the opening
        p, q = -r + 2 * r * k / 6, -r + 2 * r * (k + 1) / 6
        m = min(math.sqrt(max(0, r * r - p * p)), math.sqrt(max(0, r * r - q * q)))
        v.col.box(cx + p, max(cy + m, y0 + 1.95), z - h, cx + q, y1, z + h)
    v.lod.box(x0, y0, z - h, cx - r, y1, z + h, mat)
    v.lod.box(cx + r, y0, z - h, x1, y1, z + h, mat)
    v.lod.box(cx - r, cy + r * 0.9, z - h, cx + r, y1, z + h, mat)


def wall_grille(v, x, y, z, w, h, t=0.3, seed=2):
    """Blind tracery window in a garden wall along x (漏窗): grey surround, white tracery over shadow, on both faces."""
    T = v.trim
    for s in (-1, 1):
        f = z + s * t / 2

        def bx(x0, y0, x1, y1, a, b, m):
            T.box(x0, y0, min(f + s * a, f + s * b), x1, y1, max(f + s * a, f + s * b), m)
        bx(x - w / 2, y - h / 2, x + w / 2, y + h / 2, 0, 0.006, 'clay_grey_d')
        for (x0, y0, x1, y1) in ((-w / 2 - 0.07, -h / 2 - 0.07, w / 2 + 0.07, -h / 2), (-w / 2 - 0.07, h / 2, w / 2 + 0.07, h / 2 + 0.07), (-w / 2 - 0.07, -h / 2, -w / 2, h / 2), (w / 2, -h / 2, w / 2 + 0.07, h / 2)):
            bx(x + x0, y + y0, x + x1, y + y1, 0, 0.05, 'stone_grey')
        bars(v, True, f + s * 0.022, x - w / 2, x + w / 2, y - h / 2, y + h / 2, 'ice', 'limewash', t=0.03, d=0.03, seed=seed, cell=0.24)


def moon_screen(v, along_x, c, a, b, y0, y1, m, my, r, mat=WOOD):
    """Partition of upright bars in a frame, with a round way through at m along it."""
    T = v.trim

    def bx(p, q, ya, yb, d):
        v._bx(T, along_x, p, q, ya, yb, c - d, c + d, mat)
    foot = math.sqrt(max(0, r * r - (my - y0) ** 2))
    for (p, q) in ((a, a + 0.08), (b - 0.08, b)):
        bx(p, q, y0, y1, 0.05)
    bx(a, b, y1 - 0.09, y1, 0.05)
    for (p, q) in ((a, m - foot - 0.03), (m + foot + 0.03, b)):
        bx(p, q, y0, y0 + 0.07, 0.04)
    n = round((b - a) / 0.11)
    for k in range(1, n):
        p = a + (b - a) * k / n
        d = r * r - (p - m) ** 2
        parts = [(y0 + 0.05, y1 - 0.08)]
        if d > 0:
            e = math.sqrt(d)
            parts = [(y0 + 0.05, my - e), (my + e, y1 - 0.08)]
        for (ya, yb) in parts:
            if yb - ya > 0.02:
                bx(p - 0.013, p + 0.013, ya, yb, 0.018)
    for y in (y0 + 0.62, y0 + 0.74, y1 - 0.52, y1 - 0.4):
        d = r * r - (y - my) ** 2
        e = math.sqrt(d) if d > 0 else 0
        for (p, q) in (((a, m - e), (m + e, b)) if e else ((a, b),)):
            bx(p, q, y - 0.013, y + 0.013, 0.02)
    P = (lambda s, y: (s, y, c)) if along_x else (lambda s, y: (c, y, s))
    a0 = math.asin(max(-1.0, (y0 - my) / r))
    arc = [a0 + (math.pi - 2 * a0) * k / 30 for k in range(31)]
    for p, q in zip(arc, arc[1:]):
        A, B = P(m + (r + 0.035) * math.cos(p), my + (r + 0.035) * math.sin(p)), P(m + (r + 0.035) * math.cos(q), my + (r + 0.035) * math.sin(q))
        n2 = P(math.cos((p + q) / 2), math.sin((p + q) / 2))
        n2 = tuple(u - w for u, w in zip(n2, P(0, 0)))
        A, B = [tuple(u + (w - u) * f for u, w in zip(A, B)) for f in (-0.09, 1.09)]         # they overlap, so that no gap opens on the outside
        v.beam(A, B, 0.11, 0.075, mat, up=n2, caps=False)
    v._cbox(along_x, a, m - foot - 0.12, y0, y1, c - 0.15, c + 0.15, cam=False)
    v._cbox(along_x, m + foot + 0.12, b, y0, y1, c - 0.15, c + 0.15, cam=False)
    v._cbox(along_x, m - foot - 0.12, m + foot + 0.12, max(y0 + 1.98, my + r * 0.85), y1, c - 0.15, c + 0.15, cam=False)


# ================================================================== posts, brackets, railings
def post(v, x, z, y0, y1, r=0.12, mat=WOOD, drum=True, n=10, solid=True):
    """Round post on a stone drum."""
    T = v.trim
    ring = [(math.cos(math.tau * k / n), math.sin(math.tau * k / n)) for k in range(n)]

    def tube(ya, yb, ra, rb, m):
        for (c0, s0), (c1, s1) in zip(ring, ring[1:] + ring[:1]):
            T.poly([(x + c0 * ra, ya, z + s0 * ra), (x + c1 * ra, ya, z + s1 * ra), (x + c1 * rb, yb, z + s1 * rb), (x + c0 * rb, yb, z + s0 * rb)], m, normal=(c0 + c1, 0.001, s0 + s1))
    if drum:
        T.box(x - r * 1.75, y0, z - r * 1.75, x + r * 1.75, y0 + 0.06, z + r * 1.75, 'stone_grey', skip='D')
        tube(y0 + 0.06, y0 + 0.13, r * 1.35, r * 1.62, 'stone_grey')
        tube(y0 + 0.13, y0 + 0.2, r * 1.62, r * 1.3, 'stone_grey')
        T.poly([(x + c * r * 1.3, y0 + 0.2, z + s * r * 1.3) for c, s in ring], 'stone_grey', normal=(0, 1, 0))
        y0 += 0.2
    tube(y0, y1, r, r * 0.94, mat)
    if solid:
        v.col.box(x - r, y0 - (0.2 if drum else 0), z - r, x + r, y1, z + r, False)


def bracket(v, x, y, z, ways, k=1.0, mat=WOOD):
    """Bracket set on a post head: a block, then arms that step out towards `ways` (x, z) and along the beam."""
    T = v.trim
    T.box(x - 0.13 * k, y, z - 0.13 * k, x + 0.13 * k, y + 0.12 * k, z + 0.13 * k, mat)
    for (dx, dz) in ways:
        for (q, h) in ((0.3, 0.12), (0.5, 0.24)):
            a, b = (x - dx * q * 0.6 * k, y + h * k + 0.045 * k, z - dz * q * 0.6 * k), (x + dx * q * k, y + h * k + 0.045 * k, z + dz * q * k)
            v.beam(a, b, 0.075 * k, 0.09 * k, mat)
            e = 0.055 * k
            T.box(b[0] - e, b[1] + 0.04 * k, b[2] - e, b[0] + e, b[1] + 0.1 * k, b[2] + e, mat)


def railing(v, x0, z0, x1, z1, y, h=0.95, every=1.35, kind='step', mat=WOOD, ends=(True, True), solid=True, off=0.0):
    """Carved railing between square posts with lotus-bud heads. `off` moves what stops people outwards, where a gallery is narrow."""
    along_x = abs(z1 - z0) < 1e-6
    a, b = (min(x0, x1), max(x0, x1)) if along_x else (min(z0, z1), max(z0, z1))
    c, T = z0 if along_x else x0, v.trim
    n = max(1, round((b - a) / every))

    def bx(p, q, ya, yb, d):
        v._bx(T, along_x, p, q, ya, yb, c - d, c + d, mat)
    for k in range(n + 1):
        m = a + (b - a) * k / n
        if (k > 0 or ends[0]) and (k < n or ends[1]):
            bx(m - 0.045, m + 0.045, y, y + h + 0.06, 0.045)
            bx(m - 0.06, m + 0.06, y + h + 0.06, y + h + 0.085, 0.06)
            bx(m - 0.04, m + 0.04, y + h + 0.085, y + h + 0.15, 0.04)
            bx(m - 0.022, m + 0.022, y + h + 0.15, y + h + 0.185, 0.022)
        if k < n:
            p, q = m + 0.045, a + (b - a) * (k + 1) / n - 0.045
            bx(p, q, y + h - 0.05, y + h + 0.01, 0.036)
            bx(p, q, y + h - 0.2, y + h - 0.165, 0.022)
            bx(p, q, y + 0.08, y + 0.13, 0.026)
            for f in (0.3, 0.7):
                m2 = p + (q - p) * f
                bx(m2 - 0.02, m2 + 0.02, y + h - 0.165, y + h - 0.05, 0.02)
            bars(v, along_x, c, p, q, y + 0.13, y + h - 0.2, kind, mat, t=0.022, d=0.026)
    if solid:
        v._cbox(along_x, a, b, y, y + h, c + off - 0.15, c + off + 0.15, cam=False)


def beam_frame(v, x0, z0, x1, z1, y, h=0.26, w=0.16, over=0.25, mat=WOOD):
    """Ring of beams on the post heads, their ends crossing at the corners."""
    for z in (z0, z1):
        v.beam((x0 - over, y, z), (x1 + over, y, z), w, h, mat)
    for x in (x0, x1):
        v.beam((x, y - 0.01, z0 - over), (x, y - 0.01, z1 + over), w, h, mat)


def stair(v, z0, z1, x0, x1, y0, y1, n, sides='+', tread=BOARD, mat=WOOD, h=0.92, axis='x', closed=False, low=0.0):
    """Wooden flight between two cheeks, climbing from x0 to x1 and as wide as z0..z1 (`axis='z'` swaps the two). `sides`:
    where a carved rail goes. Unlike `Villa.stair` nothing keeps people from the space below, so flights may be stacked.
    `low`: metres at the foot without rail and cheek on the railed sides, where the steps are taken from the side."""
    sgn, L, r = (1 if x1 > x0 else -1), abs(x1 - x0), (y1 - y0) / n
    g, T = L / (n - 1), v.trim
    X = axis == 'x'

    def P(q, y, lat):
        return (x0 + sgn * q, y, lat) if X else (lat, y, x0 + sgn * q)

    def bx(qa, qb, ya, yb, la, lb, m, **kw):
        a, b = P(qa, ya, la), P(qb, yb, lb)
        T.box(min(a[0], b[0]), ya, min(a[2], b[2]), max(a[0], b[0]), yb, max(a[2], b[2]), m, **kw)
    for k in range(1, n):
        y = y0 + k * r
        bx((k - 1) * g - 0.03, k * g, y - 0.045, y, z0 + 0.05, z1 - 0.05, tread, rot=not X)
        if closed:
            bx((k - 1) * g, (k - 1) * g + 0.018, y - r, y - 0.045, z0 + 0.05, z1 - 0.05, mat)
    if closed:
        bx((n - 1) * g, (n - 1) * g + 0.018, y1 - r, y1 - 0.02, z0 + 0.05, z1 - 0.05, mat)
    s = r / g
    for side, lat in (('-', z0 + 0.03), ('+', z1 - 0.03)):                   # the cheeks
        f = low if low and side in sides else -0.1
        top = [(q, y0 + r + q * s + 0.05) for q in (f, L)]
        kink = (0.33 - r) / s
        poly = [top[0], top[1], (L, y1 - 0.33)] + ([(kink, y0)] if kink > f else []) + [(f, max(y0, y0 + r + f * s - 0.33))]
        poly = [(q, min(y, y1 - 0.002)) for q, y in poly]
        for d in (-0.03, 0.03):
            T.poly([P(q, y, lat + d) for q, y in poly], mat, normal=(0, 0, d) if X else (d, 0, 0))
        for (qa, ya), (qb, yb) in zip(poly, poly[1:] + poly[:1]):
            n2 = ((yb - ya), -(qb - qa))
            nrm = (sgn * n2[0], n2[1], 0) if X else (0, n2[1], sgn * n2[0])
            if abs(n2[0]) + abs(n2[1]) > 1e-4:
                T.poly([P(qa, ya, lat - 0.03), P(qb, yb, lat - 0.03), P(qb, yb, lat + 0.03), P(qa, ya, lat + 0.03)], mat, normal=nrm)
    a, b = sorted((x0 - sgn * g * 0.6, x1))
    ya, yb = (y0, y1) if sgn > 0 else (y1, y0)
    if X:
        v.col.ramp(a, z0, b, z1, ya, yb, 0)
    else:
        v.col.ramp(z0, a, z1, b, ya, yb, 1)
    v.col.ramps[-1].append(1)                                                # nowhere solid: see `ramps` in Villa.ts
    for side in sides:
        lat = z0 + 0.03 if side == '-' else z1 - 0.03
        up = (0, 1, 0)
        q0, q1 = low, L - 0.05
        line = lambda q, u: P(q, y0 + r + q * s + u, lat)                     # noqa: E731
        for u, w, t in ((h, 0.07, 0.06), (h - 0.16, 0.035, 0.03), (0.16, 0.04, 0.04)):
            v.beam(line(q0, u), line(q1, u), w, t, mat, up=up)
        m = max(3, round(L / 0.16))
        for k in range(1, m):
            q = q0 + (q1 - q0) * k / m
            p = P(q, 0, lat)
            T.box(p[0] - 0.012, y0 + r + q * s + 0.17, p[2] - 0.012, p[0] + 0.012, y0 + r + q * s + h - 0.17, p[2] + 0.012, mat)
        for q, yy, top in ((q0 - 0.05, y0, y0 + r + q0 * s + h + 0.1), (q1 + 0.05, y1, y1 + h + 0.12)):
            p = P(q, 0, lat)
            T.box(p[0] - 0.05, yy, p[2] - 0.05, p[0] + 0.05, top, p[2] + 0.05, mat)
            T.box(p[0] - 0.035, top, p[2] - 0.035, p[0] + 0.035, top + 0.08, p[2] + 0.035, mat)
        k = 6                                                                # guards that climb with the flight
        for i in range(k):
            qa, qb = low + (L - low) * i / k, low + (L - low) * (i + 1) / k
            p, q = P(qa, 0, lat - 0.1), P(qb, 0, lat + 0.1)
            v.col.box(min(p[0], q[0]), y0 + qa * s - 0.2, min(p[2], q[2]), max(p[0], q[0]), y0 + qb * s + r + h, max(p[2], q[2]), False)


def frame(v, x0, z0, x1, z1, y0, y1, posts=(), rails=(), t=0.27, w=0.15, mat=WOOD):
    """Timber frame that shows on both faces of a wall: posts at places along it, rails as (height, from, to)."""
    along_x = abs(z1 - z0) < 1e-6
    c = z0 if along_x else x0
    for m in posts:
        v._bx(v.trim, along_x, m - w / 2, m + w / 2, y0, y1, c - t / 2, c + t / 2, mat)
    for (y, a, b) in rails:
        v._bx(v.trim, along_x, a, b, y - 0.06, y + 0.06, c - t / 2 + 0.012, c + t / 2 - 0.012, mat, rot=along_x)


def wainscot(v, x0, z0, x1, z1, y0, y1, out, t=0.2, gaps=(), mat=BOARD):
    """Boards on the lower part of a wall's outside, leaving out the stretches in `gaps`."""
    along_x = abs(z1 - z0) < 1e-6
    a, b, c = (min(x0, x1), max(x0, x1), z0) if along_x else (min(z0, z1), max(z0, z1), x0)
    for (g0, g1) in list(sorted(gaps)) + [(b, b)]:
        if g0 > a:
            v._bx(v.trim, along_x, a, g0, y0, y1, *sorted((c + out * t / 2, c + out * (t / 2 + 0.018))), mat)
            v._bx(v.trim, along_x, a, g0, y1, y1 + 0.05, *sorted((c + out * t / 2, c + out * (t / 2 + 0.04))), WOOD)
        a = g1


# ---------------------------------------------------------------- dressed stone out of doors
class Turned:
    """Hands polygons on with x and z exchanged: stairs that run along x are laid like those that run along z."""

    def __init__(self, geo):
        self.geo = geo

    def poly(self, pts, mat, normal, **how):
        swap = lambda p: (p[2], p[1], p[0])
        self.geo.poly([swap(p) for p in pts], mat, normal=swap(normal), **how)


def hewn(T, x0, y0, z0, x1, y1, z1, k, e=0.014):
    """A dressed stone of the stairs, its upper edges taken off, a hair's breadth away from its neighbours. `k` varies the grain."""
    x0, x1 = x0 + 0.004, x1 - 0.004
    how = dict(tile=1.35 + 0.17 * (k * 7 % 5), rot=k * 5 % 3 == 0)
    a, b, c, d = (x0 + e, y1, z0), (x1 - e, y1, z0), (x1 - e, y1, z1 - e), (x0 + e, y1, z1 - e)
    p, q, r, s = (x0, y1 - e, z0), (x1, y1 - e, z0), (x1, y1 - e, z1), (x0, y1 - e, z1)
    low = lambda t: (t[0], y0, t[2])
    T.poly([a, b, c, d], 'granite', normal=(0, 1, 0), **how)
    T.poly([d, c, r, s], 'granite', normal=(0, 1, 1), **how)
    T.poly([a, d, s, p], 'granite', normal=(-1, 1, 0), **how)
    T.poly([b, c, r, q], 'granite', normal=(1, 1, 0), **how)
    T.poly([s, r, low(r), low(s)], 'granite', normal=(0, 0, 1), **how)


def coping(T, x0, x1, za, ya, zb, yb, h, e=0.016):
    """Long cover stones on a low wall that climbs from (za, ya) to (zb, yb), with open joints between them."""
    n = max(1, round((zb - za) / 0.95))
    for i in range(n):
        p, q = i / n, (i + 1) / n
        z0, z1 = za + (zb - za) * p + (0.005 if i else 0), za + (zb - za) * q - (0.005 if i < n - 1 else 0)
        f = lambda z: ya + (yb - ya) * (z - za) / (zb - za)
        how = dict(tile=1.4 + 0.2 * (i * 3 % 4), rot=i % 3 == 1)
        at = lambda x, up, z: (x, f(z) + up, z)
        T.poly([at(x0 + e, h, z0 + e), at(x1 - e, h, z0 + e), at(x1 - e, h, z1 - e), at(x0 + e, h, z1 - e)], 'granite', normal=(0, 1, 0.3), **how)
        for x, s in ((x0, 1), (x1, -1)):
            T.poly([at(x, 0, z0), at(x, 0, z1), at(x, h - e, z1), at(x, h - e, z0)], 'granite', normal=(-s, 0, 0), **how)
            T.poly([at(x, h - e, z0), at(x, h - e, z1), at(x + s * e, h, z1 - e), at(x + s * e, h, z0 + e)], 'granite', normal=(-s, 1, 0), **how)
        for z, s in ((z0, 1), (z1, -1)):
            T.poly([at(x0, h - e, z), at(x1, h - e, z), at(x1 - e, h, z + s * e), at(x0 + e, h, z + s * e)], 'granite', normal=(0, 1, -s), **how)
            T.poly([at(x0, 0, z), at(x1, 0, z), at(x1, h - e, z), at(x0, h - e, z)], 'granite', normal=(0, 0, -s), **how)
