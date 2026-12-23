#!/usr/bin/env python3
"""Build the game's audio from CC0 sources.

Downloads every source listed below (Freesound previews, OpenGameArt files), cuts and
cleans them, makes seamless loops, levels everything and writes MP3s to public/audio/
plus the typed table src/audio/sounds.gen.ts and the credits table docs/AUDIO_CREDITS.md.

    pip install numpy py7zr        # ffmpeg must be on PATH
    python tools/audio/build_audio.py [--only amb|sfx|music] [--names goat,pig,...]

--names builds just those one-shots and loops and leaves every other file as it is.

Downloads are cached in tools/audio/.cache (not committed). Every source is CC0; the
script refuses a Freesound sound whose page does not say so.
"""
import concurrent.futures as cf
import html
import json
import os
import re
import subprocess
import sys
import urllib.parse
import urllib.request

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CACHE = os.path.join(ROOT, 'tools', 'audio', '.cache')
OUT = os.path.join(ROOT, 'public', 'audio')
SR = 44100
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) audio-build'}

# ---------------------------------------------------------------------------------------
# Sources. fs = Freesound sound id.
# ---------------------------------------------------------------------------------------
FS = {
    'shore': 578524, 'lap': 518669, 'surf': 659001, 'wind_trees': 546759, 'wind_high': 135193,
    'jungle': 423711, 'birds': 214676, 'crickets': 175020, 'frogs': 135561, 'waterfall': 383732,
    'river': 446019, 'underwater': 504641, 'fire': 637523, 'cave': 234554, 'swim': 438845,
    'gull_a': 510917, 'gull_b': 166703, 'gull_c': 166707, 'owl': 465697,
    'st_grass': 521587, 'st_wood': 521589, 'st_water': 861369, 'st_dirt': 264474,
    'splash_big': 9508, 'splash_mid': 436792, 'splash_small': 398032,
    'whoosh': 496188, 'bubbles': 539823, 'rustle_bush': 106114, 'rustle_tree': 540278,
    'pop': 824189, 'click': 528561, 'chime': 878249,
    # finer foley: more ground types, brushing through plants, climbing and sliding
    'st_gravel': 530589, 'st_pebble': 543806, 'st_mud': 548384, 'st_leaves': 119765,
    'grass_1': 396014, 'grass_2': 396013, 'grass_3': 396012, 'grass_4': 396016, 'tall_grass': 559082,
    'bush_a': 178615, 'bush_b': 106113, 'bush_c': 538152, 'bush_d': 635053,
    'twig_a': 364699, 'twig_b': 251464, 'twig_c': 452570, 'twig_d': 114300,
    'scrape_a': 364709, 'scrape_b': 743262, 'scrape_c': 667283, 'pebble_a': 398698, 'pebble_b': 336023,
    'slide_a': 504383, 'slide_b': 630008, 'slide_c': 536760, 'bark_a': 846406, 'bark_b': 491179,
    # snacks: knocking a coconut open, drinking it, eating a banana
    'knock_a': 364704, 'knock_b': 566360, 'crack_a': 121193, 'crack_b': 443888, 'crack_c': 378288,
    'gulp_a': 531755, 'gulp_b': 445970, 'gulp_c': 397611, 'munch_a': 521253, 'munch_b': 723600,
    # animals
    'macaw_a': 875522, 'macaw_b': 879960, 'goat_a': 581240, 'goat_b': 677220, 'goat_c': 683259, 'goat_d': 691476,
    'pig_a': 442907, 'pig_b': 442906, 'pig_c': 442905, 'pig_d': 233183, 'piglet_a': 442904, 'cat_a': 448084, 'cat_b': 110011, 'cat_c': 362652, 'cat_e': 333916, 'purr': 449926,
    'dog_b': 163459, 'dog_c': 484297, 'hen_a': 607245, 'hen_b': 424076, 'rooster_a': 435508, 'rooster_c': 233160, 'chick_a': 468451, 'flamingo_a': 535778, 'flap_a': 240469, 'flap_b': 240476,
    'horse_a': 437110, 'horse_b': 149024, 'horse_c': 826753, 'snort_a': 437111, 'snort_b': 628978, 'nicker_a': 861234, 'hoof_g': 479739, 'hoof_e': 479686, 'hoof_s': 182504,
    'fingers_a': 551960, 'groom_a': 223358,
    # things people do: doors, chests and tools, building, fishing, the table, boats, fireworks, drums
    'creak_v1': 502505, 'creak_v2': 502504, 'creak_v3': 502511, 'creak_m': 377552, 'door_creak': 219499, 'door_creak2': 219492, 'door_close': 266682, 'sdoor_a': 176146,
    'chest_a': 771164, 'chest_b': 573654, 'treasure_a': 456965, 'hammer_a': 202231, 'hammer_b': 707864, 'anvil_a': 270588, 'anvil_b': 270589,
    'sw_a': 440499, 'sw_c': 566176, 'sw_d': 278205, 'reel_a': 464701, 'reel_c': 716635, 'cast_b': 853287, 'page_a': 397548, 'page_b': 346835, 'page_d': 397549, 'map_a': 447931,
    'cut_a': 275585, 'cut_b': 847653, 'cut_c': 406447, 'plate_a': 257939, 'plate_b': 427120, 'para_a': 620310, 'para_b': 393056, 'cannon_a': 448002,
    'fw_a': 117616, 'fw_b': 335983, 'fw_c': 445237, 'fw_e': 140717, 'burner_a': 435643, 'tom_bass': 659911, 'bongo_lo': 99752, 'bongo_hi': 99751,
    'swish_a': 321489, 'swish_b': 611289, 'slosh_a': 393494, 'oar_a': 480840, 'wb_a': 218460, 'wb_b': 53403, 'wb_c': 218461, 'wb_d': 547414,
    'ice_a': 380287, 'ice_b': 837694, 'ice_c': 751285, 'pour_a': 206016, 'match_a': 524306, 'harpoon': 468854, 'toyc': 186950, 'bag_a': 531499, 'equip': 518850,
    # engines: an idling jeep and a steady motor, an outboard at rest and at speed, a Bell helicopter in the hover
    'car_idle': 840649, 'car_run': 325810, 'boat_idle': 454201, 'boat_run': 394287, 'heli': 454051, 'horn': 436589, 'ignition': 386800,
    # weather: rain in the open, on the leaves of a forest, on a roof heard from inside, the drip afterwards; thunder near and far
    'rain_open': 812615, 'rain_wood': 615747, 'rain_shed': 752031, 'rain_after': 836411,
    'th_a': 567945, 'th_b': 840628, 'th_c': 717907, 'th_d': 238743, 'th_e': 319568, 'th_f': 717845,
    # bells and other things that ring
    'bonsho': 397352, 'church_bell': 57070, 'ship_bell': 353233, 'windbell': 181974, 'chime_tube': 517661, 'gong': 127265, 'foghorn': 99630, 'arrow_hit': 321129,
}
FANTOZZI = 'https://opengameart.org/sites/default/files/Fantozzi-footsteps.7z'
FANTOZZI_PAGE = 'https://opengameart.org/content/fantozzis-footsteps-grasssand-stone'

# Looping ambience: name → (source, start s, loop length s, crossfade s, channels, high-pass Hz, level dB, peak dB)
LOOPS = {
    'shore':      ('shore', 10, 46, 3.0, 2, 60, -23, -3),
    'lap':        ('lap', 3, 36, 3.0, 2, 90, -25, -4),
    'surf':       ('surf', 20, 48, 3.0, 2, 45, -21, -2),
    'wind_trees': ('wind_trees', 1, 25, 3.0, 2, 90, -25, -4),
    'wind_high':  ('wind_high', 22, 40, 4.0, 2, 60, -23, -3),
    'jungle':     ('jungle', 1, 34, 3.0, 2, 160, -24, -3),
    'birds':      ('birds', 4, 56, 3.0, 2, 300, -27, -4),
    'crickets':   ('crickets', 2, 38, 3.0, 2, 600, -26, -5),
    'frogs':      ('frogs', 2, 40, 3.0, 2, 180, -26, -4),
    'waterfall':  ('waterfall', 0.5, 21, 3.0, 2, 35, -20, -2),
    'river':      ('river', 24, 26, 3.0, 1, 120, -24, -4),
    'underwater': ('underwater', 2, 30, 4.0, 2, 25, -22, -3),
    'fire':       ('fire', 2, 28, 2.0, 1, 90, -27, -3),
    'cave':       ('cave', 1, 28, 2.0, 1, 150, -32, -5),
    'swim':       ('swim', 22.5, 15, 2.0, 2, 90, -24, -3),
    'jet':        ('burner_a', 1.0, 5.2, 0.8, 1, 70, -22, -4),
    # played faster and slower with the throttle (src/game/vehicles/sound.ts), so each is a steady stretch
    'car_idle':   ('car_idle', 0.2, 3.8, 0.4, 1, 35, -20, -3),
    'car_run':    ('car_run', 0.1, 3.0, 0.3, 1, 35, -20, -3),
    'boat_idle':  ('boat_idle', 20.0, 7.0, 0.8, 1, 35, -20, -3),
    'boat_run':   ('boat_run', 0.2, 4.6, 0.5, 1, 35, -20, -3),
    'heli':       ('heli', 12.0, 8.0, 0.6, 1, 30, -20, -3),
    'rain':        ('rain_open', 4, 24, 3.0, 2, 90, -24, -4),
    'rain_leaves': ('rain_wood', 6, 26, 3.0, 2, 120, -24, -3),
    'rain_roof':   ('rain_shed', 0.4, 13.5, 2.5, 2, 90, -24, -3),
    'drips':       ('rain_after', 6, 24, 3.0, 2, 250, -30, -4),
}

# One-shots: name → list of (source, start s, length s) ; None start/length = whole file.
# fade-out length and level are per group.
SHOTS = {
    'step_grass': dict(src='st_grass', cuts=[(0.08, 0.30), (0.78, 0.26), (1.47, 0.24), (2.26, 0.24), (3.04, 0.28), (3.78, 0.24)], hp=110, peak=-5, fade=0.08),
    'step_wood':  dict(src='st_wood', cuts=[(0.08, 0.24), (0.51, 0.22), (0.91, 0.24), (1.38, 0.24), (1.80, 0.26), (2.24, 0.24)], hp=70, peak=-5, fade=0.08),
    'step_water': dict(src='st_water', cuts=[(0.10, 0.46), (0.70, 0.44), (1.23, 0.44), (2.21, 0.52), (2.82, 0.48), (7.28, 0.42)], hp=120, peak=-5, fade=0.12),
    'step_dirt':  dict(src='st_dirt', cuts=[(13.09, 0.34), (13.93, 0.36), (14.86, 0.34), (15.77, 0.34), (16.69, 0.36), (8.65, 0.42)], hp=110, peak=-5, fade=0.08),
    'step_gravel': dict(src='st_gravel', cuts=[(1.0, 0.32), (2.12, 0.34), (3.3, 0.3), (4.22, 0.42), (6.33, 0.4), (7.34, 0.38)], hp=110, peak=-5, fade=0.1),
    'step_pebble': dict(src='st_pebble', cuts=[(0.88, 0.36), (1.87, 0.3), (2.71, 0.3), (3.62, 0.34), (5.81, 0.34), (6.62, 0.38)], hp=110, peak=-5, fade=0.1),
    'step_mud':    dict(src='st_mud', cuts=[(4.22, 0.34), (7.7, 0.36), (8.61, 0.44), (9.48, 0.3), (10.86, 0.36), (13.07, 0.36)], hp=90, peak=-5, fade=0.1),
    'step_leaves': dict(src='st_leaves', cuts=[(2.11, 0.68), (2.85, 0.6), (3.53, 0.5), (6.3, 0.62), (7.02, 0.54), (10.46, 0.48)], hp=160, peak=-5, fade=0.16),
    'brush_grass': dict(cuts=[('grass_1', 0.0, 0.7), ('grass_2', 0.0, 0.6), ('grass_3', 0.0, 0.5), ('grass_4', 0.0, 0.4)], hp=250, peak=-6, fade=0.12, fade_in=0.01),
    'brush_fern':  dict(src='tall_grass', cuts=[(0.04, 1.05), (1.8, 1.08), (5.44, 0.9), (7.0, 0.96), (8.57, 0.92), (10.16, 0.76)], hp=250, peak=-6, fade=0.25, fade_in=0.03),
    'brush_bush':  dict(cuts=[('bush_a', 0.0, 1.1), ('bush_b', 0.0, 1.3), ('bush_c', 0.0, 0.9), ('bush_d', 2.3, 0.85), ('bush_d', 3.15, 0.8), ('bush_d', 4.15, 0.95)], hp=200, peak=-5, fade=0.25, fade_in=0.03),
    'twig':        dict(cuts=[('twig_a', 0.0, 0.2), ('twig_b', 0.0, 0.4), ('twig_c', 0.0, 0.5), ('twig_d', 0.3, 0.4)], hp=200, peak=-5, fade=0.08),
    'climb_rock':  dict(cuts=[('scrape_a', 0.0, 0.3), ('scrape_b', 0.0, 0.4), ('scrape_c', 0.0, 0.8)], hp=200, peak=-6, fade=0.12, fade_in=0.01),
    'climb_bark':  dict(cuts=[('bark_a', 0.0, 0.85), ('bark_a', 0.85, 0.9), ('bark_b', 2.0, 0.8), ('bark_b', 7.3, 0.8)], hp=200, peak=-6, fade=0.2, fade_in=0.04),
    'pebbles':     dict(cuts=[('pebble_a', 0.0, 1.0), ('pebble_b', 0.5, 1.5), ('pebble_b', 2.0, 1.6)], hp=150, peak=-5, fade=0.4, fade_in=0.03),
    'slide':       dict(cuts=[('slide_a', 0.0, 1.2), ('slide_b', 0.0, 1.2), ('slide_c', 0.0, 1.8)], hp=120, peak=-5, fade=0.3, fade_in=0.02),
    'knock':       dict(cuts=[('knock_a', 0.0, 0.26), ('knock_b', 0.42, 0.4)], hp=70, peak=-4, fade=0.08),
    'crack':       dict(cuts=[('crack_a', 0.33, 0.24), ('crack_a', 0.62, 0.22), ('crack_b', 2.15, 0.32), ('crack_c', 1.3, 0.3)], hp=200, peak=-4, fade=0.08),
    'gulp':        dict(cuts=[('gulp_a', 0.0, 0.56), ('gulp_b', 0.0, 0.57), ('gulp_c', 0.0, 0.4), ('gulp_c', 1.47, 0.5)], hp=90, peak=-6, fade=0.08, fade_in=0.01),
    'munch':       dict(cuts=[('munch_a', 0.03, 0.32), ('munch_a', 0.43, 0.3), ('munch_b', 0.15, 0.5), ('munch_b', 0.65, 0.55)], hp=120, peak=-6, fade=0.1, fade_in=0.01),
    'gull':       dict(cuts=[('gull_a', 0.5, 4.4), ('gull_a', 4.6, 4.6), ('gull_a', 8.8, 4.0), ('gull_b', 0.0, 7.2), ('gull_c', 0.0, 5.5)], hp=500, peak=-4, fade=0.5, fade_in=0.25),
    'macaw':      dict(cuts=[('macaw_a', 0.06, 0.48), ('macaw_a', 0.85, 0.5), ('macaw_a', 1.77, 0.48), ('macaw_a', 3.55, 0.52), ('macaw_b', 0.04, 0.5)], hp=300, peak=-6, fade=0.12, fade_in=0.01),
    'goat':       dict(cuts=[('goat_a', 0.38, 0.85), ('goat_a', 2.1, 0.88), ('goat_b', 0.1, 0.8), ('goat_c', 0.06, 0.7), ('goat_d', 0.04, 0.7)], hp=180, peak=-6, fade=0.14, fade_in=0.015),
    'pig':        dict(cuts=[('pig_a', 0.03, 0.32), ('pig_b', 0.14, 0.54), ('pig_c', 0.05, 0.5), ('pig_d', 0.28, 0.72)], hp=90, peak=-6, fade=0.08, fade_in=0.01),
    'piglet':     dict(cuts=[('piglet_a', 0.03, 0.72), ('pig_d', 1.03, 0.5)], hp=250, peak=-7, fade=0.08, fade_in=0.01),
    'cat':        dict(cuts=[('cat_a', 0.02, 0.5), ('cat_b', 0.14, 1.05), ('cat_c', 0.1, 1.05), ('cat_e', 0.22, 0.95)], hp=200, peak=-7, fade=0.12, fade_in=0.015),
    # a young cat, close by. Whole breaths, soft one way and fuller the other. The rumble below 150 Hz is taken out and the
    # rattle above it brought up: with the rumble left in, a purr heard close is the growl of a monster
    'purr':       dict(src='purr', cuts=[(1.5, 3.9), (6.1, 4.0), (8.3, 4.7)], hp=150, rate=1.12, tone=[(90, -30), (150, -9), (260, 0), (600, 7), (1500, 12), (3000, 8), (6000, -6)], peak=-9, fade=0.9, fade_in=0.35),
    'neigh':      dict(cuts=[('horse_a', 10.76, 1.65), ('horse_b', 3.33, 1.95), ('horse_c', 0.04, 1.85)], hp=250, peak=-6, fade=0.3, fade_in=0.02),
    'nicker':     dict(cuts=[('nicker_a', 0.12, 0.46), ('snort_b', 1.2, 0.55)], hp=140, tone=[(140, -12), (300, 0), (700, 5), (2000, 8), (6000, -4)], peak=-8, fade=0.15, fade_in=0.03),
    'snort':      dict(src='snort_a', cuts=[(1.99, 0.45), (4.35, 0.42), (6.14, 0.52), (8.49, 0.46)], hp=160, tone=[(160, -4), (600, 2), (2500, 0), (8000, -8)], peak=-8, fade=0.12, fade_in=0.02),
    'hoof_grass': dict(src='hoof_g', cuts=[(4.412, 0.2), (5.455, 0.2), (11.284, 0.2), (6.497, 0.2), (3.427, 0.2), (4.761, 0.2)], hp=70, tone=[(80, -8), (200, -2), (500, 7), (1500, 11), (5000, 6), (9000, -6)], peak=-5, fade=0.1),
    'hoof_earth': dict(src='hoof_e', cuts=[(3.322, 0.19), (2.983, 0.19), (4.804, 0.2), (2.07, 0.2), (3.963, 0.2), (4.317, 0.18)], hp=80, peak=-5, fade=0.09),
    'hoof_stone': dict(src='hoof_s', cuts=[(9.858, 0.2), (10.097, 0.2), (10.925, 0.2), (7.52, 0.2), (14.924, 0.2), (19.009, 0.2)], hp=120, peak=-5, fade=0.1),
    'horse_brush': dict(src='groom_a', cuts=[(8.8, 0.6), (10.25, 0.6), (12.0, 0.6)], hp=400, tone=[(400, -6), (1200, 0), (4000, 2), (9000, -6)], peak=-9, fade=0.25, fade_in=0.1),
    'finger_whistle': dict(src='fingers_a', cuts=[(2.38, 1.0), (9.0, 0.85)], hp=600, peak=-6, fade=0.06, fade_in=0.02),
    'dog':        dict(cuts=[('dog_b', 0.29, 0.34), ('dog_b', 0.70, 0.36), ('dog_b', 0.29, 0.9), ('dog_c', 0.57, 0.36)], hp=150, peak=-6, fade=0.09, fade_in=0.004),
    'hen':        dict(cuts=[('hen_a', 0.86, 0.68), ('hen_b', 0.06, 1.2), ('hen_b', 1.88, 0.52), ('hen_b', 2.43, 0.42), ('hen_b', 3.12, 0.92)], hp=200, peak=-7, fade=0.09, fade_in=0.01),
    'rooster':    dict(cuts=[('rooster_a', 0.15, 1.75), ('rooster_c', 0.26, 1.8)], hp=250, peak=-6, fade=0.2, fade_in=0.01),
    'chick':      dict(cuts=[('chick_a', 2.79, 0.28), ('chick_a', 3.62, 0.22), ('chick_a', 27.65, 0.18), ('chick_a', 28.2, 0.46)], hp=900, peak=-8, fade=0.05, fade_in=0.008),
    'flamingo':   dict(cuts=[('flamingo_a', 0.02, 2.6), ('flamingo_a', 3.42, 2.4), ('flamingo_a', 8.6, 1.8)], hp=250, peak=-7, fade=0.4, fade_in=0.05),
    'flap':       dict(cuts=[('flap_a', 0.0, 0.45), ('flap_b', 0.04, 0.5)], hp=90, peak=-7, fade=0.12, fade_in=0.01),
    'owl':        dict(cuts=[('owl', 0.0, 4.35)], hp=200, peak=-4, fade=0.3, fade_in=0.05),
    'splash_big':   dict(cuts=[('splash_big', 0.0, 2.0)], hp=50, peak=-2, fade=0.4),
    'splash_mid':   dict(cuts=[('splash_mid', 0.0, 1.8)], hp=70, peak=-3, fade=0.4),
    'splash_small': dict(cuts=[('splash_small', 0.0, 1.3)], hp=120, peak=-4, fade=0.3),
    'whoosh':     dict(cuts=[('whoosh', 0.0, 0.5)], hp=120, peak=-6, fade=0.12, fade_in=0.02),
    'bubbles':    dict(cuts=[('bubbles', 0.55, 3.6)], hp=120, peak=-4, fade=0.8, fade_in=0.03),
    'rustle':     dict(cuts=[('rustle_bush', 0.0, 2.6), ('rustle_tree', 0.0, 1.3)], hp=150, peak=-4, fade=0.3),
    'pop':        dict(cuts=[('pop', 0.0, 0.55)], hp=60, peak=-5, fade=0.1),
    'click':      dict(cuts=[('click', 0.0, 0.2)], hp=60, peak=-6, fade=0.03),
    'chime':      dict(cuts=[('chime', 0.0, 1.0)], hp=60, peak=-6, fade=0.25),
    # wood under strain: a swing, a hull, an oar in its rowlock; pitched down for big timbers
    'creak':      dict(cuts=[('creak_v1', 0.0, 0.8), ('creak_v2', 0.02, 0.85), ('creak_v3', 0.0, 0.9), ('creak_m', 0.02, 0.86)], hp=120, peak=-6, fade=0.2, fade_in=0.01),
    'door_open':  dict(cuts=[('door_creak', 0.0, 0.92), ('door_creak2', 0.0, 1.32)], hp=100, peak=-8, fade=0.2, fade_in=0.01),
    'door_shut':  dict(cuts=[('door_close', 0.3, 0.39)], hp=60, peak=-6, fade=0.12),
    'door_slide': dict(cuts=[('sdoor_a', 0.0, 0.88)], hp=100, peak=-8, fade=0.15, fade_in=0.02),
    'chest_open': dict(cuts=[('chest_a', 0.0, 1.3), ('chest_b', 0.0, 1.55)], hp=70, peak=-5, fade=0.3),
    'treasure':   dict(cuts=[('treasure_a', 0.04, 1.6)], hp=200, peak=-8, fade=0.5),
    'hammer':     dict(cuts=[('hammer_b', 0.24, 0.34), ('hammer_b', 0.59, 0.38), ('hammer_b', 0.99, 0.34), ('hammer_b', 1.34, 0.4), ('hammer_a', 0.17, 0.24), ('hammer_a', 1.32, 0.3)], hp=90, peak=-5, fade=0.1),
    'ting':       dict(cuts=[('anvil_a', 0.40, 0.7), ('anvil_b', 0.26, 0.8)], hp=300, peak=-7, fade=0.4),
    'switch':     dict(cuts=[('sw_a', 0.11, 0.16), ('sw_c', 0.0, 0.09), ('sw_d', 0.0, 0.14)], hp=150, peak=-8, fade=0.04),
    'reel':       dict(cuts=[('reel_a', 0.05, 1.1), ('reel_a', 1.2, 1.2), ('reel_c', 0.3, 1.2)], hp=300, peak=-10, fade=0.25, fade_in=0.05),
    'cast':       dict(cuts=[('cast_b', 0.0, 1.0)], hp=200, peak=-6, fade=0.4, fade_in=0.01),
    'page':       dict(cuts=[('page_a', 0.02, 0.42), ('page_b', 0.0, 0.5), ('page_d', 0.0, 0.68)], hp=150, peak=-8, fade=0.12, fade_in=0.01),
    'paper':      dict(cuts=[('map_a', 0.3, 1.05)], hp=150, peak=-8, fade=0.2, fade_in=0.01),
    'cutlery':    dict(cuts=[('cut_a', 0.47, 0.4), ('cut_b', 0.02, 0.28), ('cut_c', 0.0, 0.3)], hp=300, peak=-10, fade=0.1),
    'plate':      dict(cuts=[('plate_a', 1.02, 0.4), ('plate_b', 0.06, 0.42)], hp=100, peak=-8, fade=0.12),
    'canvas':     dict(cuts=[('para_a', 0.34, 0.85), ('para_a', 2.3, 0.9), ('para_b', 0.26, 0.7)], hp=80, peak=-5, fade=0.25, fade_in=0.01),
    'cannon':     dict(cuts=[('cannon_a', 0.12, 2.6)], hp=30, peak=-2, fade=1.0),
    'firework':   dict(cuts=[('fw_a', 0.03, 1.5), ('fw_a', 2.03, 1.8), ('fw_a', 4.0, 1.1), ('fw_b', 1.48, 2.4)], hp=35, peak=-2, fade=0.7),
    'crackle':    dict(cuts=[('fw_e', 0.0, 0.95), ('fw_c', 0.55, 2.3)], hp=600, peak=-6, fade=0.5, fade_in=0.02),
    'burner':     dict(cuts=[('burner_a', 1.0, 1.35), ('burner_a', 3.2, 1.35)], hp=60, peak=-6, fade=0.4, fade_in=0.1),
    # a hand drum: 1 the deep middle, 2 the open edge, 3 a slap on the rim
    'drum':       dict(cuts=[('tom_bass', 0.0, 0.7), ('bongo_lo', 0.0, 0.6), ('bongo_hi', 0.0, 0.35)], hp=50, peak=-4, fade=0.2),
    'paddle':     dict(cuts=[('swish_a', 0.08, 0.78), ('swish_b', 0.02, 1.3), ('slosh_a', 0.0, 0.8), ('oar_a', 0.0, 1.5)], hp=150, peak=-6, fade=0.4, fade_in=0.02),
    'clack':      dict(cuts=[('wb_a', 0.0, 0.2), ('wb_b', 0.0, 0.25), ('wb_c', 0.0, 0.3), ('wb_d', 0.13, 0.36)], hp=150, peak=-6, fade=0.08),
    'ice':        dict(cuts=[('ice_a', 0.05, 0.75), ('ice_b', 0.0, 0.3), ('ice_c', 0.0, 0.35)], hp=400, peak=-8, fade=0.1),
    'pour':       dict(cuts=[('pour_a', 0.05, 1.0)], hp=200, peak=-8, fade=0.3, fade_in=0.02),
    'match':      dict(cuts=[('match_a', 0.05, 1.35)], hp=200, peak=-6, fade=0.4),
    'shot':       dict(cuts=[('harpoon', 0.09, 0.3), ('toyc', 0.02, 0.4)], hp=80, peak=-4, fade=0.15),
    'horn':       dict(cuts=[('horn', 0.0, 0.85)], hp=150, peak=-6, fade=0.12),
    'ignition':   dict(cuts=[('ignition', 0.0, 1.7)], hp=60, peak=-6, fade=0.8),
    # the big bell: a Japanese temple bell struck by its log, a little higher and with the deep end eased so its long ring
    # also carries on small speakers, and the bright stroke of a bronze bell on top so it does not sound like wood
    'temple_bell': dict(mix=[('bonsho', 0.28, 14.0, 1.15, 0, [(100, -8), (200, -3), (300, 4), (600, 8), (1200, 9), (3000, 5), (8000, 0)], 5.0),
                             ('church_bell', 1.05, 5.0, 1.0, -6, [(200, -6), (400, 0)], 4.0)], sustain=(2.6, 5), peak=-2, hp=60),
    'ship_bell':  dict(mix=[('ship_bell', 0.1, 4.1, 1.0, 0, [(300, 0), (400, 6), (1000, 3), (5000, 2)], 1.0)], sustain=(3, 3), peak=-2, hp=150),
    'windbell':   dict(cuts=[('windbell', 0.78, 2.9)], hp=300, peak=-3, fade=0.8),
    'chime_tube': dict(cuts=[('chime_tube', 0.16, 4.0)], hp=300, peak=-3, fade=1.2),
    'gong':       dict(mix=[('gong', 0.0, 7.0, 1.08, 0, [(90, -7), (200, -2), (400, 2), (1000, 6), (2500, 5), (6000, 5)], 2.0)], peak=-2, hp=60),
    'foghorn':    dict(cuts=[('foghorn', 0.03, 1.9), ('foghorn', 0.03, 7.2)], hp=60, peak=-3, fade=0.6),
    'arrow_hit':  dict(cuts=[('arrow_hit', 0.21, 0.8)], hp=70, peak=-4, fade=0.4),
    'bag':        dict(cuts=[('bag_a', 0.0, 0.6), ('equip', 0.0, 0.65)], hp=120, peak=-8, fade=0.15, fade_in=0.01),
    'thunder':    dict(cuts=[('th_a', 0.9, 11.0), ('th_b', 0.0, 9.0), ('th_c', 0.0, 13.0)], hp=30, peak=-2, fade=3.0, fade_in=0.01),
    'rumble':     dict(cuts=[('th_d', 9.6, 7.0), ('th_e', 7.0, 8.0), ('th_f', 45.4, 9.0), ('th_f', 77.0, 11.0)], hp=30, peak=-3, fade=3.0, fade_in=0.25),
}

# Music: cheerful island tunes (ukulele, steel drums, marimba) by day, laid-back ones after dark.
# All by Kevin MacLeod (incompetech.com), Creative Commons Attribution 4.0: the credit is shown in the game and in the credits files.
# name → (file name on incompetech, title, when it plays, longest it may run in seconds, level trim in dB)
KM_FILES = 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/'
KM_PAGE = 'https://incompetech.com/music/royalty-free/music.html'
MUSIC_AUTHOR = 'Kevin MacLeod'
MUSIC_LICENSE = ('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/')
MUSIC = {
    'island_meet_and_greet':  ('Island Meet and Greet.mp3', 'Island Meet and Greet', 'day', 240, 0),
    'carefree':               ('Carefree.mp3', 'Carefree', 'day', 240, 0),
    'life_of_riley':          ('Life of Riley.mp3', 'Life of Riley', 'day', 240, 0),
    'rainbows':               ('Rainbows.mp3', 'Rainbows', 'day', 240, 0),
    'chee_zee_beach':         ('Chee Zee Beach.mp3', 'Chee Zee Beach', 'day', 240, 0),
    'glitter_blast':          ('Glitter Blast.mp3', 'Glitter Blast', 'day', 240, 0),
    'beachfront_celebration': ('Beachfront Celebration.mp3', 'Beachfront Celebration', 'day', 240, -1.5),
    'moonlight_beach':        ('Moonlight Beach.mp3', 'Moonlight Beach', 'night', 240, 0),
    'tiki_bar_mixer':         ('Tiki Bar Mixer.mp3', 'Tiki Bar Mixer', 'night', 240, 0),
    'bossa_antigua':          ('Bossa Antigua.mp3', 'Bossa Antigua', 'night', 240, 0),
    'somewhere_sunny':        ('Somewhere Sunny (ver 2).mp3', 'Somewhere Sunny', 'night', 240, 0),
}
MUSIC_LUFS = -20.0


# ---------------------------------------------------------------------------------------
def fetch(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90).read()


def cached(name, getter):
    path = os.path.join(CACHE, name)
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        data = getter()
        with open(path, 'wb') as f:
            f.write(data)
    return path


def freesound(key):
    """Return (path, meta) for a Freesound sound: the HQ Ogg preview, after checking the licence."""
    sid = FS[key]
    meta_path = os.path.join(CACHE, 'fs', f'{sid}.json')
    ogg_path = os.path.join(CACHE, 'fs', f'{sid}.ogg')
    if os.path.exists(meta_path) and os.path.exists(ogg_path):
        return ogg_path, json.load(open(meta_path))
    page = fetch(f'https://freesound.org/s/{sid}/').decode('utf8', 'replace')
    if 'creativecommons.org/publicdomain/zero/1.0' not in page:
        raise SystemExit(f'Freesound {sid} ({key}) is not CC0, refusing to use it')
    title = html.unescape(re.search(r'<meta property="og:audio:title" content="([^"]*)"', page).group(1))
    user = re.search(rf'/people/([^/]+)/sounds/{sid}/', page).group(1)
    m = re.search(rf'https://cdn\.freesound\.org/previews/\d+/{sid}_\d+-[a-z]+\.(?:ogg|mp3)', page)
    url = re.sub(r'-[a-z]+\.(ogg|mp3)$', '-hq.ogg', m.group(0))
    os.makedirs(os.path.dirname(ogg_path), exist_ok=True)
    with open(ogg_path, 'wb') as f:
        f.write(fetch(url))
    meta = {'id': sid, 'title': title, 'user': user, 'url': f'https://freesound.org/people/{user}/sounds/{sid}/'}
    json.dump(meta, open(meta_path, 'w'), ensure_ascii=False)
    return ogg_path, meta


def fantozzi():
    """Extract the Fantozzi footsteps pack, return {name: flac path}."""
    import py7zr
    d = os.path.join(CACHE, 'fantozzi')
    if not os.path.isdir(os.path.join(d, 'Fantozzi-footsteps')):
        arc = cached('fantozzi.7z', lambda: fetch(FANTOZZI))
        with py7zr.SevenZipFile(arc) as z:
            z.extractall(d)
    flac = os.path.join(d, 'Fantozzi-footsteps', 'flac')
    return {f[len('Fantozzi-'):-len('.flac')]: os.path.join(flac, f) for f in sorted(os.listdir(flac)) if f.endswith('.flac')}


def decode(path, channels, start=None, length=None, hp=None):
    cmd = ['ffmpeg', '-v', 'error']
    if start is not None:
        cmd += ['-ss', f'{start}']
    if length is not None:
        cmd += ['-t', f'{length}']
    cmd += ['-i', path]
    if hp:
        cmd += ['-af', f'highpass=f={hp}:poles=2']
    cmd += ['-f', 'f32le', '-ac', str(channels), '-ar', str(SR), '-']
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, channels).astype(np.float64)


def db(x):
    return 10 ** (x / 20)


def level(a, rms_db=None, peak_db=-3.0):
    """Scale to the target RMS, but never let the 99.9th percentile peak pass peak_db; soft-clip the rest."""
    peak = np.percentile(np.abs(a), 99.9) + 1e-9
    gain = db(peak_db) / peak
    if rms_db is not None:
        rms = np.sqrt((a ** 2).mean()) + 1e-9
        gain = min(gain, db(rms_db) / rms)
    a = a * gain
    knee = db(peak_db)
    over = np.abs(a) > knee
    a[over] = np.sign(a[over]) * (knee + (1 - knee) * np.tanh((np.abs(a[over]) - knee) / (1 - knee)))
    return a


def encode(a, out, quality):
    os.makedirs(os.path.dirname(out), exist_ok=True)
    ch = a.shape[1]
    cmd = ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', str(ch), '-ar', str(SR), '-i', '-',
           '-c:a', 'libmp3lame', '-q:a', str(quality), '-map_metadata', '-1', out]
    subprocess.run(cmd, input=a.astype(np.float32).tobytes(), check=True)


# Extra audio after the loop point. The file's content repeats with period = loop length, so the
# player can loop any window of that length and never touch the encoder padding at either end.
LOOP_TAIL = 0.5


def build_loops(names=None):
    table = {}
    for name, (src, start, length, xf, ch, hp, rms_db, peak_db) in LOOPS.items():
        if names and name not in names:
            continue
        path, _ = freesound(src)
        a = decode(path, ch, start, length + xf + 0.05, hp)
        n, x = int(length * SR), int(xf * SR)
        if len(a) < n + x:
            raise SystemExit(f'{name}: source too short ({len(a) / SR:.1f}s)')
        t = np.linspace(0, 1, x)[:, None]
        loop = a[:n].copy()
        # equal-power crossfade of the material just past the loop end into the loop start
        loop[:x] = a[:x] * np.sin(t * np.pi / 2) + a[n:n + x] * np.cos(t * np.pi / 2)
        loop = level(loop, rms_db, peak_db)
        out = np.concatenate([loop, loop[:int(LOOP_TAIL * SR)]])
        encode(out, os.path.join(OUT, 'amb', f'{name}.mp3'), 6)
        table[name] = length
        print(f'  loop {name:11s} {length:5.1f}s {ch}ch')
    return table


def fades(a, fade_in, fade_out):
    a = a.copy()
    i, o = max(1, int(fade_in * SR)), max(1, int(fade_out * SR))
    a[:i] *= np.linspace(0, 1, i)[:, None]
    a[-o:] *= (np.linspace(1, 0, o) ** 2)[:, None]
    return a


def shape(a, rate, tone):
    """A mono sound played at another speed and bent to a tone curve [(Hz, dB)…]."""
    a = np.interp(np.arange(0, len(a) - 1, rate), np.arange(len(a)), a)
    f = np.fft.rfftfreq(len(a), 1 / SR)
    curve = np.interp(np.log(np.maximum(f, 1)), np.log([h for h, _ in tone]), [g for _, g in tone])
    return np.fft.irfft(np.fft.rfft(a) * 10 ** (curve / 20), len(a))[:, None]


def blend(layers, hp, sustain=(0, 0)):
    """One sound out of several recordings: (source, start, length, speed, gain dB, [(Hz, dB)…] tone curve, fade-out s).
    `sustain`: (dB a second, for how many seconds) the ring is held up against its own decay."""
    out = np.zeros((0, 1))
    for src, start, length, rate, gain, tone, fade in layers:
        a = shape(decode(freesound(src)[0], 1, start, length, hp)[:, 0], rate, tone)
        a = fades(a / np.abs(a).max() * db(gain), 0.003, fade)
        if len(a) > len(out):
            out = np.concatenate([out, np.zeros((len(a) - len(out), 1))])
        out[:len(a)] += a
    return out * db(sustain[0] * np.minimum(np.arange(len(out)) / SR, sustain[1]))[:, None]


def build_shots(names=None):
    table = {}
    fz = {} if names else fantozzi()
    groups = {k: v for k, v in SHOTS.items() if not names or k in names}
    files = []
    for name, g in groups.items():
        if 'mix' in g:
            files.append((name, 0, level(blend(g['mix'], g['hp'], g.get('sustain', (0, 0))), None, g['peak'])))
        for i, cut in enumerate(g.get('cuts', ())):
            src, start, length = (g['src'],) + cut if len(cut) == 2 else cut
            path, _ = freesound(src)
            a = decode(path, 1, start, length, g.get('hp'))
            if 'tone' in g:
                a = shape(a[:, 0], g.get('rate', 1), g['tone'])
            a = fades(level(a, None, g['peak']), g.get('fade_in', 0.004), g['fade'])
            files.append((name, i, a))
    for surface, key in () if names else (('step_sand', 'Sand'), ('step_rock', 'Stone')):
        for i, side in enumerate(['L1', 'R1', 'L2', 'R2', 'L3', 'R3']):
            a = decode(fz[key + side], 1, hp=90)
            a = fades(level(a, None, -5), 0.003, 0.06)
            files.append((surface, i, a))
    # match loudness inside each footstep group so no single step sticks out
    by = {}
    for name, i, a in files:
        by.setdefault(name, []).append((i, a))
    for name, items in by.items():
        if name.startswith(('step_', 'hoof_', 'brush_', 'climb_', 'twig', 'slide', 'knock', 'crack', 'gulp', 'munch', 'creak', 'hammer', 'reel', 'page', 'cutlery', 'paddle', 'clack', 'firework')):
            rms = [np.sqrt((a ** 2).mean()) for _, a in items]
            target = float(np.median(rms))
            items = [(i, np.clip(a * min(1.6, target / r), -0.98, 0.98)) for (i, a), r in zip(items, rms)]
        for i, a in items:
            encode(a, os.path.join(OUT, 'sfx', f'{name}_{i + 1}.mp3'), 5)
        table[name] = len(items)
        print(f'  shot {name:13s} x{len(items)}')
    return table


def build_music():
    table = {}
    keep = set()
    for name, (file, title, mood, longest, trim) in MUSIC.items():
        src = cached(f'music/{name}.mp3', lambda: fetch(KM_FILES + urllib.parse.quote(file)))
        log = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', src, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
        lufs = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', log)[-1])
        gain = MUSIC_LUFS - lufs + trim
        full = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src], capture_output=True, text=True).stdout)
        dur = min(full, longest)
        out = os.path.join(OUT, 'music', f'{name}.mp3')
        os.makedirs(os.path.dirname(out), exist_ok=True)
        # a track cut short leaves on a long fade; one that ends by itself only gets its tail tidied
        fade = 7 if dur < full else 2.5
        af = f'atrim=0:{dur:.2f},volume={gain:.2f}dB,alimiter=limit=0.89:level=false,afade=t=in:d=0.25,afade=t=out:st={dur - fade:.2f}:d={fade}'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-af', af, '-ar', str(SR), '-ac', '2', '-c:a', 'libmp3lame', '-q:a', '7', '-map_metadata', '-1', out], check=True)
        keep.add(f'{name}.mp3')
        table[name] = {'title': title, 'author': MUSIC_AUTHOR, 'mood': mood, 'duration': round(dur, 1)}
        print(f'  music {name:24s} {dur:6.1f}s  {lufs:.1f} LUFS → {gain:+.1f} dB  {os.path.getsize(out) / 1e6:.1f} MB')
    for f in os.listdir(os.path.join(OUT, 'music')):          # tracks that are no longer in the list
        if f not in keep:
            os.remove(os.path.join(OUT, 'music', f))
    return table


def tables_from_source():
    """The tables as they are in src/audio/sounds.gen.ts, for builds that only touch some of the files."""
    ts = open(os.path.join(ROOT, 'src', 'audio', 'sounds.gen.ts')).read()
    part = lambda n: re.search(rf'export const {n} = {{\n(.*?)}} as const', ts, re.S).group(1)
    num = lambda n: {k: float(v) if '.' in v else int(v) for k, v in re.findall(r'(\w+): ([\d.]+),', part(n))}
    music = {}
    for k, v in re.findall(r'(\w+): (\{.*\}),', part('MUSIC')):
        try:
            music[k] = json.loads(v)
        except ValueError:      # an older hand-formatted table: the music step writes it afresh
            pass
    return {'loops': num('LOOPS'), 'shots': num('SHOTS'), 'music': music}


def write_tables(loops, shots, music):
    ts = ['// Generated by tools/audio/build_audio.py — do not edit by hand.',
          '/** looping ambience: file public/audio/amb/<name>.mp3, value = loop length in seconds */',
          'export const LOOPS = {']
    ts += [f"  {k}: {v}," for k, v in loops.items()]
    ts += ['} as const;', '', '/** one-shots: files public/audio/sfx/<name>_<1..n>.mp3, value = number of variations */', 'export const SHOTS = {']
    ts += [f"  {k}: {v}," for k, v in shots.items()]
    ts += ['} as const;', '', '/** music: file public/audio/music/<name>.mp3; mood says when it plays */', 'export const MUSIC = {']
    ts += [f"  {k}: {json.dumps(v, ensure_ascii=False)}," for k, v in music.items()]
    ts += ['} as const;', '', 'export type LoopName = keyof typeof LOOPS;', 'export type ShotName = keyof typeof SHOTS;', 'export type MusicName = keyof typeof MUSIC;', '']
    with open(os.path.join(ROOT, 'src', 'audio', 'sounds.gen.ts'), 'w') as f:
        f.write('\n'.join(ts))

    used = {}
    for name, spec in LOOPS.items():
        used.setdefault(spec[0], []).append(f'amb/{name}')
    for name, g in SHOTS.items():
        for layer in g.get('mix', ()):
            used.setdefault(layer[0], []).append(f'sfx/{name}')
        for cut in g.get('cuts', ()):
            used.setdefault(g['src'] if len(cut) == 2 else cut[0], []).append(f'sfx/{name}')
    md = ['# 音频素材来源', '', '音效和环境音都来自 CC0（公共领域）素材，音乐是署名许可（CC BY 4.0）的曲子，由 `tools/audio/build_audio.py` 下载、剪辑、做成无缝循环并统一响度。', '',
          '## 音效与环境音', '', '| 用在 | 原素材 | 作者 | 来源 | 许可 |', '| --- | --- | --- | --- | --- |']
    for src, uses in used.items():
        _, m = freesound(src)
        md.append(f"| {', '.join(sorted(set(uses)))} | {m['title']} | {m['user']} | [Freesound #{m['id']}]({m['url']}) | CC0 |")
    md.append(f'| sfx/step_sand, sfx/step_rock | Fantozzi\'s Footsteps (Grass/Sand & Stone) | Fantozzi（由 qubodup 提交） | [OpenGameArt]({FANTOZZI_PAGE}) | CC0 |')
    # the residents' voices are made by tools/voices
    md += ['', '## 岛民配音',
           '',
           '岛上所有人说的话都是 AI 合成的，没有真人录音，也没有模仿任何真实的人：每个人的声音由语音模型根据一句文字描述（年龄、音色、性格，见 `tools/voices/cast.json`）凭空设计出来，再用这个声音逐句说出台词。',
           '',
           '| 用在 | 模型 | 作者 | 来源 | 许可 |',
           '| --- | --- | --- | --- | --- |',
           '| voice/ | VoxCPM2 | OpenBMB（面壁智能与清华大学） | [openbmb/VoxCPM2](https://huggingface.co/openbmb/VoxCPM2) | Apache 2.0 |',
           '',
           '录好的句子用 Whisper（OpenAI，MIT）听写一遍来核对；它只在制作时使用，不随游戏分发。']
    md += ['', '## 音乐', '',
           f'背景音乐全部出自 {MUSIC_AUTHOR}（[incompetech.com]({KM_PAGE})），以 [Creative Commons Attribution 4.0]({MUSIC_LICENSE[1]}) 许可使用。',
           '按许可要求署名如下；曲目经过统一响度、加淡入淡出，过长的剪短到四分钟。', '',
           '| 曲目 | 作者 | 什么时候播 | 来源 | 许可 |', '| --- | --- | --- | --- | --- |']
    for name, (_file, title, mood, _longest, _trim) in MUSIC.items():
        md.append(f"| {title} | {MUSIC_AUTHOR} | {'白天' if mood == 'day' else '傍晚和夜里'} | [incompetech.com]({KM_PAGE}) | [{MUSIC_LICENSE[0]}]({MUSIC_LICENSE[1]}) |")
    md += ['', '署名原文：', '']
    md += [f'- "{title}" Kevin MacLeod (incompetech.com). Licensed under Creative Commons: By Attribution 4.0 License. {MUSIC_LICENSE[1]}' for _f, title, *_ in MUSIC.values()]
    md.append('- 钢琴（sfx/piano.mp3）：Salamander Grand Piano, Alexander Holm. Licensed under Creative Commons: By Attribution 3.0. https://creativecommons.org/licenses/by/3.0/ （取自 https://tonejs.github.io/audio/salamander/ ，剪短、转单声道、调平响度；`tools/audio/build_piano.py`）')
    md.append('')
    with open(os.path.join(ROOT, 'docs', 'AUDIO_CREDITS.md'), 'w') as f:
        f.write('\n'.join(md))


def main():
    only = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
    # warm the download cache in parallel
    with cf.ThreadPoolExecutor(4) as ex:
        list(ex.map(freesound, FS.keys()))
    state_path = os.path.join(CACHE, 'tables.json')
    # a partial build starts from the tables in the source, so nothing built elsewhere is dropped
    state = tables_from_source() if only else {}
    names = sys.argv[sys.argv.index('--names') + 1].split(',') if '--names' in sys.argv else None
    if names:
        state = tables_from_source(); only = 'names'
        state['shots'].update(build_shots(names))
        state['loops'].update(build_loops(names))
    if only in (None, 'amb'):
        state['loops'] = build_loops()
    if only in (None, 'sfx'):
        state['shots'] = build_shots()
    if only in (None, 'music'):
        state['music'] = build_music()
    json.dump(state, open(state_path, 'w'))
    write_tables(state.get('loops', {}), state.get('shots', {}), state.get('music', {}))
    total = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(OUT) for f in fs)
    print(f'public/audio: {total / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
