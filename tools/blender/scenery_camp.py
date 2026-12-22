"""Camp and lookout gear: the wall tent one can walk into, the brass telescope, the fireworks crate, the hand drums, the
waymark and the clinker rowing boat. The sizes the game relies on are given with each piece."""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, hull_sheet, out
from scenery_market import basket
from scenery_props import bind
from scenery_tower import beam
from skit import (BLUE, DARK, IRON, PAINT_WHITE, RED, ROPE, STONE, TEAL, WARM, WHITE, WOOD, WOOD_DARK, WOOD_PALE, YELLOW, cone, lathe, no_veins, rope, sheet,
                  sphere, torus)

BRASS = hexc('#c9a14a')
BRASS_D = hexc('#8a6a2c')
CREAM = hexc('#efe4cb')
FLOOR = 0.16                    # height of the tent's plank floor


def peg(planks, solid, a, p, r=0.007):
    """Guy rope from `a` to a wooden peg driven in at `p`, with its wooden slide."""
    a, p = np.array(a, float), np.array(p, float)
    d = norm(v3(p[0] - a[0], 0, p[2] - a[2]))
    head = p + UP * 0.16 + d * 0.05
    rope(solid, a, head - UP * 0.03, 0.012, r, 8, 5, hexc('#e6dcc2'))
    cylinder(planks, p - UP * 0.35 - d * 0.12, head, 0.012, 0.022, 7, WOOD_PALE)
    s = a + (head - a) * 0.62
    beam(planks, s - norm(head - a) * 0.05, s + norm(head - a) * 0.05, 0.012, 0.012, WARM, 0)


def wall_tent(emit):
    """Canvas wall tent, door to +Z, on a plank floor at y = 0.16 (2.7 x 3.3 m). Ridge 2.62, walls 1.45. The canvas takes
    the tint and is a skin of its own inside, so it collides as drawn: the door is 1.5 m wide. Camp bed along the left
    wall (-X): its top is at y = 0.6, middle at (-0.88, -0.45), pillow at the back."""
    skin, inner, planks, solid, glow, cloth = MB(), MB(), MB(), MB(), MB(), MB()
    W, L, HR, HW = 1.35, 1.65, 2.62, 1.45
    # floor: boards on bearers, a step in front
    n = 16
    for i in range(n):
        x = -W - 0.06 + (2 * W + 0.12) * (i + 0.5) / n
        box(planks, v3(x, FLOOR - 0.018, 0), (W * 1.02 / n - 0.003, 0.018, L + 0.12), shade(WARM, 0.88 + 0.16 * ((i * 7) % 5) / 4))
    for z in (-1.4, 0, 1.4):
        box(planks, v3(0, FLOOR - 0.09, z), (W + 0.04, 0.055, 0.05), DARK)
    for sx in (-1, 1):
        for z in (-1.4, 0, 1.4):
            cylinder(planks, v3(sx * 1.2, -0.5, z), v3(sx * 1.2, FLOOR - 0.1, z), 0.06, 0.055, 9, DARK)
        box(planks, v3(sx * (W + 0.07), FLOOR - 0.05, 0), (0.02, 0.06, L + 0.13), shade(WARM, 0.8))
    for k in range(2):
        box(planks, v3(0, 0.04, L + 0.28 + 0.13 * k), (0.62, 0.018, 0.06), shade(WARM, 0.95 + 0.06 * k))

    # canvas: roof and wall in one sheet a side, hanging a little between ridge, eaves and floor
    def side(sx, inset):
        def P(u, v):
            z = (-1 + 2 * u) * (L - inset)
            belly = math.sin(math.pi * u)
            pole = 0.5 + 0.5 * math.cos(u * math.tau * 3)                        # the cloth is pulled up where a guy rope holds it
            if v < 0.58:
                t = v / 0.58
                x = t * (W + 0.05)
                y = HR + (HW - HR) * t - 0.075 * math.sin(math.pi * t) * (0.55 + 0.45 * belly) - 0.03 * belly * (1 - t) - 0.025 * (1 - pole) * t * t
            else:
                t = (v - 0.58) / 0.42
                x = W + 0.05 - 0.05 * t + 0.035 * math.sin(math.pi * t) * (1 - pole) + 0.012 * math.sin(u * 40) * t
                y = HW - 0.025 * (1 - pole) * (1 - t) + (FLOOR - 0.04 - HW) * t
            return v3(sx * (x - inset), y - inset * (1.1 if v < 0.58 else 0), z)
        return P

    def canvas(u, v):
        seam = min(abs(u - k / 6) for k in range(7)) < 0.006
        c = 0.98 - (0.1 if seam else 0) - (0.14 if v > 0.93 else 0) - (0.07 if 0.55 < v < 0.6 else 0)
        return shade(PAINT_WHITE, c + 0.03 * math.sin(u * 23 + v * 9) * math.sin(v * 17))
    for sx in (-1, 1):
        sheet(skin, side(sx, 0.0), 48, 24, canvas, flip=sx < 0)
        sheet(inner, side(sx, 0.022), 24, 16, lambda u, v: shade(CREAM, 0.94 - 0.12 * (1 - v)), flip=sx > 0)
        # valance: a scalloped strip under the eaves
        sheet(skin, lambda u, v, sx=sx: side(sx, -0.022)(u, 0.575) + v3(sx * 0.012 * v, -0.15 * v * (0.72 + 0.28 * abs(math.sin(u * math.pi * 11))), 0), 66, 2, shade(PAINT_WHITE, 0.86), flip=sx < 0)

    def half(y):                                                              # half the tent's width at a height
        return W + 0.03 if y < HW else (W + 0.05) * (HR - y) / (HR - HW)
    # back wall, and in front two narrow panels with the door rolled aside
    for mb, z, flip, col in ((skin, -L + 0.004, True, 0.9), (inner, -L + 0.03, False, 0.88)):
        sheet(mb, lambda u, v, z=z: v3((2 * u - 1) * half(FLOOR + (HR - FLOOR) * v) * 0.995, FLOOR - 0.03 + (HR - FLOOR) * v, z - 0.02 * math.sin(math.pi * u) * math.sin(math.pi * v)), 16, 18,
              (lambda u, v, col=col: shade(PAINT_WHITE if col > 0.89 else CREAM, col - (0.1 if abs(u - 0.5) < 0.03 else 0))), flip=flip)
    D = 0.76
    for mb, z, flip, col in ((skin, L - 0.004, False, 0.93), (inner, L - 0.03, True, 0.88)):
        for sx in (-1, 1):
            sheet(mb, lambda u, v, z=z, sx=sx: v3(sx * (D + (half(FLOOR + (2.16 - FLOOR) * v) - D) * u) if half(FLOOR + (2.16 - FLOOR) * v) > D else sx * half(FLOOR + (2.16 - FLOOR) * v),
                                                    FLOOR - 0.03 + (2.16 - FLOOR + 0.03) * v, z), 6, 16, shade(PAINT_WHITE if col > 0.9 else CREAM, col), flip=flip if sx > 0 else not flip)
        sheet(mb, lambda u, v, z=z: v3((2 * u - 1) * half(2.12 + (HR - 2.12) * v), 2.12 + (HR - 2.12) * v, z), 10, 5, shade(PAINT_WHITE if col > 0.9 else CREAM, col - 0.03), flip=flip)
    for sx in (-1, 1):                                                        # the door flaps, rolled and tied with cord
        pts = [v3(sx * (D + 0.05 + 0.02 * math.sin(t * 5)), FLOOR + 0.1 + 1.85 * t, L + 0.05) for t in np.linspace(0, 1, 9)]
        tube(skin, pts, [0.05, 0.065, 0.06, 0.05, 0.062, 0.066, 0.052, 0.06, 0.05], 10, [shade(PAINT_WHITE, 0.82 + 0.1 * (i % 2)) for i in range(9)], [(0, 0)] * 9)
        for t in (0.28, 0.66):
            torus(solid, (sx * (D + 0.05), FLOOR + 0.1 + 1.85 * t, L + 0.05), 0.06, 0.012, RED, 12, 5)
        rope(solid, v3(sx * (D + 0.05), FLOOR + 0.62, L + 0.11), v3(sx * (D + 0.06), FLOOR + 0.42, L + 0.12), 0, 0.007, 3, 4, RED)

    # frame: ridge pole through the ends, uprights, eave poles
    cylinder(planks, v3(0, HR - 0.05, -L - 0.12), v3(0, HR - 0.05, L + 1.35), 0.035, 0.032, 10, WARM)
    for z in (-L + 0.09, L - 0.09):
        cylinder(planks, v3(0, FLOOR, z - (0.0)), v3(0, HR - 0.07, z), 0.034, 0.03, 10, WARM) if z < 0 else None
        for sx in (-1, 1):
            cylinder(planks, v3(sx * (W - 0.04), FLOOR, z), v3(sx * (W - 0.04), HW - 0.05, z), 0.028, 0.026, 9, WARM)
    for sx in (-1, 1):
        cylinder(planks, v3(sx * (W - 0.035), HW - 0.05, -L + 0.02), v3(sx * (W - 0.035), HW - 0.05, L - 0.02), 0.026, 0.026, 9, WARM)
        beam(planks, v3(sx * (W - 0.05), HW - 0.03, L - 0.09), v3(sx * 0.02, HR - 0.09, L - 0.09), 0.02, 0.025, WARM)

    # porch: a canopy on two poles, striped along the edge
    PZ, PH, PW = L + 1.35, 2.12, 1.3
    def porch(u, v, off=0.0):
        x = (2 * u - 1) * PW
        ridge = (HR - 0.02) - 0.16 * v
        y = ridge + (PH - 0.1 - ridge) * abs(2 * u - 1) ** 0.92 - 0.07 * math.sin(math.pi * v) * (1 - 0.4 * abs(2 * u - 1)) + 0.06 * v * abs(2 * u - 1)
        return v3(x, y - off, L - 0.02 + (PZ - L + 0.02) * v)
    sheet(cloth, porch, 26, 12, lambda u, v: shade(PAINT_WHITE, 0.97 - (0.12 if abs(v - 0.96) < 0.05 else 0)), flip=True)
    sheet(cloth, lambda u, v: porch(u, 1.0) - UP * 0.17 * v * (0.7 + 0.3 * abs(math.sin(u * math.pi * 9))), 54, 2, lambda u, v: shade(PAINT_WHITE, 0.86))
    for sx in (-1, 1):
        cylinder(planks, v3(sx * PW, -0.35, PZ), v3(sx * PW, PH + 0.1, PZ), 0.03, 0.026, 9, WARM)
        sphere(solid, v3(sx * PW, PH + 0.12, PZ), 0.034, BRASS, 8)
        peg(planks, solid, v3(sx * PW, PH + 0.06, PZ), v3(sx * (PW + 0.85), 0.0, PZ + 0.75))
        for z in (-L, -L / 3, L / 3, L):
            peg(planks, solid, v3(sx * (W + 0.05), HW, z), v3(sx * (W + 1.0), 0.0, z * 1.08))
    peg(planks, solid, v3(0, HR - 0.03, -L - 0.1), v3(0, 0, -L - 1.5))

    # inside: camp bed with a striped blanket, chest, rug, hanging lantern
    bx, bz = -0.88, -0.45
    for z in (bz - 0.92, bz, bz + 0.92):
        for s in (-1, 1):
            beam(planks, v3(bx + s * 0.34, FLOOR, z - 0.0), v3(bx - s * 0.33, FLOOR + 0.37, z), 0.016, 0.016, WOOD_PALE)
    for s in (-1, 1):
        cylinder(planks, v3(bx + s * 0.35, FLOOR + 0.37, bz - 1.0), v3(bx + s * 0.35, FLOOR + 0.37, bz + 1.0), 0.02, 0.02, 9, WOOD_PALE)
    def quilt(y, hw, z0, z1, puff, mb, col, nu=16, nv=30):
        def P(u, v):
            x = 2 * u - 1
            e = max(0.0, 1 - abs(x) ** 6) ** 0.5
            f = max(0.0, 1 - abs(2 * v - 1) ** 14) ** 0.5
            return v3(bx + x * hw, y + puff * e * f + 0.008 * math.sin(v * 31 + x * 3) * e * f - 0.05 * (1 - e), z0 + (z1 - z0) * v)
        sheet(mb, P, nu, nv, col, flip=False)
    quilt(FLOOR + 0.37, 0.36, bz - 1.0, bz + 1.0, 0.075, solid, shade(CREAM, 0.95))
    stripe = [hexc('#2f6f73'), hexc('#e9dfc6'), hexc('#c8553d'), hexc('#e9dfc6'), hexc('#dda63a'), hexc('#2f6f73')]
    quilt(FLOOR + 0.385, 0.385, bz - 0.5, bz + 1.0, 0.085, solid, lambda u, v: stripe[int(v * 23.99) % 6], nv=48)
    quilt(FLOOR + 0.42, 0.25, bz - 0.97, bz - 0.64, 0.1, solid, WHITE, 12, 10)
    def rug(u, v):
        d = max(abs(2 * u - 1), abs(2 * v - 1))
        z = (int(u * 8) + int(v * 14)) % 2
        return RED if d > 0.86 else CREAM if d > 0.76 else (hexc('#8e2f2a') if z else hexc('#b4493a'))
    sheet(solid, lambda u, v: v3(0.18 + (2 * u - 1) * 0.5, FLOOR + 0.008, 0.25 + (2 * v - 1) * 0.95), 16, 28, rug, flat=True)
    cx, cz = 0.92, -1.05                                                      # the chest, with a lantern, a mug and a book on it
    box(planks, v3(cx, FLOOR + 0.2, cz), (0.27, 0.2, 0.42), shade(WARM, 0.75))
    box(planks, v3(cx, FLOOR + 0.43, cz), (0.285, 0.03, 0.435), shade(WARM, 0.9))
    for z in (-0.3, 0.3):
        box(solid, v3(cx - 0.275, FLOOR + 0.23, cz + z), (0.006, 0.23, 0.02), IRON, ch=0)
        box(solid, v3(cx, FLOOR + 0.464, cz + z), (0.28, 0.004, 0.02), IRON, ch=0)
    box(solid, v3(cx - 0.285, FLOOR + 0.33, cz), (0.01, 0.05, 0.04), BRASS)
    lathe(solid, [(0.03, 0.465), (0.034, 0.47), (0.036, 0.55), (0.031, 0.55), (0.028, 0.48)], 14, hexc('#d9e4e6'), at=(cx - 0.05, FLOOR, cz - 0.22))
    torus(solid, (cx - 0.05, FLOOR + 0.51, cz - 0.265), 0.022, 0.005, hexc('#d9e4e6'), 12, 5, M=rot_y(math.pi / 2) @ rot_x(math.pi / 2))
    box(solid, v3(cx + 0.02, FLOOR + 0.485, cz + 0.14), (0.09, 0.018, 0.125), hexc('#7b2f35'), M=rot_y(0.3))
    box(solid, v3(cx + 0.02, FLOOR + 0.485, cz + 0.14), (0.086, 0.013, 0.129), CREAM, M=rot_y(0.3))
    oil_lamp(solid, glow, v3(0, 1.72, 0.0))
    rope(solid, v3(0, HR - 0.07, 0), v3(0, 2.07, 0), 0, 0.006, 3, 4)

    # by the door: a rucksack, boots, a kettle on a crate, firewood basket
    rucksack(solid, v3(1.02, 0, L + 0.5), rot_y(0.5) @ rot_x(-0.14))
    boots(solid, v3(-0.98, 0.0, L + 0.35), 0.4)
    box(planks, v3(-0.95, 0.17, L + 0.9), (0.24, 0.02, 0.19), WOOD_PALE)
    for sx in (-1, 1):
        box(planks, v3(-0.95 + sx * 0.2, 0.07, L + 0.9), (0.02, 0.08, 0.17), WOOD_PALE)
    kettle(solid, v3(-0.98, 0.19, L + 0.9))
    emit('tent', 'paint', 0, skin, custom_normals=True)
    emit('tent', 'solid-in', 0, inner, custom_normals=True)
    out(emit, 'tent', tri_planks=planks, solid=solid, cloth=cloth)
    emit('tent', 'glow', 0, glow)


def oil_lamp(solid, glow, c):
    """Hurricane lamp; `c`: the middle of its base."""
    at = tuple(c)
    lathe(solid, [(0.001, 0), (0.075, 0), (0.08, 0.02), (0.07, 0.05), (0.035, 0.065), (0.035, 0.08)], 18, BRASS, at=at, cols=[BRASS_D, BRASS_D, BRASS, BRASS, shade(BRASS, 1.1), BRASS])
    lathe(glow, [(0.028, 0.08), (0.05, 0.12), (0.052, 0.16), (0.034, 0.2)], 14, hexc('#ffd98a'), at=at, cols=[hexc('#ffb347'), hexc('#ffe9a8'), hexc('#ffe9a8'), hexc('#ffb347')])
    lathe(solid, [(0.036, 0.2), (0.045, 0.21), (0.03, 0.24), (0.03, 0.26), (0.05, 0.265), (0.012, 0.29)], 16, BRASS, at=at)
    for sx in (-1, 1):
        pts = [c + v3(sx * r, y, 0) for r, y in ((0.07, 0.04), (0.085, 0.1), (0.083, 0.19), (0.05, 0.25))]
        tube(solid, pts, [0.006] * 4, 6, [BRASS_D] * 4, [(0, 0)] * 4)
    torus(solid, c + v3(0, 0.31, 0), 0.045, 0.004, IRON, 14, 5, M=rot_x(math.pi / 2))
    for a in range(4):
        q = a * math.pi / 2 + 0.4
        cylinder(solid, c + v3(math.cos(q) * 0.055, 0.075, math.sin(q) * 0.055), c + v3(math.cos(q) * 0.05, 0.205, math.sin(q) * 0.05), 0.0025, 0.0025, 4, IRON)


def pillow(mb, c, half, col, M, p=3.2, n=14):
    """Rounded, stuffed block."""
    m = MB()
    ids = []
    for i in range(n + 1):
        e = math.pi * (i / n - 0.5)
        row = []
        for j in range(2 * n):
            a = math.tau * j / (2 * n)
            d = v3(math.cos(e) * math.cos(a), math.sin(e), math.cos(e) * math.sin(a))
            k = (abs(d[0]) ** p + abs(d[1]) ** p + abs(d[2]) ** p) ** (-1 / p)
            q = d * k
            nn = v3(*(math.copysign(abs(q[a_]) ** (p - 1), q[a_]) / half[a_] for a_ in range(3)))
            row.append(m.add(v3(*(q * np.array(half))), norm(nn), shade(col, 0.88 + 0.12 * (q[1] * 0.5 + 0.5))))
        ids.append(row)
    for i in range(n):
        for j in range(2 * n):
            j1 = (j + 1) % (2 * n)
            m.quad(ids[i][j], ids[i + 1][j], ids[i + 1][j1], ids[i][j1])
    mb.merge(m, M=M, t=np.array(c, float))


def rucksack(solid, at, M):
    """Canvas rucksack standing on the ground, straps towards -Z."""
    m = MB()
    C, L_, I3 = hexc('#66733f'), hexc('#7a4a2c'), np.eye(3)
    pillow(m, (0, 0.27, 0), (0.18, 0.26, 0.115), C, I3)
    pillow(m, (0, 0.17, 0.12), (0.12, 0.1, 0.05), shade(C, 1.1), I3)
    for s in (-1, 1):
        pillow(m, (s * 0.19, 0.18, 0.0), (0.045, 0.11, 0.075), shade(C, 1.05), I3)
        box(m, v3(s * 0.07, 0.36, 0.118), (0.012, 0.12, 0.006), L_, ch=0)
        box(m, v3(s * 0.07, 0.3, 0.127), (0.018, 0.016, 0.004), BRASS, ch=0)
        pts = [v3(s * 0.08, 0.48, -0.1), v3(s * 0.11, 0.42, -0.17), v3(s * 0.12, 0.26, -0.17), v3(s * 0.12, 0.08, -0.1)]
        tube(m, pts, [0.022] * 4, 8, [L_] * 4, [(0, 0)] * 4, squash=[(1, 0.35)] * 4)
    pillow(m, (0, 0.49, 0.02), (0.185, 0.055, 0.135), shade(C, 0.86), rot_x(0.12))
    cylinder(m, v3(-0.24, 0.585, 0.0), v3(0.24, 0.585, 0.0), 0.062, 0.062, 16, hexc('#b5523c'))
    for s in (-1, 1):
        torus(m, (s * 0.12, 0.585, 0), 0.065, 0.008, L_, 16, 5, M=rot_z(math.pi / 2))
        lathe(m, [(0.045, 0), (0.05, 0.004), (0.03, 0.006), (0.01, 0.006)], 14, shade(hexc('#b5523c'), 0.7), at=(s * 0.243, 0.585, 0), M=rot_z(-s * math.pi / 2))
    solid.merge(m, M=M, t=np.array(at, float))


def boots(solid, at, yaw):
    L_ = hexc('#6e452b')
    for k, s in enumerate((-1, 1)):
        m = MB()
        pillow(m, (0, 0.05, 0.05), (0.045, 0.045, 0.12), L_, np.eye(3), 2.6, 10)
        lathe(m, [(0.044, 0.05), (0.046, 0.12), (0.05, 0.2), (0.054, 0.215), (0.045, 0.21), (0.04, 0.1)], 14, L_, at=(0, 0, -0.03), cols=[L_, L_, shade(L_, 1.1), shade(L_, 1.2), shade(L_, 0.5), shade(L_, 0.35)])
        box(m, v3(0, 0.008, 0.045), (0.048, 0.01, 0.125), hexc('#2c211b'))
        for i in range(4):
            cylinder(m, v3(-0.025, 0.09 + 0.028 * i, 0.03 - 0.006 * i), v3(0.025, 0.1 + 0.028 * i, 0.03 - 0.006 * i), 0.004, 0.004, 4, CREAM)
        solid.merge(m, M=rot_y(yaw + 0.16 * s), t=np.array(at, float) + v3(s * 0.065, 0, 0.03 * k))


def kettle(solid, c):
    B = hexc('#3f6f86')
    lathe(solid, [(0.001, 0), (0.09, 0), (0.105, 0.02), (0.1, 0.09), (0.062, 0.13), (0.055, 0.135), (0.05, 0.145), (0.012, 0.158), (0.012, 0.17), (0.018, 0.18), (0.001, 0.19)], 20, B, at=tuple(c),
          cols=[IRON, IRON, shade(B, 0.8), B, shade(B, 1.1), IRON, B, B, IRON, IRON, IRON])
    tube(solid, [c + v3(0.09, 0.05, 0), c + v3(0.13, 0.08, 0), c + v3(0.16, 0.13, 0)], [0.022, 0.016, 0.011], 9, [B] * 3, [(0, 0)] * 3)
    pts = [c + v3(math.cos(a) * 0.085, 0.12 + math.sin(a) * 0.12, 0) for a in np.linspace(0.15, math.pi - 0.15, 9)]
    tube(solid, pts, [0.006] * 9, 6, [IRON] * 9, [(0, 0)] * 9)


# ------------------------------------------------------------------ telescope
def spyglass(emit):
    """Brass telescope on a stout tripod, pointing to +Z; the eyepiece is 1.32 m up."""
    planks, solid = MB(), MB()
    top = v3(0, 1.12, 0)
    for k in range(3):
        a = math.pi / 6 + k * math.tau / 3
        d = v3(math.cos(a), 0, math.sin(a))
        foot, hip = d * 0.42 - UP * 0.3, top + d * 0.05 - UP * 0.03
        side = v3(-d[2], 0, d[0]) * 0.022
        for s in (-1, 1):
            beam(planks, foot + (hip - foot) * 0.4 + side * s, hip + side * s, 0.011, 0.016, WARM)
        beam(planks, foot, foot + (hip - foot) * 0.64, 0.01, 0.016, shade(WARM, 0.85))
        for t in (0.42, 0.6):
            p = foot + (hip - foot) * t
            torus(solid, p, 0.032, 0.006, BRASS, 12, 5, M=np.stack([norm(side), norm(hip - foot), np.cross(norm(side), norm(hip - foot))], 1))
        p = foot + (hip - foot) * 0.52
        cylinder(solid, v3(0, p[1] - 0.05, 0), p, 0.007, 0.007, 6, BRASS_D)
    torus(solid, (0, 0.38, 0), 0.03, 0.01, BRASS, 14, 6)
    lathe(solid, [(0.075, 1.07), (0.085, 1.08), (0.085, 1.11), (0.05, 1.125), (0.03, 1.14), (0.026, 1.2), (0.034, 1.215)], 20, BRASS, cols=[BRASS_D, BRASS, shade(BRASS, 1.1), BRASS, BRASS, BRASS_D, BRASS])
    for s in (-1, 1):                                                         # yoke
        tube(solid, [v3(0, 1.21, 0), v3(s * 0.06, 1.22, 0), v3(s * 0.085, 1.28, 0), v3(s * 0.085, 1.38, 0)], [0.014] * 4, 8, [BRASS_D] * 4, [(0, 0)] * 4)
        cylinder(solid, v3(s * 0.075, 1.37, 0), v3(s * 0.115, 1.37, 0), 0.02, 0.02, 12, BRASS)
        for k in range(4):
            q = k * math.pi / 4
            cylinder(solid, v3(s * 0.11, 1.37 + 0.03 * math.sin(q), 0.03 * math.cos(q)), v3(s * 0.11, 1.37 - 0.03 * math.sin(q), -0.03 * math.cos(q)), 0.005, 0.005, 5, BRASS)
    LEATHER = hexc('#5a3324')
    prof = [(0.001, -0.47), (0.02, -0.47), (0.034, -0.465), (0.036, -0.44), (0.024, -0.42), (0.024, -0.34), (0.034, -0.335), (0.034, -0.32), (0.031, -0.315), (0.031, -0.16), (0.045, -0.155), (0.045, -0.135),
            (0.041, -0.13), (0.041, -0.09), (0.044, -0.088), (0.045, 0.1), (0.041, 0.105), (0.041, 0.13), (0.056, 0.15), (0.056, 0.4), (0.064, 0.405), (0.066, 0.47), (0.06, 0.47), (0.056, 0.43), (0.001, 0.43)]
    cols = [IRON, IRON, IRON, IRON, BRASS, BRASS, shade(BRASS, 1.12), BRASS, BRASS, BRASS, shade(BRASS, 1.12), BRASS, BRASS, BRASS, LEATHER, LEATHER, BRASS, BRASS, shade(BRASS, 1.1), BRASS, shade(BRASS, 1.12), BRASS, BRASS_D, hexc('#1c2733'), hexc('#40607a')]
    lathe(solid, prof, 24, BRASS, at=(0, 1.37, 0), cols=cols, M=rot_x(math.pi / 2 + 0.06))
    out(emit, 'spyglass', solid=solid, tri_planks=planks)


# ------------------------------------------------------------------ fireworks
def fireworks(emit):
    """An open crate packed with straw and rockets, a rack of mortar tubes and a few shells beside it."""
    solid, planks = MB(), MB()
    rng = random.Random(9)
    for s in (-1, 1):
        for k in range(3):
            box(planks, v3(0, 0.07 + 0.125 * k, s * 0.29), (0.42, 0.056, 0.014), shade(WARM, 0.9 + 0.08 * rng.random()))
            box(planks, v3(s * 0.42, 0.07 + 0.125 * k, 0), (0.014, 0.056, 0.276), shade(WARM, 0.85 + 0.08 * rng.random()))
        for x in (-0.38, 0.38):
            box(planks, v3(x, 0.2, s * 0.312), (0.032, 0.2, 0.01), shade(WARM, 0.75))
        for k in range(3):                                                    # nails
            for x in (-0.38, 0.38):
                sphere(solid, v3(x, 0.07 + 0.125 * k, s * 0.323), 0.007, IRON, 5)
        torus(solid, (s * 0.445, 0.25, 0), 0.06, 0.011, ROPE, 12, 6, M=rot_z(math.pi / 2 - s * 0.25))
    box(planks, v3(0, 0.03, 0), (0.41, 0.015, 0.28), DARK)
    for _ in range(150):                                                      # straw
        x, z, a = rng.uniform(-0.36, 0.36), rng.uniform(-0.23, 0.23), rng.uniform(0, 6.28)
        d = v3(math.cos(a) * 0.09, rng.uniform(-0.02, 0.05), math.sin(a) * 0.09)
        c = v3(x * 0.85, 0.3 + rng.uniform(-0.02, 0.05), z * 0.75)
        cylinder(solid, c - d, c + d, 0.004, 0.003, 3, shade(hexc('#d9bc72'), rng.uniform(0.75, 1.1)), cap=False)
    box(solid, v3(0, 0.27, 0), (0.4, 0.02, 0.27), hexc('#b89a55'), ch=0)
    cols = [RED, TEAL, YELLOW, hexc('#b86bd6'), hexc('#58b368'), hexc('#ff8f3a'), BLUE]
    for i in range(9):
        x, z = -0.3 + (i % 5) * 0.15 + (0.07 if i >= 5 else 0), -0.13 if i < 5 else 0.11
        M = rot_z(rng.uniform(-0.2, 0.2)) @ rot_x(rng.uniform(-0.16, 0.16))
        b, c = v3(x, 0.24, z), cols[i % 7]
        cylinder(solid, b, b + M @ v3(0, 0.62, 0), 0.006, 0.006, 5, WOOD_PALE)
        o = b + M @ v3(0.0, 0.42, 0.034)
        G = hexc('#e8c25a')
        lathe(solid, [(0.001, 0), (0.02, 0), (0.029, 0.012), (0.031, 0.02), (0.031, 0.05), (0.0325, 0.052), (0.0325, 0.062), (0.031, 0.064), (0.031, 0.12), (0.031, 0.19), (0.0325, 0.192), (0.0325, 0.205), (0.031, 0.207), (0.031, 0.27), (0.041, 0.272), (0.03, 0.31), (0.001, 0.375)],
              14, c, at=tuple(o), M=M, cols=[IRON, IRON, IRON, c, c, G, G, c, shade(c, 1.15) if i % 2 else CREAM, shade(c, 1.15) if i % 2 else CREAM, G, G, c, c, G, shade(c, 0.9), G])
        rope(solid, o, o + v3(0.03, -0.07, 0.03), 0.01, 0.003, 4, 4, hexc('#7f8f6a'))
        for y in (0.06, 0.2):
            torus(solid, o + M @ v3(0, y, -0.012), 0.034, 0.0035, ROPE, 10, 4, M=M)
    # mortar tubes in a rack
    for k in range(3):
        x = 0.74 + 0.0 * k; z = -0.2 + 0.2 * k
        lathe(solid, [(0.07, 0.0), (0.07, 0.3 + 0.05 * k), (0.074, 0.3 + 0.05 * k), (0.074, 0.33 + 0.05 * k), (0.058, 0.33 + 0.05 * k), (0.056, 0.05)], 18, cols[k * 2], at=(x, 0.0, z),
              cols=[shade(cols[k * 2], 0.7), cols[k * 2], hexc('#e8c25a'), hexc('#e8c25a'), hexc('#2a2422'), hexc('#1a1614')])
    for y in (0.08, 0.23):
        for s in (-1, 1):
            box(planks, v3(0.74 + s * 0.09, y, 0), (0.014, 0.022, 0.33), shade(WARM, 0.85))
    for s in (-1, 1):
        box(planks, v3(0.74, 0.14, s * 0.32), (0.09, 0.14, 0.013), shade(WARM, 0.75))
    for (x, z, c) in ((0.5, 0.42, RED), (0.66, 0.5, TEAL), (-0.62, 0.3, YELLOW)):                # paper shells tied with cord
        sphere(solid, v3(x, 0.085, z), 0.085, c, 14)
        for q in range(3):
            torus(solid, (x, 0.085, z), 0.086, 0.004, CREAM, 22, 4, M=rot_y(q * math.pi / 3) @ rot_x(math.pi / 2))
        torus(solid, (x, 0.085, z), 0.086, 0.004, CREAM, 22, 4)
        rope(solid, v3(x, 0.165, z), v3(x + 0.07, 0.2, z + 0.03), 0.012, 0.005, 5, 5, hexc('#8a9a72'))
    box(solid, v3(0, 0.21, 0.31), (0.2, 0.085, 0.004), hexc('#f4ead2'), ch=0)                    # label: a red burst on cream
    for k in range(12):
        a = k * math.tau / 12
        beam(solid, v3(math.cos(a) * 0.018, 0.21 + math.sin(a) * 0.018, 0.316), v3(math.cos(a) * 0.066, 0.21 + math.sin(a) * 0.066, 0.316), 0.004, 0.001, RED if k % 2 else YELLOW, 0)
    out(emit, 'fireworkCrate', solid=solid, tri_planks=planks)


# ------------------------------------------------------------------ drums
def drums(emit):
    """Three goblet drums on a low rack; heads at about y = 0.95, 0.8 and 1.1."""
    solid, planks = MB(), MB()
    HIDE = hexc('#efe3c8')
    for d, (x, z, h, r, col) in enumerate(((-0.48, 0.02, 0.8, 0.2, hexc('#8a4a2c')), (0.0, 0.1, 0.95, 0.24, hexc('#6a4028')), (0.52, 0.0, 1.1, 0.19, hexc('#a0623a')))):
        o = 0.06
        prof = [(r * 0.5, o), (r * 0.66, o + 0.004), (r * 0.66, o + 0.03), (r * 0.6, h * 0.12), (r * 0.5, h * 0.24), (r * 0.44, h * 0.36), (r * 0.43, h * 0.43), (r * 0.5, h * 0.5), (r * 0.68, h * 0.6), (r * 0.86, h * 0.72), (r * 0.97, h * 0.85), (r, h * 0.94), (r * 1.0, h * 0.985)]
        lathe(solid, prof, 28, col, at=(x, 0, z), cols=[shade(col, 0.4)] + [shade(col, 0.78 + 0.3 * i / 12 + 0.05 * math.sin(i * 2.1)) for i in range(12)])
        lathe(solid, [(r * 1.02, h - 0.075), (r * 1.035, h - 0.02), (r * 1.02, h - 0.002), (r * 0.985, h + 0.004), (r * 0.55, h + 0.001), (0.001, h)], 28, HIDE, at=(x, 0, z),
              cols=[shade(HIDE, 0.75), shade(HIDE, 0.9), HIDE, HIDE, shade(HIDE, 0.86), shade(HIDE, 0.72)])
        for y, rr, w in ((h - 0.075, 1.03, 0.011), (h - 0.05, 1.04, 0.008), (h * 0.47, 0.49, 0.011), (h * 0.44, 0.46, 0.009)):
            torus(solid, (x, y, z), r * rr, w, ROPE if w > 0.0085 else IRON, 28, 6)
        n = 14
        for k in range(2 * n):                                                # lacing, zigzag between the two rings
            a0, a1 = (k // 2 + k % 2) * math.tau / n, (k // 2 + 0.5) * math.tau / n
            def on(a, t):
                y = h - 0.065 + (h * 0.47 - h + 0.065) * t
                rr = np.interp(y, [q[1] for q in prof], [q[0] for q in prof]) + 0.006
                return v3(x + math.cos(a) * rr, y, z + math.sin(a) * rr)
            pts = [on(a0 + (a1 - a0) * t, t) for t in np.linspace(0, 1, 6)]
            tube(solid, pts, [0.0042] * 6, 4, [shade(ROPE, 1.02)] * 6, [(0, 0)] * 6, cap=False)
        accs = [RED, YELLOW, TEAL]
        for k in range(18):                                                   # painted band: triangles round the foot
            a0, a1, am = k * math.tau / 18, (k + 1) * math.tau / 18, (k + 0.5) * math.tau / 18
            y0, y1 = h * 0.14, h * 0.27
            r0, r1 = (np.interp(y, [q[1] for q in prof], [q[0] for q in prof]) + 0.0025 for y in (y0, y1))
            c = accs[(k + d) % 3]
            ids = [solid.add(v3(x + math.cos(a) * rr, y, z + math.sin(a) * rr), v3(math.cos(a), 0, math.sin(a)), c) for a, rr, y in ((a0, r0, y0), (am, r1, y1), (a1, r0, y0))]
            solid.tri(ids[0], ids[1], ids[2])
        for y in (0.12, 0.29):
            torus(solid, (x, h * y, z), np.interp(h * y, [q[1] for q in prof], [q[0] for q in prof]) + 0.001, 0.007, accs[d], 28, 5)
    for k in range(5):
        box(planks, v3(0, 0.045, -0.31 + 0.18 * k), (0.96, 0.015, 0.086), shade(WARM, 0.8 + 0.07 * (k % 3)))
    for x in (-0.75, 0.75):
        box(planks, v3(x, 0.0, 0.05), (0.05, 0.03, 0.44), DARK)
    out(emit, 'drums', solid=solid, tri_planks=planks)


# ------------------------------------------------------------------ waymark
def trail_post(emit):
    """Waymark: a squared post with a sloping cap, a painted band (takes the tint), an arrow cut in and a stone foot."""
    planks, paint, solid = MB(), MB(), MB()
    M = rot_y(0.06)
    box(planks, v3(0, 0.3, 0), (0.066, 0.7, 0.066), WARM, M=M)
    for s in (-1, 1):
        box(planks, v3(s * 0.045, 1.025, 0), (0.062, 0.011, 0.088), shade(DARK, 1.05), M=M @ rot_z(-s * 0.5))
    box(paint, v3(0, 0.84, 0), (0.0685, 0.07, 0.0685), PAINT_WHITE, M=M)
    for sz in (-1, 1):
        for a, b in ((v3(0, 0.6, 0), v3(0, 0.74, 0)), (v3(-0.03, 0.7, 0), v3(0, 0.745, 0)), (v3(0.03, 0.7, 0), v3(0, 0.745, 0))):
            q = v3(0, 0, sz * 0.0662)
            beam(solid, M @ (a + q), M @ (b + q), 0.007, 0.0012, hexc('#efe6cf'), 0)
    bind(solid, v3(0, 0.52, 0), (0, 1, 0), 0.082, 4, 0.01)
    rng = random.Random(3)
    for k in range(6):
        a = k * math.tau / 6 + 0.3
        r = rng.uniform(0.055, 0.085)
        sphere(solid, v3(math.cos(a) * 0.13, 0.02, math.sin(a) * 0.13), r, shade(STONE, rng.uniform(0.75, 1.0)), 7, squash=(1.1, 0.7, 0.95))
    out(emit, 'trailPost', tri_planks=planks, paint=paint, solid=solid)


# ------------------------------------------------------------------ rowing boat
def rowboat_hull(cloth, solid, L):
    """Clinker planking on bent ribs. Returns the surface P(u, v) that the rest of the boat is fitted to."""
    P = hull_sheet(MB(), L, 0.68, 0.52, 0.16, lambda t, s: PAINT_WHITE, nu=2, nv=2, bow=2.0, stern=3.2, keel_rise=0.12, flare=0.6)
    e = 1e-3

    def N(u, v):
        u = min(max(u, 0.02), 0.98)
        n = norm(np.cross(P(u + e, v) - P(u - e, v), P(u, min(1, v + e)) - P(u, max(0, v - e))))
        return n if n[1] < 0 or abs(n[2]) > 0.3 and n[2] * (v - 0.5) > 0 else -n
    K = 7
    for sg in (-1, 1):
        for k in range(K):
            v0, v1 = 0.5 + sg * 0.5 * (k / K), 0.5 + sg * 0.5 * ((k + 1) / K)
            tone = 1.0 if k == K - 1 else 0.8 + 0.035 * (k % 2)
            # each strake stands proud of the one below it
            def S(u, w, v0=v0, v1=v1):
                v = v0 + (v1 - v0) * w
                fade = min(1.0, 14 * min(u, 1 - u))
                return P(u, v) + N(u, v) * (0.016 * (1 - w) + 0.002) * fade
            sheet(cloth, S, 34, 2, lambda u, w, tone=tone: shade(PAINT_WHITE, tone * (0.72 if w < 0.12 else 1.0)), flip=sg > 0)
        sheet(solid, lambda u, w, sg=sg: P(u, 0.5 + sg * 0.5 * w) - N(u, 0.5 + sg * 0.5 * w) * 0.012, 34, 10, lambda u, w: shade(hexc('#c79a62'), 0.72 + 0.1 * (int(w * 7) % 2) + 0.1 * w), flip=sg < 0)
    for u in np.linspace(0.1, 0.9, 13):
        pts = [P(u, v) - N(u, v) * 0.02 for v in np.linspace(0.03, 0.97, 17)]
        tube(solid, pts, [0.013] * 17, 5, [WOOD] * 17, [(0, 0)] * 17, cap=False)
    return P


def build_camp(emit):
    wall_tent(emit)
    spyglass(emit)
    trail_post(emit)


def build_camp_play(emit):
    drums(emit)
    fireworks(emit)
