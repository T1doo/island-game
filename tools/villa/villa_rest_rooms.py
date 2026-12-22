"""「望潮餐厅」, furnishing. Coordinates as in villa_rest.py (x east, z south, metres).

`P(name, x, y, z, yaw)`: yaw in degrees, 0 = the item's front faces south (+z), 90 = east, -90 = west, 180 = north.
Every table people can eat at is also listed in `tables` (its top as a rectangle, the height, the menu served there):
the game puts the dish in front of whoever sits down at it.
"""
import math

from villa_rest import A1, C0, C1, C2, CX0, F0, F1, F2, RF

WALL = 0.085          # how far wall-hung things sit off the centre line of an interior wall
EXTW = 0.155          # the same for the 0.3 m outside walls


class Room:
    def __init__(self, v):
        self.v = v
        self.tables = v.col.extra.setdefault('tables', [])

    def P(self, name, x, y, z, yaw=0.0, **kw):
        self.v.put(name, x, y, z, yaw, **kw)

    def top(self, x0, z0, x1, z1, y, menu, round_top=False):
        """Register a table top: its rectangle, height and menu; a round top is the circle inside the rectangle."""
        self.tables.append([round(min(x0, x1), 3), round(min(z0, z1), 3), round(max(x0, x1), 3), round(max(z0, z1), 3), round(y, 3), menu, 1 if round_top else 0])

    def two(self, x, z, y=0.0, along='z', table='table2', chair='rest_chair', setting='setting2', menu='rest', **kw):
        """Table for two. along 'z': the chairs sit north and south of it, 'x': west and east."""
        P = self.P
        yaw = 0 if along == 'z' else 90
        P(table, x, y, z, yaw, **kw)
        if setting:
            P(setting, x, y + 0.75, z, yaw, **kw)
        if along == 'z':
            P(chair, x, y, z - 0.63, 0, **kw); P(chair, x, y, z + 0.63, 180, **kw)
        else:
            P(chair, x - 0.63, y, z, 90, **kw); P(chair, x + 0.63, y, z, -90, **kw)
        self.top(x - 0.38, z - 0.38, x + 0.38, z + 0.38, y + 0.75, menu)

    def four(self, x, z, y=0.0, along='x', table='table4', chair='rest_chair', setting='setting4', menu='rest', **kw):
        """Table for four: its long side runs along `along`, two chairs on each long side."""
        P = self.P
        yaw = 0 if along == 'x' else 90
        P(table, x, y, z, yaw, **kw)
        if setting:
            P(setting, x, y + 0.75, z, yaw, **kw)
        for s in (-0.31, 0.31):
            if along == 'x':
                P(chair, x + s, y, z - 0.66, 0, **kw); P(chair, x + s, y, z + 0.66, 180, **kw)
            else:
                P(chair, x - 0.66, y, z + s, 90, **kw); P(chair, x + 0.66, y, z + s, -90, **kw)
        hw, hd = (0.63, 0.4) if along == 'x' else (0.4, 0.63)
        self.top(x - hw, z - hd, x + hw, z + hd, y + 0.75, menu)

    def bay(self, x, z, y=0.0, booth='booth', table='table4', setting='setting4', menu='rest'):
        """Booth bay: two banquettes facing each other across a table (the benches run east-west)."""
        P = self.P
        P(table, x, y, z)
        P(setting, x, y + 0.75, z)
        P(booth, x, y, z - 0.78, 0)
        P(booth, x, y, z + 0.78, 180)
        self.top(x - 0.63, z - 0.4, x + 0.63, z + 0.4, y + 0.75, menu)

    def ring(self, x, z, y=0.0, n=8, r=0.95, chair='rest_chair_cream', menu='rest'):
        """Round banquet table with its turntable and n chairs."""
        P = self.P
        P('banquet_table', x, y, z)
        P('setting_round', x, y + 0.76, z)
        for i in range(n):
            a = i * 2 * math.pi / n
            P(chair, x + math.sin(a) * (r + 0.3), y, z + math.cos(a) * (r + 0.3), math.degrees(a) + 180)
        self.top(x - r, z - r, x + r, z + r, y + 0.76, menu, True)

    def round4(self, x, z, y=0.0, chair='cafe_chair', table='round_table', menu='rest', n=4, turn=45, **kw):
        P = self.P
        P(table, x, y, z, **kw)
        for i in range(n):
            a = math.radians(turn) + i * 2 * math.pi / n
            P(chair, x + math.sin(a) * 0.86, y, z + math.cos(a) * 0.86, math.degrees(a) + 180, **kw)
        self.top(x - 0.55, z - 0.55, x + 0.55, z + 0.55, y + 0.74, menu, True)

    def bar(self, x0, x1, z, y=0.0, stools=6, menu='bar', counter_z=None, **kw):
        """Stools along the south side of a bar whose top runs from x0 to x1 at depth z."""
        for i in range(stools):
            x = x0 + (i + 0.5) * (x1 - x0) / stools
            self.P('pub_stool', x, y, z + 0.63, 180, **kw)
        self.top(x0, z - 0.35, x1, z + 0.35, y + 1.1, menu)

    def spots(self, xs, zs, y, name='downlight'):
        for x in xs:
            for z in zs:
                self.P(name, x, y, z)


def furnish(v):
    R = Room(v)
    lobby(R)
    bar(R)
    hall(R)
    kitchen(R)
    deck(R, v)
    gallery(R)
    private_rooms(R)
    lounge(R)
    terraces(R)
    roof(R, v)
    staff(R)


def staff(R):
    """Where people who work here stand (role, spot on the floor, facing as in `P`) and the round a waiter can walk."""
    def post(role, x, y, z, yaw, path=None):
        d = dict(role=role, at=[x, y, z], r=round(math.radians(yaw), 4))
        if path:
            d['path'] = [list(p) for p in path]
        R.v.col.extra.setdefault('staff', []).append(d)
    post('host', -1.5, 0, -6.2, 180)
    post('bartender', -10.7, 0, -8.85, 0)
    post('cook', 10.3, 0, -8.5, 180)
    # from the host stand down the middle of the hall, between the two rows under the atrium, and back the same way
    post('waiter', 1.0, 0, -3.0, 0, ((1.0, -3.0), (1.0, 0.4), (0.2, 4.0), (-3.4, 4.0), (-6.5, 4.0), (-10.2, 4.0), (-10.2, 0.4)))


# ====================================================================== ground floor
def lobby(R):
    P = R.P
    P('host_stand', -1.5, 0, -7.0, 180)
    P('rug_runner', -1.5, 0.002, -8.3)
    P('sofa2', 2.55, 0, -7.6, -90)
    P('side_table', 2.6, 0, -9.2)
    P('table_lamp_brass', 2.6, 0.52, -9.2)
    P('plant_palm_big', -4.3, 0, -9.2)
    P('plant_bamboo', -5.0, 0, -6.6)
    P('plant_bamboo', -5.0, 0, -5.1)
    P('menu_board', CX0 - WALL, 1.9, -6.2, -90)
    P('art_2', CX0 - WALL, 1.8, -8.6, -90)
    P('pendant_cluster_small', -1.5, C0, -6.6)
    P('switch', 0.9, 1.2, -10 + EXTW, 0)
    R.spots((-3.6, 0.6), (-8.6, -5.0), C0)
    # the nook under the stair
    P('plant_fig', 6.1, 0, -5.5)
    P('vase_branches', 5.6, 0, -7.2)
    # name over the door, outside
    P('sign_rest', -1.5, 5.0, -10.155, 180, o=1)
    P('lantern_big', -4.9, 0, -12.2, o=1)
    P('lantern_big', 1.9, 0, -12.2, o=1)
    P('plant_paradise', -6.9, -0.5, -11.0, o=1)
    P('plant_paradise', 3.9, -0.5, -11.0, o=1)


def bar(R):
    P = R.P
    P('bar_back_long', -13.2, 0, -10 + EXTW, 0)
    P('bar_back_long', -8.2, 0, -10 + EXTW, 0)
    P('bar_counter_long', -13.2, 0, -7.9, 0)
    P('bar_counter_long', -8.2, 0, -7.9, 0)
    R.bar(-15.7, -5.7, -7.9, stools=10)
    P('beer_taps', -10.7, 1.1, -8.0, 180)
    P('till', -6.3, 1.1, -8.0, 180)
    P('cup_stack', -14.9, 1.1, -8.05, 180)
    for x in (-14.6, -12.4, -10.2, -8.0, -5.9):
        P('pendant_black', x, C0 - 0.03, -7.75)
    # high tables by the west window
    for z in (-5.6,):
        for x in (-14.3, -11.6, -8.9):
            P('table_high', x, 0, z)
            P('pub_stool', x - 0.55, 0, z, 90)
            P('pub_stool', x + 0.55, 0, z, -90)
            R.top(x - 0.33, z - 0.33, x + 0.33, z + 0.33, 1.08, 'bar')
            P('pendant_dome', x, C0 - 0.03, z)
    P('menu_bar', -16 + EXTW, 1.9, -9.25, 90)
    P('plant_fig_small', -15.3, 0, -4.2)


def hall(R):
    P = R.P
    # booths along the west window
    for z in (-1.9, 0.5, 2.9, 5.3):
        R.bay(-15.1, z)
        P('pendant_rattan', -15.1, C0, z)
    # under the atrium: six tables for four, a chandelier high above
    for x in (-8.1, -5.0, -1.9):
        for z in (2.3, 5.7):
            R.four(x, z, table='table4_marble')
    P('pendant_cluster', -5.0, C1, 4.0)
    P('rug_dining', -5.0, 0.002, 4.0)
    # north band, between the lobby and the hall: tables for two
    for x in (-12.4, -8.0, -2.6):
        R.two(x, -1.7, along='x')
        P('pendant_dome', x, C0, -1.7)
    P('planter_box', -5.3, 0, -3.6)
    P('planter_box', -3.5, 0, -3.6)
    # east of the atrium
    for x in (2.2, 5.0):
        for z in (2.0, 5.6):
            R.four(x, z)
        P('pendant_linear', x, C0, 3.8, 90)
    R.two(3.6, -1.6, along='x')
    P('pendant_dome', 3.6, C0, -1.6)
    R.spots((-12.5, -12.5), (-0.6, 4.2), C0)
    R.spots((1.0, 3.6, 6.2), (-3.2, 0.4, 7.2), C0, 'downlight_soft')
    # east room in front of the pass: round tables and booths along the east wall
    P('pass_shelf_long', 11.4, 1.05, -2.0, 0)
    for z in (0.7, 3.1, 5.5):
        R.bay(15.1, z, booth='booth_teal', table='table4_oak')
        P('pendant_rattan', 15.1, C0 - 0.03, z)
    R.round4(9.0, 1.4)
    R.round4(9.2, 5.6)
    R.round4(12.3, 5.9)
    R.round4(12.4, 0.6)
    for (x, z) in ((9.0, 1.4), (9.2, 5.6), (12.3, 5.9), (12.4, 0.6)):
        P('setting_round4', x, 0.74, z, 45)
        P('pendant_dome', x, C0 - 0.03, z)
    P('plant_palm', 7.7, 0, 7.2)
    P('art_7', 7 + WALL, 1.9, 3.0, 90)
    P('switch', 7 + WALL, 1.2, -1.4, 90)


def kitchen(R):
    P = R.P
    z0 = -10 + EXTW
    P('range_pro', 9.3, 0, z0 + 0.4)
    P('range_pro', 11.3, 0, z0 + 0.4)
    P('hood_pro', 9.3, C0, z0)
    P('hood_pro', 11.5, C0, z0)
    P('kitchen_sink', 13.7, 0, z0 + 0.33)
    P('fridge', 15.35, 0, -8.6, -90)
    P('kitchen_tall', 15.5, 0, -2.9, -90)
    P('prep_table', 9.6, 0, -6.0)
    P('prep_table', 12.4, 0, -6.0)
    P('kitchen_base_long', 10.4, 0, -2.42, 180)
    P('kitchen_base_long', 12.4, 0, -2.42, 180)
    P('plate_rack', 16 - EXTW, 1.75, -4.0, -90)
    P('pantry_shelf', 7 + WALL + 0.2, 0, -8.3, 90)
    P('pantry_shelf_b', 7 + WALL + 0.2, 0, -6.4, 90)
    R.spots((8.6, 11.4, 14.2), (-7.4, -4.2), C0)
    P('switch', 7 + WALL, 1.2, -2.3, 90)


def deck(R, v):
    P = R.P
    for (x, z, c) in ((-13.6, 12.2, 'parasol_set'), (-8.2, 12.2, 'parasol_set_teal'), (8.2, 12.2, 'parasol_set_teal'), (13.6, 12.2, 'parasol_set'),
                      (-13.6, 17.6, 'parasol_set_teal'), (-8.2, 17.6, 'parasol_set'), (8.2, 17.6, 'parasol_set'), (13.6, 17.6, 'parasol_set_teal'),
                      (-2.7, 12.6, 'parasol_set_coral'), (2.7, 12.6, 'parasol_set_coral')):
        P(c, x, 0, z, o=1)
        for i in range(4):
            a = math.radians(45) + i * math.pi / 2
            P('terrace_chair', x + math.sin(a) * 0.88, 0, z + math.cos(a) * 0.88, math.degrees(a) + 180, o=1)
        P('setting_round4', x, 0.745, z, 45, o=1)
        R.top(x - 0.55, z - 0.55, x + 0.55, z + 0.55, 0.745, 'rest', True)
    # strings of lights from the house out to posts at the edge of the deck
    for x in (-13.0, -5.0, 5.0, 13.0):
        v.trim.box(x - 0.06, F0, 21.55, x + 0.06, 3.7, 21.67, 'teak')
        v.col.box(x - 0.15, F0, 21.46, x + 0.15, 3.7, 21.76)
        P('string_lights_long', x, 3.68, 8.2, -90, o=1)
        P('lantern', x, 0, 21.2, o=1)
    for x in (-16.9, 16.9):
        P('plant_paradise', x, 0.6, 10.0, o=1)
    P('sun_lounger', 15.6, 0, 20.3, 0, o=1)
    P('sun_lounger', 14.2, 0, 20.3, 0, o=1)
    P('sun_lounger_plain', -15.6, 0, 20.3, 0, o=1)
    P('sun_lounger_plain', -14.2, 0, 20.3, 0, o=1)


# ====================================================================== first floor
def gallery(R):
    P = R.P
    y = F1
    # wine corner
    P('wine_wall', -14.55, y, -10 + EXTW)
    P('wine_wall', -12.1, y, -10 + EXTW)
    P('barrel', -15.2, y, -7.6)
    P('vase_table', -15.2, y + 0.84, -7.6)
    for x in (-13.4, -11.4):
        P('table_high', x, y, -6.4)
        P('pub_stool', x, y, -5.82, 180)
        P('pub_stool', x, y, -6.98, 0)
        R.top(x - 0.33, -6.73, x + 0.33, -6.07, y + 1.08, 'bar')
    P('pendant_cluster_small', -12.4, C1, -6.6)
    # reading corner by the north window
    P('sofa2', -7.6, y, -9.2, 0)
    P('coffee_table_rect', -7.6, y, -7.7)
    P('armchair', -9.3, y, -7.6, 75)
    P('floor_lamp', -5.8, y, -9.3)
    P('rug_grey', -7.7, y + 0.002, -8.0)
    P('books_stack', -7.5, y + 0.36, -7.7, 20)
    # booths on the west side, tables for two along the rail
    for z in (-0.6, 1.8, 4.2, 6.5):
        R.bay(-15.1, z, y, booth='booth_teal', table='table4_oak')
        P('pendant_rattan', -15.1, C1, z)
    for z in (1.4, 4.0, 6.5):
        R.two(-11.25, z, y)
    for x in (-8.4, -6.0, -3.6, -1.3):
        R.two(x, -1.15, y, along='x')
    for x in (-7.2, -2.5):
        P('pendant_dome', x, C1, -1.15)
    P('plant_fig', -10.8, y, -4.6)
    # east gallery
    for z in (1.6, 5.2):
        R.four(4.3, z, y, table='table4_oak', chair='rest_chair_tan')
        P('pendant_linear', 4.3, C1, z)
        R.two(1.3, z, y)
    P('sideboard_walnut', 2.25, y, -6 + WALL + 0.24, 0)
    P('plant_palm', 6.3, y, 7.2)
    P('art_3', 7 - WALL, y + 1.8, 0.0, -90)
    R.spots((-13.0, -11.2), (-1.5, 4.5), C1, 'downlight_soft')
    R.spots((-5.0,), (-3.4,), C1)
    R.spots((1.6, 5.4), (-2.6, 3.4, 7.0), C1, 'downlight_soft')
    P('switch', CX0 - WALL, y + 1.2, -5.0, -90)
    # restrooms
    for (xa, xb) in ((-4.92, -1.08), (-0.92, CX0 - 0.08)):
        xm = (xa + xb) / 2
        P('toilet', xb - 0.75, y, -10 + EXTW + 0.3, 0)
        P('vanity_oak', xa + 0.75, y, -10 + EXTW + 0.25, 0)
        P('mirror', xa + 0.75, y + 1.55, -10 + EXTW, 0)
        P('towel_rail', xa + WALL, y + 1.1, -7.4, 90)
        P('downlight', xm, C1, -8.0)
        P('plant_small', xa + 1.15, y + 0.84, -10 + EXTW + 0.2)


def private_rooms(R):
    P = R.P
    y = F1
    # 「听涛」
    R.ring(11.6, -5.5, y)
    P('pendant_cluster_small', 11.6, C1, -5.5)
    P('sideboard', 11.5, y, -10 + EXTW + 0.24, 0)
    P('table_lamp_brass', 10.8, y + 0.805, -9.6)
    P('vase_table_b', 12.2, y + 0.805, -9.6)
    P('tv', 7 + WALL, y + 1.75, -7.2, 90)
    P('console_wood', 7 + WALL + 0.2, y, -7.2, 90)
    P('art_4', 11.6, y + 1.9, -1 - WALL, 180)
    P('plant_fig', 15.2, y, -1.8)
    P('armchair_leather', 8.0, y, -1.9, 150)
    R.spots((9.0, 14.2), (-8.2, -2.8), C1, 'downlight_soft')
    P('switch', 7 + WALL, y + 1.2, -3.8, 90)
    # 「观海」
    R.ring(11.6, 3.6, y)
    P('pendant_cluster_small', 11.6, C1, 3.6)
    P('sofa2', 7 + WALL + 0.52, y, 6.3, 90)
    P('side_table_wood', 7.6, y, 7.5)
    P('art_1', 11.6, y + 1.9, -1 + WALL, 0)
    P('sideboard_walnut', 14.6, y, -1 + WALL + 0.24, 0)
    P('table_lamp', 14.6, y + 0.8, -0.7)
    P('plant_palm', 15.2, y, 7.3)
    R.spots((9.0, 14.2), (1.0, 6.2), C1, 'downlight_soft')
    P('switch', 7 + WALL, y + 1.2, 2.8, 90)
    # sea balcony
    for x in (6.45, 8.65, 14.5):          # against the piers: the way out of each glass door stays free
        P('bistro_table', x, y, 9.3, o=1)
        P('terrace_chair', x - 0.62, y, 9.3, 90, o=1)
        P('terrace_chair', x + 0.62, y, 9.3, -90, o=1)
        R.top(x - 0.36, 8.94, x + 0.36, 9.66, y + 0.72, 'rest')
    P('lantern', 15.8, y, 10.1, o=1)
    P('lantern', 0.9, y, 10.1, o=1)


# ====================================================================== second floor
def lounge(R):
    P = R.P
    y = F2
    z0 = -10 + EXTW
    P('bar_back_long', 13.3, y, z0)
    P('bar_back', 9.3, y, z0)
    P('bar_counter_long', 13.2, y, -7.9)
    P('bar_counter', 9.2, y, -7.9)
    R.bar(7.7, 15.7, -7.9, y, stools=8)
    P('beer_taps', 12.0, y + 1.1, -8.0, 180)
    P('till', 8.2, y + 1.1, -8.0, 180)
    for x in (8.6, 10.6, 12.6, 14.6):
        P('pendant_dome', x, C2 - 0.0, -7.75)
    P('menu_bar', 7 + WALL, y + 1.9, -6.2, 90)
    # sofas by the north window
    P('sofa3', -2.6, y, -9.1, 0)
    P('sofa2', -5.6, y, -6.9, 90)
    P('armchair', 0.2, y, -6.9, -80)
    P('armchair', -1.2, y, -5.1, 180)
    P('coffee_table', -2.6, y, -6.9)
    P('tray_set', -2.6, y + 0.36, -6.9, 30)
    P('rug_big', -2.6, y + 0.002, -7.0)
    P('floor_lamp_tripod', -6.6, y, -9.2)
    P('plant_palm_big', 2.2, y, -9.1)
    P('pendant_cluster_small', -2.6, C2, -6.9)
    # piano between the sofas and the tea tables
    P('piano', -4.6, y, 0.4, 150)
    P('rug_sand', -4.6, y + 0.002, 0.2, 60)
    # tea tables along the south glass
    for x in (0.4, 6.9, 13.1):          # clear of the sliding door between the last two
        R.round4(x, 0.9, y, chair='rest_chair_navy', table='round_table')
        P('setting_round4', x, y + 0.74, 0.9, 45)
        P('pendant_rattan', x, C2, 0.9)
    for x in (9.6, 12.8):
        R.two(x, -3.6, y, along='x', table='table2_marble', chair='rest_chair_navy', setting='setting2_cafe')
    P('plant_fig', 15.2, y, 2.2)
    P('plant_paradise', -7.2, y, 2.3)
    P('sculpture', 4.0, y, 2.0)
    R.spots((-6.0, 1.0), (-2.4,), C2, 'downlight_soft')
    R.spots((8.6, 11.6, 14.6), (-5.0,), C2, 'downlight_soft')
    P('switch', CX0 - WALL, y + 1.2, -5.0, -90)
    P('art_6', CX0 - WALL, y + 1.8, -8.2, -90)


def terraces(R):
    P = R.P
    y = F2 + 0.03
    # west terrace under the pergola
    P('sofa_outdoor', -12.3, y, -8.4, 0, o=1)
    P('sofa_outdoor', -14.9, y, -5.8, 90, o=1)
    P('outdoor_chair', -9.9, y, -5.6, -90, o=1)
    P('outdoor_coffee', -12.3, y, -5.9, o=1)
    P('outdoor_rug', -12.3, y + 0.002, -6.0, o=1)
    P('fire_pit', -12.3, y, -1.2, o=1)
    for a in range(5):
        ang = math.radians(-70 + a * 70)
        P('outdoor_chair', -12.3 + math.sin(ang) * 1.6, y, -1.2 + math.cos(ang) * 1.6, math.degrees(ang) + 180, o=1)
    P('sun_lounger', -14.8, y, 5.6, 0, o=1)
    P('sun_lounger', -13.2, y, 5.6, 0, o=1)
    P('side_table_wood', -14.0, y, 4.9, o=1)
    P('planter_box', -9.2, y, 7.7, 0, o=1)
    P('planter_box', -11.2, y, 7.7, 0, o=1)
    P('lantern_big', -15.6, y, -9.6, o=1)
    P('lantern', -8.8, y, 2.4, o=1)
    # south terrace: bistro tables along the rail
    for x in (-5.4, -1.8, 1.8, 5.4, 9.0, 12.6):
        P('bistro_table', x, y, 6.2, o=1)
        P('terrace_chair', x - 0.62, y, 6.2, 90, o=1)
        P('terrace_chair', x + 0.62, y, 6.2, -90, o=1)
        R.top(x - 0.36, 5.84, x + 0.36, 6.56, y + 0.72, 'bar')
    for x in (-3.6, 3.6, 10.8):
        P('lantern', x, y, 7.6, o=1)
    P('plant_palm_big', 15.4, y, 7.4, o=1)


def roof(R, v):
    P = R.P
    y = RF
    # bar under the pergola
    P('bar_counter_oak_long', 12.2, y, -7.4, 0, o=1)
    R.bar(10.0, 14.4, -7.4, y, stools=5, o=1)
    P('bbq', 12.2, y, -9.6, 0, o=1)
    P('beer_taps', 13.4, y + 1.1, -7.5, 180, o=1)
    P('string_lights', 8.2, y + 2.75, -4.3, 0, o=1)
    P('string_lights', 8.2, y + 2.75, -7.2, 0, o=1)
    P('sign_bar', 12.2, y + 2.35, -10.05, 0, o=1)
    # loungers along the sea side
    for x in (-6.8, -5.2, -3.0, -1.4):
        P('sun_lounger' if x in (-6.8, -3.0) else 'sun_lounger_plain', x, y, 1.9, 0, o=1)
    P('side_table_wood', -6.0, y, 1.3, o=1)
    P('side_table_wood', -2.2, y, 1.3, o=1)
    P('umbrella_teal', -4.1, y, 2.9, o=1)
    # fire pit and sofas
    P('fire_pit', -3.6, y, -5.4, o=1)
    P('sofa_outdoor', -3.6, y, -7.6, 0, o=1)
    P('sofa_outdoor', -6.2, y, -5.4, 90, o=1)
    P('outdoor_chair', -1.2, y, -5.0, -90, o=1)
    P('outdoor_chair', -3.2, y, -3.2, 180, o=1)
    # tables
    for (x, z, c) in ((3.4, 0.9, 'parasol_set_teal'), (8.2, 0.9, 'parasol_set'), (13.0, 0.9, 'parasol_set_coral')):
        P(c, x, y, z, o=1)
        for i in range(4):
            a = math.radians(45) + i * math.pi / 2
            P('terrace_chair', x + math.sin(a) * 0.88, y, z + math.cos(a) * 0.88, math.degrees(a) + 180, o=1)
        R.top(x - 0.55, z - 0.55, x + 0.55, z + 0.55, y + 0.745, 'bar', True)
    P('telescope', 15.6, y, 2.8, 20, o=1)
    for (x, z, n) in ((-7.8, -9.8, 'plant_palm_big'), (-7.8, 3.0, 'plant_bamboo'), (2.2, -9.8, 'plant_bamboo'), (15.8, -3.2, 'plant_bamboo')):
        P(n, x, y, z, o=1)
    P('planter_box', 0.0, y, 3.3, 0, o=1)
    P('planter_box', 5.8, y, 3.3, 0, o=1)
    P('planter_box', 10.6, y, 3.3, 0, o=1)
    # in the stair pavilion
    P('sconce', CX0 + 0.155, y + 1.9, -6.4, 90)
    P('lantern', A1 - 1.2, y, -4.25, o=1)
    # the name again, facing the sea: on posts above the lounge roof would hide the view, so it hangs on the cornice below
    P('sign_rest', -5.0, F2 - 0.75, 8.52, 0, o=1)
