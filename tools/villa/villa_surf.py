"""「冲浪小屋」 on the surf beach, with 「浪花吧」 beside it (+z looks east over the breakers).

The house, 13 x 10 m, white boards under a steep thatched gable:
  ground floor  surf shop, the shaping room behind glass, stairs; a deck along the whole front
  first floor   surf club with a balcony, restroom
  loft          look-out under the ridge, open to a balcony in the gable
The bar is an open palapa of eight thatched planes round a square bamboo counter. Boardwalks lead from the end of the
trail to the bar's steps and on to the board rack at the water (src/game/surf).
"""
import math

from arch import Villa
from thatch import gable, palapa

F0, F1, F2 = 0.0, 3.4, 6.6                      # floor levels
C0, C1 = 3.1, 6.34                              # undersides of the slabs above
EXT, INT = 0.3, 0.16
XA, XB, ZB, ZF = -2.5, 10.5, -5.2, 4.8          # middle of the outside walls
CX, HALF = 4.0, 6.5
PITCH = 0.8
KNEE = 0.62                                     # height of the loft's side walls
RIDGE = F2 + KNEE + HALF * PITCH                # underside of the roof at the ridge
ZG = 3.0                                        # glass gable of the loft, set back behind its balcony
BX, BZ, BR = -9.6, 2.4, 5.9                     # the palapa: centre, distance to the middle of an eave
PROBE_BOUNDS = (-17.0, -0.8, -6.5, 12.0, 13.2, 12.5)
STEP = 0.165


def under(x):
    """Height of the roof's underside."""
    return RIDGE - PITCH * abs(x - CX)


def build():
    v = Villa('surf')
    decks(v)
    house(v)
    roof(v)
    palapa(v, BX, BZ, BR, 3.0, 0.72, seed=21)
    walks(v)
    import shore_items  # noqa: F401  (boards, bamboo counter, ... only the beach and the camp have)
    import villa_surf_rooms
    villa_surf_rooms.furnish(v)
    v.col.extra['indoor'] = [[XA, ZB, XB, ZF]]
    v.col.extra['kit'] = 'shore_kit'
    return v


def decks(v):
    L, S = 'larch', 'fieldstone'
    v.slab(XA - 0.15, ZB - 0.15, XB + 0.15, ZF + 0.15, F0, 0.3, 'wood_floor', 'concrete', edge=S, lm_bottom=0, skip='D')
    for (a, c, b, d) in ((XA - 0.15, ZB - 0.15, XB + 0.15, ZB + 0.15), (XA - 0.15, ZB + 0.15, XA + 0.15, ZF), (XB - 0.15, ZB + 0.15, XB + 0.15, ZF)):
        v.block(a, -2.4, c, b, F0 - 0.3, d, S, skip='UD', lm=0.35, lod=True)
    parts = ((XA - 0.15, ZF + 0.15, XB + 0.75, 10.4), (-15.9, -3.9, XA - 0.15, 8.7))
    for (a, c, b, d) in parts:
        v.slab(a, c, b, d, F0, 0.12, 'deck', L, edge=L, lm_top=0.75, lm_bottom=0, skip='D', lod='top')
        v.block(a + 0.12, -2.4, c + 0.12, b - 0.12, F0 - 0.12, d - 0.12, 'charred', skip='UD', lm=0.25)
        for x in (a + 0.02, b - 0.02):                                          # rim board and stub posts
            v.trim.box(x - 0.03, -0.34, c, x + 0.03, -0.1, d, L)
        for z in (c + 0.02, d - 0.02):
            v.trim.box(a, -0.34, z - 0.03, b, -0.1, z + 0.03, L)
        n = max(2, round((b - a) / 1.9))
        for i in range(n + 1):
            x = a + 0.12 + (b - a - 0.24) * i / n
            v.trim.box(x - 0.08, -1.6, d - 0.1, x + 0.08, -0.12, d + 0.04, L)
    for k in range(5):                                                          # to the sand in front of the shop and of the bar
        for (a, b, z) in ((0.6, 6.4, 10.4), (BX - 2.0, BX + 2.0, 8.7)):
            v.block(a, -2.4, z + k * 0.34, b, F0 - STEP * (k + 1), z + 0.34 + k * 0.34, L, skip='D', lm=0.5, mats={'U': 'deck'})
    for k in range(3):                                                          # bar, towards the trail
        v.block(-15.9 - (k + 1) * 0.36, -2.4, -1.6, -15.9 - k * 0.36, F0 - STEP * (k + 1), 2.6, L, skip='D', lm=0.5, mats={'U': 'deck'})
    for k in range(3):                                                          # back door
        v.block(-0.4, -2.4, ZB - 1.55 - k * 0.34, 1.8, F0 - STEP * (k + 1), ZB - 1.21 - k * 0.34, L, skip='D', lm=0.4, mats={'U': 'deck'})
    v.block(-0.4, -2.4, ZB - 1.21, 1.8, F0, ZB - 0.15, L, skip='D', lm=0.4, mats={'U': 'deck'})
    rail = lambda x0, z0, x1, z1: rope_rail(v, x0, z0, x1, z1, F0)              # noqa: E731
    rail(XA - 0.1, 10.32, 0.5, 10.32)
    rail(6.5, 10.32, XB + 0.68, 10.32)
    rail(XB + 0.68, ZF + 0.3, XB + 0.68, 10.32)
    rail(-15.82, -3.82, -3.0, -3.82)
    rail(-15.82, -3.82, -15.82, -1.7)
    rail(-15.82, 2.7, -15.82, 8.62)
    rail(-15.82, 8.62, BX - 2.1, 8.62)
    rail(BX + 2.1, 8.62, XA - 0.2, 8.62)
    rail(XA - 0.18, 8.7, XA - 0.18, 10.32)


def rope_rail(v, x0, z0, x1, z1, y, h=0.92):
    """Deck railing: round-headed posts, a handrail and two sagging ropes."""
    along_x = abs(z1 - z0) < 1e-6
    L = abs(x1 - x0) + abs(z1 - z0)
    n = max(1, round(L / 1.7))
    P = lambda t: (x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)                      # noqa: E731
    for i in range(n + 1):
        x, z = P(i / n)
        v.trim.box(x - 0.05, y, z - 0.05, x + 0.05, y + h - 0.03, z + 0.05, 'larch')
    w = 0.055
    v.trim.box(min(x0, x1) - (w if not along_x else 0.05), y + h - 0.04, min(z0, z1) - (w if along_x else 0.05),
               max(x0, x1) + (w if not along_x else 0.05), y + h, max(z0, z1) + (w if along_x else 0.05), 'larch', rot=along_x)
    for i in range(n):
        for q in (0.3, 0.6):
            pts = [(i + u / 5) / n for u in range(6)]
            for a, b in zip(pts, pts[1:]):
                sag = lambda t: 0.05 * 4 * (t * n - i) * (1 - (t * n - i))      # noqa: E731
                (xa, za), (xb, zb) = P(a), P(b)
                v.beam((xa, y + q - sag(a), za), (xb, y + q - sag(b), zb), 0.024, 0.024, 'rope', caps=False)
    t = 0.15
    v.col.box(min(x0, x1) - (0 if along_x else t), y, min(z0, z1) - (t if along_x else 0), max(x0, x1) + (0 if along_x else t), y + h, max(z0, z1) + (t if along_x else 0), False)


def house(v):
    B, P, K, L = 'board_white', 'plaster', 'larch_board', 'larch'
    G = lambda at, w, sill=0.45, head=2.6, panes=2, **kw: dict(at=at, w=w, sill=sill, head=head, kind='glass', panes=panes, **kw)      # noqa: E731
    port = lambda at, sill=1.45: dict(at=at, w=0.9, sill=sill, head=sill + 0.9, kind='glass', panes=1, round=True)                    # noqa: E731
    # ------------------------------------------------------------ ground floor
    v.wall(XA, ZF, XB, ZF, F0, C0, EXT, (P, B), lm=(1, 0.6), lod='+', openings=[
        G(-2.0, 2.7, 0.45, 2.7, 2), dict(at=1.2, w=4.4, head=2.75, kind='slider', panels=4, slide={1: -1, 2: 1}), G(6.2, 2.4, 0.45, 2.7, 2), port(9.25)])
    v.wall(XA, ZB, XB, ZB, F0, C0, EXT, (B, P), lm=(0.4, 1), lod='-', openings=[
        dict(at=0.2, w=1.05, head=2.35, kind='door', mat='paint_teal', hinge='a', swing=1, label='后门'), G(5.5, 2.4, 1.05, 2.4, 2)])
    v.wall(XA, ZB, XA, ZF, F0, C0, EXT, (B, P), lm=(0.5, 1), lod='-', openings=[G(1.0, 2.6, 0.95, 2.5, 2)])
    v.wall(XB, ZB, XB, ZF, F0, C0, EXT, (P, B), lm=(1, 0.5), lod='+', openings=[port(-4.4), port(2.9)])
    v.wall(4.6, ZB, 4.6, -0.2, F0, C0, INT, (P, 'plaster_warm'), openings=[dict(at=-1.45, w=1.0, head=2.35, kind='door', mat='larch', style='glass', hinge='b', swing=1, label='做板间门')])
    v.wall(4.6, -0.2, 8.9, -0.2, F0, C0, INT, ('plaster_warm', P), openings=[G(5.0, 3.5, 0.95, 2.5, 3)])
    v.wall(8.9, ZB, 8.9, -0.2, F0, C0, INT, ('plaster_warm', P))
    v.block(9.0, F0, ZB + 0.16, XB - 0.16, 2.02, -1.0, K, skip='DWNE', lm=0.5)              # store under the stairs
    v.finish(4.7, ZB + 0.16, 8.8, -0.3, F0 + 0.012, 'concrete')
    v.ceiling(XA + 0.16, ZB + 0.16, 4.5, ZF - 0.16, C0, K)
    v.stair(9.06, 10.3, 2.6, -2.2, F0, F1, 19, axis='z', tread=L, open_sides=('-',))

    # ------------------------------------------------------------ first floor and its balcony
    hole1, hole2 = (9.0, -2.24, XB - 0.15, 2.66), (4.36, ZB + 0.15, 9.04, -3.7)
    v.slab(XA, ZB, XB, ZF, F1, 0.3, 'wood_floor', 'ceiling', edge=B, holes=[hole1])
    v.slab(XA - 0.15, ZF + 0.15, XB + 0.15, 7.7, F1, 0.16, 'deck', L, edge=L, lm_top=0.7, lod='side')
    for x in (-2.35, 1.9, 6.1, 10.35):                                                      # beams under the balcony
        v.trim.box(x - 0.07, F1 - 0.38, ZF + 0.1, x + 0.07, F1 - 0.16, 7.72, L)
    v.trim.box(XA - 0.2, F1 - 0.38, 7.38, XB + 0.2, F1 - 0.16, 7.54, L)
    rope_rail(v, XA - 0.05, 7.6, XB + 0.05, 7.6, F1, 1.02)
    rope_rail(v, XA - 0.05, ZF + 0.3, XA - 0.05, 7.6, F1, 1.02)
    rope_rail(v, XB + 0.05, ZF + 0.3, XB + 0.05, 7.6, F1, 1.02)
    v.wall(XA, ZF, XB, ZF, F1, C1, EXT, (P, B), lm=(1, 0.6), lod='+', openings=[
        dict(at=-1.7, w=5.0, head=2.65, kind='slider', panels=4, slide={1: -1, 2: 1}), G(4.2, 4.2, 0.4, 2.65, 3), port(9.15)])
    v.wall(XA, ZB, XB, ZB, F1, C1, EXT, (B, P), lm=(0.4, 1), lod='-', openings=[port(-1.75, 1.6), G(1.0, 2.2, 1.15, 2.4, 2)])
    v.wall(XA, ZB, XA, ZF, F1, C1, EXT, (B, P), lm=(0.5, 1), lod='-', openings=[G(-0.9, 2.2, 0.6, 2.5, 2)])
    v.wall(XB, ZB, XB, ZF, F1, C1, EXT, (P, B), lm=(1, 0.5), lod='+', openings=[port(-4.0), G(-0.9, 2.2, 0.9, 2.5, 2), port(3.1)])
    v.wall(0.2, ZB, 0.2, -2.7, F1, C1, INT, ('bath_tile', P), openings=[dict(at=-3.85, w=0.9, head=2.2, kind='door', mat='paint_teal', hinge='a', swing=1, label='洗手间门')])
    v.wall(XA, -2.7, 0.2, -2.7, F1, C1, INT, ('bath_tile', K))
    v.finish(XA + 0.16, ZB + 0.16, 0.1, -2.8, F1 + 0.012, 'terrazzo')
    v.block(-1.0, F1 + 0.012, ZB + 0.15, 0.12, C1, ZB + 0.162, 'bath_tile', skip='DN', collide=False)      # tiles behind the shower
    v.balustrade(8.97, -2.2, 8.97, 2.66, F1)
    v.balustrade(8.97, 2.69, XB - 0.16, 2.69, F1)
    v.stair(ZB + 0.2, -3.74, 9.0, 4.4, F1, F2, 18, axis='x', tread=L, open_sides=('+',))
    for z in (-2.5, -0.3, 1.9, 4.1):                                                        # beams under the loft
        v.trim.box(XA + 0.15, C1 - 0.2, z - 0.07, XB - 0.15, C1, z + 0.07, L, skip='U')

    # ------------------------------------------------------------ loft
    v.slab(XA, ZB, XB, ZG + 0.15, F2, 0.26, 'wood_floor', K, edge=B, holes=[hole2])
    v.slab(XA, ZG + 0.15, XB, ZF + 0.15, F2, 0.26, 'deck', K, edge=B, lm_top=0.7, shade=True)
    v.slab(XA, ZF + 0.15, XB, 5.9, F2, 0.2, 'deck', L, edge=L, lm_top=0.7)
    v.balustrade(4.36, -3.67, 9.06, -3.67, F2)
    v.balustrade(9.07, ZB + 0.2, 9.07, -3.7, F2)
    rope_rail(v, XA + 0.2, 5.78, XB - 0.2, 5.78, F2, 1.02)
    for x, m, lm in ((XA, (B, K), (0.5, 1)), (XB, (K, B), (1, 0.5))):
        v.wall(x, ZB, x, 5.75, F2, F2 + KNEE + 0.1, EXT, m, lm=lm, skirt=False, lod='-' if x < 0 else '+')
    gable_end(v, ZB, (B, K), (0.5, 1), [dict(at=CX - 1.3, w=2.6, sill=0.9, head=2.5, kind='glass', panes=2)], -1)
    gable_end(v, ZG, (K, B), (1, 0.6), [dict(at=CX - 2.8, w=5.6, head=2.6, kind='slider', panels=4, slide={1: -1, 2: 1})], 1)

    # ------------------------------------------------------------ corner boards and floor bands
    for x, sx in ((XA, -1), (XB, 1)):
        for z, sz in ((ZB, -1), (ZF, 1)):
            top = under(x) - 0.05 if sz < 0 else F2 - 0.2
            v.trim.box(x + sx * 0.03 - 0.16, F0, z + sz * 0.03 - 0.16, x + sx * 0.03 + 0.16, top, z + sz * 0.03 + 0.16, L)
        v.band(x, ZB - 0.17, x, ZF + 0.17, C0 - 0.02, F1 + 0.05, sx, mat=L)
        v.band(x, ZB - 0.17, x, ZF + 0.17, C1 - 0.02, F2 + 0.05, sx, mat=L)
    for y0, y1 in ((C0 - 0.02, F1 + 0.05), (C1 - 0.02, F2 + 0.05)):
        v.band(XA - 0.17, ZB, XB + 0.17, ZB, y0, y1, -1, mat=L)
    v.lod.box(XA - 0.15, C0 - 0.1, ZB - 0.15, XB + 0.15, F1 + 0.1, ZF + 0.15, 'larch')
    v.lod.box(XA - 0.15, C1 - 0.1, ZB - 0.15, XB + 0.15, F2 + 0.1, ZF + 0.15, 'larch')
    v.lod.box(XA + 0.5, 0.4, ZF + 0.16, XB - 0.5, 2.7, ZF + 0.18, 'glass')
    v.lod.box(XA + 0.5, F1 + 0.3, ZF + 0.16, XB - 0.5, F1 + 2.6, ZF + 0.18, 'glass')


def gable_end(v, z, mats, lm, openings, face):
    """Wall under the roof slopes. `face` = -1 back (boards to the ridge) or 1 front (glass above the doors)."""
    q = 3.0
    yq = under(CX + q)
    v.wall(CX - q, z, CX + q, z, F2, yq, EXT, mats, lm=lm, openings=openings, skirt=False)
    for zz, n, m, w in ((z - 0.15, -1, mats[0], lm[0]), (z + 0.15, 1, mats[1], lm[1])):
        for s in (-1, 1):
            v.shell.poly([(CX + s * HALF, F2, zz), (CX + s * q, F2, zz), (CX + s * q, yq, zz), (CX + s * HALF, under(CX + HALF), zz)], m, lm=w, normal=(0, 0, n))
        if face < 0:
            v.shell.poly([(CX - q, yq, zz), (CX + q, yq, zz), (CX, RIDGE, zz)], m, lm=w, normal=(0, 0, n))
    for s in (-1, 1):
        a, b = CX + s * q, CX + s * HALF
        for k in range(4):                                                  # collision follows the slope
            xa, xb = a + (b - a) * k / 4, a + (b - a) * (k + 1) / 4
            v.col.box(min(xa, xb), F2, z - 0.15, max(xa, xb), under(xb) + 0.2, z + 0.15)
    v.col.box(CX - q, yq, z - 0.15, CX + q, yq + 1.0, z + 0.15)
    v.lod.poly([(CX - HALF, F2, z), (CX + HALF, F2, z), (CX + HALF, under(CX + HALF), z), (CX, RIDGE, z), (CX - HALF, under(CX - HALF), z)], mats[0] if face < 0 else 'glass', normal=(0, 0, face))
    if face > 0:
        v.glass.poly([(CX - q + 0.05, yq + 0.02, z), (CX + q - 0.05, yq + 0.02, z), (CX, RIDGE - 0.05, z)], 'glass')
        for x in (CX - 1.4, CX, CX + 1.4):
            v.trim.box(x - 0.05, yq, z - 0.06, x + 0.05, under(x) - 0.04, z + 0.06, 'larch')
        v.trim.box(CX - q, yq - 0.07, z - 0.17, CX + q, yq + 0.07, z + 0.17, 'larch')
    else:
        v._window_trim(True, z, CX - 1.3, CX + 1.3, F2 + 0.9, F2 + 2.5, 0.15, -1)


def roof(v):
    z0, z1 = -6.3, 6.9
    gable(v, CX, HALF + 1.0, z0, z1, RIDGE, PITCH, seed=5)
    v.beam((CX, RIDGE - 0.2, z0 + 0.2), (CX, RIDGE - 0.2, z1 - 0.1), 0.18, 0.28, 'larch')
    for z in (z0 + 0.25, -2.4, 0.4, z1 - 0.25):                              # trusses: collar beam, king post
        y = F2 + 3.3
        w = (RIDGE - y) / PITCH
        v.beam((CX - w, y, z), (CX + w, y, z), 0.13, 0.2, 'larch')
        v.beam((CX, y, z), (CX, RIDGE - 0.2, z), 0.13, 0.13, 'larch', up=(0, 0, 1))
        for s in (-1, 1):
            v.beam((CX, RIDGE - 0.14, z), (CX + s * (HALF + 0.9), under(CX + HALF + 0.9) - 0.14, z), 0.14, 0.2, 'larch')
    for s in (-1, 1):                                                        # carved boards crossing above the ridge
        for z in (z0 + 0.02, z1 - 0.02):
            v.beam((CX - s * 0.9, RIDGE - 0.72 + 0.3, z), (CX + s * 0.85, RIDGE + 1.15, z), 0.09, 0.2, 'larch', up=(0, 0, 1))


GROUND = ((0.0, 2.62), (4, 2.5), (8, 2.38), (12, 2.22), (16, 2.08), (20, 1.9), (24, 1.7), (28, 1.5))      # local z: height of the sand


def walks(v, top=3.05):
    """Boardwalk from the end of the trail to the water's edge, with a square before the bar's steps."""
    def sand(z):
        for (a, ya), (b, yb) in zip(GROUND, GROUND[1:]):
            if z <= b:
                return ya + (yb - ya) * (max(z, a) - a) / (b - a)
        return GROUND[-1][1]

    def walk(x0, z0, x1, z1, y):
        v.slab(x0, z0, x1, z1, y, 0.09, 'deck', 'larch', edge='larch', lm_top=0.35, lm_bottom=0, skip='D', rot=False)
        v.col.box(x0, y - 1.0, z0, x1, y - 0.09, z1, False)
        v.lod.box(x0, y - 0.1, z0, x1, y, z1, 'larch')
        for x in (x0 + 0.12, x1 - 0.12):
            v.trim.box(x - 0.05, y - 0.5, z0, x + 0.05, y - 0.09, z1, 'larch')
    walk(-21.6, -1.6, -17.0, 2.6, sand(0) + 0.13 - top)
    z, L = -1.0, 2.3
    while z < 26.0:
        e = min(z + L, 26.4)
        walk(-23.8, z, -21.6, e, sand((z + e) / 2) + 0.13 - top)
        z = e
    for z in (3.4, 8.0, 12.6, 17.2, 21.8, 26.3):                             # rope posts along one side
        y = sand(z) - top
        v.trim.box(-23.98, y - 0.6, z - 0.07, -23.84, y + 0.95, z + 0.07, 'larch')
        v.trim.box(-24.0, y + 0.72, z - 0.09, -23.82, y + 0.78, z + 0.09, 'rope')
        v.col.box(-24.05, y - 0.6, z - 0.12, -23.8, y + 0.95, z + 0.12, False)
    for a, b in zip((3.4, 8.0, 12.6, 17.2, 21.8), (8.0, 12.6, 17.2, 21.8, 26.3)):
        for i in range(6):
            t0, t1 = i / 6, (i + 1) / 6
            q = lambda t: (-23.91, sand(a + (b - a) * t) - top + 0.75 - 0.22 * 4 * t * (1 - t), a + (b - a) * t)      # noqa: E731
            v.beam(q(t0), q(t1), 0.03, 0.03, 'rope', caps=False)
