"""听松茶舍, furnishing. Coordinates as in villa_tea.py (x right, z towards the sunset, metres); yaw 0 = the item faces +z."""
import math

from villa_rest_rooms import Room
from villa_tea import C, C0, C1, F0, F1, PAV, POND

BACK = -7.3                                     # face of the back wall


def furnish(v):
    import mount_items  # noqa: F401
    R = Room(v)
    hall(R)
    upstairs(R)
    balcony(R)
    garden(R)
    lanterns(R)
    staff(R)


def table(R, x, z, y, kind='square_table', seats='NESW', stool='round_stool', off=0.67, menu='tea', h=0.76, half=0.47):
    """A square table with stools on the named sides."""
    R.P(kind, x, y, z)
    for s in seats:
        dx, dz, yaw = {'N': (0, -1, 0), 'S': (0, 1, 180), 'W': (-1, 0, 90), 'E': (1, 0, -90)}[s]
        R.P(stool, x + dx * off, y, z + dz * off, yaw)
    if menu:
        R.top(x - half, z - half, x + half, z + half, y + h, menu)


def hall(R):
    P, y = R.P, F0
    P('tea_wall', -2.75, y, BACK + 0.18)
    P('tea_counter', -2.78, y, -5.55)
    table(R, -3.1, -2.95, y)
    table(R, 3.15, -3.35, y)
    P('low_chest', 1.05, y, BACK + 0.22, 0)
    P('flower_vase', 0.72, 0.76, BACK + 0.22)
    P('book_pile', 1.35, 0.76, BACK + 0.22, 9)
    P('scroll_poem', 1.05, 1.42, BACK, 0)
    P('bonsai_stand', 4.42, y, -1.6, -90)
    P('fern_pot', -4.42, y, -1.55)
    for (x, z) in ((-3.1, -2.95), (3.15, -3.35)):
        P('palace_lantern', x, C0, z)
    P('palace_lantern', 0.0, C0, -2.1)
    P('palace_lantern_s', -2.6, C0, -5.9)
    P('switch', 1.45, 1.2, -1.32, 180)
    P('sign_tea', 0.0, 2.52, 0.5, 0)
    for x in (-4.6, 4.6):
        P('red_lantern', x, 2.22, 0.42)
    for x in (-2.9, 2.9):
        P('red_lantern', x, 1.93, 0.42)


def upstairs(R):
    P, y = R.P, F1
    # behind the round screen: low table before the round window
    P('rush_mat', -2.55, y + 0.002, -4.7, 90)
    P('tea_table_low', -2.55, y + 0.014, -4.7, 90)
    P('floor_cushion', -2.55, y + 0.014, -5.75, 0)
    P('floor_cushion_b', -2.55, y + 0.014, -3.65, 180)
    P('floor_cushion_b', -3.32, y + 0.014, -4.7, 90)
    R.top(-2.9, -5.3, -2.2, -4.1, y + 0.345, 'tea')
    P('incense_table', -3.35, y, -6.95, 0)
    P('scroll_wide', -2.55, y + 1.2, BACK, 0)
    P('bonsai_stand', -3.5, y, -3.0, 90)
    P('palace_lantern', -2.55, C1, -4.7)
    # the other side: games table, books, a day bed by the garden window
    P('square_table_bare', 1.0, y, -4.35)
    for (dx, yaw) in ((-0.67, 90), (0.67, -90)):
        P('round_stool', 1.0 + dx, y, -4.35, yaw)
    P('game_board', 1.0, y + 0.761, -4.35)
    P('kang_bed', 3.35, y, -4.4, -90)
    P('tea_shelf', 3.55, y, -6.75, -90)
    P('palace_lantern', 1.0, C1, -4.35)
    P('switch', -0.85, y + 1.2, -2.72, 180)


def balcony(R):
    P, y = R.P, F1
    for s in (-1, 1):
        x = s * 2.3
        P('square_table_b', x, y, -1.62)
        P('bamboo_chair', x - 0.82, y, -1.72, 22)
        P('bamboo_chair', x + 0.82, y, -1.72, -22)
        R.top(x - 0.43, -2.05, x + 0.43, -1.19, y + 0.76, 'tea')
    for x in (-3.2, 3.2):
        P('red_lantern', x, y + 2.28, -0.7)
    P('fern_pot', 4.4, y, -1.0)
    P('fern_pot', -4.4, y, -1.0)


def garden(R):
    P = R.P
    cx, cz, q = PAV
    y = C + 0.3
    P('guzheng', cx, y, cz + 0.28, 0)
    P('guzheng_stool', cx, y, cz - 0.42, 0)
    P('incense_table', cx + 0.95, y, cz + 0.75, -90)
    P('palace_lantern_s', cx, y + 2.6, cz)
    w = C + 0.02 - 0.17
    for (x, z, n) in ((5.6, 2.1, 'lotus'), (6.7, 2.6, 'lotus_b'), (9.9, 2.0, 'lotus'), (8.4, 1.9, 'lotus_b'), (5.6, 6.6, 'lotus_b'), (6.5, 3.6, 'lotus_b')):
        P(n, x, w, z, (x * 77) % 360)
    P('scholar_rock', 8.2, C, -1.7, 20)
    P('scholar_rock_m', 9.3, C, -2.1, 100)
    P('scholar_rock_s', 7.35, C, -1.35, 200)
    P('scholar_rock_s', -5.2, C, 6.7, 60)
    # a bamboo table on the court, out in the sun
    P('square_table_b', -3.7, C, 4.3)
    for (dx, dz, yaw) in ((-0.8, 0.0, 90), (0.0, -0.8, 0), (0.0, 0.8, 180)):
        P('bamboo_chair', -3.7 + dx, C, 4.3 + dz, yaw)
    R.top(-4.13, 3.87, -3.27, 4.73, C + 0.76, 'tea')


def lanterns(R):
    P = R.P
    for (x, z) in ((-1.65, 7.4), (1.65, 7.4)):
        P('floor_lantern', x, C, z)


def staff(R):
    """The tea master behind the counter and a waiter who goes round the tables."""
    def post(role, x, y, z, yaw, path=None):
        d = dict(role=role, at=[x, y, z], r=round(math.radians(yaw), 4))
        if path:
            d['path'] = [list(p) for p in path]
        R.v.col.extra.setdefault('staff', []).append(d)
    post('bartender', -2.78, 0, -6.3, 0)
