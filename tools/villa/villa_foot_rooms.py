"""Furniture, lamps and dressing of the football hall (see villa_foot.py for the plan)."""
import math

import foot_items  # noqa: F401  (registers the hall's own kit items)
from villa_foot import ARCHES, BX, C0, F1, GZ, PX, PN, PS, RISER, TIERS, TREAD, X0, X1, ZB, ZN, ZS, curve


def furnish(v):
    P = v.put
    hall(v, P)
    seats(P)
    lobby(P)
    changing(P)
    galleries(P)
    outside(P)


def hall(v, P):
    P('foot_goal', PX, 0.02, GZ, -90)
    P('foot_goal', -PX, 0.02, GZ, 90)
    P('foot_scoreboard', X0 + 0.155, 5.45, GZ, 90)
    P('foot_scoreboard', X1 - 0.155, 5.45, GZ, -90)
    for x in (-13.6, -8.25, -2.75, 2.75, 8.25, 13.6):
        P('foot_light', x, curve(-0.6) - 0.03, -0.6)
        P('foot_light_b', x, curve(6.8) - 0.03, 6.8)
    for x in (-5.0, 0.0, 5.0):
        P('foot_light_c', x, curve(-9.6) - 0.03, -9.6)
    P('foot_ballrack', -13.2, 0, PN - 0.9, 0)
    P('foot_ballrack', 13.2, 0, PN - 0.9, 0)
    P('foot_cones', -12.1, 0, PN - 0.95)
    P('foot_crest', X0 + 0.155, 2.75, -5.4, 90)
    # colour along the galleries and between the arches over the stand
    for (a, b) in zip(ARCHES, ARCHES[1:]):
        P('foot_bunting', (a + b) / 2, 5.9, ZN + 0.75, 0, (b - a - 0.3) / 4.0)


def seats(P):
    n, step = 26, 0.52
    for i in range(1, TIERS):
        z = ZB - TREAD * i + 0.36
        for j in range(n):
            x = (j - (n - 1) / 2) * step
            # a wave of cream and coral rolling through the teal
            crest = 3.4 + 1.7 * math.sin(j * 0.52)
            m = '_cream' if abs(i - crest) < 0.55 else '_coral' if -1.6 < i - crest < 0 else ''
            P('foot_seat' + m, x, RISER * i, z, 0)


def lobby(P):
    n, s, w, e = ZN + 0.15, ZB - 0.085, BX + 0.085, X1 - 0.15
    P('foot_reception', 11.6, 0.012, -11.35, 0)
    P('office_chair', 11.0, 0.012, -12.2, 10)
    P('foot_mural', w, 1.72, -10.75, 90)
    P('foot_trophies', w, 0.012, -7.75, 90)
    P('foot_vending', 15.75, 0.012, n + 0.42, 0)
    P('bench_cushion', 13.6, 0.012, s - 0.32, 180)
    P('plant_fig', 15.9, 0.012, s - 0.45)
    P('plant_fig_small', 14.75, 0.012, n + 0.4)
    for x in (10.2, 13.0, 15.4):
        for z in (-11.2, -8.3):
            P('downlight', x, C0, z)
    P('switch', e, 1.25, -7.6, -90)


def changing(P):
    n, s, w, e = ZN + 0.15, ZB - 0.085, X0 + 0.15, -BX - 0.085
    y = 0.012
    for i, m in enumerate(('', '_b', '_c')):
        P('foot_lockers' + m, (-15.2, -13.15, -11.3)[i], y, n, 0)
    P('foot_bench', -14.0, y, -10.5, 0)
    P('foot_bench', -11.2, y, -10.5, 180)
    P('foot_boots', -14.6, y, -10.1, 8)
    P('foot_boots', -10.9, y, -10.95, 190)
    P('foot_rail', w, 1.72, -9.6, 90)
    for i, m in enumerate(('', '_9', '_10', '_1', '_8', '_3')):
        P('foot_jersey' + m, w + 0.045, 1.71, -9.6 + 1.55 - i * 0.62, 90)
    P('foot_tactics', e, 1.55, -10.6, -90)
    P('vanity_double', -12.7, y, s - 0.25, 180)
    P('mirror_wide', -12.7, 1.62, s, 180)
    P('laundry_basket', -11.2, y, s - 0.35)
    P('shower', w + 0.763, y, s - 0.563, 180)
    P('bath_mat', w + 1.85, y + 0.002, s - 0.95, 90)
    P('plant_snake', -8.55, y, n + 0.45)
    for x in (-14.4, -11.8, -9.3):
        for z in (-11.4, -8.4):
            P('downlight', x, C0, z)
    P('foot_rules', e, 1.6, -8.45, -90)
    P('switch', e, 1.25, -7.1, -90)


def galleries(P):
    y = F1
    # east: lounge and bar over the lobby
    P('rug_big', 12.6, y, -9.6)
    P('sofa3_grey', 12.6, y, -10.75, 0)
    P('coffee_table_rect', 12.6, y, -9.45)
    P('armchair', 10.35, y, -9.5, 90)
    P('armchair', 14.85, y, -9.5, -90)
    P('fruit_bowl', 12.3, y + 0.42, -9.45)
    P('sideboard_walnut', 13.6, y, ZN + 0.16, 0)
    P('bottles', 13.2, y + 0.8, ZN + 0.4)
    P('kettle_set', 14.0, y + 0.8, ZN + 0.4)
    P('plant_paradise', 15.65, y, ZN + 0.85)
    P('plant_fig', 9.0, y, ZN + 0.95)
    P('floor_lamp_tripod', 15.5, y, -10.8)
    # west: table football
    P('rug_sand', -12.3, y, -10.0)
    P('foot_foosball', -12.3, y, -10.0, 0)
    P('pouf', -15.3, y, -9.4)
    P('pouf', -15.5, y, -10.4, 30)
    P('bookshelf_low', -13.7, y, ZN + 0.16, 0)
    P('speaker', -9.2, y, ZN + 0.5)
    P('plant_paradise', -15.7, y, ZN + 0.75)
    P('floor_lamp', -9.6, y, -10.2)
    for x in (10.6, 13.9, -10.6, -13.9):
        P('foot_ledge', x, y, ZB - 0.32, 0)
        for d in (-0.75, 0, 0.75):
            P('bar_stool', x + d, y, ZB - 0.82, 0)


def outside(P):
    P('foot_statue', X1 + 1.0, 0, -7.05, 90, o=1)
    P('plant_fig', X1 + 0.75, 0, -12.0, 0, o=1)
    for z in (-11.75, -7.85):
        P('sconce', X1 + 0.155, 2.1, z, 90, o=1)
    for x in (-15.6, -13.9, 13.9, 15.6):
        P('planter_box', x, 0, 16.1, 0, o=1)
    P('foot_crest_big', X1 + 0.155, 5.3, -0.4, 90, o=1)
    for x in (-14.0, 14.0):
        P('foot_flag', x, 0, 14.9, 0, o=1)
    for x in (-3.0, 3.0):
        P('bench', x, 0, 13.1, 0, 1.2, o=1)
    P('foot_ballrack', 0.0, 0, 12.95, 0, o=1)
