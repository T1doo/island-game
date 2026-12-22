"""「云汤山居」 (id `spring`): a hot-spring retreat on the shelf above the north cliff, facing the open sea.

From the summit trail one comes in through a gate in a bamboo fence. A timber house of two storeys with deep verandas lies on
the left: hall, changing room and tea lounge below, above them one large bedroom with a tub at the window and a balcony. To
the right the spring runs from the rock into an open pool between boulders; in front, a covered bath of larch stands on tall
posts over the slope. Front (+z) north, towards the sea; the trail passes behind it.
"""
import math

import cnstyle as cn
from arch import Villa

C, F0, F1 = -0.45, 0.0, 3.4                     # court, ground floor, upper floor
C0, C1 = F0 + 3.15, F1 + 2.62
X0, X1, ZB, ZF = -9.4, -1.4, -6.4, 1.6          # outside walls of the ground floor
U0, U1, UF = -8.6, -2.2, 0.0                    # the upper room is smaller
FRONT = 2.2                                     # edge of the upper floor: the balcony
HOLE = (-6.8, -6.3, -3.6, -5.38)
MID, SPLIT = -2.0, -5.3                         # partitions: hall behind, changing room and lounge in front
VZ, VX = 3.5, 0.05                              # edges of the veranda
EX0, EX1, EZ0, EZ1 = -10.7, 9.6, -8.6, 6.6      # the terrace
POOL = (2.4, -1.9, 8.2, 4.9)
GATE = 3.4                                      # middle of the gate in the fence
DECK, DZ0, DZ1, DY = (-9.0, -3.0), 3.62, 9.7, -0.12     # platform of the covered bath
BATH = (-7.55, 5.75, -4.45, 7.95)
RIM = DY + 0.5
PZ_LANTERN = (-0.22, 3.24)                      # lines of the veranda posts
PROBE_BOUNDS = (-10.8, -0.7, -8.0, 10.0, 6.8, 10.0)
SHADES = ('glow', 'glow_red')
WOOD, BOARD, PL, CEIL, FL = cn.WOOD, cn.BOARD, 'plaster_warm', 'larch_board', 'plank_old'


def build():
    v = Villa('spring')
    terrace(v)
    ground(v)
    upper(v)
    rock_pool(v)
    covered_bath(v)
    fence(v)
    import villa_spring_rooms
    villa_spring_rooms.furnish(v)
    v.col.extra['kit'] = 'mount_kit,spring_kit'
    v.col.extra['indoor'] = [[X0, ZB, X1, ZF, F0 - 0.3, F1 - 0.2], [U0, ZB, U1, UF, F1 - 0.2, F1 + 3]]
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
    px0, pz0, px1, pz1 = POOL
    v.slab(EX0, EZ0, EX1, EZ1, y, 0.16, 'flag_grey', 'stone_grey', edge='stone_grey', lm_top=0.8,
           holes=[(px0 - 0.3, pz0 - 0.3, px1 + 0.3, pz1 + 0.3), (X0 - 0.3, ZB - 0.3, VX - 0.1, VZ - 0.1)])
    # the shelf is walled up with field stone towards the sea and round the corner to the east
    for (x0, z0, x1, z1, low) in ((EX0, EZ1, EX1, EZ1 + 0.4, -8.5), (EX0 - 0.4, -4.0, EX0, EZ1 + 0.4, -7.0), (EX1, 1.0, EX1 + 0.4, EZ1 + 0.4, -6.0)):
        T.box(x0, low, z0, x1, y - 0.04, z1, 'fieldstone', skip='D')
        T.box(x0 - 0.04, y - 0.04, z0 - 0.04, x1 + 0.04, y + 0.05, z1 + 0.04, 'granite', skip='D')
        v.col.box(x0, low, z0, x1, y + 0.04, z1)
        v.lod.box(x0, low, z0, x1, y, z1, 'stone_grey')
    # the trail runs above the back corner: a low wall holds that bank
    for (a, b, h) in ((EX0 - 0.4, -6.2, 2.5), (-6.2, -2.4, 1.9), (-2.4, 1.6, 1.3)):
        T.box(a, y - 0.3, EZ0 - 0.4, b, y + h, EZ0, 'fieldstone', skip='D')
        T.box(a - 0.03, y + h, EZ0 - 0.44, b + 0.03, y + h + 0.1, EZ0 + 0.05, 'granite', skip='D')
        v.col.box(a, y - 0.3, EZ0 - 0.4, b, y + h + 0.1, EZ0)
        v.lod.box(a, y - 0.3, EZ0 - 0.4, b, y + h, EZ0, 'stone_grey')
    T.box(EX0 - 0.4, y - 0.3, EZ0 - 0.4, EX0, y + 1.6, -4.0, 'fieldstone', skip='D')
    T.box(EX0 - 0.44, y + 1.6, EZ0 - 0.4, EX0 + 0.04, y + 1.7, -3.96, 'granite', skip='D')
    v.col.box(EX0 - 0.4, y - 0.3, EZ0 - 0.4, EX0, y + 1.7, -4.0)
    # railings towards the drop, open where the covered bath joins
    R = dict(h=0.92, every=1.5, kind='step')
    cn.railing(v, EX0 + 0.05, EZ1 + 0.2, DECK[0] - 0.12, EZ1 + 0.2, y + 0.05, **R)
    cn.railing(v, DECK[1] + 0.12, EZ1 + 0.2, EX1 + 0.2, EZ1 + 0.2, y + 0.05, **R)
    cn.railing(v, EX0 - 0.2, -3.9, EX0 - 0.2, EZ1 + 0.2, y + 0.05, **R)
    cn.railing(v, EX1 + 0.2, 1.1, EX1 + 0.2, EZ1 + 0.2, y + 0.05, ends=(True, False), **R)
    # stepping slabs from the gate to the veranda and to the pool
    for (x, z, a, b) in ((GATE, -7.6, 0.62, 0.42), (GATE - 0.15, -6.7, 0.55, 0.36), (GATE - 0.6, -5.85, 0.6, 0.38), (GATE - 1.2, -5.0, 0.52, 0.36), (GATE - 1.85, -4.2, 0.55, 0.36),
                         (GATE - 1.0, -4.1, 0.24, 0.32), (GATE - 1.4, -3.3, 0.62, 0.38), (GATE - 1.95, -2.4, 0.55, 0.36), (GATE - 2.0, -1.5, 0.52, 0.38), (GATE - 2.0, -0.6, 0.55, 0.36)):
        T.box(x - a, y, z - b, x + a, y + 0.035, z + b, 'granite', skip='D')


# ================================================================== the house
def ground(v):
    y, T = F0, v.trim
    v.slab(X0 - 0.1, ZB - 0.1, X1 + 0.1, ZF + 0.1, y, 0.24, FL, BOARD, edge=WOOD)
    G = dict(lm_top=0.7, edge=WOOD)
    v.slab(X0 - 0.75, ZF + 0.1, VX, VZ, y, 0.16, 'deck', BOARD, **G)                     # verandas: front and right
    v.slab(X1 + 0.1, ZB - 0.1, VX, ZF + 0.1, y, 0.16, 'deck', BOARD, **G)
    for (x0, z0, x1, z1) in ((X0 - 0.2, ZB - 0.2, X1 + 0.2, ZF + 0.1), (X0 - 0.6, ZF + 0.1, VX - 0.12, VZ - 0.12), (X1 + 0.2, ZB - 0.02, VX - 0.12, ZF + 0.1)):
        T.box(x0, C - 0.1, z0, x1, y - 0.16, z1, 'fieldstone', skip='DU')
        v.col.box(x0, C - 0.1, z0, x1, y - 0.02, z1)
    for (z0, z1) in ((-5.0, -3.0), (-1.4, 0.8)):                                           # steps to the court
        for k in (1, 2):
            h, d = F0 - 0.15 * k, VX - 0.02 + 0.36 * k
            T.box(VX - 0.12, C - 0.05, z0, d, h, z1, 'granite', skip='DW')
            v.col.box(VX - 0.12, C - 0.05, z0, d, h, z1)
    S = dict(mats=(PL, PL))
    cn.wall(v, X0, ZB, X1, ZB, y, C0, lm=(0.4, 1), openings=[win(-9.0, 1.3, 1.1, 2.2, 2, 'ice')], **S)
    cn.wall(v, X0, ZF, X1, ZF, y, C0, lm=(1, 0.6), openings=[win(-9.0, 1.5, 1.45, 2.35, 2), door(-7.2, '更衣室的门', hung=(1, -1)), leaves(-5.0, 1.0, 1), door(-4.0, '廊门', hung=(1, 1)), leaves(-2.95, 1.3, 2)], **S)
    cn.wall(v, X0, ZB, X0, ZF, y, C0, lm=(0.4, 1), openings=[win(-4.6, 1.6, 0.9, 2.2, 2), win(-0.9, 1.4, 1.45, 2.35, 2)], **S)
    cn.wall(v, X1, ZB, X1, ZF, y, C0, lm=(1, 0.6), openings=[door(-4.5, '大门', w=1.05, lat='step', hung=(1, 1)), leaves(-1.65, 2.9, 4)], **S)
    # partitions
    cn.wall(v, X0 + 0.1, MID, SPLIT, MID, y, C0, lm=(1, 1), openings=[door(-6.9, '更衣室的门', w=0.95, head=2.2, lat='step', hung=(-1, -1))], **S)
    v.wall(SPLIT, MID - 0.1, SPLIT, ZF - 0.1, y, C0, t=0.16, mats=(PL, PL))
    cn.moon_screen(v, True, MID, SPLIT + 0.08, X1 - 0.1, y, C0, -3.35, y + 1.02, 1.12)
    top = y + 2.62
    cn.frame(v, X0, ZB, X1, ZB, y, C0, posts=(-6.9, -4.2), rails=[(top, X0, X1)])
    cn.frame(v, X0, ZF, X1, ZF, y, C0, posts=(-7.36, -6.05, -5.3, -2.98), rails=[(top, X0, X1)])
    cn.frame(v, X0, ZB, X0, ZF, y, C0, posts=(-4.75, -2.85, MID), rails=[(y + 0.8, ZB, MID), (top, ZB, ZF)])
    cn.frame(v, X1, ZB, X1, ZF, y, C0, posts=(-4.66, -3.3, MID), rails=[(top, ZB, ZF)])
    for (p, q, o, gaps) in (((X0, ZB), (X1, ZB), -1, ()), ((X0, ZB), (X0, ZF), -1, ()), ((X0, ZF), (-7.36, ZF), 1, ())):
        cn.wainscot(v, *p, *q, y, y + 0.72, o, gaps=gaps)
    for x in (X0, X1):
        for z in (ZB, ZF):
            T.box(x - 0.16, y, z - 0.16, x + 0.16, C0 + 0.2, z + 0.16, WOOD)
    # beams under the upper floor
    for z in (-4.2, 0.0):
        T.box(X0 + 0.1, C0 - 0.17, z - 0.07, X1 - 0.1, C0, z + 0.07, WOOD, skip='U', rot=True)
    for x in (-7.35, -3.35):
        T.box(x - 0.06, C0 - 0.12, -5.3, x + 0.06, C0, MID - 0.1, WOOD, skip='U')
        T.box(x - 0.06, C0 - 0.12, MID + 0.1, x + 0.06, C0, ZF - 0.1, WOOD, skip='U')
    cn.stair(v, -6.27, -5.4, -2.4, -6.8, F0, F1, 20, sides='+')
    s = (F1 - F0) / 4.4                                                      # a cupboard under its low end
    a, b = -2.65, -4.8
    T.poly([(a, y, -5.49), (b, y, -5.49), (b, y + (-2.4 - b) * s - 0.16, -5.49), (a, y + (-2.4 - a) * s - 0.16, -5.49)], BOARD, normal=(0, 0, 1))
    T.poly([(b, y, -6.28), (b, y, -5.49), (b, y + (-2.4 - b) * s - 0.16, -5.49), (b, y + (-2.4 - b) * s - 0.16, -6.28)], BOARD, normal=(-1, 0, 0))
    for k in range(4):
        p, q = a - (a - b) * k / 4, a - (a - b) * (k + 1) / 4
        v.col.box(q, y, -6.3, p, y + (-2.4 - p) * s - 0.2, -5.48, False)
    # veranda: posts, brackets, beams, the lower roof
    PZ, PX = 3.24, -0.22
    for (x, z) in ((X0 - 0.45, PZ), (-6.6, PZ), (-3.4, PZ), (PX, PZ), (PX, 0.98), (PX, -2.85), (PX, ZB + 0.1)):
        cn.post(v, x, z, y, y + 2.38, r=0.1)
        cn.bracket(v, x, y + 2.38, z, ([(0, 1)] if z == PZ else []) + ([(1, 0)] if x == PX else []), k=0.6)
    v.beam((X0 - 0.75, y + 2.3, PZ), (PX + 0.3, y + 2.3, PZ), 0.12, 0.2, WOOD)
    v.beam((PX, y + 2.3, ZB - 0.3), (PX, y + 2.3, PZ), 0.12, 0.2, WOOD)
    for (a, b) in ((X0 - 0.35, -6.7), (-6.5, -3.5), (-3.3, PX - 0.1)):       # hanging fretwork
        cn.bars(v, True, PZ, a, b, y + 1.98, y + 2.2, 'step', t=0.02, d=0.03)
        T.box(a, y + 1.96, PZ - 0.02, b, y + 1.985, PZ + 0.02, WOOD)
    for (a, b) in ((ZB + 0.2, -2.95), (-2.75, 0.88), (1.08, PZ - 0.1)):
        cn.bars(v, False, PX, a, b, y + 1.98, y + 2.2, 'step', t=0.02, d=0.03)
        T.box(PX - 0.02, y + 1.96, a, PX + 0.02, y + 1.985, b, WOOD)
    cn.railing(v, PX, 1.05, PX, PZ, y, every=1.1, ends=(False, False), off=0.08)
    cn.railing(v, X0 - 0.45, ZF + 0.2, X0 - 0.45, PZ, y, ends=(True, False), off=-0.1)
    cn.railing(v, X0 - 0.45, PZ, DECK[0] + 1.2, PZ, y, every=1.1, ends=(False, True), off=0.08)
    cn.railing(v, -4.2, PZ, PX, PZ, y, every=1.2, ends=(True, False), off=0.08)
    cn.railing(v, PX, ZB + 0.1, PX, -5.05, y, every=1.2, ends=(False, True), off=0.08)
    cn.railing(v, X1 + 0.12, ZB + 0.02, PX, ZB + 0.02, y, ends=(False, False), off=-0.1)
    cn.Roof(v, X0 - 1.45, ZB - 1.5, X1 + 1.75, FRONT + 1.6, y + 2.72, 0.62, run=1.55, lift=0.32, power=1.2, wall=1.3, seed=13)
    v.lod.box(X0, C, ZB, X1, F1, ZF, PL)


def upper(v):
    y, T = F1, v.trim
    W0, W1 = X0 - 0.16, X1 + 0.16                                             # the gallery stands out a little over the walls below
    v.slab(W0, ZB - 0.1, W1, FRONT, y, 0.25, FL, CEIL, edge=WOOD, holes=[HOLE])
    v.finish(W0, UF + 0.1, W1, FRONT, y + 0.008, 'deck')
    for (a, b) in ((W0, U0 - 0.1), (U1 + 0.1, W1)):
        v.finish(a, ZB, b, UF + 0.1, y + 0.008, 'deck')
    top = y + 3.02
    S = dict(mats=(PL, PL))
    cn.wall(v, U0, ZB, U1, ZB, y, top, lm=(0.5, 1), openings=[win(-6.2, 1.6, 1.25, 2.2, 2, 'ice')], **S)
    cn.wall(v, U0, UF, U1, UF, y, top, lm=(1, 0.6), openings=[leaves(-8.35, 2.6, 4, head=2.3), door(-5.4, '阳台门', hung=(1, 1), head=2.3), leaves(-4.15, 1.7, 3, head=2.3)], **S)
    cn.wall(v, U0, ZB, U0, UF, y, top, lm=(0.5, 1), openings=[win(-4.2, 2.2, 0.8, 2.15, 3)], **S)
    cn.wall(v, U1, ZB, U1, UF, y, top, lm=(1, 0.5), openings=[dict(at=-3.0, w=1.9, sill=0.42, head=2.32, kind='glass', panes=1, round=True, lat=None)], **S)
    cn.frame(v, U0, ZB, U1, ZB, y, top, posts=(U0, -6.4, -4.4, U1), rails=[(y + 2.4, U0, U1)])
    cn.frame(v, U0, UF, U1, UF, y, top, posts=(U0, -5.56, -4.28, U1), rails=[(y + 2.42, U0, U1)])
    cn.frame(v, U0, ZB, U0, UF, y, top, posts=(-4.35, -1.85), rails=[(y + 0.72, ZB, UF), (y + 2.35, ZB, UF)])
    cn.frame(v, U1, ZB, U1, UF, y, top, posts=(-3.4, -0.7), rails=[(y + 2.45, ZB, UF)])
    cn.wainscot(v, U0, ZB, U0, UF, y, y + 0.66, -1)
    v.slab(U0 - 0.1, ZB - 0.1, U1 + 0.1, UF + 0.1, C1 + 0.1, 0.1, CEIL, CEIL, edge=WOOD)
    for x in (-7.4, -5.4, -3.4):
        T.box(x - 0.07, C1 - 0.15, ZB + 0.1, x + 0.07, C1, UF - 0.1, WOOD, skip='U')
    cn.railing(v, HOLE[0] + 0.06, -5.36, HOLE[2], -5.36, y)
    cn.railing(v, HOLE[2] + 0.03, -6.28, HOLE[2] + 0.03, -5.36, y, ends=(False, False))
    # balcony and gallery under the top roof
    E0, E1, Q, N = W0 + 0.08, W1 - 0.08, FRONT - 0.08, ZB + 0.05
    cn.railing(v, E0, Q, E1, Q, y, off=0.11)
    for (e, u, s) in ((E0, U0 - 0.14, -1), (E1, U1 + 0.14, 1)):
        cn.railing(v, e, N, e, Q, y, ends=(True, False), off=s * 0.11)
        cn.railing(v, min(e, u), N, max(e, u), N, y, every=0.9, ends=(False, False))
    for (x, z) in ((E0, Q), (-6.7, Q), (-4.1, Q), (E1, Q), (E0, -0.4), (E1, -0.4), (E0, -3.4), (E1, -3.4), (E0, N), (E1, N)):
        cn.post(v, x, z, y, y + 2.42, r=0.08, drum=False, solid=False)
        ways = ([(0, 1)] if z == Q else []) + ([(1 if x == E1 else -1, 0)] if x in (E0, E1) else []) + ([(0, -1)] if z == N else [])
        cn.bracket(v, x, y + 2.42, z, ways, k=0.75)
    cn.beam_frame(v, E0, N, E1, Q, y + 2.36, h=0.16, w=0.1, over=0.18)
    cn.beam_frame(v, E0, N, E1, Q, y + 2.72, h=0.14, w=0.12, over=0.3)
    cn.Roof(v, X0 - 1.25, ZB - 1.3, X1 + 1.25, FRONT + 1.3, y + 2.68, 3.0, gable=2.1, lift=0.5, power=1.42, wall=1.9, seed=15)
    v.lod.box(U0, F1, ZB, U1, top, UF, PL)


# ================================================================== the two baths
def bench(v, x0, z0, x1, z1, floor, top, mat, spots, yaw):
    v.shell.box(x0, floor, z0, x1, top, z1, mat, 'D', lm=0.8)
    v.col.box(x0, floor, z0, x1, top, z1)
    for (x, z) in spots:
        v.seat('chair', x, top, z, yaw, '泡热水池')
        v.col.seats[-1]['f'] = round(floor, 3)


def rock_pool(v):
    """The spring itself: a basin of dark stone; the boulders round it come with the furniture."""
    px0, pz0, px1, pz1 = POOL
    v.pool(px0, pz0, px1, pz1, C + 0.02, depth=1.12, level=-0.1, steps='W', coping='stone_grey', tile='flag_grey')
    v.col.pools[-1]['look'] = 'spring'
    f, t = C + 0.02 - 1.12, C + 0.02 - 0.1 - 0.4
    bench(v, px0, 1.1, px0 + 0.45, pz1, f, t, 'granite', [(px0 + 0.47, 1.75), (px0 + 0.47, 2.75), (px0 + 0.47, 3.9)], 90)
    bench(v, px0 + 3.0, pz0, px1, pz0 + 0.45, f, t, 'granite', [(px0 + 3.7, pz0 + 0.47), (px0 + 4.8, pz0 + 0.47)], 0)


def covered_bath(v):
    """汤亭: a bath of larch under its own roof, on posts over the slope."""
    T, y = v.trim, DY
    (x0, x1), (bx0, bz0, bx1, bz1) = DECK, BATH
    w = 0.15
    v.slab(x0, DZ0, x1, DZ1, y, 0.14, 'larch_board', BOARD, edge=WOOD, lm_top=0.75, holes=[(bx0 - w, bz0 - w, bx1 + w, bz1 + w)])
    # what carries it: beams, posts down into the rock, struts
    for x in (x0 + 0.5, (x0 + x1) / 2, x1 - 0.5):
        T.box(x - 0.1, y - 0.42, EZ1 - 0.4, x + 0.1, y - 0.14, DZ1 - 0.05, WOOD, rot=True)
        cn.post(v, x, DZ1 - 0.6, -11.0, y - 0.42, r=0.14, drum=False)
        v.beam((x, y - 2.6, EZ1 + 0.36), (x, y - 0.42, DZ1 - 1.0), 0.13, 0.15, WOOD)
        v.lod.box(x - 0.13, -9, DZ1 - 0.73, x + 0.13, y - 0.2, DZ1 - 0.47, WOOD)
    for (q, z) in ((-3.2, DZ1 - 0.6), (y - 0.5, DZ1 - 0.6), (y - 0.5, EZ1 + 0.6)):
        v.beam((x0 + 0.1, q, z), (x1 - 0.1, q, z), 0.13, 0.17, WOOD)
    for (a, b) in ((x0 + 0.5, (x0 + x1) / 2), ((x0 + x1) / 2, x1 - 0.5)):
        v.beam((a, -3.1, DZ1 - 0.6), (b, y - 0.6, DZ1 - 0.6), 0.09, 0.11, WOOD)
        v.beam((b, -3.1, DZ1 - 0.6), (a, y - 0.6, DZ1 - 0.6), 0.09, 0.11, WOOD)
    # the bath
    v.pool(bx0, bz0, bx1, bz1, RIM, depth=0.95, level=-0.08, steps=None, wall=w, coping='larch', tile='larch_board')
    v.col.pools[-1]['look'] = 'spring'
    v.block(bx0 - w, y, bz0 - w, bx1 + w, RIM - 0.03, bz1 + w, 'larch_board', skip='UD', lm=0.7, collide=False)
    v.trim.box(bx0 - w, y - 0.65, bz0 - w, bx1 + w, y - 0.02, bz1 + w, WOOD, skip='U')
    for (a, b, h) in ((bz0 - w - 0.36, bz0 - w, 0.25),):                     # a step along its near side
        v.block(bx0 + 0.3, y, a, bx1 - 0.3, y + h, b, 'larch', skip='D', lm=0.7)
    f = RIM - 0.95
    mid = [bx0 + 0.6, (bx0 + bx1) / 2, bx1 - 0.6]
    bench(v, bx0, bz0, bx1, bz0 + 0.45, f, RIM - 0.08 - 0.42, 'larch_board', [(x, bz0 + 0.47) for x in mid], 0)
    # posts, fretwork, roof
    P0, P1, Z0, Z1 = x0 + 0.32, x1 - 0.32, 4.55, DZ1 - 0.3
    for x in (P0, P1):
        for z in (Z0, Z1):
            cn.post(v, x, z, y, y + 2.5, r=0.1)
            cn.bracket(v, x, y + 2.5, z, [(1 if x > -6 else -1, 0), (0, 1 if z > 6 else -1)], k=0.65)
    cn.beam_frame(v, P0, Z0, P1, Z1, y + 2.4, h=0.2, w=0.12, over=0.25)
    for z in (Z0, Z1):
        cn.bars(v, True, z, P0 + 0.12, P1 - 0.12, y + 2.02, y + 2.29, 'step', t=0.02, d=0.03)
        T.box(P0, y + 1.995, z - 0.022, P1, y + 2.02, z + 0.022, WOOD)
    for x in (P0, P1):
        cn.bars(v, False, x, Z0 + 0.12, Z1 - 0.12, y + 2.02, y + 2.29, 'step', t=0.02, d=0.03)
        T.box(x - 0.022, y + 1.995, Z0, x + 0.022, y + 2.02, Z1, WOOD)
    cn.Roof(v, P0 - 0.85, Z0 - 0.62, P1 + 0.85, Z1 + 0.95, y + 2.72, 1.3, gable=0.85, lift=0.45, power=1.35, wall=2.4, seed=17)
    cn.railing(v, P0, Z1, P1, Z1, y, h=0.85, every=1.35, ends=(False, False), off=0.1)
    for (x, o) in ((P0, -0.1), (P1, 0.1)):
        cn.railing(v, x, Z0, x, Z1, y, h=0.85, every=1.3, ends=(False, False), off=o)


# ================================================================== fence and gate
def bamboo_fence(v, along_x, c, a, b, y0, y1):
    """Upright canes behind three rails, tied; posts and a small capping."""
    T, n = v.trim, max(2, round((b - a) / 0.075))
    def bx(p, q, ya, yb, d0, d1, m):
        v._bx(T, along_x, p, q, ya, yb, c + d0, c + d1, m)
    for k in range(n):
        p = a + (b - a) * (k + 0.5) / n
        bx(p - 0.03, p + 0.03, y0 + 0.06, y1 - 0.05 - 0.03 * (k * 7 % 3), -0.03, 0.03, 'bamboo')
    for f in (0.12, 0.5, 0.88):
        h = y0 + (y1 - y0) * f
        for s in (-1, 1):
            bx(a, b, h - 0.028, h + 0.028, s * 0.03 - 0.024 + s * 0.02, s * 0.03 + 0.024 + s * 0.02, 'bamboo')
    m = max(1, round((b - a) / 1.7))
    for k in range(m + 1):
        p = a + (b - a) * k / m
        bx(p - 0.06, p + 0.06, y0 - 0.1, y1 + 0.02, -0.075, 0.075, WOOD)
    bx(a - 0.1, b + 0.1, y1 + 0.02, y1 + 0.06, -0.14, 0.14, BOARD)
    bx(a - 0.1, b + 0.1, y1 + 0.06, y1 + 0.1, -0.08, 0.08, WOOD)
    v._cbox(along_x, a - 0.05, b + 0.05, y0, y1 + 0.1, c - 0.12, c + 0.12)


def fence(v):
    T, y, z = v.trim, C, EZ0 + 0.1
    top = y + 1.95
    bamboo_fence(v, True, z, 1.7, GATE - 1.05, y, top)
    bamboo_fence(v, True, z, GATE + 1.05, EX1, y, top)
    bamboo_fence(v, False, EX1, z, 0.9, y, top)
    # gate: two pairs of posts, a tie beam, a little tiled roof
    for x in (GATE - 0.86, GATE + 0.86):
        for q in (-0.42, 0.42):
            cn.post(v, x, z + q, y, y + 2.36, r=0.085)
        T.box(x - 0.06, y + 1.9, z - 0.5, x + 0.06, y + 2.04, z + 0.5, WOOD)
        T.box(x - 0.05, y + 0.25, z - 0.4, x + 0.05, y + 1.9, z + 0.4, BOARD)
        v.col.box(x - 0.15, y, z - 0.45, x + 0.15, y + 2.0, z + 0.45)
    for q in (-0.42, 0.42):
        T.box(GATE - 1.2, y + 2.2, z + q - 0.06, GATE + 1.2, y + 2.38, z + q + 0.06, WOOD, rot=True)
        cn.bracket(v, GATE - 0.86, y + 2.36, z + q, [(-1, 0)], k=0.5)
        cn.bracket(v, GATE + 0.86, y + 2.36, z + q, [(1, 0)], k=0.5)
    cn.Roof(v, GATE - 1.65, z - 1.1, GATE + 1.65, z + 1.1, y + 2.5, 0.85, lift=0.22, power=1.2, sides='NS', wall=0.7, seed=19, collide=False)
    v.lod.box(GATE - 1.6, y + 2.4, z - 1.0, GATE + 1.6, y + 3.0, z + 1.0, 'clay_grey')
    v.col.extra['spouts'] = [[round(POOL[2] + 0.35 - 0.62, 3), round(C - 0.05 + 0.955, 3), 1.45, round(-math.pi / 2, 4), round(C + 0.02 - 0.1, 3)]]
    # landing in front of the gate, a step lower
    v.slab(GATE - 1.5, EZ0 - 1.9, GATE + 1.5, EZ0, y - 0.02, 0.3, 'flag_grey', 'stone_grey', edge='granite', lm_top=0.8)
    T.box(GATE - 1.5, y - 1.6, EZ0 - 1.9, GATE + 1.5, y - 0.3, EZ0, 'fieldstone', skip='DU')
    v.col.box(GATE - 1.5, y - 1.6, EZ0 - 1.9, GATE + 1.5, y - 0.02, EZ0)
    v.col.extra['gate'] = [GATE, C, round(EZ0 - 1.9, 3)]
