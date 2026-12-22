"""Things to eat and drink: the banana that is peeled, the coconut that is cracked, the green coconut with a straw."""
from lib import *
import mats as M

rng = np.random.default_rng(7)


# ---------------------------------------------------------------- banana (0.21 m along +Y, held 0.063 m from its lower end)
L, SPLIT = 0.21, 0.54


def ban_c(t):
    """Middle line of the fruit."""
    t = np.asarray(t, float); return np.stack([-0.024 * np.sin(math.pi * np.clip(t, 0, 1)) + 0.006, L * (t - 0.3), 0 * t], -1)


def ban_r(t):
    return curve([0, 0.05, 0.10, 0.17, 0.32, 0.55, 0.76, 0.88, 0.95, 0.985, 1.0], [0.0062, 0.0056, 0.0075, 0.0145, 0.0192, 0.0200, 0.0182, 0.0135, 0.0078, 0.0046, 0.0040], t)


def ban_shape(a, soft):
    """Five blunt ridges."""
    return 1 + 0.055 * soft * np.cos(5 * a) + 0.012 * soft * np.cos(10 * a)


def ban_rings(ts, n, scale=1.0, soft=1.0, a0=0.0, a1=TAU, closed=True, grow=0.0):
    a = a0 + (a1 - a0) * np.arange(n) / (n if closed else n - 1); out = []
    for t in ts:
        c = ban_c(t); d = norm(ban_c(t + 0.01) - ban_c(t - 0.01)); x = norm(np.cross(d, v3(0, 0, 1))); z = np.cross(x, d); r = float(ban_r(t)) * scale + grow
        k = r * ban_shape(a, soft); out.append(c + np.outer(np.cos(a) * k, x) - np.outer(np.sin(a) * k, z))
    return out


def ban_dye(p):
    t = p[:, 1] / L + 0.3; g = np.clip(1 - np.abs(t - 0.12) / 0.1, 0, 1)[:, None]; g2 = np.clip((t - 0.9) / 0.08, 0, 1)[:, None]
    c = np.ones((len(p), 3)); c = c * (1 - 0.6 * g) + np.array([0.72, 0.86, 0.45]) * 0.6 * g; k = np.clip((t - 0.965) / 0.02, 0, 1)[:, None] + np.clip((0.025 - t) / 0.02, 0, 1)[:, None]
    c = c * (1 - 0.35 * g2) + np.array([0.75, 0.8, 0.5]) * 0.35 * g2; return c * (1 - 0.8 * np.clip(k, 0, 1))


def banana():
    it = item('banana', 'food', 2.0)
    skin = it.child('banana__skin')
    ts = np.concatenate([np.linspace(0, 0.18, 9), np.linspace(0.22, SPLIT, 12)])
    skin.add(grid(ban_rings(ts, 30), cap0=True).dye(ban_dye), M.banana_skin())
    skin.add(grid(list(reversed(ban_rings(np.linspace(SPLIT - 0.12, SPLIT, 4), 30, grow=-0.0021)))), M.banana_skin(True))
    e0, e1 = ban_rings([SPLIT], 30)[0], ban_rings([SPLIT], 30, grow=-0.0021)[0]
    skin.add(grid([e0, (e0 + e1) / 2 + v3(0, 0.0006, 0), e1]), M.banana_skin(True))
    # the fruit in three bites: each top carries the marks of the teeth
    cuts = [SPLIT - 0.1, 0.70, 0.85, 0.985]
    for i in range(3):
        a, b = cuts[i], cuts[i + 1]; n = 26; f = it.child(f'banana__flesh{i}'); f.apart = 1.0 + i
        rr = ban_rings(np.linspace(a - (0.03 if i else 0), b, 12), n, scale=0.86, soft=0.7, grow=-0.0006)
        if i < 2:
            top = rr[-1]; c = top.mean(0); ang = np.arange(n) * TAU / n; cap = []
            for q in np.linspace(1, 0.0, 9)[1:-1]:
                p = c + (top - c) * q
                p[:, 1] += -0.0105 * (1 - q ** 2.2) + 0.0016 * np.cos(ang * 7 + i) * q * (1 - q) * 4 + 0.0009 * np.cos(ang * 3 + 9 * q)
                cap.append(p)
            f.add(grid(rr[:-1] + [top + v3(0, 0.0006, 0) * np.cos(ang * 7 + i)[:, None]]), M.banana_flesh())
            g = grid([top] + cap, cap1=True); f.add(g.dye(lambda p, c=c: np.where((np.hypot(p[:, 0] - c[0], p[:, 2] - c[2]) < 0.0045)[:, None], (0.84, 0.74, 0.55), 1.0)), M.banana_flesh(True))
            for k in range(6):            # the seeds round the core
                an = k * TAU / 6 + i; f.add(sphere(0.0008, 6, 4), M.plain('#5a3d22', 0.5), T(c[0] + math.cos(an) * 0.0034, c[1] - 0.0096, c[2] + math.sin(an) * 0.0034))
        else:
            tip = [ban_rings([t], n, scale=0.86 * s, soft=0.6, grow=-0.0006)[0] for t, s in ((0.90, 1.0), (0.93, 1.02), (0.955, 1.0), (0.972, 0.8), (0.98, 0.45))]
            f.add(grid(ban_rings(np.linspace(a - 0.03, 0.885, 9), n, scale=0.86, soft=0.7, grow=-0.0006) + tip, cap1=True), M.banana_flesh())
    # three strips of peel: flat in their own space (x across, y up along the fruit, z outwards), hinged at the split; the game curls them
    ts = np.linspace(SPLIT, 1.0, 26)
    for i in range(3):
        a0 = i * TAU / 3 + 0.3; a1 = a0 + TAU / 3; am = (a0 + a1) / 2; n = 12
        outr = ban_rings(ts, n, a0=a0 - 0.012, a1=a1 + 0.012, closed=False); inr = ban_rings(ts, n, a0=a0 - 0.012, a1=a1 + 0.012, closed=False, grow=-0.0021)
        p0 = ban_rings([SPLIT], 2, a0=am, a1=am + 0.01, closed=False)[0][0]; out = norm(v3(math.cos(am), 0, -math.sin(am) * -1 * -1))
        zc = ban_c(SPLIT); out = norm(v3(p0[0] - zc[0], 0, p0[2] - zc[2])); F = basis(np.cross(v3(0, 1, 0), out), v3(0, 1, 0), out, p0); inv = np.linalg.inv(F)
        s = it.child(f'banana__peel{i}', F); s.apart = -1.0 - i; jag = np.sin(np.linspace(0, 1, n) * 11 + i) * 0.0009; outr[0] = outr[0] + 0; ring = []
        ga, gb = grid(outr, closed_u=False).dye(ban_dye), grid([r[::-1] for r in inr], closed_u=False)
        rims = [grid([[r[0], q[0]] for r, q in zip(inr, outr)], closed_u=False), grid([[q[-1], r[-1]] for r, q in zip(inr, outr)], closed_u=False), grid([outr[-1], (outr[-1] + inr[-1]) / 2, inr[-1]], closed_u=False).dye((0.16, 0.12, 0.08))]
        s.add(ga, M.banana_skin(), inv); s.add(gb, M.banana_skin(True), inv)
        for r in rims: s.add(r, M.banana_skin(True), inv)
        for k in range(3):            # loose threads on the inside
            pts = [(inr[j][2 + 4 * k] - out * 0.0006 + v3(0, 0, 0.0008 * math.sin(j + k))) for j in range(3, 18 + 2 * k, 2)]; s.add(sweep(pts, np.linspace(0.0007, 0.0003, len(pts)), 5), M.banana_skin(True), inv)


# ---------------------------------------------------------------- brown coconut (0.17 m across, eyes on +X)
R = 0.085


def nut_shape(p):
    """A little pointed at the far end, three soft seams, lumps."""
    d = p / np.linalg.norm(p, axis=1)[:, None]; a = np.arctan2(d[:, 2], d[:, 1]); s = np.sqrt(np.clip(1 - d[:, 0] ** 2, 0, 1))
    r = R * (1 + 0.018 * np.cos(3 * a) * s + 0.05 * np.clip(-d[:, 0], 0, 1) ** 3 + 0.03 * d[:, 0] ** 2 + 0.008 * np.sin(d[:, 1] * 9 + 2 * d[:, 2]) * np.cos(d[:, 0] * 7)); return d * r[:, None]


def fibres(node, n, seed, half=None, length=(0.02, 0.055)):
    """Hairs standing a little off the shell."""
    q = np.random.default_rng(seed)
    for _ in range(n):
        a = q.uniform(0, TAU); x = q.uniform(-0.95, 0.9)
        if half is not None: x = -abs(x)
        l = q.uniform(*length); pts = []; off = q.uniform(0.0004, 0.0026); w = q.uniform(-0.3, 0.3); step = l / R / 5 * (1 if q.random() < 0.5 else -1)
        th = math.acos(x)
        for k in range(6):
            t = th + step * k; aa = a + w * k / 5
            if half is not None and math.cos(t) > -0.06: break
            d = v3(math.cos(t), math.sin(t) * math.cos(aa), math.sin(t) * math.sin(aa)); pts.append(nut_shape(d[None])[0] + d * off * math.sin(math.pi * k / 5) * 1.3 + d * 0.0008)
        if len(pts) > 2: node.add(sweep(pts, np.linspace(0.0007, 0.0002, len(pts)), 3), M.plain(['#b58d5c', '#7a5531', '#cfa977'][q.integers(3)], 0.9), density=0.5)


def ball(nu=40, nv=26, arc=1.0):
    g = sphere(1.0, nu, nv, arc); return g.at(RZ(-math.pi / 2))          # pole along +X


def coconut():
    it = item('coconut', 'food', 1.0)
    g = ball(44, 30).bend(nut_shape)
    eyes = [norm(v3(1, math.cos(k * TAU / 3) * 0.27, math.sin(k * TAU / 3) * 0.27)) for k in range(3)]
    def dent(p):
        d = p / np.linalg.norm(p, axis=1)[:, None]; k = sum(np.exp(-((1 - d @ e) / 0.006)) for e in eyes); return p - d * (0.0035 * k)[:, None]
    def dark(p):
        d = p / np.linalg.norm(p, axis=1)[:, None]; k = np.clip(sum(np.exp(-((1 - d @ e) / 0.005) ** 2) for e in eyes), 0, 1)[:, None]; pole = np.exp(-((1 - d[:, :1]) / 0.05)); return (1 - 0.82 * k) * (1 + 0.25 * pole)
    it.add(g.bend(dent).dye(dark), M.husk())
    for e in eyes: it.add(lathe([(0.0, 0.0004), (0.0052, 0.0002), (0.0066, -0.0008)][::-1], 14), M.coco_shell(), aim(e, nut_shape(e[None])[0] - e * 0.003))
    fibres(it, 90, 3)
    q = np.random.default_rng(5)
    for k in range(26):          # the tuft round the eyes
        a = q.uniform(0, TAU); r0 = q.uniform(0.024, 0.036); p = nut_shape(norm(v3(1, math.cos(a) * r0 / R * 1.1, math.sin(a) * r0 / R * 1.1))[None])[0]; o = v3(0, math.cos(a), math.sin(a))
        it.add(sweep([p, p + v3(0.006, 0, 0) + o * 0.001, p + v3(0.011, 0, 0) - o * q.uniform(0.002, 0.007)], [0.0009, 0.0006, 0.0002], 3), M.plain('#a27a4a', 0.9), density=0.5)


def half_nut(name, seed, shift):
    """Half a coconut open towards +X: hairy outside, a dark shell line, a finger of white flesh, a hollow."""
    it = item(name, 'food', 1.0); nu, nv = 44, 16; a = np.arange(nu) * TAU / nu; q = np.random.default_rng(seed)
    ph = q.uniform(0, TAU, 5); amp = [0.0022, 0.0016, 0.0012, 0.001, 0.0008]; fr = [3, 7, 11, 17, 23]; jag = sum(am * np.sin(f * a + p) for am, f, p in zip(amp, fr, ph))
    th = np.linspace(math.pi, math.pi / 2, nv + 1)
    def shell(r, lip):
        rings = []
        for k, t in enumerate(th):
            d = np.stack([np.full(nu, math.cos(t)), math.sin(t) * np.cos(a), math.sin(t) * np.sin(a)], 1); p = nut_shape(d) * (r / R); p[:, 0] += (jag + lip) * (k / nv) ** 6; rings.append(p)
        return rings
    o, s, f, h = shell(R, 0.0), shell(R - 0.0045, 0.0012), shell(R - 0.0075, 0.0002), shell(R - 0.0195, -0.0012)
    it.add(grid(o), M.husk())
    it.add(grid([o[-1], (o[-1] + s[-1]) / 2 + v3(0.0008, 0, 0), s[-1]]), M.husk(deep=0.5)); it.add(grid([s[-1], f[-1]]), M.coco_shell())
    it.add(grid([f[-1], f[-1] * 0.985 + v3(0.0009, 0, 0), (f[-1] + h[-1]) / 2 + v3(0.0008, 0, 0), h[-1] * 1.01 + v3(0.0003, 0, 0)] + h[::-1][0:]), M.coco_flesh())
    fibres(it, 60, seed, half=True)
    for k in range(18):          # broken threads along the rim
        i = int(q.integers(nu)); p = o[-1][i]; d = norm(v3(0, p[1], p[2])); it.add(sweep([p, p + v3(0.005, 0, 0) + d * 0.001, p + v3(q.uniform(0.007, 0.012), 0, 0) + d * q.uniform(-0.003, 0.005)], [0.0009, 0.0006, 0.0002], 3), M.plain('#b58d5c', 0.9), density=0.5)
    return it


def halves():
    a = half_nut('cocoHalf', 11, 0.0); w = a.child('cocoHalf__water', T(-0.012, 0, 0), mat='water')
    w.add(lathe([(0.0615, -0.0006), (0.060, 0.0002), (0.045, 0.0), (0.02, 0.0)], 36, cap1=True).at(RZ(-math.pi / 2)), M.plain('#eef4ea', 0.08))
    half_nut('cocoLid', 23, 0.0)


def flower_petal(l=0.03, w=0.026, curl=0.5, n=9, m=8, ruffle=0.0016, seed=0.0):
    """One petal lying out along +Y from the origin, face to +Z, both sides."""
    rows = []
    for j in range(m + 1):
        t = j / m; half = w / 2 * math.sin(math.pi * min(1, (t * 0.86 + 0.1))) ** 0.7; y = l * t; z = curl * l * (t ** 2) * 0.5 - 0.12 * l * math.sin(math.pi * t)
        x = np.linspace(-1, 1, n); rows.append(np.stack([x * half, np.full(n, y) + 0.0 * x - 0.10 * l * t * x * x, z + 0.16 * half * (x * x) * 1.6 + ruffle * t * t * np.sin(x * 7 + seed)], 1))
    f, src = [], []; V = np.vstack(rows)
    for j in range(m):
        for i in range(n - 1):
            q = (j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i); f.append(q); src.append([(i / (n - 1), j / m), ((i + 1) / (n - 1), j / m), ((i + 1) / (n - 1), (j + 1) / m), (i / (n - 1), (j + 1) / m)])
    uv = [[(V[k][0], V[k][1]) for k in q] for q in f]
    front = Geo(V, f, uv, src); back = Geo(V - v3(0, 0, 0.0005), [tuple(reversed(q)) for q in f], [list(reversed(q)) for q in uv], [list(reversed(q)) for q in src]); return front + back


def hibiscus(node, M4, r=0.034, a='#ff4560', b='#ffc4cc', heart='#a3122f', density=1.0):
    for k in range(5): node.add(flower_petal(r, r * 0.98, 0.75, seed=k * 2.1), M.petal(a, b, heart), M4 @ RZ(k * TAU / 5) @ T(0, 0.002, 0.0006 * (k % 2)) @ RX(0.42), density)
    pts = [v3(0, 0, 0), v3(0.0005, 0.001, r * 0.4), v3(0.001, 0.004, r * 0.95)]; node.add(sweep(smooth(pts, 8), np.linspace(0.0014, 0.0009, 8), 7), M.plain('#f3a3a8', 0.6), M4, density)
    for k in range(16):
        t = 0.5 + 0.5 * k / 16; an = k * 2.4; p = v3(0.001 * t, 0.004 * t * t, r * 0.95 * t); d = v3(math.cos(an), math.sin(an), 0.35) * 0.0032; node.add(sphere(0.0010, 6, 4), M.plain('#ffd23f', 0.6), M4 @ T(*(p + d)), density); node.add(sweep([p, p + d], 0.0003, 3), M.plain('#f7c9a0', 0.6), M4, 0.5)
    for k in range(5): node.add(sphere(0.0011, 6, 4), M.plain('#b3142e', 0.5), M4 @ T(0.001 + math.cos(k * TAU / 5) * 0.002, 0.004 + math.sin(k * TAU / 5) * 0.002, r * 0.98), density)
    node.add(lathe([(0.0008, -0.008), (0.0035, -0.004), (0.0045, 0.002)], 10), M.leaf('#3f7d34', '#7fb04a'), M4 @ RX(math.pi / 2), density)


def leaf_blade(l=0.05, w=0.022, bend=0.3, n=7, m=10):
    rows = []
    for j in range(m + 1):
        t = j / m; half = w / 2 * math.sin(math.pi * t ** 0.8) ** 0.8 + 0.0004; x = np.linspace(-1, 1, n); rows.append(np.stack([x * half, np.full(n, l * t), -bend * l * t * t + 0.25 * half * np.abs(x)], 1))
    V = np.vstack(rows); f = []; src = []
    for j in range(m):
        for i in range(n - 1): f.append((j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i)); src.append([(i / (n - 1), j / m), ((i + 1) / (n - 1), j / m), ((i + 1) / (n - 1), (j + 1) / m), (i / (n - 1), (j + 1) / m)])
    uv = [[(V[k][0], V[k][1]) for k in q] for q in f]
    return Geo(V, f, uv, src) + Geo(V - v3(0, 0, 0.0004), [tuple(reversed(q)) for q in f], [list(reversed(q)) for q in uv], [list(reversed(q)) for q in src])


def coco_drink():
    """A young coconut trimmed for drinking, with a bendy straw, a hibiscus, a slice of lime and a paper parasol. Origin at its middle."""
    it = item('cocoDrink', 'food', 1.0); n = 40
    prof = [(0.030, -0.074), (0.050, -0.071), (0.068, -0.055), (0.0775, -0.028), (0.080, 0.0), (0.0765, 0.024), (0.068, 0.043)]
    P = smooth(np.array([(r, y, 0) for r, y in prof]), 18)[:, :2]; wob = lambda a, k: 1 + 0.022 * math.cos(3 * a + 0.4) * min(1, k / 5)
    it.add(lathe([tuple(p) for p in P], n, cap0=True, wobble=wob), M.green_husk())
    # knife cuts: faceted white sides rising to a flat top
    k = 9; f = lambda a: math.cos(math.pi / k) / math.cos(((a + 10 * TAU) % (TAU / k)) - math.pi / k)
    cut = [(0.0683, 0.043), (0.060, 0.052), (0.050, 0.0605), (0.0405, 0.0665)]
    g = lathe(cut, n, wobble=lambda a, i: (wob(a, 9) if i == 0 else 1.06 * f(a))); it.add(g, M.pith())
    top = lathe([(0.0405, 0.0665), (0.032, 0.0672), (0.0195, 0.0668)], n, wobble=lambda a, i: 1.06 * f(a) if i == 0 else (1 + 0.05 * (i == 2) * math.sin(5 * a))); it.add(top, M.pith())
    it.add(lathe([(0.0195, 0.0668), (0.0185, 0.063), (0.018, 0.058)], n, wobble=lambda a, i: 1 + 0.05 * math.sin(5 * a)), M.coco_shell()); it.add(lathe([(0.018, 0.058), (0.021, 0.048), (0.022, 0.044)], n, wobble=lambda a, i: 1 + 0.05 * math.sin(5 * a)), M.coco_flesh())
    w = it.child('cocoDrink__water', T(0, 0.0525, 0), mat='water'); w.add(lathe([(0.0205, 0.0), (0.012, 0.0004)], 24, cap1=True), M.plain('#eef4ea', 0.08))
    # straw: up out of the hole, a concertina, then over towards the drinker (-Z)
    base, knee, tip = v3(0.004, 0.045, 0.010), v3(0.000, 0.156, -0.008), v3(0.000, 0.200, -0.055)
    path = smooth([base, base + (knee - base) * 0.5, knee, knee + v3(0, 0.014, -0.012), tip], 60); r = np.full(60, 0.0032); s = np.linalg.norm(path - knee, axis=1)
    rr = np.where(s < 0.011, 0.0032 + 0.0007 * np.cos(np.arange(60) * math.pi), r); strw = sweep(path, rr, 12, cap=False); it.add(strw, M.painted('straw', rough=0.3, wrap='REPEAT', scale=(1, 14, 1)))
    it.add(sweep(path[-6:][::-1], 0.0026, 12, cap=False), M.plain('#a83a3a', 0.6), density=0.6); it.dot('lips', *tip)
    hibiscus(it, T(0.040, 0.066, 0.012) @ RY(0.9) @ RX(-0.75), 0.030)
    for an, l in ((-2.2, 0.052), (2.5, 0.046)): it.add(leaf_blade(l, 0.021, 0.2), M.leaf(), T(0.040, 0.066, 0.012) @ RY(0.9) @ RX(-0.75) @ T(0, 0, -0.003) @ RZ(an))
    # a wheel of lime on the rim
    lm = T(-0.040, 0.071, 0.020) @ RY(-0.6) @ RX(0.25); it.add(lathe([(0.0195, -0.002), (0.0205, 0.0), (0.0195, 0.002)], 30), M.plain('#5f9c2c', 0.4, 0.0008, 700), lm @ RX(math.pi / 2)); 
    for sgn in (1, -1):
        d = lathe([(0.0195, 0.002), (0.012, 0.0021), (0.004, 0.0021)], 30, cap1=True); d.src = [[(0.5 + d.v[i][0] / 0.04, 0.5 + d.v[i][2] / 0.04) for i in q] for q in d.f]; it.add(d, M.painted('lime', 'lime_h', 0.25, 0.0008), lm @ RX(math.pi / 2 * sgn))
    # parasol
    pm = T(-0.022, 0.066, -0.016) @ RZ(0.42) @ RX(-0.25); it.add(sweep([v3(0, -0.012, 0), v3(0, 0.074, 0)], 0.0011, 6), M.wood('#a87b45', '#d9b277'), pm); m = 8; N = 32; rings = []
    for r_, y in ((0.0, 0.071), (0.012, 0.067), (0.024, 0.0615), (0.036, 0.0535)):
        a = -np.arange(N) * TAU / N; fold = 1 - 0.07 * (0.5 - 0.5 * np.cos(m * a)); rings.append(np.stack([np.cos(a) * r_ * fold, y + 0.0035 * (r_ / 0.036) * (0.5 - 0.5 * np.cos(m * a)), np.sin(a) * r_ * fold], 1))
    up = grid(rings[::-1]); 
    for g, flip in ((up, 1), (grid([r - v3(0, 0.0006, 0) for r in rings]), 0)):
        g.src = [[(0.5 + g.v[i][0] / 0.074, 0.5 + g.v[i][2] / 0.074) for i in q] for q in g.f]; it.add(g, M.painted('parasol', rough=0.7), pm)
    for k_ in range(m): a = k_ * TAU / m; it.add(sweep([v3(0, 0.0655, 0), v3(math.cos(a) * 0.034, 0.0525, math.sin(a) * 0.034)], 0.0005, 4), M.wood('#a87b45', '#d9b277'), pm, 0.5)
    it.add(sphere(0.0024, 8, 6), M.plain('#e23350', 0.4), pm @ T(0, 0.075, 0))


def pictures():
    y, x = np.mgrid[0:128, 0:128] / 128.0; d = ((x * 2 + y * 2) % 1.0) < 0.5; picture('straw', np.where(d[..., None], hexc('#e8443c'), hexc('#fdf8ee')))
    y, x = (np.mgrid[0:256, 0:256] + 0.5) / 128 - 1; r = np.hypot(x, y); a = np.arctan2(y, x); seg = np.abs(((a / TAU * 9) % 1) - 0.5) * 2; q = np.random.default_rng(2)
    ves = np.sin(a * 9 * 5 + 6 * np.sin(r * 14)) * 0.5 + 0.5; col = np.array(hexc('#a9cf57')) * (0.8 + 0.3 * ves[..., None]); wall = (np.clip((seg - 0.86) / 0.08, 0, 1) + np.clip((0.12 - r) / 0.06, 0, 1) + np.clip((r - 0.86) / 0.06, 0, 1)).clip(0, 1)[..., None]
    picture('lime', (col * (1 - wall) + np.array(hexc('#eaf2c8')) * wall).clip(0, 1)); picture('lime_h', (0.5 + 0.3 * ves - 0.5 * wall[..., 0]).clip(0, 1), False)
    k = ((a / TAU * 8) % 1); base = np.where((np.floor(a / TAU * 8 + 100) % 2 == 0)[..., None], hexc('#ff7a59'), hexc('#ffd35c')); ring = (np.abs(r - 0.72) < 0.03)[..., None]; dots = (np.hypot((k - 0.5) * r * 0.8, r - 0.5) < 0.07)[..., None]
    c = np.where(ring | dots, hexc('#fff6e4'), base); c = np.where((np.minimum(k, 1 - k) * r < 0.012)[..., None], np.array(c) * 0.75, c); picture('parasol', c)


def skewer():
    """Grilled fish and peppers on bamboo, held by the lower end; `bit1` (at 0.205) and `bit0` (at 0.165) go with the bites."""
    it = item('skewer', 'food', 1.3); q = np.random.default_rng(21); it.add(sweep([v3(0, -0.092, 0), v3(0, 0.236, 0), v3(0, 0.250, 0)], [0.0027, 0.0025, 0.0004], 8), M.wood('#c79a5a', '#e6c88f', 0.6)); it.add(sweep([v3(0, 0.226, 0), v3(0, 0.2505, 0)], [0.0026, 0.0005], 8), M.plain('#3a2414', 0.8), density=0.6)
    def chunk(to, y, turn, k):
        ph = q.uniform(0, TAU, 6); lump = lambda p: p * (1 + 0.05 * np.sin(p[:, [1, 2, 0]] * 190 + ph[:3]) + 0.035 * np.sin(p[:, [2, 0, 1]] * 330 + ph[3:])); to.add(rbox(0.042 * k, 0.0285, 0.034 * k, 0.0095, 5).bend(lump), M.grilled(), T(0, y, 0) @ RY(turn) @ RZ(q.uniform(-0.12, 0.12)))
        for _ in range(9): a = q.uniform(0, TAU); it2 = v3(math.cos(a) * 0.0205 * k, y + q.uniform(-0.009, 0.009), math.sin(a) * 0.0165 * k); to.add(sphere(1, 6, 4).at(S(0.0011, 0.0004, 0.0008)), M.plain(['#3f7a2c', '#c9331f', '#f4e2b0'][int(q.integers(3))], 0.5), T(*it2) @ RY(-a) @ RZ(-math.pi / 2), 0.5)
    def slice_(to, y, col, turn): to.add(sphere(1, 26, 8).at(S(0.0170, 0.0058, 0.0155)).bend(lambda p: p + np.stack([0 * p[:, 0], 0.0016 * np.sin(p[:, 0] * 160), 0 * p[:, 0]], 1)), M.plain(col, 0.22, 0.0006, 260), T(0, y, 0) @ RY(turn))
    b0, b1 = it.child('skewer__bit0'), it.child('skewer__bit1')
    for to, y, k in ((it, 0.085, 1.0), (it, 0.125, 1.04), (b0, 0.165, 0.98), (b1, 0.205, 0.90)): chunk(to, y, q.uniform(-0.5, 0.5), k)
    for to, y, c in ((it, 0.0675, '#3f8f2f'), (it, 0.105, '#d8321f'), (b0, 0.145, '#f0b41e'), (b1, 0.185, '#3f8f2f')): slice_(to, y, c, q.uniform(0, 3))


def build():
    pictures(); skewer(); banana(); coconut(); halves(); coco_drink()
