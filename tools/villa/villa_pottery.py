"""「溪山窑」, the pottery on the river (+z looks west over the court to the river, +x south, -x north to the kiln).

Three barrel vaults of kiln brick stand side by side, open or glazed at their ends, like kilns themselves:
  middle   the throwing hall, two storeys high in front; behind it the glazing bench below and the painting loft above
  right    the showroom, where what the player has fired stands on the shelves
  left     the clay yard, open at both ends, on the way to the kiln
Behind them a block of two floors: kitchen, drying room, bedroom and bath, and a roof terrace.
North of the court the dragon kiln climbs the hill: 26 m of brick vault one can walk through, holes to feed it from both
sides, steps along it, a stepped roof of grey tiles on timber posts and a chimney at the top.
Items: pottery_items.py. Furnishing: villa_pottery_rooms.py. The ground under the kiln: src/world/pottery/ground.ts.
"""
import math

import numpy as np

from arch import MIN_COL, Villa
from tile_roof import TILE, WOOD, Plane, band, cover, sweep

BRICK, OLD, SOOT, STONE, IRON = 'kiln_brick', 'old_brick', 'soot_brick', 'bluestone', 'black_metal'
T = 0.42                                         # thickness of the vaults and of the walls that carry them
F1, F2 = 3.6, 7.2                                # loft, roof terrace
YARD = -0.15                                     # paving of the court
# the vaults: middle, half width inside, springing, first and last z
B = (0.0, 4.4, 3.2, -9.2, 7.0)
A = (9.2, 2.9, 2.6, -7.0, 4.2)
C = (-8.3, 2.5, 2.3, -5.0, 5.0)
SCREEN = 6.0                                     # the glass front of the middle vault, set back under its edge
LOFT = -2.4                                      # front edge of the loft
RX0, RX1, RZ0, RZ1 = -4.61, 9.6, -14.8, -9.2      # the block behind (middle of its walls)
STAIR = (2.42, 3.64, 3.5, LOFT + 0.05)           # hall to loft: x from, to; z foot, head
STAIR2 = (RZ0 + T / 2, RZ0 + T / 2 + 1.2, 8.6, 3.0)      # loft level to the roof: z from, to; x foot, head
HUT = (1.7, 9.2)                                 # the little vault over its head
COURT = (-15.4, 7.0, 13.2, 17.8)
# the dragon kiln: its middle in z, where it begins and ends in x, how fast it climbs
KZ, K0, K1, RISE = 11.0, -20.0, -45.0, 0.2
KW, KS, KR = 1.12, 0.82, 1.36                    # inside: half width, springing, rise of the vault
KT = 0.4
DOORS = (-24.6, -32.6, -40.6)                    # middle of its three doors, all on the side of the river
WALK = (1.66, 2.78)                              # the steps beside it, from its middle
SHED, PITCH = 3.45, 0.42                         # reach of its roof to each side
PROBE_BOUNDS = (-48.0, -0.9, -15.6, 14.0, 11.0, 18.4)


def ground(x):
    """The slope the kiln lies on."""
    return YARD + max(0.0, K0 - x) * RISE


def build():
    v = Villa('pottery')
    floors(v)
    throwing_hall(v)
    showroom(v)
    clay_yard(v)
    links(v)
    back_block(v)
    terrace(v)
    court(v)
    kiln(v)
    shed(v)
    chimney(v)
    import pottery_items  # noqa: F401
    import villa_pottery_rooms
    villa_pottery_rooms.furnish(v)
    v.col.extra['indoor'] = [[-B[1], B[3], B[1], SCREEN], [A[0] - A[1], A[3], A[0] + A[1], 3.4], [RX0, RZ0, RX1, RZ1], [B[1], -5.6, 6.3, -3.6]]
    v.col.extra['kit'] = 'pottery_kit'
    return v


# ================================================================ vaults
def arc_uv(geo, pts, u0, u1, s0, s1, tile, across=False):
    """Texture of the last face: u along the vault, v round it, so that the courses run the whole length."""
    f = geo.faces[-1]
    lut = {tuple(float(c) for c in p): uv for p, uv in zip(pts, ((u0, s0), (u1, s0), (u1, s1), (u0, s1)))}
    f[2] = [(lut[q][1] / tile, lut[q][0] / tile) if across else (lut[q][0] / tile, lut[q][1] / tile) for q in f[0]]


def vault(v, spec, slots=(), n=22, axis='z', mats=(BRICK, BRICK), y0=0.0, ribs=(), t=T, lm=(1.0, 0.8), foot=0.0):
    """Barrel over the walls: `spec` = middle, half width inside, springing, from, to. `slots` are openings (piece of the
    arc from the left, from, to) with glass in them; `ribs` where bands of brick stand out of it on the outside."""
    c, r, spring, z0, z1 = spec
    P = (lambda a, y, b: (a, y, b)) if axis == 'z' else (lambda a, y, b: (b, y, a))
    N = lambda a, y, b: P(a, y, b)                                                                    # noqa: E731
    S = v.shell

    def at(k, R):
        q = math.pi * (1 - k / n)
        return c + R * math.cos(q), y0 + spring + R * math.sin(q)
    tile = 1.35
    for k in range(n):
        mine = sorted((a, b) for (i, a, b) in slots if i == k)
        cuts = [z0] + [q for a, b in mine for q in (a, b)] + [z1]
        mid = math.pi * (1 - (k + 0.5) / n)
        out = N(math.cos(mid), math.sin(mid), 0)
        for R, side in ((r, -1), (r + t, 1)):
            (a0, h0), (a1, h1) = at(k, R), at(k + 1, R)
            s0, s1 = spring + math.pi * R * k / n, spring + math.pi * R * (k + 1) / n
            for za, zb in zip(cuts[::2], cuts[1::2]):
                if zb - za < 0.01:
                    continue
                m = max(1, round((zb - za) / 6))
                for j in range(m):
                    p, q = za + (zb - za) * j / m, za + (zb - za) * (j + 1) / m
                    pts = [P(a0, h0, p), P(a0, h0, q), P(a1, h1, q), P(a1, h1, p)]
                    S.poly(pts, mats[0 if side < 0 else 1], lm=lm[0 if side < 0 else 1], normal=tuple(side * o for o in out))
                    arc_uv(S, pts, p, q, s0, s1, tile)
        (i0, y0a), (i1, y1a), (o0, u0), (o1, u1) = at(k, r), at(k + 1, r), at(k, r + t), at(k + 1, r + t)
        for za, zb in mine:                                              # reveal of the opening, its frame and the glass
            for (p, q, nn) in ((P(i0, y0a, za), P(o0, u0, za), N(math.sin(mid), -math.cos(mid), 0)), (P(i1, y1a, za), P(o1, u1, za), N(-math.sin(mid), math.cos(mid), 0))):
                d = np.array(P(0, 0, zb - za))
                S.poly([p, q, tuple(np.array(q) + d), tuple(np.array(p) + d)], mats[1], lm=0.5, normal=nn)
            for z, sg in ((za, 1), (zb, -1)):
                S.poly([P(i0, y0a, z), P(i1, y1a, z), P(o1, u1, z), P(o0, u0, z)], mats[1], lm=0.5, normal=N(0, 0, sg))
            g0, g1 = at(k, r + t * 0.72), at(k + 1, r + t * 0.72)
            v.glass.poly([P(*g0, za), P(*g0, zb), P(*g1, zb), P(*g1, za)], 'glass')
            up = N(math.cos(mid), math.sin(mid), 0)
            for (p, q) in ((P(*g0, za), P(*g0, zb)), (P(*g1, za), P(*g1, zb)), (P(*g0, za + 0.03), P(*g1, za + 0.03)), (P(*g0, zb - 0.03), P(*g1, zb - 0.03))):
                v.beam(p, q, 0.06, 0.09, IRON, up=up, caps=False)
        lo, hi = min(y0a, y1a), max(u0, u1)
        a, b = P(min(i0, o0, i1, o1), lo, z0), P(max(i0, o0, i1, o1), hi, z1)
        v.col.box(a[0], a[1], a[2], b[0], b[1], b[2])
        for z, sg in ((z0, -1), (z1, 1)):                                # the ends: bricks standing on edge round the arch
            pts = [P(i0, y0a, z), P(o0, u0, z), P(o1, u1, z), P(i1, y1a, z)]
            S.poly(pts, mats[1], lm=0.6, normal=N(0, 0, sg))
            m = spring + math.pi * (r + t / 2) / n * np.array([k, k + 1])
            arc_uv(S, pts, 0.0, 0.62, m[0], m[1], tile)
    for (z, w, d) in ribs:                                               # a band of brick that runs round the outside and down the walls
        R0, R1 = r + t - 0.01, r + t + d
        for k in range(n):
            a, b, e, f = at(k, R0), at(k + 1, R0), at(k, R1), at(k + 1, R1)
            mid = math.pi * (1 - (k + 0.5) / n)
            pts = [P(*e, z - w / 2), P(*e, z + w / 2), P(*f, z + w / 2), P(*f, z - w / 2)]
            v.trim.poly(pts, mats[1], normal=N(math.cos(mid), math.sin(mid), 0))
            arc_uv(v.trim, pts, 0, w, spring + math.pi * R1 * k / n, spring + math.pi * R1 * (k + 1) / n, tile)
            for sg in (-1, 1):
                v.trim.poly([P(*a, z + sg * w / 2), P(*b, z + sg * w / 2), P(*f, z + sg * w / 2), P(*e, z + sg * w / 2)], mats[1], normal=N(0, 0, sg))
        for sg in (-1, 1):
            x0, x1 = sorted((c + sg * R0, c + sg * R1))
            v._bx(v.trim, axis == 'z', x0, x1, y0 + foot, y0 + spring, z - w / 2, z + w / 2, mats[1])
    for sg in (-1, 1):                                                   # a lip of stone where the vault begins
        for (e, d, m) in ((r + t, 0.05, STONE),):
            x0, x1 = sorted((c + sg * (e - 0.01), c + sg * (e + d)))
            v._bx(v.trim, axis == 'z', x0, x1, y0 + spring - 0.07, y0 + spring, z0, z1, m)


def curve(spec, x):
    """Height of the inside of a vault over its springing at x."""
    return math.sqrt(max(0.0, spec[1] ** 2 - (x - spec[0]) ** 2))


def screen(v, spec, z, cols, rows, door, y0=0.0, label='玻璃门'):
    """End of a vault closed with steel and glass: `cols` x of the upright bars, `rows` heights of the cross bars, `door`
    = (from, to, height, panels, which slide)."""
    c, r, spring = spec[:3]
    a, b, h, panels, slide = door
    G, F = v.glass, v.trim
    n = 24
    e = r - 0.05
    ring = [(c + e * math.cos(math.pi * (1 - k / n)), y0 + spring + e * math.sin(math.pi * (1 - k / n))) for k in range(n + 1)]
    G.poly([(c - e, y0 + h, z), (c + e, y0 + h, z)] + [(x, y, z) for x, y in reversed(ring)], 'glass')
    for p, q in ((c - e, a), (b, c + e)):
        if q - p > 0.05:
            G.poly([(p, y0 + 0.05, z), (q, y0 + 0.05, z), (q, y0 + h, z), (p, y0 + h, z)], 'glass')
            v._cbox(True, p - 0.05, q, y0, y0 + spring, z - MIN_COL / 2, z + MIN_COL / 2, cam=False)
            F.box(p, y0, z - 0.05, q, y0 + 0.07, z + 0.05, IRON)
    v._cbox(True, a, b, y0 + h, y0 + spring, z - MIN_COL / 2, z + MIN_COL / 2, cam=False)
    v._cbox(True, c - r, c + r, y0 + spring, y0 + spring + r * 0.8, z - MIN_COL / 2, z + MIN_COL / 2, cam=False)
    for (p, q) in zip(ring, ring[1:]):
        v.beam((*p, z), (*q, z), 0.12, 0.09, IRON, up=((p[0] + q[0]) / 2 - c, (p[1] + q[1]) / 2 - y0 - spring + 0.01, 0), caps=False)
    for s in (-1, 1):
        F.box(c + s * e - 0.045, y0, z - 0.06, c + s * e + 0.045, y0 + spring, z + 0.06, IRON)
    for x in cols:
        top = y0 + spring + curve(spec, x) - 0.04
        F.box(x - 0.022, y0 + (h if a + 0.01 < x < b - 0.01 else 0.05), z - 0.05, x + 0.022, top, z + 0.05, IRON)
    for y in rows:
        w = r if y <= spring else math.sqrt(max(0.01, r * r - (y - spring) ** 2))
        for p, q in ((c - w + 0.04, a), (b, c + w - 0.04)) if y < h - 0.01 else ((c - w + 0.04, c + w - 0.04),):
            t = 0.05 if abs(y - h) < 0.01 or abs(y - spring) < 0.01 else 0.018
            F.box(p, y0 + y - t, z - 0.055, q, y0 + y + t, z + 0.055, IRON)
    for x in (a, b):
        F.box(x - 0.04, y0, z - 0.075, x + 0.04, y0 + h, z + 0.075, IRON)
    v._fill(dict(kind='slider', track=IRON, panels=panels, slide=slide, label=label), True, z, a + 0.04, b - 0.04, y0, y0 + h - 0.05, 0.2)


def tympanum(v, spec, z, y, mat=BRICK, out=(1, -1), holes=(), t=T):
    """Brick wall that closes a vault from the height y up to its curve; `holes` are round windows (x, height, radius)."""
    c, r, spring = spec[:3]
    n = 22
    for sg in (-1, 1):
        d = z + sg * t / 2
        if not holes:
            pts = [(c - math.sqrt(max(0, r * r - max(0, y - spring) ** 2)), y, d), (c + math.sqrt(max(0, r * r - max(0, y - spring) ** 2)), y, d)]
            pts += [(c + r * math.cos(q), spring + r * math.sin(q), d) for q in (math.pi * k / n for k in range(n + 1)) if spring + r * math.sin(q) > y + 1e-3 or y <= spring]
            v.shell.poly(dedupe(pts), mat, normal=(0, 0, sg))
        else:
            (hx, hy, hr), = holes                                        # fan between the round window and the curve
            m = 32
            lim = []
            for k in range(m):
                q = 2 * math.pi * k / m
                dx, dy = math.cos(q), math.sin(q)
                s = 0.0
                while s < 12:
                    x, w = hx + dx * s, hy + dy * s
                    if w < y - 1e-6 or abs(x - c) > r or (w > spring and (x - c) ** 2 + (w - spring) ** 2 > r * r):
                        break
                    s += 0.004
                lim.append((hx + dx * s, max(y, hy + dy * s)))
            for k in range(m):
                q0, q1 = 2 * math.pi * k / m, 2 * math.pi * (k + 1) / m
                i0, i1 = (hx + hr * math.cos(q0), hy + hr * math.sin(q0)), (hx + hr * math.cos(q1), hy + hr * math.sin(q1))
                o0, o1 = lim[k], lim[(k + 1) % m]
                v.shell.poly([(*i0, d), (*o0, d), (*o1, d), (*i1, d)], mat, normal=(0, 0, sg))
                if abs(o0[1] - y) < 0.02 < abs(o1[1] - y) or abs(o1[1] - y) < 0.02 < abs(o0[1] - y):      # the corner at the foot
                    cx = c + (r if (o0[0] + o1[0]) / 2 > c else -r)
                    v.shell.poly([(*o0, d), (cx, y, d), (*o1, d)], mat, normal=(0, 0, sg), lm=0.7)
    for (hx, hy, hr) in holes:
        m = 32
        for k in range(m):
            q0, q1 = 2 * math.pi * k / m, 2 * math.pi * (k + 1) / m
            p0, p1 = (hx + hr * math.cos(q0), hy + hr * math.sin(q0)), (hx + hr * math.cos(q1), hy + hr * math.sin(q1))
            mid = (math.cos((q0 + q1) / 2), math.sin((q0 + q1) / 2))
            v.trim.poly([(*p0, z - t / 2), (*p1, z - t / 2), (*p1, z + t / 2), (*p0, z + t / 2)], mat, normal=(-mid[0], -mid[1], 0))
            v.beam((*p0, z), (*p1, z), 0.09, 0.07, IRON, up=(mid[0], mid[1], 0), caps=False)
            for sg in (-1, 1):                                           # bricks on edge round it
                a0, a1 = (hx + (hr + 0.22) * math.cos(q0), hy + (hr + 0.22) * math.sin(q0)), (hx + (hr + 0.22) * math.cos(q1), hy + (hr + 0.22) * math.sin(q1))
                d = z + sg * (t / 2 + 0.018)
                v.trim.poly([(*p0, d), (*a0, d), (*a1, d), (*p1, d)], mat, normal=(0, 0, sg))
        v.glass.poly([(hx + hr * math.cos(2 * math.pi * k / 24), hy + hr * math.sin(2 * math.pi * k / 24), z) for k in range(24)], 'glass')
        v.trim.box(hx - 0.018, hy - hr, z - 0.03, hx + 0.018, hy + hr, z + 0.03, IRON)
        v.trim.box(hx - hr, hy - 0.018, z - 0.03, hx + hr, hy + 0.018, z + 0.03, IRON)
    v._cbox(True, c - r, c + r, y, spring + r * 0.86, z - t / 2, z + t / 2)


def dedupe(p):
    p = [q for k, q in enumerate(p) if math.dist(q, p[k - 1]) > 1e-4]
    return p


def side_wall(v, x, z0, z1, h, ops=(), out=1, y0=0.0):
    """Wall under the foot of a vault. `out`: the side (in x) that is outdoors."""
    v.wall(x, z0, x, z1, y0, y0 + h, T, (BRICK, BRICK), ops, lm=(1.0, 1.0), skirt=False, tile=1.35)


# ================================================================ the house
def floors(v):
    v.slab(-B[1] - T, RZ0 - T / 2, RX1 + T / 2, RZ1 + T / 2, 0.0, 0.16, 'concrete', 'concrete', edge=STONE, lm_bottom=0, skip='D')
    v.slab(-B[1] - T, RZ1 + T / 2, B[1] + T, A[4] + 0.4, 0.0, 0.16, 'concrete', 'concrete', edge=STONE, lm_bottom=0, skip='D')
    v.slab(B[1] + T, A[3] - T / 2 - 0.05, A[0] + A[1] + T, A[4] + 0.4, 0.0, 0.16, 'concrete', 'concrete', edge=STONE, lm_bottom=0, skip='D')
    v.slab(-B[1] - T, A[4] + 0.4, B[1] + T, B[4] + 0.4, 0.0, 0.16, STONE, 'concrete', edge=STONE, lm_bottom=0, skip='D')
    v.slab(C[0] - C[1] - T - 0.1, C[3] - 0.5, -B[1] - T, C[4] + 0.4, 0.0, 0.16, OLD, 'concrete', edge=STONE, lm_bottom=0, skip='D')
    v.block(-B[1] - T + 0.05, -0.9, RZ0 - T / 2 + 0.05, RX1 + T / 2 - 0.05, -0.16, A[4] + 0.34, 'fieldstone', skip='UD', lm=0.35, collide=False)
    v.finish(A[0] - A[1], A[3], A[0] + A[1], 3.4, 0.012, 'tea_brick')
    v.finish(RX0 + T / 2, RZ0 + T / 2, 2.7, RZ1 - T / 2, 0.012, 'tea_brick')
    for x in np.arange(-4.4 + 1.1, 4.4, 1.1):                            # joints of the poured floor
        v.trim.box(x - 0.004, -0.004, LOFT, x + 0.004, 0.002, SCREEN, IRON, skip='D')


def throwing_hall(v):
    x = B[1] + T / 2
    back = RZ1
    win = dict(kind='glass', pane=1.0, sill=0.9, head=2.5, arch=0.35, surround=0.0)
    side_wall(v, -x, back, B[4], B[2], [dict(at=-2.1, w=1.5, kind='open', head=2.35, arch=0.4, surround=0.0), dict(at=1.0, w=1.6, **win), dict(at=3.4, w=1.6, **win)])
    side_wall(v, x, back, B[4], B[2], [dict(at=-5.35, w=1.5, kind='open', head=2.3, arch=0.4, surround=0.0)])
    lights = [(5, z, z + 1.0) for z in (-7.4, -4.6, 0.6, 3.4)] + [(16, z, z + 1.0) for z in (-7.4, -4.6, 0.6, 3.4)] + [(k, z, z + 0.62) for k in (10, 11) for z in (-6.2, -1.2, 2.2)]
    vault(v, B, lights, ribs=[(6.72, 0.56, 0.13), (3.0, 0.3, 0.07), (-0.6, 0.3, 0.07), (-4.2, 0.3, 0.07), (-7.8, 0.3, 0.07)], foot=YARD)
    screen(v, B, SCREEN, [q for k in range(1, 8) for q in (-4.4 + 8.8 * k / 8,)], (0.95, 2.6, 3.2, 4.35, 5.5, 6.6), (-2.2, 2.2, 2.6, 4, {1: -1, 2: 1}))
    # the loft: planks on steel beams, an iron railing
    v.slab(-B[1], back + T / 2, B[1], LOFT, F1, 0.09, 'tea_floor', 'tea_board', edge='tea_timber', holes=())
    for z in np.arange(back + 0.9, LOFT, 1.45):
        for (y0, y1, w) in ((F1 - 0.34, F1 - 0.32, 0.08), (F1 - 0.115, F1 - 0.09, 0.08), (F1 - 0.32, F1 - 0.115, 0.008)):
            v.trim.box(-B[1], y0, z - w, B[1], y1, z + w, IRON)
    v.trim.box(-B[1], F1 - 0.36, LOFT - 0.1, B[1], F1, LOFT, IRON)
    v.iron(-B[1] + 0.02, LOFT - 0.06, STAIR[0] - 0.02, LOFT - 0.06, F1)
    v.iron(STAIR[1] + 0.02, LOFT - 0.06, B[1] - 0.05, LOFT - 0.06, F1)
    v.stair(STAIR[0], STAIR[1], STAIR[2], STAIR[3], 0.0, F1, 20, 'z', 'tea_board', ('-', '+'), timber=None)
    # the end wall: two storeys of the block behind show through it
    v.wall(-B[1] - T, back, B[1] + T, back, 0.0, F1, T, (BRICK, BRICK), [dict(at=-3.2, w=1.5, kind='open', head=2.4, arch=0.45, surround=0.0), dict(at=1.2, w=1.1, kind='door', head=2.2, mat='tea_timber', label='晾坯间的门')], skirt=False, tile=1.35)
    v.wall(-B[1] - T, back, B[1] + T, back, F1, F2 + 0.95, T, (BRICK, BRICK), [dict(at=1.3, w=1.6, kind='open', head=2.4, arch=0.45, surround=0.0)], skirt=False, tile=1.35)


def showroom(v):
    c, r, h, z0, z1 = A
    x0, x1 = c - r - T / 2, c + r + T / 2
    win = dict(kind='glass', pane=1.0, sill=0.55, head=2.15, arch=0.3, surround=0.0)
    side_wall(v, x0, z0, z1, h, [dict(at=-5.35, w=1.5, kind='open', head=2.25, arch=0.4, surround=0.0)])
    side_wall(v, x1, z0, z1, h, [dict(at=-5.4, w=1.3, **win), dict(at=1.2, w=1.3, **win)])
    vault(v, A, [(k, z, z + 0.55) for k in (6, 11) for z in (-5.6, -3.2, -0.8, 1.6)], n=18, ribs=[(3.94, 0.52, 0.12), (0.6, 0.28, 0.07), (-3.0, 0.28, 0.07), (-6.75, 0.5, 0.07)], foot=YARD)
    v.wall(x0 - T / 2, z0, x1 + T / 2, z0, 0.0, h, T, (BRICK, BRICK), (), skirt=False, tile=1.35)
    tympanum(v, A, z0, h, holes=((c, 3.75, 0.85),))
    screen(v, A, 3.4, [c - 1.45, c, c + 1.45], (0.7, 2.3, 2.6, 3.6, 4.6), (c - 1.45, c + 1.45, 2.3, 2, {0: 1}))


def clay_yard(v):
    c, r, h, z0, z1 = C
    x0, x1 = c - r - T / 2, c + r + T / 2
    op = dict(kind='open', head=2.05, arch=0.6, surround=0.0)
    side_wall(v, x0, z0, z1, h, [dict(at=-3.9, w=1.7, sill=0.95, **op), dict(at=-0.85, w=1.7, **op), dict(at=2.2, w=1.7, sill=0.95, **op)])
    side_wall(v, x1, z0, z1, h, [dict(at=-2.1, w=1.5, kind='open', head=2.05, arch=0.4, surround=0.0)])
    vault(v, C, [(k, z, z + 0.5) for k in (5, 10) for z in (-3.4, -0.2, 3.0)], n=16, ribs=[(4.74, 0.52, 0.12), (1.7, 0.28, 0.07), (-1.6, 0.28, 0.07), (-4.74, 0.52, 0.12)], foot=YARD)


def links(v):
    """Glass passages between the vaults."""
    for (x0, x1, za, zb, h) in ((B[1] + T, A[0] - A[1] - T, -5.55, -3.65, 2.55), (C[0] + C[1] + T, -B[1] - T, -2.3, -0.4, 2.42)):
        v.slab(x0, za - 0.15, x1, zb + 0.15, h, 0.12, 'zisha', 'tea_board', edge=IRON)
        if x1 - x0 > 0.7:
            for z in (za, zb):
                v._fill(dict(kind='glass', panes=1), True, z, x0, x1, 0.0, h - 0.12, 0.1)
        else:
            for z in (za, zb):
                v.wall(x0, z, x1, z, 0.0, h - 0.12, 0.2, (BRICK, BRICK), skirt=False, tile=1.35)


def back_block(v):
    xs, zs = (RX0, RX1), (RZ0, RZ1)
    g = dict(kind='glass', pane=0.8)
    e0 = [dict(at=-3.7, w=2.4, sill=0.95, head=2.5, **g), dict(at=0.2, w=1.6, sill=0.95, head=2.5, **g), dict(at=5.2, w=2.4, sill=1.5, head=2.5, **g)]
    e1 = [dict(at=-3.7, w=2.4, sill=0.5, head=2.6, **g), dict(at=1.0, w=0.9, sill=1.3, head=2.5, **g), dict(at=4.2, w=3.6, sill=0.9, head=2.6, **g)]
    M = (BRICK, 'limewash')
    for (y0, y1, ops, n_) in ((0.0, F1, e0, 0), (F1, F2 + 0.95, e1, 1)):
        v.wall(RX0 - T / 2, RZ0, RX1 + T / 2, RZ0, y0, y1, T, M, ops, skirt=False, tile=1.35, lod='-')
        v.wall(RX0, RZ0, RX0, RZ1, y0, y1, T, M, [dict(at=-12.6, w=1.8, sill=0.95 if n_ == 0 else 0.5, head=2.5, **g)], skirt=False, tile=1.35, lod='-')
        v.wall(RX1, RZ0, RX1, RZ1, y0, y1, T, M[::-1], [dict(at=-12.8, w=1.8, sill=0.9, head=2.5, **g)], skirt=False, tile=1.35, lod='+')
    south = [dict(at=6.6, w=1.05, kind='door', head=2.2, mat='tea_timber', label='后院的门')]
    v.wall(B[1] + T, RZ1, RX1 + T / 2, RZ1, 0.0, F1, T, ('limewash', BRICK), south, skirt=False, tile=1.35, lod='+')
    v.wall(B[1] + T, RZ1, RX1 + T / 2, RZ1, F1, F2 + 0.95, T, ('limewash', BRICK), [dict(at=5.6, w=3.0, sill=0.0, head=2.5, kind='slider', track=IRON, panels=2, slide={0: 1})], skirt=False, tile=1.35, lod='+')
    # a small balcony before the landing, over the passage behind the showroom
    v.slab(5.3, RZ1 + T / 2, 9.0, RZ1 + T / 2 + 1.5, F1, 0.14, 'tea_board', 'tea_board', edge=IRON)
    v.iron(5.3, RZ1 + T / 2 + 1.44, 9.0, RZ1 + T / 2 + 1.44, F1)
    for x in (5.34, 8.96):
        v.iron(x, RZ1 + T / 2, x, RZ1 + T / 2 + 1.44, F1)
    for (a, b) in ((1.3, 2.9), (5.6, 8.6)):                               # sills of the two ways through the wall
        v.slab(a, RZ1 - T / 2, b, RZ1 + T / 2, F1, 0.06, 'tea_floor', 'limewash', edge='limewash', collide=False)
    for y in (F1 - 0.12, F2 - 0.1):                                       # courses of stone and of bricks on end round the outside
        for (x0, z0, x1, z1, o) in ((RX0 - T / 2, RZ0, RX1 + T / 2, RZ0, -1), (RX0, RZ0 - T / 2, RX0, RZ1 - T / 2, -1), (RX1, RZ0 - T / 2, RX1, RZ1 + T / 2, 1)):
            v.band(x0, z0, x1, z1, y, y + 0.16, o, T, STONE)
    for (x, sx) in ((RX0, -1), (RX1, 1)):
        for (y0, y1) in ((0.0, F1 - 0.12), (F1 + 0.04, F2 - 0.1), (F2 + 0.06, F2 + 0.95)):
            o, z = x + sx * T / 2, RZ0 - T / 2                            # pilasters round the corner, outside only
            v.trim.box(o + sx * 0.05, y0, z - 0.05, o - sx * 0.46, y1, z + 0.01, BRICK, skip='D')
            v.trim.box(o + sx * 0.05, y0, z + 0.01, o - sx * 0.01, y1, z + 0.46, BRICK, skip='D')
    hole = (STAIR2[3] - 0.0, STAIR2[0], 7.0, STAIR2[1])
    v.slab(RX0 + T / 2, RZ0 + T / 2, RX1 - T / 2, RZ1 - T / 2, F1, 0.26, 'tea_floor', 'limewash', edge='limewash')
    v.slab(RX0 + T / 2, RZ0 + T / 2, RX1 - T / 2, RZ1 - T / 2, F2, 0.3, 'tea_brick', 'limewash', edge='limewash', holes=[hole])
    v.stair(STAIR2[0], STAIR2[1], STAIR2[2], STAIR2[3], F1, F2, 20, 'x', 'tea_board', ('+',))
    L = ('limewash', 'limewash')
    # below: kitchen | drying room;   above: bedroom, bath | landing with the stair
    v.wall(2.8, RZ0, 2.8, RZ1, 0.0, F1 - 0.26, 0.16, L, [dict(at=-11.4, w=1.0, kind='door', head=2.15, mat='tea_timber', label='厨房的门')], skirt=False)
    v.wall(0.7, RZ0, 0.7, RZ1, F1, F2 - 0.3, 0.16, L, [dict(at=-10.7, w=1.0, kind='door', head=2.15, mat='tea_timber', label='卧室的门')], skirt=False)
    v.wall(0.7, -12.0, 2.9, -12.0, F1, F2 - 0.3, 0.16, L, [dict(at=1.45, w=0.95, kind='door', head=2.15, mat='tea_timber', label='浴室的门', hinge='b')], skirt=False)
    v.wall(2.9, RZ0, 2.9, -12.0, F1, F2 - 0.3, 0.16, L, (), skirt=False)
    v.finish(0.78, RZ0 + T / 2, 2.82, -12.08, F1 + 0.012, 'bath_tile')


def terrace(v):
    c = 'travertine'
    for (x0, z0, x1, z1) in ((RX0 - T / 2, RZ0 - T / 2, RX1 + T / 2, RZ0 + T / 2), (RX0 - T / 2, RZ0 + T / 2, RX0 + T / 2, RZ1 - T / 2), (RX1 - T / 2, RZ0 + T / 2, RX1 + T / 2, RZ1 - T / 2), (RX0 - T / 2, RZ1 - T / 2, RX1 + T / 2, RZ1 + T / 2)):
        v.trim.box(x0 - 0.04, F2 + 0.95, z0 - 0.04, x1 + 0.04, F2 + 1.02, z1 + 0.04, STONE)
    # the little vault over the stair
    a, b = HUT
    mid = RZ0 + T / 2 + 0.72
    spec = (mid, 0.72, 2.0, a, b)
    for z, s in ((mid - 0.72 - 0.1, -1), (mid + 0.72 + 0.1, 1)):
        ops = [dict(at=1.9, w=0.95, kind='open', head=1.95)] if s > 0 else []
        v.wall(a, z, b, z, F2, F2 + 2.0, 0.2, (BRICK, 'limewash') if s < 0 else ('limewash', BRICK), ops, skirt=False, tile=1.35)
    vault(v, spec, [(5, 3.6, 4.4), (5, 6.0, 6.8)], n=10, axis='x', mats=('limewash', BRICK), y0=F2, t=0.2)
    for x, s in ((a + 0.1, -1), (b - 0.1, 1)):
        v.wall(x, mid - 0.72, x, mid + 0.72, F2, F2 + 2.0, 0.2, (BRICK, 'limewash') if s < 0 else ('limewash', BRICK), (), skirt=False, tile=1.35)
        for sg in (-1, 1):
            v.shell.poly([(x + sg * 0.1, F2 + 2.0 + 0.72 * math.sin(q), mid + 0.72 * math.cos(q)) for q in (math.pi * k / 10 for k in range(11))], BRICK if sg == s else 'limewash', normal=(sg, 0, 0))
        v.col.box(x - 0.15, F2 + 2.0, mid - 0.7, x + 0.15, F2 + 2.6, mid + 0.7)


def court(v):
    x0, z0, x1, z1 = COURT
    v.slab(x0, z0 + 0.4, x1, z1, YARD, 0.2, OLD, 'concrete', edge=STONE, lm_bottom=0, skip='D')
    v.slab(x0, C[4] + 0.4, -B[1] - T, z0 + 0.4, YARD, 0.2, OLD, 'concrete', edge=STONE, lm_bottom=0, skip='D')
    v.slab(B[1] + T, A[4] + 0.4, x1, z0 + 0.4, YARD, 0.2, OLD, 'concrete', edge=STONE, lm_bottom=0, skip='D')
    v.slab(K0 - 0.4, 5.6, x0, 15.4, YARD, 0.2, OLD, 'concrete', edge=STONE, lm_bottom=0, skip='D')
    v.slab(-15.4, C[3] - 0.5, C[0] - C[1] - T - 0.1, C[4] + 0.4, YARD, 0.2, OLD, 'concrete', edge=STONE, lm_bottom=0, skip='D')
    v.slab(-13.0, C[3] - 3.0, -B[1] - T, C[3] - 0.5, YARD, 0.2, OLD, 'concrete', edge=STONE, lm_bottom=0, skip='D')
    v.slab(B[1] + T, RZ1 + T / 2, RX1 + 2.6, A[3] - T / 2, YARD, 0.2, OLD, 'concrete', edge=STONE, lm_bottom=0, skip='D')
    # a path of blue stone from the gate to the door, and one across to the kiln
    for k in range(9):
        z = 7.7 + k * 1.12
        v.trim.box(-1.15, YARD - 0.02, z, 1.15, YARD + 0.012, z + 1.06, STONE, skip='D')
    for k in range(17):
        x = -1.35 - k * 1.06
        v.trim.box(x - 1.0, YARD - 0.02, 10.2, x, YARD + 0.012, 11.8, STONE, skip='D')
    # gate: two piers of brick, a beam, a small roof of grey tiles
    for s in (-1, 1):
        v.block(s * 1.95 - 0.36, YARD, z1 - 0.72, s * 1.95 + 0.36, 2.55, z1, BRICK, skip='D', lm=0.7, tile=1.35)
        v.trim.box(s * 1.95 - 0.42, 2.55, z1 - 0.78, s * 1.95 + 0.42, 2.65, z1 + 0.06, STONE)
        v.trim.box(s * 1.95 - 0.42, YARD, z1 - 0.78, s * 1.95 + 0.42, YARD + 0.22, z1 + 0.06, STONE)
    zc = z1 - 0.36
    for y, h, w in ((2.72, 0.2, 0.2), (3.22, 0.16, 0.16)):
        v.beam((-2.75, y, zc), (2.75, y, zc), w, h, WOOD)
    for x in (-2.3, -1.95, 1.95, 2.3):
        v.trim.box(x - 0.07, 2.6, zc - 0.07, x + 0.07, 3.4, zc + 0.07, WOOD)
    f = lambda r: 0.5 * r + 0.12 * r * r                                                             # noqa: E731
    for (o, e, i) in (((-3.05, zc + 0.95), (1, 0), (0, -1)), ((3.05, zc - 0.95), (-1, 0), (0, 1))):
        cover(v, Plane(o, e, i, 6.1, 3.28, f, lambda u: 0.95, lift=0.16, reach=1.4), rafters=0.36)
    y = 3.28 + f(0.95) + 0.12
    sweep(v.trim, [(x, y + 0.02 + 0.16 * max(0, abs(x) - 2.2) ** 1.5, zc) for x in np.linspace(-3.15, 3.15, 15)], band(0.15, 0.16), TILE)


# ================================================================ the dragon kiln
def cross(t=0.0, n=14):
    """Cross-section of the kiln from the river side (+z) over the top to the hill side: (z from the middle, y)."""
    w, s, r = KW + t, KS, KR + t
    arc = [(w * math.cos(math.pi * k / n), s + r * math.sin(math.pi * k / n)) for k in range(n + 1)]
    return [(w, -0.5)] + arc + [(-w, -0.5)]


def kiln(v):
    S = v.shell
    inner, outer = cross(), cross(KT)
    P = lambda x, q: (x, ground(x) + q[1], KZ + q[0])                                                # noqa: E731
    dw = 0.44                                                                                         # half a door
    edges = sorted({K0, K1, *(d + s * dw for d in DOORS for s in (-1, 1))}, reverse=True)
    xs = []
    for a, b in zip(edges, edges[1:]):
        m = max(1, round((a - b) / 2.4))
        xs += [a + (b - a) * j / m for j in range(m)]
    xs.append(K1)
    head = 1.96
    for prof, side, mat, lm in ((inner, -1, SOOT, 0.9), (outer, 1, OLD, 0.9)):
        s = [0.0]
        for p, q in zip(prof, prof[1:]):
            s.append(s[-1] + math.dist(p, q))
        for x0, x1 in zip(xs, xs[1:]):
            door = any(abs((x0 + x1) / 2 - d) < dw for d in DOORS)
            for k in range(len(prof) - 1):
                p, q = prof[k], prof[k + 1]
                a, b = p, q
                if door and k < len(prof) // 2:                          # the curve begins over the head of the door
                    if q[1] <= head:
                        continue
                    if p[1] < head:
                        f = (head - p[1]) / (q[1] - p[1])
                        a = (p[0] + (q[0] - p[0]) * f, head)
                n = (0, (b[0] - a[0]) * -1, (b[1] - a[1]))
                n = (0.0, -(b[0] - a[0]) * side, (b[1] - a[1]) * side)
                pts = [P(x0, a), P(x1, a), P(x1, b), P(x0, b)]
                S.poly(pts, mat, lm=lm, normal=n)
                arc_uv(S, pts, x0, x1, s[k], s[k + 1], 1.45)
    # doors: a flat face of brick with an arch, the reveal runs in to the curve
    for d in DOORS:
        g = ground(d)
        z1 = KZ + KW + KT + 0.16
        for a, b, y0, y1 in ((d - dw - 0.32, d - dw, -0.4, head), (d + dw, d + dw + 0.32, -0.4, head), (d - dw - 0.32, d + dw + 0.32, head, head + 0.36)):
            S.box(a, g + y0, KZ + 0.7, b, g + y1, z1, OLD, 'ND', lm=0.7)
        for k in range(9):                                                # the arch: bricks on edge
            q0, q1 = math.pi * k / 9, math.pi * (k + 1) / 9
            r0, r1, yb = dw, dw + 0.2, head - 0.24
            f = lambda r, q: (d + r * math.cos(q), g + yb + r * 0.55 * math.sin(q), z1 + 0.03)      # noqa: E731
            S.poly([f(r0, q0), f(r1, q0), f(r1, q1), f(r0, q1)], OLD, lm=0.5, normal=(0, 0, 1))
        v.trim.box(d - dw - 0.38, g + head + 0.36, KZ + 0.95, d + dw + 0.38, g + head + 0.43, z1 + 0.05, STONE)
        v.trim.box(d - dw - 0.02, g - 0.3, KZ + KW - 0.05, d + dw + 0.02, g + 0.02, z1 + 0.02, STONE)
        for s in (-1, 1):
            v.col.box(d + s * (dw + 0.16) - 0.16, g - 0.4, KZ + KW - 0.2, d + s * (dw + 0.16) + 0.16, g + 2.4, z1, True)
        v.col.box(d - dw, g + head, KZ + 0.6, d + dw, g + 2.4, z1, True)
    # what stops a body: walls in short lengths that climb with it
    m = 25
    L = (K1 - K0) / m
    for k in range(m):
        a, b = K0 + L * k, K0 + L * (k + 1)
        y = ground((a + b) / 2)
        spans = [(min(a, b), max(a, b))]
        for d in DOORS:
            spans = [q for p in spans for q in ((p[0], min(p[1], d - dw)), (max(p[0], d + dw), p[1])) if q[1] - q[0] > 0.02]
        for (s0, s1) in spans:
            v.col.box(s0, y - 0.6, KZ + KW, s1, y + 1.5, KZ + KW + KT)
        v.col.box(min(a, b), y - 0.6, KZ - KW - KT, max(a, b), y + 1.5, KZ - KW)
        for (z0, z1, h0, h1) in ((0.86, 1.3, 1.5, 2.0), (0.5, 0.95, 2.03, 2.4), (-0.5, 0.5, 2.16, 2.62), (-0.95, -0.5, 2.03, 2.4), (-1.3, -0.86, 1.5, 2.0)):
            for (s0, s1) in spans if z0 > 0.8 else [(min(a, b), max(a, b))]:         # nothing low behind a door
                v.col.box(s0, y + h0, KZ + z0, s1, y + h1, KZ + z1)
    v.col.ramp(K1, KZ - KW, K0, KZ + KW, ground(K1), ground(K0), 0)
    # inside: a floor of sand in long steps
    n = 25
    for k in range(n):
        a, b = K0 + (K1 - K0) * k / n, K0 + (K1 - K0) * (k + 1) / n
        S.box(b, ground(a) - 0.4, KZ - KW, a, ground((a + b) / 2) + 0.0, KZ + KW, 'soot_brick', 'DNSW', lm=0.7)
    # both ends
    ends(v)
    # holes to throw wood in, two by two along the crown
    x = K0 - 1.6
    v.holes = []
    while x > K1 + 0.8:
        for s in (-1, 1):
            q = math.radians(90 - s * 33)
            c = np.array([x, ground(x) + KS + (KR + KT) * math.sin(q), KZ + (KW + KT) * math.cos(q)])
            up = np.array([0, math.sin(q) / (KR + KT), math.cos(q) / (KW + KT)])
            up /= np.linalg.norm(up)
            ex = np.array([1, -RISE, 0]) / math.hypot(1, RISE)
            side = np.cross(ex, up)
            for o in (-1, 1):
                v.beam(c + side * o * 0.12 - ex * 0.17, c + side * o * 0.12 + ex * 0.17, 0.09, 0.2, OLD, up=tuple(up))
                v.beam(c + ex * o * 0.125 - side * 0.08, c + ex * o * 0.125 + side * 0.08, 0.09, 0.2, OLD, up=tuple(up))
            v.trim.poly([tuple(c + up * 0.02 + ex * a * 0.09 + side * b * 0.09) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 'black', normal=tuple(up))
            v.holes.append(tuple(round(float(w), 3) for w in c + up * 0.1))
        x -= 1.0
    v.col.extra['kiln'] = dict(holes=v.holes)
    # steps on both sides, on a low wall that carries the posts of the roof
    n = 34
    for s in (-1, 1):
        for k in range(n):
            a, b = K0 + 0.0 + (K1 - K0) * k / n, K0 + (K1 - K0) * (k + 1) / n
            z0, z1 = sorted((KZ + s * (KW + KT - 0.02), KZ + s * WALK[1]))
            S.box(b, ground(a) - 0.3, z0, a, ground(b), z1, STONE, 'DW', lm=0.8)
            z0, z1 = sorted((KZ + s * WALK[1], KZ + s * (WALK[1] + 0.42)))
            S.box(b, ground(a) - 0.7, z0, a, ground(b) + 0.3, z1, 'fieldstone', 'D', lm=0.6)
            v.col.box(b, ground(a) - 0.7, z0, a, ground(b) + 0.3, z1, False)
        z0, z1 = sorted((KZ + s * (KW + KT - 0.1), KZ + s * WALK[1]))
        v.col.ramp(K1, z0, K0, z1, ground(K1) + 0.03, ground(K0) + 0.03, 0)


def ends(v):
    S = v.shell
    # the fire mouth
    x, w, h = K0, KW + KT + 0.3, 3.05
    m0, m1, mh = 0.42, 0.34, 0.98                                         # half its width, its sill, and its head
    y0 = YARD
    X = x + 0.34
    for z0, z1, a, b in ((-w, -m0, -0.3, h), (m0, w, -0.3, h), (-m0, m0, -0.3, m1), (-m0, m0, mh, h)):
        S.box(x - 0.3, y0 + a, KZ + z0, X, y0 + b, KZ + z1, OLD, 'D' + ('' if abs(z0) == w or abs(z1) == w else 'NS'), lm=0.8, mats={'W': SOOT})
    v.col.box(x - 0.3, y0 - 0.3, KZ - w, X, y0 + h, KZ + w)
    for k in range(9):
        q0, q1 = math.pi * k / 9, math.pi * (k + 1) / 9
        f = lambda r, q: (X + 0.03, y0 + mh - 0.2 + r * 0.62 * math.sin(q), KZ + r * math.cos(q))      # noqa: E731
        S.poly([f(m0 - 0.02, q0), f(m0 + 0.22, q0), f(m0 + 0.22, q1), f(m0 - 0.02, q1)], OLD, lm=0.5, normal=(1, 0, 0))
    for s in (-1, 1):                                                      # buttresses
        a, b = sorted((s * (w - 0.42), s * (w + 0.04)))
        S.box(X, y0 - 0.2, KZ + a, X + 0.22, y0 + 2.5, KZ + b, OLD, 'DW', lm=0.7)
        S.poly([(X, y0 + 2.86, KZ + a), (X, y0 + 2.86, KZ + b), (X + 0.22, y0 + 2.5, KZ + b), (X + 0.22, y0 + 2.5, KZ + a)], OLD, lm=0.5, normal=(1, 1, 0))
        for z, n in ((KZ + a, -1), (KZ + b, 1)):
            S.poly([(X, y0 + 2.5, z), (X + 0.22, y0 + 2.5, z), (X, y0 + 2.86, z)], OLD, lm=0.5, normal=(0, 0, n))
    v.trim.box(x - 0.38, y0 + h, KZ - w - 0.08, X + 0.08, y0 + h + 0.1, KZ + w + 0.08, STONE)
    v.trim.box(X - 0.02, y0 + m1 - 0.08, KZ - m0 - 0.14, X + 0.16, y0 + m1, KZ + m0 + 0.14, STONE)
    v.trim.box(X - 0.02, y0 + 0.02, KZ - 0.24, X + 0.025, y0 + 0.2, KZ + 0.24, 'black')                   # ash hole
    v.trim.box(x - 0.31, y0 + 0.1, KZ - m0, x - 0.29, y0 + mh, KZ + m0, 'black')                          # dark behind it: the grate
    for k in range(6):
        z = KZ - m0 + (k + 0.5) * m0 / 3
        v.trim.box(x - 0.29, y0 + m1 - 0.02, z - 0.018, X - 0.1, y0 + m1 + 0.018, z + 0.018, IRON)
    v.trim.box(X - 0.02, y0 + 1.86, KZ - 0.34, X + 0.02, y0 + 2.42, KZ + 0.34, 'black')                   # niche of the kiln god
    for (z0, z1, a, b) in ((-0.46, -0.34, 1.78, 2.5), (0.34, 0.46, 1.78, 2.5), (-0.46, 0.46, 2.42, 2.54), (-0.52, 0.52, 1.74, 1.84)):
        v.trim.box(X - 0.02, y0 + a, KZ + z0, X + 0.12, y0 + b, KZ + z1, STONE)
    # the upper end
    y = ground(K1)
    S.box(K1 - 0.4, y - 0.7, KZ - KW - KT - 0.1, K1 + 0.02, y + 2.75, KZ + KW + KT + 0.1, OLD, 'D', lm=0.7, mats={'E': SOOT})
    v.col.box(K1 - 0.4, y - 0.7, KZ - KW - KT, K1 + 0.02, y + 2.75, KZ + KW + KT)
    v.trim.box(K1 - 0.46, y + 2.75, KZ - KW - KT - 0.16, K1 + 0.08, y + 2.84, KZ + KW + KT + 0.16, STONE)


def shed(v):
    n = 4
    v.lamps_at = []
    f = lambda r: PITCH * r + 0.028 * r * r                                                           # noqa: E731
    a0, a1 = K0 + 1.5, K1 - 0.5
    L = (a0 - a1) / n
    for i in range(n):
        x1, x0 = a0 - L * i + (0.0 if i == 0 else 0.42), a0 - L * (i + 1)                             # x0 is the uphill end
        e = ground(x0) + 2.42
        W = x1 - x0
        for (o, al, into) in (((x0, KZ + SHED), (1, 0), (0, -1)), ((x1, KZ - SHED), (-1, 0), (0, 1))):
            cover(v, Plane(o, al, into, W, e, f, lambda u: SHED), rafters=0.55, collide=False)
        for k in range(7):                                                # stopped by boxes that follow the slope
            r0, r1 = SHED * k / 7, SHED * (k + 1) / 7
            for s in (-1, 1):
                za, zb = sorted((KZ + s * (SHED - r0), KZ + s * (SHED - r1)))
                v.col.box(x0, e + f(r0), za, x1, e + f(r1) + 0.2, zb)
        top = e + f(SHED)
        sweep(v.trim, [(x0 - 0.05, top + 0.13, KZ), (x1 + 0.05, top + 0.13, KZ)], band(0.2, 0.18), TILE)
        for x, sg in ((x0, -1), (x1, 1)):                                 # barge boards, the truss behind them
            for s in (-1, 1):
                pts = [(x + sg * 0.02, e + f(r) + 0.02, KZ + s * (SHED - r)) for r in np.linspace(0, SHED, 5)]
                for p, q in zip(pts, pts[1:]):
                    v.beam(p, q, 0.05, 0.26, WOOD, caps=False)
        for x in (x0 + 0.25, (x0 + x1) / 2, x1 - 0.25) if i in (0, n - 1) else (x0 + 0.25, (x0 + x1) / 2):
            g = ground(x)
            pz = WALK[1] + 0.21
            tie = max(e + 0.3, g + 2.92)
            for s in (-1, 1):
                z = KZ + s * pz
                under = e + f(SHED - pz) - 0.09
                v.trim.box(x - 0.17, g + 0.2, z - 0.17, x + 0.17, g + 0.5, z + 0.17, STONE)
                v.trim.box(x - 0.1, g + 0.5, z - 0.1, x + 0.1, under, z + 0.1, WOOD)
                v.col.box(x - 0.15, g, z - 0.15, x + 0.15, under, z + 0.15, False)
                v.beam((x, tie - 0.75, z - s * 0.08), (x, tie - 0.06, z - s * 0.8), 0.09, 0.11, WOOD)
            half = min(pz, SHED - 0.4)
            if x < x1 - 1:
                v.lamps_at += [(x, tie - 0.1, KZ + s * 2.25) for s in (-1, 1)]
            v.beam((x, tie, KZ - half), (x, tie, KZ + half), 0.14, 0.2, WOOD)
            v.beam((x, tie + 0.1, KZ), (x, top - 0.02, KZ), 0.12, 0.12, WOOD, up=(1, 0, 0))
        for s in (-1, 1):
            z = KZ + s * (WALK[1] + 0.21)
            y = e + f(SHED - WALK[1] - 0.21) - 0.1
            v.beam((x0, y, z), (x1, y, z), 0.13, 0.17, WOOD)
        v.beam((x0, top - 0.09, KZ), (x1, top - 0.09, KZ), 0.13, 0.17, WOOD)
        for z in (KZ - SHED / 2, KZ + SHED / 2):
            v.beam((x0, e + f(SHED / 2) - 0.12, z), (x1, e + f(SHED / 2) - 0.12, z), 0.1, 0.13, WOOD)


def chimney(v):
    x, g = K1 - 1.75, ground(K1) - 0.1
    S = v.shell
    v.block(K1 - 0.95, g - 0.5, KZ - 0.55, K1 - 0.35, g + 1.7, KZ + 0.55, OLD, skip='D', lm=0.6)               # flue
    levels = [(-0.8, 0.98), (0.6, 0.98), (0.72, 0.86), (6.2, 0.6)]
    for (h0, w0), (h1, w1) in zip(levels, levels[1:]):
        for (ax, sg) in ((0, 1), (0, -1), (2, 1), (2, -1)):
            m = max(1, round((h1 - h0) / 2))
            for j in range(m):
                a, b = j / m, (j + 1) / m
                ya, yb = g + h0 + (h1 - h0) * a, g + h0 + (h1 - h0) * b
                wa, wb = w0 + (w1 - w0) * a, w0 + (w1 - w0) * b
                q = [(-wa, ya, wa), (wa, ya, wa), (wb, yb, wb), (-wb, yb, wb)]
                pts = [(x + sg * r, y, KZ + u) if ax == 0 else (x + u, y, KZ + sg * r) for u, y, r in q]
                S.poly(pts, OLD, lm=0.7, normal=(sg if ax == 0 else 0, 0.05, sg if ax == 2 else 0))
    for h, w, t in ((4.3, 0.78, 0.09), (6.2, 0.7, 0.16), (6.36, 0.78, 0.12), (6.48, 0.66, 0.2)):
        v.trim.box(x - w, g + h, KZ - w, x + w, g + h + t, KZ + w, OLD if h != 6.36 else STONE)
    v.trim.box(x - 0.42, g + 6.66, KZ - 0.42, x + 0.42, g + 6.69, KZ + 0.42, 'black')
    for h in (2.3, 3.3, 5.3):
        w = 0.86 + (0.6 - 0.86) * (h - 0.72) / 5.48 + 0.012
        v.trim.box(x - w, g + h, KZ - w, x + w, g + h + 0.05, KZ + w, IRON)
    v.col.box(x - 0.95, g - 0.8, KZ - 0.95, x + 0.95, g + 6.6, KZ + 0.95)
    v.col.extra['kiln']['smoke'] = [round(x, 2), round(g + 6.8, 2), KZ]
