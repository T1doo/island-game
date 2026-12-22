"""Finds from the later chests. Worn: explorer's helmet, feather crown, shark-tooth necklace, flying goggles (atlas `finds`,
public/models/finds.glb). Kept in the bag only, so they are modelled for their pictures: fins and the eight island keepsakes."""
from lib import *
import mats as M


def _ring(r, y, a, kz=1.10):
    """Points round the head: `a` runs clockwise seen from above, x to the wearer's left, z forwards."""
    return np.stack([np.cos(a) * r, np.zeros_like(a) + y, np.sin(a) * r * kz], 1)


def explorer_hat():
    """Pith helmet with a muslin band. Origin at the rim of the crown, like the captain's hat."""
    it = item('hatExplorer', 'finds', 0.9, 50); n = 64; a = -np.arange(n) * TAU / n; ca, sa = np.cos(a), np.sin(a)
    canvas, lining, hide = M.cloth('#d8c49a', 0.8, 1100, 0.25), M.cloth('#3f5a44', fold=0.3), M.leather('#6b4226', 0.5)
    prof = [(0.1090, -0.004), (0.1085, 0.012), (0.1060, 0.036), (0.1000, 0.060), (0.0890, 0.082), (0.0720, 0.099), (0.0480, 0.110), (0.0200, 0.1145)]
    ys, rs = [p[1] for p in prof], [p[0] for p in prof]; rad = lambda y: np.interp(y, ys, rs)
    # crown: a tall dome, a little longer than wide, with a low ridge from front to back
    cr = [_ring(r, y, a) + np.stack([0 * a, 0.004 * np.exp(-(ca * r / 0.022) ** 2) * (y > 0.07), 0 * a], 1) for r, y in prof]
    it.add(grid(cr, cap1=True), canvas); it.add(grid([q * (0.965, 1, 0.965) - v3(0, 0.002, 0) for q in cr][::-1], cap0=True), lining)
    for k in range(6):          # the seams between its six panels
        i = (k * n // 6 + n // 12) % n; it.add(sweep(np.array([q[i] * (1.001, 1, 1.001) for q in cr[1:]]), 0.0011, 5), M.cloth('#b9a476', 0.8, 1100, 0.2), None, 0.7)
    # brim: slopes down all round, longest over the neck
    back, side = 0.5 - 0.5 * sa, ca ** 2; w = 0.050 + 0.030 * back - 0.008 * side; drop = 0.030 + 0.012 * back; m = 10; up, dn = [], []
    for j in range(m + 1):
        t = j / m; r = 0.1085 + w * t; q = np.stack([ca * r, -0.004 - drop * t ** 1.35, sa * r * 1.10], 1); up.append(q); dn.append(q - v3(0, 0.0030 * (1 - 0.5 * t), 0))
    it.add(grid(up[::-1]), canvas); it.add(grid(dn), lining); it.add(sweep((up[-1] + dn[-1]) / 2, 0.0026, 8, closed=True), hide)
    for j in (3, 6, 8): it.add(sweep(up[j] + v3(0, 0.0004, 0), 0.0006, 4, closed=True), M.cloth('#b9a476', 0.8, 1100, 0.2), None, 0.6)          # rows of stitching
    # the band: three turns of muslin, each lying over the one below
    def band(y0, h, off, tilt, ph):
        rows = []
        for f, o in ((0.0, 0.0004), (0.16, off), (0.5, off * 1.18), (0.84, off), (1.0, 0.0004)):
            y = y0 + h * f + tilt * np.sin(a + ph); r = rad(y) + o + 0.0007 * np.sin(a * 9 + ph * 5) * (o > 0.001); rows.append(np.stack([ca * r, y, sa * r * 1.10], 1))
        it.add(grid(rows), M.cloth('#f0e6cc', 0.85, 1400, 0.7))
    band(0.0005, 0.0150, 0.0034, 0.0014, 0.0); band(0.0105, 0.0150, 0.0048, -0.0020, 1.3); band(0.0215, 0.0125, 0.0034, 0.0014, 2.2)
    # vent on top, under a covered button
    top = T(0, 0.1185, 0); it.add(lathe([(0.0175, -0.002), (0.0175, 0.0015), (0.0120, 0.0052), (0.0, 0.0064)], 24), canvas, top); it.add(sphere(0.0058, 14, 8, 0.6), hide, top @ T(0, 0.0052, 0))
    for k in range(6): t = k * TAU / 6; it.add(sphere(0.0016, 8, 5), M.plain('#2a2a26', 0.5, metal=0.6), top @ T(math.cos(t) * 0.0145, 0.0026, math.sin(t) * 0.0145), 0.6)
    # brass badge on the band: a compass rose round a green stone
    zb = float(rad(0.016)) * 1.10 + 0.0052; B = T(0, 0.0165, zb) @ RX(math.pi / 2 - 0.10); brass = M.gold('#d9a441', 0.24)
    it.add(lathe([(0.0, 0.0), (0.0135, 0.0), (0.0150, 0.0010), (0.0142, 0.0024), (0.0120, 0.0028), (0.0, 0.0028)], 28), brass, B)
    star = [(math.cos(k * TAU / 16 + TAU / 4) * (0.0118 if k % 4 == 0 else 0.0082 if k % 2 == 0 else 0.0040), math.sin(k * TAU / 16 + TAU / 4) * (0.0118 if k % 4 == 0 else 0.0082 if k % 2 == 0 else 0.0040)) for k in range(16)]
    it.add(plate(star, 0.0016, 0.0004, 1), M.gold('#f0c45a', 0.16), B @ T(0, 0.0034, 0) @ RX(-math.pi / 2)); it.add(sphere(1, 12, 8).at(S(0.0034, 0.0034, 0.0022)), M.gem('#0f8a5a'), B @ T(0, 0.0046, 0) @ RX(-math.pi / 2), 1.5)
    # chin strap, worn up over the front of the brim, with its buckle
    def on_brim(th, t, lift=0.0):
        s_, c_ = math.sin(th), math.cos(th); bk = 0.5 - 0.5 * c_; wd = 0.050 + 0.030 * bk - 0.008 * s_ * s_; r = 0.1085 + wd * t; return v3(s_ * r, -0.004 - (0.030 + 0.012 * bk) * t ** 1.35 + lift, c_ * r * 1.10)
    P = np.array([on_brim(th, 0.16 + 0.10 * math.cos(th), 0.0014) for th in np.linspace(-1.75, 1.75, 48)]); it.add(strip(P, 0.0085, 0.0018, (0, 1, 0.3)), hide)
    for s in (-1, 1): e = on_brim(s * 1.75, 0.16, 0.0026); it.add(sphere(0.0042, 12, 7, 0.55), brass, T(*e)); it.add(sphere(0.0015, 8, 5), M.gold('#f0c45a', 0.16), T(*(e + v3(0, 0.0024, 0))), 0.6)
    f0 = on_brim(0.42, 0.16 + 0.10 * math.cos(0.42), 0.0030); f1 = on_brim(0.50, 0.16 + 0.10 * math.cos(0.50), 0.0030); d = norm(f1 - f0); o = norm(np.cross(d, v3(0, 1, 0))); o = o if o[2] > 0 else -o; u_ = norm(np.cross(o, d)); K = basis(d, u_, o, f0)
    it.add(sweep([v3(x, 0, z) for x, z in ((-0.0050, -0.0068), (0.0050, -0.0068), (0.0050, 0.0068), (-0.0050, 0.0068))], 0.0010, 6, closed=True), brass, K); it.add(sweep([v3(0, 0.0004, -0.0068), v3(0, 0.0012, 0.0), v3(0, 0.0004, 0.0068)], 0.0007, 5), brass, K)


def _feather(l, w, curl=0.12, lean=0.0, narrow=0.78, m=22):
    """One feather standing along +Y from the origin, its face to +Z, bending back towards the tip. Returns the blade (both faces) and the shaft."""
    P = smooth([v3(0, 0, 0), v3(lean * 0.25 * l, 0.34 * l, -curl * 0.10 * l), v3(lean * 0.65 * l, 0.70 * l, -curl * 0.50 * l), v3(lean * l, l, -curl * 1.15 * l)], m)
    tan = np.gradient(P, axis=0); tan /= np.linalg.norm(tan, axis=1)[:, None]; side = np.cross(tan, v3(0, 0, 1)); side /= np.linalg.norm(side, axis=1)[:, None]; nrm = np.cross(side, tan)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; u = s / s[-1]; ss = np.clip((u - 0.10) / 0.14, 0, 1); wd = w * (ss * ss * (3 - 2 * ss)) * (1 - u ** 3.4) ** 0.55 * (0.80 + 0.20 * np.sin(u * math.pi))
    es = (-1, -0.5, 0, 0.5, 1); V = np.array([P[i] + side[i] * wd[i] * e * (narrow if e < 0 else 1.0) - nrm[i] * 0.16 * wd[i] * e * e for i in range(m) for e in es])
    f = [(i * 5 + j, i * 5 + j + 1, (i + 1) * 5 + j + 1, (i + 1) * 5 + j) for i in range(m - 1) for j in range(4)]
    src = [[((es[b] + 1) / 2, s[c]) for c, b in ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))] for i in range(m - 1) for j in range(4)]
    uv = [[(es[b] * wd[c], s[c]) for c, b in ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))] for i in range(m - 1) for j in range(4)]
    Vb = np.array([V[i * 5 + j] - nrm[i] * 0.0005 for i in range(m) for j in range(5)])          # the back a hair behind the front: two skins in one place flicker
    blade = Geo(V, f, uv, src) + Geo(Vb, [g[::-1] for g in f], [q[::-1] for q in uv], [q[::-1] for q in src])
    return blade, sweep(P + nrm * 0.0004, np.linspace(0.0015, 0.0004, m), 6)


def feather_crown():
    """A woven band with a ring of macaw feathers, tallest over the brow. Origin at the rim of the crown, like the hats."""
    it = item('featherBand', 'finds', 1.0, 50); q = np.random.default_rng(5); n = 72; th = np.arange(n) * TAU / n
    R, KZ, H = 0.1090, 1.10, 0.024; at = lambda t, y=0.0, off=0.0: v3(math.sin(t) * (R + off), y, math.cos(t) * (R + off) * KZ)
    P = np.array([at(t, H / 2) for t in th]); it.add(strip(P, H, 0.0032, (0, 0, 1), closed=True), M.webbing('#a8322a', '#f2c84b', True, 620))
    for y in (0.0018, H - 0.0018): it.add(sweep(np.array([at(t, y, 0.0012) for t in th]), 0.0014, 6, closed=True), M.rope('#f0e2b8', '#9a7a3c', 300, 2, 0.0005))
    cols = ('#1fb5a8', '#f6efe4', '#f08a2a', '#f6efe4')
    for k in range(64): t = (k + 0.5) * TAU / 64; it.add(sphere(1, 9, 6).at(S(0.0029, 0.0029, 0.0022)), M.plain(cols[k % 4], 0.22), basis(*_out(t), at(t, H / 2, 0.0022)), 0.8)
    # feathers: stuck in behind the band, leaning outwards, every other one a little shorter
    kinds = (('#d3202c', '#ff7a2a', '#6a0f14'), ('#f2b81a', '#ffe58a', '#a8620a'), ('#1f4fb0', '#19b3a6', '#0c1f4a'), ('#18a05a', '#b4e04a', '#0b4a2a'))
    N = 30; quillm = M.plain('#f3e6cf', 0.4)
    for k in range(N):
        t = wrapped_((k + 0.5) / N * TAU * 0.86 - TAU * 0.43); front = math.exp(-(t / 0.95) ** 2); l = (0.070 + 0.092 * front) * (1.0 if k % 2 else 0.84) * q.uniform(0.95, 1.05); wdt = 0.0125 + 0.0075 * front
        blade, shaft = _feather(l, wdt, 0.10 + 0.10 * q.random(), q.uniform(-0.05, 0.05)); x, y, o = _out(t); Fm = basis(x, y, o, at(t, 0.004, -0.0030 if k % 2 else -0.0052)) @ RZ(q.uniform(-0.06, 0.06) + 0.10 * math.sin(t * 2)) @ RX(0.16 + 0.10 * front + (0.05 if k % 2 else 0.0))
        zone = 0 if abs(t) < 0.42 else 1 if abs(t) < 1.05 else 2 if abs(t) < 1.85 else 3; c = kinds[(zone + (k % 2)) % 4]; it.add(blade, M.quill(*c), Fm, 0.85); it.add(shaft, quillm, Fm, 0.6)
    for k in range(N):          # down at their feet
        t = wrapped_((k + 0.5) / N * TAU * 0.86 - TAU * 0.43 + 0.05); blade, shaft = _feather(0.034, 0.0105, 0.5, q.uniform(-0.3, 0.3), 1.0, 10); x, y, o = _out(t); it.add(blade, M.quill('#fbf6ea', '#ffffff', '#d8cfc0'), basis(x, y, o, at(t, H - 0.006, 0.0006)) @ RZ(q.uniform(-0.5, 0.5)) @ RX(0.45), 0.7)
    # tied at the back: a knot, two ends with a bead and a feather each
    kb = at(math.pi, H / 2, 0.004); cord = M.rope('#f0e2b8', '#9a7a3c', 300, 2, 0.0005); it.add(sphere(1, 14, 10).at(S(0.0075, 0.0085, 0.0060)), cord, T(*kb))
    for s in (-1, 1):
        end = smooth([kb, kb + v3(s * 0.010, -0.014, -0.006), kb + v3(s * 0.016, -0.050, -0.010), kb + v3(s * 0.020, -0.085, -0.006)], 16); it.add(sweep(end, 0.0016, 6), cord); it.add(sphere(0.0048, 12, 8), M.plain('#1fb5a8', 0.2), T(*end[-1]))
        blade, shaft = _feather(0.085, 0.014, 0.25, s * 0.1); Fm = T(*(end[-1] + v3(0, -0.004, 0))) @ RY(math.pi) @ RZ(math.pi + s * 0.12); it.add(blade, M.quill(*kinds[0 if s > 0 else 2]), Fm, 0.85); it.add(shaft, quillm, Fm, 0.6)


def wrapped_(t): return (t + math.pi) % TAU - math.pi


def _out(t):
    """Axes of something fixed to the band at angle t (0 = front): x along the band, y up, z outwards."""
    o = norm(v3(math.sin(t), 0, math.cos(t) / 1.10)); x = norm(np.cross(v3(0, 1, 0), o)); return x, v3(0, 1, 0), o


def tooth_necklace():
    """Shark teeth, bone and turquoise on a leather cord. It lies where the shell necklace lies."""
    it = item('toothNecklace', 'finds', 1.7, 50); at = lambda t: (lambda f: v3(math.sin(t) * (0.086 + 0.01 * f), 0.07 - 0.105 * f * f, math.cos(t) * 0.075 + 0.01 + 0.05 * f))(0.5 + 0.5 * math.cos(t))
    P = np.array([at(t) for t in np.arange(110) * TAU / 110]); it.add(sweep(P, 0.0017, 7, closed=True), M.rope('#4a3524', '#221610', 520, 2, 0.0005))
    def frame(t, out=0.0026):
        p = at(t); d = norm(at(t + 0.01) - p); o = norm(v3(math.sin(t) * 0.8, 0.10, 1.0)); x = norm(np.cross(np.cross(o, d), o)); return basis(x, np.cross(o, x), o, p + o * out)
    def tooth(t, h, w, turn=0.0):
        # outline, tip down: serrated flanks, a root with two lobes
        k = 13; right = [(w * 0.5 * (i / k) ** 0.78 + (0.00035 if i % 2 else 0.0) * (i < k - 1), -h + h * 0.86 * (i / k)) for i in range(1, k + 1)]; root = [(w * 0.56, -h * 0.02), (w * 0.50, h * 0.13), (w * 0.30, h * 0.20), (w * 0.12, h * 0.12), (0.0, h * 0.09)]
        half = right + root; poly = [(0.0, -h)] + half + [(-x, y) for x, y in half[-2::-1]]
        g = plate(poly, 0.0046, 0.0019, 3).bend(lambda v: np.stack([v[:, 0], v[:, 1], v[:, 2] * (0.45 + 0.55 * np.clip((v[:, 1] + h) / h, 0, 1)) + 0.0022 * (1 - (v[:, 0] / (w * 0.6)) ** 2)], 1))
        g = g.dye(lambda v: np.where((v[:, 1] > -h * 0.06 - 0.0015 * np.cos(v[:, 0] / w * 9))[:, None], (0.66, 0.58, 0.46), 1.0)); B = frame(t) @ T(0, -0.0052, 0.0006) @ RZ(turn)
        it.add(g, M.plain('#f6f0df', 0.16, 0.00005, 500), B); it.add(drum(0.0031, 0.0070, 0.0010, 16), M.thread('#8f1d24', 1500), B @ T(0, h * 0.20 - 0.0012, 0.0012) @ S(1.2, 1, 0.85)); it.add(torus(0.0030, 0.0008, 14, 6), M.gold('#d9a441', 0.25), frame(t, 0.0010) @ T(0, 0.0005, 0) @ RY(math.pi / 2))
    tooth(0.0, 0.036, 0.024); tooth(0.165, 0.026, 0.017, 0.10); tooth(-0.165, 0.026, 0.017, -0.10); tooth(0.33, 0.020, 0.0135, 0.18); tooth(-0.33, 0.020, 0.0135, -0.18)
    bone, wood, blue = M.plain('#efe6cf', 0.35, 0.0003, 260), M.wood('#5a3018', '#8a5430', 0.3), M.plain('#1fb5a8', 0.2, 0.0002, 180)
    for t0 in (0.0825, 0.2475, 0.42, 0.52, 0.62, 0.72):
        for s in (-1, 1):
            t = s * t0; p = at(t); d = norm(at(t + 0.01) - at(t - 0.01))
            if t0 < 0.3: it.add(lathe([(0.0016, -0.0085), (0.0030, -0.0075), (0.0036, 0.0), (0.0030, 0.0075), (0.0016, 0.0085)], 12), bone, aim(d, p)); [it.add(sphere(1, 10, 7).at(S(0.0030, 0.0022, 0.0030)), wood, aim(d, at(t + e * 0.058))) for e in (-1, 1)]
            else: it.add(sphere(1, 12, 8).at(S(0.0036, 0.0030, 0.0036)), blue if round(t0 * 10) % 2 == 0 else wood, aim(d, p))


def goggles():
    """Flying goggles: round lenses in brass, leather cups and a strap round the head. Origin between the eyes on the bridge of the nose, like the eye patch."""
    from body import skin
    it = item('goggles', 'finds', 2.2, 45); gl = it.child('goggles__lens', mat='lens'); at = np.array([0.0, 0.092, 0.0]); hide, dark, brass = M.leather('#6a4327', 0.5), M.leather('#3a2618', 0.45), M.gold('#c9973a', 0.26)
    face = lambda x, y, off=0.0: skin('Head', (x, y, 0.0), (0, 0, 1), off); ey = 0.0905; n = 40; ph = np.arange(n) * TAU / n; ends = {}
    for s in (-1, 1):
        ex = s * 0.0330; touch = np.array([face(ex + math.cos(p) * 0.0262, ey + math.sin(p) * 0.0238, 0.0006) for p in ph]); zc = float(touch[:, 2].max()) + 0.0105; A = T(ex * 1.03, ey, zc) @ RY(s * 0.20)
        ringp = lambda r, z=0.0: (np.c_[np.cos(ph) * r, np.sin(ph) * r, np.full(n, z), np.ones(n)] @ A.T)[:, :3]; rim = ringp(0.0220)
        mid = (touch * 0.45 + ringp(0.0240, -0.004) * 0.55); it.add(grid([q - at for q in (touch, mid, ringp(0.0236, -0.0012), rim)]), hide); it.add(sweep(touch - at, 0.0016, 6, closed=True), dark)
        it.add(sweep(rim - at, 0.0026, 9, closed=True), brass); it.add(sweep(ringp(0.0196, 0.0012) - at, 0.0010, 6, closed=True), M.gold('#f0c45a', 0.16))
        for k in range(8): p = k * TAU / 8 + 0.39; c = (A @ np.r_[math.cos(p) * 0.0238, math.sin(p) * 0.0238, -0.0030, 1])[:3]; it.add(sphere(0.0011, 7, 5), M.gold('#f0c45a', 0.16), T(*(c - at)), 0.6)
        dome = lambda r: np.c_[np.cos(ph) * 0.0200 * r, np.sin(ph) * 0.0200 * r, np.full(n, 0.0004 + 0.0022 * (1 - r * r)), np.ones(n)] @ A.T
        gl.add(grid([dome(r)[:, :3] - at for r in (1.0, 0.8, 0.55, 0.28, 0.06)], cap1=True), M.plain('#22323c', 0.05))
        ends[s] = ((A @ np.r_[-s * 0.0225, 0.0, -0.0010, 1])[:3], (A @ np.r_[s * 0.0240, 0.0, -0.0040, 1])[:3])
    # over the nose: a short leather bridge with a brass slide
    a0, a1 = ends[1][0], ends[-1][0]; nose = face(0, ey + 0.002, 0.0)[2]; mp = v3(0, ey + 0.0015, max(nose + 0.0042, (a0[2] + a1[2]) / 2 + 0.002)); it.add(strip(smooth([a0, (a0 + mp) / 2 + v3(0, 0.0006, 0.0008), mp, (a1 + mp) / 2 + v3(0, 0.0006, 0.0008), a1], 16) - at, 0.0085, 0.0020, (0, 0, 1)), hide); it.add(rbox(0.0050, 0.0105, 0.0032, 0.0010, 2), brass, T(*(mp - at + v3(0, 0, 0.0008))))
    # strap: from the outer edge of each cup, above the ears and round the back of the head
    th1 = 0.78; th = np.linspace(th1, TAU - th1, 64); dirs = np.stack([np.sin(th), 0 * th, np.cos(th)], 1); up_ = np.clip((np.abs(wrapped_(th)) - th1) / 0.55, 0, 1); y = ey + 0.0005 + 0.0265 * up_ * up_ * (3 - 2 * up_) - 0.010 * np.exp(-(wrapped_(th - math.pi) / 0.9) ** 2)
    low = np.array([np.linalg.norm(skin('Head', (0, h, 0.004), d, 0.0016) - (0, h, 0.004)) for h, d in zip(y, dirs)]); r = low.copy()
    for _ in range(12): r[1:-1] = np.maximum((r[:-2] + 2 * r[1:-1] + r[2:]) / 4, low[1:-1])          # pulled tight, never into the skin
    P = dirs * r[:, None] + np.stack([0 * y, y, 0 * y + 0.004], 1); P = np.vstack([[ends[1][1]], P, [ends[-1][1]]]); it.add(strip(P - at, 0.0150, 0.0018, norm(v3(math.sin(th1), 0, math.cos(th1)))), M.webbing('#4a3524', '#8a6a3c', True, 520))
    for s in (-1, 1): e = ends[s][1]; x, _, o = _out(s * 0.62); it.add(rbox(0.0040, 0.0185, 0.0034, 0.0010, 2), brass, basis(x, v3(0, 1, 0), o, e - at + o * 0.0010))
    bk = P[len(P) // 2] - at; it.add(rbox(0.0200, 0.0180, 0.0030, 0.0010, 2), brass, T(*(bk + v3(0, 0, -0.0016)))); it.add(rbox(0.0140, 0.0120, 0.0034, 0.0008, 2), dark, T(*(bk + v3(0, 0, -0.0018))))


# ---------------------------------------------------------------- kept in the bag: modelled for their pictures only
def _raw(name, col, rough=0.04, glass=True, glow=0.0):
    """A material for pictures only (nothing here is baked): clear glass, or something that shines."""
    key = f'raw_{name}'
    if key in bpy.data.materials: return bpy.data.materials[key]
    m = bpy.data.materials.new(key); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*lin(hexc(col)), 1); b.inputs['Roughness'].default_value = rough
    if glass: b.inputs['Transmission Weight'].default_value = 1.0; b.inputs['IOR'].default_value = 1.46
    if glow: b.inputs['Emission Color'].default_value = (*lin(hexc(col)), 1); b.inputs['Emission Strength'].default_value = glow
    return m


def fins():
    """A pair of swimming fins."""
    it = item('fins', 'none', 1.0, 50); black = M.rubber('#22262b')
    top = lambda x, z: 0.30 * max(0.0, z - 0.10) ** 2 - 0.30 * x * x          # the blade curves up to its tip and is arched across
    wide = lambda z: float(curve([0.0, 0.10, 0.24, 0.36, 0.41], [0.046, 0.055, 0.078, 0.094, 0.088], z))
    for G, c in ((T(-0.105, 0, 0) @ RY(-0.12), '#f2762a'), (T(0.105, 0, 0.03) @ RY(0.12), '#f2762a')):
        col = M.rubber(c); rows = []; ex = np.linspace(-1, 1, 13)
        for z0 in np.linspace(0.0, 0.41, 22):
            w_ = wide(z0); tip = 0.045 * (z0 / 0.41) ** 6; pt = lambda e, h: v3(e * w_, top(e * w_, z0) + h, z0 - tip * (1 - abs(e)) ** 1.2)
            rows.append(np.array([pt(e, 0.0022) for e in ex] + [pt(e, -0.0022) for e in ex[::-1]]))
        it.add(grid(rows, cap0=True, cap1=True), col, G)
        edge = lambda s_, e, z0: v3(s_ * e * wide(z0), top(e * wide(z0), z0) + 0.0020, z0 - 0.045 * (z0 / 0.41) ** 6 * (1 - e) ** 1.2)
        for s in (-1, 1):
            it.add(sweep(np.array([edge(s, 1.0, z) for z in np.linspace(0.0, 0.408, 26)]), np.linspace(0.0085, 0.0042, 26), 9), black, G)
            it.add(sweep(np.array([edge(s, 0.40, z) for z in np.linspace(0.09, 0.350, 20)]), np.linspace(0.0040, 0.0018, 20), 7), black, G)
        it.add(sweep(np.array([edge(1, 0.0, z) for z in np.linspace(0.09, 0.335, 20)]), np.linspace(0.0040, 0.0018, 20), 7), black, G)
        # foot pocket and heel strap
        it.add(sphere(1, 26, 16).at(S(0.050, 0.034, 0.082)), black, G @ T(0, 0.020, 0.035)); it.add(torus(0.033, 0.0075, 28, 8), col, G @ T(0, 0.040, -0.012) @ RX(math.pi / 2 - 0.55)); it.add(sphere(1, 18, 10).at(S(0.029, 0.004, 0.026)), M.plain('#0c0d0f', 0.9), G @ T(0, 0.0445, -0.0125) @ RX(-0.55))
        it.add(strip(smooth([v3(-0.046, 0.026, 0.0), v3(-0.050, 0.034, -0.060), v3(0, 0.040, -0.100), v3(0.050, 0.034, -0.060), v3(0.046, 0.026, 0.0)], 26), 0.017, 0.0040, (-1, 0, 0)), col, G)
        for s in (-1, 1): it.add(rbox(0.006, 0.020, 0.012, 0.002, 2), black, G @ T(s * 0.049, 0.030, -0.030))


def pocket_watch():
    """The lighthouse keeper's watch: gold hunter case, open, on its chain."""
    it = item('keepWatch', 'none', 1.0, 45); g, pale, blue = M.gold('#e2b043', 0.18), M.gold('#f3cf6a', 0.14), M.plain('#1c2c4a', 0.25, metal=0.8); W = T(0, 0.012, 0) @ RX(0.42)          # the dial looks up (+Y) before it is tipped
    it.add(lathe([(0.0, -0.0062), (0.0200, -0.0062), (0.0245, -0.0034), (0.0258, 0.0), (0.0248, 0.0032), (0.0228, 0.0052), (0.0216, 0.0052), (0.0210, 0.0040), (0.0, 0.0040)], 56), g, W)
    it.add(lathe([(0.0, 0.0041), (0.0209, 0.0041)], 48), M.plain('#f8f2e2', 0.3), W); it.add(sweep([v3(math.cos(t) * 0.0186, 0.0043, math.sin(t) * 0.0186) for t in np.arange(60) * TAU / 60], 0.00025, 4, closed=True), M.plain('#20201e', 0.5), W)
    for k in range(60):
        t = k * TAU / 60; big = k % 5 == 0; it.add(rbox(0.0011 if big else 0.0004, 0.0004, 0.0036 if big else 0.0014, 0, 1), M.plain('#20201e', 0.5), W @ RY(t) @ T(0, 0.0044, 0.0162 if big else 0.0176), 0.6)
    it.add(lathe([(0.0044, 0.00425), (0.0050, 0.00425)], 24), M.plain('#20201e', 0.5), W @ T(0, 0, 0.0095)); it.add(rbox(0.0004, 0.0004, 0.0042, 0, 1), blue, W @ T(0, 0.0046, 0.0095) @ RY(2.2) @ T(0, 0, 0.0016))
    it.add(rbox(0.0016, 0.0005, 0.0120, 0.0002, 1), blue, W @ RY(-1.05) @ T(0, 0.0048, 0.0052)); it.add(rbox(0.0011, 0.0005, 0.0172, 0.0002, 1), blue, W @ RY(0.35) @ T(0, 0.0053, 0.0078)); it.add(sphere(0.0013, 10, 6), pale, W @ T(0, 0.0052, 0))
    # stem, crown and bow at twelve; the lid stands open on its hinge at nine
    it.add(drum(0.0030, 0.0050, 0.0008, 14), g, W @ T(0, 0, -0.0280) @ RX(math.pi / 2)); it.add(lathe([(0.0, 0.0), (0.0040, 0.0), (0.0046, 0.0012), (0.0046, 0.0040), (0.0036, 0.0052), (0.0, 0.0052)], 16, wobble=lambda q, k: 1 + 0.06 * math.cos(q * 16)), pale, W @ T(0, 0, -0.0305) @ RX(-math.pi / 2)); it.add(torus(0.0070, 0.0012, 26, 8), g, W @ T(0, 0, -0.0415) @ RX(math.pi / 2))
    L = W @ T(0.0262, 0.0030, 0) @ RZ(-1.95) @ T(0.0262, 0, 0); it.add(lathe([(0.0, 0.0), (0.0226, 0.0), (0.0250, 0.0012), (0.0240, 0.0030), (0.0170, 0.0052), (0.0, 0.0062)], 56), g, L)
    it.add(lathe([(0.0, -0.0003), (0.0216, -0.0003)], 48), pale, L)
    for r in (0.0195, 0.0130, 0.0065): it.add(sweep([v3(math.cos(t) * r, 0.0036 + (0.0195 - r) * 0.16, math.sin(t) * r) for t in np.arange(48) * TAU / 48], 0.0005, 5, closed=True), pale, L)
    it.add(drum(0.0016, 0.0090, 0.0004, 10), g, W @ T(0.0262, 0.0030, 0) @ RX(math.pi / 2))
    C = smooth([(W @ np.r_[0, 0, -0.0485, 1])[:3], v3(0.004, 0.006, -0.062), v3(0.030, 0.0015, -0.070), v3(0.055, 0.0015, -0.048), v3(0.072, 0.0015, -0.014), v3(0.066, 0.0015, 0.022), v3(0.085, 0.0015, 0.045)], 34)
    for i in range(33): d = norm(C[i + 1] - C[i]); it.add(torus(0.0029, 0.0007, 14, 6), g, aim(d, (C[i] + C[i + 1]) / 2) @ RY(i % 2 * math.pi / 2) @ RX(math.pi / 2), 0.6)
    it.add(drum(0.0014, 0.0200, 0.0005, 10), g, T(*C[-1]) @ RZ(math.pi / 2) @ RY(0.5))


def ships_log():
    """The log of the old merchantman: leather boards, brass corners, an anchor on the cover."""
    it = item('keepLog', 'none', 1.0, 40); hide, brass = M.leather('#5a2f1c', 0.5), M.gold('#d9a441', 0.24); w, h, d = 0.150, 0.036, 0.210
    for s in (-1, 1): it.add(rbox(w, 0.0045, d, 0.0016, 2), hide, T(0, s * (h / 2 - 0.00225), 0))
    it.add(rbox(0.0070, h, d, 0.0030, 3), hide, T(-w / 2 + 0.0015, 0, 0)); it.add(rbox(w - 0.012, h - 0.009, d - 0.012, 0.0006, 1), M.plain('#eadbb6', 0.85, 0.0005, 1400), T(0.003, 0, 0))
    for z in (-0.070, -0.024, 0.024, 0.070): it.add(rbox(0.0090, h + 0.0016, 0.0052, 0.0022, 2), hide, T(-w / 2 + 0.0015, 0, z))
    for sx in (-1, 1):
        for sz in (-1, 1): it.add(plate([(0, 0), (0.030, 0), (0.030, 0.006), (0.006, 0.030), (0, 0.030)], 0.0016, 0.0005, 1), brass, T(sx * (w / 2 + 0.0006), h / 2 + 0.0002, sz * (d / 2 + 0.0006)) @ RX(math.pi / 2) @ S(-sx, -sz, 1)); it.add(sphere(0.0018, 8, 5, 0.6), brass, T(sx * (w / 2 - 0.008), h / 2 + 0.0008, sz * (d / 2 - 0.008)))
    # anchor, pressed into the cover in gold
    A = T(0.004, h / 2 + 0.0008, 0.006) @ RX(-math.pi / 2); it.add(sweep([v3(0, -0.034, 0), v3(0, 0.030, 0)], 0.0019, 8), brass, A); it.add(torus(0.0062, 0.0015, 20, 6), brass, A @ T(0, 0.0375, 0)); it.add(sweep([v3(-0.018, 0.020, 0), v3(0.018, 0.020, 0)], 0.0016, 8), brass, A)
    arc = [v3(math.sin(t) * 0.028, -0.008 - math.cos(t) * 0.027, 0) for t in np.linspace(-1.25, 1.25, 22)]; it.add(sweep(arc, 0.0019, 8), brass, A)
    for s in (-1, 1): e = arc[-1] * (s, 1, 1); it.add(plate([(0.0, 0.009), (-0.0065, -0.004), (0.0065, -0.004)], 0.0026, 0.0006, 1), brass, A @ T(*e) @ RZ(-s * 0.95))
    it.add(sweep([v3(x, 0, z) for x, z in ((-0.058, -0.088), (0.058, -0.088), (0.058, 0.088), (-0.058, 0.088))], 0.0008, 5, closed=True), brass, T(0.004, h / 2 + 0.0004, 0))
    # strap round the fore-edge with a clasp, a ribbon between the pages
    S_ = [v3(0.020, h / 2 + 0.0012, 0.0), v3(w / 2 - 0.004, h / 2 + 0.0014, 0), v3(w / 2 + 0.0030, h / 2 - 0.004, 0), v3(w / 2 + 0.0030, -h / 2 + 0.004, 0), v3(w / 2 - 0.004, -h / 2 - 0.0014, 0), v3(0.020, -h / 2 - 0.0012, 0)]
    it.add(strip(smooth(S_, 30), 0.024, 0.0022, (0, 1, 0)), M.leather('#3a2014', 0.5)); it.add(rbox(0.018, 0.0030, 0.030, 0.0010, 2), brass, T(0.040, h / 2 + 0.0030, 0)); it.add(sphere(0.0032, 10, 6, 0.6), M.gold('#f3cf6a', 0.14), T(0.040, h / 2 + 0.0046, 0))
    R = smooth([v3(-0.02, 0.004, d / 2 - 0.008), v3(-0.018, 0.003, d / 2 + 0.018), v3(-0.012, -0.012, d / 2 + 0.040), v3(-0.016, -0.0165, d / 2 + 0.062)], 14); it.add(strip(R, 0.0085, 0.0006, (0, 1, 0)), M.cloth('#b5232b', 0.6, 1600, 0.2))


def ship_in_bottle():
    """A three-master in a bottle, on its stand."""
    it = item('keepBottle', 'none', 1.0, 40); B = RZ(math.pi / 2); glass = _raw('bottle', '#f2fff9'); wood = M.wood('#5a3018', '#8a5430', 0.35)
    out_ = [(q[0], q[1]) for q in smooth([v3(x, y, 0) for x, y in ((0.0370, 0.0120), (0.0370, 0.0600), (0.0370, 0.1000), (0.0335, 0.1230), (0.0215, 0.1430), (0.0128, 0.1600), (0.0125, 0.1900))], 40)]; prof = [(0.0, 0.0030), (0.0200, 0.0014), (0.0315, 0.0), (0.0355, 0.0030)] + out_ + [(0.0146, 0.1920), (0.0146, 0.1980), (0.0125, 0.2000), (0.0112, 0.2000)] + [(max(0.0112, r - 0.0012), y) for r, y in out_[::-1]] + [(0.0340, 0.0045), (0.0310, 0.0020), (0.0200, 0.0030), (0.0, 0.0044)]
    it.add(lathe(prof, 48), glass, B); it.add(lathe([(0.0, 0.0), (0.0100, 0.0), (0.0108, 0.0040), (0.0112, 0.0250), (0.0, 0.0250)], 20), M.cork(), B @ T(0, 0.186, 0))
    it.add(sweep([v3(-0.1915 + 0.0, math.cos(t) * 0.0150, math.sin(t) * 0.0150) for t in np.arange(24) * TAU / 24], 0.0011, 5, closed=True), M.rope('#d8c08c', '#8c6c3c', 300, 2, 0.0004))
    # the sea and the ship, all inside the belly
    it.add(sphere(1, 28, 10).at(S(0.044, 0.0050, 0.0255)), M.plain('#2a7ab0', 0.25, 0.0012, 120), T(-0.060, -0.0215, 0))
    Z = T(-0.058, -0.0195, 0) @ S(1.22); X = np.linspace(-0.030, 0.030, 15); half = lambda x: 0.0078 * (1 - (x / 0.0325) ** 2) ** 0.6; sheer = lambda x: 0.0030 * (x / 0.030) ** 2
    rows = [np.array([v3(x, f * (0.0085 + sheer(x)), s * half(x) * (0.35 + 0.65 * f ** 0.6)) for f, s in ((1, -1), (0.45, -1), (0.0, -0.3), (0.0, 0.3), (0.45, 1), (1, 1))]) for x in X]
    it.add(grid(rows, cap0=True, cap1=True), M.wood('#4a2a16', '#6f4424', 0.4), Z)
    for s in (-1, 1): it.add(sweep(np.array([v3(x, 0.0085 + sheer(x), s * half(x)) for x in X]), 0.0006, 5), M.gold('#d9a441', 0.24), Z); it.add(sweep(np.array([v3(x, 0.0056 + sheer(x) * 0.7, s * (half(x) * 0.86 + 0.0003)) for x in X[1:-1]]), 0.0005, 5), M.plain('#f0e2c0', 0.5), Z)
    canvas = M.cloth('#fbf4e2', 0.8, 2400, 0.2)
    for x, hm in ((-0.0180, 0.034), (0.0, 0.039), (0.0170, 0.035)):
        it.add(sweep([v3(x, 0.006, 0), v3(x, 0.006 + hm, 0)], [0.0008, 0.0004], 7), wood, Z); Y = Z @ T(x, 0, 0) @ RY(0.95)
        for y0, hs, ws in ((0.0110, 0.0108, 0.0170), (0.0228, 0.0088, 0.0138), (0.0325, 0.0062, 0.0098)):
            if y0 + hs > 0.006 + hm: continue
            row = lambda j, back: np.array([v3(0.0009 + 0.0042 * math.sin(math.pi * (0.12 + 0.76 * j / 6)) * math.sin(math.pi * (0.10 + 0.80 * i / 8)) - back, y0 + hs * j / 6, ws * (i / 8 - 0.5) * (1.0 - 0.14 * j / 6)) for i in range(9)])
            front = grid([row(j, 0.0) for j in range(7)], closed_u=False); rear = grid([row(j, 0.0002) for j in range(7)], closed_u=False).flip(); it.add(front, canvas, Y); it.add(rear, canvas, Y); it.add(sweep([v3(0.0004, y0 + hs, -ws * 0.48), v3(0.0004, y0 + hs, ws * 0.48)], 0.00045, 5), wood, Y)
        it.add(plate([(0, 0), (0.0070, 0.0016), (0, 0.0034)], 0.0004, 0.0001, 1), M.plain('#d4182e', 0.5), Z @ T(x, 0.006 + hm - 0.0030, 0))
    it.add(sweep([v3(0.029, 0.0100, 0), v3(0.041, 0.0150, 0)], [0.0007, 0.0004], 6), wood, Z)
    for a_, b_ in (((0.0, 0.043, 0), (0.0170, 0.039, 0)), ((0.0170, 0.039, 0), (0.041, 0.0150, 0)), ((0.0, 0.043, 0), (-0.0180, 0.038, 0)), ((-0.0180, 0.038, 0), (-0.029, 0.0110, 0))): it.add(sweep([v3(*a_), v3(*b_)], 0.00018, 4), M.plain('#e8d8b0', 0.8), Z)
    # stand: a board and two cradles cut to the bottle
    it.add(rbox(0.150, 0.0080, 0.074, 0.0025, 2), wood, T(-0.075, -0.0560, 0))
    for x in (-0.028, -0.096):
        top = [(math.sin(t) * 0.0372, -math.cos(t) * 0.0372) for t in np.linspace(0.95, -0.95, 12)]; poly = [(-0.030, -0.052), (0.030, -0.052), (0.0325, -0.020)] + top + [(-0.0325, -0.020)]
        it.add(plate(poly, 0.0090, 0.0015, 1), wood, T(x, 0, 0) @ RY(math.pi / 2))
    it.add(rbox(0.050, 0.0012, 0.014, 0.0003, 1), M.gold('#d9a441', 0.24), T(-0.075, -0.0530, 0.0372) @ RX(0.9))


def crystal():
    """Amethyst from the crystal chamber of the cave."""
    it = item('keepCrystal', 'none', 1.0, 20); q = np.random.default_rng(7); deep, pale = _raw('amethyst', '#c48cff', 0.06, True, 0.16), _raw('amethyst_pale', '#ecdcff', 0.06, True, 0.12)
    rock = sphere(1, 30, 16).at(S(0.066, 0.024, 0.050)).bend(lambda v: v + 0.006 * np.stack([np.sin(v[:, 2] * 90 + v[:, 1] * 50), np.cos(v[:, 0] * 70) * 0.6, np.sin(v[:, 0] * 80 + 1)], 1)); it.add(rock, M.plain('#5a524e', 0.9, 0.0025, 70))
    def spike(x, z, h, r, lean, turn, mat):
        prof = [(r * 0.80, -0.012), (r, h * 0.10), (r * 0.96, h * 0.74), (r * 0.42, h * 0.93), (0.0, h)]; it.add(lathe(prof, 6), mat, T(x, 0.014, z) @ RY(turn) @ RZ(lean) @ RY(q.uniform(0, 1)))
    spike(0.0, 0.0, 0.118, 0.0185, 0.04, 0.0, deep); spike(0.022, 0.012, 0.086, 0.0145, -0.34, 0.5, deep); spike(-0.024, 0.006, 0.094, 0.0150, 0.30, -0.3, deep); spike(0.004, -0.022, 0.078, 0.0130, 0.26, 1.4, pale); spike(-0.006, 0.026, 0.064, 0.0120, 0.36, -1.6, pale)
    for k in range(13): a_ = k * 2.4 + 0.4; rr = 0.034 + 0.016 * q.random(); spike(math.cos(a_) * rr, math.sin(a_) * rr * 0.75, q.uniform(0.022, 0.052), q.uniform(0.0055, 0.0095), -0.75 * q.uniform(0.6, 1.0), -a_, deep if k % 3 else pale)


def whistle():
    """The referee's whistle, in gold, on its cord."""
    it = item('keepWhistle', 'none', 1.0, 45); g, pale = M.gold('#e2b043', 0.16), M.gold('#f3cf6a', 0.12); W = T(0, 0.0125, 0)
    it.add(drum(0.0120, 0.0190, 0.0030, 36, 3), g, W @ RX(math.pi / 2)); it.add(rbox(0.0400, 0.0090, 0.0180, 0.0028, 3, taper=lambda p: p * v3(1, 0.85 - 0.15 * max(-1.0, min(1.0, p[0] / 0.02)), 1 - 0.12 * max(0.0, min(1.0, p[0] / 0.02)))), g, W @ T(0.0235, 0.0068, 0))
    it.add(rbox(0.0090, 0.0030, 0.0125, 0.0008, 1), M.plain('#1a1410', 0.8), W @ T(0.0085, 0.0108, 0)); it.add(sphere(0.0042, 12, 8), M.cork(), W @ T(0.0040, 0.0060, 0)); it.add(rbox(0.0030, 0.0046, 0.0140, 0.0010, 2), M.plain('#1a1410', 0.8), W @ T(0.0438, 0.0062, 0))
    for s in (-1, 1): it.add(lathe([(0.0, 0.0), (0.0086, 0.0), (0.0096, 0.0008), (0.0, 0.0016)], 28), pale, W @ T(0, 0, s * 0.0095) @ RX(s * math.pi / 2))
    it.add(torus(0.0050, 0.0012, 20, 7), g, W @ T(-0.0158, 0.0, 0)); it.add(torus(0.0062, 0.0009, 22, 6), pale, W @ T(-0.0245, -0.002, 0) @ RX(math.pi / 2 - 0.2))
    C = smooth([v3(-0.030, 0.0035, 0.0), v3(-0.060, 0.0030, 0.020), v3(-0.085, 0.0030, 0.060), v3(-0.050, 0.0030, 0.095), v3(0.010, 0.0030, 0.080), v3(0.040, 0.0030, 0.045), v3(0.020, 0.0030, 0.028), v3(-0.020, 0.0030, 0.040), v3(-0.045, 0.0030, 0.020), v3(-0.031, 0.0035, -0.002)], 90)
    it.add(sweep(C, 0.0021, 8), M.rope('#f4f0e6', '#c4152c', 180, 3, 0.0006))


def hand_bell():
    """The miller's brass hand bell."""
    it = item('keepBell', 'none', 1.0, 45); brass = M.gold('#c98f2a', 0.22); G = T(0, 0.046, 0) @ RZ(0.42) @ T(0, -0.02, 0)
    prof = [(0.0, 0.0630), (0.0100, 0.0630), (0.0140, 0.0590), (0.0175, 0.0460), (0.0230, 0.0230), (0.0320, 0.0080), (0.0395, 0.0010), (0.0412, -0.0015), (0.0400, -0.0030), (0.0330, 0.0030), (0.0225, 0.0170), (0.0160, 0.0440), (0.0, 0.0570)]
    it.add(lathe([(max(0.0, q[0]), q[1]) for q in smooth([v3(x, y, 0) for x, y in prof[::-1]], 70)], 64), brass, G)
    for r, y in ((0.0385, 0.0030), (0.0300, 0.0115), (0.0180, 0.0440)): it.add(sweep([v3(math.cos(t) * r, y, math.sin(t) * r) for t in np.arange(56) * TAU / 56], 0.0009, 5, closed=True), M.gold('#e8b850', 0.18), G)
    it.add(lathe([(0.0, 0.0625), (0.0085, 0.0625), (0.0095, 0.0660), (0.0070, 0.0700), (0.0060, 0.0720)], 24), brass, G)
    it.add(lathe([(max(0.0, q[0]), q[1]) for q in smooth([v3(x, y, 0) for x, y in ((0.0058, 0.0715), (0.0092, 0.0780), (0.0105, 0.0900), (0.0085, 0.1030), (0.0078, 0.1120), (0.0112, 0.1240), (0.0100, 0.1340), (0.0050, 0.1395), (0.0, 0.1405))], 44)], 40), M.wood('#4a2412', '#8a4a22', 0.3, 1), G); it.add(lathe([(0.0080, 0.1090), (0.0090, 0.1100), (0.0090, 0.1130), (0.0080, 0.1140)], 24), brass, G)
    it.add(sweep([v3(0, 0.055, 0), v3(0.004, 0.020, 0), v3(0.007, 0.003, 0)], 0.0013, 6), M.forged(), G); it.add(sphere(0.0068, 16, 10), M.forged(), G @ T(0.0078, -0.0015, 0))


def ladle():
    """The cook's golden ladle from the restaurant."""
    it = item('keepLadle', 'none', 1.0, 45); g, pale = M.gold('#e2b043', 0.14), M.gold('#f3cf6a', 0.10); G = T(0, 0.030, 0) @ RZ(-0.5)
    it.add(lathe([(0.0, -0.0250), (0.0160, -0.0215), (0.0270, -0.0105), (0.0305, 0.0), (0.0312, 0.0012), (0.0298, 0.0016), (0.0262, -0.0100), (0.0150, -0.0198), (0.0, -0.0228)], 48), g, G)
    H = smooth([v3(0.0290, -0.0010, 0), v3(0.0420, 0.0100, 0), v3(0.0520, 0.0500, 0), v3(0.0560, 0.1150, 0), v3(0.0540, 0.1800, 0), v3(0.0470, 0.2180, 0)], 40); wdt = 0.0036 + 0.0012 * np.sin(np.linspace(0, 1, 40) * math.pi) ** 0.5 + 0.0040 * np.linspace(0, 1, 40) ** 5
    it.add(sweep(H, wdt, 12, squash=(0.62, 1.0), up=(0, 0, 1)), g, G); e = H[-1]; it.add(sweep([e + v3(math.cos(t) * 0.0075 - 0.004, math.sin(t) * 0.0075 + 0.006, 0) for t in np.arange(24) * TAU / 24], 0.0018, 7, closed=True), g, G); it.add(sphere(1, 12, 8).at(S(0.0042, 0.0042, 0.0030)), M.gem('#c4152c'), G @ T(*(H[-6] + v3(0, 0, 0.0036))), 1.5)
    for k in (8, 12, 16): it.add(sweep([H[k] + v3(0, 0, z) for z in (-0.0030, 0.0030)], 0.0019, 6), pale, G)


def spyglass():
    """A brass spyglass from the watchtower, drawn out."""
    it = item('keepSpyglass', 'none', 1.0, 45); brass, pale = M.gold('#c9973a', 0.22), M.gold('#f0c45a', 0.15); G = T(0, 0.045, 0) @ RZ(math.pi / 2 - 0.32) @ RY(0.5)
    tube = lambda r, y0, y1: lathe([(r - 0.0012, y0), (r, y0), (r, y1), (r - 0.0012, y1)], 36); ring = lambda r, y, h=0.0050: lathe([(r, y - h / 2), (r + 0.0014, y - h / 2 + 0.0008), (r + 0.0014, y + h / 2 - 0.0008), (r, y + h / 2)], 36)
    it.add(tube(0.0190, 0.0, 0.0950), M.leather('#4a2a18', 0.5), G); it.add(tube(0.0158, 0.0950, 0.1700), brass, G); it.add(tube(0.0128, 0.1700, 0.2350), brass, G)
    for r, y, h in ((0.0195, 0.0035, 0.0070), (0.0195, 0.0915, 0.0070), (0.0162, 0.0975, 0.0050), (0.0162, 0.1665, 0.0050), (0.0132, 0.1725, 0.0050), (0.0195, 0.0300, 0.0030), (0.0195, 0.0660, 0.0030)): it.add(ring(r, y, h), pale if h > 0.004 else brass, G)
    it.add(lathe([(0.0130, 0.2350), (0.0150, 0.2365), (0.0165, 0.2440), (0.0150, 0.2510), (0.0060, 0.2520), (0.0060, 0.2500), (0.0, 0.2500)], 36), brass, G); it.add(lathe([(0.0, 0.0018), (0.0178, 0.0018)], 36), _raw('objective', '#9ad0e8', 0.02, False), G); it.add(lathe([(0.0212, -0.0010), (0.0220, 0.0), (0.0220, 0.0030), (0.0195, 0.0030)], 36), pale, G)


def miners_lamp():
    """A safety lamp left at the mouth of the cave, still burning."""
    it = item('keepLantern', 'none', 1.0, 45); brass, pale, iron = M.gold('#c98f2a', 0.24), M.gold('#e8b850', 0.18), M.forged()
    it.add(lathe([(0.0, 0.0), (0.0330, 0.0), (0.0350, 0.0030), (0.0350, 0.0260), (0.0320, 0.0300), (0.0280, 0.0340), (0.0280, 0.0380), (0.0, 0.0380)], 44), brass); it.add(sweep([v3(math.cos(t) * 0.0352, 0.0145, math.sin(t) * 0.0352) for t in np.arange(44) * TAU / 44], 0.0014, 6, closed=True), pale)
    it.add(lathe([(0.0240, 0.0380), (0.0250, 0.0390), (0.0250, 0.0850), (0.0240, 0.0860), (0.0226, 0.0850), (0.0226, 0.0390)], 40), _raw('lampglass', '#fff2d8', 0.03))
    it.add(sphere(1, 14, 12).at(S(0.0055, 0.0120, 0.0055)), _raw('flame', '#ffb23a', 0.4, False, 14.0), T(0, 0.0540, 0)); it.add(sphere(1, 10, 8).at(S(0.0026, 0.0060, 0.0026)), _raw('flame_core', '#fff6c8', 0.4, False, 30.0), T(0, 0.0510, 0)); it.add(drum(0.0040, 0.0080, 0.0010, 12), brass, T(0, 0.0410, 0))
    for k in range(5): t = k * TAU / 5 + 0.3; it.add(sweep([v3(math.cos(t) * 0.0290, 0.0360, math.sin(t) * 0.0290), v3(math.cos(t) * 0.0290, 0.0890, math.sin(t) * 0.0290)], 0.0014, 6), brass)
    it.add(lathe([(0.0300, 0.0850), (0.0312, 0.0870), (0.0300, 0.0900), (0.0235, 0.0900)], 40), pale)
    # the gauze chimney: fine wire, drawn as rings and uprights
    for y in np.linspace(0.0915, 0.1500, 14): it.add(sweep([v3(math.cos(t) * 0.0215, y, math.sin(t) * 0.0215) for t in np.arange(32) * TAU / 32], 0.00045, 4, closed=True), iron, None, 0.5)
    for k in range(28): t = k * TAU / 28; it.add(sweep([v3(math.cos(t) * 0.0215, 0.0900, math.sin(t) * 0.0215), v3(math.cos(t) * 0.0215, 0.1510, math.sin(t) * 0.0215)], 0.00045, 4), iron, None, 0.5)
    it.add(lathe([(0.0205, 0.0900), (0.0205, 0.1510)], 32), M.plain('#3a3020', 0.8))
    it.add(lathe([(0.0225, 0.1500), (0.0265, 0.1515), (0.0270, 0.1560), (0.0190, 0.1640), (0.0080, 0.1690), (0.0, 0.1700)], 40), brass); it.add(torus(0.0130, 0.0016, 28, 8), iron, T(0, 0.1810, 0)); it.add(drum(0.0030, 0.0060, 0.0008, 10), brass, T(0, 0.1700, 0))
    it.add(rbox(0.0200, 0.0110, 0.0016, 0.0004, 1), pale, T(0, 0.0200, 0.0352))


def build():
    explorer_hat(); feather_crown(); tooth_necklace(); goggles()
    fins(); pocket_watch(); ships_log(); ship_in_bottle(); crystal(); whistle(); hand_bell(); ladle(); spyglass(); miners_lamp()
