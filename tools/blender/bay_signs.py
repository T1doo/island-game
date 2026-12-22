"""The map board and the fingerposts of Crescent Bay, in the same teak, brass and sea-green tiles as the trail gate.
What is painted on them (the chart, the names) is laid over in the game by src/world/BaySigns.ts:
  map board   chart 2.4 x 1.9 centred at y = 1.62, face at z = 0.045; title strip 1.5 x 0.24 at y = 2.78
  arm         1.24 long from x = 0.1, 0.2 high; words 0.92 x 0.15 centred at x = 0.62, faces at z = +-0.02
"""
import math
import random

import numpy as np
from bay_gate import BRASS, STONE, TEAK, TEAK_D, TILE, TILE_HI, Z3, bloom_on, bracket, lantern, spandrel, tile_roof
from forest_plants import BOUGAIN, FRANGIPANI
from kit import MB, UP, box, cylinder, hexc, rot_x, shade, tube, v3
from scenery_beach import HARD
from shore_kit import plate
from shore_sport import fan
from skit import PAINT_WHITE, ROPE, lathe, sphere, torus


def map_board(emit):
    rng = random.Random(8)
    rk, wood, solid, glow, bloom = MB(), MB(), MB(), MB(), MB()
    for sx in (-1, 1):
        x = sx * 1.42
        box(rk, v3(x, 0.02, 0), (0.21, 0.3, 0.24), shade(STONE, 0.92), ch=0.035)
        lathe(rk, [(0.17, 0.31), (0.175, 0.35), (0.14, 0.39), (0.13, 0.42)], 20, STONE, at=(x, 0, 0))
        lathe(wood, [(0.105, 0.41), (0.108, 0.47), (0.095, 0.51), (0.09, 3.02)], 16, TEAK, at=(x, 0, 0), cols=[shade(TEAK, 0.95)] * 4)
        for y in (0.5, 2.6):
            lathe(solid, [(0.097, y - 0.022), (0.107, y - 0.016), (0.107, y + 0.016), (0.097, y + 0.022)], 16, BRASS, at=(x, 0, 0))
        for z in (-0.3,):                                      # a strut behind
            tube(wood, [v3(x, 0.95, z * 0.25), v3(x, 0.62, z * 0.6), v3(x, 0.3, z * 1.1)], [0.03, 0.034, 0.04], 8, [TEAK_D] * 3, [Z3] * 3)
    # the panel: boards behind, two frames, brass corners, a sill with shells on it
    for i in range(7):
        box(wood, v3(0, 0.74 + 1.76 * (i + 0.5) / 7, -0.02), (1.3, 1.76 / 14 - 0.003, 0.022), shade(TEAK_D, rng.uniform(0.9, 1.1)), ch=0.005)
    box(solid, v3(0, 1.62, 0.02), (1.215, 0.965, 0.02), hexc('#e9dcb8'), ch=0.004)
    for y in (0.62, 2.62):
        box(wood, v3(0, y, 0.01), (1.34, 0.055, 0.065), TEAK, ch=0.014)
    for sx in (-1, 1):
        box(wood, v3(sx * 1.265, 1.62, 0.01), (0.05, 0.96, 0.06), TEAK, ch=0.014)
        for y in (0.68, 2.56):
            box(solid, v3(sx * 1.24, y, 0.072), (0.085, 0.075, 0.006), BRASS, ch=0.003)
            sphere(solid, v3(sx * 1.24, y, 0.08), 0.016, shade(BRASS, 1.2), 7)
    for sx in (-1, 1):                                          # an inner bead round the chart
        cylinder(solid, v3(sx * 1.21, 0.675, 0.05), v3(sx * 1.21, 2.565, 0.05), 0.009, 0.009, 6, BRASS)
    for y in (0.672, 2.568):
        cylinder(solid, v3(-1.21, y, 0.05), v3(1.21, y, 0.05), 0.009, 0.009, 6, BRASS)
    box(wood, v3(0, 0.555, 0.1), (1.3, 0.018, 0.12), TEAK, ch=0.008)
    fan(solid, v3(-0.95, 0.59, 0.12), 0.07, hexc('#efb9ad'), rot_x(-0.4))
    fan(solid, v3(-0.8, 0.585, 0.15), 0.05, hexc('#f7ead6'), rot_x(-0.3))
    lathe(solid, [(0.045, 0.573), (0.05, 0.6), (0.05, 0.68), (0.03, 0.7), (0.03, 0.72)], 12, hexc('#8fc9bd'), at=(0.98, 0, 0.11))
    # title strip under the roof
    box(wood, v3(0, 2.78, 0.0), (1.36, 0.045, 0.045), TEAK_D, ch=0.01)
    box(wood, v3(0, 2.78, 0.03), (0.8, 0.135, 0.03), (0.3, 0.2, 0.15), ch=0.012)
    for sy in (-1, 1):
        box(solid, v3(0, 2.78 + sy * 0.12, 0.062), (0.77, 0.005, 0.004), BRASS, ch=0)
    for x in (-1.42, -0.71, 0, 0.71, 1.42):
        bracket(wood, solid, x, 2.96, 0, 0.6)
    box(wood, v3(0, 2.97, 0), (1.62, 0.04, 0.06), TEAK, ch=0.01)
    tile_roof(solid, wood, 0, 3.2, 1.9, 0.72, 0.5, 0.2, waves=0.68, laps=4)
    for sx in (-1, 1):
        spandrel(wood, sx * 1.52, 2.9, sx, 0.3, 0.3)
        lantern(solid, glow, v3(sx * 1.74, 3.02, 0.1), 0.13, 0.42)
    # flowers at the right foot, a creeper up that post
    way = [v3(1.55, 0.25, 0.2), v3(1.5, 0.9, 0.12), v3(1.36, 1.6, 0.13), v3(1.52, 2.2, 0.1), v3(1.6, 2.9, 0.2), v3(1.75, 3.25, 0.45)]
    tube(wood, way, [0.02, 0.018, 0.016, 0.013, 0.01, 0.006], 6, [TEAK_D] * 6, [Z3] * 6)
    spots = [(v3(1.5 + rng.gauss(0, 0.14), 0.32, 0.2 + rng.gauss(0, 0.12)), 0.14, BOUGAIN) for _ in range(12)] + [(v3(-1.5 + rng.gauss(0, 0.14), 0.32, 0.2 + rng.gauss(0, 0.12)), 0.14, FRANGIPANI) for _ in range(12)]
    for k in range(46):
        t = rng.random() ** 0.7 * 4.99
        i = int(t)
        spots.append((way[i] + (way[i + 1] - way[i]) * (t - i), 0.06 + 0.035 * t, BOUGAIN))
    bloom_on(bloom, rng, spots, [(v3(rng.uniform(1.3, 1.9), 3.12, 0.68), rng.uniform(0.25, 0.42)) for _ in range(4)])
    emit('mapBoard', 'rock-lime', 0, rk, **HARD); emit('mapBoard', 'tri-wood', 0, wood, **HARD)
    emit('mapBoard', 'solid', 0, solid); emit('mapBoard', 'glow', 0, glow); emit('mapBoard', 'leaf-bloom', 0, bloom)


def finger_post(emit):
    """The post alone, 3 m high; the arms hang between 1.75 and 2.75 m, each turned towards its place."""
    rk, wood, solid = MB(), MB(), MB()
    box(rk, v3(0, 0.0, 0), (0.2, 0.26, 0.2), shade(STONE, 0.92), ch=0.035)
    lathe(rk, [(0.165, 0.25), (0.17, 0.29), (0.13, 0.33), (0.12, 0.36)], 20, STONE)
    lathe(wood, [(0.09, 0.35), (0.092, 0.41), (0.078, 0.46), (0.075, 0.9), (0.07, 2.86)], 16, TEAK, cols=[shade(TEAK, 0.95)] * 5)
    for y in (0.44, 1.6, 2.8):
        lathe(solid, [(0.078, y - 0.022), (0.09, y - 0.016), (0.09, y + 0.016), (0.078, y + 0.022)], 16, BRASS)
    for k in range(9):                                          # rope wound under the arms
        torus(solid, (0, 1.36 + 0.024 * k, 0), 0.08, 0.013, shade(ROPE, 0.9 + 0.04 * (k % 3)), 16, 5)
    # a little tiled cap with a brass gull on it
    lathe(solid, [(0.2, 2.83), (0.215, 2.85), (0.15, 2.92), (0.09, 2.99), (0.035, 3.09), (0.001, 3.11)], 12, TILE, cols=[shade(TILE, 0.7), TILE_HI, TILE, TILE_HI, TILE, TILE_HI])
    for k in range(12):
        a = math.tau * k / 12
        d = v3(math.cos(a), 0, math.sin(a))
        tube(solid, [d * 0.22 + UP * 2.852, d * 0.155 + UP * 2.93, d * 0.095 + UP * 3.0, d * 0.035 + UP * 3.1], [0.017, 0.015, 0.012, 0.007], 5, [TILE_HI] * 4, [Z3] * 4)
    cylinder(solid, v3(0, 3.1, 0), v3(0, 3.26, 0), 0.008, 0.008, 6, BRASS)
    sphere(solid, v3(0, 3.3, 0), 0.05, BRASS, 10, squash=(0.8, 0.75, 1.9))
    sphere(solid, v3(0, 3.345, 0.085), 0.03, BRASS, 8)
    cylinder(solid, v3(0, 3.343, 0.105), v3(0, 3.335, 0.15), 0.01, 0.002, 6, shade(BRASS, 0.7))
    for sx in (-1, 1):
        t = MB()
        for f in (1, -1):
            ids = [t.add(p, UP * f, shade(BRASS, 1.05), (-1, 0)) for p in (v3(sx * 0.02, 3.31, 0.05), v3(sx * 0.16, 3.4, 0.03), v3(sx * 0.32, 3.36, -0.07), v3(sx * 0.15, 3.37, -0.06), v3(sx * 0.02, 3.31, -0.05))]
            for j in range(1, 4):
                t.tri(ids[0], ids[j], ids[j + 1]) if f * sx < 0 else t.tri(ids[0], ids[j + 1], ids[j])
        solid.merge(t)
    emit('fingerPost', 'rock-lime', 0, rk, **HARD); emit('fingerPost', 'tri-wood', 0, wood, **HARD); emit('fingerPost', 'solid', 0, solid)


def arm(emit):
    """A pointing board painted in the tint, with a pale edge, held by a brass collar and two nails."""
    paint, solid = MB(), MB()
    out = lambda e: [v3(0.09, -0.1 - e, 0), v3(1.16 + e * 0.4, -0.1 - e, 0), v3(1.34 + e * 1.4, 0, 0), v3(1.16 + e * 0.4, 0.1 + e, 0), v3(0.09, 0.1 + e, 0), v3(0.125, 0, 0)]
    t = MB(); plate(t, out(0.0), 0.036, PAINT_WHITE); paint.merge(t)
    t = MB(); plate(t, out(0.016), 0.022, hexc('#f1e2bd')); solid.merge(t)
    for x in (0.16, 1.1):
        for z in (-0.02, 0.02):
            sphere(solid, v3(x, 0, z), 0.012, BRASS, 7)
    lathe(solid, [(0.074, -0.075), (0.084, -0.07), (0.084, 0.07), (0.074, 0.075)], 16, BRASS)
    emit('fingerArm', 'paint', 0, paint, **HARD); emit('fingerArm', 'solid', 0, solid, **HARD)
