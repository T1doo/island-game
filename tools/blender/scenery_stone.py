"""Hewn and weathered stone for the trail, the summit and the village (the natural stones are in stonework.py).

Every shape is a distance function (numpy, a whole grid at a time). `skin` shoots rays from an axis inside the stone and
stops them where they leave it, which gives an even mesh without seams or parts that cross; the weathering is a noise
that pushes the finished surface along its normal."""
import math

import numpy as np

from kit import MB, fnoise, mix, norm, shade, v3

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
