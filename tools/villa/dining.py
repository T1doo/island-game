"""The furniture kit, third part: pieces for the public buildings (restaurant, café, bar, hotel lobby, shop).

Same conventions as furniture.py. These are placed by the dozen, so they are kept light: few bevel segments,
coarse lathes. Dining seats are plain 'chair' seats; the game finds the table in front of a sitter by itself.
"""
import math
import random

from decor import leaf_blade, pot
from furniture import handle
from kit import item, variant


# ================================================================ seating
# Seat markers name the front edge of the seat at the height of its top (kit.K.seat); the sitter's knees end up 7.5 cm
# past it. At a table that edge is taken a little further back than it is, so that the arms reach the plate and the
# thighs still clear the table top: SIT is how far in front of the middle of the chair it lies.
SIT = 0.165


@item('cafe_chair')
def cafe_chair(k, wood='walnut', seat='rattan'):
    """Bentwood bistro chair: round seat, hoop back."""
    for sx in (-1, 1):
        k.tube([(sx * 0.19, 0, 0.19), (sx * 0.16, 0.45, 0.15)], 0.014, wood, seg=6)
        k.tube([(sx * 0.19, 0, -0.2), (sx * 0.17, 0.45, -0.17), (sx * 0.19, 0.8, -0.22)], 0.014, wood, seg=6)
    k.cyl(0, 0.44, 0, 0.21, 0.03, wood, seg=16)
    k.cyl(0, 0.47, 0, 0.19, 0.012, seat, seg=16)
    k.tube([(-0.19, 0.8, -0.22), (-0.13, 0.9, -0.24), (0, 0.93, -0.25), (0.13, 0.9, -0.24), (0.19, 0.8, -0.22)], 0.014, wood, seg=6)
    k.tube([(-0.17, 0.62, -0.2), (0, 0.63, -0.23), (0.17, 0.62, -0.2)], 0.011, wood, seg=5)
    k.tube([(0, 0.63, -0.23), (0, 0.93, -0.25)], 0.009, wood, seg=5)
    k.seat('chair', 0, 0.5, SIT, 0)
    k.col(-0.21, 0, -0.24, 0.21, 0.62, 0.21)


variant('cafe_chair_black', 'cafe_chair', wood='black_metal', seat='leather_tan')
variant('cafe_chair_oak', 'cafe_chair', wood='oak', seat='linen')


@item('rest_chair', fabric='teal_fabric')
def rest_chair(k, fabric='teal_fabric', wood='walnut'):
    """Upholstered restaurant chair with a curved back (a lighter cousin of dining_chair)."""
    for sx in (-1, 1):
        k.tube([(sx * 0.21, 0, 0.21), (sx * 0.19, 0.42, 0.19)], 0.016, wood, seg=6, r_end=0.02)
        k.tube([(sx * 0.2, 0, -0.21), (sx * 0.2, 0.44, -0.2), (sx * 0.21, 0.84, -0.27)], 0.016, wood, seg=6)
    k.box(-0.23, 0.42, -0.22, 0.23, 0.49, 0.24, fabric, r=0.025, seg=1)
    rows = []
    for j in range(3):
        y = 0.56 + j * 0.15
        rows.append([(math.sin(a) * 0.25, y, -0.2 - 0.07 * math.cos(a) - 0.03 * j) for a in (-1.0, -0.5, 0, 0.5, 1.0)])
    k.strip(rows, fabric)
    k.strip([r[::-1] for r in [[(p[0] * 1.04, p[1], p[2] - 0.025) for p in row] for row in rows]], wood)
    k.seat('chair', 0, 0.5, SIT, 0)
    k.col(-0.23, 0, -0.27, 0.23, 0.62, 0.24)


variant('rest_chair_tan', 'rest_chair', fabric='leather_tan', wood='oak')
variant('rest_chair_cream', 'rest_chair', fabric='linen', wood='walnut')
variant('rest_chair_navy', 'rest_chair', fabric='navy', wood='oak')


@item('terrace_chair')
def terrace_chair(k, wood='teak', cloth='linen_white'):
    """Light folding-style terrace chair: slatted teak with a seat pad."""
    for sx in (-1, 1):
        k.box(sx * 0.21 - 0.016, 0, 0.17, sx * 0.21 + 0.016, 0.44, 0.2, wood, flat=True)
        k.box(sx * 0.21 - 0.016, 0, -0.22, sx * 0.21 + 0.016, 0.86, -0.19, wood, flat=True)
        k.box(sx * 0.21 - 0.016, 0.6, -0.2, sx * 0.21 + 0.016, 0.63, 0.2, wood, flat=True)
    k.box(-0.23, 0.41, -0.22, 0.23, 0.44, 0.22, wood, flat=True)
    k.box(-0.21, 0.44, -0.2, 0.21, 0.48, 0.2, cloth, r=0.015, seg=1)
    for yy in (0.6, 0.72, 0.82):
        k.box(-0.2, yy, -0.215, 0.2, yy + 0.07, -0.195, wood, flat=True)
    k.seat('chair', 0, 0.5, SIT, 0)
    k.col(-0.23, 0, -0.22, 0.23, 0.62, 0.22)


variant('terrace_chair_teal', 'terrace_chair', cloth='teal_fabric')


@item('pub_stool')
def pub_stool(k, leather='leather_tan', metal='black_metal'):
    """Bar stool on a pedestal with a foot ring (lighter than bar_stool)."""
    k.cyl(0, 0, 0, 0.2, 0.015, metal, seg=12)
    k.cyl(0, 0.015, 0, 0.025, 0.7, metal, seg=6)
    k.lathe([(0.15, 0.25), (0.15, 0.27)], 'brass', seg=10, close=False)
    k.box(-0.15, 0.255, -0.01, 0.15, 0.265, 0.01, 'brass', flat=True)
    k.box(-0.01, 0.255, -0.15, 0.01, 0.265, 0.15, 'brass', flat=True)
    k.lathe([(0.17, 0.72), (0.19, 0.75), (0.185, 0.79), (0.1, 0.805), (0, 0.808)], leather, seg=12)
    with k.push(0, 0.79, -0.16, pitch=-6):
        k.box(-0.15, 0, -0.012, 0.15, 0.15, 0.012, leather, r=0.01, seg=1)
    k.seat('chair', 0, 0.82, SIT + 0.05, 0)
    k.col(-0.2, 0, -0.2, 0.2, 0.8, 0.2)


variant('pub_stool_teal', 'pub_stool', leather='teal_fabric', metal='brass')


@item('booth', w=1.3)
def booth(k, w=1.3, fabric='leather_tan', wood='walnut', seats=2):
    """Banquette: deep padded bench with a tall channelled back (back against z = -0.33)."""
    d = 0.6
    k.box(-w / 2, 0, -d / 2 - 0.03, w / 2, 0.14, d / 2 - 0.05, wood)
    k.box(-w / 2, 0.14, -d / 2 - 0.03, w / 2, 0.3, d / 2, wood, r=0.01, seg=1)
    k.box(-w / 2 + 0.01, 0.3, -d / 2 + 0.06, w / 2 - 0.01, 0.47, d / 2, fabric, r=0.04, seg=2)
    k.box(-w / 2, 0.14, -d / 2 - 0.03, w / 2, 1.22, -d / 2 + 0.04, wood, r=0.01, seg=1)
    n = max(2, round(w / 0.22))
    cw = (w - 0.04) / n
    for i in range(n):
        x0 = -w / 2 + 0.02 + i * cw
        k.box(x0 + 0.006, 0.46, -d / 2 + 0.03, x0 + cw - 0.006, 1.16, -d / 2 + 0.13, fabric, r=0.035, seg=2)
    for i in range(seats):
        x = (i - (seats - 1) / 2) * (w / seats)
        k.seat('chair', x, 0.49, SIT + 0.03, 0)
    k.col(-w / 2, 0, -d / 2 - 0.03, w / 2, 0.62, d / 2)
    k.col(-w / 2, 0, -d / 2 - 0.03, w / 2, 1.22, -d / 2 + 0.1)


variant('booth_long', 'booth', w=2.6, seats=4)
variant('booth_teal', 'booth', w=1.3, fabric='teal_fabric', wood='oak')
variant('booth_teal_long', 'booth', w=2.6, seats=4, fabric='teal_fabric', wood='oak')
variant('booth_green', 'booth', w=1.9, seats=3, fabric='sage_fabric', wood='oak')


@item('lobby_sofa')
def lobby_sofa(k, r=1.0, fabric='sand_fabric'):
    """Round waiting sofa with a planter in the middle (hotel lobby)."""
    k.cyl(0, 0, 0, r - 0.04, 0.12, 'black_metal', seg=28)
    k.lathe([(r, 0.12), (r, 0.36), (r - 0.04, 0.44), (0.42, 0.44), (0.42, 0.12)], fabric, seg=28)
    k.lathe([(0.44, 0.44), (0.46, 0.84), (0.4, 0.9), (0.3, 0.9), (0.3, 0.44)], fabric, seg=28)
    k.lathe([(0.3, 0.9), (0.24, 0.9), (0.24, 0.86), (0, 0.86)], 'soil', seg=20, close=False)
    rnd = random.Random(3)
    for i in range(16):
        a = i * 2.39996
        L = rnd.uniform(0.5, 0.95)
        el = rnd.uniform(0.5, 1.3)
        tip = (math.cos(a) * math.cos(el) * L, 0.88 + math.sin(el) * L, math.sin(a) * math.cos(el) * L)
        leaf_blade(k, (0, 0.86, 0), tip, L * 0.3, 'leaf' if i % 3 else 'leaf_dark', sag=L * 0.35, n=4, side=(-math.sin(a), 0, math.cos(a)))
    for i in range(6):
        a = i * math.pi / 3
        k.seat('chair', math.sin(a) * (r - 0.34 + SIT), 0.48, math.cos(a) * (r - 0.34 + SIT), math.degrees(a))
    k.col(-r, 0, -r, r, 0.62, r)


# ================================================================ tables
@item('table2')
def table2(k, w=0.75, d=0.75, top='walnut', base='black_metal', h=0.75):
    """Café table on a pedestal."""
    k.box(-w / 2, h - 0.035, -d / 2, w / 2, h, d / 2, top, r=0.01, seg=1)
    k.cyl(0, 0.02, 0, 0.035, h - 0.055, base, seg=10)
    k.lathe([(0.24, 0), (0.24, 0.012), (0.06, 0.035), (0, 0.035)], base, seg=16)
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)


variant('table2_marble', 'table2', top='marble', base='brass')
variant('table2_oak', 'table2', top='oak')
variant('table4', 'table2', w=1.25, d=0.8)
variant('table4_marble', 'table2', w=1.25, d=0.8, top='marble', base='brass')
variant('table4_oak', 'table2', w=1.25, d=0.8, top='oak')
variant('table_high', 'table2', w=0.65, d=0.65, top='marble_black', base='brass', h=1.08)


@item('banquet_table')
def banquet_table(k, r=0.95, top='walnut', h=0.76):
    """Big round table with a glass turntable, for the private dining rooms."""
    k.cyl(0, h - 0.045, 0, r, 0.045, top, seg=36, bev=0.012)
    k.lathe([(0.42, 0), (0.42, 0.03), (0.16, 0.08), (0.12, 0.45), (0.2, h - 0.1), (0.5, h - 0.045)], top, seg=20)
    k.cyl(0, h, 0, 0.12, 0.022, 'brass', seg=16)
    k.cyl(0, h + 0.022, 0, r * 0.55, 0.012, 'glass_frost', seg=32)
    k.lathe([(0.07, 0.034), (0.11, 0.06), (0.12, 0.16), (0.07, 0.24), (0.05, 0.3), (0.06, 0.31)], 'ceramic', y=h, seg=14)
    rnd = random.Random(5)
    for i in range(7):
        a = i * 0.9
        tip = (math.cos(a) * rnd.uniform(0.1, 0.2), h + rnd.uniform(0.46, 0.62), math.sin(a) * rnd.uniform(0.1, 0.2))
        k.tube([(0, h + 0.28, 0), tip], 0.004, 'leaf_dark', seg=4)
        k.ball(tip[0], tip[1], tip[2], 0.035, rnd.choice(['coral_fabric', 'linen_white', 'coral_fabric']), seg=6)
    k.col(-r * 0.8, 0, -r * 0.8, r * 0.8, h, r * 0.8)


def _setting(k, x, z, yaw, chop=True):
    """One place: a charger plate (the game sets the dish that is served on it), a folded napkin on the left with
    the fork or the chopsticks on the right. The sitter is on the +z side, looking towards -z."""
    with k.push(x, 0, z, yaw=yaw):
        k.lathe([(0, 0.0045), (0.084, 0.0045), (0.113, 0.0092), (0.1265, 0.0128), (0.100, 0.003), (0, 0.003)], 'stoneware', seg=22)
        # the napkin: two folds, the upper one a little narrower
        k.box(-0.217, 0, -0.088, -0.143, 0.005, 0.088, 'sand_fabric', flat=True)
        k.box(-0.214, 0.005, -0.086, -0.146, 0.0095, 0.085, 'sand_fabric', flat=True)
        if chop:
            k.box(0.15, 0, -0.1, 0.2, 0.012, -0.08, 'ceramic', flat=True)
            for dx in (0.165, 0.182):
                k.box(dx - 0.003, 0.008, -0.11, dx + 0.003, 0.014, 0.1, 'walnut', flat=True)
        else:
            # fork: handle, neck, head and tines
            k.box(-0.1845, 0.0095, 0.012, -0.1755, 0.0125, 0.082, 'brass', flat=True)
            k.box(-0.1820, 0.0100, -0.030, -0.1780, 0.0125, 0.012, 'brass', flat=True)
            k.box(-0.1895, 0.0095, -0.054, -0.1705, 0.0118, -0.030, 'brass', flat=True)
            for i in range(4):
                k.box(-0.1895 + i * 0.0053, 0.0098, -0.084, -0.1864 + i * 0.0053, 0.0116, -0.054, 'brass', flat=True)
            # knife: handle and blade
            k.box(0.1530, 0, 0.010, 0.1625, 0.0048, 0.092, 'brass', flat=True)
            k.box(0.1515, 0.0012, -0.086, 0.1645, 0.0030, 0.010, 'brass', flat=True)


@item('setting2')
def setting2(k, d=0.75, n=1, L=0.0, chop=False, centre='candle'):
    """Places laid on a table: n across each long side (d = the table's depth). Origin on the table top."""
    for i in range(n):
        x = (i - (n - 1) / 2) * (L / max(n, 1))
        _setting(k, x, d / 2 - 0.19, 0, chop=chop)
        _setting(k, x, -d / 2 + 0.19, 180, chop=chop)
    if centre == 'candle':
        k.cyl(0, 0, 0, 0.035, 0.07, 'glass_frost', seg=10)
        k.ball(0, 0.05, 0, 0.014, 'glow', sy=1.6, seg=6)
    elif centre == 'flower':
        k.lathe([(0.03, 0), (0.045, 0.05), (0.02, 0.11), (0.025, 0.12)], 'ceramic', seg=10)
        for i in range(4):
            a = i * 1.7
            tip = (math.cos(a) * 0.05, 0.2 + 0.03 * i, math.sin(a) * 0.05)
            k.tube([(0, 0.11, 0), tip], 0.003, 'leaf_dark', seg=4)
            k.ball(tip[0], tip[1], tip[2], 0.022, 'coral_fabric' if i % 2 else 'linen_white', seg=6)


variant('setting4', 'setting2', d=0.8, n=2, L=1.25)
variant('setting2_chop', 'setting2', chop=True, centre='flower')
variant('setting4_chop', 'setting2', d=0.8, n=2, L=1.25, chop=True, centre='flower')
variant('setting2_cafe', 'setting2', centre='flower')


@item('setting_round')
def setting_round(k, r=0.95, n=8, dishes=True, chop=True):
    """Places round a round table, with little dishes on the banquet table's turntable. Origin on the table top."""
    for i in range(n):
        a = i * 2 * math.pi / n
        _setting(k, math.sin(a) * (r - 0.19), math.cos(a) * (r - 0.19), math.degrees(a), chop=chop)
    if dishes:
        rnd = random.Random(2)
        for i in range(6):
            a = i * math.pi / 3 + 0.3
            x, z = math.cos(a) * 0.34, math.sin(a) * 0.34
            k.lathe([(0.05, 0.034), (0.085, 0.05), (0.09, 0.065), (0.06, 0.045), (0, 0.045)], 'ceramic', x=x, z=z, seg=10)
            k.ball(x, 0.062, z, 0.05, rnd.choice(['food_green', 'food_orange', 'food_berry', 'food_bread']), sy=0.4, seg=8)
    else:
        k.lathe([(0.03, 0), (0.045, 0.05), (0.02, 0.11), (0.025, 0.12)], 'ceramic', seg=10)
        for i in range(4):
            a = i * 1.7
            tip = (math.cos(a) * 0.05, 0.2 + 0.03 * i, math.sin(a) * 0.05)
            k.tube([(0, 0.11, 0), tip], 0.003, 'leaf_dark', seg=4)
            k.ball(tip[0], tip[1], tip[2], 0.022, 'coral_fabric' if i % 2 else 'linen_white', seg=6)


variant('setting_round4', 'setting_round', r=0.55, n=4, dishes=False, chop=False)


# ================================================================ bar and counters
@item('bar_counter', w=3.0)
def bar_counter(k, w=3.0, d=0.7, front='walnut', top='marble_black', rail=True, h=1.1):
    """Bar: fluted front (towards +z, where the stools stand), stone top with an overhang, brass foot rail."""
    k.box(-w / 2, 0.1, -d / 2 + 0.1, w / 2, h - 0.05, d / 2 - 0.2, front)
    k.box(-w / 2, 0, -d / 2 + 0.12, w / 2, 0.1, d / 2 - 0.24, 'black_metal')
    n = int(w / 0.075)
    fw = w / n
    for i in range(n):
        x = -w / 2 + i * fw
        k.box(x + 0.006, 0.1, d / 2 - 0.2, x + fw - 0.006, h - 0.05, d / 2 - 0.18, front, r=0.008, seg=1)
    k.box(-w / 2 - 0.02, h - 0.05, -d / 2, w / 2 + 0.02, h, d / 2, top, r=0.008, seg=1)
    k.box(-w / 2, 0.86, -d / 2, w / 2, 0.9, -d / 2 + 0.34, 'steel')                    # work top on the bartender's side
    if rail:
        k.tube([(-w / 2 + 0.05, 0.2, d / 2 - 0.08), (w / 2 - 0.05, 0.2, d / 2 - 0.08)], 0.018, 'brass', seg=8)
        for i in range(max(2, round(w / 1.1)) + 1):
            x = -w / 2 + 0.1 + i * (w - 0.2) / max(2, round(w / 1.1))
            k.tube([(x, 0.2, d / 2 - 0.08), (x, 0.2, d / 2 - 0.2)], 0.012, 'brass', seg=6)
    k.box(-w / 2 + 0.03, h - 0.06, d / 2 - 0.19, w / 2 - 0.03, h - 0.052, d / 2 - 0.03, 'glow', flat=True)      # light under the lip
    k.lamp(0, 0.6, d / 2 + 0.25, power=14, radius=0.3)
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2 - 0.12)


variant('bar_counter_long', 'bar_counter', w=5.0)
variant('bar_counter_oak', 'bar_counter', w=3.0, front='oak', top='marble')
variant('bar_counter_oak_long', 'bar_counter', w=4.4, front='oak', top='marble')
variant('counter_low', 'bar_counter', w=2.4, front='oak', top='marble', rail=False, h=0.95)
variant('reception_desk', 'bar_counter', w=4.2, d=0.8, front='walnut', top='marble_beige', rail=False, h=1.08)


@item('bar_back', w=3.0)
def bar_back(k, w=3.0, h=2.5, wood='walnut', seed=4):
    """Back bar against a wall (back on z = 0): low cabinets, a mirror, lit shelves of bottles and glasses."""
    rnd = random.Random(seed)
    d = 0.42
    k.box(-w / 2, 0.1, 0, w / 2, 0.92, d, wood)
    k.box(-w / 2, 0, 0.03, w / 2, 0.1, d - 0.05, 'black_metal')
    n = max(2, round(w / 0.6))
    for i in range(n):
        x0 = -w / 2 + i * w / n
        k.box(x0 + 0.005, 0.11, d, x0 + w / n - 0.005, 0.9, d + 0.02, wood, r=0.004, seg=1)
        handle(k, x0 + w / n - 0.05, 0.7, d + 0.02, w=0.14, vertical=True)
    k.box(-w / 2 - 0.01, 0.92, 0, w / 2 + 0.01, 0.96, d + 0.03, 'marble_black', r=0.004, seg=1)
    k.box(-w / 2, 0.96, 0, w / 2, h, 0.03, wood)
    k.box(-w / 2 + 0.06, 1.02, 0.03, w / 2 - 0.06, h - 0.08, 0.036, 'mirror', flat=True)
    for x in (-w / 2, w / 2 - 0.04):
        k.box(x, 0.96, 0, x + 0.04, h, 0.3, wood)
    k.box(-w / 2, h - 0.05, 0, w / 2, h, 0.32, wood)
    for j, y in enumerate((1.36, 1.74, 2.1)):
        if y > h - 0.3:
            break
        k.box(-w / 2 + 0.04, y, 0.03, w / 2 - 0.04, y + 0.025, 0.28, 'glass_frost')
        k.box(-w / 2 + 0.04, y - 0.006, 0.05, w / 2 - 0.04, y, 0.08, 'glow', flat=True)
        x = -w / 2 + 0.1
        while x < w / 2 - 0.12:
            if (j == 1 and rnd.random() < 0.5):
                k.lathe([(0.025, 0), (0.004, 0.008), (0.004, 0.07), (0.036, 0.11), (0.03, 0.16)], 'glass', x=x + 0.03, y=y + 0.025, z=0.16, seg=6, close=False)
                x += 0.085
            else:
                hh = rnd.uniform(0.2, 0.29)
                m = rnd.choice(['leaf_dark', 'glass_frost', 'bronze', 'navy', 'brass', 'terracotta', 'glass'])
                k.lathe([(0.034, 0), (0.035, hh * 0.55), (0.014, hh * 0.78), (0.013, hh), (0, hh)], m, x=x + 0.035, y=y + 0.025, z=rnd.uniform(0.13, 0.19), seg=5, close=False)
                x += rnd.uniform(0.085, 0.12)
    # on the counter: an ice bucket, a shaker, cut fruit
    k.lathe([(0.08, 0.96), (0.1, 1.12), (0.095, 1.12), (0.075, 0.975), (0, 0.975)], 'steel', x=-w / 2 + 0.3, z=0.22, seg=12)
    k.lathe([(0.035, 0.96), (0.042, 1.1), (0.03, 1.16), (0.02, 1.2), (0, 1.2)], 'chrome', x=-w / 2 + 0.55, z=0.2, seg=10)
    k.box(w / 2 - 0.6, 0.96, 0.12, w / 2 - 0.25, 0.975, 0.34, 'oak', r=0.004, seg=1)
    for i in range(3):
        k.ball(w / 2 - 0.5 + i * 0.09, 0.995, 0.22, 0.035, ['food_orange', 'food_green', 'food_orange'][i], seg=8)
    k.lamp(0, 1.7, 0.5, power=30, radius=0.4)
    k.col(-w / 2, 0, 0, w / 2, h, d)


variant('bar_back_long', 'bar_back', w=5.0, seed=8)
variant('bar_back_oak', 'bar_back', w=3.0, wood='oak', seed=11)
variant('bar_back_oak_long', 'bar_back', w=4.4, wood='oak', seed=12)


@item('beer_taps')
def beer_taps(k):
    """Brass tap tower with three handles (stands on the bar)."""
    k.cyl(0, 0, 0, 0.05, 0.3, 'brass', seg=12)
    k.tube([(-0.2, 0.3, 0), (0.2, 0.3, 0)], 0.035, 'brass', seg=10)
    for i in (-1, 0, 1):
        k.tube([(i * 0.15, 0.3, 0.02), (i * 0.15, 0.28, 0.09), (i * 0.15, 0.22, 0.09)], 0.01, 'chrome', seg=6)
        k.box(i * 0.15 - 0.015, 0.33, 0.02, i * 0.15 + 0.015, 0.47, 0.045, ['walnut', 'black', 'terracotta'][i + 1], r=0.008, seg=1)
    k.box(-0.24, 0, 0.04, 0.24, 0.015, 0.16, 'steel')


@item('espresso_machine')
def espresso_machine(k):
    """Two-group espresso machine with cups warming on top (stands on a counter; the barista's side is -z)."""
    k.box(-0.38, 0.03, -0.25, 0.38, 0.42, 0.22, 'chrome', r=0.02, seg=2)
    k.box(-0.39, 0.1, -0.26, 0.39, 0.34, -0.2, 'bronze', r=0.01, seg=1)
    k.box(-0.36, 0.34, 0.215, 0.36, 0.4, 0.225, 'coral_fabric', flat=True)          # badge panel facing the customers
    for sx in (-1, 1):
        k.cyl(sx * 0.3, 0, -0.18, 0.025, 0.03, 'black', seg=8)
        k.cyl(sx * 0.3, 0, 0.16, 0.025, 0.03, 'black', seg=8)
        k.cyl(sx * 0.17, 0.2, -0.28, 0.04, 0.05, 'steel', seg=10)                    # group head
        k.tube([(sx * 0.17, 0.19, -0.3), (sx * 0.17, 0.18, -0.46)], 0.012, 'black', seg=6)      # portafilter handle
        k.tube([(sx * 0.34, 0.3, -0.26), (sx * 0.38, 0.22, -0.34), (sx * 0.38, 0.1, -0.36)], 0.008, 'steel', seg=6)        # steam wand
    k.box(-0.36, 0.03, -0.42, 0.36, 0.05, -0.26, 'steel')                             # drip tray
    k.box(-0.36, 0.42, -0.22, 0.36, 0.44, 0.2, 'steel')
    for i in range(8):
        x, z = -0.27 + (i % 4) * 0.18, -0.1 + (i // 4) * 0.17
        k.lathe([(0.03, 0.44), (0.042, 0.5), (0.038, 0.5), (0.027, 0.45), (0, 0.45)], 'ceramic', x=x, z=z, seg=8)
    k.col(-0.39, 0, -0.26, 0.39, 0.5, 0.22)


@item('coffee_grinder')
def coffee_grinder(k):
    k.box(-0.09, 0, -0.12, 0.09, 0.3, 0.1, 'black', r=0.015, seg=1)
    k.lathe([(0.05, 0.3), (0.1, 0.5), (0.1, 0.52), (0, 0.52)], 'glass_frost', seg=10)
    k.lathe([(0.045, 0.3), (0.085, 0.42), (0, 0.42)], 'walnut', seg=10)
    k.box(-0.06, 0.02, -0.2, 0.06, 0.035, -0.12, 'steel')


@item('pastry_case', w=1.4)
def pastry_case(k, w=1.4, seed=3):
    """Glass display of cakes and pastries on a counter base (customers stand on +z)."""
    rnd = random.Random(seed)
    d, y0 = 0.62, 0.95
    k.box(-w / 2, 0.1, -d / 2, w / 2, y0, d / 2, 'oak')
    k.box(-w / 2, 0, -d / 2 + 0.04, w / 2, 0.1, d / 2 - 0.06, 'black_metal')
    k.box(-w / 2 - 0.01, y0, -d / 2 - 0.01, w / 2 + 0.01, y0 + 0.03, d / 2 + 0.01, 'marble', r=0.004, seg=1)
    top = y0 + 0.5
    for x in (-w / 2 + 0.01, w / 2 - 0.01):
        k.quad((x, y0 + 0.03, d / 2 - 0.02), (x, y0 + 0.03, -d / 2 + 0.02), (x, top, -d / 2 + 0.02), (x, top, d / 2 - 0.02), 'glass')
    k.quad((-w / 2, y0 + 0.03, d / 2 - 0.02), (w / 2, y0 + 0.03, d / 2 - 0.02), (w / 2, top, d / 2 - 0.02), (-w / 2, top, d / 2 - 0.02), 'glass')
    k.box(-w / 2, top, -d / 2, w / 2, top + 0.025, d / 2, 'brass')
    k.box(-w / 2 + 0.03, top - 0.012, -d / 2 + 0.06, w / 2 - 0.03, top, -d / 2 + 0.1, 'glow', flat=True)
    k.box(-w / 2 + 0.02, y0 + 0.26, -d / 2 + 0.04, w / 2 - 0.02, y0 + 0.272, d / 2 - 0.06, 'glass_frost')
    for (yy, zz) in ((y0 + 0.03, 0.0), (y0 + 0.272, -0.02)):
        x = -w / 2 + 0.14
        while x < w / 2 - 0.12:
            kind = rnd.randrange(4)
            if kind == 0:          # whole cake on a stand
                c = rnd.choice(['food_cream', 'food_choc', 'food_berry'])
                k.cyl(x, yy, zz, 0.09, 0.012, 'ceramic', seg=10)
                k.cyl(x, yy + 0.012, zz, 0.075, 0.07, c, seg=10)
                for i in range(5):
                    k.ball(x + math.cos(i * 1.26) * 0.05, yy + 0.09, zz + math.sin(i * 1.26) * 0.05, 0.014, 'food_berry' if c != 'food_berry' else 'food_cream', seg=5)
                x += 0.22
            elif kind == 1:        # row of slices
                for i in range(3):
                    c = rnd.choice(['food_cream', 'food_choc', 'food_berry', 'food_green'])
                    k.box(x - 0.03, yy, zz - 0.09 + i * 0.075, x + 0.05, yy + 0.05, zz - 0.035 + i * 0.075, c, flat=True)
                    k.box(x - 0.03, yy + 0.05, zz - 0.09 + i * 0.075, x + 0.05, yy + 0.06, zz - 0.035 + i * 0.075, 'food_cream', flat=True)
                x += 0.15
            elif kind == 2:        # croissants and buns
                for i in range(3):
                    k.ball(x, yy + 0.03, zz - 0.08 + i * 0.08, 0.04, 'food_bread', sy=0.7, sx=1.5, seg=7)
                x += 0.17
            else:                  # macarons
                for i in range(6):
                    k.cyl(x - 0.03 + (i % 2) * 0.06, yy, zz - 0.07 + (i // 2) * 0.07, 0.024, 0.028, rnd.choice(['food_berry', 'food_green', 'food_cream', 'food_orange']), seg=8)
                x += 0.16
    k.lamp(0, y0 + 0.3, 0.5, power=10, radius=0.3)
    k.col(-w / 2, 0, -d / 2, w / 2, top, d / 2)


variant('pastry_case_long', 'pastry_case', w=2.2, seed=6)


@item('till')
def till(k):
    """Point-of-sale screen on a stand, with a card reader."""
    k.cyl(0, 0, 0, 0.09, 0.012, 'black_metal', seg=12)
    k.tube([(0, 0.012, 0), (0, 0.2, -0.03)], 0.014, 'black_metal', seg=6)
    with k.push(0, 0.26, -0.03, pitch=25):
        k.box(-0.16, -0.11, -0.012, 0.16, 0.11, 0.012, 'black', r=0.008, seg=1)
        k.box(-0.15, -0.1, -0.0125, 0.15, 0.1, -0.012, 'glow_cool', flat=True)
    k.box(0.22, 0, 0.02, 0.3, 0.03, 0.17, 'black', r=0.008, seg=1)
    k.box(-0.36, 0, -0.03, -0.24, 0.1, 0.07, 'oak', r=0.006, seg=1)                   # tip jar box
    k.cyl(-0.3, 0.1, 0.02, 0.04, 0.09, 'glass', seg=10)


@item('cup_stack')
def cup_stack(k, seed=1):
    """Stacks of take-away cups, saucers and a jar of biscuits."""
    rnd = random.Random(seed)
    for i in range(3):
        n = rnd.randint(3, 6)
        for j in range(n):
            k.lathe([(0.03, 0), (0.042, 0.1), (0.04, 0.1), (0.028, 0.006)], 'paper', x=-0.16 + i * 0.1, y=j * 0.022, z=0, seg=8, close=False)
    for j in range(6):
        k.cyl(0.2, j * 0.012, 0.02, 0.075, 0.008, 'ceramic', seg=12)
    k.cyl(0.4, 0, 0, 0.06, 0.16, 'glass', seg=12)
    k.cyl(0.4, 0.16, 0, 0.062, 0.02, 'oak', seg=12)
    for j in range(5):
        k.cyl(0.4, 0.005 + j * 0.026, 0, 0.045, 0.02, 'food_bread', seg=8)


@item('menu_board', w=1.8, h=1.1)
def menu_board(k, mat='menu_rest', w=1.8, h=1.1, frame='walnut', lit=True):
    """Framed menu on the wall (back on z = 0, origin at its centre), with a picture light above."""
    k.box(-w / 2, -h / 2, 0, w / 2, h / 2, 0.035, frame, r=0.004, seg=1)
    k.quad((-w / 2 + 0.04, -h / 2 + 0.04, 0.036), (w / 2 - 0.04, -h / 2 + 0.04, 0.036), (w / 2 - 0.04, h / 2 - 0.04, 0.036), (-w / 2 + 0.04, h / 2 - 0.04, 0.036), mat, uv=[(0, 0), (1, 0), (1, 1), (0, 1)])
    if lit:
        k.tube([(0, h / 2, 0.02), (0, h / 2 + 0.1, 0.06), (0, h / 2 + 0.1, 0.16)], 0.008, 'brass', seg=5)
        k.box(-w * 0.3, h / 2 + 0.085, 0.14, w * 0.3, h / 2 + 0.115, 0.2, 'brass', r=0.01, seg=1)
        k.box(-w * 0.28, h / 2 + 0.08, 0.15, w * 0.28, h / 2 + 0.086, 0.19, 'glow', flat=True)
        k.lamp(0, h / 2 - 0.1, 0.45, power=22, radius=0.3)


variant('menu_cafe', 'menu_board', mat='menu_cafe', w=2.4, h=1.0, frame='black_metal')
variant('menu_bar', 'menu_board', mat='menu_bar', w=1.2, h=1.5, frame='brass')


@item('sign_rest', w=5.2, h=1.3)
def sign(k, mat='sign_rest', w=5.2, h=1.3, lamps=3):
    """Name board for a façade (back on z = 0, origin at its centre), washed by lamps on swan necks."""
    k.box(-w / 2, -h / 2, 0, w / 2, h / 2, 0.06, 'walnut', r=0.01, seg=1)
    k.quad((-w / 2 + 0.05, -h / 2 + 0.05, 0.061), (w / 2 - 0.05, -h / 2 + 0.05, 0.061), (w / 2 - 0.05, h / 2 - 0.05, 0.061), (-w / 2 + 0.05, h / 2 - 0.05, 0.061), mat, uv=[(0, 0), (1, 0), (1, 1), (0, 1)])
    for i in range(lamps):
        x = (i - (lamps - 1) / 2) * (w / lamps)
        k.tube([(x, h / 2, 0.03), (x, h / 2 + 0.22, 0.1), (x, h / 2 + 0.26, 0.3), (x, h / 2 + 0.16, 0.42)], 0.012, 'black_metal', seg=5)
        k.lathe([(0.02, 0.06), (0.07, 0), (0.065, 0), (0.015, 0.055)], 'black_metal', x=x, y=h / 2 + 0.1, z=0.44, seg=8, close=False)
        k.ball(x, h / 2 + 0.12, 0.44, 0.03, 'glow', seg=6)
        k.lamp(x, h / 2 - 0.1, 0.6, power=30, radius=0.3)


variant('sign_cafe', 'sign_rest', mat='sign_cafe', w=4.4, h=1.1)
variant('sign_hotel', 'sign_rest', mat='sign_hotel', w=6.4, h=1.5, lamps=4)
variant('sign_shop', 'sign_rest', mat='sign_shop', w=2.6, h=0.7, lamps=2)
variant('sign_bar', 'sign_rest', mat='sign_bar', w=2.6, h=0.7, lamps=2)


@item('host_stand')
def host_stand(k):
    """Host's lectern at the door: reservation book, little lamp, menus in a rack."""
    k.box(-0.3, 0, -0.2, 0.3, 1.0, 0.2, 'walnut', r=0.01, seg=1)
    with k.push(0, 1.0, 0, pitch=-14):
        k.box(-0.34, 0, -0.24, 0.34, 0.03, 0.24, 'walnut', r=0.008, seg=1)
        k.box(-0.2, 0.03, -0.14, 0.12, 0.05, 0.12, 'paper', flat=True)
        k.box(-0.21, 0.03, -0.15, -0.035, 0.045, 0.13, 'leather_tan', flat=True)
    k.cyl(0.24, 1.0, -0.12, 0.035, 0.012, 'brass', seg=8)
    k.tube([(0.24, 1.01, -0.12), (0.24, 1.22, -0.12), (0.2, 1.28, -0.06)], 0.006, 'brass', seg=5)
    k.lathe([(0.02, 0.05), (0.06, 0), (0.055, 0), (0.015, 0.045)], 'brass', x=0.19, y=1.24, z=-0.04, seg=8, close=False)
    k.ball(0.19, 1.26, -0.04, 0.02, 'glow', seg=6)
    k.box(-0.26, 0.3, 0.2, 0.26, 0.62, 0.24, 'brass', r=0.004, seg=1)
    for i in range(4):
        k.box(-0.22 + i * 0.11, 0.34, 0.205, -0.13 + i * 0.11, 0.66, 0.235, ['leather_tan', 'navy', 'leather_tan', 'navy'][i], flat=True)
    k.lamp(0.19, 1.15, 0.2, power=8)
    k.col(-0.34, 0, -0.24, 0.34, 1.1, 0.24)


# ================================================================ professional kitchen
@item('range_pro')
def range_pro(k, w=1.8):
    """Steel cooking range with pots and a wok (the cook stands on +z)."""
    d = 0.8
    k.box(-w / 2, 0.12, -d / 2, w / 2, 0.9, d / 2, 'steel', r=0.006, seg=1)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.cyl(sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.08), 0.025, 0.12, 'steel', seg=6)
    k.box(-w / 2, 0.9, -d / 2, w / 2, 1.25, -d / 2 + 0.05, 'steel')
    n = max(2, round(w / 0.45))
    for i in range(n):
        x = -w / 2 + (i + 0.5) * w / n
        k.box(x - 0.17, 0.9, -0.3, x + 0.17, 0.925, 0.3, 'black', flat=True)
        for z in (-0.15, 0.15):
            k.lathe([(0.1, 0.925), (0.1, 0.94), (0.07, 0.94), (0.07, 0.925)], 'black_metal', x=x, z=z, seg=10, close=False)
        k.cyl(x, 0.78, d / 2, 0.03, 0.03, 'black', seg=8, axis='z')
    k.box(-w / 2 + 0.05, 0.25, d / 2, w / 2 - 0.05, 0.7, d / 2 + 0.02, 'steel', r=0.004, seg=1)
    k.tube([(-w / 2 + 0.12, 0.66, d / 2 + 0.05), (w / 2 - 0.12, 0.66, d / 2 + 0.05)], 0.012, 'steel', seg=6)
    k.lathe([(0.13, 0.94), (0.14, 0.95), (0.145, 1.12), (0.14, 1.125), (0.13, 0.955), (0, 0.95)], 'steel', x=-w / 2 + 0.23, z=-0.15, seg=14)
    k.lathe([(0.05, 0.94), (0.14, 0.97), (0.2, 1.03), (0.195, 1.035), (0.13, 0.975), (0, 0.955)], 'black_metal', x=w / 2 - 0.25, z=0.12, seg=14)
    k.tube([(w / 2 - 0.25, 1.03, 0.32), (w / 2 - 0.25, 1.06, 0.52)], 0.012, 'walnut', seg=6)
    k.lathe([(0.1, 0.94), (0.11, 0.95), (0.115, 1.04), (0.1, 0.95), (0, 0.945)], 'bronze', x=0.0, z=0.14, seg=12)
    k.col(-w / 2, 0, -d / 2, w / 2, 0.94, d / 2)


@item('hood_pro')
def hood_pro(k, w=2.2):
    """Extractor canopy over the range (origin on the ceiling, back on z = 0)."""
    k.box(-0.35, -0.9, 0, 0.35, 0, 0.5, 'steel')
    k.box(-w / 2, -1.35, 0, w / 2, -0.9, 0.95, 'steel', r=0.01, seg=1)
    k.box(-w / 2 + 0.05, -1.355, 0.05, w / 2 - 0.05, -1.35, 0.9, 'black_metal', flat=True)
    for i in (-1, 1):
        k.box(i * w / 4 - 0.12, -1.36, 0.4, i * w / 4 + 0.12, -1.354, 0.5, 'glow', flat=True)
        k.lamp(i * w / 4, -1.6, 0.45, power=40, radius=0.2)


@item('prep_table')
def prep_table(k, w=1.8, d=0.7, seed=1):
    """Stainless prep table with a shelf underneath, chopping board, bowls and vegetables."""
    rnd = random.Random(seed)
    k.box(-w / 2, 0.86, -d / 2, w / 2, 0.9, d / 2, 'steel', r=0.004, seg=1)
    k.box(-w / 2 + 0.04, 0.22, -d / 2 + 0.04, w / 2 - 0.04, 0.24, d / 2 - 0.04, 'steel')
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.box(sx * (w / 2 - 0.04) - 0.02, 0, sz * (d / 2 - 0.04) - 0.02, sx * (w / 2 - 0.04) + 0.02, 0.86, sz * (d / 2 - 0.04) + 0.02, 'steel')
    k.box(-0.3, 0.9, -0.2, 0.25, 0.925, 0.18, 'oak', r=0.005, seg=1)
    k.box(0.02, 0.925, -0.04, 0.2, 0.93, -0.01, 'steel', flat=True)
    k.box(0.2, 0.925, -0.045, 0.3, 0.94, -0.005, 'black', flat=True)
    for i in range(4):
        k.ball(-0.2 + i * 0.07, 0.95, 0.04, 0.03, ['food_orange', 'food_green', 'food_berry', 'food_green'][i], seg=6)
    for i in range(3):
        x = w / 2 - 0.25 - i * 0.02
        k.lathe([(0.06, 0), (0.12 - i * 0.012, 0.07), (0.115 - i * 0.012, 0.07), (0.055, 0.008), (0, 0.008)], 'steel', x=w / 2 - 0.25, y=0.9 + i * 0.02, z=0.05, seg=10)
        _ = x
    for i in range(5):
        k.lathe([(0.09, 0), (0.1, 0.16), (0.095, 0.16), (0.085, 0.01), (0, 0.01)], 'steel', x=-w / 2 + 0.2 + i * 0.26, y=0.24, z=rnd.uniform(-0.1, 0.1), seg=8)
    k.col(-w / 2, 0, -d / 2, w / 2, 0.9, d / 2)


@item('pass_shelf', w=2.4)
def pass_shelf(k, w=2.4):
    """What stands in the pass window between kitchen and dining room: heat lamps over plated dishes and a bell.
    Origin on the sill, in the middle of the opening."""
    k.box(-w / 2, 0, -0.2, w / 2, 0.035, 0.2, 'steel', r=0.004, seg=1)
    k.tube([(-w / 2 + 0.05, 0.035, 0), (-w / 2 + 0.05, 0.62, 0), (w / 2 - 0.05, 0.62, 0), (w / 2 - 0.05, 0.035, 0)], 0.012, 'steel', seg=5)
    rnd = random.Random(7)
    n = max(2, round(w / 0.55))
    for i in range(n):
        x = -w / 2 + (i + 0.5) * w / n
        k.tube([(x, 0.62, 0), (x, 0.5, 0)], 0.006, 'black_metal', seg=4)
        k.lathe([(0.02, 0.5), (0.085, 0.42), (0.08, 0.42), (0.015, 0.495)], 'brass', x=x, seg=10, close=False)
        k.ball(x, 0.45, 0, 0.03, 'glow', seg=6)
        k.lathe([(0.12, 0.039), (0.13, 0.05), (0.08, 0.042), (0, 0.042)], 'ceramic', x=x, seg=12)
        k.ball(x, 0.06, 0, 0.065, rnd.choice(['food_bread', 'food_orange', 'food_green', 'food_cream']), sy=0.5, seg=8)
        k.ball(x + 0.04, 0.075, 0.03, 0.025, 'food_green', seg=5)
    k.lathe([(0.045, 0.035), (0.04, 0.06), (0.012, 0.08), (0, 0.085)], 'brass', x=w / 2 - 0.16, z=0.12, seg=10)
    k.lamp(0, 0.3, 0.3, power=24, radius=0.3)


variant('pass_shelf_long', 'pass_shelf', w=5.2)


@item('plate_rack')
def plate_rack(k, w=1.2):
    """Wall shelf of stacked plates and bowls with pans hanging below (back on z = 0, origin at the shelf)."""
    k.box(-w / 2, 0, 0, w / 2, 0.03, 0.3, 'steel')
    k.tube([(-w / 2 + 0.03, -0.2, 0.26), (w / 2 - 0.03, -0.2, 0.26)], 0.008, 'steel', seg=5)
    for sx in (-1, 1):
        k.tube([(sx * (w / 2 - 0.03), 0, 0.26), (sx * (w / 2 - 0.03), -0.2, 0.26)], 0.006, 'steel', seg=4)
    for i in range(4):
        x = -w / 2 + 0.16 + i * (w - 0.32) / 3
        if i % 2 == 0:
            for j in range(7):
                k.cyl(x, 0.03 + j * 0.014, 0.16, 0.11, 0.01, 'ceramic', seg=10)
        else:
            for j in range(4):
                k.lathe([(0.04, 0), (0.08, 0.05), (0.075, 0.05), (0.035, 0.008)], 'ceramic', x=x, y=0.03 + j * 0.022, z=0.16, seg=8, close=False)
        k.cyl(x, -0.5 - (i % 2) * 0.06, 0.27, 0.09 + (i % 2) * 0.02, 0.02, 'bronze' if i % 2 else 'black_metal', seg=12, axis='z')
        k.tube([(x, -0.2, 0.28), (x, -0.4 - (i % 2) * 0.04, 0.28)], 0.007, 'black_metal', seg=4)


# ================================================================ wine, shop, lobby
@item('wine_wall', w=2.4)
def wine_wall(k, w=2.4, h=2.4, wood='walnut'):
    """Wall of wine: a lattice of bottle ends with a lit display shelf across the middle (back on z = 0)."""
    d = 0.34
    k.box(-w / 2, 0, 0, w / 2, h, 0.03, wood)
    for x in (-w / 2, w / 2 - 0.035):
        k.box(x, 0, 0, x + 0.035, h, d, wood)
    for y in (0, 1.05, 1.42, h - 0.035):
        k.box(-w / 2, y, 0, w / 2, y + 0.035, d, wood)
    k.box(-w / 2 + 0.04, 1.41, 0.04, w / 2 - 0.04, 1.416, 0.08, 'glow', flat=True)
    rnd = random.Random(6)
    cols = int((w - 0.1) / 0.105)
    for (ya, rows) in ((0.07, 9), (1.5, int((h - 1.58) / 0.105))):
        for j in range(rows):
            for i in range(cols):
                if rnd.random() < 0.12:
                    continue
                x = -w / 2 + 0.085 + i * (w - 0.17) / max(1, cols - 1)
                y = ya + 0.04 + j * 0.105
                k.cyl(x, y, 0.06, 0.038, 0.24, rnd.choice(['leaf_dark', 'leaf_dark', 'bronze', 'black']), seg=5, axis='z')
                if (i + j) % 3 == 0:
                    k.cyl(x, y, 0.3, 0.016, 0.03, rnd.choice(['brass', 'terracotta', 'coral_fabric']), seg=4, axis='z')
    x = -w / 2 + 0.2
    while x < w / 2 - 0.15:          # bottles standing on the display shelf
        hh = rnd.uniform(0.27, 0.31)
        k.lathe([(0.036, 0), (0.037, hh * 0.58), (0.014, hh * 0.8), (0.013, hh), (0, hh)], rnd.choice(['leaf_dark', 'bronze', 'glass_frost']), x=x, y=1.085, z=0.18, seg=7)
        x += rnd.uniform(0.16, 0.3)
    k.lamp(0, 1.3, 0.5, power=18, radius=0.3)
    k.col(-w / 2, 0, 0, w / 2, h, d)


@item('barrel')
def barrel(k):
    k.lathe([(0.24, 0), (0.3, 0.2), (0.32, 0.42), (0.3, 0.64), (0.24, 0.84), (0, 0.84)], 'oak', seg=14)
    for y in (0.08, 0.3, 0.54, 0.76):
        r = 0.26 + 0.06 * math.sin(math.pi * y / 0.84)
        k.lathe([(r + 0.004, y - 0.02), (r + 0.006, y + 0.02)], 'black_metal', seg=14, close=False)
    k.col(-0.3, 0, -0.3, 0.3, 0.84, 0.3)


@item('shop_shelf', w=1.6)
def shop_shelf(k, w=1.6, h=2.0, seed=2, wood='oak'):
    """Shop shelving full of souvenirs: hats, shells, jars, folded towels, toys (back on z = 0)."""
    rnd = random.Random(seed)
    d = 0.38
    k.box(-w / 2, 0, 0, w / 2, h, 0.025, 'plaster_warm')
    for x in (-w / 2, w / 2 - 0.03):
        k.box(x, 0, 0, x + 0.03, h, d, wood)
    rows = 5
    for j in range(rows):
        y = 0.1 + j * (h - 0.14) / (rows - 1)
        k.box(-w / 2, y - 0.03, 0, w / 2, y, d, wood)
        if j == rows - 1:
            break
        x = -w / 2 + 0.1
        kind = (j + seed) % 4
        while x < w / 2 - 0.18:
            if kind == 0:          # straw hats
                k.lathe([(0.17, 0.0), (0.17, 0.01), (0.08, 0.02), (0.075, 0.09), (0, 0.1)], 'rattan', x=x + 0.1, y=y, z=d / 2, seg=10)
                k.lathe([(0.079, 0.03), (0.079, 0.05)], rnd.choice(['navy', 'coral_fabric', 'teal_fabric']), x=x + 0.1, y=y, z=d / 2, seg=10, close=False)
                x += 0.38
            elif kind == 1:        # folded towels and shirts
                bw = 0.26
                for i in range(rnd.randint(2, 4)):
                    k.box(x, y + i * 0.05, d / 2 - 0.13, x + bw, y + 0.045 + i * 0.05, d / 2 + 0.13, rnd.choice(['teal_fabric', 'coral_fabric', 'linen_white', 'navy', 'sand_fabric', 'sage_fabric']), r=0.012, seg=1)
                x += bw + 0.05
            elif kind == 2:        # jars, shells and candles
                r = rnd.uniform(0.04, 0.06)
                hh = rnd.uniform(0.1, 0.2)
                k.cyl(x + r, y, d / 2 + rnd.uniform(-0.05, 0.05), r, hh, rnd.choice(['glass_frost', 'terracotta', 'ceramic', 'food_cream']), seg=8)
                k.cyl(x + r, y + hh, d / 2, r * 1.03, 0.015, rnd.choice(['oak', 'brass']), seg=8)
                x += r * 2 + 0.03
            else:                  # toys: balls, little boats, buckets
                r = rnd.uniform(0.06, 0.09)
                if rnd.random() < 0.5:
                    k.ball(x + r, y + r, d / 2, r, rnd.choice(['coral_fabric', 'teal_fabric', 'food_orange', 'linen_white']), seg=8)
                else:
                    k.lathe([(r * 0.7, 0), (r, r * 1.6), (r * 0.94, r * 1.6), (r * 0.66, 0.01), (0, 0.01)], rnd.choice(['coral_fabric', 'teal_fabric', 'food_orange']), x=x + r, y=y, z=d / 2, seg=8)
                x += r * 2 + 0.06
    k.col(-w / 2, 0, 0, w / 2, h, d)


variant('shop_shelf_b', 'shop_shelf', seed=5)
variant('shop_shelf_c', 'shop_shelf', seed=8, wood='walnut')


@item('clothes_rack')
def clothes_rack(k, seed=1):
    """Rail of shirts and dresses on hangers."""
    rnd = random.Random(seed)
    w = 1.4
    for sx in (-1, 1):
        k.tube([(sx * w / 2, 0, -0.25), (sx * w / 2, 0.04, 0), (sx * w / 2, 0, 0.25)], 0.014, 'black_metal', seg=5)
        k.tube([(sx * w / 2, 0.04, 0), (sx * w / 2, 1.55, 0)], 0.014, 'black_metal', seg=6)
    k.tube([(-w / 2, 1.55, 0), (w / 2, 1.55, 0)], 0.014, 'brass', seg=6)
    n = 9
    for i in range(n):
        x = -w / 2 + 0.12 + i * (w - 0.24) / (n - 1)
        c = rnd.choice(['coral_fabric', 'teal_fabric', 'linen_white', 'navy', 'sand_fabric', 'sage_fabric'])
        L = rnd.choice([0.6, 0.7, 1.0])
        k.tube([(x, 1.55, 0), (x, 1.5, 0)], 0.004, 'steel', seg=4, cap=False)
        k.strip([[(x, 1.5, -0.21), (x, 1.5, 0.21)], [(x + 0.012, 1.46, -0.24), (x + 0.012, 1.46, 0.24)], [(x, 1.5 - L, -0.2 - 0.05 * (L > 0.8)), (x, 1.5 - L, 0.2 + 0.05 * (L > 0.8))]], c)
        k.strip([[(x - 0.01, 1.5, 0.21), (x - 0.01, 1.5, -0.21)], [(x - 0.02, 1.46, 0.24), (x - 0.02, 1.46, -0.24)], [(x - 0.01, 1.5 - L, 0.2 + 0.05 * (L > 0.8)), (x - 0.01, 1.5 - L, -0.2 - 0.05 * (L > 0.8))]], c)
    k.col(-w / 2, 0, -0.25, w / 2, 1.6, 0.25)


@item('display_table')
def display_table(k, seed=3):
    """Low shop table piled with shells, postcards, sunglasses and a tower of straw hats."""
    rnd = random.Random(seed)
    w, d = 1.4, 0.8
    k.box(-w / 2, 0.7, -d / 2, w / 2, 0.75, d / 2, 'oak', r=0.008, seg=1)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.tube([(sx * (w / 2 - 0.02), 0, sz * (d / 2 - 0.02)), (sx * (w / 2 - 0.07), 0.7, sz * (d / 2 - 0.07))], 0.02, 'oak', seg=6)
    for j in range(5):
        k.lathe([(0.18, 0.0), (0.18, 0.01), (0.085, 0.02), (0.08, 0.09), (0, 0.1)], 'rattan', x=-0.4, y=0.75 + j * 0.035, z=-0.1, seg=10)
    for i in range(5):
        k.box(-0.05 + i * 0.012, 0.75, -0.3 + i * 0.012, 0.11 + i * 0.012, 0.754 + i * 0.004, -0.19 + i * 0.012, rnd.choice(['art3', 'art7', 'art2']), flat=True, uv01='U')
    for i in range(7):
        a = i * 0.9
        k.ball(0.35 + math.cos(a) * 0.12, 0.775, 0.12 + math.sin(a) * 0.1, 0.035, rnd.choice(['food_cream', 'coral_fabric', 'paper']), sy=0.55, seg=6)
    k.box(-0.15, 0.75, 0.12, 0.15, 0.8, 0.3, 'rattan', r=0.01, seg=1)
    for i in range(4):
        k.box(-0.12 + i * 0.07, 0.8, 0.15, -0.07 + i * 0.07, 0.83, 0.27, ['black', 'bronze', 'navy', 'terracotta'][i], r=0.008, seg=1)
    k.col(-w / 2, 0, -d / 2, w / 2, 0.75, d / 2)


@item('luggage_cart')
def luggage_cart(k):
    """Brass bellhop cart with suitcases."""
    k.box(-0.5, 0.14, -0.3, 0.5, 0.18, 0.3, 'coral_fabric', r=0.01, seg=1)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.cyl(sx * 0.42 - 0.02, 0.06, sz * 0.24, 0.06, 0.04, 'black', seg=8, axis='x')
        k.tube([(sx * 0.48, 0.18, -0.28), (sx * 0.48, 1.5, -0.28), (sx * 0.4, 1.7, -0.14), (sx * 0.4, 1.7, 0.14), (sx * 0.48, 1.5, 0.28), (sx * 0.48, 0.18, 0.28)], 0.016, 'brass', seg=6)
    k.tube([(-0.4, 1.7, 0), (0.4, 1.7, 0)], 0.016, 'brass', seg=6)
    k.box(-0.38, 0.18, -0.22, 0.2, 0.42, 0.22, 'leather_tan', r=0.03, seg=1)
    k.box(-0.3, 0.42, -0.18, 0.3, 0.62, 0.18, 'navy', r=0.03, seg=1)
    k.box(-0.2, 0.62, -0.14, 0.24, 0.76, 0.14, 'leather_black', r=0.03, seg=1)
    k.box(0.24, 0.18, -0.2, 0.42, 0.7, 0.2, 'teal_fabric', r=0.03, seg=1)
    k.col(-0.5, 0, -0.3, 0.5, 1.2, 0.3)


@item('key_wall')
def key_wall(k, w=1.6, h=1.0):
    """Pigeonholes with room keys behind the reception (back on z = 0, origin at its centre)."""
    k.box(-w / 2, -h / 2, 0, w / 2, h / 2, 0.12, 'walnut')
    cols, rows = 8, 4
    cw, rh = (w - 0.06) / cols, (h - 0.06) / rows
    rnd = random.Random(4)
    for i in range(cols):
        for j in range(rows):
            x0, y0 = -w / 2 + 0.03 + i * cw, -h / 2 + 0.03 + j * rh
            k.box(x0 + 0.01, y0 + 0.01, 0.12, x0 + cw - 0.01, y0 + rh - 0.01, 0.125, 'plaster_dark', flat=True)
            if rnd.random() < 0.7:
                k.cyl(x0 + cw / 2, y0 + rh * 0.65, 0.125, 0.008, 0.02, 'brass', seg=5, axis='z')
                k.box(x0 + cw / 2 - 0.02, y0 + rh * 0.2, 0.13, x0 + cw / 2 + 0.02, y0 + rh * 0.62, 0.136, rnd.choice(['coral_fabric', 'teal_fabric', 'brass']), flat=True)


@item('desk_bell')
def desk_bell(k):
    """Reception bell, pen stand and a little flag vase."""
    k.cyl(0, 0, 0, 0.055, 0.012, 'black', seg=10)
    k.lathe([(0.05, 0.012), (0.045, 0.04), (0.02, 0.058), (0, 0.06)], 'brass', seg=10)
    k.cyl(0, 0.06, 0, 0.008, 0.012, 'brass', seg=5)
    k.box(0.2, 0, -0.04, 0.34, 0.02, 0.04, 'marble_black', flat=True)
    k.tube([(0.24, 0.02, 0), (0.22, 0.16, 0.02)], 0.005, 'brass', seg=4)
    k.box(-0.42, 0, -0.1, -0.22, 0.012, 0.06, 'paper', flat=True)


@item('parasol_set')
def parasol_set(k, cloth='linen_white'):
    """Terrace table for four under a parasol: everything in one piece."""
    r = 1.45
    k.cyl(0, 0, 0, 0.28, 0.05, 'concrete', seg=12)
    k.tube([(0, 0.05, 0), (0, 2.6, 0)], 0.024, 'teak', seg=8)
    n = 8
    rows = [[(0, 2.58, 0)] * (n + 1), [(math.cos(a) * r * 0.5, 2.4, math.sin(a) * r * 0.5) for a in (i * 2 * math.pi / n for i in range(n + 1))],
            [(math.cos(a) * r, 2.1, math.sin(a) * r) for a in (i * 2 * math.pi / n for i in range(n + 1))]]
    k.strip(rows, cloth, flat=True)
    for i in range(n):
        a = i * 2 * math.pi / n
        k.tube([(0, 2.56, 0), (math.cos(a) * r, 2.09, math.sin(a) * r)], 0.007, 'teak', seg=4)
    k.cyl(0, 0.71, 0, 0.55, 0.035, 'teak', seg=20)
    k.col(-0.5, 0, -0.5, 0.5, 0.75, 0.5)


variant('parasol_set_teal', 'parasol_set', cloth='teal_fabric')
variant('parasol_set_coral', 'parasol_set', cloth='coral_fabric')


@item('string_lights')
def string_lights(k, L=8.0, sag=0.5, n=12):
    """A catenary of bulbs from (0, 0, 0) to (L, 0, 0)."""
    pts = [(L * i / 16, -sag * 4 * (i / 16) * (1 - i / 16), 0) for i in range(17)]
    k.tube(pts, 0.006, 'black', seg=4, cap=False)
    for i in range(n):
        u = (i + 0.5) / n
        x, y = L * u, -sag * 4 * u * (1 - u)
        k.ball(x, y - 0.05, 0, 0.035, 'glow', seg=6)
    for u in (0.2, 0.5, 0.8):
        k.lamp(L * u, -sag * 4 * u * (1 - u) - 0.3, 0, power=26, radius=0.25)


variant('string_lights_long', 'string_lights', L=14.0, sag=0.8, n=20)
variant('string_lights_short', 'string_lights', L=5.0, sag=0.35, n=8)


@item('awning', w=3.0)
def awning(k, w=3.0, reach=1.6, cloth='coral_fabric', stripes=True):
    """Fabric awning over a shop front or window (back on z = 0, origin at its top edge)."""
    n = max(4, round(w / 0.3))
    sw = w / n
    for i in range(n):
        x0 = -w / 2 + i * sw
        m = cloth if (i % 2 == 0 or not stripes) else 'linen_white'
        k.quad((x0, 0, 0.02), (x0, -0.55, reach), (x0 + sw, -0.55, reach), (x0 + sw, 0, 0.02), m)
        k.quad((x0, -0.55, reach), (x0, -0.75, reach), (x0 + sw, -0.75, reach), (x0 + sw, -0.55, reach), m)
        k.quad((x0 + sw, 0, 0.018), (x0 + sw, -0.55, reach - 0.002), (x0, -0.55, reach - 0.002), (x0, 0, 0.018), m)
    for sx in (-1, 1):
        k.tube([(sx * (w / 2 - 0.02), -0.02, 0.02), (sx * (w / 2 - 0.02), -0.56, reach)], 0.012, 'black_metal', seg=5)
        k.tube([(sx * (w / 2 - 0.02), -0.9, 0.02), (sx * (w / 2 - 0.02), -0.56, reach)], 0.01, 'black_metal', seg=5)
    k.tube([(-w / 2, -0.56, reach), (w / 2, -0.56, reach)], 0.012, 'black_metal', seg=5)


variant('awning_teal', 'awning', cloth='teal_fabric')
variant('awning_wide', 'awning', w=5.0)
variant('awning_teal_wide', 'awning', w=5.0, cloth='teal_fabric')


@item('flower_box', w=1.2)
def flower_box(k, w=1.2, seed=1):
    """Window box of flowers (back on z = 0, origin at its top)."""
    rnd = random.Random(seed)
    k.box(-w / 2, -0.2, 0, w / 2, 0, 0.22, 'teak', r=0.006, seg=1)
    for i in range(int(w / 0.07)):
        x = -w / 2 + 0.05 + rnd.uniform(0, w - 0.1)
        z = rnd.uniform(0.05, 0.19)
        hh = rnd.uniform(0.1, 0.26)
        leaf_blade(k, (x, -0.02, z), (x + rnd.uniform(-0.08, 0.08), hh, z + rnd.uniform(-0.02, 0.12)), 0.05, 'leaf' if i % 2 else 'leaf_dark', sag=0.03, n=2)
        if i % 2 == 0:
            k.ball(x + rnd.uniform(-0.03, 0.03), hh + 0.01, z + 0.04, 0.03, rnd.choice(['coral_fabric', 'food_berry', 'linen_white', 'food_orange']), seg=5)


@item('plant_bamboo')
def plant_bamboo(k, seed=3):
    """Tall pot of bamboo canes for corners and room dividers."""
    rnd = random.Random(seed)
    pot(k, 0.24, 0.5, 'concrete', 'straight')
    for i in range(7):
        a = i * 2.39996
        r = rnd.uniform(0.02, 0.14)
        x, z = math.cos(a) * r, math.sin(a) * r
        hh = rnd.uniform(1.7, 2.5)
        lean = (rnd.uniform(-0.12, 0.12), rnd.uniform(-0.12, 0.12))
        k.tube([(x, 0.46, z), (x + lean[0] * 0.4, 0.46 + hh * 0.5, z + lean[1] * 0.4), (x + lean[0], 0.46 + hh, z + lean[1])], 0.014, 'leaf', seg=5, r_end=0.006)
        for j in range(6):
            u = 0.45 + 0.55 * (j + rnd.random()) / 6
            bx, by, bz = x + lean[0] * u, 0.46 + hh * u, z + lean[1] * u
            b = rnd.uniform(0, 6.28)
            tip = (bx + math.cos(b) * 0.3, by + rnd.uniform(-0.05, 0.12), bz + math.sin(b) * 0.3)
            leaf_blade(k, (bx, by, bz), tip, 0.05, 'leaf' if j % 2 else 'leaf_dark', sag=0.08, n=2, side=(-math.sin(b), 0, math.cos(b)))
    k.col(-0.24, 0, -0.24, 0.24, 1.2, 0.24)


# ================================================================ the camellia café
def camellia(k, p, r, mat='petal_pink', face=(0, 0, 1), spin=0.0):
    """One open camellia: two rings of cupped petals round a golden heart, looking along `face`."""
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
            for (out, wd, up) in ((0.0, 0.12, 0.0), (0.55, wide, 0.62), (0.86, wide * 0.86, 0.95), (1.0, wide * 0.36, 1.0)):
                m = c + d * (reach * out * r)
                rows.append([tuple(m + s * (-wd * r) + f * (lift * up * r)), tuple(m + f * (lift * up * 0.62 * r)), tuple(m + s * (wd * r) + f * (lift * up * r))])
            k.strip(rows, mat)
    k.ball(c.x + f.x * 0.2 * r, c.y + f.y * 0.2 * r, c.z + f.z * 0.2 * r, 0.2 * r, 'food_orange', seg=5)


def camellia_crown(k, y, r, rnd, leaves=150, blooms=24, sy=0.9, mats=('petal_pink',), x=0.0, z=0.0):
    """Clipped ball of glossy leaves with flowers sitting in it."""
    k.ball(x, y, z, r * 0.82, 'leaf_dark', sy=sy, seg=10)
    for i in range(leaves):
        t = (i + 0.5) / leaves
        el, a = math.asin(1 - 2 * t), i * 2.39996
        n = (math.cos(el) * math.cos(a), math.sin(el), math.cos(el) * math.sin(a))
        b = tuple(q * r * 0.8 for q in n)
        s = rnd.uniform(0.75, 1.1)
        tip = (b[0] + (n[0] * 0.55 - n[2] * 0.6) * 0.13 * s, b[1] + (n[1] * 0.55 + rnd.uniform(-0.2, 0.7)) * 0.13 * s, b[2] + (n[2] * 0.55 + n[0] * 0.6) * 0.13 * s)
        leaf_blade(k, (x + b[0], y + b[1] * sy, z + b[2]), (x + tip[0], y + tip[1] * sy, z + tip[2]), 0.07, 'leaf' if i % 3 else 'leaf_dark', sag=0.012, fold=0.3, n=2, side=n)
    for i in range(blooms):
        t = (i + 0.5) / blooms
        el, a = math.asin(0.96 - 1.7 * t), i * 2.39996 + 0.9
        n = (math.cos(el) * math.cos(a), math.sin(el), math.cos(el) * math.sin(a))
        camellia(k, (x + n[0] * r * 0.97, y + n[1] * r * 0.97 * sy, z + n[2] * r * 0.97), rnd.uniform(0.066, 0.088), mats[i % len(mats)], n, i)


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
    camellia_crown(k, 0.66, 0.42, rnd, leaves=130, blooms=22, sy=0.82, mats=mats)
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
