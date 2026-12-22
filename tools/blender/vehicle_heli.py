"""The helicopter: a light four-seater with a bubble canopy, skids, a three-blade rotor and a tail rotor."""
import math

import numpy as np
from vehicle_car import seat
from mathutils import Vector
from vkit import (PIVOT, SHARP, bolts, box, box_between, cyl, decal, define, emit, fillet, flat, lathe, loft, loft_mats, pchip, plate, rx, ry, rz,
                  seam, sphere, superellipse, torus, tube, xf)

N = 32                      # points round the fuselage: 0 = left side, 8 = top, 16 = right side, 24 = belly
FLOOR = 0.77
SEAT_X, SEAT_Z = 0.36, 0.7
MAST = (0.0, 2.62, -0.05)
TAIL = (0.2, 1.9, -5.22)

KEYS = [  # z, centre height, half width, height above, height below, squareness
    (2.4, 0.95, 0.02, 0.02, 0.02, 2.0), (2.375, 0.95, 0.13, 0.12, 0.1, 2.0), (2.28, 0.96, 0.26, 0.24, 0.19, 2.0), (2.05, 1.0, 0.43, 0.42, 0.31, 2.1),
    (1.5, 1.1, 0.66, 0.69, 0.44, 2.3), (0.9, 1.18, 0.78, 0.87, 0.5, 2.5), (0.2, 1.22, 0.81, 0.9, 0.54, 2.6),
    (-0.5, 1.26, 0.79, 0.84, 0.54, 2.6), (-1.1, 1.36, 0.64, 0.66, 0.5, 2.4), (-1.7, 1.52, 0.4, 0.42, 0.36, 2.2),
    (-2.3, 1.63, 0.22, 0.24, 0.22, 2.0), (-3.5, 1.72, 0.15, 0.16, 0.15, 2.0), (-5.0, 1.82, 0.1, 0.11, 0.1, 2.0), (-5.38, 1.84, 0.05, 0.06, 0.05, 2.0),
]


def palette():
    define('heli_paint', '#f7f5ef', metal=0.1, rough=0.3)         # upper body, recoloured per aircraft
    define('heli_paint2', '#0f7f8c', metal=0.2, rough=0.3)        # belly and fin
    define('heli_stripe', '#ff7a1a', metal=0.1, rough=0.35)
    define('heli_black', '#2b2d31', metal=0.1, rough=0.58)
    define('heli_dark', '#0b0b0c', metal=0.2, rough=0.8)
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
    define('heli_tail', '#ff2a1a', emit=1.6)
    define('heli_strobe', '#ffffff', emit=2.0)
    define('heli_screen', '#3fd6e0', emit=0.9)


ASC = sorted(KEYS)


def section(z):
    return pchip([k[0] for k in ASC], [k[1:] for k in ASC], z)[0]


def ring_at(z, shrink=1.0, n=N):
    cy, w, hu, hd, e = section(z)
    return superellipse(w * shrink, hu * shrink, hd * shrink, n, e, cy, z)


def on_skin(z, j, out=0.0):
    """Point on the fuselage at depth z and ring position j (a fraction is fine), `out` metres proud of it."""
    cy, w, hu, hd, e = section(z)
    a = math.tau * j / N
    c, sn = math.cos(a), math.sin(a)
    h = hu if sn >= 0 else hd
    x, y = w * math.copysign(abs(c) ** (2 / e), c), h * math.copysign(abs(sn) ** (2 / e), sn)
    nx, ny = math.copysign(abs(x / w) ** (e - 1), x) / w, math.copysign(abs(y / h) ** (e - 1), y) / h
    k = out / max(1e-6, math.hypot(nx, ny))
    return (x + nx * k, cy + y + ny * k, z)


def skin_normal(p):
    q0, best = Vector(p), None
    cy, w, hu, hd, e = section(p[2])
    y = p[1] - cy
    h = hu if y >= 0 else hd
    best = Vector((math.copysign(abs(p[0] / w) ** (e - 1), p[0]) / w, math.copysign(abs(y / h) ** (e - 1), y) / h, 0))
    return best if best.length > 1e-6 else q0


def width_at(z, y, shrink=0.96):
    """Half width inside the cabin at height y."""
    cy, w, hu, hd, e = section(z)
    t = min(1.0, abs(y - cy) / (hu if y > cy else hd))
    return w * shrink * (1 - t ** e) ** (1 / e)


def foil(z0, z1, thick, n=14):
    """A thin wing section from leading edge z0 to trailing edge z1: (offset across, z) points."""
    pts = []
    for j in range(n):
        a = math.tau * j / n
        t = 0.5 - 0.5 * math.cos(a)
        pts.append((math.sin(a) * thick * 0.5 * (1.25 - 0.75 * t), z0 + (z1 - z0) * t))
    return pts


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
        for j in range(14):
            a = math.tau * j / 14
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
    marks = [2.05, 1.95, 1.5, 0.56, 0.46, -0.46, -0.56, -0.98]
    zs = sorted(set([round(z, 3) for z in np.linspace(2.28, -5.38, 58)] + [2.4, 2.39, 2.375, 2.345, 2.31] + marks), reverse=True)
    rings = [ring_at(z) for z in zs]

    def pick(i, j):
        z = (zs[i] + zs[i + 1]) / 2
        if 0.56 < z < 2.05 and (j >= 31 or j <= 16):
            return 'heli_glass'
        if -0.46 < z < 0.46 and (1 <= j <= 5 or 10 <= j <= 14):
            return 'heli_glass'
        if -0.98 < z < -0.56 and (2 <= j <= 4 or 11 <= j <= 13):
            return 'heli_glass'
        if 1.5 < z < 1.95 and (j in (19, 20, 21) or j in (26, 27, 28)):
            return 'heli_glass'                      # chin windows
        if 18 <= j <= 29:
            return 'heli_paint2'
        if j in (17, 30):
            return 'heli_stripe'
        return 'heli_paint'
    bm, names = loft_mats(rings, pick)
    emit(B, names, bm, recalc=False, flip=True)
    emit(B, 'heli_paint', loft([ring_at(-5.38), [(0, 1.84, -5.42)] * N], cap0=False, cap1=False), center=(0, 1.84, -5.0))
    emit(B, 'heli_paint', loft([ring_at(2.4), [(0, 0.95, 2.403)] * N], cap0=False, cap1=False), center=(0, 0.95, 2.0))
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
        if 1.5 < z < 1.95 and (j in (19, 20, 21) or j in (26, 27, 28)):
            return None
        return 'heli_interior'
    bm, names = loft_mats(inner, pick_in)
    emit(B, names, bm, recalc=False)
    emit(B, 'heli_interior', loft([ring_at(-1.15, 0.97), [(0, 1.37, -1.15)] * N], cap0=False, cap1=False), center=(0, 1.3, -3.0))      # rear bulkhead
    fz = np.linspace(-1.1, 1.62, 18)
    emit(B, 'heli_interior', loft([[(width_at(z, FLOOR) * (1 - 2 * k / 8), FLOOR, z) for k in range(9)] for z in fz], closed=False), center=(0, -5, 0))      # floor
    for s in (-1, 1):
        emit(B, 'heli_black', box((0.42, 0.012, 0.5), (s * 0.3, FLOOR + 0.006, 1.2), bevel=0.004))                # mats
    # window frames: dark gaskets round the glass
    for z in (2.05, 0.51, -0.51):
        cy, w, hu, hd, e = section(z)
        pts = [superellipse(w * 1.004, hu * 1.004, hd * 1.004, N, e, cy, z)[j % N] for j in range(31, 31 + 19)]
        emit(B, 'heli_black', tube(pts, 0.022 if z != 0.51 else 0.034, 6))
    for z0, z1, j in ((0.56, 2.05, 31), (0.56, 2.05, 17), (-0.46, 0.46, 1), (-0.46, 0.46, 6), (-0.46, 0.46, 10), (-0.46, 0.46, 15), (-0.98, -0.56, 2), (-0.98, -0.56, 5), (-0.98, -0.56, 11), (-0.98, -0.56, 14)):
        pts = [ring_at(z, 1.004)[j % N] for z in np.linspace(z0, z1, 12)]
        emit(B, 'heli_black', tube(pts, 0.018, 6))
    for j0 in (2, 11):
        emit(B, 'heli_black', tube([on_skin(-0.98, j) for j in np.linspace(j0, j0 + 3, 6)], 0.018, 6))
    emit(B, 'heli_black', tube([on_skin(z, 8) for z in np.linspace(0.5, 2.05, 14)], 0.022, 8))                 # spine between the two screens
    for s in (-1, 1):
        J = lambda j, s=s: j if s > 0 else 16 - j                                                             # noqa: E731
        for z0, z1, j in ((1.5, 1.95, 26), (1.5, 1.95, 29)):
            emit(B, 'heli_black', tube([on_skin(z, J(j) if s > 0 else 48 - j) for z in np.linspace(z0, z1, 6)], 0.010, 6))
        for z in (1.5, 1.95):
            emit(B, 'heli_black', tube([on_skin(z, j if s > 0 else 48 - j) for j in np.linspace(26, 29, 6)], 0.010, 6))
        # door shut lines, front and rear, with hinges and flush handles
        for zf, zr, top in ((1.42, 0.53, -0.4), (0.49, -0.5, 1.0)):
            pts = [on_skin(zf, J(j)) for j in np.linspace(top, -1.75, 6)] + [on_skin(z, J(-1.8)) for z in np.linspace(zf - 0.04, zr + 0.04, 9)] + [on_skin(zr, J(j)) for j in np.linspace(-1.75, top, 6)]
            seam(B, 'heli_black', pts, 0.004)
            for j in (-0.4, -1.3):
                emit(B, 'heli_black', box((0.018, 0.045, 0.09), on_skin(zf + 0.005, J(j), 0.004), bevel=0.007))
            emit(B, 'heli_black', box((0.012, 0.05, 0.17), on_skin(zr + 0.14, J(-0.65), 0.002), bevel=0.006))
            emit(B, 'heli_chrome', box((0.014, 0.018, 0.12), on_skin(zr + 0.14, J(-0.6), 0.012), bevel=0.006))
        # skin joints with rivets on the boom, an access panel and the fuel cap
        rows = []
        for z in (-1.35, -2.0, -3.0, -4.1):
            seam(B, 'heli_black', [on_skin(z, J(j)) for j in np.linspace(-8, 8, 17)], 0.0028)
            rows += [on_skin(z + d, J(j)) for d in (-0.03, 0.03) for j in np.linspace(-7, 7, 10)]
        rows += [on_skin(z, J(4.5)) for z in np.linspace(-2.1, -4.6, 26)]
        bolts(B, 'heli_steel', rows, skin_normal, 0.0052, 0.0022, 5)
        panel = [on_skin(-0.72, J(j)) for j in (-0.2, -0.8, -1.5)] + [on_skin(z, J(-1.7)) for z in (-0.78, -0.95, -1.12)] + [on_skin(-1.18, J(j)) for j in (-1.5, -0.8, -0.2)] + [on_skin(z, J(0.0)) for z in (-1.12, -0.95, -0.78)]
        seam(B, 'heli_black', panel, 0.003, closed=True)
        bolts(B, 'heli_steel', panel[::2], skin_normal, 0.007, 0.003, 6)
    q = Vector(on_skin(-0.95, 1.0))
    nq = skin_normal(q).normalized()
    emit(B, 'heli_chrome', cyl(0.05, 0.046, q - nq * 0.01, q + nq * 0.012, 22))
    emit(B, 'heli_black', cyl(0.03, 0.028, q, q + nq * 0.018, 6))

    # ---------------- engine cowl, mast, exhaust
    ck = [(0.62, 2.07, 0.04, 0.03, 0.01), (0.35, 2.08, 0.27, 0.13, 0.1), (-0.3, 2.06, 0.38, 0.24, 0.16), (-1.0, 1.92, 0.36, 0.27, 0.2),
          (-1.6, 1.8, 0.25, 0.2, 0.16), (-2.15, 1.72, 0.08, 0.07, 0.06)]
    cz = np.linspace(0.62, -2.15, 22)
    cp = pchip([k[0] for k in ck][::-1], [k[1:] for k in ck][::-1], cz[::-1])[::-1]
    emit(B, 'heli_paint', loft([superellipse(w, hu, hd, 20, 2.3, cy, z) for z, (cy, w, hu, hd) in zip(cz, cp)]), center=(0, 1.9, -0.8))
    def on_cowl(z, a, out=0.0):
        cy, w, hu, hd = pchip([k[0] for k in ck][::-1], [k[1:] for k in ck][::-1], z)[0]
        c, sn = math.cos(a), math.sin(a)
        h = hu if sn >= 0 else hd
        return (math.copysign(abs(c) ** (2 / 2.3), c) * (w + out), cy + math.copysign(abs(sn) ** (2 / 2.3), sn) * (h + out), z)
    for s in (-1, 1):
        A = lambda a, s=s: a if s > 0 else math.pi - a                                                        # noqa: E731
        gz, ga = np.linspace(-0.12, -0.78, 10), np.linspace(0.12, 0.72, 6)
        emit(B, 'heli_black', loft([[on_cowl(z, A(a), 0.003) for a in ga] for z in gz], closed=False), center=(0, 1.95, -0.45))        # intake grille
        for a in np.linspace(0.16, 0.68, 8):
            emit(B, 'heli_steel', tube([on_cowl(z, A(a), 0.007) for z in np.linspace(-0.14, -0.76, 8)], 0.006, 6))
        rim = [on_cowl(z, A(0.08), 0.004) for z in gz] + [on_cowl(-0.8, A(a), 0.004) for a in ga] + [on_cowl(z, A(0.76), 0.004) for z in gz[::-1]] + [on_cowl(-0.1, A(a), 0.004) for a in ga[::-1]]
        emit(B, 'heli_tube', tube(rim, 0.009, 6, closed=True))
        for z in (0.12, -0.95):                                                                               # cowl latches
            emit(B, 'heli_black', box((0.02, 0.03, 0.07), on_cowl(z, A(0.0), 0.002), bevel=0.006))
    seam(B, 'heli_black', [on_cowl(-0.02, a) for a in np.linspace(-0.2, math.pi + 0.2, 26)], 0.0035)
    seam(B, 'heli_black', [on_cowl(-1.02, a) for a in np.linspace(-0.2, math.pi + 0.2, 26)], 0.0035)
    pipe = fillet([(0.14, 1.93, -1.45), (0.2, 2.0, -1.85), (0.23, 2.09, -2.2)], 0.12, 6)
    emit(B, 'heli_steel', tube(pipe, 0.066, 18, cap=False))
    emit(B, 'heli_dark', tube(pipe[:-1] + [pipe[-2].lerp(pipe[-1], 0.86)], 0.0615, 18))
    emit(B, 'heli_chrome', torus(0.063, 0.008, 24, 8, 'Z', at=(0.23, 2.09, -2.2)))
    emit(B, 'heli_steel', cyl(0.07, 0.055, (MAST[0], 2.2, MAST[2]), MAST, 14))
    emit(B, 'heli_tube', lathe([(0.0, 2.3), (0.17, 2.3), (0.17, 2.33), (0.0, 2.33)], 20, 'Y', at=(MAST[0], 0, MAST[2])), recalc=False)   # swash plate
    for k in range(3):
        a = math.tau * k / 3 + 0.4
        emit(B, 'heli_chrome', cyl(0.012, 0.012, (MAST[0] + 0.15 * math.cos(a), 2.32, MAST[2] + 0.15 * math.sin(a)),
                                   (MAST[0] + 0.2 * math.cos(a + 0.5), MAST[1] - 0.02, MAST[2] + 0.2 * math.sin(a + 0.5)), 6))

    # ---------------- tail: fin, stabiliser, guard
    fk = [(1.22, -5.03, -5.3, 0.02), (1.3, -4.98, -5.34, 0.045), (1.8, -4.66, -5.44, 0.085), (1.95, -4.68, -5.46, 0.085), (2.55, -4.98, -5.54, 0.06), (2.62, -5.01, -5.55, 0.058), (2.84, -5.12, -5.575, 0.045), (2.88, -5.2, -5.57, 0.012)]
    fy = sorted(set([round(y, 3) for y in np.linspace(1.22, 2.88, 18)] + [2.62, 2.52, 1.3, 2.84]))
    rows = [(y, *pchip([k[0] for k in fk], [k[1:] for k in fk], y)[0]) for y in fy]
    rings = [[(x, y, z) for x, z in foil(z0, z1, th)] for y, z0, z1, th in rows]
    bm, names = loft_mats(rings, lambda i, j: 'heli_stripe' if 2.52 <= fy[i] < 2.62 else ('heli_paint' if fy[i] >= 2.62 else 'heli_paint2'))
    emit(B, names, bm, center=(0, 2.0, -5.1))
    seam(B, 'heli_black', [(0.033 - 0.008 * (y - 1.4), y, z1 + 0.14) for y, z0, z1, th in rows if 1.35 < y < 2.8], 0.0035)
    seam(B, 'heli_black', [(-0.033 + 0.008 * (y - 1.4), y, z1 + 0.14) for y, z0, z1, th in rows if 1.35 < y < 2.8], 0.0035)
    xs = np.linspace(-0.8, 0.8, 9)
    emit(B, 'heli_paint', loft([[(x, 1.785 + t, z) for t, z in foil(-3.98 - 0.05 * abs(x), -4.36, 0.045)] for x in xs]), center=(0, 1.785, -4.2))        # stabiliser
    for s in (-1, 1):
        yy = np.linspace(1.5, 2.06, 7)
        emit(B, 'heli_paint2', loft([[(s * 0.8 + t, y, z) for t, z in foil(-3.9 - 0.22 * abs(y - 1.74), -4.42 - 0.06 * (y - 1.5), 0.035)] for y in yy]), center=(s * 0.8, 1.78, -4.2))
        emit(B, 'heli_stripe', loft([[(s * 0.8 + t * 1.06, y, z) for t, z in foil(-3.895 - 0.22 * abs(y - 1.74), -4.425 - 0.06 * (y - 1.5), 0.035)] for y in (1.95, 2.0)]), center=(s * 0.8, 1.98, -4.2))
    emit(B, 'heli_tube', tube(fillet([(0, 1.3, -5.05), (0, 1.02, -5.2), (0, 1.04, -5.5)], 0.08), 0.018, 6))
    emit(B, 'heli_steel', cyl(0.05, 0.04, (0.04, TAIL[1], TAIL[2]), (TAIL[0] - 0.03, TAIL[1], TAIL[2]), 10))          # tail gearbox
    emit(B, 'heli_tail', sphere(0.032, (0, 2.9, -5.38), 12))
    emit(B, 'heli_black', cyl(0.022, 0.03, (0, 2.86, -5.38), (0, 2.89, -5.38), 12))
    emit(B, 'heli_strobe', sphere(0.026, (0, 1.3, -5.36), 10))
    emit(B, 'heli_tube', tube([(0, 1.92, -3.0), (0, 2.22, -3.25)], 0.008, 5))                                          # aerial
    emit(B, 'heli_tube', tube([(0, 0.52, -0.2), (0, 0.4, -0.3)], 0.008, 5))

    # ---------------- skids
    for s in (-1, 1):
        x = s * 1.0
        run = fillet([(x, 0.42, 1.98), (x, 0.045, 1.55), (x, 0.045, -1.5), (x, 0.1, -1.72)], 0.32, 9)
        emit(B, 'heli_tube', tube(run, 0.042, 14))
        emit(B, 'heli_black', sphere(0.043, run[0], 14))
        emit(B, 'heli_black', sphere(0.043, run[-1], 14))
        for z0, z1 in ((1.25, 0.75), (-0.55, -1.2)):                                                         # wear shoes under the skids
            emit(B, 'heli_steel', box_between((x - 0.022, -0.004, z1), (x + 0.022, 0.012, z0), bevel=0.004))
        emit(B, 'heli_black', box((0.17, 0.02, 0.62), (x - s * 0.02, 0.105, 0.42), bevel=0.007))              # boarding step
        for k in range(8):
            emit(B, 'heli_steel', box((0.13, 0.007, 0.012), (x - s * 0.02, 0.118, 0.17 + 0.07 * k), bevel=0.002))
        for z in (0.2, 0.64):
            emit(B, 'heli_tube', cyl(0.012, 0.012, (x, 0.05, z), (x, 0.1, z), 8))
        emit(B, 'heli_black', box((0.05, 0.05, 0.14), on_skin(0.1, 0.35 if s > 0 else 15.65, 0.008), bevel=0.022, seg=3))
        emit(B, 'heli_navr' if s > 0 else 'heli_navg', sphere(0.032, on_skin(0.115, 0.35 if s > 0 else 15.65, 0.03), 12, s=(1, 0.8, 1.3)))
    for z in (0.95, -0.8):
        cy, w, hu, hd, e = section(z)
        belly = cy - hd
        legs = fillet([(1.0, 0.045, z), (0.5, belly + 0.03, z), (-0.5, belly + 0.03, z), (-1.0, 0.045, z)], 0.22, 8)
        emit(B, 'heli_tube', tube(legs, 0.034, 14))
        for s in (-1, 1):
            emit(B, 'heli_steel', cyl(0.05, 0.05, (s * 1.0, 0.045, z - 0.05), (s * 1.0, 0.045, z + 0.05), 16))        # saddles
            a, c = Vector((s * 0.985, 0.075, z)), Vector((s * 0.6, belly - 0.045, z))
            mid = [a + (c - a) * t for t in (0.08, 0.92)]
            emit(B, 'heli_paint', loft([[(p.x, p.y + t * 1.7, q) for t, q in foil(z + 0.075, z - 0.11, 0.062)] for p in mid]), center=(s * 0.8, 0.3, z))       # leg fairings
            emit(B, 'heli_black', box((0.1, 0.03, 0.13), (s * 0.42, belly + 0.03, z), bevel=0.01))
    emit(B, 'heli_black', cyl(0.07, 0.06, (0, 0.76, 1.35), (0, 0.63, 1.39), 20))
    emit(B, 'heli_chrome', torus(0.062, 0.006, 24, 6, 'Y', at=(0, 0.632, 1.39)))                                      # landing lamp
    emit(B, 'heli_lamp', sphere(0.055, (0, 0.632, 1.39), 14, s=(1, 0.5, 1)))
    emit(B, 'heli_chrome', tube([(0.12, 0.93, 2.3), (0.12, 0.91, 2.62)], 0.007, 8))
    emit(B, 'heli_black', cyl(0.018, 0.01, (0.12, 0.935, 2.28), (0.12, 0.925, 2.4), 12))
    for s in (-1, 1):                                                                                        # wipers
        emit(B, 'heli_black', tube([on_skin(2.06, 8 - s * 1.2, 0.012), on_skin(1.85, 8 - s * 2.6, 0.014), on_skin(1.62, 8 - s * 3.6, 0.012)], 0.007, 6))                                   # pitot

    # ---------------- cabin
    seat(B, SEAT_X, SEAT_Z, FLOOR, 'heli', belt='black')
    seat(B, -SEAT_X, SEAT_Z, FLOOR, 'heli', belt='black')
    emit(B, 'heli_black', loft([[(sx * width_at(z, y, 0.86 if y < 1 else 0.7), y, z) for sx, z in ((1, -0.3), (1, -0.72), (-1, -0.72), (-1, -0.3))] for y in (FLOOR + 0.01, FLOOR + 0.14)]))      # bench base
    for k in range(3):                                                                                       # rear bench, three places
        x = -0.36 + 0.36 * k
        emit(B, 'heli_seat', box((0.345, 0.15, 0.48), (x, FLOOR + 0.21, -0.48), bevel=0.055, seg=4))
        emit(B, 'heli_seat', xf(box((0.345, 0.5, 0.12), (0, 0.27, 0), bevel=0.05, seg=4), M=rx(-0.16), t=(x, FLOOR + 0.26, -0.78)))
        emit(B, 'heli_seat', xf(box((0.22, 0.14, 0.09), (0, 0.6, 0), bevel=0.04, seg=3), M=rx(-0.16), t=(x, FLOOR + 0.26, -0.78)))
        for k2 in (0.12, 0.24, 0.36):
            emit(B, 'heli_trim', xf(tube([(-0.14, k2, 0.061), (0.14, k2, 0.061)], 0.0045, 6), M=rx(-0.16), t=(x, FLOOR + 0.26, -0.78)))
    emit(B, 'heli_black', box_between((-0.13, FLOOR, 1.12), (0.13, FLOOR + 0.40, 1.62), bevel=0.03, seg=3, fn=lambda p: (p.x, p.y, p.z + (p.y - FLOOR) * 0.25)))   # pedestal
    pm, pt = rx(0.22), (0, FLOOR + 0.5, 1.56)
    emit(B, 'heli_black', xf(box((0.92, 0.27, 0.1), bevel=0.035, seg=3), M=pm, t=pt))                         # panel
    hood = [[(x, FLOOR + 0.655 + 0.03 * (1 - (x / 0.5) ** 2) + dy, z) for x in np.linspace(-0.5, 0.5, 13)] for z, dy in ((1.42, -0.004), (1.44, 0.012), (1.7, 0.0), (1.7, -0.02), (1.44, -0.016), (1.42, -0.004))]
    emit(B, 'heli_black', loft(hood, closed=False))                                                          # glare shield
    down = pm @ Vector((0, -1, 0))
    for x, w, sign in ((-0.33, 0.2, 'pfd'), (0.33, 0.2, 'pfd'), (-0.11, 0.2, 'engine'), (0.11, 0.2, 'nav')):
        emit(B, 'heli_dark', xf(box((w + 0.012, 0.196, 0.01), (x, 0.012, -0.05), bevel=0.003), M=pm, t=pt))
        decal('heli', sign, flat(pm @ Vector((x, 0.012, -0.0565)) + Vector(pt), (-1, 0, 0), down, w - 0.012, 0.176), glow=True)
    for k in range(8):                                                                                       # breakers under the screens
        emit(B, 'heli_steel', xf(cyl(0.008, 0.008, (-0.35 + 0.1 * k, -0.108, -0.05), (-0.35 + 0.1 * k, -0.108, -0.062), 8), M=pm, t=pt))
    for r in range(4):                                                                                       # radio stack on the pedestal
        emit(B, 'heli_dark', xf(box((0.2, 0.05, 0.01), bevel=0.003), M=rx(1.0), t=(0, FLOOR + 0.405 - 0.0 * r, 1.27 + 0.062 * r)))
        for q in (-0.07, 0.07):
            emit(B, 'heli_steel', cyl(0.01, 0.009, (q, FLOOR + 0.4, 1.27 + 0.062 * r), (q, FLOOR + 0.425, 1.262 + 0.062 * r), 10))
        emit(B, 'heli_screen', box((0.075, 0.004, 0.02), (0, FLOOR + 0.413, 1.27 + 0.062 * r)))
    ro = section(0.75)
    emit(B, 'heli_black', box((0.16, 0.05, 0.42), (0, ro[0] + ro[2] - 0.05, 0.72), bevel=0.018, seg=3))       # overhead switches
    for k in range(8):
        emit(B, 'heli_steel', box((0.012, 0.018, 0.012), (-0.04 + 0.08 * (k % 2), ro[0] + ro[2] - 0.08, 0.58 + 0.08 * (k // 2)), bevel=0.003))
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
        emit(Rn, 'heli_steel', xf(box((0.5, 0.05, 0.11), (0.34, 0.035, -0.02), bevel=0.02, seg=3), M=M, t=MAST))    # blade grip
        emit(Rn, 'heli_tube', xf(cyl(0.045, 0.045, (0.15, 0.035, -0.01), (0.3, 0.035, -0.01), 16), M=M, t=MAST))      # feathering bearing
        emit(Rn, 'heli_black', xf(cyl(0.022, 0.022, (0.16, 0.05, 0.085), (0.36, 0.045, 0.06), 12), M=M, t=MAST))      # damper
        emit(Rn, 'heli_chrome', xf(cyl(0.01, 0.01, (0.12, 0.05, 0.09), (0.4, 0.045, 0.055), 8), M=M, t=MAST))
        emit(Rn, 'heli_chrome', xf(tube([(0.17, -0.27, 0.09), (0.24, 0.0, 0.1), (0.24, 0.03, 0.05)], 0.011, 8), M=M, t=MAST))      # pitch link
        emit(Rn, 'heli_chrome', xf(sphere(0.02, (0.24, 0.0, 0.1), 10), M=M, t=MAST))
        emit(Rn, 'heli_steel', xf(box((0.18, 0.045, 0.2), (0.62, 0.02, -0.02), bevel=0.016), M=M, t=MAST))            # cuff
        emit(Rn, 'heli_tip', xf(box((0.03, 0.036, 0.262), (0.86, 0.012, -0.03), bevel=0.012), M=M, t=MAST))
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

    # ---------------- signs
    for s in (-1, 1):
        J = lambda j, s=s: j if s > 0 else 16 - j                                                             # noqa: E731
        decal('heli', 'helireg', lambda u, v, s=s, J=J: on_skin(-2.2 - 1.0 * (u if s > 0 else 1 - u), J(3.1 - 4.6 * v), 0.0035), 12, 7)
        decal('heli', 'heliname', lambda u, v, s=s, J=J: on_skin((0.42 - 0.84 * u) if s > 0 else (-0.42 + 0.84 * u), J(-2.15 - 1.35 * v), 0.0035), 9, 5)

    return {
        'seat': [-SEAT_X, FLOOR, SEAT_Z], 'passenger': [SEAT_X, FLOOR, SEAT_Z],
        'rotor': list(MAST), 'rotorRadius': 4.15, 'tail': list(TAIL), 'tailRadius': 0.58,
        'lamps': [[0, 0.62, 1.42]], 'skid': 1.0, 'half': [1.1, 2.4], 'height': 2.8,
    }
