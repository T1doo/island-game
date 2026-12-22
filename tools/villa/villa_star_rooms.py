"""观星台, furnishing. Coordinates as in villa_star.py (x right, towards the trail; z towards the sea in the north, metres)."""
from villa_rest_rooms import Room
from villa_star import C, C0, C1, DOME, F0, F1, GATE, PZ, UX, X0, X1, ZB, ZF

BACK = ZB + 0.1                                 # face of the back wall


def furnish(v):
    import star_items  # noqa: F401
    R = Room(v)
    hall(R)
    dome(R)
    deck(R)
    court(R)


def hall(R):
    P, y = R.P, F0
    P('star_chart', 0.65, y + 1.52, BACK)
    P('low_chest', 2.24, y, -2.9, -90)
    P('book_pile', 2.24, y + 0.76, -3.15, 80)
    P('rush_mat', 0.55, y + 0.002, -1.55)
    P('chart_table', 0.55, y, -1.6, 180)
    P('scholar_chair', 0.4, y, -2.42, 0)
    P('sky_globe', -2.65, y, -0.55)
    P('book_case', X0 + 0.28, y, -2.0, 90)
    P('book_case', X0 + 0.28, y, 1.75, 90)
    P('kang_bed', -5.1, y, 2.02, 180)
    P('square_table_b', -4.6, y, -1.0)
    P('round_stool', -4.6, y, -1.72, 0)
    P('round_stool', -3.92, y, -1.0, -90)
    R.top(-5.03, -1.43, -4.17, -0.57, y + 0.76, 'tea')
    P('bonsai_stand', 2.2, y, 2.15, -90)
    P('fern_pot', -0.72, y, 2.2)
    P('palace_lantern', 0.55, C0, -1.35)
    P('palace_lantern', -4.6, C0, -0.6)
    P('palace_lantern_s', -2.2, C0, 2.05)
    P('switch', -0.8, y + 1.2, ZF - 0.12, 180)
    P('sign_star', (X0 + X1) / 2, y + 2.42, PZ + 0.1, 0)
    for x in (X0 + 1.0, X1 - 1.0):
        P('red_lantern', x, y + 1.93, PZ)


def dome(R):
    P, y, (cx, cz, _) = R.P, F1, DOME
    P('great_scope', cx, y, cz + 0.35)
    P('scholar_desk', X0 + 0.5, y, 0.35, 90)
    P('round_stool', X0 + 1.32, y, 0.35, -90)
    P('scroll_wide', -2.0, y + 1.25, BACK, 0)
    P('floor_lantern', UX - 0.4, y, 1.2)
    P('floor_lantern', X0 + 0.4, y, -1.75)
    P('switch', UX - 0.12, y + 1.2, 0.36, -90)


def deck(R):
    P, y = R.P, F1
    for x in (0.0, 1.35):
        P('star_couch', x, y, -0.4, 0)
    P('incense_table', 0.68, y, -1.05, 0)
    P('fern_pot', 2.1, y, -3.5)
    P('floor_lantern', 2.2, y, 3.35)
    P('floor_lantern', X0 + 0.45, y, 3.35)
    P('lean_bench', -4.2, y, 3.3, 180)
    P('bonsai_stand', -0.9, y, -3.55, 0)


def court(R):
    P = R.P
    P('armillary', 5.5, C, 2.2)
    P('sundial', 4.0, C, 5.2)
    P('scholar_rock_s', 7.6, C, -4.6, 30)
    P('scholar_rock_m', 4.4, C, -4.7, 200)
    for z in (GATE[0] - GATE[1] - 0.45, GATE[0] + GATE[1] + 0.5):
        P('floor_lantern', 8.1, C, z)
