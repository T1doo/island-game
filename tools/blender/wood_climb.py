"""攀岩小栈, the climbers' shelter under the north cliff: a boarded floor on a base of hewn stone, a timber frame with a
shingled roof, the gear in its place and a tub of chalk to dust the hands with.

The game relies on (src/world/NorthFace.ts, src/game/cliff/Chalk.ts): open to +Z, floor at y = F over the ground in the
middle of the back wall, bench seats at (1.0 and -0.1, F + 0.46, -0.72), the chalk in its tub at TUB.
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD
from scenery_tower import beam
from shore_kit import ALU, BLACK, soft
from skit import DARK, IRON, PAINT_WHITE, ROPE, WARM, lathe, rope, sheet, sphere, torus
from wood_kit import OLD, bolt, fern, shingles, smooth
from wood_treehouse import lantern

F = 0.42
X, Z = 2.5, 1.5
TUB = v3(1.72, F + 0.74, 0.62)
ORANGE, NAVY, LIME, SKY, SUN, CORAL = hexc('#e07a34'), hexc('#2a4a66'), hexc('#7ea24a'), hexc('#4a93bd'), hexc('#e3b341'), hexc('#cf5542')


def base(stone, rng):
    """Hewn blocks round the floor, their feet in the sand, and four steps down to the beach."""
    for k in range(5):
        y1 = F - 0.075 - 0.3 * k
        out = 0.03 * k
        for ax, half, off in (('x', X + 0.06, Z - 0.1), ('x', X + 0.06, -Z + 0.1), ('z', Z - 0.26, X - 0.1), ('z', Z - 0.26, -X + 0.1)):
            t = -half - (out if ax == 'x' else 0)
            end = -t
            while t < end - 0.05:
                w = min(rng.uniform(0.42, 0.78), end - t)
                if end - t - w < 0.3:
                    w = end - t
                c = t + w / 2
                g = rng.uniform(0.68, 0.86)
                s = math.copysign(1, off)
                p = v3(c, y1 - 0.15, off + s * out) if ax == 'x' else v3(off + s * out, y1 - 0.15, c)
                half_ = (w / 2 - 0.005, 0.145, 0.17) if ax == 'x' else (0.17, 0.145, w / 2 - 0.005)
                box(stone, p, half_, (g, g, g * 0.97), ch=0.02)
                t += w
    for s in range(4):                                                # steps, each of two stones
        y = F - 0.17 * (s + 1)
        for x0, x1 in ((-0.8, 0.8 * rng.uniform(-0.3, 0.3)), (None, 0.8)):
            x0 = x0 if x0 is not None else prev
            prev = x1
            g = rng.uniform(0.76, 0.92)
            box(stone, v3((x0 + x1) / 2, y - 0.24, Z + 0.1 + 0.32 * s + 0.16), ((x1 - x0) / 2 - 0.004, 0.24, 0.175), (g, g, g * 0.98), ch=0.02)
    for sx in (-1, 1):                                                # cheeks beside them
        for k, (z, y) in enumerate(((Z + 0.34, F - 0.02), (Z + 0.86, F - 0.3), (Z + 1.32, F - 0.56))):
            g = rng.uniform(0.7, 0.84)
            box(stone, v3(sx * 0.98, y - 0.5, z), (0.16, 0.5, 0.27 if k else 0.26), (g, g, g * 0.97), ch=0.024)


def helmet(solid, c, col, yaw, tilt):
    """A climbing helmet: a ribbed shell with slots, a rim, the cradle and strap below."""
    M = rot_y(yaw) @ rot_x(tilt)
    at = lambda u, v: v3(0.112 * math.sin(math.pi / 2 * v) * math.sin(math.tau * u) * (1 + 0.02 * math.cos(6 * math.tau * u)), 0.12 * math.cos(math.pi / 2 * v) ** 0.9 * (1 + 0.03 * math.cos(6 * math.tau * u) * math.sin(math.pi * v)), 0.145 * math.sin(math.pi / 2 * v) * math.cos(math.tau * u))

    def paint(u, v):
        a = (u * 6) % 1.0
        return shade(col, 0.28) if 0.36 < v < 0.72 and 0.38 < a < 0.62 else shade(col, 1.0 - 0.12 * v)
    sheet(solid, lambda u, v: np.array(c) + M @ at(u, v), 36, 9, paint)
    sheet(solid, lambda u, v: np.array(c) + M @ (at(u, v) * 0.93), 18, 5, shade(col, 0.35), flip=True)
    rim = [np.array(c) + M @ (at(k / 24, 1.0) + v3(0, 0.002, 0)) for k in range(25)]
    tube(solid, rim, [0.0065] * 25, 6, [shade(col, 0.7)] * 25, [(0, 0)] * 25, cap=False)
    peak = lambda u, v: v3((u - 0.5) * 0.17, 0.006 - 0.012 * v, 0.142 + 0.034 * v - 0.12 * (u - 0.5) ** 2 * 4 * 0.32)
    for f in (False, True):
        sheet(solid, lambda u, v: np.array(c) + M @ peak(u, v), 8, 2, shade(col, 0.82), flip=f)
    for s in (-1, 1):
        tube(solid, [np.array(c) + M @ p for p in (v3(s * 0.1, 0, 0.05), v3(s * 0.085, -0.09, 0.03), v3(s * 0.02, -0.16, 0.04), v3(0, -0.165, 0.045))], [0.006] * 4, 5, [BLACK] * 4, [(0, 0)] * 4, squash=[(0.4, 1.3)] * 4)
        tube(solid, [np.array(c) + M @ p for p in (v3(s * 0.095, 0, -0.07), v3(s * 0.085, -0.09, 0.03))], [0.005] * 2, 5, [BLACK] * 2, [(0, 0)] * 2)


def hung_rope(solid, c, col, mark, rng, length=0.62, strands=11):
    """A climbing rope the way it is put away: long loops over a peg, bound at the top with its own end."""
    c = np.array(c, float)
    for k in range(strands):
        w = rng.uniform(0.045, 0.105)
        L = length * rng.uniform(0.86, 1.04)
        z = 0.012 + 0.0135 * (k % 4) + rng.uniform(0, 0.006)
        sl = rng.uniform(-0.03, 0.03)
        pts = [c + v3(-0.03, -0.09, z), c + v3(-w * 0.75, -0.24, z), c + v3(-w + sl, -L * 0.66, z + 0.005), c + v3(-w * 0.62 + sl, -L * 0.94, z), c + v3(sl, -L, z), c + v3(w * 0.62 + sl, -L * 0.94, z),
               c + v3(w + sl, -L * 0.66, z + 0.005), c + v3(w * 0.75, -0.24, z), c + v3(0.03, -0.09, z)]
        P, R = smooth(pts, [0.0068] * len(pts), 3)
        tube(solid, P, R, 6, [mark if (i + k * 3) % 9 < 2 else shade(col, 0.9 + 0.16 * (k % 3) / 2) for i in range(len(P))], [(0, 0)] * len(P), cap=False)
    for k in range(6):
        torus(solid, c + v3(0, -0.075 - 0.0145 * k, 0.034), 0.034, 0.0075, shade(col, 0.95 + 0.1 * (k % 2)), 14, 6, M=np.diag([1.0, 1.0, 0.75]))
    tube(solid, [c + v3(-0.02, -0.08, 0.03), c + v3(-0.024, 0.01, 0.03), c + v3(0, 0.036, 0.03), c + v3(0.024, 0.01, 0.03), c + v3(0.02, -0.08, 0.03)], [0.0068] * 5, 6, [col] * 5, [(0, 0)] * 5)


def carabiner(solid, c, s, col, M=None):
    pts = [(-0.42, -0.72), (-0.5, -0.2), (-0.5, 0.45), (-0.3, 0.85), (0.05, 0.95), (0.38, 0.78), (0.5, 0.45), (0.36, -0.35), (0.12, -0.92), (-0.2, -0.95), (-0.42, -0.72)]
    P = [np.array(c) + (M @ v3(x * s, y * s, 0) if M is not None else v3(x * s, y * s, 0)) for x, y in pts]
    tube(solid, P, [s * 0.105] * len(P), 6, [col] * len(P), [(0, 0)] * len(P), cap=False)


def harness(solid, c, col):
    c = np.array(c, float)
    belt = [c + v3(math.sin(a) * 0.155, -0.13 + 0.035 * math.cos(a), math.cos(a) * 0.065 + 0.075) for a in np.linspace(0, math.tau, 25)]
    tube(solid, belt, [0.034] * 25, 8, [col if (k // 2) % 6 else shade(col, 0.6) for k in range(25)], [(0, 0)] * 25, cap=False, squash=[(0.3, 1.15)] * 25)
    tube(solid, [p + UP * 0.001 for p in belt], [0.0355] * 25, 6, [BLACK] * 25, [(0, 0)] * 25, cap=False, squash=[(0.34, 0.35)] * 25)
    for s in (-1, 1):
        leg = [c + v3(s * 0.088 + math.sin(a) * 0.08, -0.44 + 0.03 * math.cos(a), math.cos(a) * 0.052 + 0.07) for a in np.linspace(0, math.tau, 19)]
        tube(solid, leg, [0.028] * 19, 7, [shade(col, 0.88)] * 19, [(0, 0)] * 19, cap=False, squash=[(0.3, 1.15)] * 19)
        for x in (0.05, 0.12):
            tube(solid, [c + v3(s * x, -0.17, 0.13 - 0.02 * (x > 0.1)), c + v3(s * (x + 0.02), -0.42, 0.115)], [0.006] * 2, 5, [BLACK] * 2, [(0, 0)] * 2)
    torus(solid, c + v3(0, -0.24, 0.135), 0.04, 0.008, CORAL, 14, 6, M=rot_z(math.pi / 2))
    tube(solid, [c + v3(0, 0.005, 0.03), c + v3(-0.05, -0.1, 0.02)], [0.006] * 2, 5, [BLACK] * 2, [(0, 0)] * 2)
    tube(solid, [c + v3(0, 0.005, 0.03), c + v3(0.05, -0.1, 0.02)], [0.006] * 2, 5, [BLACK] * 2, [(0, 0)] * 2)
    for k in range(3):
        carabiner(solid, c + v3(-0.135 + 0.028 * k, -0.225 - 0.004 * k, 0.1 + 0.014 * k), 0.042, (ALU, SUN, SKY)[k], rot_y(0.5))


def shoes(solid, c, col, yaw=0.0):
    """A pair of climbing shoes: down-turned toe, black rubber, two straps, a pull loop at the heel."""
    for s in (-1, 1):
        M = rot_y(yaw + s * 0.07)
        o = np.array(c) + M @ v3(s * 0.052, 0, 0)
        spine = [(-0.121, 0.042, 0.012, 0.016), (-0.113, 0.042, 0.029, 0.036), (-0.085, 0.045, 0.037, 0.043), (-0.03, 0.043, 0.037, 0.041), (0.03, 0.036, 0.04, 0.034), (0.08, 0.026, 0.038, 0.025), (0.118, 0.018, 0.026, 0.017), (0.134, 0.014, 0.012, 0.009)]
        pts = [o + M @ v3(0, y, z) for z, y, _, _ in spine]
        tube(solid, pts, [0.01] * 8, 14, lambda i, j: BLACK if math.sin(2 * math.pi * j / 14) < -0.25 or i > 5 or i < 2 else shade(col, 1.0 if j % 7 else 0.85), [(0, 0)] * 8, squash=[(w * 100, h * 100) for _, _, w, h in spine], start_normal=M @ v3(1, 0, 0))
        torus(solid, o + M @ v3(0, 0.083, -0.055), 0.026, 0.0065, shade(col, 0.65), 14, 6, M=M @ np.diag([0.95, 1, 1.5]))
        for z in (-0.005, 0.03):
            tube(solid, [o + M @ v3(-0.037, 0.05, z), o + M @ v3(-0.02, 0.079 - (z > 0) * 0.008, z + 0.004), o + M @ v3(0.02, 0.079 - (z > 0) * 0.008, z + 0.006), o + M @ v3(0.038, 0.05, z)], [0.009] * 4, 5, [PAINT_WHITE] * 4, [(0, 0)] * 4, squash=[(0.3, 1.0)] * 4)
        torus(solid, o + M @ v3(0, 0.07, -0.122), 0.014, 0.003, BLACK, 10, 5, M=M @ rot_z(math.pi / 2))


def chalk_tub(wood, solid):
    """A staved tub on a three-legged stand, heaped with chalk; a brush and two chalk balls beside it."""
    x, y, z = TUB
    for k in range(3):
        a = k * math.tau / 3 + 0.5
        beam(wood, v3(x + 0.2 * math.cos(a), F, z + 0.2 * math.sin(a)), v3(x + 0.1 * math.cos(a), y - 0.2, z + 0.1 * math.sin(a)), 0.02, 0.02, shade(DARK, 1.4), ch=0.005)
    lathe(wood, [(0.0, y - 0.215), (0.2, y - 0.215), (0.205, y - 0.205), (0.205, y - 0.19), (0.0, y - 0.19)], 18, shade(WARM, 0.95), at=v3(x, 0, z))
    n = 16
    for k in range(n):
        a = math.tau * k / n
        o = v3(math.cos(a), 0, math.sin(a))
        lo, hi = v3(x, y - 0.19, z) + o * 0.165, v3(x, y + 0.03, z) + o * 0.2
        d = norm(hi - lo)
        box(wood, (lo + hi) / 2, (0.0375, 0.112, 0.011), shade(WARM, 0.88 + 0.12 * ((k * 5) % 3) / 2), M=np.column_stack([norm(v3(-o[2], 0, o[0])), d, norm(np.cross(norm(v3(-o[2], 0, o[0])), d))]), ch=0.003)
    for yy, r in ((y - 0.145, 0.185), (y - 0.015, 0.206)):
        lathe(solid, [(r, yy - 0.011), (r + 0.004, yy - 0.01), (r + 0.004, yy + 0.01), (r, yy + 0.011)], 24, IRON, at=v3(x, 0, z))
    heap = lambda u, v: v3(x, y, z) + v3(math.sin(math.tau * u) * 0.188 * v, 0.045 * (1 - v ** 2) + 0.01 * math.sin(5 * math.tau * u + 9 * v) * v * (1 - v) * 4 - 0.01, math.cos(math.tau * u) * 0.188 * v)
    sheet(solid, heap, 24, 7, lambda u, v: shade(hexc('#f3f1ea'), 0.94 + 0.06 * math.sin(u * 40 + v * 17)), flip=True)
    sheet(solid, heap, 24, 7, lambda u, v: shade(hexc('#f3f1ea'), 0.94 + 0.06 * math.sin(u * 40 + v * 17)), flip=False)
    for dx, dz, r in ((0.05, 0.07, 0.036), (-0.07, 0.03, 0.033)):
        soft(solid, v3(x + dx, y + 0.052, z + dz), (r, r * 0.86, r), hexc('#ece8dc'), e=(1, 0.9), seg=(14, 8))
        tube(solid, [v3(x + dx, y + 0.052 + r * 0.8, z + dz), v3(x + dx + 0.006, y + 0.052 + r * 1.35, z + dz)], [0.005, 0.009], 6, [CORAL, CORAL], [(0, 0)] * 2)


def climb_shelter(emit):
    rng = random.Random(31)
    wood, solid, stone, glow, green = MB(), MB(), MB(), MB(), MB()
    base(stone, rng)
    tone = lambda a=0.86, b=1.06: rng.uniform(a, b)
    # ---- floor
    n = 18
    for k in range(n):
        z = -Z + (k + 0.5) * 2 * Z / n
        cut = rng.uniform(-0.9, 0.9)
        for a, b in ((-X, cut), (cut, X)):
            box(wood, v3((a + b) / 2, F - 0.03 + rng.uniform(-0.002, 0.002), z), ((b - a) / 2 - 0.003, 0.03, Z / n - 0.004), shade(WARM, tone()), ch=0.006)
            for x in (a + 0.06, b - 0.06):
                for s in (-0.04, 0.04):
                    box(solid, v3(x, F + 0.0005, z + s), (0.006, 0.002, 0.006), (0.09, 0.08, 0.075), ch=0)
    for s in (-1, 1):
        beam(wood, v3(-X - 0.02, F - 0.06, s * (Z + 0.018)), v3(X + 0.02, F - 0.06, s * (Z + 0.018)), 0.018, 0.075, shade(DARK, 1.6), ch=0.006)
        beam(wood, v3(s * (X + 0.018), F - 0.06, -Z), v3(s * (X + 0.018), F - 0.06, Z), 0.018, 0.075, shade(DARK, 1.6), ch=0.006)
    # ---- frame: four posts, the ridge a little behind the middle, curved braces
    px, zb, zf, zr = X - 0.12, -Z + 0.12, Z - 0.14, -0.3
    yb, yf, yr = F + 2.2, F + 2.32, F + 3.12
    for sx in (-1, 1):
        x = sx * px
        for z, y in ((zb, yb), (zf, yf)):
            box(wood, v3(x, (F + y) / 2, z), (0.068, (y - F) / 2, 0.068), shade(DARK, tone(1.3, 1.45)), ch=0.016)
            box(wood, v3(x, F + 0.06, z), (0.092, 0.06, 0.092), shade(DARK, 1.25), ch=0.014)
            s = 1 if z < 0 else -1
            tube(wood, [v3(x, y - 0.6, z + s * 0.05), v3(x, y - 0.32, z + s * 0.13), v3(x, y - 0.06, z + s * 0.42)], [0.036, 0.043, 0.034], 8, [shade(DARK, 1.6)] * 3, [(0, 0)] * 3)
            tube(wood, [v3(x - sx * 0.05, y - 0.52, z), v3(x - sx * 0.14, y - 0.24, z), v3(x - sx * 0.46, y + 0.04, z)], [0.036, 0.043, 0.034], 8, [shade(DARK, 1.6)] * 3, [(0, 0)] * 3)
        beam(wood, v3(x, yb - 0.02, zb - 0.3), v3(x, yf - 0.02, zf + 0.34), 0.055, 0.07, shade(DARK, 1.4), ch=0.014)
        beam(wood, v3(x, F + 2.26, zr), v3(x, yr - 0.1, zr), 0.05, 0.05, shade(DARK, 1.4), ch=0.012)
        for z0 in (zb + 0.28, zf - 0.5):                              # struts to the king post
            beam(wood, v3(x, F + 2.3, z0), v3(x, F + 2.72, zr + (z0 - zr) * 0.12), 0.032, 0.036, shade(DARK, 1.55), ch=0.008)
        bolt(solid, v3(x + sx * 0.057, F + 2.24, zr), v3(sx, 0, 0), 0.03)
    for z, y in ((zb, yb), (zf, yf)):
        beam(wood, v3(-px - 0.42, y + 0.1, z), v3(px + 0.42, y + 0.1, z), 0.055, 0.062, shade(DARK, 1.45), ch=0.014)
        for sx in (-1, 1):
            bolt(solid, v3(sx * px, y + 0.1, z + math.copysign(0.058, z)), v3(0, 0, z), 0.026)
    beam(wood, v3(-px - 0.42, yr - 0.08, zr), v3(px + 0.42, yr - 0.08, zr), 0.055, 0.065, shade(DARK, 1.35), ch=0.014)
    # ---- roof: two unequal slopes that flatten towards the eaves, closed below
    u0, u1 = -px - 0.5, px + 0.5
    for sg, run, drop, mossy in ((1, zf - zr + 0.62, None, 0.3), (-1, zr - zb + 0.42, None, 0.55)):
        y_plate = (yf if sg > 0 else yb) + 0.2
        d_plate = (zf - zr) if sg > 0 else (zr - zb)
        c = 0.13
        a = (yr - y_plate + c * (d_plate / run) ** 2) / (d_plate / run)
        S = lambda u, t, sg=sg, run=run, a=a: v3(u, yr + 0.05 * (abs(u) / 2.6) ** 3 - a * t + c * t * t, zr + sg * t * run)
        shingles(wood, rng, S, u0, u1, 11 if sg > 0 else 8, moss=mossy)
        for f in (False, True):
            sheet(wood, lambda u, v: S(u0 + (u1 - u0) * u, v) + UP * (0.012 if f else -0.014), 6, 6, shade(WARM, 0.62 if f else 0.82), flip=f if sg < 0 else not f)
        for x in np.linspace(u0 + 0.12, u1 - 0.12, 11):
            for i in range(4):
                beam(wood, S(x, i / 4) - UP * 0.06, S(x, (i + 1) / 4) - UP * 0.06, 0.027, 0.042, shade(DARK, 1.5), ch=0)
        for x in (u0 - 0.017, u1 + 0.017):
            for i in range(6):
                beam(wood, S(x, i / 6) - UP * 0.02, S(x, (i + 1) / 6 + 0.01) - UP * 0.02, 0.017, 0.082, shade(DARK, 1.7), ch=0.005)
        beam(wood, S(u0, 1.0) - UP * 0.05, S(u1, 1.0) - UP * 0.05, 0.016, 0.05, shade(DARK, 1.65), ch=0.005)
    for i in range(10):
        a, b = u0 - 0.03 + (u1 - u0 + 0.06) * i / 10, u0 - 0.03 + (u1 - u0 + 0.06) * (i + 1) / 10 + 0.025
        m = (a + b) / 2
        for sg in (-1, 1):
            box(wood, v3(m, yr + 0.05 * (abs(m) / 2.6) ** 3 + 0.035, zr + sg * 0.07), ((b - a) / 2, 0.012, 0.088), shade(OLD, 0.95 + 0.1 * (i % 2)), M=rot_x(sg * 0.5), ch=0.004)
    # ---- the name over the steps, a lantern behind it
    for s in (-1, 1):
        cylinder(solid, v3(s * 0.44, F + 2.24, zf + 0.6), v3(s * 0.44, F + 2.33, zf + 0.6), 0.006, 0.006, 6, IRON)
    box(wood, v3(0, F + 2.1, zf + 0.6), (0.6, 0.15, 0.022), shade(WARM, 1.4), ch=0.012)
    # ---- back wall: boards with cover laths, two rails, pegs
    n = 17
    w = 2 * (px - 0.07) / n
    for i in range(n):
        x = -px + 0.07 + (i + 0.5) * w
        box(wood, v3(x, F + 1.02, zb - 0.02), (w / 2 - 0.003, 1.0, 0.013), shade(WARM, tone(0.82, 1.0)), ch=0)
        if i:
            box(wood, v3(x - w / 2, F + 1.02, zb + 0.001), (0.018, 1.0, 0.009), shade(WARM, tone(0.7, 0.82)), ch=0)
    for y in (0.34, 1.62):
        beam(wood, v3(-px, F + y, zb + 0.03), v3(px, F + y, zb + 0.03), 0.02, 0.05, shade(DARK, 1.5), ch=0.008)
    wall = zb + 0.05
    peg = lambda x, y=1.62: lathe(wood, [(0.013, 0.0), (0.011, 0.1), (0.018, 0.125), (0.018, 0.14), (0.0, 0.147)], 10, shade(WARM, 1.1), at=v3(x, F + y, wall), M=rot_x(math.pi / 2 - 0.12))
    for x in np.arange(-0.9, 2.3, 0.42):
        peg(x)
    for x, col, yaw in ((-0.9, CORAL, 0.15), (-0.48, SKY, -0.1), (-0.06, SUN, 0.1)):
        helmet(solid, v3(x, F + 1.55, wall + 0.13), col, yaw, 0.95)
    for x, col in ((0.36, NAVY), (0.78, CORAL)):
        harness(solid, v3(x, F + 1.63, wall + 0.03), col)
    for x, col, mark in ((1.2, ORANGE, NAVY), (1.62, SKY, SUN), (2.04, LIME, PAINT_WHITE)):
        hung_rope(solid, v3(x, F + 1.62, wall + 0.02), col, mark, rng)
    # ---- shelves at the end: shoes, the first-aid box, a row of quickdraws under the top board
    sx0, sx1, sz = -2.24, -1.24, zb + 0.24
    for y in (0.3, 0.72, 1.14, 1.56):
        for dz in (-0.1, 0.0, 0.1):
            box(wood, v3((sx0 + sx1) / 2, F + y, sz + dz), ((sx1 - sx0) / 2, 0.012, 0.047), shade(WARM, tone(0.94, 1.06)), ch=0.004)
    for x in (sx0, sx1):
        for dz in (-0.13, 0.13):
            box(wood, v3(x, F + 0.82, sz + dz), (0.02, 0.82, 0.02), shade(DARK, 1.5), ch=0.005)
    for k, (x, y, col) in enumerate(((-2.06, 0.312, SKY), (-1.74, 0.312, CORAL), (-1.42, 0.312, LIME), (-2.06, 0.732, SUN), (-1.72, 0.732, NAVY))):
        shoes(solid, v3(x, F + y, sz), col, (k % 3 - 1) * 0.1)
    box(solid, v3(-1.42, F + 0.815, sz), (0.11, 0.082, 0.085), PAINT_WHITE, ch=0.012)
    for h in ((0.016, 0.046, 0.003), (0.046, 0.016, 0.003)):
        box(solid, v3(-1.42, F + 0.815, sz + 0.086), h, CORAL, ch=0)
    tube(solid, [v3(-1.46, F + 0.897, sz), v3(-1.45, F + 0.92, sz), v3(-1.39, F + 0.92, sz), v3(-1.38, F + 0.897, sz)], [0.006] * 4, 6, [IRON] * 4, [(0, 0)] * 4)
    for k in range(6):
        x = -2.14 + k * 0.16
        cylinder(solid, v3(x, F + 1.53, sz + 0.08), v3(x, F + 1.53, sz + 0.13), 0.004, 0.004, 5, IRON)
        carabiner(solid, v3(x, F + 1.495, sz + 0.12), 0.037, ALU, rot_y(0.3))
        box(solid, v3(x, F + 1.405, sz + 0.12), (0.009, 0.062, 0.0035), (SKY, CORAL, SUN)[k % 3], ch=0)
        carabiner(solid, v3(x, F + 1.315, sz + 0.12), 0.037, (CORAL, SUN, SKY)[k % 3], rot_y(-0.2) @ rot_z(math.pi))
    for x, col in ((-2.02, CORAL), (-1.62, SKY)):                     # folded towels on top
        for k in range(3):
            soft(solid, v3(x, F + 1.6 + 0.05 * k, sz), (0.14, 0.026, 0.1), (col, PAINT_WHITE, shade(col, 0.8))[k], e=(0.3, 0.6), seg=(16, 6))
    # ---- bench: seats at x -0.1 and 1.0
    bx0, bx1, bz, by = -0.75, 1.62, -0.72, F + 0.46
    for k, dz in enumerate((-0.165, -0.055, 0.055, 0.165)):
        box(wood, v3((bx0 + bx1) / 2, by - 0.018, bz + dz), ((bx1 - bx0) / 2, 0.018, 0.05), shade(WARM, (0.94, 1.03, 0.97, 1.05)[k]), ch=0.007)
    for x in (bx0 + 0.16, (bx0 + bx1) / 2, bx1 - 0.16):
        box(wood, v3(x, by - 0.068, bz), (0.03, 0.032, 0.2), shade(DARK, 1.4), ch=0.006)
        for s in (-1, 1):
            beam(wood, v3(x, by - 0.09, bz + s * 0.13), v3(x, F, bz + s * 0.19), 0.028, 0.028, shade(DARK, 1.4), ch=0.006)
    beam(wood, v3(bx0 + 0.16, F + 0.17, bz), v3(bx1 - 0.16, F + 0.17, bz), 0.018, 0.024, shade(DARK, 1.5), ch=0.005)
    shoes(solid, v3(0.42, F, -0.33), CORAL, 0.35)
    m = v3(0.46, by, bz - 0.06)                                       # a steel flask and a cup
    lathe(solid, [(0.0, 0.0), (0.036, 0.0), (0.039, 0.006), (0.039, 0.19), (0.028, 0.212), (0.026, 0.222), (0.03, 0.224), (0.03, 0.262), (0.0, 0.266)], 18, SKY, at=m, cols=[SKY] * 5 + [ALU] * 4)
    lathe(solid, [(0.0, 0.0), (0.03, 0.0), (0.036, 0.065), (0.033, 0.065), (0.028, 0.01), (0.0, 0.01)], 16, ALU, at=m + v3(0.12, 0, 0.05))
    chalk_tub(wood, solid)
    # ---- a line of small flags along the front beam, the lantern, ferns at the stones
    lantern(solid, glow, v3(0, F + 2.0, 0.35), 1.7, 0.42)
    for x, z, s in ((2.72, -1.45, 0.5), (-2.2, -1.75, 0.55)):
        fern(green, rng, v3(x, 0.05, z), s, 8)
    emit('climbShelter', 'tri-wood', 0, wood, **HARD)
    emit('climbShelter', 'solid', 0, solid, **HARD)
    emit('climbShelter', 'tri-stone', 0, stone, **HARD)
    emit('climbShelter', 'glow', 0, glow)
    emit('climbShelter', 'solid-deco', 0, green)


def rope_rack(emit):
    """The ropes hung out to dry: a bar between two pairs of legs, five ropes and a pair of slings. Bar along X."""
    rng = random.Random(8)
    wood, solid = MB(), MB()
    H, L = 1.16, 0.82
    for s in (-1, 1):
        for d in (-1, 1):
            beam(wood, v3(s * (L + 0.05), -0.12, d * 0.36), v3(s * L, H + 0.09, -d * 0.03), 0.027, 0.03, shade(DARK, 1.5), ch=0.008)
        beam(wood, v3(s * (L + 0.03), 0.3, -0.25), v3(s * (L + 0.03), 0.3, 0.25), 0.018, 0.024, shade(DARK, 1.6), ch=0.005)
        bolt(solid, v3(s * (L + 0.032), H - 0.02, 0), v3(s, 0, 0), 0.024)
        for k in range(4):
            torus(solid, v3(s * (L + 0.002), H - 0.045 + 0.022 * k, 0), 0.05, 0.011, shade(ROPE, 0.9 + 0.06 * (k % 2)), 12, 6, M=np.diag([0.9, 1, 1.05]))
    cylinder(wood, v3(-L - 0.16, H, 0), v3(L + 0.16, H, 0), 0.026, 0.026, 12, shade(WARM, 1.05))
    for x, col, mark in ((-0.6, ORANGE, NAVY), (-0.32, SKY, SUN), (-0.03, LIME, PAINT_WHITE), (0.27, CORAL, SUN), (0.56, NAVY, ORANGE)):
        hung_rope(solid, v3(x, H - 0.012, -0.03), col, mark, rng, 0.7, 11)
    emit('ropeCoils', 'tri-wood', 0, wood, **HARD)
    emit('ropeCoils', 'solid', 0, solid, **HARD)


def build_climb(emit):
    climb_shelter(emit)
    rope_rack(emit)
