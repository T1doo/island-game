"""「冲浪小屋」 and 「浪花吧」, furnishing. Coordinates as in villa_surf.py; `Room` comes from the restaurant.

`P(name, x, y, z, yaw)`: yaw in degrees, 0 = the item's front faces the sea (+z), 90 = +x, -90 = -x, 180 = the hills.
"""
import math

from villa_rest_rooms import EXTW, WALL, Room
from villa_surf import BX, BZ, C0, C1, F1, F2, RIDGE, XA, XB, ZB, ZF, under


def furnish(v):
    R = Room(v)
    shop(R)
    shaping(R)
    club(R)
    loft(R)
    bar(R)
    deck(R)

    def post(role, x, y, z, yaw):
        v.col.extra.setdefault('staff', []).append(dict(role=role, at=[x, y, z], r=round(math.radians(yaw), 4)))
    post('shopkeeper', 2.9, 0, -3.95, 0)
    post('bartender', BX + 0.6, 0, BZ + 1.45, 0)


def shop(R):
    P = R.P
    P('board_wall', XA + EXTW, 0, -3.7, 90)
    P('board_wall_b', XA + EXTW, 0, -1.25, 90)
    P('counter_low', 2.9, 0, -3.3, 0)
    P('till', 3.6, 0.95, -3.3, 180)
    P('wax_stand', 2.2, 0.95, -3.25)
    P('shop_shelf', 2.35, 0, ZB + EXTW)
    P('shop_shelf_b', 3.95 - 0.25, 0, ZB + EXTW, s=0.86)
    P('display_table', 0.2, 0, 1.0, 90)
    P('clothes_rack', 6.6, 0, 1.0, 0)
    P('clothes_rack', 7.6, 0, 3.0, 90)
    P('wetsuits', 4.6 - WALL, 0, -3.35, -90)
    P('rug_sand', 3.2, 0.002, 1.0, 90)
    P('surfboards', 5.9, 0, ZF - EXTW, 180)
    P('plant_palm', -1.9, 0, 4.1)
    P('plant_snake', 8.5, 0, 0.3)
    P('buoys', XA + EXTW, 2.45, 0.35, 90)
    P('wicker_lamp_small', 2.9, C0 - 0.03, -3.2)
    P('wicker_lamp_small', 0.2, C0 - 0.03, 1.0)
    P('wicker_lamp_small', 6.6, C0 - 0.03, 2.0)
    P('switch', 1.6, 1.2, ZB + EXTW)
    R.spots((-1.0, 3.2), (-1.4, 3.6), C0 - 0.03)


def shaping(R):
    P = R.P
    P('shaping_stand', 6.75, 0.012, -2.0)
    P('shaper_wall', 8.9 - WALL, 0.012, -2.9, -90)
    P('barrel', 5.15, 0.012, -4.7)
    P('pendant_linear', 6.75, C0, -2.0)
    P('downlight', 5.6, C0, -4.2)
    P('speaker', 5.15, 0.87, -4.7, 30)


def club(R):
    P, y = R.P, F1
    # facing the big screen on the restroom wall
    P('tv_small', -1.1, y + 1.55, -2.7 + WALL)
    P('console_wood', -1.1, y, -2.7 + WALL + 0.2)
    P('books_stack', -0.5, y + 0.82, -2.4, 20)
    P('rug_big', -0.4, y + 0.002, 0.7, 90, s=0.8)
    P('sofa3', -0.9, y, 1.95, 180)
    P('coffee_table', -0.9, y, 0.0)
    P('tray_set', -0.9, y + 0.36, 0.0, 25)
    P('egg_chair', 1.35, y, 0.0, -75)
    P('floor_lamp_tripod', 0.95, y, 2.0, 200)
    # long table by the window
    P('outdoor_table', 5.9, y, 1.7)
    for x in (5.3, 6.5):
        P('cafe_chair_oak', x, y, 1.7 - 0.72, 0)
        P('cafe_chair_oak', x, y, 1.7 + 0.72, 180)
    P('vase_table_b', 5.9, y + 0.75, 1.7)
    P('pendant_rattan', 5.4, C1, 1.7)
    P('pendant_rattan', 6.5, C1, 1.7)
    P('kitchen_base', 1.9, y, ZB + EXTW + 0.31)
    P('kitchen_base_s', 3.0, y, ZB + EXTW + 0.31)
    P('kettle_set', 1.7, y + 0.92, ZB + EXTW + 0.3)
    P('fruit_bowl', 2.9, y + 0.92, ZB + EXTW + 0.3)
    P('art_3', XB - EXTW, y + 1.7, 3.0 - 6.0, -90)
    P('plant_fig_small', -1.95, y, 4.1)
    P('buoys', 0.2 + WALL, y + 2.3, -4.6, 90)
    P('plant_paradise', 8.4, y, 4.1)
    P('switch', 0.2 + WALL, y + 1.2, -2.95, 90)
    R.spots((-1.0, 3.4), (3.4,), C1)
    R.spots((3.4, 7.4), (-1.6,), C1)
    # restroom
    P('toilet', -1.9, y + 0.012, ZB + EXTW + 0.35)
    P('vanity_oak', -1.35, y + 0.012, -2.7 - WALL - 0.25, 180)
    P('mirror', -1.35, y + 1.55, -2.7 - WALL, 180)
    P('shower_s', 0.2 - WALL - 0.55, y + 0.012, ZB + EXTW + 0.513)                # salt and sand off, right behind the beach
    P('bath_mat', -0.35, y + 0.014, -3.72)
    P('towel_rail', XA + EXTW, y + 0.95, -3.7, 90)
    P('downlight', -1.1, C1, -4.0)
    # balcony: hammock, two chairs with a table
    P('hammock_net', 0.7, y, 6.55, o=1)
    P('outdoor_chair', 6.0, y, 6.1, 20, o=1)
    P('outdoor_chair', 8.0, y, 6.1, -20, o=1)
    P('side_table_wood', 7.0, y, 6.1, o=1)
    P('lantern', 7.0, y + 0.46, 6.1, o=1)
    P('planter_box', 9.6, y, 7.15, o=1)


def loft(R):
    P, y = R.P, F2
    P('rug_round_sub', 3.6, y + 0.002, 0.4)
    P('floor_bed', -0.6, y, -3.4, 0)
    P('floor_bed', 1.6, y, -3.4, 0)
    P('nightstand_oak', 0.5, y, -4.75)
    P('table_lamp', 0.5, y + 0.5, -4.75)
    P('art_8', 0.5, y + 1.75, -5.2 + EXTW)
    P('pouf', 2.6, y, 0.3)
    P('pouf', 4.4, y, 1.2)
    P('sofa2', 6.6, y, -0.4, -90)
    P('coffee_table_rect', 5.2, y, -0.4, 90)
    P('tray_set', 5.2, y + 0.36, -0.4)
    P('plant_snake', 7.6, y, 2.2)
    P('plant_small_b', -0.3, y, 2.2)
    for z in (-1.0, 1.7):
        P('wicker_lamp', 4.0, RIDGE - 0.35, z)
    P('switch', 1.2, y + 1.2, 3.0 - EXTW, 180)
    # the look-out
    P('telescope', 4.0, y, 4.75, 0)
    P('lounge_chair', 1.7, y, 4.35, 10, o=1)
    P('lounge_chair', 6.4, y, 4.35, -10, o=1)


def bar(R):
    P = R.P
    o = 2.07
    P('tiki_counter', BX, 0, BZ + o)
    P('tiki_counter_s', BX + o, 0, BZ, 90)
    P('tiki_counter_s', BX - o, 0, BZ, -90)
    P('tiki_counter_xs', BX + 1.0, 0, BZ - o, 180)
    P('tiki_shelf', BX, 0, BZ)
    for i, x in enumerate((-1.8, -0.9, 0.0, 0.9, 1.8)):
        P('cane_stool' if i % 2 == 0 else 'cane_stool_coral', BX + x, 0, BZ + o + 0.66, 180)
    for i, z in enumerate((-0.9, 0.0, 0.9)):
        P('cane_stool' if i % 2 == 0 else 'cane_stool_coral', BX + o + 0.66, 0, BZ + z, -90)
        P('cane_stool' if i % 2 else 'cane_stool_coral', BX - o - 0.66, 0, BZ + z, 90)
    R.top(BX - 2.4, BZ + o - 0.33, BX + 2.4, BZ + o + 0.33, 1.08, 'surfbar')
    for s in (-1, 1):
        R.top(BX + s * o - 0.33, BZ - 1.7, BX + s * o + 0.33, BZ + 1.7, 1.08, 'surfbar')
    P('till', BX + 1.9, 1.08, BZ - o, 180)
    P('beer_taps', BX - 1.5, 1.08, BZ + o - 0.12, 180)
    q, t = 4.9, 4.9 * math.tan(math.pi / 8)
    for (x, z) in ((q, t), (q, -t), (-q, t), (-q, -t), (t, q), (-t, q), (t, -q), (-t, -q)):
        P('pole', BX + x, 0, BZ + z)
    for a in range(4):                                             # lamps over the counter, tied to the rafters
        t = math.radians(45 + 90 * a)
        P('wicker_lamp', BX + math.sin(t) * 2.3, 3.0 + (5.9 - 2.3) * 0.72 - 0.25, BZ + math.cos(t) * 2.3)
    P('sign_surfbar', BX, 2.62, BZ + 5.62)
    P('plant_palm_big', -14.9, 0, -3.0)
    P('plant_paradise', -14.9, 0, 7.7)
    P('plant_palm', -4.0, 0, 7.9)
    P('barrel', -13.2, 0, -3.1)
    P('barrel', -5.2, 0, -3.1)


def deck(R):
    P = R.P
    P('board_sign', 3.5, 3.28, ZF + 2.98, s=1.3)
    P('board_stand', 9.0, 0, 6.1)
    P('bench_cushion', -1.0, 0, ZF + 0.5)
    P('planter_box', 5.9 + 1.4, 0, ZF + 0.45)
    for x in (-2.35, 1.9, 6.1, 10.35):
        P('pole', x, 0, 7.46)
    for x, c in ((-0.9, 'parasol_set_teal'), (8.6, 'parasol_set_coral')):
        P(c, x, 0, 9.0)
        for i in range(3):
            a = math.radians(30 + i * 120)
            P('terrace_chair_teal' if x < 0 else 'terrace_chair', x + math.sin(a) * 0.86, 0, 9.0 + math.cos(a) * 0.86, math.degrees(a) + 180)
        R.top(x - 0.55, 8.45, x + 0.55, 9.55, 0.745, 'surfbar', True)
    P('iron_lantern', 1.0, C0, 6.2)
    P('iron_lantern', 5.8, C0, 6.2)
