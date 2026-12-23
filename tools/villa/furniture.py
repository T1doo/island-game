"""The furniture kit: seating, tables, storage, beds. See kit.py for the modelling vocabulary.

Origin of an item: centre of its footprint on the floor, front towards +z. Wall-hung pieces have their back on z = 0.
"""
import math
import random

from kit import item, variant


def legs(k, w, d, h, mat, r=0.022, inset=0.06, splay=0.0, taper=0.7):
    """Four round legs under a w x d footprint, from the floor up to h."""
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (w / 2 - inset), sz * (d / 2 - inset)
            k.tube([(x + sx * splay, 0, z + sz * splay), (x, h, z)], r * taper, mat, seg=10, r_end=r)


def sled(k, w, d, h, mat, t=0.018):
    """Two flat metal loop legs (left and right)."""
    for sx in (-1, 1):
        x = sx * (w / 2 - t)
        k.box(x - t / 2, 0, -d / 2, x + t / 2, t, d / 2, mat)
        k.box(x - t / 2, h - t, -d / 2, x + t / 2, h, d / 2, mat)
        for sz in (-1, 1):
            z = sz * (d / 2 - t / 2)
            k.box(x - t / 2, 0, z - t / 2, x + t / 2, h, z + t / 2, mat)


def handle(k, x, y, z, w=0.14, mat='brass', vertical=False):
    if vertical:
        k.box(x - 0.007, y - w / 2, z, x + 0.007, y + w / 2, z + 0.022, mat, r=0.004)
    else:
        k.box(x - w / 2, y - 0.007, z, x + w / 2, y + 0.007, z + 0.022, mat, r=0.004)


# ================================================================ sofas and chairs
@item('sofa3', w=2.5, fabric='linen', pillows=('sage_fabric', 'sand_fabric', 'teal_fabric'))
def sofa(k, w=2.5, d=0.98, fabric='linen', pillows=(), seats=None, arms=(True, True), wood='oak', seed=1):
    """Low modern sofa: timber plinth, deep seat cushions, soft back cushions, slim arms."""
    rnd = random.Random(seed)
    hw = w / 2
    k.box(-hw + 0.03, 0.06, -d / 2 + 0.03, hw - 0.03, 0.16, d / 2 - 0.03, wood, r=0.012)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.box(sx * (hw - 0.16) - 0.03, 0, sz * (d / 2 - 0.14) - 0.03, sx * (hw - 0.16) + 0.03, 0.06, sz * (d / 2 - 0.14) + 0.03, 'black_metal')
    k.box(-hw, 0.16, -d / 2, hw, 0.3, d / 2, fabric, r=0.035, seg=3)                       # base
    k.box(-hw, 0.26, -d / 2, hw, 0.74, -d / 2 + 0.2, fabric, r=0.06, seg=3)               # back frame
    aw = 0.16
    x0, x1 = -hw, hw
    if arms[0]:
        k.box(-hw, 0.26, -d / 2, -hw + aw, 0.6, d / 2, fabric, r=0.055, seg=3)
        x0 += aw
    if arms[1]:
        k.box(hw - aw, 0.26, -d / 2, hw, 0.6, d / 2, fabric, r=0.055, seg=3)
        x1 -= aw
    n = seats or max(1, round((x1 - x0) / 0.8))
    sw = (x1 - x0) / n
    for i in range(n):
        a = x0 + i * sw
        k.box(a + 0.008, 0.29, -d / 2 + 0.2, a + sw - 0.008, 0.46, d / 2 + 0.01, fabric, r=0.055, seg=3)          # seat cushion
        k.pillow(a + sw / 2, 0.66, -d / 2 + 0.3, sw - 0.04, 0.46, 0.2, fabric, pitch=-12, plump=0.45)            # back cushion
        k.seat('chair', a + sw / 2, 0.46, d / 2 + 0.01, 0)
    for i, pm in enumerate(pillows):
        px = x0 + 0.24 + (x1 - x0 - 0.48) * (i / max(1, len(pillows) - 1) if len(pillows) > 1 else 0.5) + rnd.uniform(-0.05, 0.05)
        k.pillow(px, 0.66, -d / 2 + 0.44, 0.44, 0.44, 0.15, pm, yaw=rnd.uniform(-14, 14), pitch=-20, roll=rnd.uniform(-6, 6), plump=0.25)
    k.col(-hw, 0, -d / 2, hw, 0.75, d / 2)


variant('sofa2', 'sofa3', w=1.8, pillows=('teal_fabric', 'sand_fabric'), seed=2)
variant('sofa3_grey', 'sofa3', fabric='grey_fabric', pillows=('linen_white', 'navy', 'sand_fabric'), seed=3)
variant('sofa4', 'sofa3', w=3.2, pillows=('sage_fabric', 'linen_white', 'coral_fabric', 'sand_fabric'), seed=4)
variant('sofa_chaise_l', 'sofa3', w=1.9, arms=(True, False), pillows=('sand_fabric', 'teal_fabric'), seed=5)
variant('sofa_outdoor', 'sofa3', w=2.3, fabric='linen_white', wood='teak', pillows=('teal_fabric', 'navy', 'sand_fabric'), seed=6)


@item('chaise', fabric='linen')
def chaise(k, w=1.0, d=1.75, fabric='linen', wood='oak'):
    """Chaise end of a sectional: long seat, back along the rear."""
    hw = w / 2
    k.box(-hw + 0.03, 0.06, -d / 2 + 0.03, hw - 0.03, 0.16, d / 2 - 0.03, wood, r=0.012)
    k.box(-hw, 0.16, -d / 2, hw, 0.3, d / 2, fabric, r=0.035, seg=3)
    k.box(-hw, 0.26, -d / 2, hw, 0.74, -d / 2 + 0.2, fabric, r=0.06, seg=3)
    k.box(-hw + 0.008, 0.29, -d / 2 + 0.2, hw - 0.008, 0.46, d / 2 + 0.01, fabric, r=0.055, seg=3)
    k.pillow(0, 0.66, -d / 2 + 0.3, w - 0.06, 0.46, 0.2, fabric, pitch=-12, plump=0.45)
    k.pillow(0.1, 0.52, 0.1, 0.5, 0.34, 0.12, 'sand_fabric', yaw=20, pitch=-78, plump=0.3)
    k.box(-hw + 0.1, 0.462, 0.35, hw - 0.1, 0.5, 0.8, 'teal_fabric', r=0.015)                 # folded throw
    k.seat('lounge', 0, 0.46, -0.22, 0, '躺到贵妃榻上')
    k.col(-hw, 0, -d / 2, hw, 0.75, d / 2)


@item('armchair', fabric='sand_fabric')
def armchair(k, fabric='sand_fabric', wood='walnut', pillow='teal_fabric'):
    """Lounge chair with a timber frame and loose cushions."""
    w, d = 0.82, 0.86
    hw = w / 2
    for sx in (-1, 1):
        x = sx * (hw - 0.025)
        k.tube([(x, 0, d / 2 - 0.05), (x, 0.56, d / 2 - 0.09), (x, 0.58, -d / 2 + 0.12), (x, 0, -d / 2 + 0.04)], 0.021, wood, seg=10)
        k.box(x - 0.028, 0.56, -d / 2 + 0.1, x + 0.028, 0.6, d / 2 - 0.05, wood, r=0.012)
    k.box(-hw + 0.04, 0.22, -d / 2 + 0.08, hw - 0.04, 0.27, d / 2 - 0.06, wood, r=0.01)
    k.box(-hw + 0.05, 0.27, -d / 2 + 0.14, hw - 0.05, 0.43, d / 2 - 0.02, fabric, r=0.06, seg=3)
    with k.push(0, 0.36, -d / 2 + 0.17, pitch=-14):
        k.box(-hw + 0.05, 0, -0.07, hw - 0.05, 0.5, 0.07, fabric, r=0.06, seg=3)
        k.box(-hw + 0.04, 0.0, -0.1, hw - 0.04, 0.46, -0.075, wood, r=0.01)
    if pillow:
        k.pillow(0.04, 0.6, -0.1, 0.4, 0.4, 0.13, pillow, yaw=8, pitch=-22, plump=0.25)
    k.seat('chair', 0, 0.43, d / 2 - 0.02, 0)
    k.col(-hw, 0, -d / 2, hw, 0.7, d / 2)


variant('armchair_leather', 'armchair', fabric='leather_tan', pillow=None)
variant('armchair_white', 'armchair', fabric='linen_white', wood='teak', pillow='navy')


@item('lounge_chair')
def lounge_chair(k, leather='leather_black', wood='walnut'):
    """Moulded-shell lounge chair on a swivel base, with its ottoman in front."""
    with k.push(0, 0, -0.1):
        for a in range(5):
            ang = a * 2 * math.pi / 5
            k.tube([(0, 0.16, 0), (math.cos(ang) * 0.34, 0.03, math.sin(ang) * 0.34)], 0.018, 'chrome', seg=8)
        k.cyl(0, 0.03, 0, 0.03, 0.26, 'chrome', seg=12)
        with k.push(0, 0.3, 0.02, pitch=-8):
            k.box(-0.42, 0, -0.3, 0.42, 0.045, 0.34, wood, r=0.02)                          # seat shell
            k.box(-0.4, 0.04, -0.28, 0.4, 0.17, 0.33, leather, r=0.06, seg=3)
        with k.push(0, 0.34, -0.3, pitch=-22):
            k.box(-0.42, 0, -0.045, 0.42, 0.52, 0, wood, r=0.02)
            k.box(-0.4, 0.02, 0, 0.4, 0.5, 0.12, leather, r=0.055, seg=3)
            k.box(-0.36, 0.5, -0.045, 0.36, 0.78, 0, wood, r=0.02)
            k.box(-0.34, 0.52, 0, 0.34, 0.76, 0.11, leather, r=0.05, seg=3)
        for sx in (-1, 1):
            k.box(sx * 0.43 - 0.045, 0.44, -0.22, sx * 0.43 + 0.045, 0.52, 0.22, leather, r=0.035, seg=3)
            k.box(sx * 0.43 - 0.015, 0.33, -0.2, sx * 0.43 + 0.015, 0.45, 0.2, wood, r=0.006)
        k.seat('chair', 0, 0.5, 0.34, 0)
        k.col(-0.45, 0, -0.5, 0.45, 0.7, 0.4)
    with k.push(0, 0, 0.84):
        for a in range(4):
            ang = a * math.pi / 2 + 0.78
            k.tube([(0, 0.15, 0), (math.cos(ang) * 0.24, 0.03, math.sin(ang) * 0.24)], 0.016, 'chrome', seg=8)
        k.cyl(0, 0.03, 0, 0.028, 0.2, 'chrome', seg=12)
        k.box(-0.3, 0.24, -0.24, 0.3, 0.28, 0.24, wood, r=0.018)
        k.box(-0.28, 0.275, -0.22, 0.28, 0.4, 0.22, leather, r=0.055, seg=3)
        k.col(-0.3, 0, -0.25, 0.3, 0.6, 0.25)


@item('ottoman', fabric='sand_fabric')
def ottoman(k, w=0.9, d=0.6, fabric='sand_fabric', tray=False):
    legs(k, w - 0.1, d - 0.1, 0.14, 'oak', r=0.02)
    k.box(-w / 2, 0.14, -d / 2, w / 2, 0.4, d / 2, fabric, r=0.07, seg=3)
    if tray:
        k.box(-0.22, 0.4, -0.15, 0.22, 0.43, 0.15, 'walnut', r=0.008)
    k.col(-w / 2, 0, -d / 2, w / 2, 0.6, d / 2)


variant('bed_bench', 'ottoman', w=1.5, d=0.45, fabric='linen')
variant('pouf', 'ottoman', w=0.55, d=0.55, fabric='coral_fabric')


@item('bench', w=1.3)
def bench(k, w=1.3, d=0.38, wood='teak', cushion=None):
    k.box(-w / 2, 0.4, -d / 2, w / 2, 0.45, d / 2, wood, r=0.012)
    sled(k, w - 0.16, d - 0.06, 0.4, 'black_metal')
    if cushion:
        k.box(-w / 2 + 0.02, 0.45, -d / 2 + 0.02, w / 2 - 0.02, 0.51, d / 2 - 0.02, cushion, r=0.025, seg=3)
    k.seat('chair', 0, 0.51 if cushion else 0.45, d / 2, 0)
    k.col(-w / 2, 0, -d / 2, w / 2, 0.6, d / 2)


variant('bench_cushion', 'bench', w=1.5, cushion='linen')


@item('dining_chair', fabric='linen')
def dining_chair(k, fabric='linen', wood='walnut'):
    """Upholstered dining chair on slim tapered legs."""
    legs(k, 0.46, 0.46, 0.44, wood, r=0.019, inset=0.03, splay=0.03, taper=0.6)
    k.box(-0.24, 0.42, -0.23, 0.24, 0.5, 0.25, fabric, r=0.035, seg=3)
    with k.push(0, 0.47, -0.2, pitch=-9):
        k.box(-0.23, 0, -0.035, 0.23, 0.4, 0.035, fabric, r=0.035, seg=3)
        k.box(-0.24, 0.02, -0.05, 0.24, 0.36, -0.03, wood, r=0.01)
    k.seat('chair', 0, 0.5, 0.25, 0)
    k.col(-0.24, 0, -0.25, 0.24, 0.62, 0.25)


variant('dining_chair_leather', 'dining_chair', fabric='leather_tan', wood='oak')
variant('desk_chair_simple', 'dining_chair', fabric='leather_cream', wood='oak')
variant('outdoor_dining_chair', 'dining_chair', fabric='linen_white', wood='teak')


@item('bar_stool')
def bar_stool(k, leather='leather_tan'):
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.tube([(sx * 0.2, 0, sz * 0.2), (sx * 0.15, 0.7, sz * 0.15)], 0.012, 'black_metal', seg=8)
    for (a, b) in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
        k.tube([(a[0] * 0.186, 0.25, a[1] * 0.186), (b[0] * 0.186, 0.25, b[1] * 0.186)], 0.009, 'brass', seg=6)
    k.cyl(0, 0.7, 0, 0.19, 0.03, 'walnut', seg=24, bev=0.008)
    k.lathe([(0.18, 0.73), (0.195, 0.75), (0.19, 0.79), (0.12, 0.805), (0, 0.808)], leather, seg=24)
    with k.push(0, 0.78, -0.17, pitch=-6):
        k.box(-0.16, 0, -0.012, 0.16, 0.16, 0.012, 'walnut', r=0.01)
    k.seat('chair', 0, 0.808, 0.17, 0)
    k.col(-0.2, 0, -0.2, 0.2, 0.8, 0.2)


@item('office_chair')
def office_chair(k, leather='leather_cream'):
    for a in range(5):
        ang = a * 2 * math.pi / 5 + 0.3
        k.tube([(0, 0.11, 0), (math.cos(ang) * 0.31, 0.06, math.sin(ang) * 0.31)], 0.016, 'chrome', seg=8)
        k.ball(math.cos(ang) * 0.31, 0.03, math.sin(ang) * 0.31, 0.03, 'black', seg=8)
    k.cyl(0, 0.1, 0, 0.025, 0.32, 'chrome', seg=12)
    k.box(-0.24, 0.42, -0.22, 0.24, 0.5, 0.24, leather, r=0.035, seg=3)
    with k.push(0, 0.46, -0.21, pitch=-10):
        k.box(-0.22, 0.06, -0.03, 0.22, 0.58, 0.03, leather, r=0.03, seg=3)
        k.box(-0.03, -0.04, -0.05, 0.03, 0.2, -0.03, 'chrome')
    for sx in (-1, 1):
        k.tube([(sx * 0.25, 0.44, 0.1), (sx * 0.29, 0.44, 0.1), (sx * 0.29, 0.64, 0.08), (sx * 0.29, 0.64, -0.16)], 0.012, 'chrome', seg=8)
        k.box(sx * 0.29 - 0.025, 0.645, -0.14, sx * 0.29 + 0.025, 0.665, 0.1, 'black', r=0.008)
    k.seat('chair', 0, 0.5, 0.24, 0)
    k.col(-0.28, 0, -0.26, 0.28, 0.7, 0.26)


@item('outdoor_chair')
def outdoor_chair(k, fabric='linen_white'):
    """Deep teak garden armchair with thick cushions."""
    w, d = 0.86, 0.84
    hw = w / 2
    for sx in (-1, 1):
        x = sx * (hw - 0.035)
        k.box(x - 0.035, 0, -d / 2, x + 0.035, 0.6, -d / 2 + 0.07, 'teak', r=0.008)
        k.box(x - 0.035, 0, d / 2 - 0.07, x + 0.035, 0.6, d / 2, 'teak', r=0.008)
        k.box(x - 0.045, 0.58, -d / 2, x + 0.045, 0.62, d / 2, 'teak', r=0.01)
    for i in range(6):
        z = -d / 2 + 0.08 + i * 0.125
        k.box(-hw + 0.07, 0.24, z, hw - 0.07, 0.27, z + 0.09, 'teak')
    for i in range(5):
        y = 0.3 + i * 0.1
        k.box(-hw + 0.07, y, -d / 2 + 0.01, hw - 0.07, y + 0.07, -d / 2 + 0.035, 'teak')
    k.box(-hw + 0.08, 0.27, -d / 2 + 0.1, hw - 0.08, 0.42, d / 2 - 0.01, fabric, r=0.055, seg=3)
    k.pillow(0, 0.6, -d / 2 + 0.17, w - 0.2, 0.44, 0.18, fabric, pitch=-12, plump=0.45)
    k.seat('chair', 0, 0.42, d / 2 - 0.01, 0)
    k.col(-hw, 0, -d / 2, hw, 0.7, d / 2)


@item('sun_lounger')
def sun_lounger(k, fabric='linen_white', towel='teal_fabric'):
    """Teak pool lounger with a raised back and a mattress."""
    w, L = 0.72, 2.0
    hw = w / 2
    for sx in (-1, 1):
        k.box(sx * hw - 0.03, 0.2, -L / 2, sx * hw + 0.03, 0.27, L / 2, 'teak', r=0.01)
        for z in (-L / 2 + 0.12, 0.1, L / 2 - 0.12):
            k.box(sx * (hw - 0.01) - 0.03, 0, z - 0.03, sx * (hw - 0.01) + 0.03, 0.2, z + 0.03, 'teak', r=0.006)
    for i in range(13):
        z = -L / 2 + 0.7 + i * 0.1
        k.box(-hw, 0.24, z, hw, 0.262, z + 0.075, 'teak')
    k.box(-hw + 0.03, 0.265, -L / 2 + 0.68, hw - 0.03, 0.34, L / 2 - 0.02, fabric, r=0.03, seg=3)
    with k.push(0, 0.25, -L / 2 + 0.7, pitch=38):
        for i in range(7):
            k.box(-hw, 0, -0.7 + i * 0.1, hw, 0.022, -0.7 + i * 0.1 + 0.075, 'teak')
        k.box(-hw + 0.03, 0.022, -0.7, hw - 0.03, 0.1, 0.0, fabric, r=0.03, seg=3)
        k.pillow(0, 0.14, -0.52, 0.42, 0.26, 0.09, fabric, pitch=90, plump=0.4)
    if towel:
        k.box(-hw + 0.06, 0.34, 0.3, hw - 0.06, 0.352, 0.95, towel, r=0.005)
    k.seat('lounge', 0, 0.34, -0.12, 0)
    k.col(-hw, 0, -L / 2, hw, 0.6, L / 2)


variant('sun_lounger_plain', 'sun_lounger', towel=None)


# ================================================================ tables
@item('coffee_table')
def coffee_table(k):
    """Pair of nesting round tables: marble on brass, walnut on black steel."""
    for (x, z, r, h, top, metal) in ((-0.22, 0, 0.5, 0.36, 'marble', 'brass'), (0.42, 0.22, 0.34, 0.28, 'walnut', 'black_metal')):
        k.cyl(x, h - 0.035, z, r, 0.035, top, seg=40, bev=0.008)
        for a in range(3):
            ang = a * 2 * math.pi / 3 + 0.5
            k.tube([(x + math.cos(ang) * r * 0.82, 0, z + math.sin(ang) * r * 0.82), (x + math.cos(ang) * r * 0.7, h - 0.035, z + math.sin(ang) * r * 0.7)], 0.011, metal, seg=8)
        k.lathe([(r * 0.72, h - 0.05), (r * 0.74, h - 0.045), (r * 0.74, h - 0.035)], metal, x=x, z=z, seg=40, close=False)
    k.col(-0.72, 0, -0.5, 0.76, 0.6, 0.56)


@item('coffee_table_rect', w=1.4, d=0.75)
def coffee_table_rect(k, w=1.4, d=0.75, top='travertine', wood='oak'):
    k.box(-w / 2, 0.3, -d / 2, w / 2, 0.36, d / 2, top, r=0.012)
    k.box(-w / 2 + 0.05, 0.1, -d / 2 + 0.05, w / 2 - 0.05, 0.13, d / 2 - 0.05, wood, r=0.008)
    for sx in (-1, 1):
        k.box(sx * (w / 2 - 0.14) - 0.05, 0, -d / 2 + 0.1, sx * (w / 2 - 0.14) + 0.05, 0.3, d / 2 - 0.1, wood, r=0.01)
    k.col(-w / 2, 0, -d / 2, w / 2, 0.6, d / 2)


variant('outdoor_coffee', 'coffee_table_rect', w=1.2, d=0.7, top='concrete', wood='teak')


@item('side_table')
def side_table(k, top='marble', metal='brass', r=0.24, h=0.52):
    k.cyl(0, h - 0.025, 0, r, 0.025, top, seg=32, bev=0.006)
    k.cyl(0, 0.012, 0, 0.012, h - 0.03, metal, seg=10)
    k.cyl(0, 0, 0, r * 0.7, 0.012, metal, seg=32, bev=0.004)
    k.col(-r, 0, -r, r, 0.6, r)


variant('side_table_black', 'side_table', top='marble_black', metal='black_metal')
variant('side_table_wood', 'side_table', top='walnut', metal='black_metal', r=0.2, h=0.46)


@item('dining_table', w=2.8, d=1.1)
def dining_table(k, w=2.8, d=1.1, top='walnut', base='black_metal'):
    """Long solid-timber table on two steel frames, with a runner and a centrepiece."""
    k.box(-w / 2, 0.71, -d / 2, w / 2, 0.76, d / 2, top, r=0.012)
    for sx in (-1, 1):
        x = sx * (w / 2 - 0.42)
        k.tube([(x - 0.0, 0, -d / 2 + 0.12), (x, 0.71, -d / 2 + 0.2)], 0.022, base, seg=4)
        k.tube([(x, 0, d / 2 - 0.12), (x, 0.71, d / 2 - 0.2)], 0.022, base, seg=4)
        k.box(x - 0.025, 0, -d / 2 + 0.1, x + 0.025, 0.02, d / 2 - 0.1, base)
        k.box(x - 0.025, 0.69, -d / 2 + 0.18, x + 0.025, 0.71, d / 2 - 0.18, base)
    k.col(-w / 2, 0, -d / 2, w / 2, 0.76, d / 2)


variant('dining_table_marble', 'dining_table', w=2.2, d=1.0, top='marble')
variant('outdoor_table', 'dining_table', w=2.2, d=0.95, top='teak', base='teak')
variant('desk_plain', 'dining_table', w=1.5, d=0.65, top='oak')


@item('round_table')
def round_table(k, r=0.55, top='marble', base='brass', h=0.74):
    k.cyl(0, h - 0.03, 0, r, 0.03, top, seg=40, bev=0.008)
    k.lathe([(0.26, 0), (0.26, 0.015), (0.05, 0.05), (0.035, 0.4), (0.06, h - 0.06), (0.2, h - 0.03)], base, seg=28)
    k.col(-r, 0, -r, r, h, r)


variant('bistro_table', 'round_table', r=0.36, top='marble_black', base='black_metal', h=0.72)


@item('console_table', w=1.5)
def console_table(k, w=1.5, d=0.36, top='marble_black', metal='brass', h=0.82):
    k.box(-w / 2, h - 0.035, -d / 2, w / 2, h, d / 2, top, r=0.008)
    sled(k, w - 0.04, d - 0.04, h - 0.035, metal, t=0.02)
    k.box(-w / 2 + 0.04, 0.16, -d / 2 + 0.03, w / 2 - 0.04, 0.18, d / 2 - 0.03, 'glass', flat=True)
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)


variant('console_wood', 'console_table', w=1.8, top='walnut', metal='black_metal')


@item('desk')
def desk(k, w=1.7, d=0.75, wood='walnut'):
    """Writing desk with a drawer pedestal, leather pad, laptop and lamp positions left free."""
    k.box(-w / 2, 0.72, -d / 2, w / 2, 0.76, d / 2, wood, r=0.01)
    k.box(w / 2 - 0.5, 0.1, -d / 2 + 0.04, w / 2 - 0.03, 0.72, d / 2 - 0.04, wood, r=0.008)
    for i in range(3):
        y = 0.13 + i * 0.2
        k.box(w / 2 - 0.48, y, d / 2 - 0.045, w / 2 - 0.05, y + 0.18, d / 2 - 0.03, wood, r=0.006)
        handle(k, w / 2 - 0.265, y + 0.09, d / 2 - 0.03)
    k.box(-w / 2 + 0.03, 0, -d / 2 + 0.06, -w / 2 + 0.07, 0.72, d / 2 - 0.06, 'black_metal')
    k.box(w / 2 - 0.46, 0, -d / 2 + 0.1, w / 2 - 0.08, 0.1, d / 2 - 0.1, 'black_metal')
    k.box(-0.5, 0.76, -0.05, 0.25, 0.764, 0.3, 'leather_black', r=0.002)
    k.col(-w / 2, 0, -d / 2, w / 2, 0.76, d / 2)


@item('nightstand')
def nightstand(k, wood='walnut', w=0.52):
    k.box(-w / 2, 0.14, -0.21, w / 2, 0.5, 0.21, wood, r=0.01)
    for i in range(2):
        y = 0.16 + i * 0.17
        k.box(-w / 2 + 0.015, y, 0.2, w / 2 - 0.015, y + 0.155, 0.222, wood, r=0.006)
        handle(k, 0, y + 0.08, 0.222, w=0.1)
    legs(k, w - 0.04, 0.38, 0.14, 'brass', r=0.012, inset=0.04)
    k.col(-w / 2, 0, -0.21, w / 2, 0.6, 0.21)


variant('nightstand_oak', 'nightstand', wood='oak')


# ================================================================ storage
def cabinet(k, w, h, d, wood, cols, rows=1, drawers=False, y0=0.12, top=None, pulls='brass', plinth='black_metal', inset_plinth=True):
    """Carcass with door or drawer fronts set in a grid."""
    k.box(-w / 2, y0, -d / 2, w / 2, h, d / 2 - 0.02, wood, r=0.006)
    if top:
        k.box(-w / 2 - 0.01, h, -d / 2 - 0.005, w / 2 + 0.01, h + 0.025, d / 2 + 0.01, top, r=0.006)
    if inset_plinth:
        k.box(-w / 2 + 0.04, 0, -d / 2 + 0.04, w / 2 - 0.04, y0, d / 2 - 0.07, plinth)
    else:
        legs(k, w - 0.06, d - 0.06, y0, plinth, r=0.014, inset=0.05)
    cw, rh = (w - 0.012) / cols, (h - y0 - 0.012) / rows
    for c in range(cols):
        for r_ in range(rows):
            x0, ya = -w / 2 + 0.006 + c * cw, y0 + 0.006 + r_ * rh
            k.box(x0 + 0.004, ya + 0.004, d / 2 - 0.022, x0 + cw - 0.004, ya + rh - 0.004, d / 2, wood, r=0.005)
            if pulls:
                if drawers:
                    handle(k, x0 + cw / 2, ya + rh - 0.05, d / 2, w=min(0.2, cw * 0.4), mat=pulls)
                else:
                    hx = x0 + cw - 0.04 if c % 2 == 0 else x0 + 0.04
                    handle(k, hx, ya + rh * (0.5 if rows == 1 else (0.85 if r_ == 0 else 0.15)), d / 2, w=0.16, mat=pulls, vertical=True)
    k.col(-w / 2, 0, -d / 2, w / 2, max(h, 0.6), d / 2)


@item('media_console', w=2.6)
def media_console(k, w=2.6, wood='walnut'):
    """Low wall-hung media unit with fluted doors."""
    d, h, y0 = 0.44, 0.52, 0.2
    k.box(-w / 2, y0, -d / 2, w / 2, h, d / 2 - 0.02, wood, r=0.008)
    k.box(-w / 2 - 0.01, h, -d / 2, w / 2 + 0.01, h + 0.03, d / 2 + 0.01, 'marble_black', r=0.006)
    n = int(w / 0.04)
    for i in range(n):
        x = -w / 2 + 0.01 + i * (w - 0.02) / n
        k.box(x + 0.004, y0 + 0.01, d / 2 - 0.02, x + (w - 0.02) / n - 0.004, h - 0.01, d / 2 + 0.004, wood, r=0.006, seg=1)
    k.col(-w / 2, 0, -d / 2, w / 2, 0.6, d / 2)


@item('sideboard', w=2.0)
def sideboard(k, w=2.0, wood='oak', top='marble'):
    cabinet(k, w, 0.78, 0.46, wood, cols=4, top=top, inset_plinth=False, y0=0.16, plinth='brass')


variant('sideboard_walnut', 'sideboard', w=1.6, wood='walnut', top=None)


@item('dresser')
def dresser(k, w=1.4, wood='oak'):
    cabinet(k, w, 0.86, 0.48, wood, cols=2, rows=3, drawers=True, inset_plinth=False, y0=0.12, plinth='black_metal')


variant('dresser_island', 'dresser', w=1.6, wood='walnut')


@item('wardrobe', w=2.4)
def wardrobe(k, w=2.4, h=2.5, wood='oak'):
    cabinet(k, w, h, 0.62, wood, cols=max(2, round(w / 0.6)), y0=0.08)


variant('wardrobe_small', 'wardrobe', w=1.2)
variant('wardrobe_walnut', 'wardrobe', w=1.8, wood='walnut')


def book_row(k, x0, x1, y, z_front, depth, rnd, h=0.26):
    """Books standing on a shelf: one block with a printed row of spines, plus a few leaning or lying ones."""
    u0 = rnd.uniform(0, 0.55)
    span = min(0.45, (x1 - x0) / 2.2)
    hh = h * rnd.uniform(0.86, 1.0)
    k.box(x0, y, z_front - depth, x1, y + hh, z_front - 0.004, 'paper')
    k.quad((x0, y, z_front), (x1, y, z_front), (x1, y + hh, z_front), (x0, y + hh, z_front), 'books', uv=[(u0, 0.02), (u0 + span, 0.02), (u0 + span, 0.98), (u0, 0.98)])


def shelf_fill(k, x0, x1, y, z_front, depth, rnd, h=0.3):
    """Dress one shelf bay: books, with gaps for a vase, a box or a small plant."""
    w = x1 - x0
    kind = rnd.choice(['books', 'books', 'books_deco', 'deco_books', 'stack', 'books'])
    if kind == 'books':
        book_row(k, x0 + 0.01, x1 - rnd.uniform(0.02, 0.2), y, z_front, depth, rnd, h * 0.85)
    elif kind == 'books_deco':
        cut = x0 + w * rnd.uniform(0.45, 0.65)
        book_row(k, x0 + 0.01, cut, y, z_front, depth, rnd, h * 0.85)
        deco(k, (cut + x1) / 2, y, z_front - depth / 2, rnd, h)
    elif kind == 'deco_books':
        cut = x0 + w * rnd.uniform(0.35, 0.5)
        deco(k, (x0 + cut) / 2, y, z_front - depth / 2, rnd, h)
        book_row(k, cut, x1 - 0.01, y, z_front, depth, rnd, h * 0.85)
    else:
        yy = y
        for i in range(rnd.randint(2, 4)):       # books lying flat
            bw, bh = rnd.uniform(0.2, 0.26), rnd.uniform(0.025, 0.045)
            cx = x0 + w * 0.3
            k.box(cx - bw / 2, yy, z_front - 0.2, cx + bw / 2, yy + bh, z_front - 0.03, rnd.choice(['navy', 'paper', 'coral_fabric', 'sage_fabric', 'leather_tan', 'black']), r=0.003)
            yy += bh
        deco(k, x0 + w * 0.75, y, z_front - depth / 2, rnd, h)


def deco(k, x, y, z, rnd, h=0.3):
    """One small ornament."""
    kind = rnd.choice(['vase', 'vase', 'bowl', 'box', 'sphere', 'frame', 'succulent'])
    if kind == 'vase':
        s = rnd.uniform(0.7, 1.0) * min(1, h / 0.3)
        k.lathe([(0.04 * s, 0), (0.07 * s, 0.03 * s), (0.08 * s, 0.1 * s), (0.045 * s, 0.2 * s), (0.03 * s, 0.24 * s), (0.04 * s, 0.26 * s), (0.03 * s, 0.26 * s)], rnd.choice(['ceramic', 'terracotta', 'marble_black', 'teal_fabric', 'brass']), x=x, z=z, y=y, seg=16)
    elif kind == 'bowl':
        k.lathe([(0.04, 0), (0.09, 0.04), (0.11, 0.08), (0.1, 0.08), (0.03, 0.015)], rnd.choice(['ceramic', 'brass', 'walnut']), x=x, z=z, y=y, seg=18)
    elif kind == 'box':
        k.box(x - 0.09, y, z - 0.06, x + 0.09, y + 0.08, z + 0.06, rnd.choice(['leather_tan', 'walnut', 'marble', 'rattan']), r=0.008)
    elif kind == 'sphere':
        k.cyl(x, y, z, 0.035, 0.02, 'marble_black', seg=12)
        k.ball(x, y + 0.085, z, 0.065, rnd.choice(['brass', 'marble', 'ceramic']), seg=14)
    elif kind == 'frame':
        with k.push(x, y, z, pitch=-8, yaw=rnd.uniform(-15, 15)):
            k.box(-0.08, 0, -0.008, 0.08, 0.2, 0.008, 'brass', r=0.003)
            k.quad((-0.07, 0.01, 0.009), (0.07, 0.01, 0.009), (0.07, 0.19, 0.009), (-0.07, 0.19, 0.009), rnd.choice(['art1', 'art3', 'art6']), uv=[(0.2, 0.2), (0.8, 0.2), (0.8, 0.95), (0.2, 0.95)])
    else:
        k.lathe([(0.04, 0), (0.055, 0.07), (0.05, 0.075), (0, 0.07)], 'ceramic', x=x, z=z, y=y, seg=14)
        for a in range(7):
            ang = a * 0.9
            k.ball(x + math.cos(ang) * 0.025, y + 0.085 + (a % 3) * 0.012, z + math.sin(ang) * 0.025, 0.022, 'leaf', sy=1.5, seg=8)


@item('bookshelf', w=1.8)
def bookshelf(k, w=1.8, h=2.4, wood='walnut', seed=7, bays=None, back='plaster_dark'):
    """Open shelving wall filled with books and objects."""
    rnd = random.Random(seed)
    d = 0.34
    bays = bays or max(1, round(w / 0.85))
    rows = int((h - 0.1) / 0.36)
    rh = (h - 0.06) / rows
    k.box(-w / 2, 0, -d / 2, w / 2, h, -d / 2 + 0.015, back)
    for i in range(bays + 1):
        x = -w / 2 + i * (w - 0.03) / bays
        k.box(x, 0, -d / 2, x + 0.03, h, d / 2, wood, r=0.004)
    for j in range(rows + 1):
        y = 0.03 + j * rh
        k.box(-w / 2, y - 0.03, -d / 2, w / 2, y, d / 2, wood, r=0.004)
    for i in range(bays):
        x0 = -w / 2 + i * (w - 0.03) / bays + 0.03
        x1 = x0 + (w - 0.03) / bays - 0.03
        for j in range(rows):
            shelf_fill(k, x0, x1, 0.03 + j * rh, d / 2 - 0.03, d - 0.08, rnd, rh - 0.05)
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)


variant('bookshelf_wide', 'bookshelf', w=2.6, seed=11)
variant('bookshelf_oak', 'bookshelf', w=1.2, h=2.0, wood='oak', seed=13, back='plaster')
variant('bookshelf_low', 'bookshelf', w=1.6, h=0.82, wood='oak', seed=17, back='plaster')


@item('wall_shelf', w=1.2)
def wall_shelf(k, w=1.2, wood='oak', seed=3):
    """Floating shelf (back on z = 0, origin at its underside)."""
    rnd = random.Random(seed)
    k.box(-w / 2, 0, 0, w / 2, 0.04, 0.24, wood, r=0.006)
    book_row(k, -w / 2 + 0.05, -w / 2 + 0.05 + w * 0.4, 0.04, 0.2, 0.17, rnd, 0.24)
    deco(k, w * 0.15, 0.04, 0.12, rnd, 0.3)
    deco(k, w * 0.36, 0.04, 0.12, rnd, 0.3)


variant('wall_shelf_b', 'wall_shelf', w=1.0, wood='walnut', seed=9)


@item('open_wardrobe', w=2.4)
def open_wardrobe(k, w=2.4, h=2.4, wood='walnut', seed=5):
    """Dressing-room unit: hanging rails with clothes, shelves with folded piles, shoe shelves, a lit back."""
    rnd = random.Random(seed)
    d = 0.6
    bays = max(2, round(w / 0.8))
    bw = (w - 0.03) / bays
    k.box(-w / 2, 0, -d / 2, w / 2, h, -d / 2 + 0.015, wood)
    k.box(-w / 2, h - 0.03, -d / 2, w / 2, h, d / 2, wood)
    k.box(-w / 2, 0, -d / 2, w / 2, 0.08, d / 2, wood)
    cloth = ['linen_white', 'navy', 'sand_fabric', 'sage_fabric', 'coral_fabric', 'grey_fabric', 'teal_fabric', 'linen', 'black', 'leather_tan']
    for i in range(bays + 1):
        x = -w / 2 + i * bw
        k.box(x, 0, -d / 2, x + 0.03, h, d / 2, wood, r=0.004)
    for i in range(bays):
        x0, x1 = -w / 2 + i * bw + 0.03, -w / 2 + (i + 1) * bw
        if i % 3 != 1:
            y = h - 0.28
            k.tube([(x0, y, 0), (x1, y, 0)], 0.012, 'brass', seg=8, cap=False)
            x = x0 + 0.05
            long = rnd.random() < 0.5
            while x < x1 - 0.06:
                t = rnd.uniform(0.035, 0.06)
                L = rnd.uniform(1.0, 1.3) if long else rnd.uniform(0.62, 0.8)
                m = rnd.choice(cloth)
                k.tube([(x, y, 0), (x, y - 0.06, 0)], 0.003, 'chrome', seg=4, cap=False)
                k.box(x - t / 2, y - 0.07 - L, -0.2, x + t / 2, y - 0.06, 0.2, m, r=min(0.015, t * 0.4), seg=1)
                x += t + rnd.uniform(0.012, 0.04)
            yy = 0.08
            if not long:
                for j in range(2):
                    ys = 0.5 + j * 0.42
                    k.box(x0, ys - 0.025, -d / 2, x1, ys, d / 2 - 0.02, wood)
                    xx = x0 + 0.06
                    while xx < x1 - 0.2:        # folded piles
                        n = rnd.randint(2, 5)
                        for q in range(n):
                            k.box(xx, ys + q * 0.045, -0.16, xx + 0.26, ys + q * 0.045 + 0.042, 0.18, rnd.choice(cloth), r=0.012, seg=1)
                        xx += 0.32
            for (sx_, ) in ((0.0, ), ):
                xx = x0 + 0.05
                while xx < x1 - 0.2:            # shoes on the bottom
                    m = rnd.choice(['leather_tan', 'black', 'linen_white', 'leather_cream'])
                    for dz in (0.0, ):
                        k.box(xx, yy, -0.05, xx + 0.09, yy + 0.07, 0.2, m, r=0.025, seg=2)
                        k.box(xx + 0.11, yy, -0.05, xx + 0.2, yy + 0.07, 0.2, m, r=0.025, seg=2)
                    xx += 0.27
        else:
            n = 6
            for j in range(1, n):
                ys = 0.08 + j * (h - 0.11) / n
                k.box(x0, ys - 0.025, -d / 2, x1, ys, d / 2 - 0.02, wood)
            for j in range(n):
                ys = 0.08 + j * (h - 0.11) / n
                pick = rnd.random()
                if pick < 0.45:
                    xx = x0 + 0.05
                    while xx < x1 - 0.24:
                        for q in range(rnd.randint(2, 5)):
                            k.box(xx, ys + q * 0.045, -0.16, xx + 0.26, ys + q * 0.045 + 0.042, 0.18, rnd.choice(cloth), r=0.012, seg=1)
                        xx += 0.32
                elif pick < 0.75:
                    xx = x0 + 0.06
                    while xx < x1 - 0.26:       # handbags and hat boxes
                        if rnd.random() < 0.5:
                            m = rnd.choice(['leather_tan', 'leather_black', 'leather_cream', 'coral_fabric'])
                            k.box(xx, ys, -0.06, xx + 0.26, ys + 0.2, 0.06, m, r=0.02)
                            k.tube([(xx + 0.06, ys + 0.2, 0), (xx + 0.08, ys + 0.3, 0), (xx + 0.18, ys + 0.3, 0), (xx + 0.2, ys + 0.2, 0)], 0.006, m, seg=6)
                        else:
                            k.cyl(xx + 0.13, ys, 0.02, 0.13, 0.16, rnd.choice(['paper', 'sand_fabric', 'navy']), seg=20, bev=0.005)
                        xx += 0.34
                else:
                    xx = x0 + 0.05
                    while xx < x1 - 0.2:
                        m = rnd.choice(['leather_tan', 'black', 'linen_white', 'leather_cream'])
                        k.box(xx, ys, -0.05, xx + 0.09, ys + 0.07, 0.2, m, r=0.025, seg=2)
                        k.box(xx + 0.11, ys, -0.05, xx + 0.2, ys + 0.07, 0.2, m, r=0.025, seg=2)
                        xx += 0.27
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)


variant('open_wardrobe_s', 'open_wardrobe', w=1.8)
variant('open_wardrobe_b', 'open_wardrobe', w=3.2, seed=8)


# ================================================================ beds
@item('bed_king', w=2.0)
def bed(k, w=2.0, L=2.1, wood='walnut', head='sand_fabric', linen='linen_white', throw='sage_fabric', pillows=('linen_white', 'sand_fabric'), seed=1):
    """Platform bed with an upholstered headboard (head at -z)."""
    rnd = random.Random(seed)
    hw = w / 2
    k.box(-hw - 0.06, 0.1, -L / 2 - 0.02, hw + 0.06, 0.3, L / 2 + 0.06, wood, r=0.012)
    k.box(-hw + 0.1, 0, -L / 2 + 0.1, hw - 0.1, 0.1, L / 2 - 0.1, 'black_metal')
    n = max(2, round((w + 0.5) / 0.62))
    pw = (w + 0.5) / n
    k.box(-hw - 0.25, 0.1, -L / 2 - 0.1, hw + 0.25, 1.22, -L / 2 - 0.03, wood, r=0.01)
    for i in range(n):
        x = -hw - 0.25 + i * pw
        k.box(x + 0.012, 0.36, -L / 2 - 0.04, x + pw - 0.012, 1.19, -L / 2 + 0.05, head, r=0.035, seg=3)
    k.box(-hw, 0.3, -L / 2 + 0.04, hw, 0.54, L / 2, linen, r=0.06, seg=3)                               # mattress
    k.box(-hw - 0.02, 0.46, -L / 2 + 0.62, hw + 0.02, 0.6, L / 2 + 0.02, linen, r=0.06, seg=3)          # duvet
    k.box(-hw - 0.03, 0.47, L / 2 - 0.62, hw + 0.03, 0.615, L / 2 + 0.03, throw, r=0.06, seg=3)         # throw across the foot
    cols = 2 if w > 1.3 else 1
    for c in range(cols):
        cx = (c - (cols - 1) / 2) * (w / cols)
        k.pillow(cx, 0.68, -L / 2 + 0.2, w / cols - 0.14, 0.44, 0.17, pillows[0], pitch=-62, plump=0.4)
        k.pillow(cx + rnd.uniform(-0.03, 0.03), 0.66, -L / 2 + 0.38, w / cols - 0.26, 0.38, 0.15, pillows[1], pitch=-58, yaw=rnd.uniform(-5, 5), plump=0.35)
    k.pillow(0, 0.64, -L / 2 + 0.54, 0.5, 0.24, 0.13, throw, pitch=-60, plump=0.4)
    k.seat('lie', 0, 0.6, 0.15, 180, '躺到床上')
    k.col(-hw - 0.06, 0, -L / 2 - 0.1, hw + 0.06, 0.62, L / 2 + 0.06)
    k.col(-hw - 0.25, 0, -L / 2 - 0.1, hw + 0.25, 1.22, -L / 2 + 0.2)


variant('bed_queen', 'bed_king', w=1.7, head='grey_fabric', throw='teal_fabric', pillows=('linen_white', 'grey_fabric'), wood='oak', seed=2)
variant('bed_queen_coral', 'bed_king', w=1.7, head='linen', throw='coral_fabric', pillows=('linen_white', 'linen'), wood='oak', seed=3)
variant('bed_single', 'bed_king', w=1.05, head='navy', throw='navy', pillows=('linen_white', 'sand_fabric'), wood='oak', seed=4)


@item('daybed')
def daybed(k, fabric='linen_white'):
    """Round outdoor daybed with a rattan surround."""
    k.lathe([(1.02, 0.0), (1.05, 0.05), (1.05, 0.3), (1.0, 0.33), (0, 0.33)], 'rattan', seg=36)
    k.lathe([(0.98, 0.33), (1.0, 0.38), (0.98, 0.48), (0.9, 0.5), (0, 0.5)], fabric, seg=36)
    for a in range(-3, 4):
        ang = math.pi * 1.5 + a * 0.36
        k.pillow(math.cos(ang) * 0.72, 0.72, math.sin(ang) * 0.72, 0.5, 0.42, 0.16, ['sand_fabric', 'teal_fabric', 'linen_white', 'navy'][a % 4], yaw=-math.degrees(ang) - 90, pitch=-25, plump=0.3)
    k.seat('lounge', 0, 0.5, -0.1, 0, '躺到圆床上')
    k.col(-1.05, 0, -1.05, 1.05, 0.6, 1.05)
