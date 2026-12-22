"""Pieces for the pottery on the river (their own download: pottery_kit.glb).

`python tools/villa/build_kit.py --own pottery` writes them; see furniture.py for the conventions of an @item.
What the player works on (the clay on the wheel, the pot in hand and in the kiln) is drawn by src/game/pottery, which
takes its measures from here: the head of `pot_wheel`, the crocks of `glaze_bench`, the boards of `show_shelf`.
"""
import math
import random

from kit import HANGING, item, variant

W, BD, IRON, STONE = 'tea_timber', 'tea_board', 'black_metal', 'bluestone'
CLAY, RAW, BISQUE = 'clay_wet', 'clay_raw', 'bisque'
GLAZES = ('glaze_celadon', 'glaze_sky', 'glaze_white', 'glaze_iron', 'glaze_cobalt', 'glaze_red')

# outsides of pots, radius and height for a pot one metre tall
FORMS = {
    'bowl': [(0.0, 0.0), (0.34, 0.0), (0.36, 0.1), (0.62, 0.3), (0.88, 0.62), (1.0, 1.0)],
    'cup': [(0.0, 0.0), (0.34, 0.0), (0.4, 0.06), (0.46, 0.3), (0.48, 0.7), (0.5, 1.0)],
    'jar': [(0.0, 0.0), (0.3, 0.0), (0.42, 0.18), (0.52, 0.45), (0.5, 0.68), (0.36, 0.86), (0.3, 0.92), (0.33, 1.0)],
    'vase': [(0.0, 0.0), (0.2, 0.0), (0.25, 0.12), (0.32, 0.36), (0.28, 0.58), (0.14, 0.76), (0.11, 0.88), (0.17, 1.0)],
    'meiping': [(0.0, 0.0), (0.19, 0.0), (0.18, 0.12), (0.22, 0.38), (0.32, 0.66), (0.33, 0.78), (0.24, 0.89), (0.1, 0.93), (0.1, 0.96), (0.13, 1.0)],
    'bottle': [(0.0, 0.0), (0.24, 0.0), (0.34, 0.1), (0.38, 0.25), (0.3, 0.42), (0.13, 0.56), (0.09, 0.78), (0.12, 1.0)],
    'plate': [(0.0, 0.0), (0.5, 0.0), (0.54, 0.25), (0.82, 0.55), (1.0, 1.0)],
}


def smooth(p, n=3):
    """Rounds a profile off (Catmull-Rom), its first two points stay."""
    out = [p[0]]
    for i in range(1, len(p) - 1):
        a, b, c, d = p[max(1, i - 1)], p[i], p[i + 1], p[min(len(p) - 1, i + 2)]
        for q in range(n):
            t = q / n
            out.append(tuple(0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3) for k in (0, 1)))
    out.append(p[-1])
    return out


def pot(k, form, x, y, z, h, mat, seg=16, wide=1.0, inside=None, foot=None, n=2, wall=0.05):
    """A thrown pot: outside, lip and as much of the inside as one sees."""
    p = [(r * h * wide, q * h) for r, q in smooth(FORMS[form], n)]
    (r1, y1), (r0, y0) = p[-1], p[-3 if n > 1 else -2]
    w = min(wall * h, 0.012)
    open_ = form in ('bowl', 'cup', 'plate', 'jar')
    down = [(r1 - w, y1)] + ([(max(0.0, r - w), max(q, w)) for r, q in p[-2:0:-1]] + [(0, w)] if open_ else [(max(0.004, r0 - w), y0), (0, y0 - 0.01)])
    if inside:
        k.lathe(p, mat, x=x, z=z, y=y, seg=seg, close=False)
        k.lathe([p[-1]] + down, inside, x=x, z=z, y=y, seg=seg, close=False)
    else:
        k.lathe(p + down, mat, x=x, z=z, y=y, seg=seg, close=False)
    if foot:                                                              # the unglazed ring it stands on
        k.lathe([(p[1][0] + 0.001, 0.0), (p[1][0] + 0.0025, min(0.012, h * 0.05))], foot, x=x, z=z, y=y, seg=seg, close=False)


def small(k, form, x, y, z, h, mat, seg=12, foot=None):
    """The same for the many on the racks: no more corners than one sees from a step away."""
    p = [(r * h, q * h) for r, q in FORMS[form][1:]]
    (r1, y1), (rm, ym) = p[-1], p[len(p) // 2]
    w = 0.05 * h
    down = [(r1 - w, y1), (max(0.0, rm - w), ym), (0, 2 * w)] if form in ('bowl', 'cup', 'plate') else [(r1 - w, y1), (0, y1 - 0.18 * h)]
    k.lathe(p + down, mat, x=x, z=z, y=y, seg=seg, close=False)
    if foot:
        k.lathe([(p[0][0] + 0.001, 0.0), (p[0][0] + 0.0025, h * 0.04)], foot, x=x, z=z, y=y, seg=seg, close=False)


# ================================================================ throwing
@item('pot_wheel')
def pot_wheel(k):
    """Potter's wheel (head at y 0.56, radius 0.17; the splash pan around it), the stool on its +z side, tools at hand."""
    for (sx, sz) in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        k.box(sx * 0.27 - 0.025, 0, sz * 0.24 - 0.025, sx * 0.27 + 0.025, 0.46, sz * 0.24 + 0.025, 'tea_iron', r=0.006, seg=1)
        k.cyl(sx * 0.27, 0, sz * 0.24, 0.035, 0.02, 'rubber', seg=12)
    k.box(-0.31, 0.1, -0.28, 0.31, 0.42, 0.26, 'paint_teal', r=0.03, seg=2)
    k.box(-0.33, 0.42, -0.3, 0.33, 0.455, 0.3, 'tea_iron', r=0.012, seg=1)
    k.lathe([(0.02, 0.455), (0.34, 0.455), (0.36, 0.47), (0.365, 0.585), (0.38, 0.6), (0.37, 0.608), (0.35, 0.6), (0.345, 0.49), (0.05, 0.475)], 'stoneware', seg=36, close=False)      # splash pan
    k.lathe([(0.342, 0.496), (0.24, 0.487), (0.05, 0.483)], CLAY, seg=30, close=False)                                          # slip in the pan
    k.cyl(0, 0.47, 0, 0.035, 0.07, 'steel', seg=16)
    k.lathe([(0, 0.538), (0.165, 0.538), (0.17, 0.542), (0.17, 0.556), (0.166, 0.56), (0, 0.56)], 'tea_iron', seg=40, close=False)
    for r in (0.05, 0.09, 0.13):                                                # turning rings
        k.lathe([(r, 0.5603), (r + 0.003, 0.5607), (r + 0.006, 0.5603)], 'steel', seg=36, close=False)
    k.box(0.17, 0.02, 0.32, 0.3, 0.05, 0.56, 'tea_iron', r=0.01, seg=1)              # pedal
    k.box(0.185, 0.05, 0.34, 0.285, 0.062, 0.54, 'rubber', r=0.004, seg=1)
    with k.push(-0.52, 0, 0.0):                                                 # little table with water and tools
        for sz in (-0.2, 0.2):
            for sx in (-0.11, 0.11):
                k.cyl(sx, 0, sz, 0.013, 0.55, 'tea_iron', seg=8)
        k.box(-0.15, 0.55, -0.26, 0.15, 0.578, 0.26, BD, r=0.006, seg=1)
        pot(k, 'bowl', 0.0, 0.578, -0.12, 0.085, 'stoneware', 22, 1.1)
        k.cyl(0, 0.578, -0.12, 0.074, 0.056, 'water_still', seg=20)
        k.box(-0.045, 0.578, 0.02, 0.045, 0.612, 0.09, 'food_cream', r=0.014, seg=2)                                          # sponge
        for i, (x, a) in enumerate(((-0.1, 6), (-0.06, -8), (-0.02, 3), (0.03, -4))):
            with k.push(x + 0.04, 0.586, 0.18, yaw=a):
                k.cyl(0, 0, -0.07, 0.006, 0.12, 'boxwood', axis='z', seg=8)
                if i % 2:
                    k.box(-0.012, -0.002, 0.045, 0.012, 0.002, 0.085, 'steel', r=0.001)
                else:
                    k.ball(0, 0, 0.055, 0.011, 'boxwood', sz=1.8, seg=8)
    with k.push(0, 0, 0.72):                                                    # stool
        k.lathe([(0, 0.4), (0.17, 0.4), (0.18, 0.412), (0.18, 0.428), (0.165, 0.442), (0, 0.436)], BD, seg=28)
        for i in range(4):
            a = math.pi / 4 + i * math.pi / 2
            k.tube([(math.cos(a) * 0.12, 0.4, math.sin(a) * 0.12), (math.cos(a) * 0.17, 0, math.sin(a) * 0.17)], 0.016, W, seg=8)
        k.lathe([(0.143, 0.17), (0.152, 0.176), (0.143, 0.182)], W, seg=20, close=False)
    k.seat('chair', 0, 0.44, 0.58, 180, '坐到拉坯机前')
    k.col(-0.37, 0, -0.37, 0.37, 0.6, 0.37, False)
    k.col(-0.68, 0, -0.27, -0.37, 0.58, 0.27, False)
    k.col(-0.16, 0, 0.58, 0.16, 0.42, 0.88, False)


@item('kick_wheel')
def kick_wheel(k):
    """The old way: a wooden frame, a heavy flywheel turned with the foot. A half-made jar stands on it."""
    for sx in (-1, 1):
        for sz in (-0.42, 0.42):
            k.box(sx * 0.5 - 0.045, 0, sz - 0.045, sx * 0.5 + 0.045, 0.72 if sz < 0 else 0.6, sz + 0.045, W, r=0.006, seg=1)
        k.box(sx * 0.5 - 0.03, 0.16, -0.4, sx * 0.5 + 0.03, 0.24, 0.4, W)
    k.box(-0.5, 0.62, -0.46, 0.5, 0.67, 0.02, BD, r=0.006, seg=1)
    k.box(-0.5, 0.55, 0.3, 0.5, 0.6, 0.54, BD, r=0.012, seg=2)
    for z in (-0.42, 0.42):
        k.box(-0.46, 0.16, z - 0.03, 0.46, 0.24, z + 0.03, W)
    k.box(-0.48, 0.17, -0.2, 0.48, 0.2, -0.12, W)
    k.lathe([(0, 0.08), (0.36, 0.08), (0.375, 0.09), (0.375, 0.14), (0.36, 0.15), (0, 0.15)], W, z=-0.16, seg=36)
    k.cyl(0, 0.05, -0.16, 0.022, 0.7, 'tea_iron', seg=12)
    k.lathe([(0, 0.74), (0.15, 0.74), (0.155, 0.75), (0.15, 0.765), (0, 0.765)], BD, z=-0.16, seg=32)
    pot(k, 'jar', 0, 0.765, -0.16, 0.26, CLAY, 28, n=4)
    pot(k, 'cup', 0.36, 0.67, -0.3, 0.1, 'stoneware', 16)
    k.box(-0.42, 0.67, -0.36, -0.3, 0.7, -0.26, 'food_cream', r=0.012)
    k.seat('chair', 0, 0.6, 0.3, 180, '坐到脚踏转盘前')
    k.col(-0.55, 0, -0.48, 0.55, 0.67, 0.02, False)
    k.col(-0.55, 0, 0.28, 0.55, 0.6, 0.54, False)


@item('wedge_table')
def wedge_table(k):
    """Bench for kneading clay (worked from +z): a slab of plaster in a heavy frame, a wire to cut with."""
    for sx in (-0.72, 0.72):
        for sz in (-0.3, 0.3):
            k.box(sx - 0.05, 0, sz - 0.05, sx + 0.05, 0.72, sz + 0.05, W, r=0.006, seg=1)
        k.box(sx - 0.03, 0.14, -0.28, sx + 0.03, 0.22, 0.28, W)
    k.box(-0.7, 0.15, -0.03, 0.7, 0.21, 0.03, W)
    k.box(-0.82, 0.72, -0.4, 0.82, 0.8, 0.4, BD, r=0.008, seg=1)
    k.box(-0.48, 0.8, -0.33, 0.48, 0.838, 0.33, 'plaster', r=0.008, seg=1)
    k.box(-0.52, 0.8, -0.37, 0.52, 0.826, -0.33, W)
    k.box(-0.52, 0.8, 0.33, 0.52, 0.826, 0.37, W)
    k.cyl(-0.7, 0.8, -0.32, 0.018, 0.62, W, seg=10)                             # wire stretched from a post
    k.tube([(-0.7, 1.4, -0.32), (-0.7, 0.8, 0.36)], 0.0022, 'steel', seg=5)
    rnd = random.Random(3)
    for i, (x, z, s) in enumerate(((0.64, -0.2, 1.0), (0.66, 0.05, 0.9), (0.63, -0.08, 0.8))):
        k.ball(x, 0.8 + 0.055 * s + (0.095 if i == 2 else 0), z, 0.075 * s, CLAY, sy=0.8, seg=14)
    k.box(-0.66, 0.8, 0.12, -0.54, 0.83, 0.3, 'stoneware', r=0.01)
    for i in range(3):                                                          # sacks of clay below
        with k.push(-0.38 + i * 0.36, 0.0, 0.02, yaw=rnd.uniform(-8, 8)):
            k.pillow(0, 0.09, 0, 0.32, 0.4, 0.2, 'sand_fabric', pitch=90)
    k.col(-0.82, 0, -0.4, 0.82, 0.82, 0.4, False)


@item('clay_bin')
def clay_bin(k):
    """Trough of boards full of dug clay, a spade standing in it."""
    w, d, h = 0.9, 0.55, 0.62
    k.box(-w, 0, -d, w, 0.08, d, W)
    for z in (-d, d):
        for i in range(4):
            k.box(-w, 0.06 + i * 0.145, z - 0.022, w, 0.2 + i * 0.145, z + 0.022, BD, r=0.004, seg=1)
        for x in (-w + 0.12, 0, w - 0.12):
            k.box(x - 0.04, 0, z - 0.05 if z < 0 else z + 0.02, x + 0.04, h + 0.04, z - 0.02 if z < 0 else z + 0.05, W)
    for x in (-w, w):
        for i in range(4):
            k.box(x - 0.022, 0.06 + i * 0.145, -d, x + 0.022, 0.2 + i * 0.145, d, BD, r=0.004, seg=1)
    rnd = random.Random(8)
    rows, n, m = [], 12, 8
    H = {(i, j): 0.46 + 0.14 * math.exp(-((i / n - 0.35) ** 2 * 9 + (j / m - 0.5) ** 2 * 5)) + rnd.uniform(-0.025, 0.035) for i in range(n + 1) for j in range(m + 1)}
    for j in range(m + 1):
        rows.append([(-w + 0.03 + (2 * w - 0.06) * i / n, H[i, j], -d + 0.03 + (2 * d - 0.06) * j / m) for i in range(n + 1)])
    k.strip(rows[::-1], CLAY)
    for (x, z, s) in ((-0.5, 0.12, 0.12), (-0.28, -0.16, 0.1), (0.1, 0.2, 0.09), (-0.62, -0.2, 0.08)):
        k.ball(x, 0.56, z, s, CLAY, sy=0.62, seg=10)
    with k.push(0.52, 0.42, -0.1, pitch=-14, roll=12):
        k.cyl(0, 0.1, 0, 0.015, 0.8, 'larch', seg=10)
        k.box(-0.09, 0.86, -0.014, 0.09, 0.89, 0.014, 'larch', r=0.01)
        k.box(-0.09, -0.12, -0.005, 0.09, 0.14, 0.005, 'steel', r=0.004)
    k.col(-w - 0.03, 0, -d - 0.05, w + 0.03, h, d + 0.05, False)


WARE = {
    'raw': (RAW, RAW, RAW, 'clay_raw'), 'bisque': (BISQUE,) * 4, 'glazed': GLAZES,
}


@item('ware_rack', kind='raw')
def ware_rack(k, kind='raw', w=1.9, levels=4, seed=1):
    """Rack of posts and long boards on which pots dry (back at z = -0.25)."""
    rnd = random.Random(seed)
    top = 0.32 + (levels - 1) * 0.4 + 0.3
    for sx in (-w / 2, w / 2):
        for z in (-0.22, 0.22):
            k.box(sx - 0.028, 0, z - 0.028, sx + 0.028, top, z + 0.028, W, r=0.004, seg=1)
        for i in range(levels):
            k.box(sx - 0.02, 0.26 + i * 0.4, -0.22, sx + 0.02, 0.3 + i * 0.4, 0.22, W)
    names = ('bowl', 'cup', 'jar', 'vase', 'meiping', 'bottle', 'plate')
    for i in range(levels):
        y = 0.3 + i * 0.4
        for z in (-0.12, 0.12):
            k.box(-w / 2 - 0.12, y, z - 0.105, w / 2 + 0.12, y + 0.022, z + 0.105, BD, r=0.003, seg=1)
        form = names[(i * 3 + seed) % 6]
        h = {'bowl': 0.09, 'cup': 0.11, 'jar': 0.2, 'vase': 0.27, 'meiping': 0.28, 'bottle': 0.25, 'plate': 0.035}[form]
        rad = max(r for r, _ in FORMS[form]) * h * (1.05 if form == 'bowl' else 1)
        step = rad * 2 + 0.06
        cnt = int((w - 0.1) / step)
        for j in range(cnt):
            if rnd.random() < 0.3:
                continue
            x = (j - (cnt - 1) / 2) * step
            mat = WARE[kind][(i * 5 + j * (1 if kind != 'glazed' else 0) + (j // 3 if kind == 'glazed' else 0)) % len(WARE[kind])]
            for z in ((-0.12, 0.12) if rad < 0.105 else (0.0,)):
                small(k, form, x + rnd.uniform(-0.006, 0.006), y + 0.022, z, h * rnd.uniform(0.96, 1.04), mat, (10 if rad < 0.06 else 12) + (4 if kind == 'glazed' else 0), foot=BISQUE if kind == 'glazed' else None)
    k.col(-w / 2 - 0.12, 0, -0.25, w / 2 + 0.12, top, 0.25, True)


variant('ware_rack_low', 'ware_rack', kind='raw', levels=3, seed=3)
variant('ware_rack_fired', 'ware_rack', kind='glazed', w=1.6, levels=4, seed=6)


@item('clay_stool', mat='glaze_celadon')
def clay_stool(k, mat='glaze_celadon', say=None):
    """Drum of glazed stoneware to sit on."""
    k.lathe([(0, 0), (0.13, 0), (0.145, 0.02), (0.185, 0.14), (0.195, 0.23), (0.185, 0.32), (0.15, 0.43), (0.135, 0.45), (0, 0.455)], mat, seg=30, close=False)
    for y in (0.05, 0.4):
        for i in range(12):
            a = i * math.pi / 6
            r = 0.158 if y < 0.2 else 0.166
            k.ball(math.cos(a) * r, y, math.sin(a) * r, 0.01, BISQUE, seg=5)
    k.seat('chair', 0, 0.455, 0.12, 0, say)
    k.col(-0.18, 0, -0.18, 0.18, 0.44, 0.18, False)


variant('clay_stool_blue', 'clay_stool', mat='glaze_cobalt')
variant('clay_stool_white', 'clay_stool', mat='glaze_white')
variant('paint_stool', 'clay_stool', mat='glaze_white', say='坐到画案前')


# ================================================================ glazing and painting
CROCKS = [(-1.25 + i * 0.5, 0.02) for i in range(6)]


@item('glaze_bench')
def glaze_bench(k):
    """Long low bench with six crocks of glaze (middles at x = -1.25 + 0.5 i, surface at y 0.92), worked from +z."""
    w = 1.62
    for sx in (-1.5, 0, 1.5):
        for sz in (-0.24, 0.26):
            k.box(sx - 0.04, 0, sz - 0.04, sx + 0.04, 0.56, sz + 0.04, W, r=0.005, seg=1)
        k.box(sx - 0.025, 0.12, -0.24, sx + 0.025, 0.18, 0.26, W)
    k.box(-w, 0.56, -0.34, w, 0.62, 0.36, BD, r=0.008, seg=1)
    k.box(-w + 0.05, 0.14, -0.3, w - 0.05, 0.17, 0.3, BD)
    for i, (x, z) in enumerate(CROCKS):
        k.lathe([(0, 0.62), (0.17, 0.62), (0.19, 0.66), (0.205, 0.8), (0.2, 0.93), (0.215, 0.955), (0.215, 0.975), (0.195, 0.98), (0.183, 0.96), (0.186, 0.9), (0.18, 0.7)], 'saggar', x=x, z=z, seg=24, close=False)
        k.lathe([(0.184, 0.918), (0.1, 0.92), (0, 0.92)], GLAZES[i], x=x, z=z, seg=24, close=False)
        k.lathe([(0.2055, 0.80), (0.2035, 0.86), (0.2, 0.93), (0.216, 0.957), (0.216, 0.976)], GLAZES[i], x=x, z=z, seg=24, close=False)      # what has run over the rim
        k.box(x - 0.05, 0.63, z + 0.196, x + 0.05, 0.69, z + 0.205, 'paper')
        k.tube([(x + 0.12, 0.88, z - 0.06), (x + 0.2, 1.22, z - 0.13)], 0.009, 'boxwood', seg=8)
    rnd = random.Random(5)
    for i in range(9):                                                         # below: buckets and jars of powder
        x = -1.35 + i * 0.335
        if i % 3 == 1:
            k.lathe([(0, 0.17), (0.105, 0.17), (0.13, 0.42), (0.136, 0.425), (0.122, 0.425), (0.1, 0.2)], 'steel', x=x, seg=20, close=False)
            k.lathe([(0.12, 0.38), (0, 0.38)], GLAZES[i % 6], x=x, seg=20, close=False)
        else:
            small(k, 'jar', x, 0.17, 0.02, 0.27 + rnd.uniform(-0.02, 0.02), 'saggar', 14)
            k.lathe([(0, 0.0), (0.09, 0.0), (0.095, 0.012), (0, 0.03)], BD, x=x, z=0.02, y=0.445, seg=16)
    k.col(-w, 0, -0.34, w, 0.96, 0.36, False)


@item('paint_table')
def paint_table(k):
    """Table of a painter of blue-and-white (sits on +z): a jar on a banding wheel, brushes, saucers of cobalt."""
    for sx in (-0.66, 0.66):
        for sz in (-0.3, 0.3):
            k.box(sx - 0.03, 0, sz - 0.03, sx + 0.03, 0.7, sz + 0.03, W, r=0.005, seg=1)
    k.box(-0.72, 0.62, -0.36, 0.72, 0.7, 0.36, W, r=0.004, seg=1)
    k.box(-0.76, 0.7, -0.4, 0.76, 0.735, 0.4, BD, r=0.008, seg=1)
    k.lathe([(0, 0), (0.09, 0), (0.09, 0.012), (0.03, 0.02), (0.03, 0.06), (0.11, 0.066), (0.115, 0.075), (0.11, 0.082), (0, 0.082)], 'tea_iron', y=0.735, x=0.02, z=-0.05, seg=28)
    blue_jar(k, 0.02, 0.817, -0.05, 0.3)
    for i, (x, z) in enumerate(((0.36, 0.1), (0.49, -0.02), (0.36, -0.14))):
        pot(k, 'plate', x, 0.735, z, 0.02, 'ceramic', 14, 2.6, n=1)
        k.lathe([(0.036, 0.0), (0, 0.001)], 'glaze_cobalt', x=x, z=z, y=0.7445, seg=16, close=False)
    pot(k, 'cup', -0.42, 0.735, -0.18, 0.12, 'glaze_white', 18)
    for i in range(6):
        a = i * 1.05
        k.tube([(-0.42 + math.cos(a) * 0.02, 0.75, -0.18 + math.sin(a) * 0.02), (-0.42 + math.cos(a) * 0.05, 0.97, -0.18 + math.sin(a) * 0.05)], 0.004, 'bamboo', seg=6)
        k.ball(-0.42 + math.cos(a) * 0.053, 0.99, -0.18 + math.sin(a) * 0.053, 0.008, 'ink_black', sy=2.6, seg=6)
    for (x, z, a) in ((-0.2, 0.18, 70), (-0.24, 0.24, 78)):
        with k.push(x, 0.742, z, yaw=a):
            k.cyl(0, 0, -0.1, 0.004, 0.2, 'bamboo', axis='z', seg=6)
    for (x, z, f, h) in ((-0.6, 0.1, 'vase', 0.2), (-0.6, -0.12, 'bowl', 0.075), (0.62, -0.24, 'meiping', 0.22)):
        pot(k, f, x, 0.735, z, h, 'glaze_white' if f != 'bowl' else BISQUE, 14)
    k.lamp(0, 1.5, 0.0, power=14, color=(1.0, 0.86, 0.68))
    k.col(-0.76, 0, -0.4, 0.76, 0.735, 0.4, False)


def blue_jar(k, x, y, z, h, form='jar', seg=26, seed=1):
    """White jar with bands and a scroll of leaves in cobalt, laid on as thin relief."""
    pot(k, form, x, y, z, h, 'glaze_white', seg, n=3, foot=BISQUE)
    p = [(r * h, q * h) for r, q in smooth(FORMS[form], 3)]

    def rad(q):
        for (r0, y0), (r1, y1) in zip(p[1:], p[2:]):
            if y0 <= q <= y1:
                return r0 + (r1 - r0) * (q - y0) / max(1e-6, y1 - y0)
        return p[-1][0]
    e = 0.0012
    for a, b in ((0.05, 0.065), (0.09, 0.1), (0.78, 0.79), (0.82, 0.845), (0.975, 0.995)):
        k.lathe([(rad(a * h) + e, a * h), (rad((a + b) / 2 * h) + e, (a + b) / 2 * h), (rad(b * h) + e, b * h)], 'glaze_cobalt', x=x, y=y, z=z, seg=seg, close=False)
    at = lambda q, v, o=e: (x + math.cos(q) * (rad(v * h) + o), y + v * h, z + math.sin(q) * (rad(v * h) + o))      # noqa: E731

    def leaf(q, v, L, a, w):
        """A brush stroke: starts at (angle, height), runs L in the direction a."""
        R = rad(v * h)
        rows = []
        for i in range(6):
            t = i / 5
            s = L * t
            bend = a + 0.7 * t
            u, up = s * math.cos(bend), s * math.sin(bend)
            wd = w * math.sin(math.pi * min(1, t * 0.92 + 0.08)) ** 0.8
            nx, ny = -math.sin(bend) * wd, math.cos(bend) * wd
            rows.append([at(q + (u + nx * g) / R, v + (up + ny * g) / h, e * 1.3) for g in (-1, 0, 1)])
        k.strip(rows, 'glaze_cobalt')
    n = 6
    for i in range(n):
        q = i * 2 * math.pi / n
        for m in range(8):                                                 # flower
            leaf(q, 0.46, h * 0.075, m * math.pi / 4, h * 0.014)
        for sg, v in ((1, 0.32), (-1, 0.62)):
            for j in range(3):
                leaf(q + math.pi / n + (j - 1) * 0.13, v + 0.02 * j, h * 0.11, (0.5 if sg > 0 else -0.9) + j * 0.7, h * 0.016)
    m = 18
    for i in range(m):                                                     # leaves standing round the foot
        leaf(i * 2 * math.pi / m, 0.115, h * 0.09, math.pi / 2 - 0.35, h * 0.012)


@item('jar_blue', form='jar', h=0.62)
def jar_blue(k, form='jar', h=0.62):
    blue_jar(k, 0, 0, 0, h, form, 30)
    k.col(-h * 0.45, 0, -h * 0.45, h * 0.45, h, h * 0.45, False)


variant('meiping_blue', 'jar_blue', form='meiping', h=0.46)


@item('big_pot', form='meiping', h=0.8, mat='glaze_celadon')
def big_pot(k, form='meiping', h=0.8, mat='glaze_celadon', wide=1.0):
    pot(k, form, 0, 0, 0, h, mat, 30, wide, foot=BISQUE, n=4)
    r = max(q for q, _ in FORMS[form]) * h * wide
    k.col(-r, 0, -r, r, h, r, False)


variant('big_pot_red', 'big_pot', form='bottle', h=0.52, mat='glaze_red')
variant('big_pot_sky', 'big_pot', form='vase', h=0.55, mat='glaze_sky')
variant('big_pot_iron', 'big_pot', form='jar', h=0.42, mat='glaze_iron')
variant('water_jar', 'big_pot', form='jar', h=0.95, mat='saggar', wide=0.95)
variant('water_jar_amber', 'big_pot', form='jar', h=0.7, mat='glaze_amber', wide=1.05)


@item('plinth', h=0.75)
def plinth(k, h=0.75, w=0.42):
    k.box(-w / 2, 0, -w / 2, w / 2, 0.04, w / 2, W)
    k.box(-w / 2 + 0.02, 0.04, -w / 2 + 0.02, w / 2 - 0.02, h - 0.03, w / 2 - 0.02, 'limewash', r=0.004, seg=1)
    k.box(-w / 2, h - 0.03, -w / 2, w / 2, h, w / 2, W, r=0.004, seg=1)
    k.col(-w / 2, 0, -w / 2, w / 2, h, w / 2, False)


variant('plinth_low', 'plinth', h=0.45, w=0.55)

SHELF = dict(boards=(0.42, 0.9, 1.38, 1.86), xs=(-0.78, 0.0, 0.78))


@item('show_shelf')
def show_shelf(k):
    """Where the player's own pots stand: four boards of three places (SHELF), back at z = -0.2. Empty when new."""
    for sx in (-1.18, -0.39, 0.39, 1.18):
        k.box(sx - 0.022, 0, -0.2, sx + 0.022, 2.24, -0.156, W, r=0.003, seg=1)
        k.box(sx - 0.022, 0, 0.156, sx + 0.022, 2.24, 0.2, W, r=0.003, seg=1)
        k.box(sx - 0.018, 0.06, -0.16, sx + 0.018, 0.1, 0.16, W)
        k.box(sx - 0.018, 2.18, -0.16, sx + 0.018, 2.22, 0.16, W)
    k.box(-1.24, 2.22, -0.22, 1.24, 2.26, 0.22, W, r=0.004, seg=1)
    for y in SHELF['boards']:
        k.box(-1.2, y - 0.03, -0.19, 1.2, y, 0.19, BD, r=0.003, seg=1)
        for x in SHELF['xs']:                                                  # a small mat for each
            k.lathe([(0, y), (0.105, y), (0.108, y + 0.002), (0.104, y + 0.004), (0, y + 0.004)], 'rattan', x=x, seg=22, close=False)
    k.box(-1.2, 0.06, -0.19, 1.2, 0.09, 0.19, BD)
    for sx in (-0.78, 0, 0.78):
        k.box(sx - 0.34, 0.09, -0.15, sx + 0.34, 0.33, 0.15, 'rattan', r=0.02, seg=1)
    k.col(-1.24, 0, -0.22, 1.24, 2.26, 0.22, True)
    k.lamp(0, 2.12, 0.34, power=20, color=(1.0, 0.84, 0.64))


@item('tool_board')
def tool_board(k):
    """Board on the wall with the potter's tools: ribs, loops, needles, callipers, a wire (centre at its middle)."""
    k.box(-0.7, -0.4, 0, 0.7, 0.4, 0.025, BD, r=0.004, seg=1)
    k.box(-0.74, -0.44, 0, 0.74, -0.4, 0.05, W)
    k.box(-0.74, 0.4, 0, 0.74, 0.44, 0.05, W)
    for i in range(7):
        x = -0.6 + i * 0.13
        k.cyl(x, 0.28, 0.025, 0.006, 0.03, 'brass', axis='z', seg=8)
        L = 0.17 + 0.02 * (i % 3)
        k.cyl(x, 0.28 - L, 0.045, 0.008, L, 'boxwood', seg=8)
        if i % 3 == 0:
            k.tube([(x, 0.28 - L, 0.045), (x - 0.025, 0.22 - L, 0.045), (x, 0.19 - L, 0.045), (x + 0.025, 0.22 - L, 0.045), (x, 0.28 - L, 0.045)], 0.002, 'steel', seg=5)
        elif i % 3 == 1:
            k.cyl(x, 0.2 - L, 0.045, 0.0025, 0.08, 'steel', seg=6)
        else:
            k.box(x - 0.016, 0.2 - L, 0.043, x + 0.016, 0.28 - L, 0.047, 'steel', r=0.0015)
    for i, (x, r) in enumerate(((0.38, 0.05), (0.52, 0.042), (0.62, 0.035))):
        k.cyl(x, 0.24, 0.026, r, 0.008, 'boxwood', axis='z', seg=22)
    for x, s in ((-0.5, -1), (-0.5, 1)):                                      # callipers
        k.tube([(x, -0.06, 0.04), (x + s * 0.07, -0.14, 0.04), (x + s * 0.075, -0.24, 0.04), (x + s * 0.02, -0.31, 0.04)], 0.005, 'steel', seg=6)
    k.tube([(-0.2, -0.08, 0.04), (-0.27, -0.2, 0.04), (-0.2, -0.3, 0.04), (-0.13, -0.2, 0.04), (-0.2, -0.08, 0.04)], 0.0025, 'steel', seg=5)
    for x in (-0.24, -0.16):
        k.cyl(x - 0.0, -0.36, 0.04, 0.009, 0.07, 'boxwood', seg=8)
    for i in range(4):                                                         # brushes
        x = 0.1 + i * 0.09
        k.cyl(x, -0.24, 0.04, 0.007, 0.2, 'bamboo', seg=8)
        k.ball(x, -0.27, 0.04, 0.012, 'food_cream', sy=2.4, seg=8)
    k.box(0.48, -0.34, 0.025, 0.66, -0.02, 0.03, 'indigo')


HANGING.add('tool_board')


# ================================================================ kiln and yard
def saggar(k, x, y, z, r=0.17, h=0.2, mat='saggar', seg=14, lid=True):
    """`lid`: another one stands on it, so that only its rim shows."""
    k.lathe([(r * 0.96, 0), (r, 0.012), (r, h - 0.012), (r * 1.03, h - 0.004), (r * 0.9, h)] + ([] if lid else [(r * 0.88, 0.05), (0, 0.03)]), mat, x=x, y=y, z=z, seg=seg, close=False)


@item('saggar_wall', w=1.6)
def saggar_wall(k, w=1.6, rows=4, seed=1):
    """Garden wall of old saggars laid in courses, moss and small plants in the open ones on top."""
    rnd = random.Random(seed)
    n = 5
    r = w / n / 2
    for j in range(rows):
        for i in range(n if j % 2 == 0 else n - 1):
            x = -w / 2 + r + i * 2 * r + (0 if j % 2 == 0 else r)
            top = j == rows - 1 or (j == rows - 2 and i in ())
            saggar(k, x, j * 0.205, rnd.uniform(-0.012, 0.012), r * rnd.uniform(0.95, 0.99), 0.205, 'saggar' if rnd.random() < 0.62 else 'saggar_dark', 12, not top)
            if top and rnd.random() < 0.6:
                k.ball(x, j * 0.205 + 0.15, 0, r * 0.8, 'moss', sy=0.45, seg=10)
                for q in range(5):
                    a, L = rnd.uniform(0, 6.28), rnd.uniform(0.1, 0.2)
                    k.strip([[(x - 0.006, j * 0.205 + 0.18, 0), (x + 0.006, j * 0.205 + 0.18, 0)], [(x + math.cos(a) * L * 0.4 - 0.008, j * 0.205 + 0.18 + L * 0.8, math.sin(a) * L * 0.4), (x + math.cos(a) * L * 0.4 + 0.008, j * 0.205 + 0.18 + L * 0.8, math.sin(a) * L * 0.4)], [(x + math.cos(a) * L, j * 0.205 + 0.18 + L * 0.75, math.sin(a) * L)] * 2], 'leaf')
    k.col(-w / 2, 0, -r, w / 2, rows * 0.205, r, False)


variant('saggar_wall_low', 'saggar_wall', rows=3, seed=12)


@item('saggar_stack')
def saggar_stack(k, seed=1, n=3, h=6):
    """Columns of saggars as they stand in the kiln."""
    rnd = random.Random(seed)
    for i in range(n):
        x = (i - (n - 1) / 2) * 0.36
        m = h - (i * 2 + seed) % 3
        for j in range(m):
            saggar(k, x + rnd.uniform(-0.01, 0.01), j * 0.2, rnd.uniform(-0.02, 0.02), 0.17, 0.2, 'saggar' if rnd.random() < 0.5 else 'saggar_dark', 14, j < m - 1)
        pot(k, ('bowl', 'cup', 'jar')[i % 3], x, (m - 1) * 0.2 + 0.04, 0, 0.12, GLAZES[(i + seed) % 6], 16)
    k.col(-n * 0.18, 0, -0.19, n * 0.18, h * 0.2 - 0.1, 0.19, False)


variant('saggar_stack_low', 'saggar_stack', seed=3, n=4, h=4)


@item('fire_wood', w=1.7)
def fire_wood(k, w=1.7, h=1.05, seed=1):
    """Split pine stacked between two stakes, the cut ends to the front (depth 0.5, back at z = -0.25)."""
    rnd = random.Random(seed)
    y, row = 0.06, 0
    k.box(-w / 2, 0, -0.18, w / 2, 0.05, -0.1, W)
    k.box(-w / 2, 0, 0.1, w / 2, 0.05, 0.18, W)
    while y < h:
        x = -w / 2 + rnd.uniform(0.03, 0.07)
        hh = rnd.uniform(0.085, 0.11)
        while x < w / 2 - 0.05:
            ww = rnd.uniform(0.08, 0.15)
            d = rnd.uniform(-0.03, 0.03)
            a = rnd.randrange(3)
            z0, z1 = -0.25 + d, 0.25 + d
            if a == 0:                                                        # half round, split side down
                p = [(x, y), (x + ww, y), (x + ww * 0.93, y + hh * 0.55), (x + ww * 0.7, y + hh * 0.9), (x + ww * 0.3, y + hh * 0.92), (x + ww * 0.06, y + hh * 0.5)]
            elif a == 1:                                                      # quarter
                p = [(x, y + hh * 0.05), (x + ww, y), (x + ww * 0.95, y + hh * 0.5), (x + ww * 0.6, y + hh * 0.93), (x + ww * 0.15, y + hh * 0.96)]
            else:
                p = [(x + ww * 0.1, y), (x + ww * 0.9, y + hh * 0.03), (x + ww, y + hh * 0.45), (x + ww * 0.8, y + hh * 0.95), (x + ww * 0.25, y + hh * 0.97), (x, y + hh * 0.5)]
            m = len(p)
            k.strip([[(q[0], q[1], z1) for q in p + p[:1]], [(q[0], q[1], z0) for q in p + p[:1]]], 'larch', flat=True)
            up = (p[5], p[4], p[3]) if m > 5 else (p[4], p[3], p[2])             # the fresh cut
            low = (p[0], p[1], p[2]) if m > 5 else (p[0], ((p[0][0] + p[1][0]) / 2, p[0][1]), p[1])
            for z, (a1, a2) in ((z1, (up, low)), (z0, (low, up))):
                k.strip([[(q[0], q[1], z) for q in a1], [(q[0], q[1], z) for q in a2]], 'maple', flat=True)
            x += ww + 0.004
        y += hh
        row += 1
    for sx in (-1, 1):
        k.cyl(sx * (w / 2 + 0.03), 0, 0.0, 0.03, h + 0.18, 'larch', seg=9)
    k.col(-w / 2 - 0.05, 0, -0.26, w / 2 + 0.05, h, 0.26, False)


variant('fire_wood_low', 'fire_wood', w=1.3, h=0.55, seed=4)


@item('kiln_door')
def kiln_door(k):
    """Bricks that close a door of the kiln while it burns (0.88 wide, 1.72 high), a spy hole in the middle."""
    n, w = 17, 0.88
    for j in range(n):
        y0, y1 = j * 1.72 / n, (j + 1) * 1.72 / n - 0.008
        cuts = [0, 0.22, 0.44, 0.66, 0.88] if j % 2 == 0 else [0, 0.11, 0.33, 0.55, 0.77, 0.88]
        for a, b in zip(cuts, cuts[1:]):
            if j == 11 and a <= 0.44 <= b:
                a = b - 0.06 if b - 0.44 > 0.06 else b
                if b - a < 0.02:
                    continue
            k.box(-w / 2 + a + 0.004, y0, -0.06, -w / 2 + b - 0.004, y1, 0.05 + 0.006 * ((j * 7 + int(a * 10)) % 3), 'old_brick' if (j + int(a * 9)) % 3 else 'soot_brick')
    k.box(-w / 2, 0, -0.07, w / 2, 1.72, -0.02, 'soil')


@item('kiln_log')
def kiln_log(k):
    """One piece of split pine to throw in, lying along x."""
    p = [(0.0, -0.035), (0.045, -0.012), (0.04, 0.03), (0.0, 0.042), (-0.042, 0.028), (-0.046, -0.014)]
    k.strip([[(x, q[1], q[0]) for q in p + p[:1]] for x in (-0.24, 0.24)], 'larch', flat=True)
    for x in (-0.24, 0.24):
        rows = [[(x, q[1], q[0]) for q in (p[0], p[1], p[2])], [(x, q[1], q[0]) for q in (p[5], p[4], p[3])]]
        k.strip(rows if x > 0 else rows[::-1], 'maple', flat=True)


@item('kiln_cart')
def kiln_cart(k):
    """Two-wheeled barrow with saggars on it."""
    k.box(-0.36, 0.42, -0.6, 0.36, 0.46, 0.5, BD, r=0.005, seg=1)
    for sx in (-1, 1):
        k.box(sx * 0.33 - 0.025, 0.36, -0.6, sx * 0.33 + 0.025, 0.42, 1.15, W)
        k.cyl(sx * 0.33, 0.39, 1.0, 0.022, 0.24, W, axis='z', seg=8)
        for a in range(12):
            q0, q1 = a * math.pi / 6, (a + 1) * math.pi / 6
            k.tube([(sx * 0.43, 0.3 + math.sin(q0) * 0.29, -0.1 + math.cos(q0) * 0.29), (sx * 0.43, 0.3 + math.sin(q1) * 0.29, -0.1 + math.cos(q1) * 0.29)], 0.022, W, seg=6)
            if a % 2 == 0:
                k.tube([(sx * 0.43, 0.3, -0.1), (sx * 0.43, 0.3 + math.sin(q0) * 0.28, -0.1 + math.cos(q0) * 0.28)], 0.012, W, seg=6)
        k.cyl(sx * 0.43 - 0.05, 0.3, -0.1, 0.045, 0.1, 'tea_iron', axis='x', seg=12)
        k.box(sx * 0.3 - 0.02, 0, 0.42, sx * 0.3 + 0.02, 0.4, 0.46, W)
    k.cyl(-0.45, 0.3, -0.1, 0.016, 0.9, 'tea_iron', axis='x', seg=8)
    k.box(-0.36, 0.46, -0.6, 0.36, 0.62, -0.57, BD)
    for i, (x, z) in enumerate(((-0.17, -0.36), (0.17, -0.36), (-0.17, 0.0), (0.17, 0.0), (0.0, 0.32))):
        for j in range(2 if i < 4 else 1):
            saggar(k, x, 0.46 + j * 0.2, z, 0.165, 0.2, 'saggar' if (i + j) % 2 else 'saggar_dark', 14)
    k.col(-0.48, 0, -0.62, 0.48, 0.86, 0.5, False)


@item('shard_heap')
def shard_heap(k, seed=2, r=0.75):
    """Heap of broken pots, as lies beside every old kiln."""
    rnd = random.Random(seed)
    k.lathe([(r, 0), (r * 0.8, 0.1), (r * 0.45, 0.26), (0, 0.34)], 'soil', seg=16, close=False)
    for _ in range(70):
        q, a = r * math.sqrt(rnd.random()), rnd.uniform(0, 6.28)
        h = 0.34 * (1 - (q / r) ** 1.4) + 0.01
        s, b = rnd.uniform(0.04, 0.11), rnd.uniform(0, 6.28)
        with k.push(math.cos(a) * q, h, math.sin(a) * q, yaw=math.degrees(b), pitch=rnd.uniform(-35, 35), roll=rnd.uniform(-35, 35)):
            m = rnd.choice(GLAZES + ('saggar', BISQUE, 'glaze_white', 'glaze_celadon'))
            rows = [[(s * (u - 0.5) * (1 - 0.3 * v), 0.02 * math.sin(math.pi * u) * s * 12 * 0.3 + 0.008, s * (v - 0.5)) for u in (0, 0.33, 0.66, 1)] for v in (0, 0.5, 1)]
            k.strip(rows[::-1], m)
            k.strip([[(p[0], p[1] - 0.006, p[2]) for p in row] for row in rows], BISQUE)
    k.col(-r * 0.7, 0, -r * 0.7, r * 0.7, 0.2, r * 0.7, False)


@item('kiln_altar')
def kiln_altar(k):
    """For the niche over the fire mouth: the kiln god in clay, a censer, two candles (0.6 wide)."""
    with k.push(0, 0, -0.02):
        k.lathe([(0, 0), (0.1, 0), (0.11, 0.05), (0.085, 0.16), (0.06, 0.24), (0.04, 0.27), (0, 0.27)], 'glaze_amber', sx=1.0, sz=0.7, seg=18)
        k.ball(0, 0.32, 0, 0.05, 'bisque', sy=1.15, seg=14)
        k.lathe([(0.052, 0.34), (0.055, 0.36), (0.03, 0.4), (0, 0.41)], 'glaze_iron', seg=14, close=False)
        for s in (-1, 1):
            k.ball(s * 0.09, 0.16, 0.02, 0.035, 'glaze_amber', sy=1.7, seg=10)
    pot(k, 'jar', 0, 0, 0.08, 0.07, 'brass', 16)
    for i in range(3):
        k.cyl(-0.012 + i * 0.012, 0.06, 0.08, 0.0018, 0.1, 'tassel_red', seg=5)
    for s in (-1, 1):
        k.cyl(s * 0.2, 0, 0.05, 0.014, 0.11, 'silk_red', seg=10)
        k.ball(s * 0.2, 0.125, 0.05, 0.008, 'glow', sy=1.8, seg=8)
    k.lamp(0, 0.2, 0.16, power=5, color=(1.0, 0.6, 0.3), radius=0.05)


HANGING.add('kiln_altar')


@item('shed_lamp')
def shed_lamp(k):
    """Enamel shade on a cord, hung from a beam (origin at the hook)."""
    k.cyl(0, -0.55, 0, 0.004, 0.55, 'black', seg=6)
    k.lathe([(0.03, -0.55), (0.035, -0.6), (0.17, -0.7), (0.175, -0.705), (0.16, -0.7), (0.03, -0.615)], 'verdigris', seg=24, close=False)
    k.ball(0, -0.66, 0, 0.034, 'glow', seg=12)
    k.lamp(0, -0.74, 0, power=30, color=(1.0, 0.76, 0.48), radius=0.12)


HANGING.add('shed_lamp')


@item('cage_lamp')
def cage_lamp(k):
    """Work lamp in a wire cage, hung from a hook in the crown of the kiln (origin at the hook)."""
    k.cyl(0, -0.08, 0, 0.004, 0.08, 'black', seg=6)
    k.lathe([(0.012, -0.08), (0.028, -0.09), (0.03, -0.13), (0.02, -0.135)], 'black_metal', seg=14)
    k.ball(0, -0.18, 0, 0.026, 'glow', sy=1.3, seg=10)
    for i in range(6):
        a = i * math.pi / 3
        k.tube([(math.cos(a) * 0.028, -0.12, math.sin(a) * 0.028), (math.cos(a) * 0.05, -0.17, math.sin(a) * 0.05), (math.cos(a) * 0.035, -0.24, math.sin(a) * 0.035), (0, -0.255, 0)], 0.0022, 'steel', seg=4)
    k.lathe([(0.05, -0.172), (0.0525, -0.175), (0.05, -0.178)], 'steel', seg=16, close=False)
    k.lamp(0, -0.2, 0, power=15, color=(1.0, 0.72, 0.42), radius=0.05)


HANGING.add('cage_lamp')


# ================================================================ signs
def panel(k, w, h, mat, frame=W, t=0.03):
    k.box(-w / 2 - 0.04, -h / 2 - 0.04, 0, w / 2 + 0.04, h / 2 + 0.04, t, frame, r=0.005, seg=1)
    k.box(-w / 2, -h / 2, t - 0.004, w / 2, h / 2, t + 0.006, mat, uv01='S')


@item('kiln_sign')
def kiln_sign(k):
    panel(k, 1.7, 0.52, 'sign_kiln')


@item('kiln_board')
def kiln_board(k):
    panel(k, 0.9, 0.675, 'kiln_chart')


@item('glaze_board')
def glaze_board(k):
    panel(k, 1.6, 0.8, 'glaze_chart')


@item('kiln_noren')
def kiln_noren(k):
    """Cloth over a door in two halves, hung from a bamboo pole (top at y 0)."""
    k.cyl(-0.85, 0, 0, 0.016, 1.7, 'bamboo', axis='x', seg=10)
    for s in (0, 1):
        rows = []
        for i in range(6):
            v = i / 5
            rows.append([(-0.75 + (s + u) * 0.75 + (0.004 if s else -0.004), -0.01 - v * 0.62, 0.012 * math.sin(u * 9 + s * 2) * v) for u in (0, 0.25, 0.5, 0.75, 1)])
        for i in range(5):
            for j in range(4):
                a, b, c, d = rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]
                u0, u1 = 0.5 * (s + j / 4), 0.5 * (s + (j + 1) / 4)
                k.quad(a, b, c, d, 'noren_kiln', uv=[(u0, 1 - i / 5), (u0, 1 - (i + 1) / 5), (u1, 1 - (i + 1) / 5), (u1, 1 - i / 5)], flat=False)


for n in ('kiln_sign', 'kiln_board', 'glaze_board', 'kiln_noren'):
    HANGING.add(n)

ALSO = ['kiln_door', 'kiln_log']               # placed by src/game/pottery
