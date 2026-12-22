"""The watchtower on the north-east shoulder: a timber tower with stairs winding up inside it.

`TOWER` holds the measures the game needs for its floors and railings (src/world/Tower.ts repeats them).
Origin: middle of the foot platform, which lies level with the summit trail; the legs go on down to the rock.
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, norm, rot_y, rot_z, shade, v3
from scenery_beach import HARD, out
from skit import DARK, IRON, PAINT_WHITE, RED, ROPE, WARM, WHITE, lathe, rope, sheet, sphere

LEG = 2.6                 # the four corner posts stand at (±LEG, ±LEG)
IN, OUT = 1.42, 2.45      # the stairs run between these two distances from the middle
FLIGHT, FLIGHTS = 1.6, 6  # rise of one flight, how many
DECK = FLIGHT * FLIGHTS
HALF = 3.0                # half the top deck
BASE = 3.2                # half the foot platform
CORNERS = [(-1, -1), (-1, 1), (1, 1), (1, -1)]
GOLD = hexc('#c99a3f')


def beam(mb, a, b, hw, hh, col, ch=None):
    """Squared timber from a to b: hw half its width (level), hh half its depth."""
    a, b = np.array(a, dtype=float), np.array(b, dtype=float)
    d = b - a
    L = float(np.linalg.norm(d))
    d = d / L
    side = v3(1, 0, 0) if abs(d[1]) > 0.95 else norm(np.cross(UP, d))
    up = np.cross(d, side)
    box(mb, (a + b) / 2, (hw, hh, L / 2), col, M=np.column_stack([side, up, d]), ch=ch)


def balustrade(mb, a, b, col=WARM, posts=(True, True), step=0.2, h=0.98):
    """Handrail, bottom rail and square pickets along a line that may climb. a, b: points on the floor."""
    a, b = np.array(a, dtype=float), np.array(b, dtype=float)
    L = float(np.linalg.norm((b - a) * v3(1, 0, 1)))
    beam(mb, a + UP * h, b + UP * h, 0.05, 0.03, col)
    beam(mb, a + UP * (h - 0.1), b + UP * (h - 0.1), 0.022, 0.035, shade(col, 0.82), ch=0)
    beam(mb, a + UP * 0.14, b + UP * 0.14, 0.022, 0.035, shade(col, 0.82), ch=0)
    n = max(2, round(L / step))
    for i in range(1, n):
        p = a + (b - a) * i / n
        box(mb, p + UP * (0.14 + h - 0.1) / 2, (0.014, (h - 0.26) / 2 + 0.01, 0.014), shade(col, 0.9 + 0.12 * ((i * 7) % 3) / 2), ch=0)
    for end, on in ((a, posts[0]), (b, posts[1])):
        if on:
            box(mb, end + UP * 0.53, (0.05, 0.58, 0.05), shade(DARK, 1.25))
            box(mb, end + UP * 1.13, (0.065, 0.02, 0.065), col, ch=0)


def watchtower(emit):
    wood, solid, rk, glow, cloth = MB(), MB(), MB(), MB(), MB()
    rng = random.Random(12)
    tone = lambda lo=0.88, hi=1.05: rng.uniform(lo, hi)
    P = lambda c, y, r=LEG: v3(CORNERS[c % 4][0] * r, y, CORNERS[c % 4][1] * r)
    TOP = DECK + 2.42

    # ---- legs, in two lengths scarfed together with iron straps, and the beams that tie them
    for c in range(4):
        box(wood, (P(c, -9) + P(c, 4.9)) / 2, (0.16, 6.95, 0.16), shade(DARK, tone(1.0, 1.15)))
        box(wood, (P(c, 4.9) + P(c, TOP)) / 2, (0.145, (TOP - 4.9) / 2, 0.145), shade(DARK, tone(1.0, 1.15)))
        for y in (4.72, 5.08):
            box(solid, P(c, y), (0.17, 0.035, 0.17), IRON)
        for y in (0.2, 0.75):
            box(solid, P(c, y), (0.172, 0.02, 0.172), IRON)
    for y in (-0.18, 3.2, 6.4, DECK - 0.24):
        for c in range(4):
            beam(wood, P(c, y), P(c + 1, y), 0.075, 0.12, shade(DARK, tone(1.05, 1.25)))
            for s in (0, 1):                                      # pegs through the joints
                e = P(c + s, y)
                sphere(solid, e + (P(c + 1 - s, y) - e) / (2 * LEG) * 0.26 + v3(*(np.sign(P(c, 0) + P(c + 1, 0)) * 0.085)), 0.022, IRON, 5)
    # crossed braces, bay by bay; the bays one walks through at the foot have knees instead
    for lo, hi, faces in ((-4.6, -0.3, (0, 1, 2, 3)), (0.1, 3.1, (1,)), (3.3, 6.3, (0, 1, 2, 3)), (6.5, DECK - 0.35, (0, 1, 2, 3))):
        for c in faces:
            out_ = norm(P(c, 0) + P(c + 1, 0))
            beam(wood, P(c, lo) + out_ * 0.05, P(c + 1, hi) + out_ * 0.05, 0.035, 0.075, shade(DARK, tone(1.2, 1.4)))
            beam(wood, P(c, hi) + out_ * 0.13, P(c + 1, lo) + out_ * 0.13, 0.035, 0.075, shade(DARK, tone(1.2, 1.4)))
            box(solid, (P(c, lo) + P(c + 1, hi)) / 2 + out_ * 0.09, (0.05, 0.05, 0.05), IRON)
    for c, y in ((0, 3.1), (2, 3.1), (3, 3.1), (0, TOP - 0.1), (1, TOP - 0.1), (2, TOP - 0.1), (3, TOP - 0.1)):
        for a, b in ((c, c + 1), (c + 1, c)):
            e = P(a, 0)
            d = (P(b, 0) - e) / (2 * LEG)
            beam(wood, e + d * 0.1 + UP * (y - 0.75), e + d * 0.78 + UP * y, 0.045, 0.06, shade(DARK, 1.2))

    # ---- foot platform, with the gangway from the trail on its -X side
    def floor(y, x0, x1, z0, z1, w=0.19):
        """Boards laid along X, in two staggered lengths where they are long."""
        n = max(1, round((z1 - z0) / w))
        b = (z1 - z0) / n
        for i in range(n):
            z = z0 + (i + 0.5) * b
            cuts = [x0, x1] if x1 - x0 < 3.4 else [x0, x0 + (x1 - x0) * rng.uniform(0.32, 0.68), x1]
            for p, q in zip(cuts, cuts[1:]):
                box(wood, v3((p + q) / 2, y - 0.03 + rng.uniform(-0.003, 0.003), z), ((q - p) / 2 - 0.004, 0.03, b / 2 - 0.005), shade(WARM, tone(0.86, 1.06)))
    floor(0, -BASE, BASE, -BASE, BASE)
    floor(0, -4.5, -BASE, -2.55, -1.35)
    for z in (-3.0, -1.55, 0, 1.55, 3.0):
        beam(wood, v3(-BASE, -0.14, z), v3(BASE, -0.14, z), 0.05, 0.08, DARK)
    for z in (-2.45, -1.45):
        beam(wood, v3(-4.5, -0.14, z), v3(-BASE, -0.14, z), 0.05, 0.08, DARK)
    r = BASE - 0.09
    for a, b in (((-r, -1.35), (-r, 0.9)), ((-r, 0.9), (-r, r)), ((-r, r), (0, r)), ((0, r), (r, r)), ((r, r), (r, 0)), ((r, 0), (r, -r)), ((r, -r), (0, -r)), ((0, -r), (-r, -r)), ((-r, -r), (-r, -2.55))):
        balustrade(wood, v3(a[0], 0, a[1]), v3(b[0], 0, b[1]), posts=(True, False))
    box(wood, v3(-r, 0.53, -2.55), (0.05, 0.58, 0.05), shade(DARK, 1.25))

    # ---- stairs: newels at the inner corners from the foot to the deck, six flights with treads, risers and strings
    for c in range(4):
        q = P(c, 0, IN - 0.05)
        t = DECK + 1.1 if c != 3 else DECK
        box(wood, q + UP * t / 2, (0.06, t / 2, 0.06), shade(DARK, 1.3))
        if c != 3:
            box(wood, q + UP * (t + 0.02), (0.08, 0.025, 0.08), WARM)
    NS = 9
    for k in range(FLIGHTS):
        y0, y1 = FLIGHT * k, FLIGHT * (k + 1)
        a, b = np.array(P(k, 0, 1.0)), np.array(P(k + 1, 0, 1.0))
        d = (b - a) / 2                                            # unit step along the flight
        o = norm(a + b)                                            # outwards
        mid = (IN + OUT) / 2
        at = lambda s, y, r: o * r + d * s + UP * y                # s: -IN .. IN along the flight
        M = rot_y(-math.atan2(d[2], d[0]))
        for i in range(1, NS):
            s = -IN + 2 * IN * (i - 0.5) / (NS - 1)
            y = y0 + FLIGHT * i / NS
            box(wood, at(s, y - 0.025, mid), (IN / (NS - 1) + 0.02, 0.025, (OUT - IN) / 2 - 0.05), shade(WARM, tone()), M=M)
        for i in range(1, NS + 1):
            s = -IN + 2 * IN * (i - 1) / (NS - 1) + 0.02
            box(wood, at(s, y0 + FLIGHT * (i - 0.5) / NS - 0.03, mid), (0.012, FLIGHT / NS / 2 - 0.02, (OUT - IN) / 2 - 0.06), shade(DARK, 1.25), M=M, ch=0)
        for r in (IN + 0.03, OUT - 0.03):
            beam(wood, at(-IN, y0 - 0.02, r), at(IN, y1 - 0.12, r), 0.03, 0.13, shade(DARK, 1.35))
        balustrade(wood, at(-IN, y0 + 0.02, IN - 0.05), at(IN, y1 + 0.02, IN - 0.05), posts=(False, False))
        balustrade(wood, at(-IN, y0 + 0.02, OUT), at(IN, y1 + 0.02, OUT), posts=(True, k < FLIGHTS - 1))
        if k < FLIGHTS - 1:                                        # landing in the next corner
            cx, cz = CORNERS[(k + 1) % 4]
            for j in range(5):
                box(wood, v3(cx * mid, y1 - 0.03, cz * (IN - 0.03 + (j + 0.5) * (OUT - IN + 0.12) / 5)), ((OUT - IN) / 2 + 0.06, 0.03, (OUT - IN + 0.12) / 10 - 0.005), shade(WARM, tone()))
            for r in (IN + 0.02, OUT):
                beam(wood, v3(cx * (IN - 0.05), y1 - 0.13, cz * r), v3(cx * LEG, y1 - 0.13, cz * r), 0.04, 0.07, DARK)
            c1 = v3(cx * OUT, y1, cz * OUT)
            balustrade(wood, c1 - d * (OUT - IN), c1, posts=(False, True))
            n2 = v3(-o[0], 0, -o[2])
            balustrade(wood, c1, c1 + n2 * (OUT - IN), posts=(False, False))
    # the space under the first two flights is boarded in: a store with a little door
    for k in (0, 1):
        a, b = np.array(P(k, 0, 1.0)), np.array(P(k + 1, 0, 1.0))
        d, o = (b - a) / 2, norm(a + b)
        M = rot_y(-math.atan2(d[2], d[0]))
        n = 13
        for r in (IN + 0.0, OUT + 0.02):
            for i in range(n):
                s = -IN + 2 * IN * (i + 0.5) / n
                h = FLIGHT * k + FLIGHT * (i + 0.2) / n - 0.06
                if h > 0.08:
                    box(wood, o * r + d * s + UP * h / 2, (IN / n - 0.004, h / 2, 0.014), shade(WARM, tone(0.72, 0.9)), M=M)
    n = 5
    for i in range(n):                                             # its far end, and the door
        z = IN + (i + 0.5) * (OUT - IN) / n
        box(wood, v3(IN - 0.02, 1.45, z), (0.014, 1.45, (OUT - IN) / n / 2 - 0.004), shade(WARM, tone(0.78, 0.92)))
    for y in (0.35, 1.75):
        box(wood, v3(IN + 0.01, y, (IN + OUT) / 2), (0.018, 0.05, 0.42), DARK)
        box(solid, v3(IN + 0.03, y, OUT - 0.2), (0.008, 0.025, 0.14), IRON)
    sphere(solid, v3(IN + 0.04, 1.05, IN + 0.2), 0.03, GOLD, 7)

    # ---- the top deck: joists, boards around the stairwell, railings
    for z in (-2.95, -1.9, -0.8, 0.28):
        beam(wood, v3(-HALF, DECK - 0.13, z), v3(HALF, DECK - 0.13, z), 0.05, 0.075, DARK)
    beam(wood, v3(-IN, DECK - 0.13, IN - 0.05), v3(HALF, DECK - 0.13, IN - 0.05), 0.05, 0.075, DARK)
    beam(wood, v3(-HALF, DECK - 0.13, HALF - 0.05), v3(HALF, DECK - 0.13, HALF - 0.05), 0.05, 0.075, DARK)
    for x, z in ((IN + 0.05, IN), (HALF - 0.05, IN)):
        beam(wood, v3(x, DECK - 0.13, z), v3(x, DECK - 0.13, HALF), 0.05, 0.075, DARK)
    floor(DECK, -HALF, HALF, -HALF, 0.35)
    floor(DECK, -HALF, -OUT, 0.35, HALF - 0.38)
    floor(DECK, -IN, HALF, 0.35, IN)
    floor(DECK, IN, HALF, IN, HALF - 0.38)
    floor(DECK, -HALF, HALF, HALF - 0.38, HALF)
    for s in (-1, 1):                                              # fascia
        beam(wood, v3(-HALF, DECK - 0.1, s * (HALF + 0.02)), v3(HALF, DECK - 0.1, s * (HALF + 0.02)), 0.02, 0.11, shade(DARK, 1.3))
        beam(wood, v3(s * (HALF + 0.02), DECK - 0.1, -HALF), v3(s * (HALF + 0.02), DECK - 0.1, HALF), 0.02, 0.11, shade(DARK, 1.3))
    r = HALF - 0.08
    ring = [((-r, -r), (0, -r)), ((0, -r), (r, -r)), ((r, -r), (r, -0.7)), ((r, 0.8), (r, r)), ((r, r), (0, r)), ((0, r), (-r, r)), ((-r, r), (-r, 0.3)), ((-r, 0.3), (-r, -r)),
            ((-r, 0.3), (-IN, 0.3)), ((-IN, 0.3), (-IN, IN - 0.13)), ((-IN + 0.08, IN - 0.13), (IN - 0.1, IN - 0.13)), ((IN + 0.08, OUT), (IN + 0.08, r))]
    for a, b in ring:                                              # (the gate has posts of its own)
        balustrade(wood, v3(a[0], DECK, a[1]), v3(b[0], DECK, b[1]), posts=(a != (r, 0.8), b != (r, -0.7)))

    # ---- plates, rafters and the shingled roof with a small lantern on top
    for c in range(4):
        beam(wood, P(c, TOP + 0.08) - norm(P(c + 1, 0) - P(c, 0)) * 0.35, P(c + 1, TOP + 0.08) + norm(P(c + 1, 0) - P(c, 0)) * 0.35, 0.08, 0.1, shade(DARK, 1.15))
    beam(wood, v3(-LEG, TOP + 0.02, 0), v3(LEG, TOP + 0.02, 0), 0.07, 0.1, shade(DARK, 1.15))
    beam(wood, v3(0, TOP + 0.02, -LEG), v3(0, TOP + 0.02, LEG), 0.065, 0.09, shade(DARK, 1.15))
    R0, R1, RISE, EAVE = 3.85, 0.5, 2.35, TOP - 0.42
    Y = lambda q: EAVE + RISE * ((R0 - q) / (R0 - R1)) ** 1.22      # the slope steepens towards the top
    for c in range(4):
        for i in range(6):                                         # hip rafters follow the curve
            q0, q1 = R0 - 0.08 - (R0 - R1) * i / 6, R0 - 0.08 - (R0 - R1) * (i + 1) / 6
            beam(wood, P(c, Y(q0) - 0.1, q0), P(c, Y(q1) - 0.1, q1), 0.05, 0.06, DARK, ch=0)
        d, o = (P(c + 1, 0) - P(c, 0)) / (2 * LEG), norm(P(c, 0) + P(c + 1, 0))
        for t in (-2.0, -1.0, 0.0, 1.0, 2.0):
            for i in range(5):
                lo = max(R1, abs(t))
                q0, q1 = R0 - 0.08 - (R0 - 0.08 - lo) * i / 5, R0 - 0.08 - (R0 - 0.08 - lo) * (i + 1) / 5
                beam(wood, o * q0 + d * t + UP * (Y(q0) - 0.1), o * q1 + d * t + UP * (Y(q1) - 0.1), 0.035, 0.05, shade(DARK, 1.1), ch=0)
        ROWS = 12
        for i in range(ROWS):
            q0, q1 = R0 + 0.06 - (R0 - R1) * i / ROWS, R0 - (R0 - R1) * (i + 1.35) / ROWS
            qm = (q0 + q1) / 2
            ang = math.atan2(Y(max(R1, q1)) - Y(min(R0, q0)), q0 - q1) - 0.05
            wide = 2 * (qm - 0.02)
            x = -wide / 2
            L = (q0 - q1) / math.cos(ang) / 2
            yc = Y(min(R0, max(R1, qm))) + 0.035
            up = norm(o * math.sin(ang) + UP * math.cos(ang))
            run = norm(np.cross(up, d))
            while x < wide / 2 - 0.03:
                w = min(rng.uniform(0.17, 0.33), wide / 2 - x)
                if wide / 2 - x - w < 0.08:
                    w = wide / 2 - x
                g = tone(0.74, 1.0)
                box(wood, o * qm + d * (x + w / 2) + UP * (yc + rng.uniform(-0.006, 0.008)), (w / 2 - 0.006, 0.016, L * rng.uniform(0.97, 1.04)), (0.92 * g, 0.86 * g, 0.8 * g), M=np.column_stack([d, up, np.cross(d, up)]), ch=0)
                x += w
        for i in range(6):                                         # hip caps
            q0, q1 = R0 + 0.1 - (R0 - R1) * i / 6, R0 + 0.02 - (R0 - R1) * (i + 1) / 6
            beam(wood, P(c, Y(min(R0, q0)) + 0.07, q0), P(c, Y(max(R1, q1)) + 0.07, q1), 0.085, 0.022, shade(DARK, 1.35))
    top = EAVE + RISE
    box(wood, v3(0, top + 0.04, 0), (0.56, 0.07, 0.56), shade(DARK, 1.2))
    for sx in (-1, 1):
        for sz in (-1, 1):
            box(wood, v3(sx * 0.36, top + 0.42, sz * 0.36), (0.045, 0.34, 0.045), shade(DARK, 1.3))
    lathe(glow, [(0.0, top + 0.16), (0.15, top + 0.2), (0.2, top + 0.42), (0.13, top + 0.62), (0.0, top + 0.66)], 10, hexc('#ffd98f'))
    for y in (0.14, 0.7):
        lathe(solid, [(0.17, top + y - 0.02), (0.18, top + y + 0.02)], 10, IRON, cap=True)
    lathe(solid, [(0.72, top + 0.74), (0.5, top + 0.9), (0.2, top + 1.18), (0.05, top + 1.42), (0.02, top + 1.95)], 4, hexc('#3f6f6a'), cols=[hexc('#37605c'), hexc('#447a74'), hexc('#4d877f'), GOLD, GOLD], M=rot_y(math.pi / 4))
    lathe(solid, [(0.72, top + 0.74), (0.02, top + 0.76)], 4, shade(hexc('#37605c'), 0.5), M=rot_y(math.pi / 4))
    sphere(solid, v3(0, top + 1.5, 0), 0.08, GOLD, 8)
    # weather vane: an arrow with a leaping fish on it
    vy = top + 1.8
    cylinder(solid, v3(-0.5, vy, 0), v3(0.5, vy, 0), 0.014, 0.014, 5, GOLD)
    for k in range(7):
        t = (k - 3) / 3
        sphere(solid, v3(t * 0.24, vy + 0.16 + 0.07 * (1 - t * t), 0), 0.075 * (1 - 0.6 * t * t), GOLD, 6, squash=(1.1, 1, 0.3))
    box(solid, v3(-0.32, vy + 0.15, 0), (0.05, 0.09, 0.012), GOLD, M=rot_z(0.5))
    box(solid, v3(0.5, vy, 0), (0.07, 0.07, 0.01), GOLD, M=rot_z(math.pi / 4))
    box(solid, v3(-0.48, vy, 0), (0.08, 0.06, 0.01), GOLD)

    # ---- the outrigger the zip line is tied to, out through the gap on the +X side (cable tie: (2.3, DECK + 2.4, 0))
    ya = math.radians(20)
    q = v3(math.cos(ya), 0, math.sin(ya))
    tie = v3(2.3, DECK + 2.4, 0.0)
    beam(wood, tie - q * 1.2 + UP * 0.17, tie + q * 0.42 + UP * 0.17, 0.075, 0.1, shade(DARK, 1.3))
    beam(wood, v3(LEG, DECK + 2.36, -1.6), v3(LEG, DECK + 2.36, 1.6), 0.05, 0.06, shade(DARK, 1.2))
    for s in (0, 0.3):
        lathe(solid, [(0.09, -0.02), (0.1, 0.0), (0.09, 0.02)], 10, IRON, at=tie + q * s + UP * 0.03, M=rot_y(-ya) @ rot_z(math.pi / 2))
    for s in (-0.78, 0.88):                                       # the gate posts, a rope hanging open
        box(wood, v3(HALF - 0.08, DECK + 0.62, s), (0.055, 0.64, 0.055), shade(DARK, 1.3))
        lathe(solid, [(0.05, DECK + 1.26), (0.06, DECK + 1.3), (0.0, DECK + 1.38)], 6, RED, at=(HALF - 0.08, 0, s))
    rope(solid, v3(HALF - 0.08, DECK + 1.0, 0.88), v3(HALF - 0.12, DECK + 0.12, 0.98), 0.02, 0.013, 5, 5)

    # ---- what the watch keeps up here: a chart table, a locker to sit on, a coil of rope, lanterns, the flag
    tx, tz = -2.05, -2.2
    box(wood, v3(tx, DECK + 0.8, tz), (0.62, 0.025, 0.42), WARM, M=rot_y(0.0))
    for sx in (-1, 1):
        for sz in (-1, 1):
            box(wood, v3(tx + sx * 0.54, DECK + 0.39, tz + sz * 0.34), (0.035, 0.39, 0.035), DARK)
    sheet(solid, lambda u, v: v3(tx - 0.42 + 0.84 * u, DECK + 0.833 + 0.02 * max(0, abs(2 * u - 1) - 0.8) * 5, tz - 0.27 + 0.54 * v), 8, 2, lambda u, v: hexc('#e9d9ae') if min(u, v, 1 - u, 1 - v) > 0.06 else hexc('#c9b283'), flat=True)
    for (u, w, h, col) in ((-0.1, 0.17, 0.12, '#7fa36a'), (0.08, 0.1, 0.08, '#8fae74'), (0.2, 0.05, 0.05, '#7fa36a')):
        lathe(solid, [(w, 0.0), (w * 0.6, 0.003), (0, 0.004)], 9, hexc(col), at=(tx + u, DECK + 0.838, tz + u * 0.3))
    lathe(solid, [(0.045, 0), (0.05, 0.02), (0.0, 0.024)], 10, GOLD, at=(tx + 0.36, DECK + 0.838, tz + 0.16))
    cylinder(solid, v3(tx - 0.36, DECK + 0.85, tz - 0.2), v3(tx + 0.1, DECK + 0.85, tz - 0.24), 0.016, 0.016, 6, hexc('#a8382c'))
    box(wood, v3(2.35, DECK + 0.2, -2.0), (0.34, 0.2, 0.72), shade(WARM, 0.9))        # locker: seat height 0.45
    box(wood, v3(2.35, DECK + 0.425, -2.0), (0.38, 0.025, 0.76), WARM)
    for z in (-2.45, -1.55):
        box(solid, v3(2.0, DECK + 0.3, z), (0.012, 0.08, 0.03), IRON)
    for k in range(4):
        lathe(solid, [(0.2 - 0.012 * k, k * 0.035), (0.225 - 0.012 * k, k * 0.035 + 0.018), (0.2 - 0.012 * k, k * 0.035 + 0.036), (0.15, k * 0.035 + 0.018)], 14, shade(ROPE, 0.92 + 0.05 * (k % 2)), at=(2.45, DECK, 1.9))
    # lanterns: one over the deck, three down the stairwell on a long chain
    def lantern(p, s=1.0):
        lathe(glow, [(0.0, -0.13 * s), (0.075 * s, -0.12 * s), (0.085 * s, 0.0), (0.07 * s, 0.1 * s), (0.0, 0.11 * s)], 8, hexc('#ffd98f'), at=p)
        for y in (-0.14, 0.12):
            lathe(solid, [(0.0, y * s - 0.012), (0.1 * s, y * s - 0.01), (0.1 * s, y * s + 0.012), (0.0, y * s + 0.02)], 8, IRON, at=p)
        lathe(solid, [(0.1 * s, 0.13 * s), (0.03 * s, 0.21 * s), (0.0, 0.22 * s)], 8, IRON, at=p)
        for a in range(4):
            q_ = v3(math.cos(a * math.pi / 2 + 0.78), 0, math.sin(a * math.pi / 2 + 0.78)) * 0.092 * s
            cylinder(solid, p + q_ - UP * 0.13 * s, p + q_ + UP * 0.13 * s, 0.006, 0.006, 4, IRON)
    lantern(v3(0, DECK + 2.0, -1.2), 1.25)
    cylinder(solid, v3(0, DECK + 2.25, -1.2), v3(0, TOP, -1.2), 0.008, 0.008, 4, IRON)
    cylinder(solid, v3(0, 2.75, 0), v3(0, DECK - 0.05, 0), 0.008, 0.008, 4, IRON)
    for y in (2.55, 5.0, 7.45):
        lantern(v3(0, y, 0), 1.35)
    fp = v3(-HALF + 0.08, 0, -HALF + 0.08)
    cylinder(wood, fp + UP * (DECK + 0.6), fp + UP * (DECK + 0.6) + v3(-0.75, 1.5, -0.75), 0.028, 0.02, 6, WARM)
    e = fp + UP * (DECK + 2.05) + v3(-0.72, 0, -0.72)
    sheet(cloth, lambda u, v: e + v3(-0.95 * u, -0.02 - 0.62 * v * (1 - 0.35 * u) - 0.1 * u, -0.3 * u + 0.05 * math.sin(u * 6)), 7, 3, lambda u, v: RED if v < 0.5 else PAINT_WHITE,
          wind=lambda u, v: (0.2 + 0.8 * u, 0.3), flat=True)
    out(emit, 'watchtower', tri_planks=wood, solid=solid, glow=glow, canvas=cloth)


def deck_bell(emit):
    """A ship's bell to hang under the roof plate (origin on its hook) and its clapper with the pull rope."""
    solid = MB()
    cylinder(solid, v3(0, 0, 0), v3(0, -0.1, 0), 0.014, 0.014, 6, IRON)
    lathe(solid, [(0.0, -0.09), (0.06, -0.1), (0.095, -0.14), (0.11, -0.22), (0.125, -0.31), (0.165, -0.39), (0.17, -0.41), (0.15, -0.405), (0.1, -0.3), (0.0, -0.16)], 18, GOLD,
          cols=[shade(GOLD, f) for f in (0.9, 1.0, 1.08, 1.0, 1.0, 1.12, 0.95, 0.55, 0.4, 0.35)])
    out(emit, 'deckBell', solid=solid)
    solid = MB()
    cylinder(solid, v3(0, -0.16, 0), v3(0, -0.4, 0), 0.01, 0.01, 5, IRON)
    sphere(solid, v3(0, -0.41, 0), 0.035, IRON, 7)
    cylinder(solid, v3(0, -0.43, 0), v3(0, -0.86, 0), 0.011, 0.013, 6, ROPE)
    sphere(solid, v3(0, -0.88, 0), 0.032, shade(ROPE, 0.9), 7)
    out(emit, 'deckClapper', solid=solid)


def build_tower(emit):
    watchtower(emit)
    deck_bell(emit)
