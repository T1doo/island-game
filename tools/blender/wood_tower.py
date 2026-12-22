"""The watchtower on the north-east shoulder: squared timber on piers of dressed stone, stairs winding up inside it, a
look-out under a shingled roof with upturned corners, and a little gate towards the trail. Also the ship's bell that hangs in it.

The game relies on the measures (src/world/Tower.ts, Landmarks.watchtower, Sites): origin in the middle of the foot
platform, which lies level with the trail; deck at DECK; gangway on the -X side at z = -1.95; cable tie at
(2.3, DECK + 2.4, 0) behind the gap in the +X railing; lanterns at y 2.55, 5, 7.45 and DECK + 2; seat at (2.35, 0.45, -2).
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD
from scenery_tower import BASE, CORNERS, DECK, FLIGHT, FLIGHTS, GOLD, HALF, IN, LEG, OUT, beam
from skit import DARK, IRON, PAINT_WHITE, RED, ROPE, WARM, lathe, rope, sheet, sphere, torus
from wood_kit import OLD, bolt, coil_round, fern
from wood_treehouse import lantern

GROUND = (-3.17, -1.33, -2.53, -4.34)      # how far under the platform the rock lies at each leg
TOP = DECK + 2.42
R0, R1, RISE, EAVE = 3.85, 0.5, 2.35, TOP - 0.42
COPPER = hexc('#3f6f6a')


def side(c):
    """Unit step along face c, and the way it looks."""
    a, b = CORNERS[c % 4], CORNERS[(c + 1) % 4]
    return v3((b[0] - a[0]) / 2, 0, (b[1] - a[1]) / 2), v3((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2)


def P(c, y, r=LEG):
    return v3(CORNERS[c % 4][0] * r, y, CORNERS[c % 4][1] * r)


def newel(mb, p, h=1.0, w=0.052):
    """A railing post with a turned bud on top, like the stone ones along the trail."""
    p = np.array(p, float)
    box(mb, p + UP * (h + 0.04) / 2, (w, (h + 0.04) / 2, w), shade(DARK, 1.45), ch=0.009)
    box(mb, p + UP * (h + 0.052), (w + 0.014, 0.014, w + 0.014), shade(WARM, 0.95), ch=0.005)
    lathe(mb, [(0.028, 0.0), (0.05, 0.045), (0.054, 0.075), (0.036, 0.115), (0.0, 0.146)], 8, shade(WARM, 0.98), at=p + UP * (h + 0.062))


def balustrade(mb, a, b, posts=(True, True), step=0.155, h=0.98):
    """Handrail, a frieze of small lozenges under it and slender bars, along a line that may climb. a, b: points on the floor."""
    a, b = np.array(a, float), np.array(b, float)
    flat = (b - a) * v3(1, 0, 1)
    L = float(np.linalg.norm(flat))
    beam(mb, a + UP * h, b + UP * h, 0.044, 0.026, shade(WARM, 0.98), ch=0.011)
    for y, hw, hh in ((h - 0.19, 0.02, 0.017), (0.13, 0.024, 0.026)):
        beam(mb, a + UP * y, b + UP * y, hw, hh, shade(WARM, 0.8), ch=0)
    n = max(2, round(L / step))
    for i in range(1, n):
        p = a + (b - a) * i / n
        box(mb, p + UP * (0.13 + h - 0.19) / 2, (0.0115, (h - 0.32) / 2, 0.0115), shade(WARM, 0.84 + 0.12 * ((i * 7) % 3) / 2), M=rot_y(-math.atan2(flat[2], flat[0])), ch=0)
    k = max(1, round(L / 0.46))
    M = rot_y(-math.atan2(flat[2], flat[0])) @ rot_z(math.pi / 4)
    for i in range(k):
        box(mb, a + (b - a) * (i + 0.5) / k + UP * (h - 0.1), (0.042, 0.042, 0.011), shade(WARM, 1.02), M=M, ch=0)
    for end, on in ((a, posts[0]), (b, posts[1])):
        if on:
            newel(mb, end)


def piers(stone, moss, rng):
    """Under every leg a pier of hewn blocks that stands in the slope."""
    for c in range(4):
        g, y, k = GROUND[c], GROUND[c] + 0.62, 0
        at = P(c, 0)
        box(stone, at + UP * (y - 0.07), (0.33, 0.07, 0.33), (0.86, 0.86, 0.84), ch=0.022)
        y -= 0.14
        while y > g - 1.5:
            h, r = 0.34, 0.42 + 0.045 * k
            along = k % 2
            for s in (-1, 1):
                w = r * (0.5 + 0.06 * rng.uniform(-1, 1))
                q = v3(s * (r - w), 0, 0) if along else v3(0, 0, s * (r - w))
                hw = (w - 0.006, h / 2 - 0.005, r) if along else (r, h / 2 - 0.005, w - 0.006)
                t = rng.uniform(0.7, 0.86)
                box(stone, at + q + UP * (y - h / 2), hw, (t, t, t * 0.97), M=rot_y(rng.uniform(-0.012, 0.012)), ch=0.02)
            y -= h
            k += 1
        for i in range(3):
            a = rng.uniform(0, math.tau)
            fern(moss, rng, at + v3(math.cos(a) * 0.62, g + 0.02, math.sin(a) * 0.62), rng.uniform(0.35, 0.5), 7)


def roof(wood, solid, rng):
    """Four slopes that steepen towards the top and turn up at the corners."""
    Y = lambda q: EAVE + RISE * ((R0 - q) / (R0 - R1)) ** 1.22
    full = R0 + 0.06

    def S(c):
        d, o = side(c)

        def surf(u, q):                                             # u: -1 .. 1 between the hips, q: metres out from the middle
            e = max(0.0, (min(q, full) - R1) / (full - R1))
            up = 0.46 * abs(u) ** 5 * e ** 2.2
            r = q + 0.2 * abs(u) ** 5 * e ** 2.2                    # the corners also reach further out
            return o * r + d * u * r + UP * (Y(min(R0, max(R1, q))) + up)
        return surf
    rows = 15
    for c in range(4):
        s, (d, o) = S(c), side(c)
        for i in range(rows):
            q0, q1 = full - (full - R1) * i / rows, full - (full - R1) * min(rows, i + 1.4) / rows       # butt, head
            wide, x = 2 * (q0 + q1) / 2, 0.0
            while x < wide - 0.02:
                w = min(rng.uniform(0.13, 0.27), wide - x)
                if wide - x - w < 0.08:
                    w = wide - x
                u = -1 + 2 * (x + w / 2) / wide
                a, b = s(u, q1), s(u, q0)
                along = norm(s(min(1, u + 0.04), q0) - s(max(-1, u - 0.04), q0))
                down = b - a
                L = float(np.linalg.norm(down)) / 2
                up = norm(np.cross(along, down))
                if up[1] < 0:
                    up = -up
                tilt = norm(down + up * 0.03)
                un = norm(np.cross(np.cross(tilt, up), tilt))
                g = rng.uniform(0.66, 0.98)
                col = (0.95 * g, 0.89 * g, 0.82 * g)
                if c in (0, 3):                                     # moss on the slopes that lie in the shade
                    col = mix(col, (0.5, 0.62, 0.34), max(0.0, rng.uniform(-0.5, 0.45)))
                box(wood, (a + b) / 2 + up * (0.034 + rng.uniform(-0.003, 0.005)) + tilt * rng.uniform(-0.01, 0.022), (w / 2 - 0.004, 0.011, L), col, M=np.column_stack([np.cross(un, tilt), un, tilt]), ch=0)
                x += w
        # the boards the shingles lie on: closed, so that no sky shows between them; and the lining below
        for f in (False, True):
            sheet(wood, lambda a, b: s(-1 + 2 * a, R1 + (full - 0.05 - R1) * b) + UP * (0.012 if f else -0.014), 16, 10, shade(WARM, 0.62 if f else 0.8), flip=not f)
        for u0, u1 in zip(np.linspace(-1, 1, 17), np.linspace(-1, 1, 17)[1:]):      # eave board and the drip lath under it
            beam(wood, s(u0, full - 0.03) - UP * 0.035, s(u1, full - 0.03) - UP * 0.035, 0.017, 0.062, shade(DARK, 1.6), ch=0)
        for t in np.linspace(-0.8, 0.8, 9):                          # rafters, fanning out to the corners
            q = [R1 + (full - 0.1 - R1) * k / 6 for k in range(7)]
            for a, b in zip(q, q[1:]):
                beam(wood, s(t, a) - UP * 0.066, s(t, b) - UP * 0.066, 0.028, 0.042, shade(DARK, 1.45), ch=0)
        q = [R1 + (full + 0.02 - R1) * k / 9 for k in range(10)]
        for a, b in zip(q, q[1:]):                                   # hip rafter below, hip boards above
            beam(wood, s(1, a) - UP * 0.1, s(1, b) - UP * 0.1, 0.05, 0.066, shade(DARK, 1.3), ch=0)
        pts = [s(1, k) + UP * 0.075 for k in q]
        tip = norm(pts[-1] - pts[-2])
        pts += [pts[-1] + tip * 0.12 + UP * 0.05, pts[-1] + tip * 0.22 + UP * 0.14]
        tube(wood, pts, [0.075] * 10 + [0.06, 0.03], 8, [shade(OLD, 0.92 + 0.08 * (k % 2)) for k in range(12)], [(0, 0)] * 12, squash=[(1.15, 0.7)] * 12)
    return EAVE + RISE


def cupola(wood, solid, glow, top):
    box(wood, v3(0, top + 0.03, 0), (0.6, 0.09, 0.6), shade(DARK, 1.35), ch=0.02)
    box(wood, v3(0, top + 0.13, 0), (0.5, 0.025, 0.5), shade(WARM, 0.95), ch=0.01)
    for sx in (-1, 1):
        for sz in (-1, 1):
            box(wood, v3(sx * 0.36, top + 0.42, sz * 0.36), (0.04, 0.32, 0.04), shade(DARK, 1.5), ch=0.008)
            for a in (v3(sx * 0.36, 0, 0), v3(0, 0, sz * 0.36)):      # small knees under the cap
                e = v3(sx * 0.36, top + 0.58, sz * 0.36)
                beam(wood, e, e + (a - v3(sx * 0.36, 0, sz * 0.36)) * 0.35 + UP * 0.13, 0.014, 0.018, shade(DARK, 1.6), ch=0)
    for c in range(4):
        d, o = side(c)
        for y in (0.2, 0.3):
            beam(wood, o * 0.36 - d * 0.33 + UP * (top + y), o * 0.36 + d * 0.33 + UP * (top + y), 0.012, 0.012, shade(WARM, 0.9), ch=0)
        for t in (-0.2, 0.0, 0.2):
            box(wood, o * 0.36 + d * t + UP * (top + 0.25), (0.009, 0.05, 0.009), shade(WARM, 0.9), ch=0)
    lathe(glow, [(0.0, top + 0.16), (0.15, top + 0.2), (0.2, top + 0.42), (0.13, top + 0.62), (0.0, top + 0.66)], 14, hexc('#ffd98f'))
    for a in range(6):
        ring = [v3(math.cos(a * math.tau / 6) * r, top + y, math.sin(a * math.tau / 6) * r) for r, y in ((0.155, 0.19), (0.207, 0.42), (0.135, 0.63))]
        tube(solid, ring, [0.006] * 3, 4, [IRON] * 3, [(0, 0)] * 3)
    for y in (0.14, 0.7):
        lathe(solid, [(0.17, top + y - 0.02), (0.18, top + y + 0.02)], 14, IRON, cap=True)
    prof = [(0.8, 0.79), (0.76, 0.76), (0.52, 0.87), (0.3, 1.03), (0.15, 1.22), (0.07, 1.38), (0.05, 1.46)]      # copper, with standing seams
    lathe(solid, [(r, top + y) for r, y in prof], 4, COPPER, cols=[hexc(c) for c in ('#4d877f', '#37605c', '#3f6f6a', '#447a74', '#4a8379', '#5b9488', '#5b9488')], M=rot_y(math.pi / 4))
    lathe(solid, [(0.76, top + 0.755), (0.02, top + 0.765)], 4, shade(hexc('#37605c'), 0.5), M=rot_y(math.pi / 4))
    for c in range(4):
        q = norm(P(c, 0))
        tube(solid, [q * r + UP * (top + y + 0.006) for r, y in prof], [0.016] * 7, 5, [hexc('#5b9488')] * 7, [(0, 0)] * 7)
    lathe(solid, [(0.03, 0.0), (0.045, 0.02), (0.03, 0.05), (0.075, 0.1), (0.085, 0.14), (0.05, 0.2), (0.02, 0.24), (0.012, 0.3), (0.011, 0.62), (0.0, 0.64)], 14, GOLD, at=v3(0, top + 1.44, 0))
    # weather vane: a leaping fish on its arrow
    vy = top + 1.86
    cylinder(solid, v3(-0.52, vy, 0), v3(0.5, vy, 0), 0.011, 0.011, 7, GOLD)
    for s in (-1, 1):
        sheet(solid, lambda u, v: v3(0.5 + 0.17 * u, vy + (v - 0.5) * 0.15 * (1 - u), s * 0.006), 2, 2, GOLD, flip=s > 0)
        sheet(solid, lambda u, v: v3(-0.62 + 0.16 * u - 0.06 * abs(2 * v - 1), vy + (v - 0.5) * 0.15, s * 0.005), 2, 2, GOLD, flip=s > 0)
    line = [v3(0.36 * math.cos(a), vy + 0.02 + 0.24 * math.sin(a), 0) for a in np.linspace(0.42, 2.75, 12)]
    tube(solid, line, [0.012, 0.04, 0.062, 0.072, 0.074, 0.07, 0.062, 0.052, 0.04, 0.028, 0.018, 0.012], 10, [mix(GOLD, (1, 0.92, 0.7), 0.25 * (k % 2)) for k in range(12)], [(0, 0)] * 12, squash=[(1.0, 0.5)] * 12)
    e, t = line[-1], norm(line[-1] - line[-2])
    n = v3(-t[1], t[0], 0)
    for s in (-1, 1):
        for w in (-1, 1):                                             # tail and back fin
            sheet(solid, lambda u, v: e - t * 0.01 + t * 0.15 * u + n * w * (0.13 * u * (0.35 + 0.65 * v)) + v3(0, 0, s * 0.004), 3, 2, GOLD, flip=(s * w) > 0)
        sheet(solid, lambda u, v: v3(0.12 - 0.26 * u, vy + 0.295 + 0.075 * v * math.sin(math.pi * min(1, u * 1.25)) - 0.05 * abs(u - 0.4), s * 0.004), 6, 2, GOLD, flip=s < 0)
    sphere(solid, line[2] + v3(0, 0.022, 0.028), 0.009, IRON, 6)
    sphere(solid, line[2] + v3(0, 0.022, -0.028), 0.009, IRON, 6)


def gate(wood, solid, glow, rng):
    """Where the gangway leaves the trail: two posts, a beam with the tower's name, a small roof."""
    x, z0, z1 = -4.36, -2.66, -1.24
    zm, y = (z0 + z1) / 2, 2.34
    for z in (z0, z1):
        box(wood, v3(x, y / 2 - 0.2, z), (0.066, y / 2 + 0.2, 0.066), shade(DARK, 1.45), ch=0.014)
        box(wood, v3(x, 0.09, z), (0.088, 0.09, 0.088), shade(DARK, 1.25), ch=0.014)
        s = 1 if z == z0 else -1
        tube(wood, [v3(x, y - 0.5, z + s * 0.055), v3(x, y - 0.24, z + s * 0.13), v3(x, y - 0.06, z + s * 0.34)], [0.028, 0.034, 0.028], 7, [shade(DARK, 1.6)] * 3, [(0, 0)] * 3)
        beam(wood, v3(x - 0.36, y + 0.06, z), v3(x + 0.36, y + 0.06, z), 0.045, 0.05, shade(DARK, 1.4), ch=0.012)
        bolt(solid, v3(x - 0.068, y - 0.06, z), v3(-1, 0, 0), 0.024)
    beam(wood, v3(x, y, z0 - 0.3), v3(x, y, z1 + 0.3), 0.055, 0.07, shade(DARK, 1.5), ch=0.014)
    box(wood, v3(x - 0.085, y - 0.21, zm), (0.02, 0.15, 0.53), shade(WARM, 1.45), ch=0.01)      # name board
    for z in (zm - 0.4, zm + 0.4):
        cylinder(solid, v3(x - 0.075, y - 0.08, z), v3(x - 0.075, y + 0.04, z), 0.006, 0.006, 5, IRON)
    yr, run = y + 0.42, 0.52
    for sg in (-1, 1):
        S = lambda u, t: v3(x + sg * t * run, yr + 0.05 * abs((u - zm) / 1.0) ** 3 - 0.36 * t + 0.07 * t * t, u)
        for f in (False, True):
            sheet(wood, lambda a, b: S(z0 - 0.36 + (z1 - z0 + 0.72) * a, b) + UP * (0.012 if f else -0.012), 8, 4, shade(WARM, 0.7), flip=f if sg > 0 else not f)
        for r in range(4):
            t0, t1, u = max(0, (r - 0.35) / 4), min(1.04, (r + 1.06) / 4), z0 - 0.4
            while u < z1 + 0.38:
                w = min(rng.uniform(0.11, 0.2), z1 + 0.4 - u)
                a, b = S(u + w / 2, t0), S(u + w / 2, t1)
                down = norm(b - a)
                up = norm(np.cross(v3(0, 0, 1), down))
                up = up if up[1] > 0 else -up
                g = rng.uniform(0.68, 0.98)
                box(wood, (a + b) / 2 + up * (0.034 + 0.004 * r), (w / 2 - 0.003, 0.009, float(np.linalg.norm(b - a)) / 2), (0.95 * g, 0.89 * g, 0.82 * g), M=np.column_stack([np.cross(up, down), up, down]), ch=0)
                u += w
        for z in (z0 - 0.37, z1 + 0.37):
            for k in range(3):
                beam(wood, S(z, k / 3) - UP * 0.01, S(z, (k + 1) / 3 + 0.02) - UP * 0.01, 0.013, 0.05, shade(DARK, 1.7), ch=0)
    tube(wood, [v3(x, yr + 0.05 * abs((u - zm)) ** 3 + 0.05, u) for u in np.linspace(z0 - 0.42, z1 + 0.42, 9)], [0.045] * 9, 8, [shade(OLD, 0.95)] * 9, [(0, 0)] * 9)
    lantern(solid, glow, v3(x + 0.02, y - 0.42, z1 + 0.27), 1.1, 0.1)


def bench(wood, cloth, solid):
    """The seat by the railing, looking inwards: slats, a leaning back, a striped cushion. Seat height 0.45."""
    x, z, h = 2.35, -2.0, DECK
    for k in range(4):
        box(wood, v3(x - 0.2 + 0.125 * k, h + 0.41, z), (0.055, 0.016, 0.72), shade(WARM, (0.94, 1.02, 0.96, 1.04)[k]), ch=0.007)
    for e in (-0.62, 0.0, 0.62):
        box(wood, v3(x, h + 0.36, z + e), (0.25, 0.034, 0.028), shade(DARK, 1.35), ch=0.007)
        for s in (-0.2, 0.2):
            box(wood, v3(x + s, h + 0.17, z + e), (0.028, 0.17, 0.028), shade(DARK, 1.35), ch=0.007)
        beam(wood, v3(x + 0.2, h + 0.3, z + e), v3(x + 0.32, h + 0.86, z + e), 0.022, 0.026, shade(DARK, 1.4), ch=0.006)
    for k, y in enumerate((0.58, 0.7, 0.82)):
        box(wood, v3(x + 0.225 + (y - 0.45) * 0.21, h + y, z), (0.011, 0.046, 0.72), shade(WARM, (0.95, 1.03, 0.98)[k]), M=rot_z(-0.21), ch=0.006)
    n = 10
    for k in range(n):
        z0 = z - 0.66 + 1.32 * k / n
        box(cloth, v3(x - 0.015, h + 0.442, z0 + 0.066), (0.21, 0.017, 0.066), hexc('#3d6f94') if k % 2 else hexc('#efe6d2'), ch=0.006)


def table(wood, solid):
    """The chart table with its drawer, chart, dividers, ruler, and the watch's enamel mug."""
    x, z, h = -2.05, -2.2, DECK
    for k in range(5):
        box(wood, v3(x, h + 0.802, z - 0.336 + 0.168 * k), (0.62, 0.018, 0.082), shade(WARM, (0.95, 1.02, 0.92, 1.04, 0.97)[k]), ch=0.007)
    for sx in (-1, 1):
        box(wood, v3(x + sx * 0.56, h + 0.72, z), (0.018, 0.06, 0.34), shade(DARK, 1.4), ch=0.005)
        for sz in (-1, 1):
            box(wood, v3(x + sx * 0.54, h + 0.39, z + sz * 0.34), (0.03, 0.39, 0.03), shade(DARK, 1.4), ch=0.008)
        beam(wood, v3(x + sx * 0.54, h + 0.16, z - 0.34), v3(x + sx * 0.54, h + 0.16, z + 0.34), 0.016, 0.022, shade(DARK, 1.5), ch=0.004)
    beam(wood, v3(x - 0.54, h + 0.16, z), v3(x + 0.54, h + 0.16, z), 0.016, 0.022, shade(DARK, 1.5), ch=0.004)
    for sz in (-1, 1):
        box(wood, v3(x, h + 0.72, z + sz * 0.345), (0.53, 0.06, 0.014), shade(DARK, 1.5), ch=0.005)
    box(wood, v3(x, h + 0.72, z + 0.362), (0.24, 0.045, 0.01), shade(WARM, 0.95), ch=0.005)
    sphere(solid, v3(x, h + 0.72, z + 0.385), 0.016, GOLD, 8)
    top = h + 0.8215
    paper = lambda u, v: v3(x - 0.42 + 0.84 * u, top + 0.02 * max(0, abs(2 * u - 1) - 0.86) * 7, z - 0.27 + 0.54 * v)
    sheet(solid, paper, 16, 6, lambda u, v: hexc('#b9d2cf') if min(u, v, 1 - u, 1 - v) > 0.07 else hexc('#e9d9ae') if min(u, v, 1 - u, 1 - v) > 0.02 else hexc('#c9b283'))
    isle = [(math.cos(a) * (0.23 + 0.03 * math.sin(3 * a + 1) + 0.018 * math.sin(7 * a)), math.sin(a) * (0.13 + 0.02 * math.sin(2 * a) + 0.012 * math.sin(5 * a + 2))) for a in np.linspace(0, math.tau, 40, endpoint=False)]
    for f, y, col in ((1.0, 0.0012, '#ecd9a0'), (0.88, 0.002, '#86a86c'), (0.42, 0.0028, '#a89a78')):
        c = solid.add(v3(x, top + y, z), UP, hexc(col), (0.5, 0.5), (0, 0))
        ring = [solid.add(v3(x + p * f, top + y, z + q * f), UP, hexc(col), (0.5, 0.5), (0, 0)) for p, q in isle]
        for i in range(len(ring)):
            solid.tri(c, ring[(i + 1) % len(ring)], ring[i])
    for a, b in ((v3(x + 0.27, top + 0.012, z + 0.2), v3(x + 0.34, top + 0.012, z + 0.05)), (v3(x + 0.27, top + 0.012, z + 0.2), v3(x + 0.25, top + 0.012, z + 0.04))):
        cylinder(solid, a, b, 0.006, 0.001, 6, GOLD)
    lathe(solid, [(0.0, 0.0), (0.011, 0.002), (0.011, 0.02), (0.0, 0.024)], 8, GOLD, at=v3(x + 0.27, top, z + 0.2))
    box(wood, v3(x - 0.12, top + 0.004, z + 0.235), (0.2, 0.003, 0.016), hexc('#d8b36c'), M=rot_y(0.05), ch=0)
    m = v3(x + 0.5, top - 0.0015, z - 0.24)
    lathe(solid, [(0.0, 0.0), (0.038, 0.0), (0.04, 0.006), (0.04, 0.08), (0.042, 0.083), (0.037, 0.083), (0.036, 0.03), (0.0, 0.028)], 16, PAINT_WHITE, at=m)
    tube(solid, [m + v3(0.038, 0.062, 0), m + v3(0.066, 0.06, 0), m + v3(0.07, 0.035, 0), m + v3(0.038, 0.02, 0)], [0.0045] * 4, 6, [hexc('#33567a')] * 4, [(0, 0)] * 4)


def watchtower(emit):
    wood, solid, stone, glow, cloth, green = MB(), MB(), MB(), MB(), MB(), MB()
    rng = random.Random(12)
    tone = lambda lo=0.88, hi=1.05: rng.uniform(lo, hi)
    piers(stone, green, rng)

    # ---- legs in two lengths, scarfed and strapped; tie beams whose tenons come through and are wedged
    for c in range(4):
        foot = GROUND[c] + 0.62
        box(wood, (P(c, foot) + P(c, 4.9)) / 2, (0.15, (4.9 - foot) / 2, 0.15), shade(DARK, tone(1.2, 1.32)), ch=0.024)
        box(wood, (P(c, 4.9) + P(c, TOP)) / 2, (0.138, (TOP - 4.9) / 2, 0.138), shade(DARK, tone(1.2, 1.32)), ch=0.024)
        for y, w in ((foot + 0.09, 0.156), (4.72, 0.156), (5.08, 0.144)):
            box(solid, P(c, y), (w, 0.03, w), IRON, ch=0.004)
            for k in (c, c + 3):
                bolt(solid, P(c, y) + side(k)[1] * (w + 0.004), side(k)[1], 0.02)
    for y in (-0.2, 3.2, 6.4, DECK - 0.24):
        for c in range(4):
            d, o = side(c)
            dy = 0.0 if y < 0 or y > 9 else (-0.11 if c % 2 else 0.11)
            out = 0.0 if y < 0 or y > 9 else 0.3
            beam(wood, P(c, y + dy) - d * out, P(c + 1, y + dy) + d * out, 0.07, 0.1, shade(DARK, tone(1.3, 1.45)), ch=0.014)
            if out:
                for e, s in ((P(c, y + dy), -1), (P(c + 1, y + dy), 1)):
                    box(wood, e + d * s * 0.19, (0.02, 0.15, 0.02), shade(WARM, 0.9), M=rot_y(math.atan2(d[0], d[2])), ch=0.005)
    for lo, hi, faces in ((0.1, 3.0, (1,)), (3.42, 6.2, (0, 1, 2, 3)), (6.62, DECK - 0.38, (0, 1, 2, 3))):
        for c in faces:
            d, o = side(c)
            for k, (a, b) in enumerate(((P(c, lo), P(c + 1, hi)), (P(c, hi), P(c + 1, lo)))):
                beam(wood, a + o * (0.05 + 0.075 * k), b + o * (0.05 + 0.075 * k), 0.034, 0.062, shade(DARK, tone(1.4, 1.6)), ch=0.01)
            bolt(solid, (P(c, lo) + P(c + 1, hi)) / 2 + o * 0.165, o, 0.034)
    for c in range(4):                                                # under the platform the braces start on the piers
        d, o = side(c)
        a, b = GROUND[c] + 0.8, GROUND[(c + 1) % 4] + 0.8
        for k, (p, q) in enumerate(((P(c, a), P(c + 1, -0.32)), (P(c, -0.32), P(c + 1, b)))):
            beam(wood, p + o * (0.03 + 0.08 * k), q + o * (0.03 + 0.08 * k), 0.036, 0.066, shade(DARK, tone(1.3, 1.5)), ch=0.01)
    for c, y in ((0, 3.1), (2, 3.1), (3, 3.1), (0, TOP - 0.06), (1, TOP - 0.06), (2, TOP - 0.06), (3, TOP - 0.06)):
        for a, b in ((c, c + 1), (c + 1, c)):
            e, d = P(a, 0), (P(b, 0) - P(a, 0)) / (2 * LEG)
            tube(wood, [e + d * 0.13 + UP * (y - 0.72), e + d * 0.24 + UP * (y - 0.4), e + d * 0.48 + UP * (y - 0.14), e + d * 0.82 + UP * y], [0.045, 0.054, 0.054, 0.042], 8, [shade(DARK, 1.55)] * 4, [(0, 0)] * 4, squash=[(1, 0.8)] * 4)

    # ---- floors
    def floor(y, x0, x1, z0, z1, w=0.165, joists=()):
        n = max(1, round((z1 - z0) / w))
        b = (z1 - z0) / n
        for i in range(n):
            z = z0 + (i + 0.5) * b
            cuts = [x0, x1] if x1 - x0 < 3.4 else [x0, x0 + (x1 - x0) * rng.uniform(0.32, 0.68), x1]
            for p, q in zip(cuts, cuts[1:]):
                box(wood, v3((p + q) / 2, y - 0.03 + rng.uniform(-0.002, 0.002), z), ((q - p) / 2 - 0.003, 0.03, b / 2 - 0.004), shade(WARM, tone(0.86, 1.06)), ch=0.006)
                for x in (p + 0.05, q - 0.05):
                    for s in (-0.045, 0.045):
                        box(solid, v3(x, y + 0.0005, z + s), (0.006, 0.002, 0.006), (0.09, 0.08, 0.075), ch=0)
    floor(0, -BASE, BASE, -BASE, BASE)
    floor(0, -4.5, -BASE, -2.55, -1.35)
    for z in (-3.0, -1.55, 0, 1.55, 3.0):
        beam(wood, v3(-BASE, -0.14, z), v3(BASE, -0.14, z), 0.05, 0.08, shade(DARK, 1.2), ch=0.01)
    for z in (-2.45, -1.45):
        beam(wood, v3(-4.5, -0.14, z), v3(-BASE, -0.14, z), 0.05, 0.08, shade(DARK, 1.2), ch=0.01)
    for a, b in ((P(k, -0.09, BASE + 0.018), P(k + 1, -0.09, BASE + 0.018)) for k in range(1, 4)):
        beam(wood, a, b, 0.018, 0.1, shade(DARK, 1.6), ch=0.006)
    r = BASE - 0.09
    for a, b in (((-r, -1.35), (-r, 0.9)), ((-r, 0.9), (-r, r)), ((-r, r), (0, r)), ((0, r), (r, r)), ((r, r), (r, 0)), ((r, 0), (r, -r)), ((r, -r), (0, -r)), ((0, -r), (-r, -r)), ((-r, -r), (-r, -2.55))):
        balustrade(wood, v3(a[0], 0, a[1]), v3(b[0], 0, b[1]), posts=(True, False))
    newel(wood, v3(-r, 0, -2.55))
    for z in (-2.51, -1.39):                                          # a hand rope along the gangway
        rope(solid, v3(-4.36, 0.92, -2.66 if z < -2 else -1.24), v3(-r, 0.9, -2.55 if z < -2 else -1.35), 0.07, 0.013, 7, 6)

    # ---- stairs
    for c in range(4):
        q = P(c, 0, IN - 0.05)
        t = DECK + 1.1 if c != 3 else DECK
        box(wood, q + UP * t / 2, (0.056, t / 2, 0.056), shade(DARK, 1.45), ch=0.01)
        if c != 3:
            box(wood, q + UP * (t + 0.014), (0.07, 0.016, 0.07), shade(WARM, 0.95), ch=0.005)
            lathe(wood, [(0.028, 0.0), (0.05, 0.045), (0.054, 0.075), (0.036, 0.115), (0.0, 0.146)], 8, shade(WARM, 0.98), at=q + UP * (t + 0.028))
    NS = 9
    for k in range(FLIGHTS):
        y0, y1 = FLIGHT * k, FLIGHT * (k + 1)
        d, o = side(k)
        mid = (IN + OUT) / 2
        at = lambda s, y, r: o * r + d * s + UP * y                    # s: -IN .. IN along the flight
        M = rot_y(-math.atan2(d[2], d[0]))
        for i in range(1, NS):
            s = -IN + 2 * IN * (i - 0.5) / (NS - 1)
            y = y0 + FLIGHT * i / NS
            box(wood, at(s, y - 0.025, mid), (IN / (NS - 1) + 0.02, 0.025, (OUT - IN) / 2 - 0.05), shade(WARM, tone()), M=M, ch=0.009)
        for i in range(1, NS + 1):
            s = -IN + 2 * IN * (i - 1) / (NS - 1) + 0.02
            box(wood, at(s, y0 + FLIGHT * (i - 0.5) / NS - 0.03, mid), (0.012, FLIGHT / NS / 2 - 0.02, (OUT - IN) / 2 - 0.06), shade(DARK, 1.45), M=M, ch=0)
        for r_ in (IN + 0.03, OUT - 0.03):
            beam(wood, at(-IN, y0 - 0.02, r_), at(IN, y1 - 0.12, r_), 0.03, 0.13, shade(DARK, 1.5), ch=0.008)
        balustrade(wood, at(-IN, y0 + 0.02, IN - 0.05), at(IN, y1 + 0.02, IN - 0.05), posts=(False, False))
        balustrade(wood, at(-IN, y0 + 0.02, OUT), at(IN, y1 + 0.02, OUT), posts=(True, k < FLIGHTS - 1))
        if k < FLIGHTS - 1:                                            # landing in the next corner
            cx, cz = CORNERS[(k + 1) % 4]
            for j in range(6):
                box(wood, v3(cx * mid, y1 - 0.03, cz * (IN - 0.03 + (j + 0.5) * (OUT - IN + 0.12) / 6)), ((OUT - IN) / 2 + 0.06, 0.03, (OUT - IN + 0.12) / 12 - 0.004), shade(WARM, tone()), ch=0.006)
            for r_ in (IN + 0.02, OUT):
                beam(wood, v3(cx * (IN - 0.05), y1 - 0.13, cz * r_), v3(cx * LEG, y1 - 0.13, cz * r_), 0.04, 0.07, shade(DARK, 1.3), ch=0.008)
            c1 = v3(cx * OUT, y1, cz * OUT)
            balustrade(wood, c1 - d * (OUT - IN), c1, posts=(False, True))
            balustrade(wood, c1, c1 - o * (OUT - IN), posts=(False, False))
    # the space under the first two flights is boarded in: a store with a little ledged door
    for k in (0, 1):
        d, o = side(k)
        M = rot_y(-math.atan2(d[2], d[0]))
        n = 15
        for r_ in (IN, OUT + 0.02):
            for i in range(n):
                s = -IN + 2 * IN * (i + 0.5) / n
                h = FLIGHT * k + FLIGHT * (i + 0.2) / n - 0.06
                if h > 0.08:
                    box(wood, o * r_ + d * s + UP * h / 2, (IN / n - 0.003, h / 2, 0.014), shade(WARM, tone(0.78, 0.94)), M=M, ch=0)
    n = 6
    for i in range(n):
        z = IN + (i + 0.5) * (OUT - IN) / n
        box(wood, v3(IN - 0.02, 1.45, z), (0.014, 1.45, (OUT - IN) / n / 2 - 0.003), shade(WARM, tone(0.82, 0.96)), ch=0)
    beam(wood, v3(IN + 0.01, 0.42, IN + 0.14), v3(IN + 0.01, 1.68, OUT - 0.16), 0.045, 0.014, shade(DARK, 1.4), ch=0.004)
    for y in (0.35, 1.75):
        box(wood, v3(IN + 0.012, y, (IN + OUT) / 2), (0.017, 0.05, 0.42), shade(DARK, 1.45), ch=0.005)
        box(solid, v3(IN + 0.032, y, OUT - 0.24), (0.005, 0.02, 0.19), IRON, ch=0.002)
        for z in (OUT - 0.1, OUT - 0.24, OUT - 0.38):
            bolt(solid, v3(IN + 0.037, y, z), v3(1, 0, 0), 0.011)
    torus(solid, v3(IN + 0.045, 1.02, IN + 0.2), 0.045, 0.007, IRON, 14, 6, M=rot_z(math.pi / 2))
    lathe(solid, [(0.0, 0.0), (0.03, 0.0), (0.028, 0.012), (0.0, 0.016)], 10, IRON, at=v3(IN + 0.026, 1.065, IN + 0.2), M=rot_z(-math.pi / 2))

    # ---- the top deck: joists, boards around the stairwell, railings
    for z in (-2.95, -1.9, -0.8, 0.28):
        beam(wood, v3(-HALF, DECK - 0.13, z), v3(HALF, DECK - 0.13, z), 0.05, 0.075, shade(DARK, 1.25), ch=0.01)
    beam(wood, v3(-IN, DECK - 0.13, IN - 0.05), v3(HALF, DECK - 0.13, IN - 0.05), 0.05, 0.075, shade(DARK, 1.25), ch=0.01)
    beam(wood, v3(-HALF, DECK - 0.13, HALF - 0.05), v3(HALF, DECK - 0.13, HALF - 0.05), 0.05, 0.075, shade(DARK, 1.25), ch=0.01)
    for x, z in ((IN + 0.05, IN), (HALF - 0.05, IN)):
        beam(wood, v3(x, DECK - 0.13, z), v3(x, DECK - 0.13, HALF), 0.05, 0.075, shade(DARK, 1.25), ch=0.01)
    floor(DECK, -HALF, HALF, -HALF, 0.35)
    floor(DECK, -HALF, -OUT, 0.35, HALF - 0.38)
    floor(DECK, -IN, HALF, 0.35, IN)
    floor(DECK, IN, HALF, IN, HALF - 0.38)
    floor(DECK, -HALF, HALF, HALF - 0.38, HALF)
    for s in (-1, 1):
        beam(wood, v3(-HALF - 0.04, DECK - 0.1, s * (HALF + 0.02)), v3(HALF + 0.04, DECK - 0.1, s * (HALF + 0.02)), 0.019, 0.11, shade(DARK, 1.6), ch=0.006)
        beam(wood, v3(s * (HALF + 0.02), DECK - 0.1, -HALF), v3(s * (HALF + 0.02), DECK - 0.1, HALF), 0.019, 0.11, shade(DARK, 1.6), ch=0.006)
    for c in range(4):                                                 # curved knees carry the overhang
        for k in (c, c + 3):
            d, o = side(k)
            tube(wood, [P(c, DECK - 0.85) + o * 0.1, P(c, DECK - 0.5) + o * 0.17, P(c, DECK - 0.23) + o * 0.38], [0.04, 0.05, 0.04], 8, [shade(DARK, 1.55)] * 3, [(0, 0)] * 3)
    r = HALF - 0.08
    ring = [((-r, -r), (0, -r)), ((0, -r), (r, -r)), ((r, -r), (r, -0.7)), ((r, 0.8), (r, r)), ((r, r), (0, r)), ((0, r), (-r, r)), ((-r, r), (-r, 0.3)), ((-r, 0.3), (-r, -r)),
            ((-r, 0.3), (-IN, 0.3)), ((-IN, 0.3), (-IN, IN - 0.13)), ((-IN + 0.08, IN - 0.13), (IN - 0.1, IN - 0.13)), ((IN + 0.08, OUT), (IN + 0.08, r))]
    seen = set()
    for a, b in ring:                                                  # one post for every corner; the gate has posts of its own
        own = [a != (r, 0.8) and a not in seen, b != (r, -0.7) and b not in seen]
        seen.update((a, b))
        balustrade(wood, v3(a[0], DECK, a[1]), v3(b[0], DECK, b[1]), posts=own)

    # ---- plates, roof, cupola
    for c in range(4):
        d, _ = side(c)
        beam(wood, P(c, TOP + 0.08) - d * 0.42, P(c + 1, TOP + 0.08) + d * 0.42, 0.075, 0.09, shade(DARK, 1.35), ch=0.014)
    beam(wood, v3(-LEG, TOP + 0.02, 0), v3(LEG, TOP + 0.02, 0), 0.065, 0.09, shade(DARK, 1.35), ch=0.014)
    beam(wood, v3(0, TOP + 0.02, -LEG), v3(0, TOP + 0.02, LEG), 0.06, 0.08, shade(DARK, 1.35), ch=0.014)
    box(wood, v3(0, (TOP + EAVE + RISE) / 2, 0), (0.07, (EAVE + RISE - TOP) / 2, 0.07), shade(DARK, 1.4), ch=0.014)      # king post
    lathe(wood, [(0.0, -0.3), (0.03, -0.27), (0.07, -0.18), (0.05, -0.1), (0.08, -0.06), (0.08, 0.0)], 12, shade(WARM, 0.9), at=v3(0, TOP - 0.05, 0))
    for c in range(4):
        beam(wood, v3(0, TOP + 0.5, 0), P(c, 0, 1.25) + UP * (TOP + 0.98), 0.035, 0.045, shade(DARK, 1.45), ch=0.008)
    top = roof(wood, solid, rng)
    cupola(wood, solid, glow, top)
    gate(wood, solid, glow, rng)

    # ---- the outrigger the zip line is tied to, out through the gap on the +X side
    ya = math.radians(20)
    q = v3(math.cos(ya), 0, math.sin(ya))
    tie = v3(2.3, DECK + 2.4, 0.0)
    beam(wood, tie - q * 1.2 + UP * 0.17, tie + q * 0.42 + UP * 0.17, 0.07, 0.095, shade(DARK, 1.5), ch=0.014)
    beam(wood, v3(LEG, DECK + 2.36, -1.6), v3(LEG, DECK + 2.36, 1.6), 0.05, 0.055, shade(DARK, 1.4), ch=0.01)
    for s in (0, 0.3):
        lathe(solid, [(0.09, -0.02), (0.1, 0.0), (0.09, 0.02)], 14, IRON, at=tie + q * s + UP * 0.03, M=rot_y(-ya) @ rot_z(math.pi / 2))
        for e in (-0.075, 0.075):
            box(solid, tie + q * s + UP * 0.12 + np.cross(UP, q) * e, (0.02, 0.15, 0.004), IRON, M=rot_y(-ya), ch=0)
    for s in (-0.78, 0.88):                                            # the gate posts, a rope hanging open
        box(wood, v3(HALF - 0.08, DECK + 0.6, s), (0.052, 0.62, 0.052), shade(DARK, 1.45), ch=0.01)
        lathe(solid, [(0.052, 0.0), (0.06, 0.03), (0.055, 0.07), (0.03, 0.105), (0.0, 0.115)], 12, RED, at=v3(HALF - 0.08, DECK + 1.22, s))
        torus(solid, v3(HALF - 0.08, DECK + 1.0, s), 0.058, 0.011, ROPE, 14, 6)
    rope(solid, v3(HALF - 0.1, DECK + 1.0, 0.95), v3(HALF - 0.12, DECK + 0.14, 0.99), 0.02, 0.013, 6, 7)
    sphere(solid, v3(HALF - 0.12, DECK + 0.12, 0.99), 0.026, shade(ROPE, 0.9), 8)

    table(wood, solid)
    bench(wood, cloth, solid)
    coil_round(solid, v3(2.45, DECK + 0.075, 1.9), 0.17, 4, 0.02)
    coil_round(solid, v3(2.45, DECK + 0.055, 1.9), 0.11, 3, 0.02, shade(ROPE, 0.9))
    # lanterns: one over the deck, three down the stairwell on a long chain
    lantern(solid, glow, v3(0, DECK + 2.0, -1.2), 1.6, 0.05)
    cylinder(solid, v3(0, DECK + 2.4, -1.2), v3(0, TOP + 0.3, -1.2), 0.005, 0.005, 5, IRON)
    beam(wood, v3(-LEG, TOP + 0.12, -1.2), v3(LEG, TOP + 0.12, -1.2), 0.035, 0.05, shade(DARK, 1.4), ch=0.008)
    cylinder(solid, v3(0, 2.75, 0), v3(0, DECK - 0.05, 0), 0.006, 0.006, 5, IRON)
    for y in (2.55, 5.0, 7.45):
        lantern(solid, glow, v3(0, y, 0), 1.7, 0.05)
    # the flag on its staff, leaning out from the corner post
    fp = v3(-HALF + 0.08, 0, -HALF + 0.08)
    lean = norm(v3(-0.75, 1.5, -0.75))
    a = fp + UP * (DECK + 0.35) + v3(-0.07, 0, -0.07)
    cylinder(wood, a, a + lean * 2.15, 0.024, 0.015, 10, shade(WARM, 1.0))
    lathe(solid, [(0.016, -0.02), (0.022, 0.0), (0.034, 0.03), (0.03, 0.06), (0.0, 0.085)], 12, GOLD, at=a + lean * 2.15)
    for t in (0.12, 0.62):
        torus(solid, a + lean * t, 0.04, 0.012, IRON, 12, 6)
    e = a + lean * 2.02
    cloth_at = lambda u, v, z=0.0: e - lean * 0.66 * v + v3(-1.0 * u, -0.12 * u - 0.05 * u * v, -0.3 * u + 0.05 * math.sin(u * 6)) + v3(-0.26, 0, 0.96) * z
    grip = lambda u, v=0: (0.2 + 0.8 * u, 0.3)
    wave = lambda u: 0.6 + 0.06 * math.sin(u * 12.5)
    edge = (lambda u: 0.0, wave, lambda u: wave(u) + 0.11, lambda u: 1.0)
    for f, g, n, col in ((edge[0], edge[1], 5, '#f7f1e2'), (edge[1], edge[2], 2, '#5aa9ad'), (edge[2], edge[3], 3, '#1f6f7d')):      # sky, wave, sea
        sheet(cloth, lambda u, v: cloth_at(u, f(u) + (g(u) - f(u)) * v), 24, n, hexc(col), wind=grip)
    for z in (-0.004, 0.004):                                          # the sun, half out of the water
        c, arc = (0.42, wave(0.42) - 0.02), []
        for k in range(17):
            a_ = math.pi * k / 16
            u = c[0] + 0.17 * math.cos(a_)
            arc.append((u, min(c[1] - 0.255 * math.sin(a_), wave(u) + 0.004)))
        m = cloth.add(cloth_at(*c, z), v3(-0.26, 0, 0.96) * np.sign(z), hexc('#f0a63a'), (0.5, 0.5), grip(c[0]))
        ring_ = [cloth.add(cloth_at(u, v, z), v3(-0.26, 0, 0.96) * np.sign(z), hexc('#f0a63a'), (0.5, 0.5), grip(u)) for u, v in arc]
        for i in range(16):
            cloth.tri(m, *((ring_[i], ring_[i + 1]) if z < 0 else (ring_[i + 1], ring_[i])))
    emit('watchtower', 'tri-wood', 0, wood, **HARD)
    emit('watchtower', 'solid', 0, solid, **HARD)
    emit('watchtower', 'tri-stone', 0, stone, **HARD)
    emit('watchtower', 'glow', 0, glow)
    emit('watchtower', 'canvas', 0, cloth)
    emit('watchtower', 'solid-deco', 0, green)


def deck_bell(emit):
    """A ship's bell to hang under the roof (origin on its hook) and its clapper with the pull rope."""
    solid = MB()
    torus(solid, v3(0, -0.02, 0), 0.026, 0.007, IRON, 16, 6, M=rot_x(math.pi / 2))
    lathe(solid, [(0.0, 0.0), (0.02, 0.0), (0.022, 0.018), (0.014, 0.034), (0.0, 0.036)], 12, IRON, at=v3(0, -0.08, 0))
    torus(solid, v3(0, -0.062, 0), 0.024, 0.009, shade(GOLD, 0.95), 14, 7, M=rot_y(math.pi / 2) @ rot_x(math.pi / 2))
    prof = [(0.0, -0.088), (0.045, -0.09), (0.078, -0.102), (0.094, -0.128), (0.099, -0.16), (0.103, -0.163), (0.103, -0.171), (0.1, -0.174), (0.106, -0.23), (0.115, -0.285),
            (0.127, -0.325), (0.131, -0.326), (0.133, -0.335), (0.131, -0.342), (0.148, -0.372), (0.168, -0.4), (0.174, -0.412), (0.168, -0.419), (0.15, -0.41), (0.118, -0.34), (0.095, -0.25), (0.08, -0.14), (0.0, -0.12)]
    k = (1.0, 1.0, 1.05, 1.08, 1.0, 1.2, 1.2, 0.9, 1.0, 1.0, 0.92, 1.2, 1.2, 0.9, 1.0, 1.1, 1.15, 0.9, 0.6, 0.45, 0.4, 0.35, 0.3)
    lathe(solid, prof, 28, GOLD, cols=[shade(GOLD, f) for f in k])
    emit('deckBell', 'solid', 0, solid, **HARD)
    solid = MB()
    cylinder(solid, v3(0, -0.13, 0), v3(0, -0.385, 0), 0.008, 0.009, 8, IRON)
    sphere(solid, v3(0, -0.4, 0), 0.03, IRON, 10)
    lathe(solid, [(0.0, -0.425), (0.012, -0.43), (0.0105, -0.5), (0.0115, -0.6), (0.0105, -0.7), (0.012, -0.78)], 8, ROPE, cols=[shade(ROPE, f) for f in (0.9, 1.0, 0.85, 1.0, 0.88, 0.95)])
    for y, r in ((-0.44, 0.018), (-0.79, 0.024), (-0.81, 0.026), (-0.83, 0.022)):
        torus(solid, v3(0, y, 0), 0.011, r - 0.011, shade(ROPE, 0.95 + 0.1 * (y > -0.8)), 12, 6)
    lathe(solid, [(0.012, -0.84), (0.022, -0.86), (0.03, -0.93), (0.027, -0.935), (0.0, -0.93)], 12, shade(ROPE, 0.92))
    emit('deckClapper', 'solid', 0, solid, **HARD)


def build_watchtower(emit):
    watchtower(emit)
    deck_bell(emit)
