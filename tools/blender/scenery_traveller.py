"""What the traveller carries (src/game/travel/ puts it where it is wanted).

travCase    a small green suitcase lying flat, y = 0 under it, its handle towards +Z: the lower half, with its lining
travLid     the upper half, closed, with its hinge in the origin (it belongs at HINGE): turned about X by a negative angle it opens
travLabel1 .. 5   the luggage labels, each where it is stuck, in the space of the lid
travStraps  two woven bands that hold the case on a goat's back, in the space of the goat's model at rest (the case at BACK)
travTicket, travPunched   the day ticket, held by its left edge in the origin, reaching out along +X, face to +Z; the second with its hole
travPunch   a conductor's punch: the grip in the origin, the jaws at +Z 0.11
travGrass   a bundle of grass, folded over and tied, y = 0 under it, 0.2 m long along X
travCard    the postcard: 0.15 x 0.1, picture to +Z, middle in the origin
"""
import math
import os
import random
import re

import numpy as np
from kit import MB, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import out
from skit import sphere, torus

HX, HZ, R = 0.19, 0.135, 0.022                 # half the length and width, and the radius of the corners seen from above
SPLIT, TALL, WALL = 0.082, 0.128, 0.005
HINGE = (0.0, SPLIT, -HZ)
BACK = (0.0, 0.692, -0.02)
GREEN, DARK, LEATHER, SEAM, BRASS = hexc('#4f7a62'), hexc('#2c5c44'), hexc('#7d4b2a'), hexc('#d8b98a'), hexc('#d0a850')
RED, STRIPE = hexc('#b2402f'), hexc('#efdcae')

src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'textures', 'make_traveller_art.py')).read()
ART = eval(re.search(r'ART = (\{.*?\n\})', src, re.S).group(1))


def uv_of(name, px, py):
    """A place on the sheet, in pixels from the upper left corner of the picture `name`."""
    x, y, w, h = ART[name]
    return ((x + min(w - .8, max(.8, px))) / 1024, (y + min(h - .8, max(.8, py))) / 512)


def rim(inset=0.0, n=6):
    """The outline of the case from above, and which way it looks at each point: counter-clockwise about +Y."""
    r = max(0.003, R - inset)
    out_ = []
    for cx, cz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            d = v3(math.cos(a), 0, math.sin(a))
            out_.append((v3(cx * (HX - R), 0, cz * (HZ - R)) + d * r, d))
    return out_


def shell(mb, y0, y1, up, col, inside):
    """Half a suitcase: `up` 1 opens upwards (the case), -1 downwards (the lid). y0 is the closed side, y1 the rim."""
    s = 1 if y1 > y0 else -1
    B = 0.012
    levels = [(B, 0, -1.0), (B * .45, B * .12, -.75), (B * .12, B * .45, -.4), (0, B, 0.0), (0, abs(y1 - y0), 0.0)]
    rows = []
    for inset, dy, lean in levels:
        rows.append([mb.add(p + v3(0, y0 + s * dy, 0), norm(d * (1 + lean) + v3(0, s * lean, 0)), shade(col, .94 + .06 * (1 + lean))) for p, d in rim(inset)])
    n = len(rows[0])

    def quad(a, b, c, d):
        mb.quad(*((a, b, c, d) if s < 0 else (d, c, b, a)))
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            quad(a[i], a[(i + 1) % n], b[(i + 1) % n], b[i])
    c = mb.add(v3(0, y0, 0), v3(0, -s, 0), col)
    for i in range(n):
        mb.tri(*((rows[0][(i + 1) % n], rows[0][i], c) if s < 0 else (rows[0][i], rows[0][(i + 1) % n], c)))
    # the rim, the inside of the wall, the floor
    a = [mb.add(p + v3(0, y1, 0), v3(0, s, 0), LEATHER) for p, d in rim()]
    b = [mb.add(p + v3(0, y1, 0), v3(0, s, 0), LEATHER) for p, d in rim(WALL)]
    e = [mb.add(p + v3(0, y1, 0), -d, inside) for p, d in rim(WALL)]
    f = [mb.add(p + v3(0, y0 + s * WALL, 0), -d, shade(inside, .62)) for p, d in rim(WALL)]
    for P, Q in ((a, b), (e, f)):
        for i in range(n):
            quad(P[i], P[(i + 1) % n], Q[(i + 1) % n], Q[i])
    g = [mb.add(p + v3(0, y0 + s * WALL, 0), v3(0, s, 0), shade(inside, .7)) for p, d in rim(WALL)]
    c = mb.add(v3(0, y0 + s * WALL, 0), v3(0, s, 0), inside)
    for i in range(n):
        mb.tri(*((g[(i + 1) % n], g[i], c) if s > 0 else (g[i], g[(i + 1) % n], c)))
    # a stitched band of leather along the rim
    band = 0.013
    p0 = [mb.add(p + d * .0022 + v3(0, y1, 0), d, LEATHER) for p, d in rim()]
    p1 = [mb.add(p + d * .0022 + v3(0, y1 - s * band, 0), d, shade(LEATHER, .9)) for p, d in rim()]
    p2 = [mb.add(p + v3(0, y1 - s * (band + .0012), 0), d, shade(LEATHER, .6)) for p, d in rim()]
    for P, Q in ((p1, p0), (p2, p1)):
        for i in range(n):
            quad(P[i], P[(i + 1) % n], Q[(i + 1) % n], Q[i])
    run = stitches(rim(-.0026), 0.0105)
    for p, d, t in run:
        M = np.stack([t, v3(0, 1, 0), d], 1)
        box(mb, p + v3(0, y1 - s * band * .78, 0), (.0032, .0007, .0006), SEAM, M=M, ch=0)


def stitches(line, step):
    pts = [p for p, _ in line] + [line[0][0]]
    out_, left = [], step
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        l = float(np.linalg.norm(b - a))
        if l < 1e-6:
            continue
        t = (b - a) / l
        while left < l:
            out_.append((a + t * left, norm(v3(-t[2], 0, t[0]) * -1), t)); left += step
        left -= l
    return out_


def caps(mb, y0, s):
    """Leather over the four corners, held by rivets. y0: the closed side; s: which way the rim lies."""
    E, up = 0.0022, 0.034
    for cx, cz in ((1, 1), (-1, 1), (-1, -1), (1, -1)):
        c = v3(cx * (HX - R), 0, cz * (HZ - R))
        a0 = math.atan2(cz, cx)
        # along one side, round the corner, along the other
        dirs = [a0 - math.pi / 4 + math.pi / 2 * i / 6 for i in range(7)]
        first, last = v3(math.cos(dirs[0]), 0, math.sin(dirs[0])), v3(math.cos(dirs[-1]), 0, math.sin(dirs[-1]))
        L = .02
        side = [(c + first * (R + E) - last * L, first)] + [(c + v3(math.cos(a), 0, math.sin(a)) * (R + E), v3(math.cos(a), 0, math.sin(a))) for a in dirs] + [(c + last * (R + E) - first * L, last)]
        B = .012
        prof = [(up, 0.0, 0.0), (B, 0.0, 0.0), (B * .45, B * .12, -.4), (B * .1, B * .45, -.75), (-E, B, -1.0)]      # height over the closed side, how far in, lean
        rows = []
        for h, inset, lean in prof:
            rows.append([mb.add(p - d * inset + v3(0, y0 + s * h, 0), norm(d * (1 + lean) + v3(0, s * lean, 0)), LEATHER if h < up else shade(LEATHER, .82)) for p, d in side])
        n = len(side)
        flip = s < 0
        for a, b in zip(rows, rows[1:]):
            for i in range(n - 1):
                q = (a[i], a[i + 1], b[i + 1], b[i])
                mb.quad(*(q[::-1] if flip else q))
        # the rounded tongue on the flat side
        top = [mb.add(p - d * B + v3(0, y0 - s * E, 0), v3(0, -s, 0), LEATHER) for p, d in side]
        m = mb.add(c - (first + last) * .004 + v3(0, y0 - s * E, 0), v3(0, -s, 0), LEATHER)
        tip = c - (first + last) * .013
        for i in range(n - 1):
            t = (top[i], top[i + 1], m)
            mb.tri(*(t[::-1] if flip else t))
        q0, q1 = side[0][0] - first * B, side[-1][0] - last * B
        arc = [mb.add(q1 + (q0 - q1) * k / 6 + (tip - (q0 + q1) / 2) * math.sin(math.pi * k / 6) * .9 + v3(0, y0 - s * E, 0), v3(0, -s, 0), LEATHER) for k in range(7)]
        for i in range(6):
            t = (arc[i], arc[i + 1], m)
            mb.tri(*(t[::-1] if flip else t))
        for p in (c - first * .002 + last * .006, c - last * .002 + first * .006):
            sphere(mb, p + v3(0, y0 - s * E, 0), .0032, BRASS, 8, squash=(1, .5, 1))


def gingham(y, up):
    """The checked lining, laid flat at the height y and looking up (1) or down (-1)."""
    mb = MB()
    n = v3(0, up, 0)
    ids = [mb.add(p + v3(0, y, 0), n, (1, 1, 1), uv_of('lining', 100 + p[0] * 500, 80 + p[2] * 560)) for p, d in rim(WALL + .001)]
    c = mb.add(v3(0, y, 0), n, (1, 1, 1), uv_of('lining', 100, 80))
    for i in range(len(ids)):
        a, b = ids[i], ids[(i + 1) % len(ids)]
        mb.tri(*((a, b, c) if up < 0 else (b, a, c)))
    return mb


def case(emit):
    solid = MB()
    shell(solid, 0.0, SPLIT, 1, GREEN, hexc('#c9a88c'))
    caps(solid, 0.0, 1)
    z = HZ + .002
    # the handle on its two rings
    for s in (-1, 1):
        box(solid, v3(s * .052, .05, z), (.011, .009, .002), BRASS, ch=.001)
        torus(solid, v3(s * .052, .05, z + .009), .0075, .0017, BRASS, 14, 6, M=rot_z(math.pi / 2))
    arch = [v3(.052 * math.cos(a), .05, z + .011 + .026 * math.sin(a) ** .55) for a in np.linspace(0.02, math.pi - .02, 15)]
    fat = [.0042 + .0034 * math.sin(math.pi * i / 14) ** .5 for i in range(15)]
    tube(solid, arch, fat, 9, [LEATHER] * 15, [(0, 0)] * 15)
    # the lower halves of two latches, and three hinges
    for s in (-1, 1):
        box(solid, v3(s * .115, SPLIT - .018, z), (.0135, .0125, .0022), BRASS, ch=.0012)
        sphere(solid, v3(s * .115, SPLIT - .02, z + .002), .0042, shade(BRASS, 1.1), 8)
    for x in (-.12, .12):
        cylinder(solid, v3(x - .016, SPLIT, -HZ - .003), v3(x + .016, SPLIT, -HZ - .003), .0036, .0036, 8, BRASS)
        box(solid, v3(x, SPLIT - .012, -HZ - .002), (.016, .01, .0012), BRASS, ch=0)
    out(emit, 'travCase', solid=solid, art_post=gingham(WALL + .0006, 1))

    lid = MB()
    shell(lid, TALL, SPLIT, -1, GREEN, hexc('#c9a88c'))
    caps(lid, TALL, -1)
    for s in (-1, 1):
        box(lid, v3(s * .115, SPLIT + .007, z + .001), (.0095, .012, .0026), shade(BRASS, 1.06), ch=.0012)
    for x in (-.12, .12):
        box(lid, v3(x, SPLIT + .012, -HZ - .002), (.016, .01, .0012), BRASS, ch=0)
    lining = gingham(TALL - WALL - .0006, -1)
    move = -v3(*HINGE)
    for mb in (lid, lining):
        mb.v = [tuple(np.array(p) + move) for p in mb.v]
    out(emit, 'travLid', solid=lid, art_post=lining)


def arc(cx, cy, r, a0, a1, n):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


#         outline on its picture (pixels), the middle on the lid seen with the handle up (to the right, up), turn, size of 160 pixels
LABELS = [
    (arc(80, 80, 75, 0, 360, 36)[:-1], (-.098, .040), .14, .118),
    (arc(141, 34.5, 15, -90, 0, 5) + arc(141, 125.5, 15, 0, 90, 5) + arc(19, 125.5, 15, 90, 180, 5) + arc(19, 34.5, 15, 180, 270, 5), (.050, .058), -.09, .118),
    (arc(80, 75, 69.5, 180, 360, 20) + [(149.5, 154.5), (10.5, 154.5)], (.112, -.048), .08, .110),
    ([(80 + 78 * math.cos(math.radians(30 + 60 * i)), 80 + 78 * math.sin(math.radians(30 + 60 * i))) for i in range(6)], (-.002, -.052), -.2, .106),
    ([(15, 10.5), (145, 10.5), (145, 82.5), (130, 117.5), (80, 153.5), (30, 117.5), (15, 82.5)], (-.112, -.066), .22, .098),
]


def labels(emit):
    for k, (line, (u0, v0), a, size) in enumerate(LABELS):
        mb = MB()
        m = size / 160
        lift = .0006 + .00035 * k
        ids = []
        mid = (sum(p[0] for p in line) / len(line), sum(p[1] for p in line) / len(line))
        for px, py in [mid] + line:
            x, y = (px - 80) * m, (80 - py) * m
            u, v = u0 + x * math.cos(a) - y * math.sin(a), v0 + x * math.sin(a) + y * math.cos(a)
            # (seen from above with the handle up, the case's +X lies to the left)
            ids.append(mb.add(v3(-u, TALL + lift, v) - v3(*HINGE), v3(0, 1, 0), (1, 1, 1), uv_of(f'label{k + 1}', px, py)))
        n = len(line)
        p = [np.array(mb.v[i]) for i in ids]
        turn = np.cross(p[1] - p[0], p[2] - p[0])[1] > 0
        for i in range(n):
            t = (ids[0], ids[1 + i], ids[1 + (i + 1) % n])
            mb.tri(*(t if turn else t[::-1]))
        emit(f'travLabel{k + 1}', 'art-post', 0, mb)


def straps(emit):
    solid = MB()
    y0 = BACK[1]
    for z in (-.098, .062):
        zz = z + BACK[2] + .018
        # over the case from edge to edge, down its sides, and round the belly
        belly = [v3(.150 * math.cos(a), .528 + .180 * math.sin(a), zz) for a in np.linspace(.62, -math.pi - .62, 34)]
        top = y0 + TALL + .0035
        side = HX + .004
        line = [v3(-side, y0 + .03, zz), v3(-side, top - .014, zz), v3(-side + .004, top - .004, zz), v3(-side + .014, top, zz), v3(0, top, zz), v3(side - .014, top, zz), v3(side - .004, top - .004, zz), v3(side, top - .014, zz), v3(side, y0 + .03, zz), v3(side - .012, y0 - .004, zz)]
        loop = line + belly + [v3(-side + .012, y0 - .004, zz), line[0]]
        ribbon(solid, loop, .0105, .0022, v3(0, 0, 1))
        # the buckle at the side of the case
        bx = side + .003
        for dy in (-.011, .011):
            box(solid, v3(bx, y0 + .07 + dy, zz), (.0018, .0022, .0145), BRASS, ch=0)
        for dz in (-.0145, .0145):
            box(solid, v3(bx, y0 + .07, zz + dz), (.0018, .0125, .0022), BRASS, ch=0)
        box(solid, v3(bx + .001, y0 + .072, zz), (.0014, .012, .0014), BRASS, ch=0)
    out(emit, 'travStraps', solid=solid)


def ribbon(mb, pts, half, thick, across):
    """A flat band along the points, `across` its width, with a pale stripe down the middle."""
    n = len(pts)
    rows = []
    for i in range(n):
        t = norm(pts[min(n - 1, i + 1)] - pts[max(0, i - 1)])
        nrm = norm(np.cross(across, t))
        rows.append((pts[i], nrm))
    mid = sum(pts) / n
    if float(np.dot(rows[n // 5][1], rows[n // 5][0] - mid)) < 0:
        rows = [(p, -q) for p, q in rows]
    for a, b, col in ((-1, -.34, RED), (-.34, .34, STRIPE), (.34, 1, RED)):
        ids = [(mb.add(p + across * half * a + q * thick, q, col), mb.add(p + across * half * b + q * thick, q, col)) for p, q in rows]
        for i in range(n - 1):
            face(mb, ids[i][0], ids[i][1], ids[i + 1][1], ids[i + 1][0], rows[i][1])
    for s in (-1, 1):
        ids = [(mb.add(p + across * half * s + q * thick, across * s, shade(RED, .8)), mb.add(p + across * half * s, across * s, shade(RED, .6))) for p, q in rows]
        for i in range(n - 1):
            face(mb, ids[i][0], ids[i][1], ids[i + 1][1], ids[i + 1][0], across * s)


def face(mb, a, b, c, d, n):
    p = [np.array(mb.v[k]) for k in (a, b, c)]
    q = (a, b, c, d)
    mb.quad(*(q if float(np.dot(np.cross(p[1] - p[0], p[2] - p[0]), n)) > 0 else q[::-1]))


def tickets(emit):
    w, h = .086, .043
    for name, hole in (('travTicket', False), ('travPunched', True)):
        mb = MB()
        for s in (1, -1):
            def at(px, py):
                x, y = px / 224 * w, (56 - py) / 112 * h
                return mb.add(v3(x, y, s * .0004), v3(0, 0, s), (1, 1, 1), uv_of('ticket', px if s > 0 else 224 - px, py))
            H = (176, 34, 9.5)
            if not hole:
                q = [at(0, 112), at(224, 112), at(224, 0), at(0, 0)]
                mb.quad(*(q if s > 0 else q[::-1]))
                continue
            # a star-shaped hole, as the punch of this line cuts it: the card round it in a fan of quads
            n = 40
            inner, outer = [], []
            for i in range(n):
                a = math.tau * i / n
                r = H[2] * (1 if i % 8 == 0 else .74 if i % 8 in (1, 7) else .55 if i % 8 in (2, 6) else .47)
                inner.append(at(H[0] + r * math.cos(a), H[1] + r * math.sin(a)))
                c, d = math.cos(a), math.sin(a)
                k = min((224 - H[0]) / c if c > 1e-9 else -H[0] / c if c < -1e-9 else 1e9, (112 - H[1]) / d if d > 1e-9 else -H[1] / d if d < -1e-9 else 1e9)
                outer.append((H[0] + k * c, H[1] + k * d))
            ids = [at(*p) for p in outer]
            for i in range(n):
                j = (i + 1) % n
                p, q = outer[i], outer[j]
                quad = (inner[i], ids[i], ids[j], inner[j])
                mb.quad(*(quad[::-1] if s > 0 else quad))
                if abs(p[0] - q[0]) > 1e-6 and abs(p[1] - q[1]) > 1e-6:       # a corner of the card between two spokes
                    cx = 224 if max(p[0], q[0]) > 223.9 else 0
                    cy = 112 if max(p[1], q[1]) > 111.9 else 0
                    t = (ids[i], at(cx, cy), ids[j])
                    mb.tri(*(t[::-1] if s > 0 else t))
        emit(name, 'art-post', 0, mb)


def punch(emit):
    solid = MB()
    steel, dark = hexc('#c3c6c9'), hexc('#8d9297')
    # two bowed handles that meet at a pin, and the short jaws in front of it
    for s in (-1, 1):
        pts = [v3(0, s * (.010 + .012 * math.sin(math.pi * min(1, t * 1.05)) + (.010 * (1 - t))), -.062 + .118 * t) for t in np.linspace(0, 1, 12)]
        tube(solid, pts, [.0042] * 12, 8, [steel] * 12, [(0, 0)] * 12, squash=[(1.0, 1.35)] * 12, start_normal=v3(0, 1, 0))
        sphere(solid, pts[0], .0055, steel, 8)
        box(solid, v3(0, s * .0075, .084), (.0075, .0048, .026), steel, ch=.0015)
    cylinder(solid, v3(-.011, 0, .058), v3(.011, 0, .058), .0065, .0065, 12, dark)
    cylinder(solid, v3(0, -.016, .1), v3(0, -.010, .1), .0055, .0055, 10, dark)
    out(emit, 'travPunch', solid=solid)


def grass(emit):
    rng = random.Random(43)
    solid = MB()
    for i in range(150):
        # out from the tie, round the fold and back over itself
        a, lay = rng.uniform(0, math.tau), rng.random()
        ry, rz = .008 + .018 * lay, .014 + .034 * lay
        oy, oz = ry * math.sin(a), rz * math.cos(a)
        end, fold = -.085 - rng.uniform(0, .045), .085 + rng.uniform(-.02, .02)
        col = mix(hexc('#7f9a3f'), hexc('#c5b25a'), rng.random() ** 1.3)
        w = rng.uniform(.0022, .0038)
        pts = []
        for t in np.linspace(0, 1, 8):
            x = end + (fold - end) * t
            spread = 1 + .75 * max(0, (abs(x) - .02)) / .08
            tie = .72 + .28 * min(1, abs(x) / .05)
            pts.append(v3(x, .03 + oy * spread * tie * (.8 if oy < 0 else 1), oz * spread * tie + rng.uniform(-.0015, .0015)))
        curl = rng.uniform(-.6, .6)
        blade(solid, pts, w, curl, col)
    for x in (-.004, .002, .008):
        torus(solid, v3(x, .03, 0), .0225, .0022, hexc('#c9a878'), 20, 6, M=rot_z(math.pi / 2))
    for s in (-1, 1):
        pts = [v3(.002, .052, 0) + v3(.006 * t * s, .008 * math.sin(math.pi * t), s * .03 * t) for t in np.linspace(0, 1, 6)]
        tube(solid, pts, [.0016] * 6, 5, [hexc('#c9a878')] * 6, [(0, 0)] * 6)
    low = min(p[1] for p in solid.v)
    solid.v = [(p[0], p[1] - low, p[2]) for p in solid.v]
    # two clover flowers tucked in with it
    for x, z in ((-.07, .018), (-.083, -.008)):
        for k in range(16):
            d = norm(v3(rng.uniform(-1, 1), rng.uniform(-.2, 1), rng.uniform(-1, 1)))
            sphere(solid, v3(x, .062, z) + d * .0065, .0034, mix(hexc('#e7a9c0'), hexc('#f7e3ea'), rng.random()), 5)
        tube(solid, [v3(x, .058, z), v3(x + .03, .045, z * .6), v3(x + .07, .034, z * .3)], [.0011] * 3, 4, [hexc('#7f9a3f')] * 3, [(0, 0)] * 3)
    out(emit, 'travGrass', solid=solid)


def blade(mb, pts, w, curl, col):
    n = len(pts)
    for s in (1, -1):
        ids = []
        for i, p in enumerate(pts):
            t = norm(pts[min(n - 1, i + 1)] - pts[max(0, i - 1)])
            q = norm(np.cross(t, v3(0, math.cos(curl), math.sin(curl))))
            nn = np.cross(q, t) * s
            k = w * (1 - .75 * abs(2 * i / (n - 1) - 1) ** 3)
            c = shade(col, .78 + .3 * i / n)
            ids.append((mb.add(p - q * k, nn, c), mb.add(p + q * k, nn, c)))
        for i in range(n - 1):
            face(mb, ids[i][0], ids[i][1], ids[i + 1][1], ids[i + 1][0], np.array(mb.n[ids[i][0]]))


def card(emit):
    mb = MB()
    for name, s in (('front', 1), ('back', -1)):
        q = [mb.add(v3(s * x * .075, y * .05, s * .0004), v3(0, 0, s), (1, 1, 1), uv_of(name, 168 + 168 * x, 112 - 112 * y)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        mb.quad(*q)
    emit('travCard', 'art-post', 0, mb)


def build_traveller(emit):
    case(emit); labels(emit); straps(emit); tickets(emit); punch(emit); grass(emit); card(emit)
