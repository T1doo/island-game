"""What lies between the flower gate at the water and the trail gate: planks laid in the sand, low lanterns and strings of
lights along them, flower beds ringed with stones, a swing under flowers, a painted boat, and the blue sign for pictures.
Set out by src/world/BayGarden.ts, which plants the beds with plants of the forest pack.
  boardA, boardB    one plank along x, 1.7 x 0.19, its top at y = 0
  stringLights      5 m along z between two hooks at y = 0, sagging 0.42
  photoSign         face 1.74 x 0.46 centred at y = 1.12, words at z = 0.03
"""
import math
import random

import numpy as np
from bay_gate import BRASS, STONE, TEAK, TEAK_D, TILE, TILE_HI, Z3, bloom_on, lantern, sweep
from forest_plants import BOUGAIN, FRANGIPANI
from kit import MB, UP, box, cylinder, hexc, mix, norm, rock, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD
from shore_kit import plate
from skit import PAINT_WHITE as WHITE
from skit import ROPE, lathe, sheet, sphere, torus

GREY = (0.62, 0.55, 0.46)          # wood that has lain in the sun


def boards(emit):
    for name, seed in (('boardA', 1), ('boardB', 2)):
        rng = random.Random(seed)
        wood, solid = MB(), MB()
        L = 0.85 + rng.uniform(-0.03, 0.03)
        box(wood, v3(rng.uniform(-0.02, 0.02), -0.03, 0), (L, 0.03, 0.092), mix(shade(GREY, 1.45), TEAK, 0.12), ch=0.012)
        for sx in (-1, 1):
            for z in (-0.045, 0.045):
                box(solid, v3(sx * 0.66, 0.001, z), (0.007, 0.002, 0.007), shade(BRASS, 0.6), ch=0)
        emit(name, 'tri-wood', 0, wood, **HARD); emit(name, 'solid', 0, solid, **HARD)


def path_lamp(emit):
    """A stone foot, a turned post and a small four-sided lantern under a tiled cap, knee high."""
    rk, wood, solid, glow = MB(), MB(), MB(), MB()
    lathe(rk, [(0.13, -0.15), (0.13, 0.05), (0.115, 0.08), (0.09, 0.1)], 12, STONE)
    lathe(wood, [(0.055, 0.09), (0.06, 0.13), (0.042, 0.18), (0.04, 0.36), (0.06, 0.4)], 12, TEAK)
    lathe(solid, [(0.045, 0.2), (0.052, 0.21), (0.052, 0.23), (0.045, 0.24)], 12, BRASS)
    box(wood, v3(0, 0.415, 0), (0.115, 0.014, 0.115), TEAK, ch=0.005)
    box(glow, v3(0, 0.52, 0), (0.072, 0.088, 0.072), hexc('#ffd9a0'), ch=0.01)
    for sx in (-1, 1):
        for sz in (-1, 1):
            box(wood, v3(sx * 0.085, 0.52, sz * 0.085), (0.011, 0.095, 0.011), TEAK_D, ch=0.003)
    for k in range(4):
        M = rot_y(k * math.pi / 2)
        for y in (0.47, 0.57):
            box(wood, M @ v3(0, y, 0.083), (0.078, 0.005, 0.005), TEAK_D, M=M, ch=0)
        for x in (-0.03, 0.03):
            box(wood, M @ v3(x, 0.52, 0.083), (0.004, 0.09, 0.004), TEAK_D, M=M, ch=0)
    # a hipped roof with corners that turn up
    n = 8
    for k in range(4):
        M = rot_y(k * math.pi / 2)

        def slope(u, v, M=M):
            half = 0.17 * v + 0.012
            x = (2 * u - 1) * half
            return M @ v3(x, 0.74 - 0.125 * v ** 0.6 + 0.035 * abs(2 * u - 1) ** 3 * v * v, half)
        sheet(solid, slope, n, 4, lambda u, v: mix(TILE, TILE_HI, 0.2 + 0.6 * (0.5 + 0.5 * math.cos(u * n * math.pi * 1.0)) * v))
        sheet(solid, lambda u, v, M=M: slope(u, v, M) - UP * 0.012, n, 2, shade(TILE, 0.5), flip=True)
        c = [rot_y(k * math.pi / 2 + math.pi / 4) @ v3(0, 0.745 - 0.125 * v ** 0.6 + 0.035 * v * v, (0.17 * v + 0.012) * 1.414) for v in np.linspace(0, 1.03, 6)]
        tube(solid, c, [0.012] * 6, 5, [TILE_HI] * 6, [Z3] * 6)
    lathe(solid, [(0.02, 0.735), (0.026, 0.75), (0.014, 0.765), (0.02, 0.785), (0.001, 0.81)], 10, BRASS)
    emit('pathLamp', 'rock-lime', 0, rk, **HARD); emit('pathLamp', 'tri-wood', 0, wood, **HARD); emit('pathLamp', 'solid', 0, solid); emit('pathLamp', 'glow', 0, glow)


def light_pole(emit):
    """A bamboo pole with a pennant's hook at y = 3.15, bound with rope, flowers tied to it at hand height."""
    wood, solid, bloom, rk = MB(), MB(), MB(), MB()
    rng = random.Random(4)
    cane = hexc('#c9a862')
    ys = np.linspace(-0.4, 3.3, 9)
    for a, b in zip(ys, ys[1:]):
        r0 = 0.045 - 0.004 * a
        lathe(solid, [(r0 * 1.12, a), (r0 * 0.98, a + 0.02), (r0 * 0.95, b - 0.02), (r0 * 1.1, b)], 10, shade(cane, rng.uniform(0.9, 1.08)))
    lathe(solid, [(0.036, 3.3), (0.03, 3.32), (0.001, 3.325)], 10, shade(cane, 0.7))
    for k in range(6):
        torus(solid, (0, 3.05 + 0.02 * k, 0), 0.04, 0.011, shade(ROPE, 0.9 + 0.05 * (k % 2)), 12, 5)
        torus(solid, (0, 1.42 + 0.02 * k, 0), 0.046, 0.011, shade(ROPE, 0.9 + 0.05 * (k % 2)), 12, 5)
    torus(solid, (0, 3.15, 0.055), 0.025, 0.005, BRASS, 10, 4)
    lathe(rk, [(0.17, -0.12), (0.18, 0.0), (0.14, 0.07), (0.06, 0.09)], 10, STONE)
    spots = [(v3(rng.gauss(0, 0.03), 1.5 + rng.gauss(0, 0.13), rng.gauss(0, 0.03)), 0.11, FRANGIPANI if k % 2 else BOUGAIN) for k in range(14)]
    bloom_on(bloom, rng, spots, [(v3(0, 1.45, 0.03), 0.4)])
    emit('lightPole', 'solid', 0, solid); emit('lightPole', 'leaf-bloom', 0, bloom); emit('lightPole', 'rock-lime', 0, rk, **HARD)


def string_lights(emit):
    solid, glow = MB(), MB()
    at = lambda u: v3(0, -0.42 * (1 - (2 * u - 1) ** 2), -2.5 + 5 * u)
    tube(solid, [at(u) for u in np.linspace(0, 1, 17)], [0.007] * 17, 3, [hexc('#4a3a2c')] * 17, [Z3] * 17, cap=False)
    for k in range(10):
        p = at((k + 0.5) / 10)
        cylinder(solid, p, p - UP * 0.07, 0.012, 0.014, 6, hexc('#7b5c34'))
        sphere(glow, p - UP * 0.11, 0.042, hexc('#ffd9a0'), 7, squash=(1, 1.2, 1))
    emit('stringLights', 'solid', 0, solid); emit('stringLights', 'glow', 0, glow)


def bed(emit):
    """An oval of pale stones round dark earth, 3.6 x 2.2 m; the plants are put in by the game."""
    rng = random.Random(12)
    rk, soil = MB(), MB()
    a, b = 1.8, 1.1
    sheet(soil, lambda u, v: v3(math.cos(math.tau * u) * a * v * 0.98, 0.2 - 0.17 * v ** 3 + 0.012 * math.sin(math.tau * u * 7 + v * 23), math.sin(math.tau * u) * b * v * 0.98), 28, 5,
          lambda u, v: shade((0.3, 0.2, 0.13), 0.85 + 0.3 * abs(math.sin(math.tau * u * 9 + v * 41))), flip=True)
    t = 0.0
    while t < math.tau - 0.1:
        r = rng.uniform(0.15, 0.24)
        ca, sa = math.cos(t), math.sin(t)
        s = rock(rng, (r * 1.15, r * 0.72, r * 0.9), 2, 5, 0.14, (0.86, 0.83, 0.76), 0.2)
        M = rot_y(rng.uniform(0, 6))
        for i in range(len(s.v)):
            s.v[i] = tuple(M @ np.array(s.v[i]) + v3(ca * a, 0.03, sa * b)); s.n[i] = tuple(M @ np.array(s.n[i]))
        rk.merge(s)
        t += r * 1.75 / math.hypot(sa * a, ca * b)
    emit('gardenBed', 'rock-lime', 0, rk); emit('gardenBed', 'solid', 0, soil)


def flower_swing(emit):
    """The frame of a swing with its bar at y = 2.9, where the game hangs the seat: curved posts, a carved beam under a
    small tiled ridge, flowers over all of it and two lanterns."""
    rng = random.Random(21)
    rk, wood, solid, glow, bloom = MB(), MB(), MB(), MB(), MB()
    for sx in (-1, 1):
        for sz in (-1, 1):
            foot, top = v3(sx * 1.34, 0.1, sz * 1.02), v3(sx * 1.2, 3.0, sz * 0.06)
            pts = [foot + (top - foot) * t + v3(sx * 0.1 * math.sin(math.pi * t), 0, -sz * 0.2 * math.sin(math.pi * t)) for t in np.linspace(0, 1, 9)]
            tube(wood, pts, list(np.linspace(0.085, 0.062, 9)), 10, [TEAK] * 9, [Z3] * 9)
            lathe(rk, [(0.19, -0.25), (0.19, 0.12), (0.16, 0.17), (0.11, 0.2)], 14, STONE, at=(foot[0], 0, foot[2]))
            lathe(solid, [(0.09, 0.2), (0.1, 0.21), (0.1, 0.25), (0.088, 0.26)], 14, BRASS, at=(foot[0] + sx * 0.005, 0, foot[2] - sz * 0.02))
        rail = [v3(sx * 1.4, 1.02 + 0.1 * math.cos(math.pi * t), 0.62 * t) for t in np.linspace(-1, 1, 9)]
        tube(wood, rail, [0.036] * 9, 8, [TEAK_D] * 9, [Z3] * 9)
        for z in (-0.3, 0, 0.3):
            cylinder(wood, v3(sx * 1.4, 1.02 + 0.1 * math.cos(math.pi * z / 0.62), z), v3(sx * 1.33, 1.95, z * 0.35), 0.014, 0.014, 6, TEAK_D)
        torus(solid, (sx * 1.34, 1.95, 0), 0.11, 0.013, BRASS, 18, 6, M=rot_z(math.pi / 2))
        # a curl of a wave under each end of the beam
        w = [v3(sx * (1.18 - 0.42 * t), 2.45 + 0.38 * t ** 0.6, 0) for t in np.linspace(0, 1, 8)] + [v3(sx * (0.76 + 0.09 * math.sin(a) * (1 - a / 9)), 2.75 + 0.075 * math.cos(a) * (1 - a / 9), 0) for a in np.linspace(0.3, 5.4, 10)]
        tube(wood, w, list(np.linspace(0.034, 0.014, len(w))), 7, [TEAK] * len(w), [Z3] * len(w))
        lantern(solid, glow, v3(sx * 1.62, 2.9, 0), 0.12, 0.34)
        for x in (sx * 0.3,):                                   # irons that carry the ropes
            torus(solid, (x, 2.9, 0), 0.098, 0.014, shade(BRASS, 0.7), 16, 6, M=rot_z(math.pi / 2))
    cylinder(wood, v3(-1.74, 2.9, 0), v3(1.74, 2.9, 0), 0.08, 0.08, 14, TEAK)
    for sx in (-1, 1):
        sphere(solid, v3(sx * 1.75, 2.9, 0), 0.083, BRASS, 12, squash=(0.45, 1, 1))
    ridge = [v3(1.72 * t, 3.09 + 0.12 * abs(t) ** 3, 0) for t in np.linspace(-1, 1, 21)]
    sweep(wood, [p - UP * 0.05 for p in ridge], [(-0.09, -0.03), (0.09, -0.03), (0.09, 0.02), (-0.09, 0.02)], TEAK_D)
    tube(solid, [p + UP * 0.02 for p in ridge], [0.062 * (1.12 if i % 2 else 0.95) for i in range(21)], 9, [TILE_HI if i % 2 else TILE for i in range(21)], [Z3] * 21)
    spots = []
    for k in range(120):
        x = rng.uniform(-1.6, 1.6)
        if abs(x) < 0.42 and rng.random() < 0.55:
            continue
        spots.append((v3(x, 3.08 + 0.12 * abs(x / 1.72) ** 3 + rng.gauss(0.02, 0.05), rng.gauss(0, 0.09)), 0.17, BOUGAIN if math.sin(x * 2.4 + 0.6) > 0 else FRANGIPANI))
    for sx in (-1, 1):
        for k in range(26):
            t = rng.random() ** 1.4
            spots.append((v3(sx * (1.36 + 0.08 * math.sin(math.pi * t)), 3.0 - 2.7 * t, sx * (0.06 + 0.9 * t)) + v3(rng.gauss(0, 0.05), 0, rng.gauss(0, 0.05)), 0.15, FRANGIPANI if sx > 0 else BOUGAIN))
    bloom_on(bloom, rng, spots, [(v3(rng.uniform(0.5, 1.5) * rng.choice((-1, 1)), 3.02, rng.choice((-0.09, 0.09))), rng.uniform(0.3, 0.62)) for _ in range(12)])
    emit('flowerSwing', 'rock-lime', 0, rk, **HARD); emit('flowerSwing', 'tri-wood', 0, wood); emit('flowerSwing', 'solid', 0, solid)
    emit('flowerSwing', 'glow', 0, glow); emit('flowerSwing', 'leaf-bloom', 0, bloom)


def boat(emit):
    """A clinker-built fishing boat, 4.4 m, bow to +z, drawn up on the sand: painted strakes, thwarts, oars, a net with
    glass floats, a coil of rope and an anchor. The middle thwart is a seat, its top at y = 0.64 so that feet reach the boards."""
    rng = random.Random(33)
    paint, solid, wood = MB(), MB(), MB()
    L, B, D = 2.2, 0.78, 0.62

    def hull(t, s, side, off=0.0):
        """t from stern (-1) to bow (1), s from keel (0) to gunwale (1)."""
        w = B * (1 - max(0, t) ** 2.6) ** 0.75 * (1 - 0.22 * max(0, -t) ** 2)
        y0 = 0.02 + 0.3 * max(0, t) ** 5
        y1 = D * (1 + 0.42 * max(0, t) ** 2.2 + 0.12 * max(0, -t) ** 2)
        x = (w * (s ** 0.55) * (0.86 + 0.14 * s) + off) if s > 0 else off * 0.5
        return v3(side * max(0.012, x), y0 + (y1 - y0) * s ** 1.35, L * (t + 0.05 * s * max(0, t) ** 4))
    ts = np.linspace(-1, 1, 25)
    strakes = 6
    for side in (-1, 1):
        for k in range(strakes):                               # each plank stands a little proud of the one under it
            s0, s1 = k / strakes, (k + 1) / strakes
            mb, col = (solid, WHITE) if k == strakes - 1 else (paint, shade(WHITE, 0.97 - 0.03 * (k % 2)))
            if k < 1:
                mb, col = solid, hexc('#8a3b2e')
            prof = [(s0, 0.024), (s0 + 0.004, 0.026), (s1, 0.008)]
            for (sa, oa), (sb, ob) in zip(prof, prof[1:]):
                sheet(mb, lambda u, v: hull(-1 + 2 * u, sa + (sb - sa) * v, side, oa + (ob - oa) * v), 24, 1, col, flip=side < 0)
        sheet(wood, lambda u, v: hull(-1 + 2 * u, max(v, 0.001), side, -0.014), 24, 6, shade(TEAK, 0.95), flip=side > 0)
        rim = [hull(t, 1, side, 0.012) + UP * 0.012 for t in ts]
        tube(wood, rim, [0.028] * 25, 8, [TEAK] * 25, [Z3] * 25)
        for t in np.linspace(-0.85, 0.8, 12):                  # ribs
            rib = [hull(t, s, side, -0.026) for s in np.linspace(0.02, 0.97, 7)]
            tube(wood, rib, [0.016] * 7, 5, [TEAK_D] * 7, [Z3] * 7)
        cylinder(solid, hull(0.05, 1, side) + UP * 0.02, hull(0.05, 1, side) + UP * 0.13, 0.012, 0.012, 7, BRASS)
        torus(solid, tuple(hull(0.05, 1, side) + UP * 0.16), 0.035, 0.009, BRASS, 12, 5, M=rot_x(math.pi / 2))
    # stern board, stem and keel
    stern = [hull(-1, s, 1, 0.01) for s in np.linspace(0, 1, 8)]
    outline = [v3(p[0], p[1], 0) for p in stern] + [v3(0, D * 1.16, 0)] + [v3(-p[0], p[1], 0) for p in stern[::-1]]
    t0 = MB(); plate(t0, outline, 0.045, WHITE)
    for i in range(len(t0.v)):
        t0.v[i] = tuple(np.array(t0.v[i]) + v3(0, 0, -L - 0.005))
    paint.merge(t0)
    stem = [hull(1, s, 1) * v3(0, 1, 1) + v3(0, 0, 0.02) for s in np.linspace(0, 1, 7)]
    keel = [v3(0, 0.0, -L)] + [v3(0, 0.0, z) for z in np.linspace(-L * 0.6, L * 0.6, 4)] + stem + [stem[-1] + v3(0, 0.1, 0.03)]
    tube(wood, keel, [0.03] * len(keel), 7, [TEAK_D] * len(keel), [Z3] * len(keel))
    torus(solid, tuple(stem[-2] + v3(0, 0, 0.05)), 0.05, 0.011, BRASS, 14, 6, M=rot_x(math.pi / 2))
    for t, y in ((-0.62, 0.45), (-0.05, 0.64), (0.5, 0.47)):
        w = abs(hull(t, 0.72 if y < 0.6 else 0.97, 1)[0])
        box(wood, v3(0, y - 0.017, L * t), (w, 0.017, 0.12), mix(TEAK, GREY, 0.3), ch=0.006)
    # bottom boards from side to side, high enough that the sand she sits in stays under them
    for x in np.arange(-3, 4) * 0.137:
        zs = [L * t for t in np.linspace(-0.98, 0.9, 80) if hull(t, 0.46, 1)[0] > abs(x) + 0.05]
        box(wood, v3(x, 0.21, (zs[0] + zs[-1]) / 2), (0.066, 0.012, (zs[-1] - zs[0]) / 2), shade(mix(TEAK, GREY, 0.45), rng.uniform(0.9, 1.08)), ch=0.005)
    # oars laid along the thwarts
    for sx, turn in ((-1, 0.05), (1, -0.07)):
        a, b = v3(sx * 0.36, 0.5, -1.42), v3(sx * 0.2 + turn, 0.56, 1.1)
        cylinder(wood, a, b, 0.022, 0.019, 8, hexc('#d9b98a'))
        d = norm(b - a)
        sheet(solid, lambda u, v: a - d * (0.62 * v - 0.05) + v3(1, 0, 0) * (2 * u - 1) * 0.075 * (0.45 + 0.55 * math.sin(math.pi * min(1, v * 0.8 + 0.12))) + UP * 0.012, 4, 6, WHITE)
        sheet(solid, lambda u, v: a - d * (0.62 * v - 0.05) + v3(1, 0, 0) * (2 * u - 1) * 0.075 * (0.45 + 0.55 * math.sin(math.pi * min(1, v * 0.8 + 0.12))) - UP * 0.012, 4, 6, WHITE, flip=True)
    # a heap of net in the bow with glass floats, a coil of rope in the stern
    for k in range(46):
        a = rng.uniform(0, math.tau); r = 0.32 * rng.random() ** 0.5
        p = v3(math.cos(a) * r, 0.26 + 0.17 * (1 - r / 0.32) + rng.uniform(-0.03, 0.03), 0.62 + math.sin(a) * r)
        torus(solid, tuple(p), rng.uniform(0.07, 0.14), 0.009, shade(hexc('#4f8f86'), rng.uniform(0.75, 1.2)), 9, 3, M=rot_y(rng.uniform(0, 3)) @ rot_x(rng.uniform(-0.7, 0.7)))
    for x, y, z, r, c in ((-0.2, 0.4, 0.5, 0.085, '#6fc3b0'), (0.02, 0.47, 0.62, 0.1, '#3f8fb0'), (0.22, 0.38, 0.7, 0.08, '#9ed2c0'), (0.06, 0.4, 0.86, 0.07, '#e2a04a')):
        sphere(solid, v3(x, y, z), r, hexc(c), 12, col_top=shade(hexc(c), 1.4))
        for q in range(3):
            torus(solid, (x, y, z), r * 1.02, 0.006, ROPE, 16, 3, M=rot_y(q * 1.05) @ rot_x(math.pi / 2))
    for k in range(9):
        torus(solid, (0.1, 0.13 + 0.028 * (k // 3), -1.5), 0.15 + 0.035 * (k % 3), 0.016, shade(ROPE, 0.88 + 0.06 * (k % 3)), 20, 5)
    # props that keep her level on the sand
    for sx in (-1, 1):
        cylinder(wood, v3(sx * 0.95, -0.12, -0.3), v3(sx * 0.6, 0.36, -0.3), 0.035, 0.03, 8, GREY)
    emit('bayBoat', 'paint', 0, paint); emit('bayBoat', 'solid', 0, solid); emit('bayBoat', 'tri-wood', 0, wood)


def photo_sign(emit):
    """A blue enamel street sign on two white posts, flowers at its feet: people stand beside it for a picture."""
    rng = random.Random(5)
    solid, bloom, rk = MB(), MB(), MB()
    r = 0.06
    corner = lambda w, h, z=0: [v3(sx * (w - r) + r * math.cos(a), sy * (h - r) + r * math.sin(a), z) for sx, sy, a0 in ((1, 1, 0), (-1, 1, math.pi / 2), (-1, -1, math.pi), (1, -1, 1.5 * math.pi)) for a in np.linspace(a0, a0 + math.pi / 2, 6)]
    for w, h, th, col in ((0.92, 0.27, 0.03, WHITE), (0.895, 0.245, 0.044, hexc('#1f62b4'))):
        t = MB(); plate(t, corner(w, h), th, col)
        for i in range(len(t.v)):
            t.v[i] = tuple(np.array(t.v[i]) + v3(0, 1.12, 0))
        solid.merge(t)
    for sx in (-1, 1):
        lathe(solid, [(0.032, -0.3), (0.032, 1.42), (0.045, 1.43), (0.045, 1.46), (0.02, 1.49), (0.036, 1.53), (0.001, 1.57)], 12, WHITE, at=(sx * 0.72, 0, -0.055))
        for y in (0.98, 1.26):
            box(solid, v3(sx * 0.72, y, -0.03), (0.05, 0.016, 0.03), BRASS, ch=0.004)
        for k in range(5):
            a = k * 1.3 + sx
            s = rock(rng, (0.11, 0.075, 0.09), 2, 5, 0.14, (0.86, 0.83, 0.76), 0.2)
            for i in range(len(s.v)):
                s.v[i] = tuple(np.array(s.v[i]) + v3(sx * 0.72 + 0.2 * math.cos(a), 0.01, -0.05 + 0.2 * math.sin(a)))
            rk.merge(s)
    spots = [(v3(sx * 0.74 + rng.gauss(0, 0.14), 0.16 + abs(rng.gauss(0, 0.12)), -0.02 + rng.gauss(0, 0.13)), 0.14, FRANGIPANI if rng.random() < 0.5 else BOUGAIN) for sx in (-1, 1) for _ in range(24)]
    spots += [(v3(0.72 + rng.gauss(0.03, 0.05), 0.3 + 1.05 * rng.random(), -0.09), 0.09, BOUGAIN) for _ in range(18)]
    bloom_on(bloom, rng, spots)
    emit('photoSign', 'solid', 0, solid); emit('photoSign', 'leaf-bloom', 0, bloom); emit('photoSign', 'rock-lime', 0, rk)


def build_garden(emit):
    boards(emit); path_lamp(emit); light_pole(emit); string_lights(emit); bed(emit); flower_swing(emit); boat(emit); photo_sign(emit)
