"""What stands on the sand round the starting point: two leaning palms, the flower gate, creepers with morning glories,
spider lilies, dune grass and drifts of shells. Part names as in dressMaterials.ts; `leaf-bloom` cards are cut from blossom.webp.
"""
import math
import random

import numpy as np
from forest_plants import BOUGAIN, FRANGIPANI, VINE, card
from kit import MB, UP, cylinder, fnoise, hexc, mix, norm, rot_axis, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_plants import DRY, DRY_DARK, RACHIS, coconut, palm_frond
from shore_kit import soft
from shore_sport import fan, star
from skit import ROPE, lashing, lathe, sheet, sphere

PLAIN = (-1.0, 0.0)
SHADE_GREEN, SUN_GREEN, TIP_GREEN = hexc('#2f6428'), hexc('#5a9433'), hexc('#a9bf4e')


def curve(points, per=6):
    """Catmull-Rom line through the points."""
    P = [np.array(p, dtype=float) for p in points]
    out = []
    for i in range(len(P) - 1):
        a, b, c, d = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
        for t in np.linspace(0, 1, per, endpoint=False):
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [P[-1]]


# ------------------------------------------------------------------ palms that lean out over the sand, towards +z
def palm(emit, name, seed, line, fronds, length):
    rng = random.Random(seed)
    bark, fr, solid = MB(), MB(), MB()
    pts = curve(line, 11)
    n = len(pts) - 1
    rad, cols, winds = [], [], []
    for i in range(n + 1):
        t = i / n
        r = 0.15 + 0.11 * (1 - t) ** 1.3 + 0.2 * max(0, 1 - t * 9) ** 2 + 0.03 * max(0.0, t - 0.93) / 0.07
        scar = i % 2
        rad.append(r * (1 + 0.055 * scar + 0.03 * fnoise(v3(t * 9, seed, 0), 1.0, 2)))
        cols.append(shade(mix(hexc('#84705a'), hexc('#a59078'), scar * 0.7 + 0.3 * t), 0.86 + 0.2 * t))
        winds.append((0.12 * t ** 3, 0.0))
    tube(bark, pts, rad, 16, cols, winds, cap=True, start_normal=v3(1, 0, 0))
    for k in range(26):                                        # a mat of roots grips the sand
        a = k * 2.39996
        d = v3(math.cos(a), 0, math.sin(a))
        o = v3(0, rng.uniform(0.1, 0.3), 0) + pts[2] * v3(1, 0, 1) + d * 0.2
        e = o * v3(1, 0, 1) + d * rng.uniform(0.25, 0.5) - UP * 0.12
        tube(bark, [o, (o + e) / 2 + UP * 0.05, e], [0.035, 0.03, 0.018], 5, [hexc('#7d6852')] * 3, [(0, 0)] * 3)
    top, axis, W = pts[-1], norm(pts[-1] - pts[-4]), (0.12, 0.0)
    cylinder(bark, top - axis * 0.32, top + axis * 0.5, 0.24, 0.12, 12, hexc('#7a6a42'), W, col1=hexc('#93a14a'))
    for k in range(16):                                        # stubs of old fronds in a spiral, with torn fibre between them
        a, h = k * 2.39996, -0.75 + 0.075 * k
        d = norm(v3(math.cos(a), 0, math.sin(a)))
        b0 = top + axis * h + d * (rad[-1] * 0.8)
        b1 = b0 + d * rng.uniform(0.16, 0.32) + UP * rng.uniform(0.12, 0.3)
        tube(solid, [b0, (b0 + b1) / 2 + UP * 0.02, b1], [0.07, 0.055, 0.03], 5, [shade(DRY_DARK, 0.8), DRY_DARK, shade(DRY, 0.9)], [W] * 3, squash=[(0.5, 1.0)] * 3, start_normal=UP)
    spear = [top + axis * (0.3 + 0.6 * i) + v3(0.04 * math.sin(i * 2.0), 0, 0.03 * math.cos(i * 1.3)) for i in range(5)]
    tube(fr, spear, [0.05, 0.045, 0.035, 0.02, 0.006], 5, [mix(RACHIS, TIP_GREEN, i / 4) for i in range(5)], [(0.25 + 0.12 * i, 0.3) for i in range(5)], cap=True)
    for k in range(fronds):
        t = k / fronds
        elev = math.radians(76 - 112 * t + rng.uniform(-6, 6))
        L = length * (0.78 + 0.3 * math.sin(math.pi * (0.15 + 0.8 * t))) * rng.uniform(0.92, 1.08)
        ca = mix(SHADE_GREEN, SUN_GREEN, 0.25 + 0.65 * (1 - t) + rng.uniform(-0.12, 0.12))
        cb = mix(SUN_GREEN, TIP_GREEN, 0.25 + 0.55 * (1 - t) + rng.uniform(0, 0.15))
        droop, fold, hang = math.radians(56 + 50 * t), 0.5 + 0.45 * t, 0.28 + 0.3 * t
        if t > 0.92:                                           # dry, folded down against the trunk
            ca, cb = mix(DRY_DARK, DRY, rng.random() * 0.6), mix(DRY, hexc('#cdb87c'), rng.random())
            elev, droop, fold, hang, L = math.radians(-44 + rng.uniform(-8, 8)), math.radians(38), 1.5, 0.6, L * 0.75
        elif t > 0.83:
            ca, cb = mix(ca, hexc('#a89a4c'), 0.45), mix(cb, hexc('#cdbb62'), 0.5)
        palm_frond(fr, rng, top + axis * 0.25, k * 2.39996 + rng.uniform(-0.2, 0.2), elev, L, 36, droop, L * 0.27, ca, cb,
                   width=0.07, phase=rng.random(), rib_sides=5, rib_pts=11, fold=fold, hang=hang)
    nuts = [hexc('#7d9a3a'), hexc('#c39a3c'), hexc('#8fa544')]
    for b in range(3):
        a = 0.6 + b * 2.15
        d = v3(math.cos(a), 0, math.sin(a))
        stalk = [top + axis * 0.05 + d * 0.16, top + d * 0.34 - UP * 0.02, top + d * 0.45 - UP * 0.2, top + d * 0.55 - UP * 0.66]
        tube(solid, stalk, [0.04, 0.034, 0.028, 0.02], 5, [hexc('#9aa04c')] * 4, [W] * 4)
        for k in range(6 - b):
            f = 0.3 + 0.7 * k / (5 - b)
            ra = a + k * 2.1
            od = norm(v3(math.cos(ra), -0.55 - 0.5 * f, math.sin(ra)))
            coconut(solid, stalk[2] + (stalk[3] - stalk[2]) * f + od * 0.03, od, rng.uniform(0.12, 0.15), mix(nuts[b], nuts[(b + 1) % 3], rng.uniform(0, 0.3)), rng, seg=12, wind=W)
    emit(name, 'bark-palm', 0, bark); emit(name, 'frond', 0, fr); emit(name, 'solid', 0, solid)


def swing_beam(emit):
    """A spar lashed across palm A, its free end held up by a rope: the swing hangs from it at z = 5.25, 2.98 m up."""
    wood, solid = MB(), MB()
    pts = [v3(0.2, 3.02 + 0.015 * math.sin(i * 1.7), 4.05 + 0.31 * i) for i in range(7)]
    tube(wood, pts, [0.05, 0.058, 0.055, 0.05, 0.05, 0.045, 0.038], 9, [(1.0, 0.96, 0.9)] * 7, [(0, 0)] * 7, cap=True)
    for k in range(5):                                         # the lashing round trunk and spar
        a = 0.3 * (k - 2)
        ring = [v3(0.06 + 0.25 * math.cos(t), 3.02 + 0.13 * math.sin(t) + 0.1 * a, 4.7 + 0.24 * math.sin(t) * math.cos(a) + 0.05 * a) for t in np.linspace(0, 2 * math.pi, 15)]
        tube(solid, ring, [0.013] * 15, 5, [shade(ROPE, 0.88 + 0.06 * k)] * 15, [(0, 0)] * 15)
    for side in (-0.06, 0.06):
        stay = [v3(0.2 + side * 0.3, 3.04, 5.8), v3(0.1 + side, 4.1, 5.52), v3(-0.08 + side * 3, 5.05, 5.4)]
        tube(solid, curve(stay, 4), [0.012] * 9, 5, [ROPE] * 9, [(0, 0)] * 9)
    for y in (4.95, 5.0, 5.05):
        ring = [v3(-0.1 + 0.19 * math.cos(t), y + 0.04 * math.cos(t), 5.5 + 0.19 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 15)]
        tube(solid, ring, [0.013] * 15, 5, [shade(ROPE, 0.95)] * 15, [(0, 0)] * 15)
    lashing(solid, v3(0.2, 3.02, 5.8), 0.045, ROPE, 0.08)
    emit('baySwingBeam', 'tri-wood', 0, wood); emit('baySwingBeam', 'solid', 0, solid)


# ------------------------------------------------------------------ the flower gate
def gate(emit):
    """Bleached driftwood 3.6 m across and 3 m high, grown over with bougainvillea and frangipani, sheer white cloth,
    lanterns and a few strings of shells. One walks through along z."""
    rng = random.Random(12)
    wood, solid, cloth, bloom, glow = MB(), MB(), MB(), MB(), MB()

    def limb(points, r0, r1, sides=12, seed=0.0, tone=1.0):
        L = curve(points, 7)
        n = len(L)
        rr = [(r0 + (r1 - r0) * i / (n - 1)) * (1 + 0.14 * fnoise(v3(i * 0.33, seed, 1), 1.0, 3)) for i in range(n)]
        turn = [(1 + 0.16 * math.sin(i * 0.5 + seed), 1 - 0.12 * math.sin(i * 0.5 + seed)) for i in range(n)]
        tube(wood, L, rr, sides, [shade((1.0, 0.965, 0.92), tone * (0.9 + 0.1 * rng.random())) for _ in range(n)], [(0, 0)] * n, squash=turn)
        return L
    # two thick stems twine up each side and lean together overhead
    left = limb([(-1.86, -0.6, 0.02), (-1.76, 0.6, 0.1), (-1.88, 1.4, 0.0), (-1.66, 2.2, -0.06), (-1.2, 2.86, 0.02), (-0.4, 3.12, 0.05)], 0.125, 0.05, seed=1)
    limb([(-1.62, -0.6, 0.16), (-1.9, 0.5, -0.12), (-1.7, 1.3, 0.14), (-1.84, 2.1, 0.08), (-1.98, 2.7, 0.16)], 0.08, 0.03, seed=2, tone=0.92)
    right = limb([(1.84, -0.6, -0.02), (1.9, 0.5, 0.06), (1.74, 1.3, 0.1), (1.72, 2.1, 0.0), (1.42, 2.78, -0.04), (0.6, 3.08, 0.02)], 0.115, 0.05, seed=3)
    limb([(2.06, -0.6, 0.14), (1.72, 0.7, 0.12), (1.86, 1.6, -0.1), (1.6, 2.3, 0.1), (1.0, 2.86, 0.12)], 0.07, 0.028, seed=4, tone=0.92)
    beam = limb([(-2.3, 2.6, 0.1), (-1.5, 2.72, 0.02), (-0.5, 2.92, -0.05), (0.5, 2.88, 0.04), (1.5, 2.68, -0.02), (2.35, 2.62, 0.08)], 0.07, 0.05, seed=5)
    limb([(-0.9, 3.02, 0.02), (0.0, 3.2, 0.0), (1.0, 2.98, 0.03)], 0.045, 0.03, seed=6)
    for p in ((-1.42, 2.7, 0.0), (1.5, 2.66, 0.0)):
        lashing(solid, v3(*p), 0.085, ROPE, 0.09)
    for s in (-1, 1):                                          # stones wedge the feet
        for k in range(6):
            a = k * 1.05 + s
            r = rng.uniform(0.09, 0.17)
            soft(solid, v3(s * 1.84 + math.cos(a) * 0.32, r * 0.3, 0.05 + math.sin(a) * 0.3), (r, r * 0.66, r * 0.85), mix(hexc('#a9a294'), hexc('#d8cfbd'), rng.random()), e=(0.9, 0.85), seg=(12, 7), M=rot_y(a * 2))

    # ---- flowers: thick over the left shoulder and down that side, thinning out along the beam, a second cluster on the right
    way = [np.array(p) for p in beam]
    spots = []
    for k in range(150):
        u = rng.betavariate(1.1, 2.4)
        p = way[min(len(way) - 1, int((0.1 + 0.86 * u) * (len(way) - 1)))]
        spots.append((p, 0.3 * (1 - 0.6 * u), BOUGAIN))
    for k in range(74):                                        # down the left stem
        u = rng.random() ** 1.4
        spots.append((left[int((0.84 - 0.62 * u) * (len(left) - 1))], 0.27 * (1 - 0.65 * u), BOUGAIN))
    for k in range(62):
        u = rng.random() ** 1.3
        spots.append((right[int((0.86 - 0.4 * u) * (len(right) - 1))], 0.27 * (1 - 0.5 * u), FRANGIPANI))
    for p, r, cell in spots:
        d = norm(v3(rng.gauss(0, 1), rng.gauss(0.35, 0.8), rng.gauss(0, 1.1)))
        q = p + d * r * rng.uniform(0.5, 1.0)
        t = UP - d * float(np.dot(UP, d))
        t = norm(t) if np.linalg.norm(t) > 0.1 else v3(1, 0, 0)
        stem = norm(rot_axis(d, rng.uniform(-1.6, 1.6)) @ t * 0.8 + d * 0.5 - UP * 0.15)
        face = norm(d - stem * float(np.dot(d, stem)))
        s = rng.uniform(0.36, 0.52) if cell == BOUGAIN else rng.uniform(0.38, 0.5)
        before = len(bloom.n)
        card(bloom, q - stem * s * 0.4, stem, face, s, shade((1, 1, 1), rng.uniform(0.82, 1.06)), cell, (0.05, rng.random()), rng.random() < 0.5, 3, 0.16, d, 0.08)
        for i in range(before, len(bloom.n)):
            bloom.n[i] = tuple(float(c) for c in norm(d + UP * 0.35))
    for k in range(26):                                        # trailing vines
        u = rng.random()
        p = way[int((0.06 + 0.88 * u) * (len(way) - 1))]
        L = rng.uniform(0.35, 0.62) * (1.15 - 0.5 * math.sin(math.pi * u))
        a = rng.uniform(-0.7, 0.7)
        card(bloom, p + v3(0, 0.05 - L, rng.uniform(-0.1, 0.1)), UP, norm(v3(math.sin(a), 0, math.cos(a))), L, shade((1, 1, 1), rng.uniform(0.85, 1.05)), VINE, (0.16, rng.random()), rng.random() < 0.5, 3, 0.05, v3(0, 0, 0), -0.14)

    # ---- cloth: one long sheer length thrown over the beam, hanging down inside both stems
    white = hexc('#fbf7ef')

    def swag(u, v):
        x = -1.5 + 3.0 * v
        sag = math.sin(math.pi * v) * (0.34 + 0.3 * u) + 0.05 * u
        return v3(x, 2.84 - 0.16 * abs(2 * v - 1) - sag, 0.13 + 0.05 * math.sin(u * 20 + 2 * v) * (0.4 + math.sin(math.pi * v)) + 0.08 * math.sin(math.pi * v))
    sheet(cloth, swag, 18, 26, lambda u, v: shade(white, 0.9 + 0.1 * math.sin(u * 20 + 2 * v)), wind=lambda u, v: (0.02 + 0.1 * u * math.sin(math.pi * v), 0.2))
    for s in (-1, 1):
        def fall(u, v, s=s):                                   # caught by a cord two thirds of the way down, open below it
            waist = 1 - 0.62 * math.exp(-((v - 0.55) / 0.17) ** 2)
            w = (0.2 + 0.22 * v) * waist
            x = s * (1.5 + 0.12 * math.exp(-((v - 0.55) / 0.2) ** 2)) + (u - 0.5) * w * 2 * 0.8
            return v3(x, 2.72 - 2.62 * v, 0.17 + 0.055 * waist * math.sin(u * 26 + v * 2) + 0.1 * v)
        sheet(cloth, fall, 24, 26, lambda u, v: shade(white, 0.88 + 0.12 * math.sin(u * 26 + v * 2)), wind=lambda u, v: (0.02 + 0.5 * max(0.0, v - 0.55) ** 1.4 * 2, 0.35 + 0.2 * s))
        q = v3(s * 1.62, 2.72 - 2.62 * 0.55, 0.22)
        lathe(solid, [(0.09, -0.02), (0.1, 0.0), (0.09, 0.02)], 12, hexc('#c9a15a'), at=tuple(q))
        tube(solid, [q + v3(s * 0.05, 0, 0.09), q + v3(s * 0.07, -0.16, 0.11), q + v3(s * 0.05, -0.34, 0.1)], [0.012, 0.012, 0.024], 6, [hexc('#c9a15a')] * 3, [(0.05, 0), (0.1, 0), (0.15, 0)])

    # ---- three woven lanterns at different heights and strings of shells between them
    for x, drop, r in ((-0.62, 0.62, 0.15), (0.16, 0.86, 0.19), (0.86, 0.56, 0.13)):
        y = 2.9 - 0.1 * abs(x) - drop
        cylinder(solid, v3(x, 2.9, 0), v3(x, y + r, 0), 0.006, 0.006, 5, ROPE)
        sphere(glow, v3(x, y, 0), r * 0.62, hexc('#ffd9a0'), 10)
        for k in range(10):                                    # ribs
            a = math.tau * k / 10
            tube(solid, [v3(x + math.cos(a) * r * math.sin(b) * 1.02, y + r * math.cos(b), math.sin(a) * r * math.sin(b) * 1.02) for b in np.linspace(0.16, math.pi - 0.16, 9)], [0.006] * 9, 4, [hexc('#b88b4c')] * 9, [(0, 0)] * 9, cap=False)
        for b in np.linspace(0.3, math.pi - 0.3, 6):           # hoops
            tube(solid, [v3(x + math.cos(a) * r * math.sin(b), y + r * math.cos(b), math.sin(a) * r * math.sin(b)) for a in np.linspace(0, math.tau, 19)], [0.0055] * 19, 4, [hexc('#cfa463')] * 19, [(0, 0)] * 19, cap=False)
        sphere(solid, v3(x, y - r - 0.03, 0), 0.022, hexc('#cfa463'), 7)
    for x in (-1.05, -0.26, 0.5, 1.16):
        n = 5 + int(x * 7) % 3
        cylinder(solid, v3(x, 2.84, -0.05), v3(x, 2.84 - 0.12 * n, -0.05), 0.0025, 0.0025, 4, white)
        for i in range(n):
            q = v3(x, 2.74 - 0.12 * i, -0.05)
            if i % 3 == 1:
                sphere(solid, q, 0.021, [hexc('#7cc9c4'), hexc('#e9a69a')][i % 2], 8)
            else:
                fan(solid, q, 0.04, [hexc('#f3dfcd'), hexc('#fbf3e6'), hexc('#efb9ad')][(i + int(x * 9)) % 3], rot_y(i * 1.3 + x))
    emit('bayGate', 'tri-wood', 0, wood, custom_normals=False, sharp_angle=50)
    emit('bayGate', 'solid', 0, solid); emit('bayGate', 'canvas', 0, cloth); emit('bayGate', 'leaf-bloom', 0, bloom); emit('bayGate', 'glow', 0, glow)


# ------------------------------------------------------------------ low growth on the sand
def leaf_pair(mb, p, d, n, size, col, wind):
    """The two-lobed leaf of beach morning glory: folded along the middle, notched at the tip."""
    s = np.cross(d, n)
    up = n * size * 0.16
    base = mb.add(p, n, shade(col, 0.72), PLAIN, wind)
    notch = mb.add(p + d * size * 0.8, n, shade(col, 0.95), PLAIN, wind)
    for k in (-1, 1):
        nn = norm(n - s * k * 0.3)
        a = mb.add(p + d * size * 0.3 + s * k * size * 0.46 + up, nn, col, PLAIN, wind)
        b = mb.add(p + d * size * 0.72 + s * k * size * 0.5 + up, nn, shade(col, 1.08), PLAIN, wind)
        c = mb.add(p + d * size * 1.02 + s * k * size * 0.24 + up * 0.7, nn, shade(col, 1.12), PLAIN, wind)
        for t in ((base, a, notch), (a, b, notch), (b, c, notch)):
            mb.tri(*(t if k < 0 else t[::-1]))


def trumpet(mb, p, n, size, col, wind):
    """An open morning glory seen from above: a funnel with a dark throat and a paler star."""
    a = norm(np.cross(n, v3(1, 0, 0) if abs(n[0]) < 0.8 else v3(0, 0, 1)))
    b = np.cross(n, a)
    rows = []
    for r, h, c in ((0.1, -0.5, shade(col, 0.42)), (0.24, -0.12, shade(col, 0.7)), (0.62, 0.16, mix(col, (1, 1, 1), 0.12)), (1.0, 0.24, col)):
        rows.append([mb.add(p + (a * math.cos(math.tau * i / 10) + b * math.sin(math.tau * i / 10)) * size * r * (1.0 if i % 2 or r < 0.9 else 0.93) + n * size * h,
                            norm(n + (a * math.cos(math.tau * i / 10) + b * math.sin(math.tau * i / 10)) * -0.45), mix(c, (1, 1, 1), 0.22 if i % 2 == 0 and 0.2 < r < 0.9 else 0), PLAIN, wind) for i in range(10)])
    for u, v in zip(rows, rows[1:]):
        for i in range(10):
            j = (i + 1) % 10
            mb.quad(u[i], v[i], v[j], u[j])


def creeper(emit, name, seed, runners, reach):
    """A mat of runners that wander out from a few roots and fork, thick in the middle and frayed at the rim."""
    rng = random.Random(seed)
    fr = MB()
    green = [hexc('#4e8a35'), hexc('#6aa445'), hexc('#3f7a33'), hexc('#86b550')]
    todo = []
    for k in range(runners):
        a = k * 2.39996
        r = reach * 0.42 * math.sqrt(k / runners)
        todo.append((v3(math.cos(a) * r, 0, math.sin(a) * r), a + rng.uniform(-1.3, 1.3), reach * rng.uniform(0.4, 0.75), 0))
    while todo:
        p, a, L, deep = todo.pop()
        n, bend = max(4, int(L / 0.1)), rng.uniform(-1.2, 1.2)
        pts = [p]
        for i in range(n):
            a += bend / n + rng.uniform(-0.3, 0.3)
            pts.append(pts[-1] + v3(math.cos(a), 0, math.sin(a)) * L / n)
            if deep < 1 and 2 < i < n - 3 and rng.random() < 0.14:
                todo.append((pts[-1], a + rng.choice((-1, 1)) * rng.uniform(0.6, 1.2), L * rng.uniform(0.3, 0.5), deep + 1))
        line = [q + UP * (0.012 + 0.012 * math.sin(i * 1.3 + a)) for i, q in enumerate(pts)]
        tube(fr, line, [0.006 - 0.0035 * i / n for i in range(n + 1)], 3, [mix(hexc('#8a5a4a'), hexc('#7d9a48'), i / n) for i in range(n + 1)], [(0, 0)] * (n + 1), cap=False)
        for i in range(1, n + 1):
            t = i / n
            d = norm(pts[i] - pts[i - 1]); s = np.cross(UP, d)
            for side in ((-1, 1) if rng.random() < 0.6 else (rng.choice((-1, 1)),)):
                out = norm(s * side + d * rng.uniform(-0.3, 0.8))
                h, size = rng.uniform(0.03, 0.12) * (1.1 - 0.6 * t), rng.uniform(0.09, 0.14) * (1.05 - 0.4 * t)
                q = line[i] + out * rng.uniform(0.02, 0.08) + UP * h
                tilt = norm(UP + out * rng.uniform(-0.15, 0.5) + v3(rng.gauss(0, 0.16), 0, rng.gauss(0, 0.16)))
                leaf_pair(fr, q, norm(out - tilt * float(np.dot(out, tilt))), tilt, size, shade(mix(green[rng.randrange(4)], hexc('#a9bd55'), 0.4 * t), rng.uniform(0.82, 1.1)), (0.015, rng.random()))
            if rng.random() < 0.11 and 0.1 < t < 0.95:
                q = line[i] + v3(rng.uniform(-0.04, 0.04), rng.uniform(0.12, 0.18), rng.uniform(-0.04, 0.04))
                trumpet(fr, q, norm(UP + v3(rng.gauss(0, 0.35), 0, rng.gauss(0, 0.35))), rng.uniform(0.05, 0.066), mix(hexc('#cf62b4'), hexc('#a86ad2'), rng.random()), (0.03, rng.random()))
    emit(name, 'frond', 0, fr)


def lily(emit):
    """A clump of spider lilies: long arching straps and white flowers with thread-thin petals."""
    rng = random.Random(31)
    fr = MB()
    for k in range(30):
        a = k * 2.39996
        o, s = v3(math.cos(a), 0, math.sin(a)), v3(-math.sin(a), 0, math.cos(a))
        L, rise, w = rng.uniform(0.7, 1.05), math.radians(rng.uniform(48, 84)), rng.uniform(0.032, 0.046)
        p, prev = o * 0.05 * math.sqrt(k / 6), None
        col = mix(hexc('#3c7432'), hexc('#7fae49'), rng.random() * 0.8)
        for i in range(8):
            t = i / 7
            e = rise - 1.9 * t ** 1.9
            ww = w * min(1.0, 0.55 + 2 * t) * (1 - t ** 4)
            n = norm(UP * math.cos(e) - o * math.sin(e))
            cur = (fr.add(p - s * ww + n * ww * 0.35, norm(n + s * 0.3), shade(col, 0.62 + 0.5 * t), PLAIN, (0.25 * t * t, k * 0.13)), fr.add(p, n, shade(col, 0.52 + 0.45 * t), PLAIN, (0.25 * t * t, k * 0.13)), fr.add(p + s * ww + n * ww * 0.35, norm(n - s * 0.3), shade(col, 0.62 + 0.5 * t), PLAIN, (0.25 * t * t, k * 0.13)))
            if prev:
                fr.quad(prev[0], prev[1], cur[1], cur[0]); fr.quad(prev[1], prev[2], cur[2], cur[1])
            prev = cur
            p = p + (o * math.cos(e) + UP * math.sin(e)) * L / 7
    for k in range(5):
        a = k * 1.26 + 0.4
        h, lean = rng.uniform(0.72, 0.95), rng.uniform(0.12, 0.3)
        top = v3(math.cos(a) * lean, h, math.sin(a) * lean)
        tube(fr, [v3(0, 0, 0), top * v3(0.35, 0.55, 0.35), top], [0.016, 0.013, 0.012], 5, [hexc('#5e8f3e')] * 3, [(0, 0), (0.08, 0.1 * k), (0.2, 0.1 * k)])
        for m in range(7):
            b = m * 2.39996
            d = norm(v3(math.cos(b), 0.5 + 0.5 * (m % 2), math.sin(b)))
            c = top + d * 0.085
            tube(fr, [top, c], [0.005, 0.006], 4, [hexc('#9dbb6c'), hexc('#f3f6e4')], [(0.2, 0.1 * k)] * 2, cap=False)
            u = norm(np.cross(d, v3(0, 0, 1) if abs(d[2]) < 0.8 else v3(1, 0, 0))); w_ = np.cross(d, u)
            for q in range(6):                                 # petals curl back
                g = math.tau * q / 6 + m
                e = u * math.cos(g) + w_ * math.sin(g); f = np.cross(d, e)
                A = [fr.add(c + e * r + d * z + f * x, norm(d + e * 0.3), shade((1.0, 0.99, 0.94), 0.86 + 0.14 * (r > 0.03)), PLAIN, (0.22, 0.1 * k)) for r, z, x in ((0.006, 0.01, -0.007), (0.006, 0.01, 0.007), (0.062, 0.022, -0.006), (0.062, 0.022, 0.006), (0.105, -0.022, 0))]
                fr.quad(A[0], A[1], A[3], A[2]); fr.tri(A[2], A[3], A[4])
            for q in range(6):
                g = math.tau * q / 6 + m + 0.5
                e = norm(d * 1.5 + u * math.cos(g) + w_ * math.sin(g)) * 0.075
                f = norm(np.cross(e, d)) * 0.0022
                A = [fr.add(c + x, d, col, PLAIN, (0.22, 0.1 * k)) for x, col in ((-f, hexc('#e9f0c8')), (f, hexc('#e9f0c8')), (e, hexc('#e0a23a')))]
                fr.tri(*A)
    emit('bayLily', 'frond', 0, fr)


def grass(emit, name, seed, blades, h0):
    rng = random.Random(seed)
    fr = MB()
    for k in range(blades):
        a, r = k * 2.39996, 0.2 * math.sqrt(k / blades)
        o = v3(math.cos(a), 0, math.sin(a)); s = v3(-o[2], 0, o[0])
        yaw = rng.uniform(-0.6, 0.6); o2 = rot_y(yaw) @ o
        L, e0, p, prev = h0 * rng.uniform(0.6, 1.15), math.radians(rng.uniform(58, 88)), o * r, None
        col = mix(hexc('#7d9a4a'), hexc('#c9bd74'), rng.random() ** 1.6)
        for i in range(5):
            t = i / 4
            e = e0 - 1.25 * t * t * rng.uniform(0.7, 1.2)
            w = 0.012 * (1 - t) ** 0.7 + 0.0008
            wind = (0.35 * t * t, 0.1 * (k % 7))
            n = norm(o2 * -0.4 + UP + s * 0.2)
            cur = (fr.add(p - s * w, n, shade(col, 0.6 + 0.55 * t), PLAIN, wind), fr.add(p + s * w, n, shade(col, 0.6 + 0.55 * t), PLAIN, wind))
            if prev:
                fr.quad(prev[0], prev[1], cur[1], cur[0])
            prev = cur
            p = p + (o2 * math.cos(e) + UP * math.sin(e)) * L / 4
        if k % 9 == 0:                                         # a plume of seed
            for m in range(9):
                q = p - UP * 0.03 * m + o2 * 0.012 * m + v3(rng.gauss(0, 0.012), 0, rng.gauss(0, 0.012))
                c = hexc('#e6d29a')
                A = [fr.add(q + d, UP, c, PLAIN, (0.36, 0.1 * (k % 7))) for d in (s * 0.007, -s * 0.007, UP * 0.045 + o2 * 0.008)]
                fr.tri(*A)
    emit(name, 'frond', 0, fr)


def spiral(mb, c, r, L, col, M, stripe=None):
    """A turret or cone shell lying on its side."""
    rows, turns, n = 26, 5.5, 8
    prev = None
    for i in range(rows + 1):
        t = i / rows
        rad = r * (1 - t) ** 0.9 * (1 + 0.16 * math.sin(t * turns * math.tau)) + 0.0012
        ring = []
        for j in range(n):
            a = math.tau * j / n
            p = v3(math.cos(a) * rad, math.sin(a) * rad, L * (t - 0.4))
            cc = mix(col, stripe or shade(col, 0.72), 0.5 + 0.5 * math.sin(t * turns * math.tau + 1.2))
            ring.append(mb.add(c + M @ p, M @ norm(v3(math.cos(a), math.sin(a), 0.3)), cc, PLAIN))
        if prev:
            for j in range(n):
                k = (j + 1) % n
                mb.quad(prev[j], prev[k], ring[k], ring[j])
        prev = ring


def shells(emit, name, seed, count, radius):
    rng = random.Random(seed)
    s = MB()
    tones = [hexc(h) for h in ('#f6e6d2', '#f2c4b2', '#fbf6ec', '#e8a58f', '#d9b38c', '#c9a4b8', '#f0d59c')]
    for k in range(count):
        a, r = k * 2.39996 + rng.uniform(-0.4, 0.4), radius * math.sqrt((k + 0.3) / count) * rng.uniform(0.7, 1.1)
        c = v3(math.cos(a) * r, 0, math.sin(a) * r * 0.6)
        col, turn, kind = tones[rng.randrange(7)], rot_y(rng.uniform(0, 6.3)), k % 9
        if kind in (0, 3, 6):
            q = rng.uniform(0.03, 0.055)
            fan(s, c + v3(0, q * 0.12, 0), q, col, turn @ rot_x(-1.45 + rng.uniform(-0.15, 0.2)) @ rot_z(rng.uniform(-0.2, 0.2)))
        elif kind in (1, 5):
            q = rng.uniform(0.014, 0.026)
            spiral(s, c + v3(0, q * 0.8, 0), q, q * rng.uniform(3.2, 5), col, turn @ rot_x(0.06), stripe=tones[(k + 3) % 7])
        elif kind == 2:
            star(s, c + v3(0, 0.004, 0), rng.uniform(0.06, 0.1), [hexc('#e8743c'), hexc('#d9534a'), hexc('#e9a24b')][rng.randrange(3)], turn @ rot_x(-math.pi / 2))
        elif kind == 4:                                        # sand dollar with its five petals
            q = rng.uniform(0.035, 0.05)
            lathe(s, [(q, 0.0), (q * 0.97, 0.006), (q * 0.6, 0.012), (0.0005, 0.014)], 18, hexc('#efe7d6'), at=tuple(c))
            for m in range(5):
                b = m * math.tau / 5
                soft(s, c + turn @ v3(math.cos(b) * q * 0.42, 0.0115, math.sin(b) * q * 0.42), (q * 0.27, 0.002, q * 0.09), hexc('#cbbd9f'), e=(1, 1), seg=(8, 4), M=turn @ rot_y(-b))
        elif kind == 7:                                        # a branch of bleached coral
            for m in range(4):
                b = turn @ v3(math.cos(m * 1.5), 0.25 + 0.2 * (m % 2), math.sin(m * 1.5)) * rng.uniform(0.035, 0.065)
                tube(s, [c + v3(0, 0.008, 0), c + b * 0.55 + v3(0, 0.012, 0), c + b], [0.009, 0.008, 0.005], 6, [hexc('#f4eee2')] * 3, [(0, 0)] * 3)
        else:                                                  # sea glass and pebbles
            q = rng.uniform(0.012, 0.024)
            soft(s, c + v3(0, q * 0.4, 0), (q * 1.2, q * 0.6, q), [hexc('#78c8b4'), hexc('#9fd0de'), hexc('#c9beab'), hexc('#8e8a84')][rng.randrange(4)], e=(0.9, 0.9), seg=(9, 5), M=turn)
    emit(name, 'solid', 0, s)


def build_shore(emit):
    # A runs low over the sand before it climbs: its trunk is a seat. B stands behind it.
    palm(emit, 'bayPalmA', 7, [(0, -0.7, -0.15), (0, 0.12, 0.15), (0.05, 0.62, 1.1), (0.1, 0.98, 2.3), (0.05, 1.7, 3.6), (-0.05, 3.2, 4.8), (-0.1, 5.0, 5.5), (0, 6.7, 5.9)], 30, 4.3)
    palm(emit, 'bayPalmB', 9, [(0, -0.7, 0), (0, 0.5, 0.12), (0.1, 2.2, 0.7), (0.12, 4.2, 1.7), (0.02, 6.3, 2.75), (-0.05, 8.3, 3.5)], 28, 4.1)
    swing_beam(emit)
    gate(emit)
    creeper(emit, 'bayCreeperA', 3, 26, 1.9)
    creeper(emit, 'bayCreeperB', 8, 15, 1.35)
    lily(emit)
    grass(emit, 'bayGrassA', 5, 110, 0.85)
    grass(emit, 'bayGrassB', 6, 70, 0.6)
    shells(emit, 'bayShellsA', 2, 26, 1.5)
    shells(emit, 'bayShellsB', 4, 18, 1.0)
