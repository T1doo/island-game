"""Villa A, furnishing: every room dressed from the kit. Coordinates as in villa_a.py (x east, z south, metres).

`P(name, x, y, z, yaw)`: yaw in degrees, 0 = the item's front faces south (+z), 90 = east, -90 = west, 180 = north.
"""
F0, F1 = 0.0, 3.6
C0, C1, C2 = 3.3, 6.9, 7.5


def furnish(v):
    P = v.put
    living(P)
    dining_kitchen(P)
    hall_study(P)
    guest_wing(P)
    gallery(P)
    bedrooms(P)
    master(P)
    outside(P)


def living(P):
    # media wall on the stone
    P('tv', -13.79, 1.62, 4.0, 90)
    P('media_console', -13.57, 0, 4.0, 90)
    P('speaker', -13.55, 0.55, 2.95, 90)
    P('speaker', -13.55, 0.55, 5.05, 90)
    P('vase_table', -13.55, 0.55, 5.0 - 0.45, 90)
    P('books_stack', -13.5, 0.55, 3.4, 60)
    P('vase_branches', -13.35, 0, 6.35)
    P('plant_palm_big', -13.0, 0, 8.1)
    # seating group
    P('rug_big', -10.35, 0.002, 4.1, 90)
    P('sofa4', -8.7, 0, 4.0, -90)
    P('chaise', -9.085, 0, 6.1, -90)
    P('coffee_table', -10.75, 0, 4.1, 90)
    P('tray_set', -10.75, 0.36, 3.9, 30)
    P('books_stack', -10.6, 0.28, 4.72, -20)
    P('armchair', -10.2, 0, 1.05, 12)
    P('armchair', -11.5, 0, 1.2, 40)
    P('side_table', -10.85, 0, 0.75)
    P('plant_small', -10.85, 0.52, 0.75)
    P('lounge_chair', -12.3, 0, 7.4, 125)
    P('side_table_black', -8.6, 0, 1.75)
    P('table_lamp_brass', -8.6, 0.52, 1.75)
    P('floor_lamp', -8.35, 0, 7.5, 180 + 25)
    # behind the sofa: console with lamps, then the piano under the high ceiling
    P('console_wood', -7.98, 0, 4.0, -90)
    P('table_lamp', -7.98, 0.82, 3.3)
    P('sculpture', -7.98, 0.82, 4.05, 90)
    P('vase_table_b', -7.98, 0.82, 4.75)
    P('piano', -4.6, 0, 4.9, 180)
    P('rug_sand', -4.6, 0.002, 4.4, 90)
    P('plant_fig', -2.75, 0, 8.3)
    P('pendant_cluster', -10.3, C2, 4.1)
    # walls
    P('art_1_big', -9.6, 2.0, -0.915, 0)
    P('art_4', -10.4, 5.4, -0.915, 0)
    P('sconce', -13.79, 2.2, 0.6, 90)
    P('sconce', -13.79, 2.2, 7.4, 90)
    P('curtain_tall', -13.2, 0, 8.86, 180)
    P('curtain_tall', -2.85, 0, 8.86, 180)
    P('switch', -7.2, 1.2, -0.915, 0)


def dining_kitchen(P):
    # dining
    P('rug_dining', 2.5, 0.002, 3.2)
    P('dining_table', 2.5, 0, 3.2)
    P('tableware', 2.5, 0.76, 3.2)
    for x in (1.55, 2.5, 3.45):
        P('dining_chair', x, 0, 3.2 - 0.78, 0)
        P('dining_chair', x, 0, 3.2 + 0.78, 180)
    P('dining_chair', 0.78, 0, 3.2, 90)
    P('dining_chair', 4.22, 0, 3.2, -90)
    P('pendant_linear', 2.5, C0, 3.2)
    P('sideboard', 6.68, 0, 4.95, -90)
    P('art_3', 6.915, 1.75, 4.95, -90)
    P('table_lamp_black', 6.68, 0.805, 4.25)
    P('vase_table', 6.68, 0.805, 5.55)
    P('fruit_bowl', 6.68, 0.805, 4.95)
    P('plant_paradise', 6.35, 0, 6.3)
    P('plant_snake', -1.5, 0, 6.45)
    for x in (0.2, 2.5, 4.8):
        P('downlight_soft', x, C0, 1.0)
        P('downlight_soft', x, C0, 5.6)
    # kitchen: run under the north window, tall units on the hall wall, island towards the dining table
    z = -8.53
    x = -1.9
    for name, w in (('kitchen_drawers', 0.9), ('kitchen_sink', 1.4), ('kitchen_base_long', 1.8), ('kitchen_hob', 1.2), ('kitchen_drawers', 0.9), ('kitchen_base_long', 1.8), ('kitchen_base_s', 0.82)):
        P(name, x + w / 2, 0, z, 0)
        x += w
    P('kettle_set', 5.2, 0.92, z + 0.02)
    P('bottles', 1.3, 0.92, z - 0.1)
    P('plant_small_b', -1.45, 0.92, z)
    P('kitchen_tall', -1.6, 0, -6.0, 90)
    P('fridge', -1.58, 0, -4.85, 90)
    P('kitchen_tall', -1.6, 0, -3.7, 90)
    P('kitchen_island', 2.6, 0, -4.7, 0)
    P('fruit_bowl', 1.75, 0.94, -4.6)
    P('books_stack', 2.6, 0.94, -4.45, 15)
    for x in (1.55, 2.25, 2.95, 3.65):
        P('bar_stool', x, 0, -4.02, 180)
    for x in (1.7, 2.6, 3.5):
        P('pendant_dome', x, C0, -4.7)
    for x in (-0.5, 2.3, 5.2):
        P('downlight', x, C0, -8.0)
    for x in (0.2, 4.8):
        P('downlight_soft', x, C0, -2.4)
    P('rug_runner', 2.6, 0.002, -6.6, 90)
    P('switch', -1.915, 1.2, -1.6, 90)


def hall_study(P):
    # entrance hall
    P('rug_runner', -4.6, 0.002, -5.6)
    P('console_table', -2.27, 0, -4.4, -90)
    P('mirror_hall', -2.085, 1.65, -4.4, -90)
    P('table_lamp_brass', -2.27, 0.82, -3.9)
    P('vase_table', -2.27, 0.82, -4.85)
    P('bench_cushion', -2.32, 0, -7.0, -90)
    P('plant_snake', -2.45, 0, -8.45)
    P('plant_fig_small', -7.2, 0, -8.3)
    P('pendant_cluster_small', -4.4, C0, -5.4)
    P('downlight_soft', -4.4, C0, -2.2)
    P('downlight_soft', -4.4, C0, -8.0)
    P('switch', -5.8, 1.2, -8.845, 0)
    P('sconce', -6.3, 2.2, -9.2, 180)
    # study
    P('rug_sand', -11.2, 0.002, -6.4)
    P('desk', -11.2, 0, -6.2, 180)
    P('office_chair', -11.2, 0, -7.0, 0)
    P('laptop', -11.3, 0.76, -6.25, 180)
    P('desk_lamp', -10.6, 0.76, -6.05, 150)
    P('books_stack', -11.85, 0.76, -6.05, 20)
    P('bookshelf_wide', -8.26, 0, -5.0, -90)
    P('bookshelf_low', -13.67, 0, -5.0, 90)
    P('globe', -13.67, 0.82, -4.5)
    P('sculpture', -13.67, 0.82, -5.5, 90)
    P('armchair_leather', -12.9, 0, -2.2, 140)
    P('side_table_wood', -13.25, 0, -3.1)
    P('floor_lamp_tripod', -13.35, 0, -1.6)
    P('art_7', -9.6, 1.75, -1.085, 180)
    P('curtain_low', -13.0 - 0.35, 0, -8.84, 0)
    P('curtain_low', -9.0 + 0.35, 0, -8.84, 0)
    P('downlight', -11.2, C0, -6.2)
    P('downlight_soft', -11.2, C0, -3.0)
    P('switch', -10.9, 1.2, -1.085, 180)


def guest_wing(P):
    # pantry / laundry
    P('pantry_shelf', 9.7, 0, -3.0, -90)
    P('pantry_shelf_b', 9.7, 0, -7.0, -90)
    P('washer', 8.3, 0, -8.5, 0)
    P('laundry_basket', 7.5, 0, -2.0)
    P('downlight', 8.5, C0, -5.0)
    # guest bathroom
    P('vanity_oak', 10.34, 0, -4.4, 90)
    P('mirror', 10.085, 1.55, -4.4, 90)
    P('plant_small', 10.3, 0.84, -4.9)
    P('toilet', 10.38, 0, -2.4, 90)
    P('shower', 13.1, 0, -8.3, 0)
    P('towel_rail', 13.845, 0, -5.2, -90)
    P('bath_mat', 12.8, 0.002, -7.2)
    P('laundry_basket', 13.45, 0, -1.6)
    P('downlight', 12.0, C0, -5.0)
    P('downlight_soft', 12.9, C0, -8.2)
    P('switch', 12.6, 1.2, -1.085, 180)
    # guest bedroom
    P('rug_bed', 9.3, 0.002, 1.7)
    P('bed_queen', 9.3, 0, 0.23, 0)
    P('nightstand_oak', 7.85, 0, -0.62)
    P('nightstand_oak', 10.75, 0, -0.62)
    P('table_lamp', 7.85, 0.5, -0.62)
    P('table_lamp', 10.75, 0.5, -0.62)
    P('bed_bench', 9.3, 0, 1.75)
    P('art_4_tall', 9.3, 2.0, -0.915, 0)
    P('wardrobe_small', 13.54, 0, 0.0, -90)
    P('armchair_white', 12.6, 0, 5.7, -150)
    P('side_table', 11.75, 0, 6.1)
    P('plant_snake', 13.45, 0, 6.35)
    P('dresser', 7.33, 0, 4.6, 90)
    P('tv_small', 7.085, 1.55, 4.6, 90)
    P('vase_table_b', 7.33, 0.86, 5.1)
    P('curtain_low', 7.42, 0, 6.82, 180)
    P('curtain_low', 11.8, 0, 6.82, 180)
    P('downlight_soft', 9.3, C0, 4.2)
    P('downlight_soft', 12.2, C0, 2.2)
    P('switch', 7.085, 1.2, 1.25, 90)


def gallery(P):
    y = F1
    P('rug_sand', -4.3, y + 0.002, -4.9, 90)
    P('bookshelf_oak', -2.26, y, -5.6, -90)
    P('bookshelf_oak', -2.26, y, -6.85, -90)
    P('armchair', -3.5, y, -3.9, -160)
    P('armchair', -5.0, y, -3.7, 160)
    P('side_table_wood', -4.25, y, -3.55)
    P('floor_lamp_tripod', -2.6, y, -3.2)
    P('plant_paradise', -2.6, y, -8.4)
    P('bench', -5.2, y, -8.55, 0)
    P('telescope', -5.9, y, -1.6, 10)
    P('downlight_soft', -4.3, C1, -5.0)
    P('downlight_soft', -4.3, C1, -8.0)
    P('downlight_soft', -7.2, C1, -8.2)
    # corridor
    P('rug_runner', 3.0, y + 0.002, -1.75, 90)
    P('art_8', 5.5, y + 1.6, -2.415, 0)
    P('art_6', -0.6, y + 1.6, -2.415, 0)
    for x in (0.0, 3.5, 7.0):
        P('downlight_soft', x, C1, -1.75)
    P('switch', -1.915, y + 1.2, -1.75, 90)


def bedrooms(P):
    y = F1
    # bedroom 2 (west): bed against the south wall, facing the north window
    P('rug_bed', -10.4, y + 0.002, -3.4)
    P('bed_queen_coral', -10.4, y, -2.23, 180)
    P('nightstand', -11.85, y, -1.4, 180)
    P('nightstand', -8.95, y, -1.4, 180)
    P('table_lamp_brass', -11.85, y + 0.5, -1.4)
    P('table_lamp_brass', -8.95, y + 0.5, -1.4)
    P('art_3', -10.4, y + 2.05, -1.085, 180)
    P('desk_plain', -10.1, y, -8.45, 0)
    P('desk_chair_simple', -10.1, y, -7.85, 180)
    P('monitor', -10.1, y + 0.76, -8.55)
    P('desk_lamp', -9.55, y + 0.76, -8.5, -30)
    P('wardrobe_walnut', -8.4, y, -5.3, -90)
    P('armchair_white', -13.1, y, -4.6, 70)
    P('plant_fig_small', -13.4, y, -1.5)
    P('curtain_low', -13.84, y, -5.9, 90)
    P('curtain_low', -13.84, y, -1.7, 90)
    P('downlight_soft', -10.4, C1, -4.6)
    P('pendant_rattan', -10.4, C1, -2.6)
    P('switch', -8.085, y + 1.2, -7.5, -90)
    # its bathroom
    P('vanity_oak', -13.6, y, -6.95, 90)
    P('mirror', -13.845, y + 1.55, -6.95, 90)
    P('toilet', -11.38, y, -8.3, -90)
    P('shower_w', -13.1, y, -8.3, 0)
    P('bath_mat', -12.6, y + 0.002, -7.3)
    P('towel_rail', -11.085, y, -6.9, -90)
    P('downlight', -12.5, C1, -7.5)
    # bedroom 3 (north): twin beds
    P('rug_bed', 1.2, y + 0.002, -5.9, 90)
    P('bed_single', -0.77, y, -7.3, 90)
    P('bed_single', -0.77, y, -4.5, 90)
    P('nightstand_oak', -1.62, y, -5.9, 90)
    P('table_lamp_black', -1.62, y + 0.5, -5.9)
    P('wardrobe_small', 4.2, y, -2.9, 180)
    P('dresser', 4.67, y, -7.0, -90)
    P('mirror_hall', 4.915, y + 1.6, -7.0, -90)
    P('plant_small_b', 4.67, y + 0.86, -7.45)
    P('books_stack', 4.67, y + 0.86, -6.6, 40)
    P('desk_plain', 1.6, y, -8.45, 0)
    P('desk_chair_simple', 1.6, y, -7.85, 180)
    P('laptop', 1.5, y + 0.76, -8.45)
    P('desk_lamp', 2.15, y + 0.76, -8.55, -150)
    P('pouf', 3.4, y, -4.4)
    P('art_1', 0.0, y + 1.75, -2.585, 180)
    P('curtain_low', -0.85, y, -8.84, 0)
    P('curtain_low', 3.85, y, -8.84, 0)
    P('pendant_rattan', 1.6, C1, -5.9)
    P('downlight_soft', 1.5, C1, -3.6)
    P('downlight_soft', 1.5, C1, -8.0)
    P('switch', 3.2, y + 1.2, -2.585, 180)
    # its bathroom
    P('vanity', 7.67, y, -6.8, -90)
    P('mirror', 7.915, y + 1.55, -6.8, -90)
    P('toilet', 7.62, y, -4.4, -90)
    P('shower', 6.5, y, -8.3, 0)
    P('bath_mat', 6.3, y + 0.002, -7.2)
    P('towel_rail', 5.085, y, -6.4, 90)
    P('downlight', 6.5, C1, -5.5)


def master(P):
    y = F1
    # master bedroom: the bed looks out to sea through the balcony doors
    P('rug_bed_big', 3.8, y + 0.002, 1.9)
    P('bed_king', 3.8, y, 0.23, 0)
    P('nightstand', 2.2, y, -0.62)
    P('nightstand', 5.4, y, -0.62)
    P('table_lamp_brass', 2.2, y + 0.5, -0.62)
    P('table_lamp_brass', 5.4, y + 0.5, -0.62)
    P('bed_bench', 3.8, y, 1.75)
    P('art_4', 3.8, y + 2.15, -0.915, 0)
    P('sofa2', -1.4, y, 3.8, 90)
    P('side_table', -1.35, y, 5.2)
    P('plant_small', -1.35, y + 0.52, 5.2)
    P('floor_lamp', -1.5, y, 2.2, 40)
    P('dresser_island', 7.67, y, 3.6, -90)
    P('tv', 7.915, y + 1.75, 3.6, -90)
    P('vase_table', 7.67, y + 0.86, 4.2)
    P('books_stack', 7.67, y + 0.86, 3.0, 70)
    P('plant_palm', 7.3, y, 6.2)
    P('armchair_leather', 5.6, y, 5.6, -140)
    P('curtain_low', -1.65, y, 6.82, 180)
    P('curtain_low', 7.65, y, 6.82, 180)
    P('pendant_cluster_small', 3.8, C1, 3.6)
    for x in (0.0, 6.2):
        P('downlight_soft', x, C1, 1.0)
        P('downlight_soft', x, C1, 5.4)
    P('switch', 1.75, y + 1.2, -0.915, 0)
    # master bathroom: tub at the sea window, double vanity, walk-in shower
    P('bathtub', 10.4, y, 5.3, 90)
    P('side_table_wood', 9.0, y, 6.1)
    P('towel_stack', 9.0, y + 0.46, 6.1)
    P('plant_fig_small', 8.55, y, 4.9)
    P('vanity_double', 12.6, y, -0.67, 0)
    P('mirror_wide', 12.6, y + 1.6, -0.915, 0)
    P('shower', 13.3, y, 5.8, -90)
    P('toilet', 8.38, y, 2.6, 90)
    P('towel_rail', 8.085, y, 3.8, 90)
    P('bath_mat', 10.4, y + 0.002, 4.2)
    P('bath_mat', 12.6, y + 0.002, 0.2)
    P('laundry_basket', 8.5, y, 1.2)
    P('downlight', 10.5, C1, 3.0)
    P('downlight_soft', 11.0, C1, 5.6)
    P('switch', 8.085, y + 1.2, 0.9, 90)
    # dressing room
    P('open_wardrobe_b', 11.0, y, -8.55, 0)
    P('open_wardrobe', 13.55, y, -4.6, -90)
    P('wardrobe', 8.4, y, -5.6, 90)
    P('dresser_island', 11.0, y, -4.9, 0)
    P('mirror_tall', 12.3, y + 1.1, -1.085, 180)
    P('pouf', 11.0, y, -3.3)
    P('rug_sand', 11.0, y + 0.002, -4.4)
    P('towel_stack', 11.4, y + 0.86, -4.9)
    P('vase_table_b', 10.6, y + 0.86, -4.9)
    P('pendant_cluster_small', 11.0, C1, -4.9)
    P('downlight_soft', 11.0, C1, -7.6)
    P('downlight_soft', 9.5, C1, -2.2)


def outside(P):
    # entrance porch
    P('plant_palm_big', -7.0, 0, -10.3)
    P('plant_palm_big', -1.8, 0, -10.3)
    P('lantern_big', -6.3, 0, -10.9)
    P('lantern', -2.5, 0, -10.9)
    P('downlight', -4.6, 3.04, -10.4)
    # pool terrace: loungers on the sea side of the pool, a daybed at its west end
    for i, x in enumerate((-10.6, -9.5, -6.2, -5.1, -1.8, -0.7)):
        P('sun_lounger' if i % 2 == 0 else 'sun_lounger_plain', x, 0, 21.85, 0)
    P('umbrella', -7.85, 0, 21.7)
    P('umbrella_teal', -3.45, 0, 21.7)
    P('side_table_wood', -7.85 + 0.75, 0, 21.2)
    P('side_table_wood', -3.45 + 0.75, 0, 21.2)
    P('towel_roll_basket', 1.2, 0, 22.3)
    P('daybed', -14.6, 0, 17.0, 90)
    P('lantern_big', -15.9, 0, 14.2)
    P('lantern', -12.9, 0, 12.6)
    P('pool_ladder', 0.9, 0, 13.5, 0)
    P('plant_palm_big', -14.9, 0, 9.4)
    P('surfboards', -1.85, 0, 9.3, 90)
    # pergola deck: dining by the kitchen side, lounge and fire pit towards the sea
    P('outdoor_table', 8.0, 0.02, 13.4)
    for x in (7.2, 8.0, 8.8):
        P('outdoor_dining_chair', x, 0.02, 13.4 - 0.72, 0)
        P('outdoor_dining_chair', x, 0.02, 13.4 + 0.72, 180)
    P('fruit_bowl', 8.0, 0.78, 13.4)
    P('bbq', 15.5, 0.02, 13.4, -90)
    P('outdoor_rug', 10.4, 0.022, 19.3)
    P('sofa_outdoor', 10.4, 0.02, 17.75, 0)
    P('fire_pit', 10.4, 0.02, 19.55)
    P('outdoor_chair', 8.45, 0.02, 19.6, 80)
    P('outdoor_chair', 12.35, 0.02, 19.6, -80)
    P('outdoor_chair', 9.6, 0.02, 21.3, 170)
    P('outdoor_chair', 11.2, 0.02, 21.3, -170)
    P('lantern_big', 5.6, 0.02, 21.6)
    P('lantern', 15.2, 0.02, 21.6)
    P('lantern', 5.5, 0.02, 11.6)
    for (x, z) in ((7.7, 11.0), (13.1, 11.0), (7.7, 16.5), (13.1, 16.5), (7.7, 22.0), (13.1, 22.0)):
        P('pendant_rattan', x, 2.9, z)
    # terrace soffit lights along the house
    for x in (0.5, 4.5, 9.5, 12.8):
        P('downlight', x, 3.38, 8.3)
    # sea balcony
    y = F1
    P('outdoor_chair', 0.6, y, 8.4, 20)
    P('outdoor_chair', 2.6, y, 8.4, -20)
    P('bistro_table', 1.6, y, 8.8)
    P('plant_small', 1.6, y + 0.72, 8.8)
    P('sun_lounger', 5.6, y, 8.35, 0)
    P('sun_lounger_plain', 6.8, y, 8.35, 0)
    P('planter_box', 12.6, y, 9.3, 0)
    P('planter_box', 10.9, y, 9.3, 0)
    P('lantern', 13.3, y, 7.6)
    P('lantern', -1.3, y, 9.2)
