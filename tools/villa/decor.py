"""The furniture kit, second half: kitchen, bathroom, lamps, plants, pictures, soft furnishings, terrace pieces."""
import math
import random

from furniture import cabinet, handle, legs
from kit import item, variant

WARM = (1.0, 0.8, 0.58)


# ================================================================ kitchen
@item('kitchen_base', w=1.2)
def kitchen_base(k, w=1.2, wood='oak', top='marble', cols=2, drawers=False, sink=False, hob=False, d=0.64):
    """Base units under one worktop. Options: an undermount sink with a tall tap, or an induction hob."""
    k.box(-w / 2, 0.1, -d / 2, w / 2, 0.88, d / 2 - 0.02, wood)
    k.box(-w / 2, 0, -d / 2 + 0.03, w / 2, 0.1, d / 2 - 0.08, 'black_metal')
    cw = w / cols
    for c in range(cols):
        x0 = -w / 2 + c * cw
        if drawers:
            for j, (ya, yb) in enumerate(((0.11, 0.38), (0.385, 0.65), (0.655, 0.87))):
                k.box(x0 + 0.004, ya, d / 2 - 0.022, x0 + cw - 0.004, yb, d / 2, wood, r=0.004)
                k.box(x0 + 0.03, yb - 0.022, d / 2, x0 + cw - 0.03, yb - 0.012, d / 2 + 0.012, 'brass')
        else:
            k.box(x0 + 0.004, 0.11, d / 2 - 0.022, x0 + cw - 0.004, 0.87, d / 2, wood, r=0.004)
            k.box(x0 + 0.03, 0.848, d / 2, x0 + cw - 0.03, 0.858, d / 2 + 0.012, 'brass')
    k.box(-w / 2, 0.88, -d / 2, w / 2, 0.92, d / 2 + 0.015, top, r=0.004)
    k.box(-w / 2, 0.92, -d / 2, w / 2, 1.0, -d / 2 + 0.02, top)                       # upstand
    if sink:
        k.box(-0.36, 0.905, -0.2, 0.36, 0.923, 0.22, 'steel', r=0.003)
        k.box(-0.33, 0.915, -0.17, 0.33, 0.925, 0.19, 'black', flat=True)
        k.tube([(0, 0.92, -0.25), (0, 1.28, -0.25), (0, 1.36, -0.2), (0, 1.36, -0.08), (0, 1.3, -0.04)], 0.013, 'brass', seg=10)
        k.box(0.06, 0.92, -0.27, 0.08, 1.0, -0.23, 'brass', r=0.004)
        k.cyl(-0.42, 0.92, -0.24, 0.03, 0.16, 'ceramic', seg=12)                      # soap
        k.tube([(-0.42, 1.08, -0.24), (-0.42, 1.13, -0.24), (-0.42, 1.13, -0.19)], 0.006, 'black_metal', seg=6)
    if hob:
        k.box(-0.38, 0.92, -0.24, 0.38, 0.928, 0.24, 'black', r=0.002)
        for (x, z, r) in ((-0.19, -0.1, 0.09), (0.19, -0.1, 0.11), (-0.19, 0.12, 0.11), (0.19, 0.12, 0.08)):
            k.lathe([(r, 0.9285), (r - 0.006, 0.929), (r - 0.006, 0.9285)], 'steel', x=x, z=z, seg=24, close=False)
        k.lathe([(0.1, 0.93), (0.11, 0.94), (0.115, 1.04), (0.11, 1.045), (0.1, 0.945), (0, 0.94)], 'bronze', x=0.19, z=-0.1, seg=20)       # pot
        k.tube([(0.3, 1.02, -0.1), (0.36, 1.03, -0.1)], 0.008, 'black', seg=6)
        k.tube([(0.08, 1.02, -0.1), (0.02, 1.03, -0.1)], 0.008, 'black', seg=6)
    k.col(-w / 2, 0, -d / 2, w / 2, 0.92, d / 2)


variant('kitchen_drawers', 'kitchen_base', w=0.9, cols=1, drawers=True)
variant('kitchen_sink', 'kitchen_base', w=1.4, cols=2, sink=True)
variant('kitchen_hob', 'kitchen_base', w=1.2, cols=2, drawers=True, hob=True)
variant('kitchen_base_long', 'kitchen_base', w=1.8, cols=3)
variant('kitchen_base_s', 'kitchen_base', w=0.82, cols=1)


@item('kitchen_wall', w=1.2)
def kitchen_wall(k, w=1.2, wood='oak', cols=2, h=0.7, d=0.34, light=True):
    """Wall cupboards (back on z = 0, origin at their underside) with a light strip below."""
    k.box(-w / 2, 0, 0, w / 2, h, d - 0.02, wood)
    cw = w / cols
    for c in range(cols):
        k.box(-w / 2 + c * cw + 0.004, 0.004, d - 0.022, -w / 2 + (c + 1) * cw - 0.004, h - 0.004, d, wood, r=0.004)
    if light:
        k.box(-w / 2 + 0.05, -0.012, 0.1, w / 2 - 0.05, 0, 0.14, 'glow', flat=True)
        k.lamp(0, -0.1, 0.2, power=14, radius=0.2)


@item('hood')
def hood(k, w=0.9):
    """Chimney hood (back on z = 0, origin at its underside)."""
    k.box(-w / 2, 0, 0, w / 2, 0.07, 0.5, 'steel', r=0.006)
    k.box(-w / 2 + 0.04, -0.004, 0.04, w / 2 - 0.04, 0, 0.46, 'black', flat=True)
    k.box(-0.16, 0.07, 0.02, 0.16, 1.2, 0.3, 'steel', r=0.004)
    k.box(-0.2, -0.008, 0.12, 0.2, -0.002, 0.16, 'glow', flat=True)


@item('kitchen_tall', w=1.2)
def kitchen_tall(k, w=1.2, wood='oak', h=2.3, d=0.64):
    """Tall housing with a built-in oven and microwave beside a larder door."""
    k.box(-w / 2, 0.1, -d / 2, w / 2, h, d / 2 - 0.02, wood)
    k.box(-w / 2, 0, -d / 2 + 0.03, w / 2, 0.1, d / 2 - 0.08, 'black_metal')
    half = w / 2
    # left: ovens
    k.box(-half + 0.004, 0.11, d / 2 - 0.022, -0.004, 0.6, d / 2, wood, r=0.004)
    for (ya, yb) in ((0.62, 1.2), (1.22, 1.62)):
        k.box(-half + 0.02, ya, d / 2 - 0.022, -0.02, yb, d / 2 + 0.004, 'black', r=0.006)
        k.box(-half + 0.06, ya + 0.08, d / 2 + 0.004, -0.06, yb - 0.1, d / 2 + 0.006, 'glass', flat=True)
        k.tube([(-half + 0.07, yb - 0.05, d / 2 + 0.03), (-0.07, yb - 0.05, d / 2 + 0.03)], 0.008, 'steel', seg=8)
    k.box(-half + 0.004, 1.64, d / 2 - 0.022, -0.004, h - 0.004, d / 2, wood, r=0.004)
    # right: larder
    k.box(0.004, 0.11, d / 2 - 0.022, half - 0.004, h - 0.004, d / 2, wood, r=0.004)
    handle(k, 0.05, 1.1, d / 2, w=0.5, vertical=True)
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2, cam=True)


@item('fridge')
def fridge(k, w=0.92, h=2.0, d=0.68):
    """Steel French-door fridge."""
    k.box(-w / 2, 0.04, -d / 2, w / 2, h, d / 2 - 0.05, 'steel', r=0.008)
    for sx in (-1, 1):
        k.box(min(0, sx * w / 2) + 0.004, 0.8, d / 2 - 0.05, max(0, sx * w / 2) - 0.004, h - 0.004, d / 2, 'steel', r=0.01)
        k.tube([(sx * 0.04, 0.95, d / 2 + 0.035), (sx * 0.04, 1.75, d / 2 + 0.035)], 0.011, 'chrome', seg=8)
    k.box(-w / 2 + 0.004, 0.06, d / 2 - 0.05, w / 2 - 0.004, 0.79, d / 2, 'steel', r=0.01)
    k.tube([(-0.3, 0.7, d / 2 + 0.035), (0.3, 0.7, d / 2 + 0.035)], 0.011, 'chrome', seg=8)
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2, cam=True)


@item('kitchen_island')
def kitchen_island(k, w=2.8, d=1.05, wood='walnut', top='marble'):
    """Island with a waterfall marble top, a prep sink, and an overhang for stools on the +z side."""
    k.box(-w / 2 + 0.06, 0.1, -d / 2 + 0.02, w / 2 - 0.06, 0.88, d / 2 - 0.34, wood)
    k.box(-w / 2 + 0.08, 0, -d / 2 + 0.06, w / 2 - 0.08, 0.1, d / 2 - 0.38, 'black_metal')
    n = 5
    cw = (w - 0.12) / n
    for c in range(n):                # drawer fronts on the kitchen side
        x0 = -w / 2 + 0.06 + c * cw
        for (ya, yb) in ((0.11, 0.48), (0.485, 0.87)):
            k.box(x0 + 0.004, ya, -d / 2, x0 + cw - 0.004, yb, -d / 2 + 0.022, wood, r=0.004)
            k.box(x0 + 0.03, yb - 0.022, -d / 2 - 0.012, x0 + cw - 0.03, yb - 0.012, -d / 2, 'brass')
    for i in range(int((w - 0.12) / 0.05)):          # fluted panel towards the dining side
        x = -w / 2 + 0.06 + i * 0.05
        k.box(x + 0.004, 0.1, d / 2 - 0.34, x + 0.046, 0.88, d / 2 - 0.325, wood, r=0.006, seg=1)
    k.box(-w / 2, 0.88, -d / 2 - 0.01, w / 2, 0.94, d / 2, top, r=0.005)
    for sx in (-1, 1):
        k.box(sx * w / 2 - (0.06 if sx > 0 else 0), 0, -d / 2 - 0.01, sx * w / 2 + (0.06 if sx < 0 else 0), 0.88, d / 2, top, r=0.005)
    k.box(0.5, 0.925, -0.32, 0.98, 0.943, 0.06, 'steel', r=0.003)
    k.box(0.53, 0.935, -0.29, 0.95, 0.945, 0.03, 'black', flat=True)
    k.tube([(0.74, 0.94, 0.12), (0.74, 1.24, 0.12), (0.74, 1.3, 0.07), (0.74, 1.3, -0.04), (0.74, 1.25, -0.08)], 0.012, 'brass', seg=10)
    k.col(-w / 2, 0, -d / 2, w / 2, 0.94, d / 2)


@item('fruit_bowl')
def fruit_bowl(k):
    k.lathe([(0.07, 0), (0.16, 0.04), (0.2, 0.1), (0.19, 0.1), (0.06, 0.02)], 'walnut', seg=24)
    rnd = random.Random(4)
    for i in range(9):
        a, r = i * 2.4, 0.03 + (i % 3) * 0.035
        k.ball(math.cos(a) * r, 0.085 + (i // 5) * 0.035, math.sin(a) * r, 0.042, ['coral_fabric', 'terracotta', 'leaf', 'brass'][i % 4], seg=10, sy=rnd.uniform(0.85, 1.0))


@item('kettle_set')
def kettle_set(k):
    """Worktop cluster: kettle, coffee machine, jars, a board with a loaf."""
    k.lathe([(0.075, 0), (0.085, 0.02), (0.075, 0.17), (0.05, 0.2), (0, 0.21)], 'steel', x=-0.32, seg=20)
    k.tube([(-0.25, 0.15, 0), (-0.2, 0.13, 0), (-0.2, 0.05, 0), (-0.24, 0.03, 0)], 0.009, 'black', seg=6)
    k.box(-0.08, 0, -0.14, 0.14, 0.34, 0.1, 'black', r=0.02)
    k.box(-0.06, 0.1, 0.1, 0.12, 0.22, 0.13, 'steel', r=0.004)
    k.cyl(0.03, 0.01, 0.12, 0.035, 0.07, 'ceramic', seg=14)
    for i, m in enumerate(('glass_frost', 'glass_frost', 'terracotta')):
        x = 0.3 + i * 0.13
        k.cyl(x, 0, -0.06, 0.05, 0.14 + i * 0.03, m, seg=16, bev=0.006)
        k.cyl(x, 0.14 + i * 0.03, -0.06, 0.052, 0.02, 'oak', seg=16)
    k.box(0.22, 0, 0.08, 0.6, 0.02, 0.3, 'oak', r=0.006)
    k.ball(0.38, 0.07, 0.19, 0.07, 'terracotta', sx=1.6, sy=0.8, seg=12)


@item('bottles')
def bottles(k, seed=2):
    rnd = random.Random(seed)
    for i in range(5):
        x = (i - 2) * 0.1 + rnd.uniform(-0.01, 0.01)
        m = rnd.choice(['leaf_dark', 'glass_frost', 'bronze', 'navy'])
        h = rnd.uniform(0.2, 0.26)
        k.lathe([(0.037, 0), (0.038, h * 0.6), (0.015, h * 0.8), (0.014, h), (0, h)], m, x=x, z=rnd.uniform(-0.02, 0.02), seg=12)


@item('tableware', n=3, L=2.0)
def tableware(k, n=3, L=2.0, d=0.7):
    """Table laid for 2 x n: plates, glasses, a linen runner and a centrepiece."""
    k.box(-L / 2 - 0.2, 0, -0.17, L / 2 + 0.2, 0.004, 0.17, 'sand_fabric', flat=True)
    for i in range(n):
        x = (i - (n - 1) / 2) * (L / n)
        for sz in (-1, 1):
            z = sz * (d / 2 - 0.04)
            k.lathe([(0.13, 0.004), (0.14, 0.012), (0.135, 0.016), (0.08, 0.008), (0, 0.008)], 'ceramic', x=x, z=z, seg=24)
            k.lathe([(0.085, 0.016), (0.095, 0.024), (0.09, 0.028), (0.05, 0.02), (0, 0.02)], 'sage_fabric', x=x, z=z, seg=20)
            k.lathe([(0.03, 0), (0.032, 0.004), (0.005, 0.01), (0.005, 0.08), (0.038, 0.12), (0.034, 0.18), (0.032, 0.18), (0.035, 0.12), (0, 0.085)], 'glass', x=x + 0.17, z=z - sz * 0.12, seg=12)
            k.box(x - 0.2, 0.004, z - 0.1, x - 0.17, 0.008, z + 0.1, 'steel', flat=True)
    k.lathe([(0.05, 0), (0.09, 0.03), (0.1, 0.12), (0.06, 0.2), (0.05, 0.24), (0.06, 0.25), (0.05, 0.25)], 'ceramic', seg=20)
    rnd = random.Random(1)
    for i in range(9):
        a = i * 0.7
        tip = (math.cos(a) * rnd.uniform(0.1, 0.22), rnd.uniform(0.42, 0.62), math.sin(a) * rnd.uniform(0.1, 0.22))
        k.tube([(0, 0.2, 0), (tip[0] * 0.4, 0.38, tip[2] * 0.4), tip], 0.004, 'leaf_dark', seg=4)
        k.ball(tip[0], tip[1], tip[2], 0.03, rnd.choice(['linen_white', 'coral_fabric', 'linen_white']), seg=8)
    for sx in (-1, 1):
        k.cyl(sx * 0.42, 0, 0, 0.035, 0.015, 'brass', seg=14)
        k.cyl(sx * 0.42, 0.015, 0, 0.012, 0.2, 'linen_white', seg=10)
        k.ball(sx * 0.42, 0.23, 0, 0.012, 'glow', sy=1.8, seg=8)


# ================================================================ bathroom
@item('vanity', w=1.3)
def vanity(k, w=1.3, wood='walnut', top='marble', basins=1):
    """Wall-hung vanity (centre origin, back at -d/2) with vessel basins and wall taps."""
    d = 0.5
    k.box(-w / 2, 0.42, -d / 2, w / 2, 0.8, d / 2 - 0.02, wood, r=0.006)
    n = max(2, basins * 2)
    for c in range(n):
        x0 = -w / 2 + c * w / n
        k.box(x0 + 0.004, 0.43, d / 2 - 0.022, x0 + w / n - 0.004, 0.79, d / 2, wood, r=0.004)
        handle(k, x0 + w / n / 2, 0.75, d / 2, w=0.18)
    k.box(-w / 2 - 0.01, 0.8, -d / 2, w / 2 + 0.01, 0.84, d / 2 + 0.01, top, r=0.005)
    k.box(-w / 2 + 0.08, 0.16, -d / 2 + 0.04, w / 2 - 0.08, 0.18, d / 2 - 0.06, wood, r=0.004)          # towel shelf
    k.box(-w / 2 + 0.14, 0.18, -0.14, -w / 2 + 0.5, 0.3, 0.14, 'linen_white', r=0.03, seg=2)
    for b in range(basins):
        x = (b - (basins - 1) / 2) * (w / basins)
        k.lathe([(0.1, 0.84), (0.19, 0.87), (0.21, 0.96), (0.2, 0.965), (0.17, 0.89), (0.03, 0.86), (0, 0.86)], 'ceramic', x=x, z=0.02, seg=28)
        k.tube([(x, 1.08, -d / 2), (x, 1.08, -0.1), (x, 1.05, -0.08)], 0.011, 'brass', seg=8)
        for sx in (-1, 1):
            k.cyl(x + sx * 0.1, 1.08, -d / 2, 0.016, 0.04, 'brass', seg=10, axis='z')
        k.cyl(x + 0.27, 0.84, 0.1, 0.028, 0.12, 'glass_frost', seg=12)
    k.col(-w / 2, 0, -d / 2, w / 2, 0.86, d / 2)


variant('vanity_double', 'vanity', w=2.0, basins=2, top='marble_beige')
variant('vanity_oak', 'vanity', w=1.1, wood='oak', top='terrazzo')


@item('mirror', w=0.9, h=1.1)
def mirror(k, w=0.9, h=1.1, frame='brass', glow=True):
    """Framed wall mirror with a soft halo (back on z = 0, origin at its centre)."""
    if glow:
        k.box(-w / 2 + 0.03, -h / 2 + 0.03, 0, w / 2 - 0.03, h / 2 - 0.03, 0.02, 'glow', flat=True)
    k.box(-w / 2, -h / 2, 0.02, w / 2, h / 2, 0.04, frame, r=0.006)
    k.quad((-w / 2 + 0.015, -h / 2 + 0.015, 0.041), (w / 2 - 0.015, -h / 2 + 0.015, 0.041), (w / 2 - 0.015, h / 2 - 0.015, 0.041), (-w / 2 + 0.015, h / 2 - 0.015, 0.041), 'mirror')
    if glow:
        k.lamp(0, 0, 0.35, power=10, radius=0.3)


variant('mirror_wide', 'mirror', w=1.9, h=1.0)
variant('mirror_tall', 'mirror', w=0.7, h=1.8, frame='black_metal', glow=False)
variant('mirror_hall', 'mirror', w=1.1, h=1.1, frame='black_metal', glow=False)


@item('toilet')
def toilet(k):
    """Wall-hung toilet with a flush plate (back on z = -0.3)."""
    k.lathe([(0.1, 0.2), (0.17, 0.24), (0.19, 0.38), (0.185, 0.41), (0.16, 0.41), (0.13, 0.3), (0, 0.27)], 'ceramic', z=0.02, seg=24, sz=1.35)
    k.box(-0.17, 0.2, -0.3, 0.17, 0.41, -0.1, 'ceramic', r=0.03)
    k.lathe([(0.185, 0.41), (0.19, 0.425), (0.17, 0.435), (0, 0.435)], 'white', z=0.02, seg=24, sz=1.35)
    k.box(-0.13, 0.95, -0.3, 0.13, 1.11, -0.285, 'steel', r=0.004)
    k.cyl(-0.3, 0.62, -0.3, 0.012, 0.09, 'brass', seg=8, axis='z')
    k.cyl(-0.36, 0.56, -0.2, 0.055, 0.11, 'paper', seg=14, axis='x')
    k.col(-0.2, 0, -0.3, 0.2, 0.6, 0.3)


@item('bathtub')
def bathtub(k):
    """Freestanding oval soaking tub with a floor-standing brass filler."""
    k.lathe([(0.3, 0), (0.36, 0.02), (0.4, 0.3), (0.43, 0.56), (0.42, 0.58), (0.39, 0.56), (0.35, 0.2), (0.28, 0.12), (0, 0.1)], 'ceramic', seg=36, sz=2.1)
    k.lathe([(0.37, 0.42), (0, 0.42)], 'glass', seg=28, sz=2.1, close=False)
    k.tube([(0.56, 0, -0.5), (0.56, 0.86, -0.5), (0.5, 0.92, -0.5), (0.36, 0.92, -0.5), (0.34, 0.86, -0.5)], 0.014, 'brass', seg=10)
    k.cyl(0.56, 0, -0.5, 0.045, 0.012, 'brass', seg=14)
    k.tube([(0.56, 0.7, -0.5), (0.62, 0.7, -0.5), (0.62, 0.5, -0.5)], 0.007, 'brass', seg=6)
    k.box(-0.3, 0.57, 0.5, 0.3, 0.595, 0.64, 'teak', r=0.006)                     # bath tray
    k.cyl(-0.18, 0.595, 0.57, 0.03, 0.09, 'glow', seg=12)
    k.cyl(0.12, 0.595, 0.57, 0.04, 0.02, 'ceramic', seg=12)
    k.seat('lounge', 0, 0.12, -0.25, 0, '泡个澡')
    k.col(-0.45, 0, -0.9, 0.45, 0.6, 0.9)


@item('shower', w=1.5, d=1.1)
def shower(k, w=1.5, d=1.1, door='E'):
    """Walk-in shower in a corner: tray, fixed glass screen on +z, rain head and controls on the back wall (-z)."""
    k.box(-w / 2, 0, -d / 2, w / 2, 0.03, d / 2, 'terrazzo', r=0.004)
    k.box(-0.3, 0.03, -0.05, 0.3, 0.034, 0.05, 'steel', flat=True)
    k.box(-w / 2, 0.03, d / 2 - 0.012, w / 2, 2.15, d / 2, 'glass', flat=True)
    k.box(-w / 2, 2.15, d / 2 - 0.02, w / 2, 2.17, d / 2 + 0.008, 'brass')
    sx = 1 if door == 'W' else -1
    k.box(sx * w / 2 - 0.012 * (1 if sx > 0 else 0), 0.03, -d / 2, sx * w / 2 + 0.012 * (1 if sx < 0 else 0), 2.15, d / 2 - 0.5, 'glass', flat=True)
    k.tube([(0, 2.2, -d / 2), (0, 2.2, -d / 2 + 0.42), (0, 2.15, -d / 2 + 0.42)], 0.012, 'brass', seg=8)
    k.cyl(0, 2.13, -d / 2 + 0.42, 0.15, 0.015, 'brass', seg=24)
    k.cyl(0, 1.15, -d / 2, 0.05, 0.03, 'brass', seg=14, axis='z')
    k.tube([(0.2, 1.05, -d / 2 + 0.02), (0.2, 1.9, -d / 2 + 0.02)], 0.009, 'brass', seg=8)
    k.cyl(0.2, 1.7, -d / 2 + 0.03, 0.022, 0.16, 'brass', seg=10, r2=0.03)
    k.box(-w / 2 + 0.1, 1.0, -d / 2, -w / 2 + 0.5, 1.02, -d / 2 + 0.12, 'marble', r=0.003)           # ledge
    for i, m in enumerate(('ceramic', 'bronze', 'glass_frost')):
        k.cyl(-w / 2 + 0.17 + i * 0.1, 1.02, -d / 2 + 0.06, 0.03, 0.14 + (i % 2) * 0.04, m, seg=10, bev=0.005)
    k.col(-w / 2, 0, d / 2 - 0.15, w / 2, 2.1, d / 2 + 0.15)
    k.col(sx * w / 2 - 0.15, 0, -d / 2, sx * w / 2 + 0.15, 2.1, d / 2 - 0.5)


variant('shower_w', 'shower', door='W')


@item('towel_rail')
def towel_rail(k, w=0.7):
    """Heated ladder rail with towels (back on z = 0, origin at the floor)."""
    for sx in (-1, 1):
        k.tube([(sx * w / 2, 0.5, 0.05), (sx * w / 2, 1.6, 0.05)], 0.012, 'brass', seg=8)
    for i in range(6):
        y = 0.56 + i * 0.2
        k.tube([(-w / 2, y, 0.05), (w / 2, y, 0.05)], 0.009, 'brass', seg=8, cap=False)
    k.box(-w / 2 + 0.06, 0.92, 0.03, w / 2 - 0.06, 1.38, 0.075, 'linen_white', r=0.015, seg=2)
    k.box(-w / 2 + 0.1, 0.62, 0.03, w / 2 - 0.1, 0.98, 0.07, 'teal_fabric', r=0.015, seg=2)


@item('towel_stack')
def towel_stack(k, seed=1):
    rnd = random.Random(seed)
    for i in range(4):
        k.box(-0.2, i * 0.07, -0.14, 0.2, i * 0.07 + 0.068, 0.14, rnd.choice(['linen_white', 'linen_white', 'sand_fabric', 'teal_fabric']), r=0.025, seg=2)


@item('bath_mat', w=0.9, d=0.55)
def bath_mat(k, w=0.9, d=0.55, mat='linen_white'):
    k.box(-w / 2, 0, -d / 2, w / 2, 0.018, d / 2, mat, r=0.008, seg=1)


@item('laundry_basket')
def laundry_basket(k):
    k.lathe([(0.19, 0), (0.24, 0.5), (0.25, 0.52), (0.22, 0.5), (0.17, 0.03), (0, 0.03)], 'rattan', seg=20)
    k.pillow(0, 0.47, 0, 0.36, 0.36, 0.14, 'linen_white', pitch=90, plump=0.6)


@item('washer')
def washer(k):
    for x in (-0.31, 0.31):
        k.box(x - 0.3, 0, -0.3, x + 0.3, 0.85, 0.3, 'white', r=0.012)
        with k.push(x, 0.42, 0.3, pitch=90):
            k.lathe([(0.2, 0), (0.2, 0.02), (0.16, 0.03), (0, 0.03)], 'steel', seg=24)
            k.lathe([(0.15, 0.031), (0, 0.031)], 'black', seg=20, close=False)
        k.box(x - 0.26, 0.72, 0.3, x + 0.26, 0.8, 0.305, 'black', flat=True)
    k.box(-0.63, 0.85, -0.32, 0.63, 0.89, 0.32, 'oak', r=0.006)
    k.col(-0.62, 0, -0.3, 0.62, 0.9, 0.3)


@item('pantry_shelf', w=1.6)
def pantry_shelf(k, w=1.6, h=2.2, seed=3):
    """Open larder shelving stocked with jars, tins, baskets and bottles."""
    rnd = random.Random(seed)
    d = 0.4
    for x in (-w / 2, w / 2 - 0.03):
        k.box(x, 0, -d / 2, x + 0.03, h, d / 2, 'oak', r=0.004)
    rows = 6
    for j in range(rows):
        y = 0.12 + j * (h - 0.15) / (rows - 1)
        k.box(-w / 2, y - 0.03, -d / 2, w / 2, y, d / 2, 'oak', r=0.004)
        x = -w / 2 + 0.08
        kind = j % 3
        while x < w / 2 - 0.16 and j < rows - 1:
            if kind == 0:
                r = rnd.uniform(0.045, 0.06)
                hh = rnd.uniform(0.12, 0.22)
                k.cyl(x + r, y, rnd.uniform(-0.05, 0.05), r, hh, rnd.choice(['glass_frost', 'terracotta', 'ceramic', 'glass_frost']), seg=12, bev=0.005)
                k.cyl(x + r, y + hh, 0, r * 1.02, 0.015, rnd.choice(['oak', 'brass', 'black']), seg=12)
                x += r * 2 + 0.025
            elif kind == 1:
                bw = rnd.uniform(0.26, 0.34)
                k.box(x, y, -0.15, x + bw, y + 0.2, 0.16, 'rattan', r=0.02)
                x += bw + 0.04
            else:
                bw = rnd.uniform(0.1, 0.2)
                k.box(x, y, -0.1, x + bw, y + rnd.uniform(0.12, 0.26), 0.1, rnd.choice(['paper', 'coral_fabric', 'navy', 'sage_fabric', 'sand_fabric']), r=0.004)
                x += bw + 0.015
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)


variant('pantry_shelf_b', 'pantry_shelf', w=1.6, seed=9)


# ================================================================ lamps
@item('floor_lamp')
def floor_lamp(k):
    """Arc floor lamp: marble block, brass arc, linen drum shade."""
    k.box(-0.14, 0, -0.14, 0.14, 0.09, 0.14, 'marble', r=0.01)
    pts = [(0, 0.09, 0)] + [(0.95 * (1 - math.cos(t)), 0.09 + 1.75 * math.sin(t), 0) for t in (i * math.pi / 2 / 9 for i in range(1, 10))]
    k.tube(pts, 0.012, 'brass', seg=8)
    k.tube([(0.95, 1.84, 0), (0.95, 1.72, 0)], 0.004, 'brass', seg=4)
    k.lathe([(0.2, 1.46), (0.22, 1.72), (0.21, 1.72), (0.19, 1.465)], 'glow', x=0.95, seg=24, close=False)
    k.lathe([(0.2, 1.71), (0, 1.72)], 'linen_white', x=0.95, seg=24, close=False)
    k.lamp(0.95, 1.5, 0, power=55)
    k.col(-0.14, 0, -0.14, 0.14, 0.6, 0.14)


@item('floor_lamp_tripod')
def floor_lamp_tripod(k):
    for a in range(3):
        ang = a * 2 * math.pi / 3 + 0.4
        k.tube([(math.cos(ang) * 0.3, 0, math.sin(ang) * 0.3), (math.cos(ang) * 0.03, 1.2, math.sin(ang) * 0.03)], 0.014, 'walnut', seg=8)
    k.cyl(0, 1.18, 0, 0.04, 0.06, 'brass', seg=12)
    k.lathe([(0.24, 1.22), (0.2, 1.56), (0.19, 1.56), (0.23, 1.225)], 'glow', seg=24, close=False)
    k.lamp(0, 1.42, 0, power=50)
    k.col(-0.2, 0, -0.2, 0.2, 0.6, 0.2)


@item('table_lamp')
def table_lamp(k, base='ceramic'):
    k.lathe([(0.06, 0), (0.07, 0.01), (0.03, 0.04), (0.08, 0.12), (0.09, 0.2), (0.04, 0.28), (0.015, 0.3), (0.015, 0.36), (0, 0.36)], base, seg=20)
    k.lathe([(0.17, 0.32), (0.13, 0.54), (0.12, 0.54), (0.16, 0.325)], 'glow', seg=24, close=False)
    k.lamp(0, 0.46, 0, power=32)


variant('table_lamp_brass', 'table_lamp', base='brass')
variant('table_lamp_black', 'table_lamp', base='marble_black')


@item('desk_lamp')
def desk_lamp(k):
    k.cyl(0, 0, 0, 0.08, 0.015, 'brass', seg=18)
    k.tube([(0, 0.015, 0), (0, 0.38, 0), (0.18, 0.46, 0)], 0.008, 'brass', seg=8)
    k.lathe([(0.02, 0), (0.07, -0.09), (0.065, -0.09), (0.015, 0)], 'brass', x=0.2, y=0.47, seg=16, close=False)
    k.ball(0.2, 0.41, 0, 0.025, 'glow', seg=8)
    k.lamp(0.2, 0.36, 0, power=18)


@item('pendant_cluster')
def pendant_cluster(k, n=9, drop=3.4, seed=5):
    """Chandelier of glowing glass globes on thin brass rods at staggered heights (origin at the ceiling)."""
    rnd = random.Random(seed)
    k.cyl(0, -0.03, 0, 0.3, 0.03, 'brass', seg=28)
    for i in range(n):
        a = i * 2.4
        r = 0.12 + 0.75 * math.sqrt((i + 0.5) / n)
        x, z = math.cos(a) * r, math.sin(a) * r * 0.75
        L = drop * (0.45 + 0.55 * rnd.random())
        k.tube([(x * 0.25, -0.03, z * 0.25), (x, -0.25, z), (x, -L, z)], 0.004, 'brass', seg=5, cap=False)
        k.cyl(x, -L - 0.03, z, 0.02, 0.05, 'brass', seg=10)
        k.ball(x, -L - 0.13, z, 0.11, 'glow', seg=14)
    k.lamp(0, -drop * 0.7, 0, power=220, radius=0.6)
    k.lamp(0, -drop * 0.95, 0, power=120, radius=0.5)


variant('pendant_cluster_small', 'pendant_cluster', n=5, drop=1.1, seed=9)


@item('pendant_linear')
def pendant_linear(k, w=2.0, drop=1.2):
    """Slim linear pendant over a dining table (origin at the ceiling)."""
    for sx in (-1, 1):
        k.tube([(sx * w * 0.4, 0, 0), (sx * w * 0.4, -drop, 0)], 0.003, 'black_metal', seg=4, cap=False)
    k.box(-w / 2, -drop - 0.05, -0.035, w / 2, -drop, 0.035, 'brass', r=0.008)
    k.box(-w / 2 + 0.02, -drop - 0.058, -0.025, w / 2 - 0.02, -drop - 0.05, 0.025, 'glow', flat=True)
    for i in range(3):
        k.lamp((i - 1) * w * 0.33, -drop - 0.2, 0, power=45, radius=0.25)


@item('pendant_dome')
def pendant_dome(k, drop=1.0, shade='brass'):
    """Small dome pendant (origin at the ceiling)."""
    k.cyl(0, -0.02, 0, 0.05, 0.02, shade, seg=14)
    k.tube([(0, -0.02, 0), (0, -drop, 0)], 0.003, 'black_metal', seg=4, cap=False)
    k.lathe([(0.02, -drop), (0.1, -drop - 0.04), (0.16, -drop - 0.14), (0.155, -drop - 0.14), (0.095, -drop - 0.045), (0.015, -drop - 0.005)], shade, seg=22, close=False)
    k.ball(0, -drop - 0.1, 0, 0.045, 'glow', seg=10)
    k.lamp(0, -drop - 0.22, 0, power=85, radius=0.15)


variant('pendant_rattan', 'pendant_dome', drop=0.8, shade='rattan')
variant('pendant_black', 'pendant_dome', drop=1.1, shade='black_metal')


@item('downlight')
def downlight(k, power=30):
    """Recessed ceiling spot (origin on the ceiling)."""
    k.lathe([(0.07, -0.006), (0.07, 0), (0, 0)], 'white', seg=16, close=False)
    k.lathe([(0.05, -0.007), (0, -0.007)], 'glow', seg=16, close=False)
    k.lamp(0, -0.3, 0, power=power, radius=0.2)


variant('downlight_soft', 'downlight', power=16)


@item('sconce')
def sconce(k):
    """Wall light (back on z = 0, origin at its centre)."""
    k.box(-0.04, -0.09, 0, 0.04, 0.09, 0.02, 'brass', r=0.006)
    k.tube([(0, 0, 0.02), (0, 0, 0.09)], 0.008, 'brass', seg=6)
    k.ball(0, 0.02, 0.11, 0.075, 'glow', seg=14)
    k.lamp(0, 0.02, 0.3, power=18)


@item('lantern')
def lantern(k, h=0.5):
    """Floor lantern for terraces: black frame, glass, a candle that glows."""
    w = h * 0.42
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.box(sx * w / 2 - 0.01, 0, sz * w / 2 - 0.01, sx * w / 2 + 0.01, h * 0.82, sz * w / 2 + 0.01, 'black_metal')
    k.box(-w / 2 - 0.01, 0, -w / 2 - 0.01, w / 2 + 0.01, 0.025, w / 2 + 0.01, 'black_metal')
    k.lathe([(w * 0.78, h * 0.82), (w * 0.78, h * 0.85), (w * 0.2, h * 0.96), (0, h * 0.96)], 'black_metal', seg=4)
    k.tube([(-0.05, h * 0.96, 0), (0, h * 1.12, 0), (0.05, h * 0.96, 0)], 0.005, 'black_metal', seg=5)
    k.cyl(0, 0.025, 0, w * 0.22, h * 0.3, 'glow', seg=12)
    k.lamp(0, h * 0.5, 0, power=10, radius=0.15)


variant('lantern_big', 'lantern', h=0.75)


@item('pool_light')
def pool_light(k):
    """Underwater light, set in a pool wall (back on z = 0)."""
    k.cyl(0, 0, 0, 0.11, 0.02, 'steel', seg=18, axis='z')
    k.cyl(0, 0, 0.02, 0.085, 0.006, 'glow_cool', seg=18, axis='z')


@item('switch')
def switch(k):
    """Light switch plate (back on z = 0, origin at its centre)."""
    k.box(-0.045, -0.045, 0, 0.045, 0.045, 0.01, 'white', r=0.004)
    k.box(-0.015, -0.025, 0.01, 0.015, 0.025, 0.016, 'brass', r=0.002)
    k.switch(0, 0, 0.3)


# ================================================================ plants
def leaf_blade(k, base, tip, width, mat, sag=0.0, fold=0.25, n=5, side=(0, 0, 1)):
    """A leaf from base to tip: widest a third of the way along, creased down the middle, drooping by `sag`."""
    from mathutils import Vector
    b, t = Vector(base), Vector(tip)
    axis = (t - b)
    L = axis.length
    axis.normalize()
    s = Vector(side).cross(axis)
    if s.length < 1e-4:
        s = Vector((1, 0, 0)).cross(axis)
    s.normalize()
    up = axis.cross(s)
    rows = []
    for i in range(n + 1):
        u = i / n
        wdt = width * (math.sin(math.pi * u ** 0.6) ** 0.8) * 0.5 + 0.004
        c = b + axis * (L * u) + Vector((0, -sag * u * u, 0))
        rows.append([tuple(c - s * wdt + up * wdt * fold), tuple(c), tuple(c + s * wdt + up * wdt * fold)])
    k.strip(rows, mat)


def pot(k, r=0.2, h=0.36, mat='ceramic', shape='taper'):
    if shape == 'taper':
        k.lathe([(r * 0.62, 0), (r * 0.68, 0.015), (r, h), (r * 0.98, h + 0.012), (r * 0.9, h), (r * 0.88, h - 0.04), (0, h - 0.04)], mat, seg=24)
    elif shape == 'round':
        k.lathe([(r * 0.5, 0), (r * 0.85, h * 0.15), (r, h * 0.5), (r * 0.85, h * 0.88), (r * 0.7, h), (r * 0.62, h), (r * 0.72, h - 0.04), (0, h - 0.04)], mat, seg=24)
    else:
        k.lathe([(r, 0), (r, h), (r * 0.92, h), (r * 0.92, h - 0.04), (0, h - 0.04)], mat, seg=28)
    k.lathe([(r * 0.86, h - 0.035), (0, h - 0.03)], 'soil', seg=16, close=False)


@item('plant_snake')
def plant_snake(k, seed=2, mat='ceramic'):
    """Snake plant: stiff upright sword leaves in a tall pot."""
    rnd = random.Random(seed)
    pot(k, 0.17, 0.42, mat, 'cyl')
    for i in range(14):
        a, r = rnd.uniform(0, 6.28), rnd.uniform(0.0, 0.09)
        h = rnd.uniform(0.45, 0.95)
        lean = rnd.uniform(0.02, 0.16)
        base = (math.cos(a) * r, 0.38, math.sin(a) * r)
        tip = (math.cos(a) * (r + lean), 0.38 + h, math.sin(a) * (r + lean))
        leaf_blade(k, base, tip, rnd.uniform(0.07, 0.1), 'leaf_dark' if i % 3 else 'leaf', fold=0.35, n=4, side=(math.cos(a), 0, math.sin(a)))
    k.col(-0.18, 0, -0.18, 0.18, 0.7, 0.18)


@item('plant_fig')
def plant_fig(k, seed=3, h=2.0, mat='terracotta'):
    """Fiddle-leaf fig: a slim trunk carrying big paddle leaves."""
    rnd = random.Random(seed)
    pot(k, 0.24, 0.42, mat, 'taper')
    top = (rnd.uniform(-0.06, 0.06), h * 0.92, rnd.uniform(-0.06, 0.06))
    k.tube([(0, 0.38, 0), (0.03, h * 0.5, -0.02), top], 0.022, 'walnut', seg=8, r_end=0.012)
    n = 22
    for i in range(n):
        u = 0.32 + 0.68 * i / (n - 1)
        a = i * 2.39996
        y = 0.38 + (h * 0.92 - 0.38) * u
        cx, cz = top[0] * u, top[2] * u
        L = rnd.uniform(0.28, 0.42) * (1.05 - 0.3 * u)
        out = (math.cos(a), rnd.uniform(0.1, 0.7) + (0.6 if i > n - 4 else 0), math.sin(a))
        ln = math.sqrt(sum(c * c for c in out))
        tip = (cx + out[0] / ln * L, y + out[1] / ln * L, cz + out[2] / ln * L)
        leaf_blade(k, (cx, y, cz), tip, L * 0.62, 'leaf' if i % 4 else 'leaf_dark', sag=L * 0.25, fold=0.18, n=5, side=(-math.sin(a), 0, math.cos(a)))
    k.col(-0.22, 0, -0.22, 0.22, 1.0, 0.22)


variant('plant_fig_small', 'plant_fig', seed=6, h=1.4, mat='ceramic')


@item('plant_palm')
def plant_palm(k, seed=4, h=1.9, mat='rattan', pr=0.26):
    """Areca palm: arching fronds of narrow leaflets."""
    rnd = random.Random(seed)
    pot(k, pr, 0.45, mat, 'round')
    for i in range(11):
        a = i * 2.39996 + rnd.uniform(-0.2, 0.2)
        reach = rnd.uniform(0.45, 0.95) * h * 0.5
        hh = h * rnd.uniform(0.62, 1.0)
        dx, dz = math.cos(a), math.sin(a)
        pts = []
        for j in range(9):
            u = j / 8
            pts.append((dx * (0.04 + reach * u ** 1.5), 0.4 + (hh - 0.4) * math.sin(u * 1.75) / math.sin(1.75) * (1 - 0.25 * u ** 3), dz * (0.04 + reach * u ** 1.5)))
        k.tube(pts, 0.009, 'leaf', seg=5, r_end=0.003)
        for j in range(3, 9):
            p = pts[j]
            for side in (-1, 1):
                L = 0.34 * math.sin(math.pi * (j - 1.5) / 8) + 0.06
                sxv, szv = -dz * side, dx * side
                tip = (p[0] + sxv * L * 0.85 + dx * L * 0.35, p[1] - L * 0.35, p[2] + szv * L * 0.85 + dz * L * 0.35)
                leaf_blade(k, p, tip, 0.05, 'leaf' if (i + j) % 3 else 'leaf_dark', sag=0.05, fold=0.3, n=3, side=(dx, 0.4, dz))
    k.col(-pr, 0, -pr, pr, 1.0, pr)


variant('plant_palm_big', 'plant_palm', seed=8, h=2.6, mat='concrete', pr=0.34)


@item('plant_paradise')
def plant_paradise(k, seed=5, h=1.7, mat='concrete'):
    """Bird of paradise: long stalks ending in broad upright leaves."""
    rnd = random.Random(seed)
    pot(k, 0.26, 0.5, mat, 'cyl')
    for i in range(10):
        a = i * 2.39996
        lean = rnd.uniform(0.12, 0.5)
        hh = h * rnd.uniform(0.6, 1.0)
        dx, dz = math.cos(a), math.sin(a)
        mid = (dx * lean * 0.35, 0.46 + (hh - 0.46) * 0.55, dz * lean * 0.35)
        k.tube([(dx * 0.04, 0.44, dz * 0.04), mid], 0.011, 'leaf', seg=5, r_end=0.007)
        tip = (dx * lean * 1.25, hh, dz * lean * 1.25)
        leaf_blade(k, mid, tip, rnd.uniform(0.2, 0.28), 'leaf_dark' if i % 2 else 'leaf', sag=0.1 * lean, fold=0.3, n=6, side=(-dz, 0, dx))
    k.col(-0.26, 0, -0.26, 0.26, 1.0, 0.26)


@item('plant_small')
def plant_small(k, seed=1, mat='ceramic'):
    """Table-top plant in a small pot."""
    rnd = random.Random(seed)
    pot(k, 0.085, 0.14, mat, 'round')
    for i in range(12):
        a = i * 2.39996
        L = rnd.uniform(0.12, 0.22)
        el = rnd.uniform(0.3, 1.2)
        tip = (math.cos(a) * math.cos(el) * L, 0.12 + math.sin(el) * L, math.sin(a) * math.cos(el) * L)
        leaf_blade(k, (0, 0.11, 0), tip, L * 0.45, 'leaf' if i % 3 else 'leaf_dark', sag=L * 0.3, n=3, side=(-math.sin(a), 0, math.cos(a)))


variant('plant_small_b', 'plant_small', seed=5, mat='terracotta')


@item('planter_box', w=1.6)
def planter_box(k, w=1.6, seed=2, mat='concrete'):
    """Long terrace planter with clipped grasses and ferns."""
    rnd = random.Random(seed)
    k.box(-w / 2, 0, -0.2, w / 2, 0.5, 0.2, mat, r=0.01)
    k.box(-w / 2 + 0.03, 0.47, -0.17, w / 2 - 0.03, 0.48, 0.17, 'soil', flat=True)
    for i in range(int(w / 0.05)):
        x = -w / 2 + 0.06 + rnd.uniform(0, w - 0.12)
        z = rnd.uniform(-0.12, 0.12)
        a = rnd.uniform(0, 6.28)
        L = rnd.uniform(0.3, 0.6)
        lean = rnd.uniform(0.05, 0.3)
        tip = (x + math.cos(a) * lean, 0.48 + L, z + math.sin(a) * lean)
        leaf_blade(k, (x, 0.47, z), tip, 0.035, 'leaf' if i % 3 else 'leaf_dark', sag=lean * 0.5, fold=0.4, n=3, side=(math.cos(a), 0, math.sin(a)))
    k.col(-w / 2, 0, -0.2, w / 2, 0.7, 0.2)


@item('bed_grass')
def bed_grass(k, w=0.9, d=0.5, seed=11, bloom='petal_pink', agave=True):
    """Planting without a box, for the built-in stone planters: a w x d module with its soil at y 0."""
    rnd = random.Random(seed)
    for i in range(7):                                         # tufts of fine grass
        cx, cz = rnd.uniform(-w / 2 + 0.08, w / 2 - 0.08), rnd.uniform(-d / 2 + 0.07, d / 2 - 0.07)
        for j in range(9):
            a = j * 2.39996 + rnd.uniform(-0.3, 0.3)
            L, lean = rnd.uniform(0.26, 0.46), rnd.uniform(0.08, 0.24)
            tip = (cx + math.cos(a) * lean, L, cz + math.sin(a) * lean)
            leaf_blade(k, (cx + math.cos(a) * 0.02, -0.02, cz + math.sin(a) * 0.02), tip, 0.022, ('leaf', 'leaf_dark', 'leaf_silver')[(i + j) % 3],
                       sag=lean * 0.7, fold=0.4, n=3, side=(math.cos(a), 0, math.sin(a)))
    if agave:                                                  # one silver rosette
        cx, cz = rnd.uniform(-w / 5, w / 5), rnd.uniform(-d / 8, d / 8)
        for i in range(17):
            a = i * 2.39996
            u = i / 16
            L, el = 0.27 - 0.1 * u, 0.35 + 1.0 * u
            tip = (cx + math.cos(a) * math.cos(el) * L, 0.02 + math.sin(el) * L, cz + math.sin(a) * math.cos(el) * L)
            leaf_blade(k, (cx, 0.0, cz), tip, 0.075, 'leaf_silver', sag=-0.02, fold=0.35, n=4, side=(-math.sin(a), 0, math.cos(a)))
    if bloom:                                                  # low flowers between the tufts
        for i in range(11):
            cx, cz = rnd.uniform(-w / 2 + 0.05, w / 2 - 0.05), rnd.uniform(-d / 2 + 0.05, d / 2 - 0.05)
            h = rnd.uniform(0.16, 0.34)
            k.tube([(cx, -0.01, cz), (cx + rnd.uniform(-0.03, 0.03), h, cz + rnd.uniform(-0.03, 0.03))], 0.0035, 'leaf_dark', seg=3)
            for j in range(5):
                a = j * 1.2566 + i
                tip = (cx + math.cos(a) * 0.042, h + 0.018, cz + math.sin(a) * 0.042)
                leaf_blade(k, (cx, h, cz), tip, 0.04, bloom, sag=0.006, fold=0.2, n=2, side=(-math.sin(a), 0, math.cos(a)))
            for j in range(3):
                a = j * 2.1 + i
                leaf_blade(k, (cx, h * 0.3, cz), (cx + math.cos(a) * 0.09, h * 0.45, cz + math.sin(a) * 0.09), 0.05, 'leaf', sag=0.02, n=2, side=(-math.sin(a), 0, math.cos(a)))


variant('bed_grass_b', 'bed_grass', seed=23, bloom='petal_white', agave=False)
variant('bed_grass_c', 'bed_grass', seed=37, bloom=None)


@item('vase_branches')
def vase_branches(k, seed=3, mat='ceramic', s=1.0):
    """Tall floor vase with dry branches."""
    rnd = random.Random(seed)
    k.lathe([(0.1 * s, 0), (0.16 * s, 0.05 * s), (0.2 * s, 0.3 * s), (0.12 * s, 0.6 * s), (0.07 * s, 0.7 * s), (0.09 * s, 0.74 * s), (0.07 * s, 0.74 * s), (0.06 * s, 0.7 * s), (0, 0.6 * s)], mat, seg=24)
    for i in range(7):
        a = i * 2.4
        r1, r2 = rnd.uniform(0.1, 0.25) * s, rnd.uniform(0.25, 0.5) * s
        p1 = (math.cos(a) * r1, (1.1 + rnd.uniform(0, 0.2)) * s, math.sin(a) * r1)
        p2 = (math.cos(a + 0.4) * r2, (1.5 + rnd.uniform(0, 0.4)) * s, math.sin(a + 0.4) * r2)
        k.tube([(0, 0.6 * s, 0), p1, p2], 0.006 * s, 'walnut', seg=4, r_end=0.002)
        for j in range(4):
            u = 0.3 + 0.7 * j / 3
            q = tuple(p1[c] + (p2[c] - p1[c]) * u for c in range(3))
            k.ball(q[0] + rnd.uniform(-0.03, 0.03), q[1], q[2] + rnd.uniform(-0.03, 0.03), 0.022 * s, 'linen_white', seg=6)
    k.col(-0.18 * s, 0, -0.18 * s, 0.18 * s, 0.8, 0.18 * s)


variant('vase_black', 'vase_branches', seed=7, mat='marble_black', s=0.8)


@item('vase_table')
def vase_table(k, seed=1, mat='ceramic'):
    """Table vase with green stems."""
    rnd = random.Random(seed)
    k.lathe([(0.05, 0), (0.09, 0.04), (0.1, 0.14), (0.05, 0.26), (0.04, 0.3), (0.05, 0.31), (0.04, 0.31), (0, 0.26)], mat, seg=20)
    for i in range(6):
        a = i * 1.1
        L = rnd.uniform(0.25, 0.4)
        tip = (math.cos(a) * 0.16, 0.3 + L, math.sin(a) * 0.16)
        k.tube([(0, 0.28, 0), tip], 0.004, 'leaf_dark', seg=4)
        leaf_blade(k, tip, (tip[0] * 1.6, tip[1] + 0.1, tip[2] * 1.6), 0.07, 'leaf', sag=0.03, n=3, side=(-math.sin(a), 0, math.cos(a)))


variant('vase_table_b', 'vase_table', seed=4, mat='brass')


# ================================================================ pictures, screens, soft furnishings
@item('art_1', mat='art1', w=1.6, h=1.1)
def art(k, mat='art1', w=1.6, h=1.1, frame='oak'):
    """Framed picture (back on z = 0, origin at its centre)."""
    k.box(-w / 2, -h / 2, 0, w / 2, h / 2, 0.035, frame, r=0.004)
    k.quad((-w / 2 + 0.03, -h / 2 + 0.03, 0.036), (w / 2 - 0.03, -h / 2 + 0.03, 0.036), (w / 2 - 0.03, h / 2 - 0.03, 0.036), (-w / 2 + 0.03, h / 2 - 0.03, 0.036), mat, uv=[(0, 0), (1, 0), (1, 1), (0, 1)])


variant('art_2', 'art_1', mat='art2', w=1.0, h=1.4, frame='black_metal')
variant('art_3', 'art_1', mat='art3', w=1.2, h=1.2, frame='walnut')
variant('art_4', 'art_1', mat='art4', w=2.2, h=1.3, frame='brass')
variant('art_6', 'art_1', mat='art6', w=1.1, h=1.5, frame='oak')
variant('art_7', 'art_1', mat='art7', w=1.5, h=1.0, frame='black_metal')
variant('art_8', 'art_1', mat='art8', w=0.8, h=1.1, frame='walnut')
variant('art_1_big', 'art_1', w=2.6, h=1.75, frame='walnut')
variant('art_4_tall', 'art_1', mat='art4', w=1.5, h=0.9, frame='black_metal')


@item('tv', w=1.9)
def tv(k, w=1.9):
    """Wall-mounted television (back on z = 0, origin at the screen centre). The game plays video on `screen`."""
    h = w * 9 / 16
    k.box(-w / 2 - 0.012, -h / 2 - 0.012, 0.02, w / 2 + 0.012, h / 2 + 0.012, 0.05, 'black', r=0.005)
    k.box(-0.3, -0.2, 0, 0.3, 0.2, 0.02, 'black_metal')
    k.quad((-w / 2, -h / 2, 0.0505), (w / 2, -h / 2, 0.0505), (w / 2, h / 2, 0.0505), (-w / 2, h / 2, 0.0505), 'screen', uv=[(0, 0), (1, 0), (1, 1), (0, 1)])
    k.box(-0.5, -h / 2 - 0.13, 0.02, 0.5, -h / 2 - 0.05, 0.1, 'black', r=0.02)          # sound bar
    k.tv(0, 0, 0.05, w, h)


variant('tv_small', 'tv', w=1.3)


@item('rug', w=3.4, d=2.4)
def rug(k, w=3.4, d=2.4, mat='rug', border=None):
    k.box(-w / 2, 0, -d / 2, w / 2, 0.014, d / 2, mat, r=0.006, seg=1)
    if border:
        k.box(-w / 2 - 0.06, 0, -d / 2 - 0.06, w / 2 + 0.06, 0.01, d / 2 + 0.06, border, r=0.004, seg=1)


variant('rug_grey', 'rug', w=3.0, d=2.0, mat='carpet')
variant('rug_big', 'rug', w=4.6, d=3.4, mat='rug', border='sand_fabric')
variant('rug_runner', 'rug', w=1.0, d=3.2, mat='carpet')
variant('rug_round_sub', 'rug', w=2.2, d=1.6, mat='linen', border='sand_fabric')
variant('rug_bed', 'rug', w=3.2, d=2.6, mat='carpet', border=None)
variant('rug_sand', 'rug', w=2.4, d=1.7, mat='sand_fabric')
variant('rug_dining', 'rug', w=4.3, d=3.0, mat='carpet')
variant('rug_bed_big', 'rug', w=4.2, d=3.2, mat='rug', border='sand_fabric')
variant('outdoor_rug', 'rug', w=3.6, d=2.6, mat='linen')


@item('curtain', w=1.2, h=3.0)
def curtain(k, w=1.2, h=3.0, mat='linen', folds=7, rod=True):
    """Curtain gathered in soft pleats, hanging from a rod (back on z = 0, origin at the floor)."""
    rows = []
    n = folds * 6
    for j in range(5):
        y = 0.02 + (h - 0.08) * j / 4
        flare = 1.0 + 0.12 * (1 - j / 4)
        rows.append([(-w / 2 * flare + w * flare * i / n, y, 0.09 + 0.045 * math.sin(i / n * folds * 2 * math.pi) * (0.6 + 0.4 * (1 - j / 4))) for i in range(n + 1)])
    k.strip(rows, mat)
    if rod:
        k.tube([(-w / 2 - 0.1, h - 0.04, 0.09), (w / 2 + 0.1, h - 0.04, 0.09)], 0.012, 'brass', seg=8)


variant('curtain_sheer', 'curtain', w=2.0, mat='sheer', folds=11)
variant('curtain_low', 'curtain', w=1.0, h=2.75)
variant('curtain_low_sheer', 'curtain', w=1.8, h=2.75, mat='sheer', folds=10)
variant('curtain_tall', 'curtain', w=1.4, h=7.0, mat='linen_white', folds=8)


@item('books_stack')
def books_stack(k, seed=1):
    rnd = random.Random(seed)
    y = 0
    for i in range(3):
        w, d, h = rnd.uniform(0.24, 0.3), rnd.uniform(0.18, 0.22), rnd.uniform(0.025, 0.04)
        with k.push(0, y, 0, yaw=rnd.uniform(-12, 12)):
            k.box(-w / 2, 0, -d / 2, w / 2, h, d / 2, rnd.choice(['navy', 'paper', 'coral_fabric', 'sage_fabric', 'black', 'sand_fabric']), r=0.003)
            k.box(-w / 2 + 0.004, 0.004, -d / 2 + 0.002, w / 2 + 0.001, h - 0.004, d / 2 - 0.002, 'paper')
        y += h
    k.lathe([(0.03, y), (0.05, y + 0.02), (0.035, y + 0.06), (0.03, y + 0.06), (0, y + 0.03)], 'brass', seg=12)


@item('tray_set')
def tray_set(k):
    """Coffee-table styling: tray, candle, small bowl, stacked books."""
    k.box(-0.2, 0, -0.13, 0.2, 0.025, 0.13, 'walnut', r=0.008)
    k.cyl(-0.1, 0.025, 0, 0.04, 0.09, 'glow', seg=12)
    k.lathe([(0.03, 0.025), (0.06, 0.05), (0.055, 0.05), (0.02, 0.03), (0, 0.03)], 'brass', x=0.08, z=0.03, seg=12)
    k.ball(0.1, 0.05, -0.06, 0.025, 'marble', seg=8)


@item('laptop')
def laptop(k):
    k.box(-0.16, 0, -0.11, 0.16, 0.012, 0.11, 'steel', r=0.004)
    with k.push(0, 0.012, -0.11, pitch=-15):
        k.box(-0.16, 0, -0.008, 0.16, 0.21, 0, 'steel', r=0.003)
        k.quad((-0.15, 0.01, 0.001), (0.15, 0.01, 0.001), (0.15, 0.2, 0.001), (-0.15, 0.2, 0.001), 'black')
    k.box(-0.14, 0.012, -0.08, 0.14, 0.0135, 0.02, 'black', flat=True)


@item('monitor')
def monitor(k):
    k.box(-0.11, 0, -0.08, 0.11, 0.012, 0.08, 'steel', r=0.004)
    k.box(-0.02, 0.012, -0.03, 0.02, 0.2, -0.01, 'steel')
    k.box(-0.36, 0.16, -0.01, 0.36, 0.58, 0.012, 'black', r=0.004)
    k.box(-0.24, 0.0, 0.1, 0.24, 0.015, 0.24, 'white', r=0.004)               # keyboard


@item('globe')
def globe(k):
    k.cyl(0, 0, 0, 0.09, 0.015, 'walnut', seg=16)
    k.tube([(0, 0.015, 0), (0, 0.08, 0)], 0.008, 'brass', seg=6)
    pts = [(math.cos(t) * 0.15, 0.24 + math.sin(t) * 0.15, 0) for t in (-1.9 + i * 3.4 / 10 for i in range(11))]
    k.tube(pts, 0.005, 'brass', seg=5)
    k.ball(0, 0.24, 0, 0.13, 'teal_fabric', seg=18)


@item('sculpture')
def sculpture(k):
    """Abstract ring on a plinth."""
    k.box(-0.12, 0, -0.08, 0.12, 0.06, 0.08, 'marble_black', r=0.006)
    pts = [(math.cos(t) * 0.16, 0.24 + math.sin(t) * 0.17, math.sin(t * 2) * 0.03) for t in (i * 2 * math.pi / 24 for i in range(25))]
    k.tube(pts, 0.028, 'brass', seg=10, cap=False)


@item('speaker')
def speaker(k):
    k.box(-0.1, 0, -0.11, 0.1, 0.32, 0.11, 'walnut', r=0.012)
    k.box(-0.085, 0.015, 0.11, 0.085, 0.305, 0.115, 'grey_fabric', flat=True)


@item('telescope')
def telescope(k):
    for a in range(3):
        ang = a * 2 * math.pi / 3
        k.tube([(math.cos(ang) * 0.4, 0, math.sin(ang) * 0.4), (0, 1.15, 0)], 0.014, 'walnut', seg=8)
    k.cyl(0, 1.13, 0, 0.035, 0.07, 'brass', seg=12)
    with k.push(0, 1.25, 0, pitch=-20):
        k.cyl(0, 0, -0.45, 0.05, 0.9, 'brass', seg=16, axis='z')
        k.cyl(0, 0, 0.42, 0.06, 0.08, 'black', seg=16, axis='z')
        k.cyl(0, 0, -0.52, 0.025, 0.08, 'black', seg=12, axis='z')
    k.col(-0.3, 0, -0.3, 0.3, 1.0, 0.3)


@item('piano')
def piano(k):
    """Grand piano with its lid up, and a stool."""
    from mathutils import Vector
    out = [(-0.75, -0.3), (0.75, -0.3), (0.75, 0.5), (0.62, 1.0), (0.3, 1.45), (-0.1, 1.6), (-0.5, 1.45), (-0.75, 0.9)]
    import bmesh
    for (ya, yb, mat, inset) in ((0.72, 1.0, 'black', 0), (1.0, 1.02, 'black', -0.01)):
        bm = bmesh.new()
        lo = [bm.verts.new((x * (1 + inset), ya, -z)) for (x, z) in out]
        hi = [bm.verts.new((x * (1 + inset), yb, -z)) for (x, z) in out]
        n = len(out)
        for i in range(n):
            bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]))
        bm.faces.new(lo[::-1])
        bm.faces.new(hi)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        if ya > 0.9:        # the lid, propped open
            bmesh.ops.rotate(bm, cent=Vector((0.76, 1.0, 0)), matrix=__import__('mathutils').Matrix.Rotation(math.radians(-32), 3, 'Z'), verts=list(bm.verts))
        k.emit(bm, mat, flat=True)
    k.tube([(0.2, 1.0, -0.6), (-0.28, 1.52, -0.6)], 0.008, 'brass', seg=6)
    k.box(-0.72, 0.74, 0.3, 0.72, 0.8, 0.52, 'black', r=0.006)
    k.box(-0.62, 0.8, 0.32, 0.62, 0.815, 0.47, 'linen_white', flat=True)
    for i in range(36):
        if i % 7 in (0, 1, 3, 4, 5):
            x = -0.62 + (i + 0.72) * 1.24 / 36
            k.box(x, 0.815, 0.32, x + 0.02, 0.825, 0.41, 'black', flat=True)
    k.box(-0.62, 0.84, 0.26, 0.62, 1.0, 0.3, 'black')
    k.box(-0.3, 1.02, 0.2, 0.3, 1.24, 0.215, 'black', r=0.004)
    k.quad((-0.2, 1.04, 0.218), (0.2, 1.04, 0.218), (0.2, 1.22, 0.218), (-0.2, 1.22, 0.218), 'paper')
    for (x, z) in ((-0.62, 0.3), (0.62, 0.3), (-0.05, -1.3)):
        k.tube([(x, 0, z), (x, 0.72, z)], 0.035, 'black', seg=10, r_end=0.05)
        k.cyl(x, 0, z, 0.03, 0.04, 'brass', seg=10)
    for sx in (-1, 0, 1):
        k.tube([(sx * 0.07, 0.72, 0.1), (sx * 0.07, 0.06, 0.16)], 0.006, 'brass', seg=5)
    k.box(-0.2, 0.05, 0.12, 0.2, 0.07, 0.22, 'black', r=0.004)
    with k.push(0, 0, 0.95):
        legs(k, 0.7, 0.34, 0.44, 'black', r=0.02)
        k.box(-0.38, 0.44, -0.19, 0.38, 0.52, 0.19, 'leather_black', r=0.03, seg=3)
        k.seat('chair', 0, 0.52, -0.19, 180, '坐到琴凳上')
    k.col(-0.76, 0, -1.6, 0.76, 1.05, 0.55)
    k.col(-0.38, 0, 0.75, 0.38, 0.6, 1.15)


# ================================================================ terrace
@item('umbrella')
def umbrella(k, r=1.6, cloth='linen_white'):
    """Cantilever-free centre-pole parasol."""
    k.cyl(0, 0, 0, 0.3, 0.06, 'concrete', seg=20, bev=0.01)
    k.tube([(0, 0.06, 0), (0, 2.65, 0)], 0.025, 'teak', seg=10)
    n, sub, rings = 8, 4, 5                    # canopy: 8 ribs, cloth sagging between them, a lining underneath and a hem
    def cloth_at(u, i, drop=0.0):
        a = i * 2 * math.pi / (n * sub)
        w = (i % sub) / sub
        sag = math.sin(math.pi * w)
        rr = r * u * (1 - 0.045 * sag * u)
        return (math.cos(a) * rr, 2.62 - 0.36 * u - 0.14 * u * u - 0.05 * sag * u - drop, math.sin(a) * rr)
    top = [[cloth_at(u / rings, i) for i in range(n * sub + 1)] for u in range(rings + 1)]
    k.strip(top, cloth)
    k.strip([[cloth_at(u / rings, i, 0.008) for i in range(n * sub, -1, -1)] for u in range(rings + 1)], cloth)
    hem = [[(p[0] * q, p[1] - d, p[2] * q) for p in top[-1]] for (q, d) in ((1.0, 0.0), (1.004, 0.07))]
    k.strip(hem, cloth)
    k.strip([[(p[0] * 0.997, p[1], p[2] * 0.997) for p in reversed(row)] for row in hem], cloth)
    k.cyl(0, 1.84, 0, 0.045, 0.1, 'brass', seg=12)
    k.cyl(0, 2.5, 0, 0.05, 0.07, 'brass', seg=12)
    for i in range(n):
        a = i * 2 * math.pi / n
        rib = [(math.cos(a) * r * u, 2.60 - 0.36 * u - 0.14 * u * u - 0.012, math.sin(a) * r * u) for u in (0.03, 0.35, 0.7, 0.99)]
        k.tube(rib, 0.009, 'teak', seg=5)
        k.tube([(math.cos(a) * 0.04, 1.9, math.sin(a) * 0.04), rib[1]], 0.007, 'teak', seg=5)
    k.ball(0, 2.67, 0, 0.035, 'brass', seg=8)
    k.col(-0.1, 0, -0.1, 0.1, 2.0, 0.1)


variant('umbrella_teal', 'umbrella', cloth='teal_fabric')


@item('fire_pit')
def fire_pit(k):
    """Round concrete fire bowl with stones; glows at night."""
    k.lathe([(0.45, 0), (0.6, 0.08), (0.62, 0.36), (0.6, 0.38), (0.5, 0.36), (0.46, 0.3), (0, 0.3)], 'concrete', seg=32)
    rnd = random.Random(2)
    for i in range(16):
        a, r = rnd.uniform(0, 6.28), rnd.uniform(0, 0.38)
        k.ball(math.cos(a) * r, 0.32, math.sin(a) * r, rnd.uniform(0.05, 0.08), 'marble_black' if i % 4 else 'glow', sy=0.6, seg=7)
    k.lamp(0, 0.7, 0, power=30, color=(1.0, 0.6, 0.3), radius=0.3)
    k.col(-0.6, 0, -0.6, 0.6, 0.6, 0.6)


@item('bbq')
def bbq(k):
    """Outdoor kitchen: stone counter with a built-in grill and a bar sink."""
    w = 2.4
    k.box(-w / 2, 0, -0.35, w / 2, 0.86, 0.33, 'stone', r=0.006)
    k.box(-w / 2 - 0.02, 0.86, -0.37, w / 2 + 0.02, 0.91, 0.36, 'concrete', r=0.006)
    k.box(-0.9, 0.91, -0.28, -0.1, 0.96, 0.26, 'steel', r=0.008)
    with k.push(-0.5, 0.96, -0.28, pitch=-65):
        k.box(-0.4, 0, 0, 0.4, 0.04, 0.5, 'steel', r=0.01)
        k.tube([(-0.3, 0.07, 0.46), (0.3, 0.07, 0.46)], 0.012, 'black', seg=6)
    for i in range(9):
        k.box(-0.86 + i * 0.09, 0.955, -0.24, -0.84 + i * 0.09, 0.965, 0.22, 'black')
    for i in range(4):
        k.cyl(-0.8 + i * 0.2, 0.74, 0.33, 0.025, 0.03, 'black', seg=10, axis='z')
    k.box(0.4, 0.895, -0.2, 0.9, 0.913, 0.2, 'steel', r=0.003)
    k.box(0.43, 0.905, -0.17, 0.87, 0.915, 0.17, 'black', flat=True)
    k.tube([(0.65, 0.91, -0.26), (0.65, 1.2, -0.26), (0.65, 1.24, -0.12)], 0.012, 'steel', seg=8)
    k.col(-w / 2, 0, -0.37, w / 2, 0.92, 0.36)


@item('pool_ladder')
def pool_ladder(k):
    """Steel pool ladder: handrails arc over the edge (pool on the +z side, origin on the coping)."""
    for sx in (-1, 1):
        x = sx * 0.26
        k.tube([(x, 0, -0.35), (x, 0.75, -0.35), (x, 0.9, -0.2), (x, 0.9, 0.05), (x, 0.75, 0.2), (x, -1.1, 0.2)], 0.02, 'chrome', seg=10)
    for i in range(4):
        y = -0.2 - i * 0.28
        k.box(-0.26, y, 0.14, 0.26, y + 0.025, 0.26, 'chrome', r=0.006)


@item('towel_roll_basket')
def towel_roll_basket(k):
    k.lathe([(0.2, 0), (0.26, 0.3), (0.27, 0.32), (0.24, 0.3), (0.18, 0.03), (0, 0.03)], 'rattan', seg=20)
    for i, (x, z) in enumerate(((-0.08, -0.06), (0.09, -0.03), (0, 0.1), (0.0, -0.02))):
        k.cyl(x, 0.2 + (0.14 if i == 3 else 0), z - 0.14, 0.075, 0.3, ['linen_white', 'teal_fabric', 'linen_white', 'sand_fabric'][i], seg=12, axis='z', bev=0.01)
    k.col(-0.25, 0, -0.25, 0.25, 0.6, 0.25)


@item('surfboards')
def surfboards(k):
    """Two surfboards leaning on a wall (back on z = 0)."""
    for i, (m, x) in enumerate((('linen_white', -0.3), ('teal_fabric', 0.32))):
        with k.push(x, 0, 0.42, pitch=-11, yaw=-6 + i * 12):
            rows = []
            for j in range(9):
                u = j / 8
                wdt = 0.27 * (math.sin(math.pi * (0.06 + 0.9 * u)) ** 0.6)
                rows.append([(-wdt, 2.3 * u, 0), (-wdt * 0.5, 2.3 * u, 0.035), (wdt * 0.5, 2.3 * u, 0.035), (wdt, 2.3 * u, 0), (wdt * 0.5, 2.3 * u, -0.03), (-wdt * 0.5, 2.3 * u, -0.03), (-wdt, 2.3 * u, 0)])
            k.strip(rows, m)
            k.box(-0.01, 0.2, 0.036, 0.01, 2.1, 0.04, 'walnut', flat=True)
    k.col(-0.6, 0, 0, 0.62, 1.5, 0.5)


import cabin  # noqa: E402,F401  (more items: the cliff cabin's furniture)
import games_items  # noqa: E402,F401  (the billiard table)
import med  # noqa: E402,F401  (and the hillside villa's)
