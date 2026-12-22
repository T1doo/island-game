"""Builds public/models/spa.glb: what people have put up beside the hot spring terraces. A few seconds.

Run:  python tools/blender/build_spa.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/spa.glb

spaHut     the open hut to undress in: 4.4 m wide, 3 m deep, open towards +Z, floor at 0.36 with two steps before it. A bench
           along the back wall (seat 0.42 above the floor), a rack with folded towels and baskets, clothes on pegs, a split
           curtain with the sign of a hot spring over the front, lanterns at its corners
eggStall   a low table under a little roof of its own: a basket for the raw eggs (they are placed by the game), salt, a sign board
eggNet     a scoop of cord on a long bamboo handle: origin in the middle of its bag, the handle towards +Z and up
egg        a hen's egg lying on its side; eggBlack one that has lain in the spring for too long; eggPeeled, eggBitten
bathTowel  a small towel, folded, to lay on one's head
netRest    a forked stick for the handle of the scoop: the fork is 0.72 above the origin and opens along X
springSpout a hollowed log on two trestles that fills a wooden tub: for a rinse before one gets in
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np  # noqa: E402
from kit import MB, UP, box, cylinder, export_glb, hexc, mix, norm, reset_scene, rot_x, rot_y, shade, tube, v3  # noqa: E402
from scenery_tower import beam  # noqa: E402
from shore_kit import soft  # noqa: E402
from skit import IRON, PAINT_WHITE, ROPE, WARM, lathe, sheet, torus  # noqa: E402
from wood_kit import OLD, PEELED, bolt, deck, pole, shingles  # noqa: E402

reset_scene()
OBJECTS = []
Z0 = (0.0, 0.0)
CEDAR, SMOKED = (1.0, 0.86, 0.7), (0.5, 0.42, 0.36)
INDIGO, PAPER = hexc('#22406b'), hexc('#ffd9a0')
TOWELS = [hexc(c) for c in ('#f3eee2', '#e9d5c0', '#9fc4c6', '#f3eee2', '#d98f7a', '#f0e6d0')]


def emit(name, kind, lod, mb, **kw):
    if mb.f:
        OBJECTS.append(mb.to_object(f'{name}__{kind}__lod{lod}', **kw))
        print(f'  {name} {kind} lod{lod}: {mb.tris()} tris')


def emblem(mb, at, right, s, wind, lift):
    """The sign of a hot spring: a bowl open at the top with three wisps of steam rising out of it. White, on both sides of the cloth."""
    at = np.array(at, float)
    out = np.cross(right, UP)
    for side in (1, -1):
        def strip(line, w):
            P = [at + right * (x * s) + UP * (y * s) + out * lift * side for x, y in line]
            ids = []
            for i, p in enumerate(P):
                d = norm(P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)])
                n = np.cross(d, out)
                k = w * s * (0.35 + 0.65 * math.sin(math.pi * (0.12 + 0.76 * i / (len(P) - 1))))
                wd = wind(float(p[1]))
                ids.append((mb.add(p - n * k, out * side, PAINT_WHITE, (-1, 0), wd), mb.add(p + n * k, out * side, PAINT_WHITE, (-1, 0), wd)))
            for (a, b), (c, d_) in zip(ids, ids[1:]):
                mb.quad(*((a, b, d_, c) if side > 0 else (a, c, d_, b)))
        strip([(0.5 * math.cos(t), -0.17 + 0.3 * math.sin(t)) for t in np.linspace(math.radians(140), math.radians(400), 22)], 0.055)
        for x, h in ((-0.2, 0.42), (0, 0.56), (0.2, 0.42)):
            strip([(x + 0.06 * math.sin(t * 6.0), -0.2 + (h + 0.22) * t) for t in np.linspace(0, 1, 12)], 0.05)


def towel_roll(cloth, c, r, half, col, axis='z'):
    """A rolled towel, its end showing the turns."""
    c = np.array(c, float)
    M = np.eye(3) if axis == 'z' else rot_y(math.pi / 2)
    n = 14
    for e in (-1, 1):
        for k, (r0, r1, f) in enumerate(((0.0, 0.3, 0.8), (0.3, 0.42, 0.62), (0.42, 0.7, 0.98), (0.7, 0.8, 0.68), (0.8, 1.0, 1.0))):
            ring = lambda q: [cloth.add(c + M @ v3(math.cos(a) * r * q, math.sin(a) * r * q, e * (half - 0.012 * q ** 6)), M @ v3(0, 0, e), shade(col, f), (-1, 0)) for a in np.linspace(0, math.tau, n, endpoint=False)]
            a, b = ring(max(r0, 1e-3)), ring(r1)
            for i in range(n):
                j = (i + 1) % n
                cloth.quad(*((a[i], b[i], b[j], a[j]) if e > 0 else (a[i], a[j], b[j], b[i])))
    rows = [[cloth.add(c + M @ v3(math.cos(a) * r * q, math.sin(a) * r * q, z), M @ v3(math.cos(a), math.sin(a), 0), shade(col, 0.82 + 0.18 * math.sin(a)), (-1, 0)) for a in np.linspace(0, math.tau, n, endpoint=False)] for z, q in ((-half + 0.012, 1), (-half * 0.6, 1.03), (0, 0.99), (half * 0.6, 1.03), (half - 0.012, 1))]
    for u, v in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            cloth.quad(u[i], u[j], v[j], v[i])


def folded(cloth, c, half, col, layers=3):
    for k in range(layers):
        h = half[1] / layers
        soft(cloth, np.array(c) + UP * (h * (2 * k + 1) - half[1]), (half[0] * (1 - 0.02 * k), h * 1.12, half[2] * (1 - 0.03 * k)), shade(col, 1.0 - 0.03 * (k % 2)), e=(0.25, 0.55), seg=(16, 6))


def weave(solid, c, r, h, col, rng, handle=False):
    """A basket of split bamboo: ribs, and strips woven round them."""
    c = np.array(c, float)
    n, rows = 20, max(3, int(h / 0.022))
    prof = lambda t: r * (0.78 + 0.24 * t ** 0.7)
    lathe(solid, [(0.001, 0.008), (prof(0) * 0.98, 0.008), (prof(0) - 0.006, 0.012), (prof(1) - 0.01, h)], 20, shade(col, 0.5), at=tuple(c))
    for k in range(rows):
        t = (k + 0.5) / rows
        pts = []
        for i in range(n * 2 + 1):
            a = math.tau * i / (n * 2)
            q = prof(t) + 0.0055 * (1 if ((i // 2) + k) % 2 else -0.6)
            pts.append(c + v3(math.cos(a) * q, t * h, math.sin(a) * q))
        tube(solid, pts, [h / rows * 0.52] * len(pts), 4, [shade(col, rng.uniform(0.82, 1.1))] * len(pts), [Z0] * len(pts), cap=False)
    torus(solid, c + UP * h, prof(1), 0.011, shade(col, 0.85), 24, 6)
    torus(solid, c + UP * 0.01, prof(0), 0.01, shade(col, 0.75), 20, 5)
    if handle:
        tube(solid, [c + v3(math.cos(t) * prof(1), h + math.sin(t) * r * 0.95, 0) for t in np.linspace(0, math.pi, 13)], [0.009] * 13, 6, [shade(col, 0.9)] * 13, [Z0] * 13)


def pail(wood, solid, c, r, h, rng, handle=True, water=None):
    """A small tub of staves with two hoops."""
    c = np.array(c, float)
    n = 14
    for k in range(n):
        a = math.tau * (k + 0.5) / n
        M = np.column_stack([v3(math.sin(a), 0, -math.cos(a)), UP, v3(math.cos(a), 0, math.sin(a))])
        up = 0.05 if handle and k in (0, n // 2) else 0.0
        box(wood, c + v3(math.cos(a) * r, (h + up) / 2, math.sin(a) * r), (r * math.tan(math.pi / n) * 0.985, (h + up) / 2, 0.011), shade(CEDAR, rng.uniform(0.88, 1.08)), M=M, ch=0.002)
    lathe(wood, [(0.001, 0.03), (r - 0.01, 0.03)], n, shade(CEDAR, 0.7), at=tuple(c))
    for y in (h * 0.2, h * 0.74):
        torus(solid, c + UP * y, r + 0.013, 0.007, hexc('#b98b45'), 24, 5)
    if handle:
        a = math.pi / n
        d = v3(math.cos(a), 0, math.sin(a))
        cylinder(wood, c - d * (r + 0.015) + UP * (h + 0.03), c + d * (r + 0.015) + UP * (h + 0.03), 0.013, 0.013, 8, shade(CEDAR, 0.92))


def lantern(solid, glow, paper_at, r, h, hang=0.16):
    """A paper lantern with ribs, hung by a cord from above."""
    c = np.array(paper_at, float)
    prof = [(r * (0.55 + 0.45 * math.sin(math.pi * (0.1 + 0.8 * t)) ** 0.7), -h / 2 + h * t) for t in np.linspace(0, 1, 11)]
    lathe(glow, prof, 18, PAPER, at=tuple(c), cols=[shade(PAPER, 0.62 + 0.38 * math.sin(math.pi * t)) for t in np.linspace(0.08, 0.92, 11)])
    for q, y in prof[1:-1]:
        torus(solid, c + UP * y, q + 0.0015, 0.0025, hexc('#8a6238'), 18, 3)
    for y in (-h / 2, h / 2):
        lathe(solid, [(r * 0.5, -0.016), (r * 0.66, -0.016), (r * 0.66, 0.016), (r * 0.5, 0.016)], 16, hexc('#2c2320'), at=tuple(c + UP * y), cap=True)
    cylinder(solid, c + UP * (h / 2 + 0.01), c + UP * (h / 2 + hang), 0.005, 0.005, 5, hexc('#3a2c24'))
    tube(solid, [c - UP * (h / 2 + 0.01), c - UP * (h / 2 + 0.05), c - UP * (h / 2 + 0.15)], [0.004, 0.011, 0.007], 6, [hexc('#a8342c')] * 3, [Z0] * 3)


def hut():
    rng = random.Random(77)
    wood, solid, glow, cloth, canvas = MB(), MB(), MB(), MB(), MB()
    X, ZB, ZF, FL, TOP = 2.0, -1.3, 1.3, 0.36, 2.66
    # ---- footing stones, floor beams, boards
    for x in (-X, 0, X):
        for z in (ZB, ZF):
            lathe(solid, [(0.2, -0.5), (0.19, 0.03), (0.15, 0.07), (0.001, 0.075)], 9, (0.5, 0.49, 0.45), at=(x, 0, z))
    for z in (ZB, 0, ZF):
        beam(wood, v3(-X - 0.2, FL - 0.13, z), v3(X + 0.2, FL - 0.13, z), 0.06, 0.09, shade(SMOKED, 1.25), ch=0.008)
    deck(wood, solid, [(-X - 0.18, ZB - 0.15), (X + 0.18, ZB - 0.15), (X + 0.18, ZF + 0.28), (-X - 0.18, ZF + 0.28)], FL, 5, w=0.135, thick=0.02, tone=(0.86, 1.06), joints=(ZB, 0, ZF))
    beam(wood, v3(-X - 0.2, FL - 0.05, ZF + 0.3), v3(X + 0.2, FL - 0.05, ZF + 0.3), 0.022, 0.07, shade(SMOKED, 1.4), ch=0.005)
    # two broad steps
    box(wood, v3(0, 0.215, ZF + 0.5), (1.0, 0.024, 0.17), (0.92, 0.84, 0.74), ch=0.006)
    for x in (-0.8, 0.8):
        box(solid, v3(x, 0.06, ZF + 0.5), (0.11, 0.13, 0.14), (0.52, 0.5, 0.46), ch=0.02)
    # ---- posts of peeled cedar, squared beams on them, knees between
    for i, (x, z) in enumerate([(x, z) for x in (-X, 0, X) for z in (ZB, ZF)]):
        if x == 0 and z == ZF:
            continue
        pole(wood, v3(x, 0.05, z), v3(x, TOP, z), 0.078, PEELED, 0.068, 12, 0.004, i * 1.7, 5)
    for z in (ZB, ZF):
        beam(wood, v3(-X - 0.42, TOP + 0.05, z), v3(X + 0.42, TOP + 0.05, z), 0.062, 0.095, shade(CEDAR, 0.92), ch=0.012)
    for x in (-X, 0, X):
        beam(wood, v3(x, TOP + 0.2, ZB - 0.35), v3(x, TOP + 0.2, ZF + 0.35), 0.058, 0.08, shade(CEDAR, 0.86), ch=0.012)
        beam(wood, v3(x, TOP + 0.28, 0), v3(x, TOP + 1.12, 0), 0.05, 0.05, shade(CEDAR, 0.88), ch=0.01)
    for sx in (-1, 1):
        for z in (ZB, ZF):
            pts = [v3(sx * X, TOP - 0.52, z), v3(sx * (X - 0.14), TOP - 0.24, z), v3(sx * (X - 0.46), TOP - 0.02, z)]
            tube(wood, pts, [0.034, 0.038, 0.034], 8, [shade(OLD, 1.1)] * 3, [Z0] * 3)
    beam(wood, v3(-X - 0.62, TOP + 1.16, 0), v3(X + 0.62, TOP + 1.16, 0), 0.055, 0.075, shade(CEDAR, 0.84), ch=0.012)
    # ---- the roof: rafters, battens, shakes, a ridge of half logs with crossed poles at its ends
    ridge, eave, zE = TOP + 1.25, TOP + 0.2, 2.02
    drop = (ridge - eave)
    for s in (-1, 1):
        at = lambda u, t, up=0.0, s=s: v3(u, ridge - drop * t - 0.09 * math.sin(math.pi * t) + up, s * zE * t)           # it sags a little: a soft curve towards the eave
        for k in range(9):
            u = -X - 0.55 + (2 * X + 1.1) * k / 8
            for t0, t1 in ((0.0, 0.5), (0.5, 1.03)):
                beam(wood, at(u, t0, -0.05), at(u, t1, -0.05), 0.03, 0.038, shade(CEDAR, 0.78 + 0.06 * (k % 3)), ch=0.006)
        for k in range(7):
            t = 0.08 + k * 0.15
            beam(wood, at(-X - 0.62, t, 0.0), at(X + 0.62, t, 0.0), 0.03, 0.012, shade(CEDAR, 0.7), ch=0)
        shingles(wood, rng, lambda u, t, s=s, at=at: at(u, t * 1.05, 0.012), -X - 0.72, X + 0.72, 11, tone=(0.5, 0.82), wide=(0.13, 0.26), moss=0.42, lift=0.02)
        for e in (-1, 1):                                    # barge boards
            for t0, t1 in ((-0.02, 0.5), (0.5, 1.06)):
                beam(wood, at(e * (X + 0.7), t0, -0.03), at(e * (X + 0.7), t1, -0.03), 0.018, 0.075, shade(SMOKED, 1.2), ch=0.004)
    for k in range(3):
        cylinder(wood, v3(-X - 0.76, ridge + (0.09 if k == 1 else 0.055), (k - 1) * 0.09), v3(X + 0.76, ridge + (0.09 if k == 1 else 0.055), (k - 1) * 0.09), 0.052, 0.052, 9, shade(OLD, 0.95 + 0.08 * k))
    for x in np.linspace(-X - 0.5, X + 0.5, 5):
        torus(solid, v3(x, ridge + 0.055, 0), 0.115, 0.013, shade(ROPE, 0.9), 14, 5, M=rot_x(math.pi / 2) @ rot_y(0) if False else np.column_stack([v3(0, 1, 0), v3(1, 0, 0), v3(0, 0, -1)]))
        for s in (-1, 1):
            cylinder(wood, v3(x, ridge - 0.22, -s * 0.3), v3(x, ridge + 0.32, s * 0.12), 0.026, 0.022, 7, shade(OLD, 1.05))
    # ---- the back: boards to shoulder height, a lattice above; the sides the same but only half way to the front
    M_back, M_side = np.eye(3), rot_y(math.pi / 2)

    def wall(a, b, seed):
        r = random.Random(seed)
        a, b = np.array(a, float), np.array(b, float)
        L, d = float(np.linalg.norm(b - a)), norm(b - a)
        M = np.column_stack([d, UP, np.cross(d, UP)])
        n = round(L / 0.17)
        for k in range(n):
            x = L * (k + 0.5) / n
            box(wood, a + d * x + UP * (FL + 0.66), (L / n / 2 - 0.003, 0.64, 0.014), shade(CEDAR, r.uniform(0.72, 0.94)), M=M, ch=0.004)
        for y, h in ((FL + 0.05, 0.05), (FL + 1.33, 0.045), (TOP - 0.06, 0.045)):
            beam(wood, a + UP * y, b + UP * y, 0.032, h, shade(SMOKED, 1.3), ch=0.006)
        m = round(L / 0.115)
        for k in range(1, m):
            x = L * k / m
            box(wood, a + d * x + UP * (FL + 1.83), (0.013, 0.46, 0.011), shade(CEDAR, r.uniform(0.78, 0.92)), M=M, ch=0)
        for y in (1.62, 1.95):
            box(wood, (a + b) / 2 + UP * (FL + y), (L / 2, 0.012, 0.009), shade(CEDAR, 0.8), M=M, ch=0)
    wall(v3(-X + 0.07, 0, ZB), v3(-0.07, 0, ZB), 3); wall(v3(0.07, 0, ZB), v3(X - 0.07, 0, ZB), 4)
    wall(v3(-X, 0, ZB + 0.07), v3(-X, 0, 0.35), 5); wall(v3(X, 0, ZB + 0.07), v3(X, 0, 0.35), 6)
    for sx in (-1, 1):
        pole(wood, v3(sx * X, FL, 0.4), v3(sx * X, TOP + 0.1, 0.4), 0.05, PEELED, 0.046, 10, 0.004, 4 + sx, 3)
    # ---- the bench along the back, slats on brackets
    for k in range(4):
        box(wood, v3(-0.62, FL + 0.405, ZB + 0.15 + 0.105 * k), (1.26, 0.016, 0.047), shade(CEDAR, rng.uniform(0.96, 1.08)), ch=0.006)
    for x in (-1.72, -0.62, 0.48):
        beam(wood, v3(x, FL + 0.36, ZB + 0.06), v3(x, FL + 0.36, ZB + 0.52), 0.026, 0.028, shade(SMOKED, 1.4), ch=0.004)
        beam(wood, v3(x, FL, ZB + 0.45), v3(x, FL + 0.34, ZB + 0.45), 0.026, 0.026, shade(SMOKED, 1.4), ch=0.004)
    # ---- the rack in the right corner: three shelves of cubby holes with towels and baskets
    rx0, rx1, rz = 0.86, 1.9, ZB + 0.22
    for x in (rx0, (rx0 + rx1) / 2, rx1):
        box(wood, v3(x, FL + 0.66, rz), (0.014, 0.66, 0.17), shade(CEDAR, 0.95), ch=0.004)
    for y in (0.05, 0.47, 0.89, 1.32):
        box(wood, v3((rx0 + rx1) / 2, FL + y, rz), ((rx1 - rx0) / 2 + 0.03, 0.013, 0.18), shade(CEDAR, 1.0), ch=0.004)
    w = (rx1 - rx0) / 2
    for i, (cx, y) in enumerate([(rx0 + w / 2, 0.063), (rx0 + 1.5 * w, 0.063), (rx0 + w / 2, 0.483), (rx0 + 1.5 * w, 0.483), (rx0 + w / 2, 0.903), (rx0 + 1.5 * w, 0.903)]):
        if i in (1, 2):
            weave(solid, (cx, FL + y, rz + 0.01), 0.17, 0.17, hexc('#c79f62'), rng)
            folded(cloth, (cx, FL + y + 0.15, rz + 0.01), (0.12, 0.045, 0.1), TOWELS[i + 2], 2)
        elif i == 4:
            for k, (dx, dy) in enumerate(((-0.14, 0), (0, 0), (0.14, 0), (-0.07, 0.115), (0.07, 0.115))):
                towel_roll(cloth, (cx + dx, FL + y + 0.066 + dy, rz + 0.01), 0.066, 0.145, TOWELS[k])
        else:
            folded(cloth, (cx, FL + y + 0.05, rz), (0.17, 0.05, 0.125), TOWELS[i], 3); folded(cloth, (cx + 0.01, FL + y + 0.135, rz), (0.165, 0.036, 0.12), TOWELS[(i + 3) % 6], 2)
    # a jug of cold water with cups on top of it
    lathe(solid, [(0.05, 0), (0.085, 0.05), (0.09, 0.12), (0.05, 0.19), (0.036, 0.23), (0.048, 0.26), (0.04, 0.262), (0.03, 0.23)], 18, hexc('#5f8f8c'), at=(1.15, FL + 1.333, rz), cols=[hexc('#3f6b6c'), hexc('#5f9a98'), hexc('#6fb0ab'), hexc('#7fbab4'), hexc('#e8ddc4'), hexc('#efe6d0'), hexc('#efe6d0'), hexc('#2c4648')])
    for x in (1.36, 1.47, 1.58):
        lathe(solid, [(0.022, 0), (0.034, 0.02), (0.038, 0.07), (0.034, 0.07), (0.03, 0.03), (0.001, 0.02)], 14, hexc('#7fb8b2'), at=(x, FL + 1.333, rz + 0.02))
    # ---- pegs with two robes and a straw hat on the left wall
    beam(wood, v3(-X + 0.05, FL + 1.56, ZB + 0.25), v3(-X + 0.05, FL + 1.56, 0.25), 0.014, 0.05, shade(CEDAR, 0.98), ch=0.004)
    for k, z in enumerate((-0.95, -0.6, -0.25, 0.08)):
        cylinder(wood, v3(-X + 0.06, FL + 1.56, z), v3(-X + 0.16, FL + 1.585, z), 0.012, 0.014, 8, shade(CEDAR, 1.05))
        if k in (0, 2):
            col = (INDIGO, hexc('#c9d9d4'))[k // 2]

            def robe(u, v, z=z):
                spread = 0.09 + 0.17 * min(1, v * 2.4) + 0.05 * v
                fold = 0.025 * math.sin(u * 15 + z * 9) * min(1, v * 3)
                return v3(-X + 0.145 + fold + 0.05 * math.sin(math.pi * u) * (1 - v), FL + 1.57 - 1.02 * v - 0.06 * (abs(u - 0.5) * 2) ** 2 * (1 - v), z + (u - 0.5) * 2 * spread)
            sheet(canvas, robe, 16, 9, lambda u, v, col=col: shade(mix(col, PAINT_WHITE, 0.85 if abs(u - 0.5) < 0.045 + 0.02 * v or v > 0.95 else 0.0), 0.86 + 0.14 * math.sin(u * 15 + 1)), wind=lambda u, v: (0.05 * v * v, 0.3))
        if k == 3:
            M = np.column_stack([v3(0, 0, 1), v3(0.96, 0.28, 0), v3(-0.28, 0.96, 0)])
            lathe(solid, [(0.215, 0.0), (0.2, 0.012), (0.11, 0.03), (0.1, 0.09), (0.06, 0.125), (0.001, 0.13)], 24, hexc('#d9bd7c'), at=(-X + 0.1, FL + 1.44, z), M=M, cols=[hexc('#c9a865'), hexc('#dcc184'), hexc('#8d3b34'), hexc('#dcc184'), hexc('#e4cb90'), hexc('#d4b674')])
    # ---- the split curtain over the front, on a bamboo pole
    cylinder(wood, v3(-X + 0.05, TOP - 0.1, ZF), v3(X - 0.05, TOP - 0.1, ZF), 0.018, 0.017, 9, hexc('#d9c48a'))
    n = 5
    span = 2 * X - 0.24
    for k in range(n):
        x0 = -span / 2 + span * k / n + 0.012
        wd = span / n - 0.024
        dip = lambda v: (0.05 + 0.55 * max(0.0, v - 0.12) ** 1.4, 0.17 * k)
        sheet(canvas, lambda u, v, x0=x0, k=k: v3(x0 + wd * u, TOP - 0.1 - 0.66 * v, ZF + 0.02 * math.sin(u * 7 + k * 2) * v), 6, 6, lambda u, v: shade(INDIGO, 1.0 - 0.18 * (v > 0.93)), wind=lambda u, v, dip=dip: dip(v))
        if k % 2 == 0:
            emblem(canvas, (x0 + wd / 2, TOP - 0.47, ZF), v3(1, 0, 0), 0.38, lambda y, dip=dip: dip((TOP - 0.1 - y) / 0.66), 0.02)
        for u in (0.15, 0.5, 0.85):
            torus(canvas, v3(x0 + wd * u, TOP - 0.1, ZF), 0.026, 0.008, INDIGO, 10, 4, M=np.column_stack([v3(0, 1, 0), v3(1, 0, 0), v3(0, 0, -1)]))
    # ---- lanterns at the front corners, tubs on the floor, a mat before the bench
    for sx in (-1, 1):
        lantern(solid, glow, (sx * (X + 0.3), TOP - 0.33, ZF), 0.13, 0.36, 0.2)
    lantern(solid, glow, (0, TOP - 0.18, -0.1), 0.15, 0.3, 0.22)
    for k, (x, z) in enumerate(((1.68, 0.5), (1.68, 0.88))):
        pail(wood, solid, (x, FL, z), 0.135, 0.17, rng)
    pail(wood, solid, (1.68, FL + 0.225, 0.68), 0.13, 0.16, rng)
    sheet(canvas, lambda u, v: v3(-1.5 + 1.75 * u, FL + 0.012 + 0.002 * math.sin(u * 90), -0.55 + 0.6 * v), 24, 5, lambda u, v: shade(mix(hexc('#cdb77f'), INDIGO, 0.75 if v < 0.12 or v > 0.88 else 0), 0.93 + 0.07 * math.sin(u * 160)))
    for x, t in ((-1.32, 0.12), (-1.1, -0.06), (0.05, 0.1), (0.27, -0.1)):      # wooden slippers in pairs
        M = rot_y(t)
        soft(wood, v3(x, FL + 0.045, 0.62), (0.052, 0.014, 0.125), shade(CEDAR, 1.05), e=(0.6, 0.4), seg=(14, 6), M=M)
        for dz in (-0.06, 0.05):
            box(wood, v3(x, FL + 0.02, 0.62 + dz), (0.045, 0.018, 0.012), shade(CEDAR, 0.8), M=M, ch=0)
        for s in (-1, 1):
            tube(solid, [v3(x, FL + 0.06, 0.55), v3(x + s * 0.024, FL + 0.078, 0.6), v3(x + s * 0.046, FL + 0.058, 0.66)], [0.007] * 3, 5, [hexc('#a8342c')] * 3, [Z0] * 3)
    # a small board hangs under the gable beam in the middle of the front: the game writes on it
    box(wood, v3(0, TOP + 0.08, ZF + 0.085), (0.62, 0.15, 0.02), shade(SMOKED, 1.1), ch=0.008)
    for sx in (-1, 1):
        bolt(solid, v3(sx * 0.55, TOP + 0.08, ZF + 0.107), v3(0, 0, 1), 0.018)
    emit('spaHut', 'tri-wood', 0, wood); emit('spaHut', 'solid', 0, solid); emit('spaHut', 'glow', 0, glow); emit('spaHut', 'solid-cloth', 0, cloth); emit('spaHut', 'canvas', 0, canvas)


def egg(mb, c, col, M=None, r=0.0215, long=0.029):
    n, m = 18, 13
    rows = []
    for j in range(m + 1):
        th = 0.004 + (math.pi - 0.008) * j / m
        row = []
        for i in range(n):
            ph = math.tau * i / n
            z = math.cos(th) * long
            q = r * math.sin(th) * (1 - 0.14 * math.cos(th))
            p = v3(math.cos(ph) * q, math.sin(ph) * q, z)
            nn = norm(v3(math.cos(ph) * math.sin(th) / r, math.sin(ph) * math.sin(th) / r, math.cos(th) / long))
            if M is not None:
                p, nn = M @ p, M @ nn
            cc = col(p, nn) if callable(col) else col
            row.append(mb.add(np.array(c, float) + p, nn, shade(cc, 0.84 + 0.16 * nn[1]), (-1, 0)))
        rows.append(row)
    for u, v in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            mb.quad(u[i], v[i], v[j], u[j])


def stall():
    rng = random.Random(31)
    wood, solid, canvas, glow = MB(), MB(), MB(), MB()
    # a table of two thick boards on crossed legs, 1.3 m wide, top at 0.74
    for k, z in enumerate((-0.15, 0.15)):
        box(wood, v3(0, 0.715, z), (0.66 + 0.02 * k, 0.026, 0.147), shade(CEDAR, 0.96 + 0.06 * k), ch=0.01)
    for sx in (-1, 1):
        x = sx * 0.5
        beam(wood, v3(x, 0.0, -0.26), v3(x, 0.69, 0.16), 0.024, 0.034, shade(OLD, 1.12), ch=0.006)
        beam(wood, v3(x + 0.05 * sx, 0.0, 0.26), v3(x + 0.05 * sx, 0.69, -0.16), 0.024, 0.034, shade(OLD, 1.05), ch=0.006)
    beam(wood, v3(-0.5, 0.33, 0), v3(0.5, 0.33, 0), 0.02, 0.03, shade(OLD, 1.0), ch=0.005)
    # two posts at the back carry a small roof of shakes
    for sx in (-1, 1):
        pole(wood, v3(sx * 0.68, -0.4, -0.3), v3(sx * 0.68, 2.02, -0.3), 0.045, PEELED, 0.038, 10, 0.006, 2 + sx, 5)
        tube(wood, [v3(sx * 0.68, 1.5, -0.3), v3(sx * 0.68, 1.74, -0.16), v3(sx * 0.68, 1.86, 0.1)], [0.022, 0.025, 0.022], 7, [shade(OLD, 1.1)] * 3, [Z0] * 3)
        beam(wood, v3(sx * 0.68, 2.0, -0.56), v3(sx * 0.68, 1.79, 0.48), 0.026, 0.034, shade(CEDAR, 0.88), ch=0.006)
    for z, y in ((-0.52, 2.03), (0.42, 1.84)):
        beam(wood, v3(-0.88, y, z), v3(0.88, y, z), 0.022, 0.026, shade(CEDAR, 0.82), ch=0.005)
    shingles(wood, rng, lambda u, t: v3(u, 2.1 - 0.245 * t, -0.66 + 1.24 * t), -0.92, 0.92, 6, tone=(0.52, 0.84), wide=(0.12, 0.24), moss=0.4, lift=0.012)
    # the board with writing on it, hung between the posts
    box(wood, v3(0, 1.5, -0.3), (0.42, 0.13, 0.014), shade(SMOKED, 1.15), ch=0.006)
    for sx in (-1, 1):
        cylinder(solid, v3(sx * 0.34, 1.63, -0.3), v3(sx * 0.34, 1.98, -0.36), 0.006, 0.006, 5, ROPE)
    beam(wood, v3(-0.68, 1.2, -0.3), v3(0.68, 1.2, -0.3), 0.018, 0.024, shade(CEDAR, 0.85), ch=0.004)
    # what stands on it: the basket on straw, a dish of salt, a bamboo cup of toothpicks… and the bowl for the shells
    weave(solid, (-0.3, 0.741, 0.02), 0.19, 0.085, hexc('#cfa868'), rng)
    for k in range(46):
        a, q = rng.uniform(0, math.tau), 0.15 * math.sqrt(rng.random())
        d = rng.uniform(0, math.pi)
        p = v3(-0.3 + math.cos(a) * q, 0.795 + rng.uniform(0, 0.012), 0.02 + math.sin(a) * q)
        e = v3(math.cos(d), rng.uniform(-0.1, 0.15), math.sin(d)) * rng.uniform(0.03, 0.05)
        cylinder(solid, p - e, p + e, 0.0022, 0.0018, 3, shade(hexc('#e2c777'), rng.uniform(0.8, 1.1)), cap=False)
    lathe(solid, [(0.03, 0), (0.05, 0.012), (0.056, 0.03), (0.05, 0.03), (0.044, 0.018), (0.001, 0.016)], 18, hexc('#7fb0ae'), at=(0.12, 0.741, 0.1))
    soft(solid, (0.12, 0.76, 0.1), (0.041, 0.017, 0.041), hexc('#f7f5ee'), e=(1, 1), seg=(12, 6))
    lathe(solid, [(0.05, 0), (0.1, 0.02), (0.125, 0.065), (0.118, 0.066), (0.09, 0.028), (0.001, 0.022)], 22, hexc('#5d4636'), at=(0.42, 0.741, 0.0))
    for k in range(9):
        a, q = rng.uniform(0, math.tau), rng.uniform(0.01, 0.07)
        soft(solid, (0.42 + math.cos(a) * q, 0.774 + rng.uniform(0, 0.01), math.sin(a) * q), (0.014, 0.004, 0.011), hexc('#ecd2b2'), e=(0.8, 0.6), seg=(7, 4), M=rot_x(rng.uniform(-0.6, 0.6)) @ rot_y(a))
    lantern(solid, glow, (0.8, 1.5, 0.3), 0.085, 0.24, 0.12)
    emit('eggStall', 'tri-wood', 0, wood); emit('eggStall', 'solid', 0, solid); emit('eggStall', 'glow', 0, glow)


def net():
    wood, solid = MB(), MB()
    d = norm(v3(0, 0.62, 1.0))
    R, up = 0.075, 0.062
    hoop = v3(0, up, 0)
    torus(solid, hoop, R, 0.0055, hexc('#a9803f'), 22, 6)
    for k in range(10):                                            # the cords of the bag, up one side and down the other
        a = math.pi * k / 10
        pts = [hoop + v3(math.cos(a) * R * math.cos(t), -math.sin(t) * 0.1, math.sin(a) * R * math.cos(t)) for t in np.linspace(0, math.pi, 13)]
        tube(solid, pts, [0.0022] * 13, 3, [shade(ROPE, 0.95)] * 13, [Z0] * 13, cap=False)
    for t in (0.35, 0.7, 1.05):
        torus(solid, hoop - UP * math.sin(t) * 0.1, R * math.cos(t), 0.0022, shade(ROPE, 0.88), 18, 3)
    a, b = hoop + v3(0, 0, R), hoop + v3(0, 0, R) + d * 1.02
    n = 6
    for k in range(n):                                             # bamboo with its nodes
        p, q = a + (b - a) * k / n, a + (b - a) * (k + 1) / n
        cylinder(wood, p, q, 0.0115 - 0.0006 * k, 0.0112 - 0.0006 * k, 8, shade(hexc('#dcc588'), 0.94 + 0.05 * (k % 2)))
        cylinder(wood, q - d * 0.006, q + d * 0.006, 0.0135 - 0.0006 * k, 0.0135 - 0.0006 * k, 8, hexc('#a98a4e'))
    for k in range(4):
        torus(solid, a + d * (0.012 + 0.008 * k), 0.0135, 0.0035, shade(ROPE, 0.8), 10, 4, M=np.column_stack([v3(1, 0, 0), d, np.cross(v3(1, 0, 0), d)]))
    emit('eggNet', 'solid-b', 0, wood); emit('eggNet', 'solid', 0, solid)


def rest():
    wood, solid = MB(), MB()
    pole(wood, v3(0, -0.3, 0), v3(0.004, 0.61, 0), 0.02, OLD, 0.016, 9, 0.012, 3, 4)
    for sx in (-1, 1):
        tube(wood, [v3(0.004, 0.58, 0), v3(sx * 0.024, 0.66, 0), v3(sx * 0.048, 0.76, 0), v3(sx * 0.054, 0.81, 0)], [0.015, 0.014, 0.012, 0.011], 8, [shade(OLD, 1.0 + 0.1 * k) for k in range(4)], [Z0] * 4)
    for k in range(4):
        torus(solid, v3(0.004, 0.565 + 0.01 * k, 0), 0.019, 0.005, shade(ROPE, 0.85 + 0.1 * (k % 2)), 12, 4)
    for k, a in enumerate((0.4, 2.3, 4.4)):                       # stones that hold it up
        soft(solid, (math.cos(a) * 0.075, 0.01, math.sin(a) * 0.075), (0.062, 0.045, 0.05), shade((0.62, 0.58, 0.5), 0.9 + 0.08 * k), e=(0.9, 0.8), seg=(10, 6), M=rot_y(a))
    emit('netRest', 'tri-wood', 0, wood); emit('netRest', 'solid', 0, solid)


def towel():
    cloth = MB()
    for k in range(3):                                            # folded in three, a little askew
        soft(cloth, (0.002 * k, 0.012 + 0.021 * k, 0.003 * (k % 2)), (0.088 - 0.002 * k, 0.0125, 0.062 - 0.002 * k), shade(hexc('#f7f4ec'), 0.97 + 0.03 * k), e=(0.3, 0.7), seg=(18, 6), M=rot_y(0.05 * (k - 1)))
    for z in (-0.036, 0.036):
        soft(cloth, (0.004, 0.0655, z), (0.084, 0.0016, 0.005), hexc('#7fb0c8'), e=(0.2, 0.8), seg=(10, 4), M=rot_y(0.05))
    emit('bathTowel', 'solid-cloth', 0, cloth)


def eggs():
    rng = random.Random(8)
    for name, col in (('egg', hexc('#efd9bd')), ('eggBlack', hexc('#2b2a2c')), ('eggPeeled', hexc('#fbf7ec'))):
        mb = MB()
        spots = [norm(v3(rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))) for _ in range(26)]
        k = (lambda p, n, col=col: shade(col, 0.9 if any(float(np.dot(n, s)) > 0.988 for s in spots) else 1.0)) if name != 'eggPeeled' else col
        egg(mb, (0, 0, 0), k)
        emit(name, 'solid', 0, mb)
    # one end bitten off, with the yolk to be seen
    mb = MB()
    white, cut = hexc('#fbf7ec'), 0.007
    ends = np.linspace(math.pi, math.acos(cut / 0.029), 11)
    prof = [(max(1e-4, 0.0215 * math.sin(t) * (1 - 0.14 * math.cos(t))), 0.029 * math.cos(t)) for t in ends]
    M = np.column_stack([v3(1, 0, 0), v3(0, 0, 1), v3(0, -1, 0)])
    lathe(mb, prof, 20, white, at=(0, 0, 0), M=M)
    q = prof[-1][0]
    lathe(mb, [(q, cut), (q * 0.93, cut + 0.0004), (0.0128, cut - 0.0012)], 20, shade(white, 1.02), at=(0, 0, 0), M=M)
    lathe(mb, [(0.0128, cut - 0.0012), (0.0118, cut + 0.0002), (0.007, cut - 0.001), (1e-4, cut - 0.0016)], 20, hexc('#f39a14'), at=(0, 0, 0), M=M, cols=[hexc('#d98a1e'), hexc('#f6a11c'), hexc('#f28c0c'), hexc('#ee7f08')])
    emit('eggBitten', 'solid', 0, mb)


def spout():
    """Water runs in at the back of the log (z = -1.1, y = 1.02) and falls from its mouth (z = 0.42, y = 0.86) into the tub round (0, 0.62)."""
    rng = random.Random(12)
    wood, solid = MB(), MB()
    a, b = v3(0, 1.0, -1.25), v3(0, 0.84, 0.44)
    d = norm(b - a)
    side = v3(1, 0, 0)
    up = np.cross(d, side)
    L = float(np.linalg.norm(b - a))
    rows = []
    sec = [(math.cos(t) * 0.1, -math.sin(t) * 0.1, 0) for t in np.linspace(0, math.pi, 9)] + [(math.cos(t) * 0.072, -math.sin(t) * 0.07, 1) for t in np.linspace(math.pi, 0, 9)]
    for k in range(9):
        t = k / 8
        w = 1 + 0.05 * math.sin(k * 2.3)
        row = []
        for x, y, inner in sec:
            n = norm(side * x + up * y) * (-1 if inner else 1)
            row.append(wood.add(a + d * L * t + side * x * w + up * y * w, n, shade(OLD, (0.62 if inner else 1.0) * (0.95 + 0.06 * math.sin(k * 3.1))), g=(10 * 3 + x * 2, L * t)))
        rows.append(row)
    n = len(sec)
    for u, v in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            wood.quad(u[j], u[i], v[i], v[j])
    for row, s in ((rows[0], -1), (rows[-1], 1)):
        ids = [wood.add(wood.v[i], d * s, shade(OLD, 1.15)) for i in row]
        for i in range(8):
            q = (ids[i], ids[i + 1], ids[n - 2 - i], ids[n - 1 - i])
            wood.quad(*(q if s < 0 else q[::-1]))
    for z in (-0.85, 0.0):
        y = float(1.0 - 0.16 * (z + 1.25) / 1.69) - 0.1
        for s in (-1, 1):
            pole(wood, v3(s * 0.3, -0.4, z + 0.04 * s), v3(-s * 0.13, y + 0.16, z - 0.02 * s), 0.03, PEELED, 0.026, 8, 0.01, z + s, 3)
        for k in range(5):
            torus(solid, v3(0, y - 0.03 + 0.012 * k, z), 0.055, 0.008, shade(ROPE, 0.85 + 0.1 * (k % 2)), 12, 4)
    pail(wood, solid, (0, 0.0, 0.66), 0.31, 0.44, rng, handle=False)
    # a flat stone under it and a stool and a scoop beside it
    lathe(solid, [(0.46, -0.2), (0.47, -0.03), (0.43, 0.0), (0.001, 0.004)], 11, (0.52, 0.5, 0.45), at=(0, -0.0, 0.66))
    box(wood, v3(0.86, 0.25, 1.12), (0.19, 0.017, 0.12), shade(CEDAR, 1.02), ch=0.008)
    for s in (-1, 1):
        box(wood, v3(0.86 + s * 0.13, 0.115, 1.12), (0.014, 0.125, 0.1), shade(CEDAR, 0.9), ch=0.004)
    pail(wood, solid, (0.12, 0.45, 0.66 + 0.02), 0.07, 0.075, rng, handle=False)
    cylinder(wood, v3(0.18, 0.5, 0.7), v3(0.5, 0.56, 0.84), 0.01, 0.009, 7, hexc('#dcc588'))
    cylinder(wood, v3(-0.32, 0.44, 0.68), v3(0.32, 0.44, 0.68), 0.013, 0.013, 7, shade(CEDAR, 0.9))
    emit('springSpout', 'tri-wood', 0, wood); emit('springSpout', 'solid', 0, solid)


# ------------------------------------------------------------------ a small standing lantern for the rims of the pools
def pool_light():
    wood, solid, glow = MB(), MB(), MB()
    lathe(solid, [(0.15, -0.09), (0.155, -0.02), (0.135, 0.008), (0.001, 0.012)], 9, (0.5, 0.49, 0.45), at=(0, 0, 0))
    a = 0.078
    for x in (-a, a):
        for z in (-a, a):
            box(wood, v3(x, 0.175, z), (0.0085, 0.17, 0.0085), shade(CEDAR, 0.95), ch=0.002)
    for y in (0.045, 0.31):
        for q in (-a, a):
            box(wood, v3(0, y, q), (a, 0.008, 0.0065), shade(CEDAR, 1.02), ch=0.002)
            box(wood, v3(q, y, 0), (0.0065, 0.008, a), shade(CEDAR, 1.02), ch=0.002)
    for q in (-a, a):                                       # one thin bar down the middle of each side, one across
        box(wood, v3(0, 0.178, q * 1.02), (0.0032, 0.13, 0.0032), shade(CEDAR, 0.9), ch=0.001)
        box(wood, v3(q * 1.02, 0.178, 0), (0.0032, 0.13, 0.0032), shade(CEDAR, 0.9), ch=0.001)
        box(wood, v3(0, 0.225, q * 1.02), (a, 0.0032, 0.0032), shade(CEDAR, 0.9), ch=0.001)
        box(wood, v3(q * 1.02, 0.225, 0), (0.0032, 0.0032, a), shade(CEDAR, 0.9), ch=0.001)
    box(glow, v3(0, 0.178, 0), (a * 0.94, 0.128, a * 0.94), PAPER, ch=0.003)
    # a flat lid with a grip
    box(wood, v3(0, 0.352, 0), (a * 1.42, 0.009, a * 1.42), shade(CEDAR, 1.08), ch=0.004)
    box(wood, v3(0, 0.366, 0), (a * 0.9, 0.007, a * 0.9), shade(CEDAR, 0.98), ch=0.003)
    torus(solid, v3(0, 0.392, 0), 0.02, 0.0035, (0.16, 0.14, 0.12), 12, 5)
    emit('poolLight', 'tri-wood', 0, wood); emit('poolLight', 'solid', 0, solid); emit('poolLight', 'glow', 0, glow)


hut(); stall(); pool_light(); net(); rest(); towel(); eggs(); spout()
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'spa.glb')
export_glb(OUT, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(OUT) // 1024, 'KB')
