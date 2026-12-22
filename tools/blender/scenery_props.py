"""The small things that stand everywhere: swing, benches, picnic table, notice board, crates, baskets, sacks, jars,
planters, barrel table, wood pile and the wayside shrine. Part of public/models/play.glb. Sizes that the game relies
on (seat heights, the swing's bar, the face of the notice board) are given with each piece.
"""
import math
import random

import numpy as np
from buildings import bundles
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, out
from scenery_market import LEAF, basket, bottle, citrus, dragon_fruit, heap, mango, melon, pineapple
from scenery_mountain import GOLD, LACQUER, LACQUER_D, TILE, TILE_L
from scenery_tower import beam
from skit import DARK, IRON, PAINT_WHITE, RED, ROPE, STONE, TEAL, WARM, WHITE, WOOD_PALE, YELLOW, lathe, rope, sheet, sphere, torus

STEEL = hexc('#9aa3a8')
CLAY = hexc('#b8623e')


def bind(solid, p, axis, r, turns=5, w=0.012):
    """Turns of cord round a pole at p; `axis`: the pole's direction."""
    ax = norm(np.array(axis, dtype=float))
    side = norm(np.cross(ax, v3(0.3, 0.1, 1)))
    M = np.stack([side, ax, np.cross(side, ax)], axis=1)
    for k in range(turns):
        torus(solid, np.array(p) + ax * (k - (turns - 1) / 2) * w * 1.7, r + w * 0.4, w, shade(ROPE, 0.84 + 0.12 * (k % 2)), 12, 4, M=M)


# ------------------------------------------------------------------ swing, seats, tables
def swing(emit):
    """A-frame swing. Crossbar along X at y = 2.9; the seat model hangs from its origin (the bar) down to a board 2.35 m below."""
    planks, solid = MB(), MB()
    top = 2.9
    for sx in (-1, 1):
        for sz in (-1, 1):
            a, b = v3(sx * 1.25, -0.5, sz * 1.15), v3(sx * 1.05, top + 0.2, sz * -0.09)
            pts = [a + (b - a) * t + v3(0.012 * math.sin(t * 9 + sx), 0, 0.012 * math.cos(t * 7 + sz)) for t in np.linspace(0, 1, 7)]
            tube(planks, pts, [0.082, 0.08, 0.075, 0.072, 0.067, 0.062, 0.055], 9, [shade(DARK, 0.92 + 0.08 * (i % 2)) for i in range(7)], [(0, 0)] * 7)
            cylinder(solid, a + UP * 0.42, a + UP * 0.58, 0.093, 0.09, 10, shade(STONE, 0.8))
        cylinder(planks, v3(sx * 1.19, 0.95, -0.78), v3(sx * 1.19, 0.95, 0.78), 0.042, 0.038, 8, DARK)
        for sz in (-1, 1):
            bind(solid, v3(sx * 1.19, 0.95, sz * 0.64), (0, 0, 1), 0.045, 5)
        beam(planks, v3(sx * 1.08, 2.3, 0), v3(sx * 0.62, 2.86, 0), 0.03, 0.03, DARK)
        bind(solid, v3(sx * 1.05, top, 0), (1, 0, 0), 0.068, 9, 0.014)
        for s in (-1, 1):
            beam(solid, v3(sx * 1.05 - 0.09, top - 0.1 * s, 0.085), v3(sx * 1.05 + 0.09, top + 0.1 * s, 0.085), 0.013, 0.012, ROPE, ch=0)
    cylinder(planks, v3(-1.42, top, 0), v3(1.42, top, 0), 0.066, 0.06, 12, WARM)
    out(emit, 'swingFrame', tri_planks=planks, solid=solid)

    p, s = MB(), MB()
    drop = 2.35
    for k in range(2):
        box(p, v3(0, -drop, -0.062 + 0.124 * k), (0.34, 0.02, 0.059), shade(WARM, 0.9 + 0.1 * k))
    for sx in (-1, 1):
        box(p, v3(sx * 0.27, -drop - 0.032, 0), (0.028, 0.014, 0.12), DARK)
        for i in range(2):                                                # a laid rope: two strands round each other
            pts = [v3(sx * 0.3 + 0.0075 * math.cos(t * 58 + i * math.pi), -drop * t, 0.0075 * math.sin(t * 58 + i * math.pi)) for t in np.linspace(0.02, 1, 60)]
            tube(s, pts, [0.0095] * 60, 4, [shade(ROPE, 0.88 + 0.14 * i)] * 60, [(0, 0)] * 60, cap=False)
        for k in range(3):
            torus(s, (sx * 0.3 + 0.022 * (k - 1), 0, 0), 0.073, 0.012, shade(ROPE, 0.9 + 0.06 * k), 12, 4, M=rot_z(math.pi / 2))
        sphere(s, v3(sx * 0.3, -drop - 0.06, 0), 0.03, shade(ROPE, 0.85), 8)
        for k in range(5):
            a = k * 1.26
            cylinder(s, v3(sx * 0.3, -drop - 0.08, 0), v3(sx * 0.3 + math.cos(a) * 0.02, -drop - 0.14, math.sin(a) * 0.02), 0.007, 0.004, 4, shade(ROPE, 0.95), cap=False)
    out(emit, 'swingSeat', tri_planks=p, solid=s)


def bench(emit):
    """Slatted bench with a curved back and scrolled iron ends, 1.7 m wide, facing +Z. Seat at y = 0.46."""
    planks, solid = MB(), MB()
    for k in range(6):
        z = -0.2 + k * 0.082
        box(planks, v3(0, 0.448 - 0.012 * math.sin(math.pi * k / 5), z), (0.85, 0.014, 0.034), shade(WARM, 0.88 + 0.1 * ((k * 3) % 4) / 3))
    for k in range(5):
        t = k / 4
        box(planks, v3(0, 0.56 + 0.095 * k, -0.262 - 0.03 * k - 0.02 * t * t), (0.85, 0.036, 0.012), shade(WARM, 0.9 + 0.1 * ((k * 2) % 3) / 2), M=rot_x(-0.2 - 0.16 * t))
    for sx in (-1, 1):
        x = sx * 0.74
        T = lambda pts, r: tube(solid, [v3(x, y, z) for y, z in pts], [r] * len(pts), 7, [IRON] * len(pts), [(0, 0)] * len(pts))
        T([(-0.02, 0.27), (0.02, 0.235), (0.18, 0.2), (0.32, 0.23), (0.43, 0.24), (0.43, 0.0), (0.42, -0.2), (0.55, -0.285), (0.8, -0.34), (1.0, -0.43), (1.03, -0.47)], 0.018)
        T([(-0.02, -0.36), (0.02, -0.33), (0.2, -0.24), (0.42, -0.2)], 0.018)
        T([(0.43, 0.235), (0.56, 0.24), (0.66, 0.21), (0.68, 0.1), (0.67, -0.1), (0.68, -0.31)], 0.015)
        scroll = [(0.23 + 0.085 * (1 - t) * math.sin(t * 9), 0.0 + 0.085 * (1 - t) * math.cos(t * 9)) for t in np.linspace(0, 0.8, 16)]
        T([(0.41, 0.1)] + scroll, 0.009)
        T([(0.1, 0.2), (0.12, 0.0), (0.1, -0.27)], 0.011)
        box(planks, v3(x, 0.697, 0.03), (0.032, 0.012, 0.2), shade(WARM, 0.85))
        for z in (0.27, -0.36):
            lathe(solid, [(0.045, -0.04), (0.042, 0.012), (0.02, 0.03)], 10, IRON, at=(x, 0, z), cap=True)
        for k in range(6):
            sphere(solid, v3(x * 0.985, 0.463, -0.2 + k * 0.082), 0.008, STEEL, 5)
    out(emit, 'bench', tri_planks=planks, solid=solid)


def log_bench(emit):
    """Half a trunk, adzed flat, on two stumps. Seat at y = 0.49."""
    planks, solid = MB(), MB()
    n, m = 14, 9
    rings = []
    for i in range(n + 1):
        x = -0.97 + 1.94 * i / n
        rr = 0.2 + 0.012 * math.sin(i * 1.7) + 0.01 * (i in (0, n))
        ring = []
        for k in range(m + 1):
            a = math.pi + math.pi * k / m
            p = v3(x, 0.47 + math.sin(a) * rr * 0.98, math.cos(a) * rr * (1 + 0.05 * math.sin(k * 2.3 + i)))
            ring.append(planks.add(p, norm(v3(0, math.sin(a), math.cos(a))), shade((0.62, 0.52, 0.45), 0.9 + 0.12 * math.sin(i * 2.1 + k)), (-1.0, 0.0), (0.0, 0.0), (30 + a * rr * 3, x)))
        rings.append(ring)
    for i in range(n):
        for k in range(m):
            planks.quad(rings[i][k], rings[i + 1][k], rings[i + 1][k + 1], rings[i][k + 1])
    box(planks, v3(0, 0.473, 0), (0.965, 0.017, 0.196), WHITE)
    for sx in (-1, 1):
        lathe(solid, [(0.0, 0.0), (0.08, 0.002), (0.085, 0.003), (0.15, 0.004), (0.155, 0.005), (0.195, 0.006)][::-1], 16, hexc('#c9a878'), at=(sx * 0.968, 0.45, 0), M=rot_z(-sx * math.pi / 2) @ np.diag([0.55, 1, 0.9]), cols=[hexc('#8a6a48'), hexc('#b08a5c'), hexc('#d4b585'), hexc('#a8855a'), hexc('#d4b585'), hexc('#8a6a48')])
        lathe(planks, [(0.2, -0.3), (0.18, 0.02), (0.165, 0.3)], 12, DARK, at=(sx * 0.6, 0, 0))
        for k in range(3):
            a = k * 2.1 + sx
            sphere(solid, v3(sx * 0.6 + math.cos(a) * 0.17, 0.02 + 0.03 * k, math.sin(a) * 0.17), 0.05, hexc('#6f8a4a'), 6, squash=(1, 0.6, 1))
    out(emit, 'logBench', tri_planks=planks, solid=solid)


def picnic_table(emit):
    """`lunchTable` (the scanned `picnicTable` in props.glb is another model): trestle table with a bench on each long side (benches at z = ±0.78, seat height 0.47), laid for lunch: cloth, basket, plates."""
    rng = random.Random(3)
    planks, solid, cloth = MB(), MB(), MB()
    for k in range(6):
        box(planks, v3(0, 0.75, -0.385 + k * 0.154), (1.02, 0.022, 0.072), shade(WARM, 0.86 + 0.12 * ((k * 5) % 4) / 3))
    for sx in (-1, 1):
        for sz in (-1, 1):
            beam(planks, v3(sx * 0.72, 0.73, sz * 0.22), v3(sx * 0.72, -0.2, sz * 0.66), 0.03, 0.045, DARK)
            for y in (0.42, 0.7):
                sphere(solid, v3(sx * 0.752, y, sz * (0.235 + (0.7 - y) * 0.47)), 0.013, STEEL, 6)
        box(planks, v3(sx * 0.752, 0.42, 0), (0.024, 0.045, 0.92), DARK)
        box(planks, v3(sx * 0.752, 0.7, 0), (0.024, 0.032, 0.42), DARK)
        beam(planks, v3(sx * 0.72, 0.44, 0), v3(sx * 0.2, 0.72, 0), 0.028, 0.034, DARK)
    box(planks, v3(0, 0.7, 0), (0.7, 0.025, 0.04), DARK)
    for sz in (-1, 1):
        for k in range(2):
            box(planks, v3(0, 0.45, sz * (0.71 + k * 0.145)), (1.02, 0.02, 0.068), shade(WARM, 0.9 + 0.08 * k))
    # a checked runner across the table, hanging over both long edges
    H, D = 0.47, 0.16
    L = 2 * (H + D)

    def P(u, v):
        s = (v - 0.5) * L
        x = -0.38 + 0.76 * u
        if abs(s) <= H:
            return v3(x, 0.7755 + 0.0015 * math.sin(x * 20 + s * 12), s)
        d = abs(s) - H
        return v3(x + 0.008 * math.sin(s * 30), 0.7755 - d, math.copysign(H + 0.006 + 0.014 * math.sin(x * 17) * d / D, s))
    sheet(cloth, P, 14, 24, lambda u, v: [PAINT_WHITE, hexc('#e79a90'), RED][(int(u * 14) % 2) + (int(v * 24) % 2)], flat=True, flip=True)
    y = 0.778
    basket(solid, v3(-0.68, y, 0.05), 0.15, 0.15, 1.15, hexc('#b08a52'))
    tube(solid, [v3(-0.68, y + 0.13 + 0.17 * math.sin(math.pi * i / 8), 0.05 + 0.165 * math.cos(math.pi * i / 8)) for i in range(9)], [0.011] * 9, 6, [hexc('#8f6f40')] * 9, [(0, 0)] * 9)
    tube(solid, [v3(-0.77, y + 0.12, 0.05), v3(-0.66, y + 0.2, 0.02), v3(-0.5, y + 0.27, -0.02)], [0.028, 0.032, 0.02], 8, [hexc('#b9803f'), hexc('#d09a55'), hexc('#a86f35')], [(0, 0)] * 3)       # a loaf
    citrus(solid, v3(-0.7, y + 0.16, 0.11), 0.045, RED, rng); citrus(solid, v3(-0.62, y + 0.15, -0.04), 0.042, hexc('#86b53a'), rng)
    for (x, z) in ((0.17, 0.27), (0.17, -0.27), (-0.2, 0.27), (-0.2, -0.27)):
        lathe(solid, [(0.05, 0.0), (0.095, 0.007), (0.115, 0.017), (0.1, 0.011), (0.0, 0.006)], 18, PAINT_WHITE, at=(x, y, z), cols=[PAINT_WHITE, PAINT_WHITE, TEAL, PAINT_WHITE, PAINT_WHITE])
        sz = 1 if z > 0 else -1
        box(solid, v3(x + 0.145, y + 0.004, z), (0.007, 0.002, 0.075), STEEL, ch=0)
        lathe(solid, [(0.026, 0.0), (0.033, 0.08), (0.03, 0.08), (0.026, 0.05), (0.0, 0.05)], 10, hexc('#d9e8ea'), at=(x - 0.13, y, z - sz * 0.12), cols=[hexc('#c5dade')] * 3 + [hexc('#e8a23a')] * 2)
    melon(solid, v3(0.0, y + 0.08, 0.0), 0.11, cut=True)
    bottle(solid, v3(0.62, y, 0.1), 0.27, hexc('#4f8f62')); bottle(solid, v3(0.72, y, -0.06), 0.22, hexc('#c9652f'))
    for k in range(3):
        mango(solid, v3(0.55 + 0.1 * k, y + 0.035, -0.24 + 0.03 * (k % 2)), 0.038, rng)
    out(emit, 'lunchTable', tri_planks=planks, solid=solid, canvas=cloth)


# ------------------------------------------------------------------ boards
def notice_board(emit):
    """Framed board under a thatched roof. Face: 1.5 x 1.05 centred at y = 1.4, z = 0.05 (the game writes on it)."""
    rng = random.Random(6)
    planks, thatch, solid, glow = MB(), MB(), MB(), MB()
    for sx in (-1, 1):
        cylinder(planks, v3(sx * 0.94, -0.5, 0), v3(sx * 0.94, 2.4, 0), 0.075, 0.06, 10, DARK)
        for sz in (-1, 1):
            beam(planks, v3(sx * 0.94, 1.95, 0), v3(sx * 0.94, 2.2, sz * 0.36), 0.026, 0.026, DARK)
        beam(planks, v3(sx * 0.94, 2.14, -0.5), v3(sx * 0.94, 2.55, 0.03), 0.028, 0.028, DARK)
        beam(planks, v3(sx * 0.94, 2.14, 0.5), v3(sx * 0.94, 2.55, -0.03), 0.028, 0.028, DARK)
        bind(solid, v3(sx * 0.94, 2.03, 0), (0, 1, 0), 0.062, 6)
        box(planks, v3(sx * 0.8, 1.4, 0.03), (0.034, 0.6, 0.044), shade(WARM, 0.75))
        for k in range(5):
            a = k * 1.256 + sx
            box(solid, v3(sx * 0.94 + math.cos(a) * 0.15, 0.03, math.sin(a) * 0.15), (0.08, 0.07, 0.06), shade(STONE, rng.uniform(0.75, 1.05)), M=rot_y(-a))
    for k in range(7):
        box(planks, v3(0, 0.905 + 0.165 * k, 0), (0.86, 0.081, 0.028), shade(WARM, 0.92 + 0.1 * ((k * 3) % 4) / 3))
    for y in (0.82, 1.98):
        box(planks, v3(0, y, 0.03), (0.95, 0.036, 0.046), shade(WARM, 0.75))
    for s in (-1, 1):
        for y in (0.82, 1.98):
            sphere(solid, v3(s * 0.8, y, 0.08), 0.016, IRON, 6)
    box(planks, v3(0, 2.52, 0), (1.12, 0.034, 0.034), DARK)
    pitch = math.radians(36)
    for s in (-1, 1):
        d, n = v3(0, -math.sin(pitch), s * math.cos(pitch)), v3(0, math.cos(pitch), s * math.sin(pitch))
        bundles(thatch, rng, v3(0, 2.57, 0), v3(1, 0, 0), d, n, 0.68, 3, lambda u: 1.24, 0.07)
    cylinder(thatch, v3(-1.27, 2.66, 0), v3(1.27, 2.66, 0), 0.085, 0.085, 10, shade(WHITE, 0.8))
    for x in (-0.9, -0.3, 0.3, 0.9):
        bind(solid, v3(x, 2.66, 0), (1, 0, 0), 0.085, 3)
    p = v3(0.62, 2.48, 0.3)
    beam(planks, v3(0.62, 2.5, 0.0), v3(0.62, 2.46, 0.34), 0.016, 0.016, DARK)
    cylinder(solid, p, p - UP * 0.08, 0.005, 0.005, 4, IRON)
    lathe(glow, [(0.0, -0.3), (0.05, -0.28), (0.055, -0.17), (0.0, -0.13)], 8, hexc('#ffd98f'), at=p)
    lathe(solid, [(0.068, -0.14), (0.062, -0.11), (0.0, -0.07)], 8, IRON, at=p); lathe(solid, [(0.0, -0.32), (0.062, -0.315), (0.064, -0.29)], 8, IRON, at=p)
    out(emit, 'noticeBoard', tri_planks=planks, tri_thatch=thatch, solid=solid, glow=glow)


def sign_board(emit):
    """A-frame board. Face: 0.56 x 0.8 centred at y = 0.55, leaning back 0.2 rad, z = 0.21."""
    planks, solid = MB(), MB()
    for sgn in (1, -1):
        M = rot_x(-sgn * 0.2)
        c = v3(0, 0.52, sgn * 0.1)
        for k in range(4):
            box(planks, c + M @ v3(-0.225 + 0.15 * k, 0.03, 0), (0.073, 0.42, 0.013), shade(WARM, 0.9 + 0.08 * (k % 2)), M=M)
        for sx in (-1, 1):
            box(planks, c + M @ v3(sx * 0.315, 0, 0), (0.022, 0.53, 0.022), DARK, M=M)
        for y in (-0.41, 0.47):
            box(planks, c + M @ v3(0, y, 0), (0.33, 0.022, 0.022), DARK, M=M)
    for sx in (-1, 1):
        rope(solid, v3(sx * 0.3, 0.3, 0.13), v3(sx * 0.3, 0.3, -0.13), 0.03, 0.007, 5, 5)
        cylinder(solid, v3(sx * 0.2, 1.03, -0.03), v3(sx * 0.2, 1.03, 0.03), 0.014, 0.014, 8, IRON)
    out(emit, 'signBoard', tri_planks=planks, solid=solid)


# ------------------------------------------------------------------ clutter
def crate_box(planks, solid, c, s, yaw, rng, lid=True):
    """A closed or open packing case, `s` half its width: boards between corner battens, nail heads, rope handles."""
    c = np.array(c, dtype=float)
    M = rot_y(yaw)
    q = lambda x, y, z: c + M @ (v3(x, y, z) * s)
    for k in range(4):
        y = -0.75 + 0.5 * k
        t = shade(WARM, rng.uniform(0.78, 1.02))
        for z in (-0.93, 0.93):
            box(planks, q(0, y, z), (0.93 * s, 0.24 * s, 0.045 * s), t, M=M, ch=0)
            box(planks, q(z, y, 0), (0.045 * s, 0.24 * s, 0.93 * s), shade(t, 0.95), M=M, ch=0)
        if lid:
            box(planks, q(0, 0.98, y), (1.03 * s, 0.045 * s, 0.245 * s), shade(WARM, rng.uniform(0.86, 1.06)), M=M)
    box(planks, q(0, 0.1 if not lid else -0.95, 0), (0.92 * s, 0.03 * s, 0.92 * s), shade(WARM, 0.45), M=M, ch=0)
    for a in (-1, 1):
        for b in (-1, 1):
            box(planks, q(a * 0.93, 0, b * 1.0), (0.1 * s, 0.98 * s, 0.045 * s), shade(DARK, 1.15), M=M)
            box(planks, q(a * 1.0, 0, b * 0.93), (0.045 * s, 0.98 * s, 0.1 * s), shade(DARK, 1.1), M=M)
            for y in (-0.75, -0.25, 0.25, 0.75):
                sphere(solid, q(a * 0.93, y, b * 1.05), 0.022 * s, IRON, 5)
        beam(planks, q(-0.8 * a, -0.8, a * 0.99), q(0.8 * a, 0.8, a * 0.99), 0.03 * s, 0.09 * s, shade(DARK, 1.2), ch=0)
        tube(solid, [q(a * 1.05, 0.45 - 0.22 * math.sin(math.pi * i / 6) if i not in (0, 6) else 0.45, -0.3 + 0.1 * i) + M @ v3(a * 0.02 * math.sin(math.pi * i / 6), 0, 0) for i in range(7)], [0.012] * 7, 5, [ROPE] * 7, [(0, 0)] * 7)


def goods(emit):
    """`crateStack`, `basketSet`, `sackPile`, `potSet`, `flowerPlanter`, `barrelTable`."""
    rng = random.Random(21)
    planks, solid = MB(), MB()
    crate_box(planks, solid, (-0.35, 0.3, 0), 0.3, 0.1, rng); crate_box(planks, solid, (0.4, 0.26, 0.1), 0.26, -0.25, rng)
    crate_box(planks, solid, (-0.25, 0.85, 0.02), 0.23, 0.4, rng); crate_box(planks, solid, (0.95, 0.2, -0.3), 0.2, 0.7, rng, lid=False)
    M = rot_y(0.7)
    heap(lambda x, y, z: citrus(solid, v3(0.95, 0.2, -0.3) + M @ v3(x, y + 0.02, z), 0.05, hexc('#f28c28'), rng), 0.17, 0.17, 0.05, rng, 3)
    for k in range(4):                                                    # a coil of rope on the lid, a lantern beside it
        torus(solid, v3(0.42, 0.54 + 0.022 * k, 0.1), 0.13 - 0.006 * k, 0.014, shade(ROPE, 0.86 + 0.06 * (k % 3)), 18, 5)
    out(emit, 'crateStack', tri_planks=planks, solid=solid)

    solid = MB()
    for i, (x, z, r, h) in enumerate(((-0.45, 0.0, 0.25, 0.27), (0.3, 0.2, 0.21, 0.22), (0.2, -0.45, 0.23, 0.3))):
        c = v3(x, 0, z)
        basket(solid, c, r, h, 1.2, [hexc('#b98f56'), hexc('#a87b45'), hexc('#c9a56e')][i])
        for s in (-1, 1):
            tube(solid, [c + v3(s * (r * 1.19 + 0.012), h - 0.03 + 0.07 * math.sin(math.pi * k / 6), -0.07 + 0.14 * k / 6) for k in range(7)], [0.011] * 7, 5, [hexc('#8a6638')] * 7, [(0, 0)] * 7)
        put = [lambda p: citrus(solid, p, 0.055, hexc('#f28c28'), rng), lambda p: dragon_fruit(solid, p, 0.058, rng), lambda p: mango(solid, p, 0.056, rng)][i]
        for l, (n, d) in enumerate(((8, 0.72), (5, 0.4), (1, 0.0))):
            for k in range(n):
                a = k * math.tau / n + l * 0.4
                put(c + v3(math.cos(a) * r * d, h * 0.82 + 0.05 * l, math.sin(a) * r * d))
    out(emit, 'basketSet', solid=solid)

    solid = MB()
    for i, (x, y, z, yaw, tilt) in enumerate(((-0.3, 0.17, 0, 0.2, 0), (0.35, 0.17, 0.1, -0.3, 0), (0.0, 0.46, 0.05, 1.4, 0.06), (0.8, 0.34, -0.25, 0.4, 1.25))):
        M = rot_y(yaw) @ rot_z(tilt)
        c = [hexc('#c9b68c'), hexc('#bda678'), hexc('#d2c29a'), hexc('#c4ae80')][i]
        T = np.linspace(-1, 1, 13)
        m = 18
        prev = None
        for a_, t in enumerate(T):
            r = 0.205 * (1 - abs(t) ** 5 * 0.75)
            ring = []
            for k in range(m):
                a = k * math.tau / m
                fold = 0.02 * abs(t) ** 2 * math.sin(a * 6 + i) + 0.008 * math.sin(a * 3 + t * 7 + i * 2)
                sq = 0.84 if tilt < 1 else 1.0
                p = v3(t * 0.35, math.sin(a) * (r + fold) * sq, math.cos(a) * (r + fold) * 1.08)
                if tilt < 1:
                    p[1] = max(p[1], -0.155)                              # it sags flat where it lies
                ring.append(solid.add(v3(x, y, z) + M @ p, M @ norm(v3(0.6 * t ** 5, math.sin(a), math.cos(a))), shade(c, 0.94 + 0.05 * math.sin(k * 1.9) - 0.12 * (k % 3 == 0) * abs(t) ** 3 - (0.1 if math.sin(a) < -0.6 else 0))))
            if prev:
                for k in range(m):
                    solid.quad(prev[k], ring[k], ring[(k + 1) % m], prev[(k + 1) % m])
            prev = ring
        q = lambda u: v3(x, y, z) + M @ v3(u, 0, 0)
        tube(solid, [q(0.34), q(0.375), q(0.41), q(0.46)], [0.06, 0.036, 0.045, 0.075], 12, [shade(c, 0.8), shade(c, 0.75), c, shade(c, 1.05)], [(0, 0)] * 4, cap=False)
        for k in range(3):
            torus(solid, q(0.37 + 0.012 * k), 0.04, 0.008, shade(ROPE, 0.8 + 0.1 * k), 12, 4, M=M @ rot_z(math.pi / 2))
        tube(solid, [q(-0.33), q(-0.36)], [0.055, 0.0], 10, [shade(c, 0.85)] * 2, [(0, 0)] * 2, cap=False)
        for s in (0.1, 0.13):                                              # printed bands
            torus(solid, q(s), 0.2075, 0.006, hexc('#7a3b2e'), 18, 3, M=M @ rot_z(math.pi / 2) @ np.diag([0.86 if tilt < 1 else 1, 1, 1.07]))
    out(emit, 'sackPile', solid=solid)

    solid = MB()
    for i, (x, z, s, col) in enumerate(((-0.35, 0.0, 1.0, hexc('#b5653c')), (0.3, 0.15, 0.72, hexc('#4f7f86')), (0.15, -0.4, 0.55, hexc('#a85a36')))):
        prof = [(0.13, 0.0), (0.15, 0.015), (0.25, 0.13), (0.31, 0.26), (0.33, 0.4), (0.31, 0.53), (0.24, 0.65), (0.165, 0.72), (0.15, 0.76), (0.17, 0.8), (0.2, 0.825), (0.2, 0.845), (0.165, 0.84), (0.135, 0.76), (0.2, 0.6), (0.0, 0.3)]
        f = [0.65, 0.7, 0.85, 0.95, 1.0, 1.05, 1.02, 0.95, 0.9, 1.0, 1.08, 1.1, 0.7, 0.45, 0.25, 0.15]
        lathe(solid, [(r * s, y * s) for r, y in prof], 24, col, at=(x, 0, z), cols=[shade(col, k) for k in f])
        for (y, r) in ((0.47, 0.324), (0.56, 0.297)):
            torus(solid, (x, y * s, z), r * s, 0.007 * s, PAINT_WHITE, 24, 4)
        for k in range(16):                                               # a painted zigzag between the two bands
            a0, a1 = k * math.tau / 16, (k + 0.5) * math.tau / 16
            for (b0, b1, y0, y1) in ((a0, a1, 0.48, 0.55), (a1, a0 + math.tau / 16, 0.55, 0.48)):
                R = lambda yy: (0.322 - (yy - 0.48) * 0.28) * s + 0.002
                beam(solid, v3(x + math.cos(b0) * R(y0), y0 * s, z + math.sin(b0) * R(y0)), v3(x + math.cos(b1) * R(y1), y1 * s, z + math.sin(b1) * R(y1)), 0.005 * s, 0.005 * s, PAINT_WHITE, ch=0)
        for sgn in ((-1, 1) if i != 2 else (1,)):                          # ears
            a = 0.6 + i
            d = v3(math.cos(a) * sgn, 0, math.sin(a) * sgn)
            tube(solid, [v3(x, 0, z) + d * r_ * s + UP * y * s for r_, y in ((0.2, 0.69), (0.27, 0.75), (0.28, 0.67), (0.265, 0.6))], [0.018 * s] * 4, 7, [shade(col, 0.95)] * 4, [(0, 0)] * 4)
    out(emit, 'potSet', solid=solid)

    planks, solid, leaf = MB(), MB(), MB()
    for sz in (-1, 1):
        for k in range(2):
            box(planks, v3(0, 0.13 + 0.17 * k, sz * 0.235), (0.8, 0.081, 0.016), shade(WARM, rng.uniform(0.82, 1.02)))
    for sx in (-1, 1):
        for k in range(2):
            box(planks, v3(sx * 0.79, 0.13 + 0.17 * k, 0), (0.016, 0.081, 0.22), shade(WARM, rng.uniform(0.8, 1.0)))
        for sz in (-1, 1):
            box(planks, v3(sx * 0.77, 0.2, sz * 0.24), (0.04, 0.22, 0.026), DARK)
    for sz in (-1, 1):
        box(planks, v3(0, 0.405, sz * 0.24), (0.84, 0.014, 0.04), shade(WARM, 0.95))
    box(solid, v3(0, 0.33, 0), (0.77, 0.02, 0.215), hexc('#4a3525'), ch=0)
    for k in range(40):
        sphere(solid, v3(rng.uniform(-0.75, 0.75), 0.35, rng.uniform(-0.2, 0.2)), rng.uniform(0.015, 0.035), shade(hexc('#4a3525'), rng.uniform(0.7, 1.3)), 4, squash=(1, 0.6, 1))
    cols = [hexc('#ff5f7e'), hexc('#ffb23e'), hexc('#c86bd6'), hexc('#f7f0e2'), hexc('#e8483a')]

    def blade(p, a, L, lift, w, c, i):
        """A pointed leaf bending outwards, drawn as a strip."""
        d, sd = v3(math.cos(a), 0, math.sin(a)), v3(-math.sin(a), 0, math.cos(a))
        prev = None
        for k in range(5):
            t = k / 4
            m = p + d * L * t + UP * (lift * math.sin(t * 2.2))
            ww = w * math.sin(math.pi * (0.12 + 0.88 * t)) + 0.002
            n = norm(UP - d * 0.5 * t)
            pr = [leaf.add(m + sd * ww * s_, n, shade(c, 0.8 + 0.35 * t), (-1, 0), (0.12 * t, i)) for s_ in (-1, 1)]
            if prev:
                leaf.quad(prev[0], pr[0], pr[1], prev[1])
            prev = pr
    for i in range(13):
        x, z = -0.69 + i * 0.115, 0.11 * math.sin(i * 2.1)
        hgt = 0.58 + 0.2 * rng.random()
        bx = 0.04 * math.sin(i * 1.3)
        tube(solid, [v3(x, 0.33, z), v3(x + bx * 0.4, (0.33 + hgt) / 2, z), v3(x + bx, hgt, z)], [0.007, 0.006, 0.005], 5, [shade(LEAF, 0.9)] * 3, [(0, 0)] * 3)
        c = cols[(i * 2) % 5]
        face = norm(v3(math.sin(i * 1.7) * 0.5, 1, math.cos(i * 2.3) * 0.5))
        s1 = norm(np.cross(face, v3(0, 0, 1))); s2 = np.cross(face, s1)
        h = v3(x + bx, hgt, z)
        for ring, (n, L, up) in enumerate(((8, 0.075, 0.012), (7, 0.052, 0.03))):
            for k in range(n):
                a = k * math.tau / n + ring * 0.4
                d = s1 * math.cos(a) + s2 * math.sin(a)
                sd = np.cross(face, d)
                ids = [leaf.add(h + face * up * 0.3, face, shade(c, 0.75), (-1, 0), (0.12, i)), leaf.add(h + d * L * 0.6 + sd * L * 0.26 + face * up, face, c, (-1, 0), (0.12, i)),
                       leaf.add(h + d * L + face * up * 0.8, face, shade(c, 1.15), (-1, 0), (0.12, i)), leaf.add(h + d * L * 0.6 - sd * L * 0.26 + face * up, face, c, (-1, 0), (0.12, i))]
                leaf.quad(*ids)
        sphere(solid, h + face * 0.012, 0.018, YELLOW, 7)
        for k in range(5):
            blade(v3(x, 0.34, z), k * 1.256 + i * 0.7, rng.uniform(0.14, 0.24), rng.uniform(0.08, 0.17), 0.028, mix(LEAF, hexc('#86b04a'), rng.random() * 0.6), i)
    out(emit, 'flowerPlanter', tri_planks=planks, solid=solid, canvas=leaf)

    planks, solid = MB(), MB()
    n = 18
    for k in range(n):                                                    # staves
        a = k * math.tau / n
        t = shade(WARM, rng.uniform(0.72, 0.98))
        prev = None
        for (r, y) in ((0.3, 0.0), (0.35, 0.18), (0.375, 0.42), (0.352, 0.66), (0.305, 0.85)):
            half = math.pi / n * 0.965
            row = [planks.add(v3(math.cos(a + s_ * half) * (r + 0.006 * (s_ == 0)), y, math.sin(a + s_ * half) * (r + 0.006 * (s_ == 0))), v3(math.cos(a + s_ * half * 0.8), 0, math.sin(a + s_ * half * 0.8)), t, (-1.0, 0.0), (0.0, 0.0), (20 + 10 * (k % 5) + s_ * r * half, y)) for s_ in (-1, 0, 1)]
            if prev:
                for j in range(2):
                    planks.quad(prev[j], row[j], row[j + 1], prev[j + 1])
            prev = row
    lathe(planks, [(0.302, 0.0), (0.345, 0.18), (0.37, 0.42), (0.347, 0.66), (0.3, 0.85)], n, shade(WARM, 0.35))
    for y, r in ((0.09, 0.333), (0.24, 0.366), (0.62, 0.366), (0.77, 0.333)):
        lathe(solid, [(r - 0.012, y - 0.024), (r, y - 0.022), (r, y + 0.022), (r - 0.012, y + 0.024)], 24, IRON)
        sphere(solid, v3(0, y, r), 0.011, STEEL, 5)
    lathe(planks, [(0.42, 0.85), (0.43, 0.862), (0.43, 0.89), (0.42, 0.9)], 24, shade(WARM, 0.7))      # a round top of boards
    for k in range(5):
        z = -0.336 + 0.168 * k
        hx = math.sqrt(max(0.02, 0.418 ** 2 - (abs(z) + 0.03) ** 2))
        box(planks, v3(0, 0.885, z), (hx, 0.018, 0.081), shade(WARM, 0.86 + 0.1 * ((k * 2) % 3) / 2))
    bottle(solid, v3(0.12, 0.903, 0.06), 0.3, hexc('#4f9a5f'))
    for (x, z, c) in ((-0.13, -0.12, hexc('#e8a23a')), (-0.08, 0.17, hexc('#d8486a'))):
        lathe(solid, [(0.03, 0.0), (0.006, 0.01), (0.006, 0.07), (0.036, 0.1), (0.044, 0.15), (0.04, 0.15), (0.034, 0.125), (0.0, 0.125)], 14, c, at=(x, 0.903, z), cols=[hexc('#d4e6ea')] * 3 + [c, hexc('#dfeef0'), hexc('#c8dde2'), c, shade(c, 1.1)])
    lathe(solid, [(0.035, 0.0), (0.06, 0.02), (0.055, 0.02), (0.0, 0.012)], 12, TEAL, at=(0.02, 0.903, -0.25))
    for k in range(5):
        sphere(solid, v3(0.02 + 0.02 * math.cos(k * 1.3), 0.922, -0.25 + 0.02 * math.sin(k * 1.3)), 0.012, hexc('#8fae4a'), 6)
    for k in range(2):
        a = k * math.pi + 0.4
        x, z = math.cos(a) * 0.85, math.sin(a) * 0.85
        lathe(planks, [(0.18, -0.2), (0.175, 0.1), (0.17, 0.43)], 14, shade(DARK, 1.15), at=(x, 0, z))
        lathe(solid, [(0.17, 0.43), (0.165, 0.465), (0.15, 0.47), (0.148, 0.4702), (0.1, 0.471), (0.098, 0.4712), (0.05, 0.472), (0.0, 0.472)], 14, hexc('#c9a878'), at=(x, 0, z), cols=[hexc('#6b5038'), hexc('#8a6a48'), hexc('#d0ad7c'), hexc('#a8855a'), hexc('#d8b98a'), hexc('#b08a5c'), hexc('#dcbf92'), hexc('#a8855a')])
    out(emit, 'barrelTable', tri_planks=planks, solid=solid)


def woodpile(emit, axe=True):
    """Split logs stacked under a shingled lean-to, a chopping block (0.426 high) with an axe in it at x = 1.6, z = 0.2."""
    planks, solid = MB(), MB()
    rng = random.Random(77)
    for sx in (-1, 1):
        cylinder(planks, v3(sx * 0.97, -0.3, -0.32), v3(sx * 0.97, 1.42, -0.32), 0.05, 0.045, 8, DARK)
        cylinder(planks, v3(sx * 0.97, -0.3, 0.32), v3(sx * 0.97, 1.14, 0.32), 0.05, 0.045, 8, DARK)
        beam(planks, v3(sx * 0.97, 1.47, -0.45), v3(sx * 0.97, 1.05, 0.5), 0.028, 0.028, DARK)
        box(planks, v3(sx * 0.6, 0.0, 0), (0.05, 0.045, 0.36), DARK)
    slope = math.atan2(0.42, 0.95)
    for row in range(6):
        x = -1.15
        while x < 1.13:
            w = min(rng.uniform(0.12, 0.2), 1.15 - x)
            t = 0.95 - 0.175 * row + rng.uniform(-0.015, 0.015)
            box(planks, v3(x + w / 2, 1.53 - math.sin(slope) * (t - 0.1), -0.48 + math.cos(slope) * (t - 0.1)), (w / 2 - 0.004, 0.011, 0.13), shade((0.95, 0.78, 0.64), rng.uniform(0.62, 0.98)), M=rot_x(slope - 0.07), ch=0)
            x += w
    for row in range(6):
        n = 8 - (row % 2)
        for i in range(n):
            x = -0.8 + i * 0.229 + (0.114 if row % 2 else 0)
            y = 0.15 + row * 0.165
            c = shade(hexc('#7a5c44'), rng.uniform(0.75, 1.1))
            z = rng.uniform(-0.03, 0.03)
            split = rng.random() < 0.45
            r = rng.uniform(0.088, 0.105)
            if split:                                                     # a split log: bark on one side, pale wood on two
                a = rng.uniform(0, 6.28)
                P = [(math.cos(a + k * 2.09) * r * 1.05, math.sin(a + k * 2.09) * r * 1.05) for k in range(3)]
                for k in range(3):
                    (x0, y0), (x1, y1) = P[k], P[(k + 1) % 3]
                    nn = norm(v3(y1 - y0, -(x1 - x0), 0))
                    cc = c if k == 0 else shade(hexc('#c9a474'), rng.uniform(0.85, 1.05))
                    ids = [solid.add(v3(x + px, y + py, z + pz), nn, cc) for px, py, pz in ((x0, y0, -0.3), (x0, y0, 0.3), (x1, y1, 0.3), (x1, y1, -0.3))]
                    solid.quad(*ids)
                for s in (-1, 1):
                    ids = [solid.add(v3(x + px, y + py, z + 0.3 * s), v3(0, 0, s), hexc('#d8b98a')) for px, py in P]
                    solid.tri(*(ids if s > 0 else ids[::-1]))
            else:
                cylinder(solid, v3(x, y, z - 0.3), v3(x, y, z + 0.3), r, r, 9, c, cap=False)
                for s in (-1, 1):
                    lathe(solid, [(r, 0.0), (r * 0.9, 0.002), (r * 0.6, 0.003), (r * 0.56, 0.0035), (r * 0.3, 0.004), (0.0, 0.005)], 9, WHITE, at=(x, y, z + 0.3 * s), M=rot_x(s * math.pi / 2), cols=[shade(c, 0.8), hexc('#d8b98a'), hexc('#cfa974'), hexc('#a8855a'), hexc('#dcbf92'), hexc('#a8855a')])
    lathe(solid, [(0.31, -0.2), (0.27, 0.05), (0.255, 0.4), (0.24, 0.42), (0.16, 0.423), (0.155, 0.424), (0.0, 0.426)], 16, hexc('#7a5c44'), at=(1.6, 0, 0.2), cols=[hexc('#5a4433'), hexc('#6f5440'), hexc('#7f6049'), hexc('#cfa974'), hexc('#d8b98a'), hexc('#a8855a'), hexc('#dcbf92')])
    if axe:
        Ma = rot_z(-0.6)
        b = v3(1.56, 0.44, 0.2)
        q = lambda x, y, z=0.0: b + Ma @ v3(x, y, z)
        tube(solid, [q(0, 0.02), q(0.01, 0.25), q(-0.01, 0.5), q(0.02, 0.72), q(0.05, 0.78)], [0.019, 0.017, 0.016, 0.018, 0.022], 8, [WOOD_PALE] * 5, [(0, 0)] * 5, squash=[(1.3, 0.8)] * 5)
        prof = [(-0.05, 0.035, 0.022), (0.03, 0.035, 0.022), (0.09, 0.05, 0.012), (0.14, 0.075, 0.002)]            # axe head: x, half height, half thickness
        prev = None
        for x, hy, hz in prof:
            cs = [solid.add(q(x, 0.04 + sy * hy, sz * hz), Ma @ norm(v3(0.1, sy * 0.3, sz)), STEEL if x > 0.05 else IRON) for sy, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            if prev:
                for k in range(4):
                    solid.quad(prev[k], cs[k], cs[(k + 1) % 4], prev[(k + 1) % 4])
            else:
                solid.quad(cs[0], cs[1], cs[2], cs[3])
            prev = cs
    for k in range(16):                                                   # chips on the ground
        a, d = rng.uniform(0, 6.28), rng.uniform(0.32, 0.62)
        box(solid, v3(1.6 + math.cos(a) * d, 0.012, 0.2 + math.sin(a) * d), (rng.uniform(0.02, 0.04), 0.005, 0.014), hexc('#d8b98a'), M=rot_y(rng.uniform(0, 3)), ch=0)
    out(emit, 'woodpile', tri_planks=planks, solid=solid)


# ------------------------------------------------------------------ shrine
def shrine(emit):
    """Wayside shrine, 1.9 m high: a small lacquered house with a tiled, upswept roof on a stone plinth. In front an incense
    burner at (0, 0.66, 0.62) and a tray of fortune sticks at (0.46, 0.6, 0.55)."""
    rng = random.Random(9)
    rk, solid, tile, glow = MB(), MB(), MB(), MB()
    S = (0.72, 0.7, 0.66)
    for i in range(2):
        for k in range(3):
            box(rk, v3(-0.6 + 0.6 * k, -0.06 + 0.0 * i, -0.42 + 0.84 * i), (0.297, 0.2, 0.417), shade(S, rng.uniform(0.82, 1.0)))
    box(rk, v3(0, 0.2, -0.12), (0.74, 0.075, 0.55), shade(S, 1.0)); box(rk, v3(0, 0.33, -0.16), (0.62, 0.07, 0.44), shade(S, 0.92)); box(rk, v3(0, 0.425, -0.16), (0.68, 0.035, 0.5), shade(S, 1.08))
    w, d, y0, h, cz = 0.46, 0.32, 0.46, 0.74, -0.2
    box(solid, v3(0, y0 + 0.03, cz), (w + 0.07, 0.03, d + 0.07), LACQUER_D)
    box(solid, v3(0, y0 + h / 2, cz - 0.03), (w - 0.02, h / 2, d - 0.05), shade(LACQUER, 0.9), ch=0)
    zf = cz + d
    for sx in (-1, 1):
        for z in (zf, cz - d):
            lathe(solid, [(0.045, y0 + 0.06), (0.036, y0 + 0.1), (0.034, y0 + h - 0.05), (0.045, y0 + h)], 12, LACQUER, at=(sx * w, 0, z), cols=[GOLD, LACQUER, LACQUER, GOLD])
        box(solid, v3(sx * w, y0 + h - 0.06, cz), (0.026, 0.04, d), LACQUER_D)
        # lattice door leaves standing ajar
        M = rot_y(-sx * 1.0)
        hinge = v3(sx * (w - 0.05), y0 + 0.36, zf - 0.02)
        q = lambda x, y: hinge + M @ v3(-sx * x, y, 0)
        for x in (0.015, 0.34):
            box(solid, q(x, 0), (0.014, 0.28, 0.014), LACQUER_D, M=M, ch=0)
        for y in (-0.27, -0.06, 0.27):
            box(solid, q(0.178, y), (0.165, 0.013, 0.013), LACQUER_D, M=M, ch=0)
        box(solid, q(0.178, -0.165), (0.155, 0.095, 0.006), LACQUER, M=M, ch=0)
        for i in range(4):
            box(solid, q(0.075 + 0.07 * i, 0.105), (0.006, 0.16, 0.006), GOLD, M=M, ch=0); 
        for i in range(4):
            box(solid, q(0.178, -0.01 + 0.07 * i), (0.155, 0.006, 0.006), GOLD, M=M, ch=0)
    box(solid, v3(0, y0 + 0.38, zf - 0.075), (w - 0.06, 0.32, 0.004), hexc('#3a1d18'), ch=0)            # the dark inside
    lathe(solid, [(0.11, 0.0), (0.12, 0.03), (0.09, 0.05), (0.1, 0.12), (0.115, 0.2), (0.085, 0.3), (0.05, 0.33), (0.062, 0.38), (0.058, 0.43), (0.03, 0.47), (0.0, 0.48)], 16, GOLD, at=(0, y0 + 0.08, zf - 0.02),
          cols=[LACQUER_D, GOLD, shade(GOLD, 0.7)] + [shade(GOLD, f) for f in (0.95, 1.05, 1.0, 0.85, 1.05, 1.1, 0.9, 1.0)])     # the figure
    box(solid, v3(0, y0 + h - 0.06, zf), (w, 0.05, 0.03), LACQUER)
    for k in range(5):
        box(solid, v3((k - 2) * 0.17, y0 + h - 0.06, zf + 0.004), (0.05, 0.018, 0.03), GOLD if k % 2 == 0 else hexc('#2f7f6e'), ch=0)
    for k in range(3):
        box(solid, v3(0, y0 + h + 0.018 + 0.03 * k, cz), (w + 0.05 + 0.045 * k, 0.015, d + 0.05 + 0.045 * k), [LACQUER_D, GOLD, LACQUER][k], ch=0)
    # curved gable roof: two slopes with tile ribs, ends swept up, a ridge with fish tails
    ye, rise, over, half = y0 + h + 0.09, 0.42, d + 0.3, w + 0.26

    def roof(x, t, s, off=0.0):
        """t: 0 at the ridge, 1 at the eave; s: which slope."""
        lift = 0.07 * abs(x / half) ** 3
        yy = ye + rise * max(0.0, 1 - t) ** 1.55 - 0.03 * t + lift * (0.5 + 0.5 * t)
        return v3(x, yy + off, cz + s * over * t)
    for s in (-1, 1):
        sheet(tile, lambda u, v, s=s: roof(-half + 2 * half * u, v, s), 14, 8, TILE, flip=s < 0)
        sheet(solid, lambda u, v, s=s: roof(-half + 2 * half * u, v, s, -0.035), 8, 5, LACQUER_D, flip=s > 0)
        sheet(solid, lambda u, v, s=s: roof(-half + 2 * half * u, 1.0, s, -0.035 * (1 - v)), 8, 1, LACQUER, flip=s > 0)
        for k in range(15):
            x = -half + 0.03 + (2 * half - 0.06) * k / 14
            pts = [roof(x, t, s, 0.012) for t in np.linspace(0.04, 1.02, 8)]
            tube(tile, pts, [0.021] * 8, 6, [shade(TILE_L, 0.9 + 0.12 * (i % 2)) for i in range(8)], [(0, 0)] * 8, start_normal=UP)
            sphere(tile, pts[-1], 0.026, shade(TILE_L, 1.2), 6)
        for sx in (-1, 1):
            tube(tile, [roof(sx * half, t, s, 0.02) for t in np.linspace(0, 1.05, 8)] + [roof(sx * half, 1.05, s, 0.02) + v3(sx * 0.02, 0.05, s * 0.05)], [0.034] * 8 + [0.014], 7, [shade(TILE, 0.7)] * 9, [(0, 0)] * 9, start_normal=UP)
    for sx in (-1, 1):                                                    # gable boards
        a, b, c = roof(sx * (w - 0.02), 0.03, 1, -0.03), roof(sx * (w - 0.02), 0.62, 1, -0.03), roof(sx * (w - 0.02), 0.62, -1, -0.03)
        ids = [solid.add(p, v3(sx, 0, 0), LACQUER) for p in (a, b, c)]
        solid.tri(*(ids if sx < 0 else ids[::-1]))
        lathe(solid, [(0.05, 0), (0.045, 0.012), (0.0, 0.014)], 12, GOLD, at=(a + b + c) / 3 + v3(sx * 0.002, 0, 0), M=rot_z(-sx * math.pi / 2))
    rp = [roof(-half + 2 * half * u, 0, 1, 0.045) for u in np.linspace(0, 1, 11)]
    tube(tile, rp, [0.042] * 11, 8, [shade(TILE, 0.75)] * 11, [(0, 0)] * 11, start_normal=UP)
    for sx in (-1, 1):
        e = roof(sx * half, 0, 1, 0.05)
        tube(solid, [e, e + v3(sx * 0.05, 0.05, 0), e + v3(sx * 0.04, 0.13, 0), e + v3(-sx * 0.02, 0.17, 0)], [0.045, 0.04, 0.025, 0.008], 8, [GOLD] * 4, [(0, 0)] * 4)
    lathe(solid, [(0.03, 0.0), (0.05, 0.03), (0.03, 0.06), (0.042, 0.1), (0.0, 0.16)], 12, GOLD, at=(0, ye + rise + 0.07, cz))
    # lanterns under the eave, stone lamps on the plinth
    for sx in (-1, 1):
        p = roof(sx * (half - 0.08), 0.97, 1, -0.04)
        cylinder(solid, p, p - UP * 0.06, 0.004, 0.004, 4, IRON)
        lathe(glow, [(0.02, -0.2), (0.05, -0.17), (0.058, -0.13), (0.05, -0.09), (0.02, -0.06)], 10, hexc('#ff6a3c'), at=p, cols=[hexc('#d93a26'), hexc('#ff5a36'), hexc('#ff8a4a'), hexc('#ff5a36'), hexc('#d93a26')], cap=True)
        cylinder(solid, p - UP * 0.2, p - UP * 0.29, 0.008, 0.003, 5, RED)
        c = (sx * 0.72, 0.0, 0.42)
        lathe(rk, [(0.12, 0.12), (0.11, 0.2), (0.05, 0.24), (0.045, 0.44), (0.1, 0.5), (0.1, 0.53)], 8, S, at=c)
        for k in range(4):
            a = k * math.pi / 2 + 0.785
            box(rk, v3(c[0] + math.cos(a) * 0.075, 0.6, c[2] + math.sin(a) * 0.075), (0.015, 0.075, 0.015), S, M=rot_y(-a), ch=0)
        lathe(glow, [(0.0, 0.54), (0.04, 0.55), (0.04, 0.65), (0.0, 0.66)], 8, hexc('#ffd98a'), at=c)
        lathe(rk, [(0.17, 0.66), (0.165, 0.69), (0.07, 0.77), (0.03, 0.79), (0.04, 0.82), (0.0, 0.86)], 8, S, at=c)
    # altar stone with a bronze burner, sticks of incense, a tray of fruit and a cup of fortune sticks
    box(rk, v3(0, 0.28, 0.62), (0.5, 0.2, 0.14), shade(S, 0.96)); box(rk, v3(0, 0.49, 0.62), (0.56, 0.03, 0.18), shade(S, 1.1))
    B = hexc('#8a6a3c')
    lathe(solid, [(0.05, 0.03), (0.09, 0.05), (0.1, 0.09), (0.085, 0.12), (0.1, 0.14), (0.092, 0.14), (0.08, 0.12), (0.0, 0.12)], 16, B, at=(0, 0.52, 0.62), cols=[shade(B, 0.7), B, shade(B, 1.15), B, shade(B, 1.3), shade(B, 0.8), hexc('#b0a898'), hexc('#c4bcab')])
    for k in range(3):
        a = k * math.tau / 3
        cylinder(solid, v3(math.cos(a) * 0.06, 0.52, 0.62 + math.sin(a) * 0.06), v3(math.cos(a) * 0.07, 0.57, 0.62 + math.sin(a) * 0.07), 0.012, 0.016, 6, B)
        p = v3((k - 1) * 0.03, 0.64, 0.62)
        cylinder(solid, p, p + v3((k - 1) * 0.02, 0.2, 0), 0.004, 0.0035, 5, hexc('#8f3a2a'))
        sphere(glow, p + v3((k - 1) * 0.02, 0.2, 0), 0.007, hexc('#ff7a30'), 5)
    lathe(solid, [(0.04, 0.0), (0.02, 0.03), (0.1, 0.05), (0.11, 0.06), (0.0, 0.052)], 16, LACQUER, at=(-0.33, 0.52, 0.62))
    for k in range(4):
        citrus(solid, v3(-0.33 + 0.04 * math.cos(k * 2.09) * (k < 3), 0.605 + 0.05 * (k == 3), 0.62 + 0.04 * math.sin(k * 2.09) * (k < 3)), 0.034, hexc('#f28c28'), rng)
    lathe(solid, [(0.045, 0.0), (0.05, 0.01), (0.05, 0.15), (0.042, 0.15), (0.042, 0.1), (0.0, 0.1)], 12, hexc('#a8793a'), at=(0.34, 0.52, 0.62), cols=[LACQUER_D, LACQUER, LACQUER, GOLD, hexc('#3a241a'), hexc('#3a241a')])
    for k in range(11):
        a = k * 2.4
        r = 0.009 * math.sqrt(k)
        p = v3(0.34 + math.cos(a) * r, 0.62, 0.62 + math.sin(a) * r)
        e = p + v3(math.cos(a) * r * 1.3, 0.16 + 0.02 * (k % 3), math.sin(a) * r * 1.3)
        beam(solid, p, e, 0.005, 0.0025, hexc('#d9b97c'), ch=0); sphere(solid, e, 0.007, RED, 4)
    # a twisted rope with paper streamers across the front
    for i in range(2):
        pts = [v3(-w + 2 * w * t, y0 + h - 0.12 - 0.07 * math.sin(math.pi * t) + 0.012 * math.cos(t * 40 + i * math.pi), zf + 0.05 + 0.012 * math.sin(t * 40 + i * math.pi)) for t in np.linspace(0, 1, 40)]
        tube(solid, pts, [0.013] * 40, 5, [shade(ROPE, 0.95 + 0.1 * i)] * 40, [(0, 0)] * 40, cap=False)
    for t in (0.2, 0.5, 0.8):
        for k in range(3):
            box(solid, v3(-w + 2 * w * t + 0.016 * (k % 2), y0 + h - 0.17 - 0.07 * math.sin(math.pi * t) - 0.045 * k, zf + 0.055), (0.02, 0.024, 0.002), PAINT_WHITE, M=rot_z(0.25 if k % 2 else -0.25), ch=0)
    out(emit, 'shrine', rock=rk, solid=solid, glow=glow)
    emit('shrine', 'solid-tile', 0, tile)


def build_props(emit):
    for f in (swing, bench, log_bench, picnic_table, notice_board, sign_board, goods, woodpile, shrine):
        f(emit)
