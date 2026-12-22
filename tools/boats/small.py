"""The sailing dinghy, the ship's jetty and gangway, channel buoys, race marks and the gunnery target."""
import math

import numpy as np
from bkit import (UP, ball, beam, box, face, grid, hexc, lathe, line, norm, quadpanel, ring, rot_x, rot_y, rot_z, shade, sweep, tube, v3)
from ship import BRASS, CANVAS, DARKW, GOLD, IRON, IVORY, NAVY, OAK, PALE, RED, ROPE, SPAR, TAR, TEAK, barrel, coil, crate, lantern

WHITE = (1, 1, 1)


# ------------------------------------------------------------------ dinghy: 4.8 m, +Z bow, y = 0 at the waterline
def d_half(t, y):
    """Half breadth at t (0 stern .. 1 bow) and height share y (0 keel .. 1 gunwale)."""
    b = 0.74 + 0.22 * math.sin(math.pi * min(1, t * 1.15 + 0.12)) if t < 0.62 else 0.0
    if t >= 0.62:
        u = (t - 0.62) / 0.38
        b = (0.74 + 0.22 * math.sin(math.pi * min(1, 0.62 * 1.15 + 0.12))) * (1 - u ** 2.1) ** 0.8
    return b * (1 - (1 - y) ** (2.6 - 1.1 * t)) ** (0.62 + 0.35 * t)


def d_point(t, y, side, inset=0.0):
    keel = -0.24 + 0.3 * max(0, t - 0.55) ** 2 / 0.2025 * 0.8 + 0.1 * max(0, 0.35 - t)
    top = 0.46 + 0.16 * (t * 1.0) ** 2 + 0.03 * (1 - t) ** 2
    z = -2.3 + 4.62 * t + 0.22 * y * max(0, t - 0.8) / 0.2 - 0.1 * y * max(0, 0.1 - t) / 0.1
    return v3(side * max(0.0, d_half(t, y) - inset), keel + (top - keel) * y, z)


def dinghy(P):
    P.asset = 'dinghy'
    T = [i / 26 for i in range(27)]
    Y = [0, 0.08, 0.2, 0.34, 0.5, 0.68, 0.84, 1.0]

    def nrm(side, sign):
        def f(i, j):
            t, y = min(T[i], 0.995), Y[j]
            a = d_point(min(1, t + 0.01), y, side) - d_point(max(0, t - 0.01), y, side)
            b = d_point(t, min(1, y + 0.02), side) - d_point(t, max(0, y - 0.02), side)
            n = norm(np.cross(b, a)) * side * sign
            return n
        return f
    for side in (1, -1):
        out = [[d_point(t, y, side) for y in Y] for t in T]
        grid(P, 'tint', out[:], lambda i, j: IVORY if Y[j] < 0.36 else WHITE, nrm=nrm(side, 1))
        ins = [[d_point(t, y, side, 0.035) + UP * 0.02 for y in Y] for t in T[:-1]]
        grid(P, 'wood', ins, OAK, nrm=nrm(side, -1), uv=lambda i, j: (T[i] * 4.6, Y[j] * 0.9))
        # clinker lands: three fine strakes standing proud of the skin
        for y in (0.42, 0.6, 0.8):
            pts = [d_point(t, y, side) + v3(side * 0.004, 0, 0) for t in T[:-1]]
            sweep(P, 'tint', pts, [(-0.006, -0.012), (0.012, -0.012), (0.004, 0.02), (-0.006, 0.02)] if side > 0 else [(0.006, -0.012), (-0.012, -0.012), (-0.004, 0.02), (0.006, 0.02)], shade(WHITE, 0.94))
        gun = [d_point(t, 1.0, side) for t in T]
        sweep(P, 'wood', gun, [(-0.045, -0.02), (-0.045, 0.015), (-0.03, 0.028), (0.03, 0.028), (0.045, 0.012), (0.045, -0.025)], TEAK)
        rub = [d_point(t, 0.93, side) + v3(side * 0.012, 0, 0) for t in T[:-1]]
        tube(P, 'rope', rub, 0.022, 6, CANVAS, cap=False)
        # side benches and their fronts
        n = 9
        for i in range(n):
            t0, t1 = 0.065 + 0.5 * i / n, 0.065 + 0.5 * (i + 1) / n
            a, b = d_point(t0, 0.84, side, 0.05), d_point(t1, 0.84, side, 0.05)
            m = P.mb('wood')
            q = [v3(side * 0.42, 0.33, a[2]), v3(side * 0.42, 0.33, b[2]), v3(b[0], 0.33, b[2]), v3(a[0], 0.33, a[2])]
            face(m, [m.add(p, UP, TEAK, (p[2], p[0])) for p in q])
            face(m, [m.add(p - UP * 0.03, -UP, TEAK, (p[2], p[0])) for p in q])
        beam(P, 'wood', v3(side * 0.42, 0.315, -2.1), v3(side * 0.42, 0.315, 0.28), 0.018, 0.028, TEAK)
        for z in (-1.7, -0.9, -0.1):
            box(P, 'wood', v3(side * 0.46, 0.15, z), (0.03, 0.16, 0.02), OAK)
        # shroud and chain plate, fairlead, cleat
        cp = d_point(0.62, 1.0, side)
        line(P, cp + UP * 0.02, v3(side * 0.03, 5.1, 0.98), 0.007, IRON, kind='iron', sides=5)
        box(P, 'iron', cp + v3(side * 0.03, -0.06, 0), (0.008, 0.07, 0.02), IRON)
        cl = d_point(0.12, 1.0, side) + UP * 0.05
        beam(P, 'brass', cl + v3(0, 0, -0.07), cl + v3(0, 0, 0.07), 0.012, 0.012, BRASS)
        # hiking strap
        beam(P, 'cloth', v3(side * 0.2, 0.2, -1.6), v3(side * 0.24, 0.2, 0.05), 0.03, 0.006, RED)
    # floorboards
    for i in range(7):
        x = -0.36 + 0.12 * i
        box(P, 'wood', v3(x, 0.05, -0.55), (0.054, 0.011, 1.62), OAK, ch=0.004)
    # transom
    rows = [[d_point(0, y, 1) * v3(k, 1, 1) for k in (-1, -0.5, 0, 0.5, 1)] for y in Y]
    grid(P, 'wood', rows, TEAK, nrm=lambda i, j: v3(0, 0, -1), uv=lambda i, j: (rows[i][j][0], rows[i][j][1]))
    grid(P, 'wood', [[p + v3(0, 0, 0.045) for p in r] for r in rows], TEAK, nrm=lambda i, j: v3(0, 0, 1), uv=lambda i, j: (rows[i][j][0], rows[i][j][1]))
    beam(P, 'wood', d_point(0, 1, 1) + v3(0, 0.01, 0.02), d_point(0, 1, -1) + v3(0, 0.01, 0.02), 0.035, 0.022, TEAK)
    # foredeck with its king plank and coaming
    F = [0.68, 0.74, 0.8, 0.86, 0.92, 0.97, 1.0]
    deck = [[d_point(t, 1.0, 1) * v3(k, 1, 1) + UP * (0.012 + 0.04 * (1 - k * k) * (1 - t) * 3) for k in (-1, -0.66, -0.33, 0, 0.33, 0.66, 1)] for t in F]
    grid(P, 'deck', deck, PALE, uv=lambda i, j: (deck[i][j][2], deck[i][j][0]), nrm=lambda i, j: UP)
    beam(P, 'wood', deck[0][0] + UP * 0.02, deck[0][3] + UP * 0.03, 0.02, 0.05, TEAK); beam(P, 'wood', deck[0][3] + UP * 0.03, deck[0][6] + UP * 0.02, 0.02, 0.05, TEAK)
    # thwart, centreboard case and board
    box(P, 'wood', v3(0, 0.33, 0.42), (0.84, 0.018, 0.13), TEAK)
    box(P, 'wood', v3(0, 0.2, -0.1), (0.035, 0.16, 0.48), OAK)
    box(P, 'paint', v3(0, -0.6, -0.1), (0.018, 0.4, 0.22), IVORY, R=rot_x(-0.18))
    beam(P, 'wood', v3(0, -0.25, -2.2), v3(0, -0.22, 1.2), 0.03, 0.045, TEAK)
    # mast, spreaders, forestay, bailer, coiled painter
    lathe(P, 'spar', [(0.0, -0.1), (0.05, -0.1), (0.05, 0.5), (0.045, 3.5), (0.03, 5.9), (0.0, 5.92)], 10, SPAR, at=v3(0, 0.1, 0.98))
    ring(P, 'brass', v3(0, 0.62, 0.98), 0.055, 0.012, BRASS, 14, 5)
    line(P, v3(0, 0.66, 2.36), v3(0, 5.1, 1.0), 0.007, IRON, kind='iron', sides=5)
    ball(P, 'brass', v3(0, 6.05, 0.98), 0.03, BRASS, 8, 6)
    lathe(P, 'paint', [(0.0, 0), (0.09, 0), (0.12, 0.2), (0.105, 0.2), (0.08, 0.02), (0, 0.02)], 12, RED, at=v3(0.26, 0.07, -1.75))
    coil(P, v3(-0.22, 0.07, -1.85), 0.13, 2)
    P.asset = 'dinghy_boom'      # origin at the gooseneck; the boom points aft (-Z) when it is amidships
    tube(P, 'spar', [v3(0, 0, -0.05), v3(0, 0, -1.4), v3(0, 0, -2.72)], [0.03, 0.036, 0.026], 9, SPAR)
    for z in (-0.06, -2.7):
        ring(P, 'brass', v3(0, 0, z), 0.034, 0.008, BRASS, 10, 5, M=rot_x(math.pi / 2))
    lathe(P, 'wood', [(0, -0.05), (0.035, -0.04), (0.035, 0.04), (0, 0.05)], 8, DARKW, at=v3(0, -0.08, -1.55), R=rot_z(math.pi / 2))
    P.asset = 'dinghy_rudder'    # origin at the top of the transom, on the hinge
    grid(P, 'wood', [[v3(0.014, y, -0.06 - w * k) for k in (0, 1)] for y, w in ((0.1, 0.12), (-0.25, 0.16), (-0.6, 0.24), (-1.05, 0.2))], TEAK, nrm=lambda i, j: v3(1, 0, 0), uv=lambda i, j: (i * 0.35, j * 0.2))
    grid(P, 'wood', [[v3(-0.014, y, -0.06 - w * k) for k in (0, 1)] for y, w in ((0.1, 0.12), (-0.25, 0.16), (-0.6, 0.24), (-1.05, 0.2))], TEAK, nrm=lambda i, j: v3(-1, 0, 0), uv=lambda i, j: (i * 0.35, j * 0.2))
    box(P, 'wood', v3(0, 0.08, -0.12), (0.03, 0.1, 0.08), TEAK)
    tube(P, 'wood', [v3(0, 0.15, -0.16), v3(0, 0.19, 0.3), v3(0, 0.24, 0.98)], [0.026, 0.022, 0.016], 8, OAK)
    ball(P, 'wood', v3(0, 0.243, 1.0), 0.026, OAK, 8, 6)


# ------------------------------------------------------------------ jetty (deck top at y = 0; the module runs from z = 0 to 6)
def planks(P, x0, x1, z0, z1, y=0.0, w=0.2):
    n = int(round((z1 - z0) / w))
    rng = np.random.default_rng(int(abs(x0 * 7 + z1 * 13)) + 3)
    for i in range(n):
        z = z0 + (i + 0.5) * (z1 - z0) / n
        e = rng.uniform(-0.05, 0.05, 2)
        box(P, 'wood', v3((x0 + x1) / 2 + (e[0] + e[1]) / 2, y - 0.03 + rng.uniform(-0.005, 0.004), z), ((x1 - x0) / 2 + (e[0] - e[1]) / 2, 0.03, (z1 - z0) / n / 2 - 0.009),
            [PALE, hexc('#c39a66'), hexc('#b98f60')][int(rng.integers(3))], R=rot_y(rng.uniform(-0.006, 0.006)), ch=0.01, vary=0.18)


def pile(P, x, z, top, r=0.14, foot=-7.5):
    tube(P, 'wood', [v3(x, foot, z), v3(x, -1.3, z), v3(x, top, z)], [r * 1.08, r * 1.04, r], 12, hexc('#8a6a48'))
    lathe(P, 'paint', [(r * 1.04, top - 0.1), (r * 1.1, top - 0.08), (r * 1.1, top + 0.02), (0.0, top + 0.09)], 12, IVORY, at=v3(x, 0, z))
    if top > 0.5:
        for k in range(4):
            ring(P, 'rope', v3(x, top - 0.36 + 0.045 * k, z), r + 0.012, 0.024, ROPE, 14, 5)


def rope_rail(P, a, b, sag=0.16, r=0.022):
    pts = [np.array(a) * (1 - t) + np.array(b) * t - UP * sag * 4 * t * (1 - t) for t in [i / 10 for i in range(11)]]
    tube(P, 'rope', pts, r, 6, ROPE, cap=False)


def jetty(P):
    W = 1.3
    P.asset = 'jetty_bay'
    planks(P, -W, W, 0, 6)
    for x in (-0.95, 0, 0.95):
        beam(P, 'wood', v3(x, -0.17, 0), v3(x, -0.17, 6), 0.06, 0.1, hexc('#7d5c3c'))
    for z in (1.0, 4.0):
        beam(P, 'wood', v3(-W - 0.25, -0.34, z), v3(W + 0.25, -0.34, z), 0.08, 0.09, hexc('#7d5c3c'))
        for s in (-1, 1):
            pile(P, s * (W + 0.12), z, 0.98)
        beam(P, 'wood', v3(-W - 0.1, -0.5, z + 0.12), v3(W + 0.1, -2.3, z + 0.12), 0.035, 0.07, hexc('#7d5c3c'))
        beam(P, 'wood', v3(W + 0.1, -0.5, z - 0.12), v3(-W - 0.1, -2.3, z - 0.12), 0.035, 0.07, hexc('#7d5c3c'))
    for s in (-1, 1):
        x = s * (W + 0.12)
        for y, sag in ((0.82, 0.16), (0.45, 0.14)):
            rope_rail(P, v3(x, y, 1.0), v3(x, y, 4.0), sag); rope_rail(P, v3(x, y, 4.0), v3(x, y, 7.0), sag)
    P.asset = 'jetty_lamp'       # stands on a pile's head: origin on the deck beside it
    lathe(P, 'paint', [(0.09, 0), (0.09, 0.06), (0.055, 0.1), (0.045, 1.0), (0.04, 2.3), (0.06, 2.34), (0.0, 2.36)], 10, NAVY)
    tube(P, 'paint', [v3(0, 2.3, 0), v3(0.12, 2.52, 0), v3(0.34, 2.56, 0), v3(0.46, 2.44, 0)], 0.022, 7, NAVY)
    ball(P, 'gilt', v3(0, 2.4, 0), 0.05, GOLD, 8, 6)
    lantern(P, v3(0.46, 2.12, 0), 0.15)
    # head: a broad landing the gangway stands on; z 0 (joins the walk) .. 5.4 (the ship's side)
    P.asset = 'jetty_head'
    H = 6.0
    planks(P, -H, H, 0, 5.4)
    for z in (0.35, 1.9, 3.5, 5.05):
        beam(P, 'wood', v3(-H, -0.17, z), v3(H, -0.17, z), 0.07, 0.1, hexc('#7d5c3c'))
    for x in (-5.7, -2.0, 2.0, 5.7):
        beam(P, 'wood', v3(x, -0.36, 0.1), v3(x, -0.36, 5.3), 0.09, 0.09, hexc('#7d5c3c'))
        for z in (0.1, 5.35):
            pile(P, x, z, 0.98 if z < 1 and abs(x) > 3 else 0.32 if z > 1 else -0.1, 0.17)
        beam(P, 'wood', v3(x + 0.12, -0.5, 0.2), v3(x + 0.12, -2.6, 5.2), 0.04, 0.08, hexc('#7d5c3c'))
    for s in (-1, 1):
        rope_rail(P, v3(s * 5.7, 0.82, 0.1), v3(s * 1.42, 0.82, -1.9 + 2.0), 0.24)
        for y in (0.82, 0.45):
            rope_rail(P, v3(s * 5.7, y, 0.1), v3(s * 5.85, y, 2.7), 0.12); rope_rail(P, v3(s * 5.85, y, 2.7), v3(s * 5.7, y, 4.6), 0.1)
        pile(P, s * 5.85, 2.7, 0.98, 0.12)
        # mooring bollards with a turn of rope, fenders on the outer face
        b = v3(s * 4.6, 0, 4.75)
        lathe(P, 'iron', [(0.17, 0), (0.17, 0.04), (0.1, 0.09), (0.09, 0.28), (0.15, 0.34), (0.14, 0.42), (0, 0.45)], 12, IRON, at=b)
        for k in range(3):
            ring(P, 'rope', b + UP * (0.13 + 0.045 * k), 0.115, 0.026, ROPE, 14, 5)
        coil(P, b + v3(-s * 0.55, 0, -0.1), 0.24)
    for x in (-3.8, 0.0, 3.8):
        lathe(P, 'cloth', [(0, -0.55), (0.12, -0.5), (0.15, -0.35), (0.15, 0.25), (0.12, 0.4), (0, 0.45)], 12, RED if x else IVORY, at=v3(x, -0.6, 5.55))
        line(P, v3(x, -0.18, 5.55), v3(x, -0.02, 5.4), 0.014, ROPE)
    barrel(P, v3(-5.0, 0, 1.0), 0.32, 0.86, solid=False); barrel(P, v3(-4.3, 0, 0.75), 0.3, 0.8, solid=False)
    crate(P, v3(4.75, 0, 1.05), (0.42, 0.34, 0.4), 0.15, solid=False); crate(P, v3(3.85, 0, 0.8), (0.3, 0.24, 0.3), -0.2, solid=False); crate(P, v3(4.75, 0.68, 1.0), (0.28, 0.2, 0.26), 0.5, solid=False)
    # a board telling what lies here; the writing is painted by the game
    for x in (2.05, 3.35):
        box(P, 'wood', v3(x, 0.95, 0.35), (0.05, 0.95, 0.05), TEAK)
    box(P, 'wood', v3(2.7, 1.5, 0.35), (0.72, 0.4, 0.03), DARKW)
    for dy in (-0.42, 0.42):
        beam(P, 'gilt', v3(1.96, 1.5 + dy, 0.35), v3(3.44, 1.5 + dy, 0.35), 0.03, 0.045, GOLD)
    P.asset = 'gangway'          # origin at the lower end; runs 5.2 m towards +Z, rising 1.95 m
    L, H = 5.2, 1.95
    a = math.atan2(H, L)
    n = 22
    for i in range(n):
        t = (i + 0.5) / n
        box(P, 'wood', v3(0, H * t + 0.02, L * t), (0.5, 0.02, L / n / 2 - 0.006), PALE, R=rot_x(-a), ch=0.008, vary=0.15)
        if i % 2:
            box(P, 'wood', v3(0, H * t + 0.055, L * t), (0.44, 0.015, 0.02), TEAK, R=rot_x(-a), ch=0.005)
    for s in (-1, 1):
        beam(P, 'wood', v3(s * 0.5, -0.06, 0), v3(s * 0.5, H - 0.06, L), 0.035, 0.09, TEAK)
        tops = []
        for i in range(5):
            t = 0.03 + 0.94 * i / 4
            p = v3(s * 0.5, H * t, L * t)
            tube(P, 'brass', [p, p + UP * 0.95], 0.018, 7, BRASS)
            ball(P, 'brass', p + UP * 0.97, 0.03, BRASS, 8, 6)
            tops.append(p + UP * 0.9)
        for p, q in zip(tops, tops[1:]):
            rope_rail(P, p, q, 0.07, 0.018); rope_rail(P, p - UP * 0.42, q - UP * 0.42, 0.06, 0.014)


# ------------------------------------------------------------------ marks on the water
def marks(P):
    P.asset = 'buoy'              # channel buoy, tinted red or green; floats at y = 0
    lathe(P, 'tint', [(0.0, -0.5), (0.5, -0.45), (0.72, -0.2), (0.75, 0.12), (0.7, 0.28), (0.0, 0.34)], 20, WHITE)
    ring(P, 'rubber', v3(0, 0.02, 0), 0.75, 0.07, hexc('#23262b'), 24, 7)
    for j in range(4):
        a = math.tau * (j + 0.5) / 4
        d = v3(math.cos(a), 0, math.sin(a))
        tube(P, 'tint', [d * 0.5 + UP * 0.3, d * 0.2 + UP * 2.0], 0.032, 7, WHITE)
        d2 = v3(math.cos(a + math.pi / 2), 0, math.sin(a + math.pi / 2))
        for u, w in ((0.35, 0), (0.7, 0)):
            tube(P, 'tint', [d * (0.5 - 0.3 * u) + UP * (0.3 + 1.7 * u), d2 * (0.5 - 0.3 * u) + UP * (0.3 + 1.7 * u)], 0.02, 5, WHITE)
    lathe(P, 'tint', [(0.0, 1.98), (0.26, 2.0), (0.26, 2.05), (0.0, 2.06)], 14, WHITE)
    lathe(P, 'glow', [(0.1, 2.08), (0.12, 2.2), (0.08, 2.32), (0.0, 2.36)], 12, hexc('#ffe6a8'))
    for j in range(4):
        a = math.tau * j / 4
        tube(P, 'iron', [v3(math.cos(a) * 0.15, 2.05, math.sin(a) * 0.15), v3(math.cos(a) * 0.13, 2.36, math.sin(a) * 0.13), v3(0, 2.45, 0)], 0.01, 4, IRON)
    P.asset = 'racemark'          # inflatable race mark with a pennant pole
    prof = [(0.0, -0.35), (0.45, -0.34), (0.62, -0.18), (0.66, 0.1), (0.62, 0.5), (0.5, 0.95), (0.33, 1.3), (0.14, 1.48), (0.0, 1.52)]
    lathe(P, 'tint', prof, 22, WHITE)
    for y, r in ((0.42, 0.645), (0.86, 0.54)):
        ring(P, 'paint', v3(0, y, 0), r, 0.03, IVORY, 24, 6)
    for j in range(4):
        a = math.tau * j / 4
        d = v3(math.cos(a), 0, math.sin(a))
        ring(P, 'rope', d * 0.68 + UP * 0.12, 0.07, 0.012, ROPE, 10, 4, M=rot_y(-a) @ rot_z(math.pi / 2))
    tube(P, 'iron', [v3(0, 1.45, 0), v3(0, 2.7, 0)], 0.018, 6, IVORY)
    ball(P, 'brass', v3(0, 2.73, 0), 0.03, BRASS, 8, 6)
    P.asset = 'target'            # raft with a painted board to shoot at
    for s in (-1, 1):
        for z in (-0.75, 0.75):
            barrel(P, v3(s * 0.95, 0.0, z - 0.45), 0.3, 0.9, R=rot_x(math.pi / 2), solid=False)
    planks(P, -1.4, 1.4, -1.3, 1.3, 0.42, 0.26)
    for z in (-0.75, 0.75):
        beam(P, 'wood', v3(-1.4, 0.32, z), v3(1.4, 0.32, z), 0.05, 0.05, TEAK)
    P.asset = 'target_board'      # hinged at the raft's deck
    for x in (-0.7, 0.7):
        box(P, 'wood', v3(x, 1.1, 0.06), (0.05, 1.1, 0.05), TEAK)
    for i in range(6):
        box(P, 'wood', v3(-0.9 + 0.36 * i, 1.35, 0), (0.17, 0.95, 0.025), PALE, vary=0.15)
    for sgn in (-1, 1):
        for k, (r, c) in enumerate(((0.8, RED), (0.6, IVORY), (0.4, RED), (0.2, IVORY))):
            m = P.mb('paint')
            z = sgn * (0.028 + 0.003 * k)
            ids = [m.add(v3(r * math.cos(math.tau * j / 28), 1.35 + r * math.sin(math.tau * j / 28), z), v3(0, 0, sgn), c) for j in range(28)]
            face(m, ids)
    P.asset = 'shot'
    ball(P, 'iron', v3(0, 0, 0), 0.085, IRON, 12, 8)


def build(P):
    dinghy(P)
    jetty(P)
    marks(P)
