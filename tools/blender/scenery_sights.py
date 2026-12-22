"""Places worth walking to: the windmill, the tree house with its rope walk and zip line, the wreck on the north
cove, and the gulls. Part of public/models/play.glb (see build_scenery.py); the moving parts (windmillSails,
zipHandle, gullWingL/R) are separate models with the origin on their pivot, animated by src/game/play/.
"""
import math
import random

import numpy as np
from buildings import bonnet, bundles
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, out
from scenery_props import bind
from skit import DARK, IRON, PAINT_WHITE, RED, ROPE, STONE, WARM, WHITE, WOOD_DARK, WOOD_OLD, WOOD_PALE, lashing, lathe, no_veins, post, rope, sheet, sphere, torus

CANVAS = hexc('#efe6cf')


def turned(mb, M):
    o = MB()
    o.merge(mb, M=M)
    return o


# ------------------------------------------------------------------ windmill
def windmill(emit):
    """Whitewashed tower mill, 10.6 m to the tip of its thatched cap, door to +Z. The sails are the model
    `windmillSails` (origin on the hub, turning about Z): the hub is at (0, 8.3, 2.5) in the mill's space.
    `HUB`, `ARM` in src/game/play/Sights.ts follow these numbers."""
    rk, solid, planks, thatch, glow, plaster = MB(), MB(), MB(), MB(), MB(), MB()
    S = 16
    # footing of field stone, then the plastered tower leaning in
    lathe(rk, [(2.95, -1.4), (2.9, 0.85), (2.78, 1.0), (2.6, 1.0)], S, STONE, cols=[shade(STONE, 0.7), STONE, shade(STONE, 1.1), shade(STONE, 1.0)])
    prof, cols = [], []
    for k in range(9):
        t = k / 8
        prof.append((2.66 - 0.6 * t - 0.06 * math.sin(t * math.pi), 1.0 + 6.6 * t))
        cols.append(shade(PAINT_WHITE, 0.9 + 0.1 * t + 0.03 * (k % 2)))
    lathe(plaster, prof, 2 * S, PAINT_WHITE, cols=cols)
    lathe(planks, [(2.1, 7.5), (2.16, 7.62), (2.3, 7.72), (2.34, 7.86), (2.0, 7.86)], S, DARK, cols=[DARK, shade(WARM, 0.7), shade(WARM, 0.75), DARK, DARK])
    # the cap: a bonnet of straw laid bundle by bundle, bound at the top, with a wooden finial
    rng = random.Random(41)
    lathe(thatch, [(2.36, 7.72), (2.3, 8.2), (1.93, 8.95), (1.3, 9.68), (0.52, 10.2), (0.1, 10.4)], S, WHITE, cols=[shade(WHITE, 0.5)] * 6)
    bonnet(thatch, rng, [(2.44, 7.7), (2.34, 8.2), (1.97, 9.0), (1.34, 9.72), (0.56, 10.25), (0.12, 10.45)], 8, 0.12)
    lathe(thatch, [(0.62, 10.12), (0.5, 10.36), (0.3, 10.56), (0.12, 10.68)], 14, WHITE, cols=[shade(WHITE, f) for f in (0.7, 0.85, 0.95, 0.9)])
    for r, y in ((0.575, 10.24), (0.42, 10.46)):
        torus(solid, (0, y, 0), r, 0.02, ROPE, 20, 5)
    lathe(planks, [(0.12, 10.6), (0.08, 10.72), (0.075, 10.8), (0.14, 10.86), (0.15, 10.92), (0.09, 10.99), (0.05, 11.03), (0.06, 11.08), (0.001, 11.14)], 12, DARK)
    # where the wind shaft comes out: a little gabled hood
    box(planks, v3(0, 8.3, 2.05), (0.5, 0.42, 0.45), shade(WARM, 0.8))
    for sx in (-1, 1):
        bundles(thatch, rng, v3(0, 9.12, 2.05), v3(0, 0, 1), v3(sx * math.cos(0.75), -math.sin(0.75), 0), v3(sx * math.sin(0.75), math.cos(0.75), 0), 0.74, 3, lambda s: 0.58, thick=0.07)
    tube(thatch, [v3(0, 9.15, 1.46), v3(0, 9.17, 2.05), v3(0, 9.15, 2.66)], [0.075, 0.085, 0.075], 9, [shade(WHITE, 0.85)] * 3, [(0, 0)] * 3)
    for z in (1.65, 2.05, 2.45):
        bind(solid, v3(0, 9.16, z), (0, 0, 1), 0.08, 3, 0.01)
    cylinder(solid, v3(0, 8.3, 2.3), v3(0, 8.3, 2.62), 0.13, 0.11, 8, IRON)
    # tail pole down to a winch on the ground, with its braces
    cylinder(planks, v3(0, 8.1, -2.2), v3(0, 1.0, -5.4), 0.09, 0.07, 6, DARK)
    for sx in (-1, 1):
        cylinder(planks, v3(sx * 1.6, 8.0, -1.5), v3(0, 3.6, -4.2), 0.055, 0.045, 5, DARK)
    post(planks, 0, -5.4, -0.6, 1.25, 0.09, DARK, 6)
    torus(planks, (0, 0.9, -5.4), 0.34, 0.035, shade(WARM, 0.7), 10, 4, M=rot_z(math.pi / 2))
    for k in range(4):
        a = k * math.pi / 4
        cylinder(planks, v3(0, 0.9 - math.sin(a) * 0.34, -5.4 - math.cos(a) * 0.34), v3(0, 0.9 + math.sin(a) * 0.34, -5.4 + math.cos(a) * 0.34), 0.018, 0.018, 4, WARM)
    # door: an arch of stone, plank leaves, two steps
    for k in range(9):
        a = math.pi * k / 8
        box(rk, v3(math.cos(a) * 0.86, 2.55 + math.sin(a) * 0.86, 2.6), (0.17, 0.1, 0.16), shade(STONE, 0.95 + 0.1 * (k % 2)), M=rot_z(a + math.pi / 2))
    for sx in (-1, 1):
        for k in range(4):
            box(rk, v3(sx * 0.86, 1.15 + k * 0.4, 2.63), (0.16, 0.19, 0.16), shade(STONE, 0.94 + 0.1 * ((k + (sx > 0)) % 2)))
    for k in range(6):
        x = -0.62 + (k + 0.5) * 1.24 / 6
        h = 1.55 + math.sqrt(max(0.0, 0.74 ** 2 - x * x))
        box(solid, v3(x, 1.0 + h / 2, 2.6), (0.1, h / 2, 0.05), shade(hexc('#4f7f8f'), 0.9 + 0.1 * (k % 2)))
    for y in (1.5, 2.5):
        box(solid, v3(0, y, 2.66), (0.66, 0.035, 0.012), IRON)
    torus(solid, (0.42, 2.0, 2.68), 0.07, 0.012, IRON, 8, 3)
    for k in range(2):
        box(rk, v3(0, 0.75 - 0.3 * k, 3.05 + 0.32 * k), (1.0, 0.15, 0.2 + 0.0 * k), shade(STONE, 1.05 - 0.07 * k))
    # windows with shutters, one above the door and round the tower
    for a, y in ((0.0, 5.4), (2.1, 3.6), (-2.1, 3.6), (math.pi, 5.0), (1.05, 6.2), (-1.05, 6.2)):
        t = (y - 1.0) / 6.6
        r = 2.66 - 0.6 * t - 0.06 * math.sin(t * math.pi)
        M = rot_y(a)
        c = v3(math.sin(a) * r, y, math.cos(a) * r)
        box(solid, c, (0.3, 0.42, 0.06), hexc('#2c2a2a'), M=M)
        box(planks, c + v3(math.sin(a), 0, math.cos(a)) * 0.03 - UP * 0.46, (0.38, 0.045, 0.1), shade(WARM, 0.8), M=M)
        for sx in (-1, 1):
            off = v3(math.cos(a), 0, -math.sin(a)) * (sx * 0.47)
            box(solid, c + off + v3(math.sin(a), 0, math.cos(a)) * 0.05, (0.15, 0.42, 0.025), hexc('#4f7f8f'), M=M)
    # a lantern by the door
    cylinder(solid, v3(1.25, 2.9, 2.5), v3(1.25, 2.95, 2.9), 0.02, 0.016, 4, IRON)
    lathe(solid, [(0.1, 2.83), (0.03, 2.9)], 6, IRON, at=(1.25, 0, 2.88), cap=True)
    lathe(glow, [(0.045, 2.6), (0.08, 2.66), (0.08, 2.78), (0.045, 2.84)], 6, hexc('#ffe2a0'), at=(1.25, 0, 2.88), cap=True)
    # sacks and a millstone leaning by the wall
    mill = MB()
    lathe(mill, [(0.62, -0.1), (0.62, 0.1), (0.12, 0.1)], 14, shade(STONE, 1.1), cap=False)
    lathe(mill, [(0.12, -0.1), (0.62, -0.1)], 14, shade(STONE, 0.9))
    rk.merge(mill, M=rot_x(1.2), t=v3(-2.2, 0.6, 2.45))
    for i, (x, z, r) in enumerate(((2.3, 2.35, 0.3), (2.85, 2.0, 0.28), (2.55, 2.2, 0.26))):
        sphere(solid, v3(x, 0.3 + (0.42 if i == 2 else 0), z), r, hexc('#cdbb93'), 7, squash=(1.0, 1.15, 0.8))
    out(emit, 'windmill', tri_plaster=plaster, rock=rk, solid=solid, tri_planks=planks, tri_thatch=thatch, glow=glow)

    # ---- the sails: four lattice arms with canvas, turning about Z; origin on the hub
    frame, cloth = MB(), MB()
    L, W = 6.3, 1.35
    for k in range(4):
        M = rot_z(k * math.pi / 2)
        box(frame, M @ v3(0, L / 2 + 0.1, 0), (0.065, L / 2 + 0.2, 0.055), DARK, M=M)
        for x in (-0.45, -0.9, -W):
            box(frame, M @ v3(x, 1.2 + (L - 1.3) / 2, 0.03), (0.022, (L - 1.3) / 2, 0.018), shade(WARM, 0.75), M=M)
        n = 11
        for i in range(n):
            y = 1.2 + (L - 1.3) * i / (n - 1)
            box(frame, M @ v3(-W / 2 + 0.03, y, 0.05), (W / 2 + 0.06, 0.02, 0.016), shade(WARM, 0.8), M=M)
        # canvas over the outer two thirds, sagging a little between the laths
        sheet(cloth, lambda u, v, M=M: M @ v3(-0.06 - (W - 0.12) * u, 2.4 + (L - 2.5) * v, 0.085 + 0.05 * math.sin(u * math.pi) * (0.5 + 0.5 * math.sin(v * math.pi * 5) ** 2)), 4, 12,
              lambda u, v: shade(CANVAS, 0.9 + 0.1 * math.sin(v * 31) ** 2), wind=lambda u, v: (0.25 * math.sin(u * math.pi), v * 3.0))
    lathe(frame, [(0.2, -0.16), (0.24, 0.0), (0.16, 0.2), (0.0, 0.26)], 8, IRON, M=rot_x(math.pi / 2))
    out(emit, 'windmillSails', tri_planks=frame, canvas=cloth)


# ------------------------------------------------------------------ tree house, rope walk, zip line
def _deck(planks, cx, cz, hx, hz, top, seed, n=None):
    rng = random.Random(seed)
    n = n or max(4, round(hx * 2 / 0.24))
    for i in range(n):
        x = cx - hx + (i + 0.5) * 2 * hx / n
        box(planks, v3(x, top - 0.025 + rng.uniform(-0.004, 0.004), cz), (hx / n - 0.006, 0.025, hz + rng.uniform(-0.03, 0.04)), shade(WARM, rng.uniform(0.8, 1.0)), top_col=shade(WHITE, rng.uniform(0.82, 1.0)))


def _rail(planks, solid, a, b, top, posts=3, h=1.0):
    """Railing from a to b ((x, z)) on a deck whose top is at `top`: posts, a hand rail, rope netting."""
    (ax, az), (bx, bz) = a, b
    for i in range(posts):
        t = i / (posts - 1)
        post(planks, ax + (bx - ax) * t, az + (bz - az) * t, top - 0.2, top + h, 0.045, DARK, 6)
    cylinder(planks, v3(ax, top + h - 0.03, az), v3(bx, top + h - 0.03, bz), 0.04, 0.04, 6, shade(WARM, 0.8))
    for y in (0.35, 0.65):
        rope(solid, v3(ax, top + y, az), v3(bx, top + y, bz), 0.04, 0.012, 6, 4)
    n = max(3, int(math.hypot(bx - ax, bz - az) / 0.3))
    for i in range(1, n):
        t = i / n
        cylinder(solid, v3(ax + (bx - ax) * t, top + 0.04, az + (bz - az) * t), v3(ax + (bx - ax) * t, top + h - 0.06, az + (bz - az) * t), 0.007, 0.007, 3, ROPE, cap=False)


def tree_house(emit):
    """`treeHouse`: a hut on stilts among the tree tops. Deck 4.8 m square, top at y = 6; ladder on the +Z side
    (foot at z = 2.95, head at the deck edge z = 2.4); the rope walk leaves from the middle of the +X side; the
    hut stands on the back half. `treeDeck`: the smaller look-out the walk leads to, 3.2 m square, top at y = 6,
    walk arriving on its -X side, zip line leaving from a mast on its +X side (cable tied at (1.45, 8.4, 0)).
    `ropeWalk`: 1 m of plank walk between two ropes, along +X from the origin (the game lays 9 of them, sagging).
    `zipPost`: the landing post, cable tied at y = 2.6. `zipHandle`: the trolley and bar (origin on the cable).
    `cable`: 1 m of cable along +Z (the game stretches it)."""
    planks, solid, thatch, glow, cloth = MB(), MB(), MB(), MB(), MB()
    H, D = 6.0, 2.4
    # stilts leaning in a little, cross braced
    feet = [(-2.1, -2.1), (2.1, -2.1), (-2.1, 2.1), (2.1, 2.1), (0.0, -2.2), (0.0, 2.2)]
    for (x, z) in feet:
        cylinder(planks, v3(x * 1.12, -1.2, z * 1.12), v3(x, H - 0.1, z), 0.13, 0.1, 7, DARK)
    for (a, b) in ((0, 1), (2, 3), (0, 2), (1, 3)):
        (ax, az), (bx, bz) = feet[a], feet[b]
        cylinder(planks, v3(ax * 1.09, 0.9, az * 1.09), v3(bx * 1.01, 5.2, bz * 1.01), 0.05, 0.045, 5, shade(WARM, 0.7))
        cylinder(planks, v3(bx * 1.09, 0.9, bz * 1.09), v3(ax * 1.01, 5.2, az * 1.01), 0.05, 0.045, 5, shade(WARM, 0.7))
        cylinder(planks, v3(ax * 1.04, 3.1, az * 1.04), v3(bx * 1.04, 3.1, bz * 1.04), 0.055, 0.055, 5, DARK)
    for z in (-2.1, -0.7, 0.7, 2.1):
        box(planks, v3(0, H - 0.13, z), (D + 0.1, 0.08, 0.07), DARK)
    _deck(planks, 0, 0, D, D, H, 3)
    # railings: gaps for the ladder (+Z, middle) and the rope walk (+X, middle)
    _rail(planks, solid, (-D + 0.08, D - 0.08), (-0.55, D - 0.08), H)
    _rail(planks, solid, (0.55, D - 0.08), (D - 0.08, D - 0.08), H)
    _rail(planks, solid, (D - 0.08, D - 0.08), (D - 0.08, 0.6), H)
    _rail(planks, solid, (D - 0.08, -0.6), (D - 0.08, -0.1), H, posts=2)
    _rail(planks, solid, (-D + 0.08, D - 0.08), (-D + 0.08, -0.1), H, posts=4)
    # ladder
    for sx in (-1, 1):
        cylinder(planks, v3(sx * 0.3, -0.3, 2.98), v3(sx * 0.3, H + 1.05, 2.42), 0.04, 0.035, 6, DARK)
    for k in range(17):
        t = (k + 1) / 18.5
        cylinder(planks, v3(-0.3, t * (H + 0.6), 2.98 - 0.56 * t * (H + 0.6) / (H + 1.35)), v3(0.3, t * (H + 0.6), 2.98 - 0.56 * t * (H + 0.6) / (H + 1.35)), 0.022, 0.022, 5, shade(WARM, 0.85))
    # the hut on the back half: board walls with a window, thatched roof with deep eaves
    wall_h = 1.95
    from skit import boards
    boards(planks, (-2.2, -2.25), (2.2, -2.25), H, H + wall_h, 16, shade(WARM, 0.92), seed=2, skip=lambda i: False)
    boards(planks, (-2.25, -2.25), (-2.25, -0.2), H, H + wall_h, 8, shade(WARM, 0.88), seed=3, skip=lambda i: i in (3, 4))
    boards(planks, (2.25, -2.25), (2.25, -0.2), H, H + wall_h, 8, shade(WARM, 0.88), seed=4, skip=lambda i: i in (3, 4))
    for sx in (-1, 1):
        box(planks, v3(sx * 2.25, H + 0.45, -1.1), (0.03, 0.45, 0.27), shade(WARM, 0.85))            # under the side windows
        box(planks, v3(sx * 2.25, H + 1.78, -1.1), (0.03, 0.17, 0.27), shade(WARM, 0.85))
        post(planks, sx * 2.2, -0.2, H, H + wall_h + 0.1, 0.06, DARK, 6)
    box(planks, v3(0, H + wall_h + 0.04, -0.2), (2.3, 0.06, 0.06), DARK)
    ridge = H + wall_h + 1.25
    for sz in (-1, 1):
        ang = math.atan2(1.25, 1.45)
        down, nrm = v3(0, -math.sin(ang), sz * math.cos(ang)), v3(0, math.cos(ang), sz * math.sin(ang))
        bundles(thatch, random.Random(50 + sz), v3(0, ridge - 0.02, -1.22), v3(1, 0, 0), down, nrm, 2.02, 6, lambda s: 2.78, thick=0.1)
        box(thatch, v3(0, H + wall_h + 0.47, -1.22 + sz * 0.8), (2.65, 0.035, 1.0), shade(WHITE, 0.55), M=rot_x(sz * ang))
    tube(thatch, [v3(-2.86 + 5.72 * k / 14, ridge + 0.07 + 0.014 * (k % 2), -1.22) for k in range(15)], [0.12 + 0.012 * (k % 2) for k in range(15)], 11, [shade(WHITE, 0.82 + 0.06 * (k % 2)) for k in range(15)], [(0, 0)] * 15)
    for k in range(6):
        bind(solid, v3(-2.4 + 0.96 * k, ridge + 0.075, -1.22), (1, 0, 0), 0.128, 3, 0.012)
    for sx in (-1, 1):                                                        # gable ends
        n = v3(sx, 0, 0)
        ids = [planks.add(v3(sx * 2.25, H + wall_h, -2.25), n, shade(WARM, 0.8)), planks.add(v3(sx * 2.25, H + wall_h, -0.2), n, shade(WARM, 0.8)), planks.add(v3(sx * 2.25, ridge - 0.1, -1.22), n, shade(WARM, 0.9))]
        planks.tri(ids[0], ids[2], ids[1]) if sx > 0 else planks.tri(ids[0], ids[1], ids[2])
    # inside: a bench along the back wall (seat at H + 0.45), a rug, a lantern under the ridge
    box(planks, v3(0, H + 0.42, -1.9), (1.2, 0.03, 0.24), WARM, top_col=WHITE)
    for sx in (-1, 1):
        box(planks, v3(sx * 1.0, H + 0.2, -1.9), (0.04, 0.2, 0.2), DARK)
    sheet(cloth, lambda u, v: v3(-0.9 + 1.8 * u, H + 0.012, -1.45 + 1.1 * v), 6, 4, lambda u, v: hexc('#b5483b') if (int(u * 6) + int(v * 4)) % 2 == 0 else hexc('#e8d9b0'), flat=True)
    cylinder(solid, v3(0, ridge - 0.1, -0.9), v3(0, ridge - 0.55, -0.9), 0.006, 0.006, 3, IRON)
    lathe(solid, [(0.11, 0.1), (0.03, 0.17)], 6, IRON, at=(0, ridge - 0.72, -0.9), cap=True)
    lathe(glow, [(0.05, -0.12), (0.085, -0.05), (0.085, 0.06), (0.05, 0.12)], 6, hexc('#ffe2a0'), at=(0, ridge - 0.72, -0.9), cap=True)
    # things on the deck: a crate, a coil of rope, a flag on a pole at the corner
    box(planks, v3(-1.7, H + 0.22, 1.5), (0.26, 0.22, 0.26), shade(WARM, 0.9), M=rot_y(0.3))
    torus(solid, (1.6, H + 0.05, 1.6), 0.2, 0.045, ROPE, 10, 5)
    torus(solid, (1.6, H + 0.12, 1.6), 0.17, 0.04, shade(ROPE, 0.9), 10, 5)
    post(planks, -D + 0.08, D - 0.08, H + 1.0, H + 3.3, 0.03, DARK, 5)
    flag = MB()
    sheet(flag, lambda u, v: v3(-D + 0.1 + 0.85 * u, H + 3.25 - 0.5 * v - 0.12 * u * (1 - 2 * abs(v - 0.5)), D - 0.08 + 0.04 * math.sin(u * 5)), 5, 2, RED, wind=lambda u, v: (0.5 * u, u * 3.0))
    out(emit, 'treeHouse', tri_planks=planks, solid=solid, tri_thatch=thatch, glow=glow, cloth=cloth, canvas=flag)

    # ---- the look-out at the far end of the rope walk
    planks, solid = MB(), MB()
    d = 1.6
    for (x, z) in ((-1.4, -1.4), (1.4, -1.4), (-1.4, 1.4), (1.4, 1.4)):
        cylinder(planks, v3(x * 1.18, -1.2, z * 1.18), v3(x, H - 0.1, z), 0.12, 0.095, 7, DARK)
    for (ax, az, bx, bz) in ((-1.4, -1.4, 1.4, -1.4), (-1.4, 1.4, 1.4, 1.4), (-1.4, -1.4, -1.4, 1.4), (1.4, -1.4, 1.4, 1.4)):
        cylinder(planks, v3(ax * 1.14, 1.0, az * 1.14), v3(bx * 1.02, 5.2, bz * 1.02), 0.045, 0.04, 5, shade(WARM, 0.7))
        cylinder(planks, v3(bx * 1.14, 1.0, bz * 1.14), v3(ax * 1.02, 5.2, az * 1.02), 0.045, 0.04, 5, shade(WARM, 0.7))
    for z in (-1.4, 0, 1.4):
        box(planks, v3(0, H - 0.13, z), (d + 0.1, 0.08, 0.06), DARK)
    _deck(planks, 0, 0, d, d, H, 7)
    _rail(planks, solid, (-d + 0.08, -d + 0.08), (d - 0.08, -d + 0.08), H)
    _rail(planks, solid, (-d + 0.08, d - 0.08), (d - 0.08, d - 0.08), H)
    _rail(planks, solid, (-d + 0.08, -d + 0.08), (-d + 0.08, -0.6), H, posts=2)
    _rail(planks, solid, (-d + 0.08, 0.6), (-d + 0.08, d - 0.08), H, posts=2)
    _rail(planks, solid, (d - 0.08, -d + 0.08), (d - 0.08, -0.55), H, posts=2)
    _rail(planks, solid, (d - 0.08, 0.55), (d - 0.08, d - 0.08), H, posts=2)
    # the zip line's mast, braced back to the deck
    cylinder(planks, v3(1.45, H - 0.2, 0.55), v3(1.45, H + 2.6, 0.0), 0.06, 0.05, 6, DARK)
    cylinder(planks, v3(1.45, H - 0.2, -0.55), v3(1.45, H + 2.6, 0.0), 0.06, 0.05, 6, DARK)
    cylinder(planks, v3(1.45, H + 1.5, 0.26), v3(1.45, H + 1.5, -0.26), 0.035, 0.035, 5, shade(WARM, 0.8))
    lashing(solid, v3(1.45, H + 2.5, 0), 0.08, ROPE, 0.14)
    torus(solid, (1.45, H + 2.4, 0), 0.07, 0.014, IRON, 8, 4, M=rot_x(math.pi / 2))
    cylinder(planks, v3(-0.2, H + 2.2, -1.2), v3(1.4, H + 2.45, -0.05), 0.012, 0.012, 3, ROPE)
    out(emit, 'treeDeck', tri_planks=planks, solid=solid)

    # ---- one metre of rope walk along +X: three boards between two foot ropes, hand ropes with droppers
    planks, solid = MB(), MB()
    for i in range(4):
        box(planks, v3(0.125 + i * 0.25, -0.022, 0), (0.105, 0.022, 0.46), shade(WARM, 0.82 + 0.06 * (i % 3)), top_col=shade(WHITE, 0.86 + 0.05 * (i % 2)))
    for sz in (-1, 1):
        cylinder(solid, v3(0, -0.05, sz * 0.4), v3(1, -0.05, sz * 0.4), 0.02, 0.02, 5, ROPE, cap=False)
        cylinder(solid, v3(0, 0.95, sz * 0.52), v3(1, 0.95, sz * 0.52), 0.018, 0.018, 5, shade(ROPE, 0.95), cap=False)
        for x in (0.25, 0.75):
            cylinder(solid, v3(x, -0.04, sz * 0.42), v3(x, 0.95, sz * 0.52), 0.008, 0.008, 3, ROPE, cap=False)
        cylinder(solid, v3(0.25, 0.5, sz * 0.47), v3(0.75, 0.5, sz * 0.47), 0.007, 0.007, 3, ROPE, cap=False)
    out(emit, 'ropeWalk', tri_planks=planks, solid=solid)

    # ---- zip line: landing post, trolley, and a metre of cable
    planks, solid = MB(), MB()
    post(planks, 0, 0, -0.8, 2.8, 0.1, DARK, 7, 0.08)
    cylinder(planks, v3(0, 1.9, 0), v3(0, -0.2, -1.5), 0.05, 0.045, 5, shade(WARM, 0.7))
    lashing(solid, v3(0, 2.6, 0), 0.1, ROPE, 0.16)
    torus(solid, (0, 2.6, 0.12), 0.07, 0.014, IRON, 8, 4, M=rot_x(math.pi / 2))
    box(planks, v3(0, 0.03, 1.6), (0.9, 0.03, 0.9), shade(WARM, 0.85), top_col=WHITE)             # landing mat of boards
    out(emit, 'zipPost', tri_planks=planks, solid=solid)
    solid, planks = MB(), MB()
    for sz in (-1, 1):
        lathe(solid, [(0.05, -0.014), (0.06, 0.0), (0.05, 0.014)], 8, IRON, at=(0, 0.045, sz * 0.09), M=rot_z(math.pi / 2))
    box(solid, v3(0, -0.03, 0), (0.012, 0.07, 0.14), IRON)
    cylinder(solid, v3(0, -0.1, 0), v3(0, -0.42, 0), 0.009, 0.009, 4, ROPE)
    cylinder(planks, v3(-0.3, -0.44, 0), v3(0.3, -0.44, 0), 0.022, 0.022, 6, WARM)
    out(emit, 'zipHandle', solid=solid, tri_planks=planks)
    solid = MB()
    cylinder(solid, v3(0, 0, 0), v3(0, 0, 1), 0.014, 0.014, 5, hexc('#4a4744'), cap=False)
    out(emit, 'cable', solid=solid)


# ------------------------------------------------------------------ shipwreck
def shipwreck(emit):
    """The wreck of a wooden trader on the north cove: 16 m of hull lying on its port side, ribs showing, the
    stump of a mast. Bow to +Z, keel at y = 0, already heeled 20° (so place it level)."""
    planks, solid, rk = MB(), MB(), MB()
    L, B, D = 16.0, 2.5, 3.0
    rng = random.Random(11)

    def half(u):                       # half beam along the length, 0 stern .. 1 bow
        t = 2 * u - 1
        return B * max(0.0, 1 - abs(t) ** (2.6 if t > 0 else 3.6)) ** 0.6

    def P(u, v, side):                 # v: 0 keel .. 1 gunwale
        t = 2 * u - 1
        top = D + 0.9 * abs(t) ** 2.4 + (0.5 if t < -0.55 else 0)          # sheer, and a raised quarter deck aft
        return v3(side * half(u) * math.sin(v * math.pi / 2) ** 0.75, top * (1 - math.cos(v * math.pi / 2)) ** 0.9 + 0.25 * max(0, t) ** 3, t * L / 2)

    # sun-bleached strakes, green with weed low down
    GREY = (0.95, 0.96, 0.97)
    TONES = [(1.0, 1.0, 1.0), (0.92, 0.9, 0.86), (0.96, 0.97, 1.0), (0.84, 0.82, 0.78), (1.0, 0.97, 0.92)]
    weather = lambda u, v: mix(hexc('#8fa36c'), TONES[rng.randrange(5)], min(1.0, max(0.0, v * 2.6 - 0.15)))
    # planking: strakes broken into runs, with whole runs missing where the sea has been at it
    NS = 15
    for side in (-1, 1):
        for s in range(NS):
            v0, v1 = s / NS, (s + 1) / NS - 0.004
            u = 0.02
            while u < 0.98:
                run = rng.uniform(0.16, 0.36)
                u1 = min(0.98, u + run)
                gone = (side > 0 and s >= 6 and 0.28 < u < 0.7 and rng.random() < 0.7) or (s >= 10 and rng.random() < 0.3) or (side < 0 and s >= 12 and rng.random() < 0.5)
                if not gone:
                    c = shade(weather(0, (v0 + v1) / 2), rng.uniform(0.85, 1.1))
                    n = max(2, int((u1 - u) * 28))
                    for flip, off in ((side < 0, 0.0), (side > 0, 0.05)):
                        sheet(planks, lambda a, b, u=u, u1=u1, off=off: P(u + (u1 - u) * a, v0 + (v1 - v0) * b, side) * np.array([1 - off / max(0.4, half(u + (u1 - u) * a)), 1, 1]) + UP * off * 0.6, n, 1, (lambda a, b, c=c, k=(1.0 if off == 0 else 0.55): shade(c, k * (0.94 + 0.12 * ((math.sin(a * 37 + b * 5) + 1) / 2)))), flip=flip)
                u = u1 + 0.004
    # ribs: every 70 cm, inside the planking, standing proud where it has gone
    k = 0
    for u in np.arange(0.06, 0.96, 0.044):
        for side in (-1, 1):
            top = 1.0 if (k + (side > 0)) % 3 else 0.78
            pts = [P(u, v, side) * np.array([0.955, 1, 1]) + UP * 0.03 for v in np.linspace(0.0, top, 8)]
            tube(planks, pts, [0.085] * 5 + [0.075, 0.065, 0.05], 5, [shade(WARM, 0.85 + 0.12 * (i % 2)) for i in range(8)], [(0, 0)] * 8)
        k += 1
    # keel, stem and stern posts
    tube(planks, [v3(0, 0.02 + 0.25 * max(0, 2 * u - 1) ** 3, (2 * u - 1) * L / 2) for u in np.linspace(0.0, 1.0, 12)], [0.14] * 12, 5, [DARK] * 12, [(0, 0)] * 12)
    cylinder(planks, v3(0, 0.2, L / 2 - 0.15), v3(0, D + 1.9, L / 2 + 0.7), 0.13, 0.09, 6, DARK)
    cylinder(planks, v3(0, 0.0, -L / 2 + 0.1), v3(0, D + 1.5, -L / 2 - 0.25), 0.14, 0.1, 6, DARK)
    cylinder(planks, v3(0, D + 1.3, L / 2 + 0.4), v3(0.2, D + 2.6, L / 2 + 3.6), 0.11, 0.05, 6, shade(WARM, 0.75))        # bowsprit
    # deck beams, and what is left of the decks: the quarter deck aft and a patch by the bow
    for u in np.arange(0.1, 0.95, 0.088):
        t = 2 * u - 1
        y = D + 0.9 * abs(t) ** 2.4 + (0.5 if t < -0.55 else 0) - 0.3
        w = half(u) * 0.93
        cylinder(planks, v3(-w, y, t * L / 2), v3(w, y, t * L / 2), 0.07, 0.07, 5, shade(DARK, 1.1))
    for (u0, u1, keep) in ((0.03, 0.24, 0.95), (0.8, 0.95, 0.8)):
        n = 9
        for i in range(n):
            if rng.random() > keep:
                continue
            for j in range(6):
                u = u0 + (u1 - u0) * (j + 0.5) / 6
                t = 2 * u - 1
                w = half(u) * 0.9
                x = -w + (i + 0.5) * 2 * w / n
                y = D + 0.9 * abs(t) ** 2.4 + (0.5 if t < -0.55 else 0) - 0.2
                box(planks, v3(x, y, t * L / 2), (w / n - 0.01, 0.025, (u1 - u0) * L / 12 + 0.01), shade(TONES[rng.randrange(5)], rng.uniform(0.85, 1.0)))
    # the stump of the main mast, and the rest of it lying over the side
    cylinder(planks, v3(0, 0.3, 0.6), v3(0.1, D + 2.6, 0.5), 0.2, 0.17, 7, shade(WARM, 0.72))
    for a in range(6):
        ang = a * math.tau / 6
        cylinder(planks, v3(0.1 + math.cos(ang) * 0.1, D + 2.55, 0.5 + math.sin(ang) * 0.1), v3(0.1 + math.cos(ang) * 0.16, D + 2.95 + 0.2 * (a % 2), 0.5 + math.sin(ang) * 0.16), 0.05, 0.01, 4, shade(WOOD_PALE, 0.9))
    cylinder(planks, v3(1.6, D - 0.3, 1.0), v3(7.5, 0.6, 3.4), 0.16, 0.11, 7, shade(WARM, 0.72))
    cylinder(planks, v3(4.2, 1.9, 0.4), v3(5.0, 1.3, 4.0), 0.07, 0.05, 6, shade(WARM, 0.68))              # a yard still lashed to it
    rope(solid, v3(0.1, D + 2.3, 0.5), v3(4.4, 1.9, 2.0), 1.2, 0.02, 8, 4, wind=0.15)
    rope(solid, v3(0, D + 1.7, L / 2 + 0.6), v3(0.1, D + 2.2, 0.5), 0.9, 0.018, 8, 4, wind=0.1)
    # rudder hanging off the stern post, a hatch coaming, barrels spilled in the hold
    box(planks, v3(0, 1.3, -L / 2 - 0.45), (0.05, 1.2, 0.4), shade(GREY, 0.8))
    for i, (x, z, r) in enumerate(((0.6, -1.6, 0.34), (-0.5, -2.6, 0.32), (0.2, 2.6, 0.3))):
        M = rot_z(1.2 + 0.3 * i) @ rot_y(0.5 * i)
        b = MB()
        lathe(b, [(r * 0.8, -0.42), (r, -0.2), (r, 0.2), (r * 0.8, 0.42), (0.0, 0.42)], 9, shade(WARM, 0.7), cols=[shade(WARM, 0.6), shade(WARM, 0.75), shade(WARM, 0.75), shade(WARM, 0.6), shade(WARM, 0.5)])
        planks.merge(b, M=M, t=v3(x, 0.55 + r * 0.6, z))
    # heel the whole wreck over to port and trim it down by the stern, then the rocks and the sand it lies in
    M = rot_z(0.34) @ rot_x(0.05)
    out(emit, 'shipwreck', tri_planks=turned(planks, M), solid=turned(solid, M))

# ------------------------------------------------------------------ the river: covered bridge, water mill
def river_bridge(emit):
    """`riverBridge`: covered footbridge, 25.2 m along +X from the origin (the deck's top at the near end), rising 1 m to the far
    end with an arch of 0.8 m on top of that (`deck` below; Landmarks.ts lays the walkway with the same numbers).
    2.5 m wide; the middle 7 m stand under a shingle roof with a bench on each side (seat 0.45 above the deck)."""
    planks, solid, thatch, glow, rk = MB(), MB(), MB(), MB(), MB()
    L, W = 25.2, 1.25
    deck = lambda x: x / L + 0.8 * 4 * (x / L) * (1 - x / L)
    slope = lambda x: math.atan((deck(x + 0.05) - deck(x - 0.05)) / 0.1)
    n = 104
    for i in range(n):
        x = (i + 0.5) * L / n
        box(planks, v3(x, deck(x) - 0.03, 0), (L / n / 2 - 0.008, 0.03, W + 0.03 * (i % 3 == 0)), shade(WARM, 0.8 + 0.08 * ((i * 7) % 3)), M=rot_z(slope(x)), top_col=shade(WHITE, 0.86 + 0.05 * ((i * 5) % 4)))
    m = 24
    xs = [L * k / m for k in range(m + 1)]
    for sz in (-1, 1):
        for dy, half_h, half_w, z in ((-0.2, 0.14, 0.07, 1.0),):                                     # bearers under the boards
            for k in range(m):
                a, b = xs[k], xs[k + 1]
                c = (a + b) / 2
                box(planks, v3(c, deck(c) + dy, sz * z), ((b - a) / 2 + 0.02, half_h, half_w), DARK, M=rot_z(slope(c)))
        # the great arch below: a timber bow from bank to bank, tied to the bearers by posts
        bow = lambda x: deck(x) - 0.35 - 3.0 * (2 * x / L - 1) ** 2 * (0.55 + 0.45 * abs(2 * x / L - 1))
        tube(planks, [v3(x, bow(x), sz * 1.0) for x in xs[1:-1]], [0.13] * (m - 1), 6, [shade(DARK, 1.1)] * (m - 1), [(0, 0)] * (m - 1))
        for k in range(3, m - 2, 2):
            if deck(xs[k]) - bow(xs[k]) > 0.7:
                cylinder(planks, v3(xs[k], bow(xs[k]), sz * 1.0), v3(xs[k], deck(xs[k]) - 0.2, sz * 1.0), 0.06, 0.06, 5, DARK)
        # railing: posts, two rails and crossed laths
        step = L / 14
        for k in range(15):
            x = k * step
            if 9.0 < x < 16.2:
                continue
            box(planks, v3(x, deck(x) + 0.5, sz * 1.18), (0.05, 0.56, 0.05), DARK, top_col=shade(WARM, 0.9))
        for k in range(14):
            a, b = k * step, (k + 1) * step
            c = (a + b) / 2
            if 8.9 < c < 16.3:
                continue
            ln = math.hypot(b - a, deck(b) - deck(a))
            ang = math.atan2(deck(b) - deck(a), b - a)
            box(planks, v3(c, (deck(a) + deck(b)) / 2 + 1.0, sz * 1.18), (ln / 2 + 0.03, 0.035, 0.06), WARM, M=rot_z(ang), top_col=WHITE)
            box(planks, v3(c, (deck(a) + deck(b)) / 2 + 0.2, sz * 1.18), (ln / 2, 0.03, 0.03), shade(WARM, 0.8), M=rot_z(ang))
            cylinder(planks, v3(a + 0.05, deck(a) + 0.22, sz * 1.18), v3(b - 0.05, deck(b) + 0.97, sz * 1.18), 0.02, 0.02, 4, shade(WARM, 0.85))
            cylinder(planks, v3(a + 0.05, deck(a) + 0.97, sz * 1.18), v3(b - 0.05, deck(b) + 0.22, sz * 1.18), 0.02, 0.02, 4, shade(WARM, 0.85))
    # abutments of field stone on the banks
    for x in (0.35, L - 0.35):
        box(rk, v3(x, deck(x) - 1.6, 0), (0.75, 1.52, 1.45), shade(STONE, 0.95), top_col=shade(STONE, 1.1))
        for sz in (-1, 1):
            box(rk, v3(x, deck(x) - 0.6, sz * 1.5), (0.42, 1.25, 0.32), STONE)
            box(rk, v3(x, deck(x) + 0.7, sz * 1.5), (0.48, 0.07, 0.38), shade(STONE, 1.12))
            # a stone lantern house on each pier
            for (ox, oz) in ((-0.2, -0.16), (0.2, -0.16), (-0.2, 0.16), (0.2, 0.16)):
                box(rk, v3(x + ox, deck(x) + 0.95, sz * 1.5 + oz), (0.045, 0.2, 0.045), STONE)
            box(glow, v3(x, deck(x) + 0.93, sz * 1.5), (0.12, 0.13, 0.09), hexc('#ffdf9a'))
            lathe(rk, [(0.42, 1.14), (0.36, 1.2), (0.1, 1.4), (0.0, 1.5)], 4, shade(STONE, 1.05), at=(x, deck(x), sz * 1.5))
    # the roofed middle: four pairs of posts, tie beams, a shingle roof with curved-up ends
    mid = L / 2
    base = deck(mid)
    posts = [mid - 3.45, mid - 1.15, mid + 1.15, mid + 3.45]
    for x in posts:
        for sz in (-1, 1):
            box(planks, v3(x, (deck(x) + base + 2.55) / 2, sz * 1.18), (0.075, (base + 2.55 - deck(x)) / 2 + 0.1, 0.075), DARK)
            cylinder(planks, v3(x, base + 2.0, sz * 1.15), v3(x, base + 2.5, sz * 0.62), 0.035, 0.035, 5, shade(WARM, 0.8))
        box(planks, v3(x, base + 2.5, 0), (0.06, 0.07, 1.35), DARK)
        cylinder(planks, v3(x, base + 2.5, 0), v3(x, base + 3.38, 0), 0.05, 0.05, 5, DARK)
    for sz in (-1, 1):
        box(planks, v3(mid, base + 2.6, sz * 1.2), (3.95, 0.07, 0.06), DARK)
        for k in range(3):                                                    # a carved valance between the posts
            c = (posts[k] + posts[k + 1]) / 2
            for j in range(9):
                x = c - 1.0 + j * 0.25
                box(planks, v3(x, base + 2.33 + 0.09 * math.sin(j / 8 * math.pi), sz * 1.2), (0.028, 0.1, 0.015), shade(WARM, 0.95))
        # the bench along the side, with a sloping back rail
        box(planks, v3(mid, base + 0.44, sz * 0.92), (3.3, 0.03, 0.22), WARM, top_col=WHITE)
        for x in (mid - 3.0, mid - 1.0, mid + 1.0, mid + 3.0):
            box(planks, v3(x, base + 0.2, sz * 0.92), (0.04, 0.22, 0.18), DARK)
        for y in (0.72, 0.98):
            box(planks, v3(mid, base + y, sz * 1.2), (3.45, 0.05, 0.025), WARM, M=rot_x(sz * 0.1))
    # roof: courses of shingles, swept up a little towards both gable ends
    seg = 12
    R0, RL = 1.95, 4.35
    for sz in (-1, 1):
        for i in range(seg):
            x = mid - RL + (i + 0.5) * 2 * RL / seg
            lift = 0.32 * abs((x - mid) / RL) ** 3
            for k in range(6):
                d = (k + 0.5) / 6
                y = base + 3.5 - 1.05 * d ** 0.85 + lift
                ang = math.atan2(1.05, R0) * (1.15 - 0.35 * d)
                tone = 0.86 + 0.07 * ((i + k) % 2) + 0.04 * ((i * 3 + k * 5) % 3)
                box(planks, v3(x, y, sz * R0 * d), (RL / seg + 0.03, 0.024, R0 / 12 + 0.05), shade(hexc('#c98f6c'), tone), M=rot_z(math.atan(0.96 * abs((x - mid) / RL) ** 2 / RL * (1 if x > mid else -1))) @ rot_x(sz * ang), top_col=shade(hexc('#e0a27c'), tone))
    tube(planks, [v3(mid - RL - 0.12 + k * (2 * RL + 0.24) / 12, base + 3.58 + 0.34 * abs(k / 6 - 1) ** 3, 0) for k in range(13)], [0.075] * 13, 6, [DARK] * 13, [(0, 0)] * 13)
    for x in (mid - 2.3, mid + 2.3):                                          # two paper lanterns under the ridge
        cylinder(solid, v3(x, base + 3.4, 0), v3(x, base + 2.78, 0), 0.006, 0.006, 3, IRON)
        lathe(glow, [(0.07, -0.2), (0.15, -0.12), (0.17, 0.0), (0.15, 0.12), (0.07, 0.2)], 10, hexc('#ffc98a'), at=(x, base + 2.6, 0), cap=True)
        for y in (-0.21, 0.21):
            lathe(solid, [(0.075, y - 0.02), (0.075, y + 0.02)], 8, RED, at=(x, base + 2.6, 0), cap=True)
    out(emit, 'riverBridge', tri_planks=planks, solid=solid, glow=glow, rock=rk)


def water_mill(emit):
    """`waterMill`: a mill house 3.8 x 3.4 m on a tall stone footing, floor at y = 0, river on the +Z side, door and
    porch on the -Z side. `waterWheel`: R 2.1, 1.1 wide, turning about Z, origin on the axle, which sits at
    (0, -1.35, 2.75) in the mill's space. The sluice lever stands on the porch at (1.75, 0, -2.5)."""
    planks, solid, thatch, glow, rk, plaster = MB(), MB(), MB(), MB(), MB(), MB()
    X, Z, H = 1.9, 1.7, 2.35
    # footing in courses of stone
    rng = random.Random(5)
    for j in range(10):
        y0 = -5.0 + j * 0.5
        for sz in (-1, 1):
            for k in range(5):
                off = 0.18 * (j % 2)
                box(rk, v3(-X + (k + 0.5) * 2 * X / 5 + off - 0.09, y0 + 0.25, sz * Z), (X / 5 - 0.012, 0.24, 0.2 + rng.uniform(0, 0.03)), shade(STONE, rng.uniform(0.85, 1.15)))
        for sx in (-1, 1):
            for k in range(5):
                box(rk, v3(sx * X, y0 + 0.25, -Z + (k + 0.5) * 2 * Z / 5), (0.2 + rng.uniform(0, 0.03), 0.24, Z / 5 - 0.012), shade(STONE, rng.uniform(0.85, 1.15)))
    box(planks, v3(0, -0.04, 0), (X + 0.1, 0.05, Z + 0.1), DARK)
    # plastered walls between dark timbers
    for sz in (-1, 1):
        box(plaster, v3(0, H / 2, sz * Z), (X, H / 2, 0.07), shade(PAINT_WHITE, 0.96))
    for sx in (-1, 1):
        box(plaster, v3(sx * X, H / 2, 0), (0.07, H / 2, Z), shade(PAINT_WHITE, 0.93))
        for sz in (-1, 1):
            box(planks, v3(sx * X, H / 2, sz * Z), (0.11, H / 2, 0.11), DARK)
        box(planks, v3(sx * (X + 0.04), H * 0.5, 0), (0.05, 0.05, Z), DARK)
        cylinder(planks, v3(sx * (X + 0.07), 0.08, -Z + 0.1), v3(sx * (X + 0.07), H * 0.5, -0.1), 0.045, 0.045, 5, DARK)
        cylinder(planks, v3(sx * (X + 0.07), 0.08, Z - 0.1), v3(sx * (X + 0.07), H * 0.5, 0.1), 0.045, 0.045, 5, DARK)
        # the gable, boarded
        for k in range(9):
            z = -Z + (k + 0.5) * 2 * Z / 9
            h = 1.5 * (1 - abs(z) / Z) + 0.08
            box(planks, v3(sx * X, H + h / 2, z), (0.045, h / 2, Z / 9 - 0.006), shade(WARM, 0.85 + 0.08 * (k % 2)))
        box(solid, v3(sx * (X + 0.05), H + 0.55, 0), (0.03, 0.24, 0.2), hexc('#2c2a2a'))
    for sz in (-1, 1):
        box(planks, v3(0, H, sz * (Z + 0.02)), (X + 0.12, 0.09, 0.1), DARK)
        box(planks, v3(0, 0.06, sz * (Z + 0.02)), (X + 0.12, 0.07, 0.1), DARK)
    # windows with shutters and flower boxes: two on the river side, one by the door
    for (x, sz) in ((-1.0, 1), (1.0, 1), (1.1, -1)):
        z = sz * (Z + 0.06)
        box(solid, v3(x, 1.35, z), (0.3, 0.36, 0.04), hexc('#2c2a2a'))
        box(planks, v3(x, 1.35, z + sz * 0.03), (0.02, 0.36, 0.02), WARM)
        box(planks, v3(x, 1.35, z + sz * 0.03), (0.3, 0.02, 0.02), WARM)
        for s2 in (-1, 1):
            box(solid, v3(x + s2 * 0.46, 1.35, z + sz * 0.03), (0.14, 0.38, 0.025), hexc('#6f9a7a'))
        box(planks, v3(x, 0.92, z + sz * 0.12), (0.36, 0.08, 0.11), shade(WARM, 0.85))
        for k in range(7):
            sphere(solid, v3(x - 0.3 + k * 0.1, 1.04 + 0.03 * (k % 2), z + sz * 0.13), 0.055, [hexc('#e2574c'), hexc('#f3c14b'), hexc('#5f8f4a')][k % 3], 5)
    for sx in (-1, 1):
        x = sx * (X + 0.06)
        box(solid, v3(x, 1.62, 0.0), (0.04, 0.3, 0.28), hexc('#2c2a2a'))
        box(planks, v3(x + sx * 0.03, 1.62, 0.0), (0.02, 0.3, 0.02), WARM); box(planks, v3(x + sx * 0.03, 1.62, 0.0), (0.02, 0.02, 0.28), WARM)
        for (y, z, hy, hz) in ((1.95, 0, 0.045, 0.36), (1.29, 0, 0.05, 0.4), (1.62, 0.32, 0.36, 0.045), (1.62, -0.32, 0.36, 0.045)):
            box(planks, v3(x + sx * 0.02, y, z), (0.05, hy, hz), DARK)
    # door on the porch side
    for k in range(5):
        box(solid, v3(-0.7 + (k - 2) * 0.17, 0.98, -Z - 0.07), (0.082, 0.98, 0.04), shade(hexc('#6f9a7a'), 0.9 + 0.1 * (k % 2)))
    for (x, y, hx, hy) in ((-1.19, 1.0, 0.06, 1.05), (-0.21, 1.0, 0.06, 1.05), (-0.7, 2.04, 0.55, 0.07)):
        box(planks, v3(x, y, -Z - 0.08), (hx, hy, 0.06), DARK)
    torus(solid, (-0.38, 1.0, -Z - 0.13), 0.055, 0.011, IRON, 8, 3)
    # thatched roof, ridge along X, deep eaves
    ridge = H + 1.62 + 0.2
    ang = math.atan2(1.62, Z)
    for sz in (-1, 1):
        ln = math.hypot(1.62, Z) / 2 + 0.32
        c = v3(0, ridge - math.sin(ang) * ln, sz * math.cos(ang) * ln)
        down, nrm = v3(0, -math.sin(ang), sz * math.cos(ang)), v3(0, math.cos(ang), sz * math.sin(ang))
        bundles(thatch, random.Random(60 + sz), v3(0, ridge - 0.02, 0), v3(1, 0, 0), down, nrm, 2 * ln, 7, lambda s: X + 0.56, thick=0.13)
        box(thatch, c - UP * 0.13, (X + 0.45, 0.05, ln - 0.08), shade(WHITE, 0.55), M=rot_x(sz * ang))
    tube(thatch, [v3(-X - 0.62 + k * (2 * X + 1.24) / 8, ridge + 0.03 + 0.05 * (k % 2), 0) for k in range(9)], [0.17] * 9, 12, [shade(WHITE, 0.82 + 0.06 * (k % 2)) for k in range(9)], [(0, 0)] * 9)
    for k in range(6):
        bind(solid, v3(-X - 0.2 + k * (2 * X + 0.4) / 5, ridge + 0.055, 0), (1, 0, 0), 0.18, 3, 0.014)
    # chimney
    box(rk, v3(1.2, ridge - 0.1, -0.55), (0.24, 0.75, 0.24), shade(STONE, 0.95))
    box(rk, v3(1.2, ridge + 0.68, -0.55), (0.3, 0.06, 0.3), shade(STONE, 1.1))
    # porch: boards on short posts, a step down to the bank
    for k in range(12):
        box(planks, v3(-X - 0.1 + (k + 0.5) * (2 * X + 0.6) / 12, -0.04, -Z - 0.85), ((2 * X + 0.6) / 24 - 0.01, 0.04, 0.8), shade(WARM, 0.85), top_col=shade(WHITE, 0.88 + 0.05 * (k % 3)))
    for x in (-X, 0.2, X + 0.35):
        for z in (-Z - 0.25, -Z - 1.5):
            cylinder(planks, v3(x, -2.2, z), v3(x, -0.06, z), 0.08, 0.08, 6, DARK)
    for k in range(2):
        box(rk, v3(-0.7, -0.22 - 0.24 * k, -Z - 1.9 - 0.34 * k), (0.75, 0.14, 0.24), shade(STONE, 1.05))
    # the sluice lever in its frame, and what the miller left out: sacks, a barrel, a lantern by the door
    for sx in (-1, 1):
        box(planks, v3(1.75 + sx * 0.16, 0.5, -Z - 0.8), (0.04, 0.5, 0.09), DARK)
    cylinder(solid, v3(1.55, 0.88, -Z - 0.8), v3(1.95, 0.88, -Z - 0.8), 0.025, 0.025, 6, IRON)
    cylinder(planks, v3(1.75, 0.62, -Z - 0.72), v3(1.75, 1.55, -Z - 1.05), 0.032, 0.026, 6, WARM)
    for i, (x, y, z) in enumerate(((0.35, 0.27, -Z - 0.35), (0.85, 0.27, -Z - 0.4), (0.6, 0.66, -Z - 0.37))):
        sphere(solid, v3(x, y, z), 0.25, shade(hexc('#cdbb93'), 0.94 + 0.05 * i), 8, squash=(1.0, 1.15, 0.8))
    cylinder(solid, v3(-0.05, 2.0, -Z - 0.05), v3(-0.05, 2.04, -Z - 0.34), 0.016, 0.014, 4, IRON)
    lathe(solid, [(0.1, 1.93), (0.03, 2.0)], 6, IRON, at=(-0.05, 0, -Z - 0.33), cap=True)
    lathe(glow, [(0.045, 1.7), (0.08, 1.76), (0.08, 1.88), (0.045, 1.94)], 6, hexc('#ffe2a0'), at=(-0.05, 0, -Z - 0.33), cap=True)
    # the outer bearing of the axle, on two posts in the river
    for sx in (-1, 1):
        cylinder(planks, v3(sx * 0.95, -4.6, 3.62), v3(sx * 0.1, -1.35, 3.62), 0.1, 0.08, 6, DARK)
    box(planks, v3(0, -1.42, 3.62), (0.26, 0.13, 0.13), DARK)
    box(rk, v3(0, -1.35, Z + 0.2), (0.3, 0.3, 0.12), shade(STONE, 1.1))
    out(emit, 'waterMill', tri_plaster=plaster, tri_planks=planks, solid=solid, tri_thatch=thatch, glow=glow, rock=rk)

    # ---- the wheel
    wood, iron = MB(), MB()
    R, hw, N = 2.1, 0.5, 14
    for sz in (-1, 1):
        for k in range(28):                                                   # felloes: a flat ring of short boards
            a = (k + 0.5) * math.tau / 28
            box(wood, v3(math.cos(a) * (R - 0.2), math.sin(a) * (R - 0.2), sz * hw), (0.13, (R - 0.2) * math.pi / 28 + 0.012, 0.035), shade(WARM, 0.72 + 0.1 * (k % 2)), M=rot_z(a))
        for k in range(7):
            M = rot_z(k * math.tau / 7)
            box(wood, M @ v3(0.95, 0, sz * hw), (0.95, 0.055, 0.04), shade(WARM, 0.62), M=M)
        torus(iron, (0, 0, sz * (hw + 0.045)), 0.22, 0.02, IRON, 12, 4)
    for k in range(N):                                                        # paddles, wet and weedy at the rim
        M = rot_z(k * math.tau / N + 0.1)
        box(wood, M @ v3(R - 0.14, 0, 0), (0.24, 0.025, hw - 0.03), mix(shade(WARM, 0.75), hexc('#6f8a5a'), 0.3), M=M)
        box(wood, M @ v3(R - 0.42, 0.13, 0), (0.025, 0.15, hw - 0.04), shade(WARM, 0.6), M=M)
    cylinder(wood, v3(0, 0, -1.15), v3(0, 0, 1.0), 0.15, 0.15, 10, DARK)
    out(emit, 'waterWheel', tri_planks=wood, solid=iron)


# ------------------------------------------------------------------ gulls
def gull(emit):
    """`gullBody`: 0.45 m gull gliding towards +Z, origin between the wings. `gullWingL`, `gullWingR`: one wing,
    0.6 m, origin on the shoulder, reaching to -X and +X. The game flaps them about Z."""
    body = MB()
    white, grey, black, yellow = hexc('#f6f4ee'), hexc('#aeb6bd'), hexc('#2a2c30'), hexc('#f2b632')
    pts = [v3(0, 0.0, -0.24), v3(0, 0.005, -0.15), v3(0, 0.0, -0.02), v3(0, 0.01, 0.1), v3(0, 0.03, 0.17), v3(0, 0.035, 0.21)]
    tube(body, pts, [0.012, 0.04, 0.062, 0.055, 0.04, 0.03], 7, [white] * 6, [(0, 0)] * 6, squash=[(1.0, 0.85)] * 6)
    cylinder(body, v3(0, 0.03, 0.21), v3(0, 0.018, 0.275), 0.012, 0.004, 5, yellow)
    sheet(body, lambda u, v: v3(-0.05 + 0.1 * u, 0.004, -0.2 - 0.1 * v * (1 - 0.5 * abs(2 * u - 1))), 2, 1, white)                     # tail fan
    sheet(body, lambda u, v: v3(-0.05 + 0.1 * u, 0.002, -0.2 - 0.1 * v * (1 - 0.5 * abs(2 * u - 1))), 2, 1, white, flip=True)
    sphere(body, v3(0.022, 0.045, 0.19), 0.006, black, 4)
    sphere(body, v3(-0.022, 0.045, 0.19), 0.006, black, 4)
    out(emit, 'gullBody', solid=body)
    for name, sx in (('gullWingL', -1), ('gullWingR', 1)):
        w = MB()

        def Pw(u, v, sx=sx):               # u: shoulder → tip, v: trailing → leading edge
            chord = 0.15 * (1 - 0.75 * u ** 1.6)
            sweep = -0.1 * u ** 1.5 + 0.05 * math.sin(u * math.pi)
            return v3(sx * 0.6 * u, 0.02 * math.sin(u * math.pi) + 0.012 * math.sin(v * math.pi), sweep - 0.06 + chord * v)
        col = lambda u, v: black if u > 0.86 else (grey if v < 0.7 else white)
        sheet(w, Pw, 6, 2, col, flip=sx > 0)
        sheet(w, lambda u, v: Pw(u, v) - UP * 0.004, 6, 2, lambda u, v: black if u > 0.86 else white, flip=sx < 0)
        out(emit, name, solid=w)


def build_sights(emit):
    windmill(emit)
    tree_house(emit)
    shipwreck(emit)
    river_bridge(emit)
    water_mill(emit)
    gull(emit)
