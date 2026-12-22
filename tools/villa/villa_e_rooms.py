"""Villa E, furnishing. Coordinates as in villa_e.py (x right, z towards the lagoon, metres).

`P(name, x, y, z, yaw)`: yaw in degrees, 0 = the item's front faces +z, 90 = +x, -90 = -x, 180 = -z.
"""
from villa_e import B1, B2, C0, C1, EAVE, F0, F1, F2, XH, XT


def furnish(v):
    P = v.put

    def O(*a, **k):          # out of doors: the sun casts its shadow
        P(*a, o=1, **k)
    glass_hall(P)
    cellar(P)
    hall(P)
    great_room(P)
    kitchen(P)
    gallery(P)
    master(P)
    baths(P)
    guests(P)
    spa(P)
    sky(P)
    deck(O)
    terraces(O)


# ---------------------------------------------------------------- under the sea
def glass_hall(P):
    y = B2
    # foot of the stairs and the glazed passage
    P('bench_cushion', -5.42, y, -9.75, -90)
    P('coral_piece_big', -7.55, y, -9.95, 20)
    P('plant_snake', -5.5, y, -3.0)
    P('sconce', -5.155, y + 2.1, -7.6, -90)
    P('sconce', -5.155, y + 2.1, -4.6, -90)
    P('art_7', -5.155, y + 1.6, -6.1, -90)
    P('downlight_soft', -7.2, B1 - 0.3, -9.7)
    P('downlight_soft', -7.2, B1 - 0.3, -5.4)
    P('switch', -5.155, y + 1.2, -3.3, -90)
    P('rug_runner', XT, y + 0.004, 0.5)
    # lounge: a curved sofa and two chairs round a table, all looking out
    P('rug_big', XH + 0.3, y + 0.004, 6.3)
    P('sofa_curve', XH + 2.05, y, 6.3, -90)
    P('coffee_table', XH + 0.35, y, 6.3)
    P('tray_set', XH + 0.45, y + 0.36, 6.3, 40)
    P('lounge_chair', XH - 1.85, y, 5.2, 30)
    P('lounge_chair', XH - 1.85, y, 7.5, 150)
    P('side_table', XH - 2.5, y, 6.35)
    P('coral_piece', XH - 2.5, y + 0.52, 6.35, 30)
    P('floor_lamp', XH + 2.75, y, 3.95, -140)
    P('plant_paradise', XH - 2.9, y, 4.05)
    P('bookshelf_low', XH, y, 9.3, 180)
    P('coral_piece_red', XH - 0.5, y + 0.82, 9.3, 200)
    P('books_stack', XH + 0.35, y + 0.82, 9.3, 180)
    P('table_lamp_brass', XH + 0.62, y + 0.82, 9.35)
    # bed below the vault, its head against the low wall
    P('rug_bed_big', XH, y + 0.004, 12.1)
    P('bed_king', XH, y, 10.95, 0)
    for s in (-1, 1):
        P('nightstand', XH + s * 1.45, y, 9.98)
        P('table_lamp', XH + s * 1.45, y + 0.5, 9.98)
    P('bed_bench', XH, y, 12.55)
    P('armchair_white', XH + 2.35, y, 13.5, -120)
    P('side_table_wood', XH + 2.7, y, 14.4)
    P('dresser', XH - 3.05, y, 13.6, 90)
    P('vase_table', XH - 3.05, y + 0.86, 13.2)
    P('coral_piece', XH - 3.05, y + 0.86, 14.0, 80)
    # bath at the far window
    P('bathtub', XH + 0.0, y + 0.014, 17.1, 90)
    P('side_table_wood', XH + 1.4, y + 0.014, 16.4)
    P('towel_stack', XH + 1.4, y + 0.474, 16.4)
    P('bath_mat', XH, y + 0.028, 16.0)
    P('towel_roll_basket', XH - 1.6, y + 0.014, 16.5)
    P('plant_palm', XH - 2.75, y + 0.014, 17.5)
    P('plant_fig', XH + 2.7, y + 0.014, 17.4)
    P('switch', XT + 1.95, y + 1.2, 3.335, 0)


def cellar(P):
    y = B1
    P('wine_wall', -3.4, y, -10.32, 0)
    P('wine_wall', -0.6, y, -10.32, 0)
    P('wine_wall', 0.83, y, -7.6, -90)
    P('wine_wall', 0.83, y, -4.9, -90)
    P('barrel', -4.4, y, -8.9)
    P('barrel', -4.4, y, -7.9)
    P('barrel', -4.4, y, -6.9)
    P('table_high', -1.8, y, -6.6)
    P('tray_set', -1.8, y + 1.08, -6.6, 20)
    for (dx, dz, a) in ((-0.75, 0, 90), (0.75, 0, -90), (0, 0.75, 180)):
        P('bar_stool', -1.8 + dx, y, -6.6 + dz, a)
    P('basket_pendant_small', -1.8, B1 + 3.08, -6.6)
    P('downlight_soft', -0.4, F0 - 0.3, -9.2)
    P('downlight_soft', -3.4, F0 - 0.3, -9.2)
    P('downlight_soft', -0.4, F0 - 0.3, -4.0)
    P('dive_rack', -2.2, y, -2.35, 180)
    P('sconce', -4.915, y + 2.0, -5.0, 90)
    P('sconce', -5.165, y + 2.0, -9.6, -90)
    P('downlight_soft', -6.6, F0 - 0.3, -2.9)
    P('switch', -4.915, y + 1.2, -4.0, 90)


# ---------------------------------------------------------------- ground floor
def hall(P):
    P('rug_runner', -2.4, 0.014, -6.4)
    P('console_wood', -4.7, 0, -6.6, 90)
    P('mirror_hall', -4.915, 1.65, -6.6, 90)
    P('vase_table', -4.7, 0.82, -7.2)
    P('coral_piece', -4.7, 0.82, -6.0, 60)
    P('basket_pendant', -2.2, C0, -5.2)
    P('downlight_soft', -2.4, C0, -9.2)
    P('sideboard_walnut', 1.33, 0, -5.4, -90)
    P('table_lamp', 1.33, 0.81, -4.9)
    P('books_stack', 1.33, 0.81, -5.8, 60)
    P('art_1', 1.615, 1.85, -5.4, -90)
    P('plant_palm', 1.2, 0, -2.75)
    P('plant_fig', -4.5, 0, -3.0)
    P('bench_cushion', -0.92, 0, -9.4, -90)
    P('art_8', -0.585, 1.75, -9.4, -90)
    P('switch', -4.915, 1.2, -8.5, 90)
    P('switch', -7.0, 1.2, -10.345, 0)
    P('downlight_soft', -6.6, C0, -9.7)
    # washroom
    P('vanity_oak', 1.35, 0, -9.35, -90)
    P('mirror', 1.615, 1.55, -9.35, -90)
    P('toilet', -0.02, 0, -9.95, 0)
    P('plant_small', 1.35, 0.86, -8.85)
    P('downlight', 0.5, C0, -9.2)


def great_room(P):
    # living room, two storeys high, round the glass floor
    P('tv', -7.8, 1.75, 1.5, 90)
    P('media_console', -7.56, 0, 1.5, 90)
    P('coral_piece_red', -7.56, 0.55, 0.45, 90)
    P('coral_piece', -7.56, 0.55, 2.55, 70)
    P('sofa4', -0.55, 0, 1.6, -90)
    P('sofa3', -3.1, 0, -1.2, 0)
    P('armchair', -2.05, 0, 4.0, -160)
    P('armchair', -6.15, 0, -1.15, 50)
    P('coffee_table_rect', -3.1, 0, 1.8, 90)
    P('tray_set', -3.1, 0.36, 1.5, 100)
    P('books_stack', -3.1, 0.36, 2.2, 60)
    P('side_table_wood', -0.75, 0, -0.55)
    P('table_lamp', -0.75, 0.46, -0.55)
    P('floor_lamp_tripod', -5.2, 0, -1.4)
    P('plant_palm_big', -0.95, 0, 4.25)
    P('plant_fig', -7.4, 0, -1.6)
    P('shell_pendant', -4.0, C1 + 0.0, 2.2, 0, 1.6)
    P('egg_chair', -6.95, 0, 3.75, 130)
    P('sconce', -7.845, 2.3, -0.1, 90)
    P('switch', -4.6, 1.2, -2.115, 0)
    P('downlight_soft', -4.6, C0, -1.5)
    P('downlight_soft', -0.2, C0, 3.4)
    P('curtain_tall', -7.35, 0, 4.72, 180, 0.95)
    P('curtain_tall', -1.75, 0, 4.72, 180, 0.95)
    # dining
    P('rug_dining', 3.2, 0.002, 2.15)
    P('dining_table', 3.2, 0, 2.15)
    P('tableware', 3.2, 0.76, 2.15)
    for x in (2.25, 3.2, 4.15):
        P('dining_chair', x, 0, 2.15 - 0.78, 0)
        P('dining_chair', x, 0, 2.15 + 0.78, 180)
    P('dining_chair', 1.48, 0, 2.15, 90)
    P('dining_chair', 4.92, 0, 2.15, -90)
    P('basket_pendant', 2.5, C0, 2.15, 0, 0.9)
    P('basket_pendant', 3.9, C0, 2.15, 0, 0.9)
    P('piano', 2.6, 0, -0.75, -100)
    P('plant_paradise', 5.4, 0, 4.4)
    P('downlight_soft', 5.2, C0, 0.6)
    P('downlight_soft', 1.2, C0, -1.4)


def kitchen(P):
    z = -10.18
    x = 1.85
    for name, w in (('kitchen_drawers', 0.9), ('kitchen_sink', 1.4), ('kitchen_hob', 1.2)):
        P(name, x + w / 2, 0.012, z, 0)
        x += w
    P('kitchen_base_s', 5.38 + 0.02, 0.012, z, 0, 0.98)
    P('kettle_set', 2.25, 0.932, z)
    P('bottles', 5.4, 0.932, z - 0.05)
    P('fridge', 2.11, 0.012, -8.75, 90)
    P('kitchen_tall', 2.11, 0.012, -7.65, 90)
    P('kitchen_island', 3.95, 0.012, -7.2, 0)
    P('fruit_bowl', 4.5, 0.95, -7.2)
    P('tray_set', 3.3, 0.95, -7.1)
    for x in (2.95, 3.65, 4.35, 5.05):
        P('bar_stool', x, 0.012, -6.43, 180)
    for x in (3.1, 3.95, 4.8):
        P('pendant_dome', x, C0, -7.2)
    P('round_table', 4.7, 0.012, -4.2)
    P('dining_chair_leather', 4.7, 0.012, -4.95, 0)
    P('dining_chair_leather', 4.7, 0.012, -3.45, 180)
    P('dining_chair_leather', 3.95, 0.012, -4.2, 90)
    P('vase_table_b', 4.7, 0.752, -4.2)
    P('pantry_shelf', 1.98, 0.012, -5.0, 90)
    P('art_3', 5.845, 1.75, -4.2, -90)
    P('downlight_soft', 3.0, C0, -9.0)
    P('downlight_soft', 5.0, C0, -9.0)
    P('downlight_soft', 3.4, C0, -4.2)
    P('switch', 1.785, 1.2, -3.4, 90)


# ---------------------------------------------------------------- upper floor
def gallery(P):
    y = F1
    P('bookshelf_wide', -2.55, y, -3.35, 0)
    P('bookshelf', -4.4, y, -3.35, 0)
    P('rug_sand', -4.0, y + 0.002, -1.35)
    P('armchair_leather', -5.1, y, -1.1, 65)
    P('lounge_chair', -2.75, y, -1.1, -70)
    P('side_table_wood', -3.95, y, -0.75)
    P('table_lamp_brass', -3.95, y + 0.46, -0.75)
    P('globe', -7.55, y + 0.82, -1.0)
    P('bookshelf_low', -7.66, y, -0.95 - 0.5, 90)
    P('sconce', -4.915, y + 2.0, -3.0, 90)
    P('downlight_soft', -3.0, C1, -2.2)
    P('downlight_soft', -6.6, C1, -2.2)
    P('switch', -1.285, y + 1.2, -3.1, -90)


def master(P):
    y = F1
    P('rug_bed_big', 4.0, y + 0.002, -1.0, 90)
    P('bed_canopy', 4.6, y, -0.9, -90)
    for z in (-2.35, 0.55):
        P('nightstand_oak', 5.58, y, z, -90)
        P('table_lamp_brass', 5.58, y + 0.5, z)
    P('bed_bench', 3.0, y, -0.9, 90)
    P('dresser', -0.85, y, 0.0, 90)
    P('tv_small', -1.115, y + 1.65, 0.0, 90)
    P('coral_piece', -0.85, y + 0.86, -0.45, 90)
    P('sofa2', 0.35, y, 2.55, 90)
    P('coffee_table', 1.75, y, 2.55)
    P('tray_set', 1.75, y + 0.36, 2.55, 20)
    P('lounge_chair', 3.2, y, 2.6, -100)
    P('floor_lamp', -0.6, y, 4.3, 60)
    P('plant_palm', 5.35, y, 4.3)
    P('plant_fig', 5.4, y, -3.1)
    P('basket_pendant_small', 1.75, C1, 2.55, 0, 1.2)
    P('art_4', 3.6, y + 1.9, -3.48, 0)
    P('bench', 3.6, y, -3.28, 0)
    P('downlight_soft', 1.0, C1, -2.4)
    P('downlight_soft', 1.4, C1, 0.6)
    P('downlight_soft', 4.8, C1, 2.4)
    for x in (-0.85, 5.55):
        P('curtain_low', x, y, 4.78, 180)
    P('switch', -1.115, y + 1.2, -3.1, 90)


def baths(P):
    y = F1
    # the bath looks out over the boardwalk and the beach
    P('bathtub', 3.6, y + 0.012, -9.5, 90)
    P('side_table_wood', 2.2, y + 0.012, -9.6)
    P('towel_stack', 2.2, y + 0.472, -9.6)
    P('plant_paradise', 5.4, y + 0.012, -9.9)
    P('bath_mat', 3.6, y + 0.026, -8.5)
    P('vanity_double', 5.5, y + 0.012, -5.4, -90)
    P('mirror_wide', 5.845, y + 1.6, -5.4, -90)
    P('shower_w', 1.78, y + 0.012, -7.0, 0)
    P('toilet', 3.4, y + 0.012, -3.95, 180)
    P('towel_rail', 0.985, y, -8.6, 90)
    P('laundry_basket', 1.3, y + 0.012, -5.6)
    P('art_7', 4.6, y + 1.8, -3.685, 180)
    P('downlight', 3.6, C1, -8.4)
    P('downlight', 4.6, C1, -5.4)
    P('downlight_soft', 1.9, C1, -4.7)
    P('switch', 2.55, y + 1.2, -3.685, 180)
    # dressing room
    P('open_wardrobe', -2.6, y, -10.05, 0)
    P('open_wardrobe_b', 0.52, y, -7.4, -90)
    P('wardrobe_walnut', -4.6, y, -6.0, 90)
    P('dresser_island', -2.3, y, -7.2, 0)
    P('fruit_bowl', -2.3, y + 0.86, -7.2)
    P('mirror_tall', -4.915, y + 1.1, -4.4, 90)
    P('pouf', -3.8, y, -4.6)
    P('rug_sand', -2.3, y + 0.002, -5.2)
    P('shell_pendant', -2.3, C1, -7.2, 0, 0.75)
    P('downlight_soft', -2.4, C1, -4.8)
    P('downlight_soft', -3.8, C1, -9.0)
    P('downlight_soft', -6.6, C1, -9.7)
    P('art_2', -6.0, y + 1.75, -10.345, 0, 0.8)
    P('switch', -1.0, y + 1.2, -3.685, 180)


# ---------------------------------------------------------------- guest pavilion
def guests(P):
    P('rug_bed', 14.6, 0.002, -0.6, 0)
    P('bed_canopy_coral', 14.7, 0, -1.25, 0)
    for x in (13.25, 16.15):
        P('nightstand_oak', x, 0, -2.25)
        P('table_lamp', x, 0.5, -2.25)
    P('dresser', 9.5, 0, 1.95, 90)
    P('tv_small', 9.165, 1.75, 1.95, 90)
    P('armchair_white', 11.3, 0, 1.6, -100)
    P('side_table', 11.4, 0, 0.7)
    P('coral_piece', 11.4, 0.52, 0.7)
    P('rug_sand', 10.8, 0.002, -3.6)
    P('wardrobe_small', 12.0, 0, -7.0, -90)
    P('console_table', 10.2, 0, -7.65, 0)
    P('mirror_hall', 10.2, 1.65, -7.845, 0)
    P('vase_table', 10.5, 0.8, -7.65)
    P('plant_palm', 11.6, 0, -3.2)
    P('plant_fig_small', 16.4, 0, 2.4)
    P('basket_pendant', 10.8, C0, -3.4, 0, 0.8)
    P('downlight_soft', 10.6, C0, -6.4)
    P('downlight_soft', 11.4, C0, 1.4)
    P('downlight_soft', 15.0, C0, 1.6)
    P('art_1', 14.7, 1.95, -2.485, 0)
    P('switch', 9.165, 1.2, -4.0, 90)
    P('curtain_low', 9.75, 0, 2.78, 180)
    P('curtain_low', 16.3, 0, 2.78, 180)
    # bath
    P('soak_tub', 15.6, 0.012, -6.6, -90, 0.92)
    P('vanity', 14.4, 0.012, -2.95, 180)
    P('mirror', 14.4, 1.55, -2.685, 180)
    P('toilet', 16.3, 0.012, -3.05, 180)
    P('shower_w', 13.3, 0.012, -7.25, 0)
    P('towel_rail', 12.485, 0, -5.4, 90)
    P('towel_roll_basket', 14.1, 0.012, -5.2)
    P('plant_snake', 16.5, 0.012, -4.6)
    P('downlight', 14.6, C0, -4.2)
    P('downlight_soft', 14.8, C0, -6.6)
    P('switch', 12.485, 1.2, -3.3, 90)


def spa(P):
    y = F1
    P('massage_table', 11.3, y, -5.4, 0)
    P('massage_table', 14.7, y, -5.4, 0)
    P('side_table_wood', 13.0, y, -6.3)
    P('vase_table_b', 13.0, y + 0.46, -6.3)
    P('towel_roll_basket', 9.7, y, -7.4)
    P('sideboard_walnut', 13.0, y, -7.55, 0)
    P('towel_stack', 12.6, y + 0.81, -7.55)
    P('lantern', 13.5, y + 0.81, -7.5)
    P('plant_bamboo', 16.4, y, -7.4)
    P('plant_bamboo', 9.7, y, -3.3)
    P('soak_tub', 15.4, y, -0.9, -90)
    P('side_table_wood', 14.1, y, -2.0)
    P('towel_stack', 14.1, y + 0.46, -2.0)
    P('tea_low', 11.0, y + 0.012, 0.2)
    P('rug', 11.0, y + 0.002, 0.2)
    P('plant_snake', 9.6, y, 2.4)
    P('plant_paradise', 16.4, y, 2.3)
    P('yoga_mat', 13.4, y + 0.005, 1.7, 90)
    P('shell_pendant', 11.0, 6.5 + 1.9, 0.2, 0, 1.2)
    P('basket_pendant_long', 13.0, 6.6 + 2.9, -4.6, 0, 0.9)
    P('basket_pendant_long', 13.0, 6.6 + 2.9, -0.6, 0, 0.9)
    P('switch', 9.165, y + 1.2, 2.6, 90)


# ---------------------------------------------------------------- the sky deck
def sky(P):
    y = F2
    P('back_bar', -1.0, y + 0.9, -10.38, 0, 1.0)
    P('bar_counter_long', -1.0, y, -8.6, 0)
    for x in (-2.7, -1.6, -0.5, 0.6):
        P('bar_stool', x, y, -7.75, 180)
    P('planter_box', 4.4, y, -10.1, 0)
    P('swing_bed', 4.3, y, -5.0, -90)
    P('rug_big', 0.2, y + 0.002, -3.0)
    P('sofa_outdoor', 0.2, y, -4.7, 0)
    P('sofa_outdoor', -1.9, y, -2.7, 90)
    P('outdoor_chair', 2.2, y, -2.6, -80)
    P('fire_pit', 0.2, y, -2.9)
    P('tea_low', -4.4, y, -0.9, 90)
    P('plant_palm_big', -7.2, y, -2.2)
    P('plant_palm', 5.3, y, -8.6)
    P('plant_paradise', 5.3, y, -1.2)
    P('plant_fig', -3.4, y, -9.4)
    P('telescope', 5.0, y, 0.3, 40)
    for x, z in ((-3.4, -4.95), (1.3, -4.95)):
        P('basket_pendant_long', x, EAVE + 0.9, z + 0.6, 0, 1.0)
    P('shell_pendant', -1.05, EAVE + 1.4, -2.2, 0, 1.8)
    P('switch', -3.27, y + 1.2, 0.6, 90)
    # out in the sun, by the head of the slide
    P('sun_lounger', -4.9, y, 2.9, 0)
    P('sun_lounger_plain', -3.8, y, 2.9, 0)
    P('umbrella', -2.7, y, 2.6)
    P('side_table_wood', -4.35, y, 2.0)
    P('towel_roll_basket', 0.2, y, 4.4)
    P('lantern_big', 5.4, y, 4.4)


# ---------------------------------------------------------------- out of doors
def deck(P):
    y = F0
    # boardwalk and front door
    for k, z in enumerate((-15.6, -22.6, -29.6, -36.6)):
        P('lantern_post', -3.5 if k % 2 == 0 else -1.3, y, z, 0 if k % 2 == 0 else 180)
    P('basket_pendant_small', -2.45, y + 3.0, -11.7)
    P('plant_palm_big', -5.9, y, -11.35)
    P('plant_palm_big', 1.4, y, -11.35)
    P('bench', 3.6, y, -10.95, 180)
    P('surfboards', 9.6, y, -8.45, 180)
    P('paddle_board', 12.2, y, -8.2, 180)
    P('planter_box', 7.6, y, -9.4, 90)
    P('bougainvillea', 6.17, y, -8.4, 90)
    P('bougainvillea_white', 8.83, y, -6.9, -90)
    P('sconce', -3.55, y + 2.0, -10.66, 180)
    P('sconce', -1.35, y + 2.0, -10.66, 180)
    # between the houses
    P('plant_paradise', 8.3, y, -1.9)
    P('sconce', 8.84, y + 2.0, -4.2, -90)
    P('sconce', 8.84, y + 2.0, -5.9, -90)
    P('outdoor_chair', 7.5, y, -2.9, 0)
    # veranda of the living room
    P('sofa_outdoor', -9.9, y, 3.2, 90)
    P('outdoor_coffee', -9.0, y, 3.2, 90)
    P('outdoor_chair', -9.6, y, 5.3, 160)
    P('plant_palm', -10.7, y, 0.9)
    P('sun_pad', -4.4, y - 0.235, 9.3, 180)
    P('lantern_big', -1.6, y, 6.6)
    # pool deck
    P('sun_lounger', 0.0, y, 9.4, 0)
    P('outdoor_rug', 5.1, y + 0.004, 6.6)
    P('outdoor_table', 5.1, y, 6.6)
    for x in (4.3, 5.1, 5.9):
        P('outdoor_dining_chair', x, y, 6.6 - 0.72, 0)
        P('outdoor_dining_chair', x, y, 6.6 + 0.72, 180)
    P('fruit_bowl', 5.1, y + 0.76, 6.6)
    P('sun_lounger', 7.7, y, 6.9, 0)
    P('sun_lounger_plain', 8.8, y, 6.9, 0)
    P('sun_lounger', 10.6, y, 6.9, 0)
    P('sun_lounger_plain', 11.7, y, 6.9, 0)
    P('side_table_wood', 9.7, y, 6.2)
    P('towel_roll_basket', 12.6, y, 6.4)
    P('umbrella_teal', 1.2, y, 10.9)
    P('sun_lounger_plain', 0.0, y, 12.4, 0)
    P('pool_ladder', 11.0, y, 8.9, 0)
    P('lantern', 12.4, y, 14.0)
    P('lantern_big', 1.9, y, 14.1)
    # sala
    P('daybed', 16.0, y, 9.5, 0)
    P('outdoor_rug', 16.0, y + 0.004, 11.6)
    P('outdoor_coffee', 16.0, y, 11.4)
    P('outdoor_chair', 14.7, y, 12.2, 150)
    P('outdoor_chair', 17.3, y, 12.2, -150)
    P('basket_pendant_small', 16.0, y + 3.6, 11.3)
    P('plant_palm', 18.2, y, 7.0)
    # east side
    P('bench', 16.0, y, -8.45, 180)
    P('plant_palm_big', 18.2, y, -11.0)
    P('lantern_big', 18.2, y, -5.0)


def terraces(P):
    y = F1
    P('outdoor_chair', 4.5, y, 6.42, 0)
    P('outdoor_chair', 6.0, y, 6.42, 0)
    P('bistro_table', 5.25, y, 6.5)
    P('telescope', 14.9, y, 6.2, 0)
    P('planter_box', -0.1, y, 6.7, 0)
    P('sun_lounger', 11.4, y, 5.4, 0)
    P('sun_lounger_plain', 12.6, y, 5.4, 0)
    P('umbrella', 13.6, y, 5.0)
    P('plant_palm', 17.8, y, 6.4)
    P('lemon_pot', 9.7, y, 3.8)
    P('lantern_big', 16.2, y, 6.6)
    P('sconce', 9.4, y + 2.0, 3.16, 0)
    P('sconce', 16.6, y + 2.0, 3.16, 0)
    P('sconce', -0.95, y + 2.0, 5.16, 0)
