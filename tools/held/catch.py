"""What goes with the catch and what the trading boat brings to wear (atlas `catch`, public/models/catch.glb): the stick for
roasting over the campfire, the bones that are left, a bamboo hat, an indigo neckerchief, round sunglasses and a camellia pin."""
from lib import *
import mats as M
from food import flower_petal, leaf_blade
from fish import fbm, ss


def roast_stick():
    """A whittled branch, 1.16 m: bark where it is held, pale wood and a point where the fish sits. Fist at the origin, tip along +Y."""
    it = item('roastStick', 'catch', 0.8, 50); y = np.linspace(-0.14, 1.02, 40)
    P = np.stack([0.004 * np.sin(y * 5.1 + 0.6) * ss(y, 0.1, 0.3), y, 0.004 * np.sin(y * 3.7) * ss(y, 0.1, 0.3)], 1); r = np.interp(y, [-0.14, 0.34, 0.36, 0.97, 1.02], [0.0088, 0.0074, 0.0060, 0.0042, 0.0006]); cut = 17
    it.add(sweep(P[:cut + 1], r[:cut + 1] * (1 + 0.05 * np.sin(np.arange(cut + 1) * 2.3)), 9), M.wood('#4a3222', '#7a563a', 0.8, 1, 1.6)); it.add(sweep(P[cut:], r[cut:], 9), M.wood('#caa56e', '#ead2a0', 0.6))
    for k in (4, 9, 13):          # stubs of twigs
        a = k * 2.1; d = norm(v3(math.cos(a), 0.7, math.sin(a))); it.add(sweep([P[k], P[k] + d * 0.013], [0.0050, 0.0036], 7), M.wood('#4a3222', '#7a563a', 0.8)); it.add(sphere(0.0034, 8, 5, 1).at(S(1, 0.4, 1)), M.wood('#caa56e', '#ead2a0', 0.7), aim(d, P[k] + d * 0.0132))
    it.dot('gripL', 0, 0.31, 0)


def bones():
    """What is left of a fish 1 m long, lying as the fish do: mouth at the origin, body along -X. The head and the tail stay on the fish itself."""
    it = item('fishBones', 'catch', 0.6, 60); ivory = M.plain('#f1e6cc', 0.42, 0.0004, 240); n = 24; X = np.linspace(-0.20, -0.90, n)
    it.add(sweep(np.stack([X, 0.004 * np.sin(X * 6), 0 * X], 1), 0.0075, 8), ivory)
    for k, x in enumerate(X):
        u = k / (n - 1); h = 0.115 * math.sin(math.pi * min(1, 0.22 + u * 0.80)) ** 0.8 + 0.012; it.add(sphere(1, 9, 6).at(S(0.0125, 0.0120 - 0.004 * u, 0.0120 - 0.004 * u)), ivory, T(x, 0.004 * math.sin(x * 6), 0))
        up = [v3(x, 0.006, 0), v3(x - 0.020, h * 0.55, 0), v3(x - 0.055, h, 0)]; it.add(sweep(smooth(up, 8), np.linspace(0.0044, 0.0012, 8), 6), ivory)
        if u < 0.55:              # ribs in pairs round the belly
            for s in (-1, 1): it.add(sweep(smooth([v3(x, -0.004, s * 0.006), v3(x - 0.018, -h * 0.40, s * 0.036), v3(x - 0.045, -h * 0.98, s * 0.014)], 9), np.linspace(0.0040, 0.0011, 9), 6), ivory)
        else: it.add(sweep(smooth([v3(x, -0.006, 0), v3(x - 0.020, -h * 0.55, 0), v3(x - 0.055, -h, 0)], 8), np.linspace(0.0042, 0.0012, 8), 6), ivory)


def bamboo_hat():
    """A wide pointed hat of split bamboo over leaves. Origin in the ring that sits on the head."""
    it = item('hatDouli', 'catch', 0.7, 50); n = 72; R, top, low = 0.225, 0.118, -0.050; rad = np.linspace(0, 1, 15); y = low + (top - low) * (1 - rad) ** 1.0 - 0.016 * np.sin(rad * math.pi) + 0.006 * (rad > 0.99)
    a = -np.arange(n) * TAU / n; ring = lambda r, yy, d=0.0: np.stack([np.cos(a) * (r + d), np.full(n, yy), np.sin(a) * (r + d)], 1)
    outer = grid([ring(R * q, v) for q, v in zip(rad[::-1], y[::-1])][:-1], cap1=True, chart=None); outer.src = [[((math.atan2(outer.v[i][2], outer.v[i][0]) / TAU) % 1, float(np.hypot(outer.v[i][0], outer.v[i][2]))) for i in f] for f in outer.f]
    outer.src = [[(u + 1 if max(q[0] for q in c) - u > 0.5 else u, v) for u, v in c] for c in outer.src]
    it.add(outer, M.wicker('#a77f3f', '#ecd08a', 44, 82)); inner = grid([ring(R * q, v - 0.004) for q, v in zip(rad, y)][1:], cap0=True); it.add(inner, M.leaf('#8a7a45', '#b5a262'))
    split, dark = M.wood('#b98d47', '#e2bd73', 0.4), M.wood('#5a3a1c', '#86592c', 0.4)
    for k in range(18):           # the ribs that hold the weave
        t = k * TAU / 18; P = np.array([v3(math.cos(t) * R * q, v + 0.0022, math.sin(t) * R * q) for q, v in zip(rad[1:], y[1:])]); it.add(sweep(P, 0.0017, 6), split, None, 0.8)
    for q, w in ((0.36, 0.0018), (0.68, 0.0018)): i = np.interp(q, rad, y); it.add(sweep(ring(R * q, i + 0.0036), w, 6, closed=True), dark)
    it.add(sweep(ring(R, y[-1] - 0.001), 0.0056, 8, closed=True), split); it.add(sweep(ring(R, y[-1] - 0.001, 0.0044), 0.0021, 6, closed=True), dark)
    for k in range(56): t = k * TAU / 56; p = v3(math.cos(t) * R, y[-1] - 0.001, math.sin(t) * R); it.add(torus(0.0064, 0.0010, 12, 5), M.thread('#7a2a22', 900), basis(v3(math.cos(t), 0, math.sin(t)), v3(0, 1, 0), v3(-math.sin(t), 0, math.cos(t)), p), 0.6)
    # a cap of dark bamboo and a red knot at the point
    it.add(lathe([(0.026, top - 0.018), (0.0245, top - 0.012), (0.013, top + 0.001), (0.0, top + 0.006)], 24), dark); it.add(sphere(0.0072, 14, 9), M.thread('#c02a24', 1500), T(0, top + 0.009, 0)); it.add(torus(0.0078, 0.0018, 18, 7), M.gold('#d9a441', 0.25), T(0, top + 0.0045, 0) @ RX(math.pi / 2))
    # head ring inside, and the indigo cord that hangs down behind the ears and meets under the chin
    b = -np.arange(48) * TAU / 48; it.add(strip(np.stack([np.cos(b) * 0.099, np.full(48, 0.004), np.sin(b) * 0.108], 1), 0.026, 0.003, (1, 0, 0), closed=True), M.cloth('#2f4f86', 0.85, 900, 0.5))
    cord = smooth([v3(0.099, -0.002, -0.004), v3(0.097, -0.055, 0.012), v3(0.076, -0.112, 0.042), v3(0.0, -0.148, 0.070), v3(-0.076, -0.112, 0.042), v3(-0.097, -0.055, 0.012), v3(-0.099, -0.002, -0.004)], 44); it.add(sweep(cord, 0.0022, 7), M.rope('#34578f', '#1e3360', 420, 2, 0.0006))
    it.add(sphere(0.0066, 12, 8), M.wood('#8a2a1e', '#b2402c', 0.25), T(0, -0.148, 0.070)); it.add(torus(0.0067, 0.0010, 16, 5), M.gold('#d9a441', 0.25), T(0, -0.148, 0.070) @ RX(math.pi / 2))


def indigo_picture():
    n = 512; x, y = np.meshgrid((np.arange(n) + .5) / n, 1 - (np.arange(n) + .5) / n); c = np.ones((n, n, 3)) * np.array(hexc('#1d3c78')) * (0.86 + 0.26 * fbm(4, 7, 7, 4, x, y))[..., None]; m = np.zeros((n, n))
    def flower(cx, cy, r, k):
        for ox in (-1, 0, 1):
            for oy in (-1, 0, 1):
                dx, dy = x - cx - ox, y - cy - oy; d = np.hypot(dx, dy); a = np.arctan2(dy, dx); edge = r * (0.66 + 0.34 * np.abs(np.cos(a * k / 2))); p = ss(edge - d, 0, 0.004) * ss(d, r * 0.20, r * 0.27); vein = 1 - 0.9 * (np.abs(np.sin(a * k / 2)) < 0.10) * (d > r * 0.3); m[:] = np.maximum(m, p * vein); m[:] = np.maximum(m, ss(r * 0.12 - d, 0, 0.004))
    flower(0.25, 0.25, 0.15, 6); flower(0.75, 0.75, 0.15, 6); flower(0.75, 0.25, 0.085, 5); flower(0.25, 0.75, 0.085, 5)
    u, v = (x * 16) % 1 - 0.5, (y * 16) % 1 - 0.5; dots = ss(0.17 - np.hypot(u, v), 0, 0.05); far = np.ones((n, n))
    for cx, cy, r in ((.25, .25, .18), (.75, .75, .18), (.75, .25, .115), (.25, .75, .115)): far *= ss(np.hypot(x - cx, y - cy), r, r + 0.01)
    m = np.maximum(m, dots * far); c = c * (1 - 0.93 * m[..., None]) + np.array(hexc('#eef1f4')) * 0.93 * m[..., None]; picture('indigo', c.clip(0, 1)); picture('indigo_h', 0.5 + 0.5 * np.sin(x * TAU * 90) * np.sin(y * TAU * 90), False)


def _sheet(rows, su, sv, thick=0.0016):
    """Cloth between rows of points, both faces; the picture repeats every su, sv of the way."""
    m, n = len(rows), len(rows[0]); V = np.vstack(rows); G = np.array(rows); du = np.gradient(G, axis=1); dv = np.gradient(G, axis=0); N = np.cross(du, dv); N /= np.linalg.norm(N, axis=2)[..., None] + 1e-9; N = N.reshape(-1, 3); f, src = [], []
    for j in range(m - 1):
        for i in range(n - 1): f.append((j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i)); src.append([(p / (n - 1) * su, q / (m - 1) * sv) for p, q in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))])
    return Geo(V + N * thick / 2, f, None, src) + Geo(V - N * thick / 2, [q[::-1] for q in f], None, [q[::-1] for q in src])


def neckerchief():
    """Blue calico, folded to a triangle and knotted at the back; it lies on the shoulders like the garland. Origin at the garland's."""
    it = item('scarfIndigo', 'catch', 0.8, 60); indigo_picture(); blue = M.painted('indigo', 'indigo_h', 0.82, 0.0002, None, 0.0, 'REPEAT'); n = 96
    neck = lambda t: (lambda f: v3(math.sin(t) * (0.079 + 0.004 * f), 0.060 - 0.036 * f * f, math.cos(t) * 0.068 + 0.004 + 0.020 * f))(0.5 + 0.5 * math.cos(t))
    rows = []
    for k in range(17):           # the rolled edge round the neck: a soft tube with folds running along it
        a = k / 16 * TAU; q = []
        for i in range(n + 1):
            t = i / n * TAU; p = neck(t); o = norm(v3(math.sin(t), 0.0, math.cos(t))); r = 0.0135 * (1 + 0.16 * math.sin(3 * a + 5 * t) + 0.08 * math.sin(5 * a - 7 * t)); q.append(p + o * math.cos(a) * r * 0.80 + v3(0, 1, 0) * math.sin(a) * r * 1.15)
        rows.append(np.array(q))
    it.add(_sheet(rows[::-1], 6.0, 1.0, 0.0004), blue)
    # the triangle on the chest, in soft folds that run to its point
    rows = []; m = 16
    for j in range(m + 1):
        v = j / m; q = []
        for i in range(37):
            s = i / 36 * 2 - 1; t = s * 1.30 * (1 - 0.95 * v); p = neck(t); o = norm(v3(math.sin(t), 0, math.cos(t))); d = 0.150 * v
            fold = 0.0042 * math.sin(s * 11 + 0.8) * math.sin(min(1, v * 1.6) * math.pi * 0.5) * (1 - 0.55 * v)
            w = v3(p[0] * (1 - 0.10 * v), p[1] - 0.006 - d, p[2] + 0.014 + 0.030 * v ** 0.7 - 0.014 * v * v) + o * fold; q.append(w)
        rows.append(np.array(q))
    it.add(_sheet(rows, 2.4, 1.6), blue); hem = np.vstack([np.array([r[0] for r in rows]), np.array([r[-1] for r in rows[::-1]])]); it.add(sweep(hem, 0.0013, 6), M.thread('#e8edf2', 700))
    # the knot at the nape, with two short ends
    b = neck(math.pi) + v3(0, -0.002, -0.013); it.add(sphere(1, 16, 11).at(S(0.017, 0.013, 0.012)), M.cloth('#234684', 0.85, 900, 1.2), T(*b))
    for s in (-1, 1):
        rows = [np.array([b + v3(s * (0.008 + 0.052 * v) + 0.015 * u * (0.5 + v) * 0.55, -0.004 - 0.050 * v ** 1.2 - 0.013 * u * (0.5 + v), -0.004 - 0.010 * math.sin(v * 3) + 0.004 * math.sin(u * 5 + v * 4)) for u in np.linspace(-1, 1, 9)]) for v in np.linspace(0, 1, 10)]; it.add(_sheet(rows, 0.5, 1.0), blue)


def round_shades():
    """Little round sunglasses in silver wire. Origin between the lenses on the nose; they face +Z."""
    it = item('glassesRound', 'catch', 2.6); gl = it.child('glassesRound__lens', mat='lens'); wire = M.steel('#dfe4e8', 0.16, 0.2, 0.2); t = np.arange(48) * TAU / 48; O = np.stack([np.cos(t) * 0.0205, np.sin(t) * 0.0205, 0 * t], 1); dome = lambda p: p - v3(0, 0, 1) * (np.hypot(p[:, 0], p[:, 1])[:, None] ** 2 * 5.0) + v3(0, 0, 0.0022)
    for s in (-1, 1):
        A = T(s * 0.0325, -0.003, 0) @ RY(s * 0.17) @ RX(0.05); it.add(sweep(O, 0.00115, 8, closed=True, up=(0, 0, 1)).bend(dome), wire, A); it.add(sweep(O * 0.955, 0.0005, 5, closed=True, up=(0, 0, 1)).bend(dome), M.gold('#c9a04a', 0.25), A)
        for z, fl in ((0.0002, False), (-0.0008, True)): rg = [O * k + v3(0, 0, z) for k in (1.0, 0.75, 0.45, 0.15)]; g = grid(rg if not fl else [r[::-1] for r in rg], cap1=True).bend(dome); g.uv = [[(0.5 + g.v[i][0] / 0.044, 0.5 + g.v[i][1] / 0.044) for i in q] for q in g.f]; gl.add(g, M.plain('#22323c', 0.05), A)
        hin = (A @ np.r_[dome(np.array([[s * 0.0215, 0.0030, 0]]))[0], 1])[:3]; it.add(drum(0.0018, 0.0058, 0.0004, 12), wire, T(*hin)); ear = v3(s * 0.0745, 0.0015, -0.098)
        it.add(sweep(smooth([hin, hin + v3(s * 0.0060, 0, -0.003), v3(s * 0.0720, 0.0025, -0.050), ear, ear + v3(-s * 0.001, -0.014, -0.012), ear + v3(-s * 0.003, -0.026, -0.013)], 40), 0.00095, 7), wire); it.add(sweep(smooth([ear + v3(0, 0.0002, 0.006), ear, ear + v3(-s * 0.001, -0.014, -0.012), ear + v3(-s * 0.003, -0.0265, -0.013)], 18), 0.0020, 8), M.plain('#6b1f1a', 0.2))
        it.add(sphere(1, 10, 7).at(S(0.0026, 0.0046, 0.0014)), M.plain('#e8e4da', 0.15), T(s * 0.0095, -0.0085, -0.0045) @ RY(s * 0.7)); it.add(sweep(smooth([v3(s * 0.0095, -0.0075, -0.0040), v3(s * 0.0110, -0.004, -0.0060), v3(s * 0.0125, -0.002, -0.0008)], 8), 0.0005, 5), wire)
    it.add(sweep(smooth([v3(-0.0125, 0.0010, 0.0010), v3(-0.006, 0.0050, 0.0036), v3(0, 0.0058, 0.0046), v3(0.006, 0.0050, 0.0036), v3(0.0125, 0.0010, 0.0010)], 20), 0.0011, 8), wire)


def camellia_pin():
    """A silk camellia on a silver hairpin, behind the left ear, facing outwards (+X) and a little forwards."""
    it = item('pinCamellia', 'catch', 1.5, 60); B = RY(math.pi / 2 - 0.45); q = np.random.default_rng(12)
    for ring, (k, r, open_, z) in enumerate(((7, 0.0310, 0.30, 0.0), (6, 0.0270, 0.55, 0.0020), (6, 0.0215, 0.85, 0.0038), (5, 0.0150, 1.12, 0.0050), (3, 0.0100, 1.30, 0.0056))):
        for i in range(k): it.add(flower_petal(r, r * 1.08, 0.70, 11, 12, ruffle=0.0005, seed=i * 1.7 + ring), M.petal('#c81e3a', '#ff7f92' if ring else '#f2566f', '#7a0a1e', 0.5), B @ T(0, 0, z) @ RZ(i * TAU / k + ring * 0.52 + q.uniform(-0.06, 0.06)) @ T(0, 0.0012, 0) @ RX(open_))
    for i in range(9): t = i * 2.4; it.add(sphere(0.00125, 7, 5), M.plain('#ffd84a', 0.5), B @ T(math.cos(t) * 0.0011 * math.sqrt(i), math.sin(t) * 0.0011 * math.sqrt(i), 0.0125))
    for an, l in ((2.3, 0.050), (-2.4, 0.044), (0.5, 0.036)): it.add(leaf_blade(l, 0.022, 0.18), M.leaf('#1f5a32', '#3f8a4a'), B @ T(0, 0, -0.004) @ RZ(an) @ T(0, 0.006, 0) @ RX(-0.1))
    # the pin runs back into the hair; two strings of pearls hang from the flower
    silver = M.steel('#e4e8ec', 0.14, 0.2, 0.2); it.add(sweep(smooth([v3(-0.004, 0.004, 0.012), v3(-0.007, 0.006, -0.020), v3(-0.012, 0.010, -0.062)], 16), np.linspace(0.0017, 0.0008, 16), 7), silver); it.add(lathe([(0.0, -0.0010), (0.0100, -0.0010), (0.0110, 0.0002), (0.0100, 0.0012), (0.0, 0.0012)], 20), silver, B @ T(0, 0, -0.005) @ RX(math.pi / 2))
    for s, m in ((-0.007, 5), (0.006, 7)):
        p = v3(0.006, -0.022, s); it.add(sweep([v3(0.004, -0.006, s * 0.6), p], 0.0004, 4), silver)
        for i in range(m): it.add(sphere(0.0021, 10, 7), M.plain('#f7efe6', 0.12), T(*(p + v3(0, -0.0046 * i, 0))))
        it.add(sphere(1, 10, 8).at(S(0.0026, 0.0044, 0.0026)), M.gem('#c4152c'), T(*(p + v3(0, -0.0046 * m - 0.0014, 0))))


def build():
    roast_stick(); bones(); bamboo_hat(); neckerchief(); round_shades(); camellia_pin()
