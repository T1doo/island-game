"""Finds that are worn, and what lies in a chest: hat, crown, garland, necklace, sunglasses, flower, coins."""
from lib import *
import mats as M
from food import flower_petal, hibiscus, leaf_blade


def pirate_hat():
    """Captain's three-cornered hat. Origin at the rim of the crown."""
    it = item('hatPirate', 'gear', 0.85, 50); n = 60; a = -np.arange(n) * TAU / n; th = -a; cr = []
    for r, y in ((0.1075, -0.012), (0.1085, 0.012), (0.106, 0.045), (0.099, 0.072), (0.083, 0.092), (0.055, 0.102), (0.02, 0.1045)): cr.append(np.stack([np.cos(a) * r, np.full(n, y) - 0.006 * np.exp(-((np.cos(a) * r) / 0.03) ** 2) * (y > 0.08), np.sin(a) * r * 1.08], 1))
    it.add(grid(cr, cap1=True), M.felt()); it.add(grid([r * (0.965, 1, 0.965) - v3(0, 0.002, 0) for r in cr][::-1], cap0=True), M.cloth('#5a2430', fold=0.4)); it.add(sweep([v3(math.cos(t) * 0.1095, 0.017, math.sin(t) * 0.1095 * 1.08) for t in np.arange(n) * TAU / n], 1.0, closed=True, shape=[(0.002, -0.012), (0.002, 0.012), (-0.002, 0.012), (-0.002, -0.012)], up=(1, 0, 0)), M.webbing('#7d1f2a', '#e2b33c', False))
    # brim: three sides turned up against the crown, corners at the front and to both sides behind
    ang = np.arctan2(np.cos(th), np.sin(th)); fold = (0.5 - 0.5 * np.cos(3 * ang)) ** 0.8; m = 12; w = 0.125; up, dn, edge = [], [], None
    for j in range(m + 1):
        t = j / m; r = 0.105 + w * (t * (1 - 0.86 * fold) + 0.10 * fold * math.sin(t * math.pi)); y = w * 0.92 * fold * t ** 1.25 + 0.016 * t * t * (1 - fold) + 0.003 * np.sin(5 * ang + 1) * t; q = np.stack([np.cos(a) * r, y - 0.010, np.sin(a) * r * 1.08], 1); up.append(q); edge = q
        dn.append(q + np.stack([np.cos(a) * 0.0026 * fold, -0.0032 * (1 - 0.6 * fold), np.sin(a) * 0.0026 * fold], 1))
    it.add(grid(up[::-1]), M.felt('#2b2d36')); it.add(grid(dn), M.felt()); it.add(sweep((up[-1] + dn[-1]) / 2, 0.0050, 9, closed=True), M.rope('#f0c050', '#8a5a18', 150, 3, 0.0014)); it.add(sweep(dn[-2] * 0.45 + dn[-3] * 0.55 + (dn[-2] - up[-2]) * 0.5, 0.0017, 6, closed=True), M.gold())
    # skull and crossbones on the turned-up front left, a rosette with a button, a plume
    def badge(M4, k=1.0):
        bone = M.plain('#f2ead6', 0.45, 0.0005, 400); it.add(sphere(1, 22, 14).at(S(0.0165 * k, 0.0155 * k, 0.0095 * k)), bone, M4 @ T(0, 0.010 * k, 0)); it.add(rbox(0.0175 * k, 0.0125 * k, 0.0105 * k, 0.004 * k, 2), bone, M4 @ T(0, -0.0055 * k, 0.0015 * k))
        for s in (-1, 1): it.add(sphere(1, 12, 8).at(S(0.0046 * k, 0.0050 * k, 0.003 * k)), M.plain('#191517', 0.6), M4 @ T(s * 0.0064 * k, 0.0075 * k, 0.0082 * k)); g = [v3(-0.030, -0.021, 0), v3(0.030, 0.012, 0)]; it.add(sweep([p * k * (s, 1, 1) for p in g], 0.0030 * k, 9), bone, M4 @ T(0, -0.004 * k, -0.003 * k))
        for sx in (-1, 1):
            for x, y in ((-0.031, -0.024), (-0.0335, -0.018), (0.031, 0.0095), (0.0330, 0.0155)): it.add(sphere(0.0043 * k, 10, 7), bone, M4 @ T(sx * x * k, (y - 0.004) * k, -0.003 * k))
        it.add(sphere(1, 6, 5).at(S(0.0016 * k, 0.0022 * k, 0.002 * k)), M.plain('#191517', 0.6), M4 @ T(0, 0.0015 * k, 0.0093 * k))
        for x in (-0.0055, -0.0018, 0.0018, 0.0055): it.add(rbox(0.0009 * k, 0.0062 * k, 0.0012 * k, 0, 1), M.plain('#191517', 0.6), M4 @ T(x * k, -0.0090 * k, 0.0064 * k))
    def on_brim(t, j, off):
        i = int(np.argmin(np.hypot(edge[:, 0] - math.sin(t) * 0.13, edge[:, 2] - math.cos(t) * 0.14))); up_ = norm(dn[j + 3][i] - dn[j - 3][i]); x = norm(dn[j][i - 1] - dn[j][(i + 1) % n]); o = norm(np.cross(x, up_)); o = o if o @ v3(math.sin(t), 0, math.cos(t)) > 0 else -o; x = norm(np.cross(up_, o)); return basis(x, up_, o, dn[j][i] + o * off)
    badge(on_brim(0.0, 7, 0.0065), 1.45); R4 = on_brim(-1.85, 7, 0.004)
    for ring, r, c in ((12, 0.021, '#7d1f2a'), (10, 0.0135, '#e2b33c')): it.add(lathe([(r * 0.3, 0.004), (r, 0.0015), (r * 0.98, -0.001), (r * 0.3, -0.001)][::-1], ring * 4, wobble=lambda q, k, ring=ring: 1 + 0.05 * math.cos(q * ring)), M.webbing(c, None, False), R4 @ T(0, 0, 0.004 if r < 0.02 else 0.0) @ RX(math.pi / 2))
    it.add(sphere(0.0062, 14, 8, 0.5), M.gold(), R4 @ T(0, 0, 0.007) @ RX(math.pi / 2)); plume(it, R4 @ T(0, 0.004, -0.004) @ RZ(0.1), '#e23a34', '#ff9a6a', 0.22)


def plume(it, M4, a, b, l, w=0.036):
    """An ostrich plume that arches back over the hat."""
    q = np.random.default_rng(2); P = smooth([v3(0, 0, 0), v3(-0.012, l * 0.40, -0.012), v3(-0.052, l * 0.74, -0.020), v3(-0.115, l * 0.86, -0.032), v3(-0.150, l * 0.72, -0.040)], 40); it.add(sweep(P, np.linspace(0.0018, 0.0006, 40), 6), M.plain('#f7e2c8', 0.5), M4); t, N, B = frames(P)
    for i in range(3, 40):
        for s in (-1, 1):
            k = i / 39; ln = w * (0.35 + 0.65 * math.sin(math.pi * min(1, k * 0.93 + 0.10)) ** 0.7) * q.uniform(0.85, 1.12); d = norm(B[i] * s + t[i] * 0.55 + N[i] * q.uniform(-0.3, 0.3)); c = [P[i], P[i] + d * ln * 0.55 + N[i] * 0.003, P[i] + d * ln + t[i] * 0.006 - v3(0, 0.010, 0) * k]; pts = smooth(c, 6); m = M.quill(a, b, '#8a1420'); wd = np.array([0.0020, 0.0052, 0.0060, 0.0056, 0.0042, 0.0008]); side = norm(np.cross(d, N[i])); 
            f = [(j * 2, j * 2 + 1, j * 2 + 3, j * 2 + 2) for j in range(5)]; V = np.array([pts[j] + side * wd[j] * e for j in range(6) for e in (-1, 1)]); src = [[(0, j / 5 * ln), (1, j / 5 * ln), (1, (j + 1) / 5 * ln), (0, (j + 1) / 5 * ln)] for j in range(5)]; uv = [[(V[z] @ side, V[z] @ d) for z in g] for g in f]
            it.add(Geo(V, f, uv, src) + Geo(V, [g[::-1] for g in f], [u[::-1] for u in uv], [u[::-1] for u in src]), m, M4, 0.8)


def crown():
    it = item('crown', 'gear', 1.15); r = 0.088; n = 72; a = -np.arange(n) * TAU / n; it.add(lathe([(r * 0.965, 0.0), (r * 0.975, 0.002), (r, 0.044), (r * 0.985, 0.046), (r * 0.962, 0.044), (r * 0.940, 0.002), (r * 0.965, 0.0)], n), M.gold())
    for y, k in ((0.0025, 0.975), (0.0445, 1.0)):
        it.add(sweep([v3(math.cos(t) * r * k, y, math.sin(t) * r * k) for t in np.arange(n) * TAU / n], 0.0046, 10, closed=True), M.gold()); 
        for i in range(40): t = i * TAU / 40; it.add(sphere(0.0025, 6, 4), M.gold(), T(math.cos(t) * (r * k + 0.0042), y, math.sin(t) * (r * k + 0.0042)), 0.6)
    # points: tall fleurs and short pearls by turns, bent to the ring
    fleur = [(0.0165, 0.0), (0.0125, 0.010), (0.0085, 0.018), (0.0135, 0.0225), (0.0205, 0.0215), (0.0235, 0.0275), (0.0205, 0.0345), (0.0140, 0.0350), (0.0085, 0.0315), (0.0100, 0.0420), (0.0060, 0.0545), (0.0, 0.0640)]; fleur = fleur + [(-x, y) for x, y in fleur[-2::-1]]
    bend = lambda p: np.stack([np.sin(p[:, 0] / r) * (r + p[:, 2]), p[:, 1] + 0.044, np.cos(p[:, 0] / r) * (r + p[:, 2])], 1); lean = lambda p: p * 1.0 + np.stack([0 * p[:, 0], 0 * p[:, 0], 0.10 * np.clip(p[:, 1], 0, 1)], 1)
    for k in range(6):
        t = k * TAU / 6; it.add(plate(fleur, 0.0050, 0.0018).bend(lean).bend(bend), M.gold(), RY(t)); it.add(sphere(0.0058, 14, 10), M.plain('#f6efe4', 0.12), RY(t) @ T(0, 0.113, r + 0.0075)); g = RY(t) @ T(0, 0.071, r + 0.0058) @ RX(-0.1); stone(it, g, 0.0062, 0.0074, '#c4152c' if k % 2 == 0 else '#1550b8')
        for sx in (-1, 1): it.add(sphere(0.0026, 8, 6), M.gold(), RY(t + sx * 0.0235 / r) @ T(0, 0.072, r + 0.0035), 0.7)
        it.add(plate([(0.0095, 0.0), (0.0050, 0.014), (0.0, 0.0205), (-0.0050, 0.014), (-0.0095, 0.0)], 0.0045, 0.0016).bend(bend), M.gold(), RY(t + TAU / 12)); it.add(sphere(0.0046, 12, 8), M.plain('#f6efe4', 0.12), RY(t + TAU / 12) @ T(0, 0.0685, r + 0.002)); 
        stone(it, RY(t) @ T(0, 0.0235, r * 0.99 + 0.001), 0.0105, 0.0125, '#c4152c' if k % 2 else '#0f8a5a'); stone(it, RY(t + TAU / 12) @ T(0, 0.0235, r * 0.99 + 0.001), 0.0070, 0.0070, '#1550b8' if k % 2 else '#e8edf2')
        for sx in (-1, 1): scroll = [v3(sx * (0.0150 + 0.0050 * math.cos(q)) * 1.0, 0.0235 + 0.0085 * math.sin(q) * (1 - q / 14), 0.0) for q in np.linspace(-1.5, 6.5, 16)]; it.add(sweep(scroll, 0.0011, 4).bend(lambda p: bend(p) - v3(0, 0.044, 0) * 1.0 - np.stack([np.sin(p[:, 0] / r), 0 * p[:, 0], np.cos(p[:, 0] / r)], 1) * 0.001), M.gold(), RY(t), 0.6)
    vel = [np.stack([np.cos(a) * r * k, np.full(n, y) + 0.004 * np.cos(6 * a) * w, np.sin(a) * r * k], 1) for k, y, w in ((0.955, 0.030, 0), (0.93, 0.052, 1), (0.74, 0.078, 1), (0.42, 0.090, 0.7), (0.10, 0.092, 0))]; it.add(grid(vel, cap1=True), M.cloth('#8a1426', fold=0.7))


def stone(it, M4, w, h, col):
    """Cut stone in a claw setting, facing +Z."""
    k = 8; ring = lambda r, z: np.array([(math.cos(t + TAU / 16) * w * r, math.sin(t + TAU / 16) * h * r, z) for t in np.arange(k) * TAU / k]); it.add(grid([ring(1.0, 0.0), ring(1.0, w * 0.20), ring(0.62, w * 0.55)], cap1=True), M.gem(col), M4, 1.6); it.add(sweep([v3(math.cos(t) * w * 1.03, math.sin(t) * h * 1.03, 0.0004) for t in np.arange(24) * TAU / 24], w * 0.13, 7, closed=True, up=(0, 0, 1)), M.gold(), M4)
    for q in range(4): t = q * TAU / 4 + TAU / 8; it.add(sphere(w * 0.15, 8, 6), M.gold(), M4 @ T(math.cos(t) * w * 0.98, math.sin(t) * h * 0.98, w * 0.24), 0.7)


def neck_line(t):
    """Round the neck: 0 on the chest, lies on the shoulders, hangs down in front."""
    f = 0.5 + 0.5 * math.cos(t); return v3(math.sin(t) * (0.118 + 0.012 * f), 0.045 - 0.12 * f * f - 0.02 * abs(math.sin(t)), math.cos(t) * 0.092 + 0.012 + 0.055 * f), f


def lei():
    """Garland of frangipani and hibiscus on the shoulders."""
    it = item('lei', 'gear', 1.0, 50); q = np.random.default_rng(8); N = 46
    P = np.array([neck_line(t)[0] for t in np.arange(60) * TAU / 60]); it.add(sweep(P, 0.0042, 7, closed=True), M.leaf('#2f6a34', '#5f9a44'))
    for k in range(N):
        t = (k + 0.5) * TAU / N; p, f = neck_line(t); row = k % 2; out = norm(v3(math.sin(t) * (0.55 if row else 1.15), (1.0 if row else 0.25) - f * 0.42, math.cos(t) * (0.55 if row else 1.15) + 0.5 * f)); tw = q.uniform(0, TAU); side = norm(neck_line(t + 0.05)[0] - p); out = norm(out + side * q.uniform(-0.3, 0.3)); X = norm(np.cross(v3(0.1, 1, 0.05), out)); Z = basis(X, np.cross(out, X), out, p + out * 0.005) @ RZ(tw); big = k % 3 == 0; r = (0.0315 if big else 0.0255) * q.uniform(0.92, 1.08)
        a, b, h = (('#ff4a78', '#ffc0d0', '#a01238') if big else ('#fff6e6', '#ffffff', '#ffb62a') if k % 3 == 1 else ('#ffb3c6', '#fff0f2', '#ffb62a'))
        for j in range(5): it.add(flower_petal(r, r * (0.95 if big else 0.72), 0.8, 5, 5, ruffle=0.0010 if big else 0, seed=j * 2), M.petal(a, b, h), Z @ RZ(j * TAU / 5) @ T(0, 0.0012, 0.0005 * j) @ RX(0.30 if big else 0.34) @ (np.eye(4) if big else RY(0.25)), 0.9)
        if big: it.add(sweep([v3(0, 0, 0), v3(0.001, 0.002, r * 0.8)], [0.0012, 0.0008], 5), M.plain('#ffd23f', 0.6), Z); it.add(sphere(0.0022, 6, 5), M.plain('#ffd23f', 0.6), Z @ T(0.001, 0.002, r * 0.82))
        if k % 2 == 0: it.add(leaf_blade(0.030, 0.012, 0.2, 5, 5), M.leaf(), basis(X, np.cross(out, X), out, p) @ RZ(q.uniform(0, TAU)) @ T(0, 0.006, -0.001) @ RX(0.15), 0.8)


def necklace():
    it = item('necklace', 'gear', 1.6, 50); at = lambda t: (lambda f: v3(math.sin(t) * (0.086 + 0.01 * f), 0.07 - 0.105 * f * f, math.cos(t) * 0.075 + 0.01 + 0.05 * f))(0.5 + 0.5 * math.cos(t)); P = np.array([at(t) for t in np.arange(110) * TAU / 110]); it.add(sweep(P, 0.0019, 7, closed=True), M.rope('#8a5a34', '#4a2c18', 420, 3, 0.0006))
    cow = lambda p: np.stack([p[:, 0], p[:, 1], p[:, 2] - 0.0014 * np.exp(-(p[:, 0] / 0.0012) ** 2) * (p[:, 2] > 0)], 1)
    for i, t in enumerate(np.array([0.27, 0.46, 0.65, 0.84, 1.03]).repeat(2) * np.tile([1, -1], 5)):
        p = at(t); d = norm(at(t + 0.01) - p); o = norm(v3(math.sin(t) * 0.8, 0.10, 1.0)); x = norm(np.cross(np.cross(o, d), o)); B = basis(np.cross(d, o), d, o, p + o * 0.0024) if False else basis(x, np.cross(o, x), o, p + o * 0.0026); g = sphere(1, 18, 12).at(S(0.0060, 0.0090, 0.0044)).bend(cow); it.add(g.dye(lambda v: np.where(((np.abs(v[:, 0]) < 0.0011) & (v[:, 2] > 0.001))[:, None], (0.42, 0.26, 0.20), 1.0)), M.shell_('#fbf1dc', '#e0b98a', 5), B)
        for e in (-1, 1): it.add(sphere(0.0027, 9, 7), M.wood('#6a3a1e', '#a8683a', 0.3), T(*at(t + e * 0.075)) , 0.8)
    # conch: a spiral that opens downwards
    p = at(0) + v3(0, -0.020, 0.008); C = T(*p) @ RX(0.12); turns = 3.6; m = 74; pts, rad = [], []
    for k in range(m): u = k / (m - 1); an = u * TAU * turns; rr = 0.0008 + 0.0088 * u ** 1.6; pts.append(v3(math.cos(an) * rr * 0.9, 0.018 - 0.024 * u ** 1.25, math.sin(an) * rr * 0.9)); rad.append(0.0010 + 0.0088 * u ** 1.5)
    it.add(sweep(pts, rad, 12, squash=(1.25, 0.95), up=(0, 1, 0)), M.shell_('#f9d8bd', '#d98a66', 4), C); it.add(sweep(smooth([pts[-1], pts[-1] + v3(0.001, -0.010, 0.0), pts[-1] + v3(-0.004, -0.021, 0)], 8), [0.0095, 0.0090, 0.0080, 0.0066, 0.0050, 0.0036, 0.0022, 0.0008], 12, squash=(0.9, 0.7)), M.shell_('#f9d8bd', '#d98a66', 4), C); it.add(sphere(1, 14, 10).at(S(0.0045, 0.0105, 0.0022)), M.plain('#f08a7a', 0.15), C @ T(0.0065, -0.013, 0.0075) @ RZ(0.2)); it.add(torus(0.0034, 0.0009, 14, 6), M.gold(), T(*(at(0) + v3(0, -0.002, 0.004))))


def shades():
    """Aviators. Origin between the lenses on the nose; they face +Z."""
    it = item('shades', 'gear', 2.6); gl = it.child('shades__lens', mat='lens'); O = np.array([(-0.0215, 0.0125), (-0.008, 0.0165), (0.0100, 0.0160), (0.0235, 0.0120), (0.0262, 0.0020), (0.0225, -0.0115), (0.0120, -0.0205), (-0.0010, -0.0205), (-0.0125, -0.0130), (-0.0200, -0.0010)])
    for s in (-1, 1):
        A = T(s * 0.0335, -0.004, 0) @ RY(s * 0.20) @ RX(0.06); o = smooth(np.c_[O * (s, 1), np.zeros(10)], 44, True); o = o if s > 0 else o[::-1]; dome = lambda p: p - v3(0, 0, 1) * (np.hypot(p[:, 0], p[:, 1])[:, None] ** 2 * 5.5) + v3(0, 0, 0.0028); it.add(sweep(o, 0.00115, 8, closed=True, up=(0, 0, 1)).bend(dome), M.gold('#e6b450', 0.14, 0.2), A)
        for z, fl in ((0.0002, False), (-0.0008, True)): rg = [o * k + v3(0, 0, z) for k in (1.0, 0.75, 0.45, 0.15)]; g = grid(rg if not fl else [r[::-1] for r in rg], cap1=True).bend(dome); g.uv = [[(0.5 + g.v[i][0] / 0.056, 0.5 + g.v[i][1] / 0.040) for i in q] for q in g.f]; gl.add(g, M.plain('#22323c', 0.05), A)
        hin = (A @ np.r_[(dome(np.array([[s * 0.0250, 0.0095, 0]]))[0]), 1])[:3]; it.add(rbox(0.0050, 0.0040, 0.0030, 0.0008, 2), M.gold('#e6b450', 0.14, 0.2), T(*hin)); ear = v3(s * 0.0745, 0.0015, -0.098); arm = smooth([hin, hin + v3(s * 0.0045, 0, -0.004), v3(s * 0.0720, 0.0035, -0.050), ear, ear + v3(-s * 0.001, -0.014, -0.014), ear + v3(-s * 0.003, -0.026, -0.020)], 34); it.add(sweep(arm, 0.00095, 7), M.gold('#e6b450', 0.14, 0.2)); it.add(sweep(arm[22:], np.r_[0.0012, np.full(9, 0.0021), 0.0016, 0.0008], 8), M.plastic('#3a2015', 0.2))
        it.add(sphere(1, 10, 7).at(S(0.0030, 0.0054, 0.0016)), M.plain('#e8d8c8', 0.15), T(s * 0.0098, -0.0095, -0.0045) @ RY(s * 0.7)); it.add(sweep(smooth([v3(s * 0.0098, -0.0085, -0.0040), v3(s * 0.0115, -0.004, -0.0065), v3(s * 0.0130, -0.002, -0.0010)], 8), 0.0005, 5), M.gold('#e6b450', 0.14, 0.2))
    it.add(sweep(smooth([v3(-0.0135, 0.0015, 0.0010), v3(0, 0.0045, 0.0042), v3(0.0135, 0.0015, 0.0010)], 14), 0.0010, 8), M.gold('#e6b450', 0.14, 0.2)); it.add(sweep(smooth([v3(-0.0165, 0.0105, 0.0012), v3(0, 0.0125, 0.0040), v3(0.0165, 0.0105, 0.0012)], 14), 0.0010, 8), M.gold('#e6b450', 0.14, 0.2))


def ear_flower():
    """A hibiscus behind the left ear, facing outwards (+X) and a little forwards."""
    it = item('flower', 'gear', 1.5, 50); hibiscus(it, RY(math.pi / 2 - 0.45), 0.040)
    for an, l in ((2.45, 0.056), (-2.25, 0.048), (0.3, 0.040)): it.add(leaf_blade(l, 0.024, 0.15), M.leaf(), RY(math.pi / 2 - 0.45) @ T(0, 0, -0.006) @ RZ(an) @ T(0, 0.004, 0) @ RX(-0.1))


def coin_geo(r=0.032, h=0.006, n=26):
    g = lathe([(0.0, -h / 2), (r * 0.80, -h / 2), (r * 0.84, -h / 2 - 0.0007), (r * 0.96, -h / 2 - 0.0007), (r, -h / 2 + 0.0008), (r, h / 2 - 0.0008), (r * 0.96, h / 2 + 0.0007), (r * 0.84, h / 2 + 0.0007), (r * 0.80, h / 2), (0.0, h / 2)], n); g.src = [[(0.5 + g.v[i][0] / r / 2.05, 0.5 + g.v[i][2] / r / 2.05) for i in q] for q in g.f]; return g


def coin_low(r, h, n):
    g = lathe([(r, -h / 2), (r, h / 2), (r * 0.86, h / 2), (0.0, h / 2 - 0.0008)], n); g.src = [[(0.5 + g.v[i][0] / r / 2.05, 0.5 + g.v[i][2] / r / 2.05) for i in q] for q in g.f]; return g


def coins():
    m = M.painted('coin', 'coin_h', 0.16, 0.0016, None, 1.0); it = item('coin', 'gear', 2.2); it.add(coin_geo(), m)
    it = item('coinPile', 'gear', 0.42); q = np.random.default_rng(11); hx, hz = 0.39, 0.19; top = lambda x, z: 0.105 * math.sqrt(max(0, 1 - (x / hx) ** 2 - (z / hz) ** 2)) + 0.012 * math.sin(x * 23) * math.cos(z * 31); 
    it.add(lathe([(1.0, 0.0), (0.9, 0.42), (0.7, 0.68), (0.4, 0.9), (0.0, 1.0)], 30).at(S(hx, 0.088, hz)), M.gold('#c98f2a', 0.35, 4.0), None, 0.7)
    for k in range(135):
        a = q.uniform(0, TAU); r = math.sqrt(q.random()) * 0.97; x, z = math.cos(a) * r * hx, math.sin(a) * r * hz; it.add(coin_low(0.031, 0.006, 12), m, T(x, top(x, z) + q.uniform(-0.002, 0.012), z) @ RY(q.uniform(0, TAU)) @ RX(q.normal(0, 0.42)) @ RZ(q.normal(0, 0.30)), 1.0)
    for x, z, c, w in ((0.13, 0.06, '#c4152c', 0.024), (-0.17, 0.05, '#0f8a5a', 0.022), (-0.03, 0.12, '#1550b8', 0.020), (0.24, -0.02, '#e8edf2', 0.017)): 
        ring = lambda r, y: np.array([(math.cos(t) * w * r, y * w, -math.sin(t) * w * r) for t in np.arange(8) * TAU / 8]); it.add(grid([ring(0.05, -0.9), ring(1, 0.0), ring(1, 0.22), ring(0.6, 0.62)], cap0=True, cap1=True), M.gem(c), T(x, top(x, z) + w * 0.75, z) @ RX(q.uniform(-0.6, 0.6)) @ RZ(q.uniform(-0.5, 0.5)), 1.8)
    # a goblet on its side, a string of pearls
    cup = [(0.030, 0.0), (0.028, 0.004), (0.010, 0.009), (0.0065, 0.024), (0.0095, 0.034), (0.0065, 0.044), (0.016, 0.054), (0.030, 0.068), (0.0345, 0.088), (0.036, 0.108), (0.0338, 0.1085), (0.0318, 0.088), (0.026, 0.070), (0.0, 0.060)]; G = T(-0.245, 0.106, -0.035) @ RY(0.5) @ RZ(-1.25) @ T(0, -0.05, 0); it.add(lathe(cup, 30, cap0=True), M.gold(), G)
    for k in range(5): a = k * TAU / 5; stone(it, G @ T(math.cos(a) * 0.0352, 0.092, math.sin(a) * 0.0352) @ RY(math.pi / 2 - a), 0.0065, 0.0075, '#c4152c' if k % 2 else '#1550b8')
    for k in range(44): t = k / 43; x = -0.10 + 0.36 * t; z = 0.10 * math.sin(t * 7.5) - 0.01; it.add(sphere(0.0068, 9, 7), M.plain('#f6efe4', 0.12), T(x, top(x, z) + 0.014, z), 0.8)


def coin_picture():
    n = 256; y, x = (np.mgrid[0:n, 0:n] + 0.5) / (n / 2) - 1; r = np.hypot(x, y); a = np.arctan2(y, x); h = np.zeros((n, n)); ss = lambda v, p, q: np.clip((v - p) / (q - p), 0, 1)
    h += 0.7 * ss(0.03 - np.abs(r - 0.76), 0, 0.012); dots = np.abs(((a / TAU * 30) % 1) - 0.5) ; h += 0.8 * ss(0.05 - np.hypot(dots * 0.14 * 1.2, r - 0.68), 0, 0.03)
    trunk = np.abs(x - 0.05 + 0.16 * (y + 0.1) ** 2) < 0.035 + 0.02 * (y > 0.2); h += 0.9 * (trunk & (y > -0.22) & (y < 0.40))           # a palm on an islet
    for ang in (-2.9, -2.35, -1.75, -1.2, -0.65, -0.1, 0.35, 2.8): d = np.array([math.cos(ang), math.sin(ang)]); u = (x - 0.03) * d[0] + (y + 0.24) * d[1]; w = (x - 0.03) * d[1] - (y + 0.24) * d[0]; h += 0.9 * ((u > 0) & (u < 0.38) & (np.abs(w - 0.35 * u * u * (1 if d[0] > 0 else -1)) < 0.035 * np.sin(np.clip(u / 0.38, 0, 1) * math.pi) + 0.006))
    h += 0.8 * ((np.hypot(x * 0.55, (y - 0.62)) < 0.24) & (y < 0.52)); 
    for k in range(2): h += 0.6 * ((np.abs(y - 0.50 - 0.06 * k - 0.014 * np.sin(x * 26)) < 0.012) & (r < 0.62) & (np.abs(x) > 0.0))
    h = h.clip(0, 1); h2 = sum(np.roll(np.roll(h, i, 0), j, 1) for i in (-1, 0, 1) for j in (-1, 0, 1)) / 9; picture('coin_h', h2, False); q = np.random.default_rng(1).random((n, n)); dark = (1 - 0.35 * np.abs(h2 - h) * 3)[..., None]; picture('coin', (np.array(hexc('#e9b13c')) * (0.80 + 0.20 * h2[..., None] + 0.05 * q[..., None]) * dark).clip(0, 1))


def map_picture():
    W, H = 384, 264; q = np.random.default_rng(4); y, x = np.mgrid[0:H, 0:W]; u, v = x / W, y / H; from fish import fbm; n1 = fbm(3, 5, 4, 5, u, v); c = np.ones((H, W, 3)) * hexc('#e6cf9c') * (0.80 + 0.32 * n1)[..., None]; e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)); c *= (0.62 + 0.38 * np.clip(e / 0.10, 0, 1))[..., None]; rr = np.hypot((u - 0.48) * 1.45, v - 0.5) + 0.20 * (fbm(8, 5, 5, 4, u, v) - 0.5); c = np.where((rr < 0.28)[..., None], c * hexc('#cfe0a0'), c); c = np.where((np.abs(rr - 0.28) < 0.007)[..., None], hexc('#6b4423'), c); c = np.where(((np.abs(rr - 0.33) < 0.004) | (np.abs(rr - 0.37) < 0.003))[..., None], hexc('#7fa9a4'), c)
    t = np.linspace(0, 1, 60); 
    for i, k in enumerate(t):
        if i % 4 < 2: px, py = 0.30 + 0.34 * k, 0.66 - 0.28 * k + 0.07 * math.sin(k * 9); c = np.where((np.hypot((u - px) * 1.45, v - py) < 0.013)[..., None], hexc('#8a3a20'), c)
    for s in (1, -1): c = np.where(((np.abs((u - 0.67) * 1.45 - s * (v - 0.36)) < 0.018) & (np.hypot((u - 0.67) * 1.45, v - 0.36) < 0.075))[..., None], hexc('#d32a1e'), c)
    picture('mapp', c.clip(0, 1))


def icons_only():
    """Things that have no body in the game but need a picture in the bag."""
    it = item('map', 'none', 1.0); it.add(Geo(*(lambda xs, zs: ([(x, 0.004 * math.sin(x * 26) + 0.006 * math.cos(z * 18) + 0.03 * max(0, abs(x) - 0.17) ** 0.5, z) for x in xs for z in zs], [(i * 16 + j, i * 16 + j + 1, (i + 1) * 16 + j + 1, (i + 1) * 16 + j) for i in range(29) for j in range(15)], None, [[(a / 29, 1 - b / 15) for a, b in ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))] for i in range(29) for j in range(15)]))(np.linspace(-0.19, 0.19, 30), np.linspace(-0.13, 0.13, 16))), M.painted('mapp', rough=0.85))
    for s in (-1, 1): it.add(sweep([v3(s * (0.200 + 0.018 * (1 - k / 60) * math.cos(k * 0.32)), 0.022 + 0.018 * (1 - k / 60) * math.sin(k * 0.32), 0) for k in range(60)], 1.0, shape=[(0.0008, -0.131), (0.0008, 0.131), (-0.0008, 0.131), (-0.0008, -0.131)], up=(0, 1, 0)), M.painted('mapp', rough=0.85, scale=(0.02, 0.02, 1)))
    it = item('gloves', 'none', 1.0, 60)
    for s in (-1, 1):
        G = T(s * 0.062, 0, 0.012 * s) @ RZ(-s * 0.16) @ S(s, 1, 1); L = M.leather('#d97a34', 0.55); it.add(sphere(1, 26, 18).at(S(0.044, 0.056, 0.021)), L, G)
        for k, (x, l, an) in enumerate(((-0.031, 0.060, 0.14), (-0.011, 0.074, 0.03), (0.011, 0.071, -0.05), (0.031, 0.055, -0.16))): d = v3(-math.sin(an), math.cos(an), 0.12); o = v3(x * 0.92, 0.020 - 0.10 * abs(x), 0); it.add(sweep(smooth([o, o + d * (l + 0.012) * 0.5, o + d * (l + 0.012) * 0.97, o + d * (l + 0.012) * 1.05], 14), np.r_[np.full(10, 0.0122), 0.0118, 0.0105, 0.0078, 0.0030], 14), L, G); it.add(sweep([o + d * l * 0.42, o + d * l * 0.62], 0.0128, 14), M.cloth('#2b3640', fold=0.3), G)
        it.add(sweep(smooth([v3(-0.030, -0.022, 0.006), v3(-0.058, 0.002, 0.014), v3(-0.070, 0.030, 0.020)], 14), np.r_[np.linspace(0.0175, 0.0140, 10), 0.0130, 0.0115, 0.0085, 0.0030], 14), L, G); it.add(lathe([(0.036, -0.088), (0.0375, -0.084), (0.0345, -0.050), (0.036, -0.040)], 28).at(S(1, 1, 0.62)), M.cloth('#2b3640', fold=0.4), G); it.add(rbox(0.050, 0.018, 0.008, 0.003, 2), M.webbing('#20262b', '#f2b830'), G @ T(0.004, -0.066, 0.0225)); it.add(sphere(1, 16, 10).at(S(0.031, 0.034, 0.008)), M.rubber('#2b3640', 0), G @ T(0.002, 0.004, 0.0175))


def build():
    coin_picture(); pirate_hat(); crown(); lei(); necklace(); shades(); ear_flower(); coins()
    map_picture(); icons_only()
