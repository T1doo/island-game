"""Kit items of the camellia café (villa_cafe.py). They are packed into their own file (cafe_kit.glb), see build_kit.py."""
import math
import random

from decor import leaf_blade, pot
from kit import item, variant


def camellia(k, p, r, mat='petal_pink', face=(0, 0, 1), spin=0.0, light=False):
    """One open camellia: two rings of cupped petals round a golden heart, looking along `face` (`light`: a third fewer triangles)."""
    from mathutils import Vector
    f = Vector(face).normalized()
    u = f.cross(Vector((0.13, 1, 0.07))).normalized()
    w = f.cross(u)
    c = Vector(p)
    for ring, (n, reach, lift, wide) in enumerate(((6, 1.0, 0.18, 0.62), (4, 0.62, 0.42, 0.5))):
        for i in range(n):
            a = spin + (i + ring * 0.5) * 2 * math.pi / n
            d = u * math.cos(a) + w * math.sin(a)
            s = f.cross(d)
            rows = []
            for (out, wd, up) in ((0.0, 0.12, 0.0), (0.62, wide, 0.72), (1.0, wide * 0.5, 1.0)) if light else ((0.0, 0.12, 0.0), (0.55, wide, 0.62), (0.86, wide * 0.86, 0.95), (1.0, wide * 0.36, 1.0)):
                m = c + d * (reach * out * r)
                rows.append([tuple(m + s * (-wd * r) + f * (lift * up * r)), tuple(m + f * (lift * up * 0.62 * r)), tuple(m + s * (wd * r) + f * (lift * up * r))])
            k.strip(rows, mat)
    k.ball(c.x + f.x * 0.2 * r, c.y + f.y * 0.2 * r, c.z + f.z * 0.2 * r, 0.2 * r, 'food_orange', seg=5)


def camellia_crown(k, y, r, rnd, leaves=230, blooms=24, sy=0.9, mats=('petal_pink',), x=0.0, z=0.0):
    """Clipped crown of glossy leaves with flowers sitting in it: three layers of leaves that overlap like shingles, dark ones
    inside. (No dark ball behind them: it shows as a ball from close by.)"""
    from mathutils import Vector
    for layer, (count, depth, size, wide, dark) in enumerate(((leaves, 0.86, 0.15, 0.085, 4), (leaves * 4 // 10, 0.68, 0.19, 0.145, 1), (leaves // 6, 0.42, 0.24, 0.19, 1))):
        for i in range(count):
            t = (i + 0.5) / count
            el, a = math.asin(1 - 2 * t), i * 2.39996 + layer
            n = Vector((math.cos(el) * math.cos(a), math.sin(el), math.cos(el) * math.sin(a)))
            along = n.cross(Vector((0.13, 1, 0.07))).normalized()            # across the crown, then turned: mostly upwards, some down
            q = rnd.gauss(1.57, 0.8) if rnd.random() < 0.75 else rnd.uniform(0, 6.28)
            d = (along * math.cos(q) + along.cross(n) * -math.sin(q)).normalized()
            L = size * rnd.uniform(0.8, 1.15)
            b = n * (r * depth * rnd.uniform(0.94, 1.05)) - d * (L * 0.4)
            tip = b + d * L + n * (L * rnd.uniform(0.1, 0.45))
            leaf_blade(k, (x + b.x, y + b.y * sy, z + b.z), (x + tip.x, y + tip.y * sy, z + tip.z), wide, 'leaf_dark' if i % dark == 0 else 'leaf', sag=0.012, fold=0.22, n=2, side=tuple(n))
    for i in range(blooms):
        t = (i + 0.5) / blooms
        el, a = math.asin(0.96 - 1.7 * t), i * 2.39996 + 0.9
        n = (math.cos(el) * math.cos(a), math.sin(el), math.cos(el) * math.sin(a))
        camellia(k, (x + n[0] * r * 1.03, y + n[1] * r * 1.03 * sy, z + n[2] * r * 1.03), rnd.uniform(0.066, 0.088), mats[i % len(mats)], n, i, light=True)


@item('camellia_tree')
def camellia_tree(k, seed=2, mats=('petal_pink',), h=1.35, r=0.42):
    """Standard camellia: a ball of leaves and flowers on a clear stem, in a glazed pot."""
    rnd = random.Random(seed)
    pot(k, 0.23, 0.42, 'ceramic')
    k.tube([(0, 0.36, 0), (0.02, 0.36 + (h - 0.36) * 0.5, 0.015), (-0.01, h - r * 0.4, 0)], 0.022, 'walnut', seg=6, r_end=0.016)
    for i in range(3):
        a = i * 2.1
        k.tube([(0.0, h - r * 0.55, 0), (math.cos(a) * r * 0.4, h - r * 0.1, math.sin(a) * r * 0.4)], 0.01, 'walnut', seg=4)
    camellia_crown(k, h, r, rnd, mats=mats)
    for i in range(6):                                          # under-planting
        a = i * 1.05
        leaf_blade(k, (math.cos(a) * 0.06, 0.38, math.sin(a) * 0.06), (math.cos(a) * 0.24, 0.5, math.sin(a) * 0.24), 0.05, 'leaf', sag=0.05, n=3, side=(-math.sin(a), 0, math.cos(a)))
    k.col(-0.24, 0, -0.24, 0.24, 1.0, 0.24)


variant('camellia_tree_white', 'camellia_tree', seed=5, mats=('petal_white', 'petal_white', 'petal_pink'))


@item('camellia_bush')
def camellia_bush(k, seed=4, mats=('petal_pink', 'petal_pink', 'petal_white')):
    """Low rounded camellia in a terracotta tub."""
    rnd = random.Random(seed)
    pot(k, 0.27, 0.36, 'terracotta')
    camellia_crown(k, 0.66, 0.42, rnd, leaves=220, blooms=22, sy=0.82, mats=mats)
    k.col(-0.3, 0, -0.3, 0.3, 0.9, 0.3)


@item('camellia_arch', w=3.7)
def camellia_arch(k, w=3.7, h=2.55, d=0.55, seed=6):
    """Garden arch over a flight of steps, overgrown with camellias (origin on the ground in the middle)."""
    rnd = random.Random(seed)
    R = w / 2
    path = [(-R, 0.0)] + [(-R, h * 0.35), (-R, h * 0.62)] + [(-math.cos(t * math.pi / 12) * R, h * 0.62 + math.sin(t * math.pi / 12) * h * 0.5) for t in range(1, 12)] + [(R, h * 0.62), (R, h * 0.35), (R, 0.0)]
    for z in (-d / 2, d / 2):
        k.tube([(x, y, z) for x, y in path], 0.022, 'black_metal', seg=6)
    for (x, y) in path[1:-1]:
        k.tube([(x, y, -d / 2), (x, y, d / 2)], 0.011, 'black_metal', seg=4)
    for sx in (-1, 1):
        for y in (0.3, 0.6, 1.2):
            k.tube([(sx * R, y, -d / 2), (sx * R, y, d / 2)], 0.011, 'black_metal', seg=4)
        k.col(sx * R - 0.15, 0, -d / 2, sx * R + 0.15, h * 0.8, d / 2)
    # leaves and flowers run along the arch, thickest over the shoulders
    pts = []
    for i in range(len(path) - 1):
        for q in range(6):
            t = q / 6
            pts.append((path[i][0] + (path[i + 1][0] - path[i][0]) * t, path[i][1] + (path[i + 1][1] - path[i][1]) * t))
    for i, (x, y) in enumerate(pts):
        if y < 0.25 and i % 2:
            continue
        for j in range(5):
            a = rnd.uniform(0, 2 * math.pi)
            z = rnd.uniform(-d / 2, d / 2)
            b = (x + math.cos(a) * 0.05, y + math.sin(a) * 0.05, z)
            L = rnd.uniform(0.11, 0.17)
            leaf_blade(k, b, (b[0] + math.cos(a) * L, b[1] + math.sin(a) * L - 0.02, z + rnd.uniform(-0.09, 0.09)), 0.075, 'leaf' if (i + j) % 3 else 'leaf_dark', sag=0.015, fold=0.3, n=2, side=(-math.sin(a), math.cos(a), 0.2))
        if i % 2 == 0:
            s = 1 if (i // 2) % 2 else -1
            a = rnd.uniform(0, 2 * math.pi)
            camellia(k, (x + math.cos(a) * 0.1, y + math.sin(a) * 0.1, s * (d / 2 + 0.05)), rnd.uniform(0.07, 0.095), ('petal_pink', 'petal_pink', 'petal_white')[i % 3], (math.cos(a) * 0.5, math.sin(a) * 0.4 + 0.1, s), i)


@item('camellia_cascade', w=2.0, h=1.3)
def camellia_cascade(k, w=2.0, h=1.3, seed=9, mats=('petal_pink', 'petal_pink', 'petal_white')):
    """Camellias growing over a ledge and down a wall (the wall is z = 0, origin on the ledge's edge)."""
    rnd = random.Random(seed)
    n = round(w / 0.13)
    for i in range(n):
        x0 = -w / 2 + (i + 0.5) * w / n
        L = h * (0.45 + 0.55 * rnd.random()) * (0.6 + 0.4 * math.sin(math.pi * (i + 0.5) / n))
        lean = rnd.uniform(-0.12, 0.12)
        pts = [(x0, 0.0, -0.08), (x0 + lean * 0.1, 0.06, 0.03), (x0 + lean * 0.4, -L * 0.4, 0.09), (x0 + lean, -L, 0.05)]
        k.tube(pts, 0.006, 'walnut', seg=4, r_end=0.003)
        m = max(4, round(L / 0.075))
        for j in range(m + 1):
            t = j / m
            x, y, z = x0 + lean * t, 0.05 - (L + 0.05) * t, 0.03 + 0.07 * math.sin(math.pi * min(1.0, t + 0.15))
            for s in (-1, 1):
                a = rnd.uniform(-0.5, 0.6)
                q = rnd.uniform(0.1, 0.15)
                leaf_blade(k, (x, y, z), (x + s * math.cos(a) * q, y - 0.03 + math.sin(a) * q * 0.6, z + rnd.uniform(0.01, 0.08)), 0.07, 'leaf' if (i + j) % 3 else 'leaf_dark', sag=0.02, fold=0.3, n=2, side=(0, 0.3, 1))
            if (i * 2 + j) % 4 == 0:
                camellia(k, (x + rnd.uniform(-0.03, 0.03), y, z + 0.05), rnd.uniform(0.065, 0.09), mats[(i + j) % len(mats)], (rnd.uniform(-0.5, 0.5), rnd.uniform(-0.1, 0.5), 1), i + j)


variant('camellia_cascade_long', 'camellia_cascade', w=1.2, h=2.3, seed=12)


@item('table_camellia')
def table_camellia(k, seed=3):
    """For the middle of a café table: a camellia in a bud vase, a jar of sugar with its spoon and a card in a wooden foot."""
    k.lathe([(0.022, 0.0), (0.034, 0.02), (0.036, 0.045), (0.014, 0.085), (0.014, 0.1), (0.018, 0.108), (0.013, 0.108), (0.01, 0.09), (0, 0.09)], 'ceramic', x=0.0, z=-0.03, seg=14)
    k.tube([(0, 0.09, -0.03), (0.008, 0.15, -0.025), (0.0, 0.185, -0.012)], 0.0025, 'leaf_dark', seg=4)
    camellia(k, (0.0, 0.19, -0.008), 0.034, 'petal_pink', (0.1, 0.8, 0.6), 0.4)
    for a in (0.6, 2.5):
        leaf_blade(k, (0.005, 0.14, -0.026), (0.005 + math.cos(a) * 0.05, 0.165, -0.026 + math.sin(a) * 0.05), 0.026, 'leaf', sag=0.006, n=3, side=(-math.sin(a), 0, math.cos(a)))
    k.lathe([(0.026, 0), (0.028, 0.004), (0.028, 0.045), (0.024, 0.052), (0, 0.052)], 'white', x=0.085, z=-0.02, seg=12)
    k.lathe([(0.03, 0.052), (0.03, 0.058), (0.008, 0.062), (0.007, 0.072), (0, 0.075)], 'walnut', x=0.085, z=-0.02, seg=12)
    k.box(-0.12, 0, -0.035, -0.05, 0.014, -0.01, 'oak', r=0.003, seg=1)
    with k.push(-0.085, 0.01, -0.022, pitch=-8):
        k.box(-0.036, 0, -0.0012, 0.036, 0.1, 0.0012, 'paper')


@item('a_board')
def a_board(k):
    """Folding pavement sign with the café's menu on both sides (faces +z and -z)."""
    for s in (-1, 1):
        with k.push(0, 0, s * 0.2, yaw=0 if s > 0 else 180, pitch=-11):
            k.box(-0.33, 0.05, -0.018, 0.33, 1.05, 0.004, 'walnut', r=0.005, seg=1)
            k.quad((-0.29, 0.44, 0.0055), (0.29, 0.44, 0.0055), (0.29, 0.72, 0.0055), (-0.29, 0.72, 0.0055), 'menu_cafe', uv=[(0, 0), (1, 0), (1, 1), (0, 1)])
            k.box(-0.29, 0.74, 0.0045, 0.29, 0.99, 0.0055, 'black')
            k.box(-0.29, 0.1, 0.0045, 0.29, 0.42, 0.0055, 'black')
            camellia(k, (0, 0.865, 0.01), 0.075, 'petal_pink', (0, 0, 1))
            for sx in (-1, 1):
                leaf_blade(k, (sx * 0.05, 0.865, 0.008), (sx * 0.2, 0.89, 0.012), 0.06, 'leaf', fold=0.1, n=4, side=(0, 0, 1))
                k.box(sx * 0.31 - 0.018, 0, -0.016, sx * 0.31 + 0.018, 0.06, 0.002, 'walnut')
    k.col(-0.34, 0, -0.24, 0.34, 1.0, 0.24)


@item('coffee_sacks')
def coffee_sacks(k, seed=5):
    """Jute sacks of beans, one standing open with a scoop, one lying."""
    rnd = random.Random(seed)
    k.lathe([(0.17, 0), (0.23, 0.05), (0.24, 0.25), (0.21, 0.42), (0.225, 0.48), (0.21, 0.5), (0.19, 0.45), (0, 0.45)], 'rattan', seg=18)
    k.lathe([(0.19, 0.44), (0.12, 0.475), (0, 0.49)], 'food_choc', seg=14, close=False)
    for i in range(60):
        a, r = i * 2.39996, 0.18 * math.sqrt((i + 0.5) / 60)
        k.ball(math.cos(a) * r, 0.49 - r * r * 1.2, math.sin(a) * r, 0.012, 'food_choc', seg=4, sy=0.6, sx=1.4)
    k.tube([(0.03, 0.5, 0.03), (0.12, 0.6, 0.1)], 0.01, 'walnut', seg=6)
    k.lathe([(0.03, 0), (0.035, 0.05), (0.03, 0.05), (0.025, 0.005), (0, 0.005)], 'steel', x=0.02, y=0.47, z=0.02, seg=10)
    k.pillow(0.46, 0.17, 0.02, 0.44, 0.62, 0.36, 'rattan', yaw=90, pitch=90, n=5, plump=0.5)
    k.pillow(0.42, 0.44, 0.0, 0.42, 0.58, 0.3, 'rattan', yaw=78, pitch=90, n=5, plump=0.5)
    k.col(-0.25, 0, -0.32, 0.7, 0.58, 0.32)


@item('mug_shelf', w=1.7)
def mug_shelf(k, w=1.7, seed=8, wood='oak'):
    """Two boards of cups, tins and jars of beans on brass brackets (back on z = 0, origin at the lower board)."""
    rnd = random.Random(seed)
    for y in (0.0, 0.4):
        k.box(-w / 2, y, 0, w / 2, y + 0.03, 0.24, wood, r=0.004, seg=1)
        for sx in (-1, 1):
            x = sx * (w / 2 - 0.16)
            k.tube([(x, y - 0.14, 0.01), (x, y - 0.01, 0.01), (x, y - 0.01, 0.21)], 0.007, 'brass', seg=5)
        x = -w / 2 + 0.1
        while x < w / 2 - 0.08:
            kind = rnd.random()
            if kind < 0.55:
                m = rnd.choice(('ceramic', 'white', 'stoneware'))
                for j in range(2 if rnd.random() < 0.5 else 1):
                    k.lathe([(0.026, 0.0), (0.036, 0.012), (0.04, 0.07), (0.036, 0.07), (0.032, 0.014), (0, 0.012)], m, x=x, y=y + 0.03 + j * 0.05, z=0.12, seg=12)
                    k.tube([(x + 0.036, y + 0.088 + j * 0.05, 0.12), (x + 0.062, y + 0.078 + j * 0.05, 0.12), (x + 0.058, y + 0.055 + j * 0.05, 0.12), (x + 0.034, y + 0.05 + j * 0.05, 0.12)], 0.005, m, seg=5)
                x += 0.13
            else:
                k.lathe([(0.048, 0), (0.05, 0.01), (0.05, 0.14), (0.04, 0.155), (0, 0.155)], rnd.choice(('food_choc', 'bronze', 'terracotta')), x=x + 0.01, y=y + 0.03, z=0.11, seg=12)
                k.lathe([(0.043, 0.155), (0.043, 0.18), (0, 0.183)], 'walnut', x=x + 0.01, y=y + 0.03, z=0.11, seg=12)
                x += 0.15


variant('mug_shelf_b', 'mug_shelf', seed=15)


@item('swing_seat')
def swing_seat(k, wood='teak'):
    """Two-seat garden swing on its own frame, with cushions (the sitters face +z)."""
    H = 2.0
    for sx in (-1, 1):
        x = sx * 0.98
        for sz in (-1, 1):
            k.tube([(x, 0, sz * 0.52), (x * 0.97, H, sz * 0.05)], 0.032, wood, seg=8)
        k.tube([(x * 0.99, 0.45, -0.41), (x * 0.99, 0.45, 0.41)], 0.018, wood, seg=6)
        k.col(sx * 0.98 - 0.06, 0, -0.55, sx * 0.98 + 0.06, 1.4, 0.55)
    k.tube([(-1.12, H, 0), (1.12, H, 0)], 0.036, wood, seg=8)
    for i in range(6):
        z = -0.24 + i * 0.09
        k.box(-0.74, 0.4, z, 0.74, 0.42, z + 0.075, wood, r=0.004, seg=1)
    for i in range(5):
        y = 0.52 + i * 0.09
        k.box(-0.74, y, -0.3 - i * 0.022, 0.74, y + 0.07, -0.28 - i * 0.022, wood, r=0.004, seg=1)
    for sx in (-1, 1):
        k.box(sx * 0.74 - 0.025, 0.38, -0.3, sx * 0.74 + 0.025, 0.42, 0.32, wood)
        k.box(sx * 0.74 - 0.025, 0.62, -0.34, sx * 0.74 + 0.025, 0.65, 0.28, wood, r=0.006, seg=1)
        k.box(sx * 0.74 - 0.02, 0.42, 0.22, sx * 0.74 + 0.02, 0.62, 0.26, wood)
        k.box(sx * 0.74 - 0.02, 0.4, -0.36, sx * 0.74 + 0.02, 0.98, -0.31, wood)
        for z in (-0.33, 0.24):
            k.tube([(sx * 0.74, 0.64 if z > 0 else 0.97, z), (sx * 0.76, H, 0)], 0.007, 'brass', seg=5)
    k.box(-0.7, 0.42, -0.26, 0.7, 0.5, 0.3, 'linen_white', r=0.035, seg=2)
    for (x, m, t) in ((-0.42, 'coral_fabric', 8), (0.42, 'sage_fabric', -8)):
        k.pillow(x, 0.7, -0.2, 0.42, 0.4, 0.15, m, yaw=t, pitch=-14)
    for x in (-0.35, 0.35):
        k.seat('chair', x, 0.5, 0.24, 0, '坐到秋千椅上')
    k.col(-0.76, 0, -0.32, 0.76, 0.5, 0.3)
