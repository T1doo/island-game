"""The furniture kit: bathrooms. Every one of these can be used in the game (src/game/bath): water, steam and moving parts are
added there, so the places where water leaves the taps and where it stands are written down once more in `FORM` in
src/game/bath/fittings.ts: change both together."""
import math

import bmesh

from kit import item, variant

BRASS, WHITE = 'brass', 'ceramic'


def loft(k, rings, mat, cap=(False, False), seg=None):
    """Skin over closed rings of points (all of the same length), bottom ring first."""
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in ring] for ring in rings]
    n = len(rings[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if cap[0]:
        bm.faces.new(vs[0][::-1])
    if cap[1]:
        bm.faces.new(vs[-1])
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    k.emit(bm, mat)


def egg(y, w, back, front, square=0.62, n=36, tilt=0.0):
    """One ring of a toilet: half as wide as `w`, round towards the front (+z), squarer towards the wall."""
    out, mid = [], back + (front - back) * 0.44
    for i in range(n):
        a = i / n * math.tau
        c, s = math.cos(a), math.sin(a)
        p = 1.0 if s > 0 else square
        x = math.copysign(abs(c) ** p, c) * w
        z = mid + (s * (front - mid) if s > 0 else -abs(s) ** p * (mid - back))
        out.append((x, y + tilt * z, z))
    return out


def oval(y, a, b, n=44):
    return [(math.cos(i / n * math.tau) * a, y, math.sin(i / n * math.tau) * b) for i in range(n)]


def cross_tap(k, x, y, z, r=0.026):
    """A handle with four spokes on a wall rosette, facing +z."""
    k.cyl(x, y, z, 0.024, 0.008, BRASS, seg=16, axis='z')
    k.cyl(x, y, z + 0.006, 0.01, 0.034, BRASS, seg=10, axis='z')
    for q in range(2):
        c, s = math.cos(q * math.pi / 2 + 0.5) * r, math.sin(q * math.pi / 2 + 0.5) * r
        k.tube([(x - c, y - s, z + 0.036), (x + c, y + s, z + 0.036)], 0.0048, BRASS, seg=6)
    k.ball(x, y, z + 0.04, 0.0085, WHITE, seg=10)


def arc(cx, cy, r, a0, a1, n, f):
    """Points on part of a circle; `f` turns (u, v) into a place in the room."""
    return [f(cx + math.cos(a0 + (a1 - a0) * i / n) * r, cy + math.sin(a0 + (a1 - a0) * i / n) * r) for i in range(n + 1)]


# ================================================================ washbasins
@item('vanity', w=1.3)
def vanity(k, w=1.3, wood='walnut', top='marble', basins=1):
    """Wall-hung vanity (centre origin, back at -d/2): drawers with a shadow gap, vessel basins, taps out of the wall."""
    d = 0.5
    k.box(-w / 2 + 0.006, 0.424, -d / 2, w / 2 - 0.006, 0.796, d / 2 - 0.026, 'black_metal')
    for sx in (-1, 1):
        k.box(sx * w / 2 - (0.018 if sx > 0 else 0), 0.42, -d / 2, sx * w / 2 + (0.018 if sx < 0 else 0), 0.8, d / 2 - 0.004, wood, r=0.003)
    k.box(-w / 2 + 0.018, 0.42, -d / 2, w / 2 - 0.018, 0.436, d / 2 - 0.02, wood, r=0.002)
    n = max(2, basins * 2)
    cw = (w - 0.04) / n
    for c in range(n):
        x0 = -w / 2 + 0.02 + c * cw
        for y0, y1 in ((0.44, 0.612), (0.618, 0.79)):
            k.box(x0 + 0.002, y0, d / 2 - 0.026, x0 + cw - 0.002, y1, d / 2 - 0.004, wood, r=0.0035)
            k.box(x0 + cw / 2 - 0.07, y1 - 0.036, d / 2 - 0.004, x0 + cw / 2 + 0.07, y1 - 0.026, d / 2 + 0.014, BRASS, r=0.004)
    k.box(-w / 2 - 0.01, 0.8, -d / 2, w / 2 + 0.01, 0.835, d / 2 + 0.012, top, r=0.006)
    k.box(-w / 2, 0.835, -d / 2, w / 2, 0.905, -d / 2 + 0.014, top, r=0.003)                          # upstand
    k.box(-w / 2 + 0.08, 0.16, -d / 2 + 0.04, w / 2 - 0.08, 0.18, d / 2 - 0.06, wood, r=0.004)          # towel shelf on two rods
    for sx in (-1, 1):
        k.tube([(sx * (w / 2 - 0.13), 0.18, 0.05), (sx * (w / 2 - 0.13), 0.43, 0.05)], 0.006, BRASS, seg=8, cap=False)
    for i in range(3):                                                                                # rolled towels lying on it
        x = -w / 2 + 0.24 + i * 0.125
        k.cyl(x, 0.238, -0.14, 0.057, 0.28, 'linen_white' if i != 1 else 'teal_fabric', seg=18, axis='z', bev=0.012)
        k.tube([(x + math.cos(a) * r, 0.238 + math.sin(a) * r, 0.1405) for a, r in ((q * 0.55, 0.008 + q * 0.0021) for q in range(20))], 0.0026, 'linen_white', seg=5)
    for b in range(basins):
        x = (b - (basins - 1) / 2) * (w / basins)
        k.lathe([(0.105, 0.835), (0.14, 0.84), (0.184, 0.872), (0.205, 0.93), (0.21, 0.962), (0.2075, 0.9665), (0.2035, 0.963), (0.197, 0.928), (0.172, 0.88), (0.12, 0.857), (0.03, 0.851), (0, 0.851)], WHITE, x=x, z=0.02, seg=40)
        k.lathe([(0.021, 0.8515), (0.021, 0.855), (0.016, 0.857), (0, 0.857)], BRASS, x=x, z=0.02, seg=18)          # waste
        k.cyl(x, 1.08, -d / 2, 0.027, 0.01, BRASS, seg=20, axis='z')
        k.tube([(x, 1.08, -d / 2)] + arc(-0.1, 1.056, 0.024, math.pi / 2, 0, 6, lambda u, v: (x, v, u)) + [(x, 1.036, -0.076)], 0.0105, BRASS, seg=12)
        k.cyl(x, 1.028, -0.076, 0.0125, 0.012, BRASS, seg=14)
        for sx in (-1, 1):
            cross_tap(k, x + sx * 0.1, 1.08, -d / 2)
        # soap with a pump, a cup with two brushes
        sxx = x + 0.275
        k.lathe([(0.0, 0.835), (0.029, 0.835), (0.031, 0.84), (0.031, 0.925), (0.026, 0.94), (0.013, 0.947), (0.013, 0.957), (0, 0.957)], 'bronze', x=sxx, z=0.08, seg=20)
        k.tube([(sxx, 0.957, 0.08), (sxx, 0.985, 0.08), (sxx - 0.028, 0.984, 0.094)], 0.0042, BRASS, seg=8)
        if w / basins > 0.9:
            k.lathe([(0.0, 0.835), (0.03, 0.835), (0.033, 0.84), (0.035, 0.925), (0.0325, 0.925), (0.031, 0.845), (0, 0.845)], 'glass_frost', x=x - 0.29, z=0.07, seg=20)
            for q, m in ((-1, 'white'), (1, 'bronze')):
                k.tube([(x - 0.29 + q * 0.012, 0.848, 0.07), (x - 0.29 + q * 0.026, 1.005, 0.07 + q * 0.012)], 0.0036, m, seg=6)
                k.box(x - 0.29 + q * 0.026 - 0.005, 0.99, 0.066 + q * 0.012, x - 0.29 + q * 0.026 + 0.005, 1.016, 0.08 + q * 0.012, 'white', r=0.002)
    k.col(-w / 2, 0, -d / 2, w / 2, 0.86, d / 2)


variant('vanity_double', 'vanity', w=2.0, basins=2, top='marble_beige')
variant('vanity_oak', 'vanity', w=1.1, wood='oak', top='terrazzo')


# ================================================================ toilet
@item('toilet')
def toilet(k):
    """Wall-hung toilet with its lid up (back on z = -0.3), flush plate, paper and brush."""
    B, F = -0.3, 0.29
    out = [egg(0.205, 0.095, B, 0.02), egg(0.212, 0.125, B, 0.075), egg(0.25, 0.152, B, 0.165), egg(0.31, 0.171, B, 0.235), egg(0.37, 0.181, B, 0.272), egg(0.398, 0.184, B, 0.283), egg(0.405, 0.18, B + 0.004, 0.279)]
    back = -0.1                                                       # behind the bowl the rim is a flat shelf that carries the hinges
    inn = [egg(0.405, 0.128, back, 0.226), egg(0.398, 0.122, back + 0.006, 0.22), egg(0.35, 0.112, back + 0.012, 0.2), egg(0.29, 0.084, back + 0.03, 0.15), egg(0.24, 0.055, back + 0.05, 0.085), egg(0.215, 0.03, back + 0.07, 0.045)]
    loft(k, out + inn, WHITE, cap=(True, True))
    loft(k, [egg(0.2925, 0.0845, back + 0.029, 0.1515), egg(0.293, 0.02, 0.0, 0.03)], 'glass', cap=(False, True))          # standing water
    # the seat: a ring open to the bowl, on four buffers
    loft(k, [egg(0.408, 0.181, B + 0.075, 0.283), egg(0.42, 0.184, B + 0.073, 0.286), egg(0.427, 0.176, B + 0.08, 0.277),
             egg(0.4275, 0.13, back - 0.004, 0.222), egg(0.42, 0.119, back + 0.004, 0.21), egg(0.408, 0.117, back + 0.006, 0.208), egg(0.408, 0.181, B + 0.075, 0.283)], 'white')
    # the lid leans against the wall, a little open
    a = math.radians(97)
    hinge = (0.424, B + 0.072)
    def up(ring, off):
        return [(x, hinge[0] + math.sin(a) * (z - B - 0.075) + math.cos(a) * off, hinge[1] + math.cos(a) * (z - B - 0.075) - math.sin(a) * off) for x, _, z in ring]
    e = egg(0, 0.184, B + 0.075, 0.286)
    i = egg(0, 0.174, B + 0.083, 0.277)
    loft(k, [up(i, -0.016), up(e, -0.01), up(e, 0.0), up(i, 0.003)], 'white', cap=(True, True))
    for sx in (-1, 1):
        k.cyl(sx * 0.105 - 0.024, 0.424, B + 0.068, 0.0115, 0.048, BRASS, seg=14, axis='x')
    # flush plate: two buttons in a brass frame
    k.box(-0.125, 0.97, B, 0.125, 1.125, B + 0.01, BRASS, r=0.006, seg=3)
    k.box(-0.112, 0.982, B + 0.008, 0.028, 1.113, B + 0.0145, 'white', r=0.004)
    k.box(0.034, 0.982, B + 0.008, 0.112, 1.113, B + 0.0145, 'white', r=0.004)
    # paper: rosette, arm, the roll with its core, the first sheet hanging down
    k.cyl(-0.3, 0.665, B, 0.022, 0.008, BRASS, seg=16, axis='z')
    k.tube([(-0.3, 0.665, B), (-0.3, 0.665, B + 0.075), (-0.305, 0.665, B + 0.082), (-0.43, 0.665, B + 0.082)], 0.0065, BRASS, seg=8)
    k.cyl(-0.42, 0.65, B + 0.082, 0.052, 0.1, 'paper', seg=28, axis='x', bev=0.004)
    k.cyl(-0.4215, 0.65, B + 0.082, 0.02, 0.103, 'bronze', seg=16, axis='x')
    k.strip([[(-0.42, y, z), (-0.32, y, z)] for y, z in ((0.67, B + 0.1315), (0.645, B + 0.1355), (0.6, B + 0.136), (0.565, B + 0.133))], 'paper')
    k.strip([[(-0.32, y, z - 0.0012), (-0.42, y, z - 0.0012)] for y, z in ((0.67, B + 0.1315), (0.645, B + 0.1355), (0.6, B + 0.136), (0.565, B + 0.133))], 'paper')
    # brush in its pot
    k.lathe([(0, 0), (0.044, 0), (0.047, 0.004), (0.043, 0.16), (0.045, 0.172), (0.04, 0.172), (0.036, 0.15), (0, 0.15)], WHITE, x=0.335, z=B + 0.09, seg=22)
    k.tube([(0.335, 0.14, B + 0.09), (0.335, 0.4, B + 0.09)], 0.0065, BRASS, seg=8)
    k.ball(0.335, 0.405, B + 0.09, 0.012, BRASS, seg=12)
    k.col(-0.2, 0, -0.3, 0.2, 0.6, 0.3)


# ================================================================ bathtub
@item('bathtub')
def bathtub(k):
    """Freestanding oval tub with a rolled rim, a floor-standing brass filler with a hand shower, and a tray across it. Empty: the game runs the water in."""
    out = [(0.0, 0.305, 0.665), (0.012, 0.325, 0.69), (0.05, 0.34, 0.715), (0.16, 0.365, 0.765), (0.3, 0.388, 0.818), (0.43, 0.408, 0.862), (0.53, 0.424, 0.896), (0.56, 0.4325, 0.9105), (0.572, 0.433, 0.911), (0.579, 0.4285, 0.9065), (0.5795, 0.419, 0.897),
           (0.572, 0.4105, 0.8885), (0.54, 0.401, 0.875), (0.42, 0.382, 0.835), (0.28, 0.357, 0.775), (0.18, 0.325, 0.705), (0.125, 0.27, 0.61), (0.104, 0.19, 0.48), (0.1, 0.05, 0.12)]
    loft(k, [oval(y, a, b) for y, a, b in out], WHITE, cap=(True, True))
    k.lathe([(0.024, 0.1), (0.024, 0.104), (0.018, 0.107), (0, 0.107)], BRASS, z=0.42, seg=20)                      # waste and overflow
    k.cyl(0.386, 0.475, 0.0, 0.021, 0.006, BRASS, seg=18, axis='x')
    # the filler: two pipes out of the floor, a crosspiece with taps, the spout over the rim
    X, Z = 0.56, -0.42
    for s in (-1, 1):
        k.lathe([(0.034, 0), (0.034, 0.006), (0.02, 0.012), (0.0135, 0.02)], BRASS, x=X, z=Z + s * 0.075, seg=20)
        k.tube([(X, 0.015, Z + s * 0.075), (X, 0.79, Z + s * 0.075)], 0.0125, BRASS, seg=12)
        k.lathe([(0.0, 0.785), (0.019, 0.785), (0.021, 0.79), (0.021, 0.825), (0.017, 0.832), (0.01, 0.838), (0.01, 0.862), (0, 0.862)], BRASS, x=X, z=Z + s * 0.075, seg=18)
        for q in range(2):
            c, d = math.cos(q * math.pi / 2 + 0.4) * 0.032, math.sin(q * math.pi / 2 + 0.4) * 0.032
            k.tube([(X - c, 0.858, Z + s * 0.075 - d), (X + c, 0.858, Z + s * 0.075 + d)], 0.0055, BRASS, seg=8)
        k.ball(X, 0.866, Z + s * 0.075, 0.011, WHITE, seg=12)
    k.tube([(X, 0.807, Z - 0.07), (X, 0.807, Z + 0.07)], 0.0165, BRASS, seg=14, cap=False)
    k.tube([(X, 0.8, Z), (X, 0.88, Z)] + arc(X - 0.09, 0.88, 0.09, 0, math.pi, 12, lambda u, v: (u, v, Z)) + [(X - 0.18, 0.835, Z)], 0.0135, BRASS, seg=12)
    k.cyl(X - 0.18, 0.822, Z, 0.0165, 0.016, BRASS, seg=16)
    # the hand shower on its cradle, the hose in a loop down to the crosspiece
    k.tube([(X + 0.016, 0.807, Z), (X + 0.055, 0.815, Z), (X + 0.055, 0.9, Z)], 0.008, BRASS, seg=10)
    k.tube([(X + 0.055, 0.83, Z + 0.004), (X + 0.052, 0.94, Z), (X + 0.04, 1.03, Z), (X + 0.012, 1.075, Z)], 0.0095, WHITE, seg=10, r_end=0.012)
    k.lathe([(0.012, 0.012), (0.034, 0.004), (0.036, -0.004), (0.03, -0.007), (0, -0.007)], BRASS, x=X - 0.0, z=Z, y=1.074, seg=20)
    k.tube([(X + 0.055 + math.sin(t * math.pi) * 0.045, 0.83 - math.sin(t * math.pi) * 0.42 - t * 0.03, Z + 0.004 + t * 0.03) for t in (i / 16 for i in range(17))], 0.006, 'steel', seg=8)
    # a tray across it: candle, cup, folded cloth
    for s in (-1, 1):
        k.box(-0.42, 0.581, 0.5 + s * 0.052 - 0.044, 0.42, 0.596, 0.5 + s * 0.052 + 0.044, 'teak', r=0.004)
        k.box(s * 0.37 - 0.02, 0.575, 0.41, s * 0.37 + 0.02, 0.583, 0.59, 'teak', r=0.002)
    k.lathe([(0, 0.596), (0.034, 0.596), (0.036, 0.6), (0.036, 0.662), (0.033, 0.662), (0.031, 0.64), (0, 0.64)], 'glass_frost', x=-0.26, z=0.5, seg=22)
    k.cyl(-0.26, 0.6, 0.5, 0.0295, 0.036, 'white', seg=18)
    k.ball(-0.26, 0.652, 0.5, 0.0065, 'glow', sy=2.0, seg=8)
    k.lathe([(0, 0.596), (0.024, 0.596), (0.034, 0.612), (0.04, 0.655), (0.0375, 0.655), (0.031, 0.616), (0, 0.606)], WHITE, x=-0.13, z=0.5, seg=24)
    k.tube([(-0.0935 + math.sin(t) * 0.018, 0.628 + math.cos(t) * 0.014, 0.5) for t in (i * math.pi / 8 for i in range(9))], 0.0035, WHITE, seg=6)
    k.box(0.12, 0.596, 0.43, 0.31, 0.612, 0.57, 'linen_white', r=0.007, seg=2)
    k.box(0.125, 0.611, 0.435, 0.305, 0.626, 0.565, 'linen_white', r=0.007, seg=2)
    k.seat('lounge', 0, 0.12, -0.25, 0, '泡个澡')
    k.col(-0.45, 0, -0.9, 0.45, 0.6, 0.9)


# ================================================================ shower
def shelf(k, bx, W):
    k.box(bx, 1.0, W, bx + 0.4, 1.016, W + 0.115, 'marble', r=0.003)
    k.tube([(bx + 0.006, 1.05, W), (bx + 0.006, 1.05, W + 0.108), (bx + 0.394, 1.05, W + 0.108), (bx + 0.394, 1.05, W)], 0.0035, BRASS, seg=6)
    for i, (m, h) in enumerate((('ceramic', 0.15), ('bronze', 0.17), ('glass_frost', 0.13))):
        x = bx + 0.06 + i * 0.09
        k.lathe([(0, 1.016), (0.027, 1.016), (0.029, 1.02), (0.029, 1.016 + h * 0.76), (0.022, 1.016 + h * 0.86), (0.011, 1.016 + h * 0.9), (0.011, 1.016 + h), (0, 1.016 + h)], m, x=x, z=W + 0.055, seg=20)
        k.box(x - 0.012, 1.016 + h, W + 0.047, x + 0.02, 1.024 + h, W + 0.063, BRASS, r=0.002)
    k.ball(bx + 0.335, 1.048, W + 0.056, 0.034, 'sand_fabric', sy=0.9, seg=14)


@item('shower', w=1.5, d=1.1)
def shower(k, w=1.5, d=1.1, door='E'):
    """Walk-in shower in a corner: tray with a slot drain, glass screens in brass, rain head, thermostat with a hand shower on a rail (back wall at -z)."""
    k.box(-w / 2, 0, -d / 2, w / 2, 0.03, d / 2, 'terrazzo', r=0.004)
    k.box(-0.4, 0.0295, -d / 2 + 0.05, 0.4, 0.0315, -d / 2 + 0.115, BRASS, r=0.0008, seg=1)                                # slot drain along the wall
    for i in range(19):
        k.box(-0.375 + i * 0.041, 0.0312, -d / 2 + 0.06, -0.363 + i * 0.041, 0.0318, -d / 2 + 0.105, 'black_metal', flat=True)
    sx = 1 if door == 'W' else -1
    xs = sx * (w / 2 - 0.006)
    k.box(-w / 2, 0.036, d / 2 - 0.012, w / 2, 2.15, d / 2 - 0.002, 'glass', flat=True)
    k.box(xs - 0.005, 0.036, -d / 2, xs + 0.005, 2.15, d / 2 - 0.5, 'glass', flat=True)
    for y in (0.03, 2.146):                                                                                            # rails below and above the glass
        k.box(-w / 2, y, d / 2 - 0.017, w / 2, y + 0.014, d / 2 + 0.003, BRASS, r=0.002, seg=1)
        k.box(xs - 0.01, y, -d / 2, xs + 0.01, y + 0.014, d / 2 - 0.5, BRASS, r=0.002, seg=1)
    for x in (-w / 2, w / 2 - 0.014):
        k.box(x, 0.03, d / 2 - 0.017, x + 0.014, 2.16, d / 2 + 0.003, BRASS, r=0.002, seg=1)
    k.box(xs - 0.01, 0.03, d / 2 - 0.512, xs + 0.01, 2.16, d / 2 - 0.498, BRASS, r=0.002, seg=1)
    k.tube([(xs, 2.153, d / 2 - 0.505), (xs, 2.153, d / 2 - 0.01)], 0.007, BRASS, seg=8)                                  # stay over the way in
    W = -d / 2
    # rain head on an arm out of the wall
    k.cyl(0, 2.235, W, 0.03, 0.009, BRASS, seg=20, axis='z')
    k.tube([(0, 2.235, W), (0, 2.235, W + 0.385)] + arc(W + 0.385, 2.2, 0.035, math.pi / 2, 0, 6, lambda u, v: (0, v, u)) + [(0, 2.165, W + 0.42)], 0.0115, BRASS, seg=12)
    k.lathe([(0.0, 2.13), (0.141, 2.13), (0.149, 2.133), (0.15, 2.139), (0.146, 2.144), (0.05, 2.15), (0.024, 2.158), (0.02, 2.17), (0, 2.17)], BRASS, z=W + 0.42, seg=44)
    for ring, n in ((0.03, 6), (0.062, 12), (0.094, 18), (0.124, 24)):
        for i in range(n):
            a = i / n * math.tau
            k.cyl(math.cos(a) * ring, 2.1275, W + 0.42 + math.sin(a) * ring, 0.0032, 0.003, 'rubber', seg=5)
    # thermostat bar with two handles
    k.tube([(-0.13, 1.12, W + 0.05), (0.13, 1.12, W + 0.05)], 0.0205, BRASS, seg=18)
    for s in (-1, 1):
        k.cyl(s * 0.075, 1.12, W, 0.029, 0.008, BRASS, seg=18, axis='z')
        k.cyl(s * 0.075, 1.12, W, 0.013, 0.05, BRASS, seg=12, axis='z')
        x0 = 0.132 if s > 0 else -0.182
        k.cyl(x0, 1.12, W + 0.05, 0.0245, 0.05, BRASS, seg=20, axis='x', bev=0.004)
        for q in range(12):
            a = q / 12 * math.tau
            k.cyl(x0 + 0.006, 1.12 + math.cos(a) * 0.0245, W + 0.05 + math.sin(a) * 0.0245, 0.0022, 0.038, BRASS, seg=5, axis='x')
        k.cyl(x0 - 0.0008 if s < 0 else x0 + 0.05, 1.12, W + 0.05, 0.011, 0.0012, 'ceramic', seg=14, axis='x')
    k.tube([(0, 1.14, W + 0.05), (0, 1.14, W + 0.03), (0, 2.235, W + 0.03)], 0.0085, BRASS, seg=10)
    k.cyl(0, 1.7, W, 0.012, 0.03, BRASS, seg=10, axis='z')
    # hand shower on a slider, hose in a loop
    hx = 0.27
    k.tube([(hx, 1.22, W + 0.045), (hx, 1.92, W + 0.045)], 0.009, BRASS, seg=10)
    for y in (1.24, 1.9):
        k.cyl(hx, y, W, 0.013, 0.045, BRASS, seg=12, axis='z')
    k.box(hx - 0.018, 1.66, W + 0.03, hx + 0.018, 1.71, W + 0.075, BRASS, r=0.006)
    k.tube([(hx, 1.63, W + 0.082), (hx, 1.76, W + 0.095), (hx, 1.84, W + 0.12)], 0.0105, WHITE, seg=10, r_end=0.013)
    with k.push(hx, 1.85, W + 0.128, pitch=55):
        k.lathe([(0, 0.012), (0.03, 0.01), (0.047, 0.002), (0.048, -0.006), (0.043, -0.01), (0, -0.01)], BRASS, seg=24)
    k.tube([(hx + 0.006 - t * 0.27 * (3 * t - 2 * t * t) ** 1.0 * 0.96, 1.63 - math.sin(t * math.pi) ** 0.8 * 0.88 - t * 0.53, W + 0.082 - t * 0.03) for t in (i / 26 for i in range(27))], 0.0062, 'steel', seg=8)
    # shelf with bottles and a sponge; squeegee on its hook
    bx = -w / 2 + (0.12 if w > 1.3 else 0.04)
    with k.push(0, 0 if w > 1.3 else -0.17, 0):                            # in a narrow one it hangs below the taps
        shelf(k, bx, W)
    k.col(-w / 2, 0, d / 2 - 0.15, w / 2, 2.1, d / 2 + 0.15)
    k.col(sx * w / 2 - 0.15, 0, -d / 2, sx * w / 2 + 0.15, 2.1, d / 2 - 0.5)


variant('shower_w', 'shower', door='W')
variant('shower_s', 'shower', w=1.1, d=1.0)
variant('shower_sw', 'shower', w=1.1, d=1.0, door='W')
