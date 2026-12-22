"""「篝火木屋」, furnishing. Coordinates as in villa_camp.py; `Room` comes from the restaurant.

`P(name, x, y, z, yaw)`: yaw in degrees, 0 = the item's front faces the bay (+z), 90 = +x, -90 = -x, 180 = the hill.
Under the leaning roofs a piece of height h fits up to |x| = reach(y + h).
"""
import math

from villa_camp import C0, C1, DECK, F1, F2, FIRE, KX0, KX1, KZ0, YARD, ZB, ZF
from villa_rest_rooms import EXTW, WALL, Room


def furnish(v):
    R = Room(v)
    living(R)
    kitchen(R)
    gallery(R)
    loft(R)
    deck(R)
    cookhouse(R)
    fire(R)


def living(R):
    P = R.P
    P('hearth_fire', 0, 0.4, 0.3, 0)
    P('fire_tools', -1.35, 0, 0.75)
    P('log_stack_low', 1.5, 0, 0.35)
    P('rug_big', 0, 0.002, 2.75, 0, s=0.9)
    P('sofa3', -2.75, 0, 2.6, 90)
    P('armchair_leather', 2.7, 0, 1.85, -90)
    P('armchair_leather', 2.7, 0, 3.15, -90)
    P('sheepskin_rug', 0, 0.012, 1.5, 90)
    P('coffee_table', 0, 0, 2.75)
    P('tray_set', 0, 0.36, 2.75, 25)
    for s in (-1, 1):
        P('bookshelf_low', s * 6.5, 0, 2.7, -90 * s)
    P('books_stack', -6.5, 0.82, 2.3, 70)
    P('globe', -6.5, 0.82, 3.1)
    P('table_lamp_brass', 6.5, 0.82, 3.2)
    P('sculpture', 6.5, 0.82, 2.3, -90)
    P('floor_lamp_tripod', -3.2, 0, 0.85, 40)
    P('side_table_wood', 2.75, 0, 2.5)
    P('plant_palm_big', -5.0, 0, 4.2, s=0.9)
    P('plant_fig', 4.9, 0, 4.1, s=0.9)
    P('chandelier_ring', 0, 8.45, 2.4)
    P('switch', 2.72, 1.2, ZF - EXTW, 180)


def kitchen(R):
    P = R.P
    x, z = -6.08, -5.0
    for name, w in (('kitchen_drawers', 0.9), ('kitchen_sink', 1.4), ('kitchen_hob', 1.2), ('kitchen_drawers', 0.9)):
        P(name, x, 0, z + w / 2, 90)
        z += w
    P('kettle_set', x, 0.92, -1.0, 90)
    P('fruit_bowl', x + 0.1, 0.92, -4.6)
    P('kitchen_island', -3.35, 0, -2.3, 90)
    for z in (-3.0, -2.3, -1.6):
        P('bar_stool', -2.5, 0, z, -90)
    P('cup_stack', -3.4, 0.94, -1.5)
    for z in (-2.9, -1.7):
        P('pendant_rattan', -3.35, C0 - 0.2, z)
    P('fridge', -0.75, 0, ZB + EXTW + 0.36)
    P('sideboard_walnut', 0.95, 0, ZB + EXTW + 0.24)
    P('plant_small', 0.5, 0.78, ZB + EXTW + 0.24)
    # long table
    P('rug_dining', 2.3, 0.002, -2.2, s=0.86)
    P('dining_table', 2.3, 0, -2.2)
    P('tableware', 2.3, 0.76, -2.2)
    for x in (1.35, 2.3, 3.25):
        P('dining_chair_leather', x, 0, -2.98, 0)
        P('dining_chair_leather', x, 0, -1.42, 180)
    P('pendant_linear', 2.3, C0 - 0.2, -2.2)
    P('bench_cushion', 6.1, 0, -2.3, -90)
    P('plant_snake', 5.9, 0, -4.4)
    R.spots((-4.4,), (-3.6, -0.9), C0)
    R.spots((4.6,), (-3.9, -0.9), C0)


def gallery(R):
    P, y = R.P, F1
    # bed under the roof window
    P('rug_bed', -2.1, y + 0.002, -1.4, 90)
    P('bed_queen', -3.35, y, -1.3, 90)
    P('lantern', -4.4, y, -2.3)
    P('armchair_white', -0.3, y, -1.05, -15)
    P('side_table_wood', -1.05, y, -0.75)
    P('books_stack', -1.05, y + 0.46, -0.75, 15)
    P('sheepskin_rug', -0.35, y + 0.006, -0.5, 0)
    P('bed_bench', -0.35, y, -3.05)
    P('plant_fig_small', 1.1, y, -0.75)
    P('bookshelf_low', 2.6, y, -3.2 - WALL - 0.18, 180)
    P('table_lamp', 3.2, y + 0.82, -3.45)
    P('globe', 2.1, y + 0.82, -3.45)
    P('plant_snake', -3.6, y, -5.4)
    P('art_3', 2.65, y + 1.75, -3.2 - WALL, 180)
    P('downlight_soft', -1.5, C1, -1.6)
    P('downlight_soft', 0.4, C1, -2.6)
    P('downlight_soft', -2.4, C1, -5.2)
    P('switch', 1.5 - WALL, y + 1.2, -2.35, -90)
    # bathroom
    P('shower_sw', 2.15, y + 0.012, -2.6, 0)
    P('vanity_oak', 2.35, y + 0.012, -0.3 - WALL - 0.25, 180)
    P('mirror', 2.35, y + 1.5, -0.3 - WALL, 180)
    P('toilet', 3.4, y + 0.012, -0.3 - WALL - 0.3, 180)                          # against the upright wall, not under the slope
    P('bathtub', 3.92, y + 0.012, -2.27, 0, s=0.92)                              # under the roof window
    P('towel_roll_basket', 4.25, y + 0.012, -0.72)
    P('bath_mat', 3.1, y + 0.014, -2.05, 90)
    P('downlight', 2.4, C1, -1.5)


def loft(R):
    P, y = R.P, F2
    for s in (-1, 1):
        P('floor_bed', s * 1.75, y, -1.6, 0)
    P('rug_round_sub', 0, y + 0.002, -1.9, 90, s=0.75)
    P('lantern', 0.0, y, -0.55)
    P('pouf', -1.9, y, -3.0)
    P('telescope', 0.0, y, -5.0, 180)
    P('books_stack', 1.35, y, -5.45, 20)
    P('plant_small_b', 1.75, y, -5.5)
    P('wicker_lamp_small', 0, 10.95, -2.2)
    P('wicker_lamp_small', 0, 10.95, -5.1)


def deck(R):
    P = R.P
    P('sign_camp', 0, 3.75, 7.32, s=1.1)
    P('hammock_net', -5.6, 0, 7.35, o=1)
    P('gomoku_table', 5.05, 0, 6.75, o=1)
    P('planter_box', -3.7, 0, ZF + 0.42, o=1)
    P('planter_box', 3.7, 0, ZF + 0.42, o=1)
    for s in (-1, 1):
        P('lantern_big', s * 2.13, 0.03, DECK + 0.48, o=1)
    P('barrel', -7.4, 0, 5.7, o=1)


def cookhouse(R):
    P = R.P
    z = KZ0 + 0.3
    P('clay_oven', KX0 + 1.45, 0, z + 0.72, 0)
    P('kitchen_sink', KX0 + 3.1, 0, z + 0.36, 0)
    P('kitchen_base', KX0 + 4.4, 0, z + 0.36, 0)
    P('fruit_bowl', KX0 + 4.6, 0.92, z + 0.34)
    P('kettle_set', KX0 + 3.95, 0.92, z + 0.34)
    x, zt = (KX0 + KX1) / 2, 4.1
    for s in (-0.5, 0.5):
        P('outdoor_table', x, 0, zt + s * 2.2, 90)
    for q in (-1.45, 0.0, 1.45):
        for s in (-1, 1):
            P('bench', x + s * 0.78, 0, zt + q, -90 * s)
    P('vase_table_b', x, 0.75, zt)
    P('lantern', x, 0.75, zt + 1.3)
    for q in (-1.2, 1.2):
        P('wicker_lamp', x, 3.9, zt + q)
    P('log_stack_low', KX1 - 0.95, 0, 1.0, -90)
    P('barrel', KX0 + 0.75, 0, 1.6)


def fire(R):
    """Benches round the fire, open towards the house (angles from +z)."""
    for a in (-66, -22, 22, 97):
        t = math.radians(a)
        R.P('split_log_bench', FIRE[0] + math.sin(t) * 3.75, YARD + 0.02, FIRE[1] + math.cos(t) * 3.75, a + 180, o=1)
