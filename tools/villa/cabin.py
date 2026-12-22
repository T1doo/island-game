"""Furniture for the cliff cabin: hearth, sauna, hanging chair, firewood, chandelier. Same rules as decor.py."""
import math
import random

from kit import item, variant


@item('hearth_fire')
def hearth_fire(k):
    """Burning logs on an iron grate, for the inside of a chimney opening (0.9 m wide)."""
    for z in (-0.12, 0.12):
        k.tube([(-0.34, 0.09, z), (0.34, 0.09, z)], 0.012, 'black_metal', seg=6)
        for x in (-0.3, 0.3):
            k.tube([(x, 0.0, z), (x, 0.16, z)], 0.012, 'black_metal', seg=6)
    rnd = random.Random(3)
    for (x, y, z, a, L, r) in ((0.0, 0.15, 0.1, 4, 0.62, 0.055), (0.03, 0.15, -0.1, -6, 0.58, 0.06), (-0.02, 0.25, 0.0, 14, 0.52, 0.05), (0.05, 0.33, 0.02, -24, 0.4, 0.04)):
        with k.push(x, y, z, yaw=a):
            k.cyl(-L / 2, 0, 0, r, L, 'charred', seg=10, axis='x', bev=0.008)
            k.cyl(-L / 2 - 0.002, 0, 0, r * 0.8, L + 0.004, 'larch', seg=10, axis='x')
    for i in range(26):
        k.ball(rnd.uniform(-0.3, 0.3), 0.06 + rnd.uniform(0, 0.03), rnd.uniform(-0.15, 0.15), rnd.uniform(0.018, 0.04), 'ember' if i % 3 else 'charred', seg=6, sy=0.7)
    for i in range(9):                                      # flame tongues
        x, z = rnd.uniform(-0.22, 0.22), rnd.uniform(-0.07, 0.07)
        h, w, a = rnd.uniform(0.16, 0.38), rnd.uniform(0.04, 0.07), rnd.uniform(0, 3.1)
        rows = []
        for j in range(6):
            u = j / 5
            ww = w * math.sin(math.pi * (0.18 + 0.82 * u)) ** 0.8
            cx, cz = x + 0.03 * math.sin(u * 5 + i), z
            rows.append([(cx - math.cos(a) * ww, 0.2 + h * u, cz - math.sin(a) * ww), (cx + math.cos(a) * ww, 0.2 + h * u, cz + math.sin(a) * ww)])
        k.strip(rows, 'ember')
        k.strip([list(reversed(r)) for r in rows], 'ember')
    k.lamp(0, 0.42, 0.25, power=70, color=(1.0, 0.52, 0.2), radius=0.18)


@item('fire_tools')
def fire_tools(k):
    k.cyl(0, 0, 0, 0.11, 0.02, 'black_metal', seg=20, bev=0.006)
    k.tube([(0, 0.02, 0), (0, 0.72, 0)], 0.009, 'black_metal', seg=6)
    k.tube([(-0.09, 0.62, 0), (0.09, 0.62, 0)], 0.006, 'black_metal', seg=6)
    for i, x in enumerate((-0.08, 0.0, 0.08)):
        z = 0.03
        k.tube([(x, 0.14, z), (x, 0.66, z)], 0.006, 'black_metal', seg=6)
        k.cyl(x, 0.64, z, 0.012, 0.09, 'brass', seg=8)
        if i == 0:
            k.box(x - 0.045, 0.06, z - 0.006, x + 0.045, 0.17, z + 0.006, 'black_metal', r=0.004)
        elif i == 2:
            for j in range(5):
                k.tube([(x, 0.18, z), (x + (j - 2) * 0.014, 0.06, z)], 0.007, 'rattan', seg=4)


@item('log_stack')
def log_stack(k, w=1.5, h=1.1, seed=4):
    """Split firewood in a dark steel rack."""
    d = 0.36
    for x in (-w / 2, w / 2):
        for z in (-d / 2 + 0.03, d / 2 - 0.03):
            k.box(x - 0.015, 0, z - 0.015, x + 0.015, h + 0.08, z + 0.015, 'black_metal', r=0.004)
        k.box(x - 0.015, h + 0.05, -d / 2 + 0.03, x + 0.015, h + 0.08, d / 2 - 0.03, 'black_metal')
    for z in (-d / 2 + 0.03, d / 2 - 0.03):
        k.box(-w / 2, 0.06, z - 0.015, w / 2, 0.09, z + 0.015, 'black_metal')
    rnd = random.Random(seed)
    y, row = 0.09, 0
    while y < h - 0.08:
        r = 0.062
        n = int((w - 0.06) / (2 * r))
        for i in range(n):
            x = -w / 2 + 0.03 + r + i * (w - 0.06 - 2 * r) / max(1, n - 1) + (0 if row % 2 else rnd.uniform(-0.01, 0.01))
            rr = r * rnd.uniform(0.82, 1.0)
            dz = rnd.uniform(-0.025, 0.025)
            with k.push(x, y + r, 0, roll=rnd.uniform(0, 90)):
                k.cyl(0, 0, -d / 2 + dz, rr, d, 'charred' if rnd.random() < 0.35 else 'walnut', seg=7, axis='z')
                k.cyl(0, 0, -d / 2 + dz - 0.002, rr * 0.88, d + 0.004, 'larch', seg=7, axis='z')
        y += 2 * r * 0.93
        row += 1
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)


variant('log_stack_low', 'log_stack', w=0.9, h=0.5, seed=8)


@item('sauna_bench')
def sauna_bench(k, w=2.3):
    """Two-tier larch bench with a backrest; the front faces +z."""
    for (z0, z1, y) in ((-0.62, 0.0, 0.9), (0.0, 0.5, 0.45)):
        n = 6 if y > 0.6 else 5
        g = (z1 - z0) / n
        for i in range(n):
            k.box(-w / 2, y - 0.03, z0 + i * g + 0.008, w / 2, y, z0 + (i + 1) * g - 0.008, 'larch', r=0.006)
        for x in (-w / 2 + 0.06, 0, w / 2 - 0.06):
            k.box(x - 0.025, y - 0.1, z0 + 0.03, x + 0.025, y - 0.03, z1 - 0.03, 'larch')
            k.box(x - 0.025, 0, z1 - 0.08, x + 0.025, y - 0.1, z1 - 0.03, 'larch')
    for i in range(3):
        k.box(-w / 2, 1.12 + i * 0.13, -0.6, w / 2, 1.21 + i * 0.13, -0.57, 'larch', r=0.005)
    k.box(-w / 2 + 0.2, 0.9, -0.5, -w / 2 + 0.68, 0.925, -0.05, 'linen_white', r=0.01)
    k.cyl(w / 2 - 0.3, 0.45, 0.24, 0.13, 0.2, 'larch', seg=16, r2=0.15)
    k.tube([(w / 2 - 0.3, 0.52, 0.24), (w / 2 - 0.12, 0.78, 0.2)], 0.01, 'walnut', seg=6)
    k.cyl(w / 2 - 0.3, 0.64, 0.24, 0.128, 0.006, 'glass_frost', seg=16)
    for x in (-0.55, 0.45):
        k.seat('chair', x, 0.9, -0.04, 0, '坐下蒸桑拿')
    k.col(-w / 2, 0, -0.62, w / 2, 0.9, 0.0)
    k.col(-w / 2, 0, 0.0, w / 2, 0.45, 0.5)


@item('sauna_stove')
def sauna_stove(k):
    """Black stove heaped with stones, larch guard rail."""
    k.box(-0.24, 0.08, -0.22, 0.24, 0.62, 0.22, 'black_metal', r=0.015)
    k.box(-0.16, 0.16, 0.215, 0.16, 0.4, 0.228, 'ember', r=0.006)
    for i in range(5):
        k.box(-0.17 + i * 0.075, 0.15, 0.226, -0.145 + i * 0.075, 0.41, 0.236, 'black_metal')
    for x in (-0.19, 0.19):
        for z in (-0.17, 0.17):
            k.box(x - 0.02, 0, z - 0.02, x + 0.02, 0.08, z + 0.02, 'black_metal')
    rnd = random.Random(5)
    for i in range(34):
        k.ball(rnd.uniform(-0.19, 0.19), 0.64 + rnd.uniform(0, 0.12), rnd.uniform(-0.17, 0.17), rnd.uniform(0.045, 0.075), 'marble_black' if i % 3 else 'concrete', seg=7, sy=0.75)
    k.cyl(0, 0.62, -0.14, 0.055, 1.9, 'black_metal', seg=14)
    for (a, b) in (((-0.36, 0.34), (0.36, 0.34)), ((-0.36, -0.24), (-0.36, 0.34)), ((0.36, -0.24), (0.36, 0.34))):
        for y in (0.4, 0.78):
            k.box(min(a[0], b[0]) - 0.02, y, min(a[1], b[1]) - 0.02, max(a[0], b[0]) + 0.02, y + 0.06, max(a[1], b[1]) + 0.02, 'larch', r=0.006)
    for x in (-0.36, 0.36):
        k.box(x - 0.02, 0, 0.32, x + 0.02, 0.84, 0.36, 'larch')
    k.lamp(0, 0.35, 0.5, power=14, color=(1.0, 0.45, 0.15), radius=0.1)
    k.col(-0.38, 0, -0.26, 0.38, 0.95, 0.38)


@item('egg_chair')
def egg_chair(k, drop=2.79):
    """Woven cocoon chair on a rope from a beam `drop` above its floor."""
    cy, rx, ry, rz = 1.06, 0.5, 0.66, 0.44
    k.tube([(0, drop, 0), (0, cy + ry, 0)], 0.014, 'linen', seg=8)
    k.cyl(0, cy + ry - 0.02, 0, 0.035, 0.05, 'black_metal', seg=12)

    def shell(t, a):                       # t: 0 top .. 1 bottom, a: angle; the opening faces +z
        s = math.sin(math.pi * t)
        return (math.sin(a) * rx * s, cy + math.cos(math.pi * t) * ry, -math.cos(a) * rz * s)
    for i in range(21):                    # ribs
        a = -2.05 + 4.1 * i / 20
        k.tube([shell(0.03 + 0.94 * j / 12, a) for j in range(13)], 0.008, 'rattan', seg=5)
    for j in range(1, 15):                 # weave
        t = 0.06 + 0.88 * j / 15
        lim = 2.05
        k.tube([shell(t, -lim + 2 * lim * i / 16) for i in range(17)], 0.0075, 'rattan', seg=5)
    for a in (-2.05, 2.05):
        k.tube([shell(0.02 + 0.96 * j / 14, a) for j in range(15)], 0.02, 'rattan', seg=8)
    k.pillow(0, 0.62, 0.02, 0.78, 0.74, 0.2, 'linen_white', pitch=90, plump=0.5)
    k.pillow(0, 0.98, -0.26, 0.7, 0.62, 0.17, 'linen_white', pitch=-14)
    k.pillow(0.12, 0.88, -0.1, 0.36, 0.36, 0.13, 'teal_fabric', yaw=-14, pitch=-18)
    k.seat('chair', 0, 0.66, 0.3, 0, '坐进吊椅')
    k.col(-0.46, 0, -0.42, 0.46, 1.7, 0.3)


@item('chandelier_ring')
def chandelier_ring(k, drop=1.6, r=0.85):
    """Iron hoop with twelve candle lamps on chains (origin at the beam it hangs from)."""
    seg = 40
    for (y, rr) in ((-drop, r), (-drop + 0.07, r)):
        k.tube([(math.cos(i * 2 * math.pi / seg) * rr, y, math.sin(i * 2 * math.pi / seg) * rr) for i in range(seg + 1)], 0.012, 'black_metal', seg=6)
    for i in range(20):
        a = i * 2 * math.pi / 20
        k.tube([(math.cos(a) * r, -drop, math.sin(a) * r), (math.cos(a) * r, -drop + 0.07, math.sin(a) * r)], 0.006, 'black_metal', seg=5)
    for i in range(4):
        a = i * math.pi / 2 + 0.3
        k.tube([(math.cos(a) * r, -drop + 0.07, math.sin(a) * r), (0, -0.25, 0)], 0.005, 'black_metal', seg=5)
    k.tube([(0, -0.25, 0), (0, 0, 0)], 0.01, 'black_metal', seg=6)
    k.cyl(0, -0.03, 0, 0.07, 0.03, 'black_metal', seg=16)
    for i in range(12):
        a = i * math.pi / 6
        x, z = math.cos(a) * r, math.sin(a) * r
        k.cyl(x, -drop + 0.07, z, 0.045, 0.015, 'brass', seg=12, r2=0.055)
        k.cyl(x, -drop + 0.085, z, 0.018, 0.1, 'white', seg=10)
        k.ball(x, -drop + 0.215, z, 0.026, 'glow', seg=10, sy=1.5)
    for i in range(3):
        a = i * 2.094
        k.lamp(math.cos(a) * r * 0.7, -drop + 0.2, math.sin(a) * r * 0.7, power=110, radius=0.35)


@item('sheepskin_rug')
def sheepskin_rug(k, s=1.0, seed=2):
    """Shaggy hide thrown on the floor or over a bench."""
    rnd = random.Random(seed)
    n = 28
    out = []
    for i in range(n):
        a = i * 2 * math.pi / n
        r = 1 + 0.16 * math.cos(4 * a) + 0.05 * math.sin(7 * a + 1) + rnd.uniform(-0.03, 0.03)
        out.append((math.cos(a) * 0.62 * r * s, math.sin(a) * 0.42 * r * s))
    out.reverse()                                # so that the fleece faces up
    rows = []
    for (q, y) in ((1.02, 0.004), (0.96, 0.035), (0.6, 0.045), (0.02, 0.042)):
        rows.append([(x * q, y + (rnd.uniform(-0.006, 0.006) if 0.1 < q < 1 else 0), z * q) for x, z in out + out[:1]])
    k.strip(rows, 'sheepskin')


@item('floor_bed')
def floor_bed(k, w=1.5):
    """Low loft bed: larch platform, thick mattress, quilt and pillows. Head at -z."""
    L = 2.1
    k.box(-w / 2 - 0.1, 0, -L / 2 - 0.05, w / 2 + 0.1, 0.16, L / 2 + 0.08, 'larch', r=0.01)
    k.box(-w / 2, 0.16, -L / 2, w / 2, 0.36, L / 2, 'linen_white', r=0.05, seg=3)
    k.box(-w / 2 - 0.03, 0.25, -L / 2 + 0.62, w / 2 + 0.03, 0.42, L / 2 + 0.03, 'navy', r=0.05, seg=3)
    k.box(-w / 2 - 0.035, 0.3, -L / 2 + 0.6, w / 2 + 0.035, 0.435, -L / 2 + 0.86, 'linen', r=0.04, seg=3)
    for x in (-w / 4, w / 4):
        k.pillow(x, 0.45, -L / 2 + 0.28, w * 0.44, 0.42, 0.17, 'linen_white', pitch=78)
    k.pillow(0, 0.53, -L / 2 + 0.46, 0.4, 0.3, 0.13, 'coral_fabric', pitch=55)
    k.seat('lie', 0, 0.42, 0.05, 180, '躺下看星星')
    k.col(-w / 2 - 0.1, 0, -L / 2 - 0.05, w / 2 + 0.1, 0.4, L / 2 + 0.08)


@item('bar_counter')
def bar_counter(k, w=2.6):
    """Larch-fronted bar with a stone top, brass foot rail and shelves behind the front. Guests sit at +z."""
    k.box(-w / 2, 0.06, -0.28, w / 2, 1.02, 0.2, 'charred', r=0.004)
    n = int(w / 0.13)
    for i in range(n):
        x = -w / 2 + 0.02 + i * (w - 0.04) / n
        k.box(x, 0.08, 0.2, x + (w - 0.04) / n - 0.012, 1.0, 0.222, 'larch', r=0.005)
    k.box(-w / 2 - 0.05, 1.02, -0.32, w / 2 + 0.05, 1.075, 0.42, 'marble_black', r=0.008)
    k.tube([(-w / 2 + 0.1, 0.2, 0.34), (w / 2 - 0.1, 0.2, 0.34)], 0.018, 'brass', seg=10)
    for x in (-w / 2 + 0.2, 0, w / 2 - 0.2):
        k.tube([(x, 0.2, 0.22), (x, 0.2, 0.34)], 0.012, 'brass', seg=8)
    k.box(-w / 2 + 0.1, 1.0, 0.24, w / 2 - 0.1, 1.012, 0.26, 'glow', flat=True)
    k.lamp(0, 0.9, 0.5, power=18, radius=0.2)
    k.col(-w / 2 - 0.05, 0, -0.32, w / 2 + 0.05, 1.08, 0.4)


@item('back_bar')
def back_bar(k, w=2.4, seed=6):
    """Wall shelves with bottles and glasses, warm strip lights."""
    rnd = random.Random(seed)
    for y in (0.0, 0.42, 0.84):
        k.box(-w / 2, y, 0, w / 2, y + 0.035, 0.24, 'walnut', r=0.004)
        k.box(-w / 2 + 0.05, y - 0.008, 0.02, w / 2 - 0.05, y, 0.035, 'glow', flat=True)
        x = -w / 2 + 0.08
        while x < w / 2 - 0.08:
            if rnd.random() < 0.55:
                h, r = rnd.uniform(0.2, 0.28), rnd.uniform(0.03, 0.04)
                m = rnd.choice(('glass_frost', 'teal_fabric', 'walnut', 'brass', 'glass_frost', 'bronze'))
                k.lathe([(r, 0), (r, h * 0.6), (r * 0.35, h * 0.76), (r * 0.32, h), (0, h)], m, x=x, z=0.12, y=y + 0.036, seg=10)
                x += r * 2 + 0.03
            else:
                k.lathe([(0.028, 0), (0.005, 0.01), (0.005, 0.07), (0.036, 0.1), (0.034, 0.17), (0.031, 0.17), (0.03, 0.105)], 'glass_frost', x=x, z=0.12, y=y + 0.036, seg=10, close=False)
                x += 0.1
    for x in (-w / 2, w / 2 - 0.03):
        k.box(x, -0.1, 0, x + 0.03, 1.15, 0.24, 'black_metal', r=0.003)
    k.lamp(0, 0.6, 0.35, power=26, radius=0.3)
