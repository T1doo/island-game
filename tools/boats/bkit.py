"""Shapes for the ship, the dinghies and the jetty: chamfered boxes, swept mouldings, turned parts, lofted skins.

Everything is authored in game space: +Y up, +Z forward (the bow), +X to port. Unlike tools/blender/kit.py every vertex
gets a uv in metres (u along the grain), so photographed wood and cloth can be laid on it, and `bake` fills in two
numbers per vertex that stand in for lights the game does not have: how much sky it sees and how much lantern light.
"""
import math
import multiprocessing
import os
import random
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'blender'))
import bpy  # noqa: E402  isort: skip
from kit import MB, hexc, mix, norm, rot_axis, rot_x, rot_y, rot_z, shade, v3  # noqa: E402,F401
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

UP = v3(0, 1, 0)
RNG = random.Random(4)


class Pack:
    """Mesh builders by (asset, kind). `asset` is where new shapes go."""

    def __init__(self):
        self.parts = {}
        self.asset = ''
        self.blocks = []            # solid boxes of the ship: (x0, x1, y0, y1, z0, z1, camera?)

    def mb(self, kind):
        k = (self.asset, kind)
        if k not in self.parts:
            self.parts[k] = MB()
        return self.parts[k]

    def solid(self, x0, x1, y0, y1, z0, z1, cam=0):
        self.blocks.append((min(x0, x1), max(x0, x1), y0, y1, min(z0, z1), max(z0, z1), cam))


def face(m, ids):
    """Add a face wound so that it looks the way its normals point."""
    a, b, c = (np.array(m.v[i]) for i in ids[:3])
    n = np.cross(b - a, c - a)
    if len(ids) > 3 and np.linalg.norm(n) < 1e-10:
        n = np.cross(np.array(m.v[ids[2]]) - a, np.array(m.v[ids[3]]) - a)
    s = sum((np.array(m.n[i]) for i in ids), np.zeros(3))
    m.f.append(tuple(ids) if float(np.dot(n, s)) >= 0 else tuple(reversed(ids)))


def box(P, kind, c, half, col, R=None, ch=0.012, vary=0.05, grain=None, top=None):
    """A box with softened edges, so they catch the light. The grain (u) runs along its longest side."""
    m = P.mb(kind)
    h = np.array(half, dtype=float)
    ch = min(ch, *(h * 0.45))
    c = np.array(c, dtype=float)
    f = 1 - vary / 2 + vary * RNG.random()
    col = shade(col, f)
    ou, ov = RNG.random() * 3, RNG.random() * 3
    if grain is None:
        grain = int(np.argmax(h))
    idx = {}
    for a in range(3):
        b, d = [i for i in range(3) if i != a]
        ua, va = (b, d) if (b == grain or (d != grain and h[b] >= h[d])) else (d, b)
        for sa in (-1, 1):
            n = np.zeros(3); n[a] = sa
            nn = R @ n if R is not None else n
            for sb in (-1, 1):
                for sd in (-1, 1):
                    p = np.zeros(3)
                    p[a] = sa * h[a]; p[b] = sb * (h[b] - ch); p[d] = sd * (h[d] - ch)
                    q = R @ p if R is not None else p
                    cc = top if (top is not None and a == 1 and sa > 0) else col
                    key = [0, 0, 0]; key[a] = sa; key[b] = sb; key[d] = sd
                    idx[(a, *key)] = m.add(c + q, nn, cc, (p[ua] + ou, p[va] + ov))
    for a in range(3):
        b, d = [i for i in range(3) if i != a]
        for sa in (-1, 1):
            def k(sb, sd):
                key = [0, 0, 0]; key[a] = sa; key[b] = sb; key[d] = sd
                return idx[(a, *key)]
            face(m, [k(-1, -1), k(1, -1), k(1, 1), k(-1, 1)])
    for a in range(3):                      # the chamfers along axis a
        b, d = [i for i in range(3) if i != a]
        for sb in (-1, 1):
            for sd in (-1, 1):
                def k(face_axis, sa):
                    key = [0, 0, 0]; key[a] = sa; key[b] = sb; key[d] = sd
                    return idx[(face_axis, *key)]
                face(m, [k(b, -1), k(b, 1), k(d, 1), k(d, -1)])
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                face(m, [idx[(a, sx, sy, sz)] for a in range(3)])


def beam(P, kind, a, b, w, h, col, up=UP, ch=0.01, vary=0.05):
    """A box from a to b, `w` wide and `h` high (half sizes)."""
    a, b = np.array(a, float), np.array(b, float)
    z = norm(b - a)
    x = norm(np.cross(up, z)) if abs(float(np.dot(z, up))) < 0.99 else v3(1, 0, 0)
    y = np.cross(z, x)
    R = np.stack([x, y, z], axis=1)
    box(P, kind, (a + b) / 2, (w, h, float(np.linalg.norm(b - a)) / 2), col, R=R, ch=ch, vary=vary, grain=2)


def frames(pts, up=None):
    n = len(pts)
    T = [norm(pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]) for i in range(n)]
    out = []
    if up is not None:
        for t in T:
            x = norm(np.cross(up, t)); out.append((x, np.cross(t, x), t))
        return out
    ref = v3(1, 0, 0) if abs(T[0][0]) < 0.9 else v3(0, 0, 1)
    x = norm(np.cross(np.cross(T[0], ref), T[0]))
    for t in T:
        x = norm(x - t * float(np.dot(x, t)))
        out.append((x, np.cross(t, x), t))
    return out


def tube(P, kind, pts, r, sides, col, cap=True, closed=False):
    """A round bar along points; r is one radius or one per point."""
    m = P.mb(kind)
    pts = [np.array(p, float) for p in pts]
    n = len(pts)
    rr = list(r) if hasattr(r, '__len__') else [r] * n
    fr = frames(pts)
    s, rings = 0.0, []
    for i in range(n):
        if i:
            s += float(np.linalg.norm(pts[i] - pts[i - 1]))
        x, y, _ = fr[i]
        cc = col[i] if isinstance(col, list) else col
        ring = []
        for j in range(sides + 1):
            a = math.tau * j / sides
            d = math.cos(a) * x + math.sin(a) * y
            ring.append(m.add(pts[i] + d * rr[i], d, cc, (s, rr[i] * a)))
        rings.append(ring)
    for i in range(n - 1):
        for j in range(sides):
            face(m, [rings[i][j], rings[i][j + 1], rings[i + 1][j + 1], rings[i + 1][j]])
    if cap and not closed:
        for i, sg in ((0, -1), (n - 1, 1)):
            t = fr[i][2] * sg
            cc = col[i] if isinstance(col, list) else col
            c = m.add(pts[i] + t * rr[i] * 0.35, t, cc, (s, 0))
            for j in range(sides):
                face(m, [rings[i][j], rings[i][j + 1], c])


def line(P, a, b, r=0.014, col=hexc('#5b4a35'), sag=0.0, segs=1, sides=3, kind='rope'):
    a, b = np.array(a, float), np.array(b, float)
    pts = [a + (b - a) * (i / segs) - UP * sag * 4 * (i / segs) * (1 - i / segs) for i in range(segs + 1)]
    tube(P, kind, pts, r, sides, col, cap=False)


def lathe(P, kind, prof, sides, col, at=(0, 0, 0), R=None, cols=None, crease=38):
    """Turned part: profile of (radius, y) from bottom to top. Corners sharper than `crease` degrees stay sharp."""
    m = P.mb(kind)
    at = np.array(at, float)
    seg = []
    for (r0, y0), (r1, y1) in zip(prof, prof[1:]):
        l = math.hypot(r1 - r0, y1 - y0) or 1e-9
        seg.append(((y1 - y0) / l, (r0 - r1) / l))

    def ring(r, y, nr, ny, cc, vv):
        ids = []
        for j in range(sides + 1):
            a = math.tau * j / sides
            p, n = v3(r * math.cos(a), y, r * math.sin(a)), norm(v3(nr * math.cos(a), ny, nr * math.sin(a)))
            if R is not None:
                p, n = R @ p, R @ n
            ids.append(m.add(at + p, n, cc, (vv, a * max(r, 0.02))))
        return ids
    lim = math.cos(math.radians(crease))
    vv = 0.0
    for i, ((r0, y0), (r1, y1)) in enumerate(zip(prof, prof[1:])):
        na = nb = seg[i]
        if i and seg[i - 1][0] * seg[i][0] + seg[i - 1][1] * seg[i][1] > lim:
            na = (seg[i][0] + seg[i - 1][0], seg[i][1] + seg[i - 1][1])
        if i + 1 < len(seg) and seg[i + 1][0] * seg[i][0] + seg[i + 1][1] * seg[i][1] > lim:
            nb = (seg[i][0] + seg[i + 1][0], seg[i][1] + seg[i + 1][1])
        l = math.hypot(r1 - r0, y1 - y0)
        c0, c1 = (cols[i], cols[i + 1]) if cols else (col, col)
        A, B = ring(r0, y0, *na, c0, vv), ring(r1, y1, *nb, c1, vv + l)
        vv += l
        for j in range(sides):
            if r0 < 1e-5:
                face(m, [A[j], B[j], B[j + 1]])
            elif r1 < 1e-5:
                face(m, [A[j], A[j + 1], B[j]])
            else:
                face(m, [A[j], A[j + 1], B[j + 1], B[j]])


def ring(P, kind, c, R0, r, col, seg=18, sides=6, M=None):
    m = P.mb(kind)
    c = np.array(c, float)
    ids = []
    for i in range(seg + 1):
        a = math.tau * i / seg
        d = v3(math.cos(a), 0, math.sin(a))
        row = []
        for j in range(sides + 1):
            b = math.tau * j / sides
            n = d * math.cos(b) + UP * math.sin(b)
            p = d * R0 + n * r
            if M is not None:
                p, n = M @ p, M @ n
            row.append(m.add(c + p, n, col, (a * R0, b * r)))
        ids.append(row)
    for i in range(seg):
        for j in range(sides):
            face(m, [ids[i][j], ids[i + 1][j], ids[i + 1][j + 1], ids[i][j + 1]])


def sweep(P, kind, pts, prof, col, up=UP, caps=True, mirror=False):
    """A moulding: profile points (side, up) carried along pts. Flat across the profile, smooth along the path."""
    m = P.mb(kind)
    pts = [np.array(p, float) for p in pts]
    fr = frames(pts, up)
    if mirror:
        prof = [(-a, b) for a, b in prof]
    k = len(prof)
    L = [0.0]
    for i in range(1, len(pts)):
        L.append(L[-1] + float(np.linalg.norm(pts[i] - pts[i - 1])))
    cx, cy = sum(a for a, _ in prof) / k, sum(b for _, b in prof) / k
    vv = 0.0
    for e in range(k):
        (a0, b0), (a1, b1) = prof[e], prof[(e + 1) % k]
        l = math.hypot(a1 - a0, b1 - b0)
        nx, ny = (b1 - b0) / (l or 1), -(a1 - a0) / (l or 1)
        if nx * ((a0 + a1) / 2 - cx) + ny * ((b0 + b1) / 2 - cy) < 0:
            nx, ny = -nx, -ny
        rows = []
        for i, p in enumerate(pts):
            x, y, _ = fr[i]
            n = x * nx + y * ny
            rows.append((m.add(p + x * a0 + y * b0, n, col, (L[i], vv)), m.add(p + x * a1 + y * b1, n, col, (L[i], vv + l))))
        vv += l
        for r0, r1 in zip(rows, rows[1:]):
            face(m, [r0[0], r0[1], r1[1], r1[0]])
    if caps:
        for i, sg in ((0, -1), (len(pts) - 1, 1)):
            x, y, t = fr[i]
            face(m, [m.add(pts[i] + x * a + y * b, t * sg, col, (a, b)) for a, b in prof])


def grid(P, kind, pts, col, nrm=None, uv=None, skip=None, flip=False):
    """A skin over a table of points pts[i][j]. col, uv: callables of (i, j); skip(i, j) leaves a cell open."""
    m = P.mb(kind)
    A = np.array(pts, float)
    ni, nj = A.shape[:2]
    if nrm is None:
        di = np.gradient(A, axis=0)
        dj = np.gradient(A, axis=1)
        N = np.cross(di, dj)
        ln = np.linalg.norm(N, axis=2, keepdims=True)
        N = N / np.maximum(ln, 1e-9)
        if flip:
            N = -N
    else:
        N = np.array([[nrm(i, j) for j in range(nj)] for i in range(ni)])
    su = np.concatenate([np.zeros((1, nj)), np.cumsum(np.linalg.norm(np.diff(A, axis=0), axis=2), axis=0)])
    sv = np.concatenate([np.zeros((ni, 1)), np.cumsum(np.linalg.norm(np.diff(A, axis=1), axis=2), axis=1)], axis=1)
    ids = [[m.add(A[i, j], N[i, j], col(i, j) if callable(col) else col, uv(i, j) if uv else (su[i, j], sv[i, j])) for j in range(nj)] for i in range(ni)]
    for i in range(ni - 1):
        for j in range(nj - 1):
            if skip and skip(i, j):
                continue
            q = [ids[i][j], ids[i + 1][j], ids[i + 1][j + 1], ids[i][j + 1]]
            u = []
            for k in q:                    # a skin that closes to a point: drop doubled corners
                if not any(np.linalg.norm(np.array(m.v[k]) - np.array(m.v[o])) < 1e-6 for o in u):
                    u.append(k)
            if len(u) >= 3:
                face(m, u)
    return A


def quadpanel(P, kind, a, b, c, d, col, nu=1, nv=1):
    """A flat (or gently bent) four-cornered panel, divided so that baked shade has somewhere to live."""
    a, b, c, d = (np.array(p, float) for p in (a, b, c, d))
    n = norm(np.cross(b - a, d - a))
    grid(P, kind, [[(a * (1 - i / nu) + b * i / nu) * (1 - j / nv) + (d * (1 - i / nu) + c * i / nu) * j / nv for j in range(nv + 1)] for i in range(nu + 1)], col, nrm=lambda i, j: n)


def ball(P, kind, c, r, col, seg=12, rings=8, squash=(1, 1, 1)):
    s = np.array(squash, float)
    lathe_pts = [[np.array(c, float) + s * r * v3(math.sin(math.pi * i / rings) * math.cos(math.tau * j / seg), math.cos(math.pi * i / rings), math.sin(math.pi * i / rings) * math.sin(math.tau * j / seg))
                  for j in range(seg + 1)] for i in range(rings + 1)]
    grid(P, kind, lathe_pts, col, nrm=lambda i, j: norm(v3(math.sin(math.pi * i / rings) * math.cos(math.tau * j / seg), math.cos(math.pi * i / rings), math.sin(math.pi * i / rings) * math.sin(math.tau * j / seg)) / s))


# ------------------------------------------------------------------ light that is baked into the vertices
def sphere_dirs(n):
    out = []
    for i in range(n):
        y = 1 - 2 * (i + 0.5) / n
        r = math.sqrt(1 - y * y)
        a = i * 2.399963
        out.append((r * math.cos(a), y, r * math.sin(a)))
    return np.array(out)


_JOB = {}


def _light(key_pn):
    """Crevice darkness, share of the sky and lantern light at one point."""
    p, n = key_pn
    tree, D, lamps, near, sky_far = (_JOB[k] for k in ('tree', 'D', 'lamps', 'near', 'sky_far'))
    nn = Vector(n)
    o = Vector(p) + nn * 0.02
    occ = sky = wo = ws = close = 0.0
    for d, c in zip(D, D @ np.array(n)):
        if c <= 0.08:
            continue
        hit = tree.ray_cast(o, Vector(d), sky_far)[3]
        wo += c
        close += c if hit is not None and hit < 0.08 else 0.0
        occ += c * (0.0 if hit is None or hit > near else (1 - hit / near))
        up = c * (0.35 + 0.65 * max(0.0, d[1])) if d[1] > -0.25 else 0.0
        ws += up
        sky += up if hit is None else 0.0
    lamp = 0.0
    for lx, ly, lz, power in lamps:
        L = Vector((lx, ly, lz)) - o
        dist = L.length
        if dist > 9:
            continue
        ld = L / max(dist, 1e-4)
        c = nn.dot(ld)
        if c <= -0.2:
            continue
        if tree.ray_cast(o, ld, max(0.0, dist - 0.24))[3] is not None:
            lamp += power * 0.05 / (1 + dist)
            continue
        lamp += power * max(0.12, c) / (0.55 + dist * dist * 0.42)
    return 1 - occ / max(wo, 1e-6), sky / ws if ws > 1e-6 else 0.5, min(2.0, lamp), close > 0.55 * wo


def tessellate(P, assets, step=1.0, kinds=None):
    """Cut long quads across, so that baked light has somewhere to change along a beam or a mast."""
    for (a, k), m in P.parts.items():
        if a not in assets or (kinds and k not in kinds):
            continue
        out = []
        for f in m.f:
            if len(f) != 4:
                out.append(f)
                continue
            v = [np.array(m.v[i]) for i in f]
            e = [float(np.linalg.norm(v[(i + 1) % 4] - v[i])) for i in range(4)]
            long = 0 if max(e[0], e[2]) >= max(e[1], e[3]) else 1
            n = int(math.ceil(max(e[long], e[long + 2]) / step - 0.2))
            if n < 2:
                out.append(f)
                continue
            q = [f[(i + long) % 4] for i in range(4)]          # q0-q1 and q3-q2 are the long edges
            rows = []
            for j in range(n + 1):
                t = j / n
                pair = []
                for x, y in ((q[0], q[1]), (q[3], q[2])):
                    if j in (0, n):
                        pair.append(x if j == 0 else y)
                        continue
                    lerp = lambda s: tuple(np.array(s[x]) * (1 - t) + np.array(s[y]) * t)
                    pair.append(m.add(lerp(m.v), lerp(m.n), lerp(m.c), lerp(m.uv), lerp(m.w)))
                rows.append(pair)
            out += [(r[0], s[0], s[1], r[1]) for r, s in zip(rows, rows[1:])]
        m.f = out


def bake(P, assets, lamps=(), blockers=None, rays=40, near=1.4, skip=('glow', 'glass'), sky_far=40.0):
    """Fill the second uv set of the given assets: x = lantern light, y = share of the sky seen; crevices darken the colour."""
    V, F = [], []
    for (a, k), m in P.parts.items():
        if a not in (blockers or assets) or k in skip:
            continue
        b = len(V)
        V += [Vector(p) for p in m.v]
        F += [tuple(b + i for i in f) for f in m.f]
    _JOB.update(tree=BVHTree.FromPolygons(V, F, all_triangles=False, epsilon=0.0), D=sphere_dirs(rays * 2), lamps=lamps, near=near, sky_far=sky_far)

    def key(m, i):
        p, n = m.v[i], m.n[i]
        return (round(p[0], 2), round(p[1], 2), round(p[2], 2), round(n[0], 1), round(n[1], 1), round(n[2], 1))
    points = {}
    for (a, k), m in P.parts.items():
        if a in assets and k not in skip:
            for i in range(len(m.v)):
                points.setdefault(key(m, i), (tuple(m.v[i]), tuple(m.n[i])))
    todo = list(points.values())
    if len(todo) > 4000:
        with multiprocessing.get_context('fork').Pool(min(4, os.cpu_count() or 1)) as pool:
            lit = pool.map(_light, todo, chunksize=500)
    else:
        lit = [_light(t) for t in todo]
    memo = dict(zip(points, lit))
    for (a, k), m in P.parts.items():
        if a not in assets:
            continue
        if k in skip:
            m.w = [(0.0, 1.0)] * len(m.v)
            continue
        # a point buried in another part (a beam's end in the planking, a plank's edge under a moulding) is never seen
        # itself: it takes the light of its neighbours instead of drawing a black smear towards them
        keys = [key(m, i) for i in range(len(m.v))]
        val = {q: memo[q][:3] for q in keys if not memo[q][3]}
        for _ in range(4):
            near_by = {}
            for f in m.f:
                known = [val[keys[i]] for i in f if keys[i] in val]
                if known:
                    for i in f:
                        if keys[i] not in val:
                            near_by.setdefault(keys[i], []).extend(known)
            if not near_by:
                break
            for q, vs in near_by.items():
                val[q] = tuple(sum(x) / len(vs) for x in zip(*vs))
        for i, q in enumerate(keys):
            ao, sky, lamp = val.get(q) or memo[q][:3]
            g = 0.42 + 0.58 * ao ** 0.9
            m.c[i] = tuple(x * g for x in m.c[i])
            m.w[i] = (lamp, sky)
    print('baked', assets, len(memo), 'points')


def write(P, path, assets=None):
    objs = []
    for (a, k), m in P.parts.items():
        if not m.f or (assets and a not in assets):
            continue
        o = m.to_object(f'{a}__{k}__lod0')
        objs.append(o)
    from kit import export_glb
    export_glb(path, objs)
    tris = {}
    for (a, k), m in P.parts.items():
        tris.setdefault(a, [0, 0]); tris[a][0] += m.tris(); tris[a][1] += len(m.v)
    for a, (t, v) in tris.items():
        print(f'  {a}: {t} tris, {v} verts')
    print(path, os.path.getsize(path) // 1024, 'KB')
