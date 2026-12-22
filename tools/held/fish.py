"""The sixteen kinds of fish that can be caught. Every fish is 1 m long, mouth at the origin, body along -X, back up (+Y).

A species is its outline (back, belly, thickness), its fins and a painter that colours the flank: u runs from the
snout (0) to the root of the tail (1), v from the belly (0) to the back (1).
"""
from lib import *
import mats as M

W, H = 640, 288
U, V = np.meshgrid((np.arange(W) + 0.5) / W, 1 - (np.arange(H) + 0.5) / H)


def fbm(seed, fx, fy, octaves=4, u=U, v=V):
    """Smooth value noise over the picture, about 0..1."""
    q = np.random.default_rng(seed); out = np.zeros(u.shape); amp, tot = 1.0, 0.0
    for o in range(octaves):
        nx, ny = max(2, int(fx * 2 ** o)) + 2, max(2, int(fy * 2 ** o)) + 2; g = q.random((ny, nx)); x = np.clip(u, 0, 1) * (nx - 2); y = np.clip(v, 0, 1) * (ny - 2); i, j = np.floor(x).astype(int).clip(0, nx - 2), np.floor(y).astype(int).clip(0, ny - 2); a, b = x - i, y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b)
        out += amp * ((g[j, i] * (1 - a) + g[j, i + 1] * a) * (1 - b) + (g[j + 1, i] * (1 - a) + g[j + 1, i + 1] * a) * b); tot += amp; amp *= 0.55
    return out / tot


def ss(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


class Paint:
    def __init__(self, base): self.c = np.ones((H, W, 3)) * np.array(hexc(base)); self.h = np.zeros((H, W)); self.r = np.full((H, W), 0.28)
    def lay(self, col, m): m = np.clip(m, 0, 1)[..., None]; self.c = self.c * (1 - m) + np.array(hexc(col)) * m; return self
    def grade(self, stops):          # belly to back
        for k in range(3): self.c[..., k] = np.interp(V + 0.05 * (fbm(1, 6, 3) - 0.5), [s[0] for s in stops], [hexc(s[1])[k] for s in stops])
        return self


def scales(p, n, aspect, strength=1.0, dark=0.22, gill=0.22, rim=None):
    """Overlapping rows of scales behind the gill cover, as relief and as a darker (or coloured) edge."""
    x = U * n; y = V * n * aspect; row = np.floor(y); fx = (x + 0.5 * (row % 2)) % 1 - 0.5; fy = y % 1; best = np.zeros_like(U); edge = np.zeros_like(U)
    for dy in (0, 1):
        r2 = row + dy; f = (x + 0.5 * (r2 % 2)) % 1 - 0.5; d = np.hypot(f * 1.05 + 0.32, (y - r2) * 0.9); s = 1 - ss(d, 0.45, 0.62); best = np.maximum(best, s * (0.55 + 0.45 * (f + 0.5)))
    x2 = x + 0.5 * (row % 2); cx = np.abs(((x2 % 1) - 0.5)); arc = np.abs(np.hypot(cx, (fy - 0.5)) - 0.46); edge = 1 - ss(arc, 0.02, 0.13)
    m = ss(U, gill - 0.02, gill + 0.05) * ss(U, 1.01, 0.93); p.h += strength * m * (0.5 * best - 0.35 * edge); e = (edge * m * dark)[..., None]; p.c = p.c * (1 - e) + (np.array(hexc(rim)) if rim else p.c * 0.25) * e; p.r += 0.08 * edge * m


def face(p, gill, mouth=0.09, mv=0.42, eye=(0.12, 0.62), cheek=None, line='#2a2420'):
    """Gill cover, mouth, nostril, lateral line."""
    e = np.hypot((U - gill + 0.09) / 0.105, (V - 0.50) / 0.42); g = (1 - ss(np.abs(e - 1), 0.0, 0.05)) * ss(U, gill - 0.055, gill + 0.0); p.h += 0.5 * ss(e, 1.06, 0.96) * (U > gill - 0.12) - 0.6 * g; p.lay(line, g * 0.55)
    e2 = np.hypot((U - gill + 0.11) / 0.07, (V - 0.48) / 0.30); g2 = (1 - ss(np.abs(e2 - 1), 0.0, 0.05)) * ss(U, gill - 0.085, gill - 0.05); p.h -= 0.25 * g2; p.lay(line, g2 * 0.22)
    m = (1 - ss(np.abs(V - mv + 0.10 * (U / mouth) ** 1.5 * 0.6), 0.008, 0.03)) * (U < mouth); p.lay('#3a1f1c', m * 0.9); p.h -= 0.8 * m
    n = 1 - ss(np.hypot((U - eye[0] * 0.55) * 2.2, V - eye[1] - 0.03), 0.010, 0.022); p.lay('#1a1412', n * 0.8)
    if cheek: p.lay(cheek, ss(0.13, 0.05, np.hypot((U - gill + 0.09), (V - 0.42) * 0.45)) * 0.0 + (1 - ss(np.hypot((U - gill + 0.08) * 1.0, (V - 0.40) * 0.45), 0.03, 0.10)) * 0.6)


def lateral(p, a=0.62, b=0.50, col='#2a2420', k=0.35):
    y = a + (b - a) * ss(U, 0.2, 0.65); d = (1 - ss(np.abs(V - y), 0.004, 0.014)) * (0.6 + 0.4 * np.sin(U * 420)) * ss(U, 0.2, 0.26); p.lay(col, d * k); p.h -= 0.3 * d


def fin_picture(name, a, b, tip=None, rays=16, spot=None, bands=None):
    """src for fins: x along the root 0..1, y from root 0 to edge 1."""
    n = 192; x, y = np.meshgrid((np.arange(n) + .5) / n, 1 - (np.arange(n) + .5) / n); c = np.array(hexc(a)) * (1 - y[..., None]) + np.array(hexc(b)) * y[..., None]; ray = np.abs(((x * rays) % 1) - 0.5) * 2; f = fbm(3, 5, 5, 4, x, y)
    c = c * (0.72 + 0.34 * ss(ray, 0.0, 0.45))[..., None] * (0.88 + 0.24 * f)[..., None]
    if bands: c = c * (1 - 0.7 * (np.sin(y * TAU * bands[1]) > 0.2)[..., None]) + np.array(hexc(bands[0])) * 0.7 * (np.sin(y * TAU * bands[1]) > 0.2)[..., None]
    if spot: s = (fbm(9, 9, 8, 2, x, y) > 0.60)[..., None] * 0.7; c = c * (1 - s) + np.array(hexc(spot)) * s
    if tip: t = ss(y, 0.80, 0.93)[..., None]; c = c * (1 - t) + np.array(hexc(tip)) * t
    picture(name, c.clip(0, 1)); picture(name + '_h', (1 - ss(ray, 0.0, 0.5)), False)


def fin(root, edge, mat, node, thick=0.0035, density=0.9, fold=0.0, normal=(0, 0, 1)):
    """A fin between its root line and its free edge (same number of points each), two-sided, thin at the edge."""
    root, edge = np.asarray(root, float), np.asarray(edge, float); m = len(root); K = 6; nn = np.asarray(normal, float); rows = []
    for k in range(K + 1):
        t = k / K; q = root + (edge - root) * t; rows.append(q + np.outer(np.sin(np.arange(m) * math.pi) * 0 + np.sin(np.linspace(0, 1, m) * 9 + 2 * t) * fold * t, nn))
    for s in (1, -1):
        V_ = np.vstack([r + nn * s * thick * (1 - 0.8 * k / K) for k, r in enumerate(rows)]); f, src = [], []
        for k in range(K):
            for i in range(m - 1): q = (k * m + i, k * m + i + 1, (k + 1) * m + i + 1, (k + 1) * m + i); sq = [(i / (m - 1), k / K), ((i + 1) / (m - 1), k / K), ((i + 1) / (m - 1), (k + 1) / K), (i / (m - 1), (k + 1) / K)]; f.append(q); src.append(sq)
        a = np.cross(V_[f[0][1]] - V_[f[0][0]], V_[f[0][3]] - V_[f[0][0]]); mid = f[len(f) // 2]; a = np.cross(V_[mid[1]] - V_[mid[0]], V_[mid[3]] - V_[mid[0]])
        if np.dot(a, nn) * s < 0: f = [tuple(reversed(q)) for q in f]; src = [list(reversed(q)) for q in src]
        t1 = norm(root[-1] - root[0]); t2 = norm(np.cross(nn, t1)); uv = [[(float(V_[i] @ t1), float(V_[i] @ t2)) for i in q] for q in f]; node.add(Geo(V_, f, uv, src), mat, density=density)


def fish(name, top, bot, wid, painter, fins, eye=(0.12, 0.62, 0.030, '#e8c23a'), tail='fork', tail_size=(0.17, 0.30), body=0.83, density=0.30, flat=1.0, finh=0.0007, metal=0.0):
    """top/bot/wid: [(u, half size), ...] along the body, in body lengths of the whole fish."""
    it = item('fish_' + name, 'food', density, 50); p = painter(); picture(name + '_c', p.c.clip(0, 1)); picture(name + '_h', (p.h - p.h.min()) / max(1e-6, float(np.ptp(p.h))), False); picture(name + '_r', p.r.clip(0.08, 1), False)
    skin = M.painted(name + '_c', name + '_h', depth=0.0045, rough_img=name + '_r', metal=metal); n = 28; m = 44; us = 0.5 - 0.5 * np.cos(np.linspace(0.03, 1, m) * math.pi * 0.93); us = (us - us[0]) / (us[-1] - us[0]); T_, B_, W_ = (curve(*zip(*q), us) for q in (top, bot, wid)); rings, sv = [], []; a = np.arange(n) * TAU / n
    for u, t, b, w in zip(us, T_, B_, W_):
        c, s = np.cos(a), np.sin(a); mid = (t - b) / 2; hh = (t + b) / 2; y = mid + hh * np.sign(s) * np.abs(s) ** 0.95; z = w * np.sign(c) * np.abs(c) ** 0.9; rings.append(np.stack([np.full(n, -u * body), y, z], 1))
    g = grid(rings, cap0=True); nose = rings[0].mean(0); v01 = [];
    for r in rings: lo, hi = r[:, 1].min(), r[:, 1].max(); v01.extend((r[:, 1] - lo) / max(1e-6, hi - lo))
    v01.append(0.5); g.src = [[(min(1, max(0.0, -g.v[i][0] / body)), v01[i]) for i in q] for q in g.f]
    # two charts, left and right flank, laid flat (a face belongs to the side its middle is on)
    g.uv = [[(g.v[i][0], g.v[i][1] + (0 if np.mean([g.v[j][2] for j in q]) > 0 else 1.0)) for i in q] for q in g.f]; g.uv = [[(x * (1 if y < 0.6 else -1), y) for x, y in q] for q in g.uv]; it.add(g, skin)
    if np.dot(np.cross(g.v[g.f[n * 20][1]] - g.v[g.f[n * 20][0]], g.v[g.f[n * 20][3]] - g.v[g.f[n * 20][0]]), g.v[g.f[n * 20][0]] * (0, 1, 1)) < 0: raise SystemExit(name + ': inside out')
    f_top = lambda u: float(curve(*zip(*top), u)); f_bot = lambda u: float(curve(*zip(*bot), u)); f_wid = lambda u: float(curve(*zip(*wid), u))
    fm = {}
    def fm_(k): return M.painted(f'{name}_{k}', f'{name}_{k}_h', 0.38, 0.0016)
    for k, spec in fins['paint'].items(): fin_picture(f'{name}_{k}', *spec[0], **(spec[1] if len(spec) > 1 else {}))
    key = lambda k: k if k in fins['paint'] else 'fin'
    for u0, u1, shape, back in fins.get('dorsal', []):
        us_ = np.linspace(u0, u1, 22); h = curve(np.linspace(0, 1, len(shape)), shape, np.linspace(0, 1, 22)); fin([(-u * body, f_top(u) - 0.006, 0) for u in us_], [(-(u + back * k) * body, f_top(u) + k, 0) for u, k in zip(us_, h)], fm_(key('dorsal')), it, fold=0.002)
    for u0, u1, shape, back in fins.get('anal', []):
        us_ = np.linspace(u0, u1, 16); h = curve(np.linspace(0, 1, len(shape)), shape, np.linspace(0, 1, 16)); fin([(-u * body, -f_bot(u) + 0.006, 0) for u in us_], [(-(u + back * k) * body, -f_bot(u) - k, 0) for u, k in zip(us_, h)], fm_(key('anal')), it, fold=0.002)
    # tail: spread from the root of the body
    L_, S_ = tail_size; r0 = f_top(1.0), f_bot(1.0); k = np.linspace(-1, 1, 25); shape = {'fork': 0.36 + 0.64 * np.abs(k) ** 1.3, 'moon': 0.20 + 0.80 * np.abs(k) ** 1.9, 'fan': 1.0 - 0.10 * k ** 2, 'round': 1.0 - 0.34 * k ** 2, 'cut': 0.86 + 0.14 * np.abs(k)}[tail]; span = {'fork': 0.5, 'moon': 0.5, 'fan': 0.36, 'round': 0.33, 'cut': 0.40}[tail] * S_ * 2
    fin([(-body + 0.012, (r0[0] if q > 0 else r0[1]) * 0.96 * q, 0) for q in k], [(-body - L_ * sh, span * q * (0.55 + 0.45 * abs(q)), 0) for q, sh in zip(k, shape)], fm_(key('tail')), it, fold=0.003)
    pu, pv, pl, pw = fins.get('pectoral', (0.27, 0.36, 0.13, 0.06)); y = -f_bot(pu) + (f_top(pu) + f_bot(pu)) * pv; dz = f_wid(pu) * math.sqrt(max(0.05, 1 - ((y - (f_top(pu) - f_bot(pu)) / 2) / ((f_top(pu) + f_bot(pu)) / 2)) ** 2)); q = np.linspace(-1, 1, 11)
    for s in (1, -1):
        d = norm(v3(-0.84, -0.22, 0.46 * s)); up = norm(v3(-0.2, 0.95, 0.12 * s)); o = v3(-pu * body, y, dz * 0.93 * s); fin([o + up * t * pw * 0.28 for t in q], [o + up * t * pw * (1 - 0.12 * t) + d * pl * (1 - 0.30 * t * t + 0.25 * t) for t in q], fm_(key('pectoral')), it, 0.0025, normal=norm(np.cross(d, up)))
    if 'pelvic' in fins:
        pu, pl, pw = fins['pelvic']; q = np.linspace(-1, 1, 8)
        for s in (1, -1): o = v3(-pu * body, -f_bot(pu) + 0.010, f_wid(pu) * 0.30 * s); d = norm(v3(-0.75, -0.62, 0.20 * s)); al = v3(-1, 0, 0); fin([o + al * t * pw * 0.35 for t in q], [o + al * t * pw * 0.8 + d * pl * (1 - 0.35 * (t * 0.5 + 0.5)) for t in q], fm_(key('pelvic')), it, 0.0025, normal=norm(np.cross(al, d)))
    eu, ev, er, ec = eye; picture(name + '_eye', eye_picture(ec)); em = M.painted(name + '_eye', rough=0.05); y = -f_bot(eu) + (f_top(eu) + f_bot(eu)) * ev; mid, hh = (f_top(eu) - f_bot(eu)) / 2, (f_top(eu) + f_bot(eu)) / 2; dz = f_wid(eu) * math.sqrt(max(0.02, 1 - ((y - mid) / hh) ** 2))
    for s in (1, -1):
        nr = norm(v3(0.16, (y - mid) / hh ** 2 * f_wid(eu) * 0.45, s)); e = lathe([(er * math.sin(t), er * 0.42 * math.cos(t)) for t in np.linspace(math.pi / 2, 0, 7)], 22); e.src = [[(0.5 + e.v[i][0] / er / 2.04, 0.5 + e.v[i][2] / er / 2.04) for i in q] for q in e.f]; it.add(e, em, aim(nr, (-eu * body, y, dz * s - 0.12 * er * s)), 1.8)
    lip = [v3(-0.004 - 0.0 * abs(t), (f_top(0) - f_bot(0)) / 2 + (f_top(0) + f_bot(0)) / 2 * 0.92 * math.sin(t), (f_wid(0)) * 0.92 * math.cos(t)) for t in np.arange(20) * TAU / 20]; it.add(sweep(lip, 0.0045, 6, closed=True), skin_flat(p)); it.add(sphere(1, 14, 8).at(S(0.004, (f_top(0) + f_bot(0)) / 2 * 0.86, f_wid(0) * 0.86)), M.plain('#3a1512', 0.4), T(0.0015, (f_top(0) - f_bot(0)) / 2, 0)); return it


def skin_flat(p): c = p.c[int(H * 0.5), 4]; return M.plain('#%02x%02x%02x' % tuple(int(max(0, min(1, x * 0.88)) * 255) for x in c), 0.35)


def eye_picture(col):
    n = 128; y, x = (np.mgrid[0:n, 0:n] + 0.5) / (n / 2) - 1; r = np.hypot(x, y); a = np.arctan2(y, x); c = np.ones((n, n, 3)) * hexc(col); c = c * (0.78 + 0.3 * np.sin(a * 23) ** 2 * ss(r, 0.4, 0.9) + 0.1)[..., None]; c = c * (1 - 0.75 * ss(r, 0.78, 0.98))[..., None]; k = ss(r, 0.50, 0.46)[..., None]; c = c * (1 - k) + 0.015 * k; return c.clip(0, 1)


# outlines shared by families
def outline(depth, thick, snout=0.02, tailr=0.03, peak=0.36, belly=1.0, head=0.7):
    t = [(0, snout), (0.05, snout + (depth - snout) * 0.34 * head / 0.7), (0.15, depth * head), (peak, depth), (0.62, depth * 0.80), (0.86, tailr * 1.45 + depth * 0.10), (1.0, tailr)]
    b = [(0, snout * 0.8), (0.05, snout + (depth - snout) * 0.30 * head / 0.7), (0.15, depth * 0.68 * belly), (peak + 0.05, depth * belly), (0.62, depth * 0.78 * belly), (0.86, tailr * 1.35 + depth * 0.08), (1.0, tailr)]
    w = [(0, snout * 0.8), (0.05, thick * 0.48), (0.16, thick * 0.92), (0.32, thick), (0.62, thick * 0.66), (0.86, thick * 0.24), (1.0, max(0.006, thick * 0.10))]; return t, b, w


def build():
    F = lambda a, b, **k: ((a, b), k)
    # ---- the open sea
    def croaker():
        p = Paint('#e8c96a').grade([(0, '#ffd348'), (0.28, '#ffcf45'), (0.55, '#e9c06a'), (0.8, '#b59a5c'), (1, '#7f7146')]); p.lay('#fff0b8', ss(fbm(5, 40, 14, 3), 0.55, 0.8) * 0.35); scales(p, 46, 0.5, 0.8, 0.20, 0.24); face(p, 0.24); lateral(p); p.lay('#ff9a2a', ss(U, 0.06, 0.0) * 0.5); return p
    fish('croaker', *outline(0.118, 0.066, 0.018, 0.022, 0.32), croaker, dict(paint={'fin': F('#e0b040', '#ffd75a'), 'tail': F('#c99a3a', '#e8c25a')}, dorsal=[(0.27, 0.50, [0.03, 0.095, 0.07, 0.03], 0.35), (0.52, 0.90, [0.035, 0.06, 0.055, 0.02], 0.4)], anal=[(0.64, 0.76, [0.03, 0.07, 0.03], 0.6)], pelvic=(0.30, 0.10, 0.035)), (0.115, 0.66, 0.024, '#e8dfb8'), 'round', (0.17, 0.22))
    def bream():
        p = Paint('#e8705a').grade([(0, '#f8e3d8'), (0.25, '#f7b9a4'), (0.55, '#ec6f58'), (0.85, '#d8432f'), (1, '#a82c22')]); scales(p, 34, 0.62, 1.0, 0.24, 0.27); q = np.random.default_rng(3)
        for _ in range(42): u, v = q.uniform(0.28, 0.95), q.uniform(0.52, 0.95); p.lay('#4fb8ff', (1 - ss(np.hypot((U - u) * 2.0, V - v), 0.012, 0.028)) * 0.85)
        face(p, 0.27, 0.07, 0.36, cheek='#ffb19a'); lateral(p, 0.72, 0.52); p.lay('#7a1f1a', (1 - ss(np.hypot((U - 0.125) * 2, V - 0.80), 0.02, 0.07)) * 0.5); return p
    fish('bream', *outline(0.205, 0.078, 0.024, 0.030, 0.33, 0.86, 0.80), bream, dict(paint={'fin': F('#d8503c', '#f79a84'), 'tail': F('#c83a2c', '#ff8a74', tip='#7a1f1a')}, dorsal=[(0.24, 0.86, [0.03, 0.09, 0.075, 0.06, 0.055, 0.02], 0.45)], anal=[(0.62, 0.84, [0.03, 0.07, 0.05, 0.02], 0.5)], pelvic=(0.32, 0.12, 0.04), pectoral=(0.28, 0.34, 0.22, 0.05)), (0.145, 0.66, 0.030, '#ffcf6a'), 'fork', (0.19, 0.34))
    def mackerel():
        p = Paint('#9fc0c8').grade([(0, '#f7fafa'), (0.40, '#e3edee'), (0.56, '#a9d0d0'), (0.66, '#2f8f9a'), (1, '#12495c')]); w = np.sin((U * 30 + 2.6 * np.sin(V * 17) + 1.6 * fbm(4, 8, 5)) * math.pi); p.lay('#0b2230', ss(w, 0.15, 0.5) * ss(V, 0.56, 0.64) * ss(U, 0.16, 0.22) * 0.95); p.lay('#ffffff', (1 - ss(np.abs(V - 0.47), 0.02, 0.10)) * 0.4); p.lay('#ff9fd0', (1 - ss(np.abs(V - 0.38), 0.02, 0.10)) * 0.16); scales(p, 90, 0.42, 0.35, 0.08, 0.23); face(p, 0.23, 0.10, 0.44); lateral(p, 0.60, 0.50); p.r[:] = 0.16; return p
    fish('mackerel', *outline(0.098, 0.070, 0.012, 0.012, 0.36), mackerel, dict(paint={'fin': F('#5a7f8c', '#a8c4cc'), 'tail': F('#1f5566', '#5f93a4')}, dorsal=[(0.30, 0.46, [0.02, 0.085, 0.045, 0.01], 0.55), (0.60, 0.72, [0.02, 0.045, 0.015], 0.6)] + [(u, u + 0.022, [0.004, 0.018, 0.006], 0.9) for u in (0.77, 0.81, 0.85, 0.89, 0.93)], anal=[(0.62, 0.74, [0.02, 0.045, 0.015], 0.6)] + [(u, u + 0.022, [0.004, 0.018, 0.006], 0.9) for u in (0.78, 0.82, 0.86, 0.90)], pelvic=(0.31, 0.06, 0.03), pectoral=(0.25, 0.52, 0.10, 0.04)), (0.105, 0.60, 0.022, '#e6e2c8'), 'moon', (0.17, 0.26), metal=0.25)
    def grouper():
        p = Paint('#8a7450').grade([(0, '#d9c8a4'), (0.3, '#a88f66'), (0.7, '#7a6244'), (1, '#4c3a28')]); n = fbm(8, 7, 4, 4); p.lay('#3c2c1e', ss(n + 0.18 * np.sin(U * 26 + 2 * V), 0.52, 0.68) * 0.75); q = np.random.default_rng(6)
        for _ in range(170): u, v = q.uniform(0.02, 1), q.uniform(0.05, 1); p.lay('#c4562e' if q.random() < 0.6 else '#f0dfb8', (1 - ss(np.hypot((U - u) * 2.1, V - v), 0.012, 0.026)) * 0.8)
        scales(p, 60, 0.6, 0.5, 0.14, 0.30); face(p, 0.30, 0.15, 0.40); lateral(p, 0.70, 0.52); p.r += 0.1; return p
    fish('grouper', *outline(0.165, 0.098, 0.040, 0.044, 0.36, 0.92, 0.74), grouper, dict(paint={'fin': F('#7a5f40', '#a88a5c', spot='#c4562e', tip='#e0cfa0')}, dorsal=[(0.27, 0.88, [0.03, 0.075, 0.07, 0.065, 0.095, 0.075, 0.03], 0.35)], anal=[(0.66, 0.84, [0.03, 0.085, 0.07, 0.02], 0.4)], pelvic=(0.33, 0.12, 0.05), pectoral=(0.31, 0.34, 0.15, 0.085)), (0.135, 0.74, 0.027, '#d8923a'), 'round', (0.17, 0.30))
    def barracuda():
        p = Paint('#a8b8c0').grade([(0, '#fbfcfc'), (0.4, '#dfe8ea'), (0.62, '#9fb2ba'), (0.85, '#587582'), (1, '#2f4a58')]); w = np.sin((U * 21 - V * 1.4) * TAU); p.lay('#263c48', ss(w, 0.45, 0.8) * ss(V, 0.46, 0.60) * ss(U, 0.26, 0.32) * 0.7); q = np.random.default_rng(9)
        for _ in range(9): p.lay('#1a262d', (1 - ss(np.hypot((U - q.uniform(0.6, 0.98)) * 2.6, V - q.uniform(0.18, 0.4)), 0.03, 0.055)) * 0.85)
        scales(p, 100, 0.33, 0.5, 0.12, 0.27); face(p, 0.27, 0.19, 0.46); lateral(p, 0.58, 0.52); p.r[:] = 0.15; return p
    fish('barracuda', [(0, 0.007), (0.06, 0.022), (0.16, 0.045), (0.36, 0.060), (0.64, 0.055), (0.86, 0.032), (1, 0.022)], [(0, 0.012), (0.06, 0.026), (0.16, 0.043), (0.38, 0.060), (0.64, 0.053), (0.86, 0.030), (1, 0.022)], [(0, 0.008), (0.06, 0.018), (0.16, 0.034), (0.36, 0.045), (0.64, 0.038), (0.86, 0.018), (1, 0.010)], barracuda, dict(paint={'fin': F('#4a6470', '#8aa2ac'), 'tail': F('#33505e', '#6f8d99', tip='#e8eef0')}, dorsal=[(0.42, 0.53, [0.015, 0.07, 0.03], 0.55), (0.72, 0.84, [0.02, 0.075, 0.04, 0.012], 0.6)], anal=[(0.73, 0.85, [0.02, 0.07, 0.035, 0.012], 0.6)], pelvic=(0.38, 0.055, 0.028), pectoral=(0.28, 0.44, 0.075, 0.03)), (0.135, 0.64, 0.017, '#e8e2b8'), 'fork', (0.15, 0.24), density=0.34, metal=0.3)
    def tuna():
        p = Paint('#5a78a8').grade([(0, '#f4f7f9'), (0.36, '#cfdbe2'), (0.55, '#8fa9ba'), (0.66, '#2d5a8c'), (1, '#0d2244')]); p.lay('#ffffff', ss(np.sin((U * 26 + V * 3) * TAU) * fbm(4, 20, 6), 0.2, 0.6) * ss(V, 0.5, 0.2) * 0.4); p.lay('#f2c33a', (1 - ss(np.abs(V - 0.60 + 0.03 * U), 0.012, 0.045)) * ss(U, 0.2, 0.4) * 0.55); scales(p, 110, 0.45, 0.25, 0.06, 0.27); face(p, 0.27, 0.10, 0.44); p.r[:] = 0.14; return p
    fish('tuna', *outline(0.142, 0.108, 0.012, 0.011, 0.34), tuna, dict(paint={'fin': F('#22406c', '#5f7ea6'), 'dorsal': F('#e2b12e', '#ffd84a'), 'anal': F('#e2b12e', '#ffd84a'), 'tail': F('#142c50', '#3a5c88')}, dorsal=[(0.30, 0.47, [0.03, 0.085, 0.045, 0.012], 0.6), (0.52, 0.60, [0.02, 0.16, 0.02], 0.95)] + [(u, u + 0.024, [0.004, 0.020, 0.006], 0.9) for u in (0.66, 0.71, 0.76, 0.81, 0.86, 0.91)], anal=[(0.56, 0.63, [0.02, 0.15, 0.02], 0.95)] + [(u, u + 0.024, [0.004, 0.020, 0.006], 0.9) for u in (0.69, 0.74, 0.79, 0.84, 0.89)], pelvic=(0.33, 0.07, 0.03), pectoral=(0.28, 0.50, 0.24, 0.034)), (0.105, 0.60, 0.022, '#dfe3da'), 'moon', (0.17, 0.40), metal=0.35)
    # ---- the lagoon
    def clown():
        p = Paint('#ff7a1c').grade([(0, '#ffa23a'), (0.4, '#ff7a1c'), (1, '#e2520f')]); scales(p, 44, 0.6, 0.6, 0.13, 0.28)
        for c, w, k in ((0.27, 0.045, 0.05), (0.56, 0.055, -0.07), (0.95, 0.030, 0.0)): d = np.abs(U - c - k * np.sin(V * math.pi) - 0.008 * np.sin(V * 13)); p.lay('#15110f', 1 - ss(d, w + 0.010, w + 0.018)); p.lay('#fbfbf7', 1 - ss(d, w - 0.004, w + 0.003))
        face(p, 0.24, 0.06, 0.40); return p
    fish('clown', *outline(0.170, 0.085, 0.024, 0.048, 0.38, 0.92, 0.80), clown, dict(paint={'fin': F('#ff8a2a', '#ff7414', tip='#15110f')}, dorsal=[(0.26, 0.60, [0.03, 0.07, 0.065, 0.045], 0.3), (0.60, 0.90, [0.045, 0.10, 0.085, 0.03], 0.35)], anal=[(0.60, 0.86, [0.03, 0.09, 0.08, 0.03], 0.35)], pelvic=(0.34, 0.12, 0.05), pectoral=(0.31, 0.36, 0.15, 0.10)), (0.125, 0.64, 0.028, '#d8702a'), 'round', (0.17, 0.28))
    def tang():
        p = Paint('#1f5fe0').grade([(0, '#2f7bff'), (0.5, '#1f5fe8'), (1, '#1644b8')]); y = V + 0.0; band = ss(np.abs(np.hypot((U - 0.52) / 0.40, (V - 0.60) / 0.34) - 1.0), 0.20, 0.12) * (V > 0.48); p.lay('#0a0f24', band); p.lay('#0a0f24', ss(V, 0.72, 0.80) * ss(U, 0.22, 0.30)); p.lay('#0a0f24', (1 - ss(np.abs(V - 0.52), 0.03, 0.07)) * ss(U, 0.70, 0.78)); p.lay('#ffd21f', ss(U, 0.86, 0.90) * (1 - ss(np.abs(V - 0.5), 0.20 + 0.0, 0.34))); scales(p, 100, 0.6, 0.25, 0.06, 0.25); face(p, 0.23, 0.045, 0.42, line='#0a1a50'); return p
    fish('tang', *outline(0.215, 0.058, 0.020, 0.024, 0.40, 0.95, 0.78), tang, dict(paint={'fin': F('#1f5fe0', '#3b86ff', tip='#0a0f24'), 'tail': F('#ffd21f', '#ffe45a'), 'pectoral': F('#1f5fe0', '#ffd21f')}, dorsal=[(0.24, 0.92, [0.025, 0.055, 0.065, 0.07, 0.06, 0.02], 0.35)], anal=[(0.44, 0.92, [0.02, 0.06, 0.065, 0.055, 0.02], 0.35)], pelvic=(0.31, 0.10, 0.03), pectoral=(0.27, 0.46, 0.15, 0.06)), (0.13, 0.68, 0.025, '#5a3a1a'), 'cut', (0.16, 0.28))
    def butterfly():
        p = Paint('#ffd93a').grade([(0, '#fff3b0'), (0.35, '#ffe257'), (1, '#ffc81f')]); d = (U * 1.15 + V * 0.9); p.lay('#c98a1a', ss(np.sin(d * 58), 0.55, 0.9) * ss(U, 0.26, 0.34) * 0.6); p.lay('#17130f', 1 - ss(np.abs(U - 0.135 - 0.03 * (V - 0.6)), 0.024, 0.034)); p.lay('#fdfdf6', (1 - ss(np.abs(U - 0.195), 0.018, 0.028)) * 0.9); r = np.hypot((U - 0.76) * 1.75, V - 0.76); p.lay('#fdfdf6', 1 - ss(r, 0.125, 0.14)); p.lay('#17130f', 1 - ss(r, 0.095, 0.11)); p.lay('#17130f', 1 - ss(np.abs(U - 0.965), 0.012, 0.02)); scales(p, 50, 0.75, 0.6, 0.13, 0.26); face(p, 0.245, 0.03, 0.44); return p
    fish('butterfly', [(0, 0.012), (0.05, 0.022), (0.11, 0.075), (0.20, 0.160), (0.42, 0.245), (0.66, 0.235), (0.88, 0.09), (1, 0.040)], [(0, 0.012), (0.05, 0.022), (0.11, 0.060), (0.20, 0.120), (0.42, 0.205), (0.66, 0.205), (0.88, 0.085), (1, 0.040)], [(0, 0.008), (0.05, 0.016), (0.16, 0.044), (0.36, 0.054), (0.66, 0.036), (0.88, 0.016), (1, 0.009)], butterfly, dict(paint={'fin': F('#ffd021', '#ffe978', tip='#17130f'), 'tail': F('#fff0a8', '#ffe257', tip='#17130f'), 'pectoral': F('#ffe67a', '#fff6cf')}, dorsal=[(0.24, 0.94, [0.03, 0.075, 0.07, 0.08, 0.095, 0.03], 0.5)], anal=[(0.50, 0.94, [0.03, 0.07, 0.085, 0.09, 0.03], 0.5)], pelvic=(0.33, 0.12, 0.04), pectoral=(0.29, 0.40, 0.13, 0.055)), (0.135, 0.61, 0.026, '#2a2018'), 'cut', (0.14, 0.22))
    def parrot():
        p = Paint('#2fc0a4').grade([(0, '#7be0b8'), (0.35, '#35c8a8'), (0.75, '#1f9fb0'), (1, '#1f6fa8')]); scales(p, 24, 0.62, 1.1, 0.62, 0.27, '#ff7a9a'); p.lay('#ff8a5a', (1 - ss(np.abs(V - 0.36 - 0.10 * np.sin(U * 16)), 0.018, 0.04)) * ss(U, 0.26, 0.20)); p.lay('#ffd05a', (1 - ss(np.abs(V - 0.66 + 0.25 * U), 0.012, 0.03)) * ss(U, 0.27, 0.22)); p.lay('#ff7a9a', (1 - ss(np.abs(V - 0.80 + 0.2 * U), 0.012, 0.03)) * ss(U, 0.27, 0.22)); p.lay('#f7f3df', ss(U, 0.030, 0.018) * ss(np.abs(V - 0.46), 0.34, 0.26)); p.lay('#b55a7a', ss(U, 0.9, 1.0) * 0.4); face(p, 0.27, 0.035, 0.44, line='#0e4a5a'); return p
    fish('parrot', *outline(0.168, 0.088, 0.038, 0.050, 0.34, 0.92, 0.82), parrot, dict(paint={'fin': F('#2f9fc0', '#ff8aa4', tip='#2fd0c0'), 'tail': F('#1f8fb0', '#48d8c0', tip='#ff8aa4')}, dorsal=[(0.26, 0.90, [0.035, 0.055, 0.058, 0.06, 0.055, 0.03], 0.25)], anal=[(0.60, 0.88, [0.03, 0.055, 0.055, 0.03], 0.3)], pelvic=(0.32, 0.10, 0.035), pectoral=(0.29, 0.46, 0.15, 0.065)), (0.14, 0.70, 0.022, '#ff9a4a'), 'cut', (0.17, 0.30))
    def needle():
        p = Paint('#a8dcd0').grade([(0, '#fbfdfc'), (0.42, '#e2f1ee'), (0.55, '#8fd0c4'), (0.72, '#3f9a90'), (1, '#1f6a6a')]); p.lay('#d8f5ff', (1 - ss(np.abs(V - 0.50), 0.02, 0.08)) * 0.8); scales(p, 120, 0.25, 0.3, 0.08, 0.40); face(p, 0.37, 0.27, 0.50, eye=(0.31, 0.6)); p.r[:] = 0.14; return p
    fish('needle', [(0, 0.004), (0.12, 0.007), (0.24, 0.012), (0.32, 0.027), (0.44, 0.034), (0.75, 0.032), (0.92, 0.018), (1, 0.014)], [(0, 0.004), (0.12, 0.007), (0.24, 0.012), (0.32, 0.024), (0.44, 0.034), (0.75, 0.031), (0.92, 0.018), (1, 0.014)], [(0, 0.003), (0.12, 0.005), (0.24, 0.010), (0.32, 0.020), (0.44, 0.026), (0.75, 0.023), (0.92, 0.010), (1, 0.007)], needle, dict(paint={'fin': F('#5faea4', '#b8e4dc'), 'tail': F('#2f8a84', '#7fc8be')}, dorsal=[(0.76, 0.93, [0.015, 0.065, 0.028, 0.02, 0.01], 0.6)], anal=[(0.74, 0.93, [0.015, 0.065, 0.028, 0.02, 0.01], 0.6)], pelvic=(0.66, 0.045, 0.02), pectoral=(0.39, 0.54, 0.07, 0.022)), (0.325, 0.62, 0.015, '#f0e8b0'), 'fork', (0.09, 0.14), body=0.91, density=0.42, metal=0.3)
    # ---- rivers and pools
    def minnow():
        p = Paint('#b8c8b0').grade([(0, '#fbfaf2'), (0.38, '#e8ead8'), (0.60, '#b0bd96'), (0.85, '#7d8a5c'), (1, '#525c38')]); p.lay('#2f3524', (1 - ss(np.abs(V - 0.54), 0.03, 0.09)) * ss(U, 0.05, 0.2) * (0.6 + 0.4 * fbm(7, 26, 3)) * 0.85); p.lay('#f0a050', (1 - ss(np.abs(V - 0.30), 0.03, 0.12)) * 0.30); scales(p, 62, 0.42, 0.6, 0.14, 0.24); face(p, 0.235, 0.07, 0.42); p.r[:] = 0.2; return p
    fish('minnow', *outline(0.095, 0.058, 0.016, 0.026, 0.34), minnow, dict(paint={'fin': F('#c8a860', '#e8dcb0')}, dorsal=[(0.48, 0.60, [0.025, 0.10, 0.045], 0.5)], anal=[(0.66, 0.77, [0.025, 0.075, 0.03], 0.5)], pelvic=(0.48, 0.08, 0.035), pectoral=(0.26, 0.28, 0.10, 0.045)), (0.10, 0.62, 0.025, '#e8d890'), 'fork', (0.18, 0.26), metal=0.15)
    def tilapia():
        p = Paint('#8a9a8a').grade([(0, '#e6e2cc'), (0.3, '#b9bfa8'), (0.7, '#7f8f80'), (1, '#4c5a50')]); p.lay('#3a463e', ss(np.sin((U * 8.2 + 0.1) * TAU), 0.2, 0.7) * ss(U, 0.26, 0.32) * ss(V, 0.12, 0.35) * 0.5); scales(p, 32, 0.62, 1.0, 0.34, 0.27); p.lay('#d86a5a', ss(V, 0.22, 0.05) * ss(U, 0.35, 0.1) * 0.5); face(p, 0.27, 0.07, 0.42); p.lay('#1c221e', 1 - ss(np.hypot((U - 0.262) * 2.1, V - 0.62), 0.025, 0.045)); lateral(p, 0.72, 0.5); return p
    fish('tilapia', *outline(0.185, 0.076, 0.026, 0.046, 0.34, 0.84, 0.76), tilapia, dict(paint={'fin': F('#6f7d70', '#a8b0a0', tip='#d8705a', bands=('#3a463e', 5))}, dorsal=[(0.25, 0.92, [0.03, 0.07, 0.075, 0.075, 0.12, 0.03], 0.55)], anal=[(0.62, 0.88, [0.03, 0.06, 0.10, 0.025], 0.55)], pelvic=(0.32, 0.13, 0.04), pectoral=(0.29, 0.36, 0.19, 0.045)), (0.13, 0.68, 0.024, '#d89a4a'), 'fan', (0.17, 0.30))
    def carp():
        p = Paint('#b07a3a').grade([(0, '#f0dca8'), (0.28, '#d8ab5a'), (0.6, '#a8742e'), (0.85, '#6f4c22'), (1, '#46321a')]); scales(p, 27, 0.55, 1.2, 0.50, 0.25); face(p, 0.25, 0.06, 0.34); lateral(p, 0.54, 0.50); p.r += 0.02; return p
    b = fish('carp', *outline(0.158, 0.088, 0.024, 0.038, 0.36, 0.86, 0.68), carp, dict(paint={'fin': F('#7a5426', '#b8823a'), 'tail': F('#6f4c22', '#c0622a'), 'anal': F('#9a5a26', '#d8743a')}, dorsal=[(0.38, 0.80, [0.03, 0.115, 0.08, 0.065, 0.055, 0.02], 0.55)], anal=[(0.72, 0.82, [0.03, 0.09, 0.03], 0.55)], pelvic=(0.44, 0.11, 0.05), pectoral=(0.27, 0.20, 0.14, 0.065)), (0.115, 0.66, 0.018, '#d8a850'), 'fork', (0.18, 0.30)); barbels(b)
    def eel():
        n = fbm(5, 16, 5, 4); p = Paint('#6a5a3a').grade([(0, '#f0e6c0'), (0.25, '#cdb878'), (0.45, '#8a7440'), (1, '#4a3c20')]); p.lay('#221a0e', ss(n, 0.50, 0.60) * ss(V, 0.18, 0.34) * 0.85); p.lay('#d8c070', ss(fbm(12, 34, 9, 3), 0.62, 0.72) * ss(V, 0.2, 0.4) * 0.5); face(p, 0.13, 0.05, 0.42, eye=(0.05, 0.7)); p.r[:] = 0.12; return p
    e = fish('eel', [(0, 0.008), (0.03, 0.018), (0.08, 0.028), (0.16, 0.034), (0.5, 0.036), (0.8, 0.026), (0.95, 0.012), (1, 0.005)], [(0, 0.009), (0.03, 0.018), (0.08, 0.027), (0.16, 0.034), (0.5, 0.036), (0.8, 0.024), (0.95, 0.011), (1, 0.005)], [(0, 0.008), (0.03, 0.016), (0.08, 0.024), (0.16, 0.030), (0.5, 0.032), (0.8, 0.020), (0.95, 0.007), (1, 0.003)], eel, dict(paint={'fin': F('#5a4a2a', '#8a7440')}, dorsal=[(0.36, 0.995, [0.008, 0.024, 0.026, 0.026, 0.022, 0.012], 0.3)], anal=[(0.46, 0.995, [0.008, 0.022, 0.024, 0.024, 0.020, 0.012], 0.3)], pectoral=(0.14, 0.5, 0.045, 0.022)), (0.055, 0.70, 0.0085, '#e0b050'), 'round', (0.02, 0.05), body=0.98, density=0.42)
    for g in range(len(e.parts)):       # it hangs in a slow S
        geo, m, d = e.parts[g]; e.parts[g] = (geo.bend(lambda q: q + np.stack([0 * q[:, 0], 0 * q[:, 0], 0.035 * np.sin(q[:, 0] * 7.5) * np.clip(-q[:, 0] * 2, 0, 1)], 1)), m, d)
    def koi():
        p = Paint('#ffc23a').grade([(0, '#fff2d0'), (0.3, '#ffd873'), (0.65, '#ffb020'), (1, '#f08a10')]); n = fbm(21, 5, 3, 3); p.lay('#fffaf0', ss(n, 0.52, 0.56) * 0.95); p.lay('#f0561a', ss(fbm(33, 4, 3, 3), 0.56, 0.60) * ss(V, 0.35, 0.5)); scales(p, 30, 0.55, 1.1, 0.30, 0.25); face(p, 0.25, 0.06, 0.34); lateral(p, 0.54, 0.50); p.r[:] = 0.2; return p
    b = fish('koi', *outline(0.148, 0.092, 0.024, 0.036, 0.36, 0.88, 0.68), koi, dict(paint={'fin': F('#ffb52a', '#fff3d6')}, dorsal=[(0.38, 0.78, [0.03, 0.115, 0.085, 0.07, 0.06, 0.02], 0.55)], anal=[(0.72, 0.82, [0.03, 0.10, 0.03], 0.55)], pelvic=(0.44, 0.13, 0.055), pectoral=(0.27, 0.22, 0.17, 0.09)), (0.115, 0.66, 0.018, '#3a2a18'), 'fork', (0.20, 0.32), metal=0.15); barbels(b, '#ffd890')


def barbels(it, col='#b8823a'):
    for s in (1, -1):
        for k, l in ((0.0, 0.05), (0.018, 0.035)): it.add(sweep(smooth([v3(-0.016 - k, -0.014, s * 0.018), v3(-0.018 - k, -0.034, s * 0.030), v3(-0.032 - k, -0.014 - l, s * 0.036)], 7), np.linspace(0.0035, 0.0010, 7), 6), M.plain(col, 0.4))
