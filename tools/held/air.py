"""Flying: the paraglider (canopy, lines, risers, brake toggles), its harness, and the jetpack."""
import json

from lib import *
from body import over_shoulder, round_, skin
import mats as M

# ---------------------------------------------------------------- canopy
CELLS, R_, ARC, TOP, CHORD = 38, 3.75, 0.98, 4.25, 2.05        # cells, radius of the arch, half its angle, height above the clips, middle chord


def canopy_point(u, v, top, cell):
    """u -1..1 along the span, v 0..1 from the leading to the trailing edge, cell 0 at a rib and 1 between two."""
    au = abs(u); chord = CHORD * (1 - 0.62 * au ** 2.7); th = u * ARC; prof = 0.155 * chord * 2.6 * (math.sqrt(max(v, 0)) * 0.98 - 0.42 * v - 1.05 * v * v + 0.75 * v ** 3 - 0.26 * v ** 4) if v > 0 else 0.0
    puff = cell * (0.055 * math.sin(math.pi * min(1, v * 1.02)) ** 0.7 + 0.012) * (1 - 0.35 * au); h = (prof * 0.82 + puff) if top else (-prof * 0.20 - puff * 0.62)
    if v > 0.985: h = 0.004 if top else -0.004
    r = R_ + h; sweep_ = 0.42 * au ** 2.2; z = 0.36 * CHORD - v * chord - sweep_; return v3(math.sin(th) * r, math.cos(th) * r - R_ + TOP + 0.05 * au ** 4, z)


def canopy():
    it = item('glider', 'gear', 1.0); c = it.child('glider__canopy', mat='cloth'); sub = 4; nu = CELLS * sub + 1; vs = np.concatenate([[0, 0.006, 0.02, 0.05, 0.10], np.linspace(0.17, 1, 13)]); cell = lambda i: math.sin(math.pi * (i % sub) / sub) ** 0.8
    for top in (True, False):
        vv = [0.0] + list(vs[1:]) if top else [0.035 if True else 0] + [q for q in vs if q > 0.05]; V = []; f = []; uv = []
        for i in range(nu):
            for v in vv: V.append(canopy_point(i / (nu - 1) * 2 - 1, v, top, cell(i)))
        m = len(vv)
        for i in range(nu - 1):
            for j in range(m - 1):
                q = (i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j); w = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]; q, w = (q, w) if top else (q[::-1], w[::-1]); f.append(q); uv.append([(0.003 + 0.994 * a / (nu - 1), (0.502 if top else 0.002) + 0.496 * (1 - vv[b])) for a, b in w])
        c.add(Geo(V, f, uv, uv), M.plain('#ffffff'))
    # air intakes: a dark mouth in every cell, with the rib between
    V, f, uv = [], [], []
    for i in range(nu - 1):
        u0, u1 = i / (nu - 1) * 2 - 1, (i + 1) / (nu - 1) * 2 - 1; a, b = canopy_point(u0, 0.0, True, cell(i)), canopy_point(u1, 0.0, True, cell(i + 1)); d, e = canopy_point(u0, 0.035, False, cell(i)), canopy_point(u1, 0.035, False, cell(i + 1)); k = len(V); back = v3(0, 0, -0.06); V += [a, b, e, d, a * 1 + back, b + back, e + back * 0.6, d + back * 0.6]
        for q in ((k + 4, k + 5, k + 6, k + 7),): f.append(q[::-1]); uv.append([(0.001, 0.0005)] * 4)
    c.add(Geo(V, f, uv, uv), M.plain('#ffffff'))
    for s in (-1, 1): pts = [canopy_point(s, v, True, 0) for v in np.linspace(0, 1, 12)] + [canopy_point(s, v, False, 0) for v in np.linspace(1, 0.035, 12)]; g = grid([np.array(pts), np.array(pts) * (1, 1, 1) + v3(s * 0.05, -0.16, 0) * np.interp(np.r_[np.linspace(0, 1, 12), np.linspace(1, 0.035, 12)], [0, 0.4, 1], [0.6, 1, 0.5])[:, None]], closed_u=True, cap1=True); g.uv = [[(0.004 if s < 0 else 0.996, 0.75)] * len(q) for q in g.f]; g.src = g.uv; c.add(g, M.plain('#ffffff'))
    # lines: rows A, B, C from the riser through two forks to the ribs; brake lines to the trailing edge
    lines = {'main': [], 'brakeL': [], 'brakeR': []}
    for s in (-1, 1):
        p0 = v3(s * 0.27, 0.55, 0.04); side = 'brakeL' if s > 0 else 'brakeR'
        for row, v in (('A', 0.07), ('B', 0.33), ('C', 0.62)):
            z0 = {'A': 0.028, 'B': 0.0, 'C': -0.028}[row]; q0 = p0 + v3(0, 0, z0)
            for g in range(3):
                us = [s * (0.07 + 0.105 * (g * 3 + k)) for k in range(3)]; ends = [canopy_point(u, v, False, 0) for u in us]; mid = q0 + (np.mean(ends, 0) - q0) * 0.62; lines['main'] += [*q0, *mid]
                for u, e in zip(us, ends): low = mid + (e - mid) * 0.55; lines['main'] += [*mid, *low]; e2 = canopy_point(u + s * 0.052, v, False, 0); lines['main'] += [*low, *e]; lines['main'] += [*low, *e2] if abs(u + s * 0.052) <= 1 else []
        knot = v3(s * 1.35, 2.75, -0.95); lines[side + '0'] = [float(x) for x in knot]
        for g in range(3):
            us = [s * (0.18 + 0.115 * (g * 2 + k)) for k in range(2)]; ends = [canopy_point(u, 0.99, True, 0) for u in us]; m1 = knot + (np.mean(ends, 0) - knot) * 0.45
            lines[side] += [*knot, *m1]
            for u, e in zip(us, ends): lines[side] += [*m1, *e]; e2 = canopy_point(u + s * 0.055, 0.99, True, 0); lines[side] += [*m1, *e2]
    it.extras = {'lines': json.dumps({k: [round(float(x), 3) for x in v] for k, v in lines.items()})}
    # risers: three straps from the clip, each ending in a little steel link; a pulley and a magnet for the brake
    for s in (-1, 1):
        clip, top = v3(s * 0.20, 0.0, 0.10), v3(s * 0.27, 0.55, 0.04); n = 'L' if s > 0 else 'R'; it.dot('clip' + n, *clip).dot('pulley' + n, *(top + v3(s * 0.012, -0.05, -0.028)))
        for z, col in ((0.028, '#e8503c'), (0.0, '#20303a'), (-0.028, '#f2b830')):
            P = smooth([clip + v3(0, 0.012, 0), clip + v3(s * 0.004, 0.07, z * 0.25), clip + (top - clip) * 0.5 + v3(0, 0, z * 0.7), top + v3(0, -0.03, z)], 22); it.add(strip(P, 0.018, 0.0028, (s, 0, 0)), M.webbing(col, None, True)); L_ = T(*(top + v3(0, -0.012, z))); it.add(sweep(smooth([(-0.006, -0.013, 0), (0.006, -0.013, 0), (0.0075, 0, 0), (0.004, 0.012, 0), (-0.004, 0.012, 0), (-0.0075, 0, 0)], 26, True), 0.0017, 7, closed=True, up=(0, 0, 1)), M.steel('#c9ced2', 0.2), L_ @ RY(math.pi / 2), 1.4)
        it.add(rbox(0.021, 0.030, 0.012, 0.003, 2), M.webbing('#20303a', None, True), T(*(clip + v3(0, 0.030, 0)))); pl = T(*(top + v3(s * 0.012, -0.05, -0.028))); it.add(drum(0.0095, 0.006, 0.0015, 20), M.anodised('#e8742c'), pl @ RZ(math.pi / 2), 1.4); it.add(torus(0.0095, 0.0016, 18, 6), M.steel('#c9ced2', 0.2), pl @ RY(math.pi / 2), 1.4)
        # brake toggle: a padded loop with a stiff bar and a swivel; held at its origin
        b = it.child('glider__brake' + n, T(s * 0.36, 0.5, 0.1)); loop = smooth([v3(-0.050, 0, 0), v3(-0.044, 0.030, 0), v3(-0.012, 0.066, 0), v3(0, 0.074, 0), v3(0.012, 0.066, 0), v3(0.044, 0.030, 0), v3(0.050, 0, 0)], 30); b.add(strip(loop, 0.024, 0.004, (-1, 0.1, 0)), M.webbing('#e8503c', '#20303a')); b.add(sweep([v3(x, 0, 0) for x in np.linspace(-0.052, 0.052, 20)], 0.0118 + 0.0008 * np.cos(np.arange(20) * math.pi), 14), M.rubber('#23282c')); b.add(lathe([(0.0, 0.070), (0.0055, 0.071), (0.0065, 0.078), (0.0040, 0.086), (0.0022, 0.098)], 12), M.steel('#c9ced2', 0.2), None, 1.4); b.dot('line', 0, 0.098, 0)
        for x in (-0.054, 0.054): b.add(drum(0.0128, 0.006, 0.0018, 16), M.plastic('#e8503c'), T(x, 0, 0) @ RZ(math.pi / 2))


def canopy_picture():
    """1536 x 768: the upper half of the picture is the upper skin, the lower half the under side; u along the span, leading edge at the top of each."""
    W, H = 1536, 384; u = (np.arange(W) + .5) / W * 2 - 1; v = (np.arange(H) + .5) / H; U_, V_ = np.meshgrid(u, v); q = np.random.default_rng(3)
    ss = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1); col = lambda h: np.array(hexc(h)); out = []
    for side in range(2):
        d = np.abs(U_) + 0.34 * (V_ - 0.5) + 0.05 * np.sin(V_ * 5); c = np.ones((H, W, 3)) * col('#ff5a3c'); 
        for edge, h in ((0.30, '#ff8f3a'), (0.40, '#ffc93d'), (0.52, '#fff4dc'), (0.60, '#25b5b0'), (0.78, '#127a94'), (0.93, '#0f3f63')): c = np.where((d > edge)[..., None], col(h), c)
        for edge in (0.30, 0.40, 0.52, 0.60, 0.78, 0.93): c = np.where((np.abs(d - edge) < 0.0035)[..., None], col('#fffaf0'), c)
        x = U_ * 2.05; y = (V_ - 0.50); r = np.hypot(x * 1.75, y)              # a sun going down over waves, in the middle
        if side == 1:
            c = np.where((r < 0.30)[..., None], col('#fff4dc'), c); c = np.where(((r < 0.27) & (y < 0.04))[..., None], col('#ffc93d'), c)
            for k in range(3): yy = 0.07 + 0.065 * k + 0.014 * np.sin(x * 1.75 * 30 + k * 2); c = np.where(((np.abs(y - yy) < 0.019) & (r < 0.265))[..., None], col(['#25b5b0', '#127a94', '#0f3f63'][k]), c)
        else:
            a = np.arctan2(y, x * 1.75); ray = (np.abs(((a / TAU * 16) % 1) - 0.5) < 0.22) & (r > 0.21) & (r < 0.34); c = np.where((ray | (r < 0.17))[..., None], col('#ffe08a'), c)
        lead = V_ < (0.075 if side == 0 else 0.05); c = np.where(lead[..., None], col('#123c56'), c); c = np.where((np.abs(V_ - (0.075 if side == 0 else 0.05)) < 0.004)[..., None], col('#fffaf0'), c); trail = V_ > 0.965; c = np.where(trail[..., None], c * 0.72, c)
        cu = ((U_ + 1) / 2 * CELLS) % 1; seam = np.minimum(cu, 1 - cu); c = c * (1 - 0.34 * (seam < 0.035)[..., None]) * (1 - 0.13 * np.exp(-seam * 9)[..., None])         # a sewn rib every cell, with the puckers it pulls
        puck = np.sin(V_ * H * 0.55 + q.random(W)[None, :] * 0.6) * np.exp(-seam * 16); c = c * (1 - 0.10 * np.clip(puck, 0, 1))[..., None]; grid_ = ((np.arange(W) % 8 == 0)[None, :] | (np.arange(H) % 8 == 0)[:, None]); c = c * (1 - 0.055 * grid_[..., None]); c = c * (0.95 + 0.07 * q.random((H // 16 + 1, W // 16 + 1)).repeat(16, 0).repeat(16, 1)[:H, :W, None])
        for t in (0.07, 0.33, 0.62):
            if side == 1: c = np.where(((np.abs(V_ - t) < 0.010) & (seam < 0.09))[..., None], col('#20303a'), c)
        out.append(c)
    return np.vstack(out).clip(0, 1)


# ---------------------------------------------------------------- harness: two pieces, one follows the pelvis, one the chest
def harness():
    s_ = item('harnessSeat', 'gear', 0.75); dark, red = M.cloth('#26343e', fold=0.25), M.cloth('#e8503c', fold=0.25)
    # seat board under the thighs (they point forwards when sitting), padded, curling up at the front and the sides
    def seat(p):
        x, y, z = p[:, 0], p[:, 1], p[:, 2]; return np.stack([x * (1 + 0.10 * (z > 0) * z / 0.2), y + 0.035 * np.abs(x / 0.19) ** 3 + 0.03 * np.clip((-z - 0.05) / 0.12, 0, 1) ** 2 - 0.018 * np.clip((z - 0.10) / 0.1, 0, 1) ** 2, z], 1)
    def pad(w, h, d, n=22): r = []; 
    def slab(w, h, d, bulge, n=40, m=16):
        rings = []; a = -np.arange(n) * TAU / n
        for z in np.linspace(-1, 1, m): k = (1 - abs(z) ** 5) ** 0.3; rings.append(np.stack([w * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** 0.35 * (0.72 + 0.28 * k), h * (0.25 + 0.75 * k) * np.sign(np.sin(a)) * np.abs(np.sin(a)) ** 0.75 * (1 + bulge * np.cos(z * 9)), np.full(n, z * d)], 1))
        return grid(rings, cap0=True, cap1=True)
    C = T(0, -0.150, 0.120); s_.add(slab(0.190, 0.030, 0.200, 0.10).bend(seat), dark, C); s_.add(slab(0.196, 0.012, 0.206, 0.0).bend(seat), red, C @ T(0, -0.018, 0)); s_.add(strip([(C @ np.r_[seat(np.array([[x, -0.026, 0.150]]))[0], 1])[:3] for x in np.linspace(-0.185, 0.185, 16)], 0.03, 0.003, (0, -1, 0)), M.webbing('#20262b', '#f2b830'))
    bk = lambda p: np.stack([p[:, 0], p[:, 1], p[:, 2] - 0.55 * np.abs(p[:, 0]) ** 2 * -1], 1); s_.add(slab(0.175, 0.034, 0.135, 0.08).at(RX(math.pi / 2)).bend(bk), dark, T(0, 0.030, -0.165)); s_.add(slab(0.150, 0.055, 0.105, 0.06).at(RX(math.pi / 2)).bend(bk), red, T(0, 0.015, -0.215)); s_.add(strip(np.array([v3(x, 0.02, -0.272 + 0.55 * x * x) for x in np.linspace(-0.15, 0.15, 14)]), 0.026, 0.003, (0, 0, -1)), M.webbing('#20262b', '#f2b830'))
    for k in (-1, 1):
        clip = v3(k * 0.205, 0.215, 0.110)
        for a, b, mid in ((v3(k * 0.200, -0.135, 0.250), clip, v3(k * 0.226, 0.05, 0.205)), (v3(k * 0.200, -0.120, -0.02), clip, v3(k * 0.226, 0.04, 0.035)), (v3(k * 0.165, 0.075, -0.155), clip, v3(k * 0.215, 0.13, -0.03))): s_.add(strip(smooth([a, mid, b], 20), 0.030, 0.0034, (k, 0, 0)), M.webbing('#20262b', '#f2b830'))
        s_.add(rbox(0.012, 0.040, 0.030, 0.003, 2), M.webbing('#20262b', None, True), T(*(clip + v3(0, -0.010, 0)))); s_.add(rbox(0.010, 0.030, 0.040, 0.003, 2), M.steel(), T(k * 0.2265, 0.05, 0.200) @ RX(-0.35))
        P = smooth([v3(k * 0.045, -0.125, 0.10), v3(k * 0.030, -0.050, 0.150), v3(k * 0.085, 0.020, 0.200), v3(k * 0.170, -0.010, 0.195), v3(k * 0.212, -0.080, 0.170)], 26); s_.add(strip(P, 0.036, 0.005, (0, 0, 1)), M.webbing('#e8503c', '#20262b')); s_.add(rbox(0.044, 0.030, 0.012, 0.004, 2), M.plastic('#15181b'), T(k * 0.100, 0.026, 0.204) @ RX(-0.9))
    b = item('harnessBack', 'gear', 0.75)
    def backpad(p): d = np.array([skin('spine_03', (x * 0.9, y, 0.0), (0, 0, -1))[2] for x, y in p[:, :2]]); return np.stack([p[:, 0], p[:, 1], p[:, 2] + d - 0.020], 1)
    b.add(slab(0.118, 0.020, 0.175, 0.10).at(RX(math.pi / 2)).bend(backpad), dark, T(0, -0.095, 0)); b.add(slab(0.070, 0.016, 0.075, 0.0).at(RX(math.pi / 2)).bend(backpad), red, T(0, -0.03, -0.020))
    for k in (-1, 1):
        P = over_shoulder('spine_03', k * 0.075, k * 0.115, 200, -52, 0.009); b.add(strip(P, 0.046, 0.009, (0, 0, -1)), M.webbing('#26343e', '#e8503c')); q = P[-1]; b.add(strip(smooth([P[-1] + v3(0, 0.012, 0.002), (q + v3(k * 0.200, -0.125, 0.105)) / 2 + v3(k * 0.012, 0, 0.018), v3(k * 0.200, -0.150, 0.085)], 14), 0.026, 0.0034, (0, 0, 1)), M.webbing('#20262b', '#f2b830')); b.add(rbox(0.052, 0.016, 0.010, 0.003, 2), M.steel(), T(*(q + v3(0, 0.006, 0.004))) @ RX(-0.2))
    P = round_('spine_03', -0.035, -0.035, -26, 26, 0.017, 16); b.add(strip(P, 0.024, 0.0036, (0, 0, 1)), M.webbing('#20262b', '#f2b830')); mid = P[8]; b.add(rbox(0.050, 0.034, 0.014, 0.005, 3), M.plastic('#15181b'), T(*(mid + v3(0, 0, 0.004)))); b.add(rbox(0.022, 0.018, 0.017, 0.003, 2), M.plastic('#e8503c'), T(*(mid + v3(0, 0, 0.005))))


# ---------------------------------------------------------------- jetpack
def jetpack():
    """Authored round the upper spine bone. Flames start at the nodes `flameL` and `flameR`, pointing down."""
    it = item('jetpack', 'gear', 0.85); back = skin('spine_03', (0, -0.04, 0), (0, 0, -1))[2]; zt = back - 0.118; cream, red = M.paint('#f4ead2', 0.24, 0.8), M.paint('#d8362a', 0.2, 0.9)
    def fit(p): d = np.array([skin('spine_03', (x * 0.9, y, 0.0), (0, 0, -1))[2] for x, y in p[:, :2]]); return np.stack([p[:, 0], p[:, 1], p[:, 2] + d - 0.012], 1)
    for x in (-0.055, 0.055): it.add(rbox(0.085, 0.300, 0.026, 0.012, 3).bend(lambda p, x=x: fit(p + (x, -0.055, 0))), M.cloth('#2a333a', fold=0.4))
    it.add(rbox(0.150, 0.330, 0.020, 0.008, 3), M.paint('#39464f', 0.35, 1.0), T(0, -0.055, back - 0.036))
    # engine block between the tanks
    B = T(0, 0, zt); body = [(-0.036, -0.17), (0.036, -0.17), (0.046, -0.145), (0.046, 0.060), (0.030, 0.095), (-0.030, 0.095), (-0.046, 0.060), (-0.046, -0.145)]; it.add(plate(body, 0.100, 0.012, 3), cream, B); it.add(plate([(x * 0.62, y * 0.80 - 0.012) for x, y in body], 0.108, 0.005, 2), M.paint('#39464f', 0.35, 1.0), B)
    for k in range(6): it.add(rbox(0.046, 0.0055, 0.006, 0.0015, 1), M.steel('#8d969d'), B @ T(0, -0.120 + 0.0135 * k, -0.0545) @ RX(0.5), 0.8)
    it.add(drum(0.0205, 0.010, 0.003, 30), M.gold(), B @ T(0, 0.012, -0.055) @ RX(math.pi / 2)); g = lathe([(0.0, 0.0), (0.0172, 0.0)][::-1], 28); g.src = [[(0.5 + g.v[i][0] / 0.0344, 0.5 + g.v[i][2] / 0.0344) for i in q] for q in g.f]; it.add(g, M.painted('gauge', rough=0.1), B @ T(0, 0.012, -0.0604) @ RX(-math.pi / 2), 1.4)
    for x, c in ((-0.013, '#ff5a3c'), (0.013, '#58d08a')): it.add(sphere(0.0050, 12, 8, 0.5), M.plain(c, 0.1), B @ T(x, 0.048, -0.0545) @ RX(-math.pi / 2), 1.4); it.add(torus(0.0056, 0.0014, 16, 6), M.steel(), B @ T(x, 0.048, -0.0545), 1.2)
    for s in (-1, 1):
        x = s * 0.118; Q = T(x, 0, zt); dome = [(0.071 * math.cos(a), 0.142 + 0.062 * math.sin(a)) for a in np.linspace(0, 1.40, 9)]; low = [(0.071 * math.cos(a), -0.172 - 0.045 * math.sin(a)) for a in np.linspace(1.25, 0, 8)]
        it.add(lathe(low + [(0.071, -0.05), (0.071, 0.06)] + dome, 40), M.painted('tank', rough=0.2) if False else red, Q)
        for y, h, m in ((0.092, 0.020, cream), (0.066, 0.007, cream), (-0.135, 0.012, cream)): it.add(lathe([(0.0708, y - h / 2 - 0.001), (0.0716, y - h / 2), (0.0716, y + h / 2), (0.0708, y + h / 2 + 0.001)], 40), m, Q)
        for y in (0.030, -0.095):            # clamp bands with their bolts
            it.add(lathe([(0.0712, y - 0.0085), (0.0738, y - 0.0075), (0.0738, y + 0.0075), (0.0712, y + 0.0085)], 40), M.steel('#9aa3aa', 0.3), Q); it.add(rbox(0.050, 0.016, 0.012, 0.003, 2), M.steel('#9aa3aa', 0.3), T(s * 0.062, y, zt + 0.030)); it.add(bolt(0.0052, 0.0042), M.steel(), Q @ T(0, y, -0.0735) @ RX(-math.pi / 2), 1.3)
        # valve, regulator, braided hose to the block
        it.add(lathe([(0.024, 0.198), (0.024, 0.208), (0.014, 0.212), (0.013, 0.226)], 24), M.gold(), Q); it.add(lathe([(0.017, 0.224), (0.0185, 0.227), (0.0185, 0.238), (0.016, 0.241)], 6, cap1=True), M.steel(), Q); it.add(drum(0.0185, 0.007, 0.002, 26), M.anodised('#e8742c'), Q @ T(0, 0.2475, 0))
        for k in range(8): a = k * TAU / 8; it.add(sphere(0.0042, 8, 6), M.anodised('#e8742c'), Q @ T(math.cos(a) * 0.0185, 0.2475, math.sin(a) * 0.0185), 0.8)
        hs = smooth([v3(x - s * 0.014, 0.219, zt - 0.004), v3(x - s * 0.048, 0.222, zt - 0.012), v3(s * 0.034, 0.170, zt - 0.022), v3(s * 0.018, 0.118, zt - 0.010), v3(s * 0.016, 0.090, zt)], 36); it.add(sweep(hs, 0.0062, 12), M.rope('#c9ced2', '#59636b', 260, 6, 0.0006)); 
        for i, j in ((0, 3), (33, 36)): it.add(sweep(hs[i:j], 0.0084, 6), M.gold(), None, 1.2)
        # nozzle: a gimbal ring, then a bell with cooling rings, blued by the heat; it has an inside
        N_ = T(x, -0.212, zt) @ RZ(s * 0.05); it.add(drum(0.040, 0.020, 0.004, 32), M.steel('#8d969d', 0.35), N_); it.add(torus(0.044, 0.0052, 32, 10), M.anodised('#e8742c'), N_ @ T(0, -0.006, 0) @ RX(math.pi / 2)); bell = [(0.0285, -0.008), (0.0270, -0.022), (0.0320, -0.045), (0.0405, -0.070), (0.0480, -0.096), (0.0505, -0.110)]; heat = lambda p: np.stack([np.interp(-p[:, 1], [0.0, 0.05, 0.08, 0.11], q) for q in ([1, 0.98, 0.72, 0.52], [1, 0.80, 0.55, 0.52], [1, 0.52, 0.66, 0.86])], 1)
        it.add(lathe(bell[::-1], 36).dye(heat), M.steel('#c4cacf', 0.24), N_); it.add(lathe([(r - 0.0032, y) for r, y in bell], 36).dye((0.32, 0.27, 0.25)), M.steel('#c4cacf', 0.5), N_); it.add(torus(0.0490, 0.0026, 36, 8).dye((0.55, 0.55, 0.88)), M.steel('#c4cacf', 0.24), N_ @ T(0, -0.110, 0) @ RX(math.pi / 2))
        for r, y in ((0.0335, -0.045), (0.0400, -0.064), (0.0455, -0.082)): it.add(torus(r, 0.0024, 34, 8).dye(tuple(heat(np.array([[0, y, 0]]))[0])), M.steel('#c4cacf', 0.24), N_ @ T(0, y, 0) @ RX(math.pi / 2))
        for k in range(3): a = k * TAU / 3 + 0.4; it.add(sweep(smooth([v3(math.cos(a) * 0.036, 0.004, math.sin(a) * 0.036), v3(math.cos(a) * 0.050, -0.030, math.sin(a) * 0.050), v3(math.cos(a) * 0.044, -0.066, math.sin(a) * 0.044)], 12), 0.0030, 8), M.gold('#c8823c', 0.3), N_, 0.8)
        it.dot('flame' + ('L' if s > 0 else 'R'), x + s * 0.005, -0.316, zt); fin = [(0.0, 0.020), (0.070, -0.035), (0.074, -0.066), (0.030, -0.060), (0.0, -0.075)]; it.add(plate(fin if s > 0 else [(-a, b) for a, b in fin[::-1]], 0.006, 0.0022), M.paint('#e8742c', 0.25, 0.9), T(x + s * 0.068, -0.085, zt)); it.add(plate([(a * 0.62 + 0.006, b * 0.62 - 0.012) for a, b in fin] if s > 0 else [(-a * 0.62 - 0.006, b * 0.62 - 0.012) for a, b in fin[::-1]], 0.0076, 0.0008), cream, T(x + s * 0.068, -0.085, zt))
        # shoulder straps laid over the body, down the chest and back under the arm
        P = over_shoulder('spine_03', s * 0.078, s * 0.112, 176, -38, 0.010, 30); it.add(strip(P, 0.048, 0.010, (0, 0, -1)), M.webbing('#2a333a', '#e8742c')); q = P[-1]; a0 = math.degrees(math.atan2(q[0], q[2])); R2 = round_('spine_03', q[1] + 0.006, -0.150, a0, s * 158, 0.006, 24); it.add(strip(R2, 0.026, 0.0036, (0, 0, 1)), M.webbing('#20262b', None)); it.add(rbox(0.054, 0.018, 0.011, 0.003, 2), M.steel(), T(*(q + v3(0, 0.004, 0.004))) @ RX(-0.15))
        it.add(rbox(0.050, 0.034, 0.012, 0.004, 2), M.leather('#6b4226'), T(*(P[17] + v3(0, 0, 0.004))) @ RX(-0.35 - 0.0)) if False else None
    P = round_('spine_03', -0.030, -0.030, -27, 27, 0.019, 16); it.add(strip(P, 0.026, 0.0036, (0, 0, 1)), M.webbing('#20262b', None)); mid = P[8]; it.add(rbox(0.054, 0.036, 0.014, 0.005, 3), M.steel('#b9c0c5', 0.25), T(*(mid + v3(0, 0, 0.004)))); it.add(drum(0.0105, 0.006, 0.002, 22), M.anodised('#e8742c'), T(*(mid + v3(0, 0, 0.011))) @ RX(math.pi / 2))
    it.add(sweep(smooth([v3(-0.060, 0.115, back - 0.045), v3(-0.045, 0.150, back - 0.050), v3(0.045, 0.150, back - 0.050), v3(0.060, 0.115, back - 0.045)], 18), 0.0068, 12), M.steel('#8d969d', 0.3)); it.add(sweep([v3(x, 0.1515, back - 0.050) for x in np.linspace(-0.032, 0.032, 14)], 0.0098 + 0.0006 * np.cos(np.arange(14) * math.pi), 12), M.rubber('#23282c'))


def build():
    picture('canopy', canopy_picture()); canopy(); harness(); jetpack()
