"""The mangroves of 红树湾 (src/world/mangrove): mangroveA (tall), mangroveB (broad) and mangroveC (young), each standing on arching
stilt roots, planted through src/world/Vegetation.ts; and the four sizes of a seedling the player has planted.

A trunk does not reach the ground: it ends a stride above it in a cage of roots that spring from it in arches, fork on the way
and go down into the mud. Thin ones hang from the limbs and have not got there yet.
"""
import math
import random

import numpy as np
from forest_banyan import smooth
from kit import MB, UP, hexc, mix, norm, shade, tube, v3
from wood_kit import crown

ROOT, ROOT_D, LIMB, SLIME = hexc('#9c8068'), hexc('#5c4a3b'), hexc('#a5937e'), hexc('#59603a')
LO, HI, DARK = hexc('#b4d28c'), hexc('#fbffcf'), hexc('#6f915c')
Z0 = (0.0, 0.0)


def root(bark, rng, p, foot, r, lod, fork=True):
    """One stilt root: out of the trunk almost level, over in an arch, steeply down and on into the mud."""
    d = foot - p
    flat = v3(d[0], 0, d[2])
    top = p + flat * 0.42 + UP * (0.1 + 0.06 * rng.random()) * abs(d[1])
    P, R = [p, top, p + flat * 0.8 + UP * d[1] * 0.42, foot, foot + flat * 0.05 - UP * 1.0], [r, r * 0.86, r * 0.76, r * 0.68, r * 0.5]
    if lod == 0:
        P, R = smooth(P, R, 2)
    elif lod == 2:
        P, R = [P[0], P[2], P[4]], [R[0], R[2], R[4]]
    sides = (5, 4, 3)[lod]
    col = [mix(SLIME, mix(ROOT_D, ROOT, min(1, 0.35 + q[1] * 0.6)), min(1, max(0.0, (q[1] - 0.12) / 0.4))) for q in P]
    tube(bark, P, R, sides, [shade(c, 1.1) for c in col], [Z0] * len(P), cap=False)
    if lod == 0 and fork and rng.random() < 0.6:                   # a second leg from the arch
        i = 3
        side = norm(np.cross(flat, UP)) * rng.choice((-1, 1))
        f = v3(P[i][0], foot[1], P[i][2]) + norm(flat) * rng.uniform(0.12, 0.4) + side * rng.uniform(0.25, 0.6)
        root(bark, rng, P[i], f, r * 0.62, 0, False)


def tree(emit, name, seed, stand, fork, trunk_r, reach, roots, lobes, size, clumps, per, floor, drops=4):
    """stand: how high the trunk begins; fork: where it divides; lobes: (x, y, z, rx, ry, rz)."""
    for lod in (0, 1, 2):
        rng = random.Random(seed)
        bark, leaf = MB(), MB()
        top = v3(rng.uniform(-0.25, 0.25), fork, rng.uniform(-0.25, 0.25))
        P, R = smooth([v3(0, stand - 0.45, 0), v3(0, stand + 0.2, 0), (top + v3(0, stand, 0)) / 2 + v3(rng.uniform(-0.15, 0.15), 0, rng.uniform(-0.15, 0.15)), top], [trunk_r * 0.45, trunk_r, trunk_r * 0.92, trunk_r * 0.8], (4, 2, 1)[lod])
        tube(bark, P, R, (10, 6, 4)[lod], [mix(ROOT, LIMB, min(1, i / 4)) for i in range(len(P))], [(0.06 * i / len(P), 0) for i in range(len(P))])
        n = (roots, round(roots * 0.62), 5)[lod]
        for k in range(n):
            a = k * 2.39996 + rng.uniform(-0.25, 0.25)
            t = (k + 0.5) / n
            y = stand - 0.3 + (0.95 * t ** 1.4) * min(1.0, stand)
            q = v3(math.cos(a), 0, math.sin(a))
            root(bark, rng, q * trunk_r * 0.55 + UP * y, q * reach * (0.36 + 0.64 * t) * rng.uniform(0.85, 1.12) + UP * 0.02, trunk_r * rng.uniform(0.3, 0.42) * (1.25 if lod == 2 else 1), lod)
        arms = [(top, trunk_r * 0.62)] * 1
        crown(leaf, bark, [(*l, 0) for l in (lobes if lod < 2 else lobes)], arms, seed, size * (1.0, 1.0, 1.35)[lod], clumps if lod < 2 else 4, per if lod < 2 else 8, floor, min(lod, 1), (2, 2, 0, 2), LO, HI, DARK, twigs=lod < 2)
        if lod == 0:                                              # still on their way down
            for k in range(drops):
                l = lobes[k % len(lobes)]
                p = v3(l[0] * 0.55 + rng.uniform(-0.2, 0.2), l[1] - l[4] * 0.6, l[2] * 0.55 + rng.uniform(-0.2, 0.2))
                e = max(floor * 0.62, 0.9) * rng.uniform(0.9, 1.3)
                tube(bark, [p, (p + v3(p[0], e, p[2])) / 2 + v3(0.04, 0, -0.03), v3(p[0] + 0.03, e, p[2])], [0.018, 0.015, 0.007], 4, [ROOT] * 3, [(0.12, 0), (0.18, 0), (0.24, 0)])
        emit(name, 'bark', lod, bark)
        emit(name, 'leaf', lod, leaf)


def ring(n, r, y, size, turn, wob, seed):
    rng = random.Random(seed)
    return [(math.cos(turn + k * math.tau / n) * r * rng.uniform(0.88, 1.12), y + rng.uniform(-wob, wob), math.sin(turn + k * math.tau / n) * r * rng.uniform(0.88, 1.12), size[0], size[1], size[0]) for k in range(n)]


# ------------------------------------------------------------------ seedlings
def blade(mb, at, d, size, col, droop=0.35):
    """A thick shiny leaf, folded along its rib."""
    d = norm(np.array(d, float))
    s = norm(np.cross(d, UP))
    up = norm(np.cross(s, d))
    rib = [at, at + d * size * 0.45 + up * size * 0.05, at + d * size - UP * size * droop * 0.4]
    for sg in (1, -1):
        for e in (1, -1):
            n = norm(up * sg - s * e * 0.25 * sg)
            c = shade(col, 1.0 if sg > 0 else 0.7)
            m = [mb.add(p, n, shade(c, f)) for p, f in zip(rib, (0.75, 1.0, 1.1))]
            o = [mb.add(at + d * size * a + s * e * size * b + up * size * 0.1, n, shade(c, f)) for a, b, f in ((0.28, 0.17, 0.95), (0.7, 0.17, 1.08))]
            for t in ((m[0], m[1], o[0]), (o[0], m[1], o[1]), (m[1], m[2], o[1])):
                mb.tri(*(t if sg * e < 0 else t[::-1]))


def stick(mb, foot, tip, r, green=0.7, sides=7):
    """The long seed: a green dart, thick below, brown at the foot."""
    a, b = np.array(foot, float), np.array(tip, float)
    pts = [a, a + (b - a) * 0.08, a + (b - a) * 0.35, a + (b - a) * 0.8, b]
    g = mix(hexc('#7d6a3c'), hexc('#7f9a3a'), green)
    tube(mb, pts, [r * 0.3, r * 0.85, r, r * 0.62, r * 0.42], sides, [shade(hexc('#6b4a30'), 1.0), shade(g, 0.9), g, shade(g, 1.08), hexc('#8c4a34')], [Z0] * 5)


def seedlings(emit):
    green = [hexc('#5f8f35'), hexc('#79a83f'), hexc('#8dba4a')]
    for size in range(4):
        rng = random.Random(40 + size)
        mb = MB()
        if size == 0:
            stick(mb, v3(0, -0.16, 0), v3(0.02, 0.3, 0.012), 0.0135)
        else:
            H = (0.44, 0.78, 1.45)[size - 1]
            stalk = [v3(0, -0.15, 0), v3(0.01, H * 0.4, 0.01), v3(-0.012, H * 0.75, 0.0), v3(0.0, H, 0.01)]
            r = (0.012, 0.016, 0.03)[size - 1]
            tube(mb, stalk, [r * 1.2, r, r * 0.8, r * 0.45], 7, [hexc('#6b5136'), hexc('#7a6a3e'), hexc('#7f8a42'), green[1]], [Z0] * 4)
            if size == 1:
                for k in range(4):
                    a = k * math.pi / 2 + 0.3
                    blade(mb, v3(0, H - 0.05 * (k % 2), 0.01), v3(math.cos(a), 0.75, math.sin(a)), 0.16, green[k % 3])
            else:
                twigs = [(H, v3(0, 1, 0), 6)] + [(H * (0.45 + 0.17 * k), norm(v3(math.cos(k * 2.4), 0.8, math.sin(k * 2.4))), 5) for k in range(2 if size == 2 else 6)]
                for q, (y, d, n) in enumerate(twigs):
                    L = 0.0 if q == 0 else (0.16 if size == 2 else 0.4) * rng.uniform(0.8, 1.2)
                    p = v3(0, min(y, H), 0.01)
                    e = p + d * L
                    if L:
                        tube(mb, [p, (p + e) / 2 + UP * 0.02, e], [r * 0.5, r * 0.4, r * 0.25], 5, [hexc('#7a6a3e')] * 3, [Z0] * 3)
                    for ring_ in range(1 if size == 2 else 3):
                        for k in range(n):
                            a = k * math.tau / n + ring_ * 0.6 + q
                            blade(mb, e - d * 0.09 * ring_ * (1 if L or ring_ == 0 else 1.6), v3(math.cos(a), 0.9 - 0.35 * ring_, math.sin(a)) + d * 0.3, (0.17 if size == 2 else 0.2) * rng.uniform(0.85, 1.15), green[(k + q) % 3])
            for k in range((0, 4, 8)[size - 1]):                  # its first own stilts
                a = k * 2.4 + 0.5
                q = v3(math.cos(a), 0, math.sin(a))
                y, far = (0.13, 0.13) if size == 2 else (0.24 + 0.035 * k, 0.2 + 0.03 * k)
                tube(mb, [v3(0, y, 0), q * far * 0.55 + UP * y * 0.95, q * far * 0.92 + UP * y * 0.35, q * far - UP * 0.12], [r * 0.42] * 4, 5, [ROOT, ROOT, ROOT_D, ROOT_D], [Z0] * 4, cap=False)
        emit(f'mangroveSprout{size}', 'solid', 0, mb)
    mb = MB()                                                      # carried in the hand: its middle at the origin
    stick(mb, v3(0, -0.23, 0), v3(0.02, 0.23, 0.012), 0.0135)
    emit('mangroveSeed', 'solid', 0, mb)


def build_mangroves(emit):
    tree(emit, 'mangroveA', 71, 1.75, 4.1, 0.17, 2.15, 17, [(0, 6.5, 0, 1.7, 1.05, 1.7)] + ring(6, 2.25, 5.35, (1.45, 0.95), 0.4, 0.3, 5), 1.35, 9, 9, 2.9, 7)
    tree(emit, 'mangroveB', 72, 1.15, 2.4, 0.13, 1.75, 14, [(0, 4.1, 0, 1.45, 0.85, 1.45)] + ring(5, 1.85, 3.3, (1.25, 0.75), 0.1, 0.22, 7), 1.15, 8, 9, 2.05, 5)
    tree(emit, 'mangroveC', 73, 0.55, 1.15, 0.055, 0.8, 9, [(0, 1.95, 0, 0.6, 0.5, 0.6)] + ring(3, 0.62, 1.5, (0.55, 0.42), 0.6, 0.12, 9), 0.72, 7, 8, 0.75, 0)
    seedlings(emit)
