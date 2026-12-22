"""The limestone islands that stand in the sea off Crescent Bay: sheer fluted walls undercut by the tide, hung with green,
a rock gate one can sail through, palms and trees on top.

Each is a distance function sampled on a grid and meshed by marching cubes (needs `pip install scikit-image
fast-simplification scipy` besides bpy). Metres, y = 0 is sea level, +z faces the open sea, -z the bay.
"""
import math
import random

import fast_simplification
import numpy as np
from canopy import canopy
from skit import sphere
from kit import MB, UP, hexc, mix, norm, shade, tube, v3
from scenery_plants import palm_frond
from scipy.ndimage import map_coordinates
from skimage import measure

LEAF_LO, LEAF_HI = hexc('#a5bd7a'), hexc('#f4f8c4')
STONE_LIT, STONE_DARK, STONE_WARM = np.array(hexc('#efe8da')), np.array(hexc('#8d8a84')), np.array(hexc('#d9b98c'))
MOSS = np.array(hexc('#5f7a37'))


class Noise:
    """Smooth noise in -1..1 on any array of points."""

    def __init__(self, seed):
        self.g = np.random.default_rng(seed).uniform(-1, 1, (32, 32, 32)).astype(np.float32)

    def __call__(self, x, y, z):
        return map_coordinates(self.g, [np.asarray(x) % 32, np.asarray(y) % 32, np.asarray(z) % 32], order=1, mode='grid-wrap')

    def fbm(self, x, y, z, octaves=3):
        t, a = 0.0, 1.0
        for k in range(octaves):
            t = t + a * self(x * 2 ** k + k * 7.3, y * 2 ** k + k * 3.1, z * 2 ** k + k * 5.7)
            a *= 0.5
        return t / 1.6


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def isle(emit, name, seed, pillars, holes=(), voxel=0.85, tris=15000, trees=60, palms=6):
    """pillars: (x, z, radius, height, squash along z); holes: ellipsoids (centre, half sizes) cut right through."""
    noise, rng = Noise(seed), random.Random(seed)

    def sdf(x, y, z):
        # the walls wander, more the higher they rise, so no pillar is a cone
        wx = x + 2.6 * noise(x / 15, y / 17, z / 15) + 0.7 * noise(x / 4.2, y / 7, z / 4.2 + 9)
        wz = z + 2.6 * noise(x / 15 + 11, y / 17, z / 15) + 0.7 * noise(x / 4.2, y / 7 + 5, z / 4.2)
        d = None
        for (cx, cz, r, h, sq) in pillars:
            qx, qz = wx - cx, (wz - cz) / sq
            rad = np.sqrt(qx * qx + qz * qz)
            t = np.clip(y / h, 0, 1.2)
            # undercut at the waterline, widest a little above it, drawn in towards a rounded head
            R = r * (1.04 - 0.3 * t ** 1.5 - 0.17 * np.exp(-((y - 0.7) / 1.7) ** 2) + 0.12 * np.clip(-y / 5, 0, 1))
            side = (rad - R) * 0.9
            top = (y - h + 0.62 * rad * rad / r) * 0.72         # a rounded head
            e = np.where((side > 0) & (top > 0), np.hypot(side, top), np.maximum(side, top))
            d = e if d is None else smin(d, e, 2.6)
        for (c, half) in holes:
            q = np.sqrt(((x - c[0] + 1.4 * noise(y / 6, z / 6, x / 9)) / half[0]) ** 2 + ((y - c[1]) / half[1]) ** 2 + ((z - c[2]) / half[2]) ** 2)
            d = np.maximum(d, -(q - 1) * min(half[0], half[1]) * 0.9)
        # rain has cut flutes down the walls; ledges run across them
        flute = np.abs(noise(x / 2.3, y / 26, z / 2.3 + 4)) + 0.5 * np.abs(noise(x / 1.15 + 3, y / 14, z / 1.15))
        ledge = noise(x / 19, y / 2.7, z / 19 + 2)
        return d + 1.25 * (0.55 - flute) * np.clip(y / 4, 0.25, 1) - 0.75 * np.clip(ledge, 0, 1) + 0.5 * noise.fbm(x / 5, y / 5, z / 5)

    lo = np.array([min(p[0] - p[2] for p in pillars) - 6, -6.0, min(p[1] - p[2] * p[4] for p in pillars) - 6])
    hi = np.array([max(p[0] + p[2] for p in pillars) + 6, max(p[3] for p in pillars) + 5, max(p[1] + p[2] * p[4] for p in pillars) + 6])
    n = np.ceil((hi - lo) / voxel).astype(int) + 1
    ax = [lo[k] + np.arange(n[k]) * voxel for k in range(3)]
    X, Y, Z = np.meshgrid(*ax, indexing='ij')
    vol = sdf(X, Y, Z).astype(np.float32)
    vol[:, 0] = np.maximum(vol[:, 0], 0.01)
    V, F, _, _ = measure.marching_cubes(np.pad(vol, 1, constant_values=3.0), 0.0, spacing=(voxel,) * 3)
    V = V + lo - voxel
    lab = measure.label(np.pad(vol, 1, constant_values=3.0) < 0)          # crumbs that float free are dropped
    if lab.max() > 1:
        big = np.argmax(np.bincount(lab.ravel())[1:]) + 1
        k = np.clip(np.round((V - lo) / voxel + 1).astype(int), 1, np.array(lab.shape) - 2)
        near = np.zeros(len(V), bool)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    near |= lab[k[:, 0] + dx, k[:, 1] + dy, k[:, 2] + dz] == big
        F = F[near[F].all(axis=1)]
    V, F = fast_simplification.simplify(V.astype(np.float32), F.astype(np.int32), target_count=tris)
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    F = F[np.unique(np.sort(F, axis=1), axis=0, return_index=True)[1]]
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    fn = np.cross(b - a, c - a)
    if float(np.einsum('ij,ij->i', a, fn).sum()) < 0:
        F, fn = F[:, ::-1], -fn
    N = np.zeros_like(V)
    for k in range(3):
        np.add.at(N, F[:, k], fn)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)

    # ---- colour: pale grey stone with dark runs of water, warm under the overhangs, green wherever soil can hold
    S = lambda d: sdf(V[:, 0] + N[:, 0] * d, V[:, 1] + N[:, 1] * d, V[:, 2] + N[:, 2] * d)
    open_ = np.clip(0.5 * S(2.2) / 2.2 + 0.5 * S(5.5) / 5.5, 0, 1)
    run = np.clip(noise(V[:, 0] / 1.7, V[:, 1] / 30, V[:, 2] / 1.7) * 1.3 + 0.35 * noise(V[:, 0] / 0.8, V[:, 1] / 18, V[:, 2] / 0.8), 0, 1)
    warm = np.clip(noise(V[:, 0] / 7, V[:, 1] / 9, V[:, 2] / 7 + 8) * 1.2 - 0.1 + 0.7 * np.clip(-N[:, 1], 0, 1), 0, 1)
    col = STONE_LIT + (STONE_DARK - STONE_LIT) * run[:, None] * 0.85
    col = col + (STONE_WARM - col) * warm[:, None] * 0.6
    moss = np.clip((N[:, 1] - 0.25) * 2.2 + noise(V[:, 0] / 3, V[:, 1] / 3, V[:, 2] / 3) * 0.7, 0, 1) * np.clip((V[:, 1] - 3) / 3, 0, 1)
    col = col + (MOSS - col) * moss[:, None]
    tide = np.clip(1 - np.abs(V[:, 1] - 0.4) / 1.3, 0, 1)
    col *= (0.5 + 0.55 * open_)[:, None] * (1 - 0.45 * tide)[:, None]
    rock = MB()
    rock.v = [tuple(round(float(q) * 64) / 64 for q in p) for p in V]; rock.n = [tuple(map(float, p)) for p in N]
    rock.c = [tuple(map(float, np.clip(p, 0, 1))) for p in col]
    rock.uv = rock.w = rock.g = [(0.0, 0.0)] * len(V); rock.fix = [True] * len(V)
    rock.f = [tuple(int(i) for i in f) for f in F]
    emit(name, 'rock-lime', 0, rock)

    # ---- green: crowns of trees on the heads, shrubs and hanging sprays on the ledges
    leaf, core, fr, bark = MB(), MB(), MB(), MB()
    area = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1) / 2
    mid, fnn = (V[F[:, 0]] + V[F[:, 1]] + V[F[:, 2]]) / 3, N[F[:, 0]]
    flat = area * np.clip(fnn[:, 1] - 0.35, 0, 1) * np.clip((mid[:, 1] - 6) / 6, 0, 1)
    wall = area * np.clip(0.55 - np.abs(fnn[:, 1] - 0.15), 0, 1) * np.clip((mid[:, 1] - 7) / 5, 0, 1)
    gen = np.random.default_rng(seed)
    done = []
    for k in gen.choice(len(F), size=trees * 6, p=flat / flat.sum()):
        p, r = mid[k], rng.uniform(1.7, 3.6) * (0.75 + 0.25 * min(1, mid[k][1] / 25))
        if len(done) >= trees or any(np.linalg.norm(p - q) < (r + s) * 0.62 for q, s in done):
            continue
        done.append((p, r))
        lift = r * rng.uniform(0.35, 0.8)
        squash = rng.uniform(0.6, 0.85)
        canopy(leaf, None, rng, tuple(p + UP * lift), (r, r * squash, r), r * 0.78, 38, LEAF_LO, LEAF_HI, [0, 0, 1, 2], 1, rng.random(), top_bias=0.5, lod=1)
        sphere(core, tuple(p + UP * lift), 1.0, shade(LEAF_LO, 0.42), 7, wind=(0.3, 0), squash=(r * 0.74, r * squash * 0.74, r * 0.74), col_top=shade(LEAF_LO, 0.62))
    for k in gen.choice(len(F), size=int(trees * 0.6), p=wall / wall.sum()):
        r = rng.uniform(0.9, 2.1)
        canopy(leaf, None, rng, tuple(mid[k] + fnn[k] * 0.1 - UP * r * 0.5), (r, r * 1.7, r), r * 0.88, 22, LEAF_LO, LEAF_HI, [0, 1, 2], 1, rng.random(), top_bias=0.5, lod=1)
    # palms lean out over the edges
    tops = sorted(done, key=lambda e: -e[0][1])
    for p, r in rng.sample(tops, min(palms, len(tops))):
        away = norm(v3(p[0] - np.mean([q[0] for q in pillars]), 0, p[2]))
        h = rng.uniform(6, 10)
        pts = [p + UP * (h * t - 0.6) + away * (h * 0.32 * t * t) for t in np.linspace(0, 1, 6)]
        tube(bark, pts, [0.3, 0.22, 0.19, 0.17, 0.16, 0.16], 5, [shade(hexc('#8d7458'), 0.8 + 0.06 * i) for i in range(6)], [(0.04 * i, 0) for i in range(6)])
        for i in range(12):
            t = i / 12
            palm_frond(fr, rng, pts[-1], i * 2.39996, math.radians(68 - 95 * t), 3.6, 7, math.radians(60 + 45 * t), 1.15, mix(hexc('#2a6327'), hexc('#47902f'), rng.random()), mix(hexc('#47902f'), hexc('#a5c552'), rng.random()), 0.34, rng.random(), rib_sides=3, rib_pts=4)
    for mb in (leaf, core, fr, bark):                          # seen from hundreds of metres: a centimetre and a half is fine enough, and packs small
        mb.v = [tuple(round(float(q) * 64) / 64 for q in p) for p in mb.v]
    emit(name, 'leaf', 0, leaf); emit(name, 'solid', 0, core); emit(name, 'frond', 0, fr); emit(name, 'bark', 0, bark)


def build_isles(emit):
    # the gate: a massif in the west, a ridge running east from it that the sea has broken through
    isle(emit, 'isleGate', 5, [(-6, 0, 16, 58, 0.9), (9, -4, 12, 43, 1.0), (-22, 4, 13, 41, 0.95), (-36, 0, 8, 25, 1.0), (22, 0, 9, 33, 0.9), (33, 1, 8, 31, 0.8), (44, 0, 8.5, 34, 0.9), (55, 3, 5, 15, 1.0)],
         holes=[((33.5, 2, 0), (7.5, 19, 40))], tris=20000, trees=130, palms=9)
    # three needles standing close together
    isle(emit, 'isleNeedles', 11, [(0, 0, 8.5, 47, 1.0), (13, 4, 6.5, 30, 1.0), (-11, 5, 5.5, 19, 1.0), (20, -5, 3.6, 10, 1.0)], voxel=0.7, tris=9000, trees=44, palms=3)
    # a boulder on a worn foot, twice the height of a boat's mast
    isle(emit, 'isleStump', 23, [(0, 0, 6.5, 13, 0.9), (6.5, 2, 4, 8, 1.0)], voxel=0.45, tris=4500, trees=16, palms=2)
