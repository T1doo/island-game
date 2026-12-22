"""What the player's dog and cat wear: mini jetpacks for flying, collars, the cat's swim ring; and the pirate's eye patch.

Laid on the real bodies of the animals. First unpack those:  node tools/fauna/skins.mjs
PALS_BODY=1 with `look` shows the animal inside its gear.
Each piece has its origin at the joint it moves with (chest: jetpack, neck: collar), in the animal's axes: +X left, +Y up, +Z ahead.
"""
import json
import os

from lib import *
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import mats as M

HERE = os.path.dirname(os.path.abspath(__file__))
SHOW = bool(os.environ.get('PALS_BODY'))


class Body:
    def __init__(self, name):
        d = json.load(open(os.path.join(HERE, '..', 'fauna', '.cache', f'skin-{name}.json')))
        self.v = np.array(d['v'], float).reshape(-1, 3); self.f = [tuple(d['f'][i:i + 3]) for i in range(0, len(d['f']), 3)]
        self.tree = BVHTree.FromPolygons([Vector(p) for p in self.v], self.f); self.at = {k: np.array(q, float) for k, q in d['joints'].items()}

    def skin(self, c, d, off=0.0, reach=0.16):
        """The outermost surface within reach of `c` in direction d."""
        c, d = np.asarray(c, float), norm(d); hit = self.tree.ray_cast(Vector(c + d * reach), Vector(-d), reach)
        return (np.array(hit[0]) if hit[0] is not None else c) + d * off

    def loop(self, c, n, off, reach=0.16, k=48, a0=0.0, a1=TAU, soft=4):
        """A line round the body in the plane through c across n; angle 0 is the top, a quarter turn the left side."""
        n = norm(n); up = norm(v3(0, 1, 0) - n * n[1]); left = np.cross(up, n); whole = abs(a1 - a0 - TAU) < 1e-6
        P = np.array([self.skin(c, up * math.cos(a) + left * math.sin(a), off, reach) for a in np.linspace(a0, a1, k, endpoint=not whole)])
        for _ in range(soft):
            if whole: P = (np.roll(P, 1, 0) + 2 * P + np.roll(P, -1, 0)) / 4
            else: P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
        return P


def outline(kind, r):
    """Shapes for the badges, counter-clockwise."""
    if kind == 'fish':
        up = [(1.0, 0.02), (0.86, 0.24), (0.55, 0.42), (0.15, 0.44), (-0.25, 0.28), (-0.50, 0.10), (-0.72, 0.30), (-0.98, 0.46), (-0.90, 0.0)]; return smooth([v3(x * r, y * r, 0) for x, y in up + [(x, -y) for x, y in up[-2:0:-1]]], 40, True)[:, :2]
    if kind == 'bone':
        q = [(0.42, 0.17), (0.62, 0.40), (0.88, 0.42), (0.99, 0.20), (0.90, 0.0), (0.99, -0.20), (0.88, -0.42), (0.62, -0.40), (0.42, -0.17)]; p = q + [(-x, -y) for x, y in q]; p = [(x * r, y * r, 0) for x, y in p]; g = smooth(np.array(p, float), 56, True)[:, :2]; return g[::-1] if area(g) < 0 else g
    raise KeyError(kind)


def area(p): p = np.asarray(p); return 0.5 * float(np.dot(p[:, 0], np.roll(p[:, 1], -1)) - np.dot(p[:, 1], np.roll(p[:, 0], -1)))


def paw(add, M4, r, mat, d=1.0):
    """A raised paw print: one big pad and four toes, on the XY plane, facing +Z."""
    pad = smooth([v3(x * r, y * r, 0) for x, y in ((0, 0.18), (0.34, 0.02), (0.55, -0.36), (0.40, -0.66), (0.0, -0.56), (-0.40, -0.66), (-0.55, -0.36), (-0.34, 0.02))], 30, True)[:, :2]; pad = pad if area(pad) > 0 else pad[::-1]
    add(plate(pad, r * 0.30, r * 0.11, 3), mat, M4, d)
    for x, y, a in ((-0.66, 0.16, 0.5), (-0.26, 0.60, 0.16), (0.26, 0.60, -0.16), (0.66, 0.16, -0.5)): add(sphere(1, 14, 9).at(S(r * 0.185, r * 0.26, r * 0.16)), mat, M4 @ T(x * r, y * r, 0) @ RZ(a), d)


def buckle(add, P, up, w, mat, d=1.0):
    """A side-release buckle sitting across a strap at point P[k]."""
    k = len(P) // 2; y = norm(P[k + 1] - P[k - 1]); z = norm(up - y * np.dot(up, y)); B = basis(np.cross(y, z), y, z, P[k] + z * w * 0.12)
    add(rbox(w * 1.35, w * 1.25, w * 0.34, w * 0.12, 3), mat, B, d); add(rbox(w * 1.12, w * 0.55, w * 0.30, w * 0.10, 2), mat, B @ T(0, w * 0.86, 0), d)
    for s in (-1, 1): add(rbox(w * 0.16, w * 0.66, w * 0.40, w * 0.07, 2), M.plastic('#e8742c' if s else '#000000'), B @ T(s * w * 0.66, w * 0.10, 0), d)


# ---------------------------------------------------------------- jetpack
def jet(name, body, k, main, second, strap, badge):
    """Two little tanks along the back on a padded saddle, nozzles behind. k: size against the dog's."""
    it = item(name, 'pals', 1.0); o = body.at['chest']; here = T(*-o); add = lambda g, m, M4=np.eye(4), d=1.0: it.add(g, m, here @ M4, d)
    if SHOW: add(Geo(body.v, body.f), M.plain('#c98a50' if name == 'dogJet' else '#8b9099', 0.9))
    z0, z1, zc = (-0.092, 0.058, -0.018) if name == 'dogJet' else (-0.048, 0.092, 0.024)          # the saddle, from behind to the shoulders
    cy = 0.30 if name == 'dogJet' else 0.195; paint, cream, dark = M.paint(main, 0.2, 0.7), M.paint(second, 0.24, 0.6), M.paint('#39464f', 0.35, 0.8)
    # padded saddle that follows the back
    half, n, m = 0.98, 16, 10; rings = []
    for j in range(m + 1):
        t = j / m; z = z0 + (z1 - z0) * t; h = half * (1 - 0.32 * abs(2 * t - 1) ** 3); a = np.linspace(-h, h, n); puff = (0.0035 + 0.0065 * (1 - np.abs(np.linspace(-1, 1, n)) ** 6)) * (1 - 0.65 * abs(2 * t - 1) ** 6) * (1 if k == 1 else 0.75)
        lo = np.array([body.skin((0, cy, z), (math.sin(q), math.cos(q), 0), 0.0008) for q in a]); hi = np.array([body.skin((0, cy, z), (math.sin(q), math.cos(q), 0), 0.0008 + p) for q, p in zip(a, puff)]); rings.append((lo, hi))
    for _ in range(3):          # even out the fur
        rings = [tuple((rings[max(j - 1, 0)][s] + 2 * rings[j][s] + rings[min(j + 1, m)][s]) / 4 if 0 < j < m else rings[j][s] for s in (0, 1)) for j in range(m + 1)]
    add(grid([np.vstack([hi, lo[::-1]]) for lo, hi in rings], cap0=True, cap1=True), M.cloth('#2a333a', fold=0.35)); rim = np.array([(lo[0] + hi[0]) / 2 for lo, hi in rings] + [(a + b) / 2 for a, b in zip(rings[-1][0][1:-1], rings[-1][1][1:-1])] + [(lo[-1] + hi[-1]) / 2 for lo, hi in rings[::-1]] + [(a + b) / 2 for a, b in zip(rings[0][0][-2:0:-1], rings[0][1][-2:0:-1])])
    add(sweep(smooth(rim, 80, True), 0.0030 * k, 6, closed=True), M.webbing(strap, None, False)); top = max(float(hi[n // 2][1]) for _, hi in rings); ys = [float(hi[n // 2][1]) for _, hi in rings]; tilt = math.atan2(ys[-2] - ys[1], (z1 - z0) * (m - 2) / m)
    # the engine: everything on it is laid out flat and tipped with the back
    E = T(0, (ys[1] + ys[-2]) / 2 + 0.004 * k, zc) @ RX(-tilt) @ S(k); r = 0.0270; x0, y0 = 0.0405, 0.0215
    add(rbox(0.074, 0.010, 0.116, 0.004, 2), dark, E); side = [(-0.050, -0.002), (0.046, -0.002), (0.054, 0.008), (0.046, 0.030), (0.020, 0.043), (-0.030, 0.043), (-0.050, 0.030)]
    add(plate([(-a, b) for a, b in side][::-1], 0.036, 0.0065, 3), cream, E @ RY(math.pi / 2) @ T(0, 0, 0), 1.2); add(plate([(-a * 0.80 , b * 0.74 + 0.004) for a, b in side][::-1], 0.0395, 0.0025, 2), dark, E @ RY(math.pi / 2))
    L = E @ T(0, 0.0436, -0.005) @ RX(-math.pi / 2); add(drum(0.0168, 0.0042, 0.0014, 26, 2), M.gold(), L @ RX(math.pi / 2)); add(drum(0.0146, 0.0050, 0.0010, 26, 2), M.paint(main, 0.15, 0.0), L @ RX(math.pi / 2)); shape = M.plain('#fff6e2', 0.35)
    if badge == 'fish': add(plate(outline('fish', 0.0112), 0.0030, 0.0010, 2), shape, L @ T(0, 0, 0.0030) @ RZ(math.pi / 2), 1.6); add(sphere(0.0011, 8, 6), M.plain('#22303a'), L @ T(-0.0014, 0.0066, 0.0046) , 1.4)
    else: paw(add, L @ T(0, -0.0002, 0.0028) @ RZ(math.pi), 0.0098, shape, 1.6)
    for j in range(4): add(rbox(0.022, 0.0026, 0.0034, 0.0008, 1), M.steel('#8d969d'), E @ T(0, 0.0125 + 0.0062 * j, -0.0498 + 0.0012 * (j > 2)) @ RX(0.5), 0.9)
    for sx, c in ((-0.0062, '#ff5a3c'), (0.0062, '#58d08a')): add(sphere(0.0026, 10, 7), M.plain(c, 0.1), E @ T(sx, 0.0335, 0.0405), 1.3); add(torus(0.0030, 0.0008, 14, 6), M.steel(), E @ T(sx, 0.0335, 0.0408) @ RX(-0.55))
    heat = lambda p: np.stack([np.interp(-p[:, 1], [0.0, 0.016, 0.026, 0.036], q) for q in ([1, 0.98, 0.72, 0.52], [1, 0.80, 0.55, 0.52], [1, 0.52, 0.66, 0.86])], 1)
    for s in (-1, 1):
        Q = E @ T(s * x0, y0, 0) @ RX(math.pi / 2)          # +Y of the tank looks ahead
        nose = [(r * math.cos(a), 0.044 + 0.030 * math.sin(a)) for a in np.linspace(0, 1.42, 9)]; tail = [(r * math.cos(a), -0.050 - 0.016 * math.sin(a)) for a in np.linspace(1.2, 0, 7)]
        add(lathe(tail + [(r, -0.02), (r, 0.02), (r, 0.0385)], 24), paint, Q); add(lathe([(r + 0.0002, 0.0385)] + nose, 24, cap1=True), cream, Q)
        for y, h, mt, e in ((0.0385, 0.0032, M.gold(), 0.0010), (0.0190, 0.0070, cream, 0.0004), (0.0095, 0.0024, cream, 0.0004), (-0.0440, 0.0050, cream, 0.0004)): add(lathe([(r - 0.0004, y - h / 2 - 0.0004), (r + e, y - h / 2), (r + e, y + h / 2), (r - 0.0004, y + h / 2 + 0.0004)], 24), mt, Q)
        for y in (-0.0060, -0.0330):
            add(lathe([(r - 0.0002, y - 0.0038), (r + 0.0013, y - 0.0033), (r + 0.0013, y + 0.0033), (r - 0.0002, y + 0.0038)], 24), M.steel('#9aa3aa', 0.3), Q); add(rbox(0.024, 0.0070, 0.0066, 0.0016, 2), M.steel('#9aa3aa', 0.3), E @ T(s * 0.020, 0.0100, y)); add(bolt(0.0024, 0.0020), M.steel(), E @ T(s * x0, y0 + r + 0.0010, y), 1.2)
        # nose cap, and a braided hose round to the engine
        add(lathe([(0.0066, 0.0725), (0.0070, 0.0745), (0.0070, 0.0785), (0.0050, 0.0805)], 18, cap1=True), M.anodised('#e8742c'), Q); hs = smooth([v3(s * (x0 - 0.004), y0 + 0.020, 0.0540), v3(s * (x0 - 0.012), y0 + 0.031, 0.0520), v3(s * 0.017, y0 + 0.031, 0.0400), v3(s * 0.0115, y0 + 0.018, 0.0290)], 22); add(sweep(hs, 0.0026, 9), M.rope('#c9ced2', '#59636b', 520, 5, 0.0003), E)
        for i, j in ((0, 3), (19, 22)): add(sweep(hs[i:j], 0.0036, 8), M.gold(), E, 1.2)
        # nozzle, turned a little outwards
        N_ = Q @ T(0, -0.0640, 0) @ RZ(s * 0.16); bell = [(0.0122, 0.002), (0.0115, -0.004), (0.0138, -0.012), (0.0172, -0.021), (0.0200, -0.031), (0.0208, -0.036)]
        add(drum(0.0170, 0.0080, 0.0018, 22, 2), M.steel('#8d969d', 0.35), N_ @ T(0, 0.0035, 0)); add(torus(0.0176, 0.0022, 22, 6), M.anodised('#e8742c'), N_ @ T(0, 0.0005, 0) @ RX(math.pi / 2)); add(lathe(bell[::-1], 22).dye(heat), M.steel('#c4cacf', 0.24), N_); add(lathe([(q - 0.0016, y) for q, y in bell], 22).dye((0.32, 0.27, 0.25)), M.steel('#c4cacf', 0.5), N_)
        add(torus(0.0200, 0.0014, 22, 5).dye((0.55, 0.55, 0.88)), M.steel('#c4cacf', 0.24), N_ @ T(0, -0.036, 0) @ RX(math.pi / 2))
        for q, y in ((0.0146, -0.012), (0.0178, -0.021)): add(torus(q, 0.0011, 22, 5).dye(tuple(heat(np.array([[0, y, 0]]))[0])), M.steel('#c4cacf', 0.24), N_ @ T(0, y, 0) @ RX(math.pi / 2))
        at = here @ N_ @ T(0, -0.031, 0); at[:3, :3] /= k; it.dots.append(('flame' + ('L' if s > 0 else 'R'), at))
        # fins: one out to the side, one up
        fin = [(0.0, 0.012), (0.013, 0.000), (0.034, -0.030), (0.036, -0.044), (0.022, -0.042), (0.0, -0.034)]; tip = [(0.0235, -0.0150), (0.034, -0.030), (0.036, -0.044), (0.0270, -0.0427)]
        for turn_, kk in ((0.10, 1.0), (1.15, 0.72)):
            F = Q @ RY(-turn_ if s > 0 else math.pi + turn_) @ T(r - 0.0015, 0, 0) @ S(kk); add(plate(fin, 0.0034, 0.0014), M.paint('#e8742c', 0.25, 0.8), F, 1.1); add(plate(tip, 0.0040, 0.0008), cream, F, 1.1)
    # straps: one round the ribs behind the elbows, one round the breast, joined at the sides
    zg = -0.006 if name == 'dogJet' else 0.060; w = 0.0165 if k == 1 else 0.0115; web = M.webbing('#2a333a', strap)
    G = body.loop((0, cy - 0.012, zg), (0, 0, 1), 0.0030, a0=0.75, a1=TAU - 0.75, k=40, soft=3); add(strip(G, w, 0.0028, (1, 0, 0)), web)
    for s in (-1, 1):
        a = 9 if s > 0 else 30; buckle(add, G[a - 2:a + 3], v3(s, 0, 0), w * 0.92, M.plastic('#15181b'), 1.2)
    b0, neck = (v3(0, 0.325, 0.092), norm((0, 0.66, 0.75))) if name == 'dogJet' else (v3(0, 0.213, 0.145), norm((0, 0.80, 0.60)))
    B_ = body.loop(b0, neck, 0.0030, a0=0.70, a1=TAU - 0.70, k=40, soft=5); add(strip(B_, w, 0.0028, (1, 0, 0)), web); c = B_[20]; f = norm(c - b0)
    add(drum(w * 0.62, 0.0040 * k, 0.0012 * k, 24), M.gold(), T(*(c + f * 0.002)) @ aim(f)); add(drum(w * 0.44, 0.0056 * k, 0.0012 * k, 24), M.anodised(strap), T(*(c + f * 0.002)) @ aim(f))
    S_ = [body.skin(p, norm(v3(0, p[1] - cy, 0) * 0 + v3(0, -1, 0)), 0.0030) for p in (v3(0, cy, z) for z in np.linspace(zg, B_[20][2] - 0.02 * k, 12))]; S_[-1] = B_[20] - f * 0.0006; add(strip(smooth(S_, 18), w * 0.9, 0.0026, (0, -1, 0)), web)


# ---------------------------------------------------------------- collars
def collar(name, body, c, n, w, col, stripe, tag):
    it = item(name, 'pals', 1.25); o = body.at['neck']; here = T(*-o); add = lambda g, m, M4=np.eye(4), d=1.0: it.add(g, m, here @ M4, d); k = w / 0.017
    if SHOW: add(Geo(body.v, body.f), M.plain('#c98a50' if tag == 'bone' else '#8b9099', 0.9))
    P = body.loop(c, n, 0.0022, 0.15, 60, soft=6); add(strip(P, w, 0.0034 * k, P[0] - np.asarray(c), closed=True), M.webbing(col, stripe)); low = P[30]; f = norm(low - np.asarray(c)); D = basis(v3(1, 0, 0), norm(np.cross(f, v3(1, 0, 0))), f, low)
    # buckle at the side of the neck, keeper loop beside it
    q = P[12]; y = norm(P[13] - P[11]); z = norm(q - np.asarray(c)); z = norm(z - y * np.dot(z, y)); B = basis(np.cross(y, z), y, z, q + z * 0.0020 * k); add(sweep(np.array([v3(x, yy, 0) for x, yy in ((-0.62 * w, -0.5 * w), (0.62 * w, -0.5 * w), (0.62 * w, 0.5 * w), (-0.62 * w, 0.5 * w))]).repeat(1, 0), 0.0015 * k, 8, closed=True), M.gold(), B); add(sweep([v3(0, -0.5 * w, 0.0012 * k), v3(0, 0.55 * w, 0.0018 * k)], 0.0011 * k, 7), M.gold(), B)
    for t in (14, 15): add(rbox(w * 1.16, 0.0042 * k, 0.0056 * k, 0.001 * k, 2), M.leather('#5a3a22'), basis(np.cross(norm(P[t + 1] - P[t - 1]), z), norm(P[t + 1] - P[t - 1]), z, P[t])) if t == 15 else None
    for t in range(18, 27, 2): add(sphere(0.0017 * k, 8, 5), M.gold(), T(*(P[t] + norm(P[t] - np.asarray(c)) * 0.0018 * k)), 0.8); add(sphere(0.0017 * k, 8, 5), M.gold(), T(*(P[60 - t] + norm(P[60 - t] - np.asarray(c)) * 0.0018 * k)), 0.8)
    # ring and tag, or a bell, hanging straight down in front
    H = T(*(low + f * 0.0030 * k)); add(torus(0.0052 * k, 0.0010 * k, 20, 7), M.gold(), H @ T(0, -0.0035 * k, 0.0015 * k) @ RY(math.pi / 2))
    if tag == 'bone':
        t = H @ T(0, -0.0150 * k, 0.0035 * k) @ RX(-0.35); add(plate(outline('bone', 0.0165), 0.0030, 0.0011, 3), M.gold(), t, 1.4); paw(add, t @ T(0, 0.0006, 0.0014), 0.0048, M.paint(col, 0.2, 0.0), 1.4)
    else:
        t = H @ T(0, -0.0150 * k, 0.0040 * k); r = 0.0098 * k; add(sphere(r, 26, 18), M.gold(), t, 1.4); add(torus(r * 1.0, 0.0011 * k, 28, 7), M.gold(), t @ RX(math.pi / 2)); add(torus(0.0030 * k, 0.0009 * k, 14, 6), M.gold(), t @ T(0, r + 0.0014 * k, 0))
        for a in (0, math.pi / 2): add(rbox(r * 1.35, 0.0016 * k, r * 0.5, 0.0006, 1), M.plain('#2a1c0c', 0.8), t @ RY(a) @ T(0, -r * 0.80, 0) , 0.8)
        for x, zz in ((r * 0.68, 0), (-r * 0.68, 0), (0, r * 0.68), (0, -r * 0.68)): add(sphere(0.0019 * k, 8, 6), M.plain('#2a1c0c', 0.8), t @ T(x, -r * 0.72, zz), 0.8)
    del D


# ---------------------------------------------------------------- swim ring
def ring():
    """A blown-up duck the cat sits in. Origin in the middle of the ring at the waterline, the duck looks along +Z."""
    it = item('catRing', 'pals', 0.62); R, r = 0.150, 0.056; n, m = 52, 18; yellow, orange, white = M.vinyl('#ffd21f', 0.22), M.vinyl('#ff8a1e', 0.22), M.vinyl('#fffdf4', 0.22)
    def tube(t, a, off=0.0): q = r * (1 + 0.012 * math.cos(16 * t) * max(0.0, math.cos(a))) + off; return v3(math.sin(t) * (R + math.cos(a) * q), math.sin(a) * q * 0.94, math.cos(t) * (R + math.cos(a) * q) * 1.10)
    rings = [np.array([tube(t, a) for a in np.arange(m) * TAU / m]) for t in np.arange(n) * TAU / n]; g = grid([q[::-1] for q in rings], closed_v=True); it.add(g, yellow)
    for a in (-0.02, math.pi + 0.02): it.add(sweep([tube(t, a, 0.0004) for t in np.arange(n) * TAU / n], 0.0016, 5, closed=True), M.vinyl('#f2b400', 0.25))          # the welded seams, outside and inside
    dots = [(0.62, 0.95), (1.32, 0.80), (2.02, 0.98), (2.70, 0.84)]
    for t, a in [(q, b) for q, b in dots] + [(-q, b) for q, b in dots]:          # white dots printed on top
        c = tube(t, a); nn = norm(c - v3(math.sin(t) * R, 0, math.cos(t) * R * 1.1)); rr = 0.0150; B = aim(nn); disc = [c + (B @ np.r_[math.cos(q) * rr, 0, math.sin(q) * rr, 0])[:3] for q in np.linspace(0, TAU, 20, endpoint=False)]
        def on(p): u = math.atan2(p[0], p[2] / 1.1); mid = v3(math.sin(u) * R, 0, math.cos(u) * R * 1.1); d = norm(p - mid); return mid + d * (r * 1.02 + 0.0012)
        it.add(grid([np.array([on(c + (p - c) * f) for p in disc])[::-1] for f in (1.0, 0.55, 0.12)], cap1=True), white)
    it.add(lathe([(0.0002, -0.026), (R * 0.45, -0.0265), (R - r * 0.70, -0.022)], 40).at(S(1, 1, 1.12)), M.vinyl('#ffe57a', 0.3)); it.add(lathe([(R - r * 0.70, -0.0235), (R * 0.45, -0.028), (0.0002, -0.0275)], 40).at(S(1, 1, 1.12)), M.vinyl('#e8b820', 0.4))          # the floor it sits on
    # neck and head
    C = v3(0, 0, R * 1.10); N = smooth([C + v3(0, 0.020, 0.012), C + v3(0, 0.060, 0.030), C + v3(0, 0.098, 0.028), C + v3(0, 0.126, 0.022)], 16); it.add(sweep(N, curve([0, .35, .7, 1], [0.047, 0.036, 0.0325, 0.036], np.linspace(0, 1, 16)), 26, up=(0, 0, 1)), yellow)
    H = T(*(C + v3(0, 0.150, 0.030))); it.add(sphere(1, 34, 24).at(S(0.0485, 0.0465, 0.0510)), yellow, H); it.add(torus(1, 0.0018, 40, 5).at(S(0.0486, 0.0466, 1)), M.vinyl('#f2b400', 0.25), H @ RY(math.pi / 2) @ S(0.0511 / 0.0486, 1, 1))
    def lip(top):          # a flat bill, turned up at the tip
        rows = []
        for z, w, h, y in ((0.0, 0.021, 0.0125, 0.0), (0.012, 0.0205, 0.0100, -0.0005), (0.024, 0.0215, 0.0072, 0.0000), (0.035, 0.0190, 0.0055, 0.0018), (0.042, 0.0115, 0.0035, 0.0034), (0.0445, 0.0030, 0.0012, 0.0040)): a = -np.arange(20) * TAU / 20; rows.append(np.stack([np.cos(a) * w, np.sin(a) * h * (1.0 if top else 0.62) + y, np.full(20, z)], 1))
        return grid([q[::-1] for q in rows], cap0=True, cap1=True)
    it.add(lip(True), orange, H @ T(0, -0.0045, 0.0440) @ RX(0.04)); it.add(lip(False).at(S(0.88, 1, 0.84)), M.vinyl('#e86a10', 0.25), H @ T(0, -0.0130, 0.0415) @ RX(0.24))
    for s in (-1, 1):
        d = norm((s * 0.70, 0.34, 0.64)); e = H @ T(*(d * (0.0460, 0.0440, 0.0485))) @ aim(d); it.add(sphere(1, 20, 12, 0.5).at(S(0.0112, 0.0040, 0.0112)), white, e, 1.4); it.add(sphere(1, 18, 10, 0.5).at(S(0.0078, 0.0050, 0.0078)), M.plain('#1c2026', 0.08), e @ T(0, 0.0008, 0), 1.4); it.add(sphere(0.0022, 10, 7), white, e @ T(0.0028 * s, 0.0052, -0.0030), 1.2)
        ch = norm((s * 0.80, -0.22, 0.52)); it.add(sphere(1, 16, 10, 0.5).at(S(0.0095, 0.0014, 0.0075)), M.vinyl('#ff9f6b', 0.3), H @ T(*(ch * (0.0478, 0.0458, 0.0503))) @ aim(ch))
        # wings: two puffs on the sides, each with its seams
        W = T(s * (R + r * 0.72), 0.022, -0.018) @ RZ(-s * 0.42); it.add(sphere(1, 24, 16).at(S(0.0150, 0.0290, 0.0560)).bend(lambda p: p + np.stack([0 * p[:, 0], np.clip(-p[:, 2] / 0.056, 0, 1) ** 2 * 0.020, 0 * p[:, 0]], 1)), yellow, W)
        for f in (-0.010, 0.008): it.add(sweep(smooth([v3(s * 0.0137, f, 0.024), v3(s * 0.0152, f - 0.003, -0.004), v3(s * 0.0100, f + 0.008, -0.034)], 12), 0.0011, 5), M.vinyl('#f2b400', 0.25), W)
    tuft = [(0.0, 0.0), (0.012, 0.010), (0.010, 0.026), (0.0, 0.038)]
    for a, l in ((-0.45, 0.9), (0.05, 1.15), (0.55, 0.85)): it.add(sweep(smooth([v3(0, 0, 0), v3(0, 0.012, 0.002), v3(0, 0.022, -0.004), v3(0, 0.027, -0.012)], 10) * l, curve([0, .4, 1], [0.0058, 0.0070, 0.0012], np.linspace(0, 1, 10)), 10), yellow, H @ T(0, 0.041, -0.006) @ RX(a) )
    it.add(sphere(1, 26, 16).at(S(0.0360, 0.0290, 0.0400)).bend(lambda p: p + np.stack([0 * p[:, 0], np.clip(-p[:, 2] / 0.04, 0, 1) ** 2 * 0.040, 0 * p[:, 0]], 1)), yellow, T(0, 0.036, -R * 1.10 - r * 0.62)); del tuft
    V_ = T(*tube(2.36, 0.35)) @ aim(norm(tube(2.36, 0.35) - v3(math.sin(2.36) * R, 0, math.cos(2.36) * R * 1.1))); it.add(lathe([(0.0092, -0.001), (0.0088, 0.0016), (0.0060, 0.0022)], 20), white, V_); it.add(drum(0.0050, 0.0080, 0.0014, 18), white, V_ @ T(0, 0.0050, 0)); it.add(drum(0.0062, 0.0032, 0.0010, 18), M.vinyl('#ff6b4a', 0.25), V_ @ T(0, 0.0095, 0))
    # a cord all round, held by four loops
    rope = [tube(t, 0.22 + 0.30 * abs(math.sin(2 * t)) ** 1.5 * -1, 0.0040) for t in np.arange(96) * TAU / 96]; it.add(sweep(rope, 0.0027, 7, closed=True), M.rope('#fff6e2', '#d8402c', 90, 2, 0.0006))
    for j in range(4):
        t = j * TAU / 4 + TAU / 8 * 0; c = tube(t, 0.22, 0.0036); 
        if j == 0: continue
        it.add(rbox(0.022, 0.015, 0.0075, 0.003, 2), M.vinyl('#ff6b4a', 0.25), T(*c) @ RY(t) @ RX(-0.22))


# ---------------------------------------------------------------- eye patch
def wrapped(a): return np.arctan2(np.sin(a), np.cos(a))


def eyepatch():
    """A pirate's patch over the left eye. Origin between the eyes on the bridge of the nose, like the sunglasses; it faces +Z."""
    from body import skin
    it = item('eyepatch', 'pals', 2.4, 45); at = np.array([0.0, 0.092, 0.0]); black, brown = M.leather('#2b1d17', 0.42), M.leather('#6a4327', 0.5)
    if SHOW:
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, '..', '..', 'public', 'models', 'characters', 'male.glb')); new = [o for o in bpy.data.objects if o not in before]; arm = next(o for o in new if o.type == 'ARMATURE'); h = arm.matrix_world @ arm.data.bones['Head'].head_local; b = next(o for o in new if o.name.split('.')[0] == 'Body')
        q = np.array([(p.x - h.x, p.z - h.z, -p.y + h.y) for p in (b.matrix_world @ w.co for w in b.data.vertices)]); keep = q[:, 1] > -0.02; q[~keep] = (0, 0.1, 0); it.add(Geo(q - at, [tuple(f.vertices) for f in b.data.polygons if all(keep[i] for i in f.vertices)]), M.plain('#d8a88a', 0.8))
        for o in new: bpy.data.objects.remove(o)
    head = lambda x, y, off: skin('Head', (x, y, 0.0), (0, 0, 1), off)
    ex, ey = 0.0325, 0.0905; O = smooth([v3(x, y, 0) for x, y in ((0.0, 0.0205), (0.0165, 0.0175), (0.0225, 0.0040), (0.0170, -0.0125), (0.0030, -0.0215), (-0.0120, -0.0165), (-0.0190, -0.0010), (-0.0140, 0.0150))], 44, True)[:, :2]; O = O if area(O) > 0 else O[::-1]
    base = np.array([head(ex + p[0], ey + p[1], 0.0)[2] for p in O]); mid = max(head(ex, ey, 0.0)[2], float(base.mean()))
    def z(q, f): return mid + 0.0085 - (mid + 0.0085 - (base + 0.0012)) * f ** 2.2          # a shell that stands clear of the lashes and comes down to the skin at the rim
    rows = [np.stack([ex + O[:, 0] * f, ey + O[:, 1] * f, z(O, f)], 1) for f in (1.0, 0.86, 0.66, 0.42, 0.18)]; it.add(grid([q - at for q in rows], cap1=True), black); it.add(grid([(q - v3(0, 0, 0.0016)) - at for q in rows[::-1]], cap0=True), M.felt('#3a2a22')); edge = rows[0] - v3(0, 0, 0.0006) - at
    it.add(sweep(edge, 0.0016, 8, closed=True), brown); st = [np.stack([ex + O[:, 0] * 0.885, ey + O[:, 1] * 0.885, z(O, 0.885) + 0.0006], 1) - at][0]
    for i in range(0, 44, 1):
        if i % 2 == 0: it.add(sweep(np.array([st[i], (st[i] + st[(i + 1) % 44]) / 2 + v3(0, 0, 0.0003), st[(i + 1) % 44]]), 0.00055, 5), M.plain('#d8b483', 0.7), None, 0.7)
    # a little brass skull riveted to the middle
    B = T(ex - at[0], ey + 0.002 - at[1], mid + 0.0092); g = M.gold('#d9a441', 0.25); it.add(sphere(1, 18, 12).at(S(0.0058, 0.0054, 0.0026)), g, B @ T(0, 0.0012, 0)); it.add(rbox(0.0062, 0.0044, 0.0034, 0.0014, 2), g, B @ T(0, -0.0042, 0.0002)); 
    for s in (-1, 1): it.add(sphere(1, 10, 7).at(S(0.0017, 0.0018, 0.0010)), M.plain('#1a120e'), B @ T(s * 0.0023, 0.0008, 0.0022)); it.add(sweep([v3(-s * 0.0105, -0.0098, -0.0010), v3(0, -0.0042, -0.0002), v3(s * 0.0105, 0.0026, -0.0010)], 0.0011, 7), g, B)
    # strap: over the brow and round the head, above the ear on one side and below on the other
    th = np.arange(72) * TAU / 72; dirs = np.stack([np.sin(th), 0 * th, np.cos(th)], 1); y = 0.1215 - 0.006 * np.sin(th) - 0.0125 * np.exp(-(wrapped(th - 0.42) / 0.62) ** 2); y = y - 0.012 * np.exp(-(wrapped(th - math.pi) / 1.1) ** 2)
    far = lambda q: np.array([np.linalg.norm((skin('Head', (0, h, 0.004), d, 0.0014) - (0, h, 0.004))) for h, d in zip(y, q)]); r = low = far(dirs)
    for _ in range(12): r = np.maximum((np.roll(r, 1) + 2 * r + np.roll(r, -1)) / 4, low)          # pulled tight, never into the skin
    P = dirs * r[:, None] + np.stack([0 * y, y, 0 * y + 0.004], 1)
    it.add(strip(P - at, 0.0072, 0.0016, (0, 0, 1), closed=True), black)


def build():
    dog, cat = Body('dog'), Body('cat')
    jet('dogJet', dog, 1.0, '#d8362a', '#f4ead2', '#e8742c', 'paw'); jet('catJet', cat, 0.70, '#1fa6a0', '#fff3dc', '#f2b830', 'fish')
    collar('dogCollar', dog, (0, 0.378, 0.126), (0, 0.42, 0.91), 0.0170, '#c62f2a', '#f4ead2', 'bone'); collar('catCollar', cat, (0, 0.232, 0.196), (0, 0.42, 0.91), 0.0095, '#1f8fa6', '#fff3dc', 'bell')
    ring(); eyepatch()
