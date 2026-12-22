"""What is built in the mangroves of 红树湾: the gangway and landing 听潮埠 with its float, the walk along the mud, the arched bridge,
the hide over the pond, and the dugout canoe. In mangrove.glb.

All of it stands in the lagoon's own axes, x = u and z = w of src/world/mangrove/plan.ts, y = 0 the still water; the numbers
below repeat that file. The landing's origin is ORIGIN, the hide's (with the bridge) HIDE_AT.
The canoe is modelled along X with its bow at +X, keel at y = 0, like the outrigger canoe of the beach (src/game/beach/Craft.ts).
"""
import math
import random

import numpy as np
from buildings import bundles
from forest_lake import paper
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, shade, tube, v3
from scenery_beach import HARD
from scenery_tower import beam
from skit import IRON, ROPE, WARM, WHITE, lathe, rope, torus
from forest_mangrove import stick
from wood_kit import OLD, bolt, coil_round, pole, rail
from wood_lake import WET, boards, knob_post, pile
from wood_range import OAK, OAK2, cap_roof, out

DECK = 0.62
RAMP = dict(u=-10.0, w0=-36.95, w1=-29.4, half=0.95, y0=2.1)
LAND = dict(u0=-14.5, u1=-5.5, w0=-29.4, w1=-24.7)
FLOAT = dict(u0=-13.4, u1=-6.6, w0=-24.7, w1=-23.3, y=0.24)
WALK = dict(w=-28.1, u0=-34.0, u1=-14.5, half=0.8)
BR = dict(u=-34.0, w0=-27.3, w1=-15.2, rise=1.16, half=0.8)
HIDE = dict(u=-34.0, w=-12.6, half=2.5, y=0.95)
ORIGIN, HIDE_AT = v3(-15.0, 0, -27.5), v3(-34.0, 0, -18.0)
SILVER = (0.8, 0.77, 0.71)


def bridge_y(w):
    t = min(1.0, max(0.0, (w - BR['w0']) / (BR['w1'] - BR['w0'])))
    return DECK + (HIDE['y'] - DECK) * t + BR['rise'] * math.sin(math.pi * t) ** 1.2


def lantern_post(wood, solid, glow, x, z, y0, y1, d):
    """A tall post with a paper lantern on an arm that points along `d`."""
    d = norm(np.array(d, float))
    beam(wood, v3(x, y0, z), v3(x, y1, z), 0.05, 0.05, OAK, ch=0.012)
    lathe(wood, [(0.066, 0.0), (0.08, 0.02), (0.08, 0.034), (0.03, 0.085), (0.034, 0.1), (0.0, 0.14)], 12, OAK2, at=(x, y1, z))
    p = v3(x, y1 - 0.3, z)
    tube(wood, [p, p + d * 0.16 + UP * 0.15, p + d * 0.38 + UP * 0.2, p + d * 0.62 + UP * 0.16], [0.026, 0.03, 0.026, 0.015], 8, [OAK2] * 4, [(0, 0)] * 4)
    coil_round(solid, p, 0.06, 4, 0.01, seg=10, sides=4)
    e = p + d * 0.55 + UP * 0.17
    rope(solid, e, e - UP * 0.2, 0, 0.006, 2, 5)
    paper(solid, glow, e - UP * 0.34, 0.135)
    return e - UP * 0.34


def rope_rail(wood, solid, line, h=0.88, ends=(True, True), tall=()):
    """Posts with two hanging ropes along points on the floor."""
    for i, p in enumerate(line):
        if (i == 0 and not ends[0]) or (i == len(line) - 1 and not ends[1]):
            continue
        knob_post(wood, solid, p[0], p[2], p[1] - 0.34, p[1] + h, 0.043)
        for y in (0.42, h - 0.09):
            coil_round(solid, v3(p[0], p[1] + y, p[2]), 0.056, 3, 0.012, seg=8, sides=3)
    for a, b in zip(line, line[1:]):
        for y, sag, r in ((h - 0.09, 0.06, 0.018), (0.42, 0.045, 0.014)):
            rope(solid, a + UP * y, b + UP * y, sag, r, 6, 5)


# ------------------------------------------------------------------ the landing
def landing(emit):
    rng = random.Random(61)
    wood, solid, glow = MB(), MB(), MB()
    L, R, F, W = LAND, RAMP, FLOAT, WALK
    # ---- the gangway down from the path
    n = round((R['w1'] - R['w0']) / 0.15)
    yr = lambda w: R['y0'] + (DECK - R['y0']) * (w - R['w0']) / (R['w1'] - R['w0'])
    tilt = math.atan2(R['y0'] - DECK, R['w1'] - R['w0'])
    for k in range(n):
        w = R['w0'] + (k + 0.5) * (R['w1'] - R['w0']) / n
        e = rng.uniform(-0.015, 0.015)
        box(wood, v3(R['u'] + e, yr(w) - 0.026, w), (R['half'], 0.026, 0.0705), shade(SILVER, rng.uniform(0.86, 1.1)), M=rot_x(tilt), ch=0.006)
    for s in (-0.78, 0.78):
        beam(wood, v3(R['u'] + s, yr(R['w0']) - 0.13, R['w0'] + 0.02), v3(R['u'] + s, DECK - 0.13, R['w1']), 0.05, 0.078, OAK, ch=0.01)
    side = {s: [] for s in (-1, 1)}
    for w in (R['w0'] + 0.3, -34.8, -33.0, -31.2, R['w1'] - 0.1):
        for s in (-1, 1):
            side[s].append(v3(R['u'] + s * (R['half'] + 0.055), yr(w), w))
            if w > R['w0'] + 1:
                pile(wood, R['u'] + s * 0.78, w, -0.9 if w > -32 else 0.2, yr(w) - 0.2, 0.075)
        beam(wood, v3(R['u'] - 1.0, yr(w) - 0.25, w), v3(R['u'] + 1.0, yr(w) - 0.25, w), 0.045, 0.05, OAK, ch=0.01)
    for s in (-1, 1):
        rope_rail(wood, solid, side[s], ends=(False, False))
    # the gate at the path: two posts, a beam and a little shake roof with a board for the name
    gz = R['w0'] + 0.3
    for s in (-1, 1):
        x = R['u'] + s * 1.18
        beam(wood, v3(x, 0.6, gz), v3(x, R['y0'] + 2.62, gz), 0.06, 0.06, OAK, ch=0.014)
        tube(wood, [v3(x - s * 0.04, R['y0'] + 1.92, gz), v3(x - s * 0.13, R['y0'] + 2.16, gz), v3(x - s * 0.36, R['y0'] + 2.33, gz)], [0.026, 0.033, 0.026], 8, [OAK2] * 3, [(0, 0)] * 3)
        beam(wood, v3(x, R['y0'] + 2.58, gz - 0.33), v3(x, R['y0'] + 2.58, gz + 0.33), 0.03, 0.035, OAK, ch=0.008)
        coil_round(solid, v3(x, R['y0'] + 1.45, gz), 0.08, 5, 0.013, seg=12, sides=4)
        coil_round(solid, v3(x, R['y0'] + 0.79, gz), 0.08, 3, 0.011, seg=12, sides=4)
        p = v3(R['u'] + s * 1.42, R['y0'] + 1.98, gz)
        rope(solid, p + UP * 0.38, p + UP * 0.1, 0, 0.005, 2, 5)
        paper(solid, glow, p, 0.1)
    beam(wood, v3(R['u'] - 1.6, R['y0'] + 2.42, gz), v3(R['u'] + 1.6, R['y0'] + 2.42, gz), 0.045, 0.058, OAK, ch=0.012)
    roof = MB()
    cap_roof(roof, rng, 1.62, 0.5, R['y0'] + 2.62, R['y0'] + 2.96, 3, 0.0, 0.5, 8)
    wood.merge(roof, t=v3(R['u'], 0, gz))
    box(wood, v3(R['u'], R['y0'] + 2.36, gz - 0.064), (0.6, 0.155, 0.02), shade(WARM, 1.35), ch=0.012)
    box(wood, v3(R['u'], R['y0'] + 2.36, gz + 0.064), (0.6, 0.155, 0.02), shade(WARM, 1.35), ch=0.012)

    # ---- the platform, and the walk that leaves it on the -u side
    boards(wood, solid, rng, L['u0'], L['u1'], L['w0'], L['w1'], DECK, cut=True, joists=(-14.3, -12.2, -10.0, -7.8, -5.7))
    for x in (-14.3, -12.2, -10.0, -7.8, -5.7):
        beam(wood, v3(x, DECK - 0.13, L['w0'] + 0.03), v3(x, DECK - 0.13, L['w1'] - 0.03), 0.045, 0.075, OAK, ch=0.01)
    for a, b in (((L['u0'], L['w0']), (L['u1'], L['w0'])), ((L['u0'], L['w1']), (L['u1'], L['w1'])), ((L['u0'], L['w0']), (L['u0'], L['w1'])), ((L['u1'], L['w0']), (L['u1'], L['w1']))):
        beam(wood, v3(a[0], DECK - 0.085, a[1]), v3(b[0], DECK - 0.085, b[1]), 0.016, 0.075, OAK2, ch=0.006)
    for z in (L['w0'] + 0.22, -27.0, L['w1'] - 0.2):
        for x in (L['u0'] + 0.25, -10.0, L['u1'] - 0.25):
            pile(wood, x, z, -2.0, DECK - 0.2, 0.09)
        beam(wood, v3(L['u0'] + 0.02, DECK - 0.26, z), v3(L['u1'] - 0.02, DECK - 0.26, z), 0.05, 0.055, OAK, ch=0.011)
    # the walk along the mud, open towards the seedlings
    A, B = W['u0'] - W['half'], W['u1']
    m = round((B - A) / 0.15)
    for k in range(m):
        x = A + (k + 0.5) * (B - A) / m
        box(wood, v3(x, DECK - 0.026, W['w'] + rng.uniform(-0.02, 0.02)), (0.0705, 0.026, W['half']), shade(SILVER, rng.uniform(0.84, 1.1)), ch=0.006)
    for s in (-0.62, 0.62):
        beam(wood, v3(A + 0.02, DECK - 0.13, W['w'] + s), v3(B, DECK - 0.13, W['w'] + s), 0.045, 0.075, OAK, ch=0.01)
    xs = [A + 0.12 + i * (B - 0.5 - A) / 9 for i in range(10)]
    for x in xs:
        for s in (-1, 1):
            pile(wood, x, W['w'] + s * 0.66, -0.7, DECK - 0.2, 0.07)
        beam(wood, v3(x, DECK - 0.25, W['w'] - 0.86), v3(x, DECK - 0.25, W['w'] + 0.86), 0.042, 0.048, OAK, ch=0.01)
    back = W['w'] - W['half'] - 0.055
    rope_rail(wood, solid, [v3(x, DECK, back) for x in xs] + [v3(L['u0'] + 0.1, DECK, L['w0'] - 0.02)])
    rope_rail(wood, solid, [v3(A - 0.05, DECK, back), v3(A - 0.05, DECK, W['w'] + W['half'] + 0.02)], ends=(False, True))
    # rails of the platform: behind, on the far side, and short ones left and right of the way to the float
    rope_rail(wood, solid, [v3(L['u0'] + 0.1, DECK, L['w0'] - 0.02), v3(-12.8, DECK, L['w0'] - 0.02), v3(-11.06, DECK, L['w0'] - 0.02)], ends=(False, True))
    rope_rail(wood, solid, [v3(-8.94, DECK, L['w0'] - 0.02), v3(-7.2, DECK, L['w0'] - 0.02), v3(L['u1'] - 0.02, DECK, L['w0'] - 0.02), v3(L['u1'] + 0.02, DECK, -27.0), v3(L['u1'] + 0.02, DECK, L['w1'] - 0.05)])
    # ---- the float, a step lower, where the canoes lie
    boards(wood, solid, rng, F['u0'], F['u1'], F['w0'] + 0.02, F['w1'], F['y'], cut=True, joists=(-13.2, -11.6, -10.0, -8.4, -6.8))
    for s in (F['w0'] + 0.14, F['w1'] - 0.1):
        beam(wood, v3(F['u0'], F['y'] - 0.12, s), v3(F['u1'], F['y'] - 0.12, s), 0.05, 0.065, OAK, ch=0.01)
    for k in range(7):                                             # the barrels that carry it
        x = F['u0'] + 0.6 + k * (F['u1'] - F['u0'] - 1.2) / 6
        cylinder(solid, v3(x, -0.02, F['w0'] + 0.25), v3(x, -0.02, F['w1'] - 0.12), 0.17, 0.17, 12, hexc('#43626a'))
        for z in (-24.2, -23.75):
            torus(solid, v3(x, -0.02, z), 0.173, 0.009, shade(IRON, 1.3), 14, 4, M=rot_x(math.pi / 2))
    box(wood, v3(-10.0, (DECK + F['y']) / 2 - 0.02, F['w0'] + 0.14), (0.9, 0.025, 0.15), shade(WARM, 0.95), ch=0.006)
    for s in (-0.8, 0.8):
        box(wood, v3(-10.0 + s, F['y'] + 0.08, F['w0'] + 0.14), (0.03, 0.08, 0.13), OAK2, ch=0.005)
    for x in (F['u0'] + 0.12, -10.0, F['u1'] - 0.12):              # posts it slides on with the swell, and is moored to
        pile(wood, x, F['w1'] + 0.03, -2.4, 1.02 if x != -10.0 else 0.72, 0.075)
        lathe(wood, [(0.08, 0.0), (0.09, 0.012), (0.09, 0.04), (0.05, 0.07), (0.0, 0.08)], 12, OAK2, at=(x, 1.015 if x != -10.0 else 0.715, F['w1'] + 0.03))
        torus(solid, v3(x, F['y'] + 0.03, F['w1'] + 0.03), 0.1, 0.014, shade(IRON, 1.4), 16, 6)
        coil_round(solid, v3(x, 0.55, F['w1'] + 0.03), 0.082, 5, 0.012, seg=12, sides=4)
    # ---- lanterns, a bench to put the boots on, spare paddles on a rack, the basket with the seedlings
    lantern_post(wood, solid, glow, L['u0'] + 0.14, L['w1'] - 0.1, -0.6, DECK + 2.25, (0.75, 0, 0.65))
    lantern_post(wood, solid, glow, L['u1'] - 0.12, L['w1'] - 0.1, -0.6, DECK + 2.25, (-0.75, 0, 0.65))
    bx, bz = -7.2, L['w0'] + 0.4
    for s in (-0.7, 0.7):
        box(wood, v3(bx + s, DECK + 0.2, bz), (0.035, 0.2, 0.17), OAK, ch=0.01)
    for k in range(3):
        box(wood, v3(bx, DECK + 0.42, bz - 0.13 + 0.13 * k), (0.92, 0.022, 0.06), shade(WARM, 1.0 + 0.07 * (k % 2)), ch=0.008)
    beam(wood, v3(bx - 0.7, DECK + 0.17, bz), v3(bx + 0.7, DECK + 0.17, bz), 0.02, 0.035, OAK2, ch=0.005)
    rx = L['u1'] - 0.32
    for z in (-28.3, -27.2):
        beam(wood, v3(rx, DECK, z), v3(rx, DECK + 1.25, z), 0.035, 0.035, OAK, ch=0.008)
    for y in (0.45, 1.1):
        beam(wood, v3(rx, DECK + y, -28.42), v3(rx, DECK + y, -27.08), 0.026, 0.035, OAK2, ch=0.007)
    for k, tint in enumerate((hexc('#c8553d'), hexc('#2f8d86'), hexc('#e0a33e'))):
        z = -28.05 + 0.3 * k
        a, b = v3(rx - 0.16, DECK + 0.03, z), v3(rx - 0.06, DECK + 1.5, z + 0.03)
        tube(wood, [a + (b - a) * t for t in (0.3, 0.6, 0.97)], [0.017] * 3, 8, [shade(WARM, 1.2)] * 3, [(0, 0)] * 3)
        cylinder(wood, b + v3(0, -0.02, -0.055), b + v3(0, -0.02, 0.055), 0.017, 0.017, 8, shade(WARM, 1.1))
        rows = [(0.0, 0.045), (0.05, 0.075), (0.16, 0.088), (0.27, 0.07), (0.34, 0.02)]
        d = b - a
        for sg in (1, -1):
            prev = None
            for t, h in rows:
                c = a + d * t
                nn = v3(-sg, 0.1, 0)
                q = (solid.add(c + v3(-sg * 0.011, 0, -h), nn, tint if t < 0.2 else shade(WARM, 1.1)), solid.add(c + v3(-sg * 0.011, 0, h), nn, tint if t < 0.2 else shade(WARM, 1.1)))
                if prev:
                    solid.quad(*((prev[0], prev[1], q[1], q[0]) if sg < 0 else (prev[0], q[0], q[1], prev[1])))
                prev = q
    B, reed = v3(-13.6, DECK, -26.3), hexc('#b08a52')
    lathe(solid, [(0.0, 0.012), (0.2, 0.012), (0.235, 0.1), (0.265, 0.3), (0.245, 0.3), (0.21, 0.08), (0.0, 0.05)], 22, reed, at=tuple(B), cols=[shade(reed, f) for f in (0.6, 0.75, 1.0, 1.05, 0.9, 0.5, 0.45)])
    for k in range(7):
        y = 0.03 + 0.04 * k
        torus(solid, B + v3(0, y, 0), 0.21 + 0.055 * (k / 6), 0.012, None, 24, 4, cols=[shade(reed, 1.12 if (i + k) % 2 else 0.78) for i in range(25)])
    torus(solid, B + v3(0, 0.302, 0), 0.257, 0.016, hexc('#8c6a3a'), 24, 6)
    for k in range(17):
        a, r = k * 2.4, 0.19 * math.sqrt((k + 0.5) / 17)
        f = B + v3(math.cos(a) * r * 0.8, 0.09, math.sin(a) * r * 0.8)
        stick(solid, f, f + v3(math.cos(a) * r * 0.55, rng.uniform(0.4, 0.5), math.sin(a) * r * 0.55), 0.0135, rng.uniform(0.4, 1.0), 6)
    # a coil of rope and two glass floats in a net by the bench
    for k in range(5):
        torus(solid, (-9.0 + 0.55, DECK + 0.018 + k * 0.03, -28.95), 0.19 - 0.013 * (k % 2), 0.017, shade(ROPE, 0.9 + 0.08 * (k % 2)), 22, 6)
    shift(emit, 'mangroveDock', ORIGIN, wood=wood, solid=solid, glow=glow)


def shift(emit, name, o, **parts):
    moved = {}
    for k, mb in parts.items():
        q = MB()
        q.merge(mb, t=-o)
        moved[k] = q
    out(emit, name, **moved)


# ------------------------------------------------------------------ the bridge and the hide
def hide(emit):
    rng = random.Random(62)
    wood, solid, straw, glow = MB(), MB(), MB(), MB()
    n = 82
    for k in range(n):
        w = BR['w0'] + (k + 0.5) * (BR['w1'] - BR['w0']) / n
        a, b = bridge_y(w - 0.05), bridge_y(w + 0.05)
        box(wood, v3(BR['u'] + rng.uniform(-0.012, 0.012), bridge_y(w) - 0.026, w), (BR['half'], 0.026, 0.0705), shade(SILVER, rng.uniform(0.86, 1.1)), M=rot_x(-math.atan2(b - a, 0.1)), ch=0.006)
    m = 12
    ws = [BR['w0'] + i * (BR['w1'] - BR['w0']) / m for i in range(m + 1)]
    for s in (-1, 1):
        x = BR['u'] + s * 0.62
        for a, b in zip(ws, ws[1:]):
            beam(wood, v3(x, bridge_y(a) - 0.15, a - 0.02), v3(x, bridge_y(b) - 0.15, b + 0.02), 0.055, 0.1, OAK, ch=0.012)
        line = [v3(BR['u'] + s * (BR['half'] + 0.03), bridge_y(w), w) for w in ws]
        for i in range(0, m, 2):
            rail(wood, solid, line[i], line[i + 2] if i + 2 <= m else line[m], seed=70 + i + (s > 0) * 30, h=0.92, posts=(True, i + 2 >= m), step=0.26)
    for w in (-26.0, -24.2, -18.0, -16.4):                         # trestles on the banks; nothing stands in the water
        y = bridge_y(w)
        for s in (-1, 1):
            tube(wood, [v3(BR['u'] + s * 0.95, -1.0, w), v3(BR['u'] + s * 0.95 - s * 0.08, 0.12, w), v3(BR['u'] + s * 0.66, y - 0.24, w)], [0.09, 0.085, 0.075], 10, [WET, shade(OAK, 0.8), OAK], [(0, 0)] * 3)
        beam(wood, v3(BR['u'] - 0.92, y - 0.29, w), v3(BR['u'] + 0.92, y - 0.29, w), 0.05, 0.055, OAK, ch=0.01)
        if y > 1.3:
            beam(wood, v3(BR['u'] - 0.88, 0.45, w), v3(BR['u'] + 0.7, y - 0.4, w), 0.025, 0.04, OAK2, ch=0.006)
    # ---- the hide: a floor on piles, six posts, a deep thatched roof; open towards the pond
    U, W, H, Y = HIDE['u'], HIDE['w'], HIDE['half'], HIDE['y']
    boards(wood, solid, rng, U - H, U + H, W - H, W + H, Y, cut=True, joists=(U - 2.35, U - 0.8, U + 0.8, U + 2.35))
    for x in (U - 2.35, U - 0.8, U + 0.8, U + 2.35):
        beam(wood, v3(x, Y - 0.13, W - H + 0.03), v3(x, Y - 0.13, W + H - 0.03), 0.045, 0.075, OAK, ch=0.01)
    for a, b in (((-1, -1), (1, -1)), ((-1, 1), (1, 1)), ((-1, -1), (-1, 1)), ((1, -1), (1, 1))):
        beam(wood, v3(U + a[0] * H, Y - 0.085, W + a[1] * H), v3(U + b[0] * H, Y - 0.085, W + b[1] * H), 0.016, 0.075, OAK2, ch=0.006)
    q, top = H - 0.16, Y + 2.3
    spots = [(-q, -q), (q, -q), (-q, 0.25), (q, 0.25), (-q, q), (q, q)]
    for x, z in spots:
        pole(wood, v3(U + x, -1.5, W + z), v3(U + x, top, W + z), 0.085, shade(SILVER, 0.95), 0.07, 10, 0.004, x + z * 3, 5)
        coil_round(solid, v3(U + x, top - 0.12, W + z), 0.082, 5, 0.012, seg=12, sides=4)
    for z in (-q, 0.25, q):
        beam(wood, v3(U - H + 0.02, Y - 0.26, W + z), v3(U + H - 0.02, Y - 0.26, W + z), 0.05, 0.055, OAK, ch=0.011)
        pole(wood, v3(U - q - 0.3, top, W + z), v3(U + q + 0.3, top, W + z), 0.06, SILVER, 0.055, 9, 0.004, z, 4)
    for x in (-q, q):
        pole(wood, v3(U + x, top + 0.09, W - q - 0.3), v3(U + x, top + 0.09, W + q + 0.3), 0.06, SILVER, 0.055, 9, 0.004, x, 4)
    E, eave, peak = H + 0.75, Y + 2.02, Y + 4.05
    ap = v3(U, peak, W)
    for a, (dx, dz) in enumerate(((0, 1), (1, 0), (0, -1), (-1, 0))):
        down = v3(dx * E, eave - peak, dz * E)
        run = float(np.linalg.norm(down))
        along = v3(dz, 0, -dx)
        nrm = norm(np.cross(norm(down), along))
        nrm = nrm if nrm[1] > 0 else -nrm
        bundles(straw, rng, ap + nrm * 0.03, along, norm(down), nrm, run, 6, lambda s_, run=run: max(0.12, s_ * E / run + 0.03), 0.16)
        N, c0 = -nrm, shade(WHITE, 1.25)                            # what one sees looking up into it
        t = [straw.add(ap, N, c0), straw.add(ap + down + along * E, N, c0), straw.add(ap + down - along * E, N, c0)]
        p0, p1, p2 = ap, ap + down + along * E, ap + down - along * E
        straw.tri(*(t if float(np.dot(np.cross(p1 - p0, p2 - p0), N)) > 0 else t[::-1]))
        for f in (-0.75, -0.25, 0.25, 0.75):
            pole(wood, ap + (down + along * E * f) * 0.12 - nrm * 0.05, ap + (down + along * E * f) * 0.985 - nrm * 0.05, 0.03, shade(SILVER, 0.85), 0.026, 6, 0.003, a + f, 2)
        pole(wood, ap + (down + along * E) * 0.06 - UP * 0.07, ap + (down + along * E) * 0.99 - UP * 0.07, 0.045, SILVER, 0.04, 7, 0.003, a, 3)
    lathe(straw, [(0.3, -0.34), (0.26, -0.1), (0.16, 0.12), (0.09, 0.3), (0.12, 0.42), (0.03, 0.56)], 14, WHITE, at=tuple(ap + UP * 0.05), cols=[shade(WHITE, f) for f in (0.62, 0.9, 0.78, 0.95, 1.0, 1.0)], cap=True)
    for y, r in ((0.12, 0.17), (0.33, 0.1)):
        torus(solid, ap + UP * (0.05 + y), r, 0.016, ROPE, 16, 6)
    # railings; the one to the pond has a shelf for the elbows
    F = lambda x, z: v3(U + x, Y, W + z)
    rail(wood, solid, F(-q, 0.25), F(-q, q), 81, 0.92, (False, False)); rail(wood, solid, F(-q, -q), F(-q, 0.25), 82, 0.92, (False, False))
    rail(wood, solid, F(q, 0.25), F(q, q), 83, 0.92, (False, False)); rail(wood, solid, F(q, -q), F(q, 0.25), 84, 0.92, (False, False))
    rail(wood, solid, F(-q, q), F(q, q), 85, 0.92, (False, False))
    for s in (-1, 1):
        rail(wood, solid, F(s * q, -q), F(s * 0.86, -q), 86 + s, 0.92, (False, True))
    box(wood, F(0, q + 0.02) + UP * 0.985, (q - 0.1, 0.02, 0.15), shade(WARM, 1.1), ch=0.008)
    # benches down both sides
    for s in (-1, 1):
        x = s * (q - 0.36)
        for z in (-1.75, -0.1, 1.55):
            box(wood, F(x, z) + UP * 0.205, (0.16, 0.205, 0.035), OAK, ch=0.01)
        for k in range(3):
            box(wood, F(x - 0.13 + 0.13 * k, -0.1) + UP * 0.43, (0.06, 0.022, 1.85), shade(WARM, 0.98 + 0.07 * (k % 2)), ch=0.008)
    # a lantern from the middle of the roof
    rope(solid, ap - UP * 0.15, ap - UP * 1.45, 0, 0.008, 2, 5)
    paper(solid, glow, ap - UP * 1.62, 0.17)
    shift(emit, 'mangroveHide', HIDE_AT, wood=wood, solid=solid, straw=straw, glow=glow)


# ------------------------------------------------------------------ the canoe
def dugout(emit):
    hull, solid, paint = MB(), MB(), MB()
    LH, BM, N, K = 2.12, 0.365, 22, 9
    st = [-1 + 2 * i / N for i in range(N + 1)]
    beam_ = lambda t: BM * max(0.0, 1 - abs(t) ** 2.7) ** 0.72 + 0.012
    low = lambda t: 0.2 * abs(t) ** 4.5
    high = lambda t: 0.4 + 0.2 * abs(t) ** 3.2
    sect = [(0.0, 0.0), (0.42, 0.012), (0.72, 0.09), (0.88, 0.25), (0.96, 0.5), (1.0, 0.8), (1.0, 1.0)]
    prof = [(-b, h) for b, h in sect[::-1]] + sect[1:]

    def skin(shrink, lift, tone, flip):
        rows = []
        for t in st:
            b, y0, y1 = max(0.004, beam_(t) - shrink), low(t) + lift, high(t)
            x = t * (LH - shrink * 0.9)
            rows.append([v3(x, y0 + (y1 - y0) * h, b * s) for s, h in prof])
        for i in range(N):
            for j in range(len(prof) - 1):
                q = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]]
                n = np.cross(q[1] - q[0], q[3] - q[0])
                if float(np.linalg.norm(n)) < 1e-9:
                    n = np.cross(q[2] - q[1], q[3] - q[1])
                n = norm(n) * (-1 if flip else 1)
                h = (prof[j][1] + prof[j + 1][1]) / 2
                band = not flip and 0.62 < h
                mb = paint if band else hull
                c = WHITE if band else shade(tone, 0.72 + 0.4 * h + 0.05 * math.sin(i * 2.1 + j * 3.7))
                ids = [mb.add(p, n, c, g=(j * 0.09, p[0])) for p in q]
                mb.quad(*(ids[::-1] if flip else ids))
        return rows
    o = skin(0.0, 0.0, OAK, False)
    inn = skin(0.03, 0.165, shade(WARM, 0.95), True)
    for s in (0, -1):                                              # gunwales
        line = [(p[s] + r[s]) / 2 + UP * 0.012 for p, r in zip(o, inn)]
        tube(hull, line, [0.024] * len(line), 8, [shade(WARM, 1.15)] * len(line), [(0, 0)] * len(line), squash=[(1.0, 0.75)] * len(line))
    for s in (-1, 1):                                              # carved ends with a ring for the line
        x = s * LH
        tube(hull, [v3(x - s * 0.13, 0.52, 0), v3(x + s * 0.02, 0.62, 0), v3(x + s * 0.1, 0.72, 0), v3(x + s * 0.08, 0.79, 0)], [0.05, 0.05, 0.036, 0.02], 9, [WARM, shade(WARM, 1.1), shade(WARM, 1.15), WARM], [(0, 0)] * 4)
        tube(hull, [v3(x - s * 0.02, 0.2, 0), v3(x + s * 0.0, 0.4, 0), v3(x + s * 0.03, 0.6, 0)], [0.022, 0.03, 0.036], 8, [OAK, OAK, WARM], [(0, 0)] * 3)
        coil_round(solid, v3(x + s * 0.03, 0.655, 0), 0.052, 4, 0.009, seg=12, sides=4)
        box(hull, v3(s * (LH - 0.42), 0.475, 0), (0.17, 0.014, 0.155), shade(WARM, 1.05), ch=0.004)
    for k in range(6):                                             # slats to stand on, thwarts and ribs
        z = -0.2 + 0.08 * k
        r = 1.2 - 0.9 * abs(z) ** 1.2
        box(hull, v3(0.02, 0.2, z), (r, 0.01, 0.034), shade(WARM, 0.9 + 0.08 * (k % 2)), ch=0.003)
    for x in (-0.95, -0.3, 0.35, 1.0):
        box(hull, v3(x, 0.178, 0), (0.025, 0.015, 0.22), OAK2, ch=0.003)
    for x, y in ((-0.45, 0.412), (0.95, 0.42)):
        b = beam_(x / LH) - 0.02
        box(hull, v3(x, y, 0), (0.125, 0.016, b), shade(WARM, 1.12), ch=0.006)
        for s in (-1, 1):
            box(hull, v3(x, y - 0.06, s * (b - 0.035)), (0.1, 0.045, 0.018), OAK2, ch=0.004)
    for k in range(6):                                             # a woven mat on the paddler's seat, a bailer, a line in the bow
        torus(solid, v3(-0.45, 0.432, 0), 0.15 - 0.026 * k, 0.012, shade(hexc('#c9a765'), 0.92 + 0.12 * (k % 2)), 20, 5)
    lathe(solid, [(0.0, 0.0), (0.065, 0.004), (0.085, 0.09), (0.08, 0.092), (0.06, 0.012), (0.0, 0.01)], 14, hexc('#8a5a34'), at=(0.62, 0.21, 0.13))
    for k in range(3):
        torus(solid, (1.42, 0.24 + 0.022 * k, 0.0), 0.1, 0.011, ROPE, 16, 5)
    emit('dugout', 'solid', 0, solid, **HARD); emit('dugout', 'tri-wood', 0, hull, sharp_angle=38); emit('dugout', 'paint', 0, paint, sharp_angle=38)


def build_wood_mangrove(emit):
    landing(emit); hide(emit); dugout(emit)
