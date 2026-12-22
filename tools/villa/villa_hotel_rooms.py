"""「长浪滩酒店」, furnishing. Coordinates as in villa_hotel.py; `Room` and its helpers come from the restaurant.

`P(name, x, y, z, yaw)`: yaw in degrees, 0 = the item's front faces south (+z), 90 = east, -90 = west, 180 = north.
Guest rooms are written once, for the east wing, and mirrored to the west.
"""
import math

from villa_hotel import A1, C0, C1, C2, C3, CX0, F0, F1, F2, F3, RF, ZB, ZR
from villa_rest_rooms import EXTW, WALL, Room

N = ZB + EXTW          # face of the wings' back wall
STYLES = (             # bed, chair, wardrobe, lamp, art, pendant, suitcase
    ('bed_queen_coral', 'armchair', 'wardrobe_small', 'table_lamp_brass', 'art_3', 'pendant_rattan', 'suitcase'),
    ('bed_queen', 'armchair_white', 'wardrobe_small', 'table_lamp', 'art_7', 'pendant_rattan', 'suitcase_teal'),
    ('bed_queen', 'armchair_leather', 'wardrobe_small', 'table_lamp_black', 'art_1', 'pendant_dome', 'suitcase'),
    ('bed_queen_coral', 'armchair_white', 'wardrobe_small', 'table_lamp_brass', 'art_4_tall', 'pendant_dome', 'suitcase_teal'),
)


def furnish(v):
    R = Room(v)
    lobby(R)
    breakfast(R)
    shop(R)
    terrace(R, v)
    back(R)
    n = 0
    for (y, c) in ((F1, C1), (F2, C2)):
        for sx in (-1, 1):
            for r in (0, 1):
                guest_room(R, sx, 6.0 + 6.0 * r, y, c, STYLES[(n + r) % 4], gable=r == 1, twin=(y == F2 and r == 1 and sx == 1))
            n += 1
        corridor(R, y, c)
    for sx in (-1, 1):
        suite(R, sx, F3, C3)
    corridor(R, F3, C3, suites=True)
    gallery(R)
    games(R)
    sky_lounge(R)
    roof(R, v)
    staff(R)


def staff(R):
    """Where people who work here stand, and the round a waiter can walk (see villa_rest_rooms.staff)."""
    def post(role, x, y, z, yaw, path=None):
        d = dict(role=role, at=[x, y, z], r=round(math.radians(yaw), 4))
        if path:
            d['path'] = [list(p) for p in path]
        R.v.col.extra.setdefault('staff', []).append(d)
    post('receptionist', 5.2, 0, -1.65, 0)
    post('bartender', -9.0, 0, -1.55, 0)
    post('cook', -15.4, 0, -1.2, 0)
    post('shopkeeper', 17.25, 0, 3.0, -90)
    post('bartender', 11.0, RF, 0.45, 0)
    post('waiter', -7.0, 0, 1.6, -90, ((-7.0, 1.6), (-8.3, 2.0), (-11.8, 2.0), (-11.8, 4.95), (-14.6, 4.95), (-14.6, 6.9), (-14.6, 4.95), (-9.4, 5.05), (-9.4, 6.9), (-9.4, 5.05), (-8.3, 4.95), (-8.3, 2.0), (-7.0, 1.6)))


# ====================================================================== guest rooms
def guest_room(R, sx, x0, y, c, style, gable=False, twin=False):
    bed, chair, robe, lamp, art, pendant, case = style

    def Q(name, u, z, yaw=0.0, up=0.0, **kw):
        R.P(name, round(sx * (x0 + u), 3), y + up, z, sx * yaw, **kw)
    far = 5.85 if gable else 5.92                    # face of the wall on the far side
    Q('rug_bed', 2.2, 4.75, 90, 0.002)
    if twin:
        for z in (3.85, 5.65):
            Q('bed_single', 1.23, z, 90)
        Q('nightstand_oak', 0.38, 4.75, 90)
        Q(lamp, 0.38, 4.75, 0, 0.5)
    else:
        Q(bed, 1.23, 4.75, 90)
        for z in (3.55, 5.95):
            Q('nightstand', 0.38, z, 90)
            Q(lamp, 0.38, z, 0, 0.5)
    Q(art, 0.085, 4.75, 90, 2.1)
    Q('console_wood', far - 0.2, 4.45, -90)
    Q('tv_small', far - 0.005, 4.45, -90, 1.6)
    Q('vase_table', far - 0.2, 5.2, 0, 0.82)
    Q('minibar', far - 0.27, 6.45, -90)
    Q('desk_plain', 4.1, 2.38 + 0.34, 0)
    Q('desk_chair_simple', 4.1, 3.35, 180)
    Q('desk_lamp', 3.55, 2.62, -20, 0.76)
    Q('books_stack', 4.55, 2.66, 15, 0.76)
    Q('mirror_hall', 4.1, 2.385, 0, 1.65)
    Q(chair, 4.8, 7.25, -145)
    Q('side_table_wood', 5.5, 7.45)
    Q(robe, 0.4, 1.72, 90)
    Q(case, 0.32, 2.72, 90)
    Q('curtain_low', 0.62, 7.82, 180)
    Q('curtain_low', 5.4, 7.82, 180)
    R.P(pendant, sx * (x0 + 3.0), c, 4.75)
    R.P('downlight_soft', sx * (x0 + 1.2), c, 0.6)
    R.P('downlight_soft', sx * (x0 + 3.9), c, 3.0)
    Q('switch', 1.95, ZR + WALL, 0, 1.2)
    # bathroom
    Q('shower' if sx > 0 else 'shower_w', far - 0.76, ZR + 0.08 + 0.55, 0)
    Q('toilet', 3.4, ZR + 0.08 + 0.38, 0)
    Q('vanity_oak', 3.9, 2.22 - 0.25, 180)
    Q('mirror', 3.9, 2.215, 180, 1.55)
    Q('plant_small', 3.45, 2.02, 0, 0.84)
    Q('towel_rail', far, 1.35, -90, 0.95)
    Q('robes', 2.3 + WALL, 1.72, 90, 1.72)
    Q('bath_mat', far - 0.85, 0.95, 0, 0.002)
    R.P('downlight', sx * (x0 + 4.2), c, 0.9)
    # its balcony
    Q('hanging_chair', 0.95, 9.3, 28, o=1)                               # the sliding doors open at u 1.6 .. 4.4: keep that free
    Q('sun_lounger_plain' if twin else 'sun_lounger', 4.95, 9.2, 0, o=1)
    Q('side_table_wood', 5.6, 9.85, o=1)
    Q('towel_stack', 5.6, 9.85, 20, 0.46, o=1)


def suite(R, sx, y, c):
    x0 = 6.0

    def Q(name, u, z, yaw=0.0, up=0.0, **kw):
        R.P(name, round(sx * (x0 + u), 3), y + up, z, sx * yaw, **kw)
    # living room, looking at the wall with the television
    Q('rug_big', 4.4, 1.7, 0, 0.002)
    Q('media_console', 4.4, ZR + 0.32)
    Q('tv', 4.4, ZR + WALL, 0, 1.65)
    Q('sofa3', 4.4, 3.35, 180)
    Q('coffee_table', 4.4, 1.65)
    Q('tray_set', 4.4, 1.65, 25, 0.36)
    Q('armchair_leather', 2.55, 1.65, 90)
    Q('floor_lamp_tripod', 6.4, 3.4, -140)
    Q('wardrobe_walnut', 0.4, 2.0, 90)
    Q('suitcase', 0.34, 3.25, 90)
    Q('suitcase_teal', 0.34, 3.75, 90)
    # table by the window, writing desk
    Q('round_table', 3.2, 6.3)
    for (u, yaw) in ((2.3, 90), (4.1, -90)):
        Q('rest_chair_cream', u, 6.3, yaw)
    Q('vase_table', 3.2, 6.3, 0, 0.74)
    R.top(sx * (x0 + 3.2) - 0.55, 5.75, sx * (x0 + 3.2) + 0.55, 6.85, y + 0.74, 'hotel', True)
    Q('desk', 0.47, 5.2, 90)
    Q('desk_chair_simple', 1.15, 5.2, -90)
    Q('desk_lamp', 0.4, 4.6, 60, 0.76)
    Q('laptop', 0.5, 5.3, 90, 0.76)
    Q('art_1_big', 0.085, 5.2, 90, 2.0)
    Q('minibar', 0.35, 6.75, 90)
    # the bed faces the sea
    Q('rug_bed_big', 9.9, 4.9, 0, 0.002)
    Q('canopy_bed', 9.9, 4.3)
    for u in (8.42, 11.38):
        Q('nightstand', u, 3.32)
        Q('table_lamp_brass', u, 3.32, 0, 0.5)
    Q('bed_bench', 9.9, 5.9)
    Q('chaise', 7.35, 6.6, 0)
    Q('plant_palm', 11.35, 7.3)
    Q('curtain_low', 0.65, 7.82, 180)
    Q('curtain_low', 11.3, 7.82, 180)
    for (n, u, z) in (('pendant_cluster_small', 4.4, 1.65), ('pendant_dome', 3.2, 6.3), ('downlight_soft', 1.2, 0.4), ('downlight_soft', 9.9, 6.6), ('downlight_soft', 7.0, 5.0)):
        R.P(n, sx * (x0 + u), c, z)
    Q('switch', 1.95, ZR + WALL, 0, 1.2)
    # bathroom with a tub
    Q('bathtub', 10.55, ZR + 0.08 + 0.72, 90)
    Q('side_table_wood', 9.25, -0.35)
    Q('towel_stack', 9.25, -0.35, 0, 0.46)
    Q('vanity_double', 10.3, 2.92 - 0.25, 180)
    Q('mirror_wide', 10.3, 2.915, 180, 1.6)
    Q('toilet', 8.4, 2.92 - 0.38, 180)
    Q('robes', 7.8 + WALL, 1.75, 90, 1.72)
    Q('bath_mat', 10.5, 0.95, 0, 0.002)
    Q('towel_rail', 11.85, 1.95, -90, 0.95)
    Q('plant_fig_small', 11.4, 1.35)
    R.P('downlight', sx * (x0 + 9.2), c, 1.2)
    R.P('downlight_soft', sx * (x0 + 10.9), c, 1.2)
    # balcony
    Q('hanging_chair', 1.0, 9.25, 24, o=1)
    Q('sofa_outdoor', 3.45, 8.72, 0, o=1)
    Q('sun_lounger', 8.6, 9.2, 0, o=1)
    Q('side_table_wood', 9.4, 9.6, o=1)
    Q('sun_lounger', 10.2, 9.2, 0, o=1)
    Q('lantern_big', 11.6, 9.8, o=1)


def corridor(R, y, c, suites=False):
    """The passage behind the rooms: runners, wall lamps and a numbered plate by every door."""
    P = R.P
    for sx in (-1, 1):
        for u in ((8.4, 11.6, 14.8) if suites else (8.6, 11.4, 14.9)):
            P('rug_runner', sx * u, y + 0.014, -1.55, 90)
            P('downlight_soft', sx * u, c, -1.55)
        for u in ((8.0,) if suites else (8.0, 14.0)):
            P('room_sign', sx * u, y + 1.55, ZR - WALL, 180)
        P('console_table', sx * 17.62, y, -1.55, -90 * sx)
        P('vase_branches', sx * 17.62, y + 0.82, -1.55)
        P('art_2' if y != F2 else 'art_6', sx * (12.6 if suites else 10.6), y + 1.75, ZR - WALL, 180)


# ====================================================================== ground floor
def lobby(R):
    P = R.P
    P('reception_desk', 5.2, 0, -0.55)
    P('wave_relief', 5.2, 2.35, N)
    P('key_wall', 8.5, 1.65, N)
    P('desk_bell', 3.9, 1.08, -0.4)
    P('till', 6.4, 1.08, -0.55, 180)
    P('vase_table', 5.2, 1.08, -0.45)
    P('office_chair', 6.4, 0, -1.5, 0)
    for x in (3.8, 5.2, 6.6):
        P('pendant_dome', x, C0, -0.5)
    P('luggage_cart', -3.4, 0, -1.75, 90)
    P('suitcase', -2.45, 0, -2.1)
    P('sideboard_walnut', -5.0, 0, N + 0.25)
    P('table_lamp_brass', -5.45, 0.8, N + 0.25)
    P('art_4', -4.4, 2.0, N)
    # under the hall
    P('lobby_sofa', 0, 0, 4.2)
    P('rug_big', 0, 0.014, 4.2)
    P('shell_chandelier', 0, C1, 4.4)
    for sx in (-1, 1):
        P('plant_palm_big', sx * 4.0, 0, 7.1)
    P('sofa2', -5.35, 0, 5.4, 90)
    P('coffee_table', -3.95, 0, 5.4)
    P('books_stack', -3.95, 0.36, 5.4, 20)
    P('armchair', -3.9, 0, 3.9, 0)
    # lounge by the glass doors to the pool
    P('sofa3', 8.6, 0, 1.2, 0)
    P('coffee_table_rect', 8.6, 0, 2.65)
    P('armchair_leather', 7.0, 0, 2.65, 90)
    P('armchair_leather', 10.2, 0, 2.65, -90)
    P('armchair_white', 8.6, 0, 4.05, 180)
    P('rug_grey', 8.6, 0.014, 2.6)
    P('tray_set', 8.6, 0.36, 2.65, 15)
    P('bookshelf', 12 - WALL - 0.17, 0, 0.7, -90)
    P('surfboards', 12 - WALL, 0, 6.4, -90)
    P('pendant_cluster_small', 8.6, C0, 2.6)
    P('floor_lamp', 6.6, 0, 1.25, 30)
    P('plant_paradise', 11.4, 0, -2.0)
    P('plant_fig', 2.55, 0, -2.1)
    R.spots((-3.6, 0.0, 3.6), (0.3,), C0)
    R.spots((7.4, 10.4), (6.6, -1.6), C0, 'downlight_soft')
    P('switch', 2.3, 1.2, N)


def breakfast(R):
    P = R.P
    P('bar_back_long', -9.0, 0, N)
    P('bar_counter_long', -9.0, 0, -0.75)
    R.bar(-11.5, -6.5, -0.75, stools=6)
    P('beer_taps', -9.9, 1.1, -0.85, 180)
    P('till', -7.1, 1.1, -0.85, 180)
    P('cup_stack', -11.0, 1.1, -0.85, 180)
    P('menu_bar', -6 - WALL, 1.9, -1.45, -90)
    for x in (-10.9, -9.0, -7.1):
        P('pendant_rattan', x, C0 - 0.0, -0.6)
    P('buffet', -15.3, 0, 1.12)
    for x in (-16.3, -14.3):
        P('pendant_dome', x, C0 - 0.03, 1.2)
    for x in (-16.3, -13.3, -10.3):
        R.four(x, 3.7, table='table4_oak', chair='rest_chair_tan', setting='setting4', menu='hotel')
        P('pendant_linear', x, C0 - 0.03, 3.7)
    for x in (-17.1, -12.0, -6.9):
        R.two(x, 6.5, along='z', table='table2_marble', chair='rest_chair_cream', setting='setting2_cafe', menu='hotel')
        P('pendant_dome', x, C0 - 0.03, 6.5)
    P('plant_palm', -6.65, 0, 3.7)
    P('plant_fig_small', -12.55, 0, 0.25)
    R.spots((-15.0, -9.0), (5.4,), C0 - 0.03, 'downlight_soft')
    P('switch', -6 - WALL, 1.2, -0.75, -90)
    # kitchen behind the pass
    P('range_pro', -15.0, 0, N + 0.4)
    P('hood_pro', -15.0, C0, N)
    P('kitchen_sink', -13.75, 0, N + 0.33)
    P('fridge', -17.45, 0, -1.9, 90)
    P('kitchen_base_long', -15.5, 0, 0.18, 180)
    R.spots((-16.2, -14.2), (-0.8,), C0)


def shop(R):
    P = R.P
    for (n, x) in (('shop_shelf', 13.0), ('shop_shelf_b', 14.7)):
        P(n, x, 0, 1.0 + WALL)
    P('counter_low', 16.55, 0, 3.1, -90)
    P('till', 16.5, 0.95, 2.6, 90)
    P('shop_shelf_c', 18 - EXTW, 0, 4.3, -90)
    P('display_table', 14.3, 0, 3.9, 90)
    P('display_table', 14.6, 0, 6.3)
    P('clothes_rack', 12.6, 0, 6.3, 90)
    P('clothes_rack', 16.9, 0, 6.9, -20)
    P('sign_shop', 12 - WALL, 3.35, 3.7, -90)
    for (x, z) in ((14.3, 3.9), (14.6, 6.3), (16.6, 3.1)):
        P('pendant_dome', x, C0 - 0.03, z)
    P('switch', 12 + WALL, 1.2, 1.75, 90)
    # office
    P('desk', 16.6, 0, -0.1, 180)
    P('office_chair', 16.6, 0, -0.85, 0)
    P('laptop', 16.6, 0.76, -0.1, 180)
    P('bookshelf_low', 13.4, 0, 0.72, 180)
    P('bookshelf_oak', 17.6, 0, -1.6, -90)
    P('downlight', 15.0, C0, -0.9)


# ====================================================================== lounges on the upper floors
def gallery(R):
    P = R.P
    y = F1
    P('sofa2', -4.0, y, 0.0, 180)
    P('sofa2', 4.0, y, 0.0, 180)
    P('sideboard', -4.3, y, N + 0.24)
    P('table_lamp_brass', -5.0, y + 0.805, N + 0.24)
    P('books_stack', -3.8, y + 0.805, N + 0.24)
    P('sideboard', 4.3, y, N + 0.24)
    P('vase_branches', 4.9, y + 0.805, N + 0.24)
    P('plant_palm', -5.45, y, 7.2)
    P('plant_palm', 5.45, y, 7.2)
    P('plant_fig_small', 5.6, y, 2.2)
    P('plant_fig_small', -5.6, y, 2.2)
    R.spots((-4.0, 0.0, 4.0), (0.6,), C1)


def games(R):
    P = R.P
    y = F2
    P('billiard_table', 1.0, y, 2.7)
    P('pendant_linear', 1.0, C2, 2.7)
    P('rug_big', 1.0, y + 0.002, 2.7)
    P('sofa3_grey', 5.4, y, 4.9, -90)
    P('table_football', -3.2, y, 3.6, 90)
    P('pendant_dome', -3.2, C2, 3.6)
    P('dartboard', 6 - WALL, y + 1.73, 1.4, -90)
    P('chess_table', 0.95, y, 6.35, 90)
    P('lounge_chair', -2.0, y, 6.45, 165)
    P('side_table_wood', -1.15, y, 6.75)
    P('art_2', -6 + WALL, y + 1.8, 2.6, 90)
    P('coffee_table_rect', 4.05, y, 4.9, 90)
    P('books_stack', 4.05, y + 0.36, 4.6, 40)
    P('floor_lamp', 5.5, y, 3.3, -60)
    P('bookshelf_wide', -6 + 0.08 + 0.17, y, 5.6, 90)
    P('armchair_leather', -4.4, y, 6.6, 120)
    P('table_high', -4.6, y, 1.0)
    P('pub_stool', -5.15, y, 1.0, 90)
    P('pub_stool', -4.05, y, 1.0, -90)
    R.top(-4.93, 0.67, -4.27, 1.33, y + 1.08, 'bar')
    P('sideboard_walnut', -4.0, y, N + 0.25)
    P('plant_paradise', 5.3, y, 7.2)
    P('plant_bamboo', 5.5, y, 0.0)
    R.spots((-4.0, 4.0), (0.6,), C2)
    R.spots((-3.6, 3.6), (6.6,), C2, 'downlight_soft')


def sky_lounge(R):
    P = R.P
    y = F3
    P('bar_counter_oak', -4.0, y, 1.35, 90)
    P('kitchen_base_long', -6 + 0.08 + 0.33, y, 1.35, 90)
    P('wall_shelf', -6 + WALL, y + 1.55, 1.35, 90)
    P('cup_stack', -4.05, y + 1.1, 0.5, -90)
    P('kettle_set', -5.6, y + 0.9, 1.1, 90)
    for z in (0.5, 1.35, 2.2):
        P('pub_stool_teal', -3.37, y, z, -90)
    R.top(-4.35, -0.15, -3.65, 2.85, y + 1.1, 'bar')
    for x in (-3.3, 0.4, 4.1):
        R.round4(x, 6.1, y, chair='rest_chair_tan', menu='hotel')
        P('setting_round4', x, y + 0.74, 6.1, 45)
        P('pendant_rattan', x, C3, 6.1)
    P('sofa3', 5.38, y, 1.9, -90)
    P('coffee_table', 3.7, y, 1.9)
    P('armchair', 2.25, y, 1.9, 90)
    P('rug_grey', 3.9, y + 0.002, 1.9, 90)
    P('telescope', 5.3, y, 7.1, 20)
    P('piano', -0.9, y, 1.7, 0)
    P('rug_grey', -0.9, y + 0.002, 2.1)
    P('chandelier_ring', -0.9, C3, 2.2)
    P('sideboard', 4.3, y, N + 0.24)
    P('vase_table_b', 4.3, y + 0.805, N + 0.24)
    for z in (0.6, 2.1):
        P('pendant_dome', -4.0, C3, z)
    R.spots((0.0, 3.6), (1.6,), C3)
    P('plant_palm_big', -5.3, y, 7.1)


# ====================================================================== outside
def terrace(R, v):
    P = R.P
    P('sign_hotel', 0, F1 + 0.6, 11.0, 0, o=1)
    for sx in (-1, 1):
        P('plant_palm_big', sx * 4.6, 0, 9.0, o=1)
        P('lantern_big', sx * 5.0, 0, 11.5, o=1)
    # by the pool
    for i, x in enumerate((-12.2, -11.0, -7.4, -6.2, -2.6, -1.4)):
        P('sun_lounger' if i % 2 == 0 else 'sun_lounger_plain', x, 0, 21.6, 0, o=1)
    for i, x in enumerate((-9.2, -4.4, 0.4)):
        P('umbrella' if i % 2 else 'umbrella_teal', x, 0, 21.7, o=1)
        P('side_table_wood', x, 0, 21.0, o=1)
    P('pool_ladder', -2.2, 0, 12.6, 0, o=1)
    P('daybed', -15.6, 0, 17.4, 90, o=1)
    P('towel_roll_basket', -14.2, 0, 21.0, o=1)
    for x in (-11.4, -5.6):                                                # a metre from the rim: swimmers climb out there
        P('sun_lounger_plain', x, 0, 9.95, 0, o=1)
    P('plant_paradise', -17.9, 0, 10.2, o=1)
    # cabanas and tables on the deck
    y = 0.02
    for (x, n) in ((5.6, 'cabana'), (9.7, 'cabana_coral'), (13.8, 'cabana')):
        P(n, x, y, 12.6, o=1)
    for (x, z, c) in ((5.4, 17.4, 'parasol_set_teal'), (9.7, 17.4, 'parasol_set'), (14.0, 17.4, 'parasol_set_teal'), (12.2, 21.2, 'parasol_set'), (16.0, 21.2, 'parasol_set_coral')):
        P(c, x, y, z, o=1)
        for i in range(4):
            a = math.radians(45) + i * math.pi / 2
            P('terrace_chair', x + math.sin(a) * 0.88, y, z + math.cos(a) * 0.88, math.degrees(a) + 180, o=1)
        R.top(x - 0.55, z - 0.55, x + 0.55, z + 0.55, y + 0.745, 'bar', True)
    for x in (-15.0, -7.0, 11.6):
        v.trim.box(x - 0.06, F0, 23.45, x + 0.06, 3.7, 23.57, 'teak')
        v.col.box(x - 0.15, F0, 23.36, x + 0.15, 3.7, 23.66)
        P('lantern', x + 0.5, 0, 23.4, o=1)
    P('lantern_big', 18.2, 0, 15.2, o=1)
    P('lantern_big', 2.6, 0, 23.3, o=1)
    P('surfboards', 18.6, 0, 9.0, -90, o=1)


def back(R):
    """Flowering trellises and pots along the plain wall towards the palms."""
    P = R.P
    for x in (-12.6, -9.0, -5.4, 5.0, 7.8, 12.55, 16.6):
        P('vine_trellis' if x not in (-9.0, 7.8) else 'vine_trellis_b', x, -0.45, ZB - 0.17, 180, o=1)


def roof(R, v):
    P = R.P
    y = RF
    P('bar_counter_oak_long', 11.0, y, 1.3, o=1)
    R.bar(8.8, 13.2, 1.3, y, stools=5, o=1)
    P('beer_taps', 12.2, y + 1.1, 1.2, 180, o=1)
    P('bbq', 11.0, y, -0.85, 0, o=1)
    for z in (0.1, 5.5):
        P('string_lights', 7.1, y + 2.68, z, 0, o=1)
    for (x, z) in ((8.4, 4.2), (13.4, 4.2)):
        R.round4(x, z, y, chair='terrace_chair', table='round_table', menu='bar', o=1)
    P('pendant_rattan', 11.0, y + 2.73, 1.4, o=1)
    # tables with a view, loungers, fire pit
    for (x, c) in ((-2.6, 'parasol_set'), (2.6, 'parasol_set_teal')):
        P(c, x, y, 6.6, o=1)
        for i in range(4):
            a = math.radians(45) + i * math.pi / 2
            P('terrace_chair', x + math.sin(a) * 0.88, y, 6.6 + math.cos(a) * 0.88, math.degrees(a) + 180, o=1)
        R.top(x - 0.55, 6.05, x + 0.55, 7.15, y + 0.745, 'bar', True)
    for x in (-16.6, -15.2, -13.0, 8.4, 9.8, 12.2, 13.6, 16.4):
        P('sun_lounger' if int(abs(x) * 5) % 2 else 'sun_lounger_plain', x, y, 8.1, 0, o=1)
    P('fire_pit', -11.0, y, 2.6, o=1)
    P('sofa_outdoor', -11.0, y, 0.4, 0, o=1)
    P('sofa_outdoor', -13.6, y, 2.6, 90, o=1)
    P('outdoor_chair', -8.7, y, 2.4, -90, o=1)
    P('outdoor_chair', -10.6, y, 4.8, 180, o=1)
    P('hanging_chair', -4.6, y, 0.4, 30, o=1)
    P('hanging_chair', 4.6, y, 0.2, -20, o=1)
    P('daybed', -16.2, y, 3.8, 90, o=1)
    P('telescope', 6.4, y, 8.8, 10, o=1)
    P('telescope', -7.4, y, 8.8, -10, o=1)
    for (x, z, n) in ((-6.0, -1.9, 'plant_palm_big'), (6.0, -1.9, 'plant_palm_big'), (-8.6, 9.6, 'plant_bamboo'), (10.9, 9.6, 'plant_bamboo'), (17.2, 0.4, 'plant_palm_big'), (-17.2, -0.6, 'plant_palm_big')):
        P(n, x, y, z, o=1)
    P('sconce', CX0 + 0.155, y + 1.9, -5.4, 90)
    for z in (1.42, 3.38):
        P('bench', 0, y, z, 180 if z < 2 else 0, o=1)
    for z in (-0.6, 5.5):
        P('string_lights', -14.8, y + 2.68, z, 0, o=1)
    P('cabana', -5.0, y, 7.6, 0, o=1)
    P('lantern_big', -3.1, y, 1.9, o=1)
    P('lantern_big', 3.1, y, 1.9, o=1)
