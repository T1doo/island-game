"""The three-master 远航号: hull, decks, great cabin, lower deck, masts and rigging. Bow at +Z, waterline at y = 0.

Levels (feet stand on): lower deck 0.9, main deck 3.3, forecastle 4.9, quarterdeck 5.9, main top 16.0.
Solid boxes for the game are collected with P.solid while modelling and written to src/game/sail/ship.gen.ts.
Sails, flags, glass lights and everything that moves are separate assets or are built by the game.
"""
import math
import random

import numpy as np
from bkit import (UP, ball, beam, box, face, grid, hexc, lathe, line, mix, norm, quadpanel, ring, rot_x, rot_y, rot_z, shade, sweep, tube, v3)

LOWER, MAIN, FORE, QUARTER, TOP = 0.9, 3.3, 4.9, 5.9, 16.0
NAVY, CREAM, RUST, IVORY = hexc('#17375a'), hexc('#ead9b4'), hexc('#6f2f27'), hexc('#f3ecda')
GOLD, BRASS, IRON = hexc('#c98f35'), hexc('#bd8a3c'), hexc('#2b2d31')
OAK, TEAK, SPAR, PALE, DARKW = hexc('#a4774a'), hexc('#8a5530'), hexc('#c08d52'), hexc('#d6b684'), hexc('#5a3722')
RED, GREEN, CANVAS, ROPE, TAR = hexc('#8e2f2a'), hexc('#2f5d50'), hexc('#e9dfc6'), hexc('#b99a68'), hexc('#3a3029')
WHITE = (1, 1, 1)
PORTS = [-5.4, -2.2, 1.0, 4.2, 7.4]          # lower gun ports (z)
GUNS = [3.4, 7.0]                            # guns on the main deck
ENTRY = (-3.0, -1.9)                         # gap in the bulwark
MASTS = {'fore': (11.5, 23.6), 'main': (1.0, 27.2), 'mizzen': (-10.2, 21.0)}
CABIN_Z = -7.6                               # the cabin's front wall
FORE_Z = 10.4                                # the forecastle's front wall


def sm(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ the lines of the hull
_STEM = np.polyfit([-2.6, -2.2, -1.2, 0, 1.5, 3, 4.5, 6], [12.6, 14.4, 16.0, 17.0, 17.8, 18.3, 18.75, 19.2], 5)
_ST_Y, _ST_Z = [-2.6, -1, 0.4, 1.2, 2.2, 3.3, 5.9, 7.4], [-15.6, -16.1, -16.7, -17.4, -18.1, -18.5, -19.2, -19.6]


def stem(y): return float(np.polyval(_STEM, y))
def stern(y): return float(np.interp(y, _ST_Y, _ST_Z))


def zat(s, y):
    zr = 18.5 * s - 0.1
    if s > 0.45:
        return zr + ((s - 0.45) / 0.55) ** 1.6 * (stem(y) - 18.4)
    if s < -0.5:
        return zr + ((-s - 0.5) / 0.5) ** 1.6 * (stern(y) + 18.6)
    return zr


def half(s, y):
    H = 4.6 - 1.15 * max(0.0, -s) ** 2.4 if s < 0.1 else 4.6 * (1 - ((s - 0.1) / 0.9) ** 2.7) ** 0.72 if s < 1 else 0.0
    q = min(1.0, max(0.0, (y + 2.6) / 3.8))
    fm = (1 - (1 - q) ** 2.3) ** 0.62 * 0.94 + 0.06
    fs = float(np.interp(y, [-2.6, 0, 0.5, 1.2, 1.9, 2.6, 3.3], [0.05, 0.08, 0.24, 0.62, 0.85, 0.95, 1.0]))
    fb = float(np.interp(y, [-2.6, -1.4, 0, 1.2, 2.6, 4, 6], [0.12, 0.34, 0.58, 0.76, 0.9, 1.0, 1.1]))
    a, b = sm(0.3, 1.0, -s) ** 1.2, sm(0.25, 1.0, s)
    f = fm * (1 - a - b) + fs * a + fb * b
    over = max(0.0, y - 1.3)
    return H * f * (1 - 0.085 * (over / 3.2) ** 1.4 * (1 - b))


def sheer(s, y):
    return 0.42 * abs(s) ** 2.4 * min(1.0, max(0.0, y / 3.0))


def skin(s, y, side=1, inset=0.0):
    x = max(0.0, half(s, y) - inset)
    return v3(side * x, y + sheer(s, y), zat(s, y))


def s_of(z): return (z + 0.1) / 18.5


def half_z(z, y):
    """Half breadth at height y, at station z (found along the skin, which rakes at the ends)."""
    lo, hi = -1.0, 1.0
    for _ in range(40):
        mid = (lo + hi) / 2
        if zat(mid, y) < z:
            lo = mid
        else:
            hi = mid
    return half((lo + hi) / 2, y)


def columns():
    base = [-1 + 2 * i / 46 for i in range(47)]
    edges = []
    for z in PORTS:
        edges += [z - 0.43, z + 0.43]
    for z in GUNS:
        edges += [z - 0.36, z + 0.36]
    edges += list(ENTRY)
    es = [s_of(z) for z in edges]
    keep = [b for b in base if all(abs(b - e) > 0.012 for e in es)]
    extra = [0.97, 0.985]
    return sorted(set(keep + es + extra))


COLS = columns()


def in_z(i, z, w):
    c = 18.5 * (COLS[i] + COLS[i + 1]) / 2 - 0.1
    return abs(c - z) < w


def side_windows():
    """Cabin windows in the ship's side, as column ranges."""
    out = []
    for z in (-10.0, -12.6, -15.2):
        i = min(range(len(COLS) - 1), key=lambda k: abs(18.5 * (COLS[k] + COLS[k + 1]) / 2 - 0.1 - z))
        out.append(i)
    return out


SIDEWIN = side_windows()


def hull(P):
    P.asset = 'ship_hull'
    bands = [  # rows of heights, colour, where along the ship (columns), kind
        ([-2.6, -2.45, -2.1, -1.6, -1.0, -0.4, 0.15], RUST, None),
        ([0.15, 0.36], IVORY, None),
        ([0.36, 0.7, 1.1, 1.5], NAVY, None),
        ([1.5, 1.7, 2.4, 2.62], CREAM, None),
        ([2.62, 3.0, 3.3, 3.55, 4.12, 4.35], NAVY, None),
        ([4.35, 4.7, 5.35, 5.95], NAVY, lambda i: COLS[i + 1] <= s_of(CABIN_Z) + 0.02),
        ([4.35, 4.8, 5.3, 5.8], NAVY, lambda i: COLS[i] >= s_of(FORE_Z) - 0.03),
    ]
    for side in (1, -1):
        for rows, col, where in bands:
            idx = [i for i in range(len(COLS) - 1) if where is None or where(i)]
            cs = [COLS[i] for i in idx] + [COLS[idx[-1] + 1]]
            pts = [[skin(s, y, side) for y in rows] for s in cs]
            eps = 1e-3

            def nrm(i, j, cs=cs, rows=rows, side=side):
                s, y = min(cs[i], 0.9995), rows[j]
                a = skin(min(1, s + eps), y, side) - skin(max(-1, s - eps), y, side)
                b = skin(s, y + 0.03, side) - skin(s, y - 0.03, side)
                n = norm(np.cross(b, a)) * (1 if side > 0 else -1)
                return n if n[0] * side >= -0.2 else -n

            def skip(i, j, rows=rows, idx=idx):
                k, y = idx[i], (rows[j] + rows[j + 1]) / 2
                if 1.7 < y < 2.4 and any(in_z(k, z, 0.42) for z in PORTS):
                    return True
                if 3.55 < y < 4.12 and any(in_z(k, z, 0.35) for z in GUNS):
                    return True
                if y > 3.31 and in_z(k, sum(ENTRY) / 2, 0.54):
                    return True
                if k in SIDEWIN and 4.7 < y < 5.35:
                    return True
                return False
            grid(P, 'hull', pts, col, nrm=nrm, skip=skip, uv=lambda i, j, cs=cs, rows=rows: (zat(cs[i], rows[j]), rows[j]))
            # the inside of the planking, from the lower deck up
            if rows[0] >= 0.3:
                rin = [max(y, LOWER - 0.05) for y in rows if y >= 0.6]
                iidx = [i for i in idx if COLS[i + 1] < (0.93 if rows[0] > 4 else 0.62)]
                if rin and len(rin) > 1 and iidx:
                    cs2 = [COLS[i] for i in iidx] + [COLS[iidx[-1] + 1]]
                    p2 = [[skin(s, y, side, 0.2) for y in rin] for s in cs2]
                    colr = RED if rows[0] > 2 else CREAM

                    def cin(i, j, rin=rin, cs2=cs2):
                        z = 18.5 * cs2[i] - 0.1
                        return IVORY if rin[j] < MAIN - 0.1 else (hexc('#e6d7b5') if z < CABIN_Z else RED)
                    grid(P, 'paint', p2, cin, nrm=lambda i, j, cs2=cs2, rin=rin, side=side: norm(v3(-side, 0.0, 0.0)),
                         skip=lambda i, j, rin=rin, iidx=iidx: skip_in(iidx[i], (rin[j] + rin[j + 1]) / 2))
        reveals(P, side)
        mouldings(P, side)
    keel(P)
    transom(P)
    head(P)


def skip_in(k, y):
    return (1.7 < y < 2.4 and any(in_z(k, z, 0.42) for z in PORTS)) or (3.55 < y < 4.12 and any(in_z(k, z, 0.35) for z in GUNS)) \
        or (y > 3.31 and in_z(k, sum(ENTRY) / 2, 0.54)) or (k in SIDEWIN and 4.7 < y < 5.35)


def opening(P, side, s0, s1, y0, y1, col, frame=None, fw=0.05, muntins=(0, 0)):
    """Lining of a hole through the ship's side, with an optional raised frame outside and glazing bars."""
    o = [skin(s0, y0, side), skin(s1, y0, side), skin(s1, y1, side), skin(s0, y1, side)]
    q = [skin(s0, y0, side, 0.2), skin(s1, y0, side, 0.2), skin(s1, y1, side, 0.2), skin(s0, y1, side, 0.2)]
    c = sum(o) / 4
    m = P.mb('paint')
    for k in range(4):
        a, b = k, (k + 1) % 4
        n = norm(c - (o[a] + o[b]) / 2)
        ids = [m.add(p, n, col, (0, 0)) for p in (o[a], o[b], q[b], q[a])]
        face(m, ids)
    if frame:
        out = v3(side * 0.03, 0, 0)
        for k in range(4):
            a, b = o[k] + out, o[(k + 1) % 4] + out
            e = norm(b - a) * fw
            beam(P, frame, a - e, b + e, fw, 0.045, GOLD if frame == 'gilt' else CREAM, up=v3(side, 0, 0), ch=0.012, vary=0)
    nu, nv = muntins
    for i in range(1, nu):
        t = i / nu
        beam(P, 'paint', (o[0] * (1 - t) + o[1] * t) * 0.5 + (q[0] * (1 - t) + q[1] * t) * 0.5, (o[3] * (1 - t) + o[2] * t) * 0.5 + (q[3] * (1 - t) + q[2] * t) * 0.5, 0.02, 0.02, IVORY, up=v3(side, 0, 0), ch=0.004)
    for i in range(1, nv):
        t = i / nv
        beam(P, 'paint', (o[0] * (1 - t) + o[3] * t) * 0.5 + (q[0] * (1 - t) + q[3] * t) * 0.5, (o[1] * (1 - t) + o[2] * t) * 0.5 + (q[1] * (1 - t) + q[2] * t) * 0.5, 0.02, 0.02, IVORY, ch=0.004)


def reveals(P, side):
    for z in PORTS:
        s0, s1 = s_of(z - 0.43), s_of(z + 0.43)
        opening(P, side, s0, s1, 1.7, 2.4, RED, frame='gilt', fw=0.035)
        # the lid, hung from its upper edge and hauled up
        h = (skin(s0, 2.47, side) + skin(s1, 2.47, side)) / 2 + v3(side * 0.08, 0, 0)
        R = rot_z(side * 0.42)
        box(P, 'paint', h + R @ v3(side * 0.36, 0, 0), (0.36, 0.045, 0.42), CREAM, R=R, ch=0.015, vary=0)
        box(P, 'paint', h + R @ v3(side * 0.36, -0.05, 0), (0.3, 0.012, 0.36), RED, R=R, ch=0.005, vary=0)
        for dz in (-0.24, 0.24):
            box(P, 'iron', h + R @ v3(side * 0.27, 0.052, dz), (0.26, 0.01, 0.03), IRON, R=R, ch=0.004)
            line(P, h + R @ v3(side * 0.62, 0.05, dz), skin(s_of(z + dz), 3.25, side) + v3(side * 0.02, 0, 0), 0.012, TAR)
    for z in GUNS:
        opening(P, side, s_of(z - 0.36), s_of(z + 0.36), 3.55, 4.12, RED, frame='gilt', fw=0.03)
    for i in SIDEWIN:
        opening(P, side, COLS[i], COLS[i + 1], 4.7, 5.35, IVORY, frame='gilt', fw=0.04, muntins=(3, 2))


def along(side, y, s0, s1, out=0.0, n=40, dy=0.0):
    return [skin(s0 + (s1 - s0) * i / n, y, side) + v3(side * out, dy, 0) for i in range(n + 1)]


def mouldings(P, side):
    # rubbing strakes and gilded lines that follow the sheer
    wale = [(-0.02, -0.11), (0.07, -0.08), (0.095, 0.0), (0.07, 0.08), (-0.02, 0.11)]
    gilt = [(-0.01, -0.035), (0.035, -0.03), (0.05, 0.0), (0.035, 0.03), (-0.01, 0.035)]
    P.asset = 'ship_hull'

    def run(kind, y, s0, s1, prof, col, n=44):
        pts = along(side, y, s0, s1, n=n)
        # `side` axis of sweep's frame is up × tangent: +X when heading to the bow
        sweep(P, kind, pts, [(a * side, b) for a, b in prof], col)
    run('paint', 1.06, -0.985, 0.985, wale, hexc('#0f2741'))
    run('gilt', 1.5, -0.985, 0.985, gilt, GOLD)
    run('gilt', 2.62, -0.985, 0.985, gilt, GOLD)
    e0, e1 = s_of(ENTRY[0]), s_of(ENTRY[1])
    q, f = s_of(CABIN_Z), s_of(FORE_Z)
    run('paint', 3.3, -0.985, 0.985, [(a * 0.8, b * 0.7) for a, b in wale], hexc('#0f2741'))
    # rails: a broad cap on the waist bulwark, the forecastle and the quarterdeck
    cap = [(-0.27, -0.03), (-0.27, 0.025), (-0.24, 0.045), (0.09, 0.045), (0.12, 0.02), (0.12, -0.03)]
    run('wood', 4.38, q - 0.002, e0, cap, TEAK, 14)
    run('wood', 4.38, e1, f + 0.002, cap, TEAK, 20)
    run('wood', 5.83, f - 0.02, 0.992, cap, TEAK, 22)
    run('gilt', 4.24, q, e0, gilt, GOLD, 12)
    run('gilt', 4.24, e1, 0.985, gilt, GOLD, 34)
    run('gilt', 4.24, -0.985, q, gilt, GOLD, 18)
    run('gilt', 5.62, -0.985, q + 0.005, gilt, GOLD, 18)
    run('gilt', 5.66, f - 0.015, 0.985, gilt, GOLD, 18)
    run('wood', 5.98, -0.99, q + 0.012, [(-0.27, -0.03), (-0.27, 0.03), (0.1, 0.03), (0.13, 0.0), (0.1, -0.03)], TEAK, 20)
    # posts either side of the gangway, scrolls where the rails step up
    for s in (e0, e1):
        p = skin(s, 3.3, side, 0.09)
        box(P, 'wood', p + v3(0, 0.62, 0), (0.12, 0.66, 0.07), TEAK)
        ball(P, 'gilt', p + v3(0, 1.36, 0), 0.085, GOLD, 10, 6)
    for s, top in ((q + 0.012, 5.98), (f - 0.02, 5.83)):
        p = skin(s, 4.38, side, 0.08)
        box(P, 'wood', v3(p[0], (4.3 + top) / 2 + 0.05, p[2]), (0.13, (top - 4.3) / 2 + 0.08, 0.1), TEAK)
    # balustrade of the quarterdeck
    P.asset = 'ship_fine'
    n = 26
    for i in range(n + 1):
        s = -0.975 + (q + 0.97) * i / n
        b = skin(s, 5.98, side, 0.08)
        baluster(P, b + v3(0, 0.03, 0), 0.78)
    P.asset = 'ship_hull'
    rail = [skin(-0.985 + (q + 0.985) * i / 24, 5.98, side, 0.08) + v3(0, 0.86, 0) for i in range(25)]
    sweep(P, 'wood', rail, [(-0.11, -0.03), (-0.11, 0.02), (-0.07, 0.045), (0.07, 0.045), (0.11, 0.02), (0.11, -0.03)], TEAK)
    # channels: the shelves the shrouds are set up on
    for name, (mz, _) in MASTS.items():
        y = {'fore': 4.2, 'main': 3.42, 'mizzen': 5.5}[name]
        a, b = mz - 2.1 if name != 'mizzen' else mz - 1.7, mz + 0.15
        pts = [skin(s_of(a + (b - a) * i / 6), y, side) + v3(side * 0.12, 0, 0) for i in range(7)]
        sweep(P, 'paint', pts, [(-0.14, -0.04), (-0.14, 0.04), (0.22, 0.04), (0.22, -0.04)], hexc('#0f2741'))


def baluster(P, base, h, kind='paint', col=IVORY, sides=6):
    prof = [(0.045, 0), (0.045, 0.06), (0.024, 0.1), (0.05, 0.3), (0.045, 0.42), (0.022, 0.62), (0.026, 0.8), (0.045, 0.9), (0.045, 1.0)]
    lathe(P, kind, [(r, y * h) for r, y in prof], sides, col, at=base, crease=60)


def keel(P):
    P.asset = 'ship_hull'
    pts = [v3(0, -2.66, -15.4), v3(0, -2.68, -8), v3(0, -2.68, 4), v3(0, -2.66, 12.2), v3(0, -2.3, 14.3), v3(0, -1.2, 16.1), v3(0, 0, 17.08), v3(0, 1.5, 17.88), v3(0, 3, 18.55), v3(0, 4.5, 19.1), v3(0, 6.0, 19.6)]
    m = [(-0.1, -0.16), (-0.1, 0.12), (0.1, 0.12), (0.1, -0.16)]
    sweep(P, 'paint', pts[:7], m, RUST, up=norm(v3(0, 1, 0.4)))
    sweep(P, 'paint', pts[6:], m, NAVY, up=norm(v3(0, 0.6, 1)))
    P.asset = 'ship_rudder'       # the pintles lie on the line through (y -2.5, z -15.62) and (y 1.3, z -17.6)
    front = [v3(0, y, stern(y) - 0.1) for y in (-2.55, -1.7, -0.8, 0.0, 0.8, 1.5)]
    back = [f + v3(0, 0, -w) for f, w in zip(front, (1.25, 1.3, 1.15, 0.95, 0.75, 0.62))]
    for side in (1, -1):
        off = v3(side * 0.09, 0, 0)
        grid(P, 'paint', [[f * (1 - t) + b * t + off * (1 - 0.5 * t) for t in (0, 0.5, 1)] for f, b in zip(front, back)], lambda i, j: RUST if i < 3 else NAVY, nrm=lambda i, j, side=side: v3(side, 0, 0))
    for line_ in (front, back):
        sweep(P, 'paint', line_, [(-0.085, -0.03), (-0.085, 0.03), (0.085, 0.03), (0.085, -0.03)] if line_ is front else [(-0.045, -0.02), (-0.045, 0.02), (0.045, 0.02), (0.045, -0.02)], RUST, up=v3(0, 0, -1))
    for k in (1, 2, 3, 4):
        box(P, 'iron', front[k] + v3(0, 0, -0.22), (0.105, 0.05, 0.3), IRON)


def transom(P):
    P.asset = 'ship_hull'
    WX = [-2.55, -1.55, -1.45, -0.5, -0.4, 0.4, 0.5, 1.45, 1.55, 2.55]
    rows = [-2.6, -1.9, -1.0, 0.15, 0.36, 0.75, 1.15, 1.5, 2.0, 2.62, 3.3, 3.95, 5.05, 5.5, 5.95]

    def zs(x, y):      # gently bowed across
        h = max(0.05, half(-1, y))
        return stern(y) - 0.32 * min(1.0, h / 3.0) * (1 - min(1.0, abs(x) / h) ** 2)

    def pt(x, y):
        return v3(x, y + 0.42 * min(1, y / 3.0), zs(x, y))
    for r0, r1 in zip(rows, rows[1:]):
        h0, h1 = half(-1, r0), half(-1, r1)
        xs = sorted(set([-1.0, 1.0] + [i / 6 for i in range(-5, 6)]))
        if 3.9 < (r0 + r1) / 2 < 5.1:
            cols0 = [-h0] + WX + [h0]
            cols1 = [-h1] + WX + [h1]
            holes = {1, 3, 5, 7, 9}
        else:
            cols0 = [x * h0 for x in xs]; cols1 = [x * h1 for x in xs]; holes = set()
        col = CREAM if 1.5 <= r0 < 2.62 else RUST if r0 < 0.15 else IVORY if r0 < 0.36 else NAVY
        pts = [[pt(a, r0), pt(b, r1)] for a, b in zip(cols0, cols1)]
        grid(P, 'hull', pts, col, nrm=lambda i, j: norm(v3(0.12 * (i / len(xs) - 0.5), -0.12, -1)), skip=lambda i, j, holes=holes: i in holes,
             uv=lambda i, j, a=cols0, r=(r0, r1): (a[i], r[j]))
        if r0 > 3.2 and r0 < 5.4:       # inside of the stern wall
            grid(P, 'paint', [[p + v3(0, 0, 0.2) for p in q] for q in pts], hexc('#e6d7b5'), nrm=lambda i, j: v3(0, 0, 1), skip=lambda i, j, holes=holes: i in holes)
    # the gallery windows: gilded frames, glazing bars, pilasters between, a sill
    for k in (1, 3, 5, 7, 9):
        x0, x1 = WX[k - 1], WX[k]
        o = [pt(x0, 3.95), pt(x1, 3.95), pt(x1, 5.05), pt(x0, 5.05)]
        for a in range(4):
            p, q = o[a] + v3(0, 0, -0.03), o[(a + 1) % 4] + v3(0, 0, -0.03)
            e = norm(q - p) * 0.05
            beam(P, 'gilt', p - e, q + e, 0.05, 0.05, GOLD, up=v3(0, 0, -1), vary=0)
            m = P.mb('paint'); n = norm(sum(o) / 4 - (o[a] + o[(a + 1) % 4]) / 2)
            face(m, [m.add(t, n, IVORY) for t in (o[a], o[(a + 1) % 4], o[(a + 1) % 4] + v3(0, 0, 0.2), o[a] + v3(0, 0, 0.2))])
        ins = v3(0, 0, 0.09)
        for i in (1, 2):
            t = i / 3
            beam(P, 'paint', o[0] * (1 - t) + o[1] * t + ins, o[3] * (1 - t) + o[2] * t + ins, 0.018, 0.02, IVORY, up=v3(0, 0, 1), ch=0.004)
        for i in (1, 2, 3):
            t = i / 4
            beam(P, 'paint', o[0] * (1 - t) + o[3] * t + ins, o[1] * (1 - t) + o[2] * t + ins, 0.018, 0.018, IVORY, ch=0.004)
    for k in (0, 2, 4, 6, 8, 10):
        x = {0: -2.78, 10: 2.78}.get(k) or (WX[k - 1] + WX[k]) / 2
        a, b = pt(x, 3.72), pt(x, 5.3)
        if k in (0, 10):
            beam(P, 'gilt', a + v3(0, 0, -0.06), b + v3(0, 0, -0.06), 0.06, 0.06, GOLD, up=v3(0, 0, -1), vary=0)
        for e in (a, b):
            ball(P, 'gilt', e + v3(0, 0, -0.12), 0.075, GOLD, 10, 6)

    def across(y, prof, kind, col, w=1.0):
        h = half(-1, y) * w
        pts = [pt(-h + 2 * h * i / 14, y) + v3(0, 0, -0.01) for i in range(15)]
        sweep(P, kind, pts, prof, col)
    big = [(-0.02, -0.09), (0.12, -0.05), (0.16, 0.0), (0.12, 0.06), (-0.02, 0.1)]
    small = [(-0.01, -0.04), (0.05, -0.03), (0.07, 0), (0.05, 0.03), (-0.01, 0.04)]
    for y, pr in ((1.5, small), (2.62, small), (3.55, big), (5.5, big)):
        across(y, pr, 'gilt', GOLD)
    # name board: letters are painted by the game on this plate
    a = pt(0, 2.06)
    R = rot_x(0.28)
    box(P, 'paint', a + v3(0, 0, -0.07), (1.75, 0.33, 0.04), NAVY, R=R, vary=0)
    for sx in (-1, 1):
        ring(P, 'gilt', a + v3(sx * 1.9, 0, -0.06), 0.17, 0.045, GOLD, 14, 6, M=rot_x(math.pi / 2 + 0.28))
        ball(P, 'gilt', a + v3(sx * 1.9, 0, -0.08), 0.07, GOLD, 8, 6)
    # carved crown above the rail: an arch with a sun, scrolls to both sides
    y0 = 5.95
    arch = [(x, 6.35 + 1.15 * math.cos(x / 3.25 * math.pi / 2) ** 1.4) for x in [-3.1 + 6.2 * i / 20 for i in range(21)]]
    pts = [[v3(x, y0 + 0.38, zs(x, y0) - 0.02), v3(x, max(top, y0 + 0.46) + 0.36, zs(x, y0) - 0.12)] for x, top in arch]
    grid(P, 'hull', pts, NAVY, nrm=lambda i, j: v3(0, 0, -1), uv=lambda i, j: (i * 0.31, j * 0.2))
    grid(P, 'paint', [[p + v3(0, 0, 0.12) for p in q] for q in pts], IVORY, nrm=lambda i, j: v3(0, 0, 1))
    crown = [q[1] + v3(0, 0, 0.05) for q in pts]
    sweep(P, 'gilt', crown, [(-0.1, -0.05), (-0.12, 0.03), (0.0, 0.08), (0.12, 0.03), (0.1, -0.05)], GOLD)
    c = v3(0, 6.95, zs(0, y0) - 0.12)
    ball(P, 'gilt', c, 0.24, GOLD, 16, 8, squash=(1, 1, 0.4))
    for i in range(16):
        a_ = math.tau * i / 16
        d = v3(math.cos(a_), math.sin(a_), 0)
        l = 0.52 if i % 2 == 0 else 0.4
        beam(P, 'gilt', c + d * 0.27, c + d * l, 0.028 if i % 2 == 0 else 0.018, 0.02, GOLD, up=v3(0, 0, 1), ch=0.008, vary=0)
    for sx in (-1, 1):
        for j, (px, py, rr) in enumerate(((1.0, 6.75, 0.2), (1.62, 6.55, 0.16), (2.15, 6.42, 0.12))):
            spiral(P, v3(sx * px, py, zs(px, y0) - 0.14), rr, sx)


def spiral(P, c, r, sx, turns=1.4):
    pts = []
    for i in range(17):
        t = i / 16
        a = math.tau * turns * t
        k = r * (1 - 0.8 * t)
        pts.append(np.array(c) + v3(sx * k * math.cos(a), k * math.sin(a), 0))
    tube(P, 'gilt', pts, [0.045 * (1 - 0.5 * i / 16) for i in range(17)], 5, GOLD)


def head(P):
    """The beak: cutwater, figurehead, bowsprit, cathead and anchors."""
    P.asset = 'ship_hull'
    # knee of the head: a thick curved plate between the stem and the figurehead
    outer = [v3(0, 0.6, 17.35), v3(0, 1.5, 18.15), v3(0, 2.4, 18.95), v3(0, 3.3, 19.75), v3(0, 4.1, 20.4), v3(0, 4.85, 20.95), v3(0, 5.25, 21.25)]
    inner = [v3(0, y, stem(y) - 0.12) for y in (0.55, 1.35, 2.2, 3.05, 3.9, 4.7, 5.35)]
    for side in (1, -1):
        off = v3(side * 0.1, 0, 0)
        grid(P, 'paint', [[a * (1 - t) + b * t + off for t in (0, 0.5, 1)] for a, b in zip(inner, outer)], NAVY, nrm=lambda i, j, side=side: v3(side, 0, 0))
    sweep(P, 'gilt', outer, [(-0.13, -0.04), (-0.13, 0.05), (0.13, 0.05), (0.13, -0.04)], GOLD, up=norm(v3(0, -0.6, 1)))
    beam(P, 'gilt', inner[-1], outer[-1], 0.12, 0.05, GOLD)
    for side in (1, -1):
        for y0, y1, dz in ((4.3, 4.6, 20.5), (5.0, 5.3, 20.9)):
            a, b = skin(0.93, y0, side) + v3(side * 0.03, 0, 0), v3(side * 0.1, y1, dz)
            mid = (a + b) / 2 + v3(side * 0.1, -0.35, -0.1)
            curve = [a * (1 - t) ** 2 + 2 * mid * t * (1 - t) + b * t * t for t in [i / 10 for i in range(11)]]
            sweep(P, 'gilt', curve, [(-0.045, -0.06), (-0.045, 0.06), (0.045, 0.06), (0.045, -0.06)], GOLD)
        # cathead with an anchor hanging under it
        c = skin(0.8, 5.2, side)
        beam(P, 'wood', c + v3(-side * 0.6, 0.25, -0.2), c + v3(side * 0.95, 0.5, 0.25), 0.1, 0.1, TEAK)
        anchor(P, c + v3(side * 0.98, -0.55, 0.3), side)
        line(P, c + v3(side * 0.9, 0.42, 0.25), c + v3(side * 0.98, 0.02, 0.3), 0.03, TAR, sides=5)
    # figurehead: a leaping dolphin, gilded
    dolphin(P, v3(0, 5.15, 21.0))
    # bowsprit and jib-boom
    lathe_along(P, 'spar', v3(0, 5.3, 15.6), v3(0, 8.3, 24.0), [(0.0, 0.27), (0.5, 0.27), (0.9, 0.2), (1, 0.18)], SPAR, 12)
    lathe_along(P, 'spar', v3(0.0, 7.75, 21.9), v3(0, 10.2, 28.4), [(0, 0.12), (0.6, 0.11), (1, 0.06)], SPAR, 9)
    for t in (0.55, 0.75, 0.97):
        p = v3(0, 5.3, 15.6) * (1 - t) + v3(0, 8.3, 24.0) * t
        ring(P, 'iron', p, 0.25 - 0.05 * (t > 0.8), 0.035, IRON, 14, 5, M=rot_x(math.pi / 2 - 0.34))


def lathe_along(P, kind, a, b, prof, col, sides, ends=True):
    """Turned spar from a to b; prof: (share of the length, radius)."""
    a, b = np.array(a, float), np.array(b, float)
    pts = [a + (b - a) * t for t, _ in prof]
    tube(P, kind, pts, [r for _, r in prof], sides, col, cap=ends)


def anchor(P, c, side):
    c = np.array(c, float)
    tube(P, 'iron', [c + v3(0, 0.55, 0), c + v3(0, -0.75, 0)], [0.05, 0.07], 7, IRON)
    ring(P, 'iron', c + v3(0, 0.62, 0), 0.12, 0.025, IRON, 12, 5, M=rot_z(math.pi / 2))
    box(P, 'wood', c + v3(0, 0.38, 0), (0.07, 0.09, 0.62), DARKW)
    arc = [c + v3(0, -0.75 + 0.42 * (abs(t) ** 1.8), t * 0.68) for t in [-1 + i / 5 for i in range(11)]]
    tube(P, 'iron', arc, [0.03 + 0.045 * (1 - abs(-1 + i / 5)) for i in range(11)], 6, IRON)
    for s in (-1, 1):
        box(P, 'iron', c + v3(0, -0.4, s * 0.58), (0.13, 0.02, 0.13), IRON, R=rot_x(-s * 0.9))


def dolphin(P, at):
    pts = [(-1.15, -0.85), (-0.85, -0.42), (-0.45, -0.02), (0.05, 0.28), (0.55, 0.3), (0.95, 0.1), (1.2, -0.12), (1.45, -0.3)]
    rad = [0.05, 0.13, 0.22, 0.29, 0.28, 0.2, 0.08, 0.035]
    path = []
    fine = 22
    xs = np.array(pts, float)
    t0 = np.linspace(0, 1, len(pts)); t1 = np.linspace(0, 1, fine)

    def cr(v):
        out = []
        for t in t1:
            k = min(len(v) - 2, int(t * (len(v) - 1))); u = t * (len(v) - 1) - k
            p0, p1, p2, p3 = v[max(0, k - 1)], v[k], v[k + 1], v[min(len(v) - 1, k + 2)]
            out.append(0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u ** 3))
        return out
    zz, yy, rr = cr(xs[:, 0]), cr(xs[:, 1]), cr(np.array(rad))
    path = [np.array(at) + v3(0, y, z) for z, y in zip(zz, yy)]
    tube(P, 'gilt', path, [max(0.03, r) for r in rr], 12, GOLD)
    a = np.array(at)
    for sx in (-1, 1):       # flippers (the tail runs into the knee), back fin
        beam(P, 'gilt', a + v3(sx * 0.2, 0.12, 0.45), a + v3(sx * 0.62, -0.28, 0.12), 0.03, 0.13, GOLD, up=norm(v3(0, 0.3, 0.9)), ch=0.02, vary=0)
        ball(P, 'iron', a + v3(sx * 0.165, 0.18, 0.95), 0.03, IRON, 8, 5)
    beam(P, 'gilt', a + v3(0, 0.5, 0.08), a + v3(0, 0.86, -0.22), 0.025, 0.15, GOLD, up=v3(0, 0.4, 0.9), ch=0.015, vary=0)


# ------------------------------------------------------------------ decks and what stands on them
def deck(P, y, z0, z1, inset=0.16, holes=(), thick=0.1, under=IVORY, kind='deck', n=None):
    """A planked deck between the ship's sides, open where `holes` (x0, x1, z0, z1) are; painted underneath."""
    n = n or max(4, int((z1 - z0) / 0.7))
    zs = sorted(set([z0 + (z1 - z0) * i / n for i in range(n + 1)] + [h[2] for h in holes] + [h[3] for h in holes]))
    xs = sorted(set([-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1]))
    for a, b in zip(zs, zs[1:]):
        if b - a < 1e-4:
            continue
        ha, hb = max(0.05, half_z(a, y) - inset), max(0.05, half_z(b, y) - inset)
        hl = [h for h in holes if h[2] - 1e-6 <= a and h[3] + 1e-6 >= b]
        if hl:
            h = hl[0]
            cuts = [(-1, h[0]), (h[1], 1)]
        else:
            cuts = [(-1, 1)]
        for lo, hi in cuts:
            la, lb = (-ha if lo == -1 else lo), (-hb if lo == -1 else lo)
            ra, rb = (ha if hi == 1 else hi), (hb if hi == 1 else hi)
            k = 8 if (lo, hi) == (-1, 1) else 4
            pts = [[v3(la + (ra - la) * i / k, y, a), v3(lb + (rb - lb) * i / k, y, b)] for i in range(k + 1)]
            grid(P, kind, pts, PALE if kind == 'deck' else TEAK, nrm=lambda i, j: UP, uv=lambda i, j, pts=pts: (pts[i][j][2], pts[i][j][0]))
            if under:
                grid(P, 'hull', [[p - UP * thick for p in q] for q in pts], under, nrm=lambda i, j: -UP, uv=lambda i, j, pts=pts: (pts[i][j][2], pts[i][j][0]))
    # collision: strips a metre long, as wide as the deck
    m = max(1, int(round((z1 - z0) / 0.8)))
    cuts = sorted(set([z0 + (z1 - z0) * i / m for i in range(m + 1)] + [h[2] for h in holes] + [h[3] for h in holes]))
    for a, b in zip(cuts, cuts[1:]):
        if b - a < 1e-4:
            continue
        w = max(half_z(a, y), half_z(b, y))
        hl = [h for h in holes if h[2] - 1e-6 <= a and h[3] + 1e-6 >= b]
        lowy = y - 0.22 if y > LOWER + 0.1 else -2.6
        if hl:
            P.solid(-w, hl[0][0], lowy, y, a, b, 1); P.solid(hl[0][1], w, lowy, y, a, b, 1)
        else:
            P.solid(-w, w, lowy, y, a, b, 1)
    for h in holes:
        for (ax, az, bx, bz) in ((h[0], h[2], h[1], h[2]), (h[1], h[2], h[1], h[3]), (h[1], h[3], h[0], h[3]), (h[0], h[3], h[0], h[2])):
            beam(P, 'wood', v3(ax, y - 0.06, az), v3(bx, y - 0.06, bz), 0.05, 0.1, TEAK)


COMPANION = (-0.62, 0.62, -5.4, -2.4)


def walls_solid(P):
    """The ship's sides: solid from the keel to the rail, with the gangway left open."""
    z = -18.8
    while z < 18.0:
        z1 = z + 0.8
        zc = (z + z1) / 2
        top = 6.85 if zc < CABIN_Z else 5.95 if zc > FORE_Z else 4.42
        for (a, b, t) in ([(z, z1, top)] if not (z < ENTRY[1] and z1 > ENTRY[0]) else [(z, max(z, ENTRY[0]), top), (min(z1, ENTRY[1]), z1, top), (max(z, ENTRY[0]), min(z1, ENTRY[1]), MAIN)]):
            if b - a < 0.02:
                continue
            for lo, hi in ((-2.6, LOWER), (LOWER, MAIN), (MAIN, t)):
                if hi - lo < 0.05:
                    continue
                y = max(0.2, (lo + hi) / 2) if lo > 0 else 0.6
                w0 = min(half_z(a, y), half_z(b, y)); w1 = max(half_z(a, y), half_z(b, y))
                if w1 < 0.3:
                    P.solid(-0.3, 0.3, lo, hi, a, b); continue
                for s in (-1, 1):
                    P.solid(s * max(0.0, w0 - 0.3), s * (w1 + 0.02), lo, hi, a, b, 1 if lo >= LOWER and hi <= MAIN + 0.01 or zc < CABIN_Z else 0)
        z = z1
    P.solid(-3.5, 3.5, 1.2, 7.0, -19.6, -18.35, 1)        # stern wall
    P.solid(-0.12, 0.12, -2.6, 1.4, -17.6, -15.4)
    P.solid(-4.35, 4.35, MAIN - 0.22, MAIN, -18.7, CABIN_Z, 1)   # the cabin's floor


def stairs(P, x0, x1, z0, z1, y0, y1, n, rail=0, tread=None, open_=True):
    """Steps from (z0, y0) up to (z1, y1). rail: -1, 1 or 2 for a handrail on the low-x side, high-x side, both."""
    dz, dy = (z1 - z0) / n, (y1 - y0) / n
    for i in range(n):
        y = y0 + dy * (i + 1)
        a, b = z0 + dz * i, z0 + dz * (i + 1)
        if i < n - 1:
            box(P, 'wood', v3((x0 + x1) / 2, y - 0.025, (a + b) / 2 + 0.0), (abs(x1 - x0) / 2, 0.025, abs(dz) / 2 + 0.03), OAK)
            box(P, 'brass', v3((x0 + x1) / 2, y - 0.012, a - math.copysign(0.03, dz)), (abs(x1 - x0) / 2 - 0.08, 0.015, 0.012), BRASS, ch=0.004)
        # (half steps for the feet: a body wide enough to touch the step after next must not take it for a wall)
        P.solid(x0, x1, y - dy - 0.1, y - dy / 2, a, (a + b) / 2); P.solid(x0, x1, y - dy / 2 - 0.1, y, (a + b) / 2, b)
    for x in (x0, x1):
        beam(P, 'wood', v3(x, y0 + 0.05, z0), v3(x, y1 - 0.08, z1), 0.03, 0.15, TEAK)
    for x, on in ((x0, rail in (-1, 2)), (x1, rail in (1, 2))):
        if not on:
            continue
        m = max(2, int(abs(z1 - z0) / 0.55))
        tops = []
        for i in range(m + 1):
            t = i / m
            p = v3(x, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t)
            baluster(P, p + v3(0, 0.05, 0), 0.8)
            tops.append(p + v3(0, 0.9, 0))
        tube(P, 'wood', tops, 0.04, 8, TEAK)


def railing(P, a, b, h=0.86, solid=True, n=None, base=0.0):
    a, b = np.array(a, float), np.array(b, float)
    L = float(np.linalg.norm(b - a))
    n = n or max(1, int(L / 0.3))
    for i in range(1, n):
        baluster(P, a + (b - a) * i / n + v3(0, base, 0), h - 0.06 - base)
    for p in (a, b):
        box(P, 'wood', p + v3(0, h / 2 + 0.05, 0), (0.06, h / 2 + 0.05, 0.06), TEAK)
        ball(P, 'gilt', p + v3(0, h + 0.15, 0), 0.06, GOLD, 8, 6)
    sweep(P, 'wood', [a + v3(0, h, 0), b + v3(0, h, 0)], [(-0.07, -0.03), (-0.07, 0.02), (-0.04, 0.04), (0.04, 0.04), (0.07, 0.02), (0.07, -0.03)], TEAK)
    if solid:
        x0, x1, z0, z1 = min(a[0], b[0]), max(a[0], b[0]), min(a[2], b[2]), max(a[2], b[2])
        P.solid(x0 - 0.1, x1 + 0.1, a[1], a[1] + h + 0.05, z0 - 0.1, z1 + 0.1)


def lantern(P, c, r=0.13, hang=0.0):
    """Brass lantern; the light inside is the game's glow material."""
    c = np.array(c, float)
    lathe(P, 'brass', [(0.0, -1.05 * r), (r * 0.95, -1.0 * r), (r * 1.05, -0.85 * r), (r * 0.8, -0.75 * r)], 8, BRASS, at=c)
    lathe(P, 'glow', [(r * 0.62, -0.75 * r), (r * 0.78, 0.0), (r * 0.62, 0.75 * r)], 8, hexc('#ffc56b'), at=c)
    for j in range(4):
        a = math.tau * (j + 0.5) / 4
        d = v3(math.cos(a), 0, math.sin(a)) * r * 0.86
        tube(P, 'brass', [c + d - UP * 0.8 * r, c + d + UP * 0.8 * r], 0.09 * r, 4, BRASS, cap=False)
    lathe(P, 'brass', [(r * 0.8, 0.75 * r), (r * 1.1, 0.85 * r), (r * 0.9, 1.05 * r), (r * 0.35, 1.5 * r), (r * 0.3, 1.75 * r), (0.0, 1.95 * r)], 8, BRASS, at=c)
    if hang:
        line(P, c + UP * 1.9 * r, c + UP * hang, 0.01, IRON, kind='iron', sides=6)


def coil(P, c, r=0.26, layers=3):
    c = np.array(c, float)
    for k in range(layers):
        ring(P, 'rope', c + v3(0, 0.035 + 0.06 * k, 0), r - 0.02 * k, 0.034, shade(ROPE, 0.95 + 0.06 * (k % 2)), 16, 5)
    ring(P, 'rope', c + v3(0.02, 0.035, 0), r * 0.62, 0.034, ROPE, 14, 5)


def barrel(P, c, r=0.3, h=0.8, R=None, solid=True, sides=14):
    c = np.array(c, float)
    prof = [(0.0, 0.03 * h), (r * 0.78, 0.03 * h), (r * 0.8, 0.0), (r * 0.86, 0.0), (r * 0.98, 0.28 * h), (r, 0.5 * h), (r * 0.98, 0.72 * h), (r * 0.86, h), (r * 0.8, h), (r * 0.78, 0.97 * h), (0.0, 0.97 * h)]
    lathe(P, 'wood', prof, sides, OAK, at=c, R=R)
    for t in (0.1, 0.3, 0.7, 0.9):
        rr = r * (0.87 + 0.135 * math.sin(math.pi * min(1, max(0, (t - 0.02) / 0.96))) ** 0.8)
        lathe(P, 'iron', [(rr + 0.004, (t - 0.03) * h), (rr + 0.012, (t - 0.02) * h), (rr + 0.012, (t + 0.02) * h), (rr + 0.004, (t + 0.03) * h)], sides, IRON, at=c, R=R)
    if solid and R is None:
        P.solid(c[0] - r * 0.85, c[0] + r * 0.85, c[1], c[1] + h, c[2] - r * 0.85, c[2] + r * 0.85)


def crate(P, c, h, yaw=0.0, solid=True):
    c = np.array(c, float)
    R = rot_y(yaw)
    hx, hy, hz = h
    box(P, 'wood', c + v3(0, hy, 0), (hx - 0.025, hy - 0.02, hz - 0.025), OAK, R=R)
    for sx in (-1, 1):
        for sz in (-1, 1):
            box(P, 'wood', c + R @ v3(sx * (hx - 0.03), hy, sz * (hz - 0.03)), (0.045, hy, 0.045), TEAK, R=R)
    for y in (0.045, 2 * hy - 0.045):
        for s in (-1, 1):
            box(P, 'wood', c + v3(0, y, 0) + R @ v3(0, 0, s * hz), (hx, 0.045, 0.018), TEAK, R=R)
            box(P, 'wood', c + v3(0, y, 0) + R @ v3(s * hx, 0, 0), (0.018, 0.045, hz), TEAK, R=R)
    if solid:
        e = max(hx, hz)
        P.solid(c[0] - e, c[0] + e, c[1], c[1] + 2 * hy, c[2] - e, c[2] + e)


def door_leaf(P, hinge, sx):
    """A panelled leaf of the cabin door, folded back flat against the inside wall and hooked there: it leaves the
    whole doorway free (a leaf in the doorway would cut through whoever walks in)."""
    R = rot_y(-sx * 1.44)
    wide, top, thick = 0.54, 2.08, 0.024

    def part(kind, u0, u1, h0, h1, half, col, t=0.0, **k):
        box(P, kind, hinge + R @ v3(t, (h0 + h1) / 2, -(u0 + u1) / 2), (half, (h1 - h0) / 2, (u1 - u0) / 2), col, R=R, **k)
    stile, low, rails = 0.085, 0.03, ((0.03, 0.2), (0.86, 1.0), (top - 0.1, top))
    for u in (0.0, wide - stile):
        part('wood', u, u + stile, low, top, thick, TEAK, vary=0.03)
    for h0, h1 in rails:
        part('wood', stile, wide - stile, h0, h1, thick - 0.001, TEAK, vary=0.03)
    for (_, h0), (h1, _) in zip(rails, rails[1:]):
        part('wood', stile - 0.01, wide - stile + 0.01, h0 - 0.01, h1 + 0.01, 0.009, DARKW)
        part('wood', stile + 0.04, wide - stile - 0.04, h0 + 0.04, h1 - 0.04, 0.017, TEAK, ch=0.007, vary=0.03)
    for h in (0.24, 1.04, 1.84):      # hinges
        part('brass', -0.022, 0.0, h - 0.055, h + 0.055, 0.011, BRASS, ch=0.004, vary=0)
        for t in (-1, 1):
            part('brass', 0.0, 0.07, h - 0.045, h + 0.045, 0.002, BRASS, t=t * (thick + 0.002), ch=0.001, vary=0)
    for t in (-1, 1):                 # plate and knob
        part('brass', wide - 0.065, wide - 0.022, 0.84, 1.04, 0.003, BRASS, t=t * (thick + 0.003), ch=0.001, vary=0)
        ball(P, 'brass', hinge + R @ v3(t * (thick + 0.036), 0.95, -(wide - 0.044)), 0.026, BRASS, 10, 7)


def bulkheads(P):
    """The painted front walls of the cabin and the forecastle, with doors, windows and gilded trim."""
    P.asset = 'ship_hull'
    z, y0, y1 = CABIN_Z, MAIN, QUARTER - 0.12
    w = half_z(z, 4.5) - 0.12

    def wall(z, y0, y1, w, holes, fz, inner):
        xs = sorted(set([-w, w] + [h for q in holes for h in q[:2]] + [w * i / 5 for i in range(-4, 5)]))
        ys = sorted(set([y0, y1] + [h for q in holes for h in q[2:4]]))
        for f, kind, col in ((1, 'paint', IVORY), (-1, 'paint', inner)):
            if col is None:
                continue
            pts = [[v3(x, y, z + 0.06 * f) for y in ys] for x in xs]

            def skip(i, j):
                cx, cy = (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2
                return any(q[0] < cx < q[1] and q[2] < cy < q[3] for q in holes)
            grid(P, kind, pts, col, nrm=lambda i, j, f=f: v3(0, 0, f), skip=skip)
        for q in holes:
            for (a, b) in ((v3(q[0], q[2], z), v3(q[0], q[3], z)), (v3(q[1], q[2], z), v3(q[1], q[3], z)), (v3(q[0], q[3], z), v3(q[1], q[3], z)), (v3(q[0], q[2], z), v3(q[1], q[2], z))):
                if q[4] == 'door' and a[1] == b[1] == q[2]:
                    continue
                beam(P, 'wood', a, b, 0.05, 0.09, TEAK, up=v3(0, 0, 1) if a[1] != b[1] else UP)
            if q[4] == 'win':
                for i in (1, 2):
                    x = q[0] + (q[1] - q[0]) * i / 3
                    beam(P, 'paint', v3(x, q[2], z), v3(x, q[3], z), 0.016, 0.02, IVORY, up=v3(0, 0, 1), ch=0.004)
                for i in (1, 2, 3):
                    y = q[2] + (q[3] - q[2]) * i / 4
                    beam(P, 'paint', v3(q[0], y, z), v3(q[1], y, z), 0.016, 0.016, IVORY, ch=0.004)
    wall(z, y0, y1, w, [(-0.55, 0.55, MAIN, 5.42, 'door'), (-2.25, -1.25, 4.15, 5.25, 'win'), (1.25, 2.25, 4.15, 5.25, 'win')], 1, hexc('#e6d7b5'))
    for sx in (-1, 1):
        P.solid(sx * 0.6, sx * (w + 0.1), MAIN, QUARTER, z - 0.16, z + 0.16, 1)
        # pilasters and panels
        for x in (0.82, 2.48):
            beam(P, 'paint', v3(sx * x, MAIN, z + 0.09), v3(sx * x, y1, z + 0.09), 0.11, 0.04, NAVY, up=v3(0, 0, 1), vary=0)
            box(P, 'gilt', v3(sx * x, y1 - 0.12, z + 0.11), (0.15, 0.07, 0.05), GOLD, vary=0)
            box(P, 'gilt', v3(sx * x, MAIN + 0.08, z + 0.11), (0.14, 0.08, 0.045), GOLD, vary=0)
        box(P, 'paint', v3(sx * 1.75, 3.72, z + 0.075), (0.5, 0.28, 0.02), NAVY, vary=0)
        door_leaf(P, v3(sx * 0.57, MAIN, z - 0.125), sx)
        lantern(P, v3(sx * 0.82, 5.05, z + 0.3), 0.11)
        beam(P, 'brass', v3(sx * 0.82, 5.3, z + 0.1), v3(sx * 0.82, 5.3, z + 0.32), 0.012, 0.012, BRASS)
    P.solid(-0.6, 0.6, 5.42, QUARTER, z - 0.16, z + 0.16, 1)
    # the sill closes the joint between the deck outside and the cabin floor
    box(P, 'wood', v3(0, MAIN + 0.004, z - 0.02), (0.56, 0.022, 0.13), DARKW)
    box(P, 'brass', v3(0, MAIN + 0.026, z - 0.02), (0.5, 0.005, 0.045), BRASS, ch=0.002, vary=0)
    beam(P, 'gilt', v3(-w - 0.1, QUARTER - 0.02, z + 0.14), v3(w + 0.1, QUARTER - 0.02, z + 0.14), 0.06, 0.12, GOLD, vary=0)
    # an arched crest over the door
    box(P, 'paint', v3(0, 5.6, z + 0.09), (0.7, 0.12, 0.03), NAVY, vary=0)
    ball(P, 'gilt', v3(0, 5.6, z + 0.13), 0.1, GOLD, 12, 7, squash=(1, 1, 0.5))
    for sx in (-1, 1):
        spiral(P, v3(sx * 0.32, 5.6, z + 0.14), 0.1, sx)

    z = FORE_Z
    w = half_z(z, 4.0) - 0.12
    wall(z, MAIN, FORE - 0.1, w, [], 1, None)
    grid(P, 'paint', [[v3(x, y, z - 0.06) for y in (MAIN, 4.0, FORE - 0.05)] for x in [-w + 2 * w * i / 8 for i in range(9)]], IVORY, nrm=lambda i, j: v3(0, 0, -1))
    P.solid(-w - 0.2, w + 0.2, MAIN, FORE - 0.2, z - 0.1, 17.5)
    box(P, 'wood', v3(0, 4.02, z - 0.09), (0.5, 0.7, 0.035), TEAK)
    for y in (3.55, 4.02, 4.5):
        box(P, 'wood', v3(0, y, z - 0.125), (0.46, 0.05, 0.015), DARKW)
    ball(P, 'brass', v3(0.36, 4.0, z - 0.16), 0.04, BRASS, 8, 6)
    for sx in (-1, 1):
        box(P, 'paint', v3(sx * 1.3, 4.05, z - 0.08), (0.55, 0.5, 0.02), NAVY, vary=0)
        lantern(P, v3(sx * 0.72, 4.42, z - 0.24), 0.1)
    beam(P, 'gilt', v3(-w, FORE - 0.02, z - 0.1), v3(w, FORE - 0.02, z - 0.1), 0.05, 0.1, GOLD, vary=0)


def topsides(P):
    P.asset = 'ship_hull'
    deck(P, MAIN, CABIN_Z - 0.0, 11.0, holes=[COMPANION])
    deck(P, QUARTER, -18.75, CABIN_Z + 0.1, inset=0.1, under=IVORY)
    deck(P, FORE, FORE_Z - 0.1, 17.6, inset=0.14, under=None)
    walls_solid(P)
    bulkheads(P)
    # stairs up to the quarterdeck and the forecastle, and down to the lower deck
    for sx in (-1, 1):
        xa, xb = sorted((sx * 2.72, sx * 3.72))
        stairs(P, xa, xb, CABIN_Z + 3.05, CABIN_Z + 0.05, MAIN, QUARTER, 10, rail=-1 if sx > 0 else 1)
        xa, xb = sorted((sx * 2.3, sx * 3.2))
        stairs(P, xa, xb, FORE_Z - 1.9, FORE_Z - 0.1, MAIN, FORE, 6, rail=-1 if sx > 0 else 1)
    stairs(P, -0.55, 0.55, -5.15, -2.4, LOWER, MAIN, 9, rail=0)
    x0, x1, z0, z1 = COMPANION
    railing(P, v3(x0 - 0.06, MAIN, z1), v3(x0 - 0.06, MAIN, z0 - 0.06))
    railing(P, v3(x1 + 0.06, MAIN, z1), v3(x1 + 0.06, MAIN, z0 - 0.06))
    railing(P, v3(x0 - 0.06, MAIN, z0 - 0.06), v3(x1 + 0.06, MAIN, z0 - 0.06), n=4)
    # rail along the edge of the quarterdeck and of the forecastle, open at the stairs
    zq = CABIN_Z + 0.02
    railing(P, v3(-2.62, QUARTER, zq), v3(-0.45, QUARTER, zq))
    railing(P, v3(0.45, QUARTER, zq), v3(2.62, QUARTER, zq))
    zf = FORE_Z - 0.02
    railing(P, v3(-2.2, FORE, zf), v3(2.2, FORE, zf))
    # belfry in the middle of the quarterdeck rail
    for sx in (-1, 1):
        box(P, 'wood', v3(sx * 0.38, QUARTER + 0.8, zq), (0.055, 0.8, 0.075), TEAK)
    box(P, 'wood', v3(0, QUARTER + 1.62, zq), (0.55, 0.06, 0.1), TEAK)
    for sx in (-1, 1):
        box(P, 'gilt', v3(sx * 0.28, QUARTER + 1.77, zq), (0.33, 0.025, 0.14), GOLD, R=rot_z(-sx * 0.36), vary=0)
    ball(P, 'gilt', v3(0, QUARTER + 1.96, zq), 0.07, GOLD, 10, 6)
    P.solid(-0.45, 0.45, QUARTER, QUARTER + 1.0, zq - 0.1, zq + 0.1)
    # hatch with its grating
    hatch(P, 5.0, 1.15, 1.2)
    # fife rails round the masts, with belaying pins and coils
    for name in ('main',):
        z = MASTS[name][0]
        for sx in (-1, 1):
            for dz in (-0.75, 0.75):
                box(P, 'wood', v3(sx * 0.8, MAIN + 0.42, z + dz), (0.06, 0.42, 0.06), TEAK)
            beam(P, 'wood', v3(sx * 0.8, MAIN + 0.78, z - 0.95), v3(sx * 0.8, MAIN + 0.78, z + 0.95), 0.09, 0.05, TEAK)
            P.solid(sx * 0.7, sx * 0.9, MAIN, MAIN + 0.84, z - 0.95, z + 0.95)
            for i in range(6):
                pin(P, v3(sx * 0.8, MAIN + 0.78, z - 0.75 + 0.3 * i))
    # capstan
    capstan(P, v3(0, MAIN, 8.2))
    # pins and coils along the bulwarks
    for side in (1, -1):
        for z in (0.3, 0.9, 1.5, 4.7, 5.3, 5.9):
            p = skin(s_of(z), 3.95, side, 0.3)
            pin(P, p)
            if z in (0.3, 1.5, 5.3):
                q = p + v3(-side * 0.07, -0.18, 0)
                for k in range(3):
                    ring(P, 'rope', q + v3(-side * 0.03 * k, -0.06, 0.02 * k), 0.15, 0.022, ROPE, 12, 4, M=rot_z(math.pi / 2) @ rot_x(0.0))
        pts = [skin(s_of(z), 3.95, side, 0.27) for z in (-0.1, 0.9, 1.9)]
        sweep(P, 'wood', pts, [(-0.07, -0.03), (-0.07, 0.03), (0.07, 0.03), (0.07, -0.03)], TEAK)
        pts = [skin(s_of(z), 3.95, side, 0.27) for z in (4.4, 5.3, 6.2)]
        sweep(P, 'wood', pts, [(-0.07, -0.03), (-0.07, 0.03), (0.07, 0.03), (0.07, -0.03)], TEAK)
    # deck cargo
    barrel(P, v3(2.35, MAIN, 9.3 - 0.9), 0.3, 0.82); barrel(P, v3(-2.05, MAIN, 8.1), 0.28, 0.76); barrel(P, v3(-1.55, MAIN, 9.75), 0.3, 0.82)
    coil(P, v3(1.7, MAIN, 9.8)); coil(P, v3(-2.6, MAIN, 1.6), 0.3); coil(P, v3(2.7, MAIN, 0.2), 0.28)
    # gangway steps on the outside, and the boarding ladder's rungs down to the water
    for side in (1, -1):
        zc = sum(ENTRY) / 2
        for y in np.arange(-0.9, 3.2, 0.3):
            p = skin(s_of(zc), y, side)
            box(P, 'wood', p + v3(side * 0.06, 0, 0), (0.09, 0.03, 0.34), OAK)
    quarterdeck(P)
    forecastle(P)


def hatch(P, z, hx, hz):
    for a, b in ((v3(-hx, MAIN + 0.13, z - hz), v3(hx, MAIN + 0.13, z - hz)), (v3(-hx, MAIN + 0.13, z + hz), v3(hx, MAIN + 0.13, z + hz)), (v3(-hx, MAIN + 0.13, z - hz), v3(-hx, MAIN + 0.13, z + hz)), (v3(hx, MAIN + 0.13, z - hz), v3(hx, MAIN + 0.13, z + hz))):
        beam(P, 'wood', a, b, 0.07, 0.15, TEAK)
    quadpanel(P, 'dark', v3(-hx, MAIN + 0.05, z - hz), v3(-hx, MAIN + 0.05, z + hz), v3(hx, MAIN + 0.05, z + hz), v3(hx, MAIN + 0.05, z - hz), (0.02, 0.02, 0.025))
    for i in range(1, 11):
        x = -hx + 2 * hx * i / 11
        box(P, 'wood', v3(x, MAIN + 0.23, z), (0.035, 0.035, hz), OAK, ch=0.006)
    for i in range(1, 11):
        y = z - hz + 2 * hz * i / 11
        box(P, 'wood', v3(0, MAIN + 0.235, y), (hx, 0.035, 0.035), OAK, ch=0.006)
    P.solid(-hx - 0.07, hx + 0.07, MAIN, MAIN + 0.27, z - hz - 0.07, z + hz + 0.07)


def pin(P, p):
    lathe(P, 'wood', [(0.0, -0.17), (0.018, -0.16), (0.018, 0.05), (0.03, 0.08), (0.032, 0.17), (0.0, 0.2)], 6, PALE, at=p, crease=60)


def capstan(P, c):
    lathe(P, 'wood', [(0.5, 0.0), (0.5, 0.1), (0.36, 0.13), (0.27, 0.35), (0.25, 0.6), (0.32, 0.78), (0.45, 0.82), (0.46, 1.0), (0.42, 1.04), (0.0, 1.06)], 14, TEAK, at=c)
    for j in range(6):
        a = math.tau * j / 6
        d = v3(math.cos(a), 0, math.sin(a))
        beam(P, 'wood', c + d * 0.28 + UP * 0.14, c + d * 0.31 + UP * 0.74, 0.035, 0.05, OAK, up=d)
        box(P, 'dark', c + d * 0.455 + UP * 0.91, (0.012, 0.045, 0.045), (0.03, 0.02, 0.02), R=rot_y(-a))
    lathe(P, 'brass', [(0.16, 1.05), (0.16, 1.08), (0.05, 1.12), (0.0, 1.13)], 12, BRASS, at=c)
    P.solid(c[0] - 0.42, c[0] + 0.42, c[1], c[1] + 1.05, c[2] - 0.42, c[2] + 0.42)


def quarterdeck(P):
    y = QUARTER
    # wheel box: two standards the wheel turns between, and the barrel is part of the wheel
    for dz in (-0.28, 0.28):
        box(P, 'wood', v3(0, y + 0.42, -12.6 + dz), (0.09, 0.42, 0.05), TEAK)
        box(P, 'wood', v3(0, y + 0.05, -12.6 + dz), (0.3, 0.05, 0.08), TEAK)
        box(P, 'brass', v3(0, y + 0.86, -12.6 + dz), (0.1, 0.025, 0.06), BRASS)
    P.solid(-0.5, 0.5, y, y + 1.3, -12.95, -12.3)
    # grating the helmsman stands on
    for i in range(7):
        box(P, 'wood', v3(-0.55 + 1.1 * i / 6, y + 0.03, -13.55), (0.05, 0.03, 0.38), OAK, ch=0.006)
    # binnacle
    c = v3(0, y, -11.45)
    lathe(P, 'wood', [(0.24, 0), (0.24, 0.08), (0.17, 0.14), (0.15, 0.6), (0.2, 0.78), (0.22, 0.86)], 8, TEAK, at=c)
    lathe(P, 'brass', [(0.23, 0.86), (0.24, 0.94), (0.2, 1.0), (0.19, 1.08), (0.12, 1.2), (0.0, 1.24)], 12, BRASS, at=c)
    for sx in (-1, 1):
        ball(P, 'brass', c + v3(sx * 0.3, 0.92, 0), 0.075, IRON, 10, 6)
    P.solid(-0.22, 0.22, y, y + 1.2, -11.67, -11.23)
    # skylight over the cabin
    z = -15.5
    for sx in (-1, 1):
        beam(P, 'wood', v3(sx * 0.6, y + 0.16, z - 0.9), v3(sx * 0.6, y + 0.16, z + 0.9), 0.05, 0.16, TEAK)
        for i in range(4):
            zz = z - 0.9 + 1.8 * i / 3
            beam(P, 'wood', v3(sx * 0.62, y + 0.32, zz), v3(0, y + 0.66, zz), 0.03, 0.03, TEAK)
        quadpanel(P, 'pane', v3(sx * 0.6, y + 0.32, z - 0.88), v3(sx * 0.6, y + 0.32, z + 0.88), v3(0, y + 0.65, z + 0.88), v3(0, y + 0.65, z - 0.88), hexc('#ffd996'))
        for i in range(4):
            line(P, v3(sx * (0.5 - 0.13 * i), y + 0.42 + 0.071 * i, z - 0.88), v3(sx * (0.5 - 0.13 * i), y + 0.42 + 0.071 * i, z + 0.88), 0.009, BRASS, kind='brass', sides=4)
    for dz in (-0.9, 0.9):
        beam(P, 'wood', v3(-0.6, y + 0.16, z + dz), v3(0.6, y + 0.16, z + dz), 0.04, 0.16, TEAK)
        m = P.mb('wood')
        n = v3(0, 0, math.copysign(1, dz))
        face(m, [m.add(v3(-0.6, y + 0.32, z + dz), n, TEAK, (0, 0)), m.add(v3(0.6, y + 0.32, z + dz), n, TEAK, (1.2, 0)), m.add(v3(0, y + 0.66, z + dz), n, TEAK, (0.6, 0.34))])
    beam(P, 'wood', v3(0, y + 0.67, z - 0.95), v3(0, y + 0.67, z + 0.95), 0.05, 0.03, TEAK)
    P.solid(-0.65, 0.65, y, y + 0.6, z - 0.95, z + 0.95)
    # bench across the stern, cushioned
    zb = -18.05
    w = 2.5
    box(P, 'wood', v3(0, y + 0.38, zb), (w, 0.03, 0.27), OAK)
    for i in range(6):
        box(P, 'wood', v3(-w + 0.1 + (2 * w - 0.2) * i / 5, y + 0.18, zb), (0.04, 0.18, 0.22), TEAK)
    for i in range(3):
        box(P, 'cloth', v3(-1.62 + 1.62 * i, y + 0.45, zb), (0.77, 0.045, 0.25), RED, ch=0.035)
    P.solid(-w, w, y, y + 0.45, zb - 0.3, zb + 0.27)
    # the three stern lanterns
    for x, h in ((-1.9, 7.0), (0, 8.2), (1.9, 7.0)):
        b = v3(x, 6.4, -19.35)
        tube(P, 'gilt', [b, v3(x, h - 0.45, -19.55), v3(x, h - 0.24, -19.62)], [0.06, 0.04, 0.05], 7, GOLD)
        lantern(P, v3(x, h, -19.62), 0.24)
    ensign = v3(0, 6.4, -19.3)
    tube(P, 'spar', [ensign + v3(0.0, 0, 0.35), v3(0.0, 11.2, -21.0)], [0.05, 0.03], 8, SPAR)
    ball(P, 'gilt', v3(0, 11.25, -21.02), 0.075, GOLD, 10, 6)


def forecastle(P):
    y = FORE
    for sx in (-1, 1):
        for dz in (0, 0.5):
            lathe(P, 'iron', [(0.11, 0), (0.09, 0.05), (0.08, 0.25), (0.12, 0.3), (0.1, 0.36), (0, 0.37)], 9, IRON, at=v3(sx * 1.0, y, 13.6 + dz))
        P.solid(sx * 0.88, sx * 1.12, y, y + 0.36, 13.45, 14.25)
    coil(P, v3(-1.7, y, 12.4), 0.3, 4); coil(P, v3(1.75, y, 12.7), 0.28)
    P.solid(-0.32, 0.32, y, y + 1.0, 15.3, 17.6)          # heel of the bowsprit
    box(P, 'wood', v3(0, y + 0.3, 15.5), (0.42, 0.32, 0.14), TEAK)
    # benches against the rail, looking out over the bow
    for sx in (-1, 1):
        c = v3(sx * 1.95, y, 11.9)
        crate(P, v3(sx * 2.55, y, 11.6), (0.26, 0.22, 0.4))


# ------------------------------------------------------------------ inside
LAMPS = []


def cabin(P):
    P.asset = 'ship_in'
    F = MAIN
    cz = -14.9
    deck_floor(P, F + 0.006, -18.25, CABIN_Z - 0.06, 'floor')
    # beams under the quarterdeck
    for z in np.arange(-17.6, -7.8, 1.3):
        w = half_z(z, 5.5) - 0.2
        beam(P, 'wood', v3(-w, QUARTER - 0.19, z), v3(w, QUARTER - 0.19, z), 0.08, 0.07, TEAK)
    # wainscot along both sides
    for side in (1, -1):
        pts = [v3(side * (half_z(z, 3.8) - 0.23), F, z) for z in np.arange(-18.2, -7.7, 0.75)]
        for a, b in zip(pts, pts[1:]):
            beam(P, 'wood', a + UP * 0.4, b + UP * 0.4, 0.02, 0.4, TEAK)
        sweep(P, 'wood', [p + UP * 0.83 for p in pts], [(-0.05, -0.03), (-0.05, 0.03), (0.05, 0.03), (0.05, -0.03)], DARKW)
    # rug under the desk, a second one by the door
    rug(P, v3(0, F + 0.012, cz + 0.2), 1.5, 1.9, RED, GOLD)
    rug(P, v3(0, F + 0.012, -9.0), 0.75, 0.9, NAVY, CREAM)
    # window seat under the stern gallery
    box(P, 'wood', v3(0, F + 0.21, -17.95), (2.75, 0.21, 0.3), TEAK)
    for i in range(5):
        box(P, 'wood', v3(-2.2 + 1.1 * i, F + 0.21, -17.64), (0.48, 0.15, 0.015), DARKW)
        box(P, 'cloth', v3(-2.2 + 1.1 * i, F + 0.47, -17.95), (0.53, 0.05, 0.28), RED, ch=0.04)
    for x in (-2.3, -1.2, 1.1, 2.35):
        box(P, 'cloth', v3(x, F + 0.7, -18.1), (0.22, 0.2, 0.07), GOLD if x < 0 else CREAM, R=rot_x(-0.25), ch=0.06)
    P.solid(-2.9, 2.9, F, F + 0.5, -18.4, -17.63)
    desk(P, v3(0, F, cz))
    chair(P, v3(0, F, cz - 0.95), 0.0)
    chair(P, v3(-0.75, F, cz + 1.05), math.pi - 0.25); chair(P, v3(0.75, F, cz + 1.05), math.pi + 0.25)
    # the bed, port side, with posts and curtains
    bed(P, v3(2.45, F, -11.3))
    # sideboard and shelves to starboard
    bookcase(P, v3(-3.05, F, -11.4), 1.1)
    # a round table with a globe, sea chest at the foot of the bed
    globe(P, v3(-2.45, F, -14.2))
    chest(P, v3(2.5, F, -13.0), 0.0)
    # table by the door with a tea set
    c = v3(-2.3, F, -8.9)
    lathe(P, 'wood', [(0.28, 0), (0.26, 0.05), (0.06, 0.12), (0.05, 0.6), (0.16, 0.68), (0.55, 0.7), (0.56, 0.74), (0.0, 0.745)], 18, TEAK, at=c)
    P.solid(c[0] - 0.42, c[0] + 0.42, F, F + 0.74, c[2] - 0.42, c[2] + 0.42)
    teaset(P, c + UP * 0.745)
    for x, z in ((-1.3, cz + 0.6), (1.3, cz + 0.6), (0, -9.4)):
        lantern(P, v3(x, 5.25, z), 0.13, hang=0.42)
        LAMPS.append((x, 5.25, z, 1.0))


def deck_floor(P, y, z0, z1, kind):
    n = int((z1 - z0) / 0.6)
    pts = []
    for i in range(n + 1):
        z = z0 + (z1 - z0) * i / n
        w = half_z(z, y) - 0.2
        pts.append([v3(-w + 2 * w * k / 10, y, z) for k in range(11)])
    grid(P, kind, pts, hexc('#b98452') if kind == 'floor' else PALE, nrm=lambda i, j: UP, uv=lambda i, j: (pts[i][j][2], pts[i][j][0]))


def rug(P, c, hx, hz, col, edge):
    for (a, b, cc, y) in ((hx, hz, edge, 0.0), (hx - 0.08, hz - 0.08, col, 0.003), (hx - 0.24, hz - 0.24, edge, 0.006), (hx - 0.28, hz - 0.28, shade(col, 0.8), 0.009)):
        p = np.array(c) + UP * y
        quadpanel(P, 'cloth', p + v3(-a, 0, -b), p + v3(-a, 0, b), p + v3(a, 0, b), p + v3(a, 0, -b), cc, 4, 4)
    n = int(hx * 2 / 0.06)
    for s in (-1, 1):
        for i in range(n):
            x = -hx + 0.03 + i * 0.06
            box(P, 'cloth', np.array(c) + v3(x, 0.003, s * (hz + 0.04)), (0.01, 0.003, 0.05), CREAM, ch=0.001)
    p = np.array(c) + UP * 0.012
    for k in range(3):
        a, b = ((h - 0.28) * (0.9 - 0.29 * k) for h in (hx, hz))      # a lozenge that stays inside the border
        q = [p + UP * 0.002 * k + d for d in (v3(-a, 0, 0), v3(0, 0, b), v3(a, 0, 0), v3(0, 0, -b))]
        quadpanel(P, 'cloth', *q, edge if k % 2 == 0 else col)


def desk(P, c):
    c = np.array(c, float)
    box(P, 'wood', c + UP * 0.76, (1.05, 0.035, 0.52), TEAK)
    box(P, 'felt', c + UP * 0.797, (0.86, 0.004, 0.38), GREEN, ch=0.002)
    for sx in (-1, 1):
        box(P, 'wood', c + v3(sx * 0.74, 0.38, 0), (0.25, 0.35, 0.46), TEAK)
        for k in range(3):
            box(P, 'wood', c + v3(sx * 0.74, 0.19 + 0.2 * k, -0.465), (0.21, 0.08, 0.015), OAK)
            ball(P, 'brass', c + v3(sx * 0.74, 0.19 + 0.2 * k, -0.495), 0.02, BRASS, 7, 5)
        for sz in (-1, 1):
            ball(P, 'wood', c + v3(sx * 0.9, 0.03, sz * 0.38), 0.045, DARKW, 8, 6)
    box(P, 'wood', c + v3(0, 0.62, 0.3), (0.5, 0.1, 0.02), TEAK)
    P.solid(c[0] - 1.05, c[0] + 1.05, c[1], c[1] + 0.8, c[2] - 0.52, c[2] + 0.52)
    t = c + UP * 0.803
    # a chart held down with a brass divider and a compass, books, an inkwell, a candle lantern
    box(P, 'paper', t + v3(-0.1, 0.002, 0.02), (0.46, 0.002, 0.31), hexc('#ecdcb0'), R=rot_y(0.08), ch=0.0005)
    tube(P, 'paper', [t + v3(-0.62, 0.035, -0.2), t + v3(-0.58, 0.035, 0.3)], 0.03, 10, hexc('#e6d4a4'))
    tube(P, 'paper', [t + v3(-0.72, 0.03, -0.15), t + v3(-0.66, 0.03, 0.27)], 0.025, 10, hexc('#efe2be'))
    lathe(P, 'brass', [(0.0, 0.0), (0.07, 0.0), (0.075, 0.02), (0.065, 0.032), (0.0, 0.03)], 16, BRASS, at=t + v3(0.24, 0.004, 0.2))
    for d in (-0.05, 0.05):
        tube(P, 'brass', [t + v3(0.02, 0.012, -0.12), t + v3(0.02 + d, 0.008, 0.05)], [0.008, 0.003], 5, BRASS)
    for k, (cc, w) in enumerate(((RED, 0.13), (NAVY, 0.12), (GREEN, 0.105))):
        box(P, 'cloth', t + v3(0.66, 0.025 + 0.05 * k, 0.12), (w, 0.024, 0.09), cc, R=rot_y(0.2 * k), ch=0.006)
    lathe(P, 'brass', [(0.05, 0), (0.055, 0.02), (0.03, 0.06), (0.0, 0.065)], 10, IRON, at=t + v3(0.45, 0, -0.22))
    tube(P, 'paper', [t + v3(0.45, 0.05, -0.22), t + v3(0.53, 0.28, -0.26)], [0.004, 0.014], 5, IVORY)
    lantern(P, t + v3(0.82, 0.16, -0.25), 0.12)
    LAMPS.append((c[0] + 0.82, t[1] + 0.3, c[2] - 0.25, 0.5))


def chair(P, c, yaw, col=RED):
    c = np.array(c, float)
    R = rot_y(yaw)
    q = lambda x, y, z: c + R @ v3(x, y, z)
    for sx in (-1, 1):
        tube(P, 'wood', [q(sx * 0.2, 0, 0.2), q(sx * 0.21, 0.42, 0.2)], [0.02, 0.028], 7, TEAK)
        tube(P, 'wood', [q(sx * 0.2, 0, -0.24), q(sx * 0.2, 0.45, -0.2), q(sx * 0.2, 1.0, -0.29)], [0.022, 0.028, 0.02], 7, TEAK)
        ball(P, 'wood', q(sx * 0.2, 1.02, -0.29), 0.03, TEAK, 8, 6)
        tube(P, 'wood', [q(sx * 0.24, 0.45, 0.18), q(sx * 0.25, 0.66, 0.18), q(sx * 0.24, 0.68, -0.05), q(sx * 0.21, 0.68, -0.24)], 0.02, 6, TEAK)
    box(P, 'wood', q(0, 0.42, 0), (0.235, 0.03, 0.225), TEAK, R=R)
    box(P, 'cloth', q(0, 0.465, 0.0), (0.21, 0.035, 0.2), col, R=R, ch=0.03)
    box(P, 'cloth', q(0, 0.78, -0.25), (0.17, 0.17, 0.025), col, R=R @ rot_x(-0.13), ch=0.02)
    for y in (0.58, 0.97):
        beam(P, 'wood', q(-0.2, y, -0.225 - 0.12 * (y - 0.45)), q(0.2, y, -0.225 - 0.12 * (y - 0.45)), 0.018, 0.035, TEAK, up=UP)
    P.solid(c[0] - 0.24, c[0] + 0.24, c[1], c[1] + 0.48, c[2] - 0.24, c[2] + 0.24)


def bed(P, c):
    """Head towards the stern (-Z). 1.25 m wide, 2.1 m long."""
    c = np.array(c, float)
    hx, hz = 0.63, 1.08
    box(P, 'wood', c + UP * 0.2, (hx, 0.2, hz), TEAK)
    for k in range(3):
        box(P, 'wood', c + v3(-hx - 0.005, 0.2, -0.72 + 0.72 * k), (0.012, 0.13, 0.31), DARKW)
        ball(P, 'brass', c + v3(-hx - 0.03, 0.22, -0.72 + 0.72 * k), 0.02, BRASS, 7, 5)
    box(P, 'cloth', c + UP * 0.48, (hx - 0.03, 0.09, hz - 0.03), IVORY, ch=0.07)
    # blanket with a soft fold
    pts = [[c + v3(-hx + 0.0 + (2 * hx) * i / 8, 0.585 + 0.012 * math.sin(i * 1.7 + j) - (0.12 if i in (0, 8) else 0), -0.35 + (hz + 0.33) * j / 8 * 1.0) for j in range(9)] for i in range(9)]
    grid(P, 'cloth', pts, NAVY, flip=True, nrm=lambda i, j: UP)
    box(P, 'cloth', c + v3(0, 0.6, -0.38), (hx, 0.025, 0.11), IVORY, ch=0.02)
    box(P, 'cloth', c + v3(0, 0.63, -0.78), (0.42, 0.075, 0.2), IVORY, R=rot_x(0.12), ch=0.07)
    P.solid(c[0] - hx, c[0] + hx, c[1], c[1] + 0.56, c[2] - hz, c[2] + hz)
    for sx, sz in ((-1, -1), (-1, 1), (1, -1), (1, 1)):
        p = c + v3(sx * (hx - 0.04), 0.4, sz * (hz - 0.04))
        lathe(P, 'wood', [(0.045, 0), (0.05, 0.1), (0.03, 0.2), (0.04, 0.7), (0.028, 1.2), (0.04, 1.6), (0.04, 1.7)], 8, TEAK, at=p, crease=50)
    for sz in (-1, 1):
        beam(P, 'wood', c + v3(-hx, 2.08, sz * (hz - 0.04)), c + v3(hx, 2.08, sz * (hz - 0.04)), 0.03, 0.05, TEAK)
    beam(P, 'wood', c + v3(-hx + 0.04, 2.08, -hz), c + v3(-hx + 0.04, 2.08, hz), 0.03, 0.05, TEAK)
    # curtains gathered at the two posts on the open side, and a valance
    for sz in (-1, 1):
        n = 20
        pts = []
        for i in range(n + 1):
            u = i / n
            pts.append([c + v3(-hx + 0.04 + 0.045 * math.sin(u * 34) - 0.01, 2.04 - 1.55 * v, sz * (hz - 0.08) - sz * u * (0.52 - 0.3 * math.sin(math.pi * min(1, v * 1.1)) ** 2)) for v in [j / 6 for j in range(7)]])
        grid(P, 'cloth', pts, RED)
        ring(P, 'gilt', c + v3(-hx + 0.04, 1.2, sz * (hz - 0.2)), 0.1, 0.018, GOLD, 12, 5)
    pts = [[c + v3(-hx + 0.02 + 0.02 * math.sin(i * 1.9), 2.06 - (0.2 + 0.05 * abs(math.sin(i * math.pi / 5))) * j, -hz + 2 * hz * i / 30) for j in range(2)] for i in range(31)]
    grid(P, 'cloth', pts, RED)


def bookcase(P, c, hz):
    """Against the starboard side, facing +X."""
    c = np.array(c, float)
    d = 0.17
    for z in (-hz, 0, hz):
        box(P, 'wood', c + v3(0, 1.0, z), (d, 1.0, 0.025), TEAK)
    rng = random.Random(8)
    for k in range(6):
        y = 0.04 + 0.38 * k
        box(P, 'wood', c + v3(0, y, 0), (d + (0.03 if k in (0, 5) else 0), 0.02, hz + 0.02), TEAK)
        if k == 5:
            continue
        for s in (-1, 0):
            z = s * hz + 0.05
            while z < (s + 1) * hz - 0.09:
                t = rng.uniform(0.018, 0.034)
                h = rng.uniform(0.11, 0.155)
                if rng.random() < 0.1:
                    z += 0.12
                    continue
                box(P, 'cloth', c + v3(0.02, y + 0.02 + h, z + t), (0.11, h, t - 0.002), rng.choice([RED, NAVY, GREEN, hexc('#7a5a34'), hexc('#c9b27c'), hexc('#4b3a55')]), ch=0.004, vary=0.25)
                box(P, 'gilt', c + v3(0.132, y + 0.02 + h * 1.5, z + t), (0.002, 0.008, t * 0.8), GOLD, ch=0.0005)
                z += 2 * t + 0.002
        line(P, c + v3(d - 0.01, y + 0.14, -hz), c + v3(d - 0.01, y + 0.14, hz), 0.008, BRASS, kind='brass', sides=5)
    box(P, 'paint', c + v3(-d + 0.01, 1.0, 0), (0.01, 0.98, hz), hexc('#4a2f1f'))
    P.solid(c[0] - d - 0.1, c[0] + d, c[1], c[1] + 2.0, c[2] - hz, c[2] + hz)


def globe(P, c):
    c = np.array(c, float)
    for j in range(3):
        a = math.tau * j / 3 + 0.4
        d = v3(math.cos(a), 0, math.sin(a))
        tube(P, 'wood', [c + d * 0.3, c + d * 0.24 + UP * 0.35, c + d * 0.33 + UP * 0.68], [0.025, 0.02, 0.028], 7, TEAK)
    ring(P, 'wood', c + UP * 0.72, 0.35, 0.03, TEAK, 24, 6)
    ring(P, 'brass', c + UP * 0.74, 0.3, 0.01, BRASS, 22, 5, M=rot_x(math.pi / 2) @ rot_x(0.4))
    R = 0.275
    rng = random.Random(3)
    from kit import fnoise

    def land(i, j):
        p = v3(math.sin(math.pi * i / 16) * math.cos(math.tau * j / 28), math.cos(math.pi * i / 16), math.sin(math.pi * i / 16) * math.sin(math.tau * j / 28))
        return hexc('#c9a764') if fnoise(p + 7.3, 1.6, 3) > 0.02 else hexc('#5f9aa3')
    pts = [[c + UP * 0.74 + R * v3(math.sin(math.pi * i / 16) * math.cos(math.tau * j / 28), math.cos(math.pi * i / 16), math.sin(math.pi * i / 16) * math.sin(math.tau * j / 28)) for j in range(29)] for i in range(17)]
    grid(P, 'paper', pts, land, nrm=lambda i, j: norm(pts[i][j] - c - UP * 0.74))
    P.solid(c[0] - 0.32, c[0] + 0.32, c[1], c[1] + 0.95, c[2] - 0.32, c[2] + 0.32)


def chest(P, c, yaw, solid=True):
    c = np.array(c, float)
    R = rot_y(yaw)
    q = lambda x, y, z: c + R @ v3(x, y, z)
    box(P, 'wood', q(0, 0.2, 0), (0.42, 0.2, 0.25), OAK, R=R)
    n = 9
    pts = [[q(-0.42 + 0.84 * i, 0.4 + 0.17 * math.sin(math.pi * j / n), -0.25 * math.cos(math.pi * j / n)) for j in range(n + 1)] for i in (0, 1)]
    grid(P, 'wood', pts, OAK, nrm=lambda i, j: norm(R @ v3(0, math.sin(math.pi * j / n) + 0.1, -math.cos(math.pi * j / n))))
    m = P.mb('wood')
    for sx in (-1, 1):
        nn = R @ v3(sx, 0, 0)
        ids = [m.add(pts[0 if sx < 0 else 1][j], nn, OAK, (j * 0.05, 0)) for j in range(n + 1)]
        face(m, ids)
        for x in (sx * 0.3,):
            strap = [q(x, 0.02, 0.26), q(x, 0.4, 0.262)] + [q(x, 0.4 + 0.18 * math.sin(math.pi * j / 6), 0.262 * math.cos(math.pi * j / 6)) for j in range(1, 6)] + [q(x, 0.4, -0.262), q(x, 0.02, -0.26)]
            sweep(P, 'brass', strap, [(-0.035, -0.006), (-0.035, 0.006), (0.035, 0.006), (0.035, -0.006)], BRASS, up=R @ v3(0, 0.01, 1) if False else norm(R @ v3(0.0, 0.4, 0.9)))
    box(P, 'brass', q(0, 0.38, 0.26), (0.06, 0.08, 0.012), BRASS, R=R)
    if solid:
        P.solid(c[0] - 0.42, c[0] + 0.42, c[1], c[1] + 0.55, c[2] - 0.28, c[2] + 0.28)


def teaset(P, t):
    lathe(P, 'brass', [(0.17, 0), (0.18, 0.012), (0.0, 0.012)], 18, BRASS, at=t)
    lathe(P, 'china', [(0.04, 0.012), (0.075, 0.05), (0.075, 0.09), (0.045, 0.125), (0.0, 0.14)], 14, IVORY, at=t)
    ball(P, 'china', t + UP * 0.145, 0.013, IVORY, 7, 5)
    tube(P, 'china', [t + v3(0.07, 0.06, 0), t + v3(0.12, 0.09, 0), t + v3(0.135, 0.13, 0)], [0.016, 0.011, 0.009], 6, IVORY)
    ring(P, 'china', t + v3(-0.09, 0.08, 0), 0.034, 0.007, IVORY, 12, 5, M=rot_x(math.pi / 2))
    for a in (0.8, 2.2, 4.4):
        p = t + v3(math.cos(a) * 0.3, 0, math.sin(a) * 0.3)
        lathe(P, 'china', [(0.055, 0.0), (0.065, 0.01), (0.0, 0.01)], 12, IVORY, at=p)
        lathe(P, 'china', [(0.018, 0.01), (0.034, 0.05), (0.029, 0.05), (0.014, 0.02), (0.0, 0.02)], 12, IVORY, at=p)


HAMMOCKS = [(-2.75, 8.0), (2.75, 8.0), (-1.1, 8.0), (1.1, 8.0)]


def lower(P):
    P.asset = 'ship_in'
    F = LOWER
    deck_floor(P, F, -7.4, 10.2, 'deck')
    P.solid(-4.6, 4.6, -2.6, F, -18.3, 17.0, 1)
    # bulkheads fore and aft
    for z, f in ((-7.4, 1), (10.2, -1)):
        w = half_z(z, 2.2) - 0.18
        n = 8
        grid(P, 'paint', [[v3(-w + 2 * w * i / n, y, z) for y in (F, 1.6, 2.4, MAIN - 0.1)] for i in range(n + 1)], IVORY, nrm=lambda i, j, f=f: v3(0, 0, f))
        P.solid(-w - 0.2, w + 0.2, F, MAIN - 0.2, z - (0.4 if f > 0 else 0), z + (0 if f > 0 else 0.4), 1)
        for x in np.arange(-w + 0.3, w, 0.8):
            beam(P, 'wood', v3(x, F, z + 0.03 * f), v3(x, MAIN - 0.1, z + 0.03 * f), 0.05, 0.03, TEAK, up=v3(0, 0, 1))
    # frames against the sides, beams overhead with hanging knees
    for z in [-6.9, -3.8, -0.6, 2.6, 5.8, 9.0]:
        w = half_z(z, 3.0) - 0.2
        for side in (1, -1):
            pts = [skin(s_of(z), y, side, 0.26) for y in (0.95, 1.6, 2.4, 3.05)]
            sweep(P, 'wood', pts, [(-0.07, -0.05), (-0.07, 0.07), (0.07, 0.07), (0.07, -0.05)], OAK, up=v3(side, 0, 0.01))
            tube(P, 'wood', [v3(side * (w - 0.05), 2.45, z), v3(side * (w - 0.18), 2.85, z), v3(side * (w - 0.6), 3.03, z)], 0.07, 6, OAK)
        if not (-5.4 < z < -2.4):
            beam(P, 'wood', v3(-w, MAIN - 0.2, z), v3(w, MAIN - 0.2, z), 0.1, 0.09, OAK)
        else:
            for sx in (-1, 1):
                beam(P, 'wood', v3(sx * 0.7, MAIN - 0.2, z), v3(sx * w, MAIN - 0.2, z), 0.1, 0.09, OAK)
    # mess table hung between the guns, with benches
    c = v3(0, F, 4.1)
    box(P, 'wood', c + UP * 0.72, (0.42, 0.03, 1.15), OAK)
    for dz in (-0.8, 0.8):
        for sx in (-1, 1):
            beam(P, 'wood', c + v3(sx * 0.3, 0, dz), c + v3(-sx * 0.22, 0.7, dz), 0.035, 0.045, TEAK, up=v3(0, 0, 1))
    P.solid(-0.42, 0.42, F, F + 0.75, c[2] - 1.15, c[2] + 1.15)
    for sx in (-1, 1):
        box(P, 'wood', c + v3(sx * 0.82, 0.43, 0), (0.15, 0.025, 1.1), OAK)
        for dz in (-0.85, 0, 0.85):
            box(P, 'wood', c + v3(sx * 0.82, 0.2, dz), (0.11, 0.2, 0.03), TEAK)
        P.solid(sx * 0.67, sx * 0.97, F, F + 0.455, c[2] - 1.1, c[2] + 1.1)
    for z, a in ((3.5, 0), (4.4, 1), (4.9, 2)):
        lathe(P, 'china', [(0.05, 0), (0.1, 0.012), (0.11, 0.02), (0.0, 0.012)], 14, IVORY, at=c + v3(0.2 * (-1) ** a, 0.75, z - 4.1))
        lathe(P, 'wood', [(0.038, 0), (0.042, 0.1), (0.034, 0.1), (0.03, 0.02), (0, 0.02)], 10, OAK, at=c + v3(-0.12 * (-1) ** a, 0.75, z - 4.0))
    lantern(P, v3(0, 2.6, 4.1), 0.13, hang=0.45); LAMPS.append((0, 2.6, 4.1, 1.1))
    lantern(P, v3(0, 2.6, -1.0), 0.13, hang=0.45); LAMPS.append((0, 2.6, -1.0, 1.1))
    lantern(P, v3(0, 2.6, 8.0), 0.13, hang=0.45); LAMPS.append((0, 2.6, 8.0, 0.8))
    lantern(P, v3(1.4, 2.6, -6.3), 0.12, hang=0.45); LAMPS.append((1.4, 2.6, -6.3, 0.9))
    for x, z in HAMMOCKS:
        hammock(P, v3(x, F, z))
    # stores aft
    rng = random.Random(5)
    for x, z in ((-2.9, -6.6), (-2.25, -6.75), (-3.0, -5.9)):
        barrel(P, v3(x, F, z), 0.29, 0.8)
    barrel(P, v3(-2.6, F + 0.8, -6.55), 0.26, 0.7)
    crate(P, v3(2.7, F, -6.6), (0.42, 0.34, 0.4)); crate(P, v3(2.75, F + 0.68, -6.55), (0.3, 0.24, 0.3), 0.3); crate(P, v3(2.95, F, -5.65), (0.34, 0.27, 0.34), 0.12)
    for k, (x, z) in enumerate(((1.75, -6.75), (1.6, -6.35))):
        sack(P, v3(x, F, z), 0.4 * k)
    # stove
    c = v3(-2.7, F, 6.2 - 0.2)
    chest(P, v3(2.9, F, 5.9), math.pi / 2)
    # shot racks by the guns
    for side in (1, -1):
        for z in (-3.8, -0.6, 2.6):
            p = skin(s_of(z), 1.2, side, 0.55)
            beam(P, 'wood', v3(p[0], F + 0.06, z - 0.5), v3(p[0], F + 0.06, z + 0.5), 0.09, 0.06, TEAK)
            for i in range(6):
                ball(P, 'iron', v3(p[0], F + 0.17, z - 0.42 + 0.168 * i), 0.075, IRON, 9, 6)


def hammock(P, c):
    c = np.array(c, float)
    n, m = 14, 8
    pts = []
    for i in range(n + 1):
        t = -1 + 2 * i / n
        w = 0.42 * (1 - abs(t) ** 3 * 0.75)
        row = []
        for j in range(m + 1):
            s = -1 + 2 * j / m
            row.append(c + v3(s * w, 0.78 + 0.62 * abs(t) ** 2.2 * 0.55 + 0.22 * s * s * (1 - abs(t) ** 2), t * 1.05))
        pts.append(row)
    grid(P, 'cloth', pts, CANVAS)
    grid(P, 'cloth', [[p + UP * 0.004 for p in r] for r in pts], CANVAS, flip=True)
    box(P, 'cloth', c + v3(0, 0.98, 0.72), (0.2, 0.05, 0.13), IVORY, R=rot_x(-0.35), ch=0.045)
    for t in (-1, 1):
        end = c + v3(0, 1.95, t * 1.75)
        for j in range(5):
            s = -1 + j / 2
            line(P, c + v3(s * 0.1, 1.13, t * 1.05), end, 0.008, ROPE)
        ring(P, 'iron', end, 0.05, 0.01, IRON, 10, 4, M=rot_x(math.pi / 2))


def sack(P, c, yaw):
    lathe(P, 'cloth', [(0.0, 0.0), (0.2, 0.0), (0.25, 0.12), (0.23, 0.34), (0.12, 0.46), (0.05, 0.5), (0.1, 0.58), (0.0, 0.56)], 12, CANVAS, at=c, R=rot_y(yaw), crease=70)
    ring(P, 'rope', np.array(c) + UP * 0.5, 0.055, 0.014, ROPE, 10, 4)


def guns(P):
    """One gun, muzzle along +Z, on its truck carriage; `ship_barrel` is the barrel with its origin at the trunnions."""
    P.asset = 'ship_carriage'
    for sx in (-1, 1):
        for k, (z0, z1, h) in enumerate(((-0.62, -0.3, 0.2), (-0.3, 0.02, 0.32), (0.02, 0.42, 0.44))):
            box(P, 'wood', v3(sx * 0.2, 0.13 + h / 2, (z0 + z1) / 2), (0.045, h / 2, (z1 - z0) / 2 + 0.01), RED)
        for z in (-0.42, 0.24):
            R = rot_z(math.pi / 2)
            lathe(P, 'wood', [(0.0, -0.045), (0.12, -0.045), (0.125, -0.035), (0.125, 0.035), (0.12, 0.045), (0.0, 0.045)], 14, OAK, at=v3(sx * 0.31, 0.125, z), R=R)
            lathe(P, 'iron', [(0.0, -0.06), (0.03, -0.06), (0.03, 0.06), (0.0, 0.06)], 8, IRON, at=v3(sx * 0.31, 0.125, z), R=R)
        box(P, 'iron', v3(sx * 0.2, 0.585, 0.2), (0.05, 0.02, 0.1), IRON)
    for z in (-0.42, 0.24):
        box(P, 'wood', v3(0, 0.15, z), (0.3, 0.045, 0.06), TEAK)
    box(P, 'wood', v3(0, 0.3, -0.36), (0.14, 0.05, 0.14), OAK, R=rot_x(-0.15))
    P.asset = 'ship_barrel'
    R = rot_x(math.pi / 2)
    prof = [(0.0, -0.9), (0.03, -0.89), (0.05, -0.85), (0.028, -0.8), (0.06, -0.77), (0.13, -0.73), (0.16, -0.7), (0.17, -0.66), (0.15, -0.62), (0.15, -0.3), (0.165, -0.28), (0.165, -0.22), (0.142, -0.2), (0.132, 0.2), (0.146, 0.22), (0.146, 0.27), (0.125, 0.29), (0.108, 0.85),
            (0.12, 0.88), (0.12, 0.92), (0.105, 0.94), (0.13, 1.03), (0.135, 1.07), (0.12, 1.1), (0.062, 1.1), (0.058, 1.0), (0.0, 0.9)]
    lathe(P, 'gun', prof, 16, hexc('#3b3630'), R=R, crease=30)
    tube(P, 'gun', [v3(-0.24, 0, 0), v3(0.24, 0, 0)], 0.055, 10, hexc('#3b3630'))
    for z in (-0.25, 0.245):
        ring(P, 'brass', v3(0, 0, z), 0.158 if z < 0 else 0.144, 0.012, BRASS, 18, 5, M=R)


def wheel(P):
    """Double wheel on its barrel; the axle lies along Z, origin in the middle."""
    P.asset = 'ship_wheel'
    for z in (-0.42, 0.42):
        M = rot_x(math.pi / 2)
        ring(P, 'wood', v3(0, 0, z), 0.46, 0.036, TEAK, 28, 8, M=M)
        ring(P, 'brass', v3(0, 0, z), 0.46, 0.012, BRASS, 28, 4, M=M @ np.diag([1.08, 1, 1.08]))
        lathe(P, 'brass', [(0.0, -0.07), (0.09, -0.06), (0.1, 0.0), (0.09, 0.06), (0.0, 0.07)], 14, BRASS, at=v3(0, 0, z), R=M)
        for j in range(8):
            a = math.tau * j / 8
            d = v3(math.cos(a), math.sin(a), 0)
            c = v3(0, 0, z)
            tube(P, 'wood', [c + d * 0.06, c + d * 0.2, c + d * 0.3, c + d * 0.45, c + d * 0.5, c + d * 0.56, c + d * 0.63, c + d * 0.7], [0.02, 0.026, 0.017, 0.022, 0.016, 0.024, 0.026, 0.014], 7, TEAK)
    tube(P, 'wood', [v3(0, 0, -0.4), v3(0, 0, 0.4)], 0.085, 12, OAK)
    for i in range(7):
        ring(P, 'rope', v3(0, 0, -0.15 + 0.05 * i), 0.093, 0.022, ROPE, 12, 4, M=rot_x(math.pi / 2))
    P.asset = 'ship_bell'       # hangs from its origin
    lathe(P, 'brass', [(0.0, -0.02), (0.05, -0.02), (0.07, -0.05), (0.09, -0.14), (0.11, -0.22), (0.15, -0.29), (0.155, -0.31), (0.135, -0.31), (0.1, -0.22), (0.06, -0.08), (0, -0.07)], 18, BRASS, crease=40)
    ring(P, 'brass', v3(0, 0.01, 0), 0.035, 0.012, BRASS, 10, 5, M=rot_x(math.pi / 2))
    tube(P, 'iron', [v3(0, -0.08, 0), v3(0, -0.3, 0)], [0.008, 0.01], 5, IRON)
    ball(P, 'iron', v3(0, -0.31, 0), 0.032, IRON, 8, 6)
    line(P, v3(0, -0.33, 0), v3(0, -0.62, 0), 0.011, ROPE, segs=1, sides=5)
    ball(P, 'rope', v3(0, -0.64, 0), 0.026, ROPE, 8, 6)


# ------------------------------------------------------------------ masts and rigging
YARDS = {   # name: (mast, height, half length) of the yards that carry square sails
    'main1': ('main', 12.9, 7.4), 'main2': ('main', 19.6, 5.7), 'main3': ('main', 24.3, 4.0),
    'fore1': ('fore', 12.1, 6.7), 'fore2': ('fore', 17.5, 5.1), 'fore3': ('fore', 21.3, 3.6),
    'mizzen2': ('mizzen', 16.4, 4.2),
}
TOPS = {'fore': 13.6, 'main': TOP, 'mizzen': 13.0}


def masts(P):
    P.asset = 'ship_rig'
    for name, (z, top) in MASTS.items():
        P.asset = 'ship_rig'
        foot = {'fore': FORE, 'main': LOWER, 'mizzen': MAIN}[name]
        t = TOPS[name]
        r = {'fore': 0.3, 'main': 0.34, 'mizzen': 0.25}[name]
        tube(P, 'spar', [v3(0, foot, z), v3(0, (foot + t) / 2, z), v3(0, t + 1.4, z)], [r, r * 0.94, r * 0.72], 16, SPAR)
        tube(P, 'spar', [v3(0, t - 0.5, z + r * 1.5), v3(0, (t + top) / 2, z + r * 1.5), v3(0, top, z + r * 1.4)], [r * 0.62, r * 0.55, r * 0.26], 12, SPAR)
        box(P, 'iron', v3(0, t + 1.35, z + r * 0.7), (r * 1.0, 0.09, r * 1.75), IRON, ch=0.03)
        ball(P, 'gilt', v3(0, top + 0.06, z + r * 1.4), 0.12, GOLD, 12, 8, squash=(1, 0.6, 1))
        # iron hoops and rope wooldings
        for k in range(5):
            y = foot + (t - foot) * (0.18 + 0.16 * k)
            ring(P, 'iron' if k % 2 else 'rope', v3(0, y, z), r * 0.965, 0.022, IRON if k % 2 else ROPE, 18, 5)
        coat = foot if name != 'main' else MAIN
        lathe(P, 'wood', [(r * 1.55, 0), (r * 1.5, 0.1), (r * 1.1, 0.16), (r, 0.18)], 16, TEAK, at=v3(0, coat, z))
        levels = {'fore': [(FORE, 6.0)], 'main': [(LOWER, MAIN), (MAIN, 6.0)], 'mizzen': [(MAIN, QUARTER), (QUARTER, 8.2)]}[name]
        for a, b in levels:
            P.solid(-r * 0.8, r * 0.8, a, b, z - r * 0.8, z + r * 0.8)
        crow(P, name, z, t, r)
        shrouds(P, name, z, t, r)
    P.asset = 'ship_rig'
    # stays between the masts and down to the bowsprit
    m, f, k = MASTS['main'], MASTS['fore'], MASTS['mizzen']
    for a, b, rr in ((v3(0, 15.0, m[0] + 0.3), v3(0, 5.2, f[0] - 0.4), 0.035), (v3(0, 21.8, m[0] + 0.5), v3(0, 13.9, f[0]), 0.022), (v3(0, 26.6, m[0] + 0.5), v3(0, 19.4, f[0] + 0.4), 0.016),
                     (v3(0, 12.6, f[0] + 0.3), v3(0, 7.6, 21.8), 0.032), (v3(0, 18.6, f[0] + 0.45), v3(0, 9.0, 25.2), 0.022), (v3(0, 23.0, f[0] + 0.45), v3(0, 10.1, 28.2), 0.018),
                     (v3(0, 12.4, k[0] + 0.3), v3(0, 5.0, m[0] - 0.5), 0.028), (v3(0, 18.2, k[0] + 0.4), v3(0, 16.2, m[0] - 0.4), 0.018),
                     (v3(0, 8.0, 23.6), v3(0, 1.8, 18.35), 0.04), (v3(0, 10.0, 28.1), v3(0, 7.0, 23.8), 0.018)):
        line(P, a, b, rr, TAR, sides=5)
    for sx in (-1, 1):       # backstays
        for (mz, y, z1, yb) in ((m[0], 22.0, -4.4, 3.5), (m[0], 26.4, -5.1, 3.5), (f[0], 19.0, 7.6, 4.2), (f[0], 23.0, 7.0, 4.2), (k[0], 18.6, -14.0, 5.6)):
            line(P, v3(sx * 0.1, y, mz + 0.4), skin(s_of(z1), yb, sx) + v3(sx * 0.14, 0, 0), 0.017, TAR, sides=4)
        line(P, v3(0, 10.0, 28.0), skin(0.86, 4.6, sx), 0.018, TAR, sides=4)
        line(P, v3(0, 8.0, 23.7), skin(0.86, 4.2, sx), 0.022, TAR, sides=4)
    # spanker gaff and boom
    P.asset = 'ship_boom'      # origin at the mast, height 0; swings about it
    lathe_along(P, 'spar', v3(0, 8.55, -0.35), v3(0, 9.1, -10.6), [(0, 0.12), (0.4, 0.14), (1, 0.08)], SPAR, 10)
    lathe_along(P, 'spar', v3(0, 12.6, -0.3), v3(0, 15.6, -6.6), [(0, 0.1), (0.4, 0.11), (1, 0.06)], SPAR, 9)
    for a, b in ((v3(0, 15.55, -6.5), v3(0, 9.1, -10.4)),):
        line(P, a, b, 0.012, TAR)
    line(P, v3(0, 17.6, 0.1), v3(0, 14.8, -4.9), 0.016, TAR); line(P, v3(0, 17.6, 0.1), v3(0, 9.0, -10.2), 0.012, TAR)
    # yards: one asset per yard, origin at the mast on the yard's height
    for name, (mast, y, hl) in YARDS.items():
        P.asset = f'ship_yard_{name}'
        r = 0.13 if name.endswith('1') else 0.1 if name.endswith('2') else 0.075
        lathe_along(P, 'spar', v3(-hl, 0, 0), v3(hl, 0, 0), [(0, r * 0.45), (0.12, r * 0.65), (0.5, r * 1.15), (0.88, r * 0.65), (1, r * 0.45)], SPAR, 9)
        for sx in (-1, 1):
            ball(P, 'gilt', v3(sx * hl, 0, 0), r * 0.75, GOLD, 8, 6)
            n = 8          # foot ropes
            pts = [v3(sx * (0.3 + (hl * 0.9 - 0.3) * i / n), -0.12 - 0.62 * math.sin(math.pi * i / n) ** 0.6, -0.12) for i in range(n + 1)]
            tube(P, 'rope', pts, 0.012, 3, TAR, cap=False)
            for i in (2, 4, 6):
                line(P, v3(pts[i][0], 0, -0.04), pts[i], 0.008, TAR)
            line(P, v3(sx * hl * 0.96, r * 0.4, 0), v3(sx * 0.12, 2.0 if name.endswith('1') else 1.5, -0.1), 0.013, TAR)
        ring(P, 'iron', v3(0, 0, -0.06), r * 1.6, 0.03, IRON, 14, 5, M=rot_z(math.pi / 2))


def crow(P, name, z, y, r):
    """The top: a railed platform round the mast. The main one can be stood on."""
    R0 = {'main': 1.45, 'fore': 1.15, 'mizzen': 0.95}[name]
    n = 20
    lathe(P, 'wood', [(r * 1.1, y - 0.55), (R0 * 0.62, y - 0.22), (R0, y - 0.1), (R0 + 0.04, y - 0.08), (R0 + 0.04, y - 0.01), (R0, y)], n, TEAK, at=v3(0, 0, z))
    pts = [[v3(math.cos(math.tau * i / n) * R0 * k / 3, y, z + math.sin(math.tau * i / n) * R0 * k / 3) for k in range(4)] for i in range(n + 1)]
    grid(P, 'deck', pts, PALE, nrm=lambda i, j: UP, uv=lambda i, j: (pts[i][j][2], pts[i][j][0]))
    h = 0.95 if name == 'main' else 0.6
    gap = lambda a: name == 'main' and (abs(math.sin(a) + 0.55) < 0.22 and abs(math.cos(a)) > 0.6)
    for i in range(n):
        a = math.tau * i / n
        if not gap(a):
            baluster(P, v3(math.cos(a) * R0 * 0.95, y, z + math.sin(a) * R0 * 0.95), h - 0.03)
    ring(P, 'wood', v3(0, y + h, z), R0 * 0.95, 0.045, TEAK, 28, 7)
    if name == 'main':
        ring(P, 'gilt', v3(0, y - 0.05, z), R0 + 0.03, 0.03, GOLD, 28, 5)
        P.solid(-1.3, 1.3, y - 0.3, y, z - 1.3, z + 1.3)
        for x0, x1, z0, z1 in ((-1.4, 1.4, 1.2, 1.45), (-1.4, 1.4, -1.45, -1.2), (1.2, 1.45, -0.45, 1.3), (-1.45, -1.2, -0.45, 1.3)):
            P.solid(x0, x1, y, y + h, z + z0, z + z1)
        P.solid(-0.3, 0.3, y, y + 3, z - 0.3, z + 0.75)
        lantern(P, v3(0.0, y + 1.75, z - 0.5), 0.12)


def shrouds(P, name, z, t, r):
    y0 = {'fore': 4.28, 'main': 3.5, 'mizzen': 5.58}[name]
    n = 5 if name != 'mizzen' else 4
    span = 1.9 if name != 'mizzen' else 1.4
    R0 = {'main': 1.45, 'fore': 1.15, 'mizzen': 0.95}[name]
    for side in (1, -1):
        feet, heads = [], []
        P.asset = 'ship_rig'
        for i in range(n):
            zi = z - 0.05 - span * i / (n - 1)
            f = skin(s_of(zi), y0, side) + v3(side * 0.22, 0.04, 0)
            h = v3(side * 0.42, t - 0.35, z - 0.1 - 0.12 * i)
            feet.append(f); heads.append(h)
            line(P, f + UP * 0.5, h, 0.022, TAR, sides=4)
            for k in (0.1, 0.5):          # deadeyes and their lanyards
                lathe(P, 'wood', [(0.0, -0.035), (0.07, -0.03), (0.08, 0.0), (0.07, 0.03), (0.0, 0.035)], 9, DARKW, at=f + UP * k, R=rot_z(math.pi / 2))
            for d in (-0.035, 0, 0.035):
                line(P, f + v3(0, 0.12, d), f + v3(0, 0.48, d), 0.009, ROPE)
        P.asset = 'ship_fine'
        m = int((t - y0 - 1.0) / 0.4)
        for k in range(1, m):
            u = k / m
            row = [(f + UP * 0.5) * (1 - u) + h * u for f, h in zip(feet, heads)]
            last = n if u < 0.72 else n
            tube(P, 'rope', [row[0], row[last // 2], row[last - 1]], 0.012, 3, TAR, cap=False)
        # futtock shrouds under the top, topmast shrouds above
        P.asset = 'ship_rig'
        for i in range(3):
            line(P, v3(side * R0 * 0.93, t, z + 0.35 - 0.3 * i), v3(side * 0.1, {'main': 23.0, 'fore': 18.6, 'mizzen': 17.6}[name], z + r * 1.4), 0.015, TAR)
            line(P, v3(side * R0 * 0.9, t - 0.1, z + 0.35 - 0.3 * i), v3(side * r, t - 1.5, z), 0.016, TAR)
        P.asset = 'ship_fine'
        for k in range(1, 12):
            u = k / 13
            a = v3(side * R0 * 0.93, t, z + 0.35) * (1 - u) + v3(side * 0.1, {'main': 23.0, 'fore': 18.6, 'mizzen': 17.6}[name], z + r * 1.4) * u
            b = v3(side * R0 * 0.93, t, z - 0.25) * (1 - u) + v3(side * 0.1, {'main': 23.0, 'fore': 18.6, 'mizzen': 17.6}[name], z + r * 1.4) * u
            line(P, a, b, 0.01, TAR)
        if name == 'main':
            P.shroud = P.__dict__.get('shroud', {})
            mid = n // 2
            P.shroud[side] = [list(map(float, feet[mid] + UP * 0.3)), list(map(float, heads[mid]))]


def build(P):
    hull(P)
    topsides(P)
    cabin(P)
    lower(P)
    guns(P)
    wheel(P)
    masts(P)
    # outside lanterns also throw a little baked light
    for sx in (-1, 1):
        LAMPS.append((sx * 0.82, 5.05, CABIN_Z + 0.35, 0.7)); LAMPS.append((sx * 0.72, 4.42, FORE_Z - 0.3, 0.6))
    for x, h in ((-1.9, 7.0), (0, 8.2), (1.9, 7.0)):
        LAMPS.append((x, h, -19.3, 0.6))
    LAMPS.append((0, TOP + 1.75, 0.5, 0.6))
