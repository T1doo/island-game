"""Village pieces that are looked at from an arm's length: the market stalls and what lies on them, the grill, the well
with its windlass, and the bell house. Part of public/models/play.glb. Same names, footprints and heights as the
simpler models they replace, so Sites.ts, Landmarks.ts and the game code did not have to move anything:
stall counter top 0.98, sign plate 1.5 x 0.36 at (0, 2.52, 0.685); well rim 0.85, axle at (0, 1.75, 0);
bell house floor 0.5, beam 3.25, plaque at (0, 3.02, 0.99).
"""
import math
import random

import numpy as np
from buildings import bundles
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, out
from scenery_mountain import GOLD, GRANITE, LACQUER, LACQUER_D, TILE, hex_roof
from scenery_tower import beam
from skit import DARK, IRON, PAINT_WHITE, RED, ROPE, STONE, TEAL, WARM, WHITE, WOOD_PALE, YELLOW, lathe, rope, sheet, sphere, torus

LEAF = hexc('#4f8a3a')
CANE = (0.98, 0.9, 0.74)


# ------------------------------------------------------------------ goods
def basket(mb, c, r, h, flare=1.22, col=WOOD_PALE):
    """A woven basket: canes going over and under upright stakes, a plaited rim, dark inside."""
    seg, n, c = 30, max(5, int(h / 0.02)), np.array(c, dtype=float)
    R = lambda t: r * (1 + (flare - 1) * t ** 0.8)
    for i in range(n):                                                    # each round of cane is its own band
        t0, t1 = i / n, (i + 1) / n
        prev = None
        for k in range(seg + 1):
            a = k * math.tau / seg
            over = (k + i) % 2 == 0
            d = v3(math.cos(a), 0, math.sin(a))
            bump = 0.006 if over else -0.004
            tone = shade(col, (1.02 if over else 0.6) * (0.94 + 0.06 * math.sin(i * 2.7)))
            row = [mb.add(c + d * (R(t) + b) + UP * h * t, norm(d + UP * u), shade(tone, f)) for t, b, u, f in ((t0, bump * 0.2 - 0.003, -0.6, 0.7), ((t0 + t1) / 2, bump, 0.0, 1.0), (t1, bump * 0.2 - 0.003, 0.6, 0.86))]
            if prev:
                for j in range(2):
                    mb.quad(prev[j], prev[j + 1], row[j + 1], row[j])
            prev = row
    lathe(mb, [(R(1) - 0.008, h), (R(0.5) - 0.012, h * 0.5), (r * 0.8, h * 0.3), (0.0, h * 0.3)], 18, col, at=c, cols=[shade(col, f) for f in (0.6, 0.42, 0.32, 0.3)])
    for s in range(2):                                                    # the rim: two strands round each other
        pts = [c + v3(math.cos(a) * (R(1) + 0.007 * math.cos(a * 11 + s * math.pi)), h + 0.006 + 0.007 * math.sin(a * 11 + s * math.pi), math.sin(a) * (R(1) + 0.007 * math.cos(a * 11 + s * math.pi))) for a in np.linspace(0, math.tau, 67)]
        tube(mb, pts, [0.0085] * 67, 4, [shade(col, 0.95 - 0.16 * s)] * 67, [(0, 0)] * 67, cap=False)


def crate(planks, c, sx, sy, sz, M):
    """Slatted crate, open on top; `c`: the middle of its bottom."""
    c = np.array(c, dtype=float)
    q = lambda x, y, z: c + M @ v3(x, y, z)
    for i in range(3):
        box(planks, q(0, 0.012, (i - 1) * sz * 0.66), (sx, 0.01, sz * 0.31), shade(WARM, 0.8), M=M, ch=0)
    for s in (-1, 1):
        for k in range(2):
            y = sy * (0.27 + 0.5 * k)
            box(planks, q(s * sx, y, 0), (0.01, sy * 0.21, sz), shade(WARM, 0.9 + 0.1 * k), M=M, ch=0)
            box(planks, q(0, y, s * sz), (sx, sy * 0.21, 0.01), shade(WARM, 0.96 - 0.08 * k), M=M, ch=0)
        for t in (-1, 1):
            box(planks, q(s * (sx - 0.02), sy * 0.5, t * (sz - 0.02)), (0.016, sy * 0.5, 0.016), shade(WARM, 0.75), M=M, ch=0)


def heap(place, sx, sz, r, rng, layers=2):
    """Calls place(x, y, z) for round fruit packed in a rectangle, layer on layer."""
    for l in range(layers):
        hx, hz = sx - r * (0.95 + 0.9 * l), sz - r * (0.95 + 0.9 * l)
        nx, nz = max(1, int(2 * hx / (r * 1.95)) + 1), max(1, int(2 * hz / (r * 1.95)) + 1)
        for i in range(nx):
            for j in range(nz):
                x = -hx + 2 * hx * (i / (nx - 1) if nx > 1 else 0.5)
                z = -hz + 2 * hz * (j / (nz - 1) if nz > 1 else 0.5)
                place(x + rng.uniform(-0.12, 0.12) * r, r * (0.85 + 1.35 * l) + rng.uniform(-0.1, 0.1) * r, z + rng.uniform(-0.12, 0.12) * r)


def citrus(mb, p, r, col, rng):
    sphere(mb, p, r, shade(col, rng.uniform(0.88, 0.98)), 9, squash=(1, 0.94, 1), col_top=shade(col, 1.08))
    sphere(mb, p + UP * r * 0.9, r * 0.12, hexc('#5a7a35'), 4)


def mango(mb, p, r, rng):
    a = rng.uniform(0, 6.28)
    M = rot_y(a)
    pts = [p + M @ v3(t * r * 1.45, 0.12 * r * math.cos(t * 2), 0) for t in (-1, -0.75, -0.3, 0.25, 0.75, 1)]
    red = rng.uniform(0.2, 0.9)
    cols = [mix(hexc('#e9a62f'), hexc('#c7402e'), red * k) for k in (0.0, 0.2, 0.5, 0.8, 1.0, 1.0)]
    tube(mb, pts, [r * k for k in (0.12, 0.62, 0.95, 1.0, 0.66, 0.15)], 8, cols, [(0, 0)] * 6, start_normal=UP)


def dragon_fruit(mb, p, r, rng):
    sphere(mb, p, r, hexc('#c72a6b'), 9, squash=(1, 1.15, 1), col_top=hexc('#e2478a'))
    for k in range(9):
        a, h = k * 2.4 + rng.uniform(0, 1), -0.5 + k * 0.16
        b = p + v3(math.cos(a) * r * 0.9, h * r, math.sin(a) * r * 0.9)
        cylinder(mb, b, b + v3(math.cos(a) * r * 0.45, r * 0.5, math.sin(a) * r * 0.45), r * 0.2, 0.002, 4, hexc('#8fb04a'), cap=False)


def pineapple(mb, p, s, rng):
    n = 8
    prof = [(0.05, 0.0)] + [((0.105 * math.sin(math.pi * (0.2 + 0.66 * i / n)) + (0.006 if i % 2 else 0.0)), 0.02 + 0.25 * i / n) for i in range(n + 1)]
    lathe(mb, [(r * s, y * s) for r, y in prof], 12, hexc('#d9a441'), at=p, cols=[shade(hexc('#d08f2f' if i % 2 else '#a8742a'), 0.9 + 0.03 * i) for i in range(n + 2)], cap=True)
    for ring, (m, tilt, L) in enumerate(((7, 0.9, 0.16), (6, 0.55, 0.2), (4, 0.2, 0.22))):
        for k in range(m):
            a = k * math.tau / m + ring * 0.4
            d = v3(math.cos(a) * math.sin(tilt), math.cos(tilt), math.sin(a) * math.sin(tilt))
            b = np.array(p) + UP * 0.26 * s + v3(d[0], 0, d[2]) * 0.03 * s
            tube(mb, [b, b + d * L * 0.55 * s, b + (d * L + v3(d[0], -0.1, d[2]) * 0.05) * s], [0.016 * s, 0.015 * s, 0.002], 4, [shade(LEAF, 0.8), LEAF, shade(LEAF, 1.35)], [(0, 0)] * 3, cap=False, squash=[(1.0, 0.35)] * 3)


def melon(mb, p, r, cut=False):
    """A striped water melon; `cut`: a half with its red face up and forward."""
    G0, G1 = hexc('#2f6b34'), hexc('#8fbf5a')
    rings, seg = 8, 20
    M = rot_x(0.55) if cut else rot_z(0.25)
    ids = []
    for i in range(rings + 1):
        th = math.pi * (0.5 + 0.5 * i / rings) if cut else math.pi * i / rings
        for k in range(seg):
            a = k * math.tau / seg
            n = v3(math.sin(th) * math.cos(a), math.cos(th), math.sin(th) * math.sin(a))
            ids.append(mb.add(np.array(p) + M @ (n * r * v3(1.12, 1, 1)), M @ n, G0 if (k + (i % 2)) % 4 < 2 else G1))
    for i in range(rings):
        for k in range(seg):
            a, b = i * seg + k, i * seg + (k + 1) % seg
            mb.quad(ids[a], ids[b], ids[b + seg], ids[a + seg])
    if cut:
        lathe(mb, [(r * 1.04, 0.0), (r * 0.97, 0.004), (r * 0.9, 0.005), (0.0, 0.006)], seg, RED, at=p, M=M, cols=[G0, hexc('#e8efc8'), hexc('#e4574c'), hexc('#cf3135')])
        for k in range(12):
            a, rr = k * 2.4, r * (0.35 + 0.35 * ((k * 5) % 7) / 7)
            sphere(mb, np.array(p) + M @ v3(math.cos(a) * rr, 0.007, math.sin(a) * rr), 0.008, hexc('#241a16'), 4)


def bananas(mb, top, rng, tiers=3, n=6, s=1.0):
    """A cut stem of bananas hanging from a cord: tiers of curved fingers round a stalk."""
    top = np.array(top, dtype=float)
    cylinder(mb, top, top - UP * (0.12 * tiers + 0.1) * s, 0.018 * s, 0.014 * s, 6, hexc('#7d8a3a'))
    for t in range(tiers):
        c = top - UP * (0.08 + 0.115 * t) * s
        for k in range(n):
            a = k * math.tau / n + t * 0.5 + rng.uniform(-0.1, 0.1)
            d = v3(math.cos(a), 0, math.sin(a))
            L = 0.17 * s * rng.uniform(0.92, 1.06)
            pts = [c + d * 0.015, c + d * L * 0.45 - UP * L * 0.18, c + d * L * 0.78 + UP * L * 0.12, c + d * L * 0.86 + UP * L * 0.5]
            green = rng.uniform(0, 0.35)
            Y = mix(hexc('#f2cb3a'), hexc('#a9b83c'), green)
            tube(mb, pts, [0.009 * s, 0.022 * s, 0.021 * s, 0.006 * s], 6, [hexc('#8a9a3a'), Y, shade(Y, 1.05), hexc('#5b4a24')], [(0, 0)] * 4, start_normal=UP)


def fish2(mb, c, L, back, belly, M, stripe=None):
    """A fish along X (nose at -X), its back towards M's +Y: rounded body, forked tail, fins, gill and eye."""
    c = np.array(c, dtype=float)
    ts = [0, 0.05, 0.16, 0.32, 0.5, 0.68, 0.82, 0.9]
    rs = [0.012, 0.048, 0.088, 0.112, 0.105, 0.072, 0.038, 0.03]
    m = 10
    prev = None
    for i, (t, r) in enumerate(zip(ts, rs)):
        ring = []
        for k in range(m):
            a = k * math.tau / m
            ny, nz = math.cos(a), math.sin(a)
            col = mix(belly, back, min(1.0, max(0.0, 0.5 + 0.8 * ny)))
            if stripe is not None and i % 2 == 1 and ny > -0.3:
                col = mix(col, stripe, 0.7)
            if i == 2:
                col = shade(col, 0.78)                                    # the gill
            ring.append(mb.add(c + M @ (v3((t - 0.5), ny * r, nz * r * 0.52) * L), norm(M @ v3(0, ny * 0.6, nz)), col))
        if prev:
            for k in range(m):
                mb.quad(prev[k], prev[(k + 1) % m], ring[(k + 1) % m], ring[k])
        prev = ring
    def fin(ps, col):
        for f in (1, -1):
            n = M @ v3(0, 0, f)
            ids = [mb.add(c + M @ (v3(x - 0.5, y, 0.002 * f) * L), n, shade(col, 1.0 - 0.25 * (j == 0))) for j, (x, y) in enumerate(ps)]
            for j in range(1, len(ids) - 1):
                mb.tri(ids[0], ids[j], ids[j + 1]) if f > 0 else mb.tri(ids[0], ids[j + 1], ids[j])
    F = shade(back, 0.75)
    fin([(0.88, 0.0), (1.06, -0.13), (1.0, 0.0), (1.06, 0.13)], F)
    fin([(0.3, 0.1), (0.62, 0.075), (0.56, 0.15), (0.38, 0.19)], F)
    fin([(0.55, -0.085), (0.7, -0.06), (0.68, -0.13)], F)
    for f in (1, -1):
        sphere(mb, c + M @ (v3(-0.4, 0.022, 0.034 * f) * L), 0.016 * L, hexc('#f0ead8'), 5)
        sphere(mb, c + M @ (v3(-0.402, 0.022, 0.043 * f) * L), 0.009 * L, hexc('#121212'), 4)


def crab(mb, p, s, a, col):
    M = rot_y(a)
    q = lambda x, y, z: np.array(p) + M @ v3(x, y, z) * s
    sphere(mb, q(0, 0.05, 0), 0.1 * s, shade(col, 0.85), 10, squash=(1.25, 0.5, 0.9), col_top=shade(col, 1.12))
    for sgn in (-1, 1):
        for k in range(4):
            z = -0.05 + 0.035 * k
            tube(mb, [q(sgn * 0.1, 0.045, z), q(sgn * 0.17, 0.075, z * 1.7), q(sgn * 0.21, 0.0, z * 2.2)], [0.012 * s, 0.01 * s, 0.004 * s], 5, [col, col, shade(col, 0.7)], [(0, 0)] * 3)
        tube(mb, [q(sgn * 0.08, 0.05, 0.07), q(sgn * 0.14, 0.06, 0.13), q(sgn * 0.09, 0.05, 0.19)], [0.013 * s, 0.026 * s, 0.022 * s], 6, [col, shade(col, 1.1), shade(col, 1.1)], [(0, 0)] * 3)
        cylinder(mb, q(sgn * 0.1, 0.055, 0.19), q(sgn * 0.045, 0.055, 0.235), 0.013 * s, 0.003 * s, 5, shade(col, 0.9))
        sphere(mb, q(sgn * 0.035, 0.095, 0.085), 0.011 * s, hexc('#151515'), 4)


def bottle(mb, p, h, col, fat=1.0):
    r = 0.042 * fat
    lathe(mb, [(r * 0.8, 0), (r, 0.012), (r, h * 0.3), (r, h * 0.31), (r, h * 0.52), (r, h * 0.53), (r * 0.9, h * 0.62), (r * 0.36, h * 0.78), (r * 0.34, h * 0.93), (r * 0.45, h * 0.935), (r * 0.42, h)], 12, col, at=p,
          cols=[shade(col, 0.7), col, col, PAINT_WHITE, PAINT_WHITE, col, shade(col, 1.12), shade(col, 1.2), shade(col, 1.1), WOOD_PALE, WOOD_PALE], cap=True)


def coconut_cup(mb, p, r, rng, col):
    p = np.array(p, dtype=float)
    lathe(mb, [(r * 0.45, 0), (r * 0.86, r * 0.35), (r, r * 0.85), (r * 0.88, r * 1.35), (r * 0.62, r * 1.62), (r * 0.52, r * 1.6), (r * 0.5, r * 1.45), (0.0, r * 1.45)], 12, col, at=p,
          cols=[shade(col, 0.7), shade(col, 0.9), col, shade(col, 1.1), hexc('#e9e0c4'), hexc('#fbf7ea'), hexc('#f3efe0'), hexc('#dfe6da')])
    a = rng.uniform(0, 6.28)
    top = p + UP * r * 1.45
    tube(mb, [top, top + v3(math.cos(a) * 0.03, 0.15, math.sin(a) * 0.03), top + v3(math.cos(a) * 0.09, 0.2, math.sin(a) * 0.09)], [0.007] * 3, 6, [RED, PAINT_WHITE, RED], [(0, 0)] * 3)


def umbrella(mb, p, r, c1, c2):
    p = np.array(p, dtype=float)
    cylinder(mb, p, p + UP * 0.13 + v3(0.02, 0, 0), 0.0035, 0.0035, 4, WOOD_PALE)
    t = p + UP * 0.135 + v3(0.02, 0, 0)
    for k in range(10):
        a, b = k * math.tau / 10, (k + 1) * math.tau / 10
        P = [t, t + v3(math.cos(a) * r, -0.035, math.sin(a) * r), t + v3(math.cos(b) * r, -0.035, math.sin(b) * r)]
        n = norm(v3(math.cos((a + b) / 2) * 0.4, 1, math.sin((a + b) / 2) * 0.4))
        for f in (1, -1):
            ids = [mb.add(x, n * f, shade(c1 if k % 2 else c2, 1.0 if f > 0 else 0.7)) for x in P]
            mb.tri(ids[0], ids[2], ids[1]) if f > 0 else mb.tri(ids[0], ids[1], ids[2])


def tag(solid, p, M=None):
    """A little price card on a split stick."""
    M = M if M is not None else np.eye(3)
    p = np.array(p, dtype=float)
    cylinder(solid, p, p + UP * 0.13, 0.004, 0.004, 4, WOOD_PALE)
    box(solid, p + UP * 0.165, (0.055, 0.036, 0.004), PAINT_WHITE, M=M @ rot_x(-0.15), ch=0)
    for k in range(2):
        box(solid, p + UP * (0.178 - 0.024 * k) + M @ v3(0, 0, 0.004 + 0.0035 * k), (0.034 - 0.01 * k, 0.005, 0.003), hexc('#7a2f27'), M=M @ rot_x(-0.15), ch=0)


# ------------------------------------------------------------------ the stall itself
def stall(emit, name, kind):
    rng = random.Random({'fruit': 11, 'fish': 23, 'drinks': 37}[kind])
    solid, planks, bamboo, canvas, cloth, glow = MB(), MB(), MB(), MB(), MB(), MB()
    w = 2.6
    X = w / 2 + 0.02
    # counter: frame, canes (or boards) standing in it, a top of three thick planks with rounded lips
    for sx in (-1, 1):
        for z in (0.55, -0.55):
            box(planks, v3(sx * (w / 2 - 0.02), 0.42, z), (0.05, 0.47, 0.05), DARK)
    for y in (0.09, 0.86):
        box(planks, v3(0, y, 0.56), (w / 2 - 0.05, 0.05, 0.035), DARK)
        for sx in (-1, 1):
            box(planks, v3(sx * (w / 2 - 0.02), y, 0), (0.035, 0.05, 0.52), DARK)
    n = 34
    for i in range(n):
        x = -w / 2 + 0.07 + (w - 0.14) * (i + 0.5) / n
        r = (w - 0.14) / n / 2
        cylinder(bamboo, v3(x, 0.12, 0.545), v3(x, 0.84, 0.545), r * 1.03, r * 1.0, 6, shade(CANE, rng.uniform(0.8, 1.05)), cap=False)
    for sx in (-1, 1):
        for i in range(13):
            z = -0.49 + 0.98 * (i + 0.5) / 13
            cylinder(bamboo, v3(sx * (w / 2 - 0.03), 0.12, z), v3(sx * (w / 2 - 0.03), 0.84, z), 0.039, 0.038, 6, shade(CANE, rng.uniform(0.78, 1.0)), cap=False)
    for x in (-0.44, 0.44):                                                # slats binding the canes, with cord crossings
        box(planks, v3(x, 0.48, 0.59), (0.03, 0.36, 0.012), shade(WARM, 0.8))
    box(planks, v3(0, 0.48, 0.592), (w / 2 - 0.06, 0.028, 0.014), shade(WARM, 0.85))
    for x in (-0.44, 0.44):
        for s in (-1, 1):
            beam(solid, v3(x - 0.045, 0.48 - 0.045 * s, 0.61), v3(x + 0.045, 0.48 + 0.045 * s, 0.61), 0.008, 0.006, ROPE, ch=0)
    for k in range(4):
        box(planks, v3(rng.uniform(-0.01, 0.01), 0.945, -0.545 + 0.36 * k + 0.04), (w / 2 + 0.12, 0.035, 0.176), shade(WARM, 0.86 + 0.09 * ((k * 3) % 4) / 2))
    for k in range(2):
        box(planks, v3(0, 0.42, -0.12 - 0.26 * k), (w / 2 - 0.08, 0.018, 0.125), shade(WARM, 0.72))
    # posts, knee braces, rafters
    for sx in (-1, 1):
        for (z, h) in ((0.62, 2.2), (-0.62, 2.62)):
            cylinder(planks, v3(sx * X, -0.5, z), v3(sx * X, h, z), 0.062, 0.05, 9, DARK)
            beam(planks, v3(sx * X, h - 0.42, z), v3(sx * (X - 0.36), h - 0.03, z), 0.028, 0.028, DARK)
            for k in range(4):
                torus(solid, v3(sx * X, h - 0.06 - 0.02 * k, z), 0.057, 0.011, shade(ROPE, 0.85 + 0.1 * (k % 2)), 10, 4)
    for i in range(5):
        x = (i / 4 - 0.5) * 2 * (X + 0.12)
        beam(planks, v3(x, 2.655, -0.76), v3(x, 2.16, 0.84), 0.026, 0.026, shade(DARK, 1.1))
    for (y, z) in ((2.61, -0.62), (2.17, 0.62)):
        cylinder(planks, v3(-X - 0.2, y, z), v3(X + 0.2, y, z), 0.045, 0.045, 8, DARK)
    # the awning: narrow stripes, sagging between the rafters, a scalloped valance with a piped edge
    S, x0, x1 = 16, -w / 2 - 0.27, w / 2 + 0.27
    for k in range(S):
        a, b = x0 + (x1 - x0) * k / S, x0 + (x1 - x0) * (k + 1) / S
        first = k % 2 == 0

        def P(u, v, a=a, b=b):
            x = a + (b - a) * u
            bay = (x / (2 * (X + 0.12)) + 0.5) * 4
            sag = -0.035 * abs(math.sin(math.pi * bay))
            if v <= 0.8:
                t = v / 0.8
                return v3(x, 2.695 - 0.485 * t + sag * math.sin(math.pi * min(1, t * 1.1)), -0.8 + 1.72 * t)
            t = (v - 0.8) / 0.2
            return v3(x, 2.21 - (0.13 + 0.055 * math.sin(math.pi * u)) * t, 0.92 + 0.02 * math.sin(t * 3) + 0.012 * math.sin(x * 9) * t)
        W = lambda u, v, k=k: (0.03 + 0.5 * max(0.0, v - 0.75), 0.2 * k)
        sheet(cloth if first else canvas, P, 4, 10, lambda u, v: shade(PAINT_WHITE, 0.97 - 0.16 * (v > 0.8)), wind=W)
        sheet(canvas if first else cloth, lambda u, v, P=P: P(u, 0.965 + 0.035 * v) + v3(0, 0, 0.004), 4, 1, shade(PAINT_WHITE, 0.92), wind=lambda u, v, W=W: W(u, 1.0))
    # sign: a framed plate hung on two cords (the painted name is laid over it by the game)
    for k in range(2):
        box(planks, v3(0, 2.43 + 0.18 * k, 0.66), (0.8, 0.088, 0.02), shade(WARM, 0.9 + 0.08 * k))
    for (x, y, hx, hy) in ((0, 2.725, 0.86, 0.022), (0, 2.315, 0.86, 0.022), (0.84, 2.52, 0.022, 0.2), (-0.84, 2.52, 0.022, 0.2)):
        box(planks, v3(x, y, 0.668), (hx, hy, 0.028), DARK)
    for sx in (-1, 1):
        cylinder(planks, v3(sx * 0.62, 2.17, 0.62), v3(sx * 0.62, 2.74, 0.64), 0.022, 0.02, 6, DARK)
    # a lantern at one end of the front beam
    p = v3(X + 0.02 - 0.24, 2.12, 0.62)
    lathe(glow, [(0.0, -0.3), (0.055, -0.28), (0.062, -0.16), (0.0, -0.12)], 8, hexc('#ffd98f'), at=p)
    lathe(solid, [(0.075, -0.13), (0.07, -0.1), (0.02, -0.05), (0.0, -0.04)], 8, IRON, at=p)
    lathe(solid, [(0.0, -0.325), (0.07, -0.32), (0.072, -0.29)], 8, IRON, at=p)
    cylinder(solid, p, p - UP * 0.06, 0.005, 0.005, 4, IRON)
    top = 0.98
    if kind == 'fruit':
        Mt = rot_x(0.3)
        for i, (x, what) in enumerate(((-0.92, 'orange'), (-0.3, 'mango'), (0.32, 'dragon'), (0.94, 'lime'))):
            c = v3(x, top + 0.075, 0.27)
            crate(planks, c, 0.28, 0.15, 0.24, Mt)
            box(planks, v3(x, top + 0.03, 0.08), (0.25, 0.03, 0.03), DARK, ch=0)
            def put(px, py, pz, c=c, what=what):
                p = c + Mt @ v3(px, py + 0.03, pz)
                if what == 'orange': citrus(solid, p, 0.055, hexc('#f08a24'), rng)
                elif what == 'mango': mango(solid, p, 0.055, rng)
                elif what == 'dragon': dragon_fruit(solid, p, 0.062, rng)
                else: citrus(solid, p, 0.042, hexc('#86b53a'), rng)
            r = {'orange': 0.055, 'mango': 0.066, 'dragon': 0.068, 'lime': 0.043}[what]
            heap(put, 0.26, 0.22, r, rng, 2)
            tag(solid, v3(x + 0.12, top + 0.2, 0.44))
        for (x, z, s) in ((-1.05, -0.34, 1.0), (-0.78, -0.4, 1.1), (-0.55, -0.3, 0.95)):
            pineapple(solid, v3(x, top, z), s, rng)
        melon(solid, v3(0.0, top + 0.15, -0.36), 0.15); melon(solid, v3(0.34, top + 0.13, -0.42), 0.14); melon(solid, v3(0.62, top + 0.13, -0.2), 0.15, cut=True)
        basket(solid, v3(1.02, top, -0.32), 0.15, 0.13)
        for k in range(6):
            a = k * math.tau / 5
            coconut = v3(1.02 + (math.cos(a) * 0.09 if k < 5 else 0), top + (0.12 if k < 5 else 0.21), -0.32 + (math.sin(a) * 0.09 if k < 5 else 0))
            sphere(solid, coconut, 0.075, shade(hexc('#6b4a30'), rng.uniform(0.85, 1.1)), 9)
        for x in (-1.0, -0.45, 0.35, 0.8):
            cylinder(solid, v3(x, 2.17, 0.6), v3(x, 2.05, 0.6), 0.006, 0.006, 4, ROPE)
            bananas(solid, v3(x, 2.05, 0.6), rng, 2 if abs(x) > 0.5 else 3, 7)
        # brass scales on the counter's end
        q = v3(0.0, top, 0.0)
        for x in (-0.55, 0.5):
            basket(solid, v3(x, 0.44, -0.2), 0.16, 0.14)
            heap(lambda a_, b_, c_, x=x: citrus(solid, v3(x + a_, 0.5 + b_, -0.2 + c_), 0.05, hexc('#d9a02c') if x < 0 else hexc('#c23b34'), rng), 0.12, 0.12, 0.05, rng, 1)
        basket(solid, v3(-1.0, 0.0, 0.95), 0.2, 0.2)
        heap(lambda a_, b_, c_: citrus(solid, v3(-1.0 + a_, 0.1 + b_, 0.95 + c_), 0.06, hexc('#f0a02c'), rng), 0.15, 0.15, 0.06, rng, 2)
    elif kind == 'fish':
        Mt = rot_x(0.26)
        c = v3(0, top + 0.12, 0.14)
        for s in (-1, 1):
            box(planks, c + Mt @ v3(0, 0.0, s * 0.46), (1.2, 0.075, 0.018), shade(WARM, 0.85), M=Mt)
            box(planks, c + Mt @ v3(s * 1.19, 0.0, 0), (0.018, 0.075, 0.45), shade(WARM, 0.85), M=Mt)
        box(planks, v3(0, top + 0.09, -0.27), (1.16, 0.09, 0.03), DARK, ch=0)
        box(solid, c + Mt @ v3(0, 0.0, 0), (1.18, 0.035, 0.45), hexc('#cfe4ec'), M=Mt, ch=0)
        for k in range(230):                                               # crushed ice
            x, z = rng.uniform(-1.14, 1.14), rng.uniform(-0.42, 0.42)
            s = rng.uniform(0.014, 0.03)
            box(solid, c + Mt @ v3(x, 0.035 + rng.uniform(0, 0.012), z), (s, s * 0.7, s), shade(hexc('#e6f3f8'), rng.uniform(0.9, 1.08)), M=rot_y(rng.uniform(0, 3)) @ rot_x(rng.uniform(0, 1.5)), ch=0)
        kinds = [(hexc('#5f7f95'), hexc('#e4eaec'), None), (hexc('#c8452f'), hexc('#f0b7a0'), None), (hexc('#3f6fa0'), hexc('#d9e6ee'), hexc('#24405e')), (hexc('#c79a2f'), hexc('#f4e2a8'), None), (hexc('#6d7b52'), hexc('#d9dcc0'), hexc('#3c472c'))]
        for i in range(11):
            x = -1.0 + (i % 6) * 0.27 + (0.12 if i >= 6 else 0)
            z = 0.2 if i < 6 else -0.2
            b, bl, st = kinds[(i * 3 + i // 6) % 5]
            fish2(solid, c + Mt @ v3(x, 0.07, z), rng.uniform(0.33, 0.4), b, bl, Mt @ rot_y(math.pi / 2 + rng.uniform(-0.12, 0.12)) @ rot_x(math.pi / 2 * 0.92), st)
        crab(solid, c + Mt @ v3(0.72, 0.05, 0.22), 1.0, 0.4, hexc('#c9512f')); crab(solid, c + Mt @ v3(0.99, 0.05, 0.1), 0.9, -0.5, hexc('#b9452a'))
        for k in range(9):                                                 # shells and lemon halves
            p = c + Mt @ v3(0.62 + 0.09 * (k % 5), 0.055, -0.14 - 0.12 * (k // 5))
            if k % 3 == 2:
                citrus(solid, p, 0.032, hexc('#f2d23a'), rng)
            else:
                lathe(solid, [(0.0, 0.0), (0.03, 0.006), (0.045, 0.022), (0.0, 0.03)], 9, hexc('#d9b9a0'), at=p, cols=[hexc('#a87f6a'), hexc('#c99a84'), hexc('#ecd8c6'), hexc('#d9b9a0')])
        for (x, k) in ((-1.0, 0), (-0.72, 1), (-0.44, 2), (0.5, 0), (0.78, 2)):       # dried fish on the beam
            cylinder(solid, v3(x, 2.17, 0.62), v3(x, 1.98, 0.62), 0.005, 0.005, 4, ROPE)
            fish2(solid, v3(x, 1.82, 0.62), 0.32, hexc('#8a6a42'), hexc('#d0ad74'), rot_z(math.pi / 2) @ rot_x(0.4 * k))
        for (x, z) in ((1.06, -0.44), (0.72, -0.48)):
            lathe(solid, [(0.09, top), (0.12, top + 0.16), (0.125, top + 0.17), (0.11, top + 0.165), (0.1, top + 0.1), (0.0, top + 0.1)], 14, hexc('#8fa3ad'), at=(x, 0, z), cols=[hexc('#7a8c95'), hexc('#a9bac2'), hexc('#c3d0d6'), hexc('#8595a0'), hexc('#5a6870'), hexc('#4b7f93')])
        box(planks, v3(-0.75, top + 0.02, -0.46), (0.24, 0.018, 0.13), WARM)                 # board and knife
        box(solid, v3(-0.7, top + 0.043, -0.44), (0.12, 0.003, 0.018), hexc('#cfd6da'), M=rot_y(0.3), ch=0)
        box(solid, v3(-0.87, top + 0.047, -0.388), (0.055, 0.01, 0.013), hexc('#4a2f22'), M=rot_y(0.3), ch=0)
        crate(planks, v3(-0.95, 0.0, 0.95), 0.3, 0.2, 0.22, np.eye(3))
        for k in range(5):
            fish2(solid, v3(-1.12 + 0.085 * k, 0.17, 0.95), 0.36, kinds[k % 5][0], kinds[k % 5][1], rot_y(math.pi / 2) @ rot_x(0.9))
    else:
        for i in range(6):
            x = -1.12 + i * 0.27
            coconut_cup(solid, v3(x, top, 0.38), 0.088, rng, hexc('#8fb552') if i % 2 else hexc('#7a5636'))
            if i % 2 == 0:
                umbrella(solid, v3(x + 0.03, top + 0.13, 0.36), 0.085, [RED, YELLOW, TEAL][i // 2], PAINT_WHITE)
        for i, (x, col) in enumerate(((0.62, hexc('#e8893a')), (0.95, hexc('#d8486a')))):        # big jars of juice with a brass tap
            box(planks, v3(x, top + 0.06, 0.1), (0.13, 0.06, 0.13), shade(WARM, 0.8))
            lathe(solid, [(0.1, 0.0), (0.125, 0.03), (0.13, 0.22), (0.13, 0.225), (0.128, 0.3), (0.1, 0.34), (0.1, 0.36), (0.112, 0.36), (0.112, 0.385), (0.03, 0.4), (0.03, 0.425), (0.0, 0.43)], 16, col, at=(x, top + 0.12, 0.1),
                  cols=[shade(col, 0.8), col, shade(col, 1.08), hexc('#dfeef0'), hexc('#d4e6ea'), hexc('#c8dde2'), hexc('#c8dde2'), WOOD_PALE, WOOD_PALE, WOOD_PALE, shade(WOOD_PALE, 0.8), WOOD_PALE])
            cylinder(solid, v3(x, top + 0.17, 0.22), v3(x, top + 0.17, 0.29), 0.012, 0.012, 7, GOLD)
            cylinder(solid, v3(x, top + 0.18, 0.28), v3(x, top + 0.13, 0.285), 0.011, 0.009, 7, GOLD)
            beam(solid, v3(x - 0.03, top + 0.2, 0.265), v3(x + 0.03, top + 0.2, 0.265), 0.006, 0.006, GOLD, ch=0)
        cols = [hexc(c) for c in ('#c9652f', '#a8324a', '#d9a93a', '#3f8f56', '#2f8fa0', '#7f4fa0', '#c84a2f', '#4f6fa8', '#d9b85a', '#5a9a6a')]
        box(planks, v3(-0.1, top + 0.09, -0.5), (1.1, 0.09, 0.09), shade(WARM, 0.8))                     # stepped shelf of bottles
        for i in range(10):
            bottle(solid, v3(-1.08 + i * 0.22, top + 0.18, -0.5), 0.3 + 0.05 * ((i * 3) % 3), cols[i], 1.0 + 0.2 * (i % 2))
        for i in range(8):
            bottle(solid, v3(-1.0 + i * 0.2, top, -0.32), 0.24 + 0.03 * (i % 3), cols[(i * 7 + 3) % 10], 0.95)
        for k in range(3):                                                 # stacked cups
            for j in range(4):
                lathe(solid, [(0.028, 0), (0.038, 0.085), (0.034, 0.085)], 10, PAINT_WHITE, at=(0.72 + k * 0.1, top + 0.03 * j, -0.3))
        basket(solid, v3(0.28, top, -0.02), 0.14, 0.09)
        for k in range(8):
            a = k * 2.4
            citrus(solid, v3(0.28 + math.cos(a) * 0.085 * (k > 0), top + 0.09 + 0.03 * (k % 2), -0.02 + math.sin(a) * 0.085 * (k > 0)), 0.045, [hexc('#f08a24'), hexc('#f2cf3a'), hexc('#86b53a')][k % 3], rng)
        for k in range(4):
            a = k * 1.2
            tube(solid, [v3(-0.35, top, 0.0), v3(-0.35 + math.cos(a) * 0.02, top + 0.16, math.sin(a) * 0.02), v3(-0.35 + math.cos(a) * 0.08, top + 0.24, math.sin(a) * 0.08)], [0.004, 0.006, 0.02], 5, [LEAF, LEAF, shade(LEAF, 1.3)], [(0, 0)] * 3)
        lathe(solid, [(0.045, 0), (0.05, 0.12), (0.045, 0.12), (0.0, 0.1)], 10, hexc('#d9e8ea'), at=(-0.35, top, 0.0))
        crate(planks, v3(0.75, 0.0, 0.95), 0.32, 0.24, 0.24, np.eye(3))
        heap(lambda a_, b_, c_: sphere(solid, v3(0.75 + a_, 0.05 + b_, 0.95 + c_), 0.098, shade(hexc('#86ad4c'), rng.uniform(0.85, 1.08)), 10, squash=(1, 1.08, 1)), 0.3, 0.22, 0.1, rng, 2)
        q = v3(-0.95, 0.0, 0.98)                                           # chalkboard on an easel
        for s in (-1, 1):
            beam(planks, q + v3(s * 0.26, 0, 0.1), q + v3(s * 0.2, 0.95, -0.06), 0.018, 0.018, DARK)
        beam(planks, q + v3(0, 0, -0.32), q + v3(0, 0.9, -0.07), 0.016, 0.016, DARK)
        Mb = rot_x(-0.167)
        box(solid, q + v3(0, 0.55, 0.045), (0.27, 0.3, 0.012), hexc('#26302c'), M=Mb, ch=0)
        for (x, y, hx, hy) in ((0, 0.3, 0.29, 0.018), (0, -0.3, 0.29, 0.018), (0.28, 0, 0.018, 0.3), (-0.28, 0, 0.018, 0.3)):
            box(planks, q + v3(0, 0.55, 0.045) + Mb @ v3(x, y, 0.004), (hx, hy, 0.018), WARM, M=Mb, ch=0)
        for k, (l, col) in enumerate(((0.17, YELLOW), (0.12, PAINT_WHITE), (0.15, PAINT_WHITE), (0.1, hexc('#8fd0d8')))):
            box(solid, q + v3(0, 0.55, 0.045) + Mb @ v3(-0.2 + l, 0.18 - 0.11 * k, 0.013), (l, 0.011, 0.002), col, M=Mb, ch=0)
    out(emit, name, solid=solid, tri_planks=planks, tri_bamboo=bamboo, canvas=canvas, cloth=cloth, glow=glow)


# ------------------------------------------------------------------ grill
def grill(emit):
    """A hearth of field stone under a small thatched roof: glowing coals, a grate with fish on skewers, wood stacked below."""
    rng = random.Random(5)
    planks, solid, glow, thatch, rk = MB(), MB(), MB(), MB(), MB()
    for sx in (-1, 1):
        for sz in (-1, 1):
            h = 2.12 + (0.32 if sz < 0 else 0)
            cylinder(planks, v3(sx * 0.95, -0.5, sz * 0.6), v3(sx * 0.93, h, sz * 0.58), 0.058, 0.048, 8, DARK)
            beam(planks, v3(sx * 0.93, h - 0.4, sz * 0.58), v3(sx * 0.6, h - 0.02, sz * 0.58), 0.024, 0.024, DARK)
        beam(planks, v3(sx * 0.93, 2.5, -0.78), v3(sx * 0.93, 2.05, 0.82), 0.032, 0.032, DARK)
    beam(planks, v3(0, 2.5, -0.78), v3(0, 2.05, 0.82), 0.028, 0.028, DARK)
    for (y, z) in ((2.42, -0.58), (2.1, 0.58)):
        cylinder(planks, v3(-1.12, y, z), v3(1.12, y, z), 0.042, 0.042, 8, DARK)
    tilt = math.atan2(0.45, 1.6)
    down, nrm = v3(0, -math.sin(tilt), math.cos(tilt)), v3(0, math.cos(tilt), math.sin(tilt))
    bundles(thatch, rng, v3(0, 2.55, -0.95), v3(1, 0, 0), down, nrm, 2.0, 5, lambda s: 1.25, 0.1)
    cylinder(thatch, v3(-1.27, 2.63, -0.95), v3(1.27, 2.63, -0.95), 0.1, 0.1, 9, shade(WHITE, 0.8))
    # hearth: two stone cheeks and a back, a slab, the fire box on it
    for row in range(4):
        for (n, f) in ((3, lambda t: (v3(-0.62, 0, -0.3 + 0.6 * t), 0.13, 0.1)), (3, lambda t: (v3(0.62, 0, -0.3 + 0.6 * t), 0.13, 0.1))):
            for i in range(n):
                p, a, b = f((i + 0.5 * (row % 2)) / (n - 0.5))
                box(rk, p + UP * (0.02 + 0.16 * row), (a * rng.uniform(0.92, 1.05), 0.082, 0.118 * rng.uniform(0.9, 1.05)), shade(STONE, rng.uniform(0.82, 1.12)), M=rot_y(rng.uniform(-0.06, 0.06)))
        for i in range(4):
            box(rk, v3(-0.42 + 0.28 * i + 0.06 * (row % 2), 0.02 + 0.16 * row, -0.36), (0.14, 0.082, 0.07), shade(STONE, rng.uniform(0.78, 1.08)))
    box(rk, v3(0, 0.64, 0), (0.8, 0.045, 0.46), shade(STONE, 1.08))
    for s in (-1, 1):
        box(solid, v3(0, 0.76, s * 0.34), (0.62, 0.08, 0.02), IRON); box(solid, v3(s * 0.62, 0.76, 0), (0.02, 0.08, 0.34), IRON)
    box(glow, v3(0, 0.745, 0), (0.6, 0.012, 0.32), hexc('#ff5a1f'), ch=0)
    for k in range(70):
        sphere(glow if k % 4 == 0 else solid, v3(rng.uniform(-0.56, 0.56), 0.765 + rng.uniform(0, 0.02), rng.uniform(-0.29, 0.29)), rng.uniform(0.022, 0.042), hexc('#ff7a30') if k % 4 == 0 else shade(hexc('#2c2622'), rng.uniform(0.7, 1.4)), 5, squash=(1, 0.75, 1.1))
    for k in range(17):
        cylinder(solid, v3(-0.6 + k * 0.075, 0.85, -0.35), v3(-0.6 + k * 0.075, 0.85, 0.35), 0.005, 0.005, 5, hexc('#8f9499'), cap=False)
    for s in (-1, 1):
        cylinder(solid, v3(-0.62, 0.85, s * 0.35), v3(0.62, 0.85, s * 0.35), 0.008, 0.008, 5, IRON)
    for k in range(5):
        x = -0.48 + k * 0.2
        cylinder(solid, v3(x, 0.885, -0.3), v3(x, 0.885, 0.52), 0.006, 0.005, 5, WOOD_PALE)
        fish2(solid, v3(x, 0.89, -0.02), 0.34, hexc('#a8622c'), hexc('#e3b26a'), rot_y(math.pi / 2) @ rot_x(math.pi / 2 * 0.95), hexc('#5a3018'))
    for j in range(2):                                                    # prawns and peppers on the last skewers
        x = 0.5 + 0.09 * j
        cylinder(solid, v3(x, 0.885, -0.28), v3(x, 0.885, 0.52), 0.005, 0.005, 5, WOOD_PALE)
        for i in range(6):
            sphere(solid, v3(x, 0.89, -0.22 + i * 0.075), 0.03, [hexc('#e8743b'), hexc('#c9382e'), hexc('#7fa63a')][(i + j) % 3], 7)
    for k in range(9):                                                    # split logs underneath
        r = 0.055
        p = v3(-0.36 + 0.13 * (k % 5) + (0.065 if k >= 5 else 0), 0.05 + (0.1 if k >= 5 else 0), -0.02)
        cylinder(planks, p - v3(0, 0, 0.24), p + v3(0.01, 0, 0.27), r, r * 0.95, 7, shade(WARM, rng.uniform(0.65, 0.95)))
    # serving table: boards on trestles, plates, a jar of tongs, lemons
    for k in range(3):
        box(planks, v3(1.42, 0.82, -0.27 + 0.27 * k), (0.36, 0.022, 0.131), shade(WARM, 0.85 + 0.08 * k))
    for sz in (-1, 1):
        for sx in (-1, 1):
            beam(planks, v3(1.42 + sx * 0.3, -0.1, sz * 0.3), v3(1.42 + sx * 0.2, 0.8, sz * 0.24), 0.026, 0.026, DARK)
        beam(planks, v3(1.16, 0.35, sz * 0.275), v3(1.68, 0.35, sz * 0.275), 0.02, 0.02, DARK)
    for k in range(4):
        lathe(solid, [(0.05, 0.0), (0.11, 0.012), (0.125, 0.026), (0.105, 0.018), (0.0, 0.014)], 18, PAINT_WHITE, at=(1.3, 0.842 + 0.016 * k, -0.2))
    lathe(solid, [(0.06, 0.0), (0.12, 0.012), (0.135, 0.028), (0.11, 0.02), (0.0, 0.016)], 18, hexc('#7fb0b8'), at=(1.36, 0.842, 0.18))
    fish2(solid, v3(1.36, 0.885, 0.18), 0.24, hexc('#a8622c'), hexc('#e3b26a'), rot_y(0.5) @ rot_x(math.pi / 2))
    for k in range(3):
        citrus(solid, v3(1.6 + 0.05 * (k % 2), 0.875, 0.2 - 0.08 * k), 0.033, hexc('#f2d23a'), rng)
    lathe(solid, [(0.05, 0), (0.06, 0.08), (0.05, 0.15), (0.055, 0.16), (0.045, 0.155), (0.0, 0.06)], 12, hexc('#2f6f7a'), at=(1.62, 0.842, -0.22))
    for k in range(3):
        cylinder(solid, v3(1.62, 0.9, -0.22), v3(1.6 + 0.04 * k, 1.14, -0.25 + 0.03 * k), 0.006, 0.008, 5, [WOOD_PALE, hexc('#9aa0a5'), WOOD_PALE][k])
    out(emit, 'grill', rock=rk, tri_planks=planks, solid=solid, glow=glow, tri_thatch=thatch)


# ------------------------------------------------------------------ well
def well(emit):
    """Stone well laid course by course under a shingled roof. The windlass (`wellWindlass`, origin on the axle), the pail
    (`wellPail`, origin where the rope is tied) and one metre of rope (`wellRope`) are moved by src/game/play/Sundries.ts."""
    rng = random.Random(8)
    rk, planks, solid = MB(), MB(), MB()
    lathe(rk, [(0.98, -0.6), (0.96, 0.8), (0.74, 0.8), (0.7, 0.3), (0.7, -0.2)], 24, STONE, cols=[shade(STONE, f) for f in (0.4, 0.4, 0.5, 0.35, 0.2)])
    for row in range(5):
        m, y = 15, 0.02 + 0.168 * row
        for k in range(m):
            a = (k + 0.5 * (row % 2) + rng.uniform(-0.06, 0.06)) * math.tau / m
            moss = max(0.0, 0.35 - 0.12 * row) * rng.random()
            box(rk, v3(math.cos(a) * 0.93, y, math.sin(a) * 0.93), (0.19 * rng.uniform(0.94, 1.02), 0.078, 0.1 * rng.uniform(0.9, 1.15)), mix(shade(STONE, rng.uniform(0.82, 1.14)), (0.42, 0.52, 0.28), moss), M=rot_y(-a + math.pi / 2))
    for k in range(13):
        a = (k + rng.uniform(-0.04, 0.04)) * math.tau / 13
        box(rk, v3(math.cos(a) * 0.88, 0.865, math.sin(a) * 0.88), (0.205, 0.048, 0.16), shade(STONE, rng.uniform(1.0, 1.2)), M=rot_y(-a + math.pi / 2))
    for k in range(11):                                                   # flagstones round the foot
        a = (k + 0.3) * math.tau / 11
        box(rk, v3(math.cos(a) * 1.35, -0.02, math.sin(a) * 1.35), (0.33 * rng.uniform(0.85, 1.05), 0.05, 0.25), shade(STONE, rng.uniform(0.8, 1.02)), M=rot_y(-a + math.pi / 2 + rng.uniform(-0.1, 0.1)))
    lathe(solid, [(0.0, 0.5), (0.35, 0.502), (0.73, 0.5)], 20, hexc('#2f6f7a'), cols=[hexc('#5fa9ae'), hexc('#3a868f'), hexc('#1b4550')])
    for sx in (-1, 1):
        box(planks, v3(sx * 1.0, 1.15, 0), (0.075, 1.4, 0.075), DARK)
        for sz in (-1, 1):
            beam(planks, v3(sx * 1.0, 1.95, 0), v3(sx * 1.0, 2.43, sz * 0.5), 0.03, 0.035, DARK)
        box(planks, v3(sx * 1.0, 2.47, 0), (0.055, 0.05, 0.86), DARK)
        for sz in (-1, 1):
            beam(planks, v3(sx * 1.0, 2.46, sz * 0.86), v3(sx * 1.0, 3.12, 0), 0.032, 0.036, DARK)
        for k in range(5):                                                # boarded gable
            z = -0.52 + 0.26 * k
            box(planks, v3(sx * 1.01, 2.5 + (0.62 - abs(z) * 0.76) / 2, z), (0.012, (0.62 - abs(z) * 0.76) / 2, 0.126), shade(WARM, 0.75 + 0.07 * (k % 3)), ch=0)
    box(planks, v3(0, 3.13, 0), (1.28, 0.035, 0.035), DARK)
    slope = math.atan2(0.68, 0.9)
    for sgn in (-1, 1):                                                   # split shingles, each its own tone and length
        d, nn = v3(0, -math.sin(slope), sgn * math.cos(slope)), v3(0, math.cos(slope), sgn * math.sin(slope))
        L = 1.2
        for row in range(7):
            x = -1.26
            while x < 1.24:
                w = min(rng.uniform(0.11, 0.21), 1.26 - x)
                s1 = L - row * 0.17 + rng.uniform(-0.02, 0.025)
                p = v3(x + w / 2, 3.15, 0) + d * (s1 - 0.14) + nn * (0.018 + rng.uniform(0, 0.006))
                box(planks, p, (w / 2 - 0.004, 0.011, 0.15), shade((0.95, 0.72, 0.56), rng.uniform(0.66, 1.0)), M=rot_x(sgn * (slope - 0.07)) if sgn > 0 else rot_x(-(slope - 0.07)), ch=0)
                x += w
        box(planks, v3(0, 3.2, sgn * 0.07), (1.3, 0.014, 0.09), shade((0.9, 0.7, 0.56), 0.7), M=rot_x(sgn * slope))
    # a clay jug and a ladle on the rim, a coil of rope on a peg
    lathe(solid, [(0.05, 0), (0.09, 0.06), (0.095, 0.13), (0.05, 0.2), (0.045, 0.24), (0.06, 0.26), (0.045, 0.25), (0.0, 0.12)], 14, hexc('#a8593a'), at=(-0.55, 0.913, 0.68), cols=[shade(hexc('#b8623e'), f) for f in (0.75, 0.95, 1.0, 1.05, 0.95, 1.1, 0.5, 0.3)])
    torus(solid, v3(-0.46, 1.08, 0.68), 0.045, 0.01, hexc('#a8593a'), 10, 5, M=rot_x(math.pi / 2))
    for k in range(4):
        torus(solid, v3(-1.1, 1.35 - 0.012 * k, 0), 0.13 + 0.006 * k, 0.011, shade(ROPE, 0.85 + 0.05 * k), 14, 4, M=rot_z(math.pi / 2))
    cylinder(planks, v3(-1.05, 1.47, 0), v3(-1.16, 1.49, 0), 0.014, 0.014, 6, WARM)
    out(emit, 'well', rock=rk, tri_planks=planks, solid=solid)

    planks, solid = MB(), MB()
    cylinder(planks, v3(-1.12, 0, 0), v3(1.14, 0, 0), 0.045, 0.045, 9, DARK)
    cylinder(planks, v3(-0.6, 0, 0), v3(0.6, 0, 0), 0.085, 0.085, 12, WARM)
    for s in (-1, 1):
        cylinder(planks, v3(s * 0.6, 0, 0), v3(s * 0.635, 0, 0), 0.14, 0.14, 12, shade(WARM, 0.8))
    for k in range(9):
        torus(solid, (-0.13 + 0.032 * k, 0, 0), 0.096, 0.016, shade(ROPE, 0.88 + 0.1 * (k % 2)), 12, 4, M=rot_z(math.pi / 2))
    beam(solid, v3(1.13, 0, 0), v3(1.22, 0, 0), 0.02, 0.02, IRON, ch=0)
    beam(solid, v3(1.22, 0.03, 0), v3(1.22, -0.3, 0), 0.018, 0.018, IRON, ch=0)
    cylinder(solid, v3(1.21, -0.28, 0), v3(1.42, -0.28, 0), 0.012, 0.012, 6, IRON)
    cylinder(planks, v3(1.25, -0.28, 0), v3(1.42, -0.28, 0), 0.026, 0.024, 9, WARM)
    out(emit, 'wellWindlass', tri_planks=planks, solid=solid)

    planks, solid = MB(), MB()
    m = 12
    for k in range(m):
        a = k * math.tau / m
        beam(planks, v3(math.cos(a) * 0.13, -0.44, math.sin(a) * 0.13), v3(math.cos(a) * 0.165, -0.17, math.sin(a) * 0.165), 0.042, 0.011, shade(WARM, 0.75 + 0.2 * ((k * 5) % 3) / 2), ch=0)
    lathe(planks, [(0.13, -0.42), (0.0, -0.42)], m, shade(WARM, 0.6))
    lathe(solid, [(0.152, -0.235), (0.0, -0.235)], m, hexc('#5fa9ae'), cols=[hexc('#3a868f'), hexc('#6fbcc0')])
    for y, r in ((-0.38, 0.147), (-0.22, 0.17)):
        torus(solid, (0, y, 0), r, 0.009, IRON, 16, 4)
    arc = [v3(0.17 * math.cos(math.pi * i / 8), -0.18 + 0.18 * math.sin(math.pi * i / 8), 0) for i in range(9)]
    tube(solid, arc, [0.008] * 9, 5, [IRON] * 9, [(0, 0)] * 9)
    out(emit, 'wellPail', tri_planks=planks, solid=solid)
    solid = MB()
    cylinder(solid, v3(0, 0, 0), v3(0, -1, 0), 0.011, 0.011, 6, ROPE, cap=False)
    out(emit, 'wellRope', solid=solid)


# ------------------------------------------------------------------ bell house
def bell_house(emit):
    """Bell house on a dressed plinth: lacquered posts, bracket sets, a tiled roof with upturned corners. `bellBody` and
    `bellLog` (unchanged places, see scenery_play.py) hang from its beam."""
    rk, planks, solid, tile, under, ridge = MB(), MB(), MB(), MB(), MB(), MB()
    rng = random.Random(4)
    lathe(rk, [(2.62, -1.2), (2.58, 0.1), (2.44, 0.14), (2.4, 0.36), (2.5, 0.4), (2.5, 0.49), (0.1, 0.49)], 4, GRANITE, cols=[shade(GRANITE, f) for f in (0.7, 0.92, 1.0, 0.9, 1.05, 1.08, 0.7)], M=rot_y(math.pi / 4))
    for i in range(5):                                                    # paving
        for j in range(5):
            box(rk, v3(-1.36 + 0.68 * i, 0.488, -1.36 + 0.68 * j), (0.333, 0.014, 0.333), shade(GRANITE, rng.uniform(0.86, 1.08)))
    for sz in (-1, 1):
        for k in range(6):
            box(rk, v3(0, 0.415 - 0.17 * k, sz * (1.92 + 0.3 * k)), (0.75, 0.085, 0.17), shade(GRANITE, 1.05 - 0.04 * (k % 3)))
        for sx in (-1, 1):
            for k in range(3):
                box(rk, v3(sx * 0.86, 0.26 - 0.34 * k, sz * (2.05 + 0.6 * k)), (0.1, 0.32, 0.34), shade(GRANITE, 0.92))
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * 1.33, sz * 0.95
            lathe(rk, [(0.21, 0.5), (0.22, 0.58), (0.17, 0.66), (0.14, 0.68)], 14, GRANITE, at=(x, 0, z))
            lathe(solid, [(0.115, 0.68), (0.12, 1.6), (0.1, 3.16)], 14, LACQUER, at=(x, 0, z), cols=[LACQUER_D, LACQUER, LACQUER])
            for y in (0.74, 3.0):
                lathe(solid, [(0.118, y - 0.03), (0.13, y - 0.02), (0.13, y + 0.02), (0.118, y + 0.03)], 14, GOLD, at=(x, 0, z))
            for (w, y) in ((0.16, 3.2), (0.25, 3.29), (0.34, 3.38)):            # bracket set
                box(solid, v3(x, y, z), (w, 0.034, 0.045), LACQUER if w != 0.25 else hexc('#2f7f6e'), ch=0)
                box(solid, v3(x, y, z), (0.045, 0.034, w), LACQUER if w != 0.25 else hexc('#2f7f6e'), ch=0)
        box(solid, v3(sx * 1.33, 3.08, 0), (0.05, 0.09, 1.1), LACQUER_D)
        box(solid, v3(sx * 1.33, 3.36, 0), (0.06, 0.06, 1.25), LACQUER_D)
    for sz in (-1, 1):
        box(solid, v3(0, 3.36, sz * 0.95), (1.7, 0.06, 0.06), LACQUER_D)
        box(solid, v3(0, 3.22, sz * 0.95), (1.24, 0.07, 0.045), LACQUER)
        for k in range(5):
            box(solid, v3((k - 2) * 0.44, 3.22, sz * 0.955), (0.12, 0.03, 0.046), GOLD if k % 2 == 0 else hexc('#2f7f6e'), ch=0)
        for sx in (-1, 1):                                                # carved corner pieces
            for k in range(4):
                box(solid, v3(sx * (1.2 - 0.09 * k), 3.12 - 0.02 - 0.05 * (3 - k) * 0.5, sz * 0.95), (0.05, 0.03 + 0.028 * (3 - k), 0.02), GOLD if k % 2 else LACQUER, ch=0)
    box(planks, v3(0, 3.33, 0), (1.5, 0.09, 0.1), shade(WARM, 0.8))
    for x in (-0.45, 1.25 - 0.3, 1.25 + 0.6 - 0.85):
        torus(solid, (x, 3.33, 0), 0.125, 0.018, IRON, 12, 5, M=rot_z(math.pi / 2))
    # lattice on the closed end
    x = -1.33
    for y in (0.98, 1.36):
        box(solid, v3(x, y, 0), (0.035, 0.03, 0.85), LACQUER, ch=0)
    for k in range(9):
        box(solid, v3(x, 1.0, -0.72 + 0.18 * k), (0.018, 0.36, 0.018), LACQUER_D, ch=0)
    box(solid, v3(x, 0.66, 0), (0.03, 0.03, 0.85), LACQUER, ch=0)
    # roof
    t, u, r = MB(), MB(), MB()
    Re, H, ye = 2.86, 1.25, 3.42
    hip = hex_roof(t, u, r, ye, Re, 0.22, H, 0.42, ribs=7, nu=16, nv=8, sides=4)
    M = np.diag([1.06, 1.0, 0.92]) @ rot_y(math.pi / 4)
    for a, b in ((tile, t), (under, u), (ridge, r)):
        a.merge(b, M=M)
    fy = ye + H
    lathe(solid, [(0.26, fy - 0.08), (0.3, fy + 0.02), (0.13, fy + 0.14), (0.2, fy + 0.27), (0.17, fy + 0.4), (0.06, fy + 0.5), (0.085, fy + 0.58), (0.0, fy + 0.76)], 14, GOLD, cols=[shade(TILE, 0.7), shade(TILE, 0.8), GOLD, GOLD, shade(GOLD, 1.08), GOLD, GOLD, shade(GOLD, 1.1)])
    for k in range(4):                                                    # small wind bells under the corners
        p = M @ hip(k, 0.03)
        cylinder(solid, p, p - UP * 0.16, 0.005, 0.005, 4, IRON)
        lathe(solid, [(0.055, -0.3), (0.045, -0.27), (0.03, -0.18), (0.0, -0.16)], 10, GOLD, at=p)
        box(solid, p - UP * 0.4, (0.03, 0.05, 0.003), RED, ch=0)
        cylinder(solid, p - UP * 0.26, p - UP * 0.36, 0.003, 0.003, 4, IRON)
    box(solid, v3(0, 3.02, 0.99), (0.42, 0.16, 0.02), hexc('#2a2622'))
    for (dx, dy, hx, hy) in ((0, 0.17, 0.46, 0.02), (0, -0.17, 0.46, 0.02), (0.44, 0, 0.02, 0.19), (-0.44, 0, 0.02, 0.19)):
        box(solid, v3(dx, 3.02 + dy, 0.99), (hx, hy, 0.03), GOLD, ch=0)
    out(emit, 'bellTower', rock=rk, tri_planks=planks, solid=solid)
    emit('bellTower', 'solid-tile', 0, tile, **HARD); emit('bellTower', 'solid-under', 0, under); emit('bellTower', 'solid-ridge', 0, ridge)


def build_market(emit):
    for name, kind in (('stallFruit', 'fruit'), ('stallFish', 'fish'), ('stallDrinks', 'drinks')):
        stall(emit, name, kind)
    grill(emit)
    well(emit)
    bell_house(emit)
