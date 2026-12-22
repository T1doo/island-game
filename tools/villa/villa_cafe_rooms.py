"""「山茶咖啡馆」, furnishing. Coordinates as in villa_cafe.py; `Room` and its helpers come from the restaurant.

`P(name, x, y, z, yaw)`: yaw in degrees, 0 = the item's front faces south (+z), 90 = east, -90 = west, 180 = north.
"""
import math

from villa_cafe import A1, C0, C1, C2, CX1, F0, F1, F2, RF
from villa_rest_rooms import EXTW, WALL, Room

N = -8 + EXTW          # face of the north wall
OAK = 'cafe_chair_oak'


class Cafe(Room):
    def pair(self, x, z, y=0.0, along='x', table='table2_oak', chair='cafe_chair', **kw):
        """Table for two with a camellia on it."""
        self.two(x, z, y, along=along, table=table, chair=chair, setting=None, menu='cafe', **kw)
        self.P('table_camellia', x, y + 0.75, z, 0 if along == 'z' else 90, **kw)

    def ring4(self, x, z, y=0.0, chair='cafe_chair', turn=45, n=4, **kw):
        self.round4(x, z, y, chair=chair, menu='cafe', turn=turn, n=n, **kw)
        self.P('table_camellia', x, y + 0.74, z, turn, **kw)

    def shade(self, x, z, y, cloth):
        """Round terrace table under a parasol, four chairs."""
        P = self.P
        P(cloth, x, y, z, o=1)
        for i in range(4):
            a = math.radians(45) + i * math.pi / 2
            P('terrace_chair', x + math.sin(a) * 0.88, y, z + math.cos(a) * 0.88, math.degrees(a) + 180, o=1)
        self.top(x - 0.55, z - 0.55, x + 0.55, z + 0.55, y + 0.745, 'cafe', True)

    def bistro(self, x, z, y, chair='terrace_chair'):
        P = self.P
        P('bistro_table', x, y, z, o=1)
        P(chair, x - 0.62, y, z, 90, o=1)
        P(chair, x + 0.62, y, z, -90, o=1)
        P('table_camellia', x, y + 0.72, z, o=1)
        self.top(x - 0.36, z - 0.36, x + 0.36, z + 0.36, y + 0.72, 'cafe')


def furnish(v):
    R = Cafe(v)
    counter(R)
    bakery(R)
    front(R)
    outside(R, v)
    library(R)
    balcony(R, v)
    tea_room(R)
    terraces(R)
    roof(R, v)
    staff(R)


def staff(R):
    """Where people who work here stand, and the round a waiter can walk (see villa_rest_rooms.staff)."""
    def post(role, x, y, z, yaw, path=None):
        d = dict(role=role, at=[x, y, z], r=round(math.radians(yaw), 4))
        if path:
            d['path'] = [list(p) for p in path]
        R.v.col.extra.setdefault('staff', []).append(d)
    post('barista', 1.2, 0, -5.6, 0)
    post('barista', -5.6, 0, -6.3, 180)
    post('baker', 8.4, 0, -4.2, 180)
    post('waiter', 3.6, 0, -3.2, 0, ((3.6, -3.2), (3.9, -1.9), (4.6, 1.6), (4.6, 5.1), (0.0, 5.1), (-4.9, 5.1), (-6.6, 2.4), (-6.6, -1.9), (3.9, -1.9)))


# ====================================================================== ground floor
def counter(R):
    P = R.P
    z = -4.35
    P('counter_low', -5.8, 0, z)
    P('pastry_case_long', -3.5, 0, z)
    P('pastry_case_long', -1.3, 0, z)
    P('counter_low', 1.0, 0, z)
    P('till', 0.6, 0.95, z, 180)
    P('cup_stack', 1.7, 0.95, z - 0.05, 180)
    P('cup_stack', -6.5, 0.95, z, 180)
    P('table_camellia', -4.95, 0.95, z + 0.1)
    P('vase_table', 2.05, 0.95, z + 0.05)
    # working side: machines on the back counter, cups above
    for x in (-6.95, -5.15, 1.15):
        P('kitchen_base_long', x, 0, N + 0.33)
    P('kitchen_sink', -3.55, 0, N + 0.33)
    P('bar_back_oak', -1.3, 0, N)
    for x in (-6.7, -5.3):
        P('espresso_machine', x, 0.9, N + 0.32, 180)
    P('coffee_grinder', -7.5, 0.9, N + 0.3, 180)
    P('coffee_grinder', -5.98, 0.9, N + 0.3, 180)
    P('coffee_grinder', -4.55, 0.9, N + 0.3, 180)
    P('kettle_set', 0.75, 0.9, N + 0.3)
    P('mug_shelf', -6.95, 1.6, N)
    P('mug_shelf_b', -5.1, 1.6, N)
    P('mug_shelf_b', 1.15, 1.6, N)
    P('menu_cafe', -5.9, 2.95, N)
    P('menu_cafe', 1.6, 2.95, N)
    P('pantry_shelf', 2.95, 0, N + 0.02)
    P('coffee_sacks', 4.15, 0, -7.45)
    for x in (-6.4, -4.4, -2.4, -0.4, 1.6):
        P('pendant_rattan', x, C0 - 0.03, z + 0.05)
    R.spots((-5.8, -2.6, 0.8, 3.6), (-6.3,), C0 - 0.03)
    # customers' side
    P('shop_shelf', 5 - WALL, 0, -3.95, -90)
    P('camellia_tree', -7.55, 0, -4.3)
    P('switch', 5 - WALL, 1.2, -5.35, -90)


def bakery(R):
    P = R.P
    P('range_pro', 6.6, 0, N + 0.4)
    P('hood_pro', 6.6, C0, N)
    P('kitchen_base_long', 8.4, 0, N + 0.33)
    P('kitchen_sink', 10.0, 0, N + 0.33)
    P('fridge', 11.35, 0, -7.4, -90)
    P('prep_table', 8.4, 0, -5.4)
    P('pantry_shelf_b', 5 + WALL + 0.2, 0, -4.3, 90)
    P('kitchen_base_long', 7.7, 0, -3.42, 180)
    P('kitchen_base_long', 9.5, 0, -3.42, 180)
    P('plate_rack', 12 - EXTW, 1.75, -4.0, -90)
    R.spots((6.6, 9.6), (-6.4, -4.4), C0)
    P('switch', 5 + WALL, 1.2, -5.5, 90)


def front(R):
    P = R.P
    # tables under the arches
    for x in (-9.95, -7.3, -4.75):
        R.pair(x, 6.75)
        P('pendant_dome', x, C0, 6.75)
    for x in (4.75, 7.3, 9.95):
        R.pair(x, 6.75)
        P('pendant_dome', x, C0, 6.75)
    # the long table under the well
    P('dining_table', -0.4, 0, 1.35)
    for i in range(4):
        x = -0.4 + (i - 1.5) * 0.64
        P(OAK, x, 0, 1.35 - 0.82, 0)
        P(OAK, x, 0, 1.35 + 0.82, 180)
    P('vase_table', -0.4, 0.76, 1.35)
    for x in (-1.25, 0.45):
        P('table_camellia', x, 0.76, 1.35)
    R.top(-1.8, 0.8, 1.0, 1.9, 0.76, 'cafe')
    P('pendant_cluster', -0.4, C1, 1.35)
    # sofa corner by the west arches (the garden door stays free)
    P('sofa2', -11.32, 0, 4.0, 90)
    P('coffee_table_rect', -9.95, 0, 4.0, 90)
    P('armchair', -8.55, 0, 3.35, -90)
    P('armchair', -8.55, 0, 4.65, -90)
    P('rug_grey', -10.1, 0.014, 4.0, 90)
    P('books_stack', -9.95, 0.36, 3.7, 30)
    P('table_camellia', -9.95, 0.36, 4.35)
    P('floor_lamp_tripod', -11.35, 0, 2.55)
    P('camellia_bush', -11.45, 0, 7.4)
    # booths along the east wall, round tables beside them
    for z in (-1.35, 1.15, 3.65):
        R.bay(11.05, z, booth='booth_teal', table='table4_oak', setting='table_camellia', menu='cafe')
        P('pendant_rattan', 11.05, C0, z)
    R.ring4(7.4, 0.1)
    R.ring4(7.4, 3.4)
    for z in (0.1, 3.4):
        P('pendant_dome', 7.4, C0, z)
    P('art_6', CX1 + WALL, 1.9, -3.4, 90)
    P('camellia_tree_white', 3.05, 0, 7.3)
    P('camellia_tree_white', -3.05, 0, 7.3)
    P('rug_runner', 0, 0.014, 5.9)
    P('plant_fig', -7.55, 0, -2.15)
    for x in (-5.6, 5.3):
        P('planter_box', x, 0, -0.85)
    # under the stair
    P('plant_palm', -8.9, 0, -3.6)
    R.spots((-9.4, -5.6), (0.2,), C0, 'downlight_soft')
    R.spots((-5.6, 5.2), (2.4, 5.0), C0, 'downlight_soft')
    R.spots((0.0,), (5.6,), C0)
    P('switch', 2.62, 1.2, 8 - EXTW, 180)


def outside(R, v):
    P = R.P
    for (x, z, c) in ((-9.6, 11.3, 'parasol_set_coral'), (-5.2, 11.3, 'parasol_set'), (5.2, 11.3, 'parasol_set'), (9.6, 11.3, 'parasol_set_coral'),
                      (-9.4, 14.9, 'parasol_set'), (-5.0, 14.9, 'parasol_set_coral'), (5.0, 14.9, 'parasol_set_coral'), (9.4, 14.9, 'parasol_set')):
        R.shade(x, z, 0, c)
    P('sign_cafe', 0, 3.95, 8 + 0.18, 0, o=1)
    for (x, n) in ((-11.95, 'camellia_cascade_long'), (-8.95, 'camellia_cascade'), (-3.35, 'camellia_cascade_long'), (3.35, 'camellia_cascade_long'), (8.95, 'camellia_cascade'), (11.95, 'camellia_cascade_long')):
        P(n, x, F1 + 0.05, 8.3, o=1)                                  # over the balcony's edge, down between the arches
    P('camellia_cascade', -7.6, F2 + 0.03, 5.36, o=1)
    P('camellia_cascade', 2.4, F2 + 0.03, 5.36, o=1)
    for (x, n) in ((-10.8, 'camellia_cascade'), (-6.5, 'camellia_cascade_long'), (-3.3, 'camellia_cascade'), (3.3, 'camellia_cascade'), (6.5, 'camellia_cascade_long'), (10.8, 'camellia_cascade')):
        P(n, x, 0.02, 17.02, o=1)                                     # and down the stone base of the terrace
    P('a_board', 2.75, 0, 12.4, 20, o=1)
    P('camellia_arch', 0, 0, 16.55, o=1)
    for x in (-3.3, 3.3):
        P('camellia_tree', x, 0, 9.6, o=1)
        P('lantern_big', x * 0.93, 0, 16.1, o=1)
    for x in (-11.0, -7.7, -4.4, 4.4, 7.7, 11.0):                      # flowers hung on the rail
        P('flower_box', x, 0.92, 16.93, o=1)
    for x in (-8.6, 8.6):
        v.trim.box(x - 0.06, F0, 16.55, x + 0.06, 3.6, 16.67, 'teak')
        v.col.box(x - 0.15, F0, 16.46, x + 0.15, 3.6, 16.76)
        P('string_lights', x, 3.58, 8.25, -90, o=1)
    # garden patio on the west side
    P('swing_seat', -14.4, 0, 0.35, 0, o=1)
    P('xiangqi_stone', -14.2, 0, 5.4, o=1)
    P('camellia_bush', -16.0, 0, 6.4, o=1)
    P('camellia_bush', -16.0, 0, 0.1, o=1)
    P('camellia_tree', -12.6, 0, 0.0, o=1)
    P('lantern', -16.2, 0, 5.4, o=1)
    P('camellia_tree', -12.6, 0, 6.5, o=1)
    P('camellia_tree', 12.6, 0, -3.9, o=1)


# ====================================================================== first floor
def library(R):
    P = R.P
    y = F1
    for x in (-6.7, -4.05, -1.4, 1.25):
        P('bookshelf_wide', x, y, N)
    P('bookshelf', 3.55, y, N)
    P('globe', 5.2, y, -7.3)
    # reading corner in front of the shelves
    P('sofa3', -4.5, y, -1.75, 180)
    P('coffee_table', -4.5, y, -3.55)
    P('armchair_leather', -6.6, y, -3.55, 90)
    P('armchair_leather', -2.4, y, -3.55, -90)
    P('rug_big', -4.5, y + 0.002, -3.4)
    P('tray_set', -4.5, y + 0.36, -3.55, 20)
    P('floor_lamp', -6.7, y, -2.0)
    P('pendant_cluster_small', -4.5, C1, -3.55)
    # long reading table
    P('dining_table_marble', 2.1, y, -3.6)
    for i in range(3):
        x = 2.1 + (i - 1) * 0.68
        P('rest_chair_tan', x, y, -3.6 - 0.77, 0)
        P('rest_chair_tan', x, y, -3.6 + 0.77, 180)
    P('laptop', 1.4, y + 0.76, -3.7, 180)
    P('books_stack', 2.1, y + 0.76, -3.6, 15)
    P('table_camellia', 2.75, y + 0.76, -3.6)
    R.top(1.0, -4.1, 3.2, -3.1, y + 0.76, 'cafe')
    P('pendant_linear', 2.1, C1, -3.6)
    # window seats: west arches, east booths
    R.pair(-11.0, -0.7, y, along='z', chair='rest_chair_cream')
    R.pair(-11.0, 2.5, y, along='z', chair='rest_chair_cream')
    P('pendant_dome', -11.0, C1, -0.7)
    P('pendant_dome', -11.0, C1, 2.5)
    P('sofa2', -7.6, y, 0.75, 90)
    P('side_table_wood', -7.7, y, -0.75)
    P('table_lamp_brass', -7.7, y + 0.46, -0.75)
    P('lounge_chair', -5.2, y, 1.9, -110)
    P('bookshelf_low', -8.4, y, 0.75, -90)
    for z in (-2.2, 0.35, 2.9):
        R.bay(10.88, z, y, booth='booth_green', table='table4_marble', setting='table_camellia', menu='cafe')
        P('pendant_rattan', 10.88, C1, z)
    R.ring4(6.4, 0.6, y, chair='cafe_chair_oak')
    P('pendant_dome', 6.4, C1, 0.6)
    P('camellia_tree', 3.6, y, 4.3)
    P('camellia_tree_white', -4.4, y, 4.3)
    P('plant_palm_big', 5.3, y, -2.0)
    P('art_2', CX1 + WALL, y + 1.8, -5.4, 90)
    P('art_3', 7.0, y + 1.8, -4.5 + WALL, 0)
    P('switch', CX1 + WALL, y + 1.2, -3.1, 90)
    R.spots((-6.0, 0.0, 4.6), (-6.4,), C1)
    R.spots((-9.6, 8.6), (3.8, -1.6), C1, 'downlight_soft')
    R.spots((-0.4,), (4.2,), C1, 'downlight_soft')
    # restrooms
    for (xa, xb) in ((6.28, 9.02), (9.18, 11.85)):
        P('vanity_oak', xa + 0.68, y, N + 0.25, 0)
        P('toilet', xb - 0.5, y, N + 0.3, 0)
        P('mirror', xa + 0.68, y + 1.55, N, 0)
        P('downlight', (xa + xb) / 2, C1, -6.2)
        P('plant_small', xa + 1.08, y + 0.84, N + 0.2)
    P('towel_rail', 6.2 + WALL, y + 1.1, -5.8, 90)
    P('towel_rail', 12 - EXTW, y + 1.1, -5.8, -90)


def balcony(R, v):
    P = R.P
    y = F1 + 0.03
    for x in (-10.7, -4.4, 0.0, 4.4, 10.7):                            # beside the ways out of the glass doors
        R.bistro(x, 7.0, y)
    for x in (-8, 8):
        P('awning_wide', x, C1 - 0.02, 5.1, 0, o=1)
    for x in (-9.0, -6.2, -2.2, 2.2, 6.2, 9.0):
        P('flower_box', x, y + 0.92, 8.18, o=1)
    P('camellia_bush', -11.7, y, 5.65, o=1)
    P('camellia_bush', 11.7, y, 5.65, o=1)
    P('camellia_tree_white', -2.6, y, 5.6, o=1)
    P('camellia_tree_white', 2.6, y, 5.6, o=1)
    P('lantern', -8.0, y, 7.7, o=1)
    P('lantern', 8.0, y, 7.7, o=1)


# ====================================================================== second floor
def tea_room(R):
    P = R.P
    y = F2
    P('bar_counter_oak', -5.9, y, -5.6)
    P('kitchen_base_long', -6.2, y, N + 0.33)
    P('kettle_set', -6.5, y + 0.9, N + 0.3)
    P('mug_shelf', CX1 + WALL, y + 1.5, -6.6, 90)
    P('cup_stack', -6.7, y + 1.1, -5.6, 180)
    P('vase_branches', -4.8, y + 1.1, -5.6)
    for x in (-6.75, -5.9, -5.05):
        P('pub_stool_teal', x, y, -4.97, 180)
    R.top(-7.4, -5.95, -4.4, -5.25, y + 1.1, 'cafe')
    for x in (-6.8, -5.0):
        P('pendant_rattan', x, C2 - 0.03, -5.5)
    for x in (-2.4, 1.6):
        for z in (-6.0, -2.9):
            R.ring4(x, z, y, chair='rest_chair_cream')
            P('pendant_rattan', x, C2 - 0.03, z)
    R.pair(-10.6, 0.2, y, along='x', chair='rest_chair_cream')
    P('pendant_dome', -10.6, C2, 0.2)
    # low lounge by the south glass
    P('sofa2', -6.6, y, -2.4, 0)
    P('armchair', -4.9, y, -0.9, -90)
    P('coffee_table', -6.6, y, -0.9)
    P('rug_round_sub', -6.4, y + 0.002, -1.0)
    P('table_camellia', -6.6, y + 0.36, -0.9)
    for (x, z, n) in ((-3.9, -7.4, 'plant_palm_big'), (-0.4, -7.4, 'camellia_tree'), (3.5, -7.3, 'plant_fig'), (2.4, 1.3, 'camellia_tree_white'), (3.4, 1.2, 'plant_paradise'),
                      (-11.4, 1.4, 'plant_fig'), (-0.4, -4.45, 'plant_bamboo'), (-3.9, 1.35, 'camellia_bush')):
        P(n, x, y, z)
    P('art_7', CX1 + WALL, y + 1.8, -4.0, 90)
    P('switch', CX1 + WALL, y + 1.2, -2.9, 90)
    R.spots((-9.6, -2.4, 1.6), (0.4,), C2 - 0.03, 'downlight_soft')


def terraces(R):
    P = R.P
    y = F2 + 0.03
    # under the pergola
    P('sofa_outdoor', 8.4, y, -7.0, 0, o=1)
    P('sofa_outdoor', 10.75, y, -4.9, -90, o=1)
    P('outdoor_chair', 6.3, y, -4.9, 90, o=1)
    P('outdoor_coffee', 8.4, y, -5.0, o=1)
    P('outdoor_rug', 8.4, y + 0.002, -5.1, o=1)
    P('table_camellia', 8.4, y + 0.36, -5.0, o=1)
    P('swing_seat', 10.2, y, -1.3, -90, o=1)
    P('string_lights', 5.5, y + 2.62, -5.4, 0, o=1)
    P('string_lights', 5.5, y + 2.62, -1.4, 0, o=1)
    R.shade(8.9, 3.0, y, 'parasol_set_coral')
    for x in (-9.9, -3.9, 0.0, 3.9):
        R.bistro(x, 4.1, y)
    for x in (-8.0, -2.0, 2.0, 6.2):
        P('flower_box', x, y + 0.92, 5.23, o=1)
    P('camellia_bush', 5.0, y, -7.6, o=1)
    P('camellia_bush', 11.6, y, 4.6, o=1)
    P('camellia_tree', 11.6, y, 1.7, o=1)
    P('camellia_tree', -11.6, y, 4.6, o=1)
    P('lantern_big', 5.0, y, 1.5, o=1)
    P('lantern', -6.9, y, 4.8, o=1)


def roof(R, v):
    P = R.P
    y = RF
    R.shade(-4.9, -4.9, y, 'parasol_set_coral')
    R.shade(-0.9, -4.9, y, 'parasol_set')
    P('swing_seat', -1.6, y, -1.0, 0, o=1)
    P('sun_lounger', 1.6, y, -0.9, 0, o=1)
    P('sun_lounger_plain', 2.9, y, -0.9, 0, o=1)
    P('side_table_wood', 2.25, y, -1.6, o=1)
    P('sofa_outdoor', -6.3, y, -1.0, 0, o=1)
    P('outdoor_coffee', -6.3, y, 0.5, o=1)
    P('telescope', -0.4, y, 1.7, 15, o=1)
    for (x, z, n) in ((-7.1, -7.0, 'camellia_tree'), (2.6, -6.6, 'camellia_tree_white'), (-11.8, 1.8, 'camellia_tree'), (-3.8, -0.9, 'camellia_bush'), (2.9, -3.2, 'camellia_bush')):
        P(n, x, y, z, o=1)
    P('lantern', -8.0, y, 1.0, o=1)
    P('lantern', 3.1, y, 1.2, o=1)
    P('sconce', CX1 - 0.155, y + 1.9, -5.4, -90)
    P('lantern', A1 - 1.2, y, -2.25, o=1)
