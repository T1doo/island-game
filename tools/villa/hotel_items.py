"""Kit items of the beach hotel (villa_hotel.py). They are packed into their own file (hotel_kit.glb), see build_kit.py."""
import math
import random

from decor import leaf_blade
from kit import item, variant


@item('shell_chandelier')
def shell_chandelier(k, rings=((1.35, 26, 0.0), (0.95, 20, 0.75), (0.55, 13, 1.45)), drop=1.3, seed=4):
    """Three hoops of hanging shell discs and glass drops for the lobby hall (origin at the ceiling)."""
    rnd = random.Random(seed)
    k.lathe([(0.42, 0), (0.42, -0.03), (0.38, -0.06), (0, -0.06)], 'brass', seg=32)
    for (r, n, down) in rings:
        y = -drop - down
        k.tube([(math.cos(i * math.pi / 20) * r, y, math.sin(i * math.pi / 20) * r) for i in range(41)], 0.018, 'brass', seg=6, cap=False)
        for i in range(4):
            a = i * math.pi / 2 + r
            k.tube([(math.cos(a) * 0.32, -0.05, math.sin(a) * 0.32), (math.cos(a) * r, y, math.sin(a) * r)], 0.004, 'brass', seg=4, cap=False)
        for i in range(n):
            a = i * 2 * math.pi / n
            x, z = math.cos(a) * r, math.sin(a) * r
            q = y - 0.02
            for j in range(3 + (i % 2)):
                s = rnd.uniform(0.04, 0.055)
                k.tube([(x, q, z), (x, q - 0.05, z)], 0.0025, 'brass', seg=3, cap=False)
                with k.push(x, q - 0.05 - s, z, yaw=-math.degrees(a) + 90 + rnd.uniform(-25, 25)):
                    k.ball(0, 0, 0, s, 'ceramic' if (i + j) % 3 else 'glass_frost', seg=8, sz=0.16)
                q -= 0.05 + 2 * s
        for i in range(max(4, n // 3)):
            a = (i + 0.5) * 2 * math.pi / max(4, n // 3)
            k.ball(math.cos(a) * r * 0.86, y - 0.07, math.sin(a) * r * 0.86, 0.05, 'glow', seg=10)
        k.lamp(0, y - 0.3, 0, power=95, radius=r * 0.6)


@item('wave_relief', w=4.4, h=1.7)
def wave_relief(k, w=4.4, h=1.7):
    """Carved timber waves with brass crests, for the wall behind the reception (back on z = 0, origin at its centre)."""
    k.box(-w / 2, -h / 2, 0, w / 2, h / 2, 0.03, 'walnut', r=0.006, seg=1)
    n = 44
    for j in range(7):
        base, depth = h / 2 - 0.22 - j * (h - 0.3) / 7, 0.04 + 0.014 * j
        amp, phase = 0.055 + 0.012 * j, j * 1.1

        def top(i, base=base, amp=amp, phase=phase):
            u = i / n
            return base + amp * (math.sin(u * 9.5 + phase) + 0.45 * math.sin(u * 21 + phase * 1.7))
        xs = [-w / 2 + 0.04 + (w - 0.08) * i / n for i in range(n + 1)]
        mat = ('oak', 'teak', 'walnut')[j % 3]
        k.strip([[(x, -h / 2 + 0.04, depth) for x in xs], [(x, top(i), depth) for i, x in enumerate(xs)]], mat)
        k.strip([[(x, top(i), depth) for i, x in enumerate(xs)], [(x, top(i), depth - 0.02) for i, x in enumerate(xs)]], mat)
        k.tube([(x, top(i), depth) for i, x in enumerate(xs)], 0.006, 'brass', seg=4)
    k.ball(w * 0.28, h / 2 - 0.27, 0.04, 0.16, 'brass', seg=22, sz=0.12)


@item('pool_table')
def pool_table(k):
    """Billiard table with balls racked for the break, two cues leaning in a stand at its end."""
    w, d = 2.5, 1.35
    k.box(-w / 2 + 0.12, 0.62, -d / 2 + 0.12, w / 2 - 0.12, 0.78, d / 2 - 0.12, 'teal_fabric')
    k.box(-w / 2 + 0.06, 0.5, -d / 2 + 0.06, w / 2 - 0.06, 0.74, d / 2 - 0.06, 'walnut', r=0.01, seg=1)
    for (x0, z0, x1, z1) in ((-w / 2, -d / 2, w / 2, -d / 2 + 0.12), (-w / 2, d / 2 - 0.12, w / 2, d / 2), (-w / 2, -d / 2 + 0.12, -w / 2 + 0.12, d / 2 - 0.12), (w / 2 - 0.12, -d / 2 + 0.12, w / 2, d / 2 - 0.12)):
        k.box(x0, 0.7, z0, x1, 0.83, z1, 'walnut', r=0.012, seg=2)
    for (x0, z0, x1, z1) in ((-w / 2 + 0.2, -d / 2 + 0.12, -0.08, -d / 2 + 0.16), (0.08, -d / 2 + 0.12, w / 2 - 0.2, -d / 2 + 0.16), (-w / 2 + 0.2, d / 2 - 0.16, -0.08, d / 2 - 0.12), (0.08, d / 2 - 0.16, w / 2 - 0.2, d / 2 - 0.12),
                             (-w / 2 + 0.12, -d / 2 + 0.2, -w / 2 + 0.16, d / 2 - 0.2), (w / 2 - 0.16, -d / 2 + 0.2, w / 2 - 0.12, d / 2 - 0.2)):
        k.box(x0, 0.775, z0, x1, 0.815, z1, 'teal_fabric', r=0.006, seg=1)
    for x in (-w / 2 + 0.14, 0, w / 2 - 0.14):
        for z in (-d / 2 + 0.13, d / 2 - 0.13):
            k.cyl(x, 0.776, z, 0.058, 0.006, 'black', seg=16)
            k.lathe([(0.058, 0.0), (0.066, 0.0), (0.066, 0.055), (0.058, 0.055)], 'brass', x=x, y=0.782, z=z, seg=16)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.lathe([(0.075, 0), (0.08, 0.03), (0.045, 0.09), (0.07, 0.3), (0.085, 0.42), (0.085, 0.52), (0, 0.52)], 'walnut', x=sx * (w / 2 - 0.25), z=sz * (d / 2 - 0.22), seg=16)
    cols = ('food_orange', 'navy', 'food_berry', 'food_green', 'black', 'coral_fabric', 'teal_fabric', 'food_bread')
    i = 0
    for row in range(5):
        for q in range(row + 1):
            k.ball(0.5 + row * 0.05, 0.807, (q - row / 2) * 0.058, 0.0285, cols[(i * 3) % 8] if i != 4 else 'black', seg=12)
            i += 1
    k.ball(-0.62, 0.807, 0.05, 0.0285, 'ceramic', seg=12)
    k.tube([(-0.7, 0.835, 0.06), (-2.0, 0.9, 0.36)], 0.008, 'oak', seg=8, r_end=0.014)
    k.col(-w / 2, 0, -d / 2, w / 2, 0.83, d / 2)


@item('canopy_bed')
def canopy_bed(k, w=2.0, L=2.15):
    """Four-poster for the suites: teak posts, sheer curtains tied back, white linen (head at -z like the other beds)."""
    H = 2.3
    z0, z1 = -L / 2 - 0.04, L / 2 + 0.04
    k.box(-w / 2 - 0.06, 0.14, z0, w / 2 + 0.06, 0.34, z1, 'teak', r=0.01, seg=1)
    k.box(-w / 2 + 0.02, 0.32, -L / 2 + 0.03, w / 2 - 0.02, 0.54, L / 2, 'linen_white', r=0.05, seg=3)
    k.box(-w / 2 - 0.02, 0.36, -0.42, w / 2 + 0.02, 0.6, L / 2 + 0.03, 'linen_white', r=0.055, seg=3)
    k.box(-w / 2 - 0.03, 0.42, 0.42, w / 2 + 0.03, 0.615, L / 2 + 0.035, 'teal_fabric', r=0.05, seg=3)
    k.box(-w / 2 - 0.025, 0.4, -0.5, w / 2 + 0.025, 0.612, -0.32, 'linen', r=0.04, seg=2)
    k.box(-w / 2 - 0.04, 0.3, z0 - 0.02, w / 2 + 0.04, 1.3, z0 + 0.06, 'rattan', r=0.02, seg=1)
    k.box(-w / 2 - 0.06, 1.28, z0 - 0.03, w / 2 + 0.06, 1.35, z0 + 0.07, 'teak', r=0.01, seg=1)
    for sx in (-1, 1):
        k.pillow(sx * 0.48, 0.79, -L / 2 + 0.2, 0.82, 0.46, 0.2, 'linen_white', pitch=-24)
        k.pillow(sx * 0.46, 0.76, -L / 2 + 0.38, 0.66, 0.4, 0.17, 'sand_fabric', pitch=-28)
        for z in (z0, z1):
            x = sx * (w / 2 + 0.06)
            k.box(x - 0.04, 0, z - 0.04, x + 0.04, H, z + 0.04, 'teak', r=0.008, seg=1)
            k.lathe([(0.03, 0), (0.05, 0.03), (0.03, 0.07), (0, 0.09)], 'brass', x=x, y=H, z=z, seg=10)
        k.box(sx * (w / 2 + 0.06) - 0.025, H - 0.07, z0, sx * (w / 2 + 0.06) + 0.025, H - 0.01, z1, 'teak')
        for (z, s) in ((z0 + 0.06, 1), (z1 - 0.06, -1)):                     # curtains, gathered at the waist
            rows = []
            for (y, spread, out) in ((H - 0.06, 0.44, 0.0), (1.7, 0.36, 0.0), (1.12, 0.13, 0.03), (0.6, 0.2, 0.02), (0.05, 0.3, 0.0)):
                rows.append([(sx * (w / 2 + 0.06 + 0.03 * math.sin(i * 1.9) + out), y, z + s * spread * i / 14) for i in range(15)])
            k.strip(rows, 'sheer')
            k.lathe([(0.05, -0.025), (0.062, 0), (0.05, 0.025)], 'brass', x=sx * (w / 2 + 0.09), y=1.12, z=z + s * 0.07, seg=12, close=False)
    for z in (z0, z1):
        k.box(-w / 2 - 0.06, H - 0.07, z - 0.025, w / 2 + 0.06, H - 0.01, z + 0.025, 'teak')
    k.pillow(0, 0.75, -L / 2 + 0.52, 0.5, 0.3, 0.14, 'coral_fabric', pitch=-32)
    k.seat('lie', -0.48, 0.6, 0.1, 180, '躺到床上')
    k.seat('lie', 0.48, 0.6, 0.1, 180, '躺到床上')
    k.col(-w / 2 - 0.1, 0, z0, w / 2 + 0.1, 0.6, z1)


@item('hanging_chair')
def hanging_chair(k):
    """Rattan egg chair on a curved steel stand, with a deep cushion."""
    k.lathe([(0.52, 0), (0.52, 0.025), (0.47, 0.035), (0, 0.035)], 'black_metal', seg=30)
    k.tube([(0, 0.03, -0.42), (0, 0.6, -0.6), (0, 1.3, -0.62), (0, 1.8, -0.45), (0, 1.98, -0.15), (0, 1.95, 0.04)], 0.028, 'black_metal', seg=10)
    k.tube([(0, 1.95, 0.02), (0, 1.8, 0.02)], 0.01, 'brass', seg=6)
    # the shell: an egg open to the front
    R, rows = 0.52, []
    for i in range(13):
        t = i / 12
        el = math.pi * (0.03 + 0.94 * t)
        r = R * math.sin(el) ** 0.8
        y = 1.12 + 0.7 * math.cos(el)
        gap = 0.62 + 0.5 * max(0.0, math.sin(el) - 0.35)
        rows.append([(math.sin(a) * r, y, -math.cos(a) * r * 0.92 + 0.02) for a in [(-math.pi + gap) + (2 * math.pi - 2 * gap) * j / 22 for j in range(23)]])
    k.strip(rows, 'rattan')
    k.strip([[(p[0] * 0.965, p[1], p[2] * 0.965) for p in reversed(q)] for q in rows], 'rattan')
    for s in (0, -1):
        k.tube([q[s] for q in rows], 0.018, 'rattan', seg=6)
    k.lathe([(0.0, 0.0), (0.3, 0.02), (0.4, 0.09), (0.36, 0.17), (0, 0.19)], 'linen_white', y=0.52, z=0.02, seg=24)
    k.pillow(0, 0.94, -0.26, 0.56, 0.5, 0.18, 'linen_white', pitch=-12)
    k.pillow(0.13, 0.86, -0.12, 0.34, 0.32, 0.13, 'coral_fabric', yaw=-14, pitch=-16)
    k.seat('chair', 0, 0.68, 0.26, 0, '坐到吊椅上')
    k.col(-0.5, 0, -0.55, 0.5, 1.3, 0.4)


@item('cabana')
def cabana(k, cloth='linen_white', cushion='teal_fabric'):
    """Poolside cabana: a teak frame with a canvas roof, curtains at the corners and a double lounger (open to +z)."""
    W, D, H = 2.5, 2.2, 2.35
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * W / 2, sz * D / 2
            k.box(x - 0.05, 0, z - 0.05, x + 0.05, H, z + 0.05, 'teak', r=0.008, seg=1)
            k.col(x - 0.08, 0, z - 0.08, x + 0.08, H, z + 0.08)
            rows = []
            for (y, spread) in ((H - 0.08, 0.5), (1.6, 0.4), (1.15, 0.12), (0.7, 0.2), (0.06, 0.32)):
                rows.append([(x + 0.045 * math.sin(i * 2.0), y, z - sz * (0.06 + spread * i / 14)) for i in range(15)])
            k.strip(rows, cloth)
            k.lathe([(0.055, -0.02), (0.065, 0), (0.055, 0.02)], 'brass', x=x, y=1.15, z=z - sz * 0.12, seg=10, close=False)
        k.box(sx * W / 2 - 0.035, H - 0.1, -D / 2, sx * W / 2 + 0.035, H, D / 2, 'teak')
    for sz in (-1, 1):
        k.box(-W / 2, H - 0.1, sz * D / 2 - 0.035, W / 2, H, sz * D / 2 + 0.035, 'teak')
    n = 14                                                       # canvas: a shallow tent with a scalloped valance
    rows = []
    for i in range(n + 1):
        z = -D / 2 - 0.1 + (D + 0.2) * i / n
        rows.append([(x, H + 0.03 + 0.34 * (1 - abs(x) / (W / 2 + 0.1)) * (1 - 0.35 * abs(z) / (D / 2)) - 0.02 * math.sin(i * math.pi / 2) ** 2, z) for x in [(-W / 2 - 0.1) + (W + 0.2) * j / 12 for j in range(13)]])
    k.strip(rows, cloth)
    for sz in (-1, 1):
        z = sz * (D / 2 + 0.1)
        edge = [(-W / 2 - 0.1) + (W + 0.2) * j / 40 for j in range(41)]
        tops = [H + 0.03 + 0.34 * (1 - abs(x) / (W / 2 + 0.1)) * (1 - 0.35 * abs(z) / (D / 2)) for x in edge]
        k.strip([[(x, y, z) for x, y in zip(edge, tops)], [(x, H - 0.13 - 0.06 * abs(math.sin(j * math.pi / 5)), z) for j, x in enumerate(edge)]], cloth)
    k.box(-0.98, 0.1, -0.95, 0.98, 0.3, 0.98, 'teak', r=0.01, seg=1)
    for sx in (-1, 1):
        for z in (-0.85, 0.85):
            k.box(sx * 0.9 - 0.04, 0, z - 0.04, sx * 0.9 + 0.04, 0.12, z + 0.04, 'teak')
        k.box(sx * 0.49 - 0.47, 0.3, -0.92, sx * 0.49 + 0.47, 0.44, 0.96, cloth, r=0.045, seg=2)
        k.pillow(sx * 0.48, 0.62, -0.76, 0.76, 0.44, 0.17, cushion, pitch=-26)
        k.pillow(sx * 0.44, 0.58, -0.56, 0.5, 0.32, 0.14, 'sand_fabric', pitch=-34)
        k.seat('lounge', sx * 0.48, 0.44, -0.1, 0, '躺到凉亭里')
    k.box(-0.3, 0.44, 0.55, 0.3, 0.46, 0.85, 'teak', r=0.006, seg=1)
    k.lathe([(0.03, 0), (0.035, 0.1), (0.03, 0.1), (0.026, 0.01), (0, 0.01)], 'glass', x=-0.14, y=0.46, z=0.7, seg=12)
    k.lathe([(0.026, 0.008), (0.03, 0.08), (0, 0.08)], 'food_orange', x=-0.14, y=0.46, z=0.7, seg=12)
    k.box(0.03, 0.46, 0.6, 0.23, 0.485, 0.78, 'coral_fabric', r=0.008, seg=1)
    k.lamp(0, H - 0.25, 0, power=26, radius=0.25)
    k.col(-0.98, 0, -0.95, 0.98, 0.44, 0.98)


variant('cabana_coral', 'cabana', cushion='coral_fabric')


@item('buffet', w=3.2)
def buffet(k, w=3.2, d=0.8, seed=6):
    """Breakfast buffet: breads under a cloche, tiers of fruit, juices, jars of cereal (guests stand on +z)."""
    rnd = random.Random(seed)
    k.box(-w / 2, 0.08, -d / 2 + 0.03, w / 2, 0.86, d / 2 - 0.05, 'oak')
    n = round(w / 0.4)
    for i in range(n):
        x = -w / 2 + i * w / n
        k.box(x + 0.012, 0.12, d / 2 - 0.05, x + w / n - 0.012, 0.82, d / 2 - 0.035, 'oak', r=0.006, seg=1)
    k.box(-w / 2 + 0.04, 0, -d / 2 + 0.07, w / 2 - 0.04, 0.08, d / 2 - 0.1, 'black_metal')
    k.box(-w / 2 - 0.02, 0.86, -d / 2, w / 2 + 0.02, 0.9, d / 2, 'marble', r=0.006, seg=1)
    y = 0.9
    # breads on a board, under a glass dome, and a basket of rolls
    k.box(-1.5, y, -0.26, -0.92, y + 0.025, 0.24, 'walnut', r=0.006, seg=1)
    for i in range(4):
        with k.push(-1.38 + i * 0.12, y + 0.07, -0.02, yaw=rnd.uniform(-12, 12)):
            k.ball(0, 0, 0, 0.05, 'food_bread', seg=12, sz=3.6, sy=0.85)
            for j in range(4):
                k.box(-0.03, 0.036, -0.12 + j * 0.07, 0.03, 0.045, -0.105 + j * 0.07, 'food_cream', r=0.004, seg=1)
    k.lathe([(0.17, 0), (0.2, 0.1), (0.21, 0.11), (0.19, 0.11), (0.16, 0.015), (0, 0.015)], 'rattan', x=-0.68, y=y, z=0.0, seg=18)
    for i in range(9):
        a, r = i * 2.4, 0.1 * math.sqrt(i / 9)
        k.ball(-0.68 + math.cos(a) * r, y + 0.1 + 0.05 * (1 - r / 0.1), math.sin(a) * r, 0.048, 'food_bread', seg=10, sy=0.75)
    # fruit on three tiers
    k.tube([(0, y, -0.02), (0, y + 0.62, -0.02)], 0.008, 'brass', seg=8)
    for (yy, r) in ((0.03, 0.27), (0.25, 0.2), (0.45, 0.13)):
        k.lathe([(0.0, 0.0), (r * 0.8, 0.0), (r, 0.03), (r - 0.012, 0.032), (r * 0.78, 0.012), (0, 0.012)], 'ceramic', x=0, y=y + yy, z=-0.02, seg=28)
        m = round(r * 42)
        for i in range(m):
            a = i * 2.39996
            q = r * 0.78 * math.sqrt((i + 0.5) / m)
            s = rnd.uniform(0.026, 0.038)
            if q > 0.03:
                k.ball(math.cos(a) * q, y + yy + 0.012 + s, -0.02 + math.sin(a) * q, s, rnd.choice(('food_orange', 'food_berry', 'food_green', 'food_cream', 'food_orange')), seg=9)
    for i in range(6):
        a = i * 1.047
        leaf_blade(k, (0, y + 0.5, -0.02), (math.cos(a) * 0.09, y + 0.64, -0.02 + math.sin(a) * 0.09), 0.04, 'leaf', sag=0.03, n=3, side=(-math.sin(a), 0, math.cos(a)))
    # juices with taps, glasses, cereal jars
    for (x, m) in ((0.55, 'food_orange'), (0.82, 'food_berry'), (1.09, 'food_green')):
        k.box(x - 0.09, y, -0.14, x + 0.09, y + 0.09, 0.04, 'walnut', r=0.006, seg=1)
        k.lathe([(0.08, 0), (0.085, 0.02), (0.085, 0.26), (0.06, 0.3), (0, 0.3)], 'glass', x=x, y=y + 0.09, z=-0.05, seg=18)
        k.lathe([(0.076, 0.012), (0.079, 0.22), (0, 0.22)], m, x=x, y=y + 0.09, z=-0.05, seg=18)
        k.lathe([(0.07, 0.3), (0.07, 0.32), (0.015, 0.335), (0.02, 0.36), (0, 0.365)], 'brass', x=x, y=y + 0.09, z=-0.05, seg=16)
        k.tube([(x, y + 0.14, 0.03), (x, y + 0.14, 0.08), (x, y + 0.115, 0.085)], 0.008, 'brass', seg=6)
    for i in range(6):
        k.lathe([(0.026, 0), (0.032, 0.09), (0.029, 0.09), (0.023, 0.008), (0, 0.008)], 'glass', x=0.52 + i * 0.085, y=y, z=0.23, seg=12)
    for (x, m) in ((1.33, 'food_bread'), (1.48, 'food_choc')):
        k.lathe([(0.062, 0), (0.066, 0.02), (0.066, 0.2), (0.05, 0.225), (0, 0.225)], 'glass', x=x, y=y, z=-0.1, seg=14)
        k.lathe([(0.058, 0.008), (0.061, 0.15), (0, 0.158)], m, x=x, y=y, z=-0.1, seg=14)
        k.lathe([(0.052, 0.225), (0.052, 0.25), (0, 0.255)], 'walnut', x=x, y=y, z=-0.1, seg=14)
    for i in range(7):
        k.lathe([(0.06, 0), (0.12, 0.012), (0.12, 0.016), (0.06, 0.006), (0, 0.006)], 'ceramic', x=1.4, y=y + i * 0.012, z=0.2, seg=20)
    k.col(-w / 2, 0, -d / 2, w / 2, 0.92, d / 2)


@item('minibar')
def minibar(k):
    """Low cabinet of a guest room: glass-fronted fridge, kettle, cups and a coffee machine (back at -z)."""
    k.box(-0.55, 0.1, -0.24, 0.55, 0.8, 0.22, 'oak', r=0.006, seg=1)
    k.box(-0.51, 0, -0.2, 0.51, 0.1, 0.16, 'black_metal')
    k.box(-0.57, 0.8, -0.25, 0.57, 0.83, 0.24, 'marble', r=0.005, seg=1)
    k.box(-0.5, 0.15, 0.2, -0.02, 0.76, 0.225, 'black', r=0.005, seg=1)
    k.quad((-0.46, 0.19, 0.2265), (-0.06, 0.19, 0.2265), (-0.06, 0.72, 0.2265), (-0.46, 0.72, 0.2265), 'mirror')
    k.box(0.02, 0.15, 0.21, 0.5, 0.44, 0.228, 'oak', r=0.005, seg=1)
    k.box(0.02, 0.46, 0.21, 0.5, 0.76, 0.228, 'oak', r=0.005, seg=1)
    for y in (0.3, 0.61):
        k.tube([(0.18, y, 0.235), (0.18, y, 0.25), (0.34, y, 0.25), (0.34, y, 0.235)], 0.005, 'brass', seg=5)
    k.lathe([(0.075, 0), (0.08, 0.02), (0.07, 0.15), (0.05, 0.18), (0.012, 0.19), (0.016, 0.205), (0, 0.21)], 'steel', x=-0.36, y=0.83, z=-0.04, seg=20)
    k.tube([(-0.29, 0.98, -0.04), (-0.25, 0.97, -0.04), (-0.25, 0.88, -0.04), (-0.285, 0.86, -0.04)], 0.008, 'black', seg=6)
    k.box(0.16, 0.83, -0.18, 0.34, 1.1, 0.04, 'black', r=0.02, seg=2)
    k.box(0.18, 0.83, 0.02, 0.32, 0.85, 0.14, 'steel', r=0.004, seg=1)
    k.tube([(0.25, 0.99, 0.03), (0.25, 0.99, 0.08), (0.25, 0.96, 0.085)], 0.012, 'chrome', seg=8)
    k.box(-0.18, 0.83, -0.12, 0.1, 0.842, 0.1, 'walnut', r=0.004, seg=1)
    for (x, z) in ((-0.11, -0.04), (0.02, -0.04)):
        k.lathe([(0.024, 0), (0.034, 0.015), (0.038, 0.065), (0.034, 0.065), (0.03, 0.017), (0, 0.012)], 'ceramic', x=x, y=0.842, z=z, seg=16)
        k.tube([(x + 0.034, 0.895, z), (x + 0.058, 0.888, z), (x + 0.054, 0.866, z), (x + 0.032, 0.862, z)], 0.0045, 'ceramic', seg=5)
    k.col(-0.57, 0, -0.25, 0.57, 0.85, 0.24)


@item('suitcase')
def suitcase(k, mat='coral_fabric', seed=1):
    """Hard-shell cabin case standing by a wall, its handle half out."""
    k.box(-0.19, 0.05, -0.12, 0.19, 0.62, 0.12, mat, r=0.035, seg=3)
    for i in range(5):
        x = -0.13 + i * 0.065
        k.box(x - 0.012, 0.1, 0.118, x + 0.012, 0.57, 0.128, mat, r=0.004, seg=1)
    k.box(-0.193, 0.05, -0.006, 0.193, 0.623, 0.006, 'steel', r=0.003, seg=1)
    for sx in (-1, 1):
        k.tube([(sx * 0.09, 0.6, -0.09), (sx * 0.09, 0.86, -0.09)], 0.008, 'steel', seg=6)
        for z in (-0.08, 0.08):
            k.cyl(sx * 0.14, 0, z, 0.025, 0.05, 'black', seg=10)
    k.box(-0.105, 0.85, -0.105, 0.105, 0.88, -0.075, 'black', r=0.01, seg=1)
    k.tube([(-0.06, 0.62, 0.02), (-0.05, 0.655, 0.02), (0.05, 0.655, 0.02), (0.06, 0.62, 0.02)], 0.009, 'black', seg=6)


variant('suitcase_teal', 'suitcase', mat='teal_fabric')


@item('robes')
def robes(k):
    """Two bathrobes on brass hooks (back on z = 0, origin at the rail)."""
    k.box(-0.32, -0.03, 0, 0.32, 0.03, 0.02, 'walnut', r=0.005, seg=1)
    for (x, m) in ((-0.16, 'linen_white'), (0.17, 'linen_white')):
        k.tube([(x, 0.0, 0.02), (x, -0.01, 0.07), (x, 0.03, 0.08)], 0.007, 'brass', seg=6)
        rows = []
        for (y, w, d) in ((0.0, 0.03, 0.05), (-0.1, 0.11, 0.075), (-0.35, 0.14, 0.09), (-0.8, 0.155, 0.095), (-1.12, 0.17, 0.09)):
            rows.append([(x + w * math.sin(a), y, 0.075 + d * (0.55 + 0.45 * math.cos(a)) - 0.03 + 0.012 * math.sin(i * 2.2)) for i, a in enumerate([-math.pi * 0.62 + math.pi * 1.24 * q / 16 for q in range(17)])])
        k.strip(rows, m)
        k.box(x - 0.142, -0.5, 0.13, x + 0.142, -0.46, 0.168, 'sand_fabric', r=0.008, seg=1)
        k.tube([(x + 0.03, -0.48, 0.17), (x + 0.045, -0.62, 0.175), (x + 0.04, -0.76, 0.172)], 0.01, 'sand_fabric', seg=5)


@item('room_sign')
def room_sign(k):
    """Brass plate with a wave beside a guest room's door (back on z = 0, origin at its centre)."""
    k.box(-0.11, -0.15, 0, 0.11, 0.15, 0.012, 'walnut', r=0.006, seg=1)
    k.box(-0.095, -0.135, 0.011, 0.095, 0.135, 0.016, 'brass', r=0.003, seg=1)
    for j in range(3):
        k.tube([(-0.07 + i * 0.014, -0.05 + j * 0.035 + 0.012 * math.sin(i * 0.9 + j), 0.018) for i in range(11)], 0.004, 'walnut', seg=4)


@item('table_football')
def table_football(k):
    """Table football: eight chromed rods with wooden grips, twenty-two players in two colours, score beads, ball in the middle."""
    L, W = 1.36, 0.74
    k.box(-L / 2, 0.62, -W / 2, L / 2, 0.66, W / 2, 'walnut')
    k.box(-L / 2 + 0.05, 0.66, -W / 2 + 0.04, L / 2 - 0.05, 0.7, W / 2 - 0.04, 'teal_fabric')
    for s in (-1, 1):
        k.box(-L / 2, 0.6, s * (W / 2 - 0.02) - 0.02, L / 2, 0.92, s * (W / 2 - 0.02) + 0.02, 'oak', r=0.006, seg=1)
        for (a, b) in ((-W / 2 + 0.04, -0.11), (0.11, W / 2 - 0.04)):
            k.box(s * (L / 2 - 0.02) - 0.02, 0.6, a, s * (L / 2 - 0.02) + 0.02, 0.92, b, 'oak')
        k.box(s * (L / 2 - 0.02) - 0.02, 0.8, -0.11, s * (L / 2 - 0.02) + 0.02, 0.92, 0.11, 'oak')
        k.box(s * (L / 2 - 0.02) - 0.02, 0.6, -0.11, s * (L / 2 - 0.02) + 0.02, 0.7, 0.11, 'oak')
        k.box(s * (L / 2 + 0.03) - 0.04, 0.62, -0.13, s * (L / 2 + 0.03) + 0.04, 0.8, 0.13, 'black', r=0.01, seg=1)
        for z in (-W / 2 + 0.07, W / 2 - 0.07):
            k.box(s * (L / 2 - 0.08) - 0.045, 0.02, z - 0.045, s * (L / 2 - 0.08) + 0.045, 0.62, z + 0.045, 'walnut', r=0.008, seg=1)
            k.cyl(s * (L / 2 - 0.08), 0, z, 0.03, 0.02, 'black_metal', seg=12)
        k.box(s * (L / 2 - 0.08) - 0.02, 0.2, -W / 2 + 0.1, s * (L / 2 - 0.08) + 0.02, 0.28, W / 2 - 0.1, 'walnut')
        for i in range(8):
            k.ball(s * (0.2 + i * 0.03), 0.955, s * (W / 2 - 0.02), 0.012, 'coral_fabric' if s > 0 else 'navy', seg=8)
        k.tube([(s * 0.16, 0.955, s * (W / 2 - 0.02)), (s * 0.46, 0.955, s * (W / 2 - 0.02))], 0.003, 'chrome', seg=5)
        for x in (0.16, 0.46):
            k.cyl(s * x, 0.92, s * (W / 2 - 0.02), 0.007, 0.042, 'brass', seg=8)
    k.box(-0.004, 0.7, -W / 2 + 0.05, 0.004, 0.7015, W / 2 - 0.05, 'white')
    k.tube([(math.cos(i * math.pi / 12) * 0.11, 0.701, math.sin(i * math.pi / 12) * 0.11) for i in range(25)], 0.003, 'white', seg=4, cap=False)
    for i, (men, team) in enumerate(((1, 0), (2, 0), (3, 1), (5, 0), (5, 1), (3, 0), (2, 1), (1, 1))):
        x = -L / 2 + 0.12 + i * (L - 0.24) / 7
        s = 1 if team else -1
        off = (0.03, -0.045, 0.02, 0.01)[i % 4]
        k.tube([(x, 0.84, -W / 2 - 0.1 * (1 if s < 0 else 0.5) + off), (x, 0.84, W / 2 + 0.1 * (1 if s > 0 else 0.5) + off)], 0.007, 'chrome', seg=8)
        k.tube([(x, 0.84, s * (W / 2 + 0.09) + off), (x, 0.84, s * (W / 2 + 0.2) + off)], 0.016, 'black', seg=10, r_end=0.013)
        for q in range(men):
            z = off + ((q - (men - 1) / 2) * (0.56 / men))
            m = 'coral_fabric' if team else 'navy'
            k.box(x - 0.012, 0.785, z - 0.017, x + 0.012, 0.866, z + 0.017, m, r=0.005, seg=1)
            k.box(x - 0.008, 0.728, z - 0.012, x + 0.014, 0.79, z + 0.012, 'white', r=0.004, seg=1)
            k.ball(x, 0.883, z, 0.015, 'oak', seg=8)
    k.ball(0.03, 0.717, 0.06, 0.016, 'white', seg=10)
    k.col(-L / 2, 0, -W / 2, L / 2, 0.92, W / 2)


@item('dartboard')
def dartboard(k):
    """Dartboard in an open walnut cabinet with three darts stuck in it (back on z = 0, origin at the bull)."""
    k.box(-0.3, -0.3, 0, 0.3, 0.3, 0.02, 'black')
    for s in (-1, 1):
        k.box(s * 0.31 - 0.012, -0.32, 0, s * 0.31 + 0.012, 0.32, 0.1, 'walnut')
        k.box(-0.322, s * 0.31 - 0.012, 0, 0.322, s * 0.31 + 0.012, 0.1, 'walnut')
        with k.push(s * 0.322, 0, 0.1, yaw=s * 24):
            k.box(min(0, s * 0.3), -0.32, -0.008, max(0, s * 0.3), 0.32, 0.012, 'walnut', r=0.004, seg=1)
            k.box(min(s * 0.03, s * 0.27), -0.28, 0.012, max(s * 0.03, s * 0.27), 0.28, 0.014, 'black')
    zf = 0.052

    def ring(r0, r1, i, m):
        a0, a1 = (i - 0.5) * math.pi / 10, (i + 0.5) * math.pi / 10
        p = lambda r, a: (math.sin(a) * r, math.cos(a) * r, zf)
        k.quad(p(r0, a0), p(r0, a1), p(r1, a1), p(r1, a0), m)
    with k.push(0, 0, 0.02, pitch=90):
        k.cyl(0, 0, 0, 0.226, 0.03, 'black', seg=40)
    for i in range(20):
        d = i % 2
        ring(0.016, 0.099, i, 'black' if d else 'linen')
        ring(0.107, 0.162, i, 'black' if d else 'linen')
        for (a, b) in ((0.099, 0.107), (0.162, 0.17)):
            ring(a, b, i, 'coral_fabric' if d else 'teal_fabric')
        ring(0, 0.0065, i, 'coral_fabric')
        ring(0.0065, 0.016, i, 'teal_fabric')
        a = (i + 0.5) * math.pi / 10
        k.tube([(math.sin(a) * 0.016, math.cos(a) * 0.016, zf), (math.sin(a) * 0.17, math.cos(a) * 0.17, zf)], 0.0008, 'chrome', seg=3)
    for r in (0.016, 0.099, 0.107, 0.162, 0.17):
        k.tube([(math.sin(i * math.pi / 20) * r, math.cos(i * math.pi / 20) * r, zf) for i in range(41)], 0.0009, 'chrome', seg=3, cap=False)
    for (x, y, m) in ((0.02, 0.105, 'coral_fabric'), (-0.012, 0.102, 'coral_fabric'), (0.06, -0.05, 'teal_fabric')):
        k.tube([(x, y, zf - 0.01), (x + 0.004, y - 0.004, zf + 0.03)], 0.001, 'chrome', seg=5)
        k.tube([(x + 0.004, y - 0.004, zf + 0.03), (x + 0.01, y - 0.01, zf + 0.085)], 0.0035, 'brass', seg=7)
        k.tube([(x + 0.01, y - 0.01, zf + 0.085), (x + 0.015, y - 0.015, zf + 0.12)], 0.002, 'black', seg=5)
        for (u, w) in ((0.014, 0), (0, 0.014)):
            c = (x + 0.016, y - 0.016)
            for f in (1, -1):
                a, b = (c[0] - u * f, c[1] - w * f), (c[0] + u * f, c[1] + w * f)
                k.quad((a[0], a[1], zf + 0.115), (b[0], b[1], zf + 0.115), (b[0], b[1], zf + 0.15), (a[0], a[1], zf + 0.15), m)


@item('vine_trellis', w=1.7, h=3.1)
def vine_trellis(k, w=1.7, h=3.1, seed=21, mats=('petal_pink', 'coral_fabric', 'petal_pink')):
    """Teak lattice with a bougainvillea climbing out of a stone trough (the wall behind is z = 0)."""
    rnd = random.Random(seed)
    k.box(-w / 2 - 0.1, 0, 0.02, w / 2 + 0.1, 0.42, 0.5, 'concrete', r=0.02, seg=2)
    k.box(-w / 2 - 0.05, 0.4, 0.07, w / 2 + 0.05, 0.425, 0.45, 'soil')
    n = 5
    for i in range(n + 1):
        x = -w / 2 + i * w / n
        k.box(x - 0.018, 0.4, 0.04, x + 0.018, h, 0.065, 'teak')
    m = round((h - 0.6) / 0.36)
    for j in range(m + 1):
        y = 0.62 + j * (h - 0.72) / m
        k.box(-w / 2 - 0.05, y - 0.018, 0.065, w / 2 + 0.05, y + 0.018, 0.088, 'teak')
    for i in range(9):
        x = -w / 2 + (i + 0.5) * w / 9 * 0.9 + 0.08
        top = h * (0.72 + 0.32 * rnd.random())
        amp, ph = rnd.uniform(0.08, 0.2), rnd.uniform(0, 6)
        P = lambda t: (max(-w / 2 - 0.12, min(w / 2 + 0.12, x + math.sin(t * 5 + ph) * amp)), 0.42 + (top - 0.42) * t, 0.11 + 0.035 * math.sin(t * 9 + ph))
        k.tube([P(q / 10) for q in range(11)], 0.011, 'walnut', seg=5, r_end=0.003)
        steps = round(top / 0.085)
        for j in range(2, steps + 1):
            t = j / steps
            (px, py, pz) = P(t)
            for s in (-1, 1):
                a, q = rnd.uniform(-0.4, 0.8), rnd.uniform(0.09, 0.14)
                leaf_blade(k, (px, py, pz), (px + s * math.cos(a) * q, py + math.sin(a) * q * 0.7, pz + rnd.uniform(0.02, 0.09)), 0.062, 'leaf' if (i + j) % 3 else 'leaf_dark', sag=0.02, fold=0.3, n=2, side=(0, 0.3, 1))
            if t > 0.25 and (i + j) % 2 == 0:                       # clusters of three papery bracts
                cx, cy, cz = px + rnd.uniform(-0.09, 0.09), py + rnd.uniform(-0.03, 0.05), pz + 0.07
                r = rnd.uniform(0.06, 0.08)
                for b in range(5):
                    g = b * 2 * math.pi / 5 + j
                    leaf_blade(k, (cx, cy, cz), (cx + math.cos(g) * r, cy + math.sin(g) * r, cz + 0.03), 0.062, mats[(i + j) % 3], sag=-0.008, fold=0.25, n=2, side=(math.sin(g), -math.cos(g), 0.2))
                k.ball(cx, cy, cz + 0.022, 0.007, 'linen_white', seg=6)
    k.col(-w / 2 - 0.1, 0, 0.0, w / 2 + 0.1, 0.42, 0.5)


variant('vine_trellis_b', 'vine_trellis', w=1.7, h=2.8, seed=35, mats=('petal_white', 'petal_pink', 'petal_white'))
