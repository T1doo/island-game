"""Mountain set pieces: the hexagonal pavilion, watchtower, stone lanterns, statues, rock landmarks, shrine, camp, bamboo.

Part kinds are listed in scenery_beach.py. All models face +Z with the origin on the ground in the middle.
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, fnoise, hexc, mix, norm, rock, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, out
from skit import (DARK, IRON, PAINT_WHITE, RED, ROPE, WARM, WHITE, WOOD, WOOD_DARK, WOOD_PALE, YELLOW, cone, lashing, lathe, no_veins, post, rope, sheet,
                  shingle_roof, sphere, torus)

GRANITE = (0.74, 0.72, 0.68)
GRANITE_D = (0.56, 0.54, 0.51)
LACQUER = hexc('#96302a')
LACQUER_D = hexc('#6e2420')
TILE = hexc('#4a6660')
TILE_L = hexc('#5f7f76')
GOLD = hexc('#d9b24a')
JADE = hexc('#2f7f6e')


# ------------------------------------------------------------------ hexagonal pavilion
def hex_roof(top, under, ridge, ye, Re, Ra, H, lift, ribs=4, nu=10, nv=7, sides=6, col=TILE, col2=TILE_L):
    """Curved pavilion roof: `sides` concave panels between hips, corners swept upwards.
    Eave corners at radius Re and height ye (+ lift), top ring at radius Ra and height ye + H."""
    def hip(k, t):
        a = k * math.tau / sides
        r = Re + (Ra - Re) * t
        return v3(r * math.cos(a), ye + H * t ** 1.75 + lift * (1 - t) ** 3, r * math.sin(a))

    def panel(k, s, t, drop=0.0):
        p = hip(k, t) * (1 - s) + hip(k + 1, t) * s
        mid = math.sin(math.pi * s)
        p[1] -= lift * (1 - t) ** 3 * (1 - abs(2 * s - 1) ** 2.2) + drop            # the eave sags between the lifted corners
        inward = 1 - 0.045 * mid * (1 - t)
        p[0] *= inward; p[2] *= inward
        return p
    for k in range(sides):
        sheet(top, lambda u, v, k=k: panel(k, u, v), nu, nv, lambda u, v: col if int(u * nu) % 2 == 0 else col2, flat=True)
        sheet(under, lambda u, v, k=k: panel(k, u, v, 0.09), nu // 2, nv // 2 + 1, lambda u, v: shade(LACQUER_D, 0.7 + 0.25 * v), flip=True)
        sheet(under, lambda u, v, k=k: panel(k, u, 0.0, 0.09 * v), nu // 2, 1, shade(LACQUER, 0.9))       # eave board
        for i in range(1, ribs + 1):                                                                       # tile ribs
            s = i / (ribs + 1)
            pts = [panel(k, s, t) + UP * 0.035 for t in np.linspace(0.0, 0.94, 7)]
            tube(ridge, pts, [0.04] * 7, 4, [shade(col, 0.82)] * 7, [(0, 0)] * 7, cap=False, start_normal=UP)
            sphere(ridge, pts[0], 0.055, shade(col2, 1.1), 5)
        # hip ridge with an upturned tip
        pts = [hip(k, t) + UP * 0.06 for t in np.linspace(0.0, 1.0, 9)]
        tip = pts[0] + norm(pts[0] - pts[1]) * 0.28 + UP * 0.2
        tube(ridge, [tip] + pts, [0.035] + [0.085] * 9, 6, [shade(col, 0.7)] * 10, [(0, 0)] * 10, start_normal=UP)
    return hip


def hex_pavilion(emit):
    """Two-tiered hexagonal pavilion on a stone plinth. Columns stand on a circle of radius 2.6 at the corners
    (angles k x 60 degrees), so flat sides face +Z and -Z; those two are open, the other four carry bench rails.
    Floor at y = 0.6. Name board: 1.3 x 0.5 centred at (0, 3.28, 2.42), facing +Z."""
    rk, solid, tile, under, ridge, glow = MB(), MB(), MB(), MB(), MB(), MB()
    R, fl, col_h = 2.6, 0.6, 3.1
    # plinth: two courses and steps on the open sides
    lathe(rk, [(3.75, -0.9), (3.7, 0.28), (3.45, 0.3), (3.4, fl - 0.02), (3.3, fl), (0.3, fl)], 6, GRANITE, cols=[GRANITE_D, GRANITE, shade(GRANITE, 1.03), GRANITE, shade(GRANITE, 1.05), shade(GRANITE, 0.97)])
    lathe(rk, [(1.9, fl), (1.85, fl + 0.012), (0.0, fl + 0.012)], 6, shade(GRANITE, 0.86))                    # darker inlay in the floor
    for sz in (-1, 1):
        for k in range(3):
            box(rk, v3(0, fl - 0.1 - 0.2 * k, sz * (2.95 + 0.34 * (k + 1))), (1.15 + 0.06 * k, 0.1, 0.19), shade(GRANITE, 1.0 - 0.03 * k), top_col=shade(GRANITE, 1.05))
        for sx in (-1, 1):       # low cheek walls beside the steps
            box(rk, v3(sx * 1.36, fl - 0.22, sz * 3.5), (0.13, 0.34, 0.62), GRANITE_D, top_col=GRANITE)
    corners = [(R * math.cos(k * math.tau / 6), R * math.sin(k * math.tau / 6)) for k in range(6)]
    for (x, z) in corners:
        lathe(rk, [(0.26, fl), (0.27, fl + 0.1), (0.2, fl + 0.22), (0.17, fl + 0.24)], 10, GRANITE, at=(x, 0, z))        # drum base
        lathe(solid, [(0.15, fl + 0.24), (0.155, fl + 1.2), (0.14, fl + col_h)], 10, LACQUER, at=(x, 0, z), cols=[LACQUER_D, LACQUER, LACQUER])
        lathe(solid, [(0.14, fl + col_h - 0.34), (0.19, fl + col_h - 0.3), (0.19, fl + col_h - 0.24), (0.14, fl + col_h - 0.2)], 10, GOLD, at=(x, 0, z))
    top = fl + col_h
    for k in range(6):
        (x0, z0), (x1, z1) = corners[k], corners[(k + 1) % 6]
        mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
        ang = math.atan2(z1 - z0, x1 - x0)
        M = rot_y(-ang)
        L = math.hypot(x1 - x0, z1 - z0)
        nrm = norm(v3(mx, 0, mz))
        # beams: main lintel with a jade band, upper tie beam
        box(solid, v3(mx, top - 0.14, mz), (L / 2, 0.13, 0.09), LACQUER, M=M)
        box(solid, v3(mx, top - 0.14, mz) + nrm * 0.005, (L / 2 - 0.2, 0.05, 0.095), JADE, M=M)
        for i in range(5):
            box(solid, v3(mx, top - 0.14, mz) + M @ v3((i - 2) * (L - 0.6) / 5, 0, 0) + nrm * 0.01, (0.05, 0.03, 0.095), GOLD, M=M)
        box(solid, v3(mx, top - 0.42, mz), (L / 2, 0.06, 0.06), LACQUER_D, M=M)
        # hanging fretwork under the lintel
        for i in range(-3, 4):
            box(solid, v3(mx, top - 0.57, mz) + M @ v3(i * (L - 0.5) / 7, 0, 0), (0.02, 0.1, 0.025), LACQUER, M=M)
        box(solid, v3(mx, top - 0.68, mz), (L / 2 - 0.2, 0.02, 0.025), LACQUER, M=M)
        for sgn in (-1, 1):      # corner brackets
            c = v3(x0, 0, z0) if sgn < 0 else v3(x1, 0, z1)
            d = M @ v3(-sgn, 0, 0)
            box(solid, c + d * 0.42 + UP * (top - 0.52), (0.3, 0.035, 0.035), GOLD, M=M @ rot_z(sgn * 0.6))
        if abs(nrm[2]) < 0.9:    # bench with a leaning back rail on the four closed sides
            inn = -nrm
            box(solid, v3(mx, fl + 0.44, mz) + inn * 0.22, (L / 2 - 0.2, 0.035, 0.24), LACQUER, M=M, top_col=shade(LACQUER, 1.12))
            for i in (-1, 0, 1):
                box(solid, v3(mx, fl + 0.21, mz) + inn * 0.25 + M @ v3(i * (L / 2 - 0.45), 0, 0), (0.05, 0.21, 0.2), LACQUER_D, M=M)
            Mb = M @ rot_x(0.0)
            box(solid, v3(mx, fl + 0.98, mz) + nrm * 0.12, (L / 2 - 0.16, 0.04, 0.04), LACQUER, M=Mb)
            box(solid, v3(mx, fl + 0.62, mz) + nrm * 0.03, (L / 2 - 0.16, 0.025, 0.03), LACQUER, M=Mb)
            nb = 11
            for i in range(nb):
                t = (i + 0.5) / nb
                pb = v3(x0 + (x1 - x0) * (0.07 + 0.86 * t), 0, z0 + (z1 - z0) * (0.07 + 0.86 * t))
                cylinder(solid, pb + UP * (fl + 0.47) + nrm * 0.0, pb + UP * (fl + 0.98) + nrm * 0.12, 0.018, 0.018, 4, LACQUER_D, cap=False)
    # roofs: wide lower eave, lantern drum, upper roof with a gourd finial
    hip1 = hex_roof(tile, under, ridge, top + 0.02, 4.25, 1.55, 1.25, 0.5)
    lathe(solid, [(1.5, top + 1.15), (1.5, top + 1.75)], 6, LACQUER, cols=[LACQUER_D, LACQUER])
    for k in range(6):
        a0, a1 = k * math.tau / 6, (k + 1) * math.tau / 6
        am = (a0 + a1) / 2
        M = rot_y(-(am + math.pi / 2))
        c = v3(1.31 * math.cos(am), top + 1.47, 1.31 * math.sin(am))
        box(solid, c, (0.52, 0.17, 0.02), hexc('#2a1c18'), M=M)
        for i in (-1, 0, 1):
            box(solid, c + norm(v3(c[0], 0, c[2])) * 0.01, (0.015, 0.17, 0.022), GOLD, M=M)
            box(solid, c + M @ v3(i * 0.3, 0, 0) + norm(v3(c[0], 0, c[2])) * 0.012, (0.015, 0.17, 0.022), GOLD, M=M)
        box(solid, c + norm(v3(c[0], 0, c[2])) * 0.012, (0.52, 0.015, 0.022), GOLD, M=M)
    hex_roof(tile, under, ridge, top + 1.72, 2.55, 0.2, 1.7, 0.36, ribs=3, nu=8, nv=6)
    fy = top + 1.72 + 1.7
    lathe(solid, [(0.24, fy - 0.1), (0.3, fy + 0.05), (0.14, fy + 0.22), (0.24, fy + 0.4), (0.2, fy + 0.6), (0.07, fy + 0.74), (0.11, fy + 0.86), (0.02, fy + 1.1)], 10, GOLD,
          cols=[shade(TILE, 0.7), shade(TILE, 0.8), GOLD, GOLD, shade(GOLD, 1.08), GOLD, GOLD, shade(GOLD, 1.1)], cap=True)
    # red lanterns under the six lower corners
    for k in range(6):
        p = hip1(k, 0.06)
        cylinder(solid, p - UP * 0.05, p - UP * 0.42, 0.006, 0.006, 3, IRON)
        lathe(glow, [(0.05, -0.78), (0.13, -0.7), (0.15, -0.58), (0.13, -0.46), (0.05, -0.4)], 8, hexc('#ff5a36'), at=(p[0], p[1], p[2]),
              cols=[hexc('#d93a26'), hexc('#ff5a36'), hexc('#ff8a4a'), hexc('#ff5a36'), hexc('#d93a26')], cap=True)
        lathe(solid, [(0.055, -0.4), (0.055, -0.36)], 6, GOLD, at=(p[0], p[1], p[2]), cap=True)
        lathe(solid, [(0.05, -0.82), (0.055, -0.78)], 6, GOLD, at=(p[0], p[1], p[2]))
        cylinder(solid, p - UP * 0.82, p - UP * 1.0, 0.012, 0.004, 4, hexc('#d93a26'))
    # name board over the front opening
    box(solid, v3(0, top + 0.18, R * math.cos(math.pi / 6) + 0.14), (0.72, 0.3, 0.03), hexc('#1f2f38'), M=rot_x(0.14))
    for (dx, dy, hx_, hy_) in ((0, 0.3, 0.76, 0.03), (0, -0.3, 0.76, 0.03), (0.74, 0, 0.03, 0.3), (-0.74, 0, 0.03, 0.3)):
        box(solid, v3(0, top + 0.18, R * math.cos(math.pi / 6) + 0.14) + rot_x(0.14) @ v3(dx, dy, 0.01), (hx_, hy_, 0.035), GOLD, M=rot_x(0.14))
    emit('hexPavilion', 'rock', 0, rk, **HARD); emit('hexPavilion', 'solid', 0, solid, **HARD)
    emit('hexPavilion', 'solid-tile', 0, tile, **HARD); emit('hexPavilion', 'solid-under', 0, under); emit('hexPavilion', 'solid-ridge', 0, ridge)
    emit('hexPavilion', 'glow', 0, glow)


# ------------------------------------------------------------------ watchtower
def watchtower(emit):
    """Timber lookout: deck at y = 6.6 (3.7 m square), ladder up the +Z face, thatched roof."""
    planks, thatch, solid, cloth = MB(), MB(), MB(), MB()
    rng = random.Random(12)
    dk = 6.6
    foot, head = 2.0, 1.45
    leg = lambda sx, sz, y: v3(sx * (foot + (head - foot) * (y + 0.9) / (dk + 0.9)), y, sz * (foot + (head - foot) * (y + 0.9) / (dk + 0.9)))
    for sx in (-1, 1):
        for sz in (-1, 1):
            cylinder(planks, leg(sx, sz, -0.9), leg(sx, sz, dk), 0.14, 0.11, 8, DARK)
    levels = [0.5, 2.5, 4.5, dk - 0.25]
    for li, y in enumerate(levels):
        for s in (-1, 1):
            cylinder(planks, leg(-1, s, y), leg(1, s, y), 0.06, 0.06, 6, shade(WARM, 0.8))
            cylinder(planks, leg(s, -1, y), leg(s, 1, y), 0.06, 0.06, 6, shade(WARM, 0.8))
        if li < len(levels) - 1:
            y2 = levels[li + 1]
            for s in (-1, 1):
                if not (s > 0 and li == 0):           # leave the foot of the ladder side clear
                    cylinder(planks, leg(-1, s, y), leg(1, s, y2), 0.045, 0.045, 5, DARK)
                    cylinder(planks, leg(1, s, y), leg(-1, s, y2), 0.045, 0.045, 5, DARK)
                cylinder(planks, leg(s, -1, y), leg(s, 1, y2), 0.045, 0.045, 5, DARK)
                cylinder(planks, leg(s, 1, y), leg(s, -1, y2), 0.045, 0.045, 5, DARK)
    for sx in (-1, 1):
        for sz in (-1, 1):
            for y in levels[:-1]:
                lashing(solid, leg(sx, sz, y), 0.14, ROPE, 0.16)
    # deck
    for x in (-1.3, 0, 1.3):
        box(planks, v3(x, dk - 0.14, 0), (0.07, 0.08, 1.85), DARK)
    for i in range(13):
        box(planks, v3(-1.72 + i * 0.287, dk - 0.035, 0), (0.135, 0.035, 1.85 + rng.uniform(-0.04, 0.04)), shade(WARM, rng.uniform(0.9, 1.05)), top_col=WHITE)
    # rails with crossed infill; the +Z side has a gap for the ladder
    hw = 1.78
    def rail(a, b):
        a, b = np.array(a, dtype=float), np.array(b, dtype=float)
        cylinder(planks, a + UP * 1.0, b + UP * 1.0, 0.045, 0.045, 6, WARM)
        cylinder(planks, a + UP * 0.12, b + UP * 0.12, 0.03, 0.03, 5, WARM)
        cylinder(planks, a + UP * 0.14, b + UP * 0.98, 0.022, 0.022, 4, shade(WARM, 0.85))
        cylinder(planks, a + UP * 0.98, b + UP * 0.14, 0.022, 0.022, 4, shade(WARM, 0.85))
    for s in (-1, 1):
        rail(v3(s * hw, dk, -hw), v3(s * hw, dk, 0)); rail(v3(s * hw, dk, 0), v3(s * hw, dk, hw))
        rail(v3(-hw, dk, -hw), v3(0, dk, -hw)) if s < 0 else rail(v3(0, dk, -hw), v3(hw, dk, -hw))
        rail(v3(s * hw, dk, hw), v3(s * 0.45, dk, hw))
        post(planks, s * 0.45, hw, dk, dk + 1.05, 0.05, WARM, 6)
        for z in (-hw, 0, hw):
            post(planks, s * hw, z, dk - 0.1, dk + (2.5 if abs(z) > 1 else 1.05), 0.07 if abs(z) > 1 else 0.05, DARK if abs(z) > 1 else WARM, 7)
        post(planks, 0, s * hw, dk, dk + 1.05, 0.05, WARM, 6) if s < 0 else None
    # roof frame and three shaggy thatch tiers
    for s in (-1, 1):
        box(planks, v3(s * hw, dk + 2.5, 0), (0.06, 0.06, hw + 0.25), DARK)
        box(planks, v3(0, dk + 2.5, s * hw), (hw + 0.25, 0.06, 0.06), DARK)
    apex_y, eave_y, over = dk + 4.3, dk + 2.45, 0.85
    for k in range(3):
        t0, t1 = k / 3, min(1.0, (k + 1) / 3 + 0.08)
        y0, y1 = eave_y + (apex_y - eave_y) * t0 + 0.06 * k, eave_y + (apex_y - eave_y) * t1
        e0, e1 = (hw + over) * (1 - t0), (hw + over) * (1 - t1)
        col = shade(WHITE, 0.82 + 0.09 * k)
        for i in range(4):
            a0, a1 = math.pi / 4 + i * math.pi / 2, math.pi / 4 + (i + 1) * math.pi / 2
            c0, s0, c1, s1 = math.cos(a0) * 1.4142, math.sin(a0) * 1.4142, math.cos(a1) * 1.4142, math.sin(a1) * 1.4142
            nrm = v3(math.cos((a0 + a1) / 2), 0.9, math.sin((a0 + a1) / 2))
            ids = [thatch.add(v3(c0 * e0, y0 - 0.12, s0 * e0), nrm, col), thatch.add(v3(c0 * e1, y1, s0 * e1), nrm, col), thatch.add(v3(c1 * e1, y1, s1 * e1), nrm, col), thatch.add(v3(c1 * e0, y0 - 0.12, s1 * e0), nrm, col)]
            thatch.quad(*ids)
            ids = [thatch.add(v3(c0 * e0, y0 - 0.17, s0 * e0), -nrm, shade(col, 0.5)), thatch.add(v3(c1 * e0, y0 - 0.17, s1 * e0), -nrm, shade(col, 0.5)),
                   thatch.add(v3(c1 * e1, y1 - 0.06, s1 * e1), -nrm, shade(col, 0.5)), thatch.add(v3(c0 * e1, y1 - 0.06, s0 * e1), -nrm, shade(col, 0.5))]
            thatch.quad(*ids)
    cylinder(thatch, v3(0, apex_y - 0.15, 0), v3(0, apex_y + 0.45, 0), 0.2, 0.05, 6, shade(WHITE, 0.85))
    cylinder(solid, v3(0, apex_y + 0.3, 0), v3(0, apex_y + 1.9, 0), 0.025, 0.018, 5, WOOD_PALE)
    sheet(cloth, lambda u, v: v3(0.03 + 0.95 * u, apex_y + 1.85 - 0.5 * v * (1 - 0.6 * u) - 0.12 * u, 0.06 * math.sin(u * 5)), 5, 2, lambda u, v: RED if v < 0.5 else PAINT_WHITE,
          wind=lambda u, v: (0.25 + 0.75 * u, 0.3), flat=True)
    # ladder: from the ground at z = 2.75 to the deck edge
    top, bot = v3(0, dk + 0.95, hw + 0.06), v3(0, -0.3, 2.85)
    for sx in (-0.3, 0.3):
        cylinder(planks, bot + v3(sx, 0, 0), top + v3(sx, 0, 0), 0.045, 0.04, 6, WARM)
    n = 21
    for i in range(n):
        t = (i + 1.2) / (n + 3.2)
        box(planks, bot + (top - bot) * t, (0.3, 0.025, 0.045), WHITE)
    # things on the deck: a lantern hook, a crate seat, a brass spyglass on the rail
    cylinder(solid, v3(-hw + 0.02, dk + 2.3, -hw + 0.02), v3(-hw + 0.45, dk + 2.2, -hw + 0.45), 0.015, 0.015, 4, IRON)
    box(planks, v3(-1.2, dk + 0.22, -1.2), (0.3, 0.22, 0.3), WARM, M=rot_y(0.3))
    spy = v3(hw - 0.05, dk + 1.12, -0.9)
    cylinder(solid, spy - UP * 0.1, spy, 0.02, 0.02, 5, IRON)
    Ms = rot_z(-0.12)
    cylinder(solid, spy + Ms @ v3(-0.32, 0.03, 0), spy + Ms @ v3(0.1, 0.03, 0), 0.03, 0.04, 8, GOLD)
    cylinder(solid, spy + Ms @ v3(0.1, 0.03, 0), spy + Ms @ v3(0.36, 0.03, 0), 0.045, 0.055, 8, shade(GOLD, 0.85))
    out(emit, 'watchtower', tri_planks=planks, tri_thatch=thatch, solid=solid, canvas=cloth)


# ------------------------------------------------------------------ carved stone
def stone_lantern(emit):
    rk, glow = MB(), MB()
    S = (0.78, 0.76, 0.72)
    lathe(rk, [(0.36, -0.3), (0.36, 0.1), (0.3, 0.16), (0.2, 0.2)], 6, S)
    lathe(rk, [(0.11, 0.2), (0.1, 0.6), (0.13, 0.66), (0.1, 0.72), (0.1, 0.98)], 8, S, cols=[shade(S, 0.9), S, shade(S, 1.05), S, S])
    lathe(rk, [(0.12, 0.98), (0.32, 1.08), (0.32, 1.14), (0.2, 1.14)], 6, S)
    for k in range(6):       # light box: six posts round a glowing core
        a = k * math.tau / 6
        post(rk, math.cos(a) * 0.2, math.sin(a) * 0.2, 1.14, 1.46, 0.028, S, 4)
    lathe(glow, [(0.14, 1.16), (0.16, 1.3), (0.14, 1.44)], 6, hexc('#ffd98a'), cols=[hexc('#ffb347'), hexc('#ffe9a8'), hexc('#ffb347')], M=rot_y(math.pi / 6))
    lathe(rk, [(0.24, 1.46), (0.46, 1.5), (0.44, 1.56), (0.2, 1.72), (0.08, 1.8)], 6, S, cols=[shade(S, 0.8), shade(S, 0.9), S, shade(S, 1.04), S])
    lathe(rk, [(0.05, 1.8), (0.1, 1.88), (0.07, 1.96), (0.01, 2.04)], 7, S, cap=True)
    emit('stoneLantern', 'rock', 0, rk, **HARD); emit('stoneLantern', 'glow', 0, glow)


def weather(mb, amp, seed=0.0, scale=1.6):
    """Roughen a carved stone by pushing its vertices along a noise field."""
    for i, p in enumerate(mb.v):
        q = np.array(p)
        d = v3(fnoise(q + seed, scale, 3), fnoise(q + seed + 7.1, scale, 3) * 0.5, fnoise(q + seed + 13.7, scale, 3))
        q = q + d * amp
        mb.v[i] = (float(q[0]), float(q[1]), float(q[2]))


def stone_head(emit, name, seed, h=3.4):
    """Brooding long-faced statue, sunk to the shoulders."""
    rng = random.Random(seed)
    rk = MB()
    S = (0.62, 0.6, 0.56)
    k = h / 3.4
    prof = [(-0.9, 0.62, 0.5), (0.0, 0.66, 0.52), (0.5, 0.5, 0.44), (0.9, 0.58, 0.56), (1.5, 0.64, 0.66), (2.2, 0.62, 0.68), (2.75, 0.6, 0.66), (3.15, 0.56, 0.6), (3.4, 0.42, 0.46)]
    pts = [v3(0, y * k, -0.04 * y * k) for (y, _, _) in prof]
    tube(rk, pts, [k] * len(prof), 12, [shade(S, 0.82 + 0.06 * i) for i in range(len(prof))], [(0, 0)] * len(prof), squash=[(b, a) for (_, a, b) in prof], start_normal=v3(0, 0, 1))
    zf = 0.62 * k
    box(rk, v3(0, 2.55 * k, zf + 0.02), (0.6 * k, 0.16 * k, 0.16 * k), shade(S, 0.95), M=rot_x(0.12))                       # brow
    for sx in (-1, 1):
        box(rk, v3(sx * 0.27 * k, 2.3 * k, zf - 0.02), (0.17 * k, 0.1 * k, 0.06 * k), shade(S, 0.35))                       # eye sockets
        box(rk, v3(sx * 0.66 * k, 1.85 * k, 0.0), (0.07 * k, 0.5 * k, 0.2 * k), shade(S, 0.9), M=rot_z(sx * 0.05))          # long ears
    nose = [v3(0, 2.45 * k, zf + 0.06 * k), v3(0, 1.75 * k, zf + 0.3 * k), v3(0, 1.55 * k, zf + 0.2 * k)]
    tube(rk, nose, [0.09 * k, 0.17 * k, 0.12 * k], 6, [S, shade(S, 1.05), shade(S, 0.9)], [(0, 0)] * 3)
    box(rk, v3(0, 1.3 * k, zf + 0.02), (0.3 * k, 0.05 * k, 0.1 * k), shade(S, 1.0))                                         # lips
    box(rk, v3(0, 1.18 * k, zf + 0.0), (0.27 * k, 0.045 * k, 0.09 * k), shade(S, 0.92))
    box(rk, v3(0, 0.85 * k, zf - 0.04), (0.34 * k, 0.2 * k, 0.12 * k), shade(S, 0.98), M=rot_x(-0.2))                       # chin
    weather(rk, 0.045 * k, seed * 3.1)
    Mt = rot_z(rng.uniform(-0.07, 0.07)) @ rot_x(rng.uniform(-0.1, 0.02))
    tilted = MB(); tilted.merge(rk, M=Mt)
    emit(name, 'rock', 0, tilted, custom_normals=False, sharp_angle=34)


def stone_arch(emit):
    """Natural rock arch about 9 m wide; the opening is roughly 5 m wide and 3.6 m high, along Z."""
    rng = random.Random(44)
    rk = MB()
    S = (0.6, 0.57, 0.52)
    n = 17
    pts, radii = [], []
    for i in range(n):
        a = math.pi * i / (n - 1)
        r = 1.25 + 0.5 * abs(math.cos(a)) ** 1.5 + 0.18 * math.sin(i * 1.9)
        pts.append(v3(math.cos(a) * 3.9 + 0.25 * math.sin(i * 1.3), math.sin(a) * 5.0 - 0.9 + (0.5 if 4 < i < 12 else 0), 0.35 * math.sin(i * 0.9)))
        radii.append(r * (0.82 if 5 < i < 11 else 1.0))
    tube(rk, pts, radii, 11, [shade(S, 0.8 + 0.25 * math.sin(math.pi * i / (n - 1))) for i in range(n)], [(0, 0)] * n, squash=[(1.0, 1.25)] * n, start_normal=v3(0, 0, 1))
    off = v3(3.3, 8.1, 1.7)
    cuts = [(norm(v3(rng.gauss(0, 1), rng.gauss(0, 0.6), rng.gauss(0, 1))), rng.uniform(-4, 4)) for _ in range(14)]
    for i, p in enumerate(rk.v):
        q = np.array(p)
        d = norm(v3(q[0], max(0.0, q[1] - 1.5), q[2] * 2))
        q = q + d * (0.42 * fnoise(q + off, 0.35, 4) + 0.14 * fnoise(q + off, 1.3, 3))
        q[1] += 0.25 * fnoise(q * 0.5 + off, 0.6, 2)
        # strata: step the surface in and out by height
        q[0] += 0.1 * math.sin(q[1] * 4.2) * (1 if q[0] > 0 else -1)
        q[2] += 0.08 * math.sin(q[1] * 4.2 + 1.0) * (1 if q[2] > 0 else -1)
        rk.v[i] = (float(q[0]), float(q[1]), float(q[2]))
        h = max(0.0, min(1.0, q[1] / 6.0))
        t = 0.78 + 0.3 * h + 0.1 * fnoise(q + off, 0.7, 3) - 0.07 * (math.sin(q[1] * 4.2) > 0.6)
        rk.c[i] = tuple(min(1.0, max(0.0, c * t / 0.9)) for c in S)
    for (x, z, s) in ((5.4, 1.2, 1.1), (-5.2, -1.0, 1.3), (-4.6, 1.8, 0.8), (4.3, -1.9, 0.7)):
        rk.merge(rock(rng, (s * 1.2, s * 0.8, s), subdiv=2, planes=6, amp=0.25, base_col=S), M=rot_y(rng.uniform(0, 6)), t=v3(x, 0.2 * s, z))
    emit('stoneArch', 'rock', 0, rk, custom_normals=False, sharp_angle=36)


def monoliths(emit):
    rng = random.Random(61)
    S = (0.6, 0.58, 0.54)
    specs = {'monolithA': ((0.55, 1.95, 0.42), 0.05, 0.0), 'monolithB': ((0.7, 1.45, 0.45), -0.14, 0.08), 'monolithC': ((0.62, 0.95, 0.5), 0.06, -0.05), 'monolithD': ((0.48, 2.4, 0.4), -0.04, 0.03)}
    for name, (size, lz, lx) in specs.items():
        mb = MB()
        r = rock(rng, size, subdiv=3, planes=9, amp=0.2, base_col=S, sink=0.9)
        mb.merge(r, M=rot_z(lz) @ rot_x(lx), t=v3(0, size[1] * 0.72, 0))
        emit(name, 'rock', 0, mb, custom_normals=False, sharp_angle=36)
    # dolmen: a capstone on three uprights
    mb = MB()
    for (x, z, s, yaw) in ((-1.0, -0.5, (0.45, 0.8, 0.35), 0.3), (1.0, -0.4, (0.4, 0.78, 0.4), -0.5), (0.0, 0.85, (0.5, 0.76, 0.32), 1.5)):
        mb.merge(rock(rng, s, subdiv=2, planes=7, amp=0.2, base_col=S, sink=0.9), M=rot_y(yaw), t=v3(x, s[1] * 0.75, z))
    mb.merge(rock(rng, (1.75, 0.3, 1.35), subdiv=3, planes=8, amp=0.16, base_col=shade(S, 1.05)), M=rot_z(0.04), t=v3(0, 1.5, 0.1))
    emit('dolmen', 'rock', 0, mb, custom_normals=False, sharp_angle=36)
    # cairns: stacks of flat stones
    for name, n, r0 in (('cairnA', 7, 0.42), ('cairnB', 5, 0.3)):
        mb = MB()
        y = -0.05
        for i in range(n):
            r = r0 * (1 - 0.72 * (i / n) ** 1.15)
            hgt = r * rng.uniform(0.38, 0.52)
            stone = rock(rng, (r, hgt, r * rng.uniform(0.8, 1.0)), subdiv=2, planes=5, amp=0.16, base_col=shade((0.68, 0.66, 0.62), rng.uniform(0.85, 1.1)), sink=0.7)
            mb.merge(stone, M=rot_y(rng.uniform(0, 6)) @ rot_z(rng.uniform(-0.06, 0.06)), t=v3(rng.uniform(-0.03, 0.03) * (i > 0), y + hgt * 0.7, rng.uniform(-0.03, 0.03) * (i > 0)))
            y += hgt * 1.5
        emit(name, 'rock', 0, mb, custom_normals=False, sharp_angle=38)


def stone_table(emit):
    """Round stone table with four drum stools at radius 0.98."""
    rk = MB()
    S = (0.8, 0.78, 0.74)
    lathe(rk, [(0.36, -0.2), (0.34, 0.06), (0.2, 0.14), (0.16, 0.5), (0.24, 0.6), (0.58, 0.64), (0.6, 0.67), (0.6, 0.74), (0.56, 0.76)], 14, S,
          cols=[shade(S, 0.8), shade(S, 0.9), S, S, shade(S, 0.95), S, shade(S, 1.04), shade(S, 1.04), shade(S, 1.06)], cap=True)
    for k in range(4):
        a = k * math.tau / 4 + math.pi / 4
        lathe(rk, [(0.17, -0.2), (0.19, 0.06), (0.235, 0.16), (0.235, 0.32), (0.19, 0.42), (0.17, 0.44)], 10, S, at=(math.cos(a) * 0.98, 0, math.sin(a) * 0.98),
              cols=[shade(S, 0.8), shade(S, 0.92), S, S, shade(S, 1.03), shade(S, 1.05)], cap=True)
        for y in (0.11, 0.37):
            torus(rk, (math.cos(a) * 0.98, y, math.sin(a) * 0.98), 0.215, 0.012, shade(S, 0.8), 10, 3)
    emit('stoneTable', 'rock', 0, rk, **HARD)


def shrine(emit):
    """Wayside shrine: a small red house on a stone plinth, with an offering bowl and two lamps."""
    rk, solid, glow = MB(), MB(), MB()
    S = (0.72, 0.7, 0.66)
    box(rk, v3(0, -0.05, 0), (0.75, 0.25, 0.65), shade(S, 0.9), top_col=S)
    box(rk, v3(0, 0.3, 0), (0.58, 0.12, 0.5), S, top_col=shade(S, 1.05))
    box(rk, v3(0, 0.1, 0.78), (0.4, 0.1, 0.16), S, top_col=shade(S, 1.05))
    w, d, y0, h = 0.42, 0.34, 0.42, 0.62
    box(solid, v3(0, y0 + h / 2, -0.02), (w, h / 2, d), LACQUER)
    for sx in (-1, 1):
        post(solid, sx * (w + 0.02), d + 0.02, y0, y0 + h + 0.02, 0.035, LACQUER_D, 6)
        box(solid, v3(sx * 0.17, y0 + 0.3, d - 0.01), (0.15, 0.24, 0.02), hexc('#3a2a22'))
        box(solid, v3(sx * 0.17, y0 + 0.3, d + 0.0), (0.11, 0.2, 0.022), GOLD)
        box(solid, v3(sx * 0.17, y0 + 0.3, d + 0.004), (0.085, 0.17, 0.022), hexc('#5a2a22'))
    box(solid, v3(0, y0 + h + 0.02, 0.0), (w + 0.1, 0.035, d + 0.1), LACQUER_D)
    shingle_roof(solid, 0, y0 + h + 0.04, 0.02, d + 0.1, w + 0.06, 0.36, rows=4, col=TILE_L, over=0.16, axis='x', thick=0.016)
    cylinder(solid, v3(-w - 0.26, y0 + h + 0.44, 0.02), v3(w + 0.26, y0 + h + 0.44, 0.02), 0.035, 0.035, 6, shade(TILE, 0.8))
    for sx in (-1, 1):
        sphere(solid, v3(sx * (w + 0.26), y0 + h + 0.44, 0.02), 0.05, GOLD, 6)
        lathe(rk, [(0.07, 0.42), (0.05, 0.5), (0.05, 0.62), (0.09, 0.66)], 6, S, at=(sx * 0.5, 0, 0.42))
        lathe(glow, [(0.05, 0.66), (0.06, 0.72), (0.02, 0.8)], 5, hexc('#ffd98a'), at=(sx * 0.5, 0, 0.42), cap=True)
    lathe(solid, [(0.07, 0.2), (0.13, 0.27), (0.14, 0.3)], 9, hexc('#b8862f'), at=(0, 0, 0.78))
    for k in range(3):
        sphere(solid, v3(-0.05 + k * 0.05, 0.31, 0.78 + 0.02 * (k % 2)), 0.035, hexc('#f28c28'), 5)
    # a twisted rope with paper streamers across the front
    pts = rope(solid, v3(-w - 0.02, y0 + h - 0.08, d + 0.06), v3(w + 0.02, y0 + h - 0.08, d + 0.06), 0.06, 0.016, 6, 4)
    for i in (1, 3, 5):
        box(solid, pts[i] - UP * 0.07, (0.025, 0.06, 0.004), PAINT_WHITE, M=rot_z(0.3))
    emit('shrine', 'rock', 0, rk, **HARD); emit('shrine', 'solid', 0, solid, **HARD); emit('shrine', 'glow', 0, glow)


def torii(emit):
    """Red gate, 3.2 m between the posts, clear height 3.1 m."""
    solid, rk = MB(), MB()
    V = hexc('#c9372c')
    for sx in (-1, 1):
        lathe(rk, [(0.3, -0.4), (0.3, 0.12), (0.22, 0.2)], 8, (0.7, 0.68, 0.64), at=(sx * 1.6, 0, 0))
        cylinder(solid, v3(sx * 1.64, 0.2, 0), v3(sx * 1.52, 3.75, 0), 0.15, 0.13, 10, V)
        lathe(solid, [(0.17, 0.2), (0.17, 0.5)], 10, hexc('#1f1a18'), at=(sx * 1.64, 0, 0))
    box(solid, v3(0, 3.12, 0), (1.95, 0.09, 0.07), V)
    box(solid, v3(0, 3.4, 0), (0.07, 0.2, 0.05), V)
    n = 9
    for i in range(n):           # the top lintel curves up at the ends
        t = (i + 0.5) / n * 2 - 1
        y = 3.78 + 0.22 * abs(t) ** 2.2
        M = rot_z(0.25 * t * abs(t))
        box(solid, v3(t * 2.25, y, 0), (2.25 / n + 0.01, 0.09, 0.11), V, M=M)
        box(solid, v3(t * 2.33, y + 0.13, 0), (2.33 / n + 0.01, 0.05, 0.15), hexc('#1f1a18'), M=M)
    emit('torii', 'solid', 0, solid, **HARD); emit('torii', 'rock', 0, rk, **HARD)


# ------------------------------------------------------------------ camp
def tent(emit):
    """Ridge tent, door to +Z. The canvas takes the tint."""
    cloth, solid, planks = MB(), MB(), MB()
    L, W, Ht = 2.6, 1.15, 1.5
    for sgn in (-1, 1):
        sheet(cloth, lambda u, v, sgn=sgn: v3(sgn * W * v + sgn * 0.03 * math.sin(math.pi * u) * math.sin(math.pi * v), Ht * (1 - v) - 0.06 * math.sin(math.pi * u) * math.sin(math.pi * v), -L / 2 + L * u),
              6, 4, lambda u, v: PAINT_WHITE if v < 0.82 else shade(PAINT_WHITE, 0.72), wind=lambda u, v: (0.05 * math.sin(math.pi * u) * math.sin(math.pi * v), 0.2), flat=True, flip=sgn < 0)
        # door flaps tied back, closed back wall
        sheet(cloth, lambda u, v, sgn=sgn: v3(sgn * (W * v * (0.45 + 0.55 * u)), Ht * (1 - v), L / 2 + 0.02 + 0.1 * u * (1 - v)), 2, 4, shade(PAINT_WHITE, 0.9))
    sheet(cloth, lambda u, v: v3((2 * u - 1) * W * v, Ht * (1 - v), -L / 2), 4, 4, shade(PAINT_WHITE, 0.85), flip=True)
    for z in (-L / 2, L / 2):
        post(planks, 0, z, -0.2, Ht + 0.12, 0.03, WARM, 5)
    cylinder(planks, v3(0, Ht + 0.02, -L / 2 - 0.1), v3(0, Ht + 0.02, L / 2 + 0.1), 0.025, 0.025, 5, WARM)
    for sx in (-1, 1):
        for z in (-L / 2, 0, L / 2):
            rope(solid, v3(sx * W, 0.02, z), v3(sx * (W + 0.55), -0.02, z + 0.1 * (1 if z > 0 else -1 if z < 0 else 0)), 0.0, 0.008, 1, 3)
            cylinder(solid, v3(sx * (W + 0.55), -0.1, z), v3(sx * (W + 0.6), 0.14, z), 0.015, 0.012, 4, WOOD_PALE)
    for z in (-L / 2 - 1.0, L / 2 + 1.0):
        rope(solid, v3(0, Ht + 0.1, z - math.copysign(1.0, z)), v3(0, 0.0, z), 0.0, 0.008, 1, 3)
    # bedroll and a pack by the door
    cylinder(solid, v3(-0.55, 0.12, -0.9), v3(-0.55, 0.12, 0.7), 0.12, 0.12, 8, hexc('#c2553f'))
    box(solid, v3(0.35, 0.03, -0.1), (0.32, 0.03, 0.9), hexc('#58708a'))
    box(solid, v3(0.75, 0.24, L / 2 + 0.45), (0.2, 0.26, 0.15), hexc('#6b7a3f'), M=rot_y(0.4))
    box(solid, v3(0.75, 0.53, L / 2 + 0.45), (0.2, 0.05, 0.16), hexc('#55632f'), M=rot_y(0.4))
    out(emit, 'tent', cloth=cloth, solid=solid, tri_planks=planks)


def spyglass(emit):
    """Brass viewing scope on a post, for lookouts. Points to +Z."""
    solid, planks = MB(), MB()
    post(planks, 0, 0, -0.4, 1.15, 0.07, DARK, 7)
    lathe(solid, [(0.09, 1.15), (0.05, 1.2), (0.04, 1.32)], 8, IRON)
    M = rot_x(0.1)
    c = v3(0, 1.38, 0)
    cylinder(solid, c + M @ v3(0, 0, -0.36), c + M @ v3(0, 0, 0.1), 0.045, 0.06, 10, GOLD)
    cylinder(solid, c + M @ v3(0, 0, 0.1), c + M @ v3(0, 0, 0.42), 0.065, 0.08, 10, shade(GOLD, 0.88))
    torus(solid, c + M @ v3(0, 0, 0.42), 0.08, 0.012, shade(GOLD, 1.1), 10, 4, M=M @ rot_x(math.pi / 2))
    torus(solid, c + M @ v3(0, 0, 0.1), 0.066, 0.01, shade(GOLD, 1.1), 10, 4, M=M @ rot_x(math.pi / 2))
    cylinder(solid, c + M @ v3(0, 0, -0.36), c + M @ v3(0, 0, -0.42), 0.035, 0.03, 8, IRON)
    out(emit, 'spyglass', solid=solid, tri_planks=planks)


def trail_post(emit):
    """Waymark: a short post with a painted band (takes the tint) and a rope ring."""
    planks, paint, solid = MB(), MB(), MB()
    post(planks, 0, 0, -0.4, 1.05, 0.075, WARM, 7, 0.07)
    lathe(paint, [(0.078, 0.82), (0.078, 0.98)], 7, PAINT_WHITE)
    lathe(planks, [(0.07, 1.05), (0.03, 1.12)], 7, WARM, cap=True)
    lashing(solid, v3(0, 0.74, 0), 0.08, ROPE, 0.07)
    out(emit, 'trailPost', tri_planks=planks, paint=paint, solid=solid)


# ------------------------------------------------------------------ bamboo
def bamboo(emit, name, seed, culms=7, height=7.0):
    """A clump of bamboo. Culms are `solid` (the collision shape), the leaves are double-sided blades."""
    for lod in (0, 1):
        rng = random.Random(seed)
        solid, leaf = MB(), MB()
        green = [hexc('#7f9d3a'), hexc('#8fae45'), hexc('#6f8f38'), hexc('#a3b552')]
        for c in range(culms):
            a = rng.uniform(0, math.tau)
            r0 = rng.uniform(0.05, 0.42) if c else 0.0
            base = v3(math.cos(a) * r0, -0.3, math.sin(a) * r0)
            hgt = height * rng.uniform(0.7, 1.08)
            lean_a, lean = rng.uniform(0, math.tau), rng.uniform(0.04, 0.16)
            rad = rng.uniform(0.035, 0.055)
            ph = rng.random()
            col = rng.choice(green)
            nodes = int(hgt / 0.42)
            step = 1 if lod == 0 else 3
            pts, radii, cols, winds = [], [], [], []
            for i in range(0, nodes + 1, step):
                t = i / nodes
                bend = lean * hgt * t ** 2.2
                pts.append(base + v3(math.cos(lean_a) * bend, (hgt + 0.3) * t, math.sin(lean_a) * bend))
                radii.append(rad * (1 - 0.72 * t ** 1.6) * (1.12 if (i % 2 == 0 and lod == 0) else 1.0))
                cols.append(shade(col, (0.78 if i % 2 == 0 else 1.0) * (0.85 + 0.3 * t)))
                winds.append((0.5 * t * t, ph))
            tube(solid, pts, radii, 6 if lod == 0 else 4, cols, winds, cap=True)
            # leafy sprays on the upper two thirds
            for i in range(len(pts)):
                t = i / (len(pts) - 1)
                if t < 0.36 or (lod == 1 and i % 2):
                    continue
                for b in range(2 if lod == 0 else 1):
                    ba = rng.uniform(0, math.tau)
                    out_d = v3(math.cos(ba), rng.uniform(0.1, 0.5), math.sin(ba))
                    bl = rng.uniform(0.5, 1.0) * (1.25 - 0.6 * t)
                    tip = pts[i] + norm(out_d) * bl - UP * 0.12 * bl
                    w0 = (0.5 * t * t + 0.1, ph)
                    if lod == 0:
                        a_ = leaf.add(pts[i], UP, shade(col, 0.9), (-1, 0), w0); b_ = leaf.add(tip, UP, shade(col, 0.9), (-1, 0), (w0[0] + 0.3, ph))
                        c_ = leaf.add(pts[i] + UP * 0.012, UP, shade(col, 0.9), (-1, 0), w0)
                        leaf.tri(a_, b_, c_)
                    nl = 6 if lod == 0 else 3
                    for l in range(nl):
                        f = (l + 1) / nl
                        root = pts[i] + (tip - pts[i]) * (0.25 + 0.75 * f)
                        la = ba + rng.uniform(-1.3, 1.3)
                        ld = norm(v3(math.cos(la), rng.uniform(-0.75, 0.05), math.sin(la)))
                        ll = rng.uniform(0.24, 0.36) * (1.0 if lod == 0 else 1.7)
                        side = norm(np.cross(ld, UP)) * ll * (0.14 if lod == 0 else 0.2)
                        n = norm(np.cross(side, ld))
                        if n[1] < 0:
                            n = -n
                        n = norm(n + UP * 0.8)
                        lc = shade(mix(hexc('#5f9a32'), hexc('#a8c84a'), rng.random()), 0.85 + 0.3 * t)
                        w1 = (0.5 * t * t + 0.35 + 0.25 * f, ph + 0.1 * l)
                        v0 = leaf.add(root, n, shade(lc, 0.8), (-1, 0), w1)
                        v1 = leaf.add(root + ld * ll * 0.45 + side, n, lc, (-1, 0), w1)
                        v2 = leaf.add(root + ld * ll, n, shade(lc, 1.1), (-1, 0), (w1[0] + 0.15, w1[1]))
                        v3_ = leaf.add(root + ld * ll * 0.45 - side, n, lc, (-1, 0), w1)
                        leaf.quad(v0, v1, v2, v3_)
        emit(name, 'solid', lod, solid)
        emit(name, 'frond', lod, leaf)


def build_mountain(emit):
    hex_pavilion(emit)
    watchtower(emit)
    stone_lantern(emit)
    stone_head(emit, 'stoneHeadA', 5, 3.4)
    stone_head(emit, 'stoneHeadB', 9, 2.6)
    stone_arch(emit)
    monoliths(emit)
    stone_table(emit)
    shrine(emit)
    torii(emit)
    tent(emit)
    spyglass(emit)
    trail_post(emit)
    bamboo(emit, 'bambooA', 71, 7, 7.5)
    bamboo(emit, 'bambooB', 72, 5, 5.5)
