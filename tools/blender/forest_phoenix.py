"""The old flame tree of 凤凰花谷 and the rattan swing that hangs from its big limb. Own pack: phoenix.glb (build_phoenix.py).
Where the swing hangs (OUT, LIMB) is repeated in src/world/phoenix/plan.ts, its length and width in src/game/play/Swings.ts:
change both."""
import math
import random

import numpy as np
from kit import MB, UP, cylinder, hexc, mix, norm, rot_z, shade, tube, v3
from forest_banyan import smooth
from forest_plants import FEATHER, FLAME, VINE, WHITE, card, limb, lobe
from scenery_beach import out
from skit import sphere, torus

#: the big limb runs along +X; the swing hangs so far out, from the middle of the limb at this height
OUT, LIMB = 4.1, 4.72
#: from the middle of the limb down to the seat, and half the distance between the vines
DROP, HALF = 4.14, 0.36
#: half the thickness of the limb where the vines go round it
ROUND = 0.2
BARK, PALE = hexc('#8a7c6c'), hexc('#b7aa98')
CANE, CANE_DARK, VINE_WOOD = hexc('#c99a5b'), hexc('#8d6234'), hexc('#7d5c3c')
RED, DEEP, CREAM, LEAF = hexc('#f0431e'), hexc('#c22a14'), hexc('#ffe9c4'), hexc('#5d963c')


def pol(a, r, y):
    return v3(math.cos(a) * r, y, math.sin(a) * r)


def old_tree(emit):
    """An umbrella of blossom nine metres to each side on a short thick trunk. Nothing of the crown hangs below 5 m near the swing."""
    #: the main limbs: angle, where they end, height there; the first carries the swing and stays bare a long way out
    arms = [(0.0, 7.6, 6.3), (0.85, 6.6, 7.4), (1.75, 7.0, 7.0), (2.75, 6.7, 7.6), (3.65, 7.2, 7.0), (4.55, 6.5, 7.5), (5.4, 6.8, 7.3)]
    for lod in (0, 1):
        rng = random.Random(907)
        bark, leaf = MB(), MB()
        near = lod == 0

        def root(pts, rad, col, sides, wind=0.0):
            n = len(pts)
            tube(bark, pts, rad, sides, [shade(col, 0.72 + 0.34 * min(1, max(0, p[1]) / 3) + (rng.uniform(-0.04, 0.04) if near else 0)) for p in pts], [(wind * (i / (n - 1)) ** 2, 0.0) for i in range(n)], cap=True)
        # the trunk leans a little, thick strands grown together, drawn out into roots at the foot
        core = [v3(0, -1.6, 0), v3(0, 0, 0), v3(-0.05, 1.0, 0.04), v3(-0.12, 2.1, 0.08), v3(-0.1, 3.2, 0.03)]
        root(core, [0.86, 0.74, 0.58, 0.54, 0.6], BARK, 12 if near else 7)
        if near:
            for k in range(9):
                a, tw, r = k / 9 * math.tau + rng.uniform(-0.15, 0.15), rng.uniform(0.1, 0.45) * rng.choice((1, 1, -1)), rng.uniform(0.13, 0.22)
                foot, pts, rad = rng.uniform(1.1, 1.75), [], []
                for i in range(9):
                    t = i / 8
                    y = -0.5 + 3.9 * t
                    flare, top = max(0, 1 - max(0, y) / 1.5) ** 2.1, max(0.0, (t - 0.75) / 0.25) ** 2
                    pts.append(pol(a + tw * t + 0.07 * math.sin(t * 7 + k), 0.47 + (foot - 0.47) * flare - 0.2 * top, y) + v3(-0.1 * t, 0, 0.05 * t))
                    rad.append(r * (1.25 - 0.4 * t + 0.35 * flare) * (1 + 0.1 * math.sin(t * 11 + k * 3)))
                root(pts, rad, mix(BARK, PALE, rng.random() * 0.7), 7)
            for k in range(9):              # roots over the ground, that go under
                a, L = k / 9 * math.tau + rng.uniform(-0.2, 0.2), rng.uniform(1.5, 2.8)
                pts = [pol(a, 0.8, 0.85), pol(a, 1.2, 0.36)] + [pol(a + 0.22 * math.sin(t * 4 + k), 1.55 + L * t, 0.14 - 0.55 * t ** 1.4) for t in (0, 0.3, 0.6, 1.0)]
                root(pts, [0.2, 0.18, 0.15, 0.12, 0.09, 0.06], mix(BARK, PALE, 0.25 + 0.4 * rng.random()), 6)
        for q, (a, r, h) in enumerate(arms):
            if q == 0:
                path, thick = [pol(0, 0.1, 2.7), pol(0.02, 0.9, 3.75), pol(-0.02, 2.0, 4.45), pol(0, OUT - 0.75, LIMB - 0.01), pol(0, OUT + 0.75, LIMB + 0.02), pol(0.03, 6.1, 5.25), pol(0.04, r, h)], [0.44, 0.38, 0.29, 0.215, 0.195, 0.14, 0.07]
            else:
                bow = rng.uniform(-0.35, 0.35)
                path, thick = [pol(a, 0.1, 2.6), pol(a, 0.75, 3.9), pol(a + bow * 0.5, 2.3, 5.1), pol(a + bow, 4.4, h - 0.95), pol(a, r, h)], [0.4, 0.32, 0.22, 0.14, 0.06]
            path, thick = smooth(path, thick, 4 if near else 2)
            root(path, thick, mix(BARK, PALE, 0.3), 9 if near else 5, 0.16)
            if near:
                for k in range(4 if q else 3):
                    i = (len(path) * (5 + k)) // 9 if q else len(path) - 7 + 2 * k
                    b, w = path[i], a + rng.uniform(0.35, 0.85) * (1 if k % 2 else -1)
                    limb(bark, rng, b, b + pol(w, rng.uniform(1.6, 2.6), rng.uniform(1.0, 1.9)), thick[i] * 0.6, 0.03, 6, mix(BARK, PALE, 0.35), 0.1, 0.4, 0.1, 5, 0.12)
        # the crown: flat plates of blossom, the outer ones lower
        lobes = [(0.0, 0.0, 9.1, 3.3, 1.15)] + [(k / 6 * math.tau + 0.45, 4.3, 8.35, 2.75, 1.05) for k in range(6)]
        lobes += [(k / 11 * math.tau + 0.12, 7.35 + 0.5 * math.sin(k * 2.3), 7.25 + 0.3 * math.sin(k * 1.7), 2.25, 0.85) for k in range(11)]
        lo, hi = hexc('#e8ccc0'), WHITE
        for a, r, y, rx, ry in lobes:
            size, phase = 1.75, rng.random()
            cnt = int(21 * (2 * rx * rx + ry * ry) / (size * size) * (1.0 if near else 0.22))
            lobe(leaf, rng, pol(a, r, y), (rx, ry, rx), size * (1.0 if near else 1.8), cnt, lo, hi, [FLAME, FLAME, FLAME, FEATHER], phase, lod, under=0.45, fill=0.24)
        if near:                # creepers that hang from the end of the big limb and from two others, beside the swing and never in its way
            for a, r, y in [(0.05, 6.5, 5.3), (0.02, 7.1, 5.9), (1.75, 5.2, 6.2), (3.6, 5.6, 6.3), (4.6, 4.9, 6.7), (5.35, 5.2, 6.4)]:
                for turn in (0.3, 1.8):
                    d = v3(math.cos(turn + a), 0, math.sin(turn + a))
                    card(leaf, pol(a, r, y), -UP, d, 1.5, shade(WHITE, 0.95), VINE, (0.35, a), turn > 1, 3, 0.05, d, 0.5)
            for a, h, s in [(0.6, 3.5, 0.7), (2.4, 3.6, 0.8), (4.1, 3.5, 0.75), (5.7, 3.4, 0.6)]:          # ferns in the fork
                d = pol(a, 1, 0)
                card(leaf, pol(a, 0.42, h), norm(d * 0.8 + UP * 0.7), norm(UP - d * 0.5), s, shade(WHITE, 0.92), FEATHER, (0.15, a), False, 3, -0.1, UP, 0.15)
        emit('phoenixTree', 'bark', lod, bark)
        emit('phoenixTree', 'leaf', lod, leaf)


def blossom(s, c, d, size, rng):
    """One flower of the flame tree: four red petals like spoons, a fifth that is pale and spotted, long red stamens."""
    side = norm(np.cross(d, UP if abs(d[1]) < 0.9 else v3(1, 0, 0)))
    other = np.cross(d, side)
    turn = rng.uniform(0, 6.28)
    for q in range(5):
        b = turn + q / 5 * math.tau
        o, w = side * math.cos(b) + other * math.sin(b), None
        w = np.cross(d, o)
        col, tip = (CREAM, mix(CREAM, RED, 0.35)) if q == 0 else (RED, mix(RED, hexc('#ff6a35'), rng.uniform(0.2, 0.7)))
        rows = [(0.0, 0.05, 0.0), (0.3, 0.09, 0.12), (0.52, 0.3, 0.17), (0.75, 0.42, 0.15), (0.92, 0.3, 0.07), (1.0, 0.1, 0.02)]
        for sgn in (1, -1):
            prev = None
            for t, half, up in rows:
                p, k = c + (o * t + d * (up + 0.05)) * size, mix(shade(DEEP if q else CREAM, 0.9), tip if t > 0.6 else col, min(1, t * 1.6))
                cur = (s.add(p - w * half * size, d * sgn, k, (-1, 0)), s.add(p + w * half * size, d * sgn, k, (-1, 0)))
                if prev:
                    f = (prev[0], cur[0], cur[1], prev[1])
                    s.quad(*(f if sgn < 0 else f[::-1]))
                prev = cur
    for q in range(4):
        b = q * 1.6 + turn
        cylinder(s, c, c + (d * 0.62 + side * math.cos(b) * 0.2 + other * math.sin(b) * 0.2) * size, 0.0016, 0.0012, 3, shade(RED, 0.8), cap=False)


def leaflet(s, c, d, L, rng):
    side = norm(np.cross(d, UP))
    g = shade(LEAF, rng.uniform(0.8, 1.2))
    for sgn in (1, -1):
        nrm = norm(np.cross(side, d)) * sgn
        ids = [s.add(c, nrm, shade(g, 0.8), (-1, 0)), s.add(c + d * L * 0.5 + side * L * 0.28, nrm, g, (-1, 0)), s.add(c + d * L - UP * L * 0.18, nrm, shade(g, 1.1), (-1, 0)), s.add(c + d * L * 0.5 - side * L * 0.28, nrm, g, (-1, 0))]
        s.quad(*(ids if sgn > 0 else ids[::-1]))


def rattan_swing(emit):
    """The origin is the middle of the limb. A woven seat like half a shell on two twisted vines; leaves and flowers climb them."""
    s = MB()
    rng = random.Random(31)

    def cane(pts, r, col, sides=5, tone=0.12):
        tube(s, pts, [r] * len(pts), sides, [shade(col, 1 - tone + 2 * tone * (0.5 + 0.5 * math.sin(i * 2.4))) for i in range(len(pts))], [(0, 0)] * len(pts), cap=True, )
    wide, deep, y0 = HALF + 0.09, 0.27, -DROP

    def rim(a, k=1.0, lift=0.0):
        """The edge of the seat: an oval, drawn up behind the back (z < 0)."""
        up = 0.2 * max(0.0, -math.sin(a)) ** 1.5 + 0.02 * abs(math.cos(a))
        return v3(math.cos(a) * wide * k, y0 + 0.012 + up * k * k + lift, math.sin(a) * deep * k * (1.0 + 0.12 * max(0.0, -math.sin(a))))

    def dish(u, v, lift=0.0):
        """A point of the woven shell, u and v from -1 to 1 inside the oval."""
        r, a = min(1.0, math.hypot(u, v)), math.atan2(v, u)
        e = rim(a)
        return v3(e[0] * r, y0 - 0.028 + (e[1] - y0 + 0.028) * r ** 2.6 + lift, e[2] * r)
    # the edge: three canes twisted about each other, and a second hoop bound under it
    n = 108
    for q in range(3):
        pts = []
        for i in range(n + 1):
            a, w = i / n * math.tau, i / n * math.tau * 14 + q * math.tau / 3
            out_, p = norm(v3(math.cos(a) / wide, 0, math.sin(a) / deep)), rim(a)
            pts.append(p + out_ * 0.013 * math.cos(w) + UP * 0.013 * math.sin(w))
        cane(pts, 0.0112, mix(CANE, CANE_DARK, 0.25 * q), 5, 0.05)
    cane([rim(i / 40 * math.tau, 0.97, -0.042) for i in range(41)], 0.012, CANE_DARK, 6)
    # the weave: flat strips over and under, front to back and side to side
    def strip(pts, half, across, col):
        prev = None
        for i, p in enumerate(pts):
            k = shade(col, 0.88 + 0.14 * math.sin(i * 1.9 + pts[0][0] * 40))
            cur = [s.add(p - across * half, UP, k, (-1, 0)), s.add(p + across * half, UP, k, (-1, 0)), s.add(p - across * half - UP * 0.003, -UP, shade(k, 0.7), (-1, 0)), s.add(p + across * half - UP * 0.003, -UP, shade(k, 0.7), (-1, 0))]
            if prev:
                f, g = (prev[0], cur[0], cur[1], prev[1]), (prev[2], prev[3], cur[3], cur[2])
                fwd = float(np.dot(np.cross(pts[i] - pts[i - 1], across), UP)) > 0
                s.quad(*(f if fwd else f[::-1])); s.quad(*(g if fwd else g[::-1]))
            prev = cur
    warp, weft = 17, 11
    for i in range(warp):
        u = (i + 0.5) / warp * 2 - 1
        e = math.sqrt(1 - u * u)
        strip([dish(u, v, 0.0035 * math.sin(math.pi * ((v + 1) * weft / 2 + i))) for v in np.linspace(-e, e, 2 * weft + 1)], wide / warp * 0.8, v3(1, 0, 0), mix(CANE, CANE_DARK, 0.1 + 0.25 * (i % 3 == 0)))
    for j in range(weft):
        v = (j + 0.5) / weft * 2 - 1
        e = math.sqrt(1 - v * v)
        strip([dish(u, v, -0.0035 * math.sin(math.pi * ((u + 1) * warp / 2 + j)) + 0.001) for u in np.linspace(-e, e, 2 * warp + 1)], deep / weft * 0.82, v3(0, 0, 1), mix(shade(CANE, 1.08), CANE_DARK, 0.2 * (j % 2)))
    for z in (-0.12, 0.13):                     # two stout canes carry it from below
        cane([dish(u, z / deep, -0.022) for u in np.linspace(-0.88, 0.88, 9)], 0.014, CANE_DARK, 6)
    knot = 0.36                                 # above the seat: here each vine divides, to the front and to the back of the seat
    for sx in (-1, 1):
        top = v3(sx * HALF, y0 + knot, 0)
        for z, a in ((1, 0.62), (-1, -0.62)):
            foot = rim(a if sx > 0 else math.pi - a)
            for q in range(2):
                pts = [foot + (top - foot) * t + v3(0.009 * math.cos(t * 17 + q * math.pi), 0, 0.009 * math.sin(t * 17 + q * math.pi)) + v3(0, 0, z * 0.018 * math.sin(t * math.pi)) for t in np.linspace(-0.04, 1, 18)]
                cane(pts, 0.0095, VINE_WOOD, 6)
            for k in range(4):
                torus(s, tuple(foot + UP * (0.012 - 0.009 * k)), 0.024, 0.006, shade(CANE, 0.9 + 0.06 * k), 9, 4)
        for k in range(6):
            torus(s, tuple(top + UP * (0.012 * k - 0.02)), 0.021, 0.0075, shade(CANE, 0.86 + 0.05 * k), 10, 4)
        # the vine: two stems twisted round each other, never quite even
        for q in range(2):
            pts, rad, col = [], [], []
            for i in range(62):
                t = i / 61
                y, w = y0 + knot + (-y0 - knot - 0.16) * t, t * 40 + q * math.pi
                g = 0.012 + 0.004 * math.sin(t * 9 + q)
                pts.append(v3(sx * HALF + g * math.cos(w), y, g * math.sin(w))); rad.append(0.0135 + 0.003 * math.sin(t * 13 + q * 2)); col.append(shade(mix(VINE_WOOD, PALE, 0.25 * q), 0.86 + 0.2 * math.sin(i * 1.7) ** 2))
            tube(s, pts, rad, 6, col, [(0, 0)] * 62, cap=True)
        for k in range(5):                      # wound round the limb
            torus(s, (sx * HALF + 0.03 * (k - 2), 0, 0), ROUND + 0.022, 0.016, shade(VINE_WOOD, 0.9 + 0.06 * k), 18, 5, M=rot_z(math.pi / 2 + 0.06 * (k - 2)))
        # a creeper with leaves and flowers, thick at the top, thinning out above the hands
        turns = [y0 + 1.7 + (-y0 - 1.95) * t for t in np.linspace(0, 1, 36)]
        creeper = [v3(sx * HALF + 0.03 * math.cos(y * 6.5), y, 0.03 * math.sin(y * 6.5)) for y in turns]
        tube(s, creeper, [0.005] * 36, 4, [hexc('#4d7a34')] * 36, [(0, 0)] * 36, cap=False)
        for k in range(1, 35):
            for _ in range(1 if k < 14 else 2):
                a = rng.uniform(0, 6.28)
                d = norm(v3(math.cos(a), rng.uniform(-0.1, 0.5), math.sin(a)))
                leaflet(s, creeper[k], d, rng.uniform(0.055, 0.09), rng)
            if k % 5 == 2:
                a = rng.uniform(0, 6.28)
                d = norm(v3(math.cos(a), 0.35, math.sin(a)))
                blossom(s, creeper[k] + d * 0.03, d, rng.uniform(0.05, 0.064), rng)
        for a in (-0.95, -1.25):                # and a few where the edge rises behind the back
            p = rim(a if sx > 0 else math.pi - a)
            for q in range(4):
                b = rng.uniform(0, 6.28)
                leaflet(s, p, norm(v3(math.cos(b) * 0.6, 0.25, -0.8 + 0.4 * math.sin(b))), rng.uniform(0.05, 0.08), rng)
            blossom(s, p + v3(0, 0.02, -0.022), norm(v3(0.2 * sx, 0.6, -0.8)), 0.05, rng)
    # what is left over of the vines hangs down from the knots
    for sx, L in ((-1, 0.36), (1, 0.27)):
        p = rim(-0.62 if sx > 0 else math.pi + 0.62)
        cane([p + v3(sx * 0.02 * t, -L * t, -0.03 * math.sin(t * 3)) for t in np.linspace(0, 1, 6)], 0.006, VINE_WOOD, 4)
        sphere(s, p + v3(sx * 0.02, -L, -0.004), 0.011, CANE_DARK, 6)
    out(emit, 'rattanSwing', solid=s)


def rattan_lamp(emit):
    """A lantern plaited from rattan round a small light. The origin is where its cord is tied, the ball hangs 0.95 m below."""
    s, glow = MB(), MB()
    c, R, H = v3(0, -0.95, 0), 0.19, 0.225
    tube(s, [v3(0, 0.02, 0), v3(0.004, -0.36, 0.003), v3(0, -0.72, 0)], [0.006] * 3, 5, [CANE_DARK] * 3, [(0, 0)] * 3, cap=True)
    for q in range(16):                         # canes that lean to the right and to the left, crossing each other
        way, a0 = 1 if q % 2 else -1, q / 16 * math.tau
        pts = []
        for i in range(15):
            t = i / 14
            th, a = 0.2 + (math.pi - 0.4) * t, a0 + way * 1.5 * (t - 0.5)
            k = 1 + 0.018 * way * math.cos(i * math.pi / 2)
            pts.append(c + v3(math.sin(th) * math.cos(a) * R * k, math.cos(th) * H, math.sin(th) * math.sin(a) * R * k))
        tube(s, pts, [0.0052] * 15, 4, [shade(CANE, 0.86 + 0.2 * (i % 3) / 2) for i in range(15)], [(0, 0)] * 15, cap=False)
    for y, r in ((0.975, 0.05), (0.985, 0.04), (-0.975, 0.05), (0.0, 1.01), (0.62, 0.8), (-0.62, 0.8)):
        torus(s, tuple(c + UP * y * H), r * R if r > 0.2 else r, 0.0075, CANE_DARK, 22, 5)
    for k in range(7):
        a = k * 0.9
        cylinder(s, c - UP * (H + 0.005), c + v3(math.cos(a) * 0.02, -H - 0.15, math.sin(a) * 0.02), 0.004, 0.0022, 4, shade(RED, 0.8), cap=False)
    sphere(s, c - UP * (H + 0.01), 0.017, CANE, 7)
    sphere(glow, c - UP * 0.01, 0.088, hexc('#ffc27a'), 12, squash=(1, 1.15, 1), col_top=hexc('#ffe3b0'))
    out(emit, 'rattanLamp', solid=s, glow=glow)


def petal_heap(emit, name, seed, colors):
    """Fallen petals the wind has swept together: a low mound of single petals, scattered ones round its foot. About a metre across."""
    s, rng = MB(), random.Random(seed)
    rise = lambda r: 0.11 * max(0.0, 1 - (r / 0.5) ** 2) ** 1.3

    def one(p, d, size, col):
        a = rng.uniform(0, math.tau)
        side = norm(np.cross(d, v3(math.cos(a), 0.01, math.sin(a))))
        o = np.cross(side, d)
        rows, prev = [(-0.5, 0.07, 0.0), (-0.28, 0.24, 0.07), (0.0, 0.42, 0.12), (0.24, 0.48, 0.13), (0.41, 0.36, 0.08), (0.5, 0.12, 0.03)], None
        for t, half, up in rows:
            q, k = p + (o * t + d * (up + 0.12)) * size, shade(col, 0.72 + 0.4 * (t + 0.5))
            cur = (s.add(q - side * half * size, d, k, (-1, 0)), s.add(q + side * half * size, d, k, (-1, 0)))
            if prev:
                s.quad(prev[0], cur[0], cur[1], prev[1])
            prev = cur
    # what lies underneath: a dark red bed, so that no ground shows through the mound
    rings, last = [(0.0, 1), (0.12, 12), (0.25, 12), (0.36, 12)], None
    under = shade(colors[0], 0.66)
    mid = s.add(v3(0, rise(0) - 0.004, 0), UP, under, (-1, 0))
    for r, n in rings[1:]:
        row = [s.add(v3(math.cos(k / n * math.tau) * r * (1 + 0.09 * math.sin(k * 2.6)), rise(r) - 0.008, math.sin(k / n * math.tau) * r * (1 + 0.09 * math.sin(k * 2.6))), UP, under, (-1, 0)) for k in range(n)]
        for k in range(n):
            j = (k + 1) % n
            if last is None:
                s.tri(mid, row[j], row[k])
            else:
                s.quad(last[k], last[j], row[j], row[k])
        last = row
    for k in range(440):
        # crowded on the mound, then fewer and fewer
        a = k * 2.39996 + rng.uniform(-0.3, 0.3)
        r = 0.46 * math.sqrt((k + 0.5) / 330) if k < 330 else 0.44 + 0.36 * rng.random() ** 1.5
        slope = v3(math.cos(a) * r * 0.75, 1, math.sin(a) * r * 0.75) if r < 0.48 else UP
        d = norm(slope + v3(rng.gauss(0, 0.34), 0, rng.gauss(0, 0.34)))
        one(v3(math.cos(a) * r, rise(r) + (0.004 if r < 0.42 else 0), math.sin(a) * r), d, rng.uniform(0.052, 0.076), shade(colors[k % len(colors)], rng.uniform(0.82, 1.14)))
    out(emit, name, solid=s)


def build_phoenix(emit):
    old_tree(emit)
    rattan_swing(emit)
    rattan_lamp(emit)
    petal_heap(emit, 'petalHeapA', 5, [RED, hexc('#ff6a35'), RED, hexc('#d92f18'), hexc('#ff8f5e'), RED, hexc('#ff6a35'), hexc('#ffbf98')])
    petal_heap(emit, 'petalHeapB', 6, [hexc('#ffc61c'), hexc('#ffdc4e'), hexc('#f5ad0e'), hexc('#ffc61c')])
