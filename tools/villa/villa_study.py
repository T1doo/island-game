"""「听松书屋」 (id `study`): a study of two storeys on a terrace half way up the mountain, facing the sunset.

A flight of stone steps climbs from the summit trail to a round gate in a white garden wall. Behind it a paved court, a lotus
pond with a small open pavilion standing in it (a guqin waits there), a garden with water-worn rocks, and the hall: the writing
desk, a wall of books and a chess table below, above them a quiet room behind a round screen, a day bed with books and a balcony
to the west. Front (+z) west, towards the sea.
"""
import cnstyle as cn
from arch import Villa

C, F0, F1 = -0.45, 0.0, 3.4                    # court, hall, upper floor
C0, C1 = F0 + 3.15, F1 + 2.62
W, ZB, ZF = 4.8, -7.4, -1.2                     # middle of the hall's outside walls
UW, UF = 3.9, -2.6                              # the upper rooms are smaller
FRONT = -0.62                                   # edge of the upper floor
HOLE = (-0.2, -7.3, 3.0, -6.38)
EX0, EX1, EZ0, EZ1 = -6.2, 11.4, -9.3, 8.2      # the terrace
WALL_Z, GATE = 8.05, (0.0, C + 1.0, 1.3)        # garden wall; the gate's middle and radius
POND = (4.6, 1.1, 10.6, 7.3)
PAV = (8.6, 5.0, 1.3)                           # the pavilion in it: middle and half its width
STEPS, RISE, RUN, LAND = 34, 5.42 / 34, 0.388, 1.3
PROBE_BOUNDS = (-6.4, -0.7, -9.4, 11.6, 6.6, 8.6)
SHADES = ('glow', 'glow_red')
WOOD, BOARD, PL, CEIL, FL = cn.WOOD, cn.BOARD, 'limewash', 'larch_board', 'plank_old'


def build():
    v = Villa('study')
    terrace(v)
    hall(v)
    upper(v)
    pavilion(v)
    stairs_down(v)
    import villa_study_rooms
    villa_study_rooms.furnish(v)
    v.col.extra['kit'] = 'mount_kit,study_kit'
    v.col.extra['indoor'] = [[-W, ZB, W, ZF, F0 - 0.3, F1 - 0.2], [-UW, ZB, UW, UF, F1 - 0.2, F1 + 3]]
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
    px0, pz0, px1, pz1 = POND
    v.slab(EX0, EZ0, EX1, EZ1, y, 0.16, 'flag_grey', 'stone_grey', edge='stone_grey', lm_top=0.8,
           holes=[(px0 - 0.3, pz0 - 0.3, px1 + 0.3, pz1 + 0.3), (-W - 0.75, ZB - 0.3, W + 0.75, 0.6)])
    v.pool(px0, pz0, px1, pz1, y + 0.02, depth=0.62, level=-0.17, steps='', coping='granite', tile='moss')
    v.col.pools[-1]['look'] = 'pond'
    # walls that hold the terrace up, with a rim of dressed stone
    for (x0, z0, x1, z1, low) in ((EX0, EZ1 - 0.02, EX1, EZ1 + 0.3, -3.4), (EX0 - 0.3, EZ0, EX0, EZ1 + 0.3, -3.0), (EX1, EZ0, EX1 + 0.3, EZ1 + 0.3, -3.2)):
        T.box(x0, low, z0, x1, y - 0.02, z1, 'stone_grey', skip='D')
        T.box(x0 - 0.03, y - 0.02, z0 - 0.03, x1 + 0.03, y + 0.05, z1 + 0.03, 'granite', skip='D')
        v.col.box(x0, low, z0, x1, y + 0.04, z1)
        v.lod.box(x0, low, z0, x1, y, z1, 'stone_grey')
    # the slope behind is held back by a wall of rough stone
    T.box(EX0 - 0.3, y - 0.3, EZ0 - 0.35, EX1 + 0.3, y + 3.0, EZ0, 'stone_grey', skip='D')
    T.box(EX0 - 0.36, y + 3.0, EZ0 - 0.41, EX1 + 0.36, y + 3.12, EZ0 + 0.06, 'granite', skip='D')
    v.col.box(EX0 - 0.3, y - 0.3, EZ0 - 0.35, EX1 + 0.3, y + 3.12, EZ0)
    v.lod.box(EX0 - 0.3, y - 0.3, EZ0 - 0.35, EX1 + 0.3, y + 3.1, EZ0, 'stone_grey')
    for x in (EX0 - 0.15, EX1 + 0.15):                                       # its ends step down towards the front
        for (a, b, h) in ((EZ0, EZ0 + 1.6, 2.2), (EZ0 + 1.6, EZ0 + 3.2, 1.3), (EZ0 + 3.2, EZ0 + 4.6, 0.6)):
            T.box(x - 0.15, y, a, x + 0.15, y + h, b, 'stone_grey', skip='D')
            T.box(x - 0.19, y + h, a, x + 0.19, y + h + 0.08, b + 0.04, 'granite', skip='D')
            v.col.box(x - 0.15, y, a, x + 0.15, y + h + 0.08, b)
    # white garden wall with its tiled coping and the round gate
    gx, gy, r = GATE
    top = y + 2.62
    cn.moon_wall(v, EX0 - 0.1, 3.9, WALL_Z, y, top, gx, gy, r)
    T.box(EX0 - 0.13, y, WALL_Z - 0.18, gx - r - 0.25, y + 0.3, WALL_Z + 0.18, 'stone_grey', skip='D')
    T.box(gx + r + 0.25, y, WALL_Z - 0.18, 3.93, y + 0.3, WALL_Z + 0.18, 'stone_grey', skip='D')
    cn.Roof(v, EX0 - 0.25, WALL_Z - 0.42, 4.05, WALL_Z + 0.42, top + 0.02, 0.26, lift=0, power=1.0, sides='NS', rafters=0, ridge_h=0.12, collide=False, seed=9)
    for x in (gx - 3.1, gx + 2.65):                                          # carved windows either side of the gate
        cn.wall_grille(v, x, y + 1.35, WALL_Z, 1.0, 0.8)
    # railings of the open side, and of the two ends in front of the hall
    for (x0, x1) in ((4.05, EX1),):
        cn.railing(v, x0, EZ1 + 0.13, x1 + 0.13, EZ1 + 0.13, y + 0.05, h=0.85, mat='granite', every=1.5, kind='step')
    cn.railing(v, EX1 + 0.13, -4.5, EX1 + 0.13, EZ1 + 0.13, y + 0.05, h=0.85, mat='granite', every=1.5, ends=(True, False))
    cn.railing(v, EX0 - 0.13, -4.5, EX0 - 0.13, WALL_Z - 0.2, y + 0.05, h=0.85, mat='granite', every=1.5)
    # bands of darker paving that lead from the gate to the hall
    for x in (-1.35, 1.25):
        v.finish(x, 1.75, x + 0.1, EZ1 - 0.45, y + 0.004, 'stone_grey')


# ================================================================== the hall
def hall(v):
    y, T = F0, v.trim
    v.slab(-W - 0.1, ZB - 0.1, W + 0.1, ZF + 0.1, y, 0.24, FL, BOARD, edge='granite')
    v.slab(-W - 0.7, ZF + 0.1, W + 0.7, 0.72, y, 0.16, 'flag_grey', 'stone_grey', edge='granite', lm_top=0.7)
    for (x0, z0, x1, z1) in ((-W - 0.7, ZF + 0.1, W + 0.7, 0.68), (-W - 0.2, ZB - 0.2, W + 0.2, ZF + 0.1)):       # plinth
        T.box(x0 + 0.02, C - 0.1, z0, x1 - 0.02, y - 0.16, z1, 'stone_grey', skip='DU')
        v.col.box(x0 + 0.02, C - 0.1, z0, x1 - 0.02, y - 0.02, z1)
    T.box(-W - 0.24, y - 0.2, ZB - 0.24, W + 0.24, y - 0.02, ZB, 'granite', skip='D')
    for k in (1, 2):                                                         # two steps up from the court
        h, d = F0 - 0.15 * k, 0.72 + 0.36 * k
        T.box(-1.7, C - 0.05, 0.6, 1.7, h, d, 'granite', skip='DN')
        v.col.box(-1.7, C - 0.05, 0.6, 1.7, h, d)
    cn.wall(v, -W, ZB, W, ZB, y, C0, mats=(PL, PL), lm=(0.5, 1), openings=[])
    cn.wall(v, -W, ZF, W, ZF, y, C0, mats=(PL, PL), lm=(1, 0.6), openings=[
        leaves(-4.5, 3.2, 4), door(-1.02, '书屋的门', w=1.02, angle=1.45), door(0.0, '书屋的门', hinge='b', w=1.02, angle=1.45), leaves(1.3, 3.2, 4)])
    cn.wall(v, -W, ZB, -W, ZF, y, C0, mats=(PL, PL), lm=(0.5, 1), openings=[win(-4.3, 2.4, 0.85, 2.35, 4)])
    cn.wall(v, W, ZB, W, ZF, y, C0, mats=(PL, PL), lm=(1, 0.5), openings=[win(-5.2, 3.2, 0.75, 2.35, 5)])
    top = y + 2.62
    cn.frame(v, -W, ZB, W, ZB, y, C0, posts=(-1.6, 1.6), rails=[(top, -W, W)])
    cn.frame(v, -W, ZF, W, ZF, y, C0, posts=(-1.16, 1.16), rails=[(top, -W, W)])
    cn.frame(v, -W, ZB, -W, ZF, y, C0, posts=(-4.45, -1.75), rails=[(y + 0.75, ZB, ZF), (top, ZB, ZF)])
    cn.frame(v, W, ZB, W, ZF, y, C0, posts=(-5.35, -1.85), rails=[(y + 0.65, ZB, ZF), (top, ZB, ZF)])
    for (p, q, o) in (((-W, ZB), (W, ZB), -1), ((-W, ZB), (-W, ZF), -1), ((W, ZB), (W, ZF), 1)):
        cn.wainscot(v, *p, *q, y, y + 0.58, o)
    for x in (-W, W):
        for z in (ZB, ZF):
            T.box(x - 0.16, y, z - 0.16, x + 0.16, C0 + 0.2, z + 0.16, WOOD)
    # posts and beams inside
    for x in (-0.72, 1.75):
        T.box(x - 0.09, C0 - 0.24, -6.36, x + 0.09, C0, ZF - 0.1, WOOD, skip='U')
        cn.post(v, x, -5.0, y, C0 - 0.24, r=0.12)
    for z in (-5.0, -3.0):
        T.box(-W + 0.1, C0 - 0.15, z - 0.06, W - 0.1, C0, z + 0.06, WOOD, skip='U', rot=True)
    cn.stair(v, -7.27, -6.4, 4.2, -0.2, F0, F1, 20, sides='+', low=1.0)
    s = (F1 - F0) / 4.4                                                      # a cupboard under its low end
    a, b = 3.95, 1.8
    T.poly([(a, y, -6.49), (b, y, -6.49), (b, y + (4.2 - b) * s - 0.16, -6.49), (a, y + (4.2 - a) * s - 0.16, -6.49)], BOARD, normal=(0, 0, 1))
    T.poly([(b, y, -7.28), (b, y, -6.49), (b, y + (4.2 - b) * s - 0.16, -6.49), (b, y + (4.2 - b) * s - 0.16, -7.28)], BOARD, normal=(-1, 0, 0))
    for k in range(4):
        x0, x1 = a - (a - b) * k / 4, a - (a - b) * (k + 1) / 4
        v.col.box(x1, y, -7.3, x0, y + (4.2 - x0) * s - 0.2, -6.48, False)
    # porch: round posts, brackets, beams and the lower roof
    PZ = 0.42
    for x in (-5.15, -1.75, 1.75, 5.15):
        cn.post(v, x, PZ, y, y + 2.38, r=0.11)
        cn.bracket(v, x, y + 2.38, PZ, [(0, 1)], k=0.6)
        T.box(x - 0.05, y + 2.18, ZF + 0.1, x + 0.05, y + 2.36, PZ, WOOD)
    v.beam((-5.5, y + 2.3, PZ), (5.5, y + 2.3, PZ), 0.12, 0.2, WOOD)
    for (a, b) in ((-5.0, -1.9), (-1.6, 1.6), (1.9, 5.0)):                   # hanging fretwork between the posts
        cn.bars(v, True, PZ, a, b, y + 1.95, y + 2.2, 'step', t=0.02, d=0.03)
        T.box(a, y + 1.93, PZ - 0.02, b, y + 1.955, PZ + 0.02, WOOD)
    cn.Roof(v, -W - 1.45, ZB - 1.5, W + 1.45, FRONT + 1.46, y + 2.72, 0.6, run=1.4, lift=0.32, power=1.2, wall=1.3, seed=3)
    v.lod.box(-W, C, ZB, W, F1, ZF, PL)


def upper(v):
    y, T = F1, v.trim
    v.slab(-W, ZB - 0.1, W, FRONT, y, 0.25, FL, CEIL, edge=WOOD, holes=[HOLE])
    v.finish(-W, UF + 0.1, W, FRONT, y + 0.008, 'deck')
    for s in (-1, 1):
        a, b = sorted((s * W, s * (UW + 0.1)))
        v.finish(a, ZB, b, UF + 0.1, y + 0.008, 'deck')
    top = y + 3.02
    cn.wall(v, -UW, ZB, UW, ZB, y, top, mats=(PL, PL), lm=(0.5, 1), openings=[win(0.5, 2.2, 1.2, 2.2, 3, 'ice')])
    cn.wall(v, -UW, UF, UW, UF, y, top, mats=(PL, PL), lm=(1, 0.6), openings=[leaves(-3.6, 2.6, 4, head=2.3), door(-0.5, '阳台门', hung=(1, 1), head=2.3), leaves(1.0, 2.6, 4, head=2.3)])
    cn.wall(v, -UW, ZB, -UW, UF, y, top, mats=(PL, PL), lm=(0.5, 1), openings=[dict(at=-5.6, w=1.8, sill=0.4, head=2.2, kind='glass', panes=1, round=True, lat=None)])
    cn.wall(v, UW, ZB, UW, UF, y, top, mats=(PL, PL), lm=(1, 0.5), openings=[win(-5.6, 2.4, 0.8, 2.15, 4)])
    cn.frame(v, -UW, ZB, UW, ZB, y, top, posts=(-UW, -1.2, UW), rails=[(y + 2.4, -UW, UW)])
    cn.frame(v, -UW, UF, UW, UF, y, top, posts=(-UW, -0.75, 0.75, UW), rails=[(y + 2.42, -UW, UW)])
    cn.frame(v, -UW, ZB, -UW, UF, y, top, posts=(-6.1, -3.4), rails=[(y + 2.4, ZB, UF)])
    cn.frame(v, UW, ZB, UW, UF, y, top, posts=(-5.75, -3.05), rails=[(y + 0.72, ZB, UF), (y + 2.35, ZB, UF)])
    cn.wainscot(v, UW, ZB, UW, UF, y, y + 0.66, 1)
    v.slab(-UW - 0.1, ZB - 0.1, UW + 0.1, UF + 0.1, C1 + 0.1, 0.1, CEIL, CEIL, edge=WOOD)
    for x in (-2.5, 0.0, 2.5):
        T.box(x - 0.07, C1 - 0.15, ZB + 0.1, x + 0.07, C1, UF - 0.1, WOOD, skip='U')
    cn.railing(v, HOLE[0] + 0.06, -6.36, 3.0, -6.36, y)
    cn.railing(v, 3.03, -7.28, 3.03, -6.36, y, ends=(False, False))
    cn.moon_screen(v, False, -1.2, ZB + 0.1, UF - 0.1, y, C1, -4.7, y + 0.96, 1.06)
    # gallery round it under the top roof
    E, S = W - 0.08, FRONT - 0.08
    cn.railing(v, -E, S, E, S, y, off=0.11)
    for s in (-1, 1):
        cn.railing(v, s * E, ZB + 0.05, s * E, S, y, ends=(True, False), off=s * 0.11)
        a, b = sorted((s * E, s * (UW + 0.14)))
        cn.railing(v, a, ZB + 0.05, b, ZB + 0.05, y, every=0.9, ends=(False, False))
    for (x, z) in ((-E, S), (-1.6, S), (1.6, S), (E, S), (-E, -2.75), (E, -2.75), (-E, -5.1), (E, -5.1), (-E, ZB + 0.05), (E, ZB + 0.05)):
        cn.post(v, x, z, y, y + 2.42, r=0.08, drum=False, solid=False)
        ways = ([(0, 1)] if z == S else []) + ([(1 if x > 0 else -1, 0)] if abs(x) > 3 else []) + ([(0, -1)] if z < -7 else [])
        cn.bracket(v, x, y + 2.42, z, ways, k=0.75)
    cn.beam_frame(v, -E, ZB + 0.05, E, S, y + 2.36, h=0.16, w=0.1, over=0.18)
    cn.beam_frame(v, -E, ZB + 0.05, E, S, y + 2.72, h=0.14, w=0.12, over=0.3)
    cn.Roof(v, -W - 1.25, ZB - 1.3, W + 1.25, FRONT + 1.25, y + 2.68, 3.0, gable=2.1, lift=0.55, power=1.42, wall=1.9, seed=5)
    v.lod.box(-UW, F1, ZB, UW, top, UF, PL)


# ================================================================== water and steps
def pavilion(v):
    """Open pavilion on stone feet in the pond, reached over a slab bridge."""
    T, (cx, cz, q) = v.trim, PAV
    y = C + 0.3
    v.slab(cx - q - 0.2, cz - q - 0.2, cx + q + 0.2, cz + q + 0.2, y, 0.14, 'plank_old', 'stone_grey', edge='granite', lm_top=0.7)
    for (x, z) in ((cx - q, cz - q), (cx + q, cz - q), (cx - q, cz + q), (cx + q, cz + q)):
        T.box(x - 0.17, C - 0.65, z - 0.17, x + 0.17, y - 0.14, z + 0.17, 'stone_grey')
        cn.post(v, x, z, y, y + 2.42, r=0.085)
        cn.bracket(v, x, y + 2.42, z, [(1 if x > cx else -1, 0), (0, 1 if z > cz else -1)], k=0.6)
    cn.beam_frame(v, cx - q, cz - q, cx + q, cz + q, y + 2.32, h=0.18, w=0.11, over=0.2)
    for z in (cz - q, cz + q):
        cn.bars(v, True, z, cx - q + 0.1, cx + q - 0.1, y + 1.98, y + 2.22, 'step', t=0.018, d=0.028)
        T.box(cx - q, y + 1.955, z - 0.02, cx + q, y + 1.98, z + 0.02, WOOD)
    for x in (cx - q, cx + q):
        cn.bars(v, False, x, cz - q + 0.1, cz + q - 0.1, y + 1.98, y + 2.22, 'step', t=0.018, d=0.028)
        T.box(x - 0.02, y + 1.955, cz - q, x + 0.02, y + 1.98, cz + q, WOOD)
    cn.Roof(v, cx - q - 0.85, cz - q - 0.85, cx + q + 0.85, cz + q + 0.85, y + 2.62, 1.5, lift=0.5, power=1.5, wall=2.0, row=0.19, seed=11)
    cn.railing(v, cx + q, cz - q + 0.1, cx + q, cz + q - 0.1, y, h=0.8, ends=(False, False), off=0.08)
    cn.railing(v, cx - q + 0.1, cz - q, cx + q - 0.1, cz - q, y, h=0.8, ends=(False, False), off=-0.08)
    cn.railing(v, cx - q + 0.1, cz + q, cx + q - 0.1, cz + q, y, h=0.8, ends=(False, False), off=0.08)
    # bridge: two slabs of granite on a pier, a step at each end
    bx0, bx1, by = POND[0] - 0.32, cx - q - 0.2, C + 0.15
    v.slab(bx0, cz - 0.6, bx1, cz + 0.6, by, 0.13, 'granite', 'stone_grey', edge='granite')
    T.box((bx0 + bx1) / 2 - 0.12, C - 0.65, cz - 0.5, (bx0 + bx1) / 2 + 0.12, by - 0.13, cz + 0.5, 'stone_grey')
    for s in (-1, 1):
        z = cz + s * 0.55
        T.box(bx0 + 0.35, by, z - 0.05, bx1 - 0.1, by + 0.07, z + 0.05, 'granite', skip='D')
        for x in (bx0 + 0.4, (bx0 + bx1) / 2, bx1 - 0.15):
            T.box(x - 0.06, by, z - 0.06, x + 0.06, by + 0.36, z + 0.06, 'granite', skip='D')
            T.box(x - 0.045, by + 0.36, z - 0.045, x + 0.045, by + 0.43, z + 0.045, 'granite', skip='D')
        T.box(bx0 + 0.4, by + 0.24, z - 0.03, bx1 - 0.15, by + 0.3, z + 0.03, 'granite')
        v.col.box(bx0 + 0.35, by - 0.1, z - 0.15 if s < 0 else z - 0.05, bx1, by + 0.45, z + 0.05 if s < 0 else z + 0.15, False)


def stairs_down(v):
    """From the gate straight down to the trail: two flights of stone steps with a landing, between low walls."""
    T, z, y, w = v.trim, EZ1 + 0.28, C, 1.2
    half = STEPS // 2
    v.finish(-w, EZ1 - 0.02, w, EZ1 + 0.3, y + 0.004, 'granite')
    pts = [(z, y)]
    for f in (0, 1):
        z0, y0 = z, y
        for k in range(half):
            y -= RISE
            last = k == half - 1
            d = LAND if last and f == 0 else 0.7 if last else RUN
            # each step is laid of two or three long stones, the joints never above each other
            T.box(-w, y - 0.5, z, w, y - 0.03, z + d - 0.02, 'stone_grey', skip='DN')
            cuts = [(-0.42, 0.5), (0.14,), (-0.7, 0.24), (-0.2,), (-0.5, 0.72)][(k + 2 * f) % 5]
            for i, (a, b) in enumerate(zip((-w,) + cuts, cuts + (w,))):
                cn.hewn(T, a, y - RISE - 0.02, z, b, y, z + d + (0 if last else 0.03), k * 3 + i)
            z += d
        run = (half - 1) * RUN
        # the ramp follows the noses of the steps
        v.col.ramp(-w - 0.3, z0 - 0.05, w + 0.3, z0 + run, y0, y, 1)
        d = LAND if f == 0 else 0.7
        v.col.box(-w - 0.3, y - 0.6, z0 + run, w + 0.3, y, z0 + run + d)
        pts += [(z0 + run, y), (z0 + run + d, y)]
    for s in (-1, 1):
        for (za, ya), (zb, yb) in zip(pts, pts[1:]):                         # low walls that follow the flights
            x0, x1 = sorted((s * w, s * (w + 0.3)))
            h = 0.42
            for (x, n) in ((x0, -1), (x1, 1)):
                T.poly([(x, ya - 2.2, za), (x, yb - 2.2, zb), (x, yb + h, zb), (x, ya + h, za)], 'stone_grey', normal=(n, 0, 0))
            T.poly([(x0, ya + h + 0.03, za), (x1, ya + h + 0.03, za), (x1, yb + h + 0.03, zb), (x0, yb + h + 0.03, zb)], 'stone_grey', normal=(0, 1, 0.3))
            cn.coping(T, x0 - 0.03, x1 + 0.03, za, ya + h, zb, yb + h, 0.09)
            n = max(1, round((zb - za) / 0.7))
            for i in range(n):
                p, q = za + (zb - za) * i / n, za + (zb - za) * (i + 1) / n
                a, b = ya + (yb - ya) * i / n, ya + (yb - ya) * (i + 1) / n
                v.col.box(x0, b - 2, p, x1, a + h + 0.07, q)
        for (zz, yy) in ((EZ1 + 0.45, C), (pts[2][0] + 0.0, pts[2][1]), (pts[-1][0] + 0.02, pts[-1][1])):
            x = s * (w + 0.15)
            T.box(x - 0.2, yy - 2.0, zz - 0.2, x + 0.2, yy + 0.62, zz + 0.2, 'stone_grey')
            T.box(x - 0.24, yy + 0.62, zz - 0.24, x + 0.24, yy + 0.72, zz + 0.24, 'granite')
            v.col.box(x - 0.2, yy - 2, zz - 0.2, x + 0.2, yy + 0.72, zz + 0.2)
        T.poly([(s * (w + 0.3) if s > 0 else s * w, pts[-1][1] - 2.2, pts[-1][0]), (s * w if s > 0 else s * (w + 0.3), pts[-1][1] - 2.2, pts[-1][0]), (s * w if s > 0 else s * (w + 0.3), pts[-1][1] + 0.4, pts[-1][0]), (s * (w + 0.3) if s > 0 else s * w, pts[-1][1] + 0.4, pts[-1][0])], 'stone_grey', normal=(0, 0, 1))
    v.lod.poly([(-w, C, EZ1 + 0.28), (w, C, EZ1 + 0.28), (w, y, z), (-w, y, z)], 'granite', normal=(0, 1, 0.4))
    v.col.extra['foot'] = [0, round(y, 3), round(z, 3)]
