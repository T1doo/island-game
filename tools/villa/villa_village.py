"""「半山村」, the residents' village: eight cottages of two floors round a well and a big tree, on the slope between the café and
the river. One building of the toolkit (one light map, one probe grid), put together from eight small ones (cottage.py).

Village metres: x east, z south, y 0 the paving of the square = 11.7 m above the sea; the origin lies at (142, 118).
`HOUSES` has where each stands: x, z, height of its floor, quarter turns (0 its front looks south, 1 east, 2 north, 3 west).
The ground it stands on (terraces, lanes, walls of the terraces): src/world/village/ground.ts repeats these numbers.
Furniture: villa_village_rooms.py, things made for it: village_items.py.
"""
import math

import arch
import cnstyle
from arch import Villa
from cottage import C0, EXT, F1, H, INT, YARD, Cottage, door, port, way, win
from village_tools import place, swap

HOUSES = {                                          # who lives there
    'hai': (0.0, -15.0, 0.95, 0),                   # 海婶 and 豆豆
    'liu': (17.0, -11.6, 0.4, 0),                   # 大刘 and 小鱼儿
    'mi': (-15.6, -13.2, 1.55, 0),                  # 米朵, a studio
    'tang': (-19.6, 2.2, 1.35, 1),                  # 小棠
    'gui': (17.6, 3.0, -0.5, 3),                    # 阿贵, and 阿音 upstairs
    'peng': (-13.6, 17.6, -1.15, 2),                # 大鹏
    'shi': (1.0, 19.6, -0.95, 2),                   # 石头
    'zhong': (15.4, 19.0, -0.95, 2),                # 老钟
}
PROBE_BOUNDS = (-26.0, -1.6, -20.5, 24.0, 8.6, 25.5)
SHADES = ()


def build():
    v = Villa('village')
    import villa_village_rooms as rooms
    import village_items  # noqa: F401
    for name, (x, z, y, q) in HOUSES.items():
        h = globals()[name]()
        getattr(rooms, name)(h)
        swap([h.v.trim], 'walnut', h.frame)         # the skirting boards
        place(v, h.v, x, y, z, q)
    rooms.outdoors(v)
    inside = v.col.extra['indoor']
    for it in v.col.items:                          # what stands outside keeps its shadow in the sun and is drawn from further away
        x, y, z = it['p']
        if not any(r[0] < x < r[2] and r[1] < z < r[3] for r in inside):
            it['o'] = 1
    v.col.extra['kit'] = 'village_kit'
    return v


# ------------------------------------------------------------------------------------------------------------------- 海婶家
def hai():
    """The big one: white walls, sea-blue shutters, clay tiles; kitchen and living room below, two bedrooms and a bath above."""
    h = Cottage('hai', 9.8, 6.8, 'limewash', 'limewash', knee=2.5, inside=('plaster', 'plaster_warm'), floors=('floor_stone', 'wood_floor'), seed=3)
    v, X, Z, S = h.v, h.X, h.Z, 'paint_sea'
    h.steps(1.7, -2.2)
    h.ground({'S': [win(-3.2, 1.3, sh=S), door(-0.9, S, '海婶家的门'), win(1.35, 1.1, sh=S), win(3.55, 0.95, sh=S)],
              'N': [door(3.9, S, '后门', hinge='b', look='plank'), win(-3.6, 1.0, 1.0, 2.0)],
              'E': [win(0.6, 1.4, 1.02, 2.1, sh=S)], 'W': [win(1.0, 1.2, sh=S), ]}, quoins='stone')
    h.upper({'S': [win(-3.2, 1.2, 0.75, 2.0, sh=S), win(-1.2, 0.8, 0.95, 1.9), win(1.35, 1.1, 0.75, 2.0, sh=S), win(3.55, 0.95, 0.75, 2.0, sh=S)],
             'N': [win(-3.4, 0.9, 1.0, 1.9), win(3.4, 0.7, 1.25, 1.9)], 'E': [win(0.8, 1.0, 0.8, 2.0, sh=S)], 'W': [win(0.9, 1.1, 0.8, 2.0, sh=S)]}, band='travertine')
    # rooms upstairs: a landing along the stairs, two bedrooms in front, the bath at the back
    zc, xb, yt = -1.25, 2.0, h.eave
    d0 = len(v.doors)
    ops = [door(-3.0, 'white', '卧室门', w=0.9, head=2.1), door(0.75, 'white', '豆豆的房门', w=0.9, head=2.1)]
    v.wall(-X + H, zc, X - H, zc, F1, yt, INT, ('plaster_warm', 'plaster_warm'), openings=ops)
    for k, q in enumerate(ops):
        h.leaf(v.doors[d0 + k][0], True, zc, q, F1)
    v.wall(-0.6, zc + INT / 2, -0.6, Z - H, F1, yt, INT, ('plaster_warm', 'wash_sky'))
    d0, q = len(v.doors), door(-1.75, 'white', '浴室门', w=0.8, head=2.1, hinge='b')
    v.wall(xb, -Z + H, xb, zc - INT / 2, F1, yt, INT, ('plaster_warm', 'bath_tile'), openings=[q])
    h.leaf(v.doors[d0][0], False, xb, q, F1)
    swap([g for g, _ in v.doors[d0 - 2:]], 'bronze', 'black_metal')
    v.finish(xb + INT / 2, -Z + H, X - H, zc - INT / 2, F1 + 0.012, 'terrazzo')
    v.ceiling(-X + H, -Z + H, X - H, Z - H, yt + 0.0, 'larch_board')
    for x in (-3.6, -1.7, 0.6, 2.7, 4.3):
        v.trim.box(x - 0.05, yt - 0.14, zc + 0.08, x + 0.05, yt - 0.025, Z - H, 'larch', 'U')
    e = 0.62
    v.barrel_roof(-X - H - e, -Z - H - e, X + H + e, Z + H + e, yt - 0.06, pitch=0.46, seed=11, soffit='larch_board')
    h.porch('S', -4.2, 3.0, 2.2, at=-0.9, roof=None, mat='white')
    lean_tiles(h, -4.45, 3.25, 2.2)
    h.hood('N', -3.9, roof='slate_roof', mat='larch')
    h.chimney(X + H + 0.26, -1.3, 0.6, 0.9, top=0.1)
    h.box_of(3.55, 0.95, 0.75, F1)
    h.box_of(-3.2, 1.2, 0.75, F1)
    h.box_of(1.35, 1.1, 0.75, F1)
    h.box_of(0.6, 1.4, 1.02, 0.0, 'E')
    return h


def lean_tiles(h, x0, x1, deep):
    """Clay tiles over a porch: the lean-to of `Villa.barrel_roof`, with the wall of the house behind it."""
    z0 = h.Z + H
    y, pitch = 2.2, 0.3
    h.v.barrel_roof(x0, z0 - 0.02, x1, z0 + deep + 0.3, y, pitch=pitch, hips='S', seed=17)


# ------------------------------------------------------------------------------------------------------------- 大刘 and 小鱼儿
def liu():
    """Red boards over white walls, the gable to the lane, a lifeguard's look-out balcony upstairs."""
    h = Cottage('liu', 7.6, 6.6, 'limewash', 'board_red', knee=2.0, pitch=0.72, inside=('plaster', 'board_white'), seed=21)
    v, X, Z = h.v, h.X, h.Z
    h.steps(-2.3, 1.5)
    h.ground({'S': [win(-2.35, 1.2, sh='paint_red'), door(0.0, 'paint_red', '大刘家的门'), win(2.35, 1.2, sh='paint_red')],
              'E': [win(1.1, 1.3)], 'W': [win(0.9, 1.3), ], 'N': [win(2.7, 0.9, 1.05, 2.0)]})
    h.upper({'S': [win(-2.35, 1.1, 0.7, 1.75), dict(at=-0.95, w=1.9, head=1.92, kind='glass', panes=2, transoms=(1.0,)), win(2.35, 1.1, 0.7, 1.75)],
             'E': [win(0.0, 1.2, 0.8, 1.95)], 'W': [win(1.3, 1.1, 0.8, 1.95), port(-1.4, 0.95, 0.7)], 'N': [win(-2.8, 0.8, 0.9, 1.7)]})
    h.gables('board_red', 'board_white')
    h.roof('shingle', under='larch_board')
    h.partition(-1.1, [door(-0.15, 'white', '小鱼儿的房门', w=0.9, head=1.98)], ('board_white', 'plaster'), z0=-2.1)
    h.porch('S', -3.4, 3.4, 1.9, at=0.0, roof='shingle', rails=True)
    h.chimney(-X - H - 0.24, -1.2, 0.56, 0.7, mat='old_brick', top=0.6)
    h.box_of(-2.35, 1.1, 0.7, F1)
    h.box_of(2.35, 1.1, 0.7, F1)
    h.box_of(1.1, 1.3, 0.85, 0.0, 'E')
    return h


# --------------------------------------------------------------------------------------------------------------------- 米朵
def mi():
    """A painter's house: cream walls, slate, one great window over both floors, a loft over half of the room."""
    h = Cottage('mi', 7.4, 6.4, 'wash_cream', 'wash_cream', frame='paint_sea', knee=2.15, pitch=0.7, inside=('plaster', 'plaster'), seed=31)
    v, X, Z = h.v, h.X, h.Z
    h.steps(0.65, -2.7, wide=0.9)
    big = (0.55, 3.05)
    h.ground({'S': [win(-2.75, 1.0, sh='paint_sea'), door(-1.0, 'paint_mustard', '米朵画室的门'), dict(at=big[0], w=big[1] - big[0], sill=0.45, head=C0, kind='glass', panes=3, transoms=(1.1,))],
              'E': [win(0.9, 1.6, 0.85, 2.2, panes=3)], 'W': [win(0.9, 1.2, sh='paint_sea')], 'N': [win(2.5, 1.2, 1.0, 2.1)]}, to=0.3)
    # the loft: the floor above covers the west half only
    lx = 0.3
    h.hole = (*h.hole[:2], lx - 0.14, h.hole[3])
    v.slab(-X - H, -Z - H, lx, Z + H, F1, F1 - C0, 'wood_floor', 'ceiling', edge='wash_cream', holes=[h.hole], skip='D')
    for (a, c, b, d) in ((lx, -Z - H, X + H, -Z + H), (X - H, -Z + H, X + H, Z - H), (lx, Z - H, big[0], Z + H), (big[1], Z - H, X + H, Z + H)):
        v.block(a, C0, c, b, F1, d, 'plaster', skip='UD', lm=0.6, mats={'S' if d > 0 and c > 0 else 'N' if c < 0 and d < 0 else 'E': 'wash_cream', **({'E': 'wash_cream'} if b > X else {})})
    h.walls({'S': [win(-2.2, 1.2, 0.7, 1.9, sh='paint_sea'), dict(at=big[0], w=big[1] - big[0], sill=0.0, head=1.98, kind='glass', panes=3, transoms=(0.95,))],
             'E': [win(0.0, 1.4, 0.7, 2.0)], 'W': [win(0.6, 1.2, 0.8, 2.0, sh='paint_sea')], 'N': [win(1.9, 1.6, 0.5, 1.8, panes=3)]}, F1, h.eave + h.pitch * H, 'wash_cream', 'plaster')
    was = arch.FRAME
    for x in (big[0] - 0.05, big[1] + 0.05):                       # the great window is one: posts and a transom through both floors
        v.trim.box(x - 0.06, 0.4, Z + H - 0.02, x + 0.06, F1 + 2.02, Z + H + 0.05, 'paint_sea')
    for i in range(4):
        x = big[0] + (big[1] - big[0]) * i / 3
        v.trim.box(x - 0.045, C0 - 0.05, Z - 0.05, x + 0.045, F1 + 0.05, Z + H + 0.03, 'paint_sea')
    v.trim.box(big[0], C0 - 0.05, Z - 0.05, big[1], C0 + 0.01, Z + H + 0.02, 'paint_sea')
    v.trim.box(big[0], F1 - 0.01, Z - 0.05, big[1], F1 + 0.05, Z + H + 0.02, 'paint_sea')
    v.trim.box(big[0], C0 + 0.01, Z - 0.02, big[1], F1 - 0.01, Z + H, 'paint_sea')
    arch.FRAME = was
    xf, xh, z0, z1, tread, n = h.stairs
    v.stair(z0, z1, xf, xh, 0.0, F1, n, axis='x', tread=tread, open_sides=('+',), rail_h=0.92, timber='larch')
    hh = h.hole
    h.railing(hh[0], hh[3] + 0.03, min(hh[2], lx - 0.05), hh[3] + 0.03, F1, over=0.07)
    h.railing(lx - 0.05, hh[3] + 0.03, lx - 0.05, Z - H, F1, ends=(False, True))
    v.trim.box(lx - 0.12, C0 - 0.28, -Z + H, lx + 0.02, F1 - 0.02, Z - H, 'larch')
    h.gables('wash_cream', 'plaster')
    h.roof('slate_roof', under='larch_board', verges='paint_sea', ties=1)
    h.hood('S', -1.0, roof='slate_roof', mat='paint_sea')
    h.chimney(-X - H - 0.24, 0.0 - 1.2, 0.56, 0.7, mat='fieldstone', top=0.6)
    h.box_of(-2.2, 1.2, 0.7, F1)
    h.box_of(-2.75, 1.0, 0.85, 0.0)
    return h


# --------------------------------------------------------------------------------------------------------- 小棠
def tang():
    """Sage walls under thatch, a balcony over the porch to play music on."""
    h = Cottage('tang', 7.6, 6.2, 'wash_sage', 'wash_sage', knee=2.75, pitch=0.7, inside=('plaster', 'plaster_warm'), seed=41)
    v, X, Z = h.v, h.X, h.Z
    h.steps(2.2, -1.6)
    h.ground({'S': [win(-2.5, 1.3, sh='paint_mustard'), door(0.0, 'paint_mustard', '小棠家的门'), win(2.5, 1.3, sh='paint_mustard')],
              'E': [port(1.2, 1.2, 0.85)], 'W': [win(0.8, 1.3, sh='paint_mustard')], 'N': [win(-2.9, 0.9, 1.0, 2.0)]})
    h.upper({'S': [port(-2.5, 0.85, 0.8), dict(at=-0.9, w=1.8, head=2.02, kind='slider', panels=2, slide={0: 1}, label='阳台门', track='larch'), port(2.5, 0.85, 0.8)],
             'E': [win(0.6, 1.2, 0.8, 2.0)], 'W': [win(0.3, 1.2, 0.8, 2.0)], 'N': []}, band='larch')
    h.gables('wash_sage', 'plaster_warm')
    h.roof('thatch', under='larch_board', over=(0.5, 0.75))
    balcony(h, -2.1, 2.1, 1.9)
    h.box_of(-2.5, 1.3, 0.85, 0.0)
    h.box_of(2.5, 1.3, 0.85, 0.0)
    h.box_of(0.6, 1.2, 0.8, F1, 'E')
    h.chimney(X + H + 0.24, -1.6, 0.56, 0.7, mat='fieldstone', top=0.75)
    return h


def balcony(h, a, b, deep):
    """Porch whose roof is the balcony of the floor above."""
    v, z0 = h.v, h.Z + H
    h.porch('S', a, b, deep, at=0.0, roof=None, eave=2.52, mat='larch', rails=False)
    z1 = z0 + deep
    y = F1 - 0.03
    v.slab(a - 0.1, z0, b + 0.1, z1 + 0.12, y, 0.1, 'deck', 'larch', edge='larch', lm_top=0.8, skip='N')
    for i in range(6):
        x = a + 0.1 + (b - a - 0.2) * i / 5
        v.trim.box(x - 0.045, y - 0.24, z0, x + 0.045, y - 0.1, z1 + 0.02, 'larch')
    h.railing(a - 0.02, z1 + 0.02, b + 0.02, z1 + 0.02, y, 'larch', 0.98)
    for x in (a - 0.02, b + 0.02):
        h.railing(x, z0 + 0.06, x, z1 + 0.02, y, 'larch', 0.98, ends=(True, False))


# --------------------------------------------------------------------------------------------------------------------- 阿贵
def gui():
    """Brick below, ochre above, a great chimney: the house of somebody who cooks over fire."""
    h = Cottage('gui', 7.8, 6.4, 'old_brick', 'wash_ochre', knee=2.4, inside=('plaster', 'plaster'), floors=('checker', 'wood_floor'), seed=51)
    v, X, Z = h.v, h.X, h.Z
    h.steps(-2.4, 1.4)
    h.ground({'S': [win(-2.5, 1.2, sh='paint_sage'), door(-0.5, 'paint_sage', '阿贵家的门', look='plank'), win(2.0, 1.9, 0.95, 2.1, panes=3)],
              'E': [door(1.6, 'paint_sage', '院子的门', look='plank', hinge='b'), win(0.15, 0.9, 1.0, 2.05)], 'W': [win(0.9, 1.3, sh='paint_sage')], 'N': [win(2.6, 1.0, 1.0, 2.0)]}, plinth='stone_grey')
    h.upper({'S': [win(-2.5, 1.2, 0.8, 2.0, sh='paint_sage'), win(0.0, 1.0, 0.8, 2.0), win(2.5, 1.2, 0.8, 2.0, sh='paint_sage')], 'E': [win(0.9, 1.1, 0.8, 2.0, sh='paint_sage')], 'W': [win(0.9, 1.1, 0.8, 2.0, sh='paint_sage')],
             'N': [win(-2.6, 0.9, 1.0, 1.9)]}, band='larch')
    v.ceiling(-X + H, -Z + H, X - H, Z - H, h.eave, 'larch_board')
    for x in (-2.7, -0.9, 0.9, 2.7):
        v.trim.box(x - 0.06, h.eave - 0.16, -Z + H, x + 0.06, h.eave - 0.025, Z - H, 'larch', 'U')
    zc, xb, yt = -1.0, 0.75, h.eave                              # a passage along the stairs, 阿贵's room and the lodger's
    d0, ops = len(v.doors), [door(-0.6, 'white', '阿贵的房门', w=0.9, head=2.1), door(2.1, 'white', '阿音的房门', w=0.9, head=2.1)]
    v.wall(-X + H, zc, X - H, zc, F1, yt, INT, ('plaster', 'plaster'), openings=ops)
    for k, q in enumerate(ops):
        h.leaf(v.doors[d0 + k][0], True, zc, q, F1)
    swap([g for g, _ in v.doors[d0:]], 'bronze', 'black_metal')
    v.wall(xb, zc + INT / 2, xb, Z - H, F1, yt, INT, ('plaster', 'wash_cream'))
    timbers(h, 'larch')
    e = 0.6
    v.barrel_roof(-X - H - e, -Z - H - e, X + H + e, Z + H + e, h.eave - 0.06, pitch=0.5, seed=52, soffit='larch_board')
    h.hood('S', -0.5, roof='shingle', mat='larch')
    h.hood('E', -1.6, roof='shingle', mat='larch', w=1.4)
    h.chimney(X + H + 0.3, -1.1, 0.7, 1.1, mat='old_brick', top=0.5)
    h.box_of(2.0, 1.9, 0.95, 0.0)
    h.box_of(0.0, 1.0, 0.8, F1)
    return h


def timbers(h, mat):
    """Posts, rails and braces on the face of the upper floor."""
    v, X, Z = h.v, h.X + H, h.Z + H
    y0, y1, e = F1 + 0.04, h.eave - 0.08, 0.035
    for x in (-X, X):
        for z in (-Z, Z):
            v.trim.box(x - 0.09, y0, z - 0.09, x + 0.09, y1, z + 0.09, mat)
    for s in (-1, 1):
        v.trim.box(-X, y1 - 0.14, s * Z - e, X, y1, s * Z + e, mat)
        v.trim.box(s * X - e, y1 - 0.14, -Z, s * X + e, y1, Z, mat)
        for x in (-1.25, 1.25):
            v.trim.box(x - 0.07, y0, s * Z - e, x + 0.07, y1 - 0.14, s * Z + e, mat)


# --------------------------------------------------------------------------------------------------------------------- 大鹏
def peng():
    """Drift boards and blue trim, floats and nets on the wall, a lean-to for the tackle."""
    h = Cottage('peng', 7.4, 6.2, 'drift_board', 'board_blue', knee=2.05, pitch=0.6, inside=('drift_board', 'board_white'), seed=61)
    v, X, Z = h.v, h.X, h.Z
    h.steps(2.2, -1.6)
    h.ground({'S': [win(-2.4, 1.3), door(-0.4, 'paint_sea', '大鹏家的门', look='plank'), win(1.9, 1.7, panes=3)],
              'E': [win(1.0, 1.2)], 'W': [win(1.0, 1.2)], 'N': [door(-2.7, 'paint_sea', '后门', look='plank'), win(2.9, 0.8, 1.05, 2.0)]}, plinth='fieldstone')
    h.upper({'S': [win(-2.4, 1.2, 0.75, 1.85), port(0.0, 0.9, 0.85), win(2.4, 1.2, 0.75, 1.85)], 'E': [win(0.0, 1.3, 0.8, 2.0)], 'W': [win(0.6, 1.3, 0.8, 2.0)], 'N': [win(2.8, 0.8, 0.9, 1.75)]})
    h.gables('board_blue', 'board_white')
    h.roof('shingle', under='larch_board')
    h.porch('S', -3.5, 3.5, 2.1, at=-0.4, roof='shingle')
    h.hood('N', 2.7, roof='shingle')
    for x in (-X, X):
        for z in (-Z, Z):
            v.trim.box(x - 0.16 if x < 0 else x - 0.1, 0.0, z - 0.16 if z < 0 else z - 0.1, x + 0.1 if x < 0 else x + 0.16, h.eave - 0.05, z + 0.1 if z < 0 else z + 0.16, 'white')
    h.box_of(-2.4, 1.2, 0.75, F1)
    h.box_of(2.4, 1.2, 0.75, F1)
    h.chimney(-X - H - 0.24, -1.4, 0.56, 0.7, mat='fieldstone', top=0.7)
    return h


# --------------------------------------------------------------------------------------------------------------------- 石头
def shi():
    """Fieldstone from bottom to top, small deep windows, slate: a guide's hut grown into a house."""
    h = Cottage('shi', 7.6, 6.4, 'fieldstone', 'fieldstone', frame='larch', knee=2.05, pitch=0.75, inside=('plaster', 'larch_board'), floors=('floor_stone', 'wood_floor'), seed=71)
    v, X, Z = h.v, h.X, h.Z
    h.steps(-2.3, 1.5)
    h.ground({'S': [win(-2.2, 1.1, sh='paint_red'), door(0.05, 'paint_red', '石头家的门', look='plank'), win(2.25, 1.1, sh='paint_red')],
              'E': [win(1.2, 1.1)], 'W': [], 'N': [win(2.8, 0.8, 1.05, 1.95)]}, quoins='stone')
    h.upper({'S': [win(-2.2, 1.0, 0.75, 1.8, sh='paint_red'), win(0.05, 0.9, 0.75, 1.8), win(2.25, 1.0, 0.75, 1.8, sh='paint_red')], 'E': [win(0.0, 1.5, 0.75, 2.0, panes=3)], 'W': [win(1.8, 0.8, 0.9, 1.9)],
             'N': [win(-2.8, 0.7, 0.9, 1.7)]}, band=None)
    h.gables('fieldstone', 'larch_board')
    h.roof('slate_roof', under='larch_board', verges='larch')
    h.hood('S', 0.05, roof='slate_roof', mat='larch', w=1.7)
    h.chimney(-X - H - 0.3, 0.0, 0.75, 1.5, mat='fieldstone', top=0.75)
    h.box_of(0.05, 0.9, 0.75, F1)
    h.box_of(1.2, 1.1, 0.85, 0.0, 'E')
    return h


# --------------------------------------------------------------------------------------------------------------------- 老钟
def zhong():
    """Grey brick and white plaster under a curved roof of grey tiles, lattice windows, and a clock in the wall."""
    h = Cottage('zhong', 6.8, 6.0, 'limewash', 'limewash', frame='tea_timber', knee=2.35, inside=('plaster', 'plaster'), floors=('tea_brick', 'tea_floor'), seed=81)
    v, X, Z, W = h.v, h.X, h.Z, 'tea_timber'
    h.steps(-2.1, 1.6, tread='tea_board')
    lat = dict(sh=None, bar=0, panes=2)

    def walls(ops, y0, y1, mat, inside, lm=(0.55, 1.0), skirt=True):
        for along, c, a, b, mats, w, lod, side in ((True, Z, -X - H, X + H, (inside, mat), (1, 0.55), '+', 'S'), (True, -Z, -X - H, X + H, (mat, inside), (0.55, 1), '-', 'N'),
                                                   (False, X, -Z + H, Z - H, (inside, mat), (1, 0.55), '+', 'E'), (False, -X, -Z + H, Z - H, (mat, inside), (0.55, 1), '-', 'W')):
            o = [dict(q, **({'swing': -1 if lod == '+' else 1} if q.get('kind') == 'door' else {})) for q in ops.get(side, [])]
            cnstyle.wall(v, *((a, c, b, c) if along else (c, a, c, b)), y0, y1, openings=o, t=EXT, mats=mats, lm=w, lod=lod)
    h.walls = walls
    h.ground({'S': [win(-2.1, 1.3, 0.9, 2.1, **lat), dict(at=-0.55, w=1.1, head=2.16, kind='door', label='老钟家的门'), win(2.1, 1.3, 0.9, 2.1, **lat)],
              'E': [win(1.1, 1.2, 0.9, 2.1, **lat)], 'W': [win(1.1, 1.2, 0.9, 2.1, **lat)], 'N': [win(-2.6, 0.8, 1.1, 2.0, **lat)]}, plinth='bluestone', ceiling='tea_board', beams=W)
    for (a, c, b, d) in ((-X - H - 0.03, Z + H, X + H + 0.03, Z + H + 0.03), (-X - H - 0.03, -Z - H - 0.03, X + H + 0.03, -Z - H), (-X - H - 0.03, -Z - H, -X - H, Z + H), (X + H, -Z - H, X + H + 0.03, Z + H)):
        for (p, q) in ((0.0, 0.85),):                                          # a dado of grey brick, with the door left out
            if c > 0 and b > 0 and a < 0:
                for (a2, b2) in ((a, -0.62), (0.62, b)):
                    v.trim.box(a2, p, c, b2, q, d, 'tea_brick')
            else:
                v.trim.box(a, p, c, b, q, d, 'tea_brick')
    h.upper({'S': [win(-2.1, 1.3, 0.8, 2.0, **lat), win(2.1, 1.3, 0.8, 2.0, **lat)], 'E': [win(0.6, 1.3, 0.8, 2.0, **lat)], 'W': [win(0.6, 1.3, 0.8, 2.0, **lat)], 'N': [win(2.3, 0.9, 1.0, 1.9, **lat)]}, band=W, rail=W)
    v.ceiling(-X + H, -Z + H, X - H, Z - H, h.eave, 'tea_board')
    for x in (-2.4, -0.8, 0.8, 2.4):
        v.trim.box(x - 0.06, h.eave - 0.16, -Z + H, x + 0.06, h.eave - 0.025, Z - H, W, 'U')
    e = 0.85
    cnstyle.Roof(v, -X - H - e, -Z - H - e, X + H + e, Z + H + e, h.eave + 0.0, 2.0, gable=1.5, lift=0.3, wall=e, seed=82, row=0.26, lap=0.36, rafters=0.36)
    # a tiled skirt over the door on two posts
    p0, p1 = -1.5, 1.5
    z1 = Z + H + 1.35
    for x in (p0 + 0.1, p1 - 0.1):
        cnstyle.post(v, x, z1 - 0.15, -0.02, 2.36, 0.075, W)
    v.trim.box(p0 - 0.1, 2.26, z1 - 0.22, p1 + 0.1, 2.42, z1 - 0.08, W)
    v.block(p0 - 0.15, -2.6, Z + H, p1 + 0.15, -0.02, z1 + 0.05, 'stone_grey', skip='DN', lm=0.5)
    v.block(-0.85, -2.6, z1 + 0.05, 0.85, -0.19, z1 + 0.4, 'stone_grey', skip='DN', lm=0.5)
    v.slope((p0 - 0.35, 2.38, z1 + 0.25), (p1 + 0.35, 2.38, z1 + 0.25), (0, -1), 0.32, run=1.6, thick=0.1, mat='slate_roof', under='tea_board', timber=W, course=0.22, rafters=0.5, seed=83)
    v.fascia((p0 - 0.35, 2.38, z1 + 0.25), (p1 + 0.35, 2.38, z1 + 0.25), 0.14, 0.04, W)
    for x in (p0 - 0.35, p1 + 0.35):
        v.beam((x, 2.43, z1 + 0.25), (x, 2.43 + 0.32 * 1.6, z1 - 1.35), 0.04, 0.16, W)
    return h
