"""「篝火木屋」 behind the camp (+z looks south over the fire to the bay).

An A-frame, 15 x 11 m at the floor, two cedar roofs that come down to the ground and meet 11.4 m up:
  ground floor  living room open to the ridge behind a gable of glass, hearth in a stone chimney, kitchen, long table
  first floor   sleeping gallery over the living room, bathroom
  loft          low beds under the ridge on both sides of the chimney
A deck runs along the front; east of the house it carries an open cookhouse under a roof of its own.
"""
import math
import random

from arch import Villa
from villa_surf import rope_rail

F0, F1, F2 = 0.0, 3.3, 6.3                      # floor levels
C0, C1 = 3.02, 6.04                             # undersides of the slabs above
EXT, INT = 0.3, 0.16
RIDGE, PITCH = 11.4, 1.55                       # underside of the roof at the ridge, fall per metre
ZB, ZF = -6.0, 5.0                              # back wall, glass front
ZG = -0.15                                      # where the upper floors end, open to the living room
EAVE = 7.8                                      # half width at the eaves, below the floor
ROOF0, ROOF1 = -7.0, 7.2                        # the roof stands over both gables
TRUSS = (-6.85, -3.2, 2.4, 7.05)
CHIM = (-0.8, -0.15, 0.8, 0.65)                 # the chimney
DECK = 8.6                                      # front edge of the deck
KX0, KX1, KZ0 = 8.15, 13.8, -1.0                # the cookhouse
PROBE_BOUNDS = (-8.8, -0.8, -7.5, 14.8, 12.8, 10.0)
STEP = 0.165


def under(x):
    """Height of the roof's underside."""
    return RIDGE - PITCH * abs(x)


def reach(y):
    """Half width under the roof at height y."""
    return (RIDGE - y) / PITCH


def build():
    v = Villa('camp')
    ground(v)
    gables(v)
    floors(v)
    chimney(v)
    roof(v)
    cookhouse(v)
    fire_ring(v)
    import shore_items  # noqa: F401
    import villa_camp_rooms
    villa_camp_rooms.furnish(v)
    v.col.extra['indoor'] = [[-7.0, ZB, 7.0, ZF]]
    v.col.extra['kit'] = 'shore_kit'
    return v


def ground(v):
    L, S = 'larch', 'fieldstone'
    w = reach(0) + 0.05
    v.slab(-w, ZB - 0.15, w, ZF + 0.15, F0, 0.3, 'wood_floor', 'concrete', edge=S, lm_bottom=0, skip='D')
    q = 7.1                                                                    # stone base; the roofs come down outside it
    for (a, c, b, d) in ((-q, ZB - 0.17, q, ZB + 0.15), (-q, ZB + 0.15, -q + 0.3, ZF), (q - 0.3, ZB + 0.15, q, ZF)):
        v.block(a, -2.6, c, b, F0 - 0.3, d, S, skip='UD', lm=0.35, lod=True)
    for (a, c, b, d) in ((-8.0, ZF + 0.15, KX1, DECK), (KX0, KZ0, KX1, ZF + 0.15)):
        v.slab(a, c, b, d, F0, 0.12, 'deck', L, edge=L, lm_top=0.7, lm_bottom=0, skip='D', lod='top')
        v.block(a + 0.14, -2.6, c + (0.14 if c < 0 else 0), b - 0.14, F0 - 0.12, d - (0.14 if d > 6 else 0), 'charred', skip='UD', lm=0.25)
    v.trim.box(-8.02, -0.36, DECK - 0.02, KX1 + 0.02, -0.02, DECK + 0.03, L)
    for x in (-7.5, -5.0, -2.5, 2.5, 5.0, 7.4, 9.5, 11.6, 13.5):                # stone piers under the front edge
        v.trim.box(x - 0.24, -2.6, DECK - 0.4, x + 0.24, -0.36, DECK + 0.0, S)
    for z in (KZ0 + 0.3, 2.0, 5.2):
        v.trim.box(KX1 - 0.4, -2.6, z - 0.24, KX1 + 0.0, -0.14, z + 0.24, S)
    n = 8
    for k in range(n):                                                          # front steps between stone cheeks
        v.block(-1.9, -2.6, DECK + k * 0.34, 1.9, F0 - STEP * (k + 1), DECK + (k + 1) * 0.34, L, skip='D', lm=0.5, mats={'U': 'deck'})
    for s in (-1, 1):
        for k in range(3):
            z0, z1 = DECK + 0.02 + k * 0.92, DECK + 0.94 + k * 0.92
            y = -STEP * (2.7 * k + 0.3)
            v.block(min(s * 1.92, s * 2.34), -2.6, z0, max(s * 1.92, s * 2.34), y, z1, S, skip='D', lm=0.4)
            v.trim.box(min(s * 1.88, s * 2.38), y, z0 - 0.02, max(s * 1.88, s * 2.38), y + 0.07, z1 + 0.02, 'concrete')
    for k in range(3):                                                          # back door
        v.block(-4.7, -2.4, ZB - 1.55 - k * 0.34, -2.6, F0 - STEP * (k + 1), ZB - 1.21 - k * 0.34, S, skip='D', lm=0.4)
    v.block(-4.7, -2.4, ZB - 1.21, -2.6, F0, ZB - 0.17, S, skip='D', lm=0.4)
    r = lambda *a: rope_rail(v, *a, F0)                                         # noqa: E731
    r(-7.92, DECK - 0.08, -1.98, DECK - 0.08)
    r(1.98, DECK - 0.08, KX1 - 0.08, DECK - 0.08)
    r(-7.92, ZF + 0.5, -7.92, DECK - 0.08)
    r(KX1 - 0.08, KZ0 + 0.1, KX1 - 0.08, DECK - 0.08)
    v.lod.box(-8.0, -1.6, ZF, KX1, 0, DECK, 'larch')


def fill(v, z, y0, y1, q, mats, lm):
    """The part of a gable between the wall (up to |x| = q) and the roof, for one storey."""
    for zz, n, m, w in ((z - 0.15, -1, mats[0], lm[0]), (z + 0.15, 1, mats[1], lm[1])):
        for s in (-1, 1):
            tip = [(s * reach(y1), y1, zz)] if reach(y1) - q > 0.01 else []
            v.shell.poly([(s * q, y0, zz), (s * reach(y0), y0, zz), *tip, (s * q, y1, zz)], m, lm=w, normal=(0, 0, n))
    for s in (-1, 1):
        n = max(1, round((y1 - y0) / 0.6))
        for k in range(n):                                                      # collision follows the slope
            ya, yb = y0 + (y1 - y0) * k / n, y0 + (y1 - y0) * (k + 1) / n
            a, b = s * q, s * max(reach(yb), q + 0.05)
            v.col.box(min(a, b), ya, z - 0.15, max(a, b), yb, z + 0.15)


def gables(v):
    X, P, K, L = 'charred', 'board_white', 'larch_board', 'larch'
    G = lambda at, w, sill, head, panes=2, **kw: dict(at=at, w=w, sill=sill, head=head, kind='glass', panes=panes, **kw)      # noqa: E731
    # ------------------------------------------------------------ back
    m, lm = (X, P), (0.5, 1)
    v.wall(-5.3, ZB, 5.3, ZB, F0, C0, EXT, m, lm=lm, lod='-', openings=[
        dict(at=-4.2, w=1.05, head=2.3, kind='door', mat='paint_teal', hinge='a', swing=1, label='后门'), G(-2.7, 1.2, 1.1, 2.3, 1), G(3.7, 1.1, 1.1, 2.1, 1)])
    fill(v, ZB, F0, C0, 5.3, m, lm)
    v.wall(-3.35, ZB, 3.35, ZB, F1, C1, EXT, m, lm=lm, lod='-', openings=[G(-0.9, 1.8, 1.35, 2.4, 2)])
    fill(v, ZB, F1, C1, 3.35, m, lm)
    v.wall(-1.4, ZB, 1.4, ZB, F2, under(1.4), EXT, (X, K), lm=lm, lod='-', skirt=False, openings=[dict(at=-0.6, w=1.2, sill=0.75, head=1.95, kind='glass', panes=1, round=True)])
    fill(v, ZB, F2, under(1.4), 1.4, (X, K), lm)
    for zz, n, mm, w in ((ZB - 0.15, -1, X, 0.5), (ZB + 0.15, 1, K, 1)):
        v.shell.poly([(-1.4, under(1.4), zz), (1.4, under(1.4), zz), (0, RIDGE, zz)], mm, lm=w, normal=(0, 0, n))
    v.col.box(-1.1, under(1.4), ZB - 0.15, 1.0, RIDGE - 0.3, ZB + 0.15)
    for y0, y1 in ((C0 - 0.02, F1 + 0.05), (C1 - 0.02, F2 + 0.05)):
        q = reach(y1) - 0.02
        v.band(-q, ZB, q, ZB, y0, y1, -1, mat=L)
    v.lod.poly([(-reach(0), 0, ZB), (reach(0), 0, ZB), (0, RIDGE, ZB)], X, normal=(0, 0, -1))
    # ------------------------------------------------------------ front: boards at the foot of the roofs, all the rest is glass
    m, lm = (P, X), (1, 0.6)
    top = 2.9
    v.wall(-5.1, ZF, 5.1, ZF, F0, top, EXT, m, lm=lm, lod='+', openings=[
        G(-4.9, 2.1, 0.25, 2.62, 1), dict(at=-2.6, w=5.2, head=2.62, kind='slider', panels=4, slide={1: -1, 2: 1}), G(2.8, 2.1, 0.25, 2.62, 1)])
    fill(v, ZF, F0, top, 5.1, m, lm)
    xs = [-reach(top) + 0.05, -3.2, -1.6, 0.0, 1.6, 3.2, reach(top) - 0.05]
    mid = 6.1
    for a, b in zip(xs, xs[1:]):
        lo = min(mid, under(a) - 0.05), min(mid, under(b) - 0.05)
        v.glass.poly([(a, top, ZF), (b, top, ZF)] + ([(b, lo[1], ZF)] if lo[1] > top + 0.1 else []) + ([(a, lo[0], ZF)] if lo[0] > top + 0.1 else []), 'glass')
    q = reach(mid) - 0.03
    v.glass.poly([(-q, mid, ZF), (q, mid, ZF), (0, RIDGE - 0.05, ZF)], 'glass')
    for x in (-3.2, -1.6, 0.0, 1.6, 3.2):
        v.trim.box(x - 0.06, top, ZF - 0.09, x + 0.06, under(x) - 0.03, ZF + 0.09, L)
    v.trim.box(-reach(top), top - 0.09, ZF - 0.17, reach(top), top + 0.09, ZF + 0.17, L)
    v.trim.box(-q, mid - 0.08, ZF - 0.11, q, mid + 0.08, ZF + 0.11, L)
    y = top
    while y < RIDGE - 0.6:                                                       # collision of the glass
        r = reach(y + 0.7)
        v.col.box(-r, y, ZF - 0.12, r, y + 0.7, ZF + 0.12, False)
        y += 0.7
    v.lod.poly([(-reach(0), 0, ZF), (reach(0), 0, ZF), (0, RIDGE, ZF)], 'glass', normal=(0, 0, 1))


def floors(v):
    B, P, K, L = 'larch', 'board_white', 'larch_board', 'larch'
    up1, up2 = (-1.3, ZB + 0.15, 3.35, -4.62), (-2.75, -4.5, 1.0, -3.4)
    a, b = reach(F1) - 0.05, reach(F2) - 0.05
    v.slab(-a, ZB, a, ZG, F1, 0.28, 'wood_floor', K, edge=B, holes=[up1])
    v.slab(-b, ZB, b, ZG, F2, 0.26, 'wood_floor', K, edge=B, holes=[up2])
    v.stair(ZB + 0.2, -4.66, 3.5, -1.3, F0, F1, 19, axis='x', tread=L, open_sides=('+',))
    v.stair(-4.44, -3.46, -2.85, 1.0, F1, F2, 17, axis='x', tread=L, open_sides=('-', '+'), through=True)
    v.balustrade(-1.27, -4.6, 3.4, -4.6, F1)
    v.balustrade(3.38, ZB + 0.2, 3.38, -4.62, F1)
    v.balustrade(-2.6, -4.53, 1.0, -4.53, F2)
    v.balustrade(-2.6, -3.37, 1.0, -3.37, F2)
    for s in (-1, 1):                                                            # galleries, on both sides of the chimney
        for F, q in ((F1, reach(F1 + 1.0)), (F2, reach(F2 + 1.0))):
            q = 1.4 if s > 0 and F == F1 else q                                  # (the bathroom's wall takes over)
            v.balustrade(min(s * 0.82, s * q), ZG - 0.07, max(s * 0.82, s * q), ZG - 0.07, F)
    for z in (-5.0, -3.2, -1.7, -0.3):                                           # joists
        q0, q1 = reach(C0) - 0.1, reach(C1) - 0.1
        for (xa, xb) in ((-q0, -1.35), (3.4, q0)) if z < -4.62 else ((-q0, q0),):
            v.trim.box(xa, C0 - 0.2, z - 0.07, xb, C0, z + 0.07, L, skip='U')
        for (xa, xb) in ((-q1, q1),):
            v.trim.box(xa, C1 - 0.17, z - 0.06, xb, C1, z + 0.06, L, skip='U')
    # bathroom on the first floor, east
    v.wall(1.5, -3.2, 1.5, -0.3, F1, C1, INT, (P, 'bath_tile'), openings=[dict(at=-2.0, w=0.9, head=2.15, kind='door', mat='paint_teal', hinge='b', swing=1, label='浴室门')])
    for z, m in ((-3.2, (P, 'bath_tile')), (-0.3, ('bath_tile', K))):
        v.wall(1.5, z, 3.4, z, F1, C1, INT, m)
        q = 3.4
        for zz, n, mm in ((z - 0.08, -1, m[0]), (z + 0.08, 1, m[1])):
            v.shell.poly([(q, F1, zz), (reach(F1), F1, zz), (reach(C1), C1, zz), (q, C1, zz)], mm, normal=(0, 0, n))
        for k in range(5):
            y0, y1 = F1 + 2.74 * k / 5, F1 + 2.74 * (k + 1) / 5
            v.col.box(q, y0, z - 0.08, max(q + 0.05, reach(y1)), y1, z + 0.08)
    v.finish(1.6, -3.1, 5.1, -0.4, F1 + 0.012, 'terrazzo')


def chimney(v):
    S, L = 'fieldstone', 'larch'
    x0, z0, x1, z1 = CHIM
    o, sill, top = 0.48, 0.4, 1.2
    v.block(x0, F0, z0, x1, F0 + sill, z1, S, skip='D')
    v.block(x0, F0 + sill, z0, -o, F0 + top, z1, S, skip='UD')
    v.block(o, F0 + sill, z0, x1, F0 + top, z1, S, skip='UD')
    v.block(-o, F0 + sill, z0, o, F0 + top, z0 + 0.14, S, skip='UD', mats={'S': 'black'})
    v.block(x0, F0 + top, z0, x1, 12.3, z1, S, lod=True)
    v.block(x0 - 0.25, F0, z1, x1 + 0.25, F0 + 0.32, z1 + 0.5, S, skip='D')
    v.trim.box(x0 - 0.29, F0 + 0.32, z1 - 0.02, x1 + 0.29, F0 + 0.39, z1 + 0.54, 'concrete')
    v.trim.box(x0 - 0.14, F0 + 1.45, z1 - 0.06, x1 + 0.14, F0 + 1.62, z1 + 0.24, L)
    v.trim.box(x0 - 0.08, 12.3, z0 - 0.08, x1 + 0.08, 12.42, z1 + 0.08, 'concrete')
    for x in (-0.38, 0.38):
        v.trim.box(x - 0.14, 12.42, 0.1, x + 0.14, 12.75, 0.4, 'terracotta')


COURSE = EAVE / round(EAVE * math.sqrt(1 + PITCH * PITCH) / 0.3)                # horizontal share of one course of shingles
_W = [(5.6, 6.6, 1.5, 3.9), (5.6, 6.6, -3.3, -1.3), (3.6, 4.6, -2.3, -0.7), (1.15, 2.25, -2.5, -0.9)]      # |x| from .. to, z from .. to: ground floor, gallery, loft
WINDOWS = {-1: _W, 1: _W}


def roof(v):
    L, t = 'larch', 0.24
    k = math.sqrt(1 + PITCH * PITCH)
    ye = under(EAVE)
    snap = lambda r: round(r / COURSE) * COURSE                                  # noqa: E731
    span = ROOF1 - ROOF0
    for s in (-1, 1):
        n = (s * PITCH / k, 1 / k, 0)
        e0, e1 = ((s * EAVE, ye, z) for z in ((ROOF0, ROOF1) if s < 0 else (ROOF1, ROOF0)))
        U = lambda z: z - ROOF0 if s < 0 else ROOF1 - z                          # noqa: E731,B023
        holes = [(min(U(c), U(d)), snap(EAVE - b), max(U(c), U(d)), snap(EAVE - a)) for a, b, c, d in WINDOWS[s]]
        for i, (u0, r0, u1, r1) in enumerate(v._cells(0.0, 0.0, span, EAVE, holes)):
            v.slope(e0, e1, (-s, 0), PITCH, shape=[(u0, r0), (u1, r0), (u1, r1), (u0, r1)], under='larch_board', thick=t, seed=3 + i, timber=L)

        def p(u, r, up):                                                         # a point of the plane, `up` above its underside
            z = ROOF0 + u if s < 0 else ROOF1 - u                                # noqa: B023
            return (s * (EAVE - r) + n[0] * up, ye + r * PITCH + n[1] * up, z)   # noqa: B023
        for (u0, r0, u1, r1) in holes:                                           # shaft, frame and pane of a roof window
            zd = -1 if s > 0 else 1
            for (a, b, m) in (((u0, r0), (u0, r1), (0, 0, zd)), ((u1, r0), (u1, r1), (0, 0, -zd)), ((u0, r0), (u1, r0), (-s / k, PITCH / k, 0)), ((u0, r1), (u1, r1), (s / k, -PITCH / k, 0))):
                v.shell.poly([p(*a, 0), p(*b, 0), p(*b, t + 0.03), p(*a, t + 0.03)], L, lm=0.4, normal=m)
            v.glass.poly([p(u0, r0, t), p(u1, r0, t), p(u1, r1, t), p(u0, r1, t)], 'glass')
            um = (u0 + u1) / 2
            for (a, b) in (((u0, r0), (u1, r0)), ((u0, r1), (u1, r1)), ((u0, r0), (u0, r1)), ((u1, r0), (u1, r1)), ((um, r0), (um, r1))):
                v.beam(p(*a, t + 0.02), p(*b, t + 0.02), 0.05 if a[0] == b[0] == um else 0.09, 0.13, 'bronze', up=n)
            r = r0                                                               # collision of the pane, stepped like the roof
            while r < r1 - 0.01:
                q = min(r1, r + 0.3)
                A, B = p(u0, r, 0), p(u1, q, 0)
                v.col.box(min(A[0], B[0]), A[1], min(A[2], B[2]), max(A[0], B[0]), B[1] + 0.3, max(A[2], B[2]), False)
                r = q
        for z in (ROOF0, ROOF1):                                                 # barge boards, white inner line
            o = -0.02 if z < 0 else 0.02
            v.beam((s * EAVE, ye + t * k / 2, z + o), (0, RIDGE + t * k / 2, z + o), 0.07, t + 0.2, L, up=n)
            v.beam((s * EAVE, ye - 0.1, z - o), (0, RIDGE - 0.1, z - o), 0.05, 0.1, 'board_white', up=n)
        for z in TRUSS:
            v.beam((s * (reach(0) - 0.06), under(reach(0) - 0.06) - 0.22, z), (0, RIDGE - 0.22, z), 0.16, 0.26, L, up=n)
        for x in (1.75,):
            v.beam((s * x, under(x) - 0.2, ROOF0 + 0.1), (s * x, under(x) - 0.2, ROOF1 - 0.1), 0.14, 0.2, L)
        v.trim.box(min(s * (EAVE - 0.05), s * (EAVE + 0.07)), ye - 0.14, ROOF0, max(s * (EAVE - 0.05), s * (EAVE + 0.07)), ye + 0.03, ROOF1, L)
        v.block(min(s * 7.42, s * 7.78), -2.6, ROOF0 + 0.2, max(s * 7.42, s * 7.78), ye - 0.02, ROOF1 - 0.2, 'fieldstone', skip='D', lm=0.4, lod=True)      # the roofs stand on a low wall
    v.beam((0, RIDGE - 0.24, ROOF0 + 0.1), (0, RIDGE - 0.24, ZG - 0.02), 0.2, 0.3, L)
    v.beam((0, RIDGE - 0.24, CHIM[3] + 0.02), (0, RIDGE - 0.24, ROOF1 - 0.1), 0.2, 0.3, L)
    y = RIDGE + t * k
    v.ridge((0, y - 0.06, ROOF0 - 0.05), (0, y - 0.06, CHIM[1] - 0.02))
    v.ridge((0, y - 0.06, CHIM[3] + 0.02), (0, y - 0.06, ROOF1 + 0.05))
    for z in (2.4, 7.05, ROOF0 + 0.15):                                          # collar beams
        yc = 8.6
        v.beam((-reach(yc) + 0.1, yc, z), (reach(yc) - 0.1, yc, z), 0.14, 0.22, L)
        v.beam((0, yc, z), (0, RIDGE - 0.3, z), 0.14, 0.14, L, up=(0, 0, 1))
    for s in (-1, 1):                                                            # boards crossing above the ridge
        for z in (ROOF0, ROOF1):
            v.beam((-s * 0.55, RIDGE + 0.45 - 0.62 * PITCH, z), (s * 0.62, RIDGE + 0.45 + 0.6 * PITCH, z), 0.09, 0.22, L, up=(0, 0, 1))
    v.lod.box(-0.2, RIDGE, ROOF0, 0.2, y, ROOF1, 'shingle')


def cookhouse(v):
    """Open roof on posts over the cooking place and the long table."""
    L, S = 'larch', 'fieldstone'
    x0, x1, z0, z1, y = KX0 + 0.35, KX1 - 0.35, KZ0 + 0.35, 5.6, 2.75
    for x in (x0, x1):
        for z in (z0, (z0 + z1) / 2, z1):
            v.block(x - 0.2, F0, z - 0.2, x + 0.2, F0 + 0.55, z + 0.2, S, skip='D', lm=0.5)
            v.trim.box(x - 0.23, 0.55, z - 0.23, x + 0.23, 0.61, z + 0.23, 'concrete')
            v.trim.box(x - 0.09, 0.61, z - 0.09, x + 0.09, y - 0.1, z + 0.09, L)
            v.col.box(x - 0.1, 0.61, z - 0.1, x + 0.1, y, z + 0.1, False)
            for d in (-1, 1):                                                    # braces
                if z0 - 0.1 < z + d * 0.7 < z1 + 0.1:
                    v.beam((x, y - 0.85, z), (x, y - 0.12, z + d * 0.7), 0.09, 0.09, L)
            v.beam((x, y - 0.85, z), (x + (0.7 if x == x0 else -0.7), y - 0.12, z), 0.09, 0.09, L)
    for x in (x0, x1):
        v.beam((x, y, z0 - 0.35), (x, y, z1 + 0.35), 0.16, 0.22, L)
    for z in (z0, (z0 + z1) / 2, z1):
        v.beam((x0 - 0.35, y + 0.02, z), (x1 + 0.35, y + 0.02, z), 0.14, 0.2, L)
    v.hip_roof(x0 - 0.75, z0 - 0.75, x1 + 0.75, z1 + 0.75, y + 0.1, 0.55, rafters=0.62, seed=8, under='larch_board')
    v.wall(KX0 + 0.5, KZ0 + 0.2, KX1 - 0.5, KZ0 + 0.2, F0, 1.75, 0.2, ('charred', 'larch_board'), lm=(0.4, 0.8), cap='larch')


FIRE = (4.0, 17.0)                              # the camp's fire (src/world/Props.ts), and the levelled ground round it
YARD = 2.62 - 4.05


# the way of the stone trail past the fire, as src/world/Trail.ts lays it (middle line, in the building's own metres), and half its width
TRAIL = [(x + 66, z - 158) for x, z in ((-51.52, 170.31), (-53.21, 169.20), (-55.0, 168.5), (-56.83, 168.48), (-58.71, 169.05), (-60.67, 169.91), (-62.59, 170.77), (-64.53, 171.46), (-66.56, 172.26), (-68.51, 172.9), (-70.3, 173.04))]
TRAIL_HALF = 1.12


def beside_trail(pts):
    """What is left of a flat stone outside the trail's kerb: [(x, z), …], maybe empty."""
    mx, mz = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
    best = None
    for (ax, az), (bx, bz) in zip(TRAIL, TRAIL[1:]):
        dx, dz = bx - ax, bz - az
        t = min(1, max(0, ((mx - ax) * dx + (mz - az) * dz) / (dx * dx + dz * dz)))
        d = math.hypot(ax + dx * t - mx, az + dz * t - mz)
        if best is None or d < best[0]:
            n = math.hypot(dx, dz)
            best = (d, ax, az, dz / n, -dx / n)                      # a point of the line and the direction across it, towards the fire
    _, ax, az, nx, nz = best
    if (FIRE[0] - ax) * nx + (FIRE[1] - az) * nz < 0:
        nx, nz = -nx, -nz
    side = lambda p: (p[0] - ax) * nx + (p[1] - az) * nz - TRAIL_HALF - 0.012      # noqa: E731
    out = []
    for p, q in zip(pts, pts[1:] + pts[:1]):
        a, b = side(p), side(q)
        if a >= 0:
            out.append(p)
        if a * b < 0:
            out.append((p[0] + (q[0] - p[0]) * a / (a - b), p[1] + (q[1] - p[1]) * a / (a - b)))
    area = abs(sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(out, out[1:] + out[:1]))) / 2 if len(out) > 2 else 0
    return out if area > 0.012 else []


def fire_ring(v):
    """Flagstones in rings round the fire, with a raised rim; on the side of the house they are cut to the kerb of the trail."""
    rnd = random.Random(11)
    cx, cz = FIRE
    r = 1.22
    for k, w in enumerate((0.42, 0.5, 0.46, 0.55, 0.5, 0.34)):
        n = round(2 * math.pi * (r + w / 2) / (0.62 if k < 5 else 0.5))
        shift = rnd.random()
        for i in range(n):
            a0, a1 = (2 * math.pi * (i + shift + d) / n for d in (0.02, 0.98))
            q0, q1 = r + 0.015, r + w - 0.015
            top = YARD + rnd.uniform(0.02, 0.034) + (0.05 if k == 5 else 0)
            P = lambda a, q: (cx + math.sin(a) * q, cz + math.cos(a) * q)      # noqa: E731
            j = [rnd.uniform(-0.015, 0.015) for _ in range(4)]
            stone = beside_trail([P(a0, q0 + j[0]), P(a1, q0 + j[1]), P(a1, q1 + j[2]), P(a0, q1 + j[3])])
            if not stone:
                continue
            v.trim.poly([(x, top, z) for x, z in stone], 'travertine' if k == 5 else 'fieldstone', normal=(0, 1, 0))
            mx, mz = sum(p[0] for p in stone) / len(stone), sum(p[1] for p in stone) / len(stone)
            for p, q in zip(stone, stone[1:] + stone[:1]):
                v.trim.poly([(p[0], top, p[1]), (q[0], top, q[1]), (q[0], YARD - 0.06, q[1]), (p[0], YARD - 0.06, p[1])], 'fieldstone', normal=((p[0] + q[0]) / 2 - mx, 0, (p[1] + q[1]) / 2 - mz))
        r += w
