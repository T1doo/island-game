"""The amusement park between the lagoon and 湾景别墅 (src/world/park places it, src/game/park runs it). Animals and sailors: park_sea.py.

parkGate      the entrance: two shell towers with ticket windows, an arch between them. One walks through along Z, 4.6 m wide.
              Its sign is a clear field 4.4 x 0.86 centred at (0, 5.12, +-0.16).
parkPlaza     paving round the carousel: a compass of coloured stone, radius PLAZA, y = 0 its top.
carouselBase  what stands still: the step round the platform. carouselTurn turns about Y: platform (top at DECK), drum, roof.
              carouselRing the brass ring one can snatch, its arm carouselArm (tip at the origin, reaching out along -Z).
wheelStand    legs, axle bearings, platform and booth of the Ferris wheel. The wheel turns about Z at (0, HUB, 0) in the plane X, Y.
wheelRim      the wheel, its axle in the origin (wheelRimFar: its lamps for the distance). gondola hangs from the origin; the floor is y = CABIN, door on +Z.
arenaHall     the hall of the bumper cars, floor y = 0.12 inside |x| < ARENA[0], |z| < ARENA[1], entrance at +Z. bumperCar (paint) faces +Z,
              one sits at (0, 0.36, -0.12); bumperWheel is its steering wheel.
coasterHall   the station: rails run along X at z = 0, y = 0 is their top; platform on +Z, top at STAGE.
trainCar      a car with two seats at (+-0.36, 0.5, -0.1), y = 0 the top of the rails, +Z ahead; trainNose sits on the first; trainBar the
              bar over the laps, turning about X in the origin (0, 0.72, -0.52 of the car).
parkStall     cotton candy and lemonade; parkCart the popcorn cart; parkMast a mast for garlands (hooks at y = 4.3); parkBench, parkPot, parkBin,
              parkRail 2 m of railing along X; parkGarland a string of lamps along X between two masts; parkFlags a mast with a pennant.
"""
import math
import random

import numpy as np
import kit
from kit import MB, UP, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import out as emit_parts
from scenery_finery import BULBS, bend, volute
from skit import DARK, WARM, lathe, sheet, sphere, torus
from park_sea import CORAL, CREAM, GOLD, GOLD_D, INK, NAVY, PEARL, ROSE, SUN, TEAL, build_animals, build_crew

DECK, PLAZA, MASTS = .36, 10.6, 11.6
HUB, WHEEL, CABIN, N = 19.6, 16.6, -2.42, 16
ARENA = (9.0, 6.0)
STAGE = .38
WHITE = hexc('#f7f1e6')
STEEL, RUBBER = hexc('#8c979d'), hexc('#26282c')
SKY, MINT, PLUM = hexc('#7cc7e0'), hexc('#9fdcc4'), hexc('#6a5aa8')
PALETTE = [CORAL, SUN, TEAL, NAVY, ROSE, MINT, PLUM, SKY]
Z2 = (0.0, 0.0)


def weld(mb):
    """Corners that lie on each other and have one colour become one, so that what is bent is shaded as bent."""
    m, seen, to, have = MB(), {}, [], set()
    for i in range(len(mb.v)):
        k = (*(round(x * 4000) for x in mb.v[i]), *(round(x * 60) for x in mb.c[i]), *((round(x * 50) for x in mb.n[i]) if mb.fix[i] else ()))
        if k not in seen:
            seen[k] = m.add(mb.v[i], mb.n[i], mb.c[i], mb.uv[i], mb.w[i], mb.g[i], mb.fix[i])
        to.append(seen[k])
    for f in mb.f:
        q = [to[i] for i in f]
        q = [v for i, v in enumerate(q) if v != q[i - 1]]
        if len(q) > 2:
            if frozenset(q) in have:                             # the back of something thin keeps corners of its own
                q = [m.add(m.v[v], m.n[v], m.c[v], m.uv[v], m.w[v], m.g[v], m.fix[v]) for v in q]
            have.add(frozenset(q))
            m.f.append(tuple(q))
    return m


def out(emit, name, **parts):
    emit_parts(emit, name, **{k: mb if k.startswith('tri') or k == 'cloth' else weld(mb) for k, mb in parts.items()})


def box(mb, c, half, col, M=None, ch=None, **k):
    kit.box(mb, c, half, col, M=M, ch=0 if ch is None and min(half) < .03 else ch, **k)


def bar(mb, a, b, r, col, sides=6, r1=None, cap=False):
    cylinder(mb, np.array(a, float), np.array(b, float), r, r if r1 is None else r1, sides, col, cap=cap)


def pipe(mb, pts, r, col, sides=6, n=4):
    q = bend(pts, n)
    tube(mb, q, [r] * len(q), sides, [col] * len(q) if isinstance(col, tuple) else col, [Z2] * len(q))


def spark(glow, p, r=.045, col=None, k=0):
    """A lamp that is never seen from close by: eight sides."""
    p, c = np.array(p, float), col or BULBS[k % len(BULBS)]
    ids = [glow.add(p + np.array(d, float) * r, d, shade(c, f)) for d, f in (((0, 1, 0), 1), ((1, 0, 0), .96), ((0, 0, 1), .96), ((-1, 0, 0), .96), ((0, 0, -1), .96), ((0, -1, 0), .88))]
    for i in range(4):
        a, b = ids[1 + i], ids[1 + (i + 1) % 4]
        glow.tri(ids[0], b, a)
        glow.tri(ids[5], a, b)


def bulb(glow, p, r=.045, col=None, k=0):
    """A round lamp of few triangles: two rings of seven between its poles."""
    p, c, n = np.array(p, float), col or BULBS[k % len(BULBS)], 7
    top, low = glow.add(p + UP * r, UP, c), glow.add(p - UP * r, -UP, shade(c, .86))
    rings = [[glow.add(p + d * r, d, shade(c, f)) for i in range(n) for a in [math.tau * (i + j / 2) / n] for d in [v3(math.cos(a) * .9, h, math.sin(a) * .9)]] for j, (h, f) in enumerate(((.44, .98), (-.44, .92)))]
    for i in range(n):
        a, b, e, f = rings[0][i], rings[0][(i + 1) % n], rings[1][i], rings[1][(i + 1) % n]
        glow.tri(top, b, a); glow.tri(a, b, e); glow.tri(b, f, e); glow.tri(low, e, f)


def disc(mb, y, r0, r1, seg, col, up=True, at=(0, 0, 0)):
    """A flat ring; col may be a function of the angle's number."""
    at = np.array(at, float)
    for i in range(seg):
        a, b = math.tau * i / seg, math.tau * (i + 1) / seg
        c = col(i) if callable(col) else col
        q = [at + v3(math.cos(t) * r, y, math.sin(t) * r) for r, t in ((r0, a), (r1, a), (r1, b), (r0, b))]
        n = UP if up else -UP
        ids = [mb.add(p, n, c) for p in (q if not up else q[::-1])]
        mb.quad(*ids)


def tent(mb, rows, seg, cols, scallop=0.0, inner=None, at=(0, 0, 0), phase=0.0):
    """A striped roof: rows of (radius, y), `seg` stripes; every stripe bulges a little and its hem hangs down in a scallop."""
    at = np.array(at, float)
    sub = 4
    for i in range(seg):
        c = cols[i % len(cols)]

        def P(u, v, lift=0.0):
            a = math.tau * (i + u) / seg + phase
            k = v * (len(rows) - 1)
            j = min(len(rows) - 2, int(k))
            f = k - j
            r = rows[j][0] * (1 - f) + rows[j + 1][0] * f
            y = rows[j][1] * (1 - f) + rows[j + 1][1] * f
            s = math.sin(math.pi * u)
            return at + v3(math.cos(a) * r, y + .06 * s * r / rows[0][0] - lift, math.sin(a) * r)
        n = (len(rows) - 1)
        sheet(mb, lambda u, v: P(u, v), sub, n, lambda u, v: shade(c, .9 + .12 * math.sin(math.pi * u)), flip=True)
        if inner is not None:
            sheet(mb, lambda u, v: P(u, v, .03), 2, n, shade(inner if i % 2 else shade(c, .82), .85), flip=False)
        if scallop:
            for back in (False, True):
                sheet(mb, lambda u, v: P(u, 0) + v3(0, -scallop * v * (.35 + .65 * max(0, math.sin(math.pi * u))**.7), 0) * 1.0 + (v3(math.cos(math.tau * (i + u) / seg + phase), 0, math.sin(math.tau * (i + u) / seg + phase)) * (.012 if not back else 0)), 6, 1,
                      lambda u, v: GOLD if v > .8 else c, flip=not back)


# ------------------------------------------------------------------ entrance
def gate(emit):
    s, g, t = MB(), MB(), MB()
    rng = random.Random(4)
    for sx in (-1, 1):
        x = sx * 3.55
        at = (x, 0, 0)
        lathe(t, [(1.42, -.5), (1.42, .12), (1.36, .16), (1.28, .16)], 20, WARM, at=at)
        # the round booth: panels below, windows above
        lathe(s, [(1.2, .16), (1.22, .3), (1.16, .36), (1.16, .92), (1.2, .95), (1.3, .98), (1.3, 1.04), (1.16, 1.06)], 24, CREAM, at=at,
              cols=[NAVY, NAVY, GOLD, WHITE, GOLD, PEARL, PEARL, GOLD_D])
        for k in range(12):
            a = math.tau * k / 12
            d = v3(math.cos(a), 0, math.sin(a))
            M = rot_y(-a + math.pi / 2)
            box(s, v3(x, .64, 0) + d * 1.158, (.2, .22, .012), TEAL if k % 2 else CORAL, M=M)
            sphere(s, v3(x, .64, 0) + d * 1.175, .06, PEARL, 9, squash=(1, 1, 1))
            if k % 2 == 0:                      # slim columns between the windows
                lathe(s, [(.07, 1.05), (.05, 1.12), (.045, 2.3), (.07, 2.38), (.09, 2.42)], 8, WHITE, at=v3(x, 0, 0) + d * 1.1)
        lathe(s, [(1.02, 1.06), (1.0, 1.4), (.98, 2.42)], 18, hexc('#2f4a63'), at=at)            # the dark of the windows
        for k in range(6):                      # glazing bars and awnings
            a = math.tau * (k + .5) / 6
            d = v3(math.cos(a), 0, math.sin(a))
            M = rot_y(-a + math.pi / 2)
            box(s, v3(x, 1.72, 0) + d * 1.0, (.42, .02, .02), WHITE, M=M)
            box(s, v3(x, 1.75, 0) + d * 1.0, (.018, .66, .02), WHITE, M=M)
        lathe(s, [(1.2, 2.42), (1.34, 2.46), (1.34, 2.56), (1.24, 2.62), (1.24, 2.74), (1.3, 2.78)], 24, WHITE, at=at, cols=[GOLD, GOLD, WHITE, WHITE, WHITE, GOLD])
        tent(s, [(1.52, 2.74), (1.18, 3.2), (.78, 3.85), (.4, 4.75), (.1, 5.6)], 12, [CORAL, CREAM], .26, at=at)
        lathe(s, [(.1, 5.55), (.16, 5.66), (.07, 5.76), (.05, 5.9), (.12, 5.98), (.15, 6.1), (.1, 6.22), (.001, 6.28)], 12, GOLD, at=at)
        for k in range(24):
            a = math.tau * k / 24
            bulb(g, (x + math.cos(a) * 1.36, 2.51, math.sin(a) * 1.36), .042, k=k)
        # a pennant
        bar(s, (x, 6.2, 0), (x, 7.25, 0), .018, GOLD)
        pts = [v3(x + .02 + .8 * u, 7.05 + .06 * math.sin(u * 7) - .05 * u, .07 * math.sin(u * 6)) for u in np.linspace(0, 1, 9)]
        for i in range(8):
            u, w = i / 8, (i + 1) / 8
            a, b, h0, h1 = pts[i], pts[i + 1], .17 * (1 - u), .17 * (1 - w)
            for f in (1, -1):
                q = [s.add(p, (0, 0, f), TEAL if sx < 0 else SUN) for p in (a - UP * h0, b - UP * h1, b + UP * h1, a + UP * h0)]
                s.quad(*(q if f > 0 else q[::-1]))
        for k, r in ((0, .46), (1, .34)):       # flower tubs at the foot
            p = v3(x - sx * (1.62 + .0 * k), 0, 1.05 if k else -1.05)
            lathe(s, [(r * .55, -.05), (r * .72, .3), (r * .8, .33), (r * .74, .36), (r * .5, .34)], 14, TEAL if k else CORAL, at=p, cap=True)
            flowers(s, rng, p + UP * .36, r * .75, 12)
    # the arch: two ribs with the sign between them, waves along its back, shells and bulbs
    W, H = 2.55, 3.55
    arch = [v3(-W, 2.6, 0), v3(-W * .93, 3.6, 0), v3(-W * .6, 4.55, 0), v3(0, 4.75, 0), v3(W * .6, 4.55, 0), v3(W * .93, 3.6, 0), v3(W, 2.6, 0)]
    for z in (-.16, .16):
        pipe(s, [p + v3(0, 0, z) for p in arch], .07, WHITE, 8, 5)
        pipe(s, [v3(-W * .98, 5.05, z), v3(-W * .5, 5.62, z), v3(0, 5.84, z), v3(W * .5, 5.62, z), v3(W * .98, 5.05, z)], .055, GOLD, 8, 6)
    top, low = bend([v3(-W * .98, 5.05, 0), v3(-W * .5, 5.62, 0), v3(0, 5.84, 0), v3(W * .5, 5.62, 0), v3(W * .98, 5.05, 0)], 8), bend([v3(-W * .98, 4.55, 0), v3(-W * .5, 4.6, 0), v3(0, 4.62, 0), v3(W * .5, 4.6, 0), v3(W * .98, 4.55, 0)], 8)
    for f in (1, -1):                           # the board of the sign
        for i in range(len(top) - 1):
            z = v3(0, 0, .14 * f)
            c = mix(NAVY, TEAL, .5 + .5 * math.cos((i + .5) / (len(top) - 1) * math.tau))
            q = [s.add(p + z, (0, 0, f), k) for p, k in ((low[i], shade(c, .9)), (low[i + 1], shade(c, .9)), (top[i + 1], c), (top[i], c))]
            s.quad(*(q if f > 0 else q[::-1]))
    for i in range(len(top) - 1):
        q = [s.add(p, UP, GOLD_D) for p in (top[i] + v3(0, 0, .16), top[i + 1] + v3(0, 0, .16), top[i + 1] - v3(0, 0, .16), top[i] - v3(0, 0, .16))]
        s.quad(*q)
    bar(s, (-W * 1.0, 4.58, 0), (W * 1.0, 4.58, 0), .1, WHITE, 8)
    bar(s, (-W * .98, 4.5, 0), (-W * .98, 5.1, 0), .1, WHITE, 8)
    bar(s, (W * .98, 4.5, 0), (W * .98, 5.1, 0), .1, WHITE, 8)
    for sx in (-1, 1):                          # arms that hold it on the towers
        bar(s, (sx * W * .98, 4.58, 0), (sx * 3.55, 4.58, 0), .08, WHITE, 8)
        bar(s, (sx * W * .98, 5.04, 0), (sx * 3.55, 5.04, 0), .055, GOLD, 8)
    for i, p in enumerate(top[::2]):
        for z in (-.2, .2):
            bulb(g, p + v3(0, 0, z), .045, k=i)
    for i in range(14):
        x = -W * .92 + 2 * W * .92 * i / 13
        for z in (-.19, .19):
            bulb(g, (x, 4.6, z), .038, hexc('#ffd98a'))
    # a whale leaps over it
    whale_mark(s, v3(0, 5.86, 0), 1.0)
    for sx in (-1, 1):
        for k, (dx, r) in enumerate(((1.0, .26), (1.55, .2), (2.02, .15))):
            c = v3(sx * dx, 5.72 - .2 * k * k * .35 + r * .55 - .07 * k, 0)
            pts = [c + v3(-sx * math.cos(t) * r * (1 - t / 10), math.sin(t) * r * (1 - t / 10), 0) for t in np.linspace(-1.8, 4.4, 18)]
            tube(s, pts, [.075 * (1 - .8 * i / 17) for i in range(18)], 7, [mix(TEAL, PEARL, i / 17) for i in range(18)], [Z2] * 18)
    out(emit, 'parkGate', solid=s, glow=g, tri_stone=t)


def whale_mark(mb, o, k):
    """The whale of the park's sign, 1.6 m long, as if it had just come out of the water."""
    body = bend([v3(-.86, .52, 0), v3(-.62, .3, 0), v3(-.25, .2, 0), v3(.2, .3, 0), v3(.62, .3, 0), v3(.86, .2, 0)], 5)
    rad = np.interp(np.linspace(0, 1, len(body)), [0, .15, .4, .65, .88, 1], [.03, .08, .2, .29, .24, .1])
    tube(mb, [o + p * k for p in body], [r * k for r in rad], 12, lambda i, j: PEARL if .56 < ((j / 12 + .5) % 1) < .94 else hexc('#3b6fb5'), [Z2] * len(body), squash=[(1, .8)] * len(body), start_normal=v3(0, 0, 1))
    for s in (-1, 1):
        sphere(mb, o + v3(.6, .32, s * .215) * k, .034 * k, INK, 7)
        tube(mb, [o + p * k for p in (v3(-.84, .52, 0), v3(-.95, .64, s * .14), v3(-1.0, .66, s * .3))], [.05 * k, .06 * k, .015 * k], 6, [hexc('#244a8c')] * 3, [Z2] * 3, squash=[(1, .4)] * 3)
        tube(mb, [o + p * k for p in (v3(.35, .18, s * .2), v3(.22, .02, s * .34), v3(.08, -.06, s * .38))], [.07 * k, .06 * k, .015 * k], 6, [hexc('#244a8c')] * 3, [Z2] * 3, squash=[(1, .4)] * 3)
    for a in (-.6, 0, .6):
        q = o + v3(.42, .56, 0) * k
        tube(mb, [q, q + v3(a * .12, .2, 0) * k, q + v3(a * .4, .26 - abs(a) * .1, 0) * k], [.026 * k, .024 * k, .035 * k], 6, [SKY, SKY, PEARL], [Z2] * 3)


def flowers(mb, rng, at, r, n):
    """A low dome of leaves and blossoms."""
    greens = [hexc('#3f7f3a'), hexc('#5a9a45'), hexc('#7bb45a')]
    for i in range(n * 3):
        a, d = rng.uniform(0, math.tau), r * math.sqrt(rng.random())
        p = at + v3(math.cos(a) * d, .1 * (1 - (d / r)**2), math.sin(a) * d)
        o = norm(v3(math.cos(a) * d / r, .9, math.sin(a) * d / r))
        side = norm(np.cross(o, v3(rng.gauss(0, 1), .2, rng.gauss(0, 1))))
        f = np.cross(side, o)
        L = rng.uniform(.09, .16)
        g = rng.choice(greens)
        q = [mb.add(w, norm(o + f * .3), c) for w, c in ((p, shade(g, .7)), (p + o * L * .7 + side * L * .3, g), (p + o * L + f * L * .5, shade(g, 1.15)), (p + o * L * .7 - side * L * .3, g))]
        mb.quad(*q)
        mb.quad(*[mb.add(mb.v[k], -np.array(mb.n[k]), mb.c[k]) for k in q[::-1]])
    for i in range(n):
        a, d = math.tau * i * .382, r * .92 * math.sqrt((i + .5) / n)
        p = at + v3(math.cos(a) * d, .16 + .1 * (1 - (d / r)**2) + rng.uniform(-.02, .03), math.sin(a) * d)
        o = norm(v3(math.cos(a) * d / r * .8, 1, math.sin(a) * d / r * .8))
        s1 = norm(np.cross(o, v3(1, .1, .3)))
        s2 = np.cross(s1, o)
        c = rng.choice([CORAL, ROSE, SUN, PEARL, hexc('#c86bb0')])
        m = mb.add(p, o, shade(c, .8))
        w = rng.uniform(.05, .075)
        ring = [mb.add(p + (s1 * math.cos(t) + s2 * math.sin(t)) * w * (1 if k % 2 else .5) + o * (.02 if k % 2 else .004), o, shade(c, 1.05 if k % 2 else .85)) for k, t in enumerate(np.linspace(0, math.tau, 10, endpoint=False))]
        for k in range(10):
            mb.tri(m, ring[(k + 1) % 10], ring[k])
        sphere(mb, p + o * .012, .013, SUN, 4)


# ------------------------------------------------------------------ carousel
def plaza(emit):
    """Paving in rings, a compass of eight points in its middle rings; the carousel hides what is within 6 m."""
    st, s = MB(), MB()
    rng = random.Random(8)
    tones = [(.95, .9, .82), (.88, .84, .77), (1.0, .95, .86), (.83, .8, .75), (.93, .87, .78)]
    r = 6.55
    ring = 0
    while r < PLAZA - .3:
        w = .5 if ring % 3 != 2 else .26
        n = round(math.tau * r / (.72 if w > .3 else .3))
        turn = rng.random()
        for i in range(n):
            a0, a1 = math.tau * (i + turn) / n, math.tau * (i + 1 + turn) / n
            g = .008 / r
            a = (a0 + a1) / 2
            if w < .3:
                c = [(.36, .6, .66), (.93, .87, .78)][i % 2]
            else:
                c = shade(rng.choice(tones), rng.uniform(.92, 1.04))
                star = abs(((a / math.tau * 8 + .5) % 1) - .5) * 2          # 0 on the points of the compass
                if star < .42 * (1 - (r - 6.5) / 4.0):
                    c = [(1.0, .62, .5), (.42, .66, .72)][round(a / math.tau * 8) % 2]
            y = rng.uniform(-.006, .002)
            q = [v3(math.cos(t) * k, y, math.sin(t) * k) for k, t in ((r + .008, a1 - g), (r + w - .008, a1 - g), (r + w - .008, a0 + g), (r + .008, a0 + g))]
            st.quad(*[st.add(p, UP, c) for p in q])
            m = sum(q) / 4
            for p0, p1 in zip(q, q[1:] + q[:1]):                             # worn edges
                n_ = norm(np.cross(p1 - p0, UP))
                if n_ @ (p0 - m) < 0:
                    n_ = -n_
                st.quad(*[st.add(p, norm(UP + n_), shade(c, .8)) for p in (p0, p0 + n_ * .007 - UP * .03, p1 + n_ * .007 - UP * .03, p1)])
        r += w
        ring += 1
    lathe(st, [(PLAZA - .02, -.4), (PLAZA - .02, -.02), (PLAZA - .06, .03), (PLAZA - .26, .03), (PLAZA - .3, 0)], 96, (.86, .83, .77))
    disc(st, -.035, 6.2, PLAZA - .28, 72, (.6, .56, .5))
    out(emit, 'parkPlaza', tri_stone=st)


def carousel(emit):
    base, bg = MB(), MB()
    lathe(base, [(6.42, -.4), (6.42, .13), (6.38, .17), (5.98, .17), (5.98, -.1)], 72, WHITE, cols=[NAVY, NAVY, GOLD, WHITE, NAVY])
    for i in range(72):
        a = math.tau * i / 72
        d = v3(math.cos(a), 0, math.sin(a))
        sphere(base, d * 6.42 + UP * .05, .04, GOLD, 5)
    out(emit, 'carouselBase', solid=base)

    s, g = MB(), MB()
    # platform: planks in sixteen wedges, a border of gold and blue
    for i in range(16):
        a, b = math.tau * i / 16, math.tau * (i + 1) / 16
        for k in range(8):
            r0, r1 = 1.4 + k * .5, 1.4 + (k + 1) * .5 - .012
            c = shade(hexc('#b98a5a') if (i + k) % 2 else hexc('#a87848'), .94 + .1 * ((i * 7 + k * 3) % 4) / 4)
            n = 3
            for j in range(n):
                p, q = a + (b - a) * j / n, a + (b - a) * (j + 1) / n
                s.quad(*[s.add(v3(math.cos(t) * r, DECK, math.sin(t) * r), UP, c) for r, t in ((r0, q), (r1, q), (r1, p), (r0, p))])
    disc(s, DECK - .004, 1.3, 5.45, 48, hexc('#5a3a22'))
    lathe(s, [(5.93, .06), (5.95, .1), (5.95, .28), (5.93, DECK + .012), (5.62, DECK + .012), (5.6, DECK - .002), (5.4, DECK - .002)], 64, NAVY, cols=[NAVY, CORAL, CORAL, GOLD, GOLD, NAVY, NAVY])
    for i in range(64):
        a = math.tau * i / 64
        bulb(g, (math.cos(a) * 5.955, .19, math.sin(a) * 5.955), .036, hexc('#ffdf9a'))
    # the drum: twelve sides, mirrors and painted panels between golden columns
    R, H = 1.34, 3.55
    for i in range(12):
        a, b = math.tau * i / 12, math.tau * (i + 1) / 12
        m = (a + b) / 2
        d = v3(math.cos(m), 0, math.sin(m))
        M = np.column_stack([np.cross(UP, d), UP, d])
        rr = R * math.cos(math.pi / 12)
        w = R * math.sin(math.pi / 12)
        P = lambda x, y, z: M @ v3(x, 0, 0) + UP * y + d * (rr + z)
        box(s, P(0, DECK + .3, 0), (w, .3, .02), NAVY if i % 2 else TEAL, M=M, ch=0)
        box(s, P(0, DECK + .3, .025), (w * .72, .17, .008), CREAM, M=M)
        for k in range(3):
            sphere(s, P((k - 1) * w * .42, DECK + .3, .034), .035, [CORAL, SUN, CORAL][k], 6, squash=(1, 1, 1))
        if i % 2:                               # a mirror: sky above, sand below
            rows = [(1.0, hexc('#c9b58c')), (1.5, hexc('#8fb8b4')), (1.9, hexc('#dfeef2')), (2.5, hexc('#a9d4ea')), (3.0, hexc('#5f9fc8'))]
            for (y0, c0), (y1, c1) in zip(rows, rows[1:]):
                s.quad(*[s.add(P(x, y, .012), d, c) for x, y, c in ((-w * .78, y0, c0), (w * .78, y0, c0), (w * .78, y1, c1), (-w * .78, y1, c1))])
        else:                                   # a painted sea with a sun, waves and a sail
            for y0, y1, c0, c1 in ((1.0, 1.8, hexc('#1f6f92'), hexc('#6fc0cf')), (1.8, 3.0, hexc('#ffe3b0'), hexc('#8fcbe6'))):
                s.quad(*[s.add(P(x, y, .012), d, c) for x, y, c in ((-w * .78, y0, c0), (w * .78, y0, c0), (w * .78, y1, c1), (-w * .78, y1, c1))])
            lathe(s, [(.001, 0), (.1, 0)], 14, CORAL if i % 4 else SUN, at=P(.08, 2.12, .02), M=M @ rot_x(math.pi / 2))
            for k in range(3):
                pts = [P(-w * .72 + w * 1.44 * u, 1.2 + .2 * k + .03 * math.sin(u * 14 + k), .02) for u in np.linspace(0, 1, 10)]
                tube(s, pts, [.012] * 10, 4, [PEARL] * 10, [Z2] * 10, cap=False)
            for x0, x1, c in ((-.12, -.13, PEARL), (-.11, .0, CORAL)):
                q = [s.add(P(*p, .022), d, c) for p in ((x0, 1.86), (x1 + (.0 if x1 > x0 else 0), 1.86), (x0, 2.2))]
                s.tri(*q); s.tri(*q[::-1])
            tube(s, [P(-.2, 1.84, .024), P(-.12, 1.8, .03), P(.02, 1.84, .024)], [.01, .025, .01], 5, [hexc('#8a4a2a')] * 3, [Z2] * 3)
        for y in (.98, 3.02):                   # frames
            bar(s, P(-w * .82, y, .02), P(w * .82, y, .02), .022, GOLD)
        for x in (-1, 1):
            bar(s, P(x * w * .82, .98, .02), P(x * w * .82, 3.02, .02), .022, GOLD)
        bulb(g, P(0, 3.16, .04), .045, k=i)
        c = v3(math.cos(a) * R, 0, math.sin(a) * R)
        lathe(s, [(.07, DECK), (.07, DECK + .1), (.05, DECK + .16), (.045, H - .5), (.065, H - .42), (.09, H - .3)], 8, GOLD, at=c, cols=[NAVY, GOLD, GOLD, hexc('#f0cf7a'), GOLD, GOLD])
        # sweeps with the cranks the animals hang from
        e = v3(math.cos(a), 0, math.sin(a))
        bar(s, e * 1.2 + UP * 3.82, e * 5.7 + UP * 3.82, .032, GOLD)
        bar(s, e * 1.3 + UP * 3.35, e * 3.0 + UP * 3.8, .022, GOLD_D)
    lathe(s, [(1.36, H - .3), (1.5, H - .2), (1.5, H - .1), (1.62, H + .1), (1.75, H + .3), (1.75, H + .6)], 24, WHITE, cols=[GOLD, GOLD, WHITE, TEAL, GOLD, WHITE])
    # the roof: sixteen stripes, its lining and the rounding boards
    tent(s, [(6.02, 4.12), (4.7, 4.72), (3.2, 5.3), (1.8, 5.86), (.95, 6.35), (.62, 6.72)], 16, [CORAL, CREAM], 0, inner=CREAM)
    for i in range(16):
        a, b = math.tau * i / 16, math.tau * (i + 1) / 16
        A, B = v3(math.cos(a), 0, math.sin(a)) * 6.05, v3(math.cos(b), 0, math.sin(b)) * 6.05
        d = norm((A + B) / 2)
        L = float(np.linalg.norm(B - A))
        x = (B - A) / L
        o = (A + B) / 2
        P = lambda u, y, z=0.0: o + x * (u * L / 2) + UP * y + d * z
        top = lambda u: 4.42 + .2 * (1 - u * u) + .05 * math.cos(u * math.pi * 3)
        low = lambda u: 3.86 - .12 * (1 - abs(u)) - .05 * math.cos(u * math.pi * 4)
        c = [NAVY, TEAL][i % 2]
        us = np.linspace(-1, 1, 13)
        for u, w in zip(us, us[1:]):
            for z, f in ((.03, 1), (-.02, -1)):
                q = [s.add(p, d * f, k) for p, k in ((P(u, low(u), z), shade(c, .85)), (P(w, low(w), z), shade(c, .85)), (P(w, top(w), z), shade(c, 1.12)), (P(u, top(u), z), shade(c, 1.12)))]
                s.quad(*(q[::-1] if f > 0 else q))
        for fn in (top, low):
            tube(s, [P(u, fn(u), .02) for u in us], [.026] * 13, 5, [GOLD] * 13, [Z2] * 13, cap=False)
        # a scallop shell in the middle of each board, bulbs along it
        for k in range(7):
            t = (k - 3) * .36
            tube(s, [P(0, 4.02, .05), P(math.sin(t) * .1, 4.02 + math.cos(t) * .14, .08), P(math.sin(t) * .19, 4.02 + math.cos(t) * .3, .05)], [.02, .034, .03], 6, [shade(ROSE, .9), ROSE, PEARL], [Z2] * 3)
        sphere(s, P(0, 4.02, .07), .05, PEARL, 8)
        for k in range(5):
            u = -.8 + .4 * k
            if k != 2:
                bulb(g, P(u, 4.14, .06), .042, hexc('#ffe0a0'))
        lathe(s, [(.09, 0), (.12, .06), (.06, .14), (.09, .22), (.02, .36), (.001, .4)], 8, GOLD, at=A * 1.005 + UP * 4.4)
        bar(s, A * 1.004 + UP * 3.75, A * 1.004 + UP * 4.46, .05, GOLD, 8)
        for k in range(1, 7):                   # lights under the ribs
            f = k / 7
            r = 6.0 + (1.8 - 6.0) * f
            bulb(g, v3(math.cos(a) * r, np.interp(-r, [-6.02, -4.7, -3.2, -1.8], [4.12, 4.72, 5.3, 5.86]) - .07, math.sin(a) * r), .036, hexc('#ffe9b8'))
    lathe(s, [(.7, 6.62), (.78, 6.72), (.78, 6.8), (.6, 6.9), (.5, 7.12), (.56, 7.2), (.46, 7.28), (.2, 7.5), (.1, 7.75)], 16, GOLD, cols=[GOLD, GOLD, WHITE, CORAL, CORAL, GOLD, GOLD, TEAL, GOLD])
    whale_mark(s, v3(.1, 7.62, 0), .9)
    out(emit, 'carouselTurn', solid_gloss=s, glow=g)

    a, r = MB(), MB()
    bar(a, (0, .06, -.05), (0, .06, -1.0), .02, GOLD, 8)
    lathe(a, [(.2, -2.5), (.22, -2.42), (.12, -2.28), (.06, -2.15), (.05, -.2), (.09, -.1), (.12, .05), (.08, .16), (.001, .24)], 12, NAVY, at=(0, 0, -1.05), cols=[NAVY, GOLD, NAVY, NAVY, CREAM, GOLD, CORAL, CORAL, GOLD])
    tube(a, [v3(0, .2, -1.0), v3(0, .32, -.6), v3(0, .16, -.1), v3(0, .05, -.02)], [.05, .06, .05, .03], 8, [TEAL, SKY, TEAL, GOLD], [Z2] * 4)
    sphere(a, (.05, .25, -.18), .022, INK, 6); sphere(a, (-.05, .25, -.18), .022, INK, 6)
    out(emit, 'carouselArm', solid_gloss=a)
    torus(r, (0, -.075, 0), .075, .012, hexc('#ffd76a'), 18, 6, M=rot_x(math.pi / 2))
    out(emit, 'carouselRing', solid_gloss=r)


# ------------------------------------------------------------------ Ferris wheel
def wheel(emit):
    s, g, w, t = MB(), MB(), MB(), MB()
    top = v3(0, HUB, 0)
    for z in (-1, 1):
        for x in (-1, 1):                       # four legs, thicker below, with bands
            a, b = v3(x * 8.6, -.4, z * 4.3), v3(x * .42, HUB - .35, z * 1.72)
            pts = [a + (b - a) * u for u in np.linspace(0, 1, 9)]
            tube(s, pts, [.42, .41, .39, .37, .35, .33, .31, .29, .27], 12, lambda i, j: WHITE, [Z2] * 9)
            for u in (.18, .5, .82):
                p, q = a + (b - a) * (u - .012), a + (b - a) * (u + .012)
                bar(s, p, q, .46 - .16 * u, CORAL if u == .5 else TEAL, 12)
            for k in range(26):
                p = a + (b - a) * (.07 + .9 * k / 25) + norm(v3(x * .5, .5, z)) * (.44 - .16 * k / 25)
                bulb(g, p, .055, hexc('#ffe2a6') if k % 2 else BULBS[(k // 2) % 6])
            lathe(t, [(1.0, -.9), (1.0, .28), (.92, .36), (.5, .38)], 14, (.86, .83, .78), at=(a[0], 0, a[2]), cap=True)
            lathe(s, [(.62, .36), (.62, .46), (.48, .6), (.44, .9)], 14, NAVY, at=(a[0] * .985, 0, a[2] * .985))
        for u in (.32, .62):                    # ties between the two legs of a side
            p = [v3(x * 8.6, -.4, z * 4.3) * (1 - u) + v3(x * .42, HUB - .35, z * 1.72) * u for x in (-1, 1)]
            bar(s, p[0], p[1], .13, WHITE, 8)
        # bearing with a scallop on its face
        M = rot_x(math.pi / 2 * z)
        lathe(s, [(1.0, -.18), (1.04, 0), (1.0, .22), (.8, .3), (.3, .36)], 24, NAVY, at=top + v3(0, 0, z * 1.75), M=M, cols=[NAVY, GOLD, GOLD, CORAL, GOLD], cap=True)
    # platform of boards on +Z and on -Z, joined by the pit the cabins pass through
    for i in range(46):
        x = -5.75 + 11.5 * (i + .5) / 46
        box(w, v3(x, .31, 3.1), (.12, .035, 1.7), tuple(shade(WARM, .84 + .14 * ((i * 5) % 4) / 4)), ch=0)
    box(t, v3(0, .1, 3.1), (5.75, .19, 1.66), (.74, .71, .66), ch=.02)
    for k in range(2):
        box(t, v3(0, .16 - .12 * k, 4.98 + .32 * k), (2.0, .1, .19), (.9, .86, .8), ch=.02)
    for x0, x1 in ((-5.7, -2.05), (2.05, 5.7)):
        railing(s, g, v3(x0, .345, 4.72), v3(x1, .345, 4.72))
    for x in (-5.7, 5.7):
        railing(s, g, v3(x, .345, 1.5), v3(x, .345, 4.72))
    for x0, x1 in ((-5.7, -1.15), (1.15, 5.7)):
        railing(s, g, v3(x0, .345, 1.5), v3(x1, .345, 1.5))
    # the booth beside the way up
    o = v3(4.55, .345, 3.75)
    lathe(s, [(.72, 0), (.74, .1), (.7, .14), (.7, .95), (.8, .98), (.8, 1.03), (.68, 1.05)], 8, TEAL, at=o, cols=[NAVY, GOLD, TEAL, TEAL, GOLD, PEARL, GOLD])
    for k in range(8):
        a = math.tau * k / 8
        bar(s, o + v3(math.cos(a) * .66, 1.0, math.sin(a) * .66), o + v3(math.cos(a) * .66, 2.05, math.sin(a) * .66), .03, WHITE)
    tent(s, [(.98, 2.02), (.62, 2.36), (.24, 2.72), (.03, 3.05)], 8, [SUN, CREAM], .16, at=o)
    sphere(s, o + v3(0, 3.08, 0), .07, GOLD, 8)
    out(emit, 'wheelStand', solid=s, glow=g, tri_planks=w, tri_stone=t)

    s, g = MB(), MB()
    seg = N * 4
    ring = lambda r, z, i: v3(math.cos(math.tau * i / seg) * r, math.sin(math.tau * i / seg) * r, z)
    for z in (-1.2, 1.2):
        for r, th, col in ((WHEEL, .085, WHITE), (WHEEL - 1.35, .07, SKY), (7.4, .05, WHITE)):
            pts = [ring(r, z, i) for i in range(seg + 1)]
            tube(s, pts, [th] * (seg + 1), 6, [col] * (seg + 1), [Z2] * (seg + 1), cap=False, start_normal=v3(0, 0, 1))
        for i in range(seg):                    # lattice between the two rings
            a, b = (WHEEL, WHEEL - 1.35) if i % 2 else (WHEEL - 1.35, WHEEL)
            bar(s, ring(a, z, i), ring(b, z, i + 1), .035, WHITE, 4)
        for i in range(N):                      # spokes, each pair of its own colour
            c = PALETTE[i % 8]
            bar(s, ring(.9, z * .9, i * 4), ring(WHEEL - 1.35, z, i * 4), .055, c, 6)
            bar(s, ring(1.1, z * .9, i * 4 + 2), ring(7.4, z, i * 4 + 2), .035, WHITE, 5)
            bar(s, ring(7.4, z, i * 4 + 2), ring(WHEEL - 1.35, z, i * 4 + 1), .028, WHITE, 4)
            bar(s, ring(7.4, z, i * 4 + 2), ring(WHEEL - 1.35, z, i * 4 + 3), .028, WHITE, 4)
            for k in range(15):
                p = ring(2.6 + 12.2 * k / 14, z + math.copysign(.075, z), i * 4)
                spark(g, p, .06, shade(mix(c, (1, 1, 1), .45), 1.05))
        for i in range(seg * 2):
            a = math.tau * (i + .5) / seg / 2
            spark(g, v3(math.cos(a) * WHEEL, math.sin(a) * WHEEL, z + math.copysign(.1, z)), .058, hexc('#fff0c8') if i % 2 else BULBS[(i // 2) % 6])
        # a star of eight rays round the hub
        for i in range(8):
            a = math.tau * i / 8
            d, q = v3(math.cos(a), math.sin(a), 0), v3(-math.sin(a), math.cos(a), 0)
            zf = v3(0, 0, z * 1.02)
            tip = s.add(d * 3.0 + zf, (0, 0, z), PEARL)
            mid = s.add(d * .8 + zf + v3(0, 0, math.copysign(.2, z)), (0, 0, z), GOLD)
            for f in (-1, 1):
                e = s.add(d * 1.15 + q * f * .46 + zf, norm(v3(0, 0, z) + q * f * .8), CORAL if i % 2 else SUN)
                s.tri(*((mid, tip, e) if (f < 0) == (z > 0) else (mid, e, tip)))
        lathe(s, [(1.25, 0), (1.25, .12), (1.0, .2)], 24, TEAL, at=(0, 0, z * .92), M=rot_x(math.pi / 2 * math.copysign(1, z)), cols=[GOLD, TEAL, GOLD], cap=True)
    lathe(s, [(.55, -1.9), (.55, 1.9)], 16, STEEL, M=rot_x(math.pi / 2))
    for i in range(N):                          # the axles the cabins hang from, and ties between the two sides
        bar(s, ring(WHEEL, -1.24, i * 4), ring(WHEEL, 1.24, i * 4), .05, GOLD, 6)
        bar(s, ring(WHEEL - 1.35, -1.2, i * 4 + 2), ring(WHEEL - 1.35, 1.2, i * 4 + 2), .035, WHITE, 5)
    out(emit, 'wheelRim', solid=s, glow=g)

    g = MB()                                    # its lamps for the distance: fewer and larger, or they would only flicker
    for z in (-1.2, 1.2):
        for i in range(N):
            for k in range(5):
                spark(g, ring(3.4 + 2.8 * k, z * 1.06, i * 4), .15, shade(mix(PALETTE[i % 8], (1, 1, 1), .45), 1.05))
        for i in range(48):
            a = math.tau * (i + .5) / 48
            spark(g, v3(math.cos(a) * WHEEL, math.sin(a) * WHEEL, z * 1.06), .15, hexc('#fff0c8') if i % 2 else BULBS[(i // 2) % 6])
    out(emit, 'wheelRimFar', glow=g)
    gondola(emit)


def railing(s, g, a, b, h=.98):
    """A painted railing: posts with gold balls, two bars, little waves between them."""
    a, b = np.array(a, float), np.array(b, float)
    L = float(np.linalg.norm(b - a))
    d = (b - a) / L
    n = max(1, round(L / 1.5))
    for i in range(n + 1):
        p = a + d * L * i / n
        lathe(s, [(.05, -.05), (.05, .06), (.035, .1), (.032, h - .06), (.045, h), (.05, h + .04), (.02, h + .09)], 8, NAVY, at=p, cols=[GOLD, NAVY, NAVY, NAVY, GOLD, GOLD, GOLD], cap=True)
    for y, r, c in ((h, .034, WHITE), (.2, .022, WHITE)):
        bar(s, a + UP * y, b + UP * y, r, c)
    m = max(4, round(L / .1))
    tube(s, [a + d * L * i / m + UP * (.58 + .27 * math.sin(i / m * L * math.pi * 2 / .75)) for i in range(m + 1)], [.014] * (m + 1), 4, [TEAL] * (m + 1), [Z2] * (m + 1), cap=False)


def gondola(emit):
    """A cabin like a sea urchin's shell: a round basin, a scalloped roof in the same colour, benches along its sides."""
    p, s, g = MB(), MB(), MB()
    F = CABIN
    door = .42                                  # half the angle of the doorway on +Z
    n = 28
    prof = [(.55, F - .2), (.95, F - .08), (1.16, F + .16), (1.2, F + .5), (1.14, F + .84), (1.17, F + .88)]
    for i in range(n):                          # the basin, open at the door
        a0, a1 = [math.pi / 2 + door + (math.tau - 2 * door) * k / n for k in (i, i + 1)]
        for (r0, y0), (r1, y1) in zip(prof, prof[1:]):
            for inn in (0, 1):
                k = .955 if inn else 1
                q = []
                for r, y, a in ((r0, y0, a0), (r1, y1, a0), (r1, y1, a1), (r0, y0, a1)):
                    nn = norm(v3(math.cos(a), -(r1 - r0) / max(.05, y1 - y0) * .8, math.sin(a))) * (-1 if inn else 1)
                    fl = .012 * math.cos(a * 14) if not inn else 0
                    c = shade((1, 1, 1), (.88 + .1 * math.cos(a * 14)) * (.75 if inn else 1))
                    q.append(p.add(v3(math.cos(a) * (r * k + fl), y, math.sin(a) * (r * k + fl)), nn, c))
                p.quad(*(q if not inn else q[::-1]))
    lathe(s, [(.0, F - .24), (.55, F - .2), (.97, F - .08)], 20, GOLD_D)
    disc(s, F, 0.001, 1.12, 20, hexc('#b98a5a'))
    for r, y, th in ((1.175, F + .88, .035), (1.21, F + .3, .02)):
        pts = [v3(math.cos(a) * r, y, math.sin(a) * r) for a in np.linspace(math.pi / 2 + door, math.pi / 2 + math.tau - door, 27)]
        tube(s, pts, [th] * 27, 6, [GOLD] * 27, [Z2] * 27)
    for sx in (-1, 1):                          # benches left and right with cushions, posts, door jambs
        arc = [math.pi / 2 - sx * (math.pi / 2) + t for t in np.linspace(-.92, .92, 9)]
        for a, b in zip(arc, arc[1:]):
            q = lambda r, y, t: v3(math.cos(t) * r, F + y, math.sin(t) * r)
            for (r0, y0), (r1, y1), c in (((1.1, .45), (.68, .45), CORAL), ((.68, .45), (.66, .36), shade(CORAL, .8)), ((.68, .36), (.76, 0), WHITE), ((1.06, .92), (1.02, .47), CORAL)):
                nn = norm(np.cross(q(r1, y1, a) - q(r0, y0, a), q(r0, y0, b) - q(r0, y0, a)))
                k = [s.add(q(r, y, t), -nn if nn @ (v3(0, F + 1.0, 0) - q(r0, y0, a)) < 0 else nn, c) for r, y, t in ((r0, y0, a), (r1, y1, a), (r1, y1, b), (r0, y0, b))]
                s.quad(*k); s.quad(*[s.add(s.v[i], s.n[i], s.c[i]) for i in k[::-1]])
        for a in (math.pi / 2 + sx * (door + .05), -math.pi / 2 + sx * .62):
            bar(s, v3(math.cos(a) * 1.16, F + .86, math.sin(a) * 1.16), v3(math.cos(a) * .98, -.42, math.sin(a) * .98), .028, WHITE)
        a = math.pi / 2 + sx * (door + .02)
        bar(s, v3(math.cos(a) * 1.1, F - .02, math.sin(a) * 1.1), v3(math.cos(a) * 1.18, F + .88, math.sin(a) * 1.18), .035, GOLD)
    box(s, v3(0, F + .62, 1.12), (.42, .02, .012), GOLD); box(s, v3(0, F + .34, 1.14), (.44, .014, .012), GOLD)      # a bar across the doorway
    for k in range(5):
        bar(s, v3(-.36 + .18 * k, F + .34, 1.14), v3(-.36 + .18 * k, F + .62, 1.12), .01, WHITE, 4)
    # the roof: tinted stripes and white ones
    rows = [(1.32, -.62), (1.16, -.36), (.86, -.16), (.42, -.03), (.12, .02)]
    tent(p, rows, 14, [(1, 1, 1), (.99, .99, .99)], .15)
    lin = MB()
    tent(lin, [(r * .985, y - .03) for r, y in rows], 14, [CREAM, shade(CREAM, .93)], 0, inner=CREAM)
    s.merge(lin)
    lathe(s, [(.14, .0), (.17, .05), (.1, .1), (.05, .13)], 10, GOLD)
    torus(s, (0, .0, 0), .085, .03, GOLD, 12, 6, M=rot_x(math.pi / 2))
    for k in range(7):
        a = math.tau * k / 7
        bulb(g, (math.cos(a) * 1.34, -.62, math.sin(a) * 1.34), .04, hexc('#ffe9b8'))
    bulb(g, (0, -.24, 0), .09, hexc('#ffd98a'))
    out(emit, 'gondola', paint=p, solid=s, glow=g)


# ------------------------------------------------------------------ bumper cars
def arena(emit):
    X, Z = ARENA
    s, g, r, n, t = MB(), MB(), MB(), MB(), MB()
    Y = .12
    # the floor: dark steel plates with a painted wave and stars, a rubber kerb all round
    nx, nz = 12, 8
    for i in range(nx):
        for j in range(nz):
            cx, cz = -X + 2 * X * (i + .5) / nx, -Z + 2 * Z * (j + .5) / nz
            c = shade(hexc('#4a5a68'), .92 + .12 * ((i * 3 + j * 5) % 4) / 4)
            s.quad(*[s.add(v3(cx + a * (X / nx - .008), Y, cz + b * (Z / nz - .008)), UP, c) for a, b in ((-1, 1), (1, 1), (1, -1), (-1, -1))])
    disc(s, Y + .004, 2.05, 2.25, 48, SUN)
    disc(s, Y + .004, 1.2, 1.32, 36, PEARL)
    for k in range(8):
        a = math.tau * k / 8
        d, q = v3(math.cos(a), 0, math.sin(a)), v3(-math.sin(a), 0, math.cos(a))
        c = CORAL if k % 2 else SKY
        s.quad(*[s.add(v3(0, Y + .005, 0) + p, UP, c) for p in (d * .2, d * .8 - q * .2, d * 1.9, d * .8 + q * .2)][::-1])
    box(t, v3(0, -.3, 0), (X + .55, .405, Z + .55), (.8, .77, .72), ch=.03)
    gap = 1.5
    kerbs = [((-X, -Z), (X, -Z)), ((X, -Z), (X, Z)), ((-X, Z), (-X, -Z)), ((-X, Z), (-gap, Z)), ((gap, Z), (X, Z))]
    for (ax, az), (bx, bz) in kerbs:
        L = math.hypot(bx - ax, bz - az)
        d = v3((bx - ax) / L, 0, (bz - az) / L)
        o = v3(d[2], 0, -d[0])
        if o @ v3((ax + bx) / 2, 0, (az + bz) / 2) < 0:
            o = -o
        m = max(1, round(L / 1.5))
        for i in range(m):                      # padded panels, red and white
            p = v3(ax, 0, az) + d * L * (i + .5) / m + o * .16
            M = np.column_stack([d, UP, np.cross(d, UP)])
            box(s, p + UP * (Y + .2), (L / m / 2 - .006, .2, .16), CORAL if i % 2 else PEARL, M=M, ch=.05)
            box(s, p + UP * (Y + .44) + o * .02, (L / m / 2 - .002, .04, .2), NAVY, M=M, ch=.02)
    # a gate of two low posts at the way in
    for x in (-gap, gap):
        lathe(s, [(.13, Y), (.13, .85), (.1, .9), (.16, 1.0), (.17, 1.1), (.1, 1.22), (.001, 1.26)], 12, NAVY, at=(x, 0, Z + .16), cols=[NAVY, CORAL, GOLD, SUN, SUN, GOLD, GOLD])
    # posts and the roof: two shells of a wave, open to all sides
    EAVE = 3.95
    px = [-X - .3, -X / 3, X / 3, X + .3]
    for x in px:
        for z in (-1, 1):
            if z > 0 and abs(x) < X / 2 + .1 and False:
                continue
            q = v3(x, 0, z * (Z + .42))
            lathe(s, [(.2, 0), (.2, .2), (.13, .28), (.1, .4), (.085, EAVE - .5), (.12, EAVE - .4), (.17, EAVE - .2), (.2, EAVE - .1)], 12, WHITE, at=q, cols=[NAVY, NAVY, GOLD, WHITE, WHITE, GOLD, TEAL, GOLD])
            for k in (-1, 1):
                pts = [q + v3(0, EAVE - 1.0, 0), q + v3(k * .25, EAVE - .55, 0), q + v3(k * .7, EAVE - .2, 0)]
                pipe(s, pts, .035, GOLD, 6, 3)
            for k in range(6):
                bulb(g, q + v3(0, 1.0 + .38 * k, -z * .13), .04, k=k)
    # the roof itself, striped along Z, rolling like a swell along X
    hy = lambda x, z: EAVE + .12 + .62 * (1 - (z / (Z + 1.05))**2) + .3 * math.sin((x / (X + .9)) * math.pi * 1.5 + .5)
    XX, ZZ = X + .95, Z + 1.05
    ncol = 22
    for i in range(ncol):
        x0, x1 = -XX + 2 * XX * i / ncol, -XX + 2 * XX * (i + 1) / ncol
        c = [TEAL, CREAM, SKY, CREAM][i % 4]
        sheet(r, lambda u, v: v3(x0 + (x1 - x0) * u, hy(x0 + (x1 - x0) * u, -ZZ + 2 * ZZ * v) + .035 * math.sin(math.pi * u), -ZZ + 2 * ZZ * v), 3, 12, c)
        sheet(r, lambda u, v: v3(x0 + (x1 - x0) * u, hy(x0 + (x1 - x0) * u, -ZZ + 2 * ZZ * v) - .05, -ZZ + 2 * ZZ * v), 1, 10, shade(CREAM, .86 if i % 2 else .8), flip=True)
    for z in (-1, 1):                           # its edges: a board cut into waves, with bulbs
        us = np.linspace(-1, 1, 89)
        P = lambda u, low: v3(u * XX, hy(u * XX, ZZ) + (.1 if not low else -.3 - .07 * math.sin(u * 44)), z * (ZZ + .02))
        for u, w in zip(us, us[1:]):
            for f in (1, -1):
                q = [s.add(p + v3(0, 0, f * .02), (0, 0, f), c) for p, c in ((P(u, 1), CORAL), (P(w, 1), CORAL), (P(w, 0), shade(CORAL, 1.1)), (P(u, 0), shade(CORAL, 1.1)))]
                s.quad(*(q if f > 0 else q[::-1]))
        tube(s, [P(u, 0) for u in us], [.045] * 89, 5, [GOLD] * 89, [Z2] * 89)
        tube(s, [P(u, 1) for u in us], [.025] * 89, 4, [GOLD] * 89, [Z2] * 89)
        for k in range(34):
            u = -.97 + 1.94 * k / 33
            bulb(g, P(u, 0) + v3(0, -.17, z * .05), .05, k=k)
    for x in (-1, 1):
        pts = [v3(x * XX, hy(x * XX, z) + .02, z) for z in np.linspace(-ZZ, ZZ, 17)]
        tube(s, pts, [.05] * 17, 5, [GOLD] * 17, [Z2] * 17)
        zs = np.linspace(-ZZ, ZZ, 41)
        for z0, z1 in zip(zs, zs[1:]):
            for f in (1, -1):
                q = [s.add(p + v3(f * .015, 0, 0), (f, 0, 0), CORAL) for p in (v3(x * XX, hy(x * XX, z0) - .34 - .06 * math.sin(z0 * 4.6), z0), v3(x * XX, hy(x * XX, z1) - .34 - .06 * math.sin(z1 * 4.6), z1), v3(x * XX, hy(x * XX, z1) + .02, z1), v3(x * XX, hy(x * XX, z0) + .02, z0))]
                s.quad(*(q if f < 0 else q[::-1]))
    for x in px:                                # girders and strings of lamps across
        pts = [v3(x, hy(x, z) - .12, z) for z in np.linspace(-Z - .42, Z + .42, 13)]
        tube(s, pts, [.055] * 13, 6, [WHITE] * 13, [Z2] * 13)
        pts2 = [v3(x, EAVE - .12, z) for z in np.linspace(-Z - .42, Z + .42, 13)]
        bar(s, pts2[0], pts2[-1], .035, WHITE)
        for k in range(1, 12):
            bar(s, pts2[k], pts[k], .018, WHITE, 4)
        for k in range(1, 12, 2):
            bulb(g, pts2[k] - UP * .07, .055, hexc('#fff0c8'))
    for x in np.linspace(-X, X, 9):             # wires of the current: a coarse net over the floor
        bar(n, (x, EAVE - .2, -Z), (x, EAVE - .2, Z), .008, STEEL, 3)
    for z in np.linspace(-Z, Z, 7):
        bar(n, (-X, EAVE - .2, z), (X, EAVE - .2, z), .008, STEEL, 3)
    # the sign over the way in: a shell-shaped board (its text is set by the game at z = Z + 1.2, y = 4.95)
    o = v3(0, 0, ZZ + .1)
    k = 26
    top = [v3(-2.5 + 5.0 * i / k, 4.9 + .62 * max(0, math.sin(math.pi * i / k))**.6 + .05 * math.cos(i * math.pi), 0) for i in range(k + 1)]
    for a, b in zip(top, top[1:]):
        for f in (1, -1):
            q = [s.add(p + o + v3(0, 0, .05 * f), (0, 0, f), c) for p, c in ((v3(a[0], 4.42, 0), shade(NAVY, .9)), (v3(b[0], 4.42, 0), shade(NAVY, .9)), (b, NAVY), (a, NAVY))]
            s.quad(*(q if f > 0 else q[::-1]))
    tube(s, [p + o for p in top], [.05] * (k + 1), 6, [GOLD] * (k + 1), [Z2] * (k + 1))
    bar(s, o + v3(-2.5, 4.42, 0), o + v3(2.5, 4.42, 0), .05, GOLD)
    for i in range(0, k + 1, 1):
        bulb(g, top[i] + o + v3(0, .03, .05), .045, k=i)
    for x in (-1.9, 1.9):
        bar(s, o + v3(x, 4.42, 0), v3(x, hy(x, ZZ), ZZ), .05, WHITE)
        bar(s, o + v3(x, 4.8, -.04), v3(x, hy(x, ZZ - 1.2), ZZ - 1.2), .035, WHITE)
    out(emit, 'arenaHall', solid=s, solid_cut=r, glow=g, tri_stone=t, solid_deco=n)


def bumper(emit):
    p, s, g = MB(), MB(), MB()
    # the ring of rubber, the tub, the cowl, the seat
    k = 40
    oval = lambda a, r: v3(math.cos(a) * .6 * r, 0, math.sin(a) * .88 * r)
    for y, r, th, c in ((.2, 1.0, .1, RUBBER), (.2, 1.075, .03, PEARL)):
        pts = [oval(math.tau * i / k, r) + UP * y for i in range(k + 1)]
        tube(s, pts, [th] * (k + 1), 8 if th > .05 else 5, [c] * (k + 1), [Z2] * (k + 1), cap=False, start_normal=UP)
    for i in range(k):                          # the body, high in front and behind, low at the sides
        a, b = math.tau * i / k, math.tau * (i + 1) / k
        rim = lambda t: .5 + .13 * math.sin(t)**2 * (1.25 if math.sin(t) < 0 else .8) + .02 * math.cos(t * 2)
        rows = lambda t: [(1.0, .26), (.97, .36), (.9, rim(t) - .05), (.84, rim(t)), (.76, rim(t) - .02), (.7, .3)]
        A, B = rows(a), rows(b)
        for j in range(5):
            q = [oval(a, A[j][0]) + UP * A[j][1], oval(a, A[j + 1][0]) + UP * A[j + 1][1], oval(b, B[j + 1][0]) + UP * B[j + 1][1], oval(b, B[j][0]) + UP * B[j][1]]
            c = [(1, 1, 1), (1, 1, 1), (.98, .98, .98), (.9, .9, .9), (.5, .5, .5)][j]
            stripe = abs(math.sin((a + b) / 2)) > .985
            tgt, c = (s, PEARL) if stripe and j < 4 else (p, c)
            nn = norm(np.cross(q[1] - q[0], q[3] - q[0]))
            tgt.quad(*[tgt.add(w, nn, c) for w in q])
    disc_o = [oval(math.tau * i / k, .72) + UP * .17 for i in range(k)]
    m = s.add(v3(0, .17, 0), UP, INK)
    ids = [s.add(w, UP, INK) for w in disc_o]
    for i in range(k):
        s.tri(m, ids[(i + 1) % k], ids[i])
    # bonnet over the feet, with a grin and two big lamps
    sheet(p, lambda u, v: v3((u - .5) * 1.0 * math.sqrt(max(0, 1 - ((.3 + .5 * v) / .88)**2)) * .98 * 1.2, .54 + .1 * max(0, math.sin(math.pi * u))**.8 + .06 * (1 - v), .3 + .5 * v), 10, 6, (1, 1, 1))
    for sx in (-1, 1):
        lathe(s, [(.1, 0), (.12, .04), (.115, .08), (.1, .095)], 12, GOLD, at=(sx * .27, .56, .66), M=rot_x(1.25), cols=[STEEL, STEEL, GOLD, GOLD])
        lathe(g, [(.1, .09), (.07, .12), (.001, .135)], 10, hexc('#fff3cf'), at=(sx * .27, .56, .66), M=rot_x(1.25))
        lathe(g, [(.05, 0), (.035, .02), (.001, .03)], 8, hexc('#ff5a4a'), at=(sx * .3, .46, -.78), M=rot_x(-1.5))
    box(s, v3(0, .3, -.2), (.3, .06, .25), CORAL, ch=.03)
    box(s, v3(0, .56, -.48), (.3, .25, .055), CORAL, M=rot_x(-.2), ch=.04)
    bar(s, (0, .5, .42), (0, .74, .24), .022, STEEL)
    # the pole with its flag that takes the current from the wires
    pipe(s, [v3(0, .45, -.74), v3(0, 1.4, -.86), v3(0, 2.6, -.84), v3(0, 3.5, -.72)], .017, STEEL, 6, 3)
    bar(s, (-.09, 3.52, -.72), (.09, 3.52, -.72), .012, GOLD)
    q = [v3(0, 2.25, -.852), v3(0, 2.52, -.845), v3(.02, 2.38, -1.25)]
    for f in (1, -1):
        w = [p.add(x, (f, 0, 0), (1, 1, 1)) for x in (q if f < 0 else q[::-1])]
        p.tri(*w)
    out(emit, 'bumperCar', paint_gloss=p, solid_gloss=s, glow=g)
    w = MB()
    torus(w, (0, 0, 0), .15, .016, RUBBER, 18, 6)
    for a in (0, 2.1, 4.2):
        bar(w, (0, -.01, 0), (math.sin(a) * .15, 0, math.cos(a) * .15), .011, STEEL, 5)
    sphere(w, (0, 0, 0), .035, GOLD, 8, squash=(1, .5, 1))
    out(emit, 'bumperWheel', solid_gloss=w)
    k = MB()                                    # the spark at the end of the pole, seen for a blink
    for i in range(9):
        a, r = i * 2.4, .1 + .07 * ((i * 5) % 3)
        d = v3(math.cos(a), -.35 - .4 * ((i * 7) % 3) / 2, math.sin(a))
        bar(k, d * .02, d * r, .007, hexc('#bfe6ff'), 3)
    sphere(k, (0, 0, 0), .028, hexc('#f4fbff'), 6)
    out(emit, 'bumperSpark', glow=k)


# ------------------------------------------------------------------ roller coaster
def coaster(emit):
    s, g, w, t, r = MB(), MB(), MB(), MB(), MB()
    L, D = 9.5, 4.2                             # half the length, how deep the platform is
    Z0 = .92
    n = 76
    for i in range(n):                          # boards on posts
        x = -L + 2 * L * (i + .5) / n
        box(w, v3(x, STAGE - .035, Z0 + D / 2), (L / n - .004, .035, D / 2), tuple(shade(WARM, .82 + .16 * ((i * 5) % 7) / 7)), ch=0)
    for z in (Z0 + .14, Z0 + D * .5, Z0 + D - .14):
        box(w, v3(0, STAGE - .15, z), (L, .08, .07), DARK, ch=0)
        for i in range(9):
            x = -L + .15 + (2 * L - .3) * i / 8
            bar(w, (x, -3.4, z), (x, STAGE - .2, z), .1, DARK, 8)
    for i in range(20):                         # a yellow edge
        x = -L + 2 * L * (i + .5) / 20
        box(s, v3(x, STAGE + .003, Z0 + .09), (L / 20 - .01, .004, .06), SUN if i % 2 else CORAL)
    # steps at the back
    for k in range(7):
        box(w, v3(-5.4, STAGE - .17 * (k + 1), Z0 + D + .17 + .3 * k), (1.1, .035, .17), tuple(shade(WARM, .94)), ch=0)
    for x in (-6.55, -4.25):
        kit.box(w, v3(x, STAGE - .72, Z0 + D + 1.05), (.05, .1, 1.24), DARK, M=rot_x(math.atan2(1.19, 2.1)), ch=0)
        railing(s, g, v3(x, STAGE, Z0 + D - .02), v3(x, STAGE - 1.19, Z0 + D + 2.1))
    for a, b in (((-L + .05, Z0 + D - .06), (-6.6, Z0 + D - .06)), ((-4.2, Z0 + D - .06), (L - .05, Z0 + D - .06)), ((-L + .05, Z0 + .3), (-L + .05, Z0 + D - .06)), ((L - .05, Z0 + .3), (L - .05, Z0 + D - .06))):
        railing(s, g, v3(a[0], STAGE, a[1]), v3(b[0], STAGE, b[1]))
    # lanes that lead to each row: low gates of brass
    for i in range(9):
        x = -6.0 + 1.5 * i
        lathe(s, [(.04, STAGE), (.03, STAGE + .06), (.028, STAGE + .9), (.045, STAGE + .95), (.001, STAGE + 1.0)], 8, GOLD, at=(x, 0, Z0 + .55))
        bar(s, (x, STAGE + .75, Z0 + .55), (x, STAGE + .75, Z0 + 1.35), .02, GOLD)
        lathe(s, [(.04, STAGE), (.03, STAGE + .06), (.028, STAGE + .9), (.045, STAGE + .95), (.001, STAGE + 1.0)], 8, GOLD, at=(x, 0, Z0 + 1.35))
    # the roof: a great wave breaking over the train, on curved ribs
    ribs = [-L + .3 + (2 * L - .6) * i / 5 for i in range(6)]
    curve = bend([v3(0, 3.0, Z0 + D + .55), v3(0, 3.75, Z0 + D * .72), v3(0, 4.5, Z0 + D * .3), v3(0, 4.95, -.4), v3(0, 4.85, -1.9), v3(0, 4.15, -2.75), v3(0, 3.55, -2.45)], 5)
    m = len(curve)
    seg = 40
    for i in range(seg):
        x0, x1 = -L - .5 + (2 * L + 1) * i / seg, -L - .5 + (2 * L + 1) * (i + 1) / seg
        for up in (1, 0):
            sheet(r, lambda u, v: curve_at(curve, v) + v3(x0 + (x1 - x0) * u, (.03 * math.sin(math.pi * u) if up else -.05) + .12 * math.sin((x0 + (x1 - x0) * u) * .66) * v, 0), 1, m - 1,
                  (lambda u, v: mix(mix(hexc('#14527a'), mix(TEAL, SKY, .0 if i % 4 < 2 else .28), min(1, v * 1.7)), PEARL, max(0, v - .72) / .28)) if up else (lambda u, v: shade(mix(SKY, PEARL, v), .84 + .06 * (i % 2))), flip=not up)
    for i in range(33):                         # foam along the crest
        x = -L - .5 + (2 * L + 1) * i / 32
        p = curve_at(curve, 1.0) + v3(x, .12 * math.sin(x * .66), 0)
        sphere(r, p + v3(0, .02 * (i % 3), .04 * ((i * 7) % 3 - 1)), .13 + .04 * ((i * 5) % 3), PEARL, 11)
        if i % 2 == 0:
            bulb(g, p + v3(.12, -.17, .06), .05, hexc('#e8f6ff'))
    for x in ribs:
        tube(s, [c + v3(x, -.14 + .12 * math.sin(x * .66) * i / (m - 1), 0) for i, c in enumerate(curve)], [.06] * m, 6, [WHITE] * m, [Z2] * m)
        for z, y in ((Z0 + D - .25, 3.35), (Z0 + 1.62, 4.22)):
            lathe(s, [(.15, STAGE), (.15, STAGE + .12), (.09, STAGE + .2), (.07, y - .35), (.1, y - .26), (.13, y)], 10, WHITE, at=(x, 0, z), cols=[NAVY, NAVY, GOLD, WHITE, GOLD, TEAL])
        for k in range(3):
            bulb(g, curve_at(curve, .2 + .2 * k) + v3(x, -.34, -.08 + .04 * k), .06, hexc('#ffe9b8'))
    # the sign on the back of the wave: a flying fish (text set by the game at y = 5.3, facing +Z)
    o = v3(0, 0, Z0 + 1.2)
    q = [v3(-2.6, 4.75, 0), v3(2.6, 4.75, 0), v3(2.75, 5.35, 0), v3(2.6, 5.9, 0), v3(-2.6, 5.9, 0), v3(-2.75, 5.35, 0)]
    for f in (1, -1):
        ids = [s.add(p + o + v3(0, 0, .06 * f), (0, 0, f), NAVY) for p in (q if f > 0 else q[::-1])]
        s.quad(ids[0], ids[1], ids[2], ids[5]) if f > 0 else s.quad(ids[0], ids[3], ids[4], ids[5])
        s.quad(ids[5], ids[2], ids[3], ids[4]) if f > 0 else s.quad(ids[0], ids[1], ids[2], ids[3])
    tube(s, [p + o for p in q + q[:1]], [.06] * 7, 6, [GOLD] * 7, [Z2] * 7)
    for i in range(18):
        for y in (4.75, 5.9):
            bulb(g, o + v3(-2.5 + 5.0 * i / 17, y, .1), .045, k=i)
    for x in (-2.2, 2.2):
        bar(s, o + v3(x, 3.9, -.1), o + v3(x, 4.8, 0), .06, WHITE)
    fish(s, o + v3(0, 6.45, 0), 1.5)
    # the desk with its lever
    d = v3(7.6, STAGE, Z0 + 1.0)
    box(s, d + v3(0, .45, 0), (.36, .45, .24), TEAL, ch=.03)
    box(s, d + v3(0, .93, .02), (.4, .03, .29), GOLD, M=rot_x(.18), ch=.01)
    for k, c in enumerate((CORAL, SUN, MINT)):
        lathe(g, [(.045, .0), (.04, .025), (.001, .035)], 10, c, at=d + v3(-.24 + .12 * k, .965, .08), M=rot_x(.18))
    bar(s, d + v3(.2, .95, 0), d + v3(.2, 1.25, -.08), .016, STEEL); sphere(s, d + v3(.2, 1.27, -.085), .045, CORAL, 9)
    out(emit, 'coasterHall', solid=s, solid_cut=r, glow=g, tri_planks=w)
    train(emit)


def curve_at(curve, v):
    k = v * (len(curve) - 1)
    j = min(len(curve) - 2, int(k))
    return curve[j] + (curve[j + 1] - curve[j]) * (k - j)


def fish(mb, o, k):
    """A flying fish with spread wings, looking to -X."""
    body = bend([v3(.8, .02, 0), v3(.45, .0, 0), v3(0, .02, 0), v3(-.45, .03, 0), v3(-.72, .0, 0)], 4)
    rad = np.interp(np.linspace(0, 1, len(body)), [0, .3, .65, .9, 1], [.03, .1, .17, .13, .05])
    tube(mb, [o + p * k for p in body], [r * k for r in rad], 10, lambda i, j: PEARL if .5 < ((j / 10 + .55) % 1) < .95 else hexc('#2f86b8'), [Z2] * len(body), start_normal=v3(0, 0, 1))
    for s in (-1, 1):
        sphere(mb, o + v3(-.52, .07, s * .115) * k, .035 * k, PEARL, 7)
        sphere(mb, o + v3(-.535, .072, s * .135) * k, .022 * k, INK, 6)
        root = [v3(-.25, .08, s * .13), v3(.1, .06, s * .14)]
        tips = [root[0] + (root[1] - root[0]) * u + v3(.28 + .42 * u, .5 - .42 * u * u, s * (.62 - .25 * u)) for u in np.linspace(0, 1, 7)]
        for i in range(6):
            a, b = root[0] + (root[1] - root[0]) * i / 6, root[0] + (root[1] - root[0]) * (i + 1) / 6
            for f in (1, -1):
                nn = norm(np.cross(tips[i] - a, b - a)) * f
                ids = [mb.add(o + p * k, nn, c) for p, c in ((a, TEAL), (tips[i], PEARL), (tips[i + 1], PEARL), (b, TEAL))]
                mb.quad(*(ids if f > 0 else ids[::-1]))
            bar(mb, o + a * k, o + tips[i] * k, .012 * k, GOLD, 4)
        tube(mb, [o + p * k for p in (v3(.76, .02, 0), v3(.98, s * .16 + .04, 0), v3(1.16, s * (.3 if s > 0 else .24), 0))], [.05 * k, .06 * k, .01 * k], 6, [hexc('#2f86b8')] * 3, [Z2] * 3, squash=[(1, .4)] * 3)


def train(emit):
    """One row of two seats on a pair of wheel carriers; pitch 1.5 m."""
    p, s = MB(), MB()
    # shell: sections along Z, open above
    secs = [(-.68, .56, .28, 1.02), (-.5, .62, .24, 1.1), (-.2, .66, .22, .78), (.2, .66, .22, .62), (.5, .63, .24, .66), (.68, .58, .28, .6)]
    prof = lambda w, b, h: [v3(-w, h, 0), v3(-w * 1.02, (b + h) / 2, 0), v3(-w * .86, b + .03, 0), v3(-w * .5, b - .05, 0), v3(w * .5, b - .05, 0), v3(w * .86, b + .03, 0), v3(w * 1.02, (b + h) / 2, 0), v3(w, h, 0)]
    pr = [[q + v3(0, 0, z) for q in prof(w, b, h)] for z, w, b, h in secs]
    for A, B in zip(pr, pr[1:]):
        for i in range(7):
            q = [A[i], B[i], B[i + 1], A[i + 1]]
            nn = norm(np.cross(q[1] - q[0], q[3] - q[0]))
            c = shade((1, 1, 1), .8 if i in (2, 3, 4) else 1.0)
            p.quad(*[p.add(x, nn, c) for x in q[::-1]])
            q2 = [x * v3(.94, 1, 1) + v3(0, .03, 0) for x in q]
            s.quad(*[s.add(x, -nn, INK) for x in q2])
    for side in (0, 7):
        pts = [r[side] for r in pr]
        tube(s, pts, [.026] * 6, 6, [GOLD] * 6, [Z2] * 6)
        pts = [r[1 if side == 0 else 6] + v3(-.012 if side == 0 else .012, 0, 0) for r in pr]
        tube(s, pts, [.028] * 6, 5, [PEARL] * 6, [Z2] * 6)
    for z, r in ((-.68, pr[0]), (.68, pr[-1])):
        ids = [s.add(x, (0, 0, math.copysign(1, z)), NAVY) for x in r]
        for i in range(1, 7):
            s.tri(*((ids[0], ids[i], ids[i + 1]) if z > 0 else (ids[0], ids[i + 1], ids[i])))
    for sx in (-1, 1):                          # seats with high shoulders and head rests
        x = sx * .33
        box(s, v3(x, .42, -.06), (.25, .07, .26), hexc('#b8402c'), M=rot_x(-.08), ch=.03)
        box(s, v3(x, .82, -.42), (.25, .4, .07), hexc('#c94a34'), M=rot_x(-.2), ch=.04)
        box(s, v3(x, 1.3, -.53), (.15, .13, .055), hexc('#9c3322'), M=rot_x(-.2), ch=.03)
        for e in (-1, 1):
            box(s, v3(x + e * .25, .9, -.36), (.03, .3, .1), hexc('#9c3322'), M=rot_x(-.2), ch=.02)
    # wheel carriers: above, beside and under the rails
    for z in (-.42, .42):
        bar(s, (-.62, .14, z), (.62, .14, z), .045, STEEL, 8)
        for sx in (-1, 1):
            x = sx * .5
            box(s, v3(sx * .62, .02, z), (.03, .16, .17), NAVY, ch=.01)
            for (px, py, ax) in ((x, .115, 0), (sx * .625, -.055, 1), (x, -.17, 0)):
                M = rot_z(math.pi / 2) if ax == 0 else np.eye(3)
                for dz in (-.1, .1):
                    lathe(s, [(.001, -.035), (.062, -.035), (.066, 0), (.062, .035), (.001, .035)], 10, RUBBER, at=(px, py, z + dz), M=M, cols=[SUN, RUBBER, RUBBER, RUBBER, SUN])
    bar(s, (0, .2, -.95), (0, .2, .95), .04, STEEL, 6)
    out(emit, 'trainCar', paint_gloss=p, solid_gloss=s)
    # the nose: a flying fish's head with fins laid back
    p, s, g = MB(), MB(), MB()
    zs = np.linspace(0, 1, 9)
    nose = []
    for u in zs:
        k = math.sqrt(max(0, 1 - u**2.3))
        nose.append([v3(math.cos(a) * .6 * k, .45 + .02 * u + (.32 * k if math.sin(a) > 0 else .26 * k) * math.sin(a), .66 + .95 * u) for a in np.linspace(0, math.tau, 19)])
    for A, B in zip(nose, nose[1:]):
        for i in range(18):
            q = [A[i], A[i + 1], B[i + 1], B[i]]
            nn = norm(np.cross(q[1] - q[0], q[3] - q[0]) + 1e-9)
            low = math.sin(math.tau * (i + .5) / 18) < -.15
            tgt = s if low else p
            tgt.quad(*[tgt.add(x, nn, PEARL if low else (1, 1, 1)) for x in q])
    for sx in (-1, 1):
        for k, (r, c) in enumerate(((.13, PEARL), (.105, hexc('#2a5a86')), (.07, INK))):
            sphere(s, v3(sx * (.4 + .022 * k), .6 + .004 * k, 1.12 + .02 * k), r, c, 12)
        sphere(s, v3(sx * .505, .65, 1.2), .022, (1, 1, 1), 6)
        lathe(g, [(.07, 0), (.05, .03), (.001, .045)], 10, hexc('#fff3cf'), at=(sx * .24, .32, 1.49), M=rot_x(1.35))
        root = [v3(sx * .56, .42, .95), v3(sx * .62, .4, .3)]
        tips = [root[0] + (root[1] - root[0]) * u + v3(sx * (.5 - .2 * u), .34 - .2 * u, -.42 - .5 * u) for u in np.linspace(0, 1, 7)]
        for i in range(6):
            a, b = root[0] + (root[1] - root[0]) * i / 6, root[0] + (root[1] - root[0]) * (i + 1) / 6
            for f in (1, -1):
                nn = norm(np.cross(tips[i] - a, b - a)) * f
                ids = [s.add(x + nn * .006, nn, c) for x, c in ((a, TEAL), (tips[i], PEARL), (tips[i + 1], PEARL), (b, TEAL))]
                s.quad(*(ids if f > 0 else ids[::-1]))
            bar(s, a, tips[i], .014, GOLD, 4)
    pts = [v3(math.sin(a) * .36, .34 - .03 * math.cos(a * 2), 1.36 + .2 * math.cos(a)) for a in np.linspace(-1.15, 1.15, 11)]
    tube(s, pts, [.014] * 11, 5, [NAVY] * 11, [Z2] * 11)
    tube(p, [v3(0, .76, .72), v3(0, 1.02, .6), v3(0, 1.1, .42)], [.1, .09, .02], 6, [(1, 1, 1)] * 3, [Z2] * 3, squash=[(1, .25)] * 3)
    out(emit, 'trainNose', paint_gloss=p, solid_gloss=s, glow=g)
    b = MB()                                    # the bar: two yokes from behind the seats down to the laps
    for sx in (-1, 1):
        x = sx * .33
        pipe(b, [v3(x + sx * .28, 0, 0), v3(x + sx * .27, .12, .3), v3(x + sx * .22, .06, .62), v3(x, .02, .7), v3(x - sx * .2, .06, .62)], .026, SUN, 7, 4)
        pipe(b, [v3(x - .17, .03, .68), v3(x, .02, .71), v3(x + .17, .03, .68)], .05, RUBBER, 8, 3)
        bar(b, (x - .1, .03, .7), (x - .1, .15, .76), .014, STEEL); bar(b, (x + .1, .03, .7), (x + .1, .15, .76), .014, STEEL)
        bar(b, (x - .13, .155, .762), (x + .13, .155, .762), .018, INK, cap=True)
    bar(b, (-.62, 0, 0), (.62, 0, 0), .025, STEEL)
    out(emit, 'trainBar', solid_gloss=b)


# ------------------------------------------------------------------ small things
def stall(emit):
    """Cotton candy and lemonade, 3.2 x 2.1 m, its counter towards +Z at y = 0.98."""
    s, g, r = MB(), MB(), MB()
    X, Z = 1.55, .95
    box(s, v3(0, .05, 0), (X + .08, .06, Z + .08), hexc('#b98a5a'), ch=.01)
    for i in range(16):                         # panelled front, striped
        x = -X + 2 * X * (i + .5) / 16
        box(s, v3(x, .5, Z), (X / 16 - .003, .4, .03), ROSE if i % 2 else CREAM)
    for sx in (-1, 1):
        for i in range(8):
            z = -Z + 2 * Z * (i + .5) / 8
            box(s, v3(sx * X, .5, z), (.03, .4, Z / 8 - .003), ROSE if i % 2 else CREAM)
        for z in (-Z, Z):
            lathe(s, [(.06, .1), (.045, .2), (.04, 2.2), (.07, 2.3)], 8, WHITE, at=(sx * X, 0, z), cols=[GOLD, WHITE, WHITE, GOLD])
    box(s, v3(0, .94, Z + .02), (X + .06, .03, .24), PEARL, ch=.012)
    box(s, v3(0, .94, -Z + .2), (X, .03, .2), PEARL, ch=.012)
    box(s, v3(0, .5, -Z + .05), (X, .42, .03), TEAL)
    # roof: a pitched striped awning with scallops to all sides
    n = 14
    for i in range(n):
        x0, x1 = -X - .3 + (2 * X + .6) * i / n, -X - .3 + (2 * X + .6) * (i + 1) / n
        c = ROSE if i % 2 else CREAM
        for sz in (-1, 1):
            sheet(r, lambda u, v: v3(x0 + (x1 - x0) * u, 2.95 - .62 * v + .03 * math.sin(math.pi * u), sz * (Z + .45) * v), 3, 4, c, flip=sz < 0)
            sheet(r, lambda u, v: v3(x0 + (x1 - x0) * u, 2.92 - .62 * v, sz * (Z + .45) * v), 1, 2, shade(c, .8), flip=sz > 0)
            for f in (0, 1):
                sheet(r, lambda u, v: v3(x0 + (x1 - x0) * u, 2.33 - .2 * v * (.3 + .7 * max(0, math.sin(math.pi * u))**.7), sz * (Z + .455 + .01 * f)), 5, 1, lambda u, v: GOLD if v > .8 else c, flip=(sz > 0) == (f == 0))
        if i % 2 == 0:
            bulb(g, (x0 + .15, 2.32, Z + .5), .04, k=i)
    for sx in (-1, 1):
        q = [v3(sx * (X + .28), y, z) for y, z in ((2.33, -Z - .4), (2.33, Z + .4), (2.93, 0))]
        for f in (1, -1):
            r.tri(*[r.add(p + v3(f * .004, 0, 0), (f, 0, 0), CREAM) for p in (q if f > 0 else q[::-1])])
    # the machine with its drum and a cloud growing in it, jars, cones on a stand
    o = v3(-.95, .97, -Z + .35)
    lathe(s, [(.3, 0), (.3, .16), (.16, .2), (.4, .3), (.44, .46), (.46, .48)], 18, STEEL, at=o, cols=[CORAL, CORAL, GOLD, STEEL, STEEL, GOLD])
    for k in range(9):
        a = math.tau * k / 9
        sphere(s, o + v3(math.cos(a) * .24, .42 + .03 * (k % 2), math.sin(a) * .24), .13, mix(ROSE, PEARL, .3 + .2 * (k % 3)), 8)
    for k, c in enumerate((hexc('#ffb0c8'), hexc('#b8e0ff'), hexc('#fff0a8'), hexc('#d7c0ff'))):      # candy on sticks along the counter
        p = v3(-1.15 + .3 * k, .97, Z + .08)
        candy(s, p, c)
    box(s, v3(-.7, 1.0, Z + .08), (.62, .03, .08), WHITE)
    for k in range(3):                          # lemonade: jugs and glasses
        p = v3(.5 + .34 * k, .97, Z + .02)
        lathe(s, [(.09, 0), (.1, .02), (.09, .2), (.07, .26), (.085, .3)], 12, [SUN, hexc('#ff9f6b'), MINT][k], at=p)
        for j in range(2):
            lathe(s, [(.03, 0), (.038, .1)], 8, SKY, at=p + v3(-.09 + .18 * j, 0, .15))
    for k in range(5):
        lathe(s, [(.07, 0), (.075, .02), (.07, .2), (.05, .23), (.055, .26)], 10, [CORAL, SUN, MINT, SKY, ROSE][k], at=(.1 + .28 * k, .97, -Z + .2), cols=None)
    out(emit, 'parkStall', solid=s, solid_cut=r, glow=g)
    snacks(emit)


def floss(mb, bites, at=v3(0, 0, 0), dye=None, nu=40, nv=26):
    """A cloud of spun sugar wound on a stick, seen from close by; `bites`: hollows eaten into its +Z side."""
    o = at + v3(0, .36, 0)

    def P(u, v):
        a, b = math.tau * u, math.pi * (.02 + .96 * v)
        d = v3(math.cos(a) * math.sin(b), math.cos(b), math.sin(a) * math.sin(b))
        wound = .0045 * math.sin(b * 17 + a * 2 + 1.4 * math.sin(a * 3))          # the threads run round it
        puff = .011 * math.sin(3 * a + 4 * b) * math.sin(b) + .008 * math.sin(5 * a - 3 * b + 1) * math.sin(b)
        r = (.098 if d[1] > 0 else .098 + .03 * d[1] * d[1]) + wound + puff
        for q, k in bites:
            while r > .012 and np.linalg.norm(o + d * r * v3(1, 1.18, 1) - q) < k + .004 * math.sin(a * 11 + b * 9):
                r -= .003
        return o + d * r * v3(1, 1.18, 1)

    def col(u, v):
        p = P(u, v)
        deep = min(1, np.linalg.norm(p - o) / .1)
        t = .5 + .5 * math.sin(math.pi * .96 * v * 17 + math.tau * u * 2 + 1.4 * math.sin(math.tau * u * 3))
        c = mix(shade(dye, .9), mix(dye, (1, 1, 1), .4), t) if dye is not None else mix(mix(hexc('#f79ac0'), hexc('#ffd3e4'), t), hexc('#cfe4ff'), .55 * max(0, math.sin(math.tau * u + 5 * v)) ** 2)
        return shade(c, .8 + .2 * deep)
    sheet(mb, P, nu, nv, col, flip=True)


def snacks(emit):
    """What is eaten in the hand: candy floss in three states, a bag of popcorn full and empty."""
    one, two = (v3(.0, .425, .1), .072), (v3(.03, .36, .085), .075)
    for name, bites in (('candyFloss', []), ('candyFloss1', [one]), ('candyFloss2', [one, two, (v3(-.05, .47, .02), .06), (v3(.07, .43, -.02), .05)])):
        s = MB()
        cylinder(s, v3(0, .06, 0), v3(0, .5 if not bites else .43, 0), .0065, .005, 8, PEARL)
        floss(s, bites)
        out(emit, name, solid=s)
    for name, full in (('popBag', True), ('popBagEmpty', False)):
        s, n = MB(), 24
        half = lambda a, y: (.05 + .012 * y / .2) * (max(abs(math.cos(a)), abs(math.sin(a))) ** -.55)       # nearly square
        for side in (0, 1):
            f = (lambda u, v: v3(math.cos(math.tau * u) * (half(math.tau * u, .2 * v) - .002 * side), .2 * v + (.007 * abs(math.sin(math.tau * u * 9)) if v > .99 else 0), math.sin(math.tau * u) * (half(math.tau * u, .2 * v) - .002 * side)))
            sheet(s, f, n * 3, 4, lambda u, v: shade(CORAL if int(u * 16) % 2 else PEARL, .72 if side else 1), flip=side == 0)
        sheet(s, lambda u, v: v3(math.cos(math.tau * u) * half(math.tau * u, 0) * v, 0, math.sin(math.tau * u) * half(math.tau * u, 0) * v), n, 1, PEARL)
        sheet(s, lambda u, v: v3(math.cos(math.tau * u) * half(math.tau * u, 0) * v, .004, math.sin(math.tau * u) * half(math.tau * u, 0) * v), n, 1, shade(PEARL, .6), flip=True)
        rng = random.Random(8)
        for k in range(46 if full else 4):
            a, d = k * 2.39996, math.sqrt((k + .5) / 46)
            p = v3(math.cos(a) * d * .05, (.19 + .032 * (1 - d * d) if full else .012), math.sin(a) * d * .05)
            for j in range(3):                  # every flake is three lobes round a brown bit of husk
                b = rng.uniform(0, math.tau)
                sphere(s, p + v3(math.cos(b) * .006, rng.uniform(0, .006), math.sin(b) * .006), rng.uniform(.006, .009), mix(hexc('#fff6da'), hexc('#ffdf95'), rng.random() ** 2), 6)
        out(emit, name, solid=s)


def candy(mb, p, c):
    """Candy floss on a stick, as it stands on the counter."""
    cylinder(mb, p, p + UP * .42, .007, .006, 6, PEARL)
    floss(mb, [], p - UP * .02, c, 26, 18)


def cart(emit):
    """The popcorn cart: glass case under a striped roof, two big wheels."""
    s, g = MB(), MB()
    box(s, v3(0, .72, 0), (.72, .22, .4), CORAL, ch=.03)
    box(s, v3(0, .96, 0), (.76, .025, .44), GOLD, ch=.01)
    for sx in (-1, 1):
        for sz in (-1, 1):
            bar(s, (sx * .62, .97, sz * .33), (sx * .62, 1.92, sz * .33), .022, GOLD)
    n = 90
    rng = random.Random(3)
    for i in range(n):                          # the heap of popcorn
        a, d = rng.uniform(0, math.tau), math.sqrt(rng.random())
        p = v3(math.cos(a) * d * .52, 1.02 + .26 * (1 - d * d) + rng.uniform(0, .03), math.sin(a) * d * .26)
        sphere(s, p, rng.uniform(.035, .055), mix(hexc('#fff3cf'), hexc('#ffd98a'), rng.random()), 4)
    lathe(s, [(.1, 1.55), (.17, 1.62), (.17, 1.74), (.12, 1.76)], 12, STEEL)
    bar(s, (0, 1.76, 0), (0, 1.95, 0), .012, STEEL)
    tent(s, [(.98, 1.94), (.66, 2.2), (.3, 2.42), (.05, 2.6)], 10, [CORAL, CREAM], .14, inner=CREAM)
    sphere(s, (0, 2.64, 0), .07, GOLD, 8)
    for k in range(10):
        a = math.tau * (k + .5) / 10
        bulb(g, (math.cos(a) * .97, 1.93, math.sin(a) * .97), .035, k=k)
    for sz in (-1, 1):                          # wheels with twelve spokes
        c = v3(-.3, .46, sz * .5)
        torus(s, c, .43, .026, NAVY, 28, 6, M=rot_x(math.pi / 2))
        torus(s, c, .39, .016, GOLD, 24, 5, M=rot_x(math.pi / 2))
        for k in range(12):
            a = math.tau * k / 12
            bar(s, c, c + v3(math.cos(a) * .4, math.sin(a) * .4, 0), .011, SUN, 4)
        lathe(s, [(.07, -.04), (.07, .04), (.02, .06)], 10, GOLD, at=c, M=rot_x(math.pi / 2 * sz), cap=True)
        bar(s, (.55, .5, sz * .3), (.55, -.05, sz * .3), .025, NAVY)
        pipe(s, [v3(.7, .8, sz * .3), v3(.95, .9, sz * .3), v3(1.15, .98, sz * .3)], .02, NAVY, 6, 3)
    bar(s, (1.15, .98, -.32), (1.15, .98, .32), .024, GOLD, cap=True)
    for k in range(5):                          # paper bags on the ledge
        p = v3(-.5 + .22 * k, .985, .36)
        lathe(s, [(.05, 0), (.07, .16)], 4, CORAL if k % 2 else PEARL, at=p)
        for j in range(5):
            sphere(s, p + v3(.035 * math.cos(j * 1.3), .17, .035 * math.sin(j * 1.3)), .032, hexc('#ffe9b0'), 4)
    out(emit, 'parkCart', solid=s, glow=g)


def small(emit):
    s, g = MB(), MB()                           # a mast for garlands, with two lamps like shells
    lathe(s, [(.22, -.4), (.22, .16), (.17, .22), (.12, .3), (.13, .5), (.08, .58), (.06, .75), (.05, 2.3), (.075, 2.36), (.075, 2.42), (.05, 2.48), (.042, 4.2), (.09, 4.28), (.1, 4.36), (.05, 4.44), (.06, 4.52), (.001, 4.66)], 12, WHITE,
          cols=[NAVY, NAVY, GOLD, NAVY, NAVY, GOLD, WHITE, WHITE, GOLD, GOLD, WHITE, WHITE, GOLD, CORAL, GOLD, GOLD, GOLD])
    for sx in (-1, 1):
        pipe(s, [v3(sx * .04, 2.5, 0), v3(sx * .22, 2.85, 0), v3(sx * .46, 2.95, 0), v3(sx * .58, 2.8, 0)], .022, GOLD, 6, 5)
        tube(s, volute(v3(0, 2.66, 0), .1, 1.2, 0, 1), [.012] * 19, 5, [GOLD] * 19, [Z2] * 19)
        c = v3(sx * .58, 2.6, 0)
        lathe(s, [(.16, .06), (.17, .1), (.1, .18), (.03, .22)], 12, TEAL, at=c, cols=[GOLD, TEAL, TEAL, GOLD])
        lathe(g, [(.02, -.17), (.1, -.13), (.145, -.02), (.15, .07)], 12, hexc('#ffe2a6'), at=c, cols=[hexc('#ffc870'), hexc('#ffe2a6'), hexc('#fff0c8'), hexc('#ffd890')])
        sphere(s, c - UP * .19, .025, GOLD, 6)
    out(emit, 'parkMast', solid=s, glow=g)

    s, w = MB(), MB()                           # a bench: two waves of cast iron, slats between
    for sx in (-1, 1):
        x = sx * .72
        pipe(s, [v3(x, 0, -.32), v3(x, .2, -.26), v3(x, .42, -.24), v3(x, .7, -.34), v3(x, .9, -.42)], .028, TEAL, 6, 4)
        pipe(s, [v3(x, 0, .26), v3(x, .22, .2), v3(x, .42, .22), v3(x, .41, -.02), v3(x, .4, -.24)], .028, TEAL, 6, 4)
        pipe(s, [v3(x, .52, -.28), v3(x, .66, -.05), v3(x, .64, .2), v3(x, .46, .24)], .024, GOLD, 6, 4)
        tube(s, volute(v3(x, .25, -.03), .12, 1.4, 0, 1), [.014] * 19, 5, [TEAL] * 19, [Z2] * 19)
    for k in range(5):
        box(w, v3(0, .445 - .006 * abs(k - 2), -.17 + .088 * k), (.84, .014, .038), WARM)
    for k in range(4):
        box(w, v3(0, .57 + .092 * k, -.285 - .036 * k), (.84, .038, .013), WARM, M=rot_x(-.36))
    out(emit, 'parkBench', solid=s, tri_planks=w)

    s = MB()                                    # a big flower pot
    lathe(s, [(.3, -.05), (.33, .05), (.3, .1), (.5, .5), (.56, .54), (.56, .6), (.5, .61), (.46, .55)], 18, CORAL, cols=[NAVY, GOLD, NAVY, TEAL, GOLD, PEARL, GOLD, INK])
    for k in range(9):
        a = math.tau * k / 9
        sphere(s, (math.cos(a) * .43, .33, math.sin(a) * .43), .045, PEARL, 9)
    disc(s, .55, .001, .48, 18, hexc('#4a3626'))
    flowers(s, random.Random(21), v3(0, .55, 0), .46, 26)
    out(emit, 'parkPot', solid=s)

    s = MB()                                    # a litter bin like a puffer fish with its mouth open
    lathe(s, [(.2, 0), (.24, .03), (.34, .3), (.36, .5), (.3, .74), (.22, .86), (.2, .9), (.17, .88), (.16, .6)], 16, SUN, cols=[NAVY, NAVY, PEARL, SUN, SUN, SUN, CORAL, CORAL, INK])
    for sx in (-1, 1):
        for r, c, k in ((.075, PEARL, 0), (.045, INK, .045)):
            sphere(s, (sx * .17, .66, .24 + k), r, c, 9)
        tube(s, [v3(sx * .33, .5, 0), v3(sx * .46, .56, -.03), v3(sx * .52, .54, -.06)], [.07, .09, .02], 6, [CORAL] * 3, [Z2] * 3, squash=[(.3, 1)] * 3)
    for u in (.32, .5):
        for k in range(8):
            a = math.tau * (k + (u > .4) * .5) / 8
            if math.sin(a) > .75:
                continue
            d = v3(math.cos(a), 0, math.sin(a))
            bar(s, d * .33 + UP * u, d * .45 + UP * (u + .03), .035, PEARL, 5, .003)
    out(emit, 'parkBin', solid=s)
    s, g = MB(), MB()
    railing(s, g, v3(-1, 0, 0), v3(1, 0, 0))
    out(emit, 'parkRail', solid=s)
    s = MB()                                    # a tall mast with pennants
    lathe(s, [(.12, -.4), (.12, .1), (.06, .2), (.045, 6.2), (.07, 6.25), (.09, 6.34), (.001, 6.46)], 10, WHITE, cols=[NAVY, NAVY, GOLD, WHITE, GOLD, GOLD, GOLD])
    out(emit, 'parkPole', solid=s)
    s, g = MB(), MB()                           # a string of lamps between two masts of the plaza
    L, sag = 2 * MASTS * math.sin(math.pi / 8), .62
    q = [v3(-L / 2 + L * i / 24, -sag * 4 * (i / 24) * (1 - i / 24), 0) for i in range(25)]
    tube(s, q, [.012] * 25, 4, [NAVY] * 25, [Z2] * 25, cap=False)
    for i in range(1, 24):
        if i % 3 == 0:                          # and little pennants
            p = q[i]
            for f in (1, -1):
                w = [s.add(p + d, (0, 0, f), PALETTE[(i // 3) % 5]) for d in (v3(-.13, -.01, 0), v3(0, -.34, 0), v3(.13, -.01, 0))]
                s.tri(*(w if f > 0 else w[::-1]))
        else:
            lathe(s, [(.02, -.05), (.024, 0)], 5, NAVY, at=q[i])
            bulb(g, q[i] - UP * .09, .05, k=i)
    out(emit, 'parkGarland', solid=s, glow=g)
    c = MB()
    sheet(c, lambda u, v: v3(.05 + 1.25 * u, 6.1 - .75 * v * (1 - .25 * u) - .1 * u, .06 * math.sin(u * 6)), 8, 4, lambda u, v: (1, 1, 1) if abs(v - .5) > .18 else (.86, .86, .86), wind=lambda u, v: (u, 0), flat=False)
    out(emit, 'parkPole', cloth=c)


def build_park(emit):
    gate(emit); plaza(emit); carousel(emit); wheel(emit); arena(emit); bumper(emit); coaster(emit); stall(emit); cart(emit); small(emit)
    build_animals(emit)
    build_crew(emit)
