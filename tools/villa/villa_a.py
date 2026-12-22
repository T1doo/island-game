"""Villa A, 「湾景别墅」: tropical-modern beach house, two storeys, 28 x 16 m, pool terrace towards the sea (+z).

Ground floor: double-height living room, dining + open kitchen, entrance hall with the stair, study, pantry, guest suite.
First floor: gallery lounge over the living room, three bedrooms, master suite with bath and dressing room, sea balcony.
"""
from arch import Villa

F0, F1, RF = 0.0, 3.6, 7.2          # floor levels and roof top
C0, C1, C2 = 3.3, 6.9, 7.5           # ceiling heights (underside of the slabs); C2 is the living room
EXT, INT = 0.3, 0.16
PAD = -0.5                           # natural ground under the house
PROBE_BOUNDS = (-18.0, -0.6, -13.0, 18.0, 8.4, 24.0)      # light probes cover house and terrace


def build():
    v = Villa('a')
    shell(v)
    import villa_a_rooms
    villa_a_rooms.furnish(v)
    # the rooms, as rectangles (x0, z0, x1, z1): while the player is in one by day, the lamps come on low
    v.col.extra['indoor'] = [[-14, -9, 14, 7], [-14, 7, -2, 9]]
    return v


def shell(v):
    S = 'stone'
    P = 'plaster'
    T = 'slat'
    # ------------------------------------------------------------ plinth, terrace, pool
    v.slab(-14.15, -9.15, 14.15, 7.0, F0, 0.3, 'floor_stone', 'concrete', edge='stone', lm_bottom=0, skip='D')
    v.slab(-14.15, 7.0, -1.85, 9.0, F0, 0.3, 'floor_stone', 'concrete', edge='stone', lm_bottom=0, skip='D')      # living room bay
    # terrace wraps the pool; a timber deck lies on its east part
    pool = (-12.0, 13.5, 2.0, 20.5)
    v.slab(-17.0, 7.0, 17.0, 23.5, F0, 0.3, 'floor_stone', 'concrete', edge='travertine', holes=[pool, (-14.15, 6.9, -1.85, 9.0)], lm_top=0.8, lm_bottom=0, skip='D', lod='top')
    v.pool(*pool, top=F0, depth=1.5, level=-0.12, steps='W')
    v.finish(4.6, 10.6, 16.2, 22.4, F0 + 0.02, 'deck', t=0.03, lm=0.8)
    # skirt walls down into the ground all round (the site slopes)
    for (a, c, b, d) in ((-17.0, 23.2, 17.0, 23.5), (-17.0, 7.0, -16.7, 23.5), (16.7, 7.0, 17.0, 23.5), (-17.0, 7.0, -14.15, 7.3), (14.15, 7.0, 17.0, 7.3),
                         (-14.15, -9.15, 14.15, -8.85), (-14.15, -9.15, -13.85, 7.0), (13.85, -9.15, 14.15, 7.0)):
        v.block(a, -3.0, c, b, F0 - 0.3, d, S, skip='UD', lm=0.4, lod=True)
    # garden steps from the terrace down to the lawn (south, towards the beach) and on the east side
    for k in range(3):
        v.block(5.5, -3.0, 23.5 + k * 0.4, 10.5, F0 - 0.167 * (k + 1), 23.9 + k * 0.4, 'travertine', skip='D', lm=0.5)
        v.block(17.0 + k * 0.4, -3.0, 12.0, 17.4 + k * 0.4, F0 - 0.167 * (k + 1), 16.0, 'travertine', skip='D', lm=0.5)
    # stone planters at the terrace corners and between pool and deck
    for (a, c, b, d) in ((-16.6, 10.6, -14.8, 13.4), (-16.6, 20.8, -13.0, 23.1), (12.6, 22.5, 16.6, 23.1), (2.9, 13.5, 3.7, 20.5), (-16.6, 7.4, -14.5, 8.2)):
        v.block(a, F0, c, b, F0 + 0.55, d, S, skip='D', lm=0.5, mats={'U': 'soil'})
        v.planting(a, c, b, d, F0 + 0.55)

    # pergola over the deck
    for x in (5.0, 10.4, 15.8):
        for z in (11.0, 16.5, 22.0):
            v.trim.box(x - 0.08, F0, z - 0.08, x + 0.08, 2.9, z + 0.08, 'teak')
            v.col.box(x - 0.1, F0, z - 0.1, x + 0.1, 2.9, z + 0.1)
    for z in (11.0, 16.5, 22.0):
        v.trim.box(4.7, 2.9, z - 0.07, 16.1, 3.12, z + 0.07, 'teak', rot=False)
    for k in range(33):
        x = 4.9 + k * 0.34
        v.trim.box(x - 0.03, 3.12, 10.6, x + 0.03, 3.26, 22.4, 'teak', skip='D')

    # ------------------------------------------------------------ entrance porch (north)
    v.slab(-7.6, -11.4, -1.2, -9.15, F0, 0.3, 'travertine', 'concrete', edge='travertine', lm_bottom=0, skip='D')
    for k in range(3):
        v.block(-6.8, -3.0, -11.4 - (k + 1) * 0.38, -2.0, F0 - 0.167 * (k + 1), -11.4 - k * 0.38, 'travertine', skip='D', lm=0.5)
    v.slab(-8.4, -12.2, -0.4, -9.15, 3.2, 0.16, 'concrete', T, edge='bronze', lm_top=0.15, collide=False)
    for x in (-8.1, -0.7):
        v.column(x, -11.9, -1.0, 3.04, 0.14, 'bronze')
    for (a, b) in ((-8.3, -7.9), (-0.9, -0.5)):          # slatted timber screens flanking the door
        v.block(a, F0 - 0.3, -11.2, b, 3.04, -9.3, T, skip='UD', lm=0.4, rot=True)

    # ------------------------------------------------------------ ground floor, exterior walls
    # north: timber-clad around the entrance
    v.wall(-14, -9, -8, -9, F0, C0, EXT, (P, P), lm=(0.5, 1), lod='-', openings=[dict(at=-13.0, w=4.0, sill=0.9, head=2.6, kind='glass', panes=3)])
    v.wall(-8, -9, -2, -9, F0, C0, EXT, (T, P), lm=(0.5, 1), lod='-', tile=1.5, openings=[
        dict(at=-5.4, w=1.6, head=2.7, kind='door', mat='teak', style='slats', hinge='b', swing=1, label='大门', angle=1.45),
        dict(at=-3.8, w=1.0, head=2.7, kind='glass', panes=1),
    ])
    v.wall(-2, -9, 14, -9, F0, C0, EXT, (P, P), lm=(0.5, 1), lod='-', openings=[
        dict(at=-1.0, w=7.0, sill=1.15, head=2.1, kind='glass', panes=5),
        dict(at=8.0, w=1.2, sill=1.5, head=2.4, kind='glass', panes=1),
        dict(at=11.0, w=2.0, sill=1.6, head=2.4, kind='glass', panes=2),
    ])
    # south: the living room is a double-height glass bay between two stone fin walls
    v.wall(-14, -1, -14, 10.4, F0, C2, 0.4, (S, S), lm=(0.5, 1), lod='-', open_top=True)
    v.wall(-2, 7.0, -2, 10.4, F0, C2, 0.3, (S, S), lm=(1, 0.6), lod='+', open_top=True)
    v.column(-8, 9, F0, C2, 0.22, 'bronze')
    v.wall(-13.8, 9, -8.11, 9, F0, C0, 0.16, (P, P), openings=[dict(at=-13.8, w=5.69, head=C0, kind='slider', panels=4, slide={1: -1, 2: 1})])
    v.wall(-7.89, 9, -2.15, 9, F0, C0, 0.16, (P, P), openings=[dict(at=-7.89, w=5.74, head=C0, kind='glass', panes=4)])
    v.wall(-13.8, 9, -8.11, 9, C0, C2, 0.16, (P, P), openings=[dict(at=-13.8, w=5.69, head=C2 - C0, kind='glass', panes=4)])
    v.wall(-7.89, 9, -2.15, 9, C0, C2, 0.16, (P, P), openings=[dict(at=-7.89, w=5.74, head=C2 - C0, kind='glass', panes=4)])
    v.wall(-1.85, 7, 11.9, 7, F0, C0, EXT, (P, P), lm=(1, 0.5), openings=[
        dict(at=-1.85, w=8.7, head=2.95, kind='slider', panels=4, slide={1: -1, 2: 1}),
        dict(at=7.5, w=4.2, head=2.95, kind='slider', panels=2, slide={0: 1}),
    ])
    v.wall(11.9, 7, 14.15, 7, F0, C0, EXT, (P, S), lm=(1, 0.5))
    # west
    v.wall(-14, -9, -14, -1, F0, C0, EXT, (P, P), lm=(0.5, 1), lod='-', openings=[dict(at=-7.0, w=4.0, sill=0.9, head=2.6, kind='glass', panes=3)])
    # east: stone bookend that runs out past the balcony
    v.wall(14, -9, 14, 7, F0, C0, EXT, (P, S), lm=(1, 0.5), lod='+', openings=[dict(at=1.0, w=4.0, sill=0.7, head=2.6, kind='glass', panes=3)])
    v.wall(14, 7.15, 14, 9.7, F0, C1, EXT, (S, S), lm=(0.7, 0.5), lod='+', open_top=True)

    # ------------------------------------------------------------ ground floor, interior walls
    v.wall(-14, -1, -8, -1, F0, C2, INT, (P, P), openings=[dict(at=-12.2, w=1.0, head=2.3, kind='door', mat='walnut', hinge='a', swing=-1, label='书房门')])
    v.wall(-8, -9, -8, -1, F0, C0, INT, (P, T), tile=1.5)
    v.wall(-8, -1, -6.4, -1, F0, C0, INT, (P, P))
    v.wall(-2, -9, -2, -1, F0, C0, INT, (P, P))
    v.column(-2, -1, F0, C0, 0.3, P)
    v.wall(7, -9, 7, 7, F0, C0, INT, (P, P), openings=[
        dict(at=-6.0, w=0.9, head=2.3, kind='door', mat='walnut', hinge='a', swing=1, label='储藏间门'),
        dict(at=1.6, w=1.0, head=2.3, kind='door', mat='walnut', hinge='b', swing=1, label='客房门'),
    ])
    v.wall(7, -1, 14, -1, F0, C0, INT, (P, P), openings=[dict(at=11.4, w=0.9, head=2.3, kind='door', mat='walnut', hinge='a', swing=-1, label='浴室门')])
    v.wall(10, -9, 10, -1, F0, C0, INT, (P, 'bath_tile'))
    # room floor finishes over the stone slab
    v.finish(-13.85, -8.85, -8.08, -1.08, F0 + 0.012, 'wood_floor')         # study
    v.finish(7.08, -0.92, 13.85, 6.85, F0 + 0.012, 'wood_floor')            # guest bedroom
    v.finish(10.08, -8.85, 13.85, -1.08, F0 + 0.012, 'terrazzo')            # guest bath

    # ------------------------------------------------------------ first floor slab
    void = (-14.3, -1.0, -2.0, 9.2)
    well = (-7.92, -7.4, -6.5, -1.9)
    v.slab(-14, -9, 14, 7, F1, 0.3, 'wood_floor', 'ceiling', edge=P, holes=[void, well])
    v.finish(-13.85, -8.85, -11.08, -6.08, F1 + 0.012, 'terrazzo')          # bedroom 2 bath
    v.finish(5.08, -8.85, 7.92, -2.58, F1 + 0.012, 'terrazzo')              # bedroom 3 bath
    v.finish(8.08, -0.92, 13.85, 6.85, F1 + 0.012, 'marble_beige')          # master bath
    # sea balcony over the dining terrace
    v.slab(-1.85, 7.0, 13.85, 9.7, F1, 0.22, 'deck', T, edge='bronze', lm_top=0.7, lod='side')
    v.balustrade(-1.8, 9.62, 13.85, 9.62, F1)
    # timber fins screening the master bath
    for k in range(24):
        x = 8.5 + k * 0.22
        v.trim.box(x - 0.025, F1 - 0.22, 9.72, x + 0.025, C1, 9.84, 'teak', skip='D')

    # ------------------------------------------------------------ stair
    v.stair(-7.9, -6.55, -2.0, -7.4, F0, F1, 20, axis='z', open_sides=('+',))
    v.balustrade(-6.5, -7.4, -6.5, -1.9, F1)
    v.balustrade(-7.92, -1.9, -6.5, -1.9, F1)
    v.balustrade(-7.92, -0.95, -2.15, -0.95, F1)                             # gallery edge over the living room

    # ------------------------------------------------------------ first floor, exterior walls
    v.wall(-14, -9, -8, -9, F1, C1, EXT, (P, P), lm=(0.5, 1), lod='-', openings=[dict(at=-10.6, w=2.2, sill=0.9, head=2.5, kind='glass', panes=2)])
    v.wall(-8, -9, -2, -9, F1, C1, EXT, (T, P), lm=(0.5, 1), lod='-', tile=1.5, openings=[
        dict(at=-7.7, w=0.9, sill=0.3, head=3.0, kind='glass', panes=1),
        dict(at=-5.6, w=3.0, sill=0.9, head=2.5, kind='glass', panes=2),
    ])
    v.wall(-2, -9, 14, -9, F1, C1, EXT, (P, P), lm=(0.5, 1), lod='-', openings=[
        dict(at=-0.5, w=4.0, sill=0.9, head=2.5, kind='glass', panes=3),
        dict(at=5.6, w=1.6, sill=1.6, head=2.4, kind='glass', panes=1),
        dict(at=10.0, w=2.0, sill=1.6, head=2.4, kind='glass', panes=2),
    ])
    v.block(-8.0, C0, -9.19, -2.0, F1, -9.15, T, skip='UDS', lm=0.3, collide=False, tile=1.5)      # cladding carries across the floor edge
    v.wall(-1.85, 7, 14.15, 7, F1, C1, EXT, (P, P), lm=(1, 0.5), openings=[
        dict(at=-1.5, w=9.0, head=2.8, kind='slider', panels=4, slide={1: -1, 2: 1}),
        dict(at=8.5, w=5.0, head=2.8, kind='glass', panes=3),
    ])
    v.wall(-14, -9, -14, -1, F1, C1, EXT, (P, P), lm=(0.5, 1), lod='-', openings=[dict(at=-5.5, w=3.5, sill=0.9, head=2.5, kind='glass', panes=3)])
    v.wall(14, -9, 14, 7, F1, C1, EXT, (P, S), lm=(1, 0.5), lod='+', openings=[dict(at=1.0, w=3.0, sill=1.2, head=2.5, kind='glass', panes=2)])

    # string courses over the floor edge, dressed corners
    for (a, b) in ((-14.17, -8.0), (-2.0, 14.17)):
        v.band(a, -9, b, -9, C0 - 0.02, F1 + 0.05, -1)
    v.band(-14, -9.17, -14, -1.2, C0 - 0.02, F1 + 0.05, -1)
    v.band(14, -9.17, 14, 7.15, C0 - 0.02, F1 + 0.05, 1)
    for (y0, y1) in ((F0 - 0.34, C0 - 0.02), (F1 + 0.05, C1)):
        v.quoin(-14, -9, y0, y1, -1, -1)
        v.quoin(14, -9, y0, y1, 1, -1)

    # ------------------------------------------------------------ first floor, interior walls
    v.wall(-8, -9, -8, -1, F1, C1, INT, (P, T), tile=1.5, openings=[dict(at=-8.7, w=0.9, head=2.3, kind='door', mat='walnut', hinge='b', swing=-1, label='卧室门')])
    v.wall(-11, -9, -11, -6, F1, C1, INT, ('bath_tile', P))
    v.wall(-14, -6, -11, -6, F1, C1, INT, ('bath_tile', P), openings=[dict(at=-12.9, w=0.85, head=2.3, kind='door', mat='walnut', hinge='a', swing=1, label='浴室门')])
    v.wall(-2, -9, -2, -2.5, F1, C1, INT, (P, P))
    v.wall(-2, -1, -2, 7, F1, C2, INT, (S, P))                                # stone on the living-room side
    v.wall(-2, -2.5, 8, -2.5, F1, C1, INT, (P, P), openings=[dict(at=2.0, w=0.9, head=2.3, kind='door', mat='walnut', hinge='a', swing=-1, label='卧室门')])
    v.wall(-2, -1, 14, -1, F1, C1, INT, (P, P), openings=[
        dict(at=0.4, w=1.0, head=2.3, kind='door', mat='walnut', hinge='a', swing=1, label='主卧门'),
        dict(at=10.5, w=0.9, head=2.3, kind='door', mat='walnut', hinge='b', swing=-1, label='衣帽间门'),
    ])
    v.wall(5, -9, 5, -2.5, F1, C1, INT, (P, 'bath_tile'), openings=[dict(at=-4.6, w=0.85, head=2.3, kind='door', mat='walnut', hinge='a', swing=-1, label='浴室门')])
    v.wall(8, -9, 8, -1, F1, C1, INT, (P, P), openings=[dict(at=-2.35, w=1.2, head=2.3, kind='open')])
    v.wall(8, -1, 8, 7, F1, C1, INT, (P, 'marble_beige'), openings=[dict(at=-0.4, w=1.0, head=2.3, kind='door', mat='walnut', hinge='a', swing=1, label='浴室门')])
    # clerestory between the main roof and the higher living-room roof
    v.wall(-8, -1, -2, -1, C1, C2, 0.16, (P, P), openings=[dict(at=-7.9, w=5.8, head=C2 - C1, kind='glass', panes=4)])

    # ------------------------------------------------------------ roofs
    # main roof: an L around the living room, deep eaves over the balcony
    v.slab(-15.4, -10.5, 15.5, 10.6, RF, 0.3, 'roof', T, edge='bronze', holes=[(-16, -0.92, -2.08, 11)], lm_top=0.12, lm_bottom=0.7, lod='side')
    v.slab(-14.5, -9.6, 14.6, 8.0, RF + 0.1, 0.1, 'concrete', None, edge='plaster_dark', holes=[(-16, -1.6, -1.2, 11)], lm_top=0.1, collide=False)
    # living-room roof floats 0.6 m higher and reaches out over the terrace
    v.slab(-15.8, -1.9, -0.9, 12.2, C2 + 0.3, 0.3, 'roof', T, edge='bronze', lm_top=0.12, lm_bottom=0.7, lod='side')
    # timber rafters under the eaves
    for k in range(13):
        x = -1.2 + k * 1.3
        v.trim.box(x - 0.05, C1 - 0.2, 7.16, x + 0.05, C1, 10.5, 'teak', skip='U')
    for k in range(10):
        x = -13.4 + k * 1.25
        v.trim.box(x - 0.05, C2 - 0.2, 9.1, x + 0.05, C2, 12.1, 'teak', skip='U')

    # far-away stand-in for the glazing and the pool
    v.lod.box(-13.8, F0, 8.9, -2.15, C2, 9.0, 'glass')
    v.lod.box(-1.85, F0, 6.9, 14, C0, 7.0, 'glass')
    v.lod.box(-1.85, F1, 6.9, 14, C1, 7.0, 'glass')
    v.lod.box(pool[0], F0 - 0.3, pool[1], pool[2], F0 - 0.12, pool[3], 'pool_tile')
