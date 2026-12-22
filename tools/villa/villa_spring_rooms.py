"""云汤山居, furnishing. Coordinates as in villa_spring.py (x right, z towards the sea, metres); yaw 0 = the item faces +z."""
from villa_rest_rooms import Room
from villa_spring import BATH, C, C0, C1, DECK, DY, DZ1, EX1, EZ0, EZ1, F0, F1, GATE, POOL, PZ_LANTERN, RIM, U0, U1, X0, X1, ZB

BACK = ZB + 0.1                                 # face of the back wall


def furnish(v):
    import spring_items  # noqa: F401
    R = Room(v)
    hall(R)
    changing(R)
    lounge(R)
    bedroom(R)
    veranda(R)
    baths(R)
    garden(R)


def hall(R):
    P, y = R.P, F0
    P('low_chest', X0 + 0.32, y, -3.7, 90)
    P('flower_vase', X0 + 0.32, y + 0.76, -3.38)
    P('book_pile', X0 + 0.32, y + 0.76, -4.0, 78)
    P('scroll_land', -7.9, y + 0.74, MID_B, 180)
    P('bonsai_stand', X0 + 0.42, y, -5.7, 90)
    P('square_table_b', -7.0, y, -3.7)
    P('scholar_chair', -7.0, y, -2.78, 180)
    P('scholar_chair', -7.0, y, -4.62, 0)
    R.top(-7.43, -4.13, -6.57, -3.27, y + 0.76, 'tea')
    P('palace_lantern', -7.0, C0, -3.4)
    P('palace_lantern_s', -3.35, C0, -3.4)
    P('fern_pot', X1 - 0.42, y, -2.5)
    P('switch', X1 - 0.1, y + 1.2, -3.05, -90)


MID_B = -2.1                                    # back face of the partition


def changing(R):
    P, y = R.P, F0
    P('basket_shelf', -8.15, y, -1.68, 0)
    P('wash_counter', -5.66, y, -0.2, -90)
    P('round_stool', -6.3, y, 0.25, 90)
    P('robe_rack', -9.02, y, 0.55, 90)
    P('rush_mat_s', -7.4, y + 0.002, 0.1, 90)
    P('palace_lantern_s', -7.4, C0 - 0.02, 0.1)
    P('switch', -5.4, y + 1.2, 1.15, -90)
    P('noren', -6.7, y + 2.52, 1.86, 0)


def lounge(R):
    P, y = R.P, F0
    P('rush_mat', -3.35, y + 0.002, -0.15, 90)
    P('tea_table_low', -3.35, y + 0.014, -0.15, 90)
    P('floor_cushion', -4.12, y + 0.014, -0.15, 90)
    P('floor_cushion_b', -2.58, y + 0.014, -0.15, -90)
    P('floor_cushion_b', -3.35, y + 0.014, -1.12, 0)
    R.top(-3.7, -0.75, -3.0, 0.45, y + 0.345, 'tea')
    P('tea_shelf', -5.03, y, -1.05, 90)
    P('brazier', -4.7, y, 1.05, 130)
    P('bonsai_stand', -1.85, y, 1.12, -90)
    P('palace_lantern', -3.35, C0, -0.15)


def bedroom(R):
    P, y = R.P, F1
    P('lattice_bed', -3.35, y, -3.15, -90)
    P('floor_lantern', -2.6, y, -4.55)
    P('rush_mat_s', -5.35, y + 0.002, -3.1, 90)
    P('wedding_chest', -5.6, y, -4.98, 0)
    P('low_chest', U0 + 0.32, y, -4.75, 90)
    P('flower_vase', U0 + 0.32, y + 0.76, -4.45)
    P('towel_stack', U0 + 0.32, y + 0.76, -5.0)
    P('wood_tub', -7.35, y, -0.98, 0)
    P('tub_stool', -7.8, y, -1.9, 180)
    P('fold_screen', -6.1, y, -1.75, 90)
    P('kang_bed', -3.35, y, -0.68, 180)
    P('incense_table', -8.25, y, -2.6, 90)
    P('scroll_wide', -7.75, y + 1.35, BACK, 0)
    P('palace_lantern', -5.4, C1, -3.1)
    P('palace_lantern_s', -7.4, C1, -1.3)
    P('switch', -5.72, y + 1.2, -0.1, 180)


def veranda(R):
    P, y = R.P, F0
    P('sign_spring', PZ_LANTERN[0] + 0.12, y + 2.62, -3.9, 90)
    for (x, z) in ((X0 + 0.9, 3.24), (-5.0, 3.24), (-2.0, 3.24), (-0.22, -5.4), (-0.22, -1.0), (-0.22, 2.1)):
        P('red_lantern', x, y + 1.96, z)
    P('lean_bench', -2.35, y, 2.95, 180)
    P('fern_pot', -0.72, y, 2.75)
    P('fern_pot', -0.72, y, -5.9)
    y = F1
    P('square_table_b', -7.6, y, 1.35)
    P('bamboo_chair', -8.42, y, 1.25, 22)
    P('bamboo_chair', -6.78, y, 1.25, -22)
    R.top(-8.03, 0.92, -7.17, 1.78, y + 0.76, 'tea')
    P('bamboo_chair', -3.4, y, 1.05, 12)
    P('bamboo_chair', -2.45, y, 1.05, -12)
    for x in (-8.0, -5.4, -2.8):
        P('red_lantern', x, y + 2.28, 2.12)


def baths(R):
    P = R.P
    x0, z0, x1, z1 = POOL
    y = C
    # boulders round the pool: (name, x, z, turn); the side of the steps and the backs of the seats stay open
    for (n, x, z, a) in (
            ('spring_rock_d', x1 + 0.95, z1 - 1.4, 40), ('spring_rock_e', x1 + 0.85, 0.75, 110), ('spring_rock_d', x1 + 0.75, -0.75, 200), ('spring_rock_b', x1 + 0.35, -2.1, 15),
            ('spring_rock_b', x1 + 0.45, 2.15, 250), ('spring_rock', x1 + 0.3, z1 + 0.45, 60), ('spring_rock_c', x1 - 0.75, z1 + 0.5, 140), ('spring_rock_b', x1 - 1.95, z1 + 0.6, 185),
            ('spring_rock_c', x1 - 3.05, z1 + 0.45, 20), ('spring_rock', x0 + 1.6, z1 + 0.55, 305), ('spring_rock_c', x0 + 0.55, z1 + 0.45, 75), ('spring_rock_b', x0 - 0.35, z1 + 0.35, 120),
            ('spring_rock_c', x0 - 0.42, 3.35, 200), ('spring_rock_c', x0 - 0.4, 2.2, 10), ('spring_rock', x0 - 0.45, 1.15, 95),
            ('spring_rock_c', x1 - 1.05, z0 - 0.45, 40), ('spring_rock', x1 - 2.25, z0 - 0.55, 160), ('spring_rock_c', x1 - 3.2, z0 - 0.5, 260),
            ('spring_rock_c', 5.3, 1.7, 33), ('spring_rock', 6.9, 3.6, 77)):
        P(n, x, (y - 0.06) if x < 5.0 or x > 7.5 or z > z1 or z < z0 else y - 1.12, z, a)
    P('spring_mouth', x1 + 0.35, y - 0.05, 1.45, -90)
    P('float_tray', 4.9, y + 0.02 - 0.1 - 0.018, 3.1, 30)
    P('float_tray', (BATH[0] + BATH[2]) / 2 + 0.5, RIM - 0.08 - 0.018, BATH[1] + 1.35, 200)
    # the covered bath
    P('bath_set', DECK[0] + 0.85, DY, BATH[3] - 0.6, 90)
    P('towel_stack', DECK[1] - 0.62, DY + 0.46, 5.35)
    P('tub_stool', DECK[1] - 0.75, DY, BATH[1] + 0.2, -90)
    P('noren', -6.0, DY + 2.32, 4.55, 0)
    P('palace_lantern', (BATH[0] + BATH[2]) / 2, DY + 3.35, 6.9)
    P('bench', -6.0, DY, DZ1 - 0.98, 0)


def garden(R):
    P, y = R.P, C
    P('deer_scarer', 3.6, y, -4.4, 30)
    P('scholar_rock_s', 1.0, y, -7.4, 30)
    P('scholar_rock_m', EX1 - 0.9, y, -7.2, 80)
    P('noren', GATE, y + 2.18, EZ0 - 0.32, 0)
    for (x, z) in ((GATE - 1.35, EZ0 + 0.75), (2.0, -2.6), (EX1 - 0.6, EZ1 - 0.7), (0.75, EZ1 - 0.7)):
        P('floor_lantern', x, y, z)

