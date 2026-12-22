"""Villa E, 「泻湖水上屋」: a thatched house on stilts in the lagoon, 30 x 27 m of decks, the front (+z) looks south over the
water. The sea lies at y = SEA. Five levels:

Under the sea (B2): a hall below a glass vault: lounge, bed and bath among the fish; a glazed passage from the stairs.
Half-way (B1): wine cellar inside the stone core that carries the house.
Deck (F0): great room two storeys high with a glass floor, dining, kitchen; guest pavilion; pool, sala, net, steps into the sea.
Upper floor (F1): library gallery, master suite with balcony; a bridge to the spa above the guest pavilion.
Sky deck (F2): open lounge below the big thatched roof, hot tub, and the head of the water slide.
"""
import math
import random

from arch import Villa

B2, B1, F0, F1, F2 = -7.2, -3.6, 0.0, 3.6, 7.2
SEA = -1.9
C0, C1 = 3.3, 6.9                                   # ceilings
EXT, INT = 0.3, 0.16
X0, X1, ZB, ZF = -8.0, 6.0, -10.5, 5.0              # main house, middle of its outer walls
SX, ZM = -5.0, -2.2                                 # east wall of the stair core, wall between the back rooms and the great room
VX, VZ = -1.2, -0.6                                 # the void over the living room: x < VX, z > VZ
EX0, EX1, EZ0, EZ1 = 9.0, 17.0, -8.0, 3.0           # guest pavilion
XH, HW, Z0H, Z1H, HH = -6.9, 3.6, 3.2, 18.4, 3.5    # the glass hall: axis, half width, ends, height
XT, TW, TH = -6.9, 1.4, 2.7                         # the glass passage to it
EAVE = 9.95                                         # underside of the big roof at its eaves
PROBE_BOUNDS = (-12.5, -7.6, -13.0, 19.5, 15.0, 21.0)
D, L, K, P, S, T = 'drift_board', 'larch', 'larch_board', 'plaster', 'fieldstone', 'travertine'

# The water slide: the lowest line of its half pipe, from the sky deck into the lagoon. Repeated in src/villa/lagoon.ts.
SLIDE = [(-8.0, 7.42, 3.4), (-9.6, 7.2, 3.4), (-13.0, 6.1, 3.2), (-16.6, 4.7, 5.2), (-18.4, 3.4, 9.4), (-17.0, 2.1, 13.4), (-14.6, 0.7, 16.2), (-14.0, -0.7, 19.6), (-14.4, -1.25, 22.4), (-14.6, -1.36, 24.0)]
BORE = 0.52


def build():
    import e_items  # noqa: F401  (pieces only this house has)
    v = Villa('e')
    under_sea(v)
    core_walls(v)
    decks(v)
    great_house(v)
    upper_floor(v)
    sky_deck(v)
    pavilion(v)
    stairs(v)
    roofs(v)
    flume(v)
    import villa_e_rooms
    villa_e_rooms.furnish(v)
    v.col.extra['indoor'] = [[X0, ZB, X1, ZF, F0 - 0.5, F2 - 0.5], [EX0, EZ0, EX1, EZ1, F0 - 0.5, 6.6], [X0, ZB, 1.0, ZM, B1 - 0.5, F0 - 0.5],
                             [X0, ZB, SX, ZM, B2 - 0.5, B1 - 0.5], [XH - HW, ZM, XH + HW, Z1H, B2 - 0.5, B1 - 0.5]]
    # rooms below the surface of the sea [x0, y0, z0, x1, y1, z1]: no water inside; from the last two one looks out into it
    v.col.extra['dry'] = [[X0 - 0.15, B1 - 0.4, ZB - 0.15, 1.15, F0 + 2.0, ZM + 0.15], [X0 - 0.15, B2 - 0.4, ZB - 0.15, SX + 0.15, B1 - 0.3, ZM + 0.15, 1],
                          [XH - HW - 0.2, B2 - 0.4, ZM - 0.2, XH + HW + 0.2, B2 + HH + 0.25, Z1H + 0.2, 1]]
    v.col.extra['sea'] = SEA
    v.col.extra['kit'] = 'e_kit'
    return v


# ---------------------------------------------------------------- small parts
def rope_rail(v, x0, z0, x1, z1, y, step=2.0):
    """Timber posts with two sagging ropes; low enough to look over, too high to step over."""
    along_x = abs(z1 - z0) < 1e-6
    a, b = (min(x0, x1), max(x0, x1)) if along_x else (min(z0, z1), max(z0, z1))
    c = z0 if along_x else x0
    at = (lambda s, h: (s, h, c)) if along_x else (lambda s, h: (c, h, s))
    n = max(1, round((b - a) / step))
    for k in range(n + 1):
        s = a + (b - a) * k / n
        x, _, z = at(s, 0)
        v.trim.box(x - 0.055, y - 0.25, z - 0.055, x + 0.055, y + 0.98, z + 0.055, L)
        v.trim.box(x - 0.07, y + 0.98, z - 0.07, x + 0.07, y + 1.02, z + 0.07, 'teak')
        if k == n:
            break
        for h, sag in ((0.88, 0.1), (0.5, 0.12)):
            pts = [at(s + (b - a) / n * j / 5, y + h - sag * 4 * (j / 5) * (1 - j / 5)) for j in range(6)]
            for p, q in zip(pts, pts[1:]):
                v.beam(p, q, 0.032, 0.032, 'linen', caps=False)
    v._cbox(along_x, a, b, y, y + 1.0, c - 0.08, c + 0.08, cam=False)


def thatch(v, x0, z0, x1, z1, y, pitch, hips='NSEW', rafters=0.9, seed=1, thick=0.34, ridge=True):
    """Palm thatch over the rectangle of its eaves, whose underside lies at height y: thick lapped courses with a ragged hem.
    All four `hips`: a hipped roof; a single one: a lean-to climbing away from that side."""
    W, Dp = x1 - x0, z1 - z0
    kw = dict(mat='thatch', under=K, course=0.52, thick=thick, step=0.085, butt='thatch_dark', wood=L, rafters=rafters)
    rnd = random.Random(seed)
    planes = dict(S=((x0, y, z1), (x1, y, z1), (0, -1), W, Dp), N=((x1, y, z0), (x0, y, z0), (0, 1), W, Dp), E=((x1, y, z1), (x1, y, z0), (-1, 0), Dp, W), W=((x0, y, z0), (x0, y, z1), (1, 0), Dp, W))
    k = math.sqrt(1 + pitch * pitch)
    for j, side in enumerate(hips):
        a, b, into, ln, run = planes[side]
        if len(hips) == 4:
            t = min(W, Dp) / 2
            shape = [(0, 0), (ln, 0), (ln - t, t), (t, t)] if ln - 2 * t > 0.02 else [(0, 0), (ln, 0), (ln / 2, t)]
        else:
            shape = [(0, 0), (ln, 0), (ln, run), (0, run)]
        at = v.slope(a, b, into, pitch, shape, seed=seed + j, **kw)
        # the hem: a dark face, then straw hanging over it
        n = (-into[0], 0, -into[1])
        v.trim.poly([at(0, 0), at(ln, 0), at(ln, 0, thick + 0.085), at(0, 0, thick + 0.085)], 'thatch_dark', normal=n)
        for out, up, w0, w1, h0, h1 in ((-0.012, 0.75, 0.06, 0.13, 0.34, 0.52), (-0.035, 0.95, 0.05, 0.12, 0.26, 0.5)):      # two layers of loose straw
            u = 0.0
            while u < ln - 0.03:
                w = rnd.uniform(w0, w1)
                q0, q1 = at(u, out, thick * up), at(min(ln, u + w * 1.5), out, thick * up)
                h, m = rnd.uniform(h0, h1), rnd.uniform(-0.1, 1.1)
                tip = tuple(q0[i] + (q1[i] - q0[i]) * m + (n[i] * 0.05 if i != 1 else -h) for i in range(3))
                v.trim.poly([q0, q1, tip], 'thatch', normal=n)
                u += w
        # every course ends ragged as well: tufts that lie over the one below
        top = max(r for _, r in shape)
        courses = max(1, round(top * k / kw['course']))
        flat = (-into[0] * pitch / k, 1 / k, -into[1] * pitch / k)
        for c in range(1, courses):
            r = top * c / courses
            u, end = (r, ln - r) if len(hips) == 4 else (0.0, ln)
            while u < end - 0.05:
                w = rnd.uniform(0.12, 0.3)
                h, m = rnd.uniform(0.08, 0.26), rnd.uniform(0.1, 0.9)
                w2 = min(end, u + w * 1.2)
                v.trim.poly([at(u, r + 0.01, thick + 0.088), at(w2, r + 0.01, thick + 0.088), at(u + (w2 - u) * m, r - h, thick + 0.075)], 'thatch', normal=flat)
                u += w
        v.fascia(a, b, h=0.2, mat=L)
        if len(hips) == 1:                                   # open ends of a lean-to: the thickness of the straw
            for e, s in ((0, -1), (ln, 1)):
                d = tuple(s * (b[i] - a[i]) / ln for i in range(3))
                v.trim.poly([at(e, 0), at(e, run), at(e, run, thick + 0.085), at(e, 0, thick + 0.085)], 'thatch', normal=d)
    if len(hips) != 4:
        return
    t = min(W, Dp) / 2
    yt = y + t * pitch
    if W >= Dp:
        ra, rb = (x0 + t, yt, (z0 + z1) / 2), (x1 - t, yt, (z0 + z1) / 2)
        ends = ((x0, z0, ra), (x0, z1, ra), (x1, z0, rb), (x1, z1, rb))
    else:
        ra, rb = ((x0 + x1) / 2, yt, z0 + t), ((x0 + x1) / 2, yt, z1 - t)
        ends = ((x0, z0, ra), (x1, z0, ra), (x0, z1, rb), (x1, z1, rb))
    top = thick * k

    def roll(p, q, r, m):                                    # rounded cap of bound straw over a hip or the ridge
        cnt = max(1, round(math.dist(p, q) / 0.62))
        for i in range(cnt):
            a = [p[j] + (q[j] - p[j]) * i / cnt for j in range(3)]
            b = [p[j] + (q[j] - p[j]) * min(1.0, (i + 1.1) / cnt) for j in range(3)]
            for (w, h, dy) in ((r * 2.2, r * 0.5, 0.0), (r * 1.6, r * 0.5, r * 0.42), (r * 0.8, r * 0.4, r * 0.74)):
                v.beam([a[0], a[1] + top + dy + 0.03, a[2]], [b[0], b[1] + top + dy, b[2]], w, h, m)
    for (cx, cz, r) in ends:
        v.beam((cx, y - 0.1, cz), (r[0], r[1] - 0.1, r[2]), 0.13, 0.22, L)
        roll((cx, y, cz), r, 0.16, 'thatch')
    if math.dist(ra, rb) > 0.02:
        v.beam((ra[0], ra[1] - 0.14, ra[2]), (rb[0], rb[1] - 0.14, rb[2]), 0.15, 0.26, L)
    if ridge:
        dx, dz = (0.35, 0) if W >= Dp else (0, 0.35)
        roll((ra[0] - dx, ra[1], ra[2] - dz), (rb[0] + dx, rb[1], rb[2] + dz), 0.24, 'thatch')
        for i in range(max(2, round(math.dist(ra, rb) / 0.8)) + 1):          # crossed sticks that pin the ridge
            f = i / max(2, round(math.dist(ra, rb) / 0.8))
            c = [ra[j] + (rb[j] - ra[j]) * f for j in range(3)]
            for s in (-1, 1):
                o, q = (0.1, 0.42) if W < Dp else (0.42, 0.1)
                v.beam((c[0] - o * (s if W < Dp else 1), c[1] + top - 0.02, c[2] - q * (s if W >= Dp else 1)), (c[0] + o * (s if W < Dp else 1) * 0.3, c[1] + top + 0.42, c[2] + q * (s if W >= Dp else 1) * 0.3), 0.045, 0.045, L)


def vault_line(hw, h, n=24, foot=0.35):
    """Cross-section of the glass vaults: upright at the foot, round above. From (-hw, foot) over (0, h) to (hw, foot)."""
    out = []
    for k in range(n + 1):
        a = math.pi * k / n
        c, s = math.cos(a), math.sin(a)
        out.append((-math.copysign(abs(c) ** 0.72, c) * hw, foot + (h - foot) * abs(s) ** 0.8))
    return out


def vault(v, xc, hw, h, z0, z1, bay=2.17):
    """Glass vault along z standing on a stone kerb, with steel ribs. Only the kerb and the floor take baked light."""
    line = [(xc + x, B2 + y) for x, y in vault_line(hw, h)]
    n = max(1, round((z1 - z0) / bay))
    for (xa, ya), (xb, yb) in zip(line, line[1:]):
        for k in range(n):
            za, zb = z0 + (z1 - z0) * k / n, z0 + (z1 - z0) * (k + 1) / n
            v.glass.poly([(xa, ya, za), (xa, ya, zb), (xb, yb, zb), (xb, yb, za)], 'glass')
    mid = (xc, B2 + h * 0.45)
    for k in range(n + 1):
        z = z0 + (z1 - z0) * k / n
        for (xa, ya), (xb, yb) in zip(line, line[1:]):
            up = ((xa + xb) / 2 - mid[0], (ya + yb) / 2 - mid[1], 0)
            ex, ey = (xb - xa) * 0.09, (yb - ya) * 0.09       # a little over the joint, so that no slit opens on the outside of the bend
            v.beam((xa - ex, ya - ey, z), (xb + ex, yb + ey, z), 0.1, 0.16, 'white', up=up, caps=False)
    for i in (0, 6, 12, 18, 24):
        x, y = line[i]
        v.beam((x, y, z0), (x, y, z1), 0.06, 0.1, 'white', up=(x - mid[0], y - mid[1] + 0.001, 0), caps=False)
    for s in (-1, 1):                                        # kerb with a strip of light along its foot
        a, b = sorted((xc + s * (hw - 0.14), xc + s * (hw + 0.24)))
        v.block(a, B2, z0, b, B2 + 0.33, z1, T, skip='D', lm=0.7)
        f = xc + s * (hw - 0.14)
        v.trim.box(min(f, f - s * 0.02), B2 + 0.28, z0 + 0.05, max(f, f - s * 0.02), B2 + 0.31, z1 - 0.05, 'glow_cool')
        a, b = sorted((xc + s * hw, xc + s * (hw + 0.3)))
        v.col.box(a, B2 + 0.33, z0, b, B2 + h * 0.7, z1)
    # collision: a staircase of boxes above the curve
    m = 12
    for k in range(m):
        xa, xb = xc - hw + 2 * hw * k / m, xc - hw + 2 * hw * (k + 1) / m

        def y_at(x):
            for (x0, y0), (x1, y1) in zip(line, line[1:]):
                if x0 <= x <= x1:
                    return y0 + (y1 - y0) * (x - x0) / max(1e-6, x1 - x0)
            return B2 + 0.35
        y = min(y_at(xa + 0.02), y_at(xb - 0.02))
        v.col.box(xa, max(y, B2 + 1.9), z0, xb, B2 + h + 0.2, z1)


def arch_wall(v, z, inner, outer, m_back, m_front, lm=(0.3, 1.0)):
    """Fills the ring between two vault outlines at depth z (the wall where the passage opens into the hall)."""
    rows = [[(XH + x, B2 + y) for x, y in vault_line(*q)] for q in (inner, outer)]
    for d, mat, nz, w in ((z - 0.12, m_back, -1, lm[0]), (z + 0.12, m_front, 1, lm[1])):
        for k in range(len(rows[0]) - 1):
            a, b, c, e = rows[0][k], rows[0][k + 1], rows[1][k + 1], rows[1][k]
            v.shell.poly([(*a, d), (*b, d), (*c, d), (*e, d)], mat, lm=w, normal=(0, 0, nz))
        for s in (-1, 1):                                    # beside the kerbs, down to the floor
            xa, xb = sorted((XH + s * inner[0], XH + s * outer[0]))
            v.shell.poly([(xa, B2, d), (xb, B2, d), (xb, B2 + 0.35, d), (xa, B2 + 0.35, d)], mat, lm=w, normal=(0, 0, nz))
    for k in range(len(rows[0]) - 1):
        a, b = rows[0][k], rows[0][k + 1]
        v.trim.poly([(*a, z - 0.12), (*b, z - 0.12), (*b, z + 0.12), (*a, z + 0.12)], 'white', normal=(XH - (a[0] + b[0]) / 2, B2 + 1 - (a[1] + b[1]) / 2, 0))
    for s in (-1, 1):
        xa, xb = sorted((XH + s * inner[0], XH + s * outer[0]))
        v.col.box(xa, B2, z - 0.15, xb, B2 + outer[1], z + 0.15)
    v.col.box(XH - inner[0], B2 + inner[1] - 0.1, z - 0.15, XH + inner[0], B2 + outer[1], z + 0.15)


# ---------------------------------------------------------------- under water
def under_sea(v):
    # floors
    v.slab(XH - HW - 0.24, Z0H, XH + HW + 0.24, Z1H + 0.24, B2, 0.35, 'wood_floor', 'concrete', edge=T, lm_bottom=0, lm_top=1.0, skip='D')
    v.slab(XT - TW - 0.24, ZM + 0.15, XT + TW + 0.24, Z0H, B2, 0.35, 'marble_beige', 'concrete', edge=T, lm_bottom=0, skip='D')
    v.block(XH - HW - 0.5, B2 - 1.6, Z0H - 0.3, XH + HW + 0.5, B2 - 0.35, Z1H + 0.5, S, skip='UD', lm=0.3)
    vault(v, XT, TW, TH, ZM + 0.15, Z0H - 0.12, bay=1.75)
    vault(v, XH, HW, HH, Z0H + 0.12, Z1H)
    arch_wall(v, Z0H, (TW, TH), (HW, HH), T, K)
    # the far end: glass from the floor to the crown, with two mullions
    line = [(XH + x, B2 + y) for x, y in vault_line(HW, HH)]
    v.glass.poly([(XH - HW, B2 + 0.35, Z1H)] + [(x, y, Z1H) for x, y in line[1:-1]] + [(XH + HW, B2 + 0.35, Z1H)], 'glass')
    v.block(XH - HW, B2, Z1H - 0.1, XH + HW, B2 + 0.33, Z1H + 0.24, T, skip='D', lm=0.7)
    for x in (-1.25, 1.25):
        v.trim.box(XH + x - 0.045, B2 + 0.33, Z1H - 0.06, XH + x + 0.045, B2 + 3.3, Z1H + 0.06, 'white')
    v.col.box(XH - HW, B2, Z1H, XH + HW, B2 + HH, Z1H + 0.25)
    # low wall between lounge and bed: the head of the bed leans on its far side
    zp = 9.6
    v.block(XH - 1.75, B2, zp - 0.12, XH + 1.75, B2 + 1.25, zp + 0.12, L, skip='D', lm=0.8, rot=True)
    v.trim.box(XH - 1.8, B2 + 1.25, zp - 0.16, XH + 1.8, B2 + 1.3, zp + 0.16, 'marble_beige')
    v.finish(XH - HW + 0.14, 15.7, XH + HW - 0.14, Z1H - 0.1, B2 + 0.014, 'marble_beige')
    v.trim.box(XH - HW + 0.14, B2 + 0.002, 15.64, XH + HW - 0.14, B2 + 0.018, 15.7, 'brass')


def core_walls(v):
    """The stone core: stairs down to the hall, the cellar half-way."""
    zc = ZM
    v.slab(X0 - 0.15, ZB - 0.15, SX + 0.15, zc + 0.15, B2, 0.35, 'marble_beige', 'concrete', edge=S, lm_bottom=0, skip='D')
    v.block(X0 - 0.4, B2 - 1.6, ZB - 0.4, SX + 0.4, B2 - 0.35, zc + 0.4, S, skip='UD', lm=0.3)
    # shaft, lower half: a long window beside the passage
    v.wall(X0, ZB, X0, zc, B2, B1 - 0.3, EXT, (S, P), lm=(0.4, 1), openings=[dict(at=-8.6, w=5.4, sill=0.5, head=2.7, kind='glass', panes=3)])
    v.wall(SX, ZB, SX, zc, B2, B1 - 0.3, EXT, (P, S), lm=(1, 0.4))
    v.wall(X0, ZB, SX, ZB, B2, B1 - 0.3, EXT, (S, P), lm=(0.4, 1), openings=[dict(at=-7.35, w=1.7, sill=0.7, head=2.4, kind='glass', round=True, panes=1)])
    v.wall(X0, zc, SX, zc, B2, B1 - 0.3, EXT, (P, S), lm=(1, 0.4), openings=[dict(at=-7.8, w=1.8, head=2.5, arch=0.6, surround=0, kind='open')])
    # half-way level
    hole = (-6.48, -8.98, SX - 0.1, -3.7)
    v.slab(X0 - 0.15, ZB - 0.15, 1.15, zc + 0.15, B1, 0.3, 'floor_stone', 'ceiling', edge=S, holes=[hole])
    v.block(SX + 0.15, B2 - 1.0, ZB - 0.15, 1.15, B1 - 0.3, zc + 0.15, S, skip='UDW', lm=0.4)
    v.wall(X0, ZB, X0, zc, B1, F0 - 0.3, EXT, (S, P), lm=(0.4, 1), lod='-')
    v.wall(X0, ZB, 1.0, ZB, B1, F0 - 0.3, EXT, (S, S), lm=(0.4, 1), lod='-')
    v.wall(X0, zc, 1.0, zc, B1, F0 - 0.3, EXT, (S, S), lm=(1, 0.4), lod='+')
    v.wall(1.0, ZB, 1.0, zc, B1, F0 - 0.3, EXT, (S, S), lm=(1, 0.4), lod='+')
    v.wall(SX, ZB, SX, zc, B1, F0 - 0.3, INT, (P, S), openings=[dict(at=-3.55, w=1.1, head=2.35, arch=0.4, surround=0.1, kind='open')])
    for x in (-3.6, -1.9, -0.2):
        v.trim.box(x - 0.09, F0 - 0.52, ZB + 0.15, x + 0.09, F0 - 0.3, zc - 0.15, L, skip='U')


# ---------------------------------------------------------------- decks over the water
POOL = (2.2, 8.9, 11.6, 13.7)
GLASS = (-4.5, 0.3, -1.7, 3.3)


def decks(v):
    M = (X0 - 0.15, ZB - 0.15, X1 + 0.15, ZF + 0.15)
    G = (EX0 - 0.15, EZ0 - 0.15, EX1 + 0.15, EZ1 + 0.15)
    w = 0.3
    kw = dict(edge=L, lm_bottom=0.15, lod='top')
    v.slab(-11.4, -12.4, 19.0, 7.2, F0, 0.2, 'deck', L, lm_top=0.55, holes=[M, G], **kw)
    v.slab(-1.2, 7.2, 19.0, 14.6, F0, 0.2, 'deck', L, lm_top=0.55, holes=[(POOL[0] - w, POOL[1] - w, POOL[2] + w, POOL[3] + w)], **kw)
    v.pool(*POOL, top=F0, depth=1.35, level=-0.05, steps='W')
    v.block(POOL[0] - w, F0 - 1.75, POOL[1] - w, POOL[2] + w, F0 - 0.2, POOL[3] + w, T, skip='U', lm=0.3, collide=False)
    # joists and girders below the boards, edge boards round them
    for (x0, z0, x1, z1) in ((-11.4, -12.4, 19.0, -12.34), (-11.4, 7.14, -1.2, 7.2), (-1.2, 14.54, 19.0, 14.6)):
        v.trim.box(x0, F0 - 0.42, z0, x1, F0 - 0.02, z1, L)
    for (x, za, zb) in ((-11.4, -12.4, 7.2), (18.94, -12.4, 14.6), (-1.2, 7.2, 14.6)):
        v.trim.box(x, F0 - 0.42, za, x + 0.06, F0 - 0.02, zb, L)
    for z in (-11.8, -8.6, -5.2, -1.6, 1.8, 5.2, 6.8):
        x0 = 1.2 if ZB < z < ZM else -11.3
        v.trim.box(x0, F0 - 0.62, z - 0.09, 18.8, F0 - 0.3, z + 0.09, L, skip='U')
        if x0 > 0:
            v.trim.box(-11.3, F0 - 0.62, z - 0.09, X0 - 0.15, F0 - 0.3, z + 0.09, L, skip='U')
    for z in (8.3, 14.2):
        v.trim.box(-1.1, F0 - 0.62, z - 0.09, 18.8, F0 - 0.3, z + 0.09, L, skip='U')
    # stilts, clear of the glass hall below
    deep = lambda x, z: -13.0 < x < -1.4 or (x < 2.0 and z < -1)                    # noqa: E731
    for z in (-11.8, -8.6, -5.2, -1.6, 1.8, 5.2, 6.8, 8.3, 11.3, 14.2):
        for x in (-11.0, -9.4, -2.9, -0.8, 1.6, 5.6, 8.6, 12.4, 15.6, 18.4):
            if (z > 7.2 and x < -1.2) or (z == 6.8 and x > -1.2) or (z == 11.3 and 2 < x < 11.7):
                continue
            if X0 - 0.5 < x < 1.6 and ZB - 0.4 < z < ZM + 0.4:                       # the stone core stands there
                continue
            if x == -9.4 and z > 1 or x == -0.8 and z < 7.5 or x == -9.4 and -10 < z < -3:
                continue
            v.put('stilt_deep' if deep(x, z) else 'stilt', x, F0 - 0.3, z)
    # railings: ropes at the back and the sides, open edges where one may jump in
    rope_rail(v, -11.25, -12.25, -3.7, -12.25, F0)
    rope_rail(v, -1.1, -12.25, 18.85, -12.25, F0)
    rope_rail(v, -11.25, -12.2, -11.25, 7.0, F0)
    rope_rail(v, 18.85, -12.2, 18.85, 7.4, F0)
    # walk to the beach
    x0, x1, z = -3.5, -1.3, -12.4
    zs = -41.2
    v.slab(x0, zs, x1, z, F0, 0.16, 'deck', L, edge=L, lm_top=0.25, lm_bottom=0.05, lod='top')
    for x in (x0 + 0.12, x1 - 0.12):
        v.trim.box(x - 0.07, F0 - 0.42, zs, x + 0.07, F0 - 0.16, z, L, skip='U')
    n = 9
    for k in range(n):
        q = z - 1.6 - (z - 1.6 - zs - 0.3) * k / (n - 1)
        v.trim.box(x0 - 0.05, F0 - 0.56, q - 0.07, x1 + 0.05, F0 - 0.4, q + 0.07, L)
        for x in (x0 + 0.1, x1 - 0.1):
            v.put('stilt', x, F0 - 0.3, q)
            v.trim.box(x - 0.055, F0, q - 0.055, x + 0.055, F0 + 0.98, q + 0.055, L)
            v.trim.box(x - 0.07, F0 + 0.98, q - 0.07, x + 0.07, F0 + 1.02, q + 0.07, 'teak')
        if k:
            for x in (x0 + 0.1, x1 - 0.1):
                q1 = z - 1.6 - (z - 1.6 - zs - 0.3) * (k - 1) / (n - 1)
                for h, sag in ((0.88, 0.16), (0.5, 0.18)):
                    pts = [(x, F0 + h - sag * 4 * (j / 6) * (1 - j / 6), q + (q1 - q) * j / 6) for j in range(7)]
                    for a, b in zip(pts, pts[1:]):
                        v.beam(a, b, 0.034, 0.034, 'linen', caps=False)
    for x in (x0 + 0.1, x1 - 0.1):
        v.col.box(x - 0.08, F0, zs, x + 0.08, F0 + 1.0, z - 1.5, cam=False)
    for k in range(9):                                       # down to the sand
        v.block(x0, F0 - 0.15 * (k + 1) - 0.5, zs - 0.32 * (k + 1), x1, F0 - 0.15 * (k + 1), zs - 0.32 * k, 'deck', skip='', lm=0.2)
    # steps from the front deck into the lagoon
    v.stair(-1.05, 1.55, 20.2, 14.6, B1, F0, 20, axis='z', tread='deck', open_sides=(), spine=L)
    for x in (-1.0, 1.5):
        for (z, y) in ((14.75, 0.0), (17.4, -1.72), (20.0, -3.4)):
            v.trim.box(x - 0.06, y - 0.9, z - 0.06, x + 0.06, y + 0.98, z + 0.06, L)
        for a, b in (((14.75, 0.9), (17.4, -0.82)), ((17.4, -0.82), (20.0, -2.5))):
            v.beam((x, a[1], a[0]), (x, b[1], b[0]), 0.04, 0.04, 'linen')
    # net over the water, slung in a frame that hangs from two masts
    a, c, b, d = -7.4, 7.2, -1.3, 11.4
    for (p, q) in (((a, c), (a, d)), ((b - 0.02, c), (b - 0.02, d)), ((a, d), (b, d)), ((a, c + 0.05), (b, c + 0.05))):
        v.beam((p[0], F0 - 0.1, p[1]), (q[0], F0 - 0.1, q[1]), 0.2, 0.2, L, up=(0, 1, 0))
    for x in (a, b - 0.02):
        v.trim.box(x - 0.08, F0 - 0.4, 6.9, x + 0.08, F0 + 2.3, 7.06, L)
        v.beam((x, F0 + 2.2, 7.0), (x, F0 - 0.02, d), 0.03, 0.03, 'steel')
        v.col.box(x - 0.1, F0, 6.88, x + 0.1, F0 + 2.3, 7.08, cam=False)
    n, m = 34, 24

    def sag(u, w):
        return F0 - 0.05 - 0.2 * math.sin(math.pi * u) * math.sin(math.pi * w)
    for i in range(1, n):
        u = i / n
        for j in range(8):
            v.beam((a + (b - a) * u, sag(u, j / 8), c + (d - c) * j / 8), (a + (b - a) * u, sag(u, (j + 1) / 8), c + (d - c) * (j + 1) / 8), 0.016, 0.016, 'linen_white', caps=False)
    for j in range(1, m):
        w = j / m
        for i in range(8):
            v.beam((a + (b - a) * i / 8, sag(i / 8, w), c + (d - c) * w), (a + (b - a) * (i + 1) / 8, sag((i + 1) / 8, w), c + (d - c) * w), 0.016, 0.016, 'linen_white', caps=False)
    for i in range(4):
        for j in range(4):
            v.col.box(a + (b - a) * i / 4, F0 - 0.4, c + (d - c) * j / 4, a + (b - a) * (i + 1) / 4, sag((i + 0.5) / 4, (j + 0.5) / 4), c + (d - c) * (j + 1) / 4, cam=False)
    # sala by the pool
    for x in (13.7, 18.3):
        for z in (8.9, 13.6):
            v.trim.box(x - 0.09, F0, z - 0.09, x + 0.09, F0 + 2.75, z + 0.09, L)
            v.col.box(x - 0.1, F0, z - 0.1, x + 0.1, F0 + 2.7, z + 0.1, cam=False)
            for (dx, dz) in ((1 if x < 16 else -1, 0), (0, 1 if z < 11 else -1)):
                v.beam((x, F0 + 2.05, z), (x + dx * 0.7, F0 + 2.68, z + dz * 0.7), 0.08, 0.08, L)
    for z in (8.9, 13.6):
        v.trim.box(13.3, F0 + 2.62, z - 0.07, 18.7, F0 + 2.8, z + 0.07, L)
    for x in (13.7, 18.3):
        v.trim.box(x - 0.07, F0 + 2.62, 8.5, x + 0.07, F0 + 2.8, 14.0, L)


# ---------------------------------------------------------------- the main house
def great_house(v):
    down = (X0 + 0.1, -8.9, -6.5, -3.62)
    v.slab(X0 - 0.15, ZB - 0.15, X1 + 0.15, ZF + 0.15, F0, 0.3, 'wood_floor', 'ceiling', edge=L, holes=[down, GLASS])
    # glass floor over the lagoon: thick panes on a steel grid
    a, c, b, d = GLASS
    v.glass.poly([(a, F0 - 0.012, c), (b, F0 - 0.012, c), (b, F0 - 0.012, d), (a, F0 - 0.012, d)], 'glass', normal=(0, 1, 0))
    v.col.box(a, F0 - 0.3, c, b, F0, d, False)
    for k in range(4):
        x = a + (b - a) * k / 3
        v.trim.box(x - 0.035, F0 - 0.24, c, x + 0.035, F0 - 0.014, d, 'bronze')
    for z in (c, (c + d) / 2, d):
        v.trim.box(a, F0 - 0.22, z - 0.035, b, F0 - 0.014, z + 0.035, 'bronze')
    for (x0, z0, x1, z1) in ((a - 0.07, c - 0.07, b + 0.07, c), (a - 0.07, d, b + 0.07, d + 0.07), (a - 0.07, c, a, d), (b, c, b + 0.07, d)):
        v.trim.box(x0, F0 - 0.05, z0, x1, F0 + 0.007, z1, 'brass')
    # outside walls
    sl = dict(kind='slider', head=3.0)
    v.wall(X0, ZB, X1, ZB, F0, C0, EXT, (D, P), lm=(0.5, 1), lod='-', openings=[
        dict(at=-3.3, w=1.7, head=2.6, kind='door', mat='teak', style='slats', hinge='b', swing=1, label='大门', angle=1.45),
        dict(at=0.2, w=0.8, sill=1.5, head=2.5, kind='glass', panes=1), dict(at=2.2, w=3.2, sill=1.15, head=2.5, kind='glass', panes=3)])
    v.wall(X0, ZB, X0, ZF, F0, C0, EXT, (D, P), lm=(0.5, 1), lod='-', openings=[
        dict(at=-9.9, w=0.9, sill=0.9, head=2.7, kind='glass', panes=1), dict(at=-1.7, w=1.5, sill=0.35, head=2.75, kind='glass', panes=1), dict(at=3.1, w=1.5, sill=0.35, head=2.75, kind='glass', panes=1)])
    v.wall(X1, ZB, X1, ZF, F0, C0, EXT, (P, D), lm=(1, 0.5), lod='+', openings=[
        dict(at=-6.9, w=1.8, sill=1.15, head=2.5, kind='glass', panes=2), dict(at=-0.7, w=4.4, panels=3, slide={0: 1}, label='侧门', **sl)])
    v.wall(X0, ZF, X1, ZF, F0, C0, EXT, (P, D), lm=(1, 0.5), openings=[
        dict(at=-7.5, w=5.9, panels=4, slide={1: -1, 2: 1}, **sl), dict(at=-0.6, w=6.0, panels=4, slide={1: -1, 2: 1}, **sl)])
    # inside
    v.wall(SX, ZB, SX, ZM, F0, C0, INT, (P, P), openings=[dict(at=-10.2, w=1.25, head=2.6, kind='open')])
    v.wall(X0, ZM, SX, ZM, F0, C0, INT, (P, P))
    v.wall(SX, ZM, 1.7, ZM, F0, C0, INT, (P, P), openings=[dict(at=-4.3, w=4.6, head=2.9, kind='open')])
    v.wall(1.7, ZM, X1, ZM, F0, C0, INT, (P, P), openings=[dict(at=2.0, w=3.7, head=2.9, kind='open')])
    v.wall(1.7, ZB, 1.7, ZM, F0, C0, INT, (P, 'bath_tile'), cap=P)
    v.wall(-0.5, ZB, -0.5, -8.0, F0, C0, INT, (P, 'marble_beige'), cap=P)
    v.wall(-0.5, -8.0, 1.7, -8.0, F0, C0, INT, ('marble_beige', P), openings=[dict(at=0.2, w=0.9, head=2.3, kind='door', mat='teak', hinge='b', swing=1, label='洗手间门')])
    v.finish(-0.42, ZB + 0.15, 1.62, -8.08, F0 + 0.012, 'terrazzo')
    v.finish(1.78, ZB + 0.15, X1 - 0.15, ZM - 0.08, F0 + 0.012, 'terrazzo')
    v.finish(SX + 0.08, ZB + 0.15, -0.58, -7.6, F0 + 0.012, 'floor_stone')
    # beams below the ceiling: dining and hall; the living room is open to the storey above
    for x in (0.0, 1.5, 3.0, 4.5):
        v.trim.box(x - 0.08, C0 - 0.2, ZM + 0.08, x + 0.08, C0, ZF - 0.15, L, skip='U')
    for z in (-9.0, -7.0, -5.0, -3.2):
        v.trim.box(SX + 0.08, C0 - 0.18, z - 0.07, 1.62 if z > -7.9 else -0.58, C0, z + 0.07, L, skip='U')
        v.trim.box(1.78, C0 - 0.18, z - 0.07, X1 - 0.15, C0, z + 0.07, L, skip='U')
    v.panelling(X0 + 0.15, ZM + 0.08, SX, ZM + 0.08, F0, F1 + 3.3, 1, mat='teak')
    v.panelling(SX, ZM + 0.08, -4.35, ZM + 0.08, F0, C0, 1, mat='teak')
    # kitchen tiles
    v.trim.box(1.78, F0 + 0.93, ZB + 0.15, X1 - 0.15, F0 + 1.15, ZB + 0.165, 'azulejo', skip='N')
    v.trim.box(1.78, F0 + 1.15, ZB + 0.15, 2.2, F0 + 2.5, ZB + 0.165, 'azulejo', skip='N')
    v.trim.box(5.4, F0 + 1.15, ZB + 0.15, X1 - 0.15, F0 + 2.5, ZB + 0.165, 'azulejo', skip='N')
    # posts of the veranda and the balcony above it
    for x in (-11.0, -7.6, -4.3, -1.35):
        v.trim.box(x - 0.09, F0, 7.0 - 0.09, x + 0.09, F0 + 2.55, 7.09, L)
        v.col.box(x - 0.1, F0, 6.9, x + 0.1, F0 + 2.5, 7.1, cam=False)
        if x > X0:
            v.beam((x, F0 + 2.5, 7.0), (x, F0 + 3.35, ZF + 0.12), 0.1, 0.14, L)
    v.trim.box(-11.3, F0 + 2.42, 6.92, -1.2, F0 + 2.6, 7.08, L)


def upper_floor(v):
    up = (-6.48, -8.98, SX - 0.1, -3.7)
    v.slab(X0 - 0.15, ZB - 0.15, X1 + 0.15, ZF + 0.15, F1, 0.3, 'wood_floor', 'ceiling', edge=L, holes=[up, (X0 + 0.15, VZ, VX, ZF - 0.15)])
    gl = dict(kind='glass')
    v.wall(X0, ZB, X1, ZB, F1, C1, EXT, (D, P), lm=(0.5, 1), lod='-', openings=[
        dict(at=-7.2, w=1.4, sill=0.9, head=2.7, panes=1, **gl), dict(at=-3.6, w=2.4, sill=1.3, head=2.7, panes=2, **gl), dict(at=2.0, w=3.2, sill=0.7, head=2.7, panes=3, **gl)])
    v.wall(X0, ZB, X0, ZF, F1, C1, EXT, (D, P), lm=(0.5, 1), lod='-', openings=[
        dict(at=-2.9, w=1.5, sill=0.7, head=2.7, panes=1, **gl), dict(at=0.4, w=4.0, sill=0.5, head=2.95, panes=3, **gl)])
    v.wall(X1, ZB, X1, ZF, F1, C1, EXT, (P, D), lm=(1, 0.5), lod='+', openings=[
        dict(at=-9.3, w=2.2, sill=0.7, head=2.7, panes=2, **gl), dict(at=-2.4, w=1.6, sill=0.8, head=2.7, panes=1, **gl), dict(at=0.8, w=2.6, sill=0.5, head=2.7, panes=2, **gl)])
    v.wall(X0, ZF, X1, ZF, F1, C1, EXT, (P, D), lm=(1, 0.5), openings=[
        dict(at=-7.5, w=5.9, sill=0.65, head=3.0, panes=4, **gl), dict(at=-0.6, w=6.0, head=2.95, kind='slider', panels=4, slide={1: -1, 2: 1})])
    # joint between the storeys on the living room side of the outer walls
    for (a, c, b, d) in ((X0 + 0.15, VZ, X0 + 0.19, ZF - 0.15), (X0 + 0.15, ZF - 0.19, VX, ZF - 0.15), (VX, VZ, VX + 0.02, ZF - 0.15), (X0 + 0.15, VZ - 0.02, VX, VZ)):
        v.trim.box(a, C0 - 0.03, c, b, F1 + 0.04, d, L)
    v.balustrade(X0 + 0.18, VZ - 0.06, VX - 0.05, VZ - 0.06, F1)
    # rooms: bath and dressing at the back, master bedroom in front, the gallery of the library in between
    zb = -3.6
    door = dict(w=0.95, head=2.3, kind='door', mat='teak')
    v.wall(SX, ZB, SX, zb, F1, C1, INT, (P, P), openings=[dict(at=-10.2, w=1.0, head=2.3, kind='open')])
    v.wall(SX, zb, 0.9, zb, F1, C1, INT, (P, P), openings=[dict(at=-0.35, hinge='b', swing=-1, label='衣帽间门', **door)])
    v.wall(0.9, zb, X1, zb, F1, C1, INT, ('marble_beige', P), openings=[dict(at=1.35, hinge='a', swing=-1, label='浴室门', **door)])
    v.wall(0.9, ZB, 0.9, zb, F1, C1, INT, (P, 'marble_beige'), cap=P)
    v.wall(VX, zb, VX, ZF, F1, C1, INT, (P, P), openings=[dict(at=-2.55, hinge='a', swing=1, label='主卧门', **door), dict(at=0.9, w=2.6, sill=0.8, head=2.5, kind='glass', panes=2)])
    v.finish(0.98, ZB + 0.15, X1 - 0.15, zb - 0.08, F1 + 0.012, 'terrazzo')
    for z in (-1.6, 0.0, 1.6, 3.2):
        v.trim.box(VX + 0.08, C1 - 0.18, z - 0.07, X1 - 0.15, C1, z + 0.07, L, skip='U')
    for x in (-6.4, -4.8, -3.2):                             # high beams over the living room
        v.trim.box(x - 0.09, C1 - 0.26, zb if x > SX else ZM + 0.1, x + 0.09, C1, ZF - 0.15, L, skip='U')
    v.panelling(VX + 0.08, zb + 0.08, -0.4, zb + 0.08, F1, C1, 1, mat='oak')
    v.panelling(2.35, zb + 0.08, X1 - 0.15, zb + 0.08, F1, C1, 1, mat='oak')
    # balcony, bridge, terrace of the spa
    v.slab(VX - 0.1, ZF + 0.15, X1 + 0.15, 7.2, F1, 0.2, 'deck', K, edge=L, lm_top=0.6, lod='side')
    v.slab(X1 + 0.15, 5.3, EX0 - 0.1, 7.2, F1, 0.2, 'deck', L, edge=L, lm_top=0.5)
    v.slab(EX0 - 0.1, EZ1 + 0.15, 19.0, 7.2, F1, 0.2, 'deck', K, edge=L, lm_top=0.6, lod='side')
    v.balustrade(VX - 0.02, 7.12, 18.9, 7.12, F1)
    v.balustrade(VX - 0.02, ZF + 0.2, VX - 0.02, 7.1, F1)
    v.balustrade(X1 + 0.2, 5.36, EX0 - 0.15, 5.36, F1)
    v.balustrade(EX0 - 0.02, EZ1 + 0.2, EX0 - 0.02, 5.34, F1)
    v.balustrade(18.92, EZ1 + 0.25, 18.92, 7.1, F1)
    for x in (-1.2, 2.4, 5.95, 9.1, 12.9, 16.6, 18.8):
        v.trim.box(x - 0.1, F0, 6.86, x + 0.1, F1 - 0.2, 7.06, L)
        v.col.box(x - 0.1, F0, 6.86, x + 0.1, F1 - 0.2, 7.06, cam=False)
        v.trim.box(x - 0.08, F1 - 0.42, ZF + 0.15 if x < 7 else EZ1 + 0.15, x + 0.08, F1 - 0.2, 7.1, L, skip='U')
        for s in (-1, 1):
            if (x > -1 or s > 0) and (x < 18.7 or s < 0):
                v.beam((x, F1 - 0.95, 6.96), (x + s * 0.55, F1 - 0.4, 6.96), 0.08, 0.08, L)
    v.trim.box(-1.3, F1 - 0.42, 6.88, 18.95, F1 - 0.2, 7.04, L, skip='U')


def sky_deck(v):
    hole = (X0 + 0.1, -8.9, -6.5, -3.62)
    v.slab(X0 - 0.15, ZB - 0.15, X1 + 0.15, 1.0, F2, 0.3, 'wood_floor', 'ceiling', edge=L, holes=[hole], lm_top=0.8)
    tub = (2.0, 2.0, 4.8, 4.3)
    v.slab(X0 - 0.15, 1.0, X1 + 0.15, ZF + 0.15, F2, 0.3, 'deck', 'ceiling', edge=L, lm_top=0.8)
    # hot tub standing on the deck, two steps up
    x0, z0, x1, z1 = tub
    w, top = 0.16, F2 + 0.72
    v.pool(*tub, top=top, depth=0.7, level=-0.06, steps=None, wall=w, coping='larch')
    v.block(x0 - w, F2, z0 - w, x1 + w, top - 0.03, z1 + w, D, skip='UD', lm=0.6, collide=False)
    for (a, b, y) in ((x0 - w - 0.7, x0 - w, F2 + 0.36), (x0 - w - 1.05, x0 - w - 0.7, F2 + 0.18)):
        v.block(a, F2, z0 + 0.3, b, y, z1 - 0.3, 'larch', skip='D', lm=0.6)
    v.shell.box(x0, F2 + 0.02, z0, x0 + 0.42, top - 0.38, z1, 'pool_tile', 'D', lm=0.8)
    v.col.box(x0, F2 + 0.02, z0, x0 + 0.42, top - 0.38, z1)
    for z in (z0 + 0.45, (z0 + z1) / 2, z1 - 0.45):
        v.seat('chair', x0 + 0.44, top - 0.38, z, 90, '泡热水池')
        v.col.seats[-1]['f'] = round(F2 + 0.02, 3)
    # railings all round; the gate to the slide stays open
    v.balustrade(X0 + 0.0, ZF + 0.02, X1, ZF + 0.02, F2)
    v.balustrade(X1 + 0.02, ZB, X1 + 0.02, ZF, F2)
    v.balustrade(X0 - 0.02, ZB, X0 - 0.02, 2.7, F2)
    v.balustrade(X0 - 0.02, 4.1, X0 - 0.02, ZF, F2)
    # back: a boarded wall behind the bar, open beside it
    v.wall(X0, ZB, X1, ZB, F2, F2 + 1.3, 0.2, (D, K), lm=(0.5, 0.9), skirt=False)
    v.trim.box(X0 - 0.1, F2 + 1.3, ZB - 0.16, X1 + 0.1, F2 + 1.36, ZB + 0.16, L)
    v.wall(SX + 0.6, ZB, 2.6, ZB, F2 + 1.36, F2 + 2.6, 0.2, (D, K), lm=(0.5, 0.9), skirt=False)
    # posts of the roof with braces
    for x in (X0 + 0.02, -3.4, 1.3, X1 - 0.02):
        for z in (ZB + 0.02, -5.2, 0.6):
            if z == -5.2 and X0 + 1 < x < X1 - 1:
                continue
            v.trim.box(x - 0.11, F2, z - 0.11, x + 0.11, EAVE + 0.1, z + 0.11, L)
            v.trim.box(x - 0.15, F2, z - 0.15, x + 0.15, F2 + 0.16, z + 0.15, 'bronze')
            v.col.box(x - 0.13, F2, z - 0.13, x + 0.13, EAVE, z + 0.13, cam=False)
            for (dx, dz) in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                if not (X0 <= x + dx <= X1 and ZB <= z + dz <= 0.7) or (X0 + 1 < x < X1 - 1 and dz):
                    continue
                v.beam((x, EAVE - 1.0, z), (x + dx * 0.75, EAVE - 0.18, z + dz * 0.75), 0.09, 0.1, L)
    for z in (ZB + 0.02, 0.6):
        v.trim.box(X0 - 0.4, EAVE - 0.22, z - 0.09, X1 + 0.4, EAVE + 0.06, z + 0.09, L)
    for x in (X0 + 0.02, X1 - 0.02):
        v.trim.box(x - 0.09, EAVE - 0.22, ZB - 0.4, x + 0.09, EAVE + 0.06, 1.0, L)
    for x in (-3.4, 1.3):                                    # tie beams with king posts
        v.trim.box(x - 0.08, EAVE + 0.06, ZB, x + 0.08, EAVE + 0.3, 0.7, L)
        v.trim.box(x - 0.07, EAVE + 0.3, -5.02, x + 0.07, EAVE + 3.9, -4.88, L)
    # floor bands outside
    for F in (F1, F2):
        v.band(X0 - 0.17, ZB, X1 + 0.17, ZB, F - 0.32, F + 0.05, -1, mat=L)
        v.band(X0 - 0.17, ZF, X1 + 0.17, ZF, F - 0.32, F + 0.05, 1, mat=L)
        v.band(X0, ZB - 0.17, X0, ZF + 0.17, F - 0.32, F + 0.05, -1, mat=L)
        v.band(X1, ZB - 0.17, X1, ZF + 0.17, F - 0.32, F + 0.05, 1, mat=L)
    for x, sx in ((X0, -1), (X1, 1)):                        # corner posts
        for z, sz in ((ZB, -1), (ZF, 1)):
            v.trim.box(x + sx * 0.02 - 0.18, F0, z + sz * 0.02 - 0.18, x + sx * 0.02 + 0.18, F2 - 0.3, z + sz * 0.02 + 0.18, L)
    for x in (VX - 0.12,):
        v.trim.box(x - 0.16, F0, ZF + 0.03, x + 0.16, F2 - 0.3, ZF + 0.2, L)


# ---------------------------------------------------------------- guest pavilion
def pavilion(v):
    v.slab(EX0 - 0.15, EZ0 - 0.15, EX1 + 0.15, EZ1 + 0.15, F0, 0.3, 'wood_floor', 'concrete', edge=L, lm_bottom=0)
    v.slab(EX0 - 0.15, EZ0 - 0.15, EX1 + 0.15, EZ1 + 0.15, F1, 0.3, 'wood_floor', 'ceiling', edge=L)
    gl = dict(kind='glass')
    zi, xi = -2.6, 12.4
    v.wall(EX0, EZ0, EX1, EZ0, F0, C0, EXT, (D, P), lm=(0.5, 1), lod='-', openings=[dict(at=13.4, w=2.6, sill=1.3, head=2.6, panes=2, **gl)])
    v.wall(EX0, EZ0, EX0, EZ1, F0, C0, EXT, (D, P), lm=(0.5, 1), lod='-', openings=[
        dict(at=-5.6, w=1.1, head=2.4, kind='door', mat='teak', style='slats', hinge='a', swing=1, label='客房门'), dict(at=-1.4, w=2.4, sill=0.6, head=2.7, panes=2, **gl)])
    v.wall(EX1, EZ0, EX1, EZ1, F0, C0, EXT, (P, D), lm=(1, 0.5), lod='+', openings=[dict(at=-6.6, w=1.6, sill=1.3, head=2.6, panes=1, **gl), dict(at=-1.6, w=3.2, sill=0.6, head=2.7, panes=2, **gl)])
    v.wall(EX0, EZ1, EX1, EZ1, F0, C0, EXT, (P, D), lm=(1, 0.5), openings=[dict(at=10.0, w=6.0, head=3.0, kind='slider', panels=4, slide={1: -1, 2: 1})])
    v.wall(xi, EZ0, xi, zi, F0, C0, INT, (P, 'bath_tile'), cap=P, openings=[dict(at=-4.6, w=0.95, head=2.3, kind='door', mat='teak', hinge='b', swing=1, label='浴室门')])
    v.wall(xi, zi, EX1, zi, F0, C0, INT, ('bath_tile', P))
    v.finish(xi + 0.08, EZ0 + 0.15, EX1 - 0.15, zi - 0.08, F0 + 0.012, 'terrazzo')
    for z in (-1.4, 0.2, 1.8):
        v.trim.box(EX0 + 0.15, C0 - 0.18, z - 0.07, EX1 - 0.15, C0, z + 0.07, L, skip='U')
    v.panelling(xi + 0.1, zi + 0.08, EX1 - 0.15, zi + 0.08, F0, C0, 1, mat='teak')
    # spa above: glass and louvres on every side, open to the underside of the roof
    top = 6.55
    v.wall(EX0, EZ0, EX1, EZ0, F1, top, EXT, (D, K), lm=(0.5, 1), lod='-', openings=[dict(at=10.0, w=2.4, sill=0.5, head=2.6, panes=2, **gl), dict(at=13.6, w=2.4, sill=0.5, head=2.6, panes=2, **gl)])
    v.wall(EX0, EZ0, EX0, EZ1, F1, top, EXT, (D, K), lm=(0.5, 1), lod='-', openings=[dict(at=-7.2, w=2.6, sill=0.5, head=2.6, panes=2, **gl), dict(at=-3.4, w=2.6, sill=0.5, head=2.6, panes=2, **gl), dict(at=0.3, w=1.9, sill=0.5, head=2.6, panes=1, **gl)])
    v.wall(EX1, EZ0, EX1, EZ1, F1, top, EXT, (K, D), lm=(1, 0.5), lod='+', openings=[dict(at=-7.2, w=2.6, sill=0.5, head=2.6, panes=2, **gl), dict(at=-3.4, w=2.6, sill=0.5, head=2.6, panes=2, **gl), dict(at=0.3, w=1.9, sill=0.5, head=2.6, panes=1, **gl)])
    v.wall(EX0, EZ1, EX1, EZ1, F1, top, EXT, (K, D), lm=(1, 0.5), openings=[dict(at=9.8, w=6.4, head=2.75, kind='slider', panels=4, slide={1: -1, 2: 1})])
    # slatted screen between the tables and the tea corner
    for k in range(17):
        v.trim.box(9.3 + k * 0.17, F1, -2.62, 9.36 + k * 0.17, F1 + 2.3, -2.5, L)
    v.trim.box(9.15, F1 + 2.3, -2.64, 12.15, F1 + 2.4, -2.48, L)
    v.col.box(9.15, F1, -2.66, 12.15, F1 + 2.4, -2.46, cam=False)
    v.band(EX0 - 0.17, EZ0, EX1 + 0.17, EZ0, F1 - 0.32, F1 + 0.05, -1, mat=L)
    for x, s in ((EX0, -1), (EX1, 1)):
        v.band(x, EZ0 - 0.17, x, EZ1 + 0.17, F1 - 0.32, F1 + 0.05, s, mat=L)
        for z, sz in ((EZ0, -1), (EZ1, 1)):
            v.trim.box(x + s * 0.02 - 0.18, F0, z + sz * 0.02 - 0.18, x + s * 0.02 + 0.18, top, z + sz * 0.02 + 0.18, L)
    for z in (-6.2, -2.5, 1.2):                              # tie beams under the roof
        v.trim.box(EX0, top - 0.05, z - 0.08, EX1, top + 0.18, z + 0.08, L)
        v.trim.box(12.94, top + 0.18, z - 0.06, 13.06, top + (3.0 if z == -2.5 else 1.66), z + 0.06, L)
    # stairs outside, from the deck to the terrace
    v.stair(17.35, 18.65, -2.6, 2.6, F0, F1, 20, axis='z', tread='deck', open_sides=('-', '+'), spine=L)
    v.slab(EX1 + 0.15, 2.6, 19.0, EZ1 + 0.15, F1, 0.2, 'deck', L, edge=L, lm_top=0.6)
    v.balustrade(18.92, 2.6, 18.92, 3.3, F1)


def stairs(v):
    """Switchback from the bottom of the sea to the sky deck; every flight starts where the last one ended, on the other side."""
    a, b = (X0 + 0.16, -6.56), (-6.42, SX - 0.12)
    kw = dict(axis='z', tread='larch')
    v.stair(*b, -8.9, -3.7, B2, B1, 20, open_sides=('-',), **kw)
    v.stair(*a, -3.7, -8.9, B1, F0, 20, open_sides=('+',), **kw)
    v.stair(*b, -8.9, -3.7, F0, F1, 20, open_sides=('-',), **kw)
    v.stair(*a, -3.7, -8.9, F1, F2, 20, open_sides=('+',), **kw)
    v.balustrade(-6.5, -8.98, -6.5, -3.7, B1)
    v.balustrade(-6.5, -9.0, SX - 0.1, -9.0, B1)
    v.balustrade(X0 + 0.15, -3.6, -6.5, -3.6, F0)
    v.balustrade(-6.5, -8.9, -6.5, -3.62, F0)
    v.balustrade(-6.5, -8.98, -6.5, -3.7, F1)
    v.balustrade(-6.5, -9.0, SX - 0.1, -9.0, F1)
    v.balustrade(-6.48, -8.9, -6.48, -3.62, F2)
    v.balustrade(X0 + 0.1, -3.6, -6.48, -3.6, F2)


def roofs(v):
    thatch(v, X0 - 1.35, ZB - 1.35, X1 + 1.35, 1.95, EAVE - 0.35, 0.66, seed=3)
    thatch(v, EX0 - 1.2, EZ0 - 1.2, EX1 + 1.2, EZ1 + 1.2, 6.55 - 0.45, 0.72, seed=9)
    thatch(v, 12.9, 8.1, 19.1, 14.4, F0 + 2.6, 0.72, seed=14, rafters=0.7)
    thatch(v, -11.9, 5.15, -1.25, 7.9, F0 + 2.42, 0.42, hips='S', seed=21)                 # veranda of the living room
    thatch(v, -5.4, ZB - 2.1, 0.8, ZB - 0.15, F0 + 2.75, 0.36, hips='N', seed=25)           # over the front door
    for x in (-5.1, 0.5):
        v.trim.box(x - 0.08, F0, ZB - 1.88, x + 0.08, F0 + 2.85, ZB - 1.72, L)
        v.col.box(x - 0.1, F0, ZB - 1.9, x + 0.1, F0 + 2.8, ZB - 1.7, cam=False)
        v.beam((x, F0 + 2.8, ZB - 1.8), (x, F0 + 3.35, ZB - 0.15), 0.1, 0.14, L)


def flume(v):
    """The water slide: a white half pipe with a teal back, on timber trestles."""
    def cr(s):
        i = max(0, min(len(SLIDE) - 2, int(s)))
        t = s - i
        p = [SLIDE[max(0, i - 1)], SLIDE[i], SLIDE[i + 1], SLIDE[min(len(SLIDE) - 1, i + 2)]]
        return [0.5 * (2 * p[1][k] + (p[2][k] - p[0][k]) * t + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * t * t + (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * t ** 3) for k in range(3)]
    n = 60
    N = 10
    rings = []
    for k in range(n + 1):
        s = (len(SLIDE) - 1) * k / n
        p, a, b = cr(s), cr(max(0, s - 0.05)), cr(min(len(SLIDE) - 1, s + 0.05))
        d = [b[i] - a[i] for i in range(3)]
        m = math.sqrt(sum(q * q for q in d))
        d = [q / m for q in d]
        ln = math.hypot(d[0], d[2])
        lf = (d[2] / ln, 0.0, -d[0] / ln)                    # to the left
        up = (d[1] * lf[2] - d[2] * lf[1], d[2] * lf[0] - d[0] * lf[2], d[0] * lf[1] - d[1] * lf[0])
        c = [p[i] + up[i] * BORE for i in range(3)]

        def ring(r, extra=0.0):
            out = []
            for j in range(N + 1):
                t = -1.75 + 3.5 * j / N
                out.append(tuple(c[i] + lf[i] * math.sin(t) * r - up[i] * math.cos(t) * r for i in range(3)))
            return out
        rings.append((ring(BORE), ring(BORE + 0.045), c, up, lf))
    for (i0, o0, c0, _, _), (i1, o1, c1, _, _) in zip(rings, rings[1:]):
        for j in range(N):
            m = [(i0[j][q] + i1[j + 1][q]) / 2 for q in range(3)]
            nrm = tuple((c0[q] + c1[q]) / 2 - m[q] for q in range(3))
            v.trim.poly([i0[j], i0[j + 1], i1[j + 1], i1[j]], 'white', normal=nrm)
            v.trim.poly([o0[j], o0[j + 1], o1[j + 1], o1[j]], 'paint_teal', normal=tuple(-q for q in nrm))
            if j in (0, 5):
                v.lod.poly([o0[j], o0[j + 5], o1[j + 5], o1[j]], 'white', normal=tuple(-q for q in nrm))
        for j in (0, N):                                     # rolled rims
            v.beam(i0[j], i1[j], 0.09, 0.07, 'paint_teal', caps=False)
    for k, bottom in ((9, 0.0), (20, None), (31, None), (42, None), (52, None)):     # trestles
        _, o, c, up, lf = rings[k]
        low = [c[i] - up[i] * (BORE + 0.09) for i in range(3)]
        y = -8.4
        feet = [(low[0] + lf[0] * s * (0.62 + 0.04 * (low[1] - y)), y, low[2] + lf[2] * s * (0.62 + 0.04 * (low[1] - y))) for s in (-1, 1)]
        heads = [tuple(c[i] + lf[i] * s * 0.62 - up[i] * 0.2 for i in range(3)) for s in (-1, 1)]
        for h, f in zip(heads, feet):
            v.beam(h, f, 0.13, 0.13, L, up=(0.3, 0, 1))
        v.beam(tuple(low[i] - lf[i] * 0.7 for i in range(3)), tuple(low[i] + lf[i] * 0.7 for i in range(3)), 0.11, 0.13, L)
        mid = lambda f: [tuple(h[i] + (g[i] - h[i]) * f for i in range(3)) for h, g in zip(heads, feet)]    # noqa: E731
        (a0, a1), (b0, b1) = mid(0.12), mid(0.55)
        v.beam(a0, b1, 0.07, 0.07, L)
        v.beam(a1, b0, 0.07, 0.07, L)
        v.beam(b0, b1, 0.09, 0.1, L)
    # platform and gate at the top, water fed from a pipe under the rail
    v.slab(-9.0, 2.7, X0 - 0.15, 4.1, F2, 0.2, 'deck', L, edge=L, lm_top=0.5)
    v.balustrade(-8.95, 2.76, X0 - 0.1, 2.76, F2)
    v.balustrade(-8.95, 4.04, X0 - 0.1, 4.04, F2)
    for s in (2.76, 4.04):
        v.beam((-8.9, F2 - 0.2, s), (X0 - 0.15, F2 - 1.3, s), 0.12, 0.12, L)
        v.trim.box(X0 - 0.12, F2, s - 0.06, X0 + 0.04, F2 + 2.2, s + 0.06, L)
    v.trim.box(X0 - 0.12, F2 + 2.1, 2.7, X0 + 0.04, F2 + 2.24, 4.1, L)
