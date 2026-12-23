"""听松书屋, furnishing. Coordinates as in villa_study.py (x right, z towards the sunset, metres); yaw 0 = the item faces +z."""
from villa_rest_rooms import Room
from villa_study import C, C0, C1, F0, F1, PAV

BACK = -7.3                                     # face of the back wall


def furnish(v):
    import study_items  # noqa: F401
    R = Room(v)
    hall(R)
    upstairs(R)
    balcony(R)
    garden(R)
    lanterns(R)


def hall(R):
    P, y = R.P, F0
    # the writer sits before the books and looks out to the sea
    P('book_wall', -2.75, y, BACK + 0.18)
    P('writing_desk', -2.9, y, -4.05, 180)
    P('scholar_chair', -2.9, y, -4.86, 0)
    P('scroll_jar', -4.35, y, -4.35)
    P('rush_mat', -2.9, y + 0.002, -4.45)
    # what the player has written hangs before the door, between two posts
    P('poem_screen', 0.515, y, -5.0)
    for i in range(3):
        P('poem_frame', 0.515 + (i - 1) * 0.72, y + 1.41, -4.978)
    P('low_chest', 0.515, y, -4.72)
    P('book_pile', 0.86, y + 0.76, -4.72, 12)
    P('incense_table', 4.42, y, -4.9, -90)
    P('flower_vase', 4.42, y + 0.26, -4.9)
    P('xiangqi_table', 3.3, y, -3.35, 90)
    P('scroll_poem', 1.05, 1.42, BACK, 0)
    P('bonsai_stand', 4.42, y, -1.6, -90)
    P('fern_pot', -4.42, y, -1.55)
    P('palace_lantern', -2.9, C0, -3.95)
    P('palace_lantern', 3.3, C0, -3.35)
    P('palace_lantern', 0.0, C0, -2.1)
    P('palace_lantern_s', -2.6, C0, -5.9)
    P('switch', 1.45, 1.2, -1.32, 180)
    P('sign_study', 0.0, 2.52, 0.5, 0)
    for x in (-4.6, 4.6):
        P('red_lantern', x, 2.22, 0.42)
    for x in (-2.9, 2.9):
        P('red_lantern', x, 1.93, 0.42)


def upstairs(R):
    P, y = R.P, F1
    # behind the round screen: a bare room to sit still in, before the round window
    P('rush_mat', -2.55, y + 0.002, -4.7, 90)
    P('floor_cushion_still', -2.45, y + 0.014, -4.7, -90)
    P('incense_table', -3.45, y, -4.7, 90)
    P('book_pile', -1.7, y + 0.014, -5.85, 24)
    P('scroll_wide', -2.55, y + 1.2, BACK, 0)
    P('low_chest', -2.55, y, BACK + 0.22, 0)
    P('bonsai_small', -2.3, y + 0.76, BACK + 0.2)
    P('bonsai_stand', -3.5, y, -3.0, 90)
    P('palace_lantern', -2.55, C1, -4.7)
    # the other side: books and a day bed by the garden window, a table to spread them on
    P('square_table_bare', 0.75, y, -4.2)
    P('book_pile', 0.55, y + 0.76, -4.05, -14)
    P('round_stool', 0.08, y, -4.2, 90)
    P('round_stool', 1.42, y, -4.2, -90)
    P('kang_bed', 3.35, y, -4.4, -90)
    P('book_case', 3.62, y, -6.4, -90)
    P('palace_lantern', 0.75, C1, -4.2)
    P('switch', -0.85, y + 1.2, -2.72, 180)


def balcony(R):
    P, y = R.P, F1
    for s in (-1, 1):
        x = s * 2.45                                                         # by the wall: the way along the railing stays free
        P('square_table_b', x, y, -2.04)
        P('bamboo_chair', x - 0.82, y, -2.08, 14)
        P('bamboo_chair', x + 0.82, y, -2.08, -14)
    R.top(2.45 - 0.43, -2.47, 2.45 + 0.43, -1.61, y + 0.76, 'tea')
    for x in (-3.2, 3.2):
        P('red_lantern', x, y + 2.28, -0.7)
    P('fern_pot', 4.4, y, -1.0)
    P('fern_pot', -4.4, y, -1.0)


def garden(R):
    P = R.P
    cx, cz, q = PAV
    y = C + 0.3
    P('guqin', cx, y, cz + 0.32, 180)
    P('qin_stool', cx, y, cz - 0.11, 0)                                     # its edge 0.28 from the middle of the strings: that is where hands reach them
    P('incense_table', cx + 0.95, y, cz + 0.8, -90)
    P('palace_lantern_s', cx, y + 2.6, cz)
    w = C + 0.02 - 0.17
    for (x, z, n) in ((5.6, 2.1, 'lotus'), (6.7, 2.6, 'lotus_b'), (9.9, 2.0, 'lotus'), (8.4, 1.9, 'lotus_b'), (5.6, 6.6, 'lotus_b'), (6.5, 3.6, 'lotus_b')):
        P(n, x, w, z, (x * 77) % 360)
    P('scholar_rock', 8.2, C, -1.7, 20)
    P('scholar_rock_m', 9.3, C, -2.1, 100)
    P('scholar_rock_s', 7.35, C, -1.35, 200)
    P('scholar_rock_s', -5.2, C, 6.7, 60)
    # books in the sun on the court, a bench beside them
    P('book_airing', -3.6, C, 3.9, 90)
    P('lean_bench', -5.35, C, 3.9, 90)


def lanterns(R):
    P = R.P
    for (x, z) in ((-1.65, 7.4), (1.65, 7.4)):
        P('floor_lantern', x, C, z)
