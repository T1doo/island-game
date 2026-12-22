"""The stations of the little railway (src/world/rail/Stations.ts places them).

railHamlet, railTea, railSurf   a platform with its shelter. +Z looks at the track, X runs along it, z = 0 is the edge of the
           platform and y = 0 the top of the rails. Platform top at y = 0.36, `L` long and `D` deep (see STATIONS below).
railTower  the water tank on its legs, the engine side towards +Z, y = 0 on the ground. Its spout hangs at (0, 3.62, 1.02).
railSpout  the spout with its chain, hinge in the origin, pointing down along -Y (swung out towards +Z it reaches 1.75 m).
railCoal   the coal stage, open towards +Z, y = 0 on the ground.
railBell   the departure bell on its post; the bell itself is railBellCup, hanging from the origin; hook at (0, 2.02, 0.3).
railStamp  the date stamp of the ticket desk (loose, so that it can be pressed); y = 0 on the desk.
"""
import math
import random

import numpy as np
from buildings import bundles
import kit
from kit import MB, UP, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import out
from scenery_finery import hung_lamp
from scenery_tower import beam
from skit import DARK, IRON, PAINT_WHITE, ROPE, WARM, lathe, rope, sheet, sphere, torus
from wood_kit import shingles


def box(mb, center, half, col, M=None, ch=None, **more):
    """kit.box, but thin boards keep sharp edges: rounded ones are nearly four times the triangles, and nobody sees it."""
    kit.box(mb, center, half, col, M=M, ch=0 if ch is None and min(half) < 0.028 else ch, **more)


Z3 = (0.0, 0.0)
TOP, LOW = 0.36, -0.36
BRASS, COAL = hexc('#c9a14a'), hexc('#1b1b1e')
STONES = [(0.93, 0.9, 0.84), (0.84, 0.82, 0.78), (0.98, 0.95, 0.88), (0.78, 0.77, 0.74), (0.9, 0.86, 0.79)]

#             length depth  where one comes up from behind: (x, half width)   the paint, the trim
STATIONS = {
    'railHamlet': dict(L=17.0, D=2.98, gates=[(2.75, 1.0)], paint=hexc('#2f7f94'), trim=PAINT_WHITE, roof='shingle', hut=(-3.9, 5.6), seed=5),
    'railTea': dict(L=16.0, D=2.48, gates=[(6.6, 1.0)], paint=hexc('#5d7f45'), trim=hexc('#efe6cf'), roof='shingle', hut=(-3.4, 4.6), seed=9),
    'railSurf': dict(L=17.0, D=2.98, gates=[(3.55, 0.95)], paint=hexc('#e8795a'), trim=PAINT_WHITE, roof='thatch', hut=(-3.0, 5.6), seed=13),
}


def tint(rng, a=0.86, b=1.04):
    t = rng.uniform(a, b)
    return (t, 0.96 * t, 0.9 * t)


def platform(rng, wood, stone, solid, o):
    """A wall of dressed stone along the edge with a coping, boards behind it, a slatted skirt and steps at the back."""
    L, D = o['L'], o['D']
    x = -L / 2
    row = 0
    for y0, y1 in ((-0.78, -0.5), (-0.5, -0.24), (-0.24, 0.02), (0.02, 0.2)):
        x = -L / 2 - (0.3 if row % 2 else 0)
        while x < L / 2 - 0.01:
            w = rng.uniform(0.5, 0.95)
            a, b = max(-L / 2, x), min(L / 2, x + w)
            if L / 2 - b < 0.25:
                b = L / 2
            box(stone, v3((a + b) / 2, (y0 + y1) / 2, -0.24 + rng.uniform(-0.008, 0.012)), ((b - a) / 2 - 0.006, (y1 - y0) / 2 - 0.005, 0.16), rng.choice(STONES), ch=0.018)
            x = b if b == L / 2 else x + w
        row += 1
    x = -L / 2 - 0.04
    while x < L / 2 + 0.03:                                 # the coping, a white line along it
        w = rng.uniform(0.75, 1.15)
        b = min(L / 2 + 0.04, x + w)
        if L / 2 + 0.04 - b < 0.4:
            b = L / 2 + 0.04
        box(stone, v3((x + b) / 2, 0.28, -0.24), ((b - x) / 2 - 0.005, 0.08, 0.24), shade(rng.choice(STONES), 1.05), ch=0.022)
        box(solid, v3((x + b) / 2, 0.3605, -0.1), ((b - x) / 2 - 0.022, 0.0015, 0.035), shade(PAINT_WHITE, rng.uniform(0.84, 0.96)), ch=0)
        x = b
    n = round(L / 0.145)
    for i in range(n):                                      # boards from the coping to the back
        cx = -L / 2 + L * (i + 0.5) / n
        c = -0.5 - rng.choice((0.9, 1.3, 1.7)) if D > 1.6 else None
        for a, b in ((-0.49, c), (c, -D)):
            box(wood, v3(cx, TOP - 0.024 + rng.uniform(-0.002, 0.002), (a + b) / 2), (L / n / 2 - 0.004, 0.024, (a - b) / 2 - 0.002), tint(rng, 0.78, 1.0))
    for z in (-0.62, -D / 2 - 0.2, -D + 0.08):
        beam(wood, v3(-L / 2 + 0.03, 0.24, z), v3(L / 2 - 0.03, 0.24, z), 0.05, 0.07, DARK)
    m = round(L / 2.1)
    for i in range(m + 1):
        x = -L / 2 + 0.12 + (L - 0.24) * i / m
        cylinder(wood, v3(x, -1.5, -D + 0.12), v3(x, 0.3, -D + 0.12), 0.085, 0.08, 9, DARK)
    k = round(L / 0.3)
    for i in range(k):                                      # the skirt: slats with gaps
        x = -L / 2 + L * (i + 0.5) / k
        if any(abs(x - g) < h - 0.02 for g, h in o['gates']):
            continue
        box(wood, v3(x, -0.24, -D + 0.012), (0.1, 0.5, 0.012), shade(DARK, rng.uniform(1.0, 1.2)))
    for s in (-1, 1):
        for i in range(round((D - 0.5) / 0.3)):
            box(wood, v3(s * (L / 2 - 0.012), -0.24, -0.6 - 0.3 * i), (0.012, 0.5, 0.1), shade(DARK, rng.uniform(1.0, 1.2)))
    # railing round the back and the ends
    top = TOP + 0.98
    P = lambda x, z: v3(x, TOP, z)
    runs, at = [], -L / 2 + 0.06
    for g, h in sorted(o['gates']):
        runs.append((P(at, -D + 0.06), P(g - h, -D + 0.06)))
        at = g + h
    runs.append((P(at, -D + 0.06), P(L / 2 - 0.06, -D + 0.06)))
    for s in (-1, 1):
        runs.append((P(s * (L / 2 - 0.06), -D + 0.06), P(s * (L / 2 - 0.06), -0.62)))
    for a, b in runs:
        ln = float(np.linalg.norm(b - a))
        n = max(1, round(ln / 1.7))
        d = (b - a) / ln
        for i in range(n + 1):
            p = a + d * ln * i / n
            box(solid, p + UP * 0.51, (0.045, 0.51, 0.045), o['trim'])
            lathe(solid, [(0.056, 1.02), (0.062, 1.035), (0.03, 1.055), (0.036, 1.085), (0.03, 1.115), (0.001, 1.13)], 10, o['paint'], at=tuple(p))
        for y, hw, hh in ((0.95, 0.045, 0.022), (0.14, 0.022, 0.03)):
            beam(solid, a + UP * y, b + UP * y, hw, hh, o['trim'] if y < 0.5 else o['paint'])
        q = max(1, round(ln / 0.42))
        for i in range(q):                                  # crossed laths between the rails
            u, v = a + d * ln * i / q, a + d * ln * (i + 1) / q
            for e, (f, g) in ((-0.008, (0.16, 0.93)), (0.008, (0.93, 0.16))):
                side = np.cross(UP, d) * e
                beam(solid, u + UP * f + side, v + UP * g + side, 0.007, 0.014, shade(o['trim'], 0.95), ch=0)
    if not o.get('level'):
        for g, h in o['gates']:                             # two steps down to the ground
            for j in range(2):
                y, z = TOP - 0.24 * (j + 1), -D - 0.16 - 0.32 * j
                box(wood, v3(g, y - 0.025, z), (h, 0.025, 0.165), tint(rng))
                box(wood, v3(g, y - 0.17, z + 0.15), (h - 0.03, 0.12, 0.012), DARK)
            for s in (-1, 1):
                beam(wood, v3(g + s * (h - 0.05), 0.2, -D + 0.02), v3(g + s * (h - 0.05), -0.5, -D - 0.75), 0.035, 0.12, DARK)


def bench(wood, solid, x, z, back=True, w=0.78, paint=IRON, face=1):
    """Slatted bench with cast-iron ends, seat 0.45 high."""
    for i in range(4):
        box(wood, v3(x, TOP + 0.44, z + face * (0.17 - 0.105 * i)), (w, 0.014, 0.045), WARM)
    for i in range(3 if back else 0):
        box(wood, v3(x, TOP + 0.6 + 0.12 * i, z - face * (0.225 + 0.03 * i)), (w, 0.05, 0.013), WARM, M=rot_x(-face * 0.22))
    for s in (-1, 0, 1):
        X = x + s * (w - 0.1)
        tube(solid, [v3(X, TOP, z + face * 0.22), v3(X, TOP + 0.2, z + face * 0.16), v3(X, TOP + 0.41, z + face * 0.2), v3(X, TOP + 0.42, z - face * 0.16), v3(X, TOP + 0.6, z - face * 0.245), v3(X, TOP + 0.9, z - face * 0.32)], [0.02, 0.016, 0.018, 0.016, 0.016, 0.012], 7, [paint] * 6, [Z3] * 6)
        tube(solid, [v3(X, TOP, z - face * 0.26), v3(X, TOP + 0.18, z - face * 0.16), v3(X, TOP + 0.41, z - face * 0.17)], [0.02, 0.016, 0.016], 7, [paint] * 3, [Z3] * 3)
        if s:
            tube(solid, [v3(X, TOP + 0.42, z + face * 0.2), v3(X, TOP + 0.62, z + face * 0.22), v3(X, TOP + 0.65, z + face * 0.12), v3(X, TOP + 0.64, z - face * 0.24)], [0.012, 0.012, 0.014, 0.012], 7, [paint] * 4, [Z3] * 4)


def valance(solid, a, b, o, drop=0.2):
    """The row of pointed boards under the edge of a station roof, in two colours."""
    ln = float(np.linalg.norm(b - a))
    n = round(ln / 0.105)
    d = (b - a) / ln
    nn = norm(np.cross(d, UP))
    for i in range(n):
        c = o['trim'] if i % 2 else o['paint']
        u, v = a + d * (ln * i / n + 0.003), a + d * (ln * (i + 1) / n - 0.003)
        m = (u + v) / 2
        for f in (1, -1):
            e = nn * 0.008 * f
            p = [u + e, v + e, v - UP * drop * 0.62 + e, m - UP * drop + e, u - UP * drop * 0.62 + e]
            ids = [solid.add(q, nn * f, shade(c, 1 if f > 0 else 0.7)) for q in p]
            for k in range(1, 4):
                solid.tri(*((ids[0], ids[k], ids[k + 1]) if f < 0 else (ids[0], ids[k + 1], ids[k])))


def shelter(rng, wood, stone, solid, thatch, glow, o):
    """Open to the track: a gabled roof on turned posts, a boarded wall behind, iron brackets under the eaves."""
    cx, W = o['hut']
    D = o['D']
    zf, zb = -1.05, -D + 0.14
    up = 0.45                                               # nobody may knock their head on the eaves, not even in the door of a carriage
    eave, fall = TOP + 2.5 + up, 0.72
    zc, half = (zf + zb) / 2, (zf - zb) / 2
    X = [cx - W / 2, cx, cx + W / 2]
    for x in X:
        for z in (zf, zb):
            box(solid, v3(x, TOP + 0.16, z), (0.09, 0.16, 0.09), o['paint'])
            lathe(solid, [(0.075, 0.32), (0.08, 0.36), (0.055, 0.42), (0.062, 0.9), (0.055, 1.7 + up), (0.05, 1.95 + up), (0.075, 2.0 + up), (0.075, 2.04 + up), (0.06, 2.08 + up)], 12, o['trim'], at=(x, TOP, z))
            box(solid, v3(x, TOP + 2.2 + up, z), (0.066, 0.13, 0.066), o['trim'])
    for z in (zf, zb):
        beam(solid, v3(X[0] - 0.35, eave - 0.13, z), v3(X[2] + 0.35, eave - 0.13, z), 0.055, 0.07, o['trim'])
    for x in X:
        beam(solid, v3(x, eave - 0.12, zf), v3(x, eave - 0.12, zb), 0.045, 0.06, o['trim'])
        # a scroll of iron in every corner
        for dx in ((1,) if x == X[0] else (-1,) if x == X[2] else (-1, 1)):
            for z in (zf, zb):
                pts = [v3(x + dx * (0.05 + 0.5 * math.sin(a)), eave - 0.62 + 0.5 * (1 - math.cos(a)), z) for a in np.linspace(0, math.pi / 2, 7)]
                tube(solid, pts, [0.016] * 7, 6, [o['paint']] * 7, [Z3] * 7)
                torus(solid, (x + dx * 0.17, eave - 0.27, z), 0.09, 0.011, o['paint'], 12, 5, M=rot_x(math.pi / 2))
    # the wall behind: boards with battens, a window hatch
    n = round(W / 0.16)
    for i in range(n):
        x = X[0] + W * (i + 0.5) / n
        box(solid, v3(x, TOP + 1.2 + up / 2, zb), (W / n / 2 - 0.003, 1.2 + up / 2, 0.014), shade(o['trim'], rng.uniform(0.9, 0.99)))
    for y in (0.1, 0.95, 2.3 + up):
        box(solid, v3(cx, TOP + y, zb + 0.026), (W / 2, 0.045, 0.012), o['paint'])
    for y in (0.06, 0.95, 2.3 + up):                             # and outside: painted to the height of the railing, with a poster frame
        box(solid, v3(cx, TOP + y, zb - 0.022), (W / 2, 0.045, 0.01), o['paint'])
    box(solid, v3(cx, TOP + 0.5, zb - 0.016), (W / 2, 0.42, 0.003), o['paint'], ch=0)
    for i in range(n):                                      # panelling up to the seat backs
        box(solid, v3(X[0] + W * (i + 0.5) / n, TOP + 0.52, zb + 0.019), (W / n / 2 - 0.005, 0.38, 0.006), shade(o['paint'], rng.uniform(0.92, 1.04)))
    # the roof
    over, RX = 0.62, W / 2 + 0.45
    ridge = eave + fall * half
    for s in (1, -1):
        surf = lambda u, t, s=s: v3(cx + u, ridge - fall * (half + over) * t, zc + s * (half + over) * t)
        nn = norm(np.cross(surf(1, 0) - surf(0, 0), surf(0, 1) - surf(0, 0)))
        nn = nn if nn[1] > 0 else -nn
        for i in range(8):                                  # the boards under it
            t0, t1 = i / 8, (i + 1) / 8
            a, b = surf(0, t0), surf(0, t1)
            d = norm(b - a)
            box(wood, (a + b) / 2, (RX, 0.012, float(np.linalg.norm(b - a)) / 2 - 0.003), tint(rng, 0.85, 1.0), M=np.column_stack([v3(s, 0, 0), nn, d]) if np.dot(np.cross(v3(s, 0, 0), nn), d) > 0 else np.column_stack([v3(-s, 0, 0), nn, d]))
        if o['roof'] == 'shingle':
            shingles(wood, rng, surf, -RX, RX, 9, tone=(0.6, 0.95), moss=0.45 if o['seed'] == 9 else 0.12)
        else:
            top = surf(0, 0) + nn * 0.02
            down = norm(surf(0, 1) - surf(0, 0))
            along = v3(1, 0, 0)
            bundles(thatch, rng, top, along, down, nn, float(np.linalg.norm(surf(0, 1) - surf(0, 0))) + 0.06, 5, lambda q: RX + 0.05, 0.13)
        e = surf(0, 1) - UP * 0.03
        box(solid, e, (RX, 0.05, 0.014), o['trim'])
        valance(solid, v3(cx - RX, e[1] - 0.03, e[2] + s * 0.012), v3(cx + RX, e[1] - 0.03, e[2] + s * 0.012), o)
        for x in (-RX, RX):                                 # barge boards along the gables
            beam(solid, surf(x, -0.02) + UP * 0.0, surf(x, 1.02), 0.016, 0.09, o['trim'])
    if o['roof'] == 'shingle':
        for i in range(9):
            x = cx - RX + 2 * RX * (i + 0.5) / 9
            for s in (1, -1):
                box(wood, v3(x, ridge + 0.055, zc + s * 0.07), (RX / 9 + 0.01, 0.012, 0.085), tint(rng, 0.7, 0.95), M=rot_x(s * 0.62))
    else:
        for i in range(12):
            x = cx - RX + 2 * RX * (i + 0.5) / 12
            box(thatch, v3(x, ridge + 0.1, zc), (RX / 12 + 0.01, 0.07, 0.2), shade((1, 1, 1), rng.uniform(0.86, 1.0)))
            for s in (1, -1):
                cylinder(wood, v3(x, ridge + 0.05, zc + s * 0.27), v3(x + 0.2, ridge + 0.2, zc - s * 0.06), 0.014, 0.012, 5, DARK)
    for x in (cx - RX + 0.02, cx + RX - 0.02):              # sunburst in the gables, a finial above
        for k in range(7):
            a = math.pi * (k + 0.5) / 7
            r = min((ridge - 0.08 - eave) / max(0.2, math.sin(a) + abs(math.cos(a)) * fall), 1.1)
            beam(solid, v3(x, eave + 0.02, zc), v3(x, eave + 0.02 + math.sin(a) * r * 0.93, zc + math.cos(a) * r * 0.93), 0.012, 0.03, o['paint'] if k % 2 else o['trim'])
        beam(solid, v3(x, eave - 0.02, zc - half - 0.05), v3(x, eave - 0.02, zc + half + 0.05), 0.014, 0.05, o['trim'])
        lathe(solid, [(0.03, 0.0), (0.03, 0.12), (0.055, 0.15), (0.03, 0.18), (0.045, 0.25), (0.012, 0.36), (0.001, 0.42)], 9, o['paint'], at=(x, ridge + 0.06, zc))
    hung_lamp(solid, glow, v3(cx + 0.02, eave - 0.42, zc), 1.15, 0.12)


def flower_box(rng, wood, solid, x, z, w=0.42):
    box(wood, v3(x, TOP + 0.17, z), (w, 0.17, 0.15), WARM)
    box(solid, v3(x, TOP + 0.33, z), (w - 0.03, 0.012, 0.12), hexc('#3b2a1f'))
    bloom = [hexc('#e4572e'), hexc('#f5b83d'), hexc('#e56b9f'), hexc('#f3efe6')]
    for i in range(34):
        p = v3(x + rng.uniform(-w + 0.06, w - 0.06), TOP + 0.34, z + rng.uniform(-0.1, 0.1))
        h, a = rng.uniform(0.09, 0.24), rng.uniform(0, math.tau)
        lean = v3(math.cos(a), 0, math.sin(a)) * rng.uniform(0.02, 0.1)
        q = p + UP * h + lean
        cylinder(solid, p, q, 0.005, 0.004, 4, hexc('#4c7a33'), cap=False)
        for k in range(3):                                  # leaves up the stem
            b = a + k * 2.2
            r = p + (q - p) * (0.3 + 0.22 * k)
            t = r + v3(math.cos(b), 0.35, math.sin(b)) * 0.07
            side = v3(-math.sin(b), 0, math.cos(b)) * 0.02
            for f in (1, -1):
                ids = [solid.add(v, UP * f, shade(hexc('#5f9440'), rng.uniform(0.8, 1.1))) for v in (r, (r + t) / 2 + side, t, (r + t) / 2 - side)]
                solid.quad(*(ids if f < 0 else ids[::-1]))
        if i % 2 == 0:
            c = rng.choice(bloom)
            for k in range(6):
                b = k * math.tau / 6 + a
                o = q + v3(math.cos(b), 0.12, math.sin(b)) * 0.034
                side = v3(-math.sin(b), 0, math.cos(b)) * 0.016
                for f in (1, -1):
                    ids = [solid.add(v, UP * f, shade(c, 1 if f > 0 else 0.75)) for v in (q, (q + o) / 2 + side, o, (q + o) / 2 - side)]
                    solid.quad(*(ids if f < 0 else ids[::-1]))
            sphere(solid, q + UP * 0.006, 0.01, hexc('#f0c93a'), 5)


def name_board(wood, solid, x, z, o):
    """The board with the station's name; the letters are put on by the game at (x, 1.62 + 0.36, z + 0.035)."""
    for s in (-1, 1):
        box(solid, v3(x + s * 1.02, TOP + 0.98, z), (0.05, 0.98, 0.05), o['trim'])
        lathe(solid, [(0.065, 1.96), (0.07, 1.985), (0.03, 2.01), (0.04, 2.05), (0.001, 2.1)], 10, o['paint'], at=(x + s * 1.02, TOP, z))
    box(solid, v3(x, TOP + 1.62, z), (0.97, 0.27, 0.018), o['paint'])
    for y in (1.35, 1.89):
        box(solid, v3(x, TOP + y, z), (0.99, 0.03, 0.03), o['trim'])
    for s in (-1, 1):
        box(solid, v3(x + s * 0.965, TOP + 1.62, z), (0.025, 0.27, 0.028), o['trim'])


def trunk(solid, wood, x, z, size, yaw, col, y=TOP):
    """A travelling trunk with leather bands."""
    M = rot_y(yaw)
    c = v3(x, y + size[1], z)
    box(solid, c, size, col, M=M)
    for s in (-0.62, 0.62):
        box(solid, c + M @ v3(s * size[0], 0, 0), (0.022, size[1] + 0.006, size[2] + 0.006), hexc('#6b4226'), M=M)
        box(solid, c + M @ v3(s * size[0], size[1] * 0.45, size[2] + 0.01), (0.018, 0.022, 0.005), BRASS, M=M)
    for a in (-1, 1):
        for b in (-1, 1):
            for d in (-1, 1):
                box(solid, c + M @ v3(a * size[0], b * size[1], d * size[2]), (0.03, 0.03, 0.03), BRASS, M=M)
    tube(solid, [c + M @ v3(t, size[1] + 0.045 * math.sin(math.pi * (t + 0.09) / 0.18), 0) for t in np.linspace(-0.09, 0.09, 7)], [0.011] * 7, 6, [hexc('#4a2d1b')] * 7, [Z3] * 7)


def trolley(rng, wood, solid, x, z, yaw):
    """The porter's trolley with trunks on it."""
    M = rot_y(yaw)
    at = lambda a, b, c: v3(x, TOP, z) + M @ v3(a, b, c)
    for i in range(5):
        box(wood, at(0, 0.36, -0.24 + 0.12 * i), (0.62, 0.016, 0.054), tint(rng), M=M)
    for s in (-1, 1):
        beam(wood, at(-0.62, 0.32, s * 0.24), at(0.62, 0.32, s * 0.24), 0.025, 0.03, DARK)
        for q in (-0.4, 0.4):
            W = M @ rot_x(math.pi / 2)
            torus(solid, at(q, 0.16, s * 0.3), 0.145, 0.016, IRON, 18, 6, M=W)
            for k in range(6):
                a = k * math.pi / 3
                cylinder(solid, at(q, 0.16, s * 0.3), at(q + math.cos(a) * 0.14, 0.16 + math.sin(a) * 0.14, s * 0.3), 0.008, 0.008, 4, IRON, cap=False)
            sphere(solid, at(q, 0.16, s * 0.3), 0.03, IRON, 8)
    for q in (-0.4, 0.4):
        cylinder(solid, at(q, 0.16, -0.31), at(q, 0.16, 0.31), 0.012, 0.012, 6, IRON)
    tube(solid, [at(0.62, 0.34, -0.2), at(0.72, 0.95, -0.2), at(0.72, 0.98, 0), at(0.72, 0.95, 0.2), at(0.62, 0.34, 0.2)], [0.014] * 5, 7, [IRON] * 5, [Z3] * 5)
    p = at(-0.2, 0, 0.02); trunk(solid, wood, p[0], p[2], (0.33, 0.14, 0.2), yaw + 0.04, hexc('#8c5a34'), TOP + 0.378)
    p = at(-0.22, 0, 0.0); trunk(solid, wood, p[0], p[2], (0.25, 0.09, 0.16), yaw - 0.12, hexc('#3f6b62'), TOP + 0.66)
    p = at(0.33, 0, -0.03); trunk(solid, wood, p[0], p[2], (0.15, 0.17, 0.12), yaw + 0.3, hexc('#a5452f'), TOP + 0.378)


def ticket_desk(wood, solid, x, z, o):
    """A desk against the back wall with a rack of tickets; the date stamp stands on it at (x + 0.32, 0.36 + 0.98, z + 0.12)."""
    for sx in (-1, 1):
        for sz in (-1, 1):
            lathe(wood, [(0.028, 0.0), (0.035, 0.05), (0.024, 0.1), (0.032, 0.5), (0.026, 0.8), (0.035, 0.86)], 9, DARK, at=(x + sx * 0.52, TOP, z + sz * 0.2))
    box(wood, v3(x, TOP + 0.9, z), (0.58, 0.055, 0.25), DARK)
    box(wood, v3(x, TOP + 0.967, z + 0.01), (0.62, 0.014, 0.29), WARM)
    box(wood, v3(x, TOP + 0.3, z), (0.5, 0.012, 0.19), WARM)
    box(solid, v3(x + 0.05, TOP + 0.9, z + 0.253), (0.16, 0.035, 0.006), shade(BRASS, 0.8)); sphere(solid, v3(x + 0.05, TOP + 0.9, z + 0.27), 0.014, BRASS, 7)
    box(wood, v3(x - 0.18, TOP + 1.28, z - 0.2), (0.38, 0.29, 0.02), DARK)         # the rack
    cols = [hexc('#f3e4b8'), hexc('#e6a79a'), hexc('#a9cdb6'), hexc('#a8c4de')]
    for r in range(3):
        box(wood, v3(x - 0.18, TOP + 1.07 + 0.18 * r, z - 0.155), (0.37, 0.01, 0.035), WARM); box(wood, v3(x - 0.18, TOP + 1.1 + 0.18 * r, z - 0.125), (0.37, 0.018, 0.005), WARM)
        for i in range(8):
            for k in range(2):
                box(solid, v3(x - 0.18 - 0.31 + 0.0886 * i, TOP + 1.135 + 0.18 * r, z - 0.17 + 0.014 * k), (0.034, 0.055, 0.003), shade(cols[(i + r) % 4], 1 - 0.1 * k), M=rot_x(-0.1), ch=0)
    box(solid, v3(x + 0.32, TOP + 0.986, z + 0.03), (0.085, 0.007, 0.06), hexc('#3a2430')); box(solid, v3(x + 0.32, TOP + 0.99, z + 0.03), (0.07, 0.006, 0.046), hexc('#7d2036'), ch=0)
    for i, a in enumerate((0.1, -0.06, 0.02)):
        box(solid, v3(x + 0.0, TOP + 0.983 + 0.004 * i, z + 0.1), (0.05, 0.002, 0.075), cols[i], M=rot_y(a), ch=0)


def lamp(solid, glow, x, z, o):
    """Iron lamp post, the light at (x, 0.36 + 2.62, z)."""
    lathe(solid, [(0.13, 0.0), (0.13, 0.05), (0.085, 0.09), (0.095, 0.3), (0.06, 0.36), (0.066, 0.42), (0.04, 0.5), (0.034, 1.5), (0.05, 1.53), (0.05, 1.57), (0.032, 1.6), (0.028, 2.3), (0.05, 2.34), (0.03, 2.38), (0.03, 2.44), (0.1, 2.48), (0.001, 2.482)], 12, o['paint'], at=(x, TOP, z))
    cylinder(solid, v3(x - 0.26, TOP + 2.12, z), v3(x + 0.26, TOP + 2.12, z), 0.014, 0.014, 7, o['paint'])
    for s in (-1, 1):
        sphere(solid, v3(x + s * 0.27, TOP + 2.12, z), 0.024, o['paint'], 7)
    hung_lamp(solid, glow, v3(x, TOP + 2.66, z), 1.25, 0)


def station(emit, name, o):
    rng = random.Random(o['seed'])
    wood, stone, solid, glow, thatch = MB(), MB(), MB(), MB(), MB()
    L, D = o['L'], o['D']
    platform(rng, wood, stone, solid, o)
    shelter(rng, wood, stone, solid, thatch, glow, o)
    cx, W = o['hut']
    zb = -D + 0.14
    bench(wood, solid, cx + W * 0.25, zb + 0.42, paint=o['paint'])
    if name != 'railHamlet':
        bench(wood, solid, cx - W * 0.25, zb + 0.42, paint=o['paint'])
    else:
        ticket_desk(wood, solid, cx - W * 0.25, zb + 0.32, o)
    gx = o['gates'][0][0]
    tea = name == 'railTea'
    name_board(wood, solid, cx + W / 2 + (1.5 if tea else 1.75), -D + 0.3, o)
    far = 4.2 if tea else L / 2 - 1.6
    bench(wood, solid, far - 0.2, -D + 0.5, paint=o['paint'])
    for x in (-L / 2 + 0.45, 5.3 if tea else L / 2 - 0.45):
        lamp(solid, glow, x, -D + 0.42, o)
    flower_box(rng, wood, solid, -L / 2 + 1.35, -D + 0.33)
    flower_box(rng, wood, solid, far - 1.65, -D + 0.33)
    if name == 'railHamlet':
        trolley(rng, wood, solid, 5.0, -1.55, 0.25)
    if tea:                                   # chests of tea ready for the train
        for x, y, a in ((6.0, 0, 0.1), (6.62, 0, -0.08), (6.3, 0.46, 0.2)):
            M = rot_y(a)
            c = v3(x - 12.9, TOP + 0.23 + y, -0.95)
            box(wood, c, (0.28, 0.23, 0.24), WARM, M=M)
            for s in (-1, 1):
                for q in (-1, 1):
                    box(solid, c + M @ v3(s * 0.28, 0, q * 0.24), (0.012, 0.235, 0.012), IRON, M=M)
            box(solid, c + M @ v3(0, 0.0, 0.243), (0.14, 0.12, 0.002), hexc('#efe2c0'), M=M, ch=0)
            box(solid, c + M @ v3(0, 0.0, 0.246), (0.07, 0.07, 0.001), hexc('#b8402e'), M=M @ rot_z(math.pi / 4), ch=0)
    if name == 'railSurf':                                  # boards that wait for the last train, in a rack of their own
        x0 = 5.0
        for y in (0.35, 1.25):
            beam(wood, v3(x0 - 0.75, TOP + y, -D + 0.2), v3(x0 + 0.35, TOP + y, -D + 0.2), 0.035, 0.03, DARK)
        for i, c in enumerate(('#f2c14e', '#4fb3bf', '#f4efe4')):
            c = hexc(c)
            bx = x0 - 0.55 + 0.36 * i
            rows = []
            for t in np.linspace(0, 1, 15):
                w = 0.25 * math.sin(math.pi * min(1, 0.06 + t * 0.9)) ** 0.62 * (1 - 0.25 * t)
                y, z = TOP + 0.02 + 1.9 * t, -D + 0.36 - 0.1 * t + 0.1 * max(0, t - 0.75) * 2
                stripe = 0.42 < t < 0.52
                rows.append([solid.add(v3(bx + w * math.cos(a) * 0.62, y, z + 0.03 * math.sin(a) * min(1, w * 8)), norm(v3(math.cos(a) * 0.5, 0, math.sin(a))), o['paint'] if stripe else shade(c, 1.0)) for a in np.linspace(0, math.tau, 13)[:-1]])
            for a, b in zip(rows, rows[1:]):
                for j in range(12):
                    k = (j + 1) % 12
                    solid.quad(a[j], b[j], b[k], a[k])
    out(emit, name, tri_planks=wood, tri_stone=stone, solid=solid, glow=glow, **({'tri_thatch': thatch} if thatch.f else {}))


def tower(emit):
    rng = random.Random(3)
    wood, solid, stone = MB(), MB(), MB()
    H, R, T = 3.0, 1.02, 1.6
    for sx in (-1, 1):
        for sz in (-1, 1):
            box(stone, v3(sx * 0.92, -0.08, sz * 0.92), (0.2, 0.3, 0.2), rng.choice(STONES), ch=0.03)
            beam(wood, v3(sx * 0.92, 0.2, sz * 0.92), v3(sx * 0.76, H - 0.1, sz * 0.76), 0.085, 0.085, DARK)
    for a in range(4):
        M = rot_y(a * math.pi / 2)
        e = lambda y: 0.92 - 0.16 * (y - 0.2) / (H - 0.3)
        for y0, y1 in ((0.35, 1.6), (1.6, 2.8)):
            for s in (-1, 1):
                beam(wood, M @ v3(-s * e(y0), y0 + 0.05, e(y0) + 0.05 * s), M @ v3(s * e(y1), y1 - 0.05, e(y1) + 0.05 * s), 0.018, 0.055, tint(rng, 0.8, 0.95))
        beam(wood, M @ v3(-e(1.6) - 0.1, 1.6, e(1.6)), M @ v3(e(1.6) + 0.1, 1.6, e(1.6)), 0.05, 0.07, DARK)
        beam(wood, M @ v3(-0.98, H - 0.12, 0.76), M @ v3(0.98, H - 0.12, 0.76), 0.075, 0.09, DARK)
    for i in range(9):
        z = -1.0 + 0.25 * i
        w = math.sqrt(max(0, 1.18 ** 2 - z * z)) if abs(z) < 1.15 else 0.4
        box(wood, v3(0, H + 0.03, z), (w, 0.04, 0.11), tint(rng, 0.75, 0.9))
    n = 26
    for i in range(n):                                      # staves, each a flat board
        a = math.tau * (i + 0.5) / n
        M = rot_y(-a)
        box(wood, v3(math.cos(a) * R, H + 0.07 + T / 2, math.sin(a) * R), (0.03, T / 2 + rng.uniform(0, 0.012), math.pi * R / n - 0.002), tint(rng, 0.7, 1.0), M=M)
    for y in (0.16, 0.45, 0.8, 1.2, 1.5):
        torus(solid, (0, H + 0.07 + y, 0), R + 0.036, 0.013, IRON, 40, 5)
        a = 0.7 + y
        box(solid, v3(math.cos(a) * (R + 0.05), H + 0.07 + y, math.sin(a) * (R + 0.05)), (0.02, 0.028, 0.05), IRON, M=rot_y(-a))
    lathe(solid, [(0.001, 0.0), (R - 0.03, 0.0)], 24, hexc('#2c5a63'), at=(0, H + T - 0.12, 0))
    # a shingled hat on short struts
    y0 = H + 0.07 + T + 0.12
    for i in range(8):
        a = math.tau * i / 8
        beam(wood, v3(math.cos(a) * (R - 0.03), y0 - 0.2, math.sin(a) * (R - 0.03)), v3(math.cos(a) * (R - 0.05), y0 + 0.1, math.sin(a) * (R - 0.05)), 0.03, 0.03, DARK)
    rows = 7
    for r in range(rows):
        t0, t1 = max(0.0, (r - 0.35) / rows), (r + 1) / rows
        ra, rb = 1.32 * t0, 1.32 * t1
        m = max(6, round(math.tau * rb / 0.2))
        for i in range(m):
            a = math.tau * (i + 0.5 * (r % 2)) / m
            p, q = v3(math.cos(a) * ra, y0 + 0.75 * (1 - t0), math.sin(a) * ra), v3(math.cos(a) * rb, y0 + 0.75 * (1 - t1) + 0.03, math.sin(a) * rb)
            d = norm(q - p)
            side = v3(-math.sin(a), 0, math.cos(a))
            un = np.cross(d, side)
            if un[1] < 0:
                side, un = -side, -un
            g = rng.uniform(0.62, 0.95)
            box(wood, (p + q) / 2 + un * 0.02, (math.pi * rb / m - 0.004, 0.011, float(np.linalg.norm(q - p)) / 2), (0.96 * g, 0.9 * g, 0.83 * g), M=np.column_stack([np.cross(un, d), un, d]), ch=0)
    lathe(wood, [(1.3, y0 - 0.015), (0.001, y0 + 0.7)][::-1], 20, shade(DARK, 0.7))
    lathe(solid, [(0.09, 0.0), (0.07, 0.08), (0.03, 0.12), (0.055, 0.2), (0.012, 0.36), (0.001, 0.44)], 10, hexc('#2f7f94'), at=(0, y0 + 0.74, 0))
    # the pipe to the spout, a valve box, a chain to pull; a gauge board with a float
    cylinder(solid, v3(0, H + 0.62, R - 0.02), v3(0, H + 0.62, R + 0.1), 0.13, 0.13, 14, IRON)
    torus(solid, (0, H + 0.62, R + 0.05), 0.15, 0.022, IRON, 16, 6, M=rot_x(math.pi / 2))
    for s in (-1, 1):
        box(solid, v3(s * 0.15, H + 0.62, R + 0.06), (0.018, 0.08, 0.1), IRON)
    box(solid, v3(-0.72, H + 0.9, 0.8), (0.07, 0.62, 0.012), PAINT_WHITE, M=rot_y(-0.73))
    for k in range(9):
        box(solid, v3(-0.72, H + 0.38 + 0.13 * k, 0.8) + rot_y(-0.73) @ v3(0.03 if k % 2 else 0.015, 0, 0.014), (0.04 if k % 2 else 0.055, 0.006, 0.002), hexc('#2b2b2b'), M=rot_y(-0.73), ch=0)
    box(solid, v3(-0.72, H + 1.18, 0.8) + rot_y(-0.73) @ v3(-0.03, 0, 0.02), (0.035, 0.03, 0.01), hexc('#c8402c'), M=rot_y(-0.73))
    # ladder on the far side
    for s in (-1, 1):
        cylinder(wood, v3(s * 0.2, -0.1, -1.32), v3(s * 0.2, H + T + 0.1, -1.12), 0.03, 0.027, 8, WARM)
    for i in range(15):
        y = 0.25 + 0.3 * i
        z = -1.32 + 0.2 * (y + 0.1) / (H + T + 0.2)
        cylinder(wood, v3(-0.22, y, z), v3(0.22, y, z), 0.017, 0.017, 6, WARM)
    out(emit, 'railTower', tri_planks=wood, tri_stone=stone, solid=solid)

    one = MB()
    pts = [v3(0, 0, 0), v3(0, -0.5, 0), v3(0, -1.3, 0), v3(0, -1.62, 0.02), v3(0, -1.78, 0.09)]
    tube(one, pts, [0.105, 0.1, 0.092, 0.092, 0.1], 14, [IRON] * 5, [Z3] * 5, cap=False)
    tube(one, pts[::-1], [0.092, 0.084, 0.084, 0.09, 0.09], 14, [shade(IRON, 0.5)] * 5, [Z3] * 5, cap=False)
    for y in (-0.1, -0.9, -1.55):
        torus(one, (0, y, 0), 0.105, 0.012, shade(IRON, 1.3), 16, 5)
    for k in range(12):
        torus(one, (0, -1.5, 0.13 + 0.03 * k), 0.017, 0.004, IRON, 7, 4, M=rot_y(math.pi / 2 * (k % 2)) @ rot_x(math.pi / 2))
    out(emit, 'railSpout', solid=one)


def coal(emit):
    rng = random.Random(8)
    wood, solid = MB(), MB()
    X, Z, H = 0.95, 0.62, 0.92
    for sx in (-1, 1):
        for sz in (-1, 1):
            box(wood, v3(sx * X, 0.32, sz * Z), (0.06, H - 0.14 if sz < 0 else 0.5, 0.06), DARK)
    for k in range(4):
        y = 0.12 + 0.22 * k
        box(wood, v3(0, y, -Z + 0.07), (X, 0.1, 0.02), tint(rng, 0.75, 0.95))
        for s in (-1, 1):
            if k < 4:
                box(wood, v3(s * (X - 0.07), y, 0 if k < 3 else -0.2), (0.02, 0.1, Z if k < 3 else Z - 0.2), tint(rng, 0.75, 0.95))
    for k in range(2):
        box(wood, v3(0, 0.12 + 0.22 * k, Z - 0.05), (X, 0.1, 0.02), tint(rng, 0.75, 0.95))
    heap = lambda x, z: 0.3 + 0.52 * max(0, 1 - ((x / 1.05) ** 2 + ((z + 0.12) / 0.95) ** 2)) + 0.12 * (z < 0)
    sheet(solid, lambda u, v: v3((u - 0.5) * 1.72, heap((u - 0.5) * 1.72, (v - 0.5) * 1.1), (v - 0.5) * 1.1), 10, 7, shade(COAL, 0.7), flip=True)
    for i in range(130):                                    # lumps, every one with flat faces that catch the light
        x, z = rng.uniform(-0.84, 0.84), rng.uniform(-0.53, 0.53)
        s = rng.uniform(0.035, 0.085)
        M = rot_y(rng.uniform(0, 6)) @ rot_x(rng.uniform(0, 6))
        box(solid, v3(x, heap(x, z) + s * 0.2, z), (s, s * rng.uniform(0.5, 0.9), s * rng.uniform(0.6, 1)), shade(COAL, rng.uniform(0.8, 2.2)), M=M, ch=s * 0.25)
    out(emit, 'railCoal', tri_planks=wood, solid=solid)


def bell(emit):
    solid, wood, brass = MB(), MB(), MB()
    lathe(solid, [(0.15, 0.0), (0.15, 0.05), (0.09, 0.1), (0.1, 0.34), (0.06, 0.4), (0.05, 1.9), (0.075, 1.94), (0.05, 1.98), (0.05, 2.12), (0.03, 2.18), (0.045, 2.24), (0.001, 2.3)], 12, hexc('#2c4a44'))
    tube(solid, [v3(0, 1.72, 0.04), v3(0, 1.86, 0.2), v3(0, 2.06, 0.3), v3(0, 2.13, 0.2), v3(0, 2.08, 0.05)], [0.016, 0.014, 0.018, 0.014, 0.016], 7, [hexc('#2c4a44')] * 5, [Z3] * 5)
    out(emit, 'railBell', solid=solid)
    prof = [(0.155, -0.27), (0.15, -0.262), (0.122, -0.2), (0.108, -0.12), (0.095, -0.05), (0.06, -0.018), (0.02, -0.01), (0.02, 0.02), (0.001, 0.025)]
    lathe(brass, prof, 20, BRASS, cols=[BRASS, shade(BRASS, 1.15), BRASS, shade(BRASS, 1.05), BRASS, shade(BRASS, 1.2), BRASS, BRASS, BRASS])
    lathe(brass, [(0.145, -0.268), (0.11, -0.19), (0.09, -0.06), (0.001, -0.03)][::-1], 20, shade(BRASS, 0.4))
    cylinder(brass, v3(0, -0.04, 0), v3(0, -0.25, 0), 0.008, 0.008, 6, IRON); sphere(brass, v3(0, -0.26, 0), 0.03, IRON, 9)
    rope(brass, v3(0, -0.28, 0), v3(0, -0.72, 0), 0, 0.008, 4, 5); sphere(brass, v3(0, -0.74, 0), 0.02, ROPE, 7, squash=(1, 1.5, 1))
    out(emit, 'railBellCup', solid=brass)


def stamp(emit):
    s = MB()
    lathe(s, [(0.036, 0.0), (0.036, 0.018), (0.02, 0.026), (0.014, 0.04), (0.016, 0.07), (0.024, 0.09), (0.022, 0.115), (0.001, 0.125)], 14, hexc('#6b2f25'), cols=[IRON, BRASS, BRASS, hexc('#6b2f25'), hexc('#7d3a2c'), hexc('#8c4433'), hexc('#7d3a2c'), hexc('#7d3a2c')])
    out(emit, 'railStamp', solid=s)


def build_rail(emit):
    STATIONS['railTea']['level'] = True                     # the path from the tea hill arrives at the height of the platform
    for name, o in STATIONS.items():
        station(emit, name, o)
    tower(emit)
    coal(emit)
    bell(emit)
    stamp(emit)
