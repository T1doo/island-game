"""What the islanders wear, carry and work with: hats, scarves, a ukulele, an easel with a painting on it, a broom...

Exported as public/models/npc.glb (see build_scenery.py); src/game/npc/wear.ts puts the pieces on people.
Part kinds are those of scenery_beach.py. Sizes are metres on the unscaled character (1.8 m).

Frames:
  worn on the head   origin in the middle of the head at brow height, +Z the way the face looks
  worn on the chest  origin at the pit of the neck, +Z forward
  held in one fist   origin in the middle of the grip, +Y out of the thumb side of the fist, +Z the way the knuckles point
  held in two hands  origin at the lower hand, +Y towards the upper one
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, out
from skit import (DARK, IRON, PAINT_WHITE, RED, ROPE, TEAL, WARM, WHITE, WOOD, WOOD_DARK, WOOD_PALE, YELLOW, cone, lashing, lathe, rope, sheet, sphere, torus)

SOFT = dict()                     # smooth shading with the normals given
STRAW = hexc('#d8bd7e')
STRAW_D = hexc('#a98a4e')
KOA = hexc('#9c5a2c')
KOA_D = hexc('#5a2f18')
SPRUCE = hexc('#d9a866')
STEEL = hexc('#a9b0b4')
BLACK = hexc('#1d1f22')
LINEN = hexc('#efe6d2')


def bent(mb, fn):
    """Move every vertex with fn(p) and leave the normals to be worked out from the faces."""
    mb.v = [tuple(fn(np.array(p))) for p in mb.v]
    return mb


# ------------------------------------------------------------------ on the head
def hats(emit):
    # bamboo rain hat: rings of woven strips over ribs, a lining band and a chin cord
    m = MB()
    seg, rings = 40, 11
    R, top = 0.255, 0.2

    def prof(t):          # t: 0 at the tip, 1 at the brim
        return R * t, top - 0.215 * t ** 0.82
    ids = []
    for i in range(rings + 1):
        t = i / rings
        r, y = prof(max(t, 0.02))
        row = []
        for j in range(seg):
            a = math.tau * j / seg
            weave = 0.92 + 0.13 * ((i + j) % 2) + (0.05 if j % 5 == 0 else 0)
            c = shade(STRAW, weave * (0.86 + 0.16 * t))
            bump = 0.0022 * ((i + j) % 2)
            row.append(m.add(v3(math.cos(a) * r, y + bump, math.sin(a) * r), norm(v3(math.cos(a) * 0.62, 0.78, math.sin(a) * 0.62)), c))
        ids.append(row)
    for i in range(rings):
        for j in range(seg):
            m.quad(ids[i][j], ids[i][(j + 1) % seg], ids[i + 1][(j + 1) % seg], ids[i + 1][j])
    low = []
    for i in (0, rings // 2, rings):                                        # underside, darker
        r, y = prof(max(i / rings, 0.02))
        low.append([m.add(v3(math.cos(math.tau * j / seg) * r, y - 0.007, math.sin(math.tau * j / seg) * r), v3(0, -1, 0), shade(STRAW_D, 0.7)) for j in range(seg)])
    for a, b in zip(low, low[1:]):
        for j in range(seg):
            m.quad(a[j], b[j], b[(j + 1) % seg], a[(j + 1) % seg])
    torus(m, (0, prof(1)[1] - 0.003, 0), R, 0.0055, STRAW_D, 40, 5)
    for k in range(8):                                                      # ribs
        a = math.tau * k / 8
        pts = [v3(math.cos(a) * prof(t)[0], prof(t)[1] + 0.003, math.sin(a) * prof(t)[0]) for t in (0.03, 0.35, 0.7, 1.0)]
        tube(m, pts, [0.003] * 4, 4, [STRAW_D] * 4, [(0, 0)] * 4, cap=False)
    sphere(m, v3(0, top, 0), 0.012, STRAW_D, 8, squash=(1, 0.7, 1))
    for sx in (-1, 1):                                                       # chin cord
        rope(m, v3(sx * 0.088, 0.055, 0.0), v3(sx * 0.03, -0.135, 0.045), -0.012, 0.0022, 6, 4, hexc('#7a3b2e'))
    rope(m, v3(-0.03, -0.135, 0.045), v3(0.03, -0.135, 0.045), 0.006, 0.0024, 4, 4, hexc('#7a3b2e'))
    emit('hatBamboo', 'solid', 0, m, **SOFT)

    # headscarf: cloth over the hair, knotted at the back (takes the tint)
    m = MB()
    nu, nv = 36, 12
    grid = []
    for j in range(nv + 1):
        v = j / nv
        row = []
        for i in range(nu):
            a = math.tau * i / nu                     # 0 at +X, a quarter turn is the face
            front = max(0.0, math.sin(a))
            low_y = 0.052 - 0.115 * (1 - front) ** 1.3 if front > 0 else -0.063 - 0.02 * abs(math.sin(a))
            th = v * math.pi / 2
            fold = 1 + 0.012 * math.sin(a * 9 + v * 3) * v
            rx, rz = 0.101 * fold, 0.121 * fold
            y = low_y + (0.135 - low_y) * math.cos(th)
            s = math.sin(th) ** 0.62
            p = v3(math.cos(a) * rx * s, y, math.sin(a) * rz * s - 0.012)
            c = shade(PAINT_WHITE, 0.93 + 0.07 * math.sin(a * 9 + v * 3) - (0.12 if v > 0.93 else 0))
            row.append(m.add(p, norm(v3(math.cos(a) * s, 0.9 * math.cos(th) + 0.1, math.sin(a) * s)), c))
        grid.append(row)
    for j in range(nv):
        for i in range(nu):
            m.quad(grid[j][i], grid[j][(i + 1) % nu], grid[j + 1][(i + 1) % nu], grid[j + 1][i])
    sphere(m, v3(0, -0.05, -0.145), 0.021, PAINT_WHITE, 10, squash=(1.2, 0.9, 0.8))
    for sx in (-1, 1):
        def tail(u, v, sx=sx):
            return v3(sx * (0.008 + 0.05 * v) + (u - 0.5) * (0.018 + 0.05 * v), -0.05 - 0.13 * v, -0.15 - 0.02 * math.sin(v * 3) - 0.006 * math.cos(u * 9))
        sheet(m, tail, 4, 6, lambda u, v: shade(PAINT_WHITE, 0.95 - 0.1 * v))
    emit('headscarf', 'paint', 0, _two_sided(m))

    # visor cap for the beach
    m = MB()
    lathe(m, [(0.104, 0.028), (0.106, 0.075)], 30, PAINT_WHITE, cols=[shade(PAINT_WHITE, 0.9), PAINT_WHITE], M=np.diag([0.98, 1, 1.16]), at=(0, 0, -0.01))

    def brim(u, v):
        a = math.pi * (0.1 + 0.8 * u)
        r = 1 + 0.75 * v * math.sin(a) ** 0.6
        return v3(math.cos(a) * 0.104 * (1 + 0.12 * v), 0.036 - 0.03 * v * math.sin(a) - 0.012 * abs(math.cos(a)) * v, math.sin(a) * 0.121 * r - 0.01)
    sheet(m, brim, 18, 5, lambda u, v: shade(PAINT_WHITE, 1.0 - 0.06 * (v > 0.9)))
    emit('visor', 'paint', 0, _two_sided(m))

    # round spectacles
    m = MB()
    ex, ez = 0.034, 0.107
    for sx in (-1, 1):
        torus(m, (sx * ex, -0.012, ez - 0.004), 0.0225, 0.0018, hexc('#6b4a26'), 22, 6, M=rot_x(math.pi / 2))
        pts = [v3(sx * (ex + 0.0225), -0.008, ez - 0.006), v3(sx * 0.078, -0.006, 0.07), v3(sx * 0.0885, -0.008, 0.0), v3(sx * 0.0875, -0.03, -0.022)]
        tube(m, pts, [0.0017] * 4, 5, [hexc('#6b4a26')] * 4, [(0, 0)] * 4)
    pts = [v3(-0.0118, -0.008, ez - 0.002), v3(0, -0.004, ez + 0.004), v3(0.0118, -0.008, ez - 0.002)]
    tube(m, pts, [0.0018] * 3, 5, [hexc('#6b4a26')] * 3, [(0, 0)] * 3)
    emit('glassesRound', 'solid', 0, m, **SOFT)

    # an old man's beard: a full tuft of fine locks from the chin, and a moustache drooping either side
    m = MB()
    rng = random.Random(5)
    for k in range(64):
        a = -1.25 + 2.5 * ((k * 0.618) % 1.0)
        d = rng.random()
        x0, z0 = math.sin(a) * (0.05 - 0.02 * d), 0.052 + math.cos(a) * (0.036 - 0.018 * d)
        L = (0.115 - 0.05 * abs(a)) * (0.75 + 0.4 * rng.random())
        c = mix(hexc('#d9d6cf'), hexc('#f7f5f0'), rng.random())
        p = [v3(x0, -0.092 + 0.024 * abs(a), z0), v3(x0 * 1.02, -0.092 - L * 0.4, z0 + 0.012), v3(x0 * 0.7, -0.092 - L * 0.8, z0 + 0.008), v3(x0 * 0.35, -0.092 - L * 1.2, z0 - 0.002 + 0.008 * rng.random())]
        tube(m, p, [0.0085, 0.0095, 0.006, 0.001], 5, [shade(c, 0.86), c, c, c], [(0, 0)] * 4)
    for sx in (-1, 1):
        for k in range(9):
            t = k / 8
            c = mix(hexc('#dedbd4'), hexc('#faf8f4'), rng.random())
            p = [v3(sx * (0.003 + 0.006 * t), -0.058 + 0.004 * t, 0.112 - 0.002 * t), v3(sx * (0.02 + 0.004 * t), -0.063 - 0.004 * t, 0.107 - 0.003 * t), v3(sx * (0.037 + 0.004 * t), -0.082 - 0.012 * t, 0.092), v3(sx * (0.042 + 0.003 * t), -0.11 - 0.03 * t, 0.084)]
            tube(m, p, [0.0032, 0.0052, 0.0036, 0.0008], 5, [shade(c, 0.9), c, c, c], [(0, 0)] * 4)
    emit('beardLong', 'solid', 0, m, **SOFT)


def _two_sided(mb):
    """Cloth that is worn is drawn like paint (the waving, camera-shy cloth of the awnings is not for people), so it needs its back drawn too."""
    base, n = len(mb.v), len(mb.f)
    for i in range(base):
        mb.add(np.array(mb.v[i]) - np.array(mb.n[i]) * 0.0012, -np.array(mb.n[i]), shade(mb.c[i], 0.86))
    for f in mb.f[:n]:
        mb.f.append(tuple(base + k for k in reversed(f)))
    return mb


# ------------------------------------------------------------------ round the neck and on the back
def neckwear(emit):
    # a towel round the neck, its two ends on the chest (tint)
    m = MB()
    path = []
    for i in range(25):
        t = i / 24
        a = math.pi * (1.0 - 2 * t) * 0.5               # from the left collarbone round the nape to the right one
        path.append(v3(math.sin(a) * 0.088, 0.035 + 0.02 * math.cos(a), -0.055 - 0.052 * math.cos(a) + 0.05))
    # the band
    n = len(path)
    ring = []
    for i, p in enumerate(path):
        t = i / (n - 1)
        a = math.pi * (1.0 - 2 * t) * 0.5
        outd = norm(v3(math.sin(a), 0, -math.cos(a)))
        for w in range(6):
            s = w / 5
            q = p + outd * (0.012 + 0.03 * math.sin(s * math.pi / 1.6)) + UP * (0.028 - 0.06 * s)
            c = PAINT_WHITE if w not in (3,) else hexc('#c9c2b4')
            ring.append(m.add(q, norm(outd + UP * 0.6), shade(c, 0.95 + 0.05 * math.sin(i * 2.1))))
    for i in range(n - 1):
        for w in range(5):
            a = i * 6 + w
            m.quad(a, a + 1, a + 7, a + 6)
    for sx in (-1, 1):
        def end(u, v, sx=sx):
            x = sx * (0.062 + 0.012 * v + (u - 0.5) * 0.075)
            z = 0.022 + 0.078 * min(1.0, v * 2.4) ** 0.7 + 0.022 * v + 0.004 * math.sin(u * 8)
            return v3(x, 0.052 - 0.36 * v + (0.012 * (1 - v)), z)
        sheet(m, end, 6, 12, lambda u, v: hexc('#c9c2b4') if 0.84 < v < 0.9 or 0.93 < v < 0.96 else shade(PAINT_WHITE, 0.96 + 0.04 * math.sin(u * 8)))
    emit('neckTowel', 'paint', 0, _two_sided(m))

    # a whistle on a lanyard
    m = MB()
    for sx in (-1, 1):
        rope(m, v3(sx * 0.07, 0.05, -0.02), v3(sx * 0.012, -0.17, 0.128), -0.02, 0.0028, 10, 4, RED)
    rope(m, v3(-0.07, 0.05, -0.02), v3(0.07, 0.05, -0.02), -0.012, 0.0028, 8, 4, RED)
    cylinder(m, v3(-0.011, -0.187, 0.136), v3(0.011, -0.187, 0.136), 0.015, 0.015, 14, YELLOW)
    box(m, v3(0, -0.177, 0.152), (0.009, 0.006, 0.016), YELLOW)
    torus(m, (0, -0.17, 0.13), 0.006, 0.0014, STEEL, 10, 4, M=rot_z(math.pi / 2))
    emit('whistle', 'solid', 0, m, **HARD)

    # a rucksack with a bedroll and a bottle (tint)
    p, s = MB(), MB()

    def sack(u, v):
        a = math.tau * u
        th = math.pi * v
        ex = 0.6
        ca, sa = math.cos(a), math.sin(a)
        ct, st = math.cos(th), math.sin(th)
        f = lambda q: math.copysign(abs(q) ** ex, q)
        return v3(0.15 * f(ca) * f(st), -0.17 + 0.205 * f(ct), -0.205 + 0.085 * f(sa) * f(st))
    sheet(p, sack, 28, 16, lambda u, v: shade(PAINT_WHITE, 0.98 if v > 0.27 else 0.88))
    for x in (-0.075, 0.075):
        box(p, v3(x, -0.25, -0.295), (0.055, 0.07, 0.018), shade(PAINT_WHITE, 0.9))
        box(p, v3(x, -0.19, -0.3), (0.058, 0.02, 0.018), shade(PAINT_WHITE, 0.8))
        box(s, v3(x, -0.215, -0.32), (0.008, 0.012, 0.003), hexc('#c9a24a'))
    cylinder(s, v3(-0.17, 0.065, -0.2), v3(0.17, 0.065, -0.2), 0.055, 0.055, 18, hexc('#6f7f4a'))
    for x in (-0.09, 0.09):
        torus(s, (x, 0.065, -0.2), 0.056, 0.005, hexc('#5a3a22'), 18, 5, M=rot_z(math.pi / 2))
    lathe(s, [(0.028, -0.33), (0.031, -0.32), (0.031, -0.21), (0.014, -0.19), (0.014, -0.17)], 14, TEAL, at=(0.165, 0, -0.2), cap=True)
    for sx in (-1, 1):                                                       # straps over the shoulders and under the arms
        pts = [v3(sx * 0.09, 0.03, -0.14), v3(sx * 0.1, 0.075, -0.05), v3(sx * 0.105, 0.05, 0.055), v3(sx * 0.115, -0.05, 0.115), v3(sx * 0.13, -0.17, 0.115), v3(sx * 0.165, -0.26, 0.03), v3(sx * 0.14, -0.3, -0.14)]
        tube(s, pts, [0.02] * 7, 8, [hexc('#5a4632')] * 7, [(0, 0)] * 7, squash=[(1, 0.32)] * 7, cap=False)
    emit('rucksack', 'paint', 0, p, **HARD)
    emit('rucksack', 'solid', 0, s, **HARD)


# ------------------------------------------------------------------ ukulele
def ukulele(emit):
    """Sound box centre at the origin, neck along +Y, strings facing +Z. 0.62 m long."""
    m = MB()

    def outline(a):
        """half-width profile of the box: two bouts and a waist; a runs round the box, 0 = +X"""
        y = math.sin(a) * 0.118
        t = (y + 0.118) / 0.236
        w = 0.083 * math.sqrt(max(0.0, 1 - (2 * t - 1) ** 2)) * (1.0 + 0.16 * math.cos(t * math.pi * 2.0) - 0.12 * t) + 0.004
        w -= 0.017 * math.exp(-((t - 0.6) / 0.11) ** 2)
        return math.copysign(1, math.cos(a)) * w if abs(math.cos(a)) > 1e-6 else 0.0, y
    n = 56
    pts = [outline(math.tau * (i + 0.5) / n) for i in range(n)]
    D = 0.029
    for (z, nz, base) in ((D, 1, SPRUCE), (-D, -1, KOA)):
        for r0, r1 in ((0.0, 0.3), (0.3, 0.62), (0.62, 0.93), (0.93, 1.0)):
            ra = [m.add(v3(x * r0, y * r0, z + nz * 0.0025 * (1 - r0 * r0)), v3(0, 0, nz), shade(base, 0.95 + 0.09 * math.sin(x * r0 * 420)) if r1 < 1 else LINEN) for x, y in pts]
            rb = [m.add(v3(x * r1, y * r1, z + nz * 0.0025 * (1 - r1 * r1)), v3(0, 0, nz), shade(base, 0.95 + 0.09 * math.sin(x * r1 * 420)) if r1 < 1 else LINEN) for x, y in pts]
            for i in range(n):
                k = (i + 1) % n
                m.quad(ra[i], rb[i], rb[k], ra[k]) if nz > 0 else m.quad(ra[i], ra[k], rb[k], rb[i])
    for i in range(n):                                                       # the ribs
        k = (i + 1) % n
        (x0, y0), (x1, y1) = pts[i], pts[k]
        nn = norm(v3(y1 - y0, -(x1 - x0), 0))
        ids = [m.add(v3(x0, y0, D), nn, KOA), m.add(v3(x0, y0, -D), nn, shade(KOA, 0.8)), m.add(v3(x1, y1, -D), nn, shade(KOA, 0.8)), m.add(v3(x1, y1, D), nn, KOA)]
        m.quad(*ids)
    f = D + 0.003
    lathe(m, [(0.0001, 0), (0.023, 0)], 24, BLACK, at=(0, 0.03, f), M=rot_x(math.pi / 2))
    sphere(m, v3(0, 0.03, f - 0.0015), 0.0225, BLACK, 18, squash=(1, 1, 0.08))
    torus(m, (0, 0.03, f), 0.0255, 0.0016, LINEN, 26, 5, M=rot_x(math.pi / 2))
    torus(m, (0, 0.03, f), 0.029, 0.001, KOA_D, 26, 4, M=rot_x(math.pi / 2))
    box(m, v3(0, -0.066, f + 0.003), (0.032, 0.007, 0.004), KOA_D)                            # bridge
    box(m, v3(0, -0.066, f + 0.0075), (0.024, 0.0014, 0.0016), LINEN)
    # neck, fingerboard, frets, head and pegs
    tube(m, [v3(0, 0.1, D - 0.017), v3(0, 0.14, D - 0.011), v3(0, 0.36, D - 0.008)], [0.021, 0.018, 0.016], 10, [KOA] * 3, [(0, 0)] * 3, squash=[(1, 1)] * 3)
    box(m, v3(0, 0.215, f + 0.0015), (0.0185, 0.15, 0.0028), KOA_D)
    for k in range(11):
        y = 0.362 - 0.34 * (1 - 2 ** (-(k + 1) / 12)) * 1.0
        if y > 0.07:
            box(m, v3(0, y, f + 0.0047), (0.0185, 0.0009, 0.0009), STEEL)
    for k in (3, 5, 7):
        sphere(m, v3(0, 0.362 - 0.34 * (1 - 2 ** (-(k - 0.5) / 12)), f + 0.0043), 0.0028, LINEN, 8, squash=(1, 1, 0.2))
    box(m, v3(0, 0.366, f + 0.004), (0.019, 0.0022, 0.004), LINEN)                            # nut
    Mh = rot_x(-0.2)
    box(m, v3(0, 0.41, D - 0.008), (0.026, 0.042, 0.0075), KOA_D, M=Mh)
    for sx in (-1, 1):
        for y in (0.392, 0.425):
            cylinder(m, v3(sx * 0.02, y, D - 0.008), v3(sx * 0.038, y, D - 0.008), 0.0025, 0.0025, 6, STEEL)
            sphere(m, v3(sx * 0.043, y, D - 0.008), 0.0085, LINEN, 9, squash=(0.8, 1, 0.55))
            cylinder(m, v3(sx * 0.014, y, D - 0.004), v3(sx * 0.014, y - 0.002, D + 0.009), 0.0035, 0.003, 7, STEEL)
    for k in range(4):                                                       # strings
        x0, x1 = (k - 1.5) * 0.0125, (k - 1.5) * 0.0092
        cylinder(m, v3(x0, -0.066, f + 0.0095), v3(x1, 0.366, f + 0.0085), 0.0006, 0.0006, 3, hexc('#f5f3ea'), cap=False)
    emit('ukulele', 'solid', 0, m, **SOFT)


# ------------------------------------------------------------------ painting
def easel(emit):
    """Beech easel with a blank canvas facing +Z (the painter stands 0.55 m in front of it); the pictures are drawn by src/game/npc/paintings.ts."""
    planks, solid = MB(), MB()
    lean = 0.2
    foot = 0.36
    for sx in (-1, 1):
        cylinder(solid, v3(sx * foot, 0, 0.14), v3(sx * 0.05, 1.62, -0.16), 0.017, 0.014, 8, WOOD_PALE)
        sphere(solid, v3(sx * foot, 0.008, 0.14), 0.02, WOOD_DARK, 8, squash=(1, 0.5, 1))
    cylinder(solid, v3(0, 0, -0.62), v3(0, 1.6, -0.17), 0.016, 0.013, 8, shade(WOOD_PALE, 0.9))
    cylinder(solid, v3(0, 0.62, 0.03), v3(0, 1.85, -0.2), 0.016, 0.014, 8, WOOD_PALE)                     # mast
    box(solid, v3(0, 1.62, -0.155), (0.1, 0.025, 0.02), WOOD)
    rope(solid, v3(0, 0.55, -0.46), v3(0, 0.62, 0.02), 0.05, 0.003, 6, 4)
    M = rot_x(-lean)
    cz = lambda y: 0.075 - math.tan(lean) * (y - 0.9)
    box(solid, v3(0, 0.9, cz(0.9) + 0.012), (0.36, 0.014, 0.035), WOOD, M=M)                              # tray
    cylinder(solid, v3(-0.33, 0.68, 0.055), v3(0.33, 0.68, 0.055), 0.012, 0.012, 7, WOOD_PALE)
    # the canvas: 0.62 x 0.46, on the tray
    w, h = 0.31, 0.23
    c = v3(0, 0.915 + h * math.cos(lean), cz(0.915 + h) + 0.012)
    box(solid, c - M @ v3(0, 0, 0.012), (w, h, 0.011), LINEN, M=M)
    box(solid, v3(0, c[1] + h * math.cos(lean) + 0.012, c[2] - math.sin(lean) * h), (0.04, 0.012, 0.03), WOOD, M=M)   # clamp
    for k, col in enumerate((RED, YELLOW, TEAL, PAINT_WHITE)):                                              # tubes of paint on the tray
        cylinder(solid, v3(0.14 + k * 0.05, 0.925, cz(0.9) + 0.035), v3(0.165 + k * 0.05, 0.925, cz(0.9) + 0.03), 0.008, 0.005, 7, col)
    emit('easel', 'solid', 0, solid, **HARD)

    # a finished picture leaning somewhere, and the paint box
    m = MB()
    M = rot_x(-0.3)
    box(m, M @ v3(0, 0.2, 0), (0.265, 0.195, 0.011), LINEN, M=M)
    emit('canvasLeaning', 'solid', 0, m, **HARD)
    m = MB()
    box(m, v3(0, 0.05, 0), (0.17, 0.045, 0.11), WOOD, top_col=WOOD_DARK)
    box(m, v3(0, 0.19, -0.13), (0.17, 0.1, 0.012), WOOD, M=rot_x(-0.25))
    for k, col in enumerate((RED, hexc('#f08a3a'), YELLOW, hexc('#5aa85a'), TEAL, hexc('#3a5fb0'), hexc('#8a4fa0'), PAINT_WHITE)):
        cylinder(m, v3(-0.14 + 0.04 * k, 0.103, -0.05), v3(-0.14 + 0.04 * k, 0.106, 0.03), 0.013, 0.009, 9, col)
    for k in range(3):
        cylinder(m, v3(-0.1 + 0.03 * k, 0.105, 0.075), v3(0.08 + 0.03 * k, 0.108, 0.07), 0.004, 0.003, 6, WOOD_PALE)
    emit('paintBox', 'solid', 0, m, **HARD)

    # palette (left hand, palm up: +Y up, thumb through the hole at the origin) and brush (fist frame)
    m = MB()
    n = 36
    rim = []
    for i in range(n):
        a = math.tau * i / n
        r = 0.135 * (1 - 0.24 * math.exp(-((a - 3.6) / 0.42) ** 2))
        rim.append((math.cos(a) * r * 1.12 - 0.06, math.sin(a) * r * 0.86 + 0.05))
    cx, cz2 = -0.06, 0.05
    for (y, ny_, col) in ((0.004, 1, hexc('#c89a5e')), (-0.004, -1, hexc('#a87a44'))):
        cc = m.add(v3(cx, y, cz2), v3(0, ny_, 0), col)
        ids = [m.add(v3(x, y, z), v3(0, ny_, 0), shade(col, 0.95)) for x, z in rim]
        for i in range(n):
            k = (i + 1) % n
            m.tri(cc, ids[k], ids[i]) if ny_ > 0 else m.tri(cc, ids[i], ids[k])
    for i in range(n):
        k = (i + 1) % n
        nn = norm(v3(rim[i][0] - cx, 0, rim[i][1] - cz2))
        m.quad(m.add(v3(rim[i][0], 0.004, rim[i][1]), nn, hexc('#8f6436')), m.add(v3(rim[k][0], 0.004, rim[k][1]), nn, hexc('#8f6436')), m.add(v3(rim[k][0], -0.004, rim[k][1]), nn, hexc('#8f6436')), m.add(v3(rim[i][0], -0.004, rim[i][1]), nn, hexc('#8f6436')))
    for k, col in enumerate((hexc('#f7f4ea'), YELLOW, hexc('#f0803a'), RED, hexc('#c04a80'), hexc('#3a5fb0'), TEAL, hexc('#4f9a4a'))):
        a = -0.7 + k * 0.43
        sphere(m, v3(cx + math.cos(a) * 0.115, 0.007, cz2 + math.sin(a) * 0.086), 0.0135, col, 9, squash=(1.1, 0.5, 0.95))
    sphere(m, v3(cx - 0.01, 0.005, cz2 + 0.0), 0.024, hexc('#7fc4c0'), 10, squash=(1.3, 0.16, 0.8))
    emit('palette', 'solid', 0, m, **SOFT)
    m = MB()
    tube(m, [v3(0, -0.09, 0), v3(0, 0.0, 0), v3(0, 0.1, 0)], [0.0028, 0.005, 0.0042], 8, [hexc('#7a2f24')] * 3, [(0, 0)] * 3)
    cylinder(m, v3(0, 0.1, 0), v3(0, 0.125, 0), 0.0048, 0.0052, 8, STEEL)
    tube(m, [v3(0, 0.125, 0), v3(0, 0.14, 0), v3(0, 0.16, 0)], [0.0052, 0.0066, 0.001], 8, [WOOD_DARK, TEAL, TEAL], [(0, 0)] * 3)
    emit('brush', 'solid', 0, m, **SOFT)


# ------------------------------------------------------------------ tools
def tools(emit):
    # besom of palm ribs: +Y is up the handle, the origin at the lower hand
    m = MB()
    cylinder(m, v3(0, -0.72, 0), v3(0, 0.5, 0), 0.0135, 0.012, 9, hexc('#b08a56'))
    for y in (-0.55, -0.2, 0.15, 0.42):
        torus(m, (0, y, 0), 0.0132, 0.0022, hexc('#8f6a3c'), 10, 4)
    rng = random.Random(3)
    for k in range(95):
        a = math.tau * k * 0.618
        r = math.sqrt((k + 0.5) / 95)
        sx, sz = math.cos(a) * r, math.sin(a) * r
        c = shade(mix(hexc('#a07a44'), hexc('#d9b878'), rng.random()), 0.95)
        L = 0.46 + 0.05 * rng.random()
        pts = [v3(sx * 0.02, -0.6, sz * 0.02), v3(sx * 0.034, -0.72, sz * 0.03), v3(sx * 0.12, -0.6 - L, sz * 0.055)]
        tube(m, pts, [0.0032, 0.003, 0.0014], 4, [shade(c, 0.8), c, c], [(0, 0)] * 3, cap=False)
    for y in (-0.63, -0.66, -0.71):
        torus(m, (0, y, 0), 0.034, 0.005, hexc('#7a3b2e'), 16, 5)
    emit('broom', 'solid', 0, m, **SOFT)

    # tongs with a skewer in them
    m = MB()
    for sx in (-1, 1):
        tube(m, [v3(0, -0.06, 0), v3(sx * 0.014, 0.05, 0), v3(sx * 0.016, 0.16, 0), v3(sx * 0.005, 0.25, 0)], [0.004, 0.0048, 0.0042, 0.006], 6, [STEEL] * 4, [(0, 0)] * 4, squash=[(1, 1.6)] * 4)
    sphere(m, v3(0, -0.062, 0), 0.008, RED, 8)
    emit('tongs', 'solid', 0, m, **SOFT)

    # palm-leaf fan
    m = MB()
    cylinder(m, v3(0, -0.07, 0), v3(0, 0.1, 0), 0.0075, 0.006, 8, hexc('#a8844c'))

    def leaf(u, v):
        a = math.pi * (0.06 + 0.88 * u)
        r = 0.165 * v * (1 - 0.1 * abs(math.cos(a)) ** 2)
        return v3(math.cos(a) * r * 0.95, 0.075 + math.sin(a) * r * 1.12 + 0.03 * v, 0.0045 * v * math.sin(u * math.pi * 26))
    for flip in (False, True):
        sheet(m, lambda u, v, f=flip: leaf(u, v) + v3(0, 0, -0.0016 if f else 0), 52, 5, lambda u, v: shade(mix(hexc('#cdb06a'), hexc('#e6d29a'), v), 0.93 + 0.1 * (int(u * 26) % 2)), flip=flip)
    rimp = [leaf(i / 40, 1.0) for i in range(41)]
    tube(m, rimp, [0.004] * 41, 5, [hexc('#8f5a34')] * 41, [(0, 0)] * 41)
    emit('palmFan', 'solid', 0, m, **SOFT)

    # an open book, lying in two hands: +Y up out of the page, the reader on the -Z side
    m = MB()
    for sx in (-1, 1):
        def page(u, v, sx=sx):
            return v3(sx * 0.112 * u, 0.012 * math.sin(u * math.pi * 0.85) + 0.004, (v - 0.5) * 0.17)
        def ink(u, v, sx=sx):
            line = 0.1 < u < 0.88 and 0.1 < v < 0.9 and int(v * 22) % 2 == 0
            return hexc('#8d8578') if line else hexc('#f5eedd')
        sheet(m, page, 9, 22, ink, flat=True, flip=sx > 0)
        box(m, v3(sx * 0.06, -0.004, 0), (0.06, 0.004, 0.09), hexc('#2f6f7e'))
        box(m, v3(sx * 0.057, 0.002, 0), (0.055, 0.004, 0.084), hexc('#efe6d2'))
    emit('book', 'solid', 0, m, **HARD)

    # binoculars held to the eyes: origin between the eyepieces, looking along +Z
    m = MB()
    for sx in (-1, 1):
        lathe(m, [(0.0155, 0.0), (0.0165, 0.018), (0.013, 0.02), (0.0165, 0.045), (0.024, 0.06), (0.0265, 0.115), (0.0245, 0.118)], 18, BLACK, M=rot_x(math.pi / 2), at=(sx * 0.034, 0, 0), cols=[BLACK, BLACK, hexc('#3a3d42'), BLACK, hexc('#2a2d31'), BLACK, STEEL])
        sphere(m, v3(sx * 0.034, 0, 0.113), 0.0235, hexc('#35506a'), 14, squash=(1, 1, 0.12))
    box(m, v3(0, 0.004, 0.05), (0.02, 0.006, 0.02), hexc('#2a2d31'))
    cylinder(m, v3(0, 0.012, 0.035), v3(0, 0.012, 0.062), 0.007, 0.007, 10, hexc('#4a4d52'))
    emit('binoculars', 'solid', 0, m, **SOFT)

    # a camera on a strap; origin in the middle of the body, lens towards +Z
    m = MB()
    box(m, v3(0, 0, 0), (0.062, 0.036, 0.02), BLACK)
    box(m, v3(0, 0.0, 0.0205), (0.06, 0.02, 0.001), hexc('#7a4a30'))
    box(m, v3(0, 0.042, 0), (0.022, 0.009, 0.015), hexc('#c9ccce'))
    box(m, v3(0, 0.0325, 0), (0.0625, 0.0065, 0.0205), hexc('#c9ccce'))
    lathe(m, [(0.027, 0.02), (0.028, 0.034), (0.0255, 0.036), (0.0265, 0.055), (0.023, 0.056)], 22, BLACK, M=rot_x(math.pi / 2), cols=[STEEL, STEEL, BLACK, BLACK, hexc('#2a2d31')])
    sphere(m, v3(0, 0, 0.052), 0.022, hexc('#27384a'), 14, squash=(1, 1, 0.18))
    cylinder(m, v3(-0.043, 0.038, 0), v3(-0.043, 0.046, 0), 0.008, 0.008, 12, STEEL)
    cylinder(m, v3(0.04, 0.038, 0), v3(0.04, 0.045, 0), 0.011, 0.011, 14, BLACK)
    emit('camera', 'solid', 0, m, **HARD)
    m = MB()
    for sx in (-1, 1):
        pts = [v3(sx * 0.062, -0.24, 0.155), v3(sx * 0.075, -0.1, 0.142), v3(sx * 0.08, 0.0, 0.085), v3(sx * 0.085, 0.055, 0.0), v3(sx * 0.05, 0.062, -0.075), v3(0, 0.055, -0.098)]
        tube(m, pts, [0.008] * 6, 6, [hexc('#8a3f30')] * 6, [(0, 0)] * 6, squash=[(1, 0.3)] * 6, cap=False)
    emit('cameraStrap', 'solid', 0, m, **SOFT)

    # the guide's staff with a pennant (paint takes the tint): fist frame
    m, p = MB(), MB()
    tube(m, [v3(0, -1.13, 0), v3(0.004, -0.5, 0.004), v3(-0.004, 0.1, 0), v3(0, 0.75, 0.003)], [0.013, 0.0145, 0.014, 0.011], 9, [WOOD_DARK, WOOD, WOOD, WOOD_PALE], [(0, 0)] * 4)
    sphere(m, v3(0, 0.755, 0.003), 0.017, hexc('#c9a24a'), 10)
    lashing(m, v3(0, 0.0, 0), 0.0165, hexc('#7a3b2e'), 0.13)
    lathe(m, [(0.014, -1.14), (0.0155, -1.09)], 9, IRON)

    def flag(u, v):
        return v3(0.012 * math.sin(u * 5) * u, 0.7 - 0.2 * v + (v - 0.5) * -0.02 * 0 - (0.5 - v) * 0.2 * u * 0.9 - 0.02 * u, -0.012 - 0.3 * u)
    sheet(p, flag, 12, 5, lambda u, v: PAINT_WHITE if 0.38 < v < 0.62 else shade(PAINT_WHITE, 0.9))
    emit('staff', 'solid', 0, m, **SOFT)
    emit('staff', 'paint', 0, _two_sided(p))

    # watering can: hangs from the fist by its handle, spout towards +Z... held level by the game
    m = MB()
    TIN = hexc('#5f9a8f')
    lathe(m, [(0.085, -0.3), (0.092, -0.29), (0.088, -0.15), (0.084, -0.13), (0.06, -0.125)], 24, TIN, cols=[shade(TIN, 0.8), TIN, TIN, shade(TIN, 1.1), shade(TIN, 0.7)])
    for y in (-0.27, -0.17):
        torus(m, (0, y, 0), 0.0905, 0.0035, shade(TIN, 1.15), 24, 5)
    tube(m, [v3(0, -0.27, 0.085), v3(0, -0.22, 0.16), v3(0, -0.13, 0.24)], [0.02, 0.014, 0.011], 9, [TIN] * 3, [(0, 0)] * 3)
    lathe(m, [(0.011, 0), (0.032, 0.03), (0.031, 0.036), (0.0005, 0.04)], 16, TIN, M=rot_x(1.0), at=(0, -0.13, 0.24), cols=[TIN, TIN, STEEL, STEEL])
    tube(m, [v3(0, -0.14, 0.075), v3(0, -0.04, 0.06), v3(0, 0.0, 0.0), v3(0, -0.05, -0.075), v3(0, -0.2, -0.09)], [0.0085] * 5, 8, [shade(TIN, 0.85)] * 5, [(0, 0)] * 5)
    emit('wateringCan', 'solid', 0, m, **SOFT)

    # the net across a mender's knees, and the needle; origin on the seat between the hips, +Z over the knees
    net, s = MB(), MB()

    def drape(u, v):
        x = (u - 0.5) * 0.92
        z = 0.02 + 0.62 * v
        knee = 0.115 * math.exp(-((v - 0.72) / 0.42) ** 2)
        y = 0.135 + knee * 0.35 - 1.5 * max(0.0, abs(x) - 0.2) ** 1.5 - 1.7 * max(0.0, v - 0.76) ** 1.15 + 0.008 * math.sin(u * 22) * math.sin(v * 9)
        return v3(x, y, z)
    sheet(net, drape, 26, 16, lambda u, v: shade(hexc('#6fa39a'), 0.95 + 0.1 * math.sin(u * 22)), uv=lambda u, v: (u * 22, v * 15))
    pts = [drape(0.0, v / 10) for v in range(11)] + [drape(u / 14, 1.0) for u in range(1, 15)] + [drape(1.0, 1 - v / 10) for v in range(1, 11)]
    tube(s, pts, [0.0065] * len(pts), 5, [ROPE] * len(pts), [(0, 0)] * len(pts))
    for k in range(6):
        q = drape((k + 0.5) / 6, 1.0)
        sphere(s, q, 0.028, hexc('#e08a3a') if k % 2 else hexc('#d9534a'), 10, squash=(1.35, 0.9, 0.9))
    out(emit, 'netLap', net=net, solid=s)
    m = MB()
    box(m, v3(0, 0.05, 0), (0.009, 0.085, 0.0025), WOOD_PALE)
    cone(m, v3(0, 0.135, 0), v3(0, 0.165, 0), 0.009, 6, WOOD_PALE)
    lashing(m, v3(0, 0.05, 0), 0.0085, hexc('#6fa39a'), 0.09)
    emit('netNeedle', 'solid', 0, m, **HARD)

    # a low stool: seat top at 0.42, rush seat on turned legs
    m = MB()
    for sx in (-1, 1):
        for sz in (-1, 1):
            tube(m, [v3(sx * 0.17, 0, sz * 0.15), v3(sx * 0.16, 0.2, sz * 0.14), v3(sx * 0.15, 0.41, sz * 0.13)], [0.015, 0.02, 0.017], 9, [WOOD_DARK, WOOD, WOOD], [(0, 0)] * 3)
        cylinder(m, v3(sx * 0.163, 0.15, -0.145), v3(sx * 0.163, 0.15, 0.145), 0.01, 0.01, 7, WOOD)
    for sz in (-1, 1):
        cylinder(m, v3(-0.16, 0.24, sz * 0.14), v3(0.16, 0.24, sz * 0.14), 0.01, 0.01, 7, WOOD)
    for k in range(13):
        t = (k - 6) / 6
        w = 0.16 + 0.0 * t
        tube(m, [v3(-w, 0.405, t * 0.14), v3(0, 0.392, t * 0.14), v3(w, 0.405, t * 0.14)], [0.0125] * 3, 6, [shade(STRAW, 0.88 + 0.12 * (k % 2))] * 3, [(0, 0)] * 3)
    emit('rushStool', 'solid', 0, m, **SOFT)

    # sand toys: a pail and a spade standing in the sand, and shells in a row
    p, s = MB(), MB()
    lathe(p, [(0.062, 0.0), (0.083, 0.15), (0.088, 0.155), (0.08, 0.15), (0.06, 0.02)], 20, PAINT_WHITE, at=(0.0, 0, 0), cols=[shade(PAINT_WHITE, 0.85), PAINT_WHITE, PAINT_WHITE, shade(PAINT_WHITE, 0.8), shade(PAINT_WHITE, 0.6)])
    lathe(s, [(0.001, 0.115), (0.075, 0.118)], 18, hexc('#d9c08a'), cols=[hexc('#e6d3a8'), hexc('#cdb27c')])
    tube(s, [v3(-0.086, 0.148, 0), v3(-0.07, 0.2, 0.05), v3(0, 0.215, 0.075), v3(0.07, 0.2, 0.05), v3(0.086, 0.148, 0)], [0.0035] * 5, 6, [PAINT_WHITE] * 5, [(0, 0)] * 5)
    Ms = rot_z(0.2) @ rot_x(0.12)
    o = v3(0.2, 0, 0.05)
    cylinder(s, o, o + Ms @ v3(0, 0.27, 0), 0.009, 0.009, 8, YELLOW)
    cylinder(s, o + Ms @ v3(-0.035, 0.275, 0), o + Ms @ v3(0.035, 0.275, 0), 0.0095, 0.0095, 8, YELLOW)
    box(s, o + Ms @ v3(0, 0.02, 0), (0.036, 0.05, 0.005), RED, M=Ms)
    for k, col in enumerate((hexc('#f3d9c4'), hexc('#e8a48c'), hexc('#fbf3e4'), hexc('#c98f9a'))):
        c = v3(-0.17 - 0.02 * k, 0.008, 0.12 - 0.07 * k)
        for j in range(7):
            a = -0.75 + 0.25 * j
            tube(s, [c, c + v3(math.sin(a) * 0.016, 0.011, math.cos(a) * 0.016), c + v3(math.sin(a) * 0.03, 0.003, math.cos(a) * 0.03)], [0.002, 0.0048, 0.004], 5, [shade(col, 0.85), col, shade(col, 0.9 + 0.1 * (j % 2))], [(0, 0)] * 3)
    emit('sandToys', 'paint', 0, p, **SOFT)
    emit('sandToys', 'solid', 0, s, **SOFT)


def service(emit):
    """What the people of the restaurant wear and carry."""
    # chef's hat: a pleated band and a full, softly folded crown
    m = MB()
    n = 72
    prof = [(0.0985, -0.006), (0.1, 0.0), (0.1, 0.055), (0.1005, 0.062), (0.112, 0.082), (0.13, 0.115), (0.135, 0.15), (0.122, 0.178), (0.085, 0.193), (0.04, 0.196), (0.004, 0.194)]
    rows = []
    for k, (r, y) in enumerate(prof):
        full = max(0.0, min(1.0, (y - 0.055) / 0.06)) * min(1.0, r / 0.09)
        row = []
        for i in range(n):
            a = math.tau * i / n
            fold = math.sin(a * 18) * 0.0052 * full + math.sin(a * 5 + 1.3) * 0.004 * full
            pleat = 0.9 + 0.1 * (0.5 + 0.5 * math.sin(a * 18))
            c = shade(hexc('#fbfaf6'), 0.97 if k < 4 else pleat)
            row.append(m.add(v3(math.sin(a) * (r + fold) * 0.93, y + 0.03 + 0.006 * full * math.sin(a * 3 + 0.6), math.cos(a) * (r + fold) * 1.12), norm(v3(math.sin(a), 0.25 if k < 7 else 1.4, math.cos(a))), c))
        rows.append(row)
    for k in range(len(prof) - 1):
        for i in range(n):
            j = (i + 1) % n
            m.quad(rows[k][i], rows[k][j], rows[k + 1][j], rows[k + 1][i])
    emit('toque', 'paint', 0, _two_sided(m))

    # bow tie: two gathered wings and the knot, on its band
    m = MB()
    for sx in (-1, 1):
        for back in (False, True):
            def wing(u, v, sx=sx, back=back):
                w = 0.0085 + 0.0165 * u ** 0.8
                puff = 0.009 * math.sin(math.pi * min(1, u * 1.05)) * math.cos((v - 0.5) * math.pi) + 0.0016 * math.sin(v * math.pi * 5) * (1 - u)
                return v3(sx * (0.007 + 0.048 * u), (v - 0.5) * 2 * w, 0.014 + (-puff if back else puff))
            sheet(m, wing, 10, 10, lambda u, v: shade(WHITE, 0.8 + 0.2 * u), flip=(sx < 0) != back)
    sphere(m, v3(0, 0, 0.016), 0.0105, WHITE, 12, squash=(0.85, 1.05, 0.75))
    emit('bowTie', 'paint', 0, m, **SOFT)

    # round tray, origin under its middle: a rolled rim and a folded napkin; the full one has a covered dish and two drinks
    def tray(m):
        lathe(m, [(0.001, 0.0), (0.15, 0.0), (0.166, 0.006), (0.176, 0.019), (0.1785, 0.0195), (0.178, 0.016), (0.168, 0.003), (0.152, -0.004), (0.001, -0.004)][::-1], 48, shade(STEEL, 1.12))
        torus(m, (0, 0.0195, 0), 0.1772, 0.0022, shade(STEEL, 1.25), 48, 6)
        torus(m, (0, 0.0006, 0), 0.118, 0.0012, shade(STEEL, 0.86), 48, 4)
    m = MB()
    tray(m)
    for k in range(3):
        box(m, v3(0.045, 0.004 + 0.005 * k, -0.02), (0.05 - 0.002 * k, 0.0023, 0.036 - 0.0015 * k), shade(LINEN, 1.0 - 0.04 * (k % 2)))
    emit('tray', 'solid', 0, m, **SOFT)
    m = MB()
    tray(m)
    lathe(m, [(0.001, 0.003), (0.088, 0.003), (0.098, 0.011), (0.09, 0.0125)], 40, hexc('#f7f4ec'), at=(-0.045, 0, 0.02))
    dome = [(0.083 * math.cos(a), 0.0125 + 0.07 * math.sin(a)) for a in [math.pi / 2 * i / 12 for i in range(13)]]
    lathe(m, [(0.086, 0.0105)] + [(max(r, 0.001), y) for r, y in dome], 40, shade(STEEL, 1.22), at=(-0.045, 0, 0.02))
    sphere(m, v3(-0.045, 0.09, 0.02), 0.0095, hexc('#d9b45a'), 12)
    for (x, z, col) in ((0.092, 0.05, hexc('#f0913a')), (0.098, -0.045, hexc('#5fb8c9'))):
        lathe(m, [(0.001, 0.003), (0.022, 0.003), (0.0235, 0.006), (0.027, 0.088), (0.0275, 0.096), (0.0255, 0.096), (0.0248, 0.084), (0.001, 0.083)], 24, col, at=(x, 0, z))
        tube(m, [v3(x + 0.004, 0.03, z), v3(x + 0.014, 0.1, z + 0.004), v3(x + 0.019, 0.135, z + 0.006)], [0.0024] * 3, 7, [WHITE, RED, WHITE], [(0, 0)] * 3)
        lathe(m, [(0.001, -0.002), (0.017, -0.002), (0.0185, 0.0), (0.017, 0.002), (0.001, 0.002)], 18, YELLOW, M=rot_x(math.pi / 2), at=(x - 0.022, 0.097, z))
    emit('trayFull', 'solid', 0, m, **SOFT)

    # a stemmed glass being polished (in the fist by its stem) and the cloth
    m = MB()
    glass = hexc('#dcebee')
    lathe(m, [(0.001, -0.062), (0.034, -0.062), (0.035, -0.059), (0.008, -0.054), (0.0042, -0.045), (0.004, 0.018), (0.009, 0.026), (0.03, 0.044), (0.038, 0.07), (0.037, 0.1), (0.033, 0.122), (0.0318, 0.122), (0.0355, 0.1), (0.0365, 0.07), (0.028, 0.046), (0.001, 0.034)], 32, glass)
    emit('stemGlass', 'solid', 0, m, **SOFT)
    m = MB()
    for back in (False, True):
        def cloth(u, v, back=back):
            a = (u - 0.5) * 3.0
            r = 0.034 + 0.03 * v + 0.006 * math.sin(u * 19) * v
            return v3(math.sin(a) * r, 0.045 - 0.15 * v + 0.01 * math.sin(u * 11), math.cos(a) * r - 0.018 - (0.0018 if back else 0))
        sheet(m, cloth, 34, 12, lambda u, v: shade(LINEN, 0.94 + 0.06 * math.sin(u * 19)) if abs(v - 0.86) > 0.035 else TEAL, flip=back)
    emit('glassCloth', 'paint', 0, m, **SOFT)

    # cocktail shaker, held in both hands: the origin at the lower hand
    m = MB()
    lathe(m, [(0.001, -0.07), (0.029, -0.07), (0.031, -0.066), (0.0405, 0.062), (0.0415, 0.066), (0.0405, 0.07), (0.036, 0.098), (0.025, 0.118), (0.0215, 0.122), (0.0215, 0.146), (0.018, 0.153), (0.001, 0.155)], 36, shade(STEEL, 1.2))
    for y in (0.066, 0.121):
        torus(m, (0, y, 0), 0.0408 if y < 0.1 else 0.0222, 0.0014, shade(STEEL, 0.85), 32, 5)
    emit('shaker', 'solid', 0, m, **SOFT)

    # wok turner in the cook's fist: +Y along the handle towards the blade
    m = MB()
    tube(m, [v3(0, -0.075, 0), v3(0, 0.0, 0), v3(0, 0.075, 0)], [0.0105, 0.0125, 0.0095], 12, [WOOD_DARK, WOOD, WOOD_DARK], [(0, 0)] * 3)
    tube(m, [v3(0, 0.07, 0), v3(0, 0.2, 0.004), v3(0, 0.27, 0.02)], [0.0046, 0.0042, 0.0055], 9, [STEEL] * 3, [(0, 0)] * 3)
    for back in (False, True):
        sheet(m, lambda u, v, b=back: v3((u - 0.5) * (0.066 + 0.024 * v), 0.262 + 0.085 * v, 0.02 + 0.016 * v + 0.012 * (2 * u - 1) ** 2 - (0.0022 if b else 0)), 10, 6, lambda u, v: shade(STEEL, 1.08), flip=back)
    emit('turner', 'solid', 0, m, **SOFT)


# ------------------------------------------------------------------ in the café
def cafe(emit):
    cream, coffee, foam, glaze = hexc('#f4efe4'), hexc('#6b3f22'), hexc('#f3e3c8'), hexc('#a83c3e')

    # a wide cup held round its body: glazed outside, a heart of milk on the coffee
    m = MB()
    lathe(m, [(0.001, -0.034), (0.021, -0.034), (0.022, -0.03), (0.034, -0.016), (0.0425, 0.006), (0.0455, 0.03), (0.0462, 0.0345), (0.0442, 0.035), (0.0425, 0.03), (0.0405, 0.022)], 40, glaze)
    torus(m, (0, 0.0342, 0), 0.0452, 0.0016, cream, 40, 6)
    torus(m, (0, -0.0325, 0), 0.0215, 0.0016, cream, 28, 5)
    ids, seg, rings = [], 44, 11
    for a in range(rings + 1):
        row = []
        for b in range(seg):
            r, t = 0.0418 * a / rings, math.tau * b / seg
            x, z = math.cos(t) * r / 0.026, math.sin(t) * r / 0.026 + 0.12
            heart = (x * x + z * z - 1) ** 3 - x * x * z ** 3
            ring = 0.0405 < r + 0.0035
            col = foam if heart < 0 or ring else mix(coffee, foam, 0.12 + 0.1 * (heart < 0.35))
            row.append(m.add(v3(math.cos(t) * r, 0.0235, math.sin(t) * r), v3(0, 1, 0), col))
        ids.append(row)
    for a in range(rings):
        for b in range(seg):
            m.quad(ids[a][b], ids[a][(b + 1) % seg], ids[a + 1][(b + 1) % seg], ids[a + 1][b])
    tube(m, [v3(0.041, 0.02, 0), v3(0.06, 0.022, 0), v3(0.068, 0.008, 0), v3(0.058, -0.009, 0), v3(0.037, -0.01, 0)], [0.0042, 0.0046, 0.0046, 0.0044, 0.004], 9, [glaze] * 5, [(0, 0)] * 5)
    emit('cup', 'solid', 0, m, **SOFT)

    # steel milk jug, its handle in the fist: the belly in front of the knuckles, the lip furthest out
    m = MB()
    lathe(m, [(0.001, -0.052), (0.038, -0.052), (0.0405, -0.048), (0.0415, -0.025), (0.036, 0.012), (0.0315, 0.034), (0.0335, 0.052), (0.035, 0.056), (0.0335, 0.0555), (0.03, 0.036), (0.034, 0.012)], 40, shade(STEEL, 1.2))
    lathe(m, [(0.0345, 0.008), (0.001, 0.0085)], 30, foam)

    def lip(p):
        r = math.hypot(p[0], p[2])
        k = max(0.0, p[2] / max(r, 1e-6)) ** 9 * max(0.0, (p[1] - 0.02) / 0.036)
        return v3(p[0], p[1] + 0.006 * k, p[2] + 0.022 * k + 0.062)
    bent(m, lip)
    tube(m, [v3(0, 0.044, 0.032), v3(0, 0.05, 0.012), v3(0, 0.036, -0.001), v3(0, 0.0, -0.002), v3(0, -0.028, 0.004), v3(0, -0.036, 0.022)], [0.0046, 0.0052, 0.0056, 0.0056, 0.0052, 0.0044], 10, [shade(STEEL, 1.08)] * 6, [(0, 0)] * 6)
    emit('milkJug', 'solid', 0, m, **HARD)

    # the milk on its way from the lip to the cup: one unit long from its top, stretched by the game
    m = MB()
    tube(m, [v3(0, 0, 0), v3(0, -0.25, 0), v3(0, -0.6, 0), v3(0, -1, 0)], [0.0052, 0.0036, 0.003, 0.0034], 10, [cream] * 4, [(0, 0)] * 4)
    emit('milkStream', 'solid', 0, m, **SOFT)

    # on the baker's table: a floured patch, the dough, two rounds waiting, a rolling pin. Origin on the table top
    m = MB()
    rnd, dough, flour = random.Random(5), hexc('#efdcb4'), hexc('#fbf7ee')
    seg = 40
    mid = m.add(v3(0, 0.0016, 0), v3(0, 1, 0), flour)
    edge = [m.add(v3(math.cos(math.tau * b / seg) * 0.25 * (r := 0.86 + 0.14 * rnd.random()), 0.0012, math.sin(math.tau * b / seg) * 0.16 * r), v3(0, 1, 0), shade(flour, 0.97)) for b in range(seg)]
    for b in range(seg):
        m.f.append((mid, edge[(b + 1) % seg], edge[b]))
    def lump(x, z, rx, ry, rz, seed, folds):
        def f(u, v):
            a, h = u * math.tau, (1 - v) * math.pi / 2
            w = 1 + 0.045 * math.sin(a * folds + seed) * math.sin(h * 2) + 0.03 * math.sin(a * 2 + seed * 2)
            return v3(x + math.cos(a) * math.cos(h) ** 0.75 * rx * w, max(0.001, math.sin(h) ** 0.85 * ry * (1 + 0.06 * math.sin(a * folds + 1))), z + math.sin(a) * math.cos(h) ** 0.75 * rz * w)
        sheet(m, f, 40, 14, lambda u, v: mix(dough, flour, 0.25 + 0.25 * math.sin(u * 41 + v * 13) ** 2), flip=True)
    lump(0, 0.0, 0.125, 0.062, 0.085, 0.4, 3)
    lump(0.27, 0.05, 0.05, 0.045, 0.05, 1.9, 2)
    lump(0.29, -0.07, 0.05, 0.045, 0.048, 3.1, 2)
    pin = rot_y(0.5)
    def at(p):
        q = pin @ np.array(p)
        return v3(-0.31 + q[0], 0.026 + q[1], 0.02 + q[2])
    tube(m, [at((0, 0, -0.12)), at((0, 0, -0.118)), at((0, 0, 0.0)), at((0, 0, 0.118)), at((0, 0, 0.12))], [0.02, 0.0245, 0.025, 0.0245, 0.02], 18, [WOOD_PALE] * 5, [(0, 0)] * 5)
    for sx in (-1, 1):
        tube(m, [at((0, 0, sx * 0.12)), at((0, 0, sx * 0.135)), at((0, 0, sx * 0.165)), at((0, 0, sx * 0.185))], [0.008, 0.012, 0.0135, 0.007], 12, [WOOD] * 4, [(0, 0)] * 4)
    emit('dough', 'solid', 0, m, **SOFT)


# ------------------------------------------------------------------ carried about on small errands
def errands(emit):
    # a round basket of fruit hanging from the hand: the origin at the top of its handle
    m = MB()
    top, bottom, rows, seg = -0.235, -0.36, 9, 44
    def rim(t):
        return 0.105 + 0.035 * t ** 0.8
    for k in range(rows):
        t = k / (rows - 1)
        y, r = bottom + (top - bottom) * t, rim(t)
        pts = [v3(math.cos(math.tau * b / seg) * (r + 0.0045 * (1 if (b + k) % 2 else -1)), y, math.sin(math.tau * b / seg) * (r + 0.0045 * (1 if (b + k) % 2 else -1))) for b in range(seg + 1)]
        tube(m, pts, [0.0078] * (seg + 1), 6, [shade(STRAW if k % 3 else STRAW_D, 0.94 + 0.08 * (b % 2)) for b in range(seg + 1)], [(0, 0)] * (seg + 1), cap=False)
    lathe(m, [(0.001, bottom + 0.004), (0.104, bottom + 0.004), (0.104, bottom - 0.006), (0.001, bottom - 0.006)], 30, shade(STRAW_D, 0.8))
    for turn in (0.0, 0.035):
        pts = [v3(math.cos(a) * 0.142 * (1 if abs(math.cos(a)) > 0.02 else 1), top + 0.232 * math.sin(a) ** 0.8 if math.sin(a) > 0 else top, 0.009 * math.sin(a * 6 + turn * 90)) for a in [math.pi * i / 22 for i in range(23)]]
        tube(m, pts, [0.0062] * 23, 7, [STRAW_D if turn else STRAW] * 23, [(0, 0)] * 23)
    torus(m, (0, top + 0.004, 0), rim(1) + 0.002, 0.0105, STRAW_D, 44, 7)
    fruit = [((-0.055, 0.02), 0.043, '#e2703a'), ((0.045, 0.055), 0.041, '#d8433b'), ((0.005, -0.06), 0.044, '#e9a03a'), ((0.075, -0.03), 0.036, '#8fb04a'), ((-0.03, 0.082), 0.034, '#d8433b')]
    for (x, z), r, col in fruit:
        c = hexc(col)
        sphere(m, v3(x, top + 0.008, z), r, c, 18, squash=(1, 0.92, 1))
        tube(m, [v3(x, top + 0.008 + r * 0.86, z), v3(x + 0.003, top + 0.02 + r * 0.95, z + 0.002)], [0.0022, 0.0018], 6, [WOOD_DARK] * 2, [(0, 0)] * 2)
    for k in range(4):                                                         # a hand of bananas on top
        a = -0.5 + 0.3 * k
        pts = [v3(-0.075 + 0.045 * k * 0.6 + 0.03 * math.sin(u * 2.4), top + 0.05 + 0.035 * math.sin(u * math.pi), -0.055 + 0.15 * u + 0.012 * k) for u in (0, 0.2, 0.45, 0.7, 0.92, 1.0)]
        tube(m, pts, [0.005, 0.014, 0.0175, 0.0165, 0.009, 0.004], 9, [hexc('#7d8a3a'), YELLOW, YELLOW, YELLOW, YELLOW, WOOD_DARK], [(0, 0)] * 6)
    emit('fruitBasket', 'solid', 0, m, **SOFT)

    # a small box of dark velvet, open, with a ring that catches the light; lies on the open hand
    m = MB()
    velvet, inside, gold = hexc('#27364f'), hexc('#efe6da'), hexc('#e3b64e')
    box(m, v3(0, 0.014, 0), (0.026, 0.013, 0.026), velvet)
    box(m, v3(0, 0.0268, 0), (0.0225, 0.0012, 0.0225), inside)
    lid = MB()
    box(lid, v3(0, 0.011, 0.026), (0.026, 0.0105, 0.026), velvet)
    box(lid, v3(0, 0.0, 0.026), (0.0225, 0.0012, 0.0225), inside)
    m.merge(lid, rot_x(-1.95), v3(0, 0.029, -0.0265))
    torus(m, (0, 0.0365, 0), 0.0088, 0.0015, gold, 28, 8, M=rot_x(math.pi / 2))
    sphere(m, v3(0, 0.0478, 0), 0.0042, hexc('#f4fbff'), 8, squash=(1, 0.8, 1))
    torus(m, (0, 0.0462, 0), 0.0032, 0.0009, gold, 12, 5)
    emit('ringBox', 'solid', 0, m, **HARD)

    # a claw hammer: +Y along the handle to the head, which strikes towards the knuckles
    m = MB()
    tube(m, [v3(0, -0.085, 0), v3(0, -0.07, 0), v3(0, 0.0, 0), v3(0, 0.08, 0), v3(0, 0.2, 0)], [0.012, 0.0155, 0.0135, 0.0115, 0.0105], 14, [WOOD_DARK, WOOD, WOOD, WOOD_PALE, WOOD_PALE], [(0, 0)] * 5)
    tube(m, [v3(0, 0.205, -0.012), v3(0, 0.205, 0.022), v3(0, 0.205, 0.04), v3(0, 0.205, 0.043), v3(0, 0.205, 0.062), v3(0, 0.205, 0.066)], [0.014, 0.0135, 0.0125, 0.0165, 0.0168, 0.0145], 16, [IRON, IRON, IRON, STEEL, STEEL, STEEL], [(0, 0)] * 6)
    for sx in (-1, 1):
        tube(m, [v3(sx * 0.004, 0.206, -0.008), v3(sx * 0.009, 0.209, -0.035), v3(sx * 0.0135, 0.2, -0.062), v3(sx * 0.0165, 0.182, -0.08)], [0.0125, 0.0095, 0.0068, 0.003], 9, [IRON] * 4, [(0, 0)] * 4)
    emit('hammer', 'solid', 0, m, **SOFT)


def build_npc(emit):
    hats(emit)
    neckwear(emit)
    ukulele(emit)
    easel(emit)
    tools(emit)
    service(emit)
    cafe(emit)
    errands(emit)
