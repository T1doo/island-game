"""「云岫茶舍」, furnishing. Coordinates as in villa_teahill.py; `Room` comes from the restaurant.

`P(name, x, y, z, yaw)`: yaw in degrees, 0 = the item's front faces the court (+z), 90 = the sea (+x), -90 = -x, 180 = north.
"""
import math

from villa_rest_rooms import Room
from villa_teahill import BAYS, BAYZ, C0, COURT, CX, F1, GN, GS, GX, PAV, PS, PX, RS, RX, UB, UC, WN, WS, WX, Y2, ZM, ZN, ZS, h_upper, upp, low, WY, WR


def furnish(v):
    R = Room(v)
    columns(R)
    hall(R)
    roasting(R)
    upstairs(R)
    outside(R)
    staff(R)


def staff(R):
    """Where the tea master works: behind the counter, at the racks in the roasting room, and a stool in the court for the evening."""
    def post(role, x, y, z, yaw, **more):
        R.v.col.extra.setdefault('staff', []).append(dict(role=role, at=[x, y, z], r=round(math.radians(yaw), 4), **more))
    post('master', -4.35, 0.012, -3.1, 0)
    post('rack', -11.62, 0.012, WN + 1.45, 180)
    post('rest', 4.17, -0.47, 8.9, 90, seat=-0.036)


def columns(R):
    P, v = R.P, R.v
    for x in BAYS:
        for z in (ZN, ZS):
            P('tea_post_core', x, 0, z, o=1)
    for z in BAYZ[1:-1]:
        for x in (-CX, CX):
            P('tea_post_core', x, 0, z, o=1) if abs(z - ZM) > 1.6 else None
    for (x, z) in v.gallery:
        P('tea_post', x, 0, z, o=1)
        yaw = (90 if x > 0 else -90) if abs(x) == GX and z not in (GN, GS) else 0 if z > 0 else 180
        P('tea_bracket', x, 2.76, z, yaw, s=0.7, o=1)
    for (x, z) in v.wing:
        P('tea_post_wing', x, 0, z, o=1)
    for (x, z) in v.balcony:
        P('tea_post_up', x, F1, z, o=1)
    for (x, y, z) in v.pavilion:
        P('tea_post_pav', x, y, z, o=1)
    x, y, z = PAV
    P('eave_lantern', x, y + 3.0, z, o=1)
    yb = h_upper(0, PS) - 0.19
    for (x, z) in v.balcony:
        P('tea_bracket', x, yb - 0.36, z, (90 if x > 0 else -90) if abs(x) == PX and z != PS else 0, s=0.75, o=1)
    for x in (-RX, -1.13, 1.13, RX):
        for z in (ZN, RS):
            P('tea_post_room', x, F1, z, o=1)
    for z in (-2.3, -0.4):
        for x in (-RX, RX):
            P('tea_post_room', x, F1, z, o=1)


def hall(R):
    P = R.P
    zt = -1.86
    P('tea_brew_table', 0, 0.012, zt, 0)
    P('host_stool', 0, 0.012, zt - 0.62, 0)
    for x in (-0.55, 0.55):
        P('drum_stool_wood', x, 0.012, zt + 0.66, 180)
    P('drum_stool_wood', 1.26, 0.012, zt, -90)
    P('tea_scroll', 0, 1.98, ZN + 1.775, 0, s=0.86)
    P('tea_couplet_l', -1.12, 1.95, ZN + 1.78, 0, s=0.8)
    P('tea_couplet_r', 1.12, 1.95, ZN + 1.78, 0, s=0.8)
    P('vase_branch', -1.95, 0.012, ZN + 1.72, 0)
    P('incense_stand', 1.98, 0.012, ZN + 1.72, 0)
    P('tea_cabinet', -4.15, 0.012, ZN + 0.16, 0)
    P('hill_counter', -4.15, 0.012, -2.5, 0)
    P('tea_scroll_words', -CX + 0.16, 1.85, -2.95, 90)
    for s in (-1, 1):
        P('hill_table', s * 3.85, 0.012, 2.35, 0)
        P('long_bench', s * 3.85, 0.012, 2.35 - 0.74, 0)
        P('long_bench', s * 3.85, 0.012, 2.35 + 0.74, 180)
        P('long_bench', s * 3.85 - 0.74, 0.012, 2.35, 90)
        P('long_bench', s * 3.85 + 0.74, 0.012, 2.35, -90)
        P('silk_lantern', s * 3.85, C0 - 0.1, 2.35)
        P('silk_lantern', s * 2.3, C0 - 0.1, -0.6)
    P('silk_lantern', -4.15, C0 - 0.1, -2.1)
    P('camellia_tub', 5.6, 0.012, 3.35)
    P('camellia_tub', -5.6, 0.012, 3.35, 120)


def roasting(R):
    P = R.P
    P('tea_stove', -9.78, 0.012, WN + 0.68, 0)
    P('tea_rack', -11.62, 0.012, WN + 0.68, 0)
    P('tea_roll_table', -11.66, 0.012, ZM, 90)
    P('tea_rack', -11.78, 0.012, 1.5, 90)
    P('tea_basket', -7.0, 0.012, WN + 0.5, 30)
    P('tea_basket_b', -7.55, 0.012, WN + 0.55, 100)
    P('tea_basket_dry', -6.95, 0.012, 1.75, 40)
    P('tea_hats', -CX - 0.15, 1.75, 1.72, -90, s=0.8)
    y = WY + low(WR) - 0.24
    P('silk_lantern', -10.85, y, ZM)
    P('silk_lantern', -7.9, y, ZM)


def upstairs(R):
    P, y = R.P, F1
    P('tea_brew_table', 2.75, y, -1.35, 90)                      # the host looks out over the sea
    P('host_stool', 2.13, y, -1.35, 90)
    for z in (-1.9, -0.8):
        P('drum_stool_wood', 3.41, y, z, -90)
    P('cushion_table', -2.6, y, 1.15, 0)
    P('cushion_table', 1.75, y, 1.3, 0)
    P('zither_table', -3.2, y, -1.35, -90)
    P('zither_stool', -2.78, y, -1.35, -90)
    P('incense_stand', -4.15, y, -0.02, 90)
    P('tea_scroll_words', -2.12, y + 1.75, ZN + 0.16, 0)
    P('vase_branch', -4.15, y, ZN + 0.55)
    P('camellia_tub', 4.15, y, ZN + 0.55)
    top = Y2 + upp(UB) - 0.24
    P('silk_lantern_long', 0, top, UC)
    for (x, z) in ((-2.6, 1.15), (1.75, 1.3), (2.75, -1.35), (-3.0, -1.35)):
        P('silk_lantern_low', x, h_upper(x, z) - 0.2, z)


def outside(R):
    P, y = R.P, -0.47
    P('tea_sign', 0, F1 + 2.5, PS + 0.1, 0, s=0.86, o=1)
    for s, n in ((-1, 'tea_couplet_l'), (1, 'tea_couplet_r')):
        P(n, s * 1.24, 1.42, GS + 0.115, 0, o=1)
    for x in (-5.0, -2.5, 2.5, 5.0):
        P('eave_lantern', x, 2.98, GS - 0.5, o=1)
    for z in (-3.2, 2.5):
        P('eave_lantern', GX - 0.5, 2.98, z, o=1)
    for x in (-4.9, 0, 4.9):
        P('eave_lantern', x, 2.98, GN + 0.5, o=1)
    for (x, z) in ((-4.0, PS - 0.45), (4.0, PS - 0.45), (PX - 0.45, -0.4), (-PX + 0.45, -0.4)):
        P('eave_lantern', x, h_upper(x, z) - 0.12, z, o=1)
    for s in (-1, 1):
        P('bamboo_blind', GX, 2.72, -0.3 + s * 2.8, 90, o=1)
    P('lotus_jar', -3.4, y, 7.7, o=1)
    P('stone_lantern', 2.75, y, 7.35, o=1)
    P('stone_lantern', -2.3, y, 11.3, o=1)
    P('tea_banner', 3.6, y, 11.2, o=1)
    P('court_pine', -5.35, y, 9.7, 40, o=1)
    P('stone_table', 4.9, y, 8.9, o=1)
    for i, (dx, dz) in enumerate(((0, -0.86), (0.86, 0), (0, 0.86), (-0.86, 0))):
        P('drum_stool_stone', 4.9 + dx, y, 8.9 + dz, (0, -90, 180, 90)[i], o=1)
    P('tea_trestle', -12.0, y, 4.9, 0, o=1)
    P('tea_trestle', -9.5, y, 5.6, 0, o=1)
