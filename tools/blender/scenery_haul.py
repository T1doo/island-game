"""大网滩: the big net that is hauled in by many hands, on the sand east of the hamlet. The net itself, its ropes and the
way they move are made in src/game/haul/.

haulBoat     the boat that takes the net out, on two rollers on the sand: 5.6 m along Z, the bow to +Z, keel on y = 0.16
haulPile     the net folded in its stern, in the boat's own coordinates (only there while the net is not in the sea)
haulStake    the post a rope is made fast to: it leans away from the sea (+Z is the sea), the rope leaves it at (0, 0.46, 0.09)
haulPost     the carved post with its little roof; the conch hangs at (0, 1.17, 0.17), the board below the roof looks to +Z
haulConch    the conch: mouthpiece at the origin, the bell along +Z, 0.31 m long
haulBasket   a round basket for the catch, 0.36 m high, standing on the origin
haulFloat    one wooden float, lying along X on its rope, the water line at y = 0
haulCoil     one turn of the rope, lying flat, 0.36 m in radius
"""
import math
import random

import numpy as np
from bay_gate import BRASS, Z3
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import out
from scenery_tower import beam
from skit import DARK, IRON, PAINT_WHITE, ROPE, WARM, lathe, sheet, sphere, torus

TEAL, RUST, CREAM, GOLD, INK = hexc('#2f7f86'), hexc('#c4492f'), hexc('#f3ead6'), hexc('#e2a83a'), hexc('#1d2226')
NET, CORK = hexc('#c9a25a'), hexc('#c98f56')
BAMBOO, BAMBOO_DARK = hexc('#cfa964'), hexc('#a77f43')
L = 5.6


def hull(t):
    """Half beam at the gunwale, half beam at the turn of the bilge, height of the gunwale and of the bottom at t = 0 stern .. 1 bow."""
    wide = 0.86 * (1 - max(0, (t - 0.5) / 0.5) ** 2.4) * (1 - 0.22 * max(0, (0.32 - t) / 0.32) ** 1.6)
    top = 0.78 + 0.42 * max(0, (t - 0.42) / 0.58) ** 2 + 0.16 * max(0, (0.3 - t) / 0.3) ** 1.6
    low = 0.16 + 0.36 * max(0, (t - 0.68) / 0.32) ** 2.1 + 0.05 * max(0, (0.15 - t) / 0.15) ** 2
    return max(wide, 0.035), max(wide * 0.62, 0.012), top, low


def side(t, v, s, off=0.0):
    """On the skin: v = 0 the middle of the bottom, 1 the gunwale."""
    w, b, top, low = hull(t)
    if v < 0.3:
        x, y = b * v / 0.3, low + 0.015 * (v / 0.3) ** 2
    else:
        k = (v - 0.3) / 0.7
        x, y = b + (w - b) * k ** 0.72, low + 0.015 + (top - low - 0.015) * k
    return v3(s * (max(0.004, x) - off * (0.4 + 0.6 * v)), y + off * (1 - v) * 0.9, (t - 0.5) * L)


def boat(emit):
    rng = random.Random(8)
    wood, solid = MB(), MB()
    # ---- the skin in strakes: each a hair further out than the one below, painted above the bilge
    bands = [(0.0, 0.16, shade(TEAL, 0.72)), (0.155, 0.31, shade(TEAL, 0.78)), (0.3, 0.45, TEAL), (0.445, 0.59, shade(TEAL, 1.06)), (0.585, 0.73, TEAL), (0.725, 0.87, CREAM), (0.865, 1.0, RUST)]
    for s in (-1, 1):
        for i, (a, b, col) in enumerate(bands):
            tone = lambda u, v, col=col, i=i: shade(col, 0.93 + 0.07 * math.sin(u * 31 + i * 2.1) * math.sin(u * 7 + i) - 0.1 * (v < 0.02) - 0.16 * max(0, 0.36 - (a + (b - a) * v)))
            P = lambda u, v, s=s, a=a, b=b: side(u, a + (b - a) * v, s) + v3(s * 0.011 * (1 - v), 0, 0)
            sheet(solid, P, 34, 2, tone, flip=s < 0)
            sheet(wood, lambda u, v, s=s, a=a, b=b: side(u, a + (b - a) * v, s, 0.035), 26, 1, shade(WARM, 0.78 + 0.05 * (i % 3)), flip=s > 0)
        # the gunwale, a rubbing strake under it
        pts = [side(t, 1.0, s, 0.012) + UP * 0.012 for t in np.linspace(0, 1, 24)]
        tube(wood, pts, [0.036] * 24, 8, [shade(WARM, 1.02)] * 24, [Z3] * 24, squash=[(1.0, 0.8)] * 24)
        pts = [side(t, 0.862, s, -0.014) for t in np.linspace(0.01, 0.985, 24)]
        tube(wood, pts, [0.017] * 24, 6, [shade(WARM, 0.9)] * 24, [Z3] * 24)
        # ribs
        for t in np.linspace(0.12, 0.84, 9):
            pts = [side(t, v, s, 0.052) for v in np.linspace(0.02, 0.97, 9)]
            tube(wood, pts, [0.02] * 9, 6, [shade(WARM, 0.72)] * 9, [Z3] * 9)
        # the eye that finds the fish: white, a gold ring, the pupil, on a red field
        t, v = 0.845, 0.66
        c, du, dv = side(t, v, s, -0.016), norm(side(t + 0.02, v, s) - side(t - 0.02, v, s)), norm(side(t, v + 0.05, s) - side(t, v - 0.05, s))
        n = norm(np.cross(du, dv)) * (1 if s < 0 else -1)
        n = n if n[0] * s > 0 else -n
        for k, (ru, rv, col, o, sh) in enumerate(((0.2, 0.125, INK, 0.0, 0.05), (0.18, 0.108, CREAM, 0.004, 0.045), (0.088, 0.088, GOLD, 0.008, 0.02), (0.066, 0.066, INK, 0.012, 0.02), (0.018, 0.018, CREAM, 0.016, 0.045))):
            def disc(a, r, ru=ru, rv=rv, o=o, sh=sh):
                x, y = math.cos(a) * ru * r, math.sin(a) * rv * r * (1 - 0.3 * abs(math.cos(a)) ** 3)
                q = side(min(1, t + (x + sh) / L), v + (y + (0.03 if o > 0.014 else 0)) / 0.72, s, -0.02 - o)
                return q
            mid = solid.add(disc(0, 0), n, col, (-1, 0))
            ring = [solid.add(disc(math.tau * j / 26, 1), n, col, (-1, 0)) for j in range(26)]
            for j in range(26):
                q = (mid, ring[j], ring[(j + 1) % 26])
                solid.tri(*(q if (s > 0) else q[::-1]))
    # ---- stem, stern board, keel
    tube(wood, [v3(0, 0.1, -L / 2 + 0.1), v3(0, 0.115, 0), v3(0, 0.13, 0.9), v3(0, 0.24, 1.95), v3(0, 0.44, L / 2 - 0.13), v3(0, 0.7, L / 2 + 0.004), v3(0, 1.36, L / 2 + 0.03)], [0.04, 0.045, 0.045, 0.045, 0.05, 0.05, 0.04], 9, [shade(WARM, 0.8)] * 7, [Z3] * 7)
    torus(solid, (0, 1.29, L / 2 + 0.028), 0.047, 0.012, RUST, 16, 6)
    w, b, top, low = hull(0)
    for k in range(5):
        y0, y1 = low + (top + 0.06 - low) * k / 5, low + (top + 0.06 - low) * (k + 1) / 5
        half = side(0, max(0.05, (k + 0.45) / 5.2), 1)[0]
        box(solid, v3(0, (y0 + y1) / 2, -L / 2 - 0.012), (half + 0.01, (y1 - y0) / 2 - 0.002, 0.022), (shade(TEAL, 0.8), TEAL, TEAL, CREAM, RUST)[k])
    # ---- floor boards and thwarts, a small deck at the bow with a bollard
    for i in range(6):
        x = -0.4 + 0.16 * i
        box(wood, v3(x, 0.27, -0.35), (0.074, 0.011, 1.95 - 0.3 * abs(i - 2.5) * 0.4), shade(WARM, rng.uniform(0.82, 1.0)))
    for z, wd in ((-0.95, 0.13), (0.35, 0.13), (1.35, 0.11)):
        t = z / L + 0.5
        w = side(t, 0.8, 1, 0.05)[0]
        box(wood, v3(0, hull(t)[2] - 0.17, z), (w, 0.018, wd), shade(WARM, 1.0))
        for s in (-1, 1):
            beam(wood, v3(s * (w - 0.1), hull(t)[2] - 0.225, z), v3(s * (w - 0.2), 0.32, z), 0.02, 0.03, DARK)
    for i in range(6):
        z = 1.95 + 0.115 * i
        t = z / L + 0.5
        box(wood, v3(0, hull(t)[2] - 0.045, z), (side(t, 0.96, 1, 0.03)[0], 0.012, 0.054), shade(WARM, 0.9 + 0.05 * (i % 3)))
    z = 2.12
    y = hull(z / L + 0.5)[2]
    cylinder(wood, v3(0, y - 0.1, z), v3(0, y + 0.13, z), 0.036, 0.032, 10, DARK); cylinder(wood, v3(-0.13, y + 0.07, z), v3(0.13, y + 0.07, z), 0.016, 0.016, 8, WARM)
    for k in range(4):
        torus(solid, (0, y - 0.018 + 0.017 * k, z), 0.05, 0.0105, shade(ROPE, 0.84 + 0.07 * (k % 2)), 14, 5)
    # ---- oars on the thwarts, a bailer, a coil
    for s in (-1, 1):
        a, b = v3(s * 0.44, 0.76, -2.0), v3(s * 0.3, 0.99, 1.75)
        cylinder(wood, a, b, 0.024, 0.021, 9, shade(WARM, 1.04))
        d = norm(b - a)
        box(solid, a - d * 0.28, (0.07, 0.012, 0.34), RUST if s > 0 else CREAM, M=rot_y(math.atan2(d[0], d[2])) @ rot_x(-math.asin(d[1])))
        for z in (-0.15,):                                  # tholes with a grommet
            p = side(z / L + 0.5, 1.0, s)
            for o in (-0.055, 0.055):
                cylinder(wood, p + v3(0, -0.05, o), p + v3(0, 0.13, o), 0.011, 0.01, 7, DARK)
    lathe(wood, [(0.1, 0.0), (0.125, 0.16), (0.128, 0.165), (0.114, 0.165), (0.09, 0.02), (0.001, 0.02)], 16, shade(WARM, 0.9), at=(0.22, 0.285, 0.8))
    for k in range(4):
        torus(solid, (-0.2 + 0.01 * k, 0.295 + 0.02 * k, 0.86), 0.16 - 0.01 * (k % 2), 0.0125, shade(ROPE, 0.82 + 0.06 * (k % 3)), 20, 5)
    # ---- two rollers, half sunk into the sand
    for z in (-1.45, 1.05):
        cylinder(wood, v3(-0.95, 0.045, z), v3(0.95, 0.055, z + 0.06), 0.075, 0.066, 11, shade(DARK, 1.2))
        for s in (-1, 1):
            box(wood, v3(s * 0.34, 0.09, z + 0.13), (0.09, 0.05, 0.05), DARK, M=rot_y(0.1 * s))
    out(emit, 'haulBoat', tri_planks=wood, solid=solid)

    # ---- the net, laid in folds in the stern, its floats on one side
    net, solid = MB(), MB()
    for k in range(5):
        y = 0.33 + 0.105 * k
        P = lambda u, v, k=k, y=y: v3((u - 0.5) * (1.16 - 0.08 * k) + 0.02 * math.sin(v * 9 + k), y + 0.09 * math.sin(math.pi * u) ** 0.5 * math.sin(math.pi * v) ** 0.5 + 0.022 * math.sin(u * 19 + k * 2) * math.cos(v * 15 + k), -1.75 + (v - 0.5) * (1.45 - 0.13 * k) + 0.03 * math.sin(u * 7 + k))
        sheet(net, P, 18, 16, lambda u, v, k=k: shade(mix(NET, hexc('#8c7f63'), 0.3), 0.74 + 0.05 * k + 0.16 * math.sin(u * 23 + v * 11 + k)), uv=lambda u, v: (u * 24, v * 26))
    # a body under it, so that one does not look through the heap
    for k in range(2):
        sheet(solid, lambda u, v, k=k: v3((u - 0.5) * (1.1 - 0.2 * k), 0.3 + (0.36 + 0.16 * k) * (math.sin(math.pi * u) * math.sin(math.pi * v)) ** 0.42, -1.75 + (v - 0.5) * (1.36 - 0.28 * k)), 12, 12, shade(NET, 0.5))
    for k in range(13):
        a = 0.4 + k * 0.52
        p = v3(0.34 * math.cos(a) * (1 - 0.02 * k), 0.905 + 0.012 * (k % 3) - 0.06 * abs(math.cos(a)), -1.75 + 0.44 * math.sin(a))
        spindle(solid, p, rot_y(-a + math.pi / 2) @ rot_z(0.15 * math.sin(k * 3)), (CORK, RUST, CORK, CREAM)[k % 4])
    out(emit, 'haulPile', net=net, solid=solid)


def spindle(mb, p, M, col, s=1.0):
    """A turned float along X of M, a groove for the cord at either end."""
    prof = [(0.001, -0.095), (0.02, -0.093), (0.03, -0.078), (0.024, -0.07), (0.038, -0.058), (0.05, -0.03), (0.053, 0.0), (0.05, 0.03), (0.038, 0.058), (0.024, 0.07), (0.03, 0.078), (0.02, 0.093), (0.001, 0.095)]
    n = len(prof)
    lathe(mb, [(r * s, y * s) for r, y in prof], 12, col, at=tuple(p), M=M @ rot_z(math.pi / 2), cols=[shade(col, 0.72 if i in (3, 9) else 1.05 if i == n // 2 else 0.94) for i in range(n)])


def stake(emit):
    wood, solid = MB(), MB()
    d = norm(v3(0, 1, -0.2))
    a, b = v3(0, 0, 0.0) - d * 0.55, d * 0.78
    pts = [a + (b - a) * k for k in (0, 0.35, 0.6, 0.85, 1.0)]
    tube(wood, pts, [0.085, 0.092, 0.088, 0.09, 0.078], 14, [DARK, shade(WARM, 0.75), shade(WARM, 0.9), shade(WARM, 0.96), shade(WARM, 1.05)], [Z3] * 5)
    M = rot_x(-math.atan2(0.2, 1))
    for y in (0.66, 0.7):
        torus(solid, tuple(d * y), 0.09, 0.009, IRON, 20, 5, M=M)
    # the rope takes six turns and leaves towards the sea
    pts = []
    for k in range(97):
        a = math.tau * k / 16
        pts.append(d * (0.3 + 0.0275 * k / 16) + M @ v3(math.sin(a) * 0.104, 0, math.cos(a) * 0.104))
    tube(solid, pts, [0.0145] * len(pts), 7, [shade(ROPE, 0.84 + 0.12 * (k % 2)) for k in range(len(pts))], [Z3] * len(pts))
    # wedges and stones at its foot
    rng = random.Random(4)
    for k in range(7):
        a = k * math.tau / 7 + 0.2
        r = rng.uniform(0.055, 0.085)
        sphere(solid, v3(math.cos(a) * 0.165, 0.012, math.sin(a) * 0.165), r, mix(hexc('#8d8a82'), hexc('#b3ab9b'), rng.random()), 9, squash=(1.1, 0.62, 0.95))
    out(emit, 'haulStake', tri_planks=wood, solid=solid)


def signpost(emit):
    rng = random.Random(12)
    wood, solid, thatch = MB(), MB(), MB()
    box(wood, v3(0, 0.75, 0), (0.068, 1.35, 0.068), shade(WARM, 0.92))
    for s in (-1, 1):                                      # struts in the sand
        beam(wood, v3(s * 0.36, -0.1, 0), v3(s * 0.05, 0.42, 0), 0.026, 0.034, shade(WARM, 0.8))
        beam(wood, v3(0, -0.1, s * 0.36), v3(0, 0.42, s * 0.05), 0.026, 0.034, shade(WARM, 0.76))
    for y in (0.5, 2.0):
        for k in range(4):
            torus(solid, (0, y + 0.024 * k, 0), 0.094, 0.012, shade(ROPE, 0.84 + 0.08 * (k % 2)), 4 * 5, 5)
    # a roof of two courses of shingles on a cross beam
    beam(wood, v3(-0.5, 1.98, 0.02), v3(0.4, 1.98, 0.02), 0.03, 0.036, DARK)
    for s in (-1, 1):
        beam(wood, v3(s * 0.33, 1.98, -0.28), v3(s * 0.33, 1.98, 0.34), 0.022, 0.026, DARK)
        for f in (-1, 1):
            beam(wood, v3(s * 0.33, 1.99, f * 0.3 + 0.03), v3(s * 0.33, 2.2, 0.03), 0.018, 0.024, DARK)
        for row in range(3):
            for i in range(8):
                x = -0.42 + 0.12 * i + rng.uniform(-0.006, 0.006)
                u = 0.36 - 0.115 * row
                box(wood, v3(x, 2.215 - u * 0.62 + 0.008 * row, 0.03 + s * u), (0.056, 0.0085, 0.085), shade(mix(WARM, hexc('#8f8577'), rng.uniform(0.1, 0.7)), rng.uniform(0.75, 0.98)), M=rot_x(s * (0.56 + rng.uniform(-0.02, 0.02))))
    cylinder(wood, v3(-0.47, 2.235, 0.03), v3(0.47, 2.235, 0.03), 0.026, 0.026, 9, shade(WARM, 0.85))
    # the board, framed, hung from the beam on two cords; the lettering is laid on by the game
    box(wood, v3(0, 1.64, 0.1), (0.36, 0.115, 0.014), shade(WARM, 0.62))
    for y in (1.52, 1.76):
        box(wood, v3(0, y, 0.106), (0.385, 0.016, 0.02), shade(WARM, 0.98))
    for s in (-1, 1):
        box(wood, v3(s * 0.37, 1.64, 0.106), (0.016, 0.13, 0.02), shade(WARM, 0.98))
        cylinder(solid, v3(s * 0.29, 1.95, 0.06), v3(s * 0.29, 1.77, 0.106), 0.0065, 0.0065, 6, ROPE, cap=False)
    # a forked peg for the conch
    tube(wood, [v3(0, 1.3, 0.05), v3(0, 1.31, 0.15), v3(0, 1.36, 0.2)], [0.016, 0.014, 0.011], 8, [WARM] * 3, [Z3] * 3)
    # three small floats and a starfish on a cord, for luck
    for k, col in enumerate((RUST, CREAM, TEAL)):
        spindle(solid, v3(-0.46, 1.86 - 0.12 * k, 0.02), rot_z(math.pi / 2), col, 0.6)
    cylinder(solid, v3(-0.46, 1.96, 0.02), v3(-0.46, 1.54, 0.02), 0.004, 0.004, 5, ROPE, cap=False)
    out(emit, 'haulPost', tri_planks=wood, solid=solid)


def conch(emit):
    """A triton's horn: a tube that widens as it winds down the spire, ribbed, brown on cream, its lip turned out."""
    mb = MB()
    TURNS, N = 6.2, 190
    pale, tan, brown, rose = hexc('#f6e7cd'), hexc('#d9a468'), hexc('#8b5230'), hexc('#f0b394')

    def at(k):
        t = k / N
        g = math.exp(3.0 * (t - 1))                      # the size of the shell there
        a = -math.tau * TURNS * (1 - t)
        z = 0.024 + 0.215 * (g ** 0.6 - 0.165) / 0.835
        return a, g, z

    rings = []
    for k in range(N + 1):
        a, g, z = at(k)
        lip = max(0.0, (k - (N - 9)) / 9)
        r, R = 0.055 * g * (1 + 0.28 * lip * lip), 0.04 * g
        o = v3(math.cos(a), math.sin(a), 0)
        c = o * R + v3(0, 0, z)
        rib = 1 + 0.05 * math.cos(a * 9)
        row = []
        for j in range(17):
            b = math.tau * j / 16
            d = o * math.cos(b) * 0.92 + v3(0, 0, 1) * math.sin(b) * (1.35 + 0.35 * lip)
            groove = 1 + 0.03 * math.cos(b * 8)
            p = c + d * r * rib * groove
            spot = 0.5 + 0.5 * math.sin(a * 5 + math.sin(b * 3) * 1.4)
            col = mix(mix(pale, tan, 0.35 + 0.35 * math.sin(b * 5)), brown, min(1, max(0, spot - 0.35) * 1.7) * (1 - 0.8 * lip))
            row.append(mb.add(p, norm(d), mix(col, rose, lip * 0.5), (-1, 0)))
        rings.append(row)
    for a, b in zip(rings, rings[1:]):
        for j in range(16):
            mb.quad(a[j], b[j], b[j + 1], a[j + 1])
    # the lip's edge and the rosy inside, going back a quarter turn
    prev = rings[-1]
    for q in range(1, 9):
        k = N - q * 1.4
        a, g, z = at(k)
        r, R = 0.055 * g * (0.98 - 0.075 * q), 0.04 * g
        o = v3(math.cos(a), math.sin(a), 0)
        c = o * R + v3(0, 0, z)
        row = [mb.add(c + (o * math.cos(math.tau * j / 16) * 0.92 + v3(0, 0, 1) * math.sin(math.tau * j / 16) * (1.5 - 0.02 * q)) * r, -norm(o * math.cos(math.tau * j / 16) + v3(0, 0, 1) * math.sin(math.tau * j / 16)), shade(mix(rose, hexc('#e8876d'), q / 8), 1 - 0.06 * q), (-1, 0)) for j in range(17)]
        for j in range(16):
            mb.quad(prev[j], row[j], row[j + 1], prev[j + 1])
        prev = row
    # the mouthpiece of brass and a red cord
    lathe(mb, [(0.0085, 0.0), (0.012, -0.002), (0.013, 0.004), (0.0095, 0.012), (0.0085, 0.03), (0.013, 0.036)], 14, BRASS, M=rot_x(math.pi / 2))
    torus(mb, (0, 0, 0.034), 0.0135, 0.003, RUST, 14, 5, M=rot_x(math.pi / 2)); torus(mb, (0, 0, 0.04), 0.0145, 0.003, RUST, 14, 5, M=rot_x(math.pi / 2))
    out(emit, 'haulConch', solid=mb)


def basket(emit):
    solid = MB()
    R = lambda y: 0.21 + 0.07 * math.sin(math.pi * min(1, y / 0.36) * 0.62)
    n, rows = 44, 15
    # woven: the strands go over and under the stakes, the other way round in the next row
    for i in range(rows):
        y = 0.018 + 0.34 * i / (rows - 1)
        col = shade(BAMBOO if i not in (4, 10) else hexc('#8c5a34'), 0.9 + 0.08 * (i % 2))
        pts = [v3(math.cos(math.tau * k / n) * (R(y) + 0.0065 * (-1) ** (k + i)), y, math.sin(math.tau * k / n) * (R(y) + 0.0065 * (-1) ** (k + i))) for k in range(n + 1)]
        tube(solid, pts, [0.0125] * (n + 1), 5, [shade(col, 1 + 0.09 * (-1) ** (k + i)) for k in range(n + 1)], [Z3] * (n + 1), cap=False, start_normal=UP, squash=[(1.0, 0.42)] * (n + 1))
    for k in range(n // 2):
        a = math.tau * (k * 2 + 0.5) / n
        tube(solid, [v3(math.cos(a) * R(y), y, math.sin(a) * R(y)) for y in (0.0, 0.12, 0.24, 0.365)], [0.0055] * 4, 4, [BAMBOO_DARK] * 4, [Z3] * 4)
    for y, r, c in ((0.365, 0.0165, BAMBOO), (0.012, 0.015, BAMBOO_DARK)):
        torus(solid, (0, y, 0), R(min(y, 0.36)), r, c, 36, 6)
    for k in range(18):                                     # the rim is bound
        a = math.tau * k / 18
        torus(solid, (math.cos(a) * R(0.36), 0.365, math.sin(a) * R(0.36)), 0.0185, 0.0038, BAMBOO_DARK, 9, 4, M=rot_y(-a) @ rot_x(math.pi / 2))
    lathe(solid, [(0.2, 0.012), (0.001, 0.016)], 24, shade(BAMBOO_DARK, 0.85))
    lathe(solid, [(0.215, 0.35), (0.205, 0.1), (0.19, 0.022)], 24, shade(BAMBOO_DARK, 0.55))
    for s in (-1, 1):
        tube(solid, [v3(s * (R(0.36) + 0.004), 0.35, 0.075), v3(s * (R(0.36) + 0.04), 0.42, 0.055), v3(s * (R(0.36) + 0.052), 0.445, 0), v3(s * (R(0.36) + 0.04), 0.42, -0.055), v3(s * (R(0.36) + 0.004), 0.35, -0.075)], [0.0115] * 5, 7, [shade(ROPE, 0.9 + 0.1 * (k % 2)) for k in range(5)], [Z3] * 5)
    out(emit, 'haulBasket', solid=solid)


def build_haul(emit):
    boat(emit); stake(emit); signpost(emit); conch(emit); basket(emit)
    one = MB()
    spindle(one, v3(0, 0.005, 0), np.eye(3), PAINT_WHITE, 1.25)       # tinted in the game
    out(emit, 'haulFloat', paint=one)
    one = MB()
    pts = [v3(math.cos(math.tau * k / 40) * 0.36, 0.014 + 0.004 * math.sin(k * 0.9), math.sin(math.tau * k / 40) * 0.36) for k in range(41)]
    tube(one, pts, [0.0155] * 41, 6, [shade(ROPE, 0.84 + 0.12 * (k % 2)) for k in range(41)], [Z3] * 41, cap=False, start_normal=UP)
    out(emit, 'haulCoil', solid=one)
