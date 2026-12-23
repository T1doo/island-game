"""The residents' village, second part of its kit (see village_items.py): bedrooms, lamps and stoves, what hangs on the walls and
what only one of them would own.
"""
import math
import random

import kit
from kit import item, variant
from village_items import HOMES, TOP, WARM, WOOD, bloom, bottle, coil, disc_pic, flat_pic, frame, jar, leaf, mug, paints, panel_door, pic, tri

HANG = kit.HANGING.add


# ================================================================ the bedroom
@item('v_bed', paint='white', w=0.95)
def bed(k, paint='white', w=0.95, L=2.0, quilt=('wool_red', 'linen_white', 'wool_blue', 'wool_yellow', 'linen_white', 'wool_green'), iron=False):
    """A wooden (or iron) bed under a patchwork quilt; head at -z."""
    z0, z1, hw = -L / 2, L / 2, w / 2
    if iron:
        for z, top in ((z0 + 0.02, 1.12), (z1 - 0.02, 0.8)):
            up = lambda t: top - 0.13 + 0.12 * math.sin(t * math.pi)                                                            # noqa: E731,B023
            for s in (-1, 1):
                k.cyl(s * hw, 0, z, 0.018, top - 0.1, paint, seg=10)
                k.ball(s * hw, top - 0.07, z, 0.032, 'brass', seg=10)
            k.tube([(-hw + w * i / 10, up(i / 10), z) for i in range(11)], 0.013, paint, seg=7)
            k.tube([(-hw, 0.42, z), (hw, 0.42, z)], 0.011, paint, seg=6)
            n = max(5, round(w / 0.16))
            for i in range(1, n):
                k.tube([(-hw + w * i / n, 0.42, z), (-hw + w * i / n, up(i / n), z)], 0.007, paint, seg=6)
    else:
        for z, top in ((z0 + 0.025, 1.0), (z1 - 0.025, 0.66)):
            for s in (-1, 1):
                k.box(s * hw - 0.03, 0, z - 0.03, s * hw + 0.03, top, z + 0.03, paint, r=0.006, seg=1)
                k.ball(s * hw, top + 0.025, z, 0.034, paint, seg=10)
            k.box(-hw, 0.2, z - 0.014, hw, top - 0.08, z + 0.014, paint)
            k.box(-hw, top - 0.1, z - 0.026, hw, top - 0.03, z + 0.026, paint, r=0.01)
            n = max(3, round(w / 0.28))
            for i in range(n):
                a, b = -hw + 0.06 + (w - 0.12) * i / n + 0.02, -hw + 0.06 + (w - 0.12) * (i + 1) / n - 0.02
                k.box(a, 0.32, z - 0.021, b, top - 0.16, z + 0.021, paint, r=0.006, seg=1)
    for s in (-1, 1):
        k.box(s * (hw - 0.005), 0.2, z0 + 0.05, s * (hw - 0.03), 0.36, z1 - 0.05, WOOD if iron else paint)
    top = 0.54
    k.box(-hw + 0.02, 0.3, z0 + 0.05, hw - 0.02, top - 0.02, z1 - 0.055, 'linen_white', r=0.04, seg=3)
    for x in ((-w / 4, w / 4) if w > 1.2 else (0,)):
        k.pillow(x, top + 0.05, z0 + 0.27, min(w - 0.24, w / 2 - 0.04 if w > 1.2 else 0.62), 0.38, 0.15, 'linen_white', pitch=78, plump=0.4, n=5)
    # the quilt: squares, each a little puffed, hanging down both sides
    side, zs, nz, W2 = 0.24, z0 + 0.56, 7, hw + 0.012
    nx, cz = max(4, round(w / 0.19)), (z1 - 0.06 - (z0 + 0.56)) / 7

    def P(u, q):
        """`u` across, in metres from the left hem, `q` along the bed; follows the edge of the mattress."""
        x = u - side
        over = -x if x < 0 else x - 2 * W2
        if over > 0:
            return math.copysign(W2 + 0.012 * min(1, over * 8), x), top + 0.012 - over, zs + q
        return x - W2, top + 0.012 + 0.012 * min(1, min(x, 2 * W2 - x) * 12), zs + q
    full = side * 2 + 2 * W2
    cols = [0, side / 2, side] + [side + 2 * W2 * (i + 1) / nx for i in range(nx)] + [full - side / 2, full]
    for i, (a, b) in enumerate(zip(cols, cols[1:])):
        lies = side - 1e-6 <= a and b <= full - side + 1e-6
        for j in range(nz):
            m = quilt[(i * 2 + j * 3 + (i * j) % 2) % len(quilt)]
            c = [P(a, j * cz), P(b, j * cz), P(b, j * cz + cz), P(a, j * cz + cz)]
            mid = [sum(p[t] for p in c) / 4 for t in range(3)]
            mid = (mid[0], mid[1] + 0.014, mid[2]) if lies else (mid[0] + math.copysign(0.012, mid[0]), mid[1], mid[2])
            for p, r in zip(c, c[1:] + c[:1]):
                tri(k, r, p, mid, m)
    k.box(-W2, top + 0.02, zs - 0.13, W2, top + 0.045, zs + 0.03, 'linen_white', r=0.012)                      # the sheet turned over it
    k.seat('lie', 0, top + 0.03, 0.05, 0, '躺下')
    k.col(-hw, 0, z0, hw, top, z1)
    k.col(-hw, 0, z0, hw, 1.0, z0 + 0.06)


paints('v_bed', 'sea', 'red')
variant('v_bed_hai', 'v_bed', w=1.5, paint='paint_sea', quilt=('wool_blue', 'linen_white', 'glaze_sky', 'linen_white', 'wool_yellow'))
variant('v_bed_mi', 'v_bed', w=1.3, paint='black_metal', iron=True, quilt=('petal_pink', 'wool_yellow', 'glaze_sky', 'linen_white', 'wool_green', 'food_orange'))
variant('v_bed_tang', 'v_bed', w=1.3, paint='white', iron=True, quilt=('wool_yellow', 'linen_white', 'food_orange', 'linen_white', 'glaze_celadon'))
variant('v_bed_gui', 'v_bed', w=1.3, paint='paint_sage', quilt=('wool_green', 'linen_white', 'wool_red', 'food_cream'))
variant('v_bed_yin', 'v_bed', paint='paint_mustard', quilt=('wool_blue', 'food_cream', 'wool_red', 'wool_yellow'))
variant('v_bed_peng', 'v_bed', w=1.3, paint='paint_sea', quilt=('wool_blue', 'glaze_sky', 'linen_white', 'wool_blue', 'food_cream'))
variant('v_bed_shi', 'v_bed', w=1.3, paint='paint_plum', quilt=('wool_red', 'food_cream', 'wool_green', 'wool_red', 'wool_blue'))
variant('v_bed_liu', 'v_bed', w=1.3, paint='white', quilt=('wool_red', 'linen_white', 'linen_white', 'wool_red', 'food_cream'))


@item('v_wardrobe', paint='white')
def wardrobe(k, paint='white', w=1.0, h=1.85, d=0.52, trip=True):
    """A painted cupboard for clothes; a suitcase and a hat box, or blankets, on top."""
    x0 = -w / 2
    k.box(x0 + 0.02, 0, -d / 2 + 0.02, -x0 - 0.02, 0.09, d / 2 - 0.04, paint)
    k.box(x0, 0.09, -d / 2, -x0, h - 0.06, d / 2 - 0.022, paint)
    k.box(x0 - 0.03, h - 0.06, -d / 2, -x0 + 0.03, h, d / 2 + 0.02, paint, r=0.014)
    for i in range(2):
        a = x0 + 0.03 + i * (w / 2 - 0.02)
        b = a + w / 2 - 0.045
        panel_door(k, a, 0.36, b, h - 0.09, d / 2 - 0.022, paint, side=1 - 2 * i)
        k.box(a + 0.06, 1.12, d / 2 - 0.01, b - 0.06, 1.17, d / 2, paint)
        k.ball((i * 2 - 1) * w / 4, 0.225, d / 2 + 0.01, 0.014, 'brass', seg=8)
    k.box(x0 + 0.03, 0.12, d / 2 - 0.022, -x0 - 0.03, 0.33, d / 2 - 0.003, paint, r=0.004, seg=1)
    if trip:
        k.box(-0.36, h, -0.16, 0.14, h + 0.19, 0.16, 'leather_tan', r=0.02)
        for x in (-0.26, 0.04):
            k.box(x - 0.016, h, -0.163, x + 0.016, h + 0.193, 0.163, 'food_choc')
        k.tube([(-0.17, h + 0.12, 0.162), (-0.17, h + 0.15, 0.185), (-0.05, h + 0.15, 0.185), (-0.05, h + 0.12, 0.162)], 0.008, 'food_choc', seg=6)
        k.cyl(0.32, h, 0.0, 0.13, 0.13, 'wool_red', seg=20, bev=0.006)
        k.cyl(0.32, h + 0.13, 0.0, 0.137, 0.03, 'food_cream', seg=20, bev=0.004)
    else:
        for i in range(3):
            k.box(-0.3 + 0.02 * i, h + i * 0.075, -0.17, 0.24 - 0.03 * i, h + 0.073 + i * 0.075, 0.17, ('wool_blue', 'linen', 'wool_yellow')[i], r=0.03, seg=3)
    k.col(x0, 0, -d / 2, -x0, h, d / 2)


paints('v_wardrobe', 'sea', 'red')
paints('v_wardrobe', 'sage', 'mustard', 'plum', trip=False)


def shell(k, mat, kind=0):
    """Even numbers a scallop on its edge, odd ones a turret."""
    if kind % 2:
        for i in range(7):
            r = 0.028 * (1 - i / 8)
            k.lathe([(r * 0.7, 0), (r, 0.006), (r * 0.8, 0.013)], mat, y=i * 0.0115, x=0.002 * i, seg=9)
        return
    n = 9
    rim = [(math.cos(q) * 0.05, 0.012 + math.sin(q) * 0.05, 0.012 if i % 2 else 0.004) for i, q in enumerate(math.pi * (0.06 + 0.88 * i / n) for i in range(n + 1))]
    for p, q in zip(rim, rim[1:]):
        tri(k, (0, 0, 0), p, q, mat)
        tri(k, (0, 0, -0.004), q, p, mat)


@item('v_chest', paint='white')
def chest(k, paint='white', w=0.86, h=0.84, d=0.42, on='photos'):
    """Three drawers, and what they keep on top of it."""
    x0 = -w / 2
    k.box(x0, 0.07, -d / 2, -x0, h - 0.03, d / 2 - 0.02, paint)
    for s in (-1, 1):
        for z in (-d / 2 + 0.04, d / 2 - 0.06):
            k.lathe([(0.018, 0), (0.028, 0.035), (0.02, 0.07)], paint, x=s * (w / 2 - 0.05), z=z, seg=10)
    k.box(x0 - 0.02, h - 0.03, -d / 2, -x0 + 0.02, h, d / 2 + 0.01, TOP, r=0.005, seg=1)
    for i in range(3):
        y = 0.095 + i * 0.238
        k.box(x0 + 0.025, y, d / 2 - 0.02, -x0 - 0.025, y + 0.222, d / 2 - 0.002, paint, r=0.005, seg=1)
        for s in (-1, 1):
            k.ball(s * w * 0.27, y + 0.115, d / 2 + 0.01, 0.014, 'brass', seg=8)

    def stands(x, n, a, w2, h2):
        with k.push(x, h + 0.002, 0.0, yaw=a, pitch=-10):
            k.box(-w2 / 2 - 0.015, 0, -0.012, w2 / 2 + 0.015, h2 + 0.03, 0.0, WOOD, r=0.003, seg=1)
            pic(k, -w2 / 2, 0.015, w2 / 2, h2 + 0.015, 0.0012, n)
    if on == 'photos':
        stands(-0.27, 'photo1', 14, 0.18, 0.125)
        stands(-0.02, 'photo2', -4, 0.18, 0.125)
        k.lathe([(0.03, 0), (0.05, 0.05), (0.03, 0.11), (0.036, 0.12)], 'glaze_sky', x=0.26, y=h, z=-0.02, seg=14)
    elif on == 'yin':                                                  # somebody drawn when they were not looking, and one yellow flower
        stands(-0.2, 'sketch', 12, 0.18, 0.18)
        k.lathe([(0.03, 0), (0.04, 0.03), (0.022, 0.1), (0.026, 0.12)], 'glaze_white', x=0.16, y=h, z=-0.04, seg=12)
        k.tube([(0.16, h + 0.1, -0.04), (0.18, h + 0.24, -0.02)], 0.0025, 'leaf', seg=4)
        bloom(k, 0.18, h + 0.24, -0.02, 0.045, 'wool_yellow', random.Random(2), n=7)
    else:
        for i, m in enumerate(('petal_white', 'terracotta', 'petal_pink', 'food_cream')):
            with k.push(-0.3 + i * 0.18, h, 0.02 * (i % 2), yaw=i * 50, s=1.3):
                shell(k, m, i)
    k.col(x0, 0, -d / 2, -x0, h, d / 2)


paints('v_chest', 'sea', 'sage', 'red', 'plum')
variant('v_chest_yin', 'v_chest', paint='paint_mustard', on='yin')
variant('v_chest_shells', 'v_chest', on='shells')


@item('v_night', paint='white')
def night(k, paint='white', base='glaze_celadon', power=26):
    """A small table by the bed with its lamp and a book."""
    h, x, z = 0.56, -0.06, -0.05
    k.box(-0.21, h - 0.03, -0.18, 0.21, h, 0.18, TOP, r=0.005, seg=1)
    k.box(-0.18, h - 0.17, -0.155, 0.18, h - 0.03, 0.15, paint)
    k.box(-0.16, h - 0.155, 0.15, 0.16, h - 0.045, 0.165, paint, r=0.003, seg=1)
    k.ball(0, h - 0.1, 0.175, 0.012, 'brass', seg=8)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.tube([(sx * 0.165, 0, sz * 0.135), (sx * 0.16, h - 0.17, sz * 0.13)], 0.014, paint, seg=7)
    k.box(-0.17, 0.14, -0.14, 0.17, 0.16, 0.14, TOP)
    k.lathe([(0.05, 0), (0.055, 0.01), (0.03, 0.03), (0.062, 0.09), (0.05, 0.15), (0.016, 0.18), (0.012, 0.22)], base, x=x, y=h, z=z, seg=16)
    k.lathe([(0.115, 0.2), (0.07, 0.34)], 'glow', x=x, y=h, z=z, seg=20, close=False)
    k.lathe([(0.07, 0.338), (0.068, 0.338), (0.112, 0.202)], 'glow', x=x, y=h, z=z, seg=20, close=False)
    k.box(0.05, h, -0.02, 0.17, h + 0.003, 0.14, 'paint_sea')
    k.box(0.053, h + 0.003, -0.017, 0.167, h + 0.025, 0.137, 'paper')
    k.box(0.05, h + 0.025, -0.02, 0.17, h + 0.029, 0.14, 'paint_sea')
    k.lamp(x, h + 0.27, z, power, WARM, 0.06)
    k.col(-0.21, 0, -0.18, 0.21, h, 0.18)


paints('v_night', 'sea', 'sage', 'mustard', 'red', 'plum')
for _n, _k in (('bed', dict(w=1.1, quilt=('wool_blue', 'food_cream', 'wool_blue', 'glaze_sky'))), ('night', {}), ('wardrobe', dict(trip=False))):       # 老钟's are of dark wood
    variant(f'v_{_n}_zhong', 'v_' + _n, paint='tea_timber', **_k)


# ================================================================ light and warmth
@item('v_lamp', paint='paint_sea')
def lamp(k, paint='paint_sea', drop=0.62, r=0.2, power=95):
    """An enamel shade on its cord (origin at the ceiling)."""
    k.cyl(0, -0.025, 0, 0.045, 0.025, 'white', seg=14, bev=0.005)
    k.cyl(0, -drop, 0, 0.0045, drop - 0.02, 'black', seg=6)
    y = -drop
    out = [(r, -0.16), (r * 0.99, -0.148), (r * 0.7, -0.075), (r * 0.27, -0.035), (r * 0.22, 0.03), (0.02, 0.045)]
    k.lathe(out, paint, y=y, seg=24, close=False)
    k.lathe([(r, -0.16)] + [(x * 0.97, h - 0.005) for x, h in out[1:4]], 'white', y=y, seg=24, close=False)
    k.ball(0, y - 0.095, 0, 0.042, 'glow', seg=12)
    k.lamp(0, y - 0.2, 0, power, WARM, 0.12)


for _n in ('v_lamp', 'v_porch_lamp', 'v_strings'):
    HANG(_n)
paints('v_lamp', 'white', 'sea', 'sage', 'mustard', 'red', 'plum')
for _c in ('white', 'sea', 'sage', 'mustard', 'red', 'plum'):          # upstairs, down from under the ridge
    variant(f'v_lamp_{_c}_long', 'v_lamp', paint=_c if _c == 'white' else 'paint_' + _c, drop=1.5)
    HANG(f'v_lamp_{_c}'), HANG(f'v_lamp_{_c}_long')


@item('v_porch_lamp')
def porch_lamp(k, power=32):
    """A little ship's lamp on a bracket beside the door (wall at z 0)."""
    k.box(-0.03, -0.09, 0, 0.03, 0.09, 0.015, 'black_metal', r=0.004, seg=1)
    k.tube([(0, 0.05, 0.01), (0, 0.1, 0.06), (0, 0.1, 0.11), (0, 0.065, 0.12)], 0.007, 'black_metal', seg=6)
    k.lathe([(0.05, 0.02), (0.064, 0.02), (0.06, 0.03), (0.02, 0.065)], 'verdigris', z=0.12, seg=12)
    k.cyl(0, -0.09, 0.12, 0.04, 0.11, 'glow', seg=12)
    k.lathe([(0.03, -0.12), (0.052, -0.11), (0.052, -0.09), (0.04, -0.09)], 'verdigris', z=0.12, seg=12)
    for i in range(4):
        a = i * math.pi / 2 + 0.78
        k.tube([(math.cos(a) * 0.047, -0.09, 0.12 + math.sin(a) * 0.047), (math.cos(a) * 0.047, 0.022, 0.12 + math.sin(a) * 0.047)], 0.0035, 'verdigris', seg=5)
    k.lamp(0, -0.03, 0.22, power, WARM, 0.05)


@item('v_stove')
def stove(k, pipe=2.66):
    """A small round iron stove on a slab, embers behind its door, logs beside it; the pipe goes up."""
    k.box(-0.42, 0, -0.36, 0.5, 0.035, 0.4, 'stone_grey', r=0.008, seg=1)
    for i in range(3):
        a = i * 2 * math.pi / 3 + 0.5
        k.tube([(math.cos(a) * 0.2, 0.035, math.sin(a) * 0.2), (math.cos(a) * 0.15, 0.19, math.sin(a) * 0.15)], 0.017, 'black_metal', seg=6)
    k.lathe([(0.15, 0.17), (0.215, 0.2), (0.215, 0.68), (0.235, 0.69), (0.235, 0.71), (0.14, 0.77), (0.062, 0.8)], 'black_metal', seg=22)
    k.box(-0.11, 0.3, 0.17, 0.11, 0.54, 0.226, 'black_metal', r=0.01)
    k.box(-0.08, 0.33, 0.2, 0.08, 0.5, 0.229, 'ember')
    for i in range(1, 4):
        k.box(-0.08 + i * 0.04 - 0.004, 0.33, 0.228, -0.08 + i * 0.04 + 0.004, 0.5, 0.234, 'black_metal')
    k.tube([(0.125, 0.4, 0.17), (0.14, 0.4, 0.25), (0.14, 0.46, 0.25)], 0.007, 'brass', seg=6)
    k.cyl(0, 0.78, 0, 0.058, pipe - 0.78, 'black_metal', seg=14)
    for y in (1.3, pipe - 0.03):
        k.cyl(0, y, 0, 0.067, 0.03, 'black_metal', seg=14, bev=0.004)
    for x, y, z in ((0, 0, -0.2), (1, 0, -0.18), (0.5, 0.86, -0.21)):
        k.cyl(0.33 + x * 0.082, 0.077 + y * 0.082, z, 0.04, 0.36, WOOD, seg=8, axis='z')
    k.col(-0.24, 0, -0.24, 0.24, 1.0, 0.24)


# ================================================================ on walls and floors
def framed(name, art, w, h, mat=WOOD, t=0.028):
    @item(name)
    def _f(k):
        frame(k, -w / 2, -h / 2, w / 2, h / 2, t=t, mat=mat)
        pic(k, -w / 2, -h / 2, w / 2, h / 2, 0.008, art)
    HANG(name)


for _n, _a, _w, _h, _m in (('sunset', 'paint1', 0.96, 0.66, 'white'), ('vase', 'paint2', 0.6, 0.6, WOOD), ('boat', 'paint3', 0.96, 0.66, WOOD), ('shroom', 'paint4', 0.52, 0.66, 'black'),
                           ('fish1', 'fish1', 0.76, 0.416, WOOD), ('fish2', 'fish2', 0.76, 0.416, WOOD), ('map', 'map', 1.32, 0.96, WOOD), ('board', 'board', 0.76, 0.62, WOOD),
                           ('photo1', 'photo1', 0.22, 0.157, 'white'), ('photo3', 'photo3', 0.22, 0.157, 'white'), ('photo4', 'photo4', 0.2, 0.157, WOOD), ('recipe', 'recipe', 0.26, 0.35, WOOD)):
    framed('v_pic_' + _n, _a, _w, _h, _m)


@item('v_sheets')
def sheets(k, names=(('crayon_whale', -0.42, 0.05, -4), ('crayon_home', 0.02, -0.08, 3), ('crayon_sea', 0.44, 0.07, -2)), size=(0.38, 0.27)):
    """Paper pinned to the wall."""
    for i, (n, x, y, a) in enumerate(names):
        with k.push(x, y, 0.004 + 0.001 * i, roll=a):
            pic(k, -size[0] / 2, -size[1] / 2, size[0] / 2, size[1] / 2, 0.0, n)
            k.ball(0, size[1] / 2 - 0.018, 0.004, 0.007, ('paint_red', 'lemon', 'paint_sea')[i % 3], seg=6)


variant('v_sheets_music', 'v_sheets', names=(('music', -0.15, 0, -3), ('music', 0.12, -0.03, 4)), size=(0.22, 0.3))
variant('v_note', 'v_sheets', names=(('note', 0, 0, -3),), size=(0.24, 0.158))
for _n in ('v_sheets', 'v_sheets_music', 'v_note'):
    HANG(_n)


def name_board(home, w=0.62, h=0.155):
    @item('v_name_' + home)
    def _b(k):
        """The name beside the door, hung from a nail by a cord (wall at z 0)."""
        k.box(-w / 2, -h / 2, 0.004, w / 2, h / 2, 0.026, WOOD, r=0.005, seg=1)
        pic(k, -w / 2 + 0.004, -h / 2 + 0.004, w / 2 - 0.004, h / 2 - 0.004, 0.0268, 'plate_' + home)
        k.tube([(-w / 2 + 0.06, h / 2, 0.016), (0, h / 2 + 0.09, 0.012), (w / 2 - 0.06, h / 2, 0.016)], 0.004, 'rope', seg=5)
        k.ball(0, h / 2 + 0.092, 0.012, 0.009, 'black_metal', seg=6)
    HANG('v_name_' + home)


for _n in HOMES:
    name_board(_n)


def rug(name, art, w, d):
    @item(name)
    def _r(k):
        y = 0.012
        flat_pic(k, -w / 2, -d / 2, w / 2, d / 2, y, art)
        for s in (-1, 1):                                              # its edge, and the fringe at both ends
            k.quad(*((-s * w / 2, 0, s * d / 2), (s * w / 2, 0, s * d / 2), (s * w / 2, y, s * d / 2), (-s * w / 2, y, s * d / 2)), 'linen_white')
            for i in range(round(d / 0.05)):
                z, e = -d / 2 + 0.025 + i * 0.05, 0.006 * (i % 3 - 1)
                k.quad(*((s * w / 2, y, z + s * 0.012), (s * (w / 2 + 0.045), 0.003, z + e + s * 0.009), (s * (w / 2 + 0.045), 0.003, z + e - s * 0.009), (s * w / 2, y, z - s * 0.012)), 'linen_white')


rug('v_rug', 'rag1', 1.7, 1.12)
rug('v_rug_b', 'rag2', 1.7, 1.12)
rug('v_rug_s', 'rag2', 1.05, 0.68)
rug('v_rug_t', 'rag1', 1.05, 0.68)


@item('v_mat')
def door_mat(k):
    k.box(-0.36, 0, -0.21, 0.36, 0.018, 0.21, 'rope', r=0.006, seg=1)
    k.box(-0.3, 0.018, -0.15, 0.3, 0.0195, 0.15, 'food_choc')
    k.box(-0.28, 0.0195, -0.13, 0.28, 0.021, 0.13, 'rope')


def shoe(k, x, z, yaw, s, mat, boot=False):
    with k.push(x, 0, z, yaw=yaw, s=s):
        k.box(-0.042, 0, -0.13, 0.042, 0.02, 0.13, 'rubber', r=0.009, seg=1)
        k.ball(0, 0.02, 0.07, 0.043, mat, seg=10, sy=0.95, sz=1.45)
        if boot:
            k.lathe([(0.044, 0.0), (0.046, 0.08), (0.05, 0.2), (0.052, 0.21), (0.044, 0.21), (0.038, 0.1), (0, 0.08)], mat, y=0.02, z=-0.075, seg=12, close=False, sz=1.12)
            for i in range(4):
                k.box(-0.022, 0.06 + i * 0.035, -0.028, 0.022, 0.066 + i * 0.035, -0.019, 'food_cream')
        else:
            k.lathe([(0.043, 0.0), (0.04, 0.045), (0.034, 0.05), (0.03, 0.012), (0, 0.01)], mat, y=0.018, z=-0.055, seg=12, close=False, sz=1.55)


@item('v_shoes_hai')
def shoes(k, pairs=((0.95, 'paint_sea', False), (0.62, 'paint_red', False))):
    """What stands by the door says who is at home."""
    rnd = random.Random(len(pairs) + int(pairs[0][0] * 100))
    for i, (s, m, b) in enumerate(pairs):
        x = (i - (len(pairs) - 1) / 2) * 0.27
        shoe(k, x - 0.055 * s, rnd.uniform(-0.02, 0.02), rnd.uniform(-8, 4), s, m, b)
        shoe(k, x + 0.055 * s, rnd.uniform(-0.03, 0.03), rnd.uniform(-4, 12), s, m, b)


for _n, _p in (('liu', ((1.12, 'paint_red', False), (0.6, 'lemon', True))), ('mi', ((0.9, 'paint_mustard', False),)), ('tang', ((0.9, 'petal_white', False), (0.9, 'glaze_celadon', False))),
               ('gui', ((1.08, 'black', False), (0.98, 'paint_mustard', False))), ('peng', ((1.12, 'paint_mustard', True),)), ('shi', ((1.08, 'food_choc', True), (1.05, 'paint_red', True))), ('zhong', ((1.0, 'black', False),))):
    variant('v_shoes_' + _n, 'v_shoes_hai', pairs=_p)


@item('v_broom')
def broom(k):
    """Leans against the wall behind it (wall at z 0)."""
    k.tube([(0, 0.3, 0.2), (0.03, 1.36, 0.02)], 0.012, WOOD, seg=7)
    for i in range(16):
        a = i * 2 * math.pi / 16
        k.tube([(math.cos(a) * 0.014, 0.42, 0.18 + math.sin(a) * 0.014), (math.cos(a) * 0.09, 0.01, 0.225 + math.sin(a) * 0.04)], 0.009, 'rope', seg=4, r_end=0.005)
    k.cyl(0.001, 0.36, 0.19, 0.03, 0.03, 'paint_red', seg=10)


@item('v_pegs_hai')
def pegs(k, things=('apron', 'hat', 'cap', 'bag'), paint='paint_sea', cloth='wool_red'):
    """A board of pegs, 1.7 m up, with what its owner wears (wall at z 0; origin on the floor)."""
    w = 0.26 * len(things)
    k.box(-w / 2, 1.62, 0, w / 2, 1.72, 0.02, paint, r=0.005, seg=1)
    both = lambda rows, m: (k.strip(rows, m), k.strip([[(a, b, c - 0.006) for a, b, c in r[::-1]] for r in rows], m))          # noqa: E731
    for i, t in enumerate(things):
        x = -w / 2 + 0.13 + i * 0.26
        k.tube([(x, 1.665, 0.02), (x, 1.675, 0.075), (x, 1.695, 0.085)], 0.01, WOOD, seg=7)
        if t == 'coat':
            qs = (-1, -0.72, -0.4, -0.12, 0.12, 0.4, 0.72, 1)
            both([[(x + hw * q, y, 0.02 + o * (1 - q * q) + 0.014 * math.sin(q * 9 + j)) for q in qs]
                  for j, (y, hw, o) in enumerate(((0.76, 0.23, 0.085), (0.98, 0.22, 0.09), (1.3, 0.185, 0.085), (1.58, 0.17, 0.075), (1.66, 0.05, 0.05)))], cloth)
            for s in (-1, 1):
                k.tube([(x + s * 0.13, 1.57, 0.06), (x + s * 0.2, 1.3, 0.075), (x + s * 0.19, 1.03, 0.09)], 0.046, cloth, seg=8, r_end=0.038)
            for j in range(5):
                k.ball(x + 0.02, 0.95 + j * 0.13, 0.115, 0.009, 'brass', seg=6)
        elif t == 'hat':
            with k.push(x, 1.6, 0.03, pitch=78):
                k.lathe([(0.17, 0.0), (0.168, 0.006), (0.098, 0.012), (0.09, 0.09), (0.06, 0.108), (0, 0.11)], 'rattan', seg=22)
                k.lathe([(0.1, 0.012), (0.097, 0.04)], 'paint_red', seg=22, close=False)
        elif t == 'bag':
            for s in (-1, 1):
                k.tube([(x, 1.68, 0.06), (x + s * 0.09, 1.38, 0.05), (x + s * 0.1, 1.2, 0.05)], 0.007, 'food_choc', seg=5)
            k.box(x - 0.12, 0.98, 0.01, x + 0.12, 1.22, 0.1, 'sand_fabric', r=0.03)
            k.box(x - 0.122, 1.1, 0.06, x + 0.122, 1.225, 0.106, 'wool_yellow', r=0.014)
        elif t == 'apron':
            both([[(x + w2 * q, y, 0.035 + 0.03 * (1 - q * q) + 0.008 * math.sin(q * 8)) for q in (-1, -0.6, -0.2, 0.2, 0.6, 1)] for y, w2 in ((0.98, 0.13), (1.28, 0.12), (1.34, 0.08), (1.64, 0.04))], cloth)
        elif t == 'cap':
            with k.push(x, 1.62, 0.07, pitch=60):
                k.ball(0, 0.0, 0, 0.09, cloth, seg=14, sy=0.8)
                k.lathe([(0.0, 0.0), (0.1, 0.0), (0.098, 0.006), (0, 0.008)], cloth, z=0.07, seg=14, sx=0.85)
        elif t == 'rope':
            coil(k, x, 1.68, 0.06, 0.11, 'food_orange' if i % 2 else 'glaze_cobalt', seed=i + 1)
        elif t == 'net':
            k.strip([[(x + hw * q, y, 0.03 + 0.05 * (1 - q * q)) for q in (-1, -0.5, 0, 0.5, 1)] for y, hw in ((1.05, 0.12), (1.3, 0.11), (1.66, 0.02))], 'sheer_net')


for _n, _t, _c, _p in (('liu', ('coat', 'cap', 'cap', 'bag'), 'paint_red', 'white'), ('mi', ('apron', 'hat', 'bag'), 'wool_blue', 'paint_mustard'), ('tang', ('apron', 'bag', 'hat'), 'wool_green', 'paint_mustard'),
                       ('gui', ('apron', 'apron', 'coat', 'cap'), 'paint_sage', 'paint_sage'), ('peng', ('coat', 'hat', 'net'), 'paint_mustard', 'white'), ('shi', ('coat', 'rope', 'cap', 'rope'), 'paint_red', WOOD), ('zhong', ('coat', 'cap'), 'wool_blue', 'tea_timber')):
    variant('v_pegs_' + _n, 'v_pegs_hai', things=_t, cloth=_c, paint=_p)


# ================================================================ shelves
def boat(k, x, y, z, mat):
    """A child's sailing boat."""
    def side(s, t, top):
        b = math.sin(math.pi / 2 * (min(1, t * 1.25) if t < 0.8 else (1 - t) / 0.2)) * (0.036 if top else 0.018)
        return x - 0.11 + 0.22 * t, y + (0.055 if top else 0.004), z + s * b
    for i in range(6):
        a, b = i / 6, (i + 1) / 6
        k.quad(side(1, a, 0), side(1, b, 0), side(1, b, 1), side(1, a, 1), mat)
        k.quad(side(-1, b, 0), side(-1, a, 0), side(-1, a, 1), side(-1, b, 1), mat)
        k.quad(side(1, a, 1), side(1, b, 1), side(-1, b, 1), side(-1, a, 1), WOOD)
    k.cyl(x + 0.01, y + 0.05, z, 0.004, 0.2, WOOD, seg=5)
    for s in (1, -1):
        tri(k, *((x + 0.0, y + 0.075, z), (x + 0.0, y + 0.235, z), (x - 0.095, y + 0.075, z))[::s], 'petal_white')
        tri(k, *((x + 0.02, y + 0.075, z), (x + 0.09, y + 0.075, z), (x + 0.02, y + 0.2, z))[::s], 'wool_red')


def fill(k, what, x, y, z, i, rnd, seed):
    """One thing on a shelf from `x` on; returns the room it took."""
    pick = rnd.choice
    if what == 'jars':
        r = rnd.uniform(0.038, 0.052)
        jar(k, x + r, y, z, r, rnd.uniform(0.12, 0.17), pick(('food_berry', 'food_orange', 'lemon', 'tomato', 'food_green', 'glaze_amber')), pick(('brass', 'wool_red', 'paper')))
        return r * 2 + 0.022
    if what == 'spice':
        jar(k, x + 0.026, y, z, 0.026, rnd.uniform(0.07, 0.1), pick(('food_berry', 'soil', 'lemon', 'food_green', 'food_choc', 'food_orange')))
        return 0.068
    if what == 'cups':
        with k.push(x + 0.045, y, z, yaw=rnd.uniform(-40, 40)):
            mug(k, 0, 0, 0, pick(('ceramic', 'glaze_sky', 'glaze_celadon', 'stoneware', 'glaze_red')))
        return 0.128
    if what == 'bottles':
        r = rnd.uniform(0.028, 0.038)
        bottle(k, x + r, y, z, r, rnd.uniform(0.2, 0.27), pick(('lemon', 'food_berry', 'glaze_sky', 'food_green', 'food_orange', 'glaze_cobalt', 'glaze_amber')))
        return r * 2 + 0.026
    if what == 'books':
        t, h = rnd.uniform(0.018, 0.04), rnd.uniform(0.17, 0.25)
        k.box(x, y, 0.03, x + t, y + h, 0.18, pick(('paint_sea', 'paint_red', 'paint_sage', 'paint_plum', 'paint_mustard', 'wool_blue', 'food_cream')), r=0.002, seg=1)
        k.box(x - 0.0004, y + h * 0.72, 0.17, x + t + 0.0004, y + h * 0.76, 0.1806, 'brass')
        return t + 0.002 + (0.1 if i % 9 == 8 else 0)
    if what == 'shells':
        with k.push(x + 0.05, y, z, yaw=rnd.uniform(-30, 30), s=rnd.uniform(1.1, 1.5)):
            shell(k, pick(('petal_white', 'terracotta', 'petal_pink', 'food_cream', 'glaze_sky')), i)
        return 0.14
    if what == 'rocks':
        with k.push(x + 0.05, y, z, yaw=rnd.random() * 360):
            k.ball(0, 0.034, 0, 0.05, pick(('stoneware', 'glaze_celadon', 'terracotta', 'petal_white', 'black')), seg=7, sy=0.68, sx=rnd.uniform(0.8, 1.2))
        return 0.14
    if what == 'boats':
        boat(k, x + 0.13, y, z, ('paint_red', 'paint_sea', 'paint_mustard')[i % 3])
        return 0.31
    if what == 'tubes':
        jar(k, x + 0.035, y, z, 0.035, 0.08, pick(('paint_red', 'glaze_cobalt', 'lemon', 'food_green', 'petal_white', 'petal_pink', 'paint_plum')), 'steel')
        return 0.09
    clock_small(k, x + 0.08, y, z, i + seed)
    return 0.21


@item('v_shelf_hai')
def shelf(k, paint='white', w=1.1, on=('jars', 'jars', 'cups'), seed=4):
    """Boards on iron brackets (wall at z 0; origin on top of the lowest board)."""
    rnd = random.Random(seed)
    for lv, what in enumerate(on):
        y = lv * 0.36
        k.box(-w / 2, y - 0.024, 0, w / 2, y, 0.21, paint, r=0.004, seg=1)
        for s in (-1, 1):
            u = s * (w / 2 - 0.12)
            k.box(u - 0.01, y - 0.16, 0, u + 0.01, y - 0.024, 0.012, 'black_metal')
            k.tube([(u, y - 0.15, 0.008), (u, y - 0.07, 0.06), (u, y - 0.028, 0.17)], 0.006, 'black_metal', seg=5)
        x, i = -w / 2 + 0.06, 0
        while x < w / 2 - (0.33 if what == 'boats' else 0.2 if what == 'clocks' else 0.12):
            x += fill(k, what, x, y, 0.1 + rnd.uniform(-0.012, 0.012), i, rnd, seed)
            i += 1


for _n, _w, _o, _p, _s in (('boats', 1.06, ('boats', 'books'), 'paint_sea', 5), ('shells', 0.9, ('shells', 'books'), 'white', 6), ('tubes', 1.0, ('tubes', 'tubes', 'books'), TOP, 7), ('bottles', 1.2, ('bottles', 'bottles', 'cups'), 'paint_mustard', 8),
                           ('spice', 0.9, ('spice', 'spice', 'jars'), TOP, 9), ('rocks', 1.0, ('rocks', 'books', 'rocks'), TOP, 10), ('books', 1.0, ('books', 'books'), TOP, 11), ('clocks', 0.95, ('clocks', 'clocks'), 'tea_board', 1), ('cups', 0.8, ('cups', 'jars'), 'white', 12)):
    variant('v_shelf_' + _n, 'v_shelf_hai', w=_w, on=_o, paint=_p, seed=_s)
for _n in ('hai', 'boats', 'shells', 'tubes', 'bottles', 'spice', 'rocks', 'books', 'clocks', 'cups'):
    HANG('v_shelf_' + _n)


# ================================================================ what is theirs alone
@item('v_crates')
def crates(k):
    """海婶's fruit before it goes to the market: three boxes with her label."""
    rnd = random.Random(7)
    for (x, y, z, a, full) in ((0, 0, 0, 3, None), (0.02, 0.27, 0.0, -5, ('food_orange', 'lemon')), (0.62, 0, 0.03, 8, ('food_green', 'pumpkin'))):
        with k.push(x, y, z, yaw=a):
            for s in (-1, 1):
                for j in range(3):
                    k.box(-0.27, 0.015 + j * 0.085, s * 0.19 - 0.006, 0.27, 0.088 + j * 0.085, s * 0.19 + 0.006, WOOD)
                k.box(s * 0.27 - 0.008, 0, -0.184, s * 0.27 + 0.008, 0.26, 0.184, WOOD)
            k.box(-0.262, 0.0, -0.184, 0.262, 0.014, 0.184, WOOD)
            pic(k, -0.1, 0.09, 0.1, 0.178, 0.1968, 'label')
            if full:
                k.box(-0.262, 0.1, -0.184, 0.262, 0.2, 0.184, 'soil')
                for i in range(20):
                    k.ball(-0.21 + (i % 5) * 0.105 + rnd.uniform(-0.01, 0.01), 0.235 + rnd.uniform(-0.012, 0.016), -0.14 + (i // 5) * 0.094, 0.05, rnd.choice(full), seg=8)
    k.col(-0.28, 0, -0.2, 0.28, 0.53, 0.2)
    k.col(0.33, 0, -0.18, 0.92, 0.26, 0.24)


@item('v_kite')
def kite_item(k):
    """豆豆's kite on its nail, the tail hanging down (wall at z 0)."""
    with k.push(0, 0, 0.02, roll=45):
        pic(k, -0.29, -0.29, 0.29, 0.29, 0.0, 'kite')
    k.tube([(0, -0.41, 0.012), (0, 0.41, 0.012)], 0.006, WOOD, seg=5)
    pts = [(0.05 * math.sin(i * 1.1), -0.41 - i * 0.075, 0.02) for i in range(9)]
    k.tube(pts, 0.003, 'paper', seg=4)
    for i in range(1, 9, 2):
        (x, y, _), m = pts[i], ('lemon', 'paint_red', 'glaze_sky')[i % 3]
        tri(k, (x, y, 0.024), (x + 0.05, y - 0.022, 0.026), (x + 0.05, y + 0.022, 0.026), m)
        tri(k, (x, y, 0.024), (x - 0.05, y + 0.022, 0.026), (x - 0.05, y - 0.022, 0.026), m)


HANG('v_kite')


@item('v_toys')
def toys(k):
    """A box of wooden blocks, a ball, a duck on wheels."""
    k.box(-0.26, 0, -0.17, 0.26, 0.24, 0.17, 'paint_sea', r=0.01, seg=1)
    k.box(-0.24, 0.2, -0.15, 0.24, 0.242, 0.15, 'black')
    rnd = random.Random(5)
    for i in range(9):
        with k.push(-0.18 + (i % 5) * 0.09, 0.25, -0.08 + (i // 5) * 0.14, yaw=rnd.uniform(0, 90), pitch=rnd.uniform(-20, 20)):
            k.box(-0.035, -0.02, -0.035, 0.035, 0.05, 0.035, rnd.choice(('paint_red', 'lemon', 'glaze_sky', 'food_green', WOOD)), r=0.006, seg=1)
    k.ball(0.45, 0.1, 0.05, 0.1, 'paint_red', seg=16)
    with k.push(-0.45, 0, 0.12, yaw=30):
        for x in (-0.06, 0.06):
            for z in (-0.045, 0.045):
                k.cyl(x, 0.028, z - 0.008, 0.028, 0.016, 'paint_red', seg=12, axis='z')
        k.ball(0, 0.085, 0, 0.06, 'lemon', seg=12, sx=1.4, sy=0.8)
        k.ball(0.075, 0.16, 0, 0.038, 'lemon', seg=10)
        k.ball(0.118, 0.155, 0, 0.018, 'food_orange', seg=8, sy=0.5)
        for s in (-1, 1):
            k.ball(0.095, 0.172, s * 0.027, 0.006, 'black', seg=6)


@item('v_rescue')
def rescue(k):
    """大刘's things on the wall: the ring, the red can, binoculars (wall at z 0)."""
    arc = lambda a, b, n, r, z: [(math.cos(a + (b - a) * j / n) * r, math.sin(a + (b - a) * j / n) * r, z) for j in range(n + 1)]                                         # noqa: E731
    for i in range(4):
        q = i * math.pi / 2
        k.tube(arc(q + 0.18, q + math.pi / 2 - 0.18, 6, 0.27, 0.065), 0.06, 'paint_red', seg=10)
        k.tube(arc(q - 0.2, q + 0.2, 3, 0.27, 0.065), 0.064, 'white', seg=10)
    k.tube([(math.cos(t) * r, math.sin(t) * r, 0.05) for t, r in ((i * math.pi / 14, 0.36 + 0.02 * abs(math.sin(i * math.pi / 7))) for i in range(29))], 0.007, 'rope', seg=5, cap=False)
    with k.push(0.62, 0.0, 0.08, roll=8):
        k.lathe([(0.03, -0.33), (0.075, -0.27), (0.075, 0.22), (0.03, 0.3)], 'paint_red', seg=14)
        for y in (-0.16, 0.12):
            k.cyl(0, y, 0, 0.078, 0.05, 'white', seg=14)
        k.tube([(0, 0.29, 0), (0.05, 0.42, 0), (-0.03, 0.44, 0), (0, 0.29, 0.02)], 0.008, 'rope', seg=5)
    for s in (-1, 1):
        k.cyl(-0.56 + s * 0.035, 0.05, 0.05, 0.027, 0.11, 'black', seg=12, bev=0.004)
        k.cyl(-0.56 + s * 0.035, 0.155, 0.05, 0.02, 0.03, 'black', seg=12)
    k.box(-0.58, 0.09, 0.035, -0.54, 0.13, 0.065, 'black')
    k.tube([(-0.6, 0.16, 0.05), (-0.6, 0.32, 0.02), (-0.52, 0.32, 0.02), (-0.52, 0.16, 0.05)], 0.004, 'black', seg=5)


HANG('v_rescue')


@item('v_whale')
def whale(k):
    """小鱼儿's whale, as long as an arm, sewn from blue cloth."""
    prof = [(-0.37, 0.004), (-0.35, 0.06), (-0.24, 0.125), (-0.08, 0.15), (0.08, 0.13), (0.22, 0.075), (0.33, 0.035), (0.38, 0.03)]
    rows = [[(x, 0.14 + 0.12 * max(0, x) + math.sin(a) * r * 0.86, math.cos(a) * r) for a in (i * 2 * math.pi / 14 for i in range(15))] for x, r in prof]
    k.strip([r[::-1] for r in rows], 'wool_blue')
    k.ball(-0.12, 0.075, 0, 0.115, 'petal_white', seg=14, sx=1.55, sy=0.62)
    for s in (-1, 1):
        k.ball(-0.24, 0.155, s * 0.112, 0.014, 'black', seg=8)
        k.ball(-0.05, 0.075, s * 0.17, 0.06, 'wool_blue', seg=10, sy=0.22, sx=0.8)
        k.ball(0.43, 0.2, s * 0.07, 0.075, 'wool_blue', seg=10, sy=0.24, sx=0.75)


@item('v_easel')
def easel(k, art='paint5', w=0.88, h=0.79):
    """An easel with the picture that is being painted (front +z)."""
    for s in (-1, 1):
        k.tube([(s * 0.36, 0, 0.16), (s * 0.05, 1.86, -0.1)], 0.017, WOOD, seg=7)
    k.tube([(0, 0, -0.5), (0, 1.72, -0.1)], 0.016, WOOD, seg=7)
    k.box(-0.46, 0.72, 0.045, 0.46, 0.75, 0.14, WOOD, r=0.004, seg=1)
    k.box(-0.3, 0.42, 0.09, 0.3, 0.46, 0.115, WOOD)
    with k.push(0, 0.752, 0.095, pitch=-8):
        k.box(-w / 2, 0, -0.024, w / 2, h, 0.0, 'linen_white')
        pic(k, -w / 2, 0, w / 2, h, 0.001, art)
        k.box(-0.03, h - 0.02, -0.05, 0.03, h + 0.04, 0.012, WOOD, r=0.004, seg=1)
    k.col(-0.42, 0, -0.3, 0.42, 1.5, 0.16)


variant('v_easel_b', 'v_easel', art='paint2', w=0.66, h=0.66)


@item('v_canvases')
def canvases(k, arts=('paint3', 'paint1', 'blank')):
    """Canvases leaning against the wall, one before the other (wall at z 0)."""
    for i, (n, w, h, x) in enumerate(zip(arts, (0.9, 0.78, 0.5), (0.62, 0.54, 0.4), (0, 0.22, -0.2))):
        with k.push(x, 0, 0.14 + i * 0.075, pitch=-11):
            k.box(-w / 2, 0, -0.022, w / 2, h, 0.0, 'linen_white')
            pic(k, -w / 2, 0, w / 2, h, 0.001, n)
    k.col(-0.48, 0, 0, 0.62, 0.6, 0.3)


@item('v_paint_table')
def paint_table(k):
    """A painter's side table: palette, brushes in jars, tubes, rags."""
    w, d, h = 0.8, 0.5, 0.72
    k.box(-w / 2, h - 0.03, -d / 2, w / 2, h, d / 2, TOP, r=0.005, seg=1)
    k.box(-w / 2 + 0.04, 0.2, -d / 2 + 0.04, w / 2 - 0.04, 0.225, d / 2 - 0.04, TOP)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (w / 2 - 0.05), sz * (d / 2 - 0.05)
            k.box(x - 0.02, 0, z - 0.02, x + 0.02, h - 0.03, z + 0.02, 'paint_mustard')
    with k.push(-0.12, h + 0.002, 0.07, yaw=12):
        k.box(-0.2, 0, -0.07, 0.2, 0.008, 0.07, WOOD, r=0.003, seg=1)
        flat_pic(k, -0.195, -0.065, 0.195, 0.065, 0.0088, 'swatch')
    rnd = random.Random(9)
    for (x, z, m) in ((0.24, -0.1, 'glaze_white'), (0.32, 0.03, 'glaze_sky')):
        k.lathe([(0.04, 0), (0.045, 0.11), (0.04, 0.11), (0.036, 0.01)], m, x=x, y=h, z=z, seg=14, close=False)
        for i in range(6):
            a = rnd.random() * 6.28
            e = (x + math.cos(a) * 0.05, h + rnd.uniform(0.22, 0.28), z + math.sin(a) * 0.05)
            k.tube([(x + math.cos(a) * 0.012, h + 0.02, z + math.sin(a) * 0.012), e], 0.0042, rnd.choice((WOOD, 'paint_red', 'black')), seg=5)
            k.ball(*e, 0.008, rnd.choice(('food_choc', 'glaze_cobalt', 'lemon')), seg=6, sy=2.0)
    for i in range(7):
        a, x, z = rnd.random() * 3, -0.32 + i * 0.075, -0.16 + rnd.uniform(-0.03, 0.03)
        k.tube([(x, h + 0.011, z), (x + math.cos(a) * 0.06, h + 0.011, z + math.sin(a) * 0.06)], 0.011, rnd.choice(('paint_red', 'glaze_cobalt', 'lemon', 'food_green', 'petal_white')), seg=8, r_end=0.004)
    k.pillow(0.12, 0.26, 0.0, 0.3, 0.24, 0.06, 'linen_white', pitch=90, n=4, plump=0.6)
    jar(k, -0.22, 0.225, 0.0, 0.05, 0.15, 'food_cream')
    jar(k, -0.1, 0.225, -0.06, 0.05, 0.12, 'glaze_amber')
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)


@item('v_player')
def player(k):
    """A record player on a crate of records."""
    k.box(-0.3, 0, -0.19, 0.3, 0.025, 0.19, WOOD), k.box(-0.3, 0.335, -0.19, 0.3, 0.36, 0.19, WOOD), k.box(-0.3, 0.025, -0.19, 0.3, 0.335, -0.17, 'black')
    for s in (-1, 1):
        k.box(s * 0.3, 0.025, -0.17, s * 0.275, 0.335, 0.19, WOOD)
    rnd = random.Random(2)
    x = -0.265
    while x < 0.25:
        t = rnd.uniform(0.008, 0.014)
        k.box(x, 0.026, -0.12, x + t, 0.32, 0.155 + rnd.uniform(0, 0.02), rnd.choice(('paint_sea', 'paint_red', 'paint_mustard', 'food_cream', 'paint_plum', 'paint_sage', 'petal_white')))
        x += t + 0.003
    k.box(-0.25, 0.36, -0.17, 0.25, 0.47, 0.17, 'paint_red', r=0.014)
    k.cyl(-0.05, 0.47, 0, 0.145, 0.014, 'black', seg=28, bev=0.003)
    k.cyl(-0.05, 0.484, 0, 0.14, 0.003, 'ink_black', seg=28)
    k.cyl(-0.05, 0.487, 0, 0.045, 0.001, 'wool_yellow', seg=18)
    k.cyl(0.18, 0.47, -0.11, 0.022, 0.04, 'steel', seg=12)
    k.tube([(0.18, 0.5, -0.11), (0.17, 0.5, 0.04), (0.06, 0.495, 0.09)], 0.005, 'steel', seg=6)
    for x in (0.14, 0.2):
        k.cyl(x, 0.47, 0.13, 0.013, 0.012, 'brass', seg=10)
    k.box(-0.25, 0.47, -0.185, 0.25, 0.79, -0.165, 'paint_red', r=0.006, seg=1)
    k.col(-0.3, 0, -0.19, 0.3, 0.47, 0.19)


@item('v_strings')
def strings(k):
    """Chillies, garlic and maize drying on strings under the beam (origin where they hang)."""
    for x, what, n in ((-0.26, 'chilli', 26), (-0.08, 'garlic', 9), (0.1, 'chilli', 26), (0.27, 'corn', 5)):
        k.cyl(x, -0.62, 0, 0.004, 0.62, 'rope', seg=5)
        for i in range(n):
            a = i * 2.4
            c, s = math.cos(a), math.sin(a)
            if what == 'chilli':
                y = -0.12 - i * 0.02
                k.tube([(x, y, 0), (x + c * 0.035, y - 0.012, s * 0.035), (x + c * 0.05, y - 0.06, s * 0.05)], 0.008, 'tomato', seg=5, r_end=0.002)
            elif what == 'garlic':
                k.ball(x + c * 0.03, -0.14 - i * 0.052, s * 0.03, 0.032, 'petal_white', seg=8, sy=0.85)
            else:
                k.ball(x + c * 0.022, -0.2 - i * 0.1, s * 0.022, 0.026, 'lemon', seg=8, sy=2.7)
                leaf(k, x, -0.12 - i * 0.1, 0, a, 0.3, 0.09, 0.05, 'cabbage')


@item('v_knives')
def knives(k):
    """Knives, a ladle, a pan on a rail (wall at z 0)."""
    k.box(-0.42, -0.02, 0, 0.42, 0.02, 0.018, WOOD, r=0.004, seg=1)
    for i in range(4):
        x, L = -0.34 + i * 0.085, 0.24 - i * 0.03
        k.box(x - 0.012, 0.0, 0.018, x + 0.012, 0.12, 0.034, 'black', r=0.005, seg=1)
        k.quad((x - 0.018, 0.0, 0.026), (x + 0.004, -L, 0.026), (x + 0.018, -L * 0.7, 0.026), (x + 0.018, 0.0, 0.026), 'steel')
    k.tube([(0.08, 0.0, 0.03), (0.08, -0.24, 0.03)], 0.006, 'steel', seg=6)
    k.ball(0.08, -0.27, 0.05, 0.04, 'steel', seg=10)
    k.tube([(0.28, 0.0, 0.03), (0.28, -0.14, 0.03)], 0.011, 'black', seg=7)
    with k.push(0.28, -0.27, 0.02, pitch=90):
        k.lathe([(0, 0.0), (0.11, 0.0), (0.135, 0.035), (0.128, 0.035), (0.105, 0.007), (0, 0.007)], 'black_metal', seg=20)


HANG('v_knives')


@item('v_pack')
def backpack(k):
    """阿音's pack: closed, the mat already strapped under it."""
    k.box(-0.19, 0.14, -0.12, 0.19, 0.62, 0.12, 'wool_blue', r=0.08, seg=4)
    k.box(-0.155, 0.2, 0.08, 0.155, 0.42, 0.18, 'wool_blue', r=0.04, seg=3)
    k.box(-0.195, 0.54, -0.125, 0.195, 0.68, 0.13, 'wool_yellow', r=0.055, seg=3)
    for x in (-0.09, 0.09):
        k.box(x - 0.012, 0.3, 0.17, x + 0.012, 0.56, 0.186, 'food_choc')
        k.box(x - 0.018, 0.44, 0.184, x + 0.018, 0.47, 0.192, 'brass')
    k.cyl(-0.26, 0.09, 0.02, 0.085, 0.52, 'paint_red', seg=16, axis='x', bev=0.01)
    for s in (-1, 1):
        k.cyl(s * 0.13 - 0.012, 0.09, 0.02, 0.089, 0.024, 'food_choc', seg=16, axis='x')
        k.tube([(s * 0.1, 0.6, -0.12), (s * 0.13, 0.5, -0.17), (s * 0.13, 0.28, -0.16), (s * 0.12, 0.18, -0.11)], 0.016, 'food_choc', seg=6)
    k.ball(0.12, 0.6, 0.15, 0.022, 'petal_pink', seg=8)
    k.col(-0.24, 0, -0.16, 0.24, 0.66, 0.2)


@item('v_uke')
def ukulele(k):
    """A ukulele leaning in the corner (wall at z 0)."""
    with k.push(0, 0.0, 0.2, pitch=-15):
        pts = []
        for i in range(28):
            a = i * 2 * math.pi / 28
            y = math.sin(a)
            pts.append((math.cos(a) * (0.079 - 0.011 * y) * (1 - 0.24 * math.exp(-((y - 0.12) / 0.2) ** 2)), 0.13 + y * 0.13))
        for p, q in zip(pts, pts[1:] + pts[:1]):
            k.quad((p[0], p[1], 0), (p[0], p[1], -0.06), (q[0], q[1], -0.06), (q[0], q[1], 0), 'food_choc', flat=False)
            tri(k, (0, 0.13, 0), (p[0], p[1], 0), (q[0], q[1], 0), 'glaze_amber')
            tri(k, (0, 0.13, -0.06), (q[0], q[1], -0.06), (p[0], p[1], -0.06), 'food_choc')
        k.cyl(0, 0.175, 0.0, 0.028, 0.0015, 'black', seg=16, axis='z')
        k.box(-0.018, 0.25, -0.02, 0.018, 0.52, 0.006, 'food_choc', r=0.004, seg=1)
        k.box(-0.028, 0.52, -0.02, 0.028, 0.6, 0.0, 'food_choc', r=0.005, seg=1)
        k.box(-0.035, 0.075, 0, 0.035, 0.087, 0.008, 'black')
        for i in range(4):
            k.box(-0.0125 + i * 0.008, 0.08, 0.008, -0.0115 + i * 0.008, 0.54, 0.0092, 'petal_white')
            k.ball((-1 if i < 2 else 1) * 0.036, 0.54 + (i % 2) * 0.035, -0.01, 0.007, 'petal_white', seg=6)


@item('v_rods')
def rods(k):
    """Four rods in a wooden rack, floats on a cork strip (wall at z 0)."""
    k.box(-0.42, 0.05, 0, 0.42, 0.12, 0.14, WOOD, r=0.006, seg=1)
    k.box(-0.42, 1.0, 0, 0.42, 1.07, 0.09, WOOD, r=0.006, seg=1)
    for i in range(4):
        x = -0.32 + i * 0.21
        k.tube([(x, 0.12, 0.09), (x, 0.5, 0.082)], 0.014, 'cork', seg=8)
        k.tube([(x, 0.5, 0.082), (x + 0.004, 1.3, 0.066), (x + 0.015, 2.12, 0.05)], 0.0075, ('paint_red', 'black', 'paint_sea', 'rope')[i], seg=6, r_end=0.002)
        k.cyl(x - 0.022, 0.55, 0.112, 0.032, 0.044, 'brass' if i % 2 else 'steel', seg=14, axis='x', bev=0.004)
        k.tube([(x + 0.022, 0.55, 0.112), (x + 0.05, 0.57, 0.125), (x + 0.06, 0.57, 0.125)], 0.004, 'black', seg=5)
    k.box(-0.4, 1.32, 0, 0.4, 1.4, 0.012, 'cork')
    for i in range(7):
        x = -0.36 + i * 0.113
        k.ball(x, 1.335, 0.026, 0.017, ('paint_red', 'lemon', 'petal_white')[i % 3], seg=8, sy=1.5)
        k.cyl(x, 1.35, 0.026, 0.0025, 0.03, 'black', seg=5)
    k.col(-0.42, 0, 0, 0.42, 1.2, 0.14)


@item('v_net')
def net(k, w=2.2, h=1.1):
    """A net with cork floats, glass balls and a starfish on the wall (wall at z 0, origin at its middle)."""
    n, m = 13, 6
    top = [(-w / 2 + w * i / n, h / 2 - 0.16 * math.sin(i / n * math.pi * 2) ** 2, 0.05) for i in range(n + 1)]
    low = [(-w / 2 + 0.1 + (w - 0.2) * i / n, -h / 2 + 0.15 * abs(math.cos(i / n * math.pi * 1.5)), 0.04) for i in range(n + 1)]
    k.strip([[tuple(a[t] + (b[t] - a[t]) * j / m + (0.03 * math.sin(i * 1.3 + j) if t == 2 and 0 < j < m else 0) for t in range(3)) for i, (a, b) in enumerate(zip(low, top))] for j in range(m + 1)], 'sheer_net')
    k.tube(top, 0.009, 'rope', seg=5)
    k.tube(low, 0.007, 'rope', seg=5)
    for i in range(1, n, 2):
        k.ball(top[i][0], top[i][1], 0.06, 0.042, 'cork', seg=10, sx=1.4)
    for (x, y, r, mt) in ((-w * 0.3, -0.12, 0.085, 'glaze_celadon'), (-w * 0.19, -0.24, 0.065, 'glaze_sky'), (w * 0.27, -0.06, 0.09, 'glaze_sky')):
        k.ball(x, y, 0.09, r, mt, seg=14)
        for a in (0, 1.05, 2.1):
            k.tube([(x + math.cos(t) * math.cos(a) * r * 1.03, y + math.sin(t) * r * 1.03, 0.09 + math.cos(t) * math.sin(a) * r * 1.03) for t in (i * 2 * math.pi / 14 for i in range(15))], 0.0035, 'rope', seg=4, cap=False)
    for i in range(5):
        a = i * 2 * math.pi / 5 + math.pi / 2
        k.tube([(0.1, 0.0, 0.08), (0.1 + math.cos(a) * 0.1, math.sin(a) * 0.1, 0.075)], 0.022, 'food_orange', seg=7, r_end=0.007)


variant('v_net_s', 'v_net', w=1.5, h=0.9)
HANG('v_net'), HANG('v_net_s')


@item('v_tent')
def tent_bag(k):
    """石头's tent in its bag, a rolled mat, a helmet."""
    k.cyl(-0.3, 0.12, 0.0, 0.12, 0.6, 'paint_mustard', seg=18, axis='x', bev=0.03)
    for x in (-0.16, 0.14):
        k.cyl(x, 0.12, 0.0, 0.124, 0.03, 'black', seg=18, axis='x')
    k.cyl(-0.28, 0.31, 0.02, 0.075, 0.56, 'paint_sage', seg=16, axis='x', bev=0.01)
    k.lathe([(0.135, 0.0), (0.14, 0.05), (0.12, 0.12), (0.07, 0.165), (0, 0.18)], 'paint_red', x=0.52, seg=16, sz=1.15)
    for i in range(3):
        k.box(0.465 + i * 0.05, 0.148 if i != 1 else 0.17, -0.05, 0.475 + i * 0.05, 0.172 if i != 1 else 0.19, 0.05, 'black', r=0.004, seg=1)
    k.col(-0.32, 0, -0.14, 0.32, 0.36, 0.14)


# ================================================================ 老钟
def hands(k, r, z, hour, minute, mat='black'):
    for (a, L, w) in ((hour * math.pi / 6 + minute * math.pi / 360, 0.55, 0.045), (minute * math.pi / 30, 0.8, 0.03)):
        with k.push(0, 0, z, roll=-math.degrees(a)):
            k.box(-w * r, -r * 0.14, 0, w * r, r * L, 0.003, mat)
        z += 0.004
    k.ball(0, 0, z, r * 0.06, 'brass', seg=8)


def wall_clock(name, dial, r, rim, time, bezel=0.035, hand='black', drop=False):
    @item(name)
    def _c(k):
        """A clock on the wall, its middle at the origin (wall at z 0)."""
        with k.push(0, 0, 0, pitch=90):
            k.lathe([(r + bezel, 0.0), (r + bezel, 0.03), (r + bezel * 0.5, 0.05), (r, 0.038), (r, 0.02)], rim, seg=28, close=False)
        disc_pic(k, 0, 0, r + 0.002, 0.022, f'dial{dial}')
        if time:
            hands(k, r * 0.86, 0.028, *time, mat=hand)
        if drop:                                                       # a case below with its pendulum
            k.box(-r * 0.62, -r - 0.42, 0, r * 0.62, -r - bezel, 0.012, rim)
            for s in (-1, 1):
                k.box(s * r * 0.62, -r - 0.42, 0.012, s * (r * 0.62 - 0.03), -r + 0.03, 0.05, rim, r=0.004, seg=1)
            k.box(-r * 0.7, -r - 0.46, 0, r * 0.7, -r - 0.42, 0.06, rim, r=0.008, seg=1)
            k.tube([(0.02, -r - bezel, 0.025), (0.045, -r - 0.27, 0.025)], 0.004, 'brass', seg=5)
            k.cyl(0.05, -r - 0.3, 0.018, 0.045, 0.012, 'brass', seg=16, axis='z', bev=0.003)
    HANG(name)


wall_clock('v_clock_a', 0, 0.2, 'rosewood', (10, 8), drop=True)
wall_clock('v_clock_b', 1, 0.17, 'paint_sea', (3, 41), hand='paint_red')
wall_clock('v_clock_c', 2, 0.24, 'brass', (7, 26), hand='brass')
wall_clock('v_clock_d', 3, 0.15, 'rosewood', (12, 3))
wall_clock('v_clock_e', 4, 0.13, 'paint_red', (5, 52))
wall_clock('v_clock_f', 5, 0.16, 'paint_sage', (8, 17))
wall_clock('v_clock_g', 6, 0.21, 'rosewood', (1, 34), drop=True)
wall_clock('v_clock_h', 7, 0.14, 'steel', (11, 21), hand='white')
wall_clock('v_clock_big', 0, 0.42, 'rosewood', None, bezel=0.07)       # tells the time of the island: its hands are the game's


def clock_small(k, x, y, z, i):
    """An alarm clock with two bells."""
    r, dial, m = 0.062, (i * 3 + 1) % 8, ('paint_red', 'brass', 'paint_sea', 'steel', 'paint_mustard')[i % 5]
    with k.push(x, y, z, yaw=(i % 3 - 1) * 9):
        with k.push(0, r + 0.022, -0.03, pitch=90):
            k.lathe([(0.0, 0.0), (r, 0.0), (r + 0.006, 0.01), (r + 0.006, 0.055), (r - 0.002, 0.062)], m, seg=20, close=False)
        disc_pic(k, 0, r + 0.022, r, 0.028, f'dial{dial}', seg=18)
        with k.push(0, r + 0.022, 0.0):
            hands(k, r * 0.85, 0.031, (i * 5) % 12, (i * 17) % 60, 'brass' if dial in (2, 7) else 'black')
        for s in (-1, 1):
            k.tube([(s * 0.04, 0, 0.0), (s * 0.034, 0.03, 0.0)], 0.007, m, seg=6)
            k.ball(s * 0.036, 2 * r + 0.036, 0, 0.02, m, seg=8, sy=0.75)


@item('v_grandfather')
def grandfather(k):
    """A tall clock with a slow pendulum in an open case (front +z)."""
    m = 'rosewood'
    k.box(-0.25, 0, -0.15, 0.25, 0.1, 0.16, m, r=0.008, seg=1)
    k.box(-0.23, 0.1, -0.14, 0.23, 0.5, 0.14, m)
    k.box(-0.17, 0.17, 0.14, 0.17, 0.43, 0.15, m, r=0.006, seg=1)
    k.box(-0.25, 0.5, -0.15, 0.25, 0.54, 0.16, m, r=0.01, seg=1)
    for s in (-1, 1):
        k.box(s * 0.19, 0.54, -0.12, s * 0.13, 1.5, 0.11, m)
    k.box(-0.13, 0.54, -0.12, 0.13, 1.5, -0.09, 'black')
    k.box(-0.13, 0.54, 0.08, 0.13, 0.6, 0.11, m), k.box(-0.13, 1.44, 0.08, 0.13, 1.5, 0.11, m)
    k.tube([(0.0, 1.46, 0.0), (0.03, 0.82, 0.0)], 0.005, 'brass', seg=6)
    k.cyl(0.033, 0.76, -0.01, 0.075, 0.018, 'brass', seg=22, axis='z', bev=0.004)
    for x, y in ((-0.07, 0.95), (0.085, 1.12)):
        k.cyl(x, y, -0.05, 0.022, 0.2, 'brass', seg=12, bev=0.005)
        k.cyl(x, y + 0.2, -0.05, 0.002, 1.24 - y, 'brass', seg=4)
    k.box(-0.25, 1.5, -0.15, 0.25, 1.54, 0.16, m, r=0.01, seg=1)
    k.box(-0.23, 1.54, -0.14, 0.23, 2.0, 0.12, m)
    disc_pic(k, 0, 1.77, 0.18, 0.1215, 'dial3')
    with k.push(0, 1.77, 0.12, pitch=90):
        k.lathe([(0.2, 0.0), (0.2, 0.014), (0.186, 0.02), (0.18, 0.001)], 'brass', seg=24, close=False)
    with k.push(0, 1.77, 0.0):
        hands(k, 0.16, 0.128, 9, 14)
    arc = [(-0.25 + 0.5 * i / 12, 2.0 + 0.12 * math.sin(i / 12 * math.pi)) for i in range(13)]
    for p, q in zip(arc, arc[1:]):
        k.quad((p[0], 1.98, 0.13), (q[0], 1.98, 0.13), (*q, 0.13), (*p, 0.13), m)
        k.quad((*p, 0.13), (*q, 0.13), (*q, -0.15), (*p, -0.15), m, flat=False)
    k.ball(0, 2.14, 0.05, 0.028, 'brass', seg=10)
    k.col(-0.25, 0, -0.15, 0.25, 2.12, 0.16)


@item('v_cuckoo')
def cuckoo(k):
    """A little house for a bird (wall at z 0)."""
    m = 'food_choc'
    k.box(-0.13, -0.16, 0, 0.13, 0.12, 0.11, m)
    tri(k, (-0.13, 0.119, 0.109), (0.13, 0.119, 0.109), (0, 0.24, 0.109), m)
    for s in (-1, 1):
        with k.push(s * 0.09, 0.17, 0.08, roll=-s * 42):
            k.box(-0.145, -0.012, -0.08, 0.145, 0.012, 0.09, 'paint_red', r=0.003, seg=1)
    disc_pic(k, 0, -0.03, 0.078, 0.1115, 'dial0', seg=18)
    with k.push(0, -0.03, 0.0):
        hands(k, 0.066, 0.114, 2, 47)
    k.box(-0.034, 0.075, 0.11, 0.034, 0.15, 0.114, 'black')
    k.ball(0, 0.105, 0.13, 0.02, 'wool_yellow', seg=8), k.ball(0, 0.128, 0.144, 0.012, 'wool_yellow', seg=8), k.ball(0, 0.127, 0.158, 0.005, 'paint_red', seg=5)
    for i in range(5):
        k.ball(-0.1 + i * 0.05, -0.155, 0.112, 0.02, 'leaf_dark', seg=6, sy=0.7, sz=0.5)
    for x, L in ((-0.05, 0.5), (0.05, 0.72)):
        k.cyl(x, -0.16 - L, 0.06, 0.002, L, 'brass', seg=4)
        k.ball(x, -0.2 - L, 0.06, 0.017, m, seg=8, sy=2.6)


HANG('v_cuckoo')


def gear(k, x, y, z, r, t, n, mat='brass', axis='z', spokes=5):
    """A toothed wheel lying (axis y) or standing (axis z)."""
    with k.push(x, y, z, pitch=0 if axis == 'y' else 90):
        k.lathe([(r * 0.78, 0), (r, 0), (r, t), (r * 0.78, t), (r * 0.78, 0)], mat, seg=n, close=False)
        k.lathe([(0, 0), (r * 0.2, 0), (r * 0.2, t * 1.3), (0, t * 1.3)], mat, seg=10, close=False)
        for i in range(n):
            with k.push(yaw=i * 360 / n):
                k.box(r * 0.97, 0, -r * 1.7 / n, r * 1.12, t, r * 1.7 / n, mat)
        for i in range(spokes):
            with k.push(yaw=i * 360 / spokes):
                k.box(r * 0.15, t * 0.2, -r * 0.05, r * 0.8, t * 0.8, r * 0.05, mat)


@item('v_clockbench')
def clock_bench(k):
    """The workbench: a vice, wheels in trays, a clock with its insides out, a lamp on a joint, a magnifier (sitter at +z)."""
    w, d, h, zb = 1.5, 0.64, 0.78, -0.32
    k.box(-w / 2, h - 0.05, -d / 2, w / 2, h, d / 2, 'tea_board', r=0.006, seg=1)
    for s in (-1, 1):
        k.box(s * (w / 2 - 0.02), 0, -d / 2 + 0.02, s * (w / 2 - 0.4), h - 0.05, d / 2 - 0.05, 'tea_timber')
        for i in range(4):
            y, (a, b) = 0.06 + i * 0.165, sorted((s * (w / 2 - 0.05), s * (w / 2 - 0.37)))
            k.box(a, y, d / 2 - 0.05, b, y + 0.15, d / 2 - 0.03, 'tea_board', r=0.004, seg=1)
            k.ball((a + b) / 2, y + 0.075, d / 2 - 0.02, 0.011, 'brass', seg=8)
    k.box(-w / 2, h, zb, w / 2, h + 0.34, zb + 0.02, 'tea_board')
    for i in range(9):                                                 # files and screwdrivers on the back board
        x = -0.62 + i * 0.07
        k.cyl(x, h + 0.2, zb + 0.035, 0.008, 0.08, ('paint_red', WOOD, 'paint_mustard')[i % 3], seg=7)
        k.cyl(x, h + 0.09, zb + 0.035, 0.003, 0.11, 'steel', seg=5)
    gear(k, 0.2, h + 0.19, zb + 0.022, 0.09, 0.008, 28)
    gear(k, 0.37, h + 0.2, zb + 0.022, 0.06, 0.008, 20, 'steel')
    gear(k, 0.5, h + 0.13, zb + 0.022, 0.07, 0.008, 22)
    k.box(-0.17, h, -0.1, 0.17, h + 0.012, 0.16, 'baize')
    with k.push(0.0, h + 0.012, 0.0):                                  # the open works between two plates
        for y in (0.0, 0.1):
            k.box(-0.075, y, -0.06, 0.075, y + 0.005, 0.06, 'brass', r=0.002, seg=1)
        for x in (-0.065, 0.065):
            for z in (-0.05, 0.05):
                k.cyl(x, 0.005, z, 0.005, 0.095, 'steel', seg=6)
        gear(k, -0.025, 0.03, 0.01, 0.045, 0.005, 22, axis='y')
        gear(k, 0.035, 0.055, -0.01, 0.034, 0.005, 18, 'steel', axis='y')
    for i in range(3):
        x, z = 0.32 + (i % 2) * 0.12, -0.08 + i * 0.09
        k.lathe([(0.05, 0), (0.055, 0.02), (0.05, 0.02), (0.046, 0.004), (0, 0.004)], 'glaze_white', x=x, y=h, z=z, seg=14, close=False)
        gear(k, x, h + 0.006, z, 0.026, 0.003, 14, ('brass', 'steel', 'brass')[i], axis='y', spokes=3)
    k.box(-0.52, h, 0.12, -0.42, h + 0.08, 0.26, 'black_metal', r=0.008, seg=1)                                # the vice
    for z in (0.13, 0.2):
        k.box(-0.52, h + 0.08, z, -0.42, h + 0.14, z + 0.04, 'black_metal', r=0.005, seg=1)
    k.tube([(-0.47, h + 0.05, 0.26), (-0.47, h + 0.05, 0.34)], 0.007, 'steel', seg=6), k.tube([(-0.52, h + 0.05, 0.34), (-0.42, h + 0.05, 0.34)], 0.005, 'steel', seg=5)
    k.cyl(-0.3, h, -0.2, 0.06, 0.02, 'black_metal', seg=16, bev=0.004)                                         # the lamp
    k.tube([(-0.3, h + 0.02, -0.2), (-0.36, h + 0.28, -0.2), (-0.1, h + 0.46, -0.08)], 0.008, 'black_metal', seg=6)
    with k.push(-0.08, h + 0.45, -0.06, pitch=24, roll=-14):
        k.lathe([(0.085, -0.09), (0.03, 0.0), (0.02, 0.03)], 'paint_sage', seg=16)
        k.ball(0, -0.075, 0, 0.034, 'glow', seg=10)
    k.lamp(-0.05, h + 0.27, 0.02, 34, WARM, 0.05)
    k.tube([(0.62, h, -0.05), (0.62, h + 0.16, -0.05), (0.565, h + 0.2, 0.06)], 0.006, 'brass', seg=6)
    with k.push(0.52, h + 0.2, 0.1, pitch=70):
        k.lathe([(0.052, 0.012), (0.052, 0), (0.06, 0), (0.06, 0.012), (0.052, 0.012)], 'brass', seg=18, close=False)
        k.cyl(0, 0.003, 0, 0.054, 0.005, 'glass', seg=18)
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)
