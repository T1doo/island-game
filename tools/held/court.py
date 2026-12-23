"""Bamboo flute, harmonica, erhu with its bow, pipa, and the rack of bronze bells (atlas `court`, public/models/court.glb), with what they
wait on. Everything that has strings is drawn in the space of its strings, as in strings.py: +Y to the head, +Z out of the front, +X from
the lowest string to the highest. Holes, strings and bells tell the game where they are through `extras`, so numbers live only here."""
import json

from lib import *
import mats as M
from strings import _ring, _solid, outline

A = 'court'
NATURAL = (0, 2, 4, 5, 7, 9, 11)
rose = lambda: M.wood('#35130c', '#7c3a1e', 0.18, 1, 0.45)
lacquer = lambda c='#1d1210': M.plain(c, 0.16)
bronze = lambda: M.gold('#a87c3a', 0.34, 1.2)


def poly(P): return [(q[0], q[1]) for q in P]


# ------------------------------------------------------------------------------- flute
def tassel(it, at, down, s=1.0, col='#b3202a', knot=True):
    """A knot and a tassel hanging the way `down` points."""
    F = aim(-np.asarray(down, float), at); red, gold, jade = M.thread(col, 900, 0.3), M.gold('#e0b050', 0.2), M.plain('#7fb99a', 0.12)
    it.add(sweep([v3(0, 0, 0), v3(0, -0.030 * s, 0)], 0.0010 * s, 6), red, F)
    if knot:
        for k in range(4): a = math.pi / 4 + k * math.pi / 2; it.add(torus(0.0052 * s, 0.0011 * s, 16, 6), red, F @ T(math.cos(a) * 0.0062 * s, (-0.038 + math.sin(a) * 0.0062) * s, 0), 0.7)
        it.add(rbox(0.0090 * s, 0.0090 * s, 0.0030 * s, 0.001 * s, 2), red, F @ T(0, -0.038 * s, 0) @ RZ(math.pi / 4))
    it.add(sphere(0.0058 * s, 16, 10), jade, F @ T(0, -0.056 * s, 0)); it.add(lathe([(0.0030 * s, 0.004 * s), (0.0058 * s, 0.002 * s), (0.0062 * s, -0.004 * s), (0.0050 * s, -0.007 * s)], 18, True, True), gold, F @ T(0, -0.066 * s, 0))
    for r, n in ((0.0044, 12), (0.0022, 7)):
        for k in range(n): a = k * TAU / n; p = v3(math.cos(a) * r * s, -0.070 * s, math.sin(a) * r * s); it.add(sweep([p, p * (1.25, 1, 1.25) + (0, -0.030 * s, 0), p * (1.35, 1, 1.35) + (0, (-0.066 - 0.003 * (k % 3)) * s, 0)], 0.0011 * s, 5), red, F, 0.45)


def dizi():
    """Origin at the mouth hole on the tube's upper side, +Y to the far end, +Z out of the holes."""
    it = item('dizi', A, 1.9, 40); r = 0.0118; lo, hi = -0.150, 0.440; cane, dark, silk = M.wood('#a87a35', '#dfbd6e', 0.26, 1, 0.4), M.plain('#130c08', 0.7), M.thread('#241512', 1500, 0.3); bone, gold = M.plain('#efe6cf', 0.24), M.gold('#cda04a', 0.25)
    knots = (-0.095, 0.110, 0.312); ys = np.unique(np.concatenate([np.linspace(lo, hi, 40), [k + d for k in knots for d in (-0.004, -0.0012, 0.0, 0.0012, 0.004)]]))
    prof = [(r * (1 - 0.05 * (y - lo) / (hi - lo)) * (1 + sum(0.05 * math.exp(-((y - k) / 0.0016) ** 2) - 0.03 * math.exp(-((y - k - 0.0034) / 0.0012) ** 2) for k in knots)), y) for y in ys]; C = T(0, 0, -r)
    it.add(lathe(prof, 26), cane, C)
    it.add(lathe([(0.0068, 0), (r * 1.09, 0.0), (r * 1.10, 0.0035), (r * 1.04, 0.0120), (r * 0.98, 0.0125)], 26), bone, C @ T(0, lo - 0.0006, 0))
    it.add(lathe([(r * 0.93, -0.0125), (r * 0.99, -0.0120), (r * 1.05, -0.0035), (r * 1.04, 0), (0.0068, 0)], 26), bone, C @ T(0, hi + 0.0006, 0))
    # bands of black silk, a gold thread at each end
    for y, w in ((-0.128, 0.010), (-0.060, 0.007), (-0.034, 0.007), (0.034, 0.008), (0.098, 0.007), (0.128, 0.006), (0.2135, 0.007), (0.300, 0.008), (0.350, 0.006), (0.400, 0.010)):
        it.add(lathe([(r * 0.98, -w / 2), (r * 1.035, -w / 2 + 0.0006), (r * 1.035, w / 2 - 0.0006), (r * 0.98, w / 2)], 26), silk, C @ T(0, y, 0)); [it.add(torus(r * 1.03, 0.0005, 26, 5), gold, C @ T(0, y + s * w / 2, 0) @ RX(math.pi / 2), 0.6) for s in (-1, 1)]
    holes = [0.148, 0.173, 0.198, 0.229, 0.254, 0.279]
    for y, a, b in [(0, 0.0050, 0.0062), (0.072, 0.0042, 0.0050)] + [(h, 0.0040, 0.0050) for h in holes] + [(0.336, 0.0036, 0.0046), (0.366, 0.0036, 0.0046)]:
        n = 26; t = np.arange(n) * TAU / n; surf = lambda k, up: np.stack([np.cos(t) * a * k, y + np.sin(t) * b * k, np.sqrt(np.maximum(0, (r * 1.0) ** 2 - (np.cos(t) * a * k) ** 2)) - r + up], 1)
        it.add(_front(grid([surf(1.10, 0.0001), surf(1.0, 0.0006), surf(0.86, -0.0002)])), M.wood('#7d551f', '#a87a3a', 0.3, 1, 0.3), None, 1.0); it.add(_front(grid([surf(0.90, 0.0002), surf(0.45, -0.0001), surf(0.02, -0.0001)])), dark if y != 0.072 else M.plain('#e9e0c4', 0.35), None, 0.8)
    tassel(it, (0, 0.366, -2 * r), (0, 0.0, -1), 1.0); it.extras['pipe'] = json.dumps(dict(holes=holes, r=r, low=lo, high=hi))


def _front(g):
    f = g.f[0]; n = np.cross(g.v[f[1]] - g.v[f[0]], g.v[f[2]] - g.v[f[0]]); return g if n[2] > 0 else g.flip()


# ------------------------------------------------------------------------------- harmonica
def harmonica():
    """Origin in the middle of the side that is blown into, +Z to the lips, low notes at -X."""
    it = item('harmonica', A, 3.0, 40); W, D = 0.102, 0.0270; pear, chrome, brass, dark = M.wood('#6d3417', '#a5602f', 0.3, 0, 0.4), M.steel('#e2e6ea', 0.10, 0.25, 0.35), M.gold('#d6ab55', 0.2), M.plain('#120c08', 0.8)
    it.add(rbox(W, 0.0074, D, 0.0022, 3), pear, T(0, 0, -D / 2)); [it.add(rbox(W - 0.002, 0.0011, D - 0.0008, 0.0004, 1), brass, T(0, s * 0.0042, -D / 2)) for s in (-1, 1)]; holes = [(-4.5 + i) * 0.0076 for i in range(10)]
    for x in holes: it.add(rbox(0.0048, 0.0052, 0.0006, 0.0004, 1), dark, T(x, 0, 0.0001), 0.7)
    for s in (-1, 1):
        prof = [(-0.0035, 0.0047), (-0.0045, 0.0072), (-0.0075, 0.0102), (-0.0125, 0.0116), (-0.0190, 0.0112), (-0.0250, 0.0094), (-0.0262, 0.0088)]; rings = []
        for x in np.concatenate([[-W / 2 + 0.004], np.linspace(-W / 2 + 0.0055, W / 2 - 0.0055, 22), [W / 2 - 0.004]]):
            k = 0.0 if abs(x) > W / 2 - 0.0045 else 1.0; e = min(1.0, (W / 2 - 0.004 - abs(x)) / 0.010); h = k * math.sqrt(max(0, 1 - (1 - e) ** 2)) if e < 1 else 1.0
            rings.append([v3(x, 0.0047 + (y - 0.0047) * h, z) for z, y in prof])
        g = grid(rings, closed_u=False); n = np.cross(g.v[g.f[60][1]] - g.v[g.f[60][0]], g.v[g.f[60][2]] - g.v[g.f[60][0]]); g = g if n[1] > 0 else g.flip(); back = grid([[q + (0, -0.0006, 0) for q in R] for R in rings], closed_u=False); m = np.cross(back.v[back.f[60][1]] - back.v[back.f[60][0]], back.v[back.f[60][2]] - back.v[back.f[60][0]]); back = back if m[1] < 0 else back.flip()
        F = np.eye(4) if s > 0 else RZ(math.pi); it.add(g, chrome, F, 1.2); it.add(back, chrome, F, 0.3)
        # three waves and a sun, stamped into the cover
        up = lambda z: float(np.interp(-z, [-q[0] for q in prof], [q[1] for q in prof]))
        for j, z in enumerate((-0.0105, -0.0135, -0.0165)): it.add(sweep([v3(x, up(w) + 0.0001, w) for x in np.linspace(-0.030, 0.014, 46) for w in (z + 0.0009 * math.sin(x * 420 + j),)], 0.00035, 5), brass, F, 0.7)
        disc = grid([[v3(0.026 + math.cos(a) * 0.0040 * k, up(-0.0138 + math.sin(a) * 0.0040 * k) + h, -0.0138 + math.sin(a) * 0.0040 * k) for a in np.arange(24) * TAU / 24] for k, h in ((1.0, -0.0003), (0.96, 0.0003), (0.6, 0.0004), (0.02, 0.0004))]); m = np.cross(disc.v[disc.f[0][1]] - disc.v[disc.f[0][0]], disc.v[disc.f[0][2]] - disc.v[disc.f[0][0]])
        it.add(disc if m[1] > 0 or m[0] * (disc.v[disc.f[0][0]][0] - 0.026) > 0 else disc.flip(), brass, F, 0.9)
        for a in np.arange(10) * TAU / 10: it.add(sweep([v3(0.026 + math.cos(a) * q, up(-0.0138 + math.sin(a) * q) + 0.0001, -0.0138 + math.sin(a) * q) for q in (0.0050, 0.0061, 0.0072)], 0.00035, 5), brass, F, 0.6)
        for x in (-W / 2 + 0.0022, W / 2 - 0.0022): it.add(sphere(0.0011, 10, 6), brass, F @ T(x, 0.0050, -0.018), 0.6)
    it.extras['harp'] = json.dumps(dict(holes=holes, wide=W, deep=D))


def harp_case():
    """Its box, open on a small wooden crate-table; `seat`: where the harmonica lies."""
    it = item('harp_case', A, 0.9, 40); oak, pale = M.wood('#6b4424', '#a87443', 0.5, 0, 0.8), M.wood('#8a5f36', '#c39661', 0.5, 0, 0.8); blue, felt, brass = M.leather('#22424f', 0.42, 0.6), M.felt('#8c2f2a'), M.gold('#c99a45', 0.25); H = 0.400
    for i in range(4): it.add(rbox(0.300, 0.020, 0.0660, 0.004, 2), pale, T(0, H - 0.010, -0.105 + i * 0.070))
    for x in (-0.125, 0.125):
        for z in (-0.105, 0.105): it.add(rbox(0.030, H - 0.020, 0.030, 0.004, 2), oak, T(x, (H - 0.020) / 2, z))
        for y in (0.075, H - 0.045): it.add(rbox(0.022, 0.040, 0.180, 0.003, 2), oak, T(x, y, 0))
    for z in (-0.105, 0.105):
        for y in (0.075, H - 0.045): it.add(rbox(0.220, 0.040, 0.020, 0.003, 2), oak, T(0, y, z)); [it.add(sphere(0.0035, 8, 5), brass, T(x, y, z + math.copysign(0.011, z)), 0.5) for x in (-0.095, 0.095)]
    B = T(0.01, H, 0.02) @ RY(0.22); w, d, h = 0.128, 0.052, 0.022
    it.add(rbox(w, 0.004, d, 0.0015, 2), blue, B @ T(0, 0.002, 0)); [it.add(rbox(w, h, 0.004, 0.0015, 2), blue, B @ T(0, h / 2, s * (d / 2 - 0.002))) for s in (-1, 1)]; [it.add(rbox(0.004, h, d - 0.006, 0.0015, 2), blue, B @ T(s * (w / 2 - 0.002), h / 2, 0)) for s in (-1, 1)]; it.add(rbox(w - 0.008, 0.006, d - 0.008, 0.002, 2), felt, B @ T(0, 0.0065, 0))
    L = B @ T(0, h, -d / 2) @ RX(-1.15); it.add(rbox(w, 0.004, d, 0.0015, 2), blue, L @ T(0, 0.008, d / 2)); it.add(rbox(w - 0.010, 0.002, d - 0.010, 0.0008, 1), felt, L @ T(0, 0.0055, d / 2)); [it.add(rbox(w if a else 0.004, 0.008, 0.004 if a else d, 0.0012, 1), blue, L @ T(0 if a else q * (w / 2 - 0.002), 0.004, (d / 2 + q * (d / 2 - 0.002)) if a else d / 2)) for a in (0, 1) for q in (-1, 1)]
    it.add(rbox(0.012, 0.010, 0.003, 0.001, 2), brass, B @ T(0, h - 0.003, d / 2 + 0.001)); p = B @ np.array([0, 0.0095 + 0.0118, 0.0135, 1.0]); it.extras['seat'] = json.dumps(dict(at=[round(float(c), 4) for c in p[:3]], rot=[0, 0.22, 0]))


# ------------------------------------------------------------------------------- erhu
def hexagon(r, z, soft=0.18, n=8):
    """Six flat sides with softened corners, one flat on top."""
    P = []
    for k in range(6):
        a = math.pi / 6 + k * math.pi / 3 - math.pi / 6; c0 = v3(math.cos(a) * r, math.sin(a) * r, 0); prev = v3(math.cos(a - math.pi / 3) * r, math.sin(a - math.pi / 3) * r, 0); nxt = v3(math.cos(a + math.pi / 3) * r, math.sin(a + math.pi / 3) * r, 0); u, w = c0 + (prev - c0) * soft, c0 + (nxt - c0) * soft
        for t in np.linspace(0, 1, n): P.append(u * (1 - t) ** 2 + c0 * 2 * t * (1 - t) + w * t * t)
    return np.array(P) + (0, 0, z)


def erhu():
    """Origin on the strings over the bridge in the middle of the skin. The neck stands behind the strings, the bow goes between them."""
    it = item('erhu', A, 1.5, 38); wood_, bone, gold, black = rose(), M.plain('#efe5cb', 0.26), M.gold('#c9a050', 0.24), M.plain('#140d0a', 0.3); N, Z0, back = 0.385, -0.0125, -0.1420; axis = -0.0420; R = 0.0480
    # ---- the sound box: skin in front, a carved window behind
    prof = [(0.985, Z0 - 0.0006), (1.03, Z0 - 0.0030), (1.03, Z0 - 0.0120), (0.985, Z0 - 0.0150), (0.95, Z0 - 0.045), (0.945, Z0 - 0.080), (0.985, back + 0.016), (1.02, back + 0.012), (1.02, back + 0.002), (1.0, back)]
    g = grid([hexagon(R * k, z) for k, z in prof][::-1]); it.add(_outz(g), wood_); it.add(_front(grid([hexagon(R * k, Z0 + d) for k, d in ((0.985, -0.0006), (0.90, 0.0), (0.55, 0.0004), (0.2, 0.0005), (0.01, 0.0005))])), M.scaly('#6b5a34', '#cfc39a', '#2c2114'), None, 1.6)
    it.add(sweep(hexagon(R * 1.034, Z0 - 0.0165), 0.0009, 6, closed=True, up=(0, 0, 1)), gold, None, 0.7); it.add(sweep(hexagon(R * 1.024, back + 0.0175), 0.0009, 6, closed=True, up=(0, 0, 1)), gold, None, 0.7)
    it.add(grid([hexagon(R * k, z) for k, z in ((1.0, back), (0.80, back), (0.80, back + 0.010))]).flip(), wood_); it.add(_back(grid([hexagon(R * k, back + 0.010) for k in (0.80, 0.4, 0.01)])), black, None, 0.4)
    for k in range(6): a = k * math.pi / 3; it.add(sweep([v3(math.cos(a) * R * 0.30, math.sin(a) * R * 0.30, back + 0.004), v3(math.cos(a) * R * 0.80, math.sin(a) * R * 0.80, back + 0.004)], 0.0016, 6), wood_, None, 0.7); it.add(torus(R * 0.150, 0.0013, 20, 6), wood_, T(math.cos(a + math.pi / 6) * R * 0.50, math.sin(a + math.pi / 6) * R * 0.50, back + 0.004), 0.7)
    it.add(torus(R * 0.30, 0.0017, 30, 6), wood_, T(0, 0, back + 0.004), 0.7); it.add(torus(R * 0.14, 0.0013, 20, 6), wood_, T(0, 0, back + 0.004), 0.7)
    # ---- neck, its crescent head bent back, the foot under the box
    rod = [(0.0, -0.0640), (0.0070, -0.0635), (0.0085, -0.0600), (0.0085, -0.0480)]; it.add(lathe(rod + [(0.0085, -0.030)], 20), wood_, T(0, 0, axis)); it.add(rbox(0.0360, 0.0110, 0.0560, 0.0030, 2), wood_, T(0, -0.0475, axis)); it.add(rbox(0.0300, 0.0040, 0.0500, 0.0012, 2), bone, T(0, -0.0545, axis))
    H = 0.600; line = smooth([v3(0, 0.030, axis), v3(0, 0.300, axis), v3(0, 0.480, axis), v3(0, H, axis), v3(0, H + 0.030, axis - 0.004), v3(0, H + 0.052, axis - 0.020), v3(0, H + 0.058, axis - 0.040)], 60); rr = [0.0084 if q[1] < H - 0.02 else 0.0084 - 0.0010 * min(1, (q[1] - H + 0.02) / 0.08) for q in line]; it.add(sweep(line, rr, 18, up=(1, 0, 0), squash=(1.0, 1.12)), wood_)
    it.add(sphere(0.0104, 18, 12).at(S(1, 1, 0.8)), bone, T(0, H + 0.0585, axis - 0.0440)); it.add(torus(0.0086, 0.0009, 20, 6), gold, T(0, H + 0.0575, axis - 0.0370), 0.7)
    for y in (H - 0.012, 0.455, N + 0.030): it.add(torus(0.0089, 0.0008, 24, 6), gold, T(0, y, axis) @ RX(math.pi / 2), 0.7)
    pegs = []
    for i, y in enumerate((0.560, 0.500)):          # the lower string on the upper peg; both stand out to the back
        P = T(0, y, axis) @ RX(-math.pi / 2); prof = [(0.0036, -0.0150), (0.0040, 0.0), (0.0048, 0.0120), (0.0050, 0.0200), (0.0095, 0.0300), (0.0110, 0.0450), (0.0100, 0.0620), (0.0070, 0.0740), (0.0050, 0.0770), (0.0, 0.0775)]
        it.add(lathe(prof, 24, wobble=lambda a, k: 1 + (0.07 * math.cos(a * 8) if 4 <= k <= 7 else 0)), wood_, P); it.add(lathe([(0.0050, 0.076), (0.0046, 0.079), (0, 0.0805)], 16), bone, P, 0.7); it.add(lathe([(0.0039, -0.0148), (0.0036, -0.0170), (0, -0.0172)], 14), bone, P, 0.6)
        pegs.append([(-0.0036, 0.0036)[i], y, round(axis + 0.0125, 5)])
        for k in range(5): it.add(torus(0.0040, 0.0006, 14, 5), M.steel('#d9dcdf', 0.2), P @ T(0, -0.0105 - 0.0011 * k, 0) @ RX(math.pi / 2), 0.4)
    # ---- the loop that draws the strings to the neck, the bridge, and the felt under the strings
    cord = M.thread('#e7dcc0', 1300, 0.4)
    for d in (-0.0010, 0.0004, 0.0018): it.add(sweep(smooth([v3(-0.0088, N + d, axis), v3(-0.0074, N + d, -0.014), v3(-0.0050, N + d, 0.0010), v3(0, N + d, 0.0016), v3(0.0050, N + d, 0.0010), v3(0.0074, N + d, -0.014), v3(0.0088, N + d, axis), v3(0, N + d, axis - 0.0090)], 40, closed=True), 0.0007, 6, closed=True), cord, None, 0.6)
    it.add(plate([(-0.0115, -0.0055), (0.0115, -0.0055), (0.0085, 0.0010), (0.0050, 0.0018), (0, 0.0002), (-0.0050, 0.0018), (-0.0085, 0.0010)], 0.0060, 0.0008, 2), M.wood('#a9793c', '#dcb477', 0.4, 0, 0.5), T(0, 0, Z0) @ RX(math.pi / 2) @ T(0, 0.0055, 0) @ S(1, 1.0, 1)); it.add(rbox(0.0150, 0.0060, 0.0060, 0.002, 2), M.felt('#7d2a22'), T(0, 0.0230, Z0 + 0.0032))
    it.extras['neck'] = json.dumps(dict(nut=N, bridge=0.0, tail=[-0.0560, -0.0190], gauge=[0.00060, 0.00042], wide=[0.0098, 0.0098], pegs=pegs, back=axis - 0.0085, depth=0.13)); it.extras['bow'] = json.dumps(dict(y=round(R * 0.866 * 1.03 + 0.0045, 4), axis=axis, rod=0.0086)); it.dot('foot', 0, -0.0640, axis)


def _outz(g):
    f = g.f[len(g.f) // 2]; c = np.mean([g.v[i] for i in f], 0); n = np.cross(g.v[f[1]] - g.v[f[0]], g.v[f[2]] - g.v[f[0]]); return g if float(np.dot(n * (1, 1, 0), c)) > 0 else g.flip()


def _back(g):
    f = g.f[0]; n = np.cross(g.v[f[1]] - g.v[f[0]], g.v[f[2]] - g.v[f[0]]); return g if n[2] < 0 else g.flip()


def erhu_bow():
    """Origin on the hair where the hand holds it, +Y along the hair to the tip, the stick on the +Z side."""
    it = item('erhu_bow', A, 1.3, 40); cane, hair, black, bone = M.wood('#9a6c30', '#d6b063', 0.28, 1, 0.5), M.thread('#f1ebdd', 420, 0.45), M.plain('#1a120e', 0.24), M.plain('#efe5cb', 0.26); L = 0.700
    stick = smooth([v3(0, -0.095, 0.0230), v3(0, 0.0, 0.0250), v3(0, 0.20, 0.0330), v3(0, 0.42, 0.0350), v3(0, 0.62, 0.0260), v3(0, 0.71, 0.0100), v3(0, 0.735, 0.0020)], 60); it.add(sweep(stick, [0.0042 - 0.0012 * k / 59 for k in range(60)], 12), cane)
    for y in (0.13, 0.33, 0.53): i = int(np.argmin([abs(q[1] - y) for q in stick])); it.add(torus(0.0040, 0.0007, 16, 6), cane, T(*stick[i]) @ RX(math.pi / 2), 0.6)
    it.add(strip([v3(0, y, 0.0) for y in np.linspace(-0.035, L + 0.028, 30)], 0.0062, 0.0014, (0, 0, 1)), hair, None, 1.2)
    it.add(rbox(0.0110, 0.0400, 0.0240, 0.0035, 3), black, T(0, -0.0500, 0.0110)); it.add(lathe([(0.0046, -0.010), (0.0052, 0.0), (0.0046, 0.012), (0.0, 0.0135)], 16), bone, T(0, -0.0950, 0.0230) @ RX(math.pi)); it.add(lathe([(0.0034, -0.006), (0.0044, 0.0), (0.0030, 0.008), (0, 0.009)], 14), bone, T(*stick[-1]), 0.7)
    for k in range(6): it.add(torus(0.0047, 0.0007, 16, 5), M.thread('#a3242a', 1200), T(0, 0.012 + k * 0.0013, 0.0254) @ RX(math.pi / 2), 0.5)
    it.extras['hair'] = json.dumps([0.045, L])


def erhu_stand():
    """A low foot of rosewood with a fork for the neck. `seat`: where the erhu's origin comes to be and how far it leans; `bow`: where its bow hangs."""
    it = item('erhu_stand', A, 0.8, 42); w, brass, felt = rose(), M.gold('#c79a48', 0.25), M.felt('#6d2620'); lean = 0.10
    it.add(plate(poly(smooth([v3(0.120, 0.0, 0), v3(0.090, 0.085, 0), v3(0, 0.120, 0), v3(-0.090, 0.085, 0), v3(-0.120, 0.0, 0), v3(-0.090, -0.085, 0), v3(0, -0.120, 0), v3(0.090, -0.085, 0)], 60, closed=True)), 0.022, 0.006, 3), w, T(0, 0.022, 0) @ RX(-math.pi / 2)); [it.add(sphere(0.012, 14, 8), brass, T(math.cos(a) * 0.085, 0.009, math.sin(a) * 0.085)) for a in np.arange(4) * TAU / 4 + TAU / 8]
    it.add(rbox(0.064, 0.016, 0.082, 0.005, 2), w, T(0, 0.041, 0.018)); it.add(rbox(0.054, 0.004, 0.072, 0.0015, 2), felt, T(0, 0.0495, 0.018)); foot = 0.0515 + 0.0640 * math.cos(lean)
    top = 0.420; zt = -0.0900; it.add(lathe([(0.0130, 0.030), (0.0170, 0.040), (0.0110, 0.052), (0.0090, 0.12), (0.0105, 0.23), (0.0088, 0.34), (0.0120, top - 0.02), (0.0150, top - 0.012), (0.0100, top), (0.0, top + 0.002)], 22), w, T(0, 0, zt)); oz = 0.018 + 0.0420 + 0.0; ny = (top - foot) / math.cos(lean); neckz = oz - (0.0420) - ny * math.sin(lean)
    a = v3(0, top - 0.006, zt); b = v3(0, top - 0.004, neckz - 0.020); it.add(sweep([a, b], 0.0070, 12), w); U = smooth([b + (-0.019, 0.002, 0.036), b + (-0.018, 0, 0.018), b + (-0.010, 0, 0.004), b, b + (0.010, 0, 0.004), b + (0.018, 0, 0.018), b + (0.019, 0.002, 0.036)], 34); it.add(sweep(U, 0.0052, 10), felt); [it.add(sphere(0.0066, 12, 8), brass, T(*q)) for q in (U[0], U[-1])]
    hk = v3(0.034, top - 0.008, zt + 0.004); it.add(sweep(smooth([a, hk + (-0.006, 0, 0), hk + (0.004, 0, 0.010), hk + (0.006, 0.010, 0.016)], 18), 0.0032, 9), brass)
    it.extras['seat'] = json.dumps(dict(at=[0, round(foot, 4), round(oz, 4)], rot=[-lean, 0, 0])); it.extras['bow'] = json.dumps(dict(at=[0.0375, round(top - 0.075, 4), round(zt + 0.016, 4)], rot=[math.pi, 0, 0]))


# ------------------------------------------------------------------------------- pipa
def pipa():
    it = item('pipa', A, 1.35, 38); N, B, L = 0.545, -0.095, 0.640; top = -0.0165; tung, back_, bone, jade, cane, gold, black = M.wood('#b98d52', '#dfbd86', 0.36, 1, 0.55), rose(), M.plain('#efe5cb', 0.24), M.plain('#dfe7d6', 0.14), M.wood('#a9823c', '#dcbd74', 0.32, 0, 0.4), M.gold('#cfa24c', 0.24), M.plain('#150e0b', 0.3)
    half = [(0.0, -0.1650), (0.0600, -0.1610), (0.1080, -0.1400), (0.1370, -0.0950), (0.1430, -0.0350), (0.1310, 0.0350), (0.1060, 0.1100), (0.0780, 0.1850), (0.0540, 0.2500), (0.0370, 0.3050), (0.0270, 0.3500), (0.0240, 0.3800)]
    P = outline(half + [(0.0, 0.3805)], 110); C = v3(0, -0.02, 0); shrink = lambda k: C * (1, 1, 0) + (P - C) * k
    it.add(_front(grid([_ring(shrink(k), top + d) for k, d in ((0.985, 0.0), (0.7, 0.0016), (0.4, 0.0026), (0.12, 0.0030), (0.01, 0.0030))])), tung, None, 1.2)
    it.add(_outz(grid([_ring(shrink(k), z) for k, z in ((0.985, top), (1.0, top - 0.0016), (1.0, top - 0.0090), (0.985, top - 0.0200), (0.93, top - 0.0320), (0.80, top - 0.0410), (0.55, top - 0.0460), (0.25, top - 0.0480), (0.01, top - 0.0484))])), back_, None, 1.0)
    it.add(sweep(_ring(shrink(0.992), top - 0.0003), 0.0012, 6, closed=True, up=(0, 0, 1)), black); it.add(sweep(_ring(shrink(0.970), top + 0.0001), 0.0005, 5, closed=True, up=(0, 0, 1)), gold, None, 0.6)
    # ---- neck, six ledges of jade on it, and the bamboo frets over the belly
    rings = []; K = 15
    for y in np.concatenate([np.linspace(0.300, 0.370, 8), np.linspace(0.40, N + 0.004, 7)]):
        t = (y - 0.300) / (N - 0.300); w = 0.0250 - 0.0035 * t; d = 0.0270 - 0.0060 * min(1, t * 1.6); a = np.linspace(0, math.pi, K); rings.append(np.stack([np.cos(a) * w, np.full(K, y), -0.0130 - np.abs(np.sin(a)) ** 0.8 * d], 1))
    it.add(_solid(rings), back_); fy = lambda f: N - L * (1 - 2 ** (-f / 12)); wide = lambda y: 0.0360 + (N - y) * 0.045
    for f in range(1, 7):          # each ledge falls away towards the head
        y, y2 = fy(f), fy(f - 1); w = wide(y) * 1.10; h = 0.0112; a, b = -0.0022, -0.0134; prof = [(y - 0.0008, b), (y - 0.0008, a - 0.0006), (y, a), (y + 0.0022, a - 0.0002), (y + (y2 - y) * 0.42, a - 0.0042), (y + (y2 - y) * 0.93, b)]; rg = [np.array([[x, p[0], p[1]] for p in prof]) for x in (-w / 2, -w / 2 + 0.001, w / 2 - 0.001, w / 2)]; it.add(_solid(rg), jade, None, 1.1)
    for f in range(7, 25):
        y = fy(f); w = min(0.036 + (0.545 - y) * 0.105, 0.0760); zb = top + 0.0008; it.add(rbox(w, 0.0044, -0.0026 - zb, 0.0012, 2, taper=lambda q: q), cane, T(0, y, (zb - 0.0026) / 2)); it.add(rbox(w - 0.004, 0.0014, 0.0010, 0.0004, 1), bone, T(0, y, -0.0025), 0.7)
    it.add(rbox(0.0420, 0.0060, 0.0145, 0.0014, 2), bone, T(0, N + 0.0030, -0.0070))
    # ---- the bridge plate, hollow under its arch, with a carved bat for luck; crescents in the belly
    it.add(plate(poly(smooth([v3(-0.0520, -0.0060, 0), v3(-0.0500, 0.0100, 0), v3(0, 0.0130, 0), v3(0.0500, 0.0100, 0), v3(0.0520, -0.0060, 0), v3(0.0400, -0.0200, 0), v3(0, -0.0235, 0), v3(-0.0400, -0.0200, 0)], 60, closed=True)[::-1]), 0.0100, 0.0028, 3), cane, T(0, B - 0.0100, top + 0.0068)); it.add(rbox(0.0780, 0.0026, 0.0030, 0.0008, 2), bone, T(0, B, -0.0024))
    for i in range(4): x = (i - 1.5) * 0.0190; it.add(torus(0.0022, 0.0007, 14, 6), black, T(x, B - 0.0090, top + 0.0120), 0.6)
    for s in (-1, 1): a = np.linspace(-0.95, 0.95, 24); it.add(sweep([v3(s * (0.0800 + 0.0130 * math.cos(t)), 0.0350 + 0.0170 * math.sin(t), top + 0.0009) for t in a], [0.0009 + 0.0011 * math.cos(t * 1.5) for t in a], 6, squash=(1, 0.5), up=(0, 0, 1)), black, None, 0.7)
    # ---- the head bends back; pegs on both sides, a scroll like a cloud on top
    line = smooth([v3(0, N - 0.004, -0.0230), v3(0, N + 0.040, -0.0260), v3(0, N + 0.090, -0.0380), v3(0, N + 0.130, -0.0570), v3(0, N + 0.150, -0.0730)], 34); sh = [(-0.0190, -0.0110), (0.0190, -0.0110), (0.0215, 0.0), (0.0190, 0.0110), (-0.0190, 0.0110), (-0.0215, 0.0)]; tt, nn, bb = frames(line, False, v3(1, 0, 0)); R_ = [np.array([q + v3(1, 0, 0) * a * (1 - 0.12 * k / 33) + norm(np.cross(v3(1, 0, 0), t)) * b for a, b in sh]) for k, (q, t) in enumerate(zip(line, tt))]; it.add(_solid(R_), back_, None, 1.0)
    q = line[9:27]; it.add(_solid([np.array([p + v3(1, 0, 0) * a + norm(np.cross(v3(1, 0, 0), t)) * b for a, b in ((-0.0095, 0.0098), (0.0095, 0.0098), (0.0095, 0.0114), (-0.0095, 0.0114))]) for p, t in zip(q, tt[9:27])]), black, None, 0.7); pegs = []
    for i, (s, k) in enumerate(((-1, 12), (-1, 22), (1, 17), (1, 25))):
        p, t = line[k], tt[k]; out = norm(np.cross(v3(1, 0, 0), t)); out = out if out[2] > 0 else -out; F = basis(norm(np.cross(v3(s, 0, 0), out)), v3(s, 0, 0), out, p + out * 0.002) if s > 0 else basis(norm(np.cross(v3(s, 0, 0), out)), v3(s, 0, 0), out, p + out * 0.002)
        it.add(lathe([(0.0046, 0.016), (0.0052, 0.024), (0.0088, 0.032), (0.0100, 0.046), (0.0080, 0.074), (0.0050, 0.090), (0.0036, 0.094), (0, 0.0945)], 24, wobble=lambda a, j: 1 + (0.09 * math.cos(a * 6) if 2 <= j <= 5 else 0)), black, F); it.add(sphere(0.0044, 12, 8), jade, F @ T(0, 0.0965, 0), 0.8); it.add(torus(0.0054, 0.0009, 18, 6), gold, F @ T(0, 0.0230, 0) @ RX(math.pi / 2), 0.6)
        c = p + out * 0.0118 + v3(s * 0.0046, 0, 0); pegs.append([round(float(x), 5) for x in c])
    order = [pegs[0], pegs[1], pegs[3], pegs[2]]; e, te = line[-1], tt[-1]; G = basis(v3(1, 0, 0), te, norm(np.cross(v3(1, 0, 0), te)), e)
    cloud = smooth([v3(-0.0200, -0.004, 0), v3(-0.0330, 0.0080, 0), v3(-0.0380, 0.0220, 0), v3(-0.0290, 0.0330, 0), v3(-0.0170, 0.0310, 0), v3(-0.0120, 0.0420, 0), v3(0, 0.0490, 0), v3(0.0120, 0.0420, 0), v3(0.0170, 0.0310, 0), v3(0.0290, 0.0330, 0), v3(0.0380, 0.0220, 0), v3(0.0330, 0.0080, 0), v3(0.0200, -0.004, 0)], 70); it.add(plate(poly(cloud)[::-1], 0.0170, 0.0045, 3), back_, G)
    for s in (-1, 1): a = np.linspace(0, 3.6 * math.pi, 46); it.add(sweep([v3(s * (0.0225 + (0.0020 + 0.0085 * (1 - t / a[-1])) * math.cos(t)), 0.0190 + (0.0020 + 0.0085 * (1 - t / a[-1])) * math.sin(t), 0.0088) for t in a], 0.0008, 5), gold, G, 0.7)
    it.add(sphere(0.0072, 18, 10).at(S(1, 1, 0.5)), jade, G @ T(0, 0.0310, 0.0085)); it.add(torus(0.0080, 0.0009, 22, 6), gold, G @ T(0, 0.0310, 0.0086), 0.7)
    it.extras['neck'] = json.dumps(dict(nut=N, bridge=B, tail=[-0.0090, -0.0045], gauge=[0.00072, 0.00058, 0.00046, 0.00036], wide=[0.0088, 0.0190], pegs=order, back=-0.0345, depth=0.065)); it.dot('rest', 0, -0.1650, -0.035)


def pipa_stand():
    """Lacquered easel: two curved legs with a lip that takes the belly, a back leg, a fork for the neck."""
    it = item('pipa_stand', A, 0.7, 42); w, brass, felt = rose(), M.gold('#c79a48', 0.25), M.felt('#6d2620'); lean = 0.22; high = 0.640; tip = v3(0, high, -math.tan(lean) * high)
    for s in (-1, 1):
        foot = v3(s * 0.165, 0, 0.075); leg = smooth([foot, foot * 0.62 + tip * 0.38 + (s * 0.016, 0, 0.004), tip + (s * 0.016, -0.03, 0)], 26); it.add(sweep(leg, np.linspace(0.0120, 0.0085, 26), 14), w); it.add(sphere(0.0140, 14, 8), brass, T(foot[0], 0.010, foot[2])); a = leg[5]; e = a + (-s * 0.012, 0.002, 0.092); it.add(sweep(smooth([a, a * 0.5 + e * 0.5 + (0, -0.006, 0), e, e + (0, 0.026, 0.006)], 22), 0.0080, 12), w); it.add(sweep(smooth([a + (0, 0.0032, 0.014), a * 0.5 + e * 0.5 + (0, -0.002, 0), e + (0, 0.004, -0.006)], 12), 0.0106, 12), felt); it.add(sphere(0.0098, 14, 9), brass, T(*(e + (0, 0.031, 0.006))))
    back = v3(0, 0, -0.135 + tip[2]); it.add(sweep(smooth([back, back * 0.5 + tip * 0.5 + (0, 0, -0.014), tip + (0, -0.02, -0.012)], 22), np.linspace(0.0120, 0.0090, 22), 14), w); it.add(sphere(0.0140, 14, 8), brass, T(back[0], 0.010, back[2])); k = 0.36; P0 = v3(-0.165 * (1 - k), k * high, 0.075 * (1 - k) + tip[2] * k); it.add(sweep([P0, P0 * (-1, 1, 1)], 0.0060, 10), w); it.add(sphere(0.0110, 14, 8), brass, T(0, P0[1], P0[2]))
    it.add(rbox(0.0560, 0.0440, 0.0300, 0.0080, 3), w, T(*(tip + (0, -0.018, -0.004)))); U = smooth([tip + (-0.042, 0.026, 0.044), tip + (-0.038, 0.004, 0.024), tip + (-0.018, -0.004, 0.010), tip + (0.018, -0.004, 0.010), tip + (0.038, 0.004, 0.024), tip + (0.042, 0.026, 0.044)], 36); it.add(sweep(U, 0.0075, 12), felt); [it.add(sphere(0.0088, 14, 9), brass, T(*q)) for q in (U[0], U[-1])]
    c, d = math.cos(lean), math.sin(lean); cradle = tip + (0, 0.0035, 0.0100); catch = leg[5][1]; foot_y, half_deep, neck_back = -0.140, -0.050, -0.036; y = catch + 0.0110 - foot_y * c - half_deep * d; along = (cradle[1] - y - neck_back * d) / c; z = cradle[2] + along * d - neck_back * c
    print('STAND pipa held at', round(along, 3), 'origin', round(y, 3), round(z, 3), 'pegs', a, e); it.extras['seat'] = json.dumps(dict(at=[0, round(float(y), 4), round(float(z), 4)], rot=[-lean, 0, 0]))


def flute_stand():
    """A slender post with two bronze hooks, breast high; the flute lies in them with its holes up."""
    it = item('flute_stand', A, 0.7, 42); w, brass, felt = rose(), M.gold('#b98b42', 0.28), M.felt('#6d2620'); H = 0.900
    it.add(lathe([(0.0, 0.0), (0.118, 0.0), (0.122, 0.006), (0.118, 0.016), (0.088, 0.022), (0.060, 0.030), (0.030, 0.040), (0.019, 0.056), (0.0150, 0.075), (0.0200, 0.090), (0.0130, 0.106), (0.0115, 0.30), (0.0140, 0.46), (0.0165, 0.475), (0.0140, 0.49), (0.0115, 0.66), (0.0110, H - 0.06), (0.0170, H - 0.045), (0.0120, H - 0.030), (0.0120, H)], 30), w); it.add(torus(0.0150, 0.0024, 24, 8), brass, T(0, 0.475, 0) @ RX(math.pi / 2)); it.add(torus(0.112, 0.0026, 48, 8), brass, T(0, 0.0175, 0) @ RX(math.pi / 2))
    it.add(plate(poly(smooth([v3(-0.170, -0.004, 0), v3(-0.176, 0.010, 0), v3(-0.120, 0.012, 0), v3(-0.050, 0.020, 0), v3(0, 0.034, 0), v3(0.050, 0.020, 0), v3(0.120, 0.012, 0), v3(0.176, 0.010, 0), v3(0.170, -0.004, 0), v3(0.100, -0.008, 0), v3(0, -0.014, 0), v3(-0.100, -0.008, 0)], 70, closed=True))[::-1], 0.0180, 0.0045, 3), w, T(0, H, 0)); it.add(sphere(0.0085, 16, 10), brass, T(0, H + 0.0390, 0))
    for x in (-0.140, 0.140): it.add(sweep(smooth([v3(x, H + 0.002, 0.006), v3(x, H - 0.002, 0.026), v3(x, H + 0.002, 0.044), v3(x, H + 0.016, 0.052)], 22), 0.0036, 10), brass); it.add(sweep(smooth([v3(x, H + 0.0022, 0.018), v3(x, H - 0.0010, 0.027), v3(x, H + 0.0030, 0.042)], 12), 0.0050, 10), felt)
    it.extras['seat'] = json.dumps(dict(at=[-0.130, round(H + 0.0270, 4), 0.0300], rot=[-math.pi / 2, 0, -math.pi / 2]))


def drum_stool():
    """A lacquered stool in the shape of a drum, a brocade cushion on it."""
    it = item('drum_stool', A, 0.6, 42); w, gold, red = rose(), M.gold('#c79a48', 0.25), M.cloth('#8e2a2c', 0.8, 700, 0.5); H = 0.400
    prof = smooth([v3(0.128, 0.0, 0), v3(0.140, 0.012, 0), v3(0.138, 0.035, 0), v3(0.158, 0.11, 0), v3(0.168, 0.200, 0), v3(0.158, 0.290, 0), v3(0.138, 0.365, 0), v3(0.142, 0.388, 0), v3(0.138, H, 0), v3(0.100, H + 0.002, 0)], 40); it.add(lathe([(0.0, 0.0)] + poly(prof) + [(0.0, H + 0.002)], 44), w)
    R = lambda y: float(np.interp(y, prof[:, 1], prof[:, 0]))
    for y in (0.052, 0.348):
        r = R(y); n = 28
        for k in range(n): a = k * TAU / 28; it.add(sphere(0.0046, 7, 4), gold, T(math.cos(a) * r, y, math.sin(a) * r), 0.5)
    for k in range(5):
        for q in (1.0, 0.62): it.add(sweep([(lambda y, b: v3(math.cos(b) * (R(y) + 0.0008), y, math.sin(b) * (R(y) + 0.0008)))(0.200 + math.sin(t) * 0.074 * q, k * TAU / 5 + math.cos(t) * 0.40 * q) for t in np.arange(32) * TAU / 32], 0.0030 if q == 1 else 0.0018, 5, closed=True), gold, None, 0.7)
    it.add(lathe([(0.0, H - 0.002), (0.118, H - 0.002), (0.130, H + 0.010), (0.128, H + 0.024), (0.105, H + 0.034), (0.0, H + 0.038)], 40), red); it.add(torus(0.1300, 0.0030, 44, 7), gold, T(0, H + 0.012, 0) @ RX(math.pi / 2), 0.6); it.extras['high'] = H + 0.036


# ------------------------------------------------------------------------------- bells
def bell(it, W, M4, metal, bright):
    """An almond-shaped bell, W wide at the mouth, hung by its loop from the origin. Returns the two places it is struck on: middle and side."""
    H = W * 1.22; deep = 0.74; n = 32; t = np.arange(n) * TAU / n; almond = lambda w: np.stack([np.sign(np.cos(t)) * np.abs(np.cos(t)) ** 1.12 * w / 2, np.zeros(n), np.sign(np.sin(t)) * np.abs(np.sin(t)) ** 0.92 * w * deep / 2], 1); top = -0.2 * W
    arch = 0.13 * W * (1 - np.abs(np.cos(t)) ** 1.7); wide = lambda k: W * (0.80 + 0.20 * k)
    ring = lambda k, inn=1.0: almond(wide(k) * inn) + np.stack([np.zeros(n), top - H * k + (arch if k > 0.999 else arch * max(0, k - 0.8) * 5 * 0.96), np.zeros(n)], 1)
    ks = [0.0, 0.03, 0.30, 0.60, 0.80, 0.90, 1.0]; it.add(_outy(grid([ring(k) for k in ks])), metal, M4, 1.0); it.add(_outy(grid([ring(1.0), ring(1.0, 0.90), ring(0.9, 0.90), ring(0.5, 0.88)])).flip(), metal, M4, 0.4); g = grid([almond(wide(0) * k) + (0, top, 0) for k in (1.0, 0.5, 0.02)]); it.add(_upy(g), metal, M4, 0.7)
    rim = ring(1.0, 1.0); it.add(sweep(rim, W * 0.016, 4, closed=True, up=(0, 1, 0)), bright, M4, 0.5)
    surf = lambda x, k, s: v3(x, top - H * k, s * wide(k) * deep / 2 * max(0.0, 1 - abs(2 * x / wide(k)) ** 1.785) ** 0.52)
    for s in (-1, 1):
        for x in (-0.42, -0.10, 0.10, 0.42): it.add(sweep([surf(x * W * (0.80 + 0.2 * k) , k, s) for k in np.linspace(0.05, 0.60, 3)], W * 0.010, 4), bright, M4, 0.5)
        for k in (0.05, 0.60): it.add(sweep([surf(x * wide(k), k, s) for x in np.linspace(-0.43, 0.43, 11)], W * 0.010, 4), bright, M4, 0.5)
        for r in range(3):
            for c in range(3):
                for side in (-1, 1):
                    k = 0.145 + r * 0.175; x = side * (0.165 + c * 0.088) * wide(k); p = surf(x, k, s); q = surf(x + 0.002, k, s); nr = norm(v3(-(q[2] - p[2]) * s / 0.002 * s, 0.10, s)); it.add(lathe([(W * 0.036, 0), (W * 0.034, W * 0.022), (W * 0.020, W * 0.030), (W * 0.017, W * 0.056)][1:], 6, cap1=True), metal, M4 @ aim(nr, p), 0.4)
        # the drum panel under the nipples: a pair of curling dragons, reduced to their curls
        for side in (-1, 1): a = np.linspace(0, 2.6 * math.pi, 15); it.add(sweep([surf(side * (0.115 + 0.085 * (1 - u / a[-1] * 0.85) * math.cos(u)) * W, 0.775 + 0.080 * (1 - u / a[-1] * 0.85) * math.sin(u), s) + (0, 0, s * 0.0006) for u in a], W * 0.0105, 3), bright, M4, 0.5)
    it.add(sweep(smooth([v3(-W * 0.10, top, 0), v3(-W * 0.10, top * 0.35, 0), v3(0, top * 0.02 - 0.004, 0), v3(W * 0.10, top * 0.35, 0), v3(W * 0.10, top, 0)], 10), W * 0.036, 7), metal, M4, 0.7)
    a, b = surf(0, 0.80, 1), surf(0.33 * W, 0.80, 1); q = surf(0.33 * W + 0.002, 0.80, 1); return (a, v3(0, 0, 1)), (b, norm(v3(-(q[2] - b[2]) / 0.002, 0, 1)))


def _outy(g):
    f = g.f[len(g.f) // 2]; c = np.mean([g.v[i] for i in f], 0); n = np.cross(g.v[f[1]] - g.v[f[0]], g.v[f[2]] - g.v[f[0]]); return g if float(np.dot(n * (1, 0, 1), c)) > 0 else g.flip()


def _upy(g):
    f = g.f[0]; n = np.cross(g.v[f[1]] - g.v[f[0]], g.v[f[2]] - g.v[f[0]]); return g if n[1] > 0 else g.flip()


def bells():
    """Eighteen bells in two rows; each has two notes, a minor third apart: one in the middle, one at the side. The player stands at +Z."""
    it = item('bells', A, 0.42, 38); metal, bright, black, red, gold = bronze(), M.gold('#d9ab58', 0.24, 0.6), M.plain('#1b100d', 0.16), M.plain('#9c1f1a', 0.18), M.gold('#d2a24a', 0.24); notes = {}; W2 = 1.000
    rows = ((1.000, [48, 49, 50, 54, 55, 56, 60, 61, 62], 0.214, 0.158, 1.90), (1.560, [66, 67, 68, 72, 73, 74, 78, 79, 80], 0.156, 0.108, 1.62))
    for y, keys, w0, w1, span in rows:
        ws = [w0 + (w1 - w0) * i / 8 for i in range(9)]; gap = (span - sum(ws)) / 8; x = -span / 2
        for k, w in zip(keys, ws):
            c = x + w / 2; x += w + gap; F = T(c, y - 0.036, 0); mid, side = bell(it, w, F, metal, bright); it.add(sweep(smooth([v3(c, y - 0.030, 0.030), v3(c, y - 0.052, 0.012), v3(c, y - 0.052, -0.012), v3(c, y - 0.030, -0.030)], 14), 0.0050, 8), gold, None, 0.6); [it.add(rbox(0.022, 0.050, 0.008, 0.002, 2), gold, T(c, y - 0.010, s * 0.0335), 0.6) for s in (-1, 1)]
            for key, (p, nr) in ((k, mid), (k + 3, side)): notes[key] = [round(float(q), 4) for q in (c + p[0], y - 0.036 + p[1], p[2], *nr)]
    # ---- beams of black lacquer with red lozenges, bronze at their ends
    for y, half in ((1.000, W2), (1.560, W2)):
        it.add(rbox(half * 2, 0.062, 0.056, 0.006, 2), black, T(0, y, 0))
        for s in (-1, 1):
            it.add(rbox(0.090, 0.074, 0.068, 0.008, 3), metal, T(s * (half + 0.030), y, 0)); it.add(rbox(0.012, 0.082, 0.076, 0.004, 2), bright, T(s * (half - 0.016), y, 0)); it.add(sphere(0.022, 16, 10), bright, T(s * (half + 0.078), y, 0)); [it.add(torus(0.018, 0.0030, 20, 7), bright, T(s * (half + 0.030), y, z), 0.7) for z in (-0.0345, 0.0345)]
            for i in range(15):
                x = -half + 0.09 + (half * 2 - 0.18) * i / 14; it.add(plate([(-0.044, 0), (0, -0.019), (0.044, 0), (0, 0.019)], 0.0024, 0.0006, 1), red, T(x, y, s * 0.0285), 0.8); it.add(plate([(-0.018, 0), (0, -0.0085), (0.018, 0), (0, 0.0085)], 0.0036, 0.0006, 1), gold, T(x, y, s * 0.0288), 0.7)
            for q in (-0.0255, 0.0255): it.add(rbox(half * 2 - 0.06, 0.0030, 0.0020, 0.0006, 1), gold, T(0, y + q, s * 0.0285), 0.5)
    for s in (-1, 1):          # posts: a bronze drum of coiled dragons for a foot, a figure's sash and hands reduced to rings
        X = T(s * (W2 + 0.030), 0, 0); it.add(lathe(poly(smooth([v3(0.0, 0.0, 0), v3(0.165, 0.0, 0), v3(0.178, 0.020, 0), v3(0.172, 0.055, 0), v3(0.130, 0.095, 0), v3(0.074, 0.115, 0), v3(0.050, 0.125, 0)], 22)), 28), metal, X); [it.add(sphere(0.017, 8, 5), bright, X @ T(math.cos(a) * 0.140, 0.080, math.sin(a) * 0.140), 0.6) for a in np.arange(12) * TAU / 12]; it.add(torus(0.176, 0.0050, 28, 6), bright, X @ T(0, 0.022, 0) @ RX(math.pi / 2), 0.6)
        it.add(lathe(poly(smooth([v3(0.050, 0.120, 0), v3(0.040, 0.160, 0), v3(0.036, 0.40, 0), v3(0.048, 0.60, 0), v3(0.036, 0.72, 0), v3(0.034, 0.86, 0), v3(0.052, 0.940, 0), v3(0.052, 0.964, 0)], 24)), 18), metal, X)
        for y, r in ((0.150, 0.046), (0.600, 0.051), (0.625, 0.050), (0.575, 0.050), (0.780, 0.039), (0.938, 0.054)): it.add(torus(r, 0.0048, 18, 6), bright, X @ T(0, y, 0) @ RX(math.pi / 2), 0.7)
        it.add(lathe(poly(smooth([v3(0.044, 1.034, 0), v3(0.032, 1.062, 0), v3(0.028, 1.25, 0), v3(0.036, 1.38, 0), v3(0.028, 1.46, 0), v3(0.044, 1.520, 0), v3(0.044, 1.530, 0)], 18)), 18), metal, X); [it.add(torus(r, 0.0040, 18, 6), bright, X @ T(0, y, 0) @ RX(math.pi / 2), 0.7) for y, r in ((1.060, 0.036), (1.38, 0.039), (1.515, 0.046))]
        it.add(lathe(poly(smooth([v3(0.030, 1.590, 0), v3(0.034, 1.610, 0), v3(0.016, 1.640, 0), v3(0.026, 1.670, 0), v3(0.018, 1.700, 0), v3(0.0, 1.712, 0)], 16)), 16), bright, X)
        tassel(it, (s * (W2 + 0.108), 1.560, 0), (0, -1, 0), 2.6)
    it.extras['notes'] = json.dumps({k: notes[k] for k in sorted(notes)})


def bell_mallet():
    """A wooden hammer: origin where the hand holds it, +Y to the head, which lies across and strikes with its -Z end."""
    it = item('mallet_bell', A, 1.0, 42); L = 0.330; w, red, gold = M.wood('#7a4a22', '#b98146', 0.34, 1, 0.5), M.plain('#8e1f1b', 0.2), M.gold('#c79a48', 0.25); it.add(sweep(smooth([v3(0, -0.090, 0), v3(0, 0.1, 0), v3(0, L, 0)], 12), np.linspace(0.0080, 0.0062, 12), 12), red); it.add(lathe([(0.0092, -0.004), (0.0100, 0.002), (0.0086, 0.008)], 18, True, True), gold, T(0, -0.090, 0)); it.add(torus(0.0072, 0.0010, 18, 6), gold, T(0, L - 0.024, 0) @ RX(math.pi / 2), 0.6)
    it.add(lathe([(0.0, -0.0460), (0.0110, -0.0455), (0.0135, -0.0420), (0.0140, -0.0300), (0.0125, -0.0120), (0.0135, 0.0), (0.0125, 0.0120), (0.0140, 0.0300), (0.0135, 0.0420), (0.0110, 0.0455), (0.0, 0.0460)], 24), w, T(0, L, 0) @ RX(math.pi / 2)); [it.add(torus(0.0139, 0.0011, 24, 6), gold, T(0, L, s * 0.0300), 0.6) for s in (-1, 1)]


def build():
    dizi(); harmonica(); harp_case(); erhu(); erhu_bow(); erhu_stand(); pipa(); pipa_stand(); flute_stand(); drum_stool(); bells(); bell_mallet()
