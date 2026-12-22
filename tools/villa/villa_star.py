"""「观星台」 (id `star`): the observatory on the north-east shoulder of the mountain, after the old ones on their platforms of stone.

A walled terrace over the north cliff with an armillary sphere in its court. The hall below holds the star chart, the globe and
the books; above it, beside an open deck, a square room carries a skirt of grey tiles and a dome of green bronze with a slit to
the north, through which the great telescope looks. Front (+z) north, over the sea; one comes from the trail in the west (+x).
"""
import math

import cnstyle as cn
from arch import Villa

C, F0, F1 = -0.45, 0.0, 3.4                    # court, hall, deck and dome room
C0, C1 = F0 + 3.15, F1 + 2.55
X0, X1, ZB, ZF = -7.0, 2.6, -4.0, 2.6           # middle of the hall's outside walls
UX, UZ = -1.4, 1.6                              # the dome room ends there: square, between X0 and UX, ZB and UZ
DOME = ((X0 + UX) / 2, (ZB + UZ) / 2, 2.42)     # middle and radius of the dome
HOLE = (-6.0, -3.9, -2.8, -2.95)
PZ = 3.62                                       # posts of the porch, rail of the deck
EX0, EX1, EZ0, EZ1 = -9.2, 8.6, -5.5, 6.2       # the terrace
GATE = (-2.0, 1.25)                             # where the steps come up: middle and half width
STEPS, RISE, RUN = 17, 2.85 / 17, 0.33
PROBE_BOUNDS = (-9.4, -0.7, -5.7, 8.8, 8.8, 6.6)
SHADES = ('glow', 'glow_red')
WOOD, BOARD, PL, CEIL, FL = cn.WOOD, cn.BOARD, 'limewash', 'larch_board', 'plank_old'


def build():
    v = Villa('star')
    terrace(v)
    hall(v)
    upper(v)
    dome(v)
    steps_down(v)
    import villa_star_rooms
    villa_star_rooms.furnish(v)
    v.col.extra['kit'] = 'mount_kit,star_kit'
    v.col.extra['indoor'] = [[X0, ZB, X1, ZF, F0 - 0.3, F1 - 0.2], [X0, ZB, UX, UZ, F1 - 0.2, F1 + 5]]
    return v


def leaves(at, w, n, lat='rows', head=2.45):
    return dict(at=at, w=w, sill=0.0, head=head, kind='glass', panes=n, lat=lat)


def door(at, label, hinge='a', swing=1, w=1.0, lat='rows', head=2.45, angle=1.5, hung=None):
    return dict(at=at, w=w, head=head, kind='door', hinge=hinge, swing=swing, label=label, lat=lat, angle=angle, hung=hung)


def win(at, w, sill, head, n, lat='step'):
    return dict(at=at, w=w, sill=sill, head=head, kind='glass', panes=n, lat=lat)


# ================================================================== the terrace
def terrace(v):
    y, T = C, v.trim
    v.slab(EX0, EZ0, EX1, EZ1, y, 0.16, 'flag_grey', 'stone_grey', edge='stone_grey', lm_top=0.8, holes=[(X0 - 0.2, ZB - 0.2, X1 + 0.2, PZ + 0.1)])
    for (x0, z0, x1, z1, low) in ((EX0 - 0.3, EZ1, EX1 + 0.3, EZ1 + 0.32, -4.4), (EX0 - 0.3, EZ0, EX0, EZ1, -3.4), (EX1, EZ0, EX1 + 0.3, EZ1, -3.6)):
        T.box(x0, low, z0, x1, y - 0.02, z1, 'stone_grey', skip='D')
        T.box(x0 - 0.03, y - 0.02, z0 - 0.03, x1 + 0.03, y + 0.05, z1 + 0.03, 'granite', skip='D')
        v.col.box(x0, low, z0, x1, y + 0.04, z1)
        v.lod.box(x0, low, z0, x1, y, z1, 'stone_grey')
    # the slope behind is held back by rough stone that steps down towards the sea at both ends
    T.box(EX0 - 0.3, y - 0.3, EZ0 - 0.35, EX1 + 0.3, y + 3.0, EZ0, 'stone_grey', skip='D')
    T.box(EX0 - 0.36, y + 3.0, EZ0 - 0.41, EX1 + 0.36, y + 3.12, EZ0 + 0.06, 'granite', skip='D')
    v.col.box(EX0 - 0.3, y - 0.3, EZ0 - 0.35, EX1 + 0.3, y + 3.12, EZ0)
    v.lod.box(EX0 - 0.3, y - 0.3, EZ0 - 0.35, EX1 + 0.3, y + 3.1, EZ0, 'stone_grey')
    for x, runs in ((EX0 - 0.15, ((EZ0, EZ0 + 1.9, 2.4), (EZ0 + 1.9, EZ0 + 3.6, 1.7), (EZ0 + 3.6, EZ0 + 5.2, 0.95))), (EX1 + 0.15, ((EZ0, EZ0 + 1.1, 2.2), (EZ0 + 1.1, EZ0 + 2.2, 1.2)))):
        for (a, b, h) in runs:
            T.box(x - 0.15, y, a, x + 0.15, y + h, b, 'stone_grey', skip='D')
            T.box(x - 0.19, y + h, a, x + 0.19, y + h + 0.08, b + 0.04, 'granite', skip='D')
            v.col.box(x - 0.15, y, a, x + 0.15, y + h + 0.08, b)
    # carved rail of pale stone along the open sides
    G = dict(h=0.85, mat='granite', every=1.5)
    cn.railing(v, EX0 - 0.13, EZ1 + 0.15, EX1 + 0.13, EZ1 + 0.15, y + 0.05, **G)
    cn.railing(v, EX0 - 0.13, EZ0 + 5.25, EX0 - 0.13, EZ1 + 0.15, y + 0.05, ends=(True, False), **G)
    cn.railing(v, EX1 + 0.13, GATE[0] + GATE[1] + 0.1, EX1 + 0.13, EZ1 + 0.15, y + 0.05, ends=(True, False), **G)
    # a ring of dark slabs round the armillary sphere, with the eight directions
    cx, cz = 5.5, 2.2
    n = 48
    for (r0, r1, m) in ((1.62, 1.78, 'stone_grey'), (2.02, 2.1, 'granite')):
        for k in range(n):
            a, b = math.tau * k / n, math.tau * (k + 1) / n
            T.poly([(cx + r * math.cos(t), y + 0.006, cz + r * math.sin(t)) for (r, t) in ((r0, a), (r1, a), (r1, b), (r0, b))], m, normal=(0, 1, 0))
    for k in range(8):
        a = math.tau * k / 8
        c, s, w = math.cos(a), math.sin(a), 0.05 if k % 2 else 0.1
        T.poly([(cx + c * 1.8 - s * w, y + 0.007, cz + s * 1.8 + c * w), (cx + c * 1.8 + s * w, y + 0.007, cz + s * 1.8 - c * w), (cx + c * 2.3, y + 0.007, cz + s * 2.3)], 'stone_grey', normal=(0, 1, 0))


# ================================================================== the hall
def hall(v):
    y, T = F0, v.trim
    v.slab(X0 - 0.1, ZB - 0.1, X1 + 0.1, ZF + 0.1, y, 0.24, FL, BOARD, edge='granite')
    v.slab(X0 - 0.2, ZF + 0.1, X1 + 0.2, PZ + 0.32, y, 0.16, 'flag_grey', 'stone_grey', edge='granite', lm_top=0.7)
    for (x0, z0, x1, z1) in ((X0 - 0.2, ZF + 0.1, X1 + 0.2, PZ + 0.28), (X0 - 0.2, ZB - 0.2, X1 + 0.2, ZF + 0.1)):
        T.box(x0 + 0.02, C - 0.1, z0, x1 - 0.02, y - 0.16, z1, 'stone_grey', skip='DU')
        v.col.box(x0 + 0.02, C - 0.1, z0, x1 - 0.02, y - 0.02, z1)
    T.box(X0 - 0.24, y - 0.2, ZB - 0.24, X1 + 0.24, y - 0.02, ZB, 'granite', skip='D')
    m = (X0 + X1) / 2
    for k in (1, 2):                                                         # steps to the court in front, and to the one at the side
        h, d = F0 - 0.15 * k, PZ + 0.32 + 0.34 * k
        T.box(m - 1.5, C - 0.05, PZ + 0.2, m + 1.5, h, d, 'granite', skip='DN')
        v.col.box(m - 1.5, C - 0.05, PZ + 0.2, m + 1.5, h, d)
        T.box(X1 + 0.1, C - 0.05, ZF + 0.12, X1 + 0.2 + 0.34 * k, h, PZ + 0.3, 'granite', skip='DW')
        v.col.box(X1 + 0.1, C - 0.05, ZF + 0.12, X1 + 0.2 + 0.34 * k, h, PZ + 0.3)
    cn.wall(v, X0, ZB, X1, ZB, y, C0, mats=(PL, PL), lm=(0.4, 1))
    cn.wall(v, X0, ZF, X1, ZF, y, C0, mats=(PL, PL), lm=(1, 0.6), openings=[
        leaves(-6.6, 3.0, 4), door(m - 1.02, '观星台的门', w=1.02, angle=3.05), door(m, '观星台的门', hinge='b', w=1.02, angle=3.05), leaves(-0.9, 3.1, 4)])
    cn.wall(v, X0, ZB, X0, ZF, y, C0, mats=(PL, PL), lm=(0.5, 1), openings=[win(-1.6, 2.8, 0.8, 2.35, 4)])
    cn.wall(v, X1, ZB, X1, ZF, y, C0, mats=(PL, PL), lm=(1, 0.5), openings=[win(-2.2, 3.2, 0.8, 2.35, 4)])
    top = y + 2.62
    cn.frame(v, X0, ZB, X1, ZB, y, C0, posts=(-3.8, -0.75), rails=[(top, X0, X1)])
    cn.frame(v, X0, ZF, X1, ZF, y, C0, posts=(m - 1.16, m + 1.16), rails=[(top, X0, X1)])
    cn.frame(v, X0, ZB, X0, ZF, y, C0, posts=(-1.75, 1.35), rails=[(y + 0.7, ZB, ZF), (top, ZB, ZF)])
    cn.frame(v, X1, ZB, X1, ZF, y, C0, posts=(-2.35, 1.15), rails=[(y + 0.7, ZB, ZF), (top, ZB, ZF)])
    for (p, q, o) in (((X0, ZB), (X1, ZB), -1), ((X0, ZB), (X0, ZF), -1), ((X1, ZB), (X1, ZF), 1)):
        cn.wainscot(v, *p, *q, y, y + 0.6, o)
    for x in (X0, X1):
        for z in (ZB, ZF):
            T.box(x - 0.16, y, z - 0.16, x + 0.16, C0 + 0.2, z + 0.16, WOOD)
    # a post under the corner of the dome room, beams
    cn.post(v, UX, UZ, y, C0 - 0.24, r=0.13)
    T.box(UX - 0.1, C0 - 0.24, ZB + 0.1, UX + 0.1, C0, ZF - 0.1, WOOD, skip='U')
    T.box(X0 + 0.1, C0 - 0.24, UZ - 0.09, X1 - 0.1, C0, UZ + 0.09, WOOD, skip='U', rot=True)
    for x in (-4.2, 0.65):
        T.box(x - 0.06, C0 - 0.14, -2.9 if x < UX else ZB + 0.1, x + 0.06, C0, UZ - 0.09, WOOD, skip='U')
    cn.stair(v, -3.87, -2.97, -1.6, -6.0, F0, F1, 20, sides='+')
    s = (F1 - F0) / 4.4                                                      # boarded up under its low end
    a, b = -1.85, -4.0
    T.poly([(a, y, -3.0), (b, y, -3.0), (b, y + (-1.6 - b) * s - 0.16, -3.0), (a, y + (-1.6 - a) * s - 0.16, -3.0)], BOARD, normal=(0, 0, 1))
    T.poly([(b, y, -3.87), (b, y, -3.0), (b, y + (-1.6 - b) * s - 0.16, -3.0), (b, y + (-1.6 - b) * s - 0.16, -3.87)], BOARD, normal=(-1, 0, 0))
    for k in range(4):
        x0, x1 = a - (a - b) * k / 4, a - (a - b) * (k + 1) / 4
        v.col.box(x1, y, -3.9, x0, y + (-1.6 - x0) * s - 0.2, -2.99, False)
    # porch
    for x in (X0 + 0.05, m - 1.6, m + 1.6, X1 - 0.05):
        cn.post(v, x, PZ, y, y + 2.7, r=0.11)
        cn.bracket(v, x, y + 2.7, PZ, [(0, 1)], k=0.6)
        T.box(x - 0.05, y + 2.5, ZF + 0.1, x + 0.05, y + 2.68, PZ, WOOD)
    v.beam((X0 - 0.3, y + 2.62, PZ), (X1 + 0.3, y + 2.62, PZ), 0.12, 0.2, WOOD)
    for (a, b) in ((X0 + 0.2, m - 1.75), (m - 1.45, m + 1.45), (m + 1.75, X1 - 0.2)):
        cn.bars(v, True, PZ, a, b, y + 2.26, y + 2.52, 'step', t=0.02, d=0.03)
        T.box(a, y + 2.24, PZ - 0.02, b, y + 2.265, PZ + 0.02, WOOD)
    # a skirt of tiles round the edge of the deck
    cn.Roof(v, X0 - 1.15, ZB - 1.15, X1 + 1.15, PZ + 1.3, F1 - 0.72, 0.5, run=1.0, lift=0.26, power=1.15, wall=0.95, seed=3)
    v.lod.box(X0, C, ZB, X1, F1, ZF, PL)


# ================================================================== the deck and the dome
def upper(v):
    y, T = F1, v.trim
    v.slab(X0 - 0.15, ZB - 0.15, X1 + 0.15, PZ + 0.3, y, 0.25, 'flag_grey', CEIL, edge=WOOD, holes=[HOLE], lm_top=0.8)
    hx0, hz0, hx1, hz1 = HOLE
    for (a, b, c, d) in ((X0 + 0.1, hz1, UX - 0.1, UZ - 0.1), (X0 + 0.1, ZB + 0.1, hx0, hz1), (hx1, ZB + 0.1, UX - 0.1, hz1)):
        v.finish(a, b, c, d, y + 0.01, FL)
    top = C1 + 0.12
    cn.wall(v, X0, ZB, UX, ZB, y, top, mats=(PL, PL), lm=(0.5, 1))
    cn.wall(v, X0, UZ, UX, UZ, y, top, mats=(PL, PL), lm=(1, 0.6), openings=[win(-6.6, 1.9, 0.75, 2.2, 3), win(-3.7, 1.9, 0.75, 2.2, 3)])
    cn.wall(v, X0, ZB, X0, UZ, y, top, mats=(PL, PL), lm=(0.5, 1), openings=[dict(at=-1.5, w=1.7, sill=0.45, head=2.15, kind='glass', panes=1, round=True, lat=None)])
    cn.wall(v, UX, ZB, UX, UZ, y, top, mats=(PL, PL), lm=(1, 0.6), openings=[door(-0.75, '露台门', hung=(1, -1), head=2.25), win(0.45, 0.9, 0.75, 2.2, 2)])
    cn.frame(v, X0, ZB, UX, ZB, y, top, posts=(X0, UX), rails=[(y + 2.36, X0, UX)])
    cn.frame(v, X0, UZ, UX, UZ, y, top, posts=(X0, -4.2, UX), rails=[(y + 0.66, X0, UX), (y + 2.36, X0, UX)])
    cn.frame(v, X0, ZB, X0, UZ, y, top, posts=(-1.7, 0.4), rails=[(y + 2.36, ZB, UZ)])
    cn.frame(v, UX, ZB, UX, UZ, y, top, posts=(-2.0,), rails=[(y + 2.42, ZB, UZ)])
    cn.wainscot(v, X0, UZ, UX, UZ, y, y + 0.6, 1)
    cn.railing(v, hx0 + 0.06, hz1 + 0.02, hx1, hz1 + 0.02, y)
    cn.railing(v, hx1 + 0.03, ZB + 0.13, hx1 + 0.03, hz1 + 0.02, y, ends=(False, False))
    # rail of the deck
    R = PZ + 0.2
    cn.railing(v, X0 - 0.05, R, X1 + 0.05, R, y, off=0.06)
    cn.railing(v, X0 - 0.05, UZ + 0.15, X0 - 0.05, R, y, ends=(True, False))
    cn.railing(v, X1 + 0.05, ZB - 0.05, X1 + 0.05, R, y, ends=(True, False), off=0.06)
    cn.railing(v, UX + 0.15, ZB - 0.05, X1 + 0.05, ZB - 0.05, y, ends=(True, False), off=-0.06)
    # eaves of the dome room on brackets
    for (x, z) in ((X0, ZB), (X0, UZ), (UX, ZB), (UX, UZ), ((X0 + UX) / 2, UZ), ((X0 + UX) / 2, ZB), (X0, (ZB + UZ) / 2), (UX, (ZB + UZ) / 2)):
        ways = [(math.copysign(1, x - DOME[0]), 0)] * (abs(x - DOME[0]) > 1) + [(0, math.copysign(1, z - DOME[1]))] * (abs(z - DOME[1]) > 1)
        cn.bracket(v, x, y + 2.42, z, ways, k=0.7)
    cn.beam_frame(v, X0, ZB, UX, UZ, y + 2.7, h=0.16, w=0.16, over=0.25)
    cn.Roof(v, X0 - 1.2, ZB - 1.2, UX + 1.2, UZ + 1.2, y + 2.62, 0.8, run=1.5, lift=0.42, power=1.3, wall=1.0, seed=5)
    v.lod.box(X0, F1, ZB, UX, top + 0.5, UZ, PL)


def dome(v):
    """Shell of green bronze sheets on a drum, open in a slit from low in the north to beyond the zenith; dark boards inside."""
    T, (cx, cz, R), n = v.trim, DOME, 40
    low, eave = C1, F1 + 2.62 + 0.8                                          # ceiling inside, top of the skirt outside
    base = eave + 0.34                                                       # where the half ball stands on its drum
    ring = [(math.cos(math.tau * k / n), math.sin(math.tau * k / n)) for k in range(n + 1)]
    q = (UX - X0) / 2 - 0.1

    def square(c, s, h):
        m = h / max(abs(c), abs(s))
        return cx + c * m, cz + s * m
    for (c0, s0), (c1, s1) in zip(ring, ring[1:]):
        mid = (c0 + c1, 0, s0 + s1)
        ins = (-mid[0], 0, -mid[2])
        # ceiling between the square walls and the round opening, the drum's inside, its outside, the sheet on the roof round it
        cc = [square(c0, s0, q), square(c1, s1, q)]
        pts = [(cx + c0 * R, low, cz + s0 * R), (cc[0][0], low, cc[0][1])]
        if abs(abs(c0) - abs(s0)) > 1e-6 and (abs(c0) > abs(s0)) != (abs(c1) > abs(s1)):
            pts.append((cx + math.copysign(q, c0), low, cz + math.copysign(q, s0)))
        T.poly(pts + [(cc[1][0], low, cc[1][1]), (cx + c1 * R, low, cz + s1 * R)], CEIL, normal=(0, -1, 0))
        T.poly([(cx + c0 * R, low, cz + s0 * R), (cx + c1 * R, low, cz + s1 * R), (cx + c1 * R, base, cz + s1 * R), (cx + c0 * R, base, cz + s0 * R)], BOARD, normal=ins)
        o = R + 0.14
        T.poly([(cx + c0 * o, eave - 0.25, cz + s0 * o), (cx + c1 * o, eave - 0.25, cz + s1 * o), (cx + c1 * o, base - 0.1, cz + s1 * o), (cx + c0 * o, base - 0.1, cz + s0 * o)], WOOD, normal=mid)
        for (ra, rb, ya, yb, m) in ((o + 0.05, o + 0.05, base - 0.1, base, 'bronze'), (o + 0.05, R - 0.02, base, base, 'bronze'), (o, o + 0.05, base - 0.1, base - 0.1, 'bronze')):
            T.poly([(cx + c0 * ra, ya, cz + s0 * ra), (cx + c1 * ra, ya, cz + s1 * ra), (cx + c1 * rb, yb, cz + s1 * rb), (cx + c0 * rb, yb, cz + s0 * rb)], m, normal=mid if ya != yb else (0, 1 if ya == base else -1, 0))
        a, b = square(c0, s0, q - 0.05), square(c1, s1, q - 0.05)
        pts = [(cx + c0 * o, eave + 0.02, cz + s0 * o), (a[0], eave - 0.06, a[1])]
        if (abs(c0) > abs(s0)) != (abs(c1) > abs(s1)) and abs(abs(c0) - abs(s0)) > 1e-6:
            pts.append((cx + math.copysign(q - 0.05, c0), eave - 0.06, cz + math.copysign(q - 0.05, s0)))
        T.poly(pts + [(b[0], eave - 0.06, b[1]), (cx + c1 * o, eave + 0.02, cz + s1 * o)], 'bronze', normal=(0, 1, 0))
    # the half ball: gores between meridians that run from the drum to the pole; those over the slit are left out
    half, back = 0.46, 0.32                                                  # half the slit's width; how far it runs past the zenith

    def P(a, e, r):
        return cx + r * math.cos(e) * math.cos(a), base + r * math.sin(e), cz + r * math.cos(e) * math.sin(a)
    m = 12
    for k in range(n):
        for j in range(m):
            a0, a1 = math.tau * k / n, math.tau * (k + 1) / n
            e0, e1 = math.pi / 2 * j / m, math.pi / 2 * (j + 1) / m
            for (r, mat, s) in ((R + 0.1, 'verdigris', 1), (R, 'night_boards', -1)):
                quad = [P(a0, e0, r), P(a1, e0, r), P(a1, e1, r), P(a0, e1, r)]
                for piece in cut(quad, cx, cz, half, back):
                    if len(piece) < 3:
                        continue
                    c = np_mid(piece)
                    T.poly(piece, mat, normal=(s * (c[0] - cx), s * (c[1] - base), s * (c[2] - cz)))
    # ribs over the joints of the sheets, and the frame of the slit
    for k in range(0, n, 2):
        a = math.tau * k / n
        path = [P(a, math.pi / 2 * j / 10 * 0.97, R + 0.115) for j in range(11)]
        for p, q_ in zip(path, path[1:]):
            if any(abs(w[0] - cx) < half + 0.05 and w[2] - cz > -back - 0.05 for w in (p, q_)):
                continue
            v.beam(p, q_, 0.035, 0.03, 'verdigris', caps=False)
    for s in (-1, 1):
        x = cx + s * half
        rr = math.sqrt((R + 0.1) ** 2 - half ** 2)
        arc = [(x, base + rr * math.sin(e), cz + rr * math.cos(e)) for e in (math.pi * 0.5 * (1 + back * 0.82) * j / 16 for j in range(17))]
        for p, q_ in zip(arc, arc[1:]):
            up = ((p[1] + q_[1]) / 2 - base, (p[2] + q_[2]) / 2 - cz)
            v.beam(p, q_, 0.07, 0.24, 'bronze', up=(0, *up), caps=False)
    y_end = base + math.sqrt((R + 0.1) ** 2 - back ** 2)
    v.beam((cx - half, y_end, cz - back), (cx + half, y_end, cz - back), 0.24, 0.1, 'bronze', caps=False)
    T.box(cx - half - 0.05, base - 0.02, cz + R - 0.08, cx + half + 0.05, base + 0.1, cz + R + 0.16, 'bronze')
    # the leaf of the slit, slid back to the far side of the dome
    for j in range(8):
        a, b = (math.pi / 2 + 0.36 + 0.95 * t / 8 for t in (j, j + 1))
        r = R + 0.2
        A, B = [(cx + s * (half + 0.05), base + r * math.sin(a), cz + r * math.cos(a)) for s in (-1, 1)], [(cx + s * (half + 0.05), base + r * math.sin(b), cz + r * math.cos(b)) for s in (-1, 1)]
        up = (0, math.sin(a + 0.06), math.cos(a + 0.06))
        T.poly([A[0], A[1], B[1], B[0]], 'verdigris', normal=up)
        for s in (0, 1):
            v.beam(A[s], B[s], 0.05, 0.09, 'bronze', up=up, caps=False)
    # a pointed finial, as on a temple of heaven
    prof = [(0.2, 0.0), (0.24, 0.06), (0.1, 0.14), (0.13, 0.24), (0.17, 0.36), (0.1, 0.5), (0.035, 0.6), (0.015, 0.85)]
    fz, fy = cz - 1.02, base + math.sqrt((R + 0.22) ** 2 - 1.02 ** 2) - 0.02
    for (r0, h0), (r1, h1) in zip(prof, prof[1:]):
        for k in range(12):
            a, b = math.tau * k / 12, math.tau * (k + 1) / 12
            T.poly([(cx + r0 * math.cos(a), fy + h0, fz + r0 * math.sin(a)), (cx + r0 * math.cos(b), fy + h0, fz + r0 * math.sin(b)), (cx + r1 * math.cos(b), fy + h1, fz + r1 * math.sin(b)), (cx + r1 * math.cos(a), fy + h1, fz + r1 * math.sin(a))], 'brass', normal=(math.cos((a + b) / 2), 0.1, math.sin((a + b) / 2)))
    # what stops the camera and the glider: rings of boxes
    for j in range(5):
        e = math.pi / 2 * j / 5
        h0, h1, r = base + R * math.sin(e), base + R * math.sin(math.pi / 2 * (j + 1) / 5), R * math.cos(e)
        s = r * 0.72
        for (a, b, c, d) in ((-r, -s, -s * 0.8, s), (s * 0.8, -s, r, s), (-s, -r, s, -s * 0.8)):
            v.col.box(cx + a, h0, cz + b, cx + c, h1, cz + d)
    for (a, b, c, d) in ((-q, -q, q, -R * 0.93), (-q, R * 0.93, q, q), (-q, -q, -R * 0.93, q), (R * 0.93, -q, q, q)):
        v.col.box(cx + a, low, cz + b, cx + c, eave, cz + d)
    for j in range(6):                                                       # far away: a plain cap
        for k in range(12):
            a0, a1, e0, e1 = math.tau * k / 12, math.tau * (k + 1) / 12, math.pi / 12 * j, math.pi / 12 * (j + 1)
            v.lod.poly([P(a0, e0, R + 0.1), P(a1, e0, R + 0.1), P(a1, e1, R + 0.1), P(a0, e1, R + 0.1)][:4 if j < 5 else 3], 'verdigris', normal=(math.cos((a0 + a1) / 2), 0.5, math.sin((a0 + a1) / 2)))


def np_mid(pts):
    return [sum(p[i] for p in pts) / len(pts) for i in range(3)]


def cut(poly, cx, cz, half, back):
    """The parts of a face that lie outside the slit |x - cx| < half, z - cz > -back."""
    def clip(pts, f):                                                        # keeps where f >= 0
        out = []
        for a, b in zip(pts, pts[1:] + pts[:1]):
            fa, fb = f(a), f(b)
            if fa >= 0:
                out.append(a)
            if (fa > 1e-9 and fb < -1e-9) or (fa < -1e-9 and fb > 1e-9):
                t = fa / (fa - fb)
                out.append(tuple(a[i] + (b[i] - a[i]) * t for i in range(3)))
        return out
    left = clip(poly, lambda p: cx - half - p[0])
    right = clip(poly, lambda p: p[0] - cx - half)
    mid = clip(clip(poly, lambda p: p[0] - cx + half), lambda p: cx + half - p[0])
    return [left, right, clip(mid, lambda p: cz - back - p[2]) if len(mid) > 2 else []]


# ================================================================== down to the trail
def steps_down(v):
    """From the gap in the rail straight down to the trail, towards +x."""
    T, x, y, (gz, w) = v.trim, EX1 + 0.3, C, GATE
    v.finish(EX1 - 0.02, gz - w, EX1 + 0.32, gz + w, y + 0.004, 'granite')
    x0, laid = x, cn.Turned(T)
    for k in range(STEPS):
        y -= RISE
        last = k == STEPS - 1
        d = 0.75 if last else RUN
        # each step is laid of two or three long stones, the joints never above each other
        T.box(x, y - 0.5, gz - w, x + d - 0.02, y - 0.03, gz + w, 'stone_grey', skip='DW')
        cuts = [(-0.35, 0.42), (0.12,), (-0.58, 0.2), (-0.17,), (-0.42, 0.6)][k % 5]
        for i, (a, b) in enumerate(zip((-w,) + cuts, cuts + (w,))):
            cn.hewn(laid, gz + a, y - RISE - 0.02, x, gz + b, y, x + d + (0 if last else 0.03), k * 3 + i)
        x += d
    run = (STEPS - 1) * RUN
    v.col.ramp(x0 - 0.05, gz - w - 0.3, x0 + run, gz + w + 0.3, C, y, 0)
    v.col.box(x0 + run, y - 0.6, gz - w - 0.3, x, y, gz + w + 0.3)
    pts = [(x0, C), (x0 + run, y), (x, y)]
    h = 0.42
    for s in (-1, 1):
        for (xa, ya), (xb, yb) in zip(pts, pts[1:]):
            z0, z1 = sorted((gz + s * w, gz + s * (w + 0.3)))
            for (z, m) in ((z0, -1), (z1, 1)):
                T.poly([(xa, ya - 2.4, z), (xb, yb - 2.4, z), (xb, yb + h, z), (xa, ya + h, z)], 'stone_grey', normal=(0, 0, m))
            cn.coping(laid, z0 - 0.03, z1 + 0.03, xa, ya + h, xb, yb + h, 0.09)
            n = max(1, round((xb - xa) / 0.7))
            for i in range(n):
                p, q = xa + (xb - xa) * i / n, xa + (xb - xa) * (i + 1) / n
                a, b = ya + (yb - ya) * i / n, ya + (yb - ya) * (i + 1) / n
                v.col.box(p, b - 2, z0, q, a + h + 0.07, z1)
        for (xx, yy) in ((EX1 + 0.15, C), (pts[-1][0] - 0.02, pts[-1][1])):
            z = gz + s * (w + 0.15)
            T.box(xx - 0.2, yy - 2.2, z - 0.2, xx + 0.2, yy + 0.95, z + 0.2, 'stone_grey')
            T.box(xx - 0.24, yy + 0.95, z - 0.24, xx + 0.24, yy + 1.05, z + 0.24, 'granite')
            v.col.box(xx - 0.2, yy - 2, z - 0.2, xx + 0.2, yy + 1.05, z + 0.2)
    v.lod.poly([(x0, C, gz - w), (x0, C, gz + w), (x, y, gz + w), (x, y, gz - w)], 'granite', normal=(0.4, 1, 0))
    v.col.extra['foot'] = [round(x, 3), round(y, 3), gz]
