"""The tent one can walk into: a cream canvas wall tent under a coloured fly sheet, on a timber deck with a veranda.
The game relies on: floor top at y = 0.16, camp bed along the left wall with its top at y = 0.6, middle (-0.88, -0.45) and
the pillow at the back, door 1.5 m wide towards +Z, chair on the veranda with its seat at (1.16, 0.6, 2.42)."""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, norm, rot_x, rot_y, shade, tube, v3
from scenery_beach import HARD, out
from scenery_camp import BRASS, CREAM, FLOOR, boots, kettle, oil_lamp, peg, rucksack
from scenery_tower import beam
from skit import DARK, IRON, PAINT_WHITE, RED, STONE, WARM, WHITE, WOOD_PALE, lathe, rope, sheet, sphere, torus

LINEN = hexc('#e9dcc0')         # sun-bleached canvas
TAPE = hexc('#b89a6c')          # leather-brown webbing over the seams
OLIVE = hexc('#7d7a58')         # the mud flap along the bottom
W, L, HR, HW = 1.35, 1.65, 2.62, 1.45          # half width, half length, ridge, top of the walls
FW, F0, F1 = 1.82, -1.95, 3.12                 # fly sheet: half width, back and front edge
DX, D0, D1 = 1.78, -1.86, 3.2                  # deck: half width, back and front


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def face(mb, P, nu, nv, col, flip=False, flat=False):
    """A sheet of cloth seen from the side on which u runs to the right and v down (`flip`: from behind)."""
    sheet(mb, P, nu, nv, col, flip=not flip, flat=flat)


def deck(planks, solid):
    n = 22
    rng = random.Random(4)
    for i in range(n):
        x = -DX + 2 * DX * (i + 0.5) / n
        cut = rng.uniform(0.35, 0.65) * (D1 - D0) + D0                    # every board is two lengths, butted at a joist
        for a, b in ((D0, cut), (cut, D1)):
            box(planks, v3(x, FLOOR - 0.018, (a + b) / 2), (DX / n - 0.0035, 0.018, (b - a) / 2 - 0.0015), shade(WARM, rng.uniform(0.84, 1.06)))
    for z in np.linspace(D0 + 0.12, D1 - 0.12, 5):
        box(planks, v3(0, FLOOR - 0.1, z), (DX - 0.03, 0.06, 0.045), DARK)
    # closed all round with two boards, so that nothing shows under it where the ground falls away
    for k, (y, h) in enumerate(((FLOOR - 0.075, 0.07), (FLOOR - 0.225, 0.075), (FLOOR - 0.385, 0.08))):
        c = shade(WARM, 0.82 - 0.09 * k)
        for sx in (-1, 1):
            box(planks, v3(sx * (DX + 0.02), y, (D0 + D1) / 2), (0.02, h, (D1 - D0) / 2 + 0.04), c)
        for z in (D0 - 0.02, D1 + 0.02):
            box(planks, v3(0, y, z), (DX, h, 0.02), c)
    for sx in (-1, 1):
        for z in (D0, (D0 + D1) / 2, D1):
            box(planks, v3(sx * (DX + 0.035), FLOOR - 0.26, z), (0.045, 0.27, 0.06), shade(WARM, 0.7))
    # a broad step of split stone
    for x, w, t in ((-0.52, 0.29, 0.0), (0.05, 0.26, 0.012), (0.56, 0.23, -0.006)):
        yield v3(x, 0.0 + t, D1 + 0.26), (w, 0.07, 0.2)


def tent(emit):
    skin, inner, fly, planks, solid, glow, rk = MB(), MB(), MB(), MB(), MB(), MB(), MB()
    for c, h in deck(planks, solid):
        box(rk, c, h, shade(STONE, 1.05), M=rot_y(c[0] * 0.12), ch=0.02)

    # ---------------------------------------------------------------- canvas: roof and wall in one sheet a side
    def side(sx, inset):
        def P(u, v):
            z = (-1 + 2 * u) * (L - max(0, inset))
            belly = math.sin(math.pi * u)
            pole = 0.5 + 0.5 * math.cos(u * math.tau * 3)                        # the cloth is pulled up where a rope holds it
            if v < 0.58:
                t = v / 0.58
                x = t * (W + 0.05)
                y = HR + (HW - HR) * t - 0.06 * math.sin(math.pi * t) * (0.55 + 0.45 * belly) - 0.025 * belly * (1 - t) - 0.025 * (1 - pole) * t * t
            else:
                t = (v - 0.58) / 0.42
                x = W + 0.05 - 0.05 * t + 0.035 * math.sin(math.pi * t) * (1 - pole) + 0.01 * math.sin(u * 40) * t
                y = HW - 0.025 * (1 - pole) * (1 - t) + (FLOOR - 0.0 - HW) * t
            return v3(sx * (x - inset), y - inset * (1.1 if v < 0.58 else 0), z)
        return P

    def canvas(u, v):
        t = max(0.0, (v - 0.58) / 0.42)
        c = 1.0 - 0.16 * smooth(1 - t * 5) * (v > 0.5) - 0.1 * smooth((t - 0.62) / 0.38)          # shade under the fly, dust at the foot
        return shade(LINEN, c + 0.022 * math.sin(u * 23 + v * 9) * math.sin(v * 17) + 0.014 * math.sin(u * 61 + v * 31))
    for sx in (-1, 1):
        face(skin, side(sx, 0.0), 42, 22, canvas, flip=sx < 0)
        face(inner, side(sx, 0.022), 24, 16, lambda u, v: shade(CREAM, 0.94 - 0.12 * (1 - v)), flip=sx > 0)
        O = side(sx, -0.006)
        for k in range(7):                                                    # webbing over the seams, turned under at the foot
            u0 = min(max(k / 6, 0.012), 0.988)
            face(skin, lambda u, v, u0=u0: O(u0 + (u - 0.5) * 0.017, 0.56 + 0.44 * v), 1, 12, shade(TAPE, 0.98 if k % 6 else 0.88), flip=sx < 0)
        face(skin, lambda u, v: side(sx, -0.009)(u, 0.93 + 0.07 * v), 36, 2, lambda u, v: shade(OLIVE, 0.98 - 0.12 * v + 0.03 * math.sin(u * 37)), flip=sx < 0)
        face(skin, lambda u, v: side(sx, -0.009)(u, 0.588 + 0.022 * v), 36, 1, shade(TAPE, 0.9), flip=sx < 0)
        # a window in the middle of the wall: dark gauze with a hem, its cover rolled up above it and tied
        U0, U1, V0, V1 = 0.36, 0.64, 0.68, 0.83
        for mb, off, fl in ((skin, -0.007, sx < 0), (inner, 0.029, sx > 0)):
            Q = side(sx, off)
            face(mb, lambda u, v, Q=Q: Q(U0 + (U1 - U0) * u, V0 + (V1 - V0) * v), 28, 12, lambda u, v: shade(hexc('#4e564c'), 0.86 + 0.2 * ((int(u * 28) + int(v * 12)) % 2)), flip=fl, flat=True)
            Q = side(sx, off + (-0.004 if off < 0 else 0.004))
            for a, b, c, d in ((U0 - 0.012, U1 + 0.012, V0 - 0.012, V0), (U0 - 0.012, U1 + 0.012, V1, V1 + 0.012), (U0 - 0.012, U0, V0, V1), (U1, U1 + 0.012, V0, V1), (0.497, 0.503, V0, V1)):
                face(mb, lambda u, v, Q=Q, a=a, b=b, c=c, d=d: Q(a + (b - a) * u, c + (d - c) * v), 8 if b - a > 0.1 else 1, 6 if d - c > 0.1 else 1, shade(TAPE, 0.96), flip=fl)
        roll = [side(sx, -0.052)(u, 0.655) for u in np.linspace(U0 - 0.02, U1 + 0.02, 11)]
        tube(skin, roll, [0.034, 0.042, 0.04, 0.043, 0.041, 0.042, 0.04, 0.043, 0.041, 0.042, 0.034], 12, lambda i, j: shade(LINEN, 0.9 + 0.09 * (j % 3 == 0)), [(0, 0)] * 11)
        for k in (2, 8):
            torus(solid, roll[k], 0.047, 0.007, RED, 14, 5)

    def half(y):                                                              # half the tent's width at a height
        return W + 0.03 if y < HW else (W + 0.05) * (HR - y) / (HR - HW)
    for mb, z, flip, col in ((skin, -L + 0.004, True, LINEN), (inner, -L + 0.03, False, shade(CREAM, 0.88))):
        face(mb, lambda u, v, z=z: v3((2 * u - 1) * half(FLOOR + (HR - FLOOR) * v) * 0.995, FLOOR - 0.01 + (HR - FLOOR) * v, z - 0.02 * math.sin(math.pi * u) * math.sin(math.pi * v)), 16, 18,
              lambda u, v, col=col: shade(col, 0.96 - 0.1 * smooth(1 - v * 5) - 0.12 * smooth((v - 0.55) / 0.3)), flip=flip)
    face(skin, lambda u, v: v3((u - 0.5) * 0.05, FLOOR + (HR - FLOOR - 0.06) * v, -L - 0.022), 1, 12, TAPE, flip=True)
    D = 0.76
    TOP = 2.16
    for mb, z, flip, col in ((skin, L - 0.004, False, LINEN), (inner, L - 0.03, True, shade(CREAM, 0.9))):
        for sx in (-1, 1):
            face(mb, lambda u, v, z=z, sx=sx: v3(sx * (D + max(0.0, half(FLOOR + (TOP - FLOOR) * v) - D) * u) if half(FLOOR + (TOP - FLOOR) * v) > D else sx * half(FLOOR + (TOP - FLOOR) * v),
                                                    FLOOR - 0.01 + (TOP - FLOOR + 0.01) * v, z), 6, 16, lambda u, v, col=col: shade(col, 0.98 - 0.12 * smooth(1 - v * 5) - 0.1 * smooth((v - 0.6) / 0.3)), flip=flip if sx > 0 else not flip)
        face(mb, lambda u, v, z=z: v3((2 * u - 1) * half(2.12 + (HR - 2.12) * v), 2.12 + (HR - 2.12) * v, z), 10, 5, shade(col, 0.86), flip=flip)
    for sx in (-1, 1):                                                        # hems of the doorway
        face(skin, lambda u, v, sx=sx: v3(sx * (D + 0.045 * u), FLOOR + (1.92 - FLOOR) * v, L + 0.004), 1, 10, TAPE, flip=sx < 0)
        # the door: two curtains gathered to the sides, held by a cord
        def drape(u, v, sx=sx, back=0.0):
            tie = math.exp(-((v - 0.42) / 0.13) ** 2)
            wide = 0.27 + 0.1 * smooth((v - 0.5) / 0.5) - 0.19 * tie
            top = FLOOR + 0.05 + 1.86 * v
            f = 0.034 * (1 - 0.45 * tie) * math.sin(u * math.tau * 4 + 0.6 * math.sin(v * 5)) + 0.03 * tie
            x = D + 0.12 - wide * (1 - 0.35 * tie) * (u - 0.12)
            lim = max(0.02, half(top) - 0.05)
            return v3(sx * min(x, lim), top, L + 0.055 + f - back)
        face(skin, drape, 26, 20, lambda u, v: shade(LINEN, 0.9 + 0.09 * math.sin(u * math.tau * 4 + 0.6 * math.sin(v * 5)) - 0.1 * smooth((v - 0.7) / 0.3)), flip=sx > 0)
        face(skin, lambda u, v: drape(u, v, back=0.012), 26, 12, shade(LINEN, 0.72), flip=sx < 0)
        c = drape(0.45, 0.42)
        torus(solid, c, 0.058, 0.012, RED, 16, 6)
        rope(solid, c + v3(0, -0.02, 0.05), c + v3(sx * 0.015, -0.24, 0.055), 0, 0.007, 3, 4, RED)
        sphere(solid, c + v3(sx * 0.015, -0.26, 0.055), 0.02, RED, 8, squash=(1, 1.5, 1))

    # ---------------------------------------------------------------- fly sheet: from the back over the ridge to the veranda
    def lift(z):
        return smooth((z - 1.3) / 1.7)

    def cloth(u, v, off=0.0):
        s = 2 * u - 1
        z = F0 + (F1 - F0) * v
        k = lift(z)
        a = abs(s)
        ridge = HR + 0.15 + 0.1 * k
        eave = 1.5 + 0.56 * k
        hold = 0.5 + 0.5 * math.cos((v * 4) * math.tau)                      # where a rope pulls at the edge
        y = ridge + (eave - ridge) * a - 0.05 * math.sin(math.pi * a) * (1 + 0.8 * k) - 0.035 * a * a * (1 - hold) + 0.012 * math.sin(v * 26) * a * (1 - a)
        x = s * (FW - 0.05 * (1 - hold))
        return v3(x, y - off, z + (0.05 * a - 0.08 * math.sin(math.pi * a)) * (2 * v - 1) ** 5)

    seams = [k / 8 for k in range(9)]

    def dye(u, v):
        a = abs(2 * u - 1)
        c = 0.98 - 0.07 * (min(abs(v - s) for s in seams[1:-1]) < 0.006) + 0.05 * (1 - a) - 0.05 * smooth((a - 0.6) / 0.4)
        c += 0.02 * math.sin(v * 41 + a * 7) * math.sin(a * 13) + 0.016 * math.sin(v * 90 + a * 21)
        return shade(PAINT_WHITE, c)
    face(fly, cloth, 30, 64, dye, flip=True)
    face(skin, lambda u, v: cloth(u, v, 0.007), 20, 40, lambda u, v: shade(LINEN, 1.08 - 0.05 * (min(abs(v - s) for s in seams) < 0.02)), flip=False)      # lined with pale linen
    # cream borders and a cream band along the ridge
    trim = shade(LINEN, 1.06)
    for v0, v1 in ((0.0, 0.018), (0.982, 1.0)):
        face(skin, lambda u, v, v0=v0, v1=v1: cloth(u, v0 + (v1 - v0) * v, -0.004), 30, 1, trim, flip=True)
    for u0, u1 in ((0.0, 0.024), (0.976, 1.0), (0.485, 0.515)):
        face(skin, lambda u, v, u0=u0, u1=u1: cloth(u0 + (u1 - u0) * u, v, -0.004), 2 if u0 == 0.485 else 1, 48, trim, flip=True)
    # scalloped valance all round, with a cream hem

    def valance(E, n, flip):
        def drop(t):
            return 0.085 + 0.055 * abs(math.sin(t * math.pi * n)) ** 0.7
        for mb, a, b, c in ((fly, 0.0, 0.86, 0.92), (skin, 0.84, 1.0, 1.0)):
            for f, tone in ((flip, 1.0), (not flip, 0.8)):
                face(mb, lambda t, v: E(t) - UP * drop(t) * (a + (b - a) * v) + v3(0, 0, 0), n * 8, 1, shade(PAINT_WHITE if mb is fly else trim, c * tone), flip=f)
    valance(lambda t: cloth(t, 1.0), 11, True)
    valance(lambda t: cloth(t, 0.0), 11, False)
    for u, fl in ((0.0, False), (1.0, True)):
        valance(lambda t, u=u: cloth(u, t), 15, fl)

    # ---------------------------------------------------------------- frame
    cylinder(planks, v3(0, HR + 0.03, F0 - 0.1), v3(0, HR + 0.1, F1 + 0.12), 0.036, 0.034, 12, WARM)
    for z in (F0 - 0.1, F1 + 0.12):
        sphere(solid, v3(0, HR + (0.03 if z < 0 else 0.1), z), 0.045, BRASS, 10)
    cylinder(planks, v3(0, FLOOR, -L + 0.09), v3(0, HR - 0.03, -L + 0.09), 0.034, 0.03, 12, WARM)
    for z in (-L + 0.09, L - 0.09):
        for sx in (-1, 1):
            cylinder(planks, v3(sx * (W - 0.04), FLOOR, z), v3(sx * (W - 0.04), HW - 0.05, z), 0.028, 0.026, 10, WARM)
    for sx in (-1, 1):
        cylinder(planks, v3(sx * (W - 0.035), HW - 0.05, -L + 0.02), v3(sx * (W - 0.035), HW - 0.05, L - 0.02), 0.026, 0.026, 10, WARM)
        beam(planks, v3(sx * (W - 0.05), HW - 0.03, L - 0.09), v3(sx * 0.02, HR - 0.09, L - 0.09), 0.02, 0.025, WARM)
        # corner posts of the veranda, with a brace; rafters from the ridge carry the front edge of the fly
        top = cloth(0.5 + 0.5 * sx * 0.93, 0.965)
        cylinder(planks, v3(top[0], FLOOR - 0.02, top[2]), top + UP * 0.1, 0.036, 0.03, 12, WARM)
        lathe(solid, [(0.05, FLOOR), (0.05, FLOOR + 0.05), (0.038, FLOOR + 0.06)], 12, BRASS, at=(top[0], 0, top[2]))
        sphere(solid, top + UP * 0.13, 0.036, BRASS, 10)
        beam(planks, v3(0, HR + 0.02, top[2]), top - UP * 0.05, 0.02, 0.028, WARM)
        beam(planks, v3(top[0], top[1] - 0.5, top[2]), v3(sx * (abs(top[0]) - 0.42), top[1] + 0.13, top[2]), 0.016, 0.02, WARM)
        peg(planks, solid, top + UP * 0.06, v3(sx * 2.75, 0.0, 4.05))
        torus(solid, top + UP * 0.05, 0.04, 0.009, hexc('#e6dcc2'), 12, 5)
        for v in (0.0, 0.25, 0.5):
            e = cloth(0.5 + 0.5 * sx * 0.995, v)
            peg(planks, solid, e, v3(sx * 2.72, 0.0, e[2] * 1.06))
            torus(solid, e, 0.02, 0.006, BRASS, 10, 5)
        # a lantern on a hook at each post
        q = v3(sx * (abs(top[0]) - 0.54), top[1] - 0.3, top[2])
        rope(solid, q + UP * 0.35, q + UP * 0.43, 0, 0.005, 2, 4, IRON)
        oil_lamp(solid, glow, q)
    peg(planks, solid, v3(0, HR + 0.03, F0 - 0.06), v3(0, 0, -3.3))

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

    # ---------------------------------------------------------------- the veranda: a canvas chair, a crate with the kettle, the rucksack
    cx, cz, M = 1.16, 2.42, rot_y(-0.35)
    at = lambda x, y, z: v3(cx, FLOOR, cz) + M @ v3(x, y, z)
    for sx in (-1, 1):
        for s in (-1, 1):
            beam(planks, at(sx * 0.27, 0.0, -s * 0.2), at(sx * 0.27, 0.44, s * 0.2), 0.012, 0.018, WOOD_PALE)
        beam(planks, at(sx * 0.27, 0.0, -0.24), at(sx * 0.27, 0.0, 0.24), 0.013, 0.014, WOOD_PALE)
        beam(planks, at(sx * 0.27, 0.43, -0.2), at(sx * 0.27, 0.86, -0.27), 0.012, 0.018, WOOD_PALE)
        beam(planks, at(sx * 0.27, 0.43, 0.2), at(sx * 0.27, 0.63, 0.2), 0.012, 0.016, WOOD_PALE)
        beam(planks, at(sx * 0.27, 0.64, -0.25), at(sx * 0.27, 0.64, 0.24), 0.026, 0.01, WOOD_PALE)
        beam(planks, at(sx * 0.27, 0.43, -0.2), at(sx * 0.27, 0.43, 0.2), 0.013, 0.013, WOOD_PALE)
    for f, tone in ((True, 0.96), (False, 0.8)):
        face(fly, lambda u, v: at((2 * u - 1) * 0.27, 0.442 - 0.03 * math.sin(math.pi * u) - (0 if f else 0.004), -0.2 + 0.4 * v), 10, 4, shade(PAINT_WHITE, tone), flip=f)
        face(fly, lambda u, v: at((2 * u - 1) * 0.27, 0.62 + 0.22 * v, -0.235 - 0.036 * v - 0.03 * math.sin(math.pi * u) - (0 if f else 0.004)), 10, 3, shade(PAINT_WHITE, tone), flip=not f)
    kx, kz = -1.3, 2.2
    for k in range(4):
        for z in (-0.19, 0.19):
            box(planks, v3(kx, FLOOR + 0.05 + 0.1 * k, kz + z), (0.26, 0.042, 0.01), shade(WOOD_PALE, 0.86 + 0.05 * (k % 2)))
        for x in (-0.25, 0.25):
            box(planks, v3(kx + x, FLOOR + 0.05 + 0.1 * k, kz), (0.01, 0.042, 0.18), shade(WOOD_PALE, 0.9 - 0.05 * (k % 2)))
    for k in range(4):
        box(planks, v3(kx, FLOOR + 0.41, kz - 0.153 + 0.102 * k), (0.28, 0.011, 0.048), shade(WOOD_PALE, 0.94 + 0.04 * (k % 2)))
    kettle(solid, v3(kx - 0.1, FLOOR + 0.42, kz))
    for dx, dz, c in ((0.13, 0.08, '#d9e4e6'), (0.17, -0.07, '#c8553d')):
        p = (kx + dx, FLOOR + 0.42, kz + dz)
        lathe(solid, [(0.001, 0.004), (0.032, 0.0), (0.036, 0.08), (0.031, 0.08), (0.028, 0.012), (0.001, 0.012)], 14, hexc(c), at=p)
        torus(solid, v3(*p) + v3(0.045, 0.042, 0), 0.02, 0.005, hexc(c), 12, 5)
    rucksack(solid, v3(-1.3, FLOOR, 2.78), rot_y(1.0) @ rot_x(-0.14))
    boots(solid, v3(-1.05, FLOOR, L + 0.2), 0.4)

    def mat(u, v):
        return shade(hexc('#9c7a48'), 0.82 + 0.22 * ((int(u * 24) + int(v * 12)) % 2)) if 0.06 < u < 0.94 and 0.1 < v < 0.9 else hexc('#6b2f2a')
    sheet(solid, lambda u, v: v3((2 * u - 1) * 0.42, FLOOR + 0.012, 2.02 + (2 * v - 1) * 0.22), 24, 12, mat, flat=True)

    emit('tent', 'paint-deco', 0, fly, custom_normals=True)
    emit('tent', 'solid-in', 0, inner, custom_normals=True)
    emit('tent', 'solid', 0, skin_and(skin, solid), custom_normals=True)
    emit('tent', 'rock', 0, rk, **HARD)
    out(emit, 'tent', tri_planks=planks)
    emit('tent', 'glow', 0, glow)


def skin_and(a, b):
    a.merge(b)
    return a
