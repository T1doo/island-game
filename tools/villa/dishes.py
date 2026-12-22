"""The dishes and drinks of the restaurant, the café and the bars: python tools/villa/dishes.py [--only id,id] [--shot dir]
Writes $VILLA_TMP/dishes.glb; then  node tools/villa/pack.mjs /tmp/villa/dishes.glb public/villa/dishes.glb small

Everything is modelled at life size and coloured per vertex, with contact shading worked into the colours, so all the
dishes share a handful of materials and need no textures. Coordinates are the game's: y up, the table top at y = 0, +z
towards the guest. One node per part, named `<dish>__<part>`:
  base      what stays on the table to the end
  p0, p1…   the portions, in the order they are eaten
  bite      the morsel that goes to the mouth, at the origin
  tool      the fork or spoon it sits on, the handle towards -z
  held      the glass or cup with its garnish: what the hand lifts (the saucer and the teapot are `base`)
  drink     the liquid; its outline is read back by src/game/dining/food.ts, which lowers it as it is drunk
  float     what swims on the liquid and sinks with it
"""
import math
import os
import sys
import time

import bpy          # before bmesh and mathutils, which it brings along
import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

PI = math.pi
TAU = 2 * PI


# ====================================================================== colour and noise
def rgb(h):
    """sRGB hex to linear, the space of glTF vertex colours."""
    c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def mix(a, b, t):
    a = rgb(a) if isinstance(a, int) else np.asarray(a)
    b = rgb(b) if isinstance(b, int) else np.asarray(b)
    t = np.clip(np.asarray(t, float), 0, 1)[..., None]
    return a * (1 - t) + b * t


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(p, freq, seed=0, octaves=1):
    """Value noise, 0..1, at the points p (n, 3)."""
    out, amp, total = 0.0, 1.0, 0.0
    for o in range(octaves):
        q = np.asarray(p) * freq * 2 ** o + 31.7 * (seed + o) + 100
        i = np.floor(q).astype(np.int64)
        f = q - i
        f = f * f * (3 - 2 * f)
        v = 0.0
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    h = (i[..., 0] + dx) * 374761393 + (i[..., 1] + dy) * 668265263 + (i[..., 2] + dz) * 2147483647 + seed * 974711
                    h = (h ^ (h >> 13)) * 1274126177
                    h = ((h ^ (h >> 16)) & 0xffff) / 65535.0
                    w = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
                    v = v + h * w
        out, amp, total = out + v * amp, amp * 0.5, total + amp
    return out / total


def speckled(base, spot, freq, cut, seed=0, soft=0.06):
    """Colour function: `base` with spots of `spot` where the noise is above `cut`."""
    return lambda p, *_: mix(base, spot, smooth(cut, cut + soft, noise(p, freq, seed)))


def mottled(a, b, freq, seed=0, octaves=2):
    return lambda p, *_: mix(a, b, smooth(0.25, 0.75, noise(p, freq, seed, octaves)))


# ====================================================================== meshes
def rot(x=0.0, y=0.0, z=0.0):
    """Rotation matrix from Euler angles, as three.js orders them (XYZ)."""
    cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    return np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])


def spline(pts, n):
    """n points along a smooth curve through pts."""
    p = np.asarray(pts, float)
    if len(p) == 2:
        return p[0] + (p[1] - p[0]) * np.linspace(0, 1, n)[:, None]
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    t = np.linspace(0, len(p) - 1 - 1e-9, n)
    i = t.astype(int)
    f = (t - i)[:, None]
    a, b, c, d = q[i], q[i + 1], q[i + 2], q[i + 3]
    return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)


class Part:
    """A pile of triangles and quads with a colour per vertex and a material per face."""

    def __init__(self):
        self.v, self.c, self.f, self.m, self.n = [], [], [], [], 0

    def add(self, verts, cols, faces, mat, at=(0, 0, 0), turn=None, s=1.0):
        verts = np.asarray(verts, float) * s
        if turn is not None:
            verts = verts @ (rot(*turn) if not isinstance(turn, np.ndarray) else turn).T
        cols = np.asarray(cols, float)
        if cols.ndim == 1:
            cols = np.tile(cols, (len(verts), 1))
        if cols.shape[1] == 3:
            cols = np.hstack([cols, np.ones((len(cols), 1))])
        self.v.append(verts + np.asarray(at, float))
        self.c.append(cols)
        self.f += [tuple(int(i) + self.n for i in f) for f in faces]
        self.m += [mat] * len(faces)
        self.n += len(verts)
        return self

    def merge(self, other, at=(0, 0, 0), turn=None, s=1.0):
        """Put a copy of another part into this one."""
        v, c = np.vstack(other.v) * s, np.vstack(other.c)
        if turn is not None:
            v = v @ rot(*turn).T
        self.v.append(v + np.asarray(at, float)); self.c.append(c)
        self.f += [tuple(i + self.n for i in f) for f in other.f]
        self.m += other.m
        self.n += len(v)
        return self

    # ---- shapes; `col` is a hex colour or a function of the local points returning linear colours
    def paint(self, col, p, *extra):
        return np.tile(rgb(col), (len(p), 1)) if isinstance(col, int) else np.asarray(col(p, *extra))

    def sheet(self, P, col, mat, wrap=False, flip=False, **kw):
        """A grid of points (rows, columns, 3); `wrap` closes the columns."""
        r, n = P.shape[:2]
        idx = np.arange(r * n).reshape(r, n)
        faces = []
        for i in range(r - 1):
            for j in range(n if wrap else n - 1):
                k = (j + 1) % n
                f = (idx[i, j], idx[i + 1, j], idx[i + 1, k], idx[i, k])
                faces.append(f[::-1] if flip else f)
        p = P.reshape(-1, 3)
        return self.add(p, self.paint(col, p), faces, mat, **kw)

    def lathe(self, prof, col, mat, seg=48, n=None, sx=1.0, sz=1.0, wave=None, **kw):
        """Turn an outline [(r, y)…] about the y axis, drawn from the bottom outwards; `n` smooths it to n points."""
        prof = np.asarray(prof, float)
        if n:
            prof = spline(prof, n)
        a = np.linspace(0, TAU, seg, endpoint=False)
        r = np.maximum(prof[:, 0], 0)[:, None]
        if wave is not None:
            r = r * wave(a, prof[:, 1:2])
        P = np.stack([r * np.sin(a) * sx, np.broadcast_to(prof[:, 1:2], (len(prof), seg)), r * np.cos(a) * sz], -1)
        return self.sheet(P, col, mat, wrap=True, flip=True, **kw)

    def tube(self, path, radii, col, mat, seg=10, n=None, flat=1.0, shape=None, cap=True, capcol=None, **kw):
        """A tube along a path; radii per point (or one), `flat` squashes it, `shape(angle, t)` modulates it."""
        path = spline(path, n) if n else np.asarray(path, float)
        k = len(path)
        t = np.linspace(0, 1, k)
        rad = np.full(k, radii, float) if np.isscalar(radii) else (np.interp(t, np.linspace(0, 1, len(radii)), radii))
        d = np.gradient(path, axis=0)
        d /= np.linalg.norm(d, axis=1)[:, None] + 1e-12
        up = np.array([0, 1, 0.0]) if abs(d[0][1]) < 0.9 else np.array([1.0, 0, 0])
        a = np.linspace(0, TAU, seg, endpoint=False)
        P = np.zeros((k, seg, 3))
        for i in range(k):
            side = np.cross(d[i], up); side /= np.linalg.norm(side) + 1e-12
            up = np.cross(side, d[i])
            rr = rad[i] * (shape(a, t[i]) if shape else 1.0) * np.ones(seg)
            P[i] = path[i] + np.outer(np.cos(a) * rr, side) + np.outer(np.sin(a) * rr * flat, up)
        self.sheet(P, (lambda p: col(p, np.repeat(t, seg))) if callable(col) else col, mat, wrap=True, flip=True, **kw)
        if cap:
            for i, fl in ((0, True), (k - 1, False)):
                pts = np.vstack([path[i][None], P[i] * 0.55 + path[i] * 0.45, P[i]])
                f = [(0, 1 + j, 1 + (j + 1) % seg) for j in range(seg)] + [(1 + j, 1 + seg + j, 1 + seg + (j + 1) % seg, 1 + (j + 1) % seg) for j in range(seg)]
                cc = capcol if capcol is not None else ((lambda p, i=i: col(p, np.full(len(p), t[i]))) if callable(col) else col)
                self.add(pts, self.paint(cc, pts), [q if fl else q[::-1] for q in f], mat, **kw)
        return self

    def solid(self, fn, col, mat, n=8, **kw):
        """The surface of the cube -1..1 bent into any shape: fn(points on the cube) -> points."""
        nn = (n, n, n) if isinstance(n, int) else n
        for ax in range(3):
            u, w = (ax + 1) % 3, (ax + 2) % 3
            for s in (-1, 1):
                gu, gw = np.meshgrid(np.linspace(-1, 1, nn[u] + 1), np.linspace(-1, 1, nn[w] + 1), indexing='ij')
                q = np.zeros(gu.shape + (3,))
                q[..., ax], q[..., u], q[..., w] = s, gu, gw
                cube = q.reshape(-1, 3)
                p = fn(cube)
                idx = np.arange(len(p)).reshape(gu.shape)
                f = [(idx[i, j], idx[i + 1, j], idx[i + 1, j + 1], idx[i, j + 1]) for i in range(nn[u]) for j in range(nn[w])]
                self.add(p, self.paint(col, p, cube) if not callable(col) else np.asarray(col(p, cube)), f if s > 0 else [q[::-1] for q in f], mat, **kw)
        return self

    def blob(self, size, col, mat, e=2.0, n=8, bump=0.0, freq=60.0, seed=0, **kw):
        """Ellipsoid (e = 2) to rounded box (e = 5 and up), half sizes `size`, with a bumpy skin."""
        size = np.asarray((size,) * 3 if np.isscalar(size) else size, float)

        def fn(q):
            d = q / (np.sum(np.abs(q) ** e, axis=1) ** (1 / e))[:, None]
            p = d * size
            if bump:
                p = p * (1 + bump * (2 * noise(p, freq, seed, 2) - 1))[:, None]
            return p
        return self.solid(fn, (lambda p, c: col(p)) if callable(col) else col, mat, n, **kw)

    def leaf(self, length, width, col, mat='food', curl=0.4, fold=0.3, n=8, tip=1.0, **kw):
        """A leaf from the origin along +z, midrib up."""
        t = np.linspace(0, 1, n + 1)
        w = np.linspace(-1, 1, 7)
        half = width * np.sin(PI * np.clip(t, 0, 1) ** tip) ** 0.8 * 0.5
        P = np.zeros((n + 1, 7, 3))
        P[..., 0] = half[:, None] * w
        P[..., 1] = (curl * length * t ** 2)[:, None] * -0.5 + np.abs(w) * half[:, None] * fold + 0.02 * length * np.sin(t * 16)[:, None] * np.abs(w)
        P[..., 2] = (length * t)[:, None]
        dark = col if isinstance(col, int) else col[0]
        light = mix(col, 0xe8f3b0, 0.35) if isinstance(col, int) else rgb(col[1])
        vein = np.tile(np.abs(w), n + 1)
        self.sheet(P, lambda p: mix(light, dark, smooth(0.0, 0.3, vein)), mat, **kw)
        return self


# ====================================================================== shared pieces
STONE, EDGE = 0xcfc9bd, 0x8a6a4a


def glaze(p, *_):
    """Stoneware, a little warmer where the glaze runs thick."""
    return mix(STONE, 0xc2b8a4, 0.5 * noise(p, 30, 3))


def rimmed(top, width=0.0016):
    return lambda p, *_: mix(glaze(p), EDGE, smooth(top - width, top - width * 0.4, p[:, 1]))


def plate(part, s=1.0, sx=1.0, y=0.0):
    prof = [(0.0, 0.003), (0.072 * s, 0.003), (0.076 * s, 0.0), (0.082 * s, 0.0), (0.088 * s, 0.003), (0.118 * s, 0.009), (0.1385 * s, 0.0176), (0.1405 * s, 0.0185), (0.143 * s, 0.0205),
            (0.1425 * s, 0.0222), (0.1395 * s, 0.0218), (0.1375 * s, 0.0207), (0.116 * s, 0.0125), (0.092 * s, 0.0085), (0.08 * s, 0.0078), (0.04 * s, 0.0078), (0.0, 0.0078)]
    part.lathe(prof, rimmed(0.0222), 'glaze', seg=72, sx=sx, at=(0, y, 0))


PY = 0.0082          # the top of a plate


def bowl(part, r, h, col, inner=None, at=(0, 0, 0), foot=0.45, seg=56):
    out = [(0, 0.002), (r * foot * 0.9, 0.002), (r * foot * 0.93, 0), (r * foot, 0), (r * foot * 1.02, 0.004), (r * 0.72, h * 0.22), (r * 0.92, h * 0.6), (r * 0.99, h * 0.93), (r, h * 0.965), (r * 0.992, h), (r * 0.968, h * 0.985), (r * 0.955, h * 0.94),
           (r * 0.88, h * 0.6), (r * 0.66, h * 0.25), (r * 0.36, h * 0.13), (0, h * 0.12)]
    base = col

    def paint(p, *_):
        c = mix(base, mix(base, 0x3a2e24, 0.35), 0.6 * noise(p, 40, 5))
        return mix(c, EDGE, smooth(h * 0.955, h * 0.985, p[:, 1]))
    part.lathe(out, paint, 'glaze', seg=seg, at=at)


def rice_grains(part, n, spot, seed, col=(0xf3ead2, 0xfffaf0), size=0.0033):
    """Grains lying on a surface: spot(i, rnd) -> (point, normal)."""
    r = np.random.default_rng(seed)
    t = np.array([-1, -0.62, 0.62, 1.0])
    a = np.linspace(0, TAU, 4, endpoint=False)
    unit = np.stack([np.sqrt(np.clip(1 - t ** 2, 0, 1))[:, None] * np.cos(a) * 0.36, np.sqrt(np.clip(1 - t ** 2, 0, 1))[:, None] * np.sin(a) * 0.36, np.broadcast_to(t[:, None], (4, 4))], -1)
    for i in range(n):
        p, nrm = spot(i, r)
        nrm = np.asarray(nrm, float); nrm /= np.linalg.norm(nrm)
        p = np.asarray(p) + nrm * size * 0.22
        d = np.cross(nrm, r.normal(size=3)); d /= np.linalg.norm(d) + 1e-9
        d = d + nrm * r.uniform(-0.45, 0.45); d /= np.linalg.norm(d)
        s = np.cross(nrm, d); s /= np.linalg.norm(s) + 1e-9
        M = np.stack([s, np.cross(d, s), d], 1)
        k = r.random()
        part.sheet(unit, lambda q: np.tile(mix(col[0], col[1], np.array([k]))[0], (len(q), 1)), 'food', wrap=True, flip=True, at=p, turn=M, s=size * r.uniform(0.85, 1.15))


def dome_spot(cx, cz, y, rx, h, rz=None):
    """Random points on a dome with their normals, for grains and crumbs."""
    rz = rz or rx

    def spot(i, r):
        a, u = r.uniform(0, TAU), math.sqrt(r.random()) * 0.985
        e = math.sqrt(1 - u * u)
        return (cx + rx * u * math.cos(a), y + h * e, cz + rz * u * math.sin(a)), (u * math.cos(a) / rx, e / h, u * math.sin(a) / rz)
    return spot


def shrimp(part, at, turn, s=1.0, seed=0):
    """A peeled, cooked prawn curled on its side, tail on."""
    n = 34
    t = np.linspace(0, 1, n)
    a = 0.35 + t * 4.2
    R = 0.0175 * (1 - 0.16 * t)
    path = np.stack([np.cos(a) * R, 0.0035 * np.sin(t * 5), np.sin(a) * R], 1)
    seg = np.abs(((t * 6.2) % 1.0) - 0.5) * 2
    rad = 0.0078 * (np.interp(t, [0, 0.08, 0.3, 0.7, 0.93, 1], [0.55, 0.95, 1.08, 0.86, 0.5, 0.34])) * (1 - 0.1 * seg ** 4)

    def col(p, tt):
        band = np.abs(((tt * 6.2) % 1.0) - 0.5) * 2
        c = mix(0xf7cfae, 0xe8703a, 0.9 * smooth(0.35, 0.95, band) * (0.6 + 0.4 * noise(p, 260, seed)))
        out = smooth(0.0145, 0.024, np.hypot(p[:, 0], p[:, 2]))
        return mix(c, 0xe0592a, 0.55 * out)
    part.tube(path, rad, col, 'wet', seg=12, flat=0.92, at=at, turn=turn, s=s)
    end, d = path[-1], path[-1] - path[-2]
    yaw = math.atan2(d[0], d[2])
    M = rot(*turn)
    for k in (-0.55, 0.0, 0.55):
        f = Part().leaf(0.0135, 0.0062, (0xd9451f, 0xf29a62), 'wet', curl=-0.1, fold=0.15, n=5, tip=0.6)
        v = np.vstack(f.v) @ rot(0, yaw + k, 0).T + end
        part.add((v * s) @ M.T, np.vstack(f.c), f.f, 'wet', at=at)


def herb(part, at, yaw=0.0, s=1.0, col=(0x2f7a2c, 0x7dbb55), tilt=0.15, leaves=3):
    """A small sprig: parsley, coriander or mint."""
    for i in range(leaves):
        a = (i - (leaves - 1) / 2) * 1.0
        part.leaf(0.017 * s, 0.0105 * s, col, 'food', curl=0.5, fold=0.35, n=6, at=at, turn=rot(0, yaw + a, 0) @ rot(-tilt - 0.1 * i, 0, 0))


def ring_of(part, r, thick, col, inner, at, turn, mat='wet', seg=14):
    """A slice of chilli or spring onion."""
    a = np.linspace(0, TAU, 9)
    path = [(math.cos(x) * r, 0, math.sin(x) * r) for x in np.linspace(0, TAU, seg + 1)]
    part.tube(path, thick, col, mat, seg=6, flat=1.3, cap=False, at=at, turn=turn)


CITRUS = {'lemon': (0xf2cf1d, 0xf9f1c8, 0xf6dc4e), 'orange': (0xf08a12, 0xfbe8c4, 0xf79a25), 'lime': (0x4f9a2c, 0xeef4cf, 0xb9d45e)}


def citrus(part, kind, r=0.026, thick=0.005, at=(0, 0, 0), turn=(0, 0, 0), start=0.0, sweep=TAU, wedges=9):
    """A wheel of citrus lying flat: rind, pith and flesh in segments, painted on a fine grid."""
    rind, pith, flesh = CITRUS[kind]
    nr, na = 14, 90 if sweep > 4 else 50
    rr = np.concatenate([np.linspace(0, 0.8, nr - 5), [0.86, 0.905, 0.94, 0.975, 1.0]])
    a = start + np.linspace(0, sweep, na, endpoint=sweep < TAU - 1e-6)

    def face(p, *_):
        rad, ang = np.hypot(p[:, 0], p[:, 2]) / r, (np.arctan2(p[:, 0], p[:, 2]) - start) % TAU
        w = np.abs(((ang / TAU * wedges) % 1) - 0.5) * 2                              # 1 on the membranes
        mem = smooth(1 - 0.10 / np.maximum(rad, 0.12), 1 - 0.04 / np.maximum(rad, 0.12), w)
        fl = mix(flesh, mix(flesh, 0xffffff, 0.35), noise(np.stack([np.sin(ang) * 6, rad * 1.2, np.cos(ang) * 6], 1), 6, 2))
        c = mix(fl, pith, np.maximum(mem, smooth(0.84, 0.88, rad)))
        c = mix(c, pith, smooth(0.13, 0.07, rad))
        return mix(c, rind, smooth(0.93, 0.965, rad))
    M = turn if isinstance(turn, np.ndarray) else rot(*turn)
    wrap = sweep >= TAU - 1e-6
    for s in (1, -1):
        dome = (0.5 + 0.12 * (1 - rr ** 2) - 0.12 * smooth(0.95, 1, rr)) * thick
        P = np.stack([rr[:, None] * r * np.sin(a), np.broadcast_to((s * dome)[:, None], (nr, na)), rr[:, None] * r * np.cos(a)], -1)
        part.sheet(P, face, 'wet', wrap=wrap, flip=s < 0, at=at, turn=M)
    yy = np.array([-0.38, -0.2, 0, 0.2, 0.38]) * thick
    bulge = np.array([1, 1.012, 1.016, 1.012, 1])
    P = np.stack([bulge[:, None] * r * np.sin(a), np.broadcast_to(yy[:, None], (5, na)), bulge[:, None] * r * np.cos(a)], -1)
    part.sheet(P, lambda p: mix(rind, mix(rind, 0x000000, 0.12), noise(p, 900, 4)), 'wet', wrap=wrap, flip=True, at=at, turn=M)
    if not wrap:
        for ang, fl in ((a[0], True), (a[-1], False)):
            P = np.stack([np.stack([rr * r * math.sin(ang), np.full(nr, y * thick * 1.18), rr * r * math.cos(ang)], -1) for y in (-0.42, 0, 0.42)], 1)
            part.sheet(P, lambda p: mix(flesh, rind, smooth(0.9, 0.97, np.hypot(p[:, 0], p[:, 2]) / r)), 'wet', flip=fl, at=at, turn=M)


def fork(part, back=0.0, spoon=False):
    """Cutlery for a bite at the origin: the head behind the morsel, the handle towards -z."""
    steel = 0xb9b6ae
    if spoon:
        a = np.linspace(0, 1, 9)
        P = np.stack([np.stack([math.sin(x) * a * 0.0125, 0.0055 * a ** 2 - 0.0095, math.cos(x) * a * 0.018], -1) for x in np.linspace(0, TAU, 24, endpoint=False)], 1)
        part.sheet(P, steel, 'metal', wrap=True, flip=True)
        part.sheet(P - (0, 0.0009, 0), steel, 'metal', wrap=True)
        path = [(0, -0.004, -0.017), (0, 0.001, -0.03), (0, 0.003, -0.07), (0, -0.002, -0.125)]
    else:
        for x in (-0.0066, -0.0022, 0.0022, 0.0066):
            part.tube([(x, 0.0008, 0.0065), (x, -0.0035, 0.0), (x, -0.004, -0.018)], [0.0005, 0.0011, 0.0012], steel, 'metal', seg=6, n=9)
        part.solid(lambda q: np.stack([q[:, 0] * (0.0079 - 0.0028 * (1 - q[:, 2]) ** 2 / 2), q[:, 1] * 0.0009 - 0.0037 + 0.0018 * (1 - q[:, 2]) / 2, -0.026 + q[:, 2] * 0.0095], 1), steel, 'metal', (6, 1, 6))
        path = [(0, -0.002, -0.034), (0, 0.002, -0.05), (0, 0.003, -0.08), (0, -0.002, -0.13)]
    part.tube(path, [0.0018, 0.0016, 0.0024, 0.0042, 0.0036], steel, 'metal', seg=10, n=18, flat=0.5)


# ====================================================================== glasses
GLASSC = 0xdfeef0


def glassware(part, prof, alpha=0.16):
    """A glass from its outer outline [(r, y)…] bottom to rim; the wall is 1.2 mm, denser at rim and foot."""
    prof = np.asarray(prof, float)
    top = prof[-1, 1]

    def col(p, *_):
        y = p[:, 1]
        k = np.maximum(smooth(top - 0.004, top - 0.001, y) * 0.5, smooth(0.008, 0.0, y) * 0.35)
        return np.hstack([np.tile(rgb(GLASSC), (len(p), 1)), (alpha + k)[:, None]])
    part.lathe(prof, col, 'glass', seg=56)
    inner = prof[prof[:, 0] > 0.004].copy()
    return top


def outline(prof, n=40):
    p = spline(prof, n)
    p[:, 0] = np.maximum(p[:, 0], 0)
    return p


def liquid(part, prof, y0, y1, col, wall=0.0016, top=None, seg=48, mat='liquid'):
    """The drink inside an outline from y0 to y1, with a surface that climbs a little at the glass."""
    prof = np.asarray(prof)
    ys = np.linspace(y0, y1, 22)
    order = np.argsort(prof[:, 1], kind='stable')
    rs = np.maximum(np.interp(ys, prof[order, 1], prof[order, 0]) - wall, 0.001)
    part.lathe([(0, y0)] + [(r, y) for r, y in zip(rs, ys)], col, mat, seg=seg)
    r = rs[-1]
    rr = np.linspace(0, 1, 30) if top else np.array([0, 0.3, 0.6, 0.85, 0.95, 1.0])
    a = np.linspace(0, TAU, 96 if top else seg, endpoint=False)
    y = y1 - 0.0011 * (1 - smooth(0.86, 1.0, rr))
    P = np.stack([rr[:, None] * r * np.sin(a), np.broadcast_to(y[:, None], (len(rr), len(a))), rr[:, None] * r * np.cos(a)], -1)
    part.sheet(P, top or col, mat, wrap=True)
    return r


def ice(part, spots, size=0.0105, seed=1):
    r = np.random.default_rng(seed)
    for (x, y, z) in spots:
        c = lambda p: np.hstack([np.tile(rgb(0xf1fbff), (len(p), 1)), (0.30 + 0.35 * smooth(0.55, 0.8, noise(p, 160, seed)))[:, None]])
        part.blob(size * r.uniform(0.88, 1.08), c, 'glass', e=7, n=7, bump=0.05, freq=120, seed=seed, at=(x, y, z), turn=tuple(r.uniform(-0.6, 0.6, 3)))


def straw(part, foot, top, col, stripe=0xffffff, bend=True, r=0.0031):
    foot, top = np.asarray(foot, float), np.asarray(top, float)
    path = [foot, foot + (top - foot) * 0.5, top]
    if bend:
        side = np.array([top[0] - foot[0], 0, top[2] - foot[2]]); side /= np.linalg.norm(side) + 1e-9
        path += [top + np.array([0, 0.008, 0]) + side * 0.006, top + np.array([0, 0.012, 0]) + side * 0.026]

    def c(p, t):
        band = ((t * 14 + np.arctan2(p[:, 0] - foot[0], p[:, 2] - foot[2]) / TAU) % 1)
        return mix(col, stripe, smooth(0.52, 0.56, band) * smooth(1.0, 0.96, band))
    part.tube(path, r, c, 'glaze', seg=12, n=70)


def drops(part, prof, n, y0, y1, seed=0):
    """Condensation on a cold glass."""
    prof, r = np.asarray(prof), np.random.default_rng(seed)
    order = np.argsort(prof[:, 1], kind='stable')
    for _ in range(n):
        y, a, k = r.uniform(y0, y1), r.uniform(0, TAU), r.uniform(0.0006, 0.0013)
        rad = np.interp(y, prof[order, 1], prof[order, 0])
        c = lambda p: np.hstack([np.tile(rgb(0xffffff), (len(p), 1)), np.full((len(p), 1), 0.5)])
        part.blob((k, k * r.uniform(1, 1.7), k * 0.6), c, 'glass', n=3, at=(math.sin(a) * rad, y, math.cos(a) * rad), turn=(0, a, 0))


HIGHBALL = [(0, 0), (0.024, 0), (0.0278, 0.0012), (0.0295, 0.005), (0.0312, 0.05), (0.0330, 0.10), (0.0345, 0.1395), (0.0342, 0.1402)]
HURRICANE = [(0, 0), (0.026, 0), (0.0318, 0.0012), (0.0322, 0.0026), (0.020, 0.0048), (0.0068, 0.0085), (0.0046, 0.018), (0.0048, 0.034), (0.0085, 0.041), (0.021, 0.050), (0.0300, 0.066),
             (0.0318, 0.085), (0.0295, 0.108), (0.0300, 0.135), (0.0355, 0.1595), (0.0352, 0.1602)]
TUMBLER = [(0, 0), (0.026, 0), (0.0302, 0.0014), (0.0318, 0.006), (0.0330, 0.05), (0.0352, 0.1195), (0.0349, 0.1202)]


def rim_slice(part, kind, prof, a=0.9, r=0.025, thick=0.005):
    """A wheel cut to the middle and pushed onto the rim."""
    R, y = prof[-1][0], prof[-1][1]
    M = rot(0, a, 0) @ rot(0, 0, PI / 2)
    # local x of the turned wheel is up; the cut points down
    citrus(part, kind, r, thick, at=(math.cos(a) * 0.0, y + r * 0.42, 0) + np.array([math.sin(a) * R, 0, math.cos(a) * R]), turn=(rot(0, a + PI / 2, 0) @ rot(PI / 2, 0, 0)), start=0.06, sweep=TAU - 0.12)


def cherry(part, at, seed=0):
    part.blob(0.0092, lambda p: mix(0xa80f1e, 0xd42a35, noise(p, 200, seed)), 'wet', n=9, at=at)
    x, y, z = at
    part.tube([(x, y + 0.008, z), (x + 0.003, y + 0.022, z + 0.002), (x + 0.011, y + 0.034, z + 0.004)], [0.0011, 0.0007, 0.001], 0x6b7a2a, 'food', seg=6, n=10)


# ====================================================================== the dishes
def new(*names):
    return {n: Part() for n in names}


def d_curry():
    d = new('base', 'p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'bite')
    b = d['base']
    plate(b, 1.0, 1.0)
    cx, by = -0.042, PY
    bowl(b, 0.074, 0.044, 0x35626b, at=(cx, by - 0.001, 0))
    sy = by + 0.031

    def sauce(p, *_):
        a, r = np.arctan2(p[:, 2], p[:, 0]), np.hypot(p[:, 0], p[:, 2])
        c = mix(0xd07a1c, 0xe79a35, noise(p, 90, 1, 3))
        swirl = np.abs(np.sin(a * 1.0 + r * 190 + 2.2 * noise(p, 50, 4)))
        c = mix(c, 0xfbe9c4, 0.85 * smooth(0.93, 0.985, swirl) * smooth(0.058, 0.045, r))
        c = mix(c, 0xb3430f, 0.75 * smooth(0.70, 0.76, noise(p, 150, 7)))
        return mix(c, 0xf0a94e, smooth(0.055, 0.063, r))
    rr, a = np.linspace(0, 1, 34), np.linspace(0, TAU, 80, endpoint=False)
    P = np.stack([rr[:, None] * 0.0655 * np.sin(a), np.zeros((34, 80)), rr[:, None] * 0.0655 * np.cos(a)], -1)
    P[..., 1] = 0.0024 * noise(P.reshape(-1, 3), 70, 2, 2).reshape(34, 80) * smooth(1.0, 0.8, rr)[:, None]
    d['p6'].sheet(P, sauce, 'wet', wrap=True, at=(cx, sy, 0))
    for i in range(5):
        a = i * 1.257 + 0.4
        r = 0.0 if i == 4 else 0.034
        q = d[f'p{(0, 1, 2, 4, 5)[i]}']
        shrimp(q, (cx + math.cos(a) * r, sy + 0.0045 + (0.006 if i == 4 else 0), math.sin(a) * r), (0.12 * math.cos(a), i * 1.9, 0.16), 1.0, i)
        herb(q, (cx + math.cos(a) * (r - 0.012), sy + 0.013 + (0.005 if i == 4 else 0), math.sin(a) * (r - 0.008)), i * 2.2, 0.72)
    for i, (x, z) in enumerate(((0.02, -0.044), (-0.046, 0.012), (0.004, 0.049))):
        ring_of(d['p6'], 0.0042, 0.0012, 0xc4211c, 0, (cx + x, sy + 0.0042, z), (0.25, i, 0.1))
    # the rice, moulded and turned out next to the bowl
    R = d['p3']
    x0, z0 = 0.081, 0.012
    R.lathe([(0.0365, 0), (0.0372, 0.008), (0.034, 0.018), (0.025, 0.026), (0.012, 0.0295), (0, 0.030)], lambda p: mix(0xe9dfc6, 0xf8f3e4, noise(p, 300, 1)), 'food', seg=32, n=16, at=(x0, PY, z0), sz=1.12)
    rice_grains(R, 620, dome_spot(x0, z0, PY + 0.001, 0.0372, 0.0302, 0.0415), 4)
    for i in range(16):
        a = i * 2.4
        R.blob((0.0011, 0.0007, 0.0007), 0x1d1a18, 'food', n=2, at=(x0 + math.cos(a) * 0.0035 * math.sqrt(i), PY + 0.0312 - 0.00012 * i, z0 + math.sin(a) * 0.0035 * math.sqrt(i)), turn=(0, i, 0))
    citrus(b, 'lime', 0.021, 0.013, at=(0.066, PY + 0.013, -0.062), turn=(1.15, 0.5, 0.3), start=0.0, sweep=2.1, wedges=8)
    fork(d.setdefault('tool', Part()))
    shrimp(d['bite'], (0, 0.002, -0.002), (0.3, 0.5, 0), 0.72, 2)
    return d


def fish_section(t):
    """Half width (z), half thickness (y) of the fish at t = 0 (mouth) to 1 (tail root)."""
    w = np.interp(t, [0, 0.03, 0.1, 0.22, 0.38, 0.55, 0.75, 0.9, 1], [0.004, 0.011, 0.022, 0.0315, 0.035, 0.032, 0.022, 0.0125, 0.0105])
    h = np.interp(t, [0, 0.03, 0.1, 0.22, 0.38, 0.55, 0.75, 0.9, 1], [0.003, 0.007, 0.0125, 0.0165, 0.0175, 0.016, 0.011, 0.006, 0.0045])
    return w, h


def d_fish():
    d = new('base', 'p0', 'p1', 'p2', 'p3', 'p4', 'bite')
    b = d['base']
    plate(b, 1.0, 1.27)
    L, x0 = 0.225, -0.118
    r = np.random.default_rng(6)

    def soy(p, *_):
        return mix(0x5a3114, 0x9a6326, smooth(0.6, 1.0, np.hypot(p[:, 0] / 0.128, p[:, 2] / 0.083) + 0.25 * noise(p, 60, 2)))
    rr, a = np.linspace(0, 1, 14), np.linspace(0, TAU, 64, endpoint=False)
    edge = 1 + 0.06 * np.sin(a * 3 + 1) + 0.04 * np.sin(a * 7)
    P = np.stack([rr[:, None] * 0.122 * edge * np.sin(a), np.broadcast_to(0.0016 * np.sqrt(np.clip(1 - rr ** 2, 0, 1))[:, None], (14, 64)), rr[:, None] * 0.078 * edge * np.cos(a)], -1)
    b.sheet(P, soy, 'wet', wrap=True, at=(0, PY, 0))

    def skin(p, t, th):
        """t along the body, th around it: back at -z, belly at +z, the upper flank up."""
        up, belly = np.sin(th), smooth(-0.1, 0.9, np.cos(th))
        c = mix(0x8a6a55, 0xe6d9c6, belly)
        q = np.stack([t * 0.225, p[:, 1], p[:, 2]], 1)
        c = mix(c, 0xb65a34, 0.8 * smooth(0.62, 0.70, noise(q, 210, 3)) * (1 - 0.6 * belly))
        sc = np.abs(np.sin(t * 150) * np.sin(p[:, 2] * 640 + np.floor(t * 150 / PI) * 1.57))
        return mix(c, 0x5c4436, 0.22 * smooth(0.5, 0.0, sc))

    def body(part, t0, t1, n, caps):
        t, th = np.linspace(t0, t1, n), np.linspace(0, TAU, 40, endpoint=False)
        w, h = fish_section(t)
        P = np.zeros((n, 40, 3))
        P[..., 0] = (x0 + t * L)[:, None]
        P[..., 1] = PY + 0.001 + h[:, None] * (1 + np.sin(th)) * 0.98
        P[..., 2] = w[:, None] * np.cos(th)
        T, H = np.repeat(t, 40), np.tile(th, n)
        # three cuts across the flank, opened by the steam: white flesh inside
        cut = np.zeros(len(T))
        for c in (0.36, 0.52, 0.68):
            u = np.abs(T + 0.035 * np.cos(H) - c) / 0.02
            cut = np.maximum(cut, smooth(1, 0.15, u) * smooth(0.25, 0.6, np.sin(H)))
        q = P.reshape(-1, 3)
        q[:, 1] -= 0.0045 * cut
        idx = [0]

        def col(p):
            c = skin(p, T, H)
            c = mix(c, 0xa9907c, 0.6 * smooth(0.02, 0.0, np.abs(T - 0.245 - 0.012 * np.cos(H * 2))) * (np.sin(H) > 0))        # the gill cover
            return mix(c, 0xfaf4e8, smooth(0.25, 0.6, cut))
        part.sheet(q.reshape(n, 40, 3), col, 'wet', wrap=True)
        for t_, fl in caps:
            w, h = fish_section(np.array([t_]))
            s = np.linspace(0, 1, 7)
            P = np.stack([np.full((7, 40), x0 + t_ * L), PY + 0.001 + h[0] * 0.98 + s[:, None] * h[0] * 0.98 * np.sin(th), s[:, None] * w[0] * np.cos(th)], -1)
            part.sheet(P, lambda p: mix(0xfbf6ea, 0xe9dcc8, noise(p, 260, 2, 2)), 'food!', wrap=True, flip=fl)
    # the head and the tail stay
    body(b, 0.0, 0.27, 26, [(0.27, True)])
    body(b, 0.86, 1.0, 10, [(0.86, False)])
    for s in (1,):
        ex, ez = x0 + 0.095 * L, -0.0095
        b.blob((0.0046, 0.0026, 0.0046), 0xf4efe2, 'wet', n=7, at=(ex, PY + 0.0235, ez))
        b.blob((0.0024, 0.0016, 0.0024), 0x15110f, 'wet', n=5, at=(ex, PY + 0.0252, ez))
    b.tube([(x0 + 0.0015, PY + 0.007, -0.006), (x0 + 0.012, PY + 0.011, 0.004), (x0 + 0.02, PY + 0.012, 0.0115)], [0.0006, 0.0009, 0.0004], 0x4a2f26, 'food', seg=6, n=10)

    def fin(part, pts, ribs, col=(0x7a5a45, 0xc9a98a)):
        """A fan of rays between two edges."""
        P0, P1 = spline(pts[0], ribs * 2 + 1), spline(pts[1], ribs * 2 + 1)
        P = np.stack([P0 + (P1 - P0) * k for k in np.linspace(0, 1, 7)], 0)
        P[1:, ::2, 1] += 0.0006
        ray = np.tile(np.arange(ribs * 2 + 1) % 2, 7)
        part.sheet(P, lambda p: mix(col[1], col[0], 0.35 + 0.65 * ray), 'wet')
    xt, y = x0 + L, PY + 0.0055
    fin(b, [[(xt - 0.002, y, -0.0098), (xt - 0.001, y + 0.001, 0), (xt - 0.002, y, 0.0098)], [(xt + 0.03, y - 0.001, -0.027), (xt + 0.024, y + 0.002, 0), (xt + 0.03, y - 0.001, 0.027)]], 11)
    fin(d['p0'], [[(x0 + 0.275 * L, PY + 0.0165, 0.017), (x0 + 0.28 * L, PY + 0.0245, 0.011), (x0 + 0.29 * L, PY + 0.0285, 0.005)], [(x0 + 0.40 * L, PY + 0.018, 0.022), (x0 + 0.42 * L, PY + 0.032, 0.014), (x0 + 0.40 * L, PY + 0.0375, 0.004)]], 7)
    # the backbone, seen once the flesh is gone
    b.tube([(x0 + 0.26 * L, PY + 0.008, 0), (x0 + 0.87 * L, PY + 0.006, 0)], 0.0021, 0xece2cd, 'food', seg=8, n=24, shape=lambda a, t: 1 + 0.35 * (math.sin(t * 90) > 0.4))
    for i in range(17):
        t = 0.29 + i * 0.034
        w, h = fish_section(np.array([t]))
        for s in (-1, 1):
            b.tube([(x0 + t * L, PY + 0.008, 0), (x0 + (t + 0.025) * L, PY + 0.0095, s * w[0] * 0.5), (x0 + (t + 0.06) * L, PY + 0.006, s * w[0] * 0.74)], [0.0008, 0.0006, 0.0003], 0xece2cd, 'food', seg=5, n=7)
    # five cuts of the body, back fin on, spring onion, ginger and chilli over them
    ts = np.linspace(0.27, 0.86, 6)
    for i in range(5):
        q, t0, t1 = d[f'p{i}'], ts[i], ts[i + 1]
        body(q, t0, t1, 17, [(t0, False), (t1, True)])
        w0, _ = fish_section(np.array([t0])); w1, _ = fish_section(np.array([t1]))
        xa, xb = x0 + t0 * L, x0 + t1 * L
        k = 0.011 if i < 3 else 0.008
        fin(q, [[(xa, PY + 0.014, -w0[0] * 0.98), ((xa + xb) / 2, PY + 0.014, -(w0[0] + w1[0]) / 2), (xb, PY + 0.012, -w1[0] * 0.98)],
                [(xa + 0.004, PY + 0.011, -w0[0] - k), ((xa + xb) / 2 + 0.004, PY + 0.011, -(w0[0] + w1[0]) / 2 - k), (xb + 0.002, PY + 0.010, -w1[0] - k * 0.85)]], 5)
        for j in range(11):
            t = r.uniform(t0 + 0.012, t1 - 0.012)
            w, h = fish_section(np.array([t]))
            z = r.uniform(-0.55, 0.55) * w[0]
            top = PY + 0.001 + h[0] * 0.98 * (1 + math.sqrt(1 - (z / w[0]) ** 2)) + 0.0008 + 0.0004 * j
            a, ln = r.uniform(-0.9, 0.9) + (PI / 2 if j % 3 == 0 else 0), r.uniform(0.011, 0.018)
            c = [(0x5f9e3a, 0xcfe3a5), (0xf0e2a6, 0xe2cb7c), (0xc8261c, 0xdf4a32)][0 if j < 6 else 1 if j < 9 else 2]
            x = np.clip(x0 + t * L, xa + 0.006, xb - 0.006)
            dx, dz = math.cos(a) * ln, math.sin(a) * ln
            q.tube([(x - dx, top - 0.002, z - dz), (x - dx * 0.3, top + 0.0012, z - dz * 0.2 + 0.002), (x + dx * 0.4, top + 0.0012, z + dz * 0.4), (x + dx, top - 0.003, z + dz)],
                   [0.0007, 0.0011, 0.0011, 0.0006], lambda p, t, c=c: mix(c[0], c[1], t), 'wet', seg=6, n=10, flat=0.6)
    herb(b, (x0 + 0.02, PY + 0.003, 0.052), 1.2, 1.5); herb(b, (x0 + 0.034, PY + 0.003, 0.058), 2.3, 1.3)
    fork(d.setdefault('tool', Part()))
    d['bite'].blob((0.0105, 0.006, 0.008), lambda p: mix(0xfcf7ec, 0xe9dcc6, noise(p * (1, 3, 1), 260, 1)), 'food', e=3.2, n=8, bump=0.12, freq=140)
    return d


def pea(part, at, seed):
    part.blob(0.0037, lambda p: mix(0x5fa234, 0x8cc552, noise(p, 260, seed)), 'wet', n=5, at=at)


def d_rice():
    d = new('base', 'p0', 'p1', 'p2', 'p3', 'p4', 'bite')
    plate(d['base'])
    r = np.random.default_rng(12)
    spots = [(0.036, -0.036, 0.034, 0.024), (-0.022, -0.046, 0.036, 0.026), (-0.05, 0.016, 0.036, 0.026), (0.052, 0.018, 0.038, 0.028), (0.0, 0.012, 0.05, 0.040)]
    for i, (x, z, rad, h) in enumerate(spots):
        q = d[f'p{i}']
        gold = lambda p: mix(0xc9983f, 0xe6c273, noise(p, 260, 2))
        q.lathe([(rad * 0.98, 0), (rad * 0.94, h * 0.35), (rad * 0.72, h * 0.72), (rad * 0.36, h * 0.92), (0, h * 0.95)], gold, 'food', seg=26, n=12, at=(x, PY, z))
        rice_grains(q, 260 if i < 4 else 460, dome_spot(x, z, PY, rad, h * 0.98), 20 + i, col=(0xdcae52, 0xf5dfa4), size=0.0036)
        spot = dome_spot(x, z, PY + 0.001, rad * 0.94, h)
        for k in range(7 if i < 4 else 10):
            p, _ = spot(0, r)
            kind = k % 4
            if kind == 0:
                pea(q, p, k)
            elif kind == 1:
                q.blob(0.0031, lambda p: mix(0xe8701f, 0xf59a45, noise(p, 200, 1)), 'wet', e=6, n=4, at=p, turn=tuple(r.uniform(0, 3, 3)))
            elif kind == 2:
                q.blob((0.0085, 0.0028, 0.0062), lambda p: mix(0xf7d65a, 0xfdf0b5, noise(p, 220, 3)), 'food', n=6, bump=0.35, freq=170, seed=k, at=p, turn=(r.uniform(-0.4, 0.4), r.uniform(0, 3), 0.2))
            else:
                ring_of(q, 0.0028, 0.0009, 0x5da03a, 0, p, (0.4, 1.0 * k, 0.3))
    for i, (x, z, a) in enumerate(((0.012, 0.028, 0.4), (-0.018, 0.012, 2.4), (0.016, -0.006, 4.0))):
        shrimp(d['p4'], (x, PY + 0.0405 - 14 * ((x) ** 2 + (z - 0.012) ** 2), z), (0.2 * math.cos(a), a, 0.25 * math.sin(a)), 0.95, i)
    shrimp(d['p3'], (0.058, PY + 0.029, 0.018), (0.1, 1.2, -0.3), 0.9, 7)
    shrimp(d['p2'], (-0.054, PY + 0.027, 0.018), (0.1, 3.2, 0.3), 0.9, 8)
    herb(d['p4'], (-0.002, PY + 0.041, 0.010), 0.3, 1.05, leaves=4, tilt=0.4)
    citrus(d['base'], 'lemon', 0.021, 0.013, at=(-0.078, PY + 0.013, -0.052), turn=(1.15, 2.4, 0.3), sweep=2.1, wedges=8)
    fork(d.setdefault('tool', Part()), spoon=True)
    rice_grains(d['bite'], 80, dome_spot(0, 0, -0.0045, 0.0105, 0.0085, 0.0145), 5, col=(0xdcae52, 0xf5dfa4))
    d['bite'].blob((0.0105, 0.006, 0.014), 0xd9ac50, 'food', n=6, at=(0, -0.0045, 0))
    pea(d['bite'], (0.003, 0.0045, 0.003), 1)
    return d


def chip(part, at, turn, ln=0.03, seed=0, r=0.0042):
    """A french fry, a little bent, browned at the ends."""
    rnd = np.random.default_rng(seed)
    b1, b2 = rnd.uniform(-0.0035, 0.0035, 2)

    def fn(q):
        d = q / (np.sum(np.abs(q) ** 6, axis=1) ** (1 / 6))[:, None]
        p = d * (r, r, ln)
        k = 1 - (p[:, 2] / ln) ** 2
        p[:, 0] += b1 * k; p[:, 1] += b2 * k
        return p + 0.0005 * (noise(p, 420, seed)[:, None] - 0.5)

    def col(p, c):
        k = smooth(0.72, 1.0, np.abs(p[:, 2]) / ln)
        edge = smooth(1.5, 1.95, np.abs(c[:, 0]) + np.abs(c[:, 1]))
        base = mix(0xeebc4c, 0xf8d983, noise(p, 160, seed, 2))
        return mix(base, 0xb9721f, np.clip(0.75 * k + 0.45 * edge * noise(p, 90, seed + 3), 0, 1))
    part.solid(fn, col, 'food', (3, 3, 10), at=at, turn=turn)


def broccoli(part, at, s=1.0, seed=0):
    r = np.random.default_rng(seed)
    x, y, z = at
    part.tube([(x, y, z), (x + 0.001, y + 0.009 * s, z), (x, y + 0.016 * s, z)], [0.0052 * s, 0.0046 * s, 0.0066 * s], lambda p, t: mix(0xb9d08a, 0x7fae52, t), 'food', seg=9, n=7)
    for i in range(26):
        u, a = math.sqrt((i + 0.5) / 26), i * 2.4
        e = math.sqrt(1 - (u * 0.92) ** 2)
        px, py, pz = x + math.cos(a) * u * 0.0148 * s, y + (0.0145 + 0.0098 * e) * s, z + math.sin(a) * u * 0.0148 * s
        part.blob(0.0046 * s * r.uniform(0.85, 1.15), lambda p, i=i: mix(0x2c6a22, 0x5f9c3a, smooth(0.35, 0.75, noise(p, 900, i))), 'food', n=5, bump=0.34, freq=620, seed=i, at=(px, py, pz))


def d_steak():
    d = new('base', 'p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'bite')
    b = d['base']
    plate(b)
    order = ('p0', 'p1', 'p3', 'p5')

    def slice_(i):
        n_ = 11
        k = 1 - 0.10 * abs(i - 1.2)

        def fn(q):
            e = 5.0
            yz = np.sum(np.abs(q[:, 1:]) ** e, axis=1) ** (1 / e)
            s = np.maximum(np.abs(q[:, 0]), yz)
            f = np.where(yz > 1e-6, np.maximum(np.max(np.abs(q[:, 1:]), axis=1) / np.maximum(yz, 1e-6), 0), 1)
            p = np.stack([q[:, 0] * 0.0105, q[:, 1] * f * 0.0118 * k, q[:, 2] * f * 0.037 * k], 1)
            face = np.max(np.abs(q[:, 1:]), axis=1)
            p[:, 0] *= 1 - 0.10 * smooth(0.8, 1.0, face)
            return p + 0.0011 * (noise(p + i, 190, i, 2)[:, None] - 0.5) * (1, 1, 1)

        def col(p, c):
            edge = np.max(np.abs(c[:, 1:]), axis=1)
            fibre = noise(p * (1, 1.2, 4) + i, 320, 5, 2)
            rare = mix(0xb8323a, 0xd86360, fibre)
            inner = mix(rare, 0x9a5a48, smooth(0.55, 0.86, edge + 0.12 * (fibre - 0.5)))
            crust = mix(0x3a1d10, 0x6b3a1e, noise(p, 300, 8, 2))
            crust = mix(crust, 0x1a0e09, smooth(0.35, 0.8, np.sin(p[:, 2] * 420 + p[:, 0] * 200)) * (np.abs(c[:, 1]) > 0.98))
            return mix(inner, crust, np.where(np.abs(c[:, 0]) > 0.999, smooth(0.86, 0.97, edge), 1.0))
        q = d[order[i]]
        at = (-0.068 + i * 0.0265, PY + 0.0145, -0.010 + i * 0.003)
        q.solid(fn, col, 'wet', (3, n_, 18), at=at, turn=(0, 0.13, 0.34))
        for j in range(5):
            q.blob((0.0009, 0.0007, 0.0009), 0xf6f3ea, 'food', e=6, n=2, at=(at[0] + (j % 2 - 0.5) * 0.008 - 0.004, at[1] + 0.0124 * k, at[2] - 0.024 + j * 0.0115), turn=(j, j, 0))
    for i in range(4):
        slice_(i)
    # jus under the meat
    rr, a = np.linspace(0, 1, 8), np.linspace(0, TAU, 40, endpoint=False)
    edge = 1 + 0.14 * np.sin(a * 2 + 1) + 0.08 * np.sin(a * 5)
    b.sheet(np.stack([rr[:, None] * 0.055 * edge * np.sin(a), np.broadcast_to(0.0011 * np.sqrt(np.clip(1 - rr ** 2, 0, 1))[:, None], (8, 40)), rr[:, None] * 0.043 * edge * np.cos(a)], -1), lambda p: mix(0x4a1f10, 0x70351b, noise(p, 90, 1)), 'wet', wrap=True, at=(-0.03, PY + 0.0002, 0.0))
    r = np.random.default_rng(3)
    for i in range(15):                                  # chips in a loose stack
        lay = i // 5
        chip(d['p2'], (0.072 + (i % 5 - 2) * (0.0105 - 0.0012 * lay) * (1 if lay % 2 == 0 else 0.35), PY + 0.0048 + lay * 0.0082, 0.010 + (0 if lay % 2 == 0 else (i % 5 - 2) * 0.0105)),
             (r.uniform(-0.05, 0.05), (0.12 if lay % 2 == 0 else 1.45) + r.uniform(-0.2, 0.2), 0), 0.029 if lay % 2 == 0 else 0.026, i)
    for i, (x, z, s) in enumerate(((-0.034, 0.066, 1.05), (0.0, 0.072, 1.15), (0.031, 0.064, 0.95))):
        broccoli(d['p4'], (x, PY, z), s, i)
    # pepper sauce in its own little pot, a sprig of rosemary
    bowl(b, 0.027, 0.022, 0x3c3a38, at=(0.022, PY, -0.075), seg=36)
    rr = np.linspace(0, 1, 9)
    b.sheet(np.stack([rr[:, None] * 0.0238 * np.sin(a), np.zeros((9, 40)), rr[:, None] * 0.0238 * np.cos(a)], -1), speckled(0x6b3b1c, 0x1d120b, 460, 0.70, 2), 'wet', wrap=True, at=(0.022, PY + 0.016, -0.075))
    stem = spline([(-0.075, PY + 0.004, -0.066), (-0.045, PY + 0.007, -0.072), (-0.012, PY + 0.005, -0.066)], 24)
    b.tube(stem, [0.0012, 0.0006], 0x6a5a35, 'food', seg=6)
    for i in range(1, 23):
        for s in (-1, 1):
            b.leaf(0.0098 * (1 - 0.35 * i / 23), 0.0019, (0x3d6a3a, 0x86a878), 'food', curl=0.1, fold=0.1, n=3, at=stem[i], turn=rot(0, PI / 2 + s * 0.85, 0) @ rot(-0.35 - 0.3 * (i % 3), 0, 0))
    fork(d.setdefault('tool', Part()))
    d['bite'].solid(lambda q: q / (np.sum(np.abs(q) ** 6, axis=1) ** (1 / 6))[:, None] * (0.0095, 0.0062, 0.0085), lambda p, c: mix(mix(0xb8323a, 0xd06058, noise(p, 300, 2)), 0x43210f, smooth(0.62, 0.9, np.abs(c[:, 1]))), 'wet', 7)
    return d


def dragon_cube(part, at, turn, s=0.0105, seed=0):
    part.blob(s, speckled(0xf3f1ee, 0x17130f, 640, 0.71, seed, 0.03), 'wet', e=7, n=10, at=at, turn=turn)


def mango_cube(part, at, turn, s=0.0105, seed=0):
    part.blob(s, mottled(0xf7a51c, 0xffc648, 130, seed), 'wet', e=6, n=6, bump=0.05, freq=130, at=at, turn=turn)


def melon_cube(part, at, turn, s=0.0105, seed=0):
    part.blob(s, lambda p: mix(mix(0xe03340, 0xf5727a, noise(p, 260, seed, 2)), 0x1b1210, smooth(0.79, 0.81, noise(p, 210, seed + 5))), 'wet', e=7, n=7, at=at, turn=turn)


def kiwi(part, at, turn, r=0.0175, th=0.0045):
    rr = np.concatenate([np.linspace(0, 0.9, 12), [0.96, 1.0]])
    a = np.linspace(0, TAU, 72, endpoint=False)

    def face(p, *_):
        rad, ang = np.hypot(p[:, 0], p[:, 2]) / r, np.arctan2(p[:, 0], p[:, 2])
        c = mix(0x86b833, 0xb7d765, 0.5 + 0.5 * np.cos(ang * 18))
        c = mix(c, 0xeff0c4, smooth(0.34, 0.22, rad))
        c = mix(c, 0x1c1a12, smooth(0.35, 0.8, np.cos(ang * 18)) * smooth(0.13, 0.05, np.abs(rad - 0.45)))
        return mix(c, 0x6fa02a, smooth(0.85, 1.0, rad))
    for s in (1, -1):
        P = np.stack([rr[:, None] * r * np.sin(a), np.broadcast_to(np.where(rr > 0.98, 0.3, 0.5)[:, None] * th * s, (14, 72)), rr[:, None] * r * np.cos(a)], -1)
        part.sheet(P, face, 'wet', wrap=True, flip=s < 0, at=at, turn=turn)
    part.lathe([(r, -0.3 * th), (r * 1.01, 0), (r, 0.3 * th)], 0x7fae35, 'wet', seg=72, at=at, turn=turn)


def d_fruit():
    d = new('base', 'p0', 'p1', 'p2', 'p3', 'bite')
    b = d['base']
    plate(b, 0.8)
    bowl(b, 0.084, 0.05, 0x9fc4c9, at=(0, PY - 0.001, 0))
    r = np.random.default_rng(9)
    kinds = [mango_cube, dragon_cube, melon_cube, mango_cube, melon_cube, dragon_cube]
    layers = [(3, 13, 0.049, 0.026), (2, 11, 0.045, 0.040), (1, 8, 0.034, 0.053), (0, 4, 0.016, 0.066)]
    for p, n, rad, y in layers:
        q = d[f'p{p}']
        for i in range(n):
            a = i * 2.4 + p
            u = rad * math.sqrt((i + 0.5) / n) * 1.12
            kinds[(i + p) % 6](q, (math.cos(a) * u, PY + y + r.uniform(-0.002, 0.003) - 0.10 * u, math.sin(a) * u), tuple(r.uniform(-0.6, 0.6, 3) * (1, 3, 1)), 0.0102, i + p * 13)
        for i in range(2 if p else 1):
            a = i * PI + p * 1.1 + 0.4
            kiwi(q, (math.cos(a) * rad * 0.85, PY + y + 0.010, math.sin(a) * rad * 0.85), (0.5 * math.sin(a), 0.4, -0.5 * math.cos(a)))
        for i in range(3):
            a = i * 2.1 + p * 0.7 + 1.2
            bx = (math.cos(a) * rad * 0.62, PY + y + 0.012, math.sin(a) * rad * 0.62)
            q.blob(0.0066, lambda s: mix(0x26315f, 0x6d7fae, 0.85 * noise(s, 170, i, 2)), 'food', n=7, at=bx)
            ring_of(q, 0.0017, 0.0006, 0x1a2146, 0, (bx[0], bx[1] + 0.0064, bx[2]), (0.1, 0, 0.1), 'food', 8)
    for i in range(5):
        d['p0'].leaf(0.022 - 0.002 * i, 0.0135, (0x2f7d35, 0x86c46a), 'food', curl=0.45, fold=0.4, n=9, at=(0.002, PY + 0.0815, 0), turn=rot(0, i * 1.26, 0) @ rot(-0.35, 0, 0))
    fork(d.setdefault('tool', Part()))
    mango_cube(d['bite'], (0, 0.001, 0), (0.1, 0.3, 0.1), 0.0085, 1)
    return d


def sponge(part, corners, layers, coat, n, mat='food', seed=0, crumb=0.0009, **kw):
    """A layered block: corners(q) bends the cube, layers = [(top of the layer 0..1, colour a, colour b, porous)]."""
    def col(p, c):
        h = (c[:, 1] + 1) / 2 + 0.018 * (noise(p, 130, seed) - 0.5)
        out = np.zeros((len(p), 3))
        lo = -1.0
        for top, a, bb, porous in layers:
            m = (h > lo) & (h <= top)
            lay = mix(a, bb, noise(p, 420 if porous else 90, seed + 1, 2))
            if porous:
                lay = mix(lay, mix(a, 0x000000, 0.30), smooth(0.66, 0.76, noise(p, 620, seed + 2)))
            out[m] = lay[m]
            lo = top
        out[h > lo] = rgb(layers[-1][2])
        return coat(p, c, out) if coat else out

    def fn(q):
        p = corners(q)
        h = (q[:, 1] + 1) / 2
        por = np.zeros(len(q))
        lo = -1.0
        for top, _, _, porous in layers:
            por[(h > lo) & (h <= top)] = 1.0 if porous else -0.25
            lo = top
        return p - (noise(p, 420, seed + 1, 2)[:, None] - 0.35) * crumb * por[:, None] * np.sign(q) * (np.abs(q) > 0.999)
    part.solid(fn, col, mat, n, **kw)


def rosette(part, at, r=0.0105, h=0.013, col=0xfbf3e6):
    prof = [(r * 0.8, 0), (r, h * 0.16), (r * 0.94, h * 0.36), (r * 0.68, h * 0.52), (r * 0.62, h * 0.62), (r * 0.36, h * 0.82), (r * 0.12, h * 0.97), (0, h)]
    part.lathe(prof, lambda p: mix(col, 0xe9d8c0, 0.5 * noise(p, 200, 1)), 'cream', seg=56, n=26, wave=lambda a, y: 1 + 0.13 * np.cos(a * 7 + y * 330), at=at)


def strawberry(part, at, s=1.0, leaves=True):
    x, y, z = at

    def col(p, *_):
        a, yy = np.arctan2(p[:, 0], p[:, 2]), p[:, 1] / (0.024 * s)
        row = np.floor(yy * 8)
        seed = np.hypot(((a / TAU * 11 + 0.5 * (row % 2)) % 1 - 0.5) * 1.6, ((yy * 8) % 1 - 0.5))
        c = mix(0xb70f1c, 0xe0303a, smooth(0.0, 0.9, yy))
        return mix(c, 0xf2cf7a, smooth(0.24, 0.12, seed) * (yy > 0.06) * (yy < 0.92))
    prof = [(0, 0), (0.0045, 0.0014), (0.0085, 0.007), (0.0112, 0.0145), (0.0108, 0.0198), (0.0065, 0.0232), (0, 0.0238)]
    part.lathe([(a * s, b * s) for a, b in prof], col, 'wet', seg=66, n=34, at=at if leaves else (x, y + 0.0238 * s, z), turn=None if leaves else (PI, 0, 0))
    if leaves:
        for i in range(7):
            part.leaf(0.0098 * s, 0.0046 * s, (0x3f8a2f, 0x8cc45e), 'food', curl=0.8, fold=0.2, n=5, at=(x, y + 0.0236 * s, z), turn=rot(0, i * TAU / 7, 0) @ rot(-0.12, 0, 0))


def d_cake():
    d = new('base', 'p0', 'p1', 'p2', 'bite')
    plate(d['base'], 0.78)
    R, ang, H = 0.098, 0.62, 0.052
    zt = 0.050                                  # the tip points to the guest
    cuts = [0.0, 0.040, 0.070, R]
    layers = [(0.30, 0xe0b768, 0xf2d698, True), (0.44, 0xfbf4e6, 0xfffaf0, False), (0.74, 0xe0b768, 0xf2d698, True), (0.88, 0xfbf4e6, 0xfffaf0, False), (1.01, 0xf3b4c0, 0xf9cdd4, False)]
    for i in range(3):
        r0, r1 = max(cuts[i], 0.0015), cuts[i + 1]

        def corners(q, r0=r0, r1=r1, i=i):
            r = r0 + (r1 - r0) * (1 - q[:, 2]) / 2
            a = q[:, 0] * ang / 2
            y = (q[:, 1] + 1) / 2 * H
            y = y - 0.0022 * smooth(0.82, 1.0, np.abs(q[:, 0])) * (q[:, 1] > 0.98)
            if i == 2:
                r = r - 0.004 * smooth(0.6, 1.0, q[:, 1]) * smooth(-0.6, -1.0, q[:, 2])
            return np.stack([np.sin(a) * r, y, zt - np.cos(a) * r], 1)

        def coat(p, c, out, i=i):
            if i == 2:
                out = np.where((c[:, 2] < -0.999)[:, None], mix(0xf3b4c0, 0xfad3d9, noise(p, 120, 3, 2)), out)
            # slices of strawberry in the lower layer of cream
            s = smooth(0.62, 0.70, noise(p * (1, 0.15, 1), 95, 7)) * ((c[:, 1] + 1) / 2 > 0.31) * ((c[:, 1] + 1) / 2 < 0.43)
            return mix(out, 0xc92333, 0.9 * s)
        q = d[f'p{i}']
        sponge(q, corners, layers, coat, (10 + 6 * i, 40, 14), seed=i, crumb=0.0012, at=(0, PY, 0))
        for k in range(5 + 3 * i):                # sugar pearls
            a, r = ((k * 0.618) % 1 - 0.5) * ang * 0.75, r0 + (r1 - r0) * ((k * 0.382 + 0.2) % 1)
            q.blob(0.0011, (0xfff6ea, 0xe8798d, 0xf6d98c)[k % 3], 'wet', n=3, at=(math.sin(a) * r, PY + H + 0.0006, zt - math.cos(a) * r))
    q = d['p2']
    rosette(q, (0.0, PY + H - 0.001, zt - 0.082), 0.0165, 0.0105)
    strawberry(q, (0, PY + H + 0.0035, zt - 0.082), 1.08, leaves=False)
    rosette(d['p1'], (0, PY + H - 0.001, zt - 0.055), 0.0078, 0.0105)
    r = np.random.default_rng(1)
    for i in range(26):
        a, k = r.uniform(0, TAU), r.uniform(0.0006, 0.0016)
        d['base'].blob(k, 0xe3bf78, 'food', n=3, bump=0.3, freq=700, seed=i, at=(math.cos(a) * r.uniform(0.045, 0.08), PY + 0.001, math.sin(a) * r.uniform(0.04, 0.075)))
    fork(d.setdefault('tool', Part()))
    sponge(d['bite'], lambda q: q * (0.0085, 0.0085, 0.0095), layers, None, (6, 16, 6), crumb=0.001, at=(0, 0.004, 0))
    return d


def d_tiramisu():
    d = new('base', 'p0', 'p1', 'p2', 'bite')
    b = d['base']
    plate(b, 0.78)
    W, D, H = 0.098, 0.062, 0.050
    layers = [(0.24, 0x8a5a34, 0xb98a55, True), (0.46, 0xf3e4c4, 0xfbf2dc, False), (0.68, 0x8a5a34, 0xb98a55, True), (0.93, 0xf3e4c4, 0xfbf2dc, False), (1.01, 0x3a2012, 0x5a341d, True)]
    for i in range(3):
        xa, xb = -W / 2 + W * i / 3, -W / 2 + W * (i + 1) / 3

        def corners(q, xa=xa, xb=xb, i=i):
            x = xa + (xb - xa) * (q[:, 0] + 1) / 2
            y = (q[:, 1] + 1) / 2 * H
            z = q[:, 2] * D / 2
            hy = (q[:, 1] + 1) / 2
            # the cream swells out between the biscuits
            for lo, hi in ((0.24, 0.46), (0.68, 0.93)):
                z = z + np.sign(q[:, 2]) * (np.abs(q[:, 2]) > 0.999) * 0.0016 * np.sin(PI * np.clip((hy - lo) / (hi - lo), 0, 1)) * (0.6 + noise(np.stack([x, y, z], 1), 90, i))
            y = y + (q[:, 1] > 0.98) * 0.0014 * noise(np.stack([x, y, z], 1), 160, 6, 2)
            return np.stack([x, y, z], 1)
        q = d[f'p{i}']
        sponge(q, corners, layers, None, (12, 40, 22), seed=i, crumb=0.0013, at=(0, PY, 0))
    q = d['p2']
    for i in range(3):
        q.leaf(0.017, 0.0105, (0x2f7d35, 0x86c46a), 'food', curl=0.4, fold=0.4, n=9, at=(0.031, PY + H + 0.0015, 0.004), turn=rot(0, i * 1.0 - 1.6, 0) @ rot(-0.3, 0, 0))
    for i in range(3):                             # coffee beans
        at = (-0.03 + i * 0.026, PY + H + 0.004, -0.014 + 0.008 * (i % 2))
        d[f'p{i}'].blob((0.0042, 0.0026, 0.0058), lambda p: mix(0x3a1f10, 0x120804, smooth(0.0010, 0.0004, np.abs(p[:, 0])) * (p[:, 1] > 0)), 'wet', n=9, at=at, turn=(0.1, i * 1.3, 0.1))
    r = np.random.default_rng(4)
    for i in range(60):                            # cocoa dusted over the plate
        a, u = r.uniform(0, TAU), math.sqrt(r.uniform(0.2, 1)) * 0.082
        b.blob(r.uniform(0.0004, 0.0010), 0x4a2a17, 'food', n=2, at=(math.cos(a) * u, PY + 0.0008, math.sin(a) * u))
    fork(d.setdefault('tool', Part()), spoon=True)
    sponge(d['bite'], lambda q: q * (0.008, 0.008, 0.0095), layers, None, (6, 16, 6), crumb=0.001, at=(0, 0.002, 0))
    return d


def d_croissant():
    d = new('base', 'p0', 'p1', 'p2', 'bite')
    b = d['base']
    plate(b, 0.78)
    N, seg = 170, 44
    t = np.linspace(-1, 1, N)
    a = t * 1.32
    R = 0.058
    path = np.stack([np.sin(a) * R, np.zeros(N), 0.034 - np.cos(a) * R], 1)
    fat = 0.0065 + 0.0205 * np.clip(1 - np.abs(t) ** 1.7, 0, 1) ** 0.9
    th = np.linspace(0, TAU, seg, endpoint=False)
    side = np.stack([np.sin(a), np.zeros(N), -np.cos(a)], 1)
    P = np.zeros((N, seg, 3))
    step = np.zeros((N, seg))
    for i in range(N):
        # the dough is rolled: overlapping turns whose edges run slantwise round the body
        u = np.abs(t[i]) * 4.6 + 0.16 * np.cos(th - 0.6)
        k = u % 1.0
        step[i] = k
        rr = fat[i] * (1.0 + 0.17 * (1 - k) ** 1.6 * smooth(0.0, 0.10, k) - 0.05)
        P[i] = path[i] + np.outer(np.cos(th) * rr, side[i]) + np.outer(np.sin(th) * rr * 0.80, (0, 1, 0))
    q = P.reshape(-1, 3)
    q += 0.0009 * (noise(q, 220, 2, 2)[:, None] - 0.5)
    q[:, 1] = np.maximum(q[:, 1] + 0.0195, 0.0004 + 0.0004 * noise(q, 100, 1))
    P = q.reshape(N, seg, 3)
    st, top = step.reshape(-1), np.tile(np.sin(th), N)

    def crust(p, st, top):
        c = mix(0xe0a04c, 0xa85a1a, 0.8 * smooth(0.55, 0.02, st) + 0.25 * noise(p, 130, 5, 2))
        c = mix(c, 0x7e3f12, 0.65 * smooth(0.30, 0.04, st) * smooth(-0.1, 0.8, top))
        c = mix(c, 0xf3d59a, 0.8 * smooth(0.86, 0.99, st))
        c = mix(c, 0x9a5a22, 0.35 * smooth(0.6, 0.8, noise(p * (1, 1, 1), 420, 9)))
        return mix(c, 0xe0b878, 0.55 * smooth(-0.4, -0.95, top))
    cuts = [0, 56, 114, N - 1]
    names = ['p0', 'p2', 'p1']
    for i in range(3):
        lo, hi = cuts[i], cuts[i + 1]
        part = d[names[i]]
        S, T = step[lo:hi + 1].reshape(-1), np.tile(np.sin(th), hi + 1 - lo)
        part.sheet(P[lo:hi + 1], lambda p: crust(p, S, T), 'food', wrap=True, flip=False, at=(0, PY, 0))
        for e, fl in ((lo, False), (hi, True)):
            c = P[e].mean(0)
            s = np.linspace(0, 1, 13)
            G = c + (P[e][None] - c) * s[:, None, None]
            dirn = np.cross(side[e], (0, 1, 0))
            g = G.reshape(-1, 3)
            rad = np.repeat(s, seg)
            holes = smooth(0.52, 0.68, noise(g, 330, 3))
            g = g + dirn * (0.0028 * holes * (rad < 0.93) * (1 if not fl else -1))[:, None]
            part.sheet(g.reshape(13, seg, 3), lambda p: mix(mix(0xf8e6b8, 0xc98f45, holes), 0xa9601f, smooth(0.9, 1.0, rad)), 'food!', wrap=True, flip=not fl, at=(0, PY, 0))
    r = np.random.default_rng(2)
    for i in range(34):                            # flakes
        a_, u = r.uniform(0, TAU), r.uniform(0.045, 0.092)
        b.leaf(r.uniform(0.002, 0.0055), r.uniform(0.0015, 0.0035), (0xc07a2c, 0xe5b060), 'food', curl=0.5, n=3, at=(math.cos(a_) * u, PY + 0.0009, math.sin(a_) * u), turn=(0, r.uniform(0, 6), 0))
    # butter and jam
    bowl(b, 0.017, 0.013, 0x35626b, at=(0.040, PY, 0.058), seg=32)
    rr, aa = np.linspace(0, 1, 7), np.linspace(0, TAU, 32, endpoint=False)
    b.sheet(np.stack([rr[:, None] * 0.0148 * np.sin(aa), 0.0012 * noise(np.zeros((7 * 32, 3)) + np.arange(224)[:, None], 1.3, 2).reshape(7, 32), rr[:, None] * 0.0148 * np.cos(aa)], -1), mottled(0x9a1020, 0xc92a34, 200, 2), 'wet', wrap=True, at=(0.040, PY + 0.0088, 0.058))
    d['bite'].blob((0.012, 0.008, 0.010), lambda p: mix(mix(0xe2a04a, 0xb06420, noise(p, 220, 3)), 0xf8e6b8, smooth(0.002, 0.006, p[:, 2])), 'food', e=2.8, n=9, bump=0.16, freq=170)
    return d


def melon_slice(part, at, turn, R=0.062, ang=0.95, th=0.013):
    def fn(q):
        r = R * (0.012 + (q[:, 2] + 1) / 2 * 0.988)
        a = q[:, 0] * ang / 2
        return np.stack([np.sin(a) * r, q[:, 1] * th / 2 * (1 - 0.10 * (np.abs(q[:, 1]) > 0.99) * smooth(0.9, 1, np.abs(q[:, 0]))), np.cos(a) * r - R * 0.55], 1)

    def col(p, c):
        k = np.hypot(p[:, 0], p[:, 2] + R * 0.55) / R
        a = np.arctan2(p[:, 0], p[:, 2] + R * 0.55)
        fl = mix(0xdf2e3c, 0xf4666c, noise(p, 170, 2, 2))
        seed = np.hypot((k - 0.66) * 11, ((a * 7.5 + 0.5) % 1 - 0.5) * 2.4)
        seed2 = np.hypot((k - 0.45) * 11, ((a * 5.0) % 1 - 0.5) * 2.2)
        fl = mix(fl, 0x1b0f0c, smooth(0.62, 0.42, np.minimum(seed, seed2)) * (np.abs(c[:, 1]) > 0.999))
        fl = mix(fl, 0xf8d9cf, smooth(0.80, 0.87, k))
        fl = mix(fl, 0xe4efc3, smooth(0.86, 0.90, k))
        stripe = smooth(0.35, 0.7, np.abs(np.sin(a * 17 + 1.5 * noise(p, 90, 3))))
        return mix(fl, mix(0x1f5a26, 0x6faa4a, stripe), smooth(0.93, 0.955, k))
    part.solid(fn, col, 'wet', (26, 3, 26), at=at, turn=turn)


def pine_chunk(part, at, turn, s=1.0):
    def fn(q):
        r = 0.013 + (q[:, 2] + 1) / 2 * 0.026
        a = q[:, 0] * 0.42
        return np.stack([np.sin(a) * r, q[:, 1] * 0.0062, np.cos(a) * r - 0.026], 1) * s

    def col(p, c):
        a, r = np.arctan2(p[:, 0], p[:, 2] + 0.026 * s), np.hypot(p[:, 0], p[:, 2] + 0.026 * s) / s
        fib = noise(np.stack([a * 12, r * 60, p[:, 1] * 160], 1), 1.4, 2, 2)
        c_ = mix(0xf0bd2c, 0xffe486, fib)
        c_ = mix(c_, 0xfbeeb4, smooth(0.018, 0.014, r))
        return mix(c_, 0xc98f25, smooth(0.0365, 0.039, r) * (0.4 + 0.6 * noise(p, 260, 3)))
    part.solid(fn, col, 'wet', (12, 4, 14), at=at, turn=turn)


def d_platter():
    d = new('base', 'p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'bite')
    b = d['base']
    plate(b, 1.02, 1.12)
    for i, name in enumerate(('p5', 'p2', 'p0')):
        melon_slice(d[name], (-0.088 + i * 0.023, PY + 0.013 + i * 0.0045, -0.012 + i * 0.013), (0.0, 0.7, 0.42), R=0.066)
    for i in range(6):
        lay = i // 4
        pine_chunk(d['p1'], (0.022 + (i % 4) * 0.021 + lay * 0.012, PY + 0.0065 + lay * 0.0125, -0.066 + 0.006 * (i % 2) + 0.004 * lay), (0.04, -0.3 + (i % 4) * 0.24 + lay * 0.7, 0))
    for i in range(4):
        citrus(d['p4'], 'orange', 0.0275, 0.006, at=(0.040 + i * 0.0155, PY + 0.0065 + i * 0.0045, 0.047 - i * 0.0155), turn=(0.32, 0, -0.30), wedges=10)
    r = np.random.default_rng(8)
    g = d['p3']
    spots = [(i % 4 - 1.5 + 0.5 * (i // 4 % 2), 0, i // 4 - 1) for i in range(11)] + [(-1, 1, -0.5), (0, 1, -0.5), (1, 1, -0.5), (-0.5, 1, 0.5), (0.5, 1, 0.5), (0, 2, 0)]
    for i, (x, y, z) in enumerate(spots):
        c = lambda p, i=i: mix(mix(0x3b1840, 0x6d2f63, noise(p, 150, i)), 0xa796b8, 0.45 * smooth(0.45, 0.8, noise(p, 120, i + 4)))
        g.blob((0.0083, 0.0096, 0.0083), c, 'wet', n=8, at=(-0.022 + x * 0.0158 + r.uniform(-0.001, 0.001), PY + 0.009 + y * 0.0125, 0.063 + z * 0.0145), turn=tuple(r.uniform(-0.5, 0.5, 3)))
    g.tube([(-0.022, PY + 0.033, 0.063), (-0.018, PY + 0.046, 0.058), (-0.004, PY + 0.052, 0.052)], [0.0011, 0.0013, 0.0019], 0x7b6a34, 'food', seg=7, n=12)
    for i in range(4):
        b.leaf(0.024, 0.0145, (0x2f7d35, 0x86c46a), 'food', curl=0.35, fold=0.35, n=9, at=(0.000, PY + 0.002, -0.004), turn=rot(0, i * 1.5 + 0.4, 0) @ rot(-0.45, 0, 0))
    melon_cube(d['bite'], (0, 0.001, 0), (0.1, 0.3, 0), 0.0088, 1)
    fork(d.setdefault('tool', Part()))
    return d


def d_fries():
    d = new('base', 'p0', 'p1', 'p2', 'p3', 'p4', 'bite')
    b = d['base']
    plate(b, 0.82)
    cx, H = -0.022, 0.074
    # an enamel cup lined with paper
    prof = [(0, 0.001), (0.034, 0.001), (0.0365, 0.003), (0.0425, H * 0.55), (0.0475, H - 0.002), (0.0488, H), (0.0480, H + 0.0008), (0.0462, H - 0.001), (0.041, H * 0.55), (0.0345, 0.006), (0, 0.005)]
    b.lathe(prof, lambda p: mix(0xd9dcd8, 0x2b4f63, smooth(H - 0.0045, H - 0.0035, p[:, 1])), 'glaze', seg=60, at=(cx, PY, 0))
    b.lathe([(0.0390, H * 0.5), (0.0450, H * 0.9), (0.0490, H * 1.20)], lambda p: mix(0xd8c49c, 0xe9dcbd, noise(p, 210, 2, 2)), 'food', seg=72, n=8,
            wave=lambda a, y: 1 + 0.035 * np.sin(a * 11) * smooth(H * 0.6, H * 1.2, y) + 0.02 * np.sin(a * 5 + 1), at=(cx, PY, 0))
    r = np.random.default_rng(21)
    k = 0
    for p, (n, rad) in enumerate(((6, 0.034), (6, 0.033), (6, 0.028), (6, 0.020), (6, 0.011))):
        for i in range(n):
            a = i * TAU / n + p * 1.17
            u = rad * r.uniform(0.75, 1.0)
            lean = 0.10 + 7.0 * u * r.uniform(0.7, 1.15)
            chip(d[f'p{p}'], (cx + math.cos(a) * u, PY + H * 0.86 + (0.034 - rad) * 0.55 + r.uniform(-0.004, 0.006), math.sin(a) * u), rot(0, -a + PI / 2, 0) @ rot(-PI / 2 + min(lean, 0.42), 0, 0) @ rot(0, 0, r.uniform(0, 3)), 0.040, 40 + k, 0.0044)
            k += 1
    b.lathe([(0.030, 0), (0.036, H * 0.5), (0.030, H * 0.72), (0, H * 0.74)], mottled(0xc9922f, 0xe7b94f, 160, 1), 'food', seg=24, n=8, at=(cx, PY + 0.006, 0))
    for i in range(3):
        chip(b, (0.052 + 0.008 * i, PY + 0.0045 + 0.004 * (i == 1), -0.05 + 0.012 * i), (0, 0.7 + 0.8 * i, 0), 0.026, 90 + i)
    bowl(b, 0.027, 0.02, 0xd8d3c7, at=(0.066, PY, 0.036), seg=40)
    rr, a = np.linspace(0, 1, 14), np.linspace(0, TAU, 48, endpoint=False)
    y = 0.0026 * np.cos(rr[:, None] * 13 - a) * (1 - rr[:, None]) + 0.002 * (1 - rr[:, None])
    b.sheet(np.stack([rr[:, None] * 0.0238 * np.sin(a), y, rr[:, None] * 0.0238 * np.cos(a)], -1), mottled(0xa3130f, 0xc9241a, 90, 1), 'wet', wrap=True, at=(0.066, PY + 0.0142, 0.036))
    for i in range(30):
        a_, u = r.uniform(0, TAU), r.uniform(0.052, 0.09)
        b.blob(0.0006, 0xf4f2ec, 'food', e=6, n=1, at=(math.cos(a_) * u, PY + 0.0009, math.sin(a_) * u), turn=(0, i, 0))
    chip(d['bite'], (0, 0, -0.018), (0, 0.05, 0), 0.026, 5, 0.0044)
    d['bite'].blob((0.0056, 0.005, 0.0062), mottled(0xa3130f, 0xc9241a, 90, 1), 'wet', n=6, at=(0, 0.0008, 0.0055))
    return d


# ---------------------------------------------------------------------- cups
CUP = [(0, 0.006), (0.021, 0.006), (0.0225, 0.0042), (0.0245, 0.0042), (0.0255, 0.0075), (0.0335, 0.018), (0.0395, 0.034), (0.0425, 0.054), (0.0435, 0.0632), (0.0428, 0.0642), (0.0416, 0.0632), (0.0405, 0.054),
       (0.0372, 0.034), (0.0310, 0.019), (0.0220, 0.0115), (0, 0.0100)]


def saucer(part, col=glaze, s=1.0):
    prof = [(0, 0.0022), (0.038, 0.0022), (0.040, 0.0), (0.044, 0.0), (0.047, 0.003), (0.066, 0.0085), (0.0735, 0.0125), (0.0745, 0.0138), (0.0732, 0.0142), (0.064, 0.0112), (0.046, 0.0062), (0.030, 0.0050), (0.0265, 0.0042), (0, 0.0042)]
    part.lathe([(a * s, b) for a, b in prof], col, 'glaze', seg=64)


def cup(part, handle=True, body=0xcfc9bd):
    def paint(p, *_):
        c = mix(body, mix(body, 0x2a1a10, 0.3), 0.6 * noise(p, 40, 3))
        return mix(c, EDGE, smooth(0.0625, 0.0634, p[:, 1]))
    part.lathe(CUP, paint, 'glaze', seg=64)
    if handle:
        part.tube([(0.0392, 0.0515, 0), (0.0505, 0.0555, 0), (0.0620, 0.0480, 0), (0.0590, 0.0330, 0), (0.0470, 0.0245, 0), (0.0365, 0.0265, 0)], [0.0042, 0.0034, 0.0032, 0.0032, 0.0034, 0.0044], lambda p, t: glaze(p), 'glaze', seg=14, n=34, flat=1.5, cap=False)


def cup_outline():
    return [(r, y) for r, y in CUP[9:]][::-1]


def spoon_on_saucer(part):
    q = Part()
    fork(q, spoon=True)
    part.merge(q, at=(-0.022, 0.0165, 0.056), turn=(0.02, 1.62, 0.05), s=0.86)


def latte_art(kind, coffee, milk):
    def top(p, *_):
        x, z = p[:, 0] / 0.0405, p[:, 2] / 0.0405
        r = np.hypot(x, z)
        swirl = 0.05 * (noise(p, 110, 3, 2) - 0.5)
        if kind == 'leaf':                                     # a rosetta: nested chevrons along a stem
            half = 0.62 * np.sqrt(np.clip(1 - ((z - 0.02) / 0.78) ** 2, 0, 1)) * (0.72 + 0.28 * z)
            wave = np.cos((z + 0.62 * np.abs(x) ** 1.15 + swirl) * 23)
            m = smooth(-0.12, 0.18, wave) * smooth(half + 0.03, half - 0.03, np.abs(x))
            m = np.maximum(m, smooth(0.035, 0.015, np.abs(x)) * (z > -0.74) * (z < 0.78))
        else:                                                  # nested hearts
            zz = -(z - 0.05)
            f = lambda s: (x / s) ** 2 + (zz / s - 0.55 * np.sqrt(np.abs(x / s) + 1e-6)) ** 2
            m = smooth(1.05, 0.95, f(0.62) + swirl)
            m = m * (1 - smooth(1.1, 0.95, f(0.47)) * smooth(0.9, 1.05, f(0.38)) * 0.85)
        c = mix(coffee, mix(coffee, milk, 0.35), noise(p, 260, 6, 2) * 0.6)
        c = mix(c, milk, m)
        c = mix(c, mix(coffee, 0x2a1408, 0.35), 0.8 * smooth(0.90, 0.985, r))
        bub = smooth(0.80, 0.86, noise(p, 900, 8)) * smooth(0.72, 0.95, r)
        return mix(c, milk, 0.5 * bub)
    return top


def cup_drink(coffee, top, handle=True, body=0xcfc9bd, spoon=True):
    d = new('base', 'drink')
    b = d['base']
    saucer(b)
    q = Part()
    cup(q, handle, body)
    d['held'] = q                                               # the cup itself: leaves the saucer with the hand
    liquid(d['drink'], cup_outline(), 0.0104, 0.0555, coffee, wall=0.0002, top=top, mat='wet')
    if spoon:
        spoon_on_saucer(b)
    return d


def d_latte():
    d = cup_drink(0xa9713d, latte_art('leaf', 0xa8683a, 0xf4e6cf))
    b = d['base']
    # a small biscuit on the saucer
    b.blob((0.0155, 0.0036, 0.0085), lambda p: mix(0xd49a4a, 0x8a4f1c, 0.8 * noise(p, 260, 2, 2)), 'food', e=5, n=9, bump=0.06, freq=240, at=(0.030, 0.0135, 0.046), turn=(0.06, -0.55, 0.1))
    return d


def crema(p, *_):
    r = np.hypot(p[:, 0], p[:, 2]) / 0.0405
    c = mix(0x1f0f08, 0x3a1d0e, noise(p, 90, 2, 2))
    return mix(c, 0xa8692f, np.clip(0.9 * smooth(0.80, 0.97, r + 0.12 * (noise(p, 130, 4, 2) - 0.5)) + 0.35 * smooth(0.72, 0.8, noise(p, 420, 5)) * smooth(0.5, 0.9, r), 0, 1))


def d_americano():
    d = cup_drink(0x2a140a, crema, body=0x33464f)
    for i in range(2):
        d['base'].blob((0.0062, 0.0056, 0.0062), lambda p: mix(0xc08a4a, 0xe5bd82, noise(p, 900, 1)), 'food', e=9, n=6, bump=0.05, freq=700, at=(0.034 + i * 0.013, 0.0145 + 0.0008 * i, 0.044 - i * 0.008), turn=(0.08, 0.4 + i, 0.08))
    return d


def d_matcha():
    d = cup_drink(0x7ea03f, latte_art('heart', 0x86a944, 0xeef1cf), body=0x6d7a63, spoon=False)
    # the bamboo whisk's little cousin: a scoop with matcha on it
    b = d['base']
    b.tube([(-0.05, 0.0155, 0.040), (0.0, 0.0165, 0.060), (0.048, 0.0155, 0.043)], [0.0016, 0.0017, 0.0028], lambda p, t: mix(0xcaa862, 0xa98240, noise(p, 160, 2)), 'food', seg=8, n=18, flat=0.5)
    b.blob((0.006, 0.0024, 0.005), mottled(0x5f8a26, 0x86ab3e, 300, 1), 'food', n=7, bump=0.2, freq=300, at=(0.046, 0.0175, 0.043))
    return d


def d_tea():
    d = new('base', 'drink', 'held', 'float')
    cel = lambda p, *_: mix(mix(0x8fb7a2, 0xb7d2c0, noise(p, 60, 2, 2)), 0x6e9683, 0.6 * smooth(0.985, 1.0, np.abs(np.sin(p[:, 1] * 260))))
    b, h = d['base'], d['held']
    saucer(b, cel, 0.86)
    prof = [(0, 0.0058), (0.0165, 0.0058), (0.0180, 0.0042), (0.0200, 0.0042), (0.0210, 0.0075), (0.0285, 0.0190), (0.0325, 0.0350), (0.0355, 0.0505), (0.0362, 0.0515), (0.0352, 0.0512), (0.0310, 0.0350), (0.0265, 0.0195), (0.0180, 0.0110), (0, 0.0100)]
    h.lathe(prof, cel, 'glaze', seg=60)
    liquid(d['drink'], [(r, y) for r, y in prof[8:]][::-1], 0.0104, 0.0435, 0xc99a3a, wall=0.0002, top=lambda p, *_: mix(0xc8942f, 0xe4bf66, smooth(0.0, 0.034, np.hypot(p[:, 0], p[:, 2]))), mat='wet')
    # jasmine blossoms on the tea
    for k, (x, z) in enumerate(((0.009, 0.006), (-0.012, -0.006))):
        for i in range(5):
            d['float'].leaf(0.0072, 0.0050, (0xf6f3e8, 0xfffdf4), 'food', curl=-0.35, fold=0.25, n=5, at=(x, 0.0438, z), turn=(0, k + i * TAU / 5, 0))
        d['float'].blob((0.0013, 0.0011, 0.0013), 0xe4c765, 'food', n=3, at=(x, 0.0446, z))
    # the pot
    p0 = Part()
    p0.lathe([(0, 0.002), (0.022, 0.002), (0.024, 0.0), (0.0265, 0.0), (0.0275, 0.004), (0.0400, 0.0165), (0.0455, 0.0330), (0.0420, 0.0490), (0.0290, 0.0605), (0.0215, 0.0630), (0.0205, 0.0650)], cel, 'glaze', seg=64, n=44)
    p0.lathe([(0.0232, 0.0634), (0.0236, 0.0650), (0.0195, 0.0690), (0.0105, 0.0725), (0.0048, 0.0742), (0.0040, 0.0765), (0.0062, 0.0800), (0.0060, 0.0832), (0.0030, 0.0850), (0, 0.0852)], cel, 'glaze', seg=48, n=32)
    p0.tube([(-0.034, 0.0270, 0), (-0.0500, 0.0330, 0), (-0.0590, 0.0465, 0), (-0.0700, 0.0590, 0)], [0.0105, 0.0082, 0.0056, 0.0044], lambda p, t: cel(p), 'glaze', seg=16, n=26, capcol=0x20150c)
    p0.tube([(0.038, 0.0500, 0), (0.056, 0.0570, 0), (0.069, 0.0450, 0), (0.063, 0.0280, 0), (0.043, 0.0210, 0)], [0.0046, 0.0038, 0.0036, 0.0036, 0.0044], lambda p, t: cel(p), 'glaze', seg=14, n=32, flat=1.35, cap=False)
    b.merge(p0, at=(0.118, 0, -0.062), turn=(0, 0.5, 0))
    return d


# ---------------------------------------------------------------------- tea in the houses on the mountain
def blossom(part, at, s=1.0, k=0):
    """A tiny osmanthus flower."""
    for i in range(4):
        part.leaf(0.0030 * s, 0.0024 * s, (0xe8a020, 0xffd257), 'food', curl=-0.3, fold=0.2, n=3, at=at, turn=(0, k + i * TAU / 4, 0))


def d_gaiwan():
    d = new('base', 'drink', 'held', 'float')
    blue = lambda p, *_: mix(0xf1efe8, 0x2c4f8f, 0.85 * smooth(0.62, 0.70, noise(p, 95, 4, 2)) * smooth(0.012, 0.016, p[:, 1]) * smooth(0.043, 0.039, p[:, 1]))
    b, h = d['base'], d['held']
    saucer(b, lambda p, *_: mix(0xf1efe8, 0x2c4f8f, 0.8 * smooth(0.0035, 0.0015, np.abs(np.hypot(p[:, 0], p[:, 2]) - 0.058))), 0.84)
    prof = [(0, 0.0058), (0.0170, 0.0058), (0.0185, 0.0042), (0.0205, 0.0042), (0.0215, 0.0085), (0.0300, 0.0200), (0.0385, 0.0350), (0.0465, 0.0500), (0.0482, 0.0515), (0.0466, 0.0512), (0.0370, 0.0350), (0.0280, 0.0200), (0.0185, 0.0110), (0, 0.0100)]
    h.lathe(prof, blue, 'glaze', seg=60)
    liquid(d['drink'], [(r, y) for r, y in prof[9:]][::-1], 0.0104, 0.0425, 0xa8a83e, wall=0.0002, top=lambda p, *_: mix(0xa9a63a, 0xd3cf73, smooth(0.0, 0.04, np.hypot(p[:, 0], p[:, 2]))), mat='wet')
    r = np.random.default_rng(5)
    for i in range(9):                              # opened leaves of green tea
        a, u = r.uniform(0, TAU), r.uniform(0.004, 0.03)
        d['float'].leaf(r.uniform(0.011, 0.016), 0.0045, (0x5f7f2c, 0x93ab4a), 'food', curl=0.3, fold=0.5, n=5, at=(math.cos(a) * u, 0.0430, math.sin(a) * u), turn=(0, r.uniform(0, 6), 0))
    lid = Part()                                    # the lid leans against the saucer
    lid.lathe([(0, 0.0012), (0.030, 0.0030), (0.0425, 0.0), (0.0432, 0.0012), (0.0330, 0.0085), (0.0150, 0.0150), (0.0085, 0.0162), (0.0080, 0.0190), (0.0115, 0.0225), (0.0105, 0.0240), (0.0085, 0.0225), (0, 0.0212)], lambda p, *_: mix(0xf1efe8, 0x2c4f8f, 0.85 * smooth(0.62, 0.70, noise(p, 95, 7, 2)) * smooth(0.0145, 0.012, p[:, 1]) * smooth(0.002, 0.004, p[:, 1])), 'glaze', seg=56, n=40)
    b.merge(lid, at=(0.088, 0.0305, 0.012), turn=(0, 0, -1.02))
    p0 = Part()                                     # a small clay pot of hot water to pour again
    clay = lambda p, *_: mix(0x7a3d25, 0x9a5535, noise(p, 60, 3, 2))
    p0.lathe([(0, 0.002), (0.024, 0.002), (0.026, 0.0), (0.029, 0.002), (0.0430, 0.0160), (0.0480, 0.0320), (0.0430, 0.0480), (0.0300, 0.0580), (0.0230, 0.0600)], clay, 'glaze', seg=60, n=36)
    p0.lathe([(0.0245, 0.0595), (0.0245, 0.0615), (0.0180, 0.0665), (0.0070, 0.0690), (0.0045, 0.0715), (0.0072, 0.0750), (0.0050, 0.0785), (0, 0.0792)], clay, 'glaze', seg=44, n=24)
    p0.tube([(-0.038, 0.0260, 0), (-0.0540, 0.0330, 0), (-0.0640, 0.0460, 0), (-0.0740, 0.0570, 0)], [0.0110, 0.0084, 0.0060, 0.0046], lambda p, t: clay(p), 'glaze', seg=16, n=22, capcol=0x20100a)
    p0.tube([(0.040, 0.0480, 0), (0.060, 0.0550, 0), (0.073, 0.0410, 0), (0.064, 0.0240, 0), (0.044, 0.0200, 0)], [0.0050, 0.0042, 0.0040, 0.0040, 0.0050], lambda p, t: clay(p), 'glaze', seg=14, n=28, cap=False)
    b.merge(p0, at=(-0.02, 0, -0.118), turn=(0, 0.35, 0))
    return d


def d_osmanthus():
    d = new('base', 'p0', 'p1', 'p2', 'p3', 'bite')
    b = d['base']
    leafy = lambda p, *_: mix(mix(0x8fb7a2, 0xb7d2c0, noise(p, 60, 2, 2)), 0x6e9683, smooth(0.0205, 0.0220, p[:, 1]))
    prof = [(0.0, 0.003), (0.056, 0.003), (0.059, 0.0), (0.064, 0.0), (0.069, 0.003), (0.092, 0.009), (0.108, 0.0176), (0.1115, 0.0205), (0.1111, 0.0222), (0.1088, 0.0218), (0.090, 0.0125), (0.072, 0.0085), (0.062, 0.0078), (0.0, 0.0078)]
    b.lathe(prof, leafy, 'glaze', seg=72)
    for k in range(3):                              # a bamboo leaf under the cakes
        b.leaf(0.082, 0.017, (0x2f6b2c, 0x6fa04c), 'food', curl=0.12, fold=0.15, n=10, at=(0, PY + 0.0006 + k * 0.0004, 0), turn=(0, 0.5 + k * TAU / 3, 0))
    r = np.random.default_rng(3)

    def cake(part, at, yaw, seed):
        def col(p, *_):                             # layers of rice flour and jelly, set with flowers
            y = p[:, 1]
            c = mix(0xf7edd2, 0xecd9a6, noise(p, 160, seed, 2))
            return mix(c, 0xe3a435, 0.85 * smooth(0.0016, 0.0032, y) + 0.1)
        part.blob((0.0190, 0.0118, 0.0190), col, 'wet', e=7.0, n=10, at=(at[0], at[1] + 0.0118, at[2]), turn=(0, yaw, 0))
        for i in range(7):
            x, z = r.uniform(-0.013, 0.013, 2)
            blossom(part, (at[0] + x, at[1] + 0.0242, at[2] + z), r.uniform(0.8, 1.2), i)
    y = PY + 0.0022
    for name, x, z, up, yaw in (('p0', 0.0, 0.002, 0.0242, 0.5), ('p1', 0.032, 0.024, 0, 0.2), ('p2', -0.034, 0.018, 0, -0.25), ('p3', 0.002, -0.035, 0, 0.1)):
        cake(d[name], (x, y + up, z), yaw, int(abs(x) * 900))
    for i in range(16):
        a, u = r.uniform(0, TAU), r.uniform(0.055, 0.085)
        blossom(b, (math.cos(a) * u, PY + 0.0012 + max(0, u - 0.07) * 0.18, math.sin(a) * u), 1.0, i)
    d['bite'].blob((0.0095, 0.0075, 0.0090), lambda p: mix(0xf7edd2, 0xe3a435, smooth(-0.001, 0.003, p[:, 1])), 'wet', e=4.0, n=8)
    blossom(d['bite'], (0, 0.0078, 0), 1.0)
    return d


def d_tangyuan():
    d = new('base', 'p0', 'p1', 'p2', 'p3', 'bite')
    b = d['base']
    saucer(b, lambda p, *_: mix(0x2a3f5e, 0x486a92, noise(p, 60, 2, 2)), 1.0)
    bowl(b, 0.066, 0.052, 0x35557f, at=(0, 0.005, 0))
    rr, aa = np.linspace(0, 1, 12), np.linspace(0, TAU, 48, endpoint=False)
    soup = np.stack([rr[:, None] * 0.0600 * np.sin(aa), np.zeros((12, 48)) + 0.0425, rr[:, None] * 0.0600 * np.cos(aa)], -1)
    b.sheet(soup, lambda p, *_: mix(0xf0dfae, 0xf7efd6, noise(p, 90, 4, 2)), 'wet', wrap=True)
    r = np.random.default_rng(8)
    for i in range(20):
        a = i * 2.399963
        u = 0.0455 * math.sqrt((i + 0.4) / 20)
        d[f'p{i % 4}'].blob(0.0088 * r.uniform(0.92, 1.06), lambda p: mix(0xfbf6ea, 0xeee2c8, noise(p, 70, 5, 2)), 'wet', e=2.0, n=8, at=(math.sin(a) * u, 0.0432, math.cos(a) * u))
    for i in range(16):
        a, u = r.uniform(0, TAU), r.uniform(0.005, 0.054)
        blossom(d[f'p{i % 4}'], (math.cos(a) * u, 0.0532 if u < 0.047 else 0.0432, math.sin(a) * u), 1.0, i)
    for i in range(4):                              # wolfberries
        a = i * 1.7 + 0.4
        d[f'p{i}'].blob((0.0030, 0.0028, 0.0046), 0xc2331c, 'wet', n=6, at=(math.cos(a) * 0.052, 0.0436, math.sin(a) * 0.052), turn=(0, a * 2, 0))
    fork(d.setdefault('tool', Part()), spoon=True)
    d['bite'].blob(0.0082, 0xfaf4e6, 'wet', n=8, at=(0, 0.0005, 0))
    return d


# ---------------------------------------------------------------------- glasses
def glass_drink(prof, y0, y1, col, top=None, cold=30, wall=0.0016, mat='liquid'):
    """The glass (held) with its drink. The garnish on the rim goes into `held`, what swims into `float`."""
    d = new('held', 'drink', 'float')
    p = outline(prof, 60)
    glassware(d['held'], p)
    liquid(d['drink'], p[p[:, 1] >= y0 - 0.004] if y0 > 0.03 else p[3:], y0, y1, col, wall, top, mat=mat)
    if cold:
        drops(d['held'], p, cold, y0 + 0.004, y1 * 0.96, 3)
    return d


def slush(a, b, seed=1):
    return lambda p, *_: mix(a, b, smooth(0.3, 0.7, noise(p, 260, seed, 2)))


def tint(c, alpha):
    return lambda p, *_: np.hstack([np.tile(rgb(c), (len(p), 1)), np.full((len(p), 1), alpha)])


def d_smoothie():
    d = glass_drink(HIGHBALL, 0.006, 0.126, slush(0xf59a14, 0xffc04a), mat='wet')
    # crushed ice piled over the rim of the drink
    r = np.random.default_rng(3)
    for i in range(26):
        a, u = i * 2.4, 0.026 * math.sqrt(i / 26)
        d['float'].blob(0.0062, slush(0xf7a522, 0xffd070, i), 'wet', e=4, n=4, bump=0.2, freq=260, seed=i, at=(math.cos(a) * u, 0.1262 + 0.010 * (1 - (u / 0.028) ** 2), math.sin(a) * u), turn=tuple(r.uniform(0, 3, 3)))
    h = d['held']
    rim_slice(h, 'lemon', HIGHBALL, a=2.2)
    straw(h, (0.010, 0.012, -0.004), (-0.012, 0.176, -0.012), 0x2f9db0)
    for i in range(3):
        h.leaf(0.022, 0.013, (0x2f7d35, 0x86c46a), 'food', curl=0.4, fold=0.4, n=9, at=(0.004, 0.137, 0.008), turn=rot(0, i * 1.1 - 0.6, 0) @ rot(-0.9, 0, 0))
    return d


def d_coconut():
    d = glass_drink(HIGHBALL, 0.006, 0.112, lambda p, *_: np.hstack([mix(0xf1efe2, 0xfffdf4, noise(p, 40, 2)), np.full((len(p), 1), 0.72)]))
    ice(d['float'], [(0.010, 0.108, 0.008), (-0.012, 0.110, 0.002), (0.002, 0.112, -0.013), (0.0, 0.094, 0.0)], 0.0100)
    h = d['held']
    straw(h, (0.010, 0.012, -0.004), (-0.012, 0.176, -0.012), 0x4f8f3a)
    # a curved piece of coconut on the rim: white flesh, brown shell
    a = np.linspace(-0.75, 0.75, 22)
    for r0, r1, c, m in ((0.030, 0.0385, 0xf7f3e8, 'wet'), (0.0385, 0.0410, 0x5a3820, 'food')):
        def fn(q, r0=r0, r1=r1):
            ang = q[:, 0] * 0.78
            k = np.sqrt(np.clip(1 - (q[:, 0] * 0.97) ** 2, 0.02, 1))
            rr = (r0 + r1) / 2 + q[:, 2] * (r1 - r0) / 2
            return np.stack([np.sin(ang) * rr, np.cos(ang) * rr - 0.036, q[:, 1] * 0.0068 * k], 1)
        h.solid(fn, (lambda p, q_, c=c: mix(c, mix(c, 0x000000, 0.2), noise(p, 420, 1))), m, (24, 4, 4), at=(0.026, 0.1455, 0.022), turn=(0, 0.87, 0.25))
    for i in range(4):
        h.leaf(0.050 - 0.006 * i, 0.0065, (0x3b7a2c, 0x86b85a), 'food', curl=0.45, fold=0.5, n=12, at=(-0.022, 0.134, 0.018), turn=rot(0, -0.9 + 0.35 * i, 0) @ rot(-1.05 + 0.1 * i, 0, 0))
    return d


def d_lemontea():
    amber = lambda p, *_: np.hstack([mix(0x8a3d12, 0xc77a2c, smooth(0.0, 0.11, p[:, 1])), np.full((len(p), 1), 0.80)])
    d = glass_drink(HIGHBALL, 0.006, 0.114, amber)
    ice(d['float'], [(0.011, 0.112, 0.008), (-0.013, 0.113, 0.0), (0.003, 0.111, -0.014), (0.004, 0.092, 0.004), (-0.008, 0.074, -0.006)], 0.0102, 2)
    citrus(d['float'], 'lemon', 0.0215, 0.0036, at=(-0.0035, 0.098, 0.0065), turn=(1.25, 0.2, 0.2))
    h = d['held']
    rim_slice(h, 'lemon', HIGHBALL, a=2.2)
    straw(h, (0.010, 0.012, -0.004), (-0.012, 0.176, -0.012), 0xd9573f)
    for i in range(4):
        h.leaf(0.020, 0.012, (0x2f7d35, 0x86c46a), 'food', curl=0.4, fold=0.4, n=9, at=(0.012, 0.126, 0.004), turn=rot(0, i * 1.2 - 0.6, 0) @ rot(-1.0, 0, 0))
    return d


def d_sunset():
    def dusk(p, *_):
        t = (p[:, 1] - 0.044) / 0.10 + 0.05 * (noise(p, 60, 2, 2) - 0.5)
        c = mix(0xb3122a, 0xe8542a, smooth(0.0, 0.32, t))
        c = mix(c, 0xf7a02c, smooth(0.25, 0.7, t))
        return np.hstack([mix(c, 0xfbbf4a, smooth(0.7, 1.0, t)), np.full((len(p), 1), 0.93)])
    d = glass_drink(HURRICANE, 0.044, 0.146, dusk)
    ice(d['float'], [(0.010, 0.144, 0.008), (-0.012, 0.1445, 0.002), (0.002, 0.143, -0.013)], 0.0095, 4)
    h = d['held']
    rim_slice(h, 'orange', HURRICANE, a=2.2, r=0.027)
    straw(h, (0.008, 0.050, -0.003), (-0.014, 0.196, -0.012), 0xf3efe4, 0xe2553f)
    cherry(h, (0.020, 0.1655, 0.024))
    return d


def d_lagoon():
    blue = lambda p, *_: np.hstack([mix(0x0b5fae, 0x43c3e6, smooth(0.0, 0.115, p[:, 1] + 0.012 * noise(p, 60, 1))), np.full((len(p), 1), 0.86)])
    d = glass_drink(HIGHBALL, 0.006, 0.116, blue)
    ice(d['float'], [(0.011, 0.114, 0.008), (-0.013, 0.115, 0.0), (0.003, 0.113, -0.014), (0.002, 0.095, 0.004)], 0.0102, 6)
    h = d['held']
    rim_slice(h, 'lemon', HIGHBALL, a=2.2)
    straw(h, (0.010, 0.012, -0.004), (-0.012, 0.176, -0.012), 0xf3efe4, 0x2f86c4)
    cherry(h, (0.016, 0.1455, 0.024), 2)
    return d


def d_colada():
    d = glass_drink(HURRICANE, 0.044, 0.150, slush(0xf3e6bd, 0xfdf6df), mat='wet')
    r = np.random.default_rng(5)
    for i in range(22):
        a, u = i * 2.4, 0.024 * math.sqrt(i / 22)
        d['float'].blob(0.0060, slush(0xf6ecc8, 0xfffaea, i), 'wet', e=4, n=4, bump=0.2, freq=260, seed=i, at=(math.cos(a) * u, 0.1502 + 0.009 * (1 - (u / 0.027) ** 2), math.sin(a) * u), turn=tuple(r.uniform(0, 3, 3)))
    h = d['held']
    a = 2.2
    pine_chunk(h, (math.sin(a) * 0.036, 0.170, math.cos(a) * 0.036), rot(0, a + PI / 2, 0) @ rot(-PI / 2, 0, 0) @ rot(0, PI, 0), 1.05)
    for i in range(3):
        h.leaf(0.036, 0.008, (0x3b7a2c, 0x86b85a), 'food', curl=0.3, fold=0.5, n=9, at=(math.sin(a) * 0.036, 0.172, math.cos(a) * 0.036), turn=rot(0, a - 0.5 + 0.5 * i, 0) @ rot(-1.15, 0, 0))
    cherry(h, (0.020, 0.1655, 0.024))
    straw(h, (0.008, 0.050, -0.003), (-0.014, 0.196, -0.012), 0xe2553f)
    # a paper parasol
    c, m = np.array([0.010, 0.196, -0.018]), rot(0.35, 0.3, -0.45)
    n, seg = 7, 48
    rr, th = np.linspace(0, 1, n), np.linspace(0, TAU, seg, endpoint=False)
    y = -0.40 * rr[:, None] * 0.030 * (1 + 0.10 * np.cos(th * 8) * rr[:, None])
    P = np.stack([rr[:, None] * 0.030 * np.sin(th), y, rr[:, None] * 0.030 * np.cos(th)], -1)
    paper = lambda p, *_: mix(mix(0xe8576a, 0xf6b9a0, smooth(0.35, 0.65, np.abs(np.hypot(p[:, 0], p[:, 2]) / 0.030 * 2 - 1))), 0xf9e7c8, smooth(0.93, 0.99, np.cos(np.arctan2(p[:, 0], p[:, 2]) * 8)))
    h.sheet(P, paper, 'food', wrap=True, at=c, turn=m)
    h.sheet(P - (0, 0.0006, 0), 0xe9c9a8, 'food', wrap=True, flip=True, at=c, turn=m)
    h.tube([(0, 0.004, 0), (0, -0.058, 0)], 0.0009, 0xc9a368, 'food', seg=6, n=4, at=c, turn=m)
    return d


def d_orange():
    pulp = lambda p, *_: mix(0xf08a10, 0xfbb03a, np.clip(noise(p, 200, 2, 3) + 0.25 * smooth(0.06, 0.105, p[:, 1]), 0, 1))
    d = glass_drink(TUMBLER, 0.006, 0.104, pulp, mat='wet')
    ice(d['float'], [(0.010, 0.1035, 0.010), (-0.013, 0.104, 0.0)], 0.0095, 3)
    h = d['held']
    rim_slice(h, 'orange', TUMBLER, a=2.2, r=0.028)
    straw(h, (0.010, 0.012, -0.004), (-0.012, 0.152, -0.012), 0x4f8f3a)
    return d


DISHES = {k[2:]: f for k, f in list(globals().items()) if k.startswith('d_') and callable(f)}


# ====================================================================== contact shading and export
def shade(parts, strength=0.62, reach=0.045, rays=20):
    """Darken the vertices that see little of the sky, as an occlusion bake would, with a warm tint."""
    solid_v, solid_f, n = [], [], 0
    for q in parts.values():
        v = np.vstack(q.v)
        solid_v.append(v)
        solid_f += [tuple(i + n for i in f) for f, m in zip(q.f, q.m) if m not in ('glass', 'liquid')]
        n += len(v)
    if not solid_f:
        return
    tree = BVHTree.FromPolygons([tuple(p) for p in np.vstack(solid_v)], solid_f)
    rnd = np.random.default_rng(0)
    u, a = (np.arange(rays) + 0.5) / rays, np.arange(rays) * 2.39996
    hemi = np.stack([np.sqrt(u) * np.cos(a), np.sqrt(u) * np.sin(a), np.sqrt(1 - u)], 1)
    for q in parts.values():
        v, c = np.vstack(q.v), np.vstack(q.c)
        nrm = np.zeros_like(v)
        for f, m in zip(q.f, q.m):
            p = v[list(f[:3])]
            k = np.cross(p[1] - p[0], p[2] - p[0])
            if len(f) == 4:
                k = k + np.cross(v[f[2]] - v[f[0]], v[f[3]] - v[f[0]])
            for i in f:
                nrm[i] += k
        nrm /= np.linalg.norm(nrm, axis=1)[:, None] + 1e-15
        clear = np.zeros(len(v), bool)
        for f, m in zip(q.f, q.m):
            if m in ('glass', 'liquid') or m.endswith('!'):
                clear[list(f)] = True
        t = np.where(np.abs(nrm[:, 1:2]) < 0.9, np.array([[0, 1.0, 0]]), np.array([[1.0, 0, 0]]))
        s = np.cross(nrm, t); s /= np.linalg.norm(s, axis=1)[:, None] + 1e-15
        w = np.cross(nrm, s)
        occ = np.zeros(len(v))
        for i in np.nonzero(~clear)[0]:
            d = hemi[:, :1] * s[i] + hemi[:, 1:2] * w[i] + hemi[:, 2:] * nrm[i]
            o = Vector(v[i] + nrm[i] * 0.0007)
            for ray in d:
                hit = tree.ray_cast(o, Vector(ray), reach)
                if hit[0] is not None:
                    occ[i] += 1 - (hit[3] / reach) * 0.8
        k = np.clip(occ / rays, 0, 1) * strength
        c[:, :3] *= np.stack([1 - k * 0.92, 1 - k * 0.98, 1 - k], 1)
        q.v, q.c = [v], [c]


MATS = {}


def material(name):
    if name not in MATS:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        MATS[name] = m
    return MATS[name]


def to_object(name, q):
    v, c = np.vstack(q.v), np.vstack(q.c)
    q.m = [m.rstrip('!') for m in q.m]
    me = bpy.data.meshes.new(name)
    me.from_pydata([(p[0], -p[2], p[1]) for p in v], [], q.f)
    names = sorted(set(q.m))
    for m in names:
        me.materials.append(material(m))
    me.polygons.foreach_set('material_index', [names.index(m) for m in q.m])
    col = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    col.data.foreach_set('color', np.clip(c, 0, 1).astype(np.float32).ravel())
    me.color_attributes.active_color = col
    me.color_attributes.render_color_index = 0
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-6)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-7)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(50))
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o


def main():
    args = sys.argv[1:]
    only = args[args.index('--only') + 1].split(',') if '--only' in args else list(DISHES)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    out, total, t0 = [], 0, time.time()
    for name in only:
        parts = {k: q for k, q in DISHES[name]().items() if q.n}
        loose = {k: parts.pop(k) for k in ('bite', 'tool') if k in parts}
        shade(parts)
        for k, q in loose.items():
            shade({k: q})
        parts.update(loose)
        tris = 0
        for k, q in parts.items():
            o = to_object(f'{name}__{k}', q)
            out.append(o)
            tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
        total += tris
        print(f'{name:10s} {len(parts)} parts, {tris} triangles, {time.time() - t0:.0f}s', flush=True)
    tmp = os.environ.get('VILLA_TMP', '/tmp/villa')
    os.makedirs(tmp, exist_ok=True)
    for o in out:
        o.select_set(True)
    bpy.context.view_layer.objects.active = out[0]
    path = args[args.index('--out') + 1] if '--out' in args else os.path.join(tmp, 'dishes.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT', export_animations=False)
    print(f'{total} triangles in all')


if __name__ == '__main__':
    main()
