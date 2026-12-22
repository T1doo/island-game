"""The broadleaf trees and bushes of the jungle: treeA (round crown), treeB (slim, in tiers), treeC (giant with buttress
roots), bush and flowerBush. Built by build_trees.py into public/models/trees.glb.

A crown is grown the way a tree does it: the trunk divides into limbs, every limb into branches, and every branch ends in
a clump of leafy sprays (cards with a cell of leaves2.webp, tools/textures/make_leaf_atlas.py) that fan out from its tip.
How much sky a spray sees is worked out from all the others and painted into its colour, so the inside of a crown is dark
and its rim is bright without any light being computed for it in the game.

Three models each: lod0 up close, lod1 with fewer and larger sprays, lod2 a few big ones without wood for the far hills.
What collision and climbing measure stays as it was: the trunk below the crown and the height of the lowest leaves
(src/world/Solids.ts, src/game/Trees.ts).
"""
import math
import random

import numpy as np
from kit import MB, UP, fnoise, hexc, mix, norm, rot_axis, shade, tube, v3

BARK = hexc('#86684f')
BARK_DARK = hexc('#67503e')
GOLDEN = 2.39996


class Spray:
    __slots__ = ('root', 'stem', 'face', 'size', 'cell', 'out', 'phase', 'h', 'jit')

    def __init__(self, root, stem, face, size, cell, out, phase, h, jit):
        self.root, self.stem, self.face, self.size, self.cell, self.out, self.phase, self.h, self.jit = root, stem, face, size, cell, out, phase, h, jit


def perp_to(v, ref):
    p = ref - v * float(np.dot(ref, v))
    n = float(np.linalg.norm(p))
    return p / n if n > 0.05 else norm(np.cross(v, v3(0.3, 0.2, 0.9)))


def clump(rng, at, out, size, count, cells, phase, flat, lift=0.0):
    """Sprays that fan out from a branch tip: around `out`, laid flatter the larger `flat` is."""
    axis = norm(out * (1 - 0.35 * flat) + UP * (0.35 + 0.5 * flat))
    side = perp_to(axis, v3(rng.gauss(0, 1), 0.1, rng.gauss(0, 1)))
    out_ = []
    for k in range(count):
        c = 1 - (k + 0.5) / count * (1.12 + 0.1 * flat)                     # from the axis down to just below its equator
        s, a = math.sqrt(max(0, 1 - c * c)), k * GOLDEN + rng.uniform(-0.35, 0.35)
        d = rot_axis(axis, a) @ (axis * c + side * s)
        d = norm(d + v3(rng.gauss(0, 0.13), rng.gauss(0, 0.1) - 0.1 * s, rng.gauss(0, 0.13)))
        # a spray shows its upper side to the sky and leans outwards
        face = perp_to(d, norm(UP * (0.9 + 0.6 * flat) + out * 0.5 + v3(rng.gauss(0, 0.3), 0, rng.gauss(0, 0.3))))
        z = size * rng.uniform(0.8, 1.2)
        out_.append(Spray(at - d * z * 0.12 + UP * lift, d, face, z, rng.choice(cells), norm(d * 0.55 + out * 0.6 + UP * 0.35), phase + rng.uniform(-0.12, 0.12), 0.0, rng.uniform(-1, 1)))
    return out_


def openness(points, centres, sizes):
    """1 = under open sky, 0 = deep inside: how much foliage lies above and around each point, looking up in a wide cone."""
    out = np.ones(len(points))
    for i, p in enumerate(points):
        d = centres - p
        l = np.linalg.norm(d, axis=1) + 1e-6
        up = (d[:, 1] / l * 0.8 + 0.2)                                        # what is above counts most
        w = np.clip(up, 0, 1) * sizes ** 2 / (l * l + 0.5 * sizes ** 2) * (l > 0.25 * sizes)
        out[i] = math.exp(-0.06 * float(w.sum()))
    return out


def leafage(mb, sprays, lo, hi, dark, rows, crown_c, crown_r, wind=0.45, grow=1.0, all_=None):
    """Writes the sprays as cards. Light comes from `openness`; the normal is that of the crown, not of the card."""
    ref = all_ or sprays
    centres = np.array([s.root + s.stem * s.size * 0.5 for s in ref]); sizes = np.array([s.size for s in ref])
    base = openness([s.root + s.stem * s.size * 0.2 for s in sprays], centres, sizes)
    tips = openness([s.root + s.stem * s.size * 0.95 for s in sprays], centres, sizes)
    for s, o0, o1 in zip(sprays, base, tips):
        size = s.size * grow
        side = np.cross(s.stem, s.face)
        u0, v0 = (s.cell % 2) * 0.5 + 0.006, 1.0 - (s.cell // 2 + 1) * 0.5 + 0.004
        flip = s.jit > 0
        rel = (s.root + s.stem * size * 0.6 - crown_c) / crown_r
        n = norm(norm(rel + UP * 0.35) * 0.55 + s.out * 0.35 + s.face * 0.3 + UP * 0.4)
        prev = None
        for i in range(rows):
            t = i / (rows - 1)
            c = s.root + s.stem * size * t + s.face * size * 0.12 * math.sin(t * math.pi) - UP * size * 0.13 * t * t      # arched, its tip hanging a little
            sky = o0 + (o1 - o0) * t
            col = mix(mix(dark, lo, min(1, sky * 1.6)), hi, max(0.0, min(1.0, (sky - 0.42) * 1.5 + 0.1 * s.jit)))
            col = shade(col, (0.8 + 0.4 * sky) * (1 + 0.07 * s.jit) * (0.93 + 0.12 * t))
            w = (wind * (0.55 + 0.35 * max(0.0, float(rel[1])) + 0.5 * t), s.phase)
            half = size * 0.5
            fold = s.face * half * 0.1 * math.sin(t * math.pi)
            ua, ub = (0.488, 0.0) if flip else (0.0, 0.488)
            cur = (mb.add(c - side * half - fold, n, col, (u0 + ua, v0 + 0.49 * t), w), mb.add(c + side * half - fold, n, col, (u0 + ub, v0 + 0.49 * t), w))
            if prev:
                mb.quad(prev[0], prev[1], cur[1], cur[0])
            prev = cur


def limb(mb, rng, a, b, r0, r1, sides, segs, w0, w1, sag=0.08, bend=0.08, tone=1.0):
    L = float(np.linalg.norm(b - a))
    side = norm(np.cross(b - a, v3(rng.gauss(0, 1), rng.gauss(0, 0.5), rng.gauss(0, 1))))
    pts = [a + (b - a) * (i / segs) - UP * math.sin(i / segs * math.pi) * sag * L + side * math.sin(i / segs * math.pi * 1.6) * bend * L for i in range(segs + 1)]
    tube(mb, pts, [r0 + (r1 - r0) * (i / segs) ** 0.8 for i in range(segs + 1)], sides, [shade(mix(BARK_DARK, BARK, 0.4 + 0.6 * i / segs), (0.5 + 0.25 * i / segs) * tone) for i in range(segs + 1)],
         [(w0 + (w1 - w0) * i / segs, 0.0) for i in range(segs + 1)], cap=True)
    return pts


def trunk(bark, rng, seed, height, trunk_r, crown_y, buttress, lean, lod, floor):
    """The trunk of build_all.py, ring for ring, so that everything that was measured on it still holds."""
    sides, rings = (12, 12) if lod == 0 else (5, 4)
    ld = rng.uniform(0, math.tau)
    pts, radii, cols, winds = [], [], [], []
    for i in range(rings + 1):
        t = i / rings
        y = -0.6 + t * (crown_y + 0.6 + 0.2 * height)
        off = lean * height * t * t
        pts.append(v3(math.cos(ld) * off + 0.12 * math.sin(t * 5 + seed), y, math.sin(ld) * off + 0.12 * math.cos(t * 4 + seed)))
        flare = 1 + 1.3 * max(0, 1 - t * 5) ** 2 + buttress * max(0, 1 - t * 3.2) ** 2
        radii.append(trunk_r * (1 - 0.55 * t) * flare * (1 - 0.75 * max(0.0, (t - 0.72) / 0.28)))     # (it runs out into the crown)
        inside = max(0.0, min(1.0, (y - floor + 1.8) / 2.6))          # the crown shades the upper trunk
        cols.append(shade(mix(BARK_DARK, BARK, 0.3 + 0.7 * t), (0.8 + 0.25 * t) * (1 - 0.6 * inside)))
        winds.append((0.12 * t * t, 0.0))
    down = pts[0] - UP * 5
    tube(bark, [down] + pts, [radii[0] * 0.9] + radii, sides, [cols[0]] + cols, [(0.0, 0.0)] + winds, cap=True)
    if buttress > 0:
        roots(bark, rng, trunk_r, buttress, 5 if lod == 0 else 4, 5 if lod == 0 else 3, lod == 0)
    return pts, radii, winds


def roots(bark, rng, trunk_r, buttress, fins, sides=6, web=True):
    for k in range(fins):
        a = k * math.tau / fins + rng.uniform(-0.25, 0.25)
        d = v3(math.cos(a), 0, math.sin(a))
        L = trunk_r * (2.6 + rng.uniform(0, 1.2)) * buttress
        fp, fr_, fc, fw, fs = [], [], [], [], []
        for i in range(5):
            t = i / 4
            fp.append(d * (trunk_r * 0.5 + L * t) + UP * (trunk_r * 4.2 * (1 - t) ** 1.8 - 0.5))
            fr_.append(trunk_r * (0.75 - 0.5 * t)); fc.append(shade(BARK_DARK, 0.85 + 0.2 * (1 - t))); fw.append((0, 0)); fs.append((1.0, 0.42))
        for (out, down) in ((1.06, -1.6), (1.0, -5.0)):             # the root dives into the earth at its end
            fp.append(d * (trunk_r * 0.5 + L * out) + UP * down)
            fr_.append(trunk_r * 0.3); fc.append(shade(BARK_DARK, 0.85)); fw.append((0, 0)); fs.append((1.0, 0.6))
        if not web:                                                # (from far: three bends are enough)
            fp, fr_, fc, fw, fs = ([q[i] for i in (0, 2, 4, 6)] for q in (fp, fr_, fc, fw, fs))
        tube(bark, fp, fr_, sides, fc, fw, cap=True, start_normal=UP, squash=fs)
        if not web:
            continue
        for side in (1, -1):                                       # and a web of wood joins it to the ground all along
            nw = v3(-d[2], 0, d[0]) * side
            ids = []
            for i in range(5):
                top = fp[i] - UP * fr_[i] * 0.6
                ids.append((bark.add(top + nw * fr_[i] * 0.3, nw, fc[i]), bark.add(v3(top[0], -5.0, top[2]) + nw * fr_[i] * 0.3, nw, shade(BARK_DARK, 0.8))))
            for i in range(4):
                q = (ids[i][0], ids[i][1], ids[i + 1][1], ids[i + 1][0])
                bark.quad(*(q if side > 0 else (q[0], q[3], q[2], q[1])))


def tree(emit, name, seed, height, trunk_r, lobes, size, clumps, per, lo, hi, dark, cells, floor, buttress=0.0, lean=0.04, flat=0.3):
    """lobes: (x, y, z, rx, ry, rz), y as a share of the height. `clumps` per lobe with `per` sprays each. No leaf hangs below `floor`."""
    crown_y = min(l[1] for l in lobes) * height
    crown_c = v3(0, sum(l[1] for l in lobes) / len(lobes) * height - 0.8, 0)
    reach = max(math.hypot(l[0], l[2]) + l[3] for l in lobes)
    crown_r = np.array([reach, max(l[1] * height + l[4] for l in lobes) - crown_c[1] + 0.5, reach])
    for lod in (0, 1, 2):
        rng = random.Random(seed)
        bark, leaf = MB(), MB()
        pts, radii, winds = trunk(bark, rng, seed, height, trunk_r, crown_y, buttress, lean, 0 if lod == 0 else 1, floor)
        n = len(pts) - 1
        sprays = []
        for li, (x, y, z, rx, ry, rz) in enumerate(lobes):
            c, phase = v3(x, y * height, z), rng.random()
            t_att = max(0.42, min(0.86, (c[1] - ry * 0.95 - 0.38 * math.hypot(x, z) + 0.6) / (crown_y + 0.6 + 0.2 * height)))
            ia = min(n, max(1, round(t_att * n)))
            lr = random.Random(seed * 100 + li)                    # its own numbers: the same limb in every model
            hub = c - UP * ry * 0.5 + v3(lr.uniform(-0.2, 0.2), 0, lr.uniform(-0.2, 0.2)) * rx
            arm = limb(bark, lr, pts[ia], hub, radii[ia] * 0.62, trunk_r * 0.2, 7 if lod == 0 else 3, 5 if lod == 0 else 2, winds[ia][0], 0.25, sag=0.07 - 0.02 * math.hypot(x, z) / 4) if lod < 2 else None
            k_n = clumps if lod == 0 else max(4, round(clumps * 0.62)) if lod == 1 else 3
            for k in range(k_n):
                yy = 1 - (k + 0.5) / k_n * 1.42                    # from the top of the lobe to a bit below its middle
                r, a = math.sqrt(max(0, 1 - yy * yy)), k * GOLDEN + li * 1.3 + lr.uniform(-0.3, 0.3)
                d = v3(r * math.cos(a), yy, r * math.sin(a))
                f = lr.uniform(0.6, 0.9) * (1.0, 0.8, 0.42)[lod]            # (larger sprays start further in: the same outline)
                at = c + d * np.array((rx, ry, rz)) * f
                if lod == 0:
                    limb(bark, lr, arm[3 + (k % 2)], at, trunk_r * 0.15, trunk_r * 0.045, 3, 2, 0.2, 0.4, 0.06, 0.1, 0.9)
                m = per if lod == 0 else max(4, round(per * 0.42)) if lod == 1 else (4 if len(lobes) < 7 else 3)
                z_ = size * (1.0 if lod == 0 else 1.5 if lod == 1 else 2.35 if len(lobes) < 7 else 2.6)
                sprays += clump(lr, at, norm(d + v3(x, 0, z) * 0.12), z_, m, cells, phase + 0.1 * k, flat)
        for s in sprays:
            low = min(0.0, float(s.root[1] + s.stem[1] * s.size - s.size * 0.62 * abs(s.face[1] * 0 + np.cross(s.stem, s.face)[1]) - s.size * 0.13 - floor))
            if low < 0:
                s.root = s.root - UP * low                         # keep the climber's view clear
        leafage(leaf, sprays, lo, hi, dark, 3 if lod == 0 else 2, crown_c, crown_r)
        if lod < 2:
            emit(name, 'bark', lod, bark)
        emit(name, 'leaf', lod, leaf)
        lowest = min(p[1] for p in leaf.v); top = max(p[1] for p in leaf.v); wide = max(math.hypot(p[0], p[2]) for p in leaf.v)
        print(f'  {name} lod{lod}: {bark.tris() if lod < 2 else 0} wood, {leaf.tris()} leaf triangles, leaves {lowest:.1f}..{top:.1f} m, reach {wide:.1f} m')


def bush(emit, name, seed, cells, lo, hi, dark, size=1.0):
    for lod in (0, 1):
        rng = random.Random(seed)
        leaf = MB()
        sprays = []
        stems = 13 if lod == 0 else 6
        for k in range(stems):
            a, r = k * GOLDEN + rng.uniform(-0.3, 0.3), 0.85 * math.sqrt((k + 0.4) / stems)
            out = norm(v3(math.cos(a) * r, 0.55, math.sin(a) * r))
            at = v3(math.cos(a) * r * 0.9, 0.12 + 0.66 * (1 - r) * rng.uniform(0.8, 1.2), math.sin(a) * r * 0.9)
            sprays += clump(rng, at, out, size * (1 if lod == 0 else 1.45), 9 if lod == 0 else 5, cells, rng.random(), 0.15)
        for s in sprays:
            s.root[1] = max(s.root[1], 0.02)
        leafage(leaf, sprays, lo, hi, dark, 3 if lod == 0 else 2, v3(0, 0.1, 0), np.array([1.2, 1.2, 1.2]), wind=0.4)
        emit(name, 'leaf', lod, leaf)
        print(f'  {name} lod{lod}: {leaf.tris()} triangles, {max(p[1] for p in leaf.v):.2f} m high, reach {max(math.hypot(p[0], p[2]) for p in leaf.v):.2f} m')


def build_trees(emit):
    tree(emit, 'treeA', 31, 10.5, 0.42,
         [(0.0, 0.93, 0.0, 3.1, 2.4, 3.1), (2.5, 0.8, 0.7, 2.3, 1.8, 2.3), (-2.3, 0.82, -1.1, 2.4, 1.8, 2.4), (0.5, 0.75, -2.6, 2.1, 1.6, 2.1), (-0.7, 0.77, 2.5, 2.2, 1.7, 2.2)],
         size=2.0, clumps=8, per=10, lo=hexc('#cfe2b4'), hi=hexc('#fffde0'), dark=hexc('#87a176'), cells=[0, 0, 0, 2], floor=5.6)
    tree(emit, 'treeB', 32, 13.5, 0.36,
         [(0.0, 0.97, 0.0, 2.0, 1.7, 2.0), (1.4, 0.83, 0.5, 2.1, 1.1, 2.0), (-1.5, 0.76, -0.6, 2.2, 1.1, 2.1), (0.4, 0.66, -1.6, 1.9, 1.0, 1.9), (-0.3, 0.6, 1.7, 1.8, 0.95, 1.8)],
         size=1.8, clumps=7, per=9, lo=hexc('#d2e4b4'), hi=hexc('#fffbe0'), dark=hexc('#8fa676'), cells=[1, 1, 1, 0], floor=6.0, lean=0.07, flat=0.75)
    tree(emit, 'treeC', 33, 19.0, 0.85,
         [(0.0, 0.96, 0.0, 4.4, 2.5, 4.4), (4.7, 0.86, 1.2, 3.3, 1.9, 3.3), (-4.6, 0.87, -1.4, 3.4, 2.0, 3.4), (1.0, 0.85, -4.9, 3.2, 1.9, 3.2), (-1.2, 0.84, 4.8, 3.3, 1.9, 3.3),
          (3.7, 0.77, -3.7, 2.5, 1.5, 2.5), (-3.9, 0.78, 3.5, 2.6, 1.5, 2.6), (4.0, 0.79, 4.0, 2.4, 1.4, 2.4), (-3.6, 0.77, -4.0, 2.4, 1.4, 2.4)],
         size=2.55, clumps=8, per=9, lo=hexc('#cbe6bc'), hi=hexc('#ffffe2'), dark=hexc('#86a478'), cells=[2, 2, 2, 0], floor=11.2, buttress=1.0, lean=0.02, flat=0.5)
    bush(emit, 'bush', 61, [2, 0, 0], hexc('#cfe2b4'), hexc('#ffffe6'), hexc('#8aa47a'))
    bush(emit, 'flowerBush', 62, [3, 3, 3, 0], hexc('#d4e4c2'), hexc('#ffffff'), hexc('#94ab84'))
