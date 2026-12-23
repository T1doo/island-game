"""Villa D, furnishing. Coordinates as in villa_d.py (x right, z towards the sea, metres).

`P(name, x, y, z, yaw)`: yaw in degrees, 0 = the item's front faces +z, 90 = +x, -90 = -x, 180 = -z.
"""
FB, F0, F1, F2 = -3.6, 0.0, 3.6, 7.2
CB, C0, C1, C2 = -0.3, 3.3, 6.9, 10.5


def furnish(v):
    P = v.put

    def O(*a, **k):          # out of doors: the sun casts its shadow
        P(*a, o=1, **k)
    cinema(P)
    games(P)
    gym_spa(P)
    hall(P)
    great_room(P)
    kitchen(P)
    library(P)
    suites(P)
    lounge(P)
    master(P)
    garden(O)
    terraces(O)


# ---------------------------------------------------------------- garden level
def cinema(P):
    y = FB
    P('tv', -7.0, y + 1.75, -8.835, 0)
    P('media_console', -7.0, y, -8.6, 0)
    P('speaker', -8.25, y + 0.55, -8.6)
    P('speaker', -5.75, y + 0.55, -8.6)
    P('rug_big', -7.0, y + 0.014, -6.3)
    P('sofa4', -7.0, y, -5.6, 180)
    P('sofa3_grey', -7.0, y, -3.75, 180)
    P('coffee_table_rect', -7.0, y, -7.0)
    P('tray_set', -7.0, y + 0.36, -7.0, 20)
    P('pouf', -5.0, y, -7.0)
    P('side_table_black', -8.95, y, -5.6)
    P('table_lamp_black', -8.95, y + 0.52, -5.6)
    P('sconce', -9.875, y + 2.0, -7.2, 90)
    P('sconce', -9.875, y + 2.0, -4.2, 90)
    P('sconce', -4.085, y + 2.0, -7.2, -90)
    P('art_7', -4.085, y + 1.7, -5.0, -90)
    P('downlight_soft', -7.0, CB - 0.05, -4.3)
    P('downlight_soft', -7.0, CB - 0.05, -7.6)
    P('switch', -5.75, y + 1.2, -2.685, 180)


def games(P):
    y = FB
    P('billiard_table', -6.6, y + 0.012, 1.0, 0)
    P('billiard_lamp', -6.6, CB, 1.0, 0)
    P('bookshelf_low', -9.7, y, 1.0, 90)
    P('globe', -9.7, y + 0.82, 0.6)
    P('books_stack', -9.7, y + 0.82, 1.4, 70)
    P('art_4', -9.875, y + 1.75, 1.0, 90)
    P('armchair_leather', -9.2, y, -1.8, 40)
    P('armchair_leather', -9.2, y, 3.9, 140)
    P('side_table_black', -9.55, y, 3.05)
    P('rug_big', -2.9, y + 0.014, 1.6)
    P('armchair', -4.0, y + 0.012, 1.6, 90)
    P('armchair', -1.8, y + 0.012, 1.6, -90)
    P('coffee_table', -2.9, y + 0.012, 1.6)
    P('books_stack', -2.8, y + 0.372, 1.7, 20)
    P('pendant_rattan', -2.9, CB, 1.6)
    # a small bar in the corner by the arch
    P('bar_counter', 1.0, y + 0.012, -0.9, 0)
    P('back_bar', 1.0, y, -2.35, 0)
    for x in (0.3, 1.0, 1.7):
        P('bar_stool', x, y + 0.012, -0.2, 180)
    P('round_table', -0.6, y + 0.012, 3.4)
    P('desk_chair_simple', -1.5, y + 0.012, 3.4, 90)
    P('desk_chair_simple', 0.3, y + 0.012, 3.4, -90)
    P('tray_set', -0.6, y + 0.752, 3.4)
    P('plant_fig', -4.5, y, -2.1)
    P('plant_snake', 2.15, y, 4.5)
    P('pendant_black', -0.6, CB, 3.4)
    for (x, z) in ((-3.0, -1.6), (0.6, -1.4), (-3.4, 3.6), (-9.0, 3.6)):
        P('downlight_soft', x, CB, z)
    P('sconce', -3.915, y + 2.0, -5.0, 90)
    P('switch', -4.3, y + 1.2, -2.515, 0)
    # wine cellar
    P('wine_wall', 1.3, y, -8.82, 0)
    P('wine_wall', 3.49, y, -6.0, -90)
    P('wine_wall', -0.89, y, -6.0, 90)
    P('round_table', 1.3, y, -5.6)
    P('tray_set', 1.3, y + 0.74, -5.6, 40)
    P('bar_stool', 0.5, y, -5.3, 110)
    P('bar_stool', 2.1, y, -5.3, -110)
    P('iron_lantern', 1.3, CB, -5.6)
    P('urn', 3.1, y, -3.3)
    P('urn', -0.55, y, -3.3)


def gym_spa(P):
    y = FB
    P('treadmill', 4.2, y, 3.0, 0)
    P('treadmill', 5.4, y, 3.0, 0)
    P('dumbbell_rack', 5.0, y, -2.2, 0)
    P('yoga_mat', 7.4, y + 0.012, 1.2, 0)
    P('yoga_mat_b', 8.6, y + 0.012, 1.2, 0)
    P('exercise_ball', 9.3, y, -0.9)
    P('bench', 3.7, y, -2.2, 0)
    P('mirror_wide', 9.88, y + 1.5, 1.2, -90)
    P('mirror_wide', 9.88, y + 1.5, 3.2, -90)
    P('towel_roll_basket', 3.05, y, 4.4)
    P('plant_palm', 9.0, y, 4.0)
    P('tv_small', 3.9, y + 1.8, -2.475, 0)
    for (x, z) in ((4.6, 2.6), (8.0, 1.2), (5.0, -1.2)):
        P('downlight_soft', x, CB, z)
    P('switch', 2.685, y + 1.2, 0.8, 90)
    # spa: sauna benches, tub, shower
    P('bathtub', 6.8, y, -7.9, 0)
    P('plant_paradise', 5.7, y, -8.4)
    P('side_table_wood', 5.75, y, -7.3)
    P('towel_stack', 5.75, y + 0.46, -7.3)
    P('shower', 9.1, y, -8.26, 0)
    P('chaise', 8.9, y, -4.4, 180)
    P('towel_roll_basket', 8.0, y, -3.3)
    P('vanity_oak', 3.94, y, -5.0, 90)
    P('mirror', 3.685, y + 1.55, -5.0, 90)
    P('bench', 3.95, y, -7.2, 90)
    P('towel_rail', 9.875, y, -6.3, -90)
    P('bath_mat', 7.9, y + 0.014, -7.4, 90)
    P('downlight_soft', 6.0, CB, -4.4)
    P('downlight', 7.9, CB, -6.8)
    P('sconce', 9.875, y + 1.9, -4.4, -90)
    P('switch', 5.35, y + 1.2, -2.685, 180)


# ---------------------------------------------------------------- ground floor
def hall(P):
    P('rug_runner', -5.2, 0.014, -7.2)
    P('console_wood', -6.94, 0, -8.2, 90)
    P('mirror_hall', -7.115, 1.65, -8.2, 90)
    P('table_lamp_brass', -6.94, 0.82, -7.6)
    P('vase_table', -6.94, 0.82, -8.8)
    P('bench_cushion', -6.92, 0, -3.9, 90)
    P('plant_fig', -4.5, 0, -10.4)
    P('iron_lantern', -5.6, C0, -6.6)
    P('downlight_soft', -5.2, C0, -9.8)
    P('downlight_soft', -2.4, C0, -10.0)
    P('switch', -7.115, 1.2, -10.4, 90)
    P('art_2', -1.085, 1.75, -9.2, -90)
    # powder room
    P('vanity_oak', 2.26, 0, -9.6, -90)
    P('mirror', 2.515, 1.55, -9.6, -90)
    P('toilet', 0.8, 0, -7.98, 180)
    P('towel_rail', 2.515, 0, -8.4, -90)
    P('plant_small', 2.3, 0.86, -9.1)
    P('downlight', 0.8, C0, -9.4)
    # bar niche behind the living room
    P('bookshelf_oak', -0.3, 0, -7.35, 0)
    P('bookshelf_oak', 0.95, 0, -7.35, 0)
    P('kitchen_drawers', -0.66, 0, -4.6, 90)
    P('kettle_set', -0.66, 0.92, -4.6, 90)
    P('armchair_leather', 1.8, 0, -6.6, -30)
    P('pouf', 1.4, 0, -5.4)
    P('floor_lamp_tripod', 2.2, 0, -7.2)
    P('art_8', 2.515, 1.7, -5.4, -90)
    P('downlight_soft', 0.8, C0, -5.2)


def great_room(P):
    # fire on the west wall, the television beside it
    P('hearth_fire', -11.0, 0.3, -0.3, 90, 0.8)
    P('vase_table_b', -11.14, 1.36, 0.35)
    P('books_stack', -11.14, 1.36, -0.95, 80)
    P('art_1', -11.195, 2.3, -0.3, 90)
    P('rug_big', -7.6, 0.002, 0.6, 90)
    P('sofa4', -5.7, 0, 0.6, -90)
    P('sofa3', -8.0, 0, 3.0, 180)
    P('sofa2', -8.2, 0, -1.7, 0)
    P('coffee_table', -7.9, 0, 0.6)
    P('tray_set', -7.8, 0.36, 0.6, 30)
    P('art_4', -9.3, 1.85, -2.915, 0)
    P('art_8', -11.845, 1.85, 2.2, 90)
    P('side_table', -6.2, 0, 2.9)
    P('table_lamp', -6.2, 0.52, 2.9)
    P('floor_lamp', -10.7, 0, 1.9, -30)
    P('plant_palm_big', -10.6, 0, 3.6)
    P('log_stack_low', -11.0, 0, -2.4, 90)
    P('console_wood', -4.98, 0, 0.6, 90)
    P('sculpture', -4.98, 0.82, 0.6, 90)
    P('vase_table', -4.98, 0.82, 1.2)
    P('tv', -2.5, 1.62, -2.875, 0)
    P('media_console', -2.5, 0, -2.66, 0)
    P('vase_table_b', -3.4, 0.55, -2.66)
    P('lounge_chair', -2.9, 0, 0.9, 170)
    P('armchair', -1.0, 0, 0.7, -160)
    P('side_table_wood', -1.9, 0, 1.2)
    P('piano', 0.9, 0, 2.9, -160)
    P('iron_lantern', -7.8, C0, 0.6)
    for (x, z) in ((-3.0, 3.6), (1.0, -1.0), (-9.8, -1.8), (1.0, 3.8), (-5.0, -2.0)):
        P('downlight_soft', x, C0 - 0.0, z)
    P('switch', -4.3, 1.2, -2.915, 0)
    # dining
    P('rug_dining', 7.2, 0.002, 1.0)
    P('dining_table', 7.2, 0, 1.0)
    P('tableware', 7.2, 0.76, 1.0)
    for x in (6.25, 7.2, 8.15):
        P('dining_chair_leather', x, 0, 1.0 - 0.78, 0)
        P('dining_chair_leather', x, 0, 1.0 + 0.78, 180)
    P('dining_chair_leather', 5.48, 0, 1.0, 90)
    P('dining_chair_leather', 8.92, 0, 1.0, -90)
    P('pendant_linear', 7.2, C0, 1.0)
    P('sideboard', 11.55, 0, 0.75, -90)
    P('table_lamp_black', 11.55, 0.805, 0.1)
    P('fruit_bowl', 11.55, 0.805, 1.1)
    P('urn_white', 4.5, 0, 4.4)
    P('plant_palm', 3.3, 0, -2.3)
    P('plant_paradise', 11.3, 0, 4.2)
    P('plant_fig', 11.3, 0, -2.3)
    P('art_6', 2.68 - 0.18 + 0.2, 1.75, -2.915, 0)
    P('downlight_soft', 10.4, C0, 3.6)
    P('downlight_soft', 4.2, C0, 3.6)
    for x in (-11.2, 11.4):
        P('curtain_low', x, 0, 4.82, 180)


def kitchen(P):
    z = -10.53
    x = 3.0
    for name, w in (('kitchen_drawers', 0.9), ('kitchen_base_long', 1.8), ('kitchen_sink', 1.4), ('kitchen_base_long', 1.8), ('kitchen_hob', 1.2), ('kitchen_drawers', 0.9)):
        P(name, x + w / 2, 0.012, z, 0)
        x += w
    P('hood', 9.5, 1.95, -10.845, 0)
    P('kettle_set', 4.6, 0.932, z + 0.02)
    P('bottles', 7.9, 0.932, z - 0.1)
    P('fruit_bowl', 3.4, 0.932, z)
    P('plant_small_b', 10.6, 0.932, z)
    P('fridge', 3.03, 0.012, -8.6, 90)
    P('kitchen_tall', 3.03, 0.012, -7.5, 90)
    P('pantry_shelf', 2.9, 0.012, -5.6, 90)
    P('kitchen_island', 7.0, 0.012, -7.5, 0)
    P('tray_set', 6.2, 0.95, -7.4)
    for x in (5.95, 6.65, 7.35, 8.05):
        P('bar_stool', x, 0.012, -6.73, 180)
    for x in (6.1, 7.0, 7.9):
        P('pendant_dome', x, C0, -7.5)
    P('round_table', 10.4, 0.012, -5.2)
    for (dx, dz, a) in ((0, -0.8, 0), (0, 0.8, 180), (-0.8, 0, 90)):
        P('dining_chair', 10.4 + dx, 0.012, -5.2 + dz, a)
    P('vase_table', 10.4, 0.752, -5.2)
    P('pendant_rattan', 10.4, C0, -5.2)
    P('art_3', 11.845, 1.75, -4.4, -90)
    for (x, z) in ((4.4, -9.4), (7.0, -9.4), (9.6, -9.4), (4.4, -5.0), (7.6, -4.6)):
        P('downlight_soft', x, C0, z)
    P('switch', 2.685, 1.2, -3.6, 90)


def library(P):
    P('rug', -9.7, 0.002, -7.0)
    P('bookshelf_wide', -9.6, 0, -3.27, 180)
    P('bookshelf', -7.46, 0, -9.6, -90)
    P('bookshelf', -7.46, 0, -7.75, -90)
    P('desk', -9.6, 0, -8.4, 0)
    P('office_chair', -9.6, 0, -9.3, 0)
    P('laptop', -9.6, 0.76, -8.4, 180)
    P('desk_lamp', -10.2, 0.76, -8.5, 30)
    P('globe', -8.95, 0.76, -8.45)
    P('armchair_leather', -10.7, 0, -5.2, 60)
    P('ottoman', -9.7, 0, -5.7, 60)
    P('floor_lamp', -11.3, 0, -4.2, 40)
    P('side_table_wood', -11.2, 0, -6.1)
    P('plant_snake', -11.4, 0, -10.3)
    P('pendant_cluster_small', -9.6, C0 - 0.16, -7.0)
    P('art_8', -7.285, 1.75, -3.9, -90)
    P('downlight_soft', -8.6, C0, -4.6)
    P('downlight_soft', -9.6, C0, -9.8)
    P('switch', -7.285, 1.2, -4.6, -90)


# ---------------------------------------------------------------- first floor
def suites(P):
    y = F1
    for s, bed, lamp, chair in ((-1, 'bed_king', 'table_lamp_brass', 'armchair_white'), (1, 'bed_queen_coral', 'table_lamp', 'armchair')):
        e = 11.845 * s
        a = -90 * s                                     # an item on the outer wall looks into the room
        P('rug_bed_big' if s < 0 else 'rug_bed', 9.3 * s, y + 0.002, -2.0, 90)
        P(bed, 10.65 * s, y, -0.9 - 1.1, a)
        for z in (-3.55, -0.45):
            P('nightstand' if s < 0 else 'nightstand_oak', 11.55 * s, y, z, a)
            P(lamp, 11.55 * s, y + 0.5, z)
        P(chair, 5.6 * s if s < 0 else 5.0, y, -0.1 if s < 0 else 0.1, 90 if s > 0 else -90)
        P('wardrobe_walnut', 8.9 * s if s < 0 else 5.4, y, -4.6, 0)
        P('pendant_rattan', 8.4 * s, C1, -2.0)
        P('downlight_soft', 6.0 * s, C1, -3.4)
        P('downlight_soft', 8.6 * s, C1, 0.2)
    P('art_4', -10.2, y + 1.9, -4.915, 0)
    P('art_1', 10.0, y + 1.9, -4.915, 0)
    P('dresser', -4.94, y, -3.4, -90)
    P('tv_small', -4.685, y + 1.6, -3.4, -90)
    P('dresser', 4.34, y, -3.4, 90)
    P('tv_small', 4.085, y + 1.6, -3.4, 90)
    P('bed_bench', -8.85, y, -2.0, 90)
    P('side_table_wood', -5.6, y, -0.75)
    P('plant_fig_small', -11.4, y, 0.5)
    P('plant_paradise', 11.4, y, 0.5)
    for x in (-10.85, -5.85, 5.8, 10.7):
        P('curtain_low', x, y, 0.82, 180)
    P('switch', -4.685, y + 1.2, -2.3, -90)
    P('switch', 4.085, y + 1.2, -2.3, 90)
    # west bath
    P('bathtub', -10.9, y, -7.6, 0)
    P('side_table_wood', -10.1, y, -6.2)
    P('towel_stack', -10.1, y + 0.46, -6.2)
    P('vanity_double', -8.6, y, -5.34, 180)
    P('mirror_wide', -8.6, y + 1.6, -5.085, 180)
    P('shower', -5.55, y, -10.2, 0)
    P('toilet', -7.6, y, -10.45, 0)
    P('towel_rail', -4.685, y, -8.4, -90)
    P('bath_mat', -9.8, y + 0.014, -7.6, 90)
    P('laundry_basket', -5.1, y, -7.4)
    P('plant_paradise', -11.3, y, -10.4)
    P('downlight', -8.6, C1, -6.4)
    P('downlight_soft', -7.0, C1, -9.2)
    P('switch', -7.7, y + 1.2, -5.085, 180)
    # east bath
    P('bathtub', 10.9, y, -7.6, 180)
    P('side_table_wood', 10.1, y, -6.2)
    P('towel_stack', 10.1, y + 0.46, -6.2)
    P('vanity_oak', 9.0, y, -5.34, 180)
    P('mirror', 9.0, y + 1.55, -5.085, 180)
    P('shower_w', 4.95, y, -10.2, 0)
    P('toilet', 6.7, y, -10.45, 0)
    P('towel_rail', 4.085, y, -7.0, 90)
    P('bath_mat', 9.8, y + 0.014, -7.6, 90)
    P('plant_snake', 11.3, y, -10.3)
    P('downlight', 8.6, C1, -6.4)
    P('downlight_soft', 6.4, C1, -9.2)
    P('switch', 8.0, y + 1.2, -5.085, 180)


def lounge(P):
    y = F1
    P('rug', 2.4, y + 0.002, -0.7)
    P('sofa2', 2.9, y, 0.3, 180)
    P('coffee_table', 2.6, y, -0.85)
    P('tray_set', 2.7, y + 0.36, -0.85, 20)
    P('sconce', -4.515, y + 2.0, -4.6, 90)
    P('sconce', -1.085, y + 2.0, -7.6, -90)
    P('bench_cushion', -2.0, y, -10.6, 0)
    P('plant_fig', -4.0, y, -10.3)
    P('art_2', -4.515, y + 1.75, -8.0, 90)
    P('art_6', -4.515, y + 1.75, -5.6, 90)
    P('console_wood', -4.36, y, -0.2, 90)
    P('vase_table', -4.36, y + 0.82, 0.1)
    P('table_lamp', -4.36, y + 0.82, -0.6)
    P('art_1', -4.515, y + 1.85, -0.2, 90)
    P('armchair', 1.2, y, -0.35, 75)
    P('downlight_soft', 1.6, C1, -0.8)
    P('downlight_soft', -2.4, C1, -1.4)
    P('downlight_soft', -3.4, C1, -9.6)
    P('switch', -4.515, y + 1.2, -2.6, 90)
    # study
    P('desk_plain', 1.4, y, -10.5, 0)
    P('desk_chair_simple', 1.4, y, -9.9, 180)
    P('monitor', 1.4, y + 0.76, -10.55, 0)
    P('desk_lamp', 0.8, y + 0.76, -10.5, -30)
    P('bookshelf', -0.74, y, -7.0, 90)
    P('bookshelf', -0.74, y, -5.1, 90)
    P('daybed', 2.85, y, -6.4, -90)
    P('rug_sand', 0.9, y + 0.002, -7.4, 90)
    P('floor_lamp_tripod', 3.5, y, -8.2)
    P('plant_paradise', 3.4, y, -10.4)
    P('art_7', 3.88, y + 1.8, -6.4, -90)
    P('pendant_cluster_small', 1.2, C1, -7.4)
    P('downlight_soft', 1.4, C1, -4.4)
    P('switch', 0.35, y + 1.2, -3.085, 180)


# ---------------------------------------------------------------- second floor
def master(P):
    y = F2
    P('rug_bed_big', 4.2, y + 0.002, -7.4)
    P('bed_king', 4.2, y, -9.7, 0)
    P('nightstand', 2.6, y, -10.55)
    P('nightstand', 5.8, y, -10.55)
    P('table_lamp_brass', 2.6, y + 0.5, -10.55)
    P('table_lamp_brass', 5.8, y + 0.5, -10.55)
    P('bed_bench', 4.2, y, -8.2)
    P('dresser', -0.66, y, -6.4, 90)
    P('tv_small', -0.915, y + 1.6, -6.4, 90)
    P('vase_table', -0.66, y + 0.86, -5.9)
    P('rug', 3.4, y + 0.002, -3.0)
    P('sofa3', 3.4, y, -4.6, 0)
    P('coffee_table', 3.4, y, -3.0)
    P('tray_set', 3.5, y + 0.36, -3.0, 30)
    P('lounge_chair', 5.7, y, -3.0, -80)
    P('floor_lamp', 5.5, y, -5.0, -150)
    P('plant_palm', 7.0, y, -5.9)
    P('plant_fig', 0.0, y, -10.3)
    P('art_4', -0.915, y + 1.9, -8.2, 90)
    P('curtain_low', -0.75, y, -1.18, 180)
    P('pendant_cluster_small', 4.2, C2, -7.2)
    P('downlight_soft', 1.2, C2, -9.4)
    P('downlight_soft', 6.6, C2, -3.0)
    P('downlight_soft', 1.2, C2, -2.4)
    P('switch', -0.915, y + 1.2, -9.2, 90)
    # dressing passage
    P('open_wardrobe_s', -2.04, y, -2.6, 0)         # clear of the bathroom door: with the wide one nobody could squeeze out
    P('downlight_soft', -2.4, C2, -1.7)
    # landing
    P('bench', -2.4, y, -10.65, 0)
    P('sconce', -3.915, y + 2.0, -9.6, 90)
    P('iron_lantern_long', -2.0, C2, -5.6)
    # bath below the high window
    P('bathtub', -7.05, y, -4.3, 0)
    P('side_table_wood', -7.3, y, -5.6)
    P('towel_stack', -7.3, y + 0.46, -5.6)
    P('vanity_double', -4.34, y, -6.6, -90)
    P('mirror_wide', -4.085, y + 1.6, -6.6, -90)
    P('shower', -4.95, y, -10.2, 0)
    P('toilet', -7.0, y, -10.45, 0)
    P('towel_rail', -4.085, y, -8.6, -90)
    P('bath_mat', -5.9, y + 0.014, -4.3, 90)
    P('plant_paradise', -7.4, y, -2.0)
    P('laundry_basket', -7.5, y, -8.8)
    P('downlight', -5.6, C2, -6.6)
    P('downlight_soft', -6.0, C2, -2.8)
    P('switch', -4.085, y + 1.2, -3.2, -90)


# ---------------------------------------------------------------- out of doors
def garden(P):
    y = FB
    # arcade below: cool seats in the shade, a fountain at the end
    P('sofa_outdoor', -6.0, y, 6.0, 0)
    P('outdoor_coffee', -6.0, y, 7.2)
    P('outdoor_chair', -8.0, y, 7.0, 60)
    P('wall_fountain', 10.4, y, 5.16, 0)
    P('lemon_pot', 9.0, y, 5.6)
    P('lemon_pot', 11.5, y, 6.0)
    P('urn', -11.4, y, 5.6)
    for (x, f, c) in ((-8.0, FB, CB), (0.0, FB, CB), (8.0, FB, CB), (-8.0, F0, C0), (0.0, F0, C0), (8.0, F0, C0)):
        P('iron_lantern', x, c, 6.8)
    # the pool
    for i, x in enumerate((-6.6, -5.5, -2.4, -1.3, 1.8, 2.9)):
        P('sun_lounger' if i % 2 == 0 else 'sun_lounger_plain', x, y, 10.35, 0)
    P('umbrella', -3.95, y, 10.0)
    P('umbrella', 0.25, y, 10.0)
    P('side_table_wood', -3.3, y, 9.6)
    P('side_table_wood', 0.9, y, 9.6)
    P('pool_ladder', 3.4, y, 12.2, 0)
    P('towel_roll_basket', 4.6, y, 10.6)
    P('daybed', -9.6, y + 0.02, 11.6, 90)
    P('daybed', -9.6, y + 0.02, 15.0, 90)
    P('lantern_big', -9.0, y + 0.02, 17.8)
    for (x, z) in ((-8.7, 18.45), (4.7, 18.45), (11.6, 18.6)):
        P('cypress_pot', x, y, z)
    P('fire_pit', 9.6, y, 11.0)
    P('outdoor_rug', 9.4, y + 0.004, 11.0, 90)
    P('sofa_outdoor', 7.6, y, 11.0, 90)
    P('outdoor_chair', 9.6, y, 12.8, 180)
    P('outdoor_chair', 9.6, y, 9.4, 0)
    P('lemon_pot', 6.2, y, 18.4)
    P('lantern', 5.6, y, 12.6)
    # loggia
    P('outdoor_chair', -9.6, F0, 6.4, 20)
    P('outdoor_chair', -7.8, F0, 6.4, -20)
    P('bistro_table', -8.7, F0, 7.1)
    P('sofa_outdoor', 0.0, F0, 5.8, 0)
    P('outdoor_coffee', 0.0, F0, 7.1)
    P('lemon_pot', -3.0, F0, 5.7)
    P('lemon_pot', 3.4, F0, 5.7)
    P('urn', 7.8, F0, 5.6)
    # forecourt: cypresses by the gate, bougainvillea by the door
    P('cypress_pot', -7.6, F0, -14.0)
    P('cypress_pot', -2.6, F0, -14.0)
    P('bougainvillea', -7.55, F0, ZW, 180)
    P('bougainvillea', -2.95, F0, ZW, 180)
    P('sconce', -6.35, F0 + 2.0, ZW, 180)
    P('sconce', -4.05, F0 + 2.0, ZW, 180)
    P('bench', 4.9, F0, -11.5, 180)
    P('outdoor_chair', 8.2, F0, -13.0, 160)
    P('outdoor_chair', 6.4, F0, -13.0, -160)
    P('bistro_table', 7.3, F0, -13.3)
    P('lemon_pot', 11.2, F0, -13.7)
    P('urn', 0.6, F0, -13.8)


ZW = -11.155


def terraces(P):
    y = F1
    # below the pergola: a long table; west: lounge around a fire bowl
    P('outdoor_table', 7.8, y, 4.5)
    for x in (7.0, 7.8, 8.6):
        P('outdoor_dining_chair', x, y, 4.5 - 0.72, 0)
        P('outdoor_dining_chair', x, y, 4.5 + 0.72, 180)
    P('fruit_bowl', 7.8, y + 0.76, 4.5)
    P('bougainvillea_top', 6.4, y + 2.9, 3.2)
    P('bougainvillea_top', 9.4, y + 2.9, 5.6)
    P('outdoor_rug', -7.6, y + 0.004, 5.0)
    P('sofa_outdoor', -7.6, y, 3.4, 0)
    P('fire_pit', -7.6, y, 5.2)
    P('outdoor_chair', -9.7, y, 5.2, 80)
    P('outdoor_chair', -5.5, y, 5.2, -80)
    P('sun_lounger', -2.2, y, 6.6, 0)
    P('sun_lounger_plain', -1.1, y, 6.6, 0)
    P('sun_lounger', 1.2, y, 6.6, 0)
    P('sun_lounger_plain', 2.3, y, 6.6, 0)
    P('umbrella', 0.05, y, 6.4)
    P('cypress_pot', -11.3, y, 7.9)
    P('cypress_pot', 11.3, y, 7.9)
    P('lemon_pot', -4.2, y, 1.8)
    P('lemon_pot', 3.3, y, 1.8)
    P('urn', 5.5, y, 1.6)
    P('planter_box', -11.0, y, 1.75, 0)
    P('lantern_big', -4.2, y, 7.9)
    P('lantern', 4.0, y, 7.9)
    P('bougainvillea_white', 11.35, y, 1.155, 0)
    for x in (-3.4, 2.4):
        P('sconce', x, y + 2.0, 1.155, 0)
    # balcony and roof garden above
    y = F2
    P('outdoor_chair', -3.35, y, -0.38, 0)
    P('outdoor_chair', -1.65, y, -0.38, 0)
    P('bistro_table', -2.5, y, -0.35)
    P('telescope', 10.2, y, -0.4, 10)
    P('daybed', 10.4, y, -4.6, 0)
    P('sun_lounger', 9.3, y, -8.4, 0)
    P('sun_lounger_plain', 10.6, y, -8.4, 0)
    P('lemon_pot', 11.4, y, -10.4)
    P('lemon_pot', 8.7, y, -10.4)
    P('cypress_pot', 11.4, y, -2.3)
    P('bougainvillea', 8.155, y, -6.6, 90)
    P('urn', -7.4, y, 0.2)
    P('lemon_pot', -5.0, y, 0.0)
    P('lantern', 8.6, y, 0.4)
    P('sconce', -0.75, y + 2.0, -0.845, 0)
