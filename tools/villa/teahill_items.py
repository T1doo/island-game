"""Pieces for the tea house on the hill (their own download: teahill_kit.glb).

`python tools/villa/build_kit.py --own tea` writes them; see furniture.py for the conventions of an @item.
What the player moves (kettle, lidded bowl, cups, the leaves in the wok) is drawn by src/game/play/Tea.ts, not here.
"""
import math
import random

from kit import HANGING, item, variant

W, B, S = 'tea_timber', 'tea_board', 'bluestone'


def ring(n, r, x=0.0, z=0.0, a0=0.0):
    return [(x + math.cos(a0 + i * 2 * math.pi / n) * r, z + math.sin(a0 + i * 2 * math.pi / n) * r) for i in range(n)]


def leaves(k, x, y, z, r, n, mat, seed=1, size=0.045, high=0.02, sz=1.0):
    """Loose tea leaves strewn over a round place: small folded blades, no two alike."""
    rnd = random.Random(seed)
    for _ in range(n):
        q, a = r * math.sqrt(rnd.random()), rnd.uniform(0, 6.283)
        px, pz = x + math.cos(a) * q, z + math.sin(a) * q * sz
        h = y + high * (1 - (q / r) ** 2) * rnd.uniform(0.4, 1.0) + 0.002
        b, L = rnd.uniform(0, 6.283), size * rnd.uniform(0.7, 1.3)
        w, up = L * 0.2, rnd.uniform(-0.1, 0.5) * L
        dx, dz = math.cos(b) * L / 2, math.sin(b) * L / 2
        nx, nz = -math.sin(b) * w, math.cos(b) * w
        k.strip([[(px - dx, h, pz - dz), (px - dx, h, pz - dz)], [(px + nx, h + w * 0.6 + up * 0.4, pz + nz), (px - nx, h + w * 0.6 + up * 0.4, pz - nz)], [(px + dx, h + up, pz + dz), (px + dx, h + up, pz + dz)]], mat)


def bamboo_tray(k, r=0.42, y=0.0, x=0.0, z=0.0, leaf='tea_leaf', n=90, seed=1):
    """Round woven tray with a raised rim, leaves spread out in it."""
    k.lathe([(0, y), (r - 0.02, y), (r, y + 0.012), (r + 0.012, y + 0.05), (r, y + 0.055), (r - 0.012, y + 0.018), (0, y + 0.012)], 'rattan', x=x, z=z, seg=30)
    k.lathe([(r + 0.002, y + 0.036), (r + 0.017, y + 0.042), (r + 0.017, y + 0.056), (r, y + 0.062), (r - 0.01, y + 0.05)], 'bamboo', x=x, z=z, seg=30, close=False)
    if leaf:
        k.lathe([(r * 0.93, y + 0.014), (r * 0.7, y + 0.026), (0, y + 0.032)], leaf, x=x, z=z, seg=26, close=False)
        leaves(k, x, y + 0.02, z, r * 0.93, n, leaf, seed, 0.05, 0.02)


# ================================================================ timber frame
@item('tea_post', h=3.0)
def tea_post(k, h=3.0, r=0.13, base='stone'):
    """Round column on a drum of stone, slightly thinner at the top."""
    y = 0.0
    if base == 'stone':
        k.box(-r * 1.75, 0, -r * 1.75, r * 1.75, 0.05, r * 1.75, S, r=0.006, seg=1)
        k.lathe([(r * 1.3, 0.05), (r * 1.62, 0.12), (r * 1.66, 0.17), (r * 1.5, 0.235), (r * 1.2, 0.26)], S, seg=22)
        y = 0.26
    else:
        k.lathe([(r * 1.35, 0), (r * 1.4, 0.05), (r * 1.15, 0.1)], W, seg=18)
        y = 0.1
    k.lathe([(r, y - 0.01), (r * 1.01, y + (h - y) * 0.3), (r * 0.97, y + (h - y) * 0.65), (r * 0.88, h - 0.06), (r * 0.86, h)], W, seg=18)
    k.col(-r, 0, -r, r, h, r, False)


variant('tea_post_core', 'tea_post', h=3.9, r=0.185)
variant('tea_post_wing', 'tea_post', h=2.62, r=0.14)
variant('tea_post_pav', 'tea_post', h=2.55, r=0.11)
variant('tea_post_up', 'tea_post', h=2.86, r=0.115, base='wood')
variant('tea_post_room', 'tea_post', h=2.98, r=0.18, base='wood')


@item('tea_bracket')
def tea_bracket(k):
    """Bracket set between a column and the eave (origin at the top of the column, arms along x, front +z)."""
    k.strip([[(-0.11, 0, z), (0.11, 0, z), (0.14, 0.07, z * 1.3), (-0.14, 0.07, z * 1.3), (-0.11, 0, z)] for z in (0.1, -0.1)], W, flat=True)
    k.box(-0.14, 0.07, -0.14, 0.14, 0.11, 0.14, W)
    for (y, L, d) in ((0.11, 0.26, 0.0), (0.22, 0.4, 0.0)):
        for s in (-1, 1):
            rows = [[(s * q, y + h, z) for q, h in ((0.0, 0.0), (L * 0.55, 0.0), (L * 0.85, 0.035), (L, 0.08), (L, 0.1), (0, 0.1))] for z in (0.045, -0.045)]
            k.strip(rows if s > 0 else rows[::-1], W, flat=True)
            for z in (0.045, -0.045):
                p = [(s * q, y + h, z) for q, h in ((0.0, 0.0), (L * 0.55, 0.0), (L * 0.85, 0.035), (L, 0.08), (L, 0.1), (0, 0.1))]
                k.strip([[p[0], p[1], p[2], p[3]], [p[5], (p[1][0], p[5][1], z), (p[2][0], p[5][1], z), p[4]]][:: (1 if (z > 0) == (s > 0) else -1)], W, flat=True)
            k.box(s * L - 0.055, y + 0.1, -0.055, s * L + 0.055, y + 0.15, 0.055, W)
        k.box(-0.055, y + 0.1, -0.055, 0.055, y + 0.15, 0.055, W)
    k.box(-0.045, 0.11, -0.3, 0.045, 0.21, 0.34, W)                                 # the arm that carries the eave
    k.strip([[(-0.045, 0.21, 0.34), (0.045, 0.21, 0.34)], [(-0.045, 0.11, 0.34), (0.045, 0.11, 0.34)], [(-0.045, 0.06, 0.5), (0.045, 0.06, 0.5)]][::-1], W, flat=True)
    k.box(-0.045, 0.22, -0.3, 0.045, 0.31, 0.46, W)


HANGING.add('tea_bracket')


# ================================================================ roasting room
@item('tea_stove')
def tea_stove(k):
    """Brick stove for roasting tea: a tilted iron wok set into a rim of wood, worked from the front (+z); fire at the side."""
    k.box(-0.95, 0, -0.5, 0.95, 0.09, 0.5, S, r=0.01, seg=1)
    for (x0, z0, x1, z1) in ((-0.92, 0.42, 0.92, 0.46), (-0.92, -0.48, 0.92, -0.42), (-0.92, -0.42, -0.56, 0.42), (0.33, -0.42, 0.92, 0.42)):        # hollow, or the wok would be full of brick
        k.box(x0, 0.09, z0, x1, 0.7, z1, 'limewash', r=0.01, seg=1)
    cx, cz, y, R = -0.12, 0.0, 0.76, 0.41
    n = 32
    def edge(q):                                                                    # square top with a round hole in it
        c, s = math.cos(q), math.sin(q)
        m = 1 / max(abs(c), abs(s))
        return c * m, s * m
    A = [i * 2 * math.pi / n for i in range(n + 1)]
    lim = lambda x, z: (max(-0.94, min(0.94, x)), max(-0.5, min(0.48, z)))        # noqa: E731
    out = [lim(cx + edge(q)[0] * 1.2, cz + edge(q)[1] * 0.6) for q in A]
    inn = [(cx + math.cos(q) * (R + 0.03), cz + math.sin(q) * (R + 0.03)) for q in A]
    k.strip([[(x, y, z) for x, z in inn], [(x, y, z) for x, z in out], [(x, y - 0.06, z) for x, z in out]], W, flat=True)
    k.strip([[(x, 0.7, z) for x, z in out], [(x, y - 0.06, z) for x, z in out]], W, flat=True)
    k.lathe([(R + 0.035, y - 0.03), (R + 0.045, y + 0.012), (R + 0.02, y + 0.026), (R, y + 0.012)], 'tea_iron', x=cx, z=cz, seg=36, close=False)
    pan = [(R, y + 0.012), (R * 0.93, y - 0.08), (R * 0.75, y - 0.19), (R * 0.45, y - 0.265), (R * 0.15, y - 0.29), (0, y - 0.292)]
    k.lathe([(0, y - 0.31), (R * 0.47, y - 0.28), (R * 0.95, y - 0.1), (R + 0.015, y)] + pan, 'tea_iron', x=cx, z=cz, seg=40)        # inside and outside, or one would look through it
    k.box(0.45, 0.76, -0.4, 0.86, 0.785, 0.4, B, r=0.006, seg=1)                     # shelf beside the wok: brush, small pan
    k.lathe([(0, 0.787), (0.14, 0.787), (0.165, 0.792), (0.178, 0.812), (0.183, 0.812), (0.17, 0.785), (0, 0.785)][::-1], 'bamboo', x=0.66, z=0.13, seg=30)        # where the finished tea cools
    with k.push(0.68, 0.8, -0.26, yaw=80):
        k.cyl(0, 0, -0.02, 0.014, 0.2, 'bamboo', axis='z', seg=8)
        for i in range(9):
            a = -0.5 + i * 0.125
            k.tube([(math.sin(a) * 0.01, 0.01, 0), (math.sin(a) * 0.09, 0.008, -0.16)], 0.006, 'rope', seg=4)
    with k.push(0.93, 0.34, 0.0, yaw=90):                                           # the mouth of the fire faces the side
        k.box(-0.2, -0.2, -0.03, 0.2, 0.18, 0.0, 'tea_iron', r=0.01, seg=1)
        k.box(-0.14, -0.13, -0.02, 0.14, 0.12, 0.006, 'black')
        for i, (a, x) in enumerate(((8, -0.05), (-14, 0.03), (30, 0.0))):
            with k.push(x, -0.1 + i * 0.05, 0.012, roll=a):
                k.cyl(-0.1, 0, 0, 0.022, 0.2, 'ember', axis='x', seg=8)
        k.box(-0.19, -0.19, 0.0, -0.15, 0.17, 0.02, 'tea_iron')
        with k.push(-0.2, 0, 0.0, yaw=-105):
            k.box(-0.34, -0.18, -0.012, 0, 0.16, 0.012, 'tea_iron', r=0.004, seg=1)
            k.tube([(-0.28, -0.05, 0.012), (-0.28, -0.05, 0.045), (-0.28, 0.05, 0.045), (-0.28, 0.05, 0.012)], 0.007, 'brass', seg=6)
    for (x, z, L, a) in ((1.32, 0.18, 0.4, 80), (1.36, 0.08, 0.36, 96), (1.34, -0.04, 0.42, 88), (1.33, 0.13, 0.38, 84), (1.35, 0.02, 0.4, 92)):
        y0 = 0.035 if z in (0.18, 0.08, -0.04) else 0.1
        with k.push(x, y0, z, yaw=a - 90):
            k.cyl(-L / 2, 0, 0, 0.033, L, 'larch', axis='x', seg=8)
    k.col(-0.95, 0, -0.5, 0.95, 0.76, 0.5, True)
    k.lamp(1.25, 0.4, 0, power=26, color=(1.0, 0.5, 0.2), radius=0.12)


@item('tea_rack')
def tea_rack(k, w=1.05, seed=2):
    """Bamboo stand with five round trays of withering leaves (back at z = -0.45)."""
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.cyl(sx * w / 2, 0, sz * 0.4, 0.026, 1.92, 'bamboo', seg=10)
            for y in (0.42, 0.97, 1.5):
                k.lathe([(0.027, y - 0.008), (0.031, y), (0.027, y + 0.008)], 'bamboo', x=sx * w / 2, z=sz * 0.4, seg=10, close=False)
        k.cyl(sx * w / 2, 1.8, -0.44, 0.018, 0.88, 'bamboo', axis='z', seg=8)
    for i in range(5):
        y = 0.3 + i * 0.34
        for sx in (-1, 1):
            k.cyl(sx * w / 2, y - 0.02, -0.46, 0.018, 0.96, 'bamboo', axis='z', seg=8)
        for z in (-0.25, 0.25):
            k.cyl(-w / 2 - 0.05, y, z, 0.014, w + 0.1, 'bamboo', axis='x', seg=8)
        bamboo_tray(k, 0.43, y + 0.014, 0.02 * (-1) ** i, 0.03, 'tea_leaf' if i < 3 else 'tea_dry', 80, seed + i)
    k.col(-w / 2, 0, -0.45, w / 2, 1.9, 0.45, True)


@item('tea_roll_table')
def tea_roll_table(k):
    """Low heavy table where the hot leaves are rolled on a ribbed mat."""
    k.box(-0.62, 0.68, -0.44, 0.62, 0.74, 0.44, W, r=0.01)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.box(sx * 0.52 - 0.04, 0, sz * 0.34 - 0.04, sx * 0.52 + 0.04, 0.68, sz * 0.34 + 0.04, W, r=0.006, seg=1)
        k.box(sx * 0.52 - 0.025, 0.16, -0.34, sx * 0.52 + 0.025, 0.21, 0.34, W)
    k.box(-0.52, 0.16, -0.03, 0.52, 0.2, 0.03, W)
    k.box(-0.52, 0.58, -0.36, 0.52, 0.66, -0.33, W); k.box(-0.52, 0.58, 0.33, 0.52, 0.66, 0.36, W)
    k.lathe([(0, 0.74), (0.4, 0.74), (0.41, 0.752), (0.385, 0.762), (0, 0.755)], 'rattan', seg=34)
    for i in range(6):                                                              # ribs that run round the mat
        r = 0.07 + i * 0.058
        k.lathe([(r - 0.012, 0.753), (r, 0.768), (r + 0.012, 0.753)], 'bamboo', seg=30, close=False)
    for (x, z, r, sd) in ((-0.1, 0.05, 0.11, 4), (0.15, -0.1, 0.085, 6)):
        k.lathe([(r, 0.762), (r * 0.85, 0.79), (r * 0.5, 0.82), (0, 0.83)], 'tea_leaf', x=x, z=z, seg=14, close=False)
        leaves(k, x, 0.775, z, r * 1.15, 60, 'tea_leaf', sd, 0.04, 0.055)
    k.lathe([(0.0, 0.74), (0.1, 0.74), (0.13, 0.81), (0.125, 0.812), (0.09, 0.752), (0, 0.75)], 'rattan', x=0.47, z=-0.27, seg=20)
    leaves(k, 0.47, 0.76, -0.27, 0.09, 26, 'tea_dry', 9, 0.035, 0.03)
    k.col(-0.62, 0, -0.44, 0.62, 0.76, 0.44, False)


@item('tea_basket')
def tea_basket(k, x=0.0, z=0.0, h=0.44, r=0.24, leaf='tea_leaf', seed=3):
    """Tall picking basket with a shoulder strap, half full."""
    k.lathe([(0, 0), (r * 0.72, 0), (r * 0.76, 0.012), (r * 0.98, h * 0.7), (r * 0.88, h - 0.02), (r * 0.93, h), (r * 0.86, h + 0.004), (r * 0.8, h - 0.03), (r * 0.9, h * 0.68), (0, h * 0.62)], 'rattan', x=x, z=z, seg=26)
    for y, q in ((0.02, 0.78), (h * 0.7, 1.0), (h - 0.012, 0.93)):
        k.lathe([(r * q, y - 0.012), (r * q + 0.012, y), (r * q, y + 0.012)], 'bamboo', x=x, z=z, seg=26, close=False)
    if leaf:
        k.lathe([(r * 0.87, h * 0.72), (r * 0.5, h * 0.8), (0, h * 0.83)], leaf, x=x, z=z, seg=18, close=False)
        leaves(k, x, h * 0.74, z, r * 0.8, 70, leaf, seed, 0.055, 0.06)
    k.tube([(x + r * 0.9, h - 0.05, z), (x + r * 1.25, h * 0.75, z + 0.06), (x + r * 1.3, h * 0.35, z + 0.05), (x + r * 0.95, 0.08, z)], 0.012, 'rope', seg=6)
    k.col(x - r, 0, z - r, x + r, h, z + r)


variant('tea_basket_b', 'tea_basket', h=0.36, r=0.28, seed=8)
variant('tea_basket_dry', 'tea_basket', h=0.3, r=0.3, leaf='tea_dry', seed=12)


@item('tea_hats')
def tea_hats(k):
    """Three pickers' hats of bamboo and a bundle of string on pegs in a rail (back on z = 0)."""
    k.box(-0.8, -0.04, 0, 0.8, 0.04, 0.025, W, r=0.004, seg=1)
    for i, x in enumerate((-0.52, 0.0, 0.52)):
        k.cyl(x, 0, 0.02, 0.013, 0.09, W, axis='z', seg=8)
        if i < 2:
            with k.push(x, -0.12, 0.05, pitch=80):
                prof = [(0.27, 0.0), (0.22, 0.03), (0.13, 0.075), (0.05, 0.12), (0, 0.128)]
                k.lathe(prof, 'rattan', seg=28, close=False)
                k.lathe([(a * 0.985, b - 0.006) for a, b in prof][::-1], 'rattan', seg=28, close=False)
                k.lathe([(0.262, -0.006), (0.275, 0.0), (0.262, 0.008)], 'bamboo', seg=28, close=False)
        else:
            k.lathe([(0.075, -0.012), (0.09, 0), (0.075, 0.012), (0.06, 0)], 'rope', x=x, y=-0.09, z=0.05, seg=18, close=False)
            k.tube([(x - 0.05, -0.02, 0.06), (x - 0.06, -0.3, 0.05), (x, -0.42, 0.05), (x + 0.06, -0.3, 0.05), (x + 0.05, -0.02, 0.06)], 0.008, 'rope', seg=6)


HANGING.add('tea_hats')


# ================================================================ tables and seats
def turned_leg(k, x, z, h, r=0.03):
    k.lathe([(r * 0.8, 0), (r * 1.1, 0.03), (r * 0.8, 0.06), (r, h * 0.5), (r * 1.15, h - 0.12), (r * 0.9, h - 0.08), (r * 1.1, h - 0.03), (r * 1.1, h)], W, x=x, z=z, seg=12)


@item('drum_stool')
def drum_stool(k, mat='celadon', seat=None, say='坐下'):
    """Drum-shaped stool with studs round both rims and a pierced coin on each side."""
    k.lathe([(0, 0), (0.135, 0), (0.15, 0.015), (0.178, 0.12), (0.19, 0.215), (0.178, 0.31), (0.152, 0.415), (0.135, 0.43), (0, 0.434)], mat, seg=30)
    for y in (0.05, 0.38):
        for (x, z) in ring(20, 0.167):
            k.ball(x, y, z, 0.0085, mat, seg=6)
    for i in range(4):
        with k.push(0, 0.215, 0, yaw=45 + i * 90):
            for a, b in zip(ring(12, 0.045), ring(12, 0.045)[1:] + ring(12, 0.045)[:1]):
                k.tube([(a[0], a[1], 0.188), (b[0], b[1], 0.188)], 0.007, mat, seg=5, cap=False)
            k.cyl(0, 0, 0.183, 0.034, 0.006, 'black', axis='z', seg=12)
    if seat:
        k.lathe([(0, 0.43), (0.13, 0.43), (0.148, 0.445), (0.145, 0.465), (0.11, 0.478), (0, 0.48)], seat, seg=26)
    k.seat('chair', 0, 0.48 if seat else 0.434, 0.13, 0, say)
    k.col(-0.17, 0, -0.17, 0.17, 0.44, 0.17)


variant('drum_stool_wood', 'drum_stool', mat=W, seat='indigo')
variant('host_stool', 'drum_stool', mat=W, seat='indigo', say='坐到茶台前')
variant('zither_stool', 'drum_stool', mat=W, seat='indigo', say='坐到古琴前')
variant('drum_stool_stone', 'drum_stool', mat=S)


def fret(k, x0, x1, y0, y1, z, t=0.016):
    """Open apron of bent bars under a table top."""
    k.box(x0, y1 - t, z - t / 2, x1, y1, z + t / 2, W)
    n = max(2, round((x1 - x0) / 0.13))
    for i in range(n):
        a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
        k.box(a, y0, z - t / 2, a + t, y1, z + t / 2, W)
        if i % 2 == 0:
            k.box(a, y0, z - t / 2, b + t, y0 + t, z + t / 2, W)
        else:
            k.box(a, (y0 + y1) / 2, z - t / 2, b, (y0 + y1) / 2 + t, z + t / 2, W)
    k.box(x1 - t, y0, z - t / 2, x1, y1, z + t / 2, W)


@item('tea_brew_table')
def tea_brew_table(k, w=1.9, d=0.78):
    """The table where tea is brewed. The host sits behind it (-z) and looks over it at the guests (+z).
    The middle stays free for what the game puts there: tray, kettle, lidded bowl, pitcher and cups."""
    h = 0.7
    k.box(-w / 2, h - 0.05, -d / 2, w / 2, h, d / 2, W, r=0.012)
    k.box(-w / 2 + 0.06, h - 0.1, -d / 2 + 0.05, w / 2 - 0.06, h - 0.05, d / 2 - 0.05, W, r=0.006, seg=1)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (w / 2 - 0.12), sz * (d / 2 - 0.09)
            k.box(x - 0.034, 0.02, z - 0.034, x + 0.034, h - 0.1, z + 0.034, W, r=0.012)
            k.box(x - 0.04, 0, z - 0.04, x + 0.04, 0.05, z + 0.04, W, r=0.01)
            for (a, b) in ((0, 1), (1, 0)):                                         # small carved braces under the apron
                k.strip([[(x - sx * q * a, h - 0.1 - e, z - sz * q * b) for q, e in ((0.03, 0.0), (0.2, 0.0))], [(x - sx * q * a, h - 0.1 - e, z - sz * q * b) for q, e in ((0.03, 0.12), (0.2, 0.015))]], W, flat=True)
                k.strip([[(x - sx * q * a, h - 0.1 - e, z - sz * q * b) for q, e in ((0.03, 0.12), (0.2, 0.015))], [(x - sx * q * a, h - 0.1 - e, z - sz * q * b) for q, e in ((0.03, 0.0), (0.2, 0.0))]], W, flat=True)
        k.box(sx * (w / 2 - 0.12) - 0.018, 0.1, -d / 2 + 0.1, sx * (w / 2 - 0.12) + 0.018, 0.15, d / 2 - 0.1, W)
    fret(k, -w / 2 + 0.16, w / 2 - 0.16, h - 0.24, h - 0.1, d / 2 - 0.09)
    k.box(-0.32, h, -0.2, 0.3, h + 0.012, 0.17, 'bamboo', r=0.004, seg=1)            # tray of slats
    for i in range(12):
        x = -0.3 + i * 0.05
        k.box(x, h + 0.012, -0.185, x + 0.04, h + 0.026, 0.155, B, r=0.003, seg=1)
    k.box(-0.33, h, -0.21, 0.31, h + 0.034, -0.19, W, r=0.004, seg=1); k.box(-0.33, h, 0.16, 0.31, h + 0.034, 0.18, W, r=0.004, seg=1)
    k.box(-0.335, h, -0.21, -0.315, h + 0.034, 0.18, W, r=0.004, seg=1); k.box(0.295, h, -0.21, 0.315, h + 0.034, 0.18, W, r=0.004, seg=1)
    # brazier for the kettle on the host's right (seen from behind the table: -x)
    x, z = -0.56, -0.04
    k.lathe([(0.075, h), (0.1, h + 0.012), (0.108, h + 0.06), (0.1, h + 0.11), (0.105, h + 0.125), (0.088, h + 0.125), (0.082, h + 0.07), (0, h + 0.06)], 'zisha', x=x, z=z, seg=24)
    k.box(x - 0.035, h + 0.03, z + 0.098, x + 0.035, h + 0.075, z + 0.11, 'black')
    k.lathe([(0.078, h + 0.07), (0.04, h + 0.082), (0, h + 0.08)], 'ember', x=x, z=z, seg=14, close=False)
    for (px, pz) in ring(3, 0.094, x, z, 0.5):
        k.box(px - 0.01, h + 0.12, pz - 0.01, px + 0.01, h + 0.137, pz + 0.01, 'zisha')
    # tea jar, scoop in a holder, folded cloth, a sprig in a small vase
    k.lathe([(0, h), (0.045, h), (0.06, h + 0.03), (0.06, h + 0.09), (0.042, h + 0.115), (0.04, h + 0.12), (0.05, h + 0.122), (0.05, h + 0.145), (0.02, h + 0.152), (0.012, h + 0.165), (0, h + 0.168)], 'celadon', x=0.52, z=-0.17, seg=24)
    k.lathe([(0, h), (0.026, h), (0.032, h + 0.05), (0.028, h + 0.1), (0.022, h + 0.1), (0.024, h + 0.04), (0, h + 0.03)], 'bamboo', x=0.68, z=-0.2, seg=14)
    for i, a in enumerate((-9, 4, 12)):
        with k.push(0.68, h + 0.04, -0.2, roll=a, pitch=(i - 1) * 7):
            k.box(-0.006, 0, -0.002, 0.006, 0.17, 0.002, 'bamboo', r=0.001, seg=1)
    with k.push(0.46, h, 0.1, yaw=8):
        k.box(-0.09, 0, -0.05, 0.09, 0.012, 0.05, 'indigo', r=0.005); k.box(-0.085, 0.011, -0.046, 0.085, 0.022, 0.046, 'indigo', r=0.005)
    k.lathe([(0, h), (0.03, h), (0.045, h + 0.03), (0.03, h + 0.08), (0.013, h + 0.11), (0.018, h + 0.125), (0.01, h + 0.12), (0, h + 0.1)], 'zisha', x=0.8, z=0.18, seg=20)
    twig(k, 0.8, h + 0.11, 0.18, 0.3, 5)
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2, False)


def twig(k, x, y, z, L, seed, mat='petal_white', leaf='leaf'):
    """Flowering branch: a bent stem, side shoots, small five-petalled flowers and a few leaves."""
    rnd = random.Random(seed)
    p = [(x, y, z)]
    a, lean = rnd.uniform(0, 6.28), 0.35
    for i in range(5):
        a += rnd.uniform(-0.5, 0.5)
        lean += 0.09
        q = p[-1]
        p.append((q[0] + math.cos(a) * L * 0.2 * lean, q[1] + L * 0.2 * (1.15 - lean * 0.5), q[2] + math.sin(a) * L * 0.2 * lean))
    k.tube(p, 0.0045, W, seg=5, r_end=0.0018)
    spots = []
    for i in (1, 2, 3, 4):
        b = rnd.uniform(0, 6.28)
        q = p[i]
        e = (q[0] + math.cos(b) * L * 0.2, q[1] + L * 0.13, q[2] + math.sin(b) * L * 0.2)
        k.tube([q, e], 0.0025, W, seg=4, r_end=0.0012)
        spots += [e, tuple((q[m] + e[m]) / 2 for m in range(3))]
    spots.append(p[-1])
    for i, (sx, sy, sz) in enumerate(spots):
        if i % 3 == 2:
            blade(k, (sx, sy, sz), rnd.uniform(0, 6.28), rnd.uniform(0.0, 0.6), L * 0.13, L * 0.05, leaf)
            continue
        r = L * rnd.uniform(0.042, 0.058)
        tilt, yaw = rnd.uniform(20, 80), rnd.uniform(0, 360)
        with k.push(sx, sy, sz, yaw=yaw, pitch=tilt):
            for m in range(5):
                c = m * 1.2566
                k.strip([[(math.cos(c + o) * r * q, h, math.sin(c + o) * r * q) for o in (-0.42 * w, 0.42 * w)] for q, h, w in ((0.1, 0.0, 0.3), (0.65, r * 0.18, 1.25), (1.0, r * 0.34, 0.55))], mat)
            k.ball(0, r * 0.12, 0, r * 0.17, 'lemon', seg=6)


def blade(k, p, yaw, pitch, L, w, mat, sag=0.0):
    """Pointed leaf that grows from `p`."""
    c, s, cp, sp = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch)
    def P(q, d, u):
        a = q * cp - u * sp
        return (p[0] + c * a - s * d, p[1] + q * sp + u * cp - sag * q * q / max(L, 1e-6), p[2] + s * a + c * d)
    k.strip([[P(0, 0, 0), P(0, 0, 0), P(0, 0, 0)], [P(L * 0.35, -w / 2, w * 0.18), P(L * 0.35, 0, 0), P(L * 0.35, w / 2, w * 0.18)], [P(L * 0.7, -w * 0.36, w * 0.1), P(L * 0.7, 0, 0), P(L * 0.7, w * 0.36, w * 0.1)], [P(L, 0, 0), P(L, 0, 0), P(L, 0, 0)]], mat)


@item('hill_table')
def square_table(k, s=0.9):
    """Table for eight: thick top with a frame, open apron, a pot and four cups on a tray, a plate of seeds."""
    h = 0.76
    k.box(-s / 2, h - 0.045, -s / 2, s / 2, h, s / 2, W, r=0.012)
    k.box(-s / 2 + 0.07, h, -s / 2 + 0.07, s / 2 - 0.07, h + 0.002, s / 2 - 0.07, B)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (s / 2 - 0.05), sz * (s / 2 - 0.05)
            k.box(x - 0.032, 0, z - 0.032, x + 0.032, h - 0.045, z + 0.032, W, r=0.012)
    for a in range(4):
        with k.push(yaw=a * 90):
            fret(k, -s / 2 + 0.08, s / 2 - 0.08, h - 0.2, h - 0.06, s / 2 - 0.05)
            k.box(-s / 2 + 0.05, 0.12, s / 2 - 0.065, s / 2 - 0.05, 0.155, s / 2 - 0.035, W)
    k.lathe([(0, h), (0.17, h), (0.18, h + 0.012), (0.175, h + 0.022), (0.165, h + 0.012), (0, h + 0.01)], W, seg=28)
    teapot(k, -0.03, h + 0.012, 0.02, 0.07)
    for i, (x, z) in enumerate(((0.1, 0.07), (0.11, -0.05), (0.02, -0.12), (-0.24, 0.27))):
        cup(k, x, h + (0.012 if i < 3 else 0.002), z)
    k.lathe([(0, h + 0.002), (0.06, h + 0.002), (0.095, h + 0.022), (0.09, h + 0.022), (0.055, h + 0.008), (0, h + 0.007)], 'celadon', x=0.26, z=0.26, seg=22)
    leaves(k, 0.26, h + 0.008, 0.26, 0.06, 26, 'food_bread', 4, 0.026, 0.02)
    k.col(-s / 2, 0, -s / 2, s / 2, h, s / 2, False)


def cup(k, x, y, z, r=0.03, mat='celadon', tea=True):
    k.lathe([(0, y), (r * 0.5, y), (r * 0.5, y + r * 0.18), (r * 0.82, y + r * 0.7), (r, y + r * 1.35), (r * 0.93, y + r * 1.35), (r * 0.74, y + r * 0.72), (0, y + r * 0.36)], mat, x=x, z=z, seg=16)
    if tea:
        k.lathe([(r * 0.86, y + r * 1.08), (0, y + r * 1.08)], 'food_bread', x=x, z=z, seg=12, close=False)


def teapot(k, x, y, z, r, mat='zisha'):
    k.lathe([(0, y), (r * 0.6, y), (r * 0.66, y + r * 0.08), (r * 0.98, y + r * 0.45), (r, y + r * 0.75), (r * 0.82, y + r * 1.08), (r * 0.6, y + r * 1.2), (r * 0.62, y + r * 1.25), (r * 0.3, y + r * 1.38), (r * 0.1, y + r * 1.42), (r * 0.17, y + r * 1.54), (r * 0.1, y + r * 1.66), (0, y + r * 1.67)], mat, x=x, z=z, seg=26)
    k.tube([(x + r * 0.9, y + r * 0.5, z), (x + r * 1.25, y + r * 0.7, z), (x + r * 1.45, y + r * 1.05, z), (x + r * 1.62, y + r * 1.22, z)], r * 0.15, mat, seg=9, r_end=r * 0.09)
    k.tube([(x - r * 0.8, y + r * 1.05, z), (x - r * 1.25, y + r * 1.18, z), (x - r * 1.5, y + r * 0.85, z), (x - r * 1.3, y + r * 0.48, z), (x - r * 0.93, y + r * 0.42, z)], r * 0.085, mat, seg=8)


@item('long_bench')
def long_bench(k, w=1.0):
    k.box(-w / 2, 0.41, -0.11, w / 2, 0.455, 0.11, W, r=0.01)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.tube([(sx * (w / 2 - 0.12), 0.42, sz * 0.06), (sx * (w / 2 - 0.05), 0, sz * 0.12)], 0.02, W, seg=4)
        k.box(sx * (w / 2 - 0.09) - 0.012, 0.18, -0.09, sx * (w / 2 - 0.09) + 0.012, 0.21, 0.09, W)
    k.box(-w / 2 + 0.1, 0.3, -0.012, w / 2 - 0.1, 0.34, 0.012, W)
    for x in (-w / 4, w / 4):
        k.seat('chair', x, 0.455, 0.1, 0, '坐在条凳上')
    k.col(-w / 2, 0, -0.12, w / 2, 0.46, 0.12)


@item('cushion_table')
def cushion_table(k):
    """Low table with cushions on a straw mat, a pot and cups on it."""
    k.box(-1.15, 0, -0.95, 1.15, 0.03, 0.95, 'bamboo', r=0.008, seg=1)
    for s in (-1, 1):
        k.box(-1.15, 0.001, s * 0.95 - (0.07 if s > 0 else 0), 1.15, 0.034, s * 0.95 + (0.07 if s < 0 else 0), 'indigo', r=0.008, seg=1)
    h = 0.36
    k.box(-0.52, h - 0.04, -0.34, 0.52, h, 0.34, W, r=0.01)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * 0.45, sz * 0.27
            k.strip([[(x + a * 0.034, h - 0.04, z + b * 0.034) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))][::-1], [(x + sx * 0.02 + a * 0.026, 0.14, z + sz * 0.02 + b * 0.026) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))][::-1],
                     [(x - sx * 0.01 + a * 0.032, 0.03, z - sz * 0.01 + b * 0.032) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))][::-1]][::-1], W, flat=True)
    k.box(-0.44, h - 0.09, 0.26, 0.44, h - 0.04, 0.28, W); k.box(-0.44, h - 0.09, -0.28, 0.44, h - 0.04, -0.26, W)
    k.box(-0.22, h, -0.13, 0.2, h + 0.018, 0.13, B, r=0.006, seg=1)
    teapot(k, -0.08, h + 0.018, 0, 0.055)
    for (x, z) in ((0.08, 0.06), (0.1, -0.05), (0.3, 0.2), (-0.32, -0.2)):
        cup(k, x, h + (0.018 if abs(x) < 0.2 else 0), z, 0.026)
    k.lathe([(0, h), (0.03, h), (0.05, h + 0.02), (0.046, h + 0.02), (0.02, h + 0.006), (0, h + 0.006)], 'zisha', x=-0.34, z=0.2, seg=16)
    for (x, z, a, m) in ((-0.42, 0.68, 180, 'indigo'), (0.42, 0.68, 180, 'linen'), (-0.42, -0.68, 0, 'linen'), (0.42, -0.68, 0, 'indigo')):
        with k.push(x, 0.03, z, yaw=a):
            k.lathe([(0, 0), (0.2, 0), (0.235, 0.03), (0.24, 0.06), (0.215, 0.095), (0.12, 0.108), (0, 0.1)], m, seg=26)
            k.ball(0, 0.1, 0, 0.012, m, seg=8, sy=0.6)
            k.seat('chair', 0, 0.105, 0.2, 0, '盘腿坐下')
    k.col(-0.52, 0, -0.34, 0.52, h, 0.34)


@item('zither_table')
def zither_table(k):
    """A seven-stringed zither on its long narrow table; one sits behind it (-z)."""
    h = 0.66
    k.box(-0.68, h - 0.035, -0.18, 0.68, h, 0.18, W, r=0.008)
    for s in (-1, 1):
        k.box(s * 0.6 - 0.02, 0, -0.16, s * 0.6 + 0.02, h - 0.035, 0.16, W, r=0.006, seg=1)
        k.box(s * 0.6 - 0.035, 0, -0.18, s * 0.6 + 0.035, 0.04, 0.18, W, r=0.006, seg=1)
        for (y0, y1, z) in ((0.2, 0.46, 0.05),):
            k.box(s * 0.6 - 0.022, y0, -z, s * 0.6 + 0.022, y1, z, 'black')
    y = h + 0.03
    n = 18
    def half(u):                                                                    # outline of the instrument, head at the player's right
        w = 0.098 - 0.028 * u
        for c, d in ((0.24, 0.013), (0.8, 0.012)):
            w -= d * math.exp(-((u - c) / 0.035) ** 2)
        return w * (1 if u < 0.97 else 0.86)
    rows_t, rows_b = [], []
    for i in range(n + 1):
        u = i / n
        x, w = 1.2 * u - 0.6, half(u)
        rows_t.append([(x, y, -w), (x, y + 0.03, -w * 0.96), (x, y + 0.048, -w * 0.5), (x, y + 0.052, 0), (x, y + 0.048, w * 0.5), (x, y + 0.03, w * 0.96), (x, y, w)])
        rows_b.append([(x, y, w), (x, y - 0.002, 0), (x, y, -w)])
    k.strip(rows_t, 'lacquer')
    k.strip(rows_b, 'lacquer')
    for r in (rows_t[0], rows_t[-1]):
        k.quad(r[0], r[2], r[4], r[6], 'lacquer'); k.quad(r[6], r[4], r[2], r[0], 'lacquer')
    k.box(-0.515, y + 0.045, -0.085, -0.5, y + 0.064, 0.085, W, r=0.003, seg=1)
    k.box(0.585, y + 0.03, -0.055, 0.6, y + 0.056, 0.055, W, r=0.003, seg=1)
    for i in range(7):
        z = -0.063 + i * 0.021
        k.tube([(-0.507, y + 0.066, z), (0.592, y + 0.057, z * 0.72)], 0.0011, 'linen_white', seg=4)
    for i, u in enumerate((0.125, 0.167, 0.2, 0.25, 0.333, 0.4, 0.5, 0.6, 0.667, 0.75, 0.8, 0.833, 0.875)):        # the thirteen studs
        x = 1.099 * u - 0.507
        k.cyl(x, y + 0.036, 0.084 - 0.02 * u, 0.0045 if i != 6 else 0.0065, 0.004, 'ceramic', seg=8)
    for x in (-0.38, 0.3):
        k.box(x - 0.02, h, -0.05, x + 0.02, y, 0.05, 'indigo', r=0.006, seg=1)
    k.tube([(-0.5, y - 0.005, 0.08), (-0.5, h - 0.02, 0.185), (-0.5, h - 0.12, 0.19)], 0.004, 'tassel_red', seg=5)
    k.lathe([(0.004, 0), (0.014, 0.02), (0.012, 0.09), (0.004, 0.095)], 'tassel_red', x=-0.5, y=h - 0.21, z=0.19, seg=8)
    k.col(-0.68, 0, -0.18, 0.68, h, 0.18)


# ================================================================ cabinet, counter, things on the wall
def jar(k, x, y, z, r, h, mat, lid=W):
    k.lathe([(0, y), (r * 0.72, y), (r * 0.8, y + h * 0.05), (r, y + h * 0.45), (r * 0.92, y + h * 0.72), (r * 0.6, y + h * 0.84), (r * 0.62, y + h * 0.88), (0, y + h * 0.88)], mat, x=x, z=z, seg=18)
    k.lathe([(r * 0.68, y + h * 0.87), (r * 0.7, y + h * 0.93), (r * 0.4, y + h * 0.97), (r * 0.14, y + h * 0.98), (r * 0.16, y + h * 1.03), (0, y + h * 1.05)], lid, x=x, z=z, seg=16, close=False)


def tin(k, x, y, z, r, h, mat):
    k.lathe([(0, y), (r, y), (r, y + h * 0.78), (r * 1.03, y + h * 0.785), (r * 1.03, y + h * 0.97), (r * 0.96, y + h), (0, y + h)], mat, x=x, z=z, seg=18)
    k.box(x - r * 0.6, y + h * 0.22, z + r * 0.86, x + r * 0.6, y + h * 0.62, z + r * 1.02, 'paper')


@item('tea_cabinet')
def tea_cabinet(k, w=3.4):
    """Wall of small drawers with brass rings, shelves of tea jars above (back on z = 0)."""
    d, h = 0.42, 2.42
    k.box(-w / 2, 0, 0, w / 2, 0.08, d - 0.02, W)
    k.box(-w / 2, 0.08, 0, w / 2, 1.0, d - 0.03, W)
    k.box(-w / 2 - 0.03, 1.0, 0, w / 2 + 0.03, 1.045, d + 0.03, W, r=0.008)
    n, m = round((w - 0.08) / 0.24), 4
    for i in range(n):
        for j in range(m):
            x0, x1 = -w / 2 + 0.04 + (w - 0.08) * i / n + 0.008, -w / 2 + 0.04 + (w - 0.08) * (i + 1) / n - 0.008
            y0, y1 = 0.11 + 0.87 * j / m + 0.008, 0.11 + 0.87 * (j + 1) / m - 0.008
            k.box(x0, y0, d - 0.04, x1, y1, d - 0.012, B, r=0.005, seg=1)
            x, y = (x0 + x1) / 2, (y0 + y1) / 2
            k.box(x - 0.036, y + 0.02, d - 0.012, x + 0.036, y + 0.07, d - 0.009, 'paper')
            k.cyl(x, y - 0.012, d - 0.012, 0.012, 0.006, 'brass', axis='z', seg=10)
            k.tube([(x + math.cos(a) * 0.02, y - 0.03 + math.sin(a) * 0.02, d - 0.002) for a in (q * math.pi / 5 for q in range(11))], 0.0028, 'brass', seg=4, cap=False)
    k.box(-w / 2, 1.045, 0, w / 2, h, 0.02, B)                                       # upper shelves
    for x in (-w / 2, -w / 6, w / 6, w / 2):
        k.box(x - 0.018, 1.045, 0.02, x + 0.018, h, 0.3, W)
    k.box(-w / 2 - 0.05, h, 0, w / 2 + 0.05, h + 0.07, 0.36, W, r=0.01)
    rnd = random.Random(6)
    for b in range(3):
        a0, a1 = -w / 2 + w / 3 * b + 0.018, -w / 2 + w / 3 * (b + 1) - 0.018
        ys = (1.045, 1.5, 1.96) if b != 1 else (1.045, 1.62, 1.96)
        for j, y in enumerate(ys):
            if j:
                k.box(a0, y - 0.022, 0.02, a1, y, 0.29, W)
            room = ((ys + (h,))[j + 1] - y) - 0.06
            x = a0 + 0.1
            while x < a1 - 0.07:
                r = rnd.uniform(0.055, 0.085)
                if x + r > a1 - 0.01:
                    break
                hh = min(room, r * rnd.uniform(2.2, 3.2))
                kind = rnd.randrange(5)
                if kind < 2:
                    jar(k, x + r * 0.3, y, 0.16, r, hh, ('celadon', 'zisha')[kind])
                elif kind < 4:
                    tin(k, x + r * 0.3, y, 0.16, r * 0.8, hh, ('tea_iron', 'brass')[kind - 2])
                else:                                                               # a pressed cake of tea on a stand
                    k.cyl(x + r * 0.3, y + 0.10, 0.1, 0.09, 0.02, 'paper', axis='z', seg=22)
                    k.box(x + r * 0.3 - 0.05, y, 0.08, x + r * 0.3 + 0.05, y + 0.02, 0.18, W)
                    r = 0.095
                x += 2 * r + rnd.uniform(0.02, 0.05)
    k.col(-w / 2, 0, 0, w / 2, h, d, True)


@item('hill_counter')
def tea_counter(k, w=2.1):
    """Counter with a steelyard, a bowl of leaves, paper packets and tins; guests stand in front (+z)."""
    h = 0.96
    k.box(-w / 2, 0, -0.24, w / 2, h - 0.05, 0.24, W)
    k.box(-w / 2 - 0.05, h - 0.05, -0.31, w / 2 + 0.05, h, 0.31, W, r=0.012)
    n = 4
    for i in range(n):
        x0, x1 = -w / 2 + 0.05 + (w - 0.1) * i / n, -w / 2 + 0.05 + (w - 0.1) * (i + 1) / n
        k.box(x0 + 0.02, 0.12, 0.24, x1 - 0.02, h - 0.12, 0.252, B, r=0.004, seg=1)
        for (a, b, c, e) in ((x0, 0.06, x1, 0.11), (x0, h - 0.13, x1, h - 0.08), (x0, 0.11, x0 + 0.045, h - 0.13), (x1 - 0.045, 0.11, x1, h - 0.13)):
            k.box(a, b, 0.24, c, e, 0.268, W, r=0.003, seg=1)
    k.lathe([(0, h), (0.07, h), (0.075, h + 0.012), (0.15, h + 0.075), (0.143, h + 0.078), (0.06, h + 0.02), (0, h + 0.018)], 'celadon', x=0.1, z=0.05, seg=26)
    leaves(k, 0.1, h + 0.035, 0.05, 0.11, 70, 'tea_dry', 2, 0.03, 0.05)
    for i in range(6):                                                              # wrapped packets tied with string
        x, y = -0.74 + (i % 3) * 0.115, h + (i // 3) * 0.05
        k.box(x - 0.05, y, -0.1, x + 0.05, y + 0.046, 0.0, 'paper', r=0.006, seg=1)
        k.box(x - 0.051, y + 0.02, -0.101, x + 0.051, y + 0.024, 0.001, 'tassel_red')
    with k.push(0.62, h, -0.02):                                                    # scales
        k.lathe([(0, 0), (0.07, 0), (0.075, 0.012), (0.02, 0.025), (0.009, 0.04), (0.008, 0.36), (0.014, 0.37), (0, 0.385)], 'brass', seg=18)
        k.tube([(-0.17, 0.33, 0), (0, 0.35, 0), (0.17, 0.37, 0)], 0.006, 'brass', seg=6)
        for (x, y) in ((-0.17, 0.33), (0.17, 0.37)):
            for (px, pz) in ring(3, 0.055):
                k.tube([(x, y, 0), (x + px, y - 0.2, pz)], 0.0016, 'brass', seg=3)
            k.lathe([(0, -0.212), (0.03, -0.21), (0.062, -0.198), (0.06, -0.196), (0.03, -0.206), (0, -0.208)], 'brass', x=x, y=y, seg=18)
    tin(k, -0.25, h, -0.12, 0.05, 0.14, 'tea_iron'); tin(k, -0.36, h, -0.1, 0.045, 0.11, 'brass')
    k.col(-w / 2, 0, -0.26, w / 2, h, 0.26, False)


@item('tea_sign')
def tea_sign(k, w=2.3, mat='sign_tea'):
    """Name board under the eaves, leaning forward (origin at the middle of its back)."""
    h = w * 300 / 1024
    with k.push(pitch=9):
        k.box(-w / 2 - 0.05, -h / 2 - 0.05, 0, w / 2 + 0.05, h / 2 + 0.05, 0.05, W, r=0.012)
        for (a, b, c, d) in ((-w / 2 - 0.09, h / 2 + 0.01, w / 2 + 0.09, h / 2 + 0.08), (-w / 2 - 0.09, -h / 2 - 0.08, w / 2 + 0.09, -h / 2 - 0.01), (-w / 2 - 0.08, -h / 2, -w / 2 - 0.01, h / 2), (w / 2 + 0.01, -h / 2, w / 2 + 0.08, h / 2)):
            k.box(a, b, 0.0, c, d, 0.085, W, r=0.012)
        k.quad((-w / 2, -h / 2, 0.056), (w / 2, -h / 2, 0.056), (w / 2, h / 2, 0.056), (-w / 2, h / 2, 0.056), mat, uv=[(0, 0), (1, 0), (1, 1), (0, 1)])


variant('tea_sign_small', 'tea_sign', w=1.42)


@item('tea_couplet_r', side=1)
def tea_couplet(k, side=1, h=1.9):
    """One board of the pair on the columns of the entrance (back on z = 0, middle at the origin)."""
    w = h * 256 / 1280
    k.strip([[(x, y, 0.035 - (x / w) ** 2 * 0.12) for x in (-w / 2, -w / 4, 0, w / 4, w / 2)] for y in (-h / 2, h / 2)][::-1], W)
    u = [0.5, 0.625, 0.75, 0.875, 1.0] if side > 0 else [0.0, 0.125, 0.25, 0.375, 0.5]
    xs = (-w / 2, -w / 4, 0, w / 4, w / 2)
    for i in range(4):
        P = lambda x, y, q=0.004: (x, y, 0.035 - (x / w) ** 2 * 0.12 + q)               # noqa: E731
        k.quad(P(xs[i], -h / 2), P(xs[i + 1], -h / 2), P(xs[i + 1], h / 2), P(xs[i], h / 2), 'couplet_tea', uv=[(u[i], 0), (u[i + 1], 0), (u[i + 1], 1), (u[i], 1)], flat=False)
    for y in (-h / 2, h / 2):
        k.strip([[(x, y, 0.039 - (x / w) ** 2 * 0.12) for x in xs], [(x, y, -0.01) for x in xs]][::(-1 if y > 0 else 1)], W, flat=True)
    k.cyl(0, h / 2, 0.02, 0.012, 0.03, 'brass', seg=8)


variant('tea_couplet_l', 'tea_couplet_r', side=-1)


@item('tea_scroll')
def tea_scroll(k, w=1.0, h=2.0, mat='scroll_hills', pad=0.12):
    """Painting mounted as a hanging scroll (back on z = 0, origin at the middle of the picture)."""
    P = lambda x, y: (x, y, 0.012 + 0.01 * math.sin((y / h + 0.5) * 3.1))                                   # noqa: E731
    ys = [-h / 2 + h * i / 8 for i in range(9)]
    for a, b in zip(ys, ys[1:]):
        k.quad(P(-w / 2, a), P(w / 2, a), P(w / 2, b), P(-w / 2, b), mat, uv=[(0, a / h + 0.5), (1, a / h + 0.5), (1, b / h + 0.5), (0, b / h + 0.5)], flat=False)
    X, Y0, Y1 = w / 2 + pad, -h / 2 - pad * 2.2, h / 2 + pad * 2.8
    for (a, b, c, d) in ((-X, Y0, X, -h / 2), (-X, h / 2, X, Y1), (-X, -h / 2, -w / 2, h / 2), (w / 2, -h / 2, X, h / 2)):
        k.box(a, b, 0.004, c, d, 0.011, 'indigo')
    for (y, r) in ((Y0, 0.024), (Y1, 0.014)):
        k.cyl(-X - 0.03, y, 0.018, r, 2 * X + 0.06, W, axis='x', seg=12)
    for s in (-1, 1):
        k.cyl(s * (X + 0.03) - (0.03 if s < 0 else 0), Y0, 0.018, 0.031, 0.03, 'black', axis='x', seg=12)
        k.box(s * X * 0.45 - 0.012, h / 2, 0.011, s * X * 0.45 + 0.012, Y1, 0.014, 'paper')
        k.tube([(s * X * 0.6, Y1, 0.018), (0, Y1 + 0.13, 0.012)], 0.003, 'rope', seg=4)


variant('tea_scroll_words', 'tea_scroll', w=0.62, h=1.24, mat='scroll_words', pad=0.08)
HANGING.update(('tea_sign', 'tea_sign_small', 'tea_couplet_r', 'tea_couplet_l', 'tea_scroll', 'tea_scroll_words'))


def lantern(k, drop, r, h, mat='glow', seg=20):
    """Silk lantern on a cord: round body with ribs, wooden rings, a tassel (origin where the cord is tied)."""
    k.tube([(0, 0, 0), (0, -drop, 0)], 0.005, 'tea_iron', seg=5)
    prof = [(math.cos(t) ** 0.7 * r if abs(t) < 1.5 else 0.1 * r, math.sin(t) * h / 2) for t in (-1.2 + i * 2.4 / 8 for i in range(9))]
    y = -drop - h / 2 - 0.04
    k.lathe([(a, b) for a, b in prof], mat, y=y, seg=seg, close=False)
    for i in range(12):
        c, s = math.cos(i * math.pi / 6), math.sin(i * math.pi / 6)
        k.tube([(c * a * 1.01, y + b, s * a * 1.01) for a, b in prof], 0.0035, W, seg=4, cap=False)
    a0 = prof[0][0]
    for yy in (y + prof[-1][1], y + prof[0][1]):
        k.lathe([(a0 * 0.3, -0.018), (a0 * 1.12, -0.018), (a0 * 1.12, 0.018), (a0 * 0.3, 0.018)], W, y=yy, seg=18)
    yb = y + prof[0][1] - 0.02
    k.tube([(0, yb, 0), (0, yb - 0.07, 0)], 0.003, 'tassel_red', seg=4)
    k.ball(0, yb - 0.075, 0, 0.013, 'brass', seg=8)
    k.lathe([(0.018, -0.17), (0.014, -0.05), (0.008, 0)], 'tassel_red', y=yb - 0.08, seg=10)
    k.lamp(0, y - h * 0.65, 0, power=62, radius=0.16)


@item('silk_lantern')
def silk_lantern(k, drop=0.35, r=0.2, h=0.36):
    lantern(k, drop, r, h)


variant('silk_lantern_low', 'silk_lantern', drop=0.9, r=0.24, h=0.44)
variant('silk_lantern_long', 'silk_lantern', drop=2.3, r=0.27, h=0.5)


@item('eave_lantern')
def eave_lantern(k):
    """Six-sided lantern of dark timber and paper for the gallery."""
    k.tube([(0, 0, 0), (0, -0.16, 0)], 0.005, 'tea_iron', seg=5)
    k.lathe([(0.17, -0.2), (0.12, -0.165), (0.03, -0.14), (0.0, -0.13)], W, seg=6)
    y0, y1 = -0.54, -0.2
    P, Q = ring(6, 0.128), ring(6, 0.105)
    for i in range(6):
        a, b, c, d = P[i], P[(i + 1) % 6], Q[i], Q[(i + 1) % 6]
        k.quad((d[0], y0, d[1]), (c[0], y0, c[1]), (a[0], y1, a[1]), (b[0], y1, b[1]), 'glow')
        k.tube([(a[0], y1, a[1]), (c[0], y0, c[1])], 0.0085, W, seg=4)
        for y, (p, q) in ((y1, (a, b)), (y0, (c, d))):
            k.tube([(p[0], y, p[1]), (q[0], y, q[1])], 0.009, W, seg=4)
        m = [((a[j] + b[j]) / 2 * 1.02, (c[j] + d[j]) / 2 * 1.02) for j in (0, 1)]
        k.tube([(m[0][0], y1, m[1][0]), (m[0][1], y0, m[1][1])], 0.004, W, seg=4)
        e = [(p + q) / 2 * 1.02 for p, q in zip(a, c)]
        f = [(p + q) / 2 * 1.02 for p, q in zip(b, d)]
        k.tube([(e[0], (y0 + y1) / 2, e[1]), (f[0], (y0 + y1) / 2, f[1])], 0.004, W, seg=4)
    k.lathe([(0.0, y0 - 0.02), (0.11, y0 - 0.015), (0.115, y0)], W, seg=6)
    k.lathe([(0.014, -0.13), (0.011, -0.03), (0.005, 0)], 'tassel_red', y=y0 - 0.02, seg=8)
    k.lamp(0, y0 - 0.12, 0, power=48, radius=0.13)


HANGING.update(('silk_lantern', 'silk_lantern_low', 'silk_lantern_long', 'eave_lantern'))


@item('bamboo_blind')
def bamboo_blind(k, w=2.1, h=0.75):
    """Blind of split bamboo, half rolled up (origin at the middle of its head rail)."""
    n = 26
    for i in range(n):
        y = -0.02 - (h - 0.06) * i / n
        k.box(-w / 2, y - (h - 0.06) / n * 0.8, -0.004, w / 2, y, 0.004, 'bamboo')
    for x in (-w * 0.42, -w * 0.14, w * 0.14, w * 0.42):
        k.box(x - 0.012, -h + 0.03, -0.007, x + 0.012, 0, 0.007, 'indigo')
    k.cyl(-w / 2, 0, 0, 0.016, w, 'bamboo', axis='x', seg=8)
    k.cyl(-w / 2, -h, 0.02, 0.055, w, 'bamboo', axis='x', seg=14)
    for s in (-1, 1):
        k.tube([(s * w * 0.3, 0, 0.012), (s * w * 0.3, -h - 0.06, 0.05), (s * w * 0.3, -h, -0.04)], 0.004, 'rope', seg=4)


HANGING.add('bamboo_blind')


# ================================================================ plants, court
def needle_pad(k, x, y, z, rx, rz, n, L, rnd, mat='leaf_dark'):
    """A flat cloud of a trained pine: many small tufts of needles standing on twigs, thin enough to see through at the rim."""
    for i in range(n):
        q, a = math.sqrt((i + 0.5) / n), i * 2.39996 + rnd.uniform(-0.2, 0.2)
        px, pz = x + math.cos(a) * q * rx, z + math.sin(a) * q * rz
        py = y + (1 - q * q) * min(rx, rz) * 0.22 + rnd.uniform(-0.02, 0.02) * L * 4
        if i % 3 == 0:
            k.tube([(x + (px - x) * 0.25, y - L * 0.25, z + (pz - z) * 0.25), (px, py, pz)], L * 0.035, W, seg=4, r_end=L * 0.015)
        m = 9
        for j in range(m):
            b = j * 6.283 / m + rnd.uniform(-0.3, 0.3)
            e = rnd.uniform(0.35, 1.2)
            d = (math.cos(b) * math.cos(e), math.sin(e), math.sin(b) * math.cos(e))
            s = (-math.sin(b) * L * 0.055, 0, math.cos(b) * L * 0.055)
            l = L * rnd.uniform(0.75, 1.1)
            k.strip([[(px - s[0], py, pz - s[2]), (px + s[0], py, pz + s[2])], [(px + d[0] * l, py + d[1] * l, pz + d[2] * l), (px + d[0] * l, py + d[1] * l, pz + d[2] * l)]], mat)


@item('pot_pine')
def pot_pine(k, seed=5, s=1.0):
    """Trained pine in a shallow dish: a leaning trunk with four flat clouds of needles, moss, a stone."""
    rnd = random.Random(seed)
    k.box(-0.25, 0.02, -0.16, 0.25, 0.1, 0.16, 'zisha', r=0.02)
    k.box(-0.27, 0.085, -0.18, 0.27, 0.11, 0.18, 'zisha', r=0.008)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.box(sx * 0.2 - 0.03, 0, sz * 0.11 - 0.025, sx * 0.2 + 0.03, 0.02, sz * 0.11 + 0.025, 'zisha')
    k.strip([[(-0.23 + 0.46 * i / 8, 0.108 + 0.028 * math.sin(math.pi * i / 8) * math.sin(math.pi * j / 5) + (0.006 if (i + j) % 2 else 0), -0.145 + 0.29 * j / 5) for i in range(9)] for j in range(6)][::-1], 'leaf_dark')
    k.ball(0.15, 0.13, 0.04, 0.05, S, sy=0.8, seg=8, sx=1.3)
    T = [(-0.09, 0.12, 0.0), (-0.05, 0.2, 0.01), (0.03, 0.27, 0.0), (0.05, 0.35, -0.02), (-0.03, 0.43, 0.0), (-0.05, 0.51, 0.01)]
    k.tube(T, 0.026, W, seg=8, r_end=0.009)
    for (i, e, rx, rz, n) in ((2, (0.22, 0.3, 0.05), 0.12, 0.09, 15), (3, (-0.17, 0.4, -0.03), 0.1, 0.08, 13), (4, (0.12, 0.47, -0.03), 0.09, 0.075, 11), (5, (-0.05, 0.56, 0.01), 0.1, 0.08, 14)):
        a = T[i]
        if i < 5:
            k.tube([a, tuple((a[j] + e[j]) / 2 + (0.012 if j == 1 else 0) for j in range(3)), (e[0], e[1] - 0.01, e[2])], 0.011, W, seg=6, r_end=0.005)
        needle_pad(k, *e, rx, rz, n, 0.05, rnd)
    k.col(-0.26, 0, -0.17, 0.26, 0.5, 0.17)


@item('court_pine')
def court_pine(k, seed=11):
    """Old pine at the edge of the court, leaning over it, in a low ring of stone."""
    rnd = random.Random(seed)
    n = 11
    for i in range(n):
        a0, a1 = i * 6.283 / n + 0.02, (i + 1) * 6.283 / n - 0.02
        k.strip([[(math.cos(a) * r, y, math.sin(a) * r) for r, y in ((0.98, -0.1), (0.98, 0.2), (0.95, 0.23), (0.74, 0.23), (0.71, 0.2), (0.71, 0.05))] for a in (a0, (a0 + a1) / 2, a1)], S, flat=True)
    k.lathe([(0.73, 0.15), (0.5, 0.2), (0.25, 0.24), (0, 0.25)], 'leaf_dark', seg=20, close=False)
    T = [(0.05, 0.1, 0.0), (0.0, 0.55, 0.02), (-0.16, 1.05, 0.08), (-0.14, 1.6, 0.16), (0.08, 2.1, 0.2), (0.2, 2.6, 0.14), (0.1, 3.05, 0.1), (0.12, 3.4, 0.1)]
    k.tube(T, 0.15, W, seg=12, r_end=0.03)
    for i in range(5):
        a = i * 1.2566 + 0.3
        k.tube([(math.cos(a) * 0.05, 0.42, math.sin(a) * 0.05), (math.cos(a) * 0.17, 0.26, math.sin(a) * 0.17), (math.cos(a) * 0.42, 0.2, math.sin(a) * 0.42)], 0.07, W, seg=7, r_end=0.02)
    for (i, e, rx, rz, m) in ((2, (-1.15, 1.45, 0.5), 0.62, 0.5, 40), (3, (0.95, 1.95, -0.25), 0.6, 0.5, 38), (4, (-0.75, 2.35, -0.35), 0.52, 0.44, 32), (5, (1.02, 2.8, 0.4), 0.52, 0.42, 32), (6, (-0.5, 3.15, 0.42), 0.46, 0.4, 28), (7, (0.14, 3.55, 0.08), 0.5, 0.42, 32), (4, (0.2, 2.2, 1.05), 0.5, 0.42, 30)):
        a = T[i]
        mid = tuple((a[j] + e[j]) / 2 + (0.1 if j == 1 else 0.0) for j in range(3))
        k.tube([a, mid, (e[0], e[1] - 0.04, e[2])], 0.05, W, seg=7, r_end=0.018)
        for q in range(4):
            b = q * 1.57 + rnd.uniform(-0.3, 0.3)
            k.tube([(e[0] + (mid[0] - e[0]) * 0.2, e[1] - 0.03, e[2] + (mid[2] - e[2]) * 0.2), (e[0] + math.cos(b) * rx * 0.6, e[1] + 0.02, e[2] + math.sin(b) * rz * 0.6)], 0.015, W, seg=5, r_end=0.006)
        needle_pad(k, *e, rx, rz, m, 0.2, rnd)
    k.col(-0.98, -0.1, -0.98, 0.98, 0.23, 0.98)
    k.col(-0.24, 0.2, -0.16, 0.18, 3.0, 0.24, True)


@item('lotus_jar')
def lotus_jar(k, seed=3):
    """Big glazed water jar with lotus leaves and one flower."""
    k.lathe([(0, 0), (0.3, 0), (0.33, 0.03), (0.5, 0.36), (0.53, 0.55), (0.48, 0.68), (0.5, 0.72), (0.53, 0.735), (0.52, 0.765), (0.46, 0.765), (0.45, 0.7), (0.47, 0.6), (0.44, 0.6)], 'zisha', seg=34, close=False)
    k.lathe([(0.505, 0.42), (0.518, 0.45), (0.518, 0.47), (0.51, 0.5)], 'celadon', seg=34, close=False)
    k.lathe([(0.465, 0.66), (0, 0.66)], 'water_still', seg=24, close=False)
    k.lathe([(0.45, 0.6), (0, 0.58)], 'soil', seg=16, close=False)
    rnd = random.Random(seed)
    for (x, z, y, r) in ((0.16, 0.12, 0.67, 0.13), (-0.2, 0.16, 0.672, 0.11), (-0.06, -0.24, 0.67, 0.14), (0.24, -0.12, 1.02, 0.19), (-0.18, -0.05, 1.2, 0.21), (0.02, 0.24, 0.93, 0.17)):
        up = y > 0.7
        tilt = rnd.uniform(-14, 14) if up else 0
        with k.push(x, y, z, yaw=rnd.uniform(0, 360), pitch=tilt, roll=tilt * 0.6):
            prof = [(0.012, -0.012 if up else 0.0), (r * 0.4, 0.008), (r * 0.8, 0.032 if up else 0.004), (r, 0.03 if up else 0.006)]
            rows = [[(math.cos(a) * q * (1 + 0.05 * math.sin(a * 5)), h + (0.012 * math.sin(a * 4) if up and q > r * 0.7 else 0), math.sin(a) * q * (1 + 0.05 * math.sin(a * 5))) for a in (i * 6.283 / 18 for i in range(19))] for q, h in prof]
            k.strip(rows, 'leaf')
        if up:
            k.tube([(x * 0.6, 0.62, z * 0.6), (x * 0.9, (0.62 + y) / 2, z * 0.9), (x, y - 0.008, z)], 0.007, 'leaf', seg=5)
    x, y, z = 0.05, 1.34, 0.02
    k.tube([(0.02, 0.62, 0.0), (0.05, 1.0, 0.03), (x, y, z)], 0.007, 'leaf', seg=5)
    for (n, r, h, e, o) in ((6, 0.045, 0.085, 0.35, 0.0), (7, 0.07, 0.085, 0.75, 0.4), (8, 0.095, 0.07, 1.1, 0.1)):
        for i in range(n):
            a = o + i * 6.283 / n
            c, s = math.cos(a), math.sin(a)
            w = r * 0.6
            pts = [(0.012, 0.0, 0.3), (r * 0.6, h * 0.35, 1.0), (r, h * 0.8, 0.8), (r * 0.94 + 0.01 * e, h * 1.15, 0.06)]
            k.strip([[(x + c * q - s * d * w * f, y + u, z + s * q + c * d * w * f) for d in (-0.5, 0, 0.5)] for q, u, f in pts], 'petal_pink')
    k.lathe([(0.006, 0), (0.02, 0.035), (0, 0.037)], 'lemon', x=x, y=y, z=z, seg=10)
    k.col(-0.5, 0, -0.5, 0.5, 0.76, 0.5)


@item('stone_lantern')
def stone_lantern(k):
    """Garden lantern of blue stone: foot, shaft, light box with paper panes, a curved hat."""
    k.lathe([(0.27, 0), (0.27, 0.1), (0.21, 0.16), (0.14, 0.19)], S, seg=6)
    k.lathe([(0.1, 0.18), (0.088, 0.5), (0.1, 0.84)], S, seg=12, close=False)
    k.lathe([(0.095, 0.46), (0.115, 0.5), (0.095, 0.54)], S, seg=12, close=False)
    k.lathe([(0.1, 0.83), (0.22, 0.9), (0.24, 0.93), (0.24, 0.99), (0.15, 1.0)], S, seg=6)
    P = ring(6, 0.155)
    for i in range(6):
        a, b = P[i], P[(i + 1) % 6]
        k.quad((b[0] * 0.93, 1.02, b[1] * 0.93), (a[0] * 0.93, 1.02, a[1] * 0.93), (a[0] * 0.93, 1.25, a[1] * 0.93), (b[0] * 0.93, 1.25, b[1] * 0.93), 'glow')
        k.box(a[0] - 0.02, 0.99, a[1] - 0.02, a[0] + 0.02, 1.27, a[1] + 0.02, S)
        for y in (1.0, 1.245):
            k.tube([(a[0], y, a[1]), (b[0], y, b[1])], 0.017, S, seg=4)
    k.lathe([(0.16, 1.265), (0.33, 1.25), (0.34, 1.285), (0.22, 1.35), (0.11, 1.43), (0.06, 1.5)], S, seg=6)
    k.lathe([(0.03, 1.49), (0.065, 1.53), (0.07, 1.57), (0.035, 1.62), (0, 1.66)], S, seg=12)
    k.col(-0.2, 0, -0.2, 0.2, 1.6, 0.2)
    k.lamp(0, 1.14, 0.32, power=40, radius=0.15)


@item('stone_table')
def stone_table(k):
    """Round table of stone with a chessboard cut into it and a pot of tea."""
    k.lathe([(0.24, 0), (0.25, 0.05), (0.16, 0.12), (0.13, 0.34), (0.17, 0.58), (0.26, 0.66)], S, seg=20)
    k.lathe([(0, 0.66), (0.5, 0.66), (0.52, 0.675), (0.52, 0.715), (0.505, 0.73), (0, 0.73)], S, seg=36)
    for i in range(10):
        q = -0.2 + i * 0.4 / 9
        k.box(q - 0.0025, 0.73, -0.2, q + 0.0025, 0.7315, 0.2, 'grey_tile_dark'); k.box(-0.2, 0.73, q - 0.0025, 0.2, 0.7315, q + 0.0025, 'grey_tile_dark')
    teapot(k, 0.33, 0.73, -0.17, 0.06, 'celadon')
    cup(k, 0.36, 0.73, 0.06); cup(k, -0.34, 0.73, -0.12); cup(k, 0.05, 0.73, 0.37)
    k.col(-0.42, 0, -0.42, 0.42, 0.73, 0.42)


@item('tea_banner')
def tea_banner(k):
    """Tall pole with the banner of the house, the cloth moved a little by the wind (cloth towards +x)."""
    k.lathe([(0.3, -0.3), (0.3, 0.16), (0.27, 0.2), (0.08, 0.22)], S, seg=8)
    k.lathe([(0.05, 0.2), (0.042, 2.5), (0.032, 4.75)], W, seg=12)
    k.lathe([(0.03, 4.73), (0.055, 4.79), (0.05, 4.85), (0.02, 4.9), (0, 4.98)], 'brass', seg=12)
    k.tube([(-0.12, 4.5, 0), (0.98, 4.5, 0)], 0.018, W, seg=8)
    w, h, x0, y1 = 0.86, 1.72, 0.07, 4.45
    n, m = 8, 12
    def P(i, j, o=0.0):
        u, t = i / n, j / m
        return (x0 + w * u, y1 - h * t, 0.09 * math.sin(u * 3.3 + t * 4.2) * (0.25 + t) + o)
    for j in range(m):
        for i in range(n):
            uv = lambda a, b: (a / n, 1 - b / m)                                    # noqa: E731
            k.quad(P(i, j + 1, 0.002), P(i + 1, j + 1, 0.002), P(i + 1, j, 0.002), P(i, j, 0.002), 'banner_tea', uv=[uv(i, j + 1), uv(i + 1, j + 1), uv(i + 1, j), uv(i, j)], flat=False)
            k.quad(P(i + 1, j + 1, -0.002), P(i, j + 1, -0.002), P(i, j, -0.002), P(i + 1, j, -0.002), 'banner_tea', uv=[uv(n - i - 1, j + 1), uv(n - i, j + 1), uv(n - i, j), uv(n - i - 1, j)], flat=False)
    for i in range(5):
        x = x0 + w * (i + 0.5) / 5
        k.lathe([(0.014, 4.45), (0.02, 4.5), (0.014, 4.525)], 'brass', x=x, seg=8, close=False)
    k.col(-0.1, -0.3, -0.1, 0.1, 4.7, 0.1)


@item('tea_trestle')
def tea_trestle(k):
    """Trestle in the sun with two big round trays of drying leaves, tilted a little to the south (+z)."""
    for sx in (-1, 1):
        for sz, y in ((-1, 0.86), (1, 0.7)):
            k.tube([(sx * 0.95, y, sz * 0.42), (sx * 1.0, 0, sz * 0.5)], 0.028, 'bamboo', seg=8)
        k.tube([(sx * 0.95, 0.87, -0.5), (sx * 0.95, 0.69, 0.5)], 0.026, 'bamboo', seg=8)
        k.tube([(sx * 0.98, 0.3, -0.47), (sx * 0.98, 0.3, 0.47)], 0.018, 'bamboo', seg=8)
    for z, y in ((-0.3, 0.86), (0.3, 0.752)):
        k.tube([(-1.12, y, z), (1.12, y, z)], 0.024, 'bamboo', seg=8)
    for x, m, sd in ((-0.53, 'tea_leaf', 3), (0.53, 'tea_dry', 7)):
        with k.push(x, 0.832, 0, pitch=10.3):
            bamboo_tray(k, 0.5, 0.0, 0, 0, m, 130, sd)
    k.col(-1.05, 0, -0.52, 1.05, 0.86, 0.52)


@item('camellia_tub')
def camellia_tub(k, seed=4):
    """Camellia in a celadon tub: twigs with single leaves and white flowers, open inside."""
    rnd = random.Random(seed)
    k.lathe([(0, 0), (0.2, 0), (0.22, 0.02), (0.26, 0.3), (0.28, 0.32), (0.28, 0.36), (0.25, 0.36), (0.24, 0.3), (0, 0.3)], 'celadon', seg=28)
    k.lathe([(0.245, 0.315), (0, 0.325)], 'soil', seg=14, close=False)
    for i in range(3):
        a = i * 2.1 + 0.4
        k.tube([(math.cos(a) * 0.03, 0.3, math.sin(a) * 0.03), (math.cos(a) * 0.08, 0.6, math.sin(a) * 0.08), (math.cos(a) * 0.2, 0.95, math.sin(a) * 0.2)], 0.015, W, seg=6, r_end=0.007)
        for j in range(8):
            u = 0.25 + 0.75 * j / 7
            x, y, z = math.cos(a) * (0.05 + 0.15 * u), 0.42 + 0.53 * u, math.sin(a) * (0.05 + 0.15 * u)
            b = rnd.uniform(0, 6.283)
            L = rnd.uniform(0.14, 0.26)
            e = (x + math.cos(b) * L, y + L * rnd.uniform(0.2, 0.7), z + math.sin(b) * L)
            k.tube([(x, y, z), e], 0.005, W, seg=4, r_end=0.002)
            for q in range(9):
                t = 0.3 + 0.7 * q / 8
                p = tuple((x, y, z)[m] + (e[m] - (x, y, z)[m]) * t for m in range(3))
                blade(k, p, b + (1 if q % 2 else -1) * rnd.uniform(0.5, 1.4), rnd.uniform(0.0, 0.7), rnd.uniform(0.06, 0.09), 0.035, 'leaf_dark' if q % 3 else 'leaf', 0.3)
            if j % 3 == 1:
                with k.push(*e, yaw=rnd.uniform(0, 360), pitch=rnd.uniform(15, 65)):
                    for ly, (r, o) in enumerate(((0.042, 0.0), (0.03, 0.5))):
                        for m in range(6):
                            c = o + m * 1.047
                            k.strip([[(math.cos(c + d * w) * r * f, 0.006 * ly + h, math.sin(c + d * w) * r * f) for d in (-0.5, 0.5)] for f, h, w in ((0.1, 0, 0.6), (0.7, 0.008, 1.2), (1.0, 0.018 + 0.012 * ly, 0.7))], 'petal_white')
                    k.ball(0, 0.016, 0, 0.011, 'lemon', seg=6)
    k.col(-0.26, 0, -0.26, 0.26, 0.9, 0.26)


@item('incense_stand')
def incense_stand(k):
    """Tall slender stand with a small bronze burner."""
    k.box(-0.18, 0.86, -0.18, 0.18, 0.89, 0.18, W, r=0.008)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.tube([(sx * 0.14, 0.86, sz * 0.14), (sx * 0.165, 0.55, sz * 0.165), (sx * 0.13, 0.12, sz * 0.13), (sx * 0.16, 0.0, sz * 0.16)], 0.014, W, seg=6)
    k.box(-0.13, 0.13, -0.13, 0.13, 0.15, 0.13, W, r=0.004, seg=1)
    k.lathe([(0, 0.91), (0.05, 0.91), (0.072, 0.95), (0.07, 0.975), (0.058, 0.985), (0.066, 1.0), (0.058, 1.0), (0.05, 0.98), (0, 0.975)], 'bronze', seg=22)
    for i in range(3):
        a = i * 2.094
        k.tube([(math.cos(a) * 0.045, 0.915, math.sin(a) * 0.045), (math.cos(a) * 0.052, 0.89, math.sin(a) * 0.052)], 0.008, 'bronze', seg=6)
    for s in (-1, 1):
        k.tube([(s * 0.062, 0.985, 0), (s * 0.085, 1.0, 0), (s * 0.08, 1.03, 0)], 0.006, 'bronze', seg=5)
    k.tube([(0, 0.97, 0), (0.004, 1.13, 0.002)], 0.0016, 'cork', seg=4)
    k.col(-0.18, 0, -0.18, 0.18, 0.95, 0.18)


@item('vase_branch')
def vase_branch(k, seed=9):
    """Tall vase with a flowering branch on a low stand."""
    k.box(-0.2, 0, -0.2, 0.2, 0.05, 0.2, W, r=0.012)
    k.lathe([(0, 0.05), (0.09, 0.05), (0.1, 0.07), (0.17, 0.3), (0.165, 0.42), (0.08, 0.56), (0.055, 0.66), (0.075, 0.74), (0.066, 0.74), (0.045, 0.66), (0, 0.6)], 'celadon', seg=30)
    for i in range(3):
        twig(k, 0.0, 0.7, 0.0, 0.85 - i * 0.14, seed + i, 'petal_white' if i else 'petal_pink')
    k.col(-0.18, 0, -0.18, 0.18, 0.9, 0.18)
