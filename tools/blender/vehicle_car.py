"""The off-road car: an open 4x4 with a roll cage, big mud tyres, bull bar, light bar and a surfboard on the rack."""
import math

from vkit import (PIVOT, SHARP, both, box, box_between, copy_parts, cyl, define, emit, fillet, helix, lathe, loft, pchip, plate,
                  rx, ry, rz, sphere, superellipse, torus, tube, xf)

R = 0.43            # wheel radius
TRACK = 0.86        # wheel centre from the middle
ZF, ZR = 1.30, -1.22
HALF = 0.70         # half width of the tub
FLOOR = 0.58
SEAT_X, SEAT_Z = 0.34, -0.14


def palette():
    define('car_paint', '#ff6a13', metal=0.25, rough=0.32)        # recoloured per car at run time
    define('car_stripe', '#f4f1e8', metal=0.0, rough=0.4)
    define('car_black', '#1c1e21', metal=0.1, rough=0.58)
    define('car_flare', '#26282c', metal=0.0, rough=0.7)
    define('car_dark', '#0c0d0e', metal=0.2, rough=0.6)
    define('car_tube', '#1d1f22', metal=0.5, rough=0.42)
    define('car_rubber', '#0e0e0f', metal=0.0, rough=0.9)
    define('car_rim', '#c3c8d0', metal=0.9, rough=0.3)
    define('car_chrome', '#dfe3e8', metal=1.0, rough=0.12)
    define('car_steel', '#6f747a', metal=0.9, rough=0.45)
    define('car_spring', '#ffb300', metal=0.3, rough=0.4)
    define('car_seat', '#26262a', metal=0.0, rough=0.7)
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
    prof = [(0.250, -0.125), (0.275, -0.150), (0.33, -0.160), (0.385, -0.155), (0.415, -0.135), (0.428, -0.10), (0.430, -0.05),
            (0.430, 0.05), (0.428, 0.10), (0.415, 0.135), (0.385, 0.155), (0.33, 0.160), (0.275, 0.150), (0.250, 0.125)]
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
    emit(node, 'car_dark', lathe([(0.226, -0.06), (0.0, -0.06)], 24, 'X'), recalc=False)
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


def seat(node, x, z, floor, pre='car', base=0.1):
    """A bucket seat facing +Z with its base on the floor. `pre` picks the vehicle's materials, `base` the height of the runners."""
    lift = base - 0.1

    def put(bm, mat='seat'):
        emit(node, f'{pre}_{mat}', xf(bm, t=(x, floor + lift, z)))
    if base > 0.12:
        emit(node, f'{pre}_chrome', cyl(0.05, 0.05, (x, floor, z), (x, floor + base, z), 12))
        emit(node, f'{pre}_chrome', cyl(0.14, 0.12, (x, floor, z), (x, floor + 0.025, z), 16))
    put(box((0.4, 0.16, 0.1), (0, 0.1, 0), bevel=0.02), 'black')                            # runners
    put(box((0.46, 0.12, 0.48), (0, 0.24, 0.02), bevel=0.045, seg=3))                       # cushion
    for s in (-1, 1):
        put(box((0.08, 0.1, 0.44), (s * 0.22, 0.3, 0.02), bevel=0.035, seg=3))              # thigh bolsters
    back = rx(-0.2)
    put(xf(box((0.44, 0.6, 0.11), (0, 0.3, 0), bevel=0.045, seg=3), M=back, t=(0, 0.28, -0.2)))
    for s in (-1, 1):
        put(xf(box((0.085, 0.46, 0.15), (s * 0.215, 0.27, 0.035), bevel=0.035, seg=3), M=back, t=(0, 0.28, -0.2)))
    put(xf(box((0.17, 0.4, 0.02), (0, 0.33, 0.06), bevel=0.008), M=back, t=(0, 0.28, -0.2)), 'trim')            # centre stripe
    put(xf(box((0.25, 0.17, 0.1), (0, 0.72, -0.005), bevel=0.04, seg=3), M=back, t=(0, 0.28, -0.2)))            # head rest
    put(xf(cyl(0.012, 0.012, (0.06, 0.58, 0), (0.06, 0.66, 0), 6), M=back, t=(0, 0.28, -0.2)), 'chrome')
    put(xf(cyl(0.012, 0.012, (-0.06, 0.58, 0), (-0.06, 0.66, 0), 6), M=back, t=(0, 0.28, -0.2)), 'chrome')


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
        emit(node, f'{pre}_tube', on_col(xf(box((r - 0.02, 0.03, 0.014), (r * 0.58, 0, 0.012), bevel=0.005), M=rz(a))))
    return ax


def arch_band(zc, yc, r0, r1, a0=-0.08, a1=math.pi + 0.08, n=14):
    outer = [(zc + r1 * math.cos(a0 + (a1 - a0) * i / n), yc + r1 * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]
    inner = [(zc + r0 * math.cos(a1 - (a1 - a0) * i / n), yc + r0 * math.sin(a1 - (a1 - a0) * i / n)) for i in range(n + 1)]
    return outer + inner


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
            emit(B, 'car_spring', tube(helix(a, b, 0.058, 6.5, 10), 0.012, 6))
            emit(B, 'car_chrome', cyl(0.022, 0.022, a, b, 8))
            emit(B, 'car_black', cyl(0.036, 0.036, b, (b[0] - s * 0.012, b[1] - 0.16, b[2]), 10))
            emit(B, 'car_steel', tube([(s * 0.42, 0.47, z + (0.75 if z < 0 else -0.7)), (s * 0.62, R - 0.02, z)], 0.028, 8))      # trailing arm
    emit(B, 'car_steel', cyl(0.045, 0.045, (0.1, 0.46, ZR + 0.15), (0.1, 0.5, ZF - 0.15), 10))                                   # prop shaft
    emit(B, 'car_chrome', tube(fillet([(-0.3, 0.44, -0.2), (-0.3, 0.42, -1.6), (-0.52, 0.42, -1.85), (-0.52, 0.44, -2.06)], 0.1), 0.035, 10))  # exhaust

    # ---------------- tub: side walls with the door dip and the rear wheel arch
    th0 = math.asin((0.56 - R) / 0.56)
    arch = [(ZR + 0.56 * math.cos(math.pi - th0 - (math.pi - 2 * th0) * i / 12), R + 0.56 * math.sin(math.pi - th0 - (math.pi - 2 * th0) * i / 12)) for i in range(13)]
    side = [(0.62, 0.56), (0.62, 1.12), (0.5, 1.12), (0.42, 0.95), (-0.4, 0.95), (-0.52, 1.1), (-1.92, 1.1), (-1.92, 0.62), (-1.86, 0.56)] + arch
    for s in (-1, 1):
        emit(B, 'car_paint', plate(side, s * (HALF - 0.07), s * HALF, bevel=0.016), center=(0, 0.8, 0))
        emit(B, 'car_flare', plate(arch_band(ZR, R, 0.555, 0.605), s * (HALF - 0.02), s * (TRACK + 0.17), bevel=0.016))
        emit(B, 'car_flare', plate(arch_band(ZF, R, 0.555, 0.605), s * 0.52, s * (TRACK + 0.17), bevel=0.016))
        # inner rear wheel house
        emit(B, 'car_black', box_between((s * 0.46 - 0.02, 0.58, ZR - 0.5), (s * 0.46 + 0.2 * s, 0.98, ZR + 0.5), bevel=0.03))
        # racing stripe along the flank and a door handle
        stripe = [(0.6, 0.76), (0.6, 0.84), (-0.36, 0.84), (-0.5, 0.98), (-1.6, 0.98), (-1.52, 0.9), (-0.46, 0.9), (-0.3, 0.76)]
        emit(B, 'car_stripe', plate(stripe, s * (HALF + 0.001), s * (HALF + 0.006)), center=(0, 0.8, 0))
        emit(B, 'car_chrome', box((0.02, 0.03, 0.13), (s * (HALF + 0.012), 0.9, -0.28), bevel=0.008))
        emit(B, 'car_black', box((0.025, 0.07, 0.04), (s * (HALF + 0.01), 0.74, 0.36), bevel=0.006))       # hinges
        emit(B, 'car_black', box((0.025, 0.07, 0.04), (s * (HALF + 0.01), 0.88, 0.36), bevel=0.006))
        # rock slider with two brackets
        emit(B, 'car_tube', tube(fillet([(s * 0.7, 0.5, 0.74), (s * 0.84, 0.47, 0.6), (s * 0.84, 0.47, -0.56), (s * 0.7, 0.5, -0.7)], 0.08), 0.04, 10))
        emit(B, 'car_black', box((0.3, 0.02, 0.9), (s * 0.74, 0.515, 0.02), bevel=0.006))
    emit(B, 'car_paint', box_between((-HALF, 0.6, -1.92), (HALF, 1.1, -1.84), bevel=0.016))                # tailgate
    emit(B, 'car_paint', box_between((-HALF, 0.6, 0.48), (HALF, 1.12, 0.62), bevel=0.016))                 # firewall
    emit(B, 'car_black', box_between((-HALF + 0.06, 0.6, -1.86), (HALF - 0.06, 0.62, -0.62), bevel=0.0))   # bed liner
    emit(B, 'car_black', box_between((-HALF + 0.06, FLOOR - 0.02, -0.64), (HALF - 0.06, FLOOR, 0.5), bevel=0.0))
    emit(B, 'car_paint', box_between((-HALF + 0.06, 0.6, -0.66), (HALF - 0.06, 1.0, -0.58), bevel=0.02))   # bulkhead behind the seats
    emit(B, 'car_tube', box_between((-0.1, FLOOR, -0.5), (0.1, 0.76, 0.5), bevel=0.03))                     # tunnel

    # ---------------- bonnet, grille, lamps
    def nose(p):
        t = (p.z - 0.6) / 1.28
        return (p.x * (1 - 0.13 * t), 0.66 + (p.y - 0.66) * (1 - 0.17 * t) + 0.012 * math.sin(math.pi * min(1, max(0, t))), p.z)
    emit(B, 'car_paint', box_between((-0.62, 0.66, 0.6), (0.62, 1.12, 1.88), bevel=0.05, seg=3, fn=nose))
    emit(B, 'car_paint', box_between((-0.24, 1.08, 0.72), (0.24, 1.135, 1.66), bevel=0.03, seg=3, fn=lambda p: (p.x * (1 - 0.25 * (p.z - 0.72)), p.y - 0.085 * (p.z - 0.72) / 1.0, p.z)))   # power bulge
    for s in (-1, 1):
        for k in range(3):
            emit(B, 'car_black', box((0.16, 0.012, 0.035), (s * 0.4, 1.085 - 0.012 * k, 1.05 + 0.075 * k), bevel=0.004, M=rx(-0.07)))     # bonnet vents
        emit(B, 'car_black', box((0.03, 0.03, 0.07), (s * 0.6, 1.0, 1.25), bevel=0.008))                                                   # latch
    emit(B, 'car_black', box_between((-0.5, 0.67, 1.84), (0.5, 0.97, 1.905), bevel=0.02))                                                  # grille back
    for k in range(5):
        emit(B, 'car_chrome' if k in (0, 4) else 'car_tube', box((0.52, 0.022, 0.03), (0, 0.71 + 0.055 * k, 1.91), bevel=0.008))
    for s in (-1, 1):
        x = s * 0.4
        emit(B, 'car_black', cyl(0.125, 0.118, (x, 0.83, 1.86), (x, 0.83, 1.935), 24))
        emit(B, 'car_chrome', torus(0.112, 0.014, 28, 8, 'Z', at=(x, 0.83, 1.936)))
        emit(B, 'car_lamp', lathe([(0.105, 0.0), (0.085, 0.022), (0.045, 0.036), (0.0, 0.04)], 20, 'Z', at=(x, 0.83, 1.932)), recalc=False)
        emit(B, 'car_amber', box((0.07, 0.035, 0.03), (s * 0.57, 0.72, 1.865), bevel=0.01))
        # tail lamps and reflectors
        emit(B, 'car_black', box((0.13, 0.2, 0.03), (s * 0.57, 0.9, -1.925), bevel=0.012))
        emit(B, 'car_tail', box((0.1, 0.1, 0.03), (s * 0.57, 0.94, -1.94), bevel=0.012))
        emit(B, 'car_amber', box((0.1, 0.045, 0.03), (s * 0.57, 0.845, -1.94), bevel=0.01))
        # mirrors
        emit(B, 'car_tube', tube([(s * 0.68, 1.2, 0.55), (s * 0.84, 1.24, 0.55)], 0.014, 6))
        emit(B, 'car_black', box((0.15, 0.11, 0.05), (s * 0.9, 1.26, 0.55), bevel=0.02))
        emit(B, 'car_chrome', box((0.125, 0.085, 0.01), (s * 0.9, 1.26, 0.522), bevel=0.003))

    # ---------------- bumpers, bull bar, winch
    emit(B, 'car_tube', box_between((-0.92, 0.47, 1.93), (0.92, 0.64, 2.1), bevel=0.035, seg=3, fn=lambda p: (p.x, p.y, p.z - max(0, abs(p.x) - 0.5) * 0.3)))
    emit(B, 'car_tube', tube(fillet([(0.52, 0.62, 2.03), (0.5, 1.02, 2.1), (-0.5, 1.02, 2.1), (-0.52, 0.62, 2.03)], 0.14, 6), 0.036, 10))
    emit(B, 'car_tube', tube([(0.5, 0.86, 2.08), (-0.5, 0.86, 2.08)], 0.026, 8))
    emit(B, 'car_steel', cyl(0.07, 0.07, (-0.16, 0.71, 2.02), (0.16, 0.71, 2.02), 14))                    # winch drum
    emit(B, 'car_black', box((0.1, 0.17, 0.17), (0.22, 0.71, 2.02), bevel=0.02))
    emit(B, 'car_black', box((0.06, 0.17, 0.17), (-0.2, 0.71, 2.02), bevel=0.02))
    emit(B, 'car_red', torus(0.03, 0.01, 12, 6, 'X', at=(0, 0.6, 2.13)))
    for s in (-1, 1):
        emit(B, 'car_black', cyl(0.075, 0.07, (s * 0.3, 1.1, 2.07), (s * 0.3, 1.1, 2.15), 18))             # spot lamps on the bar
        emit(B, 'car_lamp', lathe([(0.064, 0.0), (0.04, 0.014), (0.0, 0.018)], 16, 'Z', at=(s * 0.3, 1.1, 2.15)), recalc=False)
        emit(B, 'car_red', box((0.035, 0.07, 0.1), (s * 0.66, 0.5, 2.12), bevel=0.012))                    # recovery points
    emit(B, 'car_tube', box_between((-0.9, 0.47, -2.08), (0.9, 0.62, -1.93), bevel=0.035, seg=3, fn=lambda p: (p.x, p.y, p.z + max(0, abs(p.x) - 0.55) * 0.25)))
    emit(B, 'car_steel', box((0.08, 0.07, 0.16), (0, 0.44, -2.06), bevel=0.012))                           # tow hitch
    emit(B, 'car_chrome', sphere(0.032, (0, 0.5, -2.12), 10))
    emit(B, 'car_plate', box((0.3, 0.1, 0.012), (0.36, 0.72, -1.927), bevel=0.004))

    # ---------------- spare wheel, jerry can
    emit(B, 'car_black', box((0.2, 0.2, 0.1), (-0.08, 0.98, -1.96), bevel=0.02))
    copy_parts('car_wheel', B, M=ry(math.pi / 2), t=(-0.08, 0.98, -2.13))
    emit(B, 'car_red', box((0.17, 0.4, 0.3), (0.5, 0.86, -2.02), bevel=0.035, seg=3))
    emit(B, 'car_black', cyl(0.03, 0.03, (0.5, 1.06, -1.96), (0.5, 1.1, -1.96), 8))
    emit(B, 'car_black', box((0.19, 0.035, 0.32), (0.5, 0.86, -2.02), bevel=0.005))

    # ---------------- windscreen, cage, light bar
    lean = 0.21
    ws = rx(-lean)

    def W(x, y):          # a point on the windscreen plane: x across, y up along the glass
        return (x, 1.12 + y * math.cos(lean), 0.56 - y * math.sin(lean))
    frame = fillet([W(0.64, 0.0), W(0.64, 0.66), W(-0.64, 0.66), W(-0.64, 0.0)], 0.1, 6)
    emit(B, 'car_tube', tube(frame, 0.034, 10))
    emit(B, 'car_tube', tube([W(0.64, 0.01), W(-0.64, 0.01)], 0.03, 8))
    emit(B, 'car_glass', xf(box((1.24, 0.64, 0.012), (0, 0.33, 0)), M=ws, t=(0, 1.12, 0.56)))
    for s in (-1, 1):
        emit(B, 'car_black', tube([W(s * 0.2 + 0.25, 0.03), W(s * 0.2 - 0.12, 0.3)], 0.008, 5))           # wipers
    top = W(0.64, 0.66)
    hoop = lambda z, y, foot: fillet([(0.66, foot, z), (0.64, y, z), (-0.64, y, z), (-0.66, foot, z)], 0.16, 6)   # noqa: E731
    emit(B, 'car_tube', tube(hoop(-0.56, 1.82, 1.08), 0.036, 10))
    emit(B, 'car_tube', tube(hoop(-1.78, 1.72, 1.08), 0.036, 10))
    for s in (-1, 1):
        emit(B, 'car_tube', tube(fillet([(s * 0.64, top[1], top[2]), (s * 0.64, 1.82, -0.5), (s * 0.64, 1.75, -1.7)], 0.12, 5), 0.034, 10))
        emit(B, 'car_tube', tube([(s * 0.65, 1.62, -0.6), (s * 0.67, 1.1, -1.25)], 0.028, 8))
        emit(B, 'car_black', box((0.07, 0.24, 0.1), (s * 0.64, 1.55, -0.6), bevel=0.02))                   # belt reel / padding
    emit(B, 'car_tube', tube([(0.64, 1.8, -1.1), (-0.64, 1.8, -1.1)], 0.03, 8))
    emit(B, 'car_tube', tube([(0.6, 1.76, -0.58), (-0.6, 1.4, -0.58)], 0.022, 8))                          # harness bar, diagonal
    emit(B, 'car_black', box((1.1, 0.075, 0.07), (0, top[1] + 0.09, top[2] + 0.02), bevel=0.02))           # light bar
    for k in range(6):
        emit(B, 'car_lamp', box((0.13, 0.05, 0.02), (-0.425 + 0.17 * k, top[1] + 0.09, top[2] + 0.06), bevel=0.008))
    # snorkel up the right-hand screen pillar
    emit(B, 'car_black', tube(fillet([(-0.63, 1.0, 1.0), (-0.72, 1.06, 0.9), (-0.74, 1.14, 0.6), W(-0.72, 0.7)], 0.07, 5), 0.045, 10))
    emit(B, 'car_black', xf(box((0.12, 0.14, 0.16), bevel=0.035, seg=3), t=(W(-0.72, 0.74)[0], W(-0.72, 0.74)[1], W(-0.72, 0.74)[2] + 0.03)))

    # ---------------- roof rack with a surfboard
    for z in (-0.72, -1.5):
        emit(B, 'car_tube', box((1.42, 0.035, 0.05), (0, 1.86 if z > -1 else 1.79, z), bevel=0.012))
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
    seat(B, SEAT_X, SEAT_Z, FLOOR)
    seat(B, -SEAT_X, SEAT_Z, FLOOR)
    emit(B, 'car_black', box_between((-0.66, 0.92, 0.36), (0.66, 1.14, 0.5), bevel=0.04, seg=3))           # dashboard
    emit(B, 'car_black', xf(cyl(0.13, 0.13, (0, 0, -0.06), (0, 0, 0.06), 20), s=(1, 0.6, 1), t=(SEAT_X, 1.13, 0.4)))      # instrument hood
    for k in (-1, 1):
        emit(B, 'car_screen', cyl(0.042, 0.042, (SEAT_X + k * 0.055, 1.1, 0.352), (SEAT_X + k * 0.055, 1.1, 0.358), 14))
        emit(B, 'car_chrome', torus(0.044, 0.005, 16, 5, 'Z', at=(SEAT_X + k * 0.055, 1.1, 0.357)))
    emit(B, 'car_tube', box((0.24, 0.15, 0.02), (0, 1.03, 0.352), bevel=0.01))
    emit(B, 'car_screen', box((0.21, 0.12, 0.008), (0, 1.03, 0.343)))
    emit(B, 'car_tube', tube(fillet([(-0.5, 1.0, 0.36), (-0.5, 1.0, 0.3), (-0.2, 1.0, 0.3), (-0.2, 1.0, 0.36)], 0.03, 4), 0.012, 6))    # grab handle
    emit(B, 'car_chrome', cyl(0.012, 0.012, (0.02, 0.74, 0.12), (0.03, 0.98, 0.16), 8))                    # gear lever
    emit(B, 'car_black', sphere(0.035, (0.03, 1.0, 0.165), 12))
    emit(B, 'car_black', tube([(-0.05, 0.76, -0.1), (-0.05, 0.83, 0.06)], 0.014, 6))                       # handbrake
    for k, x in enumerate((0.22, 0.34, 0.46)):
        emit(B, 'car_steel', box((0.07, 0.1, 0.02), (x, 0.7, 0.44), bevel=0.006, M=rx(0.5)))               # pedals
    col_a, col_b = (SEAT_X, 0.96, 0.5), (SEAT_X, 1.07, 0.3)
    emit(B, 'car_black', cyl(0.028, 0.028, col_a, col_b, 10))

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
