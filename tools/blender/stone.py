"""Rock, made the way rock breaks. Every stone is a distance function (numpy, thousands of points at a time): a block bounded by
three sets of joints, with wedges broken out along them, cracks that follow them, beds that weather back, and noise that wears the
edges. `carve` turns it into a mesh: a fine net of points on the surface, thinned to a budget of triangles that keeps the edges.

The surface itself (grain, cracks, moss, wet foot) comes from the mountain's own photographs in the shader (`live` in
src/render/materials.ts); vertex colours only carry what the photographs cannot know: crevices, worn edges and the kind of stone.
Sizes in metres, Y up."""
import math

import bpy
import numpy as np

from kit import MB

EYE = np.eye(3)


# ------------------------------------------------------------------ noise
_LAT = np.random.default_rng(77).uniform(-1, 1, 32 ** 3).astype(np.float32)


def value(p):
    """Smooth noise, one bump per unit, about -1..1."""
    f = np.floor(p)
    i = f.astype(np.int64)
    u = p - f
    u = u * u * u * (u * (u * 6 - 15) + 10)
    x0, y0, z0 = i[:, 0] & 31, (i[:, 1] & 31) << 5, (i[:, 2] & 31) << 10
    x1, y1, z1 = (i[:, 0] + 1) & 31, ((i[:, 1] + 1) & 31) << 5, ((i[:, 2] + 1) & 31) << 10
    ux, uy, uz = u[:, 0], u[:, 1], u[:, 2]
    a = _LAT[x0 + y0 + z0] * (1 - ux) + _LAT[x1 + y0 + z0] * ux
    b = _LAT[x0 + y1 + z0] * (1 - ux) + _LAT[x1 + y1 + z0] * ux
    c = _LAT[x0 + y0 + z1] * (1 - ux) + _LAT[x1 + y0 + z1] * ux
    d = _LAT[x0 + y1 + z1] * (1 - ux) + _LAT[x1 + y1 + z1] * ux
    return (a * (1 - uy) + b * uy) * (1 - uz) + (c * (1 - uy) + d * uy) * uz


def fbm(p, scale, octaves, off=0.0):
    q, s, a = p * scale + off, 0.0, 1.0
    for _ in range(octaves):
        s = s + value(q) * a
        q, a = q * 2.03 + 11.7, a * 0.5
    return s / 1.6


# ------------------------------------------------------------------ putting shapes together
def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def turn(yaw=0.0, pitch=0.0, roll=0.0):
    """Matrix whose rows are the axes of something turned by yaw about Y, then tipped."""
    cy, sy, cp, sp, cr, sr = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch), math.cos(roll), math.sin(roll)
    y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    x = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
    z = np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
    return (y @ x @ z).T


def at(f, c, yaw=0.0, pitch=0.0, roll=0.0):
    """`f` moved to `c` and turned."""
    c, R = np.array(c, float), turn(yaw, pitch, roll)
    return lambda p: f((p - c) @ R.T)


def union(*fs, k=0.0):
    def f(p):
        d = fs[0](p)
        for g in fs[1:]:
            d = np.minimum(d, g(p)) if k == 0 else smin(d, g(p), k)
        return d
    return f


class Weathered:
    """What time does to a shape `body`, whose finest measure is `m`.

    rough    how far noise moves the surface (share of m)
    pits     small holes, as in volcanic stone (share of m)
    beds     how far soft beds have weathered back (share of m); they are about `bed` metres thick and lie across `up`
    blocks   (w, h, d) metres: the stone has come apart into blocks along its joints; `shift` how far they moved against each other
    cracks   [(normal, distance, half width, depth)] single cracks
    flat     height above which the top stays level to stand on
    """

    def __init__(self, body, seed, m, rough=0.05, pits=0.0, beds=0.0, bed=0.5, up=(0, 1, 0), blocks=None, shift=0.06, cracks=(), flat=None, yaw=0.0):
        rng = np.random.default_rng(seed + 900)
        self.body, self.m, self.off = body, m, rng.uniform(0, 30, 3)
        self.rough, self.pits, self.beds, self.bed, self.up = rough * m, pits * m, beds * m, bed, np.array(up, float) / np.linalg.norm(up)
        self.blocks, self.shift, self.axes = None if blocks is None else np.array(blocks, float), shift, turn(yaw, 0.05, -0.04)
        self.cracks, self.flat = [(n, c, w, d, rng.uniform(0, 30, 3)) for n, c, w, d in cracks], flat

    def __call__(self, p):
        m, w, off = self.m, 0.9 / self.m, self.off
        d = self.body(p)
        near = np.abs(d) < m                              # further out nothing of this can be seen
        q, e = p[near], d[near]
        if not len(q):
            return d * 0.85
        top = 1.0 if self.flat is None else 1 - 0.88 * np.clip((q[:, 1] - self.flat) / (0.12 * m) + 1, 0, 1)
        if self.beds:                                     # hard ledges stand out, the joints between them are eaten back
            y = (q @ self.up + 0.14 * self.bed * value(q * w * 0.8 + off + 3.3)) / self.bed
            y = y + 0.32 * np.sin(y * 2.1 + off[1])       # no two beds are equally thick
            row = np.floor(y)
            t = y - row
            hard = np.sin(row * 12.9 + off[0]) * 0.5 + 0.5
            e = e + self.beds * (1.0 - np.clip(np.minimum(t * 7, (1 - t) * 3.5), 0, 1) * (0.4 + 0.6 * hard)) * top
        if self.blocks is not None:
            b = q @ self.axes.T / self.blocks + value(q * w * 0.7 + off)[:, None] * 0.16
            r = np.floor(b[:, 1])
            b[:, 0] += 0.5 * (r % 2) + 0.23 * np.sin(r * 7.1); b[:, 2] += 0.37 * np.sin(r * 5.3 + 1)
            i = np.floor(b)
            g = np.modf(np.sin(i @ np.array([12.99, 78.23, 37.72]) + off[0]) * 43758.5)[0]
            gap = (np.minimum(b - i, 1 - b + i) * self.blocks).min(1)
            e = e + (self.shift * (0.5 + 0.5 * g) + self.shift * 0.9 * np.exp(-(gap / (self.shift * 0.75)) ** 2)) * top
        for n, c, wd, dp, o in self.cracks:
            x = (q @ n - c + value(q * w * 1.6 + o) * 0.09 * m) / wd
            e = e + dp * np.clip(value(q * w * 0.7 + o) * 1.5 + 0.6, 0, 1) * np.exp(-x * x)
        e = e + self.rough * (fbm(q, w * 1.2, 3, off + 21) * 0.75 + fbm(q, w * 5.0, 3, off + 9) * 0.4) * top
        if self.pits:
            e = e + self.pits * (np.clip(value(q * w * 9 + off) - 0.3, 0, 1) * 1.6 + np.clip(value(q * w * 19 + off) - 0.35, 0, 1) * 0.8)
        d[near] = e
        return d * 0.85


def Rock(seed, half, wear=0.1, joints=7, chips=4, cracks=3, flat=False, dip=0.12, taper=0.0, round_=0.25, stand=True, **kw):
    """A block of half sizes `half`, broken along its three sets of joints; every seed is another one.

    wear     how round the edges have become (share of the smallest half size)
    joints   how many faces are broken off
    chips    how many wedges have fallen out of the edges
    flat     keeps the top level to stand on
    stand    its sides lean back: it sits firmly in the ground
    """
    rng = np.random.default_rng(seed)
    h, m = np.array(half, float), float(min(half))
    off, k = rng.uniform(0, 30, 3), wear * m + 1e-4
    a = rng.uniform(-0.5, 0.5)
    sets = [np.array([math.cos(a), rng.uniform(-0.2, 0.2), math.sin(a)]), np.array([-math.sin(a + rng.uniform(-0.3, 0.3)), rng.uniform(-0.2, 0.2), math.cos(a)]), np.array([rng.uniform(-dip, dip), 1.0, rng.uniform(-dip, dip)])]

    def along(i, jitter):
        n = sets[i] * rng.choice([-1, 1]) + rng.normal(size=3) * jitter
        if stand:
            n[1] = abs(n[1])
        if flat and n[1] > 0.35:
            n[1] = 0.1
        return n / np.linalg.norm(n)

    reach = lambda n: float(np.linalg.norm(n * h))               # how far the block goes that way
    cuts, wedges, lines = [], [], []
    for i in range(joints):
        n = along(int(rng.choice([0, 1, 2], p=[0.42, 0.42, 0.16])), 0.3 if i % 2 else 0.75)
        cuts.append((n, reach(n) * rng.uniform(0.72, 0.98)))
    for _ in range(chips):
        i, j = [(0, 2), (1, 2), (0, 1)][int(rng.integers(3))]
        n, o = along(i, 0.12), along(j, 0.12)
        wedges.append((n, reach(n) * rng.uniform(0.5, 0.85), o, reach(o) * rng.uniform(0.35, 0.8)))
    for _ in range(cracks):
        n = along(int(rng.choice([0, 1, 2], p=[0.4, 0.35, 0.25])), 0.14)
        lines.append((n, reach(n) * rng.uniform(-0.6, 0.6), rng.uniform(0.03, 0.055) * m, rng.uniform(0.05, 0.1) * m))

    def body(p):
        w = 0.5 / m
        warp = np.stack([value(p * w + off), value(p * w + off + 7.7), value(p * w + off + 15.1)], 1) * m * 0.12
        q = p + (warp * (1 - 0.95 * np.clip(p[:, 1:2] / h[1] * 2 - 1, 0, 1)) if flat else warp)
        if taper:
            s = 1 - taper * np.clip((p[:, 1:2] + h[1]) / (2 * h[1]), 0, 1)
            q = q * np.concatenate([1 / s, np.ones_like(s), 1 / s], 1)
        rnd = m * round_
        b = np.abs(q) - (h - rnd)
        d = np.linalg.norm(np.maximum(b, 0), axis=1) + np.minimum(b.max(1), 0) - rnd
        for n, c in cuts:
            d = smax(d, q @ n - c, k)
        for n, c, o, e in wedges:                                 # a step: what lies beyond both faces is gone
            d = smax(d, -smax(c - q @ n, e - q @ o, k * 0.5), k * 0.6)
        return d
    return Weathered(body, seed, m, up=sets[2], cracks=lines, flat=h[1] if flat else None, **kw)


# ------------------------------------------------------------------ meshing
def field(sdf, lo, hi, step):
    """The distance on a grid, exact near the surface only."""
    n = np.maximum(8, np.ceil((np.array(hi, float) - lo) / step / 4).astype(int)) * 4
    lo = np.array(lo, float)
    K = 4
    ax = [lo[i] + (np.arange(n[i] // K) * K + (K - 1) / 2) * step for i in range(3)]
    C = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    c = np.concatenate([sdf(C[i:i + 200000]) for i in range(0, len(C), 200000)])
    near = np.abs(c) < step * K * 1.35
    D = np.repeat(np.repeat(np.repeat(c.reshape(n // K), K, 0), K, 1), K, 2)
    idx = np.argwhere(np.repeat(np.repeat(np.repeat(near.reshape(n // K), K, 0), K, 1), K, 2))
    P = lo + idx * step
    D[idx[:, 0], idx[:, 1], idx[:, 2]] = np.concatenate([sdf(P[i:i + 200000]) for i in range(0, len(P), 200000)])
    return D, lo


def net(D, lo, step):
    """Surface net: one point in every cell the surface passes through, joined across every edge it crosses."""
    S = D < 0
    n = np.array(D.shape)
    acc, cnt = np.zeros(tuple(n - 1) + (3,)), np.zeros(tuple(n - 1))
    corners = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    cut = lambda i, j, k: D[i:n[0] - 1 + i, j:n[1] - 1 + j, k:n[2] - 1 + k]
    for a in corners:
        for x in range(3):
            if a[x]:
                continue
            b = tuple(v + (1 if y == x else 0) for y, v in enumerate(a))
            da, db = cut(*a), cut(*b)
            m = (da < 0) != (db < 0)
            t = np.where(m, da / np.where(m, da - db, 1), 0)
            for y in range(3):
                acc[..., y] += np.where(m, a[y] + (t if y == x else 0), 0)
            cnt += m
    ids = np.full(cnt.shape, -1)
    on = cnt > 0
    ids[on] = np.arange(on.sum())
    V = lo + (np.argwhere(on) + acc[on] / cnt[on][:, None]) * step
    F = []
    for x in range(3):
        y, z = (x + 1) % 3, (x + 2) % 3
        s0, s1 = np.take(S, range(n[x] - 1), x), np.take(S, range(1, n[x]), x)
        e = np.argwhere(s0 != s1)
        e = e[(e[:, y] > 0) & (e[:, z] > 0) & (e[:, y] < n[y] - 1) & (e[:, z] < n[z] - 1)]
        flip = s0[e[:, 0], e[:, 1], e[:, 2]]
        dy, dz = EYE[y].astype(int), EYE[z].astype(int)
        g = lambda o: ids[tuple((e - o).T)]
        q = np.stack([g(dy + dz), g(dz), g(0 * dy), g(dy)], 1)
        q[~flip] = q[~flip][:, ::-1]
        F.append(q)
    return V, np.concatenate(F)


def grad(sdf, p, e):
    g = np.stack([sdf(p + EYE[k] * e) - sdf(p - EYE[k] * e) for k in range(3)], 1)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)


def thin(V, F, tris):
    """Down to `tris` triangles, flat places first."""
    me = bpy.data.meshes.new('thin')
    me.from_pydata(V.tolist(), [], F.tolist())
    ob = bpy.data.objects.new('thin', me)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    m = ob.modifiers.new('d', 'DECIMATE')
    m.ratio = min(1.0, tris / (2 * len(F)))
    m.use_collapse_triangulate = True
    out = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    v = np.empty(len(out.vertices) * 3); out.vertices.foreach_get('co', v)
    f = np.empty(len(out.loops), int); out.loops.foreach_get('vertex_index', f)
    v, f = v.reshape(-1, 3), f.reshape(-1, 3)
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    f = f[np.sort(np.unique(np.sort(f, 1), axis=0, return_index=True)[1])]                # (the thinning can lay two over each other)
    used, back = np.unique(f, return_inverse=True)
    v, f = v[used], back.reshape(-1, 3)
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    return v, f


class Carved:
    """The fine mesh of one stone, from which each distance takes its own thinner copy."""

    def __init__(self, sdf, lo, hi, step, floor=None):
        self.sdf, self.step = sdf, step
        body = sdf if floor is None else lambda p: np.maximum(sdf(p), floor - p[:, 1])
        D, org = field(body, np.array(lo, float), hi, step)
        V, F = net(D, org, step)
        n = grad(sdf, V, step * 0.7)
        V = V - n * np.clip(sdf(V), -step * 0.5, step * 0.5)[:, None] * (1 if floor is None else (V[:, 1:2] > floor + step))
        if floor is not None:                              # open underneath: nobody sees the cut
            low = V[:, 1] < floor + step * 1.5
            F = F[~low[F].all(1)]
        self.V, self.F = V, F

    def mesh(self, tris, tone=(1.0, 1.0, 1.0), paint=None, crevice=0.55, reach=1.0):
        """`tone` multiplies the living rock; `paint(p, n)` gives a colour of its own to parts of it: (rgb, share)."""
        V, F = thin(self.V, self.F, tris) if tris else (self.V, np.concatenate([self.F[:, :3], self.F[:, [0, 2, 3]]]))
        n = grad(self.sdf, V, self.step)
        # how much of the stone stands in front of the surface, a finger, a hand and an arm away
        occ = np.ones(len(V))
        for e, w in ((0.05 * reach, 0.3), (0.16 * reach, 0.4), (0.45 * reach, 0.45)):
            occ -= w * (1 - np.clip(self.sdf(V + n * e) / (0.85 * e), 0, 1))
        edge = np.clip(self.sdf(V - n * 0.1 * reach) / (0.085 * reach) + 1, 0, 1)          # an edge has air on both sides
        c = (crevice + (1 - crevice) * np.clip(occ, 0, 1)) * (1 + 0.3 * edge)
        col = np.clip(c[:, None] * np.array(tone) * 0.72, 0, 1)
        if paint is not None:
            own, share = paint(V, n)
            col = col * (1 - share[:, None]) + own * np.clip(c, 0, 1.15)[:, None] * share[:, None]
        mb = MB()
        mb.v = [tuple(v) for v in V.tolist()]
        mb.n = [tuple(v) for v in n.tolist()]
        mb.c = [tuple(v) for v in np.clip(col, 0, 1).tolist()]
        mb.uv = [(0.0, 0.0)] * len(V); mb.w = [(0.0, 0.0)] * len(V); mb.g = [(0.0, 0.0)] * len(V); mb.fix = [False] * len(V)
        mb.f = [tuple(f) for f in F.tolist()]
        return mb


def carve(sdf, lo, hi, step, tris, floor=None, **kw):
    return Carved(sdf, lo, hi, step, floor).mesh(tris, **kw)


def meet(sdf, org, dr, far=4.0):
    """Where each ray first meets the stone, coming from outside."""
    org, dr = np.atleast_2d(np.array(org, float)), np.atleast_2d(np.array(dr, float))
    t = np.zeros(len(org))
    for _ in range(90):
        t = np.minimum(t + np.maximum(sdf(org + dr * t[:, None]), 0) * 0.8 + 1e-5, far)
    return org + dr * t[:, None]
