"""What is built in 半亩园: tool shed, trough, kitchen with its clay stove, arbour with grapes, gate and hurdles, beds, bee
skeps, crates and ladder, the scarecrow and everything held in the hands. The plants are garden_plants.py. In garden.glb.

The game relies on (src/world/garden/plan.ts, src/game/garden/): y = 0 the ground, +Z the open side of shed, trough and kitchen
  farmBed      half length 2.1 (X), half width 0.66; the soil (farmSoil, farmSoilRough) is a model of its own at y = 0.26
  farmTrough   the spout's stream falls at (0.42, z 0.02) from y 0.93; the water stands at y = 0.52, inside half size 0.66 x 0.24
  farmStove    the pot's middle at (-0.55, 0.9, 0.0), radius 0.27; the fire door at (-0.55, 0.32, 0.42); the counter's top at y = 0.86, x 0.2..1.45
  farmShed     the shelf with the seed bags at y = 1.2, z = -0.86, x -0.7..0.7
"""
import math
import random

import numpy as np
from buildings import bundles  # noqa: F401  (thatch uses it)
from kit import MB, UP, box, cylinder, fnoise, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD
from scenery_camp import pillow
from scenery_market import basket, citrus, crate, heap
from scenery_tower import beam
from skit import IRON, ROPE, WARM, WHITE, lathe, rope, sheet, sphere, torus
from wood_kit import OLD, PEELED, bolt, coil_round, crown, pole, shingles, vine
from wood_range import OAK, OAK2, footing, grey, out, straw_tone
from wood_treehouse import lantern
from wood_turtles import bamboo, woven

Z0 = (0.0, 0.0)
CLAY, CLAY_D = hexc('#b98a5e'), hexc('#7d5638')
EARTH, EARTH_D = hexc('#5a3d28'), hexc('#3d2819')
TIN = hexc('#8f9a9c')


# ------------------------------------------------------------------ the beds
def soil(emit):
    for name, wild in (('farmSoil', False), ('farmSoilRough', True)):
        rng, mb = random.Random(5), MB()
        nx, nz, X, Z = 58, 20, 2.04, 0.6

        def h(x, z):
            e = min(1.0, (X - abs(x)) / 0.12, (Z - abs(z)) / 0.1)
            r = 0.0 if wild else 0.028 * math.cos(z * math.tau / 0.3)            # raked in furrows once it is loose
            return (0.03 * max(0.0, e) + r * max(0.0, e) + fnoise(v3(x * 1.4, 0.0, z * 1.4), 2.4 if wild else 3.6, 3) * (0.03 if wild else 0.026))
        ids = []
        for j in range(nz + 1):
            for i in range(nx + 1):
                x, z = -X + 2 * X * i / nx, -Z + 2 * Z * j / nz
                d = 0.01
                n = norm(v3(h(x - d, z) - h(x + d, z), 2 * d, h(x, z - d) - h(x, z + d)))
                t = 0.5 + 0.9 * fnoise(v3(x, 0.3, z), 5.0, 3)
                c = mix(shade(EARTH_D, 1.25), shade(EARTH, 1.35), min(1, max(0, t)))
                if wild:
                    c = mix(c, hexc('#8a6f4e'), 0.45)
                ids.append(mb.add(v3(x, h(x, z), z), n, shade(c, 0.82 + 7 * h(x, z) if not wild else 1.0)))
        w = nx + 1
        for j in range(nz):
            for i in range(nx):
                a = j * w + i
                mb.quad(ids[a], ids[a + w], ids[a + w + 1], ids[a + 1])
        for k in range(26 if wild else 44):                                     # clods
            x, z = rng.uniform(-X + 0.08, X - 0.08), rng.uniform(-Z + 0.07, Z - 0.07)
            r = rng.uniform(0.012, 0.03) * (1.3 if wild else 1)
            sphere(mb, v3(x, h(x, z) + r * 0.3, z), r, shade(EARTH, rng.uniform(0.9, 1.35)), 5, squash=(1.2, 0.7, 1), col_top=shade(EARTH, 1.45))
        if wild:                                                               # a few weeds that have come up
            for k in range(15):
                x, z = rng.uniform(-X + 0.15, X - 0.15), rng.uniform(-Z + 0.12, Z - 0.12)
                for q in range(rng.randint(5, 8)):
                    a = rng.uniform(0, math.tau)
                    d, s, L = v3(math.cos(a), 0, math.sin(a)), v3(-math.sin(a), 0, math.cos(a)), rng.uniform(0.1, 0.2)
                    p = v3(x, h(x, z), z)
                    for sg in (1, -1):
                        q0 = [mb.add(p + s * 0.007, UP * 0.6 + d * sg * 0.6, hexc('#4d6f2c')), mb.add(p - s * 0.007, UP * 0.6 + d * sg * 0.6, hexc('#4d6f2c')), mb.add(p + d * L * 0.4 + UP * L * 0.7, UP * 0.6 + d * sg * 0.6, hexc('#86a848'))]
                        mb.tri(*(q0 if sg > 0 else q0[::-1]))
        emit(name, 'solid', 0, mb)


def bed(emit):
    """Two courses of split logs held by pegs, tarred at the foot."""
    rng = random.Random(6)
    wood, solid = MB(), MB()
    X, Z = 2.1, 0.66
    for y, r in ((0.07, 0.078), (0.205, 0.07)):
        for s in (-1, 1):
            k = 0.05 if y > 0.1 else 0.0
            pole(wood, v3(-X - k, y, s * Z), v3(X + k, y, s * Z), r, shade(OLD, rng.uniform(0.92, 1.12)), r * 0.93, 10, 0.004, rng.uniform(0, 9), 8)
            pole(wood, v3(s * X, y + 0.012, -Z + 0.05), v3(s * X, y + 0.012, Z - 0.05), r * 0.96, shade(OLD, rng.uniform(0.92, 1.12)), r * 0.9, 10, 0.004, rng.uniform(0, 9), 4)
    for x in (-1.72, -0.6, 0.6, 1.72):
        for s in (-1, 1):
            pole(wood, v3(x + rng.uniform(-0.03, 0.03), -0.3, s * (Z + 0.1)), v3(x, 0.31, s * (Z + 0.095)), 0.027, shade(PEELED, 0.78), 0.024, 7, 0.01, x + s, 2)
    for a in (-1, 1):
        for b in (-1, 1):
            coil_round(solid, v3(a * (X - 0.02), 0.205, b * Z), 0.078, 3, 0.009, seg=10, sides=4, M=rot_z(math.pi / 2))
    # a little slate on a stick, for the name of what grows there (written on by the game)
    pole(wood, v3(-X + 0.32, 0.1, Z - 0.05), v3(-X + 0.32, 0.5, Z - 0.05), 0.012, PEELED, 0.011, 6)
    box(wood, v3(-X + 0.32, 0.53, Z - 0.035), (0.17, 0.075, 0.009), shade(WARM, 1.1), M=rot_x(-0.25), ch=0.004)
    out(emit, 'farmBed', wood, solid)


# ------------------------------------------------------------------ roofs of split shakes
def shake_roof(wood, rng, x0, x1, z_top, y_top, z_low, y_low, rows, rafters):
    """One slope along X from its upper edge to its eave."""
    S = lambda a, t: v3(a, y_top + (y_low - y_top) * t, z_top + (z_low - z_top) * t)
    shingles(wood, rng, S, x0, x1, rows, moss=0.22, wide=(0.12, 0.25))
    fl = z_low < z_top
    for f in (False, True):
        sheet(wood, lambda a, b: S(x0 + (x1 - x0) * a, b) + UP * (0.012 if f else -0.012), 2, 3, shade(WARM, 0.62 if f else 0.82), flip=f if fl else not f)
    for x in np.linspace(x0 + 0.08, x1 - 0.08, rafters):
        beam(wood, S(x, 0.0) - UP * 0.055, S(x, 1.0) - UP * 0.055, 0.024, 0.036, OAK, ch=0.004)
    for x in (x0 - 0.012, x1 + 0.012):
        beam(wood, S(x, -0.01) - UP * 0.015, S(x, 1.02) - UP * 0.015, 0.014, 0.06, OAK2, ch=0.004)


def ridge(wood, x0, x1, y, z):
    n = max(2, round((x1 - x0) / 0.55))
    for i in range(n):
        a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n + 0.02
        for sg in (-1, 1):
            box(wood, v3((a + b) / 2, y + 0.022, z + sg * 0.055), ((b - a) / 2, 0.011, 0.072), shade(OLD, 0.92 + 0.12 * (i % 2)), M=rot_x(sg * 0.6), ch=0.003)


# ------------------------------------------------------------------ the shed
def seed_bag(cloth, solid, p, col, s=1.0, tilt=0.0):
    M = rot_y(tilt)
    q = lambda x, y, z: p + M @ v3(x * s, y * s, z * s)
    prof = [(0.0, 0.0), (0.036, 0.002), (0.046, 0.022), (0.045, 0.062), (0.034, 0.09), (0.016, 0.102), (0.026, 0.118), (0.03, 0.132), (0.0, 0.124)]
    lathe(cloth, [(r * s, y * s) for r, y in prof], 12, col, at=tuple(p), cols=[shade(col, f) for f in (0.7, 0.8, 1.0, 1.05, 0.95, 0.7, 1.0, 1.1, 0.6)])
    torus(solid, q(0, 0.102, 0), 0.017 * s, 0.004 * s, hexc('#a8392c'), 10, 4)


SEEDS = ['#d8402f', '#ef8a2c', '#f0c93e', '#6d3f86', '#c22a22', '#e07a26', '#8fbf5a', '#e2485a']


def hoe(wood, solid, a, b, turn):
    """A hoe from the foot of its shaft `a` to its head at `b`; `turn`: the way the blade looks."""
    a, b = np.array(a, float), np.array(b, float)
    d = norm(b - a)
    pole(wood, a, b + d * 0.05, 0.0165, shade(PEELED, 0.95), 0.0155, 9, 0.002, 2.0, 5)
    t = norm(np.array(turn, float) - d * float(np.dot(turn, d)))
    s = np.cross(d, t)
    cylinder(solid, b - d * 0.035, b + d * 0.04, 0.025, 0.025, 10, IRON)
    M = np.column_stack([s, norm(np.cross(t * 0.96 - d * 0.28, s)), norm(t * 0.96 - d * 0.28)])
    f = M[:, 2]
    tube(solid, [b, b + t * 0.05, b + f * 0.09], [0.015, 0.012, 0.012], 7, [IRON] * 3, [Z0] * 3)
    box(solid, b + f * 0.15, (0.078, 0.0045, 0.07), shade(TIN, 0.75), M=M, top_col=shade(TIN, 0.85), ch=0.002)
    box(solid, b + f * 0.215, (0.08, 0.003, 0.012), shade(TIN, 1.15), M=M, ch=0)


def shed(emit):
    rng = random.Random(81)
    wood, solid, stone, cloth, straw, glow = MB(), MB(), MB(), MB(), MB(), MB()
    X, ZB, ZF = 1.75, -1.1, 1.1
    yt, yb = 2.95, 2.18                                                       # roof over the front posts and at the back
    top_at = lambda z: yb + (yt - yb) * (z - ZB) / (ZF - ZB)
    for x in (-X, X):
        for z in (ZB, ZF):
            footing(stone, rng, x, z, 0.1, 0.13)
            pole(wood, v3(x, 0.08, z), v3(x, top_at(z) - 0.12, z), 0.068, shade(OLD, 1.06), 0.06, 10, 0.004, x + z, 5)
            coil_round(solid, v3(x, top_at(z) - 0.2, z), 0.066, 4, 0.011, seg=12, sides=4)
    for z in (ZB, ZF):
        pole(wood, v3(-X - 0.34, top_at(z) - 0.09, z), v3(X + 0.34, top_at(z) - 0.09, z), 0.056, shade(OLD, 0.98), 0.052, 10, 0.003, z, 7)
    shake_roof(wood, rng, -X - 0.42, X + 0.42, ZB - 0.42, top_at(ZB - 0.42), ZF + 0.62, top_at(ZF + 0.62), 9, 8)
    shingle_edge = top_at(ZF + 0.62)
    beam(wood, v3(-X - 0.44, shingle_edge - 0.02, ZF + 0.63), v3(X + 0.44, shingle_edge - 0.02, ZF + 0.63), 0.012, 0.05, OAK2, ch=0.003)
    # walls of upright boards, a hand's breadth of air under the roof
    def wall(a, b, seed):
        a, b = np.array(a, float), np.array(b, float)
        L = float(np.linalg.norm(b - a))
        d = (b - a) / L
        n = round(L / 0.17)
        r2 = random.Random(seed)
        M = np.column_stack([d, UP, np.cross(d, UP)])
        for i in range(n):
            p = a + d * L * (i + 0.5) / n
            h = top_at(p[2]) - 0.24 - r2.uniform(0, 0.03)
            box(wood, p + UP * (0.06 + h / 2), (L / n / 2 - 0.004, h / 2 - 0.03, 0.014 + 0.004 * (i % 2)), shade(WARM, r2.uniform(0.86, 1.14)), M=M, ch=0.005)
        for y in (0.42, 1.55):
            beam(wood, a + UP * y + np.cross(d, UP) * 0.034, b + UP * y + np.cross(d, UP) * 0.034, 0.028, 0.02, OAK, ch=0.004)
    wall((-X + 0.07, 0, ZB), (X - 0.07, 0, ZB), 1); wall((-X, 0, ZB + 0.07), (-X, 0, ZF - 0.07), 2); wall((X, 0, ZF - 0.07), (X, 0, ZB + 0.07), 3)
    for i in range(7):                                                        # a floor of flat stones
        for j in range(4):
            x, z = -1.44 + 0.48 * i + 0.1 * ((j % 2) - 0.5), ZB + 0.3 + 0.53 * j
            box(stone, v3(x, -0.02, z), (0.225 + rng.uniform(-0.02, 0.01), 0.045, 0.25 + rng.uniform(-0.02, 0.01)), grey(rng, 0.74, 0.94), M=rot_y(rng.uniform(-0.03, 0.03)), ch=0.014)
    # the shelf with the seeds: eight bags, a band of paint under each says what is in it
    for y, z, w, u in ((1.18, -0.86, 0.13, 0.86), (1.56, -0.89, 0.1, 0.86)):
        box(wood, v3(0, y, z), (u, 0.013, w), shade(WARM, 1.16), ch=0.004)
        for x in (-u + 0.1, 0, u - 0.1):
            beam(wood, v3(x, y - 0.012, z + w - 0.03), v3(x, y - 0.17, ZB + 0.05), 0.012, 0.014, OAK, ch=0.002)
    for k in range(8):
        x = -0.7 + 0.2 * k
        seed_bag(cloth, solid, v3(x, 1.193, -0.86), hexc('#e8d9b4'), 1.0, k * 0.7)
        box(solid, v3(x, 1.182, -0.727), (0.075, 0.021, 0.004), hexc(SEEDS[k]), ch=0.002)
    for k, x in enumerate((-0.66, -0.42, -0.1, 0.16, 0.36, 0.62)):           # pots and jars above
        if k % 3 == 2:
            woven(solid, v3(x, 1.573, -0.89), [(0.06, 0.0), (0.075, 0.05), (0.08, 0.1)], 14, 0.007)
        else:
            r = 0.055 + 0.012 * (k % 2)
            for q in range(1 + (k % 2)):
                lathe(solid, [(0.0, 0.0), (r * 0.72, 0.0), (r, 0.1), (r * 1.12, 0.1), (r * 1.12, 0.125), (r * 0.94, 0.125), (r * 0.7, 0.03), (0.0, 0.03)], 16, hexc('#b8623c'), at=(x, 1.573 + 0.03 * q, -0.89), cols=[shade(hexc('#b8623c'), f) for f in (0.7, 0.8, 0.95, 1.0, 1.05, 0.9, 0.6, 0.5)])
    # tools on pegs along the left wall, sacks and a stump on the right
    for z, kind in ((-0.62, 'rake'), (-0.16, 'hoe'), (0.3, 'spade')):
        x = -X + 0.075
        for y in (1.34,):
            for s in (-0.03, 0.03):
                cylinder(wood, v3(x - 0.03, y, z + s), v3(x + 0.06, y + 0.02, z + s), 0.009, 0.008, 6, OAK2)
        if kind == 'hoe':
            hoe(wood, solid, (x + 0.02, 0.06, z), (x + 0.02, 1.42, z), (1, 0, 0))
        else:
            pole(wood, v3(x + 0.02, 0.05 if kind == 'rake' else 0.34, z), v3(x + 0.02, 1.52, z), 0.0155, shade(PEELED, 0.92), 0.015, 8, 0.003, z, 4)
            if kind == 'rake':
                beam(wood, v3(x + 0.02, 1.52, z - 0.19), v3(x + 0.02, 1.52, z + 0.19), 0.017, 0.017, shade(PEELED, 0.85), ch=0.004)
                for q in range(9):
                    cylinder(solid, v3(x + 0.02, 1.52, z - 0.17 + 0.0425 * q), v3(x + 0.095, 1.51, z - 0.17 + 0.0425 * q), 0.0045, 0.002, 5, IRON)
            else:
                box(solid, v3(x + 0.02, 0.2, z), (0.006, 0.14, 0.085), shade(TIN, 0.75), ch=0.004)
                cylinder(solid, v3(x + 0.02, 0.3, z), v3(x + 0.02, 0.44, z), 0.021, 0.018, 8, IRON)
                beam(wood, v3(x + 0.02, 1.53, z - 0.06), v3(x + 0.02, 1.53, z + 0.06), 0.016, 0.016, PEELED, ch=0.004)
    def sack(p, w, h, d, yaw, col):
        M = rot_y(yaw)
        pillow(cloth, p + UP * h / 2, (w, h / 2, d), col, M, 3.4, 18)
        for s in (-1, 1):
            sphere(cloth, p + M @ v3(s * w * 0.86, h * 0.96, 0), 0.035, shade(col, 0.92), 7, squash=(1, 1.1, 0.8))
        rope(cloth, p + M @ v3(-w * 0.8, h * 0.985, 0), p + M @ v3(w * 0.8, h * 0.985, 0), 0.0, 0.007, 5, 4, shade(ROPE, 0.8))
    sack(v3(1.36, 0.02, -0.72), 0.25, 0.5, 0.17, 0.15, hexc('#c9b083')); sack(v3(1.3, 0.02, -0.28), 0.24, 0.42, 0.16, -0.35, hexc('#bda477'))
    lathe(wood, [(0.0, 0.0), (0.21, 0.0), (0.19, 0.05), (0.18, 0.36), (0.185, 0.4), (0.17, 0.41), (0.0, 0.41)], 18, shade(WARM, 0.85), at=(1.32, 0.02, 0.42))
    woven(solid, v3(1.32, 0.43, 0.42), [(0.13, 0.0), (0.17, 0.07), (0.19, 0.15)], 20, 0.01)
    # a straw hat on a peg at the front post, a string of garlic and one of dried corn from the beam
    lathe(straw, [(0.0, 0.1), (0.07, 0.095), (0.095, 0.05), (0.1, 0.0), (0.2, -0.018), (0.2, -0.026), (0.095, -0.01), (0.0, -0.01)], 22, hexc('#e8cf8f'), at=(X - 0.1, 1.5, 0.72), M=rot_z(math.pi / 2 - 0.1))
    for x, col, r in ((-1.2, hexc('#f0e8da'), 0.026), (-0.95, hexc('#edb93c'), 0.022)):
        y1 = top_at(0.9) - 0.16
        rope(solid, v3(x, y1, ZF - 0.02), v3(x, y1 - 0.42, ZF - 0.02), 0, 0.006, 3, 4)
        for k in range(12):
            a = k * 2.4
            p = v3(x + 0.03 * math.cos(a), y1 - 0.1 - 0.028 * k, ZF - 0.02 + 0.03 * math.sin(a))
            if r > 0.023:
                sphere(solid, p, r, shade(col, rng.uniform(0.88, 1.0)), 7, squash=(1, 0.9, 1)); cylinder(solid, p + UP * 0.02, p + UP * 0.045 - v3(math.cos(a), 0, math.sin(a)) * 0.02, 0.008, 0.004, 5, shade(col, 0.85))
            else:
                e = p + v3(math.cos(a) * 0.045, -0.11, math.sin(a) * 0.045)
                tube(solid, [p, (p + e) / 2, e], [0.018, 0.022, 0.008], 7, [col, shade(col, 1.05), shade(col, 0.9)], [Z0] * 3)
    lantern(solid, glow, v3(0.0, top_at(ZF) - 0.5, ZF), 1.0, 0.1)
    out(emit, 'farmShed', wood, solid, stone, straw, glow); emit('farmShed', 'paint', 0, cloth, sharp_angle=50)


# ------------------------------------------------------------------ water
def trough(emit):
    rng = random.Random(82)
    wood, solid, stone = MB(), MB(), MB()
    X, Z, H = 0.78, 0.36, 0.6
    # one block of stone, hollowed out
    def ring(x, z, y, f):
        return [stone.add(v3(a * x, y, b * z), norm(v3(a * nx, ny, b * nz)), (f, f, f * 0.97)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)) for nx, ny, nz in ((1, 0.2, 1),)]
    for s in (-1, 1):
        box(stone, v3(0, H / 2, s * (Z - 0.05)), (X, H / 2, 0.055), grey(rng, 0.8, 0.9), ch=0.02)
        box(stone, v3(s * (X - 0.055), H / 2, 0), (0.056, H / 2 - 0.002, Z - 0.09), grey(rng, 0.8, 0.9), ch=0.018)
    box(stone, v3(0, 0.13, 0), (X - 0.05, 0.13, Z - 0.05), (0.42, 0.44, 0.4), ch=0)
    for s in (-1, 1):
        box(stone, v3(s * 0.5, 0.0, 0), (0.1, 0.07, Z + 0.05), grey(rng), ch=0.015)
    for i, (x, z, w, d) in enumerate(((-0.52, 0.72, 0.36, 0.27), (0.24, 0.75, 0.34, 0.29), (0.92, 0.66, 0.28, 0.24), (-0.1, 1.24, 0.38, 0.2), (0.62, 1.22, 0.28, 0.2))):   # flags to stand on
        box(stone, v3(x, -0.02, z), (w, 0.045, d), grey(rng, 0.75, 0.92), M=rot_y(rng.uniform(-0.08, 0.08)), ch=0.02)
    # the bamboo pipe on its forked posts, and the spout
    for x, z, y in ((0.42, -0.62, 1.06), (0.42, -1.7, 1.2)):
        pole(wood, v3(x, -0.4, z), v3(x, y - 0.06, z), 0.04, shade(OLD, 1.0), 0.034, 9, 0.008, z, 4)
        for s in (-1, 1):
            tube(wood, [v3(x, y - 0.12, z), v3(x + s * 0.045, y - 0.03, z), v3(x + s * 0.06, y + 0.07, z)], [0.022, 0.019, 0.013], 7, [shade(OLD, 0.95)] * 3, [Z0] * 3)
    bamboo(wood, (0.42, 1.27, -2.3), (0.42, 1.035, -0.3), 0.043, 1.0, 0.42)
    bamboo(wood, (0.42, 1.035, -0.31), (0.42, 0.985, 0.0), 0.03, 0.9, 0.2)
    coil_round(solid, v3(0.42, 1.063, -0.62), 0.05, 4, 0.009, seg=12, sides=4, M=rot_x(math.pi / 2)); coil_round(solid, v3(0.42, 1.2, -1.7), 0.05, 4, 0.009, seg=12, sides=4, M=rot_x(math.pi / 2))
    # a dipper of coconut shell on the rim
    lathe(solid, [(0.0, 0.0), (0.04, 0.008), (0.062, 0.04), (0.064, 0.062), (0.058, 0.062), (0.054, 0.04), (0.0, 0.012)], 14, hexc('#5a3b26'), at=(-0.44, H + 0.001, 0.3))
    cylinder(wood, v3(-0.38, H + 0.05, 0.3), v3(-0.1, H + 0.075, 0.33), 0.009, 0.008, 7, PEELED)
    out(emit, 'farmTrough', wood, solid, stone)


# ------------------------------------------------------------------ the kitchen
def pot(solid, at, r=0.27):
    """A black iron pot with two ears, half sunk into the hole of the stove."""
    c = shade(IRON, 1.0)
    lathe(solid, [(0.0, -0.24), (r * 0.55, -0.22), (r * 0.9, -0.12), (r, 0.0), (r * 1.02, 0.04), (r * 1.12, 0.055), (r * 1.12, 0.07), (r * 0.97, 0.06), (r * 0.93, -0.0), (r * 0.8, -0.12), (0.0, -0.2)], 28, c, at=at,
          cols=[shade(c, f) for f in (0.7, 0.7, 0.8, 0.95, 1.1, 1.3, 1.4, 1.1, 0.75, 0.6, 0.5)])
    for s in (-1, 1):
        torus(solid, np.array(at) + v3(s * r * 1.13, 0.045, 0), 0.05, 0.011, shade(c, 1.15), 14, 6)


def stove(emit):
    rng = random.Random(83)
    wood, solid, stone, straw, glow = MB(), MB(), MB(), MB(), MB()
    X, ZB, ZF, yr, ye = 1.72, -0.95, 1.25, 3.0, 2.34
    for x in (-X, X):
        for z in (ZB, ZF):
            footing(stone, rng, x, z, 0.1, 0.13)
            pole(wood, v3(x, 0.08, z), v3(x, ye - 0.08, z), 0.064, shade(OLD, 1.04), 0.058, 10, 0.004, x * 2 + z, 5)
            coil_round(solid, v3(x, ye - 0.16, z), 0.062, 4, 0.011, seg=12, sides=4)
        pole(wood, v3(x, ye - 0.05, ZB - 0.3), v3(x, ye - 0.05, ZF + 0.3), 0.05, shade(OLD, 0.98), 0.048, 9, 0.003, x, 5)
        zm = (ZB + ZF) / 2
        pole(wood, v3(x, ye - 0.02, zm), v3(x, yr - 0.1, zm), 0.045, OLD, 0.04, 8)
    zm = (ZB + ZF) / 2
    for z, y in ((ZB, ye - 0.03), (ZF, ye - 0.03), (zm, yr - 0.09)):
        pole(wood, v3(-X - 0.36, y, z), v3(X + 0.36, y, z), 0.05, shade(OLD, 0.95), 0.047, 9, 0.003, z + 1, 7)
    e = (ZF - ZB) / 2 + 0.45
    drop = (yr - ye) * e / ((ZF - ZB) / 2)
    for s in (-1, 1):
        shake_roof(wood, rng, -X - 0.42, X + 0.42, zm, yr, zm + s * e, yr - drop, 7, 8)
    ridge(wood, -X - 0.46, X + 0.46, yr + 0.02, zm)
    for i in range(8):                                                        # floor
        for j in range(4):
            box(stone, v3(-1.5 + 0.43 * i + 0.08 * (j % 2), -0.02, ZB + 0.28 + 0.52 * j), (0.2 + rng.uniform(-0.015, 0.01), 0.045, 0.245 + rng.uniform(-0.015, 0.01)), grey(rng, 0.74, 0.94), M=rot_y(rng.uniform(-0.03, 0.03)), ch=0.014)
    # the stove: clay over field stones, rounded at the edges, a hole for the pot, a fire door, a small flue at the back
    sx, sz, top, cx = 0.62, 0.42, 0.84, -0.55
    n, rows = 40, []
    levels = [(0.0, 1.03, CLAY_D), (0.08, 1.0, shade(CLAY, 0.8)), (0.3, 0.985, CLAY), (0.6, 0.965, shade(CLAY, 1.05)), (0.78, 0.95, shade(CLAY, 1.12)), (0.825, 0.915, shade(CLAY, 1.18)), (0.84, 0.85, shade(CLAY, 1.2))]
    P = lambda a, k, y: (lambda c, s: v3(cx + sx * k * math.copysign(abs(c) ** 0.42, c), y, sz * k * math.copysign(abs(s) ** 0.42, s)))(math.cos(a), math.sin(a))
    for y, k, c in levels:
        row = []
        for i in range(n):
            a = math.tau * i / n
            p = P(a, k, y)
            p[0] += 0.008 * math.sin(7 * a + y * 9); p[2] += 0.008 * math.sin(5 * a - y * 11)
            q = p - v3(cx, 0, 0)
            soot = max(0.0, 1 - math.hypot(p[0] - cx, (y - 0.5) * 0.9) / 0.26) if p[2] > 0.3 else 0.0
            row.append(solid.add(p, norm(v3((q[0] / sx) ** 3, 1.6 if y > 0.83 else 0.7 if y > 0.8 else 0.05, (q[2] / sz) ** 3)), mix(shade(c, 0.94 + 0.09 * math.sin(3 * a + y * 14)), (0.07, 0.06, 0.055), soot * 0.85)))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            solid.quad(a[i], b[i], b[j], a[j])
    hole = [solid.add(v3(cx + 0.285 * math.cos(math.tau * i / n), top + 0.004, 0.285 * math.sin(math.tau * i / n)), UP, shade(CLAY, 0.75)) for i in range(n)]
    for i in range(n):
        j = (i + 1) % n
        solid.quad(rows[-1][i], hole[i], hole[j], rows[-1][j])
    torus(solid, v3(cx, top + 0.006, 0), 0.29, 0.02, shade(CLAY, 0.95), 28, 6)
    # the fire door: an arch of bricks round a black mouth
    for k in range(9):
        a = math.pi * k / 8
        p = v3(cx + 0.165 * math.cos(a), 0.3 + 0.165 * math.sin(a), sz * 0.985 + 0.012)
        box(solid, p, (0.036, 0.026, 0.03), shade(hexc('#a5583a'), rng.uniform(0.82, 1.05)), M=rot_z(a), ch=0.006)
    for s in (-1, 1):
        for k in range(3):
            box(solid, v3(cx + s * 0.165, 0.1 + 0.075 * k, sz * 0.985 + 0.012), (0.036, 0.034, 0.03), shade(hexc('#a5583a'), rng.uniform(0.82, 1.05)), ch=0.006)
    m = [solid.add(v3(cx, 0.2, sz * 0.985 + 0.022), v3(0, 0, 1), (0.025, 0.02, 0.018))]
    arc = [v3(cx - 0.13, 0.06, sz * 0.985 + 0.022)] + [v3(cx - 0.13 * math.cos(math.pi * k / 10), 0.3 + 0.13 * math.sin(math.pi * k / 10), sz * 0.985 + 0.022) for k in range(11)] + [v3(cx + 0.13, 0.06, sz * 0.985 + 0.022)]
    ids = [solid.add(p, v3(0, 0, 1), (0.03, 0.024, 0.02)) for p in arc]
    for i in range(len(ids)):
        solid.tri(m[0], ids[(i + 1) % len(ids)], ids[i])
    box(stone, v3(cx, 0.03, 0.6), (0.27, 0.035, 0.17), grey(rng, 0.7, 0.8), ch=0.012)
    for k in range(4):                                                        # sticks lying ready in the mouth
        pole(wood, v3(cx - 0.09 + 0.055 * k, 0.085 + 0.02 * (k % 2), 0.36), v3(cx - 0.12 + 0.07 * k, 0.1 + 0.03 * (k % 2), 0.72 - 0.04 * k), 0.018, shade(OLD, 0.8), 0.014, 7, 0.02, k, 3)
    lathe(solid, [(0.085, 0.0), (0.08, 0.5), (0.078, 1.0), (0.1, 1.02), (0.1, 1.08), (0.062, 1.08), (0.06, 0.95)], 14, CLAY, at=(cx - 0.44, top - 0.03, -0.26), cols=[shade(CLAY, f) for f in (0.95, 1.0, 0.85, 0.75, 0.6, 0.35, 0.2)])
    pot(solid, (cx, top + 0.035, 0))
    # the wood pile under the counter, the counter with its board, bowls and jars
    for k in range(15):
        x, y = 0.36 + 0.115 * (k % 5) + 0.05 * ((k // 5) % 2), 0.075 + 0.1 * (k // 5)
        pole(wood, v3(x, y, -0.3 + rng.uniform(-0.03, 0.03)), v3(x, y, 0.22 + rng.uniform(-0.03, 0.03)), 0.052, shade(OLD, rng.uniform(0.75, 1.0)), 0.047, 7, 0.004, k, 1)
    for x in (0.26, 1.42):
        for z in (-0.36, 0.36):
            beam(wood, v3(x, 0.0, z), v3(x, 0.82, z), 0.03, 0.03, OAK, ch=0.007)
        beam(wood, v3(x, 0.76, -0.36), v3(x, 0.76, 0.36), 0.02, 0.035, OAK2, ch=0.005)
    for s in (-1, 1):
        beam(wood, v3(0.26, 0.76, s * 0.36), v3(1.42, 0.76, s * 0.36), 0.02, 0.04, OAK2, ch=0.005)
    for k in range(5):
        box(wood, v3(0.84, 0.84, -0.33 + 0.165 * k), (0.7, 0.02, 0.0795), shade(WARM, 1.02 + 0.07 * (k % 2)), ch=0.006)
    box(wood, v3(1.0, 0.875, 0.1), (0.17, 0.014, 0.12), shade(WARM, 1.25), ch=0.005)          # chopping board and knife
    beam(wood, v3(1.06, 0.898, 0.18), v3(1.14, 0.898, 0.14), 0.009, 0.011, shade(OAK, 0.7), ch=0.002)
    box(solid, v3(0.98, 0.893, 0.215), (0.082, 0.0015, 0.02), shade(TIN, 1.2), M=rot_y(0.46), ch=0)
    for k in range(3):                                                        # a pile of bowls
        lathe(solid, [(0.0, 0.0), (0.035, 0.0), (0.038, 0.012), (0.07, 0.04), (0.078, 0.062), (0.074, 0.062), (0.062, 0.036), (0.0, 0.016)], 18, hexc('#dfe6e0'), at=(0.36, 0.861 + 0.022 * k, -0.27),
              cols=[hexc('#cfd8d2')] * 3 + [hexc('#e8efe9'), hexc('#4d7fa6'), hexc('#4d7fa6'), hexc('#e8efe9'), hexc('#dfe6e0')])
    for k, (x, r, h, c) in enumerate(((0.68, 0.05, 0.12, '#7a4a2e'), (0.81, 0.042, 0.1, '#4f6f5a'), (0.93, 0.05, 0.14, '#8a5a38'))):
        lathe(solid, [(0.0, 0.0), (r * 0.8, 0.0), (r, h * 0.35), (r * 0.92, h * 0.75), (r * 0.62, h * 0.9), (r * 0.66, h), (0.0, h * 1.02)], 14, hexc(c), at=(x, 0.86, -0.27), cols=[shade(hexc(c), f) for f in (0.7, 0.8, 1.0, 1.1, 0.9, 1.0, 0.8)])
        lathe(wood, [(0.0, 0.0), (r * 0.7, 0.0), (r * 0.72, 0.012), (0.0, 0.02)], 12, shade(WARM, 1.1), at=(x, 0.86 + h, -0.27))
    # hanging from the beam at the back, clear of heads: ladles, chillies, garlic
    for x, kind in ((0.35, 0), (0.55, 0), (0.95, 1), (1.2, 2)):
        y1 = ye - 0.1
        rope(solid, v3(x, y1, ZB), v3(x, y1 - 0.16, ZB), 0, 0.005, 2, 4)
        if kind == 0:
            cylinder(wood, v3(x, y1 - 0.16, ZB), v3(x, y1 - 0.42, ZB), 0.009, 0.008, 7, PEELED)
            lathe(solid, [(0.0, -0.03), (0.03, -0.022), (0.045, 0.0), (0.041, 0.0), (0.0, -0.022)], 12, hexc('#5a3b26'), at=(x, y1 - 0.44, ZB + 0.03), M=rot_x(0.9))
        else:
            for k in range(16):
                a, p = k * 2.4, v3(x, y1 - 0.12 - 0.022 * k, ZB)
                d = v3(math.cos(a), 0, math.sin(a))
                if kind == 1:
                    tube(solid, [p + d * 0.008, p + d * 0.035 - UP * 0.02, p + d * 0.05 - UP * 0.075], [0.009, 0.01, 0.003], 6, [hexc('#4f7a35'), hexc('#c42a20'), hexc('#a81d18')], [Z0] * 3)
                elif k % 2:
                    sphere(solid, p + d * 0.03, 0.027, hexc('#efe6d6'), 7, squash=(1, 0.9, 1), col_top=hexc('#d9c6c0'))
    lantern(solid, glow, v3(1.2, ye - 0.33, ZF), 0.9, 0.1)
    out(emit, 'farmStove', wood, solid, stone, None, glow)
    lid = MB()                                                                # the lid of the pot, its middle at the rim
    lathe(lid, [(0.0, 0.05), (0.13, 0.044), (0.24, 0.022), (0.29, 0.002), (0.286, -0.008), (0.0, 0.03)][::-1], 28, shade(WARM, 0.95), cols=[shade(WARM, f) for f in (0.5, 0.6, 0.9, 1.0, 1.08, 1.1)])
    sphere(lid, v3(0, 0.07, 0), 0.026, shade(OAK, 1.2), 9)
    emit('farmLid', 'tri-wood', 0, lid, **HARD)


# ------------------------------------------------------------------ the arbour
def ball(mb, p, r, c, rng):
    sphere(mb, p, r, shade(c, rng.uniform(0.86, 0.98)), 6, squash=(1, 0.95, 1), col_top=shade(c, 1.08))


def grapes(mb, rng, p, L, ripe):
    """A bunch hanging from p, wide at the shoulders."""
    dark, light = (hexc('#3b1f4f'), hexc('#7a4a8f')) if ripe else (hexc('#6f9a3a'), hexc('#a9c860'))
    cylinder(mb, p, p - UP * 0.04, 0.004, 0.004, 4, hexc('#7a6a3e'))
    n = 17
    for k in range(n):
        t = (k + 0.5) / n
        w = 0.055 * (1 - t) ** 0.7 + 0.008
        a = k * 2.39996
        sphere(mb, p + v3(math.cos(a) * w, -0.045 - t * L, math.sin(a) * w), 0.023 * rng.uniform(0.88, 1.1), mix(dark, light, rng.uniform(0, 0.45)), 5, col_top=mix(dark, light, rng.uniform(0.4, 0.8)))


def arbour(emit):
    rng = random.Random(84)
    wood, solid, stone, green, glow, roof, roof1 = MB(), MB(), MB(), MB(), MB(), MB(), MB()
    X, Z, T = 2.3, 1.75, 2.46
    for x in (-X, 0, X):
        for s in (-1, 1):
            footing(stone, rng, x, s * Z, 0.1, 0.13)
            pole(wood, v3(x, 0.08, s * Z), v3(x, T, s * Z), 0.062, shade(OLD, 1.08), 0.055, 10, 0.006, x + s, 5)
            for d in ((-1, 1) if x == 0 else (-1 if x > 0 else 1,)):
                tube(wood, [v3(x + d * 0.04, T - 0.42, s * Z), v3(x + d * 0.16, T - 0.18, s * Z), v3(x + d * 0.42, T + 0.0, s * Z)], [0.026, 0.03, 0.026], 8, [shade(OLD, 0.95)] * 3, [Z0] * 3)
            coil_round(solid, v3(x, T - 0.05, s * Z), 0.06, 4, 0.01, seg=12, sides=4)
    for s in (-1, 1):
        pole(wood, v3(-X - 0.4, T + 0.05, s * Z), v3(X + 0.4, T + 0.05, s * Z), 0.055, shade(OLD, 1.0), 0.05, 10, 0.004, s, 8)
    for x in np.linspace(-X - 0.2, X + 0.2, 9):
        bamboo(wood, (x, T + 0.135, -Z - 0.38), (x, T + 0.135, Z + 0.38), 0.027, rng.uniform(0.86, 1.05), 0.4)
    for z in np.linspace(-Z - 0.15, Z + 0.15, 7):
        bamboo(wood, (-X - 0.34, T + 0.18, z), (X + 0.34, T + 0.18, z), 0.017, rng.uniform(0.8, 1.0), 0.45)
    top = T + 0.24
    # four old vines, each up its post and out over the canes in three arms
    for x, s in ((-X, -1), (X, -1), (-X, 1), (X, 1)):
        d = -1 if x > 0 else 1
        foot = v3(x - d * 0.16, 0, s * (Z + 0.12))
        tube(green, [foot - UP * 0.2, foot + v3(d * 0.05, 0.5, 0), foot + v3(d * 0.0, 1.1, -s * 0.05), foot + v3(d * 0.12, 1.8, -s * 0.02), v3(x + d * 0.04, top, s * (Z - 0.02))], [0.05, 0.036, 0.034, 0.029, 0.024], 8, [hexc('#6b523a'), hexc('#77604a'), hexc('#7d664c'), hexc('#77604a'), hexc('#6b523a')], [Z0] * 5)
        vine(green, rng, [foot + UP * 1.2, foot + v3(d * 0.12, 1.8, -s * 0.02), v3(x, top, s * Z)], 0.006, 9, 0.13, None, 1.0, True)
        for k in range(3):
            z1 = s * (Z - 0.35 - 0.6 * k)
            vine(green, rng, [v3(x, top, s * Z), v3(x + d * 0.5, top + 0.05, (s * Z + z1) / 2), v3(x + d * 1.1, top + 0.03, z1), v3(x + d * 1.8, top + 0.06, z1 - s * 0.1), v3(x + d * 2.5, top + 0.02, z1 + s * 0.05)], 0.013, 9, 0.17, None, 0.8, True)
    for k in range(16):                                                       # ends that hang over the edge
        a = k / 16 * 2 * (2 * X + 2 * Z)
        side = k % 4
        t = rng.uniform(-0.95, 0.95)
        p, o = ((v3(t * X, top, Z + 0.3), v3(0, 0, 1)), (v3(X + 0.3, top, t * Z), v3(1, 0, 0)), (v3(t * X, top, -Z - 0.3), v3(0, 0, -1)), (v3(-X - 0.3, top, t * Z), v3(-1, 0, 0)))[side]
        L = rng.uniform(0.22, 0.42)
        vine(green, rng, [p - o * 0.3, p + o * 0.08, p + o * 0.14 - UP * L], 0.006, 7, 0.15, None, 1.2, True)
    for k in range(17):                                                       # bunches, hanging through the canes
        x, z = rng.uniform(-X + 0.2, X - 0.2), rng.uniform(-Z + 0.15, Z - 0.15)
        grapes(green, rng, v3(x, T + 0.12, z), rng.uniform(0.14, 0.2), k % 6 != 5)
    # the roof: sprays lying flat over the canes, thick enough for shade, thin enough for spots of sun
    flat = [(-1.95 + 1.3 * i + 0.2 * (j % 2) - 0.1, top + 0.13, -1.45 + 0.97 * j, 0.86, 0.13, 0.68, 0) for i in range(4) for j in range(4)]
    for lod, mb in ((0, roof), (1, roof1)):
        crown(mb, None, flat, [(v3(0, 2, 0), 0.02)], 840, 0.62, 7, 5, 2.3, lod, (2, 2, 0, 2), hexc('#8fc070'), hexc('#e2f2ac'), hexc('#7fae5c'), twigs=False)
    # table and benches of thick planks
    for x in (-0.66, 0.66):
        for z in (-0.24, 0.24):
            beam(wood, v3(x, 0, z * 1.25), v3(x, 0.7, z * 0.8), 0.036, 0.036, OAK, ch=0.009)
        beam(wood, v3(x, 0.68, -0.33), v3(x, 0.68, 0.33), 0.03, 0.034, OAK2, ch=0.006)
    beam(wood, v3(-0.66, 0.24, 0), v3(0.66, 0.24, 0), 0.022, 0.036, OAK2, ch=0.005)
    for k in range(4):
        box(wood, v3(0, 0.735, -0.285 + 0.19 * k), (0.95, 0.024, 0.0925), shade(WARM, 1.02 + 0.08 * (k % 2)), ch=0.008)
    for s in (-1, 1):
        for k in range(2):
            box(wood, v3(0, 0.425, s * 0.86 - 0.075 + 0.15 * k), (0.95, 0.024, 0.0725), shade(WARM, 1.0 + 0.08 * k), ch=0.008)
        for x in (-0.72, 0.72):
            box(wood, v3(x, 0.2, s * 0.86), (0.034, 0.2, 0.13), OAK, ch=0.009)
        beam(wood, v3(-0.72, 0.2, s * 0.86), v3(0.72, 0.2, s * 0.86), 0.017, 0.032, OAK2, ch=0.005)
    # on it: a jug and a dish of fruit
    lathe(solid, [(0.0, 0.0), (0.05, 0.0), (0.075, 0.05), (0.07, 0.12), (0.045, 0.17), (0.05, 0.2), (0.043, 0.2), (0.038, 0.17), (0.0, 0.05)], 18, hexc('#6f8f86'), at=(-0.52, 0.76, 0.05), cols=[shade(hexc('#7fa399'), f) for f in (0.6, 0.7, 0.95, 1.05, 0.95, 1.05, 0.7, 0.5, 0.3)])
    tube(solid, [v3(-0.47, 0.93, 0.05), v3(-0.41, 0.92, 0.05), v3(-0.42, 0.84, 0.05), v3(-0.46, 0.81, 0.05)], [0.008] * 4, 7, [hexc('#7fa399')] * 4, [Z0] * 4)
    lathe(solid, [(0.0, 0.0), (0.09, 0.0), (0.16, 0.03), (0.19, 0.06), (0.184, 0.062), (0.15, 0.04), (0.0, 0.016)], 22, hexc('#b8623c'), at=(0.3, 0.76, -0.02), cols=[shade(hexc('#b8623c'), f) for f in (0.7, 0.8, 0.95, 1.1, 1.0, 0.8, 0.7)])
    for x, z, y in ((0.24, -0.04, 0.82), (0.35, -0.06, 0.82), (0.31, 0.05, 0.82), (0.3, -0.01, 0.885)):
        citrus(solid, v3(x, y, z), 0.045, hexc('#ee8a22'), rng)
    lantern(solid, glow, v3(0.0, T - 0.24, 0), 1.0, 0.24)
    out(emit, 'farmArbour', wood, solid, stone, None, glow, green)
    emit('farmArbour', 'leaf', 0, roof); emit('farmArbour', 'leaf', 2, roof1)


# ------------------------------------------------------------------ gate and hurdles
def gate(emit):
    rng = random.Random(85)
    wood, solid, stone, glow = MB(), MB(), MB(), MB()
    for s in (-1, 1):
        footing(stone, rng, s * 1.12, 0, 0.14, 0.17)
        pole(wood, v3(s * 1.12, 0.1, 0), v3(s * 1.12, 2.62, 0), 0.085, shade(OLD, 1.1), 0.074, 12, 0.004, s, 6)
        pole(wood, v3(s * 1.12, 2.02, 0) + v3(0, 0, -0.3), v3(s * 1.12, 2.6, 0), 0.028, OLD, 0.028, 7)
        pole(wood, v3(s * 1.12, 2.02, 0) + v3(0, 0, 0.3), v3(s * 1.12, 2.6, 0), 0.028, OLD, 0.028, 7)
        for y in (2.12, 2.52):
            coil_round(solid, v3(s * 1.12, y, 0), 0.082, 4, 0.012, seg=12, sides=4)
        # the lantern on its bracket, outside
        beam(wood, v3(s * 1.12, 2.2, -0.05), v3(s * 1.29, 2.2, -0.2), 0.018, 0.022, OAK, ch=0.004)
        lantern(solid, glow, v3(s * 1.29, 1.93, -0.2), 1.0, 0.03)
        # the leaf of the gate, folded back along the fence inside
        M = rot_y(-s * 1.95)
        h = v3(s * 1.03, 0, 0.09)
        q = lambda a, y, z=0.0: h + M @ v3(s * a, y, z)
        for y in (0.22, 0.86):
            beam(wood, q(0.0, y), q(0.92, y), 0.022, 0.032, OAK, ch=0.006)
        beam(wood, q(0.03, 0.24, 0.0), q(0.9, 0.84, 0.0), 0.016, 0.026, OAK2, ch=0.004)
        for k in range(8):
            t = 0.05 + 0.117 * k
            y1 = 1.02 + 0.1 * math.sin(math.pi * k / 7)
            beam(wood, q(t, 0.1, 0.034), q(t, y1, 0.034), 0.034, 0.011, shade(WARM, rng.uniform(0.9, 1.15)), ch=0.005)
        for y in (0.22, 0.86):
            cylinder(solid, q(-0.03, y - 0.04), q(-0.03, y + 0.04), 0.016, 0.016, 8, IRON)
    pole(wood, v3(-1.42, 2.56, 0), v3(1.42, 2.56, 0), 0.066, shade(OLD, 1.02), 0.062, 10, 0.004, 4, 6)
    for s in (-1, 1):
        shake_roof(wood, rng, -1.62, 1.62, 0, 3.02, s * 0.52, 2.68, 3, 6)
    ridge(wood, -1.66, 1.66, 3.04, 0)
    beam(wood, v3(0, 2.6, 0), v3(0, 2.96, 0), 0.03, 0.03, OAK, ch=0.006)
    # the board for the name
    box(wood, v3(0, 2.36, 0), (0.62, 0.17, 0.022), shade(OAK, 0.8), ch=0.012)
    for s in (-1, 1):
        rope(solid, v3(s * 0.48, 2.52, 0), v3(s * 0.48, 2.46, 0), 0, 0.009, 2, 5)
        box(wood, v3(0, 2.36 + s * 0.158, 0), (0.64, 0.016, 0.03), OAK2, ch=0.005)
    out(emit, 'farmGate', wood, solid, stone, None, glow)


def hurdle(emit, name, seed):
    """1.8 m of woven hazel between stakes."""
    rng = random.Random(seed)
    wood = MB()
    n, L, H = 7, 1.8, 0.86
    xs = [-L / 2 + L * i / (n - 1) for i in range(n)]
    for i, x in enumerate(xs):
        big = i in (0, n - 1)
        if i == n - 1:
            continue                                                          # the next hurdle begins with a post
        pole(wood, v3(x, -0.55, 0), v3(x + rng.uniform(-0.02, 0.02), H + (0.18 if big else rng.uniform(0.03, 0.13)), 0), 0.042 if big else 0.02, shade(OLD, rng.uniform(0.9, 1.12)), 0.036 if big else 0.016, 8 if big else 6, 0.008, x * 5, 3)
    rows = 14
    for r in range(rows):
        y = 0.07 + (H - 0.07) * r / (rows - 1)
        pts, k = [], (1 if r % 2 else -1)
        for i, x in enumerate(xs):
            pts.append(v3(x, y + 0.012 * math.sin(i * 1.7 + r), (0.034 if i in (0, n - 1) else 0.024) * k * (1 if i % 2 else -1)))
        from forest_banyan import smooth
        P, R = smooth(pts, [0.0165 * rng.uniform(0.85, 1.15)] * n, 3)
        c = shade(mix(hexc('#a5825a'), hexc('#c7a878'), rng.random()), rng.uniform(0.75, 1.05))
        tube(wood, P, R, 5, [shade(c, 0.92 + 0.12 * math.sin(i * 0.9 + r)) for i in range(len(P))], [Z0] * len(P), cap=True)
    out(emit, name, wood)


# ------------------------------------------------------------------ in the orchard
def skeps(emit):
    rng = random.Random(86)
    wood, solid, stone, straw = MB(), MB(), MB(), MB()
    for x in (-0.95, 0.95):
        for z in (-0.3, 0.32):
            footing(stone, rng, x, z, 0.06, 0.1)
            beam(wood, v3(x, 0.04, z), v3(x, 0.52 if z > 0 or True else 0, z), 0.034, 0.034, OAK, ch=0.008)
        beam(wood, v3(x, 0.5, -0.34), v3(x, 0.5, 0.36), 0.03, 0.03, OAK2, ch=0.006)
    for k in range(4):
        box(wood, v3(0, 0.55, -0.26 + 0.18 * k), (1.15, 0.02, 0.085), shade(WARM, 0.95 + 0.08 * (k % 2)), ch=0.006)
    for q, x in enumerate((-0.68, 0.0, 0.68)):                                # coils of straw, sewn with split bramble
        y, r0 = 0.575, 0.235 + 0.01 * (q % 2)
        prof = [1.0, 1.04, 1.05, 1.04, 1.0, 0.94, 0.85, 0.72, 0.54, 0.3]
        for k, f in enumerate(prof):
            c = straw_tone(rng, 0.8, 1.0)
            torus(straw, v3(x, y + 0.02 + 0.037 * k, 0.02), r0 * f - 0.018, 0.0225, None, 18, 4, cols=[shade(c, 0.86 if (i + k) % 3 == 0 else 1.05) for i in range(19)])
        sphere(straw, v3(x, y + 0.385, 0.02), 0.045, straw_tone(rng), 8)
        box(solid, v3(x, y + 0.025, 0.02 + r0 - 0.005), (0.036, 0.021, 0.014), (0.06, 0.045, 0.035), ch=0.004)
        for k in range(5):
            a = rng.uniform(-0.9, 0.9)
            p = v3(x + 0.05 * a, y + 0.03 + 0.05 * rng.random(), 0.02 + r0 + 0.015)
            sphere(solid, p, 0.008, hexc('#d99a2b') if k % 2 else hexc('#3b2616'), 5, squash=(1, 0.8, 1.5))
    out(emit, 'farmHives', wood, solid, stone, straw)


def ladder(emit):
    """A picker's ladder with a third leg."""
    wood = MB()
    top = v3(0, 2.25, 0)
    for s in (-1, 1):
        pole(wood, v3(s * 0.34, -0.02, 0.42), v3(s * 0.11, 2.3, 0.02), 0.03, shade(PEELED, 0.9), 0.024, 9, 0.002, s, 5)
    for k in range(7):
        t = (k + 0.7) / 7.4
        y, z, w = 2.3 * t, 0.42 - 0.4 * t, 0.34 - 0.23 * t
        cylinder(wood, v3(-w - 0.03, y, z), v3(w + 0.03, y, z), 0.017, 0.017, 8, shade(WARM, 1.05))
    pole(wood, v3(0, -0.02, -0.75), v3(0, 2.24, -0.01), 0.026, shade(PEELED, 0.85), 0.022, 8, 0.004, 3, 5)
    cylinder(wood, v3(-0.13, 2.25, 0.0), v3(0.13, 2.25, 0.0), 0.02, 0.02, 8, OAK)
    out(emit, 'farmLadder', wood)


def crates(emit):
    rng = random.Random(87)
    wood, solid = MB(), MB()
    for (x, y, z, a, kind) in ((-0.36, 0, 0.02, 0.05, 0), (0.42, 0, 0.0, -0.06, 1), (-0.02, 0.27, 0.02, 0.12, 2)):
        M = rot_y(a)
        c = v3(x, y, z)
        crate(wood, c, 0.33, 0.25, 0.23, M)
        if kind < 2 and y == 0:                                               # those below are full to the slats, one lies on them
            put = lambda px, py, pz: ball(solid, c + M @ v3(px, py + 0.05, pz), 0.052, hexc('#ee8a22'), rng) if kind == 0 else ball(solid, c + M @ v3(px, py + 0.05, pz), 0.052, mix(hexc('#e9a62f'), hexc('#c7502e'), rng.random() * 0.6), rng)
            heap(put, 0.31, 0.21, 0.056, rng, 1)
        else:
            heap(lambda px, py, pz: ball(solid, c + M @ v3(px, py + 0.1, pz), 0.052, hexc('#ef9128'), rng), 0.31, 0.21, 0.057, rng, 2)
    woven(solid, v3(0.98, 0, 0.22), [(0.15, 0.0), (0.18, 0.09), (0.19, 0.19)], 20, 0.011)
    for k in range(9):
        a, r = k * 2.4, 0.13 * math.sqrt(k / 9)
        sphere(solid, v3(0.98 + r * math.cos(a), 0.165 + 0.02 * (k % 2), 0.22 + r * math.sin(a)), 0.032, hexc('#c23a35'), 8, col_top=hexc('#d9584a'))
    out(emit, 'farmCrates', wood, solid)


# ------------------------------------------------------------------ the scarecrow
def scarecrow(emit):
    rng = random.Random(88)
    wood, solid, cloth, straw = MB(), MB(), MB(), MB()
    SHIRT, SHIRT2, PANTS = hexc('#b8463a'), hexc('#e2c48e'), hexc('#46607a')
    pole(wood, v3(0, -0.5, -0.02), v3(0, 1.62, -0.02), 0.036, shade(OLD, 0.95), 0.03, 9, 0.006, 1, 6)
    # trousers, stuffed, their ends tied with string over tufts of straw
    for s in (-1, 1):
        tube(cloth, [v3(s * 0.07, 0.92, 0), v3(s * 0.1, 0.66, 0.02), v3(s * 0.13, 0.42, 0.01), v3(s * 0.145, 0.26, 0.0)], [0.105, 0.095, 0.088, 0.07], 12, [PANTS, shade(PANTS, 1.05), shade(PANTS, 0.95), shade(PANTS, 0.85)], [Z0] * 4)
        torus(solid, v3(s * 0.14, 0.3, 0.0), 0.073, 0.008, ROPE, 14, 5)
        for k in range(16):
            a = k * 2.4
            tube(straw, [v3(s * 0.145 + 0.045 * math.cos(a), 0.28, 0.045 * math.sin(a)), v3(s * 0.15 + 0.1 * math.cos(a), 0.1 + rng.uniform(-0.04, 0.05), 0.1 * math.sin(a))], [0.006, 0.003], 4, [straw_tone(rng)] * 2, [Z0] * 2)
        box(cloth, v3(s * 0.12, 0.5, 0.098), (0.05, 0.045, 0.006), hexc('#d8a94e') if s > 0 else hexc('#7a9a5a'), M=rot_z(s * 0.2), ch=0.002)
    # the shirt: a torso with a fold here and there, checks painted by rings and columns
    n, rows = 28, []
    prof = [(0.86, 0.185, 0.13), (0.93, 0.18, 0.13), (1.05, 0.175, 0.125), (1.2, 0.19, 0.13), (1.33, 0.2, 0.125), (1.41, 0.17, 0.105), (1.455, 0.09, 0.075), (1.47, 0.06, 0.055)]
    for j, (y, rx, rz) in enumerate(prof):
        row = []
        for i in range(n):
            a = math.tau * i / n
            f = 1 + 0.035 * math.sin(5 * a + j)
            c = SHIRT2 if (i % 7 == 0 or j in (2, 4)) else shade(SHIRT, 0.92 + 0.12 * (i % 2))
            row.append(cloth.add(v3(rx * f * math.cos(a), y, rz * f * math.sin(a)), norm(v3(math.cos(a) / rx, 1.4 if j > 5 else 0.2, math.sin(a) / rz)), shade(c, 0.8 if j == 0 else 1)))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            cloth.quad(a[i], b[i], b[j], a[j])
    torus(solid, v3(0, 0.94, 0), 0.155, 0.013, ROPE, 24, 6)
    for y in (1.02, 1.15, 1.28):
        sphere(solid, v3(0, y, 0.133), 0.014, hexc('#efe6d6'), 7, squash=(1, 1, 0.5))
    emit('farmScare', 'solid', 0, solid, **HARD); emit('farmScare', 'tri-wood', 0, wood, **HARD); emit('farmScare', 'tri-thatch', 0, straw, **HARD); emit('farmScare', 'paint', 0, cloth, sharp_angle=60)
    # an arm in two halves: from the shoulder (or the elbow) along +X
    for name, L, hand in (('farmScareArm', 0.27, False), ('farmScareHand', 0.25, True)):
        cloth, straw, solid = MB(), MB(), MB()
        tube(cloth, [v3(-0.03, 0, 0), v3(L * 0.5, 0.004, 0), v3(L, 0, 0)], [0.066, 0.06, 0.056] if not hand else [0.056, 0.055, 0.06], 12, [SHIRT, shade(SHIRT, 1.06), SHIRT if not hand else SHIRT2], [Z0] * 3)
        sphere(cloth, v3(0, 0, 0), 0.064 if not hand else 0.057, SHIRT, 10)
        if hand:
            torus(solid, v3(L - 0.02, 0, 0), 0.05, 0.008, ROPE, 12, 5, M=rot_z(math.pi / 2))
            for k in range(26):
                a, sp = k * 2.4, rng.uniform(0.02, 0.06)
                tube(straw, [v3(L - 0.03, 0.028 * math.cos(a), 0.028 * math.sin(a)), v3(L + rng.uniform(0.1, 0.17), sp * math.cos(a), sp * math.sin(a))], [0.006, 0.0025], 4, [straw_tone(rng)] * 2, [Z0] * 2)
        emit(name, 'paint', 0, cloth, sharp_angle=60)
        if hand:
            emit(name, 'solid', 0, solid, **HARD); emit(name, 'tri-thatch', 0, straw, **HARD)
    # the head: a sack with a painted face under a hat of straw; the origin is the neck
    cloth, solid, straw = MB(), MB(), MB()
    SACK = hexc('#d9bf8e')
    lathe(cloth, [(0.0, 0.0), (0.05, 0.01), (0.055, 0.04), (0.1, 0.075), (0.125, 0.14), (0.125, 0.2), (0.1, 0.26), (0.05, 0.29), (0.0, 0.3)], 22, SACK, cols=[shade(SACK, f) for f in (0.7, 0.75, 0.8, 0.95, 1.0, 1.03, 1.0, 0.95, 0.9)])
    torus(solid, v3(0, 0.04, 0), 0.056, 0.009, hexc('#3f6fa0'), 14, 5)
    for s in (-1, 1):
        sphere(solid, v3(s * 0.045, 0.185, 0.113), 0.017, hexc('#2a211b'), 9, squash=(1, 1.15, 0.45)); sphere(solid, v3(s * 0.045 + 0.005, 0.191, 0.121), 0.005, hexc('#f5efe2'), 5)
        sphere(solid, v3(s * 0.075, 0.143, 0.1), 0.021, hexc('#e0836a'), 9, squash=(1, 0.8, 0.3))
        tube(solid, [v3(s * 0.025, 0.218, 0.118), v3(s * 0.05, 0.226, 0.112), v3(s * 0.07, 0.217, 0.104)], [0.004] * 3, 5, [hexc('#4a3524')] * 3, [Z0] * 3)
    tube(solid, [v3(-0.05, 0.128, 0.113), v3(-0.026, 0.11, 0.12), v3(0, 0.104, 0.122), v3(0.026, 0.11, 0.12), v3(0.05, 0.128, 0.113)], [0.0045] * 5, 5, [hexc('#4a2a20')] * 5, [Z0] * 5)
    sphere(solid, v3(0, 0.158, 0.126), 0.016, hexc('#d9722e'), 8)
    for k in range(30):                                                       # hair of straw under the hat
        a = 2.0 + k * (math.tau - 1.0) / 30 - 0.9
        if math.sin(a) > 0.75:
            continue
        d = v3(math.cos(a), 0, math.sin(a))
        tube(straw, [d * 0.1 + UP * 0.25, d * 0.145 + UP * 0.2, d * (0.15 + rng.uniform(0, 0.02)) + UP * rng.uniform(0.09, 0.14)], [0.007, 0.006, 0.002], 4, [straw_tone(rng)] * 3, [Z0] * 3)
    M = rot_x(-0.12) @ rot_z(0.09)
    lathe(straw, [(0.265, 0.21), (0.21, 0.228), (0.14, 0.243), (0.135, 0.3), (0.115, 0.36), (0.06, 0.385), (0.0, 0.39)], 30, hexc('#e8cf8f'), cols=[shade(hexc('#e8cf8f'), f) for f in (0.85, 0.98, 0.9, 1.0, 1.05, 1.08, 1.1)], M=M)
    lathe(straw, [(0.0, 0.246), (0.14, 0.236), (0.21, 0.221), (0.265, 0.205)], 30, hexc('#c9ad6c'), M=M @ np.diag([1, 1, 1.0]))
    torus(solid, M @ v3(0, 0.258, 0), 0.14, 0.012, hexc('#3f7f5a'), 24, 5, M=M)
    emit('farmScareHead', 'paint', 0, cloth, sharp_angle=60); emit('farmScareHead', 'solid', 0, solid, **HARD); emit('farmScareHead', 'tri-thatch', 0, straw, **HARD)


# ------------------------------------------------------------------ held in the hands
def tools(emit):
    wood, solid = MB(), MB()                                                  # the hoe: along Y, its head up, the blade to +Z; origin at the upper hand
    hoe(wood, solid, (0, -0.5, 0), (0, 0.72, 0), (0, 0, 1))
    out(emit, 'farmHoe', wood, solid)
    solid = MB()                                                              # the can: origin in the grip on top, the spout to +Z
    G, D = hexc('#4f8a72'), hexc('#3b6b58')
    lathe(solid, [(0.0, -0.33), (0.095, -0.33), (0.1, -0.32), (0.1, -0.13), (0.09, -0.115), (0.09, -0.1), (0.083, -0.1), (0.083, -0.12), (0.08, -0.28), (0.0, -0.28)], 24, G, cols=[D, D, G, shade(G, 1.1), D, shade(G, 1.2), D, shade(D, 0.7), shade(D, 0.5), shade(D, 0.4)])
    for y in (-0.31, -0.15):
        torus(solid, v3(0, y, 0), 0.1, 0.005, shade(G, 1.25), 24, 5)
    tube(solid, [v3(0, -0.12, -0.075), v3(0, -0.03, -0.075), v3(0, 0.0, -0.035), v3(0, 0.0, 0.045), v3(0, -0.04, 0.085), v3(0, -0.11, 0.08)], [0.009, 0.0095, 0.011, 0.011, 0.0095, 0.009], 8, [D] * 6, [Z0] * 6)
    tube(solid, [v3(0, -0.28, 0.085), v3(0, -0.2, 0.18), v3(0, -0.09, 0.28)], [0.026, 0.018, 0.014], 10, [G, shade(G, 1.05), shade(G, 1.1)], [Z0] * 3)
    d = norm(v3(0, 0.74, 0.67))
    M = np.column_stack([v3(1, 0, 0), d, np.cross(v3(1, 0, 0), d)])
    lathe(solid, [(0.014, -0.01), (0.04, 0.03), (0.042, 0.036), (0.0, 0.044)], 16, hexc('#c9a24a'), at=(0, -0.09, 0.28), M=M)
    cylinder(solid, v3(0, -0.13, 0.095), v3(0, -0.12, 0.25), 0.005, 0.005, 5, D)
    out(emit, 'farmCan', None, solid)
    cloth, solid = MB(), MB()
    seed_bag(cloth, solid, v3(0, -0.05, 0), hexc('#e8d9b4'), 1.0)
    emit('farmSeeds', 'paint', 0, cloth, sharp_angle=50); emit('farmSeeds', 'solid', 0, solid, **HARD)
    wood, solid = MB(), MB()                                                  # the ladle: origin where the hand holds it, the bowl below
    pole(wood, v3(0, -0.36, 0), v3(0, 0.1, 0), 0.0105, PEELED, 0.0095, 8)
    lathe(solid, [(0.0, -0.045), (0.035, -0.036), (0.056, -0.012), (0.058, 0.004), (0.052, 0.004), (0.045, -0.018), (0.0, -0.034)], 16, hexc('#5a3b26'), at=(0, -0.37, 0.045), cols=[shade(hexc('#6b472e'), f) for f in (0.7, 0.8, 1.0, 1.15, 0.9, 0.7, 0.6)])
    out(emit, 'farmLadle', wood, solid)
    solid = MB()                                                              # the harvest basket, a hoop over it for the arm
    basket(solid, (0, 0, 0), 0.155, 0.19)
    P = [v3(0.186 * math.cos(math.pi * k / 12), 0.17 + 0.2 * math.sin(math.pi * k / 12), 0) for k in range(13)]
    tube(solid, P, [0.0085] * 13, 6, [shade(hexc('#b98f5a'), 0.85 + 0.15 * (k % 2)) for k in range(13)], [Z0] * 13)
    out(emit, 'farmBasket', None, solid)
    solid = MB()                                                              # a bowl, its foot at the origin; the soup in it is farmSoup
    lathe(solid, [(0.0, 0.0), (0.036, 0.0), (0.039, 0.012), (0.066, 0.035), (0.08, 0.066), (0.075, 0.066), (0.06, 0.036), (0.0, 0.016)], 24, hexc('#dfe6e0'), cols=[hexc('#cfd8d2')] * 3 + [hexc('#e8efe9'), hexc('#4d7fa6'), hexc('#4d7fa6'), hexc('#e8efe9'), hexc('#dfe6e0')])
    out(emit, 'farmBowl', None, solid)
    solid = MB()                                                              # radius 1: the soup in the pot and in the bowl; its colour comes from what is in it
    lathe(solid, [(1.0, 0.0), (0.7, 0.012), (0.35, 0.02), (0.0, 0.022)], 26, (1, 1, 1), cols=[(0.82,) * 3, (0.95,) * 3, (1.0,) * 3, (1.0,) * 3])
    emit('farmSoup', 'paint', 0, solid)


def build_wood_garden(emit):
    soil(emit); bed(emit); shed(emit); trough(emit); stove(emit); arbour(emit); gate(emit)
    hurdle(emit, 'farmHurdle', 1)
    skeps(emit); ladder(emit); crates(emit); scarecrow(emit); tools(emit)
