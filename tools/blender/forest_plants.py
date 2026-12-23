"""Plants of the western rainforest: flowering trees, bamboo, tree ferns, meadow flowers, the flower arch.
They go into public/models/forest.glb and are placed by src/world/West.ts through world/Vegetation.ts.

Leaf cards use the 3 x 3 cells of blossom.webp (tools/textures/make_blossom_atlas.py). Leaf uv of `frond` parts: see scenery_plants.py.
"""
import math
import random

import numpy as np
from kit import MB, UP, cylinder, fnoise, hexc, mix, norm, rot_axis, shade, tube, v3
from scenery_plants import banana_leaf, palm_frond

FLAME, GOLD, VIOLET, PINK, FEATHER, BAMBOO, FRANGIPANI, VINE, BOUGAIN = range(9)
WHITE = (1.0, 1.0, 1.0)
CELL = 682 / 2048


def card(leaf, root, stem, face, size, col, cell, wind, flip, rows, cup, d, tip=0.25):
    """One twig card: attached at `root`, growing along `stem`, seen from `face`."""
    side = np.cross(stem, face)
    m = 0.006
    u0, v0 = (cell % 3) * CELL + m, 1 - (cell // 3 + 1) * CELL + m
    s = CELL - 2 * m
    prev = None
    for i in range(rows):
        t = i / (rows - 1)
        c = root + stem * size * t + face * size * cup * math.sin(t * math.pi) - d * size * 0.1 * t * t
        w = (wind[0] + tip * t, wind[1])
        ua, ub = (s, 0.0) if flip else (0.0, s)
        k = shade(col, 0.84 + 0.22 * t)
        cur = (leaf.add(c - side * size * 0.5, face, k, (u0 + ua, v0 + s * t), w), leaf.add(c + side * size * 0.5, face, k, (u0 + ub, v0 + s * t), w))
        if prev:
            leaf.quad(prev[0], prev[1], cur[1], cur[0])
        prev = cur


def filling(c, r3, count, phase):
    """Where the twigs inside a crown grow, as (root, stem, face, height in the crown, random 0..1, random 0..1): they lie across
    its middle, so that no hole goes right through it. Never put a dark ball there instead: it shows as a ball from close by."""
    rng = random.Random(int(phase * 1e6))                    # its own dice: the outer twigs stay where they are
    for k in range(count):
        a, q = k * 2.39996 + rng.uniform(-0.4, 0.4), 0.62 * math.sqrt((k + 0.5) / count)
        y = rng.uniform(-0.35, 0.3)
        out = v3(math.cos(a), 0, math.sin(a))
        stem = norm(rot_axis(UP, rng.uniform(-1.3, 1.3)) @ out + UP * rng.uniform(-0.35, 0.35))
        face = norm(UP + out * 0.35 - stem * float(np.dot(UP + out * 0.35, stem)))
        yield c + v3(math.cos(a) * r3[0] * q, r3[1] * y, math.sin(a) * r3[2] * q), stem, face, 0.5 + y * 0.5, rng.random(), rng.random()


def lobe(leaf, rng, c, radii, size, count, lo, hi, cells, phase, lod, up=0.25, under=0.6, fill=0.3):
    """A crown lobe of overlapping twig cards that lean outwards like shingles, with shaded ones (`fill` of the count) inside."""
    r3 = np.array(radii, dtype=float)
    for root, stem, face, h, a, b in filling(c, r3, max(3, round(count * fill)) if fill else 0, phase):
        before, s = len(leaf.n), size * (1.0 + 0.3 * a)
        card(leaf, root - stem * s * 0.5, stem, face, s, shade(mix(lo, hi, 0.3 * b), 0.62 + 0.14 * a), cells[int(b * len(cells))], (0.35, phase), a < 0.5, 2, 0.14, UP)
        n = norm(UP * 0.8 + (root - c) / r3 * 0.5)
        for i in range(before, len(leaf.n)):
            leaf.n[i] = tuple(float(q) for q in n)
    for k in range(count):
        y = 1 - 2 * (k + 0.5) / count
        if y < -0.55 and rng.random() < under:
            continue
        r, ph = math.sqrt(max(0, 1 - y * y)), k * 2.39996 + rng.uniform(-0.3, 0.3)
        d = norm(v3(r * math.cos(ph), y, r * math.sin(ph)))
        p = c + d * r3 * (0.8 + 0.22 * fnoise(d * 1.7 + c * 0.3, 1.0, 2))
        tang = UP - d * float(np.dot(UP, d))
        tang = norm(tang) if np.linalg.norm(tang) > 0.05 else v3(1, 0, 0)
        if d[1] < -0.1 and rng.random() < 0.7:
            tang = -tang
        tang = rot_axis(d, rng.uniform(-1.2, 1.2)) @ tang
        stem = norm(tang * 0.85 + d * rng.uniform(0.35, 0.7) + UP * 0.1)
        face = norm(d - stem * float(np.dot(d, stem)))
        s = size * rng.uniform(0.85, 1.25)
        h = max(0.0, min(1.0, (p[1] - (c[1] - r3[1])) / (2 * r3[1])))
        col = shade(mix(lo, hi, max(0.0, min(1.0, h + rng.uniform(-0.25, 0.25)))), 0.84 + 0.3 * h + rng.uniform(-0.07, 0.07))
        before = len(leaf.n)
        cell = rng.choice(cells)
        s *= 0.62 if cell == FEATHER else 1.0                  # a fan of feather leaves as wide as a spray of blossom looks like the leaf of a banana
        card(leaf, p - stem * s * 0.1, stem, face, s, col, cell, (0.4 + 0.4 * h, phase + rng.uniform(-0.15, 0.15)), rng.random() < 0.5, 3 if lod == 0 else 2, 0.14, d)
        n = norm(d * 0.75 + face * 0.25 + UP * up)            # lit as part of the crown, not as a flat card
        for i in range(before, len(leaf.n)):
            leaf.n[i] = tuple(float(q) for q in n)


def limb(bark, rng, a, b, r0, r1, sides, col, w0, w1, bend, segs, sag=0.0):
    pts, L = [], float(np.linalg.norm(b - a))
    perp = norm(np.cross(b - a, v3(rng.gauss(0, 1), rng.gauss(0, 0.4), rng.gauss(0, 1))))
    for i in range(segs + 1):
        t = i / segs
        pts.append(a + (b - a) * t + perp * math.sin(t * math.pi) * bend * L + UP * math.sin(t * math.pi) * sag * L)
    tube(bark, pts, [r0 + (r1 - r0) * i / segs for i in range(segs + 1)], sides, [shade(col, 0.85 + 0.25 * i / segs) for i in range(segs + 1)],
         [(w0 + (w1 - w0) * i / segs, 0.0) for i in range(segs + 1)], cap=True)
    return pts


def blossom_tree(emit, name, seed, fork, trunk_r, lobes, size, density, lo, hi, cells, bark_col, stems=1, twigs=3, sag=0.1):
    """fork: height where the trunk divides; lobes: (x, y, z, rx, ry, rz), y in metres."""
    for lod in (0, 1):
        rng = random.Random(seed)
        bark, leaf = MB(), MB()
        sides, n = (10, 7) if lod == 0 else (5, 3)
        tops = []
        for q in range(stems):
            a = q * math.tau / stems + rng.uniform(-0.4, 0.4)
            out = 0.0 if stems == 1 else trunk_r * 1.1
            foot, lean = v3(math.cos(a) * out, 0, math.sin(a) * out), rng.uniform(0.05, 0.12) if stems == 1 else 0.24
            pts, rad, col, wnd = [], [], [], []
            for i in range(n + 1):
                t = i / n
                pts.append(foot + v3(math.cos(a) * lean * fork * t * t + 0.07 * math.sin(t * 6 + seed), -0.5 + (fork + 0.5) * t, math.sin(a) * lean * fork * t * t + 0.07 * math.cos(t * 5 + seed)))
                rad.append(trunk_r * (1 - 0.35 * t) * (1 + 0.9 * max(0, 1 - t * 4) ** 2)); col.append(shade(bark_col, 0.74 + 0.3 * t)); wnd.append((0.12 * t * t, 0.0))
            pts.insert(0, pts[0] - UP * 3); rad.insert(0, rad[0]); col.insert(0, col[0]); wnd.insert(0, (0, 0))
            tube(bark, pts, rad, sides, col, wnd, cap=True)
            tops.append((pts[-1], rad[-1], a))
        for bi, (x, y, z, rx, ry, rz) in enumerate(lobes):
            c, phase = v3(x, y, z), rng.random()
            top, tr, _ = min(tops, key=lambda e: abs((e[2] - math.atan2(z, x) + math.pi) % math.tau - math.pi)) if stems > 1 else tops[0]
            arm = limb(bark, rng, top - UP * 0.12, c - UP * ry * 0.45, tr * 0.62, trunk_r * 0.16, 7 if lod == 0 else 4, bark_col, 0.12, 0.35, 0.1, 5 if lod == 0 else 2, sag)
            if lod == 0:
                for k in range(twigs):
                    a = k * math.tau / twigs + rng.uniform(-0.5, 0.5)
                    limb(bark, rng, arm[3], c + v3(math.cos(a) * rx * 0.72, ry * rng.uniform(-0.25, 0.3), math.sin(a) * rz * 0.72), trunk_r * 0.2, trunk_r * 0.07, 5, bark_col, 0.3, 0.55, 0.08, 3, 0.05)
            cnt = int(density * (rx * rx + ry * ry + rz * rz) / (size * size) * (1.0 if lod == 0 else 0.24))
            lobe(leaf, rng, c, (rx, ry, rz), size * (1.0 if lod == 0 else 1.65), cnt, lo, hi, cells, phase, lod)
        emit(name, 'bark', lod, bark); emit(name, 'leaf', lod, leaf)


def ring(n, r, y, size, turn=0.0, wob=0.0, seed=1):
    rng = random.Random(seed)
    out = []
    for k in range(n):
        a = turn + k * math.tau / n + rng.uniform(-0.15, 0.15)
        f = 1 + rng.uniform(-wob, wob)
        out.append((math.cos(a) * r * f, y * (1 + rng.uniform(-0.05, 0.05)), math.sin(a) * r * f, size[0] * f, size[1], size[0] * f))
    return out


# ------------------------------------------------------------------ bamboo
def bamboo(emit, name, seed, culms, spread, height):
    for lod in (0, 1):
        rng = random.Random(seed)
        bark, leaf = MB(), MB()
        for q in range(culms):
            a, r = q * 2.39996, spread * math.sqrt((q + 0.4) / culms)
            foot = v3(math.cos(a) * r, 0, math.sin(a) * r)
            H, R = height * rng.uniform(0.72, 1.1), rng.uniform(0.042, 0.066)
            lean, da = rng.uniform(0.05, 0.13) + 0.1 * r / spread, a + rng.uniform(-0.6, 0.6)
            out = v3(math.cos(da), 0, math.sin(da))
            at = lambda t: foot + out * (H * (lean * t + 0.3 * t ** 3.4)) + UP * (H * (t - 0.13 * t ** 4) - 0.35 * (1 - t))
            tone = mix(hexc('#6f9a35'), hexc('#a8ae4a'), rng.random() ** 1.6)
            nodes = int(H / 0.42) if lod == 0 else 4
            pts, rad, col, wnd = [], [], [], []
            for i in range(nodes + 1):
                t = i / nodes
                R1 = R * (1 - 0.72 * t ** 1.5)
                c = shade(mix(tone, hexc('#c3c766'), 0.35 * t), 0.82 + 0.22 * t)
                w = (0.45 * t * t, 0.13 * q)
                if lod == 0 and 0 < i < nodes:         # a joint: the pale bloom under it, the raised dark ring, green again
                    for dt, f, cc in ((-0.05, 1.0, mix(c, hexc('#dfe6c0'), 0.4)), (0.0, 1.22, shade(c, 0.55)), (0.03, 1.0, c)):
                        pts.append(at(t + dt / H)); rad.append(R1 * f); col.append(cc); wnd.append(w)
                else:
                    pts.append(at(t)); rad.append(R1); col.append(c); wnd.append(w)
            tube(bark, pts, rad, 6 if lod == 0 else 3, col, wnd, cap=lod == 0)
            sprays = 15 if lod == 0 else 5
            for k in range(sprays):
                t = 0.36 + 0.64 * (k + rng.random()) / sprays
                b = k * 2.39996 + rng.uniform(-0.5, 0.5)
                d = v3(math.cos(b), 0, math.sin(b))
                stem = norm(d + out * 0.5 * t + UP * rng.uniform(-0.25, 0.35))
                face = norm(UP * 0.9 + d * 0.3 - stem * float(np.dot(UP * 0.9 + d * 0.3, stem)))
                s = (1.25 + 0.5 * math.sin(math.pi * t)) * rng.uniform(0.8, 1.2) * (1 if lod == 0 else 1.75)
                before = len(leaf.n)
                card(leaf, at(t) - stem * 0.05, stem, face, s, shade(mix(hexc('#c9d6a0'), WHITE, t), rng.uniform(0.82, 1.1)), BAMBOO, (0.45 * t * t + 0.12, 0.13 * q + rng.random() * 0.2), rng.random() < 0.5,
                     3 if lod == 0 else 2, 0.12, UP, 0.35)
                for i in range(before, len(leaf.n)):
                    leaf.n[i] = tuple(float(v) for v in norm(d * 0.5 + UP * 0.8))
        emit(name, 'bark', lod, bark); emit(name, 'leaf', lod, leaf)


# ------------------------------------------------------------------ tree fern, traveller's palm, heliconia
def tree_fern(emit, name, seed, H):
    deep, mid, light = hexc('#2f6b2a'), hexc('#4c9434'), hexc('#8cc04a')
    for lod in (0, 1):
        rng = random.Random(seed)
        bark, fr = MB(), MB()
        n = 16 if lod == 0 else 4
        lean = rng.uniform(0.1, 0.3)
        pts = [v3(lean * (i / n) ** 2 * H * 0.5, -0.5 + (H + 0.5) * i / n, 0.05 * math.sin(i)) for i in range(n + 1)]
        sh = lambda i, j: shade(mix(hexc('#3f2d1f'), hexc('#7a5a3c'), 0.5 + 0.5 * fnoise(v3(j * 1.7, i * 0.9, seed), 1.0, 2)), 0.9 + 0.3 * ((i + j) % 2))
        tube(bark, pts, [(0.2 - 0.07 * i / n + 0.12 * max(0, 1 - i / n * 4)) * (1 + 0.09 * (i % 2)) for i in range(n + 1)], 9 if lod == 0 else 5, sh, [(0.1 * (i / n) ** 2, 0) for i in range(n + 1)], cap=True)
        top = pts[-1]
        fronds = 15 if lod == 0 else 9
        for k in range(fronds):
            t = k / (fronds - 1)
            palm_frond(fr, rng, top - UP * 0.05, k * 2.39996 + rng.uniform(-0.2, 0.2), math.radians(62 - 58 * t), rng.uniform(2.2, 2.7) * (0.85 + 0.15 * t), 17 if lod == 0 else 6, math.radians(62 + 26 * t), 0.62,
                       mix(deep, mid, 0.6 - 0.4 * t), mix(mid, light, 0.8 - 0.5 * t), 0.15 if lod == 0 else 0.4, rng.random(), wbase=0.12, rib_sides=4 if lod == 0 else 3, rib_pts=8 if lod == 0 else 4, fold=0.12, hang=0.2)
        if lod == 0:
            for k in range(3):           # young fronds still rolled up like a violin's scroll
                a = k * 2.1 + 0.4
                d = v3(math.cos(a), 0, math.sin(a))
                c = top + UP * (0.62 + 0.1 * k) + d * 0.12
                sp = [top, top + UP * 0.3 + d * 0.02] + [c + d * (0.1 * (1 - i / 11) * math.cos(-2.4 + i * 0.75)) + UP * (0.1 * (1 - i / 11) * math.sin(-2.4 + i * 0.75)) for i in range(10)]
                tube(fr, sp, [0.03, 0.028] + [0.026 - 0.0016 * i for i in range(10)], 5, [mix(hexc('#7d6a38'), light, i / 11) for i in range(12)], [(0.12, 0.0)] * 12, cap=True)
        emit(name, 'bark', lod, bark); emit(name, 'frond', lod, fr)


def traveller(emit, name, seed):
    for lod in (0, 1):
        rng = random.Random(seed)
        bark, fr = MB(), MB()
        H = 1.9
        n = 10 if lod == 0 else 3
        tube(bark, [v3(0, -0.5 + (H + 0.5) * i / n, 0) for i in range(n + 1)], [(0.23 - 0.03 * i / n) * (1 + 0.07 * (i % 2)) for i in range(n + 1)], 10 if lod == 0 else 5,
             [shade(mix(hexc('#7d6b52'), hexc('#8f9a5a'), i / n), 0.85 + 0.2 * (i % 2)) for i in range(n + 1)], [(0.04 * i / n, 0) for i in range(n + 1)], cap=True)
        leaves = 17 if lod == 0 else 11
        for k in range(leaves):
            f = k / (leaves - 1) * 2 - 1                 # -1 .. 1 across the fan
            e = math.radians(90 - 76 * abs(f))
            base = v3(f * 0.24, H - 0.1 + 0.5 * (1 - abs(f)), 0.035 * (-1) ** k)
            banana_leaf(fr, rng, base, (0 if f >= 0 else math.pi) + rng.uniform(-0.07, 0.07), e, rng.uniform(4.2, 4.8) * (1 - 0.12 * abs(f)), rng.uniform(0.62, 0.74), math.radians(12 + 30 * abs(f)),
                        tear=0.22 if lod == 0 else 0.0, col=mix(hexc('#3f8a34'), hexc('#7ab43c'), rng.random() * 0.8 * (1 - 0.4 * abs(f))), phase=0.1 * k, wbase=0.05, n=20 if lod == 0 else 6, petiole=0.5)
        emit(name, 'bark', lod, bark); emit(name, 'frond', lod, fr)


def heliconia(emit, name, seed):
    red, tip = hexc('#e23322'), hexc('#ffc62e')
    for lod in (0, 1):
        rng = random.Random(seed)
        fr = MB()
        for k in range(8 if lod == 0 else 5):
            a = k * 2.39996
            banana_leaf(fr, rng, v3(math.cos(a) * 0.12, -0.05, math.sin(a) * 0.12), a, math.radians(rng.uniform(62, 80)), rng.uniform(1.5, 2.1), rng.uniform(0.3, 0.38), math.radians(rng.uniform(35, 60)), tear=0.04 if lod == 0 else 0,
                        col=mix(hexc('#3a8433'), hexc('#74b53f'), rng.random()), phase=rng.random(), wbase=0.05, n=12 if lod == 0 else 5, petiole=0.36)
        for k in range(4 if lod == 0 else 3):
            a = k * 1.7 + 0.8
            d = v3(math.cos(a), 0, math.sin(a)); sd = v3(-d[2], 0, d[0])
            b0 = d * 0.16
            H = rng.uniform(1.15, 1.6)
            tube(fr, [b0, b0 + UP * H * 0.6 + d * 0.06, b0 + UP * H + d * 0.16], [0.016, 0.014, 0.01], 4 if lod == 0 else 3, [hexc('#7fa040'), hexc('#a0a040'), red], [(0, 0), (0.1, 0.2), (0.2, 0.2)], cap=True)
            for j in range(7 if lod == 0 else 3):
                f = j / 6 if lod == 0 else j / 2
                s = 1 if j % 2 else -1
                p = b0 + UP * (H * (0.62 + 0.4 * f)) + d * (0.06 + 0.1 * f)
                L = 0.26 * (1 - 0.45 * f)
                o = norm(sd * s + UP * 0.55)
                w = (0.2 + 0.1 * f, 0.2)
                # a boat-shaped bract: red, with a yellow lip
                x0 = fr.add(p - UP * 0.03, norm(d + UP), shade(red, 0.75), (-1, 0), w); x1 = fr.add(p + UP * 0.07, norm(d + UP), red, (-1, 0), w)
                m0 = fr.add(p + o * L * 0.5 - UP * 0.055 + d * 0.012, norm(d - UP * 0.3), red, (-1, 0), w); m1 = fr.add(p + o * L * 0.5 + UP * 0.04 + d * 0.03, d, tip, (-1, 0), w); m2 = fr.add(p + o * L * 0.5 + UP * 0.04 - d * 0.03, -d, tip, (-1, 0), w)
                e = fr.add(p + o * L + UP * 0.03, o, tip, (-1, 0), w)
                for tr in ((x0, m0, m1), (x0, m1, x1), (m0, e, m1), (x0, m2, m0), (x0, x1, m2), (m0, m2, e)):
                    fr.tri(*tr)
        emit(name, 'frond', lod, fr)


# ------------------------------------------------------------------ meadow flowers, in tufts about a metre across
def tuft(emit, name, seed, kind, stems, cols, H, R=0.55):
    for lod in (0, 1):
        rng = random.Random(seed)
        fr = MB()
        g0, g1 = hexc('#4f7d2c'), hexc('#86ad48')
        plain = (-1, 0)
        for q in range(stems):
            a, r = q * 2.39996 + rng.uniform(-0.3, 0.3), R * math.sqrt((q + 0.5) / stems)
            foot = v3(math.cos(a) * r, -0.04, math.sin(a) * r)
            h = H * rng.uniform(0.72, 1.12)
            d = norm(v3(math.cos(a) + rng.gauss(0, 0.6), 0, math.sin(a) + rng.gauss(0, 0.6)))
            top = foot + UP * h + d * h * rng.uniform(0.05, 0.2)
            face = norm(UP * rng.uniform(0.7, 1.3) + d * rng.uniform(0.2, 1.0))
            if q == 0:                   # one stands upright in the middle, at the full height: butterflies sit on it (game/play/Butterflies.ts)
                foot, h, face = v3(0, -0.04, 0), H, norm(UP + d * 0.15)
                top = v3(0, H, 0)
            ph = rng.random()
            w0, w1 = (0.02, ph), (0.5, ph)
            sd = v3(-d[2], 0, d[0])
            col = rng.choice(cols)
            t1 = norm(np.cross(face, v3(0.3, 0, 1))); t2 = np.cross(face, t1)
            if lod == 0:
                x = [fr.add(foot - sd * 0.007, d, g0, plain, w0), fr.add(foot + sd * 0.007, d, g0, plain, w0), fr.add(top + sd * 0.005, d, g1, plain, w1), fr.add(top - sd * 0.005, d, g1, plain, w1)]
                fr.quad(*x)
                for m in range(2):       # narrow leaves
                    b = rng.uniform(0, math.tau); o = v3(math.cos(b), 0, math.sin(b)); s2 = v3(-o[2], 0, o[0])
                    y = h * rng.uniform(0.05, 0.4); L = h * rng.uniform(0.35, 0.55); p = foot + (top - foot) * (y / h)
                    n = norm(UP + o * 0.3)
                    i0 = fr.add(p, n, g0, plain, (0.1, ph)); i1 = fr.add(p + o * L * 0.45 + UP * L * 0.45 + s2 * 0.018, n, g1, plain, (0.25, ph)); i2 = fr.add(p + o * L * 0.45 + UP * L * 0.45 - s2 * 0.018, n, g1, plain, (0.25, ph)); i3 = fr.add(p + o * L + UP * L * 0.4, n, g1, plain, (0.4, ph))
                    fr.tri(i0, i1, i2); fr.tri(i1, i3, i2)
            if kind == 'spike':          # lavender: whorls of florets up the stem
                rows = 6 if lod == 0 else 2
                ax = norm(top - foot)
                for m in range(rows):
                    f = m / max(1, rows - 1)
                    c = top - ax * h * 0.36 * (1 - f) if lod == 0 else top - ax * h * (0.27 - 0.17 * f)
                    s, tall = (0.032 * (1.1 - 0.6 * f), 0.03) if lod == 0 else (0.05, h * 0.13)
                    k0 = rng.uniform(0, 3)
                    cc = shade(col, 0.8 + 0.35 * f + rng.uniform(-0.08, 0.08))
                    for z in range(3 if lod == 0 else 2):
                        b = k0 + z * math.pi / (3 if lod == 0 else 2); o = v3(math.cos(b), 0, math.sin(b)) * s
                        fr.quad(fr.add(c - o - UP * tall * 0.4, norm(o + UP), shade(cc, 0.8), plain, w1), fr.add(c + o - UP * tall * 0.4, norm(-o + UP), shade(cc, 0.8), plain, w1), fr.add(c + o * 0.8 + UP * tall, UP, cc, plain, w1), fr.add(c - o * 0.8 + UP * tall, UP, cc, plain, w1))
                continue
            size, petals, cup, eye, eye_r = dict(poppy=(0.085, 5, 0.75, hexc('#2a2320'), 0.28), daisy=(0.062, 11, 0.06, hexc('#f4b81e'), 0.34), cosmos=(0.085, 8, 0.22, hexc('#f2c230'), 0.2), sun=(0.17, 15, 0.1, hexc('#4a2c16'), 0.46))[kind]
            size *= rng.uniform(0.85, 1.15)
            if lod == 1:
                petals = 4 if kind != 'sun' else 6
                size *= 1.1
            c = fr.add(top, face, shade(col, 0.72) if kind != 'poppy' else shade(col, 0.5), plain, w1)
            for k in range(petals):
                b = k * math.tau / petals + ph * 6
                hw = math.pi / petals * (1.12 if kind in ('poppy', 'cosmos') else 0.86)
                at = lambda ang, f, lift: top + (t1 * math.cos(ang) + t2 * math.sin(ang)) * size * f + face * size * lift
                cc = shade(col, rng.uniform(0.88, 1.08))
                n = norm(face + (t1 * math.cos(b) + t2 * math.sin(b)) * 0.25)
                p0 = fr.add(at(b - hw, 0.78, cup * 0.7), n, shade(cc, 0.92), plain, w1); p1 = fr.add(at(b + hw, 0.78, cup * 0.7), n, shade(cc, 0.86), plain, w1); p2 = fr.add(at(b, 1.0, cup), n, cc, plain, w1)
                fr.tri(c, p0, p1); fr.tri(p0, p2, p1)
            m = 6 if lod == 0 else 4
            e0 = fr.add(top + face * size * 0.17, face, shade(eye, 1.15), plain, w1)
            rim = [fr.add(top + (t1 * math.cos(k * math.tau / m) + t2 * math.sin(k * math.tau / m)) * size * eye_r + face * size * 0.07, face, eye, plain, w1) for k in range(m)]
            for k in range(m):
                fr.tri(e0, rim[k], rim[(k + 1) % m])
        emit(name, 'frond', lod, fr)


def flower_arch(emit):
    """An arch of bent branches over a path, grown over with bougainvillea. The path runs along z."""
    for lod in (0, 1):
        rng = random.Random(4)
        wood, leaf = MB(), MB()
        W, H = 1.75, 2.0
        line = lambda t: (v3(-W, -0.4 + (H + 0.4) * t / 0.3, 0) if t < 0.3 else v3(W, -0.4 + (H + 0.4) * (1 - t) / 0.3, 0) if t > 0.7 else v3(-W * math.cos((t - 0.3) / 0.4 * math.pi), H + 1.15 * math.sin((t - 0.3) / 0.4 * math.pi), 0))
        n = 22 if lod == 0 else 9
        for z in (-0.32, 0.32):
            tube(wood, [line(i / n) + v3(0.03 * math.sin(i * 1.7 + z), 0, z + 0.025 * math.cos(i * 2.1)) for i in range(n + 1)], [0.05] * (n + 1), 7 if lod == 0 else 4, [shade(hexc('#7c5f43'), 0.85 + 0.25 * (i % 2)) for i in range(n + 1)], [(0, 0)] * (n + 1), cap=True)
        if lod == 0:
            for i in range(1, 17):
                p = line(0.06 + 0.88 * i / 17)
                cylinder(wood, p - v3(0, 0, 0.42), p + v3(0, 0, 0.42), 0.026, 0.022, 5, shade(hexc('#8d6f4e'), rng.uniform(0.85, 1.1)))
        cnt = 120 if lod == 0 else 34
        for k in range(cnt):
            t = 0.1 + 0.8 * (k + rng.random()) / cnt
            p, q = line(t), line(min(1, t + 0.01))
            tang = norm(q - p)
            out = norm(np.cross(tang, v3(0, 0, 1))) * (1 if rng.random() < 0.8 else -0.4)
            if float(np.dot(out, p - v3(0, 1.2, 0))) < 0:
                out = -out if rng.random() < 0.85 else out
            z = rng.uniform(-0.38, 0.38)
            d = norm(out + v3(0, 0, z * 1.8) + v3(rng.gauss(0, 0.2), rng.gauss(0, 0.2), 0))
            up = UP - d * float(np.dot(UP, d)); up = norm(up) if np.linalg.norm(up) > 0.1 else v3(1, 0, 0)
            stem = norm(rot_axis(d, rng.uniform(-1.4, 1.4)) @ up * 0.8 + d * 0.45)
            face = norm(d - stem * float(np.dot(d, stem)))
            s = rng.uniform(0.5, 0.72) * (1 if lod == 0 else 1.6)
            before = len(leaf.n)
            card(leaf, p + v3(0, 0, z) - stem * s * 0.25, stem, face, s, shade(WHITE, rng.uniform(0.8, 1.08)), rng.choice([BOUGAIN, BOUGAIN, BOUGAIN, FRANGIPANI]), (0.08, rng.random()), rng.random() < 0.5, 3 if lod == 0 else 2, 0.14, d, 0.12)
            for i in range(before, len(leaf.n)):
                leaf.n[i] = tuple(float(v) for v in norm(d + UP * 0.3))
        emit('flowerArch', 'bark', lod, wood); emit('flowerArch', 'leaf', lod, leaf)


def build_forest(emit):
    blossom_tree(emit, 'flameTree', 71, 2.7, 0.36, [(0, 6.3, 0, 2.7, 1.15, 2.7)] + ring(6, 3.7, 5.6, (2.2, 0.85), 0.3, 0.12, 3), 1.9, 25, hexc('#e8ccc0'), WHITE, [FLAME, FLAME, FLAME, FEATHER], hexc('#8d8172'), sag=0.16)
    blossom_tree(emit, 'goldTree', 72, 3.4, 0.27, [(0, 8.3, 0, 2.3, 1.8, 2.3)] + ring(5, 2.5, 6.7, (1.8, 1.4), 0.9, 0.14, 5), 1.7, 25, hexc('#f2e2b8'), WHITE, [GOLD], hexc('#84786a'))
    blossom_tree(emit, 'violetTree', 73, 3.6, 0.3, [(0, 9.2, 0, 2.6, 1.7, 2.6)] + ring(6, 3.3, 7.6, (2.0, 1.25), 0.2, 0.15, 7), 1.8, 24, hexc('#b9aede'), WHITE, [VIOLET, VIOLET, VIOLET, FEATHER], hexc('#7b7064'))
    blossom_tree(emit, 'pinkTree', 74, 1.7, 0.25, [(0, 5.4, 0, 2.3, 1.5, 2.3)] + ring(6, 2.7, 4.3, (1.75, 1.15), 0.5, 0.16, 9), 1.55, 25, hexc('#e2b4c0'), WHITE, [PINK], hexc('#6d5750'), stems=2, sag=0.12)
    blossom_tree(emit, 'plumeria', 75, 1.1, 0.2, [(0, 3.5, 0, 1.15, 0.7, 1.15)] + ring(5, 1.35, 2.9, (0.95, 0.6), 0.1, 0.12, 11), 1.1, 24, hexc('#d6d8c4'), WHITE, [FRANGIPANI], hexc('#9b9384'), sag=0.0)
    for lod in (0, 1):
        rng = random.Random(76)
        leaf = MB()
        for (x, y, z, rx, ry, rz) in ((0, 0.95, 0, 1.0, 0.9, 1.0), (0.85, 0.6, 0.3, 0.75, 0.6, 0.75), (-0.7, 0.62, -0.5, 0.8, 0.62, 0.75), (0.1, 0.5, -0.95, 0.65, 0.5, 0.6), (-0.2, 0.55, 0.95, 0.7, 0.55, 0.65)):
            lobe(leaf, rng, v3(x, y, z), (rx, ry, rz), 0.95 * (1 if lod == 0 else 1.6), int(24 * (rx * rx + ry * ry + rz * rz) / 0.9 * (1 if lod == 0 else 0.26)), hexc('#d8b0c4'), WHITE, [BOUGAIN], rng.random(), lod, 0.45, 0.9)
        emit('bougain', 'leaf', lod, leaf)
    bamboo(emit, 'bambooA', 81, 12, 0.85, 10.5)
    bamboo(emit, 'bambooB', 82, 9, 0.6, 8.2)
    tree_fern(emit, 'treeFern', 83, 2.9)
    tree_fern(emit, 'treeFernB', 84, 1.5)
    traveller(emit, 'traveller', 85)
    heliconia(emit, 'heliconia', 86)
    tuft(emit, 'bloomPoppy', 91, 'poppy', 11, [hexc('#f23a1e'), hexc('#ff5a26'), hexc('#e8281c')], 0.62)
    tuft(emit, 'bloomLavender', 92, 'spike', 17, [hexc('#a06cc8'), hexc('#b686dc'), hexc('#8a58b4')], 0.66, 0.48)
    tuft(emit, 'bloomDaisy', 93, 'daisy', 13, [hexc('#ffffff'), hexc('#fff6e6')], 0.5)
    tuft(emit, 'bloomCosmos', 94, 'cosmos', 11, [hexc('#ff8fc0'), hexc('#f4609f'), hexc('#ffc9de'), hexc('#ffffff')], 0.74)
    tuft(emit, 'bloomSun', 95, 'sun', 5, [hexc('#ffc21c'), hexc('#ffb00a')], 1.35, 0.5)
    flower_arch(emit)
    butterfly(emit)


# ------------------------------------------------------------------ a butterfly: a body, and one pair of wings per side
def butterfly(emit):
    dark, white = hexc('#1c1512'), hexc('#ffffff')
    body = MB()
    pts = [v3(0, 0, -0.042), v3(0, -0.002, -0.028), v3(0, 0, -0.006), v3(0, 0.001, 0.004), v3(0, 0.001, 0.014), v3(0, 0.003, 0.022), v3(0, 0.003, 0.027)]
    tube(body, pts, [0.0012, 0.0034, 0.0036, 0.005, 0.005, 0.0036, 0.0036], 6, [shade(dark, f) for f in (1.0, 1.5, 1.1, 1.9, 2.0, 1.4, 1.2)], [(0, 0)] * 7, cap=True)
    for s in (-1, 1):
        f = [v3(0.0015 * s, 0.005, 0.026), v3(0.008 * s, 0.012, 0.042), v3(0.014 * s, 0.017, 0.054), v3(0.0155 * s, 0.018, 0.057)]
        tube(body, f, [0.0006, 0.0005, 0.0006, 0.0013], 4, [dark] * 4, [(0, 0)] * 4, cap=True)
    emit('butterflyBody', 'solid', 0, body)
    # outlines seen from above, +x outwards, +z forwards: fore wing and hind wing
    fore = [(0.002, 0.012), (0.03, 0.036), (0.062, 0.052), (0.084, 0.052), (0.088, 0.042), (0.08, 0.026), (0.074, 0.01), (0.062, -0.002), (0.036, -0.003), (0.002, -0.001)]
    hind = [(0.002, 0.003), (0.034, 0.002), (0.058, -0.006), (0.066, -0.02), (0.062, -0.036), (0.052, -0.046), (0.047, -0.062), (0.042, -0.05), (0.03, -0.05), (0.014, -0.038), (0.002, -0.016)]
    for side, name in ((-1, 'butterflyWingL'), (1, 'butterflyWingR')):
        mb = MB()
        for wi, (line, y) in enumerate(((fore, 0.0012), (hind, 0.0))):
            cx, cz = sum(p[0] for p in line) / len(line) * 0.8, sum(p[1] for p in line) / len(line)
            n = len(line)
            at = lambda p, k, e: v3((cx + (p[0] - cx) * k) * side, y + e, cz + (p[1] - cz) * k)
            for face in (1, -1):          # seen from above and from below
                N, lift = UP * face, lambda e: e if face > 0 else -0.0004 - e
                c = mb.add(at((cx, cz), 1, lift(0.0006)), N, shade(white, 0.86))
                mid = [mb.add(at(p, 0.45, lift(0.0006)), N, white) for p in line]
                rim = [mb.add(at(p, 0.8 + 0.03 * (k % 2), lift(0.0003)), N, shade(white, 0.9 - 0.25 * (k % 2))) for k, p in enumerate(line)]
                edge = [mb.add(at(p, 0.8 + 0.03 * (k % 2), lift(0.0003)), N, dark) for k, p in enumerate(line)]
                out = [mb.add(at(p, 1.0, lift(0)), N, shade(dark, 1.6)) for p in line]
                for k in range(n):
                    j = (k + 1) % n
                    if face * side > 0:
                        mb.tri(c, mid[k], mid[j]); mb.quad(mid[k], rim[k], rim[j], mid[j]); mb.quad(edge[k], out[k], out[j], edge[j])
                    else:
                        mb.tri(c, mid[j], mid[k]); mb.quad(mid[k], mid[j], rim[j], rim[k]); mb.quad(edge[k], edge[j], out[j], out[k])
            # pale spots in the dark hem
            for k in range(2, n - 2):
                p, q = line[k], line[k + 1]
                m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
                o = at(m, 0.92, 0.0012); r = 0.0022
                for dy, turn in ((0, -1), (-0.0028, 1)):
                    mb.quad(*[mb.add(o + v3(math.cos(a * turn) * r, dy, math.sin(a * turn) * r), UP * -turn, hexc('#fff6e0')) for a in (0, 1.57, 3.14, 4.71)])
        emit(name, 'solid', 0, mb)
