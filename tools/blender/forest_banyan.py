"""The giant banyan of the western forest, the swing seats that hang from its limbs, and the ribbons people tie to it.
Part of forest.glb. Where the swings hang (SWINGS) is repeated in src/world/West.ts: change both."""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, fnoise, hexc, mix, norm, rot_y, rot_z, shade, tube, v3
from forest_lake import paper
from forest_plants import filling, limb
from scenery_beach import out
from skit import DARK, ROPE, WARM, lathe, rope, sphere, torus

#: angle of the limb (from +X towards +Z), distance from the trunk, height the ropes are tied at
SWINGS = [(0.25, 6.4, 5.6), (2.2, 6.0, 5.6), (4.25, 6.6, 5.6)]
DROP = 5.16                    # from the middle of the limb down to the board
BARK, PALE = hexc('#c9bba8'), hexc('#f2e6d2')


def card(leaf, root, stem, face, size, col, cell, wind, flip, d):
    """One twig card of the ordinary leaf picture (2 x 2 cells), bent a little."""
    side = np.cross(stem, face)
    u0, v0 = (cell % 2) * 0.5 + 0.008, 1.0 - (cell // 2 + 1) * 0.5 + 0.008
    s = 0.5 - 0.016
    prev = None
    for i in range(3):
        t = i / 2
        c = root + stem * size * t + face * size * 0.14 * math.sin(t * math.pi) - d * size * 0.1 * t * t
        ua, ub = (s, 0.0) if flip else (0.0, s)
        k, w = shade(col, 0.84 + 0.22 * t), (wind[0] + 0.25 * t, wind[1])
        cur = (leaf.add(c - side * size * 0.5, face, k, (u0 + ua, v0 + s * t), w), leaf.add(c + side * size * 0.5, face, k, (u0 + ub, v0 + s * t), w))
        if prev:
            leaf.quad(prev[0], prev[1], cur[1], cur[0])
        prev = cur


def smooth(pts, radii, k=4):
    """More points on a curve through the given ones, so that a limb bends and has no corners."""
    out_p, out_r, n = [], [], len(pts)
    for i in range(n - 1):
        p0, p1, p2, p3 = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(n - 1, i + 2)]
        for q in range(k):
            t = q / k
            out_p.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
            out_r.append(radii[i] + (radii[i + 1] - radii[i]) * t)
    return out_p + [pts[-1]], out_r + [radii[-1]]


def crown(leaf, rng, c, r3, size, count, phase):
    r3 = np.array(r3, dtype=float)
    lo, hi = hexc('#8fae7e'), hexc('#f4ffd8')
    for root, stem, face, h, a, b in filling(c, r3, max(3, round(count * 0.3)), phase):
        before, s = len(leaf.n), size * (1.0 + 0.3 * a)
        card(leaf, root - stem * s * 0.5, stem, face, s, shade(mix(lo, hi, 0.3 * b), 0.6 + 0.14 * a), 0 if b < 0.7 else 2, (0.25, phase), a < 0.5, UP)
        n = norm(UP * 0.8 + (root - c) / r3 * 0.5)
        for i in range(before, len(leaf.n)):
            leaf.n[i] = tuple(float(q) for q in n)
    for k in range(count):
        y = 1 - 2 * (k + 0.5) / count
        if y < -0.35 and rng.random() < 0.45:
            continue
        r, ph = math.sqrt(max(0, 1 - y * y)), k * 2.39996 + rng.uniform(-0.3, 0.3)
        d = norm(v3(r * math.cos(ph), y, r * math.sin(ph)))
        p = c + d * r3 * (0.8 + 0.24 * fnoise(d * 1.6 + c * 0.2, 1.0, 2))
        tang = UP - d * float(np.dot(UP, d))
        tang = norm(tang) if np.linalg.norm(tang) > 0.05 else v3(1, 0, 0)
        if d[1] < 0 and rng.random() < 0.7:
            tang = -tang
        a = rng.uniform(-1.2, 1.2)
        tang = norm(tang * math.cos(a) + np.cross(d, tang) * math.sin(a))
        stem = norm(tang * 0.85 + d * rng.uniform(0.3, 0.65))
        face = norm(d - stem * float(np.dot(d, stem)))
        h = max(0.0, min(1.0, (p[1] - (c[1] - r3[1])) / (2 * r3[1])))
        s, col = size * rng.uniform(0.85, 1.25), shade(mix(lo, hi, max(0.0, min(1.0, h + rng.uniform(-0.25, 0.2)))), 0.8 + 0.32 * h + rng.uniform(-0.07, 0.07))
        before = len(leaf.n)
        card(leaf, p - stem * s * 0.1, stem, face, s, col, rng.choice([0, 0, 2]), (0.25 + 0.3 * h, phase + rng.uniform(-0.15, 0.15)), rng.random() < 0.5, d)
        n = norm(d * 0.75 + face * 0.25 + UP * 0.25)
        for i in range(before, len(leaf.n)):
            leaf.n[i] = tuple(float(q) for q in n)


def banyan(emit):
    rng = random.Random(404)
    bark, thin, leaf, planks, solid, glow = MB(), MB(), MB(), MB(), MB(), MB()
    pol = lambda a, r, y: v3(math.cos(a) * r, y, math.sin(a) * r)

    def root(pts, radii, col, sides=8):
        n = len(pts)
        tube(bark, pts, radii, sides, [shade(col, 0.72 + 0.32 * min(1, max(0, p[1]) / 3) + rng.uniform(-0.04, 0.04)) for p in pts], [(0, 0)] * n, cap=True)
    # the trunk: a core with strands grown together round it, twisting as they rise
    root([v3(0, -2, 0), v3(0, 0, 0), v3(0.05, 1.6, 0.03), v3(0.1, 3.2, -0.05), v3(0.05, 4.8, 0)], [1.5, 1.25, 1.0, 0.95, 1.0], BARK, 14)
    for k in range(17):
        a, tw, r = k / 17 * math.tau + rng.uniform(-0.12, 0.12), rng.uniform(0.2, 0.75) * rng.choice((1, 1, -1)), rng.uniform(0.17, 0.36)
        pts, rad = [], []
        foot = rng.uniform(1.75, 2.5) if k % 2 else rng.uniform(1.35, 1.7)
        for i in range(12):
            t = i / 11
            y = -0.7 + 5.7 * t
            flare = max(0, 1 - max(0, y) / 1.9) ** 2.2
            top = max(0.0, (t - 0.72) / 0.28) ** 2            # they lean in and sink into the crown of the trunk
            pts.append(pol(a + tw * t + 0.09 * math.sin(t * 7 + k), 0.98 + (foot - 0.98) * flare + 0.1 * math.sin(t * 9 + k * 2) - 0.55 * top, y))
            rad.append(r * (1.25 - 0.35 * t + 0.3 * flare) * (1 + 0.12 * math.sin(t * 13 + k * 3)) * (1 - 0.45 * top))
        root(pts, rad, mix(BARK, PALE, rng.random() * 0.8), 9)
    # roots that run out over the ground and go under
    for k in range(13):
        a, L = k / 13 * math.tau + rng.uniform(-0.15, 0.15), rng.uniform(2.6, 4.4)
        pts = [pol(a, 1.1, 1.25), pol(a, 1.65, 0.62), pol(a + 0.05, 2.2, 0.26)]
        rad = [0.3, 0.27, 0.21]
        for i in range(1, 6):
            t = i / 5
            pts.append(pol(a + 0.05 + 0.16 * math.sin(t * 4 + k), 2.2 + L * t * 0.75, 0.2 - 0.5 * t ** 1.6 + 0.05 * math.sin(t * 8 + k)))
            rad.append(0.2 - 0.12 * t)
        root(pts, rad, mix(BARK, PALE, 0.3 + rng.random() * 0.5), 8)
    # the limbs: three that carry swings, five more between them
    arms = [(a, r, h, True) for a, r, h in SWINGS] + [(a, rng.uniform(6.5, 8), rng.uniform(5.4, 6.2), False) for a in (1.15, 3.2, 5.2, 5.85, 2.75)]
    mid = []
    for a, r, h, swing in arms:
        tip = pol(a + rng.uniform(-0.12, 0.12) * (not swing), 12.2 + rng.uniform(-0.8, 1.2), h + 1.7 + rng.uniform(-0.2, 0.5))
        path = [pol(a, 0.45, 3.5), pol(a, 1.7, 4.5), pol(a, 3.6, h - 0.35), pol(a, r - 0.9, h + 0.02), pol(a, r + 0.9, h + 0.1), pol(a, 9.6, h + 0.75), tip]
        if not swing:
            path = [p + UP * 0.1 * math.sin(i * 2 + a * 3) + pol(a + 1.57, 0.3 * math.sin(i * 1.4 + a), 0) for i, p in enumerate(path)]
        path, thick = smooth(path, [0.62, 0.5, 0.36, 0.27, 0.25, 0.19, 0.1])
        root(path, thick, mix(BARK, PALE, 0.35), 10)
        for q in range(5):                      # side branches up into the crown
            i = (13, 16, 19, 21, 23)[q]
            b, w = path[i], a + rng.uniform(0.35, 0.9) * (1 if q % 2 else -1)
            limb(bark, rng, b, b + pol(w, rng.uniform(1.6, 2.9), 9.4 - b[1] + rng.uniform(0, 0.7)), thick[i] * 0.62, 0.05, 7, mix(BARK, PALE, 0.3), 0.02, 0.2, 0.12, 6, 0.1)
        mid.append((a, r, h, swing, path))
    limb(bark, rng, v3(0, 4.4, 0), v3(0.6, 9.6, -0.4), 0.7, 0.15, 9, BARK, 0, 0.1, 0.05, 6)

    def free(p):
        """Clear of the arc of every swing and of the way in from the path (east)."""
        for a, r, _ in SWINGS:
            u, t = p[0] * math.cos(a) + p[2] * math.sin(a) - r, -p[0] * math.sin(a) + p[2] * math.cos(a)
            if abs(u) < 1.25 and abs(t) < 6.6:
                return False
        return True
    # pillars: roots that came down from the limbs, took hold and thickened
    pillars = []
    for a, r, h, swing, path in mid:
        for d in ((3.4, 9.4) if swing else (3.9, 6.4, 9.2)):
            i = min(range(len(path)), key=lambda q: abs(math.hypot(path[q][0], path[q][2]) - d))
            top = path[i]
            foot = v3(top[0] + rng.uniform(-0.25, 0.25), 0, top[2] + rng.uniform(-0.25, 0.25))
            for x, z in LINE:                       # these three carry the cord
                if math.hypot(foot[0] - x, foot[2] - z) < 0.75:
                    foot = v3(x, 0, z)
            if not free(foot) or any(np.linalg.norm(foot - p) < 1.7 for p in pillars):
                continue
            pillars.append(foot)
            along = norm(path[min(i + 1, len(path) - 1)] - path[i - 1])
            bow = pol(rng.uniform(0, 6.28), rng.uniform(0.05, 0.22), 0)
            assert all(free(foot + (top - foot) * t + bow * math.sin(t * math.pi)) for t in (0.2, 0.5, 0.8))
            thick, wind = rng.uniform(0.7, 1.25), rng.uniform(1.2, 2.8) * rng.choice((1, -1))
            for q in range(rng.choice((4, 5, 6))):
                g = thick * rng.uniform(0.045, 0.115)
                pts, rad = [foot + pol(q * 1.9 + a, 0.42, -1.6)], [g * 1.3]
                for i in range(9):
                    t = i / 8
                    apart = 0.05 + 0.16 * math.exp(-t * 14) + 0.05 * math.sin(t * 7 + q * 2)
                    fork = max(0.0, (t - 0.62) / 0.38)            # near the limb the strands part along it, and each goes into it
                    p = foot + (top - foot) * t + bow * math.sin(t * math.pi) + pol(q * 1.9 + a + wind * t, (apart * (0.7 + 0.4 * thick) + 0.4 * g) * (1 - fork), 0)
                    pts.append(p + along * ((q % 3 - 1) * 0.42 + 0.1 * math.sin(q * 3)) * fork ** 1.6)
                    rad.append(g * (1 + 0.45 * math.exp(-t * 18) + 0.14 * math.sin(t * 15 + q)) * (1 - 0.3 * fork))
                root(pts, rad, mix(BARK, PALE, 0.1 + rng.random() * 0.8), 5)
    # curtains of thin roots that have not reached the ground
    for a, r, h, swing, path in mid:
        for k in range(26):
            t = rng.random()
            i = 9 + min(14, int(t * 15)); f = t * 15 - int(t * 15)
            b = path[i] + (path[i + 1] - path[i]) * f + pol(a + 1.57, rng.uniform(-0.14, 0.14), -0.1)
            if not free(b):
                continue
            L = rng.uniform(0.7, 2.9)
            L = min(L, b[1] - 2.15)
            sway = pol(rng.uniform(0, 6.3), 0.1, 0)
            tube(thin, [b, b - UP * L * 0.5 + sway, b - UP * L], [0.018, 0.014, 0.006], 4, [shade(PALE, 0.8), shade(PALE, 0.95), shade(PALE, 1.1)], [(0, 0), (0.15, a), (0.4, a)], cap=False)
    # paper lanterns under the limbs
    for a, r, y in LAMPS:
        c = pol(a, r, y)
        assert free(c)
        rope(solid, c + UP * 0.14, c + UP * 1.7, 0, 0.007, 3, 4)
        paper(solid, glow, c, 0.17)
    # the crown: a wide flat dome
    phase = 0.0
    for a, r, y, rx, ry in [(0, 0, 11.2, 5.6, 2.9)] + [(k / 6 * math.tau + 0.3, 6.6, 10.0, 4.7, 2.5) for k in range(6)] + [(k / 10 * math.tau + 0.1, 11.2 + 0.7 * math.sin(k * 2.3), 8.6 + 0.4 * math.sin(k * 1.7), 3.7, 2.0) for k in range(10)]:
        phase += 0.37
        crown(leaf, rng, pol(a, r, y), (rx, ry, rx), 2.35, int(15 * (2 * rx * rx + ry * ry) / 5.5), phase)
    # a cord between two of the pillars for ribbons and wooden wish tablets (LINE: the same in src/world/West.ts)
    for (x0, z0), (x1, z1) in zip(LINE, LINE[1:]):
        for x, z in ((x0, z0), (x1, z1)):
            assert min(math.hypot(p[0] - x, p[2] - z) for p in pillars) < 0.1, 'LINE must run between pillars'
        a, b = v3(x0, 1.86, z0), v3(x1, 1.86, z1)
        d = norm(b - a)
        rope(solid, a, b, 0.09, 0.013, 14, 6, hexc('#c2322e'))
        for end in (a, b):
            for k in range(3):
                torus(solid, tuple(end + UP * 0.028 * (k - 1)), 0.2, 0.014, hexc('#b92c2a'), 14, 5)
        for t in (0.12, 0.37, 0.63, 0.88):         # wish tablets: a little gabled board on a red cord, with a bead
            p = a + (b - a) * t - UP * 0.36 * t * (1 - t)
            turn = np.array([d, UP, np.cross(d, UP)]).T
            for sgn in (-1, 1):
                cylinder(solid, p, p + d * 0.035 * sgn - UP * 0.13, 0.004, 0.004, 4, hexc('#c2322e'), cap=False)
            box(planks, p - UP * 0.215, (0.075, 0.055, 0.006), shade(WARM, 1.15), M=turn)
            for sgn in (-1, 1):
                q = turn @ rot_z(-0.5 * sgn)
                box(planks, p - UP * 0.147 + d * 0.042 * sgn, (0.05, 0.007, 0.011), shade(DARK, 1.1), M=q)
            for k in range(3):
                box(solid, p - UP * (0.195 + 0.018 * k) - d * 0.004 * k, (0.045 - 0.008 * k, 0.0022, 0.0072), hexc('#3a2a22'), M=turn, ch=0)
            sphere(solid, p - UP * 0.29, 0.012, hexc('#d9a13a'), 6)
            for k in range(5):
                o = v3(math.cos(k * 1.26), 0, math.sin(k * 1.26))
                cylinder(solid, p - UP * 0.3 + o * 0.004, p - UP * 0.4 + o * 0.012, 0.004, 0.002, 4, hexc('#c93f3a'))
    emit('banyan', 'bark', 0, bark); emit('banyan', 'bark-deco', 0, thin); emit('banyan', 'leaf', 0, leaf)
    out(emit, 'banyanTrim', tri_planks=planks, solid=solid, glow=glow)


#: the cord for ribbons: from pillar to pillar (x, z)
LINE = [(3.5, -1.46), (2.93, -5.28), (4.57, -8.71)]
#: lanterns: angle, distance, height of the middle
LAMPS = [(1.15, 5.0, 3.5), (3.2, 4.7, 3.4), (5.2, 5.2, 3.5), (0.25, 8.6, 3.9), (2.2, 8.5, 3.7), (4.75, 3.6, 3.6)]


def swing_seat(emit):
    """Long swing: origin in the middle of the limb, a plank DROP below it, blossom twined round the ropes."""
    p, s = MB(), MB()
    rng = random.Random(12)
    for k in range(3):
        box(p, v3(0, -DROP, -0.115 + 0.115 * k), (0.36, 0.021, 0.054), shade(WARM, 0.9 + 0.08 * k))
    for sx in (-1, 1):
        box(p, v3(sx * 0.27, -DROP - 0.034, 0), (0.028, 0.014, 0.17), DARK)
        for i in range(2):
            pts = [v3(sx * 0.32 + 0.009 * math.cos(t * 62 + i * math.pi), -0.28 - (DROP - 0.28) * t, 0.009 * math.sin(t * 62 + i * math.pi)) for t in np.linspace(0, 1, 66)]
            tube(s, pts, [0.0115] * 66, 4, [shade(ROPE, 0.86 + 0.15 * i)] * 66, [(0, 0)] * 66, cap=False)
        for k in range(4):
            torus(s, (sx * 0.32 + 0.027 * (k - 1.5), 0, 0), 0.29, 0.0135, shade(ROPE, 0.88 + 0.05 * k), 16, 5, M=rot_z(math.pi / 2))
        sphere(s, v3(sx * 0.32, -DROP - 0.065, 0), 0.034, shade(ROPE, 0.85), 8)
        for k in range(6):
            a = k * 1.05
            cylinder(s, v3(sx * 0.32, -DROP - 0.085, 0), v3(sx * 0.32 + math.cos(a) * 0.024, -DROP - 0.16, math.sin(a) * 0.024), 0.008, 0.004, 4, shade(ROPE, 0.95), cap=False)
        # a vine with leaves and flowers climbs each rope, above the hands
        turns = [(-DROP + 1.75) * t - 0.45 * (1 - t) for t in np.linspace(0, 1, 34)]
        vine = [v3(sx * 0.32 + 0.026 * math.cos(y * 7), y, 0.026 * math.sin(y * 7)) for y in turns]
        tube(s, vine, [0.006] * 34, 4, [hexc('#4d7a34')] * 34, [(0, 0)] * 34, cap=False)
        for k in range(26):
            c, a = vine[1 + k], rng.uniform(0, 6.28)
            d = norm(v3(math.cos(a), rng.uniform(-0.1, 0.5), math.sin(a)))
            side = norm(np.cross(d, UP))
            if k % 3:
                g, L = shade(hexc('#5d963c'), rng.uniform(0.8, 1.15)), rng.uniform(0.06, 0.085)
                for sgn in (1, -1):
                    nrm = norm(np.cross(side, d)) * sgn
                    ids = [s.add(c, nrm, shade(g, 0.8), (-1, 0)), s.add(c + d * L * 0.5 + side * L * 0.3, nrm, g, (-1, 0)), s.add(c + d * L - UP * 0.01, nrm, shade(g, 1.1), (-1, 0)), s.add(c + d * L * 0.5 - side * L * 0.3, nrm, g, (-1, 0))]
                    s.quad(*(ids if sgn > 0 else ids[::-1]))
            else:
                f = c + d * 0.035
                pink = rng.choice((hexc('#ff7fae'), hexc('#fff0f4'), hexc('#ff9cc4')))
                for q in range(5):
                    b = q / 5 * math.tau
                    o = side * math.cos(b) + norm(np.cross(side, d)) * math.sin(b)
                    w = np.cross(d, o)
                    for sgn in (1, -1):
                        ids = [s.add(f, d * sgn, shade(pink, 0.8), (-1, 0)), s.add(f + o * 0.022 + w * 0.013 + d * 0.004, d * sgn, pink, (-1, 0)), s.add(f + o * 0.038 + d * 0.01, d * sgn, pink, (-1, 0)), s.add(f + o * 0.022 - w * 0.013 + d * 0.004, d * sgn, pink, (-1, 0))]
                        s.quad(*(ids[::-1] if sgn > 0 else ids))
                sphere(s, f + d * 0.006, 0.007, hexc('#f4c63a'), 6)
    out(emit, 'banyanSwing', tri_planks=p, solid=s)


def ribbon(emit):
    """A silk ribbon tied in a knot (the origin), two tails 0.55 m long; tinted when it is placed (painted, not cloth: cloth fades out close to the camera)."""
    c = MB()
    for q, (dx, L) in enumerate(((-0.028, 0.56), (0.03, 0.48))):
        n = 9
        for sgn in (1, -1):
            rows = []
            for i in range(n + 1):
                t = i / n
                x, z = dx * (1 + 1.6 * t) + 0.012 * math.sin(t * 7 + q), 0.03 * math.sin(t * 5 + q * 2) * t
                w = 0.022 + 0.008 * t
                rows.append((v3(x - w, -0.01 - L * t, z), v3(x + w, -0.01 - L * t - (0.03 if i == n else 0), z + 0.006), t))
            ids = [(c.add(a, (0, 0, sgn), (0.92 + 0.08 * t,) * 3, (0, 0), (0, 0)), c.add(b, (0, 0, sgn), (0.86 + 0.14 * t,) * 3, (0, 0), (0, 0))) for a, b, t in rows]
            for i in range(n):
                f = (ids[i][0], ids[i + 1][0], ids[i + 1][1], ids[i][1])
                c.quad(*(f if sgn > 0 else f[::-1]))
    for sx in (-1, 1):
        torus(c, (sx * 0.035, 0.008, 0), 0.026, 0.009, (0.95, 0.95, 0.95), 10, 5, M=rot_z(0.4 * sx))
    sphere(c, v3(0, 0, 0), 0.016, (0.8, 0.8, 0.8), 7)
    emit('wishRibbon', 'paint', 0, c)


def build_banyan(emit):
    banyan(emit)
    swing_seat(emit)
    ribbon(emit)
