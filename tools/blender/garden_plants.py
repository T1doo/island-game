"""What grows in 半亩园. The vegetables, painted corner by corner (no picture of leaves): for each of the eight kinds
  crop<Kind>Young   half grown
  crop<Kind>        ready
  crop<Kind>Ripe    only what is picked, in the plant's own axes (not for those pulled out whole: carrot, cabbage)
  item<Kind>        one of them, for the hand and the basket; its middle at the origin, its stalk up
and cropSprout. The fruit trees orangeTree, mangoTree, lycheeTree carry leaves of the forest's picture (crown in wood_kit.py),
fruit in the crown, and twigs down to where fruit hangs that can be picked: PICKS repeats src/world/garden/plan.ts.
No balls of leaves inside a crown: it is hollow and one sees through it.
"""
import math
import random

import numpy as np
from forest_banyan import smooth
from kit import MB, UP, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD
from skit import lathe, sphere, torus
from wood_kit import crown, stem

Z0 = (0.0, 0.0)
PICKS = {
    'orange': [(0.2, 1.42, 1.78), (1.3, 1.5, 1.66), (2.35, 1.38, 1.84), (3.5, 1.48, 1.72), (4.5, 1.4, 1.8), (5.45, 1.5, 1.68)],
    'mango': [(0.5, 1.75, 1.92), (1.75, 1.65, 1.8), (2.9, 1.8, 1.9), (4.15, 1.7, 1.84), (5.4, 1.78, 1.94)],
    'lychee': [(0.1, 1.62, 1.86), (1.2, 1.7, 1.76), (2.4, 1.58, 1.9), (3.5, 1.7, 1.78), (4.6, 1.6, 1.88), (5.6, 1.68, 1.8)],
}


def leaf(mb, at, d, L, W, col, droop=0.3, fold=0.25, segs=4, shape='oval', rib=None, wave=0.0):
    """A leaf from `at` along d, folded along its rib and bending down; both sides are drawn. shape: oval, long, heart, lobed, cup."""
    d = norm(np.array(d, float))
    s = np.cross(d, UP)
    s = norm(s) if np.linalg.norm(s) > 1e-3 else v3(1, 0, 0)
    u = norm(np.cross(s, d))
    wide = {'oval': lambda t: math.sin(math.pi * min(1, 0.08 + 0.92 * t) ** 0.8), 'long': lambda t: (1 - t) ** 0.6 * min(1, 0.45 + t * 3), 'heart': lambda t: math.cos(max(0, t - 0.22) / 0.78 * math.pi / 2) ** 0.8 * (0.8 + 0.2 * min(1, t * 5)),
            'lobed': lambda t: (1 - t) ** 0.5 * (0.72 + 0.28 * math.cos(t * 5 * math.pi)) * (0.6 + 0.4 * min(1, t * 6)), 'cup': lambda t: (max(0.0, 1 - (2 * max(0.0, t - 0.5)) ** 2.6)) ** 0.5 * (0.35 + 0.65 * min(1, t * 1.9))}[shape]
    rows = []
    for i in range(segs + 1):
        t = i / segs
        c = at + d * L * t - UP * L * droop * t * t + u * 0.0
        w = W * max(0.02, wide(t))
        lift = fold * w + wave * W * math.sin(t * 9 + L * 40)
        lift2 = fold * w - wave * W * math.sin(t * 8 + 1)
        rows.append((c, c + s * w + u * lift, c - s * w + u * lift2, t))
    col = shade(col, 1.5)                                                     # (no light comes through these: brighter by themselves)
    rib = shade(rib, 1.2) if rib else shade(col, 1.2)
    for sg in (1, -1):
        k = 1.0 if sg > 0 else 0.72
        ids = []
        for c, a, b, t in rows:
            n = norm(u * sg + UP * 0.25)
            ids.append((mb.add(a, norm(n - s * fold * sg), shade(col, k * (0.94 + 0.16 * t))), mb.add(c, n, shade(rib, k * (0.95 + 0.05 * t))), mb.add(b, norm(n + s * fold * sg), shade(col, k * (0.86 + 0.16 * t)))))
        for p, q in zip(ids, ids[1:]):
            for i in range(2):
                f = (p[i], p[i + 1], q[i + 1], q[i])
                mb.quad(*(f if sg > 0 else f[::-1]))


def stalk(mb, pts, r0, r1, col, sides=5, k=2):
    pts = [np.array(p, float) for p in pts]
    P, R = smooth(pts, [r0 + (r1 - r0) * i / (len(pts) - 1) for i in range(len(pts))], k)
    tube(mb, P, R, sides, [shade(col, 0.9 + 0.2 * i / len(P)) for i in range(len(P))], [Z0] * len(P))
    return P


def ang(a, y=0.0):
    return v3(math.cos(a), y, math.sin(a))


# ------------------------------------------------------------------ single fruits
def tomato(mb, p, r, col=hexc('#d8321f'), seg=10):
    n = 6
    prof = [(0.0, -0.82), (0.5, -0.76), (0.9, -0.4), (1.0, 0.02), (0.9, 0.42), (0.55, 0.72), (0.2, 0.74), (0.0, 0.66)]
    lathe(mb, [(a * r, b * r) for a, b in prof], seg, col, at=tuple(p), cols=[shade(col, f) for f in (0.75, 0.82, 0.95, 1.05, 1.15, 1.2, 1.0, 0.85)])
    for k in range(n - 1):
        a = k * math.tau / (n - 1)
        leaf(mb, p + UP * r * 0.68, ang(a, 0.25), r * 0.75, r * 0.16, hexc('#4f8a35'), 0.7, 0.1, 2, 'long')
    cylinder(mb, p + UP * r * 0.66, p + UP * r * 1.05, r * 0.09, r * 0.07, 5, hexc('#4f8a35'))


def carrot(mb, p, L, r, tops=True, rng=None):
    c = hexc('#ee7d22')
    prof = [(0.0, -0.62), (0.1, -0.5), (0.42, -0.2), (0.72, 0.1), (0.95, 0.32), (0.86, 0.4), (0.3, 0.42), (0.0, 0.4)]
    lathe(mb, [(a * r, b * L) for a, b in prof], 10, c, at=tuple(p), cols=[shade(c, f) for f in (0.7, 0.85, 1.0, 0.94, 1.05, 1.1, 0.8, 0.7)])
    for y in (-0.05, 0.12, 0.25):
        torus(mb, p + UP * L * y, r * (0.62 + y), r * 0.03, shade(c, 0.72), 10, 3)
    if tops:
        for k in range(9):
            a = k * 2.4
            d = norm(ang(a) * 0.45 + UP)
            e = p + UP * L * 0.4 + d * L * 0.75 + ang(a) * L * 0.16
            stalk(mb, [p + UP * L * 0.38, p + UP * L * 0.4 + d * L * 0.4, e], 0.0035, 0.002, hexc('#6fa040'), 4, 1)
            for q in range(5):
                t = 0.45 + 0.12 * q
                b = p + UP * L * 0.4 + (e - p - UP * L * 0.4) * t
                for s in (-1, 1):
                    leaf(mb, b, d * 0.6 + ang(a + s * 1.4) * 0.9, L * 0.2 * (1.2 - t * 0.6), L * 0.045, hexc('#5f9a3a'), 0.2, 0.1, 2, 'lobed')


def corn(mb, p, d, L, open_=0.6):
    """An ear with its husks drawn back; d: the way it points."""
    d = norm(np.array(d, float))
    s = norm(np.cross(d, v3(0.2, 0.1, 1)))
    M = np.column_stack([s, d, np.cross(s, d)])
    r = L * 0.125
    rows, seg = 13, 12
    for j in range(rows):
        t = j / (rows - 1)
        rr = r * math.sqrt(max(0.05, 1 - max(0, (t - 0.62) / 0.4) ** 2)) * (0.92 + 0.08 * min(1, t * 6))
        for i in range(seg):
            a = math.tau * (i + 0.5 * (j % 2)) / seg
            o = ang(a)
            c = shade(hexc('#f2c33a'), 0.9 + 0.18 * (((i * 7 + j * 5) % 5) / 4))
            q = p + M @ (o * rr + UP * L * (0.12 + 0.86 * t))
            ids = [mb.add(q + M @ (ang(a + x * 0.26) * rr * 0.12 + ang(a + math.pi / 2) * x * rr * 0.24 + UP * y * L * 0.036), M @ norm(o + UP * y * 0.4 + ang(a + math.pi / 2) * x * 0.4), shade(c, 0.78)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            m = mb.add(q + M @ (o * rr * 0.13), M @ o, shade(c, 1.12))
            for e in range(4):
                mb.tri(ids[(e + 1) % 4], ids[e], m)
    tube(mb, [p + M @ (UP * L * 0.08), p + M @ (UP * L * 0.9)], [r * 0.96, r * 0.7], 10, [hexc('#c79326')] * 2, [Z0] * 2)
    for k in range(7):
        a = k * math.tau / 7
        o = 0.18 + 0.5 * open_ * (0.7 + 0.3 * (k % 2))
        g = shade(hexc('#8fb552'), 0.9 + 0.05 * (k % 3))
        pts = [p + M @ (ang(a) * r * 0.5), p + M @ (ang(a) * r * 1.2 + UP * L * 0.22), p + M @ (ang(a) * (r * 1.1 + L * o * 0.55) + UP * L * (0.62 - 0.35 * o)), p + M @ (ang(a) * (r + L * o) + UP * L * (0.86 - 0.95 * o))]
        for sg in (1, -1):
            ids = []
            for i, q in enumerate(pts):
                w = r * (0.7, 0.95, 0.7, 0.08)[i]
                t_ = M @ ang(a + math.pi / 2)
                ids.append((mb.add(q - t_ * w, norm(M @ ang(a)) * sg, shade(g, 0.86)), mb.add(q + t_ * w, norm(M @ ang(a)) * sg, g)))
            for x, y in zip(ids, ids[1:]):
                f = (x[0], y[0], y[1], x[1])
                mb.quad(*(f if sg > 0 else f[::-1]))


def eggplant(mb, p, L, d=(0, -1, 0)):
    """Hangs along d from p."""
    d = norm(np.array(d, float))
    c = hexc('#4b2560')
    pts = [p + d * L * t for t in (0.06, 0.18, 0.4, 0.65, 0.86, 1.0)]
    tube(mb, pts, [L * k for k in (0.1, 0.135, 0.165, 0.2, 0.17, 0.06)], 12, [shade(c, f) for f in (0.9, 1.05, 1.15, 1.2, 1.05, 0.8)], [Z0] * 6)
    s = norm(np.cross(d, v3(0.3, 0.2, 1)))
    w = np.cross(d, s)
    for k in range(5):
        a = k * math.tau / 5
        o = s * math.cos(a) + w * math.sin(a)
        leaf(mb, p + d * L * 0.02, o * 0.8 + d * 0.75, L * 0.27, L * 0.07, hexc('#5f7f3a'), -0.1, 0.0, 2, 'long')
    cylinder(mb, p + d * L * 0.08, p - d * L * 0.14, L * 0.05, L * 0.03, 6, hexc('#5f7f3a'))


def chili(mb, p, L, d, col=hexc('#c9241a')):
    d = norm(np.array(d, float))
    s = norm(np.cross(d, v3(0.31, 0.2, 1)))
    tube(mb, [p, p + d * L * 0.25, p + d * L * 0.6 + s * L * 0.06, p + d * L + s * L * 0.02], [L * 0.11, L * 0.13, L * 0.1, L * 0.015], 7, [shade(col, f) for f in (0.95, 1.1, 1.0, 0.8)], [Z0] * 4)
    cylinder(mb, p + d * L * 0.02, p - d * L * 0.28, L * 0.1, L * 0.03, 6, hexc('#5f9a3a'))


def pumpkin(mb, p, r):
    """p: where it lies."""
    c, seg, ring = hexc('#e07a1f'), 40, 11
    ids = []
    for j in range(ring + 1):
        t = math.pi * j / ring
        for i in range(seg):
            a = math.tau * i / seg
            rib = 1 - 0.09 * abs(math.cos(a * 5)) ** 6 * math.sin(t)
            y = math.cos(t) * 0.68 - 0.16 * math.exp(-(math.sin(t) / 0.25) ** 2) * (1 if t < 1.5 else -0.8)
            q = v3(math.sin(t) * math.cos(a) * rib, y, math.sin(t) * math.sin(a) * rib)
            n = norm(v3(q[0], math.cos(t) * 1.3, q[2]) + ang(a + math.pi / 2) * 0.35 * math.sin(a * 10) * math.sin(t))
            ids.append(mb.add(p + v3(0, 0.66 * r, 0) + q * r, n, shade(c, (0.72 + 0.36 * rib ** 6) * (0.84 + 0.2 * (0.5 + 0.5 * math.cos(t))))))
    for j in range(ring):
        for i in range(seg):
            a, b = j * seg + i, j * seg + (i + 1) % seg
            mb.quad(ids[a], ids[b], ids[b + seg], ids[a + seg])
    y = 0.66 * r + 0.5 * r
    tube(mb, [p + UP * y, p + v3(0.02 * r, y + 0.16 * r, 0), p + v3(0.12 * r, y + 0.36 * r, 0.03 * r)], [0.15 * r, 0.085 * r, 0.1 * r], 7, [hexc('#7a8a45'), hexc('#8d9a55'), hexc('#a59a68')], [Z0] * 3)


def cabbage(mb, p, r, rng, heart=True):
    """An open rosette round a tight head."""
    out_, in_ = hexc('#5a8a3e'), hexc('#8fb562')
    for k in range(9):
        a = k * 2.39996
        t = k / 9
        leaf(mb, p + ang(a) * r * 0.12 + UP * r * 0.05, ang(a) + UP * (0.35 + 0.75 * t), r * (1.25 - 0.3 * t), r * (0.62 - 0.1 * t), shade(mix(out_, in_, t * 0.6), rng.uniform(0.92, 1.06)), 0.35 - 0.3 * t, 0.35, 5, 'cup', hexc('#a9c386'), 0.06)
    if heart:
        for k in range(8):                                 # leaves wrapped over one another
            a0, tilt = k * 2.4, 0.5 + 0.07 * k
            M = rot_y(a0) @ rot_x(tilt)
            R, rows, n = r * (0.62 - 0.012 * k), 5, 9
            col = shade(mix(in_, hexc('#dcebb4'), k / 8), rng.uniform(0.94, 1.04))
            g = []
            for j in range(rows + 1):
                th = 0.02 + 1.35 * j / rows
                g.append([mb.add(p + UP * r * 0.5 + M @ (v3(math.sin(th) * math.cos(x), math.cos(th) * 0.92, math.sin(th) * math.sin(x)) * R * (1 + 0.02 * math.sin(6 * x + k))), M @ v3(math.sin(th) * math.cos(x), math.cos(th), math.sin(th) * math.sin(x)),
                                 shade(col, (1.08 if i == n // 2 else 0.96) * (1.0 - 0.12 * j / rows))) for i in range(n) for x in [(-1.9 + 3.8 * i / (n - 1))]])
            for u, w in zip(g, g[1:]):
                for i in range(n - 1):
                    mb.quad(u[i], u[i + 1], w[i + 1], w[i])


def strawberry(mb, p, r):
    """Hangs from p."""
    c = hexc('#d5202c')
    prof = [(0.0, -2.1), (0.35, -1.85), (0.78, -1.25), (1.0, -0.65), (0.86, -0.22), (0.4, -0.05), (0.0, -0.05)]
    lathe(mb, [(a * r, b * r) for a, b in prof], 10, c, at=tuple(p), cols=[shade(c, f) for f in (0.8, 0.95, 1.05, 1.1, 1.15, 1.0, 0.9)])
    for k in range(9):
        t, a = (k + 0.5) / 9, k * 2.4
        y = -1.7 + 1.4 * t
        w = 0.98 * math.sin(min(1.0, (y + 2.1) / 1.45) * math.pi / 2) ** 0.8
        sphere(mb, p + ang(a) * r * w * 0.98 + UP * y * r, r * 0.08, hexc('#f0d060'), 3)
    for k in range(6):
        leaf(mb, p - UP * r * 0.08, ang(k * math.tau / 6, 0.15), r * 0.95, r * 0.2, hexc('#5c9a38'), 0.35, 0.1, 2, 'long')


def orange(mb, p, r, seg=11):
    c = hexc('#f08a1d')
    prof = [(0.0, -0.94), (0.42, -0.86), (0.8, -0.56), (1.0, 0.0), (0.82, 0.56), (0.45, 0.84), (0.1, 0.88), (0.0, 0.86)]
    lathe(mb, [(a * r, b * r) for a, b in prof], seg, c, at=tuple(p), cols=[shade(c, f) for f in (0.8, 0.86, 0.96, 1.04, 1.1, 1.12, 0.95, 0.8)])
    sphere(mb, p + UP * r * 0.88, r * 0.11, hexc('#5a7a35'), 5)


def mango_fruit(mb, p, r, d=(0, -1, 0), sides=12):
    """Hangs from p along d, its cheek red."""
    d = norm(np.array(d, float))
    s = norm(np.cross(d, v3(0.2, 0.1, 1)))
    red, gold = hexc('#cf4a30'), hexc('#eeb035')
    pts = [p + d * r * t + s * r * o for t, o in ((0.0, 0.0), (0.25, 0.06), (0.9, 0.14), (1.6, 0.08), (2.2, -0.08), (2.5, -0.2))]
    cols = lambda i, j: shade(mix(gold, red, max(0.0, 0.85 - i * 0.17) * (0.5 + 0.5 * math.cos(math.tau * j / sides))), 1.0 + 0.03 * i)
    tube(mb, pts, [r * k for k in (0.16, 0.66, 1.0, 0.95, 0.58, 0.12)], sides, cols, [Z0] * 6, squash=[(1.0, 0.86)] * 6, start_normal=s)


def lychees(mb, p, r, rng, n=9, near=True):
    """A cluster hanging from p."""
    top = p
    for k in range(n):
        a, t = k * 2.4, (k + 0.5) / n
        q = top + ang(a) * r * (0.6 + 1.3 * math.sin(math.pi * min(1, 0.25 + t * 0.75))) - UP * r * (0.9 + 4.4 * t)
        c = mix(hexc('#c22f36'), hexc('#df6a5a'), rng.random() * 0.6)
        cylinder(mb, top - UP * r * 3.2 * t, q + UP * r * 0.8, r * 0.09, r * 0.07, 4, hexc('#7a6a3e'), cap=False)
        sphere(mb, q, r, c, 9 if near else 5, squash=(0.96, 1.04, 0.96), col_top=shade(c, 1.12))
        for i in range(12 if near else 0):                                # its scaly skin
            y = 1 - 2 * (i + 0.5) / 12
            s = math.sqrt(1 - y * y)
            o = v3(s * math.cos(i * 2.4), y, s * math.sin(i * 2.4))
            sphere(mb, q + o * r * 0.93, r * 0.17, shade(c, 0.86), 4)


# ------------------------------------------------------------------ the plants
def compound(mb, at, d, L, col, rng, pairs=3, shape='lobed', w=0.34):
    """A leaf of leaflets, as tomatoes have it."""
    d = norm(d)
    e = [at, at + d * L * 0.5 + UP * L * 0.06, at + d * L - UP * L * 0.16]
    stalk(mb, e, 0.0035, 0.0018, hexc('#7aa04a'), 4, 1)
    side = norm(np.cross(d, UP))
    for k in range(pairs):
        t = 0.35 + 0.22 * k
        c = at + d * L * t + UP * L * (0.09 * math.sin(t * 3) - 0.16 * t * t)
        for s in (-1, 1):
            leaf(mb, c, d * 0.5 + side * s, L * w * (1.1 - 0.2 * k), L * w * 0.27, shade(col, rng.uniform(0.9, 1.1)), 0.35, 0.18, 3, shape)
    leaf(mb, e[2], d - UP * 0.35, L * w * 1.15, L * w * 0.32, col, 0.35, 0.18, 3, shape)


def cane(mb, x, z, H, lean=0.0):
    c = hexc('#c3a964')
    pts, n = [], 6
    for k in range(n + 1):
        pts.append(v3(x + lean * k / n, -0.12 + (H + 0.12) * k / n, z))
    tube(mb, pts, [0.0095] * (n + 1), 6, [shade(c, 0.9 + 0.12 * (k % 2)) for k in range(n + 1)], [Z0] * (n + 1))
    for k in range(1, n):
        torus(mb, pts[k], 0.0095, 0.003, shade(c, 0.7), 8, 4)


def crops(emit):
    G, GD, GL = hexc('#4f8a35'), hexc('#3d7030'), hexc('#7fae48')
    rng = random.Random(301)
    mb = MB()
    stalk(mb, [v3(0, -0.02, 0), v3(0.004, 0.035, 0), v3(0, 0.06, 0.004)], 0.0035, 0.0025, GL, 5, 1)
    for k in range(4):
        leaf(mb, v3(0, 0.058, 0.004), ang(k * math.pi / 2, 0.45), 0.05 if k % 2 else 0.036, 0.013, GL if k % 2 else G, 0.2, 0.15, 3)
    emit('cropSprout', 'solid', 0, mb)

    def both(name, make):
        for young in (True, False):
            mb, ripe = MB(), MB()
            make(mb, ripe, 0.55 if young else 1.0, young, random.Random(sum(map(ord, name))))
            emit(f'crop{name}{"Young" if young else ""}', 'solid', 0, mb)
            if not young and ripe.f:
                emit(f'crop{name}Ripe', 'solid', 0, ripe)

    def tomatoes(mb, ripe, k, young, r):
        H = 1.12 * k
        cane(mb, 0.03, 0.02, 1.25)
        P = stalk(mb, [v3(0, -0.03, 0), v3(-0.02, H * 0.3, 0.02), v3(0.02, H * 0.65, -0.01), v3(0.0, H, 0.01)], 0.011, 0.005, G)
        for y in (0.35, 0.75):
            torus(mb, v3(0.015, H * y, 0.01), 0.022, 0.0035, hexc('#d9c99a'), 9, 4)
        n = 8 if young else 15
        for i in range(n):
            t = (i + 0.6) / n
            compound(mb, v3(0, H * (0.1 + 0.9 * t), 0), ang(i * 2.4, 0.4), 0.3 * (0.75 if young else 1) * (1.05 - 0.45 * t), shade(G, r.uniform(0.88, 1.14)), r)
        for i in range(4):                                 # trusses: three or four red ones, a green one at the end
            a, y = 0.6 + i * 1.75, H * (0.27 + 0.16 * i)
            e = ang(a) * 0.13 + UP * (y - 0.03)
            if young:
                continue
            stalk(mb, [UP * y, ang(a) * 0.08 + UP * (y + 0.02), e], 0.004, 0.003, G, 4, 1)
            for q in range(3):
                s = 0.034 - 0.003 * q
                tomato(ripe, e + ang(a + q * 2.1) * 0.032 - UP * (0.036 + 0.036 * q), s)
            sphere(mb, e + ang(a) * 0.045 - UP * 0.01, 0.014, hexc('#9fc25a'), 6)
    both('Tomato', tomatoes)

    def carrots(mb, ripe, k, young, r):
        for i in range(15 if not young else 8):
            a = i * 2.4
            L = 0.4 * k * r.uniform(0.8, 1.15)
            d = norm(ang(a) * (0.25 + 0.4 * (i / 15)) + UP)
            e = d * L + ang(a) * L * 0.2
            stalk(mb, [ang(a) * 0.006, d * L * 0.5, e], 0.0035, 0.002, GL, 4, 1)
            for q in range(6):
                t = 0.4 + 0.12 * q
                b = d * L * 0.5 + (e - d * L * 0.5) * max(0, (t - 0.5) * 2) if t > 0.5 else d * L * t
                for s in (-1, 1):
                    leaf(mb, b, d * 0.6 + ang(a + s * 1.45) * 0.9, L * 0.23 * (1.15 - t * 0.6), L * 0.05, shade(hexc('#5f9a3a'), r.uniform(0.88, 1.12)), 0.25, 0.1, 2, 'lobed')
        if not young:                                      # its shoulders stand out of the soil
            lathe(mb, [(0.021, -0.03), (0.023, 0.006), (0.019, 0.016), (0.0, 0.018)], 10, hexc('#ee7d22'))
    both('Carrot', carrots)

    def corns(mb, ripe, k, young, r):
        H = 1.75 * k
        P = stalk(mb, [v3(0, -0.04, 0), v3(0.01, H * 0.35, 0), v3(-0.012, H * 0.7, 0.01), v3(0, H, 0)], 0.017, 0.007, hexc('#7fa548'), 7)
        for y in range(1, 7):
            torus(mb, v3(0, H * y / 7, 0), 0.0165 - 0.0012 * y, 0.0035, hexc('#6a8f3c'), 9, 4)
        n = 7 if young else 11
        for i in range(n):
            t = (i + 0.5) / n
            a = i * 2.75
            y = H * (0.1 + 0.82 * t)
            leaf(mb, UP * y, ang(a, 1.15), (0.62 - 0.2 * abs(t - 0.45)) * (0.7 if young else 1), 0.036, shade(hexc('#63983a'), r.uniform(0.88, 1.12)), 0.95, 0.3, 7, 'long', hexc('#a9c878'))
        if not young:
            for i in range(9):                             # the tassel
                a = i * 2.4
                stalk(mb, [UP * (H - 0.02), UP * (H + 0.12) + ang(a) * 0.03, UP * (H + 0.2 - 0.05 * (i % 2)) + ang(a) * 0.1], 0.004, 0.0025, hexc('#d9bf6a'), 4, 1)
            for i, (a, y) in enumerate(((0.5, 0.86), (3.4, 1.02))):
                corn(ripe, UP * y + ang(a) * 0.015, ang(a) * 0.5 + UP, 0.25, 0.28)
    both('Corn', corns)

    def eggplants(mb, ripe, k, young, r):
        H = 0.62 * k
        cane(mb, 0.025, 0.0, 0.72)
        stalk(mb, [v3(0, -0.03, 0), v3(0.01, H * 0.5, 0), v3(0, H, 0)], 0.012, 0.007, hexc('#5a4a6a'))
        n = 8 if young else 14
        for i in range(n):
            t = (i + 0.5) / n
            a = i * 2.4
            b = UP * H * (0.3 + 0.7 * t)
            m = b + ang(a, 0.5) * 0.12 * k
            stalk(mb, [b, m], 0.004, 0.003, hexc('#6a5a7a'), 4, 1)
            leaf(mb, m, ang(a, 0.25), 0.2 * (1.05 - 0.3 * t) * (0.75 if young else 1), 0.068, shade(hexc('#56833f'), r.uniform(0.86, 1.14)), 0.45, 0.22, 5, 'oval', hexc('#8f8f8a'), 0.12)
        if not young:
            for i in range(4):
                a, y = 0.9 + i * 1.6, 0.42 + 0.05 * (i % 2)
                p = ang(a) * 0.15 + UP * y
                stalk(mb, [UP * (y + 0.05), ang(a) * 0.09 + UP * (y + 0.07), p + UP * 0.012], 0.005, 0.004, hexc('#6a5a7a'), 4, 1)
                eggplant(ripe, p, 0.19, ang(a, -6) )
    both('Eggplant', eggplants)

    def chilis(mb, ripe, k, young, r):
        H = 0.5 * k
        stalk(mb, [v3(0, -0.03, 0), v3(0.006, H * 0.5, 0), v3(0, H, 0)], 0.01, 0.005, G)
        n = 9 if young else 22
        for i in range(n):
            t = (i + 0.5) / n
            a = i * 2.4
            b = UP * H * (0.4 + 0.55 * t)
            m = b + ang(a, 0.75) * (0.06 + 0.1 * (1 - t)) * k * 1.2
            stalk(mb, [b, m], 0.003, 0.002, G, 4, 1)
            for q in range(2):
                leaf(mb, m, ang(a + (q - 0.5) * 1.3, 0.2), 0.1 * r.uniform(0.85, 1.15), 0.026, shade(G, r.uniform(0.85, 1.2)), 0.4, 0.2, 3)
        if not young:
            for i in range(11):
                a, y = i * 2.4 + 0.4, 0.27 + 0.018 * i
                chili(ripe, ang(a) * (0.1 + 0.03 * (i % 3)) + UP * y, 0.085, ang(a, -2.6), hexc('#c9241a') if i % 4 else hexc('#e0601e'))
    both('Chili', chilis)

    def pumpkins(mb, ripe, k, young, r):
        for i in range(3 if young else 5):                 # runners along the ground with big round leaves on stalks
            a = i * math.tau / 5 + 0.3
            L = (0.32 if young else 0.52) * r.uniform(0.85, 1.1)
            X = 1.15 if abs(math.cos(a)) > 0.6 else 0.72
            pts = [v3(0, 0.02, 0), ang(a) * L * 0.4 * X + UP * 0.05, ang(a + 0.25) * L * 0.75 * X + UP * 0.025, ang(a + 0.1) * L * X + UP * 0.03]
            P = stalk(mb, pts, 0.009, 0.005, hexc('#6f9a45'), 5, 3)
            for q in range(4 if young else 6):
                b = P[min(len(P) - 1, 1 + round(q * 1.5))]
                h = r.uniform(0.1, 0.23) * (0.7 if young else 1)
                s = b + v3(r.uniform(-0.05, 0.05), h, r.uniform(-0.05, 0.05))
                stalk(mb, [b, (b + s) / 2 + UP * 0.02, s], 0.005, 0.004, hexc('#7fa552'), 5, 1)
                aa = r.uniform(0, math.tau)
                leaf(mb, s - ang(aa) * 0.05, ang(aa, 0.18), r.uniform(0.15, 0.2) * (0.75 if young else 1), 0.092 * (0.75 if young else 1), shade(hexc('#5b9440'), r.uniform(0.86, 1.18)), 0.55, 0.22, 6, 'heart', hexc('#86ad5c'), 0.1)
        if not young:
            for a, d in ((2.0, 0.27),):                    # a flower
                p = ang(a) * d + UP * 0.14
                stalk(mb, [ang(a) * d, p], 0.004, 0.004, G, 4, 1)
                for q in range(5):
                    leaf(mb, p, ang(q * math.tau / 5, 0.9), 0.085, 0.03, hexc('#f3b52c'), 0.5, 0.2, 3, 'oval')
            pumpkin(ripe, v3(0.12, 0.0, 0.16), 0.17)
    both('Pumpkin', pumpkins)

    def cabbages(mb, ripe, k, young, r):
        cabbage(mb, v3(0, 0, 0), 0.2 * (0.6 if young else 1), r, not young)
    both('Cabbage', cabbages)

    def berries(mb, ripe, k, young, r):
        for i in range(7 if young else 15):
            a = i * 2.4
            h = 0.19 * k * r.uniform(0.75, 1.1)
            m = ang(a) * h * (0.12 + 0.5 * math.sqrt(i / 15)) + UP * h * (1.12 - 0.25 * i / 15)
            stalk(mb, [ang(a) * 0.01, ang(a) * h * 0.25 + UP * h * 0.6, m], 0.003, 0.0025, hexc('#8aa552'), 4, 1)
            for q in (-1, 0, 1):
                leaf(mb, m, ang(a + q * 1.15, 0.12), 0.1 * k ** 0.5, 0.045 * k ** 0.5, shade(hexc('#4a8a36'), r.uniform(0.88, 1.14)), 0.3, 0.2, 3, 'oval', None, 0.08)
        if not young:
            for i in range(6):
                a = i * math.tau / 6 + 0.3
                e = ang(a) * (0.18 + 0.025 * (i % 2)) + UP * 0.066
                stalk(mb, [v3(0, 0.02, 0), ang(a) * 0.08 + UP * 0.12, e], 0.0025, 0.002, hexc('#8aa552'), 4, 1)
                if i == 5:                                 # one still in flower
                    for q in range(5):
                        leaf(mb, e, ang(q * math.tau / 5, 0.5), 0.022, 0.011, hexc('#fbf7ea'), 0.2, 0.1, 2)
                    sphere(mb, e + UP * 0.006, 0.006, hexc('#efc63a'), 5)
                else:
                    strawberry(ripe, e, 0.021)
    both('Strawberry', berries)


def items(emit):
    rng = random.Random(303)
    o = v3(0, 0, 0)
    for name, make in (('Tomato', lambda m: tomato(m, o, 0.036, seg=16)), ('Carrot', lambda m: carrot(m, o, 0.19, 0.021, True, rng)), ('Corn', lambda m: corn(m, v3(0, -0.12, 0), UP, 0.25, 0.1)),
                       ('Eggplant', lambda m: eggplant(m, v3(0, 0.1, 0), 0.19)), ('Chili', lambda m: chili(m, v3(0, 0.035, 0), 0.085, (0.05, -1, 0))), ('Pumpkin', lambda m: pumpkin(m, v3(0, -0.11, 0), 0.17)),
                       ('Cabbage', lambda m: cabbage(m, v3(0, -0.1, 0), 0.17, rng)), ('Strawberry', lambda m: strawberry(m, v3(0, 0.018, 0), 0.019)), ('Orange', lambda m: orange(m, o, 0.041, 18)),
                       ('Mango', lambda m: mango_fruit(m, v3(0, 0.055, 0), 0.044)), ('Lychee', lambda m: lychees(m, v3(0, 0.05, 0), 0.0175, random.Random(4), 8))):
        mb = MB()
        make(mb)
        emit(f'item{name}', 'solid', 0, mb)


# ------------------------------------------------------------------ the trees
def fruit_tree(emit, kind, seed, H, trunk, forks, lobes, size, clumps, per, lo, hi, dark, dot):
    """An orchard tree, pruned open: a short trunk, three or four limbs, lobes of leaves round a hollow middle."""
    bark, bark1 = MB(), MB()
    leafs = [MB(), MB()]
    solid, solid1 = MB(), MB()
    rng = random.Random(seed)
    top = v3(0.03, H, -0.02)
    path = [(0, -0.45, 0), (0.0, 0.0, 0), (0.04, H * 0.5, 0.02), tuple(top)]
    stem(bark, path, [trunk * 1.75, trunk * 1.3, trunk, trunk * 0.94], 14, seed, 0.09, 4, 4, moss=0.3)
    stem(bark1, path, [trunk * 1.75, trunk * 1.3, trunk, trunk * 0.94], 6, seed, 0.0, 4, 1, moss=0.3)
    arms = []
    for i in range(forks):
        a = i * math.tau / forks + 0.5
        e = top + ang(a) * 0.52 + UP * 0.62
        m = top + ang(a) * 0.3 + UP * 0.22
        for b, s in ((bark, 9), (bark1, 5)):
            stem(b, [top - UP * 0.12, m, e], [trunk * 0.72, trunk * 0.58, trunk * 0.45], s, seed + i, 0.05, 3, 3 if s > 5 else 1, moss=0.2)
        arms.append((e, trunk * 0.42))
    L = [(*l[:6], (round((math.atan2(l[2], l[0]) - 0.5) / (math.tau / forks))) % forks) for l in lobes]
    crown(leafs[0], bark, L, arms, seed, size, clumps, per, 2.02, 0, (2, 2, 0, 2), lo, hi, dark)
    crown(leafs[1], None, L, arms, seed, size * 1.0, clumps, per, 2.0, 1, (2, 2, 0, 2), lo, hi, dark, twigs=False)
    cc = np.mean([l[:3] for l in lobes], axis=0)
    # fruit among the leaves, out on the skin of the crown
    n = {'orange': 46, 'mango': 34, 'lychee': 24}[kind]
    for k in range(n):
        l = lobes[k % len(lobes)]
        y = 0.35 - 1.05 * rng.random()
        o = norm(v3(l[0], 0, l[2]) * 0.8 + v3(rng.gauss(0, 0.6), 0, rng.gauss(0, 0.6)))
        p = v3(*l[:3]) + (o * math.sqrt(1 - min(0.95, abs(y)) ** 2) + UP * y) * np.array(l[3:6]) * 1.1
        p[1] = max(p[1], 2.12)
        if kind == 'orange':
            sphere(solid, p, 0.05, hexc('#ea7f16'), 7, col_top=hexc('#f7a040'))
        elif kind == 'mango':
            cylinder(solid, p + UP * 0.12, p, 0.004, 0.004, 4, hexc('#7a8a45'))
            mango_fruit(solid, p, 0.047, sides=7)
        else:
            lychees(solid, p + UP * 0.05, 0.022, rng, 6, False)
        sphere(solid1, p, {'orange': 0.055, 'mango': 0.06, 'lychee': 0.07}[kind], dot, 5)
    # the low ones: a twig bends down to each, with a few leaves of its own round the stalk
    twig = MB()
    for a, r, y in PICKS[kind]:
        e = ang(a) * r + UP * y
        near = min(range(len(lobes)), key=lambda i: math.hypot(lobes[i][0] - e[0], lobes[i][2] - e[2]))
        l = lobes[near]
        b = v3(l[0] * 0.8, l[1] - l[4] * 0.2, l[2] * 0.8)
        m = e * v3(0.93, 0, 0.93) + UP * max(y + 0.32, 2.2)
        tube(bark, [b, (b + m) / 2 + UP * 0.1, m, e + UP * 0.02], [0.018, 0.014, 0.009, 0.0045], 6, [hexc('#6b5a42')] * 3 + [hexc('#6f8a45')], [(0.1, 0), (0.16, 0), (0.22, 0), (0.26, 0)])
        for k in range(9):
            t = k / 9
            c = m + (e - m) * (t * 0.8) if t > 0.25 else m + (b - m) * (0.25 - t)
            leaf(twig, c, ang(a + k * 2.4, 0.1), 0.115 if kind != 'mango' else 0.19, 0.027, shade(mix(hexc('#3f7a2e'), hexc('#6f9f3f'), rng.random()), rng.uniform(0.9, 1.1)), 0.5, 0.2, 4, 'oval', hexc('#8fb55f'))
    name = f'{kind}Tree'
    emit(name, 'bark', 0, bark); emit(name, 'bark', 2, bark1)
    emit(name, 'leaf', 0, leafs[0]); emit(name, 'leaf', 2, leafs[1])
    emit(name, 'solid-deco', 0, solid); emit(name, 'solid-deco', 2, solid1)
    emit(name, 'solid-twig', 0, twig)


def ring(n, r, y, rx, ry, turn, wob, seed):
    rng = random.Random(seed)
    return [(math.cos(turn + k * math.tau / n) * r, y + rng.uniform(-wob, wob), math.sin(turn + k * math.tau / n) * r, rx, ry, rx) for k in range(n)]


def trees(emit):
    fruit_tree(emit, 'orange', 311, 1.02, 0.095, 4, ring(6, 0.95, 2.74, 0.74, 0.66, 0.2, 0.05, 1) + ring(3, 0.42, 3.4, 0.74, 0.5, 0.7, 0.03, 2), 0.72, 10, 7, hexc('#a6cc88'), hexc('#ecf8bc'), hexc('#86ab6c'), hexc('#f08a1d'))
    fruit_tree(emit, 'mango', 312, 1.18, 0.13, 4, ring(6, 1.32, 3.0, 0.92, 0.72, 0.1, 0.14, 3) + ring(3, 0.55, 3.95, 0.9, 0.66, 0.5, 0.08, 4), 1.1, 9, 8, hexc('#9cc484'), hexc('#f2eab0'), hexc('#7fa66a'), hexc('#dc8a35'))
    fruit_tree(emit, 'lychee', 313, 1.08, 0.12, 4, ring(6, 1.2, 2.88, 0.86, 0.66, 0.5, 0.12, 5) + ring(3, 0.5, 3.7, 0.85, 0.58, 0.2, 0.08, 6), 0.95, 9, 8, hexc('#accd8a'), hexc('#f4fbc8'), hexc('#8aac6c'), hexc('#c43a3c'))


def build_garden_plants(emit):
    crops(emit); items(emit); trees(emit)
