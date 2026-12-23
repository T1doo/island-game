"""「溪山窑」, furnishing. Coordinates as in villa_pottery.py; `Room` comes from the restaurant.

`P(name, x, y, z, yaw)`: yaw in degrees, 0 = the item's front faces the court (+z), 90 = +x (the showroom), -90 = -x (the kiln), 180 = the hill behind.
"""
from villa_pottery import A, B, C, COURT, DOORS, F1, F2, K0, K1, KW, KZ, LOFT, PITCH, RX0, RX1, RZ0, RZ1, SHED, T, WALK, YARD, ground
from villa_rest_rooms import Room


def furnish(v):
    R = Room(v)
    hall(R)
    under(R)
    loft(R)
    showroom(R)
    yard(R)
    behind(R)
    upstairs(R)
    roof(R)
    outside(R)
    kiln(R)


def hall(R):
    P, v = R.P, R.v
    for z in (3.0, -0.6):                                                 # iron ties across the vault, the lamps hang from them
        v.trim.box(-B[1], 3.28, z - 0.016, B[1], 3.312, z + 0.016, 'black_metal')
        for x in ((-2.6, 0.1, 2.4) if z > 0 else (-2.6, 0.1)):
            P('shed_lamp', x, 3.29, z)
    P('pot_wheel', -1.35, 0, 2.35, 180)                                   # the potter looks out over the court
    P('pot_wheel', 1.15, 0, 2.35, 180)
    P('kick_wheel', -3.35, 0, 4.35, 150)
    P('tool_board', -B[1], 1.65, 0.2, 90)
    P('ware_rack_low', -3.98, 0, 0.15, 90)
    P('ware_rack', -0.9, 0, -1.5, 0)
    P('clay_stool_blue', 1.7, 0, -0.35)
    P('water_jar_amber', 3.9, 0, 4.9)
    P('plant_bamboo', -3.9, 0, 5.4)


def under(R):
    """Below the loft: glazing."""
    P = R.P
    P('glaze_bench', -3.55, 0, -5.9, 90)
    P('glaze_board', -B[1], 2.1, -5.9, 90)
    P('ware_rack', 1.0, 0, -5.6, 90)
    P('ware_rack', 3.98, 0, -7.75, -90)
    P('kiln_board', 0.15, 1.85, RZ1 + T / 2, 0)
    P('barrel', -0.35, 0, RZ1 + 0.75)
    P('water_jar', 0.65, 0, RZ1 + 0.75, s=0.9)
    for z in (-7.6, -4.2):
        for x in (-2.9, 2.6):
            P('downlight', x, F1 - 0.12, z)


def loft(R):
    """Where the jars are painted, under the crown of the vault."""
    P, y = R.P, F1
    for x in (-2.35, 0.7):
        P('paint_table', x, y, -3.75, 180)
        P('paint_stool', x, y, -4.45, 0)
    P('ware_rack_low', -3.7, y, -6.4, 90)
    P('rug', 0.0, y + 0.002, -6.6, 90, s=0.72)
    P('sofa2', -0.2, y, RZ1 + 0.75, 0)
    P('coffee_table_rect', -0.2, y, -7.1)
    P('books_stack', 0.1, y + 0.42, -7.1, 20)
    P('floor_lamp', -1.75, y, RZ1 + 0.6)
    for (x, n, h) in ((3.75, 'jar_blue', 0.45), (-3.6, 'meiping_blue', 0.45)):
        P('plinth_low', x, y, -8.5)
        P(n, x, y + h, -8.5)
    P('plinth_low', 3.75, y, -5.6)
    P('big_pot_sky', 3.75, y + 0.45, -5.6)
    P('plant_fig_small', 3.75, y, -7.1)


def showroom(R):
    P = R.P
    y = 0.012
    left = A[0] - A[1]
    P('show_shelf', left + 0.23, y, -1.75, 90)
    P('show_shelf', left + 0.23, y, 1.0, 90)
    c = A[0]
    for (z, n, h, s) in ((-5.6, 'big_pot', 0.45, 1.0), ):
        P('plinth_low', c, y, z)
        P(n, c, y + h, z, s=s)
    for (x, z, n) in ((c - 1.9, -6.2, 'big_pot_red'), (c + 1.9, -6.2, 'meiping_blue'), (c + 2.45, -2.6, 'big_pot_iron'), (c + 2.45, 0.2, 'big_pot_sky')):
        P('plinth', x, y, z)
        P(n, x, y + 0.75, z)
    P('ware_rack_fired', c + 2.55, y, -1.2, -90, s=0.9)
    P('round_table', c + 0.55, y, 0.6)
    P('vase_table', c + 0.55, y + 0.75, 0.6)
    for (dx, dz, yaw, n) in ((0, -0.85, 0, 'clay_stool'), (0.85, 0, -90, 'clay_stool_white'), (0, 0.85, 180, 'clay_stool_blue')):
        P(n, c + 0.55 + dx, y, 0.6 + dz, yaw)
    P('plant_fig_small', c + 2.3, y, 2.7)
    for z in (-3.9, -0.4, 2.2):
        P('pendant_rattan', c, A[2] + A[1] - 0.02, z)


def yard(R):
    P = R.P
    P('clay_bin', C[0] - 1.75, 0, -3.55, 90, o=1)
    P('wedge_table', C[0] + 1.92, 0, 1.55, -90, o=1)
    P('ware_rack', C[0] + 2.12, 0, 3.75, -90, o=1)
    P('ware_rack', C[0] + 2.12, 0, -3.65, -90, o=1)
    P('kiln_cart', C[0] - 1.7, 0, 3.0, 0, o=1)
    for z in (-1.6, 1.7):
        P('shed_lamp', C[0], C[2] + C[1] - 0.02, z, o=1)


def behind(R):
    """Kitchen on the left, the drying room with its racks on the right."""
    P, y = R.P, 0.012
    zb = RZ0 + T / 2
    P('kitchen_base', -3.75, y, zb + 0.36, 0)
    P('kitchen_sink', -2.45, y, zb + 0.36, 0)
    P('kitchen_hob', -1.15, y, zb + 0.36, 0)
    P('hood', -1.15, 1.75, zb + 0.02, 0)
    P('kettle_set', -3.6, y + 0.92, zb + 0.34)
    P('fridge', 2.2, y, zb + 0.36, 0)
    P('sideboard_walnut', 0.55, y, zb + 0.28, 0)
    P('fruit_bowl', 0.55, y + 0.8, zb + 0.28)
    P('dining_table_marble', -0.6, y, -11.55, 0)
    P('tableware', -0.6, y + 0.76, -11.55, 0, s=0.9)
    for x in (-1.3, 0.1):
        P('dining_chair_leather', x, y, -12.3, 0)
        P('dining_chair_leather', x, y, -10.8, 180)
    P('pendant_linear', -0.6, F1 - 0.28, -11.55)
    for (x, z) in ((-3.3, -13.0), (1.7, -13.0), (-3.3, -10.4), (1.7, -10.4)):
        P('downlight', x, F1 - 0.27, z)
    P('plant_snake', -4.05, y, -9.75)
    for i, (x, n) in enumerate(((3.35, 'ware_rack'), (4.6, 'ware_rack'), (5.85, 'ware_rack'))):
        P(n, x, 0, -13.2, 90)
    P('saggar_stack_low', 8.6, 0, zb + 0.35, 0)
    P('barrel', 7.35, 0, zb + 0.5)
    P('ware_rack', 9.05, 0, -11.9, -90)
    for (x, z) in ((4.6, -10.4), (7.4, -12.4)):
        P('downlight', x, F1 - 0.27, z)


def upstairs(R):
    P, y = R.P, F1
    zb = RZ0 + T / 2
    P('rug_bed', -2.6, y + 0.002, -12.4, 90)
    P('bed_queen', -3.25, y, -12.2, 90)
    P('nightstand_oak', -4.1, y, -13.6, 90)
    P('table_lamp', -4.1, y + 0.55, -13.6)
    P('wardrobe_small', -2.0, y, RZ1 - T / 2 - 0.34, 180)
    P('desk_plain', -0.35, y, zb + 0.4, 0)
    P('desk_lamp', 0.1, y + 0.75, zb + 0.35)
    P('desk_chair_simple', -0.35, y, zb + 1.1, 180)
    P('plant_small', -0.95, y + 0.75, zb + 0.35)
    P('art_8', -3.6, y + 1.6, RZ1 - T / 2, 180)
    for (x, z) in ((-2.6, -10.6), (-0.6, -12.6)):
        P('downlight_soft', x, F2 - 0.31, z)
    # bath
    P('shower_sw', 2.25, y + 0.012, zb + 0.555, -90)         # against the right wall, open towards the door
    P('toilet', 1.12, y + 0.012, zb + 0.34, 0)
    P('vanity_small', 0.78 + 0.25, y + 0.012, -12.5, 90)          # small, or nobody gets past it to the toilet
    P('mirror', 0.78, y + 1.5, -12.5, 90)
    P('downlight', 1.8, F2 - 0.31, -12.9)
    # landing with the stair to the roof
    P('bookshelf_low', 3.9, y, RZ1 - T / 2 - 0.19, 180)
    P('armchair_leather', 7.7, y, -11.9, -20)
    P('side_table_wood', 8.55, y, -12.05)
    P('floor_lamp_tripod', 9.0, y, -10.85)
    P('rug_sand', 7.2, y + 0.002, -11.2)
    P('art_1', RX1 - T / 2, y + 1.65, -10.2, -90)
    for (x, z) in ((2.0, -10.6), (4.6, -11.0), (7.4, -11.0)):
        P('downlight_soft', x, F2 - 0.31, z)


def roof(R):
    P, y = R.P, F2
    P('outdoor_table', -1.9, y, -11.6, 0, o=1)
    for x in (-2.5, -1.3):
        P('bench', x, y, -12.35, 0, o=1)
        P('bench', x, y, -10.85, 180, o=1)
    P('sun_lounger', 4.6, y, -11.2, 0, o=1)
    P('sun_lounger_plain', 6.0, y, -11.2, 0, o=1)
    P('telescope', 8.6, y, -10.1, 0, o=1)
    P('planter_box', -3.4, y, RZ0 + 0.55, 0, o=1)
    P('planter_box', -1.2, y, RZ0 + 0.55, 0, o=1)
    P('lantern_big', 0.7, y, -9.75, o=1)
    P('lantern_big', -4.0, y, -9.75, o=1)
    P('water_jar_amber', 9.0, y, -12.4, o=1, s=0.8)


def outside(R):
    P = R.P
    x0, z0, x1, z1 = COURT
    P('kiln_sign', 0, 2.99, z1 - 0.36 + 0.09, 0, o=1, s=0.85)
    n = 5                                                                  # walls of saggars to both sides of the gate
    for i in range(n):
        P('saggar_wall' if i % 2 else 'saggar_wall', -3.2 - i * 1.62, YARD, z1 - 0.36, 0, o=1)
        if i < 5:
            P('saggar_wall' if i % 2 else 'saggar_wall', 3.2 + i * 1.62, YARD, z1 - 0.36, 0, o=1)
    for i in range(6):
        P('saggar_wall_low' if i % 2 else 'saggar_wall', x1 - 0.2, YARD, z1 - 1.35 - i * 1.62, 90, o=1)
    P('shard_heap', -13.6, YARD, -3.2, o=1)
    P('water_jar', 3.4, YARD, 8.0, o=1)
    P('water_jar_amber', 4.35, YARD, 7.75, o=1)
    P('lantern_big', -2.9, 0, 7.0, o=1)
    P('lantern_big', 2.9, 0, 7.0, o=1)
    P('ware_rack', 8.6, YARD, 6.6, 0, o=1)                                 # pots drying in the sun
    P('plinth_low', 11.4, YARD, 9.6, o=1)
    P('big_pot', 11.4, YARD + 0.45, 9.6, o=1)
    P('bed_grass', 9.6, YARD, 14.6, 20, o=1)
    P('bed_grass_c', 11.3, YARD, 13.2, 100, o=1)
    P('plant_bamboo', 12.2, YARD, 16.2, o=1)
    P('outdoor_table', 6.4, YARD, 12.6, 0, o=1)
    for (dx, dz, yaw, m) in ((-0.6, -0.8, 0, 'clay_stool'), (0.6, -0.8, 0, 'clay_stool_blue'), (-0.6, 0.8, 180, 'clay_stool_white'), (0.6, 0.8, 180, 'clay_stool')):
        P(m, 6.4 + dx, YARD, 12.6 + dz, yaw, o=1)
    P('saggar_stack', -7.6, YARD, 16.3, 0, o=1)
    P('fire_wood', -12.6, YARD, 16.2, 0, o=1)
    P('fire_wood', -14.4, YARD, 16.2, 0, o=1)


def kiln(R):
    P, v = R.P, R.v
    P('kiln_altar', K0 + 0.36, YARD + 1.86, KZ, 90, o=1, s=0.72)
    P('fire_wood_low', K0 + 1.3, YARD, KZ + 4.3, 90, o=1)
    P('fire_wood', K0 + 1.2, YARD, KZ - 4.15, 90, o=1)
    for i in range(12):                                                    # wood along the hill side, under the eaves
        x = K0 - 1.9 - i * 1.95
        P('fire_wood' if i % 2 else 'fire_wood', x, ground(x) - 0.05, KZ - WALK[1] - 0.82, 180, o=1, s=0.95)
    for i, d in enumerate(DOORS):                                          # what stands in the kiln, on the side of the hill
        for j, n in enumerate(('saggar_stack', 'saggar_stack', 'saggar_stack_low')):
            x = d + 2.5 - j * 1.75
            if K1 + 0.8 < x < K0 - 0.9:
                P(n, x, ground(x) + 0.02, KZ - KW + 0.42, 0)
    for k in range(6):                                                     # work lamps under the crown inside
        x = K0 - 2.2 - k * 4.2
        P('cage_lamp', x, ground(x) + 2.16, KZ)
    for (x, y, z) in v.lamps_at:                                           # lamps under the roof, over the steps
        P('shed_lamp', x, y, z, o=1, s=0.9)
