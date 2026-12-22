"""Villa B, furnishing. Coordinates as in villa_b.py (x right, z towards the sea, metres).

`P(name, x, y, z, yaw)`: yaw in degrees, 0 = the item's front faces +z, 90 = +x, -90 = -x, 180 = -z.
"""
F0, F1, F2 = 0.0, 3.6, 7.2
C0, C1, C2 = 3.3, 6.9, 10.5


def furnish(v):
    P = v.put

    def O(*a, **k):          # out of doors: the sun casts its shadow
        P(*a, o=1, **k)
    hall(P)
    cinema(P)
    living(P)
    dining_kitchen(P)
    guest(P)
    family_floor(P)
    bedrooms(P)
    sky_lounge(P)
    master(P)
    outside(O)


def hall(P):
    P('rug_runner', -7.6, 0.002, -5.4)
    P('console_table', -6.27, 0, -7.4, -90)
    P('mirror_hall', -6.085, 1.65, -7.4, -90)
    P('table_lamp_brass', -6.27, 0.82, -6.95)
    P('vase_table', -6.27, 0.82, -7.85)
    P('bench_cushion', -6.4, 0, -2.85, -90)
    P('plant_fig', -10.3, 0, -8.3)
    P('plant_snake', -6.5, 0, -8.45)
    P('pendant_cluster', -10.1, C2, -4.7)
    P('downlight_soft', -7.6, C0, -3.4)
    P('downlight_soft', -7.6, C0, -8.0)
    P('switch', -6.085, 1.2, -2.5, -90)
    for y in (F1, F2):
        P('sconce', -10.84, y + 2.0, -8.2, 90)
    P('plant_fig_small', -10.3, F1, -8.3)
    P('bench', -7.0, F2, -8.5, 0)
    P('plant_paradise', -9.5, F2, -8.3)
    P('art_8', -6.6, F1 + 1.7, -8.845, 0)


def cinema(P):
    P('tv', -3.5, 1.75, -8.84, 0)
    P('media_console', -3.5, 0, -8.6, 0)
    P('speaker', -4.75, 0.55, -8.6)
    P('speaker', -2.25, 0.55, -8.6)
    P('rug_big', -3.5, 0.014, -5.6)
    P('sofa4', -3.5, 0, -5.0, 180)
    P('sofa3_grey', -3.5, 0, -2.75, 180)
    P('coffee_table_rect', -3.5, 0, -6.5)
    P('tray_set', -3.5, 0.4, -6.5, 20)
    P('pouf', -1.75, 0, -6.6)
    P('pouf', -5.2, 0, -6.9)
    P('side_table_black', -1.55, 0, -4.9)
    P('table_lamp_black', -1.55, 0.52, -4.9)
    P('sconce', -1.085, 2.0, -6.6, -90)
    P('sconce', -5.915, 2.0, -6.6, 90)
    P('art_7', -1.085, 1.7, -3.6, -90)
    P('downlight_soft', -3.5, C0, -3.6)
    P('downlight_soft', -3.5, C0, -7.4)
    P('switch', -5.915, 1.2, -3.3, 90)


def living(P):
    # the stone wall of the cinema carries the television
    P('tv', -3.5, 1.62, -1.91, 0)
    P('media_console', -3.5, 0, -1.66, 0)
    P('vase_table', -4.4, 0.55, -1.66)
    P('books_stack', -2.7, 0.55, -1.66, 30)
    P('rug_big', -3.5, 0.002, 0.7)
    P('sofa4', -3.5, 0, 2.1, 180)
    P('coffee_table', -3.5, 0, 0.6)
    P('tray_set', -3.4, 0.36, 0.6, 30)
    P('armchair', -6.3, 0, 0.5, 80)
    P('armchair', -0.75, 0, 0.6, -80)
    P('side_table', -6.4, 0, 1.6)
    P('table_lamp', -6.4, 0.52, 1.6)
    P('console_wood', -3.5, 0, 2.82, 0)
    P('sculpture', -3.5, 0.82, 2.82)
    P('vase_table_b', -2.6, 0.82, 2.82)
    P('lounge_chair', -9.0, 0, 2.3, 70)
    P('side_table_black', -9.9, 0, 3.2)
    P('plant_small', -9.9, 0.52, 3.2)
    P('floor_lamp', -10.1, 0, 1.2, 100)
    P('plant_palm_big', -10.2, 0, -0.9)
    P('pendant_cluster_small', -3.5, C0, 0.6)
    for x in (-9.0, -6.2, -0.8):
        P('downlight_soft', x, C0, 2.6)
    P('downlight_soft', -6.2, C0, -1.0)


def dining_kitchen(P):
    P('rug_dining', 2.3, 0.002, 1.3)
    P('dining_table', 2.3, 0, 1.3)
    P('tableware', 2.3, 0.76, 1.3)
    for x in (1.35, 2.3, 3.25):
        P('dining_chair', x, 0, 1.3 - 0.78, 0)
        P('dining_chair', x, 0, 1.3 + 0.78, 180)
    P('dining_chair', 0.58, 0, 1.3, 90)
    P('dining_chair', 4.02, 0, 1.3, -90)
    P('pendant_linear', 2.3, C0, 1.3)
    P('sideboard', 5.18, 0, 2.7, -90)
    P('art_3', 5.415, 1.75, 2.7, -90)
    P('table_lamp_black', 5.18, 0.805, 2.05)
    P('fruit_bowl', 5.18, 0.805, 2.9)
    P('plant_paradise', 4.9, 0, -1.2)
    for x in (0.4, 4.2):
        P('downlight_soft', x, C0, 3.2)
        P('downlight_soft', x, C0, -0.6)
    # kitchen: run under the back window, tall units on the cinema wall, island towards the table
    z = -8.53
    x = -0.9
    for name, w in (('kitchen_drawers', 0.9), ('kitchen_sink', 1.4), ('kitchen_base_long', 1.8), ('kitchen_hob', 1.2), ('kitchen_drawers', 0.9)):
        P(name, x + w / 2, 0, z, 0)
        x += w
    P('kettle_set', 4.7, 0.92, z + 0.02)
    P('bottles', 2.0, 0.92, z - 0.1)
    P('plant_small_b', -0.5, 0.92, z)
    P('kitchen_tall', -0.6, 0, -6.0, 90)
    P('fridge', -0.58, 0, -4.85, 90)
    P('kitchen_tall', -0.6, 0, -3.7, 90)
    P('kitchen_island', 2.8, 0, -4.9, 0)
    P('fruit_bowl', 2.0, 0.94, -4.8)
    for x in (1.75, 2.45, 3.15, 3.85):
        P('bar_stool', x, 0, -4.13, 180)
    for x in (1.9, 2.8, 3.7):
        P('pendant_dome', x, C0, -4.9)
    for x in (0.4, 2.6, 4.8):
        P('downlight', x, C0, -8.0)
    P('rug_runner', 2.8, 0.002, -6.7, 90)
    P('switch', 5.415, 1.2, -1.2, -90)


def guest(P):
    P('rug_bed', 8.2, 0.002, 1.5, 90)
    P('bed_queen', 9.62, 0, 1.5, -90)
    P('nightstand_oak', 10.47, 0, 0.35, -90)
    P('nightstand_oak', 10.47, 0, 2.65, -90)
    P('table_lamp', 10.47, 0.5, 0.35)
    P('table_lamp', 10.47, 0.5, 2.65)
    P('wardrobe_small', 5.98, 0, 2.6, 90)
    P('armchair_white', 6.5, 0, -1.1, 40)
    P('art_6', 5.585, 1.75, -0.6, 90)
    P('curtain_low', 10.3, 0, 3.82, 180)
    P('pendant_rattan', 8.0, C0, 1.4)
    P('downlight_soft', 7.0, C0, -0.8)
    P('switch', 5.585, 1.2, 1.7, 90)
    # bathroom
    P('vanity_oak', 5.84, 0, -5.4, 90)
    P('mirror', 5.585, 1.55, -5.4, 90)
    P('shower', 10.1, 0, -8.3, 0)
    P('toilet', 6.9, 0, -8.47, 0)
    P('towel_rail', 10.845, 0, -4.6, -90)
    P('bath_mat', 9.6, 0.002, -7.2)
    P('laundry_basket', 10.4, 0, -2.6)
    P('bathtub', 10.2, 0, -5.6, 90)
    P('side_table_wood', 9.3, 0, -6.6)
    P('towel_stack', 9.3, 0.46, -6.6)
    P('bench', 8.6, 0, -8.55, 0)
    P('plant_paradise', 6.2, 0, -2.7)
    P('downlight', 8.2, C0, -5.4)
    P('downlight_soft', 9.8, C0, -8.0)
    P('switch', 7.8, 1.2, -2.085, 180)


def family_floor(P):
    y = F1
    P('sofa3_grey', -4.2, y, -6.3, 0)
    P('rug', -4.2, y + 0.002, -4.8)
    P('coffee_table_rect', -4.2, y, -4.8)
    P('books_stack', -4.0, y + 0.4, -4.8, 20)
    P('armchair', -1.9, y, -4.9, -75)
    P('pouf', -5.7, y, -4.3)
    P('bench_cushion', -3.6, y, -8.55, 0)
    P('plant_paradise', -5.4, y, -8.4)
    P('tv_small', -4.2, y + 1.55, -2.085, 180)
    P('sideboard_walnut', -4.2, y, -2.33, 180)
    P('vase_table_b', -3.5, y + 0.805, -2.33)
    P('floor_lamp_tripod', -0.2, y, -8.3)
    P('desk_plain', 1.55, y, -8.45, 0)
    P('desk_chair_simple', 1.55, y, -7.85, 180)
    P('laptop', 1.45, y + 0.76, -8.45)
    P('desk_lamp', 2.1, y + 0.76, -8.55, -150)
    P('bookshelf_oak', 3.3, y, -4.74, 0)
    P('bookshelf_oak', 4.55, y, -4.74, 0)
    P('armchair_leather', 4.9, y, -3.4, -110)
    P('plant_snake', 2.9, y, -2.5)
    P('art_1', 1.2, y + 1.75, -2.085, 180)
    for (x, z) in ((-4.0, -5.4), (-0.6, -5.4), (3.6, -3.4), (-7.2, -8.2), (-7.2, -3.6)):
        P('downlight_soft', x, C1, z)
    P('switch', -5.9, y + 1.2, -2.085, 180)
    # shared bathroom
    P('vanity_oak', 4.2, y, -5.34, 180)
    P('mirror', 4.2, y + 1.55, -5.085, 180)
    P('shower', 4.67, y, -8.3, 0)
    P('toilet', 5.12, y, -6.6, -90)
    P('towel_rail', 2.585, y, -5.8, 90)
    P('bath_mat', 3.5, y + 0.002, -7.3)
    P('downlight', 4.0, C1, -7.0)


def bedrooms(P):
    y = F1
    # bedroom 1 (left)
    P('rug_bed', -6.4, y + 0.002, 1.3, 90)
    P('bed_queen_coral', -5.23, y, 1.3, -90)
    P('nightstand', -4.38, y, 0.15, -90)
    P('nightstand', -4.38, y, 2.45, -90)
    P('table_lamp_brass', -4.38, y + 0.5, 0.15)
    P('table_lamp_brass', -4.38, y + 0.5, 2.45)
    P('art_3', -4.085, y + 2.05, 1.3, -90)
    P('wardrobe_walnut', -9.6, y, -1.6, 0)
    P('armchair_white', -9.9, y, 1.3, 80)
    P('side_table_wood', -10.2, y, 2.4)
    P('plant_fig_small', -10.4, y, -0.6)
    P('curtain_low', -10.6, y, 3.82, 180)
    P('pendant_rattan', -6.6, C1, 1.3)
    P('downlight_soft', -9.0, C1, 0.4)
    P('switch', -6.4, y + 1.2, -1.915, 0)
    # bedroom 2 (middle): bed and a desk
    P('rug_bed', 1.1, y + 0.002, 1.3, 90)
    P('bed_queen', 2.27, y, 1.3, -90)
    P('nightstand_oak', 3.12, y, 0.15, -90)
    P('nightstand_oak', 3.12, y, 2.45, -90)
    P('table_lamp', 3.12, y + 0.5, 0.15)
    P('table_lamp', 3.12, y + 0.5, 2.45)
    P('art_2', 3.415, y + 2.05, 1.3, -90)
    P('wardrobe_small', 0.6, y, -1.6, 0)
    P('desk_plain', -3.55, y, 1.4, 90)
    P('desk_chair_simple', -2.95, y, 1.4, -90)
    P('monitor', -3.65, y + 0.76, 1.4, 90)
    P('desk_lamp', -3.6, y + 0.76, 0.85, 60)
    P('art_6', -3.915, y + 1.8, -0.7, 90)
    P('pouf', -2.6, y, 3.0)
    P('curtain_low', -3.6, y, 3.82, 180)
    P('pendant_rattan', -0.3, C1, 1.3)
    P('downlight_soft', -2.4, C1, -0.6)
    P('switch', -0.4, y + 1.2, -1.915, 0)
    # bedroom 3 (right): twin beds
    P('rug_bed', 6.9, y + 0.002, 1.75, 90)
    P('bed_single', 4.73, y, 0.65, 90)
    P('bed_single', 4.73, y, 2.85, 90)
    P('nightstand_oak', 3.88, y, 1.75, 90)
    P('table_lamp_black', 3.88, y + 0.5, 1.75)
    P('dresser', 10.52, y, 1.1, -90)
    P('vase_table', 10.52, y + 0.86, 0.6)
    P('books_stack', 10.52, y + 0.86, 1.5, 40)
    P('wardrobe_walnut', 6.5, y, -1.6, 0)
    P('armchair', 9.4, y, 3.0, -150)
    P('curtain_low', 10.4, y, 3.82, 180)
    P('pendant_rattan', 7.4, C1, 1.6)
    P('downlight_soft', 9.4, C1, -0.6)
    P('switch', 5.3, y + 1.2, -1.915, 0)
    # its bathroom: tub under the side window
    P('bathtub', 10.2, y, -5.5, 90)
    P('side_table_wood', 9.3, y, -7.0)
    P('towel_stack', 9.3, y + 0.46, -7.0)
    P('vanity_double', 5.83, y, -5.2, 90)
    P('mirror_wide', 5.585, y + 1.6, -5.2, 90)
    P('shower_w', 6.33, y, -8.3, 0)
    P('toilet', 8.6, y, -8.47, 0)
    P('towel_rail', 10.845, y, -3.0, -90)
    P('bath_mat', 9.2, y + 0.002, -5.5, 90)
    P('bath_mat', 6.7, y + 0.002, -5.2, 90)
    P('plant_paradise', 10.3, y, -8.3)
    P('bench', 6.9, y, -2.45, 180)
    P('downlight', 8.0, C1, -5.0)
    P('downlight_soft', 7.0, C1, -8.0)
    P('switch', 7.9, y + 1.2, -2.085, 180)


def sky_lounge(P):
    y = F2
    P('rug_big', -3.5, y + 0.002, 1.3)
    P('sofa4', -3.5, y, -0.5, 0)
    P('coffee_table', -3.5, y, 1.3)
    P('tray_set', -3.4, y + 0.36, 1.3, 30)
    P('armchair', -6.1, y, 1.5, 80)
    P('armchair_leather', -0.9, y, 1.6, -80)
    P('side_table', -6.2, y, 2.6)
    P('plant_small', -6.2, y + 0.52, 2.6)
    P('floor_lamp', -5.6, y, -0.7, 20)
    P('piano', -9.0, y, 2.4, 150)
    P('tv', 0.915, y + 1.62, 2.7, -90)
    P('media_console', 0.67, y, 2.7, -90)
    P('plant_palm_big', 0.3, y, -1.4)
    P('pendant_cluster_small', -3.5, C2, 1.3)
    # bar
    z = -8.53
    x = -5.6
    for name, w in (('kitchen_drawers', 0.9), ('kitchen_sink', 1.4), ('kitchen_base_long', 1.8), ('kitchen_drawers', 0.9)):
        P(name, x + w / 2, y, z, 0)
        x += w
    P('bottles', -2.6, y + 0.92, z - 0.1)
    P('kettle_set', -4.9, y + 0.92, z)
    P('fridge', 0.58, y, -8.3, -90)
    P('kitchen_tall', 0.6, y, -7.15, -90)
    P('kitchen_island', -2.6, y, -5.4, 0)
    P('fruit_bowl', -3.3, y + 0.94, -5.3)
    for x in (-3.65, -2.95, -2.25, -1.55):
        P('bar_stool', x, y, -4.63, 180)
    for x in (-3.5, -2.6, -1.7):
        P('pendant_dome', x, C2, -5.4)
    P('bookshelf_wide', 0.74, y, -4.4, -90)
    for (x, z) in ((-7.0, 2.6), (-0.6, -2.6), (-4.8, -8.0), (-0.6, -8.0), (-7.0, -5.0), (-9.6, -0.6)):
        P('downlight_soft', x, C2, z)
    P('switch', 0.915, y + 1.2, -1.0, -90)


def master(P):
    y = F2
    P('rug_bed_big', 5.65, y + 0.002, 1.0)
    P('bed_king', 5.65, y, -0.77, 0)
    P('nightstand', 4.05, y, -1.62)
    P('nightstand', 7.25, y, -1.62)
    P('table_lamp_brass', 4.05, y + 0.5, -1.62)
    P('table_lamp_brass', 7.25, y + 0.5, -1.62)
    P('bed_bench', 5.65, y, 0.75)
    P('art_4', 5.65, y + 2.15, -1.915, 0)
    P('dresser', 1.33, y, 2.6, 90)
    P('tv_small', 1.085, y + 1.6, 2.6, 90)
    P('vase_table', 1.33, y + 0.86, 3.1)
    P('armchair_leather', 9.6, y, 2.9, -130)
    P('side_table', 10.2, y, 1.9)
    P('floor_lamp', 10.3, y, 3.5, -120)
    P('plant_palm', 10.2, y, -1.3)
    P('curtain_low', 1.5, y, 3.82, 180)
    P('curtain_low', 10.5, y, 3.82, 180)
    P('pendant_cluster_small', 5.65, C2, 1.8)
    for x in (2.6, 8.8):
        P('downlight_soft', x, C2, 0.2)
    P('switch', 1.085, y + 1.2, 1.1, 90)
    # dressing room
    P('open_wardrobe_b', 3.5, y, -8.55, 0)
    P('open_wardrobe', 5.62, y, -5.0, -90)
    P('wardrobe', 1.4, y, -5.6, 90)
    P('dresser_island', 3.5, y, -5.3, 0)
    P('towel_stack', 3.9, y + 0.86, -5.3)
    P('vase_table_b', 3.1, y + 0.86, -5.3)
    P('pouf', 3.5, y, -3.7)
    P('rug_sand', 3.5, y + 0.002, -4.4)
    P('mirror_tall', 4.7, y + 1.1, -2.085, 180)
    P('pendant_cluster_small', 3.5, C2, -5.3)
    P('downlight_soft', 3.5, C2, -7.6)
    # bathroom
    P('bathtub', 10.2, y, -5.5, 90)
    P('side_table_wood', 9.3, y, -7.0)
    P('towel_stack', 9.3, y + 0.46, -7.0)
    P('vanity_double', 6.33, y, -5.2, 90)
    P('mirror_wide', 6.085, y + 1.6, -5.2, 90)
    P('shower_w', 6.83, y, -8.3, 0)
    P('toilet', 9.4, y, -8.47, 0)
    P('towel_rail', 10.845, y, -3.0, -90)
    P('bath_mat', 9.2, y + 0.002, -5.5, 90)
    P('bath_mat', 7.2, y + 0.002, -5.2, 90)
    P('plant_fig_small', 6.6, y, -2.6)
    P('plant_paradise', 8.5, y, -8.4)
    P('downlight', 8.4, C2, -5.0)
    P('downlight_soft', 7.6, C2, -8.0)
    P('switch', 7.6, y + 1.2, -2.085, 180)


def outside(P):
    # porch
    P('plant_palm_big', -9.8, 0, -10.4)
    P('plant_palm_big', -5.2, 0, -10.4)
    P('lantern_big', -9.3, 0, -11.0)
    P('lantern', -5.7, 0, -11.0)
    P('downlight', -7.6, 3.04, -10.5)
    # between the house and the pool: loungers looking out over the water
    for i, x in enumerate((-7.6, -6.5, -3.4, -2.3, 0.8, 1.9)):
        P('sun_lounger' if i % 2 == 0 else 'sun_lounger_plain', x, 0, 9.3, 0)
    P('umbrella', -4.95, 0, 9.0)
    P('umbrella_teal', -0.75, 0, 9.0)
    P('side_table_wood', -4.95 + 0.7, 0, 8.4)
    P('side_table_wood', -0.75 + 0.7, 0, 8.4)
    P('towel_roll_basket', 3.4, 0, 9.6)
    P('pool_ladder', 4.6, 0, 11.2, 0)
    P('daybed', -11.6, 0, 13.4, 90)
    P('lantern_big', -12.9, 0, 10.6)
    P('lantern', -10.4, 0, 15.7)
    P('plant_palm_big', -12.5, 0, 6.3)
    # timber deck on the right: dining by the house, fire pit at the edge
    P('outdoor_table', 10.4, 0.02, 8.3)
    for x in (9.6, 10.4, 11.2):
        P('outdoor_dining_chair', x, 0.02, 8.3 - 0.72, 0)
        P('outdoor_dining_chair', x, 0.02, 8.3 + 0.72, 180)
    P('fruit_bowl', 10.4, 0.78, 8.3)
    P('bbq', 13.1, 0.02, 10.6, -90)
    P('outdoor_rug', 10.4, 0.022, 13.4)
    P('sofa_outdoor', 10.4, 0.02, 11.9, 0)
    P('fire_pit', 10.4, 0.02, 13.7)
    P('outdoor_chair', 8.5, 0.02, 13.8, 80)
    P('outdoor_chair', 12.3, 0.02, 13.8, -80)
    P('lantern_big', 7.7, 0.02, 15.5)
    P('lantern', 13.2, 0.02, 15.5)
    for x in (-8.0, -3.0, 2.0, 8.0):
        P('downlight', x, 3.36, 5.2)
    P('planter_box', -12.5, 0.08, 4.8)
    P('planter_box', 12.5, 0.08, 4.8)
    for z in (12.0, 13.6, 15.2):
        P('planter_box', 6.8, 0.08, z, 90)
    # first-floor balcony
    y = F1
    for (x, a) in ((-8.6, 15), (-6.6, -15), (-1.4, 15), (0.6, -15), (6.2, 15), (8.2, -15)):
        P('outdoor_chair', x, y, 5.1, a)
    for x in (-7.6, -0.4, 7.2):
        P('bistro_table', x, y, 5.5)
        P('plant_small', x, y + 0.72, 5.5)
    P('planter_box', -10.2, y, 5.8, 0)
    P('planter_box', 10.2, y, 5.8, 0)
    P('lantern', -3.9, y, 5.9)
    P('lantern', 3.6, y, 5.9)
    for x in (-7.5, 0.0, 7.5):
        P('downlight', x, F2 - 0.24, 5.2)
    # second-floor sea terrace
    y = F2
    for i, x in enumerate((2.6, 3.7, 6.4, 7.5)):
        P('sun_lounger' if i % 2 == 0 else 'sun_lounger_plain', x, y, 5.75, 0)
    P('side_table_wood', 5.05, y, 5.3)
    P('telescope', -10.0, y, 6.2, 10)
    P('sofa_outdoor', -5.0, y, 4.9, 0)
    P('outdoor_coffee', -5.0, y, 6.2)
    P('outdoor_chair', -7.2, y, 6.0, 70)
    P('outdoor_chair', -2.8, y, 6.0, -70)
    P('planter_box', 10.2, y, 6.6, 0)
    P('lantern_big', -0.6, y, 6.6)
    P('lantern', 9.4, y, 4.6)
    for x in (-7.5, 0.0, 7.5):
        P('downlight', x, C2 - 0.02, 5.6)
