"""The helicopter: a light four-seater with a bubble canopy, skids, a three-blade rotor and a tail rotor."""
import math

import numpy as np
from vehicle_car import seat
from vkit import (PIVOT, SHARP, box, box_between, cyl, define, emit, fillet, lathe, loft, loft_mats, pchip, plate, rx, ry, rz, sphere,
                  superellipse, torus, tube, xf)

N = 32                      # points round the fuselage: 0 = left side, 8 = top, 16 = right side, 24 = belly
FLOOR = 0.8
SEAT_X, SEAT_Z = 0.36, 0.7
MAST = (0.0, 2.62, -0.05)
TAIL = (0.2, 1.9, -5.22)

KEYS = [  # z, centre height, half width, height above, height below, squareness
    (2.32, 0.94, 0.02, 0.02, 0.02, 2.0), (2.24, 0.95, 0.17, 0.15, 0.14, 2.0), (2.0, 1.0, 0.38, 0.36, 0.3, 2.1),
    (1.5, 1.1, 0.63, 0.6, 0.43, 2.3), (0.9, 1.18, 0.77, 0.76, 0.5, 2.5), (0.2, 1.22, 0.81, 0.82, 0.54, 2.6),
    (-0.5, 1.26, 0.79, 0.8, 0.54, 2.6), (-1.1, 1.36, 0.64, 0.66, 0.5, 2.4), (-1.7, 1.52, 0.4, 0.42, 0.36, 2.2),
    (-2.3, 1.63, 0.22, 0.24, 0.22, 2.0), (-3.5, 1.72, 0.15, 0.16, 0.15, 2.0), (-5.0, 1.82, 0.1, 0.11, 0.1, 2.0), (-5.38, 1.84, 0.05, 0.06, 0.05, 2.0),
]


def palette():
    define('heli_paint', '#f7f5ef', metal=0.1, rough=0.3)         # upper body, recoloured per aircraft
    define('heli_paint2', '#0f7f8c', metal=0.2, rough=0.3)        # belly and fin
    define('heli_stripe', '#ff7a1a', metal=0.1, rough=0.35)
    define('heli_black', '#1c1e21', metal=0.1, rough=0.58)
    define('heli_tube', '#2a2d31', metal=0.6, rough=0.35)
    define('heli_chrome', '#dfe3e8', metal=1.0, rough=0.12)
    define('heli_steel', '#7d838a', metal=0.9, rough=0.4)
    define('heli_glass', '#16303a', metal=0.0, rough=0.04, alpha=0.3)
    define('heli_interior', '#3a3d42', metal=0.0, rough=0.8)
    define('heli_seat', '#c8a172', metal=0.0, rough=0.65)
    define('heli_trim', '#0f7f8c', metal=0.0, rough=0.6)
    define('heli_blade', '#2b2e33', metal=0.3, rough=0.45)
    define('heli_tip', '#ffc21a', metal=0.1, rough=0.45)
    define('heli_lamp', '#fff3d6', emit=2.2)
    define('heli_navr', '#ff2a1a', emit=1.6)
    define('heli_navg', '#22e06a', emit=1.6)
    define('heli_strobe', '#ffffff', emit=2.0)
    define('heli_screen', '#3fd6e0', emit=0.9)


ASC = sorted(KEYS)


def section(z):
    return pchip([k[0] for k in ASC], [k[1:] for k in ASC], z)[0]


def ring_at(z, shrink=1.0, n=N):
    cy, w, hu, hd, e = section(z)
    return superellipse(w * shrink, hu * shrink, hd * shrink, n, e, cy, z)


def blade(length, root, chord0, chord1, thick, droop, n=18, twist=0.1):
    """A rotor blade along +X in the XZ plane, leading edge towards +Z."""
    rings = []
    for i in range(n + 1):
        t = i / n
        r = root + (length - root) * t
        c = chord0 + (chord1 - chord0) * t
        if t > 0.97:
            c *= 1 - (t - 0.97) / 0.03 * 0.45
        y0 = -droop * t * t
        a_tw = twist * (1 - t)
        ring = []
        for j in range(10):
            a = math.tau * j / 10
            zz = c * 0.5 * math.cos(a) - c * 0.12
            yy = thick * 0.5 * math.sin(a) * (0.6 + 0.4 * math.cos(a))          # thicker towards the leading edge
            ring.append((r, y0 + yy * math.cos(a_tw) + zz * math.sin(a_tw), zz * math.cos(a_tw) - yy * math.sin(a_tw)))
        rings.append(ring)
    return rings


def build_heli():
    palette()
    B = 'heli_body'
    SHARP[B] = 40

    # ---------------- fuselage: one skin, split into lacquer, belly colour, stripe and glass
    marks = [2.05, 0.56, 0.46, -0.46, -0.56, -0.98]
    zs = sorted(set([round(z, 3) for z in np.linspace(2.32, -5.38, 58)] + marks), reverse=True)
    rings = [ring_at(z) for z in zs]

    def pick(i, j):
        z = (zs[i] + zs[i + 1]) / 2
        if 0.56 < z < 2.05 and (j >= 31 or j <= 16):
            return 'heli_glass'
        if -0.46 < z < 0.46 and (1 <= j <= 5 or 10 <= j <= 14):
            return 'heli_glass'
        if -0.98 < z < -0.56 and (2 <= j <= 4 or 11 <= j <= 13):
            return 'heli_glass'
        if 18 <= j <= 29:
            return 'heli_paint2'
        if j in (17, 30):
            return 'heli_stripe'
        return 'heli_paint'
    bm, names = loft_mats(rings, pick)
    emit(B, names, bm, recalc=False, flip=True)
    emit(B, 'heli_paint', loft([ring_at(-5.38), [(0, 1.84, -5.42)] * N], cap0=False, cap1=False), center=(0, 1.84, -5.0))
    emit(B, 'heli_paint', loft([ring_at(2.32), [(0, 0.94, 2.335)] * N], cap0=False, cap1=False), center=(0, 0.94, 2.0))
    # inside of the cabin: the same skin a little smaller, seen from within
    cab = [z for z in zs if -1.2 <= z <= 2.1]
    inner = [ring_at(z, 0.975) for z in cab]

    def pick_in(i, j):
        z = (cab[i] + cab[i + 1]) / 2
        if 0.56 < z < 2.05 and (j >= 31 or j <= 16):
            return None
        if -0.46 < z < 0.46 and (1 <= j <= 5 or 10 <= j <= 14):
            return None
        if -0.98 < z < -0.56 and (2 <= j <= 4 or 11 <= j <= 13):
            return None
        return 'heli_interior'
    bm, names = loft_mats(inner, pick_in)
    emit(B, names, bm, recalc=False)
    emit(B, 'heli_interior', loft([ring_at(-1.15, 0.97), [(0, 1.37, -1.15)] * N], cap0=False, cap1=False), center=(0, 1.3, -3.0))      # rear bulkhead
    emit(B, 'heli_interior', box_between((-0.6, FLOOR - 0.04, -1.1), (0.6, FLOOR, 1.6), bevel=0.0,
                                         fn=lambda p: (p.x * (1 - max(0, p.z - 0.8) * 0.5), p.y, p.z)))                            # floor
    # window frames: dark gaskets round the glass
    for z in (2.05, 0.51, -0.51):
        cy, w, hu, hd, e = section(z)
        pts = [superellipse(w * 1.004, hu * 1.004, hd * 1.004, N, e, cy, z)[j % N] for j in range(31, 31 + 19)]
        emit(B, 'heli_black', tube(pts, 0.022 if z != 0.51 else 0.034, 6))
    for z0, z1, j in ((0.56, 2.05, 31), (0.56, 2.05, 17), (-0.46, 0.46, 1), (-0.46, 0.46, 6), (-0.46, 0.46, 10), (-0.46, 0.46, 15)):
        pts = [ring_at(z, 1.004)[j % N] for z in np.linspace(z0, z1, 12)]
        emit(B, 'heli_black', tube(pts, 0.018, 6))
    emit(B, 'heli_black', tube([ring_at(z, 1.004)[8] for z in np.linspace(0.5, 1.5, 8)], 0.03, 6))            # roof spine between the two screens

    # ---------------- engine cowl, mast, exhaust
    ck = [(0.62, 1.99, 0.04, 0.03, 0.01), (0.35, 2.0, 0.27, 0.15, 0.1), (-0.3, 2.01, 0.38, 0.26, 0.14), (-1.0, 1.9, 0.36, 0.27, 0.2),
          (-1.6, 1.8, 0.25, 0.2, 0.16), (-2.15, 1.72, 0.08, 0.07, 0.06)]
    cz = np.linspace(0.62, -2.15, 22)
    cp = pchip([k[0] for k in ck][::-1], [k[1:] for k in ck][::-1], cz[::-1])[::-1]
    emit(B, 'heli_paint', loft([superellipse(w, hu, hd, 20, 2.3, cy, z) for z, (cy, w, hu, hd) in zip(cz, cp)]), center=(0, 1.9, -0.8))
    for s in (-1, 1):
        for k in range(4):
            emit(B, 'heli_black', box((0.02, 0.035, 0.3), (s * 0.365, 2.0 + 0.045 * k, -0.45), bevel=0.006, M=rz(s * 0.25)))     # intake louvres
    emit(B, 'heli_chrome', tube(fillet([(0.16, 1.95, -1.5), (0.22, 2.0, -1.9), (0.24, 2.08, -2.2)], 0.1), 0.055, 12))
    emit(B, 'heli_black', cyl(0.045, 0.045, (0.24, 2.08, -2.2), (0.239, 2.077, -2.19), 12))
    emit(B, 'heli_steel', cyl(0.07, 0.055, (MAST[0], 2.2, MAST[2]), MAST, 14))
    emit(B, 'heli_tube', lathe([(0.0, 2.3), (0.17, 2.3), (0.17, 2.33), (0.0, 2.33)], 20, 'Y', at=(MAST[0], 0, MAST[2])), recalc=False)   # swash plate
    for k in range(3):
        a = math.tau * k / 3 + 0.4
        emit(B, 'heli_chrome', cyl(0.012, 0.012, (MAST[0] + 0.15 * math.cos(a), 2.32, MAST[2] + 0.15 * math.sin(a)),
                                   (MAST[0] + 0.2 * math.cos(a + 0.5), MAST[1] - 0.02, MAST[2] + 0.2 * math.sin(a + 0.5)), 6))

    # ---------------- tail: fin, stabiliser, guard
    fin = [(-4.72, 1.86), (-5.12, 2.82), (-5.5, 2.82), (-5.4, 1.86), (-5.3, 1.24), (-5.02, 1.24)]
    emit(B, 'heli_paint2', plate(fin, -0.04, 0.04, bevel=0.03, seg=3))
    emit(B, 'heli_stripe', plate([(-5.02, 2.56), (-5.14, 2.84), (-5.52, 2.84), (-5.5, 2.56)], -0.046, 0.046, bevel=0.02, seg=2))
    emit(B, 'heli_paint', plate([(-0.78, -4.02), (0.78, -4.02), (0.78, -4.36), (-0.78, -4.36)], 1.76, 1.8, bevel=0.016, plane='xz'))
    for s in (-1, 1):
        emit(B, 'heli_paint2', plate([(-3.95, 1.56), (-4.02, 2.02), (-4.4, 2.02), (-4.42, 1.56)], s * 0.78 - 0.02, s * 0.78 + 0.02, bevel=0.016))
    emit(B, 'heli_tube', tube(fillet([(0, 1.3, -5.05), (0, 1.02, -5.2), (0, 1.04, -5.5)], 0.08), 0.018, 6))
    emit(B, 'heli_steel', cyl(0.05, 0.04, (0.04, TAIL[1], TAIL[2]), (TAIL[0] - 0.03, TAIL[1], TAIL[2]), 10))          # tail gearbox
    emit(B, 'heli_strobe', sphere(0.035, (0, 2.87, -5.3), 10))
    emit(B, 'heli_tube', tube([(0, 1.92, -3.0), (0, 2.22, -3.25)], 0.008, 5))                                          # aerial
    emit(B, 'heli_tube', tube([(0, 0.52, -0.2), (0, 0.4, -0.3)], 0.008, 5))

    # ---------------- skids
    for s in (-1, 1):
        x = s * 1.0
        emit(B, 'heli_tube', tube(fillet([(x, 0.4, 1.95), (x, 0.045, 1.55), (x, 0.045, -1.5), (x, 0.1, -1.7)], 0.3, 7), 0.045, 10))
        emit(B, 'heli_black', box((0.14, 0.02, 0.5), (x, 0.1, 0.55), bevel=0.006))                                     # step
        emit(B, 'heli_navr' if s > 0 else 'heli_navg', sphere(0.04, (s * 0.83, 1.16, 0.1), 10))
        emit(B, 'heli_black', box((0.05, 0.07, 0.12), (s * 0.81, 1.16, 0.06), bevel=0.02))
        emit(B, 'heli_chrome', box((0.02, 0.03, 0.12), (s * 0.812, 1.02, -0.36), bevel=0.008))                         # door handle
    for z in (0.95, -0.8):
        cy, w, hu, hd, e = section(z)
        belly = cy - hd
        emit(B, 'heli_tube', tube(fillet([(1.0, 0.045, z), (0.52, belly + 0.03, z), (-0.52, belly + 0.03, z), (-1.0, 0.045, z)], 0.2, 6), 0.036, 10))
    emit(B, 'heli_black', cyl(0.07, 0.06, (0, 0.76, 1.72), (0, 0.68, 1.76), 14))                                      # landing lamp
    emit(B, 'heli_lamp', sphere(0.052, (0, 0.682, 1.762), 12, s=(1, 0.6, 1)))
    emit(B, 'heli_chrome', tube([(0.12, 0.98, 2.2), (0.12, 0.96, 2.42)], 0.008, 5))                                   # pitot

    # ---------------- cabin
    seat(B, SEAT_X, SEAT_Z, FLOOR, 'heli')
    seat(B, -SEAT_X, SEAT_Z, FLOOR, 'heli')
    emit(B, 'heli_seat', box_between((-0.56, FLOOR + 0.12, -0.72), (0.56, FLOOR + 0.3, -0.24), bevel=0.05, seg=3))       # rear bench
    emit(B, 'heli_seat', xf(box((1.12, 0.56, 0.11), (0, 0.3, 0), bevel=0.05, seg=3), M=rx(-0.16), t=(0, FLOOR + 0.28, -0.78)))
    emit(B, 'heli_black', box_between((-0.56, FLOOR, -0.72), (0.56, FLOOR + 0.13, -0.3), bevel=0.02))
    emit(B, 'heli_black', box_between((-0.13, FLOOR, 1.12), (0.13, FLOOR + 0.42, 1.62), bevel=0.03, fn=lambda p: (p.x, p.y, p.z + (p.y - FLOOR) * 0.25)))   # pedestal
    emit(B, 'heli_black', xf(box((0.86, 0.26, 0.1), bevel=0.035, seg=3), M=rx(-0.3), t=(0, FLOOR + 0.52, 1.5)))                                           # panel
    emit(B, 'heli_black', xf(box((0.92, 0.03, 0.2), bevel=0.012), M=rx(-0.1), t=(0, FLOOR + 0.67, 1.5)))                                                  # glare shield
    for k, x in enumerate((-0.3, -0.1, 0.1, 0.3)):
        emit(B, 'heli_screen', xf(box((0.16, 0.15, 0.01)), M=rx(-0.3), t=(x, FLOOR + 0.525, 1.447)))
    for s in (-1, 1):
        base = (s * SEAT_X, FLOOR, SEAT_Z + 0.38)
        tip = (s * SEAT_X, FLOOR + 0.5, SEAT_Z + 0.33)
        emit(B, 'heli_tube', tube(fillet([base, (base[0], FLOOR + 0.3, SEAT_Z + 0.42), tip], 0.1), 0.014, 6))        # cyclic
        emit(B, 'heli_black', cyl(0.024, 0.02, tip, (tip[0], tip[1] + 0.12, tip[2] - 0.015), 8))
        emit(B, 'heli_tube', tube([(s * SEAT_X + 0.27, FLOOR + 0.1, SEAT_Z - 0.22), (s * SEAT_X + 0.27, FLOOR + 0.34, SEAT_Z + 0.12)], 0.016, 6))   # collective
        emit(B, 'heli_black', cyl(0.026, 0.026, (s * SEAT_X + 0.27, FLOOR + 0.3, SEAT_Z + 0.07), (s * SEAT_X + 0.27, FLOOR + 0.37, SEAT_Z + 0.165), 8))
        for d in (-0.1, 0.1):
            emit(B, 'heli_steel', box((0.08, 0.12, 0.02), (s * SEAT_X + d, FLOOR + 0.1, SEAT_Z + 0.78), bevel=0.006, M=rx(0.5)))   # pedals

    # ---------------- main rotor
    Rn = 'heli_rotor'
    SHARP[Rn] = 50
    PIVOT[Rn] = MAST
    emit(Rn, 'heli_steel', xf(cyl(0.15, 0.13, (0, -0.02, 0), (0, 0.09, 0), 18), t=MAST))
    emit(Rn, 'heli_chrome', lathe([(0.13, 0.09), (0.1, 0.14), (0.04, 0.17), (0.0, 0.175)], 18, 'Y', at=MAST), recalc=False)
    for k in range(3):
        M = ry(math.tau * k / 3)
        rings = blade(4.15, 0.55, 0.27, 0.23, 0.034, 0.1)
        cut = len(rings) - 3
        emit(Rn, 'heli_blade', xf(loft(rings[:cut + 1]), M=M, t=MAST), center=(MAST[0], MAST[1] + 3, MAST[2]))
        emit(Rn, 'heli_tip', xf(loft(rings[cut:]), M=M, t=MAST), center=(MAST[0], MAST[1] + 3, MAST[2]))
        emit(Rn, 'heli_steel', xf(box((0.5, 0.05, 0.11), (0.34, 0.035, -0.02), bevel=0.02), M=M, t=MAST))           # blade grip
        emit(Rn, 'heli_chrome', xf(cyl(0.02, 0.02, (0.5, -0.01, 0.0), (0.5, 0.08, 0.0), 8), M=M, t=MAST))
        emit(Rn, 'heli_chrome', xf(cyl(0.02, 0.02, (0.42, -0.01, -0.03), (0.42, 0.08, -0.03), 8), M=M, t=MAST))

    # ---------------- tail rotor, spinning about X
    T = 'heli_tail'
    SHARP[T] = 50
    PIVOT[T] = TAIL
    emit(T, 'heli_steel', xf(cyl(0.05, 0.05, (-0.03, 0, 0), (0.05, 0, 0), 12), t=TAIL))
    for k in range(2):
        rings = [[(0.03 + p[1] + p[2] * 0.35, p[0], p[2]) for p in ring] for ring in blade(0.58, 0.07, 0.13, 0.11, 0.02, 0.0, n=8, twist=0.0)]
        emit(T, 'heli_blade', xf(loft(rings[:-2]), M=rx(math.pi * k), t=TAIL), center=(TAIL[0] + 2, TAIL[1], TAIL[2]))
        emit(T, 'heli_tip', xf(loft(rings[-3:]), M=rx(math.pi * k), t=TAIL), center=(TAIL[0] + 2, TAIL[1], TAIL[2]))

    return {
        'seat': [-SEAT_X, FLOOR, SEAT_Z], 'passenger': [SEAT_X, FLOOR, SEAT_Z],
        'rotor': list(MAST), 'rotorRadius': 4.15, 'tail': list(TAIL), 'tailRadius': 0.58,
        'lamps': [[0, 0.68, 1.78]], 'skid': 1.0, 'half': [1.1, 2.4], 'height': 2.8,
    }
