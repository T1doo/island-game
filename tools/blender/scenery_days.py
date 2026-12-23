"""七日滩: the round place on the sand of 月牙湾 where every day of the week is another one. What always stands there, and
the sets of the evenings with sky lanterns, with the bonfire and with the long table (the others: scenery_days2.py).

`dayRing`: origin in the middle of the place at the height of its floor, +X east, +Z to the sea. Nine bamboo poles on the
ellipse RX x RZ, silk banners, garlands of pennants and paper lanterns; open towards the sea. POLES and LAMPS are written
down again in src/world/SevenDays.ts.
`dayBoard`: two red posts with a tiled roof and a beam at y = 2.42 for the seven plaques (they hang in front of it, +Z).
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, out
from scenery_camp import BRASS, BRASS_D
from scenery_mountain import GOLD, LACQUER, LACQUER_D
from scenery_newyear import BAMBOO, tiled_roof
from scenery_props import bind
from scenery_tower import beam
from skit import DARK, IRON, ROPE, WARM, WHITE, WOOD_DARK, WOOD_PALE, lathe, rope, sheet, sphere, torus

#: small round things keep smooth sides
ROUND = dict(custom_normals=False, sharp_angle=68)
RX, RZ = 17.0, 9.2
#: where the poles stand, degrees from +X towards the sea; the gap round 90 is the view, the one at 225 the way in
ANGLES = [35, 8, -20, -47, -74, -101, -149, -176, 157, 137]
#: silk of the banners, one for each day and the first ones again
SILKS = [hexc(c) for c in ('#d8452f', '#2f8f9b', '#e2a02c', '#c9356a', '#3f7d4a', '#7a4fa0', '#e06a2b')]
PAPER = [hexc(c) for c in ('#ffd9a0', '#ff9a62', '#ffe9b8', '#ff7d5a', '#ffc46e')]
CLAY = hexc('#a5583a')
CELADON = hexc('#8fb8a4')
CREAM = hexc('#f1e8d6')
INK = hexc('#241d1b')


def ground(x, z):
    """How the sand lies under the place, roughly, against its middle: it falls to the sea."""
    return -0.075 * z + 0.012 * x


def curve(pts, k=6):
    """A smooth line through the points."""
    out_ = []
    for i in range(len(pts) - 1):
        a, b, c, d = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
        for t in np.linspace(0, 1, k)[:-1]:
            out_.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out_.append(pts[-1])
    return out_


def paper_lantern(solid, glow, c, r, col, squash=0.86, n=16, m=8, tassel=True):
    """A paper lantern with bamboo hoops; brightest in the middle."""
    rows = []
    for i in range(m + 1):
        a = -1.15 + 2.3 * i / m
        hoop = i % 2 == 0
        q = r * math.cos(a) * (1.0 if hoop else 0.965)
        heat = 0.62 + 0.38 * math.cos(a) ** 2
        cc = shade(mix(col, (1, 0.95, 0.82), 0.25 * heat), heat * (0.86 if hoop else 1.0))
        rows.append([glow.add(v3(c[0] + q * math.cos(k * math.tau / n), c[1] + r * squash * math.sin(a), c[2] + q * math.sin(k * math.tau / n)), v3(math.cos(k * math.tau / n), 0, math.sin(k * math.tau / n)), cc) for k in range(n)])
    for a, b in zip(rows, rows[1:]):
        for k in range(n):
            glow.quad(a[k], b[k], b[(k + 1) % n], a[(k + 1) % n])
    e, y = r * math.cos(1.15), r * squash * math.sin(1.15)
    for s in (1, -1):
        p = [(e * 1.02, s * y - 0.012), (e * 1.14, s * y), (e * 1.02, s * y + 0.018), (0.0, s * y + 0.02)]
        lathe(solid, p, 10, WOOD_DARK, at=tuple(c))
    cylinder(solid, v3(c[0], c[1] + y, c[2]), v3(c[0], c[1] + y + r * 0.5, c[2]), 0.005, 0.005, 4, ROPE)
    if tassel:
        for k in range(5):
            a = k * math.tau / 5
            cylinder(solid, v3(c[0], c[1] - y, c[2]), v3(c[0] + 0.02 * math.cos(a), c[1] - y - r * 1.1, c[2] + 0.02 * math.sin(a)), 0.007, 0.005, 4, shade(hexc('#c4372a'), 0.9 + 0.1 * (k % 2)))


def pole_at(i):
    a = math.radians(ANGLES[i])
    x, z = RX * math.cos(a), RZ * math.sin(a)
    n = norm(v3(-x / RX, 0, -z / RZ))
    return x, z, n


HANG = 4.05


def ring(emit):
    bamboo, solid, glow, canvas = MB(), MB(), MB(), MB()
    rng = random.Random(77)
    tops = []
    for i in range(len(ANGLES)):
        x, z, n = pole_at(i)
        g = ground(x, z)
        base = v3(x, 0, z)
        side = v3(n[2], 0, -n[0])
        # the bamboo leans out a little and bows in at the tip, where the banner hangs
        pts = curve([base + UP * (g - 0.7), base + UP * 1.4, base - n * 0.06 + UP * 3.1, base - n * 0.02 + UP * 4.5, base + n * 0.32 + UP * 5.35, base + n * 0.95 + UP * 5.72, base + n * 1.45 + UP * 5.62], 7)
        m = len(pts)
        tube(bamboo, pts, [0.062 - 0.045 * (k / (m - 1)) ** 1.2 for k in range(m)], 11, [shade(BAMBOO, 0.84 + 0.18 * (k / m) + 0.04 * (i % 3)) for k in range(m)], [(0, 0)] * m)
        for k in range(2, m - 4, 3):
            d = norm(pts[k + 1] - pts[k])
            r = 0.062 - 0.045 * (k / (m - 1)) ** 1.2
            cylinder(bamboo, pts[k] - d * 0.012, pts[k] + d * 0.012, r * 1.13, r * 1.13, 11, shade(BAMBOO, 0.7), cap=False)
        # stones bedded round its foot
        for k in range(9):
            a = k * math.tau / 9 + rng.uniform(-0.15, 0.15)
            q = 0.23 + 0.05 * (k % 2)
            sx, sz = x + q * math.cos(a), z + q * math.sin(a)
            sphere(solid, (sx, ground(sx, sz) + 0.02, sz), rng.uniform(0.1, 0.15), shade(hexc('#9a9184'), rng.uniform(0.8, 1.08)), 9, squash=(1, 0.66, 0.9))
        # silk banner: two widths of colour, weighted by a turned rod, with a tassel at each end
        col, trim = SILKS[i % 7], mix(SILKS[i % 7], (1, 0.86, 0.5), 0.55)
        top = base + n * 1.18
        w, y1, y0 = 0.27, 5.46, 3.0
        rod0, rod1 = top - side * (w + 0.05), top + side * (w + 0.05)
        cylinder(solid, rod0 + UP * y1, rod1 + UP * y1, 0.014, 0.014, 7, WOOD_DARK)
        for s in (-1, 1):
            cylinder(solid, top + side * s * w + UP * y1, base + n * 1.2 + UP * 5.7, 0.005, 0.005, 4, ROPE)
        def cloth(u, v, top=top, side=side, n=n):
            sway = 0.05 * math.sin(v * 5.2 + i) * v
            return top + side * ((u - 0.5) * 2 * w * (1 - 0.06 * v)) + UP * (y1 + (y0 - y1) * v) + n * sway
        def dye(u, v, col=col, trim=trim):
            if abs(u - 0.5) > 0.4 or v < 0.03 or v > 0.965:
                return trim
            return shade(col, 1.06 - 0.2 * v)
        sheet(canvas, cloth, 10, 16, dye, uv=lambda u, v: (-1.0, 0.0), wind=lambda u, v, i=i: (0.13 * v * v, i * 1.7), flat=True)
        cylinder(solid, rod0 + UP * y0, rod1 + UP * y0, 0.016, 0.016, 7, WOOD_DARK)
        tops.append(base - n * 0.03 + UP * HANG)
        bind(solid, tops[-1], (0, 1, 0), 0.045, 4, 0.009)
    # garlands from pole to pole, but not across the view and the way in
    lamps = []
    for i in range(len(ANGLES) - 1):
        if ANGLES[i] == -101:
            continue
        a, b = tops[i], tops[i + 1]
        L = float(np.linalg.norm(b - a))
        sag = 0.1 * L
        line = lambda t, a=a, b=b, sag=sag: a + (b - a) * t - UP * sag * 4 * t * (1 - t)
        tube(solid, [line(t) for t in np.linspace(0, 1, 15)], [0.009] * 15, 4, [shade(ROPE, 0.95)] * 15, [(0, 0)] * 15)
        k = max(2, round(L / 2.6))
        for j in range(k):
            p = line((j + 0.5) / k)
            r = (0.19, 0.24, 0.16)[(i + j) % 3]
            c = p - UP * (r * 1.35)
            paper_lantern(solid, glow, c, r, PAPER[(i * 2 + j) % 5])
            lamps.append((round(float(c[0]), 2), round(float(c[1]), 2), round(float(c[2]), 2)))
        d = norm((b - a) * v3(1, 0, 1))
        f = round(L / 0.4)
        for j in range(f):
            t = (j + 0.5) / f
            if min(abs(t - (q + 0.5) / k) for q in range(k)) * L < 0.3:
                continue
            p, col = line(t), SILKS[(i * 3 + j) % 7]
            sheet(canvas, lambda u, v, p=p, d=d: p + d * ((u - 0.5) * 0.25 * (1 - v)) - UP * 0.29 * v, 2, 4, lambda u, v, col=col: shade(col, 1.05 - 0.15 * v), wind=lambda u, v, i=i, j=j: (0.05 * v, i + j * 0.6))
    print('LAMPS', lamps)
    print('POLES', [(round(float(pole_at(i)[0]), 2), round(float(pole_at(i)[1]), 2)) for i in range(len(ANGLES))])
    out(emit, 'dayRing', tri_bamboo=bamboo, solid=solid, glow=glow, canvas=canvas)


def board(emit):
    planks, solid = MB(), MB()
    X = 1.86
    for s in (-1, 1):
        lathe(solid, [(0.2, -0.5), (0.2, 0.05), (0.21, 0.1), (0.17, 0.2), (0.13, 0.24)], 16, hexc('#8d857a'), at=(s * X, 0, 0))
        lathe(solid, [(0.095, 0.2), (0.09, 1.8), (0.082, 3.12)], 16, LACQUER, at=(s * X, 0, 0), cols=[LACQUER_D, LACQUER, LACQUER])
        for y in (0.42, 2.12, 2.72):
            lathe(solid, [(0.09, y - 0.035), (0.108, y - 0.02), (0.108, y + 0.02), (0.09, y + 0.035)], 16, GOLD, at=(s * X, 0, 0))
        # a carved bracket under the beam
        for k in range(4):
            q = 0.1 + 0.12 * k
            box(solid, v3(s * (X - q - 0.02), 2.3 - 0.035 * k * 0 + 0.055 * k * 0.6, 0), (0.06, 0.035 + 0.02 * k, 0.03), shade(GOLD, 0.95 - 0.06 * k), ch=0.008)
    for y, h in ((2.42, 0.075), (3.0, 0.06)):
        box(solid, v3(0, y, 0), (X + 0.24, h, 0.062), LACQUER, ch=0.016)
        for s in (-1, 1):
            box(solid, v3(s * (X + 0.25), y, 0), (0.03, h + 0.012, 0.074), GOLD, ch=0.008)
    box(planks, v3(0, 2.71, 0), (X - 0.12, 0.2, 0.026), DARK, ch=0.006)              # the header: the name is painted on it
    box(planks, v3(0, 0.86, 0), (X - 0.1, 0.22, 0.03), shade(WARM, 0.8), ch=0.008)   # the lower board: what there is today
    for y in (0.62, 1.1):
        box(solid, v3(0, y, 0), (X - 0.08, 0.026, 0.05), LACQUER, ch=0.008)
    for k in range(7):                                                               # a brass hook for every day
        x = (k - 3) * 0.475
        torus(solid, (x, 2.335, 0.075), 0.018, 0.005, BRASS, 10, 5, M=rot_z(math.pi / 2))
        cylinder(solid, v3(x, 2.36, 0.05), v3(x, 2.352, 0.078), 0.006, 0.006, 5, BRASS)
    # the roof, small and steep
    r = MB()
    tiled_roof(r, 4.35, 0.98, 0.0, 0.84, 0.0)
    solid.merge(r, M=np.diag([0.54, 0.54, 0.54]), t=v3(0, 3.13, 0))
    for x in (-1.5, -0.75, 0, 0.75, 1.5):
        box(solid, v3(x, 3.1, 0), (0.05, 0.03, 0.42), LACQUER_D, ch=0.008)
    out(emit, 'dayBoard', tri_planks=planks, solid=solid)


def plaque(emit):
    """One day: a rounded tablet 0.42 x 1.02 hanging from its cord; origin at the hook."""
    planks, solid = MB(), MB()
    box(planks, v3(0, -0.72, 0), (0.205, 0.51, 0.014), shade(WARM, 0.92), ch=0.006)
    for s in (-1, 1):
        cylinder(solid, v3(0, 0, 0), v3(s * 0.12, -0.2, 0), 0.0045, 0.0045, 5, hexc('#c4372a'))
        torus(solid, (s * 0.12, -0.235, 0.0), 0.016, 0.005, BRASS, 10, 5, M=rot_x(math.pi / 2))
    sphere(solid, (0, -1.27, 0), 0.02, GOLD, 8)
    for k in range(6):
        a = k * math.tau / 6
        cylinder(solid, v3(0, -1.28, 0), v3(0.022 * math.cos(a), -1.46, 0.022 * math.sin(a)), 0.006, 0.005, 4, shade(hexc('#c4372a'), 0.9 + 0.1 * (k % 2)))
    out(emit, 'dayPlaque', tri_planks=planks, solid=solid)


# ------------------------------------------------------------------ 放灯夜
def sky_lantern(emit):
    """A paper lantern that flies: origin at its open lower rim, 0.94 high. Bright at the bottom, where the wick burns."""
    glow = MB()
    n = 14
    prof = [(0.235, 0.0), (0.285, 0.14), (0.335, 0.34), (0.35, 0.55), (0.315, 0.75), (0.21, 0.88), (0.0, 0.94)]
    rows = []
    for r, y in prof:
        heat = 1.0 - 0.62 * min(1, y / 0.9) ** 0.8
        row = []
        for k in range(n):
            a = k * math.tau / n
            fold = 1.0 - 0.035 * (k % 2)
            row.append(glow.add(v3(r * fold * math.cos(a), y, r * fold * math.sin(a)), v3(math.cos(a), 0.2, math.sin(a)), mix(hexc('#c2431c'), hexc('#ffc873'), heat)))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for k in range(n):
            glow.quad(a[k], b[k], b[(k + 1) % n], a[(k + 1) % n])
    # seen from below: the glowing inside with the flame
    inner = [glow.add(v3(0.232 * math.cos(k * math.tau / n), 0.004, 0.232 * math.sin(k * math.tau / n)), -UP, hexc('#f08a3a')) for k in range(n)]
    m = glow.add(v3(0, 0.05, 0), -UP, hexc('#fff3c8'))
    for k in range(n):
        glow.tri(m, inner[k], inner[(k + 1) % n])
    emit('skyLantern', 'glow', 0, glow)


def lantern_table(emit):
    """The long low table on the sand where the lanterns are written on: 2.6 x 0.7, top at y = 0.56, players stand at +Z."""
    planks, solid, glow, bamboo = MB(), MB(), MB(), MB()
    rng = random.Random(4)
    X, Z, H = 1.3, 0.36, 0.56
    for sx in (-1, 1):
        for sz in (-1, 1):
            p = v3(sx * (X - 0.12), 0, sz * (Z - 0.07))
            pts = curve([p + UP * (H - 0.05), p + v3(sx * 0.03, H * 0.55, sz * 0.015), p + v3(0, 0.05, 0), p + v3(-sx * 0.05, -0.25, 0)], 5)
            tube(planks, pts, [0.042, 0.043, 0.042, 0.04, 0.036, 0.032, 0.029, 0.028, 0.03, 0.03, 0.03, 0.03, 0.03][:len(pts)], 9, [DARK] * len(pts), [(0, 0)] * len(pts))
        beam(planks, v3(sx * (X - 0.12), H - 0.1, -Z + 0.07), v3(sx * (X - 0.12), H - 0.1, Z - 0.07), 0.018, 0.035, DARK)
    for sz in (-1, 1):
        beam(planks, v3(-X + 0.12, H - 0.1, sz * (Z - 0.07)), v3(X - 0.12, H - 0.1, sz * (Z - 0.07)), 0.016, 0.034, DARK)
    for k in range(5):
        box(planks, v3(0, H - 0.018, -Z + 0.072 + k * 0.144), (X, 0.018, 0.07), shade(WARM, rng.uniform(0.84, 1.0)), ch=0.006)
    # folded lanterns in a pile, each a flat packet of paper with a bamboo hoop
    for j, x in enumerate((-0.98, -0.42)):
        for k in range(8):
            c = v3(x + rng.uniform(-0.012, 0.012), H + 0.012 + 0.021 * k, -0.04 + rng.uniform(-0.012, 0.012))
            col = mix(hexc('#f6e3bf'), hexc('#e8794a'), 0.5 * j + 0.1 * (k % 2))
            lathe(solid, [(0.0, -0.009), (0.21, -0.009), (0.232, 0.0), (0.21, 0.009), (0.0, 0.009)], 22, col, at=tuple(c))
            torus(bamboo, tuple(c + UP * 0.002), 0.234, 0.0055, shade(BAMBOO, 0.95), 26, 5)
    # one that is being written on: its paper stands open on the table
    lathe(solid, [(0.225, 0.0), (0.27, 0.12), (0.31, 0.3), (0.32, 0.46), (0.28, 0.6), (0.17, 0.69), (0.0, 0.72)], 18, hexc('#f3dcb2'), at=(0.42, H, -0.05), cols=[hexc('#ecc48a')] + [hexc('#f3dcb2')] * 6)
    torus(bamboo, (0.42, H + 0.008, -0.05), 0.228, 0.007, BAMBOO, 26, 5)
    for x, y, w, h, tilt in ((0, 0.47, 0.085, 0.013, 0.05), (-0.045, 0.425, 0.013, 0.03, 0.5), (0.045, 0.425, 0.013, 0.03, -0.5), (0, 0.37, 0.125, 0.014, 0.04), (0.002, 0.33, 0.014, 0.15, 0)):    # 平, for a peaceful year
        r = 0.27 + 0.05 * math.sin(min(1, y / 0.46) * math.pi / 2)
        box(solid, v3(0.42 + x, H + y, -0.05 + math.sqrt(r * r - x * x) + 0.004), (w, h, 0.003), INK, M=rot_z(tilt))
    # inkstone, brushes on their rest, a jar of wicks and an oil lamp to light them at
    lathe(solid, [(0.075, 0), (0.08, 0.018), (0.066, 0.02), (0.055, 0.012), (0, 0.012)], 18, INK, at=(0.82, H, 0.12))
    box(solid, v3(0.8, H + 0.016, -0.12), (0.09, 0.016, 0.018), CELADON, ch=0.006)
    for k, x in enumerate((0.75, 0.8, 0.85)):
        a, b = v3(x, H + 0.034, -0.24), v3(x + 0.01, H + 0.036, 0.0)
        cylinder(bamboo, a, b, 0.0065, 0.0065, 7, shade(BAMBOO, 0.9))
        cylinder(solid, b, b + v3(0, -0.004, 0.036), 0.0065, 0.001, 7, INK)
    J = (1.08, H, -0.06)
    lathe(solid, [(0.06, 0), (0.085, 0.05), (0.09, 0.11), (0.07, 0.15), (0.078, 0.165), (0.066, 0.16), (0.06, 0.08), (0, 0.08)], 18, CELADON, at=J)
    for k in range(14):
        a, q = rng.uniform(0, 6.28), rng.uniform(0, 0.045)
        cylinder(solid, v3(J[0] + q * math.cos(a), H + 0.09, J[2] + q * math.sin(a)), v3(J[0] + 1.5 * q * math.cos(a), H + 0.2 + rng.uniform(0, 0.03), J[2] + 1.5 * q * math.sin(a)), 0.006, 0.005, 5, hexc('#e9dcc0'))
    L = (1.12, H, 0.17)
    lathe(solid, [(0.045, 0), (0.05, 0.01), (0.026, 0.03), (0.045, 0.055), (0.05, 0.075), (0.02, 0.088), (0.014, 0.1)], 16, BRASS, at=L)
    lathe(glow, [(0.004, 0.1), (0.013, 0.12), (0.009, 0.145), (0.0008, 0.18)], 8, hexc('#ffc46a'), at=L)
    out(emit, 'lanternTable', tri_planks=planks, solid=solid, glow=glow, tri_bamboo=bamboo)


# ------------------------------------------------------------------ 篝火夜
def pyre(emit):
    """The great fire: logs leaned together, 2.3 high, in a ring of stones of 1.55; the fire burns at the origin."""
    wood, solid = MB(), MB()
    rng = random.Random(21)
    for ringno, (n, foot, top, r) in enumerate(((7, 0.98, 2.15, 0.085), (6, 0.62, 2.3, 0.07))):
        for k in range(n):
            a = (k + 0.5 * ringno) * math.tau / n + rng.uniform(-0.08, 0.08)
            f = v3(foot * math.cos(a), -0.05, foot * math.sin(a))
            t = v3(-0.12 * math.cos(a + 0.5), top + rng.uniform(-0.15, 0.2), -0.12 * math.sin(a + 0.5))
            mid = (f + t) / 2 + v3(rng.uniform(-0.05, 0.05), 0, rng.uniform(-0.05, 0.05))
            pts = curve([f, mid, t], 6)
            m = len(pts)
            burnt = lambda i: mix(shade(WARM, 0.62), (0.13, 0.11, 0.1), max(0.0, 1 - abs(i / m - 0.36) * 2.6))
            tube(wood, pts, [r * (1.1 - 0.3 * i / m) for i in range(m)], 10, [burnt(i) for i in range(m)], [(0, 0)] * m)
            cylinder(solid, pts[-1] - norm(pts[-1] - pts[-2]) * 0.01, pts[-1] + norm(pts[-1] - pts[-2]) * 0.004, r * 0.78, r * 0.78, 10, shade(WOOD_PALE, 0.9))
    for k in range(9):          # split wood laid crosswise inside
        a, y = k * 1.1, 0.06 + 0.075 * (k // 3)
        d = v3(math.cos(a), 0, math.sin(a)) * 0.5
        beam(wood, v3(0, y, 0) - d, v3(0, y, 0) + d, 0.05, 0.034, shade(DARK, 0.6))
    n = 17
    for k in range(n):
        a = k * math.tau / n
        c = (1.55 * math.cos(a), 0.05, 1.55 * math.sin(a))
        s = rng.uniform(0.2, 0.27)
        soot = 0.75 + 0.25 * (k % 3) / 2
        sphere(solid, c, s, shade(hexc('#8f867a'), soot * rng.uniform(0.9, 1.05)), 11, squash=(1, 0.74, 0.9))
    lathe(solid, [(1.42, 0.0), (0.9, 0.035), (0.0, 0.06)], 26, hexc('#3a322c'), cols=[hexc('#a08d6b'), hexc('#4b4037'), hexc('#2a2420')])
    out(emit, 'nightPyre', tri_planks=wood, solid=solid)


def log_bench(emit):
    """Half a trunk to sit on, 2.3 long along X, seat at y = 0.44, facing +Z."""
    wood, solid = MB(), MB()
    n, L, R = 14, 1.15, 0.24
    rows = []
    for i in range(13):
        x = -L + 2 * L * i / 12
        r = R * (1 + 0.05 * math.sin(i * 1.3) + (0.05 if i in (0, 12) else 0))
        row = []
        for k in range(n + 1):
            a = math.pi + math.pi * k / n
            p = v3(x, 0.42 + r * math.sin(a) * 1.05, r * math.cos(a))
            row.append(wood.add(p, v3(0, math.sin(a), math.cos(a)), shade(DARK, 0.78 + 0.1 * (k % 2)), g=(13 + k * 0.055, x + 3)))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for k in range(n):
            wood.quad(a[k], b[k], b[k + 1], a[k + 1])
    box(wood, v3(0, 0.428, 0), (L + 0.012, 0.016, R + 0.004), shade(WARM, 1.0), ch=0.01)
    for s in (-1, 1):
        m = solid.add(v3(s * (L + 0.003), 0.36, 0), v3(s, 0, 0), WOOD_PALE)
        rim = [solid.add(v3(s * (L + 0.003), 0.42 + R * 1.09 * math.sin(math.pi + math.pi * k / n), R * 1.05 * math.cos(math.pi + math.pi * k / n)), v3(s, 0, 0), shade(WOOD_PALE, 0.72)) for k in range(n + 1)]
        for k in range(n):
            solid.tri(*((m, rim[k], rim[k + 1]) if s < 0 else (m, rim[k + 1], rim[k])))
        lathe(wood, [(0.13, -0.2), (0.135, 0.1), (0.12, 0.24)], 10, shade(DARK, 0.7), at=(s * 0.74, 0, 0))
    out(emit, 'dayBench', tri_planks=wood, solid=solid)


HERBS = [hexc(c) for c in ('#3f9a5a', '#3a7fd0', '#b04fc0', '#e0b030')]


def herb_table(emit):
    """A round of trunk with four baskets of herbs for the flames (top at y = 0.62), and a stand with torches at x = 0.75."""
    wood, solid, glow = MB(), MB(), MB()
    rng = random.Random(8)
    lathe(wood, [(0.46, -0.2), (0.45, 0.2), (0.44, 0.6)], 22, shade(DARK, 0.8))
    lathe(solid, [(0.445, 0.598), (0.44, 0.612), (0.41, 0.618), (0.3, 0.619), (0.29, 0.6185), (0.18, 0.6195), (0.17, 0.619), (0.0, 0.62)], 22, WOOD_PALE, cols=[shade(WOOD_DARK, 0.9), WOOD_DARK, WOOD_PALE, WOOD_PALE, shade(WOOD_PALE, 0.8), WOOD_PALE, shade(WOOD_PALE, 0.82), WOOD_PALE])
    for k, col in enumerate(HERBS):
        a = math.pi / 4 + k * math.pi / 2
        c = v3(0.245 * math.cos(a), 0.62, 0.245 * math.sin(a))
        lathe(solid, [(0.085, 0), (0.115, 0.05), (0.128, 0.1), (0.118, 0.1), (0.1, 0.045), (0, 0.045)], 16, hexc('#b98f56'), at=tuple(c), cols=[hexc('#9a7443'), hexc('#c49a60'), hexc('#a87f4b'), hexc('#8f6b3d'), hexc('#7a5a33'), hexc('#7a5a33')])
        for y, r in ((0.03, 0.105), (0.07, 0.122), (0.1, 0.128)):
            torus(solid, tuple(c + UP * y), r, 0.007, hexc('#8f6b3d'), 18, 5)
        for j in range(26):       # sprigs with little flowers of the colour the flame will have
            b, q = rng.uniform(0, 6.28), 0.085 * math.sqrt(rng.random())
            p = c + v3(q * math.cos(b), 0.07, q * math.sin(b))
            t = p + v3(0.7 * q * math.cos(b), rng.uniform(0.06, 0.12), 0.7 * q * math.sin(b))
            cylinder(solid, p, t, 0.0035, 0.002, 4, hexc('#56713c'))
            sphere(solid, tuple(t), rng.uniform(0.011, 0.018), shade(col, rng.uniform(0.9, 1.2)), 6)
    # torches in a stone jar
    J = (0.78, 0, 0.0)
    lathe(solid, [(0.15, -0.15), (0.17, 0.05), (0.19, 0.3), (0.16, 0.42), (0.175, 0.45), (0.15, 0.44), (0.14, 0.3), (0, 0.3)], 18, CLAY, at=J)
    for k in range(3):
        a = k * math.tau / 3
        p, q = v3(J[0], 0.2, 0), v3(J[0] + 0.12 * math.cos(a), 0.95, 0.12 * math.sin(a))
        cylinder(wood, p, q, 0.017, 0.02, 7, WARM)
        d = norm(q - p)
        cylinder(solid, q - d * 0.01, q + d * 0.15, 0.034, 0.038, 10, hexc('#cdbb98'))
        bind(solid, q + d * 0.02, tuple(d), 0.034, 4, 0.006)
    out(emit, 'herbTable', tri_planks=wood)
    emit('herbTable', 'solid', 0, solid, **ROUND)
    one, w2, fl = MB(), MB(), MB()          # the torch in the hand: held at the origin, burning end +Y at 0.55
    cylinder(w2, v3(0, -0.12, 0), v3(0, 0.42, 0), 0.016, 0.02, 8, WARM)
    cylinder(one, v3(0, 0.4, 0), v3(0, 0.55, 0), 0.034, 0.038, 10, hexc('#5a4a38'))
    bind(one, v3(0, 0.43, 0), (0, 1, 0), 0.034, 4, 0.006)
    lathe(fl, [(0.03, 0.54), (0.06, 0.62), (0.045, 0.74), (0.02, 0.86), (0.001, 0.96)], 10, hexc('#ffb04a'), cols=[hexc('#ffdf90'), hexc('#ffc864'), hexc('#ff9a3a'), hexc('#ff7424'), hexc('#ff5a18')])
    out(emit, 'dayTorch', tri_planks=w2, solid=one, glow=fl)


# ------------------------------------------------------------------ 长桌宴
def dish(solid, c, r, col=CREAM, rim=None, deep=0.035):
    lathe(solid, [(r * 0.5, 0), (r * 0.55, 0.006), (r * 0.9, deep * 0.7), (r, deep), (r * 0.985, deep + 0.004), (r * 0.86, deep * 0.62), (r * 0.5, 0.012), (0, 0.011)], 26, col, at=tuple(c), cols=[shade(col, 0.7), col, col, rim or col, rim or col, col, shade(col, 0.96), shade(col, 0.96)])


def fish_dish(solid, c, L, yaw, skin, rng, sauce=hexc('#8a3a1c')):
    M = rot_y(yaw)
    lathe(solid, [(0.0, 0.0), (0.92, 0.0), (1.0, 0.02), (1.03, 0.045), (1.0, 0.047), (0.9, 0.024), (0, 0.02)], 30, CREAM, at=tuple(c), M=M @ np.diag([L * 0.72, 1, L * 0.36]), cols=[CREAM, CREAM, hexc('#3d6f9c'), hexc('#3d6f9c'), CREAM, CREAM, CREAM])
    lathe(solid, [(0.84, 0.0265), (0, 0.027)], 24, sauce, at=tuple(c), M=M @ np.diag([L * 0.72, 1, L * 0.34]))
    n = 13
    pts = [M @ v3(-L / 2 + L * i / (n - 1), 0.055 + 0.012 * math.sin(i / 2), 0.05 * L * math.sin(i / 3.2)) + c for i in range(n)]
    rr = [0.35, 0.62, 0.85, 0.97, 1.0, 0.98, 0.9, 0.78, 0.63, 0.47, 0.33, 0.24, 0.2]
    tube(solid, pts, [L * 0.135 * q for q in rr], 12, [mix(skin, (0.35, 0.14, 0.06), 0.35 * (i % 2)) for i in range(n)], [(0, 0)] * n, squash=[(1, 0.62)] * n, start_normal=M @ v3(0, 0, 1))
    e = pts[-1]
    for s in (-1, 1):
        sheet(solid, lambda u, v, s=s: e + M @ v3(0.16 * L * u, 0.012, s * 0.13 * L * u * v), 3, 2, shade(skin, 0.75))
        sphere(solid, tuple(pts[1] + M @ v3(0, 0.035 * L + 0.012, s * 0.055 * L)), 0.012 * (L / 0.5), (0.95, 0.95, 0.9), 6)
    for k in range(16):           # slivers of spring onion and chilli over it
        i = rng.randrange(2, 10)
        p = pts[i] + M @ v3(rng.uniform(-0.02, 0.02), L * 0.085 * rr[i] + 0.004, rng.uniform(-0.05, 0.05) * L)
        d = M @ v3(rng.uniform(-1, 1), 0.15, rng.uniform(-1, 1)) * 0.028
        cylinder(solid, p - d, p + d, 0.0045, 0.0045, 4, (hexc('#5fa34a'), hexc('#d8432c'), hexc('#8ec46a'))[k % 3])


def heap(solid, c, r, h, make, n, rng):
    """Small things piled on a dish."""
    for k in range(n):
        q = r * math.sqrt((k + 0.5) / n)
        a = k * 2.4
        make(v3(c[0] + q * math.cos(a), c[1] + h * (1 - (q / r) ** 1.6), c[2] + q * math.sin(a)), a, k)


def long_table(emit):
    """The long table, 9.4 x 1.04 along X, top at y = 0.74; places at x = -4..4 every metre on both sides (seats at z = +-0.95)."""
    planks, solid, glow, canvas = MB(), MB(), MB(), MB()
    rng = random.Random(31)
    X, Z, H = 4.7, 0.52, 0.74
    for x in (-4.1, -1.4, 1.4, 4.1):      # trestles
        for s in (-1, 1):
            beam(planks, v3(x - 0.02, -0.25, s * 0.44), v3(x, H - 0.09, s * 0.2), 0.036, 0.045, DARK)
        beam(planks, v3(x, H - 0.075, -Z + 0.06), v3(x, H - 0.075, Z - 0.06), 0.04, 0.036, DARK)
        beam(planks, v3(x, 0.24, -0.3), v3(x, 0.24, 0.3), 0.022, 0.03, DARK)
    beam(planks, v3(-4.1, 0.24, 0), v3(4.1, 0.24, 0), 0.022, 0.034, shade(DARK, 0.9))
    for k in range(6):
        z = -Z + Z / 6 + k * Z / 3
        for s in (-1, 1):
            box(planks, v3(s * X / 2, H - 0.02, z), (X / 2 - 0.004, 0.02, Z / 6 - 0.003), shade(WARM, rng.uniform(0.86, 1.05)), ch=0.007)
    # a runner of banana leaves down the middle
    for k in range(9):
        x, s = -4.25 + k * 1.06, (-1) ** k
        a = 0.12 * s
        M = rot_y(a)
        def leaf(u, v, x=x, M=M):
            w = 0.21 * math.sin(math.pi * min(1, 0.06 + 0.97 * u)) ** 0.55
            return v3(x, H + 0.006 + 0.0015 * (k % 2) + 0.004 * abs(v - 0.5), 0) + M @ v3((u - 0.5) * 1.35, 0, (v - 0.5) * 2 * w)
        sheet(solid, leaf, 18, 6, lambda u, v: shade(hexc('#4f8d3c') if int(u * 36) % 2 else hexc('#5b9a45'), 0.86 + 0.5 * abs(v - 0.5)) if abs(v - 0.5) > 0.02 else hexc('#a9c46a'), flip=False)
    top = lambda x, z: v3(x, H + 0.011, z)
    fish_dish(solid, top(-3.35, 0), 0.5, 0.35, hexc('#d9743a'), rng)
    fish_dish(solid, top(2.1, 0.02), 0.56, -0.25, hexc('#c98a4a'), rng, hexc('#5a3a1c'))
    # crabs and prawns
    c = top(-1.15, 0)
    dish(solid, c, 0.27, CREAM, hexc('#3d6f9c'))
    def prawn(p, a, k):
        pts = [p + v3(0.05 * math.cos(a + t * 3.6) * 0.8, 0.02 + 0.012 * t, 0.05 * math.sin(a + t * 3.6) * 0.8) for t in np.linspace(0, 1, 8)]
        tube(solid, pts, [0.008, 0.014, 0.016, 0.015, 0.013, 0.011, 0.008, 0.005], 7, [hexc('#f07a4a') if i % 2 else hexc('#f7b08a') for i in range(8)], [(0, 0)] * 8)
    heap(solid, c + UP * 0.015, 0.2, 0.09, prawn, 22, rng)
    c = top(3.5, 0)
    dish(solid, c, 0.28, hexc('#7fa8a0'), hexc('#3b625c'))
    for k in range(3):
        a = k * 2.1
        p = c + v3(0.11 * math.cos(a), 0.07, 0.11 * math.sin(a))
        sphere(solid, tuple(p), 0.085, hexc('#d9502c'), 12, squash=(1.15, 0.45, 0.85))
        for s in (-1, 1):
            for j in range(3):
                q = p + v3(s * 0.08, 0, (j - 1) * 0.04)
                tube(solid, [q, q + v3(s * 0.06, 0.03, 0.01 * j), q + v3(s * 0.1, -0.03, 0.02 * j)], [0.009, 0.008, 0.004], 5, [hexc('#e2623a')] * 3, [(0, 0)] * 3)
            sphere(solid, tuple(p + v3(s * 0.09, 0.015, -0.085)), 0.03, hexc('#e8693f'), 8, squash=(0.8, 0.6, 1.3))
            sphere(solid, tuple(p + v3(s * 0.025, 0.045, -0.075)), 0.007, INK, 6)
    # rice in pineapples, fruit, dumplings in a steamer, corn, noodles, sour fish soup over a burner
    for x in (-2.35, 0.55):
        c = top(x, 0.02)
        M = rot_y(0.5)
        for i in range(9):
            for k in range(14):
                a = k * math.tau / 14 + (i % 2) * 0.22
                if math.sin(a) > 0.45 and 1 < i < 8:
                    continue
                r = 0.1 * math.sin(math.pi * (0.16 + 0.72 * i / 8)) ** 0.6
                p = v3(-0.16 + 0.04 * i, 0.085 + r * math.sin(a), r * math.cos(a))
                sphere(solid, tuple(c + M @ p), 0.0215, mix(hexc('#d9952a'), hexc('#9a7a2a'), ((i * 5 + k * 3) % 7) / 9), 10)
                sphere(solid, tuple(c + M @ (p + v3(0, 0.019 * math.sin(a), 0.019 * math.cos(a)))), 0.006, hexc('#7a5a24'), 5)
        sphere(solid, tuple(c + M @ v3(0, 0.08, 0)), 0.088, hexc('#a8741e'), 14, squash=(1.85, 0.94, 0.98))
        sphere(solid, tuple(c + M @ v3(0, 0.1, 0)), 0.095, hexc('#f4dfa0'), 14, squash=(1.5, 0.66, 0.86))
        for k in range(34):
            a, q = rng.uniform(0, 6.28), rng.uniform(0, 0.08)
            p = c + M @ v3(1.4 * q * math.cos(a), 0.155 - q * 0.38, 0.8 * q * math.sin(a))
            sphere(solid, tuple(p), 0.0085, (hexc('#e8703c'), hexc('#6aa84a'), hexc('#fff2c8'), hexc('#8a4a2c'))[k % 4], 5)
        for k in range(12):
            a = k * math.tau / 12
            d = M @ v3(1, 0.35 + 0.35 * math.sin(a), 0.6 * math.cos(a))
            b = c + M @ v3(0.17, 0.09, 0)
            cylinder(solid, b, b + d * (0.12 + 0.03 * (k % 3)), 0.011, 0.001, 4, shade(hexc('#4f8240'), 0.8 + 0.12 * (k % 3)))
    c = top(1.35, 0.0)
    for j in range(3):
        y = 0.075 * j
        lathe(solid, [(0.17, y), (0.172, y + 0.066), (0.16, y + 0.066), (0.158, y + 0.02), (0, y + 0.02)], 24, hexc('#c9a066'), at=tuple(c))
        for q in (0.012, 0.054):
            torus(solid, tuple(c + UP * (y + q)), 0.172, 0.006, hexc('#8f6b3d'), 24, 5)
    def bun(p, a, k):
        lathe(solid, [(0.034, 0), (0.042, 0.018), (0.032, 0.036), (0.01, 0.044), (0.0, 0.05)], 12, hexc('#fbf4e4'), at=tuple(p))
        for q in range(6):
            b = q * math.tau / 6
            cylinder(solid, p + v3(0.012 * math.cos(b), 0.042, 0.012 * math.sin(b)), p + v3(0.03 * math.cos(b), 0.036, 0.03 * math.sin(b)), 0.0022, 0.0015, 4, hexc('#e4d8c0'))
    heap(solid, c + UP * 0.172, 0.12, 0.0, bun, 8, rng)
    c = top(-0.25, 0.0)
    lathe(solid, [(0.1, 0), (0.11, 0.05), (0.06, 0.055)], 18, BRASS_D, at=tuple(c))
    lathe(glow, [(0.03, 0.055), (0.05, 0.066), (0.02, 0.085), (0.0, 0.09)], 10, hexc('#ffa040'), at=tuple(c))
    lathe(solid, [(0.09, 0.085), (0.19, 0.12), (0.215, 0.17), (0.222, 0.172), (0.205, 0.165), (0.195, 0.158), (0, 0.158)], 26, BRASS, at=tuple(c), cols=[BRASS_D, BRASS, BRASS, BRASS, BRASS_D, hexc('#c4441f'), hexc('#d2582a')])
    for k in range(26):
        a, q = rng.uniform(0, 6.28), 0.17 * math.sqrt(rng.random())
        p = c + v3(q * math.cos(a), 0.16, q * math.sin(a))
        sphere(solid, tuple(p), rng.uniform(0.012, 0.024), (hexc('#f6ead2'), hexc('#d83c22'), hexc('#6aa84a'), hexc('#f0c04a'))[k % 4], 7, squash=(1.2, 0.5, 1))
    for s in (-1, 1):
        torus(solid, tuple(c + v3(s * 0.235, 0.165, 0)), 0.03, 0.007, BRASS_D, 12, 5, M=rot_x(math.pi / 2))
    c = top(-4.2, 0.0)
    dish(solid, c, 0.24, hexc('#c98a4a'), hexc('#8a5a2c'))
    FR = [(hexc('#f0a030'), 0.055, (1, 1, 1)), (hexc('#c8323c'), 0.045, (1, 1, 1)), (hexc('#e6c33a'), 0.05, (1.25, 0.85, 0.85)), (hexc('#7a3a78'), 0.042, (1, 1, 1)), (hexc('#8fbf4a'), 0.05, (1, 0.95, 1))]
    heap(solid, c + UP * 0.055, 0.15, 0.09, lambda p, a, k: sphere(solid, tuple(p), FR[k % 5][1], FR[k % 5][0], 11, squash=FR[k % 5][2]), 13, rng)
    c = top(4.3, 0.0)
    dish(solid, c, 0.22, CREAM, hexc('#c4372a'))
    for k in range(4):              # grilled corn
        z, y = (-0.055 + 0.055 * k) if k < 3 else 0.0, 0.05 + 0.045 * (k // 3)
        for i in range(12):
            x = -0.13 + 0.022 * i
            r = 0.024 * (1 - max(0, (i - 8) / 5) ** 2)
            for j in range(8):
                b = j * math.tau / 8 + (i % 2) * 0.39
                sphere(solid, (c[0] + x, c[1] + y + r * math.sin(b), c[2] + z + r * math.cos(b)), 0.0095, mix(hexc('#f3c13c'), hexc('#8a4a1c'), 0.55 if (i * 3 + j * 5 + k) % 7 == 0 else 0), 4)
    # lamps and flowers between the dishes
    for x in (-2.9, -0.7, 1.75, 3.05):
        p = top(x, 0.0 + 0.29 * (1 if x < 0 else -1))
        lathe(solid, [(0.045, 0), (0.05, 0.012), (0.036, 0.02)], 14, BRASS_D, at=tuple(p))
        lathe(glow, [(0.036, 0.02), (0.046, 0.05), (0.042, 0.09), (0.03, 0.11)], 14, hexc('#ffcf86'), at=tuple(p), cols=[hexc('#ff9c4a'), hexc('#ffd994'), hexc('#ffc070'), hexc('#e88a3c')])
        torus(solid, tuple(p + UP * 0.112), 0.031, 0.005, BRASS, 14, 5)
    for x in (-3.9, -1.75, 0.1, 2.75, 3.95):
        p = top(x, 0.27 * (1 if int(x * 2) % 2 else -1))
        lathe(solid, [(0.03, 0), (0.045, 0.04), (0.03, 0.09), (0.02, 0.1), (0.026, 0.115)], 14, CELADON, at=tuple(p))
        for k in range(7):
            a = k * 2.4
            t = p + v3(0.05 * math.cos(a) * (0.4 + 0.1 * k), 0.17 + 0.012 * k, 0.05 * math.sin(a) * (0.4 + 0.1 * k))
            cylinder(solid, p + UP * 0.1, t, 0.003, 0.002, 4, hexc('#4f7a3a'))
            for q in range(5):
                b = q * math.tau / 5
                sphere(solid, tuple(t + v3(0.014 * math.cos(b), 0, 0.014 * math.sin(b))), 0.011, (hexc('#f4c0cf'), hexc('#fff4e4'), hexc('#ef7a5a'))[k % 3], 5, squash=(1, 0.5, 1))
            sphere(solid, tuple(t + UP * 0.004), 0.007, hexc('#f0b830'), 5)
    # a place for everybody: bowl on a leaf, chopsticks on their rest, a cup of its own
    for i in range(9):
        for s in (-1, 1):
            x = i - 4.0
            p = v3(x, H + 0.001, s * (Z - 0.16))
            lathe(solid, [(0.12, 0.0), (0.122, 0.004), (0.11, 0.007), (0, 0.006)], 20, hexc('#6f8f4a'), at=tuple(p))
            blue = (hexc('#3d6f9c'), hexc('#b0482f'), hexc('#4a7a5a'))[(i + (s > 0)) % 3]
            lathe(solid, [(0.032, 0.007), (0.034, 0.016), (0.058, 0.034), (0.07, 0.062), (0.068, 0.063), (0.054, 0.036), (0, 0.026)], 20, CREAM, at=tuple(p), cols=[CREAM, CREAM, CREAM, blue, blue, CREAM, CREAM])
            sphere(solid, tuple(p + UP * 0.036), 0.047, hexc('#fdf8ec'), 12, squash=(1, 0.5, 1))
            q = p + v3(s * 0.16, 0, 0)
            box(solid, q + v3(0, 0.006, -s * 0.05), (0.022, 0.006, 0.007), CELADON, ch=0.002)
            for d in (-0.006, 0.006):
                cylinder(solid, q + v3(d, 0.016, -s * 0.09), q + v3(d * 1.6, 0.01, s * 0.12), 0.0028, 0.0042, 5, hexc('#5a2d20'))
    out(emit, 'longTable', tri_planks=planks, glow=glow)
    emit('longTable', 'solid', 0, solid, **ROUND)
    cup, st, sp = MB(), MB(), MB()       # a cup of lychee wine: held round the middle, origin at its foot
    lathe(cup, [(0.022, 0), (0.026, 0.006), (0.036, 0.03), (0.04, 0.07), (0.0375, 0.071), (0.034, 0.055), (0, 0.054)], 18, CELADON, cols=[shade(CELADON, 0.8), CELADON, CELADON, CREAM, CREAM, hexc('#e8a06a'), hexc('#f0b07a')])
    out(emit, 'feastCup', solid=cup)
    sticks = MB()                        # a pair of chopsticks: held at the origin, tips at +Y 0.17; `dayMorsel` sits between them
    for q in (-1, 1):
        cylinder(sticks, v3(q * 0.007, -0.07, 0), v3(q * 0.003, 0.175, 0), 0.0042, 0.0026, 6, hexc('#5a2d20'))
        cylinder(sticks, v3(q * 0.007, -0.072, 0), v3(q * 0.0062, -0.03, 0), 0.0046, 0.0045, 6, GOLD)
    emit('dayChopsticks', 'solid', 0, sticks, **HARD)
    bit = MB()
    sphere(bit, (0, 0.172, 0), 0.016, (1, 1, 1), 9, squash=(1.1, 0.8, 0.9))
    sphere(bit, (0.009, 0.181, 0.004), 0.009, (0.86, 0.86, 0.86), 7)
    emit('dayMorsel', 'paint', 0, bit)
    stems, bloom = MB(), MB()            # a bunch of herbs for the fire: held at the origin
    for k in range(9):
        a = k * 2.4
        d = v3(0.05 * math.cos(a) * (0.4 + k / 12), 0.2 + 0.012 * (k % 4), 0.05 * math.sin(a) * (0.4 + k / 12))
        cylinder(stems, v3(0.004 * math.cos(a), -0.07, 0.004 * math.sin(a)), tuple(d), 0.0024, 0.0016, 4, hexc('#5f8f45'))
        for q in range(4):
            t, b = 0.45 + 0.13 * q, a + q * 2.2
            sphere(stems, tuple(d * t + v3(0.012 * math.cos(b), 0, 0.012 * math.sin(b))), 0.011, shade(hexc('#5f8f45'), 0.85 + 0.1 * q), 5, squash=(1, 0.35, 0.6))
        for q in range(5):
            sphere(bloom, tuple(d + v3(0.006 * math.cos(q * 2.1), 0.011 * q - 0.012, 0.006 * math.sin(q * 2.1))), 0.0095 - 0.001 * q, shade(WHITE, 0.85 + 0.05 * q), 6)
    bind(stems, v3(0, -0.02, 0), (0, 1, 0), 0.011, 4, 0.003)
    out(emit, 'herbBunch', solid=stems, paint=bloom)
    # a stool: a round of wood on three legs with a woven top, seat at y = 0.44
    for k in range(3):
        a = k * math.tau / 3 + 0.4
        beam(st, v3(0.19 * math.cos(a), -0.1, 0.19 * math.sin(a)), v3(0.12 * math.cos(a), 0.4, 0.12 * math.sin(a)), 0.02, 0.02, DARK)
    lathe(st, [(0.165, 0.385), (0.185, 0.395), (0.19, 0.42), (0.18, 0.434)], 20, WARM, cap=False)
    for k in range(7):
        torus(sp, (0, 0.434, 0), 0.172 - 0.025 * k, 0.0135, shade(ROPE, 0.86 + 0.12 * (k % 2)), 22, 6)
    out(emit, 'feastStool', tri_planks=st, solid=sp)


def build_days(emit):
    ring(emit)
    board(emit)
    plaque(emit)
    sky_lantern(emit)
    lantern_table(emit)
    pyre(emit)
    log_bench(emit)
    herb_table(emit)
    long_table(emit)
