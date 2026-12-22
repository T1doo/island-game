"""The old pier (老栈桥) and the fisherman's house at its foot.

pier       runs along +Z from the shore: deck top at y = 1.55, 3.2 m wide from z = -2 to 46, then a head of 7.4 x 6.9 m with
           an open shelter; benches at x = -2.75 / 2.75 (seat 0.45 above the deck), a ladder at x = 2.2, z = 52.98
fishHouse  floor at y = 0.36, 5 x 3.8 m, door towards +Z in the middle of the front, veranda 1.5 m deep before it
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, out
from scenery_camp import kettle, oil_lamp
from scenery_finery import hung_lamp
from scenery_tower import beam
from skit import BLUE, DARK, IRON, PAINT_WHITE, RED, ROPE, STONE, TEAL, WARM, WHITE, WOOD, WOOD_PALE, YELLOW, lathe, rope, sheet, sphere, torus

GREY = (0.86, 0.95, 1.0)         # timber that has stood in salt and sun: a cool tint on the brown of the photographed wood
GREY_D = (0.5, 0.52, 0.52)
CREAM = hexc('#efe4cb')
BRASS = hexc('#c9a14a')
ALGAE = hexc('#47543a')
SHELL = hexc('#cfc9ba')
SEA_BLUE = hexc('#7fa3ab')      # the house's boards
TRIM = hexc('#efe8d8')
DECK = 1.55
Z0 = [(0, 0)]


# ------------------------------------------------------------------ shared pieces
def pile(mb, x, z, top, rng, r=0.15, lean=(0.0, 0.0)):
    """A round pile from the sea bed: green and shelly round the water line, bleached above, its head cut askew."""
    ys = [-5.5, -1.2, -0.45, -0.1, 0.12, 0.3, 0.55, 1.2, top - 0.05, top]
    cols = [shade(ALGAE, 0.5), shade(ALGAE, 0.7), shade(ALGAE, 0.9), mix(SHELL, ALGAE, 0.45), mix(SHELL, GREY_D, 0.35), mix(ALGAE, GREY_D, 0.6), GREY_D, shade(GREY_D, 1.12), shade(GREY, 0.95), shade(GREY, 1.05)]
    pts = [v3(x + lean[0] * (top - y), y, z + lean[1] * (top - y)) for y in ys]
    k = rng.uniform(0.94, 1.06)
    tube(mb, pts, [r * 1.05 * k, r * 1.04 * k, r * 1.05 * k, r * 1.09 * k, r * 1.07 * k, r * k, r * 0.99 * k, r * 0.97 * k, r * 0.95 * k, r * 0.86 * k], 12, cols, Z0 * 10)


def wrap(solid, x, y, z, r, turns=5, col=ROPE):
    for k in range(turns):
        torus(solid, (x, y + 0.024 * k, z), r, 0.014, shade(col, 0.9 + 0.05 * (k % 3)), 12, 4)


def shingles(mb, face, course, width, rng, tone, lift=0.0, thick=0.011):
    """Covers a roof face with rows of cleft shingles. face: (eave left, eave right, ridge right, ridge left); the two ridge
    points may fall together (a hip end)."""
    a, b, c, d = (np.array(p, dtype=float) for p in face)
    along = norm(b - a)
    up = (c + d) / 2 - (a + b) / 2
    up = up - along * float(np.dot(up, along))
    H = float(np.linalg.norm(up)); up = up / H
    n = norm(np.cross(along, up))
    if n[1] < 0:
        n = -n
    rows = max(2, round(H / course))
    ch = H / rows
    for r in range(rows):
        t = (r + 0.5) / rows
        l, q = a + (d - a) * t, b + (c - b) * t
        L = float(np.linalg.norm(q - l))
        s = -rng.uniform(0, width * 0.6) if L > 1 else 0.0
        while s < L:
            w = rng.uniform(0.7, 1.25) * width
            s0, s1 = max(0.0, s), min(L, s + w)
            s += w
            if s1 - s0 < 0.03:
                continue
            p = l + along * (s0 + s1) / 2 - up * rng.uniform(0.0, 0.018) + n * (0.02 + lift)
            hw, hl, col = (s1 - s0) / 2 - 0.003, ch / 2 + 0.045, tone(rng, t)
            q = [p - along * hw - up * hl + n * (thick + hl * 0.06), p + along * hw - up * hl + n * (thick + hl * 0.06), p + along * hw + up * hl + n * (thick - hl * 0.06), p - along * hw + up * hl + n * (thick - hl * 0.06)]
            u0, g0 = rng.uniform(0, 9), rng.uniform(0, 9)
            low = [w - n * 0.024 for w in q]
            for quad, nn, tone_ in ((q, n, 1.0), ([low[0], low[1], q[1], q[0]], -up, 0.7), ([low[1], low[2], q[2], q[1]], along, 0.75), ([low[3], low[0], q[0], q[3]], -along, 0.75)):
                ids = [mb.add(w, nn, shade(col, tone_), (0, 0), (0, 0), (u0 + float(np.dot(w - p, along)), g0 + float(np.dot(w - p, up))), True) for w in quad]
                e0, e1 = quad[1] - quad[0], quad[2] - quad[0]
                mb.quad(*(ids if float(np.dot(np.cross(e0, e1), nn)) > 0 else ids[::-1]))


def cedar(rng, t):
    c = mix((0.9, 0.93, 0.95), (0.62, 0.6, 0.58), rng.random())
    if rng.random() < 0.1:
        c = mix(c, (0.62, 0.74, 0.5), 0.45)
    return shade(c, rng.uniform(0.86, 1.1))


def balustrade(mb, a, b, col, posts=(True, True)):
    """Turned balusters under a broad handrail; a, b on the floor."""
    a, b = np.array(a, float), np.array(b, float)
    beam(mb, a + UP * 0.9, b + UP * 0.9, 0.065, 0.025, col)
    beam(mb, a + UP * 0.84, b + UP * 0.84, 0.03, 0.035, shade(col, 0.86), ch=0)
    beam(mb, a + UP * 0.13, b + UP * 0.13, 0.03, 0.035, shade(col, 0.86), ch=0)
    n = max(2, round(float(np.linalg.norm(b - a)) / 0.17))
    for i in range(1, n):
        p = a + (b - a) * i / n
        lathe(mb, [(0.02, 0.15), (0.014, 0.25), (0.027, 0.46), (0.013, 0.72), (0.018, 0.81)], 6, shade(col, 0.93 + 0.08 * (i % 2)), at=tuple(p))
    for p, on in ((a, posts[0]), (b, posts[1])):
        if on:
            box(mb, p + UP * 0.5, (0.055, 0.5, 0.055), shade(col, 0.92))
            box(mb, p + UP * 1.02, (0.075, 0.02, 0.075), col)
            sphere(mb, p + UP * 1.08, 0.05, col, 9)


def float_ball(solid, p, r, col):
    sphere(solid, p, r, col, 12, squash=(1, 1.15, 1), col_top=shade(col, 1.12))
    torus(solid, p + UP * r * 1.12, r * 0.2, r * 0.07, IRON, 8, 4, M=rot_x(math.pi / 2))


def life_ring(solid, c, R, M):
    n = 24
    cols = [RED if (i // 3) % 2 == 0 else WHITE for i in range(n)]
    pts = [c + M @ v3(math.cos(i * math.tau / n) * R, math.sin(i * math.tau / n) * R, 0) for i in range(n + 1)]
    for i in range(n):
        cylinder(solid, pts[i], pts[i + 1], 0.055, 0.055, 10, cols[i], cap=False)
    for k in range(4):
        a = k * math.pi / 2 + 0.4
        q = [c + M @ v3(math.cos(a + t) * (R + 0.075), math.sin(a + t) * (R + 0.075) - (0.05 * math.sin(math.pi * t / 1.57)), 0.0) for t in np.linspace(0, 1.57, 6)]
        tube(solid, q, [0.008] * 6, 5, [ROPE] * 6, Z0 * 6)


def coil(solid, c, r, turns=5, col=ROPE):
    for k in range(turns):
        torus(solid, c + v3(0, 0.02 + 0.03 * k, 0), r - 0.012 * (k % 2) - 0.004 * k, 0.018, shade(col, 0.9 + 0.05 * (k % 3)), 20, 5)
    for k in range(3):
        torus(solid, c + v3(0, 0.02, 0), r - 0.04 - 0.036 * k, 0.018, shade(col, 0.84), 18, 5)


def crab_pot(planks, net, solid, c, M):
    at = lambda x, y, z: c + M @ v3(x, y, z)
    for z in (-0.3, 0, 0.3):
        pts = [at(math.cos(a) * 0.24, 0.02 + math.sin(a) * 0.34, z) for a in np.linspace(0, math.pi, 9)]
        tube(planks, pts, [0.012] * 9, 6, [WOOD_PALE] * 9, Z0 * 9)
        beam(planks, at(-0.25, 0.02, z), at(0.25, 0.02, z), 0.014, 0.014, WOOD_PALE)
    for a in (0, 0.6, 1.2, 1.9, 2.5, math.pi):
        p = v3(math.cos(a) * 0.24, 0.02 + math.sin(a) * 0.34, 0)
        beam(planks, at(p[0], p[1], -0.32), at(p[0], p[1], 0.32), 0.01, 0.008, WOOD_PALE, 0)
    sheet(net, lambda u, v: at(math.cos(math.pi * v) * 0.245, 0.02 + math.sin(math.pi * v) * 0.345, -0.3 + 0.6 * u), 6, 12, hexc('#3f6f6a'), uv=lambda u, v: (u * 11, v * 15))
    float_ball(solid, at(0.1, 0.45, 0.1), 0.07, RED)


# ------------------------------------------------------------------ the pier
def pier(emit):
    rng = random.Random(3)
    wood, solid, glow, net = MB(), MB(), MB(), MB()
    W, L, H0, H1, HX = 1.6, 46.0, 46.0, 52.9, 3.7

    def tone(lo=0.86, hi=1.1):
        c = mix(GREY, WARM, 0.35 * rng.random())
        return shade(c, rng.uniform(lo, hi))
    # ---- deck: every board a little different, now and then a new one
    z = -2.0
    while z < H0 - 0.05:
        w = rng.uniform(0.19, 0.25)
        fresh = rng.random() < 0.06
        box(wood, v3(rng.uniform(-0.025, 0.025), DECK - 0.03 + rng.uniform(-0.004, 0.0), z + w / 2), (W + rng.uniform(-0.03, 0.05), 0.03, w / 2 - 0.006), shade(WOOD_PALE, 0.98) if fresh else tone(), M=rot_y(rng.uniform(-0.006, 0.006)))
        z += w
    # the head: boards the other way, in three bays
    nx = 34
    for i in range(nx):
        x = -HX + 2 * HX * (i + 0.5) / nx
        cuts = [H0, H0 + (2.0 if i % 2 else 2.9), H1] if i % 3 else [H0, H0 + 4.4, H1]
        for a, b in zip(cuts, cuts[1:]):
            box(wood, v3(x, DECK - 0.03 + rng.uniform(-0.003, 0.0), (a + b) / 2), (HX / nx - 0.005, 0.03, (b - a) / 2 - 0.004), tone())
    for x, half in ((-1.25, 0.08), (0, 0.07), (1.25, 0.08)):                                                 # stringers
        for a in np.arange(-2.0, H0, 8.0):
            b = min(H0, a + 8.0)
            box(wood, v3(x, DECK - 0.2, (a + b) / 2), (half, 0.13, (b - a) / 2 - 0.004), shade(GREY_D, 0.86))
    # ---- a low kerb on blocks along both edges, with cleats to make fast to
    for sx in (-1, 1):
        for a in np.arange(1.0, H0 - 0.5, 5.0):
            b = min(H0 - 0.3, a + 5.0)
            beam(wood, v3(sx * 1.5, DECK + 0.15, a + 0.004), v3(sx * 1.5, DECK + 0.15, b - 0.004), 0.065, 0.05, tone(0.95, 1.08))
            for q in (a + 0.5, (a + b) / 2, b - 0.5):
                box(wood, v3(sx * 1.5, DECK + 0.05, q), (0.06, 0.05, 0.14), shade(GREY_D, 1.05))
    for x, z in ((1.5, 14.4), (-1.5, 27.6), (1.5, 38.8), (1.5, 41.6)):
        for s in (-1, 1):
            box(solid, v3(x, DECK + 0.225, z + s * 0.06), (0.018, 0.03, 0.018), IRON)
        cylinder(solid, v3(x, DECK + 0.26, z - 0.17), v3(x, DECK + 0.26, z + 0.17), 0.02, 0.02, 8, IRON)
    # ---- bents: two piles a side by side, a cap on each face, crossed braces, bolts
    k = 0
    z = 0.6
    lamps = {2: 1, 5: -1, 8: 1}
    while z < H0 - 1:
        tall = k % 2 == 0
        for sx in (-1, 1):
            lit = lamps.get(k) == sx
            top = DECK + (2.75 if lit else 0.92 + rng.uniform(-0.04, 0.05) if tall else -0.32)
            x = sx * (1.74 if tall or lit else 1.4)
            pile(wood, x, z, top, rng, 0.15 if not lit else 0.135)
            if tall:
                wrap(solid, x, DECK + 0.6, z, 0.152, 5)
                lathe(solid, [(0.137, top - 0.03), (0.152, top - 0.02), (0.15, top + 0.012), (0.1, top + 0.04), (0.001, top + 0.055)], 14, hexc('#5f7f78') if not lit else IRON, at=(x, 0, z))
            if lit:                                                                                      # a wrought bracket and a ship's lantern
                p = v3(x, top - 0.2, z)
                q = v3(x - sx * 0.62, top - 0.2, z)
                tube(solid, [p, p + v3(-sx * 0.2, 0.1, 0), p + v3(-sx * 0.45, 0.1, 0), q], [0.018, 0.017, 0.015, 0.012], 7, [IRON] * 4, Z0 * 4)
                tube(solid, [p - UP * 0.35, p + v3(-sx * 0.14, -0.22, 0), p + v3(-sx * 0.24, 0.07, 0)], [0.013] * 3, 6, [IRON] * 3, Z0 * 3)
                hung_lamp(solid, glow, q - UP * 0.38, 1.0, 0.07)
        for s in (-1, 1):
            box(wood, v3(0, DECK - 0.42, z + s * 0.17), (1.95, 0.1, 0.05), shade(GREY_D, 0.95))
            for sx in (-1, 1):
                cylinder(solid, v3(sx * (1.74 if tall else 1.4), DECK - 0.42, z + s * 0.215), v3(sx * (1.74 if tall else 1.4), DECK - 0.42, z + s * 0.245), 0.035, 0.03, 8, IRON)
        if z > 5:
            for s, a in ((1, -1), (-1, 1)):
                beam(wood, v3(a * 1.5, 0.15, z + s * 0.14), v3(-a * 1.5, DECK - 0.5, z + s * 0.14), 0.035, 0.075, shade(GREY_D, 0.9))
        z += 4.1
        k += 1
    # ---- the head: piles, beams, a white-capped fender row in front
    for x in (-3.5, 0, 3.5):
        for z in (46.4, 49.5, 52.6):
            corner = x != 0 and z != 49.5
            pile(wood, x, z, DECK - 0.3, rng, 0.17)
    for z in (46.4, 49.5, 52.6):
        box(wood, v3(0, DECK - 0.42, z), (HX, 0.12, 0.09), shade(GREY_D, 0.95))
    for x in np.linspace(-3.5, 3.5, 6):
        box(wood, v3(x, DECK - 0.19, 49.45), (0.06, 0.11, 3.4), shade(GREY_D, 0.88))
    for x in (-HX - 0.03, HX + 0.03):
        box(wood, v3(x, DECK - 0.12, (H0 + H1) / 2), (0.035, 0.14, (H1 - H0) / 2 + 0.03), tone())
    for z in (H1 + 0.03,):
        box(wood, v3(0, DECK - 0.12, z), (HX + 0.06, 0.14, 0.035), tone())
    for s in (-1, 1):
        box(wood, v3(s * (HX + W) / 2, DECK - 0.12, H0 - 0.03), ((HX - W) / 2, 0.14, 0.035), tone())
    for x in (-3.1, -1.0, 1.0):                                                                          # old tyres of rope as fenders
        torus(solid, v3(x, 0.95, H1 + 0.17), 0.2, 0.075, shade(ROPE, 0.72), 18, 8, M=rot_x(math.pi / 2))
        rope(solid, v3(x, 1.15, H1 + 0.17), v3(x, DECK, H1 + 0.07), 0, 0.012, 3, 5)
    # ladder down into the water: the rungs end 1.4 m under it
    lx, lz = 2.2, H1 + 0.08
    for s in (-0.26, 0.26):
        tube(solid, [v3(lx + s, -1.4, lz + 0.06), v3(lx + s, DECK + 0.75, lz + 0.06), v3(lx + s, DECK + 0.95, lz - 0.06), v3(lx + s, DECK + 0.93, lz - 0.32), v3(lx + s, DECK, lz - 0.4)], [0.024] * 5, 8, [hexc('#c8cdc9')] * 5, Z0 * 5)
    for i in range(10):
        cylinder(solid, v3(lx - 0.26, DECK - 0.1 - 0.3 * i, lz + 0.06), v3(lx + 0.26, DECK - 0.1 - 0.3 * i, lz + 0.06), 0.019, 0.019, 8, hexc('#b9bfbb'))
    # ---- the shelter: four posts on stone-grey shoes, curved braces, a hipped shingle roof with a lantern on top
    PX, PZ0, PZ1, EAVE = 3.05, 46.75, 51.75, DECK + 2.42
    mz = (PZ0 + PZ1) / 2
    for sx in (-1, 1):
        for z in (PZ0, mz, PZ1):
            box(solid, v3(sx * PX, (DECK + EAVE) / 2, z), (0.075, (EAVE - DECK) / 2, 0.075), shade(TRIM, 0.96))
            box(solid, v3(sx * PX, DECK + 0.12, z), (0.105, 0.12, 0.105), shade(TRIM, 0.9))
            box(solid, v3(sx * PX, EAVE - 0.34, z), (0.095, 0.02, 0.095), TRIM)
            for dx, dz in ((-sx, 0), (0, 1), (0, -1)):
                if (z == PZ0 and dz < 0) or (z == PZ1 and dz > 0) or (dx and z == mz):
                    continue
                pts = [v3(sx * PX + dx * r, EAVE - h, z + dz * r) for r, h in ((0.05, 0.62), (0.12, 0.38), (0.28, 0.17), (0.52, 0.07))]
                for a, b in zip(pts, pts[1:]):
                    beam(solid, a, b, 0.028, 0.04, TRIM, 0)
        box(solid, v3(sx * PX, EAVE + 0.02, mz), (0.07, 0.08, (PZ1 - PZ0) / 2 + 0.3), TRIM)
    for z in (PZ0, mz, PZ1):
        box(solid, v3(0, EAVE + 0.02, z), (PX + 0.3, 0.08, 0.06), shade(TRIM, 0.97))
    OX, OZ, RISE = PX + 0.62, (PZ1 - PZ0) / 2 + 0.62, 1.42
    e = EAVE + 0.02
    c = lambda sx, sz: v3(sx * OX, e, mz + sz * OZ)
    R0, R1 = v3(0, e + RISE, mz - 0.5), v3(0, e + RISE, mz + 0.5)
    faces = [(c(-1, 1), c(1, 1), R1, R1), (c(1, -1), c(-1, -1), R0, R0), (c(1, 1), c(1, -1), R0, R1), (c(-1, -1), c(-1, 1), R1, R0)]
    for f in faces:
        shingles(wood, f, 0.215, 0.17, rng, cedar, 0.03)
        a, b, q, p = f                                                                                      # a boarded ceiling under them
        n = norm(np.cross(b - a, p - a)); n = n if n[1] < 0 else -n
        for j in range(12):
            t0, t1 = j / 12, (j + 1) / 12
            ids = [solid.add(w, n, shade(TRIM, 0.9 + 0.05 * (j % 2)), (-1, 0), (0, 0), (float(np.dot(w, norm(b - a))) * 0 + j * 0.11 + g, float(np.dot(w, norm(b - a))))) for w, g in ((a + (p - a) * t0, 0), (b + (q - b) * t0, 0), (b + (q - b) * t1, 0.1), (a + (p - a) * t1, 0.1))]
            solid.quad(*(ids if np.dot(np.cross(np.array(solid.v[ids[1]]) - solid.v[ids[0]], np.array(solid.v[ids[2]]) - solid.v[ids[0]]), n) > 0 else ids[::-1]))
    for f in faces:                                                                                          # fascia and hips
        beam(solid, f[0] - UP * 0.02, f[1] - UP * 0.02, 0.022, 0.06, TRIM)
    for cx_, R in ((c(-1, 1), R1), (c(1, 1), R1), (c(1, -1), R0), (c(-1, -1), R0)):
        beam(wood, cx_ + UP * 0.05, R + UP * 0.08, 0.06, 0.022, shade(GREY_D, 1.1))
    beam(wood, R0 + UP * 0.09, R1 + UP * 0.09, 0.09, 0.03, shade(GREY_D, 1.15))
    # a small belfry with a glass lantern: the light the boats come home by; a brass fish turns above it
    t = e + RISE + 0.1
    box(solid, v3(0, t + 0.06, mz), (0.27, 0.07, 0.27), TRIM)
    for sx in (-1, 1):
        for sz in (-1, 1):
            box(solid, v3(sx * 0.2, t + 0.33, mz + sz * 0.2), (0.025, 0.21, 0.025), TRIM)
    lathe(glow, [(0.15, t + 0.14), (0.165, t + 0.3), (0.15, t + 0.5)], 12, hexc('#ffe2a0'), at=(0, 0, mz), cols=[hexc('#ffb85a'), hexc('#fff0c0'), hexc('#ffc060')])
    lathe(solid, [(0.4, t + 0.52), (0.41, t + 0.55), (0.22, t + 0.7), (0.08, t + 0.86), (0.05, t + 0.95), (0.001, t + 0.97)], 4, hexc('#5f7f78'), at=(0, 0, mz), M=None)
    cylinder(solid, v3(0, t + 0.9, mz), v3(0, t + 1.35, mz), 0.012, 0.01, 7, BRASS)
    body = [v3(-0.24, t + 1.36, mz), v3(-0.12, t + 1.4, mz), v3(0.04, t + 1.41, mz), v3(0.2, t + 1.37, mz), v3(0.3, t + 1.355, mz)]
    tube(solid, body, [0.012, 0.06, 0.075, 0.03, 0.012], 10, [BRASS] * 5, Z0 * 5, squash=[(1, 0.35)] * 5, start_normal=UP)
    for s in (-1, 1):
        beam(solid, v3(0.29, t + 1.355, mz), v3(0.42, t + 1.355 + s * 0.09, mz), 0.004, 0.03, BRASS, 0)
    # rails at the sides and beside the open front, benches along them
    for sx in (-1, 1):
        balustrade(solid, v3(sx * 3.5, DECK, 46.35), v3(sx * 3.5, DECK, 49.5), TRIM, (True, True))
        balustrade(solid, v3(sx * 3.5, DECK, 49.5), v3(sx * 3.5, DECK, 52.65), TRIM, (False, True))
        balustrade(solid, v3(sx * 3.5, DECK, 46.35), v3(sx * 1.95, DECK, 46.35), TRIM, (False, True))
        for z in (47.75, 50.6):
            for k, x in enumerate((2.56, 2.69, 2.82)):
                box(wood, v3(sx * x, DECK + 0.43, z), (0.058, 0.02, 0.92), shade(WARM, 0.96 + 0.05 * (k % 2)))
            for q in (-0.7, 0.7):
                box(solid, v3(sx * 2.69, DECK + 0.38, z + q), (0.18, 0.03, 0.04), TRIM)
                for x in (2.56, 2.82):
                    box(solid, v3(sx * x, DECK + 0.18, z + q), (0.028, 0.18, 0.035), TRIM)
    # under the roof: a hanging lamp, glass floats in nets; in the corners a pile of pots, a coil, fish boxes
    hung_lamp(solid, glow, v3(0, EAVE - 0.42, mz), 1.15, 0.12)
    for i, (x, col, r) in enumerate(((-2.2, TEAL, 0.09), (-1.75, YELLOW, 0.075), (-1.35, RED, 0.085), (1.3, BLUE, 0.09), (1.8, WHITE, 0.075), (2.25, TEAL, 0.085))):
        y = EAVE - 0.3 - 0.05 * (i % 3)
        cylinder(solid, v3(x, y, PZ1), v3(x, EAVE - 0.05, PZ1), 0.006, 0.006, 5, ROPE)
        float_ball(solid, v3(x, y - r, PZ1), r, col)
    crab_pot(wood, net, solid, v3(-2.95, DECK, 52.25), rot_y(1.5))
    crab_pot(wood, net, solid, v3(-2.1, DECK, 52.3), rot_y(1.7))
    crab_pot(wood, net, solid, v3(-2.6, DECK + 0.37, 52.27), rot_y(1.55))
    coil(solid, v3(-1.25, DECK, 52.35), 0.26, 6)
    for i, (y, a) in enumerate(((0.0, 0.05), (0.19, -0.08))):                                             # fish boxes, the upper one with the morning's catch
        o, M = v3(3.02, DECK + y, 52.2), rot_y(a)
        for s in (-1, 1):
            for h in (0.05, 0.13):
                box(wood, o + M @ v3(0, h, s * 0.17), (0.28, 0.035, 0.009), shade(BLUE if i else TEAL, 1.0))
            box(wood, o + M @ v3(s * 0.27, 0.09, 0), (0.009, 0.075, 0.165), shade(BLUE if i else TEAL, 0.92))
        box(wood, o + M @ v3(0, 0.012, 0), (0.28, 0.01, 0.17), shade(WOOD_PALE, 0.9))
        if i:
            for k in range(7):
                p = o + M @ v3(-0.2 + 0.067 * k, 0.15 + 0.012 * (k % 2), 0.0)
                d = M @ v3(0.02, 0.0, 1)
                fish = [p - d * 0.15, p - d * 0.07, p + d * 0.02, p + d * 0.1, p + d * 0.135, p + d * 0.17]
                fc = mix(hexc('#a9c0c6'), hexc('#e08a6a'), 0.8 if k % 3 == 0 else 0.0)
                tube(solid, fish, [0.012, 0.036, 0.04, 0.02, 0.01, 0.035], 8, [fc, fc, shade(fc, 1.1), fc, shade(fc, 0.9), shade(fc, 0.8)], Z0 * 6, squash=[(1, 0.6)] * 5 + [(1, 0.12)])
    # half-way along: a life ring on its board
    x, z = 1.74, 0.6 + 4.1 * 6
    box(solid, v3(x - 0.17, DECK + 1.25, z), (0.02, 0.39, 0.39), hexc('#2f6f78'))
    for q in (-1, 1):                                                                                     # its white frame
        box(solid, v3(x - 0.17, DECK + 1.25 + q * 0.4, z), (0.03, 0.03, 0.43), TRIM)
        box(solid, v3(x - 0.17, DECK + 1.25, z + q * 0.4), (0.03, 0.37, 0.03), TRIM)
    box(solid, v3(x - 0.1, DECK + 0.5, z), (0.045, 0.5, 0.045), TRIM)
    beam(wood, v3(x - 0.17, DECK + 1.71, z - 0.5), v3(x - 0.17, DECK + 1.71, z + 0.5), 0.09, 0.018, hexc('#5f7f78'))
    for q in (-1, 1):                                                                                     # one ring for the deck, one for boats
        life_ring(solid, v3(x - 0.17 + q * 0.07, DECK + 1.24, z), 0.29, rot_y(math.pi / 2))
    out(emit, 'pier', tri_planks=wood, solid=solid, net=net)
    emit('pier', 'glow', 0, glow)


# ------------------------------------------------------------------ the fisherman's house
def siding(mb, P, a0, a1, y0, y1, course, holes, tone, thick=0.016, slope=0.0, M=None):
    """Boards laid one over the other between a0(y) and a1(y); P(a, y, d) → point, d outwards. holes: (a, a, y, y)."""
    n = round((y1 - y0) / course)
    h = (y1 - y0) / n
    for k in range(n):
        ya, yb = y0 + k * h, y0 + (k + 1) * h
        ym = (ya + yb) / 2
        lo, hi = (f(ym) if callable(f) else f for f in (a0, a1))
        spans = [(lo, hi)]
        for x0, x1, q0, q1 in holes:
            if ym < q0 or ym > q1:
                continue
            spans = [s for a, b in spans for s in ((a, min(b, x0)), (max(a, x1), b)) if s[1] - s[0] > 0.03]
        for a, b in spans:
            u, w = P(b, ym, 0) - P(a, ym, 0), P(0, ym, 1) - P(0, ym, 0)
            u = norm(u)
            box(mb, P((a + b) / 2, ym, 0.0), ((b - a) / 2, h / 2 + 0.014, thick), tone(k), M=np.column_stack([u, UP, np.cross(u, UP)]) @ rot_x(0.13 * (1 if np.dot(np.cross(u, UP), w) > 0 else -1) * -1), ch=0)


def fish_house(emit):
    rng = random.Random(9)
    wall, wood, roof, solid, glow, rk, net, leaf = MB(), MB(), MB(), MB(), MB(), MB(), MB(), MB()
    F, HX, HZ, H = 0.36, 2.5, 1.9, 2.36
    TOP = F + H
    PD = 1.5                                     # depth of the veranda
    RISE = 1.35
    tone = lambda k=0: shade(mix(SEA_BLUE, hexc('#a9b7b2'), rng.random() * 0.35), rng.uniform(0.95, 1.04))
    pale = lambda k=0: shade(CREAM, rng.uniform(0.9, 1.02))
    # ---- foundation of field stone, floor boards
    for sz, z in ((-1, -HZ), (1, HZ + PD)):
        x = -HX - 0.08
        while x < HX:
            w = min(rng.uniform(0.3, 0.55), HX + 0.08 - x)
            box(rk, v3(x + w / 2, -0.1, z), (w / 2 - 0.008, 0.4, 0.13), shade(STONE, rng.uniform(0.85, 1.1)), M=rot_y(rng.uniform(-0.02, 0.02)), ch=0.03)
            x += w
    for x in (-HX, HX):
        z = -HZ + 0.12
        while z < HZ + PD - 0.1:
            w = min(rng.uniform(0.3, 0.55), HZ + PD - 0.1 - z)
            box(rk, v3(x, -0.1, z + w / 2), (0.13, 0.4, w / 2 - 0.008), shade(STONE, rng.uniform(0.85, 1.1)), ch=0.03)
            z += w
    n = 26
    for i in range(n):
        x = -HX + 2 * HX * (i + 0.5) / n
        box(wood, v3(x, F - 0.02, 0), (HX / n - 0.004, 0.02, HZ), shade(WARM, rng.uniform(0.85, 1.02)))
        box(wood, v3(x, F - 0.03, HZ + PD / 2 + 0.05), (HX / n - 0.005, 0.02, PD / 2 + 0.07), shade(GREY, rng.uniform(0.88, 1.06)))
    for k, w in ((0, 1.0), (1, 0.9)):                                                                     # two stone steps
        box(rk, v3(0, 0.12 * k - 0.1, HZ + PD + 0.55 - 0.3 * k), (w, 0.18, 0.2), shade(STONE, 1.05 - 0.05 * k), ch=0.025)
    # ---- walls: a door in the middle, a window on each side of it, one in each gable and at the back
    D = (-0.5, 0.5, F, F + 2.05)
    W1, W2 = (-1.85, -1.05, F + 0.9, F + 1.8), (1.05, 1.85, F + 0.9, F + 1.8)
    SIDE = (-0.45, 0.45, F + 0.9, F + 1.8)
    BACK = (0.35, 1.45, F + 1.05, F + 1.8)
    walls = [
        (lambda a, y, d: v3(a, y, HZ + 0.03 * d), -HX, HX, [D, W1, W2]),
        (lambda a, y, d: v3(a, y, -HZ - 0.03 * d), -HX, HX, [BACK]),
        (lambda a, y, d: v3(HX + 0.03 * d, y, a), -HZ, HZ, [SIDE]),
        (lambda a, y, d: v3(-HX - 0.03 * d, y, a), -HZ, HZ, [SIDE]),
    ]
    for P, a, b, holes in walls:
        siding(wall, P, a, b, F - 0.02, TOP, 0.16, holes, tone)
        siding(wall, lambda u, y, d, P=P: P(u, y, -2.4 - d), a + 0.05, b - 0.05, F, TOP, 0.2, holes, pale, 0.01)
    slope = RISE / (HZ + 0.02)
    for s in (-1, 1):                                                                                     # gable ends, with a round-headed vent
        P = lambda a, y, d, s=s: v3(s * (HX + 0.03 * d), y, a)
        siding(wall, P, lambda y: -(TOP + RISE - y) / slope, lambda y: (TOP + RISE - y) / slope, TOP, TOP + RISE - 0.03, 0.16, [], tone)
        siding(wall, lambda u, y, d, P=P: P(u, y, -2.4 - d), lambda y: -(TOP + RISE - y) / slope, lambda y: (TOP + RISE - y) / slope, TOP, TOP + RISE - 0.05, 0.2, [], pale, 0.01)
        run, turn = math.hypot(HZ + 0.02, RISE), math.atan(slope)
        for q in (-1, 1):                                                                                 # raking boards cover the stepped ends, inside and out
            c = v3(0, TOP + RISE / 2, q * (HZ + 0.02) / 2) - v3(0, math.cos(turn), q * math.sin(turn)) * 0.07
            box(solid, c + v3(s * (HX - 0.095), 0, 0), (0.014, 0.12, run / 2), shade(CREAM, 0.97), M=rot_x(q * turn), ch=0)
            box(solid, c + v3(s * (HX + 0.045), 0, 0), (0.014, 0.12, run / 2), TRIM, M=rot_x(q * turn), ch=0)
        for z in (-HZ, HZ):
            box(solid, v3(s * HX, (F + TOP) / 2, z), (0.075, H / 2 + 0.02, 0.075), TRIM)
        for k in range(5):
            box(solid, v3(s * (HX + 0.045), TOP + 0.36 + 0.075 * k, 0), (0.012, 0.024, 0.19 - 0.014 * max(0, k - 2) ** 2), shade(TRIM, 0.94), M=rot_z(-s * 0.5))
        box(solid, v3(s * (HX + 0.04), TOP + 0.29, 0), (0.022, 0.02, 0.25), TRIM)

    def frame(P, x0, x1, y0, y1, door=False):
        for a, b, c, d in ((x0 - 0.09, x0, y0 - (0 if door else 0.05), y1 + 0.09), (x1, x1 + 0.09, y0 - (0 if door else 0.05), y1 + 0.09), (x0 - 0.12, x1 + 0.12, y1, y1 + 0.1)) + (() if door else ((x0 - 0.13, x1 + 0.13, y0 - 0.07, y0),)):
            p, q = P(a, c, 1.3), P(b, d, -2.9)
            box(solid, (p + q) / 2, tuple(np.abs(p - q) / 2), TRIM, ch=0.006)
        if not door:
            mx, my = (x0 + x1) / 2, (y0 + y1) / 2
            for a, b, c, d in ((mx - 0.013, mx + 0.013, y0, y1), (x0, x1, my - 0.012, my + 0.012)):
                p, q = P(a, c, -0.4), P(b, d, -1.4)
                box(solid, (p + q) / 2, tuple(np.abs(p - q) / 2), TRIM, ch=0)

    def shutters(P, x0, x1, y0, y1, col):
        w = (x1 - x0) / 2 - 0.02
        for a in (x0 - 0.1 - w, x1 + 0.1):
            for k in range(4):
                p, q = P(a + w * k / 4 + 0.003, y0 - 0.03, 1.4), P(a + w * (k + 1) / 4 - 0.003, y1 + 0.03, 2.2)
                box(solid, (p + q) / 2, tuple(np.abs(p - q) / 2), shade(col, 0.94 + 0.08 * (k % 2)), ch=0.004)
            for y in (y0 + 0.12, y1 - 0.12):
                p, q = P(a + 0.02, y - 0.035, 2.1), P(a + w - 0.02, y + 0.035, 2.9)
                box(solid, (p + q) / 2, tuple(np.abs(p - q) / 2), shade(col, 0.86), ch=0.004)
    OCHRE = hexc('#d79a3c')
    frame(walls[0][0], *D, door=True)
    for w in (W1, W2):
        frame(walls[0][0], *w)
    frame(walls[1][0], *BACK)
    for i in (2, 3):
        frame(walls[i][0], *SIDE)
        shutters(walls[i][0], *SIDE, OCHRE)
    shutters(walls[1][0], *BACK, OCHRE)
    # the door stands open into the room
    M = rot_y(1.62)
    hinge = v3(-0.49, F, HZ - 0.06)
    for k in range(6):
        box(solid, hinge + M @ v3(0.08 + 0.158 * k, 1.01, 0), (0.077, 0.99, 0.018), shade(OCHRE, 0.94 + 0.07 * (k % 2)), M=M)
    for y in (0.35, 1.65):
        box(solid, hinge + M @ v3(0.475, y, 0.024), (0.46, 0.06, 0.012), shade(OCHRE, 0.82), M=M)
        box(solid, hinge + M @ v3(0.2, y, 0.04), (0.2, 0.018, 0.005), IRON, M=M, ch=0)
    torus(solid, hinge + M @ v3(0.86, 1.02, 0.045), 0.04, 0.008, BRASS, 12, 5, M=M @ rot_x(math.pi / 2))
    # ---- frame and roofs
    for z in (-HZ, HZ):
        box(solid, v3(0, TOP + 0.03, z), (HX + 0.1, 0.07, 0.08), TRIM)
    ez = HZ + 0.42
    ey = TOP + RISE - slope * ez + 0.1
    ry = TOP + RISE + 0.1
    ox = HX + 0.42
    back = (v3(ox, ey, -ez), v3(-ox, ey, -ez), v3(-ox, ry, 0), v3(ox, ry, 0))
    # the front slope runs on over the veranda at a gentler pitch
    fz, fy = HZ + PD + 0.35, 0.0
    kz = HZ - 0.1
    ky = ry - slope * kz
    fy = ky - (fz - kz) * 0.15
    front = (v3(-ox, ky, kz), v3(ox, ky, kz), v3(ox, ry, 0), v3(-ox, ry, 0))
    ver = (v3(-ox, fy, fz), v3(ox, fy, fz), v3(ox, ky + 0.015, kz), v3(-ox, ky + 0.015, kz))
    for f in (back, front, ver):
        shingles(roof, f, 0.2, 0.165, rng, cedar, 0.03)
        a, b, q, p = f
        nrm = norm(np.cross(b - a, p - a)); nrm = nrm if nrm[1] < 0 else -nrm
        m = 14
        for j in range(m):
            ids = [roof.add(w + nrm * 0.0, nrm, shade(CREAM, 0.84 + 0.06 * (j % 2)), (-1, 0), (0, 0), (j * 0.13 + g, float(w[0]))) for w, g in ((a + (p - a) * j / m, 0), (b + (q - b) * j / m, 0), (b + (q - b) * (j + 1) / m, 0.12), (a + (p - a) * (j + 1) / m, 0.12))]
            v = [np.array(roof.v[i]) for i in ids]
            roof.quad(*(ids if np.dot(np.cross(v[1] - v[0], v[2] - v[0]), nrm) > 0 else ids[::-1]))
    for s in (-1, 1):                                                                                     # barge boards, ridge
        for a, b in ((v3(s * ox, ey, -ez), v3(s * ox, ry, 0)), (v3(s * ox, ry, 0), v3(s * ox, ky, kz)), (v3(s * ox, ky, kz), v3(s * ox, fy, fz))):
            beam(solid, a + UP * 0.0, b + UP * 0.0, 0.022, 0.075, TRIM)
        box(roof, v3(0, ry + 0.06, s * 0.075), (ox + 0.02, 0.014, 0.1), shade(GREY_D, 1.12), M=rot_x(s * math.atan(slope)))
    beam(solid, v3(-ox, fy, fz), v3(ox, fy, fz), 0.022, 0.065, TRIM)
    beam(solid, v3(-ox, ey, -ez), v3(ox, ey, -ez), 0.022, 0.065, TRIM)
    for i in range(11):                                                                                   # rafters of the veranda
        x = -HX + 2 * HX * i / 10
        beam(solid, v3(x, fy - 0.05, fz - 0.06), v3(x, ky - 0.06, kz + 0.1), 0.025, 0.045, shade(TRIM, 0.95), 0)
    py = fy + 0.15 * (fz - (HZ + PD - 0.1)) - 0.13
    pz = HZ + PD - 0.1
    for x in (-HX + 0.08, -0.85, 0.85, HX - 0.08):
        box(solid, v3(x, (F + py) / 2, pz), (0.055, (py - F) / 2, 0.055), TRIM)
        box(solid, v3(x, F + 0.09, pz), (0.08, 0.09, 0.08), shade(TRIM, 0.94))
        for d in (-1, 1):
            if abs(x + d * 0.4) > HX or abs(x) < 1 and d * x < 0:
                continue
            for a, b in ((v3(x + d * 0.04, py - 0.5, pz), v3(x + d * 0.14, py - 0.2, pz)), (v3(x + d * 0.14, py - 0.2, pz), v3(x + d * 0.42, py - 0.06, pz))):
                beam(solid, a, b, 0.022, 0.035, TRIM, 0)
    box(solid, v3(0, py + 0.03, pz), (HX + 0.08, 0.06, 0.055), TRIM)
    for sx in (-1, 1):
        balustrade(solid, v3(sx * (HX - 0.08), F, pz), v3(sx * 0.85, F, pz), TRIM, (False, False))
        balustrade(solid, v3(sx * (HX - 0.08), F, HZ + 0.12), v3(sx * (HX - 0.08), F, pz), TRIM, (False, False))
    # stove pipe through the back slope
    cx, cz = -1.75, -1.05
    cy = ry - slope * abs(cz)
    lathe(solid, [(0.17, cy - 0.16), (0.16, cy + 0.1), (0.085, cy + 0.14), (0.082, cy + 1.0), (0.1, cy + 1.02), (0.1, cy + 1.06)], 14, shade(IRON, 1.25), at=(cx, 0, cz))
    lathe(solid, [(0.16, cy + 1.14), (0.17, cy + 1.16), (0.02, cy + 1.27), (0.001, cy + 1.28)], 14, shade(IRON, 1.15), at=(cx, 0, cz))
    for k in range(3):
        a = k * math.tau / 3
        cylinder(solid, v3(cx + math.cos(a) * 0.09, cy + 1.02, cz + math.sin(a) * 0.09), v3(cx + math.cos(a) * 0.12, cy + 1.17, cz + math.sin(a) * 0.12), 0.008, 0.008, 5, IRON)
    # ---- on the veranda: a net hung to dry with floats, a bench, oars on pegs, a life ring, lamps, flower boxes
    def drape(u, v):
        x = 0.98 + 1.4 * u
        sag = 0.12 * abs(math.sin(u * math.pi * 3))
        return v3(x, py - 0.02 - sag * (1 - v) - (0.62 + 0.12 * math.sin(u * 7)) * v, pz + 0.075 + 0.04 * math.sin(u * 19 + v * 3) * v)
    sheet(net, drape, 24, 10, hexc('#cdbb94'), uv=lambda u, v: (u * 26, v * 13))
    for u, col in ((0.0, RED), (0.33, WHITE), (0.66, TEAL), (1.0, YELLOW)):
        float_ball(solid, drape(u, 0) + v3(0, -0.07, 0.03), 0.06, col)
    for k in range(3):
        box(wood, v3(-1.45, F + 0.43, HZ + 0.28 + 0.115 * k), (0.72, 0.018, 0.052), shade(WARM, 0.95 + 0.06 * (k % 2)))
    for x in (-2.0, -0.9):
        box(wood, v3(x, F + 0.21, HZ + 0.39), (0.03, 0.21, 0.15), shade(WARM, 0.85))
    for w in (W1, W2):                                                                                    # flower boxes under the front windows
        mx = (w[0] + w[1]) / 2
        box(solid, v3(mx, w[2] - 0.17, HZ + 0.17), (0.44, 0.085, 0.09), OCHRE)
        for _ in range(46):
            p = v3(mx + rng.uniform(-0.4, 0.4), w[2] - 0.07 + rng.uniform(0, 0.16), HZ + 0.17 + rng.uniform(-0.09, 0.13))
            g = rng.random()
            if g < 0.55:
                d = norm(v3(rng.gauss(0, 1), rng.uniform(0.3, 1.2), rng.gauss(0, 1)))
                box(solid, p, (0.03, 0.004, 0.055), shade(hexc('#5f9440'), rng.uniform(0.8, 1.15)), M=rot_y(rng.uniform(0, 6)) @ rot_x(rng.uniform(-0.9, 0.5)), ch=0)
            else:
                sphere(solid, p + UP * 0.03, rng.uniform(0.022, 0.034), rng.choice([hexc('#e2574c'), hexc('#f3b5c0'), hexc('#fff1d8'), hexc('#e2574c')]), 6, squash=(1, 0.7, 1))
    life_ring(solid, v3(HX + 0.11, F + 1.35, 1.42), 0.24, rot_y(math.pi / 2))
    for i, y in enumerate((1.32, 1.48)):                                                                  # oars on the back wall
        beam(wood, v3(-2.25, F + y, -HZ - 0.1), v3(-0.25, F + y + 0.06, -HZ - 0.1), 0.02, 0.02, WOOD_PALE)
        beam(wood, v3(-2.2, F + y, -HZ - 0.1), v3(-1.7, F + y + 0.015, -HZ - 0.1), 0.008, 0.075, RED if i else TEAL)
        for x in (-1.5, -0.6):
            cylinder(solid, v3(x, F + y - 0.01, -HZ - 0.03), v3(x, F + y - 0.01, -HZ - 0.17), 0.012, 0.012, 6, IRON)
    hung_lamp(solid, glow, v3(0, py - 0.12, pz - 0.5), 0.95, 0.2)
    # ---- inside: a workbench at the back under the window, shelves, a stove, a bunk, nets on the wall, rug, lamp
    box(wood, v3(0.9, F + 0.84, -HZ + 0.42), (0.95, 0.03, 0.3), shade(WARM, 1.02))
    for x in (0.03, 1.77):
        for z in (-HZ + 0.18, -HZ + 0.66):
            box(wood, v3(x, F + 0.41, z), (0.035, 0.41, 0.035), shade(WARM, 0.82))
    box(wood, v3(0.9, F + 0.22, -HZ + 0.42), (0.88, 0.015, 0.26), shade(WARM, 0.9))
    coil(solid, v3(0.4, F + 0.235, -HZ + 0.42), 0.2, 5)
    box(solid, v3(0.3, F + 0.93, -HZ + 0.4), (0.17, 0.06, 0.1), hexc('#8a3b2c'))                         # tackle box, reels, a half-made fly
    box(solid, v3(0.3, F + 0.995, -HZ + 0.4), (0.05, 0.008, 0.012), BRASS)
    for i, (x, col) in enumerate(((0.72, TEAL), (0.88, RED), (1.04, YELLOW))):
        lathe(solid, [(0.001, F + 0.87), (0.045, F + 0.87), (0.045, F + 0.88), (0.02, F + 0.885), (0.02, F + 0.945), (0.045, F + 0.95), (0.045, F + 0.96), (0.001, F + 0.962)], 12, col, at=(x, 0, -HZ + 0.36 + 0.04 * (i % 2)))
    oil_lamp(solid, glow, v3(1.5, F + 0.87, -HZ + 0.4))
    for y in (1.55, 1.95):                                                                               # shelves over the stove side
        box(wood, v3(-0.75, F + y, -HZ + 0.18), (0.6, 0.014, 0.12), shade(WARM, 0.95))
        for x in (-1.25, -0.25):
            beam(wood, v3(x, F + y - 0.17, -HZ + 0.08), v3(x, F + y - 0.01, -HZ + 0.26), 0.012, 0.014, WARM, 0)
    for i in range(7):
        x, y = -1.22 + 0.155 * i, F + (1.565 if i % 2 else 1.965)
        c_ = [TEAL, CREAM, RED, hexc('#6f8a4a'), YELLOW, WHITE, BLUE][i]
        lathe(solid, [(0.001, y), (0.04, y), (0.048, y + 0.03), (0.046, y + 0.11), (0.03, y + 0.14), (0.033, y + 0.15), (0.033, y + 0.17), (0.001, y + 0.172)], 12, c_, at=(x, 0, -HZ + 0.17))
    lathe(solid, [(0.24, F + 0.1), (0.25, F + 0.13), (0.25, F + 0.66), (0.27, F + 0.68), (0.27, F + 0.71), (0.085, F + 0.72), (0.082, cy)], 16, shade(IRON, 1.1), at=(cx, 0, cz))
    for k in range(3):
        a = k * math.tau / 3 + 0.5
        cylinder(solid, v3(cx + math.cos(a) * 0.17, F, cz + math.sin(a) * 0.17), v3(cx + math.cos(a) * 0.19, F + 0.13, cz + math.sin(a) * 0.19), 0.02, 0.025, 7, IRON)
    box(glow, v3(cx, F + 0.35, cz + 0.243), (0.07, 0.05, 0.008), hexc('#ff9a3c'), ch=0)
    kettle(solid, v3(cx + 0.02, F + 0.71, cz + 0.1))
    bx, bz = 2.02, 0.55                                                                                  # bunk along the east wall
    box(wood, v3(bx, F + 0.3, bz), (0.42, 0.05, 0.98), shade(WARM, 0.9))
    for z in (-0.92, 0.92):
        for x in (-0.37, 0.37):
            box(wood, v3(bx + x, F + 0.29, bz + z), (0.035, 0.29, 0.035), WARM)
    box(solid, v3(bx, F + 0.42, bz), (0.38, 0.075, 0.93), CREAM, ch=0.05)
    box(solid, v3(bx, F + 0.445, bz - 0.22), (0.395, 0.075, 0.66), hexc('#3f6f86'), ch=0.05)
    for k in range(4):
        box(solid, v3(bx, F + 0.522, bz - 0.72 + 0.3 * k), (0.392, 0.004, 0.035), CREAM, ch=0)
    box(solid, v3(bx, F + 0.53, bz + 0.68), (0.28, 0.06, 0.17), WHITE, ch=0.045)

    def disc(u, v):
        a = v * math.tau
        return v3(-0.2 + math.cos(a) * u * 0.75, F + 0.008 + 0.004 * math.sin(u * 40), 0.35 + math.sin(a) * u * 0.62)
    sheet(solid, disc, 10, 32, lambda u, v: CREAM if int(u * 6) % 2 else hexc('#4d7f8a'), flat=True)
    hung_lamp(solid, glow, v3(-0.1, TOP - 0.1, 0.1), 0.9, 0.35)
    beam(wood, v3(-HX + 0.1, TOP + 0.2, 0.1), v3(HX - 0.1, TOP + 0.2, 0.1), 0.05, 0.07, shade(WARM, 0.85))
    for i in range(4):                                                                                   # rods in a rack by the door
        x = -2.3 + 0.12 * i
        cylinder(wood, v3(x, F, HZ - 0.32), v3(x + 0.03, F + 2.1 + 0.05 * i, HZ - 0.12), 0.013, 0.005, 6, WOOD_PALE if i % 2 else DARK)
        lathe(solid, [(0.02, 0.0), (0.035, 0.005), (0.035, 0.03), (0.02, 0.035)], 9, BRASS, at=(x + 0.035, F + 0.5, HZ - 0.27))
    box(wood, v3(-2.12, F + 1.3, HZ - 0.1), (0.28, 0.03, 0.05), WARM)
    emit('fishHouse', 'solid-cut', 0, wall, **HARD)
    emit('fishHouse', 'tri-wood-cut', 0, roof, **HARD)
    emit('fishHouse', 'rock', 0, rk, **HARD)
    out(emit, 'fishHouse', tri_planks=wood, solid=solid, net=net)
    emit('fishHouse', 'glow', 0, glow)
