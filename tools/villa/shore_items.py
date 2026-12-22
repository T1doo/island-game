"""Pieces for the surf house, the camp lodge and the picnic pavilion (their own download: shore_kit.glb).

`python tools/villa/build_kit.py --own shore` writes them; see furniture.py for the conventions of an @item.
"""
import math
import random

from dining import SIT
from kit import HANGING, item, variant

BOARDS = (('linen_white', 'paint_teal'), ('paint_teal', 'paint_cream'), ('paint_coral', 'linen_white'), ('paint_cream', 'paint_coral'), ('linen_white', 'navy'), ('lemon', 'linen_white'))


def sheet(k, o, u, v, mat, step=0.16):
    """Flat face from corner `o` along `u` and `v` (seen from u x v), cut into squares: occlusion is kept in corners, and one big face would take it from its four darkest."""
    n, m = (max(1, round(math.dist((0, 0, 0), q) / step)) for q in (u, v))
    k.strip([[tuple(o[i] + u[i] * a / n + v[i] * b / m for i in range(3)) for a in range(n + 1)] for b in range(m + 1)], mat, flat=True)


# ================================================================ surf shop
def board(k, L=2.3, W=0.54, mats=('linen_white', 'paint_teal'), n=16, fins=True, short=False, stripe=True):
    """Surfboard standing on its tail at the origin, deck towards +z: rounded rails, stringer, two stripes, fins."""
    def half(u):
        return W / 2 * (math.sin(math.pi * min(1.0, 0.13 + 0.87 * (u ** 0.92))) ** (0.62 if not short else 0.8) if u < 1 else 0.0)

    def rocker(u):
        return 0.09 * max(0.0, u - 0.55) ** 2 / 0.2 + 0.02 * max(0.0, 0.2 - u)
    rows = []
    for j in range(n + 1):
        u = j / n
        w, y, z = max(half(u), 0.006), L * u, rocker(u)
        t = 0.034 * min(1.0, 0.35 + 3 * min(u, 1 - u))
        rows.append([(-w, y, z), (-w * 0.93, y, z + t * 0.72), (-w * 0.5, y, z + t), (0, y, z + t * 1.06), (w * 0.5, y, z + t), (w * 0.93, y, z + t * 0.72), (w, y, z),
                     (w * 0.93, y, z - t * 0.72), (w * 0.5, y, z - t), (-w * 0.5, y, z - t), (-w * 0.93, y, z - t * 0.72), (-w, y, z)])
    k.strip(rows, mats[0])
    if stripe:
        for (a, b, m) in ((0.36, 0.5, mats[1]), (-0.5, -0.36, mats[1]), (-0.016, 0.016, 'walnut')):
            js = range(1, n) if m != 'walnut' else range(0, n)
            k.strip([[(half(j / n) * a if m != 'walnut' else a / 3, L * j / n, rocker(j / n) + 0.0385 * min(1.0, 0.35 + 3 * min(j / n, 1 - j / n)) + 0.001),
                      (half(j / n) * b if m != 'walnut' else b / 3, L * j / n, rocker(j / n) + 0.0385 * min(1.0, 0.35 + 3 * min(j / n, 1 - j / n)) + 0.001)] for j in js], m)
    if fins:
        for x in ((0,) if not short else (-0.13, 0, 0.13)):
            y = 0.16 if x == 0 else 0.3
            k.strip([[(x, y + 0.17, -0.025), (x, y, -0.025)], [(x, y + 0.08, -0.12), (x, y - 0.02, -0.11)], [(x, y - 0.01, -0.19), (x, y - 0.045, -0.18)]], 'black')
            k.strip([[(x + 0.004, y, -0.025), (x + 0.004, y + 0.17, -0.025)], [(x + 0.004, y - 0.02, -0.11), (x + 0.004, y + 0.08, -0.12)], [(x + 0.004, y - 0.045, -0.18), (x + 0.004, y - 0.01, -0.19)]], 'black')


@item('board_wall', w=2.3)
def board_wall(k, w=2.3, seed=0, n=4):
    """Boards for sale standing in a rack against a wall (back on z = 0)."""
    k.box(-w / 2, 0, 0, w / 2, 0.1, 0.5, 'larch', r=0.006, seg=1)
    k.box(-w / 2, 0.1, 0.02, w / 2, 0.13, 0.48, 'carpet')
    for (y, z) in ((0.62, 0.3), (1.6, 0.16)):
        k.box(-w / 2, y, 0.0, w / 2, y + 0.07, 0.035, 'larch', r=0.004, seg=1)
        for i in range(n + 1):
            x = -w / 2 + 0.03 + i * (w - 0.06) / n
            k.tube([(x, y + 0.035, 0.03), (x, y + 0.035, z), (x, y + 0.07, z + 0.03)], 0.013, 'larch', seg=6)
    for i in range(n):
        x = -w / 2 + (i + 0.5) * w / n
        short = (i + seed) % 3 == 1
        with k.push(x, 0.13, 0.34, pitch=-7):
            board(k, 1.9 if short else 2.3 + 0.08 * (i % 2), 0.48 if short else 0.52, BOARDS[(i + seed) % 6], short=short)
    k.col(-w / 2, 0, 0, w / 2, 2.1, 0.5)


variant('board_wall_b', 'board_wall', seed=3)


@item('board_stand')
def board_stand(k, seed=2, n=5):
    """Rental rack for outdoors: two trestles with pegs, the boards lying on their rails (long side along x)."""
    for sx in (-1, 1):
        x = sx * 0.55
        for sz in (-1, 1):
            k.tube([(x, 0, sz * 0.46), (x, 1.5, sz * 0.06)], 0.035, 'larch', seg=8)
        k.tube([(x, 1.46, -0.1), (x, 1.46, 0.1)], 0.03, 'larch', seg=8)
        for j in range(3):
            y = 0.32 + j * 0.42
            r = 0.46 - (y / 1.5) * 0.4
            k.tube([(x, y - 0.03, -r - 0.24), (x, y, -r), (x, y, r), (x, y - 0.03, r + 0.24)], 0.02, 'larch', seg=6)
            for sz in (-1, 1):
                k.tube([(x, y - 0.03, sz * (r + 0.22)), (x, y + 0.1, sz * (r + 0.26))], 0.016, 'larch', seg=6)
    k.tube([(-0.62, 0.16, 0), (0.62, 0.16, 0)], 0.03, 'larch', seg=8)
    for i in range(n):
        j, sz = i // 2, 1 if i % 2 == 0 else -1
        y = 0.32 + j * 0.42
        r = 0.46 - (y / 1.5) * 0.4
        with k.push(-1.12, y + 0.29, sz * (r + 0.115), roll=-90, yaw=0):
            board(k, 2.24, 0.5, BOARDS[(i + seed) % 6])
    k.col(-1.1, 0, -0.62, 1.15, 1.5, 0.62)


@item('shaping_stand')
def shaping_stand(k):
    """Shaping bay: a foam blank on two padded stands, a plane, a rasp, templates, foam dust on the floor (board along x)."""
    for sx in (-1, 1):
        x = sx * 0.52
        k.box(x - 0.2, 0, -0.2, x + 0.2, 0.05, 0.2, 'larch', r=0.006, seg=1)
        k.box(x - 0.045, 0.05, -0.045, x + 0.045, 0.84, 0.045, 'larch', r=0.006, seg=1)
        k.box(x - 0.05, 0.84, -0.24, x + 0.05, 0.89, 0.24, 'larch', r=0.006, seg=1)
        for sz in (-1, 1):
            k.box(x - 0.05, 0.89, sz * 0.19 - 0.035, x + 0.05, 0.93, sz * 0.19 + 0.035, 'navy', r=0.01, seg=1)
    with k.push(-1.12, 0.965, 0, pitch=-90), k.push(roll=-90):
        board(k, 2.24, 0.54, ('white', 'white'), fins=False, stripe=False)
    k.box(-1.0, 1.0, -0.004, 0.95, 1.0035, 0.004, 'walnut', flat=True)
    with k.push(0.3, 1.0, 0.1, yaw=18):                                 # electric planer
        k.box(-0.14, 0, -0.045, 0.14, 0.05, 0.045, 'steel', r=0.008, seg=1)
        k.box(-0.06, 0.05, -0.035, 0.09, 0.11, 0.035, 'paint_teal', r=0.015)
        k.tube([(-0.12, 0.05, 0), (-0.12, 0.12, 0), (-0.02, 0.14, 0)], 0.016, 'black', seg=8)
    k.box(-0.52, 1.0, -0.12, -0.24, 1.022, -0.07, 'oak', r=0.004, seg=1)
    rnd = random.Random(3)
    for _ in range(46):                                                # shavings
        a, r = rnd.uniform(0, 6.283), rnd.uniform(0.15, 0.95)
        x, z, s = math.cos(a) * r * 1.2, math.sin(a) * r * 0.62, rnd.uniform(0.02, 0.05)
        k.quad((x - s, 0.004, z - s * 0.5), (x - s * 0.7, 0.012, z + s * 0.6), (x + s, 0.007, z + s * 0.5), (x + s * 0.8, 0.016, z - s * 0.5), 'white')
    k.col(-1.1, 0, -0.28, 1.12, 1.0, 0.28)


@item('shaper_wall', w=2.6)
def shaper_wall(k, w=2.6):
    """Shaper's wall (back on z = 0): bench with resin tins and brushes, pegboard with tools above."""
    k.box(-w / 2, 0.84, 0, w / 2, 0.89, 0.55, 'oak', r=0.006, seg=1)
    for x in (-w / 2 + 0.05, 0, w / 2 - 0.05):
        k.box(x - 0.035, 0, 0.03, x + 0.035, 0.84, 0.5, 'larch', r=0.004, seg=1)
    k.box(-w / 2, 0.3, 0.02, w / 2, 0.33, 0.48, 'larch')
    cols = ('paint_coral', 'paint_teal', 'lemon', 'paint_cream', 'navy', 'linen_white')
    for i in range(9):                                                  # tins below, tins and jars above
        x = -w / 2 + 0.22 + i * (w - 0.44) / 8
        if abs(x) > 0.1:
            k.cyl(x, 0.33, 0.26, 0.085, 0.2, 'steel', seg=14)
            k.cyl(x, 0.36, 0.26, 0.087, 0.12, cols[i % 6], seg=14, cap=False)
    for i in range(5):
        k.cyl(-1.12 + i * 0.13, 0.89, 0.16 + 0.05 * (i % 2), 0.045, 0.1, cols[(i * 2) % 6], seg=12)
        k.cyl(-1.12 + i * 0.13, 0.99, 0.16 + 0.05 * (i % 2), 0.047, 0.012, 'steel', seg=12)
    k.cyl(-0.38, 0.89, 0.2, 0.05, 0.12, 'terracotta', seg=12)
    for i in range(5):
        a = i * 1.26
        k.tube([(-0.38 + math.cos(a) * 0.015, 0.93, 0.2 + math.sin(a) * 0.015), (-0.38 + math.cos(a) * 0.05, 1.14, 0.2 + math.sin(a) * 0.05)], 0.006, 'oak', seg=5)
        k.ball(-0.38 + math.cos(a) * 0.055, 1.17, 0.2 + math.sin(a) * 0.055, 0.016, 'black', sy=1.8, seg=6)
    k.box(-w / 2, 1.2, 0, w / 2, 2.0, 0.018, 'cork')
    sheet(k, (-w / 2, 1.2, 0.02), (w, 0, 0), (0, 0.8, 0), 'cork')
    k.box(-w / 2 - 0.02, 1.18, 0, w / 2 + 0.02, 1.2, 0.035, 'larch'); k.box(-w / 2 - 0.02, 2.0, 0, w / 2 + 0.02, 2.02, 0.035, 'larch')
    for i, kind in enumerate('srhsrbh'):
        x = -w / 2 + 0.2 + i * 0.33
        if kind == 's':                                                # hand saw
            k.quad((x - 0.02, 1.32, 0.03), (x + 0.02, 1.32, 0.03), (x + 0.07, 1.74, 0.03), (x - 0.03, 1.74, 0.03), 'steel')
            k.box(x - 0.04, 1.74, 0.02, x + 0.08, 1.86, 0.045, 'oak', r=0.012, seg=1)
        elif kind == 'r':                                              # surform rasp
            k.box(x - 0.022, 1.36, 0.025, x + 0.022, 1.7, 0.05, 'steel', r=0.004, seg=1)
            k.tube([(x, 1.7, 0.04), (x, 1.76, 0.06), (x, 1.84, 0.045)], 0.014, 'oak', seg=7)
        elif kind == 'h':                                              # sanding block and tape
            k.box(x - 0.09, 1.4, 0.022, x + 0.09, 1.48, 0.07, 'food_orange', r=0.008, seg=1)
            k.lathe([(0.03, 0), (0.06, 0), (0.06, 0.03), (0.03, 0.03)], 'paint_cream', x=x, y=1.62, z=0.05, seg=16)
        else:                                                          # square
            k.box(x - 0.09, 1.4, 0.022, x - 0.06, 1.8, 0.03, 'steel'); k.box(x - 0.09, 1.4, 0.022, x + 0.13, 1.43, 0.034, 'walnut')
    k.col(-w / 2, 0, 0, w / 2, 0.92, 0.55)


@item('wetsuits')
def wetsuits(k):
    """Rail of wetsuits and leashes against a wall (back on z = 0)."""
    w = 2.0
    for sx in (-1, 1):
        k.tube([(sx * w / 2, 1.86, 0.0), (sx * w / 2, 1.86, 0.32)], 0.014, 'black_metal', seg=6)
        k.lathe([(0.04, 0), (0.04, 0.01), (0, 0.01)], 'black_metal', x=sx * w / 2, y=1.855, z=0.012, seg=10)
    k.tube([(-w / 2, 1.86, 0.32), (w / 2, 1.86, 0.32)], 0.017, 'larch', seg=8)
    trims = ('paint_teal', 'paint_coral', 'lemon', 'paint_teal', 'paint_coral', 'linen_white')
    for i in range(6):
        x = -0.84 + i * 0.336
        with k.push(x, 1.86, 0.32, yaw=78):
            k.tube([(0, 0, 0), (0, -0.06, 0), (-0.16, -0.12, 0)], 0.006, 'steel', seg=5); k.tube([(0, -0.06, 0), (0.16, -0.12, 0)], 0.006, 'steel', seg=5)
            k.box(-0.18, -0.68, -0.045, 0.18, -0.1, 0.045, 'rubber', r=0.04, seg=2)
            for s in (-1, 1):
                k.tube([(s * 0.17, -0.15, 0), (s * 0.25, -0.35, 0.01), (s * 0.26, -0.68, 0.02)], 0.045, 'rubber', seg=8, r_end=0.036)
                k.tube([(s * 0.09, -0.62, 0), (s * 0.1, -1.0, 0.01), (s * 0.1, -1.42, 0.01)], 0.07, 'rubber', seg=8, r_end=0.045)
                k.box(s * 0.185 - 0.006, -0.6, -0.03, s * 0.185 + 0.006, -0.18, 0.03, trims[i])
            k.box(-0.09, -0.3, 0.043, 0.09, -0.24, 0.049, trims[i], flat=True)
    k.col(-w / 2, 0, 0, w / 2, 1.9, 0.56)


@item('wave_chart')
def wave_chart(k, w=1.9, h=0.95):
    """Painted board with the five steps of catching a wave (back on z = 0, origin at its centre)."""
    k.box(-w / 2, -h / 2, 0, w / 2, h / 2, 0.035, 'larch', r=0.006, seg=1)
    a, b = w / 2 - 0.04, h / 2 - 0.04
    k.quad((-a, -b, 0.036), (a, -b, 0.036), (a, b, 0.036), (-a, b, 0.036), 'wave_chart', uv=[(0, 0), (1, 0), (1, 1), (0, 1)])
    for s in (-1, 1):
        k.tube([(s * a * 0.9, h / 2, 0.02), (s * a * 0.8, h / 2 + 0.16, 0.012)], 0.008, 'rope', seg=5)


@item('board_sign')
def board_sign(k, L=3.6, mat='sign_surf', w=2.9, h=0.725):
    """Name board on a longboard: the board hangs level on ropes, the lettering plate on its deck (back on z = 0, origin at its centre)."""
    with k.push(L / 2, 0, 0.07, roll=90):
        board(k, L, 1.06, ('paint_teal', 'linen_white'), n=22, fins=False)
    k.box(-w / 2, -h / 2, 0.1, w / 2, h / 2, 0.135, 'larch', r=0.008, seg=1)
    a, b = w / 2 - 0.035, h / 2 - 0.035
    k.quad((-a, -b, 0.136), (a, -b, 0.136), (a, b, 0.136), (-a, b, 0.136), mat, uv=[(0, 0), (1, 0), (1, 1), (0, 1)])
    for s in (-1, 1):
        k.tube([(s * L * 0.3, 0.38, 0.07), (s * L * 0.3, 0.72, 0.04)], 0.012, 'rope', seg=6)
        k.tube([(s * 0.8, h / 2, 0.12), (s * 0.8, h / 2 + 0.24, 0.2), (s * 0.8, h / 2 + 0.24, 0.42)], 0.011, 'black_metal', seg=6)
        k.lathe([(0.02, 0.06), (0.07, 0), (0.065, 0), (0.015, 0.055)], 'black_metal', x=s * 0.8, y=h / 2 + 0.17, z=0.44, seg=12, close=False)
        k.ball(s * 0.8, h / 2 + 0.18, 0.44, 0.028, 'glow', seg=8)
        k.lamp(s * 0.8, h / 2 - 0.1, 0.62, power=26, radius=0.3)


# ================================================================ round timber
@item('pole', h=2.95)
def pole(k, h=2.95, r=0.105, lash=0.5):
    """Peeled trunk as a post, slightly crooked, lashed with rope near the top, on a stone foot."""
    k.lathe([(r * 1.9, -0.12), (r * 1.95, 0.05), (r * 1.6, 0.1), (r * 1.1, 0.11)], 'concrete', seg=10, close=False)
    n = 7
    pts = [(0.016 * math.sin(i * 1.7), h * i / n, 0.014 * math.cos(i * 2.3)) for i in range(n + 1)]
    k.tube(pts, r, 'larch', seg=14, r_end=r * 0.86)
    for j in range(5):
        k.lathe([(r * 0.9, -0.014), (r * 0.9 + 0.016, 0), (r * 0.9, 0.014)], 'rope', y=h - lash + j * 0.027, seg=14, close=False)
    k.col(-r, 0, -r, r, h, r)


variant('pole_tall', 'pole', h=3.2)
variant('pole_low', 'pole', h=2.4)


# ================================================================ beach bar
@item('tiki_counter', w=4.8)
def tiki_counter(k, w=4.8, d=0.66, h=1.08):
    """Bamboo bar (the front, +z, is where the stools stand): split bamboo between round rails, a thick live-edge top."""
    hw = w / 2
    k.box(-hw, 0.08, -d / 2 + 0.06, hw, h - 0.07, d / 2 - 0.2, 'walnut')
    n = round(w / 0.058)
    for i in range(n):                                                  # split canes, nodes at different heights
        x = -hw + (i + 0.5) * w / n
        k.lathe([(0.027, 0.08), (0.027, h - 0.07)], 'bamboo', x=x, z=d / 2 - 0.2, seg=6, close=False)
        if i % 2 == 0:
            k.lathe([(0.0275, -0.008), (0.032, 0), (0.0275, 0.008)], 'bamboo', x=x, y=0.25 + (i * 37 % 60) / 100, z=d / 2 - 0.2, seg=6, close=False)
    for s in (-1, 1):                                                   # canes on the two ends, boards towards the barman
        for i in range(8):
            z = -d / 2 + 0.09 + i * 0.054
            k.lathe([(0.027, 0.08), (0.027, h - 0.07)], 'bamboo', x=s * hw, z=z, seg=6, close=False)
    sheet(k, (hw, 0.08, -d / 2 + 0.05), (-w, 0, 0), (0, h - 0.15, 0), 'larch')
    k.box(-hw + 0.02, 0.5, -d / 2 - 0.02, hw - 0.02, 0.525, -d / 2 + 0.05, 'teak', r=0.004, seg=1)
    for y in (0.13, 0.55, 0.93):
        k.tube([(-hw, y, d / 2 - 0.155), (hw, y, d / 2 - 0.155)], 0.026, 'larch', seg=8)
        for i in range(max(2, round(w / 1.2)) + 1):
            x = -hw + 0.06 + i * (w - 0.12) / max(2, round(w / 1.2))
            for s in (-0.018, 0.018):
                k.lathe([(0.027, -0.012), (0.034, 0), (0.027, 0.012)], 'rope', x=x + s, y=y, z=d / 2 - 0.155, seg=8, close=False)
    rows = []                                                          # the slab: its front edge wanders a little
    m = 30
    for i in range(m + 1):
        x = -hw - 0.03 + (w + 0.06) * i / m
        f = d / 2 + 0.018 * math.sin(i * 1.3) + 0.014 * math.sin(i * 0.53 + 1)
        rows.append([(x, h - 0.07, -d / 2), (x, h, -d / 2), (x, h, -d / 6), (x, h, d / 6), (x, h, f - 0.02), (x, h - 0.012, f), (x, h - 0.055, f - 0.006), (x, h - 0.07, f - 0.03), (x, h - 0.07, -d / 2)])
    k.strip(rows, 'teak')
    for r, s in ((rows[0], 1), (rows[-1], -1)):
        k.strip([[(p[0], h - 0.07, p[2]) for p in (r[2:6])][::s], [p for p in r[2:6]][::s]], 'teak')
        k.quad(*([(r[0][0], h - 0.07, -d / 2), (r[0][0], h - 0.07, d / 2 - 0.02), (r[0][0], h, d / 2 - 0.02), (r[0][0], h, -d / 2)][::s]), 'teak')
    k.tube([(-hw + 0.05, 0.2, d / 2 - 0.06), (hw - 0.05, 0.2, d / 2 - 0.06)], 0.02, 'brass', seg=8)
    k.col(-hw, 0, -d / 2, hw, h, d / 2 - 0.12)


variant('tiki_counter_s', 'tiki_counter', w=3.4)
variant('tiki_counter_xs', 'tiki_counter', w=2.8)


@item('tiki_shelf')
def tiki_shelf(k, seed=6):
    """The mast in the middle of the bar: four faces of lit shelves with bottles, glasses, fruit and shells round a carved post."""
    rnd = random.Random(seed)
    r = 0.42
    k.box(-r - 0.06, 0.0, -r - 0.06, r + 0.06, 0.86, r + 0.06, 'bamboo')
    for a in range(4):
        with k.push(yaw=a * 90):
            for x in (-0.24, 0.24):
                k.box(x - 0.225, 0.08, r + 0.06, x + 0.225, 0.8, r + 0.078, 'larch', r=0.004, seg=1)
                k.ball(x + (0.16 if x < 0 else -0.16), 0.52, r + 0.09, 0.016, 'brass', seg=8)
    k.box(-r - 0.12, 0.86, -r - 0.12, r + 0.12, 0.91, r + 0.12, 'teak', r=0.008, seg=1)
    k.tube([(0, 0.9, 0), (0, 5.6, 0)], 0.13, 'larch', seg=14, r_end=0.11)
    for j, y in enumerate((1.3, 1.68, 2.06)):
        q = r - 0.04 - 0.06 * j
        k.box(-q, y, -q, q, y + 0.03, q, 'teak', r=0.006, seg=1)
        k.box(-q + 0.03, y - 0.008, -q + 0.03, q - 0.03, y - 0.001, q - 0.03, 'glow', flat=True)
        for sx in (-1, 1):
            for sz in (-1, 1):
                k.tube([(sx * (q - 0.03), y - 0.38 if j else 0.91, sz * (q - 0.03)), (sx * (q - 0.03), y, sz * (q - 0.03))], 0.012, 'bamboo', seg=6)
        for a in range(4):
            with k.push(yaw=a * 90):
                x = -q + 0.09
                while x < q - 0.08:
                    z = q - 0.08
                    c = rnd.random()
                    if c < 0.62:
                        hh = rnd.uniform(0.18, 0.27)
                        k.lathe([(0.032, 0), (0.033, hh * 0.55), (0.013, hh * 0.76), (0.013, hh), (0, hh)], rnd.choice(['leaf_dark', 'glass_frost', 'paint_teal', 'paint_coral', 'brass', 'terracotta', 'lemon']), x=x, y=y + 0.03, z=z, seg=8)
                        x += 0.09
                    elif c < 0.85:
                        k.lathe([(0.024, 0), (0.004, 0.01), (0.004, 0.06), (0.034, 0.1), (0.03, 0.15)], 'glass', x=x, y=y + 0.03, z=z, seg=8, close=False)
                        x += 0.085
                    else:
                        k.ball(x + 0.01, y + 0.075, z, 0.045, rnd.choice(['food_orange', 'food_green', 'food_cream']), seg=10)
                        x += 0.11
    for a in range(4):                                                  # on the worktop: coconuts, a shaker, a board with limes
        with k.push(yaw=a * 90):
            if a % 2 == 0:
                for x in (-0.2, 0.0, 0.18):
                    k.ball(x, 0.985, r + 0.02, 0.075, 'cork', sy=1.05, seg=12)
            else:
                k.lathe([(0.035, 0.91), (0.042, 1.05), (0.03, 1.11), (0.02, 1.15), (0, 1.15)], 'chrome', x=-0.2, z=r, seg=12)
                k.box(0.0, 0.91, r - 0.09, 0.26, 0.925, r + 0.09, 'oak', r=0.004, seg=1)
                for i in range(3):
                    k.ball(0.06 + i * 0.075, 0.95, r + (0.03 if i % 2 else -0.02), 0.028, 'food_green', seg=8)
    k.lamp(0, 1.55, 0.75, power=22, radius=0.3); k.lamp(0, 1.55, -0.75, power=22, radius=0.3)
    k.col(-r - 0.12, 0, -r - 0.12, r + 0.12, 2.1, r + 0.12)
    k.col(-0.13, 2.1, -0.13, 0.13, 5.6, 0.13)


@item('cane_stool')
def cane_stool(k, cloth='paint_teal'):
    """Bar stool of bent cane: splayed legs, two rings, woven seat with a low back."""
    H = 0.76
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        k.tube([(math.cos(a) * 0.235, 0, math.sin(a) * 0.235), (math.cos(a) * 0.17, H - 0.03, math.sin(a) * 0.17)], 0.017, 'bamboo', seg=8)
    for (y, r) in ((0.26, 0.215), (0.52, 0.192)):
        k.tube([(math.cos(t) * r, y, math.sin(t) * r) for t in (j * math.pi / 8 for j in range(17))], 0.011, 'bamboo', seg=6)
    k.lathe([(0.17, H - 0.045), (0.198, H - 0.02), (0.196, H + 0.012), (0.12, H + 0.03), (0, H + 0.032)], 'rattan', seg=20)
    k.lathe([(0.2, H - 0.03), (0.207, H - 0.012), (0.2, H + 0.006)], cloth, seg=20, close=False)
    arc = [(math.sin(t) * 0.2, H + 0.2, -math.cos(t) * 0.2) for t in [math.radians(-78 + 156 * j / 12) for j in range(13)]]
    k.tube(arc, 0.014, 'bamboo', seg=8)
    for j in (0, 3, 6, 9, 12):
        k.tube([(arc[j][0] * 0.95, H, arc[j][2] * 0.95), arc[j]], 0.009, 'bamboo', seg=6)
    k.seat('chair', 0, H + 0.035, SIT + 0.05, 0)
    k.col(-0.2, 0, -0.2, 0.2, H, 0.2)


variant('cane_stool_coral', 'cane_stool', cloth='paint_coral')


@item('wicker_lamp', drop=1.5)
def wicker_lamp(k, drop=1.5, r=0.26):
    """Big woven lamp shade on a rope (origin where the rope is tied)."""
    k.tube([(0, 0, 0), (0, -drop, 0)], 0.009, 'rope', seg=5, cap=False)
    prof = [(0.05, 0.0), (r * 0.7, -0.07), (r, -0.22), (r * 0.94, -0.36), (r * 0.8, -0.42)]
    k.lathe([(a, b - drop) for a, b in prof][::-1], 'rattan', seg=22, close=False)
    k.lathe([(a * 0.96, b - drop - 0.004) for a, b in prof], 'rattan', seg=22, close=False)
    k.ball(0, -drop - 0.22, 0, 0.055, 'glow', seg=10)
    k.lamp(0, -drop - 0.4, 0, power=60, radius=0.2)


variant('wicker_lamp_small', 'wicker_lamp', drop=0.8, r=0.2)
variant('wicker_lamp_long', 'wicker_lamp', drop=2.3, r=0.3)
HANGING.update(('wicker_lamp', 'wicker_lamp_small', 'wicker_lamp_long', 'board_sign', 'wave_chart'))


@item('buoys')
def buoys(k):
    """A bunch of net floats and a coil of rope on a wall (back on z = 0, origin at the hook)."""
    k.tube([(0, 0, 0), (0, 0.02, 0.09)], 0.012, 'black_metal', seg=6)
    for i, (x, y, c) in enumerate(((-0.13, -0.42, 'paint_coral'), (0.1, -0.55, 'linen_white'), (-0.02, -0.78, 'paint_teal'), (0.16, -0.25, 'lemon'))):
        k.tube([(0, 0.02, 0.08), (x * 0.6, y * 0.5, 0.09), (x, y + 0.12, 0.09)], 0.006, 'rope', seg=5)
        k.lathe([(0, -0.13), (0.05, -0.11), (0.075, 0.0), (0.05, 0.11), (0.018, 0.14), (0, 0.14)], c, x=x, y=y, z=0.09, seg=14)
        k.lathe([(0.0755, -0.022), (0.0775, 0), (0.0755, 0.022)], 'white', x=x, y=y, z=0.09, seg=14, close=False)


HANGING.add('buoys')


@item('wax_stand')
def wax_stand(k):
    """Counter display: bars of wax, sunscreen, leashes in a little crate."""
    k.box(-0.24, 0, -0.13, 0.24, 0.015, 0.13, 'oak', r=0.003, seg=1)
    for i in range(3):
        for j in range(3):
            k.cyl(-0.17 + i * 0.075, 0.015 + j * 0.026, 0.06, 0.03, 0.024, ('paint_coral', 'paint_cream', 'paint_teal')[(i + j) % 3], seg=12)
    for i in range(4):
        k.box(0.03 + i * 0.05, 0.015, -0.08, 0.068 + i * 0.05, 0.16, -0.045, ('lemon', 'linen_white')[i % 2], r=0.008, seg=1)
    k.lathe([(0.055, 0), (0.075, 0.012), (0.055, 0.024)], 'black', x=0.13, y=0.03, z=0.06, seg=18)


@item('hammock_net')
def hammock_net(k, L=2.9):
    """Hammock between two hooks along x (origin on the floor midway): knotted ends, striped cloth, a pillow. Lie with the head at -x."""
    rows = []
    n, m = 22, 10
    for i in range(n + 1):
        u = i / n
        x = (u - 0.5) * (L - 0.9)
        y0 = 0.62 + 0.42 * (2 * u - 1) ** 2
        w = 0.1 + 0.4 * math.sin(math.pi * (0.1 + 0.8 * u)) ** 0.6
        rows.append([(x, y0 + 0.3 * abs(2 * v - 1) ** 2.2 * w * 1.4, (2 * v - 1) * w) for v in [j / m for j in range(m + 1)]])
    for j in range(m):
        k.strip([r[j:j + 2] for r in rows], ('linen_white', 'paint_teal', 'linen_white', 'paint_coral', 'linen_white')[j % 5])
        k.strip([[(p[0], p[1] - 0.006, p[2]) for p in r[j:j + 2]][::-1] for r in rows], 'linen_white')
    for s, r in ((-1, rows[0]), (1, rows[-1])):
        for p in r[::2]:
            k.tube([p, (s * (L / 2 - 0.12), 1.42, 0)], 0.005, 'rope', seg=4, cap=False)
        k.tube([(s * (L / 2 - 0.13), 1.41, 0), (s * L / 2, 1.5, 0)], 0.013, 'rope', seg=6)
    k.pillow(-0.72, 0.86, 0, 0.36, 0.46, 0.14, 'coral_fabric', yaw=90, pitch=72)
    k.seat('lie', 0, 0.72, 0, 90, '躺到吊床上')


# ================================================================ painted boards of the bar
from dining import menu_board, sign  # noqa: E402


@item('sign_surfbar')
def sign_surfbar(k):
    sign(k, 'sign_surfbar', 2.4, 0.65, 2)


@item('menu_surfbar')
def menu_surfbar(k):
    menu_board(k, 'menu_surfbar', 0.95, 1.19, 'larch')


HANGING.update(('sign_surfbar', 'menu_surfbar'))


# ================================================================ camp lodge
@item('clay_oven')
def clay_oven(k):
    """Domed clay oven with a fire in it, on a fieldstone base with a wood store (mouth towards +z)."""
    w, d = 0.72, 0.66
    for (x0, x1) in ((-w, -0.42), (0.42, w)):
        k.box(x0, 0, -d, x1, 0.74, d, 'fieldstone', r=0.01, seg=1)
    k.box(-0.42, 0, -d, 0.42, 0.74, -d + 0.2, 'fieldstone')
    k.box(-w, 0.74, -d, w, 0.86, d, 'fieldstone', r=0.01, seg=1)
    k.box(-w - 0.05, 0.86, -d - 0.05, w + 0.05, 0.93, d + 0.12, 'concrete', r=0.012, seg=1)
    rnd = random.Random(4)
    for r in range(4):                                                      # logs in the arch below
        for i in range(5):
            x = -0.33 + i * 0.165 + (0.08 if r % 2 else 0)
            if x < 0.38:
                k.cyl(x, 0.075 + r * 0.142, -d + 0.22, 0.072, 2 * d - 0.3 + rnd.uniform(-0.05, 0.05), 'larch', seg=9, axis='z')
    R, n, m = 0.62, 28, 9
    mouth = 0.46                                                            # half angle left open for the mouth, up to `top`
    top = 5
    P = lambda a, t: (math.sin(a) * R * math.cos(t), 0.93 + R * 0.92 * math.sin(t), -0.06 + math.cos(a) * R * math.cos(t))      # noqa: E731
    angs = [mouth + (2 * math.pi - 2 * mouth) * i / n for i in range(n + 1)]
    k.strip([[P(a, math.pi / 2 * j / m) for a in angs] for j in range(top + 1)], 'terracotta')
    full = [2 * math.pi * i / 32 for i in range(33)]
    k.strip([[P(a, math.pi / 2 * j / m) for a in full] for j in range(top, m + 1)], 'terracotta')
    inner = lambda a, t: tuple(c + (q - c) * 0.88 for q, c in zip(P(a, t), (0, 0.93, -0.06)))      # noqa: E731
    k.strip([[inner(-a, math.pi / 2 * j / m) for a in full] for j in range(m + 1)], 'charred')
    # arch of brick round the mouth
    A = [math.pi * i / 10 for i in range(11)]
    for a0, a1 in zip(A, A[1:]):
        am = (a0 + a1) / 2
        with k.push(math.cos(am) * 0.31, 0.93 + math.sin(am) * 0.36, 0.5, roll=math.degrees(am) - 90):
            k.box(-0.052, -0.06, -0.12, 0.052, 0.06, 0.13, 'stone', r=0.008, seg=1)
    k.lathe([(0.0, 0.42), (0.075, 0.42), (0.085, 0.4), (0.085, 0), (0.12, -0.1)], 'terracotta', x=0, y=0.93 + 0.54, z=0.2, seg=16)
    for i in range(18):
        k.ball(rnd.uniform(-0.3, 0.3), 0.955, rnd.uniform(-0.35, 0.1), rnd.uniform(0.02, 0.05), 'ember' if i % 3 else 'charred', seg=6, sy=0.7)
    for x, a in ((-0.12, 20), (0.12, -30)):
        with k.push(x, 1.0, -0.2, yaw=a):
            k.cyl(-0.2, 0, 0, 0.045, 0.4, 'charred', seg=8, axis='x')
    k.tube([(0.62, 0.95, 0.45), (0.66, 1.0, -0.3)], 0.012, 'larch', seg=6)        # peel lying on the slab
    k.lamp(0, 1.15, 0.45, power=30, color=(1.0, 0.5, 0.2), radius=0.1)
    k.col(-w - 0.05, 0, -d - 0.05, w + 0.05, 1.5, d + 0.1)


@item('sign_camp', w=2.5, h=0.625)
def sign_camp(k, w, h):
    """Name board: lettering on the flat of a split log that hangs from two chains (origin in its middle)."""
    L, R = w + 0.36, h / 2 + 0.03
    a = [math.pi * (1 + i / 12) for i in range(13)]
    k.strip([[(s * L / 2, math.cos(t) * R, math.sin(t) * R * 0.45) for t in a] for s in (-1, 1)], 'charred')
    for s in (-1, 1):
        k.strip([[(s * L / 2, math.cos(t) * R, 0.0) for t in (a if s < 0 else a)], [(s * L / 2, math.cos(t) * R, math.sin(t) * R * 0.45) for t in a]][::s], 'larch', flat=True)
    k.box(-L / 2, -R, -0.01, L / 2, R, 0.03, 'larch', r=0.006, seg=1)
    k.quad((-w / 2, -h / 2 + 0.02, 0.031), (w / 2, -h / 2 + 0.02, 0.031), (w / 2, h / 2 - 0.02, 0.031), (-w / 2, h / 2 - 0.02, 0.031), 'sign_camp', uv=[(0, 0), (1, 0), (1, 1), (0, 1)])
    for s in (-1, 1):
        k.tube([(s * L * 0.38, R, -0.02), (s * L * 0.38, R + 0.34, -0.02)], 0.012, 'black_metal', seg=6)
    k.lamp(0, -0.05, 0.6, power=22, radius=0.2)


HANGING.add('sign_camp')


@item('sign_grove', w=1.65, h=0.55)
def sign_grove(k, w, h):
    """Name board of a garden pavilion: gold brushwork on dark lacquer in a carved frame, leaning forward (origin in its middle, back at z 0)."""
    with k.push(0, 0, 0.06, pitch=6):
        k.box(-w / 2, -h / 2, -0.03, w / 2, h / 2, 0.01, 'charred')
        for i in range(6):                                                            # (in pieces: the shade of the frame stays at its edge)
            for j in range(3):
                (u0, u1), (v0, v1) = (i / 6, (i + 1) / 6), (j / 3, (j + 1) / 3)
                X, Y = (lambda u: (u - 0.5) * w), (lambda q: (q - 0.5) * h)
                k.quad((X(u0), Y(v0), 0.012), (X(u1), Y(v0), 0.012), (X(u1), Y(v1), 0.012), (X(u0), Y(v1), 0.012), 'sign_grove', uv=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
        for s in (-1, 1):                                                             # frame in two steps, its ends run past the corners
            k.box(-w / 2 - 0.13, s * (h / 2 + 0.035) - 0.04, -0.035, w / 2 + 0.13, s * (h / 2 + 0.035) + 0.04, 0.03, 'walnut', r=0.008, seg=2)
            k.box(-w / 2, s * (h / 2 - 0.006) - 0.008, -0.01, w / 2, s * (h / 2 - 0.006) + 0.008, 0.016, 'brass', r=0.003, seg=1)
            k.box(s * (w / 2 + 0.035) - 0.04, -h / 2 - 0.12, -0.03, s * (w / 2 + 0.035) + 0.04, h / 2 + 0.12, 0.024, 'walnut', r=0.008, seg=2)
            k.box(s * (w / 2 - 0.006) - 0.008, -h / 2, -0.01, s * (w / 2 - 0.006) + 0.008, h / 2, 0.016, 'brass', r=0.003, seg=1)
            k.tube([(s * w * 0.36, h / 2 + 0.07, 0), (s * w * 0.36, h / 2 + 0.36, 0.02)], 0.009, 'black_metal', seg=6)
    k.lamp(0, -0.1, 0.7, power=16, radius=0.2)


def _couplet(k, half):
    """One upright board of a pair, on the face of a post (origin at its foot, back at z 0)."""
    w, h = 0.3, 1.5
    k.box(-w / 2 - 0.012, -0.012, 0.0, w / 2 + 0.012, h + 0.012, 0.022, 'walnut', r=0.006, seg=2)
    k.quad((-w / 2, 0, 0.0232), (w / 2, 0, 0.0232), (w / 2, h, 0.0232), (-w / 2, h, 0.0232), 'couplet_grove', uv=[(half, 0), (half + 0.5, 0), (half + 0.5, 1), (half, 1)])


item('couplet_right')(lambda k: _couplet(k, 0.5))
item('couplet_left')(lambda k: _couplet(k, 0.0))
@item('stone_bench', w=1.5)
def stone_bench(k, w):
    """Garden bench: a thick slab with a rounded edge on two dressed blocks (faces +z)."""
    k.box(-w / 2, 0.36, -0.21, w / 2, 0.45, 0.21, 'travertine', r=0.02, seg=3)
    for s in (-1, 1):
        k.box(s * w * 0.31 - 0.11, -0.12, -0.16, s * w * 0.31 + 0.11, 0.36, 0.16, 'fieldstone', r=0.015, seg=2)
    for x in (-0.36, 0.36):
        k.seat('chair', x, 0.452, 0.2, 0, '坐下歇一会儿')
    k.col(-w / 2, 0, -0.21, w / 2, 0.45, 0.21)


variant('planter_stone', 'planter_box', mat='fieldstone', seed=5)
HANGING.update(('sign_grove', 'couplet_right', 'couplet_left'))


@item('split_log_bench', w=1.9)
def split_log_bench(k, w):
    """Bench of a split log on two stumps, with a rounded back rest (faces +z)."""
    n = 14
    a = [math.pi * i / n for i in range(n + 1)]
    R = 0.24
    for (y, z, pitch, r) in ((0.44, 0.02, 0, R), (0.82, -0.3, 74, 0.17)):          # seat, back
        with k.push(0, y, z, pitch=pitch):
            k.strip([[(s * w / 2, -math.sin(t) * r * 0.72, -math.cos(t) * r) for t in a] for s in (-1, 1)], 'charred')
            k.box(-w / 2, -0.012, -r, w / 2, 0.012, r, 'larch', r=0.01, seg=2)
            for s in (-1, 1):
                k.strip([[(s * w / 2, 0, -math.cos(t) * r) for t in a], [(s * w / 2, -math.sin(t) * r * 0.72, -math.cos(t) * r) for t in a]][::-s], 'larch', flat=True)
    for x in (-w * 0.32, w * 0.32):
        k.cyl(x, -0.1, 0.0, 0.15, 0.42, 'charred', seg=14, bev=0.01)
        k.tube([(x, 0.0, -0.2), (x, 0.36, -0.24), (x, 0.92, -0.4)], 0.042, 'larch', seg=8)
    for x in (-0.55, 0.0, 0.55):
        k.seat('chair', x, 0.455, 0.2, 0, '坐到火边')
    k.pillow(-w / 2 + 0.3, 0.63, -0.14, 0.4, 0.34, 0.12, 'coral_fabric', pitch=-12)
    k.box(w / 2 - 0.62, 0.44, -0.2, w / 2 - 0.12, 0.475, 0.262, 'teal_fabric', r=0.012, seg=2)
    k.col(-w / 2, 0, -0.24, w / 2, 0.45, 0.25)
    k.col(-w / 2, 0.45, -0.42, w / 2, 0.98, -0.26)
