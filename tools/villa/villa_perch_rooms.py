"""栖云小筑, furnishing. Coordinates as in villa_perch.py (x right, z towards the drop, metres); yaw 0 = the item faces +z."""
FB, F0, F1 = -3.0, 0.0, 3.0
CB, C0, C1 = FB + 2.75, F0 + 2.75, F1 + 2.62


def furnish(v):
    import mount_items  # noqa: F401
    P = v.put
    tea_room(P)
    study(P)
    bedroom(P)
    outside(P)


def tea_room(P):
    P('rush_mat', -2.05, 0.002, 0.75)
    P('tea_table_low', -2.05, 0.014, 0.75)
    P('floor_cushion', -2.05, 0.014, -0.02, 0)
    P('floor_cushion_b', -2.05, 0.014, 1.5, 180)
    P('floor_cushion_b', -3.0, 0.014, 0.75, 90)
    P('floor_cushion', -1.1, 0.014, 0.75, -90)
    P('brazier', -1.0, 0, 1.62, -120)
    P('bonsai_stand', -3.42, 0, 2.34, 90)
    P('kang_bed', 3.22, 0, 0.72, -90)
    P('low_chest', 0.35, 0, -1.34, 0)
    P('flower_vase', 0.02, 0.76, -1.36)
    P('book_pile', 0.62, 0.76, -1.34, 12)
    P('scroll_poem', -1.6, 0.72, -2.6, 0)
    P('scroll_land', 3.6, 0.74, -1.84, -90)
    P('palace_lantern', -2.05, C0, 0.75)
    P('palace_lantern_s', 1.27, C0 - 0.17, 0.4)
    P('switch', -1.2, 1.2, -2.6, 0)


def study(P):
    y = F1
    P('scholar_desk', 1.42, y, 0.62)
    P('scholar_chair', 1.42, y, -0.2, 0)
    P('tea_shelf', 2.58, y, -2.09, -90)
    P('rush_mat_s', -2.05, y + 0.002, -0.05, 90)
    P('floor_cushion_still', -2.05, y + 0.014, -0.05, -90)
    P('incense_table', -2.5, y + 0.014, -0.62, 90)
    P('bonsai_stand', -2.5, y, 1.38, 90)
    P('palace_lantern_s', 0.2, C1, -0.35)
    P('switch', -1.05, y + 1.2, -2.6, 0)


def bedroom(P):
    y = FB
    P('lattice_bed', -2.62, y, -0.32, 90)
    P('floor_lantern', -3.42, y, 0.82)
    P('rush_mat_s', -0.75, y + 0.002, -0.3, 90)
    P('wedding_chest', -0.3, y, -2.2, 0)
    P('fold_screen', 1.72, y, 1.55, -90)
    P('wood_tub', 3.12, y, 1.55, -90)
    P('tub_stool', 2.2, y, 2.25, 90)
    P('low_chest', 3.48, y, -0.3, -90)
    P('flower_vase', 3.48, y + 0.76, -0.64)
    P('towel_stack', 3.46, y + 0.76, 0.02)
    P('palace_lantern_s', 0.3, CB, 0.42)
    P('palace_lantern_s', 2.95, CB, 0.42)
    P('switch', 3.6, y + 1.2, -1.95, -90)


def outside(P):
    P('sign_perch', -3.0, 2.3, -4.33, 180)
    P('couplet_perch_r', -3.512, 0.78, -2.805, 180)
    P('couplet_perch_l', -1.83, 0.78, -2.805, 180)
    for (x, y, z) in ((-4.48, F0 + 2.25, -4.27), (-1.35, F0 + 2.25, -4.27), (-3.1, F0 + 2.25, 3.8), (2.6, F0 + 2.25, 3.8), (-2.5, F1 + 2.28, 2.62), (2.5, F1 + 2.28, 2.62), (-2.5, F0 - 0.17, 3.9), (2.5, F0 - 0.17, 3.9)):
        P('red_lantern', x, y, z)
    P('fern_pot', 3.55, 0, 3.45)
    P('bench', -2.1, FB, 3.03, 0)
    P('fern_pot', 3.5, FB, 3.62)
    P('fern_pot', -3.5, FB, 3.62)
