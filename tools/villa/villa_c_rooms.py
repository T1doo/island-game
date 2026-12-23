"""Villa C, furnishing. Coordinates as in villa_c.py (x right, z towards the sea, metres).

`P(name, x, y, z, yaw)`: yaw in degrees, 0 = the item's front faces +z, 90 = +x, -90 = -x, 180 = -z.
"""
FB, F0, F1, F2 = -3.3, 0.0, 3.3, 6.5
CB, C0, C1 = -0.3, 3.0, 6.22


def furnish(v):
    P = v.put
    hall(P)
    kitchen(P)
    living(P)
    gallery(P)
    loft(P)
    lower(P)
    outside(P)


def hall(P):
    P('rug_runner', -0.45, 0.002, -4.0)
    P('bench_cushion', 1.45, 0, -5.62, 0)
    P('art_3', 2.315, 1.75, -5.24, -90)
    P('console_wood', -3.5, 0, -5.62, 0)
    P('table_lamp_brass', -4.1, 0.82, -5.62)
    P('vase_table', -2.95, 0.82, -5.62)
    P('plant_fig_small', -1.75, 0, -5.4)
    P('surfboards', -5.3, 0, -5.8, 0)
    P('log_stack_low', -3.9, 0, 0.2, 90)
    P('pendant_dome', -0.45, C0, -4.6)
    P('downlight_soft', -3.3, C0, -3.2)
    P('switch', 0.45, 1.2, -5.845, 0)
    # bathroom
    P('vanity_oak', 4.75, 0, -3.56, 180)
    P('mirror', 4.75, 1.55, -3.285, 180)
    P('toilet', 3.1, 0, -5.5, 0)
    P('shower', 5.07, 0, -5.28, 0)
    P('towel_rail', 5.845, 0, -4.0, -90)
    P('bath_mat', 4.6, 0.014, -4.4)
    P('plant_small', 5.3, 0.88, -3.5)
    P('downlight', 3.9, C0, -4.6)


def kitchen(P):
    # run along the east wall under the window, tall units against the bathroom wall, island towards the dining table
    x = 5.5
    z = -2.0
    for name, w in (('kitchen_drawers', 0.9), ('kitchen_sink', 1.4), ('kitchen_hob', 1.2), ('kitchen_drawers', 0.9)):
        P(name, x, 0, z + w / 2, -90)
        z += w
    P('hood', 5.845, 1.75, 0.9, -90)
    P('kettle_set', 5.5, 0.92, 1.95, -90)
    P('bottles', 5.6, 0.92, 1.4, -90)
    P('plant_small_b', 5.6, 0.92, -1.75)
    P('fridge', 4.62, 0, -2.78, 0)
    P('kitchen_tall', 3.75, 0, -2.78, 0)
    P('kitchen_island', 3.1, 0, 0.35, 90)
    P('fruit_bowl', 3.05, 0.94, 1.0)
    for z in (-0.6, 0.1, 0.8):
        P('bar_stool', 2.32, 0, z, 90)
    for z in (-0.45, 0.35, 1.15):
        P('pendant_dome', 3.1, C0 - 0.2, z)
    P('downlight', 4.6, C0, 0.4)
    # dining, half under the gallery's edge
    P('rug_dining', 2.6, 0.002, 5.4)
    P('dining_table', 2.6, 0, 5.4)
    P('tableware', 2.6, 0.76, 5.4)
    for x in (1.65, 2.6, 3.55):
        P('dining_chair_leather', x, 0, 5.4 - 0.78, 0)
        P('dining_chair_leather', x, 0, 5.4 + 0.78, 180)
    P('pendant_linear', 2.6, C0 - 0.2, 5.4)
    P('sideboard_walnut', 5.58, 0, 3.6, -90)
    P('vase_table_b', 5.58, 0.78, 3.3)
    P('table_lamp_black', 5.58, 0.78, 4.05)
    P('downlight_soft', -1.2, C0, 4.4)
    P('downlight_soft', 4.7, C0, 6.6)


def living(P):
    # around the hearth, open to the ridge
    P('hearth_fire', -5.4, 0.36, 10.25, 90)
    P('fire_tools', -4.78, 0.37, 11.55)
    P('log_stack', -5.6, 0, 7.9, 90)
    P('rug_big', -1.6, 0.002, 10.4, 90)
    P('sofa4', 0.75, 0, 10.4, -90)
    P('coffee_table', -1.5, 0, 10.4)
    P('tray_set', -1.4, 0.36, 10.3, 40)
    P('books_stack', -1.75, 0.36, 10.7, 15)
    P('armchair_leather', -1.9, 0, 8.3, 25)
    P('lounge_chair', -2.3, 0, 13.0, -160)
    P('sheepskin_rug', -3.7, 0.008, 10.3, 90)
    P('console_wood', 1.5, 0, 10.4, 90)
    P('table_lamp_brass', 1.5, 0.82, 9.75)
    P('sculpture', 1.5, 0.82, 10.4, 90)
    P('table_lamp_brass', 1.5, 0.82, 11.05)
    P('floor_lamp', -3.9, 0, 7.6, 50)
    P('egg_chair', -1.6, 0, 6.5, 12)                       # hangs from a joist under the gallery's edge
    P('armchair', 1.7, 0, 13.4, -150)
    # music and books under the gallery
    P('rug', -3.0, 0.002, 3.7, 90)
    P('piano', -3.2, 0, 3.5, 115)
    P('tv', -5.03, 2.35, 10.25, 90)
    P('plant_palm_big', -5.0, 0, 13.6)
    P('telescope', -0.9, 0, 14.1, 8)
    P('plant_paradise', 3.2, 0, 14.3)
    P('chandelier_ring', 0, 9.45, 11.2)
    P('curtain_tall', -5.35, 0, 14.72, 180)
    P('art_4', 5.845, 1.85, 8.85, -90)
    P('switch', 5.845, 1.2, 4.7, -90)


def gallery(P):
    y = F1
    # bed against the timber wall, facing the glass gable
    P('rug_bed_big', 0.3, y + 0.002, 4.9)
    P('bed_king', 0.3, y, 4.12, 0)
    P('nightstand_oak', -1.35, y, 3.2)
    P('nightstand_oak', 1.95, y, 3.2)
    P('table_lamp', -1.35, y + 0.5, 3.2)
    P('table_lamp', 1.95, y + 0.5, 3.2)
    P('art_1', 0.3, y + 2.1, 2.935, 0)
    P('bed_bench', 0.3, y, 5.6)
    P('sheepskin_rug', -2.6, y + 0.006, 5.0, 80)
    P('armchair_white', -4.4, y, 6.4, 60)
    P('side_table_wood', -4.9, y, 7.35)
    P('floor_lamp_tripod', -5.3, y, 3.4)
    P('chaise', 4.6, y, 6.0, 0)
    P('plant_fig', 5.4, y, 3.4)
    # dressing corner behind the bed
    P('wardrobe_walnut', 3.9, y, -0.1, 0)
    P('wardrobe_small', 5.4, y, -0.1, 0)
    P('mirror_tall', 2.0, y + 1.1, 2.765, 180)
    P('pouf', 2.2, y, 1.4)
    P('rug_sand', 3.6, y + 0.002, 1.6)
    P('dresser', 5.58, y, 1.8, -90)
    P('vase_table', 5.58, y + 0.86, 1.4)
    P('downlight_soft', 3.6, C1, 1.4)
    # landing: reading desk under the back window
    P('desk_plain', -0.6, y, -5.5, 0)
    P('desk_chair_simple', -0.6, y, -4.95, 180)
    P('desk_lamp', -0.1, y + 0.76, -5.6, -150)
    P('laptop', -0.65, y + 0.76, -5.5)
    P('bookshelf_oak', 0.95, y, -3.4, -90)
    P('art_2', 1.115, y + 1.75, -4.8, -90)
    P('plant_snake', -5.4, y, -5.4)
    P('downlight_soft', -0.6, C1, -4.4)
    P('downlight_soft', -4.9, C1, -5.0)
    P('switch', 1.115, y + 1.2, -2.2, -90)
    # bathroom: tub under the side window
    P('bathtub', 5.2, y, -3.6, 90)
    P('side_table_wood', 5.45, y, -5.1)
    P('towel_stack', 5.45, y + 0.46, -5.1)
    P('vanity_double', 3.3, y, -0.85, 180)
    P('mirror_wide', 3.3, y + 1.6, -0.585, 180)
    P('shower_w', 2.1, y, -5.28, 0)
    P('toilet', 4.1, y, -5.5, 0)
    P('towel_rail', 5.845, y, -1.6, -90)
    P('bath_mat', 4.2, y + 0.014, -3.6, 90)
    P('plant_paradise', 5.3, y, -1.1)
    P('downlight', 3.4, C1, -2.6)
    P('downlight_soft', 2.2, C1, -4.6)


def loft(P):
    y = F2
    P('floor_bed', 1.0, y, -4.6, 0)
    P('floor_bed', 3.3, y, -4.6, 0)
    P('table_lamp', 2.15, y + 0.3, -5.45)
    P('pouf', 2.15, y, -5.45)
    P('rug_bed', 1.6, y + 0.002, -1.4)
    P('telescope', 2.7, y, 1.9, 20)
    P('chaise', 0.6, y, 1.3, 0)
    P('sheepskin_rug', 0.6, y + 0.006, 0.0)
    P('bookshelf_low', 4.75, y, -1.6, -90)
    P('books_stack', 4.75, y + 0.82, -1.9, 30)
    P('globe', 4.75, y + 0.82, -1.3)
    P('bookshelf_low', -4.75, y, -1.6, 90)
    P('plant_snake', -4.6, y, 2.2)
    P('floor_lamp_tripod', -0.4, y, 2.4)
    P('lantern', -4.6, y, 0.2)
    P('plant_fig_small', -4.3, y, -5.2)
    P('sconce', -1.8, y + 1.5, -5.845, 0)
    P('sconce', 1.8, y + 1.5, -5.845, 0)
    P('switch', -1.5, y + 1.2, -5.845, 0)


def lower(P):
    y = FB
    # sauna
    P('sauna_bench', -3.94, y + 0.012, 9.56, 0)
    P('sauna_stove', -4.85, y + 0.012, 11.45, 90)
    P('sconce', -5.275, y + 1.8, 10.4, 90)
    # shower corner outside it
    P('shower_w', -1.6, y, 9.5, 0)                # its way in is on the right: keep that side free
    P('towel_rail', 0.2, y, 8.925, 0)
    P('towel_roll_basket', 0.35, y, 9.3)
    P('bench', 0.2, y, 11.1, 90)
    # bar
    P('back_bar', 2.2, y + 1.25, 8.925, 0)
    P('sideboard', 2.2, y, 9.17, 0)
    P('kettle_set', 1.8, y + 0.81, 9.15)
    P('bar_counter', 2.1, y, 10.75, 0)
    for x in (1.2, 1.85, 2.5, 3.15):
        P('bar_stool', x, y, 11.62, 180)
    for x in (1.4, 2.1, 2.8):
        P('pendant_black', x, CB + 0.1, 10.8)
    P('bottles', 1.3, y + 1.075, 10.65)
    # lounge at the glass
    P('rug_big', -1.6, y + 0.002, 14.0)
    P('sofa3', -1.6, y, 13.0, 0)
    P('coffee_table_rect', -1.6, y, 14.3)
    P('tray_set', -1.4, y + 0.36, 14.3)
    P('armchair', 0.5, y, 14.5, -110)
    P('daybed', -4.1, y, 14.1, 20)
    P('floor_lamp', -3.2, y, 12.5, 20)
    P('tv_small', -3.95, y + 1.6, 12.085, 0)
    P('side_table', 0.55, y, 13.4)
    P('plant_small', 0.55, y + 0.52, 13.4)
    for (x, z) in ((-4.0, 14.2), (0.2, 12.4), (2.4, 14.6), (-1.2, 10.4), (0.4, 9.8)):
        P('downlight_soft', x, CB, z)
    P('switch', -2.415, y + 1.2, 11.85, 90)


def outside(P):
    # porch
    P('bench', -2.1, 0, -6.45, 180)
    P('log_stack_low', 1.6, 0, -6.5, 180)
    P('lantern_big', -2.5, 0, -8.0)
    P('lantern', 1.7, 0, -8.0)
    P('sconce', -1.5, 1.9, -6.155, 180)
    P('sconce', 0.6, 1.9, -6.155, 180)
    P('plant_paradise', 1.4, 0, -7.5)
    # balcony off the living room
    P('outdoor_chair', -4.6, 0, 16.1, 12)
    P('outdoor_chair', -2.9, 0, 16.1, -12)
    P('bistro_table', -3.75, 0, 16.4)
    P('plant_small', -3.75, 0.72, 16.4)
    P('sun_lounger', 2.6, 0, 16.2, 90)
    P('planter_box', 5.0, 0, 16.9)
    P('lantern_big', -5.6, 0, 16.9)
    P('lantern', 0.3, 0, 16.9)
    # deck in the air
    y = FB
    P('towel_roll_basket', 5.1, y, 16.45)
    P('lantern_big', 5.2, y, 20.1)
    P('lantern', 0.3, y, 20.2)
    P('lantern', -5.2, y, 20.2)
    P('sun_lounger_plain', 0.1, y, 18.4, 0)
    P('planter_box', -4.5, y, 16.5)
    P('side_table_wood', 1.0, y, 16.45)
    for x in (-3.0, 0.0, 3.0):
        P('downlight', x, CB + 0.09, 16.7)
