"""Villa A, 「湾景别墅」: tropical resort house of three storeys, 28 x 16 m, pool terrace towards the sea (+z).
Deep hipped roofs of cedar shingles; the living room rises into the timbers of the largest one.

Ground floor: double-height living room, dining + open kitchen, entrance hall with the stair, study, pantry, guest suite.
First floor: gallery lounge over the living room, three bedrooms, master suite with bath and dressing room, sea balcony.
Second floor: sky lounge with bar and billiards, tea room; roof garden with a hot tub over the master suite.
"""
from arch import Villa

F0, F1, F2 = 0.0, 3.6, 7.2          # floor levels
C0, C1, C2, C3 = 3.3, 6.9, 7.5, 10.4  # ceilings (underside of the slabs); C2 is where the living room's walls meet its roof
PITCH, RIDGE = 0.42, 10.02           # the great roof: fall per metre, underside at the ridge (over x = -8)
EXT, INT = 0.3, 0.16
PAD = -0.5                           # natural ground under the house
PROBE_BOUNDS = (-18.0, -0.6, -13.0, 18.0, 12.8, 24.0)      # light probes cover house and terrace


def build():
    v = Villa('a')
    shell(v)
    roofs(v)
    pavilion(v)
    import villa_a_rooms
    villa_a_rooms.furnish(v)
    # the rooms, as rectangles (x0, z0, x1, z1): while the player is in one by day, the lamps come on low
    v.col.extra['indoor'] = [[-14, -9, 14, 7, F0 - 0.5, F2 - 0.5], [-14, 7, -2, 9], [-8, -9, 10, -1, F2 - 0.5, 13], [-14, -1, -2, 7]]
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

    # a timber pavilion over the dining end of the deck, open on all sides; the fire pit beyond it stays under the sky
    xs, zs = (5.2, 10.4, 15.6), (11.2, 16.4)
    for x in xs:
        for z in zs:
            v.trim.box(x - 0.1, F0 + 0.02, z - 0.1, x + 0.1, 2.75, z + 0.1, 'teak')
            v.trim.box(x - 0.16, F0 + 0.02, z - 0.16, x + 0.16, F0 + 0.34, z + 0.16, 'travertine')
            v.col.box(x - 0.13, F0, z - 0.13, x + 0.13, 2.9, z + 0.13)
            for (dx, dz) in ((1, 0), (-1, 0), (0, 1), (0, -1)):                         # braces
                if xs[0] <= x + dx * 2 <= xs[-1] and zs[0] <= z + dz * 2 <= zs[-1]:
                    v.beam((x, 2.1, z), (x + dx * 0.62, 2.72, z + dz * 0.62), 0.07, 0.09, 'teak')
    for z in zs:
        v.trim.box(xs[0] - 0.35, 2.72, z - 0.08, xs[-1] + 0.35, 2.94, z + 0.08, 'teak')
    for x in xs:
        v.trim.box(x - 0.08, 2.72, zs[0] - 0.35, x + 0.08, 2.94, zs[-1] + 0.35, 'teak')
    v.hip_roof(xs[0] - 1.0, zs[0] - 1.0, xs[-1] + 1.0, zs[-1] + 1.0, 2.62, pitch=0.5, rafters=0.62, seed=40, lm=0.35)

    # ------------------------------------------------------------ entrance porch (north)
    v.slab(-7.6, -11.4, -1.2, -9.15, F0, 0.3, 'travertine', 'concrete', edge='travertine', lm_bottom=0, skip='D')
    for k in range(3):
        v.block(-6.8, -3.0, -11.4 - (k + 1) * 0.38, -2.0, F0 - 0.167 * (k + 1), -11.4 - k * 0.38, 'travertine', skip='D', lm=0.5)
    for x in (-7.9, -0.9):
        v.trim.box(x - 0.12, -1.0, -11.62, x + 0.12, 2.62, -11.38, 'teak')
        v.trim.box(x - 0.19, -1.0, -11.69, x + 0.19, F0 + 0.4, -11.31, 'travertine')
        v.col.box(x - 0.15, -1.0, -11.65, x + 0.15, 2.7, -11.35)
        v.trim.box(x - 0.08, 2.56, -11.9, x + 0.08, 2.76, -9.15, 'teak')
        v.beam((x, 2.0, -11.5), (x, 2.58, -10.9), 0.07, 0.09, 'teak')
    v.trim.box(-8.3, 2.56, -11.58, -0.5, 2.78, -11.42, 'teak')
    porch(v)
    linings(v)
    # still water on both sides of the door
    for (a, b) in ((-13.2, -8.6), (-0.2, 5.6)):
        v.block(a, -3.0, -11.3, b, F0 - 0.02, -9.7, S, skip='D', lm=0.5, mats={'U': 'black'})
        v.trim.box(a + 0.16, F0 - 0.02, -11.14, b - 0.16, F0 + 0.1, -9.86, 'water_still', skip='D')
        for (p, q, r, t) in ((a - 0.03, -11.33, b + 0.03, -11.14), (a - 0.03, -9.86, b + 0.03, -9.67), (a - 0.03, -11.14, a + 0.16, -9.86), (b - 0.16, -11.14, b + 0.03, -9.86)):
            v.trim.box(p, F0 - 0.05, q, r, F0 + 0.14, t, 'travertine')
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
    v.wall(-14, -1, -14, 10.4, F0, C2, 0.4, (S, S), lm=(0.5, 1), lod='-', open_top=True, skirt=False)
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
    v.stair(-6.42, -5.16, -7.4, -2.4, F1, F2, 20, axis='z', open_sides=('-', '+'))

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
    v.wall(-2, -1, -2, 7, F1, C1, INT, (S, P))
    v.block(-2.15, C1, -1.0, -1.85, C2, 7.15, S, skip='D', lm=0.6)                                # stone on the living-room side
    v.wall(-2, -2.5, 8, -2.5, F1, C1, INT, (P, P), openings=[dict(at=2.0, w=0.9, head=2.3, kind='door', mat='walnut', hinge='a', swing=-1, label='卧室门')])
    v.wall(-2, -1, 14, -1, F1, C1, INT, (P, P), openings=[
        dict(at=0.4, w=1.0, head=2.3, kind='door', mat='walnut', hinge='a', swing=1, label='主卧门'),
        dict(at=10.5, w=0.9, head=2.3, kind='door', mat='walnut', hinge='b', swing=-1, label='衣帽间门'),
    ])
    v.wall(5, -9, 5, -2.5, F1, C1, INT, (P, 'bath_tile'), openings=[dict(at=-4.6, w=0.85, head=2.3, kind='door', mat='walnut', hinge='a', swing=-1, label='浴室门')])
    v.wall(8, -9, 8, -1, F1, C1, INT, (P, P), openings=[dict(at=-2.35, w=1.2, head=2.3, kind='open')])
    v.wall(8, -1, 8, 7, F1, C1, INT, (P, 'marble_beige'), openings=[dict(at=-0.4, w=1.0, head=2.3, kind='door', mat='walnut', hinge='a', swing=1, label='浴室门')])

    # far-away stand-in for the glazing and the pool
    v.lod.box(-13.8, F0, 8.9, -2.15, C2, 9.0, 'glass')
    v.lod.box(-1.85, F0, 6.9, 14, C0, 7.0, 'glass')
    v.lod.box(-1.85, F1, 6.9, 14, C1, 7.0, 'glass')
    v.lod.box(pool[0], F0 - 0.3, pool[1], pool[2], F0 - 0.12, pool[3], 'pool_tile')
    v.lod.box(-1.85, F2, -1.1, 9.9, C3, -1.0, 'glass')


def linings(v):
    """Joinery on the walls: fluted panels, bed walls, beams under the dining room's ceiling, splashback."""
    v.panelling(-11.05, -0.92, -8.1, -0.92, F0, C0, 1)                                    # living room, behind the big picture
    v.panelling(6.92, 2.75, 6.92, 6.8, F0, C0, -1)                                        # dining room, behind the sideboard
    v.panelling(-1.92, -8.8, -1.92, -6.7, F0, C0, 1, mat='oak')                           # kitchen side
    v.panelling(1.7, -0.92, 7.9, -0.92, F1, F1 + 2.65, 1, mat='oak')                      # master bed wall
    v.panelling(7.1, -0.92, 11.3, -0.92, F0, F0 + 1.35, 1, mat='oak', kind='frame')       # guest bed wall
    v.panelling(-12.6, -1.08, -8.1, -1.08, F1, F1 + 1.35, -1, mat='walnut', kind='frame')  # west bedroom
    v.panelling(-1.92, -8.8, -1.92, -2.6, F1, F1 + 1.35, 1, mat='oak', kind='frame')      # twin bedroom
    for x in (-1.3, 0.1, 1.5, 3.5, 4.9, 6.3):
        v.trim.box(x - 0.08, C0 - 0.17, -0.7, x + 0.08, C0, 6.84, 'teak', skip='U')
    v.trim.box(-1.8, C0 - 0.2, -0.86, 6.9, C0, -0.7, 'teak', skip='U')
    v.trim.box(-1.84, F0 + 0.92, -8.85, 6.9, F0 + 1.12, -8.835, 'marble', skip='N')


def porch(v):
    """Gable over the front door: two shingled planes and a slatted pediment."""
    x0, x1, z0, z1, y, k = -8.9, 0.1, -12.3, -9.15, 2.7, 0.3
    m, h = (x0 + x1) / 2, (x1 - x0) / 2
    v.slope((x0, y, z1), (x0, y, z0), (1, 0), k, run=h, rafters=0.6, seed=71, lm=0.3)
    v.slope((x1, y, z0), (x1, y, z1), (-1, 0), k, run=h, rafters=0.6, seed=72, lm=0.3)
    v.ridge((m, y + h * k, z0 - 0.03), (m, y + h * k, z1))
    for x in (x0, x1):
        v.fascia((x, y, z0), (x, y, z1))
        v.fascia((x, y, z0), (m, y + h * k, z0))
    for j in range(17):                                         # pediment of upright slats
        x = m + (j - 8) * 0.42
        top = y + (h - abs(x - m)) * k - 0.05
        if top > y + 0.12:
            v.trim.box(x - 0.05, y + 0.02, -11.53, x + 0.05, top, -11.47, 'teak')


def roofs(v):
    """The great roof: one sweep of shingles over the living room and the west wing, against the wall of the top storey."""
    k, xr = PITCH, -8.0
    XW, XE, ZN, ZS = -15.7, -1.72, -10.5, 12.3                    # eaves west, east (against the roof garden), north, south
    we = xr - XW                                                 # run of the west slope, equal to the south and north ones
    ye = RIDGE - k * we
    xa = -8.15                                                   # wall of the top storey
    zs, zn = ZS - we, ZN + we                                     # where the hips reach the ridge height
    kw = dict(rafters=0.95, lm=0.8)
    # west: from the north hip to the south hip
    v.slope((XW, ye, ZN), (XW, ye, ZS), (1, 0), k, [(0, 0), (ZS - ZN, 0), (zs - ZN, we), (we, we)], seed=11, **kw)
    # east: cut off where it meets the roof garden
    re = XE - xr
    yE = RIDGE - k * re
    v.slope((XE, yE, zs + re), (XE, yE, -0.92), (-1, 0), k, [(0, 0), (zs + re + 0.92, 0), (zs + re + 0.92, re), (re, re)], seed=12, **kw)
    # south: over the glass front, its east end cut off in line with the garden wall
    v.slope((XW, ye, ZS), (XE, ye, ZS), (0, -1), k, [(0, 0), (XE - XW, 0), (XE - XW, ZS - zs - re), (we, we)], seed=13, **kw)
    # north: a triangle up to the wall
    v.slope((xa, ye, ZN), (XW, ye, ZN), (0, 1), k, [(0, 0), (xa - XW, 0), (0, xa - XW)], seed=14, **kw)
    for (a, b) in (((XW, ye, ZN), (XW, ye, ZS)), ((XW, ye, ZS), (XE, ye, ZS)), ((XW, ye, ZN), (xa, ye, ZN)), ((XE, ye, ZS), (XE, yE, zs + re)), ((XE, yE, zs + re), (XE, yE, -0.92)),
                   ((xa, ye, ZN), (xa, ye + k * 1.4, ZN + 1.4))):
        v.fascia(a, b)
    v.ridge((XW, ye, ZS), (xr, RIDGE, zs))
    v.ridge((XE, yE, zs + re), (xr, RIDGE, zs))
    v.ridge((xr, RIDGE, zs), (xr, RIDGE, -0.92))
    v.ridge((XW, ye, ZN), (xa, RIDGE - k * 0.15, zn - 0.15))
    # timbers under it: ridge, hips, purlins, and two trusses across the living room
    T = 'teak'
    v.beam((xr, RIDGE - 0.16, -0.92), (xr, RIDGE - 0.16, zs), 0.16, 0.32, T)
    v.beam((xr, RIDGE - 0.16, zs), (XW + 0.2, ye - 0.08, ZS - 0.2), 0.14, 0.26, T)
    v.beam((xr, RIDGE - 0.16, zs), (XE - 0.05, yE - 0.14, zs + re - 0.05), 0.14, 0.26, T)
    for x in (-11.0, -5.0):
        y = RIDGE - k * 3.0 - 0.24
        v.beam((x, y, -0.92), (x, y, zs + 3.0), 0.12, 0.2, T)
    for z in (1.5, 4.55):
        y = C2 + 0.12
        v.beam((-13.8, y, z), (-2.15, y, z), 0.16, 0.28, T)
        v.beam((xr, y, z), (xr, RIDGE - 0.3, z), 0.16, 0.16, T, up=(0, 0, 1))
        for s in (-1, 1):
            v.beam((xr + s * 0.05, y + 0.25, z), (xr + s * 2.75, RIDGE - k * 2.75 - 0.2, z), 0.12, 0.14, T)
            v.trim.box(xr + s * 0.1 - 0.12, y - 0.17, z - 0.1, xr + s * 0.1 + 0.12, y + 0.17, z + 0.1, 'bronze')
    # glass between the front's top rail and the roof, plate on the walls
    v.trim.box(-13.8, C2, 8.88, -2.15, C2 + 0.14, 9.12, 'bronze')
    h = lambda x: min(RIDGE - k * abs(x - xr), ye + k * (ZS - 9.0)) - 0.02           # noqa: E731
    xl, xh = xr - (RIDGE - ye - k * (ZS - 9.0)) / k, xr + (RIDGE - ye - k * (ZS - 9.0)) / k
    pts = [(-13.8, C2 + 0.14), (-2.15, C2 + 0.14), (-2.15, h(-2.15)), (xh, h(xh)), (xl, h(xl)), (-13.8, h(-13.8))]
    v.glass.poly([(x, max(y, C2 + 0.14), 9.0) for x, y in pts], 'glass')
    for x in (-10.95, -8.0, -5.0):
        v.trim.box(x - 0.03, C2 + 0.14, 8.95, x + 0.03, h(x), 9.05, 'bronze')
    v.col.box(-13.8, C2, 8.85, -2.15, C2 + 0.9, 9.15, False)
    # the wall between living room and west wing goes up to the roof
    v.shell.poly([(-14.0, C2, -0.92), (xr, C2, -0.92), (xr, RIDGE, -0.92)], 'plaster', lm=1.0, normal=(0, 0, 1))
    v.wall(-8, -1, -2, -1, C1, C2, INT, ('plaster', 'plaster'), skirt=False)
    v.trim.box(-13.8, C1 - 0.06, -0.93, -2.15, F2 + 0.06, -0.84, T)                                    # tie beam over the edges of the slabs behind
    v.trim.box(-8.0, F2 + 0.06, -0.93, -2.15, F2 + 0.44, -0.904, 'plaster')
    v.beam((-13.9, C2 + 0.02, -0.87), (xr, RIDGE + 0.0, -0.87), 0.1, 0.26, T)                          # verge board where wall and roof meet


def pavilion(v):
    """Second floor: the glazed top storey, the roof garden south and east of it, and its own roof."""
    S, P, T = 'stone', 'plaster', 'slat'
    X0, X1, Z0, Z1 = -8.0, 10.0, -9.0, -1.0
    well = (-6.5, -7.4, -5.08, -2.3)
    v.slab(-14, Z0, X0, -0.92, F2, 0.3, 'concrete', 'ceiling', edge='bronze', lm_top=0.05)               # ceiling of the west bedroom, under the great roof
    v.trim.box(-14.2, C1 - 0.02, -9.2, -14.0, C2 + 0.12, -1.0, 'teak')                                # frieze closing the wall under the eaves
    v.trim.box(-14.0, C1 - 0.02, -9.2, -8.1, C2 + 0.12, -9.0, 'teak')
    v.slab(X0, Z0 - 0.15, X1, -0.92, F2, 0.3, 'wood_floor', 'ceiling', edge='travertine', holes=[well])
    v.slab(X1, Z0 - 0.15, 14.15, -0.92, F2, 0.3, 'floor_stone', 'ceiling', edge='travertine', lm_top=0.8, lod='side')
    v.slab(-1.85, -0.92, 14.15, 7.15, F2, 0.3, 'floor_stone', 'ceiling', edge='travertine', lm_top=0.8, lod='side')
    v.slab(-1.85, 7.15, 14.15, 10.0, F2, 0.3, 'floor_stone', T, edge='travertine', lm_top=0.8, lod='side')
    for k in range(12):                                         # joists under the overhang
        x = -1.2 + k * 1.36
        v.trim.box(x - 0.05, C1 - 0.18, 7.16, x + 0.05, C1, 9.92, 'teak', skip='U')
    v.fascia((-1.87, F2 - 0.27, 10.02), (14.17, F2 - 0.27, 10.02), h=0.34)
    # walls
    v.wall(X0, Z0, X1, Z0, F2, C3, EXT, (T, P), lm=(0.5, 1), lod='-', tile=1.5, openings=[
        dict(at=-7.2, w=2.0, sill=0.5, head=2.6, kind='glass', panes=2), dict(at=-3.6, w=5.0, sill=1.0, head=2.6, kind='glass', panes=4), dict(at=6.0, w=3.0, sill=0.5, head=2.6, kind='glass', panes=2)])
    v.wall(X0, Z0, X0, Z1, F2, C3, EXT, (P, P), lm=(0.5, 1), lod='-')
    v.wall(X1, Z0, X1, Z1, F2, C3, EXT, (P, S), lm=(1, 0.5), lod='+', openings=[dict(at=-6.4, w=3.4, head=2.8, kind='slider', panels=2, slide={0: 1})])
    v.wall(X0, Z1, -1.85, Z1, F2, C3, INT, (P, P), openings=[dict(at=-7.5, w=2.3, sill=0.45, head=1.5, kind='glass', panes=2)])
    v.wall(-1.85, Z1, X1, Z1, F2, C3, EXT, (P, P), lm=(1, 0.5), openings=[
        dict(at=-1.5, w=6.6, head=2.85, kind='slider', panels=4, slide={1: -1, 2: 1}), dict(at=5.9, w=3.7, head=2.85, kind='slider', panels=2, slide={0: 1})])
    v.wall(5.6, Z0, 5.6, Z1, F2, C3, INT, (P, P), openings=[dict(at=-2.6, w=1.1, head=2.4, kind='door', mat='walnut', style='glass', hinge='a', swing=1, label='茶室门')])
    v.column(-1.85, Z1, F2, C3, 0.3, P)
    v.ceiling(X0 + 0.15, Z0 + 0.15, X1 - 0.15, Z1 - 0.15, C3, T)
    v.slab(X0 - 0.15, Z0 - 0.15, X1 + 0.15, Z1 + 0.15, C3 + 0.12, 0.12, 'concrete', None, edge=P, lm_top=0.05, collide=True)
    for x in (-6.0, -4.0, -2.0, 0.0, 2.0, 4.0, 7.0, 8.6):
        v.trim.box(x - 0.07, C3 - 0.2, Z0 + 0.15, x + 0.07, C3 - 0.02, Z1 - 0.12, 'teak', skip='U')
    v.hip_roof(X0 - 1.5, Z0 - 1.5, X1 + 1.7, Z1 + 2.6, C3 + 0.02, pitch=0.42, rafters=0.95, seed=21, lm=0.4)
    for x in (-1.4, 3.0, 7.0, 11.2):                            # posts of the veranda
        v.trim.box(x - 0.08, F2, 1.12, x + 0.08, C3 - 0.0, 1.28, 'teak')
        v.trim.box(x - 0.13, F2, 1.07, x + 0.13, F2 + 0.28, 1.33, 'travertine')
        v.col.box(x - 0.13, F2, 1.05, x + 0.13, C3, 1.35)
    v.trim.box(-1.8, C3 - 0.2, 1.11, 11.6, C3 + 0.02, 1.29, 'teak')
    # railings around the stairwell and the garden
    v.balustrade(-6.5, -7.4, -6.5, -2.3, F2)
    v.balustrade(-5.06, -7.4, -5.06, -2.3, F2)
    v.balustrade(-6.5, -7.42, -5.06, -7.42, F2)
    v.balustrade(-1.7, 9.92, 14.05, 9.92, F2)
    v.balustrade(14.05, Z0, 14.05, 9.9, F2)
    v.balustrade(X1 + 0.2, Z0, 14.0, Z0, F2)
    # planters: along the great roof, and in the garden's corners
    for (a, c, b, d) in ((-1.8, -0.7, -1.05, 9.7), (13.1, 6.6, 13.9, 9.7), (10.3, -8.85, 13.9, -8.1), (4.4, 9.0, 8.2, 9.7)):
        v.block(a, F2, c, b, F2 + 0.5, d, S, skip='D', lm=0.5, mats={'U': 'soil'})
        v.planting(a, c, b, d, F2 + 0.5, seed=int(c * 7) + 90)
    # hot tub sunk into a raised timber deck
    a, c, b, d = 9.6, 3.2, 13.6, 6.3
    tub = (10.7, 3.9, 13.0, 5.9)
    q = F2 + 0.6
    v.slab(a, c, b, d, q, 0.06, 'deck', None, edge='teak', holes=[(tub[0] - 0.3, tub[1] - 0.3, tub[2] + 0.3, tub[3] + 0.3)], lm_top=0.8)
    for (x0, z0, x1, z1) in ((a, c, a + 0.06, d), (b - 0.06, c, b, d), (a, c, b, c + 0.06), (a, d - 0.06, b, d)):
        v.block(x0, F2, z0, x1, q - 0.06, z1, T, skip='UD', lm=0.5)
    for j in range(3):
        v.block(a - 0.35 * (j + 1), F2, 4.0, a - 0.35 * j, q - 0.15 * (j + 1), 5.8, 'teak', skip='D', lm=0.4)
    v.pool(*tub, top=q, depth=0.9, level=-0.08, steps=None)
    v.shell.box(tub[0], q - 0.9, tub[1], tub[0] + 0.45, q - 0.45, tub[3], 'pool_tile', 'D', lm=0.8)
    v.col.box(tub[0], q - 0.9, tub[1], tub[0] + 0.45, q - 0.45, tub[3])
    # string course and corners of the storey
    for (y0, y1) in ((F2 + 0.05, C3 - 0.05),):
        v.quoin(X1, Z0, y0, y1, 1, -1)
    v.band(-14.17, -9, 14.17, -9, C1 - 0.02, F2 + 0.05, -1)
    v.band(14, -9.17, 14, 7.15, C1 - 0.02, F2 + 0.05, 1)
