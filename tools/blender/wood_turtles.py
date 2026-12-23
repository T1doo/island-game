"""What is built on 海龟沙滩: the hut of the turtle wardens, the hatchery, the boards over the sand with their gate, the tub where a
turtle gets well, the boards over the railway, and the small things carried there. In turtles.glb.

Set out in the beach's own axes, x = u and z = w of src/world/turtles/plan.ts, y = 0 the sand at the place itself; the numbers
below repeat that file. Origins: hut (-9, -6.46), hatchery (11.4, -4.7), walk (1, -7.45) with y = 0 at the top of the boards, tub (-2.3, -8.2).
"""
import math
import random

import numpy as np
from buildings import bundles
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD
from scenery_camp import pillow
from scenery_tower import beam
from skit import IRON, ROPE, WARM, WHITE, lathe, rope, sphere, torus
from wood_kit import OLD, PEELED, bolt, coil_round, pole, rail
from wood_lake import boards
from wood_range import OAK, OAK2, out

SILVER = (1.16, 1.1, 1.0)               # driftwood, bleached by the sun
REED = hexc('#b08a52')
BAMBOO = hexc('#c3a964')
Z0 = (0.0, 0.0)
# the hut: floor, half its length, where it begins, where the front wall stands and where the veranda ends; the steps
FL, HX, ZB, ZW, ZF, SW, SH = 0.46, 3.1, -2.5, 0.9, 2.9, 1.86, 0.62
# the hatchery, half its size, and its gate
PX, PZ, GZ = 5.8, 4.5, 0.1
NESTS = [(x, z) for z in (3.05, 0.1, -2.85) for x in (-2.8, -0.4, 2.0, 4.4)]


def bamboo(mb, a, b, r=0.03, tone=1.0, node=0.34):
    """A bamboo cane from a to b with its nodes."""
    a, b = np.array(a, float), np.array(b, float)
    L = float(np.linalg.norm(b - a))
    n = max(1, round(L / node))
    pts, rad, cols = [], [], []
    for i in range(n):
        for t, k, c in ((0.0, 1.1, 0.82), (0.09, 0.98, 1.02), (0.91, 0.97, 1.0)):
            pts.append(a + (b - a) * (i + t) / n)
            rad.append(r * k)
            cols.append(shade(BAMBOO, tone * c))
    pts.append(b); rad.append(r); cols.append(shade(BAMBOO, tone * 0.8))
    tube(mb, pts, rad, 6, cols, [Z0] * len(pts), cap=True)


def woven(solid, c, prof, sides=26, rim=0.012, tone=1.0, ribs=0):
    """A basket: a wall turned from `prof` [(r, y)…], bands woven round it, a bound rim."""
    c = np.array(c, float)
    lathe(solid, [(0.0, prof[0][1] + 0.004)] + prof + [(r - 0.012, y) for r, y in prof[::-1]] + [(0.0, prof[0][1] + 0.014)], sides, REED, at=tuple(c),
          cols=[shade(REED, f * tone) for f in [0.6] + [0.72] * len(prof) + [0.85] * len(prof) + [0.9]])
    for (r0, y0), (r1, y1) in zip(prof, prof[1:]):
        m = max(1, round(math.hypot(r1 - r0, y1 - y0) / 0.024))
        for k in range(m):
            t = (k + 0.5) / m
            torus(solid, c + v3(0, y0 + (y1 - y0) * t, 0), r0 + (r1 - r0) * t + 0.002, 0.0105, None, sides, 4, cols=[shade(REED, tone * (1.16 if (i + k) % 2 else 0.8)) for i in range(sides + 1)])
    torus(solid, c + v3(0, prof[-1][1], 0), prof[-1][0] - 0.004, rim, shade(hexc('#8c6a3a'), tone), sides, 6)
    for k in range(ribs):
        a = math.tau * k / ribs
        torus(solid, c + v3(math.cos(a) * (prof[-1][0] - 0.004), prof[-1][1], math.sin(a) * (prof[-1][0] - 0.004)), rim * 1.12, rim * 0.35, shade(ROPE, 0.95), 7, 4, M=rot_y(-a) @ rot_x(math.pi / 2))


def thatch(straw, wood, rng, top, down, along, half, courses, thick=0.15, rafters=(), inside=1.1):
    """One slope of thatch: `top` the middle of its upper edge, `down` to the eave, `half(s)` half its width."""
    run = float(np.linalg.norm(down))
    d = norm(down)
    nrm = norm(np.cross(d, along))
    nrm = nrm if nrm[1] > 0 else -nrm
    bundles(straw, rng, top + nrm * 0.03, along, d, nrm, run, courses, half, thick)
    N, c0 = -nrm, shade(WHITE, inside)
    q = [top - along * half(0), top + along * half(0), top + down + along * half(run), top + down - along * half(run)]
    ids = [straw.add(p, N, shade(c0, f)) for p, f in zip(q, (0.8, 0.8, 1.0, 1.0))]
    straw.quad(*(ids if float(np.dot(np.cross(q[1] - q[0], q[2] - q[0]), N)) > 0 else ids[::-1]))
    for f in rafters:
        a, b = top + along * half(0) * f, top + down * 0.99 + along * half(run) * f
        pole(wood, a - nrm * 0.045, b - nrm * 0.045, 0.034, shade(SILVER, 0.86), 0.028, 7, 0.003, f * 3 + 1, 3)
    for t in (0.3, 0.62, 0.93):                                     # the laths the straw is tied to
        w = half(run * t) * 0.985
        bamboo(wood, top + down * t - along * w - nrm * 0.008, top + down * t + along * w - nrm * 0.008, 0.013, 0.86, 0.5)


def carved_turtle(wood, c, s, M):
    """A turtle carved from one piece of driftwood, seen from above, its back along M's y."""
    c = np.array(c, float)
    P = lambda x, y, z: c + M @ (v3(x, y, z) * s)
    rows, N = [], 26
    for j in range(8):
        a = math.pi / 2 * j / 7
        row = []
        for i in range(N):
            t = math.tau * i / N
            r = math.cos(a)
            k = 1 + 0.05 * math.cos(t * 13) * (1 if j == 0 else 0)
            seam = 0.94 if (i % 4 == 0 or j in (3,)) else 1.0
            p = v3(0.36 * r * math.cos(t) * k, 0.18 * math.sin(a), 0.46 * r * math.sin(t) * k * (1 - 0.08 * math.sin(t)))
            n = norm(v3(p[0] / 0.13, p[1] / 0.032 + 0.4, p[2] / 0.21))
            row.append(wood.add(P(*p), M @ n, shade(WARM, (0.72 + 0.4 * math.sin(a)) * seam), g=(p[0] * s, p[2] * s)))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for i in range(N):
            j = (i + 1) % N
            wood.quad(a[i], b[i], b[j], a[j])
    tube(wood, [P(0, 0.04, 0.4), P(0, 0.07, 0.54), P(0, 0.09, 0.64), P(0, 0.07, 0.74)], [0.075 * s, 0.07 * s, 0.09 * s, 0.045 * s], 10, [WARM] * 4, [Z0] * 4)
    for sx in (-1, 1):
        sphere(wood, P(sx * 0.066, 0.12, 0.66), 0.016 * s, (0.1, 0.09, 0.08), 6)
        for pts, rad in (([(0.24, 0.02, 0.24), (0.46, 0.03, 0.33), (0.68, 0.02, 0.2), (0.82, 0.0, -0.06)], (0.1, 0.105, 0.08, 0.03)),
                         ([(0.2, 0.02, -0.34), (0.33, 0.02, -0.47), (0.38, 0.0, -0.62)], (0.075, 0.08, 0.03))):
            tube(wood, [P(sx * x, y, z) for x, y, z in pts], [r * s for r in rad], 10, [shade(WARM, 0.9)] * len(pts), [Z0] * len(pts), squash=[(1.0, 0.34)] * len(pts), start_normal=M @ v3(0, 0, 1))
    tube(wood, [P(0, 0.02, -0.43), P(0, 0.01, -0.54)], [0.03 * s, 0.008 * s], 6, [WARM] * 2, [Z0] * 2)


# ------------------------------------------------------------------ the hut
def hut(emit):
    rng = random.Random(71)
    wood, solid, straw, paint, glow, glass = MB(), MB(), MB(), MB(), MB(), MB()
    F = lambda x, y, z: v3(x, FL + y, z)
    js = (-HX + 0.2, -1.55, 0.0, 1.55, HX - 0.2)
    boards(wood, solid, rng, -HX, HX, ZB, ZF, FL, cut=True, joists=js)
    for x in js:
        beam(wood, v3(x, FL - 0.125, ZB + 0.03), v3(x, FL - 0.125, ZF - 0.03), 0.045, 0.07, OAK, ch=0.01)
    for a, b in (((-HX, ZB), (HX, ZB)), ((-HX, ZF), (HX, ZF)), ((-HX, ZB), (-HX, ZF)), ((HX, ZB), (HX, ZF))):
        beam(wood, v3(a[0], FL - 0.085, a[1]), v3(b[0], FL - 0.085, b[1]), 0.016, 0.075, OAK2, ch=0.006)
    eave, ridge, zr = 2.5, 4.1, 0.1
    top_at = lambda z: ridge - (ridge - eave) * abs(z - zr) / (ZF + 0.55 - zr)
    # posts: trunks of driftwood, silvery, in three rows
    q = HX - 0.16
    for x in (-q, q):
        for z in (ZB + 0.14, ZW, ZF - 0.16):
            h = top_at(z) - 0.16
            pole(wood, v3(x, -0.7, z), F(x, h - FL, z), 0.088, SILVER, 0.072, 11, 0.004, x + z * 3, 6)
            coil_round(solid, F(x, h - FL - 0.1, z), 0.083, 5, 0.012, seg=12, sides=4)
    for x in (-0.98, 0.98):
        pole(wood, F(x, -0.02, ZW), v3(x, top_at(ZW) - 0.16, ZW), 0.066, SILVER, 0.06, 10, 0.003, x, 5)
    for z in (ZB + 0.14, ZW, ZF - 0.16):
        y = top_at(z) - 0.1
        pole(wood, v3(-HX - 0.55, y, z), v3(HX + 0.55, y, z), 0.066, shade(SILVER, 0.95), 0.06, 10, 0.004, z, 8)
    pole(wood, v3(-HX - 0.6, ridge - 0.09, zr), v3(HX + 0.6, ridge - 0.09, zr), 0.066, shade(SILVER, 0.9), 0.06, 10, 0.004, 3.3, 8)
    for x in (-q, q):                                               # gable frames
        pole(wood, v3(x, top_at(ZB) - 0.04, ZB + 0.1), v3(x, top_at(ZB) - 0.04, ZF - 0.12), 0.055, shade(SILVER, 0.92), 0.05, 9, 0.003, x, 5)
        pole(wood, v3(x, top_at(ZB), zr), v3(x, ridge - 0.12, zr), 0.05, shade(SILVER, 0.92), 0.045, 9, 0.003, x + 2, 3)
    # roof: two slopes to the sea and the forest
    for sg in (1, -1):
        edge = (ZF + 0.55 - zr) if sg > 0 else -(ZB - 0.55 - zr)
        t = v3(0, ridge + 0.02, zr)
        d = v3(0, -(ridge - eave) * edge / (ZF + 0.55 - zr), sg * edge)
        thatch(straw, wood, rng, t, d, v3(1, 0, 0), lambda s: HX + 0.62, 7 if sg > 0 else 6, 0.16, (-0.84, -0.5, -0.17, 0.17, 0.5, 0.84))
    n = 17                                                          # the ridge: bundles laid over it, held by crossed bamboo
    for i in range(n):
        x = -HX - 0.62 + (2 * HX + 1.24) * (i + 0.5) / n
        for sg in (1, -1):
            box(straw, v3(x, ridge + 0.17, zr + sg * 0.17), ((HX + 0.62) / n + 0.02, 0.05, 0.24), shade(WHITE, rng.uniform(0.74, 0.92)), M=rot_x(sg * 0.62), ch=0.02)
    for i in range(6):
        x = -HX - 0.2 + (2 * HX + 0.4) * i / 5
        for sg in (1, -1):
            bamboo(wood, v3(x - sg * 0.1, ridge + 0.42, zr - sg * 0.12), v3(x + sg * 0.06, ridge + 0.02, zr + sg * 0.42), 0.02, 0.9, 0.22)
        coil_round(solid, v3(x, ridge + 0.27, zr), 0.03, 3, 0.009, seg=8, sides=4, M=rot_x(math.pi / 2))
    # gable ends: upright bamboo in the triangle, a carved turtle in the middle of the one to the boards
    for sx in (-1, 1):
        for k in range(23):
            z = ZB + 0.1 + (ZW - ZB - 0.0) * 1.53 * k / 22
            if z > ZF - 0.2:
                break
            y0, y1 = top_at(ZB) + 0.02, top_at(z) - 0.1
            if y1 - y0 > 0.12:
                bamboo(wood, v3(sx * (q + 0.0), y0, z), v3(sx * (q + 0.0), y1, z), 0.026, rng.uniform(0.85, 1.05), 0.3)
    carved_turtle(wood, v3(q + 0.2, 3.24, zr), 0.7, np.column_stack([v3(0, 0, -1), v3(1, 0, 0), v3(0, 1, 0)]))
    # ---- walls: planks lying one over the other up to the plate; back, left, right, and the front with its door and a wide hatch
    yw = top_at(ZB) - 0.2 - FL

    def wall(a, b, y0, y1, seed):
        a, b = np.array(a, float), np.array(b, float)
        d = b - a
        Lw = float(np.linalg.norm(d))
        d = d / Lw
        M = np.column_stack([d, UP, np.cross(d, UP)])
        m = max(1, round((y1 - y0) / 0.165))
        r2 = random.Random(seed)
        for k in range(m):
            y = y0 + (k + 0.5) * (y1 - y0) / m
            cut = r2.uniform(0.3, 0.7) if Lw > 2.4 else None
            for s, e in (((0, cut), (cut, 1)) if cut else ((0, 1),)):
                box(wood, a + d * Lw * (s + e) / 2 + UP * (FL + y), (Lw * (e - s) / 2 - 0.003, (y1 - y0) / m / 2 - 0.003, 0.019 + 0.004 * (k % 2)), shade(WARM, r2.uniform(1.12, 1.42)), M=M, ch=0.006)
    zb = ZB + 0.14
    wall((-q, 0, zb), (q, 0, zb), 0.0, 0.92, 1); wall((-q, 0, zb), (-0.75, 0, zb), 0.92, 1.62, 2); wall((0.95, 0, zb), (q, 0, zb), 0.92, 1.62, 3)
    for s in (-q, q):
        if s < 0:
            wall((s, 0, zb), (s, 0, ZW), 0.0, yw + 0.12, 4)
        else:
            wall((s, 0, zb), (s, 0, ZW), 0.0, 0.88, 5); wall((s, 0, zb), (s, 0, zb + 0.75), 0.88, yw + 0.12, 6); wall((s, 0, ZW - 0.65), (s, 0, ZW), 0.88, yw + 0.12, 7)
    H1 = 2.35
    wall((-q, 0, ZW), (-0.98, 0, ZW), 0.0, H1, 8); wall((0.98, 0, ZW), (q, 0, ZW), 0.0, 0.9, 9)
    # window frames: back, right, and the counter to the veranda with its flap propped open
    for a, b, y0, y1 in ((v3(-0.75, 0, zb), v3(0.95, 0, zb), 0.92, 1.6), (v3(q, 0, zb + 0.75), v3(q, 0, ZW - 0.65), 0.88, 1.62), (v3(1.02, 0, ZW), v3(q - 0.08, 0, ZW), 0.9, 2.05)):
        for y in (y0, y1):
            beam(wood, a + UP * (FL + y), b + UP * (FL + y), 0.045, 0.028, OAK, ch=0.007)
        for p in (a, b):
            beam(wood, p + UP * (FL + y0), p + UP * (FL + y1), 0.034, 0.045, OAK, ch=0.007)
        if b[0] - a[0] < 1.8 or a[0] == b[0]:
            m = (a + b) / 2
            if abs(a[2] - ZW) > 0.1:
                beam(wood, m + UP * (FL + y0), m + UP * (FL + y1), 0.016, 0.02, OAK2, ch=0.004)
    cz = ZW + 0.06
    box(wood, F(1.95, 0.93, cz + 0.06), (0.98, 0.022, 0.16), shade(WARM, 1.12), ch=0.008)
    fl = norm(v3(0, 0.12, 1.0))
    MF = np.column_stack([v3(1, 0, 0), np.cross(fl, v3(1, 0, 0)), fl])
    for k in range(4):
        box(wood, F(1.95, 2.09, ZW + 0.05) + fl * (0.1 + 0.185 * k), (0.92, 0.016, 0.09), shade(WARM, 0.9 + 0.06 * (k % 2)), M=MF, ch=0.005)
    for x in (1.2, 2.7):
        beam(wood, F(x, 2.07, ZW + 0.07) , F(x, 2.07, ZW + 0.07) + fl * 0.72, 0.022, 0.016, OAK, ch=0.004)
        beam(wood, F(x, 1.5, ZW + 0.04), F(x, 2.07, ZW + 0.07) + fl * 0.5 - UP * 0.02, 0.014, 0.014, OAK2, ch=0.003)
    # the front stops under the eave; a curtain of knotted cord in the doorway is tied aside
    for k in range(6):
        x = -0.86 + 0.035 * k
        rope(solid, F(x, 2.0, ZW + 0.05), F(-0.88 + 0.01 * k, 1.05, ZW + 0.07), -0.02, 0.007, 5, 4, shade(hexc('#d8c79a'), 0.9 + 0.05 * (k % 3)))
        rope(solid, F(-0.88 + 0.01 * k, 1.05, ZW + 0.07), F(x - 0.02, 0.35, ZW + 0.05), 0, 0.007, 4, 4, shade(hexc('#d8c79a'), 0.9 + 0.05 * (k % 3)))
    coil_round(solid, F(-0.86, 1.05, ZW + 0.07), 0.035, 4, 0.009, seg=10, sides=4)
    # ---- the slate on the front wall, left of the door (written on by the game): x -2.02, y 1.32, z ZW + 0.075, 1.3 by 0.86
    bx, by, bz = -2.02, 1.3, ZW + 0.045
    box(wood, F(bx, by, bz), (0.73, 0.5, 0.02), OAK2, ch=0.004)
    for s in (-1, 1):
        box(wood, F(bx + s * 0.7, by, bz + 0.02), (0.04, 0.5, 0.022), OAK, ch=0.008); box(wood, F(bx, by + s * 0.47, bz + 0.021), (0.74, 0.04, 0.023), OAK, ch=0.008)
    box(solid, F(bx, by, bz + 0.012), (0.67, 0.44, 0.012), hexc('#26332c'), ch=0)
    box(wood, F(bx, by - 0.53, bz + 0.06), (0.5, 0.012, 0.045), OAK, ch=0.004)
    for k, c in enumerate(('#f4f0e6', '#f0d36a', '#e98f7a')):
        cylinder(solid, F(bx - 0.3 + 0.13 * k, by - 0.508, bz + 0.05), F(bx - 0.22 + 0.13 * k, by - 0.508, bz + 0.062), 0.009, 0.009, 7, hexc(c))
    # ---- steps on the side of the boards
    for k in range(2):
        y, x = FL * (1 - k) / 2 + 0.0, HX + 0.18 + 0.3 * k
        box(wood, v3(x, FL * (2 - k) / 3, SW), (0.165, 0.022, SH), shade(WARM, 1.0 + 0.06 * k), ch=0.008)
    for s in (-1, 1):
        beam(wood, v3(HX + 0.02, FL - 0.1, SW + s * (SH - 0.05)), v3(HX + 0.68, -0.06, SW + s * (SH - 0.05)), 0.024, 0.075, OAK, ch=0.006)
    # ---- veranda: railing, bench to the sea, hanging things
    zf = ZF - 0.16
    rail(wood, solid, F(-q, 0, zf), F(q, 0, zf), 21, 0.86, (False, False)); rail(wood, solid, F(-q, 0, ZW), F(-q, 0, zf), 22, 0.86, (False, False))
    for s in (-1.0, 1.0):
        box(wood, F(-1.3 + s * 0.85, 0.2, 1.78), (0.035, 0.2, 0.19), OAK, ch=0.01)
    for k in range(3):
        box(wood, F(-1.3, 0.42, 1.65 + 0.13 * k), (1.12, 0.022, 0.06), shade(WARM, 1.02 + 0.07 * (k % 2)), ch=0.008)
    beam(wood, F(-2.15, 0.16, 1.78), F(-0.45, 0.16, 1.78), 0.02, 0.035, OAK2, ch=0.005)
    yr = top_at(ZF - 0.16) - 0.16 - FL                              # floats and shells on strings under the eave
    for i, x in enumerate((2.78, 2.56, 2.34)):
        L_ = (0.62, 0.84, 0.5)[i]
        rope(solid, F(x, yr, zf), F(x, yr - L_, zf), 0, 0.005, 2, 4)
        for k in range(4):
            y = yr - 0.12 - k * (L_ - 0.12) / 3.4
            if (i + k) % 3 == 0:
                sphere(glass, F(x, y, zf), 0.05, hexc('#4f9b90'), 12); torus(solid, F(x, y, zf), 0.052, 0.005, ROPE, 14, 4)
            else:
                lathe(solid, [(0.0, -0.03), (0.022, -0.012), (0.028, 0.008), (0.014, 0.03), (0.0, 0.034)], 9, mix(hexc('#f3dcc8'), hexc('#e0a08a'), rng.random()), at=tuple(F(x, y, zf)))
    # ---- inside: a cot along the left wall (used as a tent bed: src/game/play/Naps.ts), pillow at the back
    cx, cc = -2.35, -0.9
    for s in (-1, 1):
        pole(wood, F(cx + s * 0.36, 0.4, cc - 1.0), F(cx + s * 0.36, 0.4, cc + 1.0), 0.028, OLD, 0.028, 8)
        for e in (-0.82, 0.82):
            beam(wood, F(cx + s * 0.38, 0.0, cc + e), F(cx - s * 0.3, 0.4, cc + e), 0.02, 0.026, OAK, ch=0.005)
    pillow(paint, F(cx, 0.405, cc), (0.36, 0.055, 0.98), hexc('#e9e0c8'), np.eye(3), 6.0, 18)
    pillow(paint, F(cx, 0.45, cc + 0.36), (0.385, 0.035, 0.62), hexc('#3f8f8d'), np.eye(3), 6.0, 18)
    for k in range(3):
        pillow(paint, F(cx, 0.462, cc - 0.08 + 0.3 * k), (0.386, 0.03, 0.035), hexc('#f2e6c4'), np.eye(3), 5.0, 14)
    pillow(paint, F(cx, 0.485, cc - 0.76), (0.27, 0.06, 0.16), hexc('#f6f0e2'), np.eye(3), 3.0, 14)
    # the work bench along the back wall, under the window: log book, jars, a tray of sand with eggs cut open to look into, a clock
    tz = zb + 0.36
    for x in (-1.2, 0.3, 1.8, 2.6):
        for z in (-0.24, 0.26):
            beam(wood, F(x, 0, tz + z), F(x, 0.76, tz + z), 0.028, 0.028, OAK, ch=0.007)
    for k in range(4):
        box(wood, F(0.7, 0.78, tz - 0.23 + 0.155 * k), (2.03, 0.02, 0.0745), shade(WARM, 0.95 + 0.08 * (k % 2)), ch=0.006)
    beam(wood, F(-1.2, 0.22, tz + 0.26), F(2.6, 0.22, tz + 0.26), 0.018, 0.03, OAK2, ch=0.005)
    B = F(0.1, 0.8, tz + 0.02)
    box(solid, B + v3(0, 0.012, 0), (0.2, 0.01, 0.145), hexc('#5b3a29'), ch=0.003)
    for s in (-1, 1):
        box(paint, B + v3(s * 0.096, 0.03, 0), (0.092, 0.009, 0.132), hexc('#f3ead2'), M=rot_z(-s * 0.06), ch=0.003)
        for k in range(6):
            box(solid, B + v3(s * 0.096, 0.0405 + 0.0 * k, -0.095 + 0.034 * k), (0.066 - 0.012 * (k % 2), 0.0012, 0.0025), hexc('#5c6b78'), M=rot_z(-s * 0.06), ch=0)
    cylinder(solid, B + v3(0.05, 0.05, 0.06), B + v3(0.19, 0.052, -0.02), 0.006, 0.005, 6, hexc('#c8553d'))
    for i, (x, h, r) in enumerate(((0.62, 0.17, 0.05), (0.75, 0.13, 0.044), (0.87, 0.2, 0.052))):
        p = F(x, 0.8, tz - 0.12)
        lathe(glass, [(0.0, 0.002), (r, 0.004), (r, h * 0.82), (r * 0.72, h * 0.93), (r * 0.72, h)], 14, hexc('#bcd8d2'), at=tuple(p))
        lathe(solid, [(0.0, 0.006), (r * 0.9, 0.008), (r * 0.9, h * (0.3 + 0.12 * i)), (0.0, h * (0.34 + 0.12 * i))], 12, (hexc('#e6d3a8'), hexc('#d9b48c'), hexc('#c7d2c0'))[i], at=tuple(p))
        cylinder(wood, p + UP * h, p + UP * (h + 0.022), r * 0.7, r * 0.7, 12, shade(WARM, 0.9))
    S = F(1.45, 0.8, tz + 0.04)                                     # a glass box of sand with a nest in it
    box(solid, S + v3(0, 0.085, -0.03), (0.23, 0.083, 0.09), hexc('#d9c290'), top_col=hexc('#e6d3a8'), ch=0.004)
    for k in range(17):
        a = k * 2.4
        r = 0.074 * math.sqrt((k + 0.5) / 17)
        sphere(solid, S + v3(math.cos(a) * r * 1.2, 0.07 + math.sin(a) * r * 0.75, 0.058), 0.0165, hexc('#f7f1e4'), 8)
    for s in (-1, 1):
        beam(wood, S + v3(s * 0.24, 0, 0.078), S + v3(s * 0.24, 0.19, 0.078), 0.008, 0.008, OAK2, ch=0); beam(wood, S + v3(s * 0.24, 0, -0.125), S + v3(s * 0.24, 0.19, -0.125), 0.008, 0.008, OAK2, ch=0)
    for y in (0.004, 0.186):
        beam(wood, S + v3(-0.248, y, 0.078), S + v3(0.248, y, 0.078), 0.008, 0.008, OAK2, ch=0); beam(wood, S + v3(-0.248, y, -0.125), S + v3(0.248, y, -0.125), 0.008, 0.008, OAK2, ch=0)
    woven(solid, F(2.3, 0.8, tz), [(0.1, 0.0), (0.135, 0.07), (0.15, 0.13)], 18, 0.009)
    for k in range(7):
        a = k * 2.4
        tube(solid, [F(2.3 + 0.05 * math.cos(a), 0.86, tz + 0.05 * math.sin(a)), F(2.3 + 0.1 * math.cos(a), 0.98, tz + 0.1 * math.sin(a)), F(2.3 + 0.17 * math.cos(a), 1.0, tz + 0.17 * math.sin(a))], [0.012, 0.03, 0.006], 6, [hexc('#3f6b35'), hexc('#5d8f3f'), hexc('#7fae4c')], [Z0] * 3, squash=[(1, 0.25)] * 3)
    # a stool, a shelf on the right wall with folded cloths, hooks with a red lantern (the only light turtles do not mind)
    lathe(wood, [(0.0, 0.4), (0.17, 0.4), (0.18, 0.415), (0.18, 0.44), (0.165, 0.455)], 20, shade(WARM, 1.05), at=tuple(F(0.1, 0, -1.2)), cap=True)
    for k in range(3):
        a = 0.5 + k * math.tau / 3
        beam(wood, F(0.1 + 0.17 * math.cos(a), 0, -1.2 + 0.17 * math.sin(a)), F(0.1 + 0.1 * math.cos(a), 0.41, -1.2 + 0.1 * math.sin(a)), 0.018, 0.018, OAK, ch=0.004)
    rope(solid, v3(0.6, ridge - 0.14, zr), F(0.6, 1.78, zr), 0, 0.006, 2, 5)
    c = F(0.6, 1.6, zr)
    r = 0.13
    prof = [(r * math.sin(math.pi * (0.1 + 0.8 * k / 8)), -r * 1.1 * math.cos(math.pi * (0.1 + 0.8 * k / 8))) for k in range(9)]
    lathe(glow, prof, 16, hexc('#e8452c'), at=tuple(c), cols=[hexc('#b52a1c') if k % 2 else hexc('#ee5a38') for k in range(9)])
    for s in (-1, 1):
        lathe(solid, [(r * 0.36, 0), (r * 0.38, 0.02), (r * 0.3, 0.03)], 14, hexc('#5a2f22'), at=(c[0], c[1] + s * r * 1.05 - (0.0 if s > 0 else 0.025), c[2]), cap=True)
    # nets and a long brush on the outside of the left wall, a coil of rope on a peg by the counter
    for k in range(4):
        torus(solid, F(2.86, 0.62, ZW + 0.05) + v3(0, 0, 0.008 * k), 0.13 - 0.01 * (k % 2), 0.012, shade(ROPE, 0.9 + 0.08 * (k % 2)), 20, 5, M=rot_x(math.pi / 2))
    emit('turtleHut', 'solid', 0, solid, **HARD); emit('turtleHut', 'tri-wood', 0, wood, **HARD); emit('turtleHut', 'tri-thatch', 0, straw, **HARD)
    emit('turtleHut', 'paint', 0, paint, sharp_angle=50); emit('turtleHut', 'glow', 0, glow); emit('turtleHut', 'solid-deco', 0, glass)


# ------------------------------------------------------------------ the hatchery
def pen(emit):
    rng = random.Random(72)
    wood, solid, straw = MB(), MB(), MB()
    line = [(-PX, GZ - 0.72), (-PX, -PZ), (PX, -PZ), (PX, PZ), (-PX, PZ), (-PX, GZ + 0.72)]
    H = 0.86
    for (ax, az), (bx, bz) in zip(line, line[1:]):
        L = math.hypot(bx - ax, bz - az)
        n = max(1, round(L / 1.45))
        d = v3((bx - ax) / L, 0, (bz - az) / L)
        for i in range(n + 1):
            p = v3(ax, 0, az) + d * L * i / n
            if i == n and (bx, bz) != line[-1]:
                continue
            pole(wood, p - UP * 0.55, p + UP * (H + 0.1), 0.045, shade(OLD, rng.uniform(0.95, 1.12)), 0.04, 9, 0.006, i + ax, 3)
            sphere(wood, p + UP * (H + 0.1), 0.042, shade(OLD, 1.0), 8, squash=(1, 0.5, 1))
            for y in (0.2, H):
                coil_round(solid, p + UP * y, 0.05, 2, 0.011, seg=8, sides=3)
        a = v3(ax, 0, az)
        nn = v3(d[2], 0, -d[0])
        for y in (0.2, H):
            bamboo(wood, a + UP * y - d * 0.06, a + d * (L + 0.06) + UP * y, 0.026, 1.0)
        m = round(L / 0.235)                                       # split canes, crossed
        for i in range(m + 1):
            for s in (-1, 1):
                t0, t1 = i / m * L, i / m * L + s * 0.32
                if not (0.0 <= t1 <= L):
                    continue
                c = shade(BAMBOO, rng.uniform(0.8, 1.05))
                p0, p1 = a + d * t0 + UP * 0.05 + nn * s * 0.02, a + d * t1 + UP * (H - 0.02) + nn * s * 0.02
                tube(wood, [p0, (p0 + p1) / 2, p1], [0.0105] * 3, 4, [c] * 3, [Z0] * 3, cap=False, squash=[(1.0, 0.6)] * 3)
    # gate posts with a little beam, the gate itself stands open inwards
    for s in (-1, 1):
        z = GZ + s * 0.72
        pole(wood, v3(-PX, -0.6, z), v3(-PX, 2.12, z), 0.06, SILVER, 0.052, 10, 0.004, z, 5)
        coil_round(solid, v3(-PX, 1.98, z), 0.062, 5, 0.011, seg=12, sides=4)
    pole(wood, v3(-PX, 2.02, GZ - 1.05), v3(-PX, 2.02, GZ + 1.05), 0.05, shade(SILVER, 0.95), 0.045, 9, 0.005, 2.0, 5)
    for s in (-1, 1):
        rope(solid, v3(-PX - 0.02, 1.97, GZ + s * 0.42), v3(-PX - 0.02, 1.83, GZ + s * 0.42), 0, 0.007, 2, 4)
    box(wood, v3(-PX - 0.02, 1.68, GZ), (0.02, 0.155, 0.56), shade(WARM, 1.25), ch=0.01)
    g0, g1 = v3(-PX + 0.04, 0, GZ + 0.66), v3(-PX + 1.2, 0, GZ + 0.78)
    for y in (0.16, 0.8):
        bamboo(wood, g0 + UP * y, g1 + UP * y, 0.022, 1.02)
    for t in (0.02, 0.5, 0.98):
        bamboo(wood, g0 + (g1 - g0) * t + UP * 0.08, g0 + (g1 - g0) * t + UP * 0.9, 0.02, 0.95)
    bamboo(wood, g0 + UP * 0.18, g1 + UP * 0.78, 0.016, 0.9)
    # shade over the last row: four posts, a flat lean-to of palm fronds laid on canes with gaps for the sun
    x0, x1, z0, z1 = -4.1, 5.35, -PZ + 0.25, -1.55
    for x in (x0, 0.6, x1):
        for z, h in ((z0, 1.95), (z1, 2.4)):
            pole(wood, v3(x, -0.6, z), v3(x, h, z), 0.055, SILVER, 0.046, 9, 0.006, x + z, 5)
            coil_round(solid, v3(x, h - 0.04, z), 0.056, 4, 0.01, seg=10, sides=4)
        pole(wood, v3(x, 1.94, z0 - 0.3), v3(x, 2.46, z1 + 0.35), 0.04, shade(SILVER, 0.9), 0.036, 8, 0.004, x, 4)
    for k in range(6):
        t = -0.08 + 1.16 * k / 5
        bamboo(wood, v3(x0 - 0.35, 2.0 + 0.45 * t, z0 + (z1 - z0) * t), v3(x1 + 0.35, 2.0 + 0.45 * t, z0 + (z1 - z0) * t), 0.02, 0.95, 0.4)
    sl = norm(v3(0, 0.45, z1 - z0))
    for i in range(34):                                            # fronds: a rib with leaflets to both sides
        x = x0 - 0.3 + (x1 - x0 + 0.6) * (i + 0.5) / 34 + rng.uniform(-0.04, 0.04)
        a = v3(x, 2.03, z0 - 0.35) + UP * rng.uniform(0.0, 0.03)
        Lf = rng.uniform(3.2, 3.45)
        c = mix(hexc('#a99a5a'), hexc('#8a9a4e'), rng.random())
        tube(straw, [a, a + sl * Lf * 0.5 + UP * 0.02, a + sl * Lf], [0.012, 0.01, 0.005], 4, [shade(c, 0.9)] * 3, [Z0] * 3, cap=False)
        for k in range(26):
            t = (k + 0.6) / 26
            for s in (-1, 1):
                p = a + sl * Lf * t + UP * 0.012
                w = 0.21 * (0.65 + 0.35 * math.sin(math.pi * t))
                e = p + v3(s * w, -0.015 - 0.03 * rng.random(), 0) + sl * 0.1
                n = norm(v3(-s * 0.18, 1, -0.1))
                q = [straw.add(p - sl * 0.045, n, shade(c, 0.85)), straw.add(p + sl * 0.05, n, shade(c, 0.95)), straw.add(e, n, shade(c, 1.12))]
                straw.tri(*(q if s > 0 else q[::-1])); 
                q2 = [straw.add(v, -n, shade(c, 0.6)) for v in (p - sl * 0.045, p + sl * 0.05, e)]
                straw.tri(*(q2[::-1] if s > 0 else q2))
    emit('turtlePen', 'solid', 0, solid, **HARD); emit('turtlePen', 'tri-wood', 0, wood, **HARD); emit('turtlePen', 'solid-deco', 0, straw, **HARD)


# ------------------------------------------------------------------ the boards, their gate, the table with the baskets, the notice
def walk(emit):
    rng = random.Random(73)
    wood, solid = MB(), MB()
    O = v3(1.0, 0, -7.45)

    def planks(ax, az, bx, bz, half):
        L = math.hypot(bx - ax, bz - az)
        n = round(L / 0.17)
        d = v3((bx - ax) / L, 0, (bz - az) / L)
        s = v3(d[2], 0, -d[0])
        M = np.column_stack([s, UP, d])
        for k in range(n):
            p = v3(ax, 0, az) + d * L * (k + 0.5) / n - O + s * rng.uniform(-0.03, 0.03) - UP * (0.024 + rng.uniform(0, 0.004))
            box(wood, p, (half + rng.uniform(-0.03, 0.02), 0.022, L / n / 2 - 0.006), shade(SILVER, rng.uniform(0.84, 1.12)), M=M @ rot_y(rng.uniform(-0.012, 0.012)), ch=0.007)
            for e in (-1, 1):
                box(solid, p + s * e * (half - 0.2) + UP * 0.0225, (0.007, 0.002, 0.007), (0.09, 0.08, 0.075), ch=0)
        for e in (-1, 1):
            a, b = v3(ax, -0.135, az) + s * e * (half - 0.2) - O + d * 0.02, v3(bx, -0.135, bz) + s * e * (half - 0.2) - O - d * 0.02
            beam(wood, a, b, 0.045, 0.09, OAK, ch=0.01)
    planks(1.0, -12.3, 1.0, -2.6, 0.8)
    planks(0.2, -4.6, -4.9, -4.6, 0.65); planks(1.8, -4.6, 5.4, -4.6, 0.65)
    # the gate: two silvery trunks from the sea, a crooked one across, a turtle on it
    g = -12.0 - O[2]
    for s in (-1, 1):
        x = s * 1.22
        pole(wood, v3(x, -0.9, g), v3(x - s * 0.06, 2.62, g), 0.1, SILVER, 0.074, 12, 0.012, s * 2.0, 8)
        pole(wood, v3(x - s * 0.02, 1.86, g), v3(x - s * 0.62, 2.5, g), 0.04, shade(SILVER, 0.95), 0.032, 8, 0.02, s, 4)
        coil_round(solid, v3(x - s * 0.05, 2.42, g), 0.09, 6, 0.014, seg=14, sides=4)
        for k in range(3):
            sphere(solid, v3(x + 0.0, 0.03 + 0.02 * k, g) + v3(math.cos(k * 2.1 + s), 0, math.sin(k * 2.1 + s)) * 0.2, 0.09 - 0.015 * k, shade(hexc('#a59c8c'), 0.9 + 0.1 * k), 9, squash=(1.2, 0.7, 1))
    pole(wood, v3(-1.75, 2.44, g), v3(1.78, 2.56, g), 0.088, SILVER, 0.07, 12, 0.022, 4.0, 10)
    carved_turtle(wood, v3(0, 2.74, g - 0.05), 0.62, np.column_stack([v3(1, 0, 0), norm(v3(0, 0.3, -1)), np.cross(v3(1, 0, 0), norm(v3(0, 0.3, -1)))]))
    carved_turtle(wood, v3(0, 2.74, g + 0.05), 0.62, np.column_stack([v3(-1, 0, 0), norm(v3(0, 0.3, 1)), np.cross(v3(-1, 0, 0), norm(v3(0, 0.3, 1)))]))
    for s in (-1, 1):
        rope(solid, v3(s * 0.5, 2.44, g), v3(s * 0.5, 2.2, g), 0, 0.009, 2, 5)
    box(wood, v3(0, 2.05, g), (0.68, 0.17, 0.022), shade(WARM, 1.25), ch=0.012)
    # the table with the flat baskets
    tx, tz = 3.6 - O[0], -6.55 - O[2]
    y0 = -0.15
    for x in (-0.55, 0.55):
        for z in (-0.24, 0.24):
            pole(wood, v3(tx + x, y0 - 0.4, tz + z), v3(tx + x * 0.94, y0 + 0.72, tz + z * 0.92), 0.034, OLD, 0.03, 8, 0.004, x + z, 3)
    for k in range(4):
        box(wood, v3(tx, y0 + 0.735, tz - 0.225 + 0.15 * k), (0.66, 0.018, 0.072), shade(WARM, 0.94 + 0.08 * (k % 2)), ch=0.006)
    bamboo(wood, v3(tx - 0.53, y0 + 0.2, tz + 0.235), v3(tx + 0.53, y0 + 0.2, tz + 0.235), 0.018); bamboo(wood, v3(tx - 0.53, y0 + 0.2, tz - 0.235), v3(tx + 0.53, y0 + 0.2, tz - 0.235), 0.018)
    for k in range(2):                                             # (the topmost basket is the game's own)
        tray_shape(solid, v3(tx - 0.24, y0 + 0.754 + 0.034 * k, tz), 1.0 - 0.04 * (k % 2), rings=2)
    lathe(solid, [(0.0, 0.0), (0.09, 0.002), (0.115, 0.13), (0.105, 0.13), (0.08, 0.016), (0.0, 0.014)], 18, hexc('#5f8d8a'), at=(tx + 0.38, y0 + 0.753, tz + 0.05))
    for k in range(4):                                             # little flags waiting in a pot
        a = k * 1.7
        q = v3(tx + 0.38 + 0.03 * math.cos(a), y0 + 0.77, tz + 0.05 + 0.03 * math.sin(a))
        e = q + v3(0.06 * math.cos(a), 0.42, 0.06 * math.sin(a))
        cylinder(wood, q, e, 0.005, 0.004, 5, WARM)
        c = (hexc('#f3ead2'), hexc('#e8b23c'), hexc('#d8543c'), hexc('#f3ead2'))[k]
        i = [solid.add(v, v3(0, 0, 1), c) for v in (e, e - UP * 0.1, e - UP * 0.05 + v3(0.12, 0, 0))]
        solid.tri(*i); solid.tri(*[solid.add(v, v3(0, 0, -1), c) for v in (e, e - UP * 0.05 + v3(0.12, 0, 0), e - UP * 0.1)])
    # the notice at the end of the boards, towards whoever comes down them
    nz, ny = -1.85 - O[2], -0.28
    for s in (-1, 1):
        pole(wood, v3(1.35 + s * 0.42, ny - 0.5, nz), v3(1.35 + s * 0.42, ny + 1.42, nz), 0.036, OLD, 0.03, 8, 0.004, s, 4)
    box(wood, v3(1.35, ny + 1.12, nz - 0.02), (0.6, 0.27, 0.018), shade(WARM, 1.22), ch=0.01)
    for s in (-1, 1):
        beam(wood, v3(1.35 - 0.7, ny + 1.44 + 0.0, nz) if s < 0 else v3(1.35 + 0.7, ny + 1.44, nz), v3(1.35, ny + 1.56, nz), 0.09, 0.014, OAK, ch=0.004)
        bolt(solid, v3(1.35 + s * 0.42, ny + 1.12, nz - 0.04), v3(0, 0, -1), 0.014)
    emit('turtleWalk', 'solid', 0, solid, **HARD); emit('turtleWalk', 'tri-wood', 0, wood, **HARD)


def tray_shape(solid, c, k=1.0, rings=0):
    """A flat round basket, 0.27 in radius: what eggs and hatchlings are carried in."""
    r = 0.27 * k
    woven(solid, c, [(r * 0.86, 0.0), (r * 0.95, 0.02), (r, 0.075)], 28, 0.011, 1.0 if not rings else 0.95, 0 if rings else 14)


# ------------------------------------------------------------------ the tub
def tub(emit):
    rng = random.Random(74)
    wood, solid, stone, straw = MB(), MB(), MB(), MB()
    R, H = 1.2, 0.58
    n = 40                                                         # staves, two hoops, a broad rim
    for k in range(n):
        a = math.tau * (k + 0.5) / n
        M = rot_y(-a)
        box(wood, v3(math.cos(a) * (R - 0.03), H / 2 - 0.14, math.sin(a) * (R - 0.03)), (0.028, H / 2 + 0.12, math.pi * (R - 0.03) / n - 0.002), shade(WARM, rng.uniform(0.72, 0.98)), M=M, ch=0.006)
    for y in (0.1, 0.42):
        torus(solid, v3(0, y, 0), R + 0.004, 0.017, shade(hexc('#a07c55'), 0.8), 48, 5)
        for j in range(2):
            torus(solid, v3(0, y + (j - 0.5) * 0.036, 0), R + 0.002, 0.014, shade(ROPE, 0.85 + 0.12 * j), 48, 4)
    for k in range(20):
        a, b = math.tau * k / 20, math.tau * (k + 1) / 20
        am = (a + b) / 2
        box(wood, v3(math.cos(am) * (R - 0.03), H + 0.0, math.sin(am) * (R - 0.03)), (0.095, 0.018, math.pi * (R + 0.065) / 20 - 0.003), shade(WARM, rng.uniform(0.95, 1.12)), M=rot_y(-am), ch=0.007)
    # (from the rim down to the middle, so that it is the inside that shows)
    lathe(solid, [(R - 0.06, H), (R - 0.062, 0.19), (R - 0.1, 0.11), (R * 0.72, 0.075), (0.0, 0.07)], 44, hexc('#bfae86'), cols=[hexc('#7c7a62'), hexc('#8a9a86'), hexc('#cdb98a'), hexc('#dcc794'), hexc('#e2cfa0')])
    for x, z, r in ((0.62, -0.5, 0.13), (0.79, -0.27, 0.08), (0.5, -0.68, 0.06), (-0.72, 0.42, 0.1), (-0.84, 0.25, 0.055)):
        sphere(solid, v3(x, 0.07 + r * 0.45, z), r, shade(hexc('#b3a78f'), rng.uniform(0.85, 1.12)), 20, squash=(rng.uniform(1.1, 1.3), 0.62, rng.uniform(0.9, 1.1)))
    # a broad side board on the rim for the food and the brush, towards the boards (+x)
    for k in range(3):
        box(wood, v3(R + 0.06 + 0.105 * k, H + 0.028, 0.72), (0.05, 0.013, 0.3), shade(WARM, 1.0 + 0.06 * (k % 2)), M=rot_y(-0.55), ch=0.005)
    beam(wood, v3(R - 0.1, H - 0.02, 0.8), v3(R + 0.2, H + 0.012, 0.66), 0.03, 0.016, OAK, ch=0.004)
    beam(wood, v3(R + 0.22, H + 0.005, 0.62), v3(R - 0.16, 0.12, 0.75), 0.02, 0.02, OAK, ch=0.004)
    B = v3(R + 0.13, H + 0.042, 0.62)
    woven(solid, B, [(0.075, 0.0), (0.1, 0.05), (0.112, 0.08)], 18, 0.008)
    for k in range(8):
        a, q = k * 2.4, 0.03 + 0.05 * rng.random()
        c0 = B + v3(q * math.cos(a), 0.05, q * math.sin(a))
        tube(solid, [c0, c0 + v3(0.05 * math.cos(a), 0.06, 0.05 * math.sin(a)), c0 + v3(0.11 * math.cos(a), 0.065, 0.11 * math.sin(a))], [0.008, 0.028, 0.004], 6, [hexc('#4a7a38'), hexc('#6b9d45'), hexc('#8fbb58')], [Z0] * 3, squash=[(1, 0.22)] * 3)
    # the sunshade: one leaning trunk behind, a round hat of straw
    top = v3(-0.25, 2.75, -0.2)
    pole(wood, v3(-1.55, -0.7, -1.05), top, 0.075, SILVER, 0.05, 11, 0.02, 1.0, 8)
    E, drop = 1.85, 0.72
    m = 8
    for k in range(m):
        a = math.tau * (k + 0.5) / m
        d = v3(math.cos(a) * E, -drop, math.sin(a) * E)
        al = v3(-math.sin(a), 0, math.cos(a))
        thatch(straw, wood, rng, top + UP * 0.12, d, al, lambda s, run=float(np.linalg.norm(d)): max(0.06, s * math.tan(math.pi / m) * E / run + 0.02), 4, 0.1, (0.0,), 1.0)
    lathe(straw, [(0.3, -0.06), (0.22, 0.08), (0.11, 0.2), (0.07, 0.3), (0.1, 0.38), (0.0, 0.46)], 14, WHITE, at=tuple(top + UP * 0.12), cols=[shade(WHITE, f) for f in (0.62, 0.86, 0.76, 0.92, 1.0, 1.0)])
    torus(solid, top + UP * 0.33, 0.1, 0.014, ROPE, 14, 5)
    emit('turtleTub', 'solid', 0, solid, **HARD); emit('turtleTub', 'tri-wood-whole', 0, wood, **HARD); emit('turtleTub', 'tri-thatch', 0, straw, **HARD)


# ------------------------------------------------------------------ the boards over the rails
def crossing(emit):
    """x along the track, z across it (downhill +z), y = 0 the top of the rails."""
    rng = random.Random(75)
    wood, solid = MB(), MB()
    HL, inner, REACH, DROP = 1.15, 0.375, 1.75, 0.1
    zs = [(-inner + 0.055, inner - 0.055, 4, 0.0, 0.0)]
    for s in (-1, 1):
        zs.append((s * (inner + 0.075), s * REACH, 7, 0.0, -DROP))
    for z0, z1, n, y0, y1 in zs:
        for k in range(n):
            t = (k + 0.5) / n
            z, y = z0 + (z1 - z0) * t, y0 + (y1 - y0) * t
            half = abs(z1 - z0) / n / 2 - 0.004
            tilt = -math.atan2(y1 - y0, z1 - z0)
            box(wood, v3(rng.uniform(-0.015, 0.015), y - 0.034, z), (HL + rng.uniform(-0.02, 0.0), 0.028, half), shade(OAK, rng.uniform(1.0, 1.3)), M=rot_x(tilt), ch=0.008)
            for x in (-HL + 0.18, 0.0, HL - 0.18):
                bolt(solid, v3(x, y - 0.005, z), UP, 0.013)
    for s in (-1, 1):
        for x in (-HL + 0.18, 0.0, HL - 0.18):
            beam(wood, v3(x, -0.1, s * (inner + 0.1)), v3(x, -DROP - 0.1, s * (REACH - 0.03)), 0.06, 0.05, OAK2, ch=0.01)
        # a post with crossed boards on either side: 小心火车
        x, z = -s * (HL + 0.32), s * (REACH + 0.15)
        pole(wood, v3(x, -0.9, z), v3(x, 1.95, z), 0.05, shade(WARM, 1.1), 0.042, 10, 0.0, s, 4)
        for q in (-1, 1):
            M = rot_z(q * 0.62)
            box(wood, v3(x, 1.62, z + s * (0.055 + 0.012 * (q + 1))), (0.46, 0.062, 0.011), shade(WHITE, 1.25), M=M, ch=0.005)
            for e in (-1, 1):
                box(solid, v3(x, 1.62, z + s * (0.055 + 0.012 * (q + 1))) + M @ v3(e * 0.41, 0, 0), (0.052, 0.0635, 0.0125), hexc('#c8452f'), M=M, ch=0.004)
        bolt(solid, v3(x, 1.62, z + s * 0.095), v3(0, 0, s), 0.018)
        lathe(wood, [(0.05, 0.0), (0.06, 0.015), (0.06, 0.03), (0.03, 0.06), (0.0, 0.07)], 12, OAK, at=(x, 1.945, z))
    emit('turtleCrossing', 'solid', 0, solid, **HARD); emit('turtleCrossing', 'tri-wood', 0, wood, **HARD)


# ------------------------------------------------------------------ small things
def small(emit):
    rng = random.Random(76)
    t = MB()
    tray_shape(t, v3(0, 0, 0))
    lathe(t, [(0.225, 0.026), (0.16, 0.034), (0.0, 0.03)], 24, hexc('#e2cfa0'))      # a bed of sand
    emit('turtleTray', 'solid', 0, t, **HARD)
    e = MB()                                                       # a clutch, for the basket or the hole
    k = 0
    for ring, y in ((14, 0.02), (9, 0.052), (4, 0.082), (1, 0.105)):
        for i in range(ring):
            a = math.tau * i / ring + y * 30
            r = 0.0 if ring == 1 else (0.135, 0.088, 0.042)[(14, 9, 4).index(ring)]
            sphere(e, v3(math.cos(a) * r + rng.uniform(-0.006, 0.006), y + rng.uniform(-0.004, 0.004), math.sin(a) * r), 0.024, shade(hexc('#f6efe0'), rng.uniform(0.93, 1.04)), 10)
            k += 1
        if ring == 14:
            for i in range(6):
                a = math.tau * i / 6
                sphere(e, v3(math.cos(a) * 0.07, 0.022, math.sin(a) * 0.07), 0.024, hexc('#efe6d2'), 8)
    emit('turtleEggs', 'solid', 0, e, sharp_angle=60)
    one = MB()
    sphere(one, v3(0, 0, 0), 0.024, hexc('#f6efe0'), 14)
    emit('turtleEgg', 'solid', 0, one, sharp_angle=60)
    ring = MB()                                                    # the woven collar round a nest, set a little into the sand
    for i in range(26):
        a = math.tau * i / 26
        p = v3(math.cos(a) * 0.33, 0, math.sin(a) * 0.33)
        box(ring, p + UP * 0.1, (0.007, 0.155, 0.014), shade(BAMBOO, rng.uniform(0.75, 1.0)), M=rot_y(-a), ch=0)
    for y in range(5):
        torus(ring, v3(0, 0.025 + 0.045 * y, 0), 0.33, 0.0115, None, 26, 4, cols=[shade(BAMBOO, 1.1 if (i + y) % 2 else 0.75) for i in range(27)])
    torus(ring, v3(0, 0.25, 0), 0.33, 0.015, shade(BAMBOO, 0.8), 30, 6)
    emit('turtleRing', 'solid', 0, ring, **HARD)
    st, fl = MB(), MB()                                            # stake and flag; the flag takes the colour of the nest's age
    pole(st, v3(0, -0.2, 0), v3(0, 0.78, 0), 0.016, shade(BAMBOO, 0.95), 0.013, 7, 0.0, 0.0, 3)
    coil_round(st, v3(0, 0.72, 0), 0.016, 3, 0.005, seg=8, sides=4)
    coil_round(st, v3(0, 0.56, 0), 0.016, 3, 0.005, seg=8, sides=4)
    N = 7
    for side in (1, -1):
        prev = None
        for i in range(N + 1):
            u = i / N
            z = 0.028 * math.sin(u * 4.2) * u
            nx = -0.028 * (math.sin(u * 4.2) + u * 4.2 * math.cos(u * 4.2)) / 0.24
            n = norm(v3(nx, 0, 1)) * side
            hh = 0.085 * (1 - 0.82 * u)
            c = shade(WHITE, 0.95 + 0.05 * math.cos(u * 4.2))
            q = (fl.add(v3(0.012 + 0.24 * u, 0.64 - hh, z + side * 0.001), n, c), fl.add(v3(0.012 + 0.24 * u, 0.64 + hh, z + side * 0.001), n, c))
            if prev:
                fl.quad(*((prev[0], q[0], q[1], prev[1]) if side > 0 else (prev[0], prev[1], q[1], q[0])))
            prev = q
    emit('turtleFlag', 'solid', 0, st, **HARD); emit('turtleFlag', 'paint', 0, fl)
    br = MB()                                                      # a brush with a handle along z
    box(br, v3(0, 0.0, 0), (0.028, 0.011, 0.075), hexc('#b07a45'), ch=0.006)
    tube(br, [v3(0, 0.0, -0.06), v3(0, 0.012, -0.13), v3(0, 0.016, -0.2)], [0.013, 0.011, 0.014], 8, [hexc('#b07a45')] * 3, [Z0] * 3)
    for x in range(5):
        for z in range(11):
            p = v3(-0.021 + 0.0105 * x, -0.008, -0.064 + 0.0128 * z)
            q = p + v3(rng.uniform(-0.004, 0.004), -0.032, rng.uniform(-0.004, 0.004))
            tube(br, [p, q], [0.0042, 0.003], 4, [hexc('#e9dcb8'), hexc('#d6c496')], [Z0] * 2)
    emit('turtleBrush', 'solid', 0, br, **HARD)
    lf = MB()                                                      # a bunch of sea lettuce, held at its root (the origin), hanging down
    for k in range(7):
        a = k * 2.4
        d = v3(math.cos(a), 0, math.sin(a))
        c = mix(hexc('#4f8a3a'), hexc('#8cbf55'), rng.random())
        tube(lf, [v3(0, 0.02, 0), d * 0.02 - UP * 0.03, d * 0.05 - UP * 0.09, d * 0.055 - UP * rng.uniform(0.14, 0.17)], [0.005, 0.02, 0.028, 0.006], 6, [shade(c, 0.7), c, shade(c, 1.1), shade(c, 1.2)], [Z0] * 4, squash=[(1, 1), (1, 0.3), (1, 0.18), (1, 0.3)])
    emit('turtleLeaf', 'solid', 0, lf, sharp_angle=60)


def build_wood_turtles(emit):
    hut(emit); pen(emit); walk(emit); tub(emit); crossing(emit); small(emit)
