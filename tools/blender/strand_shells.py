"""What the sea leaves on the sand: shells, starfish, sand dollars, urchins, wrack and driftwood (public/models/strand.glb, see build_strand.py).

Every piece lies the way it would be found, origin on the sand in the middle, at its natural size times about two, so that it can be
seen from a standing height. src/world/Strand.ts lays them out along the tide line.
"""
import math
import random

import numpy as np
from kit import MB, UP, fnoise, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from shore_kit import soft

SMOOTH = dict(custom_normals=False, sharp_angle=62)
CREAM, SHELL, PINK, TAN = hexc('#f6ecdc'), hexc('#f0d8bd'), hexc('#eeb4a4'), hexc('#cf9a68')


def grid(mb, P, nu, nv, col, out=None, wrap=False):
    """Surface over u, v in 0..1; `out`: a direction the faces look to, or None for away from the middle. wrap: u closes on itself."""
    cols = nu if wrap else nu + 1
    pts = [[np.array(P(i / nu, j / nv), dtype=float) for i in range(cols)] for j in range(nv + 1)]
    ids = [[mb.add(p, UP, col(i / nu, j / nv, p) if callable(col) else col, (-1, 0)) for i, p in enumerate(row)] for j, row in enumerate(pts)]
    mid = np.mean([p for row in pts for p in row], axis=0)
    side = 0.0
    for j in range(nv):
        for i in range(nu):
            k = (i + 1) % cols
            a, b, c = pts[j][i], pts[j][k], pts[j + 1][i]
            n = np.cross(b - a, c - a)
            side += float(np.dot(n, np.array(out) if out is not None else a - mid))
    for j in range(nv):
        for i in range(nu):
            k = (i + 1) % cols
            q = (ids[j][i], ids[j][k], ids[j + 1][k], ids[j + 1][i])
            mb.quad(*(q if side > 0 else q[::-1]))
    return ids


# ------------------------------------------------------------------ bivalves
def valve(mb, r, base, band, M=np.eye(3), c=(0, 0, 0), ribs=13, hollow=False, inner=None, seed=1, ears=True):
    """One half of a scallop or cockle: ribbed, with the rings of its years. hollow: it lies on its back like a bowl."""
    c = np.array(c, dtype=float)
    A, H = 1.22, r * 0.36
    rib = lambda u: 0.5 + 0.5 * math.cos((2 * u - 1) * math.pi * ribs)

    def at(u, v, inside=0.0):
        a = (2 * u - 1) * A
        t = 0.04 + 0.96 * v
        rr = r * (1.12 - 0.16 * abs(2 * u - 1) ** 2.2) * t * (1 + 0.035 * rib(u) * v)
        dome = math.sin(math.pi * min(1.0, 0.13 + 0.87 * t) ** 0.8) ** 0.85 * math.sqrt(max(0.0, 1 - (2 * u - 1) ** 2 * 0.86))
        y = H * dome + r * 0.03 * rib(u) * v * (1 - inside) - inside * r * 0.03 + r * 0.006 * math.sin(v * 46) * (1 - inside)
        if hollow:
            y = H * 0.98 - y
        return c + M @ v3(math.sin(a) * rr, y, math.cos(a) * rr - r * 0.5)

    def outer(u, v, p):
        ring = 0.5 + 0.5 * math.sin(v * 17 + 1.6 * fnoise(v3(u * 3, v * 2, seed), 1.0, 2))
        return shade(mix(base, band, ring * (0.35 + 0.65 * v)), 0.8 + 0.24 * rib(u) - 0.1 * (1 - v))
    grid(mb, at, ribs * 4, 11, outer, out=M @ (v3(0, -1, 0) if hollow else UP))
    if hollow:
        grid(mb, lambda u, v: at(u, v, 1.0) + M @ v3(0, r * 0.045, 0), ribs * 2, 8, lambda u, v, p: mix(inner or CREAM, band, 0.55 * max(0.0, v - 0.72) / 0.28 + 0.12 * (1 - v)), out=M @ UP)
        rim = [at(i / (ribs * 4), 1.0) for i in range(ribs * 4 + 1)]
        tube(mb, rim, [r * 0.018] * len(rim), 5, [shade(base, 0.96)] * len(rim), [(0, 0)] * len(rim))
    if ears:                                                    # the two little wings at the hinge
        for s in (-1, 1):
            y0 = H * 0.98 - H * 0.35 if hollow else 0.0
            E = lambda u, v, s=s: c + M @ v3(s * r * (0.02 + 0.42 * u), y0 + r * (0.12 * (1 - u) + 0.02) * (1 if not hollow else -0.3), -r * 0.5 + r * (0.02 + (0.3 - 0.06 * u) * v))
            grid(mb, E, 4, 4, lambda u, v, p: shade(mix(base, band, 0.3 + 0.3 * math.sin(v * 20)), 0.92), out=M @ UP)
            if hollow:
                grid(mb, E, 4, 4, shade(base, 0.8), out=M @ -UP)


# ------------------------------------------------------------------ snails
def whorls(mb, R, H, S, turns, shrink, col, M=np.eye(3), c=(0, 0, 0), ex=1.0, ey=1.0, low=1.0, knobs=0, knob=0.0, ridges=0, ridge=0.0, mouth=PINK, per=22, n=12, lip=0.25, tilt=0.0, taper=0.0):
    """A coiled shell, apex up along Y, standing on its widest whorl (turn it with M). `shrink`: size of each whorl against the next.
    R: how far the last whorl's middle is from the axis, S: its half thickness, H: height of the apex, low: how far its foot is drawn out,
    taper: how much that foot closes round the axis."""
    c = np.array(c, dtype=float)
    N = int(turns * per)
    k = -math.log(shrink) / math.tau

    def at(th, ph, f=1.0, grow=0.0):
        g = math.exp(k * (th - math.tau * turns))
        s = S * g * f * (1 + grow)
        cp, sp = math.cos(ph), math.sin(ph)
        bump = 1.0
        if knobs:
            bump += knob * (0.5 + 0.5 * math.cos(th * knobs)) ** 2 * math.exp(-((ph - 0.95) / 0.5) ** 2) * f
        if ridges:
            bump += ridge * math.sin(ph * ridges)
        rad = (R * g + s * cp * ex * bump) * (1 - taper * max(0.0, -sp) ** 1.6)
        y = H * (1 - g) + s * sp * (ey if sp > 0 else ey * low) * bump
        return v3(math.cos(th) * rad, y, math.sin(th) * rad)
    rings = []
    for i in range(N + 1):
        th = math.tau * turns * i / N
        grow = lip * max(0.0, (i / N - 0.965) / 0.035) ** 1.5
        rings.append([(at(th, math.tau * j / n - math.pi, 1.0, grow), th, math.tau * j / n - math.pi) for j in range(n)])
    ids = [[mb.add(c + M @ p, UP, col(th / (math.tau * turns), th, ph), (-1, 0)) for p, th, ph in row] for row in rings]
    for i in range(N):
        for j in range(n):
            q = (ids[i][j], ids[i][(j + 1) % n], ids[i + 1][(j + 1) % n], ids[i + 1][j])
            mb.quad(*q)
    # the mouth: from the lip back into the shell, darker the deeper
    prev = ids[-1]
    end = math.tau * turns
    for d in range(1, 7):
        th = end - 0.16 * d
        f = 0.86 - 0.035 * d
        row = [mb.add(c + M @ at(th, math.tau * j / n - math.pi, f), UP, shade(mouth, 1.0 - 0.11 * d), (-1, 0)) for j in range(n)]
        for j in range(n):
            q = (prev[j], prev[(j + 1) % n], row[(j + 1) % n], row[j])
            mb.quad(*q)
        prev = row


def whelk(mb):
    """Knobbed whelk lying on its side, its rosy mouth turned up a little."""
    def col(t, th, ph):
        stripe = 0.5 + 0.5 * math.sin(th * 4.5 + 2.2 * math.sin(ph))
        return shade(mix(mix(CREAM, SHELL, 0.6), hexc('#b8764a'), stripe ** 2 * 0.62 + 0.14 * math.sin(ph * 5)), 0.9 + 0.12 * math.sin(ph))
    whorls(mb, 0.034, 0.115, 0.049, 4.4, 0.58, col, M=rot_y(0.4) @ rot_z(-1.32) @ rot_y(2.5), c=(-0.035, 0.05, 0), ey=1.05, low=1.75, taper=0.78, knobs=8, knob=0.3, mouth=hexc('#f2a48e'), per=48, n=20, lip=0.16)


def auger(mb):
    def col(t, th, ph):
        seam = max(0.0, 1 - abs(ph - 1.2) / 0.5)
        return shade(mix(hexc('#f3dfc0'), hexc('#a9683c'), 0.75 * max(0.0, math.sin(th * 7)) ** 2 * (1 if ph < 0.5 else 0.3) + 0.2 * seam), 0.97 - 0.25 * seam)
    whorls(mb, 0.0125, 0.235, 0.0175, 15, 0.865, col, M=rot_y(1.1) @ rot_z(-1.49) @ rot_y(2.2), c=(-0.1, 0.021, 0), ey=1.0, low=1.15, mouth=hexc('#e9cba6'), per=13, n=9, lip=0.2)


def moon(mb):
    def col(t, th, ph):
        return shade(mix(hexc('#e9c9a0'), mix(hexc('#8c94a8'), hexc('#a4673f'), min(1, t * 1.5)), max(0.0, 1.15 - t * 1.25) + 0.22 * max(0.0, math.sin(ph * 2 + 1)) ** 2), 1.0)
    whorls(mb, 0.026, 0.05, 0.047, 3.6, 0.42, col, M=rot_z(-0.5) @ rot_y(1.0), c=(0, 0.036, 0), ey=0.88, mouth=hexc('#7a4a34'), per=26, n=16, lip=0.1)


def turban(mb):
    """Banded top shell, sitting on its mouth."""
    def col(t, th, ph):
        fleck = fnoise(v3(math.cos(th) * 3, th * 0.6, math.sin(th) * 3 + ph), 2.2, 2)
        return shade(mix(mix(hexc('#4f7a68'), hexc('#d9d3bc'), 0.5 + 0.5 * math.sin(ph * 6)), hexc('#8b3f34'), min(1, max(0, fleck * 2.4))), 0.98)
    whorls(mb, 0.036, 0.082, 0.032, 4.6, 0.62, col, M=rot_z(0.16), c=(0, 0.025, 0), ey=0.95, ridges=6, ridge=0.05, mouth=hexc('#dfe6da'), per=24, n=20, lip=0.12)


def cone(mb):
    """Cone shell on its side: a low spire, a long narrow mouth and a net of brown tents."""
    M, c = rot_y(-0.7) @ rot_z(1.42), v3(0.07, 0.034, 0)
    prof = [(0.003, 0.158), (0.008, 0.152), (0.014, 0.147), (0.0225, 0.141), (0.031, 0.134), (0.0345, 0.127), (0.0335, 0.112), (0.029, 0.085), (0.0225, 0.055), (0.015, 0.025), (0.0085, 0.004), (0.004, -0.001)]
    pr = lambda v: (np.interp(v * 11, range(12), [p[0] for p in prof]), np.interp(v * 11, range(12), [p[1] for p in prof]))

    def P(u, v):
        r, y = pr(v)
        a = u * math.tau
        r *= 1 + 0.045 * (1 - (a / math.tau))                   # the outer lip stands a little off
        return c + M @ v3(math.cos(a) * r, y, math.sin(a) * r)

    def col(u, v, p):
        if v < 0.4:
            return shade(mix(CREAM, hexc('#a35f34'), 0.75 * (math.sin(u * math.tau * 9 + v * 40) > 0.1)), 0.96)
        band = 0.5 + 0.5 * math.sin(v * 24)
        tent = abs(((u * 15 + (int(v * 26) % 2) * 0.5) % 1.0) - 0.5) * 2 > (v * 26) % 1.0
        return mix(hexc('#f7e8d0'), hexc('#a4592c') if band > 0.35 else hexc('#6d351d'), 0.86 if tent else 0.05)
    grid(mb, P, 44, 30, col, wrap=True)
    slit = lambda u, v: c + M @ v3(math.cos(-0.02 - 0.12 * u) * (pr(0.45 + 0.52 * v)[0] * 1.03 + 0.0008), pr(0.45 + 0.52 * v)[1], math.sin(-0.02 - 0.12 * u) * (pr(0.45 + 0.52 * v)[0] * 1.03 + 0.0008))
    grid(mb, slit, 3, 12, lambda u, v, p: hexc('#d99a8c') if 0 < u < 1 else CREAM, out=M @ v3(1, 0, -0.1))


def cowrie(mb):
    rng = random.Random(4)
    spots = [(rng.uniform(-1.1, 1.1), rng.uniform(0, math.pi), rng.uniform(0.1, 0.2)) for _ in range(46)]

    def P(u, v):
        a, b = u * math.tau, v * math.pi / 2
        q = v3(math.cos(a) * math.sin(b) * (1 + 0.07 * math.cos(a)), math.cos(b) ** 0.92, math.sin(a) * math.sin(b))
        return q * v3(0.062, 0.041, 0.042) * (1 + 0.05 * v ** 10) + v3(0, 0.004, 0)

    def col(u, v, p):
        q = p / np.array((0.062, 0.041, 0.042))
        c = mix(hexc('#a8683c'), hexc('#e7c08c'), min(1, abs(q[2] - 0.12) * 1.1))
        if abs(q[2] - 0.12 - 0.05 * math.sin(q[0] * 5)) < 0.06:
            c = hexc('#f1d9b4')
        for x, a, r in spots:
            if (q[0] - x) ** 2 + (q[2] - math.cos(a)) ** 2 < r * r and q[1] > 0.25:
                c = mix(c, hexc('#fbeed6'), 0.8)
        return mix(c, hexc('#f4e3cf'), max(0.0, v - 0.84) / 0.16)
    grid(mb, P, 48, 18, col, out=UP, wrap=True)


# ------------------------------------------------------------------ sand dollar, urchin, starfish
def sand_dollar(mb):
    def P(u, v):
        a = u * math.tau
        r = 0.066 * v * (1 - 0.035 * max(0.0, math.cos(a * 5)) ** 6)
        return v3(math.cos(a) * r, 0.016 * (1 - v ** 2.4) ** 0.8 + 0.0035 * (1 - v ** 12) + petal(a, v) * 0.0011, math.sin(a) * r)

    def petal(a, v):
        d = abs((a * 5 / math.tau + 0.5) % 1.0 - 0.5) * math.tau / 5
        w = 0.26 * math.sin(math.pi * min(1.0, max(0.0, (v - 0.08) / 0.56))) ** 0.7
        x = d * (0.35 + v) / max(1e-3, w)
        return 1.0 if 0.6 < x < 1.0 and 0.08 < v < 0.64 else 0.0

    def col(u, v, p):
        a = u * math.tau
        d = abs((a * 5 / math.tau) % 1.0 - 0.5) * math.tau / 5
        c = shade(mix(hexc('#efe6d3'), hexc('#d6c7aa'), 0.5 + 0.5 * fnoise(p * 60, 1.0, 2)), 1.0)
        if petal(a, v):
            c = hexc('#a8957a')
        if d * v < 0.05 and 0.68 < v < 0.86:                    # the slits near the edge
            c = hexc('#7a6a54')
        return shade(c, 1 - 0.14 * v ** 6)
    grid(mb, P, 90, 14, col, out=UP, wrap=True)


def urchin(mb):
    """The bare case of a sea urchin: violet and green, in five double rows of beads."""
    def P(u, v):
        a, b = u * math.tau, 0.1 + v * 2.2
        r = 0.048 * math.sin(b) ** 0.9 * (1 + 0.02 * math.cos(a * 10))
        return v3(math.cos(a) * r, 0.026 + 0.03 * math.cos(b) - 0.004, math.sin(a) * r)
    grid(mb, P, 50, 14, lambda u, v, p: mix(hexc('#b58bb0'), hexc('#dfe3c4'), (0.5 + 0.5 * math.cos(u * math.tau * 5)) ** 1.5 * 0.9), wrap=True)
    for k in range(10):
        a = (k + 0.5) * math.tau / 10 + (0.12 if k % 2 else -0.12)
        for i in range(8):
            p = P((a / math.tau) % 1.0, 0.1 + 0.105 * i)
            bead(mb, p, norm(p - v3(0, 0.026, 0)), 0.0036 * math.sin(0.5 + i * 0.32), hexc('#f1e6ea'))
    soft(mb, v3(0, 0.0515, 0), (0.009, 0.0016, 0.009), hexc('#6a4a66'), e=(1, 1), seg=(10, 4))


def bead(mb, p, n, r, col, h=0.8, sides=8):
    """A little knob on a surface."""
    a = norm(np.cross(n, v3(0.3, 0.2, 0.9)))
    b = np.cross(n, a)
    top = mb.add(p + n * r * h, n, col, (-1, 0))
    ring = []
    for q, y, s in ((0.62, 0.72, 1.0), (1.0, -0.15, 0.82)):
        ring.append([mb.add(p + (a * math.cos(t) + b * math.sin(t)) * r * q + n * r * h * y, n, shade(col, s), (-1, 0)) for t in [math.tau * i / sides for i in range(sides)]])
    for i in range(sides):
        k = (i + 1) % sides
        mb.tri(top, ring[0][i], ring[0][k])
        mb.quad(ring[0][i], ring[1][i], ring[1][k], ring[0][k])


def star(mb, R, waist, H, c0, c1, knob_col, seed, rows=3, knobs=9, kr=0.0058, blunt=0.75, apart=0.3):
    """Five arms that taper to turned-up tips, each bent in its own way, set with rows of knobs."""
    rng = random.Random(seed)
    bend = [rng.uniform(-0.34, 0.34) for _ in range(5)]
    curl = [rng.uniform(0.0, 0.09) for _ in range(5)]
    long = [rng.uniform(0.9, 1.06) for _ in range(5)]

    def P(a, t):
        k = int((a / math.tau * 5 + 0.5) % 5)
        d = (a - k * math.tau / 5 + math.pi) % math.tau - math.pi         # angle from the arm's middle
        x = abs(d) / (math.pi / 5)
        edge = R * (waist + (long[k] - waist) * (1 - x ** blunt) ** 1.25)
        r = edge * t
        s = r / R
        y = H * math.sqrt(max(0.0, 1 - t ** 2.6)) * (1 - 0.62 * s) + curl[k] * R * max(0.0, s - 0.55) ** 2 * 3.2
        b = a + bend[k] * s * s
        return v3(math.cos(b) * r, y, math.sin(b) * r)
    # more samples towards the tips, where the outline turns
    angs = []
    for k in range(5):
        for q in (-1, -0.8, -0.6, -0.42, -0.27, -0.15, -0.06, 0.0, 0.06, 0.15, 0.27, 0.42, 0.6, 0.8):
            angs.append((k + q * 0.5) * math.tau / 5)
    m = len(angs)

    def col(u, v, p):
        s = math.hypot(p[0], p[2]) / R
        c = mix(c0, c1, min(1.0, 0.15 + 0.75 * s + 0.35 * fnoise(p * 26 + v3(seed, 0, 0), 1.0, 2)))
        return shade(c, (0.72 + 0.3 * min(1.0, p[1] / (H * 0.6))) * (1 + 0.1 * fnoise(p * 90, 1.0, 1)))
    tt = [0.0, 0.14, 0.3, 0.46, 0.62, 0.76, 0.88, 0.96, 1.0]
    grid(mb, lambda u, v: P(angs[int(round(u * m)) % m], tt[int(round(v * 8))]), m, 8, col, out=UP, wrap=True)
    for k in range(5):
        for i in range(1, knobs + 1):
            s = i / (knobs + 0.6)
            for row in range(-(rows // 2), rows // 2 + 1):
                if row and (i > knobs * 0.72 or (apart > 0.5 and i % 2)):
                    continue
                a = k * math.tau / 5 + row * apart * (0.5 / (0.35 + s)) * 0.6
                e = P(a, 1.0)
                er = math.hypot(e[0], e[2]) / R
                t = min(0.93, s / max(0.05, er) * long[k])
                p, q = P(a, t), P(a, min(0.98, t + 0.03))
                bead(mb, p, norm(UP + v3(p[0], 0, p[2]) * (0.9 if row else 0.3) / R), kr * (1.15 - 0.62 * s) * (1.0 if not row else 0.72), knob_col)
    bead(mb, P(0.0, 0.0), UP, kr * 1.1, knob_col)
    p = P(0.72, 0.24)
    soft(mb, p + v3(0, 0.0006, 0), (kr * 1.1, kr * 0.4, kr * 1.1), shade(c1, 1.25), e=(1, 1), seg=(8, 4))


def slim_star(mb, R, c0, c1, seed):
    """A blue star with long round fingers."""
    rng = random.Random(seed)
    for k in range(5):
        a, b, L = k * math.tau / 5 + rng.uniform(-0.12, 0.12), rng.uniform(-0.5, 0.5), rng.uniform(0.88, 1.06)
        pts, rad = [], []
        for i in range(11):
            s = i / 10
            q = a + b * s * s
            rr = R * 0.155 * (1 - 0.42 * s) * (1 if s < 0.93 else 0.62)
            pts.append(v3(math.cos(q) * R * L * s, rr * 0.72 + 0.012 * max(0, s - 0.6) * (k % 2), math.sin(q) * R * L * s))
            rad.append(rr)
        spot = lambda i, j, k=k: shade(mix(c0, c1, min(1, max(0, 0.45 + 1.5 * fnoise(v3(i * 0.7, j * 0.9, k * 5 + seed), 1.0, 2)))), 0.84 + 0.2 * (0.5 + 0.5 * math.cos(math.tau * j / 10)))
        tube(mb, pts, rad, 10, spot, [(0, 0)] * 11, start_normal=UP, squash=[(0.8, 1.0)] * 11)
    soft(mb, v3(0, R * 0.12, 0), (R * 0.2, R * 0.1, R * 0.2), c0, e=(1, 1), seg=(16, 8))


# ------------------------------------------------------------------ the wrack line
def ribbon(mb, pts, w, col, tw=0.0):
    """A strap of weed: two sides, crinkled edges."""
    n = len(pts)
    for s in (1,):                                               # it lies on the sand: nobody sees its underside
        prev = None
        for i, p in enumerate(pts):
            t = norm(pts[min(n - 1, i + 1)] - pts[max(0, i - 1)])
            a = tw * i
            side = norm(np.cross(UP, t)) * math.cos(a) + UP * math.sin(a) * 0.6
            ww = w * math.sin(math.pi * (0.12 + 0.86 * i / (n - 1))) ** 0.6
            y = 0.004 * math.sin(i * 2.1)
            nn = UP * s
            row = [mb.add(p + side * ww * q + UP * (y * q + 0.001 * s), nn, shade(col, (1.0 if q else 0.8) * (1 if s > 0 else 0.7)), (-1, 0)) for q in (-1, 0, 1)]
            if prev:
                for q in range(2):
                    f = (prev[q], prev[q + 1], row[q + 1], row[q])
                    mb.quad(*(f if s < 0 else f[::-1]))
            prev = row


def coral(mb, c, r, rng, col=hexc('#f3ece0')):
    """A bleached branch of staghorn coral, lying down."""
    def grow(p, d, L, rad, depth):
        pts = [p, p + d * L * 0.5 + v3(0, 0.05 * L, 0), p + d * L]
        tube(mb, pts, [rad, rad * 0.86, rad * 0.62], 7, [shade(col, 0.86), col, shade(col, 1.03)], [(0, 0)] * 3)
        if depth:
            for s in (-1, 1):
                grow(pts[1] + (pts[2] - pts[1]) * rng.uniform(0, 0.8), norm(d + np.cross(UP, d) * s * rng.uniform(0.5, 1.0) + UP * rng.uniform(-0.05, 0.4)), L * rng.uniform(0.5, 0.75), rad * 0.78, depth - 1)
    a = rng.uniform(0, 6.28)
    grow(np.array(c, dtype=float) + v3(0, r * 0.13, 0), v3(math.cos(a), 0.04, math.sin(a)), r, r * 0.13, 2)


def wrack(emit, name, seed, length, n):
    """A tangle of dried weed along X, with what got caught in it: twigs, coral, a piece of sea glass, a few small shells."""
    rng = random.Random(seed)
    m = MB()
    browns = [hexc(h) for h in ('#5b4a2a', '#6f5a30', '#4a4026', '#7d6a3a', '#5f5a32')]
    for k in range(n):
        x, z = rng.gauss(0, length * 0.24), rng.gauss(0, 0.055)
        a = rng.gauss(0, 0.5) + (math.pi if rng.random() < 0.5 else 0)
        p = v3(x, 0.006 + 0.028 * rng.random() * math.exp(-(x / length * 2.4) ** 2), z)
        pts, turn = [p], rng.gauss(0, 0.12)
        for i in range(13):
            turn = 0.75 * turn + rng.gauss(0, 0.14)
            a += turn
            q = pts[-1] + v3(math.cos(a), 0, math.sin(a) * 0.8) * rng.uniform(0.026, 0.04)
            q[1] = max(0.004, p[1] + 0.012 * math.sin(i * 0.8 + k) * (1 - i / 16) - 0.0016 * i)
            pts.append(q)
        c = browns[rng.randrange(5)]
        ribbon(m, pts, rng.choice((0.0035, 0.005, 0.008, 0.014)), c, tw=rng.uniform(-0.12, 0.12))
        if k % 3 == 0:
            for i in (4, 8, 12):                                # air bladders
                soft(m, pts[i] + v3(0, 0.006, 0), (0.012, 0.008, 0.008), shade(mix(c, hexc('#b8a050'), 0.5), 1.1), e=(1, 1), seg=(8, 5), M=rot_y(rng.uniform(0, 3)))
    for k in range(4):                                          # twigs
        a, x = rng.gauss(0, 0.5), rng.gauss(0, length * 0.22)
        d = v3(math.cos(a), 0.06, math.sin(a))
        p = v3(x, 0.02, rng.gauss(0, 0.05))
        L = rng.uniform(0.09, 0.2)
        tube(m, [p - d * L, p + v3(0, 0.008, 0.006), p + d * L], [0.0035, 0.006, 0.0025], 6, [hexc('#a89a86'), hexc('#bcae99'), hexc('#a89a86')], [(0, 0)] * 3)
    coral(m, (rng.uniform(-0.2, 0.2), 0.006, 0.1), 0.085, rng)
    for k, col in enumerate((hexc('#6fbfa8'), hexc('#a9d3dc'), hexc('#8a6a3a'))):       # sea glass
        soft(m, v3(rng.gauss(0, length * 0.25), 0.007, rng.gauss(0, 0.12)), (0.014, 0.0055, 0.0105), col, e=(0.75, 0.8), seg=(9, 5), M=rot_y(k * 1.3))
    for k in range(5):
        valve(m, rng.uniform(0.014, 0.024), [CREAM, PINK, SHELL][k % 3], [TAN, hexc('#c97f6c')][k % 2], M=rot_y(rng.uniform(0, 6.3)), c=(rng.gauss(0, length * 0.26), 0.002, rng.gauss(0, 0.13)), ribs=5, ears=False, seed=k)
    emit(name, 'solid', 0, m, **SMOOTH)


# ------------------------------------------------------------------ driftwood
def limb(mb, pts, r0, r1, seed, sides=14, steps=6, twist=1.6, flute=0.2, pale=(0.8, 0.87, 0.96), broken=True):
    """Wood the sea has worked on: fluted and twisted along its grain, thicker at the knots, the end broken into splinters."""
    P = [np.array(p, dtype=float) for p in pts]
    fine = []
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
        for t in np.linspace(0, 1, steps, endpoint=False):
            fine.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    fine.append(P[-1])
    n = len(fine)
    rad = [(r0 + (r1 - r0) * i / (n - 1)) * (1 + 0.1 * fnoise(v3(i * 0.35, seed, 0), 1.0, 2)) for i in range(n)]
    at = len(mb.v)
    tube(mb, fine, rad, sides, lambda i, j: shade(pale, min(1.0, 0.84 + 0.36 * fnoise(v3(j * 0.9, i * 0.16, seed), 1.0, 2) + 0.05)), [(0, 0)] * n)
    for i in range(n):
        for j in range(sides):
            q = np.array(mb.v[at + i * sides + j])
            a = math.tau * j / sides + twist * i / n
            f = 1 + flute * (0.6 * math.sin(a * 3 + seed) + 0.5 * math.sin(a * 5 + seed * 2.3 + i * 0.12) + 0.5 * fnoise(v3(math.cos(a) * 2, i * 0.22, math.sin(a) * 2 + seed), 1.0, 2))
            if broken and i >= n - 1:
                f *= 0.72
                q = q + norm(fine[-1] - fine[-2]) * rad[-1] * (0.9 * abs(math.sin(j * 2.4 + seed)))
            mb.v[at + i * sides + j] = tuple(fine[i] + (q - fine[i]) * f if i < n - 1 else q)
    # the near end closed as well
    e = -norm(fine[1] - fine[0])
    ga, gl = mb.g[at]
    hub = mb.add(fine[0] + e * rad[0] * 0.3, e, shade(pale, 0.8), (-1, 0), (0, 0), (ga + rad[0], gl))
    for j in range(sides):
        mb.tri(at + (j + 1) % sides, at + j, hub)
    return fine, rad


def driftwood(emit):
    w = MB()                                                    # A: a long limb with its side branches worn to stumps
    f, r = limb(w, [(-1.5, 0.1, 0.12), (-0.8, 0.13, -0.02), (0.0, 0.12, 0.04), (0.8, 0.16, -0.06), (1.45, 0.3, 0.08), (1.8, 0.52, 0.2)], 0.125, 0.045, 3)
    limb(w, [(0.62, 0.2, -0.05), (0.86, 0.38, -0.24), (0.98, 0.62, -0.34)], 0.062, 0.02, 5, sides=10, steps=4)
    limb(w, [(-0.5, 0.14, 0.0), (-0.36, 0.1, 0.3), (-0.12, 0.06, 0.52)], 0.055, 0.022, 8, sides=10, steps=4)
    limb(w, [(-0.95, 0.18, 0.0), (-1.08, 0.31, -0.1), (-1.12, 0.38, -0.16)], 0.045, 0.026, 9, sides=9, steps=3)
    limb(w, [(1.25, 0.26, 0.03), (1.5, 0.24, 0.26), (1.72, 0.14, 0.44), (1.8, 0.05, 0.6)], 0.045, 0.014, 12, sides=9, steps=4)
    emit('driftA', 'tri-wood', 0, w, custom_normals=False, sharp_angle=50)
    w = MB()                                                    # B: a root thrown up by a storm
    limb(w, [(1.35, 0.13, 0.05), (0.7, 0.17, 0.0), (0.12, 0.26, 0.0), (-0.12, 0.3, 0.0)], 0.12, 0.2, 21, steps=7, sides=16)
    rng = random.Random(5)
    for k in range(9):
        a = math.tau * k / 9 + rng.uniform(-0.2, 0.2)
        L = rng.uniform(0.38, 0.66) * (0.72 if math.sin(a) < -0.3 else 1.0)
        d = v3(-0.34, math.sin(a), math.cos(a))
        p = [v3(0.05, 0.29, 0) + d * 0.09]
        for i in range(1, 5):
            s = i / 4
            q = v3(-0.02 - 0.26 * s + 0.08 * math.sin(k * 2 + i), 0.29, 0) + v3(0, math.sin(a + 0.3 * s * math.sin(k)), math.cos(a + 0.3 * s * math.sin(k))) * (0.1 + L * s)
            q[1] = max(0.035, q[1])
            p.append(q)
        fine, rad = limb(w, p, 0.085, 0.014, 30 + k, sides=9, steps=4, flute=0.2)
        m = len(fine) // 2
        limb(w, [fine[m], fine[m] + v3(-0.1, 0.05, 0.09 * (-1) ** k), fine[m] + v3(-0.16, max(-fine[m][1] + 0.03, 0.12 * math.sin(a)), 0.2 * (-1) ** k)], rad[m] * 0.6, 0.008, 50 + k, sides=7, steps=3)
    emit('driftB', 'tri-wood', 0, w, custom_normals=False, sharp_angle=50)
    w = MB()                                                    # C: three sticks lying across each other
    limb(w, [(-0.8, 0.05, -0.1), (-0.2, 0.06, 0.05), (0.45, 0.055, 0.0), (0.95, 0.09, 0.14)], 0.055, 0.03, 61, sides=11)
    limb(w, [(-0.35, 0.04, 0.42), (-0.05, 0.12, 0.05), (0.2, 0.16, -0.22), (0.36, 0.13, -0.5)], 0.036, 0.018, 63, sides=9)
    limb(w, [(0.5, 0.03, -0.3), (0.62, 0.05, 0.05), (0.6, 0.04, 0.42)], 0.03, 0.016, 65, sides=8)
    emit('driftC', 'tri-wood', 0, w, custom_normals=False, sharp_angle=50)


def build_shells(emit):
    def one(name, fn):
        m = MB()
        fn(m)
        emit(name, 'solid', 0, m, **SMOOTH)
    one('shellFan', lambda m: valve(m, 0.078, hexc('#f3d3bd'), hexc('#cf6f54')))
    one('shellFanB', lambda m: valve(m, 0.062, hexc('#fbf1e0'), hexc('#d9a45e'), seed=4, ribs=15))

    def bowl(m):
        valve(m, 0.074, hexc('#ead2bc'), hexc('#a9605a'), hollow=True, inner=hexc('#fbe9e2'), M=rot_z(0.1), c=(0, 0.002, 0), seed=7)
    one('shellBowl', bowl)
    one('shellWhelk', whelk)
    one('shellAuger', auger)
    one('shellMoon', moon)
    one('shellTurban', turban)
    one('shellCone', cone)
    one('shellCowrie', cowrie)
    one('sandDollar', sand_dollar)
    one('urchinCase', urchin)
    one('coralBit', lambda m: coral(m, (-0.04, 0, 0), 0.13, random.Random(9)))
    one('starOrange', lambda m: star(m, 0.15, 0.33, 0.034, hexc('#f0924a'), hexc('#cf4a26'), hexc('#fbe0bd'), 3))
    one('starRed', lambda m: star(m, 0.125, 0.46, 0.042, hexc('#f1dfc4'), hexc('#c9a98a'), hexc('#a8322a'), 8, rows=3, knobs=6, kr=0.0095, blunt=0.9, apart=0.62))
    one('starBlue', lambda m: slim_star(m, 0.15, hexc('#2f6fd0'), hexc('#1f3f94'), 6))
    wrack(emit, 'wrackA', 3, 1.5, 84)
    wrack(emit, 'wrackB', 14, 1.0, 54)
    driftwood(emit)
