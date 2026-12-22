"""Pieces only the tea house 听松茶舍 has, a download of their own (tea_kit.glb: `build_kit.py --own tea`); what the houses on the mountain
share is in mount_items.py.
"""
import math
import random

from kit import HANGING, ITEMS, item, variant
from mount_items import B, W, _board, cup, grid, mesh, tea_things, teapot

SHARED = set(ITEMS)                             # everything up to here is in another kit


@item('tea_counter', w=3.2)
def tea_counter(k, w=3.2, d=0.62, h=1.0):
    """The counter: panelled front with fretwork (front +z), kettles, caddies, an abacus and trays of cakes on top."""
    q, b = w / 2, d / 2
    k.box(-q, h - 0.05, -b, q, h, b + 0.04, W, r=0.01)
    k.box(-q + 0.03, 0.08, -b + 0.05, q - 0.03, h - 0.05, b - 0.02, B)
    k.box(-q + 0.05, 0, -b + 0.08, q - 0.05, 0.08, b - 0.05, W)
    n = 4
    for i in range(n):
        x0, x1 = -q + 0.03 + (w - 0.06) * i / n, -q + 0.03 + (w - 0.06) * (i + 1) / n
        for x in (x0, x1):
            k.box(x - 0.025, 0.06, b - 0.03, x + 0.025, h - 0.05, b + 0.005, W, r=0.004, seg=1)
        k.box(x0 + 0.07, 0.14, b - 0.02, x1 - 0.07, 0.58, b - 0.004, W, r=0.006, seg=1)
        k.box(x0 + 0.12, 0.19, b - 0.006, x1 - 0.12, 0.53, b + 0.002, B, flat=True)
        grid(k, x0 + 0.05, 0.63, x1 - 0.05, h - 0.09, b - 0.012, 7, 3, t=0.012, d=0.014)
        for y in (0.61, h - 0.08):
            k.box(x0, y - 0.012, b - 0.022, x1, y + 0.012, b + 0.002, W)
    # on top, seen by the guests
    with k.push(-q + 0.5, h, 0.02, yaw=8):
        tea_things(k, 0)
    for i, m in enumerate(('celadon', 'terracotta', 'ceramic', 'celadon')):
        x = -0.55 + i * 0.17
        k.lathe([(0.045, 0), (0.062, 0.02), (0.062, 0.12), (0.045, 0.145), (0.04, 0.145), (0, 0.14)], m, x=x, y=h, z=-0.12, seg=18)
        k.cyl(x, h + 0.142, -0.12, 0.042, 0.026, W, seg=14, bev=0.006)
        k.box(x - 0.026, h + 0.045, -0.12 + 0.06, x + 0.026, h + 0.1, -0.12 + 0.064, 'paper', flat=True)
    with k.push(0.32, h, 0.0, yaw=-6):                                       # abacus
        for (a, c, e, f) in ((-0.15, -0.07, 0.15, -0.058), (-0.15, 0.058, 0.15, 0.07), (-0.15, -0.07, -0.138, 0.07), (0.138, -0.07, 0.15, 0.07), (-0.15, -0.026, 0.15, -0.018)):
            k.box(a, 0, c, e, 0.022, f, W, flat=True)
        for i in range(9):
            x = -0.122 + i * 0.0305
            k.tube([(x, 0.012, -0.06), (x, 0.012, 0.06)], 0.0015, 'brass', seg=4)
            for z in (-0.05, 0.05 - 0.011 * (i % 3), 0.039 - 0.011 * (i % 3), 0.028 - 0.011 * (i % 3), 0.017 - 0.011 * (i % 3)):
                k.ball(x, 0.012, z, 0.0095, 'walnut', sz=0.55, seg=7)
    for (x, m) in ((0.82, 'food_orange'), (1.17, 'petal_white')):             # steamed cakes under glass bells
        k.lathe([(0.05, 0), (0.06, 0.012), (0.02, 0.03), (0.02, 0.06), (0.14, 0.075), (0.15, 0.085), (0, 0.085)], 'ceramic', x=x, y=h, seg=26)
        for i in range(7):
            a = math.tau * i / 6
            r = 0.075 if i < 6 else 0
            k.box(x + math.cos(a) * r - 0.022, h + 0.085, math.sin(a) * r - 0.022, x + math.cos(a) * r + 0.022, h + 0.118, math.sin(a) * r + 0.022, m, r=0.005, seg=1)
    k.col(-q, 0, -b, q, h, b + 0.03)


@item('tea_wall', w=3.6)
def tea_wall(k, w=3.6, h=2.35, d=0.36, seed=12):
    """Wall of small drawers with brass rings below, tea jars on open shelves above (back at -z)."""
    rnd, q, b = random.Random(seed), w / 2, d / 2
    k.box(-q, 0, -b, q, h, -b + 0.02, B)
    k.box(-q, 0, -b, q, 0.07, b - 0.02, W)
    k.box(-q - 0.03, h - 0.03, -b, q + 0.03, h + 0.03, b + 0.03, W, r=0.008)
    k.box(-q - 0.015, h - 0.08, -b, q + 0.015, h - 0.03, b + 0.012, B, r=0.004, seg=1)
    for x in (-q, q - 0.035):
        k.box(x, 0, -b, x + 0.035, h, b, W, r=0.003, seg=1)
    nx, ny, y0, y1 = 12, 5, 0.07, 1.06
    k.box(-q, y0, -b, q, y1, b - 0.02, W)
    dw, dh = (w - 0.07) / nx, (y1 - y0) / ny
    for i in range(nx):
        for j in range(ny):
            x, y = -q + 0.035 + dw * i, y0 + dh * j
            k.box(x + 0.012, y + 0.012, b - 0.022, x + dw - 0.012, y + dh - 0.012, b - 0.004, B, r=0.004, seg=1)
            k.box(x + dw / 2 - 0.045, y + dh * 0.52, b - 0.005, x + dw / 2 + 0.045, y + dh * 0.52 + 0.062, b - 0.002, 'paper', flat=True)
            k.ball(x + dw / 2, y + dh * 0.34, b - 0.002, 0.011, 'brass', seg=7)
            k.lathe([(0.012, 0), (0.0155, 0.003), (0.012, 0.006)], 'brass', x=x + dw / 2, y=y + dh * 0.2, z=b, seg=8)
    k.box(-q, y1, -b, q, y1 + 0.03, b + 0.02, W, r=0.005, seg=1)
    rows = (y1 + 0.03, y1 + 0.47, y1 + 0.86)
    for r, y in enumerate(rows):
        if r:
            k.box(-q, y - 0.024, -b, q, y, b - 0.02, W, r=0.003, seg=1)
        x = -q + 0.13
        while x < q - 0.12:
            kind = rnd.choice(('jar', 'jar', 'jar', 'pot', 'cake', 'tin'))
            if kind == 'jar':
                m = rnd.choice(('celadon', 'terracotta', 'ceramic', 'navy'))
                s = rnd.uniform(0.85, 1.1) if r < 2 else 0.8
                k.lathe([(0.06 * s, 0), (0.095 * s, 0.05 * s), (0.1 * s, 0.13 * s), (0.06 * s, 0.2 * s), (0.052 * s, 0.22 * s), (0, 0.22 * s)], m, x=x, y=y, seg=16)
                k.lathe([(0.066 * s, 0.215 * s), (0.07 * s, 0.235 * s), (0.03 * s, 0.26 * s), (0, 0.265 * s)], 'silk_red' if rnd.random() < 0.3 else W, x=x, y=y, seg=14)
                k.box(x - 0.034, y + 0.075 * s, 0.098 * s, x + 0.034, y + 0.15 * s, 0.1015 * s, 'paper', flat=True)
                x += 0.235
            elif kind == 'pot':
                teapot(k, x, y, 0.02, 1.15, rnd.choice(('terracotta', 'bronze', 'celadon')), rnd.uniform(-15, 30))
                x += 0.27
            elif kind == 'cake':                                            # pressed tea, stood up in its wrapper
                k.cyl(x + 0.02, y + 0.095, -0.03, 0.092, 0.026, 'paper', seg=22, axis='z', bev=0.008)
                k.cyl(x + 0.02, y + 0.095, -0.0035, 0.035, 0.001, 'silk_red', seg=16, axis='z')
                k.box(x - 0.05, y, -0.05, x + 0.09, y + 0.02, 0.03, W, r=0.003, seg=1)
                x += 0.25
            else:
                for j in range(2):
                    k.cyl(x + j * 0.1 - 0.03, y, 0.02 * (j - 0.5), 0.042, 0.13, 'brass' if j else 'terracotta', seg=14, bev=0.005)
                x += 0.24
    k.col(-q, 0, -b, q, h, b)


@item('guzheng', w=1.63)
def guzheng(k, w=1.63):
    """Zither of twenty-one strings on its trestles; the player sits at -z. Strings run along x."""
    h, n = 0.66, 21
    # the body: a long box with a bulging top, wider at the head (+x)
    ds = [(-w / 2, 0.125), (-w / 2 + 0.22, 0.14), (0.0, 0.155), (w / 2 - 0.2, 0.17), (w / 2, 0.168)]
    bulge = lambda t: 0.042 * (1 - t * t)                                    # noqa: E731
    for i in range(len(ds) - 1):
        (xa, da), (xb, db) = ds[i], ds[i + 1]
        m = 8
        for j in range(m):
            t0, t1 = -1 + 2 * j / m, -1 + 2 * (j + 1) / m
            k.quad((xa, h + bulge(t0), t0 * da), (xa, h + bulge(t1), t1 * da), (xb, h + bulge(t1), t1 * db), (xb, h + bulge(t0), t0 * db), 'larch_board')
        for s in (-1, 1):
            a, b = (xa, h - 0.05, s * da), (xb, h - 0.05, s * db)
            c, d = (xb, h, s * db), (xa, h, s * da)
            k.quad(*((a, b, c, d) if s > 0 else (d, c, b, a)), W)
        k.quad((xa, h - 0.05, -da), (xb, h - 0.05, -db), (xb, h - 0.05, db), (xa, h - 0.05, da), W)
    for s, dd in ((-1, ds[0][1]), (1, ds[-1][1])):
        k.box(s * w / 2 - 0.012, h - 0.052, -dd - 0.004, s * w / 2 + 0.012, h + 0.03, dd + 0.004, W, r=0.006, seg=1)
        k.box(s * (w / 2 - 0.085) - 0.008, h + 0.01, -dd + 0.012, s * (w / 2 - 0.085) + 0.008, h + 0.056, dd - 0.012, W, r=0.003, seg=1)
    k.box(w / 2 - 0.2, h + 0.044, -0.06, w / 2 - 0.12, h + 0.046, 0.06, 'brass', flat=True)
    for i in range(n):
        f = i / (n - 1)
        z0, z1 = -0.142 + 0.284 * f, -0.105 + 0.21 * f
        bx = w / 2 - 0.27 - 0.62 * f ** 0.8                                  # the movable bridges stand on a slanting line
        t = (z0 + (z1 - z0) * (w / 2 - 0.085 - bx) / (w - 0.17)) / 0.158
        zb = t * 0.158
        yb = h + bulge(t) + 0.044
        k.tube([(w / 2 - 0.085, h + 0.057, z0), (bx, yb, zb), (-w / 2 + 0.085, h + 0.057, z1)], 0.0011 if i % 5 else 0.0016, 'chrome' if i % 5 else 'silk_red', seg=3, cap=False)
        k.tube([(bx, yb - 0.002, zb), (bx, yb - 0.046, zb - 0.013)], 0.004, 'ceramic', seg=4)
        k.tube([(bx, yb - 0.002, zb), (bx, yb - 0.046, zb + 0.013)], 0.004, 'ceramic', seg=4)
    for x in (-w / 2 + 0.3, w / 2 - 0.3):                                    # trestles
        for s in (-1, 1):
            k.tube([(x, h - 0.055, s * 0.1), (x, 0.3, s * 0.13), (x, 0.0, s * 0.19)], 0.018, W, seg=7)
        k.box(x - 0.022, h - 0.082, -0.17, x + 0.022, h - 0.052, 0.17, W, r=0.005, seg=1)
        k.box(x - 0.014, 0.26, -0.125, x + 0.014, 0.29, 0.125, W, r=0.004, seg=1)
    k.col(-w / 2, 0, -0.17, w / 2, h, 0.17)


@item('guzheng_stool')
def guzheng_stool(k, w=0.56, d=0.32, h=0.45):
    """The player's bench."""
    k.box(-w / 2, h - 0.035, -d / 2, w / 2, h, d / 2, W, r=0.008)
    k.box(-w / 2 + 0.03, h, -d / 2 + 0.02, w / 2 - 0.03, h + 0.022, d / 2 - 0.02, 'sage_fabric', r=0.01)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (w / 2 - 0.05), sz * (d / 2 - 0.04)
            k.box(x - 0.018, 0, z - 0.018, x + 0.018, h - 0.03, z + 0.018, W, r=0.004, seg=1)
        k.box(sx * (w / 2 - 0.05) - 0.01, 0.12, -d / 2 + 0.04, sx * (w / 2 - 0.05) + 0.01, 0.14, d / 2 - 0.04, W)
    k.seat('chair', 0, h + 0.02, d / 2 - 0.02, 0, '坐到古筝前')


@item('lotus', seed=2)
def lotus(k, seed=2, n=9, r=0.85, flowers=2):
    """Lotus: leaves on the water and standing above it, with flowers (origin at the water's surface)."""
    rnd = random.Random(seed)
    spots = []
    while len(spots) < n + flowers:
        a, q = rnd.uniform(0, math.tau), math.sqrt(rnd.random()) * r
        p = (math.cos(a) * q, math.sin(a) * q)
        if all(math.dist(p, s) > 0.2 for s in spots) or rnd.random() < 0.02:
            spots.append(p)
    for i, (x, z) in enumerate(spots):
        if i < n:
            up = 0.006 if i % 3 else rnd.uniform(0.16, 0.38)
            R, m = rnd.uniform(0.13, 0.22), 12
            cup_, tilt, ph = (0.0 if i % 3 else 0.05), rnd.uniform(-0.12, 0.12) * (i % 3 == 0), rnd.uniform(0, 6)
            pts = [(x, up, z)] + [(x + math.cos(t) * f * R, up + cup_ * f * f + tilt * f * R * math.cos(t) + (0.012 if i % 3 == 0 else 0.002) * math.sin(t * 5 + ph) * f, z + math.sin(t) * f * R) for f in (0.55, 1.0) for t in (ph + (math.tau - 0.16) * j / m for j in range(m + 1))]
            faces = []
            for j in range(m):
                a, b = 1 + j, 2 + j
                faces += [(0, b, a), (a, b, b + m + 1, a + m + 1)]
            mat = 'leaf' if rnd.random() < 0.6 else 'leaf_dark'
            mesh(k, pts, faces, mat)
            mesh(k, [(px, py - 0.003, pz) for px, py, pz in pts], [f[::-1] for f in faces], mat)
            if i % 3 == 0:
                k.tube([(x, -0.3, z), (x + 0.01, up, z)], 0.006, 'leaf', seg=5)
        else:
            y = rnd.uniform(0.3, 0.46)
            k.tube([(x - 0.02, -0.3, z), (x, y, z)], 0.006, 'leaf', seg=5)
            for ring, (cnt, L, out, m) in enumerate(((5, 0.1, 0.25, 'petal_white'), (7, 0.115, 0.55, 'petal_pink'), (8, 0.11, 0.95, 'petal_pink'))):
                for j in range(cnt):
                    a = math.tau * j / cnt + ring * 0.4
                    c, s = math.cos(a), math.sin(a)
                    bend = [(0.0, 0.0), (0.45, 0.5 - 0.2 * out), (1.0, 1.0 - 0.45 * out)]
                    row = []
                    for (f, g), wd in zip(bend, (0.012, 0.034, 0.003)):
                        d_, e = L * f * out + 0.006, L * g
                        row.append(((x + c * d_ - s * wd, y + e, z + s * d_ + c * wd), (x + c * d_ + s * wd, y + e, z + s * d_ - c * wd)))
                    vs = [p for r2 in row for p in r2]
                    fs = [(0, 1, 3, 2), (2, 3, 5, 4)]
                    mesh(k, vs, fs + [f[::-1] for f in fs], m)
            k.cyl(x, y, z, 0.016, 0.03, 'food_orange', seg=10, r2=0.024)


variant('lotus_b', 'lotus', seed=7, n=7, r=0.65, flowers=1)


@item('sign_tea')
def sign_tea(k):
    _board(k, 'sign_tea', 1.35, 0.434, 0.035)


HANGING.add('sign_tea')


@item('game_board')
def game_board(k, w=0.5, d=0.54):
    """Chinese chess board with its men set out, a cup beside it."""
    k.box(-w / 2, 0, -d / 2, w / 2, 0.018, d / 2, 'larch_board', r=0.004, seg=1)
    sx, sz = 0.05, 0.05
    for i in range(9):
        x = (i - 4) * sx
        for (z0, z1) in ((-4.5 * sz, -0.5 * sz), (0.5 * sz, 4.5 * sz)) if 0 < i < 8 else ((-4.5 * sz, 4.5 * sz),):
            k.box(x - 0.0009, 0.0181, z0, x + 0.0009, 0.0186, z1, 'black', flat=True)
    for j in range(10):
        z = (j - 4.5) * sz
        k.box(-4 * sx, 0.0181, z - 0.0009, 4 * sx, 0.0186, z + 0.0009, 'black', flat=True)
    men = [(i, 0) for i in range(9)] + [(1, 2), (7, 2)] + [(i, 3) for i in range(0, 9, 2)]
    for side, mat in ((1, 'silk_red'), (-1, 'black')):
        for n, (i, j) in enumerate(men):
            x, z = (i - 4) * sx, side * (4.5 - j) * sz
            if side > 0 and n == 13:                                         # red has opened the game
                z -= sz
            k.cyl(x, 0.0186, z, 0.0205, 0.011, 'bamboo', seg=16, bev=0.003)
            k.lathe([(0.0155, 0.0001), (0.0135, 0.0001)], mat, x=x, y=0.0296, z=z, seg=16, close=False)
            k.box(x - 0.006, 0.0296, z - 0.007, x + 0.006, 0.0299, z + 0.007, mat, flat=True)
    k.cyl(w / 2 + 0.09, 0, 0.1, 0.04, 0.006, 'bamboo', seg=14)
    cup(k, w / 2 + 0.09, 0.006, 0.1)
