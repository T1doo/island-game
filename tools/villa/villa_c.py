"""Villa C, 「悬崖小屋」: a timber cabin of four levels hung over the north cliff, 12 x 21 m, the front (+z) over the sea.

Lower level (F-1): hung under the living room outside the cliff: bar lounge, sauna, a deck with a glass floor and a hot tub.
Ground floor: entrance, stairs, kitchen, dining, bathroom; the living room is open to the ridge with a gable of glass.
First floor: sleeping gallery looking down on the living room, bathroom, dressing corner.
Loft: under the ridge, low beds below the roof windows, telescope.
"""
import math

from arch import Villa

FB, F0, F1, F2 = -3.3, 0.0, 3.3, 6.5       # floor levels: lower, ground, first, loft
CB, C0, C1 = -0.3, 3.0, 6.22               # ceilings
EXT, INT = 0.3, 0.16
W = 6.0                                    # half width, to the middle of the side walls
ZB, ZF = -6.0, 15.0                        # back wall, glass front
Z1, Z2 = 8.0, 3.0                          # where the first floor and the loft end (open to the living room)
RIDGE, PITCH = 11.25, 0.6                  # underside of the roof at the ridge, fall per metre
PROBE_BOUNDS = (-7.5, -4.2, -9.0, 7.5, 12.0, 21.0)


def under(x):
    """Height of the roof's underside."""
    return RIDGE - PITCH * abs(x)


def build():
    v = Villa('c')
    shell(v)
    timber(v)
    below(v)
    import villa_c_rooms
    villa_c_rooms.furnish(v)
    v.col.extra['indoor'] = [[-6, -6, 6, 15], [-5.4, 8.7, 5.4, 16, FB - 0.5, F0 - 0.5]]
    return v


def shell(v):
    K = 'larch_board'
    L, P, X, S = 'larch', 'plaster', 'charred', 'fieldstone'
    # ------------------------------------------------------------ ground floor slab, stone base on the rock
    down = (4.0, 9.6, 5.28, 14.7)                       # stair to the lower level
    v.slab(-W, ZB, W, ZF, F0, 0.3, 'wood_floor', K, edge=X, holes=[down])
    v.slab(-W - 0.15, ZF, W + 0.15, 17.4, F0, 0.2, 'deck', L, edge='bronze', lm_top=0.7, lod='side')
    for (a, c, b, d) in ((-W - 0.22, ZB - 0.22, W + 0.22, ZB + 0.1), (-W - 0.22, ZB, -W + 0.1, 8.68), (W - 0.1, ZB, W + 0.22, 8.68), (-W - 0.22, 8.4, W + 0.22, 8.68)):
        v.block(a, -5.2, c, b, F0 - 0.3 if c > 8 else F0 - 0.004, d, S, skip='D', lm=0.4, lod=True)

    # ------------------------------------------------------------ outside walls
    half = under(W + 0.15)                              # the side walls stop where the roof lands on them
    # back: entrance
    v.wall(-W, ZB, W, ZB, F0, C0, EXT, (X, P), lm=(0.5, 1), lod='-', openings=[
        dict(at=-1.1, w=1.3, head=2.45, kind='door', mat='teak', style='slats', hinge='a', swing=1, label='大门', angle=1.45),
        dict(at=-4.6, w=2.2, sill=0.9, head=2.4, kind='glass', panes=2), dict(at=3.6, w=1.2, sill=1.5, head=2.3, kind='glass', panes=1)])
    v.wall(-W, ZB, W, ZB, F1, C1, EXT, (X, P), lm=(0.5, 1), lod='-', openings=[
        dict(at=-4.6, w=2.2, sill=0.9, head=2.4, kind='glass', panes=2), dict(at=2.8, w=1.8, sill=1.2, head=2.3, kind='glass', panes=2)])
    v.wall(-W, ZB, W, ZB, F2, half, EXT, (X, K), lm=(0.5, 1), lod='-', openings=[])
    q = 1.5
    v.wall(-q, ZB, q, ZB, half, under(q), EXT, (X, K), lm=(0.5, 1), openings=[dict(at=-1.1, w=2.2, sill=0.1, head=1.75, kind='glass', panes=2)], skirt=False)
    v._window_trim(True, ZB, -1.1, 1.1, half + 0.1, half + 1.75, 0.15, -1)
    for z, n, m, lm in ((ZB - 0.15, (0, 0, -1), X, 0.5), (ZB + 0.15, (0, 0, 1), K, 1.0)):
        for s in (-1, 1):
            v.shell.poly([(s * (W + 0.15), half, z), (s * q, half, z), (s * q, under(q), z)], m, lm=lm, normal=n)
        v.shell.poly([(-q, under(q), z), (q, under(q), z), (0, RIDGE, z)], m, lm=lm, normal=n)
    # sides. West: chimney in the living room, windows beside it; east: kitchen and living room windows
    for (x, mats, lm, lod, lows, mids, highs) in (
            (-W, (X, P), (0.5, 1), '-', [dict(at=-0.6, w=1.8, sill=0.3, head=2.4, kind='glass', panes=1), dict(at=5.2, w=2.6, sill=0.5, head=2.4, kind='glass', panes=2), dict(at=12.2, w=2.2, sill=0.5, head=2.4, kind='glass', panes=2)],
             [dict(at=3.9, w=2.8, sill=0.6, head=2.5, kind='glass', panes=2)], [dict(at=12.2, w=2.2, sill=0.6, head=3.6, kind='glass', panes=2)]),
            (W, (P, X), (1, 0.5), '+', [dict(at=-1.9, w=3.6, sill=1.15, head=2.3, kind='glass', panes=3), dict(at=5.0, w=3.0, sill=0.5, head=2.4, kind='glass', panes=2), dict(at=9.8, w=4.4, sill=0.5, head=2.4, kind='glass', panes=3)],
             [dict(at=-4.4, w=1.2, sill=1.4, head=2.4, kind='glass', panes=1), dict(at=3.9, w=2.8, sill=0.6, head=2.5, kind='glass', panes=2)], [dict(at=9.8, w=4.4, sill=0.6, head=3.6, kind='glass', panes=3)])):
        v.wall(x, ZB, x, ZF, F0, C0, EXT, mats, lm=lm, lod=lod, openings=lows)
        v.wall(x, ZB, x, Z1, F1, C1, EXT, mats, lm=lm, lod=lod, openings=mids)
        v.wall(x, Z1, x, ZF, C0, half, EXT, mats, lm=lm, lod=lod, openings=highs, skirt=False)
        v.wall(x, ZB, x, Z1, F2, half, EXT, (mats[0].replace(P, K), mats[1].replace(P, K)), lm=lm, lod=lod, skirt=False)
        out = -1 if x < 0 else 1
        for F in (F1, F2):
            v.band(x, ZB - 0.17, x, Z1 if F == F2 else ZF + 0.17, F - 0.32, F + 0.05, out, mat=L)
        v.block(min(x - 0.15 * out, x + 0.15 * out), C1, ZB, max(x - 0.15 * out, x + 0.15 * out), F2, Z1, L, skip='UD', lm=0.4)
        v.block(min(x - 0.15 * out, x + 0.15 * out), C0, ZB, max(x - 0.15 * out, x + 0.15 * out), F1, Z1, L, skip='UD', lm=0.4)
        v.block(min(x - 0.15 * out, x + 0.15 * out), -0.3, 8.6, max(x - 0.15 * out, x + 0.15 * out), 0.0, ZF + 0.15, L, skip='U', lm=0.4)
    for F in (F1, F2):
        v.band(-W - 0.17, ZB, W + 0.17, ZB, F - 0.32, F + 0.05, -1, mat=L)
    v.wall(-W, ZF, W, ZF, F0, C0 + 0.1, EXT, (P, X), lm=(1, 0.5), openings=[dict(at=-5.7, w=11.4, head=2.95, kind='slider', panels=6, slide={2: -1, 3: 1})])

    # ------------------------------------------------------------ upper floors
    up1, up2 = (-5.9, -3.75, -4.58, 1.55), (-3.36, -3.6, -2.04, 1.5)
    v.slab(-W, ZB, W, Z1, F1, 0.3, 'wood_floor', K, edge=L, holes=[up1])
    v.slab(-W, ZB, W, Z2, F2, 0.28, 'wood_floor', K, edge=L, holes=[up2])
    v.balustrade(-5.85, Z1 - 0.08, 5.85, Z1 - 0.08, F1)
    v.balustrade(-5.85, Z2 - 0.08, 5.85, Z2 - 0.08, F2)
    v.balustrade(-4.56, -3.75, -4.56, 1.55, F1)
    v.balustrade(-5.85, 1.57, -4.56, 1.57, F1)
    v.balustrade(-3.38, -3.6, -3.38, 1.5, F2)
    v.balustrade(-2.02, -3.6, -2.02, 1.5, F2)
    v.balustrade(-3.38, -3.62, -2.02, -3.62, F2)
    v.stair(-5.84, -4.6, 1.5, -3.75, F0, F1, 20, axis='z', tread='larch', open_sides=('+',))
    v.stair(-3.32, -2.08, -3.7, 1.5, F1, F2, 20, axis='z', tread='larch', open_sides=('-', '+'))
    v.stair(4.02, 5.24, 14.7, 9.6, FB, F0, 20, axis='z', tread='larch', open_sides=('-',))
    v.balustrade(3.98, 9.6, 3.98, 14.7, F0)
    v.balustrade(5.3, 9.6, 5.3, 14.7, F0)
    v.balustrade(3.98, 14.72, 5.3, 14.72, F0)

    # ------------------------------------------------------------ rooms
    v.wall(2.4, ZB, 2.4, -3.2, F0, C0, INT, (P, 'bath_tile'), openings=[dict(at=-4.6, w=0.9, head=2.2, kind='door', mat='larch', hinge='a', swing=1, label='浴室门')])
    v.wall(2.4, -3.2, W, -3.2, F0, C0, INT, ('bath_tile', K))
    v.wall(1.2, ZB, 1.2, -0.5, F1, C1, INT, (P, 'terrazzo'), openings=[dict(at=-1.8, w=0.9, head=2.2, kind='door', mat='larch', hinge='b', swing=1, label='浴室门')])
    v.wall(1.2, -0.5, W, -0.5, F1, C1, INT, ('terrazzo', P))
    v.wall(-2.0, 2.85, 2.6, 2.85, F1, C1, INT, (P, K))
    v.finish(2.48, -5.85, 5.85, -3.28, F0 + 0.012, 'terrazzo')
    v.finish(1.28, -5.85, 5.85, -0.58, F1 + 0.012, 'terrazzo')

    # ------------------------------------------------------------ chimney: breast in the living room, stack through the roof
    cx0, cx1, za, zb = -5.85, -5.05, 9.0, 11.5
    oa, ob, sill, top = 9.7, 10.8, 0.36, 1.18
    v.block(cx0, F0, za, cx1, F0 + sill, zb, S, skip='DW')
    v.block(cx0, F0 + sill, za, cx1, F0 + top, oa, S, skip='UDW')
    v.block(cx0, F0 + sill, ob, cx1, F0 + top, zb, S, skip='UDW')
    v.block(cx0, F0 + top, za, cx1, under(cx1) + 0.1, zb, S, skip='UW')
    v.block(cx0, F0 + sill, oa, cx0 + 0.12, F0 + top, ob, 'black', skip='W')
    v.block(cx1, F0, za - 0.2, cx1 + 0.45, F0 + 0.3, zb + 0.2, S, skip='DW')
    v.trim.box(cx1 - 0.02, F0 + 0.3, za - 0.24, cx1 + 0.5, F0 + 0.37, zb + 0.24, 'concrete')
    v.trim.box(cx1 - 0.06, F0 + 1.42, za - 0.12, cx1 + 0.26, F0 + 1.6, zb + 0.12, L)
    v.block(-5.95, under(-5.95), 9.55, -5.05, 11.75, 10.95, S, skip='D', lm=0.4, collide=False, lod=True)
    v.trim.box(-6.03, 11.75, 9.47, -4.97, 11.85, 11.03, 'concrete')
    for x in (-5.72, -5.28):
        v.trim.box(x - 0.13, 11.85, 9.95, x + 0.13, 12.15, 10.55, 'terracotta')

    # ------------------------------------------------------------ porch
    v.slab(-3.0, -8.5, 2.2, ZB - 0.15, F0, 0.2, 'deck', 'concrete', edge=L, lm_bottom=0, skip='D')
    v.block(-2.9, -1.4, -8.4, 2.1, F0 - 0.2, ZB - 0.2, S, skip='UD', lm=0.4)
    for k in range(2):
        v.block(-1.9, -1.2, -8.5 - (k + 1) * 0.4, 1.1, F0 - 0.15 * (k + 1), -8.5 - k * 0.4, 'travertine', skip='D', lm=0.5)
    for (x0, z0, x1, z1) in ((-3.0, -8.42, -1.95, -8.42), (1.15, -8.42, 2.2, -8.42), (-2.92, -8.4, -2.92, -6.2), (2.12, -8.4, 2.12, -6.2)):
        v.balustrade(x0, z0, x1, z1, F0, h=0.95, rail='larch', glass=False)
    for k, (x, z) in enumerate(((-0.3, -10.1), (0.0, -11.0))):        # stepping stones to the summit trail
        v.block(x - 0.65, -1.2, z - 0.33, x + 0.65, -0.40, z + 0.33, 'travertine', skip='D', lm=0.3, collide=False)

    roof(v)
    # glass gable: panes between the posts, leaning with the roof
    xs = [-5.85, -4.0, -2.0, 0.0, 2.0, 4.0, 5.85]
    for a, b in zip(xs, xs[1:]):
        for (y0, y1) in ((3.1, 6.3), (6.3, None)):
            t0, t1 = (y1, y1) if y1 else (under(a) - 0.05, under(b) - 0.05)
            v.glass.poly([(a, y0, ZF), (b, y0, ZF), (b, t1, ZF), (a, t0, ZF)], 'glass')
    v.col.box(-W, 3.0, ZF - 0.15, W, 7.7, ZF + 0.15, False)
    v.col.box(-4.2, 7.7, ZF - 0.15, 4.2, 9.4, ZF + 0.15, False)
    v.balustrade(-6.1, 17.32, 6.1, 17.32, F0)
    v.balustrade(-6.08, 15.2, -6.08, 17.3, F0)
    v.balustrade(6.08, 15.2, 6.08, 17.3, F0)
    # far-away stand-ins
    v.lod.box(-5.8, 0, 14.9, 5.8, 7.6, 15.0, 'glass')


def roof(v):
    """Two slopes with roof windows; shingles above, larch boards below, dark edges."""
    ex, za, zb, t = 7.3, -7.3, 17.0, 0.3
    k = math.sqrt(1 + PITCH * PITCH)
    windows = {-1: [(2.2, -4.6, 3.9, -2.2), (2.2, 4.4, 3.9, 6.8)], 1: [(2.2, -2.6, 3.9, -0.2), (2.2, 4.4, 3.9, 6.8)]}
    for s in (-1, 1):
        n = (s * PITCH / k, 1 / k, 0)

        def p(x, z, up):                       # x = distance from the ridge line
            return (s * x, RIDGE - PITCH * x + (t * k if up else 0), z)
        for (a, c, b, d) in v._cells(0.0, za, ex, zb, windows[s]):
            # the eaves outside the walls get little lightmap; the boards inside get all of it
            v.shell.poly([p(a, c, 1), p(b, c, 1), p(b, d, 1), p(a, d, 1)], 'roof', lm=0.12, normal=n)
            v.shell.poly([p(a, c, 0), p(b, c, 0), p(b, d, 0), p(a, d, 0)], 'larch_board', lm=0.6, normal=(-n[0], -n[1], 0), rot=True)
        v.lod.poly([p(0, za, 1), p(ex, za, 1), p(ex, zb, 1), p(0, zb, 1)], 'roof', normal=n)
        v.lod.poly([p(0, za, 0), p(ex, za, 0), p(ex, zb, 0), p(0, zb, 0)], 'larch', normal=(-n[0], -n[1], 0))
        for (a, c, b, d) in windows[s]:        # shaft, frame and pane
            for (q0, q1, m) in (((a, c), (b, c), (0, 0, 1)), ((a, d), (b, d), (0, 0, -1)), ((a, c), (a, d), (s / k, -PITCH / k, 0)), ((b, c), (b, d), (-s / k, PITCH / k, 0))):
                v.shell.poly([p(q0[0], q0[1], 0), p(q1[0], q1[1], 0), p(q1[0], q1[1], 1), p(q0[0], q0[1], 1)], 'larch', lm=0.4, normal=m)
            up = lambda q, dy=0.05: (q[0], q[1] + dy, q[2])                      # noqa: E731
            v.glass.poly([up(p(a, c, 1)), up(p(b, c, 1)), up(p(b, d, 1)), up(p(a, d, 1))], 'glass')
            for (q0, q1) in (((a, c), (b, c)), ((a, d), (b, d)), ((a, c), (a, d)), ((b, c), (b, d))):
                v.beam(up(p(*q0, 1)), up(p(*q1, 1)), 0.09, 0.12, 'bronze', up=n)
        # eaves and verges, gutter
        v.beam((s * ex, RIDGE - PITCH * ex + t * k / 2, za), (s * ex, RIDGE - PITCH * ex + t * k / 2, zb), 0.05, t * k + 0.03, 'bronze')
        v.beam((s * (ex + 0.08), RIDGE - PITCH * ex + 0.12, za), (s * (ex + 0.08), RIDGE - PITCH * ex + 0.12, zb), 0.12, 0.1, 'bronze')
        for z in (za, zb):
            v.beam((0, RIDGE + t * k / 2, z), (s * ex, RIDGE - PITCH * ex + t * k / 2, z), 0.06, t + 0.05, 'charred', up=n)
        # collision: a staircase of boxes that follows the slope
        x = 0.0
        while x < ex - 0.01:
            b = min(ex, x + 0.55)
            y = RIDGE - PITCH * (x + b) / 2
            v.col.box(min(s * x, s * b), y + 0.08, za, max(s * x, s * b), y + 0.42, zb)
            x = b
    v.beam((0, RIDGE + t * k + 0.03, za), (0, RIDGE + t * k + 0.03, zb), 0.34, 0.07, 'bronze')


def timber(v):
    """The frame you can see: posts, purlins, rafters, joists."""
    L = 'larch'
    v.beam((0, RIDGE - 0.17, -7.2), (0, RIDGE - 0.17, 16.9), 0.18, 0.3, L)                        # ridge beam
    for s in (-1, 1):
        v.beam((s * 5.7, under(5.7) - 0.14, -7.2), (s * 5.7, under(5.7) - 0.14, 16.9), 0.24, 0.24, L)   # wall plates
        for x in (4.05,):
            v.beam((s * x, under(x) - 0.12, -7.2), (s * x, under(x) - 0.12, 16.9), 0.16, 0.22, L)       # purlins
    for z in (-7.1, -4.9, -1.2, 2.86, 7.55, 11.2, 14.9, 16.8):                                    # trusses
        for s in (-1, 1):
            v.beam((0, RIDGE - 0.1, z), (s * 7.2, under(7.2) - 0.1, z), 0.14, 0.2, L)
        if z in (7.55, 11.2, 14.9, 16.8, -7.1):
            y = 9.55
            w = (RIDGE - y) / PITCH
            v.beam((-w, y, z), (w, y, z), 0.13, 0.2, L)
            v.beam((0, y, z), (0, RIDGE - 0.2, z), 0.13, 0.13, L, up=(0, 0, 1))
    # the glass front: posts and rails
    for x in (-5.78, -4.0, -2.0, 0.0, 2.0, 4.0, 5.78):
        v.trim.box(x - 0.07, 3.1, ZF - 0.1, x + 0.07, under(x) - 0.05, ZF + 0.1, L)
    for y in (3.1, 6.3):
        v.trim.box(-5.85, y - 0.1, ZF - 0.12, 5.85, y + 0.1, ZF + 0.12, L)
    # corner posts outside
    for s in (-1, 1):
        for z in (ZB - 0.1, ZF + 0.02):
            v.trim.box(s * 6.02 - 0.17, F0 - 0.05, z - 0.17, s * 6.02 + 0.17, under(6.0) - 0.05, z + 0.17, L)
        v.trim.box(s * 6.02 - 0.17, F1 + 0.05, Z1 - 0.17, s * 6.02 + 0.17, under(6.0) - 0.05, Z1 + 0.17, L)     # where the living room begins
        v.trim.box(s * 6.0 - 0.09, F0, 16.98, s * 6.0 + 0.09, under(6.0) - 0.05, 17.16, L)                    # balcony posts
        v.beam((s * 6.0, 5.6, 17.07), (s * 6.0, 6.95, 16.0), 0.1, 0.12, L)
    # joists under both upper floors and over the lower level
    for z in (-4.95, -2.4, -0.9, 0.55, 2.0, 3.5, 5.0, 6.5, 7.85):
        v.trim.box(-5.85 if z > 1.6 or z < -3.8 else -4.5, C0 - 0.2, z - 0.07, 5.85, C0, z + 0.07, L, skip='U')
    for z in (-4.9, -4.0, 2.86):
        v.trim.box(-5.85, C1 - 0.18, z - 0.06, 5.85, C1, z + 0.06, L, skip='U')
    for z in (-2.4, -0.9, 0.6):
        v.trim.box(-1.95, C1 - 0.18, z - 0.06, 1.12, C1, z + 0.06, L, skip='U')


def below(v):
    """The part that hangs in the air: lower level, its deck, and the steel that carries it."""
    K = 'larch_board'
    L, P, X, S = 'larch', 'plaster', 'charred', 'fieldstone'
    H, ZA, ZE, ZD = 5.4, 8.8, 16.0, 20.6                 # half width, back, glass front, end of the deck
    glass = (-4.7, 17.1, -0.9, 20.1)
    tub = (1.5, 17.0, 4.5, 19.6)
    v.slab(-H - 0.12, 8.68, H + 0.12, ZE, FB, 0.3, 'floor_stone', L, edge=X)
    v.slab(-H - 0.2, ZE, H + 0.2, ZD, FB, 0.22, 'deck', L, edge='bronze', lm_top=0.8, lod='side',
           holes=[glass, (tub[0] - 0.3, tub[1] - 0.3, tub[2] + 0.3, tub[3] + 0.3)])
    v.wall(-H, ZA, H, ZA, FB, CB, 0.24, (S, S), lm=(0.1, 1))
    v.wall(-H, ZA, -H, ZE, FB, CB, 0.24, (X, K), lm=(0.5, 1), lod='-', openings=[dict(at=12.4, w=3.0, sill=0.5, head=2.5, kind='glass', panes=2)])
    v.wall(H, ZA, H, ZE, FB, CB, 0.24, (P, X), lm=(1, 0.5), lod='+', openings=[dict(at=10.2, w=4.4, sill=0.9, head=2.4, kind='glass', panes=3)])
    v.wall(-H, ZE, H, ZE, FB, CB, 0.24, (P, X), lm=(1, 0.5), openings=[dict(at=-5.1, w=10.2, head=2.7, kind='slider', panels=6, slide={2: -1, 3: 1})])
    # sauna in the back corner
    v.wall(-2.5, ZA, -2.5, 12.0, FB, CB, INT, (K, S), openings=[dict(at=9.3, w=1.4, sill=0.5, head=2.2, kind='glass', panes=1), dict(at=10.85, w=0.85, head=2.2, kind='door', mat='larch', style='glass', hinge='a', swing=1, label='桑拿房门')])
    v.wall(-H, 12.0, -2.42, 12.0, FB, CB, INT, (K, P))
    v.finish(-5.28, 8.92, -2.58, 11.92, FB + 0.012, 'deck')
    v.ceiling(-5.28, 8.92, -2.58, 11.92, CB, K)
    v.finish(-2.42, 8.92, 0.2, 10.6, FB + 0.012, 'terrazzo')
    # glass floor: one thick sheet on a steel grid, with a frame flush in the boards
    a, c, b, d = glass
    v.glass.poly([(a, FB - 0.01, c), (b, FB - 0.01, c), (b, FB - 0.01, d), (a, FB - 0.01, d)], 'glass', normal=(0, 1, 0))
    v.col.box(a, FB - 0.3, c, b, FB, d, False)
    for x in (a, a + (b - a) / 3, a + 2 * (b - a) / 3, b):
        v.trim.box(x - 0.035, FB - 0.22, c, x + 0.035, FB - 0.014, d, 'bronze')
    for z in (c, (c + d) / 2, d):
        v.trim.box(a, FB - 0.2, z - 0.035, b, FB - 0.014, z + 0.035, 'bronze')
    for (x0, z0, x1, z1) in ((a - 0.06, c - 0.06, b + 0.06, c), (a - 0.06, d, b + 0.06, d + 0.06), (a - 0.06, c, a, d), (b, c, b + 0.06, d)):
        v.trim.box(x0, FB - 0.05, z0, x1, FB + 0.006, z1, 'bronze')
    # hot tub, its box hanging under the deck
    v.pool(*tub, top=FB, depth=1.05, level=-0.1, steps=None, coping='travertine')
    for (x0, x1, y) in ((tub[0], tub[0] + 0.45, FB - 0.35), (tub[0] + 0.45, tub[0] + 0.9, FB - 0.7)):
        v.shell.box(x0, FB - 1.05, tub[1], x1, y, tub[3], 'pool_tile', 'D', lm=0.8)
        v.col.box(x0, FB - 1.05, tub[1], x1, y, tub[3])
    v.block(tub[0] - 0.32, FB - 1.4, tub[1] - 0.32, tub[2] + 0.32, FB - 0.2, tub[3] + 0.32, X, skip='U', lm=0.4, collide=False)
    v.balustrade(-H - 0.12, ZD - 0.08, H + 0.12, ZD - 0.08, FB)
    v.balustrade(-H - 0.12, ZE + 0.2, -H - 0.12, ZD - 0.1, FB)
    v.balustrade(H + 0.12, ZE + 0.2, H + 0.12, ZD - 0.1, FB)

    # ------------------------------------------------------------ steel: two main girders, struts back into the rock, ties
    G = 'black_metal'
    for s in (-1, 1):
        x = s * 5.05
        for (y0, y1, w) in ((FB - 0.36, FB - 0.3, 0.26), (FB - 0.72, FB - 0.36, 0.05), (FB - 0.78, FB - 0.72, 0.26)):       # I-section
            v.trim.box(x - w / 2, y0, 8.0, x + w / 2, y1, 20.3, G)
        for (z0, z1, y1) in ((19.4, 14.4, -15.5), (15.9, 13.0, -10.5)):
            v.beam((x, FB - 0.75, z0), (x, y1, z1), 0.24, 0.24, G, up=(0, 0, 1))
            fy, fz = (-12.3, 15.8) if z0 > 19 else (-7.4, 14.4)                                       # where it meets the rock (from the height map)
            v.trim.box(x - 0.62, fy - 1.7, fz - 2.4, x + 0.62, fy + 0.2, fz + 0.42, S)                  # stone pier let into the cliff
            v.trim.box(x - 0.46, fy + 0.2, fz - 2.0, x + 0.46, fy + 0.5, fz + 0.36, S)
            v.trim.box(x - 0.3, fy + 0.5, fz - 0.12, x + 0.3, fy + 0.53, fz + 0.36, 'steel')
            v.trim.box(x - 0.24, fy + 0.4, fz - 0.05, x + 0.24, fy + 0.62, fz + 0.4, G)
            v.trim.box(x - 0.2, FB - 0.95, z0 - 0.28, x + 0.2, FB - 0.76, z0 + 0.28, G)
    for (z, h) in ((20.2, 0.3), (18.4, 0.2), (16.4, 0.3), (13.6, 0.24), (10.8, 0.24)):
        v.trim.box(-5.05, FB - 0.4 - h, z - 0.06, 5.05 if z in (20.2, 16.4, 13.6, 10.8) else 1.1, FB - 0.4, z + 0.06, G)

    def on(z0, z1, y1, t):                              # a point on a strut
        return FB - 0.75 + (y1 - FB + 0.75) * t, z0 + (z1 - z0) * t
    for t in (0.3, 0.62):
        y, z = on(19.4, 14.4, -15.5, t)
        v.beam((-5.05, y, z), (5.05, y, z), 0.12, 0.12, G)
    (ya, za), (yb, zb) = on(19.4, 14.4, -15.5, 0.3), on(19.4, 14.4, -15.5, 0.62)
    v.beam((-5.05, ya, za), (5.05, yb, zb), 0.05, 0.05, 'steel')
    v.beam((5.05, ya, za), (-5.05, yb, zb), 0.05, 0.05, 'steel')
