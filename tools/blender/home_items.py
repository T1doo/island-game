"""What turns a house one has built into a home (src/game/home, src/game/build/catalog.ts): picture frames in three sizes,
a string of small photos with fairy lights, a letter box, a wall clock, a wreath of shells, and the quilt of the bed.
In public/models/home.glb, see build_home.py.

What hangs on a wall has its origin in the middle of its picture, on the face of the wall, and looks out to +z.
The pictures themselves are drawn by the game: the sizes in PICTURES and LINE are repeated in src/game/home/shapes.ts.
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_build import BEAM, BRASS, CLAY, LEAF, LEAF2, LINEN
from scenery_beach import out as write
from skit import IRON, PAINT_WHITE, ROPE, WARM, WHITE, lathe, sheet, sphere, torus
from trade_items import T, smooth_profile

CARD = hexc('#f6f0e2')
# width and height of the picture that shows, width of the card round it
PICTURES = {'bFrame': (0.48, 0.36, 0.045), 'bFrameTall': (0.36, 0.48, 0.045), 'bFrameBig': (1.12, 0.70, 0.075)}
# the string of photos: where each card hangs (x), how it is turned
LINE = [(-0.56, 0.05), (-0.28, -0.035), (0.0, 0.02), (0.28, 0.045), (0.56, -0.04)]
LINE_W, SAG = 0.76, 0.1


def out(emit, name, **parts):
    write(emit, name, **{k + '_cut' if k in ('solid', 'paint') else k: mb for k, mb in parts.items()})


def noise(a, b):
    s = math.sin(a * 12.9898 + b * 78.233) * 43758.5453
    return s - math.floor(s)


def leaf(mb, base, tip, width, col, bend=0.25, n=4, look=UP):
    """A small leaf folded along its rib. Both of its sides are lit from `look`, so that none turns black among the others."""
    base, tip = np.array(base, dtype=float), np.array(tip, dtype=float)
    d = tip - base
    L = float(np.linalg.norm(d))
    side = np.cross(d, look)
    side = norm(side) if float(np.linalg.norm(side)) > 1e-5 else v3(1, 0, 0)
    up = norm(np.cross(side, d))
    rows = []
    for i in range(n + 1):
        t = i / n
        c = base + d * t + UP * bend * L * 2 * t * (1 - t)
        w = width * math.sin(math.pi * min(1, 0.12 + t * 0.88)) ** 0.8
        rows.append((c - side * w + up * w * 0.35, c, c + side * w + up * w * 0.35, mix(shade(col, 0.72), col, t)))
    for flip in (False, True):
        ids = [[mb.add(q, norm(up * 0.5 + np.array(look) * 0.6 + side * k * 0.35), shade(r[3], 0.82 if flip else 1.0), fix=True) for k, q in ((-1, r[0]), (0, r[1]), (1, r[2]))] for r in rows]
        for a, b in zip(ids, ids[1:]):
            for k in range(2):
                q = (a[k], a[k + 1], b[k + 1], b[k])
                mb.quad(*(q[::-1] if flip else q))


def moulding(mb, w, h, profile, tone, seed=0, cols=None):
    """A picture frame of mitred mouldings round an opening of w x h. profile: (how far out from the opening, height off
    the wall), from the inner edge to the outer; the grain runs along each side and stops at the mitre."""
    for side in range(4):
        L, D = (w, h) if side % 2 == 0 else (h, w)
        c, s = [(1, 0), (0, 1), (-1, 0), (0, -1)][side]          # along the side; the outward direction is (s, -c)
        n = max(6, int(L / 0.06))
        for k, ((d0, z0), (d1, z1)) in enumerate(zip(profile, profile[1:])):
            nx, nz = z0 - z1, d1 - d0                              # normal in the plane (out, up)
            l = math.hypot(nx, nz) or 1
            normal = v3(s * nx / l, -c * nx / l, nz / l)
            rows = []
            for d, z in ((d0, z0), (d1, z1)):
                row = []
                for i in range(n + 1):
                    t = (i / n * 2 - 1) * (L / 2 + d)
                    # long streaks, a little darker towards the mitre
                    g = 0.93 + 0.07 * noise(side * 7 + seed, k + (0 if d == d0 else 1)) - 0.05 * noise(i // 3 + side * 31, k * 3 + seed) - 0.05 * max(0, 1 - (L / 2 + d - abs(t)) / 0.02)
                    p = v3(c * t + s * (D / 2 + d), s * t - c * (D / 2 + d), z)
                    row.append(mb.add(p, normal, shade(cols[k] if cols else tone, g), fix=True))
                rows.append(row)
            for i in range(n):
                mb.quad(rows[0][i], rows[1][i], rows[1][i + 1], rows[0][i + 1])


def plate(mb, w, h, z, col, hole=None):
    """A flat card facing +z, with an opening."""
    if not hole:
        ids = [mb.add(v3(x, y, z), v3(0, 0, 1), col) for x, y in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))]
        mb.quad(*ids)
        return
    hw, hh = hole
    for x0, x1, y0, y1 in ((-w / 2, w / 2, hh / 2, h / 2), (-w / 2, w / 2, -h / 2, -hh / 2), (-w / 2, -hw / 2, -hh / 2, hh / 2), (hw / 2, w / 2, -hh / 2, hh / 2)):
        mb.quad(*[mb.add(v3(x, y, z), v3(0, 0, 1), col) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))])
    # the cut edge of the card
    b = 0.004
    for (ax, ay), (bx, by), n in (((-hw / 2, -hh / 2), (hw / 2, -hh / 2), (0, 1)), ((hw / 2, -hh / 2), (hw / 2, hh / 2), (-1, 0)), ((hw / 2, hh / 2), (-hw / 2, hh / 2), (0, -1)), ((-hw / 2, hh / 2), (-hw / 2, -hh / 2), (1, 0))):
        nn = norm(v3(n[0], n[1], 1))
        ix, iy = n[0] * b, n[1] * b
        def inner(x, y):
            return x + (-math.copysign(b, x)), y + (-math.copysign(b, y))
        (cx, cy), (dx, dy) = inner(ax, ay), inner(bx, by)
        mb.quad(*[mb.add(v3(x, y, zz), nn, shade(WHITE, 0.98)) for x, y, zz in ((ax, ay, z), (bx, by, z), (dx, dy, z - 0.0035), (cx, cy, z - 0.0035))][::-1])


def frames(emit):
    for n, (name, (pw, ph, card)) in enumerate(PICTURES.items()):
        p, s = MB(), MB()
        w, h = pw + 2 * card, ph + 2 * card
        big = name == 'bFrameBig'
        if big:
            prof = smooth_profile([(0.0, 0.0105), (0.004, 0.018), (0.012, 0.019), (0.022, 0.0165), (0.036, 0.023), (0.052, 0.035), (0.062, 0.037), (0.069, 0.031), (0.071, 0.012), (0.071, 0.0)], 3)
        else:
            prof = smooth_profile([(0.0, 0.0105), (0.003, 0.016), (0.009, 0.0165), (0.014, 0.0145), (0.021, 0.021), (0.028, 0.0245), (0.034, 0.0215), (0.036, 0.01), (0.036, 0.0)], 3)
        moulding(p, w, h, prof, WHITE, n * 5)
        # a gilt bead along the inner edge
        e = 0.0035 if big else 0.0024
        moulding(s, w - 0.001, h - 0.001, [(-e * 1.6, 0.0105), (-e * 1.2, 0.0105 + e * 1.1), (-e * 0.4, 0.0105 + e * 1.6), (e * 0.4, 0.0105 + e * 1.1), (e * 0.6, 0.0105)], hexc('#d2a452'), n)
        plate(s, w + 0.002, h + 0.002, 0.0105, CARD, (pw, ph))
        plate(s, pw + 0.02, ph + 0.02, 0.0055, shade(CARD, 0.86))
        # the cord it hangs from, over a brass nail
        top, up, dx = h / 2 + prof[-1][0], (0.075 if not big else 0.09), w * 0.3
        nail = v3(0, top + up, 0.012)
        for sx in (-1, 1):
            cylinder(s, v3(sx * dx, top - 0.004, 0.006), nail - v3(0, 0.002, 0.004), 0.0016, 0.0016, 5, shade(ROPE, 0.9))
        cylinder(s, v3(0, top + up, 0.0), v3(0, top + up, 0.016), 0.0028, 0.0028, 7, BRASS)
        sphere(s, v3(0, top + up, 0.017), 0.0065, BRASS, 9, squash=(1, 1, 0.6))
        out(emit, name, paint=p, solid=s)


def photo_line(emit):
    """Five small photos on a cord, held by wooden pegs, with a string of fairy lights along it. The cord is nailed up at y = 0.16."""
    s, p, g = MB(), MB(), MB()
    cord = lambda t: v3((t * 2 - 1) * LINE_W, 0.16 - SAG * 4 * t * (1 - t), 0.018)
    tube(s, [cord(i / 32) for i in range(33)], [0.0021] * 33, 5, [shade(ROPE, 0.86 + 0.2 * (i % 2)) for i in range(33)], [(0, 0)] * 33)
    for sx in (-1, 1):
        cylinder(s, v3(sx * LINE_W, 0.16, 0.0), v3(sx * LINE_W, 0.16, 0.024), 0.0032, 0.0032, 7, BRASS)
        sphere(s, v3(sx * LINE_W, 0.16, 0.026), 0.0075, BRASS, 9, squash=(1, 1, 0.6))
        # the loose end, tied in a bow
        for k, (a, b) in enumerate(((0.05, -0.03), (0.035, -0.055))):
            T([(sx * LINE_W, 0.16, 0.021), (sx * (LINE_W + a * 0.6), 0.16 + b * 0.2, 0.026), (sx * (LINE_W + a), 0.16 + b, 0.02)], 0.0017, shade(ROPE, 0.95), s, 5)
        torus(s, (sx * (LINE_W + 0.017), 0.17, 0.022), 0.013, 0.0017, ROPE, 12, 5, M=rot_x(math.pi / 2))
    # fairy lights on a thin wire wound round the cord
    n = 90
    wire = []
    for i in range(n + 1):
        t = i / n
        c = cord(t)
        a = t * math.tau * 9
        wire.append(c + v3(0, math.cos(a) * 0.006 - 0.003, math.sin(a) * 0.006 + 0.002))
    tube(s, wire, [0.0009] * (n + 1), 4, [hexc('#5d6a4a')] * (n + 1), [(0, 0)] * (n + 1))
    for i in range(16):
        t = (i + 0.5) / 16
        c = cord(t) + v3(0, -0.012 - 0.006 * (i % 2), 0.007)
        if min(abs(c[0] - x) for x, _ in LINE) < 0.02:
            continue
        cylinder(s, c + UP * 0.008, c + UP * 0.003, 0.0022, 0.0028, 6, hexc('#5d6a4a'))
        sphere(g, c - UP * 0.002, 0.0058, hexc(('#ffdf9a', '#ffd08a', '#fff0c4')[i % 3]), 7, squash=(1, 1.35, 1))
    for i, (x, turn) in enumerate(LINE):
        t = (x / LINE_W + 1) / 2
        hang = cord(t)
        M = rot_z(turn)
        o = v3(hang[0], hang[1], 0.012)
        def at(q):
            return o + M @ v3(*q)
        # the card: photo paper with a wide foot, bent a little
        w, h = 0.152, 0.186
        bend = lambda u, v: 0.004 * (2 * u - 1) ** 2 + 0.007 * v ** 2
        sheet(s, lambda u, v: at(((u - 0.5) * w, 0.012 - v * h, bend(u, v))), 6, 5, shade(CARD, 1.02), flip=True)
        sheet(s, lambda u, v: at(((u - 0.5) * w, 0.012 - v * h, bend(u, v) - 0.0012)), 6, 5, shade(CARD, 0.8))
        # peg: two legs and a spring
        for z, lean in ((0.0085, 0.07), (-0.0045, -0.05)):
            c = at((0, 0.006, z))
            box(p, c, (0.0052, 0.024, 0.0027), shade(PAINT_WHITE, 0.98), M=M @ rot_x(lean), ch=0.0012)
        torus(s, at((0, 0.008, 0.003)), 0.0052, 0.0011, hexc('#aab0b2'), 10, 5, M=M @ rot_z(math.pi / 2))
    out(emit, 'bPhotoLine', solid=s, paint=p, glow=g)


def mailbox(emit):
    """Letter box on a post, 1.25 m high, its door to +z, a flag at its right side (flag: solid-flag, turning about FLAG)."""
    w, s, p, f = MB(), MB(), MB(), MB()
    # post, chamfered, with a brace and a stone at its foot
    box(w, v3(0, 0.36, -0.03), (0.045, 0.56, 0.045), shade(BEAM, 1.15), ch=0.012)
    box(w, v3(0, 0.915, 0), (0.05, 0.028, 0.2), BEAM, ch=0.01)
    box(w, v3(0, 0.79, 0.075), (0.026, 0.11, 0.022), shade(BEAM, 1.1), M=rot_x(0.78), ch=0.006)
    box(w, v3(0, 0.955, 0), (0.135, 0.013, 0.225), WARM, top_col=WHITE, ch=0.005)
    # the box: a barrel lid over straight sides, of painted tin
    R, y0, y1, zb, zf = 0.118, 0.968, 1.075, -0.205, 0.2
    arc = [(-R, y0), (-R, y1)] + [(-R * math.cos(a), y1 + R * math.sin(a)) for a in [math.pi * i / 18 for i in range(1, 18)]] + [(R, y1), (R, y0)]
    for (xa, ya), (xb, yb) in zip(arc, arc[1:]):
        n0 = lambda x, y: norm(v3(x, max(0.0, y - y1), 0)) if y > y1 or abs(xa) != abs(xb) or ya > y1 or yb > y1 else v3(math.copysign(1, x), 0, 0)
        rows = [[p.add(v3(x, y, z), n0(x, y), shade(PAINT_WHITE, 0.9 + 0.1 * (y - y0) / 0.23), fix=True) for x, y in ((xa, ya), (xb, yb))] for z in (zf, zb)]
        p.quad(rows[0][0], rows[0][1], rows[1][1], rows[1][0])
    for z, nz, r, col in ((zf - 0.004, 1, 1.0, 0.9), (zb, -1, 1.0, 0.85)):
        c = p.add(v3(0, y1, z), v3(0, 0, nz), shade(PAINT_WHITE, col))
        rim = [p.add(v3(x * r, y, z), v3(0, 0, nz), shade(PAINT_WHITE, col)) for x, y in arc]
        for a, b in list(zip(rim, rim[1:])) + [(rim[-1], rim[0])]:
            p.tri(*((c, b, a) if nz > 0 else (c, a, b)))
    for z in (zf, zb + 0.004, 0.0):                                       # rolled rims
        T_pts = [v3(x * 1.012, y1 + (y - y1) * 1.012 if y > y1 else y, z) for x, y in arc]
        tube(p, T_pts, [0.0055 if z else 0.0032] * len(arc), 7, [shade(PAINT_WHITE, 0.97)] * len(arc), [(0, 0)] * len(arc))
    # the door: a second skin with a stamped heart-shaped hollow left out, hinge below and a brass pull
    door = [(x * 0.9, y0 + 0.012 + (y - y0) * 0.93) for x, y in arc]
    for z, k in ((zf + 0.006, 1.0),):
        c = p.add(v3(0, y1, z), v3(0, 0, 1), shade(PAINT_WHITE, k))
        rim = [p.add(v3(x, y, z), v3(0, 0, 1), shade(PAINT_WHITE, k)) for x, y in door]
        for a, b in list(zip(rim, rim[1:])) + [(rim[-1], rim[0])]:
            p.tri(c, b, a)
        tube(p, [v3(x, y, z - 0.002) for x, y in door + door[:1]], [0.004] * (len(door) + 1), 6, [shade(PAINT_WHITE, 0.92)] * (len(door) + 1), [(0, 0)] * (len(door) + 1))
    cylinder(s, v3(-0.07, y0 + 0.012, zf + 0.008), v3(0.07, y0 + 0.012, zf + 0.008), 0.004, 0.004, 7, BRASS)
    T([(-0.022, 1.13, zf + 0.007), (-0.018, 1.13, zf + 0.024), (0.018, 1.13, zf + 0.024), (0.022, 1.13, zf + 0.007)], 0.0036, BRASS, s, 7)
    box(s, v3(0, 1.055, zf + 0.0075), (0.055, 0.0045, 0.0012), hexc('#2c2520'), ch=0)       # slot for letters
    box(s, v3(0, 1.0645, zf + 0.011), (0.06, 0.0045, 0.0045), BRASS, M=rot_x(-0.5), ch=0.0015)
    # an envelope pressed on the lid: two lines and a seal
    for sx in (-1, 1):
        sphere(s, v3(sx * 0.105, 1.0, zf + 0.004), 0.0038, BRASS, 7)
    # name board under the box, on two rings (the name is written by the game: 0.3 x 0.1 at y = 0.805, z = 0.222)
    box(w, v3(0, 0.805, 0.208), (0.17, 0.062, 0.01), shade(WARM, 0.92), top_col=WHITE, ch=0.007)
    for sx in (-1, 1):
        torus(s, (sx * 0.13, 0.885, 0.208), 0.014, 0.0022, IRON, 12, 5, M=rot_x(math.pi / 2) @ rot_z(math.pi / 2))
        cylinder(s, v3(sx * 0.13, 0.9, 0.208), v3(sx * 0.13, 0.94, 0.2), 0.002, 0.002, 5, IRON)
    # a flower pot at the foot, a stone, and a runner of leaves up the post
    rng = random.Random(5)
    lathe(s, smooth_profile([(0.055, 0.0), (0.07, 0.06), (0.082, 0.12), (0.084, 0.122)], 3) + [(0.09, 0.123), (0.09, 0.145), (0.08, 0.145), (0.074, 0.125), (0.0, 0.122)], 20, CLAY, at=(0.15, 0, 0.03))
    for i in range(34):
        a, r = i * 2.4, 0.02 + 0.055 * math.sqrt(noise(i, 3))
        b = v3(0.15 + math.cos(a) * r * 0.6, 0.12, 0.03 + math.sin(a) * r * 0.6)
        tip = b + v3(math.cos(a) * r * 1.4, 0.09 + 0.09 * noise(i, 9), math.sin(a) * r * 1.4)
        if i % 3:
            leaf(s, b, tip, 0.014, mix(LEAF, LEAF2, noise(i, 1)), 0.4, 4, norm(v3(math.cos(a), 1.2, math.sin(a))))
        else:
            T([b, (b + tip) / 2 + UP * 0.012, tip], 0.0018, LEAF, s, 4)
            c = hexc(('#f2b6c4', '#fbf3e4', '#e98f7a')[i // 3 % 3])
            for q in range(6):
                d = q * math.tau / 6 + a
                e = v3(math.cos(d), 0.25, math.sin(d))
                leaf(s, tip, tip + e * 0.021, 0.0085, c, 0.25, 3)
            sphere(s, tip + UP * 0.003, 0.005, hexc('#f0c04f'), 6)
    prev = None
    for i in range(26):
        t = i / 25
        a = t * 9.0
        q = v3(math.cos(a) * 0.066, 0.05 + 0.72 * t, -0.03 + math.sin(a) * 0.066)
        if prev is not None:
            cylinder(s, prev, q, 0.0026, 0.0024, 5, shade(LEAF, 0.7), cap=False)
        prev = q
        d = v3(math.cos(a), 0.35, math.sin(a))
        leaf(s, q, q + d * (0.045 + 0.02 * noise(i, 4)), 0.017, mix(LEAF, LEAF2, noise(i, 7)), 0.3, 3, norm(v3(d[0], 1.0, d[2])))
    # flag, drawn lying down (pointing to -z) about its pivot
    F = v3(R + 0.012, 1.06, 0.06)
    cylinder(s, F - v3(0.014, 0, 0), F + v3(0.006, 0, 0), 0.008, 0.008, 10, BRASS)
    box(f, v3(R + 0.0145, 1.06, -0.035), (0.002, 0.0075, 0.1), hexc('#c8412f'), ch=0.001)
    box(f, v3(R + 0.0145, 1.0785, -0.11), (0.002, 0.026, 0.035), hexc('#d9483b'), ch=0.001)
    out(emit, 'bMailbox', tri_planks=w, solid=s, paint=p, solid_flag=f)


CLOCK = 0.125          # radius of the dial


def clock(emit):
    """A wall clock in a wooden case, 0.36 x 0.78: origin in the middle of the dial. Hands: solid-hour, solid-minute (drawn
    at twelve), pendulum: solid-swing, hanging from y = -0.12."""
    w, s, a, b, c = MB(), MB(), MB(), MB(), MB()
    lip = shade(BEAM, 1.05)
    # case: round head, long body with a window, a pointed foot
    box(w, v3(0, -0.30, 0.03), (0.115, 0.2, 0.03), shade(BEAM, 0.72), ch=0.004)
    for sx in (-1, 1):
        box(w, v3(sx * 0.106, -0.30, 0.068), (0.014, 0.2, 0.012), lip, ch=0.004)
        lathe(w, [(0.008, -0.19), (0.013, -0.17), (0.008, -0.14), (0.0115, -0.02), (0.0115, 0.02), (0.008, 0.14), (0.013, 0.17), (0.008, 0.19)], 10, shade(BEAM, 1.3), at=(sx * 0.132, -0.31, 0.045))
    box(w, v3(0, -0.487, 0.068), (0.12, 0.014, 0.012), lip, ch=0.004)
    for y, hw, d in ((-0.515, 0.145, 0.045), (-0.537, 0.12, 0.036)):
        box(w, v3(0, y, d), (hw, 0.012, d), shade(BEAM, 1.1), ch=0.006)
    lathe(w, [(0.0, -0.05), (0.02, -0.038), (0.03, -0.02), (0.022, -0.004), (0.036, 0.0)], 14, shade(BEAM, 1.2), at=(0, -0.55, 0.036))
    lathe(w, smooth_profile([(0.02, 0.0), (0.168, 0.0), (0.176, 0.02), (0.17, 0.05), (0.158, 0.066), (0.146, 0.069), (0.138, 0.062)], 3), 48, shade(BEAM, 1.15), M=rot_x(math.pi / 2))
    # crest: two scrolls and a turned knob
    for sx in (-1, 1):
        T([(sx * 0.15, 0.09, 0.04), (sx * 0.12, 0.165, 0.045), (sx * 0.06, 0.196, 0.05), (sx * 0.028, 0.222, 0.05), (sx * 0.045, 0.24, 0.05), (sx * 0.058, 0.224, 0.05), (sx * 0.045, 0.215, 0.05)], [0.011, 0.014, 0.013, 0.011, 0.009, 0.007, 0.005], shade(BEAM, 1.2), w, 8)
    lathe(w, [(0.016, 0.0), (0.02, 0.01), (0.01, 0.022), (0.018, 0.045), (0.009, 0.068), (0.0, 0.082)], 12, shade(BEAM, 1.25), at=(0, 0.186, 0.05))
    # dial: enamel, a brass rim, Roman strokes
    M = rot_x(math.pi / 2)
    lathe(s, [(CLOCK + 0.014, 0.056), (0.09, 0.0585), (0.0, 0.059)], 48, hexc('#f7f1e1'), M=M, cols=[hexc('#e9dfc8'), hexc('#f7f1e1'), hexc('#fbf7ec')])
    torus(s, (0, 0, 0.063), CLOCK + 0.013, 0.0048, BRASS, 48, 8, M=M)
    ink = hexc('#2a2622')
    for k in range(60):
        an = k * math.tau / 60
        R = rot_z(-an)
        box(s, R @ v3(0, 0.121, 0.0592), (0.0006 if k % 5 else 0.0013, 0.003 if k % 5 else 0.004, 0.0004), ink, M=R, ch=0)
    for k, text in enumerate(('XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI')):
        R = rot_z(-k * math.tau / 12)
        wide = {'I': 0.0065, 'V': 0.012, 'X': 0.012}
        x = -sum(wide[q] for q in text) / 2
        for q in text:
            m = x + wide[q] / 2
            strokes = {'I': [(0, 0, 0.0011)], 'V': [(0.0035, 0.32, 0.0012), (-0.0035, -0.32, 0.0008)], 'X': [(0, 0.5, 0.0008), (0, -0.5, 0.0012)]}[q]
            for dx, lean, t in strokes:
                box(s, R @ v3(m + dx * (-1 if q == 'V' else 1), 0.101, 0.0594), (t, 0.0098, 0.0004), ink, M=R @ rot_z(lean), ch=0)
            x += wide[q]
    # hands
    blue = hexc('#22324e')
    for mb, L, t, z in ((a, 0.066, 0.0036, 0.0632), (b, 0.099, 0.0026, 0.0655)):
        pts = [(-t * 0.8, -0.016), (t * 0.8, -0.016), (t, L * 0.55), (t * 2.1, L * 0.68), (t * 0.9, L * 0.8), (0, L), (-t * 0.9, L * 0.8), (-t * 2.1, L * 0.68), (-t, L * 0.55)]
        c0 = mb.add(v3(0, L * 0.5, z + 0.0005), v3(0, 0, 1), blue)
        rim = [mb.add(v3(x, y, z), v3(0, 0, 1), blue) for x, y in pts]
        for i in range(len(rim)):
            mb.tri(c0, rim[i], rim[(i + 1) % len(rim)])
    lathe(b, [(0.0062, 0.0), (0.0062, 0.003), (0.003, 0.005), (0.0, 0.0055)], 12, BRASS, at=(0, 0, 0.064), M=M)
    # pendulum
    cylinder(c, v3(0, -0.12, 0.066), v3(0, -0.40, 0.066), 0.0026, 0.0026, 7, BRASS)
    lathe(c, smooth_profile([(0.0, -0.008), (0.03, -0.0065), (0.042, 0.0), (0.03, 0.0075), (0.016, 0.0085), (0.0, 0.0085)], 3), 30, shade(BRASS, 1.12), at=(0, -0.415, 0.067), M=M)
    lathe(c, [(0.0, 0.0), (0.005, 0.0), (0.005, 0.014), (0.0, 0.018)], 8, BRASS, at=(0, -0.474, 0.066))
    out(emit, 'bClock', tri_planks=w, solid=s, solid_hour=a, solid_minute=b, solid_swing=c)


def shell(mb, c, r, col, M, ribs=9):
    """A scallop lying open side down: ribs fan out from its hinge."""
    def P(u, v):
        an = (u - 0.5) * 2.5
        rib = 1 + 0.035 * math.cos(u * ribs * math.tau) * v
        q = r * v * rib * (1 - 0.1 * abs(u - 0.5) * 2)
        return np.array(c) + M @ v3(math.sin(an) * q, -r * 0.5 + math.cos(an) * q, r * 0.42 * math.sin(math.pi * min(1, v * 0.86 + 0.08)) * (1 + 0.05 * math.cos(u * ribs * math.tau)))
    sheet(mb, P, ribs * 5, 7, lambda u, v: shade(mix(col, WHITE, 0.45 * (0.5 + 0.5 * math.cos(v * 17))), 0.86 + 0.14 * math.cos(u * ribs * math.tau)), flip=True)
    for sx in (-1, 1):
        box(mb, np.array(c) + M @ v3(sx * r * 0.18, -r * 0.5, r * 0.08), (r * 0.17, r * 0.1, r * 0.05), shade(col, 0.9), M=M, ch=r * 0.03)


def whorl(mb, c, r, col, M):
    """A turban shell with its spire."""
    pts, rad, cols = [], [], []
    for i in range(46):
        t = i / 45
        a = t * math.tau * 3.2
        k = (1 - t) ** 1.25
        pts.append(np.array(c) + M @ v3(math.cos(a) * r * 0.55 * k, math.sin(a) * r * 0.55 * k, r * (0.25 + 1.0 * t)))
        rad.append(r * (0.06 + 0.44 * k))
        cols.append(shade(mix(col, WHITE, 0.35 * (i % 4 == 0)), 0.9 + 0.1 * math.sin(a)))
    tube(mb, pts, rad, 10, cols, [(0, 0)] * 46)


def star(mb, c, r, col, M):
    """A starfish with domed arms and rows of knobs."""
    rings, arms = 9, 5
    rows = []
    for j in range(rings + 1):
        v = j / rings
        row = []
        for i in range(arms * 10):
            a = i * math.tau / (arms * 10)
            k = 0.5 + 0.5 * math.cos(a * arms)
            edge = r * (0.32 + 0.68 * k ** 1.9)
            q = edge * v
            h = r * 0.24 * (1 - v ** 2.2) * (0.55 + 0.45 * k)
            row.append(mb.add(np.array(c) + M @ v3(math.sin(a) * q, math.cos(a) * q, h + 0.002), M @ norm(v3(math.sin(a) * v * 1.2, math.cos(a) * v * 1.2, 1.0)), shade(mix(col, WHITE, 0.18 * (1 - v)), 0.85 + 0.15 * k), fix=True))
        rows.append(row)
    m = arms * 10
    for j in range(rings):
        for i in range(m):
            mb.quad(rows[j][i], rows[j][(i + 1) % m], rows[j + 1][(i + 1) % m], rows[j + 1][i])
    for i in range(arms):
        a = i * math.tau / arms
        for k in range(6):
            q = r * (0.12 + 0.13 * k)
            sphere(mb, np.array(c) + M @ v3(math.sin(a) * q, math.cos(a) * q, r * 0.25 * (1 - (q / r) ** 2.2) + 0.001), r * 0.034 * (1 - k * 0.08), mix(col, WHITE, 0.6), 5)


def wreath(emit):
    """A wreath of willow with shells, starfish and a linen bow, 0.46 across."""
    w, s = MB(), MB()
    rng = random.Random(11)
    twig = hexc('#8a6a4a')
    for k in range(15):                                             # wound twigs
        ph, turns, r0 = rng.uniform(0, 6.28), rng.choice((3, 4, 5)) * rng.choice((-1, 1)), rng.uniform(0.008, 0.022)
        pts = []
        for i in range(43):
            a = i * math.tau / 42
            b = ph + a * turns
            q = 0.17 + math.cos(b) * r0
            pts.append(v3(math.sin(a) * q, math.cos(a) * q, 0.024 + math.sin(b) * r0 * 0.8))
        tube(s, pts, [0.0034 + 0.0012 * noise(k, 2)] * 43, 5, [shade(twig, 0.75 + 0.35 * noise(k, i // 4)) for i in range(43)], [(0, 0)] * 43, cap=False)
    for k in range(9):                                              # loose ends
        a = rng.uniform(0, 6.28)
        p0 = v3(math.sin(a) * 0.175, math.cos(a) * 0.175, 0.03)
        d = v3(math.sin(a + 0.9), math.cos(a + 0.9), 0.2)
        T([p0, p0 + d * 0.04, p0 + d * 0.075 + v3(0, 0.006, 0)], [0.003, 0.0024, 0.0014], twig, s, 5)
    for k in range(54):                                             # dried sea lavender and olive leaves
        a = k * math.tau / 54 + rng.uniform(-0.04, 0.04)
        side = 1 if k % 2 else -1
        p0 = v3(math.sin(a) * (0.17 + side * 0.012), math.cos(a) * (0.17 + side * 0.012), 0.036)
        d = v3(math.sin(a + side * 0.75 + 0.5), math.cos(a + side * 0.75 + 0.5), rng.uniform(0.15, 0.5))
        leaf(s, p0, p0 + d * rng.uniform(0.04, 0.06), 0.0085, mix(hexc('#7f9468'), hexc('#a9b88e'), rng.random()), 0.0, 3, v3(0, 0.3, 0.95))
    pal = [hexc(c) for c in ('#f0c9ae', '#e9a58f', '#f4e6d0', '#d9b48c', '#c9879a')]
    spots = [(3.14 + d, kind, r) for d, kind, r in ((-1.05, 'star', 0.05), (-0.62, 'scallop', 0.036), (-0.3, 'whorl', 0.024), (0.32, 'scallop', 0.032), (0.68, 'whorl', 0.028), (1.1, 'scallop', 0.04), (1.55, 'whorl', 0.02), (2.05, 'star', 0.038), (-1.5, 'scallop', 0.03), (-1.95, 'whorl', 0.024), (-2.45, 'scallop', 0.034), (2.6, 'scallop', 0.028))]
    for i, (a, kind, r) in enumerate(spots):
        c = v3(math.sin(a) * 0.17, math.cos(a) * 0.17, 0.042)
        M = rot_z(-a + rng.uniform(-0.6, 0.6)) @ rot_x(rng.uniform(-0.25, 0.25)) @ rot_y(rng.uniform(-0.25, 0.25))
        (star if kind == 'star' else shell if kind == 'scallop' else whorl)(s, c, r, hexc('#e08a5c') if kind == 'star' and i else hexc('#d9694a') if kind == 'star' else pal[i % 5], M)
    for i in range(16):                                             # pearls
        a = rng.uniform(0, 6.28)
        sphere(s, v3(math.sin(a) * (0.17 + rng.uniform(-0.02, 0.02)), math.cos(a) * (0.17 + rng.uniform(-0.02, 0.02)), 0.05), rng.uniform(0.0045, 0.0075), hexc('#f6f1ea'), 8)
    # bow at the foot
    for sx in (-1, 1):
        for fl in (False, True):
            sheet(s, lambda u, v: v3(sx * (0.012 + 0.07 * math.sin(math.pi * u) + 0.004), -0.165 + 0.038 * math.sin(math.tau * u) * (0.7 + 0.3 * u) + 0.0, 0.062 + (v - 0.5) * 0.026 + (0.0008 if fl else 0)), 20, 2, lambda u, v: shade(LINEN, 0.8 + 0.2 * math.sin(math.pi * u)), flip=fl)
            sheet(s, lambda u, v: v3(sx * (0.008 + 0.05 * v) + (u - 0.5) * 0.024, -0.17 - 0.12 * v + 0.01 * (abs(u - 0.5) * 2) * (1 if v > 0.95 else 0), 0.058 + 0.008 * math.sin(v * 5 + sx) + (0.0008 if fl else 0)), 4, 10, lambda u, v: shade(LINEN, 0.86 + 0.14 * math.sin(v * 6)), flip=not fl)
    sphere(s, v3(0, -0.166, 0.062), 0.0125, shade(LINEN, 0.95), 10, squash=(1, 1.1, 0.8))
    T([(0, 0.17, 0.02), (0, 0.215, 0.014), (0, 0.235, 0.012)], 0.002, ROPE, s, 5)
    cylinder(s, v3(0, 0.232, 0.0), v3(0, 0.232, 0.016), 0.0028, 0.0028, 7, BRASS)
    out(emit, 'bWreath', solid=s)


def quilt(emit):
    """A light quilt over somebody who lies on the bed of scenery_build.py (their middle at the origin of the bed, head at -z,
    0.5 above the floor): it lies on the mattress, rises over the body and is turned back below the shoulders."""
    p, s = MB(), MB()

    def P(u, v, lift=0.0):
        x = (u - 0.5) * 2
        k = abs(x)
        z = -0.47 + v * 1.49
        body = 0.262 * math.exp(-((x * 0.80) / 0.27) ** 4) * (1.0 - 0.36 * v)
        # the toes point up: 0.28 above the mattress, 0.22 to either side, 0.95 from the middle of the bed
        up = max(0, min(1, (z - 0.62) / 0.27))
        feet = 0.315 * math.exp(-((x * 0.80) / 0.24) ** 6) * up * up * (3 - 2 * up)
        body = (body ** 5 + feet ** 5) ** 0.2
        legs = -0.03 * math.exp(-((x * 0.8) / 0.05) ** 2) * max(0, min(1, (v - 0.4) * 4))
        fall = 1 - max(0, (v - 0.965) / 0.035) ** 2
        fold = 0.007 * math.sin(v * 21 + 5 * x) * math.exp(-((k - 0.42) / 0.14) ** 2) + 0.006 * math.sin(x * 23 + v * 6)
        y = 0.58 + (body + legs) * fall + fold + lift
        if k < 0.74:
            return v3(x / 0.74 * 0.80, y, z)          # clear of the linen of the bed itself, 0.565
        t = (k - 0.74) / 0.26
        return v3(math.copysign(0.80 + 0.06 * math.sin(min(1, t * 2) * math.pi / 2) + 0.012 * math.sin(v * 26) * t, x), y - 0.31 * t ** 1.2, z)

    def patch(u, v):
        a, b = int(u * 12), int(v * 13)
        c = (WHITE, shade(PAINT_WHITE, 0.72), PAINT_WHITE, shade(PAINT_WHITE, 0.86))[(a * 5 + b * 3 + a * b) % 4]
        fu, fv = u * 12 - a, v * 13 - b
        seam = min(fu, 1 - fu, fv, 1 - fv)
        return shade(c, 0.84 + 0.16 * min(1, seam / 0.14))
    puffy = lambda u, v: 0.011 * (abs(math.sin(u * 12 * math.pi)) * abs(math.sin(v * 13 * math.pi))) ** 0.5
    sheet(p, lambda u, v: P(u, v, puffy(u, v)), 72, 78, patch)
    # the linen turned back over the edge: ten rows of the quilt's own mesh, a little above it, so that nothing comes through
    turn = lambda u, v: P(u, v * 10 / 78, puffy(u, v * 10 / 78) * (0.4 + 0.6 * v) + 0.009 + 0.006 * math.sin(math.pi * v) ** 0.5)
    sheet(s, turn, 72, 10, lambda u, v: shade(LINEN, 0.93 + 0.07 * math.sin(v * 9)))
    out(emit, 'bQuilt', paint=p, solid=s)


def build_home(emit):
    for f in (frames, photo_line, mailbox, clock, wreath, quilt):
        f(emit)
