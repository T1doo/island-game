"""Furniture for the house in the lagoon: stilts, spa, canopied beds, diving gear. Same rules as decor.py."""
import math
import random

from kit import HANGING, item, variant


@item('stilt', h=4.2)
def stilt(k, h=4.2, seed=3):
    """Round timber pile hanging from y 0 down to -h: iron collar at the head, weed and barnacles round the water line."""
    rnd = random.Random(seed)
    k.lathe([(0.17, -h), (0.165, -h * 0.5), (0.155, -0.3), (0.155, 0.0)], 'larch', seg=12)
    k.lathe([(0.17, -0.42), (0.17, -0.3)], 'black_metal', seg=12, close=False)
    sea = -1.6
    k.lathe([(0.168, sea - 0.75), (0.18, sea - 0.5), (0.178, sea - 0.12), (0.158, sea + 0.1)], 'tide_weed', seg=12, close=False)
    for i in range(20):                                      # strands of weed hang down from the band
        a, w, h = i * 0.314 + rnd.uniform(-0.12, 0.12), rnd.uniform(0.03, 0.06), rnd.uniform(0.25, 0.75)
        rows = []
        for y, r, f in ((-0.35, 0.183, 1.0), (-0.6 - h * 0.45, 0.2, 0.8), (-0.62 - h, 0.185, 0.15)):
            c, sn = math.cos(a), math.sin(a)
            rows.append([(c * r - sn * w * f * e, sea + y, sn * r + c * w * f * e) for e in (-1, 1)])
        k.strip(rows, 'tide_weed')
    for _ in range(26):
        a, y = rnd.uniform(0, 6.283), sea + rnd.uniform(-0.75, 0.1)
        r = rnd.uniform(0.012, 0.028)
        k.lathe([(r, 0), (r * 0.45, r * 0.9), (0, r * 0.8)], 'concrete', x=math.cos(a) * 0.18, z=math.sin(a) * 0.18, y=y, seg=6)
    k.col(-0.16, -h, -0.16, 0.16, 0, 0.16)


variant('stilt_deep', 'stilt', h=8.4, seed=5)


@item('massage_table')
def massage_table(k):
    """Spa table with a face rest, rolled towel and a folded sheet. Head at -z."""
    for x in (-0.3, 0.3):
        for z in (-0.75, 0.75):
            k.box(x - 0.035, 0, z - 0.035, x + 0.035, 0.6, z + 0.035, 'teak', r=0.008)
    k.box(-0.36, 0.52, -0.95, 0.36, 0.62, 0.95, 'teak', r=0.012)
    k.box(-0.3, 0.16, -0.72, 0.3, 0.19, 0.72, 'teak', r=0.006)
    k.box(-0.38, 0.62, -0.97, 0.38, 0.74, 0.97, 'linen_white', r=0.045, seg=3)
    k.box(-0.395, 0.66, 0.1, 0.395, 0.755, 0.985, 'teal_fabric', r=0.04, seg=3)
    n = 14                                                   # ring of the face rest
    k.tube([(math.sin(i * 2 * math.pi / n) * 0.13, 0.7, -1.1 + math.cos(i * 2 * math.pi / n) * 0.12) for i in range(n + 1)], 0.045, 'linen_white', seg=8)
    k.cyl(-0.22, 0.805, 0.05, 0.065, 0.44, 'linen_white', seg=14, axis='x')
    for (x, z) in ((-0.2, -0.3), (-0.08, -0.3)):
        k.cyl(x, 0.21, z, 0.055, 0.3, 'linen', seg=12, axis='z')
    k.lathe([(0.05, 0), (0.09, 0.05), (0.08, 0.055), (0.045, 0.012)], 'ceramic', x=0.12, z=-0.2, y=0.19, seg=14)
    k.seat('lie', 0, 0.75, 0.0, 180, '躺下做水疗')
    k.col(-0.38, 0, -0.97, 0.38, 0.72, 0.97)


@item('soak_tub')
def soak_tub(k, r=0.8):
    """Round cedar soaking tub with brass hoops, full of water, a step in front."""
    n, h = 26, 0.72
    for i in range(n):
        a = i * 2 * math.pi / n
        with k.push(math.sin(a) * r, 0, math.cos(a) * r, yaw=math.degrees(a)):
            w = 2 * math.pi * r / n
            k.box(-w * 0.49, 0, -0.03, w * 0.49, h, 0.03, 'larch', r=0.008, seg=1)
    k.cyl(0, 0.08, 0, r - 0.02, 0.03, 'larch', seg=26)
    for y in (0.14, 0.56):
        k.lathe([(r + 0.04, y), (r + 0.045, y + 0.02), (r + 0.04, y + 0.04)], 'brass', seg=36, close=False)
    k.cyl(0, 0.6, 0, r - 0.035, 0.012, 'water_still', seg=32)
    rnd = random.Random(4)
    for _ in range(26):
        a, d = rnd.uniform(0, 6.28), math.sqrt(rnd.random()) * (r - 0.14)
        with k.push(math.cos(a) * d, 0.615, math.sin(a) * d, yaw=rnd.uniform(0, 360)):
            k.strip([[(-0.025, 0, -0.03), (0.025, 0, -0.03)], [(-0.03, 0.008, 0.0), (0.03, 0.008, 0.0)], [(-0.012, 0.014, 0.035), (0.012, 0.014, 0.035)]][::-1], 'petal_pink' if rnd.random() < 0.6 else 'petal_white')
    k.box(-0.35, 0, r + 0.06, 0.35, 0.2, r + 0.38, 'larch', r=0.012)
    k.tube([(r - 0.12, h, -0.35), (r - 0.12, h + 0.24, -0.35), (r - 0.24, h + 0.28, -0.33), (r - 0.32, h + 0.2, -0.31)], 0.014, 'brass', seg=8)
    k.seat('lounge', 0, 0.3, -0.25, 0, '泡花瓣浴')
    k.col(-r, 0, -r, r, h, r)


@item('swing_bed')
def swing_bed(k, w=2.0, d=1.1, drop=2.55):
    """Day bed hung on four ropes from a beam `drop` above its floor. The open front faces +z."""
    y = 0.36
    for (z0, z1) in ((-d / 2, -d / 2 + 0.09), (d / 2 - 0.09, d / 2)):
        k.box(-w / 2, y, z0, w / 2, y + 0.09, z1, 'teak', r=0.012)
    for i in range(9):
        x = -w / 2 + 0.05 + (w - 0.1) * i / 8
        k.box(x - 0.045, y + 0.03, -d / 2 + 0.06, x + 0.045, y + 0.06, d / 2 - 0.06, 'teak')
    k.box(-w / 2 + 0.04, y + 0.09, -d / 2 + 0.05, w / 2 - 0.04, y + 0.25, d / 2 - 0.02, 'linen_white', r=0.05, seg=3)
    for i in range(3):
        k.box(-w / 2, y + 0.2 + i * 0.13, -d / 2 - 0.02, w / 2, y + 0.29 + i * 0.13, -d / 2 + 0.02, 'teak', r=0.008)
    for x in (-w / 2, w / 2 - 0.05):
        k.box(x, y, -d / 2 - 0.02, x + 0.05, y + 0.62, -d / 2 + 0.03, 'teak', r=0.008)
        k.box(x, y + 0.36, -d / 2, x + 0.05, y + 0.42, d / 2 - 0.1, 'teak', r=0.012)
        k.box(x, y, d / 2 - 0.16, x + 0.05, y + 0.4, d / 2 - 0.11, 'teak', r=0.008)
        for z in (-d / 2 + 0.05, d / 2 - 0.13):
            k.tube([(x + 0.025, y + 0.05, z), (x + 0.025, drop - 0.3, z * 0.35), (x + 0.025, drop, 0)], 0.016, 'linen', seg=7)
        k.cyl(x + 0.025, drop - 0.06, 0, 0.04, 0.06, 'black_metal', seg=12)
    for (x, m, a) in ((-0.66, 'teal_fabric', 8), (-0.2, 'linen', -6), (0.28, 'coral_fabric', 6), (0.7, 'sand_fabric', -8)):
        k.pillow(x, y + 0.47, -d / 2 + 0.17, 0.48, 0.44, 0.16, m, yaw=a, pitch=-16)
    for x in (-0.5, 0.45):
        k.seat('chair', x, y + 0.25, d / 2 - 0.02, 0, '坐秋千床')
    k.col(-w / 2, 0, -d / 2, w / 2, y + 0.24, d / 2)
    k.col(-w / 2, 0, -d / 2 - 0.02, w / 2, y + 0.6, -d / 2 + 0.05)


@item('bed_canopy')
def bed_canopy(k, w=2.1, throw='teal_fabric'):
    """Four-poster of pale timber with gathered muslin at the corners. Head at -z."""
    L, h = 2.2, 2.25
    x, z0, z1 = w / 2 + 0.06, -L / 2 - 0.06, L / 2 + 0.06
    for sx in (-x, x):
        for z in (z0, z1):
            k.box(sx - 0.04, 0, z - 0.04, sx + 0.04, h, z + 0.04, 'larch', r=0.01)
        k.box(sx - 0.03, h - 0.07, z0, sx + 0.03, h, z1, 'larch', r=0.008)
        k.box(sx - 0.03, 0.2, z0, sx + 0.03, 0.36, z1, 'larch', r=0.01)
    for z in (z0, z1):
        k.box(-x, h - 0.07, z - 0.03, x, h, z + 0.03, 'larch', r=0.008)
    k.box(-x, 0.2, z1 - 0.03, x, 0.36, z1 + 0.03, 'larch', r=0.01)
    for i in range(7):                                       # slatted head
        y = 0.4 + i * 0.12
        k.box(-x, y, z0 - 0.02, x, y + 0.085, z0 + 0.02, 'larch', r=0.008)
    k.box(-w / 2, 0.2, -L / 2, w / 2, 0.34, L / 2, 'larch')
    k.box(-w / 2, 0.34, -L / 2, w / 2, 0.6, L / 2, 'linen_white', r=0.06, seg=3)
    k.box(-w / 2 - 0.03, 0.42, -L / 2 + 0.6, w / 2 + 0.03, 0.655, L / 2 + 0.02, 'linen_white', r=0.055, seg=3)
    k.box(-w / 2 - 0.04, 0.46, L / 2 - 0.75, w / 2 + 0.04, 0.67, L / 2 - 0.15, throw, r=0.05, seg=3)
    for sx in (-w / 4, w / 4):
        k.pillow(sx, 0.76, -L / 2 + 0.2, w * 0.44, 0.5, 0.18, 'linen_white', pitch=-22)
        k.pillow(sx, 0.75, -L / 2 + 0.38, w * 0.4, 0.42, 0.16, 'linen', pitch=-28)
    k.pillow(0, 0.75, -L / 2 + 0.54, 0.55, 0.32, 0.14, throw, pitch=-32)
    rnd = random.Random(2)
    for sx in (-1, 1):                                       # muslin tied back at every post
        for z, dz in ((z0, 1), (z1, -1)):
            rows = []
            for j in range(12):
                v = j / 11
                y = h - 0.06 - (h - 0.1) * v
                tie = abs(y - 1.05)
                spread = 0.1 + 0.42 * min(1, tie / 0.8) ** 1.3 if y > 1.05 else 0.1 + 0.16 * min(1, tie / 0.8)
                rows.append([(sx * (x + 0.012 * math.sin(i * 2.4 + rnd.random() * 0.2) + 0.02), y, z + dz * (0.03 + spread * i / 9)) for i in range(10)])
            k.strip(rows, 'sheer')
            k.tube([(sx * (x + 0.05), 1.05, z + dz * 0.0), (sx * (x + 0.05), 1.03, z + dz * 0.14), (sx * (x - 0.03), 1.05, z + dz * 0.15), (sx * (x - 0.05), 1.06, z)], 0.014, 'linen', seg=6)
    for i in range(7):                                       # swags over the frame
        z = z0 + (z1 - z0) * (i + 0.5) / 7
        k.strip([[(-x + 2 * x * j / 10, h - 0.02 - 0.16 * math.sin(math.pi * j / 10), z + (z1 - z0) / 7 * (e - 0.5) * 1.02) for j in range(11)] for e in (0, 1)], 'sheer')
    k.seat('lie', 0, 0.66, 0.1, 180)
    k.col(-x, 0, z0, x, 0.6, z1)


variant('bed_canopy_coral', 'bed_canopy', w=1.8, throw='coral_fabric')


@item('sofa_curve')
def sofa_curve(k, r=2.1, fabric='linen', arc=112):
    """Curved lounge sofa; its middle faces +z, the centre of the curve lies in front of it at z = r - 0.45."""
    n = 14
    cz = r - 0.45
    for part, (r0, r1, y0, y1) in enumerate(((r - 0.45, r + 0.45, 0.12, 0.3), (r - 0.47, r + 0.3, 0.3, 0.46), (r + 0.22, r + 0.47, 0.3, 0.82))):
        rows = []
        mat = fabric
        cs = [(r0, y0), (r0, y1 - 0.05), (r0 + 0.05, y1), (r1 - 0.05, y1), (r1, y1 - 0.05), (r1, y0)]
        for i in range(n + 1):
            a = math.radians(-arc / 2 + arc * i / n)
            rows.append([(math.sin(a) * q, y, cz - math.cos(a) * q) for q, y in cs])
        k.strip([row[::-1] for row in rows], mat)
        for e, i in ((-1, 0), (1, n)):
            pts = rows[i]
            c = tuple(sum(p[j] for p in pts) / len(pts) for j in range(3))
            for p, q in zip(pts, pts[1:] + pts[:1]):
                k.strip([[p, q], [c, c]] if e > 0 else [[q, p], [c, c]], mat)
    for i in range(1, 5):                                    # seams between the seat cushions
        a = math.radians(-arc / 2 + arc * i / 5)
        k.tube([(math.sin(a) * q, 0.463, cz - math.cos(a) * q) for q in (r - 0.44, r + 0.22)], 0.006, 'sand_fabric', seg=5)
    for i in range(7):
        a = math.radians(-arc / 2 + 6 + (arc - 12) * i / 6)
        for q in (r - 0.36, r + 0.36):
            k.cyl(math.sin(a) * q, 0, cz - math.cos(a) * q, 0.02, 0.12, 'brass', seg=8)
    for (f, m) in ((0.08, 'teal_fabric'), (0.2, 'linen_white'), (0.5, 'coral_fabric'), (0.62, 'linen_white'), (0.9, 'teal_fabric')):
        a = -arc / 2 + arc * f
        s, c = math.sin(math.radians(a)), math.cos(math.radians(a))
        k.pillow(s * (r + 0.12), 0.67, cz - c * (r + 0.12), 0.44, 0.42, 0.15, m, yaw=-a, pitch=-14)
    for f in (0.2, 0.5, 0.8):
        a = -arc / 2 + arc * f
        s, c = math.sin(math.radians(a)), math.cos(math.radians(a))
        k.seat('chair', s * (r - 0.47), 0.46, cz - c * (r - 0.47), -a)
    for i in range(9):
        a = math.radians(-arc / 2 + arc * (i + 0.5) / 9)
        x, z = math.sin(a) * r, cz - math.cos(a) * r
        k.col(x - 0.36, 0, z - 0.36, x + 0.36, 0.44, z + 0.36)


@item('dive_rack')
def dive_rack(k):
    """Two scuba cylinders, fins, masks, snorkels and a pair of wetsuits on a teak rack against a wall (back at z = 0)."""
    k.box(-0.9, 0, 0.0, 0.9, 0.08, 0.42, 'teak', r=0.01)
    k.box(-0.9, 0.75, 0.0, 0.9, 0.81, 0.3, 'teak', r=0.01)
    k.box(-0.9, 1.9, 0.0, 0.9, 1.95, 0.12, 'teak', r=0.01)
    for x in (-0.88, 0.0, 0.88):
        k.box(x - 0.02, 0, 0.0, x + 0.02, 2.0, 0.04, 'teak', r=0.006)
    for x, m in ((-0.68, 'paint_teal'), (-0.42, 'paint_coral')):
        k.lathe([(0.0, 0), (0.08, 0.0), (0.09, 0.03), (0.09, 0.5), (0.075, 0.57), (0.03, 0.62), (0.03, 0.66), (0, 0.66)], m, x=x, z=0.2, y=0.08, seg=18)
        k.cyl(x - 0.05, 0.75, 0.2, 0.013, 0.1, 'chrome', seg=8, axis='x')
        k.lathe([(0.093, 0.2), (0.093, 0.24)], 'black', x=x, z=0.2, y=0.08, seg=18, close=False)
        k.tube([(x, 0.73, 0.22), (x + 0.1, 0.72, 0.34), (x + 0.16, 0.45, 0.36), (x + 0.12, 0.25, 0.33)], 0.012, 'black', seg=7)
        k.cyl(x + 0.12, 0.2, 0.33, 0.03, 0.05, 'black', seg=12)
    for i, m in enumerate(('paint_teal', 'paint_coral', 'black')):   # fins on their blades
        for s in (-1, 1):
            with k.push(0.2 + i * 0.25 + s * 0.05, 0.08, 0.2, pitch=-6, roll=s * 3):
                k.strip([[(-0.09, 0.56, 0), (0.09, 0.56, 0)], [(-0.085, 0.3, 0.01), (0.085, 0.3, 0.01)], [(-0.05, 0.12, 0.0), (0.05, 0.12, 0.0)]], m)
                k.strip([[(0.09, 0.56, -0.008), (-0.09, 0.56, -0.008)], [(0.085, 0.3, 0.002), (-0.085, 0.3, 0.002)], [(0.05, 0.12, -0.008), (-0.05, 0.12, -0.008)]], m)
                k.box(-0.055, 0.0, -0.03, 0.055, 0.14, 0.05, 'black', r=0.02)
    for x in (-0.6, -0.25, 0.1):                             # masks on the shelf
        k.box(x - 0.09, 0.82, 0.1, x + 0.09, 0.93, 0.17, 'black', r=0.025)
        k.box(x - 0.075, 0.835, 0.165, x + 0.075, 0.915, 0.176, 'glass_frost', r=0.01)
        k.tube([(x + 0.1, 0.84, 0.14), (x + 0.12, 1.0, 0.13), (x + 0.11, 1.2, 0.1)], 0.012, 'paint_teal', seg=7)
    for x, m in ((-0.45, 'black'), (0.45, 'navy')):          # wetsuits on hangers
        k.tube([(x - 0.2, 1.74, 0.13), (x, 1.84, 0.13), (x + 0.2, 1.74, 0.13)], 0.008, 'chrome', seg=6)
        k.tube([(x, 1.84, 0.13), (x, 1.96, 0.1)], 0.005, 'chrome', seg=5)
        k.box(x - 0.18, 1.2, 0.08, x + 0.18, 1.76, 0.17, m, r=0.045, seg=3)
        for s in (-1, 1):
            k.tube([(x + s * 0.2, 1.7, 0.125), (x + s * 0.25, 1.45, 0.13), (x + s * 0.25, 1.2, 0.14)], 0.045, m, seg=8, r_end=0.035)
            k.tube([(x + s * 0.09, 1.22, 0.125), (x + s * 0.09, 0.98, 0.13)], 0.06, m, seg=8, r_end=0.05)
        k.box(x - 0.17, 1.52, 0.168, x + 0.17, 1.56, 0.176, 'paint_coral' if m == 'black' else 'paint_teal')
    k.col(-0.9, 0, 0, 0.9, 1.9, 0.42)


@item('coral_piece')
def coral_piece(k, s=1.0, seed=3, mat='white'):
    """Branching coral on a small stone foot, for shelves and tables."""
    rnd = random.Random(seed)
    k.cyl(0, 0, 0, 0.07 * s, 0.03 * s, 'marble_black', seg=16, bev=0.004)

    def grow(p, d, ln, r, depth):
        q = [p[i] + d[i] * ln for i in range(3)]
        k.tube([p, [p[i] + d[i] * ln * 0.5 + rnd.uniform(-0.01, 0.01) * s for i in range(3)], q], r, mat, seg=6, r_end=r * 0.72)
        if depth == 0:
            return
        for _ in range(2 if depth < 3 else 3):
            e = [d[0] + rnd.uniform(-0.75, 0.75), d[1] + rnd.uniform(-0.1, 0.35), d[2] + rnd.uniform(-0.45, 0.45)]
            m = math.sqrt(sum(c * c for c in e))
            grow(q, [c / m for c in e], ln * rnd.uniform(0.62, 0.82), r * 0.72, depth - 1)
    grow([0, 0.03 * s, 0], [0, 1, 0], 0.1 * s, 0.014 * s, 4)


variant('coral_piece_red', 'coral_piece', seed=8, mat='paint_coral')
variant('coral_piece_big', 'coral_piece', s=2.4, seed=11)


@item('shell_pendant')
def shell_pendant(k, drop=1.5, tiers=4, r=0.42, seed=6):
    """Hanging lamp of capiz shells strung in tiers (origin at the ceiling)."""
    rnd = random.Random(seed)
    k.cyl(0, -0.03, 0, 0.06, 0.03, 'brass', seg=16)
    k.tube([(0, -0.03, 0), (0, -drop + 0.55, 0)], 0.006, 'brass', seg=6)
    for t in range(tiers):
        rr, y = r * (1 - 0.2 * t), -drop + 0.55 - 0.02 * t
        k.lathe([(rr, y), (rr + 0.012, y + 0.012), (rr, y + 0.024)], 'brass', seg=30, close=False)
        n = max(8, round(2 * math.pi * rr / 0.075))
        for i in range(n):
            a = i * 2 * math.pi / n + t * 0.3
            ln = 0.2 + 0.1 * t
            m = 3 + t
            for j in range(m):
                q = 0.033
                with k.push(math.sin(a) * rr, y - 0.03 - ln * 1.3 * j / (m - 1) - q, math.cos(a) * rr, yaw=math.degrees(a) + rnd.uniform(-20, 20)):
                    k.strip([[(math.cos(b) * q * e, math.sin(b) * q * e, 0) for b in (i2 * math.pi / 4 for i2 in range(9))] for e in (1.0, 0.02)], 'ceramic')
                    k.strip([[(math.cos(-b) * q * e, math.sin(-b) * q * e, -0.002) for b in (i2 * math.pi / 4 for i2 in range(9))] for e in (1.0, 0.02)], 'ceramic')
    k.ball(0, -drop + 0.32, 0, 0.06, 'glow', seg=12)
    k.lamp(0, -drop + 0.2, 0, power=90, radius=0.25)


@item('basket_pendant')
def basket_pendant(k, drop=1.2, r=0.42):
    """Big woven fish-trap lamp (origin at the ceiling)."""
    k.cyl(0, -0.03, 0, 0.05, 0.03, 'black_metal', seg=14)
    k.tube([(0, -0.03, 0), (0, -drop + r * 1.1, 0)], 0.008, 'linen', seg=6)

    def at(t, a):
        q = math.sin(math.pi * (0.1 + 0.78 * t)) * r
        return (math.sin(a) * q, -drop + r * 1.1 - 2.0 * r * t, math.cos(a) * q)
    for i in range(18):
        a = i * 2 * math.pi / 18
        for tw in (-0.5, 0.5):
            k.tube([at(j / 9, a + tw * j / 9) for j in range(10)], 0.006, 'rattan', seg=4)
    for j in range(8):
        t = j / 7
        k.tube([at(t, i * 2 * math.pi / 22) for i in range(23)], 0.009 if j in (0, 7) else 0.005, 'rattan', seg=5)
    k.ball(0, -drop + 0.05, 0, 0.055, 'glow', seg=12)
    k.lamp(0, -drop, 0, power=70, radius=0.25)


variant('basket_pendant_long', 'basket_pendant', drop=2.6, r=0.62)
variant('basket_pendant_small', 'basket_pendant', drop=0.75, r=0.3)


@item('tea_low')
def tea_low(k):
    """Low tea table with four floor cushions."""
    k.box(-0.6, 0.26, -0.42, 0.6, 0.31, 0.42, 'walnut', r=0.015)
    for x in (-0.5, 0.5):
        k.box(x - 0.04, 0, -0.34, x + 0.04, 0.26, 0.34, 'walnut', r=0.01)
    k.box(-0.2, 0.31, -0.14, 0.22, 0.33, 0.14, 'teak', r=0.006)
    k.lathe([(0.0, 0.0), (0.05, 0.0), (0.07, 0.04), (0.055, 0.085), (0.02, 0.095), (0.012, 0.115), (0, 0.118)], 'terracotta', x=-0.05, y=0.33, seg=16)
    k.tube([(0.015, 0.37, 0), (0.05, 0.39, 0), (0.065, 0.415, 0)], 0.008, 'terracotta', seg=6)
    for (x, z) in ((0.12, -0.07), (0.12, 0.07), (-0.38, 0.2), (0.4, -0.2)):
        k.lathe([(0.018, 0), (0.03, 0.035), (0.026, 0.035), (0.014, 0.006)], 'ceramic', x=x, z=z, y=0.33 if abs(x) < 0.2 else 0.31, seg=12)
    for (x, z, a, m) in ((-0.3, 0.78, 180, 'teal_fabric'), (0.3, 0.78, 180, 'linen'), (-0.3, -0.78, 0, 'linen'), (0.3, -0.78, 0, 'coral_fabric')):
        with k.push(x, 0, z, yaw=a):
            k.box(-0.25, 0, -0.25, 0.25, 0.13, 0.25, m, r=0.055, seg=3)
            k.seat('chair', 0, 0.13, 0.23, 0, '坐下喝茶')
    k.col(-0.6, 0, -0.42, 0.6, 0.3, 0.42)


@item('lantern_post')
def lantern_post(k, h=1.75):
    """Post with a rope-hung lantern, for boardwalks. The arm points to +x."""
    k.box(-0.06, -0.3, -0.06, 0.06, h, 0.06, 'larch', r=0.01)
    k.box(-0.07, h, -0.07, 0.07, h + 0.03, 0.07, 'teak', r=0.008)
    k.tube([(0, h - 0.12, 0), (0.42, h - 0.06, 0)], 0.022, 'larch', seg=8)
    k.tube([(0, h - 0.42, 0), (0.26, h - 0.09, 0)], 0.016, 'larch', seg=8)
    k.tube([(0.38, h - 0.07, 0), (0.38, h - 0.2, 0)], 0.006, 'linen', seg=6)
    y = h - 0.52
    for a in range(4):
        q = a * math.pi / 2 + math.pi / 4
        k.tube([(0.38 + math.cos(q) * 0.1, y, math.sin(q) * 0.1), (0.38 + math.cos(q) * 0.1, y + 0.24, math.sin(q) * 0.1)], 0.007, 'black_metal', seg=5)
    k.box(0.3, y - 0.015, -0.08, 0.46, y, 0.08, 'black_metal', r=0.004)
    k.lathe([(0.13, 0), (0.05, 0.08), (0.0, 0.09)], 'black_metal', x=0.38, y=y + 0.24, seg=4)
    k.cyl(0.38, y, 0, 0.035, 0.11, 'white', seg=12)
    k.ball(0.38, y + 0.145, 0, 0.022, 'glow', seg=8, sy=1.6)
    k.lamp(0.38, y + 0.14, 0, power=22, radius=0.1)
    k.col(-0.08, 0, -0.08, 0.08, h, 0.08)


@item('sun_pad')
def sun_pad(k, w=1.9, d=1.5):
    """Wide cushion with a roll and pillows, for lying on a net or a deck."""
    k.box(-w / 2, 0, -d / 2, w / 2, 0.13, d / 2, 'linen_white', r=0.05, seg=3)
    for x, m in ((-0.5, 'teal_fabric'), (0.05, 'sand_fabric'), (0.55, 'coral_fabric')):
        k.pillow(x, 0.27, -d / 2 + 0.2, 0.46, 0.4, 0.16, m, pitch=-38, yaw=x * 12)
    k.seat('lie', -0.4, 0.14, 0.12, 180, '躺在网床上')
    k.seat('lie', 0.45, 0.14, 0.12, 180, '躺在网床上')


variant('sun_pad_single', 'sun_pad', w=1.6, d=1.3)


@item('paddle_board')
def paddle_board(k):
    """Two stand-up boards and a paddle leaning on a rack (back at z = 0)."""
    for i, (x, m, m2) in enumerate(((-0.34, 'white', 'paint_teal'), (0.3, 'paint_cream', 'paint_coral'))):
        with k.push(x, 0.06, 0.16 + 0.02 * i, pitch=-5):
            rows = []
            for j in range(15):
                t = j / 14
                y = 2.7 * t
                w = 0.36 * math.sin(math.pi * min(1, max(0.02, 0.1 + 0.88 * t))) ** 0.55
                rows.append([(-w, y, 0), (-w * 0.9, y, 0.05), (0, y, 0.065), (w * 0.9, y, 0.05), (w, y, 0), (w * 0.85, y, -0.05), (0, y, -0.06), (-w * 0.85, y, -0.05), (-w, y, 0)])
            k.strip([r[::-1] for r in rows], m)
            k.box(-0.2, 0.7, 0.05, 0.2, 1.9, 0.072, m2, r=0.01)
    k.tube([(0.74, 0.05, 0.12), (0.74, 1.95, 0.06)], 0.015, 'larch', seg=8)
    k.box(0.66, 0.06, 0.1, 0.82, 0.5, 0.13, 'paint_teal', r=0.012)
    k.tube([(0.67, 1.95, 0.06), (0.81, 1.95, 0.06)], 0.017, 'larch', seg=8)
    for y in (0.9, 1.7):
        k.box(-0.85, y, 0.0, 0.9, y + 0.06, 0.05, 'teak', r=0.008)
    k.col(-0.75, 0, 0, 0.85, 2.4, 0.3)


# ---------------------------------------------------------------- the water slide
# lowest line of the half pipe in villa space, top to bottom; src/villa/lagoon.ts rides down the same points
SLIDE = [(-8.0, 7.42, 3.4), (-9.6, 7.2, 3.4), (-13.0, 6.1, 3.2), (-16.6, 4.7, 5.2), (-18.4, 3.4, 9.4), (-17.0, 2.1, 13.4), (-14.6, 0.7, 16.2), (-14.0, -0.7, 19.6), (-14.4, -1.25, 22.4), (-14.6, -1.36, 24.0)]
BORE = 0.52


def slide_ring(f, n=14, r=BORE):
    """Cross-section of the slide at the fraction f of its length: n + 1 points from rim to rim, centre, up, left."""
    def cr(s):
        i = max(0, min(len(SLIDE) - 2, int(s)))
        t = s - i
        p = [SLIDE[max(0, i - 1)], SLIDE[i], SLIDE[i + 1], SLIDE[min(len(SLIDE) - 1, i + 2)]]
        return [0.5 * (2 * p[1][k] + (p[2][k] - p[0][k]) * t + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * t * t + (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * t ** 3) for k in range(3)]
    s = (len(SLIDE) - 1) * f
    p, a, b = cr(s), cr(max(0, s - 0.05)), cr(min(len(SLIDE) - 1, s + 0.05))
    d = [b[i] - a[i] for i in range(3)]
    m = math.sqrt(sum(q * q for q in d))
    d = [q / m for q in d]
    ln = math.hypot(d[0], d[2])
    lf = (d[2] / ln, 0.0, -d[0] / ln)
    up = (d[1] * lf[2] - d[2] * lf[1], d[2] * lf[0] - d[0] * lf[2], d[0] * lf[1] - d[1] * lf[0])
    c = [p[i] + up[i] * BORE for i in range(3)]
    ring = [tuple(c[i] + lf[i] * math.sin(t) * r - up[i] * math.cos(t) * r for i in range(3)) for t in (-1.75 + 3.5 * j / n for j in range(n + 1))]
    return ring, c, up, lf


@item('slide_pipe')
def slide_pipe(k):
    """White half pipe with a teal back and rolled rims, flanged where its lengths are bolted together. Stands at the origin of the house."""
    n = 96
    inner = [slide_ring(i / n)[0] for i in range(n + 1)]
    outer = [slide_ring(i / n, r=BORE + 0.045)[0] for i in range(n + 1)]
    k.strip([row[::-1] for row in inner], 'white')
    k.strip(outer, 'paint_teal')
    for j in (0, -1):
        k.tube([tuple((a[q] + b[q]) / 2 for q in range(3)) for a, b in zip((r[j] for r in inner), (r[j] for r in outer))], 0.048, 'paint_teal', seg=8)
    for i in range(6, n, 12):                                # flanges
        rows = [slide_ring((i + e) / n, r=BORE + h)[0] for e, h in ((-0.12, 0.04), (-0.12, 0.085), (0.12, 0.085), (0.12, 0.04))]
        k.strip(rows, 'paint_teal')


HANGING.add('slide_pipe')
