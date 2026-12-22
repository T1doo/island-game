"""The islands that stand in the sea off Crescent Bay: pieces of the same mountain that the sea has cut off, crags of tilted
beds with ledges and gullies, fallen blocks round the foot, a rock gate one can sail through, trees and palms on top.
The stone is painted by the game (part `rock-crag`, src/render/materials.ts), so it is the stone of the mountain.

Each is a distance function sampled on a grid and meshed by marching cubes (needs `pip install scikit-image
fast-simplification scipy` besides bpy). Metres, y = 0 is sea level, +z faces the open sea, -z the bay.
"""
import math
import random

import fast_simplification
import numpy as np
from forest_trees import BARK, BARK_DARK, clump, leafage
from kit import MB, UP, hexc, mix, norm, shade, tube, v3
from scenery_plants import palm_frond
from scipy.ndimage import map_coordinates
from skimage import measure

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


GREEN, LIGHT, SHADE = hexc('#aac898'), hexc('#dbe8be'), hexc('#6f8b66')


def small_tree(leaf, bark, rng, at, out, s):
    """A wind-bent tree, 5 to 9 m high, leaning away from the rock it stands on."""
    h, lean = 6.2 * s, v3(out[0], 0, out[2]) * 1.6 * s
    top = at + UP * h * 0.62 + lean
    trunk = [at - UP * 0.8, at + UP * h * 0.3 + lean * 0.3, top]
    tube(bark, trunk, [0.24 * s + 0.05, 0.17 * s + 0.04, 0.11 * s + 0.03], 5, [shade(BARK_DARK, 0.9), BARK, shade(BARK, 0.7)], [(0.0, 0), (0.05, 0), (0.15, 0)])
    tint, phase, sprays = rng.uniform(-1, 1), rng.random(), []
    for k in range(5):
        a, r = k * 2.39996 + rng.uniform(-0.3, 0.3), (0.0 if k == 0 else 1.9 * s)
        c = top + v3(math.cos(a) * r, (1.5 if k == 0 else rng.uniform(0.1, 0.9)) * s, math.sin(a) * r)
        tube(bark, [top - UP * 0.3 * s, c], [0.09 * s, 0.04 * s], 3, [shade(BARK, 0.6)] * 2, [(0.15, 0), (0.3, 0)])
        for j in range(3):
            b = a + (j - 1) * 1.7
            d = norm(v3(math.cos(b), 0.55 + 0.4 * (j == 1), math.sin(b)))
            sprays += clump(rng, c + d * 0.55 * s, d, 1.75 * s, 7, [0, 0, 1, 2], phase + 0.1 * k, 0.4)
    warm, cool = mix(GREEN, hexc('#c9d286'), max(0, tint) * 0.8), mix(LIGHT, hexc('#bcd8b4'), max(0, -tint))
    leafage(leaf, sprays, warm, cool, SHADE, 2, top + UP * 0.3 * s, np.array([3.4, 2.6, 3.4]) * s)


def small_bush(leaf, rng, at, out, s):
    sprays, phase = [], rng.random()
    for k in range(4):
        a = k * 2.39996 + rng.uniform(-0.4, 0.4)
        d = norm(v3(math.cos(a), 0.7, math.sin(a)) + out * 0.5)
        sprays += clump(rng, at + d * v3(0.6, 0.15, 0.6) * s - UP * 0.1, d, 1.15 * s, 6, [0, 2, 1] if rng.random() < 0.9 else [3], phase, 0.2)
    leafage(leaf, sprays, GREEN, LIGHT, SHADE, 2, at, np.array([1.4, 1.3, 1.4]) * s, wind=0.3)


def isle(emit, name, seed, pillars, holes=(), voxel=0.85, tris=15000, trees=30, bushes=110, palms=4, boulders=16):
    """pillars: (x, z, radius, height, squash along z), the crags that grow together into one; holes: ellipsoids (centre,
    half sizes) cut right through."""
    noise, rng = Noise(seed), random.Random(seed)
    # every crag is broken off along its own few planes: angle, how far out, how much it leans in
    planes = [[(k * math.tau / 7 + rng.uniform(-0.3, 0.3), rng.uniform(0.86, 1.06), rng.uniform(0.2, 0.62)) for k in range(7)] for _ in pillars]
    # and blocks have come down round its foot
    fallen = []
    while len(fallen) < boulders:
        cx, cz, r, h, sq = rng.choice(pillars)
        a, s = rng.uniform(0, math.tau), rng.choice((1.2, 1.7, 2.2, 3.1, 4.0)) * rng.uniform(0.8, 1.15) * min(1, r / 8)
        x, z = cx + math.cos(a) * (r * 1.05 + s * 0.55), cz + math.sin(a) * (r * 1.05 + s * 0.55) * sq
        if any(math.hypot(x - p[0], z - p[1]) < p[2] * 0.9 for p in pillars) or any(abs(x - c[0]) < half[0] + s + 1.5 for c, half in holes):
            continue                                              # (the passage stays clear for boats)
        fallen.append((x, rng.uniform(-0.3, 0.35) * s, z, s, [norm(v3(rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))) for _ in range(9)], [rng.uniform(0.7, 1.0) for _ in range(9)]))

    def sdf(x, y, z):
        wx = x + 2.4 * noise(x / 17, y / 21, z / 17) + 0.6 * noise(x / 5, y / 5, z / 5 + 9)
        wz = z + 2.4 * noise(x / 17 + 11, y / 21, z / 17) + 0.6 * noise(x / 5, y / 5 + 5, z / 5)
        # beds of stone, tilted: each ends in a ledge, the next stands back from it
        bed = y + 0.17 * x - 0.11 * z + 1.6 * noise(x / 23, 0 * y + 3.3, z / 23)
        stair = 0.0
        for size, amount in ((9.5, 1.5), (4.1, 0.55)):
            f = bed / size - np.floor(bed / size)
            stair = stair + amount * (np.clip((f - 0.12) / 0.5, 0, 1) - np.clip((f - 0.86) / 0.14, 0, 1) * 1.0)
        d = None
        for (cx, cz, r, h, sq), cut in zip(pillars, planes):
            qx, qz = wx - cx, (wz - cz) / sq
            t = np.clip(y / h, -0.2, 1.3)
            side = None
            for a, off, lean in cut:
                e = qx * math.cos(a) + qz * math.sin(a) - r * off * (1.1 - lean * np.clip(t, 0, 2) ** 1.35)
                side = e if side is None else np.maximum(side, e)
            # the head is a slanting, broken shoulder, not a dome
            top = (y - h + 0.42 * (qx * math.cos(cut[0][0]) + qz * math.sin(cut[0][0])) + 0.25 * np.sqrt(qx * qx + qz * qz) - 0.2 * r) * 0.8
            e = np.maximum(side * 0.93, top)
            d = e if d is None else smin(d, e, 1.6)
        # gullies where water runs, deep clefts between the blocks
        gully = 1 - np.abs(noise(x / 9.5 + 2, y / 34, z / 9.5))
        cleft = 1 - np.abs(noise(x / 5.2, y / 6.5 + 4, z / 5.2 + 7))
        d = d + stair - 0.7 + 1.9 * np.clip((gully - 0.8) / 0.2, 0, 1) + 1.0 * np.clip((cleft - 0.86) / 0.14, 0, 1) + 0.55 * noise.fbm(x / 4.5, y / 4.5, z / 4.5)
        d = d + 0.8 * np.exp(-((y - 0.6) / 1.1) ** 2)                      # the tide has eaten into the foot
        for (c, half) in holes:
            q = np.sqrt(((x - c[0] + 1.4 * noise(y / 6, z / 6, x / 9)) / half[0]) ** 2 + ((y - c[1]) / half[1]) ** 2 + ((z - c[2]) / half[2]) ** 2)
            d = np.maximum(d, -(q - 1) * min(half[0], half[1]) * 0.9)
        for (bx, by, bz, s, dirs, offs) in fallen:
            e = None
            for q, o in zip(dirs, offs):
                f = (x - bx) * q[0] + (y - by) * q[1] + (z - bz) * q[2] - s * o
                e = f if e is None else np.maximum(e, f)
            e = np.maximum(e, np.sqrt((x - bx) ** 2 + (y - by) ** 2 + (z - bz) ** 2) - s * 1.15)
            d = np.minimum(d, e + 0.18 * noise(x / 1.7, y / 1.7, z / 1.7))
        return d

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

    # ---- colour: only how much sky a spot sees; the stone itself is painted by the game, as on the mountain
    S = lambda d: sdf(V[:, 0] + N[:, 0] * d, V[:, 1] + N[:, 1] * d, V[:, 2] + N[:, 2] * d)
    open_ = np.clip(0.3 * S(1.2) / 1.2 + 0.4 * S(3.0) / 3.0 + 0.3 * S(6.5) / 6.5, 0, 1)
    col = np.repeat((0.42 + 0.6 * open_)[:, None], 3, axis=1)
    rock = MB()
    rock.v = [tuple(round(float(q) * 64) / 64 for q in p) for p in V]; rock.n = [tuple(map(float, p)) for p in N]
    rock.c = [tuple(map(float, np.clip(p, 0, 1))) for p in col]
    rock.uv = rock.w = rock.g = [(0.0, 0.0)] * len(V); rock.fix = [True] * len(V)
    rock.f = [tuple(int(i) for i in f) for f in F]
    emit(name, 'rock-crag', 0, rock)

    # ---- green: the trees and bushes of the island (forest_trees.py), wherever soil can lie
    leaf, fr, bark = MB(), MB(), MB()
    area = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1) / 2
    mid, fnn = (V[F[:, 0]] + V[F[:, 1]] + V[F[:, 2]]) / 3, N[F[:, 0]]
    gen = np.random.default_rng(seed)
    flat = area * np.clip((fnn[:, 1] - 0.5) * 3, 0, 1) * np.clip((mid[:, 1] - 5) / 5, 0, 1)
    done = []
    for k in gen.choice(len(F), size=trees * 12, p=flat / flat.sum()):
        s = rng.uniform(0.6, 1.0)
        if len(done) >= trees or any(np.linalg.norm(mid[k] - q) < 3.4 * (s + r) * 0.62 for q, r in done):
            continue
        done.append((mid[k], s))
        small_tree(leaf, bark, rng, mid[k], fnn[k], s)
    grove = np.clip(noise(mid[:, 0] / 8, mid[:, 1] / 8, mid[:, 2] / 8 + 3) * 3.2 + 0.1, 0.012, 1)          # thickets here, bare rock there
    ledge = area * np.clip((fnn[:, 1] - 0.34) * 2.4, 0, 1) * np.clip((mid[:, 1] - 3) / 4, 0, 1) * grove
    low = []
    for k in gen.choice(len(F), size=bushes * 9, p=ledge / ledge.sum()):
        s = rng.choice((0.6, 0.8, 1.1, 1.6)) * rng.uniform(0.85, 1.15)
        if len(low) >= bushes or any(np.linalg.norm(mid[k] - q) < 0.6 * (s + r) for q, r in low):
            continue
        low.append((mid[k], s))
        small_bush(leaf, rng, mid[k], fnn[k], s)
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
    for mb in (leaf, fr, bark):                          # seen from hundreds of metres: a centimetre and a half is fine enough, and packs small
        mb.v = [tuple(round(float(q) * 64) / 64 for q in p) for p in mb.v]
    emit(name, 'leaf', 0, leaf); emit(name, 'frond', 0, fr); emit(name, 'bark', 0, bark)


def build_isles(emit):
    # the gate: a massif in the west, a ridge running east from it that the sea has broken through
    isle(emit, 'isleGate', 5, [(-6, 0, 16, 58, 0.9), (9, -4, 12, 43, 1.0), (-22, 4, 13, 41, 0.95), (-36, 0, 8, 25, 1.0), (22, 0, 9, 33, 0.9), (33, 1, 8, 31, 0.8), (44, 0, 8.5, 34, 0.9), (55, 3, 5, 15, 1.0)],
         holes=[((33.5, 2, 0), (7.5, 19, 40))], tris=20000, trees=46, bushes=210, palms=5, boulders=26)
    # three needles standing close together
    isle(emit, 'isleNeedles', 11, [(0, 0, 8.5, 47, 1.0), (13, 4, 6.5, 30, 1.0), (-11, 5, 5.5, 19, 1.0), (20, -5, 3.6, 10, 1.0)], voxel=0.7, tris=9000, trees=16, bushes=80, palms=3, boulders=14)
    # a boulder on a worn foot, twice the height of a boat's mast
    isle(emit, 'isleStump', 23, [(0, 0, 6.5, 13, 0.9), (6.5, 2, 4, 8, 1.0)], voxel=0.45, tris=4500, trees=5, bushes=34, palms=2, boulders=9)
