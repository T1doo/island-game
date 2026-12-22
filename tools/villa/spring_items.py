"""Pieces only the hot spring 云汤山居 has, a download of their own (spring_kit.glb: `build_kit.py --own spring`); what the houses on the mountain
share is in mount_items.py.
"""
import math
import random

import bmesh
import mathutils

from kit import HANGING, ITEMS, item, variant
from make_mount_art import uv
from mount_items import ART, W, _board, cup

SHARED = set(ITEMS)                             # everything up to here is in another kit


@item('spring_rock', seed=1)
def spring_rock(k, seed=1, w=1.1, h=0.75, d=0.85, moss=True):
    """Boulder from the mountain: broad planes with worn edges, bedded in the ground, moss on its shoulders."""
    from mathutils import noise as mn
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)
    rnd = random.Random(seed)
    o = mathutils.Vector((rnd.uniform(-40, 40), rnd.uniform(-40, 40), rnd.uniform(-40, 40)))
    cuts = []                                                                # planes that split it once
    for i in range(11):
        n = mathutils.Vector((rnd.gauss(0, 1), rnd.gauss(0.1, 0.75), rnd.gauss(0, 1))).normalized()
        cuts.append((n, rnd.uniform(0.6, 0.86)))
    for v in bm.verts:
        p = v.co.copy()
        for (n, q) in cuts:
            e = p.dot(n) - q
            if e > 0:
                p -= n * e * 0.93
        f = 1 + 0.13 * mn.noise(p * 1.7 + o) + 0.055 * mn.noise(p * 4.6 + o) + 0.022 * mn.noise(p * 13 + o) - 0.05 * max(0, 0.18 - abs(mn.noise(p * 2.4 - o))) * 4
        p *= f
        if p.y < 0:                                                          # broad where it sits in the ground
            p.x, p.z = p.x * (1 - 0.35 * p.y), p.z * (1 - 0.35 * p.y)
        v.co = (p.x * w * 0.62, p.y * h * 0.62 + h * 0.36, p.z * d * 0.62)
    if moss:
        green = bm.copy()
        k.emit(bm, 'rock_dark', flat=False)
        green.normal_update()
        bmesh.ops.delete(green, geom=[f for f in green.faces if f.normal.y < 0.5], context='FACES')
        bmesh.ops.subdivide_edges(green, edges=green.edges[:], cuts=1, use_grid_fill=True)
        bmesh.ops.triangulate(green, faces=green.faces[:])
        green.normal_update()

        def grows(q):                                                        # thickest on level ground, ragged towards its edges
            return mn.noise(q * 2.6 / max(w, h) + o) + 0.45 * mn.noise(q * 17 + o) + 0.2 * mn.noise(q * 43)
        bmesh.ops.delete(green, geom=[f for f in green.faces if grows(f.calc_center_median()) + (f.normal.y - 0.8) * 1.6 < 0.0], context='FACES')
        for v in green.verts:                                                # its rim goes down into the stone
            v.co += v.normal * (-0.006 if v.is_boundary else 0.01 + 0.014 * abs(mn.noise(v.co * 11)))
        k.emit(green, 'moss_soft', flat=False)
    else:
        k.emit(bm, 'rock_dark', flat=False)
    k.col(-w * 0.42, 0, -d * 0.42, w * 0.42, h * 0.82, d * 0.42)


variant('spring_rock_b', 'spring_rock', seed=5, w=1.5, h=1.0, d=1.0)
variant('spring_rock_c', 'spring_rock', seed=9, w=0.75, h=0.5, d=0.62)
variant('spring_rock_d', 'spring_rock', seed=14, w=1.9, h=1.7, d=1.3)
variant('spring_rock_e', 'spring_rock', seed=23, w=1.4, h=2.3, d=1.2)


@item('spring_mouth')
def spring_mouth(k):
    """A spout of split bamboo that brings the hot water out of the rock (it ends 0.62 m in front, 0.93 m up)."""
    k.tube([(0, 1.12, -0.5), (0, 0.97, 0.62)], 0.055, 'bamboo', seg=12, cap=False)
    k.tube([(0, 1.1, -0.5), (0, 0.955, 0.6)], 0.04, 'black', seg=10)
    for z in (-0.1, 0.25):
        y = 1.12 - 0.15 * (z + 0.5) / 1.12
        k.tube([(0, y, z - 0.012), (0, y - 0.003, z + 0.012)], 0.062, 'rope', seg=12)
    for s in (-1, 1):                                                        # crossed canes carry it
        k.tube([(-0.2 * s, 0.0, 0.26 + 0.03 * s), (0.11 * s, 1.24, 0.26 + 0.03 * s)], 0.022, 'bamboo', seg=8)
    k.tube([(0.0, 0.9, 0.2), (0.0, 0.955, 0.32)], 0.018, 'rope', seg=7)


@item('deer_scarer')
def deer_scarer(k):
    """惊鹿: water runs from a cane into a tipping one over a small stone basin, a ladle across it."""
    k.lathe([(0.3, 0), (0.33, 0.1), (0.31, 0.3), (0.27, 0.34), (0.2, 0.34), (0.17, 0.24), (0, 0.2)], 'rock_dark', seg=20)
    k.lathe([(0.19, 0.31), (0, 0.31)], 'water_still', seg=20, close=False)
    k.tube([(-0.62, 0.0, 0), (-0.62, 0.92, 0)], 0.032, 'bamboo', seg=10)
    k.tube([(-0.66, 0.84, 0), (-0.28, 0.78, 0)], 0.022, 'bamboo', seg=9)
    k.tube([(-0.52, 0.42, 0), (0.06, 0.6, 0)], 0.036, 'bamboo', seg=10)
    for s in (-1, 1):
        k.tube([(-0.36, 0, 0.09 * s), (-0.36, 0.58, 0.07 * s)], 0.02, 'bamboo', seg=8)
    k.tube([(-0.36, 0.47, -0.1), (-0.36, 0.47, 0.1)], 0.011, 'bamboo', seg=7)
    k.tube([(0.02, 0.375, -0.3), (0.05, 0.36, 0.28)], 0.008, 'bamboo', seg=6)
    k.lathe([(0.03, 0), (0.034, 0.05), (0.03, 0.05), (0.026, 0.006), (0, 0.006)], 'bamboo', x=0.055, y=0.35, z=0.29, seg=12)
    k.ball(0.0, 0.0, 0.0, 0.44, 'moss', sy=0.1, seg=16)
    for (x, z, r) in ((0.38, 0.22, 0.1), (-0.12, 0.4, 0.08), (0.3, -0.3, 0.09)):
        k.ball(x, 0.02, z, r, 'rock_dark', sy=0.6, seg=10)
    k.col(-0.36, 0, -0.32, 0.36, 0.36, 0.32)
    k.col(-0.68, 0, -0.1, -0.36, 0.9, 0.1)


@item('noren', w=1.5)
def noren(k, w=1.5, h=1.02, n=3):
    """Indigo curtain in the way in, split so that one can pass; hangs from a cane."""
    k.tube([(-w / 2 - 0.09, -0.03, 0), (w / 2 + 0.09, -0.03, 0)], 0.017, 'bamboo', seg=9)
    u0, v0, u1, v1 = uv('noren')
    for i in range(n):
        a, b = -w / 2 + w * i / n + 0.008, -w / 2 + w * (i + 1) / n - 0.008
        m = 7
        for j in range(5):
            y0, y1 = -0.06 - (h - 0.06) * (j + 1) / 5, -0.06 - (h - 0.06) * j / 5
            for q in range(m):
                p0, p1 = a + (b - a) * q / m, a + (b - a) * (q + 1) / m
                def z(x, y):
                    return (0.006 + 0.035 * (-y / h) ** 1.4) * math.sin(x * 15 + i * 1.7 + y * 1.2)
                P = [(p0, y0, z(p0, y0)), (p1, y0, z(p1, y0)), (p1, y1, z(p1, y1)), (p0, y1, z(p0, y1))]
                U = [(u0 + (u1 - u0) * (x + w / 2) / w, v1 + (v1 - v0) * (y + 0.06) / (h - 0.06)) for (x, y, _) in P]
                k.quad(*P, ART, uv=U, flat=False)
                R = [(x, y, zz - 0.004) for (x, y, zz) in P]
                k.quad(R[1], R[0], R[3], R[2], ART, uv=[(u0 + u1 - U[c][0], U[c][1]) for c in (1, 0, 3, 2)], flat=False)
        for q in (0.2, 0.5, 0.8):
            x = a + (b - a) * q
            k.box(x - 0.018, -0.075, -0.021, x + 0.018, -0.008, 0.021, 'navy', r=0.008, seg=1)


HANGING.add('noren')


def _basket(k, x, y, z, w=0.4, h=0.17, d=0.3, fill=None):
    with k.push(x, y, z):
        n = 4
        for j in range(n):
            g = 0.9 + 0.1 * j / (n - 1)
            a, b = w / 2 * g, d / 2 * g
            y0, y1 = h * j / n, h * (j + 1) / n - 0.004
            for (p, q, r, s) in ((-a, -b, a, -b + 0.012), (-a, b - 0.012, a, b), (-a, -b, -a + 0.012, b), (a - 0.012, -b, a, b)):
                k.box(p, y0, q, r, y1, s, 'rattan', r=0.004, seg=1)
        k.box(-w / 2 * 0.92, 0, -d / 2 * 0.92, w / 2 * 0.92, 0.012, d / 2 * 0.92, 'rattan', flat=True)
        k.tube([(-w / 2, h, -d / 2), (w / 2, h, -d / 2), (w / 2, h, d / 2), (-w / 2, h, d / 2), (-w / 2, h, -d / 2)], 0.012, 'rattan', seg=6)
        for i, m in enumerate(fill or ()):
            k.box(-w / 2 + 0.05, 0.02 + i * 0.055, -d / 2 + 0.045, w / 2 - 0.05, 0.07 + i * 0.055, d / 2 - 0.045, m, r=0.022, seg=2)


@item('basket_shelf', w=2.0)
def basket_shelf(k, w=2.0, h=1.86, d=0.42):
    """Open shelves of a bath house, back at z = -0.21: a woven basket for everybody's clothes, fresh towels and robes."""
    z0, z1, n = -d / 2, d / 2, 4
    for i in range(n + 1):
        x = -w / 2 + w * i / n
        k.box(x - 0.018, 0, z0, x + 0.018, h, z1, W, r=0.004, seg=1)
    k.box(-w / 2, 0, z0, w / 2, h, z0 + 0.014, 'larch_board', flat=True)
    rows = (0.1, 0.52, 0.94, 1.36, h - 0.02)
    for y in rows:
        k.box(-w / 2 - (0.03 if y > 1.5 else 0), y - 0.026, z0, w / 2 + (0.03 if y > 1.5 else 0), y, z1 + (0.02 if y > 1.5 else 0), W, r=0.004, seg=1)
    k.box(-w / 2, 0, z1 - 0.03, w / 2, 0.075, z1 - 0.012, W, flat=True)
    fills = {(0, 0): ('linen_white',), (2, 0): ('sage_fabric', 'linen_white'), (1, 1): ('linen_white', 'linen_white'), (3, 1): ('sand_fabric',), (0, 2): ('sage_fabric',), (2, 2): ('linen_white',)}
    for j in range(3):
        for i in range(n):
            if (i, j) in ((3, 2), (1, 0)):
                for q in range(3):                                           # towels folded on the bare shelf
                    k.box(-w / 2 + w * (i + 0.5) / n - 0.16, rows[j] + 0.001 + q * 0.062, -0.13, -w / 2 + w * (i + 0.5) / n + 0.16, rows[j] + 0.06 + q * 0.062, 0.15, ('linen_white', 'sage_fabric', 'linen_white')[q], r=0.026, seg=2)
            else:
                _basket(k, -w / 2 + w * (i + 0.5) / n, rows[j], 0.015, fill=fills.get((i, j)))
    for i in range(n):                                                       # robes rolled up along the top
        for q in range(4):
            x = -w / 2 + w * (i + 0.5) / n + (q - 1.5) * 0.098
            k.cyl(x, rows[3] + 0.047, -0.15, 0.045, 0.31, ('navy', 'linen_white')[(i + q) % 2], seg=14, axis='z', bev=0.01)
            k.cyl(x, rows[3] + 0.047, 0.02, 0.047, 0.03, ('sand_fabric', 'navy')[(i + q) % 2], seg=14, axis='z')
    k.col(-w / 2, 0, z0, w / 2, h, z1)


@item('robe_rack')
def robe_rack(k, w=1.5, h=1.62):
    """Lacquered stand with two cotton robes and a sash hung over it."""
    for x in (-w / 2, w / 2):
        k.box(x - 0.025, 0.05, -0.025, x + 0.025, h, 0.025, W, r=0.006, seg=1)
        k.box(x - 0.03, 0, -0.24, x + 0.03, 0.055, 0.24, W, r=0.012, seg=2)
        k.ball(x, h + 0.02, 0, 0.03, 'brass', seg=10)
    for y in (h - 0.05, 0.62):
        k.box(-w / 2 - 0.12, y - 0.018, -0.018, w / 2 + 0.12, y + 0.018, 0.018, W, r=0.006, seg=1)

    def robe(cx, m, trim):
        y1, y0 = h - 0.025, 0.42
        def z(x, y):
            t = (y1 - y) / (y1 - y0)
            return 0.026 + 0.02 * t + 0.012 * t * math.sin((x - cx) * 34)
        def sheet(xa, xb, ya, yb, mat, off=0.0, n=8, r=5):
            for s in (-1, 1):
                for i in range(n):
                    for j in range(r):
                        p, q = xa + (xb - xa) * i / n, xa + (xb - xa) * (i + 1) / n
                        a, b = ya + (yb - ya) * j / r, ya + (yb - ya) * (j + 1) / r
                        P = [(p, a, s * (z(p, a) + off)), (q, a, s * (z(q, a) + off)), (q, b, s * (z(q, b) + off)), (p, b, s * (z(p, b) + off))]
                        k.quad(*(P if s > 0 else (P[1], P[0], P[3], P[2])), mat, flat=False)
        sheet(cx - 0.2, cx + 0.2, y0, y1, m)
        for s in (-1, 1):                                                    # sleeves
            sheet(*sorted((cx + s * 0.2, cx + s * 0.36)), y1 - 0.46, y1, m, n=3)
            sheet(*sorted((cx + s * 0.335, cx + s * 0.362)), y1 - 0.46, y1, trim, off=0.003, n=1)
        for s in (-1, 1):
            k.quad((cx - 0.028, y0, 0.054), (cx + 0.02, y0, 0.054), (cx + 0.02 + s * 0.035, y1, 0.031), (cx - 0.028 + s * 0.035, y1, 0.031), trim)
        k.quad((cx + 0.2, y1, 0.026), (cx + 0.2, y1, -0.026), (cx - 0.2, y1, -0.026), (cx - 0.2, y1, 0.026), m)
    robe(-0.37, 'navy', 'linen_white')
    robe(0.38, 'linen_white', 'navy')
    k.box(-0.02, 0.98, 0.02, 0.022, h - 0.03, 0.028, 'silk_red', r=0.003, seg=1)
    k.box(-0.02, 1.12, -0.028, 0.022, h - 0.03, -0.02, 'silk_red', r=0.003, seg=1)
    k.box(-0.021, h - 0.034, -0.028, 0.023, h - 0.026, 0.028, 'silk_red', r=0.002, seg=1)
    k.col(-w / 2 - 0.05, 0, -0.2, w / 2 + 0.05, h, 0.2)


@item('wash_counter', w=1.9)
def wash_counter(k, w=1.9, d=0.52, h=0.78):
    """Two stone basins on a thick board, a long mirror over them, combs and jars (back at z = -0.26)."""
    z0, z1 = -d / 2, d / 2
    k.box(-w / 2, h - 0.07, z0, w / 2, h, z1, 'larch', r=0.01, seg=2)
    for x in (-w / 2 + 0.06, w / 2 - 0.06):
        k.box(x - 0.035, 0, z0 + 0.03, x + 0.035, h - 0.07, z1 - 0.04, W, r=0.006, seg=1)
    k.box(-w / 2 + 0.09, 0.2, z0 + 0.05, w / 2 - 0.09, 0.225, z1 - 0.07, W, r=0.004, seg=1)
    for (x, m) in ((-0.62, ('linen_white', 'sage_fabric')), (0.62, ('linen_white', 'linen_white'))):
        _basket(k, x, 0.225, -0.01, 0.42, 0.18, 0.3, m)
    for x in (-0.45, 0.45):
        k.lathe([(0.1, 0), (0.17, 0.03), (0.2, 0.11), (0.185, 0.12), (0.165, 0.1), (0.13, 0.045), (0, 0.035)], 'rock_dark', x=x, y=h, z=0.03, seg=26)
        k.lathe([(0.02, 0.0), (0.02, 0.006), (0, 0.006)], 'brass', x=x, y=h + 0.034, z=0.03, seg=12)
        k.tube([(x, h, -0.2), (x, h + 0.24, -0.2), (x, h + 0.27, -0.16), (x, h + 0.22, -0.05)], 0.011, 'brass', seg=9)
        k.cyl(x + 0.07, h, -0.2, 0.013, 0.05, 'brass', seg=10)
    k.box(-w / 2 + 0.02, h + 0.34, z0, w / 2 - 0.02, h + 1.12, z0 + 0.03, W, r=0.006, seg=1)
    k.quad((-w / 2 + 0.07, h + 0.39, z0 + 0.0315), (w / 2 - 0.07, h + 0.39, z0 + 0.0315), (w / 2 - 0.07, h + 1.07, z0 + 0.0315), (-w / 2 + 0.07, h + 1.07, z0 + 0.0315), 'mirror')
    for (x, r, q, m) in ((-0.06, 0.028, 0.13, 'celadon'), (0.03, 0.034, 0.09, 'stoneware')):
        k.lathe([(r * 0.8, 0), (r, 0.02), (r, q * 0.75), (r * 0.5, q * 0.9), (r * 0.5, q), (0, q)], m, x=x, y=h, z=-0.12, seg=14)
    k.box(-0.09, h, 0.05, 0.07, h + 0.012, 0.09, 'bamboo', r=0.003, seg=1)
    k.col(-w / 2, 0, z0, w / 2, h + 0.1, z1)


@item('float_tray')
def float_tray(k):
    """Round tray afloat on the bath: a flask, two cups, a sprig."""
    k.lathe([(0.2, 0), (0.215, 0.045), (0.2, 0.045), (0.19, 0.014), (0, 0.014)], 'larch', seg=26)
    k.lathe([(0.217, 0.012), (0.219, 0.02)], 'brass', seg=26, close=False)
    k.lathe([(0.028, 0), (0.042, 0.03), (0.036, 0.08), (0.014, 0.11), (0.02, 0.14), (0.013, 0.14), (0, 0.12)], 'celadon', x=-0.06, y=0.014, z=-0.04, seg=16)
    cup(k, 0.05, 0.014, -0.05), cup(k, 0.06, 0.014, 0.05)
    leaf_things = ((-0.07, 0.08, 0.4), (-0.04, 0.1, 1.2), (-0.1, 0.06, 2.1))
    for (x, z, a) in leaf_things:
        c, s = math.cos(a), math.sin(a)
        k.quad((x, 0.018, z), (x + c * 0.03 - s * 0.012, 0.024, z + s * 0.03 + c * 0.012), (x + c * 0.07, 0.018, z + s * 0.07), (x + c * 0.03 + s * 0.012, 0.024, z + s * 0.03 - c * 0.012), 'petal_pink')


@item('bath_set')
def bath_set(k):
    """What one washes with before the bath: low stool, bucket with a ladle, soap dish, towel over the rim."""
    k.box(-0.17, 0.2, -0.12, 0.17, 0.232, 0.12, 'larch', r=0.006, seg=1)
    for x in (-0.13, 0.13):
        k.box(x - 0.013, 0, -0.105, x + 0.013, 0.2, 0.105, 'larch', r=0.003, seg=1)
    for (x, z, s) in ((0.36, 0.02, 1.0), (0.43, -0.26, 0.82)):
        with k.push(x, 0, z, s=s):
            k.lathe([(0.11, 0), (0.135, 0.2), (0.122, 0.2), (0.1, 0.03), (0, 0.03)], 'larch', seg=20)
            for y in (0.035, 0.15):
                k.lathe([(0.115 + y * 0.12, 0), (0.118 + y * 0.12, 0.02)], 'brass', y=y, seg=20, close=False)
            k.lathe([(0.117, 0.16), (0, 0.16)], 'water_still', seg=20, close=False)
    k.tube([(0.33, 0.08, 0.05), (0.46, 0.34, -0.03)], 0.008, 'bamboo', seg=6)
    k.box(0.22, 0.1, -0.05, 0.236, 0.212, 0.09, 'linen_white', r=0.005, seg=1)
    k.col(-0.17, 0, -0.12, 0.17, 0.23, 0.12)
    k.col(0.24, 0, -0.36, 0.54, 0.2, 0.15)


@item('sign_spring')
def sign_spring(k):
    _board(k, 'sign_spring', 1.35, 0.434, 0.035)


HANGING.add('sign_spring')
