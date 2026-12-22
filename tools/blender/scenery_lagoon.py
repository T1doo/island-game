"""The lagoon landing (泻湖小码头): a low boardwalk on palm logs that ends in a round pavilion under a thatched roof.

lagoonDock  runs along +Z from the beach: deck top at y = 0.62, 2.1 m wide from z = -1.2 to 13.7; the pavilion's floor is an
            octagon round (0, 16.5) with 2.95 m from its middle to each side. Benches (seat 0.45 above the deck) on the west and
            the four slanting sides, open to the east; steps into the water from z = 19.45, 0.2 m each, 0.36 m deep
"""
import math
import random

import numpy as np
from buildings import bonnet
from kit import MB, UP, box, cylinder, hexc, mix, rot_y, shade, tube, v3
from scenery_beach import HARD, out
from scenery_pier import ALGAE, GREY, GREY_D, SHELL, Z0, coil, float_ball
from scenery_tent import face
from scenery_tower import beam
from shore_kit import soft
from skit import DARK, IRON, ROPE, WARM, WHITE, lathe, sphere, torus

DECK, CZ, AP, STEP0 = 0.62, 16.5, 2.95, 19.45
R = AP / math.cos(math.pi / 8)
EAVE = DECK + 2.42
CORAL, SEA, SAND, LEAF = hexc('#e0795f'), hexc('#3f8f93'), hexc('#efdfbe'), hexc('#5f9440')


def log(mb, x, z, top, rng, r=0.1):
    """A palm trunk driven into the sand: ringed, dark and shelly where the water reaches it."""
    ys = [-3.0, -0.35, -0.05, 0.1, 0.28] + list(np.arange(0.45, top - 0.06, 0.24)) + [top - 0.02, top]
    lx, lz = rng.uniform(-0.02, 0.02), rng.uniform(-0.02, 0.02)
    cols, rad = [], []
    for i, y in enumerate(ys):
        cols.append(shade(ALGAE, 0.7) if y < -0.2 else mix(SHELL, ALGAE, 0.5) if y < 0.15 else shade(mix(GREY_D, WARM, 0.45), 1.12 if i % 2 else 0.9))
        rad.append(r * (1.12 if y < 0.3 else 1.0 + 0.035 * (i % 2)))
    rad[-1] *= 0.86
    tube(mb, [v3(x + lx * y, y, z + lz * y) for y in ys], rad, 11, cols, Z0 * len(ys))


def wrap(solid, x, y, z, r, turns=5):
    """Rope wound round a post, as one scalloped sleeve."""
    prof, cols = [(r - 0.012, y - 0.013)], [shade(ROPE, 0.5)]
    for k in range(turns):
        prof += [(r + 0.013, y + 0.026 * k), (r - 0.002, y + 0.026 * k + 0.013)]
        cols += [shade(ROPE, 0.95 + 0.05 * (k % 3)), shade(ROPE, 0.55)]
    lathe(solid, prof, 10, ROPE, at=(x, 0, z), cols=cols)


def swag(solid, a, b, dip, r=0.017):
    pts = [np.array(a) + (np.array(b) - np.array(a)) * t - UP * dip * 4 * t * (1 - t) for t in np.linspace(0, 1, 8)]
    tube(solid, pts, [r] * 8, 6, [shade(ROPE, 0.92 + 0.08 * (i % 2)) for i in range(8)], Z0 * 8)


def globe(solid, glow, c, r, cord):
    """A lamp of split rattan: a warm core in a basket of hoops."""
    c = np.array(c, float)
    sphere(glow, c, r * 0.62, hexc('#ffdca0'), 14)
    for k in range(8):
        a = k * math.pi / 8
        pts = [c + v3(math.cos(a) * math.sin(t), math.cos(t) * 0.86, math.sin(a) * math.sin(t)) * r for t in np.linspace(0, math.tau, 17)]
        tube(solid, pts, [0.0075] * 17, 4, [hexc('#c99a5a')] * 17, Z0 * 17)
    for h in (-0.6, -0.3, 0, 0.3, 0.6):
        torus(solid, c + UP * h * r, r * math.sqrt(1 - (h / 0.86) ** 2), 0.007, hexc('#a97a42'), 16, 4)
    cylinder(solid, c + UP * r * 0.86, c + UP * (r * 0.86 + cord), 0.008, 0.008, 6, ROPE)


def pot_plant(solid, c, s, col, rng):
    """A glazed pot with a small palm in it."""
    c = np.array(c, float)
    lathe(solid, [(0.13 * s, 0), (0.2 * s, 0.1 * s), (0.235 * s, 0.26 * s), (0.2 * s, 0.4 * s), (0.225 * s, 0.44 * s), (0.22 * s, 0.465 * s), (0.18 * s, 0.45 * s), (0.001, 0.42 * s)], 18, col, at=tuple(c),
          cols=[shade(col, 0.6), shade(col, 0.85), col, shade(col, 0.95), shade(col, 1.15), shade(col, 1.15), shade(col, 0.4), hexc('#4a3626')])
    for i in range(11):
        a, lean, l = i * 2.4 + rng.uniform(-0.2, 0.2), rng.uniform(0.35, 1.05), rng.uniform(0.6, 0.95) * s
        d, side = v3(math.cos(a), 0, math.sin(a)), v3(-math.sin(a), 0, math.cos(a))
        mid = lambda t, d=d, lean=lean, l=l: c + UP * 0.42 * s + d * l * lean * t + UP * l * (t * 1.05 - 0.75 * lean * t * t)
        tube(solid, [mid(t) for t in np.linspace(0, 1, 6)], [0.009 * s * (1 - 0.7 * t) for t in np.linspace(0, 1, 6)], 5, [shade(LEAF, 0.75)] * 6, Z0 * 6)
        for k in range(9):                                                  # leaflets, folded down a little from the rib
            t = 0.22 + 0.085 * k
            for q in (-1, 1):
                p, w = mid(t), 0.24 * s * math.sin(math.pi * min(1, t * 0.85 + 0.12))
                tip = p + side * q * w + d * w * 0.6 - UP * w * 0.4
                b0, b1 = p - d * 0.016 * s, p + d * 0.016 * s
                for f in (1, -1):
                    ids = [solid.add(v, UP * f + side * q * 0.35, shade(LEAF, rng.uniform(0.85, 1.15))) for v in (b0, b1, tip)]
                    solid.tri(*(ids if (q * f) < 0 else ids[::-1]))


def dock(emit):
    rng = random.Random(21)
    wood, solid, glow, thatch, cloth = MB(), MB(), MB(), MB(), MB()
    W, Z1 = 1.05, CZ - AP

    def tone(lo=0.88, hi=1.12):
        return shade(mix(WARM, GREY, rng.uniform(0.35, 0.95)), rng.uniform(lo, hi))
    # ---- the boardwalk: uneven boards on two runners, logs either side, a rope to hold on the west
    z = -1.2
    while z < Z1 - 0.02:
        w = min(rng.uniform(0.15, 0.21), Z1 - z)
        box(wood, v3(rng.uniform(-0.03, 0.03), DECK - 0.025, z + w / 2), (W + rng.uniform(-0.03, 0.06), 0.025, w / 2 - 0.006), tone(), M=rot_y(rng.uniform(-0.012, 0.012)))
        z += w
    for x in (-0.8, 0.8):
        cylinder(wood, v3(x, DECK - 0.13, -1.15), v3(x, DECK - 0.13, Z1 + 0.2), 0.08, 0.08, 9, shade(GREY_D, 0.95))
    zs = [0.2 + 2.6 * k for k in range(6)]
    for i, z in enumerate(zs):
        cylinder(wood, v3(-1.32, DECK - 0.28, z), v3(1.32, DECK - 0.28, z), 0.075, 0.07, 9, shade(GREY_D, 1.05))
        for sx in (-1, 1):
            tall = sx < 0 or i in (0, 3)
            top = DECK + (0.98 + rng.uniform(-0.03, 0.05) if tall else 0.22)
            log(wood, sx * 1.2, z, top, rng)
            wrap(solid, sx * 1.2, DECK - 0.33, z, 0.108, 4)
            if tall:
                wrap(solid, sx * 1.2, DECK + 0.76, z, 0.106, 5)
    for a, b in zip(zs, zs[1:]):
        for h, dip in ((0.82, 0.13), (0.46, 0.09)):
            swag(solid, v3(-1.2, DECK + h, a), v3(-1.2, DECK + h, b), dip)
    for i in (0, 3):                                                        # two lamps on crooked brackets
        z = zs[i]
        tube(wood, [v3(1.2, DECK + 0.7, z), v3(1.2, DECK + 1.5, z), v3(1.16, DECK + 1.95, z), v3(0.98, DECK + 2.14, z), v3(0.72, DECK + 2.14, z)], [0.05, 0.046, 0.04, 0.034, 0.026], 9, [DARK] * 5, Z0 * 5)
        wrap(solid, 1.2, DECK + 0.86, z, 0.088, 6)
        globe(solid, glow, v3(0.76, DECK + 1.82, z), 0.16, 0.16)
    # ---- the floor of the pavilion: boards cut to the octagon, a rim round them
    n = 34
    for i in range(n):
        x = -AP + 2 * AP * (i + 0.5) / n
        half = min(AP, R * math.cos(math.pi / 8) * math.sqrt(2) - abs(x))
        cut = rng.uniform(-0.5, 0.5) * half
        for a, b in ((-half, cut), (cut, half)):
            box(wood, v3(x, DECK - 0.025, CZ + (a + b) / 2), (AP / n - 0.004, 0.025, (b - a) / 2 - 0.003), tone(0.95, 1.14))
    V = [v3(R * math.cos(a), 0, R * math.sin(a)) + v3(0, 0, CZ) for a in (math.pi / 8 + k * math.pi / 4 for k in range(8))]        # side k lies between V[k-1] and V[k], facing the angle k * 45 degrees
    for k in range(8):
        a, b = V[k - 1], V[k]
        beam(wood, a + UP * (DECK - 0.1), b + UP * (DECK - 0.1), 0.05, 0.105, shade(WARM, 0.9))
        beam(wood, a * 0.5 + v3(0, 0, CZ) * 0.5 + UP * (DECK - 0.25), a + UP * (DECK - 0.25), 0.06, 0.08, shade(GREY_D, 0.9))
        cylinder(wood, a + UP * (EAVE + 0.02), b + UP * (EAVE + 0.02), 0.08, 0.08, 10, WARM)
    for v in V:
        log(wood, v[0], v[2], EAVE + 0.05, rng, 0.095)
        wrap(solid, v[0], EAVE - 0.12, v[2], 0.108, 5)
        wrap(solid, v[0], DECK + 0.02, v[2], 0.112, 3)
        for w in V:                                                         # knees under the ring beam
            if 0.1 < np.linalg.norm(w - v) < 2.5:
                d = (w - v) / np.linalg.norm(w - v)
                tube(wood, [v + UP * (EAVE - 0.62), v + d * 0.16 + UP * (EAVE - 0.28), v + d * 0.52 + UP * (EAVE - 0.03)], [0.036] * 3, 7, [DARK] * 3, Z0 * 3)
    # ---- the roof: poles to a ring at the top, laths, straw in seven courses, a tuft of straw bound with rope
    top = EAVE + 2.5
    M = v3(0, 0, CZ)
    prof = [(R + 0.82, EAVE - 0.4), (R - 0.35, EAVE + 0.33), (1.75, EAVE + 1.18), (0.75, top - 0.42), (0.14, top)]
    for k in range(16):
        a = math.pi / 8 + k * math.pi / 8
        d = v3(math.cos(a), 0, math.sin(a))
        tube(wood, [M + d * p[0] * 0.985 + UP * (p[1] - 0.05) for p in prof], [0.036, 0.038, 0.036, 0.032, 0.026], 7, [WARM] * 5, Z0 * 5)
    for r, y in ((R + 0.45, EAVE - 0.14), (R - 0.5, EAVE + 0.38), (2.2, EAVE + 0.86), (1.5, EAVE + 1.36), (0.8, EAVE + 1.98)):
        torus(wood, M + UP * (y - 0.03), r, 0.022, hexc('#c9a877'), 40, 6)
    straw = MB()
    bonnet(straw, rng, prof, 7, thick=0.13)
    thatch.merge(straw, t=M)
    lathe(solid, [(p[0] * 0.985, p[1] - 0.012) for p in prof][::-1], 32, hexc('#c2a46c'), at=tuple(M), cols=[hexc('#8d7448'), hexc('#a98d5b'), hexc('#c2a46c'), hexc('#cdb07a'), hexc('#b89b66')])      # matting under the straw
    lathe(thatch, [(0.3, top - 0.2), (0.2, top - 0.02), (0.13, top + 0.14), (0.17, top + 0.34), (0.1, top + 0.5), (0.001, top + 0.52)], 14, WHITE, at=tuple(M), cols=[shade(WHITE, 0.7), shade(WHITE, 0.95), shade(WHITE, 0.75), WHITE, shade(WHITE, 1.05), WHITE])
    wrap(solid, 0, top + 0.1, CZ, 0.142, 4)
    for a in (0, math.pi / 2):
        d = v3(math.cos(a), 0, math.sin(a)) * (R - 0.02)
        cylinder(wood, M - d + UP * (EAVE + 0.06), M + d + UP * (EAVE + 0.06), 0.055, 0.055, 9, WARM)
    globe(solid, glow, M + UP * (EAVE - 0.38), 0.27, 0.22)
    # ---- benches on five sides, with a leaning back of slats and cushions
    for k in (3, 4, 5, 1, 7):
        a = k * math.pi / 4
        o, s = v3(math.cos(a), 0, math.sin(a)), v3(-math.sin(a), 0, math.cos(a))
        B = lambda u, y, d, o=o, s=s: M + s * u + o * (AP - d) + UP * (DECK + y)
        for i in range(4):
            beam(wood, B(-1.04 + 0.025 * i, 0.43, 0.2 + 0.115 * i), B(1.04 - 0.025 * i, 0.43, 0.2 + 0.115 * i), 0.052, 0.018, shade(WARM, 0.95 + 0.06 * (i % 2)))
        for u in (-0.85, 0, 0.85):
            beam(wood, B(u, 0, 0.5), B(u, 0.41, 0.5), 0.035, 0.035, DARK)
            beam(wood, B(u, 0, 0.16), B(u, 0.92, 0.04), 0.035, 0.03, DARK)
            beam(wood, B(u, 0.395, 0.12), B(u, 0.395, 0.56), 0.03, 0.022, DARK)
        for i in range(3):
            beam(wood, B(-1.12, 0.58 + 0.15 * i, 0.1 - 0.02 * i), B(1.12, 0.58 + 0.15 * i, 0.1 - 0.02 * i), 0.012, 0.055, shade(WARM, 0.92 + 0.06 * i))
        turn = rot_y(math.atan2(-o[0], -o[2]))
        for j, u in enumerate((-0.72, 0.72)):
            c = (CORAL, SAND, SEA)[(k + j) % 3]
            soft(solid, B(u, 0.63, 0.19), (0.21, 0.19, 0.065), c, e=(0.5, 0.55), seg=(16, 6), M=turn, seam=shade(c, 0.8), pucker=0.05)
    # ---- a woven mat and a low table with tea and fruit
    for i, c in enumerate((SEA, SAND, CORAL, SAND, SEA, SAND)):
        lathe(solid, [(1.18 - 0.19 * i, DECK), (1.18 - 0.19 * i, DECK + 0.01 + 0.0015 * i), (max(0.001, 1.18 - 0.19 * (i + 1)), DECK + 0.0105 + 0.0015 * i)], 40, shade(c, 0.95), at=tuple(M))
    lathe(wood, [(0.3, DECK), (0.27, DECK + 0.05), (0.12, DECK + 0.12), (0.11, DECK + 0.24), (0.3, DECK + 0.3), (0.46, DECK + 0.315), (0.47, DECK + 0.33), (0.47, DECK + 0.355), (0.455, DECK + 0.365), (0.001, DECK + 0.366)], 26, WARM, at=tuple(M))
    T = DECK + 0.366
    pot = M + v3(-0.1, T, 0.08)
    lathe(solid, [(0.055, 0), (0.095, 0.03), (0.1, 0.07), (0.075, 0.115), (0.045, 0.125), (0.05, 0.13), (0.02, 0.145), (0.016, 0.165), (0.001, 0.172)], 18, SEA, at=tuple(pot))
    tube(solid, [pot + v3(-0.09, 0.05, 0), pot + v3(-0.14, 0.075, 0), pot + v3(-0.165, 0.125, 0)], [0.018, 0.013, 0.009], 8, [SEA] * 3, Z0 * 3)
    tube(solid, [pot + v3(0.05 * math.cos(t), 0.12 + 0.09 * math.sin(t), 0) for t in np.linspace(0, math.pi, 9)], [0.007] * 9, 6, [hexc('#c99a5a')] * 9, Z0 * 9)
    for a in (0.6, 2.5, 4.3):
        lathe(solid, [(0.02, 0), (0.036, 0.02), (0.042, 0.055), (0.037, 0.055), (0.03, 0.03), (0.001, 0.028)], 14, SAND, at=(0.31 * math.cos(a), T, CZ + 0.31 * math.sin(a)))
    bowl = (0.17, T, CZ - 0.14)
    lathe(wood, [(0.05, 0), (0.12, 0.03), (0.15, 0.075), (0.14, 0.075), (0.09, 0.035), (0.001, 0.03)], 18, WARM, at=bowl)
    for i, c in enumerate(('#e8a43a', '#c94f3c', '#9fb84a', '#e8a43a', '#e0795f')):
        a = i * math.tau / 5
        sphere(solid, v3(bowl[0] + 0.07 * math.cos(a), T + 0.08, bowl[2] + 0.07 * math.sin(a)), 0.043, hexc(c), 10)
    # ---- broad steps into the water
    for i in range(6):
        y = DECK - 0.2 * (i + 1)
        c = shade(mix(GREY_D, ALGAE, min(1, 0.22 * i)), 1.1 - 0.06 * i)
        for q in (0.09, 0.27):
            box(wood, v3(0, y - 0.03, STEP0 + 0.05 + 0.36 * i + q), (1.16, 0.03, 0.086), shade(c, rng.uniform(0.94, 1.06)))
    for x in (-1.2, 1.2):
        beam(wood, v3(x, DECK - 0.12, STEP0), v3(x, DECK - 1.32, STEP0 + 2.16), 0.035, 0.12, shade(GREY_D, 0.9))
        for zz, t in ((STEP0 + 0.75, DECK + 0.55), (STEP0 + 1.95, DECK + 0.05)):
            log(wood, x * 1.06, zz, t, rng, 0.065)
        tube(solid, [v3(x * 1.06, DECK + 0.95, STEP0 - 0.03), v3(x * 1.06, DECK + 0.45, STEP0 + 0.75), v3(x * 1.06, DECK - 0.05, STEP0 + 1.95)], [0.019] * 3, 7, [ROPE] * 3, Z0 * 3)
    # ---- cloth tied back at the four posts by the entrance and by the steps
    for i, c in ((5, CORAL), (6, CORAL), (1, SEA), (2, SEA)):
        v = V[i]
        inward = v3(-math.copysign(1, v[0]), 0, 0)
        out_ = v3(0, 0, math.copysign(1, v[2] - CZ))

        def P(u, w, v=v, inward=inward, out_=out_):
            y = EAVE - 0.1 - w * (EAVE - DECK - 0.35)
            pinch = 0.16 + 0.84 * abs(w - 0.55) ** 0.8 * (1.5 if w < 0.55 else 1.0)
            a = u * 0.5 * pinch
            return v + inward * (0.12 + a) + out_ * (0.05 * math.sin(u * 19) * (0.5 + 0.5 * pinch) - 0.02) + UP * (y - v[1])
        col = lambda u, w, c=c: shade(mix(SAND, c, 1.0 if w > 0.93 or w < 0.0 else 0.0), 0.9 + 0.12 * math.sin(u * 19))
        face(cloth, P, 22, 12, col)
        face(cloth, P, 22, 12, col, flip=True)
        q = P(0.5, 0.55)
        torus(solid, q, 0.055, 0.015, shade(c, 0.95), 12, 6)
    # ---- odds and ends: potted palms by the entrance, floats, a coil, a string of shells and coloured floats under the eave
    pot_plant(solid, v3(-1.55, DECK, CZ - 2.2), 1.0, SEA, rng)
    pot_plant(solid, v3(1.62, DECK, CZ - 2.12), 0.82, CORAL, rng)
    coil(solid, v3(0.72, DECK, 11.0), 0.17)
    cylinder(solid, v3(0.98, DECK + 0.05, 10.2), v3(0.98, DECK + 0.05, 10.55), 0.022, 0.022, 8, IRON)
    for q in (-0.07, 0.07):
        cylinder(solid, v3(0.98, DECK, 10.375 + q), v3(0.98, DECK + 0.06, 10.375 + q), 0.02, 0.02, 7, IRON)
    for k in (0, 2, 4):
        a, b = V[k - 1] + UP * (EAVE - 0.06), V[k] + UP * (EAVE - 0.06)
        for i in range(7):
            t = (i + 0.5) / 7
            p = a + (b - a) * t
            l = 0.12 + 0.16 * math.sin(math.pi * t) + 0.03 * (i % 2)
            cylinder(solid, p, p - UP * l, 0.004, 0.004, 4, ROPE)
            if i % 2:
                sphere(solid, p - UP * (l + 0.02), 0.03, SHELL, 8, squash=(1, 0.55, 1))
            else:
                float_ball(solid, p - UP * (l + 0.045), 0.04, (CORAL, SEA, hexc('#e9b94f'), SEA)[i // 2])
    emit('lagoonDock', 'glow', 0, glow)
    emit('lagoonDock', 'tri-thatch', 0, thatch, **HARD)
    out(emit, 'lagoonDock', tri_planks=wood, solid=solid, cloth=cloth)
