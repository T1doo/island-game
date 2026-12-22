"""Villa D, 「半山别墅」: a white Mediterranean house of four levels stepping down the slope above Crescent Bay, 24 x 16 m,
the front (+z) looks south to the sea.

Garden level (F-1): games lounge, gym, cinema, wine cellar and a small spa behind an arcade; pool garden in front.
Ground floor: entrance hall, great room (living + dining), kitchen, library, bar niche; a loggia of arches along the front.
First floor: two suites, family lounge, study; a wide roof terrace with a pergola.
Second floor: master suite below a hipped roof of clay tiles, with a balcony and a roof garden.
"""
import random

from arch import Villa

FB, F0, F1, F2, RF = -3.6, 0.0, 3.6, 7.2, 10.6     # floor levels, eaves of the main roof
CB, C0, C1, C2 = -0.3, 3.3, 6.9, 10.5              # ceilings
EXT, INT = 0.3, 0.16
ZB, ZM, ZF, ZL = -11.0, -3.0, 5.0, 8.6             # back wall, middle wall, front wall, front of the loggia
SX0, SX1 = -4.0, -1.0                              # the stair core
PROBE_BOUNDS = (-14.5, -4.5, -14.5, 14.5, 12.5, 20.5)
ARCH = dict(kind='open', soffit='limewash')
SHUT = 'paint_teal'                                 # louvred shutters beside the windows


def build():
    v = Villa('d')
    ground(v)
    garden_level(v)
    ground_floor(v)
    first_floor(v)
    second_floor(v)
    entrance(v)
    stairs(v)
    linings(v)
    import villa_d_rooms
    villa_d_rooms.furnish(v)
    v.col.extra['indoor'] = [[-12, ZB, 12, ZF, F0 - 0.5, F1 - 0.5], [-12, ZB, 12, 1, F1 - 0.5, F2 - 0.5], [-8, ZB, 8, -1, F2 - 0.5, 12],
                             [-10, -9, 10, ZF, FB - 0.5, F0 - 0.5]]
    return v


def arcade(v, y, ceiling, xs, z, wall_mat='limewash', rise=0.9, end=None):
    """Row of arches on round columns along x at depth z; `xs` are the column axes."""
    spring = ceiling - rise - 0.32
    pier = 0.34
    ops = [dict(at=a + pier / 2, w=b - a - pier, head=rise, arch=rise, surround=0.12, sides=False, **ARCH) for a, b in zip(xs, xs[1:])]
    v.wall(xs[0] - 0.25, z, xs[-1] + 0.25, z, spring, ceiling, 0.34, (wall_mat, wall_mat), lm=(0.6, 0.6), openings=ops, skirt=False)
    return spring


def ground(v):
    """Everything around the house: forecourt, planted strips, retaining walls, garden with the pool."""
    S, L, T = 'fieldstone', 'limewash', 'travertine'
    # ------------------------------------------------------------ forecourt at the back, on the level of the hall
    v.slab(-12.15, -14.6, 12.15, ZB - 0.15, F0, 0.2, 'floor_stone', 'concrete', edge=T, lm_top=0.7, lm_bottom=0, skip='D')
    for (a, c, b, d) in ((-12.15, -14.6, 12.15, -14.3), (-12.15, -14.6, -11.85, ZB), (11.85, -14.6, 12.15, ZB)):
        v.block(a, -2.2, c, b, F0 - 0.2, d, S, skip='UD', lm=0.4, lod=True)
    for (x0, x1) in ((-12.0, -7.2), (-3.0, 11.9)):             # low wall with iron between piers; the gate stays open
        v.iron(x0, -14.42, x1, -14.42, F0, h=0.9, piers=(x0 + 0.17, (x0 + x1) / 2, x1 - 0.17) if x1 - x0 > 6 else (x0 + 0.17, x1 - 0.17))
    v.iron(-12.0, -14.2, -12.0, -11.3, F0, h=0.9)
    v.iron(11.98, -14.2, 11.98, -11.3, F0, h=0.9)
    for k in range(3):
        v.block(-6.9, -2.2, -14.6 - (k + 1) * 0.4, -3.3, F0 - 0.15 * (k + 1), -14.6 - k * 0.4, T, skip='D', lm=0.5)
    for (a, c, b, d) in ((-11.7, -11.95, -8.0, -11.2), (-2.0, -11.95, 3.4, -11.2), (6.4, -11.95, 11.7, -11.2)):
        v.block(a, F0, c, b, F0 + 0.45, d, S, skip='D', lm=0.5, mats={'U': 'soil'})
        v.planting(a, c, b, d, F0 + 0.45, seed=int(a * 3) + 60)

    # ------------------------------------------------------------ plinth of the ground floor
    for (a, c, b, d) in ((-12.15, ZB - 0.15, 12.15, ZB + 0.15), (-12.15, ZB, -11.85, ZL + 0.17), (11.85, ZB, 12.15, ZL + 0.17)):
        v.block(a, -5.2, c, b, F0 - 0.3, d, S, skip='UD', lm=0.4, lod=True)

    # ------------------------------------------------------------ pool garden, 3.6 m lower
    pool = (-8.0, 12.2, 4.4, 17.0)
    tub = (6.6, 14.2, 9.2, 16.8)
    E = 19.4
    w, za = 0.3, 6.6
    v.slab(-12.15, ZF, 13.4, E, FB, 0.3, 'floor_stone', 'concrete', edge=T, lm_top=0.8, lm_bottom=0, skip='D', lod='top',
           holes=[(pool[0] - w, pool[1] - w, pool[2] + w, pool[3] + w), (tub[0] - w, tub[1] - w, tub[2] + w, tub[3] + w)])
    v.pool(*pool, top=FB, depth=1.5, level=-0.06, steps='W')
    v.pool(*tub, top=FB, depth=1.0, level=-0.06, steps=None)
    for (x0, x1, y) in ((tub[0], tub[0] + 0.45, FB - 0.33), (tub[0] + 0.45, tub[0] + 0.9, FB - 0.66)):
        v.shell.box(x0, FB - 1.0, tub[1], x1, y, tub[3], 'pool_tile', 'D', lm=0.8)
        v.col.box(x0, FB - 1.0, tub[1], x1, y, tub[3])
    # retaining walls: planted beds against the hill on both sides (they also cover the cut in the ground), a wall in front
    for (x0, z0, x1, z1, top) in ((-13.8, 2.2, -12.15, ZL + 0.17, F0 - 0.35), (-13.8, ZL + 0.17, -12.15, E, FB + 0.95), (13.4, za, 14.9, E, F0 + 0.35)):
        v.block(x0, -9.0, z0, x1, top, z1, S, skip='D', lm=0.5, mats={'U': 'soil'}, lod=True)
        v.planting(x0, z0, x1, z1, top, seed=int(z0 + 40))
    v.block(-13.8, -9.0, E - 0.3, 14.9, FB - 0.3, E, S, skip='UD', lm=0.4, lod=True)
    v.iron(-12.0, E - 0.18, 13.25, E - 0.18, FB, piers=(-11.95, -7.8, -3.5, 0.8, 5.1, 9.2, 13.2))
    for (a, c, b, d) in ((-11.8, 10.0, -11.0, 18.6), (12.4, 14.6, 13.4, 19.0), (-7.4, 18.1, 4.0, 18.8)):
        v.block(a, FB, c, b, FB + 0.45, d, S, skip='D', lm=0.5, mats={'U': 'soil'})
        v.planting(a, c, b, d, FB + 0.45, seed=int(c))
    v.finish(-10.6, 10.0, -8.6, 18.6, FB + 0.02, 'deck', t=0.03, lm=0.8)

    # ------------------------------------------------------------ outside stairs from the loggia down to the garden
    x0, x1, n, g = 12.15, 13.4, 24, 0.3
    v.slab(12.15, 2.2, 14.9, za, F0, 0.3, 'floor_stone', L, edge=T, lm_top=0.7)
    v.block(12.15, -5.0, 2.2, 14.9, F0 - 0.3, 2.5, S, skip='UD', lm=0.4)
    v.block(12.15, FB - 0.2, ZF - 0.3, 13.4, F0 - 0.3, ZF, S, skip='UD', lm=0.4)
    v.block(13.4, -5.0, 2.5, 14.9, F0 - 0.3, za, S, skip='UD', lm=0.4)
    v.iron(14.78, 2.3, 14.78, za, F0)
    v.iron(12.3, 2.32, 14.7, 2.32, F0)
    for k in range(1, n):
        y = F0 - 0.15 * k
        v.block(x0, FB, za + (k - 1) * g, x1, y, za + k * g, T, skip='DEW', lm=0.6)
        v.trim.box(x0, y - 0.13, za + k * g, x1, y - 0.02, za + k * g + 0.006, 'azulejo', skip='N')
    for k in range(6):                                          # wall and rail beside the flight
        a, b = za + k * 1.15, za + (k + 1) * 1.15
        t0, t1 = F0 - 0.5 * (a - za), F0 - 0.5 * (b - za)
        v.beam((12.02, t0 + 0.95, a), (12.02, t1 + 0.95, b), 0.05, 0.03, 'black_metal')
        for j in range(8):
            z = a + (b - a) * j / 8
            v.trim.box(12.013, F0 - 0.5 * (z - za) - 0.12, z - 0.007, 12.027, F0 - 0.5 * (z - za) + 0.94, z + 0.007, 'black_metal')
    v.shell.poly([(12.15, FB, za + 0.3), (12.15, FB, za + 6.9), (12.15, FB + 0.15, za + 6.9), (12.15, F0 - 0.15, za + 0.3)], L, lm=0.6, normal=(-1, 0, 0))
    v.trim.poly([(11.9, F0 - 0.02, za), (12.15, F0 - 0.02, za), (12.15, FB + 0.1, za + 6.96), (11.9, FB + 0.1, za + 6.96)], T, normal=(0, 1, 0.5))
    v.trim.poly([(11.9, F0 - 0.02, za), (11.9, FB + 0.1, za + 6.96), (11.9, FB, za + 6.96), (11.9, FB, za)], L, normal=(-1, 0, 0))
    v.col.box(11.88, FB, za, 12.18, F0 + 0.95, za + 6.9, cam=False)


def garden_level(v):
    L, P, S = 'limewash', 'plaster', 'fieldstone'
    X, Z0, ZI = 10.0, -9.0, -2.6
    v.slab(-X - 0.12, Z0 - 0.12, X + 0.12, ZF, FB, 0.3, 'floor_stone', 'concrete', edge='travertine', lm_bottom=0, skip='D')
    # earth-retaining walls (never seen from outside) and the front behind the arcade
    D = 'plaster_dark'
    v.wall(-X, Z0, SX0, Z0, FB, CB, 0.24, (P, D), lm=(0.05, 1))
    v.wall(SX0, Z0, X, Z0, FB, CB, 0.24, (P, P), lm=(0.05, 1))
    v.wall(-X, Z0, -X, ZI, FB, CB, 0.24, (P, D), lm=(0.05, 1))
    v.wall(-X, ZI, -X, ZF, FB, CB, 0.24, (P, P), lm=(0.05, 1))
    v.ceiling(-X + 0.12, Z0 + 0.12, SX0 - 0.08, ZI - 0.08, CB - 0.02, D)
    v.wall(X, Z0, X, ZF, FB, CB, 0.24, (P, P), lm=(1, 0.05))
    v.wall(-12.15, ZF, 12.15, ZF, FB, CB, EXT, (P, L), lm=(1, 0.6), openings=[
        dict(at=-9.3, w=3.2, head=3.0, arch=0.55, kind='slider', panels=2, slide={0: 1}, surround=0.13),
        dict(at=-5.1, w=3.2, head=3.0, arch=0.55, kind='slider', panels=2, slide={0: 1}, surround=0.13),
        dict(at=-0.9, w=2.2, sill=0.8, head=3.0, arch=0.45, kind='glass', panes=2, surround=0.13),
        dict(at=3.6, w=4.6, head=3.0, arch=0.55, kind='slider', panels=3, slide={1: 1}, surround=0.13)])
    # inside
    v.wall(-X, ZI, SX0, ZI, FB, CB, INT, ('plaster_dark', P), openings=[dict(at=-5.4, w=1.0, head=2.3, kind='door', mat='walnut', hinge='a', swing=-1, label='影音室门')])
    v.wall(SX0, Z0, SX0, ZI, FB, CB, INT, ('plaster_dark', P))
    v.wall(SX1, Z0, SX1, ZI, FB, CB, INT, (P, S))
    v.wall(SX1, ZI, X, ZI, FB, CB, INT, (S, P), openings=[
        dict(at=0.3, w=1.5, head=2.5, arch=0.6, surround=0.12, kind='open', soffit=S),
        dict(at=5.6, w=0.95, head=2.3, kind='door', mat='walnut', style='glass', hinge='a', swing=-1, label='水疗室门')])
    v.wall(3.6, Z0, 3.6, ZI, FB, CB, INT, (S, 'azulejo'))
    v.wall(2.6, ZI, 2.6, ZF, FB, CB, INT, (P, P), openings=[dict(at=1.2, w=1.6, head=2.5, arch=0.5, surround=0.1, kind='open')])
    v.finish(-9.88, -8.88, SX0 - 0.08, ZI - 0.08, FB + 0.012, 'carpet')
    v.finish(-9.88, ZI + 0.08, 2.52, 4.85, FB + 0.012, 'checker')
    v.finish(2.68, ZI + 0.08, 9.88, 4.85, FB + 0.012, 'wood_floor')
    v.finish(3.68, -8.88, 9.88, ZI - 0.08, FB + 0.012, 'terrazzo')
    # arcade in front, carrying the loggia
    xs = [-11.95, -8.0, -4.0, 0.0, 4.0, 8.0, 11.95]
    spring = arcade(v, FB, CB, xs, ZL, rise=1.0)
    for x in xs:
        v.put('stone_column', x, FB, ZL)
    for x in (-12.0, 12.0):                                     # ends of the arcade
        v.wall(x, ZF, x, ZL, FB, CB, EXT, (L, L), lm=(0.5, 0.6))


def ground_floor(v):
    L, P, S = 'limewash', 'plaster', 'fieldstone'
    B = 'larch_board'
    hole = (SX0 + 0.1, -8.9, -2.52, -3.62)
    v.slab(-12.15, ZB - 0.15, 12.15, ZF, F0, 0.3, 'wood_floor', 'ceiling', edge='travertine', holes=[hole])
    v.slab(-12.15, ZF, 12.15, ZL + 0.17, F0, 0.3, 'floor_stone', B, edge='travertine', lm_top=0.8, lod='side')
    win = dict(kind='glass', arch=0.45, surround=0.13, shutters=SHUT)
    v.wall(-12, ZB, 12, ZB, F0, C0, EXT, (L, P), lm=(0.6, 1), lod='-', openings=[
        dict(at=-11.0, w=1.3, sill=0.9, head=2.75, panes=2, **win), dict(at=-8.8, w=1.3, sill=0.9, head=2.75, panes=2, **win),
        dict(at=-6.0, w=1.6, head=2.95, arch=0.6, surround=0.2, kind='door', mat='walnut', style='slats', hinge='a', swing=1, label='大门', angle=1.45),
        dict(at=0.4, w=0.9, sill=1.5, head=2.75, arch=0.4, surround=0.13, kind='glass', panes=1),
        dict(at=4.6, w=4.4, sill=1.2, head=2.6, kind='glass', panes=4)])
    v.wall(-12, ZB, -12, ZF, F0, C0, EXT, (L, P), lm=(0.6, 1), lod='-', openings=[
        dict(at=-9.4, w=1.5, sill=0.9, head=2.75, panes=2, **win), dict(at=-6.4, w=1.5, sill=0.9, head=2.75, panes=2, **win), dict(at=3.0, w=1.3, sill=0.5, head=2.75, panes=2, **win)])
    v.wall(12, ZB, 12, ZF, F0, C0, EXT, (P, L), lm=(1, 0.6), lod='+', openings=[
        dict(at=-8.6, w=2.4, sill=1.2, head=2.6, kind='glass', panes=2), dict(at=-1.6, w=1.5, sill=0.5, head=2.75, panes=2, **win), dict(at=1.6, w=1.5, sill=0.5, head=2.75, panes=2, **win)])
    v.wall(-12, ZF, 12, ZF, F0, C0, EXT, (P, L), lm=(1, 0.6), openings=[
        dict(at=x, w=3.1, head=3.0, arch=0.55, kind='slider', panels=2, slide={k % 2: 1 - 2 * (k % 2)}, surround=0.13) for k, x in enumerate((-11.45, -7.4, -1.55, 4.3, 8.35))])
    # inside
    v.wall(-7.2, ZB, -7.2, ZM, F0, C0, INT, (P, P), openings=[dict(at=-6.6, w=1.6, head=2.5, arch=0.5, surround=0.1, kind='open')])
    v.wall(-12, ZM, -7.2, ZM, F0, C0, INT, (P, P))
    v.wall(-7.2, ZM, SX0, ZM, F0, C0, INT, (P, P), openings=[dict(at=-6.75, w=2.3, head=2.9, arch=0.8, surround=0.13, kind='open')])
    v.wall(SX0, ZM, SX1, ZM, F0, C0, INT, (P, P))
    v.wall(SX1, ZB, SX1, ZM, F0, C0, INT, (P, P), openings=[dict(at=-10.5, w=0.9, head=2.3, kind='door', mat='walnut', hinge='a', swing=1, label='洗手间门')])
    v.wall(SX1, -7.6, 2.6, -7.6, F0, C0, INT, ('azulejo', P))
    v.wall(2.6, ZB, 2.6, ZM, F0, C0, INT, (P, P))
    v.wall(SX1, ZM, 2.6, ZM, F0, C0, INT, (P, P), openings=[dict(at=-0.4, w=2.4, head=2.7, arch=0.7, surround=0.12, kind='open')])
    v.wall(2.6, ZM, 12, ZM, F0, C0, INT, (P, P), openings=[dict(at=3.4, w=3.6, head=2.9, arch=0.8, surround=0.13, kind='open'), dict(at=7.8, w=3.6, head=2.9, arch=0.8, surround=0.13, kind='open')])
    v.finish(2.68, ZB + 0.15, 11.85, ZM - 0.08, F0 + 0.012, 'checker')
    v.finish(-7.12, ZB + 0.15, SX0 + 0.1, ZM - 0.08, F0 + 0.012, 'floor_stone')
    v.finish(SX0 + 0.1, ZB + 0.15, SX1 - 0.08, -8.92, F0 + 0.012, 'floor_stone')
    v.finish(SX1 + 0.08, ZB + 0.15, 2.52, -7.68, F0 + 0.012, 'marble_beige')
    # fireplace on the west wall of the living room
    v.block(-11.85, F0, -1.7, -11.2, C0, 1.1, P, skip='UDW', lm=0.8)
    v.trim.box(-11.24, F0 + 0.3, -1.05, -11.1, F0 + 1.25, 0.45, 'travertine')
    v.trim.box(-11.105, F0 + 0.38, -0.85, -11.095, F0 + 1.12, 0.25, 'black')
    v.trim.box(-11.3, F0 + 1.25, -1.25, -10.98, F0 + 1.36, 0.65, 'larch')
    v.block(-11.2, F0, -1.3, -10.75, F0 + 0.3, 0.7, 'travertine', skip='DW', lm=0.6)
    # beams under the ceiling of the great room
    for x in (-10.0, -8.0, -6.0, -4.0, -2.0, 0.0, 2.0, 4.0, 6.0, 8.0, 10.0):
        v.trim.box(x - 0.09, C0 - 0.2, ZM + 0.08, x + 0.09, C0, ZF - 0.15, 'larch', skip='U')
    # loggia
    xs = [-11.95, -8.0, -4.0, 0.0, 4.0, 8.0, 11.95]
    spring = arcade(v, F0, C0, xs, ZL, rise=1.0)
    for x in xs:
        v.put('stone_column', x, F0, ZL)
    v.wall(-12, ZF, -12, ZL, F0 + 0.0, C0, EXT, (L, L), lm=(0.6, 0.6), openings=[dict(at=5.9, w=2.0, sill=0.0, head=2.95, arch=0.9, surround=0.13, **ARCH)], skirt=False)
    v.wall(12, ZF, 12, ZL, spring, C0, EXT, (L, L), lm=(0.6, 0.6), skirt=False)
    for a, b in zip(xs, xs[1:]):
        v.iron(a + 0.17, ZL, b - 0.17, ZL, F0)
    v.iron(-12.0, 5.9, -12.0, 7.9, F0)
    v.iron(12.0, 6.75, 12.0, 8.45, F0)
    for (x, w) in ((-10.0, 1), (-6.0, 1), (-2.0, 1), (2.0, 1), (6.0, 1), (10.0, 1)):
        for f, c in ((FB, CB), (F0, C0)):
            v.trim.box(x - 0.07, c - 0.14, ZF + 0.15, x + 0.07, c, ZL - 0.17, 'larch', skip='U')


def first_floor(v):
    L, P = 'limewash', 'plaster'
    ZT = 1.0                                                    # front wall of this floor; the rest is terrace
    hole = (-2.5, -8.98, SX1 - 0.1, -3.7)
    v.slab(-12.15, ZB - 0.15, 12.15, ZT, F1, 0.3, 'wood_floor', 'ceiling', edge='travertine', holes=[hole])
    v.slab(-12.15, ZT, 12.15, ZF, F1, 0.3, 'floor_stone', 'ceiling', edge='travertine', lm_top=0.8)
    v.slab(-12.15, ZF, 12.15, ZL + 0.17, F1, 0.3, 'floor_stone', 'larch_board', edge='travertine', lm_top=0.8, lod='side')
    win = dict(kind='glass', arch=0.4, surround=0.13, shutters=SHUT)
    v.wall(-12, ZB, 12, ZB, F1, C1, EXT, (L, P), lm=(0.6, 1), lod='-', openings=[
        dict(at=-9.6, w=1.0, sill=1.3, head=2.6, panes=1, **win), dict(at=-6.6, w=1.0, sill=1.3, head=2.6, panes=1, **win),
        dict(at=-3.2, w=1.4, sill=0.8, head=2.75, panes=2, **win), dict(at=0.6, w=1.5, sill=0.8, head=2.75, panes=2, **win), dict(at=7.4, w=1.6, sill=1.3, head=2.6, panes=2, **win)])
    v.wall(-12, ZB, -12, ZT, F1, C1, EXT, (L, P), lm=(0.6, 1), lod='-', openings=[
        dict(at=-9.0, w=1.2, sill=1.3, head=2.6, panes=1, **win), dict(at=-3.2, w=1.5, sill=0.8, head=2.75, panes=2, **win)])
    v.wall(12, ZB, 12, ZT, F1, C1, EXT, (P, L), lm=(1, 0.6), lod='+', openings=[
        dict(at=-9.0, w=1.2, sill=1.3, head=2.6, panes=1, **win), dict(at=-3.2, w=1.5, sill=0.8, head=2.75, panes=2, **win)])
    v.wall(-12, ZT, 12, ZT, F1, C1, EXT, (P, L), lm=(1, 0.6), openings=[
        dict(at=-10.2, w=3.6, head=2.9, arch=0.5, kind='slider', panels=2, slide={0: 1}, surround=0.13),
        dict(at=-2.8, w=4.6, head=2.9, arch=0.5, kind='slider', panels=4, slide={1: -1, 2: 1}, surround=0.13),
        dict(at=6.4, w=3.6, head=2.9, arch=0.5, kind='slider', panels=2, slide={1: -1}, surround=0.13)])
    # west suite, stair and family lounge, study, east suite
    door = dict(w=0.95, head=2.3, kind='door', mat='walnut')
    v.wall(SX0 - 0.6, ZB, SX0 - 0.6, ZT, F1, C1, INT, (P, P), openings=[dict(at=-2.0, hinge='b', swing=-1, label='西套房门', **door)])
    v.wall(-12, -5.0, SX0 - 0.6, -5.0, F1, C1, INT, ('marble_beige', P), openings=[dict(at=-7.2, hinge='a', swing=-1, label='浴室门', **door)])
    v.wall(SX1, ZB, SX1, ZM, F1, C1, INT, (P, P))
    v.wall(SX1, ZM, 4.0, ZM, F1, C1, INT, (P, P), openings=[dict(at=0.6, w=1.6, head=2.6, arch=0.5, surround=0.1, kind='open')])
    v.wall(4.0, ZB, 4.0, ZT, F1, C1, INT, (P, P), openings=[dict(at=-2.0, hinge='b', swing=1, label='东套房门', **door)])
    v.wall(4.0, -5.0, 12, -5.0, F1, C1, INT, ('azulejo', P), openings=[dict(at=6.6, hinge='a', swing=-1, label='浴室门', **door)])
    v.finish(-11.85, ZB + 0.15, SX0 - 0.68, -5.08, F1 + 0.012, 'marble_beige')
    v.finish(4.08, ZB + 0.15, 11.85, -5.08, F1 + 0.012, 'terrazzo')
    # terrace: parapet of piers and iron, pergola over the outdoor dining place
    v.iron(-11.98, ZL, 11.98, ZL, F1, piers=(-11.98, -8.0, -4.0, 0.0, 4.0, 8.0, 11.98))
    v.iron(-11.98, ZT + 0.2, -11.98, ZL - 0.2, F1, piers=(4.8,))
    v.iron(11.98, ZT + 0.2, 11.98, ZL - 0.2, F1, piers=(4.8,))
    x0, x1, za, zb, y = 4.6, 11.0, 2.0, 7.0, F1 + 2.55
    for x in (x0, (x0 + x1) / 2, x1):
        for z in (za + 0.2, zb - 0.2):
            v.put('stone_column_tall', x, F1, z)
    for z in (za + 0.2, zb - 0.2):
        v.trim.box(x0 - 0.5, y - 0.05, z - 0.08, x1 + 0.5, y + 0.15, z + 0.08, 'larch')
    n = 12
    for k in range(n):
        x = x0 - 0.3 + (x1 - x0 + 0.6) * k / (n - 1)
        v.trim.box(x - 0.04, y + 0.15, za - 0.45, x + 0.04, y + 0.31, zb + 0.45, 'larch')
    for k in range(9):
        z = za - 0.2 + (zb - za + 0.4) * k / 8
        v.trim.box(x0 - 0.4, y + 0.31, z - 0.025, x1 + 0.4, y + 0.35, z + 0.025, 'larch')


def entrance(v):
    """North side: a tiled canopy on larch brackets over the front door."""
    z0, x0, x1, y = ZB - 0.15, -6.7, -3.7, 3.2
    v.barrel_roof(x0, z0 - 1.25, x1, z0, y, pitch=0.22, hips='N', seed=9)
    for x in (x0 + 0.2, x1 - 0.2):
        v.trim.box(x - 0.06, y - 0.85, z0 - 0.09, x + 0.06, y, z0, 'larch')
        v.trim.box(x - 0.06, y - 0.12, z0 - 1.15, x + 0.06, y, z0, 'larch')
        v.beam((x, y - 0.78, z0 - 0.05), (x, y - 0.1, z0 - 0.95), 0.09, 0.09, 'larch')


def second_floor(v):
    L, P = 'limewash', 'plaster'
    X, ZT = 8.0, -1.0
    hole = (SX0 + 0.1, -8.9, -2.52, -3.62)
    v.slab(-X - 0.15, ZB - 0.15, X + 0.15, ZT, F2, 0.3, 'wood_floor', 'ceiling', edge='travertine', holes=[hole])
    v.slab(-12.15, ZB - 0.15, -X - 0.15, 1.15, F2, 0.3, 'concrete', 'ceiling', edge='travertine', lm_top=0.1)      # below the lean-to roof
    v.slab(X + 0.15, ZB - 0.15, 12.15, 1.15, F2, 0.3, 'floor_stone', 'ceiling', edge='travertine', lm_top=0.8)
    v.slab(-X - 0.15, ZT, X + 0.15, 1.15, F2, 0.3, 'floor_stone', 'ceiling', edge='travertine', lm_top=0.8)
    win = dict(kind='glass', arch=0.4, surround=0.13, shutters=SHUT)
    v.wall(-X, ZB, X, ZB, F2, C2, EXT, (L, P), lm=(0.6, 1), lod='-', openings=[
        dict(at=-6.6, w=1.0, sill=1.3, head=2.6, panes=1, **win), dict(at=-3.2, w=1.4, sill=0.8, head=2.75, panes=2, **win), dict(at=3.2, w=1.6, sill=1.3, head=2.6, panes=2, **win)])
    v.wall(-X, ZB, -X, ZT, F2, C2, EXT, (L, 'marble_beige'), lm=(0.6, 1), lod='-', openings=[dict(at=-7.6, w=2.0, sill=1.9, head=2.7, kind='glass', panes=2)])
    v.wall(X, ZB, X, ZT, F2, C2, EXT, (P, L), lm=(1, 0.6), lod='+', openings=[
        dict(at=-9.4, w=1.4, sill=0.8, head=2.75, panes=2, **win), dict(at=-4.6, w=2.6, head=2.9, arch=0.5, kind='slider', panels=2, slide={0: 1}, surround=0.13)])
    v.wall(-X, ZT, X, ZT, F2, C2, EXT, (P, L), lm=(1, 0.6), openings=[
        dict(at=-6.9, w=1.6, sill=0.8, head=2.75, panes=2, **win),
        dict(at=-0.4, w=3.4, head=2.9, arch=0.5, kind='slider', panels=2, slide={0: 1}, surround=0.13), dict(at=3.9, w=3.4, head=2.9, arch=0.5, kind='slider', panels=2, slide={1: -1}, surround=0.13)])
    door = dict(w=0.95, head=2.3, kind='door', mat='walnut')
    v.wall(SX0, ZB, SX0, ZT, F2, C2, INT, ('marble_beige', P), openings=[dict(at=-2.7, hinge='a', swing=-1, label='主浴室门', **door)])
    v.wall(SX1, ZB, SX1, ZM, F2, C2, INT, (P, P), openings=[dict(at=-10.4, hinge='a', swing=1, label='主卧门', **door)])
    v.wall(SX0, ZM, SX1, ZM, F2, C2, INT, (P, P))
    v.finish(-X + 0.15, ZB + 0.15, SX0 - 0.08, ZT - 0.15, F2 + 0.012, 'marble_beige')
    v.iron(-X - 0.1, 1.0, 11.98, 1.0, F2, piers=(-X - 0.05, -4.0, 0.0, 4.0, X, 11.98))
    v.iron(11.98, ZB, 11.98, 0.8, F2, piers=(ZB + 0.1, -5.0))
    v.iron(X + 0.2, ZB, 11.8, ZB, F2)
    v.iron(-X - 0.1, ZT + 0.2, -X - 0.1, 0.8, F2)
    # roofs
    v.barrel_roof(-X - 0.9, ZB - 0.9, X + 0.9, ZT + 0.9, RF, pitch=0.42, seed=3)
    v.slab(-X - 0.15, ZB - 0.15, X + 0.15, ZT + 0.15, RF, 0.1, 'concrete', 'ceiling', edge=L, lm_top=0.05, collide=False)
    v.barrel_roof(-12.9, ZB - 0.6, -X - 0.15, 1.7, F2 + 0.06, pitch=0.3, hips='W', seed=5)
    for x in [-8.6 + 0.6 * k for k in range(30)]:               # rafter tails
        for (a, b) in ((ZB - 0.86, ZB - 0.15), (ZT + 0.15, ZT + 0.86)):
            v.trim.box(x - 0.045, RF - 0.11, a, x + 0.045, RF - 0.01, b, 'larch', skip='U')
    for z in [ZB - 0.3 + 0.6 * k for k in range(18)]:
        for (a, b) in ((-X - 0.86, -X - 0.15), (X + 0.15, X + 0.86)):
            v.trim.box(a, RF - 0.11, z - 0.045, b, RF - 0.01, z + 0.045, 'larch', skip='U')
    # chimney above the living room fireplace, through the lean-to
    v.block(-11.8, F2, -1.6, -10.9, F2 + 2.1, -0.6, L, skip='D', lm=0.4, lod=True)
    v.trim.box(-11.9, F2 + 2.1, -1.7, -10.8, F2 + 2.2, -0.5, 'travertine')
    for x in (-11.7, -11.0):
        for z in (-1.5, -0.7):
            v.trim.box(x - 0.06, F2 + 2.2, z - 0.06, x + 0.06, F2 + 2.45, z + 0.06, L)
    v.trim.box(-11.88, F2 + 2.45, -1.68, -10.82, F2 + 2.52, -0.52, 'terracotta')

    # ------------------------------------------------------------ string courses, corner stones
    for F, xa, zt in ((F0, 12.0, None), (F1, 12.0, 1.0), (F2, 12.0, 1.0)):
        v.band(-xa - 0.17, ZB, xa + 0.17, ZB, F - 0.32, F + 0.05, -1)
        z1 = ZL + 0.17 if F < F2 else 1.15
        v.band(-xa, ZB - 0.17, -xa, z1, F - 0.32, F + 0.05, -1)
        v.band(xa, ZB - 0.17, xa, z1 if F != F0 else 2.2, F - 0.32, F + 0.05, 1)
    for F in (F0, F1):
        v.band(-12.17, ZL, 12.17, ZL, F - 0.32, F + 0.05, 1, t=0.34)
    v.band(-12.17, 1.0, 12.17, 1.0, F2 - 0.32, F2 + 0.05, 1)
    for (y0, y1, x, zs) in ((F0 + 0.05, F1 - 0.32, 12.0, (ZB, None)), (F1 + 0.05, F2 - 0.32, 12.0, (ZB, 1.0)), (F2 + 0.05, RF - 0.12, X, (ZB, ZT))):
        for s in (-1, 1):
            v.quoin(s * x, zs[0], y0, y1, s, -1)
            if zs[1] is not None:
                v.quoin(s * x, zs[1], y0, y1, s, 1)

    # far-away stand-ins
    for (y0, y1, x, z) in ((FB, CB, 11.8, ZF - 0.1), (F0, C0, 11.8, ZF - 0.1), (F1, C1, 11.8, 0.9), (F2, C2, 7.8, -1.1)):
        v.lod.box(-x, y0, z - 0.1, x, y1, z, L)
    for (y0, y1) in ((CB - 0.4, CB), (C0 - 0.4, C0)):
        v.lod.box(-12, y0, ZL - 0.15, 12, y1, ZL + 0.15, L)
    for x in (-11.95, -8.0, -4.0, 0.0, 4.0, 8.0, 11.95):
        v.lod.box(x - 0.17, FB, ZL - 0.15, x + 0.17, C0, ZL + 0.15, L)
    v.lod.box(-8.0, FB - 0.3, 12.2, 4.4, FB - 0.06, 17.0, 'pool_tile')


def stairs(v):
    """Switchback through the whole house: every flight starts where the last one ended, on the other side."""
    a, b = (SX0 + 0.12, -2.56), (-2.44, SX1 - 0.12)
    kw = dict(axis='z', tread='larch', riser='azulejo')
    v.stair(*a, -3.7, -8.9, FB, F0, 20, open_sides=('+',), **kw)
    v.stair(*b, -8.9, -3.7, F0, F1, 20, open_sides=('-',), **kw)
    v.stair(*a, -3.7, -8.9, F1, F2, 20, open_sides=('-', '+'), **kw)
    # railings around the openings
    v.iron(SX0 + 0.06, -8.9, SX0 + 0.06, -3.62, F0)
    v.iron(SX0 + 0.06, -3.6, -2.5, -3.6, F0)
    v.iron(-2.5, -8.98, -2.5, -3.7, F1)
    v.iron(-2.5, -9.0, SX1 - 0.1, -9.0, F1)
    v.iron(-2.5, -8.9, -2.5, -3.62, F2)
    v.iron(SX0 + 0.1, -3.6, -2.5, -3.6, F2)


def dado(v, x0, z0, x1, z1, y0, y1, side, mat='azulejo', cap='travertine'):
    """Tiles on the lower part of an inside wall's surface under a stone moulding; `side` = the direction they face."""
    along_x = abs(z1 - z0) < 1e-6
    a, b = (min(x0, x1), max(x0, x1)) if along_x else (min(z0, z1), max(z0, z1))
    c = z0 if along_x else x0
    for (ya, yb, d, m) in ((y0, y1, 0.018, mat), (y1, y1 + 0.045, 0.036, cap), (y0, y0 + 0.09, 0.03, cap)):
        v._bx(v.trim, along_x, a, b, ya, yb, *sorted((c, c + side * d)), m)


def linings(v):
    """What dresses the inside walls: painted tiles, timber panelling, beams, and stars over the cinema."""
    W, B, N = 11.85, ZB + 0.15, ZM - 0.08                       # inner faces of the outer walls and of the middle wall
    # hall: tiles to elbow height
    for (x0, z0, x1, z1, side) in ((-7.12, B, -7.12, -6.72, 1), (-7.12, -4.88, -7.12, N, 1), (-7.12, B, -6.22, B, 1), (-4.18, B, -1.08, B, 1), (-1.08, -9.5, -1.08, -8.95, -1)):
        dado(v, x0, z0, x1, z1, F0, F0 + 1.1, side)
    # kitchen: tiles behind the worktop up to the hood, tiles and beams
    v.trim.box(2.68, F0 + 0.93, B, 9.0, F0 + 1.2, B + 0.015, 'azulejo', skip='N')
    v.trim.box(9.0, F0 + 0.93, B, W, F0 + 2.62, B + 0.015, 'azulejo', skip='N')
    v.trim.box(2.68, F0 + 0.93, B, 4.6, F0 + 2.62, B + 0.015, 'azulejo', skip='N')
    dado(v, W, -10.2, W, N, F0, F0 + 1.1, -1)
    for x in (3.4, 4.9, 6.4, 7.9, 9.4, 10.9):
        v.trim.box(x - 0.08, C0 - 0.17, B, x + 0.08, C0, N, 'larch', skip='U')
    # great room: battens behind the television
    v.panelling(-3.95, ZM + 0.08, SX1 - 0.05, ZM + 0.08, F0, C0, 1)
    # library: walnut below the windows and between the shelves, beams above
    for (x0, z0, x1, z1, side) in ((-W, B, -7.28, B, 1), (-W, B, -W, N, 1), (-W, N, -7.28, N, -1), (-7.28, B, -7.28, -6.72, -1), (-7.28, -4.88, -7.28, N, -1)):
        v.panelling(x0, z0, x1, z1, F0, F0 + 0.86, side, kind='frame')
    for x in (-11.0, -9.6, -8.2):
        v.trim.box(x - 0.08, C0 - 0.17, B, x + 0.08, C0, N, 'walnut', skip='U')
    # cinema: dark battens around the screen, panels along the sides, stars on the ceiling
    v.panelling(-9.88, -8.88, SX0 - 0.08, -8.88, FB, CB, 1)
    v.panelling(-9.88, -8.84, -9.88, -2.68, FB, FB + 1.3, 1, kind='frame')
    v.panelling(SX0 - 0.08, -8.84, SX0 - 0.08, -2.68, FB, FB + 1.3, -1, kind='frame')
    rnd = random.Random(12)
    for _ in range(110):
        x, z, r = rnd.uniform(-9.7, -4.2), rnd.uniform(-8.7, -2.8), rnd.choice((0.006, 0.006, 0.009, 0.013))
        v.trim.box(x - r, CB - 0.056, z - r, x + r, CB - 0.05, z + r, 'glow', skip='U')
    # games room and gym
    v.panelling(-9.88, -2.5, -9.88, ZF - 0.15, FB, FB + 1.1, 1, kind='frame')
    v.panelling(-9.88, -2.52, -5.5, -2.52, FB, FB + 1.1, 1, kind='frame')
    v.panelling(2.68, -2.52, 5.5, -2.52, FB, CB, 1, mat='oak')
    v.panelling(3.68, -8.88, 9.88, -8.88, FB, CB, 1, mat='larch', pitch=0.12)
    # suites: oak panels low on the walls, battens behind the beds
    for s, d0, d1 in ((-1, -7.3, -6.15), (1, 6.5, 7.65)):
        i = 4.68 if s < 0 else 4.08
        xs = sorted((s * W, s * i))
        v.panelling(xs[0], -4.92, d0, -4.92, F1, F1 + 1.0, 1, mat='oak', kind='frame')
        v.panelling(d1, -4.92, xs[1], -4.92, F1, F1 + 1.0, 1, mat='oak', kind='frame')
        v.panelling(s * i, -4.9, s * i, -2.08, F1, F1 + 1.0, s, mat='oak', kind='frame')
        v.panelling(s * i, -0.97, s * i, 0.85, F1, F1 + 1.0, s, mat='oak', kind='frame')
        v.panelling(s * W, -4.9, s * W, -3.36, F1, C1, -s, mat='oak' if s > 0 else 'walnut')
        v.panelling(s * W, -1.54, s * W, 0.85, F1, C1, -s, mat='oak' if s > 0 else 'walnut')
        v.panelling(s * W, -3.36, s * W, -1.54, F1, F1 + 0.77, -s, mat='oak' if s > 0 else 'walnut')
        for x in (5.6, 7.4, 9.2, 11.0):
            v.trim.box(s * x - 0.07, C1 - 0.15, -4.92, s * x + 0.07, C1, 0.85, 'larch', skip='U')
    # their bathrooms: tiles all round
    for (x0, z0, x1, z1, side) in ((-W, B, -4.68, B, 1), (-W, B, -W, -5.08, 1), (4.08, B, W, B, 1), (W, B, W, -5.08, -1)):
        dado(v, x0, z0, x1, z1, F1, F1 + 1.2, side)
    # family lounge and study
    v.panelling(SX1 + 0.05, ZM + 0.08, 0.46, ZM + 0.08, F1, F1 + 1.1, 1, kind='frame')
    v.panelling(2.34, ZM + 0.08, 3.92, ZM + 0.08, F1, F1 + 1.1, 1, kind='frame')
    v.panelling(3.92, -2.9, 3.92, -2.08, F1, F1 + 1.1, -1, kind='frame')
    v.panelling(3.92, -0.97, 3.92, 0.85, F1, F1 + 1.1, -1, kind='frame')
    v.panelling(3.92, B, 3.92, N, F1, C1, -1)
    # master suite: walnut battens behind the bed on both sides of the window, beams above
    v.panelling(1.6, B, 3.0, B, F2, C2, 1)
    v.panelling(5.0, B, 6.8, B, F2, C2, 1)
    v.panelling(3.0, B, 5.0, B, F2, F2 + 1.27, 1)
    for z in (-10.0, -8.6, -7.2, -5.8, -4.4, -3.0, -1.8):
        v.trim.box(SX1 + 0.08, C2 - 0.17, z - 0.08, 7.85, C2, z + 0.08, 'larch', skip='U')
    dado(v, -7.85, B, SX0 - 0.08, B, F2, F2 + 1.2, 1)
