"""Coconut palms, the banana plant and the camp, remodelled. They take the place of the models with the same names
in props.glb (src/core/Assets.ts lets scenery.glb override them).

Leaf uv, read by the `frond` material: u < 0 plain colour; v in 0..1 a broad leaf with a midrib at u = 0.5 and fine side veins;
v in 2..3 a palm leaflet folded along u = 0.5.
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, fnoise, hexc, mix, norm, rock, rot_axis, rot_x, rot_y, rot_z, shade, tube, v3
from skit import IRON, ROPE, lashing, lathe, sphere, torus

BARK_PALM = hexc('#8d7458')
BARK = hexc('#86684f')
LEAF_DEEP = hexc('#2a6327')
LEAF_MID = hexc('#47902f')
LEAF_LIGHT = hexc('#86c03f')
RACHIS = hexc('#b5bd62')
DRY = hexc('#a48a52')
DRY_DARK = hexc('#7a6238')
HARD = dict(custom_normals=False, sharp_angle=40)


def frame(axis):
    a = norm(np.array(axis, dtype=float))
    u = norm(np.cross(a, v3(0, 0, 1) if abs(a[2]) < 0.9 else v3(1, 0, 0)))
    return a, u, np.cross(a, u)


# ------------------------------------------------------------------ coconut palm
def palm_frond(fr, rng, origin, yaw, elev, length, pairs, droop, leaf_len, col_a, col_b, width, phase, wbase=0.25, rib_sides=4, rib_pts=9, fold=0.6, hang=0.3):
    """A feather leaf: an arching rachis with two rows of narrow, folded leaflets that hang from it."""
    out = v3(math.cos(yaw), 0, math.sin(yaw))
    side = v3(-math.sin(yaw), 0, math.cos(yaw))
    seg = pairs + 3
    pts, tangs = [], []
    p = np.array(origin, dtype=float)
    roll = rng.uniform(-0.35, 0.35)                      # the blade turns on edge towards the tip
    for i in range(seg + 1):
        t = i / seg
        a = elev - droop * (t ** 1.45)
        d = out * math.cos(a) + UP * math.sin(a)
        pts.append(p.copy()); tangs.append(d)
        p = p + d * (length / seg)
    wind = lambda t: (wbase + 0.75 * t ** 1.3, phase)
    idx = sorted(set(int(round(k * seg / (rib_pts - 1))) for k in range(rib_pts)))
    tube(fr, [pts[i] for i in idx], [0.05 * (1 - 0.86 * i / seg) + 0.006 for i in idx], rib_sides,
         [mix(RACHIS, col_a, (i / seg) ** 0.7) for i in idx], [wind(i / seg) for i in idx], cap=False, start_normal=UP)
    for i in range(2, seg + 1):
        t = i / seg
        prof = math.sin(math.pi * min(1.0, 0.05 + 0.9 * t)) ** 0.5
        if i == seg:
            prof = 0.5
        up_local = norm(np.cross(side, tangs[i]))
        sd = norm(side * math.cos(roll * t) + up_local * math.sin(roll * t))
        for sgn in (-1, 1):
            ll = leaf_len * prof * rng.uniform(0.88, 1.08)
            d0 = norm(sd * sgn + tangs[i] * (0.3 + 0.55 * t + (1.6 if i == seg else 0)) - up_local * fold * rng.uniform(0.6, 1.4))
            base = pts[i]
            mid = base + d0 * ll * 0.5 - UP * ll * hang * 0.25
            tip = base + d0 * ll - UP * ll * hang * rng.uniform(0.7, 1.5)
            wv = tangs[i] * width * (0.75 + 0.5 * prof)
            n = norm(np.cross(d0, tangs[i]) * sgn)
            if n[1] < 0:
                n = -n
            n = norm(n + UP * 0.5)
            ca = mix(col_a, col_b, rng.uniform(0.0, 0.45) + 0.2 * t)
            cb = mix(col_a, col_b, rng.uniform(0.5, 1.0))
            w0, w1 = wind(t), (wind(t)[0] + 0.22, phase + 0.13 * sgn)
            a_ = fr.add(base - wv * 0.42, n, shade(ca, 0.82), (0.0, 2.0), w0)
            b_ = fr.add(base + wv * 0.42, n, shade(ca, 0.82), (1.0, 2.0), w0)
            c_ = fr.add(mid + wv * 0.5, n, ca, (1.0, 2.5), w1)
            d_ = fr.add(mid - wv * 0.5, n, ca, (0.0, 2.5), w1)
            e_ = fr.add(tip, n, cb, (0.5, 3.0), (w1[0] + 0.15, w1[1]))
            fr.quad(a_, b_, c_, d_)
            fr.tri(d_, c_, e_)


def coconut(mb, c, axis, r, col, rng, seg=10, wind=(0.22, 0.0)):
    """A husked nut: three-sided ovoid with a pointed end, hanging from `c` along `axis`, with its scaly cap at the stalk."""
    a, u, v = frame(axis)
    rings = seg // 2 + 2
    ph = rng.uniform(0, math.tau)
    L = r * 1.22
    c = np.array(c, dtype=float) + a * L
    pale = mix(col, hexc('#d9cf8a'), 0.45)
    dark = shade(col, 0.72)
    prev = None
    for i in range(rings + 1):
        s = i / rings
        y = -math.cos(math.pi * s)
        rad = math.sin(math.pi * s) ** 0.8 * (1 - 0.16 * max(0.0, y))
        ring = []
        for j in range(seg):
            th = math.tau * j / seg
            tri = 1 + 0.075 * math.cos(3 * th + ph) * math.sin(math.pi * s)
            p = c + a * (y * L) + (u * math.cos(th) + v * math.sin(th)) * rad * r * tri
            streak = 0.9 + 0.2 * fnoise(v3(th * 1.5, y * 0.6, ph), 1.0, 2)
            cc = shade(mix(pale, mix(col, dark, max(0.0, y)), min(1.0, (y + 1) * 1.1)), streak)
            ring.append(mb.add(p, norm(p - c + a * y * 0.1), cc, (-1, 0), wind))
        if prev:
            for j in range(seg):
                k = (j + 1) % seg
                mb.quad(prev[j], prev[k], ring[k], ring[j])
        prev = ring
    # calyx: a rosette of scales round the stalk
    top = c - a * L
    cap_c = hexc('#6a5632')
    tipv = mb.add(top - a * 0.02, -a, shade(cap_c, 0.8), (-1, 0), wind)
    rim = []
    for j in range(6):
        th = math.tau * j / 6 + ph
        d = u * math.cos(th) + v * math.sin(th)
        rim.append(mb.add(top + a * (L * 0.2) + d * r * 0.56, norm(d - a), cap_c, (-1, 0), wind))
    for j in range(6):
        mb.tri(tipv, rim[(j + 1) % 6], rim[j])


def palm(emit, name, seed, height, lean, fronds_n, frond_len):
    for lod in (0, 1):
        rng = random.Random(seed)
        bark, fr, solid = MB(), MB(), MB()
        rings = 34 if lod == 0 else 9
        sides = 12 if lod == 0 else 5
        lean_dir = rng.uniform(0, math.tau)
        pts, radii, cols, winds = [], [], [], []
        for i in range(rings + 1):
            t = i / rings
            bend = lean * (t ** 1.7) * height
            sway = 0.25 * math.sin(t * math.pi * 1.2) * lean
            p = v3(math.cos(lean_dir) * bend + math.cos(lean_dir + 1.6) * sway, t * height - 0.5, math.sin(lean_dir) * bend + math.sin(lean_dir + 1.6) * sway)
            r = 0.165 + 0.12 * (1 - t) ** 1.5 + 0.24 * max(0, 1 - t * 8) ** 2 + 0.03 * max(0.0, t - 0.92) / 0.08
            if lod == 0:
                r *= 1.0 + 0.06 * (i % 2)                    # leaf-scar rings
            pts.append(p); radii.append(r)
            c = mix(shade(BARK_PALM, 0.76), BARK_PALM, (i % 2) * 0.8 if lod == 0 else 0.5)
            cols.append(shade(c, 0.84 + 0.26 * t))
            winds.append((0.22 * t * t, 0.0))
        tube(bark, pts, radii, sides, cols, winds, cap=True, start_normal=v3(1, 0, 0))
        top = pts[-1]
        axis = norm(pts[-1] - pts[-3])
        W = (0.22, 0.0)
        if lod == 0:
            # crown shaft wrapped in brown fibre, the stubs of fallen fronds below it, a spear leaf in the middle
            cylinder(bark, top - axis * 0.3, top + axis * 0.5, 0.25, 0.13, 9, shade(hexc('#77693f'), 0.9), W, col1=hexc('#93a14a'))
            for k in range(11):
                a = k * 2.39996
                d = norm(v3(math.cos(a), 0, math.sin(a)))
                h = -0.55 + 0.085 * k
                b0 = top + axis * h + d * (radii[-1] * 0.8)
                b1 = b0 + d * rng.uniform(0.2, 0.34) + UP * rng.uniform(0.12, 0.3)
                tube(solid, [b0, (b0 + b1) / 2 + UP * 0.02, b1], [0.07, 0.055, 0.035], 5, [shade(DRY_DARK, 0.8), DRY_DARK, shade(DRY, 0.9)], [W] * 3, squash=[(0.55, 1.0)] * 3, start_normal=UP)
            sp = [top + axis * (0.3 + 0.55 * i) + v3(0.03 * math.sin(i * 2.0), 0, 0.03 * math.cos(i * 1.3)) for i in range(5)]
            tube(fr, sp, [0.05, 0.045, 0.035, 0.02, 0.006], 5, [mix(RACHIS, LEAF_LIGHT, i / 4) for i in range(5)], [(0.25 + 0.12 * i, 0.3) for i in range(5)], cap=True)
        n = fronds_n if lod == 0 else max(7, int(fronds_n * 0.55))
        pairs = 27 if lod == 0 else 6
        for k in range(n):
            t = k / n
            yaw = k * 2.39996 + rng.uniform(-0.2, 0.2)
            elev = math.radians(72 - 104 * t + rng.uniform(-6, 6))
            L = frond_len * (0.76 + 0.32 * math.sin(math.pi * (0.15 + 0.8 * t))) * rng.uniform(0.92, 1.08)
            ca = mix(LEAF_DEEP, LEAF_MID, 0.3 + 0.5 * (1 - t) + rng.uniform(-0.1, 0.1))
            cb = mix(LEAF_MID, LEAF_LIGHT, 0.25 + 0.6 * (1 - t))
            droop = math.radians(58 + 52 * t)
            fold, hang = 0.55 + 0.4 * t, 0.25 + 0.25 * t
            if t > 0.9:        # the oldest fronds have dried and hang against the trunk
                ca, cb = mix(DRY_DARK, DRY, rng.random() * 0.5), mix(DRY, hexc('#c9b477'), rng.random())
                elev, droop, fold, hang = math.radians(-38 + rng.uniform(-8, 8)), math.radians(42), 1.5, 0.6
                L *= 0.82
            elif t > 0.8:      # yellowing
                ca = mix(ca, hexc('#a89a4c'), 0.5); cb = mix(cb, hexc('#cdbb62'), 0.55)
            palm_frond(fr, rng, top + axis * 0.25, yaw, elev, L, pairs, droop, L * (0.3 if lod == 0 else 0.34), ca, cb,
                       width=0.085 if lod == 0 else 0.42, phase=rng.random(), rib_sides=4 if lod == 0 else 3, rib_pts=9 if lod == 0 else 5, fold=fold, hang=hang)
        # bunches of nuts on arching stalks: green, golden and ripe brown
        nut_cols = [hexc('#7d9a3a'), hexc('#c8a23e'), hexc('#8b6a3e')]
        a0 = rng.uniform(0, math.tau)
        for b in range(3):
            a = a0 + b * 2.2 + rng.uniform(-0.3, 0.3)
            d = v3(math.cos(a), 0, math.sin(a))
            s0 = top + axis * 0.05 + d * 0.16
            s1 = top + d * 0.42 - UP * 0.18
            s2 = top + d * 0.56 - UP * 0.62
            stalk = [s0, (s0 + s1) / 2 + UP * 0.06, s1, (s1 + s2) / 2 + d * 0.04, s2]
            if lod == 0:
                tube(solid, stalk, [0.04, 0.036, 0.032, 0.026, 0.02], 5, [hexc('#9aa04c')] * 5, [W] * 5)
            count = (6, 5, 4)[b] if lod == 0 else 3
            for k in range(count):
                f = 0.45 + 0.55 * (k / max(1, count - 1)) if lod == 0 else 0.6 + 0.2 * k
                base = s1 + (s2 - s1) * min(1.0, f)
                ra = a + k * 2.1 + rng.uniform(-0.4, 0.4)
                od = norm(v3(math.cos(ra), -0.55 - 0.5 * f, math.sin(ra)))
                r = rng.uniform(0.125, 0.155) * (1.0 if b else 0.9)
                col = mix(nut_cols[b], nut_cols[(b + 1) % 3], rng.uniform(0, 0.25))
                coconut(solid, base + od * 0.03, od, r, col, rng, seg=10 if lod == 0 else 5, wind=W)
        if lod == 0:
            # a flowering spray under its woody boat-shaped sheath
            a = a0 + 1.1
            d = v3(math.cos(a), 0, math.sin(a)); sd = v3(-math.sin(a), 0, math.cos(a))
            root = top + axis * 0.1 + d * 0.15
            sh = [root + d * (0.75 * t) + UP * (0.55 * t - 0.5 * t * t) for t in np.linspace(0, 1, 6)]
            tube(solid, sh, [0.03, 0.07, 0.085, 0.07, 0.04, 0.008], 5, [hexc('#7b6238')] * 6, [W] * 6, squash=[(0.45, 1.0)] * 6, start_normal=UP)
            for k in range(11):
                t0 = rng.uniform(0.15, 0.6)
                o = root + d * (0.75 * t0) + UP * (0.55 * t0 - 0.5 * t0 * t0 - 0.03)
                e = o + d * rng.uniform(0.15, 0.4) + sd * rng.uniform(-0.3, 0.3) - UP * rng.uniform(0.2, 0.5)
                cylinder(solid, o, e, 0.008, 0.005, 3, hexc('#e3d59a'), W, cap=False)
                sphere(solid, e, 0.016, hexc('#cfc27a'), 4, wind=W)
        emit(name, 'bark', lod, bark)
        emit(name, 'frond', lod, fr)
        emit(name, 'solid', lod, solid)


# ------------------------------------------------------------------ banana
def banana_leaf(fr, rng, origin, yaw, elev, L, W, droop, tear, col, phase, wbase=0.2, n=18, dry=0.0, petiole=0.16):
    """A paddle leaf on a channelled stalk. The blade splits along its side veins: each flap between two tears
    hangs at its own angle, and the tears open towards the margin."""
    out = v3(math.cos(yaw), 0, math.sin(yaw)); side = v3(-math.sin(yaw), 0, math.cos(yaw))
    pts, tangs = [], []
    p = np.array(origin, dtype=float)
    for i in range(n + 1):
        t = i / n
        a = elev - droop * t ** 1.6
        d = out * math.cos(a) + UP * math.sin(a)
        pts.append(p.copy()); tangs.append(d)
        p = p + d * (L / n)
    wind = lambda t, e=0.0: (wbase + 0.7 * t + e, phase)
    rib_col = mix(hexc('#c9d680'), col, 0.25)
    if dry > 0.5:
        rib_col = DRY
    k = max(2, n // 6)
    idx = list(range(0, n + 1, k))
    if idx[-1] != n:
        idx.append(n)
    tube(fr, [pts[i] - np.cross(side, tangs[i]) * 0.012 for i in idx], [0.036 * (1 - 0.85 * i / n) + 0.005 for i in idx], 5,
         [shade(rib_col, 0.9 + 0.2 * i / n) for i in idx], [wind(i / n) for i in idx], cap=False, start_normal=UP)
    i0 = max(1, int(round(petiole * n)))
    width = lambda i: 0.0 if i <= i0 else W * 0.5 * min(1.0, math.sin(math.pi * min(1.0, ((i - i0) / (n - i0)) ** 0.82)) ** 0.42 * 1.04) * (1 if i < n else 0.0)
    for sgn in (-1, 1):
        flap_droop = rng.uniform(0.25, 0.7) + dry * 0.9
        prev = None
        for i in range(i0, n + 1):
            t = i / n
            v = (i - i0) / (n - i0)
            w = width(i)
            nrm = norm(np.cross(side, tangs[i]))
            torn = prev is not None and i < n and rng.random() < tear and w > 0.1
            passes = [(flap_droop, -1.0)] if not torn else [(flap_droop, -1.0), (None, 1.0)]
            for (fd, gap_dir) in passes:
                if fd is None:      # the next flap starts here with its own droop
                    flap_droop = max(0.15, min(1.5, flap_droop + rng.uniform(-0.45, 0.5))) if rng.random() < 0.8 else rng.uniform(0.3, 1.3) + dry * 0.5
                    fd = flap_droop
                    prev = None
                gap = (rng.uniform(0.012, 0.05) * (1 + 2 * dry)) if torn else 0.0
                a_in, a_out = 0.3, 0.3 - fd
                p_mid = pts[i]
                p_in = p_mid + (side * sgn * math.cos(a_in) + nrm * math.sin(a_in)) * (w * 0.42) + tangs[i] * gap_dir * gap * 0.3
                p_out = p_in + (side * sgn * math.cos(a_out) + nrm * math.sin(a_out)) * (w * 0.58) + tangs[i] * gap_dir * gap * 0.7
                n_in = norm(nrm * math.cos(a_in) - side * sgn * math.sin(a_in))
                n_out = norm(nrm * math.cos(a_out) - side * sgn * math.sin(a_out))
                edge = mix(col, hexc('#c9c060'), 0.25)
                if torn or dry > 0:
                    edge = mix(edge, hexc('#8a6b34'), min(1.0, 0.45 + dry))
                c_mid = shade(col, 0.8 + 0.25 * t)
                u0, u1, u2 = 0.5, 0.5 + sgn * 0.21, 0.5 + sgn * 0.5
                row = (fr.add(p_mid, norm(nrm + n_in), c_mid, (u0, v), wind(t)),
                       fr.add(p_in, norm(n_in + n_out * 0.5), shade(col, 0.9 + 0.2 * t), (u1, v), wind(t, 0.05)),
                       fr.add(p_out, n_out, shade(edge, 0.95 + 0.15 * t), (u2, v), wind(t, 0.16)))
                if prev is not None:
                    if sgn > 0:
                        fr.quad(prev[0], prev[1], row[1], row[0]); fr.quad(prev[1], prev[2], row[2], row[1])
                    else:
                        fr.quad(prev[1], prev[0], row[0], row[1]); fr.quad(prev[2], prev[1], row[1], row[2])
                prev = row


def banana_finger(mb, base, out_d, up_d, length, r, col, tip_col, sides, segs, wind):
    """One fruit: leaves the stalk along out_d and curves towards up_d."""
    pts, radii, cols = [], [], []
    for i in range(segs + 1):
        t = i / segs
        d = out_d * (math.sin(t * 1.25) * 0.62 + 0.12 * t) + up_d * (1 - math.cos(t * 1.5)) * 0.62
        pts.append(base + d * length)
        radii.append(r * (0.45 + 0.55 * math.sin(math.pi * min(1.0, 0.16 + 0.8 * t)) ** 0.6))
        cols.append(mix(col, tip_col, max(0.0, t - 0.7) / 0.3) if t < 0.99 else mix(tip_col, hexc('#3d3020'), 0.6))
    tube(mb, pts, radii, sides, cols, [wind] * len(pts), cap=True)


def banana(emit, name, seed):
    for lod in (0, 1):
        rng = random.Random(seed)
        bark, fr, solid = MB(), MB(), MB()
        H = 2.55
        # pseudostem: rolled leaf sheaths, each one stepping in a little, with dry brown rims and blotches
        rings = []
        y, r, k = -0.3, 0.2, 0
        while y < H:
            hgt = rng.uniform(0.34, 0.5) if lod == 0 else 1.0
            y1 = min(H, y + hgt)
            rings.append((y, r, k, 0)); rings.append((y1, r * 0.985 + 0.012, k, 1))
            if y1 >= H:
                break
            y, r, k = y1 - 0.03, r * 0.93 - 0.004, k + 1
        bx, bz = rng.uniform(-0.05, 0.05), rng.uniform(-0.05, 0.05)
        pts = [v3(bx * (yy / H) ** 2 + 0.02 * math.sin(yy * 2), yy, bz * (yy / H) ** 2) for (yy, _, _, _) in rings]
        blot = rng.uniform(0, 50)
        g0, g1 = hexc('#8a9a48'), hexc('#a9bd5e')

        def stem_col(i, j):
            yy, _, kk, rim = rings[i]
            c = mix(g0, g1, min(1.0, max(0.0, yy / H)))
            c = mix(c, hexc('#b8a868'), 0.25 * (kk % 2))
            n_ = fnoise(v3(j * 0.9 + blot, yy * 0.9, kk * 3.1), 1.0, 3)
            if n_ > 0.05:
                c = mix(c, hexc('#7a6240'), min(0.5, (n_ - 0.05) * 1.6) * (1.0 - 0.6 * yy / H))
            if rim:
                c = mix(c, hexc('#6b5235'), 0.45)
            return shade(c, 0.94 + 0.08 * (j % 2))
        sides = 10 if lod == 0 else 5
        tube(bark, pts, [rr for (_, rr, _, _) in rings], sides, stem_col, [(0.1 * max(0.0, yy / H) ** 2, 0) for (yy, _, _, _) in rings], cap=True)
        top = pts[-1]
        W0 = (0.1, 0.0)
        # leaves: young ones stand up, old ones arch over and tear
        leaves = 10 if lod == 0 else 5
        seg = 22 if lod == 0 else 6
        for k in range(leaves):
            t = k / (leaves - 1)
            yaw = k * 2.39996 + rng.uniform(-0.3, 0.3)
            elev = math.radians(74 - 62 * t + rng.uniform(-6, 6))
            L = rng.uniform(2.3, 3.0) * (0.78 + 0.22 * math.sin(math.pi * min(1.0, 0.25 + t)))
            col = mix(mix(LEAF_MID, LEAF_LIGHT, 0.5 - 0.45 * t), hexc('#3f8a2c'), rng.uniform(0, 0.5))
            banana_leaf(fr, rng, top - UP * 0.12, yaw, elev, L, rng.uniform(0.66, 0.84), math.radians(55 + 70 * t + rng.uniform(-8, 8)),
                        tear=(0.05 + 0.3 * t) if lod == 0 else 0.0, col=col, phase=rng.random(), n=seg)
        if lod == 0:
            # the newest leaf is still rolled up
            sp = [top + v3(0.02 * i, 0.3 * i - 0.1, 0.01 * i) for i in range(5)]
            tube(fr, sp, [0.045, 0.05, 0.042, 0.03, 0.008], 6, [mix(hexc('#b9cf6a'), hexc('#d5e08a'), i / 4) for i in range(5)], [(0.2 + 0.1 * i, 0.4) for i in range(5)], cap=True)
        # two dead leaves hang down the stem
        for k in range(2 if lod == 0 else 1):
            yaw = rng.uniform(0, math.tau)
            banana_leaf(fr, rng, top - UP * 0.3, yaw, math.radians(-20), rng.uniform(1.5, 1.9), 0.42, math.radians(62), tear=0.45 if lod == 0 else 0.0,
                        col=mix(DRY_DARK, DRY, rng.random()), phase=rng.random(), wbase=0.12, n=12 if lod == 0 else 5, dry=1.0)
        # a sucker growing at the foot
        a = rng.uniform(0, math.tau)
        sx, sz = math.cos(a) * 0.42, math.sin(a) * 0.42
        tube(bark, [v3(sx, -0.2, sz), v3(sx, 0.3, sz), v3(sx * 1.05, 0.7, sz * 1.05)], [0.07, 0.055, 0.035], 6 if lod == 0 else 4, [g0, g1, g1], [(0, 0), (0.02, 0), (0.05, 0)], cap=True)
        for k in range(3 if lod == 0 else 2):
            banana_leaf(fr, rng, v3(sx * 1.05, 0.66, sz * 1.05), a + k * 2.2, math.radians(70 - 18 * k), rng.uniform(0.7, 1.0), 0.3, math.radians(55), tear=0.0,
                        col=mix(LEAF_MID, LEAF_LIGHT, 0.7), phase=rng.random(), wbase=0.08, n=8 if lod == 0 else 4)
        # the bunch: a stalk arching out of the crown, tiers of fruit turned upwards, and the purple bell at its end
        a = rng.uniform(0, math.tau)
        d = v3(math.cos(a), 0, math.sin(a))
        s = [top - UP * 0.05, top + d * 0.2 + UP * 0.1, top + d * 0.42 - UP * 0.02, top + d * 0.5 - UP * 0.3, top + d * 0.52 - UP * 0.7, top + d * 0.53 - UP * 1.05, top + d * 0.55 - UP * 1.42]
        tube(solid, s, [0.045, 0.042, 0.038, 0.034, 0.03, 0.024, 0.018], 6 if lod == 0 else 4, [hexc('#8fa04a')] * 4 + [hexc('#7f8f45'), hexc('#7a7f42'), hexc('#6f6a3c')], [W0] * 7)
        tiers = 6 if lod == 0 else 4
        for ti in range(tiers):
            f = ti / (tiers - 1)
            c = s[3] + (s[5] - s[3]) * (0.05 + 0.82 * f)
            ripe = mix(hexc('#f2cf3a'), hexc('#b9c545'), max(0.0, f - 0.35) * 1.3)
            cnt = (9 - ti // 2) if lod == 0 else 5
            for j in range(cnt):
                th = math.tau * (j + 0.5 * (ti % 2)) / cnt
                od = norm(v3(math.cos(th), 0.0, math.sin(th)))
                banana_finger(solid, c + od * 0.03, od, UP, rng.uniform(0.2, 0.25) * (1 - 0.2 * f), 0.026 * (1 - 0.15 * f), shade(ripe, rng.uniform(0.92, 1.06)), hexc('#9aa53a'),
                              5 if lod == 0 else 3, 5 if lod == 0 else 2, W0)
        bud = s[-1]
        P = hexc('#6d2342')
        lathe(solid, [(0.012, 0.02), (0.05, -0.04), (0.068, -0.12), (0.05, -0.2), (0.012, -0.27)], 8 if lod == 0 else 5, P, at=tuple(bud),
              cols=[hexc('#7f8f45'), shade(P, 1.15), P, shade(P, 0.85), shade(P, 0.7)], wind=W0)
        if lod == 0:
            for k in range(2):      # a bract curling back, with the pale flowers under it
                th = a + 1.5 + k * 2.6
                od = v3(math.cos(th), 0, math.sin(th))
                b0 = bud - UP * 0.05 + od * 0.05
                pts_b = [b0, b0 + od * 0.07 - UP * 0.03, b0 + od * 0.12 + UP * 0.03]
                tube(solid, pts_b, [0.035, 0.04, 0.012], 4, [P, shade(P, 1.25), hexc('#9a3a52')], [W0] * 3, squash=[(0.25, 1.0)] * 3, start_normal=UP)
                for q in range(4):
                    sphere(solid, b0 + od * 0.02 + v3(-od[2], 0, od[0]) * (q - 1.5) * 0.02 - UP * 0.02, 0.012, hexc('#efe2a0'), 4, wind=W0)
        emit(name, 'bark', lod, bark); emit(name, 'frond', lod, fr); emit(name, 'solid', lod, solid)


# ------------------------------------------------------------------ camp
def log(bark, ends, rng, p0, p1, r, sides=12, rings=8, knots=2, rings_col=True, taper=0.92, char=None):
    """A felled log with uneven bark, branch stubs and sawn ends that show the growth rings.
    char: (from, to) fraction of the length that is burnt black, for the logs in the fire."""
    p0, p1 = np.array(p0, dtype=float), np.array(p1, dtype=float)
    ax, u, v = frame(p1 - p0)
    L = float(np.linalg.norm(p1 - p0))
    off = rng.uniform(0, 40)
    pts, radii = [], []
    for i in range(rings + 1):
        t = i / rings
        pts.append(p0 + ax * (L * t) + (u * fnoise(v3(t * 2, off, 0), 1.0, 2) + v * fnoise(v3(t * 2, off, 9), 1.0, 2)) * r * 0.12 * math.sin(math.pi * t))
        radii.append(r * (1 - (1 - taper) * t) * (1 + 0.07 * fnoise(v3(t * 3, off, 4), 1.0, 2)))

    def col(i, j):
        t = i / rings
        c = shade(BARK, 0.82 + 0.3 * fnoise(v3(i * 0.9, j * 1.3, off), 1.0, 2) + 0.1 * (j % 2))
        if char and char[0] <= t <= char[1]:
            c = mix(c, hexc('#141211'), min(1.0, 0.75 + 0.5 * fnoise(v3(i, j, off), 1.0, 2)))
        return c
    tube(bark, pts, radii, sides, col, [(0, 0)] * (rings + 1), cap=False, start_normal=u)
    for (c, d, rr, burnt) in ((pts[0], -ax, radii[0], char and char[0] <= 0.0), (pts[-1], ax, radii[-1], char and char[1] >= 1.0)):
        prof = [(1.0, 0.0), (0.93, 0.004), (0.72, 0.006), (0.5, 0.007), (0.28, 0.008), (0.0, 0.009)]
        tones = [shade(BARK, 0.7), hexc('#c9a673'), hexc('#dcc08c'), hexc('#c9a673'), hexc('#d6b780'), hexc('#b08a58')]
        if burnt:
            tones = [hexc('#141211')] * 6
        elif not rings_col:
            tones = [shade(BARK, 0.7)] + [hexc('#e0c592')] * 5
        prev = None
        for (f, h), tone in zip(prof, tones):
            if f == 0.0:
                cv = ends.add(c + d * h, d, tone, (-1, 0))
                for j in range(sides):
                    ends.tri(prev[j], prev[(j + 1) % sides], cv) if float(np.dot(np.cross(u, v), d)) > 0 else ends.tri(prev[(j + 1) % sides], prev[j], cv)
                break
            ring = [ends.add(c + d * h + (u * math.cos(math.tau * j / sides) + v * math.sin(math.tau * j / sides)) * rr * f, d, tone, (-1, 0)) for j in range(sides)]
            if prev:
                for j in range(sides):
                    k = (j + 1) % sides
                    if float(np.dot(np.cross(u, v), d)) > 0:
                        ends.quad(prev[j], prev[k], ring[k], ring[j])
                    else:
                        ends.quad(prev[k], prev[j], ring[j], ring[k])
            prev = ring
    for _ in range(knots):          # sawn-off branch stubs
        t = rng.uniform(0.15, 0.85)
        th = rng.uniform(0.3, 2.8)
        d = norm(u * math.cos(th) + v * math.sin(th) + ax * rng.uniform(-0.3, 0.3))
        if d[1] < 0.1:
            d = norm(d + UP * 0.8)
        b0 = p0 + ax * (L * t) + d * r * 0.8
        b1 = b0 + d * r * rng.uniform(0.35, 0.7)
        cylinder(bark, b0, b1, r * 0.26, r * 0.2, 6, shade(BARK, 0.9), cap=False)
        sphere(ends, b1 - d * r * 0.05, r * 0.19, hexc('#cfae7a'), 6, squash=(1, 1, 1))


def campfire(emit):
    """Camp round the fire. Fire in the middle; log seats at (2.2, 0.4) and (-1.6, 1.7); woodpile and chopping block to -X.
    `solid-deco` (the cooking tripod) is left out of the collision shape."""
    rng = random.Random(13)
    rk, bark, solid, deco = MB(), MB(), MB(), MB()
    S = (0.6, 0.58, 0.55)
    # fire ring: rounded stones bedded in the ground, sooty towards the fire
    n = 13
    for k in range(n):
        a = k * math.tau / n + rng.uniform(-0.08, 0.08)
        s = rng.uniform(0.17, 0.27)
        st = rock(rng, (s, s * rng.uniform(0.6, 0.8), s * rng.uniform(1.0, 1.3)), subdiv=2, planes=6, amp=0.14, base_col=shade(S, rng.uniform(0.85, 1.1)), sink=0.55)
        c = v3(math.cos(a) * 0.86, 0.07, math.sin(a) * 0.86)
        M = rot_y(-a + rng.uniform(-0.3, 0.3))
        m2 = MB(); m2.merge(st, M=M, t=c)
        for i, p in enumerate(m2.v):
            inward = max(0.0, 1.0 - (math.hypot(p[0], p[2]) - 0.6) / 0.3)
            if inward > 0:
                m2.c[i] = tuple(x * (1 - 0.6 * min(1.0, inward)) for x in m2.c[i])
        rk.merge(m2)
    for k in range(7):          # a few small stones wedged between them
        a = rng.uniform(0, math.tau)
        s = rng.uniform(0.06, 0.1)
        rk.merge(rock(rng, (s, s * 0.7, s), subdiv=1, planes=4, amp=0.2, base_col=S, sink=0.5), M=rot_y(a), t=v3(math.cos(a) * rng.uniform(1.0, 1.15), 0.02, math.sin(a) * rng.uniform(1.0, 1.15)))
    # bed of ash with charcoal
    lathe(solid, [(0.72, -0.02), (0.62, 0.03), (0.4, 0.055), (0.18, 0.07), (0.0, 0.075)], 14, hexc('#8d8882'),
          cols=[hexc('#4a4541'), hexc('#6f6a65'), hexc('#9d9892'), hexc('#b4afa8'), hexc('#a39e98')], cap=False)
    lathe(solid, [(0.18, 0.07), (0.0, 0.075)], 14, hexc('#a39e98'))
    for k in range(14):
        a, r_ = rng.uniform(0, math.tau), rng.uniform(0.15, 0.62)
        s = rng.uniform(0.025, 0.05)
        box(solid, v3(math.cos(a) * r_, 0.06, math.sin(a) * r_), (s, s * 0.6, s * 1.5), hexc('#1b1817') if k % 3 else hexc('#3a3532'), M=rot_y(rng.uniform(0, 3)) @ rot_x(rng.uniform(-0.4, 0.4)))
    # the fire lay: three thick logs pushed in from outside, and a cone of split wood over them, burnt at the heart
    for k in range(3):
        a = k * math.tau / 3 + 0.5
        d = v3(math.cos(a), 0, math.sin(a))
        log(bark, solid, rng, d * 0.78 + UP * 0.1, d * 0.06 + UP * 0.16, 0.085, sides=8, rings=4, knots=0, char=(0.45, 1.0))
    for k in range(7):
        a = k * math.tau / 7 + 0.2 + rng.uniform(-0.1, 0.1)
        d = v3(math.cos(a), 0, math.sin(a))
        log(bark, solid, rng, d * rng.uniform(0.44, 0.52) + UP * 0.07, -d * 0.05 + UP * rng.uniform(0.5, 0.6), rng.uniform(0.04, 0.055), sides=6, rings=3, knots=0, rings_col=False, char=(0.4, 1.0))
    # log seats, bedded on flat stones
    for (x, z, yaw, L, r) in ((2.2, 0.4, 1.4, 1.0, 0.25), (-1.6, 1.7, -0.6, 1.0, 0.25)):
        M = rot_y(yaw)
        p0 = M @ v3(-L, r - 0.03, 0) + v3(x, 0, z); p1 = M @ v3(L, r - 0.01, 0) + v3(x, 0, z)
        log(bark, solid, rng, p0, p1, r, sides=14, rings=9, knots=3, taper=0.9)
        for sgn in (-1, 1):
            for e in (-0.7, 0.7):
                s = rng.uniform(0.1, 0.15)
                rk.merge(rock(rng, (s * 1.3, s * 0.7, s), subdiv=1, planes=5, amp=0.18, base_col=S, sink=0.5), M=rot_y(rng.uniform(0, 3)), t=M @ v3(e * L, 0.03, sgn * (r + 0.03)) + v3(x, 0, z))
    # chopping block with an axe, and split firewood stacked between stakes
    cb = v3(-2.75, 0, 0.25)
    log(bark, solid, rng, cb - UP * 0.1, cb + UP * 0.42, 0.3, sides=14, rings=3, knots=0, taper=1.0)
    Ma = rot_y(0.5) @ rot_z(-0.95)
    hc = cb + v3(0.04, 0.56, 0)
    box(solid, hc + Ma @ v3(0, 0.33, 0), (0.02, 0.36, 0.014), hexc('#b58d5a'), M=Ma)
    box(solid, hc + Ma @ v3(0.03, 0.0, 0), (0.085, 0.06, 0.016), IRON, M=Ma)
    box(solid, hc + Ma @ v3(0.115, 0.0, 0), (0.012, 0.075, 0.012), hexc('#9a9ea3'), M=Ma)
    wx, wz = -2.0, -1.2
    row_n, rad = (6, 5, 4, 3), 0.075
    for r_i, cnt in enumerate(row_n):
        for i in range(cnt):
            zz = wz + (i - (cnt - 1) / 2) * (rad * 2.05)
            yy = rad + r_i * rad * 1.78
            rr = rad * rng.uniform(0.85, 1.05)
            e = rng.uniform(-0.04, 0.04)
            log(bark, solid, rng, v3(wx - 0.4 + e, yy, zz), v3(wx + 0.4 + e, yy + rng.uniform(-0.01, 0.01), zz), rr, sides=7, rings=2, knots=0, rings_col=(i + r_i) % 2 == 0, taper=0.97)
    for sz in (-1, 1):
        for sx in (-0.28, 0.28):
            cylinder(solid, v3(wx + sx, -0.2, wz + sz * (rad * 2.05 * 3 + 0.02)), v3(wx + sx, 0.62, wz + sz * (rad * 2.05 * 3 + 0.05)), 0.03, 0.025, 5, hexc('#8a6c4a'))
    for k in range(5):          # kindling split by the block
        a = rng.uniform(0, 3)
        box(solid, cb + v3(0.55 + 0.1 * k * math.cos(k), 0.035, -0.45 + 0.13 * k), (0.2, 0.03, 0.035), hexc('#dcc08c') if k % 2 else hexc('#c9a673'), M=rot_y(a) @ rot_x(0.5))
    # cooking tripod with a blackened pot on a chain
    apex = v3(0, 1.95, 0)
    for k in range(3):
        a = k * math.tau / 3 + 1.55
        foot = v3(math.cos(a) * 1.22, -0.05, math.sin(a) * 1.22)
        tip = apex + norm(apex - foot) * 0.22
        cylinder(deco, foot, tip, 0.032, 0.024, 6, hexc('#7a5c40'))
    lashing(deco, apex - UP * 0.02, 0.055, ROPE, 0.12)
    cylinder(deco, apex - UP * 0.1, v3(0, 1.22, 0), 0.006, 0.006, 4, IRON, cap=False)
    for i in range(8):
        torus(deco, v3(0, 1.82 - i * 0.08, 0), 0.016, 0.005, IRON, 6, 3, M=rot_x(math.pi / 2) @ rot_z(i * math.pi / 2) if i % 2 else rot_x(math.pi / 2))
    pot_y = 0.82
    lathe(deco, [(0.1, pot_y), (0.19, pot_y + 0.05), (0.215, pot_y + 0.15), (0.2, pot_y + 0.25), (0.17, pot_y + 0.29), (0.185, pot_y + 0.31)], 12, hexc('#26282a'),
          cols=[hexc('#151515'), hexc('#1d1e1f'), hexc('#2a2c2e'), hexc('#303335'), hexc('#303335'), hexc('#3a3d40')])
    lathe(deco, [(0.1, pot_y), (0.0, pot_y - 0.01)], 12, hexc('#111111'))
    lathe(deco, [(0.17, pot_y + 0.27), (0.0, pot_y + 0.27)], 12, hexc('#c9b98a'))          # the stew
    for i in range(9):          # bail handle
        t0, t1 = math.pi * i / 9, math.pi * (i + 1) / 9
        cylinder(deco, v3(math.cos(t0) * 0.19, pot_y + 0.3 + math.sin(t0) * 0.2, 0), v3(math.cos(t1) * 0.19, pot_y + 0.3 + math.sin(t1) * 0.2, 0), 0.007, 0.007, 4, IRON, cap=False)
    emit('campfire', 'rock', 0, rk, custom_normals=False, sharp_angle=40)
    emit('campfire', 'bark', 0, bark)
    emit('campfire', 'solid', 0, solid, **HARD)
    emit('campfire', 'solid-deco', 0, deco, **HARD)


def build_plants(emit):
    palm(emit, 'palm', 1, 9.5, 0.16, 21, 4.4)
    palm(emit, 'palmB', 2, 6.8, 0.3, 18, 3.8)
    banana(emit, 'banana', 41)
    campfire(emit)
