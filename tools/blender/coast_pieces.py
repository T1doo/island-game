"""What stands along the two coast paths (src/world/coast): the deck with the great ring that looks at the sunset, the
terrace where one's own shadow tells the time, the flower gallery, the whale whose ribs stand over the path, the balcony
over the seals' rocks with its two boats stood on end, and the bottle with a letter."""
import math
import random

import bpy
import numpy as np
from forest_plants import BOUGAIN, FRANGIPANI, card, rot_axis
from kit import MB, UP, box, cylinder, fnoise, hexc, mix, norm, shade, tube, v3
from scenery_props import bind
from skit import DARK, IRON, ROPE, WARM, lathe, sphere, torus
from wood_kit import OLD, PEELED, Z0, bolt, deck, pole, rail

HARD = dict(custom_normals=False, sharp_angle=38)
SMOOTH = dict(custom_normals=False, sharp_angle=62)
WHITE = (1.0, 1.0, 1.0)
TEAK = (0.95, 0.86, 0.72)


def basis(z, up=UP):
    """Columns x, y, z with z along the given way."""
    z = norm(np.array(z, float))
    x = norm(np.cross(up, z))
    return np.column_stack([x, np.cross(z, x), z])


def hoop(mb, c, r0, r1, z0, z1, n, col):
    """A flat rim standing upright: rectangular section, axis along Z."""
    for i in range(n):
        a = [math.tau * (i + k) / n for k in (0, 1)]
        g = 40.0 + (i % 3) * 0.7
        t = 0.93 + 0.07 * math.sin(i * 2.4)
        P = lambda ang, r, z: np.array(c) + v3(math.cos(ang) * r, math.sin(ang) * r, z)
        for r, s in ((r1, 1), (r0, -1)):
            ids = [mb.add(P(ang, r, z), v3(math.cos(ang), math.sin(ang), 0) * s, shade(col, t * (1 if s > 0 else 0.9)), g=(g + z, ang * r)) for ang in a for z in (z0, z1)]
            q = (ids[0], ids[2], ids[3], ids[1])
            mb.quad(*(q if s > 0 else q[::-1]))
        for z, s in ((z1, 1), (z0, -1)):
            ids = [mb.add(P(ang, r, z), v3(0, 0, s), shade(col, t), g=(g + r, ang * r)) for ang in a for r in (r0, r1)]
            q = (ids[0], ids[1], ids[3], ids[2])
            mb.quad(*(q if s > 0 else q[::-1]))


def lamp(solid, glow, p, h=0.0):
    """A small square lantern on top of a post at p."""
    p = np.array(p, float)
    box(solid, p + UP * 0.02, (0.085, 0.02, 0.085), DARK)
    for x in (-1, 1):
        for z in (-1, 1):
            box(solid, p + v3(x * 0.066, 0.14, z * 0.066), (0.009, 0.11, 0.009), DARK, ch=0)
    box(glow, p + UP * 0.13, (0.045, 0.075, 0.045), hexc('#ffc777'), ch=0.01)
    lathe(solid, [(0.125, 0.0), (0.118, 0.018), (0.05, 0.085), (0.018, 0.1), (0.018, 0.13), (0.0, 0.14)], 4, shade(DARK, 0.9), at=p + UP * 0.245)


# ------------------------------------------------------------------ the sunset deck
def sunset_deck(emit):
    """Deck 8 by 7 m, its boards at y 0, the sea towards +Z; the boards to the path run back to z -6.9, 0.34 lower."""
    wood, solid, glow = MB(), MB(), MB()
    rng = random.Random(5)
    X, B, F = 4.0, -3.5, 3.6
    c = 0.7
    outline = [(-X, B + c), (-X + c, B), (X - c, B), (X, B + c), (X, F - 1.4), (X - 1.4, F), (-X + 1.4, F), (-X, F - 1.4)]
    joists = [B + 0.12, -2.3, -1.1, 0.1, 1.3, 2.5, F - 0.1]
    deck(wood, solid, outline, 0.0, 3, w=0.148, joints=joists, tone=(0.84, 1.06))
    for z in joists:
        half = X - 0.12 if -2.7 < z < 2.1 else X - 0.85 if z < 0 else X - (z - 2.2) - 0.15
        box(wood, v3(0, -0.15, z), (half, 0.09, 0.055), shade(WARM, 0.7))
    for x in (-3.1, 0, 3.1):
        box(wood, v3(x, -0.34, 0.0), (0.075, 0.1, 3.35 if x == 0 else 2.75), shade(WARM, 0.62))
        for z in (-2.5, 0.0, 2.5):
            pole(wood, v3(x, -2.6, z), v3(x, -0.24, z), 0.12, shade(OLD, 0.72), 0.108, 9, 0.01, x + z)
            bind(solid, v3(x, -0.52, z), UP, 0.116, 5, 0.012)
    rim = outline + outline[:1]                         # a fascia board all round
    for (ax, az), (bx, bz) in zip(rim, rim[1:]):
        a, b = v3(ax, -0.1, az), v3(bx, -0.1, bz)
        d = b - a
        box(wood, (a + b) / 2, (0.02, 0.085, float(np.linalg.norm(d)) / 2 + 0.01), shade(TEAK, 0.8), M=basis(d))
    # boards from the path, and one step
    deck(wood, solid, [(-1.05, -6.95), (1.05, -6.95), (1.05, -3.86), (-1.05, -3.86)], -0.34, 4, w=0.15, joints=[-6.7, -5.4, -4.1])
    box(wood, v3(0, -0.185, -3.68), (1.05, 0.02, 0.19), shade(TEAK, 0.95))
    box(wood, v3(0, -0.28, -3.53), (1.0, 0.09, 0.02), shade(TEAK, 0.7))
    for x in (-0.9, 0.9):
        box(wood, v3(x, -0.46, -5.4), (0.05, 0.09, 1.5), shade(WARM, 0.66))
        for z in (-6.3, -4.4):
            pole(wood, v3(x, -1.8, z), v3(x, -0.4, z), 0.075, shade(OLD, 0.75), sides=7, segs=2)
    # rustic rails at the sides, ropes in front, so that nothing stands before the sun
    P = lambda i: v3(outline[i][0] * 0.975, 0, outline[i][1] * 0.975)
    rail(wood, solid, P(0), P(7), 2)
    rail(wood, solid, P(4), P(3), 3)
    rail(wood, solid, P(1) + v3(0.02, 0, 0), v3(-1.2, 0, B * 0.975), 5)
    rail(wood, solid, v3(1.2, 0, B * 0.975), P(2), 6)
    rail(wood, solid, P(0), P(1), 7, posts=(False, False))
    rail(wood, solid, P(2), P(3), 8, posts=(False, False))
    front = [P(7), P(6), v3(0, 0, F * 0.975), P(5), P(4)]
    for i, p in enumerate(front):
        if 0 < i < 4:
            pole(wood, p - UP * 0.3, p + UP * 0.82, 0.05, OLD, 0.044, 8, 0.006, i, 2)
            sphere(wood, p + UP * 0.82, 0.047, OLD, 8, squash=(1, 0.55, 1))
        if i:
            for h, sag in ((0.74, 0.09), (0.4, 0.07)):
                a, b = front[i - 1] + UP * h, p + UP * h
                tube(solid, [a + (b - a) * t - UP * sag * 4 * t * (1 - t) for t in np.linspace(0, 1, 11)], [0.017] * 11, 6, [shade(ROPE, 0.95 + 0.1 * (k % 2)) for k in range(11)], [Z0] * 11)
                bind(solid, p + UP * h, UP, 0.049, 3, 0.012)
    # the ring: two rims with slats between them, a seat in its lower arc
    C, R = v3(0, 1.93, 1.35), 1.74
    for z in (-0.25, 0.17):
        hoop(wood, C, R - 0.13, R, z, z + 0.08, 56, TEAK)
    for i in range(60):
        a = math.tau * (i + 0.5) / 60
        n = v3(math.cos(a), math.sin(a), 0)
        t = rng.uniform(0.82, 1.06)
        box(wood, C + n * (R - 0.02), (0.02, math.pi * R / 60 - 0.006, 0.17), (t, 0.92 * t, 0.8 * t), M=np.column_stack([n, v3(-n[1], n[0], 0), v3(0, 0, 1)]), ch=0.004)
    for i in range(8):
        a = math.tau * (i + 0.5) / 8
        for z, s in ((0.252, 1), (-0.252, -1)):
            bolt(solid, C + v3(math.cos(a), math.sin(a), 0) * (R - 0.065) + v3(0, 0, z), v3(0, 0, s), 0.024)
    seat = 0.45
    half = math.sqrt((R - 0.13) ** 2 - (C[1] - seat) ** 2) + 0.02
    for k in range(6):
        z = C[2] - 0.26 + 0.1 * k + 0.01
        t = rng.uniform(0.9, 1.08)
        box(wood, v3(0, seat - 0.02, z), (half + (0.03 if 0 < k < 5 else 0), 0.02, 0.045), (t, 0.93 * t, 0.82 * t), ch=0.008)
    for x in (-0.36, 0.36):
        box(wood, v3(x, seat - 0.07, C[2]), (0.035, 0.03, 0.24), shade(TEAK, 0.8))
        box(wood, v3(x, (seat - 0.1 + C[1] - R + 0.07) / 2, C[2]), (0.035, (seat - 0.1 - (C[1] - R + 0.07)) / 2 + 0.03, 0.05), shade(TEAK, 0.8))
    for x in (-1, 1):                                   # what holds it: a sleeper with a cradle, and a stay on each side
        box(wood, v3(x * 0.82, 0.075, C[2]), (0.09, 0.075, 0.95), shade(TEAK, 0.78))
        for z in (-0.33, 0.33):
            foot, top = v3(x * 0.82, 0.12, C[2] + z * 2.5), C + v3(x * 1.42, -0.78, z * 0.62)
            pole(wood, foot, top, 0.055, shade(TEAK, 0.9), 0.05, 8, 0, 1)
            bind(solid, top - norm(top - foot) * 0.1, norm(top - foot), 0.055, 5, 0.011)
        a = -math.pi / 2 + x * 0.5
        box(wood, C + v3(math.cos(a), math.sin(a), 0) * (R + 0.05), (0.16, 0.05, 0.25), shade(TEAK, 0.72), M=np.column_stack([v3(-math.sin(a), math.cos(a), 0), v3(math.cos(a), math.sin(a), 0), v3(0, 0, -1)]))
    for x in (-2.75, 2.75):                             # a bench on either side
        for k in range(4):
            box(wood, v3(x, 0.43, 0.62 + 0.115 * k), (0.72, 0.018, 0.05), shade(TEAK, rng.uniform(0.92, 1.08)), ch=0.007)
        for s in (-0.55, 0.55):
            for z in (0.6, 0.98):
                box(wood, v3(x + s, 0.2, z), (0.035, 0.21, 0.035), shade(TEAK, 0.84))
            box(wood, v3(x + s, 0.38, 0.79), (0.03, 0.035, 0.2), shade(TEAK, 0.8))
            box(wood, v3(x + s, 0.64, 0.545), (0.03, 0.22, 0.026), shade(TEAK, 0.84), M=basis(v3(0, 0.17, 1)))
        for h in (0.6, 0.73, 0.86):
            box(wood, v3(x, h, 0.575 - (h - 0.6) * 0.17), (0.72, 0.048, 0.013), shade(TEAK, rng.uniform(0.92, 1.08)), M=basis(v3(0, 0.17, 1)), ch=0.005)
    for x in (-1.2, 1.2):
        lamp(solid, glow, v3(x, 1.13, B * 0.975))
    for x in (-X * 0.975, X * 0.975):
        lamp(solid, glow, v3(x, 1.13, (F - 1.4) * 0.975))
    for kind, mb in (('tri-wood', wood), ('solid', solid), ('glow', glow)):
        emit('sunsetDeck', kind, 0, mb, **HARD)


# ------------------------------------------------------------------ the terrace of one's own shadow
def slab(mb, r0, r1, a0, a1, y1, col, y0=-0.25, ch=0.014, gap=0.008):
    """One paving stone between two radii and two angles (0 = +Z, growing towards +X), its upper edges worn."""
    n = max(1, round((a1 - a0) * r1 / 0.28))
    top_, side = [], []
    for i in range(n + 1):
        for r, inner in ((r0 + gap, True), (r1 - gap, False)):
            g = gap / max(r, 0.1)
            e = ch / max(r, 0.1)
            a = a0 + g + (a1 - a0 - 2 * g) * i / n
            b = min(max(a, a0 + g + e), a1 - g - e)
            q = r + (ch if inner else -ch)
            top_.append((v3(math.sin(b) * q, y1, math.cos(b) * q), a))
            side.append(v3(math.sin(a) * r, y1 - ch, math.cos(a) * r))
    T = [mb.add(p, UP, shade(col, 1 + 0.05 * fnoise(p, 2.2, 2))) for p, _ in top_]
    S = [mb.add(p, UP, shade(col, 0.86)) for p in side]
    D = [mb.add(p + UP * (y0 - p[1]), UP, shade(col, 0.6)) for p in side]
    for i in range(n):
        k = i * 2
        mb.quad(T[k], T[k + 1], T[k + 3], T[k + 2])
        for A, B in ((T, S), (S, D)):
            mb.quad(A[k + 1], B[k + 1], B[k + 3], A[k + 3])
            mb.quad(A[k + 2], B[k + 2], B[k], A[k])
    for A, B in ((T, S), (S, D)):
        mb.quad(A[0], B[0], B[1], A[1])
        k = n * 2
        mb.quad(A[k + 1], B[k + 1], B[k], A[k])


def glyphs(mb, text, font, size, at, M, col, deep=0.006):
    """Writing as thin inlaid plates: `size` high, in the plane x, y of M, standing out along its z."""
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body, cu.font, cu.size, cu.align_x, cu.align_y, cu.resolution_u = text, font, size, 'CENTER', 'CENTER', 2
    cu.extrude = deep / 2
    o = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    me.calc_loop_triangles()
    ids = [mb.add(np.array(at) + M @ v3(*v.co), M @ v3(0, 0, 1), col) for v in me.vertices]
    for t in me.loop_triangles:
        mb.tri(*[ids[i] for i in t.vertices])
    bpy.data.objects.remove(o)


HOURS = {7: '七', 8: '八', 9: '九', 10: '十', 11: '十一', 12: '十二', 13: '一', 14: '二', 15: '三', 16: '四', 17: '五'}
BRASS = hexc('#a98244')


def shadow_terrace(emit, fonts):
    """Round terrace, 6.8 m across, its top at y 0. The hour stones are models of their own (`dialHour7` to `dialHour17`):
    each stands at the middle and points along +Z, so src/world/coast can turn it to where the shadow falls."""
    stone, solid = MB(), MB()
    rng = random.Random(9)
    tone = lambda w=0.0: shade(mix((0.93, 0.86, 0.74), (0.72, 0.72, 0.7), rng.random() * 0.55 + w), rng.uniform(0.9, 1.06))
    lathe(stone, [(0.62, -0.25), (0.62, -0.012), (0.606, 0.002), (0.0, 0.004)], 32, (0.98, 0.93, 0.83))
    for r0, r1, n, off, w in ((0.62, 1.2, 9, 0.0, 0.0), (1.2, 1.84, 14, 0.2, 0.05), (1.84, 2.02, 40, 0.0, 0.5), (2.02, 2.66, 20, 0.1, 0.0), (2.66, 3.4, 26, 0.3, 0.1)):
        for i in range(n):
            slab(stone, r0, r1, (i + off) * math.tau / n, (i + 1 + off) * math.tau / n, rng.uniform(-0.004, 0.003), tone(w))
    n = 30                                              # a kerb a hand high on the far half, where nobody steps in
    for i in range(n):
        slab(stone, 3.4, 3.66, i * math.tau / n, (i + 1) * math.tau / n, 0.012, tone(0.35), y0=-1.0)
    # where to stand: two soles let into the middle stone, a sun with its rays round them
    for x in (-1, 1):
        pts = [(0.0, 0.135, 0.043), (0.0, 0.09, 0.05), (0.004, 0.03, 0.047), (0.006, -0.03, 0.036), (0.004, -0.08, 0.037), (0.0, -0.115, 0.036), (0.0, -0.14, 0.022)]
        rows = [(solid.add(v3(x * (0.1 + ox) - w, 0.008, z), UP, BRASS), solid.add(v3(x * (0.1 + ox) + w, 0.008, z), UP, BRASS)) for ox, z, w in [(0, 0.158, 0.022)] + pts]
        for a, b in zip(rows, rows[1:]):
            solid.quad(a[0], b[0], b[1], a[1])
    for i in range(24):
        a, long = i * math.tau / 24, 0.13 if i % 2 == 0 else 0.07
        d, s = v3(math.sin(a), 0, math.cos(a)), v3(math.cos(a), 0, -math.sin(a))
        ids = [solid.add(p + UP * 0.008, UP, BRASS) for p in (d * 0.33 - s * 0.014, d * 0.33 + s * 0.014, d * (0.33 + long))]
        solid.tri(*ids)
    for r in (0.3, 0.55):
        ring = [(solid.add(v3(math.sin(a) * (r - 0.007), 0.0075, math.cos(a) * (r - 0.007)), UP, BRASS), solid.add(v3(math.sin(a) * (r + 0.007), 0.0075, math.cos(a) * (r + 0.007)), UP, BRASS)) for a in np.linspace(0, math.tau, 49)]
        for a, b in zip(ring, ring[1:]):
            solid.quad(a[0], a[1], b[1], b[0])
    emit('shadowTerrace', 'tri-stone', 0, stone, **HARD)
    emit('shadowTerrace', 'solid', 0, solid, **HARD)
    for h, text in HOURS.items():
        stone, solid = MB(), MB()
        t = 0.94 + 0.05 * math.sin(h * 3)
        # a strip of brass from the middle, a low stone with a sloping face at its end
        for z0, z1 in ((0.7, 2.62),):
            ids = [solid.add(p, UP, BRASS) for p in (v3(-0.011, 0.006, z0), v3(-0.017, 0.006, z1), v3(0.017, 0.006, z1), v3(0.011, 0.006, z0))]
            solid.quad(*ids)
        a = norm(v3(0, 1, -0.62))                       # the face leans back, so that it is read from the middle
        w, z0, z1, y0, y1 = 0.168, 2.74, 3.16, 0.12, 0.38
        prof = [(z0, -0.05), (z0, y0), (z0 + 0.015, y0 + 0.02), (z1 - 0.09, y1), (z1 - 0.06, y1 + 0.006), (z1, y1 - 0.03), (z1, -0.05)]
        col = shade((0.9, 0.84, 0.74), t)
        rows = [[stone.add(v3(x, y, z), UP, shade(col, 0.8 if y < 0 else 1)) for x in (-w, w)] for z, y in prof]
        for p, q in zip(rows, rows[1:]):
            stone.quad(p[0], q[0], q[1], p[1])
        for s, k in ((-1, 0), (1, 1)):
            mid = stone.add(v3(s * w, -0.05, (z0 + z1) / 2), UP, shade(col, 0.9))
            for p, q in zip(rows, rows[1:]):
                stone.tri(*((mid, q[k], p[k]) if s < 0 else (mid, p[k], q[k])))
        slope = norm(v3(0, y1 - y0 - 0.02, z1 - 0.09 - z0 - 0.015))
        n_ = np.cross(slope, v3(-1, 0, 0))
        n_ = n_ if n_[1] > 0 else -n_
        x_ = np.cross(slope, n_)                         # to the right of whoever stands in the middle
        mid = v3(0, (y0 + 0.02 + y1) / 2, (z0 + 0.015 + z1 - 0.09) / 2) + n_ * 0.003
        glyphs(solid, text, fonts, 0.25 if len(text) == 1 else 0.2, mid, np.column_stack([x_, slope, n_]), shade(BRASS, 0.55))
        emit(f'dialHour{h}', 'tri-stone', 0, stone, **HARD)
        emit(f'dialHour{h}', 'solid', 0, solid, **HARD)


# ------------------------------------------------------------------ the flower gallery
def flower_vault(emit, name, seed, tint, white, last=False, lit=False):
    """One bay of the gallery, 3 m of the path along Z: bent arches, runners between them, bougainvillea over all of it.
    `last` closes the gallery with a third arch, `lit` hangs a lantern in the middle."""
    rng = random.Random(seed)
    wood, leaf, solid, glow = MB(), MB(), MB(), MB()
    W, H, L = 1.95, 1.9, 3.0

    def line(t):
        if t < 0.3:
            return v3(-W, -0.6 + (H + 0.6) * t / 0.3, 0)
        if t > 0.7:
            return v3(W, -0.6 + (H + 0.6) * (1 - t) / 0.3, 0)
        a = (t - 0.3) / 0.4 * math.pi
        return v3(-W * math.cos(a), H + 1.2 * math.sin(a), 0)
    zs = (-L / 2, 0.0, L / 2) if last else (-L / 2, 0.0)
    if lit:
        top_ = line(0.5)
        tube(solid, [top_, top_ - UP * 0.3], [0.007, 0.007], 5, [ROPE] * 2, [Z0] * 2)
        lamp(solid, glow, top_ - UP * 0.72)
    n = 26
    for q, z in enumerate(zs):
        for s in (-0.035, 0.035):                       # two rods bound together
            pts = [line(i / n) + v3(0.02 * math.sin(i * 1.7 + z + s * 40), 0, z + s + 0.015 * math.cos(i * 2.1 + s * 60)) for i in range(n + 1)]
            tube(wood, pts, [0.043 - 0.012 * math.sin(i / n * math.pi) for i in range(n + 1)], 7, [shade((1.0, 0.88, 0.72), 0.88 + 0.2 * ((i + q) % 2)) for i in range(n + 1)], [Z0] * (n + 1))
        for t in (0.24, 0.5, 0.76):
            p = line(t)
            bind(solid, p + v3(0, 0, z), norm(line(t + 0.01) - line(t - 0.01)), 0.075, 4, 0.01)
    for i, t in enumerate((0.13, 0.2, 0.27, 0.35, 0.42, 0.5, 0.58, 0.65, 0.73, 0.8, 0.87)):
        p = line(t) * 1.012
        pole(wood, p + v3(0, 0, -L / 2 - 0.08), p + v3(0, 0, L / 2 + 0.08), 0.027, shade((1.0, 0.92, 0.78), rng.uniform(0.85, 1.1)), 0.024, 6, 0.006, i + seed, 5)
    for x in (-1, 1):                                   # the climbing stems, from the foot of the arches
        for z in (-1.1, 0.35):
            p = [v3(x * (W + 0.12), -0.4, z)]
            for k in range(1, 9):
                q = line(0.06 * k) if x < 0 else line(1 - 0.06 * k)
                p.append(q * 1.03 + v3(0, 0, z + 0.35 * math.sin(k * 0.9 + z * 3)))
            tube(wood, p, [0.045 - 0.004 * i for i in range(9)], 6, [(0.86, 0.8, 0.7)] * 9, [Z0] * 9)
    def flower(t, z, inside, low):
        p, q = line(t), line(min(1, t + 0.01))
        tang = norm(q - p)
        out = np.cross(tang, v3(0, 0, 1))
        if float(np.dot(out, p - v3(0, 1.2, 0))) < 0:
            out = -out
        if inside:
            out = -out * 0.55 - UP * 0.5
        d = norm(out + v3(rng.gauss(0, 0.3), rng.gauss(0, 0.25), rng.gauss(0, 0.45)))
        up = UP - d * float(np.dot(UP, d))
        up = norm(up) if np.linalg.norm(up) > 0.15 else norm(v3(rng.gauss(0, 1), 0, rng.gauss(0, 1)))
        stem = norm(rot_axis(d, rng.uniform(-1.6, 1.6)) @ up * (0.8 if not inside else -0.7) + d * 0.4)
        face = norm(d - stem * float(np.dot(d, stem)))
        s = rng.uniform(0.46, 0.7) * (0.8 if inside or low else 1)
        c = FRANGIPANI if white and rng.random() < 0.3 else BOUGAIN
        k = len(leaf.n)
        card(leaf, p + v3(0, 0, z) - stem * s * 0.3, stem, face, s, shade(tint if rng.random() < 0.86 else mix(tint, WHITE, 0.7), rng.uniform(0.82, 1.08)), c, (0.06, rng.random()), rng.random() < 0.5, 3, 0.14, d, 0.12)
        for i in range(k, len(leaf.n)):
            leaf.n[i] = tuple(float(v) for v in norm((d if not inside else -d) + UP * 0.35))
    for k in range(330):                                # thick on top, open at eye height so that the sea looks in
        flower(0.27 + 0.46 * (k + rng.random()) / 330, rng.uniform(-L / 2, L / 2), rng.random() < 0.24, False)
    for k in range(46):                                 # the posts are grown over
        x = rng.random() < 0.5
        t = rng.uniform(0.08, 0.27)
        z = rng.choice(zs[:2]) + rng.gauss(0, 0.17)
        flower(t if x else 1 - t, z, False, True)
    emit(name, 'tri-wood', 0, wood, **HARD)
    emit(name, 'solid', 0, solid, **HARD)
    emit(name, 'glow', 0, glow, **HARD)
    emit(name, 'leaf-bloom', 0, leaf)


# ------------------------------------------------------------------ the whale
BONE, STAIN = hexc('#e8dcc0'), hexc('#a99b78')


def bone(p, wear=0.0):
    """Bleached above, stained and a little green where it stands in the sand, streaked."""
    f = 0.5 + 0.5 * fnoise(np.array(p) * v3(1, 0.6, 1), 1.7, 3)
    low = min(1.0, max(0.0, (0.5 - p[1]) / 0.9))
    return shade(mix(mix(BONE, STAIN, 0.42 * f + wear), hexc('#8e9068'), 0.45 * low), 0.96 + 0.07 * fnoise(np.array(p) * 5, 1.3, 2))


def curve(pts, step):
    """Points `step` apart along a smooth line through `pts`."""
    P = [np.array(p, float) for p in pts]
    P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
    fine = []
    for i in range(1, len(P) - 2):
        for k in range(40):
            t = k / 40
            a, b, c, d = P[i - 1:i + 3]
            fine.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    fine.append(P[-2])
    out, run = [fine[0]], 0.0
    for a, b in zip(fine, fine[1:]):
        run += float(np.linalg.norm(b - a))
        if run >= step:
            out.append(b)
            run = 0.0
    return out


SPINE = [(-14.4, 0.0, -7.3), (-12.4, 0.35, -5.7), (-10.4, 1.05, -4.1), (-8.4, 2.1, -2.5), (-6.4, 2.98, -1.1), (-4.4, 3.5, -0.2), (-2, 3.8, 0), (0.6, 3.86, 0), (2.8, 3.66, 0), (4.7, 3.22, -0.5), (6.3, 2.5, -1.45), (7.6, 1.72, -2.5)]


def sweep(mb, rings, close=True, wear=0.0, dark=None):
    """Skin over closed rings of points. `dark` (ring, place in it): how much of the light a hollow keeps out."""
    ids = [[mb.add(p, UP, shade(bone(p, wear), 1 - (dark(i, j) if dark else 0))) for j, p in enumerate(r)] for i, r in enumerate(rings)]
    m = len(rings[0])
    for a, b in zip(ids, ids[1:]):
        for j in range(m):
            mb.quad(a[j], a[(j + 1) % m], b[(j + 1) % m], b[j])
    if close:
        for r, pts, flip in ((ids[0], rings[0], True), (ids[-1], rings[-1], False)):
            mid = sum(pts) / m
            c = mb.add(mid, UP, bone(mid, wear + 0.15))
            for j in range(m):
                mb.tri(*((r[(j + 1) % m], r[j], c) if flip else (r[j], r[(j + 1) % m], c)))
    return ids


def whale(emit):
    """The skeleton of a great whale. The path runs along X through its ribs, the sea is at -Z; y 0 is the path."""
    mb = MB()
    rng = random.Random(21)
    P = curve(SPINE, 0.56)
    N = len(P)
    ribs = 0
    for i, p in enumerate(P):
        d = norm(P[min(i + 1, N - 1)] - P[max(0, i - 1)])
        f = i / (N - 1)
        big = min(1.0, 0.22 + 1.5 * f) * (1 if f < 0.86 else 1 - (f - 0.86) * 1.6)
        r, L = 0.235 * big + 0.015, 0.232 * min(1, 0.55 + big * 0.5)
        x = norm(np.cross(UP, d))
        u = np.cross(d, x)
        rings = []
        for t, k in ((-1, 0.86), (-0.86, 1.0), (-0.6, 0.97), (0, 0.78), (0.6, 0.97), (0.86, 1.0), (1, 0.86)):
            rings.append([p + d * L * t + (x * math.cos(a) + u * math.sin(a) * 0.92) * r * k for a in np.linspace(0, math.tau, 11)[:-1]])
        sweep(mb, rings)
        def blade(root, tip, wide, thick, flare, bend=0.0):
            """A flat process from the body of the vertebra: wide along the back, thin across."""
            way = tip - root
            across = norm(np.cross(way, d))
            rr = []
            for t in (0, 0.3, 0.65, 0.92, 1):
                w = wide * (1 + (flare - 1) * t) * (0.8 if t == 1 else 1)
                c = root + way * t + d * bend * t * t
                h = thick * (1.3 - 0.5 * t)
                rr.append([c + d * w * math.cos(a) + across * h * math.sin(a) for a in np.linspace(0, math.tau, 9)[:-1]])
            sweep(mb, rr)
        if big > 0.3:
            tall = 0.62 * big * (1.0 if f < 0.8 else 0.6)
            blade(p + u * r * 0.7, p + u * (r + tall), 0.1 * big + 0.02, 0.032, 1.3, -0.16 * big)
            wide = (0.52 if f < 0.42 else 0.3) * big
            for s in (-1, 1):
                blade(p + x * s * r * 0.75, p + x * s * (r + wide) + u * 0.03, 0.085 * big + 0.02, 0.03, 1.4)
            if i % 4 == 1 and f < 0.4:                      # bones under the tail
                blade(p - u * r * 0.8, p - u * (r + 0.24 * big), 0.05, 0.024, 1.2, -0.05)
        # a pair of ribs stands over the path on every second vertebra
        if -4.7 < p[0] < 4.4 and i % 2 == 0:
            ribs += 1
            for s in (-1, 1):
                worn = (ribs, s) == (3, -1)                 # one broke off long ago
                e = min(1, 0.8 + 0.08 * min(ribs, 9 - ribs))
                y, W = p[1], 1.98 * (0.93 + 0.07 * e)
                k = [p + x * 0 + v3(0, 0.02, s * r * 0.8), v3(p[0] - 0.05, y + 0.16, p[2] + s * 0.72), v3(p[0] - 0.16, y - 0.12, s * 1.38 + p[2] * 0.6), v3(p[0] - 0.34, y - 0.82, s * W * 0.97), v3(p[0] - 0.52, y - 1.75, s * W * 1.05), v3(p[0] - 0.62, y - 2.75, s * W * 1.03), v3(p[0] - 0.62 + rng.uniform(-0.05, 0.05), -0.75, s * W * 0.94)]
                q = curve(k, 0.24)
                if worn:
                    q = q[:int(len(q) * 0.55)]
                m, rr = len(q), []
                for a_, c in enumerate(q):
                    t = a_ / (m - 1)
                    dd = norm(q[min(a_ + 1, m - 1)] - q[max(0, a_ - 1)])
                    n1 = norm(np.cross(dd, v3(1, 0, 0)))
                    n2 = np.cross(dd, n1)
                    wd = 0.105 * (0.7 + 0.5 * math.sin(min(1, t * 1.3) * math.pi * 0.8)) * (0.55 if worn and a_ == m - 1 else 1)
                    rr.append([c + n2 * wd * math.cos(a) + n1 * 0.06 * math.sin(a) * (1.1 - 0.3 * t) for a in np.linspace(0, math.tau, 9)[:-1]])
                sweep(mb, rr)
    # the skull: broad behind, a long beak that sinks to the sand, two great jaw bones bowed out beside it
    back, tip = P[-1] + norm(P[-1] - P[-2]) * 0.25, v3(12.6, -0.05, -6.2)
    d = norm(tip - back)
    x = norm(np.cross(UP, d))
    u = np.cross(d, x)
    long = float(np.linalg.norm(tip - back))
    keys = np.array([(0, 0.3, 0.28, 0), (0.03, 0.62, 0.48, 0.02), (0.1, 0.98, 0.56, 0.06), (0.17, 1.14, 0.5, 0.12), (0.225, 1.12, 0.4, 0.15), (0.27, 0.8, 0.34, 0.2), (0.34, 0.62, 0.29, 0.24), (0.48, 0.5, 0.24, 0.27), (0.64, 0.38, 0.19, 0.24), (0.8, 0.25, 0.14, 0.15), (0.93, 0.12, 0.09, 0.04), (1, 0.04, 0.05, 0)])
    T = np.concatenate([np.linspace(0, 0.34, 21), np.linspace(0.37, 1, 17)])
    M_ = 36
    rr, hollow = [], []
    for t in T:
        w, h, up = (float(np.interp(t, keys[:, 0], keys[:, k])) for k in (1, 2, 3))
        c = back + d * long * t + u * up
        ring, dk = [], []
        for a in np.linspace(0, math.tau, M_ + 1)[:-1]:
            ca, sa = math.cos(a), math.sin(a)
            side = abs(ca) ** 0.8 * math.copysign(1, ca)
            y, k = sa * h * (1.0 if sa > 0 else 0.55), 0.0
            on = max(0.0, min(1.0, (t - 0.2) / 0.06)) * max(0.0, min(1.0, (0.97 - t) / 0.2))
            if sa > 0:                                     # the furrow along the top of the beak and the seams of its long plates
                f = math.exp(-(ca / 0.2) ** 2) * on
                g = math.exp(-((abs(ca) - 0.62) / 0.07) ** 2) * on
                y -= h * (0.62 * f * (1 if t < 0.55 else 0.6) + 0.13 * g)
                k = 0.42 * f + 0.4 * g
                y -= 0.09 * math.exp(-((t - 0.055) / 0.03) ** 2) * math.exp(-((abs(ca) - 0.5) / 0.3) ** 2)      # where the muscles of the jaw lay
            e = math.exp(-((t - 0.215) / 0.022) ** 2 - ((sa + 0.12) / 0.34) ** 2) if abs(ca) > 0.5 else 0.0         # the sockets of the eyes
            ring.append(c + x * (side * w * (1 - 0.2 * e)) + u * y)
            dk.append(min(0.8, k + 0.75 * e))
        rr.append(ring)
        hollow.append(dk)
    sweep(mb, rr, dark=lambda i, j: hollow[i][j])
    for s in (-1, 1):
        k = [back + d * long * 0.1 + x * s * 1.05 - u * 0.12]
        for t, w in ((0.25, 1.3), (0.45, 1.36), (0.65, 1.12), (0.85, 0.62), (1.02, 0.12)):
            c = back + d * long * t + x * s * w
            c[1] = -0.12 - 0.045 * (c[2] + 2) * -2.2 - 0.1 * t if t > 0.3 else c[1] - 0.62
            k.append(c)
        q = curve(k, 0.26)
        m = len(q)
        rj = []
        for i, c in enumerate(q):
            t = i / (m - 1)
            dd = norm(q[min(i + 1, m - 1)] - q[max(0, i - 1)])
            n1 = norm(np.cross(dd, UP))
            n2 = np.cross(n1, dd)
            h = 0.2 * (1 - 0.45 * t) * (1.35 if 0.08 < t < 0.2 else 1)
            rj.append([c + n1 * 0.12 * (1 - 0.3 * t) * math.cos(a) + n2 * h * math.sin(a) for a in np.linspace(0, math.tau, 11)[:-1]])
        sweep(mb, rj)
    emit('whaleBones', 'solid', 0, mb, **SMOOTH)


# ------------------------------------------------------------------ the balcony over the seals' rocks
def sea_balcony(emit):
    """Boards 8.4 by 4 m at y 0 over a falling slope: the path runs along its back edge (z 0), the sea is at +Z."""
    wood, solid, glow = MB(), MB(), MB()
    X, F = 4.2, 4.0
    outline = [(-X, 0.0), (X, 0.0), (X, F - 1.3), (X - 1.3, F), (-X + 1.3, F), (-X, F - 1.3)]
    joists = [0.15, 1.1, 2.1, 3.1, F - 0.1]
    deck(wood, solid, outline, 0.0, 7, w=0.15, joints=joists, tone=(0.84, 1.06))
    for z in joists:
        half = X - 0.1 if z < 2.6 else X - (z - 2.7) - 0.15
        box(wood, v3(0, -0.15, z), (half, 0.09, 0.055), shade(WARM, 0.7))
    for x in (-3.3, -1.1, 1.1, 3.3):
        end = 3.6 if abs(x) < 2 else 2.95
        box(wood, v3(x, -0.34, end / 2), (0.08, 0.1, end / 2), shade(WARM, 0.62))
        z = end - 0.25
        pole(wood, v3(x, -5.6, z + 0.1), v3(x, -0.24, z), 0.14, shade(OLD, 0.75), 0.12, 9, 0.006, x, 5)
        pole(wood, v3(x, -4.2, 1.2), v3(x, -0.24, 1.2), 0.13, shade(OLD, 0.75), 0.115, 9, 0.006, x + 1, 4)
        pole(wood, v3(x, -2.1, 1.25), v3(x, -0.42, z - 0.05), 0.075, shade(OLD, 0.85), 0.07, 7, 0, x, 2)
        bind(solid, v3(x, -0.52, z), UP, 0.126, 5, 0.012)
        bind(solid, v3(x, -0.52, 1.2), UP, 0.12, 5, 0.012)
        box(wood, v3(x, -5.35, z + 0.1), (0.3, 0.45, 0.3), (0.66, 0.66, 0.64))
    for a, b in ((-3.3, -1.1), (1.1, 3.3), (-1.1, 1.1)):
        za, zb = (2.7 if abs(a) > 2 else 3.35), (2.7 if abs(b) > 2 else 3.35)
        for lo, hi, off in ((-2.6, -0.6, 0.12), (-0.6, -2.6, -0.12)):
            pole(wood, v3(a, lo, za + off), v3(b, hi, zb + off), 0.06, shade(OLD, 0.85), 0.055, 7, 0.004, a + lo, 3)
    rim = outline + outline[:1]
    for (ax, az), (bx, bz) in zip(rim[1:], rim[2:]):
        a, b = v3(ax, -0.1, az), v3(bx, -0.1, bz)
        box(wood, (a + b) / 2, (0.02, 0.085, float(np.linalg.norm(b - a)) / 2 + 0.01), shade(TEAK, 0.8), M=basis(b - a))
    P = [v3(x * 0.98, 0, z if z < 1 else z * 0.975) for x, z in outline]
    for k, (a, b) in enumerate(((1, 2), (2, 3), (3, 4), (4, 5), (5, 0))):
        rail(wood, solid, P[a], P[b], 31 + k, posts=(k == 0, True), h=0.98)
    for i in (2, 5, 1, 0):
        lamp(solid, glow, P[i] + UP * 1.1)
    for kind, mb in (('tri-wood', wood), ('solid', solid), ('glow', glow)):
        emit('seaBalcony', kind, 0, mb, **HARD)


def boat_seat(emit):
    """An old rowing boat stood on its stern, half of it, with a bench inside: shelter from the wind. It opens to +Z."""
    wood, paint, solid = MB(), MB(), MB()
    H, W, D = 2.75, 0.86, 0.86
    N, S = 15, 14
    w = lambda t: W * max(0.0, 1 - t ** 2.5) ** 0.62 * (0.9 + 0.1 * math.sin(min(1, t * 3) * 1.57))
    dp = lambda t: D * max(0.0, 1 - t ** 3) ** 0.7 * (0.86 + 0.14 * math.sin(min(1, t * 3) * 1.57))

    def P(t, k, off=0.0):
        a = math.pi * k / S                              # from one gunwale round the keel to the other
        x, z = math.cos(a), -abs(math.sin(a)) ** 0.86
        return v3(x * (w(t) + off), H * t, z * (dp(t) + off) + 0.42)
    ts = [1 - (1 - i / N) ** 1.35 for i in range(N + 1)]
    ts[-1] = 0.995
    for k in range(S):                                  # planks lap over one another like tiles
        lap = 0.016 if k < S / 2 else 0.0
        band = k in (0, S - 1)
        c_out = (0.96, 0.95, 0.9) if band else WHITE
        for i in range(N):
            q = [P(ts[i], k, 0.024 + lap), P(ts[i], k + 1, 0.024 + 0.016 - lap), P(ts[i + 1], k + 1, 0.024 + 0.016 - lap), P(ts[i + 1], k, 0.024 + lap)]
            mid = sum(q) / 4
            n = norm(np.cross(q[1] - q[0], q[3] - q[0]))
            out_ = float(np.dot(n, mid - v3(0, mid[1], 0.42))) > 0
            wear = lambda p: 0.9 + 0.1 * fnoise(p * v3(3, 0.7, 3), 1.3, 2) - 0.5 * max(0, 0.14 - p[1] / H)
            tgt = solid if band else paint
            ids = [tgt.add(p, n if out_ else -n, shade(c_out, wear(p) * (0.94 + 0.06 * (k % 2)))) for p in q]
            tgt.quad(*(ids if out_ else ids[::-1]))
            g = 20.0 + 10 * (k % 5)
            inn = [P(ts[i], k), P(ts[i], k + 1), P(ts[i + 1], k + 1), P(ts[i + 1], k)]
            ids = [wood.add(p, -n if out_ else n, shade(TEAK, 0.8 + 0.12 * (k % 3) / 2), g=(g + (0 if j in (0, 3) else 0.18), p[1])) for j, p in enumerate(inn)]
            wood.quad(*(ids[::-1] if out_ else ids))
    for k, s in ((0, 1), (S, -1)):                      # the gunwales meet in the stem
        pts = [P(t, k, 0.012) for t in ts] + [v3(0, H + 0.02, 0.42)]
        tube(wood, pts, [0.036] * len(pts), 7, [shade(TEAK, 0.92)] * len(pts), [Z0] * len(pts))
    keel = [P(t, S / 2, 0.05) for t in ts] + [v3(0, H + 0.12, 0.44)]
    tube(wood, keel, [0.042] * len(keel), 6, [shade(TEAK, 0.7)] * len(keel), [Z0] * len(keel))
    for t in (0.42, 0.62, 0.8):                         # frames inside
        pts = [P(t, k, -0.02) for k in np.linspace(0.3, S - 0.3, 13)]
        tube(wood, pts, [0.021] * 13, 5, [shade(TEAK, 0.72)] * 13, [Z0] * 13)
    y = 0.45
    t = y / H
    for k in range(5):                                  # the thwart one sits on
        z = 0.38 - 0.125 * k
        f = max(0.0, 1 - ((0.42 - z) / dp(t)) ** 2) ** 0.55
        box(wood, v3(0, y - 0.018, z), (w(t) * f - 0.005, 0.018, 0.057), shade(TEAK, 0.96 + 0.06 * (k % 2)), ch=0.007)
    box(wood, v3(0, 0.21, 0.4), (w(0.08) - 0.03, 0.2, 0.014), shade(TEAK, 0.82))
    box(wood, v3(0, 0.012, 0.0), (0.98, 0.03, 0.6), shade(OLD, 0.7))
    torus(solid, v3(0, 2.02, -0.03), 0.17, 0.036, hexc('#e8e2d2'), 20, 7, M=np.column_stack([v3(1, 0, 0), v3(0, 0, 1), v3(0, -1, 0)]))
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        bind(solid, v3(math.cos(a) * 0.17, 2.02 + math.sin(a) * 0.17, -0.03), v3(-math.sin(a), math.cos(a), 0), 0.039, 5, 0.009)
    for kind, mb in (('tri-wood', wood), ('paint', paint), ('solid', solid)):
        emit('boatSeat', kind, 0, mb, **HARD)


# ------------------------------------------------------------------ the bottle
def bottle(emit):
    """A bottle from the sea, 0.3 m long, lying along Z; the letter shows through its shoulder. `letterRoll`: the letter alone."""
    solid = MB()
    M = np.column_stack([v3(1, 0, 0), v3(0, 0, -1), v3(0, 1, 0)])
    glass, pale = hexc('#6fc0a6'), hexc('#c4f0de')
    prof = [(0.0, -0.13), (0.034, -0.13), (0.043, -0.122), (0.045, -0.105), (0.045, 0.03), (0.041, 0.058), (0.026, 0.085), (0.0165, 0.1), (0.0155, 0.15), (0.0195, 0.153), (0.0195, 0.166), (0.0155, 0.169), (0.011, 0.169)]
    lathe(solid, prof, 20, glass, at=(0, 0.044, 0), cols=[shade(glass, 0.8)] * 4 + [mix(glass, pale, 0.45), mix(glass, pale, 0.7), pale, mix(glass, pale, 0.5), glass, pale, pale, glass, glass], M=M)
    cylinder(solid, v3(0, 0.044, 0.155), v3(0, 0.044, 0.19), 0.0125, 0.0145, 10, hexc('#b98a56'))
    torus(solid, v3(0, 0.044, 0.112), 0.0185, 0.004, ROPE, 14, 5, M=M)
    torus(solid, v3(0, 0.044, 0.119), 0.0182, 0.0036, shade(ROPE, 0.85), 14, 5, M=M)
    emit('seaBottle', 'solid', 0, solid, **SMOOTH)
    roll = MB()
    lathe(roll, [(0.0, -0.075), (0.017, -0.075), (0.018, -0.072), (0.018, 0.072), (0.017, 0.075), (0.0, 0.075)], 14, hexc('#efe2c0'), M=M)
    torus(roll, v3(0, 0, 0), 0.0185, 0.0026, hexc('#b5402f'), 14, 5, M=M)
    emit('letterRoll', 'solid', 0, roll, **SMOOTH)


def build_coast(emit, font_path):
    font = bpy.data.fonts.load(font_path)
    sunset_deck(emit)
    shadow_terrace(emit, font)
    flower_vault(emit, 'flowerVaultA', 11, WHITE, False)
    flower_vault(emit, 'flowerVaultB', 12, WHITE, True, lit=True)
    flower_vault(emit, 'flowerVaultC', 13, WHITE, False, last=True)
    whale(emit)
    sea_balcony(emit)
    boat_seat(emit)
    bottle(emit)
