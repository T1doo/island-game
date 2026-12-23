"""The canopy walk (树冠栈道): three great trees west of the tree house with round decks in them, a balcony with a net to
lie in at the second, and at the third a stair that winds round the trunk up to a look-out above the leaves. Also the
basket one hoists oneself up in, and the orchids that are planted on the trunks.

Measures the game relies on (src/world/canopy/plan.ts repeats them): every model stands unturned with the middle of its
trunk at the origin; TREES holds places and heights of the decks above the origin, STAIR the winding stair. Angles run from +X to +Z.
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD
from scenery_props import bind
from scenery_tower import beam
from skit import DARK, IRON, ROPE, WARM, lathe, sphere, torus
from wood_kit import BARK, OLD, PEELED, bolt, buttress, coil_round, crown, fern, pole, rail, stem, vine
from wood_treehouse import BLOOM, braces, lantern

HOUSE = (332.6, 38.42)                                         # where the first bridge leaves the deck of the tree house
TREES = [dict(x=329.8, z=51.2, H=7.9, R=2.2, r=0.52), dict(x=315.5, z=58.2, H=6.5, R=2.6, r=0.64), dict(x=301.5, z=66.0, H=9.65, R=2.6, r=0.6)]
STAIR = dict(start=20, turn=541, rise=8.3, steps=42, r0=0.56, r1=1.56)
TOP_R, HOLE = 2.6, (12, 201)                                  # the look-out, and the part of its circle the stair comes up through
NET = dict(a=78, half=0.95, out=2.3)                           # the balcony at the second tree: its direction, half its width, how far it reaches
LIFT = 180
RAD = math.pi / 180
ORCHIDS = [[(-150, 0), (-20, 1)], [(-110, 0), (165, 1)], [(-140, 0), (-70, 1)]]      # where the baskets of seedlings hang, per tree
LEAF, LEAF2 = hexc('#4f7f3a'), hexc('#6f9a4c')


def polar(a, r, y=0.0):
    return v3(math.cos(a) * r, y, math.sin(a) * r)


def toward(p, q):
    return math.atan2(q[1] - p[1], q[0] - p[0])


def plank(wood, a0, a1, r0, r1, top, thick, col, lift=0.0):
    """A board cut to a wedge, lying along a radius."""
    m, g = (a0 + a1) / 2, 0.004
    along = v3(math.cos(m), 0, math.sin(m))
    across = v3(-math.sin(m), 0, math.cos(m))
    h0, h1 = math.tan((a1 - a0) / 2) * r0 - g, math.tan((a1 - a0) / 2) * r1 - g
    y = top + lift
    P = [along * r + across * s * h + UP * yy for yy in (y, y - thick) for r, s, h in ((r0, -1, h0), (r1, -1, h1), (r1, 1, h1), (r0, 1, h0))]
    off = (round(m * 40) * 0.37, round(r0 * 7) * 0.61)
    for ids, n, k in (((0, 3, 2, 1), UP, 1.0), ((4, 5, 6, 7), -UP, 0.6), ((1, 2, 6, 5), along, 0.8), ((0, 4, 7, 3), -along, 0.8), ((0, 1, 5, 4), -across, 0.75), ((3, 7, 6, 2), across, 0.75)):
        q = [wood.add(P[i], n, shade(col, k), g=(off[0] + float(np.dot(P[i], across)) + (0 if abs(n[1]) > 0.5 else P[i][1]), off[1] + float(np.dot(P[i], along)))) for i in ids]
        wood.quad(*q)


def fan(wood, solid, r0, R, top, seed, a0=0.0, a1=math.tau):
    """A round deck of wedge boards in two rings that meet on a joist."""
    rng, mid = random.Random(seed), r0 + (R - r0) * 0.46
    for lo, hi, w in ((r0, mid, 0.15), (mid, R, 0.17)):
        n = max(4, round((a1 - a0) * hi / w))
        for i in range(n):
            t = rng.uniform(0.82, 1.04)
            p, q = a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n
            plank(wood, p, q, lo + 0.003, hi - 0.003 + (rng.uniform(-0.012, 0.02) if hi == R else 0), top, 0.05, (t, 0.96 * t, 0.9 * t), rng.uniform(-0.0025, 0.0025))
            m = (p + q) / 2
            for r in (lo + 0.07, hi - 0.07):
                c = polar(m, r, top + 0.0035)
                k = [solid.add(c + v3(math.cos(g) * 0.007, 0, math.sin(g) * 0.007), UP, IRON) for g in (0, -1.6, -3.1, -4.7)]
                solid.quad(*k)


def circle(wood, R, y, hw, hh, col, a0=0.0, a1=math.tau, n=None):
    n = n or max(3, round((a1 - a0) * R / 0.62))
    for i in range(n):
        beam(wood, polar(a0 + (a1 - a0) * i / n, R, y), polar(a0 + (a1 - a0) * (i + 1) / n, R, y), hw, hh, shade(col, 0.95 + 0.1 * (i % 2)), ch=0.008)


def fence(wood, solid, R, y, gaps, seed, a0=None, a1=None):
    """Railings round a deck. gaps: (angle, half the width); each gets the two stout posts that hold a bridge's ropes, or none."""
    g = sorted(((a % math.tau, math.asin(h / R), h) for a, h in gaps))
    spans = [(g[i][0] + g[i][1], g[(i + 1) % len(g)][0] - g[(i + 1) % len(g)][1] + (math.tau if i == len(g) - 1 else 0)) for i in range(len(g))]
    for s, (p, q) in enumerate(spans):
        n = max(1, round((q - p) * R / 1.25))
        for i in range(n):
            u, w = p + (q - p) * i / n, p + (q - p) * (i + 1) / n
            rail(wood, solid, polar(u, R, y), polar(w, R, y), seed + s * 20 + i, posts=(False, i < n - 1))


def rope_posts(wood, solid, a, R, y, half=0.64, high=1.22):
    along, across = polar(a, 1), v3(-math.sin(a), 0, math.cos(a))
    for s in (-1, 1):
        p = along * R + across * s * half
        pole(wood, p + UP * (y - 0.4), p + UP * (y + high), 0.07, OLD, 0.06, 9, 0.004, 3 + s + a, 2)
        sphere(wood, p + UP * (y + high), 0.065, OLD, 8, squash=(1, 0.5, 1))
        bind(solid, p + UP * (y + 0.95), UP, 0.066, 6, 0.012)
        tube(solid, [p + UP * (y + 0.95) - across * s * 0.04, along * (R + 0.1) + across * s * 0.525 + UP * (y + 0.95)], [0.018] * 2, 5, [ROPE] * 2, [(0, 0)] * 2, cap=False)


def under(wood, solid, r, R, y, ends):
    """What carries a round deck: two girders that clasp the trunk, two ring beams, struts from the trunk to the outer one."""
    for z in (-r - 0.07, r + 0.07):
        x = math.sqrt((R - 0.15) ** 2 - z * z)
        beam(wood, v3(-x, y - 0.3, z), v3(x, y - 0.3, z), 0.07, 0.1, shade(DARK, 1.15), ch=0.016)
        for q in (-r * 0.5, r * 0.5):
            bolt(solid, v3(q, y - 0.3, z + math.copysign(0.073, z)), v3(0, 0, z), 0.036)
    circle(wood, r + 0.1 + (R - r) * 0.46, y - 0.13, 0.045, 0.075, shade(DARK, 1.3), n=10)
    circle(wood, R - 0.14, y - 0.13, 0.05, 0.075, shade(DARK, 1.25), n=14)
    circle(wood, R + 0.012, y - 0.085, 0.02, 0.09, shade(DARK, 1.6), n=22)
    braces(wood, solid, (0, 0), r, [tuple(polar(a * RAD, R - 0.16)[[0, 2]]) for a in ends], y - 0.24, 2.6, 0.065)
    ringp = [polar(a, r + 0.07, y + 0.026) for a in np.linspace(0, math.tau, 33)]
    tube(solid, ringp, [0.028] * 33, 6, [shade(ROPE, 0.82 + 0.14 * (k % 2)) for k in range(33)], [(0, 0)] * 33, cap=False)


def creep(bloom, rng, P, R, a0, y0, y1, turn, r=0.02, n=36, flowers=True):
    pts = []
    for k in range(9):
        y = y0 + (y1 - y0) * k / 8
        i = min(range(len(P)), key=lambda q: abs(P[q][1] - y))
        pts.append(v3(P[i][0], y, P[i][2]) + polar(a0 + turn * k / 8, R[i] * 1.1 + 0.018))
    vine(bloom, rng, pts, r, n, 0.12, BLOOM if flowers else None)


def seedlings(wood, solid, bloom, rng, a, r, y):
    """A flat basket of coconut fibre on a hook in the trunk, full of young orchids."""
    c = polar(a, r + 0.17, y)
    M = rot_y(-a)
    lathe(solid, [(0.0, -0.1), (0.09, -0.1), (0.13, -0.05), (0.15, 0.03), (0.162, 0.035), (0.16, 0.05), (0.14, 0.05), (0.13, 0.02), (0.0, 0.015)], 16, hexc('#a5804a'), at=c,
          cols=[hexc('#7a5a34'), hexc('#8a683c'), hexc('#a5804a'), hexc('#b8925a'), hexc('#8a683c'), hexc('#b8925a'), hexc('#8a683c'), hexc('#5a4630'), hexc('#54422e')])
    for k in range(3):
        torus(solid, c + UP * (-0.075 + 0.035 * k), 0.112 + 0.017 * k, 0.007, shade(ROPE, 0.85 + 0.1 * (k % 2)), 18, 4)
    hook = polar(a, r - 0.01, y + 0.36)
    cylinder(solid, hook, hook + polar(a, 0.075), 0.009, 0.007, 6, IRON)
    for s in (-0.6, 0.6, math.pi):
        e = c + M @ v3(math.cos(s) * 0.148, 0.04, math.sin(s) * 0.148)
        cylinder(solid, e, hook + polar(a, 0.06), 0.0045, 0.0045, 4, ROPE, cap=False)
    for k in range(6):
        p = c + v3(math.cos(k * 2.4) * 0.075, 0.02, math.sin(k * 2.4) * 0.075)
        for j in range(4):
            leaf_blade(bloom, p, k + j * 1.7, 0.1 + 0.02 * (j % 2), 0.024, 0.7, LEAF if j % 2 else LEAF2)


def leaf_blade(mb, p, a, L, w, lift, col, droop=0.6):
    """A thick strap leaf from p, going off in direction a."""
    d, s = v3(math.cos(a), 0, math.sin(a)), v3(-math.sin(a), 0, math.cos(a))
    prev = None
    for i in range(5):
        t = i / 4
        q = p + d * L * t * (1 - 0.15 * t) + UP * L * (lift * t - droop * t * t)
        ww = w * math.sin(math.pi * min(1, 0.18 + 0.8 * t)) ** 0.7 * (1 if i < 4 else 0.05)
        n = norm(UP - d * (lift - 2 * droop * t))
        row = [mb.add(q + s * u * ww + n * abs(u) * w * 0.25, norm(n - s * u * 0.4), shade(col, 0.8 + 0.3 * t if u else 0.72 + 0.2 * t), fix=True) for u in (-1, 0, 1)]
        if prev:
            for k in (0, 1):
                mb.quad(prev[k], prev[k + 1], row[k + 1], row[k])
        prev = row


# ------------------------------------------------------------------ the three trees
def big_tree(bark, seed, r, top, lean=0.12):
    f = r / 0.52
    pts = [(lean * 1.6, -1.8, lean), (lean * 1.2, 0.2, lean * 0.8), (lean * 0.3, 2.4, lean * 0.2), (0, 4.6, 0), (0, 7.0, 0), (0, 10.0, 0), (0, top - 1.0, 0), (0, top, 0)]
    P, R = stem(bark, pts, [1.25 * f, 0.96 * f, 0.66 * f, 0.57 * f, r, r * 0.97, r * 0.86, r * 0.8], 20, seed, 0.075, 5, 3, cap=True)
    buttress(bark, (lean * 1.2, 0, lean * 0.8), 0.86 * f, [seed + k * math.tau / 5 + 0.3 * math.sin(k * 2.1 + seed) for k in range(5)], seed, 2.6 * f, 2.7 * f)
    return P, R


def simple_tree(emit, name, k, gaps, seed, top, limbs, lobes):
    T = TREES[k]
    H, R, r = T['H'], T['R'], T['r']
    rng = random.Random(seed)
    wood, solid, glow, bark, leaf, bloom, far = MB(), MB(), MB(), MB(), MB(), MB(), MB()
    P, rad = big_tree(bark, seed, r, top)
    arms = []
    for a, y0, out, y1, w in limbs:
        a *= RAD
        s, e = v3(0, y0, 0), polar(a, out, y1)
        stem(bark, [s, polar(a, out * 0.35, y0 + (y1 - y0) * 0.42), polar(a + 0.08, out * 0.7, y0 + (y1 - y0) * 0.74), e], [w * 1.7, w * 1.25, w * 1.1, w], 10, a, 0.07, 4, 3, moss=0.65)
        arms.append((e, w * 0.95))
    crown(leaf, bark, lobes, arms, 80 + seed, 2.4, 10, 10, H + 2.9)
    crown(far, None, lobes, arms, 80 + seed, 2.4, 10, 10, H + 2.9, lod=1, twigs=False)
    under(wood, solid, r, R, H, range(12, 372, 45))
    fan(wood, solid, r + 0.05, R, H, seed)
    fence(wood, solid, R - 0.09, H, [(a, 0.64 if kind == 'bridge' else NET['half'] if kind == 'net' else 0.62) for a, kind in gaps], seed * 7)
    for a, kind in gaps:
        if kind == 'bridge':
            rope_posts(wood, solid, a, R - 0.09, H)
    creep(bloom, rng, P, rad, seed, 0.2, H - 0.5, 2.0); creep(bloom, rng, P, rad, seed + 2.4, H + 2.4, top - 1, -1.6, 0.018, 30)
    creep(bloom, rng, P, rad, seed + 4.0, 0.4, H - 0.6, -1.3, 0.018, 30, False)
    for a, y, s in ((seed, 0.1, 0.65), (seed + 2, 0.08, 0.6), (seed + 4.2, 0.1, 0.55)):
        fern(bloom, rng, polar(a, rad[1] + 0.5, y), s, 10)
    for a, _ in ORCHIDS[k]:
        seedlings(wood, solid, bloom, rng, a * RAD, r, H + 1.0)
    # a lantern under a limb, and a coil of rope against the rail
    a, y0, out, y1, w = limbs[0]
    p = polar(a * RAD, out * 0.42, y0 + (y1 - y0) * 0.5)
    lantern(solid, glow, v3(p[0], H + 2.15, p[2]), 1.15, max(0.1, p[1] - H - 2.15 - 0.4))
    return wood, solid, glow, bark, leaf, far, bloom, rng


def finish(emit, name, wood, solid, glow, bark, leaf, far, bloom):
    emit(name, 'bark', 0, bark); emit(name, 'leaf', 0, leaf); emit(name, 'leaf', 2, far)
    emit(name, 'tri-wood', 0, wood, **HARD); emit(name, 'solid', 0, solid, **HARD); emit(name, 'glow', 0, glow); emit(name, 'solid-deco', 0, bloom)


def at(k):
    return TREES[k]['x'], TREES[k]['z']


def first(emit):
    gaps = [(toward(at(0), HOUSE), 'bridge'), (toward(at(0), at(1)), 'bridge')]
    limbs = [(20, 11.4, 3.2, 14.2, 0.26), (140, 11.8, 3.3, 14.6, 0.27), (255, 11.6, 3.1, 14.3, 0.25), (70, 13.8, 1.6, 16.8, 0.2)]
    lobes = [(4.0, 15.6, 1.5, 3.0, 1.8, 3.0, 0), (-3.4, 16.0, 2.9, 3.1, 1.8, 3.1, 1), (-1.1, 15.7, -4.0, 3.0, 1.7, 3.0, 2), (0.8, 18.2, 1.4, 3.2, 1.9, 3.2, 3), (3.2, 16.2, -2.6, 2.4, 1.5, 2.4, 0), (-4.6, 15.6, -1.0, 2.4, 1.5, 2.4, 1)]
    parts = simple_tree(emit, 'canopyFirst', 0, gaps, 3, 16.4, limbs, lobes)
    wood, solid, glow, bark, leaf, far, bloom, rng = parts
    coil_round(solid, tuple(polar(-1.2, 1.75, TREES[0]['H'] + 0.06)), 0.17, 4)
    finish(emit, 'canopyFirst', *parts[:7])


def net(mb, P, nu, nv, r=0.0065):
    """Cords crossing slantwise over the surface P(u, v), a knot where they meet."""
    for i in range(nu):
        for j in range(nv):
            a, b, c, d = P(i / nu, j / nv), P((i + 1) / nu, j / nv), P((i + 1) / nu, (j + 1) / nv), P(i / nu, (j + 1) / nv)
            m = (a + b + c + d) / 4
            for q in (a, b, c, d):
                cylinder(mb, m, q, r, r, 4, shade(ROPE, 0.93), cap=False)
            sphere(mb, m, r * 1.9, ROPE, 5)


def second(emit):
    T = TREES[1]
    H, R = T['H'], T['R']
    na = NET['a'] * RAD
    gaps = [(toward(at(1), at(0)), 'bridge'), (toward(at(1), at(2)), 'bridge'), (na, 'net')]
    limbs = [(200, 10.6, 3.6, 13.4, 0.3), (80, 10.8, 3.6, 13.4, 0.3), (320, 10.7, 3.6, 13.5, 0.29), (20, 13.0, 1.8, 16.2, 0.22)]
    lobes = [(-4.4, 14.8, -1.6, 3.3, 1.9, 3.3, 0), (0.8, 14.7, 5.0, 3.2, 1.8, 3.2, 1), (3.5, 14.8, -3.4, 3.2, 1.8, 3.2, 2), (0.6, 17.4, 0.4, 3.6, 2.1, 3.6, 3), (-3.8, 15.4, 3.0, 2.6, 1.6, 2.6, 1), (4.6, 15.4, 1.4, 2.6, 1.6, 2.6, 2), (-0.8, 15.0, -4.9, 2.5, 1.5, 2.5, 0)]
    wood, solid, glow, bark, leaf, far, bloom, rng = simple_tree(emit, 'canopySecond', 1, gaps, 5, 15.8, limbs, lobes)
    # the balcony: two spars out from under the deck, a frame, and a net laced into it
    along, across, h, out = polar(na, 1), v3(-math.sin(na), 0, math.cos(na)), NET['half'], NET['out']
    Q = lambda o, s, y=0.0: along * (R - 0.09 + o) + across * s + UP * (H + y)
    for s in (-1, 1):
        beam(wood, along * (R - 1.7) + across * s * (h - 0.02) + UP * (H - 0.22), Q(out, s * (h - 0.02), -0.12), 0.07, 0.085, shade(DARK, 1.3), ch=0.016)
        beam(wood, polar(na, T['r'] * 0.7, H - 2.7) + across * s * 0.3, Q(out * 0.62, s * (h - 0.02), -0.2), 0.065, 0.075, shade(DARK, 1.15), ch=0.014)
        # a rope from its corner up to the limb above
        tube(solid, [Q(out - 0.04, s * h, 1.02), polar(na, 2.2, H + 5.0) + across * s * 0.15], [0.016] * 2, 6, [ROPE] * 2, [(0, 0)] * 2, cap=False)
        rail(wood, solid, Q(0.0, s * h), Q(out, s * h), 90 + s, posts=(True, True))
    beam(wood, Q(out, -h - 0.08, -0.1), Q(out, h + 0.08, -0.1), 0.06, 0.07, shade(DARK, 1.35), ch=0.014)
    beam(wood, Q(0.1, -h - 0.08, -0.1), Q(0.1, h + 0.08, -0.1), 0.06, 0.07, shade(DARK, 1.35), ch=0.014)
    rail(wood, solid, Q(out, -h), Q(out, h), 95, posts=(False, False))
    sag = lambda u, v: -0.03 - 0.3 * (4 * u * (1 - u)) ** 0.7 * (4 * v * (1 - v)) ** 0.7
    S = lambda u, v: Q(0.17 + (out - 0.24) * u, (h - 0.09) * (2 * v - 1), sag(u, v))
    net(bloom, S, 14, 11)
    edge = [S(u, 0) for u in np.linspace(0, 1, 9)] + [S(1, v) for v in np.linspace(0.125, 1, 8)] + [S(u, 1) for u in np.linspace(0.875, 0, 8)] + [S(0, v) for v in np.linspace(0.875, 0, 8)]
    tube(solid, edge, [0.017] * len(edge), 6, [shade(ROPE, 0.85 + 0.12 * (i % 2)) for i in range(len(edge))], [(0, 0)] * len(edge), cap=False)
    for i in range(0, len(edge) - 1, 2):                          # laced to the frame
        p = edge[i]
        o = norm((p - Q(out / 2, 0, p[1] - H)) * v3(1, 0, 1))
        torus(solid, p + o * 0.04, 0.045, 0.008, shade(ROPE, 0.8), 9, 4, M=np.stack([o, v3(-o[2], 0, o[0]), -UP], axis=1))
    from scenery_camp import pillow
    p = S(0.2, 0.5)
    pillow(solid, p + UP * 0.07, (0.16, 0.06, 0.24), hexc('#d9774f'), rot_y(-na), n=9)
    finish(emit, 'canopySecond', wood, solid, glow, bark, leaf, far, bloom)


def third(emit):
    T, S = TREES[2], STAIR
    H, R, r = T['H'], T['R'], T['r']
    top, rng = H + S['rise'], random.Random(9)
    wood, solid, glow, bark, leaf, bloom, far = MB(), MB(), MB(), MB(), MB(), MB(), MB()
    P, rad = big_tree(bark, 9, r, top - 0.06, 0.1)
    # limbs that leave the trunk where nobody on the stair meets them
    arms, limbs = [], [(50, 13.9, 4.0, 15.4), (112, 14.8, 4.0, 15.9), (165, 15.6, 4.0, 16.3), (212, 15.7, 3.9, 16.4), (256, 16.2, 3.9, 16.5), (297, 16.6, 3.9, 16.5)]
    for a, y0, out, y1 in limbs:
        a *= RAD
        stem(bark, [v3(0, y0 - 0.15, 0), polar(a, 1.5, y0 + 0.1), polar(a + 0.06, 2.8, (y0 + y1) / 2 + 0.05), polar(a, out, y1 - 0.5)], [0.36, 0.27, 0.23, 0.19], 10, a, 0.07, 4, 3, moss=0.65)
        arms.append((polar(a, out, y1 - 0.5), 0.18))
    lobes = [(*polar(a * RAD, 5.5 + 0.35 * (i % 2), y1 - 0.25), 2.5, 1.45, 2.5, i) for i, (a, _, _, y1) in enumerate(limbs)]
    lobes += [(*polar(-14 * RAD, 5.4, 15.9), 2.5, 1.4, 2.5, 5), (*polar(18 * RAD, 5.6, 15.4), 2.4, 1.4, 2.4, 0)]
    crown(leaf, bark, lobes, arms, 91, 2.1, 10, 10, H + 3.0)
    crown(far, None, lobes, arms, 91, 2.1, 10, 10, H + 3.0, lod=1, twigs=False)
    # ---- the lower deck
    gaps = [(toward(at(2), at(1)), 'bridge'), (LIFT * RAD, 'lift')]
    under(wood, solid, r, R, H, range(12, 372, 45))
    fan(wood, solid, r + 0.05, R, H, 9)
    fence(wood, solid, R - 0.09, H, [(a, 0.64) for a, _ in gaps], 63)
    rope_posts(wood, solid, gaps[0][0], R - 0.09, H)
    # ---- the winding stair
    n, da, dy = S['steps'], S['turn'] * RAD / S['steps'], S['rise'] / S['steps']
    A = lambda k: S['start'] * RAD + k * da
    Y = lambda k: H + (k + 1) * dy
    for k in range(n - 1):
        t = 0.9 + 0.1 * math.sin(k * 2.7)
        plank(wood, A(k) - 0.02, A(k + 1) + 0.025, S['r0'], S['r1'], Y(k), 0.055, (t, 0.96 * t, 0.9 * t))
        m = (A(k) + A(k + 1)) / 2
        beam(wood, polar(m, S['r0'] - 0.03, Y(k) - 0.1), polar(m, S['r1'] - 0.02, Y(k) - 0.1), 0.035, 0.045, shade(DARK, 1.3), ch=0.008)       # the arm under each tread, let into the trunk
        box(wood, polar(m, r + 0.03, Y(k) - 0.13), (0.05, 0.085, 0.06), shade(DARK, 1.15), M=rot_y(-m))
    for k in range(-1, n - 1):                                  # the string along the outer ends
        beam(wood, polar(A(k + 0.5), S['r1'], Y(k) - 0.1), polar(A(k + 1.5), S['r1'], Y(k + 1) - 0.1), 0.03, 0.1, shade(DARK, 1.45), ch=0.006)
    for k in range(3, n - 6, 5):                               # struts back to the trunk
        m = A(k + 0.5)
        beam(wood, polar(m, r * 0.85, Y(k) - 1.05), polar(m, S['r1'] - 0.12, Y(k) - 0.19), 0.04, 0.05, shade(DARK, 1.2), ch=0.008)
    hand = []
    for k in range(-1, n):
        p = polar(A(k + 0.5), S['r1'] - 0.02, Y(k))
        hand.append(p + UP * 1.0)
        if k % 2 == 0 and k < n - 1:
            pole(wood, p - UP * 0.12, p + UP * 1.0, 0.027, OLD, 0.023, 7, 0.006, k, 2)
            for y in (0.36, 0.68):
                torus(solid, p + UP * y, 0.028, 0.007, ROPE, 8, 4)
    tube(wood, hand, [0.037 + 0.003 * math.sin(i * 1.9) for i in range(len(hand))], 8, [shade(PEELED, 0.95 + 0.06 * (i % 2)) for i in range(len(hand))], [(0, 0)] * len(hand))
    for y in (0.36, 0.68):
        tube(solid, [p - UP * (1.0 - y) for p in hand], [0.011] * len(hand), 5, [ROPE] * len(hand), [(0, 0)] * len(hand), cap=False)
    # ---- the look-out
    a0, a1 = (HOLE[1] - 360) * RAD, HOLE[0] * RAD
    fan(wood, solid, 0.0 + 0.1, TOP_R, top, 11, a0, a1)
    circle(wood, 1.35, top - 0.13, 0.045, 0.075, shade(DARK, 1.3), a0, a1)
    circle(wood, TOP_R - 0.12, top - 0.13, 0.05, 0.075, shade(DARK, 1.25), a0, a1)
    circle(wood, TOP_R + 0.012, top - 0.085, 0.02, 0.09, shade(DARK, 1.6), a0, a1)
    for a in (a0, a1):                                          # the two edges of the way up
        o = v3(-math.sin(a), 0, math.cos(a)) * (-0.03 if a == a0 else 0.03)
        beam(wood, polar(a, 0.1, top - 0.1) + o, polar(a, TOP_R, top - 0.1) + o, 0.03, 0.1, shade(DARK, 1.45), ch=0.006)
    for k in range(5):                                          # struts from the trunk; past them the steps come too close
        a = (-150 + 31 * k) * RAD
        beam(wood, polar(a, r * 0.7, top - 1.35), polar(a, TOP_R - 0.2, top - 0.2), 0.06, 0.07, shade(DARK, 1.15), ch=0.012)
    Rr = TOP_R - 0.09
    count = 6
    for i in range(count):
        u, w = a0 + 0.04 + (a1 - a0 - 0.08) * i / count, a0 + 0.04 + (a1 - a0 - 0.08) * (i + 1) / count
        rail(wood, solid, polar(u, Rr, top), polar(w, Rr, top), 120 + i, posts=(i == 0, True))
    rail(wood, solid, polar(a1 - 0.05, Rr, top), polar(a1 - 0.17, 0.62, top), 140, posts=(False, True))
    # at the head of the stair the rail starts outside the steps
    rail(wood, solid, polar(a0 + 0.04, Rr, top), polar(a0 + 0.03, S['r1'] + 0.06, top), 141, posts=(False, True))
    # the top of the trunk is a round table with a compass rose let into it
    lathe(bark, [(0.44, -0.1), (0.42, 0.3), (0.43, 0.7), (0.4, 0.74), (0.0, 0.745)], 20, BARK, at=(0, top, 0), cols=[shade(BARK, 0.8), BARK, BARK, shade(BARK, 1.1), shade(BARK, 1.1)])
    lathe(wood, [(0.405, 0.742), (0.4, 0.752), (0.0, 0.754)], 24, shade(WARM, 1.05), at=(0, top, 0))
    brass = hexc('#c9a14a')
    torus(solid, v3(0, top + 0.756, 0), 0.31, 0.006, brass, 32, 5)
    for k in range(8):
        a, L = k * math.pi / 4, 0.29 if k % 2 == 0 else 0.17
        for s in (-1, 1):
            q = [solid.add(p + UP * (top + 0.759), UP, shade(brass, 1.1 if s > 0 else 0.7)) for p in (v3(0, 0, 0), polar(a, L), polar(a + s * math.pi / 8, 0.06))]
            solid.tri(*(q if s < 0 else q[::-1]))
    sphere(solid, polar(-math.pi / 2, 0.345, top + 0.758), 0.014, hexc('#c4533f'), 8)              # north
    # a bench along the rail, away from the stair
    for i in range(4):
        u, w = -80 + i * 13, -80 + (i + 1) * 13
        for q in range(3):
            plank(wood, u * RAD, w * RAD, 1.95 + q * 0.12, 2.06 + q * 0.12, top + 0.44, 0.035, shade(WARM, 0.95 + 0.06 * ((i + q) % 2)))
    for i in range(5):
        a = (-80 + i * 13) * RAD
        a += 0.03 if i == 0 else -0.03 if i == 4 else 0
        beam(wood, polar(a, 1.95, top + 0.375), polar(a, 2.31, top + 0.375), 0.022, 0.03, shade(DARK, 1.4), ch=0.004)
        for q in (1.99, 2.27):
            beam(wood, polar(a, q, top - 0.01), polar(a, q, top + 0.36), 0.024, 0.024, shade(DARK, 1.45), ch=0.004)
    # a pole with a lantern and a pennant
    p = polar(-104 * RAD, Rr + 0.02)
    pole(wood, p + UP * (top - 0.3), p + UP * (top + 3.0), 0.045, OLD, 0.028, 8, 0.01, 4, 4)
    tube(solid, [p + UP * (top + 2.25), p * 0.86 + UP * (top + 2.36), p * 0.74 + UP * (top + 2.3)], [0.009] * 3, 6, [IRON] * 3, [(0, 0)] * 3)
    lantern(solid, glow, p * 0.74 + UP * (top + 2.02), 1.15, 0.02)
    cloth = MB()
    from skit import sheet
    f0 = p + UP * (top + 2.95)
    for f in (False, True):
        sheet(cloth, lambda u, v: f0 + v3(0.04 + 0.85 * u, -0.02 - 0.03 * u - (0.46 * (v - 0.5) * (1 - 0.86 * u) + 0.23), 0.05 * math.sin(u * 5) + (0.002 if f else 0)), 8, 6,
              lambda u, v: hexc('#f6efdf') if abs(v - 0.5) > 0.34 or u < 0.12 else hexc('#4f9a5a'), wind=lambda u, v: (0.15 + 0.6 * u, 0.2), flat=True, flip=f)
    # ---- the gallows of the lift, over the gap on the west side
    a = LIFT * RAD
    along, across = polar(a, 1), v3(-math.sin(a), 0, math.cos(a))
    for s in (-1, 1):
        p = along * (R - 0.09) + across * s * 0.72
        box(wood, p + UP * (H + 1.35), (0.07, 1.75, 0.07), shade(DARK, 1.4), ch=0.014)
        beam(wood, p - along * 0.5 + UP * (H + 2.98), p + along * 1.35 + UP * (H + 2.98), 0.06, 0.08, shade(DARK, 1.35), ch=0.014)
        beam(wood, p + UP * (H + 2.2), p + along * 0.72 + UP * (H + 2.9), 0.045, 0.055, shade(DARK, 1.5), ch=0.01)
        beam(wood, p - along * 0.45 + UP * (H + 2.92), p - along * 0.02 + UP * (H + 2.4), 0.04, 0.05, shade(DARK, 1.5), ch=0.01)
        bolt(solid, p + across * s * 0.07 + UP * (H + 2.22), across * s, 0.032)
        bolt(solid, p + across * s * 0.07 + UP * (H - 0.22), across * s, 0.032)
    for o in (0.12, 0.42, 0.72, 1.28):
        beam(wood, along * (R + o - 0.09) - across * (1.35 if o == 0.72 else 0.82) + UP * (H + 3.1), along * (R + o - 0.09) + across * 0.82 + UP * (H + 3.1), 0.05, 0.06, shade(DARK, 1.45), ch=0.01)
    box(wood, along * (R + 0.02) + UP * (H + 2.55), (0.02, 0.14, 0.52), shade(WARM, 0.86), ch=0.012)        # a board for the name
    for s in (-1, 1):
        for q in (-0.03, 0.03):
            cylinder(solid, along * (R + 0.02 + q) + across * s * 0.4 + UP * (H + 2.66), along * (R + 0.02) + across * s * 0.4 + UP * (H + 3.05), 0.007, 0.007, 5, ROPE)
    c = along * (R + 0.72)
    # two pulleys: over the middle of the basket and over the counterweight; the hand rope, which the game draws, hangs from the frame
    for s in (0.0, -1.2):
        q = c + across * s + UP * (H + 2.88)
        torus(solid, q, 0.075, 0.018, IRON, 18, 7, M=rot_x(math.pi / 2))
        lathe(solid, [(0.0, -0.02), (0.07, -0.02), (0.07, 0.02), (0.0, 0.02)], 16, shade(WARM, 0.8), at=q, M=rot_x(math.pi / 2))
        for z in (-0.034, 0.034):
            box(solid, q + v3(0, 0.05, z), (0.022, 0.12, 0.006), IRON, ch=0.002)
    tube(solid, [c + UP * (H + 2.955), c - across * 1.2 + UP * (H + 2.955)], [0.013] * 2, 6, [ROPE] * 2, [(0, 0)] * 2, cap=False)
    bind(solid, c + across * 0.36 + UP * (H + 3.1), v3(1, 0, 0), 0.062, 5, 0.012)
    lantern(solid, glow, along * (R - 0.35) + across * 0.72 + UP * (H + 2.45), 1.0, 0.24)
    # ---- what grows
    creep(bloom, rng, P, rad, 0.4, 0.2, H - 0.5, 2.0); creep(bloom, rng, P, rad, 3.0, 0.3, H - 0.6, -1.5, 0.018, 30)
    for a, y, s in ((0.5, 0.1, 0.7), (2.4, 0.08, 0.6), (4.4, 0.1, 0.6)):
        fern(bloom, rng, polar(a, rad[1] + 0.55, y), s, 10)
    for a, _ in ORCHIDS[2]:
        seedlings(wood, solid, bloom, rng, a * RAD, r, H + 1.0)
    finish(emit, 'canopyThird', wood, solid, glow, bark, leaf, far, bloom)
    emit('canopyThird', 'canvas', 0, cloth)


# ------------------------------------------------------------------ the lift
def lift(emit):
    """`hoistBasket`: origin in the middle of its floor's top, open on -X and +X, 1.2 m of rope above the ring at y = 2.35 is
    the game's. `hoistRope`: 1 m of rope up from the origin. `hoistWeight`: a stone in a net, hanging from the origin."""
    wood, solid = MB(), MB()
    fan(wood, solid, 0.02, 0.6, 0.0, 4)
    circle(wood, 0.58, -0.075, 0.03, 0.03, shade(DARK, 1.3), n=14)
    for z in (-0.3, 0.3):
        beam(wood, v3(-0.5, -0.1, z), v3(0.5, -0.1, z), 0.035, 0.04, shade(DARK, 1.2), ch=0.008)
    cane = hexc('#c79a5c')
    for s in (-1, 1):                                           # two woven sides
        a0, a1 = s * math.pi / 2 - 0.98, s * math.pi / 2 + 0.98
        ribs = 13
        for i in range(ribs):
            a = a0 + (a1 - a0) * i / (ribs - 1)
            cylinder(solid, polar(a, 0.57, -0.06), polar(a, 0.62, 0.92), 0.013 if 0 < i < ribs - 1 else 0.022, 0.011 if 0 < i < ribs - 1 else 0.02, 6, shade(cane, 0.75))
        for j in range(15):
            y, n = 0.05 + j * 0.059, 24
            pts = [polar(a0 + (a1 - a0) * i / n, 0.572 + 0.05 * y + 0.014 * math.cos((a1 - a0) * i / n / ((a1 - a0) / (ribs - 1)) * math.pi + j * math.pi), y) for i in range(n + 1)]
            tube(solid, pts, [0.0135] * (n + 1), 4, [shade(cane, 0.86 + 0.16 * ((j * 7) % 3) / 2)] * (n + 1), [(0, 0)] * (n + 1), cap=False, squash=[(0.6, 2.1)] * (n + 1))
        rim = [polar(a0 + (a1 - a0) * i / 24, 0.622, 0.94) for i in range(25)]
        for q in range(3):
            tube(solid, [p + UP * math.sin(i * 1.3 + q * 2.1) * 0.014 + norm(p * v3(1, 0, 1)) * math.cos(i * 1.3 + q * 2.1) * 0.014 for i, p in enumerate(rim)], [0.016] * 25, 5, [shade(cane, 0.8 + 0.12 * q)] * 25, [(0, 0)] * 25)
        for a in (a0, a1):
            e = polar(a, 0.6, 0.0)
            tube(solid, [e - UP * 0.1, polar(a, 0.635, 0.94), polar(a, 0.52, 1.5), v3(0, 2.3, 0)], [0.012] * 4, 6, [ROPE] * 4, [(0, 0)] * 4, cap=False)
            bind(solid, polar(a, 0.63, 0.86), UP, 0.026, 4, 0.009)
    torus(solid, v3(0, 2.35, 0), 0.05, 0.011, IRON, 16, 6, M=rot_x(math.pi / 2))
    bind(solid, v3(0, 2.27, 0), UP, 0.024, 5, 0.01)
    emit('hoistBasket', 'tri-wood', 0, wood, **HARD); emit('hoistBasket', 'solid', 0, solid, **HARD)
    solid = MB()
    for q in range(2):
        tube(solid, [v3(math.cos(k / 16 * math.tau * 4 + q * math.pi) * 0.006, k / 16, math.sin(k / 16 * math.tau * 4 + q * math.pi) * 0.006) for k in range(17)], [0.0095] * 17, 5, [shade(ROPE, 0.84 + 0.14 * q)] * 17, [(0, 0)] * 17, cap=False)
    emit('hoistRope', 'solid', 0, solid)
    solid = MB()
    rng = random.Random(6)
    stone = [(0.0, -0.78), (0.12, -0.77), (0.2, -0.68), (0.23, -0.54), (0.2, -0.4), (0.12, -0.32), (0.0, -0.3)]
    lathe(solid, stone, 13, hexc('#8d8a80'), cols=[shade(hexc('#8d8a80'), rng.uniform(0.85, 1.1)) for _ in stone])
    for k in range(8):
        a = k * math.pi / 4
        tube(solid, [polar(a, r + 0.008, y) for r, y in stone[1:-1]] + [v3(0, -0.1, 0)], [0.007] * 6, 4, [ROPE] * 6, [(0, 0)] * 6, cap=False)
    for y, r in ((-0.68, 0.208), (-0.54, 0.238), (-0.4, 0.208)):
        torus(solid, v3(0, y, 0), r, 0.007, ROPE, 20, 4)
    bind(solid, v3(0, -0.12, 0), UP, 0.02, 5, 0.01)
    cylinder(solid, v3(0, -0.12, 0), v3(0, 0, 0), 0.013, 0.013, 6, ROPE)
    emit('hoistWeight', 'solid', 0, solid, **HARD)


# ------------------------------------------------------------------ orchids
def petal(mb, c, d, up, L, w, col, tip, cup=0.25):
    s = np.cross(d, up)
    prev = None
    for i in range(4):
        t = i / 3
        ww = w * (0.25, 0.95, 0.85, 0.12)[i]
        p = c + d * L * t + up * L * cup * t * t
        row = [mb.add(p + s * u * ww + up * abs(u) * w * 0.12, up, mix(col, tip, min(1, t * 1.1)), fix=True) for u in (-1, 0, 1)]
        if prev:
            for k in (0, 1):
                mb.quad(prev[k], prev[k + 1], row[k + 1], row[k])
        prev = row


def flower(mb, c, face, size, kind, roll=0.0):
    face = norm(face)
    u = norm(np.cross(face, v3(0.02, 1, 0.01)))
    w = np.cross(u, face)
    at_ = lambda a: u * math.cos(a + roll) + w * math.sin(a + roll)
    if kind == 0:                                               # moth orchid: two broad petals, three sepals, white with a rose heart
        for a in (0.12, math.pi - 0.12):
            petal(mb, c, at_(a), face, size * 0.62, size * 0.34, hexc('#f3b9cf'), hexc('#fff8f6'), 0.12)
        for a in (math.pi / 2, -math.pi / 2 - 0.75, -math.pi / 2 + 0.75):
            petal(mb, c - face * 0.003, at_(a), face, size * 0.56, size * 0.2, hexc('#f3d3dc'), hexc('#fff8f6'), 0.1)
        lip, throat = hexc('#d8447c'), hexc('#f0b040')
    elif kind == 1:                                             # vanda: five round petals, violet, darker veins
        for k in range(5):
            petal(mb, c, at_(math.pi / 2 + k * math.tau / 5), face, size * 0.54, size * 0.25, hexc('#c9a6ea'), hexc('#7a4fc4'), 0.16)
        lip, throat = hexc('#4a2a96'), hexc('#fff0c0')
    else:                                                       # dendrobium: narrow and golden
        for k in range(5):
            petal(mb, c, at_(math.pi / 2 + k * math.tau / 5), face, size * 0.55, size * 0.17, hexc('#ffd45c'), hexc('#ffbe2e'), 0.22)
        lip, throat = hexc('#e2761e'), hexc('#8a2f14')
    petal(mb, c + face * 0.004, norm(at_(-math.pi / 2) + face * 0.5), face, size * 0.34, size * 0.15, throat, lip, 0.3)
    sphere(mb, c + face * size * 0.08, size * 0.055, throat, 5)


def orchids(emit):
    """`orchidA..C`: a young plant on a pad of moss, its back at the origin, +Z out of the bark, +Y up. `orchidABloom`..: its flowers."""
    for kind, name in enumerate('ABC'):
        rng = random.Random(30 + kind)
        mb = MB()
        moss, husk = hexc('#7f9a4a'), hexc('#7a5a38')
        lathe(mb, [(0.0, 0.05), (0.045, 0.045), (0.078, 0.025), (0.09, -0.02), (0.08, -0.05)], 12, moss, at=(0, 0, 0), M=np.diag([1, 1.25, 1]) @ rot_x(math.pi / 2),
              cols=[shade(moss, 1.1), moss, shade(moss, 0.85), husk, husk])
        for k in range(26):                                     # tufts
            a, q = rng.uniform(0, math.tau), math.sqrt(rng.random()) * 0.075
            leaf_blade(mb, v3(math.cos(a) * q, math.sin(a) * q * 1.25, 0.047 - q * 0.35), rng.uniform(0.6, 2.5), rng.uniform(0.018, 0.034), 0.004, rng.uniform(-0.2, 0.9), shade(moss, rng.uniform(0.8, 1.3)))
        for k in range(7):                                      # roots, silver green, over the bark
            a = -math.pi / 2 + (k - 3) * 0.5
            L = rng.uniform(0.1, 0.17)
            d, e = v3(math.cos(a), math.sin(a), 0), v3(-math.sin(a), math.cos(a), 0)
            pts = [v3(0, -0.02, 0.05)] + [d * (0.05 + L * t) + e * 0.018 * math.sin(t * 6 + k) + v3(0, 0, 0.042 - 0.036 * min(1, t * 1.6)) for t in (0.1, 0.4, 0.7, 1.0)]
            tube(mb, pts, [0.0062, 0.006, 0.0055, 0.005, 0.003], 5, [hexc('#b9c4a4')] * 4 + [hexc('#8fae6a')], [(0, 0)] * 5)
        base = v3(0, 0.0, 0.05)
        if kind < 2:                                            # a fan of strap leaves
            for k in range(6 if kind == 0 else 9):
                s = 1 if k % 2 else -1
                a = math.pi / 2 - s * (1.15 - 0.13 * (k // 2) * (1 if kind == 0 else 0.6))
                leaf_blade(mb, base + v3(0, 0.012 * (k // 2), 0.004 * k), a, (0.17 if kind == 0 else 0.2) * rng.uniform(0.88, 1.08), 0.034 if kind == 0 else 0.014, 0.75, LEAF if k % 3 else LEAF2, 0.75)
        else:                                                   # canes with small leaves
            for k in range(5):
                a = math.pi / 2 + (k - 2) * 0.36
                tip = base + v3(math.cos(a) * 0.1, 0.12, math.sin(a) * 0.15)
                tube(mb, [base + v3((k - 2) * 0.012, 0, 0), (base + tip) / 2 + v3(0, 0.035, 0), tip], [0.006, 0.011, 0.005], 6, [hexc('#8fa04e'), hexc('#a8b45c'), hexc('#8fa04e')], [(0, 0)] * 3)
                for j in range(4):
                    leaf_blade(mb, base + (tip - base) * (0.45 + 0.17 * j) + v3(0, 0.02, 0), a + (1.2 if j % 2 else -1.2), 0.07, 0.013, 0.6, LEAF if j % 2 else LEAF2, 0.5)
        emit(f'orchid{name}', 'solid', 0, mb, **HARD)
        mb = MB()
        stems = {0: [(0.55, 0.34, 9), (-0.4, 0.3, 7)], 1: [(0.35, 0.27, 9)], 2: [(0.6, 0.26, 10), (-0.55, 0.28, 11), (0.05, 0.3, 11)]}[kind]
        for lean, L, n in stems:
            if kind == 2:                                       # hangs down in a cascade
                pts = [base + v3(lean * 0.12 * t, 0.16 * math.sin(t * 2.2) - 0.24 * t * t, 0.05 + 0.24 * t - 0.05 * t * t) for t in np.linspace(0, 1, 7)]
            elif kind == 0:                                     # arches out, the tip bowing
                pts = [base + v3(lean * 0.26 * t, L * (1.35 * t - 0.75 * t * t * t), 0.02 + 0.3 * t * t) for t in np.linspace(0, 1, 8)]
            else:
                pts = [base + v3(lean * 0.1 * t, L * t, 0.03 + 0.17 * t) for t in np.linspace(0, 1, 7)]
            tube(mb, pts, [0.004 - 0.002 * i / len(pts) for i in range(len(pts))], 5, [hexc('#7d8a4a')] * len(pts), [(0, 0)] * len(pts))
            for k in range(n):
                t = (0.36 + 0.62 * k / (n - 1)) * (len(pts) - 1)
                i = min(len(pts) - 2, int(t))
                p = pts[i] + (pts[i + 1] - pts[i]) * (t - i)
                s = 1 if k % 2 else -1
                d = norm(v3(s * 0.55 + rng.uniform(-0.15, 0.15), 0.12 + rng.uniform(-0.2, 0.2), 1.0))
                size = {0: 0.1, 1: 0.082, 2: 0.062}[kind] * (1.0 if k < n - 2 else 0.72)
                c = p + d * size * 0.35 + v3(s * size * 0.3, 0, 0)
                cylinder(mb, p, c, 0.0018, 0.0015, 3, hexc('#8a9a58'), cap=False)
                flower(mb, c, d, size, kind, rng.uniform(-0.15, 0.15))
        emit(f'orchid{name}Bloom', 'solid', 0, mb, **HARD)


def leaf_boat(emit):
    """`leafBoat`: a leaf curled up like a hull, bow towards +Z, its keel 2.4 cm under the origin, with a twig for a mast and a small leaf for a sail."""
    mb = MB()
    green, rib = hexc('#7f9c3c'), hexc('#c3c878')
    nu, nv, L = 14, 8, 0.23
    rows = []
    for i in range(nu + 1):
        t = i / nu                                              # 0 stern, 1 the pointed tip
        w = 0.062 * math.sin(math.pi * min(1, 0.1 + 0.9 * t ** 0.85)) ** 0.75 * (1 if i < nu else 0.03)
        keel = -0.024 + 0.075 * max(0, t - 0.62) ** 1.6 * 2.2 + 0.05 * max(0, 0.2 - t) ** 1.2
        row = []
        for j in range(nv + 1):
            u = j / nv * 2 - 1
            vein = 0.0012 * math.cos((t * 9 - abs(u) * 1.6) * math.tau)
            p = v3(u * w * (1 - 0.16 * u * u), keel + 0.05 * abs(u) ** 1.8 * (w / 0.062) + vein + 0.004 * math.sin(t * 13 + u * 2) * u * u, (t - 0.48) * L)
            col = mix(green, rib, max(0, 1 - abs(u) * 7)) if abs(u) < 0.14 else shade(green, 0.86 + 0.2 * (0.5 + 0.5 * math.cos((t * 9 - abs(u) * 1.6) * math.tau)) + (0.12 if abs(u) > 0.95 else 0))
            row.append(mb.add(p, norm(v3(-u * 0.9, 1, 0)), col, fix=True))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for j in range(nv):
            mb.quad(a[j], a[j + 1], b[j + 1], b[j])
    tube(mb, [v3(0, 0.0, -0.106), v3(0.002, 0.014, -0.128), v3(0.004, 0.034, -0.143)], [0.0032, 0.0026, 0.002], 6, [rib, rib, shade(rib, 0.7)], [(0, 0)] * 3)      # the stalk
    wood = hexc('#7a5836')
    tube(mb, [v3(0, -0.022, 0.012), v3(0.003, 0.05, 0.014), v3(-0.002, 0.11, 0.01), v3(0.002, 0.172, 0.013)], [0.0036, 0.0032, 0.0028, 0.0016], 6, [wood, shade(wood, 1.15), wood, shade(wood, 0.8)], [(0, 0)] * 4)
    tube(mb, [v3(-0.001, 0.09, 0.011), v3(0.013, 0.106, 0.016), v3(0.02, 0.126, 0.02)], [0.002, 0.0016, 0.001], 5, [wood] * 3, [(0, 0)] * 3)      # a side twig left on
    sail, prev = hexc('#c9893a'), None                          # an old leaf, run through twice by the mast, bellied by the wind
    for i in range(9):
        t = i / 8
        w = 0.05 * math.sin(math.pi * min(1, 0.06 + 0.94 * t ** 0.7)) ** 0.8 * (1 if i < 8 else 0.04)
        row = []
        for j in range(7):
            u = j / 6 * 2 - 1
            col = mix(sail, hexc('#e8c06a'), max(0, 1 - abs(u) * 6)) if abs(u) < 0.1 else shade(mix(sail, hexc('#a4502c'), 0.5 * t), 0.85 + 0.22 * (0.5 + 0.5 * math.cos((t * 6 - abs(u) * 1.5) * math.tau)))
            row.append(mb.add(v3(u * w, 0.044 + 0.112 * t, 0.018 + 0.022 * math.sin(math.pi * t) - 0.02 * u * u), norm(v3(u * 0.5, 0.1, 1)), col, fix=True))
        if prev:
            for j in range(6):
                mb.quad(prev[j], prev[j + 1], row[j + 1], row[j])
        prev = row
    emit('leafBoat', 'solid', 0, mb, **HARD)


def build_canopy(emit):
    first(emit); second(emit); third(emit); lift(emit); orchids(emit); leaf_boat(emit)
