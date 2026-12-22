"""The look-out on top of the island: a deck on stilts over the north side of the summit with a thatched shelter, a mast
from which strings of prayer flags run to its corners, a lectern with the guest book, and a frame to be photographed in.

`summitDeck`: origin at (51.5, 200.3, -201.75) of the island (SUMMIT_DECK in src/world/Summit.ts), floor at y = 0,
x from -6.25 to 6.25, z from -4.75 to 4.75, -Z is north. The stilts follow the rock below: GROUND is the terrain after
src/world/summitGround.ts, and has to be sampled again when that changes.
"""
import math
import random

import numpy as np
from buildings import bundles
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, out
from scenery_camp import BRASS, BRASS_D
from scenery_finery import CREAM, STEEL, STONE_L, climber, hung_lamp, pipe
from scenery_props import bind
from scenery_tower import beam
from skit import DARK, IRON, RED, ROPE, WARM, WHITE, WOOD_PALE, lathe, rope, sheet, sphere, torus

HX, HZ, CUT = 6.25, 4.75, 2.0
FLAGS = [hexc('#2f6fb5'), hexc('#f4f0e4'), hexc('#c8352f'), hexc('#3a8f56'), hexc('#efb93a')]
CORNERS = [(-HX + CUT, HZ), (-HX, HZ - CUT), (-HX, -HZ + CUT), (-HX + CUT, -HZ), (HX - CUT, -HZ), (HX, -HZ + CUT), (HX, HZ - CUT), (HX - CUT, HZ)]
GATE = (-2.1, 3.5)                  # the open part of the south side
FRAME = (-3.1, -3.35)               # where one stands to be photographed
MAST = (0.35, -0.2)
BOOK = (-5.35, 1.35)

GROUND = [      # decimetres under or over the deck; rows from z = -210 to -193, columns from x = 42 to 61
    [-211, -190, -168, -147, -130, -116, -104, -92, -80, -65, -49, -33, -21, -15, -13, -21, -28, -37, -44, -50],
    [-210, -188, -169, -147, -131, -120, -113, -101, -89, -74, -59, -43, -32, -24, -21, -26, -30, -38, -40, -43],
    [-212, -194, -175, -151, -138, -130, -120, -108, -96, -82, -68, -53, -43, -37, -37, -38, -39, -36, -36, -35],
    [-215, -198, -175, -153, -142, -131, -120, -107, -94, -82, -70, -59, -51, -47, -49, -49, -46, -41, -38, -33],
    [-219, -195, -173, -154, -140, -129, -115, -101, -89, -80, -72, -64, -58, -56, -59, -57, -54, -47, -41, -35],
    [-214, -190, -167, -146, -132, -121, -106, -93, -82, -76, -69, -65, -62, -61, -65, -64, -61, -56, -50, -44],
    [-211, -184, -155, -137, -126, -112, -98, -86, -75, -70, -67, -63, -61, -61, -65, -66, -66, -62, -58, -55],
    [-205, -171, -142, -130, -117, -103, -90, -78, -69, -66, -64, -60, -59, -60, -64, -68, -70, -69, -68, -66],
    [-190, -156, -128, -118, -105, -92, -78, -67, -58, -58, -57, -57, -56, -58, -62, -65, -67, -68, -69, -70],
    [-174, -141, -116, -103, -86, -75, -62, -54, -48, -49, -51, -50, -51, -52, -58, -62, -66, -69, -71, -72],
    [-158, -129, -102, -77, -63, -55, -48, -42, -37, -40, -42, -42, -41, -44, -55, -62, -67, -69, -72, -73],
    [-171, -143, -112, -79, -59, -30, -27, -23, -25, -29, -31, -33, -33, -37, -48, -56, -64, -69, -72, -73],
    [-192, -160, -124, -87, -53, -23, -22, -13, -14, -18, -20, -23, -25, -30, -41, -50, -60, -65, -69, -71],
    [-220, -183, -144, -106, -69, -36, -14, -4, -4, -6, -8, -12, -16, -22, -31, -41, -51, -60, -64, -66],
    [-238, -200, -160, -123, -86, -52, -28, -16, -3, -4, -6, -7, -9, -12, -20, -30, -41, -51, -56, -60],
    [-255, -214, -175, -138, -103, -70, -44, -24, -7, -7, -3, -3, -3, -5, -12, -21, -32, -42, -48, -53],
    [-265, -225, -186, -152, -119, -89, -64, -42, -19, -10, -3, -3, -3, -5, -5, -13, -23, -32, -38, -44],
    [-278, -240, -201, -168, -137, -107, -81, -56, -33, -20, -11, -4, -3, -3, -4, -12, -21, -29, -35, -40],
]


def ground(x, z):
    """Height of the rock under a point of the deck."""
    u, v = x + 51.5 - 42, z - 201.75 + 210
    i, j = min(18, max(0, int(u))), min(16, max(0, int(v)))
    a, b = min(1, max(0, u - i)), min(1, max(0, v - j))
    g = GROUND
    return ((g[j][i] * (1 - a) + g[j][i + 1] * a) * (1 - b) + (g[j + 1][i] * (1 - a) + g[j + 1][i + 1] * a) * b) / 10


def reach(z):
    """Half the length of the deck along X at this z."""
    return HX - max(0, abs(z) - (HZ - CUT))


def floor(planks, solid):
    rng = random.Random(7)
    n = 44
    w = 2 * HZ / n
    for k in range(n):
        z = -HZ + w * (k + 0.5)
        r = reach(abs(z) + w / 2) - 0.02
        cuts = [-r] + sorted(x for x in (-3.1 + 0.55 * (k % 3), 0.2 + 0.5 * ((k * 2) % 3), 3.2 - 0.5 * (k % 2)) if abs(x) < r - 0.4) + [r]
        for a, b in zip(cuts, cuts[1:]):
            box(planks, v3((a + b) / 2, -0.025 + rng.uniform(-0.002, 0.002), z), ((b - a) / 2 - 0.004, 0.025, w / 2 - 0.005), shade(WARM, rng.uniform(0.84, 1.06)), ch=0.004)
    for a, b in zip(CORNERS, CORNERS[1:] + CORNERS[:1]):                  # a frame of heavy timbers under the edge, and a trim board
        p, q = v3(a[0], -0.17, a[1]), v3(b[0], -0.17, b[1])
        beam(planks, p, q, 0.07, 0.115, DARK, 0.012)
    for x in np.linspace(-5.2, 5.2, 9):
        h = HZ - max(0, abs(x) - (HX - CUT)) - 0.08
        box(planks, v3(x, -0.13, 0), (0.05, 0.08, h), DARK)
    for z in (-3.2, 0.0, 3.2):
        box(planks, v3(0, -0.3, z), (reach(z) - 0.1, 0.1, 0.075), shade(DARK, 0.9))
    # stilts on the rock, braced where they are long
    posts = {}
    for z in (-3.2, 0.0, 3.2):
        for x in (-5.0, -2.5, 0.0, 2.5, 5.0):
            g = ground(x, z)
            if g > -0.55:
                continue
            posts[(x, z)] = g
            cylinder(planks, v3(x, g - 0.7, z), v3(x, -0.38, z), 0.13, 0.105, 10, DARK)
            lathe(solid, [(0.19, g - 0.5), (0.2, g + 0.12), (0.17, g + 0.17), (0.12, g + 0.18)], 10, shade(STONE_L, 0.75), at=(x, 0, z))
            for y in (-0.62,):
                bind(solid, v3(x, y, z), (0, 1, 0), 0.115, 4, 0.012)
            for s in (-1, 1):                                             # knee braces
                if g < -1.6 and abs(x + s * 0.9) < 5.9:
                    beam(planks, v3(x + s * 0.06, -1.15, z), v3(x + s * 0.85, -0.36, z), 0.035, 0.05, WARM)
    for (x, z), g in posts.items():
        for nx, nz in ((x + 2.5, z), (x, z + 3.2)):
            if (nx, nz) not in posts:
                continue
            h = posts[(nx, nz)]
            if min(g, h) < -2.6:
                beam(planks, v3(x, g * 0.92, z), v3(nx, -0.75, nz), 0.03, 0.055, shade(WARM, 0.8))
                beam(planks, v3(x, -0.75, z), v3(nx, h * 0.92, nz), 0.03, 0.055, shade(WARM, 0.76))
            if min(g, h) < -5.5:
                y = max(g, h) * 0.5
                cylinder(planks, v3(x, y, z), v3(nx, y, nz), 0.06, 0.06, 8, DARK)
    # the step up from the rock
    for z, y in ((HZ + 0.2, -0.19),):
        box(planks, v3((GATE[0] + GATE[1]) / 2, y, z), ((GATE[1] - GATE[0]) / 2, 0.03, 0.2), WARM)
        box(planks, v3((GATE[0] + GATE[1]) / 2, y - 0.14, z - 0.06), ((GATE[1] - GATE[0]) / 2 - 0.05, 0.11, 0.04), DARK)


def compass(solid):
    """A compass rose painted on the boards round the mast."""
    P = lambda a, r: v3(MAST[0] + math.sin(a) * r, 0.0035, MAST[1] - math.cos(a) * r)
    tri = lambda a, b, c, col: solid.tri(*[solid.add(p, UP, col) for p in (a, b, c)])
    TEAL_D, SAND = hexc('#1f5d6b'), hexc('#ead9ae')
    for r0, r1, col in ((1.18, 1.25, SAND), (1.3, 1.325, TEAL_D)):
        q = [[solid.add(P(a, r), UP, col) for a in np.linspace(0, math.tau, 65)] for r in (r0, r1)]
        for i in range(64):
            solid.quad(q[0][i], q[1][i], q[1][i + 1], q[0][i + 1])
    for k in range(16):
        a = k * math.tau / 16
        if k % 2:
            r, w = 0.62, 0.09
        elif k % 4:
            r, w = 0.86, 0.13
        else:
            r, w = 1.14, 0.17
        s = math.pi / 8 if k % 2 == 0 else math.pi / 16
        lift = 0.0008 * (2 - (k % 2) - (1 if k % 4 else 0))
        for sd, col in ((-1, TEAL_D), (1, SAND)):
            c = hexc('#c8352f') if k == 0 and sd < 0 else col
            p = [P(0, 0), P(a, r), P(a + sd * s, w * 1.3)]
            p = [q + UP * lift for q in p]
            tri(*(p if sd < 0 else (p[0], p[2], p[1])), c)


def rails(planks, solid, glow):
    """Turned posts, a broad hand rail, a rope and crossed slats. The corner posts stand tall and carry the flags and lamps."""
    runs = []
    n = len(CORNERS)
    for k in range(n):
        a, b = np.array(CORNERS[k]), np.array(CORNERS[(k + 1) % n])
        if k == n - 1:                                                    # the south side is open towards the trail
            runs += [(a, np.array([GATE[1], HZ])), (np.array([GATE[0], HZ]), b)]
        else:
            runs.append((a, b))
    inset = lambda p: np.array(p) * (1 - 0.09 / np.maximum(np.abs(np.array([HX, HZ])), 0.1))
    tall = [tuple(inset(c)) for c in CORNERS]
    for (x, z) in tall:
        lathe(planks, [(0.085, -0.36), (0.085, 0.1), (0.07, 0.14), (0.068, 0.86), (0.08, 0.9), (0.08, 1.06), (0.062, 1.12), (0.056, 2.42), (0.068, 2.45), (0.068, 2.53), (0.045, 2.56)], 12, DARK, at=(x, 0, z))
        lathe(solid, [(0.045, 2.55), (0.06, 2.58), (0.05, 2.63), (0.015, 2.66), (0.03, 2.69), (0.001, 2.74)], 12, BRASS_D, at=(x, 0, z))
    for a, b in runs:
        a, b = inset(a), inset(b)
        L = float(np.linalg.norm(b - a))
        if L < 0.3:
            continue
        d = (b - a) / L
        A, D = v3(a[0], 0, a[1]), v3(d[0], 0, d[1])
        m = max(1, round(L / 1.45))
        for i in range(m + 1):
            p = A + D * (L * i / m)
            if any(math.hypot(p[0] - x, p[2] - z) < 0.12 for x, z in tall):
                continue
            lathe(planks, [(0.055, -0.3), (0.055, 0.08), (0.042, 0.12), (0.05, 0.42), (0.042, 0.72), (0.055, 0.78), (0.055, 0.98)], 10, DARK, at=tuple(p))
            if i in (0, m):
                lathe(solid, [(0.06, 1.04), (0.075, 1.06), (0.06, 1.12), (0.02, 1.16), (0.001, 1.17)], 12, BRASS_D, at=tuple(p))
        beam(planks, A + UP * 1.02, A + D * L + UP * 1.02, 0.075, 0.025, shade(WARM, 1.05), 0.008)
        beam(planks, A + UP * 0.94, A + D * L + UP * 0.94, 0.022, 0.03, DARK)
        beam(planks, A + UP * 0.14, A + D * L + UP * 0.14, 0.022, 0.03, DARK)
        for i in range(m):
            p, q = A + D * (L * i / m + 0.06), A + D * (L * (i + 1) / m - 0.06)
            beam(planks, p + UP * 0.17, q + UP * 0.9, 0.012, 0.02, WARM)
            beam(planks, p + UP * 0.9, q + UP * 0.17, 0.012, 0.02, shade(WARM, 0.92))
            c = (p + q) / 2 + UP * 0.535
            nrm = v3(-D[2], 0, D[0])
            for s in (-1, 1):
                torus(solid, c + nrm * 0.03 * s, 0.05, 0.012, BRASS_D, 14, 5, M=rot_y(math.atan2(nrm[0], nrm[2])) @ rot_x(math.pi / 2))
    for k in (0, 2, 4, 7):                                                # lamps on four of the corner posts, hung inwards
        x, z = tall[k]
        o = norm(v3(-x, 0, -z * 0.6))
        c = v3(x, 0, z) + o * 0.34
        pipe(solid, [v3(x, 2.2, z), v3(x, 2.34, z) + o * 0.1, v3(x, 2.36, z) + o * 0.26, c + UP * 2.27], 0.011, STEEL, 6, 4)
        hung_lamp(solid, glow, c + UP * 1.92, 0.95, 0.06)
    return tall


def prayer_flags(solid, cloth, mast_top, tall):
    """Five colours over and over, each a small cloth with a printed square. They hang from their upper edge and stream in the wind."""
    rng = random.Random(3)
    mx, mz = MAST
    n0 = 0
    for k, (x, z) in enumerate(tall):
        a, b = v3(mx, mast_top, mz), v3(x, 2.5, z)
        L = float(np.linalg.norm(b - a))
        sag = 0.075 * L
        at = lambda t: a + (b - a) * t - UP * sag * 4 * t * (1 - t)
        tube(solid, [at(t) for t in np.linspace(0, 1, 19)], [0.0065] * 19, 5, [ROPE] * 19, [(0, 0)] * 19)
        m = int((L - 1.1) / 0.36)
        for i in range(m):
            t0, t1 = (0.55 + 0.36 * i + 0.03) / L, (0.55 + 0.36 * i + 0.33) / L
            p, q = at(t0), at(t1)
            along = norm(q - p)
            c = FLAGS[(i + k) % 5]
            drop, ph = rng.uniform(0.3, 0.36), rng.uniform(0, 6)
            down = norm(v3(rng.uniform(-0.12, 0.12), -1, rng.uniform(-0.12, 0.12)))
            nrm = norm(np.cross(along, down))
            ids = []
            for r in range(5):
                f = r / 4
                row = []
                for s in range(4):
                    g = s / 3
                    pt = p + (q - p) * g + down * drop * f + nrm * 0.02 * math.sin(g * 4 + f * 3 + ph) * f
                    ink = 0.72 if (r in (1, 2, 3) and s in (1, 2)) else 1.0
                    row.append(cloth.add(pt, nrm, shade(c, ink), (-1, 0), (0.42 * f ** 1.4, ph)))
                ids.append(row)
            for r in range(4):
                for s in range(3):
                    cloth.quad(ids[r][s], ids[r][s + 1], ids[r + 1][s + 1], ids[r + 1][s])
            n0 += 1
    return n0


def mast(planks, solid):
    mx, mz = MAST
    top = 6.4
    lathe(planks, [(0.24, 0.0), (0.24, 0.22), (0.2, 0.28), (0.125, 0.34), (0.115, 1.0), (0.1, 3.2), (0.07, top)], 14, DARK, at=(mx, 0, mz))
    for y in (0.5, 0.62, 2.9, 3.02, 5.2):
        torus(solid, (mx, y, mz), 0.122 - 0.009 * y, 0.013, BRASS_D, 18, 5)
    lathe(solid, [(0.07, top - 0.05), (0.13, top), (0.13, top + 0.05), (0.05, top + 0.09), (0.04, top + 0.16), (0.12, top + 0.27), (0.13, top + 0.35), (0.09, top + 0.45), (0.03, top + 0.55), (0.015, top + 0.72), (0.001, top + 0.8)], 18, hexc('#d9a441'), at=(mx, 0, mz))
    bind(solid, v3(mx, top - 0.12, mz), (0, 1, 0), 0.075, 5, 0.012)
    return top - 0.08


def shelter(planks, thatch, solid, glow):
    """Thatched roof on four posts over a corner bench at the east end."""
    rng = random.Random(9)
    x0, x1, z0, z1, eave = 3.25, 5.85, -2.45, 2.25, 2.42
    for x in (x0, x1):
        for z in (z0, z1):
            lathe(planks, [(0.095, 0.0), (0.095, 0.16), (0.075, 0.2), (0.07, 1.1), (0.075, eave - 0.1), (0.09, eave - 0.05)], 12, DARK, at=(x, 0, z))
            bind(solid, v3(x, eave - 0.16, z), (0, 1, 0), 0.075, 5, 0.012)
            for sx in ((1,) if x == x0 else (-1,)):
                pipe(planks, [v3(x, eave - 0.75, z), v3(x + sx * 0.18, eave - 0.32, z), v3(x + sx * 0.6, eave - 0.03, z)], 0.035, DARK, 7, 4)
            s = 1 if z == z0 else -1
            pipe(planks, [v3(x, eave - 0.75, z), v3(x, eave - 0.32, z + s * 0.18), v3(x, eave - 0.03, z + s * 0.6)], 0.035, DARK, 7, 4)
    cx, cz, pitch = (x0 + x1) / 2, (z0 + z1) / 2, math.radians(36)
    for x in (x0, x1):
        cylinder(planks, v3(x, eave, z0 - 0.55), v3(x, eave, z1 + 0.55), 0.075, 0.07, 10, WARM)
    for z in (z0, cz, z1):
        cylinder(planks, v3(x0 - 0.25, eave + 0.1, z), v3(x1 + 0.25, eave + 0.1, z), 0.06, 0.055, 10, WARM)
    top = v3(cx, eave + (x1 - x0) / 2 * math.tan(pitch) + 0.2, cz)
    half, run = (z1 - z0) / 2 + 0.7, (x1 - x0) / 2 / math.cos(pitch) + 0.62
    for sg in (-1, 1):
        down, nrm = v3(sg * math.cos(pitch), -math.sin(pitch), 0), v3(sg * math.sin(pitch), math.cos(pitch), 0)
        for i in range(8):
            a = top + v3(0, 0, -half + 0.2 + (2 * half - 0.4) * i / 7) - nrm * 0.07
            cylinder(planks, a, a + down * (run - 0.08), 0.036, 0.032, 7, WARM)
        for f in (0.2, 0.55, 0.92):
            c = top + down * run * f - nrm * 0.02
            cylinder(planks, c - v3(0, 0, half - 0.05), c + v3(0, 0, half - 0.05), 0.022, 0.022, 6, WOOD_PALE)
        bundles(thatch, rng, top, v3(0, 0, 1), down, nrm, run, 6, lambda s: half, thick=0.12)
    for z in (z0, z1):
        cylinder(planks, v3(cx, eave + 0.1, z), top + v3(0, -0.1, z - cz), 0.05, 0.045, 8, DARK)
    tube(thatch, [top + v3(0, 0.05 + 0.012 * (i % 2), -half - 0.05 + (2 * half + 0.1) * i / 14) for i in range(15)], [0.13 + 0.012 * (i % 2) for i in range(15)], 12, [shade(WHITE, 0.82 + 0.06 * (i % 2)) for i in range(15)], [(0, 0)] * 15)
    for i in range(6):
        bind(solid, top + v3(0, 0.055, -half + 0.3 + (2 * half - 0.6) * i / 5), (0, 0, 1), 0.138, 3, 0.012)
    hung_lamp(solid, glow, v3(cx, eave - 0.42, cz), 1.25, 0.2)
    # benches: along the east side facing west, and a short one on the north side
    for (ax, az, bx, bz, fx, fz) in ((5.62, 1.95, 5.62, -2.15, -1, 0),):
        A, B, F = v3(ax, 0, az), v3(bx, 0, bz), v3(fx, 0, fz)
        L = float(np.linalg.norm(B - A))
        D = (B - A) / L
        for k in range(4):
            o = F * (0.09 + 0.115 * k)
            beam(planks, A + o + UP * 0.445, B + o + UP * 0.445, 0.052, 0.018, shade(WARM, 0.95 + 0.05 * (k % 2)), 0.006)
        for k in range(3):
            o = F * (0.015 - 0.035 * k)
            beam(planks, A + o + UP * (0.62 + 0.14 * k), B + o + UP * (0.62 + 0.14 * k), 0.016, 0.055, shade(WARM, 0.92 + 0.05 * k), 0.006)
        for i in range(4):
            p = A + D * (0.2 + (L - 0.4) * i / 3)
            beam(planks, p + F * 0.43, p + F * 0.43 + UP * 0.42, 0.035, 0.035, DARK)
            beam(planks, p + F * 0.06, p - F * 0.075 + UP * 0.95, 0.03, 0.035, DARK)
            beam(planks, p + F * 0.0 + UP * 0.4, p + F * 0.47 + UP * 0.4, 0.03, 0.025, DARK)


def view_bench(planks, solid, x, z, yaw):
    """A long bench of thick planks with a gently curved back; the sitters face the way +Z of the bench points."""
    m, s = MB(), MB()
    for sx in (-0.72, 0.72):
        for pts, r in (([v3(sx, 0, 0.2), v3(sx, 0.24, 0.17), v3(sx, 0.42, 0.21)], 0.03), ([v3(sx, 0, -0.26), v3(sx, 0.4, -0.17), v3(sx, 0.92, -0.33)], 0.03)):
            pipe(m, pts, r, DARK, 7, 4)
        beam(m, v3(sx, 0.4, -0.22), v3(sx, 0.4, 0.25), 0.03, 0.025, DARK)
        pipe(m, [v3(sx, 0.42, 0.2), v3(sx, 0.62, 0.22), v3(sx, 0.66, 0.05), v3(sx, 0.64, -0.24)], 0.022, WARM, 7, 4)
    for k in range(4):
        box(m, v3(0, 0.44, 0.19 - 0.125 * k), (0.92, 0.018, 0.056), shade(WARM, 0.95 + 0.06 * (k % 2)), ch=0.008)
    for k in range(3):
        box(m, v3(0, 0.6 + 0.135 * k, -0.225 - 0.04 * k), (0.92, 0.055, 0.014), shade(WARM, 0.9 + 0.06 * k), M=rot_x(-0.3), ch=0.006)
    planks.merge(m, M=rot_y(yaw), t=v3(x, 0, z))


def lectern(planks, solid):
    """The guest book on its sloping desk under a small shingled roof. The reader stands on the +X side, looking west."""
    m, s = MB(), MB()                                                     # built facing +Z, then turned
    lathe(m, [(0.16, 0.0), (0.16, 0.05), (0.09, 0.09), (0.06, 0.16), (0.055, 0.5), (0.075, 0.56), (0.055, 0.62), (0.055, 0.9), (0.09, 0.96)], 14, DARK)
    slope = rot_x(math.radians(24))
    at = v3(0, 1.0, 0.02)
    P = lambda x, y, z: at + slope @ v3(x, y, z)
    box(m, at, (0.36, 0.018, 0.25), WARM, M=slope, ch=0.008)
    for sx in (-1, 1):
        box(m, P(sx * 0.35, 0.03, 0), (0.014, 0.03, 0.25), DARK, M=slope)
    box(m, P(0, 0.035, 0.245), (0.36, 0.035, 0.013), DARK, M=slope)
    LEATHER, PAPER = hexc('#7a3b2a'), hexc('#f3ead2')
    box(s, P(0, 0.028, 0), (0.262, 0.008, 0.19), LEATHER, M=slope, ch=0.004)
    for sx in (-1, 1):                                                    # two blocks of pages that arch up from the spine
        def page(u, v, sx=sx):
            x = u * 0.245
            return P(sx * x, 0.04 + 0.03 * math.sin(math.pi * min(1, u * 1.25 + 0.12)) * (1 - 0.35 * u), -0.17 + 0.34 * v)
        sheet(s, page, 10, 6, lambda u, v: shade(PAPER, 0.8 + 0.2 * min(1, u * 5)), flip=sx < 0)
        sheet(s, lambda u, v, sx=sx: page(u, 1.0) * v + P(sx * u * 0.25, 0.034, 0.172) * (1 - v), 10, 1, shade(PAPER, 0.8), flip=sx < 0)
        sheet(s, lambda u, v, sx=sx: page(1.0, u) * v + P(sx * 0.25, 0.034, -0.17 + 0.34 * u) * (1 - v), 6, 1, shade(PAPER, 0.75), flip=sx > 0)
        rng = random.Random(4 + sx)
        for i in range(9):                                                # lines of writing
            if (sx > 0 and i > 5):
                break
            v, u0 = 0.12 + 0.088 * i, 0.16 + (0.1 if i % 4 == 0 else 0)
            u1 = 0.88 - rng.random() * 0.25
            for q in range(5):
                a, b = u0 + (u1 - u0) * q / 5, u0 + (u1 - u0) * (q + 0.82) / 5
                pa, pb = page(a, v) + UP * 0.0016, page(b, v) + UP * 0.0016
                dz = slope @ v3(0, 0, 0.0035)
                ids = [s.add(w, slope @ UP, hexc('#3d3a4a')) for w in (pa - dz, pb - dz, pb + dz, pa + dz)]
                s.quad(*(ids if sx < 0 else ids[::-1])); s.quad(*[s.add(s.v[i_], slope @ UP, hexc('#3d3a4a')) for i_ in (ids[::-1] if sx < 0 else ids)])
    tube(s, [P(0.0, 0.05, -0.17), P(0.004, 0.056, 0.0), P(0.01, 0.05, 0.19), P(0.014, 0.02, 0.27), P(0.018, -0.03, 0.285)], [0.007] * 5, 4, [hexc('#c8352f')] * 5, [(0, 0)] * 5, squash=[(1, 0.25)] * 5)      # ribbon
    lathe(s, [(0.028, 0.0), (0.034, 0.012), (0.03, 0.04), (0.018, 0.048), (0.018, 0.06), (0.012, 0.058), (0.001, 0.045)], 14, hexc('#26323a'), at=tuple(P(0.305, 0.018, -0.15)))
    q0 = P(0.305, 0.06, -0.15)                                            # the quill leans in the ink
    tube(s, [q0, q0 + v3(0.02, 0.09, -0.02), q0 + v3(0.05, 0.2, -0.05)], [0.002, 0.0025, 0.0015], 5, [CREAM] * 3, [(0, 0)] * 3)
    sheet(s, lambda u, v: q0 + v3(0.012 + 0.043 * u, 0.06 + 0.17 * u, -0.012 - 0.045 * u) + v3(0.7, -0.2, 0.3) * 0.03 * (v - 0.5) * 2 * math.sin(math.pi * min(1, u * 0.93 + 0.07)) , 8, 2, WHITE)
    sheet(s, lambda u, v: q0 + v3(0.012 + 0.043 * u, 0.06 + 0.17 * u, -0.012 - 0.045 * u) + v3(0.7, -0.2, 0.3) * 0.03 * (v - 0.5) * 2 * math.sin(math.pi * min(1, u * 0.93 + 0.07)) , 8, 2, WHITE, flip=True)
    for sx in (-1, 1):                                                    # the roof on two posts
        beam(m, v3(sx * 0.42, 0.9, -0.16), v3(sx * 0.42, 1.98, -0.16), 0.026, 0.026, DARK)
        beam(m, v3(sx * 0.42, 0.94, -0.16), v3(sx * 0.3, 0.94, 0.0), 0.02, 0.02, DARK)
        beam(m, v3(sx * 0.42, 1.92, -0.42), v3(sx * 0.42, 1.92, 0.2), 0.02, 0.025, DARK)
    beam(m, v3(-0.42, 0.94, -0.16), v3(0.42, 0.94, -0.16), 0.022, 0.03, DARK)
    rng = random.Random(8)
    for sg in (-1, 1):
        for r in range(4):
            for c in range(9):
                f = 0.06 + 0.105 * r
                x = -0.52 + 1.04 * (c + 0.5 + 0.25 * (r % 2) - 0.12) / 9
                box(m, v3(x, 2.17 - f * 0.62 + 0.014 * (r % 2 == 0) * 0, -0.11 + sg * f * 0.86), (0.055, 0.007, 0.075), shade(WARM, rng.uniform(0.7, 1.0)), M=rot_x(sg * math.radians(31)), ch=0.002)
    beam(m, v3(-0.55, 2.18, -0.11), v3(0.55, 2.18, -0.11), 0.03, 0.022, DARK)
    R, T = rot_y(math.pi / 2), v3(BOOK[0], 0, BOOK[1])
    planks.merge(m, M=R, t=T); solid.merge(s, M=R, t=T)


def photo_frame(planks, solid, leaf):
    """An open frame as tall as a gate, for a picture with the sea behind. Name board: 1.9 x 0.4 centred at y = 2.62, faces z = FRAME z +- 0.045."""
    fx, fz = FRAME
    W, H = 1.42, 2.36
    for sx in (-1, 1):
        x = fx + sx * W
        box(planks, v3(x, H / 2, fz), (0.075, H / 2, 0.075), shade(WARM, 0.95), ch=0.015)
        box(planks, v3(x - sx * 0.1, H / 2, fz), (0.02, H / 2 - 0.04, 0.05), DARK, ch=0.006)
        for s in (-1, 1):
            beam(planks, v3(x, 0.55, fz), v3(x, 0.02, fz + s * 0.42), 0.035, 0.045, DARK)
        box(planks, v3(x, 0.03, fz), (0.06, 0.03, 0.5), DARK, ch=0.01)
        for y in (0.9, H - 0.1):
            for z in (-0.08, 0.08):
                lathe(solid, [(0.028, 0.0), (0.024, 0.01), (0.001, 0.014)], 10, BRASS, at=(x, y, fz + z), M=rot_x(math.copysign(math.pi / 2, z)))
        climber(leaf, random.Random(30 + sx), v3(x, 0, fz), 0.1, 0.1, 2.5, 2.2 * sx, [hexc('#d8327e'), hexc('#f3e7ee'), hexc('#e85aa0')], n=80)
    box(planks, v3(fx, H + 0.05, fz), (W + 0.16, 0.075, 0.085), shade(WARM, 0.95), ch=0.015)
    box(planks, v3(fx, H - 0.06, fz), (W - 0.09, 0.02, 0.05), DARK, ch=0.006)
    box(planks, v3(fx, 2.68, fz), (0.99, 0.215, 0.03), shade(DARK, 0.8), ch=0.01)
    for sy in (-1, 1):
        box(planks, v3(fx, 2.68 + sy * 0.225, fz), (1.03, 0.022, 0.042), DARK, ch=0.006)
    for sx in (-1, 1):
        box(planks, v3(fx + sx * 1.01, 2.68, fz), (0.022, 0.2, 0.042), DARK, ch=0.006)
        for q in range(3):                                                # carved waves run down from the name board
            pts = [v3(fx + sx * (1.05 + 0.09 * i + 0.03 * q), 2.5 + 0.36 * (1 - i / 5) ** 1.6 - 0.1 * q + 0.02 * math.sin(i * 2), fz) for i in range(6)]
            pipe(planks, pts, 0.017, DARK, 6, 3)
    # two footprints painted where one stands
    for sx in (-1, 1):
        for (dz, a, b) in ((-0.02, 0.05, 0.085), (0.11, 0.038, 0.045)):
            ring = [solid.add(v3(fx + sx * 0.13 + math.cos(t) * a, 0.0035, fz + 0.52 - dz + math.sin(t) * b), UP, hexc('#ead9ae')) for t in np.linspace(0, math.tau, 17)[:-1]]
            c = solid.add(v3(fx + sx * 0.13, 0.0035, fz + 0.52 - dz), UP, hexc('#ead9ae'))
            for i in range(16):
                solid.tri(c, ring[(i + 1) % 16], ring[i])


def summit_deck(emit):
    planks, solid, glow, cloth, thatch, deco = MB(), MB(), MB(), MB(), MB(), MB()
    floor(planks, solid)
    compass(deco)
    tall = rails(planks, solid, glow)
    prayer_flags(solid, cloth, mast(planks, solid), tall)
    shelter(planks, thatch, solid, glow)
    view_bench(planks, solid, -4.7, -0.9, -math.pi / 2)
    view_bench(planks, solid, 1.2, -3.75, math.pi)
    lectern(planks, solid)
    photo_frame(planks, solid, deco)
    out(emit, 'summitDeck', tri_planks=planks, solid=solid, glow=glow, canvas=cloth, tri_thatch=thatch)
    emit('summitDeck', 'solid-deco', 0, deco, **HARD)


def build_summit(emit):
    summit_deck(emit)
