"""The lookout on the windy cliffs (风之崖观景亭): a timber deck that reaches out over the slope, under a roof like a pair of wings.

windPavilion  +Z looks out to sea. Deck top at y = 0, x -3.8 .. 3.8, z -3.4 .. 5.2; one comes in from behind (z = -3.4, open
              between x -1.5 and 1.5), a step at -0.24. Two benches with backs look out over the front rail: seats at
              x = -1.85 / 1.85, z = 1.15, 0.45 above the deck; the one along the west side has cushions (x = -3.2, z = -0.6)
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, shade, tube, v3
from scenery_beach import out
from scenery_finery import hung_lamp
from scenery_pier import GREY_D, Z0, shingles
from scenery_tent import face
from scenery_tower import beam
from shore_kit import soft
from skit import DARK, IRON, STONE, WARM, WHITE, WOOD_PALE, lathe, sphere, torus

HX, BACK, FRONT = 3.8, -3.4, 5.2
COPPER, SKY, CORAL, SAND = hexc('#6fa39a'), hexc('#4f93a8'), hexc('#e0795f'), hexc('#efdfbe')
HONEY = (1.0, 0.86, 0.66)


def wing(u, v):
    """The roof: u -1 .. 1 across, v 0 (back) .. 1 (front). The middle is a valley, both tips rise and the front lifts to the view."""
    x = u * (HX + 0.95)
    z = BACK - 0.5 + v * (FRONT - BACK + 1.15) + 0.55 * abs(u) ** 2 * (v - 0.35)
    y = 2.72 + 0.62 * v + 1.05 * abs(u) ** 1.7 + 0.35 * v * abs(u) ** 2
    return v3(x, y, z)


def wind_pavilion(emit):
    rng = random.Random(31)
    wood, solid, glow, cloth = MB(), MB(), MB(), MB()
    tone = lambda lo=0.9, hi=1.1: shade(mix(HONEY, (0.8, 0.84, 0.88), rng.random() * 0.55), rng.uniform(lo, hi))
    # ---- the deck: boards towards the view, a broad rim
    n = 40
    for i in range(n):
        x = -HX + 2 * HX * (i + 0.5) / n
        cut = rng.uniform(-1.6, 3.2)
        for a, b in ((BACK, cut), (cut, FRONT)):
            box(wood, v3(x, -0.028 + rng.uniform(-0.002, 0.0), (a + b) / 2), (HX / n - 0.004, 0.028, (b - a) / 2 - 0.003), tone())
    for s in (-1, 1):
        box(wood, v3(s * (HX + 0.035), -0.15, (BACK + FRONT) / 2), (0.035, 0.17, (FRONT - BACK) / 2 + 0.07), shade(HONEY, 0.92))
    for z in (BACK - 0.035, FRONT + 0.035):
        box(wood, v3(0, -0.15, z), (HX, 0.17, 0.035), shade(HONEY, 0.92))
    for x in np.linspace(-3.4, 3.4, 7):
        box(wood, v3(x, -0.2, (BACK + FRONT) / 2), (0.05, 0.14, (FRONT - BACK) / 2 - 0.03), shade(DARK, 1.2))
    # two steps up at the back, of whole planks
    for i, (y, z) in enumerate(((-0.2, BACK - 0.28), (-0.4, BACK - 0.62))):
        box(wood, v3(0, y - 0.05, z), (1.5, 0.05, 0.18), tone())
        for x in (-1.2, 0, 1.2):
            box(wood, v3(x, y - 0.5, z), (0.06, 0.4, 0.13), shade(DARK, 1.1))
    # ---- what carries it: beams, posts on stone feet at the back, long struts that spread from the slope to the front
    for z in (-2.7, 0.4, 3.9):
        box(wood, v3(0, -0.47, z), (HX - 0.05, 0.13, 0.1), shade(DARK, 1.25))
    for x in (-3.0, 0, 3.0):
        for z in (-2.7, 0.4):
            cylinder(wood, v3(x, -6.5, z), v3(x, -0.55, z), 0.15, 0.13, 12, shade(DARK, 1.15))
        for a, b in ((v3(x, -4.6, 0.55), v3(x, -0.58, 3.9)), (v3(x, -3.0, 0.55), v3(x, -0.58, 2.3))):
            beam(wood, a, b, 0.075, 0.1, shade(WARM, 0.9))
        for y in (-0.72, -4.5):
            torus(solid, (x, y, 0.4), 0.155, 0.022, IRON, 16, 5)
    for z in (0.4,):
        for s in (-1, 1):
            beam(wood, v3(s * 3.0, -4.2, z), v3(0, -0.7, z), 0.05, 0.07, shade(DARK, 1.2))
    # ---- four forked posts under the roof
    for sx in (-1, 1):
        for z, v in ((-2.5, 0.12), (3.3, 0.74)):
            foot = v3(sx * 3.05, 0, z)
            lathe(solid, [(0.2, 0), (0.21, 0.05), (0.17, 0.1), (0.15, 0.22), (0.135, 0.24)], 14, shade(STONE, 1.1), at=tuple(foot))
            knee = foot + UP * 1.55
            tube(wood, [foot + UP * 0.2, foot + UP * 0.9, knee], [0.125, 0.115, 0.12], 12, [shade(WARM, 1.0)] * 3, Z0 * 3)
            for r in range(3):
                torus(solid, tuple(knee - UP * (0.1 - 0.045 * r)), 0.128, 0.014, IRON, 14, 4)
            for du, dv in ((0.2, 0.0), (-0.42, 0.0), (0.0, 0.17), (0.0, -0.15)):
                q = wing(sx * (abs(foot[0]) / (HX + 0.95) + du), min(1, max(0, v + dv))) - UP * 0.2
                mid = (knee + q) / 2 + (q - knee) * v3(0.12, -0.06, 0.12)
                tube(wood, [knee - UP * 0.05, mid, q], [0.075, 0.062, 0.05], 9, [shade(WARM, 1.02)] * 3, Z0 * 3)
    # ---- the roof: curved ribs, boards under it, shingles in rows that follow the curve, a copper valley and edge
    us = np.linspace(-1, 1, 13)
    for u in us:
        pts = [wing(u, v) - UP * 0.13 for v in np.linspace(0, 1, 9)]
        tube(wood, pts, [0.05] * 9, 7, [shade(WARM, 1.0)] * 9, Z0 * 9)
    for v in (0.03, 0.27, 0.5, 0.74, 0.97):
        pts = [wing(u, v) - UP * 0.2 for u in np.linspace(-0.98, 0.98, 21)]
        tube(wood, pts, [0.062] * 21, 8, [shade(DARK, 1.35)] * 21, Z0 * 21)
    m = 30                                                                  # boards seen from below
    for i in range(m):
        c = shade(HONEY, rng.uniform(0.78, 1.04))
        u0, u1 = -1 + 2 * i / m, -1 + 2 * (i + 1) / m + 0.004
        face(wood, lambda a, b, u0=u0, u1=u1: wing(u0 + (u1 - u0) * a, b) - UP * 0.075, 1, 8, c)
    grey = lambda rng, t: shade(mix((0.86, 0.9, 0.93), (0.66, 0.66, 0.64), rng.random()), rng.uniform(0.86, 1.08))
    rows, cols = 5, 9
    for sx in (-1, 1):
        for i in range(cols):
            for j in range(1):
                a, b = (i + 0.0) / cols, (i + 1.0) / cols
                # facets from the valley outwards; every one is laid in rows from the eave (front) to the back
                q = [wing(sx * a, 1.0), wing(sx * b, 1.0), wing(sx * b, 0.5), wing(sx * a, 0.5)]
                r = [wing(sx * a, 0.5), wing(sx * b, 0.5), wing(sx * b, 0.0), wing(sx * a, 0.0)]
                for f in (q, r):
                    shingles(wood, [p - UP * 0.02 for p in (f if sx > 0 else [f[1], f[0], f[3], f[2]])], 0.25, 0.2, rng, grey, 0.012)
    edge = [wing(u, 1) for u in np.linspace(-1, 1, 25)] + [wing(1, v) for v in np.linspace(0.9, 0, 10)] + [wing(u, 0) for u in np.linspace(0.92, -1, 24)] + [wing(-1, v) for v in np.linspace(0.1, 1, 10)]
    for a, b in zip(edge, edge[1:]):
        beam(solid, a - UP * 0.045, b - UP * 0.045, 0.022, 0.09, COPPER, 0)
    pts = [wing(0, v) + UP * 0.045 for v in np.linspace(0, 1, 9)]
    for a, b in zip(pts, pts[1:]):
        beam(solid, a, b, 0.13, 0.014, COPPER, 0)
    # ---- the rail: posts, a broad top one can lean on, taut lines that leave the view open
    corners = [v3(-1.6, 0, BACK + 0.1), v3(-HX + 0.1, 0, BACK + 0.1), v3(-HX + 0.1, 0, FRONT - 0.1), v3(HX - 0.1, 0, FRONT - 0.1), v3(HX - 0.1, 0, BACK + 0.1), v3(1.6, 0, BACK + 0.1)]
    for a, b in zip(corners, corners[1:]):
        L = float(np.linalg.norm(b - a))
        k = max(1, round(L / 1.45))
        beam(wood, a + UP * 1.0, b + UP * 1.0, 0.085, 0.026, shade(HONEY, 1.02))
        beam(wood, a + UP * 0.94, b + UP * 0.94, 0.03, 0.035, shade(DARK, 1.4), 0)
        for h in np.linspace(0.14, 0.8, 6):
            cylinder(solid, a + UP * h, b + UP * h, 0.0065, 0.0065, 5, hexc('#b9bfbd'), cap=False)
        for i in range(k + 1):
            p = a + (b - a) * i / k
            box(wood, p + UP * 0.49, (0.045, 0.49, 0.045), shade(WARM, 0.95))
    # ---- seats: two benches towards the sea, a long one along the west side
    def bench(at, turn, half, cushions):
        B = lambda x, y, z: at + turn @ v3(x, y, z)
        for i in range(4):
            beam(wood, B(-half, 0.43, 0.18 - 0.12 * i), B(half, 0.43, 0.18 - 0.12 * i), 0.054, 0.02, shade(HONEY, 0.95 + 0.05 * (i % 2)))
        for i in range(4):
            beam(wood, B(-half, 0.57 + 0.115 * i, -0.24 - 0.03 * i), B(half, 0.57 + 0.115 * i, -0.24 - 0.03 * i), 0.012, 0.045, shade(HONEY, 0.95 + 0.05 * (i % 2)))
        for x in (-half + 0.15, 0, half - 0.15):
            beam(wood, B(x, 0, 0.2), B(x, 0.41, 0.17), 0.032, 0.04, DARK)
            beam(wood, B(x, 0, -0.3), B(x, 1.0, -0.36), 0.032, 0.035, DARK)
            beam(wood, B(x, 0.39, -0.3), B(x, 0.39, 0.22), 0.028, 0.026, DARK)
        for i, c in enumerate(cushions):
            if c is not None:
                x = -half + 0.32 + (2 * half - 0.64) * i / max(1, len(cushions) - 1)
                soft(solid, B(x, 0.65, -0.14), (0.21, 0.19, 0.07), c, e=(0.5, 0.55), seg=(16, 6), M=turn @ rot_x(-0.16), seam=shade(c, 0.8))
    bench(v3(-1.85, 0, 1.15), np.eye(3), 1.15, (SKY, None, SAND))
    bench(v3(1.85, 0, 1.15), np.eye(3), 1.15, (CORAL, None, SKY))
    bench(v3(-3.25, 0, -0.6), rot_y(math.pi / 2), 1.5, (SAND, CORAL, SKY))
    # ---- wind: streamers at the front corners (the chimes under the edge can be rung: play/Chimes.ts)
    for s in (-1, 1):
        base = v3(s * (HX - 0.1), 0, FRONT - 0.1)
        cylinder(wood, base + UP * 0.9, base + UP * 2.65, 0.03, 0.02, 8, WOOD_PALE)
        for i, c in enumerate((CORAL, SAND, SKY)):
            top = base + UP * (2.6 - 0.2 * i)

            def P(u, w, top=top, i=i, s=s):
                l = (1.15 - 0.14 * i) * u
                return top + v3(s * l * 0.93, -0.16 * l - 0.16 * (w - 0.5) * (1 - 0.55 * u) + 0.05 * math.sin(u * 7 + i), -l * 0.3 + 0.07 * math.sin(u * 8 + i * 2) * u)
            for f in (False, True):
                face(cloth, P, 12, 2, c, flip=f)
    # ---- light: two lanterns in the valley, little lamps low on the posts
    for v in (0.3, 0.72):
        hung_lamp(solid, glow, wing(0, v) - UP * 0.62, 1.05, 0.2)
    # a small stand with a carved board that names the wind of the day
    box(wood, v3(2.95, 0.42, 4.55), (0.05, 0.42, 0.05), DARK)
    M = rot_y(0.0) @ rot_x(-0.55)
    box(wood, v3(2.95, 0.88, 4.52), (0.42, 0.025, 0.27), HONEY, M=rot_x(0.4))
    lathe(solid, [(0.001, 0.0), (0.2, 0.004), (0.2, 0.014), (0.001, 0.016)], 28, hexc('#d8b45a'), at=(2.95, 0.905, 4.52), M=rot_x(0.4))
    for k in range(8):
        a = k * math.pi / 4
        l = 0.17 if k % 2 == 0 else 0.1
        p = v3(2.95, 0.905, 4.52) + rot_x(0.4) @ v3(0, 0.02, 0)
        beam(solid, p, p + rot_x(0.4) @ v3(math.cos(a) * l, 0, math.sin(a) * l), 0.012, 0.005, hexc('#7a3b2a') if k % 2 == 0 else IRON, 0)
    emit('windPavilion', 'glow', 0, glow)
    out(emit, 'windPavilion', tri_planks=wood, solid=solid, cloth=cloth)
