"""「半山村」, furnishing: one function per cottage in its own metres (front to +z, floor at y 0, upper floor at F1), called
before the house is put in its place. `outdoors` is in village metres.

`N`, `S`, `E`, `W` hang or stand a thing against the inside of that wall: `along` is x or z, `off` how far its origin keeps from the wall.
"""
from cottage import C0, F1, H, YARD

UP = F1 + 0.012


class Rooms:
    def __init__(self, h):
        self.h, self.v = h, h.v
        self.x, self.z = h.X - H, h.Z - H

    def P(self, name, x, y, z, yaw=0.0, **kw):
        self.v.put(name, x, y, z, yaw, **kw)

    def N(self, name, along, y=0.0, off=0.0, **kw):
        self.P(name, along, y, -self.z + off + 0.004, 0, **kw)

    def S(self, name, along, y=0.0, off=0.0, **kw):
        self.P(name, along, y, self.z - off - 0.004, 180, **kw)

    def E(self, name, along, y=0.0, off=0.0, **kw):
        self.P(name, self.x - off - 0.004, y, along, -90, **kw)

    def W(self, name, along, y=0.0, off=0.0, **kw):
        self.P(name, -self.x + off + 0.004, y, along, 90, **kw)

    def chairs(self, name, x, z, y=0.0, dx=0.93, dz=0.0, only='NSEW'):
        """Chairs round a table at (x, z): at its ends (dx) and sides (dz); each looks at the table."""
        for k, a, b, yaw in (('W', -dx, 0, 90), ('E', dx, 0, -90), ('N', 0, -dz, 0), ('S', 0, dz, 180)):
            if k in only and (dx if k in 'WE' else dz):
                self.P(name, x + a, y, z + b, yaw)

    # outside, at the height of the yard
    def front(self, name, x, y=YARD, off=0.0, **kw):
        self.P(name, x, y, self.h.Z + H + off, 0, **kw)

    def side(self, s, name, z, y=YARD, off=0.0, **kw):
        self.P(name, s * (self.h.X + H + off), y, z, 90 * s, **kw)

    def back(self, name, x, y=YARD, off=0.0, **kw):
        self.P(name, x, y, -self.h.Z - H - off, 180, **kw)

    def fence(self, kind, z, gate, x0, x1, wide=1.7, sides=0):
        """Pickets along the front of the yard with a gap for the gate; `sides`: so many lengths back from its ends towards the house."""
        for s, end in ((-1, x0), (1, x1)):
            a = gate + s * wide / 2
            n = max(0, round((end - a) * s / 1.6))
            for i in range(n):
                self.P(kind, a + s * 1.6 * (i + 0.5), YARD, z, 0 if s > 0 else 180)
            c = a + s * 1.6 * n
            for i in range(sides):
                self.P(kind, c, YARD, z - 1.6 * (i + 0.5), 90)


# ------------------------------------------------------------------------------------------------------------------- 海婶家
def hai(h):
    R = Rooms(h)
    P, N, S, E, W = R.P, R.N, R.S, R.E, R.W
    # the kitchen in the east
    E('v_range_sea', -1.3, off=0.32)
    E('v_sink', 0.6, off=0.31)
    E('v_counter_veg', 2.0, off=0.3)
    E('v_shelf_hai', 2.25, 1.28)
    S('v_dresser_sea', 2.46, off=0.22)
    P('v_table', 1.55, 0, 0.6)
    R.chairs('v_chair_sea', 1.55, 0.6, dz=0.68)
    P('v_lamp_sea', 1.55, C0, 0.6)
    N('v_broom', 2.95)
    # the living room in the west
    W('v_settee_sea', 1.0, off=0.33)
    P('v_rug', -3.0, 0.004, 0.9, 90)
    P('v_rocker', -2.6, 0, -0.55, 25)
    N('v_chest', -3.6, off=0.22)
    P('v_night', -4.45, 0, -0.35, 90)
    N('v_basket_full', -1.55, off=0.32)
    S('v_pegs_hai', -1.98)
    P('v_lamp_white', -2.9, C0, 0.5)
    W('v_pic_boat', -1.5, 1.62)
    # upstairs: her room
    y, wall = UP, -1.25 + 0.07
    P('v_bed_hai', -1.72, y, 1.2, -90)
    P('v_night_sea', -0.88, y, 0.15, -90)
    P('v_night_sea', -0.88, y, 2.25, -90)
    W('v_wardrobe_sea', -0.6, y, off=0.27)
    W('v_chest_sea', 2.45, y, off=0.22)
    P('v_rug_b', -3.35, y, 1.0, 90)
    P('v_pic_sunset', -0.674, F1 + 1.62, 1.2, -90)
    P('v_lamp_white', -2.4, h.eave, 1.2)
    # 豆豆's
    P('v_bed_red', 4.26, y, wall + 1.03, 0)
    P('v_night_red', 4.52, y, 1.18, -90)
    S('v_desk_sea', 1.35, y, off=0.31)
    P('v_chair_red', 1.35, y, 2.32, 0)
    P('v_shelf_boats', -0.526, F1 + 1.25, 1.2, 90)
    P('v_kite', 2.55, F1 + 1.62, wall + 0.006, 0)
    P('v_toys', 3.35, y, 2.9, 180)
    P('v_rug_t', 2.2, y, 0.55)
    E('v_sheets', 2.25, F1 + 1.4)
    P('v_lamp_red', 2.1, h.eave, 0.9)
    # the bath
    P('bathtub', 4.27, y + 0.01, -2.3, 180)
    N('toilet', 2.5, y + 0.01, off=0.31)
    P('vanity_oak', 3.05, y + 0.01, -1.6, 180)
    P('mirror', 3.05, F1 + 1.62, -1.33, 180)
    P('bath_mat', 3.45, y + 0.01, -2.3, 90)
    P('v_lamp_white', 3.2, h.eave, -2.3)
    # the landing
    W('v_chest_shells', -2.3, y, off=0.22)
    P('v_lamp_sea', -3.2, h.eave, -2.2)
    # outside
    R.P('v_name_hai', 0.05, 1.62, h.Z + H + 0.004)
    R.P('v_porch_lamp', -1.72, 1.75, h.Z + H + 0.004)
    f = h.Z + H
    P('v_mat', -0.9, -0.02, f + 0.4)
    P('v_shoes_hai', 0.05, -0.02, f + 0.3)
    P('v_bench_white', -3.1, -0.02, f + 0.32)
    P('v_crates', 1.4, -0.02, f + 0.32)
    P('v_pots', 2.6, -0.02, f + 1.5)
    P('v_strings', -2.0, 2.05, f + 1.95)
    R.front('v_climber', 4.45)
    R.back('v_border', -3.4), R.back('v_border_c', -2.2), R.back('v_border', -1.0)
    R.back('v_barrel', 2.3, off=0.36)
    R.side(-1, 'v_border_b', 2.3), R.side(-1, 'v_border', -0.6)
    R.side(1, 'v_border_c', 0.6), R.side(1, 'v_border', 1.7), R.side(1, 'v_climber_yellow', 2.7)
    P('v_line', -1.4, YARD, -6.3, 0)
    P('v_mailbox_sea', 0.55, YARD, f + 3.45, 0)
    P('v_veg_cabbage', 3.7, YARD, -6.1), P('v_veg_carrot', 3.7, YARD, -7.45)
    P('v_basket', 0.62, YARD, -4.95, 20)
    R.fence('v_fence', f + 3.75, -0.9, -5.6, 5.6)


# ------------------------------------------------------------------------------------------------------------- 大刘 and 小鱼儿
def liu(h):
    R = Rooms(h)
    P, N, S, E, W = R.P, R.N, R.S, R.E, R.W
    W('v_range', -1.2, off=0.32)
    W('v_sink_red', 0.9, off=0.31)
    W('v_counter_veg_red', 2.05, off=0.3)
    P('v_table_play', -0.95, 0, 0.35)
    R.chairs('v_chair_red', -0.95, 0.35, dx=0.88, dz=0.68)
    P('v_lamp_red', -0.95, C0, 0.35)
    S('v_pegs_liu', -1.16)
    S('v_dresser_red', 1.16, off=0.22)
    E('v_settee', 1.1, off=0.33)
    P('v_rug', 2.3, 0.004, 0.9, 90)
    P('v_whale', 2.25, 0.02, 0.95, 30)
    E('v_rescue', -1.35, 1.6)
    N('v_chest_red', 2.75, off=0.22)
    P('v_lamp_white', 2.0, C0, 0.6)
    # 小鱼儿's room
    y = UP
    P('v_bed_red', -R.x + 0.52, y, -0.75, 0)
    P('v_night_red', -R.x + 0.22, y, 0.55, 90)
    S('v_desk', -2.35, y, off=0.31)
    P('v_chair_red', -2.35, y, 2.22, 0)
    P('v_sheets', -1.176, F1 + 1.42, 1.35, -90)
    P('v_shelf_shells', -1.176, F1 + 1.05, 2.55, -90)
    P('v_rug_s', -2.0, y, 0.9, 90)
    P('v_toys', -1.37, y, -1.35, -90)
    P('v_lamp_red_long', -2.3, h.ridge - 0.3, 0)
    # 大刘's
    E('v_bed_liu', 0.0, y, off=1.02)
    E('v_night_red', 1.0, y, off=0.2)
    P('v_wardrobe_red', -0.75, y, 0.95, 90)
    E('v_chest', 2.2, y, off=0.22)
    P('v_rug_t', 0.95, y, 0.0, 90)
    P('v_rocker', 0.6, y, 2.35, 160)
    P('v_lamp_white_long', 1.6, h.ridge - 0.3, 0)
    # outside
    f = h.Z + H
    P('v_name_liu', 0.98, 1.62, f + 0.004)
    P('v_porch_lamp', -0.72, 1.75, f + 0.004)
    P('v_mat', 0, -0.02, f + 0.36)
    P('v_shoes_liu', 0.9, -0.02, f + 0.25)
    P('v_bench_red', -2.35, -0.02, f + 0.32)
    P('v_pots_b', 2.75, -0.02, f + 1.35)
    R.side(1, 'v_border', 2.3), R.side(1, 'v_border_c', 0.0), R.side(1, 'v_border', -1.1), R.side(1, 'v_climber_red', -2.3)
    R.side(-1, 'v_border_c', 0.9), R.side(-1, 'v_border', 2.0)
    R.back('v_barrel', -2.9, off=0.36)
    R.back('v_border', 1.6), R.back('v_border_c', 2.8), R.back('v_border', 0.4)
    P('v_mailbox', -1.35, YARD, f + 3.0)
    P('v_veg_tomato', -0.9, YARD, -5.3), P('v_veg_carrot', 1.7, YARD, -5.3)
    R.fence('v_fence', f + 3.3, 0.0, -5.2, 5.2)


# --------------------------------------------------------------------------------------------------------------------- 米朵
def mi(h):
    R = Rooms(h)
    P, N, S, E, W = R.P, R.N, R.S, R.E, R.W
    W('v_range_mustard', -1.2, off=0.32)
    W('v_sink_mustard', 0.9, off=0.31)
    W('v_counter_mustard', 2.05, off=0.3)
    P('v_table_small', -1.35, 0, -0.45)
    R.chairs('v_chair_mustard', -1.35, -0.45, dx=0.72)
    P('v_lamp_mustard', -1.35, C0, -0.45)
    S('v_pegs_mi', -1.87)
    # the studio under the great window
    P('v_easel', 1.55, 0, -0.35, -28)
    P('v_paint_table', 2.62, 0, 0.48, -62)
    P('v_stool_mustard', 1.75, 0, 0.85)
    P('v_easel_b', 2.95, 0, -1.25, -50)
    N('v_canvases', 1.75)
    P('v_rug_b', 1.6, 0.004, 0.75, 0)
    E('v_shelf_tubes', 2.35, 1.2)
    E('v_pic_vase', -0.6, 1.75)
    E('v_pic_sunset', -1.95, 2.85)
    E('v_pic_boat', -0.6, 2.85)
    P('v_lamp_mustard_long', 1.9, h.ridge - 0.3, 0.2)
    # the loft
    y = UP
    W('v_bed_mi', 0.6, y, off=1.02)
    W('v_night_mustard', 1.6, y, off=0.2)
    S('v_chest', -0.75, y, off=0.22)
    P('v_rug_t', -0.85, y, 0.5, 90)
    W('v_pic_shroom', -0.75, F1 + 1.45)
    P('v_lamp_white_long', -1.6, h.ridge - 0.3, 0.2)
    # outside
    f = h.Z + H
    P('v_name_mi', -0.05, 1.62, f + 0.004)
    P('v_porch_lamp', -1.78, 1.7, f + 0.004)
    P('v_mat', -1.0, -0.02, f + 0.32)
    P('v_shoes_mi', -0.42, -0.02, f + 0.2)
    P('v_pots', 1.0, YARD, f + 0.5), P('v_pots_b', 2.4, YARD, f + 0.5)
    R.front('v_climber', 3.45), R.front('v_border_b', -2.75)
    R.side(1, 'v_border_c', 0.4), R.side(1, 'v_border_b', 1.5), R.side(1, 'v_border', -0.7)
    R.side(-1, 'v_border', 0.9), R.side(-1, 'v_border_b', 2.0)
    R.back('v_barrel', -2.9, off=0.36)
    P('v_bench', 5.2, YARD, 0.8, 90)
    P('v_mailbox_mustard', 0.35, YARD, f + 3.0)
    P('v_veg_flowers', 2.6, YARD, f + 2.35)
    R.fence('v_fence_blue', f + 3.3, -1.0, -5.4, 5.4)


# --------------------------------------------------------------------------------------------------------------------- 小棠
def tang(h):
    R = Rooms(h)
    P, N, S, E, W = R.P, R.N, R.S, R.E, R.W
    E('v_range_mustard', -1.55, off=0.32)
    E('v_counter_juice', -0.38, off=0.3)
    E('v_sink_mustard', 0.85, off=0.31)
    E('v_shelf_bottles', -0.38, 1.3)
    S('v_pic_board', 1.18, 1.6)
    P('v_table_mustard', 1.25, 0, 0.35, 90)
    R.chairs('v_chair_mustard', 1.25, 0.35, dx=0.66)
    P('v_lamp_mustard', 1.25, C0, 0.35)
    W('v_settee_mustard', 0.8, off=0.33)
    P('v_rug', -2.1, 0.004, 0.8, 90)
    W('v_dresser_mustard', -1.05, off=0.22)
    N('v_player', -2.85, off=0.2)
    S('v_pegs_tang', -1.15)
    P('v_lamp_white', -1.9, C0, 0.6)
    y = UP
    E('v_bed_tang', 0.6, y, off=1.02)
    E('v_night_mustard', -0.38, y, off=0.2)
    E('v_chest_yin', 2.05, y, off=0.22)
    W('v_wardrobe_mustard', -1.25, y, off=0.27)
    W('v_desk', 0.3, y, off=0.31)
    P('v_chair_mustard', -2.72, y, 0.3, -90)
    P('v_rocker', -2.55, y, 1.95, 140)
    P('v_rug_b', 0.3, y, 0.6)
    W('v_pic_vase', 1.75, F1 + 1.45)
    P('v_lamp_mustard_long', 0.4, h.ridge - 0.3, 0.3)
    f = h.Z + H
    P('v_name_tang', 0.98, 1.62, f + 0.004)
    P('v_porch_lamp', -0.72, 1.75, f + 0.004)
    P('v_mat', 0, -0.02, f + 0.36)
    P('v_shoes_tang', 0.9, -0.02, f + 0.25)
    P('v_pots', -1.5, -0.02, f + 0.45)
    P('v_pots_b', 1.5, F1 - 0.03, f + 0.4)
    P('v_stool_mustard', -1.45, F1 - 0.03, f + 0.75)
    R.front('v_climber_yellow', -3.55), R.front('v_climber_white', 3.55), R.front('v_border_c', 2.7), R.front('v_border', -2.7)
    R.side(1, 'v_border_c', 1.2), R.side(1, 'v_border', 2.3), R.side(1, 'v_border', 0.0)
    R.side(-1, 'v_border_c', 0.8), R.side(-1, 'v_border', -0.3)
    R.back('v_barrel', 3.2, off=0.36)
    P('v_mailbox_mustard', 1.35, YARD, f + 3.0)
    P('v_veg_flowers', -3.5, YARD, f + 2.0), P('v_veg_carrot', 3.5, YARD, f + 2.0)
    R.fence('v_fence_wood', f + 3.3, 0.0, -5.4, 5.4)


# ------------------------------------------------------------------------------------------------------- 阿贵, 阿音 upstairs
def gui(h):
    R = Rooms(h)
    P, N, S, E, W = R.P, R.N, R.S, R.E, R.W
    E('v_range_sage', -1.1, off=0.32)
    E('v_sink_sage', 0.12, off=0.31)
    N('v_counter_spice', 2.45, off=0.3)
    P('v_strings', 2.75, C0 - 0.02, -1.95)
    E('v_pic_recipe', 0.87, 1.55)
    S('v_shelf_spice', 0.55, 1.25)
    P('v_table_sage', 0.9, 0, 0.35)
    R.chairs('v_chair_sage', 0.9, 0.35, dz=0.68)
    P('v_lamp_sage', 0.9, C0, 0.35)
    W('v_settee_sage', 0.9, off=0.33)
    P('v_rug', -2.2, 0.004, 0.9, 90)
    W('v_dresser_sage', -0.85, off=0.22)
    W('v_knives', 2.3, 1.6)
    S('v_pegs_gui', -1.45)
    P('v_lamp_white', -2.2, C0, 0.7)
    # 阿贵's room
    y, wall = UP, -1.15 + 0.07
    W('v_bed_gui', 1.05, y, off=1.02)
    W('v_night_sage', 0.05, y, off=0.2)
    P('v_wardrobe_sage', -2.55, y, wall + 0.275, 0)
    P('v_chest_sage', 0.68 - 0.225, y, 1.9, -90)
    P('v_rug_s', -1.0, y, 1.3, 90)
    P('v_pic_fish1', 0.676, F1 + 1.55, 1.9, -90)
    P('v_lamp_sage', -1.5, h.eave, 1.0)
    # 阿音's: little, and most of it packed
    P('v_bed_yin', R.x - 0.52, y, wall + 1.03, 0)
    E('v_night_mustard', 1.2, y, off=0.2)
    P('v_pack', 1.12, y, -0.62, 60)
    P('v_uke', 0.826, y, 0.75, 90)
    P('v_sheets_music', 0.824, F1 + 1.45, 1.7, 90)
    S('v_desk', 2.45, y, off=0.31)
    P('v_chair', 2.45, y, 2.12, 0)
    P('v_rug_t', 1.9, y, 1.0, 90)
    P('v_lamp_mustard', 2.2, h.eave, 0.9)
    P('v_lamp_white', 2.6, h.eave, -2.0)
    # outside: the yard where he grills
    f, g = h.Z + H, h.X + H
    P('v_name_gui', 0.5, 1.62, f + 0.004)
    P('v_porch_lamp', -1.22, 1.75, f + 0.004)
    P('v_porch_lamp', g + 0.004, 1.75, 0.85, 90)
    P('v_mat', -0.5, -0.02, f + 0.32)
    P('v_shoes_gui', 0.1, -0.02, f + 0.22)
    P('v_grill', g + 2.9, YARD, 0.6, -90)
    P('v_table_sage', g + 1.6, YARD, 2.9, 0)
    P('v_bench', g + 1.6, YARD, 3.65, 180)
    P('v_stool_sage', g + 1.25, YARD, 2.2), P('v_stool_sage', g + 1.95, YARD, 2.2)
    P('v_woodpile_s', g + 2.9, YARD, -1.6, -90)
    R.front('v_border_c', 1.6), R.front('v_border', 2.7), R.front('v_border_b', -2.7), R.front('v_climber_red', -3.55)
    R.side(-1, 'v_border', 0.9), R.side(-1, 'v_border_c', -0.3), R.side(-1, 'v_border', 2.1)
    R.back('v_barrel', -3.0, off=0.36)
    P('v_mailbox_sage', -1.85, YARD, f + 2.7)
    P('v_veg_tomato', 1.6, YARD, -4.9), P('v_veg_cabbage', -0.9, YARD, -4.9)
    R.fence('v_fence_wood', f + 3.0, -0.5, -4.6, 4.2)


# --------------------------------------------------------------------------------------------------------------------- 大鹏
def peng(h):
    R = Rooms(h)
    P, N, S, E, W = R.P, R.N, R.S, R.E, R.W
    W('v_stove', -1.4, off=0.4)
    E('v_sink_sea', 1.0, off=0.31)
    E('v_counter_sea', -0.2, off=0.3)
    E('v_shelf_cups', -0.25, 1.3)
    P('v_table_sea', 1.1, 0, 0.3, 90)
    R.chairs('v_chair_sea', 1.1, 0.3, dx=0.66)
    P('v_lamp_sea', 1.1, C0, 0.3)
    S('v_rods', -1.35)
    S('v_pegs_peng', 0.46)
    W('v_settee_sea', 1.0, off=0.33)
    P('v_rug_b', -2.0, 0.004, 0.9, 90)
    W('v_pic_fish1', -0.2, 1.5), W('v_pic_fish2', -0.2, 2.02)
    P('v_lamp_white', -1.9, C0, 0.5)
    y = UP
    E('v_bed_peng', 0.0, y, off=1.02)
    E('v_night_sea', 1.0, y, off=0.2)
    E('v_chest_sea', 2.15, y, off=0.22)
    W('v_wardrobe_sea', -1.0, y, off=0.27)
    W('v_desk_sea', 0.6, y, off=0.31)
    P('v_chair_sea', -2.6, y, 0.6, -90)
    P('v_rocker', -1.15, y, 1.75, 150)
    P('v_rug_s', 0.95, y, 0.0, 90)
    W('v_net_s', 2.1, F1 + 1.15)
    P('v_lamp_sea_long', 0.2, h.ridge - 0.3, 0.2)
    f, g = h.Z + H, h.X + H
    P('v_name_peng', 0.55, 1.62, f + 0.004)
    P('v_porch_lamp', -1.12, 1.75, f + 0.004)
    P('v_mat', -0.4, -0.02, f + 0.36)
    P('v_shoes_peng', 0.45, -0.02, f + 0.25)
    P('v_bench_sea', 1.95, -0.02, f + 0.32)
    P('v_trap', -2.95, -0.02, f + 1.3)
    P('v_net', g + 0.004, 1.35, -1.3, 90)
    P('v_net_rack', -g - 2.6, YARD, 0.4, 90)
    R.side(1, 'v_border_b', 1.0), R.side(1, 'v_border', 2.1)
    R.side(-1, 'v_border_b', 1.0), R.side(-1, 'v_border', 2.1)
    R.back('v_barrel', 1.9, off=0.36)
    P('v_mailbox_sea', 0.95, YARD, f + 3.1)
    P('v_veg_pumpkin', -0.6, YARD, -4.9)
    R.fence('v_fence_blue', f + 3.4, -0.4, -4.4, 4.4)


# --------------------------------------------------------------------------------------------------------------------- 石头
def shi(h):
    R = Rooms(h)
    P, N, S, E, W = R.P, R.N, R.S, R.E, R.W
    W('v_stove', 0.0, off=0.4)
    W('v_pic_map', 1.95, 1.55)
    P('v_rocker', -1.95, 0, 1.55, -130)
    P('v_rug', -2.0, 0.004, 0.75, 90)
    W('v_tent', -1.45, off=0.2)
    E('v_sink_red', 1.2, off=0.31)
    E('v_counter_red', 0.0, off=0.3)
    E('v_shelf_rocks', -1.35, 1.25)
    N('v_chest_plum', 2.75, off=0.22)
    P('v_table_gear', 0.95, 0, -0.1)
    R.chairs('v_chair_plum', 0.95, -0.1, dx=0.88, dz=0.68, only='WNS')
    P('v_lamp_plum', 0.95, C0, -0.1)
    S('v_pegs_shi', -1.05)
    P('v_lamp_white', -1.9, C0, 0.5)
    y = UP
    E('v_bed_shi', 0.0, y, off=1.02)
    E('v_night_plum', 1.0, y, off=0.2)
    W('v_wardrobe_plum', -0.75, y, off=0.27)
    W('v_shelf_books', 0.55, F1 + 1.05)
    S('v_desk', -2.2, y, off=0.31)
    P('v_chair_plum', -2.2, y, 2.12, 0)
    E('v_chest_plum', 2.3, y, off=0.22)
    P('v_rug_s', 0.95, y, 0.0, 90)
    P('v_lamp_plum_long', 0.2, h.ridge - 0.3, 0.2)
    f = h.Z + H
    P('v_name_shi', 1.05, 1.62, f + 0.004)
    P('v_porch_lamp', -0.65, 1.75, f + 0.004)
    P('v_mat', 0.05, -0.02, f + 0.32)
    P('v_shoes_shi', 0.62, -0.02, f + 0.22)
    P('v_note', 0.64, 1.35, f + 0.004)
    P('v_bench_red', 2.35, YARD, f + 0.5)
    R.front('v_border', -2.2), R.front('v_climber_red', -3.5)
    R.side(1, 'v_border_c', 1.2), R.side(1, 'v_border', 0.0), R.side(1, 'v_border_c', -1.2)
    R.side(-1, 'v_border', 1.5)
    R.side(-1, 'v_border', -1.6)
    R.back('v_barrel', 3.0, off=0.36)
    P('v_mailbox', 1.4, YARD, f + 3.05)
    # the wood yard beside the lane
    P('v_woodpile', -5.75, YARD, 0.6, 90)
    P('v_block', -5.0, YARD, 3.4, 10)
    P('v_veg_tomato', 0.4, YARD, -4.9)
    R.fence('v_fence_wood', f + 3.4, 0.05, 0.9, 5.2)


# --------------------------------------------------------------------------------------------------------------------- 老钟
def zhong(h):
    R = Rooms(h)
    P, N, S, E, W = R.P, R.N, R.S, R.E, R.W
    S('v_clockbench', -2.02, off=0.33)
    P('v_stool', -2.02, 0, 1.95, 180)
    for (n, z, y) in (('a', -1.55, 1.95), ('c', -0.75, 1.9), ('d', -1.12, 2.28), ('f', -1.12, 1.52), ('b', -0.2, 2.2), ('e', -0.25, 1.62), ('g', 0.2, 2.02)):
        W('v_clock_' + n, z, y)
    E('v_grandfather', -0.35, off=0.17)
    E('v_cuckoo', 0.22, 1.85)
    E('v_clock_h', -0.95, 1.75)
    E('v_shelf_clocks', -1.75, 1.15)
    E('v_sink_sage', 1.1, off=0.31)
    P('v_rocker', -1.9, 0, -0.7, 60)
    P('v_rug_b', -0.6, 0.004, 0.1, 0)
    S('v_pegs_zhong', 0.99)
    S('v_chest', 2.1, off=0.22)
    P('v_lamp_sage', -1.6, C0, 0.9)
    P('v_lamp_sage', 1.6, C0, 0.3)
    y = UP
    E('v_bed_zhong', 0.6, y, off=1.02)
    E('v_night_zhong', 1.5, y, off=0.2)
    W('v_wardrobe_zhong', -1.0, y, off=0.27)
    W('v_desk', 0.6, y, off=0.31)
    P('v_chair_plum', -2.3, y, 0.6, -90)
    W('v_shelf_books', 1.85, F1 + 1.2)
    P('v_rug_b', 0.1, y, 0.8)
    W('v_clock_d', -0.2, F1 + 1.6)
    P('v_lamp_sage', 0.2, h.eave, 0.8)
    f = h.Z + H
    P('v_clock_big', 0.0, F1 + 1.32, f + 0.004)
    P('v_name_zhong', 1.02, 1.72, f + 0.004)
    P('v_porch_lamp', -0.85, 1.75, f + 0.004)
    P('v_mat', 0, -0.02, f + 0.35)
    P('v_shoes_zhong', 0.85, -0.02, f + 0.22)
    P('v_sundial', -2.6, YARD, f + 2.3)
    R.front('v_border_c', -2.3), R.front('v_border', 2.3)
    R.side(1, 'v_border_c', 1.1), R.side(1, 'v_border', 2.1), R.side(1, 'v_border', -0.2)
    R.side(-1, 'v_border', 1.1), R.side(-1, 'v_border_c', 0.0)
    P('v_bench', -4.9, YARD, 0.8, -90)
    P('v_mailbox_white', 1.35, YARD, f + 3.05)
    P('v_veg_flowers', 2.7, YARD, f + 1.9)
    R.fence('v_fence', f + 3.4, 0.0, -4.0, 4.0)


# ------------------------------------------------------------------------------------------------------ the square and the gardens
def outdoors(v):
    P = v.put
    P('v_well', 3.5, 0, -1.0, 12)
    P('v_treebench', -4.5, 0, 1.5, 0)
    P('v_sign', 12.8, 0.02, -3.0, 90)
    for (x, y, z, yaw) in ((-1.6, 0, -6.6, 0), (7.4, 0, 3.2, -90), (-9.6, 0, -4.2, 90), (-8.6, -0.3, 9.6, 90), (7.6, -0.75, 10.6, 90), (11.2, 0.0, -5.2, 180)):
        P('v_post_lamp', x, y, z, yaw)
    P('v_barrow', 0.8, 0, 5.3, 25)
    P('v_bench', 5.6, 0, -5.6, 0)
    P('v_bench_sea', -0.4, 0, 6.3, 180)
    P('v_birdhouse', -8.0, 0, 5.4, 60)

