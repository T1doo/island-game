"""What is played with mallets (atlas `music`, public/models/music.glb): the marimba with bamboo resonators and the steel pan of the
beach bar, their mallets, and the rest these lie on. The player stands at +Z and looks along -Z, low notes on the left.
`extras['notes']`: {MIDI key: [x, y, z, nx, ny, nz]}, where a mallet meets each note, so that places are kept only here."""
import json

from lib import *
import mats as M

NATURAL = (0, 2, 4, 5, 7, 9, 11)


def marimba():
    it = item('marimba', 'music', 0.58, 40); Y = 0.880; LO, HI = 48, 84
    bar, oak, cane, knot = M.wood('#7c2c18', '#c5653a', 0.24, 1, 0.5), M.wood('#7a4d28', '#b98549', 0.36, 0, 0.7), M.wood('#b8924a', '#e4c67e', 0.34, 2, 0.5), M.wood('#8a6230', '#b8904e', 0.5, 2, 0.6)
    post, brass, steel_, cord, dark, tie = M.wood('#7a4d28', '#b98549', 0.36, 2, 0.7), M.gold('#d2a044', 0.22), M.steel('#b9bfc4', 0.28), M.rope('#efe6d0', '#a08a60', 420, 3, 0.0005), M.plain('#1a120a', 0.9), M.rope('#cfae72', '#7a5a2c', 220, 3, 0.0006)
    naturals = [k for k in range(LO, HI + 1) if k % 12 in NATURAL]; step = 0.0470; X0 = -step * (len(naturals) - 1) / 2; at = {k: X0 + i * step for i, k in enumerate(naturals)}; notes = {}; ends = {0: [], 1: []}
    for k in range(LO, HI + 1):
        sharp = k not in at; t = (k - LO) / (HI - LO); L = 0.340 * (1 - t) + 0.190 * t; x = at[k] if not sharp else (at[k - 1] + at[k + 1]) / 2; y = Y + (0.020 if sharp else 0); z = (-0.012 - L / 2) if sharp else (0.012 + L / 2); w = 0.0405 if not sharp else 0.0375
        it.add(rbox(w, 0.0200, L, 0.0030, 2), bar, T(x, y - 0.0100, z)); node = L * 0.276
        it.add(rbox(w * 0.96, 0.0050, L * 0.36, 0.0020, 1), dark, T(x, y - 0.0205, z), 0.3)
        for s in (-1, 1): it.add(lathe([(0.0030, 0.0004), (0.0018, 0.0006), (0.0016, -0.0010), (0.0, -0.0012)], 12), dark, T(x, y, z + s * node), 0.7); ends[int(sharp)].append((s, v3(x, y - 0.0110, z + s * node)))
        notes[k] = [round(float(c), 4) for c in (x, y, z + (L * 0.16 if sharp else -L * 0.04), 0, 1, 0)]
        # its resonator: a tube of bamboo as long as the note is low, cut open under the bar
        r = 0.0185 if not sharp else 0.0170; long = 0.560 * 2 ** (-(k - LO) / 17.0); a, b = y - 0.040, y - 0.040 - long; joints = np.arange(b + 0.05, a - 0.03, 0.150); prof = [(r * 0.96, b), (r, b + 0.004)]
        for j in joints: prof += [(r, j - 0.006), (r * 1.10, j - 0.002), (r * 1.02, j), (r * 1.10, j + 0.002), (r, j + 0.006)]
        prof += [(r, a), (r * 0.84, a)]; it.add(lathe(prof, 16, cap0=True), cane, T(x, 0, z)); it.add(lathe([(r * 0.84, a), (r * 0.80, a - 0.030), (0.0, a - 0.031)], 14), dark, T(x, 0, z), 0.4)
        if (k * 7) % 3 == 0: it.add(_hoop(r * 1.05, b + 0.012), knot, T(x, 0, z), 0.6)
    # the cords that carry the bars, from post to post
    for row in (0, 1):
        for s in (-1, 1):
            P = [p for q, p in ends[row] if q == s]; P = [P[0] + (-0.045, 0, 0)] + P + [P[-1] + (0.045, 0, 0)]; it.add(sweep(np.array(P), 0.0022, 7), cord, None, 0.6)
            for a, b in zip(P[1:-1], P[2:]):
                m = (a + b) / 2; it.add(sweep([m + (0, -0.030, 0), m + (0, 0.0015, 0)], 0.0020, 7), steel_, None, 0.5); it.add(torus(0.0042, 0.0012, 12, 6), steel_, T(*(m + (0, 0.0020, 0))) @ RY(math.pi / 2), 0.5)
            a, b = P[0] + (0, -0.034, 0), P[-1] + (0, -0.034, 0); d = b - a; it.add(rbox(float(np.linalg.norm(d)) + 0.03, 0.0230, 0.0180, 0.0040, 2), oak, basis(norm(d), norm(np.cross(np.cross(d, (0, 1, 0)), d)), norm(np.cross(d, (0, 1, 0))), (a + b) / 2))
    # the ends: a turned foot, two posts, a cross rail; a stretcher joins them
    for s, front, rear in ((-1, 0.300, -0.300), (1, 0.180, -0.180)):
        x = s * (step * (len(naturals) - 1) / 2 + 0.050)
        it.add(plate([(q[0], q[1]) for q in smooth([v3(rear - 0.07, 0.018, 0), v3(rear, 0.062, 0), v3(0, 0.052, 0), v3(front, 0.062, 0), v3(front + 0.07, 0.018, 0), v3(front + 0.06, 0.0, 0), v3(front, 0.004, 0), v3(0, 0.022, 0), v3(rear, 0.004, 0), v3(rear - 0.06, 0.0, 0)], 60, closed=True)], 0.0480, 0.0060, 2), post, T(x, 0, 0) @ RY(-math.pi / 2))
        for z in (front * 0.72, rear * 0.72):
            it.add(lathe([(0.0, 0.050), (0.0230, 0.050), (0.0230, 0.110), (0.0170, 0.118), (0.0220, 0.130), (0.0170, 0.142), (0.0200, 0.300), (0.0215, 0.500), (0.0185, 0.690), (0.0220, 0.702), (0.0170, 0.714), (0.0230, 0.724), (0.0230, Y - 0.028), (0.0190, Y - 0.018), (0.0, Y - 0.016)], 22), post, T(x, 0, z)); it.add(lathe([(0.0238, 0.0), (0.0244, 0.003), (0.0244, 0.011), (0.0238, 0.014)], 24), brass, T(x, 0.092, z), 0.7)
        it.add(plate([(q[0], q[1]) for q in smooth([v3(rear * 0.98, Y - 0.052, 0), v3(rear * 0.98, Y - 0.026, 0), v3(front * 0.98, Y - 0.026, 0), v3(front * 0.98, Y - 0.052, 0), v3(front * 0.5, Y - 0.082, 0), v3(0, Y - 0.090, 0), v3(rear * 0.5, Y - 0.082, 0)], 54, closed=True)], 0.0320, 0.0050, 2), post, T(x, 0, 0) @ RY(-math.pi / 2)); it.add(drum(0.0100, 0.0050, 0.0015, 20), brass, T(x + s * 0.0170, Y - 0.060, 0) @ RZ(math.pi / 2), 0.8)
    W = step * (len(naturals) - 1) + 0.10; it.add(rbox(W, 0.0560, 0.0220, 0.0050, 2), oak, T(0, 0.190, 0)); [it.add(rbox(0.0340, 0.0300, 0.0120, 0.0030, 2), oak, T(s * (W / 2 + 0.030), 0.190, 0)) for s in (-1, 1)]
    it.extras['notes'] = json.dumps(notes)


def _hoop(r, y): return sweep([v3(math.cos(t) * r, y, math.sin(t) * r) for t in np.arange(20) * TAU / 20], 0.0014, 5, closed=True)


def pan():
    """A tenor pan: twelve notes round the rim in fifths, their octaves inside them, five more in the middle."""
    it = item('pan', 'music', 0.8, 30); R = 0.292; tilt = 0.20; C = T(0, 0.905, 0) @ RX(tilt); steel_, chrome, paint, gold = M.steel('#dfe5ea', 0.16, 0.0, 0.25), M.steel('#e6eaee', 0.10, 0.3, 0.4), M.paint('#137f86', 0.18, 0.35, '#c7ccd0'), M.gold('#e8b44c', 0.2)
    white, coral, cord = M.paint('#f3ead2', 0.24, 0.3, '#c7ccd0'), M.paint('#e0603a', 0.22, 0.3, '#c7ccd0'), M.rope('#efe6d0', '#a08a60', 300, 3, 0.0006)
    fifth = {(k * 7) % 12: k for k in range(12)}; notes = {}; fields = []
    deep = lambda r: -0.150 * (1 - (r / R) ** 2) ** 0.86
    for k in range(60, 89):          # C4 sits nearest the player, fifths go round against the clock as on real tenors
        o = (k - 60) // 12; a = math.pi / 2 + fifth[k % 12] * TAU / 12; r, la, lr = ((0.232, 0.052, 0.040), (0.146, 0.031, 0.030), (0.066, 0.0215, 0.0215))[o]
        if o == 2: a = math.pi / 2 + {84: 0, 86: 2, 88: 4, 85: 1, 87: 3}[k] * TAU / 5
        fields.append((math.cos(a) * r, math.sin(a) * r, a, la, lr, k))
    nr, na = 60, 208; rs = np.concatenate([[0.004], np.linspace(0.012, R - 0.004, nr)]); rings = []; tints = []
    for r in rs:
        t = -np.arange(na) * TAU / na; x, z = np.cos(t) * r, np.sin(t) * r; y = np.full(na, deep(r)); c = np.ones((na, 3)); c *= 0.94
        for fx, fz, a, la, lr, k in fields:
            dx, dz = x - fx, z - fz; u = (dx * math.cos(a) + dz * math.sin(a)) / lr; v = (-dx * math.sin(a) + dz * math.cos(a)) / la; q = np.sqrt(u * u + v * v)
            y += np.where(q < 1, 0.0048 * np.cos(np.clip(q, 0, 1) * math.pi / 2) ** 0.8, 0); g = np.exp(-((q - 1.08) / 0.12) ** 2); y -= 0.0022 * g; c *= (1 - 0.50 * g)[:, None]; c = np.where((q < 1)[:, None], c * (1.06, 1.05, 1.02), c * (0.997, 0.998, 1.0))
        rings.append(np.stack([x, y, z], 1)); tints.append(c)
    bowl = grid(rings, cap0=True); bowl.uv = None; bowl.tint = np.clip(np.vstack(tints + [np.ones((1, 3)) * 0.94]), 0, 1.1); it.add(_up(bowl), steel_, C, 1.0)
    under = lathe([(1e-4, -0.1520), (0.10, -0.1420), (0.18, -0.1130), (0.25, -0.0620), (R - 0.006, -0.0100)], 72); it.add(_up(under).flip(), M.steel('#8d949a', 0.35), C, 0.4)
    # the rim, and the skirt with its painted waves
    it.add(sweep([v3(math.cos(t) * R, 0.0, math.sin(t) * R) for t in np.arange(96) * TAU / 96], 0.0072, 12, closed=True), chrome, C)
    it.add(lathe([(R - 0.0012, -0.1400), (R + 0.0010, -0.1400), (R + 0.0010, -0.0020)], 96), paint, C); it.add(lathe([(R - 0.0014, -0.1400), (R - 0.0014, -0.0020)], 72).flip(), M.steel('#8d949a', 0.35), C, 0.3); it.add(sweep([v3(math.cos(t) * R, -0.1400, math.sin(t) * R) for t in np.arange(96) * TAU / 96], 0.0040, 8, closed=True), chrome, C)
    for y, h, m, f in ((-0.050, 0.0050, white, 9), (-0.072, 0.0100, coral, 9), (-0.096, 0.0050, white, 9)):
        t = np.arange(216) * TAU / 216; w = y + 0.0085 * np.sin(t * f); a = np.stack([np.cos(t) * (R + 0.0016), w - h / 2, np.sin(t) * (R + 0.0016)], 1); it.add(_out(grid([a, a + (0, h, 0)])), m, C, 0.9)
    for fx, fz, a, la, lr, k in fields:
        r = math.hypot(fx, fz); s = (deep(r + 0.004) - deep(r - 0.004)) / 0.008; nrm = norm(v3(-s * fx / r, 1, -s * fz / r)); p = C @ np.array([fx, deep(r) + 0.0048, fz, 1.0]); q = C[:3, :3] @ nrm; notes[k] = [round(float(c), 4) for c in (*p[:3], *q)]
    # ---- the stand: two crossed legs each side, arms with hooks, a turned bar between them
    tube = M.steel('#d5dade', 0.16, 0.5, 0.5); black = M.rubber('#24262a')
    for s in (-1, 1):
        x = s * (R + 0.062); top = v3(x, 1.010, 0); it.add(sweep(smooth([v3(x, 0.330, 0), v3(x, 0.700, 0), top + (0, -0.030, 0), top + (-s * 0.006, -0.004, 0), top + (-s * 0.024, 0, 0), top + (-s * 0.040, -0.014, 0), top + (-s * 0.044, -0.030, 0)], 40), 0.0100, 14), tube)
        for z in (-0.260, 0.260): it.add(sweep(smooth([v3(x, 0.420, 0), v3(x + s * 0.004, 0.330, z * 0.12), v3(x + s * 0.020, 0.080, z * 0.86), v3(x + s * 0.024, 0.010, z)], 26), 0.0095, 12), tube); it.add(drum(0.0150, 0.0200, 0.004, 18), black, T(x + s * 0.024, 0.0105, z))
        it.add(drum(0.0170, 0.0520, 0.004, 22), gold, T(x, 0.400, 0)); it.add(drum(0.0150, 0.0300, 0.003, 20), gold, T(x, 0.700, 0)); it.add(sweep([v3(x, 0.700, 0.012), v3(x, 0.700, 0.034)], 0.0040, 8), tube); it.add(plate([(q[0], q[1]) for q in smooth([v3(-0.018, 0, 0), v3(-0.010, 0.007, 0), v3(0.010, 0.007, 0), v3(0.018, 0, 0), v3(0.010, -0.007, 0), v3(-0.010, -0.007, 0)], 22, closed=True)], 0.0060, 0.002, 2), gold, T(x, 0.700, 0.037))
        hook = top + (-s * 0.044, -0.026, 0); eye = C @ np.array([s * (R + 0.002), -0.012, 0.0, 1.0]); eye = eye[:3]; it.add(sweep(smooth([hook, (hook + eye) / 2 + (0, 0, 0.006), eye, (hook + eye) / 2 + (0, 0, -0.006)], 34, closed=True), 0.0024, 7, closed=True), cord); it.add(torus(0.0075, 0.0022, 18, 8), chrome, T(*eye) @ RY(math.pi / 2))
    it.add(sweep([v3(-(R + 0.062), 0.400, 0), v3(R + 0.062, 0.400, 0)], 0.0085, 12), tube)
    it.extras['notes'] = json.dumps(notes)


def _up(g):
    """Faces looking up."""
    f = g.f[len(g.f) // 2]; n = np.cross(g.v[f[1]] - g.v[f[0]], g.v[f[2]] - g.v[f[0]]); return g if n[1] > 0 else g.flip()


def _out(g):
    f = g.f[0]; n = np.cross(g.v[f[1]] - g.v[f[0]], g.v[f[2]] - g.v[f[0]]); return g if float(np.dot(n * (1, 0, 1), g.v[f[0]])) > 0 else g.flip()


def mallets():
    """Origin where thumb and first finger hold them, the head along +Y. `tip`: the point that touches."""
    it = item('mallet_yarn', 'music', 1.2, 42); L = 0.300; it.add(sweep(smooth([v3(0, -0.120, 0), v3(0, 0.1, 0), v3(0, L, 0)], 14), np.linspace(0.0046, 0.0036, 14), 12), M.wood('#b98a52', '#e6c48c', 0.3, 2, 0.4)); it.add(sphere(0.0052, 12, 8), M.wood('#b98a52', '#e6c48c', 0.3, 2, 0.4), T(0, -0.120, 0))
    ball = [(0.0, L - 0.0190), (0.0100, L - 0.0185), (0.0170, L - 0.0110), (0.0190, L), (0.0170, L + 0.0110), (0.0100, L + 0.0165), (0.0, L + 0.0170)]; it.add(lathe([(max(0.0, q[0]), q[1]) for q in smooth([v3(a, b, 0) for a, b in ball], 26)], 30, cap0=True, cap1=True), M.cloth('#c0392f', 0.95, 700, 0.3))
    for k in range(9): it.add(torus(0.0188, 0.0011, 30, 6), M.rope('#d3503f', '#7e2019', 500, 2, 0.0004), T(0, L - 0.001, 0) @ RY(k * math.pi / 9) @ S(1, 0.93, 1), 0.7)
    it.dot('tip', 0, L, 0); it.extras['round'] = 0.0190
    it = item('mallet_pan', 'music', 1.3, 42); L = 0.120; it.add(sweep([v3(0, -0.055, 0), v3(0, L, 0)], 0.0056, 14), M.anodised('#d8a23a', 0.25, 0.6)); it.add(drum(0.0066, 0.0100, 0.002, 18), M.rubber('#24262a'), T(0, -0.055, 0))
    for k in range(5): it.add(torus(0.0058, 0.0010, 18, 6), M.steel('#c8a45a', 0.3), T(0, -0.030 + k * 0.006, 0) @ RX(math.pi / 2), 0.6)
    it.add(lathe([(0.0068, L - 0.022), (0.0098, L - 0.021), (0.0102, L - 0.004), (0.0088, L + 0.004), (0.0052, L + 0.008), (0.0, L + 0.009)], 24, cap0=True), M.rubber('#7c3b2a')); it.dot('tip', 0, L - 0.004, 0); it.extras['round'] = 0.0110


def build():
    marimba(); pan(); mallets()
