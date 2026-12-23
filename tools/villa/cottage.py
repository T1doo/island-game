"""One cottage of the residents' village: two full floors under a roof one can see from inside, with everything that makes a
small house look lived in and built by hand (plinth, corner stones, window boxes, shutters, porch, chimney).

Coordinates: the house stands round its own origin, floor at y 0, ridge along x. `S` is the front (+z), `E` the gable at +x.
A house whose gable faces the lane has its door in `E` and is turned when it is put in its place (village_tools.place).
"""
import math

import numpy as np

import arch
from arch import Villa
from thatch import REED, ridge_roll, verge
from village_tools import place, swap

EXT, INT = 0.26, 0.14
F1, C0 = 2.9, 2.66                 # upper floor, and the boards under it
YARD = -0.36                       # the ground in front: two steps down
H = EXT / 2


# what hangs before the windows of each house, and the lengths it is made in
CLOTH = {'hai': 'linen', 'liu': 'coral', 'mi': 'teal', 'tang': 'sand', 'gui': 'sage', 'peng': 'indigo', 'shi': 'sand'}
CURTAINS = (1.0, 1.15, 1.3)


def win(c, w=1.1, sill=0.85, head=2.1, sh=None, panes=2, bar=0.62, **kw):
    """A window with its middle at `c` along the wall; `sh` a pair of shutters of that paint; `bar` a crossbar at that part of its height."""
    return dict(at=c - w / 2, w=w, sill=sill, head=head, kind='glass', panes=panes, transoms=((head - sill) * bar,) if bar else (), shutters=sh, **kw)


def port(c, sill=1.2, w=0.8):
    return dict(at=c - w / 2, w=w, sill=sill, head=sill + w, kind='glass', panes=2, transoms=(w / 2,), round=True)


def door(c, mat, label, w=1.02, head=2.16, hinge='a', look='panel', **kw):
    return dict(at=c - w / 2, w=w, head=head, kind='door', mat=mat, label=label, hinge=hinge, look=look, **kw)


def way(c, w=1.0, head=2.2):
    return dict(at=c - w / 2, w=w, head=head)


class Cottage:
    def __init__(self, name, W, D, low, up, frame='white', knee=2.1, pitch=0.62, inside=('plaster', 'plaster'), floors=('wood_floor', 'wood_floor'), seed=1):
        self.v = Villa(name)
        self.name, self.W, self.D, self.low, self.up, self.frame, self.knee, self.pitch = name, W, D, low, up, frame, knee, pitch
        self.inside, self.floors, self.seed = inside, floors, seed
        self.X, self.Z = W / 2, D / 2
        self.eave = F1 + knee                                      # where wall and roof meet, on the middle of the wall
        self.ridge = self.eave + pitch * self.Z
        self.v.col.extra['indoor'] = [[-self.X, -self.Z, self.X, self.Z, -0.5, self.ridge + 0.3]]

    # ------------------------------------------------------------------ walls
    def walls(self, ops, y0, y1, mat, inside, lm=(0.55, 1.0), skirt=True):
        """The four outside walls of a floor. `ops` = openings by side: N S E W."""
        v, X, Z = self.v, self.X, self.Z
        t0, d0 = len(v.trim.faces), len(v.doors)
        was, arch.FRAME = arch.FRAME, self.frame
        o = lambda s: [dict(q) for q in ops.get(s, [])]                                                      # noqa: E731
        self._side(True, Z, -X - H, X + H, y0, y1, (inside, mat), (lm[1], lm[0]), '+', o('S'), -1, skirt)
        self._side(True, -Z, -X - H, X + H, y0, y1, (mat, inside), lm, '-', o('N'), 1, skirt)
        self._side(False, X, -Z + H, Z - H, y0, y1, (inside, mat), (lm[1], lm[0]), '+', o('E'), -1, skirt)
        self._side(False, -X, -Z + H, Z - H, y0, y1, (mat, inside), lm, '-', o('W'), 1, skirt)
        arch.FRAME = was
        swap([v.trim], 'bronze', self.frame, t0)
        swap([g for g, _ in v.doors[d0:]], 'bronze', 'black_metal')

    def _side(self, along_x, c, a, b, y0, y1, mats, lm, lod, ops, inward, skirt, t=EXT):
        v, first = self.v, len(self.v.doors)
        for q in ops:
            if q.get('kind') == 'door':
                q.setdefault('swing', inward)
        p = (a, c, b, c) if along_x else (c, a, c, b)
        v.wall(*p, y0, y1, t, mats, openings=ops, lm=lm, lod=lod, skirt=skirt)
        if inside_cloth := CLOTH.get(self.name):
            for q in ops:
                if q.get('kind') == 'glass' and not q.get('round') and 0.6 < q.get('sill', 0) < 1.5:
                    self.drape(along_x, c, q, y0, inward, inside_cloth)
        k = first
        for q in sorted(ops, key=lambda q: q['at']):
            if q.get('kind') == 'door':
                self.leaf(v.doors[k][0], along_x, c, q, y0)
                k += 1

    def drape(self, along_x, c, q, y0, inward, cloth):
        """A rod over a window inside, and a curtain drawn aside at each end of it."""
        f, top = c + inward * H, y0 + q['head'] + 0.06
        a, b = q['at'], q['at'] + q['w']
        self.v._bx(self.v.trim, along_x, a - 0.2, b + 0.2, top - 0.008, top + 0.008, *sorted((f + inward * 0.062, f + inward * 0.078)), 'black_metal')
        for x in (a - 0.17, b + 0.17):
            self.v._bx(self.v.trim, along_x, x - 0.008, x + 0.008, top - 0.012, top + 0.012, *sorted((f, f + inward * 0.075)), 'black_metal')
        long = min(CURTAINS, key=lambda n: abs(n - (q['head'] - q['sill'] + 0.02)))
        yaw = {(True, 1): 0, (True, -1): 180, (False, 1): 90, (False, -1): -90}[(along_x, inward)]
        for x, left in ((a + 0.02, True), (b - 0.02, False)):
            # the item is made for the left end as one looks at it from the room; +x of it runs along the wall as `yaw` turns it
            away = left == (yaw in (0, -90))
            self.v.put(f"v_curtain_{cloth}_{round(long * 100)}{'' if away else 'm'}", *((x, top, f + inward * 0.07) if along_x else (f + inward * 0.07, top, x)), yaw)

    def leaf(self, g, along_x, c, q, y0):
        """Joinery on a door leaf: planks with ledges, or stiles, rails and panels, with an iron latch plate."""
        bx, m = self.v._bx, q['mat']
        a, b, top = q['at'] + 0.06, q['at'] + q['w'] - 0.06, y0 + q['head'] - 0.06
        for s in (-1, 1):
            d = lambda p, r: sorted((c + s * p, c + s * r))                                                  # noqa: E731
            if q['look'] == 'plank':
                n = max(4, round((b - a) / 0.13))
                for i in range(1, n):
                    x = a + (b - a) * i / n
                    bx(g, along_x, x - 0.004, x + 0.004, y0 + 0.02, top - 0.02, *d(0.0225, 0.0235), 'black')
                for y in (y0 + 0.28, y0 + 1.04, top - 0.3):
                    bx(g, along_x, a + 0.03, b - 0.03, y - 0.06, y + 0.06, *d(0.0225, 0.042), m)
                for y in (y0 + 0.28, top - 0.3):
                    bx(g, along_x, a, a + 0.55, y - 0.02, y + 0.02, *d(0.042, 0.049), 'black_metal')
            else:
                f = 0.1
                for (p, r, ya, yb) in ((a, a + f, y0 + 0.01, top), (b - f, b, y0 + 0.01, top), (a + f, b - f, y0 + 0.01, y0 + 0.2), (a + f, b - f, y0 + 0.92, y0 + 1.04), (a + f, b - f, top - 0.11, top)):
                    bx(g, along_x, p, r, ya, yb, *d(0.0225, 0.036), m)
                mid = (a + b) / 2
                bx(g, along_x, mid - 0.04, mid + 0.04, y0 + 0.2, top - 0.11, *d(0.0225, 0.036), m)
                for (p, r) in ((a + f, mid - 0.04), (mid + 0.04, b - f)):
                    for (ya, yb) in ((y0 + 0.2, y0 + 0.92), (y0 + 1.04, top - 0.11)):
                        bx(g, along_x, p + 0.035, r - 0.035, ya + 0.035, yb - 0.035, *d(0.0225, 0.031), m)

    # ------------------------------------------------------------------ floors
    def ground(self, ops, plinth='fieldstone', ceiling='larch_board', beams='larch', quoins=None, to=None):
        """`to`: the floor above reaches only as far as this x; beyond it the room is open to the roof."""
        v, X, Z = self.v, self.X, self.Z
        self.to = X - H if to is None else to
        v.slab(-X - H, -Z - H, X + H, Z + H, 0.0, 0.2, self.floors[0], 'concrete', edge=plinth, lm_bottom=0, skip='D')
        p = 0.07                                                   # the plinth stands proud of the wall
        for (a, c, b, d) in ((-X - H - p, Z - H, X + H + p, Z + H + p), (-X - H - p, -Z - H - p, X + H + p, -Z + H), (-X - H - p, -Z + H, -X + H, Z - H), (X - H, -Z + H, X + H + p, Z - H)):
            v.block(a, -2.6, c, b, -0.2, d, plinth, skip='D', lm=0.4, mats={'U': 'stone_grey'}, lod=True)
        self.walls(ops, 0.0, C0, self.low, self.inside[0])
        v.ceiling(-X + H, -Z + H, self.to, Z - H, C0 + 0.022, ceiling) if not getattr(self, 'hole', None) else self._boards(ceiling)
        for i in range(max(2, round(self.W / 1.15))):              # joists
            x = -X + (i + 0.5) * self.W / max(2, round(self.W / 1.15))
            for z0, z1 in self._joist(x) if x < self.to - 0.05 else ():
                v.trim.box(x - 0.055, C0 - 0.16, z0, x + 0.055, C0 + 0.01, z1, beams, 'U')
        if quoins:
            for sx in (-1, 1):
                for sz in (-1, 1):
                    v.quoin(sx * (X + H), sz * (Z + H), 0.0, C0, sx, sz, mat=quoins)

    def _joist(self, x):
        Z = self.Z - H
        h = getattr(self, 'hole', None)
        if h and h[0] - 0.06 < x < h[2] + 0.06:
            return [(-Z, h[1]), (h[3], Z)] if h[1] > -Z + 0.1 else [(h[3], Z)]
        return [(-Z, Z)]

    def _boards(self, mat):
        v, X, Z = self.v, self.X - H, self.Z - H
        for (a, c, b, d) in v._cells(-X, -Z, self.to, Z, [self.hole]):
            v.ceiling(a, c, b, d, C0 + 0.022, mat)

    def steps(self, x_foot, x_head, z0=None, wide=0.94, tread='larch', n=15):
        """Stairs along the back wall from (x_foot) up to (x_head); makes the hole in the floor above. Call before `ground`."""
        z0 = -self.Z + H + 0.02 if z0 is None else z0
        self.stairs = (x_foot, x_head, z0, z0 + wide, tread, n)
        # open almost down to the foot: who comes down has their head under the edge of the floor long before it is that low
        a, b = sorted((x_foot + (0.3 if x_foot < x_head else -0.3), x_head))
        self.hole = (a, z0 - 0.04, b, z0 + wide + 0.02)

    def upper(self, ops, band='white', rail='larch', edge=None):
        """The upper floor: slab with the hole of the stairs, its walls, a band round the outside, railing round the hole."""
        v, X, Z = self.v, self.X, self.Z
        h = getattr(self, 'hole', None)
        v.slab(-X - H, -Z - H, X + H, Z + H, F1, F1 - C0, self.floors[1], 'ceiling', edge=edge or self.up, holes=[h] if h else (), lod=None, skip='D')
        self.walls(ops, F1, self.eave + self.pitch * H, self.up, self.inside[1])
        if band:
            e = 0.028
            for (a, c, b, d) in ((-X - H - e, Z + H, X + H + e, Z + H + e), (-X - H - e, -Z - H - e, X + H + e, -Z - H), (-X - H - e, -Z - H, -X - H, Z + H), (X + H, -Z - H, X + H + e, Z + H)):
                v.trim.box(a, C0 - 0.03, c, b, F1 + 0.04, d, band)
        if h:
            xf, xh, z0, z1, tread, n = self.stairs
            v.stair(z0, z1, xf, xh, 0.0, F1, n, axis='x', tread=tread, open_sides=('+',), rail_h=0.92, timber=rail)
            self.railing(h[0], h[3] + 0.03, h[2], h[3] + 0.03, F1, rail, over=0.07)
            low = h[0] if xf < xh else h[2]                        # the end above the foot of the stairs
            self.railing(low, h[1] + 0.04, low, h[3] + 0.03, F1, rail, ends=(True, False))

    def railing(self, x0, z0, x1, z1, y, mat='larch', h=0.94, solid=True, ends=(True, True), over=0.15):
        """Balusters between square posts under a rounded rail; `ends`: which of its two end posts it makes (a corner needs one); `over`: how far it is solid on its other side (over the stairs: a passage beside them keeps its width)."""
        v, along_x = self.v, abs(z1 - z0) < 1e-6
        a, b = (min(x0, x1), max(x0, x1)) if along_x else (min(z0, z1), max(z0, z1))
        c = z0 if along_x else x0
        bx = lambda p, q, ya, yb, d: v._bx(v.trim, along_x, p, q, ya, yb, c - d, c + d, mat)                 # noqa: E731
        for m in (m for m, on in zip((a, b), ends) if on):
            bx(m - 0.045, m + 0.045, y, y + h + 0.07, 0.045)
            bx(m - 0.058, m + 0.058, y + h + 0.07, y + h + 0.095, 0.058)
        bx(a, b, y + h - 0.045, y + h + 0.01, 0.034)
        bx(a, b, y + 0.08, y + 0.13, 0.024)
        n = max(1, round((b - a) / 0.13))
        for i in range(1, n):
            m = a + (b - a) * i / n
            bx(m - 0.015, m + 0.015, y + 0.13, y + h - 0.045, 0.015)
        if solid:
            v._cbox(along_x, a, b, y, y + h, c - 0.15, c + over, cam=False)

    # ------------------------------------------------------------------ roof
    def under(self, z):
        return self.ridge - self.pitch * abs(z)

    def gables(self, out, inside, xs=None):
        """The triangles over the end walls."""
        v, X, Z = self.v, self.X, self.Z
        y = self.eave + self.pitch * H
        zy = (self.ridge - y) / self.pitch
        for x, s in ((-X, -1), (X, 1)):
            for f, m, w in ((s * H, out, 0.5), (-s * H, inside, 0.9)):
                v.shell.poly([(x + f, y, -zy), (x + f, y, zy), (x + f, self.ridge, 0)], m, lm=w, normal=(math.copysign(1, f), 0, 0))
            v.lod.poly([(x, y, -zy), (x, y, zy), (x, self.ridge, 0)], out, normal=(s, 0, 0))
            self._stack(x, y, zy)

    def _stack(self, x, y, zy):
        for k in range(4):
            q = zy * (1 - (k + 1) / 4) + 0.12
            self.v.col.box(x - 0.15, y + (self.ridge - y) * k / 4, -q, x + 0.15, y + (self.ridge - y) * (k + 1) / 4, q)

    def partition(self, x, ops, inside=('plaster', 'plaster'), z0=None, z1=None):
        """An inside wall across the upper floor, up into the roof."""
        v, Z = self.v, self.Z - H
        a, b = (-Z if z0 is None else z0), (Z if z1 is None else z1)
        y = self.eave
        d0 = len(v.doors)
        ops = [dict(q) for q in ops]
        v.wall(x, a, x, b, F1, y, INT, inside, openings=ops)
        k = d0
        for q in sorted(ops, key=lambda q: q['at']):
            if q.get('kind') == 'door':
                self.leaf(v.doors[k][0], False, x, q, F1)
                k += 1
        swap([g for g, _ in v.doors[d0:]], 'bronze', 'black_metal')
        top = lambda z: self.under(z) - 0.0                                                                  # noqa: E731
        pts = [(a, y), (b, y), (b, top(b))] + ([(0, self.ridge)] if a < 0 < b else []) + [(a, top(a))]
        pts = [p for i, p in enumerate(pts) if math.dist(p, pts[i - 1]) > 1e-3]
        for s, m in ((-1, inside[0]), (1, inside[1])):
            v.shell.poly([(x + s * INT / 2, yy, z) for z, yy in pts], m, lm=0.9, normal=(s, 0, 0))
        v.col.box(x - 0.15, y, max(a, -1.6), x + 0.15, y + 1.0, min(b, 1.6))

    def roof(self, mat='shingle', under='slat', over=(0.42, 0.55), timber='larch', verges='white', ties=2, caps=None):
        """A gable roof one sees from below; thatch with mat='thatch'."""
        v, (ox, oz), P = self.v, over, self.pitch
        x0, x1, half = -self.X - H - ox, self.X + H + ox, self.Z + H + oz
        ye = self.ridge - half * P
        kw = dict(REED, under=under) if mat == 'thatch' else dict(mat=mat, under=under, timber=timber, course=0.27, butt='black' if mat != 'shingle' else 'bronze')
        v.slope((x0, ye, half), (x1, ye, half), (0, -1), P, run=half, rafters=0.66, seed=self.seed, **kw)
        v.slope((x1, ye, -half), (x0, ye, -half), (0, 1), P, run=half, rafters=0.66, seed=self.seed + 1, **kw)
        r0, r1 = (x0, self.ridge, 0), (x1, self.ridge, 0)
        if mat == 'thatch':
            ridge_roll(v, r0, r1)
            for x, o in ((x0, -1), (x1, 1)):
                for s in (-1, 1):
                    verge(v, (x, ye, s * half), (x, self.ridge, 0), (o, 0))
        else:
            v.ridge(r0, r1, 0.28, caps or mat)
            for x in (x0 + 0.03, x1 - 0.03):                       # barge boards, with a turned drop under the ridge
                for s in (-1, 1):
                    v.beam((x, ye + 0.08, s * half), (x, self.ridge + 0.1, 0), 0.05, 0.3, verges)
                v.trim.box(x - 0.05, self.ridge - 0.4, -0.05, x + 0.05, self.ridge + 0.42, 0.05, verges)
                v.trim.box(x - 0.07, self.ridge - 0.46, -0.07, x + 0.07, self.ridge - 0.4, 0.07, verges)
            for s in (-1, 1):
                v.fascia((x0, ye, s * half), (x1, ye, s * half), 0.2, 0.045, verges)
                self.gutter(x0, x1, ye, s * (half + 0.075))
        v.beam((x0 + 0.1, self.ridge - 0.2, 0), (x1 - 0.1, self.ridge - 0.2, 0), 0.12, 0.2, timber)
        for i in range(ties):                                      # tie beams with a king post
            x = -self.X + (i + 1) * self.W / (ties + 1)
            y = self.eave + 0.5
            w = (self.ridge - y) / P
            v.beam((x, y, -w), (x, y, w), 0.11, 0.17, timber)
            v.beam((x, y, 0), (x, self.ridge - 0.25, 0), 0.1, 0.1, timber, up=(0, 0, 1))
            for s in (-1, 1):
                v.beam((x, self.ridge - 0.15, 0), (x, self.eave - 0.1, s * (self.Z - 0.05)), 0.11, 0.16, timber)
                v.beam((x, y + 0.06, s * w * 0.42), (x, self.ridge - 0.55, 0.0), 0.075, 0.075, timber, up=(0, 0, 1))

    def gutter(self, x0, x1, y, z):
        T, g = self.v.trim, [(math.cos(q) * 0.06, math.sin(q) * 0.06) for q in (math.pi + i * math.pi / 5 for i in range(6))]
        for (d0, h0), (d1, h1) in zip(g, g[1:]):
            for s in (1, -1):
                T.poly([(x0, y + h0, z + d0), (x0, y + h1, z + d1), (x1, y + h1, z + d1), (x1, y + h0, z + d0)], 'verdigris', normal=(0, (h0 + h1) * s, (d0 + d1) * s))

    def downpipe(self, x, z, y1, out):
        """From the gutter down to a barrel; `out` = towards the wall (+1 or -1 along z)."""
        v = self.v
        v.beam((x, y1 - 0.04, z), (x, y1 - 0.34, out * (self.Z + H + 0.07)), 0.07, 0.07, 'verdigris', caps=False)
        v.beam((x, y1 - 0.34, out * (self.Z + H + 0.07)), (x, YARD + 1.05, out * (self.Z + H + 0.07)), 0.07, 0.07, 'verdigris', up=(1, 0, 0))
        for y in (0.9, 2.3, 3.7):
            if y < y1 - 0.5:
                v.trim.box(x - 0.05, y, out * (self.Z + H + 0.07) - 0.05, x + 0.05, y + 0.03, out * (self.Z + H + 0.07) + 0.05, 'black_metal')

    # ------------------------------------------------------------------ what stands against the walls
    def chimney(self, x, z, w=0.62, d=0.62, top=0.85, mat='fieldstone', foot=None):
        """A stack from the ground (or `foot`) to over the ridge, with a cap of slabs and two pots."""
        v = self.v
        y0, y1 = (-2.6 if foot is None else foot), self.ridge + top
        v.block(x - w / 2, y0, z - d / 2, x + w / 2, y1, z + d / 2, mat, skip='UD', lm=0.5, lod=True)
        v.block(x - w / 2 - 0.06, y1, z - d / 2 - 0.06, x + w / 2 + 0.06, y1 + 0.1, z + d / 2 + 0.06, 'stone_grey', lm=0.4, collide=False)
        for s in (-1, 1):
            q = s * w * 0.22
            for (r, a, b) in ((0.1, 0.1, 0.36), (0.12, 0.36, 0.41)):
                n = 8
                ring = [(math.cos(i * 2 * math.pi / n) * r, math.sin(i * 2 * math.pi / n) * r) for i in range(n)]
                for i in range(n):
                    (ax, az), (bx, bz) = ring[i], ring[(i + 1) % n]
                    v.trim.poly([(x + q + ax, y1 + a, z + az), (x + q + bx, y1 + a, z + bz), (x + q + bx, y1 + b, z + bz), (x + q + ax, y1 + b, z + az)], 'terracotta', normal=(ax + bx, 0, az + bz))
                v.trim.poly([(x + q + p, y1 + b, z + o) for p, o in ring], 'soot_brick' if b > 0.4 else 'terracotta', normal=(0, 1, 0))
        self.smoke = (x, y1 + 0.5, z)

    def box_of(self, c, w, sill, floor, side='S', mat=None):
        """A flower box on brackets under a window (its flowers: item `v_box_flowers`)."""
        v, mat = self.v, mat or self.frame
        y, o = floor + sill - 0.06, {'S': (self.Z + H, 1), 'N': (-self.Z - H, -1), 'E': (self.X + H, 1), 'W': (-self.X - H, -1)}[side]
        ax = side in 'NS'
        d = lambda p, q: sorted((o[0] + o[1] * p, o[0] + o[1] * q))                                          # noqa: E731
        bx = lambda a, b, ya, yb, p, q, m: v._bx(v.trim, ax, a, b, ya, yb, *d(p, q), m)                      # noqa: E731
        a, b = c - w / 2 - 0.05, c + w / 2 + 0.05
        for (p, q) in ((0.07, 0.09), (0.27, 0.29)):
            bx(a, b, y - 0.22, y - 0.02, p, q, mat)
        for (p, q) in ((a, a + 0.02), (b - 0.02, b)):
            bx(p, q, y - 0.22, y - 0.02, 0.09, 0.27, mat)
        bx(a, b, y - 0.22, y - 0.2, 0.07, 0.29, mat)
        bx(a + 0.02, b - 0.02, y - 0.08, y - 0.05, 0.09, 0.27, 'soil')
        for x in (a + 0.12, b - 0.12):
            bx(x - 0.02, x + 0.02, y - 0.25, y - 0.22, 0.0, 0.28, 'black_metal')
            bx(x - 0.02, x + 0.02, y - 0.42, y - 0.22, 0.0, 0.03, 'black_metal')
        along = o[0] + o[1] * 0.18
        for i in range(max(1, round(w / 0.5))):
            m = a + (b - a) * (i + 0.5) / max(1, round(w / 0.5))
            v.put('v_box_flowers', *((m, y - 0.06, along) if ax else (along, y - 0.06, m)), {'S': 0, 'N': 180, 'E': 90, 'W': -90}[side], o=1)

    def porch(self, side, a, b, deep=2.0, at=0.0, roof='shingle', mat=None, eave=2.2, pitch=0.3, rails=True, steps=1.5, plinth='fieldstone', sides=(True, True), collide=True):
        """A deck before the wall `side` from `a` to `b` along it, under a lean-to roof on posts; `at` = the middle of its steps.
        It is made as a small house of its own, front to +z, and turned into place."""
        p, mat = Villa('porch'), mat or self.frame
        w0, L = 0.0, b - a
        z1 = w0 + deep
        x0, x1 = a, b
        p.slab(x0, w0, x1, z1, -0.02, 0.1, 'deck', 'larch', edge='larch', lm_top=0.8, lm_bottom=0, skip='DN')
        p.block(x0 + 0.06, -2.6, w0, x1 - 0.06, -0.12, z1 - 0.06, plinth, skip='UDN', lm=0.35)
        for k in range(2):
            y = -0.02 - 0.17 * (k + 1)
            p.block(at - steps / 2, -2.6, z1 + k * 0.32, at + steps / 2, y, z1 + (k + 1) * 0.32, 'stone_grey', skip='DN', lm=0.45)
        n = max(1, round((L - 0.3) / 2.1))
        xs = [x0 + 0.14 + (L - 0.28) * i / n for i in range(n + 1)]
        inner = [x for x in xs[1:-1] if abs(x - at) > steps / 2 + 0.05]
        if len(inner) < len(xs) - 2:                                                                          # none stands before the steps
            inner = sorted([*inner, *(x for x in (at - steps / 2 - 0.12, at + steps / 2 + 0.12) if x0 + 0.5 < x < x1 - 0.5 and all(abs(x - q) > 0.5 for q in inner))])
        xs = [xs[0], *inner, xs[-1]]
        n = len(xs) - 1
        zp = z1 - 0.12
        ye = eave
        yp = ye + pitch * 0.36 - 0.02                                                                         # underside over the posts
        for x in xs:
            self.post(p, x, zp, -0.02, yp - 0.16, mat)
        p.trim.box(x0 - 0.05, yp - 0.17, zp - 0.06, x1 + 0.05, yp - 0.01, zp + 0.06, mat)
        for i, x in enumerate(xs):                                                                            # curved braces
            for s in (-1, 1):
                if (i == 0 and s < 0) or (i == n and s > 0):
                    continue
                pts = [(x + s * (0.05 + 0.42 * math.sin(t)), yp - 0.62 + 0.46 * (1 - math.cos(t)), zp) for t in (0, 0.55, 1.05, 1.5)]
                for q0, q1 in zip(pts, pts[1:]):
                    p.beam(q0, q1, 0.05, 0.06, mat, caps=False)
        run = deep + 0.24
        if roof:
            kw = dict(REED, under='bamboo') if roof == 'thatch' else dict(mat=roof, under='larch_board', timber='larch', course=0.25)
            thick = 0.26 if roof == 'thatch' else 0.14
            p.slope((x0 - 0.3, ye, z1 + 0.24), (x1 + 0.3, ye, z1 + 0.24), (0, -1), pitch, run=run, rafters=0.7, seed=self.seed + 9, **dict(kw, thick=thick))
            for x in (x0 - 0.28, x1 + 0.28):
                if roof == 'thatch':
                    verge(p, (x, ye, z1 + 0.24), (x, ye + pitch * run, w0), (math.copysign(1, x - (x0 + x1) / 2), 0))
                else:
                    p.beam((x, ye + 0.06, z1 + 0.24), (x, ye + pitch * run + 0.06, w0), 0.05, 0.22, mat)
            if roof != 'thatch':
                p.fascia((x0 - 0.3, ye, z1 + 0.24), (x1 + 0.3, ye, z1 + 0.24), 0.17, 0.045, mat)
        if rails:
            c = Cottage.railing
            gaps = [(x0 + 0.14, at - steps / 2 - 0.05), (at + steps / 2 + 0.05, x1 - 0.14)]
            hold = self.v
            self.v = p
            for g0, g1 in gaps:
                if g1 - g0 > 0.35:
                    c(self, g0, zp, g1, zp, -0.02, mat, 0.86)
            for on, x in zip(sides, (x0 + 0.14, x1 - 0.14)):
                if on:
                    c(self, x, w0 + 0.06, x, zp, -0.02, mat, 0.86, ends=(True, False))
            self.v = hold
        q, off = {'S': (0, (0, 0, self.Z + H)), 'E': (1, (self.X + H, 0, 0)), 'N': (2, (0, 0, -self.Z - H)), 'W': (3, (-self.X - H, 0, 0))}[side]
        return place(self.v, p, *off, q)

    @staticmethod
    def post(v, x, z, y0, y1, mat, w=0.13):
        T, h = v.trim, w / 2
        T.box(x - h - 0.03, y0, z - h - 0.03, x + h + 0.03, y0 + 0.16, z + h + 0.03, mat)
        T.box(x - h, y0 + 0.16, z - h, x + h, y1 - 0.12, z + h, mat)
        T.box(x - h - 0.02, y0 + 0.92, z - h - 0.02, x + h + 0.02, y0 + 0.97, z + h + 0.02, mat)
        T.box(x - h - 0.035, y1 - 0.12, z - h - 0.035, x + h + 0.035, y1, z + h + 0.035, mat)
        v.col.box(x - h, y0, z - h, x + h, y1, z + h, False)

    def hood(self, side, c, w=1.5, y=2.36, deep=0.85, roof='shingle', mat=None):
        """A small roof on two brackets over a door, with a stone step before it."""
        p, mat = Villa('hood'), mat or self.frame
        pitch = 0.5
        p.slope((c - w / 2, y, deep), (c + w / 2, y, deep), (0, -1), pitch, run=deep, thick=0.1, mat=roof, under='larch_board', timber='larch', course=0.22, collide=False, seed=self.seed)
        for s in (-1, 1):
            x = c + s * (w / 2 - 0.1)
            p.beam((x, y + 0.04, deep - 0.06), (x, y + pitch * deep - 0.02, 0.0), 0.07, 0.09, mat)
            p.beam((x, y - 0.02, deep - 0.1), (x, y - 0.55, 0.04), 0.06, 0.07, mat)
            p.trim.box(x - 0.045, y - 0.7, 0.0, x + 0.045, y + 0.4, 0.07, mat)
            p.beam((c + s * w / 2, y + 0.05, deep), (c + s * w / 2, y + pitch * deep + 0.05, 0.0), 0.035, 0.16, mat)
        for k in range(2):
            p.block(c - 0.75 - 0.1 * k, -2.6, 0.0, c + 0.75 + 0.1 * k, -0.02 - 0.17 * k - (0.0 if k else 0.0), 0.75 + 0.34 * k, 'stone_grey', skip='DN', lm=0.45)
        q, off = {'S': (0, (0, 0, self.Z + H)), 'E': (1, (self.X + H, 0, 0)), 'N': (2, (0, 0, -self.Z - H)), 'W': (3, (-self.X - H, 0, 0))}[side]
        return place(self.v, p, *off, q)


def poly_ring(cx, cy, r, n, a0=0.0):
    return [(cx + math.cos(a0 + i * 2 * math.pi / n) * r, cy + math.sin(a0 + i * 2 * math.pi / n) * r) for i in range(n)]
