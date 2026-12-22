"""The cable car (src/world/cable places it, src/game/cable runs it).

cableHall  a station. y = 0 is its floor, +Z looks out along the line, x = 0 lies between the two docks (at x = +-2.4).
           One comes up from behind (-Z). The ropes hang at y = 4.6. Its `paint` parts take the tint of the station.
cableTop, cableLow   what only the one or the other has in it: the winding engine above, luggage and walking sticks below.
cableWheel     the big wheel the haul rope runs round, middle in the origin (it turns at (0, 4.5, -4.2)).
cableFly, cableGovernor   the flywheel and the governor of the engine, each turning about its origin (see ENGINE).
cableTowerA .. C   the towers, y = 0 where the ropes lie on them, +Z downhill; their feet reach down to the slope (FEET).
cableCabin   a cabin (`paint` takes its tint) without what moves: y = 0 is the floor, the door is on +X, the rope at y = 4.6.
cableTruck     the carriage on the rope, origin on its pin (0, 4.72 over the floor).
cableGate      the sliding gate (tinted too), cableLever the handle (turns about Z), each about its origin.
"""
import math
import random

import numpy as np
import kit
from kit import MB, UP, cylinder, hexc, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, out
from scenery_finery import hung_lamp
from scenery_rail import BRASS, STONES, box, flower_box, tint, trunk
from scenery_tower import balustrade, beam
from skit import DARK, IRON, WARM, lathe, sheet, sphere, torus
from wood_kit import bolt, shingles

Z0 = (0.0, 0.0)
WHITE = (1.0, 1.0, 1.0)                                  # the tint of the placement makes the colour
CREAM = hexc('#f3e9d2')
APART, HANG = 2.4, 4.6
HALF, BACK, FRONT, DOCK = 4.3, -7.6, 2.6, -1.75          # the plinth: half its width, its ends, where the hall gives way to the docks
ISLE = 1.24                                              # half the width of the platform between the docks
GROUND = -0.7
PX, PZ = 3.95, (-7.2, -4.45, -1.7, 2.2)                  # the posts
EAVE, FALL, OVER = 5.42, 0.5, 0.95
ENGINE = (-3.05, -4.45)


# ------------------------------------------------------------------ the ropes, as src/world/cable/line.ts has them
LENGTH = math.hypot(398 - 171, -106 + 190)
FLOORS = (103.05, 7.35)
TOWERS = {'A': (30, 104.7), 'B': (112, 52.0), 'C': (178, 35.6)}
HOLDS = [(-8, FLOORS[0] + HANG), (4.4, FLOORS[0] + HANG)] + list(TOWERS.values()) + [(LENGTH - 4.4, FLOORS[1] + HANG), (LENGTH + 8, FLOORS[1] + HANG)]
#   the ground under the feet of each tower, against the rope: (x < 0, z < 0), (x > 0, z < 0), (x < 0, z > 0), (x > 0, z > 0)
FEET = {'A': (-15.5, -15.2, -19.8, -18.6), 'B': (-18.4, -19.1, -20.5, -22.1), 'C': (-15.5, -17.2, -17.2, -18.5)}


def rough(s):
    k = 1
    while k < len(HOLDS) - 1 and HOLDS[k][0] < s:
        k += 1
    (a, p), (b, q) = HOLDS[k - 1], HOLDS[k]
    t = min(1, max(0, (s - a) / (b - a)))
    return p + (q - p) * t - ((b - a) * 0.014 * 4 * t * (1 - t) if b - a > 20 else 0)


def rope_at(s):
    w = [math.exp(-((k * 0.45 / 1.5) ** 2) / 2) for k in range(-8, 9)]
    return sum(f * rough(s + k * 0.45) for f, k in zip(w, range(-8, 9))) / sum(w)


# ------------------------------------------------------------------ stations
def courses(stone, rng, a, b, y0, y1, n, thick=0.16):
    """A wall of dressed blocks from a to b (x, z), its face to the right of that way."""
    a, b = v3(a[0], 0, a[1]), v3(b[0], 0, b[1])
    L = float(np.linalg.norm(b - a))
    d = (b - a) / L
    face = np.cross(UP, d)
    M = np.column_stack([d, UP, np.cross(d, UP)])
    h = (y1 - y0) / n
    for r in range(n):
        s = -0.3 if r % 2 else 0.0
        while s < L - 0.01:
            w = rng.uniform(0.5, 0.95)
            p, q = max(0, s), min(L, s + w)
            if L - q < 0.28:
                q = L
            box(stone, a + d * (p + q) / 2 + UP * (y0 + h * (r + 0.5)) + face * (thick - rng.uniform(0, 0.014)), ((q - p) / 2 - 0.006, h / 2 - 0.005, thick), rng.choice(STONES), M=M, ch=0.018)
            s = q if q == L else s + w


def flags(stone, rng, x0, x1, z0, z1, y, size=0.75, half=0.05):
    nz = max(1, round((z1 - z0) / size))
    for j in range(nz):
        za, zb = z0 + (z1 - z0) * j / nz, z0 + (z1 - z0) * (j + 1) / nz
        x = x0 - (0.35 if j % 2 else 0)
        while x < x1 - 0.01:
            w = rng.uniform(0.6, 1.0) * size * 1.25
            a, b = max(x0, x), min(x1, x + w)
            if x1 - b < 0.25:
                b = x1
            box(stone, v3((a + b) / 2, y - half + rng.uniform(-0.006, 0), (za + zb) / 2), ((b - a) / 2 - 0.006, half, (zb - za) / 2 - 0.006), rng.choice(STONES), ch=0.012)
            x = b if b == x1 else x + w


def plinth(wood, stone, rng):
    for a, b in (((-HALF, BACK), (-1.3, BACK)), ((1.3, BACK), (HALF, BACK))):      # behind, either side of the steps
        courses(stone, rng, b, a, -1.5, -0.1, 4)
    courses(stone, rng, (-HALF, BACK), (-HALF, DOCK), -1.5, -0.1, 4)
    courses(stone, rng, (HALF, DOCK), (HALF, BACK), -1.5, -0.1, 4)
    for s in (-1, 1):
        p, q = (s * HALF, DOCK), (s * ISLE, DOCK)
        courses(stone, rng, *((p, q) if s < 0 else (q, p)), -1.0, -0.1, 3)
        p, q = (s * ISLE, DOCK), (s * ISLE, FRONT)
        courses(stone, rng, *((p, q) if s < 0 else (q, p)), -1.4, -0.1, 4)
    courses(stone, rng, (-ISLE, FRONT), (ISLE, FRONT), -1.9, -0.1, 5)
    # a rim of long slabs, boards inside it
    r = 0.17
    def rim(ax, az, bx, bz):
        L = math.hypot(bx - ax, bz - az)
        n = max(1, round(L / 1.15))
        for i in range(n):
            t = (i + 0.5) / n
            hx, hz = (L / n / 2 - 0.004, r) if abs(bx - ax) > abs(bz - az) else (r, L / n / 2 - 0.004)
            box(stone, v3(ax + (bx - ax) * t, -0.05, az + (bz - az) * t), (hx, 0.05, hz), shade(rng.choice(STONES), 1.04), ch=0.014)
    rim(-HALF, BACK + r, HALF, BACK + r)
    for s in (-1, 1):
        rim(s * (HALF - r), BACK + 2 * r, s * (HALF - r), DOCK)
        rim(s * (HALF - 2 * r), DOCK - r, s * (ISLE), DOCK - r)
        rim(s * (ISLE - r + 0.03), DOCK, s * (ISLE - r + 0.03), FRONT - 2 * r)
    rim(-ISLE - 0.03, FRONT - r, ISLE + 0.03, FRONT - r)
    n = 50
    X = HALF - 2 * r
    for i in range(n):
        x = -X + 2 * X * (i + 0.5) / n
        end = FRONT - 2 * r if abs(x) < ISLE - 2 * r + 0.03 else DOCK - 2 * r
        cuts = [BACK + 2 * r, rng.uniform(-5.6, -3.4), end] if end < 0 else [BACK + 2 * r, rng.uniform(-5.6, -4), rng.uniform(-1.4, 0.4), end]
        for a, b in zip(cuts, cuts[1:]):
            box(wood, v3(x, -0.034 + rng.uniform(-0.002, 0.002), (a + b) / 2), (X / n - 0.004, 0.026, (b - a) / 2 - 0.003), tint(rng, 0.8, 1.0), ch=0)
    box(stone, v3(0, -0.12, (BACK + DOCK) / 2), (HALF - 0.3, 0.03, (DOCK - BACK) / 2 - 0.3), (0.3, 0.27, 0.24), ch=0)
    for k in range(3):                                   # the steps, between low walls
        z = BACK - 0.18 - 0.36 * k
        y = -0.175 * (k + 1)
        for a, b in ((-1.1, -0.25), (-0.25, 0.42), (0.42, 1.1)) if k % 2 else ((-1.1, -0.42), (-0.42, 0.3), (0.3, 1.1)):
            box(stone, v3((a + b) / 2, y - 0.19, z - 0.01), ((b - a) / 2 - 0.004, 0.19, 0.2), rng.choice(STONES), ch=0.02)
    for s in (-1, 1):
        box(stone, v3(s * 1.29, -0.55, BACK - 0.58), (0.17, 0.55, 0.58), rng.choice(STONES), ch=0.03)
        box(stone, v3(s * 1.29, 0.04, BACK - 0.58), (0.21, 0.05, 0.62), shade(STONES[2], 1.0), ch=0.02)
        flags(stone, rng, *sorted((s * (ISLE + 0.02), s * 3.62)), DOCK + 0.02, FRONT - 0.05, GROUND + 0.05, 0.72, 0.08)


def lattice(wood, a, b, y0, y1, nx, ny, col=DARK, frame=0.035):
    """A window of thin bars between two points of the floor."""
    a, b = np.array(a, float), np.array(b, float)
    for y in (y0, y1):
        beam(wood, a + UP * y, b + UP * y, frame, frame, col, ch=0)
    for p in (a, b):
        box(wood, p + UP * (y0 + y1) / 2, (frame, (y1 - y0) / 2, frame), col, ch=0)
    for i in range(1, nx):
        p = a + (b - a) * i / nx
        box(wood, p + UP * (y0 + y1) / 2, (0.011, (y1 - y0) / 2, 0.011), shade(WARM, 0.9), ch=0)
    for j in range(1, ny):
        y = y0 + (y1 - y0) * j / ny
        beam(wood, a + UP * y, b + UP * y, 0.01, 0.011, shade(WARM, 0.95), ch=0)


def frame(wood, solid, paint, stone, rng):
    """Posts, plates and ties of squared timber, with knees; walls to the height of the hand."""
    dark = shade(DARK, 1.3)
    for z in PZ:
        for s in (-1, 1):
            x = s * PX
            foot = 0.0
            if z > DOCK + 0.1:                           # the front posts stand outside the docks on piers of their own
                for k in range(4):
                    t = rng.uniform(0.76, 0.94)
                    box(stone, v3(x, -0.24 - 0.4 * k, z), (0.27 + 0.03 * k, 0.195, 0.27 + 0.03 * k), (t, t * 0.99, t * 0.95), ch=0.025)
                foot = -0.04
            box(stone, v3(x, foot + 0.07, z), (0.21, 0.07, 0.21), STONES[0], ch=0.03)
            box(wood, v3(x, 2.7, z), (0.115, 2.6, 0.115), dark, ch=0.018)
            for y in (0.3, 4.7):
                box(solid, v3(x, y, z), (0.121, 0.03, 0.121), IRON, ch=0)
            d = 1 if s < 0 else -1
            for e in (v3(d, 0, 0), *(v3(0, 0, q) for q in ((1,) if z == PZ[0] else (-1,) if z == PZ[-1] else (-1, 1)))):      # knees
                r = 0.62 if abs(e[0]) else 0.8
                if abs(e[0]) and z > DOCK - 0.3:
                    r = 0.5
                p = [v3(x, 5.2 - r, z) + e * 0.1, v3(x, 5.2 - r * 0.45, z) + e * r * 0.34, v3(x, 5.17, z) + e * r]
                for a, b in zip(p, p[1:]):
                    beam(wood, a, b, 0.045, 0.06, shade(DARK, 1.5), ch=0)
        beam(wood, v3(-PX - 0.3, 5.3, z), v3(PX + 0.3, 5.3, z), 0.1, 0.13, dark, ch=0.018)
        for s in (-1, 1):
            bolt(solid, v3(s * PX, 5.3, z + 0.1), v3(0, 0, 1)); bolt(solid, v3(s * PX, 5.3, z - 0.1), v3(0, 0, -1))
        rise = PX * FALL
        box(wood, v3(0, 5.4 + rise / 2, z), (0.08, rise / 2, 0.08), dark, ch=0.012)        # king post with its struts
        for s in (-1, 1):
            beam(wood, v3(s * 0.05, 5.55, z), v3(s * PX * 0.52, 5.36 + rise * 0.48, z), 0.05, 0.055, dark, ch=0)
            beam(wood, v3(s * (PX + 0.72), EAVE - 0.72 * FALL - 0.09, z), v3(0, EAVE + rise - 0.09, z), 0.055, 0.075, dark, ch=0)
    for s in (-1, 1):
        beam(wood, v3(s * PX, 5.34, PZ[0] - 0.62), v3(s * PX, 5.34, PZ[-1] + 0.5), 0.085, 0.1, shade(DARK, 1.2), ch=0.014)
        q = s * PX * 0.52
        beam(wood, v3(q, EAVE + PX * 0.48 * FALL - 0.17, PZ[0] - 0.6), v3(q, EAVE + PX * 0.48 * FALL - 0.17, PZ[-1] + 0.5), 0.05, 0.065, dark, ch=0)
    beam(wood, v3(0, EAVE + PX * FALL - 0.16, PZ[0] - 0.6), v3(0, EAVE + PX * FALL - 0.16, PZ[-1] + 0.5), 0.06, 0.09, dark, ch=0)
    # what the ropes end at
    beam(wood, v3(-PX, HANG, PZ[0]), v3(PX, HANG, PZ[0]), 0.1, 0.12, dark, ch=0.018)
    for s in (-1, 1):
        c = v3(s * APART, HANG, PZ[0])
        box(solid, c + v3(0, 0, 0.115), (0.11, 0.15, 0.02), IRON, ch=0.006)
        cylinder(solid, c + v3(0, 0, 0.1), c + v3(0, 0, 0.34), 0.06, 0.045, 10, shade(IRON, 1.2))
        for a in (-1, 1):
            for b in (-1, 1):
                sphere(solid, c + v3(a * 0.075, b * 0.11, 0.138), 0.014, shade(IRON, 1.5), 5)
    # walls: panels to the hip, lattice under the plates
    for s in (-1, 1):
        for z0, z1 in ((PZ[0], PZ[1]), (PZ[1], PZ[2])):
            panel(wood, paint, rng, v3(s * PX, 0, z0 + 0.115), v3(s * PX, 0, z1 - 0.115))
            lattice(wood, v3(s * PX, 0, z0 + 0.12), v3(s * PX, 0, z1 - 0.12), 4.25, 5.05, 12, 3)
        panel(wood, paint, rng, v3(s * 1.44, 0, PZ[0]), v3(s * (PX - 0.115), 0, PZ[0]))
        lattice(wood, v3(s * 1.47, 0, PZ[0]), v3(s * (PX - 0.14), 0, PZ[0]), 1.06, 2.98, 9, 7)
        box(wood, v3(s * 1.33, 1.6, PZ[0]), (0.09, 1.6, 0.09), dark, ch=0.014)
        beam(wood, v3(s * 1.24, 2.62, PZ[0]), v3(s * 0.86, 3.02, PZ[0]), 0.04, 0.05, shade(DARK, 1.5), ch=0)
    beam(wood, v3(-PX + 0.1, 3.1, PZ[0]), v3(PX - 0.1, 3.1, PZ[0]), 0.085, 0.1, dark, ch=0.014)
    box(paint, v3(0, 3.62, PZ[0] - 0.03), (1.36, 0.34, 0.035), shade(WHITE, 0.92), ch=0.01)      # the name goes on this, outside and in
    for y in (3.27, 3.97):
        box(solid, v3(0, y, PZ[0] - 0.03), (1.42, 0.035, 0.055), BRASS, ch=0.008)
    for s in (-1, 1):
        box(solid, v3(s * 1.4, 3.62, PZ[0] - 0.03), (0.035, 0.38, 0.055), BRASS, ch=0.008)
        box(wood, v3(s * 1.4, 4.24, PZ[0]), (0.045, 0.25, 0.045), dark, ch=0)


def panel(wood, paint, rng, a, b):
    """Boards between two posts, painted, with a rail for the hand on them."""
    L = float(np.linalg.norm(b - a))
    d = (b - a) / L
    M = np.column_stack([d, UP, np.cross(d, UP)])
    n = max(2, round(L / 0.17))
    for i in range(n):
        box(paint, a + d * L * (i + 0.5) / n + UP * 0.5, (L / n / 2 - 0.004, 0.42, 0.016), shade(WHITE, rng.uniform(0.86, 1.0)), M=M, ch=0)
    for y in (0.09, 0.9):
        beam(wood, a + UP * y, b + UP * y, 0.035, 0.045, shade(DARK, 1.4), ch=0)
    beam(wood, a + UP * 0.98, b + UP * 0.98, 0.075, 0.028, WARM)


def roof(wood, solid, paint, far, rng):
    z0, z1 = PZ[0] - 0.75, PZ[-1] + 0.75
    W = PX + OVER
    ridge = EAVE + PX * FALL

    def surf(s):
        def at(u, t):
            e = abs((u - (z0 + z1) / 2) / ((z1 - z0) / 2))
            return v3(s * W * t, ridge + 0.1 - FALL * W * t - 0.32 * math.sin(math.pi * t) * 0.5 + 0.3 * t ** 3 * (0.35 + 0.65 * min(1.1, e) ** 5) + 0.14 * min(1.1, e) ** 4 * (1 - t), u)
        return at
    for s in (1, -1):
        f = surf(s)
        shingles(wood, rng, f, z0, z1, 15, tone=(0.58, 0.9), wide=(0.17, 0.34), moss=0.25)
        sheet(far, lambda a, b: f(z0 + (z1 - z0) * a, b) + UP * 0.05, 8, 7, (0.7, 0.66, 0.58), flip=s < 0)
        for under in (False, True):
            sheet(wood, lambda a, b: f(z0 + 0.03 + (z1 - z0 - 0.06) * a, b * 0.985) + UP * (0.012 if not under else -0.02), 14, 9, shade(WARM, 0.85 if under else 0.5), flip=(s > 0) == under)
        for i in range(12):                              # rafters under the boards
            z = z0 + 0.35 + (z1 - z0 - 0.7) * i / 11
            q = [f(z, t) - UP * 0.055 for t in np.linspace(0.02, 0.97, 6)]
            for a, b in zip(q, q[1:]):
                beam(wood, a, b, 0.026, 0.035, shade(DARK, 1.6), ch=0)
        q = [f(z, 0.99) - UP * 0.045 for z in np.linspace(z0, z1, 15)]
        for a, b in zip(q, q[1:]):
            beam(wood, a, b, 0.017, 0.06, shade(DARK, 1.7), ch=0)
        for z in (z0, z1):                               # barge boards
            q = [f(z, t) - UP * 0.03 for t in np.linspace(0, 1.0, 10)]
            for a, b in zip(q, q[1:]):
                beam(paint, a, b, 0.024, 0.11, shade(WHITE, 0.95), ch=0)
                beam(solid, a + UP * 0.1, b + UP * 0.1, 0.034, 0.014, BRASS, ch=0)
    q = [surf(1)(z, 0) + UP * 0.07 for z in np.linspace(z0 - 0.05, z1 + 0.05, 15)]
    tube(wood, q, [0.1] * 15, 8, [shade(DARK, 1.5 + 0.2 * (k % 2)) for k in range(15)], [Z0] * 15, squash=[(1.1, 0.75)] * 15)
    for z, d in ((z0, -1), (z1, 1)):                     # the gables: a fan of boards; on the ridge a curl like a wave or a cloud
        zz = PZ[0] if d < 0 else PZ[-1]
        for i in range(-7, 8):
            x = i * 0.47
            h = (PX - abs(x)) * FALL - 0.22
            if h > 0.1:
                box(paint, v3(x, 5.43 + h / 2, zz + d * 0.02), (0.075, h / 2, 0.012), shade(WHITE, 0.84 if i % 2 else 1.0), ch=0)
        p = surf(1)(z, 0) + UP * 0.1
        cur = [p + v3(0, 0.16 + 0.34 * t - 0.0 * t, d * 0.0) + v3(0, math.sin(5.6 * t) * 0.16 * (1 - 0.5 * t), d * (0.05 + 0.26 * (1 - math.cos(5.6 * t)) * (1 - 0.55 * t))) for t in np.linspace(0, 1, 14)]
        tube(solid, [p - UP * 0.1] + cur, [0.07] + [0.062 - 0.042 * t for t in np.linspace(0, 1, 14)], 8, [BRASS] * 15, [Z0] * 15)


def bench(wood, x, z0, z1, s):
    """Along a side wall, facing the middle (s: which side)."""
    L = (z1 - z0) / 2
    zc = (z0 + z1) / 2
    for i in range(4):
        box(wood, v3(x + s * (0.17 - 0.11 * i), 0.44, zc), (0.05, 0.018, L), tint_warm(i), ch=0.006)
    for z in (z0 + 0.2, zc, z1 - 0.2):
        box(wood, v3(x, 0.395, z), (0.2, 0.03, 0.03), shade(DARK, 1.4), ch=0)
        for q in (-0.15, 0.15):
            box(wood, v3(x + q, 0.19, z), (0.028, 0.19, 0.03), shade(DARK, 1.4), ch=0)


def tint_warm(i):
    return shade(WARM, 0.92 + 0.07 * ((i * 3) % 4) / 3)


def engine(solid, stone):
    """The winding engine: a bed of stone, a cast frame, a belt up to the shaft of the big wheel. Flywheel and governor turn on their own."""
    x, z = ENGINE
    box(stone, v3(x + 0.05, 0.09, z), (0.5, 0.09, 1.0), STONES[0], ch=0.03)
    green, red = hexc('#2f5b4e'), hexc('#b8402e')
    for q in (-0.24, 0.24):                              # two cast frames that carry the shaft of the flywheel
        for w in (-1, 1):
            tube(solid, [v3(x + q, 0.18, z + w * 0.5), v3(x + q, 0.5, z + w * 0.3), v3(x + q, 0.98, z + w * 0.09)], [0.05, 0.042, 0.05], 8, [green] * 3, [Z0] * 3)
            box(solid, v3(x + q, 0.2, z + w * 0.5), (0.07, 0.025, 0.1), green, ch=0.01)
            bolt(solid, v3(x + q, 0.22, z + w * 0.56), UP, 0.022)
        cylinder(solid, v3(x + q - 0.05, 0.98, z), v3(x + q + 0.05, 0.98, z), 0.1, 0.1, 14, BRASS)
    cylinder(solid, v3(x - 0.36, 0.98, z), v3(x + 0.42, 0.98, z), 0.032, 0.032, 10, shade(IRON, 1.8))
    # cylinder and guide in front, the crank on the end of the shaft
    cylinder(solid, v3(x + 0.4, 0.42, z + 0.78), v3(x + 0.4, 0.6, z + 0.5), 0.12, 0.12, 16, red)
    for t in (0, 1):
        c = v3(x + 0.4, 0.42 + 0.18 * t, z + 0.78 - 0.28 * t)
        torus(solid, c, 0.12, 0.018, BRASS, 18, 6, M=rot_x(-math.atan2(0.28, 0.18)))
    box(solid, v3(x + 0.4, 0.3, z + 0.72), (0.09, 0.14, 0.12), green, ch=0.02)
    # the column with the gauge and the big lever of the machinist
    lathe(solid, [(0.13, 0.0), (0.13, 0.04), (0.06, 0.08), (0.045, 0.7), (0.07, 0.75), (0.07, 0.78)], 14, green, at=(x + 0.25, 0.18, z - 0.78))
    c = v3(x + 0.27, 1.12, z - 0.78)
    M = rot_z(-math.pi / 2)
    lathe(solid, [(0.0, -0.03), (0.17, -0.03), (0.18, 0.0), (0.18, 0.03), (0.155, 0.04), (0.15, 0.022)], 22, BRASS, at=c, M=M)
    lathe(solid, [(0.151, 0.023), (0.0, 0.0231)], 22, CREAM, at=c, M=M)
    for k in range(9):
        a = -2.2 + 4.4 * k / 8
        box(solid, c + v3(0.0245, math.cos(a) * 0.125, math.sin(a) * 0.125), (0.001, 0.016, 0.005), hexc('#222222'), M=rot_x(a), ch=0)
    beam(solid, c + v3(0.027, -0.03, -0.02), c + v3(0.027, 0.09, 0.07), 0.002, 0.006, red, ch=0)
    # the belt: over a pulley on the shaft that runs in under the big wheel's gear
    top, X = 5.0, x - 0.02
    for w in (-1, 1):
        beam(solid, v3(X, 0.98, z + w * 0.3), v3(X, top, z + w * 0.24), 0.045, 0.006, hexc('#4a3020'), ch=0)
    n = 14
    pts = [v3(0, top + 0.24 * math.sin(a), z + 0.24 * math.cos(a)) for a in np.linspace(0, math.pi, n)]
    for a, b in zip(pts, pts[1:]):
        beam(solid, a + v3(X, 0, 0), b + v3(X, 0, 0), 0.045, 0.006, hexc('#4a3020'), ch=0)
    cylinder(solid, v3(X - 0.06, top, z), v3(X + 0.06, top, z), 0.232, 0.232, 22, IRON)
    cylinder(solid, v3(X - 0.14, top, z), v3(-0.2, top, z), 0.035, 0.035, 10, shade(IRON, 1.7))
    for q in (X + 0.18, -1.3):
        box(solid, v3(q, 5.09, z), (0.05, 0.1, 0.07), IRON, ch=0.01)
    lathe(solid, [(0.05, 0.0), (0.2, 0.0), (0.24, 0.07), (0.05, 0.11)], 20, BRASS, at=(-0.24, top, z), M=rot_z(math.pi / 2))
    # kept out of reach
    for a, b in ((v3(x - 0.65, 0, z + 1.28), v3(x + 0.95, 0, z + 1.28)), (v3(x + 0.95, 0, z + 1.28), v3(x + 0.95, 0, z - 1.28)), (v3(x + 0.95, 0, z - 1.28), v3(x - 0.65, 0, z - 1.28))):
        L = float(np.linalg.norm(b - a))
        for i in range(round(L / 0.85) + 1):
            p = a + (b - a) * i / round(L / 0.85)
            lathe(solid, [(0.04, 0.0), (0.02, 0.03), (0.016, 0.74), (0.03, 0.76), (0.034, 0.79), (0.0, 0.82)], 9, BRASS, at=p)
        for y in (0.42, 0.72):
            cylinder(solid, a + UP * y, b + UP * y, 0.011, 0.011, 7, BRASS)
    # an oil can and rags on the bed
    lathe(solid, [(0.05, 0.0), (0.05, 0.05), (0.012, 0.1), (0.008, 0.2)], 12, BRASS, at=(x + 0.35, 0.18, z - 0.3))


def waiting(wood, solid, rng):
    """What stands in the hall by the sea in place of the engine: luggage for the mountain, a rack of walking sticks."""
    t, w = MB(), MB()
    trunk(t, w, 0, 0, (0.4, 0.2, 0.26), 0.1, hexc('#8c5a34'), 0.0)
    trunk(t, w, 0.03, 0.02, (0.3, 0.12, 0.2), -0.14, hexc('#3f6b62'), 0.4)
    trunk(t, w, 0.86, 0.02, (0.24, 0.26, 0.17), 0.25, hexc('#a5452f'), 0.0)
    M, at = rot_y(math.pi / 2), v3(-3.4, 0, -4.2)
    solid.merge(t, M, at); wood.merge(w, M, at)
    x, z = -3.62, -6.2
    for s in (-1, 1):
        for y in (0.2, 0.72):
            box(wood, v3(x, y, z + s * 0.3), (0.12, 0.02, 0.02), DARK, ch=0)
        for q in (-0.12, 0.12):
            box(wood, v3(x + q, 0.4, z + s * 0.3), (0.018, 0.4, 0.018), DARK, ch=0)
    for y in (0.2, 0.72):
        for q in (-0.12, 0.12):
            box(wood, v3(x + q, y, z), (0.018, 0.02, 0.32), WARM, ch=0)
    box(wood, v3(x, 0.05, z), (0.13, 0.015, 0.32), WARM, ch=0)
    for i in range(6):
        p = v3(x + rng.uniform(-0.07, 0.07), 0.065, z - 0.24 + 0.095 * i)
        q = p + v3(rng.uniform(-0.06, 0.06), rng.uniform(1.05, 1.25), rng.uniform(-0.05, 0.05))
        tube(wood, [p, (p + q) / 2 + v3(0.012, 0, 0.01), q], [0.012, 0.015, 0.019], 7, [shade(WARM, rng.uniform(0.7, 1.1))] * 3, [Z0] * 3)
        torus(solid, q - UP * 0.16, 0.02, 0.004, hexc('#b8402e'), 8, 4)


def hall(emit):
    rng = random.Random(21)
    wood, solid, stone, glow, paint, tiles, far = MB(), MB(), MB(), MB(), MB(), MB(), MB()
    plinth(wood, stone, rng)
    frame(wood, solid, paint, stone, rng)
    for s in (-1, 1):                                    # railings: along the docks, open where the gate of the cabin is
        balustrade(wood, v3(s * 1.42, 0, DOCK - 0.12), v3(s * (PX - 0.14), 0, DOCK - 0.12), posts=(False, False), step=0.17)
        balustrade(wood, v3(s * 1.1, 0, DOCK - 0.12), v3(s * 1.1, 0, -0.68), posts=(True, True), step=0.17)
        balustrade(wood, v3(s * 1.1, 0, 0.68), v3(s * 1.1, 0, FRONT - 0.14), posts=(True, True), step=0.17)
        box(wood, v3(s * 1.36, 0.53, DOCK - 0.12), (0.05, 0.58, 0.05), shade(DARK, 1.25))
        for z in (-0.68, 0.68):                          # brass caps beside the gate
            sphere(solid, v3(s * 1.1, 1.2, z), 0.05, BRASS, 10)
        for d in (0.36, -0.4):
            hung_lamp(solid, glow, v3(s * 1.1, 2.72, PZ[0] + d), 1.0, 0)
            q = [v3(s * 1.33, 2.86, PZ[0]), v3(s * 1.2, 3.0, PZ[0] + d * 0.6), v3(s * 1.1, 2.9, PZ[0] + d)]
            tube(solid, q, [0.014] * 3, 6, [IRON] * 3, [Z0] * 3)
    bench(wood, 3.5, -7.0, -2.2, 1)
    balustrade(wood, v3(-1.1, 0, FRONT - 0.14), v3(1.1, 0, FRONT - 0.14), posts=(False, False), step=0.17)
    lathe(paint, [(0.09, 0.0), (0.09, 0.04), (0.055, 0.09), (0.06, 0.3), (0.036, 0.36), (0.03, 1.9), (0.05, 1.94), (0.03, 1.98), (0.03, 2.1), (0.07, 2.14), (0.001, 2.142)], 12, shade(WHITE, 0.85), at=(0, 0, FRONT - 0.32))
    hung_lamp(solid, glow, v3(0, 2.34, FRONT - 0.32), 1.15, 0)
    for s in (-1, 1):                                    # the wheel hangs from two beams
        beam(wood, v3(s * 0.28, 5.3, PZ[0]), v3(s * 0.28, 5.3, PZ[2]), 0.08, 0.12, shade(DARK, 1.2), ch=0.014)
    box(solid, v3(0, 5.16, -4.2), (0.34, 0.03, 0.16), IRON, ch=0.01)
    cylinder(solid, v3(0, 5.18, -4.2), v3(0, 4.62, -4.2), 0.07, 0.07, 14, shade(IRON, 1.6))
    a, b = MB(), MB()
    flower_box(rng, a, b, 0, 0)
    for s in (-1, 1):
        wood.merge(a, None, v3(s * 2.2, -0.36 + GROUND, BACK - 0.24)); solid.merge(b, None, v3(s * 2.2, -0.36 + GROUND, BACK - 0.24))
    roof(tiles, solid, paint, far, rng)
    far.merge(wood)                                      # from afar the roof is a plain surface
    wood.merge(tiles)
    out(emit, 'cableHall', tri_planks=wood, tri_stone=stone, solid=solid, paint=paint, glow=glow)
    emit('cableHall', 'tri-wood', 2, far, **HARD)


def fittings(emit):
    rng = random.Random(5)
    wood, solid, stone = MB(), MB(), MB()
    bench(wood, -3.5, -7.0, -6.0, -1)
    bench(wood, -3.5, -2.95, -2.2, -1)
    engine(solid, stone)
    out(emit, 'cableTop', tri_planks=wood, tri_stone=stone, solid=solid)
    wood, solid = MB(), MB()
    bench(wood, -3.5, -3.3, -2.2, -1)
    waiting(wood, solid, rng)
    out(emit, 'cableLow', tri_planks=wood, solid=solid)


# ------------------------------------------------------------------ what turns
def wheel(emit):
    mb = MB()
    red, R = hexc('#a63a2b'), APART - 0.14
    n = 56
    prof = [(R - 0.13, -0.05), (R - 0.13, 0.05), (R + 0.035, 0.065), (R + 0.04, 0.05), (R - 0.012, 0.0), (R + 0.04, -0.05), (R + 0.035, -0.065)]
    lathe(mb, prof + [prof[0]], n, red, cols=[red, red, red, shade(IRON, 1.6), shade(IRON, 1.6), shade(IRON, 1.6), red, red])
    for k in range(8):
        a = math.tau * k / 8
        d = v3(math.cos(a), 0, math.sin(a))
        for s in (-1, 1):
            beam(mb, d * 0.16 + UP * s * 0.07, d * (R - 0.12) + UP * s * 0.012, 0.035, 0.016, red, ch=0)
        side = v3(-d[2], 0, d[0])
        for r in (0.7, 1.35):
            box(mb, d * r, (0.02, 0.045 * (1.4 - r * 0.5), 0.02), red, M=rot_y(-a), ch=0)
        cylinder(mb, d * (R - 0.16) - UP * 0.055, d * (R - 0.16) + UP * 0.055, 0.02, 0.02, 7, BRASS)
    torus(mb, (0, 0, 0), 1.05, 0.02, red, 40, 6)
    lathe(mb, [(0.0, -0.17), (0.1, -0.165), (0.12, -0.13), (0.2, -0.1), (0.21, 0.1), (0.12, 0.13), (0.11, 0.2), (0.0, 0.2)], 20, BRASS)
    out(emit, 'cableWheel', solid=mb)

    fly = MB()                                            # turns about X
    M = rot_z(math.pi / 2)
    green = hexc('#2f5b4e')
    lathe(fly, [(0.6, -0.055), (0.6, 0.055), (0.7, 0.06), (0.71, 0.0), (0.7, -0.06), (0.6, -0.055)], 40, green, cols=[green, green, BRASS, BRASS, BRASS, green], M=M)
    for k in range(6):
        a = math.tau * k / 6
        d = v3(0, math.cos(a), math.sin(a))
        side = v3(0, -math.sin(a), math.cos(a))
        tube(fly, [d * 0.08, d * 0.3 + side * 0.05, d * 0.61], [0.03, 0.022, 0.028], 7, [green] * 3, [Z0] * 3)
    lathe(fly, [(0.0, -0.1), (0.09, -0.1), (0.1, 0.0), (0.09, 0.1), (0.0, 0.1)], 16, BRASS, M=M)
    lathe(fly, [(0.3, -0.05), (0.3, 0.05)], 26, IRON, at=(0.0, 0, 0), M=M)
    out(emit, 'cableFly', solid=fly)

    g = MB()                                             # turns about Y: a shaft, two arms with brass balls
    cylinder(g, v3(0, 0, 0), v3(0, 0.42, 0), 0.011, 0.011, 8, shade(IRON, 1.8))
    sphere(g, v3(0, 0.43, 0), 0.022, BRASS, 9)
    for s in (-1, 1):
        cylinder(g, v3(0, 0.4, 0), v3(s * 0.15, 0.2, 0), 0.008, 0.008, 6, BRASS)
        cylinder(g, v3(0, 0.12, 0), v3(s * 0.09, 0.28, 0), 0.006, 0.006, 6, BRASS)
        sphere(g, v3(s * 0.16, 0.185, 0), 0.045, BRASS, 12)
    lathe(g, [(0.026, 0.09), (0.03, 0.1), (0.03, 0.13), (0.0, 0.135)], 12, BRASS)
    out(emit, 'cableGovernor', solid=g)


# ------------------------------------------------------------------ towers
def tower(emit, id):
    rng = random.Random(ord(id))
    wood, solid, stone = MB(), MB(), MB()
    dark = shade(DARK, 1.35)
    s0, y0 = TOWERS[id]
    half = lambda y: 0.44 if y > 0 else 0.44 + 0.018 * -y if y > -6.3 else 0.553 + 0.135 * (-6.3 - y)
    P = lambda sx, sz, y: v3(sx * half(y), y, sz * half(y))
    TOPY = 0.95
    legs = [(-1, -1), (1, -1), (-1, 1), (1, 1)]
    feet = [f + 0.45 for f in FEET[id]]
    for (sx, sz), f, g in zip(legs, feet, FEET[id]):
        cuts = [TOPY, -3.1, -6.3] + list(np.arange(-9.6, f + 1.2, -3.3)) + [f]
        for k, (a, b) in enumerate(zip(cuts, cuts[1:])):
            r = 0.085 + 0.004 * k
            p, q = P(sx, sz, a), P(sx, sz, b)
            beam(wood, q, p, r, r, shade(dark, rng.uniform(0.92, 1.06)), ch=0.012)
            if k and k != 1:                             # a scarf joint in iron
                box(solid, p, (r + 0.014, 0.13, r + 0.014), IRON, ch=0)
        c = P(sx, sz, f)
        y = f + 0.02
        k = 0
        while y > g - 1.6:                               # the pier
            t, w = rng.uniform(0.72, 0.9), 0.33 + 0.05 * k
            box(stone, v3(c[0], y - 0.19, c[2]), (w, 0.185, w), (t, t, t * 0.97), M=rot_y(rng.uniform(-0.03, 0.03)), ch=0.025)
            y -= 0.38
            k += 1
        for a in (-1, 1):
            box(solid, v3(c[0] + a * 0.115, f + 0.14, c[2]), (0.012, 0.2, 0.05), IRON, ch=0)
    low = min(feet)
    levels = [0.05, -1.55, -3.1, -4.7, -6.3]
    while levels[-1] - 2.6 > low + 0.3:
        levels.append(levels[-1] - 2.6)
    ring = [(0, 1), (1, 3), (3, 2), (2, 0)]
    for y0_, y1_ in zip(levels, levels[1:] + [low]):
        for i, j in ring:
            a, b = legs[i], legs[j]
            if y0_ > max(feet[i], feet[j]) + 0.15:
                p, q = P(*a, y0_), P(*b, y0_)
                d = norm(q - p)
                beam(wood, p - d * 0.12, q + d * 0.12, 0.045, 0.065, shade(WARM, rng.uniform(0.8, 0.95)), ch=0)
            ya, yb = max(y1_, feet[i] + 0.25), max(y1_, feet[j] + 0.25)
            if y0_ - max(ya, yb) < 0.8:
                continue
            out_ = norm(v3(a[0] + b[0], 0, a[1] + b[1]))
            for u, v, yv, side in ((a, b, yb, 0.05), (b, a, ya, 0.085)):
                beam(wood, P(*u, y0_ - 0.08) + out_ * side, P(*v, yv + 0.08) + out_ * side, 0.018, 0.05, shade(WARM, rng.uniform(0.74, 0.92)), ch=0)
            m = (P(*a, y0_) + P(*b, y0_) + P(*a, ya) + P(*b, yb)) / 4
            bolt(solid, m + out_ * 0.11, out_, 0.032)
    # the arms: a pair of beams with knees, a tie of iron over the top; as far under y = 0 as the rope sinks where it bends
    D = rope_at(s0) - y0
    for sz in (-1, 1):
        z = sz * (half(0) + 0.14)
        beam(wood, v3(-2.45, D - 0.42, z), v3(2.45, D - 0.42, z), 0.05, 0.11, dark, ch=0.014)
        for sx in (-1, 1):
            beam(wood, v3(sx * (half(-1.05) + 0.02), D - 1.05, z), v3(sx * 1.6, D - 0.52, z), 0.04, 0.06, shade(WARM, 0.85), ch=0)
            bolt(solid, v3(sx * half(-0.4), D - 0.42, z + sz * 0.05), v3(0, 0, sz), 0.04)
            cylinder(solid, v3(sx * half(0.8), 0.82, z), v3(sx * 2.36, D - 0.33, z), 0.012, 0.012, 6, IRON)
            box(solid, v3(sx * 2.42, D - 0.42, z), (0.02, 0.118, 0.058), IRON, ch=0)
    for sx in (-1, 1):
        x = sx * APART
        for q in (-0.045, 0.045):
            beam(wood, v3(x + q, D - 0.27, -0.66), v3(x + q, D - 0.27, 0.66), 0.04, 0.045, shade(DARK, 1.6), ch=0)
        rope = lambda z: rope_at(s0 + z) - y0
        Z = np.linspace(-0.85, 0.85, 9)                  # the shoe the rope lies in, bent as the rope is
        for a, b in zip(Z, Z[1:]):
            beam(solid, v3(x, rope(a) - 0.065, a), v3(x, rope(b) - 0.065, b), 0.05, 0.03, shade(IRON, 1.3), ch=0)
        for z in (-0.6, -0.2, 0.2, 0.6):
            h = (rope(z) - D - 0.09 + 0.24) / 2
            if h > 0.02:
                box(solid, v3(x, D - 0.24 + h, z), (0.02, h, 0.05), IRON, ch=0)
        hx = x - sx * 0.14                               # rollers for the haul rope
        for z in (-0.5, 0.0, 0.5):
            c = v3(hx, rope(z) - 0.1 - 0.075, z)
            cylinder(solid, c - v3(0.028, 0, 0), c + v3(0.028, 0, 0), 0.06, 0.06, 12, BRASS)
            box(solid, v3(hx - sx * 0.045, (c[1] + D - 0.25) / 2, z), (0.008, abs(c[1] - D + 0.25) / 2 + 0.02, 0.02), IRON, ch=0)
    # a small roof of shingles, a pennant on a staff
    y = TOPY
    box(wood, v3(0, y + 0.02, 0), (0.6, 0.05, 0.6), dark, ch=0.014)
    for c in range(4):
        M = rot_y(c * math.pi / 2)
        f = lambda u, t: M @ v3(u * (0.06 + 0.94 * t), y + 0.07 + 0.62 * (1 - t) ** 1.25, 0.82 * t)
        rows = 5
        for r in range(rows):
            t0, t1 = max(0.0, (r - 0.3) / rows), (r + 1) / rows
            m = max(1, round(1.64 * t1 / 0.23))
            for i in range(m):
                u = -0.82 + 1.64 * (i + 0.5) / m
                a, b = f(u, t0), f(u, t1)
                d, al = norm(b - a), M @ v3(1, 0, 0)
                up = np.cross(d, al)
                up = up if up[1] > 0 else -up
                g = rng.uniform(0.55, 0.9)
                box(wood, (a + b) / 2 + up * 0.02, (0.82 * t1 / m - 0.003, 0.01, float(np.linalg.norm(b - a)) / 2), (0.96 * g, 0.9 * g, 0.83 * g), M=np.column_stack([np.cross(up, d), up, d]), ch=0)
        sheet(wood, lambda a, b: f(-0.8 + 1.6 * a, 0.02 + 0.96 * b) - UP * 0.005, 2, 5, shade(DARK, 0.8), flip=False)
        sheet(wood, lambda a, b: f(-0.8 + 1.6 * a, 0.02 + 0.96 * b) - UP * 0.02, 2, 5, shade(DARK, 0.8), flip=True)
    lathe(solid, [(0.05, 0.0), (0.06, 0.05), (0.025, 0.1), (0.016, 0.2), (0.014, 1.25), (0.03, 1.28), (0.0, 1.33)], 10, BRASS, at=(0, y + 0.64, 0))
    flag = {'A': '#d9593f', 'B': '#f0b63c', 'C': '#2f8f94'}[id]
    for s in (1, -1):
        sheet(solid, lambda u, v: v3(0.02 + 0.72 * u, y + 1.82 - 0.34 * v * (1 - u) - 0.17 * u + 0.02 * math.sin(u * 5), 0.045 * math.sin(u * 7) + s * 0.002), 8, 3, hexc(flag), flip=s < 0)
    out(emit, f'cableTower{id}', tri_planks=wood, tri_stone=stone, solid=solid)


# ------------------------------------------------------------------ the cabins
CX, CZ, SILL, PLATE = 1.08, 1.54, 0.94, 2.1


def cabin(emit):
    rng = random.Random(41)
    wood, solid, glow, tinted = MB(), MB(), MB(), MB()
    paint, deep = WHITE, shade(WHITE, 0.72)
    # ---- floor
    n = 15
    for i in range(n):
        x = -CX + 2 * CX * (i + 0.5) / n
        box(wood, v3(x, -0.025, 0), (CX / n - 0.003, 0.025, CZ), tint(rng, 0.8, 0.98), ch=0)
    for s in (-1, 1):
        beam(wood, v3(s * (CX - 0.02), -0.11, -CZ), v3(s * (CX - 0.02), -0.11, CZ), 0.05, 0.06, DARK, ch=0.01)
        beam(wood, v3(-CX, -0.11, s * (CZ - 0.02)), v3(CX, -0.11, s * (CZ - 0.02)), 0.05, 0.06, DARK, ch=0.01)
        beam(solid, v3(s * 0.45, -0.1, -CZ), v3(s * 0.45, -0.1, CZ), 0.03, 0.045, IRON, ch=0)
        for q in (-1, 1):                                # rubber noses at the corners
            sphere(solid, v3(s * (CX + 0.01), -0.11, q * (CZ + 0.01)), 0.06, hexc('#2a2422'), 9)
    # ---- posts
    P = [(sx * (CX - 0.045), sz * (CZ - 0.045)) for sx in (-1, 1) for sz in (-1, 1)] + [(sx * (CX - 0.045), sz * 0.56) for sx in (-1, 1) for sz in (-1, 1)]
    for x, z in P:
        box(wood, v3(x, PLATE / 2, z), (0.042, PLATE / 2, 0.042), shade(WARM, 0.86), ch=0.01)
        for y in (SILL + 0.06, PLATE - 0.1):
            box(solid, v3(x, y, z), (0.046, 0.012, 0.046), BRASS, ch=0)
    for s in (-1, 1):
        beam(wood, v3(s * (CX - 0.045), PLATE + 0.02, -CZ), v3(s * (CX - 0.045), PLATE + 0.02, CZ), 0.05, 0.05, shade(WARM, 0.8), ch=0.01)
        beam(wood, v3(-CX, PLATE + 0.02, s * (CZ - 0.045)), v3(CX, PLATE + 0.02, s * (CZ - 0.045)), 0.05, 0.05, shade(WARM, 0.8), ch=0.01)
    # ---- panels: painted outside with a field in cream, boards inside
    def side(a, b, face):
        a, b, face = np.array(a, float), np.array(b, float), np.array(face, float)
        L = float(np.linalg.norm(b - a))
        d = (b - a) / L
        M = np.column_stack([d, UP, np.cross(d, UP)])
        c = (a + b) / 2
        box(tinted, c + face * 0.02 + UP * (SILL / 2), (L / 2, SILL / 2 - 0.01, 0.014), paint, M=M, ch=0)
        m = max(2, round(L / 0.13))
        for i in range(m):
            box(wood, a + d * L * (i + 0.5) / m - face * 0.012 + UP * (SILL / 2), (L / m / 2 - 0.002, SILL / 2 - 0.01, 0.01), tint(rng, 0.86, 1.02), M=M, ch=0)
        w, y0, y1 = L / 2 - 0.1, 0.2, 0.74
        if w > 0.1:
            box(solid, c + face * 0.036 + UP * (y0 + y1) / 2, (w, (y1 - y0) / 2, 0.004), CREAM, M=M, ch=0)
            for y in (y0, y1):
                box(solid, c + face * 0.04 + UP * y, (w + 0.012, 0.012, 0.007), BRASS, M=M, ch=0)
            for q in (-1, 1):
                box(solid, c + face * 0.04 + d * q * w + UP * (y0 + y1) / 2, (0.012, (y1 - y0) / 2, 0.007), BRASS, M=M, ch=0)
        for y, h in ((0.05, 0.05), (SILL - 0.05, 0.04)):
            box(tinted, c + face * 0.036 + UP * y, (L / 2, h, 0.008), deep, M=M, ch=0)
        beam(wood, a + UP * (SILL + 0.012), b + UP * (SILL + 0.012), 0.062, 0.02, WARM, ch=0.008)
        # curls of iron under the plate
        for p, q in ((a, d), (b, -d)):
            pts = [p + UP * (PLATE - 0.34 * math.cos(t)) + q * 0.3 * math.sin(t) - UP * 0.02 for t in np.linspace(0, math.pi / 2, 6)]
            tube(solid, pts, [0.011] * 6, 5, [IRON] * 6, [Z0] * 6)
            torus(solid, p + UP * (PLATE - 0.09) + q * 0.09, 0.045, 0.008, BRASS, 12, 5, M=M @ rot_x(math.pi / 2))
    X, Z = CX - 0.045, CZ - 0.045
    for s in (-1, 1):
        side((-X + 0.042, 0, s * Z), (X - 0.042, 0, s * Z), (0, 0, s))
        side((X, 0, s * 0.602), (X, 0, s * (Z - 0.042)), (1, 0, 0))
        side((-X, 0, s * 0.602), (-X, 0, s * (Z - 0.042)), (-1, 0, 0))
    side((-X, 0, -0.518), (-X, 0, 0.518), (-1, 0, 0))
    # an emblem on the field at either end: a sun over waves
    for s in (-1, 1):
        c = v3(0, 0.47, s * CZ)
        for k in range(13):
            a = math.pi * k / 12
            beam(tinted, c + v3(math.cos(a) * 0.12, math.sin(a) * 0.12 - 0.04, 0), c + v3(math.cos(a) * 0.17, math.sin(a) * 0.17 - 0.04, 0), 0.006, 0.006, paint, ch=0)
        tube(tinted, [c + v3(math.cos(a) * 0.09, math.sin(a) * 0.09 - 0.04, 0) for a in np.linspace(0, math.pi, 13)], [0.012] * 13, 5, [paint] * 13, [Z0] * 13)
        for k in range(2):
            tube(tinted, [c + v3(x, -0.08 - 0.055 * k + 0.014 * math.sin(x * 32 + k), 0) for x in np.linspace(-0.26, 0.26, 25)], [0.008] * 25, 4, [deep] * 25, [Z0] * 25)
    # ---- roof: a barrel with standing seams, a row of small arches along its edge
    OX, OZ = CX + 0.1, CZ + 0.17
    H = lambda x: PLATE + 0.06 + 0.36 * (1 - (x / OX) ** 2) ** 0.8
    surf = lambda u, v: v3(-OX + 2 * OX * u, H(-OX + 2 * OX * u), OZ - 2 * OZ * v)
    sheet(tinted, surf, 14, 4, deep)
    sheet(solid, lambda u, v: surf(u, v) - UP * 0.03, 14, 4, shade(CREAM, 0.95), flip=True)
    for k in range(9):
        z = -OZ + 2 * OZ * k / 8
        tube(tinted, [v3(x, H(x) + 0.008, z) for x in np.linspace(-OX, OX, 13)], [0.017] * 13, 5, [paint] * 13, [Z0] * 13)
    for s in (-1, 1):
        for a, b in ((v3(s * OX, PLATE + 0.045, -OZ), v3(s * OX, PLATE + 0.045, OZ)),):
            beam(solid, a, b, 0.012, 0.035, CREAM, ch=0)
            m = 18
            for i in range(m):
                p = a + (b - a) * (i + 0.5) / m
                sheet(tinted if i % 2 else solid, lambda u, v: p + v3(0.004, -0.03 - 0.075 * v * math.sin(math.pi * u) ** 0.6, OZ / m * (2 * u - 1)), 6, 1, paint if i % 2 else CREAM, flip=True)
                sheet(tinted if i % 2 else solid, lambda u, v: p + v3(-0.004, -0.03 - 0.075 * v * math.sin(math.pi * u) ** 0.6, OZ / m * (2 * u - 1)), 6, 1, paint if i % 2 else CREAM)
        z = s * OZ                                       # the round ends, closed to the plate
        for f in (1, -1):
            sheet(solid, lambda u, v: v3(-OX + 2 * OX * u, PLATE + 0.02 + (H(-OX + 2 * OX * u) - PLATE - 0.02) * v, s * (CZ - 0.02) + f * 0.008), 12, 1, CREAM, flip=f < 0)
        tube(solid, [v3(x, H(x) - 0.012, z) for x in np.linspace(-OX, OX, 13)], [0.026] * 13, 6, [CREAM] * 13, [Z0] * 13)
    # ---- the hanger: past the outer side of the shoes on the towers
    box(solid, v3(0, H(0) + 0.015, 0), (0.12, 0.02, 0.5), IRON, ch=0.008)
    for z in (-0.4, 0.4):
        bolt(solid, v3(0, H(0) + 0.04, z), UP, 0.035)
    line = [v3(0, H(0) + 0.02, 0), v3(0, 2.95, 0), v3(-0.05, 3.25, 0), v3(-0.2, 3.65, 0), v3(-0.26, 4.0, 0), v3(-0.26, 4.5, 0), v3(-0.23, 4.72, 0)]
    tube(solid, line, [0.05, 0.042, 0.04, 0.04, 0.04, 0.04, 0.05], 10, [shade(IRON, 1.25)] * 7, [Z0] * 7, squash=[(0.8, 1.35)] * 7)
    for z in (-1, 1):
        tube(solid, [v3(0, H(0) + 0.03, z * 0.42), v3(0, 2.72, z * 0.2), v3(0, 3.15, z * 0.03)], [0.022] * 3, 7, [shade(IRON, 1.25)] * 3, [Z0] * 3)
    cylinder(solid, v3(-0.3, 4.72, 0), v3(-0.09, 4.72, 0), 0.055, 0.055, 14, BRASS)
    # ---- inside: benches at both ends with cushions, the pedestal of the handle, a lamp
    for s in (-1, 1):
        box(wood, v3(0, 0.39, s * 1.26), (0.93, 0.02, 0.2), WARM, ch=0.008)
        box(wood, v3(0, 0.19, s * 1.09), (0.9, 0.18, 0.012), tint(rng, 0.85, 0.95), ch=0)
        for q in (-1, 1):
            box(wood, v3(q * 0.9, 0.19, s * 1.26), (0.014, 0.19, 0.18), DARK, ch=0)
            box(tinted, v3(q * 0.455, 0.44, s * 1.265), (0.445, 0.035, 0.19), shade(paint, 0.95), ch=0.028)
            for e in (-0.22, 0.22):
                sphere(solid, v3(q * 0.455 + e, 0.474, s * 1.265), 0.012, BRASS, 5, squash=(1, 0.4, 1))
    x = -0.78
    lathe(solid, [(0.14, 0.0), (0.14, 0.03), (0.06, 0.07), (0.045, 0.12), (0.04, 0.7), (0.06, 0.74), (0.075, 0.78), (0.075, 0.86), (0.03, 0.9), (0.0, 0.9)], 16, BRASS, cols=[IRON, IRON, IRON, BRASS, BRASS, BRASS, BRASS, BRASS, BRASS, BRASS], at=(x, 0, 0))
    for z in (-0.05, 0.05):                              # the quarter circle the handle runs in
        tube(solid, [v3(x + math.sin(a) * 0.17, 0.88 + math.cos(a) * 0.17, z) for a in np.linspace(-1.1, 1.1, 11)], [0.01] * 11, 6, [BRASS] * 11, [Z0] * 11)
        for a in (-1.1, 1.1):
            cylinder(solid, v3(x + math.sin(a) * 0.05, 0.86, z), v3(x + math.sin(a) * 0.17, 0.88 + math.cos(a) * 0.17, z), 0.008, 0.008, 5, BRASS)
    hung_lamp(solid, glow, v3(0, 2.2, 0), 0.72, 0.03)
    # a hook under the plate for the bell beside the handle
    tube(solid, [v3(-0.99, 2.06, 0.36), v3(-0.88, 2.07, 0.36), v3(-0.85, 2.0, 0.36), v3(-0.86, 1.93, 0.36)], [0.009] * 4, 5, [IRON] * 4, [Z0] * 4)
    out(emit, 'cableCabin', tri_planks=wood, solid=solid, paint=tinted, glow=glow)


def moving(emit):
    t = MB()
    red = hexc('#a63a2b')
    for x in (-0.055, 0.055):
        for a, b in (((-0.62, 0.0), (0, 0.075)), ((0, 0.075), (0.62, 0.0))):
            beam(t, v3(x, a[1], a[0]), v3(x, b[1], b[0]), 0.009, 0.045, red, ch=0)
    for z in (-0.54, -0.18, 0.18, 0.54):
        lathe(t, [(0.03, -0.04), (0.1, -0.04), (0.105, -0.034), (0.09, 0.0), (0.105, 0.034), (0.1, 0.04), (0.03, 0.04)], 18, shade(IRON, 1.7), at=(0, 0, z), M=rot_z(math.pi / 2))
        cylinder(t, v3(-0.08, 0, z), v3(0.08, 0, z), 0.02, 0.02, 9, BRASS)
    beam(t, v3(0.085, -0.02, 0), v3(0.14, -0.2, 0), 0.05, 0.014, IRON, ch=0)       # the grip on the haul rope
    box(t, v3(0.14, -0.22, 0), (0.026, 0.03, 0.12), BRASS, ch=0.008)
    cylinder(t, v3(-0.09, 0.03, 0), v3(0.09, 0.03, 0), 0.05, 0.05, 14, BRASS)
    out(emit, 'cableTruck', solid=t)

    g, w, p = MB(), MB(), MB()
    for y in (0.06, 0.86):
        box(w, v3(0, y, 0), (0.016, 0.03, 0.54), shade(WARM, 0.9), ch=0.006)
    for z in (-0.52, 0.52, 0):
        box(w, v3(0, 0.46, z), (0.014, 0.4, 0.024), shade(WARM, 0.86), ch=0)
    for z in (-0.26, 0.26):
        box(p, v3(0, 0.26, z), (0.008, 0.17, 0.235), WHITE, ch=0)
        for q in (-0.15, -0.05, 0.05, 0.15):
            cylinder(g, v3(0, 0.43, z + q), v3(0, 0.84, z + q), 0.008, 0.008, 6, BRASS, cap=False)
        torus(g, (0, 0.64, z), 0.06, 0.008, BRASS, 14, 5, M=rot_z(math.pi / 2))
    out(emit, 'cableGate', tri_planks=w, solid=g, paint=p)

    h = MB()
    cylinder(h, v3(0, -0.02, 0), v3(0, 0.3, 0), 0.016, 0.012, 8, shade(IRON, 1.8))
    sphere(h, v3(0, 0.0, 0), 0.035, BRASS, 10)
    cylinder(h, v3(0, 0.3, -0.075), v3(0, 0.3, 0.075), 0.019, 0.019, 10, hexc('#6b2f25'))
    for s in (-1, 1):
        sphere(h, v3(0, 0.3, s * 0.08), 0.022, BRASS, 8)
    out(emit, 'cableLever', solid=h)


def build_cable(emit):
    hall(emit)
    fittings(emit)
    wheel(emit)
    for id in 'ABC':
        tower(emit, id)
    cabin(emit)
    moving(emit)
