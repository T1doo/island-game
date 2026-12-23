"""More sets of 七日滩 (scenery_days.py): the shadow theatre, the fair with its four stalls, the kites and the little sailing boats."""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_axis, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, out
from scenery_camp import BRASS, BRASS_D
from scenery_days import ROUND, CELADON, CREAM, INK, PAPER, SILKS, curve, paper_lantern
from scenery_mountain import GOLD, LACQUER, LACQUER_D
from scenery_newyear import BAMBOO, tiled_roof
from scenery_props import bind
from scenery_tower import beam
from skit import DARK, IRON, ROPE, WARM, WHITE, WOOD_DARK, WOOD_PALE, lathe, rope, sheet, sphere, torus

WHT = hexc('#fff4e2')
SUGAR = hexc('#d9861f')
SUGAR_L = hexc('#f4b84a')


def drape(canvas, x0, x1, z, y1, y0, col, folds=7, gather=0.0, phase=0.0, back=1):
    """A curtain in the plane z, hanging from y1 to y0; `gather` pulls it together at two thirds of its height."""
    def at(u, v):
        pull = gather * math.exp(-((v - 0.62) / 0.24) ** 2) + gather * 0.55 * max(0, v - 0.62)
        x = x0 + (x1 - x0) * u * (1 - pull)
        return v3(x, y1 + (y0 - y1) * v, z + 0.045 * math.sin(u * folds * math.tau + phase) * (0.4 + 0.6 * v))
    sheet(canvas, at, folds * 5, 12, lambda u, v: shade(col, 0.94 + 0.16 * math.sin(u * folds * math.tau + phase + 0.8) - 0.1 * v), wind=lambda u, v: (0.02 * v, phase))


def theatre(emit):
    """The shadow theatre: opening 3.6 x 2.0 with its middle at (0, 2.12, 0.02); the cloth is drawn by ShadowPlay.ts. The
    audience sits at +Z, the player of the puppets stands behind at z = -1.05 on a step 0.3 high."""
    planks, solid, glow, canvas = MB(), MB(), MB(), MB()
    rng = random.Random(9)
    for k in range(11):           # the stage floor
        box(planks, v3(0, 0.27, -1.6 + k * 0.2), (2.6, 0.03, 0.097), shade(WARM, rng.uniform(0.8, 1.0)), ch=0.007)
    for x in (-2.45, -0.8, 0.8, 2.45):
        beam(planks, v3(x, 0.2, -1.68), v3(x, 0.2, 0.48), 0.05, 0.045, DARK)
        for z in (-1.6, 0.4):
            cylinder(planks, v3(x, -0.6, z), v3(x, 0.2, z), 0.07, 0.07, 10, DARK)
    # the apron: carved panels along the front, red with a gilded meander
    box(solid, v3(0, 0.1, 0.5), (2.62, 0.2, 0.03), LACQUER_D, ch=0.01)
    for k in range(7):
        x = (k - 3) * 0.74
        box(solid, v3(x, 0.1, 0.535), (0.33, 0.14, 0.012), LACQUER, ch=0.006)
        for s in (-1, 1):
            box(solid, v3(x, 0.1 + s * 0.12, 0.55), (0.31, 0.009, 0.006), GOLD)
            box(solid, v3(x + s * 0.3, 0.1, 0.55), (0.009, 0.12, 0.006), GOLD)
            for t in (-1, 1):       # clouds at the corners of the panel
                pts = [v3(x + s * (0.22 - 0.09 * q), 0.1 + t * (0.06 + 0.03 * math.sin(q * 6)), 0.552) for q in np.linspace(0, 1, 9)]
                tube(solid, pts, [0.008] * 9, 5, [GOLD] * 9, [(0, 0)] * 9)
        sphere(solid, (x, 0.1, 0.55), 0.045, GOLD, 12, squash=(1, 1, 0.3))
    # four posts, front ones lacquered with gilded rings
    for x in (-2.05, 2.05):
        for z, r in ((0.02, 0.085), (-1.55, 0.065)):
            lathe(solid, [(r * 1.5, 0.3), (r * 1.55, 0.36), (r * 1.1, 0.42), (r, 0.46), (r * 0.95, 3.52)], 16, LACQUER, at=(x, 0, z), cols=[GOLD, GOLD, GOLD, LACQUER_D, LACQUER])
            for y in (0.62, 1.05, 3.2):
                lathe(solid, [(r, y - 0.03), (r * 1.2, y - 0.016), (r * 1.2, y + 0.016), (r, y + 0.03)], 16, GOLD, at=(x, 0, z))
        beam(solid, v3(x, 3.4, -1.7), v3(x, 3.4, 0.2), 0.045, 0.055, LACQUER_D)
    # the frame round the cloth
    for y, h in ((1.03, 0.07), (3.21, 0.07)):
        box(solid, v3(0, y, 0.02), (2.0, h, 0.06), LACQUER, ch=0.014)
        for s in (-1, 1):
            box(solid, v3(0, y + s * (h - 0.012), 0.085), (1.94, 0.008, 0.006), GOLD)
    for s in (-1, 1):
        box(solid, v3(s * 1.88, 2.12, 0.02), (0.07, 1.04, 0.055), LACQUER, ch=0.014)
        box(solid, v3(s * 1.822, 2.12, 0.078), (0.008, 1.02, 0.006), GOLD)
    # what is carved over it: a cloud board with a sun in the middle
    for k in range(-6, 7):
        r = 0.16 - 0.006 * abs(k)
        torus(solid, (k * 0.29, 3.06 - 0.012 * abs(k), 0.1), r * 0.62, 0.014, GOLD if k % 2 else hexc('#e6c870'), 18, 6, M=rot_x(math.pi / 2))
        torus(solid, (k * 0.29, 3.06 - 0.012 * abs(k), 0.105), r * 0.3, 0.011, GOLD, 14, 5, M=rot_x(math.pi / 2))
    box(solid, v3(0, 3.36, 0.06), (1.05, 0.16, 0.028), LACQUER_D, ch=0.01)          # the board with the name (painted in code), 2.0 x 0.26 at z = 0.09
    for s in (-1, 1):
        box(solid, v3(0, 3.36 + s * 0.16, 0.08), (1.08, 0.014, 0.02), GOLD)
        box(solid, v3(s * 1.07, 3.36, 0.08), (0.014, 0.17, 0.02), GOLD)
    # curtains at the sides, a short one along the top, and cloth round the back room
    RED_C, BLUE_C = hexc('#a5262a'), hexc('#24465f')
    for s in (-1, 1):
        drape(canvas, s * 2.0, s * 1.42, 0.17, 3.12, 1.0, RED_C, 4, 0.55, s)
        bind(solid, v3(s * 1.86, 1.78, 0.17), (0, 1, 0), 0.09, 3, 0.012)
        sheet(canvas, lambda u, v, s=s: v3(s * 2.05 + 0.03 * math.sin(u * 22), 3.35 - 2.9 * v, -0.06 - 1.45 * u), 26, 8, lambda u, v: shade(BLUE_C, 0.92 + 0.14 * math.sin(u * 22 + 1)), wind=lambda u, v, s=s: (0.025 * v, s))
    def swag(u, v):
        d = 0.16 + 0.12 * abs(math.sin(u * math.pi * 5))
        return v3(-1.95 + 3.9 * u, 3.15 - d * v, 0.2 + 0.03 * math.sin(u * 60) * v)
    sheet(canvas, swag, 60, 4, lambda u, v: GOLD if v > 0.8 else shade(RED_C, 0.95 + 0.12 * math.sin(u * 60)), flat=True, wind=lambda u, v: (0.012 * v, 2))
    # the roof
    r = MB()
    tiled_roof(r, 4.35, 0.98, 0.0, 0.84, 0.0)
    solid.merge(r, M=np.diag([0.62, 0.8, 1.42]), t=v3(0, 3.5, -0.75))
    for x in (-1.9, -0.95, 0, 0.95, 1.9):
        beam(solid, v3(x, 3.5, -1.95), v3(x, 3.5, 0.45), 0.035, 0.035, LACQUER_D)
    # behind the cloth: the lamp, the rail for the elbows and the line for the puppets that wait (ShadowPlay.ts hangs them there)
    beam(planks, v3(-1.9, 1.0, -0.2), v3(1.9, 1.0, -0.2), 0.07, 0.022, WARM)
    rope(solid, v3(-1.98, 2.62, -1.5), v3(1.98, 2.62, -1.5), 0.06, 0.009, 10, 5)
    lathe(solid, [(0.06, 0), (0.07, 0.015), (0.025, 0.04), (0.022, 0.12), (0.07, 0.16), (0.075, 0.18)], 16, BRASS, at=(0, 1.022, -0.2))
    lathe(glow, [(0.03, 0.18), (0.045, 0.22), (0.03, 0.28), (0.001, 0.36)], 10, hexc('#ffc870'), at=(0, 1.022, -0.2))
    for s in (-1, 1):
        cylinder(solid, v3(s * 2.32, 3.52, 0.42), v3(s * 2.32, 3.28, 0.42), 0.006, 0.006, 5, GOLD)
        paper_lantern(solid, glow, (s * 2.32, 2.98, 0.42), 0.23, hexc('#ff8a4a'))
    # a drum and a gong on their stands beside the stage
    lathe(solid, [(0.24, 0.42), (0.3, 0.55), (0.3, 0.68), (0.24, 0.8)], 22, LACQUER, at=(-3.05, 0, 0.1))
    for y in (0.42, 0.8):
        lathe(solid, [(0.245, y - 0.012), (0.245, y + 0.012), (0, y + 0.012)] if y > 0.5 else [(0, y - 0.012), (0.245, y - 0.012), (0.245, y + 0.012)], 22, CREAM, at=(-3.05, 0, 0.1))
    for k in range(18):
        a = k * math.tau / 18
        for y in (0.45, 0.77):
            sphere(solid, (-3.05 + 0.257 * math.cos(a), y, 0.1 + 0.257 * math.sin(a)), 0.012, GOLD, 5)
    for k in range(4):
        a = k * math.tau / 4 + 0.78
        beam(planks, v3(-3.05 + 0.3 * math.cos(a), -0.2, 0.1 + 0.3 * math.sin(a)), v3(-3.05 + 0.2 * math.cos(a), 0.5, 0.1 + 0.2 * math.sin(a)), 0.02, 0.02, DARK)
    for s in (-1, 1):
        cylinder(solid, v3(3.0 + s * 0.42, -0.4, 0.05), v3(3.0 + s * 0.42, 1.5, 0.05), 0.03, 0.028, 10, LACQUER)
    cylinder(solid, v3(2.5, 1.46, 0.05), v3(3.5, 1.46, 0.05), 0.028, 0.028, 10, LACQUER)
    for s in (-1, 1):
        sphere(solid, (3.0 + s * 0.5, 1.46, 0.05), 0.045, GOLD, 10)
        cylinder(solid, v3(3.0 + s * 0.16, 1.44, 0.05), v3(3.0 + s * 0.16, 1.2, 0.05), 0.005, 0.005, 4, SILKS[0])
    lathe(solid, [(0, 0.03), (0.07, 0.045), (0.09, 0.02), (0.25, 0.012), (0.3, -0.02), (0.31, -0.05), (0.295, -0.05), (0.28, -0.03), (0, -0.01)], 28, BRASS, at=(3.0, 0.96, 0.05), M=rot_x(math.pi / 2), cols=[hexc('#e0bd62'), hexc('#e0bd62'), BRASS_D, BRASS, BRASS, BRASS_D, BRASS_D, BRASS_D, BRASS_D])
    out(emit, 'shadowStage', tri_planks=planks, solid=solid, glow=glow, canvas=canvas)


# ------------------------------------------------------------------ the fair
def stall_frame(planks, solid, canvas, bamboo, glow, cols, seed, w=1.15):
    """A stall 2.3 wide and 1.2 deep: counter top at y = 0.88 with its front edge at z = 0.42, striped awning, a lantern at each front corner."""
    rng = random.Random(seed)
    D, H = 0.42, 0.88
    for s in (-1, 1):
        for z, top in ((0.62, 2.28), (-0.62, 2.62)):
            pts = [v3(s * w, -0.4, z), v3(s * w, 1.2, z), v3(s * w, top, z)]
            tube(bamboo, pts, [0.036, 0.034, 0.03], 9, [shade(BAMBOO, rng.uniform(0.85, 1))] * 3, [(0, 0)] * 3)
            for y in (0.35, 0.8, 1.3, 1.8):
                torus(bamboo, (s * w, y, z), 0.034, 0.005, shade(BAMBOO, 0.7), 10, 4)
        cylinder(bamboo, v3(s * w, 2.68, -0.72), v3(s * w, 2.2, 0.82), 0.026, 0.026, 8, BAMBOO)
        bind(solid, v3(s * w, 2.27, 0.62), (0, 1, 0), 0.034, 4, 0.008)
        bind(solid, v3(s * w, 2.6, -0.62), (0, 1, 0), 0.034, 4, 0.008)
        beam(planks, v3(s * (w - 0.08), H - 0.07, -D), v3(s * (w - 0.08), H - 0.07, D), 0.025, 0.04, DARK)
        for z in (-D + 0.05, D - 0.05):
            beam(planks, v3(s * (w - 0.1), -0.25, z), v3(s * (w - 0.1), H - 0.1, z), 0.03, 0.03, DARK)
    for z, y in ((0.8, 2.21), (-0.7, 2.68)):
        cylinder(bamboo, v3(-w - 0.16, y, z), v3(w + 0.16, y, z), 0.026, 0.024, 8, BAMBOO)
    for k in range(4):
        box(planks, v3(0, H - 0.018, -D + D / 4 + k * D / 2), (w, 0.018, D / 4 - 0.002), shade(WARM, rng.uniform(0.86, 1.04)), ch=0.006)
    n = 14
    for k in range(n):       # boards along the front
        x = -w + 0.08 + (k + 0.5) * (2 * w - 0.16) / n
        box(planks, v3(x, 0.42, D - 0.05), ((w - 0.08) / n - 0.003, 0.4, 0.012), shade(WARM, rng.uniform(0.68, 0.86)), ch=0.004)
    # the awning, striped, hanging over the front in scallops
    def roof(u, v):
        return v3(-w - 0.14 + (2 * w + 0.28) * u, 2.72 + (2.23 - 2.72) * v - 0.05 * math.sin(math.pi * v) - 0.02 * math.sin(math.pi * u * 4) ** 2 * math.sin(math.pi * v), -0.74 + 1.6 * v)
    sheet(canvas, roof, 28, 8, lambda u, v: shade(cols[int(u * 14) % 2], 1.0 - 0.08 * v), flat=True, wind=lambda u, v: (0.02 * math.sin(math.pi * v), seed))
    def valance(u, v):
        return v3(-w - 0.14 + (2 * w + 0.28) * u, 2.23 - (0.13 + 0.09 * abs(math.sin(u * math.pi * 14))) * v, 0.862)
    sheet(canvas, valance, 84, 2, lambda u, v: shade(cols[int(u * 14) % 2], 0.95), flat=True, wind=lambda u, v: (0.05 * v, seed))
    for s in (-1, 1):
        cylinder(solid, v3(s * (w + 0.02), 2.19, 0.88), v3(s * (w + 0.02), 2.04, 0.88), 0.004, 0.004, 4, ROPE)
        paper_lantern(solid, glow, (s * (w + 0.02), 1.9, 0.88), 0.125, PAPER[seed % 5], n=12, m=6)
    # the board with the name, painted in code: 1.5 x 0.32 at (0, 2.42, 0.87)
    box(planks, v3(0, 2.42, 0.84), (0.78, 0.18, 0.016), DARK, ch=0.006)
    for s in (-1, 1):
        cylinder(solid, v3(s * 0.6, 2.6, 0.84), v3(s * 0.6, 2.68, 0.3), 0.005, 0.005, 4, ROPE)


def sugar_shape(solid, M, t, kind):
    """A figure of blown sugar lines on its stick, about 0.2 high; origin where the stick begins."""
    lines = {
        'fish': [[(-0.09, 0.02), (-0.03, 0.06), (0.05, 0.05), (0.09, 0.0), (0.05, -0.05), (-0.03, -0.06), (-0.09, -0.02)], [(-0.09, 0.02), (-0.14, 0.06), (-0.125, 0), (-0.14, -0.06), (-0.09, -0.02)], [(-0.02, 0.055), (0.01, 0), (-0.02, -0.055)], [(0.03, 0.05), (0.0, 0.09), (-0.03, 0.06)]],
        'bird': [[(-0.02, -0.06), (0.05, -0.04), (0.07, 0.03), (0.05, 0.09), (0.09, 0.1), (0.05, 0.13), (0.01, 0.1), (0.02, 0.05), (-0.03, 0.03), (-0.1, 0.08), (-0.13, 0.13), (-0.12, 0.04), (-0.07, -0.03), (-0.02, -0.06)], [(0.0, 0.02), (-0.05, -0.0), (-0.01, -0.03), (0.03, 0.0)], [(-0.1, 0.07), (-0.14, 0.02), (-0.08, 0.0)]],
        'rabbit': [[(0.0, -0.07), (0.06, -0.05), (0.07, 0.01), (0.04, 0.05), (0.05, 0.13), (0.02, 0.14), (0.01, 0.06), (-0.01, 0.06), (-0.02, 0.14), (-0.05, 0.13), (-0.04, 0.05), (-0.07, 0.01), (-0.06, -0.05), (0.0, -0.07)], [(-0.03, 0.01), (0, -0.015), (0.03, 0.01)], [(-0.02, -0.03), (0, -0.04), (0.02, -0.03)]],
    }[kind]
    cylinder(solid, t + M @ v3(0, -0.17, 0), t + M @ v3(0, 0.1, 0), 0.0035, 0.003, 5, BAMBOO)
    for ln in lines:
        pts = [t + M @ v3(x, y + 0.07, 0.004) for x, y in ln]
        pts = curve(pts, 4)
        tube(solid, pts, [0.0045 + 0.001 * math.sin(i * 1.7) for i in range(len(pts))], 5, [mix(SUGAR, SUGAR_L, 0.5 + 0.5 * math.sin(i * 0.9)) for i in range(len(pts))], [(0, 0)] * len(pts))


def fair(emit):
    MIX = [((hexc('#c8402f'), CREAM), 1), ((hexc('#2f7f8f'), CREAM), 2), ((hexc('#d99a2c'), CREAM), 3), ((hexc('#5c8a45'), CREAM), 4)]
    # ---- sugar pictures: marble slab at (0.2, 0.89, 0.1), copper pan over coals, a straw post with figures
    P, S, C, B, G = MB(), MB(), MB(), MB(), MB()
    stall_frame(P, S, C, B, G, *MIX[0])
    box(S, v3(0.15, 0.905, 0.12), (0.34, 0.022, 0.24), hexc('#e9e4dc'), ch=0.008)
    for s in (-1, 1):
        box(S, v3(0.15, 0.9, 0.12 + s * 0.25), (0.365, 0.026, 0.012), WOOD_DARK)
        box(S, v3(0.15 + s * 0.35, 0.9, 0.12), (0.012, 0.026, 0.24), WOOD_DARK)
    at = (0.82, 0.88, 0.05)
    lathe(S, [(0.13, 0), (0.15, 0.05), (0.16, 0.12), (0.15, 0.13), (0.13, 0.1), (0, 0.1)], 18, hexc('#7a4a34'), at=at)
    lathe(G, [(0.11, 0.105), (0.05, 0.12), (0, 0.122)], 12, hexc('#ff7a2c'), at=at)
    lathe(S, [(0.02, 0.15), (0.1, 0.155), (0.125, 0.2), (0.132, 0.202), (0.12, 0.185), (0, 0.183)], 20, hexc('#c8733a'), at=at, cols=[hexc('#7a4a2c'), hexc('#a85f30'), hexc('#d07c42'), hexc('#e09a5a'), SUGAR_L, SUGAR])
    beam(P, v3(0.9, 1.07, 0.12), v3(1.06, 1.1, 0.34), 0.012, 0.01, DARK)
    lathe(S, [(0.028, 0), (0.034, 0.02), (0.02, 0.02), (0, 0.018)], 12, BRASS, at=(0.62, 0.905, 0.27))
    beam(S, v3(0.62, 0.92, 0.27), v3(0.48, 0.94, 0.36), 0.005, 0.003, BRASS_D)
    J = v3(-0.72, 0.88, 0.05)
    lathe(S, [(0.07, 0), (0.075, 0.3), (0.05, 0.34), (0, 0.35)], 14, hexc('#cfa95c'), at=tuple(J))
    for y in (0.06, 0.16, 0.26):
        torus(S, tuple(J + UP * y), 0.076, 0.007, hexc('#8a6a34'), 16, 5)
    kinds = ['fish', 'bird', 'rabbit']
    for k in range(6):
        a = 0.2 + k * 0.55
        sugar_shape(S, rot_y(0.5 * math.sin(k * 2.1)) @ rot_z(0.38 * math.cos(a)), J + v3(0.15 * math.cos(a), 0.47 + 0.13 * (k % 2), 0.05 + 0.1 * math.sin(a)), kinds[k % 3])
    out(emit, 'fairSugar', tri_planks=P, solid=S, canvas=C, tri_bamboo=B, glow=G)
    # ---- pinwheels: a lattice behind the counter; the wheels themselves are put in by code at WHEELS
    P, S, C, B, G = MB(), MB(), MB(), MB(), MB()
    stall_frame(P, S, C, B, G, *MIX[1])
    for x in np.linspace(-0.92, 0.92, 6):
        cylinder(B, v3(x, 0.86, -0.36), v3(x, 2.3, -0.36), 0.012, 0.011, 6, BAMBOO)
    for y in (1.1, 1.5, 1.9, 2.25):
        cylinder(B, v3(-0.98, y, -0.345), v3(0.98, y, -0.345), 0.012, 0.012, 6, BAMBOO)
    for j, x in enumerate((-0.6, 0.0, 0.6)):      # drums of folded paper, scissors and pots of glue on the counter
        for k in range(5):
            box(S, v3(x, 0.886 + 0.008 * k, 0.12), (0.13, 0.004, 0.1), shade(SILKS[(j * 2 + k) % 7], 1.05), M=rot_y(0.12 * k - 0.2))
    lathe(S, [(0.05, 0), (0.06, 0.08), (0.05, 0.1), (0.045, 0.02), (0, 0.02)], 14, CELADON, at=(0.95, 0.88, 0.15))
    for k in range(5):
        cylinder(B, v3(0.95 + 0.012 * k - 0.024, 0.9, 0.15), v3(0.95 + 0.04 * k - 0.08, 1.24, 0.13), 0.005, 0.005, 5, BAMBOO)
    out(emit, 'fairWheels', tri_planks=P, solid=S, canvas=C, tri_bamboo=B, glow=G)
    # ---- masks and drums on sticks
    P, S, C, B, G = MB(), MB(), MB(), MB(), MB()
    stall_frame(P, S, C, B, G, *MIX[2])
    for y in (1.3, 1.78, 2.22):
        cylinder(B, v3(-1.1, y, -0.42), v3(1.1, y, -0.42), 0.014, 0.014, 6, BAMBOO)
    for j in range(10):
        c = v3(-0.88 + 0.44 * (j % 5), 1.7 if j < 5 else 1.22, -0.36)
        mask(S, c, j)
    for k in range(4):         # rattle drums in a pot
        at = v3(-0.5 + 0.34 * k, 0.88, 0.1)
        cylinder(S, at, at + v3(0.05, 0.02, 0.2), 0.008, 0.008, 6, SILKS[k])
        c = at + v3(0, 0.05, -0.04)
        lathe(S, [(0.0, -0.025), (0.055, -0.025), (0.062, 0), (0.055, 0.025), (0, 0.025)], 16, SILKS[(k + 3) % 7], at=tuple(c), M=rot_x(0.2), cols=[CREAM, CREAM, SILKS[(k + 3) % 7], CREAM, CREAM])
        for s in (-1, 1):
            cylinder(S, c + v3(s * 0.06, 0, 0), c + v3(s * 0.11, -0.03, 0.03), 0.002, 0.002, 4, ROPE)
            sphere(S, tuple(c + v3(s * 0.11, -0.035, 0.03)), 0.01, GOLD, 6)
    out(emit, 'fairMasks', tri_planks=P, canvas=C, tri_bamboo=B, glow=G)
    emit('fairMasks', 'solid', 0, S, **ROUND)
    # ---- candied fruit on sticks, stuck into bundles of straw
    P, S, C, B, G = MB(), MB(), MB(), MB(), MB()
    stall_frame(P, S, C, B, G, *MIX[3])
    for x in (-0.62, 0.62):
        lathe(S, [(0.05, 0), (0.1, 0.02), (0.1, 0.5), (0.06, 0.56), (0, 0.57)], 16, hexc('#d3ae62'), at=(x, 0.88, 0.0))
        for y in (0.08, 0.22, 0.36, 0.5):
            torus(S, (x, 0.88 + y, 0), 0.101, 0.008, hexc('#8a6a34'), 16, 5)
        for k in range(13):
            a, y = k * 2.4, 1.0 + 0.033 * k
            d = norm(v3(math.cos(a), 0.62, math.sin(a)))
            candied(S, v3(x, y, 0) + d * 0.1, d, k)
    lathe(S, [(0.12, 0), (0.15, 0.06), (0.16, 0.1), (0.14, 0.09), (0, 0.07)], 18, hexc('#b98f56'), at=(0, 0.88, 0.1))
    rng = random.Random(3)
    for k in range(26):
        a, q = rng.uniform(0, 6.28), 0.12 * math.sqrt(rng.random())
        sphere(S, (q * math.cos(a), 0.96 + 0.05 * (1 - q / 0.12), 0.1 + q * math.sin(a)), 0.024, shade(hexc('#c8232c'), rng.uniform(0.85, 1.15)), 8)
    out(emit, 'fairFruit', tri_planks=P, canvas=C, tri_bamboo=B, glow=G)
    emit('fairFruit', 'solid', 0, S, **ROUND)
    # in the hand: a stick held at the origin, on which code threads the fruit every 0.047 from 0.05 up
    one, ball = MB(), MB()
    cylinder(one, v3(0, -0.12, 0), v3(0, 0.35, 0), 0.0034, 0.0028, 6, BAMBOO)
    emit('candyStick', 'solid', 0, one, **HARD)
    sphere(ball, (0, 0, 0), 0.0245, hexc('#cf2430'), 14, col_top=hexc('#ff7a6a'))
    sphere(ball, (0, 0.021, 0), 0.008, hexc('#f0b04a'), 7)
    for k in range(5):         # sesame, and a bead of sugar that ran down
        a = k * 1.3
        sphere(ball, (0.0235 * math.cos(a), 0.006 * math.sin(k * 2.3), 0.0235 * math.sin(a)), 0.0026, CREAM, 5)
    emit('candyFruit', 'solid', 0, ball, **ROUND)
    for j in range(5):         # the masks one by one, worn at the side of the head
        big, m = MB(), MB()
        mask(big, v3(0, 0, 0), j)
        m.merge(big, M=np.eye(3) * 0.62)
        emit('dayMask%d' % j, 'solid', 0, m, **ROUND)
    # ---- the pinwheel: stick held at the origin, hub at (0, 0.5, 0.03); `pinVanes` turns about Z round the hub
    st, vane = MB(), MB()
    cylinder(st, v3(0, -0.14, 0), v3(0, 0.52, 0), 0.0055, 0.0055, 7, BAMBOO)
    sphere(st, (0, 0.52, 0), 0.009, BAMBOO, 6)
    cylinder(st, v3(0, 0.5, 0), v3(0, 0.5, 0.05), 0.003, 0.003, 5, BRASS)
    emit('pinStick', 'solid', 0, st, **HARD)
    for k in range(8):
        a = k * math.tau / 8
        c1, c2 = SILKS[k % 7], mix(SILKS[k % 7], (1, 0.95, 0.85), 0.45)
        M = rot_z(a)
        def blade(u, v, M=M):            # curls from the hub out and back
            r = 0.02 + 0.15 * u
            w = 0.05 * math.sin(math.pi * min(1, 0.12 + 0.88 * u)) ** 0.8
            return M @ v3(r, (v - 0.35) * 2 * w, 0.032 * math.sin(v * 2.6) * u ** 0.6 - 0.008)
        for flip in (False, True):
            sheet(vane, lambda u, v, flip=flip: blade(u, v) + v3(0, 0, -0.0006 if flip else 0), 6, 4, lambda u, v, c1=c1, c2=c2: c2 if v > 0.6 else c1, flip=flip, flat=True)
    sphere(vane, (0, 0, 0.012), 0.017, GOLD, 10, squash=(1, 1, 0.6))
    emit('pinVanes', 'solid', 0, vane)


def candied(S, p, d, k, n=5):
    p, d = np.array(p, dtype=float), np.array(d, dtype=float)
    cylinder(S, p - d * 0.12, p + d * (0.05 * n + 0.05), 0.0032, 0.003, 5, BAMBOO)
    for i in range(n):
        c = p + d * (0.05 + 0.047 * i)
        sphere(S, tuple(c), 0.0255 - 0.0012 * i, shade(hexc('#cf2430'), 0.9 + 0.07 * ((i + k) % 3)), 9, col_top=hexc('#ff7a6a'))
        sphere(S, tuple(c + d * 0.022), 0.008, hexc('#f0b04a'), 5)


def mask(S, c, j):
    """A papier-mâché mask 0.3 high, looking to +Z: rabbit, tiger, fish, fox, sun."""
    kind, base = j % 5, [hexc('#f7f1e6'), hexc('#e9962c'), hexc('#d8462f'), hexc('#f3ede0'), hexc('#e6b52e')][j % 5]
    if j >= 5:
        base = [hexc('#f2c9d0'), hexc('#f4efe2'), hexc('#2f7f9b'), hexc('#c9572c'), hexc('#d8452f')][kind]
    R = 0.115
    n, m = 18, 7
    def face(p):
        x, y = p[0] / R, p[1] / R
        if kind == 1 and abs(math.sin((abs(x) * 1.2 + y * 0.6) * 6.5)) > 0.86 and abs(x) > 0.35:
            return INK
        if kind == 2 and abs(math.sin(y * 9 + 3 * abs(x))) > 0.9:
            return shade(base, 1.25)
        if (abs(x) - 0.62) ** 2 + (y + 0.3) ** 2 < 0.035 and kind in (0, 3):
            return hexc('#ef9aa0')
        return base
    rows = []
    for i in range(m + 1):
        t = math.pi / 2 * i / m
        row = []
        for k in range(n):
            a = k * math.tau / n
            d = v3(math.sin(t) * math.cos(a), math.sin(t) * math.sin(a) * 1.16, math.cos(t) * 0.55)
            p = d * R
            row.append(S.add(c + p, norm(d), face(p)))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for k in range(n):
            S.quad(a[k], b[k], b[(k + 1) % n], a[(k + 1) % n])
    for s in (-1, 1):
        sphere(S, tuple(c + v3(s * 0.045, 0.02, 0.052)), 0.021, INK, 9, squash=(1.15, 0.8, 0.4))
        sphere(S, tuple(c + v3(s * 0.045, 0.026, 0.06)), 0.006, WHITE, 5)
        if kind == 0:
            sphere(S, tuple(c + v3(s * 0.045, 0.19, 0)), 0.075, base, 11, squash=(0.36, 1.15, 0.24))
            sphere(S, tuple(c + v3(s * 0.045, 0.19, 0.012)), 0.055, hexc('#ef9aa0'), 9, squash=(0.3, 1.15, 0.2))
        elif kind in (1, 3):
            cylinder(S, c + v3(s * 0.065, 0.085, 0.005), c + v3(s * 0.095, 0.185, 0.0), 0.04, 0.004, 9, base)
            cylinder(S, c + v3(s * 0.067, 0.09, 0.018), c + v3(s * 0.092, 0.16, 0.012), 0.022, 0.002, 7, INK if kind == 3 else hexc('#f4d9b0'))
        elif kind == 2:
            for q in range(3):
                sphere(S, tuple(c + v3(s * (0.13 + 0.012 * q), 0.05 - 0.05 * q, -0.005)), 0.04, shade(base, 1.15), 8, squash=(1.1, 0.45, 0.2))
    if kind == 4:
        for k in range(14):
            a = k * math.tau / 14
            d = v3(math.cos(a), math.sin(a) * 1.1, 0)
            cylinder(S, c + d * R * 0.98, c + d * R * (1.5 if k % 2 else 1.32), 0.02, 0.002, 6, SILKS[(k % 2) * 2])
    sphere(S, tuple(c + v3(0, -0.022, 0.065)), 0.014, hexc('#c4372a') if kind != 4 else hexc('#c97a1c'), 8, squash=(1.2, 0.8, 0.8))
    pts = [c + v3(0.045 * t, -0.056 - 0.014 * (1 - t * t), 0.057 - 0.004 * t * t) for t in np.linspace(-1, 1, 7)]
    tube(S, pts, [0.004] * 7, 5, [hexc('#a02a24')] * 7, [(0, 0)] * 7)


# ------------------------------------------------------------------ kites
def blob(cv, outline, col, rings=6, at=(0, 0, 0), bulge=0.0, windy=0.0, phase=0.0):
    """A star-shaped piece of silk: outline(a) gives its reach in the direction a; col(r, a) with r from 0 to 1."""
    n = 40
    sheet(cv, lambda u, v: v3(at[0], at[1], at[2]) + v3(*[outline(u * math.tau) * v * q for q in (math.cos(u * math.tau), math.sin(u * math.tau))], bulge * (1 - v * v)), n, rings, lambda u, v: col(v, u * math.tau), flat=True, wind=lambda u, v: (windy * v, phase))


def spar(solid, a, b, r=0.006):
    cylinder(solid, v3(*a), v3(*b), r, r * 0.8, 5, shade(BAMBOO, 0.8))


def ribbon(cv, p, d, L, w, c0, c1, phase=0.0, n=10):
    """A streamer from p along d, loose in the wind."""
    p, d = np.array(p, dtype=float), norm(np.array(d, dtype=float))
    side = norm(np.cross(d, v3(0, 0, 1)))
    sheet(cv, lambda u, v: p + d * L * v + side * ((u - 0.5) * w * (1 - 0.6 * v) + 0.05 * L * math.sin(v * 7 + phase) * v) + v3(0, 0, -0.18 * L * v * v), 2, n, lambda u, v: mix(c0, c1, v), wind=lambda u, v: (0.22 * v * v, phase))


def kites(emit):
    """Figure kites about 2 m across, seen from +Z (where the line goes), up is +Y."""
    # koi
    C, S = MB(), MB()
    RED_K = hexc('#e2452c')
    def body(a):
        x, y = math.cos(a), math.sin(a)
        return 1 / math.sqrt((x / 0.34) ** 2 + (y / 0.78) ** 2)
    def scales(r, a):
        x, y = r * body(a) * math.cos(a), r * body(a) * math.sin(a)
        if y > 0.5:
            return RED_K if abs(x) > 0.06 else WHT
        return RED_K if (math.sin(y * 22 + (int(x * 14 + 50) % 2) * 1.6) > 0.1) != (abs(x) > 0.2) else (WHT if math.sin(y * 5 + x * 3) > -0.3 else hexc('#f0a03c'))
    blob(C, body, scales, 9, bulge=0.12)
    for s in (-1, 1):
        sheet(C, lambda u, v, s=s: v3(s * (0.28 + 0.5 * v), 0.25 - 0.12 * v - 0.42 * u * (0.35 + 0.65 * v), 0.02), 8, 6, lambda u, v: WHT if int(u * 8) % 2 else hexc('#f0a03c'), flat=True, wind=lambda u, v, s=s: (0.08 * v, s))
        sheet(C, lambda u, v, s=s: v3(s * (0.05 + (0.1 + 0.45 * v) * u), -0.72 - 0.85 * v + 0.22 * u * v, 0), 6, 10, lambda u, v: RED_K if int(v * 10) % 3 else WHT, flat=True, wind=lambda u, v, s=s: (0.16 * v, s))
        lathe(S, [(0.085, 0), (0.08, 0.02), (0.045, 0.028), (0, 0.032)], 16, WHT, at=(s * 0.15, 0.52, 0.085), M=rot_x(math.pi / 2), cols=[WHT, WHT, INK, INK])
        spar(S, (0, 0.2, 0.04), (s * 0.78, 0.13, 0.01))
    spar(S, (0, -0.75, 0), (0, 0.78, 0))
    out(emit, 'kiteKoi', canvas=C, solid=S)
    # butterfly
    C, S = MB(), MB()
    for s in (-1, 1):
        def wing(a, s=s):
            b = a if s > 0 else math.pi - a
            return 0.72 * (0.74 + 0.26 * math.cos(2 * (b - 0.62))) * (1 + 0.035 * math.sin(9 * b))
        def dye(r, a, s=s):
            b = (a if s > 0 else math.pi - a) % math.tau
            if r > 0.86: return hexc('#1d2440') if int(b * 9) % 3 else hexc('#f6e7b0')
            if 0.55 < r < 0.78 and abs(math.sin(b * 4)) > 0.8: return hexc('#f3c53c')
            return mix(hexc('#2fb4c8'), hexc('#3a57c0'), r) if r > 0.3 else hexc('#7ce0d8')
        blob(C, wing, dye, 8, at=(s * 0.52, 0.22, 0.0), windy=0.03, phase=s)
        blob(C, lambda a: 0.42 * (1 + 0.12 * math.cos(3 * a)), lambda r, a: hexc('#1d2440') if r > 0.84 else (hexc('#f08a3c') if 0.4 < r < 0.62 else hexc('#3a78c8')), 7, at=(s * 0.38, -0.52, -0.02), windy=0.05, phase=s + 2)
        ribbon(C, (s * 0.48, -0.86, 0), (s * 0.25, -1, 0), 1.3, 0.11, hexc('#2fb4c8'), hexc('#f3c53c'), s)
        tube(S, [v3(0, 0.62, 0.03), v3(s * 0.1, 0.85, 0.05), v3(s * 0.24, 0.98, 0.05)], [0.012, 0.009, 0.014], 5, [INK] * 3, [(0, 0)] * 3)
        spar(S, (0, 0, 0.0), (s * 1.12, 0.62, 0))
    sphere(S, (0, 0, 0.03), 0.075, hexc('#1d2440'), 12, squash=(1, 7.5, 1))
    sphere(S, (0, 0.6, 0.05), 0.1, hexc('#2a3560'), 12)
    out(emit, 'kiteButterfly', canvas=C, solid=S)
    # octopus
    C, S = MB(), MB()
    PK, PKD = hexc('#ef6a7a'), hexc('#a8326a')
    blob(C, lambda a: 0.62 * (1 + 0.14 * math.sin(a)), lambda r, a: PKD if r > 0.92 else (hexc('#ffc0b4') if math.sin(a * 7 + r * 9) > 0.86 and r > 0.35 else mix(hexc('#ff9a94'), PK, r)), 8, at=(0, 0.35, 0), bulge=0.16)
    for k in range(8):
        x = -0.49 + 0.14 * k
        ribbon(C, (x, -0.1, 0), (x * 0.9, -1.0, 0), 1.9 - 0.25 * abs(k - 3.5) / 3.5, 0.17, PK, (hexc('#f3c53c'), PKD)[k % 2], k * 1.1, 14)
    for s in (-1, 1):
        lathe(S, [(0.15, 0), (0.14, 0.025), (0.075, 0.035), (0, 0.04)], 18, WHT, at=(s * 0.23, 0.42, 0.11), M=rot_x(math.pi / 2), cols=[WHT, WHT, INK, INK])
        sphere(S, (s * 0.21, 0.46, 0.155), 0.022, WHT, 6)
    tube(S, [v3(0.12 * t, 0.17 - 0.05 * (1 - t * t), 0.12) for t in np.linspace(-1, 1, 7)], [0.014] * 7, 5, [PKD] * 7, [(0, 0)] * 7)
    spar(S, (0, -0.2, 0), (0, 1.02, 0)); spar(S, (-0.62, 0.35, 0), (0.62, 0.35, 0))
    out(emit, 'kiteOctopus', canvas=C, solid=S)
    # the head of the dragon, and one of the discs that follow it
    C, S = MB(), MB()
    GRN, GLD, RD = hexc('#2f9a6a'), hexc('#f0b93a'), hexc('#d8392c')
    blob(C, lambda a: 0.5 * (1 + 0.1 * math.cos(2 * a) + 0.03 * math.sin(11 * a)), lambda r, a: GLD if r > 0.88 else (mix(GRN, hexc('#1f6b52'), r) if int(a * 6 + r * 6) % 2 else GRN), 8, bulge=0.2)
    blob(C, lambda a: 0.27 * (1 + 0.15 * math.cos(2 * a)), lambda r, a: RD if r > 0.8 else hexc('#ffe3a0'), 5, at=(0, -0.17, 0.12), bulge=0.12)
    for s in (-1, 1):
        lathe(S, [(0.1, 0), (0.095, 0.03), (0.045, 0.05), (0, 0.054)], 16, WHT, at=(s * 0.2, 0.17, 0.14), M=rot_x(math.pi / 2), cols=[WHT, WHT, INK, INK])
        tube(S, curve([v3(s * 0.14, 0.38, 0.05), v3(s * 0.26, 0.62, 0), v3(s * 0.2, 0.86, -0.06), v3(s * 0.36, 1.0, -0.1)], 5), [0.035 - 0.0018 * i for i in range(16)], 7, [GLD] * 16, [(0, 0)] * 16)
        tube(S, [v3(s * 0.12, -0.12, 0.24), v3(s * 0.4, -0.06, 0.26), v3(s * 0.66, -0.28, 0.18), v3(s * 0.78, -0.2, 0.12)], [0.016, 0.014, 0.01, 0.004], 5, [RD] * 4, [(0, 0)] * 4)
        sphere(S, (s * 0.07, -0.12, 0.25), 0.03, RD, 8)
        for q in range(4):       # mane
            ribbon(C, (s * 0.44, 0.24 - 0.17 * q, -0.02), (s * 1, 0.25 - 0.25 * q, 0), 0.62, 0.12, RD, GLD, q + s, 6)
        for q in range(2):
            cylinder(S, v3(s * (0.07 + 0.08 * q), -0.27, 0.22), v3(s * (0.07 + 0.08 * q), -0.36, 0.23), 0.018, 0.002, 6, WHT)
    sheet(C, lambda u, v: v3((u - 0.5) * 0.12, -0.3 - 0.4 * v, 0.2 - 0.05 * v), 2, 5, lambda u, v: RD, wind=lambda u, v: (0.1 * v, 1))
    out(emit, 'kiteDragon', canvas=C, solid=S)
    C, S = MB(), MB()
    blob(C, lambda a: 0.27, lambda r, a: GLD if r > 0.84 else (GRN if (int(a / math.tau * 12) + int(r * 5)) % 2 else hexc('#8fd07a')), 5)
    for s in (-1, 1):
        cylinder(S, v3(s * 0.26, 0, 0), v3(s * 0.62, 0.05, 0), 0.006, 0.004, 5, BAMBOO)
        ribbon(C, (s * 0.62, 0.05, 0), (s * 0.3, -1, 0), 0.24, 0.1, RD, GLD, s, 3)
    out(emit, 'dragonDisc', canvas=C, solid=S)
    # the stand for the kites, 3.4 wide, and a stake with a wound line for those that fly by themselves
    B, S, P = MB(), MB(), MB()
    for s in (-1, 1):
        for z in (-1, 1):
            cylinder(B, v3(s * 1.7, -0.3, z * 0.55), v3(s * 1.62, 2.35, 0), 0.036, 0.03, 9, BAMBOO)
        bind(S, v3(s * 1.625, 2.2, 0), (0, 1, 0), 0.05, 5, 0.01)
        cylinder(B, v3(s * 1.69, 0.5, -0.45), v3(s * 1.69, 0.5, 0.45), 0.022, 0.022, 7, BAMBOO)
    for y, z in ((2.26, 0), (0.5, 0.43), (0.5, -0.43)):
        cylinder(B, v3(-1.8, y, z), v3(1.8, y, z), 0.032, 0.03, 9, BAMBOO)
    for k in range(5):
        box(P, v3(0, 0.525, -0.36 + 0.18 * k), (1.66, 0.014, 0.08), shade(WARM, 0.85 + 0.05 * (k % 3)), ch=0.005)
    for k in range(5):           # reels waiting on the shelf
        x = -1.2 + 0.6 * k
        for q in (-0.07, 0.07):
            lathe(S, [(0, -0.006), (0.075, -0.006), (0.078, 0), (0.075, 0.006), (0, 0.006)], 16, SILKS[k], at=(x + q, 0.62, 0.05), M=rot_z(math.pi / 2))
        cylinder(S, v3(x - 0.07, 0.62, 0.05), v3(x + 0.07, 0.62, 0.05), 0.045, 0.045, 12, CREAM)
        cylinder(S, v3(x - 0.15, 0.62, 0.05), v3(x + 0.15, 0.62, 0.05), 0.012, 0.012, 7, WOOD_DARK)
    out(emit, 'kiteStand', tri_bamboo=B, solid=S, tri_planks=P)
    P, S = MB(), MB()
    cylinder(P, v3(0, -0.4, 0), v3(0, 0.62, 0), 0.045, 0.04, 9, DARK)
    for k in range(7):
        torus(S, (0, 0.36 + 0.022 * k, 0), 0.05 + 0.006 * math.sin(k), 0.011, CREAM, 12, 5)
    out(emit, 'kiteStake', tri_planks=P, solid=S)


# ------------------------------------------------------------------ the little boats
def boats(emit):
    """A sailing boat 0.86 long to be let go in the shallows: bow at +Z, waterline at y = 0; hull and pennant take the tint."""
    paint, solid, cloth = MB(), MB(), MB()
    L, W = 0.43, 0.125
    def hull(u, v):              # u along, v round from gunwale to gunwale
        z = -L * 0.92 + 1.9 * L * u
        w = W * (math.sin(math.pi * min(1, 0.22 + 0.78 * u)) ** 0.62 if u < 0.999 else 0.03)
        top = 0.075 + 0.05 * (2 * u - 1) ** 2 + (0.02 if u > 0.8 else 0)
        a = math.pi * v
        return v3(w * math.cos(a), top - (top + 0.07) * math.sin(a) ** 0.8, z + 0.04 * math.sin(a) * (1 - 2 * u) * 0.6)
    sheet(paint, hull, 22, 12, lambda u, v: shade(WHITE, 0.55) if abs(v - 0.5) < 0.18 else ((1, 1, 1) if abs(v - 0.5) < 0.4 else (0.96, 0.9, 0.78)), flat=True)
    sheet(paint, hull, 22, 12, lambda u, v: (0.5, 0.42, 0.34), flip=True)
    def deck(u, v):
        e, f = hull(0.03 + 0.95 * u, 0.0), hull(0.03 + 0.95 * u, 1.0)
        return e + (f - e) * v - UP * 0.012 + UP * 0.012 * math.sin(math.pi * v)
    sheet(solid, deck, 14, 6, lambda u, v: shade(WOOD_PALE, 0.95 if int(v * 6) % 2 else 1.05), flat=True, flip=False)
    sheet(solid, deck, 14, 1, WOOD_PALE, flip=True)
    box(solid, v3(0, 0.088, -0.13), (0.045, 0.022, 0.07), hexc('#8a5a34'), ch=0.006)
    cylinder(solid, v3(0, 0.06, 0.05), v3(0, 0.86, 0.02), 0.0085, 0.005, 7, WOOD_PALE)
    cylinder(solid, v3(0, 0.17, 0.04), v3(0, 0.15, -0.36), 0.006, 0.005, 6, WOOD_PALE)
    cylinder(solid, v3(0, 0.1, 0.37), v3(0, 0.13, 0.52), 0.007, 0.004, 6, WOOD_PALE)
    for (a, b) in ((v3(0, 0.84, 0.02), v3(0, 0.13, 0.51)), (v3(0, 0.84, 0.02), v3(0, 0.11, -0.38)), (v3(0, 0.7, 0.025), v3(0.115, 0.09, 0.0)), (v3(0, 0.7, 0.025), v3(-0.115, 0.09, 0.0))):
        cylinder(solid, a, b, 0.0014, 0.0014, 3, ROPE)
    def sail(u, v):              # main: luff on the mast, foot on the boom
        return v3(0.05 * math.sin(math.pi * u) * (1 - v), 0.18 + 0.64 * v, 0.028 - 0.37 * u * (1 - v) ** 0.9 - 0.02 * u)
    sheet(cloth, sail, 8, 10, lambda u, v: (1, 1, 1) if 0.35 < v < 0.52 else (1.0, 0.98, 0.94), wind=lambda u, v: (0.006 * u, 0))
    def jib(u, v):
        a, b = v3(0, 0.14, 0.49), v3(0, 0.76, 0.05)
        luff = a + (b - a) * v
        leech = v3(0, 0.17, 0.06) + (b - v3(0, 0.17, 0.06)) * v
        return luff + (leech - luff) * u + v3(0.04 * math.sin(math.pi * u) * (1 - v), 0, 0)
    sheet(cloth, jib, 6, 8, lambda u, v: (1, 1, 1), wind=lambda u, v: (0.005, 1))
    out(emit, 'toyBoat', paint=paint, solid=solid, cloth=cloth)
    # the rack for six of them on the sand: three tiers of chocks; boats lie along X at (-0.62 / 0.62, y 0.42 / 0.98 / 1.54)
    P, S = MB(), MB()
    for x in (-1.15, 0.0, 1.15):
        for z in (-0.17, 0.17):
            beam(P, v3(x, -0.3, z), v3(x, 1.72, z), 0.028, 0.028, DARK)
        for y in (0.3, 0.86, 1.42):
            beam(P, v3(x, y, -0.24), v3(x, y, 0.24), 0.022, 0.026, WARM)
    for y in (0.3, 0.86, 1.42):
        for z in (-0.1, 0.1):
            beam(P, v3(-1.25, y + 0.03, z), v3(1.25, y + 0.03, z), 0.02, 0.014, shade(WARM, 0.9))
    out(emit, 'toyRack', tri_planks=P, solid=S)
    # start and finish: a pole in the water with a big chequered or red flag, a pair makes a gate
    B, C, S = MB(), MB(), MB()
    pts = curve([v3(0, -1.6, 0), v3(0, 0.8, 0), v3(0.02, 2.0, 0), v3(0.08, 2.9, 0)], 5)
    tube(B, pts, [0.034 - 0.0009 * i for i in range(len(pts))], 9, [BAMBOO] * len(pts), [(0, 0)] * len(pts))
    sheet(C, lambda u, v: v3(0.07 + 0.95 * u, 2.8 - 0.62 * v - 0.08 * u, 0.05 * math.sin(u * 6)), 8, 6, lambda u, v: INK if (int(u * 8) + int(v * 6)) % 2 else WHT, flat=True, wind=lambda u, v: (0.16 * u, 0.5))
    lathe(S, [(0, 0), (0.17, 0.0), (0.2, 0.08), (0.17, 0.16), (0, 0.16)], 16, SILKS[0], at=(0, -0.06, 0), cols=[SILKS[0], SILKS[0], CREAM, SILKS[0], SILKS[0]])
    out(emit, 'raceFlag', tri_bamboo=B, canvas=C, solid=S)
    # a palm-leaf fan for the wind: held at the origin, blade upwards
    F, H = MB(), MB()
    cylinder(H, v3(0, -0.12, 0), v3(0, 0.16, 0), 0.011, 0.009, 8, BAMBOO)
    for flip in (False, True):
        sheet(H, lambda u, v, flip=flip: v3(math.sin((u - 0.5) * 2.9) * 0.24 * v ** 0.7, 0.13 + 0.26 * v * math.cos((u - 0.5) * 1.5), (0.006 if int(u * 24) % 2 else -0.006) * v + (-0.002 if flip else 0)), 24, 4, lambda u, v: shade(hexc('#d9c27a'), 0.9 + 0.12 * (int(u * 24) % 2)) if v < 0.86 else hexc('#a8412c'), flip=flip, flat=True)
    emit('dayFan', 'solid', 0, H, **HARD)


def build_days2(emit):
    theatre(emit)
    fair(emit)
    kites(emit)
    boats(emit)
