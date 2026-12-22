"""The gate where the summit trail leaves Crescent Bay: carved posts on drum stones, brackets under a sweeping roof of
sea-green tiles with a wave curling at each end of the ridge, lattice wings with flower troughs, two woven lanterns.
`tile_roof`, `lantern` and `bloom_on` also serve the map board of bay_signs.py.

Axes: one walks through along z; the opening is 3.4 m wide. The plaque is 2.1 x 0.5 centred at y = 3.42, faces at z = +-0.09.
"""
import math
import random

import numpy as np
from forest_plants import BOUGAIN, FRANGIPANI, VINE, card
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_axis, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD
from shore_kit import disc, plate
from skit import ROPE, lathe, sheet, sphere, torus

TILE, TILE_HI = hexc('#1f6d74'), hexc('#4fa79f')
TEAK, TEAK_D, CREAM = (1.0, 0.8, 0.6), (0.62, 0.47, 0.38), hexc('#f3e6c8')
BRASS, STONE = hexc('#c99b45'), hexc('#c9c2b2')
Z3 = (0.0, 0.0)


def sweep(mb, pts, section, col):
    """A bar of constant cross-section (z, y points, counter-clockwise seen from +x) along `pts`, which run in +x."""
    rows = []
    m = len(section)
    for p in pts:
        row = []
        for k in range(m):
            a, b = section[k], section[(k + 1) % m]
            n = norm(v3(0, -(b[0] - a[0]), b[1] - a[1]))
            row.append((mb.add(p + v3(0, a[1], a[0]), n, col, (-1, 0)), mb.add(p + v3(0, b[1], b[0]), n, col, (-1, 0))))
        rows.append(row)
    for u, w in zip(rows, rows[1:]):
        for k in range(m):
            mb.quad(u[k][0], w[k][0], w[k][1], u[k][1])
    for row, p, s in ((rows[0], pts[0], -1), (rows[-1], pts[-1], 1)):
        cy, cz = sum(q[1] for q in section) / m, sum(q[0] for q in section) / m
        c = mb.add(p + v3(0, cy, cz), v3(s, 0, 0), col, (-1, 0))
        ids = [mb.add(p + v3(0, q[1], q[0]), v3(s, 0, 0), col, (-1, 0)) for q in section]
        for k in range(m):
            j = (k + 1) % m
            mb.tri(c, ids[j], ids[k]) if s > 0 else mb.tri(c, ids[k], ids[j])


def tile_roof(solid, wood, cx, eave, half, depth, rise, lift=0.3, step=0.165, rafters=True, r=0.05, ends=(True, True), waves=0.0, laps=5):
    """Two concave slopes of round tiles; the corners sweep up. `ends`: finish the left and the right gable."""
    def at(x, s, sgn, up=0.0):
        k = abs(x) / half
        out = 1 + 0.06 * k ** 3 * s
        y = eave + rise * (1 - s) ** 1.5 + lift * k ** 3.2 * (0.45 + 0.55 * s) + up
        return v3(cx + x * (1 + 0.02 * s * k), y, sgn * depth * s * out)

    n = max(4, int(round(2 * half / step)))
    for sgn in (1, -1):
        def top(u, v, sgn=sgn):
            return at((2 * u - 1) * half, v, sgn)

        def under(u, v, sgn=sgn):
            return at((2 * u - 1) * half, v, sgn, -0.055)
        sheet(solid, top, n, 7, lambda u, v: mix(shade(TILE, 0.55), TILE, 0.4 + 0.3 * math.sin(v * 40)), flip=sgn < 0)
        sheet(wood, under, 10, 5, TEAK_D, flip=sgn > 0)
        for i in range(n + 1):                                 # rows of round tiles, each length lapped over the next
            x = -half + 2 * half * i / n
            tone = 0.88 + 0.24 * (abs(math.sin(i * 12.9 + cx * 7)) % 1)
            along = [q for k in range(laps) for q in ((k + 0.04) / laps, (k + 1) / laps)]
            pts = [at(x, 0.02 + 0.98 * q, sgn, 0.012) for q in along]
            tube(solid, pts, [r * (1.1 if k % 2 else 0.9) for k in range(2 * laps)], 5, [shade(mix(TILE, TILE_HI, 0.12 + 0.62 * (k % 2) + 0.15 * q), tone) for k, q in enumerate(along)], [Z3] * (2 * laps), cap=False, start_normal=UP)
            d = norm(pts[-1] - pts[-2])
            disc(solid, pts[-1] + d * 0.004, r * 1.22, TILE_HI, 8, d, ring=(0.72, shade(TILE_HI, 1.12)))
            sphere(solid, pts[-1] + d * 0.006, r * 0.5, shade(TILE_HI, 1.25), 4, squash=(1, 1, 0.5))
            if i < n:                                          # a pointed drip tile between them
                a, b = at(x + step * 0.24, 1, sgn), at(x + step * 0.8, 1, sgn)
                tip = (a + b) / 2 - UP * 0.075 + v3(0, 0, sgn * 0.012)
                for q in ((a, b, tip), (b, a, tip)):
                    nn = norm(np.cross(q[1] - q[0], q[2] - q[0]))
                    solid.tri(*[solid.add(p, nn, TILE, (-1, 0)) for p in q])
        if rafters:
            nr = int(2 * half / 0.21)
            for i in range(nr + 1):
                x = -half * 0.97 + 2 * half * 0.97 * i / nr
                a, b = at(x, 0.5, sgn, -0.085), at(x, 0.97, sgn, -0.085)
                cylinder(wood, a, b, 0.026, 0.026, 6, TEAK)
                disc(solid, b + norm(b - a) * 0.003, 0.024, CREAM, 6, norm(b - a))
        for e, s in ((0, -1), (1, 1)):                         # barge boards that follow the sweep, with a hanging fish-tail in the middle
            if not ends[e]:
                continue
            pts = [at(s * half, k / 8, sgn, -0.04) + v3(s * 0.03, 0, 0) for k in range(9)]
            for f in (1, -1):
                rows = [(wood.add(p + UP * 0.035, v3(s * f, 0, 0), TEAK, (-1, 0)), wood.add(p - UP * (0.1 + 0.03 * math.sin(k * 0.9)) , v3(s * f, 0, 0), shade(TEAK, 0.85), (-1, 0))) for k, p in enumerate(q + v3(s * 0.014 * f, 0, 0) for q in pts)]
                for u, w in zip(rows, rows[1:]):
                    ids = (u[0], u[1], w[1], w[0])
                    wood.quad(*(ids[::-1] if s * f * sgn > 0 else ids))
    ridge = [at(-half + 2 * half * i / 24, 0, 1) for i in range(25)]
    sweep(solid, ridge, [(-0.085, -0.02), (0.085, -0.02), (0.06, 0.07), (-0.06, 0.07)], shade(TILE, 0.8))
    sweep(solid, [p + UP * 0.07 for p in ridge], [(-0.035, 0), (0.035, 0), (0.035, 0.075), (-0.035, 0.075)], CREAM)
    tube(solid, [p + UP * 0.17 for p in ridge], [0.052 * (1.1 if i % 2 else 0.95) for i in range(25)], 8, [TILE_HI if i % 2 else TILE for i in range(25)], [Z3] * 25)
    if waves:                                                  # a wave curls inwards at each end of the ridge
        for e, s in ((0, -1), (1, 1)):
            if ends[e]:
                wave(solid, ridge[-1 if s > 0 else 0] + UP * 0.1, -s, waves)


def wave(mb, base, s, k):
    """A breaking wave as a ridge ornament: three curls, one inside the other, leaning towards `s` in x."""
    for j, (size, col) in enumerate(((1.0, TILE_HI), (0.7, CREAM), (0.44, shade(TILE_HI, 1.2)))):
        pts, rr = [], []
        for i in range(17):
            t = i / 16
            a = math.radians(-150 + 395 * t ** 1.15)
            rad = 0.32 * size * (1 - 0.72 * t)
            pts.append(base + v3(s * (0.1 + 0.26 * size - 0.12 * t + math.cos(math.pi - a) * rad * -1), 0.3 * size + math.sin(a) * rad * -1 * -1, 0) * k)
            rr.append(k * 0.075 * size * (1 - 0.75 * t) + 0.004)
        tube(mb, pts, rr, 7, [shade(col, 0.8 + 0.35 * i / 16) for i in range(17)], [Z3] * 17, squash=[(1, 0.8)] * 17, start_normal=v3(0, 0, 1))


def lantern(solid, glow, p, r, drop):
    """A woven globe on a cord, with a tassel; `p` is where the cord is tied."""
    y = p[1] - drop
    x, z = p[0], p[2]
    cylinder(solid, p, v3(x, y + r, z), 0.008, 0.008, 5, ROPE)
    sphere(glow, v3(x, y, z), r * 0.66, hexc('#ffd9a0'), 12)
    for k in range(11):
        a = math.tau * k / 11
        tube(solid, [v3(x + math.cos(a + b * 0.5) * r * math.sin(b), y + r * math.cos(b), z + math.sin(a + b * 0.5) * r * math.sin(b)) for b in np.linspace(0.2, math.pi - 0.2, 7)], [0.0068] * 7, 3, [hexc('#b88b4c')] * 7, [Z3] * 7, cap=False)
    for b in np.linspace(0.32, math.pi - 0.32, 6):
        tube(solid, [v3(x + math.cos(a) * r * math.sin(b), y + r * math.cos(b), z + math.sin(a) * r * math.sin(b)) for a in np.linspace(0, math.tau, 17)], [0.0068] * 17, 3, [hexc('#cfa463')] * 17, [Z3] * 17, cap=False)
    for sy in (1, -1):
        lathe(solid, [(0.001, y + sy * r * 1.04), (r * 0.26, y + sy * r * 1.0), (r * 0.3, y + sy * r * 0.94)][::(1 if sy < 0 else -1)], 12, BRASS, at=(x, 0, z))
    lathe(solid, [(0.001, y - r - 0.26), (0.026, y - r - 0.25), (0.02, y - r - 0.1), (0.014, y - r - 0.06), (0.022, y - r - 0.045), (0.001, y - r - 0.01)], 8, hexc('#c8553d'), at=(x, 0, z))


def bloom_on(bloom, rng, spots, vines=()):
    """Sprays of blossom round the points (p, spread, cell) and trailing vines from (p, length)."""
    for p, r, cell in spots:
        d = norm(v3(rng.gauss(0, 1), rng.gauss(0.35, 0.8), rng.gauss(0, 1.1)))
        q = p + d * r * rng.uniform(0.5, 1.0)
        t = UP - d * float(np.dot(UP, d))
        t = norm(t) if np.linalg.norm(t) > 0.1 else v3(1, 0, 0)
        stem = norm(rot_axis(d, rng.uniform(-1.6, 1.6)) @ t * 0.8 + d * 0.5 - UP * 0.15)
        face = norm(d - stem * float(np.dot(d, stem)))
        s = rng.uniform(0.34, 0.5)
        before = len(bloom.n)
        card(bloom, q - stem * s * 0.4, stem, face, s, shade((1, 1, 1), rng.uniform(0.82, 1.06)), cell, (0.05, rng.random()), rng.random() < 0.5, 3, 0.16, d, 0.08)
        for i in range(before, len(bloom.n)):
            bloom.n[i] = tuple(float(c) for c in norm(d + UP * 0.35))
    for p, L in vines:
        a = rng.uniform(-0.7, 0.7) + (math.pi if rng.random() < 0.5 else 0)
        card(bloom, p - UP * L, UP, norm(v3(math.sin(a), 0, math.cos(a))), L, shade((1, 1, 1), rng.uniform(0.85, 1.05)), VINE, (0.16, rng.random()), rng.random() < 0.5, 3, 0.05, v3(0, 0, 0), -0.14)


def drum(rk, x, z, s):
    """A drum stone: a carved disc standing on a low scroll foot, its flat faces to the left and right."""
    box(rk, v3(x, 0.14, z), (0.17, 0.22, 0.24), shade(STONE, 0.9), ch=0.03)
    box(rk, v3(x, 0.385, z), (0.15, 0.03, 0.27), STONE, ch=0.015)
    c = v3(x, 0.69, z)
    M = rot_z(math.pi / 2)
    lathe(rk, [(0.001, -0.12), (0.17, -0.118), (0.2, -0.105), (0.27, -0.105), (0.29, -0.08), (0.295, 0), (0.29, 0.08), (0.27, 0.105), (0.2, 0.105), (0.17, 0.118), (0.001, 0.12)], 26, STONE, at=tuple(c), M=M, cols=[shade(STONE, f) for f in (1.05, 1.05, 0.72, 0.98, 1, 0.9, 1, 0.98, 0.72, 1.05, 1.05)])
    for f in (-1, 1):
        for k in range(20):                                    # studs round the rim
            a = math.tau * k / 20
            sphere(rk, c + v3(f * 0.107, math.sin(a) * 0.236, math.cos(a) * 0.236), 0.015, shade(STONE, 1.08), 5)
        sp = [c + v3(f * 0.121, math.sin(a) * (0.135 - 0.019 * a), math.cos(a) * (0.135 - 0.019 * a)) for a in np.linspace(0.2, 6.4, 22)]
        tube(rk, sp, [0.014 * (1 - 0.4 * i / 21) for i in range(22)], 5, [shade(STONE, 1.1)] * 22, [Z3] * 22)


def bracket(wood, solid, x, y, z=0.0, k=1.0):
    """One bracket set: a bearing block, crossed arms with curved undersides, small blocks on their ends."""
    box(wood, v3(x, y + 0.045 * k, z), (0.075 * k, 0.045 * k, 0.075 * k), TEAK_D, ch=0.012)
    for tier, (w, yy) in enumerate(((0.2, 0.125), (0.31, 0.245))):
        for ax in (0, 1):
            half = w * (1.25 if ax else 1.0) * k
            pts = [v3(-half, 0.04 * k, 0), v3(-half * 0.92, -0.012 * k, 0), v3(-half * 0.55, -0.04 * k, 0), v3(half * 0.55, -0.04 * k, 0), v3(half * 0.92, -0.012 * k, 0), v3(half, 0.04 * k, 0)]
            t = MB(); plate(t, pts, 0.055 * k, TEAK if tier else shade(TEAK, 0.9))
            wood.merge(t, M=rot_y(math.pi / 2) if ax else None, t=v3(x, y + yy * k, z))
            for s in (-1, 1):
                o = v3(0, 0, s * half * 0.86) if ax else v3(s * half * 0.86, 0, 0)
                box(wood, v3(x, y + (yy + 0.06) * k, z) + o, (0.036 * k, 0.022 * k, 0.036 * k), TEAK_D, ch=0.006)
    sphere(solid, v3(x, y + 0.045 * k, z + 0.078 * k), 0.014, BRASS, 6); sphere(solid, v3(x, y + 0.045 * k, z - 0.078 * k), 0.014, BRASS, 6)


def spandrel(wood, x, y, s, w, h):
    """Carved corner piece under a beam: a pierced scroll in the angle between the beam and the post. `s`: towards which side it reaches."""
    out = [v3(0, 0, 0)] + [v3(s * w * t, -h * (1 - t) ** 1.6 * (1 + 0.16 * math.sin(t * 17)), 0) for t in np.linspace(0, 1, 13)]
    if s < 0:
        out = out[::-1]
    t = MB(); plate(t, out[::-1], 0.05, shade(TEAK, 0.92))
    wood.merge(t, t=v3(x, y, 0))
    for z in (-0.032, 0.032):
        for cx, cy, r, turns in ((0.2, 0.2, 0.13, 1.6), (0.52, 0.13, 0.085, 1.5), (0.17, 0.55, 0.085, 1.5)):
            pts = [v3(x + s * (cx * w + math.cos(a) * r * w * 1.1 * (1 - a / (turns * 7.4))), y - cy * h + math.sin(a) * r * w * 1.1 * (1 - a / (turns * 7.4)), z) for a in np.linspace(0, turns * math.tau, 18)]
            tube(wood, pts, [0.013] * 18, 4, [shade(TEAK, 1.15)] * 18, [Z3] * 18)


def lattice(wood, x0, x1, y0, y1, nx, ny, col=TEAK):
    """Openwork of thin bars: squares with a smaller square set in every other one."""
    for i in range(nx + 1):
        x = x0 + (x1 - x0) * i / nx
        box(wood, v3(x, (y0 + y1) / 2, 0), (0.012, (y1 - y0) / 2, 0.018), col, ch=0.003)
    for j in range(ny + 1):
        y = y0 + (y1 - y0) * j / ny
        box(wood, v3((x0 + x1) / 2, y, 0), ((x1 - x0) / 2, 0.012, 0.018), col, ch=0.003)
    dx, dy = (x1 - x0) / nx, (y1 - y0) / ny
    for i in range(nx):
        for j in range(ny):
            if (i + j) % 2:
                continue
            c = v3(x0 + dx * (i + 0.5), y0 + dy * (j + 0.5), 0)
            for k in range(4):
                a = k * math.pi / 2
                box(wood, c + v3(math.cos(a) * dx * 0.24, math.sin(a) * dy * 0.24, 0), (0.008, dy * 0.25, 0.012) if k % 2 == 0 else (dx * 0.25, 0.008, 0.012), shade(col, 1.12), ch=0)


def trail_gate(emit):
    rng = random.Random(41)
    rk, wood, solid, glow, bloom = MB(), MB(), MB(), MB(), MB()
    box(rk, v3(0, -0.16, 0), (1.86, 0.19, 0.42), STONE, ch=0.03)                  # the sill
    for x in np.linspace(-1.45, 1.45, 5):
        box(rk, v3(x, 0.032, 0), (0.33, 0.006, 0.34), shade(STONE, 1.06), ch=0.004)
    # ---- posts
    for sx in (-1, 1):
        x = sx * 2.1
        box(rk, v3(x, -0.02, 0), (0.33, 0.34, 0.33), shade(STONE, 0.92), ch=0.04)
        lathe(rk, [(0.31, 0.3), (0.315, 0.34), (0.3, 0.38), (0.235, 0.42), (0.225, 0.45), (0.25, 0.49), (0.255, 0.53), (0.235, 0.56), (0.2, 0.575)], 28, STONE, at=(x, 0, 0), cols=[shade(STONE, f) for f in (0.8, 1, 1, 0.75, 0.75, 0.95, 1.05, 1, 0.9)])
        for k in range(12):                                    # lotus petals under the post
            a = math.tau * k / 12
            sphere(rk, v3(x + math.cos(a) * 0.255, 0.375, math.sin(a) * 0.255), 0.062, shade(STONE, 1.04), 7, squash=(1, 0.95, 1))
        for z in (-0.6, 0.6):
            drum(rk, x, z, sx)
        prof = [(0.185, 0.56), (0.19, 0.62), (0.175, 0.66), (0.178, 0.9), (0.174, 2.0), (0.168, 3.2), (0.165, 4.2)]
        lathe(wood, prof, 20, TEAK, at=(x, 0, 0), cols=[shade(TEAK, 0.92)] * len(prof))
        for y in (0.64, 1.02, 2.72):
            lathe(solid, [(0.176, y - 0.03), (0.188, y - 0.024), (0.188, y + 0.024), (0.176, y + 0.03)], 20, BRASS, at=(x, 0, 0))
        for k in range(8):                                     # inlaid diamonds between the two brass bands
            a = math.tau * k / 8
            c = v3(x + math.cos(a) * 0.178, 0.83, math.sin(a) * 0.178)
            box(solid, c, (0.045, 0.045, 0.006), TILE_HI, M=rot_y(math.pi / 2 - a) @ rot_z(math.pi / 4), ch=0.004)
        lathe(solid, [(0.17, 4.16), (0.2, 4.19), (0.2, 4.25), (0.17, 4.28)], 20, BRASS, at=(x, 0, 0))
        # outer post of the wing
        xo = sx * 3.72
        box(rk, v3(xo, -0.02, 0), (0.23, 0.32, 0.23), shade(STONE, 0.92), ch=0.03)
        lathe(rk, [(0.2, 0.29), (0.205, 0.33), (0.17, 0.37), (0.165, 0.4), (0.15, 0.415)], 20, STONE, at=(xo, 0, 0))
        lathe(wood, [(0.125, 0.4), (0.128, 0.46), (0.118, 0.5), (0.114, 2.9)], 16, TEAK, at=(xo, 0, 0), cols=[shade(TEAK, 0.92)] * 4)
        for y in (0.48, 2.12):
            lathe(solid, [(0.118, y - 0.022), (0.128, y - 0.016), (0.128, y + 0.016), (0.118, y + 0.022)], 16, BRASS, at=(xo, 0, 0))
    # ---- beams of the middle bay, with noses beyond the posts
    for y, h, half in ((3.0, 0.1, 2.5), (3.84, 0.11, 2.62)):
        box(wood, v3(0, y, 0), (half - 0.1, h, 0.075), TEAK, ch=0.02)
        for sx in (-1, 1):
            nose = [v3(0, -h, 0), v3(0.12, -h, 0), v3(0.2, -h * 0.4, 0), v3(0.16, 0.0, 0), v3(0.23, h * 0.5, 0), v3(0.16, h, 0), v3(0, h, 0)]
            t = MB(); plate(t, nose if sx > 0 else [v3(-p[0], p[1], 0) for p in nose][::-1], 0.13, shade(TEAK, 0.9))
            wood.merge(t, t=v3(sx * (half - 0.11), y, 0))
        for x in np.linspace(-1.7, 1.7, 9):                    # a painted medallion every so often
            for z in (-0.077, 0.077):
                disc(solid, v3(x, y, z), h * 0.52, TILE if y < 3.5 else hexc('#b5483b'), 12, v3(0, 0, 1 if z > 0 else -1))
                torus(solid, (x, y, z), h * 0.55, 0.008, BRASS, 12, 4, M=rot_x(math.pi / 2))
    box(wood, v3(0, 3.99, 0), (2.45, 0.035, 0.15), TEAK_D, ch=0.01)
    for sx in (-1, 1):
        spandrel(wood, sx * 1.93, 2.9, -sx, 0.78, 0.52)
        # between the beams, beside the plaque: waves cut in openwork
        box(wood, v3(sx * 1.16, 3.42, 0), (0.03, 0.33, 0.045), TEAK_D, ch=0.006)
        for row in range(3):
            for i in range(4 if row % 2 == 0 else 3):
                cx = sx * (1.27 + 0.165 * i + (0.08 if row % 2 else 0)); cy = 3.1 + 0.205 * row
                for q in (1.0, 0.55):
                    tube(wood, [v3(cx + math.cos(a) * q * 0.085, cy + math.sin(a) * q * 0.21, 0) for a in np.linspace(0, math.pi, 8)], [0.012] * 8, 4, [shade(TEAK, 1.1)] * 8, [Z3] * 8, cap=False)
    # the plaque: dark panel in a double frame, brass corners
    box(wood, v3(0, 3.42, 0), (1.08, 0.255, 0.075), (0.3, 0.2, 0.15), ch=0.01)
    for sy in (-1, 1):
        box(wood, v3(0, 3.42 + sy * 0.285, 0), (1.13, 0.035, 0.1), TEAK, ch=0.012)
    for sx in (-1, 1):
        box(wood, v3(sx * 1.1, 3.42, 0), (0.035, 0.29, 0.1), TEAK, ch=0.012)
        for sy in (-1, 1):
            for z in (-0.103, 0.103):
                box(solid, v3(sx * 1.08, 3.42 + sy * 0.265, z), (0.07, 0.055, 0.005), BRASS, ch=0.003)
    for sy in (-1, 1):
        for z in (-0.08, 0.08):
            box(solid, v3(0, 3.42 + sy * 0.235, z), (1.03, 0.006, 0.004), BRASS, ch=0)
    # ---- brackets and the roof
    for x in np.linspace(-2.1, 2.1, 7):
        bracket(wood, solid, x, 4.02, 0, 0.92)
    for z in (-0.33, 0.0, 0.33):
        box(wood, v3(0, 4.35, z), (2.75, 0.035, 0.04), TEAK, ch=0.008)
    tile_roof(solid, wood, 0, 4.36, 2.95, 1.08, 0.82, 0.34, waves=1.15)
    sphere(solid, v3(0, 5.55, 0), 0.13, BRASS, 14)             # the sun rises in the middle of the ridge
    for k in range(12):
        a = math.tau * k / 12
        d = v3(math.cos(a), math.sin(a), 0)
        cylinder(solid, v3(0, 5.55, 0) + d * 0.15, v3(0, 5.55, 0) + d * (0.25 if k % 2 else 0.21), 0.016, 0.003, 5, BRASS)
    lathe(solid, [(0.09, 5.34), (0.06, 5.38), (0.05, 5.43)], 12, TILE_HI)
    # ---- wings: rail, lattice, a little roof, a trough of flowers
    for sx in (-1, 1):
        a, b = sorted((sx * 2.28, sx * 3.6))
        for y, h in ((2.72, 0.07), (2.2, 0.05), (1.02, 0.045), (0.42, 0.045)):
            box(wood, v3((a + b) / 2, y, 0), ((b - a) / 2, h, 0.05), TEAK, ch=0.012)
        lattice(wood, a, b, 2.27, 2.63, 6, 2)
        lattice(wood, a, b, 0.48, 0.96, 6, 2)
        spandrel(wood, sx * 2.27, 2.15, sx, 0.36, 0.26); spandrel(wood, sx * 3.61, 2.15, -sx, 0.36, 0.26)
        for x in (sx * 2.62, sx * 3.17, sx * 3.72):
            bracket(wood, solid, x, 2.79, 0, 0.62)
        tile_roof(solid, wood, sx * 3.13, 3.02, 0.98, 0.66, 0.46, 0.17, ends=(sx < 0, sx > 0), waves=0.62, laps=3)
        box(rk, v3(sx * 2.93, 0.13, 0.0), (0.56, 0.24, 0.2), shade(STONE, 0.95), ch=0.03)
        box(rk, v3(sx * 2.93, 0.385, 0.0), (0.6, 0.03, 0.24), STONE, ch=0.015)
        lantern(solid, glow, v3(sx * 1.5, 2.9, 0), 0.19, 0.5)
        # brass bells under the corners of the big roof
        for z in (-1, 1):
            c = v3(sx * 2.98, 4.58, z * 1.1)
            cylinder(solid, c, c - UP * 0.12, 0.004, 0.004, 4, BRASS)
            lathe(solid, [(0.045, -0.24), (0.04, -0.2), (0.03, -0.14), (0.001, -0.12)], 10, BRASS, at=tuple(c))
    # ---- flowers: in both troughs, and a bougainvillea that has climbed the right wing on to its roof
    spots = [(v3(sx * rng.uniform(2.45, 3.42), 0.5, rng.uniform(-0.16, 0.16)), 0.2, FRANGIPANI if sx < 0 else BOUGAIN) for sx in (-1, 1) for _ in range(26)]
    way = [v3(3.4, 0.5, 0.05), v3(3.75, 1.2, 0.16), v3(3.62, 1.9, 0.18), v3(3.8, 2.6, 0.2), v3(3.9, 3.1, 0.4), v3(3.5, 3.55, 0.25), v3(2.9, 3.6, 0.1), v3(2.35, 3.75, 0.15)]
    tube(wood, way, [0.03, 0.028, 0.026, 0.024, 0.02, 0.016, 0.012, 0.006], 6, [TEAK_D] * 8, [Z3] * 8)
    for k in range(120):
        t = rng.random() ** 0.6 * 6.99
        i = int(t)
        spots.append((way[i] + (way[i + 1] - way[i]) * (t - i), 0.12 + 0.045 * t, BOUGAIN))
    vines = [(v3(sx * rng.uniform(2.4, 3.45), 0.46, rng.choice((-1, 1)) * 0.24), rng.uniform(0.3, 0.42)) for sx in (-1, 1) for _ in range(6)] + [(v3(rng.uniform(2.6, 4.0), 3.1, rng.choice((-1, 1)) * 0.66), rng.uniform(0.35, 0.6)) for _ in range(9)]
    bloom_on(bloom, rng, spots, vines)
    emit('trailGate', 'rock-lime', 0, rk, **HARD)
    emit('trailGate', 'tri-wood', 0, wood, **HARD)
    emit('trailGate', 'solid', 0, solid); emit('trailGate', 'glow', 0, glow); emit('trailGate', 'leaf-bloom', 0, bloom)
