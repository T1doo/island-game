"""「山茶咖啡馆」: a white house with arched windows among camellias, on the slope above the path to the old pier (+z looks
down over the trees to Crescent Bay). 24 x 16 m, three storeys that step back, so that every floor has its own terrace.

Ground floor: counter with the pastry cases, an open bakery behind glass, seats under the arches, a well up to the library.
First floor:  library round the well, reading tables, restrooms, a balcony under striped awnings.
Second floor: glass tea room between a pergola terrace and a balcony.  Roof: camellia garden with a view over the bay.
"""
from arch import Villa

F0, F1, F2, RF = 0.0, 4.0, 7.7, 11.2           # floor levels (RF: the roof garden)
C0, C1, C2 = 3.7, 7.4, 10.9                    # undersides of the slabs above
EXT, INT = 0.3, 0.16
PROBE_BOUNDS = (-17.5, -0.6, -10.0, 14.5, 14.2, 18.0)

# stair core in the north-west corner: two flights side by side, running north, the half landing against the outside wall
CX0, CX1 = -11.93, -8.1
A0, A1, B0, B1 = -11.7, -10.05, -9.9, -8.25    # flight A goes up northwards, flight B comes back
RUN0, RUN1, LAND = -2.6, -6.0, -7.85
WELL = (CX0 + 0.08, LAND - 0.05, CX1 - 0.08, RUN0)
VOID = (-3.6, -0.6, 2.8, 3.4)                  # the opening between the café and the library


def build():
    v = Villa('cafe')
    shell(v)
    import cafe_items  # noqa: F401  (registers the camellias, the swing and the other pieces only the café has)
    import villa_cafe_rooms
    villa_cafe_rooms.furnish(v)
    v.col.extra['indoor'] = [[-12, -8, 12, 8]]
    v.col.extra['kit'] = 'cafe_kit'
    return v


def flights(v, y0, y1, n):
    """One storey of the stair: flight A up to the half landing, flight B back to the floor above."""
    mid = (y0 + y1) / 2
    v.stair(A0, A1, RUN0, RUN1, y0, mid, n, axis='z', open_sides=('+',))
    v.slab(CX0 + 0.08, LAND, CX1 - 0.08, RUN1, mid, 0.15, 'teak', 'ceiling', edge='black_metal', lm_top=0.6, lm_bottom=0.4)
    v.stair(B0, B1, RUN1, RUN0, mid, y1, n, axis='z', open_sides=('-',))


def arches(starts, w, sill, head, panes=2, rise=None, **kw):
    return [dict(at=a, w=w, sill=sill, head=head, kind='glass', panes=panes, vault=rise or w / 2, transoms=(head - sill - (rise or w / 2),), **kw) for a in starts]


def pergola(v, x0, x1, zs, y, h, z0, z1):
    """Teak posts and beams with a slatted roof over the rectangle x0..x1, z0..z1."""
    for x in (x0, x1):
        for z in zs:
            v.trim.box(x - 0.08, y, z - 0.08, x + 0.08, y + h, z + 0.08, 'teak')
            v.trim.box(x - 0.11, y, z - 0.11, x + 0.11, y + 0.12, z + 0.11, 'travertine')
            v.col.box(x - 0.15, y, z - 0.15, x + 0.15, y + h, z + 0.15)
    for x in (x0, x1):
        for s in (-0.11, 0.06):
            v.trim.box(x + s, y + h - 0.02, z0, x + s + 0.05, y + h + 0.18, z1, 'teak', rot=True)
    n = round((z1 - z0) / 0.32)
    for k in range(n + 1):
        z = z0 + 0.06 + (z1 - z0 - 0.12) * k / n
        v.trim.box(x0 - 0.45, y + h + 0.18, z - 0.03, x1 + 0.45, y + h + 0.32, z + 0.03, 'teak')


def shell(v):
    S, P, T, W, TR = 'stone', 'plaster', 'slat', 'plaster_warm', 'travertine'
    # ------------------------------------------------------------ plinth, terrace on its stone base, garden patio, steps
    v.slab(-12.15, -8.15, 12.15, 8.0, F0, 0.3, 'floor_stone', 'concrete', edge=S, lm_bottom=0, skip='D')
    v.slab(-13.0, 8.0, 13.0, 17.0, F0, 0.3, 'floor_stone', 'concrete', edge=TR, lm_top=0.75, lm_bottom=0, skip='D', lod='top')
    v.slab(-16.6, -0.6, -12.15, 7.0, F0, 0.3, 'floor_stone', 'concrete', edge=TR, lm_top=0.6, lm_bottom=0, skip='D')
    for (a, c, b, d) in ((-13.0, 16.7, 13.0, 17.0), (-13.0, 8.0, -12.7, 16.7), (12.7, 8.0, 13.0, 16.7), (-13.0, 7.7, -12.15, 8.0), (12.15, 7.7, 13.0, 8.0),
                         (-12.15, -8.15, 12.15, -7.85), (-12.15, -7.85, -11.85, 7.7), (11.85, -7.85, 12.15, 7.7),
                         (-16.6, -0.6, -16.3, 7.0), (-16.3, -0.6, -12.15, -0.3), (-16.3, 6.7, -12.15, 7.0)):
        v.block(a, -4.5, c, b, F0 - 0.3, d, S, skip='UD', lm=0.35, lod=True)
    for x in (-13.0, -8.67, -4.33, 4.33, 8.67, 13.0):                       # buttresses under the terrace edge
        v.block(x - 0.3, -4.5, 17.0, x + 0.3, F0 - 0.3, 17.35, S, skip='D', lm=0.3)
        v.trim.box(x - 0.35, F0 - 0.3, 16.98, x + 0.35, F0 - 0.2, 17.4, TR)
    STEP = 0.16
    n, land = 13, 17.0 + 13 * 0.32                                          # two flights down to the garden path, a landing between
    for k in range(n):
        v.block(-1.9, -6.0, 17.0 + k * 0.32, 1.9, F0 - STEP * (k + 1), 17.32 + k * 0.32, TR, skip='D', lm=0.35)
        v.block(-1.9, -6.0, land + 1.5 + k * 0.32, 1.9, F0 - STEP * (n + k + 1), land + 1.82 + k * 0.32, TR, skip='D', lm=0.35)
    v.block(-1.9, -6.0, land, 1.9, F0 - STEP * n, land + 1.5, TR, skip='D', lm=0.35)
    for sx in (-1, 1):                                                      # low walls beside the steps, stepping down
        x0, x1 = min(sx * 1.9, sx * 2.25), max(sx * 1.9, sx * 2.25)
        for (z0, z1, y) in ((17.0, 19.1, -0.05), (19.1, land, -1.1), (land, land + 1.5, -1.75), (land + 1.5, land + 3.6, -2.13), (land + 3.6, land + 5.66, -3.2)):
            v.block(x0, -6.0, z0, x1, y, z1, S, skip='D', lm=0.35)
            v.trim.box(x0 - 0.03, y - 0.005, z0, x1 + 0.03, y + 0.06, z1 + 0.03, TR)
    for k in range(2):                                                      # patio, down to the garden on the west side
        v.block(-16.6 - (k + 1) * 0.36, -4.5, 2.0, -16.6 - k * 0.36, F0 - STEP * (k + 1), 5.0, TR, skip='D', lm=0.35)
    for (a, b) in ((-12.95, -2.0), (2.0, 12.95)):
        v.balustrade(a, 16.9, b, 16.9, F0)
    v.balustrade(-12.9, 8.1, -12.9, 16.9, F0)
    v.balustrade(12.9, 8.1, 12.9, 16.9, F0)
    v.balustrade(-16.5, -0.5, -12.2, -0.5, F0)
    v.balustrade(-16.5, 6.9, -12.95, 6.9, F0)
    v.balustrade(-16.5, -0.5, -16.5, 1.9, F0)
    v.balustrade(-16.5, 5.1, -16.5, 6.9, F0)
    # camellia beds at the foot of the arches, and along the terrace
    for (a, c, b, d, h) in ((-11.6, 8.16, -3.5, 8.75, 0.34), (3.5, 8.16, 11.6, 8.75, 0.34), (-12.7, 14.0, -12.0, 16.6, 0.5), (12.0, 14.0, 12.7, 16.6, 0.5)):
        v.block(a, F0, c, b, F0 + h, d, S, skip='D', lm=0.4, mats={'U': 'soil'})
        v.planting(a, c, b, d, F0 + h, seed=int(a * 3) + 40)

    # ------------------------------------------------------------ dressed stone
    for (x0, z0, x1, z1, out) in ((-12.17, -8, 12.17, -8, -1), (-12, -8.17, -12, 8.17, -1), (12, -8.17, 12, 8.17, 1), (-12.17, 8, 12.17, 8, 1)):
        v.band(x0, z0, x1, z1, C0 - 0.02, F1 + 0.05, out)
    v.band(-12.17, -8, 12.17, -8, C1 - 0.02, F2 + 0.05, -1)
    v.band(-12, -8.17, -12, 5.1, C1 - 0.02, F2 + 0.05, -1)
    v.band(12, -8.17, 12, 5.1, C1 - 0.02, F2 + 0.05, 1)
    for (x, z, sx, sz) in ((-12, -8, -1, -1), (12, -8, 1, -1), (-12, 8, -1, 1), (12, 8, 1, 1)):
        v.quoin(x, z, F0, C0 - 0.02, sx, sz)
    for (x, z, sx, sz) in ((-12, -8, -1, -1), (12, -8, 1, -1)):
        v.quoin(x, z, F1 + 0.05, C1 - 0.02, sx, sz)
    v.quoin(-12, -8, F2 + 0.05, C2, -1, -1)

    # ------------------------------------------------------------ ground floor, outside walls
    v.wall(-12, -8, 5, -8, F0, C0, EXT, (P, W), lm=(0.4, 1), lod='-')
    v.wall(5, -8, 12, -8, F0, C0, EXT, (P, 'bath_tile'), lm=(0.4, 1), lod='-', openings=arches((5.9, 8.9), 2.2, 1.6, 3.1, rise=0.6))
    v.wall(-12, -8, -12, 8, F0, C0, EXT, (P, W), lm=(0.5, 1), lod='-', openings=[
        dict(at=-7.55, w=1.1, sill=2.45, head=3.55, kind='glass', panes=1, round=True),
        dict(at=0.55, w=1.3, head=2.75, kind='door', mat='teak', style='glass', hinge='b', swing=-1, label='花园门'),
        *arches((2.55, 5.25), 2.2, 0.5, 3.25)])
    v.wall(12, -8, 12, -3, F0, C0, EXT, ('bath_tile', P), lm=(1, 0.5), lod='+', openings=[
        dict(at=-6.4, w=1.0, head=2.3, kind='door', mat='teak', hinge='a', swing=1, label='面包房后门')])
    v.wall(12, -3, 12, 8, F0, C0, EXT, (W, P), lm=(1, 0.5), lod='+', openings=arches((-2.45, 0.1, 2.65, 5.2), 2.2, 0.75, 3.25))
    v.block(12.15, -4.5, -6.9, 13.5, F0, -4.4, TR, skip='D', lm=0.3)                               # stoop at the bakery door
    for k in range(2):
        v.block(13.5 + k * 0.36, -4.5, -6.9, 13.86 + k * 0.36, F0 - STEP * (k + 1), -4.4, TR, skip='D', lm=0.3)
    v.wall(-12, 8, 12, 8, F0, C0, EXT, (W, P), lm=(1, 0.6), lod='+', openings=[
        *arches((-11.45, -8.75, -6.05), 2.35, 0.42, 3.4),
        dict(at=-2.45, w=1.05, head=2.95, kind='glass', panes=1),
        dict(at=-1.35, w=1.35, head=2.95, kind='door', mat='teak', style='glass', hinge='a', swing=1, label='咖啡馆大门', angle=1.45),
        dict(at=0.0, w=1.35, head=2.95, kind='door', mat='teak', style='glass', hinge='b', swing=1, label='咖啡馆大门', angle=1.45),
        dict(at=1.4, w=1.05, head=2.95, kind='glass', panes=1),
        *arches((3.7, 6.4, 9.1), 2.35, 0.42, 3.4)])
    # canopy over the entrance on two slim posts
    v.slab(-3.0, 8.15, 3.0, 10.4, 3.32, 0.16, 'concrete', T, edge='teak', lm_top=0.12, collide=False)
    v.trim.box(-3.03, 3.3, 8.16, 3.03, 3.36, 10.43, 'bronze')
    for x in (-2.8, 2.8):
        v.column(x, 10.2, F0, 3.16, 0.14, 'teak')

    # ------------------------------------------------------------ ground floor, inside
    v.wall(CX1, -8, CX1, RUN0, F0, C0, INT, (P, W))
    v.block(CX0 + 0.08, F0, LAND, CX1 - 0.08, 1.85, RUN1, P, skip='D', lm=0.3)                     # under the half landing
    v.wall(5, -8, 5, -3, F0, C0, INT, (W, 'bath_tile'), openings=[dict(at=-6.7, w=1.0, head=2.3, kind='door', mat='walnut', hinge='a', swing=1, label='面包房门')])
    v.wall(5, -3, 12, -3, F0, C0, INT, ('bath_tile', W), openings=[dict(at=6.0, w=5.0, sill=1.05, head=2.75, kind='glass', panes=4)])
    for (x, z) in ((-3.85, -0.85), (3.05, -0.85), (-3.85, 3.65), (3.05, 3.65)):
        v.column(x, z, F0, C0, 0.3, 'oak')
        v.trim.box(x - 0.19, F0, z - 0.19, x + 0.19, F0 + 0.14, z + 0.19, 'walnut')
        v.trim.box(x - 0.2, C0 - 0.16, z - 0.2, x + 0.2, C0, z + 0.2, 'oak')
    v.finish(-8.0, -7.85, 4.9, -1.9, F0 + 0.012, 'terrazzo')                                       # behind and before the counter
    v.finish(-11.85, -1.9, 11.85, 7.85, F0 + 0.012, 'wood_floor')
    v.finish(-8.0, -1.96, 11.85, -1.9, F0 + 0.014, 'brass')
    v.finish(5.08, -2.92, 11.85, -1.9, F0 + 0.012, 'terrazzo')
    v.finish(5.08, -7.85, 11.85, -3.08, F0 + 0.012, 'bath_tile')                                   # bakery
    v.ceiling(-8.0, -7.8, 4.9, -3.0, C0, T)
    for x in (-10.4, -7.9, -5.4, 4.7, 7.3, 9.9):                                                   # oak beams over the front seats
        v.trim.box(x - 0.09, C0 - 0.2, -1.6, x + 0.09, C0, 7.85, 'oak', skip='U', rot=True)

    # ------------------------------------------------------------ first floor
    v.slab(-12, -8, 12, 8, F1, 0.3, 'wood_floor', 'ceiling', edge=P, holes=[VOID, WELL])
    v.slab(-12.3, 5.1, 12.3, 8.32, F1 + 0.03, 0.03, 'deck', None, edge='teak', lm_top=0.6, collide=False)
    v.balustrade(-12.1, 8.15, 12.1, 8.15, F1 + 0.03)
    v.balustrade(-12.1, 5.2, -12.1, 8.15, F1 + 0.03)
    v.balustrade(12.1, 5.2, 12.1, 8.15, F1 + 0.03)
    v.balustrade(VOID[0], VOID[1], VOID[2], VOID[1], F1)
    v.balustrade(VOID[0], VOID[3], VOID[2], VOID[3], F1)
    v.balustrade(VOID[0], VOID[1], VOID[0], VOID[3], F1)
    v.balustrade(VOID[2], VOID[1], VOID[2], VOID[3], F1)
    v.wall(-12, -8, 6.2, -8, F1, C1, EXT, (P, W), lm=(0.4, 1), lod='-', openings=[
        dict(at=x, w=1.6, sill=2.55, head=3.1, kind='glass', panes=2) for x in (-7.4, -4.8, -2.2, 0.4, 3.0)])
    v.wall(6.2, -8, 12, -8, F1, C1, EXT, (P, 'bath_tile'), lm=(0.4, 1), lod='-', openings=[
        dict(at=7.1, w=1.0, sill=1.9, head=2.9, kind='glass', panes=1, round=True), dict(at=10.0, w=1.0, sill=1.9, head=2.9, kind='glass', panes=1, round=True)])
    v.wall(-12, -8, -12, 5, F1, C1, EXT, (P, W), lm=(0.5, 1), lod='-', openings=[
        dict(at=-7.55, w=1.1, sill=2.2, head=3.3, kind='glass', panes=1, round=True), *arches((-1.8, 1.4), 2.2, 0.5, 3.0)])
    v.wall(12, -8, 12, 5, F1, C1, EXT, (W, P), lm=(1, 0.5), lod='+', openings=arches((-4.0, -1.1, 1.8), 2.2, 0.5, 3.0))
    for x in (-12, -4, 4, 12):
        v.block(max(x - 0.25, -12.15), F1, 4.8, min(x + 0.25, 12.15), C1, 5.2, P, skip='UD', lm=0.5)
    v.wall(-11.75, 5, -4.25, 5, F1, C1, INT, (P, P), openings=[dict(at=-11.75, w=7.5, head=3.05, kind='slider', panels=6, slide={2: -1, 3: 1})])
    v.wall(-3.75, 5, 3.75, 5, F1, C1, INT, (P, P), openings=[dict(at=-3.75, w=7.5, head=3.05, kind='glass', panes=5)])
    v.wall(4.25, 5, 11.75, 5, F1, C1, INT, (P, P), openings=[dict(at=4.25, w=7.5, head=3.05, kind='slider', panels=6, slide={2: -1, 3: 1})])
    v.wall(CX1, -8, CX1, RUN0, F1, C1, INT, (P, W))
    v.wall(6.2, -8, 6.2, -4.5, F1, C1, INT, (W, 'bath_tile'))
    v.wall(9.1, -8, 9.1, -4.5, F1, C1, INT, ('bath_tile', 'bath_tile'))
    v.wall(6.2, -4.5, 12, -4.5, F1, C1, INT, ('bath_tile', W), openings=[
        dict(at=7.4, w=0.9, head=2.3, kind='door', mat='walnut', hinge='a', swing=-1, label='洗手间门'),
        dict(at=9.3, w=0.9, head=2.3, kind='door', mat='walnut', hinge='b', swing=-1, label='洗手间门')])
    v.finish(6.28, -7.85, 11.85, -4.58, F1 + 0.012, 'terrazzo')
    v.ceiling(-8.0, -7.8, 6.1, -0.9, C1, T)

    # ------------------------------------------------------------ second floor: glass tea room between two terraces
    v.slab(-12, -8, 12, 5, F2, 0.3, 'wood_floor', 'ceiling', edge=P, holes=[WELL], lod='side')
    v.slab(4.15, -8.3, 12.35, 5.35, F2 + 0.03, 0.03, 'deck', None, edge='teak', lm_top=0.6, collide=False)
    v.slab(-12.35, 2.12, 4.15, 5.35, F2 + 0.03, 0.03, 'deck', None, edge='teak', lm_top=0.6, collide=False)
    v.balustrade(-12.2, 5.2, 12.2, 5.2, F2 + 0.03)
    v.balustrade(-12.2, 2.2, -12.2, 5.2, F2 + 0.03)
    v.balustrade(12.2, -8.15, 12.2, 5.2, F2 + 0.03)
    v.balustrade(4.2, -8.15, 12.2, -8.15, F2 + 0.03)
    v.wall(-12, -8, 4, -8, F2, C2, EXT, (P, W), lm=(0.4, 1), lod='-', openings=arches((-7.1, -4.2, -1.3, 1.5), 2.0, 0.7, 2.85))
    v.wall(-12, -8, -12, 2, F2, C2, EXT, (P, W), lm=(0.5, 1), lod='-', openings=[
        dict(at=-7.55, w=1.1, sill=2.0, head=3.1, kind='glass', panes=1, round=True), *arches((-2.0,), 2.2, 0.5, 2.85)])
    for (x, z) in ((-12, 2), (4, 2), (4, -8), (-4, 2)):
        v.column(x, z, F2, C2, 0.32, P)
    v.wall(4, -7.84, 4, 1.84, F2, C2, INT, (P, P), openings=[dict(at=-7.84, w=9.68, head=2.95, kind='slider', panels=6, slide={2: -1, 3: 1})])
    v.wall(-11.84, 2, -4.16, 2, F2, C2, INT, (P, P), openings=[dict(at=-11.84, w=7.68, head=2.95, kind='slider', panels=6, slide={2: -1, 3: 1})])
    v.wall(-3.84, 2, 3.84, 2, F2, C2, INT, (P, P), openings=[dict(at=-3.84, w=7.68, head=2.95, kind='slider', panels=6, slide={2: -1, 3: 1})])
    v.wall(CX1, -8, CX1, RUN0, F2, C2, INT, (P, W))
    v.ceiling(-8.0, -7.8, 3.8, 1.8, C2, T)
    pergola(v, 5.4, 11.4, (-7.4, -3.4, 0.6), F2, 2.75, -8.0, 1.2)

    # ------------------------------------------------------------ roof garden
    v.slab(-12.6, -8.6, 4.6, 2.6, RF, 0.3, 'deck', 'ceiling', edge='bronze', holes=[WELL], lm_top=0.6, lm_bottom=0.6, lod='side', shade=True)
    v.balustrade(-12.4, 2.4, 4.4, 2.4, RF)
    v.balustrade(-12.4, -8.4, 4.4, -8.4, RF)
    v.balustrade(4.4, -8.4, 4.4, 2.4, RF)
    v.balustrade(-12.4, -8.4, -12.4, 2.4, RF)
    # stair pavilion: three walls and a flat roof, open towards the garden
    v.wall(-12, -8, CX1, -8, RF, RF + 2.7, EXT, (P, W), lm=(0.4, 0.8), lod='-')
    v.wall(-12, -8, -12, RUN0 + 0.5, RF, RF + 2.7, EXT, (P, W), lm=(0.5, 0.8), lod='-', openings=[dict(at=-6.4, w=1.3, sill=0.95, head=2.25, kind='glass', panes=1, round=True)])
    v.wall(CX1, -8, CX1, RUN0 + 0.5, RF, RF + 2.7, 0.3, (W, P), lm=(0.6, 0.5), lod='+')
    v.slab(-12.6, -8.6, CX1 + 0.6, RUN0 + 1.5, RF + 2.95, 0.25, 'roof', T, edge='bronze', lm_top=0.1, lm_bottom=0.6, lod='side', shade=True)
    v.balustrade(CX0 + 0.1, RUN0, A1 + 0.1, RUN0, RF)                                              # the open half of the well
    for (a, c, b, d) in ((-6.9, -8.2, 4.2, -7.5), (3.5, -7.3, 4.2, -2.4), (-7.2, 1.55, -1.2, 2.2), (0.4, 1.55, 4.2, 2.2)):
        v.block(a, RF, c, b, RF + 0.45, d, TR, skip='D', lm=0.4, mats={'U': 'soil'})
        v.planting(a, c, b, d, RF + 0.45, seed=int(a * 5 + c) + 90)

    # ------------------------------------------------------------ stairs, bottom to top
    flights(v, F0, F1, 12)
    flights(v, F1, F2, 11)
    flights(v, F2, RF, 10)

    # ------------------------------------------------------------ far-away stand-in (the walls above add themselves)
    L = v.lod
    for (a, b) in ((-11.5, -3.7), (3.7, 11.5)):
        L.box(a, 0.42, 8.15, b, 3.3, 8.17, 'glass')
    L.box(-11.75, F1, 4.9, 11.75, C1, 5.1, 'glass')
    L.box(-11.8, F2, 1.9, 4.0, C2, 2.1, 'glass')
    L.box(3.9, F2, -7.8, 4.1, C2, 1.9, 'glass')
    L.box(5.0, F2 + 2.75, -8.0, 11.8, F2 + 3.05, 1.2, 'teak')
