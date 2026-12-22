"""Somebody's front door, as tall as a hand, at the foot of the tallest giant mushroom. In woodwork.glb.

The game relies on (src/game/play/SmallDoor.ts): the front lies in the plane z = 0, looking to +Z, y = 0 the ground; the
door's middle at (-0.062, 0.1), the round window at WINDOW with radius R; `tinyLight` is lit or not, `tinyCurtain` is one half,
hung from its outer edge (x = 0) towards +X, `tinyEyes` lie behind the slit, `tinyBoots` stand on the mat.
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from skit import IRON, lathe, sphere, torus

WINDOW, R = (0.098, 0.135), 0.036
BARK, CREAM, MOSS, RED = hexc('#8a6a4a'), hexc('#d8c6a4'), hexc('#6f8a3f'), hexc('#c2483a')
Q = rot_x(math.pi / 2)


def disc(mb, c, r, col, n=20, z=1):
    m = mb.add(c, v3(0, 0, z), col, (-1, 0))
    ids = [mb.add(c + v3(math.cos(a) * r, math.sin(a) * r, 0), v3(0, 0, z), shade(col, 0.9), (-1, 0)) for a in np.linspace(0, math.tau, n, endpoint=False)]
    for k in range(n):
        mb.tri(m, ids[k], ids[(k + 1) % n])


def house(emit):
    rng = random.Random(12)
    s, glow = MB(), MB()
    W, H, D = 0.18, 0.225, 0.34
    # rounded walls of daubed clay between posts of twig
    box(s, v3(0, H / 2 - 0.03, -D / 2 - 0.008), (W, H / 2 + 0.03, D / 2), CREAM, ch=0.012)
    for x in (-W, W):
        tube(s, [v3(x, -0.05, 0.0), v3(x + 0.003, 0.09, 0.004), v3(x * 0.99, H + 0.012, 0.0)], [0.013, 0.011, 0.012], 9, [BARK, shade(BARK, 1.15), BARK], [(0, 0)] * 3)
        for y in (0.055, 0.15):                                       # a knot on the twig
            sphere(s, v3(x * 1.02, y, 0.008), 0.008, shade(BARK, 0.8), 7)
    tube(s, [v3(-W - 0.02, H + 0.004, 0.003), v3(0, H + 0.01, 0.006), v3(W + 0.02, H + 0.004, 0.003)], [0.011, 0.0125, 0.011], 9, [BARK] * 3, [(0, 0)] * 3)
    # gable of upright splints
    top = 0.36
    for k in range(17):
        x = -W + 2 * W * (k + 0.5) / 17
        h = (top - H - 0.012) * (1 - abs(x) / (W + 0.03))
        box(s, v3(x, H + h / 2, -0.004), (W / 17 - 0.0008, h / 2, 0.005), shade(hexc('#a37b50'), rng.uniform(0.85, 1.1)), ch=0.0012)
    disc(s, v3(0, H + 0.058, 0.0035), 0.015, hexc('#2a221b'), 14)
    torus(s, v3(0, H + 0.058, 0.004), 0.016, 0.0035, shade(BARK, 1.2), 16, 6, M=Q)
    # roof: shakes no longer than a thumb nail, moss in between
    for sg in (-1, 1):
        a = math.atan2(top - H + 0.02, W + 0.03)
        dn, up = v3(sg * math.cos(a), -math.sin(a), 0), v3(sg * math.sin(a), math.cos(a), 0)
        L = 0.285
        ridge = v3(0, top + 0.012, 0)
        box(s, ridge + dn * L / 2 - v3(0, 0, D / 2 - 0.025), (L / 2, 0.004, D / 2 + 0.035), shade(BARK, 0.7), M=np.column_stack([dn, up, np.cross(dn, up)]), ch=0)
        for r in range(6):
            z = 0.062
            while z > -D:
                w = rng.uniform(0.022, 0.042)
                g = shade(hexc('#8f7a5e'), rng.uniform(0.78, 1.12))
                g = mix(g, MOSS, max(0.0, rng.uniform(-0.6, 0.85)))
                tilt = norm(dn * 1.0 + up * 0.12)
                n_ = norm(np.cross(np.cross(tilt, up), tilt))
                box(s, ridge + dn * (L * (r + 0.55) / 6) + up * 0.0085 - v3(0, 0, 0) + v3(0, 0, z - w / 2), (0.031, 0.0022, w / 2 - 0.0008), g, M=np.column_stack([tilt, n_, np.cross(tilt, n_)]), ch=0)
                z -= w
        for k in range(16):                                           # cushions of moss
            p = ridge + dn * rng.uniform(0.02, L * 0.95) + up * 0.011 + v3(0, 0, rng.uniform(-0.2, 0.05))
            sphere(s, p, rng.uniform(0.007, 0.015), shade(mix(MOSS, hexc('#a3b95a'), rng.random()), rng.uniform(0.85, 1.1)), 8, squash=(1, 0.55, 1))
        tube(s, [ridge + v3(0, -0.002, 0.066), ridge + dn * L * 0.5 + v3(0, 0.003, 0.068), ridge + dn * L * 1.04 + v3(0, 0, 0.066)], [0.0075, 0.007, 0.006], 8, [shade(BARK, 1.1)] * 3, [(0, 0)] * 3)
    tube(s, [v3(0, top + 0.02, 0.075), v3(0, top + 0.027, -0.05), v3(0, top + 0.022, -D)], [0.0085, 0.009, 0.0085], 8, [BARK] * 3, [(0, 0)] * 3)
    # chimney with a hat
    tube(s, [v3(0.085, 0.27, -0.1), v3(0.087, 0.37, -0.1), v3(0.1, 0.405, -0.1), v3(0.1, 0.44, -0.1)], [0.0125] * 4, 10, [hexc('#565a5c')] * 4, [(0, 0)] * 4)
    lathe(s, [(0.024, 0.0), (0.0, 0.016)], 12, hexc('#4a4d50'), at=(0.1, 0.448, -0.1))
    for k in range(3):
        a = k * 2.09
        cylinder(s, v3(0.1 + 0.011 * math.cos(a), 0.435, -0.1 + 0.011 * math.sin(a)), v3(0.1 + 0.011 * math.cos(a), 0.452, -0.1 + 0.011 * math.sin(a)), 0.0015, 0.0015, 5, IRON)
    # ---- the door: five boards with a round head, two long hinges, a knocker and a knob
    cx, w, h = -0.062, 0.049, 0.118
    n = 5
    for k in range(n):
        x0, x1 = -w + 2 * w * k / n, -w + 2 * w * (k + 1) / n
        xm = (x0 + x1) / 2
        t = h + math.sqrt(max(0, w * w - xm * xm))
        box(s, v3(cx + xm, 0.012 + (t - 0.012) / 2, 0.0035), (w / n - 0.0006, (t - 0.012) / 2, 0.005), shade(hexc('#3f7d86'), rng.uniform(0.86, 1.1)), ch=0.0015)
    for k in range(19):                                               # the frame of small stones, all the way round
        if k < 5 or k > 13:
            y = 0.012 + 0.025 * (k if k < 5 else 18 - k)
            p, M = v3(cx + (-1 if k < 5 else 1) * (w + 0.0095), y, 0.005), np.eye(3)
        else:
            a = math.pi - math.pi * (k - 4.5) / 9
            p, M = v3(cx + math.cos(a) * (w + 0.0095), h + math.sin(a) * (w + 0.0095), 0.005), rot_z(a)
        g = rng.uniform(0.62, 0.86)
        box(s, p, (0.0092, 0.0115, 0.0105), (g, g * 0.98, g * 0.92), M=M @ rot_z(rng.uniform(-0.06, 0.06)), ch=0.0032)
    for y in (0.045, 0.108):
        box(s, v3(cx - w + 0.024, y, 0.0092), (0.023, 0.0028, 0.0012), hexc('#2e2c2b'), ch=0)
        sphere(s, v3(cx - w + 0.048, y, 0.0092), 0.0042, hexc('#2e2c2b'), 8, squash=(1, 1, 0.4))
        for x in (0.006, 0.022, 0.038):
            sphere(s, v3(cx - w + x, y, 0.0104), 0.0013, hexc('#8a8785'), 6)
    sphere(s, v3(cx + w - 0.0125, 0.082, 0.013), 0.0052, hexc('#d9a93c'), 12)
    torus(s, v3(cx, 0.122, 0.0125), 0.0085, 0.0015, hexc('#c8973a'), 16, 6, M=Q)
    sphere(s, v3(cx, 0.1305, 0.011), 0.0034, hexc('#c8973a'), 8)
    # ---- the window
    c = v3(WINDOW[0], WINDOW[1], 0.0)
    disc(s, c + v3(0, 0, 0.0045), R, hexc('#1c2226'))
    torus(s, c + v3(0, 0, 0.008), R + 0.0035, 0.0062, hexc('#7a5636'), 28, 8, M=Q)
    for a in (0, math.pi / 2):
        box(s, c + v3(0, 0, 0.0125), (R, 0.0014, 0.0014), hexc('#7a5636'), M=rot_z(a), ch=0)
    box(s, c + v3(0, -R - 0.011, 0.016), (R + 0.008, 0.0028, 0.013), hexc('#8a6340'), ch=0.001)
    box(s, c + v3(0, -R - 0.004, 0.021), (R + 0.001, 0.007, 0.0075), hexc('#a5673c'), ch=0.002)       # a flower box
    for k in range(9):
        p = c + v3(-R + 2 * R * (k + 0.5) / 9, -R + 0.004, 0.021 + rng.uniform(-0.004, 0.004))
        tip = p + v3(rng.uniform(-0.003, 0.003), rng.uniform(0.007, 0.014), rng.uniform(0, 0.005))
        cylinder(s, p, tip, 0.0008, 0.0007, 4, hexc('#5f8a3c'))
        sphere(s, tip, 0.0034, rng.choice((hexc('#f4efe6'), hexc('#e5b53b'), hexc('#d86a86'))), 6, squash=(1, 0.6, 1))
    # ---- step, mat, lantern, letter box, a few logs, stones that lead away
    box(s, v3(cx, -0.004, 0.034), (0.07, 0.014, 0.028), hexc('#9d9a92'), M=rot_y(0.05), ch=0.005)
    box(s, v3(cx, -0.012, 0.115), (0.056, 0.0165, 0.032), hexc('#b58a4e'), M=rot_y(-0.07), ch=0.003)
    for k in range(9):
        box(s, v3(cx, 0.0047, 0.0885 + 0.0066 * k), (0.054, 0.0009, 0.002), hexc('#8d6735') if k % 2 else hexc('#d0a766'), M=rot_y(-0.07), ch=0)
    q = v3(0.025, 0.196, 0.004)
    tube(s, [q, q + v3(0, 0.004, 0.022), q + v3(0, -0.002, 0.034)], [0.0022, 0.002, 0.0016], 6, [IRON] * 3, [(0, 0)] * 3)
    L = q + v3(0, -0.026, 0.034)
    lathe(s, [(0.0, 0.0), (0.009, 0.0), (0.009, 0.003), (0.0075, 0.004)], 10, IRON, at=tuple(L - UP * 0.012))
    lathe(s, [(0.0105, 0.0), (0.004, 0.009), (0.0, 0.0125)], 10, IRON, at=tuple(L + UP * 0.0095))
    torus(s, L + UP * 0.0235, 0.0028, 0.0008, IRON, 8, 4, M=Q)
    for k in range(4):
        a = k * math.pi / 2 + 0.4
        cylinder(s, L + v3(math.cos(a) * 0.0078, -0.009, math.sin(a) * 0.0078), L + v3(math.cos(a) * 0.0078, 0.0098, math.sin(a) * 0.0078), 0.0008, 0.0008, 4, IRON)
    lathe(glow, [(0.0035, -0.008), (0.0065, -0.002), (0.006, 0.005), (0.002, 0.0088)], 10, hexc('#ffcf7a'), at=tuple(L))
    disc(glow, c + v3(0, 0, 0.0055), R - 0.0005, hexc('#ffc873'), 24)
    b = v3(0.215, 0, 0.1)
    cylinder(s, b - UP * 0.04, b + UP * 0.075, 0.0055, 0.0045, 8, BARK)
    box(s, b + v3(0, 0.086, 0), (0.0135, 0.0115, 0.021), RED, ch=0.0035)
    box(s, b + v3(0, 0.089, 0.0213), (0.009, 0.0016, 0.0006), hexc('#231c18'), ch=0)
    box(s, b + v3(0.0148, 0.098, -0.004), (0.0008, 0.011, 0.0018), hexc('#ece6d8'), ch=0)
    for k, (x, y) in enumerate(((0, 0), (1, 0), (2, 0), (3, 0), (0.5, 0.86), (1.5, 0.86), (2.5, 0.86), (1, 1.72), (2, 1.72))):
        p = v3(-0.262 + 0.0195 * x, 0.004 + 0.0195 * y, 0.03 + rng.uniform(-0.004, 0.004))
        cylinder(s, p - v3(0, 0, 0.034), p + v3(0, 0, 0.034), 0.0094, 0.0094, 9, shade(BARK, rng.uniform(0.75, 1.0)))
        disc(s, p + v3(0, 0, 0.0343), 0.0078, shade(hexc('#dcbf8c'), rng.uniform(0.9, 1.05)), 9)
    for k in range(11):
        t = k / 10
        p = v3(cx + 0.03 * math.sin(k * 1.3) + 0.16 * t * t, -0.004, 0.175 + 0.55 * t + rng.uniform(-0.01, 0.01))
        sphere(s, p, rng.uniform(0.017, 0.027), shade(hexc('#a9a69c'), rng.uniform(0.8, 1.05)), 9, squash=(1.15, 0.42, 0.9))
    for x, z, r in ((-0.225, 0.095, 0.02), (-0.25, 0.115, 0.013), (0.165, 0.045, 0.015)):      # toadstools of their own size
        cylinder(s, v3(x, -0.01, z), v3(x, r * 1.6, z), r * 0.3, r * 0.22, 8, hexc('#efe6d2'))
        lathe(s, [(r * 0.3, r * 1.35), (r, r * 1.3), (r * 0.92, r * 1.75), (r * 0.5, r * 2.2), (0.0, r * 2.35)], 14, hexc('#c94a3c'), at=(x, 0, z), cols=[hexc('#efe0c8')] + [hexc('#c94a3c')] * 4)
        for k in range(5):
            a = k * 1.256 + x * 9
            sphere(s, v3(x + math.cos(a) * r * 0.66, r * 2.03, z + math.sin(a) * r * 0.66), r * 0.13, hexc('#f6f0e4'), 6, squash=(1, 0.5, 1))
    emit('tinyHouse', 'solid', 0, s)
    emit('tinyLight', 'glow', 0, glow)


def loose(emit):
    mb = MB()                                                          # half a curtain, gathered in folds
    n, m = 14, 6
    ids = []
    for j in range(m + 1):
        y = R * (0.98 - 1.96 * j / m)
        row = []
        for i in range(n + 1):
            u = i / n
            x = R * u
            z = 0.0014 * math.sin(u * 22) * (0.5 + 0.5 * j / m)
            spot = (i + 3 * j) % 5 == 0
            row.append(mb.add(v3(x, y, z), norm(v3(-0.7 * math.cos(u * 22), 0, 1)), hexc('#f3ead6') if spot else hexc('#c9574a'), (-1, 0)))
        ids.append(row)
    for j in range(m):
        for i in range(n):
            mb.quad(ids[j + 1][i], ids[j + 1][i + 1], ids[j][i + 1], ids[j][i])
    emit('tinyCurtain', 'solid', 0, mb)
    mb = MB()
    for s in (-1, 1):
        sphere(mb, v3(s * 0.0078, 0, 0), 0.0064, hexc('#fbf7ea'), 10, squash=(0.85, 1.1, 0.35))
        sphere(mb, v3(s * 0.0072, -0.0002, 0.0018), 0.0034, hexc('#1a1614'), 8, squash=(1, 1.15, 0.3))
        sphere(mb, v3(s * 0.0072 + 0.0012, 0.0014, 0.0027), 0.001, (1, 1, 1), 6)
    emit('tinyEyes', 'solid', 0, mb)
    mb = MB()
    for s, yaw in ((-1, 0.12), (1, -0.3)):
        M = rot_y(yaw)
        o = v3(s * 0.0115, 0, 0)
        P = lambda x, y, z: o + M @ v3(x, y, z)
        g = hexc('#6d4326')
        tube(mb, [P(0, 0.0055, -0.007), P(0, 0.006, 0.004), P(0, 0.006, 0.013), P(0, 0.005, 0.0185)], [0.0062, 0.0066, 0.0064, 0.0035], 10, [g, shade(g, 1.1), shade(g, 1.15), g], [(0, 0)] * 4, squash=[(1.0, 0.95)] * 4)
        tube(mb, [P(0, 0.004, -0.005), P(0, 0.016, -0.0055), P(0, 0.027, -0.0055)], [0.0064, 0.0058, 0.0068], 12, [g, shade(g, 0.95), shade(g, 1.1)], [(0, 0)] * 3, cap=False)
        torus(mb, P(0, 0.027, -0.0055), 0.0068, 0.0013, hexc('#d9b56c'), 14, 6)
        cylinder(mb, P(0, 0.0255, -0.0055), P(0, 0.026, -0.0055), 0.006, 0.006, 10, hexc('#22160e'))
        box(mb, P(0, 0.0008, 0.0045), (0.0064, 0.0012, 0.0145), hexc('#2b1d13'), M=M, ch=0.0008)
        for k in range(3):
            tube(mb, [P(-0.004, 0.0125 + 0.003 * k, 0.0008 - 0.0012 * k), P(0.004, 0.0137 + 0.003 * k, 0.0008 - 0.0012 * k)], [0.0007] * 2, 4, [hexc('#e6d7b2')] * 2, [(0, 0)] * 2)
    emit('tinyBoots', 'solid', 0, mb)


def build_tiny(emit):
    house(emit)
    loose(emit)
