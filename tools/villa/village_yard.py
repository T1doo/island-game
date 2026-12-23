"""The residents' village, third part of its kit (see village_items.py): what stands outside. The pieces named in
`village_items.ALSO` are moved by the game (src/game/village): the bucket of the well, the axe, logs, washing, the watering can.
"""
import math
import random

from kit import item, variant
from village_items import TOP, WARM, WOOD, bloom, leaf, pic, pot, tri


def ring(cx, cz, r, n, a0=0.0):
    return [(cx + math.cos(a0 + i * 2 * math.pi / n) * r, cz + math.sin(a0 + i * 2 * math.pi / n) * r) for i in range(n)]


# ================================================================ the well
@item('v_well')
def well(k):
    """A ring of rough stones round the water, two posts, a small shingled roof. Drum, crank and bucket: v_well_drum, v_well_bucket."""
    rnd = random.Random(3)
    n, r0, r1 = 16, 0.62, 0.9
    for lv in range(4):                                                # courses of single stones, each a little different
        y0, y1 = -0.3 + lv * 0.25, -0.3 + (lv + 1) * 0.25 - 0.012
        for i in range(n):
            a = (i + 0.5 * (lv % 2)) * 2 * math.pi / n
            with k.push(0, 0, 0, yaw=-math.degrees(a)):
                o = rnd.uniform(-0.014, 0.018)
                k.box(r0, y0, -math.pi * r1 / n + 0.008, r1 + o, y1 + rnd.uniform(-0.01, 0.006), math.pi * r1 / n - 0.008, 'stone_grey' if rnd.random() < 0.35 else 'fieldstone', r=0.022, seg=1)
    for i in range(12):                                                # the coping
        with k.push(0, 0, 0, yaw=i * 30 + 15):
            k.box(r0 - 0.03, 0.688, -0.232, r1 + 0.05, 0.775, 0.232, 'stone_grey', r=0.02, seg=1)
    k.lathe([(r0 + 0.02, 0.69), (r0 + 0.02, -0.3)], 'fieldstone', seg=24, close=False)
    k.cyl(0, 0.05, 0, r0 + 0.02, 0.01, 'black', seg=24)
    for s in (-1, 1):
        k.box(s * 0.76 - 0.06, 0.7, -0.06, s * 0.76 + 0.06, 2.2, 0.06, WOOD, r=0.008, seg=1)
        for z in (-1, 1):
            k.tube([(s * 0.76, 1.72, z * 0.05), (s * 0.76, 2.16, z * 0.46)], 0.032, WOOD, seg=6)
        k.box(s * 0.76 - 0.045, 2.14, -0.62, s * 0.76 + 0.045, 2.22, 0.62, WOOD, r=0.006, seg=1)
        k.box(s * 0.7 - 0.03, 1.36, -0.05, s * 0.7 + 0.03, 1.5, 0.05, WOOD, r=0.006, seg=1)
    k.box(-0.98, 2.6, -0.04, 0.98, 2.68, 0.04, WOOD)
    for s in (-1, 1):                                                  # the roof: three courses of shingles a side
        for j in range(4):
            t0, t1 = j / 4, (j + 1) / 4 + 0.06
            y0, y1, z0, z1 = 2.14 + 0.56 * t0, 2.14 + 0.56 * t1, s * 0.78 * (1 - t0), s * 0.78 * (1 - min(t1, 1))
            if t1 > 1:
                y1 = 2.7
            for i in range(9):
                x0, x1 = -1.0 + i * 0.2222, -1.0 + (i + 1) * 0.2222 - 0.008
                e, g = rnd.uniform(0.0, 0.018), 0.028
                q = [(x0, y0 - e + g, z0), (x1, y0 - e + g, z0), (x1, y1 + g * 0.6, z1), (x0, y1 + g * 0.6, z1)]
                k.quad(*(q if s > 0 else q[::-1]), 'shingle')
                f = [(x0, y0 - e, z0), (x1, y0 - e, z0), (x1, y0 - e + g, z0), (x0, y0 - e + g, z0)]
                k.quad(*(f if s > 0 else f[::-1]), 'bronze')
        b = [(-1.0, 2.14, s * 0.78), (-1.0, 2.69, 0), (1.0, 2.69, 0), (1.0, 2.14, s * 0.78)]
        k.quad(*(b if s > 0 else b[::-1]), TOP)
        for x in (-1.01, 1.01):
            k.tube([(x, 2.13, s * 0.8), (x, 2.73, 0)], 0.03, WOOD, seg=6)
    k.box(-1.02, 2.71, -0.05, 1.02, 2.76, 0.05, WOOD, r=0.01, seg=1)
    for (a, m) in ((0.6, 0.12), (2.7, 0.16), (4.4, 0.13)):             # ferns at its foot
        for i in range(7):
            leaf(k, math.cos(a) * 0.93, -0.02, math.sin(a) * 0.93, a + (i - 3) * 0.42, 0.75, m * 2, 0.07, 'leaf' if i % 2 else 'leaf_dark')
    k.col(-0.9, -0.3, -0.6, 0.9, 0.77, 0.6), k.col(-0.6, -0.3, -0.9, 0.6, 0.77, 0.9)
    for s in (-1, 1):
        k.col(s * 0.76 - 0.07, 0.7, -0.07, s * 0.76 + 0.07, 2.2, 0.07)


@item('v_well_drum')
def well_drum(k):
    """The windlass, turning about its own axis (x); origin in its middle."""
    k.cyl(-0.62, 0, 0, 0.075, 1.24, WOOD, seg=14, axis='x', bev=0.008)
    for i in range(11):
        x = -0.17 + i * 0.034
        k.tube([(x, math.sin(a) * 0.088, math.cos(a) * 0.088) for a in (j * 2 * math.pi / 14 for j in range(15))], 0.0155, 'rope', seg=5, cap=False)
    k.cyl(-0.9, 0, 0, 0.018, 1.86, 'black_metal', seg=8, axis='x')
    k.tube([(0.94, 0, 0), (0.98, 0.05, 0), (0.98, 0.3, 0)], 0.016, 'black_metal', seg=7)
    k.cyl(0.98, 0.3, 0, 0.022, 0.17, 'cork', seg=10, axis='x', bev=0.006)


@item('v_well_bucket')
def bucket(k, water=False):
    """A wooden bucket on its handle; origin where the rope is tied."""
    y = -0.46
    k.lathe([(0.0, 0), (0.115, 0), (0.148, 0.26), (0.13, 0.26), (0.102, 0.03), (0, 0.03)], WOOD, y=y, seg=16, close=False)
    for h, r in ((0.05, 0.124), (0.19, 0.142)):
        k.lathe([(r, 0), (r + 0.004, 0.0), (r + 0.007, 0.028), (r + 0.003, 0.028)], 'black_metal', y=y + h, seg=16, close=False)
    k.tube([(-0.147, y + 0.24, 0), (-0.13, y + 0.36, 0), (-0.05, y + 0.45, 0), (0, -0.0, 0), (0.05, y + 0.45, 0), (0.13, y + 0.36, 0), (0.147, y + 0.24, 0)], 0.007, 'black_metal', seg=6)
    if water:
        k.cyl(0, y + 0.2, 0, 0.134, 0.006, 'glaze_sky', seg=16)


variant('v_well_bucket_full', 'v_well_bucket', water=True)


@item('v_well_rope')
def well_rope(k):
    """One metre of rope hanging down from its origin; the game stretches it."""
    k.cyl(0, -1, 0, 0.012, 1, 'rope', seg=6)


# ================================================================ wood
def billet(k, r, L, split=False, seg=10):
    """A log lying along x, its ends pale; half of one with its flat side up."""
    if not split:
        k.cyl(-L / 2, 0, 0, r, L, 'cork', seg=seg, axis='x')
        for s in (-1, 1):
            k.cyl(s * L / 2 - (0.003 if s > 0 else 0.001), 0, 0, r * 0.88, 0.004, 'maple', seg=seg, axis='x')
        return
    n = seg // 2
    arc = [(-math.sin(math.pi * (i / n - 0.5)) * r, -math.cos(math.pi * (i / n - 0.5)) * r) for i in range(n + 1)]
    for (z0, y0), (z1, y1) in zip(arc, arc[1:]):
        k.quad((-L / 2, y0, z0), (-L / 2, y1, z1), (L / 2, y1, z1), (L / 2, y0, z0), 'cork', flat=False)
        tri(k, (L / 2, 0, 0), (L / 2, y0, z0), (L / 2, y1, z1), 'maple')
        tri(k, (-L / 2, 0, 0), (-L / 2, y1, z1), (-L / 2, y0, z0), 'maple')
    k.quad((-L / 2, 0, r), (L / 2, 0, r), (L / 2, 0, -r), (-L / 2, 0, -r), 'maple')


@item('v_log')
def log(k):
    """A log standing on end on the block (origin at its foot)."""
    with k.push(0, 0.17, 0, roll=90):
        billet(k, 0.085, 0.34)


@item('v_log_half')
def log_half(k):
    """Half of it, standing, the split side to +z."""
    with k.push(0, 0.17, 0, roll=90):
        with k.push(0, 0, 0, pitch=90):
            billet(k, 0.085, 0.34, True)


@item('v_axe')
def axe(k):
    """Origin at the end of the handle, blade up at +y looking to +z."""
    k.tube([(0, 0, 0.0), (0, 0.1, 0.012), (0, 0.45, -0.006), (0, 0.72, 0.0)], 0.015, 'maple', seg=8)
    k.box(-0.017, 0.62, -0.045, 0.017, 0.71, 0.05, 'black_metal', r=0.005, seg=1)
    for s in (1, -1):
        k.quad(*((s * 0.015, 0.625, 0.045), (0.0, 0.585, 0.16), (0.0, 0.745, 0.16), (s * 0.015, 0.705, 0.045))[::-s], 'steel')
    k.quad((-0.015, 0.705, 0.045), (0, 0.745, 0.16), (0, 0.745, 0.16001), (0.015, 0.705, 0.045), 'steel')


@item('v_block')
def block(k):
    """The chopping block, chips round it."""
    k.lathe([(0.27, 0), (0.24, 0.06), (0.235, 0.4), (0.225, 0.42)], 'cork', seg=16)
    k.cyl(0, 0.418, 0, 0.215, 0.006, 'maple', seg=16)
    rnd = random.Random(5)
    for i in range(22):
        a, r = rnd.random() * 6.28, rnd.uniform(0.3, 0.75)
        with k.push(math.cos(a) * r, 0.006, math.sin(a) * r, yaw=rnd.random() * 360):
            k.box(-0.035, 0, -0.012, 0.035, 0.008, 0.012, 'maple')
    k.col(-0.22, 0, -0.22, 0.22, 0.42, 0.22)


@item('v_woodpile')
def woodpile(k, w=1.9, h=1.15, roof=True):
    """Split logs in a rack against the wall (wall at z 0), ends to the front."""
    rnd = random.Random(int(w * 10))
    for s in (-1, 1):
        for z in (0.06, 0.4):
            k.box(s * w / 2 - 0.035, 0, z - 0.03, s * w / 2 + 0.035, h + (0.34 if z < 0.2 else 0.2), z + 0.03, WOOD)
    for z in (0.08, 0.36):
        k.box(-w / 2, 0.06, z - 0.03, w / 2, 0.12, z + 0.03, WOOD)
    y, row = 0.12, 0
    while y < h - 0.05:
        x, d = -w / 2 + 0.1 + (0.05 if row % 2 else 0), 0.115
        while x < w / 2 - 0.08:
            r = rnd.uniform(0.046, 0.062)
            with k.push(x, y + 0.055, 0.225 + rnd.uniform(-0.02, 0.02), yaw=90, pitch=0):
                with k.push(pitch=rnd.choice((0, 90, 180, 270, 40, 130)) if rnd.random() < 0.6 else 0):
                    billet(k, r, 0.38, rnd.random() < 0.6, 6)
            x += d
        y += 0.1
        row += 1
    if roof:
        for i in range(8):
            x0, x1 = -w / 2 - 0.12 + i * (w + 0.24) / 8, -w / 2 - 0.12 + (i + 1) * (w + 0.24) / 8 - 0.006
            k.quad((x0, h + 0.2, 0.56), (x1, h + 0.2, 0.56), (x1, h + 0.4, 0.0), (x0, h + 0.4, 0.0), 'shingle')
            k.quad((x0, h + 0.17, 0.56), (x1, h + 0.17, 0.56), (x1, h + 0.2, 0.56), (x0, h + 0.2, 0.56), 'bronze')
            k.quad((x1, h + 0.17, 0.56), (x0, h + 0.17, 0.56), (x0, h + 0.37, 0.0), (x1, h + 0.37, 0.0), TOP)
    k.col(-w / 2, 0, 0, w / 2, h, 0.44)


variant('v_woodpile_s', 'v_woodpile', w=1.2, h=0.8)


# ================================================================ washing
CLOTHS = {'sheet': (1.3, 1.05, 'linen_white'), 'towel': (0.55, 0.85, 'towel_red'), 'quilt': (1.1, 0.95, 'wool_blue'), 'cloth': (0.62, 0.62, 'wool_yellow')}


@item('v_line')
def line(k, L=5.0, h=1.95):
    """Two posts with arms and two lines between them (along x). The washing itself is the game's: it moves in the wind and can be taken down."""
    for s in (-1, 1):
        x = s * L / 2
        k.box(x - 0.045, 0, -0.045, x + 0.045, h + 0.08, 0.045, WOOD, r=0.008, seg=1)
        k.box(x - 0.035, h - 0.04, -0.42, x + 0.035, h + 0.03, 0.42, WOOD, r=0.006, seg=1)
        for z in (-1, 1):
            k.tube([(x, h - 0.4, z * 0.03), (x, h - 0.05, z * 0.33)], 0.02, WOOD, seg=6)
        k.col(x - 0.06, 0, -0.06, x + 0.06, h, 0.06)
    for z in (-0.36, 0.36):
        k.tube([(-L / 2 + L * i / 10, h + 0.035 - 0.07 * math.sin(i / 10 * math.pi), z) for i in range(11)], 0.005, 'petal_white', seg=5)


def washing(k, kind):
    """One piece hanging from its pegs; origin in the middle of its upper edge."""
    if kind == 'shirt':
        out = [(-0.12, 0), (0.12, 0), (0.24, -0.05), (0.36, -0.22), (0.26, -0.3), (0.21, -0.22), (0.22, -0.62), (-0.22, -0.62), (-0.21, -0.22), (-0.26, -0.3), (-0.36, -0.22), (-0.24, -0.05)]
        for z, f in ((0.012, 1), (-0.012, -1)):
            for a, b, c, d in ((0, 11, 8, 5), (0, 5, 2, 1), (11, 10, 9, 8), (2, 5, 4, 3), (8, 7, 6, 5)):
                k.quad(*[(*out[i], z) for i in (a, b, c, d)][::f], 'wool_red' if f else WOOD)
        for y in (-0.36, -0.5):
            for z, f in ((0.0135, 1), (-0.0135, -1)):
                k.quad(*((-0.215, y - 0.05, z), (0.215, y - 0.05, z), (0.215, y, z), (-0.215, y, z))[::f], 'petal_white')
        pegs = (-0.1, 0.1)
    else:
        w, h, m = CLOTHS[kind]
        nx = max(4, round(w / 0.13))
        P = lambda i, j, z: (-w / 2 + w * i / nx, 0.012 - h * j / 5, z + 0.02 * math.sin(i * 1.7) * j / 5)                       # noqa: E731
        for z, f in ((0.004, 1), (-0.004, -1)):
            k.strip([[P(i, j, z) for i in range(nx + 1)][::f] for j in range(5, -1, -1)], m)
        if kind != 'sheet':
            for j in (1, 4):
                for z, f in ((0.0065, 1), (-0.0065, -1)):
                    k.strip([[tuple(c + (d - 0.025 if t == 1 else 0) for t, c in enumerate(P(i, j, z))) for i in range(nx + 1)][::f] for d in (0, 0.05)], 'petal_white')
        pegs = (-w / 2 + 0.05, w / 2 - 0.05)
    for x in pegs:
        k.box(x - 0.008, -0.035, -0.013, x + 0.008, 0.055, 0.013, 'maple', r=0.003, seg=1)


for _c in (*CLOTHS, 'shirt'):
    item('v_wash_' + _c)(lambda k, kind=_c: washing(k, kind))


@item('v_basket')
def basket(k, full=False):
    """A wicker basket for the washing."""
    k.lathe([(0.2, 0), (0.25, 0.12), (0.27, 0.26), (0.285, 0.27), (0.275, 0.285), (0.25, 0.27), (0.235, 0.13), (0.18, 0.02), (0, 0.02)], 'rattan', seg=20, close=False, sx=1.25)
    for s in (-1, 1):
        k.tube([(s * 0.35, 0.26, -0.07), (s * 0.4, 0.33, -0.045), (s * 0.4, 0.33, 0.045), (s * 0.35, 0.26, 0.07)], 0.012, 'rattan', seg=6)
    if full:
        for i, m in enumerate(('linen_white', 'wool_blue', 'towel_red', 'wool_yellow')):
            k.box(-0.2 + 0.015 * i, 0.12 + i * 0.05, -0.15 + 0.01 * (i % 2), 0.2 - 0.01 * i, 0.168 + i * 0.05, 0.15, m, r=0.022, seg=3)


variant('v_basket_full', 'v_basket', full=True)


# ================================================================ the gardens
def cabbage(k, x, z, r, rnd):
    for ring_, (n, q, up) in enumerate(((7, 1.0, 0.35), (6, 0.75, 0.75), (5, 0.5, 1.25))):
        for i in range(n):
            leaf(k, x, 0.0, z, i * 2 * math.pi / n + ring_ * 0.5 + rnd.uniform(-0.1, 0.1), up, r * q, r * 0.95, 'cabbage' if ring_ else 'leaf')
    k.ball(x, r * 0.42, z, r * 0.36, 'cabbage', seg=8)


def sprout(k, x, z, rnd):                                              # carrots: a feathery tuft, a bit of orange at its foot
    k.ball(x, 0.004, z, 0.021, 'food_orange', seg=7)
    for i in range(8):
        leaf(k, x, 0.015, z, rnd.random() * 6.28, rnd.uniform(1.0, 1.9), rnd.uniform(0.1, 0.16), 0.03, 'leaf')


def tomato(k, x, z, rnd):
    k.cyl(x, 0, z, 0.009, 1.0, 'rope', seg=5)
    for i in range(20):
        a, y = rnd.random() * 6.28, 0.12 + i * 0.043
        leaf(k, x + math.cos(a) * 0.015, y, z + math.sin(a) * 0.015, a, rnd.uniform(-0.25, 0.4), rnd.uniform(0.12, 0.19), 0.075, 'leaf' if i % 3 else 'leaf_dark')
        if i % 3 == 1:
            b = a + 1
            k.ball(x + math.cos(b) * 0.065, y + 0.01, z + math.sin(b) * 0.065, rnd.uniform(0.026, 0.036), 'tomato' if i < 15 else 'food_green', seg=8, sy=0.88)


def pumpkin(k, x, z, r):
    for i in range(8):
        a = i * math.pi / 4
        k.ball(x + math.cos(a) * r * 0.5, r * 0.72, z + math.sin(a) * r * 0.5, r * 0.6, 'pumpkin', seg=8, sy=1.15)
    k.tube([(x, r * 1.25, z), (x + 0.012, r * 1.6, z), (x + 0.045, r * 1.75, z)], 0.014, 'leaf_dark', seg=6)


@item('v_veg_cabbage')
def bed(k, what='cabbage', w=2.0, d=0.95, h=0.2):
    """A raised bed of old boards with one kind of vegetable."""
    rnd = random.Random(sum(map(ord, what)))
    for s in (-1, 1):
        k.box(-w / 2, 0, s * d / 2 - 0.018, w / 2, h, s * d / 2 + 0.018, TOP)
        k.box(s * w / 2 - 0.018, 0, -d / 2 + 0.018, s * w / 2 + 0.018, h, d / 2 - 0.018, TOP)
        for z in (-1, 1):
            k.box(s * (w / 2 - 0.05) - 0.03, 0, z * (d / 2 - 0.05) - 0.03, s * (w / 2 - 0.05) + 0.03, h + 0.04, z * (d / 2 - 0.05) + 0.03, WOOD)
    nx, nz = 12, 6
    k.strip([[(-w / 2 + 0.018 + (w - 0.036) * i / nx, h - 0.05 + 0.03 * math.sin(j / nz * math.pi * 4) ** 2 + rnd.uniform(-0.006, 0.006), d / 2 - 0.018 - (d - 0.036) * j / nz) for i in range(nx + 1)] for j in range(nz + 1)], 'soil')
    with k.push(0, h - 0.03, 0):
        if what == 'cabbage':
            for i in range(5):
                for z in (-0.21, 0.21):
                    cabbage(k, -0.78 + i * 0.39 + rnd.uniform(-0.02, 0.02), z, rnd.uniform(0.15, 0.19), rnd)
        elif what == 'carrot':
            for i in range(10):
                for z in (-0.24, 0.0, 0.24):
                    sprout(k, -0.84 + i * 0.186, z + rnd.uniform(-0.02, 0.02), rnd)
        elif what == 'tomato':
            for i in range(5):
                tomato(k, -0.78 + i * 0.39, 0.0, rnd)
            k.tube([(-0.92, 0.94, 0), (0.92, 0.94, 0)], 0.009, 'rope', seg=5)
        elif what == 'pumpkin':
            for (x, z, r) in ((-0.55, 0.1, 0.14), (0.1, -0.12, 0.17), (0.68, 0.14, 0.12)):
                pumpkin(k, x, z, r)
            for i in range(26):
                leaf(k, rnd.uniform(-0.9, 0.9), rnd.uniform(0.0, 0.06), rnd.uniform(-0.38, 0.38), rnd.random() * 6.28, rnd.uniform(0.3, 0.8), rnd.uniform(0.18, 0.26), 0.2, 'leaf' if i % 3 else 'leaf_dark')
        else:                                                          # flowers for cutting
            for i in range(26):
                x, z, y = rnd.uniform(-0.9, 0.9), rnd.uniform(-0.38, 0.38), rnd.uniform(0.28, 0.5)
                k.tube([(x, 0, z), (x + rnd.uniform(-0.03, 0.03), y, z)], 0.0045, 'leaf', seg=4)
                for j in range(4):
                    leaf(k, x, 0.04 + j * 0.06, z, rnd.random() * 6.28, 0.7, 0.13, 0.05, 'leaf')
                bloom(k, x, y, z, rnd.uniform(0.05, 0.075), rnd.choice(('petal_pink', 'petal_white', 'wool_yellow', 'food_orange', 'wool_red')), rnd, n=7)
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)


for _c in ('carrot', 'tomato', 'pumpkin', 'flowers'):
    variant('v_veg_' + _c, 'v_veg_cabbage', what=_c)


@item('v_can')
def watering_can(k):
    """A dented green watering can (spout to +x)."""
    m = 'paint_sage'
    k.lathe([(0.1, 0), (0.105, 0.01), (0.1, 0.2), (0.092, 0.21), (0.088, 0.2), (0.09, 0.12), (0, 0.12)], m, seg=18, close=False)
    k.tube([(0.09, 0.045, 0), (0.2, 0.12, 0), (0.29, 0.245, 0)], 0.017, m, seg=8, r_end=0.012)
    with k.push(0.3, 0.262, 0, roll=-52):
        k.lathe([(0.012, -0.02), (0.045, 0.012), (0.045, 0.018), (0, 0.022)], 'brass', seg=14)
    k.tube([(-0.1, 0.17, 0), (-0.17, 0.16, 0), (-0.18, 0.09, 0), (-0.1, 0.045, 0)], 0.01, m, seg=7)
    k.tube([(-0.075, 0.205, 0), (-0.03, 0.3, 0), (0.03, 0.3, 0), (0.075, 0.205, 0)], 0.01, m, seg=7)


@item('v_barrel')
def rain_barrel(k):
    """A barrel under the gutter, brimful, with a tap."""
    prof = [(0.27, 0), (0.31, 0.2), (0.325, 0.42), (0.31, 0.66), (0.275, 0.84), (0.25, 0.84), (0.27, 0.74)]
    k.lathe(prof, WOOD, seg=20, close=False)
    for y, r in ((0.07, 0.288), (0.26, 0.32), (0.58, 0.32), (0.76, 0.297)):
        k.lathe([(r, 0), (r + 0.008, 0), (r + 0.008, 0.035), (r, 0.035)], 'black_metal', y=y, seg=20, close=False)
    k.cyl(0, 0.77, 0, 0.262, 0.006, 'glaze_sky', seg=20)
    k.tube([(0, 0.16, 0.29), (0, 0.16, 0.38), (0, 0.13, 0.39)], 0.013, 'brass', seg=7)
    k.box(-0.03, 0.175, 0.345, 0.03, 0.187, 0.36, 'brass')
    k.col(-0.28, 0, -0.28, 0.28, 0.84, 0.28)


@item('v_fence')
def fence(k, w=1.6, h=0.78, mat='white', seed=1):
    """A length of picket fence, no two pickets quite alike."""
    rnd = random.Random(seed)
    for y in (0.22, 0.56):
        k.box(-w / 2, y - 0.03, -0.028, w / 2, y + 0.03, -0.006, mat)
    n = round(w / 0.135)
    for i in range(n):
        x, e = -w / 2 + w * (i + 0.5) / n, rnd.uniform(-0.015, 0.015)
        with k.push(x, 0, 0, roll=rnd.uniform(-1.3, 1.3)):
            k.box(-0.037, 0.04, -0.006, 0.037, h + e, 0.014, mat)
            for z, f in ((0.014, 1), (-0.006, -1)):
                a = ((-0.037, h + e, z), (0.037, h + e, z), (0, h + e + 0.05, z))
                tri(k, *a[::f], mat)
            for s in (-1, 1):
                q = ((s * 0.037, h + e, 0.014), (s * 0.037, h + e, -0.006), (0, h + e + 0.05, -0.006), (0, h + e + 0.05, 0.014))
                k.quad(*q[::s], mat)
    k.box(-w / 2 - 0.045, -0.3, -0.045, -w / 2 + 0.045, h + 0.08, 0.045, mat, r=0.008, seg=1)
    k.ball(-w / 2, h + 0.115, 0, 0.05, mat, seg=8)
    k.col(-w / 2, 0, -0.06, w / 2, h, 0.06)


variant('v_fence_wood', 'v_fence', mat=WOOD, seed=2)
variant('v_fence_blue', 'v_fence', mat='paint_sea', seed=3)


@item('v_border')
def border(k, petals=('petal_pink', 'petal_white', 'wool_red'), seed=1, w=1.0, d=0.36):
    """A metre of flowers at the foot of a wall (wall at z 0): low leaves in front, tall ones behind."""
    rnd = random.Random(seed)
    for i in range(34):
        x, z = rnd.uniform(-w / 2, w / 2), rnd.uniform(0.05, d)
        q = 1 - z / d
        leaf(k, x, -0.02, z, rnd.random() * 6.28, rnd.uniform(0.5, 1.3), rnd.uniform(0.14, 0.2) + 0.14 * q, 0.08, rnd.choice(('leaf', 'leaf_dark', 'leaf')))
    for i in range(20):
        x, z = rnd.uniform(-w / 2, w / 2), rnd.uniform(0.06, d + 0.02)
        y = 0.12 + 0.4 * (1 - z / d) * rnd.uniform(0.7, 1.15)
        k.tube([(x, 0, z), (x, y, z)], 0.004, 'leaf', seg=4)
        bloom(k, x, y, z, rnd.uniform(0.04, 0.062), rnd.choice(petals), rnd, n=rnd.choice((5, 6)))


variant('v_border_b', 'v_border', petals=('wool_blue', 'petal_white', 'glaze_sky'), seed=4)
variant('v_border_c', 'v_border', petals=('wool_yellow', 'food_orange', 'petal_white'), seed=7)


@item('v_climber')
def climber(k, petals=('petal_pink', 'petal_pink', 'petal_white'), seed=1, h=2.5, w=0.7):
    """A climbing rose up a corner or beside a door (wall at z 0)."""
    rnd = random.Random(seed)
    stems = []
    for s in range(4):
        pts, x = [], rnd.uniform(-0.08, 0.08)
        for i in range(9):
            t = i / 8
            pts.append((x + (s - 1.5) * w * 0.3 * t + 0.05 * math.sin(i * 1.5 + s), h * t * (0.75 + 0.08 * s), 0.035 + 0.02 * math.sin(i + s)))
        k.tube(pts, 0.016, 'cork', seg=5, r_end=0.005)
        stems += pts[2:]
    for i in range(170):
        x, y, z = rnd.choice(stems)
        a = rnd.uniform(-0.3, 3.4)
        leaf(k, x + rnd.uniform(-0.13, 0.13), y + rnd.uniform(-0.12, 0.12), z + 0.01, a, rnd.uniform(-0.3, 0.5), rnd.uniform(0.09, 0.15), 0.07, 'leaf' if i % 3 else 'leaf_dark')
    for i in range(38):
        x, y, z = rnd.choice(stems)
        with k.push(x + rnd.uniform(-0.15, 0.15), y + rnd.uniform(-0.12, 0.12), z + rnd.uniform(0.05, 0.11), pitch=62 + rnd.uniform(-20, 20), yaw=rnd.uniform(-30, 30)):
            m, r = rnd.choice(petals), rnd.uniform(0.05, 0.075)
            bloom(k, 0, 0, 0, r, m, rnd, n=6, eye=m)
            bloom(k, 0, r * 0.18, 0, r * 0.62, m, rnd, n=5, eye='lemon')


variant('v_climber_white', 'v_climber', petals=('petal_white', 'petal_white', 'food_cream'), seed=3)
variant('v_climber_red', 'v_climber', petals=('wool_red', 'petal_pink', 'wool_red'), seed=5, h=2.3)
variant('v_climber_yellow', 'v_climber', petals=('wool_yellow', 'petal_white', 'food_orange'), seed=8)


@item('v_pots')
def pots(k, seed=1):
    """Three clay pots with herbs and a geranium."""
    rnd = random.Random(seed)
    for (x, z, r, h, what) in ((0, 0, 0.15, 0.26, 'red'), (0.32, 0.08, 0.11, 0.19, 'herb'), (-0.29, 0.1, 0.1, 0.17, 'white')):
        pot(k, x, 0, z, r, h, 'terracotta' if what != 'white' else 'glaze_sky')
        for i in range(18):
            leaf(k, x + rnd.uniform(-r, r) * 0.5, h * 0.85, z + rnd.uniform(-r, r) * 0.5, rnd.random() * 6.28, rnd.uniform(0.6, 1.7), rnd.uniform(0.8, 1.3) * r, r * 0.5, 'leaf' if i % 3 else 'leaf_silver')
        if what != 'herb':
            for i in range(9):
                a, q = rnd.random() * 6.28, rnd.uniform(0, r)
                bloom(k, x + math.cos(a) * q, h + rnd.uniform(0.6, 1.0) * r, z + math.sin(a) * q, 0.036, 'wool_red' if what == 'red' else 'petal_white', rnd)
    k.col(-0.15, 0, -0.15, 0.15, 0.3, 0.15)


variant('v_pots_b', 'v_pots', seed=4)


# ================================================================ the square and the lanes
@item('v_treebench')
def tree_bench(k, r0=0.72, r1=1.16, h=0.44, n=8):
    """A bench all round the big tree: eight boards' width of seat, a back towards the trunk."""
    for i in range(18):                                                # a low kerb of field stones, earth inside it
        with k.push(0, 0, 0, yaw=i * 20 + 7):
            k.box(0.55, -0.1, -0.1, 0.69, 0.1 + 0.018 * (i % 3), 0.1, 'fieldstone', r=0.025, seg=1)
    k.cyl(0, 0.05, 0, 0.6, 0.02, 'soil', seg=20)
    for i in range(n):
        a0, a1 = (i - 0.5) * 2 * math.pi / n, (i + 0.5) * 2 * math.pi / n
        P = lambda r, a: (math.cos(a) * r / math.cos(math.pi / n), math.sin(a) * r / math.cos(math.pi / n))                       # noqa: E731
        for j in range(4):
            q0, q1 = r0 + 0.02 + j * (r1 - r0) / 4, r0 + (j + 1) * (r1 - r0) / 4 - 0.008
            (ax, az), (bx, bz), (cx, cz), (dx, dz) = P(q0, a0), P(q0, a1), P(q1, a1), P(q1, a0)
            k.quad((ax, h, az), (bx, h, bz), (cx, h, cz), (dx, h, dz), TOP)
            if j == 3:
                k.quad((dx, h - 0.035, dz), (dx, h, dz), (cx, h, cz), (cx, h - 0.035, cz), TOP)
            if j == 0:
                k.quad((bx, h - 0.03, bz), (bx, h, bz), (ax, h, az), (ax, h - 0.03, az), TOP)
            k.quad((dx, h - 0.03, dz), (cx, h - 0.03, cz), (bx, h - 0.03, bz), (ax, h - 0.03, az), TOP)
        for q in (r0 + 0.05, r1 - 0.06):
            x, z = P(q, a0)
            k.tube([(x, 0, z), (x, h - 0.02, z)], 0.028, WOOD, seg=7)
        (x0, z0), (x1, z1) = P(r0 + 0.02, a0), P(r0 + 0.02, a1)
        (u0, w0), (u1, w1) = P(r0 - 0.09, a0), P(r0 - 0.09, a1)
        for y0, y1, t0, t1 in ((h + 0.12, h + 0.21, 0.27, 0.47), (h + 0.29, h + 0.42, 0.64, 0.93)):
            m = lambda p, q, t: p + (q - p) * t                                                                                   # noqa: E731
            f = [(m(x0, u0, t0), y0, m(z0, w0, t0)), (m(x1, u1, t0), y0, m(z1, w1, t0)), (m(x1, u1, t1), y1, m(z1, w1, t1)), (m(x0, u0, t1), y1, m(z0, w0, t1))]
            k.quad(*f[::-1], TOP)
            k.quad(*[(x * 0.975, y, z * 0.975) for x, y, z in f], TOP)
            k.quad(f[2], (f[2][0] * 0.975, f[2][1], f[2][2] * 0.975), (f[3][0] * 0.975, f[3][1], f[3][2] * 0.975), f[3], TOP)
        k.tube([(x0, h - 0.02, z0), (u0, h + 0.44, w0)], 0.024, WOOD, seg=7)
        am = i * 2 * math.pi / n
        k.seat('chair', math.cos(am) * (r1 - 0.01), h, math.sin(am) * (r1 - 0.01), 90 - math.degrees(am), '坐下')
    k.col(-r1, 0, -0.5, r1, h, 0.5), k.col(-0.5, 0, -r1, 0.5, h, r1), k.col(-0.85, 0, -0.85, 0.85, h, 0.85)


@item('v_bench')
def bench(k, w=1.5, mat='paint_sage'):
    """A slatted bench by a wall or a door."""
    h, d = 0.44, 0.44
    for s in (-1, 1):
        x = s * (w / 2 - 0.12)
        k.box(x - 0.03, 0, d / 2 - 0.08, x + 0.03, h - 0.03, d / 2 - 0.02, mat, r=0.006, seg=1)
        k.tube([(x, 0, -d / 2 - 0.02), (x, h, -d / 2 + 0.03), (x, 0.86, -d / 2 - 0.05)], 0.03, mat, seg=7)
        k.box(x - 0.025, h - 0.08, -d / 2, x + 0.025, h - 0.03, d / 2 - 0.02, mat)
        k.box(x - 0.03, 0.62, -d / 2 - 0.02, x + 0.03, 0.65, d / 2, mat, r=0.01)
        k.box(x - 0.02, h - 0.03, d / 2 - 0.07, x + 0.02, 0.62, d / 2 - 0.03, mat)
    for i in range(4):
        z = -d / 2 + 0.05 + i * 0.105
        k.box(-w / 2, h - 0.03, z, w / 2, h, z + 0.092, TOP, r=0.006, seg=1)
    for y in (0.56, 0.68, 0.8):
        with k.push(0, y, -d / 2 + 0.02 - 0.08 * (y - h) / 0.42, pitch=-9):
            k.box(-w / 2, -0.045, 0, w / 2, 0.045, 0.022, TOP, r=0.006, seg=1)
    for s in (-1, 1):
        k.seat('chair', s * w / 4, h, d / 2 - 0.02, 0, '坐下')
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)
    k.col(-w / 2, 0, -d / 2 - 0.05, w / 2, 0.85, -d / 2 + 0.04)


for _n, _m in (('white', 'white'), ('sea', 'paint_sea'), ('red', 'paint_red')):
    variant('v_bench_' + _n, 'v_bench', mat=_m)


@item('v_post_lamp')
def post_lamp(k, h=2.15, power=70):
    """A lantern on a bent post for the lanes."""
    k.box(-0.13, -0.3, -0.13, 0.13, 0.1, 0.13, 'stone_grey', r=0.02, seg=1)
    k.box(-0.045, 0.08, -0.045, 0.045, h, 0.045, WOOD, r=0.008, seg=1)
    k.tube([(0, h - 0.06, 0), (0.0, h + 0.1, 0.04), (0, h + 0.13, 0.2), (0, h + 0.09, 0.3)], 0.017, 'black_metal', seg=7)
    k.tube([(0, h - 0.35, 0.03), (0, h - 0.05, 0.1), (0, h + 0.1, 0.17)], 0.011, 'black_metal', seg=6)
    y, z = h - 0.02, 0.3
    k.lathe([(0.135, -0.05), (0.13, -0.035), (0.05, 0.06), (0.02, 0.08), (0, 0.1)], 'verdigris', y=y, z=z, seg=6)
    k.lathe([(0.075, -0.29), (0.098, -0.05)], 'glow', y=y, z=z, seg=6)
    k.lathe([(0.03, -0.34), (0.086, -0.32), (0.086, -0.29)], 'verdigris', y=y, z=z, seg=6)
    for (x0, z0), (x1, z1) in zip(ring(0, z, 0.08, 6), ring(0, z, 0.104, 6)):
        k.tube([(x0, y - 0.3, z0), (x1, y - 0.04, z1)], 0.006, 'verdigris', seg=4)
    k.lamp(0, y - 0.4, z, power, WARM, 0.12)
    k.col(-0.09, 0, -0.09, 0.09, h, 0.09)


@item('v_mailbox')
def mailbox(k, mat='paint_red'):
    k.box(-0.035, -0.2, -0.035, 0.035, 0.98, 0.035, WOOD, r=0.006, seg=1)
    k.box(-0.11, 0.98, -0.2, 0.11, 1.0, 0.2, WOOD)
    arc = [(math.cos(a) * 0.1, 1.09 + math.sin(a) * 0.1) for a in (i * math.pi / 10 for i in range(11))]
    arc = [(0.1, 1.0)] + arc + [(-0.1, 1.0)]
    for p, q in zip(arc, arc[1:]):
        k.quad((*p, 0.19), (*p, -0.19), (*q, -0.19), (*q, 0.19), mat, flat=False)
    for z, f in ((0.19, 1), (-0.19, -1)):
        for p, q in zip(arc, arc[1:]):
            tri(k, *((0, 1.0, z), (*p, z), (*q, z))[::f], mat)
    k.ball(0, 1.15, 0.2, 0.012, 'brass', seg=7)
    k.box(0.102, 1.05, -0.08, 0.11, 1.2, -0.06, 'lemon'), k.box(0.102, 1.16, -0.06, 0.11, 1.2, 0.0, 'lemon')
    k.col(-0.05, 0, -0.05, 0.05, 1.1, 0.05)


for _n, _m in (('sea', 'paint_sea'), ('mustard', 'paint_mustard'), ('sage', 'paint_sage'), ('white', 'white')):
    variant('v_mailbox_' + _n, 'v_mailbox', mat=_m)


@item('v_barrow')
def barrow(k):
    """An old wheelbarrow, planted with flowers."""
    rnd = random.Random(2)
    for s in (-1, 1):
        k.tube([(0.72, 0.2, s * 0.05), (0.3, 0.3, s * 0.2), (-0.75, 0.5, s * 0.28)], 0.02, WOOD, seg=7)
        k.tube([(-0.26, 0.4, s * 0.25), (-0.3, 0, s * 0.27)], 0.02, WOOD, seg=6)
    k.cyl(0.72, 0.2, -0.025, 0.2, 0.05, WOOD, seg=18, axis='z', bev=0.01)
    k.cyl(0.72, 0.2, -0.03, 0.045, 0.06, 'black_metal', seg=10, axis='z')
    a, b = [(-0.42, -0.24), (0.34, -0.2), (0.34, 0.2), (-0.42, 0.24)], [(-0.5, -0.34), (0.48, -0.29), (0.48, 0.29), (-0.5, 0.34)]
    for i in range(4):
        j = (i + 1) % 4
        q = ((a[i][0], 0.38, a[i][1]), (a[j][0], 0.38, a[j][1]), (b[j][0], 0.62, b[j][1]), (b[i][0], 0.62, b[i][1]))
        k.quad(*q[::-1], 'paint_red'), k.quad(*[(x * 0.97, y, z * 0.95) for x, y, z in q], 'paint_red')
    k.quad(*[(x, 0.38, z) for x, z in a], 'paint_red')
    k.quad(*[(x * 0.93, 0.58, z * 0.9) for x, z in b][::-1], 'soil')
    for i in range(46):
        leaf(k, rnd.uniform(-0.42, 0.4), 0.57, rnd.uniform(-0.25, 0.25), rnd.random() * 6.28, rnd.uniform(0.5, 1.4), rnd.uniform(0.12, 0.2), 0.07, 'leaf' if i % 3 else 'leaf_dark')
    for i in range(22):
        bloom(k, rnd.uniform(-0.42, 0.4), rnd.uniform(0.68, 0.8), rnd.uniform(-0.25, 0.25), rnd.uniform(0.04, 0.055), rnd.choice(('petal_pink', 'petal_white', 'wool_yellow', 'wool_blue')), rnd)
    k.col(-0.5, 0, -0.32, 0.5, 0.62, 0.32)


@item('v_sign')
def village_sign(k):
    """「半山村」 on two posts, a lantern's width of roof over it (reads from +z)."""
    for s in (-1, 1):
        k.box(s * 0.86 - 0.055, -0.4, -0.055, s * 0.86 + 0.055, 2.05, 0.055, WOOD, r=0.01, seg=1)
        k.box(s * 0.86 - 0.12, -0.3, -0.12, s * 0.86 + 0.12, 0.14, 0.12, 'stone_grey', r=0.02, seg=1)
    k.box(-0.78, 1.36, -0.03, 0.78, 1.86, 0.03, WOOD, r=0.008, seg=1)
    pic(k, -0.74, 1.385, 0.74, 1.835, 0.0312, 'sign')
    with k.push(yaw=180):
        pic(k, -0.74, 1.385, 0.74, 1.835, 0.0312, 'sign')
    for s in (-1, 1):
        q = ((-1.12, 2.0, s * 0.3), (1.12, 2.0, s * 0.3), (1.12, 2.24, 0), (-1.12, 2.24, 0))
        k.quad(*q[::s], 'shingle')
        k.quad(*[(x, y - 0.035, z) for x, y, z in q][::-s], TOP)
        e = ((-1.12, 1.965, s * 0.3), (1.12, 1.965, s * 0.3), (1.12, 2.0, s * 0.3), (-1.12, 2.0, s * 0.3))
        k.quad(*e[::s], 'bronze')
        for x in (-1.12, 1.12):
            k.tube([(x, 1.99, s * 0.31), (x, 2.24, 0)], 0.022, WOOD, seg=6)
    k.box(-1.14, 2.22, -0.03, 1.14, 2.26, 0.03, WOOD)
    for s in (-1, 1):
        k.col(s * 0.86 - 0.08, 0, -0.08, s * 0.86 + 0.08, 2.0, 0.08)


@item('v_birdhouse')
def birdhouse(k, h=2.3):
    k.box(-0.035, -0.2, -0.035, 0.035, h, 0.035, WOOD, r=0.006, seg=1)
    k.box(-0.11, h, -0.1, 0.11, h + 0.22, 0.1, 'paint_sea', r=0.004, seg=1)
    tri(k, (-0.11, h + 0.219, 0.1), (0.11, h + 0.219, 0.1), (0, h + 0.32, 0.1), 'paint_sea'), tri(k, (0.11, h + 0.219, -0.1), (-0.11, h + 0.219, -0.1), (0, h + 0.32, -0.1), 'paint_sea')
    for s in (-1, 1):
        with k.push(s * 0.075, h + 0.285, 0, roll=-s * 42):
            k.box(-0.12, -0.01, -0.15, 0.12, 0.01, 0.15, 'paint_red')
    k.cyl(0, h + 0.13, 0.1, 0.03, 0.002, 'black', seg=12, axis='z')
    k.cyl(0, h + 0.07, 0.1, 0.007, 0.06, WOOD, seg=6, axis='z')
    k.col(-0.05, 0, -0.05, 0.05, h, 0.05)


@item('v_sundial')
def sundial(k):
    """老钟's oldest clock."""
    k.lathe([(0.24, 0), (0.24, 0.08), (0.14, 0.12), (0.1, 0.3), (0.12, 0.7), (0.17, 0.78), (0.27, 0.8), (0.27, 0.86)], 'stone_grey', seg=16)
    k.cyl(0, 0.86, 0, 0.2, 0.01, 'verdigris', seg=24, bev=0.003)
    for i in range(13):
        a = math.pi * (i / 12)
        with k.push(0, 0.8705, 0, yaw=math.degrees(a)):
            k.box(0.13, 0, -0.003, 0.18, 0.002, 0.003, 'brass')
    for s in (1, -1):
        tri(k, *((0, 0.87, 0.09), (0, 0.87, -0.1), (0, 1.0, -0.1))[::s], 'brass')
    k.col(-0.2, 0, -0.2, 0.2, 0.86, 0.2)


@item('v_grill')
def grill(k):
    """阿贵's brick grill in the yard: embers under the grate, fish on it, tongs, a sack of coal (front +z)."""
    w, d, h = 1.5, 0.72, 0.82
    a, b, zb = -w / 2, w / 2, -d / 2
    k.box(a, -0.1, zb, b, 0.1, d / 2, 'stone_grey', r=0.012, seg=1)
    for (x0, x1) in ((a + 0.03, a + 0.23), (-0.02, 0.18), (b - 0.23, b - 0.03)):
        k.box(x0, 0.1, zb + 0.02, x1, h, d / 2 - 0.02, 'old_brick')
    k.box(a + 0.23, 0.1, zb + 0.02, b - 0.23, h, zb + 0.14, 'old_brick')
    k.box(0.0, h, zb, b, h + 0.05, d / 2, 'stone_grey', r=0.012, seg=1)
    k.box(a + 0.03, h, zb, 0.0, h + 0.28, zb + 0.14, 'soot_brick')
    k.box(a + 0.23, h - 0.24, zb + 0.14, -0.02, h - 0.2, d / 2 - 0.04, 'black_metal')
    rnd = random.Random(6)
    for i in range(34):
        k.ball(rnd.uniform(a + 0.27, -0.06), h - 0.185 + rnd.uniform(0, 0.02), rnd.uniform(zb + 0.18, d / 2 - 0.08), rnd.uniform(0.02, 0.034), 'ember' if i % 3 else 'black', seg=5, sy=0.8)
    for i in range(13):
        x = a + 0.25 + i * 0.041
        k.box(x - 0.004, h - 0.012, zb + 0.14, x + 0.004, h - 0.004, d / 2 - 0.02, 'black_metal')
    for z in (zb + 0.16, d / 2 - 0.06):
        k.box(a + 0.22, h - 0.02, z - 0.006, 0.0, h - 0.012, z + 0.006, 'black_metal')
    for i in range(3):
        with k.push(a + 0.33 + i * 0.13, h + 0.018, 0.02, yaw=88 + i * 4):
            k.ball(0, 0, 0, 0.03, 'glaze_amber', seg=10, sx=3.4, sy=0.7)
            tri(k, (0.09, 0.004, 0), (0.15, 0.004, 0.036), (0.15, 0.004, -0.036), 'food_choc')
    k.box(0.3, h + 0.05, -0.2, 0.62, h + 0.075, 0.12, 'oak', r=0.006, seg=1)
    k.lathe([(0.04, 0), (0.055, 0.05), (0.049, 0.05), (0, 0.012)], 'glaze_white', x=0.38, y=h + 0.075, z=-0.06, seg=12, close=False)
    k.cyl(0.38, h + 0.1, -0.06, 0.046, 0.012, 'food_berry', seg=12)
    for s in (-1, 1):
        k.tube([(0.2, h + 0.062, 0.24 + s * 0.012), (0.56, h + 0.062, 0.22 + s * 0.03)], 0.005, 'steel', seg=5)
    k.box(0.22, 0.1, 0.0, 0.46, 0.44, 0.26, 'sand_fabric', r=0.06, seg=3)
    k.col(a, 0, zb, b, h + 0.05, d / 2)


@item('v_trap')
def trap(k, n=2):
    """Crab pots of cane and net."""
    for j in range(n):
        with k.push(0.02 * j, j * 0.35, 0, yaw=j * 12):
            for (y, r) in ((0.012, 0.27), (0.17, 0.27), (0.32, 0.2)):
                k.tube([(math.cos(i * math.pi / 8) * r, y, math.sin(i * math.pi / 8) * r) for i in range(17)], 0.009, WOOD, seg=5, cap=False)
            for x, z in ring(0, 0, 1, 8):
                k.tube([(x * 0.27, 0.012, z * 0.27), (x * 0.27, 0.17, z * 0.27), (x * 0.2, 0.32, z * 0.2)], 0.007, WOOD, seg=5)
            k.lathe([(0.268, 0.012), (0.268, 0.17), (0.198, 0.32), (0.08, 0.33)], 'sheer_net', seg=16, close=False)
            k.ball(0.3, 0.05, 0.1, 0.05, 'paint_red' if j else 'paint_mustard', seg=10)
    k.col(-0.28, 0, -0.28, 0.28, 0.34 * n, 0.28)


@item('v_net_rack')
def net_rack(k, w=2.4, h=1.6):
    """A net thrown over a pole to dry and be mended."""
    for s in (-1, 1):
        x = s * w / 2
        for z in (-1, 1):
            k.tube([(x, 0, z * 0.42), (x, h + 0.12, -z * 0.05)], 0.028, WOOD, seg=7)
        k.col(x - 0.06, 0, -0.4, x + 0.06, h, 0.4)
    k.tube([(-w / 2 - 0.2, h + 0.03, 0), (w / 2 + 0.2, h + 0.03, 0)], 0.032, WOOD, seg=8)
    n = 14
    for s in (-1, 1):
        rows = [[(-w / 2 + 0.15 + (w - 0.3) * i / n, h + 0.065 - (h - 0.32 - 0.12 * math.sin(i * 0.9 + s)) * t, s * (0.035 + 0.16 * t + 0.03 * math.sin(i * 1.4) * t)) for i in range(n + 1)] for t in (1, 0.75, 0.5, 0.25, 0)]
        k.strip([r[::s] for r in rows], 'sheer_net')
        for i in range(0, n + 1, 2):
            k.ball(*rows[0][i], 0.035, 'cork' if s > 0 else 'paint_red', seg=8, sx=1.3)
