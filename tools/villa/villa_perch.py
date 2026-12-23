"""「栖云小筑」 (id `perch`): a small house of three storeys hung on the south cliff beside the summit trail, in the manner of
the temples that hang on a rock face: beams let into the cliff, slender posts down to the ledges, curved roofs of grey tiles.

Ground floor: door from the trail, tea room, gallery on three sides. Above it a study with a round window and a gallery of its
own under the top roof. Below: bedroom with a wooden tub and a balcony. Front (+z) south, over the forest and the bay.
"""
import cnstyle as cn
from arch import Villa

FB, F0, F1 = -3.0, 0.0, 3.0
CB, C0, C1 = FB + 2.75, F0 + 2.75, F1 + 2.62
W, ZB, ZF = 3.8, -2.7, 2.7                  # middle of the outside walls
UW, UF = 2.85, 1.75                         # the study is smaller: its walls
HOLE = (-1.1, -2.6, 2.0, -1.62)
SHADES = ('glow', 'glow_red')
PROBE_BOUNDS = (-5.4, -3.4, -4.6, 5.4, 6.4, 4.5)
WOOD, BOARD, PL, CEIL, FL = cn.WOOD, cn.BOARD, 'limewash', 'larch_board', 'plank_old'
# how deep the rock lies under the feet of the posts (from the height map, measured from the ground floor)
FEET = {(-3.6, 2.6): -19.6, (-1.2, 2.6): -20.9, (1.2, 2.6): -20.3, (3.6, 2.6): -20.9, (-3.6, 0.0): -18.1, (-1.2, 0.0): -17.4, (1.2, 0.0): -16.2, (3.6, 0.0): -17.9}


def build():
    v = Villa('perch')
    lower(v)
    ground(v)
    upper(v)
    under(v)
    import villa_perch_rooms
    villa_perch_rooms.furnish(v)
    v.col.extra['kit'] = 'mount_kit'
    v.col.extra['indoor'] = [[-W, ZB, W, ZF, FB - 0.3, F1 - 0.2], [-UW, ZB, UW, UF, F1 - 0.2, F1 + 3]]
    return v


def leaves(at, w, n, lat='rows', head=2.3):
    return dict(at=at, w=w, sill=0.0, head=head, kind='glass', panes=n, lat=lat)


def door(at, label, hinge='a', swing=1, w=1.0, lat='rows', head=2.3, angle=1.5, hung=None):
    return dict(at=at, w=w, head=head, kind='door', hinge=hinge, swing=swing, label=label, lat=lat, angle=angle, hung=hung)


def win(at, w, sill, head, n, lat='step'):
    return dict(at=at, w=w, sill=sill, head=head, kind='glass', panes=n, lat=lat)


def storey(v, y, ceil):
    """Corner posts, wall plates and ceiling beams of one of the two lower storeys."""
    for x in (-W, W):
        for z in (ZB, ZF):
            v.trim.box(x - 0.15, y, z - 0.15, x + 0.15, ceil + 0.2, z + 0.15, WOOD)
    for x in (-1.27, 1.27):
        v.trim.box(x - 0.08, ceil - 0.17, HOLE[3] - 0.02, x + 0.08, ceil, ZF - 0.1, WOOD, skip='U')
    for z in (-0.35, 1.2):
        v.trim.box(-W + 0.1, ceil - 0.11, z - 0.05, W - 0.1, ceil, z + 0.05, WOOD, skip='U', rot=True)


def lower(v):
    y = FB
    v.slab(-W - 0.1, ZB - 0.1, W + 0.1, ZF + 0.1, y, 0.24, FL, BOARD, edge=WOOD)
    v.slab(-W - 0.1, ZF + 0.1, W + 0.1, 4.05, y, 0.2, 'deck', BOARD, edge=WOOD, lm_top=0.7)
    cn.wall(v, -W, ZB, W, ZB, y, CB, mats=(PL, PL), lm=(0.4, 1), openings=[win(-3.3, 1.5, 1.0, 2.1, 2, 'ice')])
    cn.wall(v, -W, ZF, W, ZF, y, CB, mats=(PL, PL), lm=(1, 0.5), openings=[leaves(-3.5, 2.7, 4), door(-0.5, '阳台门', hung=(1, 1)), leaves(0.8, 2.7, 4)])
    cn.wall(v, -W, ZB, -W, ZF, y, CB, mats=(PL, PL), lm=(0.5, 1), openings=[win(0.95, 1.4, 0.85, 2.15, 2)])
    cn.wall(v, W, ZB, W, ZF, y, CB, mats=(PL, PL), lm=(1, 0.5), openings=[win(-1.45, 1.5, 0.85, 2.15, 3), dict(at=0.72, w=1.6, sill=0.6, head=2.2, kind='glass', panes=1, round=True, lat=None)])
    cn.frame(v, -W, ZB, W, ZB, y, CB, posts=(-1.6, 0.6), rails=[(y + 0.9, -W, -1.6), (y + 2.4, -W, W)])
    cn.frame(v, -W, ZF, W, ZF, y, CB, posts=(-0.57, 0.57), rails=[(y + 2.4, -W, W)])
    cn.frame(v, -W, ZB, -W, ZF, y, CB, posts=(-1.3, 0.8), rails=[(y + 0.75, ZB, ZF), (y + 2.4, ZB, ZF)])
    cn.frame(v, W, ZB, W, ZF, y, CB, posts=(-1.6, 0.4), rails=[(y + 0.75, ZB, 0.4), (y + 2.4, ZB, ZF)])
    cn.wainscot(v, -W, ZB, W, ZB, y, y + 0.84, -1)
    cn.wainscot(v, -W, ZB, -W, ZF, y, y + 0.69, -1)
    cn.wainscot(v, W, ZB, W, ZF, y, y + 0.5, 1)
    storey(v, y, CB)
    cn.stair(v, -2.58, -1.68, 2.8, -1.1, FB, F0, 16, sides='+')
    # the space under the low end of the stairs is boarded up
    s = (F0 - FB) / 3.9
    a, b = 2.55, 0.35
    v.trim.poly([(a, y, -1.71), (b, y, -1.71), (b, y + (2.8 - b) * s - 0.16, -1.71), (a, y + (2.8 - a) * s - 0.16, -1.71)], BOARD, normal=(0, 0, 1))
    v.trim.poly([(b, y, -2.58), (b, y, -1.71), (b, y + (2.8 - b) * s - 0.16, -1.71), (b, y + (2.8 - b) * s - 0.16, -2.58)], BOARD, normal=(-1, 0, 0))
    for k in range(4):
        x0, x1 = a - (a - b) * k / 4, a - (a - b) * (k + 1) / 4
        v.col.box(x1, y, -2.6, x0, y + (2.8 - x0) * s - 0.2, -1.7, False)
    # balcony
    cn.railing(v, -W - 0.02, 3.97, W + 0.02, 3.97, y, off=0.12)
    for x in (-W - 0.02, W + 0.02):
        cn.railing(v, x, ZF + 0.16, x, 3.97, y, ends=(True, False))


def ground(v):
    y = F0
    v.slab(-W - 0.1, ZB - 0.1, W + 0.1, ZF + 0.1, y, 0.25, FL, CEIL, edge=WOOD, holes=[HOLE])
    # gallery: porch at the trail, west side, front
    G = dict(lm_top=0.7, edge=WOOD)
    v.slab(-4.95, -4.32, -0.7, ZB - 0.1, y, 0.16, 'deck', BOARD, **G)
    v.slab(-4.95, ZB - 0.1, -W - 0.1, ZF + 0.1, y, 0.16, 'deck', BOARD, **G)
    v.slab(-4.95, ZF + 0.1, W + 0.1, 3.85, y, 0.16, 'deck', BOARD, **G)
    cn.wall(v, -W, ZB, W, ZB, y, C0, mats=(PL, PL), lm=(0.5, 1), openings=[door(-3.2, '大门', w=1.05, lat='step', hung=(-1, 1)), win(2.0, 1.4, 0.95, 2.15, 2, 'ice')])
    cn.wall(v, -W, ZF, W, ZF, y, C0, mats=(PL, PL), lm=(1, 0.5), openings=[leaves(-3.5, 2.7, 4), door(-0.5, '廊门', hung=(1, 1)), leaves(0.8, 2.7, 4)])
    cn.wall(v, -W, ZB, -W, ZF, y, C0, mats=(PL, PL), lm=(0.5, 1), openings=[win(-0.75, 2.7, 0.8, 2.2, 4)])
    cn.wall(v, W, ZB, W, ZF, y, C0, mats=(PL, PL), lm=(1, 0.5), openings=[win(-0.9, 2.8, 0.8, 2.2, 4)])
    cn.frame(v, -W, ZB, W, ZB, y, C0, posts=(-3.27, -2.08, 0.0, 1.88), rails=[(y + 2.42, -W, W)])
    cn.frame(v, -W, ZF, W, ZF, y, C0, posts=(-0.57, 0.57), rails=[(y + 2.42, -W, W)])
    cn.frame(v, -W, ZB, -W, ZF, y, C0, posts=(-0.9, 2.1), rails=[(y + 0.72, ZB, ZF), (y + 2.32, ZB, ZF)])
    cn.frame(v, W, ZB, W, ZF, y, C0, posts=(-1.05, 2.05), rails=[(y + 0.72, ZB, ZF), (y + 2.32, ZB, ZF)])
    cn.wainscot(v, -W, ZB, W, ZB, y, y + 0.66, -1, gaps=[(-3.25, -2.1)])
    cn.wainscot(v, -W, ZB, -W, ZF, y, y + 0.66, -1)
    cn.wainscot(v, W, ZB, W, ZF, y, y + 0.66, 1)
    storey(v, y, C0)
    cn.stair(v, -2.58, -1.68, 2.8, -1.1, F0, F1, 16, sides='+')
    cn.railing(v, HOLE[0] + 0.06, -1.6, 2.0, -1.6, y, ends=(True, True))
    # railings: open where the porch meets the trail
    N, GW, GS = -4.27, -4.9, 3.8
    cn.railing(v, GW, N, -4.05, N, y, every=0.9)
    cn.railing(v, -1.95, N, -0.75, N, y)
    cn.railing(v, -0.75, N, -0.75, ZB - 0.14, y, ends=(False, True))
    cn.railing(v, GW, N, GW, GS, y, ends=(False, False))
    cn.railing(v, GW, GS, W + 0.05, GS, y)
    cn.railing(v, W + 0.05, ZF + 0.16, W + 0.05, GS, y, ends=(True, False))
    # gallery posts carry the eaves
    for (x, z) in ((GW, GS), (GW, 0.0), (GW, N), (-1.27, GS), (1.27, GS), (W + 0.05, GS), (-0.75, N)):
        v.trim.box(x - 0.06, y, z - 0.06, x + 0.06, y + 2.42, z + 0.06, WOOD)
    for (p, q) in (((GW, GS), (W + 0.05, GS)), ((GW, N), (GW, GS)), ((GW, N), (-0.75, N))):
        v.beam((p[0], y + 2.33, p[1]), (q[0], y + 2.33, q[1]), 0.1, 0.16, WOOD)
    cn.Roof(v, -5.2, -4.1, 5.2, 4.1, y + 2.5, 0.5, run=1.4, lift=0.3, power=1.2, wall=1.3, seed=3, collide=True)
    v.lod.box(-W, FB, ZB, W, F1, ZF, PL)


def upper(v):
    y = F1
    v.slab(-W, ZB - 0.1, W, ZF, y, 0.25, FL, CEIL, edge=WOOD, holes=[HOLE])
    v.finish(-W, UF + 0.1, W, ZF, y + 0.008, 'deck')
    for s in (-1, 1):
        a, b = sorted((s * W, s * (UW + 0.1)))
        v.finish(a, ZB, b, UF + 0.1, y + 0.008, 'deck')
    top = y + 3.02
    cn.wall(v, -UW, ZB, UW, ZB, y, top, mats=(PL, PL), lm=(0.5, 1), openings=[win(-2.6, 1.2, 0.95, 2.05, 2, 'ice'), win(0.1, 1.6, 1.15, 2.15, 2, 'ice')])
    cn.wall(v, -UW, UF, UW, UF, y, top, mats=(PL, PL), lm=(1, 0.5), openings=[leaves(-2.6, 1.9, 3), door(-0.5, '廊门', hung=(1, 1)), leaves(0.7, 1.9, 3)])
    cn.wall(v, -UW, ZB, -UW, UF, y, top, mats=(PL, PL), lm=(0.5, 1), openings=[dict(at=-0.9, w=1.7, sill=0.42, head=2.12, kind='glass', panes=1, round=True, lat=None)])
    cn.wall(v, UW, ZB, UW, UF, y, top, mats=(PL, PL), lm=(1, 0.5), openings=[win(-1.1, 2.3, 0.8, 2.15, 3)])
    cn.frame(v, -UW, ZB, UW, ZB, y, top, posts=(-UW, -1.28, UW), rails=[(y + 2.35, -UW, UW)])
    cn.frame(v, -UW, UF, UW, UF, y, top, posts=(-UW, -0.57, 0.57, UW), rails=[(y + 2.42, -UW, UW)])
    cn.frame(v, -UW, ZB, -UW, UF, y, top, posts=(-1.35, 1.25), rails=[(y + 2.35, ZB, UF)])
    cn.frame(v, UW, ZB, UW, UF, y, top, posts=(-1.22,), rails=[(y + 0.72, ZB, UF), (y + 2.35, ZB, UF)])
    cn.wainscot(v, UW, ZB, UW, UF, y, y + 0.66, 1)
    v.slab(-UW - 0.1, ZB - 0.1, UW + 0.1, UF + 0.1, C1 + 0.1, 0.1, CEIL, CEIL, edge=WOOD)
    for x in (-0.95, 0.95):
        v.trim.box(x - 0.07, C1 - 0.15, ZB + 0.1, x + 0.07, C1, UF - 0.1, WOOD, skip='U')
    cn.railing(v, HOLE[0] + 0.06, -1.6, 2.0, -1.6, y)
    cn.railing(v, 2.03, -2.58, 2.03, -1.6, y, ends=(False, False))
    # gallery under the top roof
    E, S = W - 0.08, ZF - 0.08
    cn.railing(v, -E, S, E, S, y, off=0.11)
    for s in (-1, 1):
        cn.railing(v, s * E, ZB + 0.05, s * E, S, y, ends=(True, False), off=s * 0.11)
        a, b = sorted((s * E, s * (UW + 0.14)))
        cn.railing(v, a, ZB + 0.05, b, ZB + 0.05, y, every=0.9, ends=(False, False))
    P = [(-E, S), (-1.27, S), (1.27, S), (E, S), (-E, -1.3), (E, -1.3), (-E, 1.2), (E, 1.2), (-E, ZB + 0.05), (E, ZB + 0.05)]
    for (x, z) in P:
        cn.post(v, x, z, y, y + 2.42, r=0.075, drum=False, solid=False)
        ways = ([(0, 1)] if z == S else []) + ([(1 if x > 0 else -1, 0)] if abs(x) > 3 else []) + ([(0, -1)] if z < -2 else [])
        cn.bracket(v, x, y + 2.42, z, ways, k=0.75)
    cn.beam_frame(v, -E, ZB + 0.05, E, S, y + 2.36, h=0.16, w=0.1, over=0.18)
    cn.beam_frame(v, -E, ZB + 0.05, E, S, y + 2.72, h=0.14, w=0.12, over=0.3)
    cn.Roof(v, -5.0, -4.15, 5.0, 3.95, y + 2.68, 2.35, gable=1.7, lift=0.5, power=1.4, wall=2.1, seed=5)
    v.lod.box(-UW, F1, ZB, UW, top, UF, PL)


def under(v):
    """What carries it: beams let into the rock, posts down to the ledges, ties and struts."""
    T, y = v.trim, FB - 0.24
    X = (-3.6, -1.2, 1.2, 3.6)
    for x in X:
        # the last one would cross the steps of the trail at head height: it ends under the wall, on struts like the front
        back = -7.0 if x < 3 else ZB - 0.42
        v.beam((x, y - 0.17, back), (x, y - 0.17, 4.2), 0.24, 0.34, WOOD)
        T.box(x - 0.16, y - 0.4, 4.2, x + 0.16, y + 0.03, 4.24, 'black_metal')
        if x > 3:
            T.box(x - 0.16, y - 0.4, back - 0.04, x + 0.16, y + 0.03, back, 'black_metal')
    for z in (-2.6, 0.0, 2.6, 3.9):
        T.box(-W - 0.35, y - 0.17, z - 0.08, W + 0.35, y - 0.0, z + 0.08, WOOD, rot=True)
    lv = (-8.2, -13.2)                                                        # heights of the ties
    for (x, z), g in FEET.items():
        cn.post(v, x, z, g - 1.2, y - 0.34, r=0.13, drum=False, n=9)
        T.box(x - 0.36, g - 1.6, z - 0.36, x + 0.36, g + 0.32, z + 0.36, 'stone_grey')
        T.box(x - 0.27, g + 0.32, z - 0.27, x + 0.27, g + 0.5, z + 0.27, 'granite')
        for q in lv:                                                          # rings of iron where the ties meet
            T.box(x - 0.15, q - 0.05, z - 0.15, x + 0.15, q + 0.05, z + 0.15, 'black_metal')
        if z < 1:
            v.beam((x, y - 2.0, z - 0.05), (x, y - 0.36, ZB + 0.15), 0.1, 0.12, WOOD)
        if z > 2:
            v.beam((x, y - 1.7, z + 0.05), (x, y - 0.36, 3.9), 0.1, 0.12, WOOD)
            v.beam((x, y - 2.0, z - 0.05), (x, y - 0.36, 0.9), 0.1, 0.12, WOOD)
    for q in lv:
        for z in (0.0, 2.6):
            v.beam((-4.0, q, z), (4.0, q, z), 0.11, 0.17, WOOD)
        for x in X:
            v.beam((x, q + 0.17, -0.35), (x, q + 0.17, 2.95), 0.11, 0.17, WOOD)
    for (a, b) in ((X[0], X[1]), (X[2], X[3])):                               # crossed braces of thin iron
        for (p, q) in ((y - 0.4, lv[0]), (lv[0], lv[1])):
            v.beam((a, p, 2.6), (b, q, 2.6), 0.035, 0.035, 'black_metal')
            v.beam((b, p, 2.6), (a, q, 2.6), 0.035, 0.035, 'black_metal')
    # the galleries of the ground floor stand on struts from the storey below
    for z in (-2.6, 0.0, 2.6):
        v.beam((-W - 0.12, F0 - 1.25, z), (-4.85, F0 - 0.2, z), 0.1, 0.12, WOOD)
        T.box(-4.95, F0 - 0.32, z - 0.07, -W, F0 - 0.16, z + 0.07, WOOD, rot=True)
    for x in (-3.7, -2.3, -0.9):
        v.beam((x, F0 - 1.6, ZB - 0.12), (x, F0 - 0.2, -4.2), 0.1, 0.12, WOOD)
        T.box(x - 0.07, F0 - 0.32, -4.3, x + 0.07, F0 - 0.16, ZB, WOOD)
    for x in (-3.7, -1.27, 1.27, 3.7):
        v.beam((x, F0 - 1.1, ZF + 0.12), (x, F0 - 0.2, 3.75), 0.1, 0.12, WOOD)
        T.box(x - 0.07, F0 - 0.32, ZF, x + 0.07, F0 - 0.16, 3.85, WOOD)
    for x in X[::3]:
        v.lod.box(x - 0.13, -20, 2.5, x + 0.13, y, 2.7, WOOD)
