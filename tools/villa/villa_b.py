"""Villa B, 「崖顶别墅」: three storeys of glass and stone on the cliff top, 22 x 13 m, the front (+z) looks out to sea.

Ground floor: stair hall, cinema room, great room (living + dining), open kitchen, guest suite; pool terrace at the cliff edge.
First floor: family lounge, three bedrooms, two bathrooms, a balcony along the whole front.
Second floor: sky lounge with a bar, master suite with dressing room and bathroom, a deep sea terrace.
"""
from arch import Villa

F0, F1, F2, RF = 0.0, 3.6, 7.2, 10.8      # floor levels and roof top
C0, C1, C2 = 3.3, 6.9, 10.5                # ceilings (underside of the slabs)
EXT, INT = 0.3, 0.16
HX = -6.0                                  # east side of the stair hall
PROBE_BOUNDS = (-15.0, -0.6, -13.0, 15.0, 12.0, 18.0)


def build():
    v = Villa('b')
    shell(v)
    import villa_b_rooms
    villa_b_rooms.furnish(v)
    v.col.extra['indoor'] = [[-11, -9, 11, 4]]
    return v


def shell(v):
    S, P, T = 'stone', 'plaster', 'slat'
    # ------------------------------------------------------------ plinth, terrace, pool at the cliff edge
    v.slab(-11.15, -9.15, 11.15, 4.0, F0, 0.3, 'floor_stone', 'concrete', edge='stone', lm_bottom=0, skip='D')
    pool = (-9.0, 11.2, 6.0, 16.2)
    v.slab(-14.0, 4.0, 14.0, 16.5, F0, 0.3, 'floor_stone', 'concrete', edge='travertine', holes=[(pool[0] - 0.3, pool[1] - 0.3, pool[2] + 0.3, 16.6)], lm_top=0.8, lm_bottom=0, skip='D', lod='top')
    v.pool(*pool, top=F0, depth=1.5, level=-0.06, steps='W')
    v.finish(7.2, 6.6, 13.6, 16.0, F0 + 0.02, 'deck', t=0.03, lm=0.8)
    for (a, c, b, d) in ((-14.0, 16.2, 14.0, 16.5), (-14.0, 4.0, -13.7, 16.5), (13.7, 4.0, 14.0, 16.5), (-14.0, 4.0, -11.15, 4.3), (11.15, 4.0, 14.0, 4.3),
                         (-11.15, -9.15, 11.15, -8.85), (-11.15, -9.15, -10.85, 4.0), (10.85, -9.15, 11.15, 4.0)):
        v.block(a, -4.0, c, b, F0 - 0.3, d, S, skip='UD', lm=0.4, lod=True)
    # glass along the cliff edge, in front of the water too
    v.balustrade(-13.85, 16.42, 13.85, 16.42, F0)
    v.balustrade(-13.85, 9.0, -13.85, 16.4, F0)
    v.balustrade(13.85, 9.0, 13.85, 16.4, F0)
    # side steps down to the garden
    for k in range(3):
        v.block(14.0 + k * 0.4, -4.0, 4.6, 14.4 + k * 0.4, F0 - 0.14 * (k + 1), 8.2, 'travertine', skip='D', lm=0.5)
        v.block(-14.4 - k * 0.4, -4.0, 4.6, -14.0 - k * 0.4, F0 - 0.14 * (k + 1), 8.2, 'travertine', skip='D', lm=0.5)
    for (a, c, b, d) in ((-13.6, 4.4, -11.4, 5.2), (11.4, 4.4, 13.6, 5.2), (6.5, 11.2, 7.1, 16.0)):
        v.block(a, F0, c, b, F0 + 0.55, d, S, skip='D', lm=0.5, mats={'U': 'soil'})
        v.planting(a, c, b, d, F0 + 0.55)

    # ------------------------------------------------------------ entrance porch (back, -z)
    v.slab(-10.4, -11.6, -4.6, -9.15, F0, 0.3, 'travertine', 'concrete', edge='travertine', lm_bottom=0, skip='D')
    for k in range(3):
        v.block(-9.6, -4.0, -11.6 - (k + 1) * 0.38, -5.4, F0 - 0.14 * (k + 1), -11.6 - k * 0.38, 'travertine', skip='D', lm=0.5)
    v.slab(-11.0, -12.2, -4.0, -9.15, 3.2, 0.16, 'concrete', T, edge='bronze', lm_top=0.15, collide=False)
    for x in (-10.7, -4.3):
        v.column(x, -11.9, -1.0, 3.04, 0.14, 'bronze')

    # ------------------------------------------------------------ ground floor
    v.wall(-11, -9, HX, -9, F0, C0, EXT, (T, P), lm=(0.5, 1), lod='-', tile=1.5, openings=[
        dict(at=-8.4, w=1.6, head=2.7, kind='door', mat='teak', style='slats', hinge='b', swing=1, label='大门', angle=1.45),
        dict(at=-10.2, w=1.2, head=2.7, kind='glass', panes=1),
    ])
    v.wall(HX, -9, -1, -9, F0, C0, EXT, (T, 'plaster_dark'), lm=(0.5, 1), lod='-', tile=1.5)
    v.wall(-1, -9, 5.5, -9, F0, C0, EXT, (P, P), lm=(0.5, 1), lod='-', openings=[dict(at=-0.2, w=5.0, sill=1.15, head=2.1, kind='glass', panes=4)])
    v.wall(5.5, -9, 11, -9, F0, C0, EXT, (P, 'bath_tile'), lm=(0.5, 1), lod='-', openings=[dict(at=7.6, w=1.8, sill=1.6, head=2.4, kind='glass', panes=2)])
    v.wall(-11, -9, -11, -2, F0, C0, EXT, (S, P), lm=(0.5, 1), lod='-', openings=[dict(at=-4.6, w=1.4, sill=1.3, head=2.9, kind='glass', panes=1)])
    v.wall(-11, -2, -11, 4, F0, C0, EXT, (S, P), lm=(0.5, 1), lod='-', openings=[dict(at=-1.0, w=4.2, head=2.95, kind='glass', panes=3)])
    v.wall(11, -9, 11, -2, F0, C0, EXT, ('bath_tile', S), lm=(1, 0.5), lod='+')
    v.wall(11, -2, 11, 4, F0, C0, EXT, (P, S), lm=(1, 0.5), lod='+', openings=[dict(at=-0.6, w=3.0, sill=0.9, head=2.6, kind='glass', panes=2)])
    v.wall(-11, 4, 5.5, 4, F0, C0, EXT, (P, P), lm=(1, 0.5), openings=[
        dict(at=-10.7, w=7.6, head=2.95, kind='slider', panels=4, slide={1: -1, 2: 1}),
        dict(at=-2.6, w=7.8, head=2.95, kind='slider', panels=4, slide={1: -1, 2: 1}),
    ])
    v.wall(5.5, 4, 11, 4, F0, C0, EXT, (P, P), lm=(1, 0.5), openings=[dict(at=6.2, w=4.2, head=2.95, kind='slider', panels=2, slide={0: 1})])
    # interior
    v.wall(HX, -9, HX, -2, F0, C0, INT, (P, 'plaster_dark'), openings=[dict(at=-4.6, w=1.0, head=2.3, kind='door', mat='walnut', hinge='a', swing=1, label='影音室门')])
    v.wall(HX, -2, -1, -2, F0, C0, INT, ('plaster_dark', S))
    v.wall(-1, -9, -1, -2, F0, C0, INT, ('plaster_dark', P))
    v.column(-1, -2, F0, C0, 0.3, P)
    v.wall(5.5, -9, 5.5, 4, F0, C0, INT, (P, P), openings=[dict(at=0.4, w=1.0, head=2.3, kind='door', mat='walnut', hinge='a', swing=1, label='客房门')])
    v.wall(5.5, -2, 11, -2, F0, C0, INT, ('bath_tile', P), openings=[dict(at=8.2, w=0.9, head=2.3, kind='door', mat='walnut', hinge='a', swing=-1, label='浴室门')])
    v.finish(HX + 0.08, -8.85, -1.08, -2.08, F0 + 0.012, 'carpet')            # cinema
    v.finish(5.58, -1.92, 10.85, 3.85, F0 + 0.012, 'wood_floor')              # guest bedroom
    v.finish(5.58, -8.85, 10.85, -2.08, F0 + 0.012, 'terrazzo')               # guest bath

    # ------------------------------------------------------------ first floor
    well1 = (-10.92, -7.4, -9.5, -2.1)
    v.slab(-11, -9, 11, 4, F1, 0.3, 'wood_floor', 'ceiling', edge=P, holes=[well1])
    v.slab(-11.15, 4.0, 11.15, 6.3, F1, 0.22, 'deck', T, edge='bronze', lm_top=0.7, lod='side')
    v.balustrade(-11.1, 6.22, 11.1, 6.22, F1)
    v.balustrade(-11.08, 4.15, -11.08, 6.2, F1)
    v.balustrade(11.08, 4.15, 11.08, 6.2, F1)
    v.balustrade(-9.48, -7.4, -9.48, -2.1, F1)
    v.finish(2.58, -8.85, 5.42, -5.08, F1 + 0.012, 'terrazzo')                # shared bath
    v.finish(5.58, -8.85, 10.85, -2.08, F1 + 0.012, 'marble_beige')           # bedroom 3 bath
    v.wall(-11, -9, HX, -9, F1, C1, EXT, (T, P), lm=(0.5, 1), lod='-', tile=1.5, openings=[dict(at=-8.6, w=2.0, sill=0.9, head=2.6, kind='glass', panes=2)])
    v.wall(HX, -9, 2.5, -9, F1, C1, EXT, (P, P), lm=(0.5, 1), lod='-', openings=[dict(at=-4.8, w=5.6, sill=0.9, head=2.6, kind='glass', panes=4)])
    v.wall(2.5, -9, 11, -9, F1, C1, EXT, (P, 'bath_tile'), lm=(0.5, 1), lod='-', openings=[
        dict(at=3.2, w=1.4, sill=1.6, head=2.4, kind='glass', panes=1), dict(at=7.4, w=2.0, sill=1.6, head=2.4, kind='glass', panes=2)])
    v.wall(-11, -9, -11, -2, F1, C1, EXT, (S, P), lm=(0.5, 1), lod='-', openings=[dict(at=-6.6, w=3.4, sill=0.3, head=3.0, kind='glass', panes=2)])
    v.wall(-11, -2, -11, 4, F1, C1, EXT, (S, P), lm=(0.5, 1), lod='-', openings=[dict(at=-0.4, w=3.0, sill=0.9, head=2.6, kind='glass', panes=2)])
    v.wall(11, -9, 11, -2, F1, C1, EXT, ('marble_beige', S), lm=(1, 0.5), lod='+', openings=[dict(at=-6.6, w=2.2, sill=1.5, head=2.5, kind='glass', panes=2)])
    v.wall(11, -2, 11, 4, F1, C1, EXT, (P, S), lm=(1, 0.5), lod='+', openings=[dict(at=-0.4, w=3.0, sill=0.9, head=2.6, kind='glass', panes=2)])
    v.wall(-11, 4, -4, 4, F1, C1, EXT, (P, P), lm=(1, 0.5), openings=[dict(at=-10.5, w=6.0, head=2.8, kind='slider', panels=4, slide={1: -1, 2: 1})])
    v.wall(-4, 4, 3.5, 4, F1, C1, EXT, (P, P), lm=(1, 0.5), openings=[dict(at=-3.4, w=6.3, head=2.8, kind='slider', panels=4, slide={1: -1, 2: 1})])
    v.wall(3.5, 4, 11, 4, F1, C1, EXT, (P, P), lm=(1, 0.5), openings=[dict(at=4.1, w=6.3, head=2.8, kind='slider', panels=4, slide={1: -1, 2: 1})])
    v.wall(-11, -2, -4, -2, F1, C1, INT, (P, P), openings=[dict(at=-7.6, w=0.9, head=2.3, kind='door', mat='walnut', hinge='a', swing=1, label='卧室门')])
    v.wall(-4, -2, 3.5, -2, F1, C1, INT, (P, P), openings=[dict(at=-1.6, w=0.9, head=2.3, kind='door', mat='walnut', hinge='a', swing=1, label='卧室门')])
    v.wall(3.5, -2, 5.5, -2, F1, C1, INT, (P, P), openings=[dict(at=4.0, w=0.9, head=2.3, kind='door', mat='walnut', hinge='b', swing=1, label='卧室门')])
    v.wall(5.5, -2, 11, -2, F1, C1, INT, ('marble_beige', P), openings=[dict(at=8.2, w=0.9, head=2.3, kind='door', mat='walnut', hinge='a', swing=-1, label='浴室门')])
    v.wall(-4, -2, -4, 4, F1, C1, INT, (P, P))
    v.wall(3.5, -2, 3.5, 4, F1, C1, INT, (P, P))
    v.wall(5.5, -9, 5.5, -2, F1, C1, INT, (P, 'marble_beige'))
    v.wall(2.5, -9, 2.5, -5, F1, C1, INT, (P, 'bath_tile'), openings=[dict(at=-7.6, w=0.85, head=2.3, kind='door', mat='walnut', hinge='a', swing=1, label='浴室门')])
    v.wall(2.5, -5, 5.5, -5, F1, C1, INT, ('bath_tile', P))

    # ------------------------------------------------------------ second floor
    well2 = (-10.92, -7.5, -8.1, -2.1)
    v.slab(-11, -9, 11, 4, F2, 0.3, 'wood_floor', 'ceiling', edge=P, holes=[well2])
    v.slab(-11.15, 4.0, 11.15, 7.2, F2, 0.22, 'deck', T, edge='bronze', lm_top=0.7, lod='side')
    v.balustrade(-11.1, 7.12, 11.1, 7.12, F2)
    v.balustrade(-11.08, 4.15, -11.08, 7.1, F2)
    v.balustrade(11.08, 4.15, 11.08, 7.1, F2)
    v.balustrade(-8.08, -7.5, -8.08, -2.1, F2)
    v.balustrade(-10.92, -7.52, -8.1, -7.52, F2)
    v.balustrade(-10.92, -2.08, -9.46, -2.08, F2)
    v.finish(6.08, -8.85, 10.85, -2.08, F2 + 0.012, 'marble_beige')           # master bath
    v.wall(-11, -9, 1, -9, F2, C2, EXT, (T, P), lm=(0.5, 1), lod='-', tile=1.5, openings=[
        dict(at=-9.6, w=2.4, sill=0.9, head=2.6, kind='glass', panes=2), dict(at=-5.2, w=5.4, sill=0.9, head=2.6, kind='glass', panes=4)])
    v.wall(1, -9, 11, -9, F2, C2, EXT, (P, P), lm=(0.5, 1), lod='-', openings=[dict(at=7.0, w=3.0, sill=1.4, head=2.5, kind='glass', panes=2)])
    v.wall(-11, -9, -11, -2, F2, C2, EXT, (S, P), lm=(0.5, 1), lod='-', openings=[dict(at=-6.6, w=3.4, sill=0.3, head=3.0, kind='glass', panes=2)])
    v.wall(-11, -2, -11, 4, F2, C2, EXT, (S, P), lm=(0.5, 1), lod='-', openings=[dict(at=-1.2, w=4.4, head=2.95, kind='glass', panes=3)])
    v.wall(11, -9, 11, -2, F2, C2, EXT, ('marble_beige', S), lm=(1, 0.5), lod='+', openings=[dict(at=-7.0, w=3.0, sill=1.1, head=2.6, kind='glass', panes=2)])
    v.wall(11, -2, 11, 4, F2, C2, EXT, (P, S), lm=(1, 0.5), lod='+', openings=[dict(at=-0.4, w=3.0, sill=0.9, head=2.6, kind='glass', panes=2)])
    v.wall(-11, 4, 1, 4, F2, C2, EXT, (P, P), lm=(1, 0.5), openings=[
        dict(at=-10.6, w=5.4, head=2.95, kind='slider', panels=4, slide={1: -1, 2: 1}),
        dict(at=-4.8, w=5.4, head=2.95, kind='slider', panels=4, slide={1: -1, 2: 1}),
    ])
    v.wall(1, 4, 11, 4, F2, C2, EXT, (P, P), lm=(1, 0.5), openings=[dict(at=1.8, w=8.4, head=2.95, kind='slider', panels=4, slide={1: -1, 2: 1})])
    v.wall(1, -9, 1, 4, F2, C2, INT, (S, P), openings=[dict(at=-0.2, w=1.0, head=2.3, kind='door', mat='walnut', hinge='a', swing=1, label='主卧门')])
    v.wall(1, -2, 11, -2, F2, C2, INT, (P, P), openings=[
        dict(at=2.4, w=0.9, head=2.3, kind='door', mat='walnut', hinge='a', swing=-1, label='衣帽间门'),
        dict(at=8.0, w=0.9, head=2.3, kind='door', mat='walnut', hinge='a', swing=-1, label='浴室门'),
    ])
    v.wall(6, -9, 6, -2, F2, C2, INT, (P, 'marble_beige'))

    # string courses over the floor edges, dressed corners
    for F in (F1, F2):
        v.band(-11.17, -9, 11.17, -9, F - 0.32, F + 0.05, -1)
        v.band(-11, -9.17, -11, 3.99, F - 0.32, F + 0.05, -1)
        v.band(11, -9.17, 11, 3.99, F - 0.32, F + 0.05, 1)
    for (y0, y1) in ((F0 - 0.34, F1 - 0.32), (F1 + 0.05, F2 - 0.32), (F2 + 0.05, C2)):
        v.quoin(-11, -9, y0, y1, -1, -1)
        v.quoin(11, -9, y0, y1, 1, -1)

    # ------------------------------------------------------------ stairs: two flights side by side in a hall open to the roof
    v.stair(-10.84, -9.6, -2.2, -7.4, F0, F1, 20, axis='z', open_sides=('+',))
    v.stair(-9.4, -8.16, -7.4, -2.2, F1, F2, 20, axis='z', open_sides=('-', '+'))

    # ------------------------------------------------------------ roof, slim columns carrying the terraces
    v.slab(-12.6, -10.4, 12.6, 8.6, RF, 0.3, 'roof', T, edge='bronze', lm_top=0.12, lm_bottom=0.7, lod='side')
    v.slab(-11.6, -9.6, 11.6, 7.6, RF + 0.1, 0.1, 'concrete', None, edge='plaster_dark', lm_top=0.1, collide=False)
    for x in (-11.0, -3.7, 3.7, 11.0):
        v.column(x, 6.1, F0, F2 - 0.22, 0.16, 'bronze')
        v.column(x, 6.95, F2, C2, 0.14, 'bronze')
    for k in range(19):
        x = -11.7 + k * 1.3
        v.trim.box(x - 0.05, C2 - 0.2, 4.16, x + 0.05, C2, 8.5, 'teak', skip='U')

    # far-away stand-ins
    for (y0, y1) in ((F0, C0), (F1, C1), (F2, C2)):
        v.lod.box(-10.8, y0, 3.9, 10.8, y1, 4.0, 'glass')
    v.lod.box(pool[0], F0 - 0.3, pool[1], pool[2], F0 - 0.06, pool[3], 'pool_tile')
