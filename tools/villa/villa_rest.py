"""「望潮餐厅」: seafront restaurant at the east end of Crescent Bay. Three storeys and a roof terrace, 32 x 18 m,
with a timber deck on a stone base running out over the beach (+z is the sea).

Ground floor: lobby with the host stand, bar, main dining hall under a two-storey atrium, open kitchen behind a pass.
First floor:  gallery dining around the atrium, two private rooms with round tables, restrooms, wine corner, sea balcony.
Second floor: glass lounge set back behind open terraces.  Roof: bar under a pergola, loungers, the stair pavilion.
"""
from arch import Villa

F0, F1, F2, RF = 0.0, 4.2, 8.0, 11.6          # floor levels (RF: the roof terrace)
C0, C1, C2 = 3.9, 7.7, 11.3                    # undersides of the slabs above
EXT, INT = 0.3, 0.16
PROBE_BOUNDS = (-19.0, -0.6, -14.0, 19.0, 14.6, 23.0)

# stair core: two flights side by side between x = CX0 and CX1, running from z = RUN0 (south) to RUN1, landing behind
CX0, CX1 = 3.2, 7.0
A0, A1, B0, B1 = 3.4, 5.05, 5.2, 6.85          # flight A goes up northwards, flight B comes back
RUN0, RUN1, LAND = -4.6, -8.0, -9.85
WELL = (CX0 + 0.08, LAND - 0.05, CX1 - 0.08, RUN0)
ATRIUM = (-10.0, 0.0, 0.0, 8.2)


def build():
    v = Villa('rest')
    shell(v)
    import villa_rest_rooms
    villa_rest_rooms.furnish(v)
    v.col.extra['indoor'] = [[-16, -10, 16, 8]]
    return v


def flights(v, y0, y1, n):
    """One storey of the stair: flight A up to the half landing, flight B back to the floor above."""
    mid = (y0 + y1) / 2
    v.stair(A0, A1, RUN0, RUN1, y0, mid, n, axis='z', open_sides=('+',))
    v.slab(CX0 + 0.08, LAND, CX1 - 0.08, RUN1, mid, 0.15, 'teak', 'ceiling', edge='black_metal', lm_top=0.6, lm_bottom=0.4)
    v.stair(B0, B1, RUN1, RUN0, mid, y1, n, axis='z', open_sides=('-',))


def shell(v):
    S, P, T, W = 'stone', 'plaster', 'slat', 'plaster_warm'
    # ------------------------------------------------------------ plinth, deck over the beach, steps
    v.slab(-16.15, -10.15, 16.15, 8.0, F0, 0.3, 'floor_stone', 'concrete', edge=S, lm_bottom=0, skip='D')
    v.slab(-18.0, 8.0, 18.0, 22.0, F0, 0.3, 'deck', 'concrete', edge='teak', lm_top=0.7, lm_bottom=0, skip='D', lod='top')
    for (a, c, b, d) in ((-18.0, 21.7, 18.0, 22.0), (-18.0, 8.0, -17.7, 22.0), (17.7, 8.0, 18.0, 22.0), (-18.0, 8.0, -16.15, 8.3), (16.15, 8.0, 18.0, 8.3),
                         (-16.15, -10.15, 16.15, -9.85), (-16.15, -10.15, -15.85, 8.0), (15.85, -10.15, 16.15, 8.0)):
        v.block(a, -4.5, c, b, F0 - 0.3, d, S, skip='UD', lm=0.35, lod=True)
    # timber piles standing proud of the base, as if the deck were a pier
    for x in (-17.9, -12.0, -6.0, 0.0, 6.0, 12.0, 17.9):
        v.trim.box(x - 0.16, -4.5, 22.0, x + 0.16, F0 + 0.02, 22.3, 'teak')
    for z in (11.0, 14.6, 18.2):
        for x in (-18.3, 18.0):
            v.trim.box(x, -4.5, z - 0.16, x + 0.3, F0 + 0.02, z + 0.16, 'teak')
    # wide steps from the deck down to the sand (south), and a flight on the west side towards the bay
    for k in range(16):
        v.block(-3.2, -4.5, 22.0 + k * 0.32, 3.2, F0 - 0.16 * (k + 1), 22.32 + k * 0.32, 'teak', skip='D', lm=0.3)
    for k in range(15):
        v.block(-18.32 - k * 0.32, -4.5, 13.0, -18.0 - k * 0.32, F0 - 0.16 * (k + 1), 16.0, 'teak', skip='D', lm=0.3)
    for (a, b) in ((-17.95, -3.3), (3.3, 17.95)):
        v.balustrade(a, 21.9, b, 21.9, F0)
    v.balustrade(-17.9, 8.3, -17.9, 12.9, F0)
    v.balustrade(-17.9, 16.1, -17.9, 21.9, F0)
    v.balustrade(17.9, 8.3, 17.9, 21.9, F0)
    # planters where the deck meets the house
    for (a, c, b, d) in ((-17.6, 8.5, -16.4, 11.5), (16.4, 8.5, 17.6, 11.5)):
        v.block(a, F0, c, b, F0 + 0.6, d, S, skip='D', lm=0.4, mats={'U': 'soil'})

        v.planting(a, c, b, d, F0 + 0.6)
    # dressed stone: string courses over the floors, long-and-short work on the corners
    for (x0, z0, x1, z1, y0, y1, out) in ((-16.17, -10, 16.17, -10, C0 - 0.02, F1 + 0.05, -1), (-16, -10.17, -16, 7.6, C0 - 0.02, F1 + 0.05, -1), (16, -10.17, 16, 7.6, C0 - 0.02, F1 + 0.05, 1),
                                          (-8.15, -10, 16.17, -10, C1 - 0.02, F2 + 0.05, -1), (16, -10.17, 16, 3.0, C1 - 0.02, F2 + 0.05, 1)):
        v.band(x0, z0, x1, z1, y0, y1, out)
    for (y0, y1) in ((F0, C0 - 0.02), (F1 + 0.05, C1 - 0.02)):
        v.quoin(-16, -10, y0, y1, -1, -1)
        v.quoin(16, -10, y0, y1, 1, -1)
    v.quoin(16, -10, F2 + 0.05, C2, 1, -1)

    # ------------------------------------------------------------ entrance porch (north, towards the path)
    v.slab(-5.4, -13.0, 2.4, -10.15, F0, 0.3, 'travertine', 'concrete', edge='travertine', lm_bottom=0, skip='D')
    for k in range(3):
        v.block(-4.8, -4.5, -13.0 - (k + 1) * 0.4, 1.8, F0 - 0.167 * (k + 1), -13.0 - k * 0.4, 'travertine', skip='D', lm=0.4)
    v.slab(-6.2, -13.6, 3.2, -10.15, 3.7, 0.2, 'concrete', T, edge='bronze', lm_top=0.12, collide=False)
    for x in (-5.8, 2.8):
        v.column(x, -13.2, -1.0, 3.5, 0.18, 'bronze')
        v.block(x - 0.2, F0 - 0.3, -12.6, x + 0.2, 3.5, -10.4, T, skip='UD', lm=0.35, rot=True)

    # ------------------------------------------------------------ ground floor, exterior walls
    v.wall(-16, -10, -5, -10, F0, C0, EXT, (S, W), lm=(0.4, 1), openings=[dict(at=-15.2, w=9.6, sill=2.75, head=3.55, kind='glass', panes=8)])
    v.wall(-5, -10, 3.2, -10, F0, C0, EXT, (T, W), lm=(0.4, 1), tile=1.5, openings=[
        dict(at=-4.4, w=1.3, head=3.0, kind='glass', panes=1),
        dict(at=-2.9, w=1.4, head=3.0, kind='door', mat='teak', style='glass', hinge='a', swing=1, label='餐厅大门', angle=1.45),
        dict(at=-1.5, w=1.4, head=3.0, kind='door', mat='teak', style='glass', hinge='b', swing=1, label='餐厅大门', angle=1.45),
        dict(at=0.1, w=1.3, head=3.0, kind='glass', panes=1),
    ])
    v.wall(3.2, -10, 7, -10, F0, C0, EXT, (S, W), lm=(0.4, 1), openings=[dict(at=3.9, w=2.4, sill=2.5, head=3.6, kind='glass', panes=2)])
    v.wall(7, -10, 16, -10, F0, C0, EXT, (S, 'bath_tile'), lm=(0.4, 1), openings=[
        dict(at=8.0, w=3.0, sill=1.7, head=2.7, kind='glass', panes=3), dict(at=12.2, w=3.0, sill=1.7, head=2.7, kind='glass', panes=3)])
    v.wall(-16, -10, -16, 8, F0, C0, EXT, (S, W), lm=(0.4, 1), openings=[
        dict(at=-8.6, w=4.2, sill=0.9, head=3.2, kind='glass', panes=3), dict(at=-2.4, w=9.4, sill=0.35, head=3.4, kind='glass', panes=6)])
    v.wall(16, -10, 16, -2, F0, C0, EXT, ('bath_tile', P), lm=(1, 0.4), openings=[
        dict(at=-6.4, w=1.0, head=2.3, kind='door', mat='teak', hinge='a', swing=1, label='厨房后门')])
    v.block(16.15, -4.5, -7.2, 17.5, F0, -4.6, 'travertine', skip='D', lm=0.3)                     # stoop at the kitchen door
    for k in range(2):
        v.block(17.5 + k * 0.4, -4.5, -7.2, 17.9 + k * 0.4, F0 - 0.167 * (k + 1), -4.6, 'travertine', skip='D', lm=0.3)
    v.wall(16, -2, 16, 8, F0, C0, EXT, (W, S), lm=(1, 0.4), openings=[dict(at=-1.2, w=8.6, sill=1.3, head=3.3, kind='glass', panes=6)])
    # south: glass between stone piers; the middle bay is the two-storey atrium
    for x in (-16.0, -10.0, 0.0, 7.0, 16.0):
        v.block(x - 0.35, F0, 7.7, x + 0.35, C1, 8.3, S, skip='UD', lm=0.45, lod=True)
    v.wall(-15.65, 8, -10.35, 8, F0, C0, 0.16, (P, P), openings=[dict(at=-15.65, w=5.3, head=3.4, kind='slider', panels=4, slide={1: -1, 2: 1})])
    v.wall(-9.65, 8, -0.35, 8, F0, C0, 0.16, (P, P), openings=[dict(at=-9.65, w=9.3, head=3.4, kind='slider', panels=6, slide={2: -1, 3: 1})])
    v.wall(-9.65, 8, -0.35, 8, C0, C1, 0.16, (P, P), openings=[dict(at=-9.65, w=9.3, head=C1 - C0, kind='glass', panes=6)])
    v.wall(0.35, 8, 6.65, 8, F0, C0, 0.16, (P, P), openings=[dict(at=0.35, w=6.3, head=3.4, kind='slider', panels=4, slide={1: -1, 2: 1})])
    v.wall(7.35, 8, 15.65, 8, F0, C0, 0.16, (P, P), openings=[dict(at=7.35, w=8.3, head=3.4, kind='slider', panels=6, slide={2: -1, 3: 1})])

    # ------------------------------------------------------------ ground floor, interior
    v.wall(7, -10, 7, -2, F0, C0, INT, (W, 'bath_tile'), openings=[dict(at=-3.6, w=1.0, head=2.3, kind='door', mat='walnut', hinge='b', swing=-1, label='厨房门')])
    v.wall(7, -2, 16, -2, F0, C0, INT, ('bath_tile', W), openings=[dict(at=8.6, w=5.6, sill=1.05, head=2.35, kind='open')])
    v.wall(CX0, -10, CX0, RUN0, F0, C0, INT, (S, P))
    v.block(CX0 + 0.08, F0, LAND, CX1 - 0.08, 1.95, RUN1, P, skip='D', lm=0.3)                 # under the half landing
    for (x, z) in ((-10, 0), (0, 0)):
        v.column(x, z, F0, C1, 0.45, S)
    for (x, z) in ((-10, -3.6), (-5, -3.6), (0, -3.6), (11.5, 3.0)):
        v.column(x, z, F0, C0, 0.4, W)
    v.finish(-15.85, -9.85, -5.0, -3.6, F0 + 0.012, 'terrazzo')                                 # bar
    v.finish(-15.85, -3.6, 6.9, 7.9, F0 + 0.012, 'wood_floor')                                  # dining hall
    v.finish(7.08, -1.92, 15.85, 7.9, F0 + 0.012, 'wood_floor')
    v.finish(7.08, -9.85, 15.85, -2.08, F0 + 0.012, 'bath_tile')                                # kitchen
    v.ceiling(-15.8, -9.8, -5.1, -3.7, C0, T)
    v.ceiling(7.1, -1.9, 15.8, 7.6, C0, T)

    # ------------------------------------------------------------ first floor
    v.slab(-16, -10, 16, 8, F1, 0.3, 'wood_floor', 'ceiling', edge=P, holes=[ATRIUM, WELL])
    v.slab(0.35, 8.0, 16.35, 10.7, F1, 0.22, 'deck', T, edge='bronze', lm_top=0.6, lod='side')            # sea balcony
    v.balustrade(0.4, 10.6, 16.3, 10.6, F1)
    v.balustrade(16.3, 8.3, 16.3, 10.6, F1)
    v.balustrade(0.42, 8.3, 0.42, 10.6, F1)
    v.balustrade(-10.0, 0.0, 0.0, 0.0, F1)                                                       # round the atrium
    v.balustrade(-10.0, 0.0, -10.0, 7.9, F1)
    v.balustrade(0.0, 0.0, 0.0, 7.9, F1)
    v.wall(-16, -10, 3.2, -10, F1, C1, EXT, (P, W), lm=(0.4, 1), openings=[
        dict(at=-9.6, w=4.0, sill=1.0, head=2.9, kind='glass', panes=3),
        dict(at=-4.2, w=1.2, sill=1.7, head=2.5, kind='glass', panes=1), dict(at=0.2, w=1.2, sill=1.7, head=2.5, kind='glass', panes=1)])
    v.wall(3.2, -10, 7, -10, F1, C1, EXT, (S, W), lm=(0.4, 1), openings=[dict(at=3.9, w=2.4, sill=2.4, head=3.4, kind='glass', panes=2)])
    v.wall(7, -10, 16, -10, F1, C1, EXT, (P, W), lm=(0.4, 1), openings=[dict(at=9.0, w=5.0, sill=1.0, head=2.9, kind='glass', panes=4)])
    v.wall(-16, -10, -16, 8, F1, C1, EXT, (S, W), lm=(0.4, 1), openings=[
        dict(at=-8.6, w=4.2, sill=0.9, head=3.0, kind='glass', panes=3), dict(at=-2.4, w=9.4, sill=0.35, head=3.2, kind='glass', panes=6)])
    v.wall(16, -10, 16, 8, F1, C1, EXT, (W, S), lm=(1, 0.4), openings=[
        dict(at=-8.0, w=5.0, sill=0.9, head=3.0, kind='glass', panes=4), dict(at=1.0, w=5.6, sill=0.9, head=3.0, kind='glass', panes=4)])
    v.wall(-15.65, 8, -10.35, 8, F1, C1, 0.16, (P, P), openings=[dict(at=-15.65, w=5.3, head=3.2, kind='glass', panes=4)])
    v.wall(0.35, 8, 6.65, 8, F1, C1, 0.16, (P, P), openings=[dict(at=0.35, w=6.3, head=3.2, kind='slider', panels=4, slide={1: -1, 2: 1})])
    v.wall(7.35, 8, 15.65, 8, F1, C1, 0.16, (P, P), openings=[dict(at=7.35, w=8.3, head=3.2, kind='slider', panels=6, slide={2: -1, 3: 1})])
    # rooms: restrooms over the lobby, two private dining rooms in the east
    v.wall(CX0, -10, CX0, RUN0, F1, C1, INT, (S, P))
    v.wall(7, -10, 7, RUN0, F1, C1, INT, (P, W))
    v.wall(7, RUN0, 7, 8, F1, C1, INT, (T, W), tile=1.5, openings=[
        dict(at=-3.4, w=1.1, head=2.4, kind='door', mat='walnut', hinge='a', swing=1, label='「听涛」包间'),
        dict(at=3.2, w=1.1, head=2.4, kind='door', mat='walnut', hinge='a', swing=1, label='「观海」包间')])
    v.wall(7, -1, 16, -1, F1, C1, INT, (W, W))
    v.wall(-5, -10, -5, -6, F1, C1, INT, (W, 'bath_tile'))
    v.wall(-1, -10, -1, -6, F1, C1, INT, ('bath_tile', 'bath_tile'))
    v.wall(-5, -6, CX0, -6, F1, C1, INT, ('bath_tile', W), openings=[
        dict(at=-3.6, w=0.9, head=2.3, kind='door', mat='walnut', hinge='a', swing=-1, label='洗手间门'),
        dict(at=0.4, w=0.9, head=2.3, kind='door', mat='walnut', hinge='a', swing=-1, label='洗手间门')])
    v.finish(-4.92, -9.85, CX0 - 0.08, -6.08, F1 + 0.012, 'terrazzo')
    v.finish(7.08, -9.85, 15.85, 7.9, F1 + 0.012, 'carpet', tile=1.6)
    v.ceiling(7.1, -9.8, 15.8, 7.6, C1, T)

    # ------------------------------------------------------------ second floor: lounge behind terraces
    v.slab(-16, -10, 16.0, 8, F2, 0.3, 'wood_floor', 'ceiling', edge=P, holes=[WELL], lod='side')
    v.slab(-16.4, -10.4, -8.15, 8.5, F2 + 0.03, 0.03, 'deck', None, edge='teak', lm_top=0.6, collide=False)      # terrace boards
    v.slab(-8.15, 3.15, 16.4, 8.5, F2 + 0.03, 0.03, 'deck', None, edge='teak', lm_top=0.6, collide=False)
    v.slab(-16.4, 8.0, 0.3, 8.5, F2, 0.3, P, P, edge=P, lm_top=0.2, lm_bottom=0.3)                              # cornice over the atrium glass
    v.balustrade(-16.2, -10.2, -8.2, -10.2, F2 + 0.03)
    v.balustrade(-16.2, -10.2, -16.2, 8.3, F2 + 0.03)
    v.balustrade(-16.2, 8.3, 16.2, 8.3, F2 + 0.03)
    v.balustrade(16.2, 3.2, 16.2, 8.3, F2 + 0.03)
    v.wall(-8, -10, 3.2, -10, F2, C2, EXT, (P, W), lm=(0.4, 1), openings=[dict(at=-6.5, w=8.0, sill=1.0, head=2.8, kind='glass', panes=6)])
    v.wall(3.2, -10, 7, -10, F2, C2, EXT, (S, W), lm=(0.4, 1), openings=[dict(at=3.9, w=2.4, sill=2.3, head=3.2, kind='glass', panes=2)])
    v.wall(7, -10, 16, -10, F2, C2, EXT, (T, T), lm=(0.4, 1), tile=1.5)
    v.wall(16, -10, 16, 3, F2, C2, EXT, (W, S), lm=(1, 0.4), openings=[dict(at=-6.0, w=7.6, sill=0.9, head=2.9, kind='glass', panes=5)])
    for (x, z) in ((-8, -10), (-8, 3), (16, 3), (4, 3), (-8, -3.5)):
        v.column(x, z, F2, C2, 0.34, S)
    v.wall(-8, -9.83, -8, -3.67, F2, C2, 0.16, (P, P), openings=[dict(at=-9.83, w=6.16, head=3.0, kind='slider', panels=4, slide={1: -1, 2: 1})])
    v.wall(-8, -3.33, -8, 2.83, F2, C2, 0.16, (P, P), openings=[dict(at=-3.33, w=6.16, head=3.0, kind='glass', panes=4)])
    v.wall(-7.83, 3, 3.83, 3, F2, C2, 0.16, (P, P), openings=[dict(at=-7.83, w=11.66, head=3.0, kind='slider', panels=8, slide={3: -1, 4: 1})])
    v.wall(4.17, 3, 15.83, 3, F2, C2, 0.16, (P, P), openings=[dict(at=4.17, w=11.66, head=3.0, kind='slider', panels=8, slide={3: -1, 4: 1})])
    v.wall(CX0, -10, CX0, RUN0, F2, C2, INT, (S, P))
    v.wall(7, -10, 7, RUN0, F2, C2, INT, (P, T), tile=1.5)
    v.ceiling(-7.8, -9.8, 3.1, 2.8, C2, T)
    # pergola over the west terrace
    for x in (-15.6, -9.0):
        for z in (-9.4, -3.4, 2.6):
            v.trim.box(x - 0.09, F2, z - 0.09, x + 0.09, F2 + 2.9, z + 0.09, 'teak')
            v.col.box(x - 0.15, F2, z - 0.15, x + 0.15, F2 + 2.9, z + 0.15)
    for z in (-9.4, -3.4, 2.6):
        v.trim.box(-16.0, F2 + 2.9, z - 0.07, -8.3, F2 + 3.12, z + 0.07, 'teak', rot=False)
    for k in range(24):
        x = -15.9 + k * 0.32
        v.trim.box(x - 0.03, F2 + 3.12, -9.9, x + 0.03, F2 + 3.26, 3.1, 'teak', skip='D')

    # ------------------------------------------------------------ roof terrace
    v.slab(-8.7, -10.7, 16.7, 3.9, RF, 0.3, 'deck', 'ceiling', edge='bronze', holes=[WELL], lm_top=0.6, lm_bottom=0.6, lod='side', shade=True)
    v.balustrade(-8.5, -10.5, 16.5, -10.5, RF)
    v.balustrade(-8.5, -10.5, -8.5, 3.7, RF)
    v.balustrade(-8.5, 3.7, 16.5, 3.7, RF)
    v.balustrade(16.5, -10.5, 16.5, 3.7, RF)
    # stair pavilion: three walls and a flat roof, open towards the terrace
    v.wall(CX0, -10, CX1, -10, RF, RF + 2.7, EXT, (S, W), lm=(0.4, 0.8), openings=[dict(at=3.9, w=2.4, sill=1.0, head=2.2, kind='glass', panes=2)])
    v.wall(CX0, -10, CX0, RUN0 + 0.6, RF, RF + 2.7, 0.3, (S, P), lm=(0.5, 0.6))
    v.wall(CX1, -10, CX1, RUN0 + 0.6, RF, RF + 2.7, 0.3, (P, S), lm=(0.6, 0.5))
    v.slab(CX0 - 0.6, -10.6, CX1 + 0.6, RUN0 + 1.6, RF + 2.95, 0.25, 'roof', T, edge='bronze', lm_top=0.1, lm_bottom=0.6, lod='side', shade=True)
    v.balustrade(CX0 + 0.1, RUN0, A1 + 0.1, RUN0, RF)                                            # the open half of the well
    # pergola over the roof bar (east end)
    for x in (8.2, 12.2, 16.1):
        for z in (-10.1, -4.2):
            v.trim.box(x - 0.09, RF, z - 0.09, x + 0.09, RF + 2.8, z + 0.09, 'teak')
            v.col.box(x - 0.15, RF, z - 0.15, x + 0.15, RF + 2.8, z + 0.15)
    for z in (-10.1, -4.2):
        v.trim.box(7.9, RF + 2.8, z - 0.07, 16.4, RF + 3.02, z + 0.07, 'teak', rot=False)
    for k in range(27):
        x = 8.0 + k * 0.32
        v.trim.box(x - 0.03, RF + 3.02, -10.4, x + 0.03, RF + 3.16, -3.9, 'teak', skip='D')

    # ------------------------------------------------------------ stairs, bottom to top
    flights(v, F0, F1, 12)
    flights(v, F1, F2, 11)
    flights(v, F2, RF, 10)

    # ------------------------------------------------------------ far-away stand-in
    L = v.lod
    L.box(-16.15, F0, -10.15, 16.15, F2, 7.7, P)
    L.box(-8.15, F2, -10.15, 16.15, RF - 0.3, 3.15, P)
    L.box(-15.65, F0, 7.9, 15.65, C1, 8.0, 'glass')
    L.box(-8.0, F2, 3.05, 16.0, C2, 3.15, 'glass')
    L.box(-8.2, F2, -9.8, -8.1, C2, 2.8, 'glass')
    L.box(CX0 - 0.6, RF, -10.6, CX1 + 0.6, RF + 2.95, RUN0 + 1.6, P)
    L.box(-16.2, F2 + 2.9, -9.9, -8.2, F2 + 3.26, 3.1, 'teak')
    L.box(7.9, RF + 2.8, -10.4, 16.4, RF + 3.16, -3.9, 'teak')
