"""The gear of the beaches: trampoline, slackline post, stand of the ring toss, kite rack, collector's table, painter's things, book, broom,
the castaway's camp by the wreck, and the gulls (public/models/strand.glb, see build_strand.py).

Everything faces +Z, origin on the ground; the frames of what is held in a hand are those of scenery_npc.py.
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, fnoise, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, out
from shore_kit import ALU, BLACK, CREAM, STEEL, coil, disc, pipe, plate, soft
from shore_sport import delta
from shore_tower import CORAL, NAVY, SKY, SUN
from skit import DARK, IRON, PAINT_WHITE, RED, ROPE, TEAL, WARM, WHITE, WOOD, WOOD_DARK, WOOD_PALE, YELLOW, lashing, lathe, rope, sheet, sphere, torus
from strand_shells import limb, valve

LINEN = hexc('#efe6d2')
SAND = hexc('#dcc797')
SEA_GREY = (0.8, 0.87, 0.96)


def bolt(mb, p, n, r=0.014, col=STEEL):
    """A domed bolt head on its washer."""
    p, n = np.array(p, dtype=float), norm(np.array(n, dtype=float))
    disc(mb, p + n * 0.0015, r * 1.55, shade(col, 0.86), 12, n=n)
    for a, b, q, w in ((0.0, 0.5, 1.0, 0.9), (0.5, 0.85, 0.9, 0.35)):
        cylinder(mb, p + n * r * a, p + n * r * b, r * q, r * w, 8, col)


def bound(mb, a, b, r, turns, col=ROPE, thick=0.009):
    """Rope wound round a pole from a to b, turn beside turn."""
    a, b = np.array(a, dtype=float), np.array(b, dtype=float)
    d = norm(b - a)
    u = norm(np.cross(d, v3(0.31, 0.2, 0.93)))
    w = np.cross(d, u)
    n = turns * 8
    pts = [a + (b - a) * i / n + (u * math.cos(math.tau * i / 8) + w * math.sin(math.tau * i / 8)) * (r + thick * 0.8) for i in range(n + 1)]
    tube(mb, pts, [thick] * (n + 1), 5, [shade(col, 0.88 + 0.14 * (i % 2)) for i in range(n + 1)], [(0, 0)] * (n + 1))


def beam(mb, a, b, w, h, col=WARM, up=UP):
    """A squared timber from a to b, w wide and h high."""
    a, b = np.array(a, dtype=float), np.array(b, dtype=float)
    d = b - a
    L = float(np.linalg.norm(d))
    x = d / L
    z = norm(np.cross(x, up))
    y = np.cross(z, x)
    box(mb, (a + b) / 2, (L / 2, h / 2, w / 2), col, M=np.column_stack([x, y, z]))


# ------------------------------------------------------------------ playthings
def slack_post(emit):
    """One end of the slackline: an A-frame of round timber on ground plates, a steel head with its sheave (line height 0.62), the ratchet
    and the buried anchor. The line leaves towards +X."""
    planks, solid = MB(), MB()
    for s in (-1, 1):
        cylinder(planks, v3(-0.07, -0.3, s * 0.52), v3(0.0, 0.8, s * -0.055), 0.054, 0.047, 14, WARM)
        box(planks, v3(-0.06, 0.018, s * 0.425), (0.14, 0.022, 0.1), DARK, M=rot_y(0.05 * s))
        bound(solid, v3(-0.038, 0.24, s * 0.262), v3(-0.026, 0.36, s * 0.2), 0.051, 6, CORAL if s > 0 else SKY, 0.0095)
        soft(solid, v3(-0.07, -0.005, s * 0.44), (0.24, 0.035, 0.17), SAND, e=(1, 1), seg=(16, 5), bulge=lambda p: 1 + 0.12 * math.sin(p[0] * 7 + s))
        for y in (0.7, 0.755):
            bolt(solid, v3(0.052, y, s * 0.028), (1, 0, 0), 0.0105)
    cylinder(planks, v3(-0.035, 0.27, -0.27), v3(-0.035, 0.27, 0.27), 0.032, 0.032, 12, WARM)                  # the rung between the legs
    box(solid, v3(0.047, 0.7, 0), (0.005, 0.1, 0.062), STEEL, ch=0.002)                                          # head plates and the sheave between two cheeks
    box(solid, v3(-0.047, 0.7, 0), (0.005, 0.1, 0.062), STEEL, ch=0.002)
    for s in (-1, 1):
        plate(solid, [v3(x, y, s * 0.036) for x, y in ((-0.045, 0.545), (0.05, 0.545), (0.062, 0.6), (0.05, 0.66), (-0.045, 0.66))], 0.006, STEEL)
        bolt(solid, v3(0.0, 0.6, s * 0.039), (0, 0, s), 0.013, ALU)
    lathe(solid, [(0.03, -0.03), (0.036, -0.026), (0.024, -0.008), (0.024, 0.008), (0.036, 0.026), (0.03, 0.03)], 20, ALU, at=(0, 0.6, 0), M=rot_x(math.pi / 2), cap=True)
    a, b = v3(0.0, 0.626, 0), v3(-1.72, 0.07, 0)                 # webbing down to the anchor, with its ratchet
    beam(solid, a, b, 0.05, 0.005, SUN)
    for s in (-1, 1):
        beam(solid, a + v3(0, 0.0006, s * 0.02), b + v3(0, 0.0006, s * 0.02), 0.006, 0.0056, CORAL)
    d = norm(b - a)
    n = norm(np.cross(v3(0, 0, 1), d)) * -1
    n = n if n[1] > 0 else -n
    c = a + (b - a) * 0.47
    M = np.column_stack([d, n, np.cross(d, n)])
    for s in (-1, 1):
        box(solid, c + M @ v3(0, 0.022, s * 0.031), (0.085, 0.022, 0.003), STEEL, M=M, ch=0.0015)
        box(solid, c + M @ v3(-0.05, 0.075, s * 0.036), (0.085, 0.013, 0.003), STEEL, M=M @ rot_z(-0.62), ch=0.0015)
        for k in range(12):                                     # the toothed wheel
            t = math.tau * k / 12
            box(solid, c + M @ v3(0.028 + math.cos(t) * 0.024, 0.03 + math.sin(t) * 0.024, s * 0.0365), (0.006, 0.004, 0.0025), ALU, M=M @ rot_z(t), ch=0)
        disc(solid, c + M @ v3(0.028, 0.03, s * 0.0385), 0.023, ALU, 16, n=M @ v3(0, 0, s))
    cylinder(solid, c + M @ v3(0.028, 0.03, -0.033), c + M @ v3(0.028, 0.03, 0.033), 0.018, 0.018, 14, SUN)     # webbing wound on the drum
    cylinder(solid, c + M @ v3(-0.115, 0.123, -0.044), c + M @ v3(-0.115, 0.123, 0.044), 0.012, 0.012, 12, CORAL)
    cylinder(planks, v3(-1.8, 0.025, -0.4), v3(-1.8, 0.03, 0.4), 0.078, 0.07, 14, DARK)                          # the anchor log in its trough
    torus(solid, v3(-1.8, 0.027, 0), 0.079, 0.008, SUN, 20, 5, M=rot_x(math.pi / 2))
    for s in (-1, 1):
        soft(solid, v3(-1.8 + s * 0.16, -0.01, 0), (0.12, 0.05, 0.5), SAND, e=(1, 1), seg=(16, 5), bulge=lambda p: 1 + 0.1 * math.sin(p[2] * 9))
        cylinder(planks, v3(-1.66, -0.2, s * 0.3), v3(-1.7, 0.16, s * 0.3), 0.02, 0.018, 9, WARM)
    out(emit, 'slackPost', tri_planks=planks, solid=solid)


def trampoline(emit):
    """Sand trampoline: a galvanised ring at 0.5 m on eight braced feet, wound springs, a padded rim in coral and cream with piped seams and
    laced corners, and a timber step. The mat (`trampMat`, a bowl of radius 1.42 and depth 1 below y = 0) is scaled in height as it gives."""
    solid, planks, deco = MB(), MB(), MB()
    R, H = 1.85, 0.5
    torus(solid, v3(0, H - 0.05, 0), R, 0.032, ALU, 56, 10)
    n = 64
    prof = [(1.5, H - 0.012), (1.488, H + 0.006), (1.5, H + 0.024), (1.56, H + 0.04), (1.66, H + 0.047), (1.76, H + 0.045), (1.86, H + 0.03), (1.905, H + 0.005), (1.918, H - 0.05), (1.905, H - 0.085)]
    rows = []
    for k in range(n + 1):
        a = math.tau * k / n
        f = abs(math.sin(math.pi * k / 4))                      # every segment is stuffed a little fuller in its middle
        rows.append((a, [(r, y + (0.012 * f - 0.006 if 1 < i < 7 else 0)) for i, (r, y) in enumerate(prof)]))
    for k in range(n):
        col = CORAL if (k // 4) % 2 == 0 else CREAM
        ids = [[solid.add(v3(math.cos(a) * r, y, math.sin(a) * r), UP, shade(col, 0.94 if i in (0, 9) else 1), (-1, 0)) for i, (r, y) in enumerate(row)] for a, row in rows[k:k + 2]]
        for j in range(9):
            solid.quad(ids[0][j], ids[1][j], ids[1][j + 1], ids[0][j + 1])
    for k in range(0, n, 4):                                    # piping on the seams, a brass eye and the lacing below it
        a = rows[k][0]
        d, t = v3(math.cos(a), 0, math.sin(a)), v3(-math.sin(a), 0, math.cos(a))
        tube(solid, [d * r + UP * (y + 0.004) for r, y in rows[k][1]], [0.007] * 10, 6, [NAVY if (k // 4) % 4 == 0 else shade(CREAM, 0.8)] * 10, [(0, 0)] * 10)
        for s in (-1, 1):
            q = d * 1.913 + t * s * 0.05 + UP * (H - 0.062)
            torus(deco, q, 0.012, 0.0035, hexc('#c79a45'), 10, 5, M=np.column_stack([t, d, UP]))
            tube(deco, [q, q + d * 0.004 + t * -s * 0.028 + UP * -0.045, d * 1.88 + UP * (H - 0.09)], [0.0042] * 3, 5, [CREAM] * 3, [(0, 0)] * 3)
    for r in (1.55, 1.79):                                      # two lines of stitching round the pad
        pts = [v3(math.cos(math.tau * k / 128) * r, H + (0.0385 if r < 1.6 else 0.0445) + 0.006 * abs(math.sin(math.pi * k / 8)), math.sin(math.tau * k / 128) * r) for k in range(129)]
        tube(deco, pts, [0.0022] * 129, 3, [shade(CREAM, 0.7) if k % 2 else CREAM for k in range(129)], [(0, 0)] * 129, cap=False)
    for k in range(48):                                         # springs with their hooks
        a = math.tau * (k + 0.5) / 48
        d, t = v3(math.cos(a), 0, math.sin(a)), v3(-math.sin(a), 0, math.cos(a))
        p0, p1 = d * 1.42 + UP * (H - 0.004), d * 1.82 + UP * (H - 0.04)
        ax = norm(p1 - p0)
        b = np.cross(ax, t)
        m = 24
        pts = [p0] + [p0 + (p1 - p0) * (0.14 + 0.72 * i / m) + (t * math.cos(i * math.tau / 4) + b * math.sin(i * math.tau / 4)) * 0.0115 for i in range(m + 1)] + [p1]
        tube(deco, pts, [0.0034] * len(pts), 3, [STEEL if i % 2 else ALU for i in range(len(pts))], [(0, 0)] * len(pts), cap=False)
    for k in range(8):                                          # feet: a splayed U, a brace, a plate on the sand
        a = math.tau * (k + 0.5) / 8
        d, t = v3(math.cos(a), 0, math.sin(a)), v3(-math.sin(a), 0, math.cos(a))
        P = lambda s, r, y: d * r + t * s + UP * y
        pipe(solid, [P(-0.26, R, H - 0.06), P(-0.23, R + 0.03, 0.05), P(0.23, R + 0.03, 0.05), P(0.26, R, H - 0.06)], 0.026, STEEL, 10, bend=0.09, steps=5)
        pipe(solid, [P(0, R + 0.03, 0.05), P(0, R - 0.42, 0.42)], 0.016, STEEL, 8)
        for s in (-1, 1):
            cylinder(solid, P(s * 0.257, R + 0.001, H - 0.13), P(s * 0.261, R, H - 0.045), 0.033, 0.033, 12, ALU)
            bolt(solid, P(s * 0.258, R + 0.034, H - 0.1), d, 0.011)
        soft(solid, P(0, R + 0.04, 0.01), (0.12, 0.022, 0.34), hexc('#3b4248'), e=(0.5, 0.6), seg=(20, 5), M=rot_y(-a))
    pipe(solid, [v3(math.cos(math.tau * i / 40) * (R - 0.42), 0.42, math.sin(math.tau * i / 40) * (R - 0.42)) for i in range(41)], 0.014, STEEL, 8, cap=False)
    for y, z in ((0.13, 2.5), (0.29, 2.22)):                    # two steps of boards on strings
        for q in (-0.075, 0.075):
            box(planks, v3(0, y, z + q), (0.48, 0.019, 0.068), WARM, top_col=WHITE)
        for s in (-1, 1):
            for q in (-0.075, 0.075):
                bolt(deco, v3(s * 0.4, y + 0.019, z + q), UP, 0.009)
    for s in (-1, 1):
        beam(planks, v3(s * 0.4, -0.05, 2.62), v3(s * 0.4, 0.27, 2.09), 0.045, 0.11, DARK)
        beam(planks, v3(s * 0.4, -0.05, 2.16), v3(s * 0.4, 0.26, 2.16), 0.045, 0.06, DARK)
    out(emit, 'trampoline', solid=solid, tri_planks=planks, solid_deco=deco)
    mat = MB()                                                  # woven bed: a sun in its middle, stitched rings, the hem with its loops
    N = 72
    rr = [0, 0.1, 0.2, 0.3, 0.42, 0.56, 0.72, 0.88, 1.02, 1.16, 1.27, 1.35, 1.385, 1.42]
    dark = hexc('#2f3b45')

    def col(r, i):
        a = math.tau * i / N
        ray = abs((a * 12 / math.tau) % 1.0 - 0.5) * 2
        if r < 0.29:
            return SUN
        if r < 0.7 and ray > 0.42 + (r - 0.3) * 1.3:
            return SUN
        if r > 1.36:
            return CREAM if i % 3 else hexc('#c9c0ac')
        if 1.1 < r < 1.2:
            return SKY
        return shade(dark, 0.94 + 0.1 * ((i + int(r * 20)) % 2))
    ids = [[mat.add(v3(math.cos(math.tau * i / N) * r, -(1 - (r / 1.42) ** 2) ** 1.4, math.sin(math.tau * i / N) * r), UP, col(r, i), (-1, 0)) for i in range(N)] for r in rr]
    for a, b in zip(ids, ids[1:]):
        for i in range(N):
            k = (i + 1) % N
            mat.quad(a[i], a[k], b[k], b[i])
    emit('trampMat', 'canvas', 0, mat)


def ring_stand(emit):
    """Where the rings of the ring toss hang: a post on crossed feet with a shingled lid, a board that shows what each peg counts, and two arms with rope rings."""
    w, solid = MB(), MB()
    for a in (0.0, math.pi / 2):
        beam(w, rot_y(a) @ v3(-0.34, 0.03, 0), rot_y(a) @ v3(0.34, 0.03, 0), 0.075, 0.06 + 0.002 * a, DARK)
        for s in (-1, 1):
            beam(w, rot_y(a) @ v3(s * 0.27, 0.05, 0), rot_y(a) @ v3(s * 0.03, 0.34, 0), 0.04, 0.045, WARM)
    box(w, v3(0, 0.74, 0), (0.042, 0.72, 0.042), WARM)
    for s in (-1, 1):                                           # board: frame, field, pegs
        box(w, v3(s * 0.29, 1.06, 0.062), (0.026, 0.23, 0.022), DARK)
        box(w, v3(0, 1.06 + s * 0.215, 0.064), (0.31, 0.026, 0.022), DARK)
    for k in range(4):
        box(w, v3(0, 0.925 + k * 0.09, 0.052), (0.275, 0.043, 0.012), WHITE)
    for r0, r1, c in ((0.0, 0.05, SUN), (0.05, 0.112, CREAM), (0.112, 0.178, SKY)):
        lathe(solid, [(r1, 0.0), (max(0.0008, r0), 0.0005)], 40, c, at=(-0.08, 1.06, 0.0655), M=rot_x(math.pi / 2))
    for k in range(5):
        a = math.pi / 4 + (k - 1) * math.pi / 2
        x, y = (0, 0) if k == 0 else (math.cos(a) * 0.115, math.sin(a) * 0.115)
        c = [SUN, CORAL, NAVY, CORAL, NAVY][k]
        lathe(solid, [(0.016, 0), (0.01, 0.006), (0.009, 0.028), (0.014, 0.034), (0.006, 0.044)], 12, c if k else RED, at=(-0.08 + x, 1.06 + y, 0.066), M=rot_x(math.pi / 2), cap=True)
    for row, (c, m) in enumerate(((RED, 5), (CORAL, 3), (NAVY, 2))):     # what they count, in dots
        for i in range(m):
            disc(solid, v3(0.145 + (i % 3) * 0.038, 1.17 - row * 0.1 - (i // 3) * 0.036, 0.0655), 0.0135, c, 14, n=v3(0, 0, 1))
    for s in (-1, 1):                                           # shingled lid
        for i in range(3):
            for j in range(8):
                x = -0.37 + 0.0935 * (j + 0.5) + (0.02 if i % 2 else -0.01)
                box(w, v3(x, 1.375 + 0.052 * i, s * (0.17 - 0.066 * i)), (0.044, 0.007, 0.052), shade(WHITE, 0.72 + 0.1 * ((i * 3 + j * 5) % 4)), M=rot_x(s * 0.66))
    beam(w, v3(-0.4, 1.522, 0), v3(0.4, 1.522, 0), 0.05, 0.03, DARK)
    beam(w, v3(-0.3, 1.37, 0), v3(0.3, 1.37, 0), 0.05, 0.05, WARM)
    for s in (-1, 1):                                           # arms and the rings on them
        cylinder(w, v3(s * 0.03, 0.665, 0.0), v3(s * 0.33, 0.7, 0.0), 0.0165, 0.013, 10, WARM)
        sphere(solid, v3(s * 0.335, 0.7005, 0), 0.02, [CORAL, SKY][s > 0], 10)
        for k in range(3):
            x = s * (0.12 + 0.065 * k)
            c = v3(x, 0.676 + 0.0075 * k - 0.115, 0.0)
            M = rot_y(0.12 * (k - 1)) @ rot_z(math.pi / 2 + 0.05 * s)
            for q in range(3):
                pts = [c + M @ v3(math.cos(a) * (0.13 + 0.0085 * math.cos(a * 8 + q * math.tau / 3)), 0.0085 * math.sin(a * 8 + q * math.tau / 3), math.sin(a) * (0.13 + 0.0085 * math.cos(a * 8 + q * math.tau / 3))) for a in np.linspace(0, math.tau, 34)]
                tube(solid, pts, [0.0083] * 34, 4, [shade([CORAL, CREAM, SKY][k], 0.92 + 0.08 * (q % 2))] * 34, [(0, 0)] * 34, cap=False)
            for a in (0.4, 2.5, 4.6):
                p = c + M @ v3(math.cos(a) * 0.13, 0, math.sin(a) * 0.13)
                t = M @ v3(-math.sin(a), 0, math.cos(a))
                cylinder(solid, p - t * 0.02, p + t * 0.02, 0.0195, 0.0195, 10, CREAM)
    out(emit, 'ringStand', tri_planks=w, solid=solid)


def kite_rack(emit):
    """Where kites wait for the wind: a timber frame on sledge feet weighted with sandbags, two deltas and a diamond on their pegs, a shelf of reels, and windsocks."""
    w, solid, cloth, canvas = MB(), MB(), MB(), MB()
    for sx in (-1, 1):
        beam(w, v3(sx * 1.25, 0.045, -0.62), v3(sx * 1.25, 0.045, 0.62), 0.09, 0.09, DARK)
        box(w, v3(sx * 1.25, 1.0, 0), (0.042, 0.98, 0.042), WARM)
        for s in (-1, 1):
            beam(w, v3(sx * 1.25, 0.07, s * 0.52), v3(sx * 1.25, 0.72, s * 0.03), 0.05, 0.06, WARM)
            soft(solid, v3(sx * 1.25, 0.12, s * 0.47), (0.19, 0.075, 0.12), hexc('#cbb58a'), e=(0.6, 0.6), seg=(18, 8), M=rot_y(0.14 * s * sx), bulge=lambda p: 1 + 0.05 * math.sin(p[0] * 8 + p[2] * 5), seam=hexc('#8a6d44'))
        beam(w, v3(sx * 1.25, 1.45, 0), v3(sx * 0.92, 1.8, 0), 0.05, 0.055, WARM)
        for y in (0.42, 1.84):
            bolt(solid, v3(sx * 1.25, y, 0.043), (0, 0, 1), 0.013)
        bound(solid, v3(sx * 1.25, 1.2, 0), v3(sx * 1.25, 1.31, 0), 0.056, 6, CORAL if sx > 0 else SKY, 0.01)
    beam(w, v3(-1.56, 1.84, 0), v3(1.56, 1.84, 0), 0.08, 0.09, WARM)
    for sx in (-1, 1):
        lathe(solid, [(0.02, 0), (0.034, 0.02), (0.026, 0.05), (0.008, 0.066)], 12, SUN, at=(sx * 1.555, 1.84, 0), M=rot_z(-sx * math.pi / 2), cap=True)
    beam(w, v3(-1.25, 1.02, -0.02), v3(1.25, 1.02, -0.02), 0.045, 0.06, WARM)
    kites_at = ((-0.68, 0.62, -0.08), (0.66, 0.6, 0.07))
    for x, s, a in kites_at:
        delta(cloth, canvas, solid, v3(x, 1.4, 0.1), rot_x(-0.1) @ rot_z(a), s)
        cylinder(w, v3(x, 1.8, 0.03), v3(x, 1.835, 0.15), 0.013, 0.011, 9, DARK)
        tube(solid, [v3(x, 1.826, 0.13), v3(x + 0.012, 1.8, 0.12), v3(x, 1.4 + 0.63 * s, 0.1)], [0.0035] * 3, 5, [CREAM] * 3, [(0, 0)] * 3)
    # a diamond kite in four fields between them, its tail of bows hanging down
    top, bot, L, Rr, mid = v3(0, 1.78, 0.09), v3(0, 1.02, 0.12), v3(-0.27, 1.5, 0.07), v3(0.27, 1.5, 0.07), v3(0, 1.5, 0.12)
    for a, b, c in ((top, L, CORAL), (top, Rr, SUN), (bot, L, SUN), (bot, Rr, CORAL)):
        sheet(canvas, lambda u, v, a=a, b=b: mid + (a - mid) * u * (1 - v) + (b - mid) * v * 0.999, 5, 5, c, wind=lambda u, v: (0.03 * u, 0.4))
    tube(solid, [top, mid + v3(0, 0, 0.004), bot], [0.0055] * 3, 6, [BLACK] * 3, [(0, 0)] * 3)
    tube(solid, [L, mid + v3(0, 0, 0.006), Rr], [0.0055] * 3, 6, [BLACK] * 3, [(0, 0)] * 3)
    cylinder(w, v3(0, 1.8, 0.03), v3(0, 1.83, 0.14), 0.013, 0.011, 9, DARK)
    tail = [bot + v3(0.05 * math.sin(i * 0.9), -0.075 * i, 0.03 * math.cos(i * 0.7) - 0.03) for i in range(8)]
    tube(solid, tail, [0.003] * 8, 4, [CREAM] * 8, [(0, 0)] * 8)
    for i in (1, 3, 5, 7):
        for s in (-1, 1):
            sheet(canvas, lambda u, v, i=i, s=s: tail[i] + v3(s * 0.075 * u, 0.032 * (2 * v - 1) * u ** 0.6, 0.012 * math.sin(u * 4)), 3, 2, [CORAL, SKY, SUN, CREAM][i // 2], wind=lambda u, v: (0.2 * u, 0.3))
        sphere(solid, tail[i], 0.01, CREAM, 6)
    for k, c in enumerate((CORAL, SKY, SUN)):                    # windsocks on swivels
        x = -1.25 + 1.25 * k
        cylinder(solid, v3(x, 1.88, 0), v3(x, 2.56, 0), 0.0125, 0.009, 9, CREAM)
        sphere(solid, v3(x, 2.57, 0), 0.02, SUN, 10)
        torus(solid, v3(x + 0.05, 2.46, 0), 0.077, 0.004, STEEL, 18, 5, M=rot_z(math.pi / 2))
        for s in (-1, 1):
            tube(solid, [v3(x, 2.46, 0), v3(x + 0.05, 2.46 + s * 0.076, 0)], [0.002] * 2, 4, [CREAM] * 2, [(0, 0)] * 2)
        sheet(canvas, lambda u, v, x=x: v3(x + 0.05 + 0.56 * u, 2.46 + math.sin(v * math.tau) * (0.077 - 0.04 * u) - 0.12 * u * u, math.cos(v * math.tau) * (0.077 - 0.04 * u)), 10, 14, lambda u, v, c=c: c if int(u * 5) % 2 == 0 else CREAM, wind=lambda u, v: (0.1 + 0.6 * u, 0.3), flat=True)
    for q in (0.03, 0.14, 0.25):                                # shelf with a lip, and reels standing in it
        box(w, v3(0, 0.4, q), (1.2, 0.014, 0.05), WARM, top_col=WHITE)
    box(w, v3(0, 0.435, 0.31), (1.2, 0.035, 0.012), DARK)
    for k in range(5):
        o = v3(-0.88 + 0.44 * k, 0.495, 0.14)
        M = rot_y(0.12 * ((k * 7) % 5 - 2))
        for s in (-1, 1):
            lathe(w, [(0.05, 0.0), (0.08, 0.001), (0.083, 0.007), (0.08, 0.013)], 24, WARM, at=tuple(o + M @ v3(s * 0.052, 0, 0)), M=M @ rot_z(-s * math.pi / 2), cap=True)
            cylinder(w, o + M @ v3(s * 0.06, 0, 0), o + M @ v3(s * 0.135, 0, 0), 0.0145, 0.0125, 10, WHITE)
        c = [CORAL, CREAM, SKY, SUN, CREAM][k]
        for i in range(8):
            torus(solid, o + M @ v3(-0.0455 + 0.013 * i, 0, 0), 0.051 + 0.003 * (i % 2), 0.0072, shade(c, 0.9 + 0.1 * (i % 2)), 20, 4, M=M @ rot_z(math.pi / 2))
    out(emit, 'kiteRack', tri_planks=w, solid=solid, cloth=cloth, canvas=canvas)


def shell_table(emit):
    """The collector's table: a tray of twelve sanded boxes on driftwood legs, a cloth roof against the gulls, a magnifier on its string.
    Boxes: x = -0.51 + 0.34 i, z = 0.2 - 0.2 j, their floor at y = 0.665 (src/game/beach/Shells.ts lays the finds in them)."""
    w, grey, solid, canvas = MB(), MB(), MB(), MB()
    for k, (sx, sz) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1))):
        limb(grey, [(sx * 0.68, -0.2, sz * 0.34), (sx * 0.66, 0.25, sz * 0.31), (sx * 0.63, 0.64, sz * 0.27)], 0.042, 0.034, 70 + k, sides=12, steps=5, broken=False, flute=0.12)
    limb(grey, [(-0.66, 0.24, -0.31), (0, 0.27, -0.33), (0.66, 0.25, -0.31)], 0.026, 0.022, 81, sides=10, broken=False)
    for sx in (-1, 1):
        limb(grey, [(sx * 0.66, 0.22, -0.31), (sx * 0.67, 0.24, 0.31)], 0.024, 0.022, 84 + sx, sides=10, broken=False)
        bound(solid, v3(sx * 0.662, 0.2, -0.313), v3(sx * 0.66, 0.29, -0.31), 0.045, 5, thick=0.007)
    box(w, v3(0, 0.645, 0), (0.73, 0.014, 0.34), DARK)
    for i in range(5):
        box(w, v3(-0.7 + 0.35 * i if 0 < i < 4 else (-0.715 if i == 0 else 0.715), 0.69, 0), (0.008 if 0 < i < 4 else 0.014, 0.034, 0.34), WARM, top_col=WHITE)
    for j in range(4):
        z = -0.325 if j == 0 else 0.325 if j == 3 else -0.1 + 0.2 * (j - 1)
        box(w, v3(0, 0.69, z), (0.73, 0.034 if j in (0, 3) else 0.028, 0.014 if j in (0, 3) else 0.007), WARM, top_col=WHITE)
    for i in range(4):
        for j in range(3):                                      # dry sand in every box
            soft(solid, v3(-0.525 + 0.35 * i, 0.658, 0.2 - 0.2 * j), (0.163, 0.008, 0.09), shade(hexc('#eadbb6'), 0.96 + 0.05 * ((i + j) % 2)), e=(0.25, 0.8), seg=(20, 4), bulge=lambda p, i=i: 1 + 0.02 * math.sin(p[0] * 9 + i))
    for sx in (-1, 1):                                          # roof on two poles behind
        limb(grey, [(sx * 0.68, -0.2, -0.42), (sx * 0.7, 0.8, -0.44), (sx * 0.69, 1.78, -0.4)], 0.03, 0.022, 90 + sx, sides=10, steps=6, broken=False)
        rope(solid, v3(sx * 0.69, 1.74, -0.4), v3(sx * 0.72, 1.42, 0.52), 0.0, 0.004, 6, 5)
        rope(solid, v3(sx * 0.72, 1.42, 0.52), v3(sx * 0.72, 0.62, 0.3), 0.0, 0.004, 6, 5)
        for q in range(3):
            valve(solid, 0.026, [CREAM, hexc('#eeb4a4')][q % 2], hexc('#c97f6c'), M=rot_y(1.2 * q) @ rot_x(1.3), c=(sx * 0.72, 1.3 - q * 0.13, 0.49 - 0.04 * q), ribs=5, ears=False, seed=q)
    limb(grey, [(-0.76, 1.76, -0.4), (0, 1.79, -0.4), (0.76, 1.755, -0.4)], 0.021, 0.018, 95, sides=10, broken=False)

    def roof(u, v):
        x = (2 * u - 1) * (0.72 + 0.03 * v)
        return v3(x, 1.785 - 0.35 * v - 0.06 * math.sin(math.pi * v) * (1 - 0.5 * abs(2 * u - 1)) + 0.012 * math.sin(u * 25) * v, -0.4 + 0.94 * v)
    sheet(canvas, roof, 24, 9, lambda u, v: (CREAM if int(u * 12) % 2 else hexc('#7fb9b6')), wind=lambda u, v: (0.02 + 0.1 * v * math.sin(math.pi * u), 0.3), flat=True)
    sheet(canvas, lambda u, v: roof(u, 1.0) + v3(0, -0.085 * v * (0.72 + 0.28 * abs(math.cos(u * math.pi * 12))), 0.006 * v), 48, 2, lambda u, v: (CREAM if int(u * 12) % 2 else hexc('#7fb9b6')), wind=lambda u, v: (0.05 + 0.25 * v, 0.3), flat=True)
    # magnifier hanging at the side, a brush and a note book on the ledge
    p = v3(0.76, 0.5, 0.2)
    rope(solid, v3(0.735, 0.7, 0.2), p + v3(0, 0.09, 0), 0.0, 0.0025, 3, 4)
    cylinder(solid, p + v3(0, 0.09, 0), p + v3(0, 0.0, 0), 0.0075, 0.0095, 10, WOOD_DARK)
    torus(solid, p + v3(0, -0.045, 0), 0.043, 0.005, hexc('#c79a45'), 24, 7, M=rot_z(math.pi / 2))
    for s in (-1, 1):
        disc(solid, p + v3(s * 0.0015, -0.045, 0), 0.041, hexc('#cfe6ea'), 22, n=v3(s, 0, 0))
    out(emit, 'shellTable', tri_planks=w, tri_wood_b=grey, solid=solid, canvas=canvas)


def boat_rack(emit):
    """Cradle for the kayaks of the bay: two shelves of padded arms (kayaks lie on them along X, keels at y 0.435 and 1.075, middle at z -0.06), three paddles
    standing in a slot beside them, life vests on pegs under a little roof."""
    w, solid, canvas = MB(), MB(), MB()
    for x in (-1.05, 1.05):
        beam(w, v3(x, 0.05, -0.88), v3(x, 0.05, 0.62), 0.1, 0.1, DARK)
        box(w, v3(x, 0.92, -0.68), (0.05, 0.92, 0.05), WARM)
        beam(w, v3(x, 0.08, 0.3), v3(x, 0.8, -0.64), 0.05, 0.07, WARM)
        for y in (0.36, 1.0):
            beam(w, v3(x, y, -0.68), v3(x, y + 0.03, 0.48), 0.07, 0.07, WARM)
            pipe(solid, [v3(x, y + 0.045, -0.62), v3(x, y + 0.05, 0.42), v3(x, y + 0.17, 0.51)], 0.031, hexc('#2f3a40'), 9, bend=0.06, steps=4)
            for z in (-0.5, 0.3):
                torus(solid, v3(x, y + 0.03 + 0.026 * (z + 0.68), z), 0.062, 0.006, ROPE, 14, 5, M=rot_x(math.pi / 2) @ np.diag([1, 1, 1.15]))
            bolt(solid, v3(x + math.copysign(0.052, x), y, -0.68), (x, 0, 0), 0.014)
    for y in (0.2, 1.66):
        beam(w, v3(-1.05, y, -0.68), v3(1.05, y, -0.68), 0.05, 0.09, WARM)
    # paddles upright in a slot at the right end
    o = v3(2.42, 0, -0.56)
    for s in (-1, 1):
        box(w, o + v3(0, 0.62, s * 0.055), (0.29, 0.035, 0.012), WARM, top_col=WHITE)
    beam(w, v3(1.05, 0.62, -0.66), v3(2.7, 0.62, -0.66), 0.045, 0.08, WARM)
    beam(w, v3(1.05, 0.03, -0.66), v3(2.7, 0.03, -0.66), 0.045, 0.06, DARK)
    box(w, o + v3(0, 0.03, 0), (0.3, 0.03, 0.09), DARK)
    for k in range(3):
        x = o[0] - 0.18 + 0.18 * k
        c = [CORAL, SUN, SKY][k]
        cylinder(w, v3(x, 0.1, -0.56), v3(x, 1.86, -0.56), 0.0155, 0.0155, 10, WHITE)
        for y0, dy, tw in ((0.42, -1, 0.0), (1.62, 1, 0.5)):
            M = rot_y(tw)
            for f in (0.006, -0.006):
                sheet(solid, lambda u, v, y0=y0, dy=dy, M=M, x=x, f=f: v3(x, y0 + dy * 0.36 * u, -0.56) + M @ v3((v - 0.5) * 0.19 * math.sin(math.pi * min(0.94, 0.16 + 0.8 * u)) ** 0.55, 0, f + 0.022 * (2 * v - 1) ** 2), 10, 6, lambda u, v, c=c: CREAM if 0.68 < u < 0.8 else c, flip=(f > 0) == (dy < 0))
        for y in (0.78, 1.24):
            bound(solid, v3(x, y, -0.56), v3(x, y + 0.09, -0.56), 0.0155, 9, hexc('#3b4248'), 0.0045)
    # life vests on the back beam
    for k in range(3):
        x = -0.7 + 0.7 * k
        c = [CORAL, SUN, CORAL][k]
        cylinder(w, v3(x, 1.69, -0.66), v3(x, 1.72, -0.53), 0.014, 0.012, 9, DARK)
        for s in (-1, 1):
            soft(solid, v3(x + s * 0.095, 1.4, -0.56), (0.085, 0.19, 0.045), c, e=(0.5, 0.45), seg=(18, 12), seam=shade(c, 0.7))
            for y in (1.32, 1.45):
                box(solid, v3(x + s * 0.06, y, -0.512), (0.062, 0.011, 0.004), BLACK, ch=0)
            tube(solid, [v3(x + s * 0.09, 1.57, -0.55), v3(x + s * 0.06, 1.68, -0.56), v3(x, 1.725, -0.56)], [0.017] * 3, 7, [c] * 3, [(0, 0)] * 3, squash=[(0.5, 1.4)] * 3)
        for y in (1.32, 1.45):
            box(solid, v3(x, y, -0.508), (0.018, 0.015, 0.006), STEEL, ch=0.002)
    for s in (-1, 1):                                           # narrow roof of boards
        for j in range(3):
            box(w, v3(0, 1.92 - 0.045 * j, -0.68 + s * (0.06 + 0.115 * j)), (1.28, 0.009, 0.066), shade(WHITE, 0.8 + 0.08 * j), M=rot_x(s * 0.4))
    beam(w, v3(-1.28, 1.945, -0.68), v3(1.28, 1.945, -0.68), 0.05, 0.03, DARK)
    out(emit, 'boatRack', tri_planks=w, solid=solid)


def float_rack(emit):
    """What the bay lends to swimmers: swim rings on long pegs, two air beds on end behind a rail, a box of masks, a hand-painted fish on top."""
    w, solid = MB(), MB()
    for x in (-0.95, 0.95):
        box(w, v3(x, 0.86, 0), (0.04, 0.9, 0.04), WARM)
        beam(w, v3(x, 0.04, -0.4), v3(x, 0.04, 0.4), 0.08, 0.08, DARK)
        for s in (-1, 1):
            beam(w, v3(x, 0.07, s * 0.34), v3(x, 0.5, s * 0.03), 0.04, 0.05, WARM)
    for y in (0.34, 1.0, 1.62):
        beam(w, v3(-1.05, y, 0), v3(1.05, y, 0), 0.05, 0.07, WARM)
        for x in (-0.95, 0.95):
            bolt(solid, v3(x, y, 0.045), (0, 0, 1), 0.012)
    cols = [(CORAL, CREAM), (SKY, CREAM), (SUN, CREAM)]
    for k in range(3):                                          # rings leaning against the frame, hung by their upper edge
        x = -0.62 + 0.62 * k
        cylinder(w, v3(x, 1.6, 0.02), v3(x, 1.64, 0.26), 0.018, 0.015, 9, DARK)
        for q in range(2 if k != 1 else 1):
            c = v3(x, 1.36 - 0.01 * q, 0.1 + 0.115 * q)
            a, b = cols[(k + q * 2) % 3]
            R, r = 0.215, 0.062
            M = rot_x(math.pi / 2 - 0.05)
            n, m = 40, 12
            ids = [[solid.add(c + M @ v3(math.cos(t) * (R + r * math.cos(p)), r * math.sin(p), math.sin(t) * (R + r * math.cos(p))), M @ v3(math.cos(t) * math.cos(p), math.sin(p), math.sin(t) * math.cos(p)), a if (i // 5) % 2 else b, (-1, 0)) for p in np.linspace(0, math.tau, m, endpoint=False)] for i, t in enumerate(np.linspace(0, math.tau, n + 1))]
            for i in range(n):
                for j in range(m):
                    solid.quad(ids[i][j], ids[i][(j + 1) % m], ids[i + 1][(j + 1) % m], ids[i + 1][j])
            tube(solid, [c + M @ v3(math.cos(t) * (R + r + 0.005 + 0.012 * abs(math.sin(2 * t))), 0, math.sin(t) * (R + r + 0.005 + 0.012 * abs(math.sin(2 * t)))) for t in np.linspace(0, math.tau, 41)], [0.0045] * 41, 5, [WHITE] * 41, [(0, 0)] * 41, cap=False)
    for k, (x, c) in enumerate(((-0.5, SKY), (0.45, CORAL))):   # air beds on end behind it
        for j in range(5):
            soft(solid, v3(x - 0.24 + 0.12 * j, 0.88, -0.14 - 0.015 * k), (0.066, 0.82, 0.052), c if j % 2 == 0 else CREAM, e=(0.9, 0.3), seg=(12, 14), M=rot_x(-0.09))
        soft(solid, v3(x, 1.6, -0.125), (0.3, 0.13, 0.066), c, e=(0.4, 0.8), seg=(22, 10), M=rot_x(-0.09))
    for z in (0.12, 0.42):                                      # box of masks and fins
        box(w, v3(0, 0.3, z), (0.42, 0.11, 0.012), WARM, top_col=WHITE)
    for s in (-1, 1):
        box(w, v3(s * 0.41, 0.3, 0.27), (0.012, 0.11, 0.15), WARM, top_col=WHITE)
    box(w, v3(0, 0.2, 0.27), (0.42, 0.012, 0.15), DARK)
    for k in range(4):                                          # masks: a glass in a rubber frame, a strap
        x = -0.28 + 0.19 * k
        M = rot_y(0.5 * math.sin(k * 4)) @ rot_x(-0.6 + 0.2 * (k % 2))
        c = [CORAL, SKY, SUN, NAVY][k]
        p = v3(x, 0.4, 0.27)
        soft(solid, p, (0.082, 0.045, 0.035), c, e=(0.6, 0.7), seg=(18, 8), M=M)
        soft(solid, p + M @ v3(0, 0.002, 0.016), (0.066, 0.031, 0.026), hexc('#9ecbd2'), e=(0.6, 0.7), seg=(16, 6), M=M)
        tube(solid, [p + M @ v3(0.08, 0, 0), p + M @ v3(0.06, 0.02, -0.08), p + M @ v3(-0.06, 0.02, -0.08), p + M @ v3(-0.08, 0, 0)], [0.007] * 4, 6, [BLACK] * 4, [(0, 0)] * 4)
    for k in range(2):
        M = rot_z(0.16 - 0.32 * k) @ rot_x(-0.25)
        for f in (0.007, -0.007):
            sheet(solid, lambda u, v, k=k, M=M, f=f: v3(0.3 + 0.07 * k, 0.34, 0.33) + M @ v3((v - 0.5) * (0.09 + 0.1 * u), 0.36 * u, f), 6, 6, lambda u, v: shade(SKY, 0.8 if int(v * 6) % 2 else 1), flip=f > 0)
    fish = [(-0.3, 0.0), (-0.16, 0.11), (0.04, 0.135), (0.2, 0.07), (0.27, 0.02), (0.4, 0.12), (0.37, 0.0), (0.4, -0.12), (0.27, -0.02), (0.2, -0.07), (0.04, -0.125), (-0.16, -0.1)]
    cylinder(w, v3(0, 1.62, 0), v3(0, 1.8, 0), 0.02, 0.018, 9, DARK)
    plate(solid, [v3(x * 0.95, 1.87 + y * 0.95, 0) for x, y in fish], 0.022, SUN)
    for z in (-1, 1):
        disc(solid, v3(-0.18, 1.9, z * 0.0225), 0.018, BLACK, 12, n=v3(0, 0, z))
        for k in range(3):
            box(solid, v3(-0.06 + 0.1 * k, 1.87, z * 0.0225), (0.013, 0.09 - 0.018 * k, 0.001), CORAL, ch=0)
    out(emit, 'floatRack', tri_planks=w, solid=solid)


def beach_things(emit):
    """`towelKit`: what lies beside a towel somebody has spread: a straw bag with a bottle and a rolled towel, sandals, a sun hat, a book.
    `sandKit`: a pail and a rake, a star mould, a little spade in the sand, two sand cakes."""
    from shore_beach import bottle, flip_flops
    from shore_beach import book as shut_book
    m = MB()
    straw, dark = hexc('#d8b877'), hexc('#a9803f')
    # bag: woven rows, a mouth that is not quite round, two handles
    prof = [(0.11, 0.0), (0.165, 0.01), (0.185, 0.07), (0.19, 0.14), (0.185, 0.21), (0.178, 0.255), (0.17, 0.257), (0.172, 0.2), (0.17, 0.05), (0.001, 0.03)]
    M = rot_y(0.3) @ np.diag([1.0, 1.0, 0.56])
    n = 40
    rows = []
    for i, (r, y) in enumerate(prof):
        rows.append([m.add(M @ v3(math.cos(math.tau * k / n) * r * (1 + 0.012 * (k % 2)), y, math.sin(math.tau * k / n) * r * (1 + 0.012 * (k % 2))), UP, shade(CORAL if i in (3,) else straw, (0.9 + 0.12 * ((k + i) % 2)) * (0.6 if i > 6 else 1)), (-1, 0)) for k in range(n)])
    for a, b in zip(rows, rows[1:]):
        for k in range(n):
            j = (k + 1) % n
            m.quad(a[k], b[k], b[j], a[j])
    torus(m, (0, 0.257, 0), 0.176, 0.008, dark, 40, 6, M=M)
    for s in (-1, 1):
        pts = [M @ v3(x, 0.2, 0) + rot_y(0.3) @ v3(0, y, s * (0.101 + 0.02 * (y > 0.1))) for x, y in ((-0.075, 0.0), (-0.08, 0.06), (-0.06, 0.15), (0, 0.185), (0.06, 0.15), (0.08, 0.06), (0.075, 0.0))]
        tube(m, pts, [0.0075] * 7, 7, [hexc('#8d5a34')] * 7, [(0, 0)] * 7)
    cylinder(m, v3(-0.1, 0.24, 0.02), v3(0.07, 0.27, -0.03), 0.05, 0.05, 16, SKY)                              # rolled towel looking out
    for k in range(3):
        torus(m, v3(-0.1, 0.24, 0.02) + (v3(0.07, 0.27, -0.03) - v3(-0.1, 0.24, 0.02)) * (0.2 + 0.3 * k), 0.051, 0.003, CREAM, 18, 4, M=rot_y(0.29) @ rot_z(math.pi / 2 + 0.16))
    bottle(m, v3(0.115, 0.1, 0.0), hexc('#7fc0b8'))
    flip_flops(m, v3(0.34, 0.0, 0.16), CORAL, 0.25)
    # hat laid down on its crown's side: a wide brim with a band
    hat = rot_y(0.8) @ rot_x(0.12)
    o = v3(0.06, 0.012, 0.42)
    lathe(m, [(0.245, 0.0), (0.235, 0.012), (0.14, 0.018), (0.102, 0.022), (0.098, 0.08), (0.08, 0.115), (0.04, 0.128), (0.0008, 0.13)], 40, straw, at=tuple(o), M=hat, cols=[dark, straw, shade(straw, 0.95), shade(straw, 0.9), straw, shade(straw, 1.04), shade(straw, 1.05), straw])
    lathe(m, [(0.1035, 0.02), (0.1025, 0.05)], 40, NAVY, at=tuple(o), M=hat)
    shut_book(m, v3(-0.26, 0.012, 0.3), TEAL, 0.5)
    out(emit, 'towelKit', solid=m)

    m = MB()
    lathe(m, [(0.062, 0.0), (0.066, 0.004), (0.088, 0.15), (0.095, 0.152), (0.096, 0.16), (0.09, 0.162), (0.084, 0.155), (0.062, 0.02), (0.0008, 0.02)], 28, CORAL, at=(0, 0, 0), M=rot_z(0.06), cols=[shade(CORAL, 0.9), CORAL, CORAL, shade(CORAL, 0.9), SUN, SUN, shade(CORAL, 0.8), SAND, SAND])
    disc(m, v3(-0.004, 0.115, 0), 0.077, SAND, 24)
    tube(m, [v3(0.0935 * math.cos(a), 0.157 + 0.09 * math.sin(a) * 0.35, 0.09 * math.sin(a)) for a in np.linspace(0, math.pi, 13)], [0.004] * 13, 6, [CREAM] * 13, [(0, 0)] * 13)
    ring = [v3(0.21, 0.02, 0.1) + v3(math.cos(math.pi * k / 5 + 0.3), 0, math.sin(math.pi * k / 5 + 0.3)) * (0.066 if k % 2 == 0 else 0.03) for k in range(10)]
    for k in range(10):                                         # star mould, open side up
        a, b = ring[k], ring[(k + 1) % 10]
        beam(m, a, b, 0.004, 0.036, hexc('#7fbf8a'))
    cylinder(m, v3(0.24, 0.0, -0.12), v3(0.3, 0.2, -0.15), 0.008, 0.008, 9, SKY)                               # spade stuck in the sand
    box(m, v3(0.306, 0.216, -0.153), (0.026, 0.0065, 0.0065), SKY, M=rot_y(0.5), ch=0.003)
    for f in (0.003, -0.003):
        sheet(m, lambda u, v, f=f: v3(0.24, 0.02, -0.12) + rot_y(0.5) @ v3((v - 0.5) * 0.085 * (1 - 0.35 * u * u), 0.02 - 0.09 * u, f + 0.012 * (2 * v - 1) ** 2), 5, 5, SKY, flip=f > 0)
    M = rot_y(-0.7)
    cylinder(m, v3(-0.24, 0.02, 0.05), v3(-0.24, 0.02, 0.05) + M @ v3(0, 0.02, 0.26), 0.0075, 0.0075, 8, SUN)    # rake
    box(m, v3(-0.24, 0.019, 0.05), (0.05, 0.007, 0.006), SUN, M=M)
    for k in range(5):
        box(m, v3(-0.24, 0.006, 0.05) + M @ v3(-0.042 + 0.021 * k, 0, 0), (0.0035, 0.016, 0.0035), SUN, M=M, ch=0)
    for x, z, s in ((0.05, 0.28, 1.0), (-0.13, 0.32, 0.92)):    # sand cakes turned out of the pail
        lathe(m, [(0.093 * s, -0.01), (0.088 * s, 0.01), (0.068 * s, 0.13 * s), (0.062 * s, 0.137 * s), (0.0008, 0.138 * s)], 26, hexc('#c9b07c'), at=(x, 0, z), cols=[shade(SAND, 0.8), shade(SAND, 0.84), shade(SAND, 0.92), SAND, SAND])
    out(emit, 'sandKit', solid=m)


# ------------------------------------------------------------------ the painter's things
def painter(emit):
    """Beech easel with a primed canvas facing +Z (the painter sits 0.62 m in front of it). The pictures are drawn by the game over the canvas:
    0.62 x 0.46 on the tray, leaning back 0.2, the same numbers as in src/game/npc/paintings.ts and src/game/beach/Easel.ts."""
    w, solid = MB(), MB()
    lean = 0.2
    beech, dark = hexc('#d2ab78'), hexc('#8e623a')
    legs = []
    for sx in (-1, 1):
        a, b = v3(sx * 0.36, 0, 0.14), v3(sx * 0.05, 1.62, -0.16)
        beam(solid, a, b, 0.034, 0.022, beech, up=v3(0, 0, 1))
        cylinder(solid, a - UP * 0.004, a + norm(b - a) * 0.05, 0.021, 0.021, 10, hexc('#3a332c'))
        legs.append((a, b))
        for y in (0.68, 1.6):
            q = a + (b - a) * (y / 1.62)
            bolt(solid, q + v3(0, 0, 0.018), (0, 0.15, 1), 0.0085, hexc('#c79a45'))
    beam(solid, v3(0, 0, -0.62), v3(0, 1.6, -0.185), 0.036, 0.022, shade(beech, 0.92))
    cylinder(solid, v3(0, -0.004, -0.62), v3(0, 0.05, -0.606), 0.021, 0.021, 10, hexc('#3a332c'))
    q = lambda y: v3(0, y, 0.03 - (y - 0.62) * 0.187)
    beam(solid, q(0.6), q(1.88), 0.036, 0.024, beech)            # the mast with its row of holes
    for k in range(11):
        disc(solid, q(1.42 + 0.036 * k) + v3(0, 0.002, 0.0126), 0.0048, hexc('#4a3320'), 8, n=v3(0, 0.18, 1))
    box(solid, v3(0, 1.62, -0.165), (0.115, 0.026, 0.017), beech)
    for y, x in ((0.68, 0.246), (0.28, 0.325)):
        beam(solid, v3(-x, y, 0.14 - y * 0.185 + 0.012), v3(x, y, 0.14 - y * 0.185 + 0.012), 0.014, 0.034, beech)
    tube(solid, [v3(0, 0.55, -0.47), v3(0.004, 0.5, -0.25), v3(0, 0.6, 0.0)], [0.0035] * 3, 6, [hexc('#c79a45')] * 3, [(0, 0)] * 3)   # brass chain between the legs
    M = rot_x(-lean)
    cz = lambda y: 0.075 - math.tan(lean) * (y - 0.9)
    box(solid, v3(0, 0.9, cz(0.9) + 0.012), (0.37, 0.013, 0.036), beech, M=M)
    box(solid, v3(0, 0.917, cz(0.9) + 0.046), (0.37, 0.011, 0.0045), dark, M=M)                                   # lip of the tray
    for s in (-1, 1):                                           # wing nut that sets the tray
        soft(solid, v3(s * 0.017, 0.868, cz(0.87) + 0.034), (0.014, 0.008, 0.004), hexc('#c79a45'), e=(1, 1), seg=(10, 5), M=rot_z(0.4 * s))
    ww, h = 0.31, 0.23
    c = v3(0, 0.915 + h * math.cos(lean), cz(0.915 + h) + 0.012)
    box(solid, c - M @ v3(0, 0, 0.012), (ww, h, 0.011), LINEN, M=M, ch=0.003)
    for k in range(9):                                          # tacks along its sides
        for s in (-1, 1):
            sphere(solid, c + M @ v3(s * (ww + 0.0006), -h + 0.03 + k * 0.05, -0.012), 0.0034, STEEL, 6, squash=(0.5, 1, 1))
    top = c + M @ v3(0, h + 0.012, -0.012)
    box(solid, top, (0.032, 0.012, 0.024), dark, M=M)
    box(solid, top + M @ v3(0, -0.012, 0.0185), (0.032, 0.022, 0.0045), dark, M=M)
    bolt(solid, top + M @ v3(0, 0.0, 0.024), M @ v3(0, 0, 1), 0.009, hexc('#c79a45'))
    for k, col in enumerate((RED, YELLOW, TEAL, hexc('#3a5fb0'), PAINT_WHITE)):          # tubes on the tray: flattened towards the fold, a white cap
        o = v3(0.07 + k * 0.055, 0.9225, cz(0.9) + 0.022)
        T = M @ rot_y(1.35 + 0.12 * math.sin(k * 3))
        tube(solid, [o + T @ v3(0, 0, z) for z in (-0.036, -0.03, 0.0, 0.022, 0.03)], [0.0075, 0.0072, 0.0082, 0.0084, 0.005], 10, [STEEL, col, col, PAINT_WHITE, STEEL], [(0, 0)] * 5, squash=[(0.25, 1.3), (0.35, 1.25), (0.85, 1.05), (1, 1), (1, 1)], start_normal=UP)
        cylinder(solid, o + T @ v3(0, 0, 0.03), o + T @ v3(0, 0, 0.042), 0.0052, 0.0047, 9, hexc('#2c2c2e'))
    jar = v3(-0.27, 0.914, cz(0.9) + 0.014)
    lathe(solid, [(0.026, 0), (0.028, 0.006), (0.028, 0.05), (0.024, 0.058), (0.026, 0.062)], 16, hexc('#a9cdd0'), at=tuple(jar), cols=[hexc('#5f8f9a'), hexc('#7fb0b4'), hexc('#a9cdd0'), hexc('#c5dfe0'), hexc('#d8ecec')])
    disc(solid, jar + v3(0, 0.042, 0), 0.026, hexc('#6fa0a8'), 14)
    for k in range(4):
        a = k * 1.7
        p0, p1 = jar + v3(math.cos(a) * 0.012, 0.012, math.sin(a) * 0.012), jar + v3(math.cos(a) * 0.028, 0.17 + 0.02 * k, math.sin(a) * 0.026 - 0.01)
        cylinder(solid, p0, p1, 0.0036, 0.0028, 7, [hexc('#7a2f24'), hexc('#c79a45'), hexc('#2f5f6e'), WOOD_DARK][k])
        d = norm(p1 - p0)
        cylinder(solid, p1, p1 + d * 0.014, 0.0034, 0.0038, 7, STEEL)
        tube(solid, [p1 + d * 0.014, p1 + d * 0.026, p1 + d * 0.042], [0.0038, 0.0052, 0.0008], 7, [WOOD_DARK, [CORAL, TEAL, SUN, NAVY][k], [CORAL, TEAL, SUN, NAVY][k]], [(0, 0)] * 3)
    m = MB()                                                    # a paint rag over the end of the tray
    sheet(m, lambda u, v: v3(0.35 + 0.02 * math.sin(v * 9) + (u - 0.5) * 0.075, 0.922 - max(0, v - 0.25) * 0.24, cz(0.9) + 0.04 + min(v, 0.25) * 0.09 + 0.006 * math.sin(u * 14)), 8, 9, lambda u, v: mix(LINEN, [CORAL, TEAL, SUN][int(u * 2.99)], 0.55 if fnoise(v3(u * 5, v * 5, 1), 1.0, 2) > 0.1 else 0.0))
    solid.merge(m)
    sheet(solid, lambda u, v: v3(0.35 + 0.02 * math.sin(v * 9) + (u - 0.5) * 0.075, 0.921 - max(0, v - 0.25) * 0.24, cz(0.9) + 0.038 + min(v, 0.25) * 0.09 + 0.006 * math.sin(u * 14)), 8, 9, LINEN, flip=True)
    emit('easel', 'solid', 0, solid, **HARD)

    m = MB()                                                    # a finished picture leaning somewhere: tacked edge, stretcher bars behind
    M = rot_x(-0.3)
    box(m, M @ v3(0, 0.2, 0.0035), (0.265, 0.195, 0.0075), LINEN, M=M, ch=0.002)
    for s in (-1, 1):
        box(m, M @ v3(s * 0.245, 0.2, -0.0075), (0.019, 0.194, 0.0085), beech, M=M)
        box(m, M @ v3(0, 0.2 + s * 0.175, -0.0075), (0.228, 0.019, 0.0085), beech, M=M)
        for k in range(8):
            sphere(m, M @ v3(s * 0.2655, 0.035 + k * 0.047, 0.002), 0.003, STEEL, 6, squash=(0.5, 1, 1))
    box(m, M @ v3(0, 0.2, -0.009), (0.228, 0.014, 0.006), beech, M=M)
    beam(m, M @ v3(0, 0.33, -0.02), v3(0, 0.0, -0.3), 0.022, 0.012, beech)
    emit('canvasLeaning', 'solid', 0, m, **HARD)

    s_, wood = MB(), MB()                                       # folding stool: three turned legs, a leather seat 0.44 high
    for k in range(3):
        a = math.tau * k / 3 + math.pi / 2
        d = v3(math.cos(a), 0, math.sin(a))
        cylinder(wood, d * 0.24 - UP * 0.03, d * -0.185 + UP * 0.45, 0.0145, 0.0135, 12, WARM)
        cylinder(s_, d * 0.24 - UP * 0.004, d * 0.222 + UP * 0.03, 0.018, 0.0175, 10, hexc('#3a332c'))
    torus(s_, v3(0, 0.222, 0), 0.03, 0.007, hexc('#c79a45'), 18, 6)
    corner = [v3(-math.cos(math.tau * k / 3 + math.pi / 2), 0, -math.sin(math.tau * k / 3 + math.pi / 2)) * 0.2 + UP * 0.455 for k in range(3)]
    for lift, flip in ((0.0, False), (-0.006, True)):
        for k in range(3):
            A, B, C = corner[k], corner[(k + 1) % 3], v3(0, 0.43, 0)
            pp = lambda u, v, A=A, B=B: C + ((A + (B - A) * u) * 1.0 - C) * v * (1 - 0.13 * math.sin(math.pi * u) * v) + UP * (lift - 0.012 * math.sin(math.pi * v))
            sheet(s_, pp, 8, 6, lambda u, v: shade(hexc('#a5623a'), 0.92 + 0.12 * v if v < 0.93 else 0.7), flip=flip != (np.cross(A - C, B - C)[1] < 0))
    for q in corner:
        soft(s_, q, (0.03, 0.012, 0.03), hexc('#8a4e2c'), e=(1, 1), seg=(12, 5)); bolt(s_, q + UP * 0.011, UP, 0.007, hexc('#c79a45'))
    out(emit, 'paintStool', solid=s_, tri_planks=wood)


def reading(emit):
    """An open book, lying in two hands: +Y up out of the page, the reader on the -Z side."""
    m = MB()
    paper, edge, cover = hexc('#f6efde'), hexc('#d9cdb2'), hexc('#28616f')
    rise = lambda u: 0.0125 * math.sin(min(1.0, u * 1.35) * math.pi * 0.62) * (1 - 0.35 * u) + 0.0035
    for sx in (-1, 1):
        def page(u, v, sx=sx, y=0.0):
            return v3(sx * 0.112 * u, rise(u) + y, (v - 0.5) * 0.17)

        def ink(u, v, sx=sx):
            if sx < 0 and v > 0.5:                              # a small picture on one page: sea, a sail, the sun
                if 0.14 < u < 0.86 and 0.56 < v < 0.9:
                    if (u - 0.68) ** 2 * 0.45 + (v - 0.82) ** 2 < 0.0018:
                        return hexc('#e2843c')
                    if abs(u - 0.4) < (0.82 - v) * 0.36 and 0.66 < v < 0.82:
                        return hexc('#fdfaf2')
                    return hexc('#5f9fae') if v < 0.67 else hexc('#c4dfe0')
                return paper
            u2 = u if sx > 0 else 1 - u
            row = int(v * 26)
            end = 0.9 if (row * 7) % 5 else 0.55
            return hexc('#9a9183') if 0.12 < u2 < end and 0.09 < v < 0.91 and row % 2 == 0 and int(u2 * 34 + row) % 5 else paper
        sheet(m, page, 26, 26, ink, flat=True, flip=sx < 0)
        for v, f in ((0.0, False), (1.0, True)):                 # the block of pages seen from its edges
            sheet(m, lambda a, b, v=v: v3(sx * 0.112 * a, -0.001 + (rise(a) + 0.001) * b, (v - 0.5) * 0.17), 9, 5, lambda a, b: edge if int(b * 5) % 2 else paper, flat=True, flip=f == (sx > 0))
        sheet(m, lambda a, b: v3(sx * (0.112 + 0.0015 * (1 - b)), -0.001 + (rise(1.0) + 0.001) * b, (a - 0.5) * 0.17), 2, 5, lambda a, b: edge if int(b * 5) % 2 else paper, flat=True, flip=sx > 0)
        box(m, v3(sx * 0.0625, -0.0032, 0), (0.0555, 0.002, 0.0905), cover, ch=0.001)
        for sz in (-1, 1):
            box(m, v3(sx * 0.108, -0.0032, sz * 0.081), (0.0105, 0.0026, 0.0105), hexc('#c79a45'), ch=0.0008)
    tube(m, [v3(0, -0.0035, -0.09), v3(0, -0.0035, 0.09)], [0.0085] * 2, 10, [shade(cover, 0.86)] * 2, [(0, 0)] * 2, squash=[(0.42, 1.0)] * 2, start_normal=UP)
    sheet(m, lambda u, v: v3(0.006 + 0.005 * u + 0.004 * math.sin(v * 5), 0.006 + 0.004 * math.sin(v * 3) - 0.03 * max(0, v - 0.85), 0.085 - 0.21 * v), 1, 14, hexc('#c04438'))   # ribbon
    emit('book', 'solid', 0, m, **HARD)


def besom(emit):
    """Besom of palm ribs: +Y is up the handle, the origin at the lower hand."""
    m = MB()
    cane = hexc('#c39a5c')
    ys = [-0.74, -0.5, -0.22, 0.08, 0.32, 0.5]
    pts, rad, cols = [], [], []
    for a, b in zip(ys, ys[1:]):                                # bamboo: a swelling and a dark ring at every node
        for t, r, s in ((0.0, 1.13, 0.72), (0.045, 0.98, 1.02), (0.5, 0.95, 1.0), (0.955, 1.0, 0.94)):
            pts.append(v3(0.0025 * math.sin((a + (b - a) * t) * 4), a + (b - a) * t, 0)); rad.append(0.0136 * r); cols.append(shade(cane, s))
    pts.append(v3(0, 0.5, 0)); rad.append(0.013); cols.append(shade(cane, 0.8))
    tube(m, pts, rad, 12, cols, [(0, 0)] * len(pts))
    tube(m, [v3(0, 0.46, 0), v3(0.018, 0.5, 0.008), v3(0.02, 0.56, 0.01), v3(0.0, 0.585, 0.004), v3(-0.02, 0.56, 0), v3(-0.017, 0.5, 0), v3(0, 0.46, 0)], [0.0028] * 7, 5, [ROPE] * 7, [(0, 0)] * 7)
    rng = random.Random(3)
    for k in range(150):
        a, r = math.tau * k * 0.61803, math.sqrt((k + 0.5) / 150)
        sx, sz = math.cos(a) * r, math.sin(a) * r
        c = mix(hexc('#8d6636'), hexc('#dcbc80'), rng.random())
        L = 0.45 + 0.07 * rng.random() - 0.05 * r
        bend = rng.gauss(0, 0.012)
        p = [v3(sx * 0.02, -0.585, sz * 0.02), v3(sx * 0.033, -0.7, sz * 0.031), v3(sx * 0.07 + bend, -0.7 - L * 0.45, sz * 0.045), v3(sx * 0.128 + bend * 2.5, -0.62 - L, sz * 0.062 + bend)]
        tube(m, p, [0.0034, 0.0032, 0.0025, 0.0009], 4, [shade(c, 0.72), shade(c, 0.86), c, shade(c, 1.08)], [(0, 0)] * 4, cap=False)
    for y, c in ((-0.622, hexc('#7a3b2e')), (-0.682, hexc('#7a3b2e')), (-0.77, hexc('#c8a566'))):
        for q in range(4):
            rr = 0.0325 if y > -0.75 else 0.05
            torus(m, (0, y - q * 0.0075, 0), rr, 0.0046, shade(c, 0.9 + 0.12 * (q % 2)), 20, 5)
    emit('broom', 'solid', 0, m, custom_normals=False, sharp_angle=60)


# ------------------------------------------------------------------ the castaway's camp by the wreck
def firewood(emit):
    """`axe`: held at the middle of its grip, the handle along +Y with the head 0.5 up and the edge towards +Z. `logRound`: a piece of trunk standing on
    end, 0.3 high. `logHalf`: one half of it, bark towards +X, the split face in the plane x = 0."""
    w, solid = MB(), MB()
    pts = [v3(0, y, z) for y, z in ((-0.23, -0.012), (-0.19, 0.004), (-0.05, 0.006), (0.15, -0.004), (0.36, 0.002), (0.545, 0.0))]
    tube(w, pts, [0.021, 0.0165, 0.0145, 0.0145, 0.016, 0.0165], 14, [WARM] * 6, [(0, 0)] * 6, squash=[(0.78, 1.3)] * 6)
    prof = [(-0.055, 0.03, 0.02), (-0.045, 0.036, 0.023), (0.02, 0.034, 0.023), (0.05, 0.036, 0.0185), (0.09, 0.05, 0.012), (0.12, 0.064, 0.0065), (0.137, 0.072, 0.0008)]
    n, rows = 9, []
    for z, h, t in prof:                                        # the head: a ring of points round the section, thinning to the edge
        c = hexc('#4a5158') if z < 0.1 else hexc('#c9d0d4')
        ring = [(t, -h + 2 * h * i / (n - 1), 1) for i in range(n)] + [(-t, h - 2 * h * i / (n - 1), -1) for i in range(n)]
        rows.append([solid.add(v3(x, 0.5 + y - 0.012 * (z > 0.1) * 0, z - 0.012 * (y / h) ** 2 * (z > 0.08)), norm(v3(s, 0, 0.12)), c) for x, y, s in ring])
    for a, b in zip(rows, rows[1:]):
        for i in range(2 * n):
            solid.quad(a[i], a[(i + 1) % (2 * n)], b[(i + 1) % (2 * n)], b[i])
    box(solid, v3(0, 0.5, -0.056), (0.0195, 0.03, 0.004), hexc('#3d444a'), ch=0.003)
    box(solid, v3(0, 0.547, 0), (0.004, 0.003, 0.016), hexc('#7d858b'), ch=0)
    out(emit, 'axe', tri_wood_whole=w, solid=solid)

    BARK, SAP, HEART = hexc('#75583f'), hexc('#d9b98a'), hexc('#b98d5c')
    rad = lambda a: 0.098 * (1 + 0.05 * math.sin(3 * a + 1) + 0.03 * math.sin(7 * a))

    def bark(mb, a0, a1, n):
        sheet(mb, lambda u, v: (lambda a: v3(math.cos(a) * rad(a), 0.3 * v, math.sin(a) * rad(a)))(a0 + (a1 - a0) * u), n, 7,
              lambda u, v: shade(BARK, 0.72 + 0.5 * fnoise(v3(math.cos(a0 + (a1 - a0) * u) * 5, v * 1.6, math.sin(a0 + (a1 - a0) * u) * 5) * 2.4, 1.0, 3)))

    def ends(mb, a0, a1, n):
        for y, up in ((0.0, -1), (0.3, 1)):
            c = mb.add(v3(0, y, 0), v3(0, up, 0), HEART)
            prev = None
            for k in range(8):
                f = (k + 1) / 8
                col = BARK if k == 7 else shade(mix(HEART, SAP, min(1, f * 1.3)), 0.86 if k % 2 else 1.05)
                row = [mb.add(v3(math.cos(a) * rad(a) * f, y, math.sin(a) * rad(a) * f), v3(0, up, 0), col) for a in np.linspace(a0, a1, n + 1)]
                for i in range(n):
                    if prev:
                        q = (prev[i], row[i], row[i + 1], prev[i + 1])
                        mb.quad(*(q if up < 0 else q[::-1]))
                    else:
                        t = (c, row[i], row[i + 1])
                        mb.tri(*(t if up < 0 else t[::-1]))
                prev = row
    s = MB(); bark(s, 0, math.tau, 40); ends(s, 0, math.tau, 40)
    out(emit, 'logRound', solid=s)
    s = MB(); bark(s, -math.pi / 2, math.pi / 2, 22); ends(s, -math.pi / 2, math.pi / 2, 22)
    split = lambda u, v: v3(0.004 * math.sin(v * 9 + 3 * math.sin(u * 5)) * math.sin(math.pi * u), 0.3 * v, (2 * u - 1) * rad(math.pi / 2))
    sheet(s, split, 14, 20, lambda u, v: shade(mix(HEART, SAP, min(1, abs(2 * u - 1) * 1.5)), 0.9 + 0.22 * fnoise(v3(u * 26, v * 1.5, 2), 1.0, 2)), flip=True)
    out(emit, 'logHalf', solid=s)

    # an orange, and what is left of it after a bite: rind below, the segments looking up (+Y)
    PEEL, PITH, FLESH = hexc('#f0851f'), hexc('#f6e3bd'), hexc('#f7a02c')
    r = 0.043
    pore = lambda p: 1 + 0.012 * fnoise(p * 9, 1.0, 2) - 0.05 * math.exp(-((p[0] ** 2 + p[2] ** 2) / 0.012)) * (p[1] > 0)
    s = MB(); soft(s, v3(0, 0, 0), (r, r * 0.95, r), PEEL, e=(1, 1), seg=(28, 18), bulge=pore)
    cylinder(s, v3(0, r * 0.88, 0), v3(0.001, r * 0.99, 0), 0.0035, 0.003, 7, hexc('#5a7a35'))
    out(emit, 'orange', solid=s)
    s = MB()
    lathe(s, [(0.0, -r * 0.95), (r * 0.4, -r * 0.88), (r * 0.72, -r * 0.67), (r * 0.93, -r * 0.35), (r, 0.0), (r * 0.99, 0.004), (r * 0.9, 0.003)], 30, PEEL, cols=[PEEL] * 5 + [PITH] * 2)
    disc(s, v3(0, 0.0025, 0), r * 0.91, PITH, 30, n=UP)
    for k in range(9):
        a0, a1 = math.tau * k / 9 + 0.05, math.tau * (k + 1) / 9 - 0.05
        sheet(s, lambda u, v, a0=a0, a1=a1: (lambda a, q: v3(math.cos(a) * q, 0.0035 + 0.004 * math.sin(math.pi * u) * math.sin(math.pi * min(1, v * 1.1)), math.sin(a) * q))(a0 + (a1 - a0) * (0.5 + (u - 0.5) * (0.35 + 0.65 * v)), r * (0.1 + 0.76 * v)), 6, 5, lambda u, v: shade(FLESH, 0.86 + 0.2 * v), flip=True)
    out(emit, 'orangeHalf', solid=s)


def castaway(emit):
    """`castawayTent`: a lean-to of ship's timber under a patched sail, with a bed of palm leaves (0.34 high, along X) and a sea chest beside it.
    `castawayPost`: the days, cut into a post. `signalFire`: driftwood stacked for a beacon. `castawayTable`: a hatch cover on two kegs."""
    grey, w, solid, canvas = MB(), MB(), MB(), MB()
    for sx in (-1, 1):
        limb(grey, [(sx * 1.45, -0.3, 0.95), (sx * 1.4, 0.9, 0.86), (sx * 1.34, 1.95, 0.78)], 0.06, 0.045, 110 + sx, sides=12, steps=6, broken=False)
        limb(grey, [(sx * 1.5, -0.15, -1.15), (sx * 1.42, 0.95, -0.2), (sx * 1.36, 2.04, 0.84)], 0.05, 0.036, 120 + sx, sides=12, steps=6)
        bound(solid, v3(sx * 1.352, 1.78, 0.79), v3(sx * 1.34, 1.94, 0.782), 0.056, 7, thick=0.01)
    limb(grey, [(-1.66, 1.93, 0.8), (0, 2.0, 0.8), (1.68, 1.94, 0.8)], 0.048, 0.04, 131, sides=12, steps=7)
    limb(grey, [(-1.55, 0.98, -0.2), (0, 1.0, -0.2), (1.55, 0.98, -0.2)], 0.034, 0.03, 133, sides=10, steps=6)
    limb(grey, [(-1.7, 0.08, -1.06), (0, 0.1, -1.1), (1.7, 0.07, -1.04)], 0.055, 0.05, 134, sides=12, steps=6)
    patches = [(0.2, 0.3, 0.09, 0.1, hexc('#b8553f')), (0.68, 0.58, 0.075, 0.12, hexc('#5f8790')), (0.45, 0.82, 0.06, 0.06, hexc('#c9a45c'))]

    def sail(u, v):
        x = (2 * u - 1) * (1.62 - 0.05 * math.sin(math.pi * v))
        sag = 0.09 * math.sin(math.pi * v) ** 0.8 * (0.4 + 0.6 * math.sin(math.pi * u)) if v < 0.52 else 0.06 * math.sin(math.pi * v)
        return v3(x, 2.07 - 1.95 * v - sag + 0.02 * math.sin(u * 21) * v, 0.92 - 2.02 * v)

    def sailcloth(u, v):
        for pu, pv, a, b, c in patches:
            if abs(u - pu) < a and abs(v - pv) < b:
                return shade(c, 0.72 if abs(abs(u - pu) - a) < 0.014 or abs(abs(v - pv) - b) < 0.014 else 1)
        seam = abs((u * 7) % 1.0 - 0.5) > 0.47
        return shade(hexc('#e3d6b8'), (0.8 if seam else 1.0) * (0.93 + 0.12 * fnoise(v3(u * 6, v * 6, 2), 1.0, 2)) * (1 - 0.18 * max(0, v - 0.8) / 0.2))
    sheet(canvas, sail, 44, 26, sailcloth, wind=lambda u, v: (0.02 + 0.08 * math.sin(math.pi * v) * math.sin(math.pi * u), 0.2), flat=True)
    sheet(canvas, lambda u, v: v3((2 * u - 1) * 1.62, 2.07 - 0.26 * v * (0.75 + 0.25 * math.sin(u * 17)), 0.92 + 0.02 * math.sin(u * 14 + v)), 30, 3, lambda u, v: shade(hexc('#e3d6b8'), 0.95 - 0.1 * v), wind=lambda u, v: (0.05 + 0.3 * v, 0.2))
    for k in range(6):                                          # lacing along the ridge
        x = -1.35 + 0.54 * k
        torus(solid, v3(x, 1.985, 0.83), 0.066, 0.008, ROPE, 14, 5, M=rot_z(math.pi / 2 + 0.15))
    # the bed: a frame of planks, leaves, a blanket turned back, a rolled coat for a pillow
    for sz in (-1, 1):
        beam(w, v3(-1.05, 0.17, -0.3 + sz * 0.42), v3(1.05, 0.17, -0.3 + sz * 0.42), 0.045, 0.15, DARK)
    for sx in (-1, 1):
        beam(w, v3(sx * 1.03, 0.2, -0.76), v3(sx * 1.03, 0.2, 0.16), 0.045, 0.22, WARM)
    rng = random.Random(12)
    for k in range(64):
        x, z = rng.uniform(-0.95, 0.95), -0.3 + rng.uniform(-0.36, 0.36)
        a, L = rng.gauss(math.pi / 2, 0.6), rng.uniform(0.22, 0.42)
        d, s = v3(math.cos(a), 0, math.sin(a)), v3(-math.sin(a), 0, math.cos(a))
        y = 0.24 + rng.uniform(0, 0.045)
        c = mix(hexc('#a89a58'), hexc('#7d8a4a'), rng.random())
        q = [solid.add(v3(x, y, z) + d * L * t + s * wd + UP * h, UP, shade(c, m), (-1, 0)) for t, wd, h, m in ((-1, 0, 0, 0.8), (0, 0.03, 0.004, 1), (0, 0, 0.02, 1.12), (0, -0.03, 0.004, 0.9), (1, 0, -0.01, 1.05))]
        for f in ((0, 1, 2), (0, 2, 3), (1, 4, 2), (2, 4, 3)):
            solid.tri(*(q[i] for i in f))
    soft(solid, v3(0, 0.235, -0.3), (0.98, 0.055, 0.39), hexc('#8f8a4e'), e=(0.3, 0.8), seg=(28, 6), bulge=lambda p: 1 + 0.03 * math.sin(p[0] * 11) * math.cos(p[2] * 9))
    stripe = lambda u, v: hexc('#a8483a') if int(u * 14) in (2, 11) else hexc('#5e7f86') if int(u * 14) in (4, 9) else hexc('#d9cba6')
    sheet(solid, lambda u, v: v3(-0.98 + 1.25 * u, 0.312 + 0.012 * math.sin(u * 13 + v * 3) - 0.13 * max(0, abs(2 * v - 1) - 0.82) / 0.18, -0.3 + (2 * v - 1) * 0.425), 26, 16, stripe)
    soft(solid, v3(0.76, 0.34, -0.3), (0.13, 0.065, 0.3), hexc('#3f5560'), e=(0.7, 0.9), seg=(18, 8), bulge=lambda p: 1 + 0.06 * math.sin(p[2] * 13))
    for z in (-0.44, -0.16):
        torus(solid, v3(0.76, 0.34, z), 0.1, 0.007, hexc('#6d4a34'), 18, 5, M=np.diag([1.33, 1, 1]) @ rot_x(math.pi / 2) @ np.diag([1, 1, 0.68]))
    # sea chest and a lantern on it
    o = v3(1.18, 0, 0.42)
    M = rot_y(-0.35)
    for y in (0.07, 0.17, 0.27):
        for s in (-1, 1):
            box(w, o + M @ v3(0, y, s * 0.17), (0.29, 0.047, 0.012), WARM, M=M); box(w, o + M @ v3(s * 0.29, y, 0), (0.012, 0.047, 0.17), WARM, M=M)
    for k in range(5):
        a = -1.05 + 0.525 * k
        box(w, o + M @ v3(0, 0.315 + 0.075 * math.cos(a), 0.175 * math.sin(a)), (0.3, 0.008, 0.052), WARM, M=M @ rot_x(a * 0.72))
    for s in (-0.19, 0.19):
        pts = [o + M @ v3(s, y, z) for y, z in ((0.02, 0.187), (0.31, 0.187), (0.38, 0.12), (0.402, 0.0), (0.38, -0.12), (0.31, -0.187), (0.02, -0.187))]
        tube(solid, pts, [0.02] * 7, 6, [IRON] * 7, [(0, 0)] * 7, squash=[(0.22, 1)] * 7, start_normal=norm(M @ v3(0, 0, 1)))
    box(solid, o + M @ v3(0, 0.295, 0.192), (0.035, 0.045, 0.007), hexc('#b98a3a'), M=M)
    out(emit, 'castawayTent', tri_wood_b=grey, tri_planks=w, solid=solid, canvas=canvas)

    grey, solid = MB(), MB()
    limb(grey, [(0, -0.4, 0), (0.02, 0.5, 0.01), (0.0, 1.32, 0.0)], 0.092, 0.075, 141, sides=18, steps=8, flute=0.05, broken=False)
    for k in range(47):                                         # days in bundles of five, each cut a dark notch
        r, i = divmod(k, 5)
        row, side = divmod(r, 2)
        y = 1.16 - row * 0.13
        a = math.pi / 2 + (0.42 if side == 0 else -0.42)
        d, t = v3(math.cos(a), 0, math.sin(a)), v3(math.sin(a), 0, -math.cos(a))
        rr = 0.0855 + (1.2 - y) * 0.009
        if i < 4:
            p = d * rr + t * (-0.03 + 0.017 * i) + UP * y
            box(solid, p, (0.0028, 0.034, 0.004), hexc('#3b2c20'), M=np.column_stack([t, UP, d]), ch=0)
        else:
            box(solid, d * (rr + 0.001) + UP * y, (0.044, 0.0028, 0.004), hexc('#3b2c20'), M=np.column_stack([t, UP, d]) @ rot_z(0.55), ch=0)
    bound(solid, v3(0, 0.36, 0), v3(0, 0.46, 0), 0.09, 6)
    tube(solid, [v3(0.03, 0.42, 0.09), v3(0.05, 0.3, 0.12), v3(0.06, 0.2, 0.11)], [0.004] * 3, 5, [ROPE] * 3, [(0, 0)] * 3)   # the knife on its string
    cylinder(solid, v3(0.06, 0.2, 0.11), v3(0.062, 0.1, 0.11), 0.011, 0.009, 9, WOOD_DARK)
    box(solid, v3(0.0635, 0.045, 0.11), (0.011, 0.055, 0.0015), STEEL, ch=0)
    out(emit, 'castawayPost', tri_wood_b=grey, solid=solid)

    grey, solid = MB(), MB()
    for k in range(13):                                         # beacon: a cone of driftwood round a pole
        a = math.tau * k / 13 + 0.2 * math.sin(k * 5)
        r = 0.62 + 0.12 * math.sin(k * 3)
        d = v3(math.cos(a), 0, math.sin(a))
        limb(grey, [d * r - UP * 0.08, d * r * 0.52 + UP * 0.62 + v3(-d[2], 0, d[0]) * 0.05, d * -0.05 + UP * (1.35 + 0.2 * math.sin(k * 7))], 0.042, 0.02, 150 + k, sides=9, steps=4)
    for k in range(9):
        a = math.tau * k / 9 + 0.3
        c = v3(math.cos(a), 0, math.sin(a)) * 0.98
        soft(solid, c + UP * 0.05, (0.15 + 0.03 * (k % 3), 0.1, 0.12), shade(hexc('#8e8a82'), 0.86 + 0.07 * (k % 4)), e=(0.9, 0.85), seg=(22, 12), M=rot_y(a * 3), bulge=lambda p, k=k: 1 + 0.12 * fnoise(p * 1.3 + v3(k, 0, 0), 1.0, 2))
    rng = random.Random(8)
    for k in range(70):                                         # tinder: twigs and dry palm leaflets
        a, r, y = rng.uniform(0, math.tau), 0.42 * math.sqrt(rng.random()), 0.0
        y = 0.03 + (0.34 - 0.62 * r) * rng.random()
        t = rng.uniform(0, math.tau)
        d = norm(v3(math.cos(t), rng.uniform(-0.25, 0.35), math.sin(t)))
        p, L = v3(math.cos(a) * r, y, math.sin(a) * r), rng.uniform(0.12, 0.26)
        if k % 5 < 2:
            tube(solid, [p - d * L, p + UP * 0.012, p + d * L], [0.007, 0.009, 0.004], 5, [shade(hexc('#7d6a50'), rng.uniform(0.75, 1.1))] * 3, [(0, 0)] * 3)
        else:
            w = norm(np.cross(d, UP)) * 0.018
            c = mix(hexc('#b49a5c'), hexc('#8d7a44'), rng.random())
            for f in (1, -1):
                q = [solid.add(x, UP * f, shade(c, m), (-1, 0)) for x, m in ((p - d * L, 0.8), (p + w, 0.95), (p + d * L - UP * 0.02, 1.1), (p - w, 0.9))]
                solid.quad(*(q if f < 0 else q[::-1]))
    out(emit, 'signalFire', tri_wood_b=grey, solid=solid)

    w, solid = MB(), MB()
    for s in (-1, 1):                                           # two kegs and a grating from the hold
        lathe(w, [(0.15, 0.0), (0.172, 0.1), (0.182, 0.23), (0.172, 0.36), (0.15, 0.46)], 20, WARM, at=(s * 0.4, 0, 0), cap=True)
        for y, r in ((0.05, 0.164), (0.13, 0.178), (0.33, 0.178), (0.41, 0.164)):
            lathe(solid, [(r, y - 0.016), (r + 0.003, y - 0.013), (r + 0.003, y + 0.013), (r, y + 0.016)], 24, IRON, at=(s * 0.4, 0, 0))
    for sz in (-1, 1):
        box(w, v3(0, 0.49, sz * 0.36), (0.68, 0.032, 0.036), DARK)
        box(w, v3(sz * 0.645, 0.49, 0), (0.036, 0.032, 0.33), DARK)
    for k in range(6):
        box(w, v3(0, 0.5, -0.275 + 0.11 * k), (0.61, 0.019, 0.044), WARM, top_col=WHITE)
    # a tin mug, a chart held down by a compass, half a coconut
    lathe(solid, [(0.036, 0), (0.038, 0.004), (0.038, 0.075), (0.04, 0.078), (0.036, 0.074), (0.035, 0.01)], 18, ALU, at=(-0.42, 0.519, 0.14), cols=[STEEL, ALU, ALU, PAINT_WHITE, STEEL, STEEL])
    torus(solid, v3(-0.468, 0.558, 0.14), 0.02, 0.0045, ALU, 14, 5, M=rot_x(math.pi / 2))
    sheet(solid, lambda u, v: v3(-0.22 + 0.5 * u, 0.523 + 0.02 * (max(0, u - 0.9) * 10) ** 2 + 0.003 * math.sin(u * 9 + v * 4), 0.17 - 0.34 * v), 20, 14, lambda u, v: hexc('#8a6a3c') if abs((u - 0.45) ** 2 * 5 + (v - 0.5) ** 2 * 6 - 0.5 - 0.12 * math.sin(math.atan2(v - 0.5, u - 0.45) * 5)) < 0.05 else (hexc('#a8483a') if abs(u - 0.6) + abs(v - 0.35) < 0.05 else shade(hexc('#e6d4a4'), 0.94 + 0.08 * fnoise(v3(u * 5, v * 5, 0), 1.0, 2))), flip=True)
    lathe(solid, [(0.03, 0), (0.036, 0.003), (0.036, 0.014), (0.031, 0.017), (0.03, 0.013)], 20, hexc('#c79a45'), at=(0.12, 0.526, 0.05)); disc(solid, v3(0.12, 0.539, 0.05), 0.03, CREAM, 18)
    box(solid, v3(0.12, 0.541, 0.05), (0.022, 0.001, 0.003), RED, M=rot_y(0.7), ch=0)
    husk = hexc('#6d4c30')
    lathe(solid, [(0.012, 0.0), (0.045, 0.012), (0.063, 0.045), (0.066, 0.066), (0.058, 0.066), (0.05, 0.03), (0.0008, 0.014)], 22, husk, at=(0.44, 0.519, -0.12), cols=[husk, husk, shade(husk, 1.15), shade(husk, 1.2), hexc('#f7f1e2'), hexc('#f7f1e2'), hexc('#efe8d6')])
    out(emit, 'castawayTable', tri_planks=w, solid=solid)


# ------------------------------------------------------------------ gulls
def gull(emit):
    """`gullBody`: 0.45 m gull gliding towards +Z, origin between the wings. `gullWingL`, `gullWingR`: one wing, 0.6 m, origin on the
    shoulder, reaching to -X and +X; every quill of the hand and the arm can be told apart. The game flaps them about Z."""
    b = MB()
    white, grey, dgrey, black, yellow, pink = hexc('#faf8f2'), hexc('#a4aeb6'), hexc('#7e8a94'), hexc('#26282c'), hexc('#f0b02e'), hexc('#e2a48e')
    zs = [-0.225, -0.19, -0.14, -0.08, -0.02, 0.04, 0.09, 0.13, 0.16, 0.185, 0.21, 0.228, 0.236]
    ys = [0.004, 0.002, -0.002, -0.006, -0.006, -0.002, 0.006, 0.017, 0.027, 0.033, 0.035, 0.032, 0.03]
    rs = [0.012, 0.026, 0.043, 0.057, 0.063, 0.061, 0.053, 0.042, 0.037, 0.0385, 0.035, 0.022, 0.011]
    ids = tube(b, [v3(0, y, z) for y, z in zip(ys, zs)], rs, 14, lambda i, j: white, [(0, 0)] * 13, start_normal=UP, squash=[(0.9, 1.0)] * 13)
    for row in ids[2:6]:                                        # the grey mantle over the back
        for q in row:
            if b.v[q][1] > 0.032:
                b.c[q] = grey
    # bill: hooked, with the red spot
    tube(b, [v3(0, 0.032, 0.226), v3(0, 0.0315, 0.25), v3(0, 0.0285, 0.272), v3(0, 0.0205, 0.2835)], [0.0125, 0.0098, 0.0078, 0.0022], 9, [yellow, yellow, yellow, shade(yellow, 0.85)], [(0, 0)] * 4, squash=[(0.95, 0.66), (0.9, 0.6), (0.85, 0.55), (0.8, 0.5)], start_normal=UP)
    tube(b, [v3(0, 0.0215, 0.226), v3(0, 0.02, 0.25), v3(0, 0.0195, 0.268)], [0.0068, 0.0058, 0.0016], 8, [shade(yellow, 0.9), RED, shade(yellow, 0.9)], [(0, 0)] * 3)
    for s in (-1, 1):
        sphere(b, v3(s * 0.0285, 0.044, 0.203), 0.0068, yellow, 9, squash=(0.55, 1, 1)); sphere(b, v3(s * 0.0312, 0.044, 0.204), 0.0042, black, 8, squash=(0.6, 1, 1))
        tube(b, [v3(s * 0.02, -0.05, -0.08), v3(s * 0.019, -0.045, -0.15), v3(s * 0.017, -0.034, -0.2)], [0.0052, 0.0042, 0.0036], 6, [pink] * 3, [(0, 0)] * 3)   # feet folded back
        for t in (-1, 0, 1):
            tube(b, [v3(s * 0.017, -0.034, -0.2), v3(s * 0.017 + t * 0.008, -0.029, -0.235)], [0.0028, 0.0016], 5, [pink, shade(pink, 0.8)], [(0, 0)] * 2)
    feather(b, white, black)
    out(emit, 'gullBody', solid=b)
    for name, sx in (('gullWingL', -1), ('gullWingR', 1)):
        w = MB()

        def bone(u):                                            # leading edge from the shoulder over the wrist to the tip
            return v3(sx * 0.6 * u, 0.026 * math.sin(u * math.pi * 0.9), 0.045 + 0.05 * math.sin(min(1, u / 0.46) * math.pi / 2) - 0.21 * max(0, u - 0.44) ** 1.45)
        chord = lambda u: 0.155 * (1 - 0.35 * u) if u < 0.5 else 0.128 * (1 - 0.55 * (u - 0.5) * 2)
        for up in (1, -1):                                      # the arm and hand: a cambered blade under the quills
            P = lambda u, v: bone(u * 0.93) + v3(0, 0.0075 * up * math.sin(math.pi * min(1, (1 - v) * 1.1)) ** 0.7 + 0.004 * (1 - v), -chord(u * 0.93) * 0.55 * v)
            sheet(w, P, 14, 4, lambda u, v, up=up: (white if v < 0.12 else mix(grey, dgrey, 0.25 * v)) if up > 0 else shade(white, 0.97), flip=(up > 0) == (sx > 0))
        for k in range(24):                                     # quills: fourteen on the arm, ten on the hand, fanned out to the tip
            t = k / 23
            hand = k >= 14
            u = 0.05 + 0.5 * k / 14 if not hand else 0.55 + 0.385 * (k - 14) / 9
            a = 0.1 * t if not hand else 0.16 + 1.02 * ((k - 14) / 9) ** 1.25
            L = chord(u) * (0.95 if not hand else 1.18 + 0.16 * (k - 14) / 9)
            p = bone(u) + v3(0, 0.001 - 0.0004 * k, -chord(u) * 0.32)
            d = v3(sx * math.sin(a), -0.03 * t, -math.cos(a))
            s = v3(math.cos(a), 0, sx * math.sin(a)) * (0.0205 if not hand else 0.0175)
            for up in (1, -1):
                row = []
                for q, wd in ((0.0, 0.85), (0.55, 1.0), (0.86, 0.8), (1.0, 0.12)):
                    c = grey if up > 0 else shade(white, 0.95)
                    if hand and k >= 17:
                        c = black if q > 0.42 - 0.03 * (k - 17) else c
                        if q == 1.0 and k < 22:
                            c = white
                    elif q > 0.8:
                        c = white
                    o = p + d * L * q + UP * (0.0012 * up - 0.006 * q * q)
                    row.append([w.add(o + s * wd * m, UP * up, shade(c, 1.0 if m else 0.9), (-1, 0)) for m in (-1, 0, 1)])
                for A, B in zip(row, row[1:]):
                    for m in range(2):
                        f = (A[m], A[m + 1], B[m + 1], B[m])
                        w.quad(*(f if up < 0 else f[::-1]))
        out(emit, name, solid=w)


def gull_standing(emit):
    """The same gull on its feet. `gullStand`: body with folded wings, origin between the hips, 0.118 m above the soles, facing +Z.
    `gullHead`: neck and head on their pivot at the foot of the neck (0, 0.062, 0.088). `gullLeg`: one leg with its foot, origin at the hip.
    `morsel`: a torn-off bite of something, to be tinted."""
    white, grey, dgrey, black, yellow, pink = hexc('#faf8f2'), hexc('#a4aeb6'), hexc('#7e8a94'), hexc('#26282c'), hexc('#f0b02e'), hexc('#e2a48e')
    b = MB()
    line = [(-0.185, 0.012, 0.010), (-0.16, 0.013, 0.021), (-0.125, 0.012, 0.036), (-0.08, 0.010, 0.050), (-0.03, 0.011, 0.060), (0.02, 0.020, 0.0635), (0.06, 0.036, 0.059), (0.088, 0.054, 0.049), (0.105, 0.070, 0.038), (0.111, 0.084, 0.028)]
    tube(b, [v3(0, y, z) for z, y, _ in line], [r for *_, r in line], 18, lambda i, j: white, [(0, 0)] * len(line), start_normal=UP, squash=[(1.0, 0.94)] * len(line))
    zs, ys, rs = [[q[k] for q in line] for k in range(3)]

    def around(s, u, v, off):                                   # the wing lies round the flank: u from the shoulder to the tip, v from the back down
        z = 0.078 - 0.325 * u
        y, r = float(np.interp(z, zs, ys)), max(float(np.interp(z, zs, rs)), 0.02 if z > -0.2 else 0.012)
        if z < -0.16:
            y += (-0.16 - z) * 0.16
        top, low = 1.32 - 0.1 * u, -0.42 + 0.95 * max(0.0, u - 0.25) ** 1.1 + (0.5 * (1 - u / 0.09) ** 2 if u < 0.09 else 0)
        a = top + (low - top) * v
        return v3(s * (r + 0.006 + off) * math.cos(a), y + (r + 0.004 + off) * math.sin(a), z)

    def tint(u, v):
        if u > 0.66 + 0.1 * v:                                  # the black hand with its white spots
            return white if (int(v * 5) + int(u * 26)) % 7 == 0 and u > 0.8 else black
        if v > 0.8 and u > 0.12 or 0.6 + 0.1 * v < u:
            return shade(white, 0.98)                           # white edge of the arm quills
        quill = (v * 7 + u * 2.2) % 1.0
        return shade(mix(grey, dgrey, 0.2 * v), 0.88 if quill < 0.14 else 1.0 + 0.05 * quill)
    for s in (-1, 1):
        sheet(b, lambda u, v: around(s, u, v, 0.0035 * math.sin(math.pi * min(1, v * 1.15))), 34, 14, tint, flip=s < 0)
        sheet(b, lambda u, v: around(s, u, v, -0.003), 20, 6, lambda u, v: black if u > 0.68 else shade(white, 0.9), flip=s > 0)
        lathe(b, [(0.004, -0.03), (0.011, -0.022), (0.02, -0.002), (0.024, 0.02)], 10, shade(white, 0.97), at=(s * 0.026, 0.0, 0.004))        # feathered thigh
    for k in range(9):                                          # tail quills
        a = (k - 4) * 0.075
        d, q = v3(math.sin(a), -0.04, -math.cos(a)), v3(math.cos(a), 0, math.sin(a)) * 0.0115
        o = v3(math.sin(a) * 0.04, 0.007 - 0.0006 * abs(k - 4), -0.14)
        for up in (1, -1):
            row = [[b.add(o + d * 0.12 * t + q * wd * m + UP * 0.001 * up, UP * up, shade(white, sh), (-1, 0)) for m in (-1, 1)] for t, wd, sh in ((0, 0.8, 0.94), (0.8, 1.15, 0.98), (1.0, 0.5, 1.0))]
            for A, B in zip(row, row[1:]):
                f = (A[0], A[1], B[1], B[0])
                b.quad(*(f if up < 0 else f[::-1]))
    out(emit, 'gullStand', solid=b)

    h = MB()
    neck = [(-0.022, -0.012, 0.043), (0.004, 0.001, 0.040), (0.028, 0.009, 0.034), (0.050, 0.013, 0.0305), (0.070, 0.017, 0.0325), (0.086, 0.021, 0.034), (0.101, 0.024, 0.029), (0.111, 0.026, 0.018), (0.1145, 0.027, 0.006)]
    tube(h, [v3(0, y, z) for y, z, _ in neck], [r for *_, r in neck], 16, lambda i, j: white, [(0, 0)] * len(neck), start_normal=v3(0, 0, 1), squash=[(1.0, 0.94)] * 4 + [(1.12, 0.92)] * 5)
    tube(h, [v3(0, 0.082, 0.030), v3(0, 0.0815, 0.048), v3(0, 0.079, 0.060), v3(0, 0.077, 0.066)], [0.030, 0.0235, 0.0155, 0.011], 14, [white] * 4, [(0, 0)] * 4, squash=[(1, 0.95), (0.95, 0.92), (0.9, 0.9), (0.85, 0.85)], start_normal=UP)
    tube(h, [v3(0, 0.0795, 0.058), v3(0, 0.079, 0.082), v3(0, 0.0762, 0.104), v3(0, 0.0678, 0.1155)], [0.0125, 0.0098, 0.0078, 0.0022], 10, [yellow, yellow, yellow, shade(yellow, 0.85)], [(0, 0)] * 4, squash=[(0.95, 0.66), (0.9, 0.6), (0.85, 0.55), (0.8, 0.5)], start_normal=UP)
    tube(h, [v3(0, 0.0695, 0.058), v3(0, 0.0675, 0.082), v3(0, 0.067, 0.100)], [0.0068, 0.0058, 0.0016], 8, [shade(yellow, 0.9), RED, shade(yellow, 0.9)], [(0, 0)] * 3)
    for s in (-1, 1):
        sphere(h, v3(s * 0.0258, 0.0905, 0.0415), 0.0072, RED, 10, squash=(0.42, 1, 1)); sphere(h, v3(s * 0.0268, 0.0905, 0.0418), 0.0063, yellow, 10, squash=(0.5, 1, 1)); sphere(h, v3(s * 0.0286, 0.0905, 0.042), 0.0036, black, 8, squash=(0.6, 1, 1))
    out(emit, 'gullHead', solid=h)

    g = MB()
    tube(g, [v3(0, -0.012, 0.001), v3(0, -0.05, -0.006), v3(0, -0.056, -0.0065), v3(0, -0.108, 0.002)], [0.0056, 0.0044, 0.0054, 0.0042], 8, [pink] * 4, [(0, 0)] * 4)
    toes = [v3(-0.021, -0.1165, 0.034), v3(0, -0.1165, 0.042), v3(0.021, -0.1165, 0.034)]
    for t in toes:
        tube(g, [v3(0, -0.109, 0.002), v3(*(t * v3(0.55, 1, 0.55) + v3(0, 0.0015, 0))), t], [0.0044, 0.0032, 0.0018], 6, [pink, pink, shade(pink, 0.6)], [(0, 0)] * 3)
    tube(g, [v3(0, -0.11, 0), v3(0, -0.1155, -0.011)], [0.003, 0.0014], 5, [pink, shade(pink, 0.6)], [(0, 0)] * 2)
    for p, q in zip(toes, toes[1:]):                            # the web between them
        for up in (1, -1):
            m = (p + q) / 2 * v3(1, 1, 0.86)
            i = [g.add(w + UP * 0.0006 * up, UP * up, shade(pink, sh), (-1, 0)) for w, sh in ((v3(0, -0.113, 0.004), 0.95), (p, 0.88), (m, 0.82), (q, 0.88))]
            for T in ((i[0], i[1], i[2]), (i[0], i[2], i[3])):
                g.tri(*(T if up > 0 else T[::-1]))
    out(emit, 'gullLeg', solid=g)

    c = MB()
    sheet(c, lambda u, v: v3(math.cos(u * math.tau) * math.sin(v * math.pi), math.cos(v * math.pi), math.sin(u * math.tau) * math.sin(v * math.pi)) * (0.0125 + 0.004 * fnoise(v3(math.cos(u * math.tau), v * 3, math.sin(u * math.tau)) * 1.7, 1.0, 2)), 14, 9, lambda u, v: v3(1, 1, 1))
    out(emit, 'morsel', solid=c)


def feather(b, white, black):
    """The gull's tail: twelve quills in a shallow fan."""
    for k in range(9):
        a = (k - 4) * 0.1
        d, s = v3(math.sin(a), 0.0, -math.cos(a)), v3(math.cos(a), 0, math.sin(a)) * 0.0125
        o = v3(math.sin(a) * 0.05, 0.003 - 0.0005 * abs(k - 4), -0.165)
        for up in (1, -1):
            row = [[b.add(o + d * 0.15 * q + s * wd * m + UP * 0.001 * up, UP * up, shade(white, sh), (-1, 0)) for m in (-1, 1)] for q, wd, sh in ((0, 0.8, 0.94), (0.8, 1.15, 0.98), (1.0, 0.5, 1.0))]
            for A, B in zip(row, row[1:]):
                f = (A[0], A[1], B[1], B[0])
                b.quad(*(f if up < 0 else f[::-1]))


def build_gear(emit):
    slack_post(emit)
    trampoline(emit)
    ring_stand(emit)
    kite_rack(emit)
    shell_table(emit)
    boat_rack(emit)
    float_rack(emit)
    beach_things(emit)
    painter(emit)
    reading(emit)
    besom(emit)
    castaway(emit)
    firewood(emit)
    gull(emit)
    gull_standing(emit)
