"""「林风阁」, furnishing. Coordinates as in villa_grove.py; `Room` comes from the restaurant.

`P(name, x, y, z, yaw)`: yaw in degrees, 0 = the item's front faces the lawn (+z), 90 = +x, -90 = -x, 180 = the forest.
"""
import math

from villa_grove import A, B, C0, F1, PERG, TER, TOPP, TOPR, TOPY
from villa_rest_rooms import Room


def furnish(v):
    R = Room(v)
    cookhouse(R)
    tables(R)
    upstairs(R)
    garden(R)


def cookhouse(R):
    P = R.P
    z = -A + 0.42
    P('clay_oven', -2.3, 0, -A + 0.72, 0)
    P('kitchen_sink', -0.72, 0, z, 0)
    P('bbq', 1.25, 0, z, 0)
    P('kitchen_base', 3.1, 0, z, 0)
    P('fruit_bowl', 2.95, 0.92, z)
    P('kettle_set', -0.25, 0.92, z)
    P('barrel', 4.1, 0, z)
    P('log_stack_low', -3.55, 0, -A + 0.4, 0)


def tables(R):
    P = R.P
    for zt in (-0.9, 2.2):
        for x in (-0.35, 1.85):
            P('outdoor_table', x, 0, zt)
            for s in (-1, 1):
                P('bench', x, 0, zt + s * 0.8, 0 if s < 0 else 180)
        P('vase_table_b' if zt > 0 else 'plant_small_b', 0.75, 0.75, zt)
        P('lantern', -0.7, 0.75, zt)
        for x in (-0.35, 1.85):
            P('wicker_lamp', x, C0 - 0.05, zt)
    P('plant_bamboo', 4.15, 0, 4.0)
    P('plant_bamboo', 4.15, 0, 0.7)


def upstairs(R):
    P, y = R.P, F1
    for (x, z, kind) in ((-1.35, -2.1, 'xiangqi_table'), (1.75, -2.1, 'chess_table'), (-1.35, 2.1, 'gomoku_table'), (1.75, 2.1, 'xiangqi_table')):
        P(kind, x, y, z, 0)
        P('wicker_lamp', x, TOPY + 0.75, z)
    P('side_table_wood', 3.2, y, 0.0)
    P('tea_set', 3.2, y + 0.46, 0.0, -90)
    # who keeps the tea house: between the boards, her back to the tea table
    R.v.col.extra.setdefault('staff', []).append(dict(role='tea', at=[2.35, y, 0.0], r=round(math.radians(-90), 4)))
    P('plant_fig_small', 3.55, y, -3.6)
    P('plant_snake', 3.55, y, 3.6)
    P('chandelier_ring', -0.21, TOPY + 2.35, 0.0)


def garden(R):
    P = R.P
    P('sign_grove', 0, 2.63, A + 0.09, o=1)
    for s in (-1, 1):                                                            # a couplet on the two posts beside the steps
        P('couplet_right' if s > 0 else 'couplet_left', s * A / 3, 0.72, A + 0.112, o=1)
    for (x, z) in ((TER - 0.75, TER - 0.32), (TER - 0.75, -TER + 0.32), (-TER + 0.75, TER - 0.32), (-TER + 0.75, -TER + 0.32)):
        P('planter_stone', x - math.copysign(0.3, x), 0, z, 0, o=1)
    for s in (-1, 1):
        P('lantern_big', s * 2.35, 0.44, TER + 0.36, o=1)
        P('lantern_big', -TER - 0.36, 0.44, s * 1.85, o=1)
        P('bougainvillea' if s < 0 else 'bougainvillea_white', s * 1.98, -0.45 - 0.44, PERG[0] + 1.15, 90 * s, o=1)
        P('bougainvillea' if s > 0 else 'bougainvillea_white', s * 1.98, -0.45 - 0.44, PERG[0] + 5.75, 90 * s, o=1)
    for i in range(4):
        P('bougainvillea_top' if i % 2 == 0 else 'bougainvillea_top_white', 0.0, -0.45 + 3.1, PERG[0] + 1.0 + i * 2.3, 0 if i % 2 else 180, o=1)
    for z in (PERG[0] + 2.4, PERG[0] + 4.8):
        P('iron_lantern', 0, -0.45 + 2.8, z, o=1)
    for s in (-1, 1):
        P('stone_bench', s * 1.3, -0.42, PERG[0] + 3.45, -90 * s, o=1)
