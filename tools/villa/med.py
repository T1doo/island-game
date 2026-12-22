"""Furniture and planting for the hillside villa: bougainvillea, cypresses, a tiled fountain, games room and gym."""
import math
import random

from kit import item, variant


def _spray(k, rnd, p, n, s, bloom, leaf=0.4):
    """A tuft of paper-thin bracts and leaves around a point."""
    from decor import leaf_blade
    for i in range(n):
        a, e = rnd.uniform(0, 6.28), rnd.uniform(-0.5, 1.2)
        L = rnd.uniform(0.6, 1.0) * s
        d = (math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e))
        q = (p[0] + d[0] * L * 0.35, p[1] + d[1] * L * 0.35, p[2] + d[2] * L * 0.35)
        t = (p[0] + d[0] * L, p[1] + d[1] * L, p[2] + d[2] * L)
        green = rnd.random() < leaf
        leaf_blade(k, q, t, L * (0.55 if green else 0.75), rnd.choice(('leaf', 'leaf_dark')) if green else bloom, sag=L * 0.12, fold=0.25, n=2, side=(-math.sin(a), 0.2, math.cos(a)))


@item('bougainvillea')
def bougainvillea(k, w=2.2, h=2.8, seed=3, bloom='petal_pink'):
    """Climber trained up a wall behind it (the wall is at z 0): woody stems, clouds of bracts hanging over the top."""
    rnd = random.Random(seed)
    k.box(-0.24, 0, 0.05, 0.24, 0.42, 0.5, 'terracotta', r=0.03)
    k.box(-0.21, 0.4, 0.08, 0.21, 0.41, 0.47, 'soil', flat=True)
    for i in range(5):
        x1 = (i - 2) / 2 * w * 0.42
        pts = [((x1 * u ** 1.4) + 0.05 * math.sin(u * 9 + i), 0.4 + (h - 0.5) * u, 0.24 - 0.12 * u + 0.03 * math.sin(u * 7 + i * 2)) for u in (j / 8 for j in range(9))]
        k.tube(pts, 0.018, 'walnut', seg=5, r_end=0.006)
        for u in range(3, 9):
            p = pts[u]
            for j in range(2):
                q = (p[0] + rnd.uniform(-0.3, 0.3), p[1] + rnd.uniform(-0.2, 0.15), p[2] + rnd.uniform(0.0, 0.16))
                _spray(k, rnd, q, 6 + u // 3, 0.13, bloom)
    for i in range(int(w * 9)):
        x = rnd.uniform(-w / 2, w / 2)
        _spray(k, rnd, (x, h - 0.12 - 0.5 * (abs(x) / w) ** 2 + rnd.uniform(-0.3, 0.14), rnd.uniform(0.1, 0.36)), 8, 0.14, bloom, 0.3)
    k.col(-0.25, 0, 0.04, 0.25, 0.8, 0.5)


variant('bougainvillea_white', 'bougainvillea', seed=8, bloom='petal_white', w=1.8, h=2.5)


@item('bougainvillea_top')
def bougainvillea_top(k, w=3.0, d=1.6, seed=5, bloom='petal_pink'):
    """Foliage lying over a pergola or a balustrade: origin on top of the beams, trailing a little below."""
    rnd = random.Random(seed)
    for i in range(6):
        z = -d / 2 + d * i / 5
        k.tube([(-w / 2 + w * j / 6, 0.05 + rnd.uniform(-0.02, 0.05), z + rnd.uniform(-0.12, 0.12)) for j in range(7)], 0.012, 'walnut', seg=4)
    for i in range(int(w * d * 13)):
        x, z = rnd.uniform(-w / 2, w / 2), rnd.uniform(-d / 2, d / 2)
        edge = abs(z) > d * 0.38
        _spray(k, rnd, (x, rnd.uniform(-0.35, 0.05) if edge else rnd.uniform(0.02, 0.16), z), 7, 0.15, bloom, 0.45)


@item('cypress_pot')
def cypress_pot(k, h=2.3, seed=2):
    """Slim clipped cypress in a terracotta pot."""
    from decor import leaf_blade, pot
    rnd = random.Random(seed)
    pot(k, 0.27, 0.46, 'terracotta', 'taper')
    k.cyl(0, 0.4, 0, 0.03, 0.3, 'walnut', seg=8)
    prof = [(0.03, 0.5), (0.2, 0.66), (0.24, 0.9), (0.2, 0.55 * h), (0.12, 0.8 * h), (0.0, h)]
    k.lathe([(r * 0.86, y) for r, y in prof], 'leaf_dark', seg=12)
    for i in range(420):
        y = 0.56 + (h - 0.6) * rnd.random() ** 1.15
        r = 0.0
        for (r0, y0), (r1, y1) in zip(prof, prof[1:]):
            if y0 <= y <= y1:
                r = r0 + (r1 - r0) * (y - y0) / (y1 - y0)
        a = i * 2.39996
        p = (math.cos(a) * r * 0.84, y, math.sin(a) * r * 0.84)
        L = rnd.uniform(0.07, 0.13)
        leaf_blade(k, p, (p[0] + math.cos(a) * L * 0.45, y + L, p[2] + math.sin(a) * L * 0.45), 0.035, 'leaf_dark' if i % 3 else 'leaf', n=2, side=(-math.sin(a), 0, math.cos(a)))
    k.col(-0.27, 0, -0.27, 0.27, 1.8, 0.27)


@item('lemon_pot')
def lemon_pot(k, seed=4, h=1.75):
    """Standard lemon tree with fruit."""
    from decor import leaf_blade, pot
    rnd = random.Random(seed)
    pot(k, 0.3, 0.48, 'terracotta', 'round')
    k.tube([(0, 0.42, 0), (0.02, 0.8, 0.01), (0, 1.12, 0)], 0.026, 'walnut', seg=8, r_end=0.02)
    cy, R = h - 0.38, 0.44
    for i in range(12):
        a, e = i * 2.4, rnd.uniform(-0.1, 1.2)
        k.tube([(0, 1.08, 0), (math.cos(a) * R * 0.7 * math.cos(e), cy + R * 0.7 * math.sin(e), math.sin(a) * R * 0.7 * math.cos(e))], 0.009, 'walnut', seg=4, r_end=0.004)
    for i in range(300):
        a, e = i * 2.39996, math.asin(1 - 1.75 * (i + 0.5) / 300)
        r = R * rnd.uniform(0.75, 1.0)
        d = (math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e))
        p = (d[0] * r, cy + d[1] * r * 0.9, d[2] * r)
        L = rnd.uniform(0.09, 0.14)
        t = (p[0] + d[0] * L * 0.7 + rnd.uniform(-0.05, 0.05), p[1] + d[1] * L * 0.6 - 0.02, p[2] + d[2] * L * 0.7 + rnd.uniform(-0.05, 0.05))
        leaf_blade(k, p, t, 0.055, 'leaf' if i % 4 else 'leaf_dark', sag=0.015, n=2, side=(-math.sin(a), 0, math.cos(a)))
    for i in range(15):
        a, e = i * 2.4 + 0.5, rnd.uniform(-0.7, 0.6)
        k.ball(math.cos(a) * R * math.cos(e) * 1.02, cy + math.sin(e) * R * 0.92, math.sin(a) * R * math.cos(e) * 1.02, 0.036, 'lemon', seg=10, sy=1.3)
    k.col(-0.28, 0, -0.28, 0.28, 1.4, 0.28)


@item('wall_fountain')
def wall_fountain(k):
    """Tiled wall fountain with a lion-less brass spout and a half-round basin. The wall is at z 0."""
    k.box(-0.8, 0, 0, 0.8, 1.7, 0.1, 'azulejo', flat=True)
    for (x0, x1) in ((-0.92, -0.8), (0.8, 0.92)):
        k.box(x0, 0, 0, x1, 1.78, 0.14, 'travertine', r=0.008)
    n = 14
    for i in range(n):
        a0, a1 = math.pi * i / n, math.pi * (i + 1) / n
        k.quad((math.cos(a0) * 0.8, 1.7 + math.sin(a0) * 0.42, 0.1), (math.cos(a1) * 0.8, 1.7 + math.sin(a1) * 0.42, 0.1), (math.cos(a1) * 0.8, 1.7, 0.1), (math.cos(a0) * 0.8, 1.7, 0.1), 'azulejo')
        k.tube([(math.cos(a0) * 0.86, 1.72 + math.sin(a0) * 0.47, 0.08), (math.cos(a1) * 0.86, 1.72 + math.sin(a1) * 0.47, 0.08)], 0.06, 'travertine', seg=8)
    k.lathe([(0.66, 0), (0.7, 0.05), (0.7, 0.44), (0.76, 0.47), (0.76, 0.53), (0.62, 0.53), (0.6, 0.42), (0, 0.42)], 'travertine', z=0.1, seg=36, sz=0.85)
    k.cyl(0, 0.47, 0.1, 0.61, 0.004, 'water_still', seg=36)
    k.cyl(0, 1.32, 0.1, 0.075, 0.03, 'brass', seg=20, axis='z', bev=0.008)
    k.tube([(0, 1.32, 0.1), (0, 1.33, 0.24), (0, 1.27, 0.28)], 0.016, 'brass', seg=10)
    k.tube([(0, 1.27, 0.28), (0, 1.0, 0.31), (0, 0.48, 0.33)], 0.009, 'water_still', seg=8, r_end=0.015)
    k.col(-0.92, 0, 0, 0.92, 1.0, 0.72)


@item('billiard_table')
def billiard_table(k):
    """Pool table 2.6 x 1.4 m: walnut body, cloth, cushions, pockets, balls and two cues."""
    w, d, h = 1.3, 0.72, 0.8
    k.box(-w + 0.06, 0.5, -d + 0.06, w - 0.06, 0.74, d - 0.06, 'walnut', r=0.01)
    k.box(-w + 0.1, 0.74, -d + 0.1, w - 0.1, h - 0.02, d - 0.1, 'baize', flat=True)
    for (x0, z0, x1, z1) in ((-w, -d, w, -d + 0.1), (-w, d - 0.1, w, d), (-w, -d + 0.1, -w + 0.1, d - 0.1), (w - 0.1, -d + 0.1, w, d - 0.1)):
        k.box(x0, 0.7, z0, x1, h + 0.02, z1, 'walnut', r=0.012)
    for (x0, z0, x1, z1) in ((-w + 0.16, -d + 0.1, -0.06, -d + 0.14), (0.06, -d + 0.1, w - 0.16, -d + 0.14), (-w + 0.16, d - 0.14, -0.06, d - 0.1), (0.06, d - 0.14, w - 0.16, d - 0.1),
                             (-w + 0.1, -d + 0.16, -w + 0.14, d - 0.16), (w - 0.14, -d + 0.16, w - 0.1, d - 0.16)):
        k.box(x0, 0.77, z0, x1, h + 0.008, z1, 'baize', r=0.008)
    for x in (-w + 0.09, 0, w - 0.09):
        for z in (-d + 0.09, d - 0.09):
            k.cyl(x, h - 0.03, z, 0.052, 0.054, 'black', seg=16)
            k.cyl(x, h + 0.018, z, 0.062, 0.004, 'brass', seg=16)
    for x in (-w + 0.22, w - 0.22):
        for z in (-d + 0.2, d - 0.2):
            k.lathe([(0.05, 0), (0.06, 0.03), (0.045, 0.08), (0.075, 0.3), (0.05, 0.42), (0.085, 0.5)], 'walnut', x=x, z=z, seg=16)
    rnd = random.Random(9)
    cols = ('brass', 'navy', 'coral_fabric', 'teal_fabric', 'terracotta', 'leaf_dark', 'black')
    n = 0
    for i in range(5):
        for j in range(i + 1):
            k.ball(0.5 + i * 0.05, h + 0.008, (j - i / 2) * 0.058, 0.028, cols[n % 7], seg=12)
            n += 1
    k.ball(-0.7, h + 0.008, 0.05, 0.028, 'white', seg=12)
    k.tube([(-1.15, h + 0.05, 0.42), (0.1, h + 0.035, 0.3)], 0.013, 'walnut', seg=8, r_end=0.006)
    k.tube([(-0.2, h + 0.05, -0.55), (1.1, h + 0.035, -0.3)], 0.013, 'larch', seg=8, r_end=0.006)
    k.col(-w, 0, -d, w, h, d)


@item('billiard_lamp')
def billiard_lamp(k, drop=1.35):
    k.tube([(-0.7, -drop, 0), (0.7, -drop, 0)], 0.014, 'brass', seg=8)
    for x in (-0.5, 0.5):
        k.tube([(x, -drop, 0), (x, 0, 0)], 0.006, 'brass', seg=6)
    for x in (-0.6, 0.0, 0.6):
        k.lathe([(0.17, -0.18), (0.1, -0.06), (0.03, 0.0)], 'leaf_dark', x=x, y=-drop, seg=20, close=False)
        k.lathe([(0.03, -0.004), (0.098, -0.064), (0.166, -0.18)], 'white', x=x, y=-drop, seg=20, close=False)
        k.ball(x, -drop - 0.1, 0, 0.045, 'glow', seg=10)
    for x in (-0.6, 0.6):
        k.lamp(x, -drop - 0.22, 0, power=60, radius=0.15)


@item('treadmill')
def treadmill(k):
    k.box(-0.38, 0.05, -0.85, 0.38, 0.17, 0.85, 'black_metal', r=0.02)
    k.box(-0.25, 0.168, -0.8, 0.25, 0.178, 0.55, 'rubber', flat=True)
    for x in (-0.36, 0.36):
        k.tube([(x, 0.15, 0.72), (x, 1.2, 0.5), (x, 1.16, 0.0)], 0.022, 'steel', seg=10)
    k.box(-0.38, 1.08, 0.47, 0.38, 1.38, 0.55, 'black', r=0.02)
    k.box(-0.2, 1.17, 0.462, 0.2, 1.33, 0.47, 'glow_cool', flat=True)
    k.col(-0.4, 0, -0.86, 0.4, 0.18, 0.4)
    k.col(-0.4, 0, 0.4, 0.4, 1.4, 0.86)


@item('dumbbell_rack')
def dumbbell_rack(k):
    for x in (-0.75, 0.75):
        k.box(x - 0.03, 0, -0.25, x + 0.03, 0.95, 0.2, 'black_metal', r=0.008)
    for r, (y, z) in enumerate(((0.28, 0.08), (0.58, -0.02), (0.88, -0.12))):
        k.box(-0.75, y - 0.03, z - 0.12, 0.75, y, z + 0.12, 'black_metal', r=0.006)
        for i in range(6):
            x = -0.6 + i * 0.24
            q = 0.05 + 0.008 * i - 0.008 * r
            k.cyl(x, y + q, z - 0.13, 0.014, 0.26, 'steel', seg=8, axis='z')
            for s in (-1, 1):
                k.cyl(x, y + q, z + s * 0.1 - 0.035, q, 0.07, 'rubber', seg=12, axis='z', bev=0.008)
    k.col(-0.78, 0, -0.25, 0.78, 0.95, 0.2)


@item('yoga_mat')
def yoga_mat(k, mat='teal_fabric'):
    k.box(-0.32, 0, -0.9, 0.32, 0.012, 0.78, mat, r=0.004)
    k.cyl(-0.32, 0.045, 0.82, 0.045, 0.64, mat, seg=14, axis='x')


variant('yoga_mat_b', 'yoga_mat', mat='coral_fabric')


@item('exercise_ball')
def exercise_ball(k):
    k.ball(0, 0.32, 0, 0.32, 'sage_fabric', seg=22)


@item('wine_wall')
def wine_wall(k, w=2.4, h=2.3, seed=3):
    """Diamond-free wine rack: rows of bottles lying in walnut cells, back-lit."""
    rnd = random.Random(seed)
    d = 0.34
    k.box(-w / 2, 0, -d / 2, w / 2, h, -d / 2 + 0.02, 'walnut')
    for x in (-w / 2, w / 2 - 0.04):
        k.box(x, 0, -d / 2, x + 0.04, h, d / 2, 'walnut', r=0.004)
    nx, ny = int(w / 0.15), int((h - 0.5) / 0.15)
    for j in range(ny + 1):
        y = 0.45 + j * (h - 0.5) / ny
        k.box(-w / 2, y - 0.012, -d / 2, w / 2, y, d / 2 - 0.02, 'walnut', flat=True)
    for i in range(1, nx):
        x = -w / 2 + i * w / nx
        k.box(x - 0.006, 0.45, -d / 2, x + 0.006, h - 0.05, d / 2 - 0.03, 'walnut', flat=True)
    for i in range(nx):
        for j in range(ny):
            if rnd.random() < 0.82:
                x, y = -w / 2 + (i + 0.5) * w / nx, 0.45 + j * (h - 0.5) / ny + 0.042
                k.cyl(x, y, -d / 2 + 0.03, 0.038, 0.2, 'black' if rnd.random() < 0.6 else 'leaf_dark', seg=10, axis='z')
                k.cyl(x, y, -d / 2 + 0.23, 0.036, 0.05, 'black', seg=10, axis='z', r2=0.014)
                k.cyl(x, y, -d / 2 + 0.28, 0.014, 0.05, rnd.choice(('terracotta', 'brass', 'coral_fabric')), seg=8, axis='z')
    k.box(-w / 2, 0, -d / 2, w / 2, 0.42, d / 2, 'walnut', r=0.006)
    k.box(-w / 2 + 0.05, h - 0.06, d / 2 - 0.06, w / 2 - 0.05, h - 0.05, d / 2 - 0.03, 'glow', flat=True)
    k.lamp(0, h - 0.1, 0.45, power=20, radius=0.2)
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)


@item('urn')
def urn(k, h=0.85, mat='terracotta'):
    s = h / 0.85
    k.lathe([(0.13 * s, 0), (0.15 * s, 0.03 * s), (0.27 * s, 0.4 * s), (0.25 * s, 0.6 * s), (0.13 * s, 0.74 * s), (0.17 * s, 0.82 * s), (0.17 * s, 0.85 * s), (0.13 * s, 0.85 * s), (0.11 * s, 0.75 * s), (0, 0.7 * s)], mat, seg=28)
    for sg in (-1, 1):
        k.tube([(sg * 0.24 * s, 0.5 * s, 0), (sg * 0.31 * s, 0.64 * s, 0), (sg * 0.24 * s, 0.76 * s, 0), (sg * 0.13 * s, 0.77 * s, 0)], 0.018 * s, mat, seg=8)
    k.col(-0.25 * s, 0, -0.25 * s, 0.25 * s, h, 0.25 * s)


variant('urn_white', 'urn', mat='limewash', h=0.65)


@item('iron_lantern')
def iron_lantern(k, drop=0.7):
    """Moorish hanging lantern of black iron and frosted glass."""
    k.tube([(0, 0, 0), (0, -drop, 0)], 0.006, 'black_metal', seg=6)
    k.cyl(0, -0.02, 0, 0.05, 0.02, 'black_metal', seg=12)
    n = 6
    prof = [(0.03, 0), (0.15, -0.12), (0.17, -0.18), (0.13, -0.46), (0.05, -0.54)]
    for i in range(n):
        a, b = i * 2 * math.pi / n, (i + 1) * 2 * math.pi / n
        k.tube([(math.cos(a) * r, -drop + y, math.sin(a) * r) for r, y in prof], 0.008, 'black_metal', seg=5)
        for (r0, y0), (r1, y1) in zip(prof[1:], prof[2:]):
            k.quad((math.cos(a) * r0 * 0.96, -drop + y0, math.sin(a) * r0 * 0.96), (math.cos(b) * r0 * 0.96, -drop + y0, math.sin(b) * r0 * 0.96),
                   (math.cos(b) * r1 * 0.96, -drop + y1, math.sin(b) * r1 * 0.96), (math.cos(a) * r1 * 0.96, -drop + y1, math.sin(a) * r1 * 0.96), 'glass_frost')
        for r, y in prof[1:4]:
            k.tube([(math.cos(a) * r, -drop + y, math.sin(a) * r), (math.cos(b) * r, -drop + y, math.sin(b) * r)], 0.007, 'black_metal', seg=5)
    k.ball(0, -drop - 0.3, 0, 0.05, 'glow', seg=10, sy=1.4)
    k.lamp(0, -drop - 0.32, 0, power=70, radius=0.14)


variant('iron_lantern_long', 'iron_lantern', drop=2.6)


@item('stone_column')
def stone_column(k, h=1.98, r=0.15):
    """Tuscan column: base mouldings, swelling shaft, ring and square capital."""
    k.box(-r * 1.4, 0, -r * 1.4, r * 1.4, 0.09, r * 1.4, 'travertine', r=0.008)
    k.lathe([(r * 1.36, 0.09), (r * 1.4, 0.115), (r * 1.36, 0.14), (r * 1.14, 0.155), (r * 1.14, 0.17), (r * 1.2, 0.185), (r * 1.14, 0.2),
             (r, 0.24), (r * 1.01, h * 0.36), (r * 0.95, h * 0.65), (r * 0.86, h - 0.3), (r * 0.98, h - 0.285), (r * 0.98, h - 0.265), (r * 0.86, h - 0.25),
             (r * 0.86, h - 0.18), (r * 1.0, h - 0.16), (r * 1.25, h - 0.09)], 'travertine', seg=28)
    k.box(-r * 1.4, h - 0.09, -r * 1.4, r * 1.4, h, r * 1.4, 'travertine', r=0.008)
    k.col(-r * 1.1, 0, -r * 1.1, r * 1.1, h, r * 1.1, True)


variant('stone_column_tall', 'stone_column', h=2.5, r=0.115)
