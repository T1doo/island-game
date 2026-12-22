"""Furniture that only the merchant's boat brings (src/game/trade/goods.ts), part of the house-building kit: a blue and
white vase, a ship's lamp, a globe, a tea table, a carved screen, a rocking chair, a model ship and a gramophone.
Origin on the floor, front to +z, like everything in scenery_build.py.
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from skit import IRON, PAINT_WHITE, ROPE, WARM, WHITE, lathe, sheet, sphere, torus

WALNUT, ROSEWOOD, GOLD, BRASS = (0.52, 0.42, 0.36), (0.50, 0.34, 0.28), hexc('#d3a24a'), hexc('#c79a4b')
PORCELAIN, COBALT, LINEN, LACQUER, CLAY = hexc('#eef2f1'), hexc('#24489a'), hexc('#f4eee2'), hexc('#a8322a'), hexc('#7b4632')


# where the pictures lie on public/textures/art.webp (tools/textures/make_trade_art.py): x, y, width, height in pixels
ART = {'globe': (0, 0, 1024, 448), 'hills': (0, 456, 640, 328), 'vase': (648, 456, 376, 560), 'label': (0, 792, 176, 176), 'cloth': (184, 792, 160, 216), 'cane': (352, 792, 224, 224)}


def art(name, u0=0.0, u1=1.0, v0=0.0, v1=1.0, inset=1.5):
    """uv function for `sheet`: u to the right, v up, over a part of the picture."""
    x, y, w, h = ART[name]
    return lambda u, v: ((x + inset + (w - 2 * inset) * (u0 + (u1 - u0) * u)) / 1024, 1 - (y + inset + (h - 2 * inset) * (1 - (v0 + (v1 - v0) * v))) / 1024)


def bend(pts, n=4):
    """A smooth line through the points."""
    P = [np.array(p, float) for p in pts]
    P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
    out = []
    for a, b, c, d in zip(P, P[1:], P[2:], P[3:]):
        for i in range(n):
            t = i / n
            out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [P[-2]]


def T(pts, r, col, mb, sides=8):
    n = 4 if 2 < len(pts) < 10 else 1
    if n > 1:
        if hasattr(r, '__len__'):
            r = np.interp(np.arange((len(pts) - 1) * n + 1) / n, range(len(pts)), r)
        pts = bend(pts, n)
    tube(mb, [v3(*p) for p in pts], list(r) if hasattr(r, '__len__') else [r] * len(pts), sides, [col] * len(pts), [(0, 0)] * len(pts))


def turned(mb, prof, nu, nv, uv, at=(0, 0, 0), a0=0.0, a1=1.0):
    """Part of a turned body with a picture round it."""
    L = [0.0]
    for a, b in zip(prof, prof[1:]):
        L.append(L[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))

    def at_len(t):
        s = t * L[-1]
        for i in range(len(prof) - 1):
            if s <= L[i + 1] or i == len(prof) - 2:
                f = (s - L[i]) / max(1e-9, L[i + 1] - L[i])
                return prof[i][0] * (1 - f) + prof[i + 1][0] * f, prof[i][1] * (1 - f) + prof[i + 1][1] * f
    ang = lambda u: math.tau * (a0 + (a1 - a0) * u)
    sheet(mb, lambda u, v: v3(*at) + v3(at_len(v)[0] * math.sin(ang(u)), at_len(v)[1], at_len(v)[0] * math.cos(ang(u))), nu, nv, WHITE, uv=uv, flip=True)


def smooth_profile(points, n=6):
    """Catmull-Rom through the points of a profile."""
    P = [np.array(p, float) for p in points]
    P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
    out = []
    for a, b, c, d in zip(P, P[1:], P[2:], P[3:]):
        for i in range(n):
            t = i / n
            q = 0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
            out.append((max(0.0, float(q[0])), float(q[1])))
    return out + [tuple(P[-2])]


def vase(emit, out):
    """Tall blue and white vase on a rosewood stand, 0.95 m."""
    w, s, p = MB(), MB(), MB()
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        d = v3(math.cos(a), 0, math.sin(a))
        T([d * 0.19 + UP * 0.0, d * 0.2 + UP * 0.03, d * 0.15 + UP * 0.09, d * 0.165 + UP * 0.15], [0.016, 0.02, 0.016, 0.02], ROSEWOOD, w)
    lathe(w, [(0.0, 0.13), (0.17, 0.13), (0.19, 0.145), (0.19, 0.165), (0.17, 0.175), (0.0, 0.175)], 24, ROSEWOOD)
    torus(w, (0, 0.05, 0), 0.165, 0.011, ROSEWOOD, 24, 6)
    prof = smooth_profile([(0.095, 0.0), (0.105, 0.03), (0.13, 0.14), (0.185, 0.3), (0.215, 0.44), (0.19, 0.55), (0.1, 0.63), (0.072, 0.69), (0.075, 0.74), (0.115, 0.79)])

    for k in (0, 0.5):
        turned(p, prof, 28, 44, art('vase'), at=(0, 0.172, 0), a0=k, a1=k + 0.5)
    lathe(s, [(0.112, 0.962), (0.1, 0.955), (0.062, 0.9), (0.0, 0.88)], 24, shade(PORCELAIN, 0.7))
    # three plum branches
    rng = random.Random(4)
    for i in range(3):
        a = i * 2.2 + 0.4
        d = v3(math.cos(a), 0, math.sin(a))
        q = [v3(0, 0.86, 0), d * 0.05 + UP * 1.0, d * 0.13 + UP * 1.15, d * (0.15 + 0.05 * i) + UP * (1.3 + 0.05 * i)]
        T(q, [0.008, 0.007, 0.005, 0.003], hexc('#5b4032'), s, 6)
        for k in range(9):
            t = 0.25 + 0.75 * k / 8
            j = min(2, int(t * 3)); f = t * 3 - j
            c = q[j] * (1 - f) + q[j + 1] * f + v3(rng.uniform(-0.022, 0.022), rng.uniform(-0.012, 0.022), rng.uniform(-0.022, 0.022))
            for m in range(5):
                b = m * math.tau / 5
                sphere(s, c + v3(math.cos(b) * 0.0095, math.sin(b) * 0.0095, 0.002), 0.0085, hexc('#e8798a') if k % 3 else hexc('#f6d3d6'), 5)
            sphere(s, c + v3(0, 0, 0.007), 0.005, GOLD, 4)
    out(emit, 'bVase', tri_planks=w, solid=s, art=p)


def ship_lamp(emit, out):
    """A brass ship's lamp on a teak post with a rope-bound foot, 1.25 m. The light hangs over the middle (see HouseView)."""
    w, s, g = MB(), MB(), MB()
    lathe(w, [(0.0, 0.0), (0.2, 0.0), (0.21, 0.02), (0.19, 0.045), (0.09, 0.06), (0.055, 0.09), (0.03, 0.1)], 24, WALNUT)
    lathe(w, [(0.045, 0.06), (0.05, 0.12), (0.034, 0.2), (0.03, 0.5), (0.036, 0.76), (0.05, 0.8), (0.03, 0.83)], 14, WALNUT)
    for k in range(6):
        torus(s, (0, 0.24 + 0.021 * k, 0), 0.037, 0.0115, shade(ROPE, 0.95 + 0.06 * (k % 2)), 14, 6)
    y = 0.83
    lathe(s, [(0.0, 0.0), (0.12, 0.0), (0.13, 0.012), (0.13, 0.03), (0.105, 0.045), (0.1, 0.075), (0.115, 0.085), (0.095, 0.095)], 24, BRASS, at=(0, y, 0))
    lathe(g, smooth_profile([(0.082, 0.095), (0.1, 0.14), (0.104, 0.19), (0.095, 0.24), (0.078, 0.275)], 3), 20, hexc('#ffe2a8'), at=(0, y, 0))
    for i in range(6):
        a = i * math.tau / 6
        d = v3(math.cos(a), 0, math.sin(a))
        T([d * 0.1 + UP * (y + 0.09), d * 0.116 + UP * (y + 0.18), d * 0.088 + UP * (y + 0.285)], 0.0045, BRASS, s, 6)
    for h, r in ((0.14, 0.112), (0.235, 0.107)):
        torus(s, (0, y + h, 0), r, 0.0045, BRASS, 26, 5)
    lathe(s, [(0.09, 0.275), (0.115, 0.28), (0.118, 0.292), (0.085, 0.31), (0.06, 0.345), (0.062, 0.36), (0.03, 0.372), (0.028, 0.39), (0.0, 0.4)], 24, BRASS, at=(0, y, 0))
    torus(s, (0, y + 0.43, 0), 0.036, 0.006, BRASS, 18, 6, M=rot_x(math.pi / 2))
    out(emit, 'bShipLamp', tri_planks=w, solid=s, glow=g)


def globe(emit, out):
    """A standing globe in its ring, 1.05 m."""
    w, s, p = MB(), MB(), MB()
    lathe(w, [(0.0, 0.0), (0.2, 0.0), (0.215, 0.018), (0.19, 0.04)] + smooth_profile([(0.1, 0.055), (0.05, 0.1), (0.032, 0.18), (0.05, 0.27), (0.052, 0.31), (0.028, 0.37), (0.04, 0.42), (0.05, 0.45)], 4) + [(0.0, 0.46)], 24, WALNUT)
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        d = v3(math.cos(a), 0, math.sin(a))
        T([d * 0.045 + UP * 0.43, d * 0.18 + UP * 0.5, d * 0.285 + UP * 0.64, d * 0.295 + UP * 0.75], [0.015, 0.016, 0.014, 0.013], WALNUT, w)
    c = v3(0, 0.75, 0)
    lathe(w, [(0.268, -0.012), (0.315, -0.012), (0.322, 0.0), (0.315, 0.012), (0.268, 0.012), (0.268, -0.012)], 48, WALNUT, at=c)
    torus(s, c + UP * 0.0135, 0.292, 0.003, BRASS, 48, 4)
    M = rot_z(0.41)
    sheet(p, lambda u, v: c + M @ v3(0.245 * math.cos(math.pi * (v - 0.5)) * math.sin(math.tau * (u - 0.8)), 0.245 * math.sin(math.pi * (v - 0.5)), 0.245 * math.cos(math.pi * (v - 0.5)) * math.cos(math.tau * (u - 0.8))), 48, 28, WHITE, uv=art('globe'), flip=True)
    lathe(s, [(0.252, -0.007), (0.264, -0.007), (0.264, 0.007), (0.252, 0.007), (0.252, -0.007)], 56, BRASS, at=c, M=rot_x(math.pi / 2))
    for q in (-1, 1):
        sphere(s, c + M @ v3(0, q * 0.258, 0), 0.013, BRASS, 8)
    out(emit, 'bGlobe', tri_planks=w, solid=s, art=p)


def tea_table(emit, out):
    """A low tea table for sitting on the floor or a bench, 1.1 x 0.62, top at 0.42, laid with a clay teapot."""
    w, s, p = MB(), MB(), MB()
    n = 5
    for i in range(n):
        box(w, v3(0, 0.4, -0.25 + i * 0.125), (0.55, 0.018, 0.0615), shade(ROSEWOOD, 0.95 + 0.07 * (i % 2)), ch=0.005)
    for x in (-0.47, 0.47):
        for z in (-0.24, 0.24):
            sx, sz = math.copysign(1, x), math.copysign(1, z)
            T([(x, 0.385, z), (x + sx * 0.03, 0.3, z + sz * 0.02), (x + sx * 0.012, 0.13, z + sz * 0.008), (x - sx * 0.02, 0.035, z - sz * 0.012), (x + sx * 0.012, 0.0, z + sz * 0.008)], [0.034, 0.034, 0.024, 0.02, 0.026], ROSEWOOD, w)
    for z in (-0.27, 0.27):
        box(w, v3(0, 0.366, z), (0.44, 0.018, 0.009), ROSEWOOD, ch=0.004)
        for i in range(9):                                    # scallops hang from the apron, a gilt bead between two
            sphere(w, v3(-0.36 + 0.09 * i, 0.349, z), 0.042, ROSEWOOD, 12, squash=(1, 0.52, 0.2))
        for i in range(8):
            sphere(s, v3(-0.315 + 0.09 * i, 0.352, z + math.copysign(0.007, z)), 0.0065, GOLD, 6)
    for x in (-0.52, 0.52):
        box(w, v3(x, 0.355, 0), (0.009, 0.026, 0.21), ROSEWOOD, ch=0.004)
    y = 0.418
    # slatted tray, pot, pitcher, cups, a clay toad for luck, caddy and scoop
    box(w, v3(0.02, y + 0.018, 0.0), (0.27, 0.018, 0.165), shade(WALNUT, 0.8), ch=0.006)
    for i in range(11):
        box(w, v3(0.02, y + 0.041, -0.135 + i * 0.027), (0.255, 0.005, 0.0095), hexc('#c9a26a'), ch=0.002)
    t = y + 0.046
    body = smooth_profile([(0.03, 0.0), (0.052, 0.012), (0.066, 0.04), (0.056, 0.07), (0.034, 0.083)], 4)
    lathe(s, body, 24, CLAY, at=(-0.09, t, -0.03))
    lathe(s, [(0.036, 0.081), (0.036, 0.087), (0.02, 0.097), (0.0, 0.1)], 20, shade(CLAY, 0.9), at=(-0.09, t, -0.03)); sphere(s, v3(-0.09, t + 0.108, -0.03), 0.0095, CLAY, 8)
    T([(-0.033, t + 0.035, -0.03), (-0.005, t + 0.05, -0.03), (0.012, t + 0.082, -0.03)], [0.013, 0.009, 0.0065], CLAY, s, 8)
    torus(s, (-0.158, t + 0.045, -0.03), 0.026, 0.0062, CLAY, 16, 6, M=rot_x(math.pi / 2))
    lathe(s, smooth_profile([(0.024, 0.0), (0.036, 0.02), (0.031, 0.055), (0.036, 0.075)], 4), 20, hexc('#dfeae2'), at=(0.07, t, -0.075)); lathe(s, [(0.031, 0.05), (0.0, 0.05)], 16, hexc('#b5702c'), at=(0.07, t, -0.075))
    for i, (x, z) in enumerate(((0.06, 0.055), (0.13, 0.02), (0.19, 0.075), (0.2, -0.05))):
        lathe(s, [(0.013, 0.0), (0.014, 0.005), (0.026, 0.018), (0.031, 0.034), (0.029, 0.034), (0.023, 0.018), (0.0, 0.01)], 16, PORCELAIN, at=(x, t, z), cols=[COBALT, COBALT, PORCELAIN, COBALT, PORCELAIN, PORCELAIN, PORCELAIN])
        lathe(s, [(0.0265, 0.026), (0.0, 0.026)], 14, hexc('#c98235'), at=(x, t, z))
    sphere(s, v3(-0.17, t + 0.018, 0.085), 0.024, shade(CLAY, 1.15), 10, squash=(1.1, 0.75, 1)); sphere(s, v3(-0.152, t + 0.034, 0.09), 0.013, shade(CLAY, 1.15), 8)
    lathe(s, [(0.036, 0.0), (0.038, 0.004), (0.038, 0.085), (0.034, 0.09), (0.039, 0.092), (0.039, 0.11), (0.0, 0.114)], 20, hexc('#33584a'), at=(0.4, y, -0.12)); torus(s, (0.4, y + 0.045, -0.12), 0.0385, 0.003, GOLD, 20, 4)
    T([(0.33, y + 0.006, 0.1), (0.4, y + 0.006, 0.12), (0.47, y + 0.01, 0.15)], [0.004, 0.004, 0.012], hexc('#c9a26a'), s, 6)
    sheet(p, lambda u, v: v3(-0.475 + 0.155 * u, y + 0.004 + 0.0025 * math.sin(9 * u + 5 * v), 0.11 - 0.21 * v), 8, 8, WHITE, uv=art('cloth'), flip=True)
    out(emit, 'bTeaTable', tri_planks=w, solid=s, art=p)


def screen(emit, out):
    """A folding screen of four leaves, 1.9 m wide and 1.72 high: lattice above, a painted landscape on silk, carved boards below."""
    w, s, p = MB(), MB(), MB()
    n, wide, H = 4, 0.5, 1.72
    fold = 0.33
    x = -n * wide * math.cos(fold) / 2
    for i in range(n):
        a = fold if i % 2 else -fold
        M = rot_y(a)
        d = M @ v3(1, 0, 0)
        o = v3(x, 0, (0.08 if i % 2 else -0.08) * 1.0)
        c = o + d * wide / 2
        P = lambda lx, y, lz=0.0: c + M @ v3(lx, 0, lz) + UP * y
        h = wide / 2 - 0.012
        for sx in (-1, 1):
            box(w, P(sx * (h - 0.016), H / 2 + 0.02), (0.017, H / 2 - 0.02, 0.014), ROSEWOOD, M=M, ch=0.004)
            box(w, P(sx * (h - 0.016), 0.02), (0.024, 0.02, 0.022), ROSEWOOD, M=M, ch=0.005)
        for y, t in ((0.1, 0.016), (0.42, 0.014), (1.34, 0.014), (H - 0.02, 0.02)):
            box(w, P(0, y), (h - 0.03, t, 0.012), ROSEWOOD, M=M, ch=0.004)
        for sx in (-1, 1):                                       # little cloud heads on top
            sphere(w, P(sx * (h - 0.016), H + 0.012), 0.02, ROSEWOOD, 8)
        # painted silk, both sides
        for sg in (1, -1):
            sheet(p, lambda u, v, sg=sg: P((u - 0.5) * 2 * (h - 0.033) * sg, 0.434 + 0.892 * v, 0.003 * sg), 2, 3, WHITE, uv=art('hills', *((i / n, (i + 1) / n) if sg > 0 else ((n - 1 - i) / n, (n - i) / n))), flip=True)
        # lattice of the upper field: a ring between crossed bars
        for k in range(5):
            lx = (k - 2) * (h - 0.033) / 2.5
            box(w, P(lx, 1.52), (0.0045, 0.17, 0.006), ROSEWOOD, M=M, ch=0.0015)
        for k in range(4):
            box(w, P(0, 1.4 + 0.082 * k), (h - 0.033, 0.0045, 0.006), ROSEWOOD, M=M, ch=0.0015)
        torus(w, P(0, 1.522), 0.088, 0.0085, ROSEWOOD, 26, 6, M=M @ rot_x(math.pi / 2)); torus(w, P(0, 1.522), 0.045, 0.006, ROSEWOOD, 20, 5, M=M @ rot_x(math.pi / 2))
        # carved board below: a raised panel with a lotus
        box(w, P(0, 0.26), (h - 0.033, 0.145, 0.006), shade(ROSEWOOD, 0.85), M=M, ch=0.003)
        for sg in (1, -1):
            box(w, P(0, 0.26, 0.008 * sg), (h - 0.06, 0.115, 0.003), shade(ROSEWOOD, 1.1), M=M, ch=0.002)
            for k in range(7):
                b = math.pi * (0.12 + 0.76 * k / 6)
                q0, q1 = P(0, 0.21, 0.013 * sg), P(math.cos(b) * 0.1, 0.21 + math.sin(b) * 0.085, 0.013 * sg)
                T([q0, (q0 + q1) / 2, q1], [0.006, 0.014, 0.003], GOLD if k % 2 else shade(GOLD, 0.8), s, 6)
        x = float((o + d * wide)[0])
        for y in (0.3, 0.88, 1.5):
            if i < n - 1:
                e = o + d * wide
                cylinder(s, e + UP * (y - 0.03), e + UP * (y + 0.03), 0.007, 0.007, 8, BRASS)
    out(emit, 'bScreen', tri_planks=w, solid=s, art=p)


ROCK_R = 1.25
def rocker(emit, out):
    """A bentwood rocking chair with a cane seat and back, seat at 0.44. It rolls on its runners about a circle of ROCK_R."""
    w, s, p, q = MB(), MB(), MB(), MB()
    for x in (-0.25, 0.25):
        run = [v3(x, ROCK_R - math.sqrt(ROCK_R ** 2 - z * z) + 0.016, z) for z in [-0.56 + 1.0 * i / 12 for i in range(13)]]
        T([run[0] + v3(0, 0.03, -0.03)] + run + [run[-1] + v3(0, 0.05, 0.03), run[-1] + v3(0, 0.09, 0.0)], [0.013] + [0.017] * 13 + [0.016, 0.012], WALNUT, w)
        T([(x, 0.05, 0.27), (x * 1.02, 0.25, 0.25), (x * 1.0, 0.43, 0.22), (x * 1.03, 0.6, 0.19), (x * 1.04, 0.655, 0.1), (x * 1.04, 0.66, -0.06), (x * 1.0, 0.665, -0.235)], [0.017, 0.017, 0.018, 0.015, 0.016, 0.016, 0.013], WALNUT, w)
        T([(x, 0.05, -0.26), (x * 0.98, 0.25, -0.2), (x * 0.97, 0.43, -0.185), (x * 0.96, 0.7, -0.26), (x * 0.93, 0.95, -0.36), (x * 0.76, 1.09, -0.42)], [0.017, 0.017, 0.019, 0.017, 0.016, 0.015], WALNUT, w)
        T([(x, 0.12, 0.26), (x, 0.24, 0.05), (x, 0.13, -0.24)], 0.009, WALNUT, w, 7)
        # a curl of bentwood under each arm
        T([(x * 1.03, 0.45, 0.18), (x * 1.05, 0.56, 0.12), (x * 1.05, 0.6, 0.0), (x * 1.05, 0.55, -0.09), (x * 1.05, 0.49, -0.05), (x * 1.05, 0.5, 0.02), (x * 1.05, 0.54, 0.03)], [0.009] * 5 + [0.008, 0.007], WALNUT, w, 7)
    T([(-0.19, 1.09, -0.42), (-0.1, 1.135, -0.435), (0, 1.15, -0.44), (0.1, 1.135, -0.435), (0.19, 1.09, -0.42)], 0.016, WALNUT, w)
    for y, z in ((0.22, 0.255), (0.22, -0.205)):
        cylinder(w, v3(-0.25, y, z), v3(0.25, y, z), 0.01, 0.01, 7, WALNUT)
    for z, y in ((0.215, 0.43), (-0.185, 0.425)):
        cylinder(w, v3(-0.25, y, z), v3(0.25, y, z), 0.016, 0.016, 8, WALNUT)
    for x in (-0.245, 0.245):
        cylinder(w, v3(x, 0.425, -0.185), v3(x, 0.43, 0.215), 0.016, 0.016, 8, WALNUT)
    T([(-0.235, 0.56, -0.222), (0, 0.565, -0.245), (0.235, 0.56, -0.222)], 0.011, WALNUT, w)
    for fl in (False, True):
        d = -0.006 if fl else 0.0
        sheet(q, lambda u, v: v3(-0.24 + 0.48 * u, 0.435 - 0.012 * math.sin(math.pi * u) * math.sin(math.pi * v) + d, 0.21 - 0.39 * v), 10, 10, WHITE, uv=art('cane'), flip=not fl)
        sheet(q, lambda u, v: v3((-0.222 + 0.444 * u) * (1 - 0.18 * max(0, v - 0.6)), 0.57 + 0.53 * v, -0.228 - 0.19 * v - 0.022 * math.sin(math.pi * u) + d), 10, 12, WHITE, uv=art('cane'), flip=not fl)

    def pad(mb, c, half, M=None):
        from scenery_build import cushion
        cushion(mb, c, half, PAINT_WHITE, M=M, puff=0.4)
    pad(p, (0, 0.463, 0.015), (0.215, 0.032, 0.19)); pad(p, (0, 0.76, -0.262), (0.185, 0.145, 0.045), rot_x(-0.35))
    out(emit, 'bRocker', tri_planks=w, solid=s, paint=p, art=q)


def ship_model(emit, out):
    """A three-masted ship on a cradle upon a narrow cabinet; 0.95 wide, 1.5 high."""
    w, s = MB(), MB()
    box(w, v3(0, 0.36, 0), (0.44, 0.27, 0.16), shade(WALNUT, 0.95), ch=0.008); box(w, v3(0, 0.645, 0), (0.475, 0.016, 0.19), WALNUT, ch=0.007); box(w, v3(0, 0.085, 0), (0.455, 0.018, 0.172), WALNUT, ch=0.006)
    for x in (-0.41, 0.41):
        for z in (-0.135, 0.135):
            lathe(w, [(0.018, 0.0), (0.026, 0.02), (0.02, 0.05), (0.028, 0.075)], 10, WALNUT, at=(x, 0, z))
    for x in (-0.215, 0.215):
        box(w, v3(x, 0.36, 0.163), (0.198, 0.235, 0.007), shade(WALNUT, 1.12), ch=0.004); box(w, v3(x, 0.36, 0.171), (0.155, 0.19, 0.003), shade(WALNUT, 0.88), ch=0.002)
        torus(s, (x * 0.18, 0.375, 0.178), 0.018, 0.004, BRASS, 14, 5, M=rot_x(math.pi / 2)); sphere(s, v3(x * 0.18, 0.395, 0.176), 0.007, BRASS, 6)
    y0 = 0.661
    for x in (-0.15, 0.13):
        box(w, v3(x, y0 + 0.02, 0), (0.012, 0.022, 0.07), shade(WALNUT, 0.8), ch=0.003)
    box(w, v3(0, y0 + 0.006, 0), (0.21, 0.007, 0.03), shade(WALNUT, 0.8), ch=0.003); box(s, v3(0, y0 + 0.004, 0.115), (0.07, 0.002, 0.016), BRASS, ch=0)
    # hull: bow to +x
    B = y0 + 0.035
    half = lambda t: 0.052 * (math.sin(math.pi * min(1, 0.2 + 0.8 * t) * 0.5) if t < 0.5 else (1 - ((t - 0.5) / 0.5) ** 2.4)) ** 0.8
    top = lambda t: 0.105 + 0.05 * (1 - t) ** 2.5 + 0.035 * t ** 3
    HULL = lambda u, v: (NAVY if u > 0.66 else hexc('#e7d6ae') if u > 0.5 else hexc('#6e2f28'))
    NAVY = hexc('#1c3a5e')
    for sg in (1, -1):
        sheet(s, lambda u, v, sg=sg: v3(-0.27 + 0.54 * v + 0.05 * u * max(0, v - 0.85) / 0.15, B + top(v) * u + 0.035 * max(0, v - 0.8) ** 2 / 0.04 * (1 - u), sg * half(v) * (1 - (1 - u) ** 2.4) ** 0.6), 10, 26, HULL, flip=sg > 0)
        T([v3(-0.27 + 0.54 * t, B + top(t), sg * half(t)) for t in [i / 14 for i in range(15)]], 0.0035, GOLD, s, 5)
        for k in range(7):
            t = 0.2 + 0.085 * k
            box(s, v3(-0.27 + 0.54 * t, B + top(t) * 0.58, sg * (half(t) * 0.985)), (0.0065, 0.006, 0.002), hexc('#23201d'), ch=0)
    sheet(w, lambda u, v: v3(-0.27 + 0.54 * v, B + top(v) - 0.012, (u - 0.5) * 2 * half(v) * 0.98), 4, 20, hexc('#cfae7c'))
    box(s, v3(-0.272, B + 0.105, 0), (0.004, 0.045, 0.034), hexc('#1c3a5e'), ch=0.001)
    for z in (-0.018, 0, 0.018):
        box(s, v3(-0.277, B + 0.118, z), (0.002, 0.011, 0.006), hexc('#ffd99a'), ch=0)
    T([(0.26, B + 0.13, 0), (0.33, B + 0.165, 0), (0.41, B + 0.205, 0)], [0.006, 0.005, 0.003], hexc('#b98a58'), s, 6)
    for x, h, k in ((0.14, 0.5, 1.0), (-0.02, 0.56, 1.12), (-0.18, 0.43, 0.8)):
        y = B + 0.1
        T([(x, y, 0), (x, y + h * 0.55, 0), (x - 0.004, y + h, 0)], [0.0062, 0.005, 0.0025], hexc('#b98a58'), s, 7)
        box(s, v3(x, y + h * 0.5, 0), (0.014, 0.003, 0.014), hexc('#6b4a33'), ch=0.001)
        for j, (yy, hh, ww) in enumerate(((0.09, 0.15, 0.1), (0.265, 0.125, 0.08), (0.405, 0.085, 0.058))):
            yy, hh, ww = yy * k, hh * k, ww * k
            if yy + hh > h:
                continue
            cylinder(s, v3(x + 0.006, y + yy + hh, -ww), v3(x + 0.006, y + yy + hh, ww), 0.003, 0.003, 5, hexc('#8a6239'))
            for fl in (False, True):
                sheet(s, lambda u, v, yy=yy, hh=hh, ww=ww: v3(x + 0.007 + 0.034 * math.sin(math.pi * v * 0.92) * (1 - (2 * u - 1) ** 2 * 0.45) - (0.0012 if fl else 0), y + yy + hh * v, (u - 0.5) * 2 * ww * (1.06 - 0.1 * v)), 10, 8, lambda u, v: shade(hexc('#f1e6c9'), 0.86 if abs((u * 5) % 1 - 0.5) > 0.44 else 1.0), flip=fl)
        for sg in (1, -1):
            for q in (-0.022, 0, 0.022):
                cylinder(s, v3(x + q, B + 0.115, sg * 0.05), v3(x, y + h * 0.5, sg * 0.006), 0.0011, 0.0011, 3, hexc('#4a3a2b'), cap=False)
        sheet(s, lambda u, v: v3(x - 0.004 - 0.045 * u, y + h - 0.004 - 0.018 * v + 0.004 * math.sin(u * 7), 0.0005), 6, 2, LACQUER); sheet(s, lambda u, v: v3(x - 0.004 - 0.045 * u, y + h - 0.004 - 0.018 * v + 0.004 * math.sin(u * 7), -0.0005), 6, 2, LACQUER, flip=True)
    for a, b in (((0.14, 0.6, 0), (0.41, 0.205, 0)), ((0.14, 0.42, 0), (0.33, 0.165, 0)), ((-0.02, 0.655, 0), (0.14, 0.36, 0)), ((-0.18, 0.525, 0), (-0.02, 0.36, 0))):
        cylinder(s, v3(a[0], B + a[1], 0), v3(b[0], B + b[1], 0), 0.0012, 0.0012, 3, hexc('#4a3a2b'), cap=False)
    out(emit, 'bShipModel', tri_planks=w, solid=s)


def gramophone(emit, out):
    """A gramophone on a small cabinet of records, 1.35 m."""
    w, s, p = MB(), MB(), MB()
    box(w, v3(0, 0.34, 0), (0.25, 0.25, 0.23), shade(WALNUT, 0.95), ch=0.008); box(w, v3(0, 0.605, 0), (0.275, 0.016, 0.255), WALNUT, ch=0.008); box(w, v3(0, 0.08, 0), (0.262, 0.016, 0.242), WALNUT, ch=0.006)
    for x in (-0.21, 0.21):
        for z in (-0.19, 0.19):
            lathe(w, [(0.02, 0.0), (0.028, 0.02), (0.02, 0.05), (0.028, 0.075)], 10, WALNUT, at=(x, 0, z))
    box(w, v3(0, 0.34, 0.225), (0.215, 0.215, 0.01), shade(WALNUT, 0.45), ch=0.003)
    rng = random.Random(9)
    x = -0.19
    while x < 0.17:                                               # records in their sleeves
        t = rng.uniform(0.004, 0.009)
        box(s, v3(x, 0.32 + rng.uniform(-0.006, 0.006), 0.222), (t, 0.165, 0.018), rng.choice([hexc(c) for c in ('#b5462f', '#2f5d6b', '#d9b66a', '#e7dcc4', '#35485e', '#5b7a52', '#8c3b52')]), ch=0.001)
        x += t * 2 + 0.0015
    for sx in (-1, 1):
        box(w, v3(sx * 0.222, 0.34, 0.235), (0.02, 0.225, 0.01), WALNUT, ch=0.004)
    y = 0.621
    box(w, v3(0, y + 0.07, 0), (0.19, 0.06, 0.19), ROSEWOOD, ch=0.01); box(w, v3(0, y + 0.012, 0), (0.205, 0.012, 0.205), ROSEWOOD, ch=0.006); box(w, v3(0, y + 0.134, 0), (0.202, 0.009, 0.202), ROSEWOOD, ch=0.005)
    for sg in (1, -1):
        for k in range(5):
            b = math.pi * (0.1 + 0.8 * k / 4)
            T([v3(0, y + 0.045, 0.191 * sg), v3(math.cos(b) * 0.05, y + 0.045 + math.sin(b) * 0.03, 0.194 * sg), v3(math.cos(b) * 0.085, y + 0.045 + math.sin(b) * 0.055, 0.191 * sg)], [0.004, 0.009, 0.003], GOLD, s, 6)
    yt = y + 0.145
    lathe(s, [(0.0, 0.0), (0.165, 0.0), (0.165, 0.01), (0.15, 0.012), (0.0, 0.012)], 36, hexc('#4a6b52'), at=(0, yt, 0.0))
    rec = [(0.158, 0.013), (0.158, 0.017)]; cols = [hexc('#141517')] * 2
    for k in range(14):
        rec.append((0.152 - 0.007 * k, 0.0172 + 0.0004 * (k % 2))); cols.append(hexc('#1b1c1f') if k % 2 else hexc('#2b2d31'))
    lathe(s, rec, 40, hexc('#17181a'), at=(0, yt, 0.0), cols=cols); sheet(p, lambda u, v: v3(0.055 * v * math.cos(math.tau * u), yt + 0.0182, -0.055 * v * math.sin(math.tau * u)), 28, 3, WHITE, uv=lambda u, v: art('label')(0.5 + 0.485 * v * math.cos(math.tau * u), 0.5 + 0.485 * v * math.sin(math.tau * u))); sphere(s, v3(0, yt + 0.022, 0), 0.005, BRASS, 6)
    # crank, elbow, sound box and the horn with its petals
    T([(0.19, y + 0.07, 0.04), (0.235, y + 0.07, 0.04), (0.24, y + 0.035, 0.05), (0.242, y + 0.0, 0.07)], 0.0065, BRASS, s); T([(0.242, y + 0.0, 0.07), (0.285, y + 0.0, 0.07)], 0.011, WALNUT, w)
    T([(0, yt, -0.2), (0, yt + 0.06, -0.21), (0, yt + 0.12, -0.2), (0, yt + 0.15, -0.16)], [0.017, 0.016, 0.017, 0.02], BRASS, s, 10); box(s, v3(0, yt - 0.03, -0.205), (0.026, 0.05, 0.014), BRASS, ch=0.005)
    T([(0, yt + 0.075, -0.205), (0.04, yt + 0.072, -0.13), (0.088, yt + 0.055, -0.03), (0.1, yt + 0.04, 0.0)], [0.011, 0.01, 0.009, 0.009], BRASS, s)
    lathe(s, [(0.0, -0.007), (0.026, -0.007), (0.029, 0.0), (0.026, 0.007), (0.0, 0.007)], 18, BRASS, at=(0.102, yt + 0.034, 0.012), M=rot_z(math.pi / 2)); cylinder(s, v3(0.1, yt + 0.02, 0.015), v3(0.098, yt + 0.018, 0.03), 0.002, 0.001, 5, IRON)
    M = rot_x(1.02)
    o = v3(0, yt + 0.15, -0.165)

    def horn(u, v, inside=0.0):
        a = math.tau * u
        r = 0.018 + 0.03 * v + 0.24 * v ** 3.1
        flute = 1 + 0.075 * v ** 3 * abs(math.cos(a * 4)) - 0.03 * v ** 3
        y = 0.44 * v - 0.055 * max(0, v - 0.8) ** 2 / 0.04 * 0.5
        return o + M @ v3((r * flute - inside) * math.cos(a), y, (r * flute - inside) * math.sin(a))
    shine = lambda u, v: shade(GOLD, (0.82 + 0.3 * abs(math.cos(math.tau * u * 4)) ** 0.7) * (1.0 if v < 0.97 else 1.15))
    sheet(s, lambda u, v: horn(u, v), 64, 22, shine)
    sheet(s, lambda u, v: horn(u, v, 0.004), 64, 22, lambda u, v: shade(shine(u, v), 0.45 + 0.62 * v), flip=True)
    out(emit, 'bGramophone', tri_planks=w, solid=s, art=p)


def build_trade(emit, out):
    for f in (vase, ship_lamp, globe, tea_table, screen, rocker, ship_model, gramophone):
        f(emit, out)
