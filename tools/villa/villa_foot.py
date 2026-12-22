"""「海风足球馆」: the indoor football hall on the west end of Crescent Bay, 33 x 25 m (+z is the sea).

A vaulted timber roof on glulam arches with a glass ridge. Under it a 28 x 15 m pitch with rebound boards, a glass wall
to the beach in the south, and in the north a grandstand between two blocks: the lobby (east, main door) and the changing
room (west). The top of the stand is level with the viewing galleries on both blocks, so the stand is also the stair.
The numbers of the pitch are repeated in src/game/football/pitch.ts: keep the two in step.
"""
import math

from arch import FRAME, Villa
from make_foot_art import uv

X0, X1 = -16.5, 16.5                    # inside of the end walls (centre lines)
ZN, ZS = -13.0, 12.2                    # north and south walls
ZB = -6.5                               # front of the lobby, the stand and the changing room
F1, C0 = 3.6, 3.3                       # gallery floor, ceiling under it
EAVE, RISE, ZC, HALF = 7.0, 3.5, -0.4, 13.0
BX = 8.0                                # the stand runs from -BX to BX
EXT, INT = 0.3, 0.16
# pitch: x -PX..PX, z PN..PS, goal mouths centred on GZ
PX, PN, PS, GZ, GW, GH = 14.0, -4.5, 10.5, 3.0, 4.0, 2.2
BOARD = 1.0
GATE = 0.75                             # half width of the gates in the boards
GATES = {'N': [-9.6, 9.6], 'S': [-8.25, 8.25]}
TIERS, RISER, TREAD = 8, 0.45, 0.72
ARCHES = [-16.2, -11.0, -5.5, 0.0, 5.5, 11.0, 16.2]
PROBE_BOUNDS = (-20.0, -0.6, -16.0, 20.0, 11.0, 18.0)


def curve(z):
    return EAVE + RISE * (1 - ((z - ZC) / HALF) ** 2)


def build():
    v = Villa('foot')
    v.lamp_reach = 16.0                 # the hall lamps hang high: the probes must feel them from further away
    ground(v)
    pitch(v)
    walls(v)
    stand(v)
    roof(v)
    porch(v)
    import villa_foot_rooms
    villa_foot_rooms.furnish(v)
    v.col.extra['indoor'] = [[X0, ZN, X1, ZS]]
    v.col.extra['kit'] = 'foot_kit'
    return v


def art(geo, a, b, c, d, name, normal, crop=(0, 0, 1, 1)):
    """A picture from the atlas on the quad a (lower left as the viewer sees it), b (lower right), c, d."""
    u0, v0, u1, v1 = uv(name)
    w, h = u1 - u0, v1 - v0
    u0, v0, u1, v1 = u0 + w * crop[0], v0 + h * crop[1], u0 + w * crop[2], v0 + h * crop[3]
    n = len(geo.faces)
    geo.poly([a, b, c, d], 'foot_art')
    assert len(geo.faces) == n + 1
    geo.faces[-1][2] = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]


# ---------------------------------------------------------------- floors
def ground(v):
    v.slab(X0 - 0.15, ZN - 0.15, X1 + 0.15, ZS + 0.15, 0, 0.3, 'sport_floor', 'concrete', edge='stone', lm_bottom=0, skip='D')
    # deck towards the sea, two broad steps down to the sand
    v.slab(X0 - 0.15, ZS + 0.15, X1 + 0.15, 16.4, 0, 0.3, 'deck', 'concrete', edge='oak', lm_top=0.7, lm_bottom=0, skip='D', lod='top')
    for k in range(3):
        v.block(-12.0, -3.0, 16.4 + k * 0.42, 12.0, -0.14 * (k + 1), 16.82 + k * 0.42, 'deck', skip='D', lm=0.35)
    for (a, c, b, d) in ((X0 - 0.15, 16.1, X1 + 0.15, 16.4), (X0 - 0.15, ZS + 0.15, X0 + 0.15, 16.4), (X1 - 0.15, ZS + 0.15, X1 + 0.15, 16.4),
                         (X0 - 0.15, ZN - 0.15, X1 + 0.15, ZN + 0.15), (X0 - 0.15, ZN, X0 + 0.15, ZS + 0.15), (X1 - 0.15, ZN, X1 + 0.15, ZS + 0.15)):
        v.block(a, -3.0, c, b, -0.3, d, 'stone', skip='UD', lm=0.35, lod=True)
    v.finish(BX + 0.08, ZN + 0.15, X1 - 0.15, ZB - 0.08, 0.012, 'floor_stone')            # lobby
    v.finish(X0 + 0.15, ZN + 0.15, -BX - 0.08, ZB - 0.08, 0.012, 'terrazzo')              # changing room


# ---------------------------------------------------------------- pitch
def pitch(v):
    n = 14
    w = 2 * PX / n
    for k in range(n):
        v.finish(-PX + k * w, PN, -PX + (k + 1) * w, PS, 0.02, 'turf_b' if k % 2 else 'turf', t=0.02)
    for s in (-1, 1):                       # inside the goals
        a, b = sorted((s * PX, s * (PX + 1.3)))
        v.finish(a, GZ - GW / 2 - 0.05, b, GZ + GW / 2 + 0.05, 0.02, 'turf_b', t=0.02)
    lines(v.trim)
    boards(v)
    nets(v)


def lines(g, y=0.027, w=0.08):
    M = 'line_white'

    def bar(x0, z0, x1, z1):
        g.poly([(x0, y, z0), (x0, y, z1), (x1, y, z1), (x1, y, z0)], M, normal=(0, 1, 0))

    def arc(cx, cz, r, a0, a1, n):
        for i in range(n):
            t0, t1 = a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n
            p = [(cx + math.cos(t) * q, y, cz + math.sin(t) * q) for t, q in ((t0, r - w / 2), (t0, r + w / 2), (t1, r + w / 2), (t1, r - w / 2))]
            g.poly(p, M, normal=(0, 1, 0))
    bar(-PX, PN + 0.1, PX, PN + 0.1 + w)
    bar(-PX, PS - 0.1 - w, PX, PS - 0.1)
    bar(-w / 2, PN + 0.1 + w, w / 2, PS - 0.1 - w)
    arc(0, GZ, 2.5, 0, 2 * math.pi, 48)
    arc(0, GZ, 0.04, 0, 2 * math.pi, 28)
    for s in (-1, 1):
        a, b = sorted((s * PX, s * (PX - w)))
        bar(a, PN + 0.1 + w, b, PS - 0.1 - w)
        r, h = 5.0, GW / 2
        for side in (-1, 1):                # quarter circles round the posts, joined by a straight line
            a0 = math.pi if s > 0 else 0.0
            arc(s * (PX - w), GZ + side * h, r, a0, a0 - s * side * math.pi / 2, 18)
        a, b = sorted((s * (PX - w - r) - w / 2, s * (PX - w - r) + w / 2))
        bar(a, GZ - h, b, GZ + h)
        for d in (6.0, 9.0):                # penalty spots
            arc(s * (PX - d), GZ, 0.04, 0, 2 * math.pi, 28)


def boards(v):
    """Rebound boards: padded panels with painted advertisements on the pitch side under an oak rail."""
    t = 0.12
    g = v.trim

    def run(axis, line, out, a, b, ads):
        """A board along `axis` from a to b; its pitch face lies on `line`, `out` (+1/-1) points away from the pitch."""
        c0, c1 = sorted((line, line + out * t))

        def bx(p0, q0, r0, p1, q1, r1, m, **kw):
            if axis == 'x':
                g.box(p0, q0, r0, p1, q1, r1, m, **kw)
            else:
                g.box(r0, q0, p0, r1, q1, p1, m, **kw)
        bx(a, 0, c0, b, BOARD - 0.05, c1, 'paint_teal', skip='U')
        bx(a - 0.0, BOARD - 0.05, c0 - 0.02, b, BOARD, c1 + 0.02, 'oak', rot=axis == 'z')
        bx(a, 0, c0 - 0.004, b, 0.09, c1 + 0.004, 'black_metal', skip='U')
        # posts on the outside
        m = max(1, round((b - a) / 2.0))
        for k in range(m + 1):
            p = min(max(a + (b - a) * k / m, a + 0.03), b - 0.03)
            r = line + out * t
            bx(p - 0.03, 0, min(r, r + out * 0.05), p + 0.03, BOARD - 0.05, max(r, r + out * 0.05), 'steel')
        if axis == 'x':
            v.col.box(a, 0, line + out * 0.15 - 0.15, b, BOARD, line + out * 0.15 + 0.15, False)
        else:
            v.col.box(line + out * 0.15 - 0.15, 0, a, line + out * 0.15 + 0.15, BOARD, b, False)
        # advertisements, never stretched: a panel is as wide as four times its height
        h = 0.78
        for name, p in ads:
            p0, p1, y0, y1 = p, p + h * 4, 0.13, 0.13 + h
            assert p0 >= a - 1e-6 and p1 <= b + 1e-6, (name, p0, p1, a, b)
            f = line - out * 0.004
            if axis == 'x':
                q = [(p0, y0, f), (p1, y0, f), (p1, y1, f), (p0, y1, f)] if out < 0 else [(p1, y0, f), (p0, y0, f), (p0, y1, f), (p1, y1, f)]
            else:
                q = [(f, y0, p1), (f, y0, p0), (f, y1, p0), (f, y1, p1)] if out < 0 else [(f, y0, p0), (f, y0, p1), (f, y1, p1), (f, y1, p0)]
            art(g, *q, name, None)

    def spans(gates, order):
        cuts = [-PX] + [c for gx in gates for c in (gx - GATE, gx + GATE)] + [PX]
        i = 0
        out = []
        for a, b in zip(cuts[::2], cuts[1::2]):
            n = int((b - a - 0.1) // 3.3)
            pad = (b - a - n * 3.12) / (n + 1)
            out.append((a, b, [(f'ad{order[(i + k) % 8]}', a + pad + k * (3.12 + pad)) for k in range(n)]))
            i += n
        return out
    for a, b, ads in spans(GATES['N'], [0, 1, 2, 3, 4, 5, 6, 7]):
        run('x', PN, -1, a, b, ads)
    for a, b, ads in spans(GATES['S'], [4, 6, 0, 7, 2, 1, 3, 5]):
        run('x', PS, 1, a, b, ads)
    lo, hi = GZ - GW / 2 - 0.08, GZ + GW / 2 + 0.08
    for s, ads in ((-1, (2, 5)), (1, (3, 1))):
        for (a, b, k) in ((PN, lo, ads[0]), (hi, PS, ads[1])):
            run('z', s * PX, s, a, b, [(f'ad{k}', (a + b) / 2 - 1.56)])
        # padded gate posts
    for side, gx in (('N', GATES['N']), ('S', GATES['S'])):
        z = PN - 0.06 if side == 'N' else PS + 0.06
        for c in gx:
            for e in (-1, 1):
                x = c + e * GATE
                g.box(x - 0.05, 0, z - 0.09, x + 0.05, 2.5, z + 0.09, 'paint_coral')
                v.col.box(x - 0.08, 0, z - 0.15, x + 0.08, 2.5, z + 0.15, False)
            g.box(c - GATE - 0.05, 2.42, z - 0.06, c + GATE + 0.05, 2.52, z + 0.06, 'paint_coral')


def nets(v):
    """Ball stop nets above the boards, hung from steel posts and a wire."""
    top, g = 4.6, v.trim
    for s in (-1, 1):
        x = s * (PX + 0.1)
        for z in (PN - 0.1, GZ - GW / 2 - 0.12, GZ + GW / 2 + 0.12, PS + 0.1):
            g.box(x - 0.035, BOARD, z - 0.035, x + 0.035, top + 0.05, z + 0.035, 'steel')
        g.box(x - 0.02, top, PN - 0.1, x + 0.02, top + 0.04, PS + 0.1, 'steel')
        for (a, b, y) in ((PN - 0.1, GZ - GW / 2 - 0.1, BOARD), (GZ - GW / 2 - 0.1, GZ + GW / 2 + 0.1, GH + 0.1), (GZ + GW / 2 + 0.1, PS + 0.1, BOARD)):
            g.poly([(x, y, a), (x, y, b), (x, top, b), (x, top, a)], 'sheer_net')
            v.col.box(x - 0.05, y, a, x + 0.05, top, b, True)          # nobody climbs over, and the camera stays on the player's side
    for side, z in (('N', PN - 0.06), ('S', PS + 0.06)):
        for k in range(7):
            x = -PX + k * 2 * PX / 6
            if any(abs(x - c) < GATE + 0.1 for c in GATES[side]):
                continue
            g.box(x - 0.035, BOARD, z - 0.035, x + 0.035, top + 0.05, z + 0.035, 'steel')
        g.box(-PX - 0.1, top, z - 0.02, PX + 0.1, top + 0.04, z + 0.02, 'steel')
        cuts = [-PX - 0.1] + [c for gx in GATES[side] for c in (gx - GATE, gx + GATE)] + [PX + 0.1]
        for a, b in zip(cuts[::2], cuts[1::2]):
            g.poly([(a, BOARD, z), (b, BOARD, z), (b, top, z), (a, top, z)], 'sheer_net')
            v.col.box(a, BOARD, z - 0.05, b, top, z + 0.05, True)
        for c in GATES[side]:
            g.poly([(c - GATE, 2.5, z), (c + GATE, 2.5, z), (c + GATE, top, z), (c - GATE, top, z)], 'sheer_net')
            v.col.box(c - GATE, 2.5, z - 0.05, c + GATE, top, z + 0.05, True)


# ---------------------------------------------------------------- walls
def walls(v):
    P, T, S = 'plaster', 'slat', 'stone'
    # ---- south: glass to the beach between timber piers, doors in the second and the fifth bay
    ops = []
    bays = list(zip(ARCHES, ARCHES[1:]))
    for i, (a, b) in enumerate(bays):
        o = dict(at=a + 0.35, w=b - a - 0.7, head=3.1)
        ops.append({**o, 'kind': 'slider', 'panels': 4, 'slide': {1: -1, 2: 1}, 'label': '玻璃门'} if i in (1, 4) else {**o, 'kind': 'glass', 'panes': 3})
    v.wall(X0, ZS, X1, ZS, 0, 3.5, EXT, (P, T), lm=(0.8, 0.45), openings=ops, tile=1.5)
    v.wall(X0, ZS, X1, ZS, 3.5, EAVE + 0.1, EXT, (P, T), lm=(0.8, 0.45), tile=1.5,
           openings=[dict(at=a + 0.35, w=b - a - 0.7, sill=0.25, head=3.1, kind='glass', panes=3) for a, b in bays])
    # ---- east: the main door into the lobby, a long window beside the pitch
    v.wall(X1, ZN, X1, ZB, 0, F1, EXT, (P, S), lm=(0.9, 0.45), lod='+', openings=[
        dict(at=-11.4, w=3.2, head=2.6, kind='slider', panels=2, slide={0: 1}, label='大门')])
    v.wall(X1, ZB, X1, ZS, 0, F1, EXT, (P, S), lm=(0.8, 0.45), lod='+')
    v.wall(X1, ZN, X1, ZS, F1, EAVE, EXT, (P, T), lm=(0.7, 0.4), lod='+', tile=1.5, openings=[
        dict(at=-12.2, w=5.0, sill=0.6, head=2.9, kind='glass', panes=3), dict(at=6.6, w=4.8, sill=0.9, head=2.9, kind='glass', panes=3)])
    # ---- west
    v.wall(X0, ZN, X0, ZB, 0, F1, EXT, (S, P), lm=(0.45, 0.9), lod='-', openings=[dict(at=-11.8, w=3.6, sill=2.0, head=2.9, kind='glass', panes=3)])
    v.wall(X0, ZB, X0, ZS, 0, F1, EXT, (S, P), lm=(0.45, 0.8), lod='-')
    v.wall(X0, ZN, X0, ZS, F1, EAVE, EXT, (T, P), lm=(0.4, 0.7), lod='-', tile=1.5, openings=[
        dict(at=-12.2, w=5.0, sill=0.6, head=2.9, kind='glass', panes=3), dict(at=6.6, w=4.8, sill=0.9, head=2.9, kind='glass', panes=3)])
    # ---- north
    v.wall(X0, ZN, X1, ZN, 0, F1, EXT, (S, P), lm=(0.4, 0.7), lod='-', openings=[
        dict(at=9.2, w=4.8, sill=1.5, head=2.8, kind='glass', panes=3), dict(at=-15.4, w=5.2, sill=2.1, head=2.9, kind='glass', panes=4)])
    v.wall(X0, ZN, X1, ZN, F1, EAVE + 0.1, EXT, (T, P), lm=(0.4, 0.7), lod='-', tile=1.5, openings=[
        dict(at=a + 0.5, w=b - a - 1.0, sill=0.9, head=2.7, kind='glass', panes=3) for a, b in bays])
    v.lod.box(X0 + 0.3, 0, ZS - 0.1, X1 - 0.3, EAVE, ZS, 'glass')
    # ---- gables: the arched top of the end walls is glazed
    gables(v)
    # tiles round the shower in the corner of the changing room
    v.block(X0 + 0.15, 0.012, ZB - 0.095, X0 + 1.68, 2.5, ZB - 0.083, 'bath_tile', skip='DS', collide=False)
    v.block(X0 + 0.15, 0.012, ZB - 1.24, X0 + 0.162, 2.5, ZB - 0.095, 'bath_tile', skip='DW', collide=False)
    # ---- lobby (east) and changing room (west)
    v.wall(BX, ZN, BX, ZB, 0, C0, INT, (P, 'plaster_warm'), lm=(0.1, 0.9))
    v.wall(-BX, ZN, -BX, ZB, 0, C0, INT, ('paint_cream', P), lm=(0.9, 0.1))
    v.wall(BX, ZB, X1, ZB, 0, C0, INT, ('plaster_warm', T), lm=(0.9, 0.8), tile=1.5, openings=[
        dict(at=8.6, w=2.0, head=2.6, kind='open'), dict(at=11.2, w=4.8, sill=0.8, head=2.6, kind='glass', panes=3)])
    v.wall(X0, ZB, -BX, ZB, 0, C0, INT, ('paint_cream', T), lm=(0.9, 0.8), tile=1.5, openings=[
        dict(at=-10.6, w=1.1, head=2.4, kind='door', mat='oak', style='slats', hinge='b', swing=-1, label='更衣室门')])
    # padded panels round the ends of the hall, with a coral line on top
    for x, s in ((X0 + 0.15, 1), (X1 - 0.15, -1)):
        a, b = sorted((x, x + s * 0.03))
        v.trim.box(a, 0.1, ZB + 0.12, b, 1.9, ZS - 0.45, 'paint_teal')
        a, b = sorted((x, x + s * 0.04))
        v.trim.box(a, 1.9, ZB + 0.12, b, 2.0, ZS - 0.45, 'paint_coral')
        v.trim.box(a, 0, ZB + 0.12, b, 0.1, ZS - 0.45, 'black_metal')
        for k in range(1, 12):
            z = ZB + 0.12 + (ZS - ZB - 0.57) * k / 12
            v.trim.box(a, 0.1, z - 0.006, b, 1.9, z + 0.006, 'black_metal')
    # galleries over them, level with the top of the stand
    for a, b in ((BX, X1 - 0.15), (X0 + 0.15, -BX)):
        v.slab(a, ZN + 0.15, b, ZB + 0.1, F1, 0.3, 'wood_floor', 'ceiling', edge='oak')
        v.balustrade(a + 0.02, ZB + 0.03, b - 0.02, ZB + 0.03, F1)


def gables(v):
    n = 12
    zs = [ZN + (ZS - ZN) * k / n for k in range(n + 1)]
    for s, x in ((-1, X0), (1, X1)):
        for a, b in zip(zs, zs[1:]):
            ya, yb = curve(a) - 0.06, curve(b) - 0.06
            v.glass.poly([(x, EAVE, a), (x, EAVE, b), (x, yb, b), (x, ya, a)], 'glass')
        for z in zs[1:-1]:
            v.trim.box(x - 0.05, EAVE, z - 0.035, x + 0.05, curve(z) - 0.05, z + 0.035, 'oak')
        v.trim.box(x - 0.17, EAVE - 0.02, ZN, x + 0.17, EAVE + 0.1, ZS, 'oak', rot=True)
        for a, b in zip(zs, zs[1:]):
            v.col.box(x - 0.15, EAVE, a, x + 0.15, max(curve(a), curve(b)), b, False)


# ---------------------------------------------------------------- the stand
def stand(v):
    ax = (-BX + 0.08, -BX + 1.18, BX - 1.18, BX - 0.08)          # aisles at both ends
    for i in range(1, TIERS + 1):
        z1 = ZB - TREAD * (i - 1)
        z0 = ZB - TREAD * i if i < TIERS else ZN + 0.15
        y = RISER * i
        m = 'wood_floor' if i == TIERS else 'oak'
        v.shell.box(-BX + 0.08, y - 0.06, z0, BX - 0.08, y, z1 + 0.03, m, 'D' if i > 1 else '', lm=0.5, lms={'U': 1.0}, rot=False)
        v.shell.box(-BX + 0.08, y - RISER, z0, BX - 0.08, y - 0.06, z1, 'concrete', 'UDNEW', lm=0.6)
        v.col.box(-BX, 0, z0, BX, y, z1)
        if i < TIERS:                                            # half steps in the aisles, lit nosings
            for a, b in ((ax[0], ax[1]), (ax[2], ax[3])):
                v.trim.box(a, y, z0, b, y + RISER / 2, z0 + TREAD / 2, 'oak', skip='D')
                v.col.box(a, y, z0, b, y + RISER / 2, z0 + TREAD / 2, False)
                v.trim.box(a + 0.05, y + RISER / 2 - 0.03, z0 + TREAD / 2, b - 0.05, y + RISER / 2 - 0.01, z0 + TREAD / 2 + 0.006, 'glow')
        for a, b in ((ax[0], ax[1]), (ax[2], ax[3])):
            v.trim.box(a + 0.05, y - 0.1, z1, b - 0.05, y - 0.075, z1 + 0.008, 'glow')
    for a, b in ((ax[0], ax[1]), (ax[2], ax[3])):                 # and one before the first tier
        v.trim.box(a, 0, ZB, b, RISER / 2, ZB + TREAD / 2, 'oak', skip='D')
        v.col.box(a, 0, ZB, b, RISER / 2, ZB + TREAD / 2, False)
    # balustrades where the galleries look down on the stand
    for x in (-BX, BX):
        v.balustrade(x, ZB - TREAD * (TIERS - 1) + 0.02, x, ZB + 0.05, F1)
    # a low wall in front of the first row, open at the aisles
    v.block(ax[1] + 0.02, 0, ZB + 0.72, ax[2] - 0.02, 0.62, ZB + 0.86, 'paint_teal', skip='D', lm=0.5, cam=False)
    v.trim.box(ax[1], 0.62, ZB + 0.69, ax[2], 0.67, ZB + 0.89, 'oak')


# ---------------------------------------------------------------- roof
def roof(v):
    xa, xb = X0 - 1.1, X1 + 1.1
    zs = [ZC + (HALF + 0.9) * k / 14 for k in range(-14, 15)]
    sky0, sky1 = zs[12] - 1e-6, zs[16] + 1e-6                     # the four middle strips are glass
    th = 0.24
    for a, b in zip(zs, zs[1:]):
        ya, yb = curve(a), curve(b)
        glass = a >= sky0 and b <= sky1
        if glass:
            v.glass.poly([(xa, ya + 0.12, a), (xa, yb + 0.12, b), (xb, yb + 0.12, b), (xb, ya + 0.12, a)], 'glass', normal=(0, 1, 0))
        else:
            v.shell.poly([(xa, ya, a), (xb, ya, a), (xb, yb, b), (xa, yb, b)], 'slat', lm=0.6, normal=(0, -1, 0), tile=1.5, rot=True)
            v.shell.poly([(xa, ya + th, a), (xa, yb + th, b), (xb, yb + th, b), (xb, ya + th, a)], 'roof', lm=0.12, normal=(0, 1, 0))
        for x, nx in ((xa, -1), (xb, 1)):
            v.trim.poly([(x, ya - 0.03, a), (x, yb - 0.03, b), (x, yb + th + 0.03, b), (x, ya + th + 0.03, a)], 'bronze', normal=(nx, 0, 0))
        v.lod.poly([(xa, ya + th, a), (xa, yb + th, b), (xb, yb + th, b), (xb, ya + th, a)], 'glass' if glass else 'roof', normal=(0, 1, 0))
        v.lod.poly([(xa, ya, a), (xb, ya, a), (xb, yb, b), (xa, yb, b)], 'slat', normal=(0, -1, 0))
        lo, hi = min(ya, yb), max(ya, yb)
        v.col.box(xa, lo, a, xb, hi + th, b)
    for z in (zs[0], zs[-1]):                                      # eaves and gutters
        y = curve(z)
        v.trim.box(xa, y - 0.05, z - 0.06, xb, y + th + 0.03, z + 0.06, 'bronze')
    for k in range(12, 17):                                        # frame of the glass ridge
        y = curve(zs[k])
        v.trim.box(xa, y - 0.1, zs[k] - 0.05, xb, y + (th + 0.02 if k in (12, 16) else 0.17), zs[k] + 0.05, 'oak' if k in (12, 16) else 'bronze')
    for k in range(1, 24):
        x = xa + (xb - xa) * k / 24
        for a, b in zip(zs[12:17], zs[13:17]):
            beam(v, x - 0.025, x + 0.025, a, b, 0.06, 0.16, 'bronze')
    # glulam arches with their piers
    fine = [ZN + 0.1 + (ZS - ZN - 0.2) * k / 28 for k in range(29)]
    for x in ARCHES:
        for a, b in zip(fine, fine[1:]):
            beam(v, x - 0.13, x + 0.13, a, b, -0.55, -0.0, 'oak')
        v.block(x - 0.16, 0, ZS - 0.42, x + 0.16, curve(ZS - 0.3) - 0.02, ZS - 0.13, 'oak', skip='UD', lm=0.4)
        y0 = F1
        v.block(x - 0.16, y0, ZN + 0.13, x + 0.16, curve(ZN + 0.3) - 0.02, ZN + 0.42, 'oak', skip='UD', lm=0.4)
        for z, s in ((ZS - 0.42, -1), (ZN + 0.42, 1)):              # steel shoes
            f = 0.0 if s < 0 else y0
            v.trim.box(x - 0.18, f, z - 0.015, x + 0.18, f + 0.28, z + 0.015, 'black_metal')
    # purlins
    for z in (-10.6, -8.1, -5.6, 4.8, 7.3, 9.8):
        y = curve(z)
        v.trim.box(X0 + 0.15, y - 0.3, z - 0.06, X1 - 0.15, y - 0.06, z + 0.06, 'oak')


def beam(v, x0, x1, a, b, lo, hi, mat):
    """A piece of a member that follows the roof: between z = a and b, from `lo` to `hi` above the ceiling line."""
    ya, yb = curve(a), curve(b)
    g = v.trim
    g.poly([(x0, ya + lo, a), (x0, yb + lo, b), (x0, yb + hi, b), (x0, ya + hi, a)], mat, normal=(-1, 0, 0), rot=False)
    g.poly([(x1, ya + lo, a), (x1, yb + lo, b), (x1, yb + hi, b), (x1, ya + hi, a)], mat, normal=(1, 0, 0), rot=False)
    g.poly([(x0, ya + lo, a), (x1, ya + lo, a), (x1, yb + lo, b), (x0, yb + lo, b)], mat, normal=(0, -1, 0))
    if hi > 0.01:
        g.poly([(x0, ya + hi, a), (x1, ya + hi, a), (x1, yb + hi, b), (x0, yb + hi, b)], mat, normal=(0, 1, 0))


# ---------------------------------------------------------------- outside
def porch(v):
    # landing and canopy at the main door (east)
    v.slab(X1 + 0.15, -12.4, X1 + 3.2, -6.4, 0, 0.3, 'travertine', 'concrete', edge='travertine', lm_top=0.6, lm_bottom=0, skip='D')
    v.block(X1 + 0.15, -3.0, -12.4, X1 + 3.2, -0.3, -6.4, 'stone', skip='UD', lm=0.3)
    for k in range(3):
        v.block(X1 + 3.2 + k * 0.4, -3.0, -11.6, X1 + 3.6 + k * 0.4, -0.14 * (k + 1), -7.2, 'travertine', skip='D', lm=0.3)
    v.slab(X1 + 0.15, -12.4, X1 + 3.4, -6.4, 3.4, 0.2, 'roof', 'slat', edge='bronze', lm_top=0.12, lm_bottom=0.5, lod='side')
    for z in (-12.1, -6.7):
        v.column(X1 + 3.1, z, 0, 3.2, 0.18, 'oak')
    # the name: over the main door and on the sea front
    e = X1 + 3.42
    art(v.trim, (e, 3.45, -7.2), (e, 3.45, -11.6), (e, 4.1375, -11.6), (e, 4.1375, -7.2), 'sign', None)
    v.trim.box(e - 0.08, 3.4, -11.66, e - 0.004, 4.19, -7.14, 'bronze')
    # signs hang in front of the beam between the two rows of glass
    w, h = 4.0, 4.0 * 320 / 2048
    z = ZS + 0.27
    y = 3.425 - h / 2
    v.trim.box(-w / 2 - 0.06, y - 0.06, ZS + 0.15, w / 2 + 0.06, y + h + 0.06, z - 0.004, 'bronze')
    art(v.trim, (-w / 2, y, z), (w / 2, y, z), (w / 2, y + h, z), (-w / 2, y + h, z), 'sign', None)
