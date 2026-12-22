"""The speedboat: a deep-V sports runabout with a teak deck, wrap-round screen, tower and twin outboards."""
import math

import numpy as np
from vehicle_car import seat, steering_wheel
from mathutils import Vector
from vkit import (PIVOT, SHARP, bolts, box, box_between, cyl, decal, define, emit, fillet, flat, helix, lathe, loft, loft_mats, pchip, plate, rx, ry, rz, seam, sphere,
                  superellipse, torus, tube, xf)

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
    define('boat_black', '#2b2d31', metal=0.1, rough=0.58)
    define('boat_tube', '#2a2d31', metal=0.6, rough=0.35)
    define('boat_cowl', '#1d1f24', metal=0.3, rough=0.25)
    define('boat_dark', '#0b0b0c', metal=0.2, rough=0.8)
    define('boat_board', '#ffcf3a', metal=0.0, rough=0.3)
    define('boat_board2', '#e8432e', metal=0.0, rough=0.3)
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


def blade_section(r):
    """Propeller blade: round-tipped, skewed back."""
    c = 0.085 * math.sqrt(max(0.02, 1 - ((r - 0.1) / 0.088) ** 2)) + 0.012
    return [(0.006 * math.sin(math.tau * j / 10), c * math.cos(math.tau * j / 10) - (r - 0.05) * 0.25) for j in range(10)]


def smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def hull_side(z, f, s=1, out=0.0):
    """Point on the topsides: f 0 at the chine, 1 at the gunwale. Full amidships, flared towards the bow."""
    gx, gy, cx, cy, ky = sec(z)
    belly = 0.055 * (1 - smooth(0.0, 2.2, z)) - 0.16 * smooth(0.8, 2.6, z) * (1 - smooth(3.0, 3.45, z))
    x = cx + (gx - cx) * f + belly * math.sin(math.pi * f)
    return (s * (max(0.004, x) + out), cy + (gy - 0.085 - cy) * f, z)


def hull_flat(z, f, s=1, out=0.004):
    """Point on the topsides as built: straight between the points of the hull's rings, for signs that must not sink in."""
    fs = [1.0, 0.93, 0.80, 0.80 - 0.2 * (1 - smooth(-2.2, 2.75, z)), 0.45, 0.32, 0.22, 0.0]
    for a, b in zip(fs, fs[1:]):
        if b <= f <= a and a - b > 1e-6:
            t = (a - f) / (a - b)
            p, q = Vector(hull_side(z, a, s, out)), Vector(hull_side(z, b, s, out))
            return tuple(p + (q - p) * t)
    return hull_side(z, f, s, out)


def motor(side):
    s = 1 if side == 'l' else -1
    Mn, Pn = f'boat_motor_{side}', f'boat_prop_{side}'
    SHARP[Mn] = 40
    x = s * MOTOR_X
    PIVOT[Mn] = (x, 0.62, -3.04)
    PIVOT[Pn] = (x, -0.3, -3.66)
    emit(Mn, 'boat_black', box((0.2, 0.34, 0.14), (x, 0.56, -3.07), bevel=0.03))                                   # clamp bracket
    emit(Mn, 'boat_steel', cyl(0.03, 0.03, (x, 0.34, -3.12), (x, 0.8, -3.12), 10))                                 # swivel pin

    def oval(y, w, zf, zr, n=26, e=3.0):
        zc, hz = (zf + zr) / 2, (zf - zr) / 2
        ring = []
        for j in range(n):
            a = math.tau * j / n
            c, q = math.cos(a), math.sin(a)
            fz = math.copysign(abs(q) ** (2 / e), q)
            wx = w * (1 - 0.14 * max(0.0, -fz))                                                             # slimmer at the back
            ring.append((x + wx * math.copysign(abs(c) ** (2 / e), c), y, zc + hz * fz))
        return ring
    prof = [(0.775, 0.172, -3.15, -3.66), (0.79, 0.19, -3.125, -3.70), (0.86, 0.198, -3.115, -3.725), (0.95, 0.198, -3.115, -3.735), (1.04, 0.194, -3.125, -3.73),
            (1.13, 0.184, -3.145, -3.71), (1.2, 0.166, -3.175, -3.675), (1.245, 0.135, -3.225, -3.62), (1.265, 0.09, -3.29, -3.55), (1.27, 0.03, -3.38, -3.45)]
    yy = [0.775, 0.785, 0.80, 0.83, 0.86, 0.875, 0.9, 0.93, 0.96, 1.0, 1.04, 1.08, 1.12, 1.16, 1.195, 1.22, 1.24, 1.255, 1.264, 1.27]
    rows = [(y, *pchip([k[0] for k in prof], [k[1:] for k in prof], y)[0]) for y in yy]
    bm, names = loft_mats([oval(y, w, a_, b_) for y, w, a_, b_ in rows], lambda i, j: 'boat_stripe' if 0.86 <= yy[i] < 0.9 else 'boat_cowl')
    emit(Mn, names, bm, center=(x, 1.0, -3.42))
    emit(Mn, 'boat_cowl', loft([oval(1.27, 0.03, -3.38, -3.45), [(x, 1.271, -3.415)] * 26], cap0=False, cap1=False), center=(x, 0, -3.4))
    for y in (0.857, 0.903):
        w, a_, b_ = pchip([k[0] for k in prof], [k[1:] for k in prof], y)[0]
        emit(Mn, 'boat_chrome', tube(oval(y, w + 0.001, a_ + 0.001, b_ - 0.001), 0.004, 6, closed=True))
    for q in (-1, 1):                                                                                        # air intakes at the back of the cowl
        for k in range(4):
            emit(Mn, 'boat_dark', box((0.012, 0.012, 0.09), (x + q * (0.171 - 0.006 * k), 1.0 + 0.03 * k, -3.62), bevel=0.004, M=ry(q * 0.16)))
        decal('boat', 'motor', (lambda u, v, q=q: (x + q * (0.2005 - 0.06 * max(0, 0.5 - v) ** 1.6), 1.005 - 0.07 * v, (-3.2 - 0.36 * u) if q > 0 else (-3.56 + 0.36 * u))), 3, 4, on=Mn, pivot=PIVOT[Mn])
    emit(Mn, 'boat_black', loft([oval(0.7, 0.12, -3.2, -3.58), oval(0.73, 0.16, -3.16, -3.65), oval(0.775, 0.176, -3.145, -3.67)]))                       # tray under the cowl
    leg = [(-0.12, 0.035, -3.3, -3.56), (0.1, 0.045, -3.28, -3.54), (0.35, 0.058, -3.25, -3.52), (0.55, 0.075, -3.22, -3.54), (0.71, 0.11, -3.2, -3.58)]
    ly = np.linspace(-0.12, 0.71, 12)
    emit(Mn, 'boat_black', loft([oval(y, *pchip([k[0] for k in leg], [k[1:] for k in leg], y)[0], n=18, e=2.1) for y in ly]))                             # leg
    emit(Mn, 'boat_black', xf(plate([(-0.02, -3.18), (0.02, -3.18), (0.13, -3.36), (0.15, -3.72), (0.09, -3.8), (-0.09, -3.8), (-0.15, -3.72), (-0.13, -3.36)], -0.1, -0.084, bevel=0.005, plane='xz'), t=(x, 0, 0)))      # cavitation plate
    emit(Mn, 'boat_black', lathe([(0.0, -3.13), (0.03, -3.15), (0.055, -3.2), (0.069, -3.28), (0.071, -3.5), (0.062, -3.6)], 20, 'Z', at=(x, -0.3, 0)), recalc=False)      # gear case
    emit(Mn, 'boat_black', plate([(-3.24, -0.34), (-3.56, -0.34), (-3.52, -0.5), (-3.47, -0.58), (-3.4, -0.58)], x - 0.011, x + 0.011, bevel=0.007))   # skeg
    for q in (-1, 1):                                                                                        # trim rams, clamp bolts, cooling slots
        emit(Mn, 'boat_chrome', cyl(0.014, 0.014, (x + q * 0.075, 0.44, -3.09), (x + q * 0.06, 0.5, -3.24), 10))
        emit(Mn, 'boat_black', cyl(0.024, 0.024, (x + q * 0.08, 0.41, -3.02), (x + q * 0.072, 0.455, -3.13), 12))
        bolts(Mn, 'boat_steel', [(x + q * 0.1, y, -3.07) for y in (0.44, 0.52, 0.66)], (q, 0, 0), 0.014, 0.008)
        for k in range(3):
            emit(Mn, 'boat_dark', box((0.006, 0.05, 0.008), (x + q * 0.047, -0.03, -3.34 - 0.025 * k), bevel=0.0))
    # propeller
    emit(Pn, 'boat_steel', lathe([(0.058, -3.6), (0.05, -3.72), (0.02, -3.78), (0.0, -3.785)], 12, 'Z', at=(x, -0.3, 0)), recalc=True)
    for k in range(3):
        b = loft([[(t - 0.05 * (r - 0.05) + 0.9 * zz * (0.75 - 2.2 * r), r, zz) for t, zz in blade_section(r)] for r in np.linspace(0.045, 0.185, 8)])
        xf(b, M=rz(math.tau * k / 3), t=(x, -0.3, -3.67))
        emit(Pn, 'boat_steel', b)


def build_boat():
    palette()
    B = 'boat_body'
    SHARP[B] = 38

    # ---------------- hull skin: gunwale, rub rail, topsides, boot stripe, bottom
    zs = list(np.linspace(STERN, 3.0, 32)) + [3.12, 3.22, 3.32, 3.4, BOW]
    rings, F = [], []
    for z in zs:
        gx, gy, cx, cy, ky = sec(z)
        ix, iy = inner(z)
        k = min(1.0, gx / 0.3)
        taper = 1 - smooth(-2.2, 2.75, z)
        f1, f0 = 0.80, 0.80 - 0.2 * taper                                                                  # accent band, running out towards the bow
        fs = [0.93, f1, f0 + 0.0001, 0.45, 0.32, 0.22]
        half = [(ix, iy), (gx - 0.02 * k, gy + 0.018), (gx, gy), (gx + 0.024 * k, gy - 0.016), (gx + 0.026 * k, gy - 0.05), (gx + 0.004 * k, gy - 0.075), (hull_side(z, 1.0)[0], gy - 0.085)]
        half += [hull_side(z, f)[:2] for f in fs]
        hx_, hy_ = hull_side(z, 0.0)[:2]
        half += [(cx + 0.018 * k, cy + 0.006), (cx + 0.016 * k, cy - 0.012), (max(0.0, cx - 0.07 * k), cy - 0.016 - 0.0 * k)]                          # chine, turned down to throw the spray out
        bx, by = max(0.0, cx - 0.07 * k), cy - 0.016
        for q in (0.36, 0.68):                                                                             # two lifting strakes
            x0, y0 = bx * (1 - q), by + (ky - by) * q
            half += [(x0 + 0.02 * k, y0 + (by - ky) * 0.02 / max(bx, 0.05)), (x0 + 0.012 * k, y0 - 0.02 * k), (x0 - 0.03 * k, y0 - 0.012 * k + (ky - by) * 0.03 / max(bx, 0.05) * 0.5)]
        F.append((z, half))
        rings.append([(a, b, z) for a, b in half] + [(0.0, ky, z)] + [(-a, b, z) for a, b in half[::-1]])
    nh = len(F[0][1])
    band = ['boat_hull', 'boat_hull', 'boat_black', 'boat_black', 'boat_black', 'boat_black', 'boat_hull', 'boat_hull', 'boat_paint2', 'boat_hull', 'boat_hull', 'boat_hull', 'boat_stripe'] + ['boat_stripe', 'boat_paint'] + ['boat_paint'] * 7
    band = [('boat_paint' if m == 'boat_paint2' else m) for m in band][:nh]
    bm, names = loft_mats(rings, lambda i, j: (band + band[::-1])[j], closed=False)
    emit(B, names, bm, center=(0, 0.4, 0), recalc=True)
    tr = rings[0]
    emit(B, 'boat_hull', loft([tr[1:-1], [(0.0, 0.3, STERN)] * (len(tr) - 2)], cap0=False, cap1=False), center=(0, 0.3, 0))      # transom
    for s in (-1, 1):
        emit(B, 'boat_chrome', tube([(p[2][0] * s + s * 0.027, p[2][1] - 0.033, z) for z, p in F if z < 3.3], 0.0075, 8))    # bright strip in the rub rail
        seam(B, 'boat_stripe', [hull_side(z, 0.80 - 0.2 * (1 - smooth(-2.2, 2.75, z)) - 0.045, s, 0.001) for z in np.linspace(-2.95, 2.2, 44)], 0.005)
        # engine room vents, bilge outlets, fuel cap
        for k in range(4):
            c = hull_side(-2.35 + 0.085 * k, 0.92, s)
            emit(B, 'boat_chrome', box((0.012, 0.05, 0.06), c, bevel=0.005, M=rx(0.35)))
            emit(B, 'boat_dark', box((0.016, 0.034, 0.042), c, bevel=0.004, M=rx(0.35)))
        for z in (-2.7, -0.4):
            c = Vector(hull_side(z, 0.33, s))
            emit(B, 'boat_chrome', cyl(0.024, 0.02, c - Vector((s * 0.01, 0, 0)), c + Vector((s * 0.012, 0, 0)), 16))
            emit(B, 'boat_dark', cyl(0.013, 0.013, c, c + Vector((s * 0.0135, 0, 0)), 12))
        decal('boat', 'boatname', lambda u, v, s=s: hull_flat((-1.35 - 1.05 * u) if s > 0 else (-2.4 + 1.05 * u), 0.555 - 0.3 * v, s, 0.006), 12, 7)
        decal('boat', 'boatreg', lambda u, v, s=s: hull_flat((2.3 - 0.95 * u) if s > 0 else (1.35 + 0.95 * u), 0.69 - 0.2 * v, s, 0.009), 14, 7)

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
    for k in range(3):                                                                                       # sun pad in three cushions
        x = -0.575 + 0.575 * k
        emit(B, 'boat_seat', box((0.565, 0.115, 0.68), (x, 0.815, -2.57), bevel=0.05, seg=4))
        emit(B, 'boat_trim', tube(fillet([(x + a * 0.255, 0.868, -2.57 + b * 0.312) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1), (1, -1))], 0.05, 5)[:-6], 0.0055, 6))
    hy = lambda z: inner(z)[1] + 0.05 * inner(z)[0]                                                          # noqa: E731  crown of the deck
    emit(B, 'boat_white', loft([[(sx * (0.29 - 0.16 * (z - 2.0)) * w, hy(z) + dy, z) for sx, w, dy in ((1, 1.0, -0.03), (1, 1.0, 0.022), (1, 0.93, 0.034), (-1, 0.93, 0.034), (-1, 1.0, 0.022), (-1, 1.0, -0.03))] for z in np.linspace(2.0, 2.52, 8)]))   # fore hatch
    emit(B, 'boat_glass', loft([[(sx * (0.29 - 0.16 * (z - 2.0)) * 0.74, hy(z) + 0.036, z) for sx in (1, 0.33, -0.33, -1)] for z in np.linspace(2.07, 2.45, 6)], closed=False), center=(0, -5, 2.2))
    emit(B, 'boat_chrome', box((0.1, 0.02, 0.03), (0, hy(2.03) + 0.042, 2.03), bevel=0.008))
    # bow roller with an anchor, stern light, horn, flag
    by = inner(3.2)[1] + 0.02
    emit(B, 'boat_chrome', box((0.09, 0.02, 0.5), (0, by + 0.012, 3.32), bevel=0.006))
    for s in (-1, 1):
        emit(B, 'boat_chrome', box((0.008, 0.06, 0.16), (s * 0.042, by + 0.04, 3.52), bevel=0.003))
    emit(B, 'boat_black', cyl(0.024, 0.024, (-0.038, by + 0.035, 3.55), (0.038, by + 0.035, 3.55), 14))
    emit(B, 'boat_steel', tube([(0, by + 0.065, 3.1), (0, by + 0.07, 3.5), (0, by - 0.02, 3.62), (0, by - 0.13, 3.6)], 0.014, 10))
    for s in (-1, 1):
        emit(B, 'boat_steel', loft([[(s * 0.01, by - 0.13, 3.62), (s * 0.01, by - 0.12, 3.59), (s * 0.02, by - 0.11, 3.6)], [(s * 0.1, by - 0.06, 3.53), (s * 0.1, by - 0.045, 3.5), (s * 0.11, by - 0.04, 3.52)], [(s * 0.13, by + 0.0, 3.47), (s * 0.13, by + 0.004, 3.465), (s * 0.133, by + 0.004, 3.47)]]))
    emit(B, 'boat_steel', cyl(0.05, 0.045, (0, by - 0.01, 3.0), (0, by + 0.07, 3.0), 18))                             # windlass
    emit(B, 'boat_chrome', cyl(0.036, 0.036, (0, by + 0.07, 3.0), (0, by + 0.078, 3.0), 18))
    pole = [(-0.7, 0.76, -2.93), (-0.7, 1.42, -3.13)]
    emit(B, 'boat_chrome', tube(pole, 0.009, 8))
    emit(B, 'boat_chrome', sphere(0.018, pole[1], 10))
    rows = []
    for i in range(13):                                                                                      # a pennant, blown back
        u = i / 12
        rows.append([(-0.7 + 0.035 * math.sin(u * 8.5) * (0.3 + u), 1.39 - 0.02 * u - (0.27 - 0.17 * u) * k / 4 - 0.05 * u * u, -3.115 - 0.44 * u + 0.05 * k / 4 * (1 - u)) for k in range(5)])
    for side_ in (0, 1):
        bm, names = loft_mats([[(px + (0.002 if side_ else -0.002), py, pz) for px, py, pz in r] for r in rows], lambda i, j: 'boat_paint' if i in (3, 4) else 'boat_board', closed=False)
        emit(B, names, bm, center=(-0.7 + (-3 if side_ else 3), 1.3, -3.3))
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
        emit(B, 'boat_chrome', tube(fillet(rail[:2] + [rail[2]], 0.12, 4)[:-1] + rail[2:], 0.017, 12, cap=True))
        for z in (1.2, 1.9, 2.55, 3.05):
            ix, iy = inner(z)
            emit(B, 'boat_chrome', cyl(0.013, 0.013, (s * (ix + 0.04), iy, z), (s * (ix + 0.04), iy + 0.27 + 0.02 * (z - 0.6), z), 10))
            emit(B, 'boat_chrome', cyl(0.028, 0.024, (s * (ix + 0.04), iy - 0.004, z), (s * (ix + 0.04), iy + 0.012, z), 14))
        for z in (2.75, -2.6):
            ix, iy = inner(z)
            c = (s * (ix + 0.05), iy + 0.03, z)
            emit(B, 'boat_chrome', box((0.035, 0.02, 0.16), (c[0], c[1] + 0.035, c[2]), bevel=0.008))
            emit(B, 'boat_chrome', cyl(0.012, 0.012, (c[0], c[1] - 0.02, c[2] - 0.035), (c[0], c[1] + 0.03, c[2] - 0.035), 6))
            emit(B, 'boat_chrome', cyl(0.012, 0.012, (c[0], c[1] - 0.02, c[2] + 0.035), (c[0], c[1] + 0.03, c[2] + 0.035), 6))
        ix, iy = inner(2.95)
        emit(B, 'boat_navr' if s > 0 else 'boat_navg', box((0.05, 0.035, 0.09), (s * (ix - 0.02), iy + 0.03, 2.95), bevel=0.012))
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
    hx = -SEAT_X
    def con(p):                                                                                              # narrower at the foot, where the hull closes in
        lim = inner(p.z)[0] - 0.13 + 0.07 * min(1, max(0, (p.y - FLOOR) / 0.6))
        return (math.copysign(min(abs(p.x), lim), p.x), p.y, p.z + (0.78 - p.y) * 0.14)
    for s in (-1, 1):
        emit(B, 'boat_white', box_between((min(s * 0.13, s * 0.93), FLOOR, 0.72), (max(s * 0.13, s * 0.93), 0.76, 1.14), bevel=0.045, seg=4, fn=con))        # two consoles with a way through
        emit(B, 'boat_black', box_between((s * 0.53 - 0.38, 0.752, 0.66), (s * 0.53 + 0.38, 0.785, 1.14), bevel=0.012, seg=3))
        emit(B, 'boat_dark', box((0.3, 0.2, 0.012), (s * 0.5, 0.52, 0.765 if s > 0 else 0.765), bevel=0.004, M=rx(-0.14)))        # glove box / knee pad
        emit(B, 'boat_chrome', box((0.07, 0.016, 0.016), (s * 0.5, 0.585, 0.752), bevel=0.005))
    emit(B, 'boat_white', box_between((-0.14, FLOOR, 0.98), (0.14, 0.76, 1.12), bevel=0.02))                         # door to the fore cabin
    seam(B, 'boat_black', [(-0.11, FLOOR + 0.03, 0.979), (-0.11, 0.72, 0.979), (0.11, 0.72, 0.979), (0.11, FLOOR + 0.03, 0.979)], 0.004)
    emit(B, 'boat_chrome', sphere(0.014, (0.08, 0.46, 0.975), 10))
    pm, pt = rx(0.5), (hx, 0.865, 0.76)
    emit(B, 'boat_black', xf(box((0.56, 0.21, 0.09), bevel=0.04, seg=4), M=pm, t=pt))                                 # instrument pod
    down = pm @ Vector((0, -1, 0))
    decal('boat', 'helmdials', flat(pm @ Vector((0, 0.01, -0.0465)) + Vector(pt), (-1, 0, 0), down, 0.46, 0.158), glow=True)
    emit(B, 'boat_chrome', xf(tube(fillet([(-0.24, 0.09, -0.044), (0.24, 0.09, -0.044), (0.24, -0.072, -0.044), (-0.24, -0.072, -0.044), (-0.24, 0.091, -0.044)], 0.03, 5), 0.0045, 6), M=pm, t=pt))
    for k in range(6):
        emit(B, 'boat_steel', box((0.028, 0.012, 0.03), (hx - 0.13 + 0.052 * k, 0.79, 0.69), bevel=0.004, M=rx(0.2)))      # switches
        emit(B, 'boat_screen', box((0.012, 0.004, 0.006), (hx - 0.13 + 0.052 * k, 0.798, 0.682)))
    pt2 = (SEAT_X, 0.89, 0.78)
    emit(B, 'boat_black', xf(box((0.36, 0.23, 0.05), bevel=0.016, seg=3), M=pm, t=pt2))                               # chart plotter
    decal('boat', 'nav', flat(pm @ Vector((0, 0, -0.0265)) + Vector(pt2), (-1, 0, 0), down, 0.31, 0.175), glow=True)
    emit(B, 'boat_black', cyl(0.05, 0.03, (SEAT_X, 0.78, 0.82), (SEAT_X, 0.86, 0.8), 14))
    for x in (0.2, 0.78):                                                                                    # cup holders
        emit(B, 'boat_chrome', torus(0.042, 0.006, 22, 6, 'Y', at=(x, 0.787, 0.72)))
        emit(B, 'boat_dark', cyl(0.04, 0.04, (x, 0.78, 0.72), (x, 0.788, 0.72), 18))
    # compass on the dash
    emit(B, 'boat_black', lathe([(0.05, 0.0), (0.046, 0.02), (0.03, 0.03), (0, 0.03)], 20, 'Y', at=(hx, 0.955, 0.86)))
    emit(B, 'boat_glass', sphere(0.034, (hx, 0.985, 0.86), 16))
    emit(B, 'boat_screen', cyl(0.024, 0.024, (hx, 0.98, 0.86), (hx, 0.984, 0.86), 16))
    col = (hx, 0.71, 0.49)
    emit(B, 'boat_black', cyl(0.03, 0.03, (hx, 0.61, 0.74), col, 14))
    emit(B, 'boat_black', sphere(0.05, (hx, 0.615, 0.72), 14))
    ax = steering_wheel('boat_steer', col, (0.0, 0.1, -0.22), 'boat', r=0.18)
    emit(B, 'boat_black', box((0.1, 0.06, 0.2), (hx - 0.36, 0.72, 0.4), bevel=0.02))                                   # throttle box
    for d in (-0.025, 0.025):
        emit(B, 'boat_chrome', tube([(hx - 0.36 + d, 0.74, 0.4), (hx - 0.36 + d, 0.9, 0.46)], 0.011, 6))
        emit(B, 'boat_black', sphere(0.024, (hx - 0.36 + d, 0.91, 0.465), 10))
    seat(B, SEAT_X, SEAT_Z, FLOOR, 'boat', base=0.16)
    seat(B, -SEAT_X, SEAT_Z, FLOOR, 'boat', base=0.16)
    for s in (-1, 1):
        emit(B, 'boat_chrome', tube(fillet([(s * SEAT_X - 0.14, 0.75, -0.335), (s * SEAT_X - 0.14, 0.78, -0.4), (s * SEAT_X + 0.14, 0.78, -0.4), (s * SEAT_X + 0.14, 0.75, -0.335)], 0.04, 5), 0.012, 10))      # grab rail behind the seat
    # rear lounge
    emit(B, 'boat_white', box_between((-0.92, FLOOR, -2.14), (0.92, 0.42, -1.62), bevel=0.03))
    for k in range(4):                                                                                       # rear lounge in four places
        x = -0.672 + 0.448 * k
        emit(B, 'boat_seat', box((0.44, 0.13, 0.52), (x, 0.465, -1.86), bevel=0.055, seg=4))
        emit(B, 'boat_seat', xf(box((0.44, 0.4, 0.13), (0, 0.2, 0), bevel=0.055, seg=4), M=rx(-0.18), t=(x, 0.5, -2.08)))
        for h in (0.12, 0.2, 0.28):
            emit(B, 'boat_trim', xf(tube([(-0.15, h, 0.066), (0.15, h, 0.066)], 0.0045, 6), M=rx(-0.18), t=(x, 0.5, -2.08)))
    for s in (-1, 1):                                                                                        # speakers, courtesy lamps, grab handles along the liners
        for z in (-1.35, 0.35):
            c = Vector((s * (inner(z)[0] - 0.035), 0.5, z))
            emit(B, 'boat_black', cyl(0.075, 0.072, c, c - Vector((s * 0.014, 0, 0)), 22))
            emit(B, 'boat_chrome', torus(0.075, 0.005, 26, 6, 'X', at=c - Vector((s * 0.012, 0, 0))))
        for z in (-0.9, -0.1):
            c = (s * (inner(z)[0] - 0.09), FLOOR + 0.13, z)
            emit(B, 'boat_screen', box((0.014, 0.016, 0.08), c, bevel=0.005))
        h0 = inner(-0.6)[0] - 0.02
        emit(B, 'boat_chrome', tube(fillet([(s * h0, 0.68, -0.45), (s * (h0 - 0.05), 0.68, -0.47), (s * (h0 - 0.05), 0.68, -0.75), (s * h0, 0.68, -0.77)], 0.03, 5), 0.011, 10))
    # cool box and a coiled line
    emit(B, 'boat_paint', box((0.42, 0.25, 0.3), (0.55, FLOOR + 0.13, -1.25), bevel=0.03, seg=3))
    emit(B, 'boat_white', box((0.45, 0.06, 0.33), (0.55, FLOOR + 0.275, -1.25), bevel=0.022, seg=3))
    for k, rr in enumerate((0.13, 0.125, 0.1)):
        emit(B, 'boat_stripe', torus(rr, 0.014, 30, 8, 'Y', at=(-0.62, FLOOR + 0.016 + 0.024 * k, -1.3)))

    # ---------------- tower
    for s in (-1, 1):
        f = inner(0.15)
        r = inner(-1.0)
        peak = (s * 0.82, 1.98, -0.75)
        emit(B, 'boat_tube', tube(fillet([(s * (f[0] + 0.03), f[1], 0.15), (s * 0.9, 1.75, -0.45), peak], 0.3, 9), 0.034, 14))
        emit(B, 'boat_tube', tube(fillet([(s * (r[0] + 0.03), r[1], -1.0), (s * 0.9, 1.7, -0.95), peak], 0.25, 9), 0.034, 14))
        emit(B, 'boat_tube', tube([(s * 0.96, 1.3, -0.08), (s * 0.98, 1.25, -0.98)], 0.022, 8))
        emit(B, 'boat_tube', sphere(0.0365, peak, 14))
        for q in (f, r):                                                                                     # feet
            zq = 0.15 if q is f else -1.0
            emit(B, 'boat_chrome', cyl(0.06, 0.05, (s * (q[0] + 0.03), q[1] - 0.005, zq), (s * (q[0] + 0.03), q[1] + 0.02, zq), 20))
        prof = [(0.0, -0.13), (0.045, -0.125), (0.08, -0.09), (0.095, -0.03), (0.098, 0.03), (0.092, 0.05)]
        for d in (1, -1):                                                                                    # bullet speakers, forwards and back
            at = (s * 0.68, 1.85, -0.75 + d * 0.13)
            emit(B, 'boat_black', lathe([(q_, h * d) for q_, h in prof], 24, 'Z', at=at))
            emit(B, 'boat_chrome', torus(0.092, 0.007, 28, 8, 'Z', at=(at[0], at[1], at[2] + 0.05 * d)))
            emit(B, 'boat_dark', lathe([(0.088, 0.046 * d), (0.03, 0.03 * d), (0.026, 0.045 * d), (0.0, 0.052 * d)], 22, 'Z', at=at), center=(at[0], at[1], at[2] - d))
        emit(B, 'boat_black', cyl(0.02, 0.02, (s * 0.68, 1.92, -0.75), (s * 0.68, 2.01, -0.76), 10))
    emit(B, 'boat_tube', tube(fillet([(-0.82, 1.98, -0.75), (-0.6, 2.04, -0.78), (0.6, 2.04, -0.78), (0.82, 1.98, -0.75)], 0.15, 6), 0.034, 14))
    emit(B, 'boat_black', box((0.95, 0.024, 0.4), (0, 2.078, -0.8), bevel=0.01))                                     # hard top
    seam(B, 'boat_chrome', fillet([(-0.46, 2.09, -0.62), (0.46, 2.09, -0.62), (0.46, 2.09, -0.98), (-0.46, 2.09, -0.98), (-0.46, 2.09, -0.62)], 0.03, 5), 0.004)
    emit(B, 'boat_chrome', cyl(0.014, 0.011, (0, 2.08, -0.9), (0, 2.22, -0.92), 12))                               # all-round light
    emit(B, 'boat_lamp', sphere(0.03, (0, 2.24, -0.92), 12))
    emit(B, 'boat_white', lathe([(0.0, 0.0), (0.1, 0.0), (0.11, 0.02), (0.1, 0.055), (0.06, 0.075), (0.0, 0.08)], 26, 'Y', at=(0.27, 2.09, -0.82)))      # radar dome
    emit(B, 'boat_hull', tube([(-0.3, 2.09, -0.9), (-0.31, 2.95, -1.12)], 0.006, 8))                                 # aerial
    emit(B, 'boat_black', cyl(0.016, 0.012, (-0.3, 2.08, -0.9), (-0.302, 2.17, -0.92), 10))
    for x in (-0.33, -0.11, 0.11, 0.33):
        emit(B, 'boat_black', box((0.19, 0.06, 0.04), (x, 2.035, -0.585), bevel=0.012))
        for q in (-0.05, 0.0, 0.05):
            emit(B, 'boat_chrome', torus(0.02, 0.003, 16, 6, 'Z', at=(x + q, 2.035, -0.562)))
            emit(B, 'boat_lamp', sphere(0.012, (x + q, 2.035, -0.566), 8))
    # wakeboard in a rack on the port side
    ring_z = np.linspace(-1.42, -0.12, 20)
    bd = []
    for z in ring_z:
        t = (z + 0.77) / 0.65
        w = 0.2 * (1 - abs(t) ** 3.2) ** 0.5 + 0.004
        bd.append([(1.075 + a_ + 0.05 * t * t, 1.42 + b_, z) for a_, b_, _ in [(q[1] * 0.012 / max(w, 1e-3), q[0], 0) for q in superellipse(w, w, w, 16, 2.0)]])
    bm, names = loft_mats(bd, lambda i, j: 'boat_board2' if i in (4, 5, 13, 14) else 'boat_board')
    emit(B, names, bm, center=(1.075, 1.42, -0.77))
    for z in (-0.5, -1.0):
        emit(B, 'boat_tube', tube(fillet([(0.93, 1.27, z), (1.13, 1.19, z), (1.15, 1.32, z)], 0.04, 5), 0.013, 10))
        emit(B, 'boat_black', box((0.1, 0.03, 0.15), (1.02, 1.42, z + 0.0), bevel=0.012))

    motor('l')
    motor('r')
    return {
        'seat': [-SEAT_X, FLOOR + 0.06, SEAT_Z], 'passenger': [SEAT_X, FLOOR + 0.06, SEAT_Z],
        'steer': list(col), 'steerAxis': [0.0, ax[1], ax[2]],
        'motors': [[MOTOR_X, 0.62, -3.04], [-MOTOR_X, 0.62, -3.04]], 'props': [[MOTOR_X, -0.3, -3.66], [-MOTOR_X, -0.3, -3.66]],
        'lamps': [[0.3, 2.03, -0.55], [-0.3, 2.03, -0.55]],
        'half': [1.15, 3.6], 'height': 2.15, 'floor': FLOOR,
    }
