"""What is built on 云坡牧场: the stable with its tack room, half doors, fences, gates, hitching rail, trough, hay, the jumps of
the course, and the small things held in the hands. In ranch.glb.

The game relies on (src/world/ranch/plan.ts, src/game/horse/): y = 0 the ground, +Z the front.
  ranchStable   boxes 2.85 wide, their middles at x = BOXES, front wall z = 1.0, doorways 1.26 wide; tack room x 4.3..7.1
  ranchDoor     lower half of a box door, hinge at the origin, the leaf runs along +X (1.22), front at +Z
  ranchLeaf     gate leaf, hinge at the origin, along +X (2.9)
  ranchPost     one post of the fence; ranchRails: its three rails, middle at the origin, 2.5 long along X
  ranchPole     a jumping pole lying along X, middle at the origin
"""
import math
import random

import numpy as np
from buildings import bundles
from kit import MB, UP, box, cylinder, fnoise, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD
from scenery_market import crate
from scenery_tower import beam
from skit import IRON, ROPE, WARM, WHITE, lathe, rope, sheet, sphere, torus
from wood_garden import ridge, shake_roof
from wood_kit import OLD, PEELED, bolt, coil_round, pole
from wood_range import OAK, OAK2, footing, grey, straw_tone
from wood_treehouse import lantern
from wood_turtles import woven

Z0 = (0.0, 0.0)
TIN = hexc('#9aa4a6')
CREAM, GREEN, RUST = hexc('#efe6d0'), hexc('#3f6b52'), hexc('#b4492f')
HAY = hexc('#dcc074')
LEATHER = hexc('#7a4a28')
# the stable
HX, ZB, ZW, ZP = 7.1, -2.9, 1.0, 2.7
LINES = [-7.1, -4.25, -1.4, 1.45, 4.3, 7.1]
BOXES = [-5.675, -2.825, 0.025, 2.875]
ZR, YR, YE = -0.95, 4.35, 2.42                     # ridge, and the eave over the walk
SLOPE = (YR - YE) / (ZP + 0.55 - ZR)
roof_at = lambda z: YR - SLOPE * abs(z - ZR)
TIE = roof_at(ZP) - 0.29                            # beams from the wall to the posts of the walk
DOOR = 0.63                                        # half a doorway


def out(emit, name, wood=None, solid=None, stone=None, straw=None, glow=None, paint=None, hay=None):
    for kind, mb, kw in (('tri-wood', wood, HARD), ('solid', solid, HARD), ('tri-stone', stone, HARD), ('tri-thatch', straw, HARD), ('glow', glow, {}), ('paint', paint, HARD), ('solid-deco', hay, dict(custom_normals=False, sharp_angle=60))):
        if mb is not None and mb.f:
            emit(name, kind, 0, mb, **kw)


# ------------------------------------------------------------------ field stones and hay
def field_wall(stone, rng, a, b, y0, y1, thick=0.17, top=True):
    """A wall of field stones from a to b ((x, z)): courses of unlike stones, each a little proud of its neighbour, a flat coping."""
    a, b = v3(a[0], 0, a[1]), v3(b[0], 0, b[1])
    L = float(np.linalg.norm(b - a))
    d = (b - a) / L
    n = np.cross(d, UP)
    M = np.column_stack([d, UP, np.cross(d, UP)])
    box(stone, a + d * L / 2 + UP * (y0 + y1) / 2, (L / 2 - 0.02, (y1 - y0) / 2 - 0.02, thick - 0.05), (0.38, 0.37, 0.34), M=M, ch=0)
    y = y0
    cap = 0.09 if top else 0.0
    while y < y1 - cap - 0.05:
        h = min(rng.uniform(0.15, 0.25), y1 - cap - y)
        if y1 - cap - y - h < 0.1:
            h = y1 - cap - y
        s = -rng.uniform(0, 0.2)
        while s < L:
            w = rng.uniform(0.2, 0.52)
            s0, s1 = max(0.0, s), min(L, s + w)
            if s1 - s0 > 0.07:
                g = grey(rng, 0.66, 0.98)
                g = mix(g, (0.62, 0.68, 0.44), 0.35 * max(0, 1 - (y - y0) / 0.5) * rng.random()) if rng.random() < 0.5 else mix(g, (0.98, 0.86, 0.68), rng.random() * 0.35)
                box(stone, a + d * (s0 + s1) / 2 + UP * (y + h / 2), ((s1 - s0) / 2 - 0.005, h / 2 - 0.005, thick - 0.02 + rng.uniform(0, 0.03)), g, M=M @ rot_z(rng.uniform(-0.02, 0.02)), ch=0.02)
            s += w
        y += h
    if top:
        s = 0.0
        while s < L - 0.02:
            w = rng.uniform(0.5, 0.85)
            w = L - s if L - s - w < 0.25 else w
            box(stone, a + d * (s + w / 2) + UP * (y1 - cap / 2), (w / 2 - 0.004, cap / 2, thick + 0.035), grey(rng, 0.82, 1.0), M=M, ch=0.014)
            s += w
    return n


def wisps(mb, rng, c, half, n, long=0.26, col=HAY, up=0.35, r=0.004):
    """Loose stalks lying over one another."""
    for _ in range(n):
        a, L = rng.uniform(0, math.tau), long * rng.uniform(0.6, 1.3)
        p = np.array(c, float) + v3(rng.uniform(-half[0], half[0]), rng.uniform(0, half[1]), rng.uniform(-half[2], half[2]))
        d = norm(v3(math.cos(a), rng.uniform(-0.25, up), math.sin(a)))
        s = norm(np.cross(d, UP)) * r
        bow = UP * L * rng.uniform(-0.12, 0.1)
        f = rng.uniform(0.8, 1.25)
        q = [p - d * L / 2, p + bow, p + d * L / 2]
        for nrm, sg in ((UP, 1), (-UP, -1)):
            ids = [mb.add(x + s * k, nrm, shade(col, f * (1 if sg > 0 else 0.7))) for x in q for k in (1, -1)]
            for i in (0, 2):
                t = (ids[i], ids[i + 1], ids[i + 3], ids[i + 2])
                mb.quad(*(t if sg < 0 else t[::-1]))


def hay_heap(hay, rng, c, half, seed=0.0, col=HAY, n=22):
    """A rounded pile of hay with stalks standing out all over it."""
    rows = []
    m = 9
    for j in range(m):
        e = math.pi / 2 * j / (m - 1)
        row = []
        for i in range(n):
            a = math.tau * i / n
            k = 1 + 0.16 * fnoise(v3(math.cos(a) * 1.7 + seed, e * 2, math.sin(a) * 1.7), 1.3, 3) + rng.uniform(-0.025, 0.025)
            p = v3(half[0] * math.cos(e) * math.cos(a) * k, half[1] * math.sin(e) * k, half[2] * math.cos(e) * math.sin(a) * k)
            row.append(hay.add(np.array(c, float) + p, norm(v3(p[0] / half[0] ** 2, p[1] / half[1] ** 2 + 0.2, p[2] / half[2] ** 2)), shade(col, rng.uniform(0.74, 1.04) * (0.8 + 0.26 * math.sin(e)))))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            hay.quad(a[i], b[i], b[j], a[j])
    area = half[0] * half[2]
    for _ in range(int(150 * area + 24)):
        a, e = rng.uniform(0, math.tau), math.asin(rng.uniform(0.02, 1))
        q = np.array(c, float) + v3(half[0] * math.cos(e) * math.cos(a), half[1] * math.sin(e), half[2] * math.cos(e) * math.sin(a)) * 0.99
        o = norm(v3(math.cos(a) * math.cos(e) / half[0], math.sin(e) / half[1], math.sin(a) * math.cos(e) / half[2]))
        t = norm(np.cross(o, v3(rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))))
        L = rng.uniform(0.09, 0.2)
        d = norm(t + o * rng.uniform(0.05, 0.55))
        s = norm(np.cross(d, o)) * 0.004
        f = rng.uniform(0.85, 1.35)
        for sg in (1, -1):
            ids = [hay.add(x + s * k, o * sg, shade(col, f)) for x in (q - d * L * 0.4, q + d * L * 0.6) for k in (1, -1)]
            hay.quad(*((ids[0], ids[2], ids[3], ids[1]) if sg > 0 else (ids[1], ids[3], ids[2], ids[0])))


def bale(straw, solid, hay, rng, c, M, half=(0.46, 0.18, 0.23)):
    """A pressed bale of hay with two cords."""
    c = np.array(c, float)
    P = lambda x, y, z: c + M @ v3(x, y, z)
    n = 9
    for k in range(n):                               # wads, side by side
        x = -half[0] + half[0] * 2 * (k + 0.5) / n
        w = half[0] / n
        box(straw, P(x, rng.uniform(-0.004, 0.004), 0), (w - 0.002, half[1] * rng.uniform(0.97, 1.03), half[2] * rng.uniform(0.97, 1.03)), straw_tone(rng, 0.78, 1.0), M=M @ rot_x(rng.uniform(-0.02, 0.02)), ch=0.02)
    for x in (-half[0] * 0.48, half[0] * 0.48):
        q = [P(x, half[1] * 1.03, -half[2] * 1.03), P(x, half[1] * 1.03, half[2] * 1.03), P(x, -half[1], half[2] * 1.03), P(x, -half[1], -half[2] * 1.03)]
        for a, b in zip(q, q[1:] + q[:1]):
            cylinder(solid, a, b, 0.0055, 0.0055, 5, hexc('#b0713a'))
    for _ in range(26):
        s = rng.choice((-1, 1))
        wisps(hay, rng, P(rng.uniform(-half[0], half[0]), rng.uniform(-half[1], half[1]) * 0.9, s * half[2]), (0.02, 0.02, 0.02), 1, 0.16)
    wisps(hay, rng, P(0, half[1], 0), (half[0] * 0.9, 0.015, half[2] * 0.8), 26, 0.2)


# ------------------------------------------------------------------ timber
def board_wall(wood, rng, a, b, low, high, w=0.17, skip=None, thick=0.014, tone=(0.86, 1.14), batten=True):
    """Upright boards between two heights that may change along the wall (functions of the point)."""
    a, b = np.array(a, float), np.array(b, float)
    L = float(np.linalg.norm(b - a))
    d = (b - a) / L
    n = max(1, round(L / w))
    M = np.column_stack([d, UP, np.cross(d, UP)])
    for i in range(n):
        p = a + d * L * (i + 0.5) / n
        if skip and skip(p):
            continue
        y0, y1 = low(p), high(p) - rng.uniform(0, 0.012)
        if y1 - y0 < 0.05:
            continue
        g = rng.uniform(*tone)
        box(wood, p + UP * (y0 + y1) / 2, (L / n / 2 - 0.003, (y1 - y0) / 2, thick), shade(WARM, g), M=M, ch=0.005)
        if batten and i:
            box(wood, p - d * L / n / 2 + UP * (y0 + y1) / 2 + M[:, 2] * (thick + 0.008), (0.018, (y1 - y0) / 2 - 0.004, 0.009), shade(WARM, g * 0.92), M=M, ch=0.002)


def strap_hinge(solid, p, d, n, L=0.42):
    """A forged strap: along d from the pin at p, lying on a face that looks along n."""
    p, d, n = np.array(p, float), np.array(d, float), np.array(n, float)
    M = np.column_stack([d, np.cross(n, d), n])
    box(solid, p + d * L / 2 + n * 0.004, (L / 2, 0.02, 0.004), IRON, M=M, ch=0.002)
    e = p + d * L + n * 0.004
    for s in (-1, 1):
        torus(solid, e + M @ v3(0.018, s * 0.018, 0), 0.016, 0.0055, IRON, 9, 4, M=M @ rot_x(math.pi / 2))
    for k in (0.2, 0.5, 0.82):
        cylinder(solid, p + d * L * k, p + d * L * k + n * 0.013, 0.008, 0.006, 6, shade(IRON, 1.4))
    cylinder(solid, p - M[:, 1] * 0.032 + n * 0.006, p + M[:, 1] * 0.032 + n * 0.006, 0.012, 0.012, 7, shade(IRON, 1.2))


def horseshoe(solid, c, M, s=1.0, col=None):
    """Hanging with its open end up, as it brings luck."""
    col = col or shade(TIN, 0.8)
    pts, wid = [], []
    for k in range(13):
        a = math.pi * (-0.13 + 1.26 * k / 12)
        pts.append(np.array(c, float) + M @ (v3(math.cos(a) * 0.058, -math.sin(a) * 0.066 + 0.02, 0) * s))
        wid.append(0.012 * s)
    tube(solid, pts, wid, 6, [col] * 13, [Z0] * 13, squash=[(1.0, 0.45)] * 13, start_normal=M @ v3(1, 0, 0))
    for k in (2, 3, 4, 8, 9, 10):
        sphere(solid, pts[k] + M @ v3(0, 0, 0.0055 * s), 0.0035 * s, (0.08, 0.08, 0.09), 5)


def bucket(solid, c, r=0.145, h=0.27, col=TIN, water=True):
    c = np.array(c, float)
    lathe(solid, [(0.0, 0.0), (r * 0.78, 0.0), (r * 0.8, 0.012), (r * 0.9, h * 0.5), (r, h), (r * 1.05, h + 0.004), (r * 1.05, h + 0.014), (r * 0.96, h + 0.01), (r * 0.8, 0.03), (0.0, 0.03)], 20, col, at=tuple(c), cols=[shade(col, f) for f in (0.6, 0.7, 0.8, 0.95, 1.05, 1.15, 1.2, 0.9, 0.55, 0.5)])
    for y in (0.35, 0.7):
        torus(solid, c + UP * h * y, r * (0.8 + 0.2 * y) + 0.002, 0.004, shade(col, 0.85), 20, 4)
    if water:
        lathe(solid, [(r * 0.93, h * 0.8), (0.0, h * 0.8)], 18, hexc('#5d8f95'), at=tuple(c))
    k = [c + v3(math.cos(a) * r * 1.02, h + 0.0 + 0.13 * math.sin(a), 0.05 * math.sin(a)) for a in np.linspace(0, math.pi, 11)]
    tube(solid, k, [0.0045] * 11, 5, [shade(IRON, 1.3)] * 11, [Z0] * 11)


def weathervane(solid, p, s=1.0):
    """A running horse of beaten copper, on an arrow that turns with the wind (it stands still here)."""
    COP = hexc('#7fb09a')
    p = np.array(p, float)
    cylinder(solid, p - UP * 0.1, p + UP * 1.02 * s, 0.016, 0.01, 8, shade(IRON, 1.1))
    sphere(solid, p + UP * 0.22 * s, 0.05 * s, hexc('#c9963a'), 12)
    for y, L, t in ((0.4, 0.3, 0.0), (0.4, 0.3, math.pi / 2)):
        d = v3(math.cos(t), 0, math.sin(t))
        cylinder(solid, p + UP * y * s - d * L * s, p + UP * y * s + d * L * s, 0.007, 0.007, 6, shade(IRON, 1.2))
        for sg in (-1, 1):
            sphere(solid, p + UP * y * s + d * L * s * sg, 0.02 * s, shade(IRON, 1.3), 7)
    q = p + UP * 0.62 * s
    cylinder(solid, q - v3(0.5, 0, 0) * s, q + v3(0.52, 0, 0) * s, 0.008, 0.008, 6, shade(COP, 0.85))
    # outline of the horse, nose to the right
    body = [(-0.30, 0.30), (-0.44, 0.33), (-0.52, 0.24), (-0.47, 0.25), (-0.40, 0.27), (-0.31, 0.22), (-0.33, 0.12), (-0.47, 0.03), (-0.44, 0.0), (-0.30, 0.08), (-0.20, 0.13), (-0.02, 0.12), (0.10, 0.10), (0.24, 0.12), (0.37, 0.07), (0.40, 0.10), (0.27, 0.17), (0.20, 0.18),
            (0.24, 0.26), (0.33, 0.37), (0.45, 0.36), (0.50, 0.40), (0.41, 0.49), (0.34, 0.56), (0.32, 0.50), (0.21, 0.47), (0.12, 0.38), (0.0, 0.325), (-0.16, 0.335)]
    cx, cy = 0.0, 0.23
    for sg in (1, -1):
        n = v3(0, 0, sg)
        ids = [solid.add(q + v3(x * s, y * s, 0.007 * sg), n, shade(COP, 0.85 + 0.5 * y)) for x, y in body]
        # ears of triangles cut off one by one
        poly = list(range(len(body)))
        area = sum(body[i][0] * body[(i + 1) % len(body)][1] - body[(i + 1) % len(body)][0] * body[i][1] for i in range(len(body)))
        while len(poly) > 2:
            for i in range(len(poly)):
                a, b, c = (body[poly[(i + k) % len(poly)]] for k in (-1, 0, 1))
                cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
                if cr * area <= 0:
                    continue
                inside = lambda r: all(((v[0] - u[0]) * (r[1] - u[1]) - (v[1] - u[1]) * (r[0] - u[0])) * area > 0 for u, v in ((a, b), (b, c), (c, a)))
                if any(inside(body[k]) for k in poly if body[k] not in (a, b, c)):
                    continue
                t = (ids[poly[i - 1]], ids[poly[i]], ids[poly[(i + 1) % len(poly)]])
                solid.tri(*(t if (area > 0) == (sg > 0) else t[::-1]))
                poly.pop(i)
                break
            else:
                break
    for a, b in zip(body, body[1:] + body[:1]):
        cylinder(solid, q + v3(a[0] * s, a[1] * s, 0), q + v3(b[0] * s, b[1] * s, 0), 0.0075 * s, 0.0075 * s, 5, shade(COP, 1.05))


# ------------------------------------------------------------------ the stable
def stable(emit):
    rng = random.Random(611)
    wood, solid, stone, straw, glow, hay = MB(), MB(), MB(), MB(), MB(), MB()
    BASE = 0.95
    # field-stone foot of the walls; the doorways and the front of the tack room stay open
    field_wall(stone, rng, (HX + 0.1, ZB), (-HX - 0.1, ZB), -0.35, BASE)
    field_wall(stone, rng, (-HX, ZB + 0.2), (-HX, ZW - 0.2), -0.35, BASE)
    field_wall(stone, rng, (HX, ZW - 0.2), (HX, ZB + 0.2), -0.35, BASE)
    for k, x in enumerate(BOXES):
        l, r = LINES[k] - (0.1 if k == 0 else 0), LINES[k + 1]
        field_wall(stone, rng, (l, ZW), (x - DOOR - 0.06, ZW), -0.35, BASE)
        field_wall(stone, rng, (x + DOOR + 0.06, ZW), (r, ZW), -0.35, BASE)
    # the frame
    for x in LINES:
        for z in (ZB, ZW):
            beam(wood, v3(x, BASE if x not in (4.3,) or z < 0 else -0.1, z), v3(x, roof_at(z) - 0.2, z), 0.085, 0.085, OAK, ch=0.014)
        footing(stone, rng, x, ZP, 0.16, 0.16)
        beam(wood, v3(x, 0.14, ZP), v3(x, roof_at(ZP) - 0.2, ZP), 0.078, 0.078, OAK, ch=0.014)
        beam(wood, v3(x, TIE, ZW + 0.05), v3(x, TIE, ZP + 0.1), 0.05, 0.065, OAK2, ch=0.01)              # tie of the walk
        beam(wood, v3(x, 1.94, ZP - 0.03), v3(x, TIE - 0.04, ZP - 0.42), 0.036, 0.04, OAK2, ch=0.008)
        for s in (-1, 1):
            if abs(x + s * 0.5) < HX + 0.2:
                beam(wood, v3(x + s * 0.04, 1.78, ZP), v3(x + s * 0.52, roof_at(ZP) - 0.24, ZP), 0.034, 0.04, OAK2, ch=0.008)
        beam(wood, v3(x, roof_at(ZW) - 0.22, ZB), v3(x, roof_at(ZW) - 0.22, ZW), 0.06, 0.08, OAK, ch=0.012)
        beam(wood, v3(x, roof_at(ZW) - 0.18, ZR), v3(x, YR - 0.2, ZR), 0.06, 0.06, OAK, ch=0.012)
        for z in (ZW, ZP):
            bolt(solid, v3(x, TIE if z == ZP else roof_at(ZW) - 0.3, z + 0.1), v3(0, 0, 1), 0.024)
    for z in (ZB, ZW, ZP):
        beam(wood, v3(-HX - 0.4, roof_at(z) - 0.15, z), v3(HX + 0.4, roof_at(z) - 0.15, z), 0.07, 0.085, OAK, ch=0.014)
    beam(wood, v3(-HX - 0.4, YR - 0.14, ZR), v3(HX + 0.4, YR - 0.14, ZR), 0.06, 0.085, OAK, ch=0.014)
    # the roof, both slopes, with a small raised vent in the middle
    U = HX + 0.55
    shake_roof(wood, rng, -U, U, ZR, YR, ZP + 0.6, roof_at(ZP + 0.6), 9, 15)
    shake_roof(wood, rng, -U, U, ZR, YR, ZB - 0.55, roof_at(ZB - 0.55), 5, 15)
    ridge(wood, -U, U, YR + 0.03, ZR)
    for z, s in ((ZP + 0.61, 1), (ZB - 0.56, -1)):
        beam(wood, v3(-U, roof_at(z) - 0.03, z), v3(U, roof_at(z) - 0.03, z), 0.012, 0.06, OAK2, ch=0.003)
    # walls of boards
    under = lambda p: roof_at(p[2]) - 0.19
    window = lambda p: any(abs(p[0] - x) < 0.44 for x in BOXES + [5.7])
    base = lambda p: BASE
    board_wall(wood, rng, (HX - 0.08, 0, ZB), (-HX + 0.08, 0, ZB), base, under, skip=window)
    for x in BOXES + [5.7]:                                   # small windows at the back, barred
        board_wall(wood, rng, (x + 0.44, 0, ZB), (x - 0.44, 0, ZB), base, lambda p: 1.75)
        board_wall(wood, rng, (x + 0.44, 0, ZB), (x - 0.44, 0, ZB), lambda p: 2.42, under, batten=False)
        for y in (1.75, 2.42):
            beam(wood, v3(x - 0.5, y, ZB), v3(x + 0.5, y, ZB), 0.05, 0.03, OAK2, ch=0.006)
        for s in (-1, 1):
            beam(wood, v3(x + s * 0.45, 1.73, ZB), v3(x + s * 0.45, 2.44, ZB), 0.05, 0.03, OAK2, ch=0.006)
        for q in range(4):
            cylinder(solid, v3(x - 0.27 + 0.18 * q, 1.76, ZB), v3(x - 0.27 + 0.18 * q, 2.42, ZB), 0.011, 0.011, 6, IRON)
    for sx in (-1, 1):
        a, b = (sx * HX, 0, ZB + 0.08), (sx * HX, 0, ZW - 0.08)
        board_wall(wood, rng, *((a, b) if sx < 0 else (b, a)), base, under)
        # the end of the walk is braced
        beam(wood, v3(sx * HX, 1.15, ZW), v3(sx * HX, 1.15, ZP), 0.03, 0.045, OAK2, ch=0.008)
        beam(wood, v3(sx * HX, 0.62, ZW), v3(sx * HX, 0.62, ZP), 0.03, 0.045, OAK2, ch=0.008)
    LINTEL = 2.2
    for k, x in enumerate(BOXES):
        l, r = LINES[k] + 0.08, LINES[k + 1] - 0.08
        board_wall(wood, rng, (l, 0, ZW), (x - DOOR - 0.07, 0, ZW), base, under)
        board_wall(wood, rng, (x + DOOR + 0.07, 0, ZW), (r, 0, ZW), base, under)
        board_wall(wood, rng, (x - DOOR - 0.07, 0, ZW), (x + DOOR + 0.07, 0, ZW), lambda p: LINTEL + 0.06, under)
        for s in (-1, 1):
            beam(wood, v3(x + s * (DOOR + 0.055), -0.1, ZW), v3(x + s * (DOOR + 0.055), LINTEL, ZW), 0.05, 0.085, OAK, ch=0.01)
        beam(wood, v3(x - DOOR - 0.2, LINTEL + 0.06, ZW + 0.01), v3(x + DOOR + 0.2, LINTEL + 0.06, ZW + 0.01), 0.07, 0.07, OAK, ch=0.014)
        box(stone, v3(x, -0.03, ZW), (DOOR + 0.02, 0.1, 0.17), grey(rng, 0.85, 1.0), ch=0.02)                    # the sill, worn by hooves
        # the upper half of the door, hooked back against the wall
        M = rot_y(-0.12)
        c = v3(x + DOOR * 2 + 0.12, 1.66, ZW + 0.12)
        for q in range(6):
            box(wood, c + M @ v3(-0.46 + 0.184 * q, 0, 0), (0.0895, 0.5, 0.014), shade(WARM, rng.uniform(0.9, 1.12)), M=M, ch=0.004)
        for y in (-0.34, 0.34):
            box(wood, c + M @ v3(0, y, 0.026), (0.53, 0.05, 0.013), OAK2, M=M, ch=0.004)
            strap_hinge(solid, c + M @ v3(-0.56, y, 0.04), M @ v3(1, 0, 0), M @ v3(0, 0, 1), 0.4)
        beam(wood, c + M @ v3(-0.48, -0.3, 0.026), c + M @ v3(0.48, 0.3, 0.026), 0.045, 0.013, OAK2, ch=0.003)
        # the board for the name over the door
        box(wood, v3(x, LINTEL + 0.3, ZW + 0.045), (0.42, 0.105, 0.016), shade(OAK2, 1.25), ch=0.006)
        for s in (-1, 1):
            cylinder(solid, v3(x + s * 0.36, LINTEL + 0.3, ZW + 0.05), v3(x + s * 0.36, LINTEL + 0.3, ZW + 0.068), 0.01, 0.008, 7, IRON)
        # inside: deep straw, hay in a corner rack, a bucket on a ring
        n = 12
        ids = []
        for j in range(n + 1):
            for i in range(n + 1):
                u, w = l + 0.02 + (r - l - 0.04) * i / n, ZB + 0.16 + (ZW - 0.1 - ZB - 0.16) * j / n
                e = min(1, min(i, n - i) / 2, min(j, n - j) / 2)
                y = 0.05 + (1 - e) * 0.09 * (j < n - 1) + 0.02 * fnoise(v3(u, 0, w), 2.2, 3)
                ids.append(straw.add(v3(u, y, w), UP, straw_tone(rng, 0.68, 0.98)))
        for j in range(n):
            for i in range(n):
                a = j * (n + 1) + i
                straw.quad(ids[a], ids[a + n + 1], ids[a + n + 2], ids[a + 1])
        wisps(hay, rng, v3((l + r) / 2, 0.1, (ZB + ZW) / 2), (1.25, 0.03, 1.7), 60, 0.3)
        cx, cz = l + 0.32, ZB + 0.42
        for q in range(6):
            cylinder(solid, v3(l + 0.06, 1.0, ZB + 0.18 + 0.14 * q), v3(l + 0.42, 1.52, ZB + 0.18 + 0.14 * q), 0.008, 0.008, 5, IRON)
        for y, u in ((1.0, l + 0.06), (1.52, l + 0.42)):
            cylinder(solid, v3(u, y, ZB + 0.14), v3(u, y, ZB + 0.92), 0.012, 0.012, 6, IRON)
        hay_heap(hay, rng, v3(l + 0.2, 1.18, ZB + 0.53), (0.17, 0.34, 0.36), k, n=14)
        bucket(solid, v3(r - 0.24, 0.62, ZW - 0.36), 0.14, 0.26, hexc('#3f7f86') if k % 2 else TIN)
        torus(solid, v3(r - 0.24, 0.82, ZW - 0.36), 0.165, 0.009, IRON, 16, 5)
        cylinder(solid, v3(r - 0.02, 0.82, ZW - 0.36), v3(r - 0.1, 0.82, ZW - 0.36), 0.012, 0.012, 6, IRON)
    # partitions: boards below, bars above, so that they see one another
    for k, x in enumerate(LINES[1:5]):
        full = k == 3
        z0, z1 = ZB + 0.1, ZW - 0.1
        n = 15 if full else 8
        for q in range(n):
            y = 0.02 + 0.168 * (q + 0.5)
            box(wood, v3(x, y, (z0 + z1) / 2), (0.018, 0.081, (z1 - z0) / 2), shade(WARM, rng.uniform(0.86, 1.1)), ch=0.004)
        beam(wood, v3(x, 0.02 + 0.168 * n + 0.03, z0), v3(x, 0.02 + 0.168 * n + 0.03, z1), 0.04, 0.03, OAK2, ch=0.006)
        for z in (z0 + 0.05, (z0 + z1) / 2, z1 - 0.05):
            beam(wood, v3(x, 0, z), v3(x, 2.05 if not full else 2.6, z), 0.038, 0.038, OAK, ch=0.006)
        if not full:
            for q in range(17):
                z = z0 + 0.2 + (z1 - z0 - 0.4) * q / 16
                cylinder(solid, v3(x, 1.38, z), v3(x, 2.02, z), 0.0085, 0.0085, 5, IRON)
            beam(wood, v3(x, 2.05, z0), v3(x, 2.05, z1), 0.034, 0.028, OAK2, ch=0.006)
    # flags under the walk and in the tack room
    def flags(x0, x1, z0, z1, top):
        z = z0
        while z < z1 - 0.05:
            w = rng.uniform(0.36, 0.55)
            w = z1 - z if z1 - z - w < 0.24 else w
            x = x0 - rng.uniform(0, 0.3)
            while x < x1:
                l = rng.uniform(0.45, 0.95)
                a, b = max(x, x0), min(x + l, x1)
                if b - a > 0.08:
                    box(stone, v3((a + b) / 2, top - 0.07 + rng.uniform(-0.004, 0.004), z + w / 2), ((b - a) / 2 - 0.008, 0.07, w / 2 - 0.008), grey(rng, 0.74, 0.98), ch=0.013)
                x += l
            z += w
        box(stone, v3((x0 + x1) / 2, top - 0.12, (z0 + z1) / 2), ((x1 - x0) / 2, 0.1, (z1 - z0) / 2), (0.45, 0.43, 0.4), ch=0)
    flags(-HX - 0.25, HX + 0.25, ZW + 0.16, ZP + 0.35, 0.07)
    flags(4.4, 6.94, ZB + 0.14, ZW + 0.16, 0.07)
    # ---- the tack room: open to the front under a curved beam
    x0, x1 = 4.3, 7.1
    for s, x in ((1, x0 + 0.08), (-1, x1 - 0.08)):
        tube(wood, [v3(x, 2.0, ZW), v3(x + s * 0.16, 2.28, ZW), v3(x + s * 0.5, 2.5, ZW)], [0.05, 0.048, 0.04], 8, [OAK] * 3, [Z0] * 3)
    beam(wood, v3(x0, 2.56, ZW), v3(x1, 2.56, ZW), 0.07, 0.075, OAK, ch=0.014)
    board_wall(wood, rng, (x0 + 0.08, 0, ZW), (x1 - 0.08, 0, ZW), lambda p: 2.62, under)
    horseshoe(solid, v3(5.7, 2.56, ZW + 0.082), np.eye(3), 1.6)
    # brackets for the saddles on the west wall: a rounded back of turned wood on iron arms (z, two high, two low)
    for z in (-1.55, -0.35):
        for y in (0.98, 1.74):
            for s in (-1, 1):
                beam(wood, v3(x0 + 0.02, y - 0.03, z + s * 0.11), v3(x0 + 0.62, y, z + s * 0.11), 0.016, 0.03, OAK2, ch=0.005)
                beam(wood, v3(x0 + 0.03, y - 0.34, z + s * 0.11), v3(x0 + 0.42, y - 0.03, z + s * 0.11), 0.014, 0.018, OAK2, ch=0.004)
            for q in range(7):
                a = math.pi * (0.1 + 0.8 * q / 6)
                beam(wood, v3(x0 + 0.06, y + 0.02 + 0.075 * math.sin(a), z + 0.135 * math.cos(a)), v3(x0 + 0.66, y + 0.035 + 0.075 * math.sin(a), z + 0.135 * math.cos(a)), 0.024, 0.01, shade(WARM, 1.08), ch=0.003)
            box(wood, v3(x0 + 0.055, y - 0.13, z), (0.02, 0.24, 0.17), OAK, ch=0.006)
    # hooks at the back for the bridles, a shelf over them, a bench with lids along the east wall
    box(wood, v3(5.7, 1.62, ZB + 0.05), (1.18, 0.05, 0.016), OAK2, ch=0.005)
    for q in range(5):
        x = 4.75 + 0.475 * q
        tube(solid, [v3(x, 1.63, ZB + 0.06), v3(x, 1.61, ZB + 0.13), v3(x, 1.65, ZB + 0.17), v3(x, 1.69, ZB + 0.165)], [0.009, 0.008, 0.008, 0.006], 6, [shade(IRON, 1.2)] * 4, [Z0] * 4)
        if q % 2 == 0:                                            # halters of rope and lead lines
            c = v3(x, 1.63, ZB + 0.15)
            col = (hexc('#a63d2f'), hexc('#2f6f8e'), hexc('#c9b083'))[q // 2]
            for r, h in ((0.075, 0.36), (0.1, 0.5)):
                pts = [c + v3(math.sin(a) * r, -h / 2 + math.cos(a) * h / 2, 0.012 * math.sin(a * 3)) for a in np.linspace(0, math.tau, 15)]
                tube(solid, pts, [0.0075] * 15, 5, [col] * 15, [Z0] * 15, cap=False)
            torus(solid, c + v3(0, -0.35, 0.01), 0.022, 0.005, TIN, 10, 5, M=rot_x(math.pi / 2))
    sh = 2.02
    box(wood, v3(5.7, sh, ZB + 0.2), (1.2, 0.014, 0.16), shade(WARM, 1.1), ch=0.004)
    for x in (4.7, 5.7, 6.7):
        beam(wood, v3(x, sh - 0.012, ZB + 0.33), v3(x, sh - 0.22, ZB + 0.06), 0.014, 0.018, OAK2, ch=0.003)
    for x, r, h, c in ((4.72, 0.07, 0.17, '#8a5a34'), (4.92, 0.055, 0.13, '#d8cdb4'), (5.1, 0.055, 0.12, '#5b7a5c'), (6.35, 0.08, 0.1, '#7a4a28')):
        lathe(solid, [(0.0, 0.0), (r, 0.0), (r * 1.02, h * 0.5), (r, h), (r * 0.8, h * 1.05), (r * 0.82, h * 1.25), (0.0, h * 1.3)], 16, hexc(c), at=(x, sh + 0.014, ZB + 0.2), cols=[shade(hexc(c), f) for f in (0.6, 0.75, 1, 1.1, 0.9, 1.15, 1.25)])
    coil_round(solid, v3(5.55, sh + 0.05, ZB + 0.2), 0.1, 3, 0.012, seg=18, sides=5)
    coil_round(solid, v3(5.95, sh + 0.045, ZB + 0.2), 0.08, 2, 0.013, hexc('#b8a583'), seg=18, sides=5)
    # feed bins along the east wall: one lid open
    for k, z in enumerate((-2.25, -1.25)):
        c = v3(6.62, 0.07, z)
        for q in range(4):
            for s in (-1, 1):
                box(wood, c + v3(s * 0.3, 0.075 + 0.15 * q, 0), (0.014, 0.073, 0.44), shade(WARM, rng.uniform(0.88, 1.08)), ch=0.004)
                box(wood, c + v3(0, 0.075 + 0.15 * q, s * 0.43), (0.29, 0.073, 0.013), shade(WARM, rng.uniform(0.88, 1.08)), ch=0.004)
        for sx in (-1, 1):
            for sz in (-1, 1):
                beam(wood, c + v3(sx * 0.29, 0, sz * 0.42), c + v3(sx * 0.29, 0.61, sz * 0.42), 0.026, 0.026, OAK2, ch=0.005)
        M = np.eye(3) if k else rot_z(-1.25)
        o = c + v3(0.31, 0.63, 0)
        for q in range(4):
            box(wood, o + M @ v3(-0.085 - 0.165 * q, 0.012, 0), (0.081, 0.012, 0.47), shade(WARM, rng.uniform(0.95, 1.15)), M=M, ch=0.004)
        for s in (-1, 1):
            box(wood, o + M @ v3(-0.33, -0.01 if k else -0.012, s * 0.32), (0.29, 0.012, 0.03), OAK2, M=M, ch=0.003)
        if not k:
            hay_heap(hay, rng, c + v3(0, 0.44, 0), (0.28, 0.1, 0.41), 5, hexc('#b98f4e'), 16)
            lathe(solid, [(0.0, 0.0), (0.05, 0.004), (0.062, 0.07), (0.066, 0.075), (0.058, 0.075), (0.044, 0.012), (0.0, 0.01)], 14, TIN, at=tuple(c + v3(-0.05, 0.53, 0.14)), M=rot_z(0.5))
            cylinder(wood, c + v3(-0.0, 0.58, 0.14), c + v3(0.13, 0.64, 0.12), 0.011, 0.01, 7, PEELED)
    # two bales, a fork and a broom leaning in the corner by the front
    M = rot_y(math.pi / 2 + 0.05)
    bale(straw, solid, hay, rng, (6.66, 0.26, -0.18), M)
    bale(straw, solid, hay, rng, (6.68, 0.62, -0.22), rot_y(math.pi / 2 - 0.09))
    for z, kind in ((0.5, 'fork'), (0.72, 'broom')):
        a, b = v3(6.72, 0.36, z), v3(6.97, 1.56, z + 0.04)
        d = norm(b - a)
        pole(wood, a, b, 0.015, shade(PEELED, 0.95), 0.014, 8, 0.003, z, 4)
        if kind == 'fork':
            cylinder(solid, a - d * 0.03, a + d * 0.06, 0.019, 0.017, 8, IRON)
            tube(solid, [a + v3(0, 0, -0.09), a - d * 0.02, a + v3(0, 0, 0.09)], [0.007] * 3, 5, [IRON] * 3, [Z0] * 3)
            for q in range(4):
                o = a + v3(0, 0, -0.09 + 0.06 * q)
                tube(solid, [o, o - d * 0.13 + v3(-0.03, 0, 0), o - d * 0.28 + v3(-0.02, 0, 0)], [0.006, 0.0055, 0.002], 5, [shade(IRON, 1.3)] * 3, [Z0] * 3)
        else:
            for q in range(46):
                t = rng.uniform(0, math.tau)
                e = rng.uniform(0.3, 1)
                cylinder(solid, a + d * 0.08 + v3(math.cos(t) * 0.012, 0, math.sin(t) * 0.018), a - d * 0.27 + v3(math.cos(t) * 0.03 * e, 0, math.sin(t) * 0.12 * e), 0.0035, 0.002, 4, shade(hexc('#a07a3c'), rng.uniform(0.8, 1.25)))
            coil_round(solid, a + d * 0.05, 0.02, 4, 0.006, hexc('#a63d2f'), seg=10, sides=4)
    # ---- the vent on the ridge with the weathervane
    vy = YR - 0.12
    for sx in (-1, 1):
        for sz in (-1, 1):
            beam(wood, v3(sx * 0.42, vy - 0.35, ZR + sz * 0.42), v3(sx * 0.42, vy + 0.62, ZR + sz * 0.42), 0.04, 0.04, OAK, ch=0.007)
    for s in (-1, 1):
        for q in range(5):
            box(wood, v3(0, vy + 0.13 + 0.1 * q, ZR + s * 0.41), (0.39, 0.055, 0.007), shade(WARM, 0.95), M=rot_x(s * 0.65), ch=0.002)
            box(wood, v3(s * 0.41, vy + 0.13 + 0.1 * q, ZR), (0.007, 0.055, 0.39), shade(WARM, 0.9), M=rot_z(-s * 0.65), ch=0.002)
    ry = vy + 1.12
    for s in (-1, 1):
        shake_roof(wood, rng, -0.64, 0.64, ZR, ry, ZR + s * 0.68, vy + 0.58, 3, 3)
    ridge(wood, -0.66, 0.66, ry + 0.01, ZR)
    for sx in (-1, 1):                                        # its little gables
        n = v3(sx, 0, 0)
        t = [wood.add(v3(sx * 0.42, vy + 0.6, ZR - 0.42), n, WARM), wood.add(v3(sx * 0.42, vy + 0.6, ZR + 0.42), n, WARM), wood.add(v3(sx * 0.42, ry - 0.04, ZR), n, WARM)]
        wood.tri(*(t[::-1] if sx > 0 else t))
    weathervane(solid, v3(0, ry + 0.02, ZR), 1.0)
    # lanterns between the doors, on forged arms
    for x in (LINES[1], LINES[3], LINES[4]):
        e = v3(x, 2.12, ZW + 0.5)
        tube(solid, [v3(x, 2.16, ZW + 0.08), v3(x, 2.28, ZW + 0.26), v3(x, 2.3, ZW + 0.44), e + UP * 0.12], [0.011, 0.01, 0.009, 0.008], 6, [IRON] * 4, [Z0] * 4)
        lantern(solid, glow, e - UP * 0.16, 1.0, 0.04)
    # a bench against the front, between the second and third box, and a mounting of hooks with a lead rope
    for x in (LINES[2],):
        for s in (-1, 1):
            box(wood, v3(x + s * 0.42, 0.28, ZW + 0.36), (0.035, 0.21, 0.15), OAK, ch=0.008)
        for q in range(2):
            box(wood, v3(x, 0.505, ZW + 0.27 + 0.18 * q), (0.56, 0.02, 0.085), shade(WARM, 1.05), ch=0.006)
    out(emit, 'ranchStable', wood, solid, stone, straw, glow, None, hay)


def door(emit):
    """The lower half of a box door."""
    rng = random.Random(612)
    wood, solid = MB(), MB()
    W, H = 1.22, 1.2
    for q in range(7):
        w = W / 7
        box(wood, v3(w * (q + 0.5), 0.06 + H / 2, 0), (w / 2 - 0.0025, H / 2, 0.015), shade(WARM, rng.uniform(0.9, 1.12)), ch=0.004)
    for z in (0.028, -0.028):
        for y in (0.2, 1.1):
            box(wood, v3(W / 2, y, z), (W / 2 - 0.02, 0.055, 0.013), OAK2, ch=0.004)
        beam(wood, v3(0.06, 0.26, z), v3(W - 0.08, 1.05, z), 0.05, 0.012, OAK2, ch=0.003)
    box(solid, v3(W / 2, 0.06 + H + 0.004, 0), (W / 2, 0.006, 0.026), shade(TIN, 0.8), ch=0.002)              # tin on the edge they like to gnaw
    for y in (0.2, 1.1):
        strap_hinge(solid, v3(-0.0, y, 0.042), v3(1, 0, 0), v3(0, 0, 1), 0.5)
    # a sliding bolt
    cylinder(solid, v3(W - 0.26, 0.94, 0.05), v3(W + 0.03, 0.94, 0.05), 0.011, 0.011, 8, shade(IRON, 1.4))
    for x in (W - 0.22, W - 0.06):
        torus(solid, v3(x, 0.94, 0.05), 0.017, 0.006, IRON, 10, 5, M=rot_z(math.pi / 2))
    sphere(solid, v3(W - 0.27, 0.94, 0.05), 0.018, shade(IRON, 1.3), 8)
    out(emit, 'ranchDoor', wood, solid)


# ------------------------------------------------------------------ fences and gates
def split(wood, rng, a, b, r, seed, tone=1.0):
    """A rail split from a trunk with the axe: three- and four-sided, thinner towards its ends, where it is let into the posts."""
    a, b = np.array(a, float), np.array(b, float)
    n = 7
    pts, rad, col, sq = [], [], [], []
    for i in range(n):
        t = i / (n - 1)
        e = min(1.0, min(t, 1 - t) / 0.09)
        o = v3(0, 0.014 * math.sin(t * 5 + seed), 0.016 * math.sin(t * 7 + seed * 2))
        pts.append(a + (b - a) * t + o * e)
        rad.append(r * (0.5 + 0.5 * e) * (1 + 0.07 * math.sin(t * 11 + seed * 3)))
        col.append(shade(OLD, tone * rng.uniform(0.92, 1.1)))
        sq.append((1.0, 0.72))
    tube(wood, pts, rad, 5, col, [Z0] * n, squash=sq, start_normal=v3(0, math.cos(seed), math.sin(seed)))


def fence(emit):
    rng = random.Random(613)
    wood = MB()
    pole(wood, v3(0, -0.55, 0), v3(0, 1.26, 0), 0.088, shade(OLD, 0.98), 0.078, 9, 0.006, 1.0, 5)
    lathe(wood, [(0.079, 1.255), (0.05, 1.285), (0.0, 1.292)], 9, shade(OLD, 1.12))
    for y in (0.42, 0.75, 1.08):                                   # the mortises the rails are let into
        for s in (-1, 1):
            box(wood, v3(s * 0.066, y, 0), (0.02, 0.068, 0.034), (0.2, 0.17, 0.14), ch=0)
    out(emit, 'ranchPost', wood)
    for name, sd in (('ranchRailsA', 3), ('ranchRailsB', 8)):
        wood = MB()
        for k, y in enumerate((0.42, 0.75, 1.08)):
            split(wood, rng, v3(-1.25, y, 0.02 * (-1) ** k), v3(1.25, y, -0.02 * (-1) ** k), 0.06, sd + k * 1.7, 1.0 - 0.05 * k)
        out(emit, name, wood)


def leaf(emit):
    """A gate leaf of five bars with a brace; hangs on two hooks."""
    rng = random.Random(614)
    wood, solid = MB(), MB()
    W = 2.9
    for x, h in ((0.06, 1.34), (W - 0.05, 1.22)):
        beam(wood, v3(x, 0.12, 0), v3(x, h, 0), 0.045, 0.038, OAK, ch=0.01)
    for q in range(5):
        y = 0.22 + (0.0, 0.17, 0.36, 0.58, 0.86)[q]
        beam(wood, v3(0.08, y, 0), v3(W - 0.07, y, 0), 0.016, 0.05, shade(OAK2, rng.uniform(1.0, 1.2)), ch=0.006)
    beam(wood, v3(0.1, 0.2, 0.024), v3(W * 0.56, 1.1, 0.024), 0.012, 0.045, OAK2, ch=0.004)
    beam(wood, v3(W * 0.56, 0.2, 0.024), v3(W * 0.56, 1.1, 0.024), 0.012, 0.045, OAK2, ch=0.004)
    for y in (0.36, 1.08):
        strap_hinge(solid, v3(0.0, y, 0.04), v3(1, 0, 0), v3(0, 0, 1), 0.6)
    cylinder(solid, v3(W - 0.12, 1.0, 0.05), v3(W + 0.06, 1.0, 0.05), 0.012, 0.012, 8, shade(IRON, 1.4))
    torus(solid, v3(W - 0.09, 1.0, 0.05), 0.02, 0.006, IRON, 10, 5, M=rot_z(math.pi / 2))
    out(emit, 'ranchLeaf', wood, solid)
    # the posts it hangs on and shuts against: stouter, their heads weathered to a point
    wood, solid = MB(), MB()
    for x in (-1.56, 1.56):
        pole(wood, v3(x, -0.6, 0), v3(x, 1.52, 0), 0.115, shade(OLD, 0.96), 0.108, 11, 0.005, x, 5)
        lathe(wood, [(0.109, 1.515), (0.075, 1.57), (0.0, 1.6)], 11, shade(OLD, 1.12), at=(x, 0, 0))
    for y in (0.36, 1.08):
        tube(solid, [v3(-1.46, y - 0.03, 0.04), v3(-1.44, y - 0.03, 0.04), v3(-1.45, y + 0.035, 0.04)], [0.012] * 3, 6, [IRON] * 3, [Z0] * 3)
    out(emit, 'ranchJambs', wood, solid)


def entry(emit):
    """The way in: two trunks with a beam across, the name carved into a board that hangs from chains, a lantern on each side."""
    rng = random.Random(615)
    wood, solid, stone, glow = MB(), MB(), MB(), MB()
    X, H = 1.75, 3.35
    for s in (-1, 1):
        for k in range(9):                                          # field stones packed round the foot
            a = math.tau * k / 9 + 0.3 * s
            r = rng.uniform(0.13, 0.19)
            box(stone, v3(s * X + math.cos(a) * 0.27, 0.06 + rng.uniform(0, 0.05), math.sin(a) * 0.27), (r, rng.uniform(0.12, 0.2), 0.11), grey(rng, 0.72, 0.98), M=rot_y(-a + math.pi / 2 + rng.uniform(-0.2, 0.2)) @ rot_x(0.12), ch=0.03)
        pole(wood, v3(s * X, -0.7, 0), v3(s * (X - 0.02), H, 0), 0.165, shade(OLD, 1.02), 0.135, 13, 0.012, s * 2.0, 8)
        beam(wood, v3(s * (X - 0.08), H - 0.82, 0), v3(s * (X - 0.72), H - 0.08, 0), 0.05, 0.055, OAK, ch=0.012)
        beam(wood, v3(s * (X + 0.08), H - 0.7, 0), v3(s * (X + 0.52), H - 0.08, 0), 0.045, 0.05, OAK, ch=0.012)
        for a in (0.0, math.pi / 2):
            bolt(solid, v3(s * (X - 0.14 * math.cos(a)), H - 0.72, 0.14 * math.sin(a)), v3(-s * math.cos(a), 0, math.sin(a)), 0.024)
        coil_round(solid, v3(s * X, H - 0.03, 0), 0.155, 4, 0.016, seg=16, sides=5)
        e = v3(s * (X - 0.42), 2.32, 0.14)
        tube(solid, [v3(s * (X - 0.12), 2.46, 0.05), v3(s * (X - 0.24), 2.6, 0.1), v3(s * (X - 0.4), 2.58, 0.14), e + UP * 0.08], [0.012, 0.011, 0.01, 0.008], 6, [IRON] * 4, [Z0] * 4)
        lantern(solid, glow, e - UP * 0.14, 1.05, 0.02)
        horseshoe(solid, v3(s * X, 1.62, 0.158), np.eye(3), 1.35)
    pole(wood, v3(-X - 0.62, H + 0.12, 0), v3(X + 0.62, H + 0.12, 0), 0.135, shade(OLD, 0.98), 0.125, 12, 0.012, 5.0, 9)
    # the board: one thick plank with waney edges
    n, L, hh, y0 = 26, 0.98, 0.235, H - 0.44
    rows = {1: [], -1: []}
    for i in range(n + 1):
        x = -L + 2 * L * i / n
        up = hh + 0.022 * math.sin(x * 4 + 1) + 0.012 * math.sin(x * 13)
        dn = -hh + 0.02 * math.sin(x * 5 + 2) + 0.012 * math.sin(x * 11 + 1)
        for sg in (1, -1):
            rows[sg].append([wood.add(v3(x, y0 + y, sg * 0.034), v3(0, 0, sg), shade(OAK2, 1.28), g=(y, x)) for y in (dn, dn * 0.5, up * 0.5, up)] )
    for sg in (1, -1):
        for a, b in zip(rows[sg], rows[sg][1:]):
            for k in range(3):
                q = (a[k], b[k], b[k + 1], a[k + 1])
                wood.quad(*(q if sg > 0 else q[::-1]))
    for i in range(n):
        x0, x1 = -L + 2 * L * i / n, -L + 2 * L * (i + 1) / n
        for edge, s in ((lambda x: hh + 0.022 * math.sin(x * 4 + 1) + 0.012 * math.sin(x * 13), 1), (lambda x: -hh + 0.02 * math.sin(x * 5 + 2) + 0.012 * math.sin(x * 11 + 1), -1)):
            q = [wood.add(v3(x, y0 + edge(x), z), v3(0, s, 0), shade(OLD, 0.8)) for x, z in ((x0, 0.034), (x1, 0.034), (x1, -0.034), (x0, -0.034))]
            wood.quad(*(q if s > 0 else q[::-1]))
    for s in (-1, 1):
        q = [wood.add(v3(s * L, y0 + y, z), v3(s, 0, 0), shade(OLD, 0.9)) for y, z in ((-hh, 0.034), (-hh, -0.034), (hh, -0.034), (hh, 0.034))]
        wood.quad(*(q if s > 0 else q[::-1]))
        for k in range(5):                                        # chains
            torus(solid, v3(s * 0.74, y0 + hh + 0.03 + 0.05 * k, 0), 0.021, 0.006, shade(IRON, 1.2), 10, 5, M=rot_z(math.pi / 2) if k % 2 else rot_x(math.pi / 2))
    out(emit, 'ranchEntry', wood, solid, stone, None, glow)


# ------------------------------------------------------------------ the yard
def hitch(emit):
    """The rail horses are tied to: two forked trunks, a smooth round rail with iron rings, a shallow box for the brushes at one end."""
    rng = random.Random(616)
    wood, solid = MB(), MB()
    for x in (-1.75, 1.75):
        pole(wood, v3(x, -0.6, 0), v3(x, 1.0, 0), 0.095, shade(OLD, 1.0), 0.085, 11, 0.008, x, 5)
        for s in (-1, 1):
            tube(wood, [v3(x, 0.84, 0), v3(x, 0.98, s * 0.09), v3(x, 1.16, s * 0.125)], [0.06, 0.052, 0.035], 9, [shade(OLD, 0.98)] * 3, [Z0] * 3)
        coil_round(solid, v3(x, 0.8, 0), 0.092, 4, 0.012, seg=14, sides=5)
    pole(wood, v3(-2.15, 1.055, 0), v3(2.15, 1.055, 0), 0.066, shade(PEELED, 0.82), 0.06, 11, 0.006, 3.0, 9)
    for x in (-1.2, -0.4, 0.4, 1.2):
        torus(solid, v3(x, 1.055, 0), 0.069, 0.008, IRON, 14, 5, M=rot_z(math.pi / 2))
        torus(solid, v3(x, 0.955, 0), 0.038, 0.007, shade(IRON, 1.3), 14, 5, M=rot_z(math.pi / 2) @ rot_y(0.2))
    for x, c in ((-1.2, hexc('#a63d2f')), (1.2, hexc('#2f6f8e'))):          # lead ropes, looped over the rail
        for k in range(3):
            r = 0.17 + 0.03 * k
            pts = [v3(x + 0.12 + 0.02 * k + 0.02 * math.sin(a * 2), 1.055 + 0.075 - r + r * math.cos(a), 0.085 * math.sin(a) * (1.1 if a < math.pi else 1)) for a in np.linspace(0, math.tau, 17)]
            tube(solid, pts, [0.0085] * 17, 5, [shade(c, 0.9 + 0.1 * k)] * 17, [Z0] * 17, cap=False)
    out(emit, 'ranchHitch', wood, solid)


def trough(emit):
    """A trough hewn from one trunk, on stone blocks, with a pump of cast iron at its end. The water stands at y = 0.55."""
    rng = random.Random(617)
    wood, solid, stone = MB(), MB(), MB()
    L, R, yc = 1.25, 0.34, 0.5
    for x in (-0.8, 0.8):
        box(stone, v3(x, 0.05, 0), (0.17, 0.16, 0.33), grey(rng, 0.76, 0.92), ch=0.03)
    N, xs = 15, np.linspace(-L, L, 12)
    outer, inner = [], []
    for i, x in enumerate(xs):
        ro, ri = [], []
        for k in range(N):
            a = math.pi + math.pi * k / (N - 1)                    # the lower half of the trunk
            r = R * (1 + 0.025 * math.sin(x * 3 + a * 3) + 0.012 * math.sin(a * 9))
            ro.append(wood.add(v3(x, yc + 0.18 + r * 1.12 * math.sin(a), r * math.cos(a)), v3(0, math.sin(a), math.cos(a)), shade(OLD, 0.86 + 0.1 * math.sin(a * 7 + x)), g=(a * R, x)))
            q = (R - 0.07)
            ri.append(wood.add(v3(x * 0.92, yc + 0.18 + q * 0.95 * math.sin(a), q * math.cos(a)), v3(0, -math.sin(a), -math.cos(a)), shade(OLD, 0.62 + 0.25 * k / N), g=(a * R, x)))
        outer.append(ro); inner.append(ri)
    for a, b in zip(outer, outer[1:]):
        for k in range(N - 1):
            wood.quad(a[k], b[k], b[k + 1], a[k + 1])
    for a, b in zip(inner, inner[1:]):
        for k in range(N - 1):
            wood.quad(a[k + 1], b[k + 1], b[k], a[k])
    top = yc + 0.18
    for s in (-1, 1):                                               # rims and ends
        x = s * L
        c = [wood.add(v3(x, top + R * 1.12 * math.sin(math.pi + math.pi * k / (N - 1)), R * math.cos(math.pi + math.pi * k / (N - 1))), v3(s, 0, 0), shade(PEELED, 0.8), g=(k * 0.05, 0)) for k in range(N)]
        m = wood.add(v3(x, top, 0), v3(s, 0, 0), shade(PEELED, 0.72))
        ci = [wood.add(v3(x * 0.92, top + (R - 0.07) * 0.95 * math.sin(math.pi + math.pi * k / (N - 1)), (R - 0.07) * math.cos(math.pi + math.pi * k / (N - 1))), v3(-s, 0, 0), shade(OLD, 0.7), g=(k * 0.05, 0)) for k in range(N)]
        mi = wood.add(v3(x * 0.92, top, 0), v3(-s, 0, 0), shade(OLD, 0.7))
        for k in range(N - 1):
            wood.tri(*((m, c[k], c[k + 1]) if s < 0 else (m, c[k + 1], c[k])))
            wood.tri(*((mi, ci[k], ci[k + 1]) if s > 0 else (mi, ci[k + 1], ci[k])))
        box(wood, v3(s * L * 0.96, top + 0.003, 0), (L * 0.04, 0.006, R), shade(PEELED, 0.9), ch=0.002)
        box(wood, v3(0, top + 0.003, s * (R - 0.035)), (L, 0.006, 0.037), shade(PEELED, 0.88), ch=0.002)
        torus_x = s * 0.98
        tube(solid, [v3(torus_x, top + R * 1.15 * math.sin(a), R * 1.03 * math.cos(a)) for a in np.linspace(math.pi, math.tau, 13)], [0.011] * 13, 5, [shade(IRON, 1.1)] * 13, [Z0] * 13, squash=[(2.2, 0.5)] * 13, start_normal=v3(1, 0, 0))
    # the pump
    g = hexc('#4d6f63')
    p = v3(L + 0.42, 0, 0)
    box(stone, p + UP * 0.0, (0.3, 0.09, 0.3), grey(rng, 0.8, 0.95), ch=0.025)
    lathe(solid, [(0.0, 0.08), (0.14, 0.08), (0.14, 0.11), (0.075, 0.14), (0.062, 0.2), (0.062, 0.82), (0.085, 0.85), (0.085, 0.89), (0.075, 0.91), (0.08, 1.12), (0.095, 1.15), (0.095, 1.18), (0.05, 1.24), (0.02, 1.27), (0.0, 1.275)], 18, g, at=tuple(p), cols=[shade(g, f) for f in (0.7, 0.8, 0.9, 0.9, 0.85, 1.0, 1.15, 1.2, 1.0, 1.05, 1.2, 1.3, 1.1, 1.3, 1.3)])
    tube(solid, [p + v3(-0.05, 1.0, 0), p + v3(-0.2, 1.01, 0), p + v3(-0.33, 0.96, 0), p + v3(-0.37, 0.86, 0)], [0.036, 0.033, 0.03, 0.034], 12, [shade(g, 1.05)] * 4, [Z0] * 4)
    cylinder(solid, p + UP * 1.2, p + UP * 1.4, 0.012, 0.012, 8, shade(IRON, 1.5))
    box(solid, p + v3(0.1, 1.2, 0), (0.05, 0.05, 0.012), shade(g, 0.9), ch=0.004)
    for q in (-0.35, 0.0, 0.35):
        box(stone, v3(q * 1.6, -0.02, 0.62 + 0.03 * math.sin(q * 9)), (0.26, 0.05, 0.22), grey(rng, 0.76, 0.95), M=rot_y(q * 0.2), ch=0.02)
    out(emit, 'ranchTrough', wood, solid, stone)
    # its handle, turning about the origin; the grip is at its end, at +X
    solid = MB()
    tube(solid, [v3(-0.12, 0.05, 0), v3(0, 0, 0), v3(0.24, 0.03, 0), v3(0.44, 0.0, 0), v3(0.52, -0.03, 0), v3(0.7, -0.09, 0)], [0.012, 0.017, 0.015, 0.014, 0.017, 0.018], 9, [shade(IRON, 1.4)] * 5 + [shade(IRON, 1.8)], [Z0] * 6)
    out(emit, 'ranchPump', None, solid)


def rack(emit):
    """The hay rack in the paddock, under a little roof of its own."""
    rng = random.Random(618)
    wood, solid, hay = MB(), MB(), MB()
    X = 1.15
    for s in (-1, 1):
        for z in (-0.5, 0.5):
            pole(wood, v3(s * X, -0.5, z), v3(s * X, 1.98, z), 0.06, shade(OLD, 1.0), 0.054, 9, 0.005, s + z, 4)
        beam(wood, v3(s * X, 1.96, -0.62), v3(s * X, 1.96, 0.62), 0.045, 0.05, OAK, ch=0.01)
        beam(wood, v3(s * X, 0.72, -0.5), v3(s * X, 0.72, 0.5), 0.035, 0.045, OAK2, ch=0.008)
        beam(wood, v3(s * X, 2.0, 0), v3(s * X, 2.34, 0), 0.04, 0.04, OAK2, ch=0.008)
    for s in (-1, 1):
        for y, z in ((0.72, 0.1), (1.42, 0.48)):
            pole(wood, v3(-X, y, s * z), v3(X, y, s * z), 0.036, shade(OLD, 0.95), 0.034, 8, 0.004, y + s, 5)
        for q in range(13):
            x = -X + 0.14 + (2 * X - 0.28) * q / 12
            pole(wood, v3(x, 0.72, s * 0.1), v3(x, 1.45, s * 0.49), 0.0165, shade(PEELED, rng.uniform(0.8, 1.0)), 0.015, 6, 0.003, q, 2)
        shake_roof(wood, rng, -X - 0.3, X + 0.3, 0, 2.42, s * 0.92, 1.98, 4, 4)
        beam(wood, v3(-X - 0.25, 1.99, s * 0.56), v3(X + 0.25, 1.99, s * 0.56), 0.035, 0.035, OAK, ch=0.008)
    ridge(wood, -X - 0.32, X + 0.32, 2.43, 0)
    hay_heap(hay, rng, v3(0, 1.2, 0), (1.03, 0.42, 0.4), 2, n=30)
    ids = [[hay.add(v3(-1.02 + 2.04 * i / 14, y + rng.uniform(-0.02, 0.02), s * (z + rng.uniform(-0.015, 0.02))), norm(v3(0, -0.4, s)), shade(HAY, rng.uniform(0.66, 0.98))) for i in range(15)] for s in (1, -1) for y, z in ((1.24, 0.37), (0.98, 0.23), (0.76, 0.09))]
    for g, s in ((ids[:3], 1), (ids[3:], -1)):
        for a, b in zip(g, g[1:]):
            for i in range(14):
                q = (a[i], b[i], b[i + 1], a[i + 1])
                hay.quad(*(q if s > 0 else q[::-1]))
    wisps(hay, rng, v3(0, 0.02, 0), (1.3, 0.02, 0.95), 120, 0.28)
    for s in (-1, 1):
        for q in range(26):
            y = rng.uniform(0.8, 1.35)
            z = 0.1 + (y - 0.72) * 0.55
            wisps(hay, rng, v3(rng.uniform(-1, 1), y, s * (z + 0.02)), (0.01, 0.01, 0.01), 1, 0.24, up=-0.4)
    out(emit, 'ranchRack', wood, solid, None, None, None, None, hay)


def barrow(emit):
    """A wooden wheelbarrow with hay, the fork stuck in it."""
    rng = random.Random(619)
    wood, solid, hay = MB(), MB(), MB()
    for s in (-1, 1):
        beam(wood, v3(s * 0.17, 0.3, 0.78), v3(s * 0.33, 0.5, -0.92), 0.022, 0.03, OAK, ch=0.007)
        beam(wood, v3(s * 0.27, 0.4, -0.32), v3(s * 0.3, 0.0, -0.42), 0.022, 0.026, OAK2, ch=0.006)
        cylinder(solid, v3(s * 0.332, 0.5, -0.8), v3(s * 0.342, 0.515, -0.96), 0.027, 0.029, 9, LEATHER)
        M = rot_z(-s * 0.32)
        for q in range(3):
            box(wood, v3(s * (0.34 + 0.045 * q), 0.51 + 0.135 * q, -0.02), (0.011, 0.068, 0.5), shade(WARM, rng.uniform(0.9, 1.1)), M=M, ch=0.004)
        for z in (-0.4, 0.36):
            beam(wood, v3(s * 0.35, 0.42, z), v3(s * 0.49, 0.86, z), 0.018, 0.018, OAK2, ch=0.004)
    for q in range(4):
        box(wood, v3(0, 0.445, -0.4 + 0.25 * q), (0.31, 0.011, 0.12), shade(WARM, rng.uniform(0.85, 1.05)), ch=0.004)
    for q in range(3):
        box(wood, v3(0, 0.52 + 0.14 * q, 0.48 + 0.05 * q), (0.34 + 0.045 * q, 0.069, 0.011), shade(WARM, rng.uniform(0.9, 1.1)), M=rot_x(0.33), ch=0.004)
        box(wood, v3(0, 0.52 + 0.14 * q, -0.5), (0.34 + 0.045 * q, 0.069, 0.011), shade(WARM, rng.uniform(0.9, 1.1)), ch=0.004)
    c = v3(0, 0.235, 0.8)
    torus(wood, c, 0.2, 0.03, OAK, 22, 6, M=rot_z(math.pi / 2))
    torus(solid, c, 0.228, 0.008, IRON, 22, 5, M=rot_z(math.pi / 2))
    for k in range(3):
        a = math.pi * k / 3
        d = v3(0, math.cos(a), math.sin(a)) * 0.19
        beam(wood, c - d, c + d, 0.012, 0.02, OAK2, ch=0.003)
    cylinder(wood, c - v3(0.05, 0, 0), c + v3(0.05, 0, 0), 0.045, 0.045, 10, OAK2)
    cylinder(solid, c - v3(0.18, 0, 0), c + v3(0.18, 0, 0), 0.012, 0.012, 7, IRON)
    hay_heap(hay, rng, v3(0, 0.72, -0.02), (0.44, 0.34, 0.5), 4, n=24)
    a, b = v3(0.1, 0.92, 0.05), v3(0.42, 2.0, -0.62)
    pole(wood, a, b, 0.016, shade(PEELED, 0.95), 0.015, 8, 0.003, 2, 5)
    cylinder(solid, a - norm(b - a) * 0.05, a + norm(b - a) * 0.09, 0.02, 0.018, 8, IRON)
    out(emit, 'ranchBarrow', wood, solid, None, None, None, None, hay)


def block(emit):
    """Three steps of stone and oak to get on from."""
    rng = random.Random(620)
    wood, stone = MB(), MB()
    for k in range(3):
        y = 0.2 * (k + 1)
        z = -0.4 + 0.3 * k
        for s in (-0.3, 0.0, 0.3):
            box(stone, v3(s, y - 0.12, z), (0.145, 0.085 + 0.02 * (k == 0), 0.145), grey(rng, 0.72, 0.95), ch=0.025)
        if k:
            for q in range(k):
                for s in (-0.26, 0.04, 0.32):
                    box(stone, v3(s, 0.09 + 0.2 * q, z), (0.143, 0.095, 0.145), grey(rng, 0.7, 0.92), ch=0.025)
        box(wood, v3(0, y - 0.015, z), (0.47, 0.022, 0.165), shade(OAK2, 1.12), ch=0.008)
    out(emit, 'ranchBlock', wood, None, stone)


def stack(emit):
    """Bales stacked two and one, a cat's favourite place."""
    rng = random.Random(621)
    straw, solid, hay = MB(), MB(), MB()
    for c, t in (((-0.5, 0.18, 0.0), 0.03), ((0.47, 0.18, 0.04), -0.05), ((-0.46, 0.18, 0.5), -0.02), ((0.5, 0.18, 0.52), 0.06), ((-0.04, 0.545, 0.05), 0.08), ((-0.5, 0.545, 0.42), 1.5)):
        bale(straw, solid, hay, rng, c, rot_y(t))
    wisps(hay, rng, v3(0, 0.01, 0.4), (1.3, 0.01, 1.0), 90, 0.26)
    out(emit, 'ranchBales', None, solid, None, straw, None, None, hay)


# ------------------------------------------------------------------ the course
def wing(wood, paint, solid, x, s, h=1.35, wide=0.62):
    """The stand at one end of a jump: two posts and slats, the inner post with cups for the pole."""
    for q, hh in ((0, h), (wide, h - 0.36)):
        px = x + s * q
        beam(wood, v3(px, 0.03, 0), v3(px, hh, 0), 0.04, 0.04, shade(CREAM, 1.0), ch=0.008)
        beam(wood, v3(px, 0.045, -0.34), v3(px, 0.045, 0.34), 0.04, 0.035, OAK, ch=0.008)
        for z in (-1, 1):
            beam(wood, v3(px, 0.3, z * 0.03), v3(px, 0.06, z * 0.28), 0.018, 0.022, OAK2, ch=0.004)
        lathe(solid, [(0.047, hh - 0.004), (0.05, hh + 0.02), (0.03, hh + 0.045), (0.0, hh + 0.05)], 10, RUST, at=(px, 0, 0))
    for q in range(5):
        y = 0.26 + 0.17 * q
        y1 = y + 0.0
        beam(paint, v3(x + s * 0.03, y + (0.05 if q == 4 else 0), 0), v3(x + s * (wide - 0.03), y1 - (0.12 if q == 4 else 0), 0), 0.012, 0.045, CREAM, ch=0.004)


def cup(solid, p, s):
    p = np.array(p, float)
    pts = [p + v3(0, 0.03 * -math.sin(a), 0.055 * math.cos(a)) for a in np.linspace(-0.1, math.pi + 0.1, 9)]
    tube(solid, pts, [0.011] * 9, 5, [shade(IRON, 1.5)] * 9, [Z0] * 9, squash=[(2.4, 0.5)] * 9, start_normal=v3(1, 0, 0))


def striped(mb, L, r, a, b, n=7):
    """A pole with painted bands, its middle at the origin."""
    for k in range(n):
        x0, x1 = -L + 2 * L * k / n, -L + 2 * L * (k + 1) / n
        cylinder(mb, v3(x0, 0, 0), v3(x1, 0, 0), r, r, 12, a if k % 2 == 0 else b, cap=k in (0, n - 1))


HALF = 1.75                         # half a jump, between its stands


def jumps(emit):
    rng = random.Random(622)
    # poles
    for name, c in (('ranchPole', hexc('#c8452f')), ('ranchPoleB', hexc('#2f6f8e'))):
        solid = MB()
        striped(solid, HALF + 0.02, 0.048, c, CREAM)
        out(emit, name, None, solid)
    # upright: two stands, a pole at 0.62 and one below at 0.3 (the poles are separate)
    for name, low in (('ranchStands', (0.34, 0.68)),):
        wood, solid, paint = MB(), MB(), MB()
        for s in (-1, 1):
            wing(wood, paint, solid, s * (HALF + 0.07), s)
            for y in low:
                cup(solid, v3(s * (HALF + 0.0), y, 0.0), s)
        out(emit, name, wood, solid, None, None, None, paint)
    # two trunks, the second on the first, held by stakes
    wood, solid = MB(), MB()
    for z, y, r, sd in ((-0.24, 0.2, 0.225, 1), (0.23, 0.18, 0.21, 2), (0.0, 0.49, 0.185, 3)):
        n = 9
        pts = [v3(-HALF - 0.25 + (2 * HALF + 0.5) * i / (n - 1), y + 0.012 * math.sin(i * 1.7 + sd), z + 0.014 * math.sin(i * 1.3 + sd)) for i in range(n)]
        tube(wood, pts, [r * (1 + 0.05 * math.sin(i * 2.3 + sd)) for i in range(n)], 14, [shade(OLD, 0.78 + 0.1 * (i % 2)) for i in range(n)], [Z0] * n)
        for e in (-1, 1):
            lathe(wood, [(r * 0.98, 0.0), (r * 0.6, 0.006), (0.0, 0.008)], 14, shade(PEELED, 0.85), at=(e * (HALF + 0.25), y + 0.012 * math.sin((0 if e < 0 else 8) * 1.7 + sd), z + 0.014 * math.sin((0 if e < 0 else 8) * 1.3 + sd)), M=rot_z(-e * math.pi / 2))
    for x in (-1.45, 1.45):
        for s in (-1, 1):
            pole(wood, v3(x, -0.4, s * 0.5), v3(x, 0.62, s * 0.3), 0.036, shade(PEELED, 0.8), 0.03, 8, 0.004, x + s, 2)
        coil_round(solid, v3(x, 0.53, 0), 0.31, 2, 0.013, seg=20, sides=5)
    out(emit, 'ranchLogs', wood, solid)
    # a low wall of field stones with a pole's width of turf on top
    stone, hay = MB(), MB()
    field_wall(stone, rng, (HALF + 0.35, 0), (-HALF - 0.35, 0), -0.25, 0.62, 0.23)
    out(emit, 'ranchWall', None, None, stone)
    # a hedge of brushwood in a box
    wood, solid, hay = MB(), MB(), MB()
    for s in (-1, 1):
        for q in range(2):
            box(wood, v3(0, 0.11 + 0.18 * q, s * 0.24), (HALF + 0.1, 0.087, 0.016), shade(WARM, rng.uniform(0.85, 1.05)), ch=0.005)
        for x in (-HALF - 0.06, -0.6, 0.6, HALF + 0.06):
            beam(wood, v3(x, -0.3, s * 0.27), v3(x, 0.42, s * 0.27), 0.032, 0.022, OAK, ch=0.006)
        box(wood, v3(s * (HALF + 0.09), 0.2, 0), (0.016, 0.175, 0.24), shade(WARM, 0.95), ch=0.005)
    for k in range(365):
        x, z = rng.uniform(-HALF, HALF), rng.uniform(-0.19, 0.19)
        h = rng.uniform(0.6, 0.78) + 0.03 * math.sin(x * 5)
        e = v3(x + rng.uniform(-0.09, 0.09), h, z * 1.25 + rng.uniform(-0.05, 0.05))
        g = rng.random()
        c = mix(hexc('#4c6a2c'), hexc('#86a045'), g) if rng.random() < 0.72 else mix(hexc('#7d5a34'), hexc('#a8834c'), g)
        cylinder(hay, v3(x, 0.24, z), e, 0.009, 0.005, 4, shade(c, 0.55), cap=False, col1=c)
        if k % 3 == 0:                                       # leaves at the tips
            for q in range(3):
                a = rng.uniform(0, math.tau)
                d = v3(math.cos(a), 0.8, math.sin(a)) * 0.055
                sd = norm(np.cross(d, UP)) * 0.013
                for sg in (1, -1):
                    ids = [hay.add(e - d * 0.4, UP, shade(c, 0.8)), hay.add(e + sd, UP, c), hay.add(e + d, UP, shade(c, 1.25)), hay.add(e - sd, UP, c)]
                    hay.quad(*(ids if sg > 0 else ids[::-1]))
    out(emit, 'ranchBrush', wood, solid, None, None, None, None, hay)
    # painted barrels on their sides
    wood, solid = MB(), MB()
    for k in range(5):
        x = -HALF + 0.35 + (2 * HALF - 0.7) * k / 4
        col = (hexc('#c8452f'), CREAM, hexc('#2f6f8e'), CREAM, hexc('#c8452f'))[k]
        prof = [(0.0, -0.34), (0.23, -0.34), (0.245, -0.33), (0.285, -0.12), (0.292, 0.0), (0.285, 0.12), (0.245, 0.33), (0.23, 0.34), (0.0, 0.34)]
        lathe(solid, [(r, y) for r, y in prof], 20, col, at=(x, 0.295, 0), M=rot_x(math.pi / 2) , cols=[shade(col, f) for f in (0.7, 0.8, 0.95, 1.0, 1.05, 1.0, 0.95, 0.8, 0.7)])
        for y in (-0.27, -0.13, 0.13, 0.27):
            torus(solid, v3(x, 0.295, y), 0.262 + 0.027 * (abs(y) < 0.2), 0.008, IRON, 20, 4, M=rot_x(math.pi / 2))
    for s in (-1, 1):
        beam(wood, v3(-HALF, 0.04, s * 0.2), v3(HALF, 0.04, s * 0.2), 0.045, 0.045, OAK, ch=0.01)
    out(emit, 'ranchBarrels', wood, solid)
    # start and finish: two posts with a bunting board, one of them carrying the bell
    wood, solid, paint = MB(), MB(), MB()
    pole(wood, v3(0, -0.5, 0), v3(0, 2.25, 0), 0.055, shade(CREAM, 1.0), 0.045, 10, 0.003, 1, 5)
    lathe(solid, [(0.047, 2.25), (0.07, 2.28), (0.06, 2.34), (0.0, 2.37)], 12, hexc('#c9963a'))
    for q in range(3):
        cylinder(solid, v3(0, 0.5 + 0.55 * q, 0), v3(0, 0.75 + 0.55 * q, 0), 0.0565 - 0.002 * q, 0.056 - 0.002 * q, 12, RUST, cap=False)
    box(paint, v3(0.3, 1.98, 0), (0.24, 0.16, 0.012), CREAM, ch=0.005)
    for y in (1.86, 2.1):
        cylinder(solid, v3(0.0, y, 0), v3(0.1, y, 0), 0.008, 0.008, 6, IRON)
    out(emit, 'ranchMark', wood, solid, None, None, None, paint)
    # the bell post
    wood, solid = MB(), MB()
    pole(wood, v3(0, -0.6, 0), v3(0, 2.4, 0), 0.08, shade(OLD, 1.0), 0.065, 11, 0.006, 2, 6)
    beam(wood, v3(-0.05, 2.24, 0), v3(0.62, 2.24, 0), 0.036, 0.045, OAK, ch=0.01)
    beam(wood, v3(0.04, 1.86, 0), v3(0.4, 2.2, 0), 0.026, 0.03, OAK2, ch=0.006)
    lathe(wood, [(0.066, 2.395), (0.09, 2.42), (0.0, 2.5)], 11, shade(OLD, 1.1))
    bolt(solid, v3(0.0, 2.24, 0.075), v3(0, 0, 1), 0.022)
    box(wood, v3(0, 1.5, 0.085), (0.34, 0.2, 0.014), shade(OAK2, 1.25), ch=0.006)
    out(emit, 'ranchBellPost', wood, solid)
    solid = MB()                                            # the bell hangs from the origin
    B = hexc('#c79a3e')
    lathe(solid, [(0.0, -0.05), (0.03, -0.05), (0.06, -0.07), (0.075, -0.12), (0.085, -0.19), (0.118, -0.245), (0.122, -0.26), (0.108, -0.26), (0.075, -0.19), (0.0, -0.08)], 22, B, cols=[shade(B, f) for f in (0.9, 1, 1.1, 1.0, 1.0, 1.15, 1.2, 0.7, 0.5, 0.4)])
    torus(solid, v3(0, -0.028, 0), 0.026, 0.007, shade(IRON, 1.2), 12, 5, M=rot_x(math.pi / 2))
    cylinder(solid, v3(0, -0.1, 0), v3(0, -0.25, 0), 0.005, 0.005, 5, IRON); sphere(solid, v3(0, -0.262, 0), 0.02, IRON, 8)
    rope(solid, v3(0, -0.27, 0), v3(0, -0.62, 0), 0, 0.007, 5, 5); sphere(solid, v3(0, -0.63, 0), 0.02, shade(ROPE, 0.9), 7)
    out(emit, 'ranchBell', None, solid)


# ------------------------------------------------------------------ things held in the hands
def held(emit):
    rng = random.Random(623)
    # a grooming brush: the palm lies on +Y, the bristles look down
    wood, solid = MB(), MB()
    n = 26
    prof = [(0.0, 0.94), (0.006, 1.0), (0.016, 0.98), (0.022, 0.86)]
    rows = []
    for y, k in prof:
        rows.append([wood.add(v3(0.043 * k * math.cos(math.tau * i / n), y, 0.088 * k * math.copysign(abs(math.sin(math.tau * i / n)) ** 0.8, math.sin(math.tau * i / n))), norm(v3(math.cos(math.tau * i / n), 0.3 + y * 40, math.sin(math.tau * i / n))), shade(WARM, 0.8 + 8 * y)) for i in range(n)])
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            wood.quad(a[i], b[i], b[j], a[j])
    m = wood.add(v3(0, 0.025, 0), UP, shade(WARM, 1.05))
    for i in range(n):
        wood.tri(m, rows[-1][(i + 1) % n], rows[-1][i])
    for i in range(9):
        for j in range(19):
            x, z = -0.036 + 0.009 * i, -0.081 + 0.009 * j
            if (x / 0.04) ** 2 + (z / 0.085) ** 2 > 1:
                continue
            cylinder(solid, v3(x, 0.001, z), v3(x * 1.08, -0.021, z * 1.04), 0.0038, 0.003, 3, shade(hexc('#4a382a'), rng.uniform(0.8, 1.4)), cap=False)
    pts = [v3(0.046 * math.cos(a), 0.016 + 0.052 * math.sin(a), 0) for a in np.linspace(0, math.pi, 13)]
    tube(solid, pts, [0.016] * 13, 5, [LEATHER] * 13, [Z0] * 13, squash=[(1.0, 0.13)] * 13, start_normal=v3(0, 0, 1))
    out(emit, 'ranchBrushHand', wood, solid)
    # a carrot, its tip along +Z, the fist at the origin
    def carrot(mb, M, c, s=1.0, green=True, sides=12):
        O = hexc('#e8762a')
        c = np.array(c, float)
        ts = np.linspace(0, 1, 10 if sides > 8 else 5)
        r = [0.012, 0.021, 0.0225, 0.021, 0.019, 0.0165, 0.014, 0.011, 0.007, 0.0015] if sides > 8 else [0.012, 0.022, 0.019, 0.0125, 0.0015]
        tube(mb, [c + M @ (v3(0.003 * math.sin(t * 5), 0.002 * math.sin(t * 7), -0.05 + 0.2 * t) * s) for t in ts], [q * s for q in r], sides, [shade(O, 0.92 + 0.13 * (i % 2)) for i in range(10)], [Z0] * 10)
        if green:
            for k in range(9 if sides > 8 else 4):
                a = math.tau * k / (9 if sides > 8 else 4)
                o = v3(math.cos(a) * 0.03, math.sin(a) * 0.03, -0.075 - 0.012 * (k % 3))
                tube(mb, [c + M @ (v3(0, 0, -0.048) * s), c + M @ ((v3(0, 0, -0.05) + o * 0.55) * s), c + M @ ((v3(0, 0, -0.055) + o * 1.25) * s)], [0.0032 * s, 0.0028 * s, 0.001 * s], 5, [hexc('#5f8a34'), hexc('#7ba63f'), hexc('#8fbb4c')], [Z0] * 3)
    solid = MB()
    carrot(solid, np.eye(3), (0, 0, 0))
    out(emit, 'ranchCarrot', None, solid)
    # the basket of carrots
    solid = MB()
    woven(solid, (0, 0, 0), [(0.17, 0.0), (0.2, 0.1), (0.225, 0.2)], 20, 0.0135, ribs=8)
    for k in range(17):
        a = rng.uniform(0, math.tau)
        r = 0.13 * math.sqrt(rng.random())
        M = rot_y(rng.uniform(0, math.tau)) @ rot_x(rng.uniform(-0.3, 0.35))
        carrot(solid, M, (r * math.cos(a), 0.16 + 0.055 * (k // 6) + rng.uniform(-0.01, 0.02), r * math.sin(a)), 1.05, k > 6, 6)
    out(emit, 'ranchCarrots', None, solid)
    # the box of brushes: a tray with a handle
    wood, solid = MB(), MB()
    for s in (-1, 1):
        box(wood, v3(0, 0.07, s * 0.13), (0.24, 0.065, 0.009), shade(WARM, 1.05), ch=0.004)
        box(wood, v3(s * 0.232, 0.12, 0), (0.009, 0.115, 0.125), shade(WARM, 0.98), ch=0.004)
    box(wood, v3(0, 0.012, 0), (0.23, 0.01, 0.125), shade(WARM, 0.85), ch=0.003)
    cylinder(wood, v3(-0.24, 0.2, 0), v3(0.24, 0.2, 0), 0.014, 0.014, 9, PEELED)
    for x, z, t in ((-0.13, 0.05, 0.3), (0.05, -0.05, -0.4)):
        M = rot_y(t)
        box(wood, v3(x, 0.05, z), (0.075, 0.012, 0.035), shade(WARM, 1.2), M=M, ch=0.008)
        box(solid, v3(x, 0.03, z), (0.07, 0.012, 0.032), hexc('#53402e'), M=M, ch=0.002)
    tube(solid, [v3(0.12, 0.03, 0.07), v3(0.15, 0.05, 0.06), v3(0.2, 0.1, 0.04), v3(0.205, 0.17, 0.045), v3(0.18, 0.19, 0.05)], [0.012, 0.011, 0.006, 0.0055, 0.003], 7, [LEATHER, LEATHER, TIN, TIN, TIN], [Z0] * 5)
    torus(solid, v3(0.02, 0.035, 0.08), 0.045, 0.011, hexc('#c9b083'), 16, 6)
    out(emit, 'ranchTray', wood, solid)
    # an armful of hay
    hay = MB()
    hay_heap(hay, rng, v3(0, -0.05, 0), (0.24, 0.17, 0.16), 7, n=16)
    wisps(hay, rng, v3(0, -0.05, 0), (0.2, 0.06, 0.12), 40, 0.3, up=0.2)
    out(emit, 'ranchHay', None, None, None, None, None, None, hay)


def beach_post(emit):
    """The tying post at the end of the bridle path: one bleached trunk with two rings and a carved horse's head."""
    wood, solid, stone = MB(), MB(), MB()
    rng = random.Random(624)
    T = (1.1, 1.05, 0.97)
    for x in (-1.1, 1.1):
        pole(wood, v3(x, -0.7, 0), v3(x, 1.12, 0), 0.11, shade(T, 0.95), 0.1, 12, 0.01, x, 6)
        for k in range(6):
            a = math.tau * k / 6 + x
            box(stone, v3(x + math.cos(a) * 0.19, 0.02, math.sin(a) * 0.19), (rng.uniform(0.08, 0.13), 0.1, 0.09), grey(rng, 0.8, 1.0), M=rot_y(-a), ch=0.025)
        coil_round(solid, v3(x, 0.86, 0), 0.108, 5, 0.013, seg=16, sides=5)
        # the head
        s = 1 if x > 0 else -1
        c = v3(x, 1.1, 0)
        q = lambda a, y, z=0.0: c + v3(s * a, y, z)
        tube(wood, [q(0, -0.02), q(0.0, 0.1), q(0.02, 0.22), q(0.07, 0.32), q(0.16, 0.335), q(0.27, 0.27), q(0.33, 0.225)], [0.1, 0.092, 0.08, 0.072, 0.06, 0.046, 0.036], 12, [shade(T, 0.96)] * 7, [Z0] * 7, squash=[(1.0, 0.72)] * 7, start_normal=v3(1, 0, 0))
        for e in (-1, 1):
            tube(wood, [q(0.05, 0.37, e * 0.03), q(0.04, 0.43, e * 0.036), q(0.045, 0.47, e * 0.034)], [0.02, 0.016, 0.003], 6, [T] * 3, [Z0] * 3)
            sphere(wood, q(0.145, 0.352, e * 0.042), 0.011, (0.12, 0.1, 0.09), 7)
            sphere(wood, q(0.325, 0.235, e * 0.022), 0.006, (0.15, 0.12, 0.1), 5)
        for k in range(8):
            t = k / 7
            p = q(-0.085 + 0.09 * t, 0.06 + 0.33 * t)
            box(wood, p, (0.022, 0.03, 0.012 + 0.006 * (k % 2)), shade(T, 0.8), M=rot_z(-s * (0.3 + 0.5 * t)), ch=0.006)
    pole(wood, v3(-1.0, 0.82, 0), v3(1.0, 0.82, 0), 0.06, shade(T, 0.98), 0.056, 10, 0.012, 4, 7)
    for x in (-0.45, 0.45):
        torus(solid, v3(x, 0.82, 0), 0.064, 0.008, IRON, 14, 5, M=rot_z(math.pi / 2)); torus(solid, v3(x, 0.725, 0), 0.036, 0.007, shade(IRON, 1.3), 14, 5, M=rot_z(math.pi / 2))
    out(emit, 'ranchBeachPost', wood, solid, stone)


def build_wood_ranch(emit):
    for f in (stable, door, fence, leaf, entry, hitch, trough, rack, barrow, block, stack, jumps, held, beach_post):
        f(emit)
