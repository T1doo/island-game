"""Round things modelled as distance fields: soft shapes are melted into each other, turned into triangles and thinned out.

A shape is a function P -> (d, c): for points P (n x 3, metres, Y up) the distance to its skin and the colour (sRGB) there. Melt
collects parts into one. `carve` gives an MB whose normals come from the field itself, so that few triangles look smooth.
Needs scikit-image (marching cubes), and node with ASSET_TOOLS set for thin.mjs.
"""
import os
import subprocess
import tempfile

import numpy as np
from kit import MB
from skimage.measure import marching_cubes


def ell(P, c, r, M=None):
    """Ellipsoid with half axes r, turned by M."""
    q = P - np.array(c, float)
    if M is not None:
        q = q @ M
    r = np.array(r, float)
    a, b = np.linalg.norm(q / r, axis=1), np.linalg.norm(q / r**2, axis=1)
    return np.where(b > 1e-6, a * (a - 1) / np.maximum(b, 1e-6), -r.min())


def bow(points, n=5):
    """Points (x, y, z, r) joined by a smooth curve."""
    p = np.array(points, float)
    p = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        for k in range(n):
            t = k / n
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
    return np.array(out + [p[-2]])


def limb(P, pts, squash=(1, 1, 1), at=None):
    """A bar of changing thickness along (x, y, z, r) points; `squash` flattens it about `at` (its first point)."""
    pts = np.array(pts, float)
    s = np.array(squash, float)
    o = pts[0, :3] if at is None else np.array(at, float)
    Q = (P - o) / s
    A = (pts[:, :3] - o) / s
    best = np.full(len(P), 1e9)
    for a, b, ra, rb in zip(A, A[1:], pts[:, 3], pts[1:, 3]):
        ab = b - a
        t = np.clip(((Q - a) @ ab) / max(1e-9, ab @ ab), 0, 1)
        best = np.minimum(best, np.linalg.norm(Q - a - t[:, None] * ab, axis=1) - (ra + (rb - ra) * t))
    return best * s.min()


def fin(P, root, tip, chord, thick, lean=(0, 0, -1), sweep=0.0):
    """A blade from root to tip: `chord` = half its width at the root, along `lean`; it narrows and sweeps towards the tip."""
    root, tip = np.array(root, float), np.array(tip, float)
    L = np.linalg.norm(tip - root)
    u = (tip - root) / L
    w = np.array(lean, float)
    w = w - (w @ u) * u
    w /= np.linalg.norm(w)
    n = np.cross(u, w)
    q = P - root
    a, b, c = q @ u, q @ w, q @ n
    t = np.clip(a / L, 0, 1)
    b = b - sweep * t * t
    half = chord * np.sqrt(np.maximum(1 - t**2.2, 0)) * (1 - .25 * t) + 1e-3
    flat = thick * (1 - .5 * t)
    k = (np.abs(b / half)**2.6 + np.abs(c / flat)**2.6)**(1 / 2.6)
    side = (k - 1) * np.minimum(flat, half)
    out = np.maximum(np.maximum(a - L, -a), 0)
    return np.sqrt(np.maximum(side, 0)**2 + out**2) + np.minimum(side, 0) * (out == 0)


class Melt:
    """Parts melted together; each keeps its colour up to where it meets the next."""

    def __init__(self, P):
        self.P, self.d, self.c = P, np.full(len(P), 1e9), np.zeros((len(P), 3))

    def add(self, d, col, k=.05, edge=.18):
        """k: how wide the seam is rounded; edge: how softly the colours meet."""
        col = np.broadcast_to(np.array(col, float), self.c.shape)
        h = np.clip(.5 + .5 * (self.d - d) / max(k, 1e-6), 0, 1)
        self.d = np.minimum(np.where(h >= 1, d, np.where(h <= 0, self.d, self.d * (1 - h) + d * h - k * h * (1 - h))), 1e9)
        m = np.clip((h - .5) / edge + .5, 0, 1)[:, None]
        self.c = self.c * (1 - m) + col * m
        return self

    def cut(self, d, k=.02, col=None):
        """Take a shape away."""
        h = np.clip(.5 - .5 * (self.d + d) / k, 0, 1)
        self.d = self.d * (1 - h) - d * h + k * h * (1 - h)
        if col is not None:
            self.c = self.c * (1 - h[:, None]) + np.array(col) * h[:, None]
        return self

    def done(self):
        return self.d, self.c


def blend(a, b, t):
    t = np.clip(t, 0, 1)[:, None]
    return np.array(a) * (1 - t) + np.array(b) * t


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def carve(shape, lo, hi, tris, h=.018, mb=None, dark=.16):
    """The skin of `shape` between the corners lo and hi, thinned to about `tris` triangles. dark: how much hollows and undersides are shaded."""
    lo, hi = np.array(lo, float), np.array(hi, float)
    n = np.ceil((hi - lo) / h).astype(int) + 1
    ax = [lo[k] + np.arange(n[k]) * h for k in range(3)]
    # first roughly, then only near the skin
    c = 4
    cx = [a[::c] for a in ax]
    G = np.stack(np.meshgrid(*cx, indexing='ij'), -1).reshape(-1, 3)
    rough = shape(G)[0].reshape([len(a) for a in cx])
    near = np.abs(rough) < h * c * 2.2
    full = np.repeat(np.repeat(np.repeat(rough, c, 0), c, 1), c, 2)[:n[0], :n[1], :n[2]]
    mask = np.repeat(np.repeat(np.repeat(near, c, 0), c, 1), c, 2)[:n[0], :n[1], :n[2]]
    idx = np.argwhere(mask)
    if len(idx) == 0:
        raise ValueError('nothing there')
    full = full.astype(np.float32)
    full[mask] = shape(lo + idx * h)[0]
    v, f, _, _ = marching_cubes(np.pad(full, 1, constant_values=h * 4), 0)
    v = lo + (v - 1) * h
    e = h * .5

    def normals(V):
        N = np.stack([shape(V + np.eye(3)[k] * e)[0] - shape(V - np.eye(3)[k] * e)[0] for k in range(3)], 1)
        return N / np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]
    V, F = v, f
    N = normals(V)
    d, col = shape(V)
    V = V - N * np.clip(d, -h, h)[:, None]
    if len(F) > tris:
        with tempfile.TemporaryDirectory() as t:
            with open(t + '/a', 'wb') as o:
                o.write(np.array([len(V), len(F)], '<u4').tobytes() + np.concatenate([V, N, col], 1).astype('<f4').tobytes() + F.astype('<u4').tobytes())
            subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'thin.mjs'), t + '/a', t + '/b', str(tris)], check=True)
            F = np.fromfile(t + '/b', '<u4').reshape(-1, 3)
        used, F = np.unique(F, return_inverse=True)
        F = F.reshape(-1, 3)
        V, N, col = V[used], N[used], col[used]
    # which way round the triangles lie
    a = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    if (a * N[F[:, 0]]).sum() < 0:
        F = F[:, ::-1]
    hollow = np.clip((shape(V + N * .07)[0]) / .07, 0, 1)
    lit = (1 - dark + dark * hollow) * (1 - dark * .8 * np.clip(-N[:, 1], 0, 1))
    mb = mb if mb is not None else MB()
    base = len(mb.v)
    for p, q, k, l in zip(V, N, col, lit):
        mb.add(p, q, np.clip(k * l, 0, 1), (0, 0), (0, 0), (0, 0), True)
    for t in F:
        mb.tri(*(base + int(i) for i in t))
    return mb
