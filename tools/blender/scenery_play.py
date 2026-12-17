"""Things to play with and the pieces that make the villages busier: rowing boat, swings, the bronze bell, drums,
fishing tackle, cairn stones, the hot-air balloon, fireworks, market furniture, lamps and festoons.

Exported as public/models/play.glb (see build_scenery.py). Part kinds are those of scenery_beach.py, plus a `-cut`
suffix (solid-cut, paint-cut) for walls and roofs that open a see-through hole when the player is behind them.
Parts that move in the game are separate models with the origin on their pivot (oar, swingSeat, bellBody, bellLog,
cabanaDoor, balloon…); src/game/play/ animates them.
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rock, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, SAND, awning, cabana, crate_of, fish, hull_sheet, out
from skit import (BLUE, DARK, FLAME, IRON, PAINT_WHITE, RED, ROPE, STONE, TEAL, WARM, WHITE, WOOD, WOOD_DARK, WOOD_OLD, WOOD_PALE, YELLOW, cone,
                  lashing, lathe, no_veins, post, rope, sheet, shingle_roof, sphere, torus)

BRONZE = hexc('#a07c46')
BRONZE_D = hexc('#6e5634')
VERDIGRIS = hexc('#5f8f7c')
CREAM = hexc('#f1e6cc')
TILE = hexc('#4a5560')
BULBS = [hexc('#ffd27a'), hexc('#ff8f6b'), hexc('#8fe0c8'), hexc('#ffe9a8'), hexc('#ff7fa8'), hexc('#9fd0ff')]
TURN = rot_y(-math.pi / 2)        # models built along X are turned so that their bow or front is +Z


def turned(mb):
    """A copy of `mb` turned a quarter so that +X becomes +Z."""
    o = MB()
    o.merge(mb, M=TURN)
    return o


# ------------------------------------------------------------------ rowing boat
def rowboat(emit):
    """Clinker dinghy, 3.5 m, bow to +Z, keel at y = 0 (floats with the origin 0.17 m under water).
    Rower's thwart at z = -0.15, y = 0.36; rowlocks at (±0.66, 0.56, 0.2). The hull takes the tint."""
    hull, solid = MB(), MB()
    L = 3.5

    def hc(t, s):
        a = abs(s)
        return shade(PAINT_WHITE, 1.0) if a > 0.8 else (shade(PAINT_WHITE, 0.6) if a > 0.74 else shade(PAINT_WHITE, 0.82 - 0.06 * (int(a * 6) % 2)))
    P = hull_sheet(hull, L, 0.68, 0.52, 0.16, hc, nu=16, nv=10, bow=2.0, stern=3.2, keel_rise=0.12, flare=0.6)
    # gunwale: a rail along each sheer line
    for sgn in (0.0, 1.0):
        pts = [np.array(P(u / 16, sgn)) + v3(0, 0.012, 0) for u in range(17)]
        tube(solid, pts, [0.03] * 17, 5, [WOOD] * 17, [(0, 0)] * 17, cap=False)
    # keel strip, floor boards, three thwarts, transom knee
    box(solid, v3(0, 0.02, 0), (L / 2 - 0.25, 0.03, 0.035), WOOD_DARK)
    for k in range(-2, 3):
        box(solid, v3(-0.1, 0.105, k * 0.14), (1.05 - 0.12 * abs(k), 0.012, 0.062), shade(WOOD_PALE, 0.82 + 0.05 * (k % 2)))
    for x, w in ((-1.15, 0.5), (-0.15, 0.66), (0.95, 0.5)):
        box(solid, v3(x, 0.36, 0), (0.12, 0.02, w), WOOD_PALE, top_col=shade(WOOD_PALE, 1.06))
        for sz in (-1, 1):
            box(solid, v3(x, 0.24, sz * (w - 0.05)), (0.03, 0.1, 0.02), WOOD)
    box(solid, v3(-L / 2 + 0.2, 0.35, 0), (0.025, 0.2, 0.42), WOOD)
    # rowlocks, bow ring, a coil of rope and a bailer
    for sz in (-1, 1):
        box(solid, v3(0.2, 0.53, sz * 0.655), (0.09, 0.025, 0.03), WOOD_DARK)
        for dx in (-0.035, 0.035):
            cylinder(solid, v3(0.2 + dx, 0.54, sz * 0.66), v3(0.2 + dx * 1.5, 0.63, sz * 0.66), 0.012, 0.01, 4, IRON)
    torus(solid, (L / 2 - 0.2, 0.66, 0), 0.05, 0.012, IRON, 8, 4, M=rot_z(math.pi / 2))
    torus(solid, (1.25, 0.13, 0.05), 0.13, 0.03, ROPE, 10, 5)
    torus(solid, (1.25, 0.18, 0.05), 0.1, 0.03, shade(ROPE, 0.9), 10, 5)
    lathe(solid, [(0.07, 0.12), (0.1, 0.27)], 7, hexc('#b0563c'), at=(-0.75, 0, -0.2), cols=[hexc('#8a4330'), hexc('#b0563c')])
    out(emit, 'rowboat', cloth=turned(hull), solid=turned(solid))
    # one oar: origin at the rowlock, blade towards +X
    oar = MB()
    cylinder(oar, v3(-0.72, 0, 0), v3(1.25, 0, 0), 0.022, 0.02, 6, WOOD_PALE)
    cylinder(oar, v3(-0.78, 0, 0), v3(-0.55, 0, 0), 0.027, 0.027, 6, WOOD_DARK)
    lashing(oar, v3(0, 0, 0), 0.03, hexc('#3a3a3a'), 0.1)
    oar.v[-14:] = [(p[1], p[0], p[2]) for p in oar.v[-14:]]          # the collar lies along the shaft
    pts = [v3(1.2, 0, 0), v3(1.4, 0, 0), v3(1.75, 0, 0), v3(1.95, 0, 0)]
    tube(oar, pts, [0.02, 0.085, 0.1, 0.07], 6, [WOOD_PALE, PAINT_WHITE, PAINT_WHITE, RED], [(0, 0)] * 4, squash=[(1, 1), (1, 0.16), (1, 0.14), (1, 0.14)], start_normal=UP)
    emit('oar', 'solid', 0, oar, **HARD)


# ------------------------------------------------------------------ swing
def swing(emit):
    """A-frame swing. Crossbar along X at y = 2.9; the seat model hangs from its origin (the bar) down to a board 2.35 m below."""
    planks, solid = MB(), MB()
    top = 2.9
    for sx in (-1, 1):
        for sz in (-1, 1):
            cylinder(planks, v3(sx * 1.25, -0.5, sz * 1.15), v3(sx * 1.05, top + 0.12, sz * -0.05), 0.07, 0.055, 7, DARK)
        cylinder(planks, v3(sx * 1.19, 0.95, -0.74), v3(sx * 1.19, 0.95, 0.74), 0.04, 0.04, 6, DARK)
        lashing(solid, v3(sx * 1.05, top - 0.02, 0), 0.085, ROPE, 0.2)
    cylinder(planks, v3(-1.35, top, 0), v3(1.35, top, 0), 0.06, 0.06, 8, WARM)
    out(emit, 'swingFrame', tri_planks=planks, solid=solid)
    seat_p, seat_s = MB(), MB()
    drop = 2.35
    box(seat_p, v3(0, -drop, 0), (0.33, 0.02, 0.12), WARM, top_col=WHITE)
    for sx in (-1, 1):
        rope(seat_s, v3(sx * 0.3, 0, 0), v3(sx * 0.3, -drop, 0), 0.0, 0.014, 4, 5)
        torus(seat_s, (sx * 0.3, -0.04, 0), 0.05, 0.016, ROPE, 8, 4, M=rot_z(math.pi / 2))
        sphere(seat_s, v3(sx * 0.3, -drop - 0.035, 0), 0.028, shade(ROPE, 0.85), 5)
    out(emit, 'swingSeat', tri_planks=seat_p, solid=seat_s)


# ------------------------------------------------------------------ bell
def bell(emit):
    """Bell house: four posts on a stone plinth (top at y = 0.5), tiled roof, beam at y = 3.25.
    The bell hangs at x = -0.45 (model `bellBody`, origin on the beam), the striking log at x = 1.25 (`bellLog`,
    origin where its ropes are tied, 1.2 m above the log; it swings about Z)."""
    rk, planks, solid = MB(), MB(), MB()
    lathe(rk, [(2.5, -1.2), (2.42, 0.3), (2.3, 0.5), (0.1, 0.5)], 4, STONE, cols=[shade(STONE, 0.75), STONE, shade(STONE, 1.08), shade(STONE, 1.02)], M=rot_y(math.pi / 4))
    for k in range(2):
        for sz in (-1, 1):
            box(rk, v3(0, 0.5 - 0.17 * (k + 0.5) - 0.0, sz * (1.72 + 0.3 * (k + 1) - 0.13)), (0.75, 0.085, 0.17), shade(STONE, 1.03 - 0.06 * k))
    for sx in (-1, 1):
        for sz in (-1, 1):
            cylinder(planks, v3(sx * 1.35, 0.5, sz * 0.95), v3(sx * 1.28, 3.3, sz * 0.9), 0.1, 0.085, 8, DARK)
            lathe(rk, [(0.19, 0.5), (0.16, 0.68), (0.13, 0.7)], 8, STONE, at=(sx * 1.35, 0, sz * 0.95))
        box(planks, v3(sx * 1.3, 3.3, 0), (0.07, 0.08, 1.2), DARK)
        box(planks, v3(sx * 1.3, 1.5, 0), (0.04, 0.05, 0.93), DARK)
    for sz in (-1, 1):
        box(planks, v3(0, 3.36, sz * 0.92), (1.62, 0.075, 0.07), DARK)
    box(planks, v3(0, 3.33, 0), (1.5, 0.09, 0.09), shade(WARM, 0.8))           # the beam everything hangs from
    # hipped roof of dark tiles with a red ridge
    eave, ridge = 3.45, 4.45
    for sgn in (-1, 1):
        for k in range(6):
            t0, t1 = k / 6, (k + 1) / 6
            y0, y1 = eave + (ridge - eave) * t0 ** 0.85, eave + (ridge - eave) * t1 ** 0.85
            z0, z1 = sgn * (1.75 - 1.75 * t0), sgn * (1.75 - 1.75 * t1)
            x0, x1 = 2.1 - 0.85 * t0, 2.1 - 0.85 * t1
            c = shade(TILE, 0.9 + 0.12 * (k % 2))
            n = norm(v3(0, z0 - z1, y1 - y0) * sgn * -1) * -1 if sgn < 0 else norm(v3(0, abs(z0 - z1), y1 - y0))
            n = norm(v3(0, 1.75, sgn * (ridge - eave)))
            ids = [solid.add(v3(-x0, y0 - 0.03, z0), n, c), solid.add(v3(x0, y0 - 0.03, z0), n, c), solid.add(v3(x1, y1, z1), n, shade(c, 1.1)), solid.add(v3(-x1, y1, z1), n, shade(c, 1.1))]
            solid.quad(*ids) if sgn > 0 else solid.quad(*ids[::-1])
    for sgn in (-1, 1):                                                     # hip ends
        n = norm(v3(sgn * (ridge - eave), 0.85, 0))
        c = shade(TILE, 0.82)
        a, b, d = solid.add(v3(sgn * 2.1, eave - 0.03, -1.75), n, c), solid.add(v3(sgn * 2.1, eave - 0.03, 1.75), n, c), solid.add(v3(sgn * 1.25, ridge, 0), n, shade(c, 1.1))
        solid.tri(a, d, b) if sgn > 0 else solid.tri(a, b, d)
    box(solid, v3(0, ridge + 0.03, 0), (1.32, 0.06, 0.07), RED)
    for sgn in (-1, 1):
        lathe(solid, [(0.09, ridge), (0.11, ridge + 0.12), (0.03, ridge + 0.3)], 6, RED, at=(sgn * 1.3, 0, 0), cap=True)
    box(solid, v3(0, eave - 0.06, 0), (2.02, 0.035, 1.68), shade(WOOD_DARK, 0.8))                 # soffit
    # a prayer plaque and paper streamers on the front beam
    box(solid, v3(0, 3.02, 0.99), (0.42, 0.16, 0.02), hexc('#2a2622'))
    out(emit, 'bellTower', rock=rk, tri_planks=planks, solid=solid)

    body = MB()
    prof = [(0.0, -0.3), (0.16, -0.32), (0.3, -0.42), (0.37, -0.62), (0.4, -0.95), (0.42, -1.2), (0.47, -1.38), (0.54, -1.5), (0.55, -1.56), (0.5, -1.56), (0.44, -1.45), (0.38, -1.2)]
    cols = [BRONZE_D, BRONZE, shade(BRONZE, 1.12), BRONZE, shade(BRONZE, 1.05), BRONZE, mix(BRONZE, VERDIGRIS, 0.25), mix(BRONZE, VERDIGRIS, 0.5), mix(BRONZE, VERDIGRIS, 0.55), BRONZE_D, shade(BRONZE_D, 0.7), shade(BRONZE_D, 0.5)]
    lathe(body, prof, 16, BRONZE, cols=cols)
    for y, r in ((-0.7, 0.385), (-1.05, 0.412), (-1.3, 0.45)):                 # raised bands
        torus(body, (0, y, 0), r, 0.014, shade(BRONZE, 1.2), 16, 4)
    for k in range(4):                                                       # studs and the striking boss (towards +X)
        for j in range(3):
            a = k * math.pi / 2 + math.pi / 4 + (j - 1) * 0.22
            sphere(body, v3(math.cos(a) * 0.4, -0.86, math.sin(a) * 0.4), 0.028, shade(BRONZE, 1.25), 5)
    sphere(body, v3(0.45, -1.22, 0), 0.085, shade(BRONZE, 1.3), 8, squash=(0.4, 1, 1))
    torus(body, (0, -0.2, 0), 0.1, 0.03, BRONZE_D, 8, 5, M=rot_x(math.pi / 2))                  # crown loop
    cylinder(body, v3(0, 0, 0), v3(0, -0.12, 0), 0.02, 0.02, 5, IRON)
    emit('bellBody', 'solid', 0, body)

    log_p, log_s = MB(), MB()
    cylinder(log_p, v3(-0.62, -1.2, 0), v3(0.95, -1.2, 0), 0.105, 0.1, 9, WARM)
    for x in (-0.3, 0.6):
        rope(log_s, v3(x, 0, 0), v3(x, -1.1, 0), 0.0, 0.014, 3, 5)
        lashing(log_s, v3(x, -1.2, 0), 0.11, ROPE, 0.07)
        log_s.v[-14:] = [(x + (p[1] + 1.2), -1.2 + (p[0] - x), p[2]) for p in log_s.v[-14:]]
    rope(log_s, v3(0.9, -1.2, 0), v3(0.98, -2.1, 0), 0.0, 0.016, 3, 5)                         # the pull rope
    sphere(log_s, v3(0.98, -2.12, 0), 0.04, shade(ROPE, 0.8), 5)
    cylinder(log_s, v3(-0.63, -1.2, 0), v3(-0.66, -1.2, 0), 0.1, 0.085, 9, shade(ROPE, 0.9))    # padded striking end
    out(emit, 'bellLog', tri_planks=log_p, solid=log_s)


# ------------------------------------------------------------------ drums
def drums(emit):
    """Three goblet drums on a low rack; heads at about y = 0.95, 0.8 and 1.1."""
    solid, planks = MB(), MB()
    for (x, z, h, r, col) in ((-0.48, 0.02, 0.8, 0.2, hexc('#8a4f33')), (0.0, 0.1, 0.95, 0.24, hexc('#6f4a30')), (0.52, 0.0, 1.1, 0.19, hexc('#9a6238'))):
        prof = [(r * 0.62, 0.0), (r * 0.5, h * 0.18), (r * 0.42, h * 0.42), (r * 0.72, h * 0.66), (r, h * 0.9), (r * 1.02, h)]
        lathe(solid, prof, 12, col, at=(x, 0, z), cols=[shade(col, 0.7), shade(col, 0.85), col, shade(col, 1.08), col, shade(col, 0.9)])
        lathe(solid, [(r * 1.04, h - 0.02), (r * 1.03, h + 0.012), (0.01, h + 0.018)], 12, CREAM, at=(x, 0, z), cols=[hexc('#d8c8a4'), CREAM, hexc('#e9dcc0')])
        torus(solid, (x, h - 0.03, z), r * 1.05, 0.016, ROPE, 12, 4)
        torus(solid, (x, h * 0.46, z), r * 0.47, 0.014, ROPE, 10, 4)
        for k in range(10):                                                  # lacing
            a0, a1 = k * math.tau / 10, (k + 0.5) * math.tau / 10
            cylinder(solid, v3(x + math.cos(a0) * r * 1.04, h - 0.03, z + math.sin(a0) * r * 1.04), v3(x + math.cos(a1) * r * 0.48, h * 0.46, z + math.sin(a1) * r * 0.48), 0.006, 0.006, 3, shade(ROPE, 0.92), cap=False)
        for k, acc in enumerate((RED, YELLOW, TEAL)):                        # painted zigzag foot
            torus(solid, (x, 0.05 + 0.045 * k, z), r * (0.63 - 0.035 * k), 0.011, acc, 10, 4)
    box(planks, v3(0, 0.03, 0.05), (0.95, 0.03, 0.42), shade(WARM, 0.8))
    out(emit, 'drums', solid=solid, tri_planks=planks)


# ------------------------------------------------------------------ fishing
def tackle(emit):
    """Fishing tackle. `fishingRod`: butt at the origin, tip at +Y 2.7 m (bends towards +Z). `bobber`: floats with the origin
    on the water. `fishA/B/C`: about half a metre, nose to +X, hanging point at the origin (the mouth).
    `rodStand`: a rod propped in a forked stick with a creel and a tin of bait; marks a fishing spot."""
    rod = MB()
    n = 12
    pts = [v3(0, 2.7 * i / n, 0.22 * (i / n) ** 2.4) for i in range(n + 1)]
    radii = [0.017 - 0.0125 * (i / n) for i in range(n + 1)]
    cols = [hexc('#c9a45c') if (i % 3) else hexc('#a8823f') for i in range(n + 1)]
    tube(rod, pts, radii, 6, cols, [(0, 0)] * (n + 1))
    cylinder(rod, v3(0, -0.14, 0), v3(0, 0.26, 0), 0.022, 0.021, 7, hexc('#3b2c22'))            # cork grip
    cylinder(rod, v3(0, 0.34, 0.03), v3(0, 0.34, 0.085), 0.045, 0.045, 9, IRON)                 # reel
    cylinder(rod, v3(0, 0.34, 0.085), v3(0.05, 0.34, 0.1), 0.007, 0.007, 4, hexc('#c9c2b0'))
    for i in (4, 7, 10):                                                      # line guides
        torus(rod, pts[i] + v3(0, 0, 0.02), 0.014, 0.003, IRON, 6, 3, M=rot_x(0.0))
    emit('fishingRod', 'solid', 0, rod)

    bob = MB()
    lathe(bob, [(0.0, -0.07), (0.038, -0.035), (0.045, 0.0), (0.038, 0.035), (0.012, 0.07), (0.006, 0.16)], 8, RED, cols=[PAINT_WHITE, PAINT_WHITE, PAINT_WHITE, RED, RED, hexc('#2a2622')], cap=True)
    emit('bobber', 'solid', 0, bob)

    for name, col, belly, length, fat in (('fishA', hexc('#6fa0c0'), hexc('#e8eef0'), 0.5, 1.0), ('fishB', hexc('#e0703f'), hexc('#f6e3b8'), 0.42, 1.25), ('fishC', hexc('#3f6f5a'), hexc('#d9cf8a'), 0.62, 0.8)):
        f = MB()
        fish(f, v3(length / 2, 0, 0), length, col, belly=belly)
        f.v = [(-p[0], p[1] * fat, p[2] * (1.5 if fat > 1 else 1.0)) for p in f.v]              # mouth at the origin, tail to -X
        f.n = [(-q[0], q[1], q[2]) for q in f.n]
        f.f = [tuple(reversed(face)) for face in f.f]
        # fins
        for (x, y, dx, dy) in ((-length * 0.45, 0.07 * fat, -0.12, 0.09), (-length * 0.5, -0.06 * fat, -0.1, -0.07)):
            for face in (1, -1):
                nrm = v3(0, 0, face)
                a, b, c = f.add(v3(x, y, 0), nrm, shade(col, 0.8)), f.add(v3(x + dx, y + dy, 0), nrm, shade(col, 0.65)), f.add(v3(x + dx * 1.6, y, 0), nrm, shade(col, 0.8))
                f.tri(a, b, c) if face > 0 else f.tri(a, c, b)
        emit(name, 'solid', 0, f)

    solid, planks, bamboo = MB(), MB(), MB()
    cylinder(planks, v3(0, -0.3, 0), v3(0, 0.62, 0), 0.03, 0.025, 6, DARK)
    for sx in (-1, 1):
        cylinder(planks, v3(0, 0.6, 0), v3(sx * 0.09, 0.8, 0), 0.02, 0.014, 5, DARK)
    M = rot_x(1.02)                                                           # the propped rod, butt on the ground behind the fork
    n = 10
    base = v3(0, 0.03, -0.42)
    pts = [base + M @ v3(0, 2.5 * i / n, 0.16 * (i / n) ** 2.4) for i in range(n + 1)]
    tube(bamboo, pts, [0.017 - 0.012 * (i / n) for i in range(n + 1)], 6, [WHITE] * (n + 1), [(0, 0)] * (n + 1))
    cylinder(solid, base + M @ v3(0, 0.3, 0.03), base + M @ v3(0, 0.3, 0.08), 0.04, 0.04, 8, IRON)
    # creel (wicker basket with a lid), bait tin, a little stool
    lathe(bamboo, [(0.19, 0.0), (0.23, 0.14), (0.2, 0.3)], 10, shade(WHITE, 0.9), at=(0.55, 0, -0.2), cols=[shade(WHITE, 0.7), WHITE, shade(WHITE, 0.9)])
    lathe(bamboo, [(0.21, 0.3), (0.12, 0.36), (0.0, 0.37)], 10, WHITE, at=(0.55, 0, -0.2))
    box(solid, v3(0.55, 0.2, -0.0), (0.035, 0.03, 0.015), hexc('#5a4030'))
    lathe(solid, [(0.07, 0.0), (0.07, 0.11), (0.0, 0.11)], 8, hexc('#4f7f9a'), at=(-0.4, 0, -0.1), cols=[hexc('#3d6378'), hexc('#4f7f9a'), hexc('#c0c7cc')])
    lathe(planks, [(0.17, 0.0), (0.18, 0.3), (0.15, 0.33), (0.0, 0.33)], 9, WARM, at=(-0.25, 0, -0.62), cols=[DARK, WARM, WHITE, WHITE])
    out(emit, 'rodStand', solid=solid, tri_planks=planks, tri_bamboo=bamboo)


# ------------------------------------------------------------------ cairn stones
def cairn_stones(emit):
    """Six flattish stones for stacking, largest first: `cairnStone0` … `cairnStone5`, origin on the underside.
    `cairnBase` is the slab they are stacked on, with loose stones lying round it."""
    sizes = [(0.3, 0.115), (0.25, 0.1), (0.21, 0.09), (0.17, 0.08), (0.135, 0.07), (0.105, 0.06)]
    for i, (r, h) in enumerate(sizes):
        rng = random.Random(500 + i)
        mb = rock(rng, (1.0, 1.0, 1.0), subdiv=2, planes=5, amp=0.16, sink=9.0)
        ys = [p[1] for p in mb.v]
        lo, hi = min(ys), max(ys)
        mb.v = [(p[0] * r, (p[1] - lo) / (hi - lo) * h * 2, p[2] * r) for p in mb.v]
        emit(f'cairnStone{i}', 'rock', 0, mb, custom_normals=False, sharp_angle=50)
    rng = random.Random(77)
    base = rock(rng, (1.0, 1.0, 1.0), subdiv=3, planes=6, amp=0.14, sink=9.0)
    ys = [p[1] for p in base.v]
    lo, hi = min(ys), max(ys)
    base.v = [(p[0] * 0.62, (p[1] - lo) / (hi - lo) * 0.42 - 0.2, p[2] * 0.55) for p in base.v]
    base.v = [(p[0], min(p[1], 0.2), p[2]) for p in base.v]                   # a level top at y = 0.2
    for k in range(7):
        a = k * 0.9 + 0.3
        d = 0.75 + 0.22 * rng.random()
        s = rock(random.Random(600 + k), (1.0, 1.0, 1.0), subdiv=2, planes=5, amp=0.16, sink=9.0)
        r = 0.1 + 0.09 * rng.random()
        ys = [p[1] for p in s.v]
        lo = min(ys)
        s.v = [(p[0] * r + math.cos(a) * d, (p[1] - lo) * r * 0.55 - 0.03, p[2] * r + math.sin(a) * d) for p in s.v]
        base.merge(s)
    emit('cairnBase', 'rock', 0, base, custom_normals=False, sharp_angle=50)


# ------------------------------------------------------------------ changing hut with a door that opens
def cabana_open(emit):
    """Replaces scenery.glb's `cabana` with one whose door is a model of its own (`cabanaDoor`, origin on the hinge at
    the left jamb) and that is furnished inside: a bench along the left wall, a mirror and hooks on the back wall."""
    parts = {}
    cabana(lambda name, kind, lod, mb, **kw: parts.__setitem__(kind, mb), door=False)
    solid, paint, planks = parts['solid'], parts['paint'], parts['tri-planks']
    fl, hx, hz = 0.28, 0.95, 0.95
    box(planks, v3(-hx + 0.24, fl + 0.4, -0.25), (0.17, 0.025, 0.55), WARM, top_col=WHITE)       # bench
    for z in (-0.72, 0.2):
        box(planks, v3(-hx + 0.24, fl + 0.19, z), (0.15, 0.19, 0.025), shade(WARM, 0.8))
    box(solid, v3(0.25, fl + 1.2, -hz + 0.075), (0.3, 0.52, 0.015), hexc('#c9a45c'))              # mirror frame and glass
    box(solid, v3(0.25, fl + 1.2, -hz + 0.092), (0.25, 0.47, 0.006), hexc('#cfe6ee'))
    box(solid, v3(0.25, fl + 1.33, -hz + 0.1), (0.2, 0.3, 0.003), hexc('#eaf6fa'))
    box(solid, v3(-0.45, fl + 1.5, -hz + 0.075), (0.3, 0.03, 0.012), PAINT_WHITE)
    for k in range(3):
        cylinder(solid, v3(-0.65 + k * 0.2, fl + 1.5, -hz + 0.08), v3(-0.65 + k * 0.2, fl + 1.53, -hz + 0.15), 0.01, 0.01, 4, IRON)
    sheet(paint, lambda u, v: v3(-0.67 + 0.1 * u + 0.02 * math.sin(v * 3), fl + 1.5 - 0.62 * v, -hz + 0.14 + 0.03 * math.sin(u * 3.1)), 2, 4, PAINT_WHITE, flip=True)    # a towel on the first hook
    sheet(solid, lambda u, v: v3(-0.35 + 0.7 * u, fl + 0.012, -0.5 + 0.9 * v), 1, 1, hexc('#b5483b'), flip=True)       # mat
    emit('cabana', 'solid-cut', 0, solid, **HARD)
    emit('cabana', 'paint-cut', 0, paint, **HARD)
    emit('cabana', 'tri-planks', 0, planks, **HARD)
    door, knob = MB(), MB()
    bw, wall = 0.19, 2.05
    w = 4 * bw - 0.03
    box(door, v3(w / 2, fl + (wall - 0.22) / 2, 0), (w / 2, (wall - 0.22) / 2 - 0.01, 0.022), shade(PAINT_WHITE, 0.8))
    for dy in (0.45, 1.25):
        for sz in (-1, 1):
            box(door, v3(w / 2, fl + dy, sz * 0.024), (w / 2 - 0.07, 0.3, 0.006), shade(PAINT_WHITE, 0.9))
    for sz in (-1, 1):
        sphere(knob, v3(w - 0.09, fl + 0.95, sz * 0.05), 0.035, hexc('#d8b24a'), 6)
    box(knob, v3(w / 2, fl + wall - 0.33 - 0.22 + 0.2, 0.03), (0.1, 0.075, 0.006), hexc('#2d4a5e'))
    emit('cabanaDoor', 'paint', 0, door, **HARD)
    emit('cabanaDoor', 'solid', 0, knob)


# ------------------------------------------------------------------ fireworks
def fireworks(emit):
    """A crate of rockets pointing at the sky, with a few shells on the sand."""
    solid, planks = MB(), MB()
    box(planks, v3(0, 0.2, 0), (0.42, 0.2, 0.3), WARM, top_col=shade(WARM, 0.5))
    for s in (-1, 1):
        box(planks, v3(0, 0.33, s * 0.31), (0.44, 0.035, 0.012), shade(WARM, 0.85))
        box(planks, v3(0, 0.1, s * 0.31), (0.44, 0.035, 0.012), shade(WARM, 0.85))
    rng = random.Random(9)
    cols = [RED, TEAL, YELLOW, hexc('#b86bd6'), hexc('#58b368'), hexc('#ff8f3a')]
    for i in range(7):
        x, z = -0.3 + (i % 4) * 0.2 + (0.1 if i >= 4 else 0), -0.12 if i < 4 else 0.12
        M = rot_z(rng.uniform(-0.16, 0.16)) @ rot_x(rng.uniform(-0.14, 0.14))
        b = v3(x, 0.25, z)
        c = cols[i % 6]
        cylinder(solid, b, b + M @ v3(0, 0.55, 0), 0.006, 0.006, 4, WOOD_PALE)                   # stick
        cylinder(solid, b + M @ v3(0.018, 0.5, 0), b + M @ v3(0.018, 0.78, 0), 0.032, 0.032, 8, c)
        cylinder(solid, b + M @ v3(0.018, 0.6, 0), b + M @ v3(0.018, 0.66, 0), 0.034, 0.034, 8, PAINT_WHITE, cap=False)
        cone(solid, b + M @ v3(0.018, 0.78, 0), b + M @ v3(0.018, 0.9, 0), 0.04, 8, shade(c, 0.75), shade(c, 1.1))
    for (x, z, c) in ((0.7, 0.2, RED), (0.82, -0.1, TEAL), (-0.75, 0.25, YELLOW)):               # mortar shells
        sphere(solid, v3(x, 0.09, z), 0.09, c, 8)
        cylinder(solid, v3(x, 0.17, z), v3(x + 0.03, 0.26, z), 0.006, 0.004, 4, ROPE)
    box(solid, v3(0, 0.26, 0.325), (0.2, 0.09, 0.004), hexc('#f4ead2'))
    out(emit, 'fireworkCrate', solid=solid, tri_planks=planks)


# ------------------------------------------------------------------ hot-air balloon
def balloon(emit):
    """Hot-air balloon. `balloon`: basket floor at y = 0.12 (1.5 m square inside, rim at 1.15), burner at 2.3,
    envelope from 3.4 to 16.6 m, widest (r = 5.6) at 11.4. Coloured gores are `paint`, the others cream.
    `balloonFlame` is the burner's flame (shown while it climbs). `balloonPad`: the round launch deck (top at y = 0.25)."""
    paint, cream, solid, wick, glow = MB(), MB(), MB(), MB(), MB()
    R, y0, y1 = 5.6, 3.4, 16.6

    def prof(v):                                                              # radius and height along a gore, mouth to crown
        a = v * math.pi
        r = R * math.sin(a) ** 0.9 * (0.62 + 0.38 * v) if 0 < v < 1 else 0.0
        r = max(r, 0.78 * (1 - v) ** 6)
        y = y0 + (y1 - y0) * (1 - math.cos(a * 0.94 + 0.19)) / (1 - math.cos(math.pi * 0.94 + 0.19) + 1e-9) * 1.0
        return r, y
    ys = [prof(v)[1] for v in (0.0, 1.0)]
    gores, nv = 16, 18
    for j in range(gores):
        tgt = paint if j % 2 == 0 else cream

        def P(u, v, j=j):
            r, y = prof(v)
            y = y0 + (y - ys[0]) / (ys[1] - ys[0]) * (y1 - y0)
            a = (j + u) * math.tau / gores
            bulge = 1 + 0.035 * math.sin(math.pi * u) * math.sin(math.pi * v)      # each gore puffs out between its seams
            return v3(math.cos(a) * r * bulge, y, math.sin(a) * r * bulge)
        band = lambda u, v, j=j: (shade(PAINT_WHITE, 0.74) if 0.3 < v < 0.36 or 0.62 < v < 0.66 else PAINT_WHITE) if j % 2 == 0 else (shade(CREAM, 0.95) if 0.3 < v < 0.36 or 0.62 < v < 0.66 else CREAM)
        sheet(tgt, P, 3, nv, band)
    lathe(solid, [(0.8, y0 - 0.02), (0.78, y0 + 0.5)], 16, shade(WOOD_DARK, 0.8))                 # mouth ring (scoop)
    lathe(solid, [(0.5, y1 - 0.25), (0.0, y1 + 0.02)], 12, RED, cap=False)                        # crown cap
    # basket of wicker with a padded rim, on runners
    hb = 0.78
    lathe(wick, [(1.0, 0.1), (1.1, 0.6), (1.13, 1.15)], 4, WHITE, cols=[shade(WHITE, 0.72), shade(WHITE, 0.9), WHITE], M=rot_y(math.pi / 4))
    lathe(wick, [(1.07, 1.15), (0.98, 0.6), (0.9, 0.14), (0.0, 0.12)], 4, shade(WHITE, 0.6), cols=[shade(WHITE, 0.8), shade(WHITE, 0.6), shade(WHITE, 0.5), shade(WHITE, 0.62)], M=rot_y(math.pi / 4))
    rim = 1.13 * math.cos(math.pi / 4)
    for k in range(4):
        a = k * math.pi / 2
        M = rot_y(a)
        cylinder(solid, M @ v3(-rim - 0.02, 1.17, rim + 0.01), M @ v3(rim + 0.02, 1.17, rim + 0.01), 0.055, 0.055, 7, hexc('#7a4a34'))
        cylinder(solid, M @ v3(rim, 0.1, rim), M @ v3(rim * 0.9, 2.35, rim * 0.9) * np.array([0.62, 1, 0.62]), 0.03, 0.025, 5, hexc('#c9c2b0'))          # burner frame uprights
        for t in (0.3, 0.72):                                                # woven bands
            y = 0.1 + 1.05 * t
            rr = (1.0 + 0.13 * t) * math.cos(math.pi / 4) + 0.012
            box(wick, M @ v3(0, y, rr), (rr, 0.035, 0.012), shade(WHITE, 0.78), M=M)
        rope(solid, M @ v3(rim * 0.56, 2.35, rim * 0.56), M @ v3(0.56, y0 + 0.02, 0.56), 0.0, 0.016, 2, 4)
        rope(solid, M @ v3(rim * 0.56, 2.35, rim * 0.56), M @ v3(0.79, y0 + 0.02, 0.0), 0.0, 0.012, 2, 4)
        # a sandbag over the side
        sphere(solid, M @ v3(0.35, 0.72, rim + 0.2), 0.15, hexc('#d6c7a0'), 7, squash=(0.9, 1.25, 0.8))
        cylinder(solid, M @ v3(0.35, 0.9, rim + 0.2), M @ v3(0.35, 1.16, rim + 0.06), 0.012, 0.012, 4, ROPE)
    for sx in (-1, 1):
        box(solid, v3(sx * 0.55, 0.05, 0), (0.05, 0.05, 0.95), WOOD_DARK)
    torus(solid, (0, 2.35, 0), 0.62, 0.03, hexc('#c9c2b0'), 12, 5)
    for sx in (-1, 1):                                                        # twin burners
        lathe(solid, [(0.1, 2.32), (0.13, 2.4), (0.13, 2.62), (0.1, 2.66)], 9, IRON, at=(sx * 0.2, 0, 0), cols=[IRON, hexc('#8f9499'), hexc('#8f9499'), IRON])
        cylinder(solid, v3(sx * 0.2, 2.35, 0), v3(sx * 0.6, 2.35, 0), 0.02, 0.02, 4, IRON)
        lathe(glow, [(0.11, 2.66), (0.2, 2.95), (0.16, 3.45), (0.03, 4.3)], 8, FLAME, at=(sx * 0.2, 0, 0), cols=[hexc('#7fb8ff'), hexc('#ffd66b'), hexc('#ffb347'), hexc('#ff7a1a')], cap=True)
    lathe(solid, [(0.16, 0.14), (0.17, 0.75), (0.1, 0.82)], 8, hexc('#b5483b'), at=(-0.62, 0, -0.62), cap=True)       # gas bottle
    emit('balloon', 'paint', 0, paint)
    emit('balloon', 'solid-b', 0, cream)
    emit('balloon', 'solid', 0, solid, **HARD)
    emit('balloon', 'tri-bamboo', 0, wick, **HARD)
    emit('balloonFlame', 'glow', 0, glow)

    planks, solid2, rk = MB(), MB(), MB()
    lathe(planks, [(3.3, -0.6), (3.3, 0.19), (3.2, 0.25), (0.0, 0.25)], 20, WARM, cols=[DARK, shade(WARM, 0.8), WHITE, WHITE])
    for k in range(13):                                                       # deck boards drawn as dark seams
        x = -3.0 + k * 0.5
        hw = math.sqrt(max(0.0, 3.18 ** 2 - x * x))
        box(planks, v3(x, 0.252, 0), (0.012, 0.003, hw), shade(WARM, 0.45))
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        post(planks, math.cos(a) * 2.75, math.sin(a) * 2.75, 0.2, 0.75, 0.07, DARK, 7)
        torus(solid2, (math.cos(a) * 2.75, 0.6, math.sin(a) * 2.75), 0.09, 0.02, IRON, 8, 4)
        torus(solid2, (math.cos(a) * 2.55, 0.3, math.sin(a) * 2.55), 0.16, 0.04, ROPE, 10, 5)
    for sz in (-1, 1):                                                        # two steps up on the +Z side
        pass
    box(planks, v3(0, 0.06, 3.5), (0.8, 0.065, 0.22), WARM, top_col=WHITE)
    out(emit, 'balloonPad', tri_planks=planks, solid=solid2)


# ------------------------------------------------------------------ village furniture
def festoon(emit):
    """A string of coloured lamps between two posts 9 m apart (along X), 3.5 m high. Lights up at night."""
    planks, solid, glow = MB(), MB(), MB()
    for sx in (-1, 1):
        post(planks, sx * 4.5, 0, -0.6, 3.6, 0.06, DARK, 7, 0.045)
    pts = rope(solid, v3(-4.5, 3.5, 0), v3(4.5, 3.5, 0), 0.55, 0.008, 14, 3, col=hexc('#2a2622'))
    n = 13
    for i in range(n):
        t = (i + 0.5) / n
        p = v3(-4.5 + 9 * t, 3.5 - 0.55 * 4 * t * (1 - t), 0)
        cylinder(solid, p, p - UP * 0.07, 0.016, 0.02, 5, hexc('#2a2622'))
        c = BULBS[i % len(BULBS)]
        sphere(glow, p - UP * 0.13, 0.062, c, 7, squash=(1, 1.2, 1))
    out(emit, 'festoon', tri_planks=planks, solid=solid, glow=glow)


def bunting(emit):
    """A line of little flags between two posts 7 m apart."""
    planks, solid, canvas = MB(), MB(), MB()
    for sx in (-1, 1):
        post(planks, sx * 3.5, 0, -0.6, 3.1, 0.05, DARK, 6, 0.04)
    rope(solid, v3(-3.5, 3.0, 0), v3(3.5, 3.0, 0), 0.4, 0.007, 12, 3)
    cols = [RED, YELLOW, TEAL, PAINT_WHITE, hexc('#ff8f6b'), hexc('#58b368')]
    n = 15
    for i in range(n):
        t0, t1 = (i + 0.12) / n, (i + 0.88) / n
        a = v3(-3.5 + 7 * t0, 3.0 - 0.4 * 4 * t0 * (1 - t0), 0)
        b = v3(-3.5 + 7 * t1, 3.0 - 0.4 * 4 * t1 * (1 - t1), 0)
        tip = (a + b) / 2 - UP * 0.36
        c = cols[i % len(cols)]
        nrm = v3(0, 0, 1)
        ph = 0.3 * i
        ids = [canvas.add(a, nrm, c, (-1, 0), (0.02, ph)), canvas.add(b, nrm, c, (-1, 0), (0.02, ph)), canvas.add(tip, nrm, shade(c, 0.9), (-1, 0), (0.3, ph))]
        canvas.tri(*ids)
    out(emit, 'bunting', tri_planks=planks, solid=solid, canvas=canvas)


def lamp_post(emit):
    """Timber post with a bracket and a hanging lantern that glows at night; 3.1 m."""
    planks, solid, glow = MB(), MB(), MB()
    post(planks, 0, 0, -0.6, 3.1, 0.075, DARK, 8, 0.06)
    lathe(planks, [(0.13, 0.0), (0.1, 0.3), (0.08, 0.34)], 8, shade(WARM, 0.75))
    cylinder(planks, v3(0, 2.85, 0), v3(0, 2.95, 0.62), 0.03, 0.025, 5, DARK)
    cylinder(planks, v3(0, 2.4, 0), v3(0, 2.9, 0.45), 0.022, 0.02, 5, DARK)
    lashing(solid, v3(0, 2.85, 0), 0.08, ROPE, 0.1)
    c = v3(0, 2.55, 0.6)
    cylinder(solid, v3(0, 2.94, 0.6), c + UP * 0.17, 0.006, 0.006, 3, IRON)
    lathe(solid, [(0.12, 0.13), (0.03, 0.2)], 6, IRON, at=tuple(c), cap=True)
    lathe(solid, [(0.02, -0.17), (0.1, -0.13)], 6, IRON, at=tuple(c))
    for k in range(6):
        a = k * math.tau / 6
        cylinder(solid, c + v3(math.cos(a) * 0.1, -0.13, math.sin(a) * 0.1), c + v3(math.cos(a) * 0.1, 0.13, math.sin(a) * 0.1), 0.007, 0.007, 3, IRON, cap=False)
    lathe(glow, [(0.05, -0.13), (0.09, -0.06), (0.09, 0.07), (0.05, 0.13)], 6, hexc('#ffe2a0'), at=tuple(c), cols=[hexc('#ffc86b'), hexc('#fff0c0'), hexc('#fff0c0'), hexc('#ffc86b')], cap=True)
    out(emit, 'lampPost', tri_planks=planks, solid=solid, glow=glow)


def boardwalk(emit):
    """A stretch of plank walk, 4 m long (X) and 2.4 m wide, top at y = 0.14, on sleepers."""
    planks = MB()
    rng = random.Random(4)
    n = 20
    for i in range(n):
        x = -2 + (i + 0.5) * 4 / n
        l = 1.2 + rng.uniform(-0.04, 0.05)
        box(planks, v3(x, 0.12 + rng.uniform(-0.004, 0.004), rng.uniform(-0.03, 0.03)), (2 / n - 0.008, 0.02, l), shade(WARM, rng.uniform(0.82, 1.0)), top_col=shade(WHITE, rng.uniform(0.84, 1.0)))
    for z in (-0.85, 0.0, 0.85):
        box(planks, v3(0, 0.02, z), (2.0, 0.08, 0.06), DARK)
    out(emit, 'boardwalk', tri_planks=planks)


def well(emit):
    """Stone well with a shingled roof, a windlass and a bucket. Rim at y = 0.85, water at 0.5."""
    rk, planks, solid = MB(), MB(), MB()
    lathe(rk, [(1.02, -0.5), (1.0, 0.72), (0.95, 0.85), (0.72, 0.85), (0.7, 0.3)], 14, STONE, cols=[shade(STONE, 0.7), STONE, shade(STONE, 1.08), shade(STONE, 1.02), shade(STONE, 0.5)])
    for k in range(14):                                                       # capstones
        a = k * math.tau / 14
        box(rk, v3(math.cos(a) * 0.86, 0.87, math.sin(a) * 0.86), (0.17, 0.04, 0.11), shade(STONE, 0.95 + 0.1 * (k % 2)), M=rot_y(-a + math.pi / 2))
    lathe(solid, [(0.0, 0.5), (0.71, 0.5)], 14, hexc('#2f6f7a'), cols=[hexc('#3f8f96'), hexc('#1f4f5c')])
    for sx in (-1, 1):
        post(planks, sx * 1.0, 0, 0.6, 2.5, 0.075, DARK, 7)
    cylinder(planks, v3(-1.12, 1.75, 0), v3(1.12, 1.75, 0), 0.07, 0.07, 8, WARM)
    cylinder(solid, v3(1.12, 1.75, 0), v3(1.3, 1.75, 0), 0.018, 0.018, 4, IRON)
    cylinder(solid, v3(1.3, 1.75, 0), v3(1.3, 1.5, 0), 0.018, 0.018, 4, IRON)
    cylinder(solid, v3(1.3, 1.5, 0), v3(1.45, 1.5, 0), 0.022, 0.022, 5, WOOD_PALE)
    torus(solid, (0, 1.75, 0), 0.085, 0.02, ROPE, 9, 4, M=rot_z(math.pi / 2))
    torus(solid, (0.06, 1.75, 0), 0.085, 0.02, shade(ROPE, 0.9), 9, 4, M=rot_z(math.pi / 2))
    rope(solid, v3(0.03, 1.68, 0.05), v3(0.03, 1.12, 0.05), 0.0, 0.012, 2, 4)
    lathe(planks, [(0.13, 0.82), (0.17, 1.08)], 9, WARM, at=(0.03, 0, 0.05), cols=[shade(WARM, 0.8), WARM])
    lathe(planks, [(0.13, 0.84), (0.0, 0.84)], 9, shade(WARM, 0.5), at=(0.03, 0, 0.05))
    torus(solid, (0.03, 1.0, 0.05), 0.16, 0.01, IRON, 9, 3)
    torus(solid, (0.03, 1.1, 0.05), 0.02, 0.008, IRON, 6, 3, M=rot_x(math.pi / 2))
    shingle_roof(solid, 0, 2.45, 0, 0.75, 1.15, 0.6, rows=4, col=hexc('#8a5a44'), over=0.2, axis='x')
    for sx in (-1, 1):
        n = v3(sx, 0, 0)
        a, b, c = solid.add(v3(sx * 1.15, 2.45, -0.75), n, WOOD_OLD), solid.add(v3(sx * 1.15, 2.45, 0.75), n, WOOD_OLD), solid.add(v3(sx * 1.15, 3.05, 0), n, WOOD_OLD)
        solid.tri(a, c, b) if sx > 0 else solid.tri(a, b, c)
    out(emit, 'well', rock=rk, tri_planks=planks, solid=solid)


def picnic_table(emit):
    """Trestle table with a bench on each long side (benches at z = ±0.78, seat height 0.45). A basket and plates on top."""
    planks, solid, cloth = MB(), MB(), MB()
    for k in range(5):
        box(planks, v3(0, 0.76, -0.36 + k * 0.18), (1.0, 0.022, 0.085), shade(WARM, 0.9 + 0.04 * (k % 2)), top_col=shade(WHITE, 0.92 + 0.04 * (k % 2)))
    for sx in (-1, 1):
        for sz in (-1, 1):
            cylinder(planks, v3(sx * 0.75, 0.74, sz * 0.2), v3(sx * 0.75, -0.2, sz * 0.62), 0.04, 0.04, 5, DARK)
        box(planks, v3(sx * 0.75, 0.42, 0), (0.035, 0.035, 0.95), DARK)
        box(planks, v3(sx * 0.75, 0.72, 0), (0.035, 0.03, 0.42), DARK)
    for sz in (-1, 1):
        for k in range(2):
            box(planks, v3(0, 0.45, sz * (0.72 + k * 0.14)), (1.0, 0.02, 0.065), WARM, top_col=WHITE)
    # red check cloth runner, picnic basket, plates and fruit
    sheet(cloth, lambda u, v: v3(-0.5 + 1.0 * u, 0.785, -0.5 + 1.0 * v) if 0.08 < v < 0.92 else v3(-0.5 + 1.0 * u, 0.785 - 0.14 * (1 if v <= 0.08 else 1), math.copysign(0.47, v - 0.5)), 8, 10,
          lambda u, v: RED if (int(u * 8) + int(v * 10)) % 2 == 0 else PAINT_WHITE, flat=True, flip=True)
    lathe(solid, [(0.17, 0.79), (0.2, 0.93)], 4, hexc('#b08a52'), at=(-0.55, 0, 0.0), cols=[hexc('#8f6f40'), hexc('#b08a52')], M=rot_y(math.pi / 4))
    cylinder(solid, v3(-0.55, 0.93, -0.13), v3(-0.55, 1.08, 0.0), 0.012, 0.012, 4, hexc('#8f6f40'))
    cylinder(solid, v3(-0.55, 1.08, 0.0), v3(-0.55, 0.93, 0.13), 0.012, 0.012, 4, hexc('#8f6f40'))
    for (x, z) in ((0.2, 0.22), (0.55, -0.2)):
        lathe(solid, [(0.0, 0.79), (0.12, 0.795), (0.14, 0.81)], 10, PAINT_WHITE, at=(x, 0, z))
    for k, c in enumerate((hexc('#f28c28'), hexc('#d93a3a'), hexc('#e8c23a'))):
        sphere(solid, v3(0.16 + k * 0.05, 0.84, 0.2 + (k % 2) * 0.05), 0.045, c, 6)
    out(emit, 'picnicTable', tri_planks=planks, solid=solid, canvas=cloth)


def bench(emit):
    """Slatted bench with a back, 1.7 m wide, facing +Z. Seat at y = 0.46."""
    planks, solid = MB(), MB()
    for k in range(4):
        box(planks, v3(0, 0.45, -0.17 + k * 0.115), (0.85, 0.018, 0.05), WARM, top_col=WHITE)
    for k in range(3):
        box(planks, v3(0, 0.66 + k * 0.14, -0.27 - k * 0.035), (0.85, 0.055, 0.016), shade(WHITE, 0.95), M=rot_x(-0.25))
    for sx in (-1, 1):
        box(solid, v3(sx * 0.72, 0.21, 0.0), (0.03, 0.23, 0.22), IRON)
        box(solid, v3(sx * 0.72, 0.72, -0.3), (0.03, 0.3, 0.03), IRON, M=rot_x(-0.25))
        box(solid, v3(sx * 0.72, 0.62, -0.02), (0.035, 0.02, 0.24), IRON)
    out(emit, 'bench', tri_planks=planks, solid=solid)


def goods(emit):
    """Clutter for markets and quays: `crateStack`, `basketSet`, `sackPile`, `potSet`, `flowerPlanter`, `barrelTable`."""
    rng = random.Random(21)
    planks, solid = MB(), MB()

    def crate(c, s, yaw, lid=True):
        M = rot_y(yaw)
        c = np.array(c)
        box(planks, c, (s, s, s), shade(WARM, rng.uniform(0.82, 1.0)), M=M, top_col=shade(WHITE, 0.9) if lid else shade(WARM, 0.5))
        for sy in (-1, 1):
            for sz in (-1, 1):
                box(planks, c + M @ v3(0, sy * s * 0.78, sz * (s + 0.012)), (s + 0.01, s * 0.14, 0.012), DARK, M=M)
                box(planks, c + M @ v3(sz * (s + 0.012), sy * s * 0.78, 0), (0.012, s * 0.14, s + 0.01), DARK, M=M)
    crate((-0.35, 0.3, 0), 0.3, 0.1); crate((0.4, 0.26, 0.1), 0.26, -0.25); crate((-0.25, 0.83, 0.02), 0.23, 0.4); crate((0.95, 0.2, -0.3), 0.2, 0.7, lid=False)
    for k in range(4):
        sphere(solid, v3(0.9 + 0.1 * (k % 2), 0.4, -0.36 + 0.09 * (k // 2)), 0.075, [hexc('#f28c28'), hexc('#e8c23a')][k % 2], 6)
    rope(solid, v3(-0.6, 0.62, 0.32), v3(0.6, 0.55, 0.38), 0.12, 0.012, 5, 4)
    out(emit, 'crateStack', tri_planks=planks, solid=solid)

    solid, bamboo = MB(), MB()
    for (x, z, r, h, cols) in ((-0.45, 0.0, 0.3, 0.3, [hexc('#f28c28'), hexc('#f5a33a')]), (0.3, 0.2, 0.26, 0.24, [hexc('#d93a3a'), hexc('#b83232')]), (0.2, -0.45, 0.28, 0.34, [hexc('#7fb53a'), hexc('#e8c23a')])):
        lathe(bamboo, [(r * 0.7, 0.0), (r, h * 0.7), (r * 0.96, h)], 11, WHITE, at=(x, 0, z), cols=[shade(WHITE, 0.7), WHITE, shade(WHITE, 0.92)])
        lathe(bamboo, [(r * 0.93, h), (r * 0.6, h * 0.4), (0.0, h * 0.4)], 11, shade(WHITE, 0.55), at=(x, 0, z))
        torus(bamboo, (x, h, z), r * 0.98, 0.02, shade(WHITE, 0.85), 11, 4)
        for k in range(9):
            a, d = rng.uniform(0, math.tau), r * 0.62 * math.sqrt(rng.random())
            sphere(solid, v3(x + math.cos(a) * d, h * 0.62 + rng.uniform(0.0, 0.1) * (1 - d / r), z + math.sin(a) * d), 0.075, shade(rng.choice(cols), rng.uniform(0.9, 1.08)), 6)
    out(emit, 'basketSet', solid=solid, tri_bamboo=bamboo)

    solid = MB()
    for (x, y, z, yaw, tilt) in ((-0.3, 0.16, 0, 0.2, 0), (0.35, 0.16, 0.1, -0.3, 0), (0.0, 0.45, 0.05, 1.4, 0.1), (0.75, 0.3, -0.25, 0.4, 1.0)):
        M = rot_y(yaw) @ rot_z(tilt)
        c = shade(hexc('#c9b68c'), rng.uniform(0.9, 1.05))
        pts = [v3(x, y, z) + M @ v3(t, 0, 0) for t in (-0.36, -0.3, -0.1, 0.12, 0.3, 0.36, 0.42)]
        tube(solid, pts, [0.05, 0.17, 0.2, 0.2, 0.16, 0.055, 0.08], 8, [shade(c, 0.85), c, c, c, c, shade(c, 0.8), c], [(0, 0)] * 7, squash=[(0.85, 1)] * 7, start_normal=UP)
        torus(solid, pts[5], 0.058, 0.012, ROPE, 7, 3, M=M @ rot_z(math.pi / 2))
    out(emit, 'sackPile', solid=solid)

    solid = MB()
    for (x, z, s, col) in ((-0.35, 0.0, 1.0, hexc('#b5653c')), (0.3, 0.15, 0.72, hexc('#c97a4a')), (0.15, -0.4, 0.55, hexc('#a85a36'))):
        prof = [(0.14, 0.0), (0.3, 0.2), (0.33, 0.42), (0.24, 0.66), (0.15, 0.74), (0.19, 0.82), (0.16, 0.82), (0.12, 0.7)]
        lathe(solid, [(r * s, y * s) for r, y in prof], 12, col, at=(x, 0, z), cols=[shade(col, 0.7), shade(col, 0.9), col, shade(col, 1.06), shade(col, 0.95), col, shade(col, 0.6), shade(col, 0.35)])
        torus(solid, (x, 0.5 * s, z), 0.325 * s, 0.012 * s, PAINT_WHITE, 12, 3)
    out(emit, 'potSet', solid=solid)

    planks, solid, leaf = MB(), MB(), MB()
    box(planks, v3(0, 0.22, 0), (0.8, 0.2, 0.24), WARM, top_col=hexc('#4a3a2a'))
    for sx in (-1, 1):
        box(planks, v3(sx * 0.7, 0.05, 0), (0.05, 0.08, 0.26), DARK)
    cols = [hexc('#ff5f7e'), hexc('#ffb23e'), hexc('#ff7fa8'), hexc('#f4efe4'), hexc('#e8483a')]
    for i in range(9):
        x, z = -0.68 + i * 0.17, 0.1 * math.sin(i * 2.1)
        hgt = 0.62 + 0.18 * rng.random()
        cylinder(solid, v3(x, 0.4, z), v3(x + 0.03 * math.sin(i), hgt, z), 0.01, 0.008, 4, hexc('#4f8a3a'))
        c = cols[i % len(cols)]
        for k in range(5):
            a = k * math.tau / 5 + i
            cone(solid, v3(x + 0.03 * math.sin(i), hgt, z), v3(x + 0.03 * math.sin(i) + math.cos(a) * 0.1, hgt + 0.05, z + math.sin(a) * 0.1), 0.045, 4, c, shade(c, 1.15))
        sphere(solid, v3(x + 0.03 * math.sin(i), hgt + 0.02, z), 0.025, YELLOW, 5)
        for k in range(3):
            a = k * 2.1 + i * 0.7
            tip = v3(x + math.cos(a) * 0.2, 0.42 + 0.12 * rng.random(), z + math.sin(a) * 0.2)
            nrm = UP
            ids = [leaf.add(v3(x, 0.42, z), nrm, hexc('#3f7a34'), (-1, 0)), leaf.add(v3(x, 0.42, z) + rot_y(0.5) @ (tip - v3(x, 0.42, z)) * 0.6, nrm, hexc('#58a044'), (-1, 0), (0.1, i)),
                   leaf.add(tip + UP * 0.06, nrm, hexc('#6fb552'), (-1, 0), (0.2, i)), leaf.add(v3(x, 0.42, z) + rot_y(-0.5) @ (tip - v3(x, 0.42, z)) * 0.6, nrm, hexc('#58a044'), (-1, 0), (0.1, i))]
            leaf.quad(*ids)
    out(emit, 'flowerPlanter', tri_planks=planks, solid=solid, canvas=leaf)

    planks, solid = MB(), MB()
    lathe(planks, [(0.3, 0.0), (0.37, 0.3), (0.38, 0.5), (0.31, 0.85), (0.0, 0.85)], 12, WARM, cols=[shade(WARM, 0.7), WARM, WARM, shade(WARM, 0.9), WHITE])
    for y in (0.12, 0.72):
        torus(solid, (0, y, 0), 0.335, 0.014, IRON, 12, 3)
    lathe(solid, [(0.045, 0.85), (0.05, 0.87), (0.05, 1.02), (0.018, 1.09), (0.018, 1.16)], 7, hexc('#58b368'), at=(0.1, 0, 0.05), cap=True)
    for k in range(2):
        lathe(solid, [(0.03, 0.85), (0.045, 0.97), (0.04, 0.97)], 7, hexc('#e9dcc0'), at=(-0.12 + k * 0.05, 0, -0.08 + k * 0.2))
    for k in range(2):
        a = k * math.pi + 0.4
        lathe(planks, [(0.17, -0.2), (0.18, 0.44), (0.15, 0.47), (0.0, 0.47)], 9, WARM, at=(math.cos(a) * 0.85, 0, math.sin(a) * 0.85), cols=[DARK, shade(WARM, 0.9), WHITE, WHITE])
    out(emit, 'barrelTable', tri_planks=planks, solid=solid)


def grill(emit):
    """Charcoal grill under a little thatch, fish on skewers, glowing coals."""
    planks, solid, glow, thatch = MB(), MB(), MB(), MB()
    for sx in (-1, 1):
        for sz in (-1, 1):
            post(planks, sx * 0.8, sz * 0.5, -0.5, 2.1 + (0.25 if sz < 0 else 0), 0.05, DARK, 6)
    box(thatch, v3(0, 2.3, 0), (1.05, 0.06, 0.78), WHITE, M=rot_x(0.22), top_col=WHITE)
    box(thatch, v3(0, 2.24, 0.02), (1.0, 0.03, 0.74), shade(WHITE, 0.55), M=rot_x(0.22))
    box(solid, v3(0, 0.72, 0), (0.62, 0.1, 0.32), IRON, top_col=hexc('#1c1a18'))
    for sx in (-1, 1):
        for sz in (-1, 1):
            cylinder(solid, v3(sx * 0.55, 0.62, sz * 0.26), v3(sx * 0.6, -0.1, sz * 0.3), 0.02, 0.02, 4, IRON)
    box(glow, v3(0, 0.815, 0), (0.56, 0.012, 0.27), hexc('#ff6a2a'))
    rng = random.Random(5)
    for k in range(14):
        sphere(solid, v3(rng.uniform(-0.5, 0.5), 0.83, rng.uniform(-0.22, 0.22)), 0.04, hexc('#2a2420'), 4)
    for k in range(9):
        cylinder(solid, v3(-0.56 + k * 0.14, 0.87, -0.32), v3(-0.56 + k * 0.14, 0.87, 0.32), 0.006, 0.006, 3, hexc('#8f9499'))
    for k in range(4):
        x = -0.42 + k * 0.28
        cylinder(solid, v3(x, 0.9, -0.42), v3(x, 0.9, 0.3), 0.006, 0.006, 3, WOOD_PALE)
        fish(solid, v3(x, 0.91, -0.02), 0.36, hexc('#c98a4a'), M=rot_y(math.pi / 2) @ rot_x(math.pi / 2), belly=hexc('#e8c88a'))
    box(planks, v3(1.25, 0.8, 0), (0.3, 0.025, 0.36), WARM, top_col=WHITE)
    for sz in (-1, 1):
        post(planks, 1.25, sz * 0.25, -0.3, 0.78, 0.035, DARK, 5)
    for k in range(3):
        lathe(solid, [(0.0, 0.83), (0.1, 0.835), (0.12, 0.85)], 9, PAINT_WHITE, at=(1.2, 0, -0.2 + k * 0.2))
    out(emit, 'grill', tri_planks=planks, solid=solid, glow=glow, tri_thatch=thatch)


def build_play(emit):
    rowboat(emit)
    swing(emit)
    bell(emit)
    drums(emit)
    tackle(emit)
    cairn_stones(emit)
    cabana_open(emit)
    fireworks(emit)
    balloon(emit)
    festoon(emit)
    bunting(emit)
    lamp_post(emit)
    boardwalk(emit)
    well(emit)
    picnic_table(emit)
    bench(emit)
    goods(emit)
    grill(emit)
