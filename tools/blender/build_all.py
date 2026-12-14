"""Builds every island model with headless Blender and exports public/models/props.glb.

Run:  python tools/blender/build_all.py      (needs `pip install bpy pillow numpy`)
Object naming: <asset>__<kind>__lod<N>   kind ∈ bark | leaf | frond | solid | rock | dark
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np  # noqa: E402
from kit import (MB, UP, box, cylinder, export_glb, fnoise, hexc, mix, norm, reset_scene, rock, rot_axis, rot_x, rot_y,  # noqa: E402
                 rot_z, shade, tube, v3)

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'public', 'models')
os.makedirs(OUT, exist_ok=True)
reset_scene()
OBJECTS = []


def emit(name, kind, lod, mb, **kw):
    if not mb.f:
        return
    o = mb.to_object(f'{name}__{kind}__lod{lod}', **kw)
    OBJECTS.append(o)
    print(f'  {o.name}: {mb.tris()} tris')


# ------------------------------------------------------------------ palettes
BARK_PALM = hexc('#8d7458')
BARK = hexc('#86684f')
BARK_DARK = hexc('#67503e')
LEAF_DEEP = hexc('#2f6b2c')
LEAF_MID = hexc('#4f9a33')
LEAF_LIGHT = hexc('#8fc843')
LEAF_YELLOW = hexc('#c3d95a')
WOOD = hexc('#a07c55')
WOOD_OLD = hexc('#8a7560')
WOOD_PALE = hexc('#c2ad8d')


# ------------------------------------------------------------------ palm fronds
def frond(mb, rng, origin, yaw, elev, length, pairs, droop, leaf_len, col_a, col_b, width=0.17, phase=0.0, fold=0.55, wbase=0.25, rib_sides=4, tri_leaf=False):
    """A feather palm leaf: arched rib with paired drooping leaflets."""
    out = v3(math.cos(yaw), 0, math.sin(yaw))
    side = v3(-math.sin(yaw), 0, math.cos(yaw))
    seg = pairs + 2
    pts, tangs = [], []
    p = np.array(origin, dtype=float)
    for i in range(seg + 1):
        t = i / seg
        a = elev - droop * (t ** 1.45)
        d = out * math.cos(a) + UP * math.sin(a)
        pts.append(p.copy()); tangs.append(d)
        p = p + d * (length / seg)
    # rib
    rib_cols = [mix(hexc('#b9c46a'), col_a, i / seg) for i in range(seg + 1)]
    winds = [(wbase + 0.75 * (i / seg) ** 1.3, phase) for i in range(seg + 1)]
    if rib_sides > 0:
        tube(mb, pts, [0.045 * (1 - 0.8 * i / seg) + 0.008 for i in range(seg + 1)], rib_sides, rib_cols, winds, cap=False, start_normal=UP)
    else:  # flat ribbon rib for small plants
        prev = None
        for i in range(seg + 1):
            hw = side * (0.022 * (1 - 0.7 * i / seg) + 0.005)
            nn = norm(np.cross(side, tangs[i]))
            cur = (mb.add(pts[i] - hw, nn, rib_cols[i], (-1, 0), winds[i]), mb.add(pts[i] + hw, nn, rib_cols[i], (-1, 0), winds[i]))
            if prev:
                mb.quad(prev[0], prev[1], cur[1], cur[0])
            prev = cur
    for i in range(1, seg):
        t = i / seg
        prof = math.sin(math.pi * (0.06 + 0.9 * t)) ** 0.55
        ll = leaf_len * prof * rng.uniform(0.9, 1.08)
        if ll < 0.08:
            continue
        up_local = norm(np.cross(side, tangs[i]))  # leaf plane normal
        for sgn in (-1, 1):
            # leaflet direction: sideways, swept towards the tip, folded down
            d0 = norm(side * sgn * 1.0 + tangs[i] * (0.35 + 0.5 * t) - up_local * fold * rng.uniform(0.7, 1.3))
            base = pts[i]
            mid = base + d0 * ll * 0.55
            tip = base + d0 * ll - UP * ll * 0.22 * rng.uniform(0.6, 1.5)
            wv = tangs[i] * width * (0.9 + 0.5 * prof)
            n = norm(np.cross(d0, tangs[i]) * sgn)
            if n[1] < 0:
                n = -n
            n = norm(n + UP * 0.6)
            ca = mix(col_a, col_b, rng.uniform(0.0, 0.5) + 0.25 * t)
            cb = mix(col_a, col_b, rng.uniform(0.45, 1.0))
            w0 = (wbase + 0.75 * t ** 1.3, phase)
            w1 = (wbase + 0.75 * t ** 1.3 + 0.2, phase + 0.13 * sgn)
            if tri_leaf:
                a_ = mb.add(base - wv * 0.5, n, shade(ca, 0.85), (-1, 0), w0)
                b_ = mb.add(base + wv * 0.5, n, shade(ca, 0.85), (-1, 0), w0)
                e_ = mb.add(tip, n, cb, (-1, 0), (w1[0] + 0.15, w1[1]))
                mb.tri(a_, b_, e_)
                continue
            a_ = mb.add(base - wv * 0.5, n, shade(ca, 0.8), (-1, 0), w0)
            b_ = mb.add(base + wv * 0.5, n, shade(ca, 0.8), (-1, 0), w0)
            c_ = mb.add(mid + wv * 0.42, n, ca, (-1, 0), w1)
            d_ = mb.add(mid - wv * 0.42, n, ca, (-1, 0), w1)
            e_ = mb.add(tip, n, cb, (-1, 0), (w1[0] + 0.15, w1[1]))
            mb.quad(a_, b_, c_, d_)
            mb.tri(d_, c_, e_)


def palm(name, seed, height, lean, fronds_n, frond_len, lods=((1.0, 1.0), (0.55, 0.32))):
    for lod, (fq, pq) in enumerate(lods):
        rng = random.Random(seed)
        bark, fr, solid = MB(), MB(), MB()
        rings = 26 if lod == 0 else 9
        sides = 9 if lod == 0 else 5
        lean_dir = rng.uniform(0, math.tau)
        pts, radii, cols, winds = [], [], [], []
        for i in range(rings + 1):
            t = i / rings
            bend = lean * (t ** 1.7) * height
            sway = 0.25 * math.sin(t * math.pi * 1.2) * lean
            p = v3(math.cos(lean_dir) * bend + math.cos(lean_dir + 1.6) * sway, t * height - 0.5, math.sin(lean_dir) * bend + math.sin(lean_dir + 1.6) * sway)
            r = 0.17 + 0.13 * (1 - t) ** 1.5 + 0.2 * max(0, 1 - t * 9) ** 2
            if lod == 0:
                r *= 1.0 + 0.07 * (i % 2)
            pts.append(p); radii.append(r)
            c = mix(shade(BARK_PALM, 0.78), BARK_PALM, (i % 2) * 0.8 if lod == 0 else 0.5)
            cols.append(shade(c, 0.86 + 0.24 * t))
            winds.append((0.22 * t * t, 0.0))
        tube(bark, pts, radii, sides, cols, winds, cap=True, start_normal=v3(1, 0, 0))
        top = pts[-1]
        # crown boss
        if lod == 0:
            cylinder(bark, top - UP * 0.25, top + UP * 0.35, 0.26, 0.12, 7, shade(hexc('#7d8a48'), 0.9), (0.22, 0), col1=hexc('#9fb04f'))
        n = max(6, int(fronds_n * fq))
        for k in range(n):
            t = k / n
            yaw = k * 2.39996 + rng.uniform(-0.2, 0.2)
            elev = math.radians(68 - 96 * t + rng.uniform(-6, 6))
            L = frond_len * (0.78 + 0.3 * math.sin(math.pi * (0.15 + 0.8 * t))) * rng.uniform(0.92, 1.08)
            ca = mix(LEAF_DEEP, LEAF_MID, 0.35 + 0.5 * (1 - t) + rng.uniform(-0.1, 0.1))
            cb = mix(LEAF_MID, LEAF_LIGHT, 0.3 + 0.6 * (1 - t))
            if t > 0.86:   # the oldest fronds are drying
                ca = mix(ca, hexc('#a89a4c'), 0.55); cb = mix(cb, hexc('#c9b866'), 0.6)
            frond(fr, rng, top + UP * 0.2, yaw, elev, L, max(5, int(16 * pq)), math.radians(62 + 50 * t), L * 0.36, ca, cb,
                  width=0.2 / pq ** 0.9, phase=rng.random(), rib_sides=4 if lod == 0 else 3)
        # coconuts
        for k in range(6 if lod == 0 else 3):
            a = k * 1.05 + rng.uniform(-0.2, 0.2)
            c = top + v3(math.cos(a) * 0.26, -0.22 - 0.08 * (k % 2), math.sin(a) * 0.26)
            col = mix(hexc('#6f7f3a'), hexc('#8a6a3c'), rng.random())
            sphere(solid, c, 0.15, col, 6 if lod == 0 else 4, wind=(0.22, 0))
        emit(name, 'bark', lod, bark)
        emit(name, 'frond', lod, fr)
        emit(name, 'solid', lod, solid)


def sphere(mb, c, r, col, seg=8, wind=(0.0, 0.0), squash=(1, 1, 1), col_top=None):
    rings = max(3, seg // 2 + 1)
    ids = []
    for i in range(rings + 1):
        th = math.pi * i / rings
        row = []
        for j in range(seg):
            ph = math.tau * j / seg
            d = v3(math.sin(th) * math.cos(ph), math.cos(th), math.sin(th) * math.sin(ph))
            cc = col if col_top is None else mix(col, col_top, (d[1] + 1) / 2)
            cc = shade(cc, 0.72 + 0.28 * (d[1] + 1) / 2)
            row.append(mb.add(np.array(c) + d * r * np.array(squash), d, cc, (0, 0), wind))
        ids.append(row)
    for i in range(rings):
        for j in range(seg):
            mb.quad(ids[i][j], ids[i][(j + 1) % seg], ids[i + 1][(j + 1) % seg], ids[i + 1][j])


# ------------------------------------------------------------------ fluffy broadleaf trees
def canopy(leaf, core, rng, center, radii, card, count, col_lo, col_hi, cell_choices, tree_h, phase, core_scale=0.74, top_bias=0.25, lod=0):
    """A crown lobe built from twig cards (cells of the leaves2 atlas, see tools/textures/make_leaf_atlas.py).

    Each card is anchored at its bottom centre just inside the lobe and leans outwards like a shingle,
    so the crown reads as overlapping sprays of leaves from every side instead of a ball of flat quads."""
    cx, cy, cz = center
    rx, ry, rz = radii
    if core is not None:
        sphere(core, center, 1.0, shade(col_lo, 0.32), 8, wind=(0.3, phase), squash=(rx * core_scale, ry * core_scale, rz * core_scale), col_top=shade(col_lo, 0.5))
    for k in range(count):
        y = 1 - 2 * (k + 0.5) / count
        if y < -0.75 and rng.random() < 0.6:
            continue
        r = math.sqrt(max(0, 1 - y * y))
        ph = k * 2.39996 + rng.uniform(-0.3, 0.3)
        d = norm(v3(r * math.cos(ph), y, r * math.sin(ph)))
        bump = 0.8 + 0.22 * fnoise(d * 1.7 + v3(cx, cy, cz) * 0.3, 1.0, 2)
        p = v3(cx + d[0] * rx * bump, cy + d[1] * ry * bump, cz + d[2] * rz * bump)
        # stem direction: along the lobe surface (up on top, drooping at the lower fringe), leaning outwards
        tang = UP - d * float(np.dot(UP, d))
        tang = norm(tang) if np.linalg.norm(tang) > 0.05 else v3(1, 0, 0)
        if d[1] < -0.1 and rng.random() < 0.7:
            tang = -tang
        tang = rot_axis(d, rng.uniform(-1.2, 1.2)) @ tang
        stem = norm(tang * 0.85 + d * rng.uniform(0.35, 0.7) + UP * 0.1)
        face = d - stem * float(np.dot(d, stem))
        face = norm(face)
        side = np.cross(stem, face)
        s = card * rng.uniform(0.85, 1.3)
        hrel = max(0.0, min(1.0, (p[1] - (cy - ry)) / (2 * ry)))
        lum = 0.82 + 0.5 * hrel + rng.uniform(-0.08, 0.08)
        tintc = mix(col_lo, col_hi, max(0.0, min(1.0, hrel + rng.uniform(-0.25, 0.25))))
        col = shade(tintc, lum)
        n = norm(d * 0.75 + face * 0.25 + UP * top_bias)
        cell = rng.choice(cell_choices)
        u0, v0 = (cell % 2) * 0.5 + 0.008, 1.0 - (cell // 2 + 1) * 0.5 + 0.008
        flip = rng.random() < 0.5
        root = p - stem * s * 0.08
        rows = 3 if lod == 0 else 2
        prev = None
        for i in range(rows):
            t = i / (rows - 1)
            bow = face * s * 0.14 * math.sin(t * math.pi) - d * s * 0.1 * t * t      # cup the card a little
            c = root + stem * s * t + bow
            w = (0.4 + 0.45 * hrel + 0.25 * t, phase + rng.uniform(-0.15, 0.15))
            ua, ub = (0.484, 0.0) if flip else (0.0, 0.484)
            cur = (leaf.add(c - side * s * 0.5, n, shade(col, 0.82 + 0.25 * t), (u0 + ua, v0 + 0.484 * t), w),
                   leaf.add(c + side * s * 0.5, n, shade(col, 0.82 + 0.25 * t), (u0 + ub, v0 + 0.484 * t), w))
            if prev:
                leaf.quad(prev[0], prev[1], cur[1], cur[0])
            prev = cur


def branch_tube(mb, rng, p0, p1, r0, r1, sides, col, w0, w1, bend=0.12, segs=4):
    pts, radii, cols, winds = [], [], [], []
    perp = norm(np.cross(p1 - p0, v3(rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))))
    L = float(np.linalg.norm(p1 - p0))
    for i in range(segs + 1):
        t = i / segs
        p = p0 + (p1 - p0) * t + perp * math.sin(t * math.pi) * bend * L
        pts.append(p); radii.append(r0 + (r1 - r0) * t)
        cols.append(shade(col, 0.82 + 0.25 * t)); winds.append((w0 + (w1 - w0) * t, 0.0))
    tube(mb, pts, radii, sides, cols, winds, cap=True)


def tree(name, seed, height, trunk_r, blobs, card, density, col_lo, col_hi, cells, buttress=0.0, vines=0, lean=0.04):
    """blobs: list of (x, y, z, rx, ry, rz) relative; y as fraction of height."""
    for lod in (0, 1):
        rng = random.Random(seed)
        bark, leaf, core = MB(), MB(), MB()
        sides = 10 if lod == 0 else 5
        rings = 12 if lod == 0 else 4
        ld = rng.uniform(0, math.tau)
        crown_y = min(b[1] for b in blobs) * height
        pts, radii, cols, winds, squash = [], [], [], [], []
        for i in range(rings + 1):
            t = i / rings
            y = -0.6 + t * (crown_y + 0.6 + 0.2 * height)
            off = lean * height * t * t
            p = v3(math.cos(ld) * off + 0.12 * math.sin(t * 5 + seed), y, math.sin(ld) * off + 0.12 * math.cos(t * 4 + seed))
            flare = 1 + 1.3 * max(0, 1 - t * 5) ** 2 + buttress * max(0, 1 - t * 3.2) ** 2
            pts.append(p); radii.append(trunk_r * (1 - 0.55 * t) * flare)
            cols.append(shade(mix(BARK_DARK, BARK, 0.3 + 0.7 * t), 0.8 + 0.25 * t))
            winds.append((0.12 * t * t, 0.0)); squash.append((1.0, 1.0))
        # the foot carries on deep into the ground as a plug, so on a slope or a gully edge the downhill side
        # of the flare is still trunk and never an open, flat-cut underside
        pts.insert(0, pts[0] + v3(0, -5.0, 0)); radii.insert(0, radii[0] * 0.9)
        cols.insert(0, cols[0]); winds.insert(0, (0.0, 0.0)); squash.insert(0, (1.0, 1.0))
        tube(bark, pts, radii, sides, cols, winds, cap=True)
        pts.pop(0); radii.pop(0); cols.pop(0); winds.pop(0); squash.pop(0)
        if buttress > 0:
            # buttress roots: flattened fins around the base
            fins = 5 if lod == 0 else 3
            for k in range(fins):
                a = k * math.tau / fins + rng.uniform(-0.25, 0.25)
                d = v3(math.cos(a), 0, math.sin(a))
                L = trunk_r * (2.6 + rng.uniform(0, 1.2)) * buttress
                fp, fr_, fc, fw, fs = [], [], [], [], []
                for i in range(5):
                    t = i / 4
                    fp.append(d * (trunk_r * 0.5 + L * t) + UP * (trunk_r * 4.2 * (1 - t) ** 1.8 - 0.5))
                    fr_.append(trunk_r * (0.75 - 0.5 * t)); fc.append(shade(BARK_DARK, 0.85 + 0.2 * (1 - t))); fw.append((0, 0)); fs.append((1.0, 0.42))
                # the root dives into the earth at its end instead of stopping as a sawn-off stump in the air
                for (out, down) in ((1.06, -1.6), (1.0, -5.0)):
                    fp.append(d * (trunk_r * 0.5 + L * out) + UP * down)
                    fr_.append(trunk_r * 0.3); fc.append(shade(BARK_DARK, 0.85)); fw.append((0, 0)); fs.append((1.0, 0.6))
                tube(bark, fp, fr_, 6, fc, fw, cap=True, start_normal=UP, squash=fs)
                # and a web of wood under the fin joins it to the ground all along its length
                for side in (1, -1):
                    nrm_w = v3(-d[2], 0, d[0]) * side
                    ids = []
                    for i in range(5):
                        top = fp[i] - UP * fr_[i] * 0.6
                        ids.append((bark.add(top + nrm_w * fr_[i] * 0.3, nrm_w, fc[i]), bark.add(v3(top[0], -5.0, top[2]) + nrm_w * fr_[i] * 0.3, nrm_w, shade(BARK_DARK, 0.8))))
                    for i in range(4):
                        if side > 0: bark.quad(ids[i][0], ids[i][1], ids[i + 1][1], ids[i + 1][0])
                        else: bark.quad(ids[i][0], ids[i + 1][0], ids[i + 1][1], ids[i][1])
        top = pts[-1]
        for bi, (bx, by, bz, rx, ry, rz) in enumerate(blobs):
            c = v3(bx, by * height, bz)
            phase = rng.random()
            # branch from trunk to blob
            t_att = max(0.35, min(0.95, (c[1] - ry * 0.7 + 0.6) / (crown_y + 0.6 + 0.2 * height)))
            ia = min(rings, int(t_att * rings))
            if lod == 0:
                branch_tube(bark, rng, pts[ia], c - UP * ry * 0.35, radii[ia] * 0.55, trunk_r * 0.12, 6, BARK, winds[ia][0], 0.3)
            n = int(density * (rx * rx + ry * ry + rz * rz) / (card * card) * (1.0 if lod == 0 else 0.22))
            canopy(leaf, core, rng, c, (rx, ry, rz), card * (1.0 if lod == 0 else 1.7), n, col_lo, col_hi, cells, height, phase,
                   core_scale=0.6 if lod == 0 else 0.72, lod=lod)
        if False and vines and lod == 0:
            for k in range(vines):
                b = rng.choice(blobs)
                a = rng.uniform(0, math.tau)
                x = b[0] + math.cos(a) * b[3] * 0.75; z = b[2] + math.sin(a) * b[5] * 0.75
                y0 = b[1] * height - b[4] * 0.5
                L = rng.uniform(2.0, 5.5)
                w_ = 0.07
                prev = None
                for i in range(6):
                    t = i / 5
                    p = v3(x + 0.15 * math.sin(t * 6 + k), y0 - L * t, z + 0.15 * math.cos(t * 5 + k))
                    col = mix(LEAF_DEEP, LEAF_MID, t)
                    n_ = v3(math.cos(a), 0.3, math.sin(a))
                    sd = v3(-math.sin(a), 0, math.cos(a)) * w_ * (1.2 - 0.6 * t)
                    cur = (leaf.add(p - sd, n_, col, (0.6, 0.6), (0.4 + 0.6 * t, k * 0.37)), leaf.add(p + sd, n_, col, (0.62, 0.6), (0.4 + 0.6 * t, k * 0.37)))
                    if prev:
                        leaf.quad(prev[0], prev[1], cur[1], cur[0])
                    prev = cur
        emit(name, 'bark', lod, bark)
        emit(name, 'leaf', lod, leaf)
        emit(name, 'solid', lod, core)


# ------------------------------------------------------------------ small plants
def banana(name, seed):
    for lod in (0, 1):
        rng = random.Random(seed)
        bark, fr, solid = MB(), MB(), MB()
        H = 2.3
        pts = [v3(0.04 * math.sin(i), -0.3 + i * (H + 0.3) / 6, 0.03 * math.cos(i * 2)) for i in range(7)]
        cols = [mix(hexc('#7a8c45'), hexc('#a9c064'), i / 6) for i in range(7)]
        tube(bark, pts, [0.2 - 0.014 * i * i * 0.25 for i in range(7)], 8 if lod == 0 else 5, cols, [(0.1 * (i / 6) ** 2, 0) for i in range(7)], cap=True)
        leaves = 9 if lod == 0 else 5
        for k in range(leaves):
            yaw = k * 2.39996 + rng.uniform(-0.3, 0.3)
            elev = math.radians(rng.uniform(28, 72) - 4 * k)
            L = rng.uniform(1.9, 2.7)
            W = rng.uniform(0.5, 0.68)
            out = v3(math.cos(yaw), 0, math.sin(yaw)); side = v3(-math.sin(yaw), 0, math.cos(yaw))
            seg = 7 if lod == 0 else 4
            p = pts[-1] - UP * 0.1
            ca = mix(LEAF_MID, LEAF_LIGHT, rng.uniform(0.1, 0.7)); phase = rng.random()
            prev = None
            droop = math.radians(rng.uniform(70, 115))
            for i in range(seg + 1):
                t = i / seg
                a = elev - droop * t ** 1.6
                d = out * math.cos(a) + UP * math.sin(a)
                nrm = norm(np.cross(side, d))
                w = W * (math.sin(math.pi * min(1, 0.12 + 0.88 * t)) ** 0.6) * (1 if t < 0.97 else 0.2)
                fold = 0.22
                col = mix(shade(ca, 0.78), ca, t)
                wd = (0.25 + 0.75 * t, phase)
                row = (fr.add(p - side * w * 0.5 + nrm * w * fold, norm(nrm - side * 0.4), shade(col, 1.05), (0, t), wd),
                       fr.add(p, nrm, mix(col, hexc('#c8d67a'), 0.5), (0.5, t), wd),
                       fr.add(p + side * w * 0.5 + nrm * w * fold, norm(nrm + side * 0.4), shade(col, 0.95), (1, t), wd))
                if prev:
                    fr.quad(prev[0], prev[1], row[1], row[0]); fr.quad(prev[1], prev[2], row[2], row[1])
                prev = row
                p = p + d * (L / seg)
        if lod == 0:  # banana bunch
            c0 = pts[-1] + v3(0.25, -0.45, 0.1)
            for k in range(9):
                a = k * 0.7
                sphere(solid, c0 + v3(math.cos(a) * 0.08, -0.05 * k, math.sin(a) * 0.08), 0.07, hexc('#e3c53a'), 5, wind=(0.2, 0), squash=(0.7, 1.5, 0.7))
        emit(name, 'bark', lod, bark); emit(name, 'frond', lod, fr); emit(name, 'solid', lod, solid)


def fern(name, seed):
    rng = random.Random(seed)
    fr = MB()
    for k in range(8):
        yaw = k * 2.39996 + rng.uniform(-0.3, 0.3)
        L = rng.uniform(0.65, 1.1)
        ca = mix(LEAF_DEEP, LEAF_MID, rng.uniform(0.3, 0.9)); cb = mix(LEAF_MID, LEAF_LIGHT, rng.uniform(0.3, 1.0))
        frond(fr, rng, v3(0, 0.03, 0), yaw, math.radians(rng.uniform(38, 72)), L, 11, math.radians(rng.uniform(70, 110)), L * 0.2, ca, cb,
              width=0.075, phase=rng.random(), fold=0.2, wbase=0.1, rib_sides=0, tri_leaf=True)
    emit(name, 'frond', 0, fr)


def bush(name, seed, flowers=False):
    rng = random.Random(seed)
    leaf, core, solid = MB(), MB(), MB()
    blobs = [(0, 0.55, 0, 0.75, 0.6, 0.75), (0.5, 0.4, 0.2, 0.5, 0.42, 0.5), (-0.4, 0.42, -0.35, 0.52, 0.42, 0.5), (0.05, 0.38, -0.55, 0.42, 0.36, 0.42)]
    lo, hi = (hexc('#9db894'), hexc('#ffffe8')) if not flowers else (hexc('#b4c8a4'), hexc('#ffffff'))
    for (x, y, z, rx, ry, rz) in blobs:
        canopy(leaf, core, rng, v3(x, y, z), (rx, ry, rz), 0.95, int(26 * (rx * rx + ry * ry + rz * rz) / 0.38), lo, hi, [2, 0] if not flowers else [3, 3, 1], 1.2, rng.random(), core_scale=0.7, top_bias=0.45)
    if flowers:
        palette = [hexc('#f25c8a'), hexc('#ffffff'), hexc('#ffd23f'), hexc('#ff7a3d'), hexc('#e94f6f')]
        col = rng.choice(palette)
        for k in range(0):
            b = rng.choice(blobs)
            d = norm(v3(rng.gauss(0, 1), abs(rng.gauss(0.6, 0.6)), rng.gauss(0, 1)))
            p = v3(b[0] + d[0] * b[3] * 1.05, b[1] + d[1] * b[4] * 1.05, b[2] + d[2] * b[5] * 1.05)
            flower(solid, rng, p, d, 0.11, col if rng.random() < 0.8 else rng.choice(palette), (0.5, rng.random()))
    emit(name, 'leaf', 0, leaf); emit(name, 'solid', 0, core)
    if flowers:
        emit(name, 'frond', 0, solid)


def flower(mb, rng, p, d, r, col, wind):
    t1 = norm(np.cross(d, UP if abs(d[1]) < 0.9 else v3(1, 0, 0))); t2 = np.cross(d, t1)
    c = mb.add(p + d * 0.02, d, hexc('#ffe36b'), (0, 0), wind)
    ring = []
    for k in range(10):
        a = k * math.tau / 10
        rr = r if k % 2 == 0 else r * 0.45
        ring.append(mb.add(p + (t1 * math.cos(a) + t2 * math.sin(a)) * rr - d * 0.02, norm(d + UP * 0.3), col if k % 2 == 0 else shade(col, 0.8), (0, 0), wind))
    for k in range(10):
        mb.tri(c, ring[k], ring[(k + 1) % 10])


# ------------------------------------------------------------------ rocks & wood
def rocks():
    rng = random.Random(11)
    emit('rockA', 'rock', 0, rock(rng, (0.55, 0.4, 0.5), subdiv=2, planes=6, amp=0.2), custom_normals=False, sharp_angle=38)
    emit('rockB', 'rock', 0, rock(rng, (1.5, 1.05, 1.25), subdiv=3, planes=9, amp=0.25), custom_normals=False, sharp_angle=36)
    big = MB()
    for (off, size) in ((v3(0, 0.4, 0), (3.2, 2.6, 2.7)), (v3(2.3, -0.1, 0.9), (1.9, 1.5, 1.8)), (v3(-1.6, -0.3, -1.7), (1.7, 1.2, 1.5))):
        big.merge(rock(rng, size, subdiv=3, planes=10, amp=0.27, sink=0.45), t=off)
    emit('rockC', 'rock', 0, big, custom_normals=False, sharp_angle=36)


def driftwood():
    rng = random.Random(5)
    mb = MB()
    pts = [v3(-1.4 + i * 0.47, 0.12 + 0.1 * math.sin(i * 1.3), 0.18 * math.sin(i * 0.9)) for i in range(7)]
    tube(mb, pts, [0.13, 0.15, 0.14, 0.13, 0.11, 0.09, 0.06], 7, [shade(hexc('#b8a892'), 0.85 + 0.2 * rng.random()) for _ in range(7)], [(0, 0)] * 7)
    branch_tube(mb, rng, pts[3], pts[3] + v3(0.3, 0.5, 0.45), 0.07, 0.025, 5, hexc('#b8a892'), 0, 0)
    branch_tube(mb, rng, pts[5], pts[5] + v3(0.2, 0.3, -0.5), 0.05, 0.02, 5, hexc('#ad9c86'), 0, 0)
    emit('driftwood', 'solid', 0, mb)


# ------------------------------------------------------------------ props
def plank(mb, rng, center, half, base=WOOD_OLD, yaw=0.0, tilt=0.0):
    c = shade(mix(base, WOOD_PALE, rng.uniform(0, 0.5)), rng.uniform(0.82, 1.08))
    M = rot_y(yaw + rng.uniform(-0.012, 0.012)) @ rot_z(tilt + rng.uniform(-0.01, 0.01))
    box(mb, center, half, c, M=M, top_col=shade(c, 1.08))


def pier():
    rng = random.Random(3)
    mb = MB()
    L, W, deck = 46.0, 3.2, 1.55
    z = -2.0
    while z < L - 0.2:        # deck planks (pier runs along +Z from the shore)
        w = rng.uniform(0.24, 0.32)
        if rng.random() > 0.035:
            plank(mb, rng, (rng.uniform(-0.03, 0.03), deck - 0.04 + rng.uniform(-0.012, 0.012), z + w / 2), (W / 2 + rng.uniform(-0.05, 0.06), 0.04, w / 2 - 0.012))
        z += w
    for x in (-W / 2 + 0.3, W / 2 - 0.3):   # stringers
        box(mb, (x, deck - 0.2, L / 2 - 1), (0.09, 0.12, L / 2 + 1), shade(WOOD_OLD, 0.7))
    zz = 0.5
    while zz < L:
        for sx in (-1, 1):                  # piles
            top = deck + (0.75 if int(zz) % 9 == 0 else 0.12) + rng.uniform(0, 0.08)
            x = sx * (W / 2 - 0.12)
            cols = [shade(hexc('#5b6b4c'), 0.7), shade(WOOD_OLD, 0.62), shade(WOOD_OLD, 0.85), shade(WOOD_OLD, 0.95)]
            tube(mb, [v3(x, -7, zz), v3(x, 0.2, zz), v3(x, deck, zz), v3(x, top, zz)], [0.17, 0.16, 0.15, 0.14], 8, cols, [(0, 0)] * 4)
            if top > deck + 0.5:            # rope wrap
                cylinder(mb, v3(x, top - 0.28, zz), v3(x, top - 0.12, zz), 0.17, 0.17, 8, hexc('#d7c49a'))
        box(mb, (0, deck - 0.42, zz), (W / 2 - 0.1, 0.07, 0.07), shade(WOOD_OLD, 0.66))
        zz += 4.5
    # end platform
    for i in range(18):
        plank(mb, rng, (0, deck - 0.035, L + 0.15 + i * 0.3), (3.2, 0.04, 0.138))
    for sx in (-1, 1):
        for zz in (L + 0.3, L + 5.2):
            tube(mb, [v3(sx * 3.05, -7, zz), v3(sx * 3.05, deck + 0.9, zz)], [0.18, 0.15], 8, [shade(WOOD_OLD, 0.6), WOOD_OLD], [(0, 0)] * 2)
        box(mb, (sx * 3.05, deck + 0.75, L + 2.75), (0.05, 0.05, 2.45), WOOD_PALE)   # rail
    # lantern post
    cylinder(mb, v3(2.9, deck, L + 0.3), v3(2.9, deck + 2.6, L + 0.3), 0.07, 0.06, 6, shade(WOOD_OLD, 0.8))
    box(mb, (2.6, deck + 2.5, L + 0.3), (0.35, 0.04, 0.04), shade(WOOD_OLD, 0.8))
    box(mb, (2.35, deck + 2.2, L + 0.3), (0.11, 0.16, 0.11), hexc('#ffd98a'))
    box(mb, (2.35, deck + 2.38, L + 0.3), (0.14, 0.03, 0.14), hexc('#3a3a3a'))
    # ladder
    for sx in (-0.3, 0.3):
        box(mb, (sx - 2.2, deck - 1.2, L + 5.55), (0.04, 1.5, 0.04), WOOD)
    for i in range(6):
        box(mb, (-2.2, deck - 0.3 - i * 0.42, L + 5.55), (0.3, 0.03, 0.045), WOOD_PALE)
    # crates & barrel
    box(mb, (-2.3, deck + 0.35, L + 1.2), (0.4, 0.35, 0.4), hexc('#b58a55'), M=rot_y(0.3))
    box(mb, (-2.2, deck + 0.95, L + 1.25), (0.3, 0.25, 0.3), hexc('#c49a62'), M=rot_y(-0.2))
    tube(mb, [v3(-1.2, deck, L + 0.9), v3(-1.2, deck + 0.3, L + 0.9), v3(-1.2, deck + 0.6, L + 0.9), v3(-1.2, deck + 0.9, L + 0.9)], [0.3, 0.36, 0.36, 0.3], 10,
         [hexc('#8a5c36'), hexc('#9b6a3f'), hexc('#9b6a3f'), hexc('#8a5c36')], [(0, 0)] * 4)
    emit('pier', 'solid', 0, mb)


def boat():
    rng = random.Random(8)
    hull, solid = MB(), MB()
    L = 1.9
    stations = 13
    rows = []
    for i in range(stations):
        x = -L + 2 * L * i / (stations - 1)
        t = x / L
        w = 0.72 * (1 - abs(t) ** (2.4 if t > 0 else 3.5)) ** 0.62 + (0.02 if t > 0 else 0.16 * (1 - abs(t) ** 6))
        sheer = 0.52 + 0.22 * max(0, t) ** 2 + 0.05 * t * t
        row = []
        for j in range(9):
            u = -1 + 2 * j / 8
            y = sheer * abs(u) ** 2.0 - 0.02
            z = w * math.copysign(abs(u) ** 0.75, u)
            n = norm(v3(0, -(1 - abs(u)) - 0.15, u))
            strake = int(abs(u) * 3.99)
            col = [hexc('#d9534a'), hexc('#f3efe4'), hexc('#f3efe4'), hexc('#2d6f8e')][strake]
            row.append(hull.add(v3(x, y, z), n, shade(col, 0.82 + 0.2 * abs(u)), (0, 0), (0, 0)))
        rows.append(row)
    for i in range(stations - 1):
        for j in range(8):
            hull.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j])
    for x in (-0.9, 0.1, 1.0):    # thwarts
        wseat = 0.62 if abs(x) < 0.95 else 0.5
        box(solid, (x, 0.34, 0), (0.13, 0.025, wseat), WOOD_PALE)
    box(solid, (0, 0.03, 0), (1.5, 0.02, 0.3), shade(WOOD, 0.8))  # floor board
    for sgn in (-1, 1):           # oars
        M = rot_y(0.12 * sgn) @ rot_z(0.06)
        box(solid, (0.1, 0.42, 0.45 * sgn), (1.15, 0.022, 0.022), WOOD, M=M)
        box(solid, (1.25, 0.47, 0.58 * sgn), (0.28, 0.012, 0.08), WOOD_PALE, M=M)
    emit('boat', 'frond', 0, hull)   # double-sided
    emit('boat', 'solid', 0, solid)


def cave_portal():
    rng = random.Random(21)
    rk, dark, solid, vine = MB(), MB(), MB(), MB()
    Wd, Ht = 2.3, 4.6   # half width, height of the opening; portal faces +Z, tunnel goes to -Z
    n = 13
    for k in range(n):
        t = k / (n - 1)
        a = math.pi * t
        if t < 0.22 or t > 0.78:
            x = -Wd - 0.5 if t < 0.5 else Wd + 0.5
            y = (t / 0.22 if t < 0.5 else (1 - t) / 0.22) * 2.6 + 0.2
        else:
            aa = (t - 0.22) / 0.56 * math.pi
            x = -math.cos(aa) * (Wd + 0.5); y = 2.8 + math.sin(aa) * (Ht - 2.0)
        s = rng.uniform(1.1, 1.7)
        r = rock(rng, (s, s * rng.uniform(0.8, 1.1), s * rng.uniform(0.9, 1.3)), subdiv=2, planes=7, amp=0.24, base_col=(0.5, 0.48, 0.45), sink=0.9)
        rk.merge(r, M=rot_y(rng.uniform(0, 6)), t=v3(x, y, rng.uniform(-0.5, 0.3)))
    for k in range(5):   # boulders at the feet
        s = rng.uniform(0.5, 0.9)
        r = rock(rng, (s, s * 0.8, s), subdiv=2, planes=6, amp=0.22, base_col=(0.5, 0.48, 0.45))
        rk.merge(r, t=v3(rng.choice([-1, 1]) * rng.uniform(2.6, 4.2), 0.15, rng.uniform(0.6, 2.2)))
    for k in range(9):   # a second, larger course of rock that keys the arch into the cliff behind it
        t = k / 8
        aa = math.pi * t
        s = rng.uniform(1.6, 2.3)
        r = rock(rng, (s, s * rng.uniform(0.8, 1.0), s), subdiv=2, planes=7, amp=0.24, base_col=(0.5, 0.48, 0.45), sink=0.9)
        rk.merge(r, M=rot_y(rng.uniform(0, 6)), t=v3(-math.cos(aa) * (Wd + 1.9), 0.6 + math.sin(aa) * (Ht + 0.9), -1.2 - 0.9 * math.sin(aa)))
    # the dark mouth: a shallow leaning recess that reads as a deep opening (phase 4 builds the real interior)
    segs = 14
    lean = lambda y: 0.15 - 0.2 * y      # follows the cliff, which leans back as it rises
    rim = []
    for j in range(segs + 1):
        a = math.pi * j / segs
        x = -math.cos(a) * (Wd + 0.9); y = math.sin(a) * (Ht + 0.6) if 0 < j < segs else -0.4
        rim.append(dark.add(v3(x, y, lean(y)), v3(0, 0, 1), (0.05, 0.045, 0.04), (0, 0), (0, 0)))
    inner = []
    for j in range(segs + 1):
        a = math.pi * j / segs
        x = -math.cos(a) * (Wd - 0.5); y = 0.3 + math.sin(a) * (Ht - 1.3)
        inner.append(dark.add(v3(x, y, lean(y)), v3(0, 0, 1), (0.004, 0.004, 0.006), (0, 0), (0, 0)))
    for j in range(segs):
        dark.quad(rim[j], rim[j + 1], inner[j + 1], inner[j])
    ctr = dark.add(v3(0, 1.6, lean(1.6)), v3(0, 0, 1), (0, 0, 0), (0, 0), (0, 0))
    for j in range(segs):
        dark.tri(inner[j], inner[j + 1], ctr)
    dark.tri(inner[0], ctr, inner[segs])
    # barrier: phase 4 opens the cave
    for (y, tilt) in ((1.0, 0.1), (1.9, -0.14)):
        plank(solid, rng, (0, y, 0.95), (2.6, 0.11, 0.035), base=WOOD, tilt=tilt)
    for x in (-2.2, 2.2):
        cylinder(solid, v3(x, -0.3, 0.9), v3(x, 2.5, 0.9), 0.09, 0.08, 6, shade(WOOD_OLD, 0.8))
    # hanging vines over the lintel
    for k in range(16):
        x = rng.uniform(-Wd - 0.6, Wd + 0.6)
        y0 = 2.8 + math.sqrt(max(0, 1 - (x / (Wd + 0.9)) ** 2)) * (Ht - 1.7) + rng.uniform(-0.2, 0.3)
        L = rng.uniform(0.8, 2.6)
        prevv = None
        for i in range(6):
            t = i / 5
            p = v3(x + 0.1 * math.sin(t * 5 + k), y0 - L * t, 1.0 + 0.05 * math.cos(t * 4 + k))
            col = mix(LEAF_DEEP, LEAF_LIGHT, t * 0.8)
            wv = 0.09 * (1.2 - 0.7 * t)
            cur = (vine.add(p - v3(wv, 0, 0), v3(0, 0.3, 1), col, (0.6, 0.6), (0.2 + 0.8 * t, k * 0.3)), vine.add(p + v3(wv, 0, 0), v3(0, 0.3, 1), col, (0.62, 0.6), (0.2 + 0.8 * t, k * 0.3)))
            if prevv:
                vine.quad(prevv[0], prevv[1], cur[1], cur[0])
            prevv = cur
    emit('cave', 'rock', 0, rk, custom_normals=False, sharp_angle=38)
    emit('cave', 'dark', 0, dark)
    emit('cave', 'solid', 0, solid)
    emit('cave', 'frond', 0, vine)


def campfire():
    rng = random.Random(13)
    rk, solid = MB(), MB()
    for k in range(10):
        a = k * math.tau / 10 + rng.uniform(-0.1, 0.1)
        s = rng.uniform(0.2, 0.3)
        rk.merge(rock(rng, (s, s * 0.75, s * 1.1), subdiv=1, planes=4, amp=0.18, base_col=(0.6, 0.58, 0.55)), M=rot_y(a), t=v3(math.cos(a) * 0.85, 0.08, math.sin(a) * 0.85))
    for k in range(5):   # teepee logs
        a = k * math.tau / 5 + 0.3
        p0 = v3(math.cos(a) * 0.5, 0.05, math.sin(a) * 0.5); p1 = v3(-math.cos(a) * 0.08, 0.75, -math.sin(a) * 0.08)
        cylinder(solid, p0, p1, 0.075, 0.06, 6, shade(hexc('#5a4332'), rng.uniform(0.8, 1.1)), col1=hexc('#2c241f'))
    cylinder(solid, v3(0, 0.0, 0), v3(0, 0.06, 0), 0.62, 0.55, 10, hexc('#2a2623'), col1=hexc('#3a3330'))  # ash bed
    # log seats
    for (x, z, yaw) in ((2.2, 0.4, 1.4), (-1.6, 1.7, -0.6)):
        M = rot_y(yaw)
        p0 = M @ v3(-0.95, 0.24, 0) + v3(x, 0, z); p1 = M @ v3(0.95, 0.24, 0) + v3(x, 0, z)
        tube(solid, [p0, p1], [0.27, 0.25], 9, [hexc('#7a5c44'), hexc('#84654a')], [(0, 0)] * 2)
        cylinder(solid, p0 + (p0 - p1) * 0.005, p0 + (p0 - p1) * 0.006, 0.25, 0.0, 9, hexc('#d0b488'), cap=False)
    # woodpile
    for i in range(5):
        cylinder(solid, v3(-2.4, 0.09 + 0.16 * (i // 3), -1.2 + 0.19 * (i % 3) + 0.09 * (i // 3)), v3(-1.6, 0.09 + 0.16 * (i // 3), -1.25 + 0.19 * (i % 3) + 0.09 * (i // 3)), 0.085, 0.08, 6, shade(hexc('#7a5c44'), rng.uniform(0.85, 1.1)))
    emit('campfire', 'rock', 0, rk, custom_normals=False, sharp_angle=40)
    emit('campfire', 'solid', 0, solid)


def beach_set():
    rng = random.Random(17)
    mb, cloth = MB(), MB()
    # lounge chair (faces +Z)
    for sx in (-0.33, 0.33):
        box(mb, (sx, 0.2, 0.25), (0.03, 0.03, 0.95), WOOD)
        for z in (-0.55, 0.95):
            box(mb, (sx, 0.1, z), (0.03, 0.1, 0.03), shade(WOOD, 0.85))
    for i in range(9):     # seat slats
        box(mb, (0, 0.245, -0.05 + i * 0.14), (0.36, 0.012, 0.055), mix(WOOD, WOOD_PALE, rng.random() * 0.6))
    # raised backrest: 0.62 rad above the seat, the angle of the torso in the 'lounge' pose (src/player/character/poses.ts)
    Mb = rot_x(0.62)
    hinge = v3(0, 0.275, -0.07)
    for i in range(6):
        c = hinge + Mb @ v3(0, 0, -0.07 - i * 0.14)
        box(mb, c, (0.36, 0.012, 0.055), mix(WOOD, WOOD_PALE, rng.random() * 0.6), M=Mb)
    box(mb, hinge + Mb @ v3(0, -0.005, -0.86), (0.36, 0.022, 0.025), WOOD, M=Mb)          # top rail
    for sx in (-0.33, 0.33):
        box(mb, hinge + Mb @ v3(sx, -0.03, -0.43), (0.03, 0.03, 0.46), WOOD, M=Mb)       # back side rails
        box(mb, (sx, 0.42, -0.62), (0.024, 0.2, 0.024), shade(WOOD, 0.85), M=rot_x(-0.12))  # props holding the back up
    box(mb, (0, 0.27, -0.63), (0.33, 0.02, 0.02), shade(WOOD, 0.85))
    # towel over the seat and up the back, with a small pillow
    for i in range(8):
        col = hexc('#ffffff') if i % 2 else hexc('#3fb8c4')
        box(cloth, (0, 0.262, 0.0 + i * 0.125), (0.3, 0.006, 0.0625), col)
    for i in range(6):
        col = hexc('#3fb8c4') if i % 2 else hexc('#ffffff')
        box(cloth, hinge + Mb @ v3(0, 0.02, -0.075 - i * 0.125), (0.3, 0.006, 0.0625), col, M=Mb)
    box(cloth, hinge + Mb @ v3(0, 0.055, -0.7), (0.2, 0.032, 0.085), hexc('#f4ead2'), M=Mb)
    emit('chair', 'solid', 0, mb); emit('chair', 'frond', 0, cloth)
    # umbrella
    um, canopy_ = MB(), MB()
    cylinder(um, v3(0, -0.4, 0), v3(0, 2.45, 0), 0.03, 0.025, 6, hexc('#e8e2d2'))
    top = v3(0, 2.5, 0)
    panels = 10
    for k in range(panels):
        a0, a1 = k * math.tau / panels, (k + 1) * math.tau / panels
        col = hexc('#f2644f') if k % 2 else hexc('#fff6e6')
        r, drop = 1.55, 0.55
        m0 = v3(math.cos(a0) * r * 0.55, 2.5 - drop * 0.38, math.sin(a0) * r * 0.55); m1 = v3(math.cos(a1) * r * 0.55, 2.5 - drop * 0.38, math.sin(a1) * r * 0.55)
        e0 = v3(math.cos(a0) * r, 2.5 - drop, math.sin(a0) * r); e1 = v3(math.cos(a1) * r, 2.5 - drop, math.sin(a1) * r)
        am = (a0 + a1) / 2
        n = norm(v3(math.cos(am) * 0.5, 1, math.sin(am) * 0.5))
        t_ = canopy_.add(top, UP, col, (0, 0), (0.1, 0)); i0 = canopy_.add(m0, n, col, (0, 0), (0.15, 0)); i1 = canopy_.add(m1, n, col, (0, 0), (0.15, 0))
        j0 = canopy_.add(e0, n, shade(col, 0.92), (0, 0), (0.3, 0.2)); j1 = canopy_.add(e1, n, shade(col, 0.92), (0, 0), (0.3, 0.2))
        canopy_.tri(t_, i1, i0); canopy_.quad(i0, i1, j1, j0)
        cylinder(um, v3(0, 2.2, 0), e0 - UP * 0.02, 0.008, 0.006, 3, hexc('#cfc8b8'), cap=False)
    emit('umbrella', 'solid', 0, um); emit('umbrella', 'frond', 0, canopy_)
    # surfboards stuck in the sand
    sb = MB()
    for bi, (col, stripe, x, lean) in enumerate(((hexc('#ffd447'), hexc('#ff7a3d'), -0.7, 0.12), (hexc('#42c2c9'), hexc('#ffffff'), 0.0, -0.05), (hexc('#f2678c'), hexc('#fff1d6'), 0.75, 0.16))):
        M = rot_z(lean) @ rot_y(0.2 * (bi - 1))
        rowsb = []
        for i in range(11):
            t = i / 10
            y = -0.35 + 2.3 * t
            w = 0.27 * math.sin(math.pi * min(1, 0.1 + 0.9 * t)) ** 0.55 * (1 if t < 0.98 else 0.3)
            c = stripe if 0.42 < t < 0.5 or 0.55 < t < 0.58 else col
            pl = [M @ v3(-w, y, 0) + v3(x, 0, 0), M @ v3(0, y, 0.035) + v3(x, 0, 0), M @ v3(w, y, 0) + v3(x, 0, 0)]
            rowsb.append((sb.add(pl[0], M @ v3(-0.5, 0, 1), c), sb.add(pl[1], M @ v3(0, 0, 1), c), sb.add(pl[2], M @ v3(0.5, 0, 1), c)))
        for i in range(10):
            sb.quad(rowsb[i][0], rowsb[i][1], rowsb[i + 1][1], rowsb[i + 1][0]); sb.quad(rowsb[i][1], rowsb[i][2], rowsb[i + 1][2], rowsb[i + 1][1])
    emit('surfboards', 'frond', 0, sb)
    # signpost
    sp = MB()
    cylinder(sp, v3(0, -0.4, 0), v3(0, 2.3, 0), 0.07, 0.06, 6, shade(WOOD_OLD, 0.85))
    for (y, yaw, col) in ((2.0, 0.3, WOOD_PALE), (1.65, -1.2, WOOD), (1.3, 2.4, WOOD_PALE)):
        M = rot_y(yaw)
        box(sp, M @ v3(0.42, 0, 0.07) + v3(0, y, 0), (0.48, 0.11, 0.02), col, M=M)
        tipc = M @ v3(0.98, 0, 0.07) + v3(0, y, 0)
        box(sp, tipc, (0.09, 0.075, 0.02), col, M=M @ rot_z(math.pi / 4))
    emit('signpost', 'solid', 0, sp)
    # starfish + shells
    st = MB()
    c = st.add(v3(0, 0.035, 0), UP, hexc('#ff8a4a'))
    ring = []
    for k in range(10):
        a = k * math.tau / 10
        r = 0.16 if k % 2 == 0 else 0.055
        ring.append(st.add(v3(math.cos(a) * r, 0.006, math.sin(a) * r), norm(v3(math.cos(a) * 0.4, 1, math.sin(a) * 0.4)), hexc('#f26a3d') if k % 2 == 0 else hexc('#ff9d5c')))
    for k in range(10):
        st.tri(c, ring[(k + 1) % 10], ring[k])
    emit('starfish', 'solid', 0, st)
    sh = MB()
    sphere(sh, v3(0, 0.03, 0), 0.09, hexc('#f6e9da'), 6, squash=(1, 0.45, 0.8), col_top=hexc('#f4c9b0'))
    emit('shell', 'solid', 0, sh)


# ------------------------------------------------------------------ build
print('building models…')
# palm('palm', 1, 9.5, 0.16, 19, 4.3)    # remodelled in scenery_plants.py (plants.glb)
# palm('palmB', 2, 6.8, 0.3, 16, 3.7)    # remodelled in scenery_plants.py (plants.glb)
tree('treeA', 31, 10.5, 0.42,
     [(0.0, 0.93, 0.0, 3.3, 2.5, 3.3), (2.4, 0.78, 0.6, 2.4, 1.9, 2.4), (-2.2, 0.8, -1.0, 2.5, 1.9, 2.5), (0.4, 0.74, -2.5, 2.1, 1.7, 2.1), (-0.6, 0.76, 2.4, 2.2, 1.7, 2.2)],
     card=2.3, density=26.0, col_lo=hexc('#9fb89a'), col_hi=hexc('#fffbe0'), cells=[0, 0, 2])
tree('treeB', 32, 13.5, 0.36,
     [(0.0, 0.95, 0.0, 2.3, 2.2, 2.3), (1.3, 0.8, 0.5, 2.0, 1.6, 2.0), (-1.3, 0.72, -0.6, 2.1, 1.5, 2.1), (0.3, 0.62, -1.4, 1.7, 1.3, 1.7), (-0.2, 0.56, 1.5, 1.6, 1.2, 1.6)],
     card=2.0, density=26.0, col_lo=hexc('#a8c090'), col_hi=hexc('#ffffe6'), cells=[1, 1, 2], lean=0.07)
tree('treeC', 33, 19.0, 0.85,
     [(0.0, 0.95, 0.0, 5.0, 2.9, 5.0), (4.6, 0.84, 1.2, 3.6, 2.2, 3.6), (-4.4, 0.85, -1.4, 3.7, 2.3, 3.7), (1.0, 0.83, -4.8, 3.4, 2.1, 3.4), (-1.2, 0.82, 4.7, 3.5, 2.2, 3.5),
      (3.6, 0.74, -3.6, 2.6, 1.7, 2.6), (-3.8, 0.75, 3.4, 2.7, 1.7, 2.7), (3.9, 0.76, 3.9, 2.5, 1.6, 2.5), (-3.5, 0.74, -3.9, 2.5, 1.6, 2.5)],
     card=2.9, density=24.0, col_lo=hexc('#8fae8e'), col_hi=hexc('#f6ffe0'), cells=[0, 2, 2], buttress=1.0, vines=14, lean=0.02)
# banana('banana', 41)    # remodelled in scenery_plants.py (plants.glb)
fern('fern', 51)
bush('bush', 61)
bush('flowerBush', 62, flowers=True)
rocks()
driftwood()
pier()
boat()
cave_portal()
# campfire()    # remodelled in scenery_plants.py (plants.glb)
beach_set()

def summit_marker():
    """Cairn with a weathered flag: the reward for reaching the peak."""
    rng = random.Random(77)
    rk, solid, flag = MB(), MB(), MB()
    y = 0.0
    for k, s in enumerate((0.62, 0.5, 0.42, 0.33, 0.25, 0.18)):
        r = rock(rng, (s, s * 0.55, s * rng.uniform(0.85, 1.0)), subdiv=2, planes=6, amp=0.2, base_col=(0.6, 0.58, 0.54), sink=0.5)
        rk.merge(r, M=rot_y(rng.uniform(0, 6)), t=v3(rng.uniform(-0.05, 0.05) - 0.75, y + s * 0.25, rng.uniform(-0.05, 0.05)))
        y += s * 0.5
    for k in range(4):
        s = rng.uniform(0.22, 0.36)
        r = rock(rng, (s, s * 0.7, s), subdiv=2, planes=6, amp=0.2, base_col=(0.6, 0.58, 0.54))
        a = k * 1.7
        rk.merge(r, t=v3(math.cos(a) * 0.5, 0.05, math.sin(a) * 0.5))
    cylinder(solid, v3(0, -0.4, 0), v3(0.04, 3.3, 0), 0.055, 0.035, 7, WOOD_OLD)
    sphere(solid, v3(0.04, 3.34, 0), 0.07, hexc('#d9b24a'), 6)
    # pennant: a tapering cloth strip that the wind shader can wave
    N_ = 9
    prev = None
    for i in range(N_ + 1):
        t = i / N_
        x = 0.06 + 1.35 * t
        hh = 0.42 * (1 - 0.82 * t)
        col = mix(hexc('#e8473a'), hexc('#f2643f'), t)
        if 0.38 < t < 0.56:
            col = hexc('#fff2d0')
        w = (1.2 * t ** 1.2, 0.2)
        cur = (flag.add(v3(x, 3.18 - hh, 0), v3(0, 0.25, 1), col, (-1, 0), w), flag.add(v3(x, 3.18 + hh * 0.25, 0), v3(0, 0.25, 1), col, (-1, 0), w))
        if prev:
            flag.quad(prev[0], cur[0], cur[1], prev[1])
        prev = cur
    emit('summitMarker', 'rock', 0, rk, custom_normals=False, sharp_angle=38)
    emit('summitMarker', 'solid', 0, solid)
    emit('summitMarker', 'frond', 0, flag)


summit_marker()

from buildings import build_buildings  # noqa: E402
build_buildings(emit)

export_glb(os.path.join(OUT, 'props.glb'), OBJECTS)
print('exported', len(OBJECTS), 'objects →', os.path.join(OUT, 'props.glb'), os.path.getsize(os.path.join(OUT, 'props.glb')) // 1024, 'KB')
