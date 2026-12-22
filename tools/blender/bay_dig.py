"""What a child has added to a fingerpost of Crescent Bay: a crooked arm of driftwood, and the diggings under it.
The words are painted on by src/world/BaySigns.ts, the hole itself is drawn by src/game/play/Diggings.ts.
  kidArm    from the post at x = 0 to the tip at x = 0.98; words 0.68 x 0.15 centred at (0.5, 0.0), faces at z = +-0.0145
  pitRim    the sand thrown up round a hole of radius 0.42 (it hides the edge out to 0.45), the big heap at +x
  kidSign   a lid of a box on a stick; words 0.27 x 0.17 centred at (0, 0.44), face at z = 0.013
"""
import math
import random

from kit import MB, cylinder, fnoise, hexc, mix, rot_x, rot_z, shade, tube, v3
from scenery_beach import HARD
from shore_beach import SAND, SAND_WET
from shore_kit import pipe, plate, soft
from skit import ROPE, lathe, sphere, torus

DRIFT, DRIFT_D = hexc('#e3d6bb'), hexc('#a8977b')
RED, YELLOW, BLUE = hexc('#d8483a'), hexc('#efb93a'), hexc('#3d8fb0')


def kid_arm(emit):
    """Sawn by hand: no edge is straight, one corner is missing, and it hangs on a rope and a bent nail."""
    solid = MB()
    top = [(0.80, 0.118), (0.62, 0.101), (0.44, 0.112), (0.25, 0.098), (0.06, 0.108), (-0.13, 0.094)]
    low = [(-0.15, 0.03), (-0.115, 0.012), (-0.15, -0.02), (-0.135, -0.092), (0.08, -0.099), (0.3, -0.11), (0.5, -0.098), (0.79, -0.107)]
    head = [(0.775, -0.165), (0.875, -0.09), (0.985, 0.006), (0.9, 0.088), (0.785, 0.176)]
    # sawn from a pale old board: three strips of slightly different grey, so that it is not one flat colour
    pts = [v3(x, y, 0) for x, y in low + head + top]
    t = MB(); plate(t, pts, 0.027, DRIFT, DRIFT_D)
    t.c = [mix(c, shade(DRIFT, 0.8), max(0.0, min(1.0, 0.5 + 1.1 * fnoise(v3(p[0] * 2.2, p[1] * 26, 0), 1.0, 3)))) if abs(p[2]) > 0.0134 else c for p, c in zip(t.v, t.c)]
    solid.merge(t)
    rng = random.Random(25)
    for s in (1, -1):                                              # cracks and a knot
        for x, y, l in ((-0.06, 0.05, 0.12), (0.2, -0.082, 0.2), (0.6, 0.088, 0.12), (0.84, -0.05, 0.07)):
            pipe(solid, [v3(x, y, s * 0.0132), v3(x + l * 0.5, y + rng.uniform(-0.005, 0.005), s * 0.0138), v3(x + l, y + rng.uniform(-0.006, 0.006), s * 0.0132)], 0.0016, hexc('#6b5a43'), 4)
        torus(solid, (0.735, -0.075, s * 0.0135), 0.011, 0.0025, hexc('#75624a'), 10, 4, M=rot_x(math.pi / 2))
    for k in range(7):                                            # rope round post and board, crosswise
        y = -0.066 + 0.022 * k
        lean = 0.03 * (1 if k % 2 else -1)
        ring = [v3(math.cos(a) * 0.098, y + lean * math.cos(a), math.sin(a) * 0.093) for a in [math.tau * j / 18 for j in range(19)]]
        tube(solid, ring, [0.0085] * 19, 5, [shade(ROPE, 0.86 + 0.07 * (k % 3))] * 19, [(-1, 0)] * 19)
    knot = v3(0.06, -0.02, 0.1)
    sphere(solid, knot, 0.022, ROPE, 8)
    for dx in (-0.03, 0.035):
        pipe(solid, [knot, knot + v3(dx, -0.05, 0.012), knot + v3(dx * 1.7, -0.115, 0.004)], 0.007, ROPE, 5)
    cylinder(solid, v3(0.17, 0.052, 0.012), v3(0.172, 0.05, 0.034), 0.004, 0.004, 6, hexc('#7a6a5c'))
    pipe(solid, [v3(0.172, 0.05, 0.034), v3(0.176, 0.062, 0.04), v3(0.18, 0.08, 0.038)], 0.004, hexc('#7a6a5c'), 6)
    # a star fish drawn on would be paint; this one is glued on
    star = [v3(0.885 + math.cos(a) * r, 0.0 + math.sin(a) * r, 0) for a, r in [(math.tau * i / 10 + 0.4, 0.034 if i % 2 == 0 else 0.015) for i in range(10)]]
    t = MB(); plate(t, star, 0.052, hexc('#e8875c'), hexc('#c96a44')); solid.merge(t)
    emit('kidArm', 'solid', 0, solid, **HARD)


def pit_rim(emit):
    """Dug sand: damp where it came out last, dry and pale outside, with the marks of a small spade."""
    m, n = MB(), 56
    prof = [(0.405, -0.03, 0), (0.425, 0.02, 0.1), (0.455, 0.06, 0.25), (0.52, 0.098, 0.5), (0.6, 0.088, 0.75), (0.7, 0.042, 0.95), (0.8, 0.004, 1), (0.9, -0.03, 1)]
    dry = mix(SAND, hexc('#efe0bb'), 0.4)

    def at(i, a):
        r, y, _ = prof[i]
        big = math.exp(-(((a + math.pi) % math.tau - math.pi) / 0.62) ** 2)       # the heap at +x
        k = max(0.0, (i - 1.5) / 5.5)
        lump = fnoise(v3(math.cos(a) * 1.7, i * 0.33, math.sin(a) * 1.7), 2.1, 3)
        r = r * (1 + (0.05 * lump if i > 2 else 0.02 * lump)) + 0.36 * big * k
        y = y * (1 + 0.55 * lump) + (0.17 * big * math.sin(math.pi * min(1.0, k * 1.02)) if i > 1 else 0) + (0.012 * abs(math.sin(a * 6.5)) if i in (2, 3) else 0)
        return v3(math.cos(a) * r, y, math.sin(a) * r)

    rows = []
    for i, (_, _, w) in enumerate(prof):
        row = []
        for j in range(n):
            a = math.tau * j / n
            p = at(i, a)
            i0, i1 = max(0, i - 1), min(len(prof) - 1, i + 1)
            du, da = at(i1, a) - at(i0, a), at(i, a + 0.05) - at(i, a - 0.05)
            nn = v3(du[2] * da[1] - du[1] * da[2], du[0] * da[2] - du[2] * da[0], du[1] * da[0] - du[0] * da[1])
            nn = nn / max(1e-6, float((nn ** 2).sum()) ** 0.5)
            nn = nn if nn[1] > 0 or i < 2 else -nn
            tone = 1 + 0.09 * fnoise(p, 14.0, 2)
            row.append(m.add(p, nn, shade(mix(SAND_WET, dry, w), tone), (-1, 0)))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for j in range(n):
            k = (j + 1) % n
            m.quad(a[j], a[k], b[k], b[j])
    rng = random.Random(4)
    for _ in range(38):                                            # lumps that rolled down
        a, r = rng.gauss(0, 0.9), rng.uniform(0.62, 1.22)
        s = rng.uniform(0.012, 0.034)
        big = math.exp(-(a / 0.62) ** 2)
        y = 0.012 if r > 0.84 + 0.36 * big else 0.05 + 0.1 * big
        soft(m, v3(math.cos(a) * r, y, math.sin(a) * r), (s, s * 0.8, s), mix(SAND_WET, dry, rng.random()), e=(0.9, 0.9), seg=(7, 5))
    for x, z, c in ((-0.66, 0.3, hexc('#f3c9b5')), (-0.5, -0.52, hexc('#f4ead2')), (0.2, 0.86, hexc('#dfa98a'))):      # shells he found on the way
        soft(m, v3(x, 0.055 if abs(z) < 0.6 else 0.02, z), (0.034, 0.014, 0.028), c, e=(0.9, 0.9), seg=(12, 6), bulge=lambda p: 1 + 0.08 * math.cos(9 * math.atan2(p[2], p[0])))
    emit('pitRim', 'solid', 0, m)


def kid_tools(emit):
    """A plastic spade (blade down, origin at the sand) and a bucket full of sand."""
    m = MB()
    prof = lambda v: 0.062 * (1 - 0.35 * max(0, v - 0.6) ** 2 * 6)
    cols, rows = 6, 7
    for s in (1, -1):
        g = [[None] * (cols + 1) for _ in range(rows + 1)]
        for i in range(rows + 1):
            for j in range(cols + 1):
                v, u = i / rows, 2 * j / cols - 1
                bow = 0.018 * u * u + 0.012 * math.sin(v * 2.4)
                g[i][j] = m.add(v3(u * prof(v), 0.1 - 0.19 * v, bow + s * 0.0035), v3(-u * 0.5 * s, 0, s), shade(RED, 1.0 - 0.1 * v), (-1, 0))
        for i in range(rows):
            for j in range(cols):
                q = (g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1])
                m.quad(*q) if s > 0 else m.quad(*q[::-1])
    for k in (-1, 0, 1):
        pipe(m, [v3(k * 0.022, 0.09, 0.012), v3(k * 0.02, 0.0, 0.016)], 0.004, shade(RED, 1.1), 5)
    lathe(m, [(0.014, 0.06), (0.0125, 0.1), (0.011, 0.3), (0.013, 0.31)], 12, YELLOW)
    torus(m, (0, 0.335, 0), 0.03, 0.0095, YELLOW, 18, 7, M=rot_x(math.pi / 2))
    lathe(m, [(0.016, 0.058), (0.018, 0.075), (0.016, 0.092)], 12, shade(RED, 0.9))
    emit('kidSpade', 'solid', 0, m)
    b = MB()
    lathe(b, [(0.001, 0.004), (0.062, 0.002), (0.066, 0.008), (0.088, 0.15), (0.095, 0.152), (0.095, 0.162), (0.084, 0.162), (0.081, 0.14)], 26, BLUE,
          cols=[BLUE, BLUE, BLUE, shade(BLUE, 1.06), YELLOW, YELLOW, YELLOW, shade(BLUE, 0.7)])
    lathe(b, [(0.082, 0.138), (0.06, 0.162), (0.03, 0.176), (0.001, 0.18)], 22, SAND, cols=[SAND_WET, SAND, SAND, SAND])
    for sx in (-1, 1):
        sphere(b, v3(sx * 0.094, 0.145, 0), 0.011, YELLOW, 8)
    pipe(b, [v3(math.cos(a) * 0.098, 0.145 + math.sin(a) * 0.035, 0.02 + math.sin(a) * 0.088) for a in [math.pi * i / 14 for i in range(15)]], 0.0045, YELLOW, 6)
    for k in range(5):                                            # a fish pressed into the side
        a = math.pi / 2 + (k - 2) * 0.16
        r = 0.08
        sphere(b, v3(math.cos(a) * r, 0.085, math.sin(a) * r), (0.012, 0.017, 0.02, 0.016, 0.012)[k], shade(YELLOW, 1.02), 7, squash=(1, 1, 0.35))
    emit('kidBucket', 'solid', 0, b)


def kid_sign(emit):
    wood, solid = MB(), MB()
    cylinder(wood, v3(0.004, -0.2, -0.014), v3(-0.004, 0.52, -0.008), 0.0125, 0.0105, 8, DRIFT_D)
    M = rot_z(0.05)
    pts = [M @ v3(x, y, 0) for x, y in ((-0.16, -0.1), (-0.02, -0.107), (0.158, -0.098), (0.163, 0.02), (0.152, 0.103), (0.01, 0.098), (-0.155, 0.108), (-0.165, 0.0))]
    t = MB(); plate(t, [p + v3(0, 0.44, 0.005) for p in pts], 0.014, hexc('#d9b98a'), hexc('#b8935f')); solid.merge(t)
    for x in (-0.004, 0.006):
        sphere(solid, v3(x * 2, 0.44 + (0.075 if x < 0 else -0.075), 0.0125), 0.006, hexc('#8c8c8c'), 6)
    emit('kidSign', 'tri-wood', 0, wood); emit('kidSign', 'solid', 0, solid, **HARD)


def build_dig(emit):
    kid_arm(emit); pit_rim(emit); kid_tools(emit); kid_sign(emit)
