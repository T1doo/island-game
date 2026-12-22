"""Carved and weathered stone: the long-faced statues, the standing stones with their spirals, the dolmen, the natural arch.

Every shape is a distance function (numpy, a whole grid at a time). `skin` shoots rays from an axis inside the stone and
stops them where they leave it, which gives an even mesh without seams or parts that cross; the weathering is a noise
that pushes the finished surface along its normal."""
import math

import numpy as np

from kit import MB, fnoise, hexc, mix, norm, rot_x, rot_y, rot_z, shade, v3

GREY = (0.8, 0.77, 0.71)


# ------------------------------------------------------------------ distance functions
def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def ellipsoid(p, c, r):
    q = p - np.array(c)
    r = np.array(r)
    k0 = np.linalg.norm(q / r, axis=-1)
    k1 = np.linalg.norm(q / (r * r), axis=-1)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)


def block(p, c, half, rnd, M=None):
    q = p - np.array(c)
    if M is not None:
        q = q @ M                       # M's columns are the block's own axes
    q = np.abs(q) - (np.array(half) - rnd)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(np.max(q, axis=-1), 0) - rnd


def capsule(p, a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float)
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


# ------------------------------------------------------------------ meshing
def march(sdf, org, dr, far):
    """Distance along each ray (from outside inwards) at which it meets the stone."""
    t = np.full(org.shape[:-1], far)
    for _ in range(70):
        d = sdf(org + dr * t[..., None])
        t = t - d * 0.7
    return np.maximum(t, 0.01)


def normals(sdf, p, e=0.012):
    n = np.stack([sdf(p + np.eye(3)[k] * e) - sdf(p - np.eye(3)[k] * e) for k in range(3)], -1)
    return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)


def noise_at(P, off, scale, octaves):
    return np.array([fnoise(p + off, scale, octaves) for p in P.reshape(-1, 3)]).reshape(P.shape[:-1])


class Stone:
    """`sdf` of the smooth shape; `rough` and `chip` how far the weathering moves its surface."""

    def __init__(self, sdf, seed=0.0, rough=0.03, chip=0.012, scale=1.4, strata=0.0):
        self.sdf, self.off, self.rough, self.chip, self.scale, self.strata = sdf, v3(seed * 3.7, seed * 1.9, seed * 5.3), rough, chip, scale, strata

    def push(self, p, n):
        """Weathered place of the surface points `p`, and the height of the weathering there (-1..1)."""
        a = noise_at(p, self.off, self.scale, 3)
        b = noise_at(p, self.off + 9.1, self.scale * 5.5, 3)
        pits = np.minimum(0, noise_at(p, self.off + 21.7, self.scale * 3.1, 2) + 0.22) * 1.6
        h = self.rough * a + self.chip * (b + pits)
        if self.strata:
            y = p[..., 1] + 0.35 * a
            h = h + self.strata * (np.abs((y * 1.35) % 1.0 - 0.5) * 2 - 0.5 + 0.35 * np.sin(y * 17.0) * (0.5 + 0.5 * b))
        return p + n * h[..., None], a * 0.5 + b * 0.5 + pits * 0.7

    def skin(self, lo, hi, nu, nv, cap=0.3, front=0.0, far=4.0, col=GREY, dark=0.62, floor=None, base=True):
        """Mesh around the upright axis lo..hi. The rays lie level along the axis and fan out over the top (and under the
        bottom unless `base`). `front` draws the columns together towards +Z, where a face needs them."""
        lo, hi = np.array(lo, float), np.array(hi, float)
        rows = []                                                       # (point on the axis, elevation)
        down = 0 if base else max(3, int(nv * cap * 0.7))
        up = max(4, int(nv * cap))
        for i in range(down):
            rows.append((lo, -math.pi / 2 * (1 - i / down)))
        for i in range(nv - up - down):
            rows.append((lo + (hi - lo) * i / (nv - up - down), 0.0))
        for i in range(up):
            rows.append((hi, math.pi / 2 * i / (up - 1)))
        a = np.arange(nu) / nu * math.tau
        a = a - front * np.sin(a)                                        # 0 = +Z
        org = np.array([[o for _ in a] for o, _ in rows])
        dr = np.array([[(math.sin(b) * math.cos(e), math.sin(e), math.cos(b) * math.cos(e)) for b in a] for _, e in rows])
        t = march(self.sdf, org, dr, far)
        p = org + dr * t[..., None]
        n = normals(self.sdf, p)
        q, h = self.push(p, n)
        # crevices are darker: how much of the stone lies in front of the surface a hand's breadth out
        occ = np.clip(self.sdf(p + n * 0.09) / 0.09, 0, 1) * 0.5 + np.clip(self.sdf(p + n * 0.24) / 0.24, 0, 1) * 0.5
        warm = noise_at(q, self.off + 4.4, 0.55, 2)
        moss = np.clip(noise_at(q, self.off + 15.0, 0.9, 3) * 1.6 + n[..., 1] * 0.75 - 0.35, 0, 1)
        lichen = np.clip((noise_at(q, self.off + 31.0, 2.6, 2) - 0.32) * 5, 0, 1)
        y0, y1 = q[..., 1].min(), q[..., 1].max()
        mb = MB()
        for i in range(len(rows)):
            for j in range(nu):
                k = (dark + (1 - dark) * occ[i, j]) * (0.84 + 0.2 * (q[i, j, 1] - y0) / (y1 - y0)) * (1 + 0.2 * float(np.clip(h[i, j], -1, 1)))
                c = (col[0] * k + warm[i, j] * 0.05, col[1] * k + warm[i, j] * 0.02, col[2] * k - warm[i, j] * 0.04)
                c = mix(c, shade((0.42, 0.46, 0.28), 0.6 + 0.5 * k), 0.55 * moss[i, j])
                c = mix(c, (0.76, 0.74, 0.62), 0.32 * lichen[i, j])
                pt = q[i, j]
                if floor is not None and pt[1] < floor:
                    pt = v3(pt[0], floor, pt[2])
                mb.add(pt, n[i, j], tuple(min(1.0, max(0.0, float(x))) for x in c))
        for i in range(len(rows) - 1):
            for j in range(nu):
                j1 = (j + 1) % nu
                mb.quad(i * nu + j, i * nu + j1, (i + 1) * nu + j1, (i + 1) * nu + j)
        return mb

    def ribbon(self, mb, path, w, col, lift=0.008, depth=3.0, t0=0.0):
        """A painted line on the side facing +Z: `path` in x, y, laid on to the weathered surface."""
        P = np.array([(x, y, 0.0) for x, y in path])
        T = np.gradient(P, axis=0)
        T = T / np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
        S = np.stack([-T[:, 1], T[:, 0], T[:, 2]], 1)
        side = []
        for s in (-1, 1):
            o = P + S * w * s
            t = march(self.sdf, o, np.tile(np.array([0, 0, 1.0]), (len(P), 1)), depth)
            p = o + np.array([0, 0, 1.0]) * t[:, None]
            n = normals(self.sdf, p)
            q, _ = self.push(p, n)
            side.append((q + n * lift, n))
        ids = [[mb.add(q[i], n[i], col, (i / (len(P) - 1), t0)) for i in range(len(P))] for q, n in side]     # uv: how far along, and which line
        for i in range(len(P) - 1):
            mb.quad(ids[0][i], ids[0][i + 1], ids[1][i + 1], ids[1][i])


def tilt(mb, M, t=(0, 0, 0)):
    out = MB()
    out.merge(mb, M=M, t=v3(*t))
    return out


# ------------------------------------------------------------------ the long-faced statues
def head_sdf(k, long_ears, hat):
    """The statue in units of `k` (3.4 high, face to +Z), sunk to the chest."""
    def f(p):
        p = p / k
        q = p * np.array([1, 1, 1.0]); ax = np.abs(p[..., 0])
        m = np.stack([ax, p[..., 1], p[..., 2]], -1)                       # left and right are the same
        skull = block(q, (0, 2.15, -0.02), (0.6, 1.2, 0.56), 0.3)
        skull = smin(skull, ellipsoid(q, (0, 2.0, -0.18), (0.63, 1.25, 0.55)), 0.15)
        neck = block(q, (0, 0.6, -0.08), (0.46, 0.75, 0.4), 0.24)
        chest = smin(ellipsoid(q, (0, -0.55, 0.0), (1.0, 0.75, 0.58)), ellipsoid(m, (0.72, -0.35, -0.05), (0.42, 0.42, 0.42)), 0.25)
        d = smin(smin(skull, neck, 0.16), chest, 0.32)
        # the face is hollowed under the brow, the cheeks run down in two long planes
        d = smax(d, -ellipsoid(m, (0.33, 2.22, 0.74), (0.27, 0.27, 0.25)), 0.09)
        d = smax(d, -ellipsoid(m, (0.44, 1.65, 0.86), (0.24, 0.62, 0.3)), 0.16)
        brow = block(m, (0.27, 2.55, 0.5), (0.36, 0.13, 0.17), 0.09, rot_z(-0.1) @ rot_x(0.25))
        d = smin(d, brow, 0.08)
        nose = capsule(q, (0, 2.5, 0.55), (0, 1.62, 0.8), 0.1, 0.15)
        nose = smin(nose, ellipsoid(m, (0.13, 1.56, 0.72), (0.11, 0.1, 0.14)), 0.06)
        d = smin(d, nose, 0.09)
        jaw = block(q, (0, 1.02, 0.3), (0.42, 0.17, 0.32), 0.13, rot_x(-0.18))
        d = smin(d, jaw, 0.12)
        for y, w, z in ((1.33, 0.3, 0.6), (1.19, 0.27, 0.585)):             # pursed lips and the line between them
            d = smin(d, block(q, (0, y, z), (w, 0.06, 0.1), 0.05), 0.05)
        d = smax(d, -block(q, (0, 1.26, 0.7), (0.29, 0.012, 0.09), 0.01), 0.02)
        ear = block(m, (0.635, 1.95 if long_ears else 2.05, -0.03), (0.07, 0.62 if long_ears else 0.45, 0.17), 0.06, rot_z(0.05))
        ear = smax(ear, -ellipsoid(m, (0.72, 2.05, 0.0), (0.05, 0.36, 0.08)), 0.03)
        d = smin(d, ear, 0.05)
        d = smax(d, -block(m, (0.14, 0.2, 0.62), (0.012, 0.5, 0.1), 0.01, rot_z(-0.25)), 0.03)       # collar bones
        return d * k * 0.8
    return f


def spiral(cx, cy, r, turns, n, a0=0.0, flip=1):
    return [(cx + flip * r * (i / n) ** 0.85 * math.cos(a0 + turns * math.tau * i / n), cy + r * (i / n) ** 0.85 * math.sin(a0 + turns * math.tau * i / n)) for i in range(2, n + 1)]


def stone_head(emit, name, seed, h, long_ears, hat):
    """Statue `h` high with inlaid eyes. `<name>Eyes` is the light in its eyes, a model of its own in the same place."""
    k = h / 3.4
    st = Stone(head_sdf(k, long_ears, hat), seed, rough=0.035 * k, chip=0.012 * k, scale=1.5 / k)
    rk = st.skin((0, -0.75 * k, 0.0), (0, 2.75 * k, 0.0), 76, 100, cap=0.2, front=0.45, far=1.9 * k, dark=0.42)
    solid, glow = MB(), MB()
    for sx in (-1, 1):                                                       # white coral, red stone in the middle
        c = v3(sx * 0.275 * k, 2.27 * k, 0.475 * k)
        eye(solid, c, 0.165 * k, 0.078 * k, 0.05 * k, [(0.6, 0.57, 0.5), (0.8, 0.77, 0.69)], sx)
        eye(solid, c + v3(0, 0.012 * k, 0.03 * k), 0.066 * k, 0.066 * k, 0.03 * k, [(0.1, 0.07, 0.06), (0.17, 0.1, 0.08)], sx)
        eye(glow, c + v3(0, 0, 0.012 * k), 0.163 * k, 0.077 * k, 0.066 * k, [hexc('#38e0c8'), hexc('#dffff6')], sx)
    parts = [(rk, 'rock')]
    if hat:                                                                  # the red topknot
        def top(p):
            q = p / k
            r = np.linalg.norm(q[..., [0, 2]] - np.array([0, -0.04]), axis=-1)
            d = smax(r - 0.72 + 0.12 * (q[..., 1] - 3.5) ** 2, np.abs(q[..., 1] - 3.5) - 0.32, 0.16)
            return smin(d, smax(r - 0.36, np.abs(q[..., 1] - 3.86) - 0.18, 0.1), 0.06) * k * 0.9
        parts.append((Stone(top, seed + 4, rough=0.03 * k, chip=0.018 * k, scale=2.2 / k).skin((0, 3.42 * k, -0.04 * k), (0, 3.55 * k, -0.04 * k), 40, 30, cap=0.42, far=1.4 * k, col=(0.72, 0.44, 0.33), base=False), 'rock'))
    M = rot_z(0.03 * (1 if seed % 2 else -1)) @ rot_x(-0.05)
    whole = MB()
    for mb, _ in parts:
        whole.merge(mb, M=M)
    emit(name, 'rock', 0, whole, custom_normals=False, sharp_angle=60)
    emit(name, 'solid', 0, tilt(solid, M))
    emit(name + 'Eyes', 'glow', 0, tilt(glow, M))


def eye(mb, c, rx, ry, rz, cols, sx):
    """Almond lens looking to +Z."""
    n, rings = 18, 4
    ids = []
    for i in range(1, rings + 1):
        e = i / rings
        row = []
        for j in range(n):
            a = j / n * math.tau
            x, y = math.cos(a) * e, math.sin(a) * e * (1 - 0.35 * abs(math.cos(a)) ** 3)
            z = math.sqrt(max(0.0, 1 - e * e))
            row.append(mb.add(c + v3(x * rx, y * ry, z * rz), norm(v3(x / rx, y / ry, z / rz + 1e-3)), mix(cols[1], cols[0], e)))
        ids.append(row)
    m = mb.add(c + v3(0, 0, rz), v3(0, 0, 1), cols[1])
    for j in range(n):
        j1 = (j + 1) % n
        mb.tri(m, ids[0][j], ids[0][j1])
        for i in range(rings - 1):
            mb.quad(ids[i][j], ids[i + 1][j], ids[i + 1][j1], ids[i][j1])


# ------------------------------------------------------------------ standing stones
def slab_sdf(size, seed, planes=9, k=0.08, taper=0.25):
    """A rough block split from the bedrock: a tapering box cut by slanting planes."""
    rng = np.random.default_rng(seed)
    cuts = []
    for _ in range(planes):
        n = rng.normal(size=3) * np.array([1, 0.55, 1])
        n = n / np.linalg.norm(n)
        cuts.append((n, float(np.sum(np.abs(n) * np.array(size))) * rng.uniform(0.68, 0.86)))

    def f(p):
        t = np.clip((p[..., 1] + size[1]) / (2 * size[1]), 0, 1)
        s = 1 - taper * t
        q = np.stack([p[..., 0] / s, p[..., 1], p[..., 2] / s], -1)
        d = block(q, (0, 0, 0), size, min(size) * 0.35)
        for n, c in cuts:
            d = smax(d, p @ n - c, k)
        return d * 0.7
    return f


def moved(f, c):
    c = np.array(c, float)
    return lambda p: f(p - c)


GLYPHS = {
    'monolithA': lambda: [spiral(0, 2.35, 0.27, 3.2, 90), [(0.0, 2.0), (0.02, 1.75), (-0.03, 1.5), (0.02, 1.25), (0, 1.0)]],
    'monolithB': lambda: [spiral(-0.17, 1.75, 0.19, 2.6, 70), spiral(0.2, 1.72, 0.19, 2.6, 70, math.pi, 1), spiral(0.0, 1.38, 0.18, 2.4, 60, 1.6)],
    'monolithC': lambda: [[(0.27 * math.cos(a) , 1.05 + 0.27 * math.sin(a)) for a in np.linspace(0, math.tau, 48)], [(0.16 * math.cos(a), 1.05 + 0.16 * math.sin(a)) for a in np.linspace(0, math.tau, 36)]]
                 + [[(math.cos(a) * 0.31, 1.05 + math.sin(a) * 0.31), (math.cos(a) * 0.41, 1.05 + math.sin(a) * 0.41)] for a in np.linspace(0, math.tau, 13)[:-1]],
    'monolithD': lambda: [[(0.16 * math.sin(t * 9.4) * (1 - 0.4 * t), 1.1 + 2.0 * t) for t in np.linspace(0, 1, 70)], spiral(0.0, 3.35, 0.2, 2.2, 60)],
}


def standing_stones(emit):
    """`monolithA..D` with signs cut into the side facing +Z; `<name>Sign` is the same line as light."""
    specs = {'monolithA': ((0.58, 1.95, 0.4), 0.04, 3), 'monolithB': ((0.74, 1.45, 0.42), -0.07, 8), 'monolithC': ((0.66, 0.98, 0.46), 0.05, 5), 'monolithD': ((0.5, 2.4, 0.38), -0.03, 12)}
    for name, (size, lean, seed) in specs.items():
        st = Stone(moved(slab_sdf(size, seed), (0, size[1] * 0.78, 0)), seed, rough=0.06, chip=0.016, scale=1.1)
        rk = st.skin((0, -size[1] * 0.2, 0), (0, size[1] * 1.6, 0), 52, 74, cap=0.18, far=1.9)
        sign, glow = MB(), MB()
        for k, path in enumerate(GLYPHS[name]()):
            st.ribbon(sign, path, 0.021, (0.27, 0.25, 0.22), 0.016)
            st.ribbon(glow, path, 0.016, hexc('#7ff5dc'), 0.022, t0=float(k))
        M = rot_z(lean)
        whole = tilt(rk, M)
        emit(name, 'rock', 0, whole, custom_normals=False, sharp_angle=52)
        emit(name, 'solid', 0, tilt(sign, M))
        emit(name + 'Sign', 'glow', 0, tilt(glow, M))


def dolmen(emit):
    """A capstone on three uprights; one can walk in from the front (+Z) and sit on the flat stone inside."""
    mb = MB()
    for (x, z, s, yaw, seed) in ((-1.05, -0.35, (0.4, 1.15, 0.62), 0.25, 21), (1.05, -0.3, (0.42, 1.15, 0.58), -0.3, 22), (0.0, -1.15, (0.72, 1.15, 0.3), 0.05, 23)):
        st = Stone(moved(slab_sdf(s, seed, 8, taper=0.12), (0, 0.85, 0)), seed, rough=0.05, chip=0.016, scale=1.2)
        mb.merge(st.skin((0, -0.2, 0), (0, 1.6, 0), 40, 44, cap=0.2, far=1.8), M=rot_y(yaw), t=v3(x, 0, z))
    st = Stone(slab_sdf((1.85, 0.32, 1.5), 27, 10, 0.12, 0.1), 27, rough=0.07, chip=0.018, scale=0.9)
    mb.merge(lying(st, (1.85, 0.32, 1.5), 64, 40), M=rot_z(0.045) @ rot_x(0.05), t=v3(0, 2.16, -0.35))
    st = Stone(slab_sdf((0.5, 0.2, 0.36), 31, 6, 0.06, 0.05), 31, rough=0.02, chip=0.008, scale=2.0)
    mb.merge(lying(st, (0.5, 0.2, 0.36), 36, 22), t=v3(0, 0.12, 0.05))
    emit('dolmen', 'rock', 0, mb, custom_normals=False, sharp_angle=52)


def lying(st, size, nu, nv):
    """Skin of a flat stone: rays from its middle, spread evenly over its outline rather than over the angle."""
    a = np.arange(nu) / nu * math.tau
    e = np.linspace(-math.pi / 2, math.pi / 2, nv)
    e = e - 0.22 * np.sin(2 * e)
    dr = np.array([[(math.sin(b) * math.cos(x) * size[0], math.sin(x) * size[1], math.cos(b) * math.cos(x) * size[2]) for b in a] for x in e])
    dr = dr / np.linalg.norm(dr, axis=-1, keepdims=True)
    t = march(st.sdf, np.zeros_like(dr), dr, 3.2)
    p = dr * t[..., None]
    n = normals(st.sdf, p)
    q, h = st.push(p, n)
    moss = np.clip(noise_at(q, st.off + 15.0, 0.9, 3) * 1.6 + n[..., 1] * 0.75 - 0.35, 0, 1)
    mb = MB()
    for i in range(nv):
        for j in range(nu):
            k = (0.78 + 0.2 * (n[i, j, 1] * 0.5 + 0.5)) * (1 + 0.2 * float(np.clip(h[i, j], -1, 1)))
            c = mix(shade(GREY, k), shade((0.42, 0.46, 0.28), 0.6 + 0.5 * k), 0.55 * float(moss[i, j]))
            mb.add(q[i, j], n[i, j], tuple(min(1.0, max(0.0, float(x))) for x in c))
    for i in range(nv - 1):
        for j in range(nu):
            j1 = (j + 1) % nu
            mb.quad(i * nu + j, i * nu + j1, (i + 1) * nu + j1, (i + 1) * nu + j)
    return mb


# ------------------------------------------------------------------ the natural arch
def stone_arch(emit):
    """Sea-worn arch about 11 m wide; the opening is roughly 5 m wide and 3.6 m high, along Z."""
    spine = [(-5.0, -1.6, 0.4), (-4.5, 0.6, 0.2), (-3.9, 2.5, -0.1), (-2.7, 4.2, -0.2), (-1.0, 5.15, 0.05), (0.9, 5.3, 0.2), (2.6, 4.5, 0.15), (3.8, 2.8, -0.1), (4.4, 0.8, -0.2), (4.7, -1.6, 0.0)]
    rad = [2.0, 1.65, 1.32, 1.08, 0.92, 0.95, 1.12, 1.35, 1.6, 1.85]
    P = np.array(spine)
    # a smooth line through the spine
    def cr(t):
        i = min(int(t), len(P) - 2); f = t - i
        a, b, c, d = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
        q = 0.5 * ((2 * b) + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3)
        return q, rad[i] + (rad[i + 1] - rad[i]) * (f * f * (3 - 2 * f))
    nu, nv = 72, 120
    line = [cr(t) for t in np.linspace(0, len(P) - 1.0001, nv)]
    C = np.array([q for q, _ in line]); R = np.array([r for _, r in line])
    T = np.gradient(C, axis=0); T = T / np.linalg.norm(T, axis=1, keepdims=True)
    Z = np.array([0, 0, 1.0])
    B = np.cross(T, Z); B = B / np.linalg.norm(B, axis=1, keepdims=True); Z = np.cross(B, T)
    a = np.arange(nu) / nu * math.tau
    ring = np.cos(a)[None, :, None] * B[:, None, :] + np.sin(a)[None, :, None] * 1.28 * Z[:, None, :]
    p = C[:, None, :] + ring * R[:, None, None]
    out = ring / np.linalg.norm(ring, axis=-1, keepdims=True)
    off = v3(3.3, 8.1, 1.7)
    big = noise_at(p, off, 0.3, 4)
    mid = noise_at(p, off + 5, 0.95, 4)
    fine = noise_at(p, off + 11, 3.4, 3)
    y = p[..., 1] + 0.7 * noise_at(p, off + 17, 0.22, 2) + 0.12 * p[..., 0]                  # the beds dip a little
    bed = np.abs((y * 0.85) % 1.0 - 0.5) * 2
    bed = np.clip(bed * 2.2 - 0.6, 0, 1)                                                     # hard ledges, soft joints between
    thin = np.abs((y * 3.4) % 1.0 - 0.5) * 2
    q = p + out * (0.55 * big + 0.3 * mid + 0.07 * fine + 0.2 * (bed - 0.6) + 0.045 * (thin - 0.5))[..., None]
    du = np.roll(q, -1, 1) - np.roll(q, 1, 1); dv = np.gradient(q, axis=0)
    n = np.cross(du, dv); n = n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
    if float(np.sum(n * out)) < 0:
        n = -n
    moss = np.clip(noise_at(q, off + 23, 0.5, 3) * 1.4 + n[..., 1] * 0.95 - 0.5, 0, 1)
    rk = MB()
    S = (0.78, 0.72, 0.63)
    for i in range(nv):
        for j in range(nu):
            k = 0.62 + 0.26 * float(bed[i, j]) + 0.06 * float(thin[i, j]) + 0.12 * float(np.clip(q[i, j, 1] / 6, 0, 1)) + 0.18 * float(mid[i, j])
            c = mix((S[0] * k + 0.05 * float(big[i, j]), S[1] * k, S[2] * k - 0.05 * float(big[i, j])), (0.36 * (0.5 + 0.6 * k), 0.42 * (0.5 + 0.6 * k), 0.22 * (0.5 + 0.6 * k)), 0.7 * float(moss[i, j]))
            if q[i, j, 1] < 0.9:
                c = shade(c, 0.8 + 0.22 * max(0.0, float(q[i, j, 1])))
            rk.add(q[i, j], n[i, j], tuple(min(1.0, max(0.0, float(x))) for x in c))
    for i in range(nv - 1):
        for j in range(nu):
            j1 = (j + 1) % nu
            rk.quad(i * nu + j, i * nu + j1, (i + 1) * nu + j1, (i + 1) * nu + j)
    if float(np.sum(np.cross(q[1, 0] - q[0, 0], q[0, 1] - q[0, 0]) * out[0, 0])) > 0:
        rk.f = [tuple(reversed(f)) for f in rk.f]
    for (x, z, s, seed) in ((6.6, 1.6, (1.1, 0.7, 0.8), 41), (-6.8, -1.2, (1.2, 0.85, 0.95), 42), (-6.2, 2.0, (0.7, 0.45, 0.6), 43), (5.9, -2.2, (0.65, 0.5, 0.55), 44), (3.0, 2.6, (0.4, 0.3, 0.45), 45)):
        st = Stone(slab_sdf(s, seed, 9, 0.1, 0.15), seed, rough=0.08, chip=0.02, scale=1.1)
        rk.merge(lying(st, s, 30, 20), M=rot_y(seed * 1.3), t=v3(x, 0.5 + s[1] * 0.25, z))
    emit('stoneArch', 'rock', 0, rk, custom_normals=False, sharp_angle=50)


def build_stone(emit):
    stone_head(emit, 'stoneHeadA', 5, 3.4, True, True)
    stone_head(emit, 'stoneHeadB', 8, 2.7, False, False)
    standing_stones(emit)
    dolmen(emit)
    stone_arch(emit)
