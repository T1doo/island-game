"""Architecture helpers: walls with openings, slabs, glazing, doors, stairs, balustrades, pools.

A `Villa` holds the geometry groups that become one GLB plus the collision/gameplay data that becomes its JSON:
  shell  - lightmapped walls, floors, ceilings, roof
  trim   - frames, mullions, treads, rails (lit from the probe volume)
  glass  - glazing
  doors  - one object per moving leaf, origin on the hinge
"""
import math
import random

import numpy as np

from core import Col, Geo
from materials import MATS

FRAME = 'bronze'
MIN_COL = 0.3          # thinnest collider the player cannot tunnel through


class Villa:
    def __init__(self, name):
        self.name = name
        self.shell = Geo('shell', True)
        self.trim = Geo('trim')
        self.glass = Geo('glass')
        self.doors = []                # (Geo, meta)
        self.col = Col()
        self.lod = Geo('lod')          # big boxes only: the outline of the house, for the quick look at a plan (see far.py for the far model)
        self.roofs = []                # tiled and thatched roof planes: (corners, the first two along the eave; material)
        self.ridges = []               # the caps over the lines where they meet: (from, to, width, material)

    # ------------------------------------------------------------ walls
    def wall(self, x0, z0, x1, z1, y0, y1, t=0.2, mats=('plaster', 'plaster'), openings=(), cap=None, lm=(1.0, 1.0),
             open_top=False, collide=True, tile=None, lod=False, skirt=True):
        """Axis-aligned wall centred on its line. `mats` = (face on the -z or -x side, face on the +z or +x side).
        Openings: dict(at=<start along the wall>, w, sill=0, head=2.4, kind='open'|'glass'|'slider'|'door', ...)."""
        along_x = abs(z1 - z0) < 1e-6
        s0, s1 = (min(x0, x1), max(x0, x1)) if along_x else (min(z0, z1), max(z0, z1))
        c = z0 if along_x else x0
        cap = cap or mats[1]
        ht = t / 2

        def solid(a, b, ya, yb):
            if b - a < 1e-4 or yb - ya < 1e-4:
                return
            skip = ('D' if abs(ya - y0) < 1e-6 else '') + ('U' if abs(yb - y1) < 1e-6 and not open_top else '')
            if along_x:
                self.shell.box(a, ya, c - ht, b, yb, c + ht, cap, skip, mats={'N': mats[0], 'S': mats[1]}, lms={'N': lm[0], 'S': lm[1]}, lm=0.35, tile=tile)
            else:
                self.shell.box(c - ht, ya, a, c + ht, yb, b, cap, skip, mats={'W': mats[0], 'E': mats[1]}, lms={'W': lm[0], 'E': lm[1]}, lm=0.35, tile=tile)
            if collide:
                h = max(ht, MIN_COL / 2)
                if along_x:
                    self.col.box(a, ya, c - h, b, yb, c + h)
                else:
                    self.col.box(c - h, ya, a, c + h, yb, b)

        def backing(m, ya, yb):
            """Strip just under the surface behind a joint between two wall pieces. The pieces meet edge to edge with
            different corner heights, and the renderer leaves hairline gaps there: they now show wall, not sky."""
            if yb - ya < 0.02:
                return
            d = ht - 0.003
            self._bx(self.trim, along_x, m - 0.012, m + 0.012, ya, yb, c - d, c + d, mats[0], tile=tile,
                     skip='EWUD' if along_x else 'NSUD', mats={'N': mats[0], 'S': mats[1], 'W': mats[0], 'E': mats[1]})

        cur = s0
        for op in sorted(openings, key=lambda o: o['at']):
            a, b = op['at'], op['at'] + op['w']
            sill, head = y0 + op.get('sill', 0.0), min(y1, y0 + op.get('head', 2.4))
            for m in (a, b):
                if s0 + 0.012 < m < s1 - 0.012:
                    backing(m, y0, sill)
                    backing(m, head, y1)
            solid(cur, a, y0, y1)
            solid(a, b, y0, sill)
            solid(a, b, head, y1)
            rise = op.get('arch', 0.0)                  # the top `rise` metres of the opening are an arch
            if rise:
                op['_y0'] = sill
                self._arch(op, along_x, c, a, b, head - rise, head, t, mats, lm, lod)
            self._fill(op, along_x, c, a, b, sill, head - rise, t)
            if op.get('vault') or op.get('round'):
                self._vault(op, along_x, c, a, b, sill, head, ht, mats, cap, lm, tile, lod)
            elif op.get('kind') == 'glass' and lod in ('-', '+') and sill > y0 + 0.2:
                self._window_trim(along_x, c, a, b, sill, head, ht, -1 if lod == '-' else 1, arched=bool(rise))
                if op.get('shutters'):
                    self._shutters(along_x, c, a, b, sill, head, rise, ht, -1 if lod == '-' else 1, op['shutters'])
            cur = b
        solid(cur, s1, y0, y1)
        if skirt:
            self._skirting(along_x, c, s0, s1, y0, ht, mats, lm, openings)
        if lod:
            if along_x:
                self.lod.box(s0, y0, c - ht, s1, y1, c + ht, mats[0] if lod == '-' else mats[1])
            else:
                self.lod.box(c - ht, y0, s0, c + ht, y1, s1, mats[0] if lod == '-' else mats[1])

    def _arch(self, op, along_x, c, a, b, spring, head, t, mats, lm, lod, n=14):
        """Closes the corners of an opening above `spring` into a half ellipse: wall faces, soffit, stone surround,
        and a fanlight when the opening is glazed. `surround` (metres) is the width of the dressed stone, 0 for none."""
        ht, mid, rx, ry = t / 2, (a + b) / 2, (b - a) / 2, head - spring

        def P(s, y, d):
            return (s, y, d) if along_x else (d, y, s)

        def at(k, grow=0.0):
            q = math.pi * (1 - k / n)
            return mid + (rx + grow) * math.cos(q), spring + (ry + grow) * math.sin(q)
        pts = [at(k) for k in range(n + 1)]
        h = n // 2
        for side in (0, 1):
            d = c + (ht if side else -ht)
            nrm = P(0, 0, 1 if side else -1)
            for corner, arc in ((a, pts[:h + 1]), (b, pts[:h - 1:-1])):
                self.shell.poly([P(mid, head, d), P(corner, head, d)] + [P(s, y, d) for s, y in arc[:-1]], mats[side], lm=lm[side], normal=nrm)
        for k in range(n):                                     # the curved soffit through the wall
            (s0, ya), (s1, yb) = pts[k], pts[k + 1]
            self.trim.poly([P(s0, ya, c - ht), P(s1, yb, c - ht), P(s1, yb, c + ht), P(s0, ya, c + ht)], op.get('soffit', mats[1]),
                           normal=P(mid - (s0 + s1) / 2, spring - (ya + yb) / 2 - 0.01, 0))
        w = op.get('surround', 0.13 if lod in ('-', '+') else 0.0)
        if w:
            sides = {'-': (0,), '+': (1,)}.get(lod, (0, 1))
            for side in sides:
                sg = 1 if side else -1
                d0, d1 = c + sg * (ht - 0.004), c + sg * (ht + 0.028)
                for k in range(n):
                    i0, i1, o0, o1 = at(k), at(k + 1), at(k, w), at(k + 1, w)
                    self.trim.poly([P(*i0, d1), P(*i1, d1), P(*o1, d1), P(*o0, d1)], 'travertine', normal=P(0, 0, sg))
                    self.trim.poly([P(*o0, d0), P(*o1, d0), P(*o1, d1), P(*o0, d1)], 'travertine', normal=P(o0[0] - mid, o0[1] - spring + 0.01, 0))
                    self.trim.poly([P(*i0, d0), P(*i1, d0), P(*i1, d1), P(*i0, d1)], 'travertine', normal=P(mid - i0[0], spring - i0[1] - 0.01, 0))
                if op.get('sides', True) and op.get('_y0') is not None:
                    for q0, q1 in ((a - w, a), (b, b + w)):
                        self._bx(self.trim, along_x, q0, q1, op['_y0'], spring, min(d0, d1), max(d0, d1), 'travertine')
                ks = 0.09                                       # keystone
                self._bx(self.trim, along_x, mid - ks, mid + ks, head - 0.015, head + w + 0.05, min(d0, d1 + sg * 0.02), max(d0, d1 + sg * 0.02), 'travertine')
        if op.get('kind', 'open') != 'open':
            f = [at(k, -0.03) for k in range(n + 1)]
            self.glass.poly([P(s, y, c) for s, y in f], 'glass')
            for k in range(n):
                (s0, ya), (s1, yb) = f[k], f[k + 1]
                self.beam(P(s0, ya, c), P(s1, yb, c), 0.09, 0.06, FRAME, up=P(s0 - mid, ya - spring + 0.01, 0), caps=False)
            for q in ((0.0,) if b - a < 1.7 else (-0.5, 0.0, 0.5)):   # glazing bars fanning out
                s1, y1 = mid + (rx - 0.05) * math.sin(q * math.pi / 2), spring + (ry - 0.05) * math.cos(q * math.pi / 2)
                self.beam(P(mid + 0.12 * rx * math.sin(q * math.pi / 2), spring + 0.02, c), P(s1, y1, c), 0.05, 0.035, FRAME, up=P(1, 0, 0), caps=False)
            self._cbox(along_x, a, b, spring, head, c - MIN_COL / 2, c + MIN_COL / 2, cam=False)

    def _skirting(self, along_x, c, s0, s1, y0, ht, mats, lm, openings, h=0.075, th=0.014):
        """Walnut skirting board along the room sides of a plastered wall (room sides are the ones with full lightmap detail)."""
        gaps = sorted((o['at'], o['at'] + o['w']) for o in openings if o.get('sill', 0.0) < 0.1)
        for side in (0, 1):
            if lm[side] < 1.0 or not mats[side].startswith('plaster'):
                continue
            f = c + (ht if side else -ht)
            cur = s0
            for a, b in gaps + [(s1, s1)]:
                if a - cur > 0.03:
                    self._bx(self.trim, along_x, cur, a, y0, y0 + h, min(f, f + (th if side else -th)), max(f, f + (th if side else -th)), 'walnut',
                             rot=not along_x, skip='D' + (('N' if side else 'S') if along_x else ('W' if side else 'E')))
                cur = max(cur, b)

    def _window_trim(self, along_x, c, a, b, sill, head, ht, out, arched=False):
        """Window dressing: a stone sill with a drip nose and a slim bronze hood outside, a timber board inside."""
        T = self.trim

        def across(p, q):                    # p, q measured from the wall's centre line towards the outside
            return (min(c + out * p, c + out * q), max(c + out * p, c + out * q))
        self._bx(T, along_x, a, b, sill, sill + 0.02, *across(0.045, ht), 'travertine', skip='D')
        self._bx(T, along_x, a - 0.07, b + 0.07, sill - 0.045, sill + 0.02, *across(ht - 0.005, ht + 0.06), 'travertine')
        for (p, q, ya, yb) in () if arched else ((a - 0.04, a, sill + 0.02, head), (b, b + 0.04, sill + 0.02, head), (a - 0.04, b + 0.04, head, head + 0.04)):
            self._bx(T, along_x, p, q, ya, yb, *across(ht - 0.005, ht + 0.05), FRAME)
        self._bx(T, along_x, a - 0.05, b + 0.05, sill - 0.022, sill + 0.012, *across(-ht + 0.005, -ht - 0.035), 'oak')
        self._bx(T, along_x, a, b, sill, sill + 0.012, *across(-0.045, -ht), 'oak', skip='D')

    def _shutters(self, along_x, c, a, b, sill, head, rise, ht, out, mat, gap=0.14):
        """Pair of louvred shutters folded back against the wall beside a window; their tops follow its arch."""
        T, hw = self.trim, (b - a) / 2
        d0, d1 = c + out * (ht + 0.012), c + out * (ht + 0.05)
        spring, y0 = head - rise, sill + 0.02
        n = (0, 0, out) if along_x else (out, 0, 0)

        def P(s, y, d):
            return (s, y, d) if along_x else (d, y, s)

        def top(u):                                                # height of the leaf at u from its hinges
            if not rise:
                return head
            r = (hw * hw + rise * rise) / (2 * rise)
            x = hw - u
            return spring + math.sqrt(max(0.0, r * r - x * x)) - (r - rise)
        for hinge, way in ((a - gap, -1), (b + gap, 1)):
            def S(u):
                return hinge + way * u

            def bx(u0, u1, ya, yb, da, db, **kw):
                self._bx(T, along_x, min(S(u0), S(u1)), max(S(u0), S(u1)), ya, yb, min(da, db), max(da, db), mat, **kw)
            f = 0.055
            ym = y0 + (spring - y0) * 0.5
            for (u0, u1) in ((0, f), (hw - f, hw)):                # stiles
                bx(u0, u1, y0, spring, d0, d1)
            for (ya, yb) in ((y0, y0 + 0.09), (ym - 0.035, ym + 0.035), (spring - 0.07, spring)):
                bx(f, hw - f, ya, yb, d0, d1)
            for (ya, yb) in ((y0 + 0.09, ym - 0.035), (ym + 0.035, spring - 0.07)):
                k = max(2, round((yb - ya) / 0.062))
                for i in range(k):                                 # sloping louvres
                    q, r = ya + (yb - ya) * i / k, ya + (yb - ya) * (i + 1) / k
                    T.poly([P(S(f), q, d0 + (d1 - d0) * 0.85), P(S(hw - f), q, d0 + (d1 - d0) * 0.85), P(S(hw - f), r + 0.006, d0 + (d1 - d0) * 0.15), P(S(f), r + 0.006, d0 + (d1 - d0) * 0.15)], mat, normal=n)
            if rise:                                               # solid head under the curve
                us = [hw * i / 6 for i in range(7)]
                T.poly([P(S(u), top(u), d1) for u in us] + [P(S(hw), spring, d1), P(S(0), spring, d1)], mat, normal=n)
                for u0, u1 in zip(us, us[1:]):
                    T.poly([P(S(u0), top(u0), d0), P(S(u1), top(u1), d0), P(S(u1), top(u1), d1), P(S(u0), top(u0), d1)], mat, normal=(0, 1, 0))
                T.poly([P(S(hw), spring, d0), P(S(hw), top(hw), d0), P(S(hw), top(hw), d1), P(S(hw), spring, d1)], mat, normal=(way, 0, 0) if along_x else (0, 0, way))
            for y in (y0 + 0.2, spring - 0.2):                     # strap hinges
                self._bx(T, along_x, min(S(-0.03), S(0.2)), max(S(-0.03), S(0.2)), y - 0.015, y + 0.015, min(d1, d1 + out * 0.006), max(d1, d1 + out * 0.006), 'black_metal')

    def _vault(self, op, along_x, c, a, b, sill, head, ht, mats, cap, lm, tile, lod, n=9):
        """Rounds off an opening: `vault=<rise>` curves its head, `round=True` makes the whole opening a circle (or an ellipse).
        The corners are filled with wall, a slim frame follows the curve and dressed stones go round it outside."""
        m, hw = (a + b) / 2, (b - a) / 2
        full = bool(op.get('round'))
        rise = (head - sill) / 2 if full else float(op['vault'])

        def at(s, y, d):
            return (s, y, d) if along_x else (d, y, s)

        def curve(k, grow=0.0, up=1):                      # k from 0 (springing) to n (crown)
            t = math.pi / 2 * k / n
            return (hw + grow) * math.cos(t), up * (rise + grow) * math.sin(t)
        for up in ((1, -1) if full else (1,)):
            spring = head - rise if up > 0 else sill + rise
            edge = head if up > 0 else sill
            for sx in (-1, 1):
                arc = [(m + sx * curve(k, up=up)[0], spring + curve(k, up=up)[1]) for k in range(n + 1)]
                for side in (0, 1):                        # the corner between the curve and the square opening, both faces
                    d = c + (ht if side else -ht)
                    nrm = (0, 0, 1 if side else -1) if along_x else (1 if side else -1, 0, 0)
                    self.shell.poly([at(m + sx * hw, edge, d)] + [at(s, y, d) for s, y in reversed(arc)], mats[side], lm=lm[side], tile=tile, normal=nrm)
                self._bx(self.trim, along_x, *sorted((m + sx * hw, m + sx * hw * 0.45)), edge - 0.012, edge + 0.012, c - ht + 0.003, c + ht - 0.003, mats[0],
                         skip='EWUD' if along_x else 'NSUD', mats={'N': mats[0], 'S': mats[1], 'W': mats[0], 'E': mats[1]})
                for k in range(n):                         # reveal, then the frame that follows it
                    (s0, y0), (s1, y1) = arc[k], arc[k + 1]
                    into = at(2 * m - s0 - s1, 2 * spring - y0 - y1, 0.0)
                    self.shell.poly([at(s0, y0, c - ht), at(s0, y0, c + ht), at(s1, y1, c + ht), at(s1, y1, c - ht)], cap, lm=0.35, normal=into)
                    if op.get('kind') == 'glass':
                        g = [curve(q, -0.055, up) for q in (k, k + 1)]
                        i0, i1 = [(m + sx * q[0], spring + q[1]) for q in g]
                        for side in (-1, 1):
                            nrm = (0, 0, side) if along_x else (side, 0, 0)
                            d = c + side * 0.045
                            self.trim.poly([at(s0, y0, d), at(s1, y1, d), at(*i1, d), at(*i0, d)], FRAME, normal=nrm)
                        self.trim.poly([at(*i0, c - 0.045), at(*i0, c + 0.045), at(*i1, c + 0.045), at(*i1, c - 0.045)], FRAME, normal=into)
        if lod not in ('-', '+'):
            return
        out = -1 if lod == '-' else 1
        f, w = c + out * ht, 0.15
        T, stone = self.trim, 'travertine'

        def stones(s0, y0, s1, y1, S0, Y0, S1, Y1, proud, mid):
            """One wedge stone: inner edge (s0,y0)-(s1,y1), outer edge (S0,Y0)-(S1,Y1), standing `proud` of the wall."""
            d = f + out * proud
            nrm = (0, 0, out) if along_x else (out, 0, 0)
            T.poly([at(s0, y0, d), at(s1, y1, d), at(S1, Y1, d), at(S0, Y0, d)], stone, normal=nrm)
            for (p, q) in (((s0, y0), (s1, y1)), ((S0, Y0), (S1, Y1)), ((s0, y0), (S0, Y0)), ((s1, y1), (S1, Y1))):
                away = ((p[0] + q[0]) / 2 - mid[0], (p[1] + q[1]) / 2 - mid[1])
                T.poly([at(*p, f - out * 0.004), at(*q, f - out * 0.004), at(*q, d), at(*p, d)], stone, normal=at(away[0], away[1], 0.0))
        for up in ((1, -1) if full else (1,)):
            spring = head - rise if up > 0 else sill + rise
            for sx in (-1, 1):
                for k in range(n):
                    e = 0.03 / n                            # open joints between the stones
                    q = [curve(k + e, 0.0, up), curve(k + 1 - e, 0.0, up), curve(k + e, w, up), curve(k + 1 - e, w, up)]
                    q = [(m + sx * u, spring + v) for u, v in q]
                    mid = (sum(u for u, _ in q) / 4, sum(v for _, v in q) / 4)
                    stones(*q[0], *q[1], *q[2], *q[3], 0.03, mid)
        if not full:
            spring = head - rise
            for sx in (-1, 1):                              # jambs down to the sill, on a small impost
                p, q = sorted((m + sx * hw, m + sx * (hw + w)))
                y0 = max(sill, sill + (0.02 if sill > 0 else 0))
                self._bx(T, along_x, p, q, y0, spring - 0.07, *sorted((f - out * 0.004, f + out * 0.03)), stone, rot=True)
                self._bx(T, along_x, p - 0.02, q + 0.02, spring - 0.07, spring, *sorted((f - out * 0.004, f + out * 0.055)), stone)
            y = head                                        # keystone
            stones(m - 0.07, y - 0.012, m + 0.07, y - 0.012, m - 0.11, y + w + 0.07, m + 0.11, y + w + 0.07, 0.07, (m, y + w / 2))
            if sill > 0.2 and op.get('kind') == 'glass':
                self._bx(T, along_x, a - w - 0.03, b + w + 0.03, sill - 0.06, sill + 0.02, *sorted((c + out * 0.045, f + out * 0.08)), stone)
                self._bx(T, along_x, a - 0.05, b + 0.05, sill - 0.022, sill + 0.012, *sorted((c - out * 0.045, c - out * (ht + 0.035))), 'oak')

    def band(self, x0, z0, x1, z1, y0, y1, out, t=0.3, mat='travertine'):
        """Stone string course over a floor edge, along an outside wall's line. `out` = -1 or 1: the outer side."""
        along_x = abs(z1 - z0) < 1e-6
        a, b = (min(x0, x1), max(x0, x1)) if along_x else (min(z0, z1), max(z0, z1))
        c = z0 if along_x else x0
        f = c + out * t / 2
        for (ya, yb, proud) in ((y0, y1 - 0.05, 0.02), (y1 - 0.05, y1, 0.05)):
            self._bx(self.trim, along_x, a, b, ya, yb, min(f - out * t * 0.55, f + out * proud), max(f - out * t * 0.55, f + out * proud), mat, rot=not along_x)

    def quoin(self, x, z, y0, y1, sx, sz, t=0.3, w=0.34, mat='travertine', course=0.42):
        """Dressed corner stones where two outside walls meet at (x, z); sx, sz = -1 or 1 point outwards. Long and short in turn."""
        n = max(1, round((y1 - y0) / course))
        ox, oz = x + sx * (t / 2 + 0.018), z + sz * (t / 2 + 0.018)
        for k in range(n):
            ya, yb = y0 + (y1 - y0) * k / n + 0.004, y0 + (y1 - y0) * (k + 1) / n - 0.004
            a, b = (w, w * 0.62) if k % 2 else (w * 0.62, w)
            self.trim.box(min(ox, ox - sx * a), ya, min(oz, oz - sz * b), max(ox, ox - sx * a), yb, max(oz, oz - sz * b), mat)
        self.trim.box(min(x, ox - sx * 0.006), y0, min(z, oz - sz * 0.006), max(x, ox - sx * 0.006), y1, max(z, oz - sz * 0.006), mat)

    # box helpers that work for either wall direction: (a..b along the wall, d0..d1 across it)
    @staticmethod
    def _bx(geo, along_x, a, b, y0, y1, d0, d1, mat, **kw):
        if along_x:
            geo.box(a, y0, d0, b, y1, d1, mat, **kw)
        else:
            geo.box(d0, y0, a, d1, y1, b, mat, **kw)

    def _cbox(self, along_x, a, b, y0, y1, d0, d1, cam=True):
        if along_x:
            return self.col.box(a, y0, d0, b, y1, d1, cam)
        return self.col.box(d0, y0, a, d1, y1, b, cam)

    def _pane(self, geo, along_x, a, b, y0, y1, d):
        """Single sheet of glass (drawn double sided by the game)."""
        if along_x:
            geo.poly([(a, y0, d), (b, y0, d), (b, y1, d), (a, y1, d)], 'glass')
        else:
            geo.poly([(d, y0, a), (d, y0, b), (d, y1, b), (d, y1, a)], 'glass')

    def _frame(self, geo, along_x, a, b, y0, y1, c, fw=0.055, fd=0.09, mat=FRAME, bottom=True):
        """Rectangular frame around an opening, centred on the wall line."""
        d0, d1 = c - fd / 2, c + fd / 2
        self._bx(geo, along_x, a, a + fw, y0, y1, d0, d1, mat)
        self._bx(geo, along_x, b - fw, b, y0, y1, d0, d1, mat)
        self._bx(geo, along_x, a + fw, b - fw, y1 - fw, y1, d0, d1, mat)
        if bottom:
            self._bx(geo, along_x, a + fw, b - fw, y0, y0 + fw, d0, d1, mat)

    def _fill(self, op, along_x, c, a, b, y0, y1, t):
        kind = op.get('kind', 'open')
        if kind == 'open':
            return
        if kind == 'glass':
            self._frame(self.trim, along_x, a, b, y0, y1, c)
            n = op.get('panes') or max(1, round((b - a) / op.get('pane', 1.6)))
            for k in range(1, n):
                m = a + (b - a) * k / n
                self._bx(self.trim, along_x, m - 0.025, m + 0.025, y0 + 0.055, y1 - 0.055, c - 0.045, c + 0.045, FRAME)
            for tr in op.get('transoms', ()):
                self._bx(self.trim, along_x, a + 0.055, b - 0.055, y0 + tr - 0.025, y0 + tr + 0.025, c - 0.045, c + 0.045, FRAME)
            self._pane(self.glass, along_x, a + 0.03, b - 0.03, y0 + 0.03, y1 - 0.03, c)
            self._cbox(along_x, a, b, y0, y1, c - MIN_COL / 2, c + MIN_COL / 2, cam=False)
        elif kind == 'slider':
            # n panels; the ones listed in `slide` are doors that glide over their neighbour: {index: direction}
            n = op.get('panels', 2)
            slide = op.get('slide', {0: 1})
            pw = (b - a) / n
            self._frame(self.trim, along_x, a, b, y0, y1, c, fd=0.14, bottom=False)
            self._bx(self.trim, along_x, a, b, y0, y0 + 0.012, c - 0.07, c + 0.07, op.get('track', 'steel'))       # floor track
            for k in range(n):
                pa, pb = a + pw * k, a + pw * (k + 1)
                moving = k in slide
                d = c + (0.035 if moving else -0.035)
                if moving:
                    g = Geo(f'door_{len(self.doors)}')
                    self._frame(g, along_x, pa, pb, y0 + 0.012, y1 - 0.055, d, fw=0.05, fd=0.05)
                    self._pane(g, along_x, pa + 0.03, pb - 0.03, y0 + 0.04, y1 - 0.08, d)
                    hx = pb - 0.1 if slide[k] < 0 else pa + 0.1      # pull handle on the leading edge
                    for side in (-1, 1):
                        self._bx(g, along_x, hx - 0.012, hx + 0.012, y0 + 0.9, y0 + 1.25, d + side * 0.03 - 0.012, d + side * 0.03 + 0.012, 'steel')
                    g.origin = (pa, y0, d) if along_x else (d, y0, pa)
                    travel = slide[k] * (pw - 0.06)
                    ci = self._cbox(along_x, pa, pb, y0, y1, c - MIN_COL / 2, c + MIN_COL / 2, cam=False)
                    mid = (pa + pb) / 2
                    self.doors.append((g, dict(type='slide', slide=[travel, 0.0] if along_x else [0.0, travel], box=ci,
                                               at=[mid, c] if along_x else [c, mid], y=y0, w=pw, label=op.get('label', '玻璃门'))))
                else:
                    self._frame(self.trim, along_x, pa, pb, y0 + 0.012, y1 - 0.055, d, fw=0.05, fd=0.05)
                    self._pane(self.glass, along_x, pa + 0.03, pb - 0.03, y0 + 0.04, y1 - 0.08, d)
                    self._cbox(along_x, pa, pb, y0, y1, c - MIN_COL / 2, c + MIN_COL / 2, cam=False)
        elif kind == 'door':
            self._door(op, along_x, c, a, b, y0, y1, t)

    def _door(self, op, along_x, c, a, b, y0, y1, t):
        mat = op.get('mat', 'teak')
        fw = 0.05
        # lining through the wall thickness
        self._bx(self.trim, along_x, a, a + fw, y0, y1, c - t / 2 - 0.012, c + t / 2 + 0.012, mat)
        self._bx(self.trim, along_x, b - fw, b, y0, y1, c - t / 2 - 0.012, c + t / 2 + 0.012, mat)
        self._bx(self.trim, along_x, a + fw, b - fw, y1 - fw, y1, c - t / 2 - 0.012, c + t / 2 + 0.012, mat)
        la, lb = a + fw + 0.004, b - fw - 0.004
        top = y1 - fw - 0.004
        hinge_at_a = op.get('hinge', 'a') == 'a'
        swing = op.get('swing', 1)                     # +1 opens towards the + side of the wall
        th = 0.045
        d0 = c - th / 2
        g = Geo(f'door_{len(self.doors)}')
        style = op.get('style', 'panel')
        if style == 'glass':
            self._frame(g, along_x, la, lb, y0 + 0.008, top, c, fw=0.09, fd=th, mat=mat)
            self._pane(g, along_x, la + 0.07, lb - 0.07, y0 + 0.09, top - 0.07, c)
        else:
            self._bx(g, along_x, la, lb, y0 + 0.008, top, d0, d0 + th, mat, rot=True)
            if style == 'slats':                         # shallow vertical grooves
                n = max(3, round((lb - la) / 0.14))
                for k in range(1, n):
                    m = la + (lb - la) * k / n
                    for side in (-1, 1):
                        self._bx(g, along_x, m - 0.006, m + 0.006, y0 + 0.05, top - 0.05, c + side * (th / 2) - 0.002, c + side * (th / 2) + 0.002, 'bronze')
        # lever handles on both faces
        hx = lb - 0.07 if hinge_at_a else la + 0.07
        hd = -1 if hinge_at_a else 1
        for side in (-1, 1):
            f0 = c + side * (th / 2)
            self._bx(g, along_x, hx - 0.012, hx + 0.012, y0 + 1.0, y0 + 1.024, min(f0, f0 + side * 0.05), max(f0, f0 + side * 0.05), 'brass')
            self._bx(g, along_x, min(hx, hx + hd * 0.11), max(hx, hx + hd * 0.11), y0 + 1.0, y0 + 1.022, f0 + side * 0.05 - 0.009, f0 + side * 0.05 + 0.009, 'brass')
        hp = la if hinge_at_a else lb
        g.origin = (hp, y0, c) if along_x else (c, y0, hp)
        # leaf direction from the hinge, and the side it opens to
        d = np.array([1.0, 0.0]) if along_x else np.array([0.0, 1.0])
        if not hinge_at_a:
            d = -d
        nrm = (np.array([0.0, 1.0]) if along_x else np.array([1.0, 0.0])) * swing
        ang = 1.0 if (abs(nrm[0] - d[1]) < 1e-6 and abs(nrm[1] + d[0]) < 1e-6) else -1.0
        ci = self._cbox(along_x, a, b, y0, y1, c - MIN_COL / 2, c + MIN_COL / 2)
        mid = (a + b) / 2
        # the hinge is written out as well: mesh compression moves a node's origin to the middle of its mesh
        self.doors.append((g, dict(type='swing', open=round(ang * op.get('angle', 1.5), 3), box=ci, at=[mid, c] if along_x else [c, mid], y=y0,
                                   w=b - a, label=op.get('label', '门'), hinge=[round(hp, 3), round(c, 3)] if along_x else [round(c, 3), round(hp, 3)])))

    # ------------------------------------------------------------ slabs
    @staticmethod
    def _cells(x0, z0, x1, z1, holes):
        """Rectangle minus rectangular holes, as a few boxes."""
        xs = sorted({x0, x1, *[min(max(h[0], x0), x1) for h in holes], *[min(max(h[2], x0), x1) for h in holes]})
        zs = sorted({z0, z1, *[min(max(h[1], z0), z1) for h in holes], *[min(max(h[3], z0), z1) for h in holes]})
        rows = []
        for j in range(len(zs) - 1):
            zc = (zs[j] + zs[j + 1]) / 2
            runs, start = [], None
            for i in range(len(xs) - 1):
                xc = (xs[i] + xs[i + 1]) / 2
                solid = not any(h[0] < xc < h[2] and h[1] < zc < h[3] for h in holes)
                if solid and start is None:
                    start = xs[i]
                if not solid and start is not None:
                    runs.append((start, xs[i]))
                    start = None
            if start is not None:
                runs.append((start, xs[-1]))
            rows.append((zs[j], zs[j + 1], runs))
        out = []
        open_runs = {}
        for za, zb, runs in rows:          # merge identical runs of neighbouring rows
            nxt = {}
            for r in runs:
                if r in open_runs:
                    nxt[r] = open_runs.pop(r)
                else:
                    nxt[r] = za
            for r, zstart in open_runs.items():
                out.append((r[0], zstart, r[1], za))
            open_runs = nxt
        for r, zstart in open_runs.items():
            out.append((r[0], zstart, r[1], z1))
        return out

    def slab(self, x0, z0, x1, z1, top, thick, top_mat, bottom_mat='ceiling', edge='plaster', holes=(), lm_top=1.0, lm_bottom=0.7,
             collide=True, skip='', tile=None, rot=None, lod=False, shade=False):
        """Horizontal slab (floor, ceiling, roof, terrace) with optional rectangular holes. `shade` for a roof over rooms."""
        for (a, c, b, d) in self._cells(x0, z0, x1, z1, holes):
            self.shell.box(a, top - thick, c, b, top, d, edge, skip, mats={'U': top_mat, 'D': bottom_mat}, lms={'U': lm_top, 'D': lm_bottom}, lm=0.6, tile=tile, rot=rot)
            if collide:
                self.col.box(a, top - thick, c, b, top, d)
            if lod:
                self.lod.box(a, top - thick, c, b, top, d, top_mat if lod == 'top' else edge)
            if shade:
                # shadows are drawn from faces turned away from the sun: with only the ceiling for that, a strip of sun gets
                # in above the walls. This one lies out of sight just under the top of the slab
                self.trim.poly([(a, top - 0.02, c), (b, top - 0.02, c), (b, top - 0.02, d), (a, top - 0.02, d)], 'bronze', normal=(0, -1, 0))

    def finish(self, x0, z0, x1, z1, top, mat, t=0.012, tile=None, rot=None, lm=1.0):
        """Thin floor finish laid on a slab (a different floor material in one room)."""
        self.shell.box(x0, top - t, z0, x1, top, z1, mat, 'D', lm=0.2, lms={'U': lm}, tile=tile, rot=rot)

    def ceiling(self, x0, z0, x1, z1, y, mat='slat', t=0.03, tile=None, rot=None):
        """Dropped ceiling panel just under a slab (timber slats over a room)."""
        self.shell.box(x0, y - t, z0, x1, y, z1, mat, 'U', lm=0.25, lms={'D': 0.7}, tile=tile, rot=rot)

    def block(self, x0, y0, z0, x1, y1, z1, mat, skip='', lm=1.0, mats=None, collide=True, cam=True, tile=None, rot=None, lod=False):
        self.shell.box(x0, y0, z0, x1, y1, z1, mat, skip, lm=lm, mats=mats, tile=tile, rot=rot)
        if collide:
            self.col.box(x0, y0, z0, x1, y1, z1, cam)
        if lod:
            self.lod.box(x0, y0, z0, x1, y1, z1, mat)

    # ------------------------------------------------------------ balustrades and rails
    def balustrade(self, x0, z0, x1, z1, y, h=1.05, rail='teak', glass=True):
        """Glass balustrade with a slim top rail along an axis-aligned line."""
        along_x = abs(z1 - z0) < 1e-6
        a, b = (min(x0, x1), max(x0, x1)) if along_x else (min(z0, z1), max(z0, z1))
        c = z0 if along_x else x0
        if glass:
            self._pane(self.glass, along_x, a, b, y + 0.04, y + h - 0.02, c)
            n = max(1, round((b - a) / 1.4))
            for k in range(n + 1):                       # stainless shoes holding the glass
                m = a + (b - a) * k / n
                m = min(max(m, a + 0.04), b - 0.04)
                self._bx(self.trim, along_x, m - 0.03, m + 0.03, y, y + 0.11, c - 0.03, c + 0.03, 'steel')
        else:
            n = max(1, round((b - a) / 0.12))
            for k in range(n + 1):
                m = a + (b - a) * k / n
                self._bx(self.trim, along_x, m - 0.01, m + 0.01, y, y + h - 0.03, c - 0.01, c + 0.01, FRAME)
        self._bx(self.trim, along_x, a - 0.02, b + 0.02, y + h - 0.03, y + h + 0.015, c - 0.035, c + 0.035, rail, rot=not along_x)
        self._cbox(along_x, a, b, y, y + h, c - MIN_COL / 2, c + MIN_COL / 2, cam=False)

    def iron(self, x0, z0, x1, z1, y, h=1.02, piers=(), pier=0.34, pier_mat='limewash', bars=0.125):
        """Wrought-iron railing along an axis-aligned line: square bars, a ring frieze below the handrail, masonry piers
        with a stone cap at the given positions along the line."""
        along_x = abs(z1 - z0) < 1e-6
        a, b = (min(x0, x1), max(x0, x1)) if along_x else (min(z0, z1), max(z0, z1))
        c = z0 if along_x else x0
        T, I = self.trim, 'black_metal'

        def P(s, yy, d):
            return (s, yy, d) if along_x else (d, yy, s)
        cuts = [a] + [q for p in sorted(piers) for q in (p - pier / 2, p + pier / 2)] + [b]
        for p in piers:
            pa, pb = max(a - pier / 2, p - pier / 2), min(b + pier / 2, p + pier / 2)
            self._bx(T, along_x, pa, pb, y, y + h + 0.06, c - pier / 2, c + pier / 2, pier_mat, skip='D')
            self._bx(T, along_x, pa - 0.03, pb + 0.03, y + h + 0.06, y + h + 0.12, c - pier / 2 - 0.03, c + pier / 2 + 0.03, 'travertine')
            self._cbox(along_x, pa, pb, y, y + h + 0.12, c - pier / 2, c + pier / 2, cam=False)
        for s0, s1 in zip(cuts[::2], cuts[1::2]):
            if s1 - s0 < 0.05:
                continue
            for (ya, yb, w) in ((h - 0.03, h + 0.012, 0.024), (h - 0.175, h - 0.155, 0.011), (0.08, 0.1, 0.011)):
                self._bx(T, along_x, s0, s1, y + ya, y + yb, c - w, c + w, I)
            n = max(1, round((s1 - s0) / bars))
            for k in range(n + 1):
                m = min(max(s0 + (s1 - s0) * k / n, s0 + 0.008), s1 - 0.008)
                self._bx(T, along_x, m - 0.007, m + 0.007, y if k % 8 == 0 else y + 0.1, y + (h - 0.03 if k % 2 == 0 else h - 0.175), c - 0.007, c + 0.007, I)
            for k in range(0, n - 1, 2):                         # rings between the two upper rails
                m, r = s0 + (s1 - s0) * (k + 1) / n, 0.054
                q = [(m + r * math.cos(i * math.pi / 4), y + h - 0.093 + r * math.sin(i * math.pi / 4)) for i in range(9)]
                for (u0, w0), (u1, w1) in zip(q, q[1:]):
                    for (d0, d1) in ((c - 0.006, c + 0.006),):
                        k0, k1 = 0.8, 0.8
                        i0, i1 = (m + (u0 - m) * k0, y + h - 0.093 + (w0 - y - h + 0.093) * k0), (m + (u1 - m) * k1, y + h - 0.093 + (w1 - y - h + 0.093) * k1)
                        T.poly([P(u0, w0, d1), P(u1, w1, d1), P(*i1, d1), P(*i0, d1)], I, normal=P(0, 0, 1))
                        T.poly([P(u0, w0, d0), P(u1, w1, d0), P(*i1, d0), P(*i0, d0)], I, normal=P(0, 0, -1))
                        T.poly([P(u0, w0, d0), P(u1, w1, d0), P(u1, w1, d1), P(u0, w0, d1)], I, normal=P(u0 + u1 - 2 * m, w0 + w1 - 2 * (y + h - 0.093), 0))
            self._cbox(along_x, s0, s1, y, y + h, c - MIN_COL / 2, c + MIN_COL / 2, cam=False)

    def barrel_roof(self, x0, z0, x1, z1, y, pitch=0.42, hips='NSEW', seed=1, soffit='larch_board', lod=True):
        """Roof of clay barrel tiles over the rectangle of its eaves, whose edge lies at height y. `hips` names the sides
        that slope: all four make a hipped roof, a single one a lean-to that rises away from that side (its two open
        ends are closed with a plastered gable). Every tile is modelled and shows its own cell of the texture."""
        rnd = random.Random(seed)
        T, CLAY = self.trim, 'clay_roof'
        W, D = x1 - x0, z1 - z0
        lean = len(hips) == 1
        top = (D if hips in 'NS' else W) if lean else min(W, D) / 2
        k = math.sqrt(1 + pitch * pitch)
        sides = {'S': ((x0, z1), (1, 0), (0, -1), W), 'N': ((x1, z0), (-1, 0), (0, 1), W), 'E': ((x1, z1), (0, -1), (-1, 0), D), 'W': ((x0, z0), (0, 1), (1, 0), D)}
        for name in hips:
            (ox, oz), (ex, ez), (ix, iz), L = sides[name]
            nrm = (-ix * pitch / k, 1 / k, -iz * pitch / k)

            def P(u, r, up=0.0):
                return (ox + ex * u + ix * r + nrm[0] * up, y + r * pitch + nrm[1] * up, oz + ez * u + iz * r + nrm[2] * up)

            def reach(u):
                return top if lean else min(top, u, L - u)
            base = [P(0, 0), P(L, 0), P(L, top), P(0, top)] if lean else [P(0, 0), P(L, 0), P(L - top, top), P(top, top)] if L - 2 * top > 0.02 else [P(0, 0), P(L, 0), P(L / 2, top)]
            T.poly(base, 'terracotta', normal=nrm)
            T.poly([(p[0], p[1] - 0.004, p[2]) for p in base], 'bronze', normal=(-nrm[0], -nrm[1], -nrm[2]))     # casts the shadow, as in `slope`
            if lod:
                self.lod.poly([(p[0], p[1] + 0.06, p[2]) for p in base], CLAY, normal=nrm)
            self.roofs.append(([tuple(q + d * 0.06 for q, d in zip(p, nrm)) for p in base], CLAY))
            n = max(1, round(L / 0.27))
            w = L / n
            rows = max(1, round(top / (0.4 / k)))
            step = top / rows
            arc = [(-0.36, 0.012), (-0.25, 0.062), (0.0, 0.092), (0.25, 0.062), (0.36, 0.012)]
            for i in range(n):
                um = (i + 0.5) * w
                R = reach(um)
                for j in range(rows):
                    r0, r1 = j * step - (0.05 if j == 0 else 0.0), min((j + 1) * step + 0.03, R)
                    if r1 - r0 < 0.08:
                        break
                    cu, cv = rnd.randrange(8) / 8, rnd.randrange(8) / 8
                    lift = 0.022 + rnd.uniform(0, 0.006)
                    prof = [(-0.64, 0.004)] + arc
                    for m, ((p, hp), (q, hq)) in enumerate(zip(prof, prof[1:])):
                        vs = [P(um + p * w, r0, hp + lift), P(um + q * w, r0, hq + lift), P(um + q * w, r1, hq), P(um + p * w, r1, hp)]
                        T.poly(vs, CLAY, normal=(nrm[0], nrm[1] + 0.2, nrm[2]))
                        f = T.faces[-1]
                        lut = {tuple(vs[0]): (m / 5, 1), tuple(vs[1]): ((m + 1) / 5, 1), tuple(vs[2]): ((m + 1) / 5, 0), tuple(vs[3]): (m / 5, 0)}
                        f[2] = [(cu + 0.004 + lut[v][0] * 0.117, cv + 0.004 + lut[v][1] * 0.117) for v in f[0]]
                    if j == 0:                                   # the open mouths along the eaves
                        T.poly([P(um + p * w, r0, hp + lift) for p, hp in arc], 'terracotta', normal=(-ix, 0, -iz))
            # eaves: fascia, rafter tails, half-round gutter
            fx = sorted((ox, ox + ex * L)), sorted((oz, oz + ez * L))
            o = 0.03
            T.box(fx[0][0] - (o if ez else 0), y - 0.16, fx[1][0] - (o if ex else 0), fx[0][1] + (o if ez else 0), y + 0.005, fx[1][1] + (o if ex else 0), 'larch')
            gx, gz = -ix * 0.075, -iz * 0.075
            g = [(math.cos(q) * 0.065, -0.02 + math.sin(q) * 0.065) for q in (math.pi + i * math.pi / 6 for i in range(7))]
            for (d0, h0), (d1, h1) in zip(g, g[1:]):
                for s in (1, -1):
                    vs = [(ox + gx - ix * d + ex * u, y + hh, oz + gz - iz * d + ez * u) for d, hh, u in ((d0, h0, 0), (d1, h1, 0), (d1, h1, L), (d0, h0, L))]
                    T.poly(vs, 'bronze', normal=(-ix * (d0 + d1) * s, (h0 + h1 + 0.04) * s, -iz * (d0 + d1) * s))
        self.shell.box(x0, y - 0.01, z0, x1, y, z1, soffit, 'UNSEW', lm=0.5)

        def caps(p0, p1):                                      # ridge and hips: overlapping half-round caps
            p0, p1 = np.array(p0, float), np.array(p1, float)
            L = np.linalg.norm(p1 - p0)
            if L < 0.1:
                return
            self.ridges.append((p0, p1, 0.27, CLAY))
            d = (p1 - p0) / L
            s = np.cross((0, 1, 0), d)
            s /= np.linalg.norm(s)
            u = np.cross(d, s)
            m = max(1, round(L / 0.4))
            ring = [(math.cos(q) * 0.13, math.sin(q) * 0.13 - 0.02) for q in (i * math.pi / 6 for i in range(7))]
            for i in range(m):
                a, b = p0 + d * (L * i / m), p0 + d * (L * (i + 1) / m + 0.03)
                cu, cv = rnd.randrange(8) / 8, rnd.randrange(8) / 8
                for q, ((sa, ha), (sb, hb)) in enumerate(zip(ring, ring[1:])):
                    lo, hi = 1.12, 0.96
                    vs = [a + s * sa * lo + u * ha * lo, a + s * sb * lo + u * hb * lo, b + s * sb * hi + u * hb * hi, b + s * sa * hi + u * ha * hi]
                    T.poly(vs, CLAY, normal=s * (sa + sb) + u * (ha + hb + 0.05))
                    f = T.faces[-1]
                    lut = {tuple(float(c) for c in v): (cu + 0.004 + (q + (t in (1, 2))) / 6 * 0.117, cv + 0.004 + (0 if t > 1 else 1) * 0.117) for t, v in enumerate(vs)}
                    f[2] = [lut[v] for v in f[0]]
                T.poly([a + s * sa * 1.12 + u * ha * 1.12 for sa, ha in ring], 'terracotta', normal=-d)
        yt = y + top * pitch + 0.05
        if not lean:
            if W >= D:
                ra, rb = (x0 + top, yt, (z0 + z1) / 2), (x1 - top, yt, (z0 + z1) / 2)
                ends = ((x0, z0, ra), (x0, z1, ra), (x1, z0, rb), (x1, z1, rb))
            else:
                ra, rb = ((x0 + x1) / 2, yt, z0 + top), ((x0 + x1) / 2, yt, z1 - top)
                ends = ((x0, z0, ra), (x1, z0, ra), (x0, z1, rb), (x1, z1, rb))
            for (cx, cz, r) in ends:
                caps((cx, y + 0.05, cz), r)
            caps(ra, rb)
        else:
            (ox, oz), (ex, ez), (ix, iz), L = sides[hips]
            for u, sg in ((0.0, -1), (L, 1)):
                p = [(ox + ex * u, y, oz + ez * u), (ox + ex * u + ix * top, y, oz + ez * u + iz * top), (ox + ex * u + ix * top, y + top * pitch, oz + ez * u + iz * top)]
                T.poly(p, 'limewash', normal=(ex * sg, 0, ez * sg))
                self.lod.poly(p, 'limewash', normal=(ex * sg, 0, ez * sg))
                caps((ox + ex * u, y + 0.04, oz + ez * u), (ox + ex * u + ix * top, y + top * pitch + 0.04, oz + ez * u + iz * top))
        # collision: stacked boxes that follow the slope
        q = 0.0
        while q < top - 0.05:
            m = min(q + 0.5, top)
            a = [x0, z0, x1, z1]
            for name in hips:
                i = {'W': 0, 'N': 1, 'E': 2, 'S': 3}[name]
                a[i] += q if i < 2 else -q
            self.col.box(a[0], y + max(0.0, q - 0.5) * pitch, a[1], a[2], y + (q + 0.25) * pitch + 0.05, a[3])
            q = m

    def slope(self, eave0, eave1, into, pitch, shape=None, run=None, thick=0.24, mat='shingle', under='slat', course=0.3, rafters=None, seed=1, lm=0.6,
              lip=0.034, fringe=False, butt='bronze', timber='teak', collide=True):
        """One plane of a shingled roof. `eave0`..`eave1` is its lower edge on the UNDERSIDE of the roof (points in space, same
        height), `into` the horizontal unit direction (x, z) it climbs in. `shape` is its outline as (along the eave,
        horizontal distance inwards) points, or `run` for a plain rectangle. The shingles lie in lapped courses that cast
        real shadow lines; the underside is boarded. `rafters`: spacing of the timbers below, None for none.
        `lip` is how far a course stands over the one below; `fringe` ends every course in ragged stalks (see thatch.py);
        otherwise they end in a face of `butt`."""
        rnd = random.Random(seed)
        e0, e1 = np.array(eave0, float), np.array(eave1, float)
        L = np.linalg.norm(e1 - e0)
        e, i = (e1 - e0) / L, np.array([into[0], 0.0, into[1]])
        k = math.sqrt(1 + pitch * pitch)
        n = np.array([-into[0] * pitch, 1.0, -into[1] * pitch]) / k
        shape = shape or [(0, 0), (L, 0), (L, run), (0, run)]

        def P(u, r, up=0.0):
            return tuple(e0 + e * u + i * r + np.array([0, r * pitch, 0]) + n * up)

        def clip(poly, lim, keep_above):
            out = []
            for (u0, r0), (u1, r1) in zip(poly, poly[1:] + poly[:1]):
                a, b = (r0 - lim, r1 - lim) if keep_above else (lim - r0, lim - r1)
                if a >= 0:
                    out.append((u0, r0))
                if a * b < 0:
                    t = a / (a - b)
                    out.append((u0 + (u1 - u0) * t, r0 + (r1 - r0) * t))
            out = [q for j, q in enumerate(out) if abs(q[0] - out[j - 1][0]) + abs(q[1] - out[j - 1][1]) > 1e-4]
            for j in range(len(out)):                    # start at a real corner: a face's plane is read from its first three points
                (a0, b0), (a1, b1), (a2, b2) = out[j - 1], out[j], out[(j + 1) % len(out)]
                if abs((a1 - a0) * (b2 - b0) - (a2 - a0) * (b1 - b0)) > 1e-3:
                    return out[j - 1:] + out[:j - 1] if j else out[-1:] + out[:-1]
            return []
        self.shell.poly([P(u, r) for u, r in shape], under, lm=lm, normal=tuple(-n), rot=bool(abs(into[0]) < 0.5))
        self.lod.poly([P(u, r, thick) for u, r in shape], mat, normal=tuple(n))
        self.roofs.append(([P(u, r, thick + lip * 0.6) for u, r in shape], mat))
        # shadows are drawn from faces turned away from the sun: one high up in the roof keeps the sun off the rafters
        self.trim.poly([P(u, r, thick - 0.01) for u, r in shape], 'bronze', normal=tuple(-n))
        top = max(r for _, r in shape)
        m = max(1, round(top * k / course))
        t = MATS[mat].get('tile', 1.0)
        for j in range(m):
            ra, rb = top * j / m, top * (j + 1) / m
            band = clip(clip(list(shape), ra, True), rb, False)
            if len(band) < 3:
                continue
            lift = lambda r: lip * (rb - r) / (rb - ra)                       # noqa: E731
            vs = [P(u, r, thick + lift(r)) for u, r in band]
            shift, row = rnd.random(), rnd.randrange(16) / 16

            def put(pts, uv, normal):                                          # a face with its place in the texture: along the eave, up the slope
                self.trim.poly(pts, mat, normal=tuple(normal))
                f = self.trim.faces[-1]
                lut = {tuple(float(c) for c in q): (u / t + shift, row + r / t) for q, (u, r) in zip(pts, uv)}
                f[2] = [lut[q] for q in f[0]]
            put(vs, [(u, (r - ra) * k) for u, r in band], n)
            low = sorted(u for u, r in band if r < ra + 1e-6)
            if len(low) >= 2 and fringe:                                       # stalks hang over the course below, or over the eave
                w, q = low[-1] - low[0], max(1, round((low[-1] - low[0]) / 0.13))
                drop = [(rnd.uniform(0.02, 0.1), rnd.uniform(-0.01, 0.04)) for _ in range(q + 1)]
                for c in range(q):
                    ua, ub = low[0] + w * c / q, low[0] + w * (c + 1) / q
                    (da, ha), (db, hb) = drop[c], drop[c + 1]
                    if j == 0:
                        ha, hb = -0.1 - ha * 2, -0.1 - hb * 2
                    put([P(ua, ra - da, ha if j == 0 else thick + ha), P(ub, ra - db, hb if j == 0 else thick + hb), P(ub, ra, thick + lip), P(ua, ra, thick + lip)],
                        [(ua, -0.2), (ub, -0.2), (ub, 0), (ua, 0)], n - i)
            elif len(low) >= 2:                                                # butt ends of the course
                self.trim.poly([P(low[0], ra, thick), P(low[-1], ra, thick), P(low[-1], ra, thick + lip), P(low[0], ra, thick + lip)], butt, normal=tuple(-i))
        # collision: boxes that climb with the slope
        r = 0.0
        while collide and r < top - 0.05:
            q = min(r + min(0.55, 0.42 / pitch), top)                # (steep roofs in finer steps: one walks close under them)
            us = [u for u, _ in clip(clip(list(shape), (r + q) / 2 - 0.02, True), (r + q) / 2 + 0.02, False)]
            if len(us) >= 2:
                a, b = P(min(us), r), P(max(us), q)
                self.col.box(a[0], a[1] - 0.02, a[2], b[0], a[1] + (q - r) * pitch / 2 + thick * k + 0.03, b[2])
            r = q
        if rafters:
            for c in range(int(L / rafters) + 1):
                u = (L - int(L / rafters) * rafters) / 2 + c * rafters
                rs = []
                for (u0, r0), (u1, r1) in zip(shape, shape[1:] + shape[:1]):
                    if (u0 - u) * (u1 - u) < 0:
                        rs.append(r0 + (r1 - r0) * (u - u0) / (u1 - u0))
                if len(rs) >= 2 and max(rs) - min(rs) > 0.5:
                    self.beam(P(u, min(rs) + 0.04, -0.07), P(u, max(rs), -0.07), 0.08, 0.16, timber, up=tuple(n))
        return P

    def ridge(self, p0, p1, w=0.3, mat='shingle'):
        """Cap over the line where two roof planes meet, given on the underside of the roof (`thick` 0.24 above it)."""
        a, b = np.array(p0, float) + [0, 0.26, 0], np.array(p1, float) + [0, 0.26, 0]
        if a[1] > b[1]:
            a, b = b, a
        self.ridges.append((a, b, w, mat))
        n = max(1, round(np.linalg.norm(b - a) / 0.32))
        for i in range(n):                                         # lapped like the courses: the lower end of each cap lies on the one below
            q0, q1 = a + (b - a) * (i / n), a + (b - a) * ((i + 1.12) / n if i < n - 1 else 1)
            self.beam(q0 + [0, 0.028, 0], q1, w, 0.05, mat)

    def fascia(self, p0, p1, h=0.3, w=0.05, mat='bronze'):
        """Board along an eave or a verge whose points lie on the underside of the roof."""
        up = np.array([0, h / 2 - 0.03, 0])
        self.beam(np.array(p0, float) + up, np.array(p1, float) + up, w, h, mat)

    def hip_roof(self, x0, z0, x1, z1, y, pitch=0.42, rafters=None, seed=1, under='slat', **kw):
        """Hipped shingle roof over the rectangle of its eaves; y is the height of the underside at the eaves."""
        W, D = x1 - x0, z1 - z0
        t = min(W, D) / 2
        sides = (((x0, y, z1), (x1, y, z1), (0, -1), W), ((x1, y, z0), (x0, y, z0), (0, 1), W), ((x1, y, z1), (x1, y, z0), (-1, 0), D), ((x0, y, z0), (x0, y, z1), (1, 0), D))
        for j, (a, b, into, L) in enumerate(sides):
            shape = [(0, 0), (L, 0), (L - t, t), (t, t)] if L - 2 * t > 0.02 else [(0, 0), (L, 0), (L / 2, t)]
            self.slope(a, b, into, pitch, shape, rafters=rafters, seed=seed + j, under=under, **kw)
            self.fascia(a, b)
        yt = y + t * pitch
        if W >= D:
            ra, rb = (x0 + t, yt, (z0 + z1) / 2), (x1 - t, yt, (z0 + z1) / 2)
            ends = ((x0, z0, ra), (x0, z1, ra), (x1, z0, rb), (x1, z1, rb))
        else:
            ra, rb = ((x0 + x1) / 2, yt, z0 + t), ((x0 + x1) / 2, yt, z1 - t)
            ends = ((x0, z0, ra), (x1, z0, ra), (x0, z1, rb), (x1, z1, rb))
        for (cx, cz, r) in ends:
            self.ridge((cx, y, cz), r)
            if rafters:
                self.beam((cx, y - 0.1, cz), (r[0], r[1] - 0.1, r[2]), 0.12, 0.2, 'teak')
        if abs(ra[0] - rb[0]) + abs(ra[2] - rb[2]) > 0.02:
            self.ridge(ra, rb)
            if rafters:
                self.beam((ra[0], ra[1] - 0.12, ra[2]), (rb[0], rb[1] - 0.12, rb[2]), 0.14, 0.24, 'teak')

    def panelling(self, x0, z0, x1, z1, y0, y1, side, mat='walnut', kind='fluted', pitch=0.09):
        """Timber lining on one face of an inside wall, along its surface: `side` = -1 or 1, the direction it faces.
        'fluted' = slim battens on a dark board, 'frame' = raised panels with a dado rail."""
        along_x = abs(z1 - z0) < 1e-6
        a, b = (min(x0, x1), max(x0, x1)) if along_x else (min(z0, z1), max(z0, z1))
        c = z0 if along_x else x0

        def bx(p, q, ya, yb, d0, d1, m):
            self._bx(self.trim, along_x, p, q, ya, yb, *sorted((c + side * d0, c + side * d1)), m, rot=False)
        if kind == 'fluted':
            bx(a, b, y0, y1, 0, 0.012, 'bronze')
            n = max(1, round((b - a) / pitch))
            for k in range(n):
                m = a + (b - a) * (k + 0.5) / n
                bx(m - pitch * 0.33, m + pitch * 0.33, y0, y1, 0.012, 0.034, mat)
        else:
            bx(a, b, y0, y1, 0, 0.014, mat)
            n = max(1, round((b - a) / 0.9))
            for k in range(n):
                p, q = a + (b - a) * k / n + 0.09, a + (b - a) * (k + 1) / n - 0.09
                for (u0, u1, w0, w1) in ((p, q, y0 + 0.14, y0 + 0.17), (p, q, y1 - 0.12, y1 - 0.09), (p, p + 0.03, y0 + 0.17, y1 - 0.12), (q - 0.03, q, y0 + 0.17, y1 - 0.12)):
                    bx(u0, u1, w0, w1, 0.014, 0.03, mat)
            bx(a, b, y1 - 0.03, y1 + 0.02, 0, 0.045, mat)
            bx(a, b, y0, y0 + 0.1, 0, 0.026, mat)

    def beam(self, p0, p1, w, h, mat, up=(0, 1, 0), geo=None, caps=True):
        """Straight timber or steel member between two points anywhere in space: w across, h deep (measured towards `up`)."""
        p0, p1 = np.array(p0, float), np.array(p1, float)
        d = p1 - p0
        d /= np.linalg.norm(d)
        s = np.cross(np.array(up, float), d)
        if np.linalg.norm(s) < 1e-3:
            s = np.cross((1.0, 0, 0), d)
        s /= np.linalg.norm(s)
        u = np.cross(d, s)
        geo = geo or self.trim
        r = [s * w / 2 + u * h / 2, -s * w / 2 + u * h / 2, -s * w / 2 - u * h / 2, s * w / 2 - u * h / 2]
        # the grain follows the member: texture coordinates are set along its length, not by the world axes
        for k in range(4):
            a, b = r[k], r[(k + 1) % 4]
            n = (a + b) / np.linalg.norm(a + b)
            geo.poly([p0 + a, p0 + b, p1 + b, p1 + a], mat, normal=tuple(n))
            f = geo.faces[-1]
            t = MATS[mat].get('tile', 1.0)
            uv = []
            for v in f[0]:
                q = np.array(v) - p0
                along, across = float(q @ d), float(q @ s + q @ u)
                uv.append((across / t, along / t) if MATS[mat].get('upright', True) else (along / t, across / t))
            f[2] = uv
        if caps:
            geo.poly([p0 + q for q in r], mat, normal=tuple(-d))
            geo.poly([p1 + q for q in r], mat, normal=tuple(d))

    def column(self, x, z, y0, y1, w=0.3, mat='plaster', lod=False):
        self.block(x - w / 2, y0, z - w / 2, x + w / 2, y1, z + w / 2, mat, skip='UD', lm=0.6, lod=lod)

    # ------------------------------------------------------------ stairs
    def stair(self, lat0, lat1, run0, run1, y0, y1, n, axis='z', tread='teak', open_sides=('-', '+'), rail_h=1.0, spine='black_metal', riser=None, through=False, timber=None):
        """Straight floating flight. It climbs from run0 (bottom) to run1 (top) along `axis`; lat0..lat1 is its width.
        `open_sides` lists the sides ('-' / '+' of the lateral axis) that get a glass balustrade; the others meet a wall.
        With `riser` (a material) the flight is masonry instead: tiled risers, plastered underside, iron railings.
        With `timber` (a material) it is joinery: boards beside the treads carry them, with turned-down risers, balusters and a rail of the same wood."""
        sgn = 1 if run1 > run0 else -1
        L = abs(run1 - run0)
        r = (y1 - y0) / n
        g = L / (n - 1)
        th = 0.07

        def P(lat, y, run):
            return (lat, y, run) if axis == 'z' else (run, y, lat)

        def bx(geo, la, lb, ya, yb, ra, rb, mat, **kw):
            if axis == 'z':
                geo.box(la, ya, ra, lb, yb, rb, mat, **kw)
            else:
                geo.box(ra, ya, la, rb, yb, lb, mat, **kw)

        for k in range(1, n):
            ra = run0 + sgn * ((k - 1) * g - 0.03)
            rb = run0 + sgn * (k * g)
            yt = y0 + k * r
            bx(self.trim, lat0 + 0.02, lat1 - 0.02, yt - th, yt, ra, rb, tread, rot=(axis == 'z'))
        if riser:
            slope, deep = r / g, 0.2                             # the underside runs `deep` metres below the inner corners

            def under(q):
                return max(y0, y0 + q * slope - deep)
            for k in range(1, n + 1):
                yt, qa = y0 + k * r, (k - 1) * g
                top = yt - (th if k < n else 0.3)
                bx(self.trim, lat0 + 0.02, lat1 - 0.02, yt - r, yt - th if k < n else yt - 0.005, *sorted((run0 + sgn * qa, run0 + sgn * (qa + 0.02))), riser)
                if k == n:
                    break
                qb = qa + g
                for lat, nx in ((lat0 + 0.02, -1), (lat1 - 0.02, 1)):
                    q0 = min(max(qa, deep / slope), qb)
                    vs = [P(lat, top, run0 + sgn * qa), P(lat, top, run0 + sgn * qb), P(lat, under(qb), run0 + sgn * qb)]
                    if qa < q0 < qb:
                        vs.append(P(lat, y0, run0 + sgn * q0))
                    vs.append(P(lat, under(qa), run0 + sgn * qa))
                    self.trim.poly(vs, 'plaster', normal=P(nx, 0, 0))
            q0 = deep / slope
            self.shell.poly([P(lat0 + 0.02, y0, run0 + sgn * q0), P(lat1 - 0.02, y0, run0 + sgn * q0), P(lat1 - 0.02, under(L), run0 + sgn * L), P(lat0 + 0.02, under(L), run0 + sgn * L)],
                            'plaster', lm=0.7, normal=(0, -1, 0))
        if timber:
            for k in range(1, n):                                    # risers a little behind the edge of each tread
                bx(self.trim, lat0 + 0.05, lat1 - 0.05, y0 + (k - 1) * r, y0 + k * r - th, *sorted((run0 + sgn * ((k - 1) * g + 0.01), run0 + sgn * ((k - 1) * g + 0.03))), timber)
            up = (0, 1, 0)
            for lat in (lat0 + 0.035, lat1 - 0.035):
                self.beam(P(lat, y0 + r * 0.42, run0 - sgn * 0.02), P(lat, y1 - r * 0.58, run1 - sgn * 0.02), 0.055, 0.3, timber, up=up)
        # two slim steel stringers under the treads
        for lc in () if riser or timber else (lat0 + (lat1 - lat0) * 0.25, lat0 + (lat1 - lat0) * 0.75):
            la, lb = lc - 0.04, lc + 0.04
            pts = [(-g * 0.2, y0), (L - g * 0.4, y1 - r - th), (L, y1 - r - th), (L, y1 - r - th - 0.22), (g * 0.5, y0)]
            # side faces
            for lat, flip in ((la, False), (lb, True)):
                vs = [P(lat, y, run0 + sgn * q) for q, y in pts]
                self.trim.poly(vs if not flip else vs[::-1], spine)
            for i in range(len(pts)):
                (q0, ya), (q1, yb) = pts[i], pts[(i + 1) % len(pts)]
                self.trim.poly([P(la, ya, run0 + sgn * q0), P(lb, ya, run0 + sgn * q0), P(lb, yb, run0 + sgn * q1), P(la, yb, run0 + sgn * q1)], spine)
        # walking surface and side guards
        ra, rb = run0 - sgn * g * 0.6, run1
        if axis == 'z':
            self.col.ramp(lat0, min(ra, rb), lat1, max(ra, rb), y0 if ra < rb else y1, y1 if ra < rb else y0, 1)
        else:
            self.col.ramp(min(ra, rb), lat0, max(ra, rb), lat1, y0 if ra < rb else y1, y1 if ra < rb else y0, 0)
        # nobody may walk in under the flight further than their head fits
        head = L * 2.35 / (y1 - y0)
        if head < L - 0.1:
            r0, r1 = sorted((run0 + sgn * (head - 0.3), run0 + sgn * head))
            if axis == 'z':
                self.col.box(lat0, y0, r0, lat1, y0 + 1.75, r1, cam=False)
            else:
                self.col.box(r0, y0, lat0, r1, y0 + 1.75, lat1, cam=False)
        for side in open_sides:
            lat = lat0 + 0.03 if side == '-' else lat1 - 0.03
            s = r / g
            q0, q1 = -0.05, L
            ya, yb = y0 + r + q0 * s, y0 + r + q1 * s
            if riser:
                for k in range(1, n):
                    for f in (0.25, 0.75):
                        q = (k - 1 + f) * g
                        bx(self.trim, lat - 0.009, lat + 0.009, y0 + k * r - 0.01, y0 + r + q * s + rail_h, run0 + sgn * q - 0.009, run0 + sgn * q + 0.009, 'black_metal')
                for (qe, ye) in ((0.02, y0), (L - 0.06, y1 - r)):         # newels
                    bx(self.trim, lat - 0.028, lat + 0.028, ye, ye + r + rail_h + 0.12, run0 + sgn * qe - 0.028, run0 + sgn * qe + 0.028, 'black_metal')
            elif timber:
                for k in range(1, n):
                    q = (k - 0.5) * g
                    bx(self.trim, lat - 0.016, lat + 0.016, y0 + k * r - 0.01, y0 + r + q * s + rail_h - 0.02, run0 + sgn * q - 0.016, run0 + sgn * q + 0.016, timber)
                for (qe, ye) in ((-0.04, y0), (L - 0.03, y1 - r)):         # newels with a cap
                    a, top = run0 + sgn * qe, y0 + r + qe * s + rail_h + 0.14
                    bx(self.trim, lat - 0.05, lat + 0.05, ye, top, a - 0.05, a + 0.05, timber)
                    bx(self.trim, lat - 0.065, lat + 0.065, top, top + 0.03, a - 0.065, a + 0.065, timber)
            else:
                self.glass.poly([P(lat, ya + 0.02, run0 + sgn * q0), P(lat, yb + 0.02, run0 + sgn * q1), P(lat, yb + rail_h, run0 + sgn * q1), P(lat, ya + rail_h, run0 + sgn * q0)], 'glass')
            hw = 0.03
            self.trim.poly([P(lat - hw, ya + rail_h + 0.03, run0 + sgn * q0), P(lat + hw, ya + rail_h + 0.03, run0 + sgn * q0),
                            P(lat + hw, yb + rail_h + 0.03, run0 + sgn * q1), P(lat - hw, yb + rail_h + 0.03, run0 + sgn * q1)], timber or 'teak', normal=(0, 1, 0))
            for dl in (-hw, hw):
                self.trim.poly([P(lat + dl, ya + rail_h - 0.015, run0 + sgn * q0), P(lat + dl, yb + rail_h - 0.015, run0 + sgn * q1),
                                P(lat + dl, yb + rail_h + 0.03, run0 + sgn * q1), P(lat + dl, ya + rail_h + 0.03, run0 + sgn * q0)], timber or 'teak',
                               normal=((dl, 0, 0) if axis == 'z' else (0, 0, dl)))
            gl, gh = (lat - 0.1, lat + 0.1)
            split = run0 + sgn * head if through and head < L - 0.1 else run1             # `through`: one may walk across below the high end
            for ra, rb, low in ((run0, split, y0), (split, run1, y0 + 1.95)):
                if abs(rb - ra) < 1e-6:
                    continue
                if axis == 'z':
                    self.col.box(gl, low, min(ra, rb), gh, y1 + rail_h, max(ra, rb), cam=False)
                else:
                    self.col.box(min(ra, rb), low, gl, max(ra, rb), y1 + rail_h, gh, cam=False)

    # ------------------------------------------------------------ pool
    def pool(self, x0, z0, x1, z1, top, depth=1.5, level=-0.1, steps='W', wall=0.3, spill=None, coping='travertine', tile='pool_tile'):
        """Tiled basin sunk below `top`. `steps` names the end with entry steps. Water itself is drawn by the game.
        `coping` is the stone of the rim, laid in slabs over the basin walls with a small overhang; `tile` what the basin is lined with."""
        f = top - depth
        S = self.shell
        S.box(x0, f - 0.3, z0, x1, f, z1, tile, 'DNSEW')
        self.col.box(x0, f - 0.5, z0, x1, f, z1)
        for (a, c, b, d, face) in ((x0 - wall, z0 - wall, x0, z1 + wall, 'E'), (x1, z0 - wall, x1 + wall, z1 + wall, 'W'),
                                   (x0, z0 - wall, x1, z0, 'S'), (x0, z1, x1, z1 + wall, 'N')):
            S.box(a, f, c, b, top - 0.001, d, tile, ''.join(k for k in 'UDNSEW' if k != face))
            self.col.box(a, f, c, b, top, d)
        if steps:
            for k in range(1, 5):
                h = depth * k / 5
                w = 0.42 * (5 - k)
                if steps == 'W':
                    box = (x0, f, z0, x0 + w, top - h, z0 + 2.6)
                elif steps == 'E':
                    box = (x1 - w, f, z0, x1, top - h, z0 + 2.6)
                else:
                    box = (x0, f, z0, x1, top - h, z0 + w)
                S.box(*box[:3], *box[3:], tile, 'D', lm=0.8)
                self.col.box(*box[:3], *box[3:])
            # those four make one shallow sun shelf; three more steps lead from it down to the pool floor, so that a
            # swimmer can walk out (each rise is well under the 0.5 m a walker can climb)
            n = 4
            for j in range(1, n):
                h = depth * (j + 1) / 5
                a, b = 0.42 * 4 + 0.4 * (j - 1), 0.42 * 4 + 0.4 * j
                if steps == 'W':
                    box = (x0 + a, f, z0, x0 + b, top - h, z0 + 2.6)
                elif steps == 'E':
                    box = (x1 - b, f, z0, x1 - a, top - h, z0 + 2.6)
                else:
                    box = (x0, f, z0 + a, x1, top - h, z0 + b)
                self.trim.box(*box[:3], *box[3:], tile, 'D')
                self.col.box(*box[:3], *box[3:], cam=False)
        if coping:
            self._coping(x0, z0, x1, z1, top, wall, coping)
        self.col.pools.append(dict(rect=[x0, z0, x1, z1], level=round(top + level, 3), floor=round(f, 3), spill=spill))

    def planting(self, x0, z0, x1, z1, top, mat='travertine', rim=0.11, seed=1):
        """Finishes a stone planter whose soil lies at `top`: a capstone rim with a small overhang, filled with plants."""
        T, o, h = self.trim, 0.025, 0.06
        for (a, c, b, d) in ((x0 - o, z0 - o, x1 + o, z0 + rim), (x0 - o, z1 - rim, x1 + o, z1 + o), (x0 - o, z0 + rim, x0 + rim, z1 - rim), (x1 - rim, z0 + rim, x1 + o, z1 - rim)):
            T.box(a, top - 0.012, c, b, top + h, d, mat, rot=(d - c) > (b - a))
        rnd = random.Random(seed * 101 + int(x0 * 10))
        L, W = x1 - x0 - 2 * rim, z1 - z0 - 2 * rim
        turn = W > L
        n, m = max(1, round(max(L, W) / 0.8)), max(1, round(min(L, W) / 0.5))
        for i in range(n):
            for j in range(m):
                p, q = max(L, W) * ((i + 0.5) / n - 0.5), min(L, W) * ((j + 0.5) / m - 0.5)
                x, z = (x0 + x1) / 2 + (q if turn else p), (z0 + z1) / 2 + (p if turn else q)
                s = min(1.0, max(L, W) / n / 0.86, min(L, W) / m / 0.42)
                self.put(('bed_grass', 'bed_grass_b', 'bed_grass_c')[(i + j) % 3], x, top + 0.005, z, (90 if turn else 0) + rnd.choice((0, 180)), s)

    def _coping(self, x0, z0, x1, z1, top, wall, mat, nose=0.035, joint=0.005, length=0.9):
        """Rim stones around a basin: a solid bed, then slabs with open joints and a softened inner edge."""
        T = self.trim
        out = wall + 0.02
        up, bed = top + 0.022, top - 0.002
        T.box(x0 - wall, top - 0.32, z1, x1 + wall, bed, z1 + wall, mat, 'D')
        for (a, c, b, d) in ((x0 - wall, z0 - wall, x1 + wall, z0), (x0 - wall, z0, x0, z1), (x1, z0, x1 + wall, z1)):
            T.box(a, top - 0.06, c, b, bed, d, mat, 'D')
        for side in 'NSWE':
            along_x = side in 'NS'
            a, b = (x0 - out, x1 + out) if along_x else (z0, z1)
            n = max(1, round((b - a) / length))
            for k in range(n):
                p, q = a + (b - a) * k / n + joint / 2, a + (b - a) * (k + 1) / n - joint / 2
                edge = {'N': z0, 'S': z1, 'W': x0, 'E': x1}[side]
                sgn = 1 if side in 'NW' else -1               # towards the water
                back = edge - sgn * out
                self._bx(T, along_x, p, q, top - 0.02, up, min(edge, back), max(edge, back), mat, rot=not along_x)
                e2 = edge + sgn * nose
                if along_x:                                    # the overhang stops short of the corners' neighbours
                    p, q = max(p, x0), min(q, x1)
                self._bx(T, along_x, p, q, top - 0.02, up - 0.008, min(edge, e2), max(edge, e2), mat, rot=not along_x)

    # ------------------------------------------------------------ gameplay data
    def lamp(self, x, y, z, power=60, color=(1.0, 0.82, 0.62), radius=0.12, spot=None):
        self.col.lamps.append(dict(p=[round(x, 3), round(y, 3), round(z, 3)], power=power, color=list(color), radius=radius, spot=spot))

    def put(self, name, x, y, z, yaw=0.0, s=1.0, **kw):
        """Place a furniture-kit item. yaw in degrees, 0 = the item's front faces +z."""
        self.col.items.append(dict(n=name, p=[round(x, 3), round(y, 3), round(z, 3)], r=round(math.radians(yaw), 4), s=s, **kw))

    def seat(self, kind, x, y, z, yaw=0.0, label=None):
        self.col.seats.append(dict(k=kind, p=[round(x, 3), round(y, 3), round(z, 3)], r=round(math.radians(yaw), 4), label=label))
