"""Shapes shared by the timber buildings of the forest (wood_*.py): living trees with fluted trunks and roots, peeled
poles, railings of branches, decks laid board by board round a trunk, shingled roofs."""
import math
import random

import numpy as np
from forest_banyan import smooth
from forest_trees import clump, leafage
from kit import MB, UP, box, cylinder, fnoise, hexc, mix, norm, rot_y, shade, tube, v3
from scenery_props import bind
from scenery_tower import beam
from skit import DARK, IRON, ROPE, WARM, sphere

BARK, BARK_D, MOSS = hexc('#a08a70'), hexc('#67503e'), hexc('#6f8a45')
PEELED = (1.0, 0.9, 0.76)
OLD = (0.74, 0.7, 0.64)
Z0 = (0.0, 0.0)


# ------------------------------------------------------------------ living wood
def stem(bark, pts, radii, sides=14, seed=0, flute=0.1, folds=5, k=4, tone=1.0, moss=0.5, cap=True):
    """A trunk or limb through `pts`: not round, its folds winding a little as they climb; moss low down and on top."""
    P, R = smooth([np.array(p, float) for p in pts], list(radii), k)
    n = len(P)
    ref, rings = v3(1, 0, 0.13), []
    run = 0.0
    for i in range(n):
        d = norm(P[min(i + 1, n - 1)] - P[max(i - 1, 0)])
        a = norm(ref - d * float(np.dot(ref, d)))
        ref = a
        b = np.cross(d, a)
        if i:
            run += float(np.linalg.norm(P[i] - P[i - 1]))
        ring = []
        for j in range(sides):
            t = math.tau * j / sides
            o = a * math.cos(t) + b * math.sin(t)
            w = math.sin(folds * t + run * 0.35 + seed) * flute + 0.5 * flute * math.sin((folds - 2) * t - run * 0.5 + seed * 2)
            w += 0.55 * flute * fnoise(o * 1.3 + v3(seed, run * 0.7, 0), 1.0, 2)
            p = P[i] + o * R[i] * (1 + w)
            up = max(0.0, float(o[1]))
            low = max(0.0, 1 - max(0.0, float(p[1])) / 3.2)
            g = moss * min(1.0, max(0.0, 0.25 + fnoise(p, 0.8, 3) * 1.3) * (0.25 + 0.9 * low + 0.8 * up * (abs(float(d[1])) < 0.8)))
            c = shade(mix(BARK_D, BARK, 0.7 + 0.3 * min(1, max(0, p[1] / 6))), tone * (1.12 + 1.5 * w))
            ring.append(bark.add(p, norm(o + d * -0.0), mix(c, MOSS, g), (j / sides, run / 3), Z0))
        rings.append(ring)
    for u, v in zip(rings, rings[1:]):
        for j in range(sides):
            q = (j + 1) % sides
            bark.quad(u[j], u[q], v[q], v[j])
    if cap:
        tip = bark.add(P[-1] + norm(P[-1] - P[-2]) * R[-1] * 0.5, norm(P[-1] - P[-2]), shade(BARK, tone))
        for j in range(sides):
            bark.tri(rings[-1][j], rings[-1][(j + 1) % sides], tip)
    return P, R


def buttress(bark, at, r, angles, seed=1, reach=2.7, high=2.6):
    """Plank roots: thin walls of wood that run out from the trunk and dive into the ground. Closed all round."""
    rng = random.Random(seed)
    at = np.array(at, float)
    for a0 in angles:
        L, h = reach * rng.uniform(0.8, 1.15), high * rng.uniform(0.75, 1.15)
        turn, n = rng.uniform(-0.35, 0.35), 9
        rows = []
        for i in range(n + 1):
            t = i / n
            a = a0 + turn * t * t
            d = v3(math.cos(a), 0, math.sin(a))
            c = at + d * (r * 0.45 + L * t)
            y = h * (1 - t) ** 2.3 + 0.16 * (1 - t) - 0.5 * t ** 6 + 0.05 * math.sin(t * 9 + a0 * 3)
            w = r * (0.3 - 0.19 * t) * (1 + 0.2 * math.sin(t * 8 + a0))
            s = v3(-d[2], 0, d[0])
            g = lambda p, f: mix(shade(mix(BARK_D, BARK, 0.75), f * 1.25), MOSS, min(0.7, max(0.0, 0.3 + fnoise(p, 0.9, 3) * 1.1)))
            row = []
            for off, yy, nn in ((1.35, -1.6, s), (1.2, -0.12, s), (0.95, y * 0.45, s), (0.6, y * 0.86, norm(s + UP * 0.8)), (0.0, y + w * 0.35, UP), (-0.6, y * 0.86, norm(-s + UP * 0.8)), (-0.95, y * 0.45, -s), (-1.2, -0.12, -s), (-1.35, -1.6, -s)):
                p = c + s * w * off + UP * yy
                row.append(bark.add(p, nn, g(p, 0.8 + 0.12 * (off == 0)), (off, t * 2)))
            rows.append(row)
        for u, v in zip(rows, rows[1:]):
            for j in range(8):
                bark.quad(u[j], v[j], v[j + 1], u[j + 1])
        e = rows[-1]
        m = bark.add(at + v3(math.cos(a0 + turn), 0, math.sin(a0 + turn)) * (r * 0.45 + L * 1.05) - UP * 0.9, UP, BARK_D)
        for j in range(8):
            bark.tri(e[j], m, e[j + 1])


def crown(leaf, bark, lobes, arms, seed, size=2.5, clumps=9, per=10, floor=10.6, lod=0, cells=(2, 2, 2, 0),
          lo=hexc('#cbe6bc'), hi=hexc('#ffffe2'), dark=hexc('#86a478'), twigs=True):
    """Leaves in `lobes` (x, y, z, rx, ry, rz, arm), each fed by a branch from the end of limb `arm` ((point, radius))."""
    sprays = []
    C = np.array([l[:3] for l in lobes], float)
    cc = C.mean(0) - UP * 0.8
    reach = max(float(np.linalg.norm((c - cc)[[0, 2]])) + l[3] for c, l in zip(C, lobes))
    for li, (x, y, z, rx, ry, rz, ai) in enumerate(lobes):
        r = random.Random(seed * 100 + li)
        c, phase = v3(x, y, z), r.random()
        a, ra = arms[ai]
        hub = c - UP * ry * 0.45
        if twigs:
            d = hub - a
            L = float(np.linalg.norm(d))
            path = [a, a + d * 0.35 - UP * 0.05 * L + v3(r.uniform(-.1, .1), 0, r.uniform(-.1, .1)) * L, a + d * 0.7 - UP * 0.04 * L, hub]
            P, R = stem(bark, path, [ra, ra * 0.72, ra * 0.5, ra * 0.3], 7 if lod == 0 else 4, li, 0.06, 3, 3 if lod == 0 else 1, 0.62, 0.3)
        k_n = clumps if lod == 0 else max(4, round(clumps * 0.62))
        for k in range(k_n):
            yy = 1 - (k + 0.5) / k_n * 1.42
            q, an = math.sqrt(max(0, 1 - yy * yy)), k * 2.39996 + li * 1.3 + r.uniform(-0.3, 0.3)
            d = v3(q * math.cos(an), yy, q * math.sin(an))
            at = c + d * np.array((rx, ry, rz)) * r.uniform(0.6, 0.9) * (1.0 if lod == 0 else 0.82)
            if twigs and lod == 0:
                b = P[-1 - (k % 4)]
                tube(bark, [b, (b + at) / 2 + UP * 0.15, at], [ra * 0.22, ra * 0.15, ra * 0.06], 4, [shade(BARK, 0.5)] * 3, [(0.1, 0), (0.2, 0), (0.4, 0)])
            sprays += clump(r, at, norm(d + v3(x - cc[0], 0, z - cc[2]) * 0.1), size * (1.0 if lod == 0 else 1.5), per if lod == 0 else max(4, round(per * 0.42)), list(cells), phase + 0.1 * k, 0.5)
    for s in sprays:
        low = float(s.root[1] + s.stem[1] * s.size - s.size * 0.62 * abs(np.cross(s.stem, s.face)[1]) - s.size * 0.13 - floor)
        if low < 0:
            s.root = s.root - UP * low
    leafage(leaf, sprays, lo, hi, dark, 3 if lod == 0 else 2, cc, np.array([reach, max(l[1] + l[4] for l in lobes) - cc[1] + 0.5, reach]))


def vine(leaf, rng, pts, r=0.012, n=20, size=0.07, bloom=None, droop=0.6, broad=False):
    """A thin runner through `pts` with leaves on both sides and now and then a flower. broad: heart-shaped leaves of a gourd."""
    P, _ = smooth([np.array(p, float) for p in pts], [r] * len(pts), 3)
    tube(leaf, P, [r * (1 - 0.6 * i / len(P)) for i in range(len(P))], 4, [hexc('#5a5a34')] * len(P), [Z0] * len(P))
    for k in range(n):
        t = (k + rng.random()) / n * (len(P) - 1.01)
        i = int(t)
        c = P[i] + (P[i + 1] - P[i]) * (t - i)
        d = norm(v3(rng.gauss(0, 1), rng.gauss(-droop * 0.3, 0.4), rng.gauss(0, 1)))
        side = norm(np.cross(d, UP + v3(0.01, 0, 0.02)))
        up = np.cross(side, d)
        if bloom and k % 5 == 0:
            f, col = c + d * 0.05, rng.choice(bloom)
            for q in range(5):
                b = q / 5 * math.tau
                o = side * math.cos(b) + up * math.sin(b)
                w = np.cross(d, o)
                ids = [leaf.add(f, d, shade(col, 0.7)), leaf.add(f + o * 0.03 + w * 0.02 + d * 0.012, d, col), leaf.add(f + o * 0.058 + d * 0.02, d, shade(col, 1.1)), leaf.add(f + o * 0.03 - w * 0.02 + d * 0.012, d, col)]
                leaf.quad(*ids[::-1])
                leaf.quad(*[leaf.add(leaf.v[i_], -d, shade(col, 0.8)) for i_ in ids])
            continue
        g, s = shade(mix(hexc('#4f8a34'), hexc('#8ab84e'), rng.random()), rng.uniform(0.8, 1.1)), size * rng.uniform(0.75, 1.3)
        if broad:                                    # a folded heart on its stalk, the tip hanging
            o = c + d * s * 0.3
            tube(leaf, [c, o], [0.0045, 0.0035], 3, [hexc('#7a9a4a')] * 2, [Z0] * 2, cap=False)
            rib = [o, o + d * s * 0.42 + up * s * 0.05, o + d * s * 0.8 - UP * s * droop * 0.12, o + d * s * 1.12 - UP * s * droop * 0.34]
            rim = [(-0.2, 0.26, 0.05), (0.12, 0.52, 0.1), (0.5, 0.47, 0.06), (0.82, 0.24, -0.04 * droop)]
            for sg in (1, -1):
                nn = norm(up * sg + UP * 0.25 * sg)
                mid = [leaf.add(q, nn, shade(g, 0.84 + 0.05 * i)) for i, q in enumerate(rib)]
                for e in (1, -1):
                    out = [leaf.add(o + d * s * a + side * s * b * e + up * s * h - UP * s * droop * 0.1 * a, norm(nn + side * e * 0.25 * sg), shade(g, 1.0 + 0.1 * (i % 2))) for i, (a, b, h) in enumerate(rim)]
                    for t in ((mid[0], out[0], out[1]), (mid[0], out[1], mid[1]), (mid[1], out[1], out[2]), (mid[1], out[2], mid[2]), (mid[2], out[2], out[3]), (mid[2], out[3], mid[3])):
                        leaf.tri(*(t if sg * e > 0 else t[::-1]))
            continue
        for sg in (1, -1):
            nn = norm(up * sg + UP * 0.3 * sg)
            ids = [leaf.add(c, nn, shade(g, 0.75)), leaf.add(c + d * s * 0.5 + side * s * 0.36 + up * s * 0.08, nn, g), leaf.add(c + d * s * 1.15 - UP * s * droop * 0.4, nn, shade(g, 1.12)), leaf.add(c + d * s * 0.5 - side * s * 0.36 + up * s * 0.08, nn, g)]
            leaf.quad(*(ids if sg > 0 else ids[::-1]))


def fern(leaf, rng, at, size=0.5, fronds=9):
    """A nest of arching fronds, for the forks of a tree and the foot of a trunk."""
    for k in range(fronds):
        a = k * math.tau / fronds + rng.uniform(-0.2, 0.2)
        d, s = v3(math.cos(a), 0, math.sin(a)), v3(-math.sin(a), 0, math.cos(a))
        L, prev = size * rng.uniform(0.8, 1.2), None
        for i in range(6):
            t = i / 5
            c = np.array(at) + d * L * (t * 0.95) + UP * L * (0.75 * math.sin(t * 2.3) - 0.25 * t)
            w = L * 0.13 * math.sin(math.pi * min(1, 0.12 + t * 0.9)) * (0.6 + 0.4 * (i % 2))
            g = shade(mix(hexc('#3f7a30'), hexc('#86b04a'), t), rng.uniform(0.9, 1.1))
            cur = [(leaf.add(c - s * w, UP * sg, g, w=(0.3 * t, a)), leaf.add(c + s * w, UP * sg, g, w=(0.3 * t, a))) for sg in (1, -1)]
            if prev:
                leaf.quad(prev[0][0], cur[0][0], cur[0][1], prev[0][1]); leaf.quad(prev[1][0], prev[1][1], cur[1][1], cur[1][0])
            prev = cur


# ------------------------------------------------------------------ dressed wood
def pole(mb, a, b, r, col=PEELED, r1=None, sides=8, bow=0.0, seed=0.0, segs=4, cap=True):
    """A peeled pole: a little crooked, its knots showing."""
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    L = float(np.linalg.norm(d))
    side = norm(np.cross(d, v3(0.31, 0.23, 1.0) if abs(d[2]) < 0.9 * L else v3(1, 0.2, 0)))
    up = norm(np.cross(side, d))
    r1 = r if r1 is None else r1
    pts, rad, cols = [], [], []
    for i in range(segs + 1):
        t = i / segs
        w = math.sin(t * math.pi) * bow * L
        pts.append(a + d * t + side * w * math.sin(seed * 5 + t * 2) + up * w * math.cos(seed * 3 + t * 2.6))
        rad.append((r + (r1 - r) * t) * (1 + 0.07 * math.sin(seed * 9 + t * 11)))
        cols.append(shade(col, 0.92 + 0.1 * math.sin(seed * 7 + i * 1.9)))
    if cap:                                              # closed at the foot as well
        c = mb.add(pts[0], -d / L, shade(col, 0.8), g=(3, 3))
    rings = tube(mb, pts, rad, sides, cols, [Z0] * (segs + 1), cap=cap)
    if cap:
        for j in range(sides):
            mb.tri(rings[0][(j + 1) % sides], rings[0][j], c)
    return pts


def rail(wood, solid, a, b, seed=1, h=1.0, posts=(True, True), step=0.21, y=0.0, drop=0.34):
    """Railing of peeled poles from a to b (points on the floor, which may climb), filled with crooked branches."""
    rng = random.Random(seed)
    a, b = np.array(a, float), np.array(b, float)
    L = float(np.linalg.norm(b - a))
    n = max(1, round(L / 1.35))
    d = (b - a) / L
    for i in range(n + 1):
        if (i == 0 and not posts[0]) or (i == n and not posts[1]):
            continue
        p = a + (b - a) * i / n
        pole(wood, p - UP * drop, p + UP * (h + 0.09), 0.05, shade(OLD, rng.uniform(0.95, 1.1)), 0.044, 8, 0.008, i + seed, 2)
        sphere(wood, p + UP * (h + 0.09), 0.047, shade(OLD, 1.0), 8, squash=(1, 0.55, 1))
        bind(solid, p + UP * (h - 0.03), UP, 0.047, 4, 0.008)
    pole(wood, a + UP * (h - 0.02) - d * 0.09, b + UP * (h - 0.02) + d * 0.09, 0.04, PEELED, 0.036, 8, 0.012, seed * 1.3, max(3, int(L / 0.45)))
    pole(wood, a + UP * 0.13, b + UP * 0.13, 0.028, shade(PEELED, 0.9), 0.026, 6, 0.01, seed * 2.1, max(2, int(L / 0.7)))
    m = max(1, int(L / step))
    for i in range(m):
        t0 = (i + 0.5) / m
        lean = rng.uniform(-0.16, 0.16) + (0.2 if i % 3 == 0 else -0.12 if i % 3 == 1 else 0)
        p, q = a + (b - a) * t0 + UP * 0.12, a + (b - a) * min(0.985, max(0.015, t0 + lean / L)) + UP * (h - 0.03)
        side = np.cross(d, UP)
        k = [p, p + (q - p) * 0.36 + d * rng.uniform(-0.05, 0.05) + side * rng.uniform(-0.012, 0.012), p + (q - p) * 0.7 + d * rng.uniform(-0.05, 0.05), q]
        r, c = rng.uniform(0.011, 0.018), shade(OLD, rng.uniform(0.8, 1.15))
        tube(wood, k, [r * 1.15, r, r * 0.95, r * 0.8], 5, [c] * 4, [Z0] * 4, cap=False)
        if rng.random() < 0.55:                          # a side twig up to the rail
            e = k[1] + (q - k[1]) * 0.98 + d * rng.choice((-1, 1)) * rng.uniform(0.08, 0.15)
            e = v3(e[0], (a + (b - a) * t0)[1] + h - 0.04, e[2])
            tube(wood, [k[1], (k[1] + e) / 2 + d * 0.012, e], [r * 0.75, r * 0.65, r * 0.55], 4, [shade(c, 0.95)] * 3, [Z0] * 3, cap=False)


def deck(wood, solid, outline, top, seed, hole=None, w=0.15, thick=0.03, tone=(0.86, 1.05), joints=()):
    """Boards along Z over a convex `outline` ((x, z) …), fitted round a trunk `hole` (x, z, r); nails where they cross
    a joist (`joints`: z of the joists)."""
    rng = random.Random(seed)
    xs = [p[0] for p in outline]
    x0, x1 = min(xs), max(xs)
    n = round((x1 - x0) / w)
    w = (x1 - x0) / n

    def span(x):
        zs = []
        for (ax, az), (bx, bz) in zip(outline, outline[1:] + outline[:1]):
            if min(ax, bx) - 1e-6 <= x <= max(ax, bx) + 1e-6 and abs(ax - bx) > 1e-6:
                zs.append(az + (bz - az) * (x - ax) / (bx - ax))
        return min(zs), max(zs)
    for i in range(n):
        x = x0 + (i + 0.5) * w
        a, b = span(x)
        parts = [(a + rng.uniform(-0.02, 0.02), b + rng.uniform(-0.015, 0.03))]
        if hole:
            dx = max(0.0, abs(x - hole[0]) - w * 0.35)
            if dx < hole[2]:
                c = math.sqrt(hole[2] ** 2 - dx * dx)
                parts = [(parts[0][0], hole[1] - c), (hole[1] + c, parts[0][1])]
        for p, q in parts:
            if q - p < 0.05:
                continue
            cuts = [p, q]
            if q - p > 2.6 and joints:                   # long runs are two boards that meet on a joist
                m = [z for z in joints if p + 0.8 < z < q - 0.8]
                if m:
                    cuts = [p, m[(i * 3 + seed) % len(m)], q]
            for s, e in zip(cuts, cuts[1:]):
                t = rng.uniform(*tone)
                box(wood, v3(x, top - thick + rng.uniform(-0.003, 0.003), (s + e) / 2), (w / 2 - 0.0045, thick, (e - s) / 2 - 0.003), (t, 0.96 * t, 0.9 * t), ch=0.006)
                for z in joints:
                    if s + 0.03 < z < e - 0.03 or abs(z - s) < 1e-6 or abs(z - e) < 1e-6:
                        for u in (-1, 1):
                            zz = z + (0.03 if abs(z - s) < 1e-6 else -0.03 if abs(z - e) < 1e-6 else 0)
                            k = [solid.add(v3(x + u * w * 0.27 + math.cos(g) * 0.007, top + 0.0035, zz + math.sin(g) * 0.007), UP, IRON) for g in (0, -1.6, -3.1, -4.7)]
                            solid.quad(*k)


def shingles(wood, rng, surf, u0, u1, rows, tone=(0.66, 0.98), wide=(0.13, 0.28), moss=0.25, lift=0.03):
    """Split shakes on a roof slope. `surf(u, t)`: the point u metres along the ridge, t from 0 (ridge) to 1 (eave)."""
    for r in range(rows):
        t0, t1 = max(0.0, (r - 0.35) / rows), min(1.0, (r + 1) / rows)
        u = u0 + (0.0 if r % 2 else -0.06)
        while u < u1 - 0.03:
            w = min(rng.uniform(*wide), u1 - u)
            if u1 - u - w < 0.07:
                w = u1 - u
            c = u + w / 2
            a, b = surf(c, t0), surf(c, t1)
            along = norm(surf(c + 0.05, t0) - surf(c - 0.05, t0))
            down = norm(b - a)
            up = np.cross(down, along)
            if up[1] < 0:
                up = -up
            L = float(np.linalg.norm(b - a)) / 2
            tilt = norm(down * L * 2 + up * 0.028)       # its butt rests on the one below
            un = norm(np.cross(np.cross(tilt, up), tilt))
            g = rng.uniform(*tone)
            col = (0.96 * g, 0.9 * g, 0.83 * g)
            m = moss * max(0.0, fnoise(a, 0.9, 3) + 0.35) * rng.uniform(0.4, 1.5)
            col = mix(col, (0.48, 0.62, 0.3), min(0.75, m))
            e = rng.uniform(-0.012, 0.03)
            box(wood, (a + b) / 2 + up * (lift + rng.uniform(-0.003, 0.004)) + tilt * e, (w / 2 - 0.004, 0.011, L), col, M=np.column_stack([np.cross(un, tilt), un, tilt]), ch=0)
            u += w


def bolt(solid, p, n, r=0.035):
    """A round washer with a square nut, lying against a timber whose face looks along n."""
    n = norm(np.array(n, float))
    cylinder(solid, np.array(p) - n * 0.01, np.array(p) + n * 0.008, r, r, 8, IRON)
    cylinder(solid, np.array(p), np.array(p) + n * 0.026, r * 0.5, r * 0.45, 6, shade(IRON, 1.3))


def coil_round(solid, c, r, turns, w=0.018, col=ROPE, M=None, seg=18, sides=5):
    from skit import torus
    for k in range(turns):
        torus(solid, np.array(c) + UP * (k - (turns - 1) / 2) * w * 1.75, r + 0.4 * w, w, shade(col, 0.86 + 0.12 * (k % 2)), seg, sides, M=M)
