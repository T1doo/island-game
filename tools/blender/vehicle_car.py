"""The off-road car: an open 4x4 with a roll cage, big mud tyres, bull bar, light bar and a surfboard on the rack."""
import math

import numpy as np
from mathutils import Matrix, Vector
from vkit import (PIVOT, SHARP, bolts, box, box_between, copy_parts, cyl, decal, define, emit, fillet, flat, helix, lathe, loft, pchip,
                  plate, rx, ry, rz, seam, sphere, superellipse, torus, tube, xf)

R = 0.43            # wheel radius
TRACK = 0.86        # wheel centre from the middle
ZF, ZR = 1.30, -1.22
HALF = 0.70         # half width of the tub
FLOOR = 0.58
SEAT_X, SEAT_Z = 0.34, -0.14


def palette():
    define('car_paint', '#ff6a13', metal=0.25, rough=0.32)        # recoloured per car at run time
    define('car_stripe', '#f4f1e8', metal=0.0, rough=0.4)
    define('car_black', '#2b2d31', metal=0.1, rough=0.58)
    define('car_flare', '#2e3035', metal=0.0, rough=0.7)
    define('car_dark', '#0c0d0e', metal=0.2, rough=0.6)
    define('car_tube', '#26292d', metal=0.5, rough=0.42)
    define('car_rubber', '#17171a', metal=0.0, rough=0.9)
    define('car_rim', '#c3c8d0', metal=0.9, rough=0.3)
    define('car_chrome', '#dfe3e8', metal=1.0, rough=0.12)
    define('car_steel', '#6f747a', metal=0.9, rough=0.45)
    define('car_spring', '#ffb300', metal=0.3, rough=0.4)
    define('car_seat', '#3a3a40', metal=0.0, rough=0.7)
    define('car_trim', '#ff6a13', metal=0.0, rough=0.6)
    define('car_glass', '#1d3640', metal=0.0, rough=0.05, alpha=0.26)
    define('car_lamp', '#fff3d6', emit=2.2)
    define('car_tail', '#ff2a1a', emit=1.4)
    define('car_amber', '#ffa21a', emit=1.2)
    define('car_screen', '#3fd6e0', emit=0.9)
    define('car_board', '#f6f3ea', metal=0.0, rough=0.3)
    define('car_board2', '#19a7b8', metal=0.0, rough=0.3)
    define('car_plate', '#f2f2ee', metal=0.0, rough=0.5)
    define('car_red', '#c9261c', metal=0.2, rough=0.45)


def wheel(node='car_wheel'):
    """One wheel about the X axis, outer face towards +X."""
    SHARP[node] = 32
    out = [(0.430, 0.05), (0.428, 0.10), (0.415, 0.135), (0.392, 0.152), (0.372, 0.156), (0.368, 0.162), (0.352, 0.163), (0.348, 0.159),
           (0.315, 0.160), (0.311, 0.164), (0.300, 0.163), (0.296, 0.157), (0.275, 0.150), (0.250, 0.125)]
    prof = [(r, -x) for r, x in out[::-1]] + out
    emit(node, 'car_rubber', lathe(prof, 40, 'X'), recalc=False)
    n = 22
    for i in range(n):
        for s in (-1, 1):
            a = math.tau * (i + (0.5 if s > 0 else 0)) / n
            b = box((0.118, 0.03, 0.072), bevel=0.006, seg=1)
            xf(b, M=ry(s * 0.32), t=(s * 0.072, 0.436, 0))
            xf(b, M=rx(a))
            emit(node, 'car_rubber', b)
            b = box((0.04, 0.085, 0.062), bevel=0.006, seg=1)
            xf(b, M=rz(-s * 0.35), t=(s * 0.15, 0.392, 0))
            xf(b, M=rx(a))
            emit(node, 'car_rubber', b)
    # rim: barrel, machined lip, six spokes, hub and a brake disc behind them
    emit(node, 'car_dark', lathe([(0.255, 0.128), (0.236, 0.112), (0.226, 0.05), (0.224, -0.125), (0.252, -0.13)], 32, 'X'), recalc=False)
    emit(node, 'car_chrome', torus(0.252, 0.013, 36, 8, 'X', at=(0.127, 0, 0)))
    bolts(node, 'car_steel', [(0.133, 0.238 * math.cos(math.tau * i / 18), 0.238 * math.sin(math.tau * i / 18)) for i in range(18)], (1, 0, 0), 0.007, 0.007)
    emit(node, 'car_dark', lathe([(0.226, -0.06), (0.0, -0.06)], 24, 'X'), recalc=False)
    bolts(node, 'car_dark', [(0.012, r * math.cos(a), r * math.sin(a)) for i in range(12) for r, a in ((0.155 - 0.03 * (i % 2), math.tau * i / 12),)], (1, 0, 0), 0.01, 0.0015)
    emit(node, 'car_steel', lathe([(0.03, -0.012), (0.185, -0.012), (0.185, 0.012), (0.03, 0.012)], 28, 'X'), recalc=False)
    for i in range(6):
        a = math.tau * i / 6
        b = box((0.04, 0.19, 0.06), bevel=0.012, seg=2, fn=lambda p: (p.x + (p.y + 0.095) * 0.16, p.y, p.z * (1.25 - (p.y + 0.095) * 2.2)))
        xf(b, t=(0.05, 0.142, 0))
        xf(b, M=rx(a))
        emit(node, 'car_rim', b)
        emit(node, 'car_chrome', xf(cyl(0.012, 0.012, (0.085, 0.05, 0), (0.108, 0.05, 0), 6), M=rx(a + 0.52)))
    emit(node, 'car_rim', lathe([(0.075, 0.02), (0.075, 0.085), (0.06, 0.1), (0.0, 0.1)], 20, 'X'), recalc=False)
    emit(node, 'car_chrome', lathe([(0.034, 0.1), (0.03, 0.118), (0.0, 0.122)], 14, 'X'), recalc=False)


def seat(node, x, z, floor, pre='car', base=0.1, belt=None):
    """A bucket seat facing +Z with its base on the floor: rolled pads between bolsters, piping, head rest.
    `pre` picks the vehicle's materials, `base` the height of the runners, `belt` the material of a harness."""
    lift = base - 0.1

    def put(bm, mat='seat'):
        emit(node, f'{pre}_{mat}', xf(bm, t=(x, floor + lift, z)))
    if base > 0.12:
        emit(node, f'{pre}_chrome', cyl(0.05, 0.05, (x, floor, z), (x, floor + base, z), 16))
        emit(node, f'{pre}_chrome', lathe([(0.15, 0.0), (0.145, 0.018), (0.07, 0.03), (0.05, 0.06)], 24, 'Y', at=(x, floor, z)), recalc=True)
    for s in (-1, 1):
        put(box((0.035, 0.05, 0.42), (s * 0.15, 0.04, 0), bevel=0.01), 'black')                                  # runners
        put(box((0.03, 0.1, 0.07), (s * 0.15, 0.11, 0.12), bevel=0.01), 'black')
        put(box((0.03, 0.1, 0.07), (s * 0.15, 0.11, -0.14), bevel=0.01), 'black')
    put(box((0.46, 0.08, 0.5), (0, 0.185, 0.01), bevel=0.032, seg=3), 'black')                                   # shell
    for k in range(4):
        put(box((0.33, 0.085, 0.118), (0, 0.262 + 0.004 * k, -0.165 + 0.115 * k), bevel=0.034, seg=3))           # pads
    put(xf(box((0.4, 0.11, 0.1), bevel=0.045, seg=4), t=(0, 0.25, 0.265)))                                       # front roll
    back, bt = rx(-0.2), (0, 0.28, -0.2)

    def lean(bm, mat='seat'):
        put(xf(bm, M=back, t=bt), mat)
    for s in (-1, 1):
        put(box((0.095, 0.13, 0.46), (s * 0.198, 0.275, 0.02), bevel=0.044, seg=4))                              # thigh bolsters
        put(tube([(s * 0.153, 0.318, -0.17), (s * 0.158, 0.33, 0.0), (s * 0.158, 0.328, 0.15), (s * 0.165, 0.305, 0.24)], 0.006, 6), 'trim')
        lean(box((0.095, 0.5, 0.14), (s * 0.2, 0.28, 0.02), bevel=0.044, seg=4, fn=lambda p: (p.x * (1 - 0.16 * max(0, p.y)), p.y, p.z * (1 - 0.35 * max(0, p.y)))))
        lean(tube([(s * 0.152, 0.05, 0.075), (s * 0.15, 0.2, 0.082), (s * 0.148, 0.36, 0.078), (s * 0.145, 0.52, 0.05)], 0.006, 6), 'trim')
        lean(cyl(0.011, 0.011, (s * 0.06, 0.6, -0.01), (s * 0.06, 0.7, -0.01), 8), 'chrome')
    lean(box((0.45, 0.62, 0.07), (0, 0.32, -0.05), bevel=0.034, seg=3, fn=lambda p: (p.x * (1 - 0.2 * max(0, p.y - 0.05)), p.y, p.z)), 'black')       # back shell
    for k in range(5):
        lean(box((0.32, 0.104, 0.08), (0, 0.08 + 0.1 * k, 0.012), bevel=0.034, seg=3))
    lean(box((0.36, 0.1, 0.1), (0, 0.585, 0.0), bevel=0.046, seg=4))                                             # shoulder roll
    lean(box((0.26, 0.18, 0.105), (0, 0.755, 0.0), bevel=0.048, seg=4))                                          # head rest
    lean(box((0.15, 0.09, 0.016), (0, 0.755, 0.05), bevel=0.007), 'trim')
    if belt:
        for s in (-1, 1):
            lean(tube([(s * 0.085, 0.63, -0.02), (s * 0.085, 0.62, 0.05), (s * 0.085, 0.4, 0.062), (s * 0.06, 0.08, 0.066)], 0.017, 8), belt)
        lean(box((0.07, 0.06, 0.03), (0, 0.06, 0.075), bevel=0.012), 'chrome')


def steering_wheel(node, at, axis, pre='car', r=0.17):
    """A steering wheel as its own node, turning about `axis` (pointing at the driver). Returns the unit axis."""
    ln = math.sqrt(sum(a * a for a in axis))
    ax = tuple(a / ln for a in axis)
    PIVOT[node] = at
    q = rx(math.atan2(-ax[1], ax[2]))                 # turns +Z onto the column, towards the driver

    def on_col(bm):
        return xf(bm, M=q, t=at)
    emit(node, f'{pre}_black', on_col(torus(r, 0.02, 32, 10, 'Z')))
    emit(node, f'{pre}_black', on_col(cyl(0.05, 0.045, (0, 0, -0.01), (0, 0, 0.035), 16)))
    emit(node, f'{pre}_chrome', on_col(cyl(0.02, 0.02, (0, 0, 0.035), (0, 0, 0.04), 12)))
    for a in (0.0, math.pi, -math.pi / 2):
        emit(node, f'{pre}_tube', on_col(xf(box((r - 0.02, 0.034, 0.012), (r * 0.58, 0, 0.012), bevel=0.005), M=rz(a))))
        emit(node, f'{pre}_chrome', on_col(xf(cyl(0.008, 0.008, (r * 0.55, 0, 0.016), (r * 0.55, 0, 0.02), 10), M=rz(a))))
    emit(node, f'{pre}_trim', on_col(xf(torus(r, 0.0212, 60, 10, 'Z', arc=0.16), M=rz(math.pi / 2 - 0.08))))                  # top dead centre mark
    bolts(node, f'{pre}_steel', [Matrix(q) @ Vector((0.034 * math.cos(k * math.tau / 6), 0.034 * math.sin(k * math.tau / 6), 0.035)) + Vector(at) for k in range(6)], ax, 0.005, 0.003)
    return ax


def side_x(y):
    """Half width of the tub: a little tumblehome with a crease under the door sill line."""
    return float(np.interp(y, [0.56, 0.62, 0.80, 0.912, 0.93, 0.95, 1.12], [0.684, 0.700, 0.717, 0.724, 0.716, 0.710, 0.693]))


SQ = 2.5            # squareness of the wheel arches
ARCH = 0.57


def arch_at(zc, th, r):
    c, s = math.cos(th), math.sin(th)
    return zc + r * math.copysign(abs(c) ** (2 / SQ), c), R + r * math.copysign(abs(s) ** (2 / SQ), s)


def sweep_arch(zc, section, a0, a1, side, n=40):
    """Sweep a closed (x, radius) section round a wheel."""
    rings = []
    for i in range(n + 1):
        th = a0 + (a1 - a0) * i / n
        rings.append([(side * x, arch_at(zc, th, r)[1], arch_at(zc, th, r)[0]) for x, r in section])
    return loft(rings)


def smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def tub_top(z):
    """Upper edge of the side panel: high at the screen, low at the door, up again over the rear wheel."""
    return 1.12 - 0.17 * smooth(0.5, 0.36, z) + 0.15 * smooth(-0.38, -0.56, z)


def tub_side(s):
    """One side of the tub as a curved, closed skin, cut out over the rear wheel."""
    zs = set(np.round(np.linspace(0.62, -1.92, 44), 4))
    zs |= {round(ZR + k * d, 4) for k in (-1, 1) for d in (0.5665, 0.563, 0.555, 0.54, 0.515, 0.48)}
    rings = []
    for z in sorted(zs, reverse=True):
        d = abs(z - ZR) / ARCH
        yb = max(0.56, R + ARCH * (1 - d ** SQ) ** (1 / SQ)) if d < 1 else 0.56
        yt = tub_top(z)
        xi = 0.645
        ring = [(xi, yb), (side_x(yb) - 0.01, yb), (side_x(yb + 0.01), yb + 0.01)]
        ring += [(side_x(y), y) for y in np.linspace(yb + 0.02, yt - 0.03, 12)]
        ring += [(side_x(yt) - 0.001, yt - 0.016), (side_x(yt) - 0.008, yt - 0.004), (side_x(yt) - 0.02, yt), (xi + 0.014, yt), (xi + 0.004, yt - 0.004), (xi, yt - 0.016)]
        rings.append([(s * x, y, z) for x, y in ring])
    return loft(rings)


def on_side(s, points, out=0.0):
    """Lay (z, y) points on the flank."""
    return [(s * (side_x(y) + out), y, z) for z, y in points]


def bonnet_w(z):
    return 0.622 * (1 - 0.125 * (z - 0.6) / 1.28)


def bonnet_y(x, z):
    t = (z - 0.6) / 1.28
    top = 1.128 - 0.08 * t - 0.022 * t * t
    bulge = 0.026 * smooth(0.33, 0.25, abs(x) * (1 + 0.25 * t)) * smooth(0.66, 0.78, z) * smooth(1.8, 1.55, z)
    return top + 0.016 * (1 - (x / 0.62) ** 2) + bulge


def bonnet():
    rings = []
    for z, k in [(z, 1.0) for z in np.linspace(0.6, 1.83, 24)] + [(1.855, 0.992), (1.872, 0.975), (1.88, 0.95)]:
        w = bonnet_w(z)
        half = [(w - 0.004, 0.62), (w, 0.7), (w, 0.8), (w, 0.9), (w, 0.985), (w - 0.006, 1.012)]
        yt = bonnet_y(w - 0.075, z)
        half = [(x, min(y, yt - 0.03 - 0.012 * (5 - i))) if i > 3 else (x, y) for i, (x, y) in enumerate(half)]
        x1, y1 = half[-1]
        for a in (0.3, 0.6, 0.85):
            half.append((x1 - 0.069 * (1 - math.cos(a * math.pi / 2)), y1 + (yt - y1) * math.sin(a * math.pi / 2)))
        across = [w - 0.075 - (2 * (w - 0.075)) * i / 24 for i in range(25)]
        ring = half + [(x, bonnet_y(x, z)) for x in across] + [(-x, y) for x, y in half[::-1]]
        rings.append([(x * k, 0.85 + (y - 0.85) * k, z) for x, y in ring])
    return loft(rings)


def round_lamp(node, x, y, z, r, d=1, halo=True):
    """A round lamp facing ±Z (`d`): housing, reflector bowl, bulb, glowing ring, clear lens."""
    def L(prof, seg=28):
        return lathe([(a, h * d) for a, h in prof], seg, 'Z', at=(x, y, z))
    emit(node, 'car_black', L([(r * 0.86, -0.02), (r * 1.16, -0.02), (r * 1.16, 0.03), (r * 1.04, 0.045), (r * 0.98, 0.03)]))
    emit(node, 'car_chrome', torus(r * 1.03, r * 0.075, 32, 8, 'Z', at=(x, y, z + 0.043 * d)))
    emit(node, 'car_chrome', L([(r * 0.98, 0.03), (r * 0.9, 0.012), (r * 0.62, -0.006), (r * 0.3, -0.014), (0.0, -0.015)]), center=(x, y, z + d * -1.0))
    emit(node, 'car_lamp', sphere(r * 0.3, (x, y, z + 0.004 * d), 14, s=(1, 1, 0.7)))
    if halo:
        emit(node, 'car_lamp', torus(r * 0.82, r * 0.06, 32, 6, 'Z', at=(x, y, z + 0.02 * d)))
        emit(node, 'car_chrome', box((r * 1.3, 0.006, 0.006), (x, y + r * 0.34, z + 0.018 * d)))
        emit(node, 'car_chrome', box((r * 1.3, 0.006, 0.006), (x, y - r * 0.34, z + 0.018 * d)))
    emit(node, 'car_glass', L([(r * 0.98, 0.036), (r * 0.8, 0.052), (r * 0.42, 0.064), (0.0, 0.067)]), center=(x, y, z - d))


def build_car():
    palette()
    B = 'car_body'
    SHARP[B] = 36
    wheel()

    # ---------------- chassis, axles, suspension
    for s in (-1, 1):
        emit(B, 'car_black', box_between((s * 0.44 - 0.05, 0.40, -1.92), (s * 0.44 + 0.05, 0.52, 1.95), bevel=0.015))
    for z in (-1.7, -0.6, 0.5, 1.7):
        emit(B, 'car_black', box_between((-0.42, 0.42, z - 0.04), (0.42, 0.5, z + 0.04), bevel=0.01))
    emit(B, 'car_black', box_between((-0.62, 0.46, -1.85), (0.62, 0.6, 0.62), bevel=0.02))            # floor pan
    emit(B, 'car_steel', box_between((-0.4, 0.3, 1.2), (0.4, 0.42, 1.95), bevel=0.02, fn=lambda p: (p.x, p.y + max(0, p.z - 1.6) * 0.5, p.z)))   # skid plate
    for z in (ZF, ZR):
        emit(B, 'car_steel', cyl(0.05, 0.05, (-TRACK + 0.1, R, z), (TRACK - 0.1, R, z), 12))
        emit(B, 'car_steel', sphere(0.15, (0.14, R, z), 14, s=(1.0, 1.0, 1.05)))
        for s in (-1, 1):
            a, b = (s * 0.56, R + 0.06, z + 0.02), (s * 0.5, 0.86, z + 0.02)
            emit(B, 'car_spring', tube(helix(a, b, 0.058, 6, 8), 0.012, 5))
            emit(B, 'car_chrome', cyl(0.022, 0.022, a, b, 8))
            emit(B, 'car_black', cyl(0.036, 0.036, b, (b[0] - s * 0.012, b[1] - 0.16, b[2]), 10))
            emit(B, 'car_steel', tube([(s * 0.42, 0.47, z + (0.75 if z < 0 else -0.7)), (s * 0.62, R - 0.02, z)], 0.028, 8))      # trailing arm
    emit(B, 'car_steel', cyl(0.045, 0.045, (0.1, 0.46, ZR + 0.15), (0.1, 0.5, ZF - 0.15), 10))                                   # prop shaft
    emit(B, 'car_chrome', tube(fillet([(-0.3, 0.44, -0.2), (-0.3, 0.42, -1.6), (-0.52, 0.42, -1.85), (-0.52, 0.44, -2.06)], 0.1), 0.035, 10))  # exhaust

    # ---------------- tub: curved flanks, fenders, doors
    crown = [(0.0, 0.632), (0.80, 0.634), (0.88, 0.628), (0.93, 0.612), (0.955, 0.592), (0.955, 0.574), (0.93, 0.572), (0.0, 0.572)]
    lip = [(0.925, 0.612), (0.965, 0.612), (1.0, 0.602), (1.022, 0.584), (1.03, 0.564), (1.024, 0.552), (1.008, 0.55), (0.975, 0.56), (0.925, 0.572)]
    for s in (-1, 1):
        emit(B, 'car_paint', tub_side(s), center=(0, 0.8, -0.6))
        for zc, x0 in ((ZR, 0.67), (ZF, 0.5)):
            emit(B, 'car_paint', sweep_arch(zc, [(max(x, x0), r) for x, r in crown], 0.16, math.pi - 0.1, s), center=(s * 0.8, 0.7, zc))
            emit(B, 'car_flare', sweep_arch(zc, lip, 0.1, math.pi - 0.06, s), center=(s * 0.8, 0.7, zc))
            pts = [(s * 0.985, *arch_at(zc, th, 0.606)[::-1]) for th in np.linspace(0.42, math.pi - 0.42, 9)]
            bolts(B, 'car_steel', pts, lambda p, zc=zc, s=s: (s * 0.35, p[1] - R, p[2] - zc), 0.010, 0.006)
        # wheel houses: rear box in the bed, front inner wings
        emit(B, 'car_black', box_between((s * 0.55 - 0.09, 0.58, ZR - 0.56), (s * 0.55 + 0.09, 1.02, ZR + 0.56), bevel=0.05, seg=3))
        emit(B, 'car_dark', box_between((s * 0.52 - 0.02, 0.46, 0.62), (s * 0.52 + 0.02, 0.98, 1.88), bevel=0.0))
        # shut lines, handle, hinges
        for outline in ([(0.455, 1.0), (0.455, 0.625), (-0.4, 0.625), (-0.485, 0.72), (-0.485, 1.03)],):
            path = fillet([(0, y, z) for z, y in outline], 0.05, 4)
            dense = []
            for p, q in zip(path, path[1:]):
                k = max(1, int((q - p).length / 0.04))
                dense += [p + (q - p) * (i / k) for i in range(k)]
            seam(B, 'car_dark', on_side(s, [(p.z, p.y) for p in dense + [path[-1]]]))
        seam(B, 'car_dark', on_side(s, [(z, 0.6 + 0.0 * z) for z in np.linspace(-1.8, -1.9, 4)]))
        emit(B, 'car_black', box((0.02, 0.055, 0.17), (s * (side_x(0.88) + 0.003), 0.88, -0.36), bevel=0.009, seg=3))
        emit(B, 'car_chrome', tube(fillet([(s * 0.722, 0.888, -0.29), (s * 0.748, 0.888, -0.3), (s * 0.748, 0.888, -0.41), (s * 0.722, 0.888, -0.43)], 0.015, 3), 0.008, 8))
        for y in (0.70, 0.87):
            emit(B, 'car_black', box((0.02, 0.05, 0.1), (s * (side_x(y) + 0.004), y, 0.44), bevel=0.008))
            emit(B, 'car_steel', cyl(0.011, 0.011, (s * (side_x(y) + 0.016), y - 0.03, 0.46), (s * (side_x(y) + 0.016), y + 0.03, 0.46), 10))
            bolts(B, 'car_steel', [(s * (side_x(y) + 0.013), y, 0.41)], (s, 0, 0), 0.008, 0.005)
        # twin stripes along the door
        for y0, y1, mat in ((0.79, 0.845, 'car_stripe'), (0.765, 0.778, 'car_stripe')):
            zz = np.linspace(0.61, -0.62, 24)
            emit(B, mat, loft([on_side(s, [(z, y1) for z in zz], 0.0022), on_side(s, [(z, (y0 + y1) / 2) for z in zz], 0.0022), on_side(s, [(z, y0) for z in zz], 0.0022)], closed=False), center=(0, 0.8, 0))
        # rock slider with brackets and a step plate
        emit(B, 'car_tube', tube(fillet([(s * 0.66, 0.5, 0.66), (s * 0.84, 0.47, 0.56), (s * 0.84, 0.47, -0.52), (s * 0.66, 0.5, -0.62)], 0.08), 0.04, 14))
        emit(B, 'car_black', box((0.13, 0.014, 0.86), (s * 0.76, 0.508, 0.02), bevel=0.005))
        for k in range(9):
            emit(B, 'car_steel', box((0.09, 0.008, 0.012), (s * 0.765, 0.518, -0.34 + 0.09 * k), bevel=0.003))
        for z in (0.4, -0.36):
            emit(B, 'car_black', cyl(0.024, 0.024, (s * 0.44, 0.47, z), (s * 0.82, 0.47, z), 8))
    emit(B, 'car_paint', box_between((-0.69, 0.57, -1.93), (0.69, 1.1, -1.85), bevel=0.02, seg=3))          # tailgate
    emit(B, 'car_paint', box_between((-0.69, 0.6, 0.48), (0.69, 1.12, 0.62), bevel=0.018, seg=3))            # scuttle
    seam(B, 'car_dark', fillet([(0.5, 1.1, -1.93), (0.5, 0.64, -1.93), (-0.5, 0.64, -1.93), (-0.5, 1.1, -1.93)], 0.04, 4))
    emit(B, 'car_black', box((0.2, 0.05, 0.02), (0.36, 0.98, -1.935), bevel=0.008))                          # tailgate handle
    emit(B, 'car_chrome', box((0.15, 0.018, 0.012), (0.36, 0.985, -1.948), bevel=0.005))
    emit(B, 'car_black', box_between((-0.64, 0.6, -1.86), (0.64, 0.62, -0.62), bevel=0.0))                   # bed liner with ribs
    for k in range(9):
        emit(B, 'car_black', box((0.03, 0.012, 1.18), (-0.36 + 0.09 * k, 0.624, -1.24), bevel=0.004))
    emit(B, 'car_black', box_between((-0.64, FLOOR - 0.02, -0.64), (0.64, FLOOR, 0.5), bevel=0.0))
    for s in (-1, 1):
        emit(B, 'car_flare', box((0.4, 0.014, 0.5), (s * 0.36, FLOOR + 0.006, 0.2), bevel=0.005))            # rubber mats
        for k in range(6):
            emit(B, 'car_rubber', box((0.34, 0.008, 0.02), (s * 0.36, FLOOR + 0.016, 0.02 + 0.07 * k), bevel=0.003))
    emit(B, 'car_paint', box_between((-0.65, 0.6, -0.66), (0.65, 1.0, -0.58), bevel=0.02, seg=3))            # bulkhead behind the seats
    emit(B, 'car_tube', box_between((-0.1, FLOOR, -0.5), (0.1, 0.74, 0.5), bevel=0.035, seg=3))              # tunnel

    # ---------------- bonnet, grille, lamps
    emit(B, 'car_paint', bonnet(), center=(0, 0.85, 1.2))
    for s in (-1, 1):
        lid = [(s * (bonnet_w(z) + 0.0004), 0.965 - 0.035 * (z - 0.6), z) for z in np.linspace(0.64, 1.84, 14)]
        seam(B, 'car_dark', lid)
        for z in (0.85, 1.55):                                                                                # rubber bonnet latches
            x, y = bonnet_w(z), 0.965 - 0.035 * (z - 0.6)
            emit(B, 'car_black', box((0.016, 0.03, 0.05), (s * (x + 0.006), y + 0.035, z), bevel=0.006))
            emit(B, 'car_black', box((0.016, 0.03, 0.05), (s * (x + 0.006), y - 0.04, z), bevel=0.006))
            emit(B, 'car_rubber', box((0.012, 0.09, 0.022), (s * (x + 0.012), y, z), bevel=0.005))
        # louvred vent in the bonnet
        for k in range(5):
            z = 1.0 + 0.055 * k
            emit(B, 'car_dark', xf(box((0.13, 0.008, 0.03), bevel=0.003), M=rx(0.25), t=(s * 0.43, bonnet_y(0.43, z) + 0.003, z)))
        for z in (0.98, 1.24):
            emit(B, 'car_black', box((0.15, 0.01, 0.008), (s * 0.43, bonnet_y(0.43, z) + 0.001, z), bevel=0.003))
        bolts(B, 'car_steel', [(s * x, bonnet_y(x, z), z) for x in (0.352, 0.508) for z in (0.98, 1.24)], (0, 1, 0), 0.006, 0.004)
    zc = np.linspace(-0.56, 0.56, 16)
    seam(B, 'car_dark', [(x, bonnet_y(x, 0.665), 0.665) for x in zc])
    emit(B, 'car_black', box_between((-0.42, 1.128, 0.60), (0.42, 1.142, 0.645), bevel=0.005))                # air intake under the screen
    for k in range(14):
        emit(B, 'car_dark', box((0.012, 0.006, 0.03), (-0.39 + 0.06 * k, 1.144, 0.622)))
    for x in (-0.3, 0.3):
        emit(B, 'car_black', cyl(0.014, 0.008, (x, bonnet_y(x, 0.72), 0.72), (x, bonnet_y(x, 0.72) + 0.018, 0.715), 8))        # washer jets
    emit(B, 'car_dark', box_between((-0.5, 0.665, 1.84), (0.5, 0.965, 1.888), bevel=0.012))                    # grille
    emit(B, 'car_black', tube(fillet([(-0.25, 0.955, 1.893), (0.25, 0.955, 1.893), (0.25, 0.68, 1.893), (-0.25, 0.68, 1.893), (-0.25, 0.956, 1.893)], 0.03, 4), 0.012, 8))
    for k in range(5):
        emit(B, 'car_chrome' if k == 2 else 'car_tube', box((0.49, 0.016, 0.022), (0, 0.72 + 0.049 * k, 1.9), bevel=0.006))
    for k in range(9):
        emit(B, 'car_black', box((0.006, 0.27, 0.008), (-0.2 + 0.05 * k, 0.818, 1.889)))
    for s in (-1, 1):
        round_lamp(B, s * 0.38, 0.825, 1.895, 0.108)
        emit(B, 'car_black', box((0.1, 0.05, 0.03), (s * 0.44, 0.665, 1.885), bevel=0.012))
        emit(B, 'car_amber', box((0.075, 0.03, 0.03), (s * 0.44, 0.665, 1.893), bevel=0.01, seg=3))
        # tail lamps: round, two over each other, in a black panel
        emit(B, 'car_black', box((0.135, 0.27, 0.03), (s * 0.592, 0.86, -1.935), bevel=0.014, seg=3))
        for y, r, mat in ((0.925, 0.05, 'car_tail'), (0.8, 0.046, 'car_amber')):
            emit(B, 'car_chrome', torus(r, 0.006, 26, 8, 'Z', at=(s * 0.592, y, -1.95)))
            emit(B, mat, lathe([(r, 0.0), (r * 0.9, -0.012), (r * 0.5, -0.02), (0.0, -0.022)], 22, 'Z', at=(s * 0.592, y, -1.95)))
            emit(B, mat, torus(r * 0.55, 0.005, 20, 6, 'Z', at=(s * 0.592, y, -1.969)))
        # mirrors
        emit(B, 'car_tube', tube(fillet([(s * 0.67, 1.16, 0.53), (s * 0.78, 1.2, 0.56), (s * 0.86, 1.25, 0.56)], 0.05, 4), 0.012, 10))
        emit(B, 'car_black', box((0.17, 0.125, 0.06), (s * 0.91, 1.265, 0.56), bevel=0.028, seg=3, fn=lambda p: (p.x, p.y * (1 - 0.5 * p.x * s), p.z)))
        emit(B, 'car_chrome', box((0.14, 0.095, 0.006), (s * 0.91, 1.265, 0.529), bevel=0.002, fn=lambda p: (p.x, p.y * (1 - 0.5 * p.x * s), p.z)))
        emit(B, 'car_amber', box((0.06, 0.012, 0.006), (s * 0.93, 1.21, 0.588), bevel=0.002))

    # ---------------- bumpers, bull bar, winch
    fb = lambda p: (p.x, p.y + max(0, abs(p.x) - 0.55) * 0.12 * (1 if p.y < 0.55 else 0), p.z - max(0, abs(p.x) - 0.5) * 0.42)   # noqa: E731

    def bumper(xs, y0, y1, z0, z1, fn):
        prof = [(y0 + 0.02, z0), (y1 - 0.02, z0), (y1, z0 + 0.02), (y1, z1 - 0.045), (y1 - 0.045, z1), (y0 + 0.055, z1), (y0, z1 - 0.055), (y0, z0 + 0.02)]
        return loft([[fn(Vector((x, y, z))) for y, z in prof] for x in xs])
    xs = [-0.93, -0.92, -0.7, -0.55, -0.48, 0.48, 0.55, 0.7, 0.92, 0.93]
    emit(B, 'car_tube', bumper(xs, 0.46, 0.64, 1.93, 2.115, fb))
    emit(B, 'car_tube', tube(fillet([(0.5, 0.62, 2.05), (0.48, 1.0, 2.1), (-0.48, 1.0, 2.1), (-0.5, 0.62, 2.05)], 0.14, 7), 0.034, 14))
    for s in (-1, 1):
        emit(B, 'car_tube', tube(fillet([(s * 0.49, 0.84, 2.08), (s * 0.68, 0.82, 2.02), (s * 0.78, 0.62, 1.96)], 0.1, 6), 0.026, 12))
    emit(B, 'car_tube', tube([(0.49, 0.84, 2.08), (-0.49, 0.84, 2.08)], 0.024, 12))
    emit(B, 'car_steel', cyl(0.05, 0.05, (-0.15, 0.71, 2.02), (0.15, 0.71, 2.02), 18))                      # winch: drum with rope, motor, gear box
    emit(B, 'car_stripe', tube(helix((-0.13, 0.71, 2.02), (0.13, 0.71, 2.02), 0.056, 13, 9), 0.0095, 5))
    emit(B, 'car_black', cyl(0.082, 0.082, (0.16, 0.71, 2.02), (0.33, 0.71, 2.02), 22))
    emit(B, 'car_black', cyl(0.086, 0.086, (-0.16, 0.71, 2.02), (-0.25, 0.71, 2.02), 22))
    emit(B, 'car_steel', cyl(0.05, 0.05, (0.33, 0.71, 2.02), (0.337, 0.71, 2.02), 18))
    emit(B, 'car_black', box((0.42, 0.03, 0.05), (0, 0.655, 2.07), bevel=0.01))
    for s in (-1, 1):
        # spot lamps on the bar, bow shackles on welded lugs, fog lamps in the bumper ends
        emit(B, 'car_black', cyl(0.014, 0.014, (s * 0.3, 1.02, 2.1), (s * 0.3, 1.08, 2.1), 8))
        emit(B, 'car_black', lathe([(0.0, -0.075), (0.04, -0.07), (0.068, -0.03), (0.078, 0.01)], 22, 'Z', at=(s * 0.3, 1.12, 2.1)), center=(s * 0.3, 1.12, 2.12))
        round_lamp(B, s * 0.3, 1.12, 2.1, 0.07, halo=False)
        emit(B, 'car_tube', box((0.03, 0.09, 0.07), (s * 0.4, 0.545, 2.135), bevel=0.01))
        emit(B, 'car_red', xf(torus(0.036, 0.0105, 24, 10, 'Y', arc=math.pi * 1.25), M=ry(-0.39 + math.pi), t=(s * 0.4, 0.545, 2.19)))
        emit(B, 'car_steel', cyl(0.011, 0.011, (s * 0.4 - 0.04, 0.545, 2.155), (s * 0.4 + 0.04, 0.545, 2.155), 10))
        round_lamp(B, s * 0.66, 0.555, 2.035, 0.045, halo=False)
    rb = lambda p: (p.x, p.y, p.z + max(0, abs(p.x) - 0.55) * 0.3)                                          # noqa: E731
    emit(B, 'car_tube', loft([[rb(Vector((x, y, z))) for y, z in [(0.49, -1.93), (0.47, -1.95), (0.47, -2.06), (0.5, -2.1), (0.59, -2.1), (0.62, -2.07), (0.62, -1.95), (0.6, -1.93)]] for x in xs]))
    for s in (-1, 1):
        emit(B, 'car_black', box((0.3, 0.012, 0.11), (s * 0.4, 0.624, -2.01), bevel=0.004))                  # step pads
        for k in range(5):
            emit(B, 'car_steel', box((0.02, 0.008, 0.09), (s * 0.4 - 0.12 + 0.06 * k, 0.632, -2.01), bevel=0.003))
        emit(B, 'car_tail', box((0.1, 0.025, 0.012), (s * 0.72, 0.545, -2.052), bevel=0.004))
    emit(B, 'car_steel', box((0.08, 0.07, 0.16), (0, 0.44, -2.06), bevel=0.012))                           # tow hitch
    emit(B, 'car_chrome', cyl(0.014, 0.014, (0, 0.46, -2.12), (0, 0.51, -2.12), 10))
    emit(B, 'car_chrome', sphere(0.03, (0, 0.525, -2.12), 14))
    emit(B, 'car_black', box((0.36, 0.13, 0.012), (-0.3, 0.72, -1.936), bevel=0.005))
    emit(B, 'car_black', box((0.36, 0.11, 0.012), (0, 0.545, 2.118), bevel=0.005))

    # ---------------- spare wheel
    emit(B, 'car_black', box((0.2, 0.2, 0.1), (-0.08, 0.98, -1.96), bevel=0.02))
    copy_parts('car_wheel', B, M=ry(math.pi / 2), t=(-0.08, 0.98, -2.13))

    # ---------------- windscreen, cage, light bar
    lean = 0.21
    ws = rx(-lean)

    def W(x, y):          # a point on the windscreen plane: x across, y up along the glass
        return (x, 1.12 + y * math.cos(lean), 0.56 - y * math.sin(lean))
    frame = fillet([W(0.64, 0.0), W(0.64, 0.66), W(-0.64, 0.66), W(-0.64, 0.0)], 0.1, 6)
    emit(B, 'car_tube', tube(frame, 0.032, 14))
    emit(B, 'car_tube', tube([W(0.64, 0.01), W(-0.64, 0.01)], 0.03, 8))
    emit(B, 'car_glass', xf(box((1.24, 0.64, 0.012), (0, 0.33, 0)), M=ws, t=(0, 1.12, 0.56)))
    for s in (-1, 1):
        emit(B, 'car_black', tube([W(s * 0.2 + 0.25, 0.03), W(s * 0.2 - 0.12, 0.3)], 0.008, 5))           # wipers
    top = W(0.64, 0.66)
    hoop = lambda z, y, foot: fillet([(0.66, foot, z), (0.64, y, z), (-0.64, y, z), (-0.66, foot, z)], 0.16, 6)   # noqa: E731
    emit(B, 'car_tube', tube(hoop(-0.56, 1.82, 1.08), 0.034, 14))
    emit(B, 'car_tube', tube(hoop(-1.78, 1.72, 1.08), 0.034, 14))
    for s in (-1, 1):                                                                                       # feet, welded joints, foam on the main hoop
        for z in (-0.56, -1.78):
            emit(B, 'car_tube', cyl(0.06, 0.056, (s * 0.66, 1.092, z), (s * 0.66, 1.112, z), 18))
        emit(B, 'car_steel', cyl(0.041, 0.041, (s * 0.655, 1.19, -0.56), (s * 0.655, 1.215, -0.56), 16))
        for p in ((s * 0.64, 1.815, -0.56), (s * 0.64, 1.745, -1.76), W(s * 0.64, 0.655), (s * 0.64, 1.8, -1.1)):
            emit(B, 'car_tube', sphere(0.0365, p, 14))
        emit(B, 'car_black', cyl(0.05, 0.05, (s * 0.642, 1.42, -0.56), (s * 0.642, 1.72, -0.56), 14))
        emit(B, 'car_black', box((0.05, 0.07, 0.06), W(s * 0.64, 0.0), bevel=0.012))                        # screen hinges
        bolts(B, 'car_steel', [(s * 0.667, 1.12, 0.545), (s * 0.667, 1.12, 0.575)], (s, 0, 0), 0.008, 0.006)
    for s in (-1, 1):
        emit(B, 'car_tube', tube(fillet([(s * 0.64, top[1], top[2]), (s * 0.64, 1.82, -0.5), (s * 0.64, 1.75, -1.76)], 0.12, 5), 0.032, 14))
        emit(B, 'car_tube', tube([(s * 0.65, 1.66, -0.58), (s * 0.67, 1.1, -1.25)], 0.026, 12))
    emit(B, 'car_tube', tube([(0.64, 1.8, -1.1), (-0.64, 1.8, -1.1)], 0.028, 12))
    emit(B, 'car_tube', tube([(0.64, 1.36, -0.58), (-0.64, 1.36, -0.58)], 0.024, 12))                        # harness bar
    ly, lz = top[1] + 0.085, top[2] + 0.03                                                                 # light bar: finned housing, eight cells behind one lens
    emit(B, 'car_black', box((1.12, 0.085, 0.06), (0, ly, lz), bevel=0.016, seg=3))
    for k in range(18):
        emit(B, 'car_black', box((0.008, 0.075, 0.03), (-0.51 + 0.06 * k, ly, lz - 0.04), bevel=0.002))
    for k in range(8):
        x = -0.455 + 0.13 * k
        emit(B, 'car_chrome', lathe([(0.034, 0.0), (0.024, -0.012), (0.0, -0.016)], 14, 'Z', at=(x, ly, lz + 0.034)), center=(x, ly, lz - 1))
        emit(B, 'car_lamp', sphere(0.0165, (x, ly, lz + 0.028), 10))
        emit(B, 'car_chrome', torus(0.035, 0.004, 18, 6, 'Z', at=(x, ly, lz + 0.034)))
    emit(B, 'car_glass', box((1.07, 0.07, 0.006), (0, ly, lz + 0.043)))
    for s in (-1, 1):
        emit(B, 'car_steel', box((0.012, 0.1, 0.04), (s * 0.57, ly - 0.02, lz), bevel=0.004))
        bolts(B, 'car_steel', [(s * 0.576, ly, lz)], (s, 0, 0), 0.012, 0.008)
    # snorkel up the right-hand screen pillar
    emit(B, 'car_black', tube(fillet([(-0.63, 1.0, 1.0), (-0.72, 1.06, 0.9), (-0.74, 1.14, 0.6), W(-0.72, 0.7)], 0.07, 5), 0.042, 14))
    for q in (0.12, 0.46):
        c = W(-0.722, q)
        emit(B, 'car_steel', box((0.1, 0.02, 0.1), c, bevel=0.006))                                          # clamps
    emit(B, 'car_black', xf(box((0.12, 0.14, 0.16), bevel=0.035, seg=3), t=(W(-0.72, 0.74)[0], W(-0.72, 0.74)[1], W(-0.72, 0.74)[2] + 0.03)))

    # ---------------- roof rack with a surfboard
    for z in (-0.72, -1.5):
        yb = 1.86 if z > -1 else 1.79
        emit(B, 'car_tube', box((1.42, 0.03, 0.06), (0, yb, z), bevel=0.014, seg=3))
        for s in (-1, 1):
            emit(B, 'car_black', box((0.02, 0.036, 0.066), (s * 0.712, yb, z), bevel=0.006))
            emit(B, 'car_black', box((0.07, 0.07, 0.06), (s * 0.64, yb - 0.035, z), bevel=0.016))
            emit(B, 'car_rubber', box((0.1, 0.02, 0.07), (s * 0.16, yb + 0.022, z), bevel=0.008))
    zs = [-2.05, -1.95, -1.6, -1.0, -0.2, 0.2, 0.36, 0.42]
    ws_ = [[0.02, 0.01], [0.15, 0.03], [0.24, 0.035], [0.265, 0.038], [0.2, 0.032], [0.1, 0.022], [0.035, 0.012], [0.004, 0.003]]
    zz = [zs[0] + (zs[-1] - zs[0]) * i / 27 for i in range(28)]
    prm = pchip(zs, ws_, zz)
    rings = []
    for z, (w, h) in zip(zz, prm):
        rock = 0.06 * ((z + 0.8) / 1.25) ** 2                                    # nose and tail lift a little
        tilt = 1.86 + (z + 0.72) * (0.07 / 0.78)
        rings.append([(x, y + tilt + 0.05 + rock, z) for x, y, _ in superellipse(max(w, 0.003), max(h, 0.002), max(h, 0.002), 14, 2.2)])
    emit(B, 'car_board', loft(rings), center=(0, 1.9, -0.8))
    emit(B, 'car_board2', loft([[(x * 0.22, y + 0.003, z) for x, y, z in ring[:8]] for ring in rings[2:-2]], closed=False), center=(0, 0, -0.8))
    emit(B, 'car_board2', plate([(-1.86, 1.81), (-1.66, 1.81), (-1.78, 1.7), (-1.9, 1.69)], -0.006, 0.006, bevel=0.003))     # fin, pointing down
    for z in (-0.72, -1.5):
        y = 1.86 + (z + 0.72) * (0.07 / 0.78) + 0.05 + 0.06 * ((z + 0.8) / 1.25) ** 2
        emit(B, 'car_black', box((0.6, 0.012, 0.04), (0, y + 0.04, z), bevel=0.004))
        for s in (-1, 1):
            emit(B, 'car_black', box((0.012, 0.09, 0.04), (s * 0.295, y, z), bevel=0.004))

    # ---------------- cockpit
    seat(B, SEAT_X, SEAT_Z, FLOOR, belt='trim')
    seat(B, -SEAT_X, SEAT_Z, FLOOR, belt='trim')
    dash = [(0.36, 0.93), (0.345, 0.99), (0.35, 1.07), (0.365, 1.125), (0.4, 1.145), (0.5, 1.13), (0.5, 0.9), (0.42, 0.9)]
    emit(B, 'car_black', loft([[(x, y, z) for z, y in dash] for x in (-0.655, 0.655)]))                       # dashboard
    emit(B, 'car_paint', box((1.24, 0.045, 0.012), (0, 0.985, 0.347), bevel=0.005))
    hood = [[(SEAT_X + a * 0.17, 1.09 + b * 0.085, z) for a, b in ((math.cos(t), max(-0.3, math.sin(t))) for t in np.linspace(0, math.tau, 24, endpoint=False))] for z in (0.42, 0.30)]
    emit(B, 'car_black', loft(hood))                                                                         # instrument binnacle
    decal('car', 'gauges', flat((SEAT_X, 1.105, 0.2985), (-1, 0, 0), (0, -1, 0), 0.27, 0.105), glow=True)
    emit(B, 'car_tube', box((0.26, 0.15, 0.025), (0, 1.075, 0.345), bevel=0.01))
    decal('car', 'nav', flat((0, 1.075, 0.3315), (-1, 0, 0), (0, -1, 0), 0.225, 0.125), glow=True)
    for x in (-0.3, -0.5, 0.58):                                                                             # air vents
        emit(B, 'car_tube', torus(0.036, 0.008, 22, 8, 'Z', at=(x, 1.07, 0.352)))
        for k in (-1, 0, 1):
            emit(B, 'car_dark', box((0.06, 0.004, 0.012), (x, 1.07 + 0.016 * k, 0.35)))
    for k in range(6):                                                                                       # switches
        emit(B, 'car_dark', box((0.022, 0.03, 0.014), (-0.08 + 0.032 * k, 0.948, 0.35), bevel=0.004))
        emit(B, 'car_amber' if k in (1, 4) else 'car_steel', box((0.012, 0.004, 0.004), (-0.08 + 0.032 * k, 0.956, 0.342)))
    emit(B, 'car_tube', tube(fillet([(-0.56, 1.0, 0.35), (-0.56, 1.0, 0.29), (-0.2, 1.0, 0.29), (-0.2, 1.0, 0.35)], 0.03, 5), 0.013, 10))    # grab handle
    for x, y1 in ((0.03, 0.96), (-0.045, 0.9)):                                                              # gear lever and transfer case
        emit(B, 'car_rubber', lathe([(0.045, 0.0), (0.035, 0.02), (0.038, 0.03), (0.026, 0.05), (0.012, 0.07)], 14, 'Y', at=(x, 0.735, 0.12)))
        emit(B, 'car_chrome', cyl(0.009, 0.009, (x, 0.76, 0.12), (x, y1, 0.15), 10))
        emit(B, 'car_black', sphere(0.03, (x, y1 + 0.015, 0.152), 14))
    emit(B, 'car_black', tube([(-0.05, 0.76, -0.1), (-0.05, 0.85, 0.06)], 0.014, 10))                       # hand brake
    emit(B, 'car_chrome', sphere(0.012, (-0.05, 0.857, 0.072), 8))
    for x in (0.06, -0.02):
        emit(B, 'car_black', lathe([(0.036, 0.74), (0.04, 0.755), (0.033, 0.755), (0.033, 0.745), (0, 0.745)], 18, 'Y', at=(x, 0, -0.22)))    # cup holders
    for x in (0.22, 0.34, 0.46):
        emit(B, 'car_steel', box((0.07, 0.1, 0.014), (x, 0.7, 0.44), bevel=0.006, M=rx(0.5)))                # pedals
        for k in range(3):
            emit(B, 'car_rubber', xf(box((0.06, 0.01, 0.008), (0, -0.03 + 0.03 * k, -0.01)), M=rx(0.5), t=(x, 0.7, 0.44)))
    emit(B, 'car_red', lathe([(0.0, 0.0), (0.042, 0.004), (0.045, 0.02), (0.045, 0.24), (0.03, 0.275), (0.014, 0.285), (0.014, 0.3), (0, 0.3)], 18, 'Y', at=(-0.555, 1.13, -0.64)))      # fire extinguisher
    emit(B, 'car_black', box((0.03, 0.035, 0.09), (-0.555, 1.44, -0.65), bevel=0.01))
    emit(B, 'car_steel', torus(0.046, 0.005, 20, 6, 'Y', at=(-0.555, 1.24, -0.64)))
    # cargo: cool box, jerry can, rope
    emit(B, 'car_board2', box((0.52, 0.27, 0.34), (-0.14, 0.77, -0.93), bevel=0.03, seg=3, fn=lambda p: (p.x * (1 + 0.12 * p.y), p.y, p.z * (1 + 0.12 * p.y))))
    emit(B, 'car_board', box((0.56, 0.06, 0.38), (-0.14, 0.93, -0.93), bevel=0.022, seg=3))
    emit(B, 'car_board', tube(fillet([(0.13, 0.86, -0.83), (0.18, 0.86, -0.83), (0.18, 0.86, -1.03), (0.13, 0.86, -1.03)], 0.03, 4), 0.012, 8))
    for x in (-0.28, 0.0):
        emit(B, 'car_black', box((0.05, 0.075, 0.018), (x, 0.905, -1.125), bevel=0.006))
    for M, t in ((ry(0.12), (0.26, 0.82, -0.98)),):
        emit(B, 'car_red', xf(box((0.17, 0.38, 0.32), bevel=0.03, seg=3), M=M, t=t))
        for s in (-1, 1):                                                                                    # pressed cross on both sides
            for a in (0.72, -0.72):
                emit(B, 'car_red', xf(box((0.012, 0.32, 0.022), (s * 0.086, -0.02, 0), bevel=0.005, M=rx(a)), M=M, t=t))
        for x in (-0.05, 0.0, 0.05):
            emit(B, 'car_red', xf(tube([(x, 0.18, -0.09), (x, 0.225, -0.08), (x, 0.225, 0.04), (x, 0.18, 0.05)], 0.011, 8), M=M, t=t))
        emit(B, 'car_black', xf(cyl(0.03, 0.03, (0, 0.17, 0.11), (0, 0.225, 0.125), 14), M=M, t=t))
    for k, (rr, y) in enumerate(((0.13, 0.645), (0.128, 0.672), (0.12, 0.698), (0.09, 0.65))):
        emit(B, 'car_stripe', torus(rr, 0.015, 34, 8, 'Y', at=(0.16 + 0.006 * k, y, -1.5 + 0.008 * k)))
    col_a, col_b = (SEAT_X, 0.96, 0.5), (SEAT_X, 1.07, 0.3)
    emit(B, 'car_black', cyl(0.028, 0.028, col_a, col_b, 14))
    for s in (-1, 1):
        emit(B, 'car_black', tube([(SEAT_X, 1.045, 0.345), (SEAT_X + s * 0.12, 1.07, 0.33)], 0.007, 8))      # stalks

    # ---------------- signs
    decal('car', 'plate', flat((0, 0.545, 2.1252), (1, 0, 0), (0, -1, 0), 0.34, 0.092))
    decal('car', 'plate', flat((-0.3, 0.72, -1.9432), (-1, 0, 0), (0, -1, 0), 0.34, 0.107))
    for s in (-1, 1):
        decal('car', 'carside', lambda u, v, s=s: on_side(s, [((0.36 - 0.62 * u) if s > 0 else (-0.26 + 0.62 * u), 0.755 - 0.105 * v)], 0.003)[0], 2, 4)

    ax = steering_wheel('car_steer', col_b, (0.0, 0.11, -0.2))

    return {
        'wheelRadius': R,
        'wheels': [[TRACK, R, ZF], [-TRACK, R, ZF], [TRACK, R, ZR], [-TRACK, R, ZR]],
        'seat': [SEAT_X, FLOOR, SEAT_Z], 'passenger': [-SEAT_X, FLOOR, SEAT_Z],
        'steer': list(col_b), 'steerAxis': [0.0, ax[1], ax[2]],
        'lamps': [[0.4, 0.83, 1.95], [-0.4, 0.83, 1.95]], 'tail': [[0.57, 0.94, -1.95], [-0.57, 0.94, -1.95]],
        'exhaust': [-0.52, 0.44, -2.1],
        'half': [1.05, 2.1], 'height': 1.95,
    }
