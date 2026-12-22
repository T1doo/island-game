"""Models of the climbing cliff on the north coast (placed by src/world/NorthFace.ts and src/game/cliff/)."""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rock, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import out
from shore_kit import ALU, BLACK, CREAM, STEEL, coil, disc, moved, pipe, plate, soft
from skit import DARK, IRON, PAINT_WHITE, ROPE, WARM, WHITE, lashing, lathe, post, rope, sheet, sphere, torus

ORANGE, NAVY, LIME, SKY, SUN, CORAL = hexc('#ef7d2e'), hexc('#24445f'), hexc('#7fb83c'), hexc('#4aa3d8'), hexc('#f4c33a'), hexc('#e2543f')
HOLDS = [hexc('#35b36a'), hexc('#2f86e0'), hexc('#f2683a')]


def carabiner(mb, c, s=0.05, col=ALU, M=None):
    pts = [v3(math.sin(a) * s * (0.55 + 0.12 * math.cos(a)), math.cos(a) * s, 0) for a in [math.tau * i / 14 for i in range(15)]]
    pts = [np.array(c) + (M @ p if M is not None else p) for p in pts]
    tube(mb, pts, [s * 0.12] * 15, 5, [col] * 15, [(0, 0)] * 15, cap=False)


def portaledge(emit):
    """A hanging tent: alloy frame with a taut bed, a fly over it that is open to the sea (+Z), pad, sleeping bag and pillow.
    The bed's top is 0.08 above the origin; the hanging point is 2.5 up against the rock at z = -0.75."""
    solid, canvas = MB(), MB()
    L, W, y = 1.15, 0.66, 0.05
    frame = [v3(-L, y, -W), v3(L, y, -W), v3(L, y, W), v3(-L, y, W)]
    pipe(solid, frame + [frame[0]], 0.022, ALU, 8, bend=0.07)
    pipe(solid, [v3(0, y - 0.01, -W), v3(0, y - 0.01, W)], 0.018, ALU, 8)
    for p in frame:
        sphere(solid, p, 0.034, BLACK, 8)
    bed = lambda u, v: v3(-L + 0.03 + (2 * L - 0.06) * u, y + 0.012 - 0.03 * 16 * u * (1 - u) * v * (1 - v) * 0.5, -W + 0.03 + (2 * W - 0.06) * v)
    sheet(solid, bed, 10, 6, NAVY)
    sheet(solid, lambda u, v: bed(u, v) - UP * 0.008, 10, 6, shade(NAVY, 0.7), flip=True)
    for s in (-1, 1):                                          # lacing along the edges
        for k in range(18):
            x = -L + 0.1 + k * (2 * L - 0.2) / 17
            cylinder(solid, v3(x - 0.02, y, s * W), v3(x + 0.03, y + 0.004, s * (W - 0.045)), 0.004, 0.004, 4, CREAM)
    hang = v3(0, 2.5, -0.78)
    for p in (*frame, v3(0, y, W)):
        a = [p + (hang - p) * t for t in (0, 0.9, 1)]
        tube(solid, a, [0.011] * 3, 5, [CORAL, CORAL, CORAL], [(0, 0)] * 3)
    carabiner(solid, hang + v3(0, 0.05, 0), 0.07, SUN)
    carabiner(solid, hang + v3(0.05, 0.13, 0), 0.06, ALU)
    torus(solid, hang + v3(0, -0.04, 0), 0.04, 0.009, ALU, 14, 5, M=rot_x(math.pi / 2))

    # the fly: from the hanging point down over the sides and the back, scalloped at the front like a hood
    def fly(u, v):
        a = (u - 0.5) * 2                                      # -1 left ... 1 right
        front = 0.5 + 0.18 * (1 - a * a)
        sag = 0.06 * math.sin(math.pi * v) * math.cos(a * 3)
        x = a * (L + 0.08) * (v ** 0.72)
        z = hang[2] + (front - hang[2]) * (v ** 0.8) * (1 - 0.0 * abs(a))
        yy = hang[1] - 0.03 - (1.02 + 0.5 * a * a) * (v ** 1.35) - sag
        return v3(x, yy, z)
    stripe = lambda u, v: SUN if abs(u - 0.5) < 0.035 else (shade(ORANGE, 0.84) if v > 0.93 else mix(ORANGE, shade(ORANGE, 0.86), abs(u - 0.5) * 2))
    sheet(canvas, fly, 24, 12, stripe, wind=lambda u, v: (0.05 * v, u * 6))
    for s in (-1, 1):                                          # side walls down to the bed
        e = [fly(0 if s < 0 else 1, v / 10) for v in range(11)]

        def wall(u, v, s=s, e=e):
            i = min(9, int(u * 10))
            t = e[i] + (e[i + 1] - e[i]) * (u * 10 - i)
            b = v3(s * (L + 0.02), y + 0.02, -W + (2 * W * 0.72) * u)
            return t + (b - t) * v
        sheet(canvas, wall, 10, 8, lambda u, v: shade(ORANGE, 0.8 - 0.1 * v), wind=lambda u, v: (0.02 * math.sin(math.pi * v), u * 5), flip=s > 0)
    edge = [fly(i / 24, 1) for i in range(25)]
    tube(solid, edge, [0.012] * 25, 5, [NAVY] * 25, [(0.05, i / 4) for i in range(25)], cap=False)
    # what is inside
    soft(solid, v3(0.02, y + 0.055, -0.03), (1.0, 0.038, 0.42), SKY, e=(0.3, 0.6), seg=(24, 8))
    for k in range(6):
        cylinder(solid, v3(-0.86 + k * 0.34, y + 0.088, -0.42), v3(-0.86 + k * 0.34, y + 0.088, 0.36), 0.006, 0.006, 4, shade(SKY, 0.75))
    soft(solid, v3(-0.76, y + 0.15, -0.04), (0.17, 0.07, 0.26), CREAM, e=(0.5, 0.75), seg=(18, 8), seam=shade(CREAM, 0.8))
    soft(solid, v3(0.72, y + 0.14, -0.05), (0.28, 0.075, 0.36), LIME, e=(0.6, 0.7), seg=(18, 8), bulge=lambda p: 1 + 0.05 * math.sin(p[2] * 9 + p[0] * 4))
    lathe(solid, [(0.035, y + 0.1), (0.04, y + 0.12), (0.04, y + 0.27), (0.02, y + 0.3), (0.02, y + 0.33)], 10, SKY, at=(0.98, 0, 0.42), cap=True, cols=[STEEL, STEEL, STEEL, BLACK, BLACK])
    # a bag of gear hung below, and a pair of shoes clipped to the frame
    rope(solid, v3(0.6, y, W), v3(0.6, -0.36, W), r=0.007, segs=2)
    soft(solid, v3(0.6, -0.62, W), (0.15, 0.27, 0.13), CORAL, e=(0.9, 0.5), seg=(14, 10))
    torus(solid, v3(0.6, -0.4, W), 0.075, 0.014, BLACK, 12, 5)
    out(emit, 'portaledge', solid=solid, canvas=canvas)


def helmet(mb, c, col, yaw=0.0, tilt=0.0):
    M = rot_y(yaw) @ rot_x(tilt)
    soft(mb, c, (0.12, 0.13, 0.15), lambda p, n: col if p[1] > -0.02 else shade(col, 0.55), e=(0.9, 0.95), seg=(16, 8), M=M, bulge=lambda p: 1.0 if p[1] > -0.12 else 0.72)
    for s in (-1, 0, 1):
        soft(mb, np.array(c) + M @ v3(s * 0.05, 0.122 - 0.012 * abs(s), 0.01), (0.013, 0.012, 0.075), shade(col, 0.45), e=(0.8, 0.8), seg=(8, 4), M=M)
    soft(mb, np.array(c) + M @ v3(0, -0.015, 0.14), (0.085, 0.012, 0.035), shade(col, 0.8), e=(0.8, 0.8), seg=(10, 4), M=M)


def harness(mb, c, col):
    """Harness hanging from a hook at c."""
    c = np.array(c, dtype=float)
    belt = [c + v3(math.sin(a) * 0.16, -0.12 + 0.05 * math.cos(a * 2), math.cos(a) * 0.07 + 0.05) for a in [math.tau * i / 16 for i in range(17)]]
    tube(mb, belt, [0.03] * 17, 6, [col] * 17, [(0, 0)] * 17, cap=False, squash=[(0.4, 1.2)] * 17)
    for s in (-1, 1):
        leg = [c + v3(s * 0.1 + math.sin(a) * 0.085, -0.42 + 0.05 * math.cos(a), math.cos(a) * 0.06 + 0.05) for a in [math.tau * i / 12 for i in range(13)]]
        tube(mb, leg, [0.026] * 13, 6, [shade(col, 0.85)] * 13, [(0, 0)] * 13, cap=False, squash=[(0.4, 1.2)] * 13)
        pipe(mb, [c + v3(s * 0.05, -0.17, 0.11), c + v3(s * 0.09, -0.38, 0.11)], 0.008, BLACK, 5)
    pipe(mb, [c, c + v3(0, -0.07, 0.03)], 0.008, BLACK, 5)
    for k in range(3):
        carabiner(mb, c + v3(-0.13 + k * 0.03, -0.24, 0.12), 0.045, [ALU, SUN, CORAL][k])


def shoes(mb, c, col, yaw=0.0):
    for s in (-1, 1):
        M = rot_y(yaw + s * 0.08)
        q = np.array(c) + M @ v3(s * 0.055, 0.045, 0)
        soft(mb, q, (0.042, 0.045, 0.125), lambda p, n: BLACK if p[1] < -0.02 else col, e=(0.8, 0.7), seg=(12, 8), M=M, bulge=lambda p: 1.0 if p[2] < 0.1 else 0.9)
        torus(mb, q + M @ v3(0, 0.035, -0.06), 0.034, 0.01, shade(col, 0.6), 10, 5, M=M)


def chalkbag(mb, c, col):
    lathe(mb, [(0.0, -0.17), (0.055, -0.165), (0.07, -0.1), (0.066, 0), (0.074, 0.008), (0.06, 0.012), (0.05, -0.03)], 12, col, at=tuple(c), cols=[col, col, col, col, PAINT_WHITE, PAINT_WHITE, PAINT_WHITE])


def climb_shelter(emit):
    """The gear shelter, 4.9 x 3 m and open to +Z: crooked posts, a thatched lean-to roof, a bench, the hanging gear."""
    solid, planks, thatch, canvas = MB(), MB(), MB(), MB()
    X, Z = 2.3, 1.35
    hz = {1: 2.75, -1: 2.2}                                     # height of the eaves: front, back
    for sx in (-1, 1):
        for sz in (-1, 1):
            pts = [v3(sx * X, -0.5, sz * Z), v3(sx * (X + 0.02), 1.1, sz * (Z - 0.03)), v3(sx * X, hz[sz] + 0.05, sz * Z)]
            tube(planks, pts, [0.095, 0.085, 0.08], 9, [DARK, WARM, WARM], [(0, 0)] * 3)
            lashing(solid, v3(sx * X, hz[sz] - 0.08, sz * Z), 0.092)
        cylinder(planks, v3(sx * X, hz[-1] - 0.02, -Z - 0.45), v3(sx * X, hz[1] + 0.12, Z + 0.55), 0.065, 0.06, 8, WARM)
        cylinder(planks, v3(sx * X, 1.55, Z), v3(sx * X, hz[1] - 0.12, Z - 0.85), 0.035, 0.035, 6, DARK)
    for sz in (-1, 1):
        cylinder(planks, v3(-X - 0.35, hz[sz] - 0.06, sz * Z), v3(X + 0.35, hz[sz] - 0.06, sz * Z), 0.07, 0.065, 9, WARM)
    slope = lambda z: hz[-1] + (hz[1] - hz[-1]) * (z + Z) / (2 * Z) + 0.14
    for k in range(7):
        z = -Z - 0.4 + k * (2 * Z + 0.9) / 6
        cylinder(planks, v3(-X - 0.42, slope(z), z), v3(X + 0.42, slope(z), z), 0.032, 0.03, 6, DARK)
    # thatch in five shaggy courses
    rng = random.Random(4)
    for k in range(5):
        z0, z1 = Z + 0.68 - k * 0.76, Z + 0.68 - (k + 1.45) * 0.76
        z1 = max(z1, -Z - 0.62)
        yy = lambda z, k=k: slope(z) + 0.07 + 0.035 * (1 if k % 2 else 0)

        def top(u, v, z0=z0, z1=z1, yy=yy):
            z = z0 + (z1 - z0) * v
            return v3(-X - 0.55 + (2 * X + 1.1) * u, yy(z) + 0.09 * math.sin(min(1, v * 1.4) * math.pi) + 0.012 * math.sin(u * 63 + k), z + 0.05 * math.sin(u * 47 + k * 2) * (1 - v))
        sheet(thatch, top, 28, 5, lambda u, v: shade(WHITE, 0.82 + 0.18 * v))
        for i in range(74):                                     # the ragged lower edge
            x = -X - 0.54 + (2 * X + 1.08) * (i + rng.random() * 0.6) / 74
            q = top((x + X + 0.55) / (2 * X + 1.1), 0.02)
            l = 0.16 + rng.random() * 0.12
            tuft = ((q + v3(-0.045, 0.015, 0), 0.9), (q + v3(0.045, 0.015, 0), 0.9), (q + v3((rng.random() - 0.5) * 0.05, -l * 0.75, l * 0.45), 0.6))
            for s in (1, -1):
                a, b, c = (thatch.add(p, v3(0, 0.6, 0.8 * s), shade(WHITE, t)) for p, t in tuft)
                thatch.tri(a, c, b) if s > 0 else thatch.tri(a, b, c)
    # underside, so that one does not see the sky through it
    sheet(thatch, lambda u, v: v3(-X - 0.5 + (2 * X + 1.0) * u, slope(-Z - 0.55 + (2 * Z + 1.15) * v) + 0.045, -Z - 0.55 + (2 * Z + 1.15) * v), 8, 4, shade(WHITE, 0.5), flip=False)
    # back wall of upright boards to hang things on
    for i in range(20):
        x = -X + 0.13 + i * (2 * X - 0.26) / 19
        h = 1.98 - 0.03 * (i * 7 % 3)
        box(planks, v3(x, 0.12 + h / 2, -Z + 0.02), (0.112, h / 2, 0.016), WARM if i % 3 else shade(WARM, 0.86))
    for yb in (0.45, 1.05, 1.75):
        box(planks, v3(0, yb, -Z + 0.055), (X, 0.05, 0.022), DARK)
    # the peg rail
    for i in range(9):
        x = -2.0 + i * 0.5
        cylinder(planks, v3(x, 1.76, -Z + 0.07), v3(x, 1.8, -Z + 0.19), 0.016, 0.013, 6, WHITE)
    for x, col in ((-2.0, CORAL), (-1.5, SKY), (-1.0, SUN), (-0.5, PAINT_WHITE)):
        helmet(solid, v3(x, 1.7, -Z + 0.2), col, yaw=0.2 * x, tilt=0.35)
    for x, col in ((0.0, NAVY), (0.5, CORAL), (1.0, hexc('#5b8f4a'))):
        harness(solid, v3(x, 1.8, -Z + 0.17), col)
    coil(solid, v3(1.5, 1.5, -Z + 0.18), 0.2, 0.014, 7, ORANGE, M=rot_x(math.pi / 2) @ rot_y(0.3), stripe=NAVY, thick=0.028)
    coil(solid, v3(2.0, 1.5, -Z + 0.18), 0.2, 0.014, 7, SKY, M=rot_x(math.pi / 2), stripe=SUN, thick=0.028)
    # bench: local x -0.6 ... 1.6
    for z in (-0.72, -0.55, -0.38):
        box(planks, v3(0.5, 0.435, z), (1.15, 0.022, 0.078), WHITE)
    for x in (-0.5, 0.5, 1.5):
        for z in (-0.72, -0.38):
            box(planks, v3(x, 0.15, z), (0.045, 0.27, 0.04), DARK)
        box(planks, v3(x, 0.385, -0.55), (0.04, 0.03, 0.24), DARK)
    shoes(solid, v3(-0.35, 0.455, -0.56), SUN, 0.15)
    chalkbag(solid, v3(1.5, 0.63, -0.58), CORAL)
    lathe(solid, [(0.05, 0.457), (0.052, 0.47), (0.052, 0.6), (0.045, 0.62), (0.02, 0.63), (0.02, 0.655)], 10, SKY, at=(1.3, 0, -0.68), cap=True, cols=[SKY] * 4 + [BLACK] * 2)
    shoes(solid, v3(0.0, 0.01, -0.5), CORAL, 0.3)
    shoes(solid, v3(0.9, 0.01, -0.52), SKY, -0.2)
    # shelves at the other end with shoes, quickdraws and the first-aid box
    for y in (0.35, 0.8, 1.25):
        box(planks, v3(-1.6, y, -1.12), (0.55, 0.018, 0.19), WHITE)
    for x in (-2.12, -1.08):
        box(planks, v3(x, 0.68, -1.12), (0.022, 0.68, 0.19), WARM)
    for k, (x, y, col) in enumerate(((-1.95, 0.37, SKY), (-1.65, 0.37, CORAL), (-1.35, 0.37, LIME), (-1.95, 0.82, SUN), (-1.62, 0.82, NAVY))):
        shoes(solid, v3(x, y, -1.12), col, (k % 3 - 1) * 0.12)
    box(solid, v3(-1.25, 0.9, -1.12), (0.12, 0.08, 0.09), PAINT_WHITE)
    box(solid, v3(-1.25, 0.9, -1.026), (0.016, 0.05, 0.004), CORAL); box(solid, v3(-1.25, 0.9, -1.026), (0.05, 0.016, 0.004), CORAL)
    for k in range(6):
        x = -2.0 + k * 0.16
        carabiner(solid, v3(x, 1.19, -0.92), 0.036, [ALU, CORAL, SUN][k % 3])
        box(solid, v3(x, 1.1, -0.92), (0.009, 0.05, 0.003), [SKY, CORAL, LIME][k % 3])
        carabiner(solid, v3(x, 1.01, -0.92), 0.036, ALU)
    for k in range(3):
        coil(solid, v3(-1.95 + k * 0.36, 1.33, -1.12), 0.12, 0.013, 5, [LIME, CORAL, NAVY][k], stripe=PAINT_WHITE, thick=0.03)
    box(planks, v3(0, 0.015, 0), (X + 0.1, 0.02, Z + 0.05), shade(WARM, 0.9))
    for k in range(12):
        box(planks, v3(-X + 0.12 + k * (2 * X - 0.24) / 11, 0.04, 0.0), (0.19, 0.016, Z), shade(WARM, 0.9 + 0.1 * (k % 2)))
    out(emit, 'climbShelter', solid=solid, tri_planks=planks, tri_thatch=thatch)


def rope_coils(emit):
    solid, planks = MB(), MB()
    for sx in (-1, 1):
        cylinder(planks, v3(sx * 0.62, -0.3, 0), v3(sx * 0.6, 1.25, 0), 0.05, 0.042, 8, WARM)
        for s in (-1, 1):
            cylinder(planks, v3(sx * 0.61, 0.7, 0), v3(sx * 0.62, 0.0, s * 0.32), 0.03, 0.03, 6, DARK)
    cylinder(planks, v3(-0.74, 1.16, 0), v3(0.74, 1.16, 0), 0.04, 0.038, 8, WHITE)
    for sx in (-1, 1):
        lashing(solid, v3(sx * 0.6, 1.16, 0), 0.055)
    for k, (col, st) in enumerate(((ORANGE, NAVY), (SKY, SUN), (hexc('#d8d2c2'), CORAL), (LIME, NAVY))):
        x = -0.42 + k * 0.28
        coil(solid, v3(x, 0.86, 0), 0.27, 0.014, 8, col, M=rot_z(math.pi / 2) @ rot_x(0.2 * (k % 2)), stripe=st, thick=0.03)
        for j in range(5):
            torus(solid, v3(x, 1.06 - j * 0.02, 0), 0.05, 0.013, shade(col, 0.9), 8, 4)
    coil(solid, v3(0.1, 0.06, 0.36), 0.24, 0.02, 6, ROPE, thick=0.045)
    out(emit, 'ropeCoils', solid=solid, tri_planks=planks)


def climb_board(emit):
    """The board at the foot of the wall: a painted map of the cliff with its three lines and the rules of the beach."""
    solid, planks = MB(), MB()
    for sx in (-1, 1):
        cylinder(planks, v3(sx * 1.12, -0.5, 0), v3(sx * 1.1, 2.35, 0), 0.075, 0.062, 9, WARM)
        lashing(solid, v3(sx * 1.1, 2.12, 0), 0.075)
        lashing(solid, v3(sx * 1.11, 0.86, 0), 0.08)
    for i in range(6):
        box(planks, v3(0, 0.92 + i * 0.225, 0.05), (1.16, 0.106, 0.02), WARM if i % 2 else shade(WARM, 0.88))
    for s, w in ((-1, 0.62), (1, 0.62)):                        # a little shingled roof
        for k in range(4):
            box(planks, v3(0, 2.52 - k * 0.075 + 0.04, s * (0.05 + k * 0.105)), (1.4, 0.012, 0.075), shade(WHITE, 0.95 - 0.08 * k), M=rot_x(s * 0.58))
    # the picture: sky, sea, sand and the wall, each a plate a hair in front of the other
    Z = 0.078
    def flat(pts, z, col):
        p = MB(); plate(p, pts, 0.008, col); moved(solid, p, v3(0, 0, Z + z))
    flat([(-1.0, 0.92), (1.0, 0.92), (1.0, 1.98), (-1.0, 1.98)], 0, hexc('#9ecfe0'))
    flat([(-1.0, 0.92), (1.0, 0.92), (1.0, 1.12), (-1.0, 1.12)], 0.004, hexc('#2c8fb0'))
    crest = [(-1.0, 1.55), (-0.82, 1.66), (-0.6, 1.72), (-0.3, 1.74), (0.05, 1.76), (0.28, 1.72), (0.5, 1.88), (0.75, 1.93), (1.0, 1.86)]
    for a, b in zip(crest, crest[1:]):
        flat([(a[0], 1.1), (b[0], 1.1), b, a], 0.008, hexc('#7d6850') if int((a[0] + 1) * 5) % 2 else hexc('#87715a'))
        flat([(a[0], a[1] - 0.03), (b[0], b[1] - 0.03), (b[0], b[1] + 0.035), (a[0], a[1] + 0.035)], 0.011, hexc('#5f9440'))
    flat([(-1.0, 1.05), (1.0, 1.02), (1.0, 1.1), (0.3, 1.13), (-0.4, 1.1), (-1.0, 1.13)], 0.013, hexc('#e8d3a0'))
    for x, top, col in ((0.24, 1.33, HOLDS[0]), (0.46, 1.52, HOLDS[1]), (0.62, 1.88, HOLDS[2])):
        n = int((top - 1.12) / 0.045)
        for k in range(n + 1):
            y = 1.13 + (top - 1.13) * k / n
            sphere(solid, v3(x + 0.02 * math.sin(k * 1.4), y, Z + 0.018), 0.013, col, 8)
        disc(solid, v3(x, top + 0.035, Z + 0.024), 0.03, col, 12, n=v3(0, 0, 1), ring=(0.7, PAINT_WHITE))
    for (x0, y0, x1, y1) in ((0.05, 1.12, 0.05, 1.42), (0.12, 1.12, 0.12, 1.42), (0.05, 1.42, -0.4, 1.5), (-0.4, 1.6, 0.0, 1.66), (0.0, 1.66, -0.12, 1.72)):
        cylinder(solid, v3(x0, y0, Z + 0.016), v3(x1, y1, Z + 0.016), 0.006, 0.006, 5, hexc('#f1c987'))
    for k in range(5):
        cylinder(solid, v3(0.05, 1.17 + k * 0.06, Z + 0.016), v3(0.12, 1.17 + k * 0.06, Z + 0.016), 0.005, 0.005, 4, hexc('#f1c987'))
    for sx, sy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        box(planks, v3(sx * 1.02, 1.45 + sy * 0.55, Z + 0.01), (0.03 if sx else 1.05, 0.03 if sy else 0.58, 0.022), DARK)
    # real holds screwed to the lower rail as samples
    for x, col in ((-0.7, HOLDS[0]), (0.0, HOLDS[1]), (0.7, HOLDS[2])):
        soft(solid, v3(x, 0.72, 0.08), (0.08, 0.05, 0.05), col, e=(0.9, 0.8), seg=(12, 8), bulge=lambda p: 1 - 0.25 * max(0, p[1]) * max(0, p[2]))
    box(planks, v3(0, 0.72, 0.03), (1.1, 0.075, 0.02), DARK)
    out(emit, 'climbBoard', solid=solid, tri_planks=planks)


def winch_drum(emit):
    """Hand winch for the bucket on the scaffold: an oak drum with rope on two trestles, a crank on each side."""
    solid, planks = MB(), MB()
    for sx in (-1, 1):
        for s in (-1, 1):
            box(planks, v3(sx * 0.52, 0.44, s * 0.23), (0.045, 0.56, 0.045), WARM, M=rot_x(-s * 0.42))
        box(planks, v3(sx * 0.52, 0.16, 0), (0.035, 0.035, 0.42), DARK)
        cylinder(solid, v3(sx * 0.45, 0.86, 0), v3(sx * 0.62, 0.86, 0), 0.07, 0.07, 12, IRON)
        disc(solid, v3(sx * 0.62, 0.86, 0), 0.07, IRON, 12, n=v3(sx, 0, 0))
        lathe(planks, [(0.0, -0.025), (0.26, -0.025), (0.26, 0.025), (0.0, 0.025)], 20, WHITE, at=(sx * 0.37, 0.86, 0), M=rot_z(math.pi / 2))
        a = 0.6 if sx > 0 else 0.6 + math.pi
        d = v3(0, math.sin(a), math.cos(a)) * 0.34
        pipe(solid, [v3(sx * 0.62, 0.86, 0), v3(sx * 0.68, 0.86, 0), v3(sx * 0.68, 0.86, 0) + d, v3(sx * 0.7, 0.86, 0) + d], 0.016, IRON, 7, bend=0.03)
        cylinder(planks, v3(sx * 0.7, 0.86, 0) + d, v3(sx * 0.9, 0.86, 0) + d, 0.024, 0.02, 8, WHITE)
    cylinder(planks, v3(-0.36, 0.86, 0), v3(0.36, 0.86, 0), 0.13, 0.13, 14, WARM)
    pts = [v3(-0.31 + 0.62 * (i / 200 if i <= 200 else 1), 0.86 + math.sin(i * math.tau / 14) * 0.15, math.cos(i * math.tau / 14) * 0.15) for i in range(201)]
    tube(solid, pts, [0.021] * 201, 5, [ROPE if i % 2 else shade(ROPE, 0.86) for i in range(201)], [(0, 0)] * 201)
    for sx in (-1, 1):
        box(planks, v3(sx * 0.0, 0.1, sx * 0.36), (0.55, 0.035, 0.04), DARK)
    coil(solid, v3(0.05, 0.05, 0.75), 0.22, 0.02, 5, ROPE, thick=0.04)
    out(emit, 'winchDrum', solid=solid, tri_planks=planks)


def boulders(emit):
    """Two boulders to climb on with bolted holds: (a) wide and low, (b) a leaning tooth."""
    for name, seed, size, cols in (('boulderA', 11, (1.9, 1.75, 1.5), HOLDS[:2]), ('boulderB', 23, (1.45, 2.1, 1.5), HOLDS[1:])):
        rng = random.Random(seed)
        r = rock(rng, size, subdiv=4, planes=9, amp=0.2, base_col=(0.6, 0.52, 0.43), sink=0.32)
        ymin = min(v[1] for v in r.v)
        body, solid = MB(), MB()
        body.merge(r, t=v3(0, -ymin - 0.1, 0))
        V = np.array(body.v)
        F = [f for f in body.f]
        cen = np.array([V[list(f)].mean(axis=0) for f in F])
        nor = np.array([norm(np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]])) for f in F])
        for c, ang in zip(cols, (0.35, 2.4)):
            for k in range(9):                                  # holds from knee height to the top, a hand apart
                y = 0.35 + k * 0.27
                a = ang + 0.32 * math.sin(k * 2.1 + ang)
                d = v3(math.sin(a), 0, math.cos(a))
                best, bi = -9.0, -1
                for i in range(len(F)):
                    if abs(cen[i][1] - y) < 0.12:
                        q = float(np.dot(norm(v3(cen[i][0], 0, cen[i][2])), d))
                        if q > best:
                            best, bi = q, i
                if bi < 0:
                    continue
                p, n = cen[bi], nor[bi]
                if n[1] > 0.8:
                    continue
                hold(solid, ['jug', 'sloper', 'pinch', 'crimp'][k % 4], c, p, n, rng.random() * 0.6 - 0.3, 0.9)
        out(emit, name, rock=body, solid=solid)


def basis(n, turn=0.0):
    """Matrix that takes +Z to n and keeps +Y up, then turns about n."""
    n = norm(n)
    x = norm(np.cross(UP, n)) if abs(n[1]) < 0.97 else v3(1, 0, 0)
    y = np.cross(n, x)
    c, s = math.cos(turn), math.sin(turn)
    return np.stack([x * c + y * s, y * c - x * s, n], axis=1)


def hold(mb, kind, col, p, n, turn=0.0, s=1.0, bolt=True):
    """A climbing hold on the rock at p, facing n."""
    M = basis(n, turn)
    P = lambda x, y, z: np.array(p) + M @ v3(x * s, y * s, z * s)
    if kind == 'jug':                                           # a deep bucket: a lip that curls up
        soft(mb, P(0, -0.02, 0.03), (0.115 * s, 0.06 * s, 0.07 * s), col, e=(0.85, 0.75), seg=(18, 10), M=M)
        lip = [P(0.1 * math.sin(a), 0.028 + 0.018 * math.cos(a), 0.035 + 0.06 * math.cos(a)) for a in [-1.5 + 3.0 * i / 12 for i in range(13)]]
        tube(mb, lip, [0.024 * s * (0.6 + 0.4 * math.sin(math.pi * i / 12)) for i in range(13)], 8, [shade(col, 1.12)] * 13, [(0, 0)] * 13)
    elif kind == 'sloper':
        soft(mb, P(0, 0, 0.0), (0.13 * s, 0.11 * s, 0.085 * s), col, e=(1, 1), seg=(18, 10), M=M, bulge=lambda q: 1 - 0.12 * max(0, q[1]))
    elif kind == 'pinch':
        soft(mb, P(0, 0, 0.03), (0.05 * s, 0.125 * s, 0.075 * s), col, e=(0.9, 0.7), seg=(16, 12), M=M, bulge=lambda q: 1 - 0.3 * math.exp(-q[1] * q[1] * 9) * abs(q[0]))
    elif kind == 'crimp':
        soft(mb, P(0, 0, 0.01), (0.11 * s, 0.03 * s, 0.045 * s), col, e=(0.6, 0.45), seg=(16, 8), M=M)
    else:                                                       # volume: a three-sided pyramid of plywood
        c = [P(0.2 * math.cos(a), 0.2 * math.sin(a), 0) for a in (math.pi / 2, math.pi / 2 + 2.1, math.pi / 2 - 2.1)]
        tip = P(0.02, 0.03, 0.15)
        for i in range(3):
            a, b = c[i], c[(i + 1) % 3]
            nn = norm(np.cross(b - a, tip - a))
            ids = [mb.add(q, nn, shade(col, 0.9 + 0.1 * i), (-1, 0)) for q in (a, b, tip)]
            mb.tri(*ids)
    if bolt and kind != 'volume':
        z = {'jug': 0.075, 'sloper': 0.082, 'pinch': 0.095, 'crimp': 0.05}[kind]
        cylinder(mb, P(0, -0.012, z - 0.03), P(0, -0.012, z + 0.006), 0.014 * s, 0.014 * s, 8, BLACK)


def hold_set(emit):
    """The holds of the three lines: white, tinted where they are placed. They face +Z and sit on the plane z = 0."""
    for kind in ('jug', 'sloper', 'pinch', 'crimp', 'volume'):
        mb, screw = MB(), MB()
        hold(mb, kind, PAINT_WHITE, v3(0, 0, 0), v3(0, 0, 1), 0, 1.25, bolt=False)
        z = {'jug': 0.1, 'sloper': 0.106, 'pinch': 0.13, 'crimp': 0.066, 'volume': 0.1}[kind]
        lathe(screw, [(0.0, -0.02), (0.017, -0.02), (0.017, 0.004), (0.011, 0.005), (0.009, -0.004), (0.0, -0.004)], 10, STEEL, at=(0, -0.012, z), M=rot_x(math.pi / 2), cols=[STEEL, STEEL, STEEL, BLACK, BLACK, BLACK])
        out(emit, 'hold' + kind.capitalize(), paint=mb, solid=screw)
    # bolt hanger with a quickdraw clipped to it
    solid = MB()
    plate(solid, [(-0.025, -0.045), (0.025, -0.045), (0.022, 0.03), (0.0, 0.045), (-0.022, 0.03)], 0.006, STEEL)
    moved(solid, solid_from(lambda m: cylinder(m, v3(0, 0.012, 0), v3(0, 0.012, 0.02), 0.012, 0.012, 6, ALU)), v3(0, 0, 0))
    carabiner(solid, v3(0, -0.075, 0.018), 0.04, ALU, M=rot_y(math.pi / 2))
    box(solid, v3(0, -0.16, 0.02), (0.009, 0.055, 0.004), CORAL)
    carabiner(solid, v3(0, -0.245, 0.022), 0.04, SUN)
    out(emit, 'quickdraw', solid=solid)


def solid_from(fn):
    m = MB(); fn(m); return m


def rope_line(emit):
    """One metre of climbing rope along +Z, stretched to length where it is used."""
    paint = MB()
    cylinder(paint, v3(0, 0, 0), v3(0, 0, 1), 0.011, 0.011, 6, PAINT_WHITE, cap=False)
    out(emit, 'ropeLine', paint=paint)


def crash_pad(emit):
    """Folding bouldering mat, 1.5 x 1.1 m: two tinted halves with a dark base, carrying straps and a small rug on top."""
    paint, solid = MB(), MB()
    for s in (-1, 1):
        soft(paint, v3(s * 0.385, 0.12, 0), (0.375, 0.1, 0.55), PAINT_WHITE, e=(0.16, 0.34), seg=(28, 10), seam=shade(PAINT_WHITE, 0.55))
        soft(solid, v3(s * 0.385, 0.045, 0), (0.37, 0.05, 0.545), BLACK, e=(0.16, 0.4), seg=(24, 6))
        for z in (-0.3, 0.3):
            pipe(solid, [v3(s * 0.77, 0.09, z - 0.07), v3(s * 0.82, 0.1, z - 0.05), v3(s * 0.82, 0.1, z + 0.05), v3(s * 0.77, 0.09, z + 0.07)], 0.012, BLACK, 5, bend=0.03)
    pts = [(-0.2, -0.16), (0.2, -0.16), (0.2, 0.16), (-0.2, 0.16)]
    p = MB(); plate(p, pts, 0.012, hexc('#3a3f46'), side=PAINT_WHITE); moved(solid, p, v3(0.38, 0.222, 0.2), M=rot_y(0.2) @ rot_x(-math.pi / 2))
    shoes(solid, v3(-0.45, 0.215, 0.25), CORAL, 0.6)
    out(emit, 'crashPad', paint=paint, solid=solid)


def storm_lantern(emit):
    """Brass storm lantern; the origin is where its handle hangs."""
    solid, glow = MB(), MB()
    BR, Y = hexc('#b98a3c'), -0.44
    pipe(solid, [v3(-0.085, Y + 0.24, 0), v3(-0.09, Y + 0.36, 0), v3(0, Y + 0.44, 0), v3(0.09, Y + 0.36, 0), v3(0.085, Y + 0.24, 0)], 0.006, IRON, 6, bend=0.05)
    torus(solid, v3(0, -0.002, 0), 0.014, 0.005, IRON, 10, 5, M=rot_x(math.pi / 2))
    lathe(solid, [(0.0, 0), (0.085, 0.0), (0.09, 0.012), (0.09, 0.05), (0.06, 0.07), (0.05, 0.085)], 14, BR, at=(0, Y, 0))
    lathe(solid, [(0.062, 0.25), (0.066, 0.262), (0.04, 0.29), (0.045, 0.31), (0.028, 0.34), (0.0, 0.345)], 14, BR, at=(0, Y, 0))
    lathe(glow, [(0.045, 0.085), (0.066, 0.12), (0.066, 0.2), (0.05, 0.25)], 12, hexc('#ffd58a'), at=(0, Y, 0))
    for k in range(4):
        a = math.tau * k / 4 + 0.6
        pipe(solid, [v3(math.cos(a) * 0.055, Y + 0.08, math.sin(a) * 0.055), v3(math.cos(a) * 0.078, Y + 0.12, math.sin(a) * 0.078), v3(math.cos(a) * 0.078, Y + 0.2, math.sin(a) * 0.078), v3(math.cos(a) * 0.058, Y + 0.256, math.sin(a) * 0.058)], 0.0035, IRON, 4)
    for y in (0.13, 0.195):
        torus(solid, v3(0, Y + y, 0), 0.079, 0.0035, IRON, 16, 4)
    out(emit, 'stormLantern', solid=solid, glow=glow)


def bucket(emit):
    """Stave bucket on its rope; the origin is where the rope is tied, the bucket hangs below."""
    solid, planks = MB(), MB()
    y = -0.62
    n = 14
    for i in range(n):
        a = math.tau * (i + 0.5) / n
        M = rot_y(-a) @ rot_z(-0.13)
        box(planks, v3(math.cos(a) * 0.165, y + 0.15, math.sin(a) * 0.165), (0.011, 0.155, 0.036), WARM if i % 3 else WHITE, M=M)
    disc(planks, v3(0, y + 0.03, 0), 0.15, DARK, 14)
    for yy, r in ((0.06, 0.163), (0.24, 0.187)):
        torus(solid, v3(0, y + yy, 0), r, 0.009, IRON, 20, 5)
    pipe(solid, [v3(-0.19, y + 0.29, 0), v3(-0.15, y + 0.46, 0), v3(0, y + 0.54, 0), v3(0.15, y + 0.46, 0), v3(0.19, y + 0.29, 0)], 0.009, IRON, 6, bend=0.08)
    rope(solid, v3(0, y + 0.54, 0), v3(0, 0.05, 0), r=0.013, segs=2)
    for k in range(3):
        torus(solid, v3(0, y + 0.545 + k * 0.02, 0), 0.02, 0.012, ROPE, 8, 4)
    coil(solid, v3(0, y + 0.24, 0), 0.09, 0.016, 4, ORANGE, stripe=NAVY, thick=0.03)
    out(emit, 'climbBucket', solid=solid, tri_planks=planks)


def summit_bell(emit):
    """The bell a climber rings at the top: a bent iron arm on a post, a bronze bell, a knotted pull. Post at the origin."""
    solid, planks, paint = MB(), MB(), MB()
    cylinder(planks, v3(0, -0.6, 0), v3(0, 1.95, 0), 0.075, 0.06, 9, WARM)
    lashing(solid, v3(0, 1.72, 0), 0.072)
    pipe(solid, [v3(0, 1.8, 0), v3(-0.3, 1.86, 0), v3(-0.42, 1.8, 0)], 0.018, IRON, 7, bend=0.08)
    pipe(solid, [v3(0, 1.5, 0), v3(-0.27, 1.84, 0)], 0.012, IRON, 6)
    BZ = hexc('#c08a3a')
    lathe(solid, [(0.0, 1.6), (0.09, 1.52), (0.132, 1.475), (0.142, 1.485), (0.108, 1.53), (0.09, 1.6), (0.076, 1.68), (0.046, 1.715), (0.0, 1.72)], 20, BZ, at=(-0.42, 0, 0), cols=[shade(BZ, 0.4), shade(BZ, 0.45), shade(BZ, 1.15), shade(BZ, 1.25), BZ, BZ, BZ, BZ, BZ])
    torus(solid, v3(-0.42, 1.75, 0), 0.025, 0.008, IRON, 10, 5, M=rot_x(math.pi / 2))
    rope(solid, v3(-0.42, 1.52, 0), v3(-0.42, 1.08, 0), r=0.011, segs=2)
    sphere(solid, v3(-0.42, 1.47, 0), 0.028, IRON, 8); sphere(solid, v3(-0.42, 1.07, 0), 0.032, ROPE, 8)
    p = MB()
    for s in (1, -1):
        plate(p, [(0, 0), (0.42, 0.11), (0, 0.24)], 0.004, PAINT_WHITE)
    moved(paint, p, v3(0.05, 1.66, 0))
    out(emit, 'summitBell', solid=solid, tri_planks=planks, paint=paint)


def cliff_basket(emit):
    """The basket of the cliff lift, 1.5 x 1.5 m inside its rail: wicker walls, a plank floor, four ropes to a ring at 2.75.
    The floor is at the origin; it is open to +Z, where the landing is."""
    solid, planks = MB(), MB()
    R = 0.78
    for i in range(7):
        box(planks, v3(-R + 0.11 + i * (2 * R - 0.22) / 6, -0.03, 0), (0.108, 0.024, R), WARM if i % 2 else WHITE)
    for z in (-0.6, 0, 0.6):
        box(planks, v3(0, -0.085, z), (R, 0.035, 0.05), DARK)
    for sx in (-1, 1):
        for sz in (-1, 1):
            cylinder(planks, v3(sx * R, -0.12, sz * R), v3(sx * R, 1.12, sz * R), 0.036, 0.032, 8, WARM)
            sphere(solid, v3(sx * R, 1.14, sz * R), 0.045, IRON, 8)
    # woven sides: canes over and under the stakes
    WICK = [hexc('#b98a52'), hexc('#a87a46'), hexc('#c79c64')]
    def side(a, b):
        a, b = np.array(a, dtype=float), np.array(b, dtype=float)
        d = b - a
        l = float(np.linalg.norm(d)); d = d / l
        o = np.cross(d, UP)
        n = 12
        for i in range(1, n):
            p = a + d * l * i / n
            cylinder(solid, p, p + UP * 0.98, 0.011, 0.011, 5, WICK[1])
        for k in range(17):
            y = 0.05 + k * 0.053
            pts = [a + d * l * i / n + UP * y + o * (0.0 if i in (0, n) else 0.017 * (1 if (i + k) % 2 else -1)) for i in range(n + 1)]
            tube(solid, pts, [0.021] * (n + 1), 5, [WICK[(k + i // 4) % 3] for i in range(n + 1)], [(0, 0)] * (n + 1), cap=False)
        cylinder(planks, a + UP * 1.0, b + UP * 1.0, 0.035, 0.035, 8, WHITE)
    side((-R, 0, -R), (R, 0, -R)); side((R, 0, -R), (R, 0, R)); side((-R, 0, R), (-R, 0, -R))
    for sx in (-1, 1):
        side((sx * R, 0, R), (sx * 0.46, 0, R))
        cylinder(planks, v3(sx * 0.46, -0.05, R), v3(sx * 0.46, 1.08, R), 0.03, 0.028, 7, WARM)
        for sz in (-1, 1):
            pts = [v3(sx * R, 1.12, sz * R), v3(sx * R * 0.5, 1.98, sz * R * 0.5), v3(0, 2.75, 0)]
            tube(solid, pts, [0.017] * 3, 6, [ROPE] * 3, [(0, 0)] * 3)
    torus(solid, v3(0, 2.78, 0), 0.055, 0.014, IRON, 14, 6, M=rot_x(math.pi / 2))
    for s in (-1, 1):                                           # the two wheels it hangs from, matching the two cables
        cylinder(solid, v3(0, 2.84, 0), v3(s * 0.42, 2.9, 0), 0.02, 0.02, 7, IRON)
        cylinder(solid, v3(s * 0.42, 2.8, 0), v3(s * 0.42, 3.0, 0), 0.03, 0.03, 8, IRON)
    rope(solid, v3(-0.46, 0.85, R), v3(0.46, 0.85, R), sag=0.1, r=0.014)
    # a wheel to turn, a cushion on a box, and a lantern
    box(planks, v3(0, 0.22, -0.55), (0.45, 0.2, 0.17), WARM)
    soft(solid, v3(0, 0.46, -0.55), (0.44, 0.055, 0.18), CORAL, e=(0.25, 0.6), seg=(22, 8), seam=PAINT_WHITE)
    out(emit, 'cliffBasket', solid=solid, tri_planks=planks)


def build_cliff(emit):
    for f in (portaledge, climb_shelter, rope_coils, climb_board, winch_drum, boulders, hold_set, rope_line, crash_pad, storm_lantern, bucket, summit_bell, cliff_basket):
        f(emit)
