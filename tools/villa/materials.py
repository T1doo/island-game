"""Material library shared by the villa shells and the furniture kit.

Textured entries come from ambientCG (CC0): `acg` is the asset id, `tile` how many metres one repeat covers,
`size` the packed texture size. `tint` multiplies the colour map, `rough` scales the roughness map
(or is the roughness when there is no texture). `rot` turns the texture a quarter turn.
The game reads the packed result from public/villa/mat/materials.json.
"""

MATS = {
    # ---- architecture
    'plaster': dict(acg='Plaster001', tile=2.2, tint=(1.0, 0.985, 0.955), rough=1.0),
    'plaster_warm': dict(acg='Plaster001', tile=2.2, tint=(0.93, 0.88, 0.8), rough=1.0, share='plaster'),
    'plaster_dark': dict(acg='Plaster001', tile=2.2, tint=(0.36, 0.37, 0.38), rough=1.0, share='plaster'),
    'ceiling': dict(color=(0.96, 0.955, 0.94), rough=0.95),
    'stone': dict(acg='Bricks083', tile=2.6, tint=(1.22, 1.13, 1.04), rough=1.0, sat=0.5),
    'floor_stone': dict(acg='Tiles139', tile=3.2, tint=(1.35, 1.3, 1.24), rough=0.75),
    'wood_floor': dict(acg='WoodFloor052', tile=2.2, tint=(1.05, 1.0, 0.95), rough=0.8),
    'slat': dict(acg='Planks032', tile=1.5, tint=(1.15, 1.0, 0.86), rough=0.9),
    'deck': dict(acg='Planks035A', tile=2.6, tint=(1.0, 0.95, 0.9), rough=1.0),
    'concrete': dict(acg='Concrete034', tile=3.0, tint=(1.0, 1.0, 1.0), rough=1.0),
    'roof': dict(acg='RoofingTiles013A', tile=2.4, tint=(1.5, 1.5, 1.55), rough=1.0, size=512),
    'shingle': dict(acg='RoofingTiles013A', tile=2.4, tint=(2.7, 1.95, 1.4), rough=1.0, share='roof'),      # weathered cedar
    'pool_tile': dict(acg='Tiles132A', tile=1.6, tint=(0.85, 1.0, 1.0), rough=0.5),
    'bath_tile': dict(acg='Tiles133A', tile=1.4, tint=(1.0, 1.0, 1.0), rough=0.6, size=512),
    'terrazzo': dict(acg='Terrazzo002', tile=1.6, tint=(1.05, 1.03, 1.0), rough=0.7),
    # ---- stone and timber for furniture
    'marble': dict(acg='Marble012', tile=1.8, tint=(1.12, 1.12, 1.12), rough=0.55),
    'marble_black': dict(acg='Marble016', tile=1.6, tint=(1.0, 1.0, 1.0), rough=0.5, size=512),
    'marble_beige': dict(acg='Marble020', tile=1.6, tint=(1.3, 1.29, 1.27), sat=0.55, rough=0.5, size=512),
    'travertine': dict(acg='Travertine009', tile=1.6, tint=(1.05, 1.03, 1.0), rough=0.8),
    'teak': dict(acg='Wood026', tile=1.3, tint=(1.0, 0.92, 0.82), rough=0.9, rot=True),
    'walnut': dict(acg='Wood067', tile=1.3, tint=(1.15, 1.1, 1.05), rough=0.9, rot=True),
    'oak': dict(acg='Wood049', tile=1.2, tint=(1.3, 1.16, 0.98), rough=0.95, rot=True),
    # ---- the cliff cabin: larch boards and beams, charred siding, rough fieldstone (`stack`: a 2:1 texture laid twice)
    'larch': dict(acg='Wood092', tile=1.6, tint=(1.22, 1.17, 1.08), rough=0.95, sat=0.62),
    'larch_board': dict(acg='Wood092', tile=1.6, tint=(1.22, 1.17, 1.08), rough=0.95, sat=0.62, boards=11),   # the same wood as tongue-and-groove boards
    'charred': dict(acg='WoodSiding001', tile=1.7, tint=(2.5, 2.25, 2.1), rough=1.0, sat=0.6),
    'fieldstone': dict(acg='Bricks075A', tile=2.6, tint=(1.12, 1.08, 1.04), rough=1.0, sat=0.75, stack=True),
    'sheepskin': dict(acg='Carpet014', tile=0.35, tint=(1.35, 1.32, 1.25), rough=1.0, share='carpet'),
    'ember': dict(color=(0.25, 0.08, 0.03), rough=0.9, emit=(1.6, 0.45, 0.08)),
    # ---- the hillside villa: white render, barrel tiles (one of the 8 x 8 cells per tile), painted wall tiles
    'limewash': dict(acg='Plaster001', tile=3.0, tint=(1.05, 1.03, 0.99), rough=1.0, share='plaster'),
    'clay_roof': dict(acg='RoofingTiles006', tile=2.0, tint=(1.32, 1.26, 1.18), rough=1.0, sat=0.8),
    'azulejo': dict(acg='Tiles101', tile=0.8, tint=(0.98, 0.98, 0.96), rough=0.6, sat=0.8),
    'checker': dict(acg='Tiles074', tile=2.4, tint=(1.1, 1.08, 1.05), rough=0.7, sat=0.7),
    # ---- the lagoon house: palm thatch, sun-bleached boards
    'thatch': dict(acg='ThatchedRoof001A', tile=2.0, tint=(1.12, 1.0, 0.84), rough=1.0, sat=0.8),
    'thatch_dark': dict(acg='ThatchedRoof001A', tile=2.0, tint=(0.62, 0.52, 0.4), rough=1.0, sat=0.8),     # the shaded ends of the courses
    'drift_board': dict(acg='Wood092', tile=1.6, tint=(1.42, 1.42, 1.4), rough=1.0, sat=0.3, boards=8),
    # ---- soft goods
    'linen': dict(acg='Fabric062', tile=0.45, tint=(1.1, 1.07, 1.0), rough=1.0, size=512),
    'linen_white': dict(acg='Fabric045', tile=0.7, tint=(1.12, 1.11, 1.08), rough=1.0, size=512),
    'grey_fabric': dict(acg='Fabric030', tile=0.45, tint=(1.5, 1.5, 1.52), rough=1.0, size=512),
    'sand_fabric': dict(acg='Fabric062', tile=0.45, tint=(0.95, 0.83, 0.68), rough=1.0, share='linen'),
    'sage_fabric': dict(acg='Fabric062', tile=0.45, tint=(0.62, 0.72, 0.6), rough=1.0, share='linen'),
    'teal_fabric': dict(acg='Fabric062', tile=0.45, tint=(0.3, 0.62, 0.66), rough=1.0, share='linen'),
    'coral_fabric': dict(acg='Fabric062', tile=0.45, tint=(1.05, 0.55, 0.42), rough=1.0, share='linen'),
    'navy': dict(acg='Fabric075', tile=0.5, tint=(1.1, 1.15, 1.3), rough=1.0, size=512),
    'carpet': dict(acg='Carpet014', tile=0.9, tint=(1.1, 1.08, 1.02), rough=1.0, size=512),
    'rug': dict(acg='Carpet008', tile=1.3, tint=(1.1, 1.08, 1.0), rough=1.0, size=512),
    'leather_tan': dict(acg='Leather038', tile=0.9, tint=(0.74, 0.7, 0.68), rough=0.85, size=512, sat=0.62),
    'leather_black': dict(acg='Leather027', tile=0.9, tint=(2.2, 2.1, 2.0), rough=0.8, size=512),
    'leather_cream': dict(acg='Leather025', tile=0.9, tint=(1.05, 1.02, 0.96), rough=0.9, size=512),
    'rattan': dict(acg='Wicker010A', tile=0.32, tint=(1.15, 1.05, 0.9), rough=1.0, size=512),
    # ---- plain surfaces
    'white': dict(color=(0.95, 0.95, 0.94), rough=0.5),
    'ceramic': dict(color=(0.97, 0.97, 0.96), rough=0.12),
    'chrome': dict(color=(0.9, 0.9, 0.92), rough=0.12, metal=1.0),
    'steel': dict(color=(0.62, 0.63, 0.65), rough=0.35, metal=1.0),
    'brass': dict(color=(0.9, 0.68, 0.36), rough=0.3, metal=1.0),
    'black_metal': dict(color=(0.03, 0.03, 0.035), rough=0.45, metal=0.6),
    'bronze': dict(color=(0.16, 0.13, 0.11), rough=0.5, metal=0.7),
    'black': dict(color=(0.02, 0.02, 0.022), rough=0.35),
    'lacquer': dict(color=(0.012, 0.011, 0.012), rough=0.12),
    'felt_red': dict(color=(0.24, 0.018, 0.03), rough=1.0),
    'rubber': dict(color=(0.05, 0.05, 0.05), rough=0.9),
    'glass': dict(color=(0.72, 0.88, 0.9), rough=0.04, alpha=0.16),
    'glass_frost': dict(color=(0.9, 0.95, 0.95), rough=0.5, alpha=0.5),
    'mirror': dict(color=(0.95, 0.96, 0.97), rough=0.03, metal=1.0),
    'sheer': dict(color=(1.0, 0.99, 0.96), rough=1.0, alpha=0.55, double=True),
    'leaf': dict(color=(0.2, 0.42, 0.14), rough=0.6, double=True),
    'leaf_dark': dict(color=(0.1, 0.27, 0.11), rough=0.55, double=True),
    'petal_pink': dict(color=(0.82, 0.16, 0.36), rough=0.6, double=True),
    'petal_white': dict(color=(0.9, 0.87, 0.8), rough=0.6, double=True),
    'leaf_silver': dict(color=(0.34, 0.45, 0.34), rough=0.65, double=True),
    'soil': dict(color=(0.12, 0.09, 0.07), rough=1.0),
    'baize': dict(color=(0.04, 0.22, 0.15), rough=1.0),
    'pitch_green': dict(color=(0.1, 0.42, 0.2), rough=0.9),
    'slate': dict(color=(0.1, 0.13, 0.12), rough=0.9),
    'tide_weed': dict(color=(0.13, 0.17, 0.07), rough=0.75, double=True),
    'cork': dict(color=(0.42, 0.27, 0.15), rough=0.95),
    'sisal_black': dict(color=(0.045, 0.045, 0.05), rough=0.95),
    'lemon': dict(color=(0.95, 0.72, 0.1), rough=0.5),
    'water_still': dict(color=(0.55, 0.78, 0.8), rough=0.08, alpha=0.45),
    'terracotta': dict(color=(0.72, 0.4, 0.26), rough=0.85),
    'paper': dict(color=(0.93, 0.9, 0.84), rough=0.9),
    'glow': dict(color=(1.0, 0.95, 0.86), rough=0.6, emit=(1.0, 0.78, 0.5)),          # lamp shades and bulbs: lit when the lamps are on
    'glow_cool': dict(color=(0.9, 0.97, 1.0), rough=0.6, emit=(0.55, 0.9, 1.0)),      # pool lights
    'screen': dict(color=(0.02, 0.02, 0.025), rough=0.15),                             # replaced by the TV picture at runtime
    'art1': dict(color=(1, 1, 1), rough=0.85, art=1),
    'art2': dict(color=(1, 1, 1), rough=0.85, art=2),
    'art3': dict(color=(1, 1, 1), rough=0.85, art=3),
    'art4': dict(color=(1, 1, 1), rough=0.85, art=4),
    'art6': dict(color=(1, 1, 1), rough=0.85, art=6),
    'art7': dict(color=(1, 1, 1), rough=0.85, art=7),
    'art8': dict(color=(1, 1, 1), rough=0.85, art=8),
    'books': dict(color=(1, 1, 1), rough=0.8, art=5),
    # ---- football hall (villa_foot.py, foot_items.py; pictures painted by make_foot_art.py)
    'turf': dict(acg='Grass005', tile=1.7, tint=(1.3, 1.34, 1.1), rough=1.0),
    'turf_b': dict(acg='Grass005', tile=1.7, tint=(1.02, 1.12, 0.86), rough=1.0, share='turf'),
    'sport_floor': dict(acg='Rubber004', tile=1.8, tint=(1.35, 3.0, 2.9), rough=0.95, size=512),
    'sport_floor_sand': dict(acg='Rubber004', tile=1.8, tint=(5.6, 4.6, 3.1), rough=0.95, share='sport_floor'),
    'line_white': dict(color=(0.9, 0.92, 0.9), rough=0.9),
    'paint_teal': dict(color=(0.045, 0.27, 0.3), rough=0.5),
    'paint_coral': dict(color=(0.86, 0.23, 0.14), rough=0.5),
    'paint_cream': dict(color=(0.92, 0.85, 0.7), rough=0.55),
    'seat_teal': dict(color=(0.03, 0.36, 0.4), rough=0.38),
    'seat_coral': dict(color=(0.9, 0.27, 0.17), rough=0.38),
    'seat_cream': dict(color=(0.93, 0.89, 0.78), rough=0.38),
    'led_panel': dict(color=(1.0, 1.0, 0.98), rough=0.6, emit=(0.95, 0.93, 0.86)),
    'foot_art': dict(color=(1, 1, 1), rough=0.6, art='ft_atlas'),
    'foot_ball': dict(color=(1, 1, 1), rough=0.42, art='ft_ball'),
    'pool_balls': dict(color=(1, 1, 1), rough=0.16, art='gm_balls'),      # painted by make_balls.py
    'sheer_net': dict(color=(0.95, 0.96, 0.95), rough=0.9, alpha=0.99, double=True, art='ft_net', tile=0.56),
    # ---- public buildings (restaurant, café, hotel): food colours, signs and menus painted by make_signs.py
    'food_cream': dict(color=(0.96, 0.9, 0.76), rough=0.7),
    'food_choc': dict(color=(0.2, 0.1, 0.06), rough=0.6),
    'food_berry': dict(color=(0.78, 0.1, 0.2), rough=0.5),
    'food_bread': dict(color=(0.74, 0.47, 0.2), rough=0.8),
    'food_green': dict(color=(0.32, 0.56, 0.16), rough=0.7),
    'food_orange': dict(color=(0.95, 0.5, 0.1), rough=0.6),
    'sign_rest': dict(color=(1, 1, 1), rough=0.7, art=21),
    'sign_cafe': dict(color=(1, 1, 1), rough=0.7, art=22),
    'sign_hotel': dict(color=(1, 1, 1), rough=0.7, art=23),
    'sign_shop': dict(color=(1, 1, 1), rough=0.7, art=24),
    'sign_bar': dict(color=(1, 1, 1), rough=0.7, art=25),
    'menu_rest': dict(color=(1, 1, 1), rough=0.85, art=26),
    'menu_cafe': dict(color=(1, 1, 1), rough=0.85, art=27),
    'stoneware': dict(color=(0.62, 0.59, 0.53), rough=0.3),
    'menu_bar': dict(color=(1, 1, 1), rough=0.85, art=28),
}


if __name__ == '__main__':        # the ambientCG ids to download
    print(' '.join(sorted({m['acg'] for m in MATS.values() if 'acg' in m})))
