"""The lifeguard tower of the main beach: stairs, a railed deck, a cabin that can be walked into, a pole to slide down.

Origin on the sand in the middle of the deck, the sea towards +Z. Numbers the game relies on (src/world/Beaches.ts,
src/game/beach/Tower.ts): deck top 2.4, stairs at x 0.72..1.82 from z 2.3 down to 5.2, the pole at (-2.32, 1.3) beside the
gap in the left railing, the flag mast at (-1.82, 2.22), the doorway at x -1.12..-0.1 in the wall z = 0.2, the seat inside
at (0.62, 2.4 + 0.47, -1.68), the high chair on the porch at (-0.4, 2.4 + 0.65, 1.7).
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import out
from shore_kit import ALU, BLACK, STEEL, coil, disc, moved, pipe, soft
from skit import (BLUE, DARK, FLAME, IRON, PAINT_WHITE, RED, ROPE, TEAL, WARM, WHITE, YELLOW, lashing, lathe, post, rope, sheet, sphere, torus)

SKY = hexc('#6fb9c9')
SKY_PALE = hexc('#d9e8e4')
CORAL = hexc('#e2604a')
CREAM = hexc('#f6efdf')
NAVY = hexc('#29475f')
SUN = hexc('#f4c24a')
DK = 2.4


def lap_wall(mb, a, b, y0, y1, holes=(), col=SKY, lining=None, incol=CREAM, thick=0.022, course=0.125, seed=1, out_side=1):
    """Clapboards from a to b ((x, z) pairs) with openings: holes are (from, to, bottom, top) along the wall. The outer face
    is on the left of a→b when out_side = 1. lining: a second skin of flat boards inside."""
    rng = random.Random(seed)
    (ax, az), (bx, bz) = a, b
    L = math.hypot(bx - ax, bz - az)
    d = v3((bx - ax) / L, 0, (bz - az) / L)
    n = v3(d[2], 0, -d[0]) * out_side
    M = np.column_stack([d, UP, np.cross(d, UP)])
    rows = max(1, round((y1 - y0) / course))
    h = (y1 - y0) / rows

    def spans(lo, hi):
        cuts = [(0.0, L)]
        for (h0, h1, b0, t1) in holes:
            if hi <= b0 + 1e-4 or lo >= t1 - 1e-4:
                continue
            nxt = []
            for (s, e) in cuts:
                if h1 <= s or h0 >= e:
                    nxt.append((s, e)); continue
                if h0 > s: nxt.append((s, h0))
                if h1 < e: nxt.append((h1, e))
            cuts = nxt
        return cuts
    edges = sorted({y0, y1, *[y for q in holes for y in q[2:] if y0 < y < y1]})
    for lo_, hi_ in zip(edges, edges[1:]):
        rr = max(1, round((hi_ - lo_) / h))
        hh = (hi_ - lo_) / rr
        for k in range(rr):
            y = lo_ + hh * (k + 0.5)
            for (s, e) in spans(y - 0.01, y + 0.01):
                c = v3(ax, y, az) + d * (s + e) / 2
                tilt = M @ rot_x(0.085 if np.dot(np.cross(d, UP), n) > 0 else -0.085)
                box(mb, c + n * 0.012, ((e - s) / 2, hh / 2 + 0.008, thick / 2), shade(col, 0.95 + 0.08 * rng.random()), M=tilt)
                if lining is not None:
                    box(lining, c - n * 0.026, ((e - s) / 2, hh / 2 - 0.0015, 0.011), shade(incol, 0.93 + 0.07 * rng.random()), M=M)


def frame(mb, a, b, z, y0, y1, col=PAINT_WHITE, w=0.055, d=0.05, sill=True, foot=True):
    """Casing round an opening in a wall z = const."""
    for x in (a, b):
        box(mb, v3(x, (y0 + y1) / 2, z), (w / 2, (y1 - y0) / 2 + w, d), col)
    box(mb, v3((a + b) / 2, y1 + w / 2, z), ((b - a) / 2 + w * 1.4, w / 2 + 0.012, d + 0.012), col)
    if sill:
        box(mb, v3((a + b) / 2, y0 - w / 2, z), ((b - a) / 2 + w * 1.6, w / 2, d + 0.04), col)


def frame_x(mb, a, b, x, y0, y1, col=PAINT_WHITE, w=0.055, d=0.05):
    for z in (a, b):
        box(mb, v3(x, (y0 + y1) / 2, z), (d, (y1 - y0) / 2 + w, w / 2), col)
    box(mb, v3(x, y1 + w / 2, (a + b) / 2), (d + 0.012, w / 2 + 0.012, (b - a) / 2 + w * 1.4), col)
    box(mb, v3(x, y0 - w / 2, (a + b) / 2), (d + 0.04, w / 2, (b - a) / 2 + w * 1.6), col)


def rail_run(solid, planks, a, b, y, ends=(True, True), top=0.98):
    """Railing from a to b: turned posts, a broad oiled top rail, two thin rails and crossed slats between them."""
    a, b = np.array(a, dtype=float), np.array(b, dtype=float)
    L = np.linalg.norm(b - a)
    d = (b - a) / L
    yaw = -math.atan2(d[2], d[0])
    M = rot_y(yaw)
    n = max(1, round(L / 1.05))
    for i in range(n + 1):
        if (i == 0 and not ends[0]) or (i == n and not ends[1]):
            continue
        p = a + d * L * i / n
        box(solid, p + UP * (y + top / 2 - 0.05), (0.036, top / 2 + 0.05, 0.036), PAINT_WHITE, M=M)
        box(solid, p + UP * (y + top + 0.045), (0.05, 0.012, 0.05), PAINT_WHITE, M=M)
        sphere(solid, p + UP * (y + top + 0.09), 0.036, PAINT_WHITE, 10)
    m = (a + b) / 2
    box(planks, m + UP * (y + top), (L / 2 - 0.03, 0.022, 0.05), WARM, M=M, top_col=WHITE)
    for yy in (0.14, 0.84):
        box(solid, m + UP * (y + yy), (L / 2 - 0.03, 0.017, 0.017), PAINT_WHITE, M=M)
    for i in range(n):
        p0, p1 = a + d * (L * i / n + 0.05), a + d * (L * (i + 1) / n - 0.05)
        for s in (0, 1):
            q0, q1 = p0 + UP * (y + (0.16 if s else 0.82)), p1 + UP * (y + (0.82 if s else 0.16))
            e = q1 - q0
            l = np.linalg.norm(e)
            box(solid, (q0 + q1) / 2, (l / 2, 0.014, 0.009), PAINT_WHITE, M=M @ rot_z(math.asin(e[1] / l)))
        c = (p0 + p1) / 2 + UP * (y + 0.49)
        cylinder(solid, c - M @ v3(0, 0, 0.016), c + M @ v3(0, 0, 0.016), 0.034, 0.034, 10, SKY)


def rescue_can(mb, c, M=None, col=hexc('#e8452f')):
    """Torpedo buoy with moulded handles and its line."""
    M = M if M is not None else np.eye(3)
    c = np.array(c, dtype=float)
    lathe(mb, [(0.015, -0.33), (0.055, -0.3), (0.088, -0.2), (0.098, -0.05), (0.098, 0.07), (0.088, 0.2), (0.055, 0.29), (0.012, 0.32)], 14, col, at=c, M=M,
          cols=[shade(col, 0.8), col, col, PAINT_WHITE, PAINT_WHITE, col, col, shade(col, 0.9)])
    for a in (0, math.tau / 3, 2 * math.tau / 3):
        e = v3(math.cos(a), 0, math.sin(a))
        pipe(mb, [c + M @ (e * 0.085 + UP * -0.14), c + M @ (e * 0.142 + UP * -0.09), c + M @ (e * 0.142 + UP * 0.09), c + M @ (e * 0.085 + UP * 0.14)], 0.012, shade(col, 0.85), 6, bend=0.04)


def life_ring(mb, c, R=0.3, r=0.068, M=None, col=CORAL):
    M = M if M is not None else rot_x(math.pi / 2)
    pts, n = [], 32
    cols = [PAINT_WHITE if (i // 4) % 2 else col for i in range(n + 1)]
    torus(mb, c, R, r, col, n, 10, M=M, cols=cols)
    for k in range(4):                          # the grab line, looped at the four bands
        a0 = math.tau * k / 4 + math.tau * 6 / 32
        q = []
        for i in range(9):
            t = i / 8
            a = a0 + math.tau / 4 * t
            q.append(np.array(c, dtype=float) + M @ v3(math.cos(a) * (R + r + 0.012 + 0.05 * math.sin(math.pi * t)), 0, math.sin(a) * (R + r + 0.012 + 0.05 * math.sin(math.pi * t))))
        tube(mb, q, [0.007] * 9, 5, [CREAM] * 9, [(0, 0)] * 9)


def rescue_board(mb, c, M, L=3.0, w=0.29, col=CREAM, stripe=CORAL):
    """Paddle board for rescues: a lofted hull with rails, stringer, deck pads and handles."""
    c = np.array(c, dtype=float)
    n, m = 26, 12
    rows = []
    for i in range(n + 1):
        t = i / n
        x = -L / 2 + L * t
        ww = w * (max(0.0, math.sin(math.pi * min(1, 0.06 + 0.94 * t) ** 0.85)) ** 0.5) + 0.002
        rocker = 0.1 * max(0, t - 0.7) ** 2 * 9 + 0.03 * max(0, 0.2 - t) ** 2 * 25
        th = 0.055 * min(1, ww / w * 1.3) + 0.002
        row = []
        for j in range(m):
            a = math.tau * j / m
            p = v3(x, rocker + th * math.copysign(abs(math.sin(a)) ** 0.8, math.sin(a)), ww * math.copysign(abs(math.cos(a)) ** 0.6, math.cos(a)))
            nn = norm(v3(0, math.sin(a) / 0.055, math.cos(a) / w))
            cc = stripe if (0.13 < t < 0.2 or 0.8 < t < 0.87) else SKY if abs(p[2]) < 0.012 and math.sin(a) > 0 else col
            row.append(mb.add(c + M @ p, M @ nn, cc, (-1, 0)))
        rows.append(row)
    for i in range(n):
        for j in range(m):
            k = (j + 1) % m
            mb.quad(rows[i][j], rows[i + 1][j], rows[i + 1][k], rows[i][k])
    for s in (-1, 1):
        soft(mb, c + M @ v3(-0.35, 0.062, s * 0.12), (0.3, 0.014, 0.075), NAVY, e=(0.3, 0.6), seg=(14, 4), M=M)
        for x in (-0.05, 0.55, -0.95):
            pipe(mb, [c + M @ v3(x - 0.09, 0.045, s * 0.22), c + M @ v3(x - 0.05, 0.085, s * 0.225), c + M @ v3(x + 0.05, 0.085, s * 0.225), c + M @ v3(x + 0.09, 0.045, s * 0.22)], 0.009, BLACK, 5, bend=0.02)


def lifeguard(emit):
    solid, wall, planks, canvas, glow = MB(), MB(), MB(), MB(), MB()
    inside = MB()
    rng = random.Random(12)
    X, Zb, Zf = 1.9, -2.3, 2.3
    cx, cb, cf = 1.5, -2.1, 0.2                     # cabin: half width, back, front
    # ---- legs, girders and braces
    for sx in (-1, 1):
        for z in (-2.05, 0.1, 2.05):
            pts = [v3(sx * 1.88, -0.8, z * 1.04), v3(sx * 1.84, 0.12, z * 1.03), v3(sx * 1.66, DK - 0.16, z)]
            tube(planks, pts, [0.125, 0.12, 0.1], 10, [shade(DARK, 0.7), DARK, WARM], [(0, 0)] * 3)
            lathe(solid, [(0.15, -0.05), (0.155, 0.16), (0.128, 0.2)], 12, STEEL, at=(sx * 1.845, 0, z * 1.03), cols=[shade(STEEL, 0.6), STEEL, shade(STEEL, 1.1)])
            lashing(solid, v3(sx * 1.683, DK - 0.36, z), 0.11, ROPE, 0.13)
        box(planks, v3(sx * 1.66, DK - 0.17, 0), (0.06, 0.09, 2.3), DARK)
        for (z0, z1) in ((-2.05, 0.1), (0.1, 2.05)):
            for f in (0, 1):
                a = v3(sx * (1.83 - 0.0), 0.35, z0 if f else z1)
                b = v3(sx * 1.69, DK - 0.4, z1 if f else z0)
                cylinder(planks, a + v3(sx * 0.05 * (1 if f else -1), 0, 0), b + v3(sx * 0.05 * (1 if f else -1), 0, 0), 0.042, 0.038, 7, shade(WARM, 0.85))
            cylinder(solid, v3(sx * 1.68, (0.35 + DK - 0.4) / 2, (z0 + z1) / 2), v3(sx * 1.86, (0.35 + DK - 0.4) / 2, (z0 + z1) / 2), 0.026, 0.026, 8, STEEL)
    for f in (0, 1):
        a, b = v3(-1.8 if f else 1.8, 0.35, -2.1), v3(1.66 if f else -1.66, DK - 0.4, -2.08)
        cylinder(planks, a + v3(0, 0, 0.045 * (1 if f else -1)), b + v3(0, 0, 0.045 * (1 if f else -1)), 0.042, 0.038, 7, shade(WARM, 0.85))
    for z in (-2.05, -1.0, 0.1, 1.1, 2.05):
        box(planks, v3(0, DK - 0.12, z), (1.86, 0.075, 0.05), shade(DARK, 1.1))
    # ---- deck boards with narrow gaps, and a painted fascia
    n = 25
    for i in range(n):
        z = Zb + (Zf - Zb) * (i + 0.5) / n
        box(planks, v3(rng.uniform(-0.012, 0.012), DK - 0.022, z), (X, 0.022, (Zf - Zb) / n / 2 - 0.004), shade(WARM, rng.uniform(0.86, 1.04)), top_col=shade(WHITE, rng.uniform(0.86, 1.02)))
    for sx in (-1, 1):
        box(solid, v3(sx * (X + 0.012), DK - 0.07, 0), (0.016, 0.075, 2.33), PAINT_WHITE)
    for z in (Zb - 0.012, Zf + 0.012):
        box(solid, v3(0, DK - 0.07, z), (X + 0.02, 0.075, 0.016), PAINT_WHITE)
    # ---- stairs: ten steps, strings on both sides, handrails with newel posts
    N, run, rise = 10, 0.29, DK / 10
    for i in range(1, N):
        y, z = DK - rise * i, Zf + run * (i - 0.5) + 0.02
        for k in (-1, 0, 1):
            box(planks, v3(1.27, y - 0.02, z + k * 0.096), (0.53, 0.02, 0.045), shade(WARM, rng.uniform(0.88, 1.04)), top_col=shade(WHITE, rng.uniform(0.88, 1.0)))
        box(solid, v3(1.27, y - 0.02, z + 0.147), (0.53, 0.02, 0.008), CORAL)
    ang = math.atan2(rise, run)
    ln = math.hypot(DK, run * N)
    for sx in (0.71, 1.83):
        c = v3(sx, DK / 2 - 0.12, Zf + run * N / 2)
        box(planks, c, (0.03, 0.12, ln / 2 + 0.05), DARK, M=rot_x(ang))
        for (z, y) in ((Zf + 0.06, DK), (Zf + run * 5, DK / 2), (Zf + run * 9.6, DK * 0.04)):
            box(solid, v3(sx, y + 0.44, z), (0.034, 0.54, 0.034), PAINT_WHITE)
            sphere(solid, v3(sx, y + 1.03, z), 0.042, PAINT_WHITE, 10)
        a, b = v3(sx, DK + 0.94, Zf + 0.06), v3(sx, DK * 0.04 + 0.94, Zf + run * 9.6)
        box(planks, (a + b) / 2, (0.045, 0.02, np.linalg.norm(b - a) / 2 + 0.06), WARM, M=rot_x(ang), top_col=WHITE)
        for dy in (0.35, 0.62):
            pipe(solid, [a - UP * (0.94 - dy), b - UP * (0.94 - dy)], 0.013, PAINT_WHITE, 7)
    box(planks, v3(1.27, 0.0, Zf + run * N + 0.22), (0.62, 0.05, 0.26), WARM, top_col=shade(WHITE, 0.9))
    # ---- railings: front left of the stairs, both sides; a gap on the left where the pole is
    rail_run(solid, planks, (-1.82, 0, 2.22), (0.71, 0, 2.22), DK, ends=(True, False))
    rail_run(solid, planks, (1.82, 0, 2.22), (1.82, 0, 0.32), DK)
    rail_run(solid, planks, (-1.82, 0, 1.86), (-1.82, 0, 2.22), DK, ends=(True, False))
    rail_run(solid, planks, (-1.82, 0, 0.32), (-1.82, 0, 0.78), DK)
    # ---- the pole: steel tube on a bracket from the deck edge, a mat of sand bags under it
    px, pz = -2.32, 1.3
    cylinder(solid, v3(px, -0.4, pz), v3(px, 4.35, pz), 0.032, 0.032, 12, hexc('#d9b64c'))
    sphere(solid, v3(px, 4.38, pz), 0.055, CORAL, 12)
    for z in (0.78, 1.86):
        pipe(solid, [v3(-1.82, DK + 0.9, z), v3(-1.82, 4.2, z), v3(px, 4.2, pz)], 0.022, PAINT_WHITE, 8, bend=0.18)
    lathe(solid, [(0.07, 4.15), (0.07, 4.25)], 12, STEEL, at=(px, 0, pz), cap=True)
    for z in (0.78, 1.86):
        pipe(solid, [v3(-1.92, DK - 0.1, z), v3(px, DK - 0.34, pz)], 0.018, STEEL, 7)
    for k in range(14):                              # hazard stripes on the deck edge by the pole
        box(solid, v3(-1.79, DK + 0.004, 0.86 + k * 0.071), (0.075, 0.004, 0.034), SUN if k % 2 else BLACK)
    # ---- cabin walls: sky blue clapboards outside, cream boards inside
    WH = 2.32
    top = DK + WH
    door = (0.38, 1.4, DK, DK + 2.08)                # along the front wall measured from x = -1.5
    win = (1.62, 2.76, DK + 0.92, DK + 1.86)
    lap_wall(wall, (-cx, cf), (cx, cf), DK, top, [door, win], lining=inside, seed=2, out_side=-1)
    side_win = (0.62, 1.72, DK + 0.92, DK + 1.86)
    lap_wall(wall, (cx, cb), (cx, cf), DK, top, [side_win], lining=inside, seed=3, out_side=1)
    lap_wall(wall, (-cx, cb), (-cx, cf), DK, top, [side_win], lining=inside, seed=4, out_side=-1)
    lap_wall(wall, (-cx, cb), (cx, cb), DK, top, [(1.95, 2.75, DK + 1.2, DK + 1.86)], lining=inside, seed=5, out_side=1)
    for sx in (-1, 1):
        for z in (cb, cf):
            box(solid, v3(sx * cx, DK + WH / 2, z), (0.055, WH / 2, 0.055), PAINT_WHITE)
    frame(solid, -cx + door[0], -cx + door[1], cf, door[2], door[3], sill=False)
    box(planks, v3(-cx + (door[0] + door[1]) / 2, DK + 0.012, cf), (0.5, 0.012, 0.09), WARM, top_col=WHITE)
    frame(solid, -cx + win[0], -cx + win[1], cf, win[2], win[3])
    for sx in (-1, 1):
        frame_x(solid, cb + side_win[0], cb + side_win[1], sx * cx, side_win[2], side_win[3])
    frame(solid, 0.45, 1.25, cb, DK + 1.2, DK + 1.86)
    # propped-open shutters over the three big windows
    def shutter(c, M, w, h, prop):
        box(solid, c + M @ v3(0, -h / 2, 0), (w / 2, 0.02, 0.016), PAINT_WHITE, M=M)
        for y in (-0.02, -h + 0.02):
            box(solid, c + M @ v3(0, y, 0.004), (w / 2, 0.035, 0.02), CORAL, M=M)
        for x in (-w / 2 + 0.03, w / 2 - 0.03):
            box(solid, c + M @ v3(x, -h / 2, 0.004), (0.035, h / 2, 0.02), CORAL, M=M)
        for k in range(9):
            box(solid, c + M @ v3(0, -0.08 - k * (h - 0.16) / 8, 0), (w / 2 - 0.05, 0.036, 0.007), shade(CORAL, 1.12), M=M @ rot_x(0.5))
        for x in (-w / 2 + 0.05, w / 2 - 0.05):
            a = c + M @ v3(x, -h + 0.08, -0.01)
            cylinder(solid, a, prop(x), 0.009, 0.009, 6, STEEL)
    tl = rot_x(-1.12)
    wc = -cx + (win[0] + win[1]) / 2
    shutter(v3(wc, win[3] + 0.05, cf + 0.075), tl, 1.12, 0.8, lambda x: v3(wc + x, win[2] + 0.42, cf + 0.05))
    zc = cb + (side_win[0] + side_win[1]) / 2
    for sx in (-1, 1):
        M = rot_y(sx * math.pi / 2) @ tl
        shutter(v3(sx * (cx + 0.075), side_win[3] + 0.05, zc), M, 1.08, 0.8, lambda x, sx=sx: v3(sx * (cx + 0.05), side_win[2] + 0.42, zc - sx * x))
    # ---- roof: exposed rafters, a boarded ceiling, coral shingles in ten courses, white barge boards
    zr0, zr1, over = cb - 0.35, cf + 1.0, 0.38
    ridge = 0.62
    pitch = math.atan2(ridge, cx)
    W = (cx + over) / math.cos(pitch)
    for sgn in (-1, 1):
        R = rot_z(-sgn * pitch)
        o = v3(0, top + ridge, 0)
        down = v3(sgn * math.cos(pitch), -math.sin(pitch), 0)
        nn = v3(sgn * math.sin(pitch), math.cos(pitch), 0)
        zc_ = (zr0 + zr1) / 2
        hz = (zr1 - zr0) / 2
        for i in range(8):
            z = zr0 + 0.06 + (zr1 - zr0 - 0.12) * i / 7
            box(solid, o + down * W / 2 + v3(0, 0, z) + nn * 0.02, (W / 2, 0.045, 0.024), PAINT_WHITE, M=R)
        for k in range(12):
            box(inside, o + down * W * (k + 0.5) / 12 + v3(0, 0, zc_) + nn * 0.077, (W / 24 - 0.002, 0.011, hz), shade(CREAM, 0.88 + 0.06 * (k % 2)), M=R)
        rows, per = 10, 17
        for k in range(rows):
            d = (k + 0.5) * W / rows
            for i in range(per):
                z = zr0 - 0.03 + (zr1 - zr0 + 0.06) * (i + 0.5 + (0.25 if k % 2 else -0.25)) / per
                hw = (zr1 - zr0) / per / 2 - 0.004
                z0_, z1_ = max(zr0 - 0.05, z - hw), min(zr1 + 0.05, z + hw)
                if z1_ - z0_ < 0.03:
                    continue
                c = shade(mix(CORAL, hexc('#c94e3c'), rng.random() * 0.7), 0.93 + 0.12 * rng.random())
                box(wall, o + down * (d + 0.015) + nn * (0.105 + 0.006 * rng.random()) + v3(0, 0, (z0_ + z1_) / 2), (W / rows / 2 + 0.035, 0.009, (z1_ - z0_) / 2), c, M=rot_z(-sgn * (pitch - 0.1)), ch=0)
        for z in (zr0 - 0.045, zr1 + 0.045):
            box(solid, o + down * W / 2 + nn * 0.045 + v3(0, 0, z), (W / 2 + 0.03, 0.075, 0.016), PAINT_WHITE, M=R)
        box(solid, o + down * (W + 0.012) + nn * 0.04 + v3(0, 0, zc_), (0.014, 0.055, hz + 0.05), PAINT_WHITE, M=R)
        for z in (zr1 - 0.07,):                      # porch posts under the eaves
            box(solid, v3(sgn * (cx + 0.24), (DK + top - 0.1) / 2, z), (0.045, (top - 0.1 - DK) / 2, 0.045), PAINT_WHITE)
            box(solid, v3(sgn * (cx + 0.24), DK + 0.06, z), (0.062, 0.06, 0.062), PAINT_WHITE)
            pipe(solid, [v3(sgn * (cx + 0.24), top - 0.62, z), v3(sgn * (cx - 0.12), top + 0.06, z)], 0.024, PAINT_WHITE, 7)
        box(solid, v3(sgn * (cx + 0.24), top - 0.08, (cf + zr1) / 2), (0.036, 0.05, (zr1 - cf) / 2), PAINT_WHITE)
    box(solid, v3(0, top + 0.02, zr1 - 0.07), (cx + 0.26, 0.05, 0.036), PAINT_WHITE)
    for z in (zr0 - 0.02, (zr0 + zr1) / 2, zr1 + 0.02):
        pass
    cylinder(wall, v3(0, top + ridge + 0.12, zr0 - 0.07), v3(0, top + ridge + 0.12, zr1 + 0.07), 0.055, 0.055, 10, hexc('#c94e3c'))
    for z in (zr0 - 0.07, zr1 + 0.07):
        sphere(solid, v3(0, top + ridge + 0.12, z), 0.075, PAINT_WHITE, 12)
    # gables: boards cut to the slope, a round window with a compass star
    for z, s in ((cb, -1), (cf, 1)):
        for k in range(4):
            y = top + 0.07 + k * 0.14
            w = cx * (1 - (y + 0.05 - top) / ridge) - 0.02
            if w > 0.05:
                box(wall, v3(0, y, z + s * 0.01), (w, 0.068, 0.02), shade(SKY, 0.95 + 0.05 * (k % 2)))
        disc(solid, v3(0, top + 0.27, z + s * 0.036), 0.17, NAVY, 24, n=v3(0, 0, s), ring=(0.78, PAINT_WHITE))
        for k in range(8):
            a = k * math.tau / 8
            r = 0.12 if k % 2 == 0 else 0.07
            box(solid, v3(math.cos(a) * r / 2, top + 0.27 + math.sin(a) * r / 2, z + s * 0.04), (r / 2, 0.009, 0.004), SUN, M=rot_z(a), ch=0)
    # ---- the crest of the service over the window: white cross on a red shield plate, both sides
    for sx in (-1, 1):
        M = rot_y(sx * math.pi / 2)
        c = v3(sx * (cx + 0.05), DK + 0.52, cb + 0.36)
        cylinder(solid, c, c + v3(sx * 0.02, 0, 0), 0.21, 0.21, 26, CORAL)
        for h in ((0.045, 0.135), (0.135, 0.045)):
            box(solid, c + v3(sx * 0.024, 0, 0), (h[0], h[1], 0.006), PAINT_WHITE, M=M)
    # ---- what hangs outside: ring, cans, a board along the right side, the chalk board
    life_ring(solid, v3(1.4, DK + 0.42, cf + 0.1), 0.24, 0.056)
    cylinder(solid, v3(1.4, DK + 0.72, cf + 0.02), v3(1.4, DK + 0.72, cf + 0.17), 0.012, 0.012, 7, STEEL)
    for k in range(2):
        rescue_can(solid, v3(0.3 + k * 0.3, DK + 0.42, cf + 0.14), rot_z(0.06 * (1 - 2 * k)))
        cylinder(solid, v3(0.3 + k * 0.3, DK + 0.78, cf + 0.02), v3(0.3 + k * 0.3, DK + 0.8, cf + 0.15), 0.011, 0.011, 7, STEEL)
    for z in (-1.6, -0.35):                          # brackets with the rescue board under the right window
        pipe(solid, [v3(cx + 0.02, DK + 0.18, z), v3(cx + 0.3, DK + 0.18, z), v3(cx + 0.3, DK + 0.32, z)], 0.017, STEEL, 7, bend=0.05)
    rescue_board(solid, v3(cx + 0.19, DK + 0.5, -1.0), rot_y(math.pi / 2) @ rot_x(-1.4), L=2.9, w=0.27)
    # ---- the high chair on the porch, with a footrest and an armrest for the glasses
    hx, hz_ = -0.4, 1.7
    for sx in (-1, 1):
        for sz in (-1, 1):
            cylinder(planks, v3(hx + sx * 0.32, DK, hz_ + sz * 0.3), v3(hx + sx * 0.27, DK + (0.62 if sz > 0 else 1.28), hz_ + sz * 0.25 - (0.12 if sz < 0 else 0)), 0.028, 0.025, 8, WHITE)
        box(planks, v3(hx + sx * 0.3, DK + 0.84, hz_ - 0.02), (0.045, 0.014, 0.3), WHITE)
        cylinder(planks, v3(hx + sx * 0.29, DK + 0.6, hz_ + 0.24), v3(hx + sx * 0.29, DK + 0.83, hz_ + 0.22), 0.02, 0.02, 7, WARM)
    for k in range(5):
        box(planks, v3(hx, DK + 0.58, hz_ - 0.2 + k * 0.1), (0.29, 0.013, 0.044), WHITE)
    for k in range(5):
        box(planks, v3(hx, DK + 0.72 + k * 0.125, hz_ - 0.275 - k * 0.022), (0.27, 0.05, 0.012), WHITE, M=rot_x(-0.17))
    soft(solid, v3(hx, DK + 0.62, hz_ + 0.0), (0.26, 0.035, 0.24), SKY, e=(0.3, 0.6), seg=(20, 6), seam=PAINT_WHITE)
    # ---- flag mast on the front corner (the flag itself is hoisted by the game)
    cylinder(solid, v3(-1.82, DK + 0.9, 2.22), v3(-1.82, DK + 3.9, 2.22), 0.03, 0.02, 10, PAINT_WHITE)
    sphere(solid, v3(-1.82, DK + 3.93, 2.22), 0.05, SUN, 12)
    for dy in (0.35, 0.8):
        lathe(solid, [(0.045, DK + dy), (0.045, DK + dy + 0.05)], 10, STEEL, at=(-1.82, 0, 2.22))
    for s in (-0.035, 0.035):
        pipe(solid, [v3(-1.82 + s, DK + 1.08, 2.26), v3(-1.82 + s, DK + 3.84, 2.25)], 0.005, CREAM, 4)
    # ---- inside: a bench with a cushion, a desk with the radio, a cupboard, charts, hooks, a lamp
    bz = -1.72
    for x in (0.0, 0.62, 1.24):
        box(planks, v3(x, DK + 0.2, bz), (0.03, 0.2, 0.24), WARM)
    box(planks, v3(0.62, DK + 0.405, bz), (0.72, 0.018, 0.28), WARM, top_col=WHITE)
    for k in range(3):
        box(inside, v3(0.1 + k * 0.52, DK + 0.2, bz + 0.245), (0.235, 0.17, 0.012), SKY_PALE)
        cylinder(solid, v3(0.1 + k * 0.52, DK + 0.27, bz + 0.25), v3(0.1 + k * 0.52, DK + 0.27, bz + 0.28), 0.018, 0.018, 9, SUN)
    soft(solid, v3(0.62, DK + 0.45, bz), (0.7, 0.045, 0.265), CORAL, e=(0.18, 0.5), seg=(28, 7), seam=PAINT_WHITE)
    soft(solid, v3(1.15, DK + 0.62, bz - 0.12), (0.2, 0.17, 0.075), SUN, e=(0.5, 0.6), seg=(18, 10), M=rot_y(-0.3) @ rot_x(-0.25), seam=CREAM)
    soft(solid, v3(0.16, DK + 0.62, bz - 0.14), (0.19, 0.17, 0.075), SKY, e=(0.5, 0.6), seg=(18, 10), M=rot_y(0.25) @ rot_x(-0.25), seam=CREAM)
    # desk under the right-hand window
    box(planks, v3(1.22, DK + 0.76, -0.72), (0.25, 0.018, 0.56), WARM, top_col=WHITE)
    for z in (-1.22, -0.22):
        box(planks, v3(1.42, DK + 0.38, z), (0.03, 0.37, 0.03), WARM)
        pipe(solid, [v3(1.44, DK + 0.42, z), v3(1.04, DK + 0.74, z)], 0.013, STEEL, 6)
    box(solid, v3(1.3, DK + 0.89, -0.98), (0.1, 0.11, 0.19), hexc('#4a5a52'))                    # the radio set
    box(solid, v3(1.195, DK + 0.89, -0.98), (0.006, 0.09, 0.17), hexc('#2b332f'))
    for k in range(6):
        box(solid, v3(1.188, DK + 0.86 + k * 0.014, -1.06), (0.004, 0.004, 0.065), hexc('#8c968f'), ch=0)
    for (y, z, r, c) in ((0.93, -0.92, 0.022, CREAM), (0.93, -0.86, 0.022, CREAM), (0.86, -0.89, 0.03, SUN)):
        cylinder(solid, v3(1.19, DK + y, z), v3(1.17, DK + y, z), r, r * 0.9, 12, c)
    cylinder(solid, v3(1.36, DK + 1.0, -1.12), v3(1.36, DK + 1.52, -1.14), 0.005, 0.003, 5, STEEL)
    pipe(solid, [v3(1.2, DK + 0.82, -0.82), v3(1.1, DK + 0.79, -0.76), v3(1.12, DK + 0.785, -0.62), v3(1.08, DK + 0.79, -0.6)], 0.007, BLACK, 5, bend=0.04)
    soft(solid, v3(1.06, DK + 0.8, -0.58), (0.03, 0.022, 0.05), BLACK, e=(0.5, 0.6), seg=(12, 6))
    for k, c in enumerate((NAVY, CORAL, hexc('#5b8f4a'))):                                        # log books
        box(solid, v3(1.22, DK + 0.792 + k * 0.028, -0.4), (0.1, 0.013, 0.14), c, M=rot_y(0.12 * k - 0.1), top_col=c)
    lathe(solid, [(0.032, DK + 0.778), (0.036, DK + 0.79), (0.036, DK + 0.87), (0.031, DK + 0.87), (0.03, DK + 0.85)], 14, PAINT_WHITE, at=(1.08, 0, -0.33), cols=[PAINT_WHITE] * 4 + [hexc('#4a2f20')], cap=True)
    pipe(solid, [v3(1.045, DK + 0.85, -0.33), v3(1.015, DK + 0.845, -0.33), v3(1.015, DK + 0.8, -0.33), v3(1.046, DK + 0.795, -0.33)], 0.006, PAINT_WHITE, 6, bend=0.015)
    # first-aid cupboard and the tide clock on the left wall, hooks with a towel and two jackets on the back wall
    box(solid, v3(-1.36, DK + 1.42, -0.12 - 0.02), (0.09, 0.26, 0.17), PAINT_WHITE)
    box(solid, v3(-1.265, DK + 1.42, -0.14), (0.008, 0.235, 0.15), CREAM)
    for h in ((0.022, 0.075), (0.075, 0.022)):
        box(solid, v3(-1.254, DK + 1.46, -0.14), (0.004, h[0], h[1]), CORAL)
    box(planks, v3(-0.62, DK + 1.62, cb + 0.055), (0.72, 0.045, 0.012), WARM)
    for k in range(5):
        x = -1.2 + k * 0.29
        pipe(solid, [v3(x, DK + 1.62, cb + 0.06), v3(x, DK + 1.6, cb + 0.13), v3(x, DK + 1.65, cb + 0.145)], 0.008, SUN, 6, bend=0.03)
    def hanging(x, w, h, c0, c1, d=0.05):
        sheet(canvas, lambda u, v: v3(x - w / 2 * (0.35 + 0.65 * min(1, v * 3)) + w * (0.35 + 0.65 * min(1, v * 3)) * u, DK + 1.6 - h * v, cb + 0.13 + d * math.sin(u * 14) * min(1, v * 2) * 0.35), 10, 9,
              lambda u, v: c0 if int(v * 9) % 3 else c1, flat=True)
    hanging(-1.2, 0.34, 0.8, CREAM, SKY)
    hanging(-0.62, 0.4, 0.68, CORAL, SUN)
    hanging(-0.33, 0.4, 0.66, SUN, CORAL)
    # framed chart of the bay
    box(solid, v3(0.0, DK + 1.55, cb + 0.05), (0.02, 0.0, 0.0), CREAM)
    # an oil lamp on a hook from the ridge
    pipe(solid, [v3(-0.1, top + 0.42, -0.9), v3(-0.1, top - 0.02, -0.9)], 0.006, IRON, 5)
    lathe(solid, [(0.06, top - 0.3), (0.075, top - 0.27), (0.05, top - 0.24)], 12, IRON, at=(-0.1, 0, -0.9))
    lathe(glow, [(0.045, top - 0.24), (0.06, top - 0.18), (0.04, top - 0.11)], 12, FLAME, at=(-0.1, 0, -0.9), cols=[hexc('#ffb347'), hexc('#ffd66b'), hexc('#fff0a8')])
    lathe(solid, [(0.105, top - 0.11), (0.03, top - 0.03), (0.012, top - 0.02)], 14, SKY, at=(-0.1, 0, -0.9), cap=True)
    # a lamp for the porch
    pipe(solid, [v3(-0.98 + 0.98, top - 0.02, zr1 - 0.07), v3(0.0, top - 0.14, zr1 - 0.07)], 0.006, IRON, 5)
    lathe(glow, [(0.035, top - 0.27), (0.052, top - 0.21), (0.035, top - 0.15)], 12, FLAME, at=(0, 0, zr1 - 0.07), cols=[hexc('#ffb347'), hexc('#ffd66b'), hexc('#fff0a8')])
    lathe(solid, [(0.09, top - 0.15), (0.02, top - 0.09)], 14, SKY, at=(0, 0, zr1 - 0.07), cap=True)
    # a rug and a pair of flip-flops by the door
    for k in range(9):
        box(solid, v3(-0.35, DK + 0.004, -0.95 + k * 0.1 - 0.4), (0.62, 0.0035, 0.049), (SKY, CREAM, CORAL)[k % 3], ch=0)
    for s in (-1, 1):
        soft(solid, v3(-1.18 + s * 0.055, DK + 0.012, 0.42), (0.042, 0.011, 0.115), SUN, e=(0.8, 0.5), seg=(14, 4), M=rot_y(0.1 * s))
    solid.merge(inside)
    out(emit, 'lifeguard', solid=solid, solid_cut=wall, tri_planks=planks, canvas=canvas, glow=glow)


def tower_flag(emit):
    """Beach warning flag, origin at the hoist's lower corner; cloth takes the tint. A white disc says what it is from afar."""
    cloth, canvas, solid = MB(), MB(), MB()
    w, h = 0.95, 0.6
    # it streams out from the mast in three folds, drooping at the fly, with a hem and a white disc that carries a wave
    P = lambda u, v: v3(0.03 + w * u * (1 - 0.06 * u), h * v * (1 - 0.1 * u) + 0.03 * u - 0.09 * u * u + 0.02 * math.sin(u * 8 + v * 2) * u, 0.13 * math.sin(u * 7.2 + v * 1.1) * (0.25 + 0.75 * u) * min(1, u * 4))
    fold = lambda u, v: 0.9 + 0.16 * math.cos(u * 7.2 + v * 1.1)
    sway = lambda u, v: (0.15 + 0.75 * u, 0.3)
    sheet(cloth, P, 22, 9, lambda u, v: shade(PAINT_WHITE, fold(u, v) * (0.72 if v < 0.06 or v > 0.94 or u > 0.96 else 1.0)), wind=sway)

    def patch(cu, cv, ru, rv, col, off, n=24):
        for side in (1, -1):
            sheet(canvas, lambda a, r: P(cu + ru * r * math.cos(a * math.tau), cv + rv * r * math.sin(a * math.tau)) + v3(0, 0, side * off), n, 3,
                  lambda a, r: shade(col, fold(cu + ru * r * math.cos(a * math.tau), cv)), wind=lambda a, r: sway(cu + ru * r * math.cos(a * math.tau), 0), flip=side < 0)
    patch(0.47, 0.5, 0.2, 0.33, PAINT_WHITE, 0.006)
    for k in range(2):
        for side in (1, -1):
            sheet(canvas, lambda u, v, k=k: P(0.33 + 0.28 * u, 0.56 - 0.17 * k + 0.05 * math.sin(u * math.tau * 1.5) + 0.055 * (v - 0.5)) + v3(0, 0, side * 0.011), 16, 1, lambda u, v: NAVY, wind=lambda u, v: sway(0.33 + 0.28 * u, 0), flip=side < 0)
    for s in (0.0, 1.0):
        sphere(solid, P(0, s), 0.018, SUN, 8)
    tube(canvas, [P(0, 0), P(0, 0.5), P(0, 1)], [0.012] * 3, 6, [CREAM] * 3, [(0.15, 0.3)] * 3)
    out(emit, 'towerFlag', cloth=cloth, canvas=canvas, solid=solid)


def build_tower(emit):
    lifeguard(emit)
    tower_flag(emit)
