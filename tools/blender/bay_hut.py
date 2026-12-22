"""The changing hut of Crescent Bay: 1.9 m square on a deck with a porch. Lapped boards in broad stripes, a roof of
fish-scale shingles, fretwork along the gable, a striped awning, a porthole over the door, side windows with shutters
and flower boxes, turned porch posts; inside a bench, a full mirror, a shelf with folded towels, hooks and a mat.

The measures the game relies on (src/game/play/Huts.ts): half width 0.95, floor at 0.28, doorway 0.76 wide with its left
jamb at x = -0.38, walls up to 2.33; the door `beachHutDoor` has its origin on the hinge. White is `solid`, colour is `paint`.
"""
import math
import random

import numpy as np
from bay_gate import bloom_on
from forest_plants import BOUGAIN, FRANGIPANI
from kit import MB, UP, box, cylinder, hexc, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD
from shore_kit import disc, plate, soft
from skit import PAINT_WHITE as WHITE
from skit import lathe, sheet, sphere, torus

FL, H, WALL, RISE = 0.28, 0.95, 2.05, 0.86
TOP = FL + WALL
BRASS, DARK, WARM, IRON = hexc('#d2a24a'), (0.62, 0.55, 0.5), (1.0, 0.92, 0.8), hexc('#3b3d40')
Z3 = (0.0, 0.0)


def siding(solid, paint, rng, at, normal, along, w, y0, y1, holes=(), stripe=0.19):
    """Vertical boards with a bead between them, white and colour in turn. `at` is the middle of the wall's foot line,
    `along` runs to the right seen from outside; holes: (left, right, bottom, top) along the wall."""
    n = int(round(w / stripe))
    M = np.stack([along, UP, normal], axis=1)
    for i in range(n):
        x = -w / 2 + w * (i + 0.5) / n
        mb = paint if i % 2 == 0 else solid
        cuts = [(y0, y1)]
        for l, r, b, t in holes:
            if l < x < r:
                cuts = [c for a in cuts for c in ((a[0], min(a[1], b)), (max(a[0], t), a[1])) if c[1] - c[0] > 0.01]
        for a, b in cuts:
            tone = rng.uniform(0.94, 1.03)
            box(mb, at + along * x + UP * (a + b) / 2, (w / n / 2 - 0.0035, (b - a) / 2, 0.022), shade(WHITE, tone), M=M, ch=0.006)
    return M


def fish_scales(paint, solid, sgn):
    """One slope of round-ended shingles."""
    half_l, over = H + 0.62, 0.27
    run = math.hypot(H + over, (H + over) * RISE / H)
    down = norm(v3(sgn * H, -RISE, 0)); nrm = norm(v3(sgn * RISE, H, 0))
    top = v3(0, TOP + RISE + 0.03, 0)
    rows, n = 9, 15
    zc = 0.19                                                   # the roof reaches further forward, over the porch
    for r in range(rows):
        s0, s1 = run * r / rows, run * (r + 1) / rows + 0.045
        wd = 2 * half_l / n
        for i in range(n + (r % 2)):
            z = -half_l + wd * (i + (0.5 if r % 2 == 0 else 0.0))
            z = max(-half_l + wd * 0.5 + 0.02, min(half_l - wd * 0.5 - 0.02, z))       # none reaches over the barge boards
            tone = 0.66 + 0.09 * math.sin(i * 7.3 + r * 3.1) + 0.05 * math.sin(i * 2.2 + r * 11)
            c0, c1 = top + down * s0 + nrm * 0.012, top + down * s1 + nrm * 0.03
            k = wd * 0.485
            base = [c0 + v3(0, 0, z + zc - k), c0 + v3(0, 0, z + zc + k)]
            bow = [c1 - down * (0.055 * (1 - math.sin(a))) * 1.0 + v3(0, 0, z + zc + math.cos(a) * k) for a in np.linspace(0, math.pi, 7)]
            pts = [base[1]] + bow + [base[0]]
            col = shade(WHITE, tone)
            ids = [paint.add(p, nrm, shade(col, 0.82 if j in (0, 8) else 1.06), (-1, 0)) for j, p in enumerate(pts)]
            m = paint.add((c0 + c1) / 2 + v3(0, 0, z + zc), nrm, col, (-1, 0))
            for j in range(9):
                a, b = ids[j], ids[(j + 1) % 9]
                paint.tri(m, a, b) if sgn > 0 else paint.tri(m, b, a)
            for j in range(7 - 1):                             # the butt of the shingle
                a, b = bow[j], bow[j + 1]
                q = [paint.add(p, down, shade(col, 0.62), (-1, 0)) for p in (a, b, b - nrm * 0.02, a - nrm * 0.02)]
                paint.quad(*(q[::-1] if sgn > 0 else q))
    # the boarded underside
    def soffit(u, v):
        return top + down * run * v + nrm * -0.012 + v3(0, 0, zc + (2 * u - 1) * half_l)
    sheet(solid, soffit, 1, 1, shade(WHITE, 0.9), flip=sgn < 0)
    return run, down, nrm, zc, half_l


def window(solid, paint, glass, bloom, rng, sx):
    """A side window: sash with a cross, louvred shutters folded back, a flower box on brackets."""
    M = rot_y(sx * math.pi / 2)
    at = v3(sx * (H + 0.012), FL + 1.28, 0.02)
    put = lambda mb, c, half, col, ch=None, R=None: box(mb, at + M @ v3(*c), half, col, M=M if R is None else M @ R, ch=ch)
    w, h = 0.26, 0.31
    put(glass, (0, 0, -0.012), (w, h, 0.004), hexc('#8fc3cf'), 0)
    for s in (-1, 1):
        put(solid, (s * (w + 0.02), 0, 0.012), (0.03, h + 0.05, 0.03), WHITE)
        put(solid, (0, s * (h + 0.02), 0.012), (w + 0.05, 0.03, 0.03), WHITE)
        put(solid, (s * w * 0.5, 0, 0.0), (0.004, h, 0.012), WHITE, 0)
        # shutter, standing off the wall a little
        put(paint, (s * (w + 0.19), 0, 0.03), (0.125, h + 0.03, 0.012), shade(WHITE, 0.7))
        for k in range(9):
            put(paint, (s * (w + 0.19), -h + 0.05 + (2 * h - 0.1) * k / 8, 0.045), (0.095, 0.022, 0.005), shade(WHITE, 0.92), 0, rot_x(-0.5))
        for e in (-1, 1):
            put(paint, (s * (w + 0.19) + e * 0.112, 0, 0.045), (0.014, h + 0.03, 0.012), WHITE)
            put(paint, (s * (w + 0.19), e * (h + 0.015), 0.045), (0.125, 0.016, 0.012), WHITE)
    put(solid, (0, 0, 0.0), (w, 0.01, 0.014), WHITE)
    put(solid, (0, h + 0.075, 0.03), (w + 0.1, 0.018, 0.06), WHITE)
    # flower box
    put(paint, (0, -h - 0.17, 0.1), (w + 0.06, 0.075, 0.085), shade(WHITE, 0.95), 0.012)
    put(solid, (0, -h - 0.09, 0.1), (w + 0.075, 0.012, 0.1), WHITE)
    put(solid, (0, -h - 0.088, 0.1), (w + 0.03, 0.013, 0.065), hexc('#4a3426'), 0)
    for s in (-1, 1):
        put(solid, (s * w * 0.75, -h - 0.29, 0.06), (0.015, 0.06, 0.055), WHITE)
    spots = [(at + M @ v3(rng.uniform(-w, w), -h - 0.02, 0.1 + rng.uniform(-0.05, 0.07)), 0.09, rng.choice((BOUGAIN, FRANGIPANI))) for _ in range(15)]
    n0 = len(bloom.v)
    bloom_on(bloom, rng, spots, [(at + M @ v3(rng.uniform(-w, w), -h - 0.07, 0.19), rng.uniform(0.22, 0.34)) for _ in range(4)])
    for i in range(n0, len(bloom.v)):                          # small sprays: drawn in towards the box
        p = np.array(bloom.v[i]); c = at + M @ v3(0, -h - 0.05, 0.1)
        bloom.v[i] = tuple(float(q) for q in c + (p - c) * v3(1, 0.72, 0.8))


def hut(emit):
    rng = random.Random(19)
    solid, paint, wood, glow, bloom = MB(), MB(), MB(), MB(), MB()
    X, Z = v3(1, 0, 0), v3(0, 0, 1)
    # ---- deck, posts in the sand, steps
    for x in (-0.86, 0, 0.86):
        for z in (-0.84, 0.3, 1.56):
            box(wood, v3(x, -0.3, z), (0.06, 0.5, 0.06), DARK, ch=0.01)
    for z in (-0.9, 0.35, 1.62):
        box(wood, v3(0, FL - 0.1, z), (1.04, 0.045, 0.035), DARK)
    nd = 18
    for i in range(nd):
        z = -1.0 + 2.72 * (i + 0.5) / nd
        box(wood, v3(rng.uniform(-0.006, 0.006), FL - 0.025, z), (1.06, 0.022, 2.72 / nd / 2 - 0.004), shade(WARM, rng.uniform(0.86, 1.06)), ch=0.005)
    box(wood, v3(0, FL * 0.5 - 0.02, 1.92), (0.52, 0.022, 0.15), WARM); box(wood, v3(0, FL * 0.22, 1.76), (0.5, 0.05, 0.02), DARK)
    for sx in (-1, 1):
        box(wood, v3(sx * 0.46, 0.0, 1.88), (0.025, 0.13, 0.14), DARK)
    # ---- walls: stripes, corner boards, skirting, frieze
    siding(solid, paint, rng, v3(0, 0, -H + 0.02), -Z, -X, 1.9, FL, TOP)
    siding(solid, paint, rng, v3(0, 0, H - 0.02), Z, X, 1.9, FL, TOP, [(-0.39, 0.39, 0, TOP - 0.2)])
    for sx in (-1, 1):
        siding(solid, paint, rng, v3(sx * (H - 0.02), 0, 0), X * sx, -Z * sx, 1.9, FL, TOP, [(-0.3, 0.26, FL + 0.95, FL + 1.61)] if sx > 0 else [(-0.26, 0.3, FL + 0.95, FL + 1.61)])
        for sz in (-1, 1):
            box(solid, v3(sx * (H + 0.005), (FL + TOP) / 2, sz * (H + 0.005)), (0.05, WALL / 2, 0.05), WHITE)
        box(solid, v3(sx * (H + 0.012), FL + 0.06, 0), (0.022, 0.06, H), WHITE)
        box(solid, v3(sx * (H + 0.014), TOP - 0.05, 0), (0.025, 0.05, H), WHITE)
    box(solid, v3(0, FL + 0.06, -H - 0.012), (H, 0.06, 0.022), WHITE)
    # the inside is lined with plain boards, so that no stripe shows from within
    for z, w2 in ((-H + 0.055, H - 0.04),):
        box(solid, v3(0, (FL + TOP) / 2, z), (w2, WALL / 2, 0.006), hexc('#efe7d6'))
    # ---- gables: boards behind, fretwork before, porthole
    for sz in (1, -1):
        z = sz * (H - 0.015)
        t = MB(); plate(t, [v3(-H, TOP, 0), v3(H, TOP, 0), v3(0, TOP + RISE, 0)], 0.04, WHITE)
        solid.merge(t, t=v3(0, 0, z))
        for k in range(1, 5):
            yy = TOP + RISE * k / 5.4
            half = H * (1 - k / 5.4)
            box(solid, v3(0, yy, z + sz * 0.022), (half - 0.02, 0.006, 0.004), shade(WHITE, 0.72), ch=0)
        c = (0, TOP + 0.33, z + sz * 0.03)
        torus(solid, c, 0.165, 0.028, BRASS, 24, 7, M=rot_x(math.pi / 2))
        disc(solid, v3(*c) - v3(0, 0, sz * 0.004), 0.16, hexc('#9fd0d8'), 20, v3(0, 0, sz))
        for a in (0, math.pi / 2):
            box(solid, v3(*c) + v3(0, 0, sz * 0.006), (0.16, 0.009, 0.008), BRASS, M=rot_z(a), ch=0)
        for k in range(8):
            a = math.tau * k / 8 + 0.39
            sphere(solid, v3(c[0] + math.cos(a) * 0.165, c[1] + math.sin(a) * 0.165, c[2] + sz * 0.026), 0.012, shade(BRASS, 1.15), 5)
    # ---- roof
    for sgn in (1, -1):
        run, down, nrm, zc, hl = fish_scales(paint, solid, sgn)
        top = v3(0, TOP + RISE + 0.03, 0)
        R = rot_z(-sgn * math.atan2(RISE, H))
        for sz in (1, -1):                                     # barge boards with round fretwork hanging from them
            z = zc + sz * hl
            box(solid, top + down * run / 2 + nrm * 0.0 + v3(0, 0, z), (run / 2 + 0.01, 0.055, 0.017), WHITE, M=R, ch=0.006)
            for k in range(9):
                p = top + down * (run * (k + 0.6) / 9.2) - nrm * 0.075 + v3(0, 0, z)
                torus(solid, tuple(p), 0.036, 0.013, WHITE, 12, 5, M=rot_x(math.pi / 2))
                sphere(solid, p - nrm * 0.055, 0.015, WHITE, 5)
        for k in range(8):                                     # rafter tails under the eaves
            z = zc - hl + 0.12 + (2 * hl - 0.24) * k / 7
            box(solid, top + down * (run - 0.15) - nrm * 0.045 + v3(0, 0, z), (0.14, 0.028, 0.02), WHITE, M=R, ch=0.004)
    zc, hl = 0.19, H + 0.62
    box(solid, v3(0, TOP + RISE + 0.055, zc), (0.05, 0.035, hl + 0.03), WHITE)
    for sz in (1, -1):                                         # a drop below the peak and a turned finial above it
        z = zc + sz * hl
        lathe(solid, [(0.001, 0.32), (0.02, 0.27), (0.008, 0.23), (0.034, 0.17), (0.036, 0.14), (0.014, 0.1), (0.03, 0.06), (0.03, 0.0), (0.012, -0.1), (0.028, -0.17), (0.028, -0.2), (0.001, -0.26)][::-1], 12, WHITE, at=(0, TOP + RISE + 0.05, z))
        t = MB(); plate(t, [v3(-0.3, -0.26, 0), v3(0.3, -0.26, 0), v3(0.0, 0.01, 0)], 0.02, WHITE)
        solid.merge(t, t=v3(0, TOP + RISE - 0.03, z))
        for a in range(5):
            q = math.radians(200 + 35 * a)
            tube(solid, [v3(math.cos(q) * r, TOP + RISE - 0.27 + math.sin(q) * r * 0.5, z + 0.012) for r in (0.02, 0.2)], [0.007, 0.011], 5, [WHITE] * 2, [Z3] * 2)
    # ---- porch: turned posts, a rail with balusters, a festoon of rope
    for sx in (-1, 1):
        px, pz = sx * 0.94, 1.6
        prof = [(0.05, FL), (0.05, FL + 0.18), (0.034, FL + 0.22), (0.05, FL + 0.26), (0.03, FL + 0.31), (0.04, FL + 0.6), (0.036, FL + 0.82), (0.05, FL + 0.86), (0.032, FL + 0.9), (0.034, FL + 1.5), (0.03, FL + 1.75), (0.05, FL + 1.8), (0.05, TOP + 0.03)]
        lathe(solid, prof, 12, WHITE, at=(px, 0, pz))
        for y, h in ((FL + 0.8, 0.022), (FL + 0.14, 0.018)):
            box(solid, v3(px, y, (pz + H) / 2), (0.024, h, (pz - H) / 2), WHITE)
        for k in range(5):
            lathe(paint, [(0.012, FL + 0.15), (0.018, FL + 0.28), (0.011, FL + 0.36), (0.02, FL + 0.5), (0.011, FL + 0.66), (0.014, FL + 0.79)], 7, WHITE, at=(px, 0, H + 0.13 + k * 0.105))
        # curved brackets from the post to the eaves
        for d in (v3(-sx, 0, 0), v3(0, 0, -1)):
            tube(solid, [v3(px, TOP - 0.22, pz) + d * (0.26 * math.sin(a)) + UP * (0.24 * (1 - math.cos(a))) for a in np.linspace(0, math.pi / 2, 7)], [0.014] * 7, 6, [WHITE] * 7, [Z3] * 7)
    box(solid, v3(0, TOP + 0.0, 1.6), (0.98, 0.04, 0.035), WHITE)
    # a striped awning, scalloped, over the door: high enough for a tall walker with a hat
    ns = 10
    for i in range(ns):
        mb = paint if i % 2 == 0 else solid
        x0, x1 = -0.52 + 1.04 * i / ns, -0.52 + 1.04 * (i + 1) / ns
        cloth = lambda u, v: v3(x0 + (x1 - x0) * u, TOP + 0.04 - 0.15 * v ** 0.9 + 0.02 * math.sin(math.pi * v), H + 0.03 + 0.36 * v)
        sheet(mb, cloth, 1, 4, WHITE); sheet(mb, cloth, 1, 4, shade(WHITE, 0.8), flip=True)
        tip = [v3(x0 + (x1 - x0) * u, TOP - 0.11 - 0.055 * math.sin(math.pi * u), H + 0.392) for u in np.linspace(0, 1, 6)]
        for f in (1, -1):
            ids = [mb.add(p, v3(0, 0, f), shade(WHITE, 0.96), (-1, 0)) for p in [v3(x1, TOP - 0.09, H + 0.392), v3(x0, TOP - 0.09, H + 0.392)] + tip]
            for j in range(1, len(ids) - 1):
                mb.tri(ids[0], ids[j], ids[j + 1]) if f > 0 else mb.tri(ids[0], ids[j + 1], ids[j])
    for sx in (-1, 1):
        cylinder(solid, v3(sx * 0.5, TOP - 0.1, H + 0.38), v3(sx * 0.5, TOP - 0.24, H + 0.02), 0.009, 0.009, 6, BRASS)
    # door frame and a ship's lamp
    for sx in (-1, 1):
        box(solid, v3(sx * 0.415, FL + 0.93, H + 0.012), (0.035, 0.93, 0.035), WHITE)
    box(solid, v3(0, TOP - 0.17, H + 0.012), (0.46, 0.035, 0.04), WHITE)
    box(wood, v3(0, FL + 0.012, H), (0.4, 0.012, 0.07), DARK)
    lx, ly, lz = 0.68, FL + 1.5, H + 0.13
    tube(solid, [v3(lx, ly + 0.02, H), v3(lx, ly + 0.17, H + 0.03), v3(lx, ly + 0.2, H + 0.1), v3(lx, ly + 0.15, lz)], [0.01] * 4, 6, [BRASS] * 4, [Z3] * 4)
    lathe(solid, [(0.055, 0.09), (0.05, 0.1), (0.03, 0.13), (0.012, 0.145), (0.001, 0.15)], 12, BRASS, at=(lx, ly, lz))
    lathe(solid, [(0.001, -0.09), (0.05, -0.085), (0.055, -0.07), (0.05, -0.06)], 12, BRASS, at=(lx, ly, lz))
    lathe(glow, [(0.036, -0.06), (0.044, 0.0), (0.036, 0.09)], 10, hexc('#ffe2a0'), at=(lx, ly, lz))
    for k in range(6):
        a = math.tau * k / 6
        cylinder(solid, v3(lx + math.cos(a) * 0.05, ly - 0.07, lz + math.sin(a) * 0.05), v3(lx + math.cos(a) * 0.05, ly + 0.09, lz + math.sin(a) * 0.05), 0.004, 0.004, 4, BRASS)
    # a life ring on the wall left of the door
    for k in range(8):
        a0, a1 = math.tau * k / 8, math.tau * (k + 1) / 8
        mb = paint if k % 2 else solid
        tube(mb, [v3(-0.68 + math.cos(a) * 0.15, FL + 1.32 + math.sin(a) * 0.15, H + 0.05) for a in np.linspace(a0, a1, 4)], [0.042] * 4, 8, [WHITE] * 4, [Z3] * 4, cap=False)
    # ---- side windows
    for sx in (-1, 1):
        window(solid, paint, solid, bloom, rng, sx)
    # ---- inside
    for z in (-0.72, 0.18):                                    # bench
        box(wood, v3(-0.7, FL + 0.19, z), (0.15, 0.19, 0.022), shade(WARM, 0.8))
    for k in range(3):
        box(wood, v3(-0.83 + 0.115 * k, FL + 0.4, -0.27), (0.052, 0.018, 0.55), WARM, ch=0.006)
    soft(paint, v3(-0.7, FL + 0.445, -0.55), (0.14, 0.035, 0.18), WHITE, seg=(16, 8))
    box(wood, v3(0.27, FL + 0.95, -H + 0.085), (0.33, 0.72, 0.018), shade(WARM, 0.9), ch=0.012)      # mirror
    box(solid, v3(0.27, FL + 0.95, -H + 0.105), (0.27, 0.65, 0.004), hexc('#bcd9e2'), ch=0)
    t = MB(); plate(t, [v3(-0.1, -0.5, 0), v3(0.06, -0.5, 0), v3(0.2, 0.5, 0), v3(0.04, 0.5, 0)], 0.002, hexc('#e4f3f7'))
    solid.merge(t, t=v3(0.27, FL + 0.95, -H + 0.111))
    for sx in (-1, 1):
        sphere(solid, v3(0.27 + sx * 0.3, FL + 1.63, -H + 0.11), 0.018, BRASS, 7)
    box(wood, v3(-0.45, FL + 1.52, -H + 0.09), (0.33, 0.04, 0.015), WARM)
    for k in range(4):
        c = v3(-0.7 + 0.165 * k, FL + 1.52, -H + 0.1)
        tube(solid, [c, c + v3(0, -0.02, 0.05), c + v3(0, 0.02, 0.075)], [0.009, 0.008, 0.01], 6, [BRASS] * 3, [Z3] * 3)
    sheet(paint, lambda u, v: v3(-0.62 + 0.17 * u * (0.6 + 0.4 * v), FL + 1.5 - 0.6 * v, -H + 0.16 + 0.025 * math.sin(u * 9) * v), 8, 5, lambda u, v: shade(WHITE, 0.7 if 0.7 < v < 0.8 or 0.86 < v < 0.9 else 1.0), flip=True)
    lathe(solid, [(0.2, 0.0), (0.19, 0.012), (0.1, 0.02), (0.095, 0.08), (0.07, 0.1), (0.001, 0.105)], 18, hexc('#e2c48a'), at=(-0.37, FL + 1.47, -H + 0.12), M=rot_x(math.pi / 2 - 0.12))
    box(wood, v3(-0.7, FL + 1.78, -0.2), (0.17, 0.014, 0.6), WARM)
    for i, z in enumerate((-0.6, -0.3, 0.02)):                 # folded towels on the shelf
        for j in range(3 - i % 2):
            soft(paint if (i + j) % 2 else solid, v3(-0.72, FL + 1.83 + 0.065 * j, z), (0.12, 0.034, 0.1), WHITE, seg=(14, 6))
    sheet(paint, lambda u, v: v3(-0.4 + 0.8 * u, FL + 0.004, -0.55 + 0.95 * v), 1, 9, lambda u, v: shade(WHITE, 0.72 if int(v * 9.01) % 2 else 1.0), flip=True)
    emit('beachHut', 'solid-cut', 0, solid, **HARD); emit('beachHut', 'paint-cut', 0, paint, **HARD)
    emit('beachHut', 'tri-wood', 0, wood, **HARD); emit('beachHut', 'glow', 0, glow); emit('beachHut', 'leaf-bloom', 0, bloom)

    # ---- the door: louvres below, a round window above, a brass number plate and handle
    door, knob = MB(), MB()
    w, h = 0.73, WALL - 0.22
    cx, y0 = w / 2, FL + 0.008
    for x in (0.045, w - 0.045):
        box(door, v3(x, y0 + h / 2, 0), (0.045, h / 2, 0.024), WHITE)
    for y, hh in ((0.07, 0.07), (0.86, 0.05), (h - 0.05, 0.05)):
        box(door, v3(cx, y0 + y, 0), (w / 2 - 0.09, hh, 0.024), WHITE)
    for k in range(13):
        box(door, v3(cx, y0 + 0.17 + 0.052 * k, 0), (w / 2 - 0.09, 0.03, 0.005), shade(WHITE, 0.9), M=rot_x(-0.55), ch=0)
    box(door, v3(cx, y0 + 1.34, 0), (w / 2 - 0.09, 0.44, 0.014), shade(WHITE, 0.86))
    for s in (1, -1):
        c = (cx, y0 + 1.45, s * 0.018)
        torus(knob, c, 0.15, 0.022, BRASS, 22, 7, M=rot_x(math.pi / 2))
        disc(knob, v3(*c), 0.145, hexc('#a9dbe2'), 20, v3(0, 0, s))
        for a in (0, math.pi / 2):
            box(knob, v3(*c) + v3(0, 0, s * 0.004), (0.145, 0.008, 0.006), BRASS, M=rot_z(a), ch=0)
        box(knob, v3(cx, y0 + 1.06, s * 0.02), (0.085, 0.055, 0.006), BRASS, ch=0.004)
        box(knob, v3(w - 0.05, y0 + 0.93, s * 0.028), (0.02, 0.07, 0.005), BRASS, ch=0.003)
        tube(knob, [v3(w - 0.05, y0 + 0.94, s * 0.03), v3(w - 0.05, y0 + 0.94, s * 0.07), v3(w - 0.15, y0 + 0.93, s * 0.075)], [0.011, 0.011, 0.009], 7, [BRASS] * 3, [Z3] * 3)
    emit('beachHutDoor', 'paint', 0, door, **HARD); emit('beachHutDoor', 'solid', 0, knob, **HARD)
