"""Things that carry light and mark places: the trail's lamp posts, the welcome gate, stone lanterns, the stone table with
its game board, cairns, the hot-air balloon, festoons and bunting. The sizes the game relies on are given with each piece."""
import math
import random

import numpy as np
from buildings import bundles
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, out
from scenery_camp import BRASS, BRASS_D
from scenery_props import bind
from scenery_stone import Stone, ellipsoid, lying
from scenery_tower import beam
from skit import DARK, FLAME, IRON, PAINT_WHITE, RED, ROPE, WARM, WHITE, WOOD, WOOD_DARK, YELLOW, lathe, post, rope, sheet, sphere, torus

STEEL = hexc('#3a3f42')
COPPER = hexc('#8a5a3a')
CREAM = hexc('#f1e6cc')
STONE_L = (0.8, 0.78, 0.73)
BULBS = [hexc('#ffd27a'), hexc('#ff8f6b'), hexc('#8fe0c8'), hexc('#ffe9a8'), hexc('#ff7fa8'), hexc('#9fd0ff')]


def scroll(mb, pts, r, col=STEEL, sides=6):
    """Wrought iron bar through the points, tapering to its end."""
    n = len(pts)
    tube(mb, [np.array(p, float) for p in pts], [r * (1 - 0.45 * i / (n - 1)) for i in range(n)], sides, [col] * n, [(0, 0)] * n)


def bend(pts, n=6):
    """The points joined by a smooth curve (Catmull-Rom), n steps to a stretch."""
    P = [np.array(p, float) for p in pts]
    P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
    out = []
    for a, b, c, d in zip(P, P[1:], P[2:], P[3:]):
        out += [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for t in (k / n for k in range(n))]
    return out + [P[-2]]


def pipe(mb, pts, r, col, sides=6, n=6):
    q = bend(pts, n)
    tube(mb, q, [r] * len(q), sides, [col] * len(q), [(0, 0)] * len(q))


def volute(c, r0, turns, a0, flip=1, n=18, tight=0.12):
    """A curl in the YZ plane round `c`, from radius r0 inwards."""
    return [c + v3(0, math.sin(a0 + flip * turns * math.tau * i / n) * r0 * (1 - (1 - tight) * i / n), math.cos(a0 + flip * turns * math.tau * i / n) * r0 * (1 - (1 - tight) * i / n)) for i in range(n + 1)]


def hung_lamp(solid, glow, c, s=1.0, drop=0.2):
    """Six-sided lantern with a flared roof; `c`: the middle of its light, 0.26 s high."""
    at = tuple(c)
    lathe(solid, [(0.13 * s, 0.13 * s), (0.155 * s, 0.128 * s), (0.15 * s, 0.142 * s), (0.09 * s, 0.185 * s), (0.055 * s, 0.215 * s), (0.05 * s, 0.24 * s), (0.062 * s, 0.245 * s), (0.02 * s, 0.275 * s), (0.001, 0.29 * s)], 6, COPPER, at=at,
          cols=[shade(COPPER, 0.5), COPPER, COPPER, shade(COPPER, 1.1), COPPER, COPPER, shade(COPPER, 1.2), COPPER, COPPER])
    lathe(solid, [(0.001, -0.215 * s), (0.02 * s, -0.2 * s), (0.012 * s, -0.18 * s), (0.05 * s, -0.165 * s), (0.105 * s, -0.15 * s), (0.11 * s, -0.13 * s), (0.08 * s, -0.128 * s)], 6, STEEL, at=at)
    for k in range(6):
        a = k * math.tau / 6
        lo, hi = c + v3(math.cos(a) * 0.1 * s, -0.135 * s, math.sin(a) * 0.1 * s), c + v3(math.cos(a) * 0.122 * s, 0.135 * s, math.sin(a) * 0.122 * s)
        cylinder(solid, lo, hi, 0.008 * s, 0.008 * s, 5, STEEL, cap=False)
        b = a + math.tau / 6
        m0, m1 = (c + v3(math.cos(q) * 0.116 * s, 0.075 * s, math.sin(q) * 0.116 * s) for q in (a, b))
        cylinder(solid, m0, m1, 0.005 * s, 0.005 * s, 4, STEEL, cap=False)
    lathe(glow, [(0.088 * s, -0.128 * s), (0.099 * s, -0.03 * s), (0.107 * s, 0.07 * s), (0.112 * s, 0.128 * s)], 6, hexc('#ffe2a0'), at=at, cols=[hexc('#ffb85a'), hexc('#fff0c0'), hexc('#ffe2a0'), hexc('#ffc060')])
    torus(solid, c + v3(0, 0.305 * s, 0), 0.02 * s, 0.005 * s, STEEL, 10, 5, M=rot_x(math.pi / 2))
    if drop > 0:
        cylinder(solid, c + v3(0, 0.32 * s, 0), c + v3(0, 0.32 * s + drop, 0), 0.005, 0.005, 5, STEEL)


def lamp_post(emit):
    """Turned timber post on a stone foot, with a wrought-iron bracket towards +Z; the light hangs at (0, 2.55, 0.6)."""
    planks, solid, glow, rk = MB(), MB(), MB(), MB()
    box(rk, v3(0, 0.05, 0), (0.17, 0.35, 0.17), STONE_L, top_col=shade(STONE_L, 1.05), ch=0.03)
    box(rk, v3(0, 0.43, 0), (0.135, 0.035, 0.135), shade(STONE_L, 0.95), ch=0.015)
    prof = [(0.105, 0.44), (0.105, 0.56), (0.085, 0.6), (0.092, 0.63), (0.085, 0.66), (0.073, 0.7), (0.068, 1.5), (0.063, 2.36), (0.078, 2.4), (0.078, 2.45), (0.062, 2.49), (0.06, 2.84), (0.075, 2.88), (0.075, 2.92), (0.052, 2.95)]
    lathe(planks, prof, 12, DARK, cols=[shade(DARK, 0.85 + 0.25 * ((i in (3, 8, 9, 12, 13)))) for i in range(len(prof))])
    lathe(solid, [(0.066, 2.93), (0.072, 2.96), (0.05, 3.0), (0.02, 3.03), (0.034, 3.06), (0.036, 3.09), (0.018, 3.14), (0.001, 3.19)], 12, COPPER)
    for y, r in ((0.8, 0.075), (2.3, 0.068)):
        lathe(solid, [(r, y - 0.02), (r + 0.006, y - 0.014), (r + 0.006, y + 0.014), (r, y + 0.02)], 12, STEEL)
    # bracket: a bar that rises and curls over, braced by an S-shaped scroll with a leaf
    bar = [v3(0, 2.62, 0.05), v3(0, 2.74, 0.12), v3(0, 2.92, 0.24), v3(0, 3.0, 0.4), v3(0, 2.98, 0.55), v3(0, 2.93, 0.6)]
    pipe(solid, bar, 0.016, STEEL, 6, 4)
    scroll(solid, volute(v3(0, 2.945, 0.665), 0.065, 1.25, math.pi, -1, 16), 0.012)
    scroll(solid, [v3(0, 2.7, 0.06), v3(0, 2.7, 0.2)] + volute(v3(0, 2.79, 0.24), 0.09, 1.3, -math.pi / 2 - 0.4, 1, 18), 0.012)
    scroll(solid, volute(v3(0, 2.555, 0.1), 0.05, 1.1, math.pi / 2, -1, 14), 0.01)
    box(solid, v3(0, 2.66, 0.066), (0.022, 0.11, 0.006), STEEL)
    hung_lamp(solid, glow, v3(0, 2.55, 0.6), 1.0, 0.06)
    emit('lampPost', 'rock', 0, rk, **HARD)
    out(emit, 'lampPost', tri_planks=planks, solid=solid, glow=glow)


# ------------------------------------------------------------------ welcome gate
def climber(leaf, rng, axis, r, y0, y1, turns, petals, n=95):
    """A flowering vine winding up a post: stem, leaves and bracts in threes."""
    pts = [axis + v3(math.cos(t * turns * math.tau) * (r + 0.015), y0 + (y1 - y0) * t, math.sin(t * turns * math.tau) * (r + 0.015)) for t in np.linspace(0, 1, 60)]
    tube(leaf, pts, [0.016 * (1 - 0.7 * i / 59) for i in range(60)], 5, [hexc('#5a4a32')] * 60, [(0, 0)] * 60)
    for k in range(n):
        t = rng.uniform(0.02, 1) ** 0.7
        c = pts[int(t * 59)]
        o = norm(c - axis * v3(1, 0, 1) - v3(0, c[1], 0) + v3(rng.gauss(0, 0.5), rng.gauss(0.1, 0.4), rng.gauss(0, 0.5)) * 0.6 * r)
        p = c + o * rng.uniform(0.02, 0.12)
        side = norm(np.cross(o, v3(rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))))
        up = norm(np.cross(side, o))
        if k % 5 < 2 and t > 0.25:                                        # bracts: three folded petals and a pale middle
            col = rng.choice(petals)
            for j in range(3):
                a = j * math.tau / 3 + rng.random()
                d = side * math.cos(a) + up * math.sin(a)
                q = np.cross(o, d)
                s = rng.uniform(0.045, 0.065)
                ids = [leaf.add(p + w, norm(o + d * 0.4), cc) for w, cc in ((o * 0.005, shade(col, 0.75)), (d * s * 0.6 + q * s * 0.5 + o * s * 0.5, col), (d * s * 1.15 + o * s * 0.75, shade(col, 1.12)), (d * s * 0.6 - q * s * 0.5 + o * s * 0.5, col))]
                leaf.quad(*ids); leaf.quad(*[leaf.add(leaf.v[i], -np.array(leaf.n[i]), leaf.c[i]) for i in ids[::-1]])
            sphere(leaf, p + o * 0.03, 0.009, CREAM, 5)
        else:
            s, g = rng.uniform(0.05, 0.085), shade(mix(hexc('#4f8a34'), hexc('#86b04a'), rng.random()), rng.uniform(0.8, 1.1))
            d = norm(side + up * rng.uniform(-0.6, 0.3)); q = norm(np.cross(o, d))
            tip, mid = p + d * s * 1.25 - UP * s * 0.25, p + d * s * 0.55 + o * s * 0.12
            ids = [leaf.add(w, norm(o + UP * 0.4), cc) for w, cc in ((p, shade(g, 0.8)), (mid + q * s * 0.42, g), (tip, shade(g, 1.1)), (mid - q * s * 0.42, g))]
            leaf.quad(*ids); leaf.quad(*[leaf.add(leaf.v[i], -np.array(leaf.n[i]), leaf.c[i]) for i in ids[::-1]])


def welcome_arch(emit):
    """Gateway with a thatched roof, 3.9 m between the posts. Hanging sign: 2.5 x 0.62 centred at y = 2.5, both faces at z = +-0.04."""
    planks, thatch, solid, glow, rk = MB(), MB(), MB(), MB(), MB()
    rng = random.Random(12)
    for sx in (-1, 1):
        x = sx * 2.1
        box(rk, v3(x, 0.02, 0), (0.33, 0.42, 0.33), STONE_L, ch=0.05)
        box(rk, v3(x, 0.47, 0), (0.27, 0.05, 0.27), shade(STONE_L, 1.03), ch=0.025)
        prof = [(0.2, 0.5), (0.2, 0.62), (0.165, 0.68), (0.18, 0.73), (0.165, 0.78), (0.155, 1.2), (0.15, 2.6), (0.17, 2.66), (0.17, 2.74), (0.15, 2.8), (0.145, 3.75)]
        lathe(planks, prof, 16, DARK, at=(x, 0, 0), cols=[shade(DARK, 1.15 if i in (3, 7, 8) else 1.0) for i in range(len(prof))])
        for y in (0.62, 0.73, 2.7):
            torus(solid, (x, y, 0), {0.62: 0.2, 0.73: 0.18, 2.7: 0.17}[y], 0.012, BRASS_D, 18, 5)
        bind(solid, v3(x, 3.3, 0), (0, 1, 0), 0.15, 8, 0.016)
        for s in (-1, 1):                                                 # curved braces
            pts = [v3(x - sx * 0.13 * (s > 0) + sx * 0.13 * (s < 0), 2.15, 0), v3(x - sx * s * 0.28, 2.55, 0), v3(x - sx * s * 0.62, 2.94, 0)]
            if s > 0:
                tube(planks, pts, [0.055, 0.05, 0.045], 8, [DARK] * 3, [(0, 0)] * 3)
        for z in (-0.24, 0.24):                                           # brackets that carry the roof
            beam(planks, v3(x, 3.12, z * 0.4), v3(x, 3.52, z * 2.1), 0.045, 0.05, WARM)
        beam(planks, v3(x, 3.52, -0.72), v3(x, 3.52, 0.72), 0.06, 0.055, WARM)
        hung_lamp(solid, glow, v3(sx * 2.72, 2.72, 0), 1.25, 0.26)
        climber(solid, rng, v3(x, 0, 0), 0.16, 0.35, 3.15, 2.6 * sx, [hexc('#d8327e'), hexc('#e85aa0'), hexc('#c42a6a')] if sx < 0 else [hexc('#f08a3a'), hexc('#f6b04a'), hexc('#e8693a')])
    for y, h, r in ((3.34, 3.0, 0.115), (3.0, 2.75, 0.085)):
        cylinder(planks, v3(-h, y, 0), v3(h, y, 0), r, r * 0.94, 14, WARM)
        for sx in (-1, 1):
            lathe(solid, [(r * 1.0, -0.03), (r * 1.08, -0.02), (r * 1.08, 0.03), (r * 0.6, 0.06), (0.001, 0.065)], 14, BRASS_D, at=(sx * h, y, 0), M=rot_z(-sx * math.pi / 2))
    for x in (-1.4, -0.7, 0, 0.7, 1.4):                                   # turned spindles between the two beams
        lathe(planks, [(0.03, 3.07), (0.045, 3.1), (0.03, 3.13), (0.05, 3.165), (0.03, 3.2), (0.03, 3.24)], 10, shade(WARM, 1.1), at=(x, 0, 0))
    # roof: rafters, purlins, straw laid bundle by bundle, a bound ridge
    pitch, top, half = math.radians(40), v3(0, 4.12, 0), 2.95
    run = 1.02
    for sgn in (1, -1):
        down, nrm = v3(0, -math.sin(pitch), sgn * math.cos(pitch)), v3(0, math.cos(pitch), sgn * math.sin(pitch))
        for i in range(8):
            a = top + v3(-2.7 + 5.4 * i / 7, 0, 0) - nrm * 0.06
            cylinder(planks, a, a + down * (run - 0.08), 0.034, 0.03, 7, WARM)
        for f in (0.35, 0.86):
            c = top + down * run * f - nrm * 0.12
            cylinder(planks, c - v3(2.82, 0, 0), c + v3(2.82, 0, 0), 0.034, 0.034, 7, DARK)
        bundles(thatch, rng, top, v3(1, 0, 0), down, nrm, run, 4, lambda s: half, thick=0.11)
    pts = [top + v3(-half - 0.06 + (2 * half + 0.12) * i / 16, 0.05 + 0.012 * math.sin(i * 2.3), 0) for i in range(17)]
    tube(thatch, pts, [0.125 + 0.012 * (i % 2) for i in range(17)], 12, [shade(WHITE, 0.82 + 0.06 * (i % 2)) for i in range(17)], [(0, 0)] * 17)
    for i in range(7):
        bind(solid, top + v3(-2.7 + 0.9 * i, 0.05, 0), (1, 0, 0), 0.13, 3, 0.012)
    for sx in (-1, 1):                                                    # crossed ridge ends
        for s in (-1, 1):
            beam(planks, top + v3(sx * (half - 0.1), -0.25, -s * 0.3), top + v3(sx * (half + 0.02), 0.36, s * 0.24), 0.03, 0.045, DARK)
    # the sign in its frame, on chains
    box(planks, v3(0, 2.5, 0), (1.28, 0.33, 0.026), WARM)
    for sy in (-1, 1):
        box(planks, v3(0, 2.5 + sy * 0.355, 0), (1.35, 0.035, 0.05), DARK)
    for sx in (-1, 1):
        box(planks, v3(sx * 1.315, 2.5, 0), (0.035, 0.32, 0.05), DARK)
        for sy in (-1, 1):
            for z in (-0.055, 0.055):
                lathe(solid, [(0.001, 0.0), (0.02, 0.004), (0.026, 0.0)], 10, BRASS, at=(sx * 1.315, 2.5 + sy * 0.355, z), M=rot_x(math.copysign(math.pi / 2, z)))
        for i in range(4):
            torus(solid, (sx * 1.05, 2.9 + 0.032 * (i - 0.6), 0), 0.02, 0.0055, STEEL, 10, 5, M=rot_y(math.pi / 2 * (i % 2)) @ rot_x(math.pi / 2))
    emit('welcomeArch', 'rock', 0, rk, **HARD)
    out(emit, 'welcomeArch', tri_planks=planks, tri_thatch=thatch, solid=solid, glow=glow)


# ------------------------------------------------------------------ stone lantern, stone table, cairns
def stone_lantern(emit):
    """Six-sided garden lantern, 2.04 m, with an upswept roof; the light sits at 1.3 m."""
    rk, glow = MB(), MB()
    S = STONE_L
    lathe(rk, [(0.4, -0.3), (0.4, 0.06), (0.375, 0.085), (0.36, 0.09)], 6, S, cols=[shade(S, 0.7), shade(S, 0.9), S, S])
    for ring, (r, y, h, n, w) in enumerate(((0.27, 0.09, 0.1, 12, 0.088), (0.22, 0.15, 0.09, 12, 0.07))):        # lotus petals round the foot
        for k in range(n):
            a = (k + 0.5 * ring) * math.tau / n
            sphere(rk, v3(math.cos(a) * r, y, math.sin(a) * r), w, shade(S, 0.92 + 0.06 * (k % 2)), 8, squash=(1.0, h / w * 0.62, 1.0))
    prof = [(0.15, 0.16), (0.125, 0.22), (0.112, 0.28), (0.108, 0.55), (0.125, 0.575), (0.145, 0.62), (0.145, 0.65), (0.125, 0.695), (0.108, 0.72), (0.108, 0.9), (0.13, 0.96), (0.17, 1.0)]
    lathe(rk, prof, 18, S, cols=[shade(S, 0.82 + 0.02 * i) for i in range(12)])
    for k in range(12):
        a = k * math.tau / 12
        sphere(rk, v3(math.cos(a) * 0.215, 1.03, math.sin(a) * 0.215), 0.07, shade(S, 0.94), 8, squash=(1, 0.75, 1))
    lathe(rk, [(0.2, 1.05), (0.33, 1.075), (0.34, 1.085), (0.34, 1.135), (0.33, 1.145), (0.001, 1.15)], 6, S, cols=[shade(S, 0.7), shade(S, 0.85), S, S, shade(S, 1.05), S])
    for k in range(6):                                                    # light box: corner posts, a sill and a head with a round window between
        a, b = k * math.tau / 6, (k + 1) * math.tau / 6
        p, q = v3(math.cos(a) * 0.21, 0, math.sin(a) * 0.21), v3(math.cos(b) * 0.21, 0, math.sin(b) * 0.21)
        post(rk, p[0], p[2], 1.14, 1.47, 0.032, S, 8, 0.032)
        m, along = (p + q) / 2, norm(q - p)
        ang = math.atan2(-along[2], along[0])
        for y in (1.165, 1.445):
            box(rk, m + UP * y, (0.1, 0.022, 0.022), shade(S, 0.96), M=rot_y(ang), ch=0.005)
        if k % 2:                                                         # every other side: a lattice
            for s in (-0.033, 0.033):
                box(rk, m + UP * 1.305 + along * s, (0.008, 0.125, 0.01), S, M=rot_y(ang), ch=0)
            for y in (1.26, 1.35):
                box(rk, m + UP * y, (0.085, 0.008, 0.01), S, M=rot_y(ang), ch=0)
    lathe(glow, [(0.13, 1.16), (0.16, 1.3), (0.13, 1.45)], 12, hexc('#ffd98a'), cols=[hexc('#ffb347'), hexc('#ffe9a8'), hexc('#ffb347')])

    def roof(u, v, under):                                                # hips swept up at the corners
        a = u * math.tau
        k = abs(((u * 6) % 1.0) - 0.5) * 2                               # 1 at a corner, 0 in the middle of a side
        flat = math.cos(math.pi / 6) / math.cos((((u * 6) % 1.0) - 0.5) * math.pi / 3)
        r = 0.47 * flat * v + 0.05 * (1 - v)
        y = 1.8 - 0.27 * v ** 0.62 + 0.075 * k ** 4 * v ** 4
        if under:
            y = min(y - 0.045, 1.8) - 0.02 * (1 - v)
            y = 1.47 + (1.8 - 0.27 + 0.075 * k ** 4 - 0.045 - 1.47) * v ** 2
        return v3(math.cos(a) * r, y, math.sin(a) * r)
    sheet(rk, lambda u, v: roof(u, v, False), 48, 10, lambda u, v: shade(S, 0.9 + 0.12 * (1 - v) + 0.06 * (abs(((u * 6) % 1.0) - 0.5) > 0.44)), flip=True)
    sheet(rk, lambda u, v: roof(u, v, True), 48, 4, shade(S, 0.78))
    sheet(rk, lambda u, v: roof(u, 1.0, True) * (1 - v) + roof(u, 1.0, False) * v, 48, 1, shade(S, 0.95), flip=False)
    lathe(rk, [(0.06, 1.78), (0.1, 1.8), (0.105, 1.83), (0.07, 1.85), (0.055, 1.865), (0.085, 1.9), (0.092, 1.94), (0.07, 1.985), (0.03, 2.02), (0.001, 2.05)], 16, S)
    emit('stoneLantern', 'rock', 0, rk, **HARD); emit('stoneLantern', 'glow', 0, glow)


def stone_table(emit):
    """Round stone table (top at y = 0.76) with a game board cut into it, two bowls of stones, and four drum stools at radius 0.98.
    Board: 15 lines each way, 0.05 m apart, the middle on the axis, turned by 45 degrees; bowls at x = +-0.485 of the board, black at -x. See src/game/play/Gomoku.ts."""
    rk, solid = MB(), MB()
    S = STONE_L
    prof = [(0.38, -0.2), (0.38, 0.05), (0.36, 0.07), (0.32, 0.08), (0.27, 0.12), (0.2, 0.2), (0.165, 0.3), (0.165, 0.42), (0.21, 0.53), (0.3, 0.6), (0.42, 0.635), (0.58, 0.65), (0.6, 0.665), (0.605, 0.69), (0.605, 0.725), (0.6, 0.75), (0.585, 0.76), (0.001, 0.76)]
    lathe(rk, prof, 44, S, cols=[shade(S, f) for f in (0.7, 0.85, 0.92, 0.9, 0.85, 0.85, 0.88, 0.88, 0.84, 0.76, 0.7, 0.75, 0.95, 1.0, 1.0, 1.04, 1.06, 1.05)])
    torus(rk, (0, 0.707, 0), 0.606, 0.008, shade(S, 0.9), 44, 5)
    for k in range(8):                                                    # the foot is ribbed like a melon
        a = k * math.tau / 8
        tube(rk, [v3(math.cos(a) * r, y, math.sin(a) * r) for r, y in ((0.3, 0.1), (0.19, 0.22), (0.165, 0.36), (0.2, 0.5), (0.31, 0.605))], [0.03, 0.028, 0.025, 0.028, 0.02], 7, [shade(S, 0.95)] * 5, [(0, 0)] * 5)
    INK, h = (0.2, 0.19, 0.18), 0.35
    top, inlay = MB(), MB()                                                # they lie turned by 45 degrees: a side of the board to each stool
    box(top, v3(0, 0.7595, 0), (h + 0.035, 0.0035, h + 0.035), shade(S, 1.0), top_col=(1.0, 0.86, 0.62), ch=0)
    for i in range(15):
        t = -h + 0.05 * i
        w = 0.0022 if i in (0, 14) else 0.0012
        box(inlay, v3(t, 0.7634, 0), (w, 0.0006, h + 0.002), INK, ch=0); box(inlay, v3(0, 0.7634, t), (h + 0.002, 0.0006, w), INK, ch=0)
    for x, z in ((0, 0), (-0.2, -0.2), (0.2, -0.2), (-0.2, 0.2), (0.2, 0.2)):
        lathe(inlay, [(0.006, 0.7636), (0.006, 0.7644), (0.001, 0.7646)], 10, INK, at=(x, 0, z))
    rng = random.Random(5)
    for sx, wood, bead in ((-1, hexc('#6b4430'), hexc('#2c2f35')), (1, hexc('#6b4430'), hexc('#fdf3dd'))):
        at = (sx * 0.485, 0.76, 0)
        lathe(inlay, [(0.04, 0.0), (0.062, 0.012), (0.072, 0.035), (0.066, 0.056), (0.058, 0.057), (0.06, 0.036), (0.001, 0.03)], 20, wood, at=at, cols=[shade(wood, 0.7), wood, shade(wood, 1.2), shade(wood, 1.3), wood, shade(wood, 0.6), shade(wood, 0.5)])
        for q in range(22):
            a, r = q * 2.4, 0.045 * math.sqrt((q + 0.5) / 22)
            sphere(inlay, v3(at[0] + math.cos(a) * r, 0.76 + 0.046 + 0.012 * (1 - r / 0.044) + rng.uniform(-0.004, 0.004), math.sin(a) * r), 0.0165, bead, 12, squash=(1, 0.46, 1))
    rk.merge(top, M=rot_y(math.pi / 4)); solid.merge(inlay, M=rot_y(math.pi / 4))
    for k in range(4):                                                    # drum stools: a studded band at top and bottom, a ring on two sides
        a = k * math.tau / 4 + math.pi / 4
        at = v3(math.cos(a) * 0.98, 0, math.sin(a) * 0.98)
        pr = [(0.185, -0.2), (0.185, 0.03), (0.2, 0.05), (0.205, 0.1), (0.225, 0.16), (0.236, 0.22), (0.236, 0.27), (0.225, 0.33), (0.205, 0.38), (0.2, 0.42), (0.185, 0.435), (0.165, 0.44), (0.001, 0.442)]
        lathe(rk, pr, 28, S, at=tuple(at), cols=[shade(S, f) for f in (0.7, 0.82, 0.9, 0.92, 0.95, 0.98, 0.98, 0.96, 0.95, 1.0, 1.04, 1.06, 1.04)])
        for y, r in ((0.075, 0.203), (0.392, 0.205)):
            for j in range(18):
                b = j * math.tau / 18
                sphere(rk, at + v3(math.cos(b) * r, y, math.sin(b) * r), 0.012, shade(S, 1.05), 5)
        for y, r in ((0.1, 0.207), (0.365, 0.212)):
            torus(rk, at + UP * y, r, 0.006, shade(S, 0.82), 28, 4)
        for s in (-1, 1):
            d = v3(math.cos(a + s * math.pi / 2), 0, math.sin(a + s * math.pi / 2))
            sphere(rk, at + UP * 0.285 + d * 0.236, 0.022, shade(S, 0.95), 7)
            torus(rk, at + UP * 0.25 + d * 0.25, 0.036, 0.008, shade(S, 0.9), 14, 5, M=rot_y(-a - s * math.pi / 2 + math.pi / 2) @ rot_x(math.pi / 2))
    emit('stoneTable', 'rock', 0, rk, **HARD); emit('stoneTable', 'solid', 0, solid, **HARD)
    for name, col in (('goBlack', hexc('#1d1f23')), ('goWhite', hexc('#fdf3dd'))):                 # one playing piece, lying on y = 0
        mb = MB()
        lathe(mb, [(0.001, 0.0), (0.014, 0.0012), (0.0205, 0.004), (0.0215, 0.006), (0.0195, 0.0085), (0.012, 0.0113), (0.005, 0.0123), (0.0, 0.0125)], 20, col, cols=[shade(col, 0.6), shade(col, 0.7), shade(col, 0.85), col, shade(col, 1.05), shade(col, 1.1), shade(col, 1.12), shade(col, 1.12)])
        emit(name, 'solid', 0, mb)
    mark = MB()                                                           # the ring that lies on the last piece, on the aimed-at point and on a row of five
    torus(mark, (0, 0.0008, 0), 0.0125, 0.0016, hexc('#ff8a3c'), 24, 6)
    emit('goMark', 'glow', 0, mark)


def cairns(emit):
    """Stacks of flat, water-worn stones."""
    for name, n, r0, seed in (('cairnA', 7, 0.42, 3), ('cairnB', 5, 0.3, 11)):
        rng = random.Random(seed)
        mb, y = MB(), -0.06
        for i in range(n):
            r = r0 * (1 - 0.72 * (i / n) ** 1.1) * rng.uniform(0.92, 1.08)
            size = (r, r * rng.uniform(0.3, 0.42), r * rng.uniform(0.74, 0.95))
            tone = rng.uniform(0.75, 1.05)
            tint = mix(mix((0.8, 0.77, 0.71), (0.7, 0.62, 0.52), rng.random() * 0.7), (0.6, 0.65, 0.68), rng.random() * 0.5)
            st = Stone(lambda p, size=size: ellipsoid(p, (0, 0, 0), size), seed * 7 + i, rough=0.13 * r, chip=0.022 * r, scale=1.5 / r)
            m = lying(st, size, 26, 15)
            m.c = [tuple(min(1.0, a * b / 0.77 * tone) for a, b in zip(c, tint)) for c in m.c]
            mb.merge(m, M=rot_y(rng.uniform(0, 6)) @ rot_z(rng.uniform(-0.07, 0.07)), t=v3(rng.uniform(-0.05, 0.05) * r0 * (i > 0), y + size[1] * 0.86, rng.uniform(-0.05, 0.05) * r0 * (i > 0)))
            y += size[1] * 1.72
        emit(name, 'rock', 0, mb, custom_normals=False, sharp_angle=60)


# ------------------------------------------------------------------ hot-air balloon
def balloon(emit):
    """Hot-air balloon. `balloon`: basket floor at y = 0.12 (1.5 m square inside, rim at 1.15), burner at 2.3,
    envelope from 3.4 to 16.6 m, widest (r = 5.6) at 11.4. Coloured panels are `paint`, the others cream.
    `balloonFlame` is the burner's flame (shown while it climbs). `balloonPad`: the round launch deck (top at y = 0.25)."""
    paint, cream, solid, wick, glow = MB(), MB(), MB(), MB(), MB()
    R, y0, y1 = 5.6, 3.4, 16.6

    def prof(v):                                                              # radius and height along a gore, mouth to crown
        a = v * math.pi
        r = R * math.sin(a) ** 0.9 * (0.62 + 0.38 * v) if 0 < v < 1 else 0.0
        r = max(r, 0.78 * (1 - v) ** 6)
        return r, (1 - math.cos(a * 0.94 + 0.19)) / (1 - math.cos(math.pi * 0.94 + 0.19) + 1e-9)
    e0, e1 = prof(0.0)[1], prof(1.0)[1]
    gores = 16

    def at(j, u, v, puff=0.045):
        r, e = prof(v)
        a = (j + u) * math.tau / gores
        # each gore bellies out between its seams, and a little between the tapes that run round it
        b = 1 + puff * math.sin(math.pi * u) ** 0.8 * math.sin(math.pi * v) + 0.004 * abs(math.sin(v * math.pi * 22)) * math.sin(math.pi * v)
        return v3(math.cos(a) * r * b, y0 + (e - e0) / (e1 - e0) * (y1 - y0), math.sin(a) * r * b)
    # broad stripes, with three rows of chequers round the shoulder
    rows = [(0.0, 0.40, 18), (0.40, 0.465, 3), (0.465, 0.53, 3), (0.53, 0.595, 3), (0.595, 1.0, 18)]
    for j in range(gores):
        for k, (a, b, nv) in enumerate(rows):
            for h in range(2 if 0 < k < 4 else 1):                         # the chequers are half a gore wide
                n = 2 if 0 < k < 4 else 1
                col = ((2 * j + h + k) % 2 == 0) if n == 2 else j % 2 == 0
                tone = PAINT_WHITE if col else CREAM
                sheet(paint if col else cream, lambda u, v, j=j, a=a, b=b, h=h, n=n: at(j, (h + u) / n, a + (b - a) * v), 4 if n == 2 else 7, nv,
                      lambda u, v, tone=tone, a=a, b=b: shade(tone, 0.9 + 0.1 * (0.5 + 0.5 * math.cos((a + (b - a) * v) * math.pi * 44))))
        # load tape along the seam, and the bands above and below the chequers
        line = [at(j, 0, v) * v3(1.002, 1, 1.002) for v in np.linspace(0.005, 0.985, 44)]
        tube(solid, line, [0.022] * 44, 4, [hexc('#c8a24a')] * 44, [(0, 0)] * 44, cap=False, squash=[(1, 0.5)] * 44)
        for v in (0.40, 0.595):
            tube(solid, [at(j, u, v) * v3(1.003, 1, 1.003) for u in np.linspace(0, 1, 8)], [0.045] * 8, 5, [hexc('#c8a24a')] * 8, [(0, 0)] * 8, cap=False)
    torus(solid, (0, y0 + 0.02, 0), 0.79, 0.025, hexc('#c8a24a'), 32, 6)
    sheet(solid, lambda u, v: v3(math.cos(u * math.tau) * (0.8 + 0.1 * v), y0 - 0.42 * v + 0.03 * math.sin(u * math.tau * 8) * v, math.sin(u * math.tau) * (0.8 + 0.1 * v)), 64, 4, lambda u, v: RED if int(u * 16) % 2 else CREAM)   # the scoop
    sheet(solid, lambda u, v: v3(math.cos(u * math.tau) * (0.79 + 0.1 * v), y0 - 0.42 * v + 0.03 * math.sin(u * math.tau * 8) * v, math.sin(u * math.tau) * (0.79 + 0.1 * v)), 64, 4, shade(RED, 0.5), flip=True)
    lathe(solid, [(0.62, y1 - 0.2), (0.5, y1 - 0.1), (0.3, y1), (0.08, y1 + 0.06), (0.06, y1 + 0.16), (0.09, y1 + 0.2), (0.001, y1 + 0.26)], 24, hexc('#c8a24a'))

    # basket: stakes and weavers, a padded leather rim with hand loops, on runners
    c45 = math.cos(math.pi / 4)
    side = lambda y: (1.0 + 0.13 * (y - 0.1) / 1.05) * c45
    lathe(wick, [(0.97, 0.1), (1.07, 0.6), (1.1, 1.13)], 4, WHITE, cols=[shade(WHITE, 0.5), shade(WHITE, 0.55), shade(WHITE, 0.6)], M=rot_y(math.pi / 4))
    lathe(wick, [(1.07, 1.15), (0.98, 0.6), (0.9, 0.14), (0.0, 0.12)], 4, shade(WHITE, 0.6), cols=[shade(WHITE, 0.8), shade(WHITE, 0.6), shade(WHITE, 0.5), shade(WHITE, 0.62)], M=rot_y(math.pi / 4))
    rim = 1.13 * c45
    LEATHER = hexc('#7a4a34')
    for k in range(4):
        M = rot_y(k * math.pi / 2)
        n = 15
        for i in range(n):
            t = -1 + 2 * (i + 0.5) / n
            cylinder(wick, M @ v3(t * side(0.12), 0.12, side(0.12)), M @ v3(t * side(1.12), 1.12, side(1.12)), 0.014, 0.014, 5, shade(WHITE, 0.72), cap=False)
        for q in range(21):
            y = 0.14 + 0.96 * (q + 0.5) / 21
            pts = [M @ v3(t * (side(y) + 0.012), y, side(y) + 0.02 * math.cos((t + 1) / 2 * n * math.pi + q * math.pi)) for t in np.linspace(-1, 1, n + 1)]
            tube(wick, pts, [0.021] * len(pts), 4, [shade(WHITE, 0.86 + 0.16 * ((q * 5) % 3) / 2)] * len(pts), [(0, 0)] * len(pts), cap=False)
        tube(solid, [M @ v3(x, 1.17, rim + 0.01) for x in np.linspace(-rim - 0.03, rim + 0.03, 9)], [0.052, 0.058, 0.055, 0.058, 0.055, 0.058, 0.055, 0.058, 0.052], 10, [shade(LEATHER, 0.95 + 0.08 * (i % 2)) for i in range(9)], [(0, 0)] * 9)
        for x in (-0.42, 0.42):                                               # hand loops of rope
            pipe(solid, [M @ v3(x - 0.1, 0.98, rim), M @ v3(x - 0.07, 0.9, rim + 0.05), M @ v3(x + 0.07, 0.9, rim + 0.05), M @ v3(x + 0.1, 0.98, rim)], 0.013, ROPE, 5, 3)
        corner = M @ v3(rim, 0, rim)
        cylinder(solid, M @ v3(rim * 0.98, 0.1, rim * 0.98), M @ v3(rim * 0.98, 1.2, rim * 0.98), 0.036, 0.036, 9, LEATHER)
        cylinder(solid, M @ v3(rim, 1.12, rim), M @ v3(0.5, 2.35, 0.5), 0.028, 0.024, 9, hexc('#d8d2c4'))
        for y in (1.45, 1.8, 2.15):                                           # the padded uprights are laced
            f = (y - 1.12) / 1.23
            torus(solid, M @ v3(rim + (0.5 - rim) * f, y, rim + (0.5 - rim) * f), 0.03, 0.007, LEATHER, 10, 4)
        rope(solid, M @ v3(0.5, 2.35, 0.5), M @ v3(0.56, y0 + 0.02, 0.56), 0.0, 0.013, 2, 6)
        rope(solid, M @ v3(0.5, 2.35, 0.5), M @ v3(0.79, y0 + 0.02, 0.0), 0.0, 0.01, 2, 6)
        rope(solid, M @ v3(0.5, 2.35, 0.5), M @ v3(0.0, y0 + 0.02, 0.79), 0.0, 0.01, 2, 6)
        cylinder(solid, M @ v3(-0.5, 2.35, 0.5), M @ v3(0.5, 2.35, 0.5), 0.022, 0.022, 9, hexc('#aab0b4'))
        # a sandbag over the side, tied at the neck
        SACK = hexc('#cdbb90')
        lathe(solid, [(0.001, 0.52), (0.09, 0.535), (0.135, 0.6), (0.145, 0.7), (0.12, 0.8), (0.05, 0.86), (0.042, 0.875), (0.065, 0.91), (0.05, 0.915), (0.001, 0.9)], 14, SACK, at=tuple(M @ v3(0.15, 0, rim + 0.19)), cols=[shade(SACK, f) for f in (0.7, 0.8, 0.9, 1, 1, 0.95, 0.7, 1.05, 0.8, 0.6)])
        torus(solid, M @ v3(0.15, 0.87, rim + 0.19), 0.047, 0.009, ROPE, 12, 5)
        rope(solid, M @ v3(0.15, 0.88, rim + 0.18), M @ v3(0.15, 1.2, rim + 0.05), 0, 0.009, 3, 5)
    for sx in (-1, 1):
        box(solid, v3(sx * 0.55, 0.05, 0), (0.05, 0.05, 0.95), WOOD_DARK)
    STEEL_L = hexc('#a9afb4')
    for sx in (-1, 1):                                                        # twin burners with their coils
        lathe(solid, [(0.05, 2.28), (0.11, 2.32), (0.13, 2.4), (0.135, 2.62), (0.125, 2.67), (0.115, 2.66), (0.12, 2.42)], 20, STEEL_L, at=(sx * 0.2, 0, 0), cols=[IRON, STEEL_L, STEEL_L, shade(STEEL_L, 1.1), STEEL_L, shade(STEEL_L, 0.4), shade(STEEL_L, 0.3)])
        for q in range(5):
            torus(solid, (sx * 0.2, 2.42 + 0.05 * q, 0), 0.142, 0.011, hexc('#b87a4a'), 20, 6)
        cylinder(solid, v3(sx * 0.2, 2.35, -0.5), v3(sx * 0.2, 2.35, 0.5), 0.018, 0.018, 8, IRON)
        pipe(solid, [v3(sx * 0.2, 2.3, 0.08), v3(sx * 0.3, 2.1, 0.3), v3(sx * 0.5, 1.7, 0.55), v3(sx * 0.6, 1.1, 0.62), v3(sx * 0.6, 0.85, 0.62)], 0.012, hexc('#23262a'))
        lathe(solid, [(0.13, 0.14), (0.14, 0.16), (0.14, 0.68), (0.12, 0.75), (0.05, 0.79), (0.035, 0.84), (0.05, 0.85), (0.05, 0.87), (0.001, 0.88)], 18, hexc('#b5483b'), at=(sx * 0.56, 0, 0.56 if sx > 0 else -0.56),
              cols=[hexc('#7a2c22'), hexc('#b5483b'), hexc('#b5483b'), hexc('#c65a4a'), hexc('#b5483b'), BRASS, BRASS, BRASS, BRASS])      # gas bottles
        lathe(glow, [(0.1, 2.66), (0.17, 2.85), (0.2, 3.05), (0.16, 3.45), (0.09, 3.9), (0.02, 4.4)], 14, FLAME, at=(sx * 0.2, 0, 0), cols=[hexc('#7fb8ff'), hexc('#ffe9a0'), hexc('#ffd66b'), hexc('#ffb347'), hexc('#ff8a2a'), hexc('#ff6a1a')], cap=True)
    box(solid, v3(0.0, 1.05, -0.68), (0.11, 0.075, 0.02), hexc('#2a2f33'))                         # the instruments
    for x in (-0.05, 0.05):
        lathe(solid, [(0.04, 0.0), (0.042, 0.008), (0.034, 0.01), (0.001, 0.009)], 16, BRASS, at=(x, 1.05, -0.66), M=rot_x(math.pi / 2), cols=[BRASS, BRASS, CREAM, CREAM])
    emit('balloon', 'paint', 0, paint)
    emit('balloon', 'solid-b', 0, cream)
    emit('balloon', 'solid', 0, solid, **HARD)
    emit('balloon', 'tri-bamboo', 0, wick, **HARD)
    emit('balloonFlame', 'glow', 0, glow)
    launch_deck(emit)


def launch_deck(emit):
    """`balloonPad`: round plank deck, r = 3.3, top at y = 0.25, a painted ring in the middle, four mooring posts and a step at +Z."""
    planks, solid = MB(), MB()
    n, r = 23, 3.26
    for k in range(n):
        x = -r + 2 * r * (k + 0.5) / n
        hw = math.sqrt(max(0.05, r * r - max(abs(x) - r / n, 0) ** 2)) - 0.03
        cut = 0.35 * math.sin(k * 2.7)
        for a, b in ((-hw, cut), (cut, hw)):
            box(planks, v3(x, 0.225, (a + b) / 2), (r / n - 0.006, 0.025, (b - a) / 2 - 0.004), shade(WARM, 0.88 + 0.16 * ((k * 7 + (a < cut)) % 5) / 4))
    lathe(planks, [(3.2, -0.6), (3.2, 0.2)], 40, DARK)
    for k in range(40):                                                       # upright boards round the edge
        a = (k + 0.5) * math.tau / 40
        box(planks, v3(math.cos(a) * 3.24, 0.0, math.sin(a) * 3.24), (0.03, 0.2, 0.235), shade(WARM, 0.72 + 0.1 * (k % 3) / 2), M=rot_y(-a))
    for r0, r1, c in ((1.55, 1.68, CREAM), (1.75, 1.8, RED)):
        ids = [[solid.add(v3(math.cos(a) * q, 0.2525, math.sin(a) * q), UP, c) for a in np.linspace(0, math.tau, 65)] for q in (r0, r1)]
        for i in range(64):
            solid.quad(ids[0][i], ids[0][i + 1], ids[1][i + 1], ids[1][i])
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        p = v3(math.cos(a) * 2.75, 0, math.sin(a) * 2.75)
        lathe(planks, [(0.085, 0.2), (0.085, 0.3), (0.07, 0.33), (0.065, 0.62), (0.08, 0.66), (0.08, 0.72), (0.05, 0.77), (0.001, 0.78)], 14, DARK, at=tuple(p))
        torus(solid, p + UP * 0.5, 0.075, 0.012, IRON, 16, 6)
        for q in range(4):                                                    # a coiled mooring line
            torus(solid, p * 0.905 + UP * (0.27 + 0.02 * q), 0.17 - 0.014 * (q % 2), 0.017, shade(ROPE, 0.9 + 0.1 * (q % 2)), 22, 6)
        rope(solid, p * 0.955 + UP * 0.33, p + UP * 0.5 - norm(p) * 0.08, 0.02, 0.014, 5, 6)
    for k in range(2):
        box(planks, v3(0, 0.15 - 0.11 * k, 3.42 + 0.26 * k), (0.8, 0.025, 0.15), shade(WARM, 1.0), top_col=WHITE)
    for sx in (-1, 1):
        box(planks, v3(sx * 0.7, -0.05, 3.5), (0.04, 0.16, 0.24), DARK)
    out(emit, 'balloonPad', tri_planks=planks, solid=solid)


# ------------------------------------------------------------------ strings of lamps and flags
def poles(planks, solid, h):
    for sx in (-1, 1):
        lathe(planks, [(0.075, -0.6), (0.072, 0.1), (0.055, h - 0.05), (0.066, h - 0.03), (0.066, h + 0.02), (0.04, h + 0.04)], 10, DARK, at=(sx * 4.5, 0, 0))
        lathe(solid, [(0.03, h + 0.03), (0.05, h + 0.07), (0.045, h + 0.11), (0.001, h + 0.14)], 10, BRASS, at=(sx * 4.5, 0, 0))
        bind(solid, v3(sx * 4.5, h - 0.12, 0), (0, 1, 0), 0.056, 4, 0.009)
        for k in range(5):
            a = k * math.tau / 5 + sx
            sphere(solid, v3(sx * 4.5 + math.cos(a) * 0.12, 0.0, math.sin(a) * 0.12), 0.075, shade((0.7, 0.68, 0.64), 0.8 + 0.05 * k), 7, squash=(1.1, 0.8, 0.9))


def festoon(emit):
    """A string of coloured lamps between two posts 9 m apart (along X), 3.5 m high. Lights up at night."""
    planks, solid, glow = MB(), MB(), MB()
    poles(planks, solid, 3.6)
    WIRE = hexc('#2a2622')
    rope(solid, v3(-4.5, 3.5, 0), v3(4.5, 3.5, 0), 0.55, 0.0075, 26, 5, col=WIRE)
    n = 13
    for i in range(n):
        t = (i + 0.5) / n
        p = v3(-4.5 + 9 * t, 3.5 - 0.55 * 4 * t * (1 - t), 0)
        lathe(solid, [(0.007, 0.005), (0.018, -0.005), (0.022, -0.05), (0.024, -0.072), (0.02, -0.075)], 10, WIRE, at=tuple(p))
        lathe(solid, [(0.024, -0.058), (0.06, -0.082), (0.062, -0.086), (0.024, -0.066)], 12, BRASS_D, at=tuple(p))      # little tin shade
        c = BULBS[i % len(BULBS)]
        lathe(glow, [(0.02, -0.07), (0.035, -0.09), (0.058, -0.125), (0.06, -0.15), (0.045, -0.185), (0.018, -0.203), (0.001, -0.206)][::-1], 12, c, at=tuple(p))
    out(emit, 'festoon', tri_planks=planks, solid=solid, glow=glow)


def build_finery(emit):
    welcome_arch(emit)
    stone_lantern(emit)
    stone_table(emit)
    cairns(emit)


def build_finery_play(emit):
    lamp_post(emit)
    balloon(emit)
    festoon(emit)
