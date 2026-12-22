"""Pieces for the houses on the mountain (their own download: mount_kit.glb): lanterns, tea things, cushions, screens, scrolls,
the canopy bed and the wooden tub. `python tools/villa/build_kit.py --own mount` writes them.

See furniture.py for the conventions of an @item; the pictures come from make_mount_art.py (material `mount_art`).
"""
import math
import random

import bmesh
import mathutils

from decor import leaf_blade
from furniture import book_row
from kit import HANGING, item, variant
from make_mount_art import uv

W, B, ART = 'rosewood', 'rosewood_board', 'mount_art'
WARM = (1.0, 0.72, 0.44)


def pic(k, x0, y0, x1, y1, z, name, back=False):
    """A picture from the sheet on an upright face looking to +z (or, with `back`, to -z)."""
    u0, v0, u1, v1 = uv(name)
    if back:
        k.quad((x1, y0, z), (x0, y0, z), (x0, y1, z), (x1, y1, z), ART, uv=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    else:
        k.quad((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), ART, uv=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])


def grid(k, x0, y0, x1, y1, z, nx, ny, t=0.012, d=0.014, mat=W):
    for i in range(1, nx):
        x = x0 + (x1 - x0) * i / nx
        k.box(x - t / 2, y0, z - d / 2, x + t / 2, y1, z + d / 2, mat, flat=True)
    for j in range(1, ny):
        y = y0 + (y1 - y0) * j / ny
        k.box(x0, y - t / 2, z - d / 2, x1, y + t / 2, z + d / 2, mat, flat=True)


def mesh(k, pts, faces, mat):
    """Free-form surface: points and the corners of its faces, counter-clockwise from outside."""
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in pts]
    for f in faces:
        q = [vs[i] for i in f]
        if len(set(q)) > 2 and bm.faces.get(q) is None:
            bm.faces.new(q)
    k.emit(bm, mat)


def tassel(k, x, y, z, s=1.0, mat='silk_red'):
    k.cyl(x, y - 0.05 * s, z, 0.003, 0.05 * s, mat, seg=5)
    k.ball(x, y - 0.065 * s, z, 0.016 * s, 'brass', seg=8)
    k.lathe([(0.017 * s, 0.0), (0.012 * s, 0.13 * s), (0.005 * s, 0.15 * s), (0, 0.15 * s)], mat, x=x, y=y - 0.22 * s, z=z, seg=8)


# ================================================================ light
@item('palace_lantern', drop=0.35)
def palace_lantern(k, drop=0.35, r=0.2, h=0.36, power=85):
    """Six-sided lantern of dark wood and silk; hangs from the ceiling (origin where its cord is fixed)."""
    k.cyl(0, -drop, 0, 0.006, drop, 'black_metal', seg=6)
    k.cyl(0, -0.02, 0, 0.05, 0.02, W, seg=12)
    top, bot = -drop, -drop - h
    k.lathe([(0.03, 0.09), (0.06, 0.07), (r * 0.7, 0.03), (r * 1.18, 0.0), (r * 1.18, -0.03), (0, -0.03)], W, y=top, seg=6)
    k.lathe([(r * 0.62, 0), (r * 1.04, 0.0), (r * 1.04, 0.035), (0, 0.035)], W, y=bot - 0.005, seg=6)
    k.lathe([(r * 0.93, 0.03), (r * 0.93, h - 0.03)], 'glow', y=bot, seg=6, close=False)
    P = [(math.cos(math.tau * i / 6) * r, math.sin(math.tau * i / 6) * r) for i in range(6)]
    for i, (x, z) in enumerate(P):
        k.cyl(x, bot, z, 0.011, h, W, seg=6)
        x2, z2 = P[(i + 1) % 6]
        for y in (bot + h * 0.2, bot + h * 0.8):
            k.tube([(x, y, z), (x2, y, z2)], 0.006, W, seg=4)
        for f in (0.33, 0.67):
            a = (x + (x2 - x) * f, z + (z2 - z) * f)
            for (y0, y1) in ((bot + 0.03, bot + h * 0.2), (bot + h * 0.8, bot + h - 0.03)):
                k.cyl(a[0], y0, a[1], 0.005, y1 - y0, W, seg=4)
        k.tube([(x * 1.1, top - 0.01, z * 1.1), (x * 1.42, top + 0.02, z * 1.42), (x * 1.5, top + 0.06, z * 1.5)], 0.01, W, seg=5, r_end=0.005)
        tassel(k, x * 1.44, top + 0.02, z * 1.44, 0.7)
    tassel(k, 0, bot, 0, 1.3)
    k.lamp(0, bot + h / 2, 0, power=power, color=WARM, radius=0.14)


HANGING.add('palace_lantern')
variant('palace_lantern_s', 'palace_lantern', drop=0.18, r=0.14, h=0.26, power=50)
HANGING.add('palace_lantern_s')


@item('red_lantern')
def red_lantern(k, drop=0.16, r=0.17):
    """Round lantern of red silk under the eaves (origin where it hangs)."""
    k.cyl(0, -drop, 0, 0.005, drop, 'black_metal', seg=5)
    y = -drop - r * 0.95
    prof = [(r * 0.42, -r * 0.82)] + [(r * math.cos(a), r * 0.86 * math.sin(a)) for a in (math.pi * (-0.36 + 0.12 * i) for i in range(7))] + [(r * 0.42, r * 0.82)]
    k.lathe(prof, 'glow_red', y=y, seg=18, close=False)
    for i in range(12):
        a = math.tau * i / 12
        k.tube([(math.cos(a) * p * 1.012, y + q * 1.01, math.sin(a) * p * 1.012) for p, q in prof[::2]], 0.003, 'brass', seg=3, cap=False)
    for s in (-1, 1):
        k.cyl(0, y + s * r * 0.86 - 0.018, 0, r * 0.45, 0.036, 'brass', seg=16)
    tassel(k, 0, y - r * 0.9, 0, 1.2)
    k.lamp(0, y - 0.03, 0, power=16, color=(1.0, 0.42, 0.24), radius=0.15)


HANGING.add('red_lantern')


@item('floor_lantern')
def floor_lantern(k, w=0.26, h=0.62):
    """Square paper lantern that stands on the floor."""
    q = w / 2
    for x in (-q, q):
        for z in (-q, q):
            k.box(x - 0.011, 0, z - 0.011, x + 0.011, h, z + 0.011, W, r=0.002, seg=1)
    k.box(-q + 0.01, 0.07, -q + 0.01, q - 0.01, h - 0.04, q - 0.01, 'glow', flat=True)
    for y in (0.05, h - 0.045):
        k.box(-q - 0.008, y, -q - 0.008, q + 0.008, y + 0.022, q + 0.008, W, r=0.002, seg=1)
    for yaw in range(4):
        with k.push(yaw=90 * yaw):
            grid(k, -q, 0.07, q, h - 0.045, q - 0.002, 3, 5, t=0.007, d=0.01)
    k.lamp(0, h * 0.55, 0, power=26, color=WARM, radius=0.12)
    k.col(-q, 0, -q, q, h, q)


# ================================================================ tea
def teapot(k, x, y, z, s=1.0, mat='terracotta', yaw=0):
    with k.push(x, y, z, yaw=yaw, s=s):
        k.lathe([(0.035, 0), (0.058, 0.012), (0.068, 0.04), (0.055, 0.07), (0.03, 0.08), (0, 0.082)], mat, seg=18)
        k.lathe([(0.012, 0.08), (0.006, 0.09), (0.011, 0.1), (0, 0.105)], mat, seg=10)
        k.tube([(0.055, 0.03, 0), (0.09, 0.045, 0), (0.105, 0.075, 0)], 0.011, mat, seg=7, r_end=0.006)
        k.tube([(-0.05, 0.062, 0), (-0.09, 0.066, 0), (-0.1, 0.04, 0), (-0.062, 0.02, 0)], 0.006, mat, seg=6)


def cup(k, x, y, z, mat='celadon', s=1.0):
    k.lathe([(0.012 * s, 0), (0.016 * s, 0.004), (0.031 * s, 0.03 * s), (0.028 * s, 0.03 * s), (0.013 * s, 0.009), (0, 0.008)], mat, x=x, y=y, z=z, seg=14)
    k.lathe([(0.024 * s, 0.022 * s), (0, 0.022 * s)], 'food_orange', x=x, y=y, z=z, seg=12, close=False)


def tea_things(k, y, n=4, r=0.24):
    """A bamboo tray with pot, jug, cups and a tea caddy."""
    k.box(-0.25, y, -0.15, 0.25, y + 0.028, 0.15, 'bamboo', r=0.006, seg=1)
    k.box(-0.23, y + 0.0285, -0.13, 0.23, y + 0.0295, 0.13, 'black', flat=True)
    for i in range(16):
        k.box(-0.225 + i * 0.0285, y + 0.029, -0.13, -0.225 + i * 0.0285 + 0.02, y + 0.034, 0.13, 'bamboo', flat=True)
    teapot(k, -0.08, y + 0.034, -0.02, yaw=20)
    k.lathe([(0.026, 0), (0.036, 0.02), (0.03, 0.07), (0.034, 0.08), (0.03, 0.08), (0.02, 0.01), (0, 0.01)], 'celadon', x=0.07, y=y + 0.034, z=-0.06, seg=14)
    for i in range(n):
        cup(k, 0.05 + 0.065 * (i % 2) + 0.03, y + 0.034, 0.02 + 0.065 * (i // 2))
    k.cyl(-0.19, y + 0.034, -0.08, 0.032, 0.07, 'celadon', seg=14, bev=0.005)
    k.cyl(-0.19, y + 0.104, -0.08, 0.026, 0.014, W, seg=12)


@item('tea_table_low', w=1.2)
def tea_table_low(k, w=1.2, d=0.7, h=0.33, sets=True):
    """Low table with curled feet, laid for tea."""
    k.box(-w / 2, h - 0.035, -d / 2, w / 2, h, d / 2, W, r=0.008)
    k.box(-w / 2 + 0.04, h - 0.085, -d / 2 + 0.03, w / 2 - 0.04, h - 0.035, d / 2 - 0.03, B, r=0.003, seg=1)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (w / 2 - 0.07), sz * (d / 2 - 0.06)
            k.tube([(x, h - 0.06, z), (x + sx * 0.012, h * 0.45, z + sz * 0.012), (x - sx * 0.006, 0.03, z - sz * 0.006), (x - sx * 0.03, 0.022, z - sz * 0.03)], 0.026, W, seg=8, r_end=0.018)
    if sets:
        k.box(-w / 2 + 0.1, h, -0.1, w / 2 - 0.1, h + 0.003, 0.1, 'sage_fabric', flat=True)
        with k.push(0.0, h + 0.003, 0):
            tea_things(k, 0)
        for x in (-w / 2 + 0.17, w / 2 - 0.17):
            for z in (-d / 2 + 0.12, d / 2 - 0.12):
                k.cyl(x, h, z, 0.045, 0.006, 'bamboo', seg=14)
                cup(k, x, h + 0.006, z)
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)


@item('floor_cushion')
def floor_cushion(k, mat='sand_fabric', w=0.56, label='盘腿坐下', still='cushion'):
    """Square floor cushion with a buttoned middle; whoever sits on it looks to +z."""
    k.pillow(0, 0.05, 0, w, w, 0.11, mat, pitch=90, plump=0.62)
    k.ball(0, 0.103, 0, 0.012, 'brass', sy=0.5, seg=8)
    k.seat(still, 0, 0.075, 0, 0, label)


variant('floor_cushion_b', 'floor_cushion', mat='sage_fabric')
variant('floor_cushion_still', 'floor_cushion', mat='navy', w=0.62, label='坐下静心')


@item('rush_mat', w=2.6)
def rush_mat(k, w=2.6, d=2.0):
    """Woven mat bound with dark cloth."""
    k.box(-w / 2, 0, -d / 2, w / 2, 0.012, d / 2, 'rattan')
    for (x0, z0, x1, z1) in ((-w / 2, -d / 2, w / 2, -d / 2 + 0.05), (-w / 2, d / 2 - 0.05, w / 2, d / 2), (-w / 2, -d / 2, -w / 2 + 0.05, d / 2), (w / 2 - 0.05, -d / 2, w / 2, d / 2)):
        k.box(x0 - 0.002, 0, z0 - 0.002, x1 + 0.002, 0.015, z1 + 0.002, 'navy')


variant('rush_mat_s', 'rush_mat', w=1.5, d=1.1)


@item('brazier')
def brazier(k):
    """Clay brazier with glowing charcoal and an iron kettle on it."""
    k.cyl(0, 0, 0, 0.2, 0.03, 'granite', seg=20, bev=0.006)
    k.lathe([(0.11, 0.03), (0.13, 0.05), (0.15, 0.2), (0.165, 0.24), (0.14, 0.24), (0.12, 0.19), (0, 0.18)], 'terracotta', seg=22)
    k.box(-0.05, 0.075, 0.12, 0.05, 0.13, 0.15, 'black', flat=True)
    k.lathe([(0.12, 0.2), (0, 0.215)], 'glow_red', seg=14, close=False)
    for i in range(3):
        a = math.tau * i / 3
        k.tube([(math.cos(a) * 0.15, 0.24, math.sin(a) * 0.15), (math.cos(a) * 0.08, 0.265, math.sin(a) * 0.08)], 0.012, 'terracotta', seg=6)
    with k.push(0, 0.262, 0):
        k.lathe([(0.07, 0), (0.105, 0.03), (0.112, 0.08), (0.08, 0.13), (0.045, 0.145), (0, 0.148)], 'black_metal', seg=22)
        k.lathe([(0.01, 0.145), (0.008, 0.16), (0.014, 0.17), (0, 0.178)], 'brass', seg=10)
        k.tube([(0.09, 0.07, 0), (0.15, 0.1, 0), (0.17, 0.14, 0)], 0.018, 'black_metal', seg=8, r_end=0.009)
        k.tube([(math.cos(a) * 0.095, 0.115 + math.sin(a) * 0.15, 0) for a in (math.pi * i / 8 for i in range(9))], 0.006, 'brass', seg=6)
    k.lamp(0, 0.3, 0.2, power=6, color=(1.0, 0.4, 0.15), radius=0.08)
    k.col(-0.2, 0, -0.2, 0.2, 0.42, 0.2)


@item('tea_shelf', w=1.0)
def tea_shelf(k, w=1.0, h=1.7, d=0.3, seed=4):
    """Curio shelves of uneven compartments with tea caddies, bowls, pots and books (back at -z)."""
    rnd, t = random.Random(seed), 0.022
    x0, x1, z0, z1 = -w / 2, w / 2, -d / 2, d / 2
    k.box(x0, 0.08, z0, x1, h, z0 + 0.012, 'larch_board')
    for x in (x0, x1 - t):
        k.box(x, 0, z0, x + t, h, z1, W, r=0.003, seg=1)
    k.box(x0 - 0.02, h - t, z0, x1 + 0.02, h + 0.012, z1 + 0.02, W, r=0.005, seg=1)
    k.box(x0, 0.06, z0, x1, 0.44, z1 - 0.012, B)
    for i in (0, 1):
        a = x0 + 0.03 + i * (w / 2 - 0.02)
        k.box(a, 0.08, z1 - 0.014, a + w / 2 - 0.04, 0.42, z1, W, r=0.004, seg=1)
        k.ball(a + (0.05 if i else w / 2 - 0.09), 0.25, z1 + 0.004, 0.013, 'brass', seg=8)
    rows = [(0.44, 0.76, 0.62), (0.76, 1.04, 0.36), (1.04, 1.4, 0.68), (1.4, h - t, 0.45)]
    for (y0, y1, f) in rows:
        k.box(x0, y0 - t / 2, z0, x1, y0 + t / 2, z1, W, r=0.002, seg=1)
        m = x0 + w * f
        k.box(m - t / 2, y0, z0, m + t / 2, y1, z1 - 0.005, W)
        for (a, b) in ((x0 + t, m), (m, x1 - t)):
            c, y, hh, bw = (a + b) / 2, y0 + t / 2, y1 - y0 - 0.05, b - a
            kind = rnd.choice(('pots', 'caddy', 'bowl', 'books', 'pots', 'vase'))
            if kind == 'pots':
                teapot(k, c, y, 0.0, 1.0, rnd.choice(('terracotta', 'celadon', 'bronze')), rnd.uniform(-20, 40))
                if bw > 0.45:
                    cup(k, c + 0.17, y, 0.04), cup(k, c - 0.17, y, 0.03)
            elif kind == 'caddy':
                for i in range(max(1, int(bw / 0.13))):
                    x = a + 0.07 + i * 0.12
                    k.cyl(x, y, 0, 0.045, min(hh, 0.13), rnd.choice(('celadon', 'terracotta', 'ceramic', 'brass')), seg=14, bev=0.006)
                    k.cyl(x, y + min(hh, 0.13), 0, 0.036, 0.018, W, seg=12)
            elif kind == 'bowl':
                k.lathe([(0.04, 0), (0.05, 0.01), (0.1, 0.07), (0.095, 0.07), (0.03, 0.015), (0, 0.015)], 'celadon', x=c, y=y, seg=18)
            elif kind == 'books':
                book_row(k, a + 0.015, a + min(bw - 0.03, 0.34), y, z1 - 0.04, 0.2, rnd, min(hh, 0.24))
            else:
                s = min(1.0, hh / 0.26)
                k.lathe([(0.04 * s, 0), (0.075 * s, 0.07 * s), (0.07 * s, 0.12 * s), (0.022 * s, 0.19 * s), (0.03 * s, 0.24 * s), (0.022 * s, 0.24 * s)], rnd.choice(('celadon', 'ceramic')), x=c, y=y, seg=16)
    k.col(x0, 0, z0, x1, h, z1)


# ================================================================ seats, desk
@item('kang_bed', w=2.0)
def kang_bed(k, w=2.0, d=0.86, h=0.44):
    """Luohan bed: a wide low seat with carved rails on three sides, two bolsters and a little tea table in the middle (front +z)."""
    x0, x1, z0, z1 = -w / 2, w / 2, -d / 2, d / 2
    k.box(x0, h - 0.11, z0, x1, h - 0.05, z1, W, r=0.008)
    k.box(x0 + 0.05, h - 0.2, z1 - 0.06, x1 - 0.05, h - 0.11, z1 - 0.035, B)
    k.box(x0 + 0.05, h - 0.2, z0 + 0.03, x1 - 0.05, h - 0.11, z0 + 0.05, B)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (w / 2 - 0.06), sz * (d / 2 - 0.05)
            k.tube([(x, h - 0.09, z), (x + sx * 0.012, h * 0.45, z + sz * 0.012), (x - sx * 0.006, 0.04, z - sz * 0.006), (x - sx * 0.04, 0.03, z - sz * 0.02)], 0.036, W, seg=8, r_end=0.026)
    k.box(x0 + 0.04, h - 0.05, z0 + 0.05, x1 - 0.04, h + 0.03, z1 - 0.01, 'sage_fabric', r=0.03, seg=3)
    # rails
    k.box(x0, h - 0.05, z0, x1, h + 0.36, z0 + 0.03, W, r=0.006, seg=1)
    k.box(x0 + 0.55, h + 0.34, z0, x1 - 0.55, h + 0.45, z0 + 0.03, W, r=0.01, seg=1)
    for (a, b) in ((x0 + 0.06, x0 + 0.62), (x0 + 0.68, x1 - 0.68), (x1 - 0.62, x1 - 0.06)):
        k.box(a, h + 0.06, z0 + 0.028, b, h + 0.31, z0 + 0.036, B)
        grid(k, a + 0.03, h + 0.08, b - 0.03, h + 0.29, z0 + 0.036, 5, 3, t=0.01, d=0.012)
    for sx in (-1, 1):
        k.box(sx * w / 2, h - 0.05, z0, sx * (w / 2 - 0.03), h + 0.24, z1 - 0.12, W, r=0.006, seg=1)
        k.cyl(sx * (w / 2 - 0.16) - 0.0, h + 0.105, z0 + 0.12, 0.075, d - 0.34, 'silk_red', seg=16, axis='z', bev=0.015)
        k.pillow(sx * (w / 2 - 0.42), h + 0.2, z0 + 0.14, 0.4, 0.34, 0.13, 'sand_fabric' if sx < 0 else 'navy', pitch=-16, plump=0.4)
    with k.push(0, h + 0.03, -0.02):
        k.box(-0.24, 0.17, -0.26, 0.24, 0.2, 0.26, W, r=0.005, seg=1)
        for sx in (-1, 1):
            k.box(sx * 0.2 - 0.015, 0, -0.22, sx * 0.2 + 0.015, 0.17, 0.22, W, r=0.004, seg=1)
        teapot(k, -0.03, 0.2, -0.06, 1.0, 'celadon', 70)
        cup(k, -0.12, 0.2, 0.1), cup(k, 0.12, 0.2, 0.1)
    for sx in (-1, 1):
        k.seat('chair', sx * (w / 2 - 0.5), h + 0.03, z1 - 0.01, 0, '坐下')
    k.col(x0, 0, z0, x1, h + 0.03, z1)
    k.col(x0, 0, z0, x1, h + 0.4, z0 + 0.1)


@item('scholar_chair')
def scholar_chair(k):
    """Horseshoe-backed armchair of dark wood with a cane seat."""
    h, w, d = 0.46, 0.6, 0.48
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.tube([(sx * (w / 2 - 0.02), 0, sz * (d / 2 - 0.02)), (sx * (w / 2 - 0.035), h, sz * (d / 2 - 0.035)), (sx * (w / 2 - (0.03 if sz < 0 else -0.01)), h + (0.4 if sz < 0 else 0.25), sz * (d / 2 - 0.045))], 0.017, W, seg=8)
    k.box(-w / 2 + 0.01, h - 0.05, -d / 2 + 0.01, w / 2 - 0.01, h - 0.012, d / 2 - 0.01, W, r=0.006, seg=1)
    k.box(-w / 2 + 0.05, h - 0.014, -d / 2 + 0.05, w / 2 - 0.05, h, d / 2 - 0.04, 'rattan', r=0.004, seg=1)
    k.box(-w / 2 + 0.03, 0.09, d / 2 - 0.045, w / 2 - 0.03, 0.12, d / 2 - 0.005, W, r=0.004, seg=1)
    for sx in (-1, 1):
        k.box(sx * (w / 2 - 0.02) - 0.01, 0.14, -d / 2 + 0.03, sx * (w / 2 - 0.02) + 0.01, 0.165, d / 2 - 0.03, W)
    arc = []
    for i in range(17):
        a = math.pi * (i / 16)
        x, z = math.cos(a) * (w / 2 + 0.005), -math.sin(a) * 0.24 - 0.0
        arc.append((x, h + 0.25 + 0.17 * math.sin(a) ** 1.2, z - 0.02))
    arc = [(w / 2 + 0.03, h + 0.235, 0.24)] + arc + [(-w / 2 - 0.03, h + 0.235, 0.24)]
    k.tube(arc, 0.018, W, seg=8)
    k.strip([[(x, h - 0.01 + 0.43 * t, -d / 2 + 0.03 - 0.035 * math.sin(t * 2.6) - 0.02 * t) for x in (-0.075, -0.0, 0.075)] for t in (i / 6 for i in range(7))], B)
    k.strip([[(x, h - 0.01 + 0.43 * t, -d / 2 + 0.014 - 0.035 * math.sin(t * 2.6) - 0.02 * t) for x in (0.075, 0.0, -0.075)] for t in (i / 6 for i in range(7))], B)
    k.seat('chair', 0, h, d / 2 - 0.02, 0, '坐下')
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)
    k.col(-w / 2, 0, -d / 2 - 0.02, w / 2, h + 0.42, -d / 2 + 0.06)


@item('scholar_desk', w=1.6)
def scholar_desk(k, w=1.6, d=0.74, h=0.78):
    """Painting desk: a half-finished landscape under paperweights, brushes on their stand, ink stone, water jar (sitter at -z)."""
    k.box(-w / 2, h - 0.035, -d / 2, w / 2, h, d / 2, W, r=0.006)
    k.box(-w / 2 + 0.1, h - 0.12, -d / 2 + 0.05, w / 2 - 0.1, h - 0.035, d / 2 - 0.05, B)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.tube([(sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.07)), (sx * (w / 2 - 0.1), h - 0.03, sz * (d / 2 - 0.08))], 0.026, W, seg=8)
        k.box(sx * (w / 2 - 0.09) - 0.012, h * 0.5, -d / 2 + 0.07, sx * (w / 2 - 0.09) + 0.012, h * 0.5 + 0.03, d / 2 - 0.07, W)
    # felt and painting: seen from -z the picture must stand upright
    k.box(-0.5, h, -0.3, 0.42, h + 0.004, 0.26, 'navy', flat=True)
    u0, v0, u1, v1 = uv('sheet_ink')
    k.quad((-0.46, h + 0.006, -0.26), (-0.46, h + 0.006, 0.22), (0.38, h + 0.006, 0.22), (0.38, h + 0.006, -0.26), ART, uv=[(u1, v0), (u1, v1), (u0, v1), (u0, v0)])
    for x in (-0.44, 0.35):
        k.box(x - 0.014, h + 0.006, -0.2, x + 0.014, h + 0.024, 0.14, W, r=0.004, seg=1)
    # brush stand
    with k.push(0.62, h, 0.16, yaw=0):
        k.box(-0.13, 0, -0.045, 0.13, 0.02, 0.045, W, r=0.004, seg=1)
        for x in (-0.115, 0.115):
            k.cyl(x, 0.02, 0, 0.008, 0.3, W, seg=8)
        k.tube([(-0.15, 0.3, 0), (0, 0.325, 0), (0.15, 0.3, 0)], 0.009, W, seg=6)
        for i in range(5):
            x = -0.08 + i * 0.04
            k.cyl(x, 0.12, 0.012, 0.0055, 0.17, 'bamboo', seg=6)
            k.cyl(x, 0.07, 0.012, 0.001, 0.05, 'black', seg=7, r2=0.007)
    with k.push(0.6, h, -0.12):
        k.box(-0.085, 0, -0.06, 0.085, 0.024, 0.06, 'slate', r=0.008)
        k.lathe([(0.045, 0.0245), (0, 0.0245)], 'black', seg=16, close=False)
        k.box(-0.012, 0.024, -0.04, 0.012, 0.036, 0.04, 'lacquer', r=0.002, seg=1)
    k.lathe([(0.028, 0), (0.045, 0.02), (0.04, 0.05), (0.02, 0.055), (0.03, 0.065), (0.024, 0.065)], 'celadon', x=0.7, y=h, z=0.02, seg=14)
    k.cyl(-0.66, h, 0.2, 0.075, 0.2, 'celadon', seg=20, bev=0.008)                       # jar of rolled scrolls
    for i, (x, z, a) in enumerate(((-0.02, 0.01, -5), (0.03, -0.02, 7), (0.0, 0.03, 3))):
        with k.push(-0.66 + x, h + 0.05, 0.2 + z, roll=a):
            k.cyl(0, 0, 0, 0.018, 0.36 + 0.03 * i, 'paper', seg=10)
            k.cyl(0, 0.36 + 0.03 * i, 0, 0.011, 0.02, W, seg=8)
    k.box(-0.74, h, -0.2, -0.58, h + 0.02, 0.02, 'navy', r=0.002, seg=1)
    k.box(-0.73, h + 0.02, -0.19, -0.59, h + 0.036, 0.01, 'paper')
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)


# ================================================================ bedroom and bath
@item('lattice_bed', w=1.7)
def lattice_bed(k, w=1.7, L=2.06, H=2.24):
    """Canopy bed: four posts, a carved frieze, low lattice rails at the head and curtains tied back (head at -z)."""
    hw, z0, z1 = w / 2, -L / 2, L / 2
    k.box(-hw, 0.2, z0, hw, 0.38, z1, W, r=0.01)
    for x in (-hw + 0.12, hw - 0.12):
        for z in (z0 + 0.12, z1 - 0.12):
            k.box(x - 0.05, 0, z - 0.05, x + 0.05, 0.2, z + 0.05, W, r=0.01, seg=1)
    k.box(-hw + 0.05, 0.38, z0 + 0.05, hw - 0.05, 0.55, z1 - 0.03, 'linen_white', r=0.05, seg=3)
    k.box(-hw + 0.03, 0.47, z0 + 0.66, hw - 0.03, 0.6, z1 - 0.01, 'linen_white', r=0.05, seg=3)
    k.box(-hw + 0.02, 0.48, z1 - 0.72, hw - 0.02, 0.612, z1, 'silk_red', r=0.05, seg=3)
    k.box(-hw + 0.015, 0.485, z1 - 0.62, hw - 0.015, 0.616, z1 - 0.52, 'brass', r=0.05, seg=3)
    for x in (-w / 4, w / 4):
        k.pillow(x, 0.66, z0 + 0.3, w / 2 - 0.16, 0.42, 0.16, 'linen_white', pitch=-66, plump=0.4)
        k.pillow(x, 0.67, z0 + 0.48, w / 2 - 0.34, 0.3, 0.12, 'silk_red', pitch=-60, plump=0.4)
    for x in (-hw + 0.03, hw - 0.03):
        for z in (z0 + 0.03, z1 - 0.03):
            k.box(x - 0.03, 0.2, z - 0.03, x + 0.03, H, z + 0.03, W, r=0.006, seg=1)
    k.box(-hw - 0.03, H, z0 - 0.0, hw + 0.03, H + 0.05, z1 + 0.03, W, r=0.008, seg=1)
    k.box(-hw + 0.03, H - 0.012, z0 + 0.03, hw - 0.03, H, z1 - 0.03, 'linen')
    for (yaw, span, off) in ((0, hw - 0.06, z1 - 0.03), (90, L / 2 - 0.06, hw - 0.03), (-90, L / 2 - 0.06, hw - 0.03)):
        with k.push(yaw=yaw):
            k.box(-span, H - 0.24, off - 0.012, span, H - 0.21, off + 0.012, W)
            n = 9 if yaw == 0 else 11
            grid(k, -span, H - 0.21, span, H, off, n, 2, t=0.012, d=0.016)
    # head: a panel with a painting, rails beside the pillows
    k.box(-hw + 0.06, 0.38, z0 + 0.01, hw - 0.06, 1.16, z0 + 0.035, W, r=0.005, seg=1)
    u0, v0, u1, v1 = uv('land_wide')
    k.quad((-hw + 0.14, 0.62, z0 + 0.037), (hw - 0.14, 0.62, z0 + 0.037), (hw - 0.14, 1.1, z0 + 0.037), (-hw + 0.14, 1.1, z0 + 0.037), ART, uv=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    for sx in (-1, 1):
        x = sx * (hw - 0.03)
        k.box(x - 0.014, 0.8, z0 + 0.06, x + 0.014, 0.84, z0 + 0.7, W)
        for i in range(1, 6):
            z = z0 + 0.06 + 0.64 * i / 6
            k.box(x - 0.008, 0.38, z - 0.008, x + 0.008, 0.8, z + 0.008, W, flat=True)
        k.box(x - 0.016, 0.38, z0 + 0.69, x + 0.016, 0.86, z0 + 0.72, W)
        # curtains, gathered at the corners of the foot and at the head
        for (zc, sz) in ((z1 - 0.1, -1), (z0 + 0.1, 1)):
            rows = []
            for (y, spread, r) in ((H - 0.02, 0.3, 0.02), (1.7, 0.24, 0.024), (1.2, 0.1, 0.028), (1.1, 0.08, 0.026), (0.95, 0.13, 0.03), (0.6, 0.2, 0.028), (0.42, 0.22, 0.026)):
                rows.append([(x - sx * (0.045 + r * math.cos(i * 1.9)), y, zc + sz * spread * i / 14) for i in range(15)])
            k.strip(rows, 'sheer')
            k.lathe([(0.055, 0), (0.06, 0.02), (0.055, 0.04)], 'silk_red', x=x - sx * 0.045, y=1.13, z=zc + sz * 0.045, seg=10, close=False, sx=0.7)
    k.seat('lie', 0, 0.6, 0.12, 180, '躺到床上')
    k.col(-hw, 0, z0, hw, 0.6, z1)
    k.col(-hw, 0, z0 - 0.02, hw, 1.16, z0 + 0.12)


@item('wood_tub', w=1.5)
def wood_tub(k, w=1.5, d=0.86, h=0.66):
    """Oval bathing tub of staves with two brass hoops, steaming water with petals, a tray across it (long side along x)."""
    n = 34
    P = [(math.cos(math.tau * i / n), math.sin(math.tau * i / n)) for i in range(n)]
    for i in range(n):
        (a, b), (c, e) = P[i], P[(i + 1) % n]
        r0, r1 = (w / 2, d / 2), (w / 2 * 0.95, d / 2 * 0.94)
        hh = h + (0.07 if abs(a + c) > 1.8 else 0.0)
        g = 0.988
        k.quad((a * r0[0], hh, b * r0[1]), (c * r0[0], hh, e * r0[1]), (c * r1[0], 0, e * r1[1]), (a * r1[0] * g + c * r1[0] * (1 - g), 0, b * r1[1] * g + e * r1[1] * (1 - g)), 'larch')
        q = 0.93
        k.quad((c * r0[0] * q, hh, e * r0[1] * q), (a * r0[0] * q, hh, b * r0[1] * q), (a * r1[0] * q, 0.06, b * r1[1] * q), (c * r1[0] * q, 0.06, e * r1[1] * q), 'larch')
        k.quad((a * r0[0] * q, hh, b * r0[1] * q), (c * r0[0] * q, hh, e * r0[1] * q), (c * r0[0], hh, e * r0[1]), (a * r0[0], hh, b * r0[1]), 'larch')
    for (y, f) in ((0.12, 0.962), (0.5, 0.992)):
        k.lathe([(d / 2 * f + 0.004, 0), (d / 2 * f + 0.008, 0.035)], 'brass', y=y, seg=n, sx=w / d, close=False)
    k.lathe([(d / 2 * 0.9, h - 0.14), (0, h - 0.14)], 'water_still', seg=n, sx=w / d, close=False)
    k.lathe([(d / 2 * 0.88, 0.05), (0, 0.05)], 'teak', seg=n, sx=w / d, close=False)
    rnd = random.Random(3)
    for i in range(26):
        a, r = rnd.uniform(0, math.tau), math.sqrt(rnd.random()) * 0.8
        x, z, t = math.cos(a) * r * w / 2, math.sin(a) * r * d / 2, rnd.uniform(0, 3)
        c, s = math.cos(t) * 0.022, math.sin(t) * 0.022
        k.quad((x - c, h - 0.134, z - s), (x + s * 0.7, h - 0.131, z - c * 0.7), (x + c, h - 0.134, z + s), (x - s * 0.7, h - 0.131, z + c * 0.7), rnd.choice(('petal_pink', 'petal_pink', 'petal_white')))
    k.box(0.36, h + 0.002, -d / 2 - 0.05, 0.56, h + 0.024, d / 2 + 0.05, W, r=0.005, seg=1)
    k.cyl(0.46, h + 0.024, -0.16, 0.03, 0.07, 'glow', seg=12)
    cup(k, 0.46, h + 0.024, 0.02), teapot(k, 0.46, h + 0.024, 0.2, 0.9, 'celadon', 90)
    k.seat('lounge', -0.2, 0.2, 0, 90, '泡花瓣浴')
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)


@item('tub_stool')
def tub_stool(k):
    """Step stool with folded towels, a wooden bucket and a ladle beside it."""
    k.box(-0.2, 0.24, -0.14, 0.2, 0.27, 0.14, 'larch', r=0.005, seg=1)
    for x in (-0.16, 0.16):
        k.box(x - 0.012, 0, -0.12, x + 0.012, 0.24, 0.12, 'larch', r=0.003, seg=1)
    for i, m in enumerate(('linen_white', 'sage_fabric', 'linen_white')):
        k.box(-0.13 + 0.004 * i, 0.27 + i * 0.05, -0.1, 0.13 - 0.004 * i, 0.318 + i * 0.05, 0.1, m, r=0.02, seg=2)
    with k.push(0.42, 0, 0):
        k.lathe([(0.11, 0), (0.135, 0.22), (0.12, 0.22), (0.1, 0.03), (0, 0.03)], 'larch', seg=18)
        for y in (0.04, 0.16):
            k.lathe([(0.115 + y * 0.115, 0), (0.118 + y * 0.115, 0.022)], 'brass', y=y, seg=18, close=False)
        k.tube([(-0.03, 0.06, 0.05), (0.1, 0.36, -0.06)], 0.009, 'bamboo', seg=6)
    k.col(-0.2, 0, -0.14, 0.56, 0.34, 0.14)


@item('fold_screen', w=1.8)
def fold_screen(k, w=1.8, h=1.72, n=3, names=('scr_plum', 'scr_bamboo', 'scr_lotus')):
    """Folding screen, painted on both sides, standing in a shallow zigzag."""
    pw = w / n
    for i in range(n):
        a = 14 if i % 2 == 0 else -14
        c = -w / 2 + pw * (i + 0.5)
        with k.push(c, 0, 0, yaw=a):
            q = pw / 2 / math.cos(math.radians(14))
            for x in (-q + 0.016, q - 0.016):
                k.box(x - 0.016, 0, -0.014, x + 0.016, h, 0.014, W, r=0.004, seg=1)
            for (y0, y1) in ((h - 0.035, h), (h - 0.17, h - 0.145), (0.38, 0.405), (0.07, 0.1)):
                k.box(-q + 0.03, y0, -0.012, q - 0.03, y1, 0.012, W)
            grid(k, -q + 0.03, h - 0.145, q - 0.03, h - 0.035, 0, 5, 2, t=0.01, d=0.012)
            k.box(-q + 0.03, 0.1, -0.005, q - 0.03, 0.38, 0.005, B)
            pic(k, -q + 0.03, 0.405, q - 0.03, h - 0.17, 0.003, names[i % 3])
            pic(k, -q + 0.03, 0.405, q - 0.03, h - 0.17, -0.003, names[(i + 1) % 3], back=True)
    k.col(-w / 2, 0, -0.1, w / 2, h, 0.1)


@item('wedding_chest')
def wedding_chest(k, w=0.86, h=0.5, d=0.46):
    """Lacquered chest with brass fittings and a folded quilt on the lid."""
    k.box(-w / 2, 0.06, -d / 2, w / 2, h - 0.12, d / 2, 'silk_red', r=0.01)
    k.box(-w / 2 - 0.008, h - 0.118, -d / 2 - 0.008, w / 2 + 0.008, h, d / 2 + 0.008, 'silk_red', r=0.014)
    k.box(-w / 2 + 0.02, 0, -d / 2 + 0.02, w / 2 - 0.02, 0.06, d / 2 - 0.02, W)
    for x in (-w / 2 + 0.03, w / 2 - 0.03):
        k.box(x - 0.035, 0.055, d / 2, x + 0.035, h - 0.125, d / 2 + 0.003, 'brass')
        k.box(x - 0.035, h - 0.115, d / 2 + 0.008, x + 0.035, h - 0.005, d / 2 + 0.011, 'brass')
    k.cyl(0, h - 0.14, d / 2, 0.055, 0.008, 'brass', seg=20, axis='z')
    k.box(-0.012, h - 0.2, d / 2 + 0.008, 0.012, h - 0.13, d / 2 + 0.022, 'brass', r=0.003, seg=1)
    k.box(-w / 2 + 0.1, h, -d / 2 + 0.05, w / 2 - 0.1, h + 0.09, d / 2 - 0.05, 'navy', r=0.035, seg=3)
    k.box(-w / 2 + 0.13, h + 0.08, -d / 2 + 0.07, w / 2 - 0.13, h + 0.16, d / 2 - 0.07, 'linen_white', r=0.035, seg=3)
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)


@item('low_chest', w=1.1)
def low_chest(k, w=1.1, h=0.76, d=0.4):
    """Low cupboard with ring handles (back at -z)."""
    k.box(-w / 2, 0.1, -d / 2, w / 2, h - 0.03, d / 2 - 0.012, B)
    k.box(-w / 2 - 0.03, h - 0.035, -d / 2, w / 2 + 0.03, h, d / 2 + 0.02, W, r=0.008, seg=1)
    for x in (-w / 2 + 0.03, w / 2 - 0.03):
        for z in (-d / 2 + 0.03, d / 2 - 0.03):
            k.box(x - 0.03, 0, z - 0.03, x + 0.03, h - 0.03, z + 0.03, W, r=0.005, seg=1)
    n = 3
    for i in range(n):
        a = -w / 2 + 0.06 + i * (w - 0.12) / n
        b = a + (w - 0.12) / n
        k.box(a + 0.006, h - 0.2, d / 2 - 0.014, b - 0.006, h - 0.05, d / 2, W, r=0.004, seg=1)
        k.box(a + 0.006, 0.13, d / 2 - 0.014, b - 0.006, h - 0.215, d / 2, W, r=0.004, seg=1)
        for y in (h - 0.125, 0.36):
            k.cyl((a + b) / 2, y, d / 2, 0.018, 0.005, 'brass', seg=12, axis='z')
            k.tube([((a + b) / 2 + math.sin(t) * 0.02, y - 0.012 - math.cos(t) * -0.0 - 0.02 + math.cos(t) * 0.02, d / 2 + 0.01) for t in (math.tau * j / 10 for j in range(11))], 0.003, 'brass', seg=4)
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)


# ================================================================ on the walls, on tables
def _scroll(k, name, w, h):
    """Hanging scroll, back on z = 0, origin at its lower rod's middle."""
    pic(k, -w / 2, 0.02, w / 2, h, 0.012, name)
    k.box(-w / 2, 0.02, 0.004, w / 2, h, 0.011, 'paper')
    for y, r in ((0.0, 0.017), (h, 0.011)):
        k.cyl(-w / 2 - 0.035, y + 0.005, 0.02, r, w + 0.07, W, seg=10, axis='x')
        for x in (-w / 2 - 0.035, w / 2 + 0.015):
            k.cyl(x - (0.012 if x < 0 else -0.012), y + 0.005, 0.02, r * 1.3, 0.02, 'brass', seg=10, axis='x')
    k.tube([(-w * 0.3, h, 0.015), (0, h + 0.09, 0.01), (w * 0.3, h, 0.015)], 0.002, 'silk_red', seg=4)
    k.cyl(0, h + 0.09, 0.0, 0.006, 0.02, 'brass', seg=8, axis='z')


for _n, _r, _w, _h in (('scroll_land', 'land', 0.56, 1.33), ('scroll_poem', 'poem', 0.42, 1.4)):
    item(_n)(lambda k, r=_r, w=_w, h=_h: _scroll(k, r, w, h))
    HANGING.add(_n)


def _board(k, name, w, h, frame=0.03):
    """Lacquered name board, back on z = 0, origin at its middle, tipped a little towards whoever comes."""
    with k.push(0, 0, 0.03, pitch=7):
        k.box(-w / 2 - frame, -h / 2 - frame, 0, w / 2 + frame, h / 2 + frame, 0.03, W, r=0.008)
        pic(k, -w / 2, -h / 2, w / 2, h / 2, 0.0335, name)


item('sign_perch')(lambda k: _board(k, 'sign_perch', 1.0, 0.327))
HANGING.add('sign_perch')


def _couplet(k, name, w=0.2, h=1.34):
    k.box(-w / 2 - 0.012, 0, 0, w / 2 + 0.012, h, 0.022, W, r=0.006)
    pic(k, -w / 2, 0.012, w / 2, h - 0.012, 0.0232, name)


for _n, _r in (('couplet_perch_r', 'couplet_r'), ('couplet_perch_l', 'couplet_l')):
    item(_n)(lambda k, r=_r: _couplet(k, r))
    HANGING.add(_n)


@item('bonsai_stand')
def bonsai_stand(k, h=0.72, seed=5, stand=True):
    """A small old pine in a shallow dish on a tall stand."""
    rnd = random.Random(seed)
    if stand:
        k.box(-0.2, h - 0.03, -0.16, 0.2, h, 0.16, W, r=0.006, seg=1)
        for x in (-0.16, 0.16):
            for z in (-0.12, 0.12):
                k.box(x - 0.014, 0, z - 0.014, x + 0.014, h - 0.03, z + 0.014, W, r=0.003, seg=1)
        for (a, b) in ((-0.12, 0), (0.12, 0)):
            k.box(-0.16, 0.18, a - 0.008, 0.16, 0.2, a + 0.008, W)
        k.box(-0.16, h - 0.09, 0.11, 0.16, h - 0.03, 0.126, B)
        k.col(-0.2, 0, -0.16, 0.2, h, 0.16)
    else:
        h = 0.0
    k.box(-0.17, h + 0.012, -0.11, 0.17, h + 0.07, 0.11, 'celadon', r=0.018)
    for x in (-0.12, 0.12):
        k.box(x - 0.02, h, -0.08, x + 0.02, h + 0.014, 0.08, 'celadon')
    k.box(-0.155, h + 0.06, -0.095, 0.155, h + 0.074, 0.095, 'moss', r=0.006, seg=1)
    k.ball(0.09, h + 0.075, 0.03, 0.035, 'granite', sy=0.8, seg=9)
    pts = [(-0.06, h + 0.07, 0), (-0.03, h + 0.14, 0.01), (0.03, h + 0.2, 0.0), (0.0, h + 0.28, -0.01), (-0.06, h + 0.34, 0.0), (-0.04, h + 0.42, 0.01)]
    k.tube(pts, 0.022, 'walnut', seg=8, r_end=0.007)
    pads = [((0.03, h + 0.2, 0), (0.15, h + 0.23, 0.03), 0.085), ((0.0, h + 0.28, 0), (-0.16, h + 0.27, 0.02), 0.09), ((-0.06, h + 0.34, 0), (0.07, h + 0.37, -0.02), 0.08), ((-0.04, h + 0.42, 0), (-0.05, h + 0.45, 0.0), 0.075), ((-0.03, h + 0.14, 0), (-0.08, h + 0.18, 0.1), 0.05)]
    for (a, b, r) in pads:
        k.tube([a, b], 0.007, 'walnut', seg=5, r_end=0.004)
        for i in range(9):
            t, q = rnd.uniform(0, math.tau), math.sqrt(rnd.random()) * r
            c = (b[0] + math.cos(t) * q, b[1] + 0.008, b[2] + math.sin(t) * q * 0.8)
            k.ball(*c, rnd.uniform(0.024, 0.036), rnd.choice(('leaf_dark', 'leaf_dark', 'leaf')), sy=0.5, seg=7)


variant('bonsai_small', 'bonsai_stand', stand=False, seed=9)


@item('flower_vase')
def flower_vase(k, seed=2, h=0.34, mat='celadon'):
    """Tall vase with branches of plum blossom."""
    rnd = random.Random(seed)
    k.lathe([(0.05, 0), (0.06, 0.01), (0.1, h * 0.4), (0.095, h * 0.62), (0.035, h * 0.86), (0.045, h), (0.036, h), (0.028, h * 0.86), (0, h * 0.8)], mat, seg=20)
    for b in range(5):
        an, y, x, z = rnd.uniform(0, math.tau), h * 0.9, 0.0, 0.0
        pts, lean = [(0, y, 0)], rnd.uniform(0.25, 0.55)
        for i in range(6):
            an += rnd.uniform(-0.5, 0.5)
            x, z, y = x + math.cos(an) * 0.07 * lean * 1.6, z + math.sin(an) * 0.07 * lean * 1.6, y + 0.085
            pts.append((x, y, z))
        k.tube(pts, 0.006, 'walnut', seg=5, r_end=0.002)
        for p in pts[2:]:
            for _ in range(3):
                q = tuple(c + rnd.uniform(-0.028, 0.028) for c in p)
                k.ball(*q, rnd.uniform(0.008, 0.014), rnd.choice(('petal_pink', 'petal_pink', 'petal_white')), seg=6)


@item('incense_table')
def incense_table(k, w=0.5, d=0.32, h=0.26):
    """Very low table with a bronze incense burner and a small celadon dish."""
    k.box(-w / 2, h - 0.024, -d / 2, w / 2, h, d / 2, W, r=0.005, seg=1)
    for x in (-w / 2 + 0.035, w / 2 - 0.035):
        k.box(x - 0.012, 0, -d / 2 + 0.03, x + 0.012, h - 0.024, d / 2 - 0.03, W, r=0.004, seg=1)
    k.lathe([(0.03, 0.018), (0.055, 0.035), (0.062, 0.065), (0.05, 0.085), (0.056, 0.092), (0.045, 0.092), (0, 0.075)], 'bronze', y=h, seg=18)
    for i in range(3):
        a = math.tau * i / 3 + 0.5
        k.cyl(math.cos(a) * 0.035, h, math.sin(a) * 0.035, 0.007, 0.03, 'bronze', seg=6)
    for (x, l) in ((-0.008, 0.17), (0.006, 0.15), (0.014, 0.18)):
        k.cyl(x, h + 0.08, x * 0.5, 0.0016, l, 'silk_red', seg=4)
        k.ball(x, h + 0.08 + l, x * 0.5, 0.003, 'glow_red', seg=5)
    k.lathe([(0.02, 0), (0.045, 0.012), (0.042, 0.012), (0, 0.004)], 'celadon', x=0.16, y=h, seg=14)
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)


@item('fern_pot')
def fern_pot(k):
    """Pot of ferns for a gallery corner."""
    k.lathe([(0.1, 0), (0.12, 0.02), (0.15, 0.2), (0.17, 0.24), (0.145, 0.24), (0.13, 0.2), (0, 0.2)], 'celadon', seg=22)
    k.lathe([(0.14, 0.205), (0, 0.21)], 'moss', seg=14, close=False)
    rnd = random.Random(6)
    for i in range(17):
        a, L = i * 2.4, rnd.uniform(0.3, 0.46)
        e = (math.cos(a) * L * 0.8, 0.21 + L * rnd.uniform(0.35, 0.95), math.sin(a) * L * 0.8)
        leaf_blade(k, (math.cos(a) * 0.03, 0.2, math.sin(a) * 0.03), e, 0.07, rnd.choice(('leaf', 'leaf_dark')), sag=0.1)
    k.col(-0.15, 0, -0.15, 0.15, 0.3, 0.15)


@item('book_pile')
def book_pile(k, seed=1):
    """Thread-bound books lying in a blue case."""
    rnd, y = random.Random(seed), 0.0
    for i in range(4):
        w, a = 0.2, rnd.uniform(-7, 7)
        with k.push(0, y, 0, yaw=a):
            k.box(-w / 2, 0, -0.14, w / 2, 0.028, 0.14, 'navy' if i % 3 else 'sage_fabric', r=0.003, seg=1)
            k.box(-w / 2 - 0.002, 0.004, -0.137, w / 2 - 0.01, 0.024, 0.142, 'paper')
            k.box(-w / 2 + 0.02, 0.028, -0.1, -w / 2 + 0.06, 0.029, 0.02, 'paper', flat=True)
        y += 0.029


# ================================================================ the tea house
@item('square_table', w=0.94)
def square_table(k, w=0.94, h=0.76, mat=W, board=B, sets=True):
    """Square table for four with an apron and curled feet, laid with cups in the middle."""
    q = w / 2
    k.box(-q, h - 0.032, -q, q, h, q, mat, r=0.008)
    k.box(-q + 0.07, h - 0.001, -q + 0.07, q - 0.07, h + 0.001, q - 0.07, board, flat=True)
    k.box(-q + 0.05, h - 0.09, -q + 0.05, q - 0.05, h - 0.032, q - 0.05, board, r=0.003, seg=1)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (q - 0.06), sz * (q - 0.06)
            k.box(x - 0.026, 0.03, z - 0.026, x + 0.026, h - 0.04, z + 0.026, mat, r=0.007, seg=1)
            k.box(x - 0.034, 0, z - 0.034, x + 0.034, 0.035, z + 0.034, mat, r=0.008, seg=1)
    for yaw in range(4):
        with k.push(yaw=90 * yaw):
            z = q - 0.06
            k.box(-q + 0.08, h - 0.2, z - 0.01, q - 0.08, h - 0.175, z + 0.01, mat, r=0.003, seg=1)
            for x in (-0.22, 0.0, 0.22):
                k.box(x - 0.01, h - 0.178, z - 0.008, x + 0.01, h - 0.085, z + 0.008, mat, flat=True)
    if sets:
        k.cyl(0, h + 0.001, 0, 0.15, 0.012, 'bamboo', seg=28, bev=0.003)
        teapot(k, -0.03, h + 0.013, 0.0, 0.92, 'celadon', yaw=35)
        for i in range(3):
            a = 0.6 + i * 0.75
            cup(k, math.cos(a) * 0.105, h + 0.013, math.sin(a) * 0.105, 'ceramic')
    k.col(-q, 0, -q, q, h, q)


variant('square_table_b', 'square_table', mat='bamboo', board='bamboo', w=0.86)
variant('square_table_bare', 'square_table', sets=False)


@item('round_stool')
def round_stool(k, mat=W, r=0.18, h=0.46):
    """Wooden drum stool with four curved legs."""
    k.lathe([(0, h - 0.045), (r * 0.9, h - 0.045), (r, h - 0.03), (r, h - 0.012), (r * 0.94, h), (0, h)], mat, seg=26)
    k.lathe([(r * 0.86, h), (r * 0.8, h + 0.012), (0, h + 0.016)], 'sage_fabric', seg=22)
    for i in range(4):
        a = math.tau * (i + 0.5) / 4
        c, s = math.cos(a), math.sin(a)
        k.tube([(c * r * 0.82, h - 0.04, s * r * 0.82), (c * r * 1.04, h * 0.55, s * r * 1.04), (c * r * 0.92, 0.0, s * r * 0.92)], 0.016, mat, seg=7)
    k.lathe([(r * 0.86, 0.085), (r * 0.98, 0.085), (r * 0.98, 0.105), (r * 0.86, 0.105)], mat, seg=24)
    k.seat('chair', 0, h + 0.012, r * 0.8, 0, '坐下喝茶')


@item('bamboo_chair')
def bamboo_chair(k, w=0.6, d=0.58, h=0.4):
    """Low armchair of bamboo canes with a slatted, leaning back (front +z)."""
    q, m = w / 2, 'bamboo'
    for sx in (-1, 1):
        x = sx * (q - 0.02)
        k.tube([(x, 0, d / 2 - 0.03), (x, h + 0.24, d / 2 - 0.03)], 0.018, m, seg=8)
        k.tube([(x, 0, -d / 2 + 0.03), (x, h, -d / 2 + 0.02), (x, h + 0.52, -d / 2 - 0.1)], 0.018, m, seg=8)
        k.tube([(x, h + 0.24, d / 2 + 0.02), (x, h + 0.25, 0.0), (x, h + 0.27, -d / 2 - 0.03)], 0.02, m, seg=8)
        k.tube([(x, 0.13, d / 2 - 0.03), (x, 0.13, -d / 2 + 0.03)], 0.012, m, seg=6)
        for z in (-0.1, 0.08):
            k.cyl(x, h, z, 0.009, 0.25, m, seg=6)
    for z in (d / 2 - 0.03, -d / 2 + 0.03):
        k.tube([(-q + 0.02, h - 0.02, z), (q - 0.02, h - 0.02, z)], 0.017, m, seg=8)
        k.tube([(-q + 0.02, 0.17, z), (q - 0.02, 0.17, z)], 0.012, m, seg=6)
    n = 13
    for i in range(n):
        x = -q + 0.04 + (w - 0.08) * i / (n - 1)
        k.box(x - 0.018, h - 0.012, -d / 2 + 0.02, x + 0.018, h + 0.002, d / 2 - 0.01, m, r=0.004, seg=1)
        if 0 < i < n - 1:
            k.tube([(x, h + 0.02, -d / 2 + 0.018), (x, h + 0.5, -d / 2 - 0.096)], 0.009, m, seg=5)
    k.tube([(-q + 0.01, h + 0.52, -d / 2 - 0.1), (0, h + 0.56, -d / 2 - 0.12), (q - 0.01, h + 0.52, -d / 2 - 0.1)], 0.02, m, seg=8)
    k.pillow(0, h + 0.035, 0.02, w - 0.12, d - 0.1, 0.07, 'sand_fabric', pitch=90, plump=0.6)
    k.seat('chair', 0, h + 0.05, d / 2 - 0.04, 0, '坐下看风景')
    k.col(-q, 0, -d / 2, q, h - 0.02, d / 2)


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


@item('lean_bench', w=2.2)
def lean_bench(k, w=2.2, d=0.42, h=0.44, seats=2):
    """Bench along a balustrade whose back is curved out over the drop (美人靠). Whoever sits on it looks to +z."""
    q = w / 2
    k.box(-q, h - 0.04, -d / 2, q, h, d / 2, W, r=0.008)
    k.box(-q, h - 0.1, d / 2 - 0.05, q, h - 0.04, d / 2 - 0.02, B)
    n = max(2, round(w / 0.95))
    for i in range(n + 1):
        x = -q + 0.04 + (w - 0.08) * i / n
        k.box(x - 0.025, 0, d / 2 - 0.08, x + 0.025, h - 0.04, d / 2 - 0.03, W, r=0.004, seg=1)
        k.box(x - 0.025, 0, -d / 2 + 0.01, x + 0.025, h - 0.04, -d / 2 + 0.06, W, r=0.004, seg=1)
    prof = [(h, -d / 2 + 0.03), (h + 0.14, -d / 2 - 0.05), (h + 0.3, -d / 2 - 0.09), (h + 0.45, -d / 2 - 0.2)]
    m = round(w / 0.11)
    for i in range(m + 1):
        x = -q + 0.02 + (w - 0.04) * i / m
        k.tube([(x, y, z) for y, z in prof], 0.012 if i % 9 else 0.02, W, seg=5)
    for (y, z, r) in ((prof[3][0], prof[3][1], 0.024), (prof[1][0], prof[1][1], 0.012)):
        k.tube([(-q, y, z), (q, y, z)], r, W, seg=8)
    for i in range(seats):
        k.seat('chair', -q + w * (i + 0.5) / seats, h, d / 2, 0, '靠着栏杆坐下')
    k.col(-q, 0, -d / 2 - 0.12, q, h, d / 2)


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


@item('scholar_rock', seed=3)
def scholar_rock(k, seed=3, h=2.2, r=0.62):
    """Water-worn limestone, narrow at the foot, ridged and hollowed (太湖石)."""
    from mathutils import noise as mn
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4 if h > 1.4 else 3, radius=1.0)
    rnd = random.Random(seed)
    o = mathutils.Vector((rnd.uniform(-50, 50), rnd.uniform(-50, 50), rnd.uniform(-50, 50)))
    for v in bm.verts:
        p = v.co.copy()
        t = p.y * 0.5 + 0.5
        q = mathutils.Vector((p.x * r * 1.5, p.y * h * 0.62, p.z * r * 1.5)) + o
        big = mn.noise(q * 1.15) * 0.75
        ridge = 1 - abs(mn.noise(q * 2.3)) * 2.4                             # sharp crests between rounded hollows
        fine = mn.noise(q * 6.5) * 0.13 + mn.noise(q * 14) * 0.05
        f = 0.74 + big + 0.24 * ridge + fine
        waist = 0.62 + 0.55 * t ** 1.4 if t > 0.12 else 0.62 + 1.6 * (0.12 - t)
        lean = mn.noise(mathutils.Vector((t * 1.7, seed * 3.1, 0))) * 0.45, mn.noise(mathutils.Vector((t * 1.6, 9.0, seed * 2.3))) * 0.35
        v.co = (p.x * r * f * waist + lean[0], max(-0.06, t * h * (1 + 0.14 * big + 0.06 * ridge)), p.z * r * 0.74 * f * waist + lean[1])
    k.emit(bm, 'rock_pale', flat=False)
    k.ball(0.05, -0.02, 0, r * 0.72, 'moss', sy=0.1, seg=14)
    k.col(-r * 0.6, 0, -r * 0.45, r * 0.6, h * 0.9, r * 0.45)


variant('scholar_rock_s', 'scholar_rock', seed=8, h=1.1, r=0.45)
variant('scholar_rock_m', 'scholar_rock', seed=21, h=1.6, r=0.5)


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


for _n in ('sign_tea', 'sign_spring'):
    item(_n)(lambda k, n=_n: _board(k, n, 1.35, 0.434, 0.035))
    HANGING.add(_n)


@item('scroll_wide')
def scroll_wide(k):
    _scroll(k, 'land_wide', 1.9, 0.722)


HANGING.add('scroll_wide')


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
