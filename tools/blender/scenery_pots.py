"""Catching crabs from the old pier.

potDavit   stands on the deck at the edge of the pier, +X over the water, the player on the -X side: a post with an arm, the
           rope over two sheaves down to a cleat at (-0.09, 0.98, 0); the pot hangs from (1.22, 1.9, 0). A rest for the pot at
           (-0.12, 0.09, 0.85), a tub of sea water beside it at (-0.12, 0, 1.56): water at y = 0.31, 0.29 across
crabTrap   the pot, standing on the origin, its rope made fast to the ring at y = 0.66
potBuoy    a float on a staff with a pennant, the water line at y = 0; its foot at y = -0.52
potRope    one metre of rope hanging from the origin
crab       standing on the origin, looking to +Z, its shell 0.16 m wide
"""
import math
import random

import numpy as np
from bay_gate import BRASS, Z3
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import out
from scenery_pier import crab_pot
from scenery_tower import beam
from skit import DARK, IRON, PAINT_WHITE, ROPE, WARM, lathe, sheet, sphere, torus

ORANGE, TEAL, BLACK = hexc('#e9862f'), hexc('#3f8f96'), hexc('#1d2226')


def cord(mb, pts, r=0.011, col=ROPE):
    pts = [np.array(p, dtype=float) for p in pts]
    tube(mb, pts, [r] * len(pts), 6, [shade(col, 0.92 + 0.12 * (i % 2)) for i in range(len(pts))], [Z3] * len(pts))


def sheave(wood, solid, c, r=0.055):
    """A pulley between two wooden cheeks, turning about Z."""
    for s in (-1, 1):
        lathe(wood, [(0.001, -0.011), (r * 1.15, -0.011), (r * 1.25, -0.004), (r * 1.25, 0.004), (r * 1.15, 0.011), (0.001, 0.011)], 18, shade(WARM, 0.82), at=tuple(c + v3(0, 0, s * 0.031)), M=rot_x(math.pi / 2))
        cylinder(solid, c + v3(0, 0, s * 0.04), c + v3(0, 0, s * 0.052), 0.015, 0.012, 8, BRASS)
    torus(solid, tuple(c), r * 0.8, 0.013, IRON, 18, 6, M=rot_x(math.pi / 2))


def davit(emit):
    rng = random.Random(21)
    wood, solid = MB(), MB()
    # ---- the post in an iron shoe, bolted to the deck; a turned cap
    box(solid, v3(0, 0.012, 0), (0.13, 0.012, 0.13), IRON)
    for sx in (-1, 1):
        for sz in (-1, 1):
            cylinder(solid, v3(sx * 0.1, 0.02, sz * 0.1), v3(sx * 0.1, 0.038, sz * 0.1), 0.014, 0.011, 6, shade(IRON, 1.5))
    box(solid, v3(0, 0.1, 0), (0.073, 0.085, 0.073), IRON)
    box(wood, v3(0, 1.13, 0), (0.062, 1.11, 0.062), shade(WARM, 0.92))
    lathe(solid, [(0.001, 2.235), (0.085, 2.235), (0.095, 2.25), (0.085, 2.27), (0.04, 2.3), (0.001, 2.315)], 16, TEAL)
    for y in (1.36, 2.0):
        box(solid, v3(0, y, 0), (0.068, 0.018, 0.068), IRON)
    # ---- the arm in two halves that clasp the post, a brace below
    for s in (-1, 1):
        beam(wood, v3(-0.2, 2.09, s * 0.083), v3(1.36, 2.17, s * 0.045), 0.02, 0.05, shade(WARM, 0.98 - 0.05 * s))
        cylinder(solid, v3(0, 2.1, s * 0.1), v3(0, 2.1, s * 0.115), 0.02, 0.016, 8, IRON)
    beam(wood, v3(0.05, 1.42, 0), v3(0.8, 2.09, 0), 0.026, 0.036, shade(WARM, 0.85))
    for x in (0.55, 1.34):
        beam(wood, v3(x, 2.13, -0.06), v3(x, 2.13, 0.06), 0.02, 0.04, DARK)
    for k in range(4):                                                      # whipped with cord at the end
        torus(solid, (1.27 - 0.022 * k, 2.166, 0), 0.075, 0.011, shade(ROPE, 0.85 + 0.08 * (k % 2)), 16, 5, M=rot_z(math.pi / 2))
    A, B = v3(1.17, 2.03, 0), v3(-0.13, 1.97, 0)
    sheave(wood, solid, A); sheave(wood, solid, B)
    for c in (A, B):
        box(solid, c + v3(0, 0.085, 0), (0.01, 0.045, 0.042), IRON)
    # ---- the rope: from the pot's side over both sheaves and down to the cleat, the rest in a coil
    cord(solid, [A + v3(0.052, -0.02, 0), A + v3(0.045, 0.035, 0), A + v3(0, 0.056, 0), v3(0.5, 2.055, 0), B + v3(0, 0.056, 0), B + v3(-0.045, 0.035, 0), B + v3(-0.054, -0.02, 0), v3(-0.165, 1.5, 0), v3(-0.128, 1.02, 0)])
    box(solid, v3(-0.075, 0.98, 0), (0.014, 0.03, 0.02), IRON)
    tube(solid, [v3(-0.105, 0.86, 0), v3(-0.098, 0.92, 0), v3(-0.096, 1.04, 0), v3(-0.105, 1.1, 0)], [0.01, 0.014, 0.014, 0.01], 8, [IRON] * 4, [Z3] * 4)
    for k in range(4):
        cord(solid, [v3(-0.112, 1.05 - 0.006 * k, 0.022 - 0.01 * k), v3(-0.124, 0.98, (-1) ** k * 0.02), v3(-0.112, 0.905 + 0.006 * k, -0.018 + 0.01 * k)], 0.01)
    for k in range(5):
        torus(solid, (-0.118 - 0.014 * k, 0.77 - 0.008 * (k % 2), 0.002 * k), 0.12 + 0.01 * ((k * 2) % 3), 0.0115, shade(ROPE, 0.82 + 0.07 * (k % 3)), 22, 5, M=rot_z(math.pi / 2))
    # ---- an iron ring on the side that holds the staff of the buoy
    tube(solid, [v3(0, 0.62, 0.06), v3(0, 0.62, 0.12)], [0.009] * 2, 6, [IRON] * 2, [Z3] * 2)
    torus(solid, (0, 0.62, 0.17), 0.05, 0.009, IRON, 16, 5)
    # ---- the rest for the pot
    for s in (-1, 1):
        box(wood, v3(-0.12, 0.062, 0.85 + s * 0.2), (0.34, 0.03, 0.035), shade(WARM, 0.86 + 0.06 * s))
        box(wood, v3(-0.12 + s * 0.3, 0.017, 0.85), (0.035, 0.017, 0.3), DARK)
        box(wood, v3(-0.12 + s * 0.31, 0.105, 0.85), (0.018, 0.016, 0.24), shade(WARM, 0.8))
    # ---- the tub: staves, hoops, two of them longer and bored for a rope handle
    c = v3(-0.12, 0, 1.56)
    n = 18
    for i in range(n):
        a = math.tau * i / n
        M = rot_y(-a)
        ear = i in (0, n // 2)
        h = 0.5 if ear else 0.4
        lean = math.atan(0.036 / 0.4)
        box(wood, c + M @ v3(0.292 + 0.09 * h / 2, h / 2, 0), (0.013, h / 2, 0.0535), shade(WARM, 0.82 + 0.16 * rng.random()), M=M @ rot_z(-lean))
        if ear:
            o = c + M @ v3(0.325, 0.45, 0)
            t = M @ v3(0, 0, 1)
            cord(solid, [o + M @ v3(-0.02, 0, 0) - t * 0.03, o + M @ v3(0.05, 0.02, 0) - t * 0.035, o + M @ v3(0.075, 0.015, 0), o + M @ v3(0.05, 0.02, 0) + t * 0.035, o + M @ v3(-0.02, 0, 0) + t * 0.03], 0.012)
    for y, r in ((0.07, 0.316), (0.3, 0.337)):
        lathe(solid, [(r - 0.006, y - 0.016), (r + 0.004, y - 0.016), (r + 0.006, y + 0.016), (r - 0.004, y + 0.016)], 28, IRON, at=(c[0], 0, c[2]))
    lathe(solid, [(0.3, 0.31), (0.2, 0.312), (0.001, 0.313)], 24, hexc('#2f6f74'), at=(c[0], 0, c[2]), cols=[hexc('#27595e'), hexc('#3a7f83'), hexc('#4a9195')])
    for i in range(7):                                                      # a few ribbons of weed afloat along the rim
        a = 2.3 + 0.32 * i
        p = c + v3(math.cos(a) * 0.23, 0.319, math.sin(a) * 0.23)
        t = v3(-math.sin(a + 0.5), 0, math.cos(a + 0.5))
        tube(solid, [p - t * 0.07, p + v3(0.012, 0.004, 0), p + t * 0.08], [0.004, 0.012, 0.003], 5, [shade(hexc('#5d7a35'), 0.8 + 0.1 * (i % 4))] * 3, [Z3] * 3)
    out(emit, 'potDavit', tri_planks=wood, solid=solid)


def trap(emit):
    wood, net, solid = MB(), MB(), MB()
    crab_pot(wood, net, solid, v3(0, 0, 0), np.eye(3))
    for z in (-0.3, 0.3):
        for x in (-0.12, 0.12):
            cord(solid, [v3(x, 0.32, z), v3(x * 0.6, 0.46, z * 0.66), v3(0, 0.63, 0)], 0.007)
        torus(solid, (0, 0.17, z * 1.02), 0.085, 0.008, IRON, 18, 5, M=rot_x(math.pi / 2))      # the way in
    torus(solid, (0, 0.655, 0), 0.026, 0.0065, IRON, 16, 6, M=rot_x(math.pi / 2))
    for x in (-0.17, 0.17):                                                 # two weights on the floor
        box(solid, v3(x, 0.045, 0.12), (0.035, 0.018, 0.09), shade(IRON, 0.8))
    out(emit, 'crabTrap', tri_planks=wood, net=net, solid=solid)


def buoy(emit):
    solid = MB()
    cylinder(solid, v3(0, -0.5, 0), v3(0, 1.0, 0), 0.0125, 0.0095, 8, hexc('#d9b36c'))
    lathe(solid, [(0.001, -0.52), (0.034, -0.515), (0.038, -0.46), (0.034, -0.4), (0.014, -0.39)], 14, IRON)
    prof, cols = [], []
    for k in range(17):
        t = k / 16
        y = -0.15 + 0.31 * t
        prof.append((0.018 + 0.088 * math.sin(math.pi * min(1, max(0, 0.04 + 0.92 * t))) ** 0.55, y))
        cols.append(PAINT_WHITE if 0.42 < t < 0.68 else ORANGE)
    lathe(solid, [(0.001, -0.152)] + prof + [(0.001, 0.162)], 20, ORANGE, cols=[ORANGE] + cols + [ORANGE])
    for y in (-0.165, 0.175):
        torus(solid, (0, y, 0), 0.016, 0.007, ROPE, 12, 5)
    for flip in (False, True):
        sheet(solid, lambda u, v: v3(0.012 + 0.3 * u, 0.97 - 0.2 * v * (1 - 0.75 * u) - 0.045 * u - 0.03 * u * u, 0.02 * math.sin(u * 5)), 7, 3, lambda u, v: BLACK if u < 0.45 else ORANGE, flip=flip, flat=True)
    sphere(solid, v3(0, 1.005, 0), 0.016, BRASS, 8)
    out(emit, 'potBuoy', solid=solid)


def line(emit):
    solid = MB()
    cylinder(solid, v3(0, 0, 0), v3(0, -1, 0), 0.0095, 0.0095, 7, ROPE, cap=False)
    out(emit, 'potRope', solid=solid)


def crab(emit):
    mb = MB()
    back, rim, pale, tip = hexc('#8d3d24'), hexc('#d2713a'), hexc('#ecd2a8'), hexc('#3a2018')
    H = 0.034

    def edge(a):
        """The outline of the shell: broad, teeth along both front sides, flatter behind."""
        x, z = math.cos(a), math.sin(a)
        k = 1.0
        if z > 0.05 and abs(x) > 0.28:
            k += 0.045 * abs(math.sin(a * 13))
        k += 0.03 * max(0, abs(x) - 0.93) * 10
        return x * 0.08 * k, (0.052 if z > 0 else 0.046) * z * k * (1.0 if z > 0 else 0.94)

    def top(u, v):
        x, z = edge(u * math.tau)
        lump = 0.0035 * math.sin(x * 210) * math.cos(z * 190) * v * (1 - v) * 4
        return v3(x * v, H + 0.024 * (1 - v ** 2.6) + lump, z * v)

    def paint(u, v):
        x, z = edge(u * math.tau)
        spots = max(0, math.sin(x * v * 330 + 1.1) * math.sin(z * v * 370 + 0.4)) ** 3
        return mix(mix(back, rim, max(0, v - 0.35) / 0.65), pale, 0.55 * spots)
    sheet(mb, top, 52, 9, paint, flip=True)
    sheet(mb, lambda u, v: v3(edge(u * math.tau)[0] * v, H - 0.017 * (1 - v ** 3), edge(u * math.tau)[1] * v), 52, 5, lambda u, v: mix(pale, rim, v ** 4))
    for s in (-1, 1):
        # eyes on short stalks, feelers between them
        cylinder(mb, v3(s * 0.017, H + 0.004, 0.049), v3(s * 0.021, H + 0.017, 0.056), 0.0035, 0.003, 6, rim)
        sphere(mb, v3(s * 0.0215, H + 0.02, 0.0575), 0.0055, hexc('#0d0b0a'), 8)
        tube(mb, [v3(s * 0.007, H + 0.004, 0.05), v3(s * 0.011, H + 0.016, 0.066), v3(s * 0.02, H + 0.018, 0.08)], [0.0014, 0.001, 0.0005], 4, [rim] * 3, [Z3] * 3)
        # four legs on each side: up from the shell, over the knee, down to a dark tip; the last pair is flat like an oar
        for k in range(4):
            a = 0.42 - 0.42 * k
            d = v3(s * math.cos(a), 0, math.sin(a))
            r = 0.0068 - 0.0004 * k
            o = v3(s * 0.052, H - 0.004, 0.024 - 0.021 * k)
            reach = (0.1, 0.108, 0.104, 0.086)[k]
            pts = [o, o + d * reach * 0.42 + UP * 0.02, o + d * reach * 0.52 + UP * 0.017, o + d * reach * 0.82 - UP * 0.012, v3(*(o + d * reach)) * v3(1, 0, 1) + UP * 0.002]
            tube(mb, pts, [r, r * 1.05, r * 0.8, r * 0.6, 0.0012], 7, [rim, mix(rim, back, 0.5), rim, mix(rim, pale, 0.4), tip], [Z3] * 5)
        # the claws, one bigger than the other
        b = 1.16 if s > 0 else 0.94
        q0, q1, q2 = v3(s * 0.044, H - 0.004, 0.036), v3(s * 0.088, H + 0.004, 0.062), v3(s * 0.082, H + 0.003, 0.088)
        tube(mb, [q0, (q0 + q1) / 2 + UP * 0.004, q1, q2], [0.0085 * b, 0.0115 * b, 0.0105 * b, 0.009 * b], 9, [rim, mix(rim, back, 0.4), mix(rim, back, 0.3), rim], [Z3] * 4)
        way = norm(v3(-s * 0.62, 0.05, 0.78))
        side = norm(np.cross(UP, way))
        m = q2 + way * 0.02 * b
        pts = [q2, m, q2 + way * 0.036 * b]
        tube(mb, pts, [0.0085 * b, 0.0165 * b, 0.0125 * b], 10, [rim, mix(back, rim, 0.35), rim], [Z3] * 3)
        for g, size in ((1, 1.0), (-1, 0.82)):
            e = q2 + way * 0.033 * b + side * g * 0.007 * b
            tube(mb, [e, e + way * 0.017 * b + side * g * 0.0065 * b, e + way * 0.036 * b * size + side * g * 0.0005], [0.0078 * b * size, 0.0062 * b * size, 0.0012], 7, [rim, mix(rim, pale, 0.5), tip], [Z3] * 3)
    out(emit, 'crab', solid=mb)


def build_pots(emit):
    davit(emit)
    trap(emit)
    buoy(emit)
    line(emit)
    crab(emit)
