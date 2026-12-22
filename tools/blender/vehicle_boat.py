"""The speedboat: a deep-V sports runabout with a teak deck, wrap-round screen, tower and twin outboards."""
import math

import numpy as np
from vehicle_car import seat, steering_wheel
from vkit import (PIVOT, SHARP, box, box_between, cyl, define, emit, fillet, lathe, loft, loft_mats, pchip, plate, rx, ry, rz, sphere,
                  torus, tube, xf)

FLOOR = 0.16
SEAT_X, SEAT_Z = 0.46, 0.05
COCK_F, COCK_R = 1.15, -2.15          # the cockpit runs between these
STERN, BOW = -3.0, 3.45
MOTOR_X = 0.37

KEYS = [  # z, gunwale half beam, gunwale height, chine half beam, chine height, keel height
    (-3.0, 1.06, 0.72, 0.98, -0.06, -0.33), (-1.5, 1.13, 0.74, 1.04, -0.05, -0.37), (0.0, 1.13, 0.78, 1.02, -0.02, -0.38),
    (1.5, 1.0, 0.85, 0.82, 0.08, -0.33), (2.5, 0.68, 0.93, 0.46, 0.27, -0.18), (3.1, 0.3, 0.99, 0.15, 0.52, 0.18), (3.45, 0.012, 1.03, 0.006, 0.8, 0.6),
]


def palette():
    define('boat_hull', '#f7f6f1', metal=0.0, rough=0.28)
    define('boat_white', '#efede6', metal=0.0, rough=0.4)
    define('boat_paint', '#0d6d86', metal=0.15, rough=0.3)        # bottom and accents, recoloured per boat
    define('boat_stripe', '#ff7a1a', metal=0.1, rough=0.35)
    define('boat_black', '#1c1e21', metal=0.1, rough=0.58)
    define('boat_tube', '#2a2d31', metal=0.6, rough=0.35)
    define('boat_cowl', '#141518', metal=0.3, rough=0.25)
    define('boat_chrome', '#dfe3e8', metal=1.0, rough=0.12)
    define('boat_steel', '#8a9097', metal=0.9, rough=0.35)
    define('boat_teak', '#b8824f', metal=0.0, rough=0.7)
    define('boat_glass', '#16303a', metal=0.0, rough=0.04, alpha=0.32)
    define('boat_seat', '#f3efe6', metal=0.0, rough=0.6)
    define('boat_trim', '#0d6d86', metal=0.0, rough=0.6)
    define('boat_lamp', '#fff3d6', emit=2.0)
    define('boat_navr', '#ff2a1a', emit=1.6)
    define('boat_navg', '#22e06a', emit=1.6)
    define('boat_screen', '#3fd6e0', emit=0.9)


def sec(z):
    return pchip([k[0] for k in KEYS], [k[1:] for k in KEYS], z)[0]


def inner(z):
    """Inner edge of the gunwale: (x, y)."""
    gx, gy, *_ = sec(z)
    return max(0.0, gx - 0.11), gy + 0.02


def motor(side):
    s = 1 if side == 'l' else -1
    Mn, Pn = f'boat_motor_{side}', f'boat_prop_{side}'
    SHARP[Mn] = 40
    x = s * MOTOR_X
    PIVOT[Mn] = (x, 0.62, -3.04)
    PIVOT[Pn] = (x, -0.3, -3.66)
    emit(Mn, 'boat_black', box((0.2, 0.34, 0.14), (x, 0.56, -3.07), bevel=0.03))                                   # clamp bracket
    emit(Mn, 'boat_steel', cyl(0.03, 0.03, (x, 0.34, -3.12), (x, 0.8, -3.12), 10))                                 # swivel pin

    def cowl(p):
        t = (p.y - 0.78) / 0.46
        return (x + (p.x - x) * (1 - 0.18 * t), p.y + 0.05 * (p.z + 3.38) * t, p.z + 0.06 * t)
    emit(Mn, 'boat_cowl', box_between((x - 0.19, 0.78, -3.72), (x + 0.19, 1.24, -3.12), bevel=0.085, seg=4, fn=cowl))
    emit(Mn, 'boat_stripe', box_between((x - 0.196, 0.9, -3.7), (x + 0.196, 0.935, -3.14), bevel=0.012))
    emit(Mn, 'boat_chrome', box_between((x - 0.198, 0.86, -3.6), (x + 0.198, 0.885, -3.24), bevel=0.01))
    emit(Mn, 'boat_black', box_between((x - 0.17, 0.7, -3.68), (x + 0.17, 0.8, -3.16), bevel=0.03))                 # tray under the cowl
    emit(Mn, 'boat_black', box_between((x - 0.07, -0.1, -3.52), (x + 0.07, 0.74, -3.26), bevel=0.03, seg=3,
                                       fn=lambda p: (x + (p.x - x) * (0.75 + 0.25 * (p.y + 0.1) / 0.84), p.y, p.z)))     # leg
    emit(Mn, 'boat_black', plate([(-0.24, -3.2), (0.24, -3.2), (0.2, -3.74), (0.0, -3.8), (-0.2, -3.74)], -0.1, -0.08, bevel=0.008, plane='xz'))
    emit(Mn, 'boat_black', lathe([(0.0, -3.14), (0.04, -3.17), (0.068, -3.26), (0.07, -3.5), (0.062, -3.6)], 14, 'Z', at=(x, -0.3, 0)), recalc=False)   # gear case
    emit(Mn, 'boat_black', plate([(-3.24, -0.34), (-3.56, -0.34), (-3.5, -0.56), (-3.4, -0.58)], x - 0.012, x + 0.012, bevel=0.008))   # skeg
    emit(Mn, 'boat_black', box((0.03, 0.08, 0.03), (x, 1.0, -3.07), bevel=0.01))
    # propeller
    emit(Pn, 'boat_steel', lathe([(0.058, -3.6), (0.05, -3.72), (0.02, -3.78), (0.0, -3.785)], 12, 'Z', at=(x, -0.3, 0)), recalc=True)
    for k in range(3):
        b = box((0.02, 0.15, 0.1), (0, 0.11, 0), bevel=0.008, fn=lambda p: (p.x, p.y, p.z * (0.7 + (p.y + 0.075) * 4.5)))
        xf(b, M=ry(0.75), t=(0, 0.0, 0))
        xf(b, M=rz(math.tau * k / 3), t=(x, -0.3, -3.67))
        emit(Pn, 'boat_steel', b)


def build_boat():
    palette()
    B = 'boat_body'
    SHARP[B] = 38

    # ---------------- hull skin: gunwale, rub rail, topsides, boot stripe, bottom
    zs = list(np.linspace(STERN, 3.0, 32)) + [3.12, 3.22, 3.32, 3.4, BOW]
    rings = []
    for z in zs:
        gx, gy, cx, cy, ky = sec(z)
        ix, iy = inner(z)
        st = (cx + (gx - cx) * 0.2, cy + (gy - cy) * 0.2)
        half = [(ix, iy), (gx, gy), (gx - 0.004, gy - 0.075), st, (cx, cy)]
        rings.append([(a, b, z) for a, b in half] + [(0.0, ky, z)] + [(-a, b, z) for a, b in half[::-1]])
    band = ['boat_hull', 'boat_black', 'boat_hull', 'boat_stripe', 'boat_paint', 'boat_paint', 'boat_stripe', 'boat_hull', 'boat_black', 'boat_hull']
    bm, names = loft_mats(rings, lambda i, j: band[j], closed=False)
    emit(B, names, bm, center=(0, 0.4, 0), recalc=True)
    tr = rings[0]
    emit(B, 'boat_hull', loft([tr[1:-1], [(0.0, 0.3, STERN)] * (len(tr) - 2)], cap0=False, cap1=False), center=(0, 0.3, 0))      # transom
    emit(B, 'boat_paint', plate([(-0.5, 0.36), (0.5, 0.36), (0.62, 0.5), (-0.62, 0.5)], STERN - 0.006, STERN - 0.001, plane='xy'))

    # ---------------- decks
    def deck(z0, z1, mat, n=16, crown=0.05, across=10):
        rr = []
        for z in np.linspace(z0, z1, n):
            ix, iy = inner(z)
            rr.append([(ix * (1 - 2 * k / across), iy + crown * ix * (1 - (1 - 2 * k / across) ** 2), z) for k in range(across + 1)])
        emit(B, mat, loft(rr, closed=False), center=(0, -5, 0))
    deck(COCK_F, 3.42, 'boat_teak', 20)
    deck(STERN, COCK_R, 'boat_white', 6, crown=0.0)
    # cockpit: side liners, floor, bulkheads
    cz = np.linspace(COCK_R, COCK_F, 14)
    for s in (-1, 1):
        rr = []
        for z in cz:
            ix, iy = inner(z)
            rr.append([(s * ix, iy, z), (s * (ix - 0.02), iy - 0.03, z), (s * (ix - 0.05), FLOOR + 0.1, z), (s * (ix - 0.13), FLOOR, z)])
        emit(B, 'boat_white', loft(rr, closed=False), center=(s * 3, 0.5, 0))
    fl = []
    for z in cz:
        ix, _ = inner(z)
        fl.append([((ix - 0.13) * (1 - 2 * k / 6), FLOOR, z) for k in range(7)])
    emit(B, 'boat_teak', loft(fl, closed=False), center=(0, -5, 0))
    for z, face in ((COCK_F, -1), (COCK_R, 1)):
        ix, iy = inner(z)
        emit(B, 'boat_white', loft([[(ix * (1 - 2 * k / 8), iy + (0.05 * ix * (1 - (1 - 2 * k / 8) ** 2) if z > 0 else 0), z) for k in range(9)],
                                    [((ix - 0.13) * (1 - 2 * k / 8), FLOOR, z) for k in range(9)]], closed=False), center=(0, 0.5, z - face * 3))
    emit(B, 'boat_white', box_between((-0.5, 0.74, -2.9), (0.5, 0.79, -2.25), bevel=0.02))                           # engine hatch
    emit(B, 'boat_seat', box_between((-0.86, 0.76, -2.92), (0.86, 0.87, -2.22), bevel=0.05, seg=3))                  # sun pad
    for x in (-0.29, 0.29):
        emit(B, 'boat_trim', box_between((x - 0.012, 0.865, -2.9), (x + 0.012, 0.875, -2.24)))
    emit(B, 'boat_white', box_between((-0.3, 0.9, 2.0), (0.3, 0.94, 2.55), bevel=0.02, fn=lambda p: (p.x * (1 - (p.z - 2.0) * 0.5), p.y + (2.3 - p.z) * 0.03, p.z)))   # fore hatch
    emit(B, 'boat_chrome', box((0.1, 0.02, 0.03), (0, 0.93, 2.02), bevel=0.008))
    # swim platform and ladder
    emit(B, 'boat_hull', box_between((-0.98, 0.02, -3.6), (0.98, 0.12, -2.98), bevel=0.04, seg=3, fn=lambda p: (p.x * (1 - max(0, -3.2 - p.z) * 0.35), p.y, p.z)))
    emit(B, 'boat_teak', box_between((-0.9, 0.118, -3.54), (-0.62, 0.128, -3.02)))
    emit(B, 'boat_teak', box_between((0.62, 0.118, -3.54), (0.9, 0.128, -3.02)))
    emit(B, 'boat_chrome', tube(fillet([(0.84, 0.13, -3.5), (0.84, 0.5, -3.5), (0.84, 0.5, -3.1), (0.84, 0.13, -3.1)], 0.1), 0.016, 8))

    # ---------------- rails, cleats, lights
    for s in (-1, 1):
        pts = []
        for z in np.linspace(0.6, 3.25, 16):
            ix, iy = inner(z)
            pts.append((s * (ix + 0.04), iy + 0.27 + 0.02 * (z - 0.6), z))
        ix0, iy0 = inner(0.45)
        rail = [(s * (ix0 + 0.04), iy0 + 0.02, 0.4)] + pts + [(0, inner(3.3)[1] + 0.34, 3.38)]
        emit(B, 'boat_chrome', tube(fillet(rail[:2] + [rail[2]], 0.12, 4)[:-1] + rail[2:], 0.017, 8, cap=True))
        for z in (1.2, 1.9, 2.55, 3.05):
            ix, iy = inner(z)
            emit(B, 'boat_chrome', cyl(0.013, 0.013, (s * (ix + 0.04), iy, z), (s * (ix + 0.04), iy + 0.27 + 0.02 * (z - 0.6), z), 6))
        for z in (2.75, -2.6):
            ix, iy = inner(z)
            c = (s * (ix + 0.05), iy + 0.03, z)
            emit(B, 'boat_chrome', box((0.035, 0.02, 0.16), (c[0], c[1] + 0.035, c[2]), bevel=0.008))
            emit(B, 'boat_chrome', cyl(0.012, 0.012, (c[0], c[1] - 0.02, c[2] - 0.035), (c[0], c[1] + 0.03, c[2] - 0.035), 6))
            emit(B, 'boat_chrome', cyl(0.012, 0.012, (c[0], c[1] - 0.02, c[2] + 0.035), (c[0], c[1] + 0.03, c[2] + 0.035), 6))
        ix, iy = inner(2.95)
        emit(B, 'boat_navr' if s > 0 else 'boat_navg', box((0.05, 0.035, 0.09), (s * (ix - 0.02), iy + 0.03, 2.95), bevel=0.012))
        # speed stripe on the topsides
        pts = []
        for z in np.linspace(-2.6, 2.2, 14):
            gx, gy, cx, cy, ky = sec(z)
            pts.append((z, gx, gy, cx, cy))
        top = [(s * (cx + (gx - cx) * 0.62 + 0.012), cy + (gy - cy) * (0.62 + 0.1 * (z + 2.6) / 4.8), z) for z, gx, gy, cx, cy in pts]
        bot = [(s * (cx + (gx - cx) * 0.5 + 0.012), cy + (gy - cy) * (0.5 + 0.2 * (z + 2.6) / 4.8), z) for z, gx, gy, cx, cy in pts]
        emit(B, 'boat_paint', loft([top, bot], closed=False), center=(0, 0.4, 0))

    # ---------------- wrap-round screen
    cols = 15
    bot, top = [], []
    for k in range(cols):
        u = -1 + 2 * k / (cols - 1)
        zb = 1.38 - 0.82 * abs(u) ** 2.2
        ixb, iyb = inner(zb)
        xb = min(0.93 * math.sin(u * math.pi / 2), ixb + 0.02) if u >= 0 else max(0.93 * math.sin(u * math.pi / 2), -ixb - 0.02)
        yb = iyb + 0.05 * (1 - abs(u)) + 0.01
        h = 0.46 - 0.2 * abs(u) ** 2.5
        bot.append((xb, yb, zb))
        top.append((xb * 0.86, yb + h, zb - 0.34 - 0.06 * (1 - abs(u))))
    emit(B, 'boat_glass', loft([bot, top], closed=False), center=(0, 1.0, -2.0))
    emit(B, 'boat_chrome', tube(top, 0.016, 8))
    emit(B, 'boat_black', tube(bot, 0.02, 8))
    for k in (0, cols - 1, 4, cols - 5):
        emit(B, 'boat_chrome', tube([bot[k], top[k]], 0.014, 8))

    # ---------------- helm, seats
    emit(B, 'boat_white', box_between((-0.92, FLOOR, 0.72), (0.92, 0.78, 1.16), bevel=0.05, seg=3, fn=lambda p: (p.x, p.y, p.z + (0.78 - p.y) * 0.18)))
    emit(B, 'boat_black', box_between((-0.9, 0.775, 0.68), (0.9, 0.8, 1.14), bevel=0.01))
    hx = -SEAT_X
    emit(B, 'boat_black', xf(box((0.52, 0.2, 0.1), bevel=0.04, seg=3), M=rx(-0.5), t=(hx, 0.84, 0.74)))               # instrument pod
    for k in (-1, 0, 1):
        c = (hx + k * 0.15, 0.845, 0.688)
        emit(B, 'boat_screen', xf(cyl(0.05, 0.05, (0, 0, -0.004), (0, 0, 0.004), 16), M=rx(-0.5 + math.pi), t=c))
        emit(B, 'boat_chrome', xf(torus(0.052, 0.006, 18, 5, 'Z'), M=rx(-0.5), t=c))
    emit(B, 'boat_screen', xf(box((0.26, 0.16, 0.008)), M=rx(-0.5), t=(SEAT_X, 0.83, 0.71)))                           # chart plotter
    emit(B, 'boat_black', xf(box((0.3, 0.2, 0.03), bevel=0.01), M=rx(-0.5), t=(SEAT_X, 0.83, 0.72)))
    col = (hx, 0.66, 0.5)
    emit(B, 'boat_black', cyl(0.03, 0.03, (hx, 0.56, 0.72), col, 10))
    ax = steering_wheel('boat_steer', col, (0.0, 0.1, -0.22), 'boat', r=0.18)
    emit(B, 'boat_black', box((0.1, 0.06, 0.2), (hx - 0.36, 0.72, 0.4), bevel=0.02))                                   # throttle box
    for d in (-0.025, 0.025):
        emit(B, 'boat_chrome', tube([(hx - 0.36 + d, 0.74, 0.4), (hx - 0.36 + d, 0.9, 0.46)], 0.011, 6))
        emit(B, 'boat_black', sphere(0.024, (hx - 0.36 + d, 0.91, 0.465), 10))
    seat(B, SEAT_X, SEAT_Z, FLOOR, 'boat', base=0.16)
    seat(B, -SEAT_X, SEAT_Z, FLOOR, 'boat', base=0.16)
    # rear lounge
    emit(B, 'boat_white', box_between((-0.92, FLOOR, -2.14), (0.92, 0.42, -1.62), bevel=0.03))
    emit(B, 'boat_seat', box_between((-0.9, 0.4, -2.12), (0.9, 0.52, -1.6), bevel=0.05, seg=3))
    emit(B, 'boat_seat', xf(box((1.8, 0.36, 0.12), (0, 0.18, 0), bevel=0.05, seg=3), M=rx(-0.18), t=(0, 0.5, -2.1)))
    for x in (-0.3, 0.3):
        emit(B, 'boat_trim', box_between((x - 0.012, 0.515, -2.1), (x + 0.012, 0.525, -1.62)))
    emit(B, 'boat_chrome', torus(0.045, 0.012, 14, 6, 'Y', at=(0.6, FLOOR + 0.3, -1.6)))                               # cup holder ring, decoration

    # ---------------- tower
    for s in (-1, 1):
        f = inner(0.15)
        r = inner(-1.0)
        peak = (s * 0.82, 1.98, -0.75)
        emit(B, 'boat_tube', tube(fillet([(s * (f[0] + 0.03), f[1], 0.15), (s * 0.9, 1.75, -0.45), peak], 0.3, 6), 0.036, 10))
        emit(B, 'boat_tube', tube(fillet([(s * (r[0] + 0.03), r[1], -1.0), (s * 0.9, 1.7, -0.95), peak], 0.25, 6), 0.036, 10))
        emit(B, 'boat_tube', tube([(s * 0.96, 1.3, -0.08), (s * 0.98, 1.25, -0.98)], 0.022, 8))
        emit(B, 'boat_black', cyl(0.09, 0.075, (s * 0.7, 1.84, -0.7), (s * 0.7, 1.84, -0.52), 14))                  # speakers
        emit(B, 'boat_chrome', torus(0.08, 0.008, 16, 5, 'Z', at=(s * 0.7, 1.84, -0.52)))
    emit(B, 'boat_tube', tube(fillet([(-0.82, 1.98, -0.75), (-0.6, 2.04, -0.78), (0.6, 2.04, -0.78), (0.82, 1.98, -0.75)], 0.15, 5), 0.036, 10))
    emit(B, 'boat_black', box((0.9, 0.03, 0.36), (0, 2.07, -0.8), bevel=0.012))                                     # board rack plate
    emit(B, 'boat_lamp', sphere(0.04, (0, 2.13, -0.8), 10))
    emit(B, 'boat_chrome', cyl(0.012, 0.012, (0, 2.06, -0.8), (0, 2.1, -0.8), 6))
    for x in (-0.3, 0.3):
        emit(B, 'boat_lamp', box((0.14, 0.05, 0.03), (x, 2.02, -0.6), bevel=0.01))

    motor('l')
    motor('r')
    return {
        'seat': [-SEAT_X, FLOOR + 0.06, SEAT_Z], 'passenger': [SEAT_X, FLOOR + 0.06, SEAT_Z],
        'steer': list(col), 'steerAxis': [0.0, ax[1], ax[2]],
        'motors': [[MOTOR_X, 0.62, -3.04], [-MOTOR_X, 0.62, -3.04]], 'props': [[MOTOR_X, -0.3, -3.66], [-MOTOR_X, -0.3, -3.66]],
        'lamps': [[0.3, 2.02, -0.55], [-0.3, 2.02, -0.55]],
        'half': [1.15, 3.6], 'height': 2.15, 'floor': FLOOR,
    }
