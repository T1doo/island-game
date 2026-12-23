"""What goes from hand to hand in the wishes of the residents (src/game/stories/): the mast lamp of 陈伯, the children's
bottle and the ring of shells it is buried in, the drink 小棠 sends over, the sheet of music, the board at the café.

Exported as public/models/tales.glb by build_tales.py. Sizes are metres. Held in a fist: origin in the middle of the grip,
+Y out of the thumb's side, +Z the way the knuckles point; everything else stands on its origin.
"""
import math
import random

import numpy as np
from kit import MB, UP, box, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import out
from skit import ROPE, WARM, WOOD_DARK, cone, lathe, rope, sheet, sphere, torus

COPPER = hexc('#b0683f')
COPPER_D = hexc('#6d3f2a')
GREEN = hexc('#5f9484')
BRASS = hexc('#c79a4a')
PAPER = hexc('#f1e6c9')
INK = hexc('#3a3550')


def smooth(points, n=3):
    """More points on a round line through these."""
    p = [np.array(q, dtype=float) for q in points]
    out_ = []
    for i in range(len(p) - 1):
        a, b, c, d = p[max(0, i - 1)], p[i], p[i + 1], p[min(len(p) - 1, i + 2)]
        for k in range(n):
            t = k / n
            out_.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return out_ + [tuple(p[-1])]


# ------------------------------------------------------------------ 陈伯's mast lamp
def mast_lamp(emit, name, y0):
    """An anchor light of beaten copper, fifty years at sea: green in the seams, bright where hands have held it.
    A ribbed lens with a flame in it, two guard rings on six wires, a chimney with air holes, a brass bail bound with cord."""
    s, g = MB(), MB()

    def old(h, r):           # verdigris gathers low down and in the seams
        return mix(COPPER, GREEN, 0.62 * h)
    # the foot and the oil pan
    lathe(s, [(0.0, 0.0), (0.098, 0.0), (0.104, 0.004), (0.104, 0.012), (0.096, 0.018), (0.09, 0.022), (0.088, 0.058), (0.092, 0.062), (0.092, 0.07), (0.084, 0.076), (0.074, 0.082)], 40, COPPER, at=(0, y0, 0),
          cols=[COPPER_D, old(0.8, 0), old(0.55, 0), old(0.3, 0), old(0.95, 0), old(0.8, 0), COPPER, old(0.6, 0), shade(COPPER, 1.15), old(0.9, 0), old(0.5, 0)])
    # the thumb wheel of the wick
    tube(s, [v3(0.086, y0 + 0.042, 0), v3(0.112, y0 + 0.042, 0)], [0.0032, 0.0032], 8, [BRASS] * 2, [(0, 0)] * 2)
    for k in range(12):
        a = math.tau * k / 12
        box(s, (0.114, y0 + 0.042 + math.sin(a) * 0.0105, math.cos(a) * 0.0105), (0.0022, 0.0028, 0.0028), BRASS, M=rot_x(-a))
    lathe(s, [(0.0, -0.0025), (0.0105, -0.0025), (0.0105, 0.0025), (0.0, 0.0025)], 16, shade(BRASS, 0.9), at=(0.114, y0 + 0.042, 0), M=rot_z(math.pi / 2))
    # the maker's plate, rubbed until nothing can be read on it
    box(s, (0, y0 + 0.041, 0.0905), (0.026, 0.0095, 0.0016), shade(BRASS, 1.08))
    for x in (-0.022, 0.022):
        sphere(s, (x, y0 + 0.041, 0.0925), 0.0019, COPPER_D, 6)
    # the lens: bull's-eye belt in the middle, prisms above and below
    prof, y = [], 0.084
    ribs = [(0.0125, 0.0045)] * 3 + [(0.03, 0.0095)] + [(0.0125, 0.0045)] * 3
    for h, d in ribs:
        for k in range(5):
            t = k / 5
            prof.append((0.069 + d * math.sin(math.pi * t) ** 0.8, y + h * t))
        y += h
    prof.append((0.069, y))
    hot, rim = hexc('#fff0c4'), hexc('#e08a3a')
    mid = 0.084 + (y - 0.084) / 2
    lathe(g, prof, 36, hot, at=(0, y0, 0), cols=[mix(hot, rim, min(1, abs(q[1] - mid) / 0.05) ** 1.4 * 0.85 + (0.12 if q[0] < 0.0695 else 0)) for q in prof])
    top = y
    # guards
    for k in range(6):
        a = math.tau * (k + 0.5) / 6
        d = v3(math.cos(a), 0, math.sin(a))
        tube(s, [d * 0.086 + UP * (y0 + 0.074), d * 0.09 + UP * (y0 + mid), d * 0.086 + UP * (y0 + top + 0.006)], [0.0024] * 3, 7, [shade(COPPER, 1.1)] * 3, [(0, 0)] * 3)
    for h in (mid - 0.03, mid + 0.03):
        torus(s, (0, y0 + h, 0), 0.0905, 0.0024, shade(COPPER, 1.05), 40, 6)
    # the hood and the chimney
    lathe(s, smooth([(0.07, top - 0.002), (0.1, top), (0.103, top + 0.006), (0.094, top + 0.02), (0.072, top + 0.038), (0.05, top + 0.05), (0.046, top + 0.056)], 3), 40, COPPER, at=(0, y0, 0),
          cols=[mix(old(0.85, 0), shade(COPPER, 1.12), min(1, i / 12)) for i in range(19)])
    lathe(s, [(0.043, top + 0.05), (0.043, top + 0.082), (0.06, top + 0.086), (0.062, top + 0.092), (0.05, top + 0.104), (0.026, top + 0.113), (0.0, top + 0.115)], 32, COPPER, at=(0, y0, 0),
          cols=[COPPER_D, old(0.5, 0), old(0.8, 0), COPPER, shade(COPPER, 1.1), shade(COPPER, 1.18), shade(COPPER, 1.2)])
    for k in range(10):
        a = math.tau * k / 10
        sphere(s, (math.cos(a) * 0.0432, y0 + top + 0.067, math.sin(a) * 0.0432), 0.0052, hexc('#1d1512'), 8, squash=(0.4 + 0.6 * abs(math.sin(a)), 1, 0.4 + 0.6 * abs(math.cos(a))))
    # a dent on one side of the hood, mended with a patch and four rivets
    q = v3(-0.062, top + 0.031, 0.062)
    M = rot_y(-math.pi / 4) @ rot_x(-0.95)
    box(s, q + UP * (y0 + 0.006), (0.017, 0.013, 0.0012), old(0.45, 0), M=M)
    for u in (-0.013, 0.013):
        for v in (-0.009, 0.009):
            sphere(s, q + UP * (y0 + 0.006) + M @ v3(u, v, 0.0014), 0.0017, BRASS, 6)
    # the bail
    hub, R, H = y0 + top + 0.014, 0.106, 0.142
    for e in (-1, 1):
        sphere(s, (e * 0.103, hub, 0), 0.0075, BRASS, 10, squash=(0.7, 1, 1))
    arc = [v3(math.cos(a) * R, hub + math.sin(a) ** 0.8 * H if math.sin(a) > 0 else hub, 0) for a in np.linspace(math.pi, 0, 27)]
    tube(s, arc, [0.0036] * 27, 9, [BRASS] * 27, [(0, 0)] * 27)
    for k in range(13):          # cord where the hand goes
        a = math.pi / 2 + (k - 6) * 0.082
        p = v3(math.cos(a) * R, hub + math.sin(a) ** 0.8 * H, 0)
        torus(s, p, 0.0045, 0.0033, shade(ROPE, 0.62 + 0.1 * (k % 2)), 10, 6, M=rot_z(a))
    out(emit, name, solid=s, glow=g)
    return hub + H


# ------------------------------------------------------------------ the children's secret
def scallop(mb, at, r, col, M):
    """A fan of eleven ribs with two ears."""
    def P(u, v):
        a = (u - 0.5) * 2.5
        k = math.sin(math.pi * v * 0.5) ** 0.75
        rib = abs(math.cos(u * math.pi * 11))
        rr = r * k * (1 + 0.035 * rib * v)
        return v3(math.sin(a) * rr, 0.24 * r * math.sin(math.pi * min(1, v * 0.96 + 0.04)) + 0.03 * r * rib * v, math.cos(a) * rr - r * 0.45)
    ids, nu, nv = [], 44, 7
    for j in range(nv + 1):
        row = []
        for i in range(nu + 1):
            u, v = i / nu, j / nv
            p = P(u, v)
            e = 0.004
            du, dv = P(min(1, u + e), v) - P(max(0, u - e), v), P(u, min(1, v + e)) - P(u, max(0, v - e))
            n = np.cross(dv, du)
            n = norm(n) if np.linalg.norm(n) > 1e-12 else UP
            if n[1] < 0:
                n = -n
            band = 0.86 + 0.14 * math.cos(v * 17) + 0.1 * abs(math.cos(u * math.pi * 11))
            row.append(mb.add(np.array(at) + M @ p, M @ n, shade(mix(col, (1, 0.95, 0.88), 0.5 * (1 - v)), band)))
        ids.append(row)
    for j in range(nv):
        for i in range(nu):
            mb.quad(ids[j][i], ids[j + 1][i], ids[j + 1][i + 1], ids[j][i + 1])
    for e in (-1, 1):
        box(mb, np.array(at) + M @ v3(e * r * 0.2, 0.05 * r, -r * 0.46), (r * 0.2, r * 0.035, r * 0.1), shade(col, 1.05), M=M @ rot_y(e * 0.25))


def shell_ring(emit):
    """Shells laid in a ring in the sand, and two sticks crossed in the middle (taleCross): here, and nowhere else."""
    s, w = MB(), MB()
    rng = random.Random(12)
    tones = ['#e2705c', '#f3e3cf', '#c85f6c', '#f6ead8', '#a8667e', '#e89058']
    for i in range(13):
        a = math.tau * i / 13 + rng.uniform(-0.05, 0.05)
        r, R = rng.uniform(0.056, 0.074), 0.42 + rng.uniform(-0.02, 0.02)
        M = rot_y(-a + math.pi / 2 + rng.uniform(-0.35, 0.35)) @ rot_x(rng.uniform(-0.12, 0.1)) @ rot_z(rng.uniform(-0.12, 0.12))
        scallop(s, (math.cos(a) * R, 0.004, math.sin(a) * R), r, hexc(tones[i % 6]), M)
    for i, a in enumerate((0.72, -0.86)):
        d = v3(math.cos(a), 0, math.sin(a))
        n = v3(-d[2], 0, d[0])
        q = [d * t * 0.29 + n * 0.012 * math.sin(t * 5 + i) + UP * (0.016 + 0.016 * i + 0.006 * math.cos(t * 3)) for t in np.linspace(-1, 1, 9)]
        tube(w, q, [0.009, 0.0125, 0.0135, 0.013, 0.014, 0.012, 0.0125, 0.0105, 0.007], 9, [mix(hexc('#a89680'), hexc('#cdbfa9'), k % 3 / 2) for k in range(9)], [(0, 0)] * 9)
        tube(w, [q[6], q[6] + d * 0.03 + n * 0.035 + UP * 0.012], [0.0055, 0.0028], 7, [hexc('#b8a890')] * 2, [(0, 0)] * 2)
    out(emit, 'taleRing', solid=s)
    out(emit, 'taleCross', tri_planks=w)


def bottle(emit):
    """A lemonade bottle of sea-green glass, corked, a roll of paper in it, tied with a red thread. Lies along Z."""
    s = MB()
    glass, light = hexc('#5fa892'), hexc('#c4ead9')
    prof = smooth([(0.0, 0.0), (0.03, 0.0), (0.036, 0.006), (0.0365, 0.03), (0.0365, 0.12), (0.034, 0.142), (0.02, 0.17), (0.0135, 0.187), (0.0128, 0.215)], 3) + [(0.0128, 0.2155), (0.0162, 0.217), (0.0168, 0.226), (0.0155, 0.2285), (0.0118, 0.229)]
    cols = [mix(glass, light, 0.5 * max(0, math.cos((q[1] - 0.075) * 21)) if 0.012 < q[1] < 0.15 else 0.12) for q in prof]
    lay = rot_x(math.pi / 2)
    lathe(s, prof, 32, glass, at=(0, 0.036, -0.11), cols=cols, M=lay)
    # what can be seen of the paper through the glass: a paler, straight-edged shadow
    for a in np.linspace(-0.62, 0.62, 5):
        box(s, (math.sin(a) * 0.0362, 0.036 + math.cos(a) * 0.0362, -0.035), (0.0058, 0.0006, 0.052), mix(PAPER, glass, 0.28 + 0.1 * abs(a)), M=rot_z(-a))
    lathe(s, [(0.0108, 0.0), (0.0122, 0.012), (0.0118, 0.02), (0.0, 0.021)], 18, hexc('#b98d5c'), at=(0, 0.036, 0.117), M=lay, cols=[hexc('#9a7146'), hexc('#c79c6a'), hexc('#b98d5c'), hexc('#a87f50')])
    for z in (0.088, 0.0915, 0.095):
        torus(s, (0, 0.036, z), 0.0138, 0.0016, hexc('#c9423a'), 22, 6, M=lay)
    tube(s, [v3(0.013, 0.036, 0.0915), v3(0.026, 0.028, 0.096), v3(0.036, 0.012, 0.086), v3(0.047, 0.004, 0.09)], [0.0014] * 4, 6, [hexc('#c9423a')] * 4, [(0, 0)] * 4)
    # sand that has stuck to it
    rng = random.Random(5)
    for _ in range(46):
        a, z = rng.uniform(1.7, 4.6), rng.uniform(-0.1, 0.03)
        sphere(s, (math.sin(a) * 0.0366, 0.036 + math.cos(a) * 0.0366, z), rng.uniform(0.0009, 0.0021), hexc('#dcc596'), 4)
    out(emit, 'taleBottle', solid=s)


# ------------------------------------------------------------------ 小棠's drink
def pineapple(emit):
    """The drink that is going to be called 三天: served in the pineapple itself, with mint, a straw and a paper parasol.
    Held in both hands or in one: origin in the middle of its height."""
    s, c = MB(), MB()
    H, R = 0.15, 0.052
    y0 = -0.075
    skin, eye, sprout = hexc('#d39335'), hexc('#8f5a24'), hexc('#7f8f3a')

    def r_at(t):
        return R * (0.72 + 0.34 * math.sin(math.pi * (0.12 + 0.76 * t)))
    # the skin: lozenges in two spirals, each with a dark eye and a small green spike
    rows, n = 9, 14
    nu, nv = n * 8, rows * 8
    ids = []
    for j in range(nv + 1):
        t, row = j / nv, []
        for i in range(nu):
            a = math.tau * i / nu
            p, q = (a / math.tau * n + t * rows), (a / math.tau * n - t * rows)
            d = min(abs((p + 0.5) % 1 - 0.5), abs((q + 0.5) % 1 - 0.5)) * 2          # 0 in the seams, 1 in the middle of a lozenge
            bump = 0.0042 * min(1, d * 1.7) ** 0.7
            r = r_at(t) + bump
            col = mix(eye, skin, min(1, d * 2.6))
            col = mix(col, sprout, 0.45 * max(0, 0.55 - t))
            row.append(s.add(v3(math.cos(a) * r, y0 + t * H, math.sin(a) * r), norm(v3(math.cos(a), 0.25 * (t - 0.5) * -1, math.sin(a))), col))
        ids.append(row)
    for j in range(nv):
        for i in range(nu):
            k = (i + 1) % nu
            s.quad(ids[j][i], ids[j + 1][i], ids[j + 1][k], ids[j][k])
    for j in range(1, rows * 2):
        t = j / (rows * 2)
        for i in range(n):
            a = math.tau * (i + (0.5 if j % 2 else 0.0)) / n
            r = r_at(t) + 0.0035
            d = v3(math.cos(a), 0, math.sin(a))
            cone(s, d * r + UP * (y0 + t * H - 0.002), d * (r + 0.0035) + UP * (y0 + t * H + 0.005), 0.0021, 5, hexc('#9a7a3a'), hexc('#5c4526'))
    lathe(s, [(0.0, y0 + 0.001), (0.03, y0), (r_at(0) + 0.001, y0 + 0.003)], 28, shade(skin, 0.6))
    # the cut: a yellow rim, the juice with its foam, ice
    top = y0 + H
    Rt = r_at(1)
    lathe(s, [(Rt + 0.0035, top - 0.001), (Rt + 0.001, top + 0.0012), (Rt - 0.009, top + 0.001), (Rt - 0.0105, top - 0.004), (Rt - 0.011, top - 0.012)], 48, hexc('#ffd457'), cols=[hexc('#b98a34'), hexc('#ffe07a'), hexc('#ffd043'), hexc('#f2b52e'), hexc('#d99a28')])
    lathe(s, [(Rt - 0.0105, top - 0.0065), (Rt - 0.013, top - 0.0058), (0.018, top - 0.0062), (0.0, top - 0.006)], 40, hexc('#fff0b0'), cols=[hexc('#fffbe6'), hexc('#fff3c4'), hexc('#ffe48f'), hexc('#ffe99e')])
    rng = random.Random(8)
    for i in range(16):
        a, r = rng.uniform(0, math.tau), rng.uniform(0.024, Rt - 0.0125)
        sphere(s, (math.cos(a) * r, top - 0.0056, math.sin(a) * r), rng.uniform(0.0008, 0.0019), hexc('#fffdf0'), 6)
    for x, z, a in ((0.011, 0.016, 0.4), (-0.018, 0.007, 1.1)):
        box(s, (x, top - 0.003, z), (0.0095, 0.0085, 0.0095), hexc('#e4f6f2'), M=rot_y(a) @ rot_x(0.35) @ rot_z(0.2), ch=0.0022)
    # mint: two pairs of leaves and a tip
    stem = v3(-0.012, top - 0.004, -0.016)
    for k, (a, l, lift) in enumerate(((0.2, 0.03, 0.35), (3.3, 0.031, 0.3), (1.8, 0.026, 0.7), (4.9, 0.027, 0.65), (0.9, 0.017, 1.15), (4.0, 0.016, 1.2))):
        base = stem + UP * (0.007 + 0.006 * (k // 2))
        M = rot_y(a) @ rot_z(lift)

        def leaf(u, v, base=base, M=M, l=l):
            w = math.sin(math.pi * min(1, u * 0.93 + 0.05)) ** 0.8 * l * 0.36
            saw = 1 + 0.07 * abs(math.sin(u * 26))
            x = (v - 0.5) * 2
            return base + M @ v3(u * l, 0.12 * l * math.sin(math.pi * u) + 0.0022 * abs(x) + 0.0011 * math.sin(u * 34) * abs(x), x * w * saw)
        for flip in (False, True):
            sheet(s, leaf, 12, 6, mix(hexc('#3f9a4c'), hexc('#8fd06a'), 0.16 * k), flip=flip)
    tube(s, [stem - UP * 0.004, stem + UP * 0.024], [0.0016, 0.0011], 6, [hexc('#4c8f45')] * 2, [(0, 0)] * 2)
    # the straw, striped, with a bend
    q = [v3(0.012, top - 0.012, -0.004), v3(0.02, top + 0.045, -0.008), v3(0.0222, top + 0.058, -0.009), v3(0.032, top + 0.067, -0.012), v3(0.05, top + 0.073, -0.018)]
    line, cs = smooth(q, 8), []
    for i in range(len(line)):
        cs.append(hexc('#f2f6f4') if (i // 2) % 2 else hexc('#ef6f61'))
    tube(s, [np.array(p) for p in line], [0.0033] * len(line), 10, cs, [(0, 0)] * len(line), cap=False)
    # a wedge of pineapple on the rim
    a = 0.9
    d = v3(math.cos(a), 0, math.sin(a))
    for k in range(3):
        box(s, d * (Rt + 0.003) + UP * (top + 0.007 + 0.0085 * k), (0.004, 0.0048, 0.015 - 0.004 * k), mix(hexc('#ffd457'), hexc('#ffe88f'), k / 2), M=rot_y(-a), ch=0.0014)
    # the parasol
    foot, tip = v3(-0.02, top - 0.006, 0.018), v3(-0.044, top + 0.062, 0.036)
    tube(s, [foot, tip], [0.0011, 0.0011], 6, [hexc('#d9b27a')] * 2, [(0, 0)] * 2)
    ax = norm(tip - foot)
    e1 = norm(np.cross(ax, v3(0, 0, 1)))
    e2 = np.cross(ax, e1)
    pr, seg = 0.036, 16
    apex = tip + ax * 0.0035
    ring = []
    for i in range(seg * 2):
        b = math.tau * i / (seg * 2)
        rr = pr * (1.0 if i % 2 == 0 else 0.955)
        ring.append(tip - ax * (0.0135 + (0.002 if i % 2 else 0)) + (e1 * math.cos(b) + e2 * math.sin(b)) * rr)
    for i in range(seg * 2):
        j = (i + 1) % (seg * 2)
        col = hexc('#2fb3b0') if (i // 4) % 2 else hexc('#fff3d8')
        nn = norm(np.cross(ring[j] - apex, ring[i] - apex))
        if np.dot(nn, ax) < 0:
            nn = -nn
        for sg in (1, -1):
            f = [c.add(apex, nn * sg, col), c.add(ring[i], nn * sg, shade(col, 0.92 if i % 2 else 1.04)), c.add(ring[j], nn * sg, shade(col, 1.04 if i % 2 else 0.92))]
            c.tri(f[0], f[1], f[2]) if sg > 0 else c.tri(f[0], f[2], f[1])
    sphere(s, apex + ax * 0.001, 0.0021, hexc('#ef6f61'), 8)
    out(emit, 'taleDrink', solid=s, solid_b=c)


# ------------------------------------------------------------------ 阿音's sheet, and the board at the café
def music(emit):
    """A sheet of music paper folded once, written by hand. Held at its lower edge in the left fist."""
    s = MB()
    W, H = 0.15, 0.205

    def at(x, y):
        return v3(x, y + 0.028, 0.012 + 0.018 * math.cos((x / W) * 2.6) - 0.05 * (y / H) ** 2 - 0.004 * abs(y - H * 0.5) / H)
    for flip in (False, True):
        sheet(s, lambda u, v: at((u - 0.5) * W, v * H) + v3(0, 0, -0.0004 if flip else 0.0004), 12, 14, shade(PAPER, 0.96 if flip else 1.03), flip=flip)
    rng = random.Random(3)

    def line(p, q, r, n=8, col=INK):
        pts = [at(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n) + v3(0, 0, 0.0009) for k in range(n + 1)]
        tube(s, pts, [r] * (n + 1), 4, [col] * (n + 1), [(0, 0)] * (n + 1))
    for st in range(5):
        y = H - 0.036 - st * 0.034
        for k in range(5):
            line((-W * 0.44, y - k * 0.0036), (W * 0.44, y - k * 0.0036), 0.00032, 10, hexc('#8d86a0'))
        x = -W * 0.36
        while x < W * 0.42:
            k = rng.choice([0, 1, 1.5, 2, 2.5, 3, 3.5])
            yy = y - k * 0.0036
            sphere(s, at(x, yy) + v3(0, 0, 0.0012), 0.0022, INK, 6, squash=(1.15, 0.85, 0.4))
            line((x + 0.0021, yy), (x + 0.0021, yy + 0.012), 0.0004, 2)
            x += rng.choice([0.0095, 0.012, 0.0155])
    line((-0.03, H - 0.014), (0.03, H - 0.013), 0.0011, 6)
    line((-0.02, H - 0.0185), (0.024, H - 0.018), 0.0006, 6)
    out(emit, 'taleSheet', solid=s)


def board(emit):
    """A small slate on its own feet for the counter of the café: 0.34 wide, leaning back a little. The writing lies on it (Latte.ts)."""
    w, s = MB(), MB()
    lean = 0.2
    M = rot_x(-lean)
    c = v3(0, 0.135, 0)
    box(s, c, (0.146, 0.1, 0.004), hexc('#2c3430'), M=M)
    for e in (-1, 1):
        box(w, c + M @ v3(e * 0.156, 0, 0), (0.0125, 0.1225, 0.0105), WARM, M=M, ch=0.003)
        box(w, c + M @ v3(0, e * 0.11, 0), (0.1435, 0.0125, 0.009), WARM, M=M, ch=0.003)
        for f in (-1, 1):
            sphere(s, c + M @ v3(e * 0.156, f * 0.11, 0.0105), 0.0026, BRASS, 8)
        tube(w, [c + M @ v3(e * 0.12, 0.07, -0.012), v3(e * 0.12, 0.006, -0.105)], [0.006, 0.0055], 8, [WARM] * 2, [(0, 0)] * 2)
    # the ledge with a stump of chalk and the rag
    box(w, c + M @ v3(0, -0.1235, 0.022), (0.168, 0.0045, 0.018), WARM, M=M, ch=0.0015)
    tube(s, [c + M @ v3(0.05, -0.1145, 0.024), c + M @ v3(0.082, -0.1145, 0.028)], [0.0042, 0.0042], 10, [hexc('#f6f3ea')] * 2, [(0, 0)] * 2)
    tube(s, [c + M @ v3(0.092, -0.115, 0.02), c + M @ v3(0.106, -0.115, 0.026)], [0.004, 0.0036], 10, [hexc('#f2a59b')] * 2, [(0, 0)] * 2)
    # a coffee cup in chalk stands beside it: beans, really, five of them
    rng = random.Random(9)
    for k in range(5):
        p = v3(0.12 + 0.012 * (k % 3) - 0.005, 0.0045, 0.06 + 0.011 * (k // 3) + 0.004 * (k % 2))
        Q = rot_y(rng.uniform(0, 3))
        sphere(s, p, 0.0062, hexc('#4a2c1a'), 10, squash=(0.72, 0.62, 1.0))
        box(s, p + UP * 0.0038, (0.0005, 0.0004, 0.0046), hexc('#2a170d'), M=Q @ rot_x(0))
    out(emit, 'taleBoard', solid=s, tri_planks=w)


def build_tales(emit):
    # in the hand it hangs from its bail; at home it stands on its foot
    top = mast_lamp(emit, 'taleLampUp', 0.0)
    mast_lamp(emit, 'taleLamp', -top)
    print('  bail at', round(top, 4))
    shell_ring(emit)
    bottle(emit)
    pineapple(emit)
    music(emit)
    board(emit)
