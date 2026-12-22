"""Pieces only the study 听松书屋 has, a download of their own (study_kit.glb: `build_kit.py --own study`); what the houses on the
mountain share is in mount_items.py. `writing_desk`, `book_wall`, `poem_frame` and `guqin` are played by src/game/play/Study.ts and
Guqin.ts, which know the measures below.
"""
import math
import random

from kit import HANGING, ITEMS, item, variant
from mount_items import B, W, _board, _books, grid, mesh

SHARED = set(ITEMS)                             # everything up to here is in another kit


def _brush(k, x, y, z, L=0.2, r=0.0055, mat='bamboo', wet=True):
    """A brush that hangs from a peg, its hairs down."""
    k.tube([(x, y, z), (x, y - 0.014, z)], 0.001, 'silk_red', seg=3, cap=False)
    k.cyl(x, y - 0.014 - L, z, r, L, mat, seg=7)
    k.lathe([(0, -0.05), (r * 0.5, -0.03), (r * 1.25, -0.012), (r * 1.05, 0.0)], 'black' if wet else 'linen_white', x=x, y=y - 0.014 - L, z=z, seg=8, close=False)


@item('writing_desk', w=1.96)
def writing_desk(k, w=1.96, d=0.86, h=0.78):
    """The big desk for writing: felt with a sheet on it, brushes on their stand, ink stone, seals. The writer sits at +z."""
    k.box(-w / 2, h - 0.042, -d / 2, w / 2, h, d / 2, W, r=0.009)
    k.box(-w / 2 + 0.045, h - 0.052, -d / 2 + 0.03, w / 2 - 0.045, h - 0.042, d / 2 - 0.03, B)
    lx, lz = w / 2 - 0.17, d / 2 - 0.075
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.box(sx * lx - 0.03, 0, sz * lz - 0.03, sx * lx + 0.03, h - 0.045, sz * lz + 0.03, W, r=0.012, seg=2)
            # spandrels: cloud heads under the top, beside every leg
            for s in (-1, 1):
                L = 0.2 if s != sx else 0.1
                k.box(*((sx * lx + (0.03 if s > 0 else -0.03 - L)), h - 0.115, sz * lz - 0.009), sx * lx + (0.03 + L if s > 0 else -0.03), h - 0.045, sz * lz + 0.009, W, r=0.004, seg=1)
                k.cyl(sx * lx + s * (0.03 + L), h - 0.075, sz * lz - 0.009, 0.03, 0.018, W, seg=14, axis='z')
        k.box(sx * lx - 0.012, 0.16, -lz, sx * lx + 0.012, 0.19, lz, W, r=0.004, seg=1)
        k.box(sx * lx - 0.012, h - 0.2, -lz, sx * lx + 0.012, h - 0.17, lz, W, r=0.004, seg=1)
    for sz in (-1, 1):
        k.box(-lx, h - 0.085, sz * lz - 0.008, lx, h - 0.045, sz * lz + 0.008, B)
    y = h
    # felt and the sheet to be written on, held by two bars
    k.box(-0.42, y, -0.33, 0.42, y + 0.004, 0.36, 'navy', flat=True)
    k.box(-0.3, y + 0.004, -0.27, 0.3, y + 0.0052, 0.3, 'paper', flat=True)
    k.box(-0.3, y + 0.0052, -0.262, 0.3, y + 0.019, -0.236, 'ebony', r=0.004, seg=1)
    k.box(-0.292, y + 0.0052, -0.2, -0.266, y + 0.019, 0.08, 'ebony', r=0.004, seg=1)
    # brush stand: carved beam between two posts, seven brushes
    with k.push(0.67, y, -0.22, yaw=-10):
        k.box(-0.19, 0, -0.055, 0.19, 0.022, 0.055, W, r=0.005, seg=1)
        for s in (-1, 1):
            k.cyl(s * 0.165, 0.02, 0, 0.0095, 0.33, W, seg=10)
            k.ball(s * 0.165, 0.357, 0, 0.014, W, seg=9)
            k.box(s * 0.165 - 0.007, 0.02, -0.04, s * 0.165 + 0.007, 0.05, 0.04, W, r=0.003, seg=1)
        k.tube([(-0.215, 0.33, 0), (-0.19, 0.318, 0), (-0.09, 0.327, 0), (0, 0.334, 0), (0.09, 0.327, 0), (0.19, 0.318, 0), (0.215, 0.33, 0)], 0.0085, W, seg=7)
        k.box(-0.158, 0.265, -0.005, 0.158, 0.272, 0.005, W, flat=True)
        for i, (L, r, m, wet) in enumerate(((0.15, 0.0045, 'bamboo', True), (0.16, 0.005, 'bamboo', True), (0.17, 0.0055, 'ebony', False), (0.18, 0.0065, 'bamboo', True), (0.17, 0.008, 'walnut', False), (0.16, 0.0055, 'bamboo', True), (0.14, 0.0045, 'bamboo', False))):
            _brush(k, -0.129 + i * 0.043, 0.316, 0.012, L, r, m, wet)
    # ink stone in its box, the lid beside it, an ink stick on its rest, a brush across the hills
    with k.push(0.62, y, 0.1, yaw=6):
        k.box(-0.085, 0, -0.115, 0.085, 0.012, 0.115, W, r=0.004, seg=1)
        k.box(-0.075, 0.012, -0.105, 0.075, 0.034, 0.105, 'slate', r=0.007)
        k.lathe([(0.055, 0.0345), (0.05, 0.0342), (0, 0.0342)], 'ebony', z=0.022, seg=22, close=False)
        k.box(-0.045, 0.0338, -0.09, 0.045, 0.0346, -0.045, 'black', flat=True)
        k.box(-0.012, 0.034, 0.05, 0.012, 0.045, 0.135, 'ebony', r=0.002, seg=1)
        k.box(-0.011, 0.0452, 0.06, 0.011, 0.0457, 0.1, 'brass', flat=True)
    with k.push(0.42, y, 0.31, yaw=-12):                                     # little mountain of celadon to lay the brush on
        for i, (x, r) in enumerate(((-0.036, 0.015), (-0.013, 0.024), (0.013, 0.02), (0.036, 0.014))):
            k.ball(x, 0.002, 0, r, 'celadon', sy=1.25, sz=0.55, seg=10)
    with k.push(0.42, y + 0.032, 0.31, yaw=78):
        k.cyl(-0.12, 0, 0, 0.0055, 0.2, 'bamboo', seg=8, axis='x')
        k.lathe([(0, -0.05), (0.003, -0.03), (0.0068, -0.012), (0.0055, 0)], 'black', x=0, y=0, z=0, seg=3)
    k.lathe([(0.024, 0), (0.042, 0.018), (0.038, 0.046), (0.018, 0.052), (0.026, 0.062), (0.02, 0.062), (0.014, 0.05), (0, 0.05)], 'celadon', x=0.82, y=y, z=0.03, seg=16)
    # seals in an open box, one stands on the desk; the red paste in its porcelain dish
    with k.push(-0.6, y, -0.19, yaw=9):
        k.box(-0.1, 0, -0.07, 0.1, 0.03, 0.07, W, r=0.004, seg=1)
        k.box(-0.09, 0.0302, -0.06, 0.09, 0.0306, 0.06, 'silk_red', flat=True)
        for i, m in enumerate(('celadon', 'paper', 'terracotta', 'paper')):
            x = -0.066 + i * 0.044
            k.box(x - 0.0125, 0.03, -0.045, x + 0.0125, 0.045, 0.03, m, r=0.002, seg=1)
            k.ball(x, 0.041, 0.034, 0.0115, m, seg=8)
    k.box(-0.505, y, 0.02, -0.475, y + 0.058, 0.05, 'celadon', r=0.003, seg=1)
    k.ball(-0.49, y + 0.066, 0.035, 0.015, 'celadon', sy=0.9, seg=10)
    k.lathe([(0.036, 0), (0.046, 0.008), (0.046, 0.02), (0.04, 0.02), (0.039, 0.015)], 'ceramic', x=-0.6, y=y, z=0.04, seg=20, close=False)
    k.lathe([(0.039, 0.0165), (0, 0.019)], 'silk_red', x=-0.6, y=y, z=0.04, seg=16, close=False)
    k.lathe([(0.047, 0), (0.047, 0.009), (0.03, 0.016), (0, 0.018)], 'ceramic', x=-0.71, y=y, z=0.075, seg=20)
    # jar of rolled sheets, a few books, the model book lying open where the eye finds it
    k.lathe([(0.075, 0), (0.092, 0.03), (0.092, 0.19), (0.082, 0.21), (0.075, 0.21), (0.08, 0.18), (0.08, 0.02), (0, 0.02)], 'celadon', x=-0.84, y=y, z=-0.28, seg=22)
    for i, (x, z, a, b) in enumerate(((-0.03, 0.01, 7, 3), (0.03, -0.02, -8, -2), (0.0, 0.035, -2, 9), (0.01, -0.035, 4, -8))):
        with k.push(-0.84 + x, y + 0.03, -0.28 + z, roll=a, pitch=b):
            k.cyl(0, 0, 0, 0.016, 0.34 + 0.035 * (i % 3), 'paper', seg=10)
            k.cyl(0, 0.34 + 0.035 * (i % 3), 0, 0.01, 0.02, W, seg=8)
    rnd = random.Random(5)
    t = _books(k, -0.8, y, 0.21, 2, rnd, yaw=-7)
    k.cyl(0.88, y, 0.3, 0.036, 0.006, 'bamboo', seg=16)
    k.lathe([(0.018, 0), (0.034, 0.02), (0.038, 0.05), (0.035, 0.05), (0.03, 0.02), (0, 0.012)], 'celadon', x=0.88, y=y + 0.006, z=0.3, seg=16)
    k.lathe([(0.034, 0.044), (0, 0.044)], 'food_choc', x=0.88, y=y + 0.006, z=0.3, seg=14, close=False)
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)


@item('book_wall', w=3.6)
def book_wall(k, w=3.6, h=2.42, d=0.36, seed=3):
    """Wall of old books: open shelves of uneven height over a row of cupboards (back at -z)."""
    rnd, q, b = random.Random(seed), w / 2, d / 2
    k.box(-q, 0, -b, q, h, -b + 0.02, B)
    k.box(-q, 0, -b, q, 0.07, b - 0.02, W)
    k.box(-q - 0.035, h - 0.03, -b, q + 0.035, h + 0.03, b + 0.035, W, r=0.009)
    k.box(-q - 0.015, h - 0.085, -b, q + 0.015, h - 0.03, b + 0.012, B, r=0.004, seg=1)
    n, t = 4, 0.032
    cw = (w - t) / n
    for i in range(n + 1):
        x = -q + cw * i
        k.box(x, 0, -b, x + t, h, b, W, r=0.004, seg=1)
    low = 0.72
    k.box(-q, low - 0.03, -b, q, low, b + 0.018, W, r=0.005, seg=1)
    for i in range(n):                                                       # cupboards: two panelled doors each, with ring pulls
        x0, x1 = -q + cw * i + t, -q + cw * (i + 1)
        m = (x0 + x1) / 2
        for (a, c, s) in ((x0 + 0.004, m - 0.002, 1), (m + 0.002, x1 - 0.004, -1)):
            k.box(a, 0.075, b - 0.03, c, low - 0.034, b - 0.008, W, r=0.003, seg=1)
            k.box(a + 0.045, 0.125, b - 0.01, c - 0.045, low - 0.085, b - 0.004, B, r=0.004, seg=1)
            px = c - 0.022 if s > 0 else a + 0.022
            k.cyl(px, 0.42, b - 0.008, 0.013, 0.004, 'brass', seg=10, axis='z')
            k.tube([(px + math.sin(u) * 0.015, 0.405 + math.cos(u) * 0.015, b - 0.001) for u in (math.tau * j / 9 for j in range(10))], 0.0025, 'brass', seg=4, cap=False)
    rows = [[low, 1.16, 1.58, 1.98], [low, 1.08, 1.5, 1.94], [low, 1.2, 1.64, 2.0], [low, 1.1, 1.54, 1.96]]
    for i in range(n):
        x0, x1 = -q + cw * i + t, -q + cw * (i + 1)
        for r, y in enumerate(rows[i]):
            top = (rows[i] + [h - 0.085])[r + 1] - 0.024
            if r:
                k.box(x0, y - 0.022, -b + 0.02, x1, y, b - 0.012, W, r=0.003, seg=1)
            room, x = top - y, x0 + 0.012
            for s in (-1, 1):                                                # small curled brackets under the shelf above
                cx = x0 if s < 0 else x1
                k.box(*sorted((cx, cx - s * 0.05))[:1], top - 0.03, b - 0.03, sorted((cx, cx - s * 0.05))[1], top, b - 0.018, W, r=0.003, seg=1)
            special = {(0, 2): 'jar', (1, 1): 'rock', (2, 3): 'scrolls', (3, 1): 'pot', (2, 0): 'scrolls'}.get((i, r))
            if special:
                cx = x1 - 0.17 if i % 2 else x0 + 0.17
                if special == 'jar':
                    k.lathe([(0.04, 0), (0.075, 0.05), (0.085, 0.12), (0.05, 0.19), (0.032, 0.215), (0.042, 0.24), (0.034, 0.24), (0, 0.2)], 'celadon', x=cx, y=y, z=0.0, seg=22)
                elif special == 'pot':
                    k.lathe([(0.05, 0), (0.1, 0.04), (0.105, 0.1), (0.07, 0.15), (0.075, 0.165), (0.066, 0.165), (0, 0.13)], 'terracotta', x=cx, y=y, z=0.0, seg=22)
                elif special == 'rock':
                    k.box(cx - 0.1, y, -0.05, cx + 0.1, y + 0.025, 0.07, W, r=0.008, seg=1)
                    for (dx, dy, s, e) in ((-0.03, 0.06, 0.05, 1.3), (0.03, 0.09, 0.05, 1.7), (0.0, 0.17, 0.035, 1.5), (0.055, 0.05, 0.03, 1.2)):
                        k.ball(cx + dx, y + dy, 0.01, s, 'slate', sy=e, sz=0.7, seg=9)
                else:                                                        # rolled scrolls, lying as a small pyramid
                    for (dx, dy) in ((-0.075, 0), (-0.025, 0), (0.025, 0), (0.075, 0), (-0.05, 1), (0, 1), (0.05, 1), (-0.025, 2), (0.025, 2)):
                        px, py = cx + dx, y + 0.024 + dy * 0.041
                        k.cyl(px, py, -0.13, 0.023, 0.27, 'paper' if (dx * 40 + dy) % 2 else 'sand_fabric', seg=11, axis='z')
                        k.cyl(px, py, 0.14, 0.012, 0.018, W, seg=9, axis='z')
                x0b, x1b = (x0, cx - 0.14) if i % 2 else (cx + 0.14, x1)
                x, end = x0b + 0.012, x1b
            else:
                end = x1
            while x + 0.2 < end - 0.004:                                     # stacks of thread-bound books, now and then a gap
                if rnd.random() < 0.08:
                    x += 0.1
                    continue
                y1, k_ = y, 0
                for _ in range(rnd.choice((2, 3, 3, 4))):
                    if y1 - y > room - 0.15:
                        break
                    y1 += _books(k, x + 0.1, y1, rnd.uniform(-0.012, 0.016), rnd.randint(0, 2), rnd, cased=k_ < 3, yaw=rnd.uniform(-2, 2))
                    k_ += 1
                x += 0.205
    k.col(-q, 0, -b, q, h, b)


@item('poem_screen', w=2.2)
def poem_screen(k, w=2.2, h=2.98):
    """Partition between the posts of the hall that the three frames hang on: panels below, fretwork above."""
    q = w / 2
    for x in (-q, -q / 3 - 0.02, q / 3 - 0.02, q - 0.04):
        k.box(x, 0, -0.03, x + 0.04, h, 0.03, W, r=0.005, seg=1)
    for (a, c) in ((0.0, 0.09), (0.78, 0.84), (1.98, 2.04), (h - 0.06, h)):
        k.box(-q, a, -0.032, q, c, 0.032, W, r=0.005, seg=1)
    for i in range(3):
        x0 = -q + 0.04 + i * (w - 0.04) / 3
        x1 = x0 + (w - 0.04) / 3 - 0.04
        for s in (-1, 1):
            a, c = sorted((s * 0.004, s * 0.016))
            k.box(x0, 0.09, a, x1, 0.78, c, B, flat=True)
            a, c = sorted((s * 0.016, s * 0.022))
            k.box(x0 + 0.06, 0.15, a, x1 - 0.06, 0.72, c, W, r=0.004, seg=1)
            a, c = sorted((s * 0.022, s * 0.025))
            k.box(x0 + 0.095, 0.185, a, x1 - 0.095, 0.685, c, B, flat=True)
        k.box(x0, 0.84, -0.008, x1, 1.98, 0.008, 'linen_white', flat=True)
        grid(k, x0, 2.04, x1, h - 0.06, 0, 6, 7, t=0.013, d=0.022)
    k.col(-q, 0, -0.05, q, h, 0.05)


@item('poem_frame')
def poem_frame(k, s=0.56):
    """Frame for one sheet of the player's writing, back on z = 0, origin at its middle. The sheet itself is laid in by the game."""
    o, m = s / 2 + 0.052, s / 2 + 0.034
    k.box(-m, -m, -0.012, m, m, 0.002, 'linen_white', flat=True)
    for (a, b, c, e) in ((-o, m, o, o), (-o, -o, o, -m), (-o, -m, -m, m), (m, -m, o, m)):
        k.box(a, b, -0.012, c, e, 0.02, W, r=0.005, seg=1)
    k.tube([(-0.12, o - 0.004, 0), (0, o + 0.075, -0.004), (0.12, o - 0.004, 0)], 0.0022, 'silk_red', seg=4)
    k.cyl(0, o + 0.075, -0.012, 0.007, 0.022, 'brass', seg=8, axis='z')


HANGING.add('poem_frame')


@item('scroll_jar')
def scroll_jar(k):
    """Big glazed jar on the floor with rolled pictures standing in it."""
    k.lathe([(0.14, 0), (0.2, 0.04), (0.215, 0.16), (0.2, 0.33), (0.21, 0.36), (0.196, 0.365), (0.185, 0.33), (0.195, 0.16), (0, 0.05)], 'celadon', seg=30)
    k.lathe([(0.217, 0.3), (0.219, 0.315), (0.212, 0.33)], 'navy', seg=30, close=False)
    k.lathe([(0.212, 0.06), (0.216, 0.075), (0.219, 0.09)], 'navy', seg=30, close=False)
    rnd = random.Random(4)
    for i in range(9):
        a, r = i * 2.4, 0.045 * math.sqrt(i) + 0.01
        L = rnd.uniform(0.55, 0.86)
        with k.push(math.cos(a) * r, 0.05, math.sin(a) * r, roll=-math.cos(a) * r * 95, pitch=math.sin(a) * r * 95):
            k.cyl(0, 0, 0, rnd.uniform(0.018, 0.027), L, ('paper', 'sand_fabric', 'paper', 'navy', 'paper')[i % 5], seg=11)
            k.cyl(0, L, 0, 0.011, 0.028, W, seg=9, bev=0.003)
    k.col(-0.2, 0, -0.2, 0.2, 0.36, 0.2)


@item('guqin', w=1.3)
def guqin(k, w=1.3):
    """Seven-stringed zither on its table. Along x, the head on the right (+x); the player sits at +z. Guqin.ts: bridge x 0.5,
    nut -0.58, strings 0.768 high, the first at z -0.062, a step of 0.0205."""
    TOP, BR, NUT = 0.768, 0.5, -0.58
    # the table: narrow, upturned ends, open panels
    th = 0.665
    k.box(-0.74, th - 0.034, -0.19, 0.74, th, 0.19, W, r=0.007)
    for s in (-1, 1):
        k.box(s * 0.74 - 0.018, th - 0.034, -0.19, s * 0.74 + 0.018, th + 0.022, 0.19, W, r=0.01)
        for z in (-0.15, 0.15):
            k.box(s * 0.6 - 0.024, 0, z - 0.02, s * 0.6 + 0.024, th - 0.03, z + 0.02, W, r=0.008)
        k.box(s * 0.6 - 0.026, 0, -0.19, s * 0.6 + 0.026, 0.04, 0.19, W, r=0.01)
        k.box(s * 0.6 - 0.01, 0.12, -0.15, s * 0.6 + 0.01, 0.145, 0.15, W)
        k.box(s * 0.6 - 0.01, th - 0.13, -0.15, s * 0.6 + 0.01, th - 0.105, 0.15, W)
    for z in (-0.15, 0.15):
        k.box(-0.58, th - 0.09, z - 0.008, 0.58, th - 0.03, z + 0.008, B, flat=True)
        for s in (-1, 1):
            k.cyl(s * 0.53, th - 0.095, z - 0.008, 0.034, 0.016, W, seg=14, axis='z')
    # the body: outline with the two waists of the 仲尼 form, a top that bulges and a flat bottom
    out = [(-0.625, 0.066), (-0.6, 0.071), (-0.5, 0.077), (-0.36, 0.081), (-0.325, 0.081), (-0.31, 0.074), (-0.24, 0.0735), (-0.225, 0.084), (0.0, 0.092), (0.2, 0.098),
           (0.33, 0.099), (0.36, 0.094), (0.372, 0.082), (0.42, 0.08), (0.432, 0.09), (0.47, 0.095), (0.56, 0.093), (0.615, 0.088), (0.625, 0.082)]
    low, m = th + 0.022, 10
    crown = lambda x: 0.05 + 0.008 * min(1.0, (x + 0.625) / 0.5)              # noqa: E731
    rim = lambda t: 1 - 0.42 * abs(t) ** 2.6                                 # noqa: E731
    row = [[(x, low + 0.012 + (crown(x) - 0.012) * rim(-1 + 2 * j / m), (-1 + 2 * j / m) * hw) for j in range(m + 1)] for x, hw in out]
    pts = [p for r in row for p in r]
    c = m + 1
    faces = [(i * c + j, i * c + j + 1, (i + 1) * c + j + 1, (i + 1) * c + j) for i in range(len(row) - 1) for j in range(m)]
    mesh(k, pts, faces, 'ebony')
    for s, j in ((-1, 0), (1, m)):                                           # sides
        a = [(r[j][0], low, r[j][2] * 0.97) for r in row]
        vs = a + [r[j] for r in row]
        n = len(row)
        fs = [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)]
        mesh(k, vs, [f if s > 0 else f[::-1] for f in fs], 'ebony')
    for r, s in ((row[0], -1), (row[-1], 1)):                                # ends
        vs = [(p[0], p[1], p[2]) for p in r] + [(p[0], low, p[2] * 0.97) for p in r]
        fs = [(j, j + 1, c + j + 1, c + j) for j in range(m)]
        mesh(k, vs, [f if s < 0 else f[::-1] for f in fs], 'ebony')
    bot = [(x, low, -hw * 0.97) for x, hw in out] + [(x, low, hw * 0.97) for x, hw in out]
    n = len(out)
    mesh(k, bot, [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], 'ebony')
    for x, hw in ((-0.2, 0.04), (0.44, 0.05)):                               # its feet and pads
        for z in (-hw, hw):
            k.cyl(x, th, z, 0.013, 0.024, W, seg=10)
    # bridge, nut, the thirteen marks of shell on the far side
    k.box(BR - 0.005, low + 0.045, -0.083, BR + 0.006, TOP - 0.0006, 0.08, W, r=0.002, seg=1)
    k.box(NUT - 0.024, low + 0.03, -0.069, NUT + 0.004, TOP - 0.0006, 0.069, W, r=0.004, seg=1)
    zh = -0.077
    for part in (1 / 8, 1 / 6, 1 / 5, 1 / 4, 1 / 3, 2 / 5, 1 / 2, 3 / 5, 2 / 3, 3 / 4, 4 / 5, 5 / 6, 7 / 8):
        x = BR - (BR - NUT) * part
        hw = next(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]) for a, b in zip(out, out[1:]) if a[0] <= x <= b[0])
        z = max(zh, -hw + 0.008)
        y = low + 0.012 + (crown(x) - 0.012) * rim(z / hw)
        r = 0.0062 if abs(part - 0.5) < 0.01 else 0.0044
        k.lathe([(r, 0.0002), (r, 0.0012), (0, 0.0014)], 'ceramic', x=x, y=y, z=z, seg=12, close=False)
    for i in range(7):
        z = -0.062 + 0.0205 * i
        r = 0.0014 - 0.00011 * i
        # the strings run a little together towards the tail
        z1 = z * 0.86
        k.tube([(BR + 0.05, TOP - 0.012, z), (BR, TOP, z), (NUT, TOP, z1), (NUT - 0.044, TOP - 0.02, z1)], r, 'linen_white', seg=4, cap=False)
        k.ball(BR + 0.055, TOP - 0.012, z, 0.0042, 'silk_red', seg=6)
        k.tube([(BR + 0.03, low, z), (BR + 0.032, low - 0.05 - 0.008 * (i % 3), z + 0.003)], 0.0022, 'silk_red', seg=4)
    k.col(-0.76, 0, -0.19, 0.76, 0.76, 0.16)


@item('qin_stool')
def qin_stool(k, w=0.56, d=0.34, h=0.45):
    """The player's bench: he sits at its front edge (+z), towards the strings."""
    k.box(-w / 2, h - 0.035, -d / 2, w / 2, h, d / 2, W, r=0.008)
    k.box(-w / 2 + 0.03, h, -d / 2 + 0.02, w / 2 - 0.03, h + 0.022, d / 2 - 0.02, 'sage_fabric', r=0.01)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (w / 2 - 0.05), sz * (d / 2 - 0.04)
            k.box(x - 0.018, 0, z - 0.018, x + 0.018, h - 0.03, z + 0.018, W, r=0.004, seg=1)
        k.box(sx * (w / 2 - 0.05) - 0.01, 0.12, -d / 2 + 0.04, sx * (w / 2 - 0.05) + 0.01, 0.14, d / 2 - 0.04, W)
    k.seat('chair', 0, h + 0.02, d / 2 - 0.02, 0, '坐到古琴前')


@item('book_airing', w=1.7)
def book_airing(k, w=1.7, d=0.8, h=0.72):
    """Books laid out in the sun on a bamboo rack, as every summer, so that no worms get into them."""
    rnd = random.Random(9)
    for z in (-d / 2 + 0.04, 0, d / 2 - 0.04):
        k.cyl(-w / 2, h, z, 0.017, w, 'bamboo', seg=8, axis='x')
    for i in range(23):
        x = -w / 2 + 0.05 + i * (w - 0.1) / 22
        k.cyl(x, h + 0.022, -d / 2, 0.0085, d, 'bamboo', seg=6, axis='z')
    for sx in (-1, 1):
        for s in (-1, 1):
            k.tube([(sx * (w / 2 - 0.16), 0, s * (d / 2 - 0.02)), (sx * (w / 2 - 0.16), h + 0.01, -s * (d / 2 - 0.12))], 0.016, 'bamboo', seg=8)
        k.cyl(sx * (w / 2 - 0.16), h * 0.5, -0.09, 0.012, 0.18, 'bamboo', seg=8, axis='z')
    k.cyl(-w / 2 + 0.16, h * 0.5, 0, 0.012, w - 0.32, 'bamboo', seg=8, axis='x')
    y = h + 0.031
    for (cx, cz, a, kind) in ((-0.62, -0.17, 4, 'open'), (-0.6, 0.18, -8, 'open'), (-0.2, -0.16, -5, 'open'), (-0.17, 0.2, 6, 'shut'), (0.2, 0.17, 3, 'open'), (0.21, -0.18, 9, 'shut'), (0.62, -0.15, -6, 'open'), (0.6, 0.19, 5, 'open')):
        with k.push(cx, y, cz, yaw=a):
            if kind == 'shut':
                _books(k, 0, 0, 0, 1, rnd, cased=False)
                continue
            k.box(-0.185, 0, -0.13, 0.185, 0.003, 0.13, 'navy', flat=True)
            for s in (-1, 1):                                                # the two pages curve up towards the fold
                f = [(0.0, 0.006), (0.03, 0.021), (0.09, 0.02), (0.176, 0.008)]
                rows = [[(s * u, v, zz) for zz in (-0.124, 0.124)] for u, v in f]
                k.strip(rows if s > 0 else [r[::-1] for r in rows], 'paper')
                for j in range(6):                                           # columns of writing
                    u = 0.045 + j * 0.021
                    v = 0.0212 - max(0.0, u - 0.09) * 0.139
                    k.box(s * u - 0.0035, v, -0.1, s * u + 0.0035, v + 0.0008, 0.09 - 0.05 * (rnd.random() < 0.3), 'grey_fabric', flat=True)
            k.ball(0.1, 0.024, 0.06, 0.017, 'slate', sy=0.6, seg=8)
    k.col(-w / 2, 0, -d / 2, w / 2, h + 0.04, d / 2)


@item('lotus', seed=2)
def lotus(k, seed=2, n=9, r=0.85, flowers=2):
    """Lotus: leaves on the water and standing above it, with flowers (origin at the water's surface)."""
    rnd = random.Random(seed)
    spots = []
    while len(spots) < n + flowers:
        a, q = rnd.uniform(0, math.tau), math.sqrt(rnd.random()) * r
        p = (math.cos(a) * q, math.sin(a) * q)
        if all(math.dist(p, s) > 0.2 for s in spots) or rnd.random() < 0.02:
            spots.append(p)
    for i, (x, z) in enumerate(spots):
        if i < n:
            up = 0.006 if i % 3 else rnd.uniform(0.16, 0.38)
            R, m = rnd.uniform(0.13, 0.22), 12
            cup_, tilt, ph = (0.0 if i % 3 else 0.05), rnd.uniform(-0.12, 0.12) * (i % 3 == 0), rnd.uniform(0, 6)
            pts = [(x, up, z)] + [(x + math.cos(t) * f * R, up + cup_ * f * f + tilt * f * R * math.cos(t) + (0.012 if i % 3 == 0 else 0.002) * math.sin(t * 5 + ph) * f, z + math.sin(t) * f * R) for f in (0.55, 1.0) for t in (ph + (math.tau - 0.16) * j / m for j in range(m + 1))]
            faces = []
            for j in range(m):
                a, b = 1 + j, 2 + j
                faces += [(0, b, a), (a, b, b + m + 1, a + m + 1)]
            mat = 'leaf' if rnd.random() < 0.6 else 'leaf_dark'
            mesh(k, pts, faces, mat)
            mesh(k, [(px, py - 0.003, pz) for px, py, pz in pts], [f[::-1] for f in faces], mat)
            if i % 3 == 0:
                k.tube([(x, -0.3, z), (x + 0.01, up, z)], 0.006, 'leaf', seg=5)
        else:
            y = rnd.uniform(0.3, 0.46)
            k.tube([(x - 0.02, -0.3, z), (x, y, z)], 0.006, 'leaf', seg=5)
            for ring, (cnt, L, out, m) in enumerate(((5, 0.1, 0.25, 'petal_white'), (7, 0.115, 0.55, 'petal_pink'), (8, 0.11, 0.95, 'petal_pink'))):
                for j in range(cnt):
                    a = math.tau * j / cnt + ring * 0.4
                    c, s = math.cos(a), math.sin(a)
                    bend = [(0.0, 0.0), (0.45, 0.5 - 0.2 * out), (1.0, 1.0 - 0.45 * out)]
                    row = []
                    for (f, g), wd in zip(bend, (0.012, 0.034, 0.003)):
                        d_, e = L * f * out + 0.006, L * g
                        row.append(((x + c * d_ - s * wd, y + e, z + s * d_ + c * wd), (x + c * d_ + s * wd, y + e, z + s * d_ - c * wd)))
                    vs = [p for r2 in row for p in r2]
                    fs = [(0, 1, 3, 2), (2, 3, 5, 4)]
                    mesh(k, vs, fs + [f[::-1] for f in fs], m)
            k.cyl(x, y, z, 0.016, 0.03, 'food_orange', seg=10, r2=0.024)


variant('lotus_b', 'lotus', seed=7, n=7, r=0.65, flowers=1)


@item('sign_study')
def sign_study(k):
    _board(k, 'sign_study', 1.35, 0.434, 0.035)


HANGING.add('sign_study')
