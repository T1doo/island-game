"""「长浪滩酒店」: beach hotel on the surf shore, 36 x 16 m, four storeys and a roof terrace (+z looks east over the breakers).

Ground floor: lobby under a two-storey hall, reception, beach bar and breakfast room, island shop; pool terrace in front.
First and second floor: four guest rooms each, every one with its bathroom and a sea balcony, and a lounge in the middle.
Third floor: two corner suites with bath tubs by the sea and a sky lounge between them.  Roof: sunset bar, loungers, garden.
"""
from arch import Villa

F0, F1, F2, F3, RF = 0.0, 4.4, 7.9, 11.4, 14.9          # floor levels (RF: the roof terrace)
C0, C1, C2, C3 = 4.1, 7.6, 11.1, 14.6                   # undersides of the slabs above
EXT, INT = 0.3, 0.16
PROBE_BOUNDS = (-19.5, -0.6, -9.0, 19.5, 17.8, 25.0)

ZB, ZF = -2.6, 8.0                                      # back wall of the wings, sea front
ZR = -0.7                                               # corridor | rooms
XR = (6.0, 12.0, 18.0)                                  # the walls between the guest rooms, mirrored to the west
# stair tower behind the lobby: two flights side by side running north, the half landing against the back wall
CX0, CX1 = -1.95, 1.95
A0, A1, B0, B1 = -1.75, -0.1, 0.1, 1.75
RUN0, RUN1, LAND = -2.6, -6.0, -7.85
WELL = (CX0 + 0.08, LAND - 0.05, CX1 - 0.08, RUN0)
HALL = (-4.6, 1.6, 4.6, 7.4)                            # the opening above the lobby
POOL = (-13.0, 12.6, 1.0, 19.4)


def build():
    v = Villa('hotel')
    shell(v)
    import hotel_items  # noqa: F401  (pieces only the hotel has)
    import villa_hotel_rooms
    villa_hotel_rooms.furnish(v)
    v.col.extra['indoor'] = [[-18, ZB, 18, ZF], [-2, -8, 2, ZB]]
    v.col.extra['kit'] = 'hotel_kit'
    return v


def flights(v, y0, y1, n):
    """One storey of the stair: flight A up to the half landing, flight B back to the floor above."""
    mid = (y0 + y1) / 2
    v.stair(A0, A1, RUN0, RUN1, y0, mid, n, axis='z', open_sides=('+',))
    v.slab(CX0 + 0.08, LAND, CX1 - 0.08, RUN1, mid, 0.15, 'teak', 'ceiling', edge='black_metal', lm_top=0.6, lm_bottom=0.4)
    v.stair(B0, B1, RUN1, RUN0, mid, y1, n, axis='z', open_sides=('-',))


def shell(v):
    S, P, T, W, TR = 'stone', 'plaster', 'slat', 'plaster_warm', 'travertine'
    # ------------------------------------------------------------ plinth, pool terrace, steps
    v.slab(-18.15, ZB - 0.15, 18.15, ZF, F0, 0.3, 'floor_stone', 'concrete', edge=S, lm_bottom=0, skip='D')
    v.slab(CX0 - 0.2, -8.15, CX1 + 0.2, ZB - 0.15, F0, 0.3, 'floor_stone', 'concrete', edge=S, lm_bottom=0, skip='D')
    v.slab(-19.0, ZF, 19.0, 24.0, F0, 0.3, 'floor_stone', 'concrete', edge=TR, holes=[POOL], lm_top=0.75, lm_bottom=0, skip='D', lod='top')
    v.pool(*POOL, top=F0, depth=1.5, level=-0.12, steps='W')
    v.finish(3.4, 10.8, 17.6, 23.0, F0 + 0.02, 'deck', t=0.03, lm=0.8)
    for (a, c, b, d) in ((-19.0, 23.7, 19.0, 24.0), (-19.0, 8.0, -18.7, 23.7), (18.7, 8.0, 19.0, 23.7), (-19.0, 7.7, -18.15, 8.0), (18.15, 7.7, 19.0, 8.0),
                         (-18.15, ZB - 0.15, -2.15, ZB + 0.15), (2.15, ZB - 0.15, 18.15, ZB + 0.15), (-18.15, ZB + 0.15, -17.85, 7.7), (17.85, ZB + 0.15, 18.15, 7.7),
                         (-2.15, -8.15, 2.15, -7.85), (-2.15, -7.85, -1.85, ZB + 0.15), (1.85, -7.85, 2.15, ZB + 0.15)):
        v.block(a, -3.0, c, b, F0 - 0.3, d, S, skip='UD', lm=0.35, lod=True)
    for k in range(9):                                                     # to the sand: a wide flight in the middle, one towards the surf huts
        v.block(3.0, -3.0, 24.0 + k * 0.34, 9.0, F0 - 0.16 * (k + 1), 24.34 + k * 0.34, TR, skip='D', lm=0.4)
        v.block(19.0 + k * 0.34, -3.0, 10.5, 19.34 + k * 0.34, F0 - 0.16 * (k + 1), 14.5, TR, skip='D', lm=0.4)
    v.balustrade(-18.9, 23.9, 2.9, 23.9, F0)
    v.balustrade(9.1, 23.9, 18.9, 23.9, F0)
    v.balustrade(-18.9, 8.1, -18.9, 23.9, F0)
    v.balustrade(18.9, 8.1, 18.9, 10.4, F0)
    v.balustrade(18.9, 14.6, 18.9, 23.9, F0)
    for (a, c, b, d) in ((-18.6, 11.6, -17.2, 14.6), (-18.6, 20.4, -17.2, 23.4), (2.2, 12.6, 2.75, 19.4), (12.6, 8.35, 17.4, 8.95)):
        v.block(a, F0, c, b, F0 + 0.5, d, S, skip='D', lm=0.45, mats={'U': 'soil'})
        v.planting(a, c, b, d, F0 + 0.5, seed=int(a * 3) + 70)

    # ------------------------------------------------------------ outside walls, storey by storey
    for (y0, y1) in ((F0, C0), (F1, C1), (F2, C2), (F3, C3)):
        ground = y0 == F0
        hill = [dict(at=x, w=2.0, sill=1.0, head=2.9, kind='glass', panes=2) for x in (-16.6, -13.3, -10.0, -6.7, 4.7, 8.0, 11.3, 14.6)]
        if ground:                                                          # clear of the bar and the reception
            hill = [dict(hill[0], at=x) for x in (-16.6, 9.6)]
        west = [o for o in hill if o['at'] < 0]
        east = [o for o in hill if o['at'] > 0]
        v.wall(-18, ZB, CX0, ZB, y0, y1, EXT, (P, W), lm=(0.4, 1), lod='-', openings=west)
        v.wall(CX1, ZB, 18, ZB, y0, y1, EXT, (P, W), lm=(0.4, 1), lod='-', openings=[
            dict(at=13.6, w=1.0, head=2.3, kind='door', mat='teak', hinge='a', swing=-1, label='员工通道'), *east] if ground else east)
        mid = y0 + (y1 + 0.3 - y0) / 2 - y0
        v.wall(CX0, -8, CX1, -8, y0, y1, EXT, (P, W), lm=(0.4, 1), lod='-', openings=[dict(at=-0.55, w=1.1, sill=mid + 0.2, head=mid + 1.3, kind='glass', panes=1, round=True)])
        v.wall(CX0, -8, CX0, ZB, y0, y1, EXT, (P, W), lm=(0.4, 1), lod='-')
        v.wall(CX1, -8, CX1, ZB, y0, y1, EXT, (W, P), lm=(1, 0.4), lod='+')
        if ground:
            v.wall(-18, ZB, -18, ZF, y0, y1, EXT, (P, W), lm=(0.4, 1), lod='-', openings=[dict(at=x, w=2.3, sill=0.45, head=3.5, kind='glass', panes=2, vault=1.0, transoms=(2.05,)) for x in (-1.6, 1.6, 4.8)])
            v.wall(18, ZB, 18, ZF, y0, y1, EXT, (W, P), lm=(1, 0.4), lod='+', openings=[dict(at=x, w=2.3, sill=0.45, head=3.5, kind='glass', panes=2, vault=1.0, transoms=(2.05,)) for x in (1.6, 4.8)])
        else:
            end = [dict(at=-2.1, w=1.0, sill=0.9, head=2.9, kind='glass', panes=1), dict(at=0.5, w=1.1, sill=1.6, head=2.7, kind='glass', panes=1), dict(at=6.0, w=1.4, sill=0.95, head=2.9, kind='glass', panes=1)]
            v.wall(-18, ZB, -18, ZF, y0, y1, EXT, (P, W), lm=(0.4, 1), lod='-', openings=[dict(o) for o in end])
            v.wall(18, ZB, 18, ZF, y0, y1, EXT, (W, P), lm=(1, 0.4), lod='+', openings=[dict(o) for o in end])
    for y in (F1, F2, F3):                                                  # string courses, corner stones
        for (x0, z0, x1, z1, out) in ((-18.17, ZB, CX0, ZB, -1), (CX1, ZB, 18.17, ZB, -1), (-18, ZB - 0.17, -18, ZF + 0.17, -1), (18, ZB - 0.17, 18, ZF + 0.17, 1),
                                      (CX0 - 0.17, -8, CX1 + 0.17, -8, -1), (CX0, -8.17, CX0, ZB, -1), (CX1, -8.17, CX1, ZB, 1)):
            v.band(x0, z0, x1, z1, y - 0.32, y + 0.05, out)
    for (y0, y1) in ((F0, F1 - 0.32), (F1 + 0.05, F2 - 0.32), (F2 + 0.05, F3 - 0.32), (F3 + 0.05, C3)):
        for (x, z, sx, sz) in ((-18, ZB, -1, -1), (18, ZB, 1, -1), (CX0, -8, -1, -1), (CX1, -8, 1, -1)):
            v.quoin(x, z, y0, y1, sx, sz)

    # ------------------------------------------------------------ sea front, ground floor: arcade of glass doors
    for x in (-18.0, -12.0, -6.0, 6.0, 12.0, 18.0):
        v.block(max(x - 0.35, -18.15), F0, 7.7, min(x + 0.35, 18.15), C0, 8.3, S, skip='UD', lm=0.45, lod=True)
    for (a, b, sl) in ((-17.65, -12.35, True), (-11.65, -6.35, True), (6.35, 11.65, True), (12.35, 17.65, False)):
        op = dict(at=a, w=b - a, head=3.6, kind='slider', panels=4, slide={1: -1, 2: 1}) if sl else dict(at=a, w=b - a, head=3.6, kind='glass', panes=4)
        v.wall(a, ZF, b, ZF, F0, C0, 0.16, (P, P), openings=[op])
    v.wall(-5.65, ZF, 5.65, ZF, F0, C0, EXT, (W, P), lm=(1, 0.6), lod='+', openings=[
        dict(at=-5.3, w=3.4, head=3.5, kind='glass', panes=3),
        dict(at=-1.4, w=1.4, head=3.0, kind='door', mat='teak', style='glass', hinge='a', swing=1, label='酒店大门', angle=1.45),
        dict(at=0.0, w=1.4, head=3.0, kind='door', mat='teak', style='glass', hinge='b', swing=1, label='酒店大门', angle=1.45),
        dict(at=1.9, w=3.4, head=3.5, kind='glass', panes=3)])

    # ------------------------------------------------------------ ground floor, inside
    v.wall(-6, ZB, -6, ZF - 0.3, F0, C0, INT, (W, W), openings=[dict(at=-0.4, w=3.2, head=3.0, kind='open')])      # bar | lobby
    v.wall(12, ZB, 12, ZF - 0.3, F0, C0, INT, (W, W), openings=[                                                     # lobby | office, shop
        dict(at=-1.6, w=1.0, head=2.3, kind='door', mat='walnut', hinge='a', swing=1, label='办公室门'), dict(at=2.2, w=3.0, head=3.0, kind='open')])
    v.wall(12, 1.0, 18, 1.0, F0, C0, INT, (W, W))
    v.wall(-18, 0.6, -12.92, 0.6, F0, C0, INT, ('bath_tile', W), openings=[dict(at=-17.0, w=3.0, sill=1.05, head=2.4, kind='open')])
    v.wall(-13.0, ZB, -13.0, 0.52, F0, C0, INT, ('bath_tile', W), openings=[dict(at=-1.5, w=1.0, head=2.3, kind='door', mat='walnut', hinge='a', swing=-1, label='厨房门')])
    v.block(CX0 + 0.15, F0, LAND, CX1 - 0.15, 2.05, RUN1, P, skip='D', lm=0.3)                                     # under the half landing
    for x in (-4.95, 4.95):
        for z in (1.25, 7.0):
            v.column(x, z, F0, C1, 0.42, S)
    v.finish(-5.92, ZB + 0.15, 11.92, 7.85, F0 + 0.012, 'marble')                                                 # lobby
    v.finish(-17.85, 0.68, -6.08, 7.85, F0 + 0.012, 'wood_floor')
    v.finish(-12.92, ZB + 0.15, -6.08, 0.68, F0 + 0.012, 'wood_floor')
    v.finish(-17.85, ZB + 0.15, -13.08, 0.52, F0 + 0.012, 'bath_tile')
    v.finish(12.08, ZB + 0.15, 17.85, 7.85, F0 + 0.012, 'wood_floor')
    v.ceiling(-17.8, 0.7, -6.1, 7.6, C0, T)
    v.ceiling(12.1, 1.1, 17.8, 7.6, C0, T)
    v.ceiling(5.3, ZB + 0.2, 11.9, 7.6, C0, T)

    # ------------------------------------------------------------ floors above
    v.slab(-18, ZB, 18, ZF, F1, 0.3, 'wood_floor', 'ceiling', edge=P, holes=[HALL])
    v.slab(-18, ZB, 18, ZF, F2, 0.3, 'wood_floor', 'ceiling', edge=P)
    v.slab(-18, ZB, 18, ZF, F3, 0.3, 'wood_floor', 'ceiling', edge=P)
    for y in (F1, F2, F3):                                                 # the tower's landing in front of the stairs belongs to the corridor
        for (a, b) in ((-18.0, -6.0), (6.0, 18.0)):                        # sea balconies, one per room
            v.slab(a - (0.3 if a < 0 else 0), ZF, b + (0.3 if b > 0 else 0), 10.3, y, 0.22, 'deck', T, edge='teak', lm_top=0.6, lm_bottom=0.4, lod='side')
            v.balustrade(a - (0.2 if a < 0 else -0.1), 10.2, b + (0.2 if b > 0 else -0.1), 10.2, y)
            for x in ((a - 0.2, b - 0.1) if a < 0 else (a + 0.1, b + 0.2)):
                v.balustrade(x, 8.1, x, 10.2, y)
        if y != F3:                                                         # slatted screens between neighbouring balconies
            for x in (-12.0, 12.0):
                for k in range(14):
                    z = 8.3 + k * 0.137
                    v.trim.box(x - 0.03, y + 0.06, z, x + 0.03, y + 2.0, z + 0.06, 'teak', rot=True)
                for q in (0.1, 1.9):
                    v.trim.box(x - 0.045, y + q, 8.24, x + 0.045, y + q + 0.07, 10.2, 'teak')
                v.col.box(x - 0.15, y, 8.2, x + 0.15, y + 2.0, 10.25)
    v.balustrade(HALL[0], HALL[1], HALL[2], HALL[1], F1)
    v.balustrade(HALL[0], HALL[1], HALL[0], HALL[3] + 0.4, F1)
    v.balustrade(HALL[2], HALL[1], HALL[2], HALL[3] + 0.4, F1)
    for (y0, y1, k) in ((F1, C1, 1), (F2, C2, 2), (F3, C3, 3)):
        suites = k == 3
        # corridor wall with the room doors
        doors_w = [dict(at=x, w=1.0, head=2.3, kind='door', mat='walnut', hinge=h, swing=1, label=lb) for (x, h, lb) in
                   (((-7.6, 'b', '「听浪」套房'),) if suites else ((-13.6, 'b', f'{k + 1}01 房门'), (-7.6, 'b', f'{k + 1}02 房门')))]
        doors_e = [dict(at=x, w=1.0, head=2.3, kind='door', mat='walnut', hinge=h, swing=1, label=lb) for (x, h, lb) in
                   (((6.6, 'a', '「日出」套房'),) if suites else ((6.6, 'a', f'{k + 1}03 房门'), (12.6, 'a', f'{k + 1}04 房门')))]
        v.wall(-18, ZR, -6, ZR, y0, y1, INT, (W, P), openings=doors_w)
        v.wall(6, ZR, 18, ZR, y0, y1, INT, (W, P), openings=doors_e)
        v.wall(-6, ZR, -6, ZF, y0, y1, INT, (P, T), tile=1.5)
        v.wall(6, ZR, 6, ZF, y0, y1, INT, (T, P), tile=1.5)
        if not suites:
            v.wall(-12, ZR, -12, ZF, y0, y1, INT, (P, P))
            v.wall(12, ZR, 12, ZF, y0, y1, INT, (P, P))
        for sx in (-1, 1):
            for r in range(1 if suites else 2):
                # bathroom in the corner by the corridor, on the side away from the middle
                x0 = 6.0 + r * 6.0
                far = 18.0 if suites else x0 + 6.0
                bx = far - (4.2 if suites else 3.7)
                bz = 3.0 if suites else 2.3
                a, b = sorted((sx * bx, sx * far))
                v.wall(sx * bx, ZR, sx * bx, bz - 0.08, y0, y1, INT, ('bath_tile', P) if sx < 0 else (P, 'bath_tile'), openings=[
                    dict(at=0.2, w=0.9, head=2.3, kind='door', mat='walnut', hinge='b', swing=-sx, label='浴室门')])
                v.wall(a - (0.08 if sx > 0 else 0), bz, b + (0.08 if sx < 0 else 0), bz, y0, y1, INT, ('bath_tile', P), cap=P)
                v.finish(a + 0.08, ZR + 0.08, b - (0.15 if sx > 0 and far == 18 else 0.08), bz - 0.08, y0 + 0.012, 'terrazzo')
        # sea front: stone piers between the rooms, sliding glass in front of each
        for x in (-18, -12, -6, 6, 12, 18):
            if suites and abs(x) == 12:
                continue
            v.block(max(x - 0.25, -18.15), y0, 7.8, min(x + 0.25, 18.15), y1, 8.2, P, skip='UD', lm=0.5)
        spans = ((-17.75, -6.25), (6.25, 17.75)) if suites else ((-17.75, -12.25), (-11.75, -6.25), (6.25, 11.75), (12.25, 17.75))
        for (a, b) in spans:
            n = 8 if suites else 4
            v.wall(a, ZF, b, ZF, y0, y1, INT, (P, P), openings=[dict(at=a, w=b - a, head=y1 - y0 - 0.35, kind='slider', panels=n, slide={n // 2 - 1: -1, n // 2: 1})])
        v.wall(-5.75, ZF, 5.75, ZF, y0, y1, INT, (P, P), openings=[dict(at=-5.75, w=11.5, head=y1 - y0 - (0.0 if k == 1 else 0.35), kind='glass', panes=7)])
        for (a, b) in ((-18, -6), (6, 18)):
            v.finish(a + (0.15 if a < 0 else 0.0), ZB + 0.15, b - (0.15 if b > 0 else 0.0), ZR - 0.08, y0 + 0.012, 'carpet', tile=1.6)
        v.finish(-6.0, ZB + 0.15, 6.0, ZR - 0.08, y0 + 0.012, 'carpet', tile=1.6)
    for y in (F2, F3):                                                      # flower ledge over the lobby glass
        v.slab(-5.9, 8.08, 5.9, 8.7, y, 0.25, TR, T, edge=TR, lm_top=0.3, lm_bottom=0.4)
    v.slab(-6.0, 8.15, 6.0, 11.2, F1 - 0.1, 0.22, 'concrete', T, edge='teak', lm_top=0.15, lm_bottom=0.5, collide=False)   # entrance canopy
    v.trim.box(-6.03, F1 - 0.36, 8.2, 6.03, F1 - 0.3, 11.23, 'bronze')
    for x in (-5.6, 5.6):
        v.column(x, 10.9, F0, F1 - 0.32, 0.26, S)

    # ------------------------------------------------------------ roof terrace
    v.slab(-18.4, ZB - 0.4, 18.4, 10.6, RF, 0.3, 'deck', 'ceiling', edge='bronze', holes=[WELL], lm_top=0.6, lm_bottom=0.6, lod='side', shade=True)
    v.balustrade(-18.2, 10.4, 18.2, 10.4, RF)
    v.balustrade(-18.2, ZB - 0.2, -18.2, 10.4, RF)
    v.balustrade(18.2, ZB - 0.2, 18.2, 10.4, RF)
    v.balustrade(-18.2, ZB - 0.2, CX0 - 0.2, ZB - 0.2, RF)
    v.balustrade(CX1 + 0.2, ZB - 0.2, 18.2, ZB - 0.2, RF)
    v.wall(CX0, -8, CX1, -8, RF, RF + 2.7, EXT, (P, W), lm=(0.4, 0.8), lod='-')
    v.wall(CX0, -8, CX0, ZB + 0.3, RF, RF + 2.7, EXT, (P, W), lm=(0.4, 0.8), lod='-')
    v.wall(CX1, -8, CX1, ZB + 0.3, RF, RF + 2.7, EXT, (W, P), lm=(0.8, 0.4), lod='+')
    v.slab(CX0 - 0.6, -8.6, CX1 + 0.6, ZB + 1.4, RF + 2.95, 0.25, 'roof', T, edge='bronze', lm_top=0.1, lm_bottom=0.6, lod='side', shade=True)
    v.balustrade(CX0 + 0.1, RUN0, A1 + 0.05, RUN0, RF)                                              # the open half of the well
    for (a, c, b, d) in ((-17.9, -2.4, -9.0, -1.7), (9.0, -2.4, 17.9, -1.7), (-17.9, 9.4, -12.4, 10.1), (-5.0, 9.4, 5.0, 10.1), (12.4, 9.4, 17.9, 10.1)):
        v.block(a, RF, c, b, RF + 0.45, d, TR, skip='D', lm=0.4, mats={'U': 'soil'})
        v.planting(a, c, b, d, RF + 0.45, seed=int(a * 5 + c) + 130)
    # pergolas over the roof bar and over the sofas by the fire
    for (xs, z0, z1) in (((7.0, 11.0, 15.0), 0.0, 5.6), ((-14.9, -11.0, -7.1), -0.7, 5.6)):
        for x in xs:
            for z in (z0, z1):
                v.trim.box(x - 0.08, RF, z - 0.08, x + 0.08, RF + 2.75, z + 0.08, 'teak')
                v.trim.box(x - 0.11, RF, z - 0.11, x + 0.11, RF + 0.12, z + 0.11, TR)
                v.col.box(x - 0.15, RF, z - 0.15, x + 0.15, RF + 2.75, z + 0.15)
        for z in (z0, z1):
            for q in (-0.11, 0.06):
                v.trim.box(xs[0] - 0.5, RF + 2.73, z + q, xs[2] + 0.5, RF + 2.93, z + q + 0.05, 'teak')
        for k in range(28):
            x = xs[0] - 0.4 + k * (xs[2] - xs[0] + 0.8) / 27
            v.trim.box(x - 0.03, RF + 2.93, z0 - 0.5, x + 0.03, RF + 3.07, z1 + 0.5, 'teak', rot=True)
    v.block(-2.6, RF, 1.7, 2.6, RF + 0.45, 3.1, TR, skip='D', lm=0.4, mats={'U': 'soil'})                         # island bed between them
    v.planting(-2.6, 1.7, 2.6, 3.1, RF + 0.45, seed=211)

    # ------------------------------------------------------------ the stair tower's own floors, and the stairs
    flights(v, F0, F1, 13)
    flights(v, F1, F2, 10)
    flights(v, F2, F3, 10)
    flights(v, F3, RF, 10)

    # ------------------------------------------------------------ far-away stand-in (walls add themselves)
    L = v.lod
    for (y0, y1) in ((F0, C0), (F1, C1), (F2, C2), (F3, C3)):
        L.box(-17.9, y0, 7.85, 17.9, y1, 8.0, 'glass')
    L.box(POOL[0], F0 - 0.3, POOL[1], POOL[2], F0 - 0.12, POOL[3], 'pool_tile')
    L.box(6.5, RF + 2.75, -0.5, 15.5, RF + 3.07, 6.1, 'teak')
