"""The lighthouse on the lagoon spit: a tower one walks into, up a winding stair to the lamp room and out on the gallery.

Angles are measured from +Z towards +X (x = sin a, z = cos a); the door is at a = 0. Heights the game needs
(src/game/play/Lighthouse.ts repeats them): ground floor F, lamp room and gallery G, middle of the lens LENS.
"""
import math

import numpy as np
from kit import MB, UP, box, cylinder, hexc, norm, rot_x, rot_y, rot_z, shade, v3
from scenery_beach import HARD, out
from scenery_tower import GOLD, beam
from skit import DARK, IRON, PAINT_WHITE, RED, ROPE, WARM, lathe, rope, sphere, torus

F, G, LENS, TOP = 1.0, 13.6, 15.45, 16.5
SEG, ROWS, WALL = 32, 24, 0.28
WELL = 0.62                                   # open middle of the stair
N, TURN, A0 = 70, math.radians(12.7), math.radians(40)
END = A0 + N * TURN
OPEN = END - math.radians(165)                # the floor of the lamp room is open from here to END
STONE = (0.72, 0.7, 0.66)
GREEN = hexc('#2f5d57')


def R(y):
    """Outer radius of the tower."""
    t = min(1.0, max(0.0, (y - F) / (G - F)))
    return 2.95 - 0.8 * t ** 0.75


def at(a, r, y):
    return v3(math.sin(a) * r, y, math.cos(a) * r)


def wedge(mb, a0, a1, r0, r1, y0, y1, col, top=None, arc=1):
    """A slab between two angles and two radii."""
    top = top or col
    for i in range(arc):
        b0, b1 = a0 + (a1 - a0) * i / arc, a0 + (a1 - a0) * (i + 1) / arc
        am = (b0 + b1) / 2
        o, d = at(am, 1, 0), v3(math.cos(am), 0, -math.sin(am))
        c = [at(b0, r0, 0), at(b1, r0, 0), at(b1, r1, 0), at(b0, r1, 0)]
        g = 20 + 10 * ((i * 7 + int(a0 * 50)) % 6)

        def face(ps, n, k):
            ids = [mb.add(p, n, k, (0, 0), (0.0, 0.0), (g + float(np.dot(p, o)), float(np.dot(p, d)) + g)) for p in ps]
            nn = np.cross(ps[1] - ps[0], ps[2] - ps[0])
            mb.quad(*(ids if float(np.dot(nn, n)) > 0 else ids[::-1]))
        lo, hi = UP * y0, UP * y1
        face([p + hi for p in c], UP, top)
        face([p + lo for p in c], -UP, shade(col, 0.6))
        face([c[0] + lo, c[1] + lo, c[1] + hi, c[0] + hi], -o, shade(col, 0.85))
        face([c[2] + lo, c[3] + lo, c[3] + hi, c[2] + hi], o, shade(col, 0.9))
        if i == 0:
            face([c[3] + lo, c[0] + lo, c[0] + hi, c[3] + hi], -d, shade(col, 0.92))
        if i == arc - 1:
            face([c[1] + lo, c[2] + lo, c[2] + hi, c[1] + hi], d, shade(col, 0.92))


def lighthouse(emit):
    rk, solid, shell, wood, glow = MB(), MB(), MB(), MB(), MB()

    # ---- plinth of dressed stone, two courses, and the steps up to the door
    lathe(rk, [(3.75, -1.6), (3.7, 0.42), (3.62, 0.46), (3.55, 0.5), (3.5, F - 0.06), (3.44, F), (0.05, F)], 24, STONE,
          cols=[shade(STONE, 0.6), shade(STONE, 0.95), STONE, shade(STONE, 0.85), shade(STONE, 0.98), shade(STONE, 1.08), shade(STONE, 0.9)])
    for k in range(5):
        y = F - 0.2 * k
        box(rk, v3(0, (y - 1.2) / 2 - 0.1, 3.4 + 0.3 * k), (0.95 + 0.0 * k, (y + 1.4) / 2, 0.17), shade(STONE, 1.05 - 0.04 * (k % 2)))
    for s in (-1, 1):
        for k in range(2):
            z = 3.5 + 1.15 * k
            y = F - 0.78 * k
            box(solid, v3(s * 0.98, y + 0.42, z), (0.035, 0.5, 0.035), IRON)
            sphere(solid, v3(s * 0.98, y + 0.95, z), 0.06, GOLD, 8)
        beam(solid, v3(s * 0.98, F + 0.86, 3.5), v3(s * 0.98, F + 0.08, 4.65), 0.022, 0.022, IRON, ch=0)

    # ---- the wall, inside and out, with a real doorway and windows along the stair
    holes = {}
    for i in (SEG - 1, 0):
        for j in range(4):
            holes[(i, j)] = 'door'
    windows = []
    for a, y in ((95, 3.9), (180, 5.0), (285, 6.6), (30, 7.7), (130, 9.2), (225, 10.3), (320, 11.8)):
        i, j = int(round(a / 360 * SEG)) % SEG, int(round((y - F) / (G - F) * ROWS))
        holes[(i, j)] = holes[(i, j + 1)] = 'window'
        windows.append((i, j))
    Y = lambda j: F + (G - F) * j / ROWS
    ang = lambda i: math.tau * i / SEG
    BANDS = 6
    for j in range(ROWS):
        red = int(j * BANDS / ROWS) % 2 == 1
        for i in range(SEG):
            if (i, j) in holes:
                continue
            for r_, sg in ((0.0, 1), (WALL, -1)):
                ids = []
                for (di, dj) in ((0, 0), (1, 0), (1, 1), (0, 1)):
                    a, y = ang(i + di), Y(j + dj)
                    n = norm(at(a, 1, 0) + UP * 0.06) * sg
                    if sg > 0:
                        col = hexc('#c9392c') if red else PAINT_WHITE
                        col = shade(col, 0.97 + 0.03 * math.sin(((i + di) % SEG) * 1.7 + (j + dj) * 1.3) - (0.1 if j + dj == 0 else 0))
                    else:
                        col = shade(hexc('#e9e2d2'), 0.97) if j >= 2 else hexc('#7fa39b')     # a painted dado round the ground floor
                    ids.append(shell.add(at(a, R(y) - r_, y), n, col))
                shell.quad(*(ids if sg > 0 else ids[::-1]))
    for (i, j) in holes:                                          # reveals where a hole meets the wall
        for (di, dj, ps) in ((-1, 0, ((0, 0), (0, 1))), (1, 0, ((1, 1), (1, 0))), (0, 1, ((0, 1), (1, 1))), (0, -1, ((1, 0), (0, 0)))):
            if ((i + di) % SEG, j + dj) in holes or (dj == -1 and j == 0):
                continue
            (p, q) = ps
            A = [at(ang(i + e[0]), R(Y(j + e[1])) - r_, Y(j + e[1])) for e, r_ in ((p, 0), (q, 0), (q, WALL), (p, WALL))]
            mid = at(ang(i + 0.5), R(Y(j + 0.5)), Y(j + 0.5))
            n = np.cross(A[1] - A[0], A[2] - A[0]); n = norm(n)
            if float(np.dot(n, mid - A[0])) < 0:
                n = -n
            ids = [shell.add(p_, n, shade(PAINT_WHITE, 0.9)) for p_ in A]
            nn = np.cross(A[1] - A[0], A[2] - A[0])
            shell.quad(*(ids if float(np.dot(nn, n)) > 0 else ids[::-1]))
    for k in range(1, BANDS):                                     # a drip course at every change of colour
        y = F + (G - F) * k / BANDS
        lathe(solid, [(R(y) - 0.01, y - 0.05), (R(y) + 0.045, y - 0.025), (R(y) + 0.045, y + 0.02), (R(y) - 0.01, y + 0.06)], SEG, shade(PAINT_WHITE, 0.96))
    for (i, j) in windows:
        a, y0, y1 = ang(i + 0.5), Y(j), Y(j + 2)
        M = rot_y(a)
        r = R((y0 + y1) / 2)
        w = r * math.sin(math.pi / SEG)
        q = lambda x, y, z: M @ v3(x, 0, r + z) + UP * y
        for s in (-1, 1):
            box(solid, q(s * (w + 0.05), (y0 + y1) / 2, 0.02), (0.06, (y1 - y0) / 2 + 0.06, 0.06), PAINT_WHITE, M=M)
        box(solid, q(0, y1 + 0.06, 0.03), (w + 0.16, 0.075, 0.09), PAINT_WHITE, M=M)
        box(solid, q(0, y0 - 0.05, 0.05), (w + 0.18, 0.055, 0.13), PAINT_WHITE, M=M)
        for (x, y, hx, hy) in ((0, (y0 + y1) / 2, 0.016, (y1 - y0) / 2), (0, (y0 + y1) / 2, w, 0.016), (0, y0 + 0.02, w, 0.03), (0, y1 - 0.02, w, 0.03)):
            box(solid, q(x, y, -0.12), (hx, hy, 0.02), GREEN, M=M, ch=0)
    # door frame, the leaf standing open against the wall, a lamp and the year over the door
    dw, dy = 2 * R(F) * math.sin(math.pi / SEG) * 0.99, Y(4)
    for s in (-1, 1):
        box(rk, v3(s * (dw + 0.09), (F + dy) / 2, R(F) - 0.07), (0.13, (dy - F) / 2, 0.2), shade(STONE, 1.06))
    box(rk, v3(0, dy + 0.13, R(F) - 0.06), (dw + 0.32, 0.14, 0.24), shade(STONE, 1.1))
    box(rk, v3(0, dy + 0.3, R(F) - 0.05), (0.3, 0.07, 0.2), shade(STONE, 1.02))
    ha = 0.62
    h = v3(-dw - 0.1, 0, R(F) + 0.14)
    M = rot_y(math.pi - ha)
    for i in range(6):
        box(wood, h + M @ v3(0.09 + i * 0.18, 0, 0) + UP * ((F + dy) / 2 + 0.02), (0.086, (dy - F) / 2 - 0.05, 0.03), shade((0.5, 0.72, 0.7), 0.92 + 0.05 * (i % 3)), M=M)
    for y in (F + 0.35, dy - 0.4):
        box(solid, h + M @ v3(0.5, 0, 0.0) + UP * y, (0.46, 0.04, 0.045), IRON, M=M)
    sphere(solid, h + M @ v3(0.98, 0, 0.06) + UP * (F + 1.02), 0.04, GOLD, 8)
    lathe(glow, [(0.0, dy + 0.52), (0.09, dy + 0.55), (0.1, dy + 0.7), (0.0, dy + 0.78)], 8, hexc('#ffd98f'), at=(0, 0, R(F) + 0.24))
    lathe(solid, [(0.15, dy + 0.78), (0.04, dy + 0.9), (0.0, dy + 0.92)], 8, IRON, at=(0, 0, R(F) + 0.24), cap=True)
    beam(solid, v3(0, dy + 0.9, R(F) - 0.2), v3(0, dy + 0.9, R(F) + 0.24), 0.018, 0.018, IRON, ch=0)

    # ---- inside: a floor of boards, the winding stair with its rail
    for k in range(12):
        z = -2.55 + (k + 0.5) * 0.425
        hx = math.sqrt(max(0.01, (R(F) - WALL + 0.06) ** 2 - (abs(z) + 0.1) ** 2)) if abs(z) < 2.6 else 0.3
        box(wood, v3(0, F + 0.012, z), (hx, 0.012, 0.208), shade(WARM, 0.85 + 0.12 * ((k * 5) % 4) / 3))
    rise = (G - F) / N
    for k in range(N):
        a0, y = A0 + k * TURN, F + rise * (k + 1)
        rin = R(y) - WALL + 0.03
        last = k == N - 1
        if not last:
            wedge(wood, a0 - 0.02, a0 + TURN + 0.015, WELL - 0.03, rin, y - 0.05, y, shade(WARM, 0.86 + 0.14 * ((k * 5) % 4) / 3))
        wedge(solid, a0, a0 + 0.012, WELL, rin, y - rise - 0.0, y - 0.05, shade(PAINT_WHITE, 0.8))
        # iron string under the inner ends
        beam(solid, at(a0, WELL, y - 0.14), at(a0 + TURN, WELL, y - 0.14 + rise), 0.02, 0.09, IRON, ch=0)
        cylinder(solid, at(a0 + TURN / 2, WELL, y - 0.03), at(a0 + TURN / 2, WELL, y + 0.93), 0.012, 0.012, 5, IRON, cap=False)
        beam(wood, at(a0 - 0.01, WELL, y + 0.93 - rise / 2), at(a0 + TURN + 0.01, WELL, y + 0.93 + rise / 2), 0.032, 0.025, shade(WARM, 0.9))
        # a rope along the wall as the outer handrail
        if k < N - 5:
            hr = lambda kk: at(A0 + kk * TURN, R(F + rise * (kk + 1) + 0.9) - WALL - 0.075, F + rise * (kk + 1) + 0.88 - 0.035 * math.sin((kk % 4) / 4 * math.pi))
            cylinder(solid, hr(k), hr(k + 1), 0.018, 0.018, 6, ROPE, cap=False)
            if k % 4 == 0:                                        # an eye bolt every fourth step, the rope sags between them
                p = hr(k)
                sphere(solid, p, 0.034, GOLD, 7)
                beam(solid, p, at(a0, R(p[1]) - WALL + 0.02, p[1]), 0.01, 0.01, GOLD, ch=0)
    sphere(solid, at(A0, WELL, F + 1.02), 0.06, GOLD, 8)
    box(solid, at(A0, WELL, F + 0.5), (0.03, 0.5, 0.03), IRON)
    # lamps on the wall beside the stair
    for k in (9, 24, 39, 54):
        a, y = A0 + k * TURN, F + rise * k + 2.05
        p = at(a, R(y) - WALL - 0.12, y)
        lathe(glow, [(0.0, -0.09), (0.06, -0.08), (0.065, 0.05), (0.0, 0.09)], 8, hexc('#ffd98f'), at=p)
        lathe(solid, [(0.09, 0.08), (0.03, 0.15), (0.0, 0.16)], 8, IRON, at=p, cap=True)
        lathe(solid, [(0.0, -0.12), (0.07, -0.1), (0.075, -0.08)], 8, IRON, at=p)
        beam(solid, p + UP * 0.14, at(a, R(y) - WALL + 0.02, y + 0.14), 0.014, 0.014, IRON, ch=0)
    # the keeper's corner: desk with the log, stool, oil cans, a coil of rope
    da = math.radians(265)
    M = rot_y(da)
    q = lambda x, y, z: M @ v3(x, 0, z) + UP * (F + 0.024 + y)
    box(wood, q(0, 0.74, 2.12), (0.52, 0.025, 0.28), WARM, M=M)
    for s in (-1, 1):
        for z in (1.9, 2.32):
            box(wood, q(s * 0.46, 0.36, z), (0.03, 0.36, 0.03), DARK, M=M)
    box(solid, q(-0.08, 0.785, 2.1), (0.2, 0.018, 0.14), hexc('#7a2f27'), M=M)
    box(solid, q(-0.08, 0.807, 2.1), (0.185, 0.006, 0.128), hexc('#f1e8d2'), M=M)
    cylinder(solid, q(0.3, 0.765, 2.2), q(0.3, 0.86, 2.2), 0.03, 0.026, 8, hexc('#24344a'))
    beam(solid, q(0.3, 0.84, 2.2), q(0.36, 1.05, 2.26), 0.006, 0.006, PAINT_WHITE, ch=0)
    cylinder(wood, q(0.05, 0.42, 1.55), q(0.05, 0.46, 1.55), 0.17, 0.17, 12, WARM)
    for k in range(3):
        a = k * math.tau / 3
        cylinder(wood, q(0.05 + math.cos(a) * 0.15, 0, 1.55 + math.sin(a) * 0.15), q(0.05 + math.cos(a) * 0.09, 0.42, 1.55 + math.sin(a) * 0.09), 0.02, 0.02, 5, DARK)
    for a, r_, s in ((205, 2.3, 1.0), (218, 2.32, 0.8)):
        p = at(math.radians(a), r_, F + 0.024)
        lathe(solid, [(0.17 * s, 0.0), (0.18 * s, 0.02), (0.17 * s, 0.34 * s), (0.05 * s, 0.44 * s), (0.05 * s, 0.5 * s), (0.0, 0.5 * s)], 12, GREEN, at=p)
        torus(solid, p + UP * 0.52 * s, 0.07 * s, 0.01, IRON, 10, 4, M=rot_x(math.pi / 2))
    for k in range(4):
        p = at(math.radians(330), 2.2, F + 0.03 + k * 0.04)
        torus(solid, p, 0.2 - 0.01 * k, 0.022, shade(ROPE, 0.9 + 0.05 * (k % 2)), 14, 5)

    # ---- lamp room: its floor, open over the last turn of the stair, and the rail round the opening
    ri = R(G) - WALL
    span = math.tau - (END - OPEN)
    wedge(wood, END, END + span, 0.0, ri + 0.05, G - 0.12, G, shade(WARM, 0.95), arc=16)
    wedge(wood, OPEN, END, 0.0, WELL, G - 0.12, G, shade(WARM, 0.9), arc=14)
    m = 14
    for i in range(m):
        a, b = OPEN + (END - OPEN) * i / m, OPEN + (END - OPEN) * (i + 1) / m
        if END - b < math.radians(12):
            continue
        cylinder(solid, at(a, WELL + 0.0, G), at(a, WELL, G + 0.95), 0.012, 0.012, 5, IRON)
        beam(wood, at(a, WELL, G + 0.95), at(b, WELL, G + 0.95), 0.03, 0.024, shade(WARM, 0.9))
    for i in range(7):
        r_ = WELL + (ri - WELL) * i / 6
        cylinder(solid, at(OPEN, r_, G), at(OPEN, r_, G + 0.95), 0.012, 0.012, 5, IRON)
    beam(wood, at(OPEN, WELL, G + 0.95), at(OPEN, ri, G + 0.95), 0.03, 0.024, shade(WARM, 0.9))
    # parapet, glazing bars and the way out to the gallery
    M20 = 20
    gate = (16, 17)                                               # bays of the glazing that are left out
    rg = R(G) - 0.1
    for i in range(M20):
        a, b = math.tau * i / M20, math.tau * (i + 1) / M20
        cylinder(solid, at(a, rg, G), at(a, rg, TOP), 0.035, 0.03, 6, GREEN, cap=False) if i != 17 else None
        if i in gate:
            continue
        am = (a + b) / 2
        w = rg * math.sin(math.pi / M20)
        MM = rot_y(am)
        c = at(am, rg * math.cos(math.pi / M20), 0)
        box(solid, c + UP * (G + 0.36), (w, 0.36, 0.045), PAINT_WHITE, M=MM, ch=0)
        box(solid, c + UP * (G + 0.75), (w + 0.01, 0.035, 0.09), GREEN, M=MM, ch=0)
        for y in (G + 1.55, G + 2.25):
            box(solid, c + UP * y, (w, 0.014, 0.014), GREEN, M=MM, ch=0)
    torus(solid, (0, TOP, 0), rg, 0.07, GREEN, M20 * 2, 6)
    # gallery on brackets
    lathe(solid, [(R(G - 0.75) - 0.02, G - 0.75), (R(G) + 0.12, G - 0.42), (R(G) + 0.7, G - 0.22), (3.45, G - 0.17), (3.52, G - 0.12), (3.52, G - 0.02), (3.45, G), (ri, G)], SEG, PAINT_WHITE,
          cols=[shade(PAINT_WHITE, f) for f in (0.85, 0.88, 0.8, 0.8, 0.95, 1.0, 0.98, 0.94)])
    for k in range(16):
        a = math.tau * (k + 0.5) / 16
        MM = rot_y(a)
        for (r_, y, hy, hz) in ((R(G) + 0.12, G - 0.5, 0.24, 0.13), (R(G) + 0.55, G - 0.29, 0.11, 0.46)):
            box(solid, at(a, r_, y), (0.055, hy, hz), shade(PAINT_WHITE, 0.95), M=MM)
    for k in range(40):
        a = math.tau * k / 40
        big = k % 5 == 0
        cylinder(solid, at(a, 3.38, G), at(a, 3.38, G + 1.05), 0.024 if big else 0.011, 0.02 if big else 0.011, 6 if big else 4, IRON)
        if big:
            sphere(solid, at(a, 3.38, G + 1.1), 0.05, GOLD, 7)
    for y, r_ in ((G + 1.05, 0.028), (G + 0.58, 0.014), (G + 0.1, 0.014)):
        torus(solid, (0, y, 0), 3.38, r_, IRON, 40, 5)
    # the fog horn on the gallery rail, over the door: a brass trumpet on an iron stand, its tank beside it, a pull chain
    cylinder(solid, v3(0, G, 3.2), v3(0, G + 1.2, 3.2), 0.035, 0.03, 8, IRON)
    lathe(solid, [(0.13, G), (0.12, G + 0.03), (0.04, G + 0.06)], 12, IRON, at=(0, 0, 3.2))
    prof = [(0.05, -0.3), (0.055, 0.0), (0.065, 0.3), (0.09, 0.55), (0.15, 0.75), (0.25, 0.88), (0.27, 0.9), (0.24, 0.885), (0.13, 0.74), (0.06, 0.5), (0.0, 0.3)]
    tr = MB()
    lathe(tr, prof, 18, GOLD, cols=[GOLD] * 7 + [shade(GOLD, f) for f in (0.7, 0.5, 0.3, 0.2)], cap=False)
    solid.merge(tr, M=rot_x(math.pi / 2), t=v3(0, G + 1.27, 3.2))
    tr = MB()
    lathe(tr, [(0.0, -0.26), (0.1, -0.22), (0.13, -0.14), (0.13, 0.14), (0.1, 0.22), (0.0, 0.26)], 14, hexc('#a8352a'))
    solid.merge(tr, M=rot_z(math.pi / 2), t=v3(0, G + 0.72, 3.2))
    beam(solid, v3(0, G + 0.85, 3.2), v3(0, G + 1.25, 2.92), 0.014, 0.014, GOLD, ch=0)
    for k in range(9):
        torus(solid, v3(0, G + 1.2 - 0.045 * k, 2.92), 0.02, 0.005, GOLD, 7, 4, M=rot_x(math.pi / 2) if k % 2 else rot_z(math.pi / 2))
    sphere(solid, v3(0, G + 0.78, 2.92), 0.035, RED, 8)
    # ---- roof: a ribbed copper-red cap with a ventilator, vane and lightning rod
    lathe(solid, [(rg - 0.1, TOP - 0.04), (2.42, TOP - 0.02), (2.45, TOP + 0.06), (2.3, TOP + 0.16), (1.85, TOP + 0.62), (1.1, TOP + 1.1), (0.4, TOP + 1.42), (0.28, TOP + 1.5)], SEG, RED,
          cols=[shade(RED, f) for f in (0.5, 0.7, 0.85, 1.0, 1.0, 1.04, 1.06, 1.0)])
    for k in range(16):
        a = math.tau * k / 16
        pr = [(2.4, TOP + 0.12), (1.85, TOP + 0.64), (1.1, TOP + 1.12), (0.4, TOP + 1.44)]
        for (r0, y0), (r1, y1) in zip(pr, pr[1:]):
            beam(solid, at(a, r0, y0), at(a, r1, y1), 0.022, 0.022, shade(RED, 0.82), ch=0)
    lathe(solid, [(0.28, TOP + 1.48), (0.24, TOP + 1.75), (0.36, TOP + 1.8), (0.3, TOP + 1.95), (0.08, TOP + 2.1), (0.0, TOP + 2.12)], 16, GOLD)
    cylinder(solid, v3(0, TOP + 2.05, 0), v3(0, TOP + 3.3, 0), 0.02, 0.008, 5, IRON)
    # ---- the lamp: a cast pedestal and a great lens in brass rings (it turns with the beam: model `lensTurn`)
    lathe(solid, [(0.46, G), (0.46, G + 0.08), (0.3, G + 0.16), (0.22, G + 0.4), (0.22, G + 0.9), (0.4, G + 1.02), (0.42, G + 1.1), (0.0, G + 1.1)], 18, GREEN)
    out(emit, 'lighthouse', solid=solid, tri_planks=wood)
    emit('lighthouse', 'solid-b', 0, shell)
    emit('lighthouse', 'rock', 0, rk, **HARD)
    emit('lighthouse', 'glow', 0, glow)

    solid, glow = MB(), MB()
    lathe(glow, [(0.0, -0.62), (0.3, -0.6), (0.42, -0.35), (0.47, 0.0), (0.42, 0.35), (0.3, 0.6), (0.0, 0.62)], 20, hexc('#ffe9a8'),
          cols=[hexc('#ffcf7a'), hexc('#ffe1a0'), hexc('#fff0c4'), hexc('#fffbe6'), hexc('#fff0c4'), hexc('#ffe1a0'), hexc('#ffcf7a')])
    for y in (-0.5, -0.34, -0.18, 0.18, 0.34, 0.5):
        torus(solid, (0, y, 0), 0.5 * math.sqrt(max(0.05, 1 - (y / 0.78) ** 2)), 0.018, GOLD, 24, 5)
    for k in range(8):
        a = math.tau * k / 8
        for i in range(6):
            y0, y1 = -0.62 + 1.24 * i / 6, -0.62 + 1.24 * (i + 1) / 6
            r0, r1 = (0.5 * math.sqrt(max(0.1, 1 - (y / 0.78) ** 2)) for y in (y0, y1))
            beam(solid, at(a, r0, y0), at(a, r1, y1), 0.013, 0.013, GOLD, ch=0)
    for s in (-1, 1):                                             # the two bull's eyes the beams leave from
        torus(solid, (0, 0, s * 0.5), 0.2, 0.03, GOLD, 18, 6, M=rot_x(math.pi / 2))
        torus(solid, (0, 0, s * 0.52), 0.1, 0.014, GOLD, 14, 5, M=rot_x(math.pi / 2))
    for y in (-0.68, 0.66):
        lathe(solid, [(0.0, y - 0.03), (0.34, y - 0.03), (0.36, y), (0.3, y + 0.04), (0.0, y + 0.05)], 18, GOLD)
    out(emit, 'lensTurn', solid=solid, glow=glow)


def small_lamps(emit):
    """`hangLamp`: a lantern on a hook (origin where it hangs). `windChime`: a ring and a wind catcher; `chimeTube`: one of its canes."""
    solid, glow = MB(), MB()
    cylinder(solid, v3(0, 0, 0), v3(0, -0.2, 0), 0.006, 0.006, 4, IRON)
    lathe(glow, [(0.0, -0.5), (0.085, -0.48), (0.1, -0.4), (0.085, -0.3), (0.0, -0.27)], 10, hexc('#ffd98f'))
    lathe(solid, [(0.0, -0.545), (0.1, -0.54), (0.115, -0.51), (0.1, -0.49)], 10, IRON)
    lathe(solid, [(0.125, -0.285), (0.12, -0.26), (0.05, -0.2), (0.0, -0.19)], 10, IRON)
    for k in range(6):
        a = k * math.tau / 6
        cylinder(solid, at(a, 0.108, -0.5), at(a, 0.108, -0.27), 0.005, 0.005, 4, IRON, cap=False)
    out(emit, 'hangLamp', solid=solid, glow=glow)
    solid, wood = MB(), MB()
    cylinder(solid, v3(0, 0, 0), v3(0, -0.12, 0), 0.005, 0.005, 4, ROPE)
    for k in range(3):
        a = k * math.tau / 3
        cylinder(solid, v3(0, -0.11, 0), at(a, 0.1, -0.22), 0.004, 0.004, 4, ROPE)
    torus(wood, (0, -0.22, 0), 0.11, 0.014, WARM, 14, 6)
    cylinder(solid, v3(0, -0.22, 0), v3(0, -0.72, 0), 0.003, 0.003, 4, ROPE)
    sphere(wood, v3(0, -0.42, 0), 0.032, DARK, 8)
    lathe(wood, [(0.0, -0.8), (0.06, -0.76), (0.0, -0.72)], 8, WARM)
    out(emit, 'windChime', solid=solid, tri_planks=wood)
    solid, wood = MB(), MB()
    cylinder(solid, v3(0, 0, 0), v3(0, -0.08, 0), 0.003, 0.003, 4, ROPE)
    cylinder(wood, v3(0, -0.07, 0), v3(0, -0.36, 0), 0.015, 0.015, 7, (1.0, 0.9, 0.62))
    out(emit, 'chimeTube', solid=solid, tri_planks=wood)


def build_lighthouse(emit):
    lighthouse(emit)
    small_lamps(emit)
