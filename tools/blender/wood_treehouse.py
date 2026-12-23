"""The tree house in the eastern forest: a shingled hut on a deck that hangs in the fork of a big old tree with three
stems, the smaller look-out round a second tree, the plank walk between them, and the zip line's gate and landing.

Measures the game relies on (src/world/Landmarks.ts): both decks have their top at y = H. House: ladder on the +Z side
(foot at z = 2.98, head at the deck's edge z = 2.42), plank walk from the middle of the +X side (2.4, H, 0), door of the
hut at x = DOOR on its +Z side. Look-out: walk arrives in the middle of the -X side (-1.6, H, 0), cable tied at (1.45, 8.4, 0).
"""
import math
import random

import numpy as np
from forest_plants import BOUGAIN, FRANGIPANI
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD
from scenery_camp import oil_lamp, pillow
from scenery_props import bind
from scenery_tower import beam
from skit import DARK, IRON, PAINT_WHITE, RED, ROPE, TEAL, WARM, YELLOW, lathe, no_veins, rope, sheet, sphere, torus
from wood_kit import BARK, OLD, PEELED, bolt, buttress, coil_round, crown, deck, fern, pole, rail, shingles, stem, vine

H = 6.0
TRUNK = (-1.9, -1.1)
OUTLINE = [(-4.6, -2.2), (-3.2, -3.55), (2.4, -3.55), (2.4, 2.42), (-3.4, 2.42), (-4.6, 1.3)]
HX0, HX1, HZ0, HZ1 = -0.85, 2.25, -3.4, -0.75           # the hut's walls
WALL, RISE = 2.05, 1.5
DOOR = 0.1
BRIDGE = -2.4                                           # x of the way out to the canopy walk, on the +Z side
XM, HALF = (HX0 + HX1) / 2, (HX1 - HX0) / 2
BLOOM = [BOUGAIN[0] if isinstance(BOUGAIN, (list, tuple)) and isinstance(BOUGAIN[0], (list, tuple)) else hexc('#e0479a'), hexc('#fff2e6'), hexc('#ffb46a')]
PAINT = hexc('#3f8f8a')


def lantern(solid, glow, p, s=1.0, hang=0.2):
    """A hanging lantern; p: its middle."""
    p = np.array(p, float)
    lathe(glow, [(0.0, -0.1 * s), (0.05 * s, -0.095 * s), (0.062 * s, 0.0), (0.05 * s, 0.085 * s), (0.0, 0.09 * s)], 10, hexc('#ffd98f'), at=p)
    for y in (-0.115, 0.1):
        lathe(solid, [(0.0, y * s - 0.01), (0.075 * s, y * s - 0.008), (0.078 * s, y * s + 0.01), (0.0, y * s + 0.016)], 10, IRON, at=p)
    lathe(solid, [(0.078 * s, 0.11 * s), (0.03 * s, 0.17 * s), (0.012 * s, 0.19 * s), (0.0, 0.2 * s)], 10, IRON, at=p)
    for a in range(5):
        q = v3(math.cos(a * math.tau / 5), 0, math.sin(a * math.tau / 5)) * 0.07 * s
        cylinder(solid, p + q - UP * 0.11 * s, p + q + UP * 0.11 * s, 0.0045, 0.0045, 4, IRON)
    torus(solid, p + UP * 0.215 * s, 0.022 * s, 0.004, IRON, 10, 4, M=rot_x(math.pi / 2))
    cylinder(solid, p + UP * 0.235 * s, p + UP * (0.235 * s + hang), 0.004, 0.004, 4, IRON)


def braces(wood, solid, at, r, ends, y1, low=3.4, w=0.075):
    """Struts from the trunk out to the edge of a deck, each let into the bark and bolted."""
    for k, (x, z) in enumerate(ends):
        e = v3(x, y1, z)
        d = e - v3(at[0], y1, at[1])
        L = float(np.linalg.norm(d))
        o = d / L
        drop = min(low, (L - r) * 0.95 + 0.25)
        s = v3(at[0], y1 - drop, at[1]) + o * (r * 0.86)
        beam(wood, s, e, w, w * 1.15, shade(DARK, 1.15 + 0.12 * (k % 3)), ch=0.014)
        beam(wood, s - UP * 0.24 + o * 0.03, s + UP * 0.2 + o * 0.1, 0.1, 0.07, shade(DARK, 1.05), ch=0.014)          # the block it stands on
        for q in (-0.12, 0.1):
            bolt(solid, s + UP * q + o * (0.14 + 0.1 * q), o, 0.03)
        bolt(solid, e - (e - s) * 0.03 + np.cross(o, UP) * w, np.cross(o, UP), 0.026)


def lap(wood, rng, M, at, half, y0, y1, holes=(), slope=None, h=0.17, tone=(0.8, 1.0), col=WARM):
    """Lapped boards with a live edge: local x along the wall, y up, z outwards. slope(y) → half width above the eaves."""
    n = round((y1 - y0) / h)
    h = (y1 - y0) / n
    for i in range(n):
        a, b = y0 + i * h, y0 + (i + 1) * h
        m = (a + b) / 2
        w = min(half, slope(m)) if slope else half
        if w < 0.06:
            continue
        spans = [(-w, w)]
        for l, r, lo, hi in holes:
            if lo < m < hi:
                spans = [c for s in spans for c in ((s[0], min(s[1], l)), (max(s[0], r), s[1])) if c[1] - c[0] > 0.02]
        for l, r in spans:
            cuts = [l, r] if r - l < 1.9 else [l, l + (r - l) * rng.uniform(0.35, 0.65), r]
            for p, q in zip(cuts, cuts[1:]):
                t = rng.uniform(*tone)
                box(wood, at + M @ v3((p + q) / 2, m - 0.008, 0.014), ((q - p) / 2 - 0.0025, h / 2 + 0.014, 0.0125), shade(col, t), M=M @ rot_x(-0.085), ch=0.005)


def opening(wood, M, at, l, r, lo, hi, w=0.05, sill=True, col=DARK):
    for x in (l, r):
        box(wood, at + M @ v3(x, (lo + hi) / 2, 0.0), (w / 2, (hi - lo) / 2 + 0.03, 0.062), shade(col, 1.35), M=M)
    box(wood, at + M @ v3((l + r) / 2, hi + 0.03, 0.005), ((r - l) / 2 + w * 1.5, 0.035, 0.07), shade(col, 1.45), M=M)
    if sill:
        box(wood, at + M @ v3((l + r) / 2, lo - 0.02, 0.03), ((r - l) / 2 + w * 1.6, 0.022, 0.1), shade(WARM, 0.9), M=M)


def shutters(solid, M, at, l, r, lo, hi, col):
    w = (r - l) / 2
    for s in (-1, 1):
        x = (l - w / 2 - 0.045) if s < 0 else (r + w / 2 + 0.045)
        for k in range(3):
            box(solid, at + M @ v3(x + (k - 1) * w / 3, (lo + hi) / 2, 0.05), (w / 6 - 0.003, (hi - lo) / 2 + 0.02, 0.011), shade(col, (0.9, 1.0, 0.94)[k]), M=M, ch=0.004)
        for y in (lo + 0.1, hi - 0.1):
            box(solid, at + M @ v3(x, y, 0.066), (w / 2 - 0.015, 0.028, 0.008), shade(col, 0.8), M=M, ch=0.003)
        a = math.atan2(hi - lo - 0.26, w - 0.05) * s
        box(solid, at + M @ v3(x, (lo + hi) / 2, 0.065), (math.hypot(w - 0.05, hi - lo - 0.26) / 2, 0.024, 0.007), shade(col, 0.85), M=M @ rot_z(a), ch=0.003)


def flower_box(wood, bloom, rng, M, at, x, y, w):
    box(wood, at + M @ v3(x, y, 0.15), (w, 0.075, 0.085), shade(WARM, 0.85), M=M)
    box(wood, at + M @ v3(x, y + 0.07, 0.15), (w + 0.02, 0.014, 0.1), shade(WARM, 1.0), M=M)
    for s in (-1, 1):
        box(wood, at + M @ v3(x + s * w * 0.7, y - 0.11, 0.1), (0.018, 0.05, 0.06), DARK, M=M)
    for k in range(11):
        p = at + M @ v3(x + rng.uniform(-w, w) * 0.92, y + 0.07, 0.15 + rng.uniform(-0.04, 0.06))
        o = M @ v3(rng.uniform(-0.1, 0.1), rng.uniform(0.08, 0.2), rng.uniform(-0.02, 0.12))
        if k % 3 == 0:                                                      # some hang over the edge
            o = M @ v3(rng.uniform(-0.1, 0.1), -0.22, 0.2)
        vine(bloom, rng, [p, p + o * 0.55 + UP * 0.05, p + o], 0.006, 8, 0.06, BLOOM)


def hut(wood, solid, glow, cloth, bloom, rng):
    A = v3(XM, H, HZ1)
    F, B = np.eye(3), rot_y(math.pi)
    R, L = rot_y(math.pi / 2), rot_y(-math.pi / 2)
    zc, zl = (HZ0 + HZ1) / 2, (HZ1 - HZ0) / 2
    slope = lambda y: HALF * max(0.0, 1 - (y - WALL) / RISE) if y > WALL else HALF
    # ---- frame
    for x in (HX0, HX1):
        for z in (HZ0, HZ1):
            box(wood, v3(x, H + WALL / 2, z), (0.07, WALL / 2, 0.07), shade(DARK, 1.35))
        for y in (0.05, WALL):
            beam(wood, v3(x, H + y, HZ0 - 0.1), v3(x, H + y, HZ1 + (0.1 if y < 1 else 0.68)), 0.06, 0.06, shade(DARK, 1.25))
    for z in (HZ0, HZ1):
        beam(wood, v3(HX0 - 0.12, H + WALL + 0.03, z), v3(HX1 + 0.12, H + WALL + 0.03, z), 0.055, 0.07, shade(DARK, 1.3))
    # ---- walls
    dl, dr = DOOR - 0.45, DOOR + 0.45
    wx = 1.5                                                                # the front window
    front = [(dl - XM, dr - XM, 0.0, 1.98), (wx - 0.3 - XM, wx + 0.3 - XM, 0.85, 1.6)]
    lap(wood, rng, F, A, HALF, 0.1, WALL + RISE, [*front, (-0.27, 0.27, 2.42, 2.94)], slope)
    lap(wood, rng, B, v3(XM, H, HZ0), HALF, 0.1, WALL + RISE, [(-0.27, 0.27, 2.42, 2.94)], slope)
    side = (-0.42, 0.42, 0.85, 1.6)
    lap(wood, rng, R, v3(HX1, H, zc), zl, 0.1, WALL, [side])
    lap(wood, rng, L, v3(HX0, H, zc), zl, 0.1, WALL)
    for M, at, op in ((F, A, front[1]), (R, v3(HX1, H, zc), side)):
        l, r, lo, hi = op
        opening(wood, M, at, l, r, lo, hi)
        box(wood, at + M @ v3((l + r) / 2, (lo + hi) / 2, 0.0), (0.014, (hi - lo) / 2, 0.014), shade(DARK, 1.4), M=M, ch=0)
        box(wood, at + M @ v3((l + r) / 2, (lo + hi) / 2 + 0.1, 0.0), ((r - l) / 2, 0.014, 0.014), shade(DARK, 1.4), M=M, ch=0)
        shutters(solid, M, at, l, r, lo, hi, PAINT)
        flower_box(wood, bloom, rng, M, at, (l + r) / 2, lo - 0.13, (r - l) / 2 + 0.03)
    for M, at in ((F, A), (B, v3(XM, H, HZ0))):                             # round windows in the gables
        c = at + M @ v3(0, 2.68, 0.02)
        torus(wood, c, 0.27, 0.034, shade(DARK, 1.5), 24, 8, M=M @ rot_x(math.pi / 2))
        for k in range(8):                                                 # the boards run in under a ring
            a = (k + 0.5) * math.pi / 4
            box(wood, c + M @ v3(math.cos(a) * 0.33, math.sin(a) * 0.33, 0.012), (0.135, 0.04, 0.014), shade(WARM, 0.75 + 0.1 * (k % 2)), M=M @ rot_z(a + math.pi / 2), ch=0.004)
        for q in (0, math.pi / 2):
            box(wood, c, (0.26, 0.012, 0.012), shade(DARK, 1.5), M=M @ rot_z(q), ch=0)
    # ---- the arched doorway: jambs, voussoirs of wood, boards that fill its corners
    c = A + v3(DOOR - XM, 1.5, 0)
    for s in (-1, 1):
        box(wood, A + v3(DOOR - XM + s * 0.47, 0.77, 0.012), (0.035, 0.77, 0.075), shade(DARK, 1.5))
    for k in range(9):
        a = math.pi * (k + 0.5) / 9
        box(wood, c + v3(math.cos(a) * 0.475, math.sin(a) * 0.475, 0.012), (0.09, 0.036, 0.078), shade(DARK, 1.45 + 0.12 * (k % 2)), M=rot_z(a + math.pi / 2), ch=0.006)
    for s in (-1, 1):
        for k in range(5):
            x = 0.445 - (k + 0.5) * 0.07
            y = math.sqrt(max(0.0, 0.47 ** 2 - x * x))
            if y < 0.47:
                box(wood, c + v3(s * x, (y + 0.49) / 2, 0.014), (0.0345, (0.49 - y) / 2 + 0.01, 0.0125), shade(WARM, 0.86 + 0.05 * (k % 2)), ch=0)
    box(wood, A + v3(DOOR - XM, 0.012, 0.03), (0.47, 0.014, 0.13), shade(WARM, 0.8))
    # the leaf stands open, inside against the wall
    M = rot_y(math.radians(97))
    hinge = v3(dl + 0.03, H, HZ1 - 0.05)
    for k in range(5):
        x = (k + 0.5) * 0.86 / 5
        top = 1.5 + math.sqrt(max(0.0, 0.43 ** 2 - (x - 0.43) ** 2))
        box(solid, hinge + M @ v3(x, 0.03 + (top - 0.03) / 2, 0), (0.0835, (top - 0.03) / 2, 0.018), shade(PAINT, (1.0, 0.92, 1.05, 0.95, 1.0)[k]), M=M, ch=0.006)
    for y in (0.35, 1.35):
        for sd in (-1, 1):
            box(solid, hinge + M @ v3(0.42, y, sd * 0.026), (0.4, 0.05, 0.009), shade(PAINT, 0.75), M=M, ch=0.003)
            box(solid, hinge + M @ v3(0.3, y, sd * 0.037), (0.29, 0.014, 0.003), IRON, M=M, ch=0)
    torus(solid, hinge + M @ v3(0.74, 0.92, 0.045), 0.045, 0.007, hexc('#c9a14a'), 14, 5, M=M @ rot_x(math.pi / 2))
    # ---- roof: a bell-cast gable with a ridge that sags a little; the front runs out over a porch
    over, z0, z1 = 0.42, HZ0 - 0.35, HZ1 + 0.82
    run = HALF + over
    ry = lambda z: H + WALL + RISE + 0.12 + 0.09 * ((z - zc) / 1.9) ** 2

    def surf(sg):
        def f(u, t):
            q = t * run
            y = ry(u) - RISE * (q / HALF) + 0.34 * max(0.0, t - 0.45) ** 1.7
            return v3(XM + sg * q, y, u)
        return f
    for sg in (-1, 1):
        S = surf(sg)
        shingles(wood, rng, S, z0, z1, 12, moss=0.55 if sg < 0 else 0.3)
        for f in (False, True):                                            # sarking under the shakes, seen from inside
            sheet(wood, lambda u, v: S(z0 + (z1 - z0) * u, v) + UP * (0.0 if f else -0.03), 3, 7, shade(WARM, 0.62 if f == (sg < 0) else 0.8), flip=f if sg > 0 else not f)
        for z in np.linspace(z0 + 0.12, z1 - 0.12, 7):                      # rafters with cut tails
            for i in range(4):
                beam(wood, S(z, 0.02 + i * 0.24) - UP * 0.085, S(z, 0.02 + (i + 1) * 0.24) - UP * 0.085, 0.028, 0.045, shade(DARK, 1.3), ch=0)
        for z in (z0 - 0.02, z1 + 0.02):                                    # barge boards that follow the curve
            for i in range(6):
                beam(wood, S(z, i / 6) - UP * 0.02, S(z, (i + 1) / 6 + 0.012) - UP * 0.02, 0.018, 0.085, shade(DARK, 1.55), ch=0.004)
        beam(wood, S(z0, 1.0) - UP * 0.02, S(z1, 1.0) - UP * 0.02, 0.022, 0.028, shade(DARK, 1.4), ch=0.004)
    for i in range(9):                                                      # ridge boards
        a, b = z0 - 0.03 + (z1 - z0 + 0.06) * i / 9, z0 - 0.03 + (z1 - z0 + 0.06) * (i + 1) / 9 + 0.03
        for sg in (-1, 1):
            box(wood, v3(XM + sg * 0.062, (ry(a) + ry(b)) / 2 + 0.032, (a + b) / 2), (0.085, 0.011, (b - a) / 2), shade(OLD, 0.95 + 0.1 * (i % 2)), M=rot_z(-sg * 0.76), ch=0.004)
    pole(wood, v3(XM, ry(z1) - 0.35, z1 + 0.05), v3(XM, ry(z1) + 0.5, z1 + 0.05), 0.03, OLD, 0.018, 8, 0, 1, 2)
    sphere(solid, v3(XM, ry(z1) + 0.52, z1 + 0.05), 0.045, hexc('#d9a13a'), 10)
    beam(wood, v3(XM, H + WALL + RISE - 0.06, z0 + 0.05), v3(XM, H + WALL + RISE - 0.06, z1), 0.035, 0.06, shade(DARK, 1.2))
    # knees under the porch roof
    for x in (HX0, HX1):
        pts = [v3(x, H + 1.35, HZ1 + 0.07), v3(x, H + 1.62, HZ1 + 0.16), v3(x, H + 1.86, HZ1 + 0.36), v3(x, H + WALL - 0.05, HZ1 + 0.62)]
        tube(wood, pts, [0.035, 0.042, 0.042, 0.035], 6, [shade(DARK, 1.5)] * 4, [(0, 0)] * 4)
    # ---- inside
    inner = HZ0 + 0.06
    box(wood, v3(0.45, H + 0.43, inner + 0.27), (1.2, 0.022, 0.25), shade(WARM, 1.0))
    box(wood, v3(0.45, H + 0.36, inner + 0.49), (1.2, 0.055, 0.016), shade(DARK, 1.5))
    for x in (-0.7, 0.45, 1.6):
        box(wood, v3(x, H + 0.21, inner + 0.27), (0.028, 0.2, 0.22), shade(DARK, 1.4))
    for x, col, a in ((-0.42, hexc('#c4533f'), 0.25), (1.32, hexc('#e5b04a'), -0.3)):
        pillow(solid, v3(x, H + 0.6, inner + 0.12), (0.19, 0.17, 0.07), col, rot_y(a) @ rot_x(-0.25), n=8)
    # a round rag rug
    for k in range(6):
        r0, r1 = k * 0.115, (k + 1) * 0.115
        lathe(solid, [(r1, 0.0), (r1 - 0.012, 0.012), (r0 + 0.01, 0.012), (r0, 0.004)], 26, [hexc('#e9dcc0'), hexc('#c4533f'), hexc('#e5b04a'), hexc('#4f8f97'), hexc('#e9dcc0'), hexc('#b5483b')][k], at=(0.55, H + 0.002, -1.85))
    # shelf over the bench: books, a jar of shells, a spyglass
    sy = H + 1.42
    box(wood, v3(0.45, sy, inner + 0.12), (0.95, 0.016, 0.11), shade(WARM, 0.95))
    for x in (-0.35, 1.25):
        box(wood, v3(x, sy - 0.09, inner + 0.08), (0.014, 0.08, 0.07), DARK)
    x = -0.4
    for k, (w, h, col) in enumerate(((0.03, 0.2, '#a8382c'), (0.022, 0.17, '#2d6f8e'), (0.036, 0.22, '#5d7f3f'), (0.026, 0.18, '#d9a13a'), (0.03, 0.21, '#7a4a78'), (0.024, 0.16, '#c9b283'))):
        box(solid, v3(x + w, sy + 0.017 + h / 2, inner + 0.11), (w - 0.002, h / 2, 0.07), hexc(col), M=rot_z(-0.16 if k == 5 else 0), ch=0.003)
        box(solid, v3(x + w, sy + 0.017 + h * 0.8, inner + 0.182), (w - 0.001, 0.007, 0.0015), hexc('#e9d9ae'), ch=0)
        x += 2 * w + (0.02 if k == 4 else 0)
    lathe(solid, [(0.055, 0), (0.06, 0.02), (0.06, 0.13), (0.045, 0.155), (0.045, 0.165)], 14, hexc('#a9cfd0'), at=(0.32, sy + 0.017, inner + 0.12), cap=True)
    lathe(solid, [(0.05, 0.165), (0.05, 0.185)], 12, hexc('#8a6a4a'), at=(0.32, sy + 0.017, inner + 0.12), cap=True)
    for k in range(3):
        cylinder(solid, v3(0.6 + 0.12 * k, sy + 0.05, inner + 0.12), v3(0.735 + 0.12 * k, sy + 0.05, inner + 0.12), 0.033 - 0.005 * k, 0.033 - 0.005 * k, 12, hexc('#c9a14a') if k % 2 else hexc('#5a3a26'))
    # drawings by children, pinned to the wall under the shelf
    for k, (x, tilt) in enumerate(((-0.12, 0.05), (0.42, -0.06), (0.95, 0.03))):
        M, c = rot_z(tilt), v3(x, H + 1.12, inner + 0.045)
        box(solid, c, (0.17, 0.125, 0.002), hexc('#f6f0df'), M=M, ch=0)
        dab = lambda px, py, rx, ry_, col: lathe(solid, [(1.0, 0.0), (0.0, 0.0006)], 12, hexc(col), at=c + M @ v3(px, py, 0.0028), M=M @ np.diag([rx, ry_, 1.0]) @ rot_x(math.pi / 2))
        if k == 0:                                                         # an island with a palm
            dab(0, -0.07, 0.13, 0.03, '#e3c17a'); dab(0.1, 0.07, 0.028, 0.028, '#f0a030')
            box(solid, c + M @ v3(-0.02, -0.005, 0.003), (0.007, 0.06, 0.001), hexc('#7a5230'), M=M @ rot_z(0.12), ch=0)
            for a in (-0.7, 0.1, 0.8, 2.4, 3.2, 3.9):
                box(solid, c + M @ v3(-0.03 + math.cos(a) * 0.03, 0.058 + math.sin(a) * 0.02, 0.0036), (0.032, 0.007, 0.001), hexc('#3f8a3a'), M=M @ rot_z(a), ch=0)
        elif k == 1:                                                       # a cat with a big smile
            dab(0, -0.01, 0.07, 0.065, '#e58a3c'); dab(-0.028, 0.012, 0.009, 0.012, '#2a2a2a'); dab(0.028, 0.012, 0.009, 0.012, '#2a2a2a'); dab(0, -0.012, 0.01, 0.007, '#d9486a')
            for s in (-1, 1):
                box(solid, c + M @ v3(s * 0.045, 0.055, 0.0026), (0.018, 0.018, 0.001), hexc('#e58a3c'), M=M @ rot_z(math.pi / 4), ch=0)
                for q in (-1, 1):
                    box(solid, c + M @ v3(s * 0.085, -0.02 + q * 0.01, 0.0034), (0.03, 0.002, 0.001), hexc('#4a4a4a'), M=M @ rot_z(s * q * 0.18), ch=0)
        else:                                                              # the tree house itself
            dab(0, 0.055, 0.11, 0.05, '#5fa548'); box(solid, c + M @ v3(0, -0.04, 0.003), (0.012, 0.08, 0.001), hexc('#7a5230'), M=M, ch=0)
            box(solid, c + M @ v3(0.005, 0.02, 0.0042), (0.04, 0.03, 0.001), hexc('#d9a13a'), M=M, ch=0)
            box(solid, c + M @ v3(0.005, 0.055, 0.0042), (0.03, 0.03, 0.001), hexc('#b5483b'), M=M @ rot_z(math.pi / 4), ch=0)
        sphere(solid, c + M @ v3(0, 0.112, 0.006), 0.008, RED, 6)
    # a table under the side window: chart, mug, lamp
    tx, tz = 1.96, zc
    box(wood, v3(tx, H + 0.7, tz), (0.22, 0.018, 0.42), shade(WARM, 1.0))
    for sx in (-1, 1):
        for sz in (-1, 1):
            pole(wood, v3(tx + sx * 0.17, H, tz + sz * 0.35), v3(tx + sx * 0.16, H + 0.69, tz + sz * 0.33), 0.022, OLD, 0.02, 7, 0.01, sx + sz * 2, 2)
    sheet(solid, lambda u, v: v3(tx - 0.14 + 0.26 * u, H + 0.7215 + 0.012 * max(0.0, abs(2 * v - 1) - 0.85) * 6, tz - 0.02 + 0.36 * v), 2, 10, lambda u, v: hexc('#e9d9ae') if 0.08 < v < 0.92 else hexc('#c9b283'), flat=True)
    for (a, b, r, col) in ((0.0, 0.16, 0.07, '#7fa36a'), (0.05, 0.24, 0.035, '#8fae74'), (-0.05, 0.09, 0.02, '#c4533f')):
        lathe(solid, [(r, 0.0), (0, 0.001)], 10, hexc(col), at=(tx + a, H + 0.7225, tz + b))
    oil_lamp(solid, glow, v3(tx - 0.02, H + 0.718, tz - 0.22))
    lathe(solid, [(0.034, 0), (0.036, 0.075), (0.031, 0.075), (0.03, 0.01), (0, 0.01)], 14, hexc('#e8f0ee'), at=(tx - 0.1, H + 0.718, tz - 0.34))
    torus(solid, v3(tx - 0.14, H + 0.755, tz - 0.34), 0.02, 0.005, hexc('#e8f0ee'), 12, 5, M=rot_x(math.pi / 2))
    # bunting from corner to corner, a lantern in the middle
    a, b = v3(HX0 + 0.1, H + WALL + 0.2, HZ0 + 0.15), v3(HX1 - 0.1, H + WALL + 0.2, HZ1 - 0.12)
    line = lambda t: a + (b - a) * t - UP * 0.32 * 4 * t * (1 - t)
    tube(solid, [line(k / 14) for k in range(15)], [0.004] * 15, 4, [ROPE] * 15, [(0, 0)] * 15, cap=False)
    d = norm(b - a)
    for k in range(9):
        p, col = line((k + 0.9) / 10.8), [RED, YELLOW, TEAL, PAINT_WHITE][k % 4]
        for sg in (1, -1):
            n = np.cross(d, UP) * sg
            ids = [cloth.add(p - d * 0.075, n, col, (-1, 0)), cloth.add(p + d * 0.075, n, col, (-1, 0)), cloth.add(p - UP * 0.19, n, shade(col, 0.9), (-1, 0), (0.12, k * 0.4))]
            cloth.tri(*(ids if sg < 0 else ids[::-1]))
    lantern(solid, glow, v3(0.5, H + 2.2, -1.95), 1.2, 1.0)
    # ---- at the door: a lantern on a hook, a board for a name over it
    hk = v3(DOOR + 0.62, H + 1.78, HZ1 + 0.05)
    tube(solid, [hk - UP * 0.12, hk + v3(0, 0.02, 0.05), hk + v3(0, 0.05, 0.16), hk + v3(0, 0.0, 0.2)], [0.008] * 4, 6, [IRON] * 4, [(0, 0)] * 4)
    lantern(solid, glow, hk + v3(0, -0.24, 0.2), 1.0, 0.02)
    for s in (-1, 1):
        cylinder(solid, v3(XM + s * 0.42, H + 2.28, z1 - 0.1), v3(XM + s * 0.4, H + 2.62, z1 - 0.1), 0.007, 0.007, 5, ROPE)
    box(wood, v3(XM, H + 2.17, z1 - 0.1), (0.56, 0.13, 0.02), shade(WARM, 0.86), ch=0.012)
    beam(wood, v3(XM - 0.75, H + 2.64, z1 - 0.1), v3(XM + 0.75, H + 2.64, z1 - 0.1), 0.03, 0.035, shade(DARK, 1.4))


def tree_house(emit):
    rng = random.Random(8)
    wood, solid, glow, cloth, bloom, bark, leaf = MB(), MB(), MB(), MB(), MB(), MB(), MB()
    tx, tz = TRUNK
    # ---- the tree: a great trunk, and two stems that grow out of its foot and lean away
    P, R = stem(bark, [(tx + 0.15, -1.6, tz + 0.1), (tx + 0.12, 0.2, tz + 0.08), (tx, 1.8, tz), (tx - 0.06, 3.6, tz - 0.05), (tx, 6.0, tz), (tx + 0.14, 8.2, tz + 0.05), (tx + 0.25, 10.2, tz + 0.1)],
                [1.7, 1.42, 1.06, 0.92, 0.86, 0.8, 0.74], 26, 1, 0.085, 6, 4, cap=False)
    R2 = [(-0.9, 0.1, -1.8), (0.4, 1.7, -2.45), (1.9, 3.7, -2.95), (2.92, 5.6, -3.0), (3.25, 7.6, -2.85), (3.7, 10.0, -2.5), (4.4, 11.8, -2.5)]
    S2, _ = stem(bark, R2, [0.62, 0.5, 0.43, 0.39, 0.35, 0.3, 0.24], 14, 2, 0.09, 4)
    R3 = [(-2.7, 0.1, -0.2), (-3.5, 1.7, 0.9), (-4.5, 3.7, 1.95), (-5.1, 5.7, 2.65), (-5.3, 7.8, 2.95), (-5.6, 10.0, 3.3), (-6.2, 11.8, 3.8)]
    S3, _ = stem(bark, R3, [0.56, 0.45, 0.38, 0.33, 0.3, 0.26, 0.2], 13, 3, 0.09, 4)
    buttress(bark, (tx + 0.1, 0, tz + 0.08), 1.25, [0.35, 1.45, 2.5, 3.3, 4.15, 4.75, 5.75], 5, 2.9, 2.9)
    top = v3(tx + 0.25, 10.0, tz + 0.1)
    arms = []
    for x, y, z, r in ((-1.2, 13.0, -0.6, 0.44), (1.6, 12.2, 1.1, 0.34), (-4.7, 12.4, -2.7, 0.36), (-0.4, 12.2, -4.4, 0.33), (-2.5, 12.2, 2.4, 0.31)):
        e = v3(x, y, z)
        m = top + (e - top) * 0.45 + v3(e[0] - top[0], 0, e[2] - top[2]) * 0.12
        stem(bark, [top - UP * 0.7 + (e - top) * v3(0.02, 0, 0.02), top + (m - top) * 0.45, m, e], [0.6, r * 1.45, r * 1.15, r], 11, x, 0.07, 4, 3, moss=0.7, cap=True)
        arms.append((e, r))
    arms += [(np.array(S2[-1]), 0.24), (np.array(S3[-1]), 0.2)]
    LOBES = [(-1.2, 16.9, -0.8, 4.3, 2.5, 4.3, 0), (3.3, 14.9, 2.2, 3.4, 1.9, 3.3, 1), (-6.4, 15.2, -3.9, 3.5, 2.0, 3.4, 2), (0.2, 14.8, -6.3, 3.4, 1.9, 3.2, 3), (-2.9, 14.8, 5.0, 3.3, 1.9, 3.2, 4),
             (6.1, 13.9, -3.0, 2.9, 1.7, 2.9, 5), (-7.8, 13.8, 5.0, 2.8, 1.6, 2.8, 6), (2.2, 16.2, -3.4, 2.8, 1.6, 2.8, 0), (-4.7, 16.4, 1.6, 2.9, 1.7, 2.9, 0)]
    crown(leaf, bark, LOBES, arms, 71, 2.5, 10, 10, 10.9)
    far = MB()
    crown(far, None, LOBES, arms, 71, 2.5, 10, 10, 10.9, lod=1, twigs=False)
    # what grows on it
    for p, s in ((v3(tx + 0.3, 10.75, tz + 0.7), 0.7), (v3(tx - 0.75, 10.5, tz - 0.2), 0.6), (v3(3.05, 6.9, -2.5), 0.4), (v3(-5.0, 7.3, 2.6), 0.36), (v3(tx + 1.7, 0.1, tz - 1.9), 0.75), (v3(tx - 2.1, 0.05, tz + 1.7), 0.7), (v3(tx + 1.9, 0.0, tz + 1.5), 0.55)):
        fern(bloom, rng, p, s, 10)
    for a0, y0, y1, turn in ((2.3, 0.2, 5.4, 1.6), (4.6, 0.3, 5.5, -1.2), (3.4, 6.3, 10.2, 1.4), (1.1, 6.6, 10.4, -1.0)):
        pts = []
        for k in range(9):
            y = y0 + (y1 - y0) * k / 8
            i = min(range(len(P)), key=lambda q: abs(P[q][1] - y))
            a = a0 + turn * k / 8
            pts.append(v3(P[i][0], y, P[i][2]) + v3(math.cos(a), 0, math.sin(a)) * (R[i] * 1.1 + 0.02))
        vine(bloom, rng, pts, 0.022, 46, 0.13, BLOOM if a0 > 3 else None)
    for x, y, z, L in ((3.9, 11.0, -2.2, 3.0), (-6.0, 11.4, 3.6, 3.6), (-4.2, 12.0, -2.6, 2.6), (1.2, 12.0, 1.0, 1.7), (-3.4, 11.9, -2.3, 3.4), (-5.7, 10.4, 3.4, 2.2)):
        vine(bloom, rng, [v3(x, y, z), v3(x + 0.12, y - L * 0.5, z + 0.05), v3(x + 0.02, y - L, z - 0.04)], 0.014, int(8 * L), 0.12, None, 1.0)

    # ---- what carries the deck: two girders that clasp the trunk, struts, joists, the rim
    for x in (tx - 1.03, tx + 1.03):
        beam(wood, v3(x, H - 0.31, -3.5), v3(x, H - 0.31, 2.36), 0.075, 0.11, shade(DARK, 1.15), ch=0.016)
        for z in (tz - 0.35, tz + 0.35):
            bolt(solid, v3(x + math.copysign(0.078, x - tx), H - 0.31, z), v3(x - tx, 0, 0), 0.04)
    beam(wood, v3(1.75, H - 0.31, -3.5), v3(1.75, H - 0.31, 2.36), 0.075, 0.11, shade(DARK, 1.2), ch=0.016)
    JOISTS = (-3.42, -2.55, -1.1, -0.1, 0.75, 1.6, 2.32)
    for z in JOISTS:
        xl = -4.55 if -2.2 < z < 1.3 else (-4.6 + (abs(z + 2.2) * 1.4 / 1.35) if z < 0 else -4.6 + (z - 1.3) * 1.2 / 1.12)
        spans = [(xl + 0.03, 2.38)] if abs(z - tz) > 0.98 else [(xl + 0.03, tx - 0.98), (tx + 0.98, 2.38)]
        for a, b in spans:
            beam(wood, v3(a, H - 0.13, z), v3(b, H - 0.13, z), 0.045, 0.07, shade(DARK, 1.3), ch=0.01)
    braces(wood, solid, TRUNK, 0.95, [(1.75, 2.0), (1.75, -0.35), (-0.2, 2.2), (-2.6, 2.2), (-4.2, 0.6), (-4.1, -1.9), (-2.6, -3.3), (-0.4, -3.35), (1.6, -3.3)], H - 0.4)
    beam(wood, v3(2.1, H - 0.5, -3.3), v3(3.35, H - 0.62, -2.7), 0.06, 0.08, shade(DARK, 1.2), ch=0.014)              # it rests on the leaning stem
    bind(solid, v3(2.92, H - 0.35, -2.99), norm(v3(0.3, 1.9, 0.05)), 0.4, 6, 0.02)
    beam(wood, v3(-4.2, H - 0.5, 1.5), v3(-5.15, H - 0.55, 2.75), 0.055, 0.075, shade(DARK, 1.2), ch=0.014)
    bind(solid, v3(-5.12, H - 0.25, 2.66), norm(v3(-0.1, 2, 0.15)), 0.34, 6, 0.02)
    deck(wood, solid, OUTLINE, H, 3, (tx, tz, 1.0), joints=JOISTS)
    for (ax, az), (bx, bz) in zip(OUTLINE, OUTLINE[1:] + OUTLINE[:1]):
        o = norm(v3(bz - az, 0, ax - bx)) * -1
        o = o if np.dot(o, v3((ax + bx) / 2 + 1.1, 0, (az + bz) / 2 + 0.5)) > 0 else -o
        beam(wood, v3(ax, H - 0.09, az) + o * 0.02, v3(bx, H - 0.09, bz) + o * 0.02, 0.02, 0.09, shade(DARK, 1.6), ch=0.006)
    # a collar of rope where the trunk comes through
    ringp = [v3(tx + math.cos(a) * 1.0, H + 0.03, tz + math.sin(a) * 1.0) for a in np.linspace(0, math.tau, 41)]
    tube(solid, ringp, [0.032] * 41, 6, [shade(ROPE, 0.82 + 0.14 * (k % 2)) for k in range(41)], [(0, 0)] * 41, cap=False)

    # ---- railings, with gaps for the ladder and the plank walk
    e = 0.09
    F = lambda x, z: v3(x, H, z)
    rail(wood, solid, F(2.4 - e, 2.42 - e), F(0.55, 2.42 - e), 1)
    rail(wood, solid, F(-0.55, 2.42 - e), F(BRIDGE + 0.64, 2.42 - e), 2, posts=(True, False))
    rail(wood, solid, F(BRIDGE - 0.64, 2.42 - e), F(-3.36, 2.42 - e), 2, posts=(False, True))
    for s in (-1, 1):                                                     # and here the bridge to the canopy walk sets out (wood_canopy.py)
        p = F(BRIDGE + s * 0.64, 2.42 - e)
        pole(wood, p - UP * 0.4, p + UP * 1.22, 0.07, OLD, 0.06, 9, 0.004, 8 + s, 2)
        sphere(wood, p + UP * 1.22, 0.065, OLD, 8, squash=(1, 0.5, 1))
        bind(solid, p + UP * 0.95, UP, 0.066, 6, 0.012)
    rail(wood, solid, F(-3.36, 2.42 - e), F(-4.6 + e, 1.27), 3, posts=(False, True))
    rail(wood, solid, F(-4.6 + e, 1.27), F(-4.6 + e, -2.17), 4, posts=(False, True))
    rail(wood, solid, F(-4.6 + e, -2.17), F(-3.17, -3.55 + e), 5, posts=(False, True))
    rail(wood, solid, F(-3.17, -3.55 + e), F(HX0 - 0.12, -3.55 + e), 6, posts=(False, True))
    rail(wood, solid, F(2.4 - e, 2.42 - e), F(2.4 - e, 0.66), 7, posts=(False, False))
    for s in (-1, 1):                                                     # stout posts that hold the ropes of the walk
        pole(wood, v3(2.4 - e, H - 0.4, s * 0.64), v3(2.4 - e, H + 1.22, s * 0.64), 0.07, OLD, 0.06, 9, 0.004, 3 + s, 2)
        sphere(wood, v3(2.4 - e, H + 1.22, s * 0.64), 0.065, OLD, 8, squash=(1, 0.5, 1))
        bind(solid, v3(2.4 - e, H + 0.95, s * 0.64), UP, 0.066, 6, 0.012)
        tube(solid, [v3(2.33, H + 0.95, s * 0.6), v3(2.42, H + 0.95, s * 0.53)], [0.018] * 2, 5, [ROPE] * 2, [(0, 0)] * 2, cap=False)

    cylinder(solid, v3(2.27, H + 1.075, 0.585), v3(2.19, H + 1.09, 0.545), 0.005, 0.004, 5, IRON)
    # ---- the ladder: (rungs as in src/world/Landmarks.ts)
    for s in (-1, 1):
        pole(wood, v3(s * 0.34, -0.4, 3.02), v3(s * 0.33, H + 1.1, 2.4), 0.05, PEELED, 0.04, 9, 0.004, 2 + s, 6)
        sphere(wood, v3(s * 0.33, H + 1.1, 2.4), 0.042, PEELED, 8, squash=(1, 0.6, 1))
        bind(solid, v3(s * 0.332, H + 0.1, 2.485), norm(v3(0, 7.5, -0.6)), 0.05, 5, 0.012)
    for k in range(17):
        t = (k + 1) / 18.5
        y = t * (H + 0.6)
        z = 2.98 - 0.56 * y / (H + 1.35)
        pole(wood, v3(-0.41, y, z), v3(0.41, y, z), 0.026, shade(PEELED, 0.9 + 0.1 * (k % 2)), 0.024, 7, 0.006, k, 2)
        for s in (-1, 1):
            for m in (rot_z(0.7), rot_z(-0.7)):
                torus(solid, v3(s * 0.335, y, z), 0.052, 0.0085, shade(ROPE, 0.85), 8, 3, M=m @ rot_x(math.pi / 2))

    hut(wood, solid, glow, cloth, bloom, rng)

    # ---- on the deck: the hammock, lamps on a cord, a flag
    A, B = v3(tx - 0.86, H + 1.55, tz + 0.55), v3(-5.2, H + 1.75, 2.72)
    d = v3(B[0] - A[0], 0, B[2] - A[2])
    span = float(np.linalg.norm(d)); d = d / span
    s_ = np.cross(UP, d)
    lo, hi = 0.1, 0.1 + 2.05 / span
    sagy = lambda t: A[1] + (B[1] - A[1]) * t - 1.22 * math.sin(math.pi * min(1, t / (lo + hi))) ** 0.8 if t < lo + hi else B[1]

    def bed(u, v):
        t, q = lo + (hi - lo) * u, 2 * v - 1
        w = 0.44 * math.sin(math.pi * u) ** 0.5 + 0.03
        y = H + 1.2 - 0.62 * math.sin(math.pi * u) + 0.2 * q * q * math.sin(math.pi * u)
        return v3(A[0], y, A[2]) + d * span * t + s_ * w * q
    CLOTH = (hexc('#f4ead2'), hexc('#3f8f8a'), hexc('#e5b04a'), hexc('#c4533f'))
    for f in (False, True):
        sheet(cloth, lambda u, v: bed(u, v) - UP * (0.006 if f else 0), 14, 9, lambda u, v: CLOTH[(0, 1, 0, 2, 3, 2, 0, 1, 0)[int(v * 9)]], flip=f, flat=True, wind=lambda u, v: (0.05 * math.sin(math.pi * u), 0.0))
    for u, E in ((0.0, A), (1.0, B)):
        knot = bed(u, 0.5) + (E - bed(u, 0.5)) * 0.32
        for k in range(7):
            q = bed(u, k / 6)
            tube(solid, [q, (q + knot) / 2 - UP * 0.01, knot], [0.005] * 3, 4, [ROPE] * 3, [(0, 0)] * 3, cap=False)
        tube(solid, [knot, E], [0.014, 0.014], 6, [ROPE] * 2, [(0, 0)] * 2, cap=False)
        sphere(solid, knot, 0.028, shade(ROPE, 0.9), 8)
    pillow(solid, bed(0.16, 0.5) + UP * 0.05, (0.2, 0.055, 0.14), hexc('#f4ead2'), rot_y(math.atan2(-d[2], d[0]) + math.pi / 2) @ rot_x(0.0), n=8)
    bind(solid, v3(A[0] + 0.86, A[1], A[2] - 0.55), UP, 0.86, 5, 0.017)
    bind(solid, v3(-5.29, H + 1.75, 2.93), UP, 0.31, 6, 0.017)
    # lamps strung from the gable to the corner post and across to the leaning stem
    corner = v3(2.4 - e, 0, 2.42 - e)
    pole(wood, corner + UP * (H + 0.9), corner + UP * (H + 3.1), 0.036, OLD, 0.024, 8, 0.01, 4, 4)
    for a, b, sag, n in ((v3(XM, H + 3.2, 0.12), corner + UP * (H + 2.6), 0.3, 6), (corner + UP * (H + 2.6), v3(-5.05, H + 3.0, 2.72), 0.62, 15), (v3(-5.05, H + 3.0, 2.72), v3(tx - 0.72, H + 3.4, tz + 0.5), 0.35, 8)):
        f = lambda t: a + (b - a) * t - UP * sag * 4 * t * (1 - t)
        tube(solid, [f(k / 20) for k in range(21)], [0.0055] * 21, 4, [hexc('#3a352e')] * 21, [(0, 0)] * 21, cap=False)
        for k in range(n):
            p = f((k + 0.5) / n)
            cylinder(solid, p, p - UP * 0.045, 0.012, 0.014, 7, IRON)
            lathe(glow, [(0.0, -0.105), (0.02, -0.095), (0.026, -0.07), (0.013, -0.042)], 8, hexc('#ffd68a'), at=p)
    f0 = corner + UP * (H + 3.02)
    for f in (False, True):                                                 # a pennant, sun yellow with a coral edge
        sheet(cloth, lambda u, v: f0 + v3(0.04 + 0.8 * u, -0.02 - 0.03 * u - (0.44 * (v - 0.5) * (1 - 0.86 * u) + 0.22), 0.05 * math.sin(u * 5) + (0.002 if f else 0)), 8, 6,
              lambda u, v: hexc('#e2624a') if abs(v - 0.5) > 0.34 or u < 0.12 else hexc('#f3b93f'), wind=lambda u, v: (0.15 + 0.6 * u, 0.2), flat=True, flip=f)
    # a coil of rope and a bucket by the ladder
    coil_round(solid, (1.98, H + 0.07, 1.98), 0.17, 4)

    emit('treeHouse', 'bark', 0, bark); emit('treeHouse', 'leaf', 0, leaf); emit('treeHouse', 'leaf', 2, far)
    emit('treeHouse', 'tri-wood', 0, wood, **HARD); emit('treeHouse', 'solid', 0, solid, **HARD); emit('treeHouse', 'glow', 0, glow)
    emit('treeHouse', 'canvas', 0, no_veins(cloth)); emit('treeHouse', 'solid-deco', 0, bloom)


# ------------------------------------------------------------------ the look-out
LOOK = [(-1.6, -1.7), (-1.05, -2.35), (1.05, -2.35), (1.6, -1.7), (1.6, 1.6), (-1.6, 1.6)]
STEM2 = (0.0, -1.32)


def gate(wood, solid, x, y0, y1, half, tie):
    """Two posts, a beam with the cable's eye under it at height `tie`, and a small shingled roof."""
    rng = random.Random(4)
    for s in (-1, 1):
        box(wood, v3(x, (y0 + y1) / 2, s * half), (0.075, (y1 - y0) / 2, 0.075), shade(DARK, 1.4), ch=0.016)
        beam(wood, v3(x, y1 - 0.62, s * (half - 0.05)), v3(x, y1 - 0.12, s * (half - 0.5)), 0.04, 0.05, shade(DARK, 1.5))
    beam(wood, v3(x, y1, -half - 0.35), v3(x, y1, half + 0.35), 0.08, 0.1, shade(DARK, 1.35), ch=0.018)
    for s in (-1, 1):
        beam(wood, v3(x - 0.5, y1 + 0.13, s * half), v3(x + 0.5, y1 + 0.13, s * half), 0.05, 0.05, shade(DARK, 1.45))
        S = lambda u, t, s=s: v3(x + s * t * 0.72, y1 + 0.62 - 0.44 * t + 0.1 * max(0, t - 0.5) ** 1.5, u)
        shingles(wood, rng, S, -half - 0.42, half + 0.42, 5, moss=0.5)
        for f in (False, True):
            sheet(wood, lambda u, v: S((2 * u - 1) * (half + 0.4), v) - UP * (0.02 if f else 0.0), 2, 3, shade(WARM, 0.66), flip=f if s > 0 else not f)
        for z in (-half - 0.42, half + 0.42):
            for i in range(3):
                beam(wood, S(z, i / 3), S(z, (i + 1) / 3 + 0.02), 0.016, 0.055, shade(DARK, 1.6), ch=0.004)
        for z in (-half, half):
            beam(wood, v3(x, y1 + 0.56, z), S(z, 0.95) - UP * 0.05, 0.03, 0.035, shade(DARK, 1.3), ch=0)
    beam(wood, v3(x, y1 + 0.57, -half - 0.4), v3(x, y1 + 0.57, half + 0.4), 0.03, 0.04, shade(DARK, 1.3))
    for z in np.linspace(-half - 0.33, half + 0.33, 7):
        for s in (-1, 1):
            box(wood, v3(x + s * 0.06, y1 + 0.655, z), (0.08, 0.01, 0.17), shade(OLD, 0.95), M=rot_z(-s * 0.55), ch=0.004)
    # the eye: a plate round the beam, a shackle, a thimble
    for s in (-1, 1):
        box(solid, v3(x + s * 0.086, y1 - 0.02, 0), (0.007, 0.13, 0.05), IRON)
        for q in (-0.07, 0.07):
            bolt(solid, v3(x + s * 0.093, y1 + q, 0), v3(s, 0, 0), 0.022)
    cylinder(solid, v3(x, y1 - 0.11, 0), v3(x, tie + 0.06, 0), 0.016, 0.016, 8, IRON)
    torus(solid, v3(x, tie, 0), 0.05, 0.014, IRON, 16, 7, M=rot_x(math.pi / 2))


def tree_deck(emit):
    rng = random.Random(15)
    wood, solid, glow, bark, leaf, bloom = MB(), MB(), MB(), MB(), MB(), MB()
    tx, tz = STEM2
    P, R = stem(bark, [(tx + 0.3, -1.6, tz + 0.2), (tx + 0.22, 0.2, tz + 0.15), (tx + 0.05, 2.0, tz + 0.02), (tx, 4.2, tz), (tx, 6.2, tz), (tx - 0.08, 8.6, tz - 0.05), (tx - 0.2, 11.0, tz - 0.2)],
                [0.95, 0.76, 0.52, 0.45, 0.42, 0.37, 0.3], 18, 6, 0.09, 5, cap=True)
    buttress(bark, (tx + 0.2, 0, tz + 0.12), 0.72, [0.1, 1.3, 2.6, 3.7, 4.9, 5.6], 9, 1.9, 1.7)
    top, arms = np.array(P[-3]), []
    for x, y, z, r in ((-0.2, 12.6, -1.6, 0.24), (1.5, 11.9, -0.6, 0.18), (-1.9, 12.0, -0.6, 0.18), (0.1, 11.9, -3.4, 0.17)):
        e = v3(x, y, z)
        stem(bark, [top - UP * 0.4, top + (e - top) * 0.4 + v3(x - tx, 0, z - tz) * 0.12, e], [0.3, r * 1.3, r], 8, x + 2, 0.06, 4, 3)
        arms.append((e, r))
    LOBES = [(-0.3, 15.4, -1.8, 2.9, 1.9, 2.9, 0), (2.7, 13.7, 0.0, 2.4, 1.4, 2.3, 1), (-3.0, 13.8, 0.1, 2.4, 1.4, 2.4, 2), (0.2, 13.6, -4.6, 2.4, 1.4, 2.4, 3), (-0.2, 13.9, 1.6, 2.2, 1.3, 2.2, 1)]
    crown(leaf, bark, LOBES, arms, 72, 2.2, 9, 9, 11.0)
    far = MB()
    crown(far, None, LOBES, arms, 72, 2.2, 9, 9, 11.0, lod=1, twigs=False)
    fern(bloom, rng, v3(tx - 0.35, 9.6, tz), 0.45, 9); fern(bloom, rng, v3(tx + 1.0, 0.1, tz - 1.0), 0.6, 10); fern(bloom, rng, v3(tx - 1.1, 0.1, tz + 0.6), 0.55, 10)
    for a0, y0, y1, turn in ((2.6, 0.2, 5.3, 2.2), (4.4, 6.4, 11, -1.9)):
        pts = []
        for k in range(9):
            y = y0 + (y1 - y0) * k / 8
            i = min(range(len(P)), key=lambda q: abs(P[q][1] - y))
            a = a0 + turn * k / 8
            pts.append(v3(P[i][0], y, P[i][2]) + v3(math.cos(a), 0, math.sin(a)) * (R[i] * 1.1 + 0.015))
        vine(bloom, rng, pts, 0.018, 34, 0.11, BLOOM)
    # ---- the deck
    for x in (tx - 0.54, tx + 0.54):
        beam(wood, v3(x, H - 0.3, -2.3), v3(x, H - 0.3, 1.54), 0.07, 0.1, shade(DARK, 1.15), ch=0.016)
        bolt(solid, v3(x + math.copysign(0.072, x - tx), H - 0.3, tz), v3(x - tx, 0, 0), 0.036)
    JOISTS = (-2.22, -1.3, -0.45, 0.5, 1.5)
    for z in JOISTS:
        xl = 1.57 if z > -1.7 else 1.05 + (z + 2.35) * 0.55 / 0.65
        for a, b in ([(-xl, xl)] if abs(z - tz) > 0.5 else [(-xl, tx - 0.48), (tx + 0.48, xl)]):
            beam(wood, v3(a, H - 0.13, z), v3(b, H - 0.13, z), 0.04, 0.065, shade(DARK, 1.3), ch=0.01)
    braces(wood, solid, STEM2, 0.47, [(1.35, 1.35), (-1.35, 1.35), (0.0, 1.4), (1.45, -0.7), (-1.45, -0.7), (0.9, -2.2), (-0.9, -2.2)], H - 0.38, 2.6, 0.06)
    deck(wood, solid, LOOK, H, 7, (tx, tz, 0.5), joints=JOISTS)
    for (ax, az), (bx, bz) in zip(LOOK, LOOK[1:] + LOOK[:1]):
        o = norm(v3(bz - az, 0, ax - bx))
        o = o if np.dot(o, v3((ax + bx) / 2, 0, (az + bz) / 2 + 0.4)) > 0 else -o
        beam(wood, v3(ax, H - 0.09, az) + o * 0.02, v3(bx, H - 0.09, bz) + o * 0.02, 0.02, 0.09, shade(DARK, 1.6), ch=0.006)
    ringp = [v3(tx + math.cos(a) * 0.5, H + 0.026, tz + math.sin(a) * 0.5) for a in np.linspace(0, math.tau, 31)]
    tube(solid, ringp, [0.026] * 31, 6, [shade(ROPE, 0.82 + 0.14 * (k % 2)) for k in range(31)], [(0, 0)] * 31, cap=False)
    e = 0.08
    F = lambda x, z: v3(x, H, z)
    rail(wood, solid, F(-1.6 + e, 0.66), F(-1.6 + e, 1.6 - e), 21, posts=(False, True))
    rail(wood, solid, F(-1.6 + e, 1.6 - e), F(1.6 - e, 1.6 - e), 22, posts=(False, True))
    rail(wood, solid, F(1.6 - e, 1.6 - e), F(1.6 - e, 0.84), 23, posts=(False, False))
    rail(wood, solid, F(1.6 - e, -0.84), F(1.6 - e, -1.68), 24, posts=(False, True))
    rail(wood, solid, F(1.6 - e, -1.68), F(1.03, -2.35 + e), 25, posts=(False, True))
    rail(wood, solid, F(1.03, -2.35 + e), F(-1.03, -2.35 + e), 26, posts=(False, True))
    rail(wood, solid, F(-1.03, -2.35 + e), F(-1.6 + e, -1.68), 27, posts=(False, True))
    rail(wood, solid, F(-1.6 + e, -1.68), F(-1.6 + e, -0.66), 28, posts=(False, False))
    for s in (-1, 1):
        pole(wood, v3(-1.6 + e, H - 0.4, s * 0.64), v3(-1.6 + e, H + 1.22, s * 0.64), 0.07, OLD, 0.06, 9, 0.004, 5 + s, 2)
        sphere(wood, v3(-1.6 + e, H + 1.22, s * 0.64), 0.065, OLD, 8, squash=(1, 0.5, 1))
        bind(solid, v3(-1.6 + e, H + 0.95, s * 0.64), UP, 0.066, 6, 0.012)
        tube(solid, [v3(-1.53, H + 0.95, s * 0.6), v3(-1.62, H + 0.95, s * 0.53)], [0.018] * 2, 5, [ROPE] * 2, [(0, 0)] * 2, cap=False)
    cylinder(solid, v3(-1.47, H + 1.075, 0.585), v3(-1.39, H + 1.09, 0.545), 0.005, 0.004, 5, IRON)
    gate(wood, solid, 1.45, H - 0.4, 8.62, 0.76, 8.4)
    # two stays carry the pull of the cable back to the trunk
    for s in (-1, 1):
        pole(wood, v3(1.45, 8.62, s * 0.62), v3(tx + 0.2 + 0.05 * s, 8.72, tz + 0.18 + 0.12 * s), 0.05, OLD, 0.045, 8, 0.006, s, 4)
    bind(solid, v3(tx - 0.08, 8.72, tz - 0.05), UP, 0.4, 7, 0.02)
    lantern(solid, glow, v3(1.45, 8.12, 0.52), 1.0, 0.16)
    # a rope hung open across the gate, and a wheel's spare on its hook
    rope(solid, v3(1.52, H + 0.98, 0.7), v3(1.52, H + 0.1, 0.76), 0.02, 0.013, 5, 5)
    torus(solid, v3(1.36, H + 0.98, 0.69), 0.03, 0.007, IRON, 12, 5)
    coil_round(solid, (-1.2, H + 0.06, 1.18), 0.15, 3)
    emit('treeDeck', 'bark', 0, bark); emit('treeDeck', 'leaf', 0, leaf); emit('treeDeck', 'leaf', 2, far)
    emit('treeDeck', 'tri-wood', 0, wood, **HARD); emit('treeDeck', 'solid', 0, solid, **HARD); emit('treeDeck', 'glow', 0, glow); emit('treeDeck', 'solid-deco', 0, bloom)


# ------------------------------------------------------------------ the plank walk, and the landing of the zip line
def walk(emit):
    """`ropeWalk`: one metre along +X from the origin (the game lays them end to end, sagging): boards with worn edges on
    two ropes, hand ropes, and a net of cord between them."""
    rng = random.Random(3)
    wood, solid = MB(), MB()
    for i in range(5):
        x = 0.1 + i * 0.2
        t = rng.uniform(0.8, 1.02)
        box(wood, v3(x, -0.021, rng.uniform(-0.012, 0.012)), (0.088, 0.02, 0.47 + rng.uniform(-0.012, 0.012)), (t, 0.96 * t, 0.9 * t), M=rot_y(rng.uniform(-0.014, 0.014)), ch=0.007)
        for s in (-1, 1):
            torus(solid, v3(x, -0.03, s * 0.4), 0.038, 0.008, shade(ROPE, 0.88), 8, 4, M=rot_x(math.pi / 2) @ rot_z(0.5))
    for s in (-1, 1):
        for y, z, r in ((-0.058, 0.4, 0.019), (0.95, 0.52, 0.02)):
            for q in range(2):                                              # two strands laid round each other
                pts = [v3(k / 16, y + math.sin(k / 16 * math.tau * 4 + q * math.pi) * r * 0.42, s * z + math.cos(k / 16 * math.tau * 4 + q * math.pi) * r * 0.42) for k in range(17)]
                tube(solid, pts, [r * 0.62] * 17, 5, [shade(ROPE, 0.84 + 0.14 * q)] * 17, [(0, 0)] * 17, cap=False)
        N = lambda x, y: v3(x, y, s * (0.415 + 0.105 * y / 0.95))
        for k in range(4):                                                 # diamonds
            x = k * 0.25
            for a, b in ((N(x, -0.04), N(x + 0.25, 0.46)), (N(x + 0.25, -0.04), N(x, 0.46)), (N(x, 0.46), N(x + 0.25, 0.94)), (N(x + 0.25, 0.46), N(x, 0.94))):
                cylinder(solid, a, b, 0.0055, 0.0055, 4, shade(ROPE, 0.95), cap=False)
            sphere(solid, N(x, 0.46), 0.011, ROPE, 5); sphere(solid, N(x + 0.125, 0.21), 0.01, ROPE, 5); sphere(solid, N(x + 0.125, 0.7), 0.01, ROPE, 5)
    emit('ropeWalk', 'tri-wood', 0, wood, **HARD); emit('ropeWalk', 'solid', 0, solid)


def landing(emit):
    """`zipPost`: where a rider arrives, coming from +Z. Cable tied at y = 2.6 on the origin; a low deck of boards from
    z = 0.35 to 2.6 with a bank of straw rolls at its end. `zipHandle`: trolley and bar, origin on the cable. `cable`:
    1 m along +Z."""
    rng = random.Random(6)
    wood, solid, straw = MB(), MB(), MB()
    for s in (-1, 1):                                                       # a leaning pair of posts with a beam
        beam(wood, v3(s * 0.86, -0.8, -0.1), v3(s * 0.62, 2.78, 0), 0.085, 0.085, shade(DARK, 1.4), ch=0.018)
        beam(wood, v3(s * 0.66, 2.2, -0.03), v3(s * 0.7, -0.35, -1.75), 0.06, 0.07, shade(DARK, 1.3), ch=0.014)
        beam(wood, v3(s * 0.62, 2.1, 0), v3(s * 0.2, 2.62, 0), 0.04, 0.05, shade(DARK, 1.5))
        bolt(solid, v3(s * 0.71, 2.15, -0.02), v3(s, 0, 0), 0.03)
        bolt(solid, v3(s * 0.62, 2.76, 0.09), v3(0, 0, 1), 0.03)
        for y in (0.06, 0.2):
            bind(solid, v3(s * (0.86 - 0.24 * (y + 0.8) / 3.58), y, -0.1 * (1 - (y + 0.8) / 3.58)), norm(v3(-s * 0.24, 3.58, 0.1)), 0.105, 4, 0.012)
    beam(wood, v3(-1.0, 2.8, 0), v3(1.0, 2.8, 0), 0.09, 0.1, shade(DARK, 1.35), ch=0.02)
    beam(wood, v3(-0.8, 0.85, -0.055), v3(0.8, 0.85, -0.055), 0.04, 0.06, shade(DARK, 1.45))
    box(wood, v3(0, 2.93, 0), (1.12, 0.018, 0.17), shade(OLD, 0.95), ch=0.006)             # a weather board
    for s in (-1, 1):
        box(solid, v3(0, 2.78, s * 0.096), (0.05, 0.13, 0.007), IRON)
        for q in (-0.07, 0.07):
            bolt(solid, v3(0, 2.78 + q, s * 0.103), v3(0, 0, s), 0.022)
    cylinder(solid, v3(0, 2.69, 0), v3(0, 2.64, 0), 0.016, 0.016, 8, IRON)
    torus(solid, v3(0, 2.6, 0), 0.05, 0.014, IRON, 16, 7, M=rot_x(math.pi / 2))
    # the brake: a coil spring on the cable
    sp = [v3(math.cos(k * 0.785) * 0.038, 2.6 + 0.004 * k / 8 + math.sin(k * 0.785) * 0.038, 0.12 + 0.0078 * k) for k in range(73)]
    tube(solid, sp, [0.0055] * 73, 5, [hexc('#8b9196')] * 73, [(0, 0)] * 73)
    # straw rolls behind a rope net, to run into
    for k, (x, y) in enumerate(((-0.52, 0.26), (0.0, 0.26), (0.52, 0.26), (-0.26, 0.69), (0.26, 0.69))):
        r = 0.25
        lathe(straw, [(0.0, -0.17), (r * 0.9, -0.17), (r, -0.14), (r * 1.02, 0.0), (r, 0.14), (r * 0.9, 0.17), (0.0, 0.17)], 16, hexc('#d9bd78'), at=(x, y + 0.02, 0.2), M=rot_x(math.pi / 2),
              cols=[hexc('#b9985a'), hexc('#d9bd78'), hexc('#c8a965'), hexc('#dcc384'), hexc('#c8a965'), hexc('#d9bd78'), hexc('#b9985a')])
        for z in (-0.09, 0.09):
            torus(solid, v3(x, y + 0.02, 0.2 + z), r * 1.02, 0.009, shade(ROPE, 0.8), 18, 4, M=rot_x(math.pi / 2))
    deck(wood, solid, [(-1.0, 0.45), (1.0, 0.45), (1.0, 2.7), (-1.0, 2.7)], 0.09, 5, w=0.16, thick=0.026, joints=(0.6, 1.6, 2.55))
    for z in (0.6, 1.6, 2.55):
        beam(wood, v3(-0.98, -0.02, z), v3(0.98, -0.02, z), 0.05, 0.055, DARK, ch=0)
    beam(wood, v3(-1.0, 0.03, 2.73), v3(1.0, 0.03, 2.73), 0.02, 0.055, shade(DARK, 1.5))
    for s in (-1, 1):
        beam(wood, v3(s * 1.02, 0.03, 0.45), v3(s * 1.02, 0.03, 2.75), 0.02, 0.055, shade(DARK, 1.5))
    emit('zipPost', 'tri-wood', 0, wood, **HARD); emit('zipPost', 'solid', 0, solid, **HARD); emit('zipPost', 'tri-thatch', 0, straw, **HARD)

    solid, wood = MB(), MB()
    steel = hexc('#8b9196')
    for sz in (-1, 1):                                                      # two grooved wheels between cheek plates
        lathe(solid, [(0.0, -0.013), (0.052, -0.013), (0.054, -0.009), (0.043, 0.0), (0.054, 0.009), (0.052, 0.013), (0.0, 0.013)], 18, steel, at=(0, 0.043, sz * 0.085), M=rot_z(math.pi / 2))
    for s in (-1, 1):
        box(solid, v3(s * 0.021, 0.0, 0), (0.004, 0.068, 0.15), hexc('#c4533f'), ch=0.002)
        for sz in (-1, 1):
            bolt(solid, v3(s * 0.026, 0.043, sz * 0.085), v3(s, 0, 0), 0.016)
        cylinder(solid, v3(s * 0.21, -0.43, 0), v3(s * 0.02, -0.09, 0), 0.008, 0.008, 6, ROPE)
        torus(solid, v3(s * 0.21, -0.44, 0), 0.03, 0.008, shade(ROPE, 0.9), 12, 5, M=rot_z(math.pi / 2))
        for k in range(6):
            torus(solid, v3(s * (0.1 + 0.017 * k), -0.44, 0), 0.0235, 0.005, shade(hexc('#5a3a26'), 0.9 + 0.2 * (k % 2)), 10, 4, M=rot_z(math.pi / 2))
    cylinder(solid, v3(-0.025, -0.075, 0), v3(0.025, -0.075, 0), 0.012, 0.012, 8, IRON)
    pole(wood, v3(-0.3, -0.44, 0), v3(0.3, -0.44, 0), 0.022, PEELED, 0.022, 10, 0, 1, 2)
    emit('zipHandle', 'solid', 0, solid, **HARD); emit('zipHandle', 'tri-wood', 0, wood, **HARD)
    solid = MB()
    cylinder(solid, v3(0, 0, 0), v3(0, 0, 1), 0.013, 0.013, 6, hexc('#4a4744'), cap=False)
    emit('cable', 'solid', 0, solid)


def cup(emit):
    """`stringCup`: a paper cup for a telephone. Its mouth is at the origin and looks along +Z, the string leaves at z = -0.088."""
    solid = MB()
    M = rot_x(math.pi / 2)
    paper, band = hexc('#f6efdf'), hexc('#d9553f')
    lathe(solid, [(0.029, -0.086), (0.0297, -0.076), (0.0318, -0.05), (0.0322, -0.045), (0.034, -0.02), (0.0357, -0.003), (0.0372, 0.0), (0.0357, 0.002), (0.0345, -0.002), (0.0282, -0.08), (0.0, -0.08)], 20, paper, M=M,
          cols=[paper, paper, band, band, band, paper, shade(paper, 1.05), paper, shade(paper, 0.85), shade(paper, 0.6), shade(paper, 0.55)])
    lathe(solid, [(0.0, -0.083), (0.029, -0.083), (0.029, -0.086)], 20, shade(paper, 0.8), M=M @ rot_z(0))
    for k in range(5):                                                      # stars drawn on by hand
        a = k * math.tau / 5
        o = v3(math.cos(a), math.sin(a), 0)
        for q in range(2):
            box(solid, o * 0.0336 + v3(0, 0, -0.034), (0.0008, 0.0062, 0.0022), hexc('#ffd447'), M=np.column_stack([o, *(lambda t, w: (t * math.cos(q * 1.57) + w * math.sin(q * 1.57), w * math.cos(q * 1.57) - t * math.sin(q * 1.57)))(v3(-o[1], o[0], 0), v3(0, 0, 1))]), ch=0)
    sphere(solid, v3(0, 0, -0.089), 0.0055, ROPE, 6)
    emit('stringCup', 'solid', 0, solid, **HARD)


def build_treehouse(emit):
    cup(emit)
    tree_house(emit)
    tree_deck(emit)
    walk(emit)
    landing(emit)
