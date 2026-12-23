"""The hot spring terraces on the north-east slope: public/models/springs.glb and src/world/springs/shape.json.

Travertine grows where hot water runs over an edge and cools, so everything here follows from the pools listed in
src/world/springs/plan.json: each builds itself a rim that water hangs draperies from, small shells cling below the rims, and
the ground between them is combed into tiny steps. It is all one distance function (see stone.py), laid on the island's own
ground (public/data/height.bin), so nothing stands in the air and no two stones cut through each other.

Run:  python tools/blender/build_springs.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/springs.glb
      ... build_springs.py /tmp/x.glb coarse        quicker, for a first look
"""
import json
import math
import multiprocessing
import os
import sys
import time


for k in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS'):
    os.environ.setdefault(k, '1')
import numpy as np  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from kit import MB, export_glb, reset_scene  # noqa: E402

reset_scene()
from stone import EYE, fbm, grad, smax, smin, thin, value  # noqa: E402

ROOT = os.path.join(HERE, '..', '..')
PLAN = json.load(open(os.path.join(ROOT, 'src', 'world', 'springs', 'plan.json')))
META = json.load(open(os.path.join(ROOT, 'public', 'data', 'world.json')))
N, SIZE = META['n'], META['size']
CELL, HALF = SIZE / (N - 1), SIZE / 2
LAND = np.fromfile(os.path.join(ROOT, 'public', 'data', 'height.bin'), '<u2').reshape(N, N) / 65535 * (META['hMax'] - META['hMin']) + META['hMin']
# The finished ground round the place (paths and paved places dug in, but not yet cut for the stone), read out of the game:
# empty `cut` in shape.json, start the game and take world.terrainAt at the corners i0.., j0..; `way`: x, z, y, half width of the path.
SITE = json.load(open(os.path.join(HERE, 'springs_site.json')))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'public', 'models', 'springs.glb')
COARSE = 'coarse' in sys.argv
STEP = 0.11 if COARSE else 0.065
TRIS = (60000, 12000) if COARSE else (150000, 26000)
LIP = 0.05                                       # the rim stands this far over the water


def land(x, z, h=None):
    """The ground as it is drawn: two flat triangles to a square."""
    h = LAND if h is None else h
    fx, fz = (x + HALF) / CELL, (z + HALF) / CELL
    i, j = fx.astype(int), fz.astype(int)
    u, v = fx - i, fz - j
    a, b, c, d = h[j, i], h[j, i + 1], h[j + 1, i], h[j + 1, i + 1]
    return np.where(u + v <= 1, a + (b - a) * u + (c - a) * v, d + (c - d) * (1 - u) + (b - d) * (1 - v))


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def flat(x, z, scale, off=0.0):
    return value(np.stack([x * scale + off, np.full_like(x, off * 1.7 + 3.1), z * scale - off], 1))


# the ground with its corners taken off, on a fine grid over the place
X0, X1, Z0, Z1, G = 292.0, 356.0, -220.0, -190.0, 0.25
_gx, _gz = np.arange(X0, X1 + G, G), np.arange(Z0, Z1 + G, G)
_raw = land(*[a.ravel() for a in np.meshgrid(_gx, _gz)]).reshape(len(_gz), len(_gx))


def blur(a, s):
    r = int(s * 3)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2)
    k /= k.sum()
    a = np.pad(a, r, 'edge')
    a = np.apply_along_axis(lambda m: np.convolve(m, k, 'valid'), 0, a)
    return np.apply_along_axis(lambda m: np.convolve(m, k, 'valid'), 1, a)


_smooth = blur(_raw, 1.1 / G)


def grid(a, x, z):
    fx, fz = np.clip((x - X0) / G, 0, len(_gx) - 1.001), np.clip((z - Z0) / G, 0, len(_gz) - 1.001)
    i, j = fx.astype(int), fz.astype(int)
    u, v = fx - i, fz - j
    return (a[j, i] * (1 - u) + a[j, i + 1] * u) * (1 - v) + (a[j + 1, i] * (1 - u) + a[j + 1, i + 1] * u) * v


class Basin:
    def __init__(self, o, seed, small=False):
        self.__dict__.update(o)
        self.small, self.seed, self.mound = small, seed, False
        rng = np.random.default_rng(seed)
        self.k = [(2, 0.13), (3, 0.085), (5, 0.035)] if not small else [(2, 0.16), (3, 0.05)]
        self.ph = rng.uniform(0, 6.28, 6)
        self.n = max(3, round(2 * math.pi * self.r / (0.95 if not small else 0.42)))
        self.lip, self.bay = (0.2 if not small else 0.075), 1.0
        self.off = rng.uniform(0, 40)
        self.reach = self.r * 1.25 + (1.25 if not small else 0.4)

    def polar(self, x, z):
        dx, dz = x - self.x, z - self.z
        return np.hypot(dx, dz), np.arctan2(dz, dx)

    def rim(self, a):
        """Radius of the rim's outer edge: a wandering round with small bays, cusps pointing inwards."""
        s = np.ones_like(a)
        for (k, m), p in zip(self.k, self.ph):
            s = s + m * np.cos(k * a + p)
        w = a + 0.5 * np.sin(2 * a + self.ph[3]) / self.n
        return self.r * s + self.bay * (0.12 if not self.small else 0.05) * (np.abs(np.sin(self.n * w / 2 + self.ph[4])) - 0.6)

    def edge(self, x, z):
        r, a = self.polar(x, z)
        return (r - self.rim(a)) * 0.94, a

    def body(self, x, y, z, e, a):
        d = self.y + LIP - y + 0.025 * np.sin(a * self.n * 0.5 + self.ph[5])           # metres below the rim
        s = a * self.r
        q = np.stack([s * 0.9 + self.off, d * 0.35 + self.off, np.zeros_like(s)], 1)
        folds = value(q)                                                                # the drapery sways as it hangs
        size = 1.0 if not self.small else 0.45
        # a big pool stands on what it has built, a shell only clings to the wall behind it and tapers away underneath
        if self.mound:                                                                  # a low cone that has built itself up round a spout
            return smax(e - 0.06 * step(-0.02, 0.12, d) - 1.15 * np.clip(d, 0, 1.4) ** 1.15 - 0.05 * folds * step(0.1, 0.5, d), (-d) * 0.95, 0.06) * 0.72
        out = 0.15 * size * step(-0.02, 0.2 * size, d) + (0.11 * np.clip(d, 0, 6) if not self.small else -1.75 * np.clip(d - 0.1, 0, 3) ** 1.05) + 0.13 * size * value(np.stack([s * 0.55 + self.off, d * 0.6, np.full_like(s, self.off)], 1)) * step(0.1, 0.6, d)
        cord = np.abs(np.sin(math.pi * s / (0.42 * size ** 0.5) + 2.2 * folds))
        out = out + 0.075 * size * (cord - 0.45) * step(0.02, 0.35 * size, d)
        # a hollow under the lip, with drops of stone hanging down before it
        hang = 0.5 + 0.5 * value(np.stack([s * 5.5 / size ** 0.5 + self.off, np.full_like(s, self.off), np.zeros_like(s)], 1))
        out = out - 0.2 * size * step(0.12 * size + 0.42 * size * hang, 0.3 * size + 0.55 * size * hang, d) * (1 - step(0.9, 1.7, d))
        return smax(e - out, (-d) * 0.95, 0.09 * (1 if not self.small else 0.5))

    def bowl(self, y, e, a):
        """Negative in the hollow of the pool."""
        t = -e - self.lip - 0.05 * self.bay * np.sin(a * self.n + self.ph[2])
        if self.small:
            f = self.y + LIP - self.deep * step(0, 0.22, t)
        else:                                                                          # a ledge to sit on, then the floor
            f = self.y + LIP - min(0.55, self.deep) * np.clip(t / 0.5, 0, 1) ** 0.8 - max(0.0, self.deep - 0.5) * step(0.75, 1.75, t)
        f = np.where(t < 0, self.y + LIP - 3.2 * t, f)
        return (f - y) * 0.72


BIG = [Basin(b, 100 + i) for i, b in enumerate(PLAN['basins'])]
E = PLAN['egg']
EGG = Basin({'id': 'egg', 'x': E['x'], 'z': E['z'], 'r': E['r'] + 0.2, 'y': E['y'], 'deep': 1.1, 'heat': 1.0}, 71, True)
EGG.lip, EGG.n, EGG.bay, EGG.mound, EGG.reach = 0.17, 5, 0.3, True, 2.6


def apart(x, z):
    """How far a place is from the nearest pool, metres."""
    d = np.full_like(x, 99.0)
    for b in [*BIG, EGG]:
        d = np.minimum(d, b.edge(x, z)[0])
    return d


def small_shells():
    """Little shells that cling to the draperies below the big rims, each fed by the drip of the one above."""
    rng, made = np.random.default_rng(5), []
    for b in BIG:
        for _ in range(26):
            a, drop = rng.uniform(-1.9, 1.9), rng.uniform(0.35, 1.5)
            r = rng.uniform(0.38, 0.95) * (1 if b.r > 2 else 0.85)
            ex = float(b.rim(np.array([a]))[0]) + 0.1 * drop + r * rng.uniform(-0.1, 0.3)
            x, z, y = b.x + math.cos(a) * ex, b.z + math.sin(a) * ex, b.y - drop
            p = np.array([x]), np.array([z])
            if y - 0.05 < grid(_smooth, *p)[0] + 0.12:
                continue
            if any(o is not b and (y < o.y + 0.25) and o.edge(*p)[0][0] < r * 0.55 for o in BIG):          # not down in a pool
                continue
            if any(o is not b and y < o.y + 3 and o.y > y and o.edge(*p)[0][0] < 0.2 for o in BIG):          # nor inside a neighbour
                continue
            if any(math.hypot(o.x - x, o.z - z) < (o.r + r) * 0.8 and abs(o.y - y) < 0.55 for o in made):
                continue
            made.append(Basin({'id': 's', 'x': x, 'z': z, 'r': r, 'y': y, 'deep': 0.17, 'heat': b.heat * 0.9}, 1000 + len(made), True))
            if sum(1 for o in made if math.hypot(o.x - b.x, o.z - b.z) < b.r * 1.6) >= 3:
                break
    return made


def ledges():
    """Pools of middling size half way down the high fronts, so that the water comes down in more and smaller steps."""
    rng, made = np.random.default_rng(11), []
    for b in BIG[1:]:
        for _ in range(60):
            a, r, drop = rng.uniform(-1.5, 1.5), rng.uniform(0.85, 1.4), rng.uniform(0.55, 1.2)
            ex = float(b.rim(np.array([a]))[0]) + r * rng.uniform(0.3, 0.62)
            x, z, y = b.x + math.cos(a) * ex, b.z + math.sin(a) * ex, b.y - drop
            p = np.array([x]), np.array([z])
            if y < grid(_smooth, *p)[0] + 0.35 or any(o is not b and o.edge(*p)[0][0] < r * (0.95 if y > o.y else 0.6) and o.y > y - 0.5 for o in BIG):
                continue
            if any(math.hypot(o.x - x, o.z - z) < o.r + r + 0.1 for o in made):
                continue
            made.append(Basin({'id': 'm', 'x': x, 'z': z, 'r': r, 'y': y, 'deep': 0.45, 'heat': b.heat * 0.95}, 400 + len(made)))
            made[-1].lip = 0.14
            if sum(1 for o in made if math.hypot(o.x - b.x, o.z - b.z) < b.r + 1.6) >= 2:
                break
    return made


HALF_WAY = ledges()
BIG += HALF_WAY
SMALL = small_shells()
ORDER = sorted([*BIG, *SMALL, EGG], key=lambda b: b.y)


def crust(x, z):
    """The lime skin between and just round the pools, on the smoothed slope; and how far the nearest pool is."""
    d = apart(x, z)
    # between the source and the hole for the eggs the stone is one
    t = np.clip(((x - BIG[0].x) * (EGG.x - BIG[0].x) + (z - BIG[0].z) * (EGG.z - BIG[0].z)) / ((EGG.x - BIG[0].x) ** 2 + (EGG.z - BIG[0].z) ** 2), 0, 1)
    d = np.minimum(d, np.hypot(x - BIG[0].x - t * (EGG.x - BIG[0].x), z - BIG[0].z - t * (EGG.z - BIG[0].z)) - 1.1)
    g = grid(_smooth, x, z)
    # tiny steps along the slope, their fronts wandering in and out
    H = 0.34
    q = (g + 0.22 * flat(x, z, 0.8, 21) + 0.1 * flat(x, z, 2.2, 33)) / H
    f = q - np.floor(q)
    g = np.maximum(g, land(x, z) - 0.02) + 0.14 + H * (step(0.55, 1.0, f) - f) * 0.62 + 0.035 * np.exp(-((f - 0.97) / 0.07) ** 2)
    return g, d


# ------------------------------------------------------------------ how it ends in the slope
# Round the pools the old lime has broken up: blocks that lie close together first, then single ones that sink into the
# grass. They are made on the ground the game really has there, so that stone and earth meet in the open, without a seam.
FINE = 0.05
_fx, _fz = np.arange(X0, X1 + FINE, FINE), np.arange(Z0, Z1 + FINE, FINE)
FX, FZ = [a.ravel() for a in np.meshgrid(_fx, _fz)]
SITED = LAND.copy()
SITED[SITE['j0']:SITE['j0'] + SITE['h'], SITE['i0']:SITE['i0'] + SITE['w']] = np.array(SITE['y']).reshape(SITE['h'], SITE['w'])


def kept_free():
    """Metres to what people have laid: the path, the forecourt, the look-out."""
    q = np.minimum(np.hypot(FX - 353.2, FZ + 199.6) - 3.3, np.hypot(FX - 299.6, FZ + 196.8) - 2.7)
    W = SITE['way']
    for (ax, az, _, h), (bx, bz, _, _) in zip(W, W[1:]):
        t = np.clip(((FX - ax) * (bx - ax) + (FZ - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1)
        q = np.minimum(q, np.hypot(FX - ax - t * (bx - ax), FZ - az - t * (bz - az)) - h)
    return q


def fine(a, x, z):
    fx, fz = np.clip((x - X0) / FINE, 0, len(_fx) - 1.001), np.clip((z - Z0) / FINE, 0, len(_fz) - 1.001)
    i, j = fx.astype(int), fz.astype(int)
    u, v = fx - i, fz - j
    return (a[j, i] * (1 - u) + a[j, i + 1] * u) * (1 - v) + (a[j + 1, i] * (1 - u) + a[j + 1, i + 1] * u) * v


CRUST, APART = [a.reshape(len(_fz), len(_fx)) for a in crust(FX, FZ)]
TOP, TONE = CRUST, np.zeros_like(CRUST)
FREE = kept_free().reshape(CRUST.shape)


def ground(x, z):
    return fine(TOP, x, z), fine(APART, x, z)


def blocks():
    """Height of the broken crust over the whole place, and a tone for every block."""
    CELLS, x, z = 0.95, FX, FZ
    i0, j0 = np.floor(x / CELLS).astype(int), np.floor(z / CELLS).astype(int)
    rnd = lambda i, j, k: np.modf(np.abs(np.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453))[0]
    bend = 0.16 * flat(x, z, 1.7, 5), 0.16 * flat(x, z, 1.7, 15)
    f1, f2 = np.full(len(x), 9.0), np.full(len(x), 9.0)
    ci, cj = np.zeros(len(x), int), np.zeros(len(x), int)
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            i, j = i0 + di, j0 + dj
            d = np.hypot((i + 0.12 + 0.76 * rnd(i, j, 1)) * CELLS - x - bend[0], (j + 0.12 + 0.76 * rnd(i, j, 2)) * CELLS - z - bend[1])
            near = d < f1
            f2 = np.where(near, f1, np.minimum(f2, d))
            ci, cj = np.where(near, i, ci), np.where(near, j, cj)
            f1 = np.where(near, d, f1)
    b = (f2 - f1) / 2
    cx, cz = (ci + 0.12 + 0.76 * rnd(ci, cj, 1)) * CELLS, (cj + 0.12 + 0.76 * rnd(ci, cj, 2)) * CELLS
    dc, free = fine(APART, cx, cz), fine(FREE, cx, cz)
    r1, r2, r3 = rnd(ci, cj, 3), rnd(ci, cj, 4), rnd(ci, cj, 5)
    e = 0.35
    at = land(cx, cz, SITED)
    sx, sz = (land(cx + e, cz, SITED) - land(cx - e, cz, SITED)) / (2 * e), (land(cx, cz + e, SITED) - land(cx, cz - e, SITED)) / (2 * e)
    rise = 0.33 - 0.17 * np.maximum(dc - 0.5, 0) + 0.26 * (r1 - 0.5)
    gone = ((dc > 1.15) & (r2 < 0.42)) | ((dc > 2.0) & (r2 < 0.72)) | (dc > 3.0) | (free < 0.42)
    # a block keeps some of the lean of the slope and has one of its own
    top = at + rise + (sx * 0.8 + 0.22 * (r3 - 0.5)) * (x - cx) + (sz * 0.8 + 0.22 * (r2 - 0.5)) * (z - cz) + 0.045 * flat(x, z, 2.3, 41) + 0.02 * flat(x, z, 6.0, 43)
    loose = step(0.5, 1.6, dc)
    top -= (0.16 + 0.5 * loose) * (1 - step(0.015, 0.1 + 0.05 * loose, b)) + 0.09 * (1 - step(0.0, 0.34, b))
    soil = land(x, z, SITED)
    top = np.where(gone, soil - 0.6, np.maximum(top, soil - 0.6))
    w = step(0.3, 0.75, fine(APART, x, z) + 0.22 * flat(x, z, 0.9, 51))
    top = fine(CRUST, x, z) * (1 - w) + top * w
    keep = step(0.12, 0.42, fine(FREE, x, z))
    top = np.minimum(top, soil + 1.2) * (1 - keep) * 0 + np.where(keep < 1, np.minimum(top, soil - 0.5 + (top - soil + 0.5) * keep), top)
    return top.reshape(CRUST.shape), ((r1 * 0.6 + r3 * 0.4 - 0.5) * w).reshape(CRUST.shape)


LIGHTS = []


def sdf(p):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    g, _ = ground(x, z)
    d = (y - g) * 0.7
    for b in ORDER:
        m = np.hypot(x - b.x, z - b.z) < b.reach
        if not m.any():
            continue
        X, Y, Z = x[m], y[m], z[m]
        e, a = b.edge(X, Z)
        k = 0.12 if not b.small else 0.06
        v = smin(d[m], b.body(X, Y, Z, e, a), k)
        d[m] = smax(v, -b.bowl(Y, e, a), 0.055 if not b.small else 0.03)
    # the lime has grown up round the feet of the little lanterns
    for lx, ly, lz, _ in LIGHTS:
        m = np.hypot(x - lx, z - lz) < 0.6
        if m.any():
            r = np.hypot(x[m] - lx, z[m] - lz)
            d[m] = smin(d[m], smax(r - 0.15 - 0.3 * np.clip(ly - y[m], 0, 0.5), np.maximum(y[m] - ly, ly - 0.45 - y[m]), 0.04), 0.09)
    return d + 0.011 * fbm(p, 2.6, 2, 5.0) + 0.006 * value(p * 9.0)


# ------------------------------------------------------------------ meshing, a slab at a time
def run_slab(at):
    return SLAB(at)


def shell():
    """The whole surface as one net. A corner of it belongs to a cell of the raster, so slabs fit together by themselves."""
    lo = np.array([X0 + 2, 0.0, Z0 + 1.5])
    nx, nz = int((X1 - X0 - 4) / STEP), int((Z1 - Z0 - 3) / STEP)
    W = 64
    code = lambda i, j, k: (i * 4096 + k) * 4096 + j

    def slab(at):
            i0, k0 = at
            keys, pts, quads = [], [], []
            i1, k1 = min(nx, i0 + W), min(nz, k0 + W)
            gx, gz = np.meshgrid(lo[0] + np.arange(i0 - 1, i1 + 2, 4) * STEP, lo[2] + np.arange(k0 - 1, k1 + 2, 4) * STEP, indexing='ij')
            if apart(gx.ravel(), gz.ravel()).min() > 3.6:
                return None
            h = grid(_smooth, gx.ravel(), gz.ravel())
            near = [b for b in ORDER if gx.min() - b.reach < b.x < gx.max() + b.reach and gz.min() - b.reach < b.z < gz.max() + b.reach]
            y0 = min([h.min() - 1.2] + [b.y - b.deep - 0.3 for b in near])
            y1 = max([h.max() + 0.7] + [b.y + 0.4 for b in near])
            j0, j1 = int(y0 / STEP), int(y1 / STEP) + 2
            I, J, K = np.arange(i0 - 1, i1 + 2), np.arange(j0, j1 + 1), np.arange(k0 - 1, k1 + 2)
            D = np.empty((len(I), len(J), len(K)), np.float32)
            P = np.stack(np.meshgrid(lo[0] + I * STEP, J * STEP, lo[2] + K * STEP, indexing='ij'), -1)
            # a rough pass first, the true one only near the surface
            c = P[2::4, 2::4, 2::4]
            rough = sdf(c.reshape(-1, 3)).reshape(c.shape[:3])
            big = np.repeat(np.repeat(np.repeat(rough, 4, 0), 4, 1), 4, 2)
            pad = [(0, max(0, D.shape[a] - big.shape[a])) for a in range(3)]
            big = np.pad(big, pad, 'edge')[:D.shape[0], :D.shape[1], :D.shape[2]]
            D[:] = big
            on = np.abs(big) < STEP * 6
            D[on] = sdf(P[on])
            S = D < 0
            n = D.shape
            acc, cnt = np.zeros((n[0] - 1, n[1] - 1, n[2] - 1, 3), np.float32), np.zeros((n[0] - 1, n[1] - 1, n[2] - 1), np.int8)
            for ax in range(3):
                o1, o2 = (ax + 1) % 3, (ax + 2) % 3
                sl = lambda a, b, c: tuple(slice(v, n[q] - 1 + v) for q, v in enumerate((a, b, c)))
                for u in (0, 1):
                    for v in (0, 1):
                        at = [0, 0, 0]; at[o1], at[o2] = u, v
                        bt = list(at); bt[ax] = 1
                        da, db = D[sl(*at)], D[sl(*bt)]
                        m = (da < 0) != (db < 0)
                        t = np.where(m, da / np.where(m, da - db, 1), 0)
                        acc[..., ax] += t
                        acc[..., o1] += m * u
                        acc[..., o2] += m * v
                        cnt += m
            use = np.argwhere(cnt > 0)
            keys.append(code(use[:, 0] + i0 - 1 + 8, use[:, 1] + j0, use[:, 2] + k0 - 1 + 8))
            org = np.array([lo[0] + (i0 - 1) * STEP, j0 * STEP, lo[2] + (k0 - 1) * STEP])
            pts.append(org + (use + acc[cnt > 0] / cnt[cnt > 0][:, None]) * STEP)
            for ax in range(3):
                o1, o2 = (ax + 1) % 3, (ax + 2) % 3
                s0, s1 = np.take(S, range(n[ax] - 1), ax), np.take(S, range(1, n[ax]), ax)
                e = np.argwhere(s0 != s1)
                own = np.ones(len(e), bool)
                for q, (a, b) in enumerate(((1, i1 - i0 + 1), (1, len(J) - 1), (1, k1 - k0 + 1))):      # every edge belongs to one slab
                    own &= (e[:, q] >= a) & (e[:, q] < b)
                e = e[own]
                flip = s0[e[:, 0], e[:, 1], e[:, 2]]
                d1, d2 = EYE[o1].astype(int), EYE[o2].astype(int)
                g = lambda o: (lambda c: code(c[:, 0] + i0 - 1 + 8, c[:, 1] + j0, c[:, 2] + k0 - 1 + 8))(e - o)
                q = np.stack([g(d1 + d2), g(d2), g(0 * d1), g(d1)], 1)
                q[~flip] = q[~flip][:, ::-1]
                quads.append(q)
            return keys, pts, quads

    global SLAB
    SLAB = slab
    with multiprocessing.get_context('fork').Pool(os.cpu_count()) as pool:
        got = [g for g in pool.imap(run_slab, [(i, k) for i in range(0, nx, W) for k in range(0, nz, W)]) if g]
    keys, pts, quads = [sum((g[q] for g in got), []) for q in range(3)]
    keys, pts, quads = np.concatenate(keys), np.concatenate(pts), np.concatenate(quads)
    u, first = np.unique(keys, return_index=True)
    at = np.searchsorted(u, quads)
    at = np.minimum(at, len(u) - 1)
    ok = (u[at] == quads).all(1)
    V, F = pts[first], at[ok]
    # what dips under the ground around is not seen
    under = V[:, 1] < land(V[:, 0], V[:, 2], SITED) - 0.32
    far = fine(APART, V[:, 0], V[:, 2]) > 0.3
    F = F[~(under & far)[F].all(1)]
    used, back = np.unique(F, return_inverse=True)
    V = V[used]
    n = grad(sdf, V, STEP * 0.7)
    V = V - n * np.clip(sdf(V), -STEP * 0.5, STEP * 0.5)[:, None]
    return V, back.reshape(-1, 4)


# ------------------------------------------------------------------ colour, and where water runs over the stone
def mixc(a, b, t):
    return a * (1 - t[:, None]) + b * t[:, None]


def dress(V):
    x, y, z = V.T
    n = grad(sdf, V, STEP)
    occ = np.ones(len(V))
    for e, w in ((0.08, 0.25), (0.25, 0.35), (0.7, 0.35)):
        occ -= w * (1 - np.clip(sdf(V + n * e) / (0.8 * e), 0, 1))
    _, d = ground(x, z)
    heat, wet, under = np.zeros(len(V)), np.zeros(len(V)), np.zeros(len(V))
    streak = value(np.stack([(z * 1.0 + x * 0.35) * 2.3, y * 0.22, x * 0.35], 1))
    for b in ORDER:
        r, a = b.polar(x, z)
        m = r < b.reach + 0.6
        e = (r - b.rim(a)) * 0.94
        drop = b.y + LIP - y
        # water leaves on the low side, in broad veils with dry stone between them
        out = step(-0.25, 0.35, np.cos(a) * 0.8 + 0.45 * np.sin(a * 2 + b.ph[0]) + 0.35 * np.sin(a * 5 + b.ph[1]) + 0.1)
        veil = out * step(-0.42, -0.06, e) * step(1.1, 0.35, e) * step(-0.12, 0.02, drop) * step(3.6, 1.6, drop)
        wet = np.where(m, np.maximum(wet, veil), wet)
        inside = (e < 0) & (y < b.y + 0.02) & (np.abs(b.bowl(y, e, a)) < 0.09)
        under = np.where(m & inside, np.maximum(under, step(0.0, 0.12, b.y - y)), under)
        heat = np.where(m, np.maximum(heat, b.heat * step(1.7, 0.1, e + 0.9 * flat(x, z, 1.3, 9) + 0.4 * flat(x, z, 3.7, 19))), heat)
    wet = np.maximum(wet, step(0.3, 0.75, streak + 0.5) * 0.45 * step(1.2, 0.3, d))
    big, mid, tiny = fbm(V, 0.35, 3, 2.0), fbm(V, 1.3, 3, 8.0), fbm(V, 5.0, 2, 17.0)
    white, cream, honey, rust, grey, moss, blue = (np.array(c) for c in ((0.90, 0.875, 0.82), (0.84, 0.75, 0.60), (0.87, 0.70, 0.46), (0.76, 0.46, 0.22), (0.62, 0.57, 0.47), (0.5, 0.49, 0.3), (0.86, 0.94, 0.93)))
    c = mixc(np.tile(white, (len(V), 1)), cream, np.clip(0.42 + 0.7 * big + 0.35 * mid, 0, 1))
    steep = 1 - np.clip(n[:, 1], 0, 1)
    c = mixc(c, honey, np.clip((streak * 1.25 + 0.3 * mid - 0.12) * steep, 0, 1) * 0.75)
    hot = step(0.5, 0.98, heat + 0.12 * mid)
    c = mixc(c, honey, hot * np.clip(0.5 + 0.6 * mid, 0, 1) * 0.8)
    c = mixc(c, rust, step(0.68, 1.0, heat + 0.2 * tiny + 0.12 * streak) * np.clip(0.55 + 0.9 * streak, 0, 1) * 0.72)
    c = mixc(c, blue, under * 0.7 * (1 - hot * 0.7))
    # towards the rim of the place the stone is old and dry: grey, then green
    old = step(0.35, 1.3, d + 0.5 * big + 0.3 * mid)
    tone = fine(TONE, x, z)
    # walls that no water has run over for years go grey as well, in patches
    old = np.maximum(old, 0.62 * step(0.12, 0.6, d) * step(0.42, 0.12, wet) * step(-0.25, 0.25, big + 0.5 * mid) * (1 - under))
    old = old * (1 - 0.8 * step(0.03, 0.4, heat))
    c = mixc(c, grey[None] * (1 + 0.5 * tone)[:, None], old * 0.85)
    c = mixc(c, moss, step(1.0, 1.9, d + 0.7 * mid + 0.4 * big) * 0.92 * np.clip(n[:, 1] * 1.3, 0, 1))
    c = c * (0.62 + 0.38 * np.clip(occ, 0, 1))[:, None] * (1 + 0.05 * tiny)[:, None]
    c = c * (1 - (1 - np.clip(occ, 0, 1)) * 0.5)[:, None] ** np.array([0.6, 1.0, 1.5])       # hollows glow warm, not grey
    # how old it is goes below nought in the same number that says how wet it is
    return n, np.clip(c, 0, 1), np.clip(wet, 0, 1) * (1 - old) - old * (1 - np.clip(under, 0, 1)), np.clip(under, 0, 1)


def body(V, F, tris):
    v, f = thin(V, F, tris)
    n, c, wet, under = dress(v)
    mb = MB()
    mb.v, mb.n, mb.c = [tuple(a) for a in v.tolist()], [tuple(a) for a in n.tolist()], [tuple(a) for a in c.tolist()]
    mb.uv = [tuple(a) for a in np.stack([wet, under], 1).tolist()]
    mb.w = [(0.0, 0.0)] * len(v); mb.g = [(0.0, 0.0)] * len(v); mb.fix = [False] * len(v)
    mb.f = [tuple(a) for a in f.tolist()]
    return mb


# ------------------------------------------------------------------ the water that stands in the pools
def pools():
    mb, shore = MB(), {}
    for b in [*BIG, EGG, *SMALL]:
        SEG, RINGS = (28, 4) if b is EGG else (56, 7) if not b.small else (32, 4) if b.deep > 0.3 else (16, 2)
        a = np.arange(SEG) / SEG * 2 * math.pi
        # out from the middle to where the stone comes up through the surface
        rs = np.arange(0.05, b.r * 1.35 + 0.3, 0.04)
        R, A = np.meshgrid(rs, a)
        S = sdf(np.stack([b.x + np.cos(A) * R, np.full_like(R, b.y), b.z + np.sin(A) * R], -1).reshape(-1, 3)).reshape(R.shape)
        hit = np.where((S < 0).any(1), rs[(S < 0).argmax(1)], rs[-1])
        # is the bank the foot of a wall that water comes down?
        wall = sdf(np.stack([b.x + np.cos(a) * (hit + 0.12), np.full_like(a, b.y + 0.45), b.z + np.sin(a) * (hit + 0.12)], 1)) < 0
        if b.id not in 'sm':
            shore[b.id] = [round(float(v), 2) for v in hit]
        edge = hit + (0.06 if not b.small else 0.03)
        base = len(mb.v)
        for q in range(RINGS + 1):
            t = 1 - (1 - q / RINGS) ** 1.5
            x, z = b.x + np.cos(a) * edge * t, b.z + np.sin(a) * edge * t
            ys = b.y - np.arange(0, b.deep + 0.5, 0.05)
            D = sdf(np.stack([np.repeat(x, len(ys)), np.tile(ys, SEG), np.repeat(z, len(ys))], 1)).reshape(SEG, -1) < 0
            depth = np.where(D.any(1), D.argmax(1) * 0.05, b.deep)
            for s in range(SEG):
                mb.add((x[s], b.y, z[s]), (0, 1, 0), (b.heat, float(wall[s]), min(1.0, b.r / 4.5)), uv=(depth[s], (1 - t) * edge[s]))
        for q in range(RINGS):
            for s in range(SEG):
                i, j = base + q * SEG + s, base + q * SEG + (s + 1) % SEG
                if q == 0:
                    if s % 2 == 0:
                        mb.tri(i, j + SEG, i + SEG); mb.tri(i, base + SEG + (s + 2) % SEG, j + SEG)
                else:
                    mb.quad(i, j, j + SEG, i + SEG)
    return mb, shore


def meet(X, Z, up):
    """Height of the stone's surface, coming down from `up`."""
    y = up.copy()
    left = np.ones(len(X), bool)
    for _ in range(70):
        k = np.where(left)[0]
        if not len(k):
            break
        v = sdf(np.stack([X[k], y[k], Z[k]], 1))
        y[k] -= np.maximum(v * 0.9, 0.0)
        left[k[(v < 0.01) | (y[k] < -2)]] = False
    return y


def bed_cut():
    """Corners of the island's ground that have to go down so that it stays under the stone, and no further than that (index, height)."""
    s = 0.2
    X, Z = [q.ravel() for q in np.meshgrid(np.arange(X0 + 1, X1 - 1, s), np.arange(Z0 + 1, Z1 - 1, s))]
    on = (fine(APART, X, Z) < 0.5) & (fine(FREE, X, Z) > 0.35)
    X, Z = X[on], Z[on]
    top = meet(X, Z, grid(_smooth, X, Z) + 2.5) - 0.07
    fx, fz = (X + HALF) / CELL, (Z + HALF) / CELL
    i, j = fx.astype(int), fz.astype(int)
    u, v = fx - i, fz - j
    one = u + v <= 1
    ks = np.stack([np.where(one, j * N + i, (j + 1) * N + i + 1), np.where(one, j * N + i + 1, (j + 1) * N + i), np.where(one, (j + 1) * N + i, j * N + i + 1)], 1)
    ws = np.stack([np.where(one, 1 - u - v, u + v - 1), np.where(one, u, 1 - u), np.where(one, v, 1 - v)], 1)
    h = SITED.ravel()
    was = h.copy()
    for _ in range(400):
        over = (h[ks] * ws).sum(1) - top
        bad = over > 0
        if not bad.any():
            break
        push = (over[bad] / (ws[bad] ** 2).sum(1))[:, None] * ws[bad]
        most = np.zeros_like(h)
        np.maximum.at(most, ks[bad].ravel(), push.ravel())
        h -= most
    return [[int(k), round(float(h[k]), 2)] for k in np.where(h < was - 0.005)[0]]


def light_places():
    """The flattest place on the rim near the angle that is asked for."""
    out = []
    for id_, want in PLAN['lights']:
        b = next(q for q in BIG if q.id == id_)
        best = None
        for a in want + np.linspace(-0.3, 0.3, 13):
            r = float(b.rim(np.array([a]))[0]) + np.arange(-0.6, 0.45, 0.03)
            y = meet(b.x + np.cos(a) * r, b.z + math.sin(a) * r, np.full(len(r), b.y + 0.4))
            wide = np.array([np.abs(y[max(0, k - 5):k + 6] - y[k]).max() for k in range(len(r))]) + np.where((y > b.y + 0.02) & (np.arange(len(r)) > 4) & (np.arange(len(r)) < len(r) - 5), 0, 9)
            k = int(wide.argmin())
            if best is None or wide[k] + 0.03 * abs(a - want) < best[0]:
                best = wide[k] + 0.03 * abs(a - want), b.x + math.cos(a) * r[k], y[k] + 0.03, b.z + math.sin(a) * r[k], math.pi / 2 - a
        out.append([round(float(v), 3) for v in best[1:]])
    return out


def cover():
    """How much of every half metre is stone, 0 to 9, row by row: no grass is sown there."""
    s = 0.5
    seen = np.clip((TOP - land(FX, FZ, SITED).reshape(TOP.shape)) / 0.16, 0, 1)
    seen = np.where(APART < 0.2, 1, seen)
    k = round(s / FINE)
    h, w = (TOP.shape[0] - 1) // k, (TOP.shape[1] - 1) // k
    c = seen[:h * k, :w * k].reshape(h, k, w, k).mean((1, 3))
    return {'x': X0, 'z': Z0, 's': s, 'w': w, 'rows': [''.join(str(int(round(v * 9))) for v in row) for row in c]}


t0 = time.time()
print(len(BIG), 'pools', len(SMALL), 'shells')
CUT = bed_cut()
SITED.ravel()[[k for k, _ in CUT]] = [y for _, y in CUT]       # from here on: the ground as it will be
TOP, TONE = blocks()
LIGHTS = light_places()
print('ground', len(CUT), 'corners cut', f'{time.time() - t0:.0f} s', flush=True)
V, F = shell()
print('net', len(V), 'points', len(F), 'quads', f'{time.time() - t0:.0f} s', flush=True)
objs = []
for lod, tris in ((0, TRIS[0]), (1, TRIS[1])):
    mb = body(V, F, tris)
    print('lod', lod, mb.tris(), f'{time.time() - t0:.0f} s', flush=True)
    objs.append(mb.to_object(f'hotSprings__trav__lod{lod}'))
water, shore = pools()
print('water', water.tris())
objs.append(water.to_object('hotSprings__hot__lod0'))
export_glb(OUT, objs)
json.dump({'shore': shore, 'cut': CUT, 'lights': LIGHTS, 'cover': cover(), 'shells': [[round(b.x, 2), round(b.z, 2), round(b.y, 2), round(b.r, 2)] for b in SMALL]}, open(OUT.replace('.glb', '.json') if len(sys.argv) > 1 else os.path.join(ROOT, 'src', 'world', 'springs', 'shape.json'), 'w'), separators=(',', ':'))
print('exported', os.path.getsize(OUT) // 1024, 'KB', f'{time.time() - t0:.0f} s')
