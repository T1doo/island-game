"""Animals folded out of bath towels, left on the beds of the hotel each morning (src/game/play/Towels.ts): python tools/villa/build_kit.py --own towel
Life size, standing on the blanket at y = 0, looking towards +z. They are made the way it is done in hotels: rolled from both
sides, bent, tucked; so every roll shows the edge of the cloth and, at its end, the spiral."""
import math

import bmesh
from mathutils import Vector, noise

from kit import item

TAU = math.tau
# placed by the game, not by a building's list of furniture
LOOSE = ['towel_swan', 'towel_elephant', 'towel_crab', 'towel_monkey', 'towel_shades']


def smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def curve(pts, n):
    """Catmull-Rom through [(x, y, z, r), ...], n steps: points and radii."""
    q = [pts[0]] + list(pts) + [pts[-1]]
    out = []
    for i in range(n + 1):
        u = i / n * (len(pts) - 1)
        j = min(int(u), len(pts) - 2)
        t = u - j
        a, b, c, d = q[j:j + 4]
        out.append(tuple(0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t ** 3) for m in range(4)))
    return out


def weave(f, d=2.6):
    """Texture coordinates from the side the face looks to, finer than on furniture: towels are looked at from near by."""
    n = f.normal
    a = max(range(3), key=lambda q: abs(n[q]))
    u, v = ((1, 2), (0, 2), (0, 1))[a]
    return [(q.vert.co[u] * d / 0.7, q.vert.co[v] * d / 0.7) for q in f.loops]


def put(k, bm, mat):
    bm.normal_update()
    k.emit(bm, mat, uvs=weave)


def roll(k, mat, pts, n=40, seg=30, seam=0.0, edge=0.004, twist=0.0, flat=1.0, ends=('spiral', 'spiral'), seed=0, crease=0.05, up=(0, 1, 0)):
    """A roll of cloth along [(x, y, z, r), ...]. `seam`: the angle at which its free edge lies, a step of `edge`; `twist`: turns of it
    on the way; `flat`: height against width; `ends`: 'spiral' shows the winding, 'tip' closes it to a point, None leaves it open."""
    n, seg = round(n * 0.78), round(seg * 0.8)
    P = curve(pts, n)
    bm = bmesh.new()
    rings, frames = [], []
    prev = None
    for i, p in enumerate(P):
        c = Vector(p[:3])
        d = (Vector(P[min(i + 1, n)][:3]) - Vector(P[max(i - 1, 0)][:3])).normalized()
        if prev is None:
            u = Vector(up)
            a = u - d * u.dot(d)
            if a.length < 0.1:
                a = Vector((0, 0, 1)) - d * d.z
        else:
            a = prev - d * prev.dot(d)
        a.normalize()
        prev = a
        b = d.cross(a)
        frames.append((c, d, a, b, p[3]))
        ring = []
        for j in range(seg):
            w = 0.0 if j == 0 else 0.985 if j == seg - 1 else (j - 0.5) / (seg - 1.5)
            th = w * TAU + seam + twist * TAU * i / n
            step = edge * (1.0 - 1.9 * w - 0.35 * math.exp(-w * 14))
            nse = noise.noise(Vector((math.cos(th) * 1.7 + seed * 3.1, math.sin(th) * 1.7, i / n * 6 + seed)))
            fold = noise.noise(Vector((math.cos(th) * 0.8, math.sin(th) * 0.8 + seed, i / n * 17)))
            r = max(0.0006, p[3] + step * min(1, p[3] / 0.02) + p[3] * crease * (nse + 0.6 * fold))
            ring.append(bm.verts.new(c + a * math.cos(th) * r * flat + b * math.sin(th) * r))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(seg):
            j2 = (j + 1) % seg
            bm.faces.new((r0[j], r0[j2], r1[j2], r1[j]))
    for ring, f, way, how in ((rings[0], frames[0], -1, ends[0]), (rings[-1], frames[-1], 1, ends[1])):
        c, d, a, b, r = f
        if how == 'tip':
            t = bm.verts.new(c + d * way * r * 0.7)
            for j in range(seg):
                bm.faces.new((ring[j], ring[(j + 1) % seg], t))
        elif how == 'spiral':
            # the winding: a groove that runs inwards, pressed a little deeper towards the middle
            m, last = max(6, int(r / 0.0032)), ring
            wind = max(0.0085, r / 4.2)
            for q in range(1, m + 1):
                s = 1 - q / m
                if q == m:
                    t = bm.verts.new(c - d * way * 0.003)
                    for j in range(seg):
                        bm.faces.new((last[j], last[(j + 1) % seg], t))
                    break
                new = []
                for j in range(seg):
                    o = ring[j].co - c
                    o = o - d * o.dot(d)
                    th = 0.0 if j == 0 else 0.985 if j == seg - 1 else (j - 0.5) / (seg - 1.5)
                    g = (o.length * s / wind + th) % 1.0
                    deep = 0.0045 * (1 - min(1, 4.5 * min(g, 1 - g))) ** 1.5 + 0.0025 * (1 - s)
                    puff = 0.0035 * smooth(1.0, 0.86, s)
                    new.append(bm.verts.new(c + o * s + d * way * (puff - deep)))
                for j in range(seg):
                    j2 = (j + 1) % seg
                    bm.faces.new((last[j], last[j2], new[j2], new[j]))
                last = new
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    put(k, bm, mat)


def cloth(k, mat, at, nu=24, nv=14, thick=0.007, seed=0, rumple=0.002):
    """A folded piece of towel: `at(u, v)` (both 0..1) is its middle; it gets a thickness that rounds off at the rim."""
    g = [[Vector(at(i / nu, j / nv)) for j in range(nv + 1)] for i in range(nu + 1)]
    bm = bmesh.new()
    lay = []
    for s in (1, -1):
        L = []
        for i in range(nu + 1):
            row = []
            for j in range(nv + 1):
                du = g[min(i + 1, nu)][j] - g[max(i - 1, 0)][j]
                dv = g[i][min(j + 1, nv)] - g[i][max(j - 1, 0)]
                m = du.cross(dv)
                m = m.normalized() if m.length > 1e-12 else Vector((0, 1, 0))
                rim = min(i / nu, 1 - i / nu, j / nv, 1 - j / nv)
                h = thick / 2 * (0.15 + 0.85 * math.sqrt(smooth(0, 0.12, rim)))
                row.append(bm.verts.new(g[i][j] + m * (s * h + rumple * noise.noise(g[i][j] * 38 + Vector((seed, 0, 0))))))
            L.append(row)
        lay.append(L)
    for L, s in ((lay[0], 1), (lay[1], -1)):
        for i in range(nu):
            for j in range(nv):
                f = (L[i][j], L[i][j + 1], L[i + 1][j + 1], L[i + 1][j])
                try:
                    bm.faces.new(f if s > 0 else f[::-1])
                except ValueError:
                    pass
    A, B = lay
    rim = [(i, 0) for i in range(nu)] + [(nu, j) for j in range(nv)] + [(i, nv) for i in range(nu, 0, -1)] + [(0, j) for j in range(nv, 0, -1)]
    for (a, b) in zip(rim, rim[1:] + rim[:1]):
        bm.faces.new((A[a[0]][a[1]], A[b[0]][b[1]], B[b[0]][b[1]], B[a[0]][a[1]]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    put(k, bm, mat)


def lump(k, mat, x, y, z, rx, ry, rz, seed=0, folds=5, deep=0.05, tilt=0.0):
    """A bundle of cloth pulled tight over something round, with folds that run together behind."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=34, v_segments=20, radius=1.0)
    for v in bm.verts:
        p = Vector((v.co.x, v.co.y, v.co.z))              # (its poles lie along z: front and back)
        th = math.atan2(p.y, p.x)
        back = smooth(0.35, -0.9, p.z)
        s = 1 + deep * back * math.sin(th * folds + 2.5 * noise.noise(p * 1.3 + Vector((seed, 0, 0)))) + 0.035 * noise.noise(p * 2.4 + Vector((0, seed, 0)))
        c, q = math.cos(tilt), math.sin(tilt)
        a, b, d = p.x * s * rx, p.y * s * ry, p.z * s * rz
        v.co = Vector((x + a, y + b * c - d * q, z + b * q + d * c))
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    put(k, bm, mat)


def eye(k, x, y, z, r, yaw=0.0, pitch=0.0):
    """A button eye with a bright rim to it."""
    with k.push(x, y, z, yaw=yaw, pitch=pitch):
        k.ball(0, 0, 0, r, 'ceramic', seg=16, sz=0.55)
        k.ball(0, 0, r * 0.3, r * 0.62, 'black_metal', seg=14, sz=0.55)
        k.ball(-r * 0.2, r * 0.24, r * 0.6, r * 0.16, 'ceramic', seg=8)


@item('towel_swan')
def towel_swan(k):
    W = 'towel_white'
    for s in (-1, 1):
        # both halves of the towel rolled towards the middle: wide at the tail, thin where the neck bends up, a point for the beak
        roll(k, W, [(s * 0.075, 0.066, -0.150, 0.064), (s * 0.062, 0.062, -0.075, 0.060), (s * 0.042, 0.054, 0.010, 0.050), (s * 0.026, 0.050, 0.082, 0.036), (s * 0.018, 0.078, 0.130, 0.027), (s * 0.0155, 0.140, 0.138, 0.0225),
                    (s * 0.014, 0.205, 0.105, 0.020), (s * 0.013, 0.262, 0.070, 0.0185), (s * 0.0125, 0.305, 0.076, 0.0175), (s * 0.0115, 0.322, 0.112, 0.0165), (s * 0.007, 0.306, 0.146, 0.0105), (s * 0.002, 0.284, 0.170, 0.0035)],
             n=74, seg=30, seam=2.2 if s > 0 else -2.6, edge=0.0045, ends=('spiral', 'tip'), seed=3 + s, crease=0.045)
    # a hand towel in pleats, tucked in upright behind the neck: the raised wings
    for s in (-1, 1):
        def wing(u, v, s=s):
            a = math.radians(-12 + 104 * u)
            p = 7 * u * math.pi * 2
            L = (0.17 + 0.035 * math.sin(u * math.pi)) * v
            out = 0.03 + 0.055 * v + 0.0085 * math.sin(p) * (0.25 + 0.75 * v)
            return (s * out, 0.098 + math.sin(a) * L * 0.92, -0.01 - math.cos(a) * L * 0.95 + 0.004 * math.cos(p) * v)
        cloth(k, W, wing, nu=72, nv=8, thick=0.005, seed=s, rumple=0.0015)
    for s in (-1, 1):
        eye(k, s * 0.0245, 0.327, 0.122, 0.0058, yaw=s * 72)


@item('towel_elephant')
def towel_elephant(k):
    G = 'towel_grey'
    for s in (-1, 1):
        # the bath towel, rolled from both ends and folded over: two arches side by side, four legs
        roll(k, G, [(s * 0.054, 0.004, 0.066, 0.046), (s * 0.053, 0.055, 0.070, 0.045), (s * 0.050, 0.110, 0.052, 0.047), (s * 0.047, 0.136, -0.010, 0.050), (s * 0.050, 0.110, -0.080, 0.048), (s * 0.053, 0.055, -0.100, 0.045), (s * 0.054, 0.004, -0.098, 0.046)],
             n=60, seg=30, seam=0.6 * s + (0 if s > 0 else math.pi), edge=0.0045, seed=11 + s, crease=0.05, up=(1, 0, 0))
    # the hand towel: rolled to a point for the trunk, its corners left out for the ears
    for s in (-1, 1):
        roll(k, G, [(s * 0.030, 0.232, 0.045, 0.030), (s * 0.028, 0.226, 0.088, 0.036), (s * 0.021, 0.196, 0.128, 0.029), (s * 0.0165, 0.146, 0.152, 0.0215), (s * 0.0135, 0.100, 0.172, 0.0175), (s * 0.0118, 0.074, 0.207, 0.015), (s * 0.0105, 0.086, 0.244, 0.0132), (s * 0.0095, 0.121, 0.258, 0.0122)],
             n=64, seg=26, seam=1.4 if s > 0 else 1.74, edge=0.004, ends=('tip', 'spiral'), seed=21 + s, crease=0.04)

        def ear(u, v, s=s):
            # broad at the top, drawn to a corner below; it swings out and a little back, its rim curling forwards
            w = 0.150 * math.sin(math.pi * (0.10 + 0.80 * u)) ** 0.75 * (1 - 0.22 * u)
            x = 0.030 + w * v
            y = 0.268 - 0.150 * u + 0.030 * v * (1 - u) - 0.012 * v * v
            z = 0.062 - 0.062 * v + 0.050 * v ** 3 + 0.008 * math.sin(u * 9 + v * 3) * v
            return (s * x, y, z)
        cloth(k, G, ear, nu=24, nv=16, thick=0.0075, seed=s * 2, rumple=0.003)
    lump(k, G, 0, 0.226, 0.030, 0.058, 0.054, 0.056, seed=4, folds=7, deep=0.05)
    for s in (-1, 1):
        eye(k, s * 0.050, 0.236, 0.104, 0.0085, yaw=s * 42, pitch=-6)


@item('towel_crab')
def towel_crab(k):
    C = 'towel_red'
    # the back: a towel folded in layers and drawn round
    for q, (y, rx, rz, h) in enumerate(((0.026, 0.118, 0.082, 0.026), (0.048, 0.112, 0.078, 0.024), (0.068, 0.098, 0.070, 0.026))):
        lump(k, C, 0, y, -0.012 + 0.002 * q, rx, h, rz, seed=31 + q, folds=9, deep=0.03)
    for s in (-1, 1):
        # claws: the rolled ends brought round to the front and parted
        roll(k, C, [(s * 0.075, 0.034, -0.005, 0.030), (s * 0.135, 0.036, 0.020, 0.029), (s * 0.168, 0.036, 0.072, 0.027), (s * 0.148, 0.036, 0.122, 0.028), (s * 0.112, 0.036, 0.142, 0.026)], n=40, seg=28, seam=1.0, edge=0.0045, ends=(None, 'spiral'), seed=41 + s, crease=0.05)
        roll(k, C, [(s * 0.128, 0.044, 0.130, 0.020), (s * 0.096, 0.056, 0.160, 0.0195), (s * 0.062, 0.066, 0.172, 0.014), (s * 0.034, 0.066, 0.166, 0.005)], n=26, seg=22, seam=0.4, edge=0.0035, ends=('tip', 'tip'), seed=45 + s, crease=0.05)
        roll(k, C, [(s * 0.120, 0.026, 0.128, 0.019), (s * 0.088, 0.022, 0.142, 0.0165), (s * 0.060, 0.020, 0.140, 0.011), (s * 0.042, 0.020, 0.132, 0.004)], n=22, seg=22, seam=0.4, edge=0.0035, ends=('tip', 'tip'), seed=49 + s, crease=0.05)
        # three legs a side: face cloths rolled thin
        for q in range(3):
            z = -0.012 - 0.030 * q
            back = -0.012 - 0.026 * q
            roll(k, C, [(s * 0.085, 0.030, z, 0.014), (s * (0.140 - 0.006 * q), 0.052, z + back * 0.8, 0.0135), (s * (0.176 - 0.010 * q), 0.030, z + back * 1.6, 0.0105), (s * (0.192 - 0.013 * q), 0.007, z + back * 2.1, 0.006)], n=24, seg=18, seam=0.3 * q, edge=0.003, ends=(None, 'tip'), seed=55 + q, crease=0.05)
        # eyes on stalks
        roll(k, C, [(s * 0.030, 0.070, 0.044, 0.0095), (s * 0.034, 0.096, 0.052, 0.0085), (s * 0.036, 0.114, 0.056, 0.0085)], n=12, seg=16, edge=0.002, ends=(None, 'spiral'), seed=61 + s, crease=0.03)
        eye(k, s * 0.036, 0.124, 0.062, 0.0125, yaw=s * 8, pitch=-8)


@item('towel_monkey')
def towel_monkey(k):
    S, F = 'towel_sand', 'towel_white'
    # sitting: the towel rolled from both ends, legs stretched out and bent, the body its folded middle
    for s in (-1, 1):
        roll(k, S, [(s * 0.034, 0.155, -0.034, 0.034), (s * 0.038, 0.105, -0.044, 0.043), (s * 0.044, 0.050, -0.030, 0.045), (s * 0.066, 0.040, 0.030, 0.034), (s * 0.090, 0.058, 0.084, 0.029), (s * 0.094, 0.040, 0.128, 0.026), (s * 0.094, 0.026, 0.156, 0.025)], n=56, seg=28, seam=0.5 if s > 0 else 2.6, edge=0.0045, ends=('tip', 'spiral'), seed=71 + s, crease=0.05)
        lump(k, S, 0, 0.098, -0.026, 0.050, 0.070, 0.044, seed=8, folds=6, deep=0.03)            # (what is left of the towel, stuffed between: the belly)
    # long arms round the knees
        roll(k, S, [(s * 0.040, 0.168, -0.030, 0.021), (s * 0.084, 0.140, -0.010, 0.0215), (s * 0.106, 0.102, 0.036, 0.020), (s * 0.088, 0.088, 0.086, 0.0185), (s * 0.044, 0.080, 0.112, 0.0175), (s * 0.012, 0.076, 0.118, 0.016)], n=48, seg=24, seam=1.6, edge=0.004, ends=('tip', 'spiral'), seed=75 + s, crease=0.045)
        # ears: two little rolls, seen from the end
        with k.push(s * 0.072, 0.236, -0.018, yaw=s * 18):
            roll(k, S, [(0, 0, -0.011, 0.0245), (0, 0, 0.0, 0.0265), (0, 0, 0.011, 0.0245)], n=8, seg=26, edge=0.003, ends=('spiral', 'spiral'), seed=81 + s, crease=0.03)
    lump(k, S, 0, 0.236, -0.012, 0.066, 0.062, 0.058, seed=9, folds=9, deep=0.05)
    # the face: a white cloth, brow above, muzzle below with the mouth as the fold between two layers
    lump(k, F, 0, 0.250, 0.016, 0.050, 0.038, 0.040, seed=12, folds=6, deep=0.0)
    lump(k, F, 0, 0.222, 0.032, 0.043, 0.020, 0.040, seed=14, folds=6, deep=0.0, tilt=0.12)
    lump(k, F, 0, 0.206, 0.026, 0.039, 0.016, 0.038, seed=15, folds=6, deep=0.0, tilt=-0.14)
    for s in (-1, 1):
        eye(k, s * 0.0205, 0.256, 0.0535, 0.0085, yaw=s * 14, pitch=-4)
        k.ball(s * 0.006, 0.2315, 0.0705, 0.0019, 'black_metal', seg=8)
    # and a tail
    roll(k, S, [(0.0, 0.030, -0.070, 0.017), (0.030, 0.022, -0.118, 0.0155), (0.086, 0.020, -0.128, 0.014), (0.118, 0.020, -0.092, 0.013), (0.098, 0.020, -0.066, 0.012)], n=40, seg=20, seam=0.8, edge=0.0035, ends=(None, 'spiral'), seed=90, crease=0.045)


@item('towel_shades')
def towel_shades(k):
    """The player's sunglasses, folded open: 13 cm wide, the bridge at the origin, the arms running back."""
    B = 'black_metal'
    for s in (-1, 1):
        ring = [(s * 0.034 + 0.0265 * math.cos(a) * (1 + 0.10 * math.sin(a)), 0.021 * math.sin(a) * (1 + 0.05 * math.cos(2 * a)) - 0.004, -0.010 * abs(math.cos(a)) * (1 if math.cos(a) * s > 0 else 0)) for a in (i / 32 * TAU for i in range(33))]
        k.tube(ring, 0.0032, B, seg=10, cap=False)
        with k.push(s * 0.034, -0.004, -0.0025):
            k.ball(0, 0, 0, 0.0255, B, sy=0.80, sz=0.07, seg=24)
        k.tube([(s * 0.060, 0.006, -0.006), (s * 0.066, 0.007, -0.016), (s * 0.066, 0.007, -0.070), (s * 0.064, -0.006, -0.092)], 0.0026, B, seg=8)
    k.tube([(-0.009, 0.004, 0.0), (0, 0.007, 0.002), (0.009, 0.004, 0.0)], 0.0028, B, seg=8)
