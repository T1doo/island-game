"""The merchant's boat (货郎船): a flat-bottomed coaster with a mat roof and a battened sail, laden with things to trade,
the stall its owner sets up on the sand, and the bell post that calls it. Bow at +Z, waterline at y = 0.
"""
import math
import os
import random

import numpy as np
from bkit import (UP, ball, beam, box, face, grid, hexc, lathe, line, mix, norm, quadpanel, ring, rot_x, rot_y, rot_z, shade, sweep, tube, v3)
from ship import BRASS, CANVAS, DARKW, GOLD, IRON, IVORY, OAK, PALE, RED, ROPE, SPAR, TAR, TEAK, coil, crate, lantern

R = random.Random(11)
JADE, SAIL, SAIL2, MAT, BAMBOO = hexc('#2f6f62'), hexc('#a4452f'), hexc('#8f3a2a'), hexc('#c3a465'), hexc('#c9a95e')
HULL, HULL2, INDIGO, CINNABAR = hexc('#7a4c2a'), hexc('#5f3a20'), hexc('#27406f'), hexc('#b8382a')
PORCELAIN, COBALT, CELADON = hexc('#eef1ee'), hexc('#2b4f94'), hexc('#8fb9a4')
FLOOR, FORE, AFT = 0.14, 0.72, 0.62          # inner floor, foredeck, stern deck
LAMPS = []


def smooth(a, b, t):
    t = min(1, max(0, (t - a) / (b - a)))
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ hull: t 0 stern .. 1 bow, v 0 chine .. 1 gunwale
def breadth(t):
    return 1.34 - 0.42 * smooth(0.42, 0.0, t) - 0.62 * smooth(0.55, 1.0, t) ** 1.25


def low(t):
    return -0.34 + 0.42 * smooth(0.22, 0.0, t) + 0.72 * smooth(0.66, 1.0, t) ** 1.5


def high(t):
    return 0.66 + 0.78 * smooth(0.34, 0.0, t) ** 1.3 + 0.66 * smooth(0.6, 1.0, t) ** 1.2


def hp(t, v, side, inset=0.0):
    b = breadth(t)
    x = b * (0.76 + 0.24 * v ** 0.62) - inset
    z = -3.5 + 7.1 * t + 0.42 * v * smooth(0.8, 1.0, t) - 0.3 * v * smooth(0.14, 0.0, t)
    return v3(side * x, low(t) + (high(t) - low(t)) * v, z)


def at_height(z, y, inset=0.07):
    """Half breadth inside the hull at a place."""
    t = min(1, max(0, (z + 3.5) / 7.1))
    v = min(1, max(0, (y - low(t)) / (high(t) - low(t))))
    return hp(t, v, 1, inset)[0]


def hull(P):
    P.asset = 'junk'
    T = [i / 30 for i in range(31)]
    V = [0, 0.12, 0.28, 0.46, 0.64, 0.82, 1.0]

    def nrm(side, sign):
        def f(i, j):
            t, v = T[i], V[j]
            a = hp(min(1, t + 0.02), v, side) - hp(max(0, t - 0.02), v, side)
            b = hp(t, min(1, v + 0.05), side) - hp(t, max(0, v - 0.05), side)
            return norm(np.cross(b, a)) * side * sign
        return f

    def band(i, j):                              # tarred below, oiled wood, a jade strake under the rail
        return shade(TAR, 1.25) if V[j] < 0.2 else HULL if V[j] < 0.7 else JADE
    for side in (1, -1):
        grid(P, 'hull', [[hp(t, v, side) for v in V] for t in T], band, nrm=nrm(side, 1), uv=lambda i, j: (T[i] * 7.2, V[j] * 1.1))
        grid(P, 'wood', [[hp(t, v, side, 0.05) for v in V] for t in T], OAK, nrm=nrm(side, -1), uv=lambda i, j: (T[i] * 7.2, V[j] * 0.9))
        # rail, two rubbing strakes, and the rope fender along the lower one
        rail = [hp(t, 1, side) + v3(-side * 0.025, 0, 0) for t in T]
        sweep(P, 'wood', rail, [(-0.075, -0.03), (-0.075, 0.022), (-0.05, 0.045), (0.05, 0.045), (0.075, 0.022), (0.075, -0.03)], DARKW)
        for v, c in ((0.7, CINNABAR), (0.44, HULL2)):
            sweep(P, 'paint' if v > 0.5 else 'wood', [hp(t, v, side) + v3(side * 0.012, 0, 0) for t in T], [(-0.03, -0.028), (-0.02, 0.03), (0.02, 0.03), (0.03, -0.028)], c)
        # frames inside
        for t in (0.2, 0.3, 0.4, 0.5, 0.6, 0.7):
            pts = [hp(t, v, side, 0.115) for v in (0.16, 0.3, 0.45, 0.6, 0.8, 0.97)]
            for a, b in zip(pts, pts[1:]):
                beam(P, 'wood', a, b, 0.03, 0.045, TEAK)
        # the painted eye, so that she finds her way
        n = nrm(side, 1)(27, 4); e = hp(0.89, 0.62, side) + n * 0.03
        M = np.stack([norm(np.cross(UP, n)), norm(np.cross(n, norm(np.cross(UP, n)))), n], axis=1)
        for r, off, c, kind in ((0.155, -0.004, IVORY, 'paint'), (0.1, 0.016, hexc('#15181c'), 'paint'), (0.036, 0.03, IVORY, 'china')):
            Rm = M @ rot_x(math.pi / 2)
            sh = M @ v3(0.03 if r < 0.05 else 0, 0.035 if r < 0.05 else 0, 0)
            lathe(P, kind, [(r, 0.0), (r * 0.96, 0.012), (r * 0.6, 0.02), (0.0, 0.022)], 24, c, at=e + n * off + sh, R=Rm)
        lathe(P, 'paint', [(0.175, -0.05), (0.175, -0.002), (0.0, -0.002)], 26, HULL2, at=e, R=M @ rot_x(math.pi / 2))
        ring(P, 'gilt', e + n * 0.004, 0.17, 0.016, GOLD, 26, 6, M=M @ rot_x(math.pi / 2))
    # flat bottom
    grid(P, 'hull', [[hp(t, 0, 1) * v3(k, 1, 1) for k in (-1, -0.5, 0, 0.5, 1)] for t in T], shade(TAR, 1.1), nrm=lambda i, j: v3(0, -1, 0), uv=lambda i, j: (T[i] * 7.2, j * 0.4))
    # bow board, square across, red with a gilt frame and a coin on it; stern board
    for t, sg in ((1.0, 1), (0.0, -1)):
        rows = [[hp(t, v, 1) * v3(k, 1, 1) for k in (-1, -0.5, 0, 0.5, 1)] for v in V]
        n = norm(np.cross(rows[0][4] - rows[0][0], rows[-1][0] - rows[0][0])); n = n if n[2] * sg > 0 else -n
        grid(P, 'paint', rows, CINNABAR if sg > 0 else JADE, nrm=lambda i, j: n)
        grid(P, 'wood', [[p - v3(0, 0, 0.05 * sg) for p in r] for r in rows], OAK, nrm=lambda i, j: -n)
        tl, tr = rows[-1][0], rows[-1][4]
        beam(P, 'wood', tl * v3(1.12, 1, 1), tr * v3(1.12, 1, 1), 0.07, 0.055, DARKW)
        for f in (0.12, 0.86):
            a, b = hp(t, f, 1) * v3(0.94, 1, 1) + n * 0.01, hp(t, f, -1) * v3(0.94, 1, 1) + n * 0.01
            beam(P, 'gilt', a, b, 0.012, 0.016, GOLD)
        c = hp(t, 0.5, 0) * v3(0, 1, 1) + n * 0.012
        fr = rot_x(math.pi / 2 if sg > 0 else -math.pi / 2) if abs(n[1]) < 0.01 else np.stack([v3(1, 0, 0), n, np.cross(v3(1, 0, 0), n)], axis=1)
        ring(P, 'gilt', c, 0.17, 0.028, GOLD, 26, 6, M=fr)
        q = [c + fr @ v3(x, 0.02, z) for x, z in ((-0.055, -0.055), (0.055, -0.055), (0.055, 0.055), (-0.055, 0.055))]
        for a, b in zip(q, q[1:] + q[:1]):
            beam(P, 'gilt', a, b, 0.012, 0.012, GOLD, up=n)
    # decks of planks: inside, fore and aft
    def boards(z0, z1, y, w=0.17):
        k = int(round((z1 - z0) / w))
        for i in range(k):
            z = z0 + (i + 0.5) * (z1 - z0) / k
            h = min(at_height(z - w / 2, y), at_height(z + w / 2, y))
            box(P, 'deck', v3(0, y - 0.02, z), (h, 0.02, (z1 - z0) / k / 2 - 0.006), [PALE, hexc('#c39a66'), hexc('#b98f60')][R.randrange(3)], ch=0.006, vary=0.16)
    boards(-2.35, 1.95, FLOOR); boards(1.95, 3.55, FORE); boards(-3.45, -2.35, AFT)
    for z, y in ((1.95, FORE), (-2.35, AFT)):
        h = at_height(z, y)
        for i in range(8):
            x = -h + (i + 0.5) * 2 * h / 8
            box(P, 'wood', v3(x, (FLOOR + y) / 2 - 0.02, z), (h / 8 - 0.004, (y - FLOOR) / 2, 0.018), OAK, ch=0.005, vary=0.14)
        beam(P, 'wood', v3(-h, y - 0.01, z), v3(h, y - 0.01, z), 0.035, 0.035, TEAK)
    # one step between the levels
    box(P, 'wood', v3(0.42, 0.42, 1.78), (0.24, 0.02, 0.13), TEAK); box(P, 'wood', v3(0.42, 0.28, 1.82), (0.2, 0.13, 0.02), OAK)
    # windlass on the foredeck, with the anchor's rope and a wooden stone anchor
    for s in (-1, 1):
        box(P, 'wood', v3(s * 0.42, FORE + 0.17, 3.2), (0.04, 0.19, 0.06), DARKW)
    tube(P, 'wood', [v3(-0.5, FORE + 0.24, 3.2), v3(0.5, FORE + 0.24, 3.2)], 0.055, 12, OAK)
    for i in range(8):
        ring(P, 'rope', v3(-0.17 + 0.047 * i, FORE + 0.24, 3.2), 0.068, 0.023, ROPE, 12, 5, M=rot_z(math.pi / 2))
    for a in (0.3, 1.87):
        d = v3(0, math.cos(a), math.sin(a)) * 0.24
        for x in (-0.45, 0.45):
            tube(P, 'wood', [v3(x, FORE + 0.24, 3.2) - d, v3(x, FORE + 0.24, 3.2) + d], 0.016, 6, TEAK)


# ------------------------------------------------------------------ the mat roof: three overlapping barrels of woven bamboo
CZ0, CZ1 = -2.55, 0.75
def arch(a, r=1.0, z=0.0):
    """A point on the roof's section; a 0 (port wall) .. pi (starboard)."""
    wide = min(1.2, at_height(z, 0.72, 0.035)) if z else 1.2          # narrower where the hull is
    return v3(math.cos(a) * wide, 0.72 + math.sin(a) ** 0.86 * 1.33, z) + v3(math.cos(a), math.sin(a), 0) * (r - 1.0)


def roof(P):
    N = 22
    A = [math.pi * i / N for i in range(N + 1)]
    segs = [(CZ0, -1.35, 1.0), (-1.55, -0.2, 1.045), (-0.42, CZ1, 1.0)]
    for z0, z1, r in segs:
        zs = [z0 + (z1 - z0) * i / 9 for i in range(10)]
        nrm = lambda s: (lambda i, j: norm(v3(math.cos(A[i]) * 0.9, math.sin(A[i]) + 0.02, 0)) * s)
        weave = lambda i, j: shade(mix(MAT, hexc('#a98848'), 0.5 * ((i + j) % 2)), 0.92 + 0.14 * R.random())
        grid(P, 'cloth', [[arch(a, r, z) for z in zs] for a in A], weave, nrm=nrm(1), uv=lambda i, j: (i * 0.17, j * 0.15))
        grid(P, 'cloth', [[arch(a, r - 0.03, z) for z in zs] for a in A], shade(MAT, 0.72), nrm=nrm(-1), uv=lambda i, j: (i * 0.17, j * 0.15))
        # bound edges and split-bamboo lattice over the mats
        for z in (z0, z1):
            tube(P, 'spar', [arch(a, r - 0.012, z) for a in A], 0.03, 7, BAMBOO)
        for z in zs[2:-1:3]:
            tube(P, 'spar', [arch(a, r + 0.012, z) for a in A], 0.012, 5, shade(BAMBOO, 0.9), cap=False)
        for i in range(2, N, 3):
            tube(P, 'spar', [arch(A[i], r + 0.016, z0 + 0.02), arch(A[i], r + 0.016, z1 - 0.02)], 0.012, 5, shade(BAMBOO, 0.95), cap=False)
        for i in range(2, N, 3):
            for z in zs[2:-1:3]:
                ring(P, 'rope', arch(A[i], r + 0.02, z), 0.02, 0.006, ROPE, 6, 3, M=rot_z(A[i] - math.pi / 2))
    # posts that carry it
    for z in (CZ0 + 0.03, -1.45, -0.32, CZ1 - 0.03):
        for s in (1, -1):
            x = at_height(z, 0.3, 0.09)
            tube(P, 'spar', [v3(s * x, 0.3, z), arch(0.02 if s > 0 else math.pi - 0.02, 0.97, z)], 0.032, 8, BAMBOO)
    # a scalloped indigo valance over the front opening
    n = 11
    for k in range(n):
        a0, a1 = math.pi * (0.1 + 0.8 * k / n), math.pi * (0.1 + 0.8 * (k + 1) / n)
        p, q = arch(a0, 0.97, CZ1 + 0.02), arch(a1, 0.97, CZ1 + 0.02)
        c = INDIGO if k % 2 else IVORY
        rows = [[p * (1 - u) + q * u - UP * (0.2 * v * (0.55 + 0.45 * math.sin(math.pi * u))) + v3(0, 0, 0.012 * math.sin(math.pi * u) * v) for v in (0, 0.5, 1)] for u in (0, 0.25, 0.5, 0.75, 1)]
        grid(P, 'cloth', rows, c, nrm=lambda i, j: v3(0, 0, 1))


# ------------------------------------------------------------------ small wares
def vase(P, c, h, kind='blue', R=None, seg=16):
    prof = [(0.0, 0.0), (0.2, 0.0), (0.21, 0.03), (0.26, 0.16), (0.37, 0.42), (0.39, 0.56), (0.33, 0.72), (0.17, 0.83), (0.14, 0.9), (0.2, 0.985), (0.2, 1.0), (0.165, 1.0), (0.12, 0.9), (0.1, 0.8)]
    base, deco = {'blue': (PORCELAIN, COBALT), 'jade': (CELADON, shade(CELADON, 0.8)), 'red': (CINNABAR, GOLD), 'brown': (hexc('#6a3d22'), hexc('#3c2415'))}[kind]
    cols = [base, base, deco, base, mix(base, deco, 0.75), mix(base, deco, 0.15), mix(base, deco, 0.75), base, deco, base, deco, base, base, shade(base, 0.6)]
    lathe(P, 'china', [(r * h * 0.92, y * h) for r, y in prof], seg, base, at=c, R=R, cols=cols, crease=50)


def basket(P, c, r, h, col=MAT, fill=None):
    c = np.array(c, float)
    lathe(P, 'cloth', [(0.0, 0.01), (r * 0.78, 0.0), (r * 0.92, h * 0.4), (r, h), (r * 0.94, h), (r * 0.86, h * 0.4), (r * 0.7, 0.03), (0.0, 0.03)], 16, col, at=c, cols=[shade(col, f) for f in (0.7, 0.75, 1.0, 1.1, 0.9, 0.6, 0.5, 0.5)])
    for y in (0.0, 0.33, 0.66, 1.0):
        ring(P, 'rope', c + UP * (h * y), r * (0.79 + 0.2 * y) + 0.004, 0.014, shade(col, 0.85), 18, 5)
    for i in range(12):
        a = math.tau * i / 12
        d = v3(math.cos(a), 0, math.sin(a))
        tube(P, 'rope', [c + d * (r * 0.79), c + d * (r * 0.94) + UP * h * 0.45, c + d * (r * 1.0) + UP * h], 0.009, 4, shade(col, 0.8), cap=False)
    if fill:
        fill(c + UP * h * 0.86, r * 0.8)


def fruits(col, col2, size=0.055):
    def f(c, r):
        for i in range(14):
            a, d = i * 2.4, r * math.sqrt(i / 14) * 0.86
            ball(P_[0], 'china', c + v3(math.cos(a) * d, 0.035 * (1 - d / r) + 0.012 * R.random(), math.sin(a) * d), size * (0.85 + 0.3 * R.random()), mix(col, col2, R.random()), 9, 6)
    return f


P_ = [None]


def bolt(P, c, r, l, col, yaw=0.0, deco=None):
    """A roll of cloth on its stick."""
    M = rot_y(yaw) @ rot_z(math.pi / 2)
    c = np.array(c, float)
    lathe(P, 'cloth', [(0.0, -l / 2), (r * 0.3, -l / 2), (r * 0.5, -l / 2 - 0.004), (r, -l / 2), (r, -l * 0.3), (r, l * 0.3), (r, l / 2), (r * 0.5, l / 2 + 0.004), (0.0, l / 2)], 14, col, at=c, R=M, cols=[shade(col, 0.6), shade(col, 0.7), col, col, deco or col, deco or col, col, shade(col, 0.8), shade(col, 0.6)], crease=60)


def paper_lantern(P, c, r, col=CINNABAR, lit=True):
    c = np.array(c, float)
    prof = [(0.32, -0.82), (0.72, -0.66), (0.95, -0.34), (1.0, 0.0), (0.95, 0.34), (0.72, 0.66), (0.32, 0.82)]
    lathe(P, 'glow', [(a * r, b * r) for a, b in prof], 18, shade(mix(col, hexc('#ff8a4a'), 0.35), 1.0), at=c, cols=[shade(mix(col, hexc('#ffb066'), k), 1.0) for k in (0.2, 0.35, 0.5, 0.55, 0.5, 0.35, 0.2)])
    for s in (-1, 1):
        lathe(P, 'gilt', [(0.0, -0.06 * r), (0.36 * r, -0.06 * r), (0.38 * r, 0.05 * r), (0.0, 0.05 * r)], 12, GOLD, at=c + UP * s * 0.85 * r)
    for i in range(9):
        a = math.tau * i / 9
        tube(P, 'brass', [c + v3(math.cos(a) * p * r * 1.012, q * r, math.sin(a) * p * r * 1.012) for p, q in prof], 0.0045, 3, GOLD, cap=False)
    for i in range(5):
        a = math.tau * i / 5
        d = v3(math.cos(a), 0, math.sin(a)) * 0.05 * r
        line(P, c - UP * 0.9 * r + d, c - UP * 1.75 * r + d * 1.8, 0.008 * r / 0.14, CINNABAR, kind='rope')
    line(P, c + UP * 0.9 * r, c + UP * 1.35 * r, 0.006, IRON, kind='iron')
    if lit:
        LAMPS.append((float(c[0]), float(c[1]), float(c[2]), 1.0))


def douli(P, c, r=0.3, R=None, col=MAT):
    lathe(P, 'cloth', [(r, 0.0), (r * 0.62, r * 0.2), (r * 0.2, r * 0.46), (0.0, r * 0.62)], 26, col, at=c, R=R, cols=[shade(col, 0.8), col, shade(col, 1.08), shade(col, 0.7)], crease=70)
    ring(P, 'rope', np.array(c, float), r, 0.01, shade(col, 0.7), 20, 4, M=R)


def gourd(P, c, s=1.0):
    lathe(P, 'china', [(0.0, 0.0), (0.05, 0.005), (0.075, 0.05), (0.062, 0.1), (0.03, 0.125), (0.042, 0.16), (0.032, 0.195), (0.01, 0.215), (0.008, 0.24), (0.0, 0.242)], 12, hexc('#c58a3a'), at=np.array(c, float) - UP * 0.24 * s, R=np.eye(3) * s, crease=80)


def chest(P, c, h, yaw=0.0, col=CINNABAR):
    c = np.array(c, float); M = rot_y(yaw); hx, hy, hz = h
    box(P, 'paint', c + UP * hy, (hx, hy, hz), col, R=M, ch=0.012)
    box(P, 'paint', c + UP * (2 * hy + 0.02), (hx + 0.012, 0.022, hz + 0.012), shade(col, 0.85), R=M, ch=0.012)
    for sx in (-1, 1):
        for sz in (-1, 1):
            box(P, 'brass', c + M @ v3(sx * (hx - 0.03), 0.05, sz * (hz - 0.0)), (0.034, 0.05, 0.006), BRASS, R=M, ch=0.003)
            box(P, 'brass', c + M @ v3(sx * (hx - 0.03), 2 * hy - 0.04, sz * (hz - 0.0)), (0.034, 0.04, 0.006), BRASS, R=M, ch=0.003)
    for sz in (-1, 1):
        lathe(P, 'brass', [(0.0, 0.0), (0.05, 0.0), (0.05, 0.008), (0.0, 0.012)], 16, BRASS, at=c + M @ v3(0, hy * 1.45, sz * (hz + 0.001)), R=M @ rot_x(sz * math.pi / 2))
        box(P, 'brass', c + M @ v3(0, hy * 1.45, sz * (hz + 0.014)), (0.01, 0.022, 0.006), shade(BRASS, 0.8), R=M, ch=0.003)


def cargo(P):
    P_[0] = P
    # shelves along both sides under the mats, full of wares
    for s in (1, -1):
        x = 0.77
        for y in (0.52, 0.96):
            box(P, 'wood', v3(s * x, y, -1.28), (0.17, 0.014, 0.83), TEAK)
            beam(P, 'wood', v3(s * (x - 0.17), y + 0.04, -2.1), v3(s * (x - 0.17), y + 0.04, -0.46), 0.008, 0.012, PALE)
        for z in (-2.08, -1.28, -0.48):
            for dx in (-0.16, 0.16):
                box(P, 'wood', v3(s * (x + dx), 0.6, z), (0.018, 0.46, 0.018), DARKW)
    kinds = ['blue', 'jade', 'brown', 'blue', 'red', 'jade', 'blue']
    for i, k in enumerate(kinds):
        vase(P, v3(0.77, 0.975, -1.98 + 0.235 * i), 0.2 + 0.06 * ((i * 5) % 3), k, seg=14)
    for i in range(5):
        vase(P, v3(0.77, 0.535, -1.98 + 0.2 * i), 0.24, ['brown', 'jade'][i % 2], seg=12)
    chest(P, v3(0.77, 0.534, -0.72), (0.14, 0.1, 0.2), 0.0, INDIGO)
    cols = [INDIGO, CINNABAR, hexc('#d9a441'), JADE, hexc('#c9dfe0'), hexc('#7d3a5c'), INDIGO, hexc('#e6cfa4')]
    for i in range(8):
        bolt(P, v3(-0.77, 0.6, -1.99 + 0.135 * i), 0.062, 0.3, cols[i], 0.0, shade(cols[i], 1.35))
        if i < 7:
            bolt(P, v3(-0.77, 0.71, -1.92 + 0.135 * i), 0.06, 0.29, cols[(i + 3) % 8], 0.0, IVORY)
    for i in range(5):
        chest(P, v3(-0.77, 0.974, -1.94 + 0.33 * i), (0.12, 0.055 + 0.02 * (i % 2), 0.12), 0.1 * (i % 3 - 1), [CINNABAR, JADE, hexc('#33291f'), hexc('#d9a441'), INDIGO][i])
    # on the floor: chests, a rolled carpet, jars, a rug down the middle
    grid(P, 'cloth', [[v3(-0.42 + 0.84 * i / 4, FLOOR + 0.012, -2.2 + 3.5 * j / 14) for j in range(15)] for i in range(5)],
         lambda i, j: GOLD if i in (0, 4) else (CINNABAR if (j // 2) % 2 else shade(CINNABAR, 0.7)), nrm=lambda i, j: UP)
    chest(P, v3(0.72, FLOOR, 1.15), (0.26, 0.2, 0.36), 0.12)
    chest(P, v3(0.71, FLOOR + 0.445, 1.13), (0.2, 0.12, 0.26), -0.1, hexc('#33291f'))
    vase(P, v3(0.16, FLOOR, 1.66), 0.5, 'blue'); vase(P, v3(-0.76, FLOOR, 1.62), 0.62, 'brown')
    for i, c in enumerate((JADE, CINNABAR, INDIGO)):
        bolt(P, v3(-0.76 + 0.02 * i, FLOOR + 0.1 + (0.17 if i == 2 else 0), 1.0 + (0.1 if i == 2 else 0.2 * i)), 0.1, 0.62, c, math.pi / 2 + 0.05 * i, GOLD)
    # foredeck: baskets of fruit, crates
    basket(P, v3(0.55, FORE, 2.3), 0.24, 0.25, fill=fruits(hexc('#e0762c'), hexc('#d9a02f')))
    basket(P, v3(-0.58, FORE, 2.25), 0.22, 0.22, shade(MAT, 0.85), fill=fruits(hexc('#a62f2a'), hexc('#c94a34'), 0.05))
    crate(P, v3(-0.42, FORE, 2.72), (0.22, 0.15, 0.17), 0.15, solid=False)
    douli(P, v3(-0.42, FORE + 0.305, 2.72), 0.27, rot_x(0.05))
    coil(P, v3(0.42, FORE, 2.8), 0.18, 3)
    # stern: water jar, stool, and the pole with paper lanterns that leans out over the water
    vase(P, v3(-0.45, AFT, -2.75), 0.52, 'brown')
    lathe(P, 'wood', [(0.0, 0.36), (0.17, 0.36), (0.18, 0.33), (0.13, 0.3), (0.12, 0.04), (0.17, 0.0), (0.0, 0.0)], 14, TEAK, at=v3(0.45, AFT, -2.75))
    # hanging along the front of the roof: gourds, hats, a cage of straw, lanterns at the corners
    for s in (1, -1):
        a = math.radians(38)
        p = arch(a if s > 0 else math.pi - a, 1.0, CZ1 + 0.03)
        tube(P, 'spar', [p - v3(0, 0, 0.3), p + v3(s * 0.05, 0.06, 0.34)], 0.018, 6, BAMBOO)
        paper_lantern(P, p + v3(s * 0.05, -0.16, 0.32), 0.15)
        a = math.radians(40)
        p = arch(a if s > 0 else math.pi - a, 1.0, CZ0 - 0.03)
        tube(P, 'spar', [p + v3(0, 0, 0.3), p + v3(s * 0.05, 0.04, -0.3)], 0.018, 6, BAMBOO)
        paper_lantern(P, p + v3(s * 0.05, -0.15, -0.28), 0.13, hexc('#d9a441'))
    for i in range(6):
        x = -0.5 + 0.2 * i
        y = arch(math.acos(x / 1.2), 0.97, 0)[1]
        line(P, v3(x, y, CZ1 - 0.16), v3(x, y - 0.12 - 0.05 * (i % 2), CZ1 - 0.16), 0.005, ROPE)
        gourd(P, v3(x, y - 0.12 - 0.05 * (i % 2), CZ1 - 0.16), 0.9)
    lantern(P, v3(0, 1.68, -1.3), 0.12, 0.33)
    LAMPS.append((0.0, 1.66, -1.3, 1.0))
    # hats and baskets on the outside of the mats
    for z, s in ((-0.95, 1), (-2.0, 1), (-1.2, -1), (-1.9, -1)):
        a = 0.5 if s > 0 else math.pi - 0.5
        n = norm(v3(math.cos(a) * 0.9, math.sin(a), 0))
        M = np.stack([norm(np.cross(n, v3(0, 0, 1))), n, v3(0, 0, 1)], axis=1)
        douli(P, arch(a, 1.07, z), 0.24, M, [MAT, hexc('#b9824a')][int(z * 10) % 2])


# ------------------------------------------------------------------ mast and rudder; the sail is an asset of its own
MAST = v3(0, 0, 1.28)
def rig(P):
    P.asset = 'junk'
    tube(P, 'spar', [MAST + UP * 0.1, MAST + UP * 2.2, MAST + v3(0, 6.0, -0.12)], [0.085, 0.078, 0.05], 12, SPAR)
    box(P, 'wood', MAST + UP * 0.72, (1.2, 0.05, 0.09), DARKW); ring(P, 'brass', MAST + UP * 0.79, 0.1, 0.02, BRASS, 16, 6)
    for i in range(6):
        ring(P, 'rope', MAST + UP * (0.95 + 0.045 * i), 0.09, 0.022, ROPE, 12, 5)
    ball(P, 'gilt', MAST + v3(0, 6.06, -0.12), 0.075, GOLD, 12, 8)
    for s in (1, -1):
        line(P, v3(s * (at_height(1.0, 0.7) + 0.05), 0.76, 0.98), MAST + v3(0, 5.7, -0.11), 0.011, ROPE, sides=5)
    line(P, v3(0, 1.36, 3.86), MAST + v3(0, 5.75, -0.11), 0.012, ROPE, sides=5)
    # little pennants down the forestay
    a, b = v3(0, 1.36, 3.86), MAST + v3(0, 5.75, -0.11)
    for i in range(9):
        p, q = a + (b - a) * (0.14 + 0.085 * i), a + (b - a) * (0.14 + 0.085 * i + 0.052)
        c = [CINNABAR, hexc('#d9a441'), JADE, IVORY, INDIGO][i % 5]
        m = P.mb('cloth'); n = v3(1, 0, 0)
        face(m, [m.add(p, n, c, (0, 0)), m.add(q, n, c, (0.2, 0)), m.add((p + q) / 2 - UP * 0.24 + v3(0.03, 0, 0), n, c, (0.1, 0.2))])
    # steering oar over the stern
    tube(P, 'spar', [v3(0.12, 1.72, -2.5), v3(0.2, 1.38, -3.55), v3(0.34, 0.2, -5.0)], [0.026, 0.034, 0.03], 9, SPAR)
    M = norm(v3(0.14, -1.18, -1.45))
    side = norm(np.cross(M, v3(1, 0, 0)))
    for s in (1, -1):
        rows = [[v3(0.31, 0.45, -4.7) + M * l + side * w * k + v3(s * 0.014, 0, 0) for k in (-1, 0, 1)] for l, w in ((0, 0.04), (0.25, 0.12), (0.7, 0.16), (1.15, 0.15), (1.3, 0.09))]
        grid(P, 'wood', rows, OAK, nrm=lambda i, j: v3(s, 0, 0), uv=lambda i, j: (i * 0.3, j * 0.15))
    box(P, 'wood', v3(0.2, 1.34, -3.62), (0.16, 0.05, 0.06), DARKW)
    # the sail: origin at the foot of the mast's boom, so that scaling its height folds it down on its battens
    P.asset = 'junk_sail'
    B = 7
    levels = [i / B for i in range(B + 1)]
    fwd = [0.62, 0.62, 0.62, 0.62, 0.6, 0.56, 0.48, 0.3]
    aft = [2.15, 2.28, 2.38, 2.44, 2.42, 2.3, 1.98, 1.28]
    rise = [0.0, 0.05, 0.12, 0.2, 0.31, 0.45, 0.64, 0.9]       # the after end of each batten stands higher
    H = 2.75
    def sp(u, k, f):
        """u 0 luff .. 1 leech, batten k, f 0..1 on to the next one"""
        g = lambda q: q[k] * (1 - f) + q[min(B, k + 1)] * f
        z = g(fwd) - (g(fwd) + g(aft)) * u
        belly = 0.2 * math.sin(math.pi * min(1, u * 1.1)) * (0.8 + 0.5 * math.sin(math.pi * f))
        return v3(0.12 + belly, H * (k + f) / B + g(rise) * max(0, u - 0.2) / 0.8, z)
    U = [i / 12 for i in range(13)]
    for k in range(B):
        patch = R.randrange(2, 9)
        rows = [[sp(u, k, f) for f in (0, 0.25, 0.5, 0.75, 1)] for u in U]
        col = lambda i, j, k=k, patch=patch: shade(SAIL if k % 2 else SAIL2, 0.94 + 0.05 * (j % 2))
        grid(P, 'cloth', rows, col, uv=lambda i, j, k=k: (U[i] * 2.8, (k + j / 4) * 0.5))
        if k in (1, 4):                             # a patch, sewn on
            for s in (1, -1):
                grid(P, 'cloth', [[sp((patch + a) / 12, k, f) + v3(0.012 * s, 0, 0) for f in (0.15, 0.4, 0.62, 0.82)] for a in (0, 0.7, 1.4, 2.1)], hexc('#c98a5a') if k == 1 else hexc('#b9a27a'), nrm=lambda i, j, s=s: v3(s, 0, 0))
    for k in range(B + 1):
        kk, f = (k, 0) if k < B else (B - 1, 1)
        tube(P, 'spar', [sp(u, kk, f) + v3(0.015, 0, 0) for u in [i / 6 for i in range(7)]], 0.036 if k in (0, B) else 0.022, 7, BAMBOO)
        e = sp(1, kk, f)
        if k:
            line(P, e, v3(0.12, 0.0, -2.9), 0.006, ROPE)
    # ------------------------------------------------ gangplank: from the bow down to the sand (+Z), origin at its upper end
    P.asset = 'junk_plank'
    a = v3(0, 0, 0); b = v3(0, -1.28, 2.1)
    d = b - a; l = float(np.linalg.norm(d)); pitch = math.atan2(-d[1], d[2])
    for s in (-1, 1):
        beam(P, 'wood', a + v3(s * 0.2, -0.05, 0), b + v3(s * 0.2, -0.05, 0), 0.03, 0.045, TEAK)
    for i in range(11):
        t = (i + 0.5) / 11
        box(P, 'deck', a + d * t, (0.3, 0.018, l / 22 - 0.006), PALE, R=rot_x(pitch), ch=0.006, vary=0.15)
        if i % 2:
            box(P, 'wood', a + d * t + UP * 0.026, (0.25, 0.012, 0.016), TEAK, R=rot_x(pitch), ch=0.004)


# ------------------------------------------------------------------ the stall on the sand: origin in the middle, the seller stands behind it (-Z)
def chart(seg, rings):
    """The colours of a globe of that many points: the map that the big one has (tools/textures/make_trade_art.py), Asia in front."""
    from PIL import Image
    w, h = 1024, 448
    im = Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'textures', 'art.webp')).convert('RGB').crop((0, 0, w, h)).resize((128, 56), Image.BOX)
    return lambda i, j: hexc('#%02x%02x%02x' % im.getpixel((int(((0.25 - j / seg + 0.8) % 1) * 127.9), min(55, int(i / rings * 56)))))


def stall(P):
    P.asset = 'junk_stall'
    P_[0] = P
    w = lambda i, j: shade(MAT if (i + j) % 2 else hexc('#b08d4c'), 0.95 + 0.08 * R.random())
    grid(P, 'cloth', [[v3(-1.45 + 2.9 * i / 22, 0.014 + 0.006 * math.sin(i * 1.7) * math.sin(j * 1.3), -0.62 + 1.5 * j / 12) for j in range(13)] for i in range(23)], w, nrm=lambda i, j: UP)
    for e in ((-1.45, -0.62, 1.45, -0.62), (-1.45, 0.88, 1.45, 0.88), (-1.45, -0.62, -1.45, 0.88), (1.45, -0.62, 1.45, 0.88)):
        beam(P, 'cloth', v3(e[0], 0.02, e[1]), v3(e[2], 0.02, e[3]), 0.03, 0.008, INDIGO)
    # low folding table with an indigo cloth, everything within reach
    T = 0.56
    box(P, 'wood', v3(0, T - 0.02, -0.12), (0.78, 0.02, 0.3), TEAK)
    for s in (-1, 1):
        for q in (-1, 1):
            beam(P, 'wood', v3(s * 0.66, 0.0, -0.12 + q * 0.26), v3(s * 0.66, T - 0.04, -0.12 - q * 0.26), 0.022, 0.03, DARKW)
    X = [-0.8, -0.79, -0.55, -0.28, 0, 0.28, 0.55, 0.79, 0.8]
    rows = [[v3(x, T + 0.006, -0.42 + 0.61 * j / 4) for j in range(5)] + [v3(x * 1.01, T - 0.06 * k - 0.012 * (i % 2) * (k > 2), 0.2 + 0.006 * k + 0.018 * math.sin(i * 2.1) * k / 5) for k in range(1, 6)] for i, x in enumerate(X)]
    grid(P, 'cloth', rows, lambda i, j: IVORY if j == 9 or (j == 7) else INDIGO, nrm=lambda i, j: UP if j < 4 else v3(0, 0.6, 0.8) if j == 4 else v3(0, 0, 1))
    # on it: a vase, a globe, a small ship, a gramophone's horn, tea bowls, a tray of old coins and the scales
    vase(P, v3(-0.62, T + 0.01, -0.2), 0.36, 'blue')
    g = v3(-0.3, T + 0.2, -0.2)
    ball(P, 'china', g, 0.105, chart(60, 34), 60, 34)
    ring(P, 'brass', g, 0.122, 0.007, BRASS, 26, 5, M=rot_z(0.4) @ rot_x(math.pi / 2)); lathe(P, 'wood', [(0.0, 0.0), (0.075, 0.0), (0.07, 0.02), (0.02, 0.035), (0.016, 0.08), (0.0, 0.08)], 14, DARKW, at=v3(-0.3, T + 0.01, -0.2))
    box(P, 'wood', v3(0.1, T + 0.05, -0.24), (0.1, 0.045, 0.1), TEAK)
    lathe(P, 'brass', [(0.012, 0.0), (0.018, 0.08), (0.04, 0.17), (0.09, 0.24), (0.15, 0.27), (0.152, 0.275), (0.088, 0.235), (0.036, 0.165), (0.0, 0.1)], 16, BRASS, at=v3(0.1, T + 0.1, -0.24), R=rot_x(0.95), crease=70)
    lathe(P, 'iron', [(0.0, 0.0), (0.085, 0.0), (0.085, 0.006), (0.0, 0.006)], 20, hexc('#17181a'), at=v3(0.1, T + 0.097, -0.22))
    lathe(P, 'wood', [(0.0, 0.0), (0.15, 0.0), (0.165, 0.03), (0.155, 0.03), (0.145, 0.01), (0.0, 0.01)], 22, CINNABAR, at=v3(0.42, T + 0.01, 0.02))
    for i in range(22):
        a, d = i * 2.4, 0.115 * math.sqrt(i / 22)
        lathe(P, 'gilt', [(0.0, 0.0), (0.02, 0.0), (0.02, 0.004), (0.0, 0.004)], 9, shade(GOLD, 0.8 + 0.4 * R.random()), at=v3(0.42 + math.cos(a) * d, T + 0.022 + 0.004 * (i % 3), 0.02 + math.sin(a) * d), R=rot_x(0.3 * (R.random() - 0.5)) @ rot_z(0.3 * (R.random() - 0.5)))
    for i in range(3):
        lathe(P, 'china', [(0.0, 0.0), (0.022, 0.0), (0.024, 0.008), (0.042, 0.03), (0.05, 0.05), (0.046, 0.05), (0.034, 0.024), (0.0, 0.014)], 14, PORCELAIN, at=v3(-0.1 + 0.12 * i, T + 0.01, 0.08), cols=[COBALT, COBALT, PORCELAIN, PORCELAIN, COBALT, PORCELAIN, PORCELAIN, CELADON])
    # hat stand on the right, scarves on a bamboo rail at the back left, baskets and a chest on the mat
    tube(P, 'spar', [v3(1.12, 0, -0.3), v3(1.12, 1.62, -0.3)], 0.026, 9, BAMBOO)
    for a in range(3):
        d = v3(math.cos(a * 2.1), 0, math.sin(a * 2.1))
        tube(P, 'spar', [v3(1.12, 0.3, -0.3), v3(1.12, 0.0, -0.3) + d * 0.3], 0.016, 6, BAMBOO)
    douli(P, v3(1.12, 1.6, -0.3), 0.28)
    for i, (y, a) in enumerate(((1.28, 0.4), (0.98, 2.3), (0.72, 0.7))):
        d = v3(math.cos(a), 0, math.sin(a))
        tube(P, 'spar', [v3(1.12, y, -0.3), v3(1.12, y + 0.05, -0.3) + d * 0.2], 0.012, 6, BAMBOO)
        n = norm(d + UP * 0.35); x = norm(np.cross(n, UP))
        douli(P, v3(1.12, y - 0.0, -0.3) + d * 0.12, 0.2, np.stack([x, n, np.cross(x, n)], axis=1), [hexc('#b9824a'), MAT, hexc('#d9c08a')][i])
    for x in (-1.38, -0.62):
        tube(P, 'spar', [v3(x, 0, -0.52), v3(x, 1.52, -0.52)], 0.024, 8, BAMBOO)
    tube(P, 'spar', [v3(-1.5, 1.46, -0.52), v3(-0.5, 1.46, -0.52)], 0.02, 8, BAMBOO)
    for i, c in enumerate((INDIGO, CINNABAR, hexc('#d9a441'), JADE)):
        x0 = -1.3 + 0.18 * i
        rows = [[v3(x0 + 0.145 * k / 4, 1.475 - (0.0 if j == 0 else (0.72 + 0.08 * (i % 2)) * (j - 0) / 7), -0.495 + 0.012 * math.sin(k * 2.2 + j * 0.8 + i) + (0.0 if j else -0.02)) for j in range(8)] for k in range(5)]
        grid(P, 'cloth', rows, lambda a, j, c=c: IVORY if j == 7 or (a in (1, 3) and j in (2, 4, 6)) else c, nrm=lambda a, j: v3(0.15 * math.sin(a * 2.2), 0.05, 1))
    basket(P, v3(1.1, 0.02, 0.42), 0.2, 0.2, fill=fruits(hexc('#e0762c'), hexc('#d9a02f'), 0.048)); vase(P, v3(-1.12, 0.02, 0.3), 0.46, 'jade'); vase(P, v3(-0.84, 0.02, 0.52), 0.3, 'red')
    chest(P, v3(-1.18, 0.02, -0.2), (0.17, 0.12, 0.13), 0.3)
    paper_lantern(P, v3(1.38, 1.12, -0.3), 0.13); tube(P, 'spar', [v3(1.12, 1.4, -0.3), v3(1.42, 1.34, -0.3)], 0.012, 6, BAMBOO)
    # the bell that calls the boat: stands on the shore all the time, the board is written by the game
    P.asset = 'junk_bell'
    tube(P, 'spar', [v3(-0.42, -0.3, 0), v3(-0.42, 2.2, 0)], 0.05, 10, SPAR); tube(P, 'spar', [v3(0.42, -0.3, 0), v3(0.42, 2.2, 0)], 0.05, 10, SPAR)
    beam(P, 'wood', v3(-0.62, 2.12, 0), v3(0.62, 2.12, 0), 0.05, 0.055, DARKW)
    for s in (-1, 1):
        for k in range(5):
            ring(P, 'rope', v3(s * 0.42, 2.0 + 0.045 * k - 0.1, 0), 0.056, 0.022, ROPE, 12, 5)
        # a small roof of thatch-coloured shingles
        for k in range(4):
            p = v3(0, 2.52 - 0.075 * k, s * (0.05 + 0.1 * k))
            box(P, 'wood', p, (0.72, 0.014, 0.075), shade(hexc('#8a6a48'), 0.9 + 0.08 * (k % 2)), R=rot_x(s * 0.64), vary=0.14)
        beam(P, 'wood', v3(s * 0.42, 2.18, 0), v3(s * 0.42, 2.5, 0), 0.03, 0.03, DARKW)
    beam(P, 'wood', v3(-0.76, 2.56, 0), v3(0.76, 2.56, 0), 0.035, 0.03, CINNABAR)
    box(P, 'wood', v3(0, 0.86, 0.0), (0.38, 0.2, 0.022), PALE)
    for s in (-1, 1):
        beam(P, 'wood', v3(-0.4, 0.86 + s * 0.21, 0), v3(0.4, 0.86 + s * 0.21, 0), 0.03, 0.018, DARKW)
    paper_lantern(P, v3(0.63, 1.98, 0), 0.1); line(P, v3(0.63, 2.1, 0), v3(0.63, 2.55, 0), 0.006, IRON, kind='iron')
    P.asset = 'junk_bell_body'       # swings about its origin
    lathe(P, 'brass', [(0.0, -0.1), (0.07, -0.115), (0.095, -0.16), (0.11, -0.3), (0.13, -0.38), (0.165, -0.445), (0.185, -0.445), (0.185, -0.43), (0.155, -0.39), (0.135, -0.3), (0.125, -0.16), (0.1, -0.09), (0.055, -0.055), (0.0, -0.05)], 28, hexc('#a8783a'), crease=50)
    for y, r in ((-0.2, 0.131), (-0.33, 0.143)):
        ring(P, 'brass', v3(0, y, 0), r, 0.008, BRASS, 24, 5)
    ring(P, 'brass', v3(0, -0.02, 0), 0.036, 0.012, BRASS, 12, 6, M=rot_x(math.pi / 2))
    line(P, v3(0, -0.12, 0), v3(0, -0.42, 0), 0.008, IRON, kind='iron'); ball(P, 'iron', v3(0, -0.44, 0), 0.034, IRON, 10, 7)
    line(P, v3(0, -0.46, 0), v3(0, -0.74, 0), 0.013, ROPE, sides=6); ball(P, 'cloth', v3(0, -0.8, 0), 0.03, CINNABAR, 8, 6, squash=(1, 1.9, 1))


def build(P):
    hull(P); roof(P); cargo(P); rig(P); stall(P)
