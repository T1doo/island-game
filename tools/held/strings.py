"""Guitar and ukulele, and the stands they wait on (atlas `music`, public/models/music.glb).

Both are drawn in the space of their strings: origin on the strings over the middle of the sound hole, +Y along the neck to the head,
+Z out of the top, +X from the lowest string to the highest. The strings themselves are drawn by the game (src/game/music/strings.ts):
they swing, and they bend where a finger presses them. It finds nut, bridge and pegs in `extras['neck']`, so numbers live only here."""
import json

from lib import *
import mats as M


def outline(half, n=96):
    """The body seen from the front, from control points of its right half, bottom to top; evenly spaced, counter-clockwise."""
    pts = [v3(x, y, 0) for x, y in half]; left = [q * (-1, 1, 1) for q in pts[::-1]]
    if abs(half[0][0]) < 1e-9: left = left[:-1]
    if abs(half[-1][0]) < 1e-9: left = left[1:]
    return smooth(pts + left, n, closed=True)


def _ring(P, z): return P * (1, 1, 0) + (0, 0, z)


def _towards(P, r, t):
    """From the outline (t = 0) to a circle about the origin (t = 1), along the rays from there."""
    d = np.linalg.norm(P[:, :2], axis=1)[:, None]; return P * (1 - t) + P / d * r * t


def _bare(g): return Geo(g.v, g.f, None, g.src, g.tint)


def _flat(r0, r1, z, n=64):
    """A washer looking along +Z."""
    return lathe([(r1, z), (r0, z)], n).at(RX(math.pi / 2))


def body(it, half, depth, top, hole, wide, spruce, side, dark, pale, rings, dome=0.006, purfle=1.0):
    """Top with its rosette, sides, back, binding, and what one sees through the hole. `top`: z of the top."""
    P = outline(half); back = top - depth; soft = 0.002
    inner = P * ((np.linalg.norm(P[:, :2], axis=1)[:, None] - soft) / np.linalg.norm(P[:, :2], axis=1)[:, None])
    it.add(_bare(grid([_ring(_towards(inner, wide, t), top) for t in (0, 0.25, 0.5, 0.75, 1)])), spruce, None, 1.15)
    r = wide
    for w, mat, up in rings:          # from the outside in
        it.add(lathe([(r, 0.0), (r, up), (r - w, up), (r - w, 0.0)], 72).at(RX(math.pi / 2)), mat, T(0, 0, top), 1.6); r -= w
    it.add(lathe([(hole, -0.0030), (hole, 0.0)], 64).at(RX(math.pi / 2)).flip(), pale, T(0, 0, top), 0.6)
    it.add(_flat(hole, r, top), dark, None, 1.0)
    # sides, and the back that bows out a little
    it.add(grid([_ring(P, back + soft), _ring(P, back * 0.5 + top * 0.5), _ring(P, top - soft)]), side)
    C = P.mean(0) * (1, 1, 0); it.add(_bare(grid([_ring(C + (P - C) * (1 - t), back - dome * (1 - (1 - t) ** 2)) for t in (0.0, 0.02, 0.2, 0.4, 0.6, 0.8, 0.985)][::-1], cap0=False)), side, None, 0.9)
    it.add(_lid(C + (P - C) * 0.0155, back - dome), side)
    # binding along both edges, with a dark line inside it on the top
    for z, w in ((top - 0.0012, 0.0017), (back + 0.0012, 0.0015)): it.add(sweep(_ring(P, z), w, 6, closed=True, up=(0, 0, 1)), pale)
    Q = P * ((np.linalg.norm(P[:, :2], axis=1)[:, None] - 0.0042) / np.linalg.norm(P[:, :2], axis=1)[:, None]); it.add(sweep(_ring(Q, top - 0.0002), 0.0008 * purfle, 4, closed=True, up=(0, 0, 1)), dark)
    # through the hole: the inside of the box and the maker's label
    inside = M.wood('#8a6238', '#c09a62', 0.8, 2); deep = back + 0.004
    it.add(lathe([(hole * 0.98, top - 0.0030), (hole * 2.1, top - 0.0060), (hole * 2.3, deep + 0.004), (hole * 2.1, deep), (1e-5, deep)], 40).at(RX(math.pi / 2)), inside, None, 0.5)
    return P, back


def _lid(P, z):
    v = [q * (1, 1, 0) + (0, 0, z) for q in P]; n = len(v); return Geo(v, [tuple(range(n))[::-1]])


def neck(it, nut, joint, w0, w1, thick, heel, mat, board):
    """The part the hand runs along: flat under the fingerboard, round behind, with a heel that reaches down to the back."""
    rings = []; k = 15
    for y in np.concatenate([np.linspace(joint - 0.004, joint + 0.050, 12), np.linspace(joint + 0.075, nut - 0.012, 8), np.linspace(nut - 0.004, nut + 0.010, 3)]):
        t = (nut - y) / (nut - joint); w = (w0 + (w1 - w0) * t) / 2; d = thick * (0.92 + 0.10 * t); h = max(0.0, 1 - (y - joint) / 0.046); d = d + (heel - d) * h ** 2.4; w = w * (1 - 0.35 * h ** 1.5)
        a = np.linspace(0, math.pi, k); x = np.cos(a) * w; z = -np.abs(np.sin(a)) ** 0.82 * d
        rings.append(np.stack([x, np.full(k, y), board + z], 1))
    it.add(_solid(rings), mat)


def _solid(rings):
    g = grid(rings, cap0=True, cap1=True); p = g.v - g.v.mean(0); vol = sum(float(np.dot(p[f[0]], np.cross(p[f[i]], p[f[i + 1]]))) for f in g.f for i in range(1, len(f) - 1)); return g if vol > 0 else g.flip()


def fretboard(it, nut, scale, end, w0, w1, thick, n, ebony, metal, bone, pearl, marks):
    """Its upper side lies at z = -0.0034; the crowns of the frets reach up to -0.0018, just under the strings."""
    wide = lambda y: w0 + (w1 - w0) * (nut - y) / (scale / 2); z = -0.0034; a, b = nut, end
    poly = [(-wide(b) / 2, b), (wide(b) / 2, b), (wide(a) / 2, a), (-wide(a) / 2, a)]; it.add(plate(poly, thick, 0.0006, 1), ebony, T(0, 0, z - thick / 2), 1.3)
    ys = [nut - scale * (1 - 2 ** (-f / 12)) for f in range(1, n + 1)]
    for y in ys: w = wide(y) / 2 - 0.0004; it.add(sweep([v3(-w, y, z), v3(w, y, z)], 0.0011, 7, squash=(1.45, 1.0), up=(0, 0, 1)), metal, None, 0.8)
    for f in marks:
        y = (ys[f - 1] + (ys[f - 2] if f > 1 else nut)) / 2
        for x in ((-0.012, 0.012) if f == 12 else (0,)): it.add(lathe([(0.0026, 0), (0.0026, 0.00025), (0, 0.0003)], 18).at(RX(math.pi / 2)), pearl, T(x * w0 / 0.052, y, z), 0.8)
        it.add(sphere(0.0010, 8, 5), pearl, T(-wide(y) / 2, y, z - thick / 2), 0.5)
    it.add(rbox(w0, 0.0046, thick + 0.0030, 0.0010, 2), bone, T(0, nut + 0.0023, z - thick / 2 + 0.0012))
    return ys


def button(mat, M4, it, s=1.0):
    """The wing one turns: a flat, waisted knob on its shaft, along +X."""
    it.add(plate([(q[0], q[1]) for q in smooth([v3(0.000, -0.0028, 0), v3(0.006, -0.0066, 0), v3(0.013, -0.0072, 0), v3(0.0165, -0.0040, 0), v3(0.0165, 0.0040, 0), v3(0.013, 0.0072, 0), v3(0.006, 0.0066, 0), v3(0.000, 0.0028, 0)], 26, closed=True)], 0.0062, 0.0022, 3).at(S(s)), mat, M4)


def guitar():
    it = item('guitar', 'music', 1.7, 40); N, B, L = 0.480, -0.170, 0.650; top = -0.0125
    spruce, rose, ebony = M.wood('#c98d45', '#e6b86e', 0.20, 2, 0.35), M.wood('#2c130b', '#6e3419', 0.17, 2, 0.4), M.wood('#17110e', '#2f2420', 0.34, 2, 0.5)
    cedar, bone, pearl = M.wood('#6d3a1e', '#9c5e33', 0.26, 2, 0.5), M.plain('#efe4c8', 0.35), M.plain('#e6efe9', 0.16)
    red, green, straw, black = M.plain('#8c2f1c', 0.25), M.plain('#2f5a48', 0.25), M.plain('#dcb877', 0.25), M.plain('#1c120d', 0.25); brass, steel_ = M.gold('#d8a848', 0.22), M.steel('#c9ced2', 0.22, 0.4, 0.3)
    half = [(0.0, -0.3340), (0.075, -0.3290), (0.140, -0.3000), (0.1790, -0.2400), (0.1810, -0.1760), (0.1560, -0.1080), (0.1240, -0.0560), (0.1175, -0.0180), (0.1290, 0.0320), (0.1390, 0.0760), (0.1290, 0.1190), (0.0900, 0.1500), (0.0400, 0.1575), (0.0, 0.1580)]
    rings = [(0.0010, black, 0.0001), (0.0014, straw, 0.0001), (0.0009, red, 0.0001), (0.0060, None, 0.00015), (0.0009, red, 0.0001), (0.0014, straw, 0.0001), (0.0010, black, 0.0001)]
    body(it, half, 0.0940, top, 0.0430, 0.0590, spruce, rose, black, M.plain('#ead9b0', 0.28), [(w, m or M.plain('#5a2a1a', 0.3), u) for w, m, u in rings])
    # the rosette's mosaic: small lozenges round the hole
    for k in range(60):
        t = k * TAU / 60; col = (straw, green, red)[k % 3]; it.add(rbox(0.0030, 0.0030, 0.0006, 0.0001, 1), col, T(math.cos(t) * 0.0527, math.sin(t) * 0.0527, top + 0.0001) @ RZ(t + math.pi / 4), 0.8)
    neck(it, N, 0.155, 0.0520, 0.0620, 0.0165, 0.0880, cedar, -0.0084)
    ys = fretboard(it, N, L, 0.0465, 0.0520, 0.0620, 0.0066, 18, ebony, steel_, bone, pearl, (5, 7, 9, 12))
    # ---- bridge: wings, tie block, saddle
    G = T(0, B, top)
    it.add(plate([(q[0], q[1]) for q in smooth([v3(-0.094, -0.012, 0), v3(-0.045, -0.0140, 0), v3(0, -0.0145, 0), v3(0.045, -0.0140, 0), v3(0.094, -0.012, 0), v3(0.0955, 0, 0), v3(0.094, 0.012, 0), v3(0.045, 0.0140, 0), v3(0, 0.0145, 0), v3(-0.045, 0.0140, 0), v3(-0.094, 0.012, 0), v3(-0.0955, 0, 0)], 60, closed=True)], 0.0034, 0.0012, 2), rose, G @ T(0, -0.004, 0.0017))
    it.add(rbox(0.0830, 0.0110, 0.0090, 0.0012, 2), rose, G @ T(0, -0.0130, 0.0060)); it.add(rbox(0.0840, 0.0020, 0.0014, 0.0004, 1), bone, G @ T(0, -0.0082, 0.0104)); it.add(rbox(0.0840, 0.0020, 0.0014, 0.0004, 1), bone, G @ T(0, -0.0178, 0.0104))
    it.add(rbox(0.0820, 0.0080, 0.0060, 0.0010, 2), rose, G @ T(0, 0.0005, 0.0045)); it.add(rbox(0.0800, 0.0026, 0.0060, 0.0010, 2), bone, G @ T(0, 0, 0.0092))
    # ---- the slotted head, laid back a little
    H = T(0, N + 0.003, -0.0062) @ RX(-0.25); W, th = 0.0700, 0.0190; Z = -th / 2
    it.add(plate([(-0.0262, 0.0), (0.0262, 0.0), (0.0310, 0.0160), (0.0345, 0.0330), (-0.0345, 0.0330), (-0.0310, 0.0160)], th, 0.0012, 2), cedar, H @ T(0, 0, Z))
    for x, w in ((-0.0290, 0.0125), (0.0, 0.0145), (0.0290, 0.0125)): it.add(rbox(w, 0.1230, th, 0.0014, 2), cedar, H @ T(x, 0.0880, Z))
    crown = smooth([v3(-0.0352, 0.1430, 0), v3(-0.0358, 0.1650, 0), v3(-0.0300, 0.1730, 0), v3(-0.0200, 0.1720, 0), v3(-0.0120, 0.1800, 0), v3(0, 0.1880, 0), v3(0.0120, 0.1800, 0), v3(0.0200, 0.1720, 0), v3(0.0300, 0.1730, 0), v3(0.0358, 0.1650, 0), v3(0.0352, 0.1430, 0)], 50)
    it.add(plate([(q[0], q[1]) for q in np.vstack([crown, [v3(0.0, 0.1430, 0)]])][::-1], th, 0.0014, 2), cedar, H @ T(0, 0, Z)); face = np.vstack([crown * (0.93, 1, 1) + (0, -0.0022, 0)])
    it.add(plate([(q[0], q[1]) for q in face][::-1], 0.0012, 0.0004, 1), rose, H @ T(0, 0, 0.0004))
    it.add(lathe([(0.0042, 0), (0.0042, 0.0005), (0, 0.0008)], 24).at(RX(math.pi / 2)), pearl, H @ T(0, 0.1640, 0.0009))
    pegs = []; rows = (0.0480, 0.0850, 0.1220)
    for s in (-1, 1):
        it.add(rbox(0.0016, 0.1060, 0.0140, 0.0006, 2), brass, H @ T(s * 0.0360, 0.0850, Z)); it.add(rbox(0.0010, 0.0900, 0.0060, 0.0004, 1), steel_, H @ T(s * 0.0371, 0.0850, Z), 0.8)
        for q in (-0.0500, 0.0500): it.add(sphere(0.0019, 10, 6).at(S(0.7, 1, 1)), brass, H @ T(s * 0.0369, 0.0850 + q, Z), 0.6)
        for y in rows:
            it.add(drum(0.0034, 0.0240, 0.0006, 16), bone, H @ T(s * 0.0147, y, Z + 0.001) @ RZ(math.pi / 2))
            it.add(sweep([v3(0, 0, 0), v3(0, 0, -0.0165)], 0.0021, 8), steel_, H @ T(s * 0.0385, y - 0.007, Z + 0.0020)); it.add(lathe([(0.0060, -0.0016), (0.0062, 0), (0.0060, 0.0016)], 22, True, True), brass, H @ T(s * 0.0385, y, Z) @ RZ(math.pi / 2))
            button(bone, H @ T(s * 0.0385, y - 0.007, Z - 0.0150) @ RY(math.pi / 2), it, 0.95)
    for i in range(6):          # low strings on the left rollers, the outer ones on the nearest
        s, row = (-1, i) if i < 3 else (1, 5 - i); p = H @ np.array([s * (0.0175 - 0.0028 * row), rows[row], Z + 0.0044, 1.0]); pegs.append([round(float(c), 5) for c in p[:3]])
    it.extras['neck'] = json.dumps(dict(nut=N, bridge=B, tail=[-0.0082, -0.0005], gauge=[0.00055, 0.00048, 0.00040, 0.00042, 0.00036, 0.00032], wide=[0.0086, 0.0116], pegs=pegs, back=-0.0252, depth=0.094 + 0.0125))
    it.dot('rest', 0, -0.3340, -0.060)


def ukulele():
    it = item('ukulele', 'music', 2.0, 40); N, B, L = 0.275, -0.105, 0.380; top = -0.0100
    koa, dark, ebony = M.wood('#7a3f1a', '#c98544', 0.17, 2, 0.4), M.plain('#1f130c', 0.25), M.wood('#22160f', '#3f2a1c', 0.34, 2, 0.5); maho, bone, pearl = M.wood('#6a3319', '#97552c', 0.24, 2, 0.5), M.plain('#f1e6ca', 0.32), M.plain('#dceee8', 0.14)
    sea, sand, coral = M.plain('#2f8f8a', 0.2), M.plain('#ecd6a2', 0.25), M.plain('#d8623e', 0.25); steel_, brass = M.steel('#d2d6d9', 0.18, 0.3, 0.3), M.gold('#dcae50', 0.22)
    half = [(0.0, -0.1950), (0.0480, -0.1910), (0.0840, -0.1700), (0.1020, -0.1330), (0.0995, -0.0950), (0.0810, -0.0560), (0.0680, -0.0270), (0.0655, -0.0060), (0.0710, 0.0220), (0.0765, 0.0460), (0.0700, 0.0700), (0.0480, 0.0850), (0.0200, 0.0880), (0.0, 0.0880)]
    body(it, half, 0.0600, top, 0.0255, 0.0360, koa, koa, dark, M.plain('#eedfb8', 0.26), [(0.0010, dark, 0.0001), (0.0012, sand, 0.0001), (0.0045, sea, 0.00015), (0.0012, sand, 0.0001), (0.0010, dark, 0.0001)], 0.004, 0.8)
    for k in range(28):          # rope inlay round the hole
        t = k * TAU / 28; it.add(rbox(0.0009, 0.0052, 0.0006, 0.0001, 1), sand if k % 2 else pearl, T(math.cos(t) * 0.0316, math.sin(t) * 0.0316, top + 0.0001) @ RZ(t + 0.7), 0.8)
    neck(it, N, 0.0860, 0.0360, 0.0440, 0.0145, 0.0540, maho, -0.0070)
    fretboard(it, N, L, 0.0300, 0.0360, 0.0440, 0.0052, 15, ebony, steel_, bone, pearl, (5, 7, 10, 12))
    G = T(0, B, top)
    it.add(plate([(-0.0400, -0.0095), (0.0400, -0.0095), (0.0420, -0.0040), (0.0400, 0.0085), (-0.0400, 0.0085), (-0.0420, -0.0040)], 0.0060, 0.0016, 2), ebony, G @ T(0, -0.0020, 0.0030)); it.add(rbox(0.0520, 0.0024, 0.0052, 0.0009, 2), bone, G @ T(0, 0, 0.0070))
    for x in (-1.5, -0.5, 0.5, 1.5): it.add(sphere(0.0017, 10, 6), bone, G @ T(x * 0.0125, -0.0085, 0.0058), 0.7)
    # a small sun and two waves let into the top beside the bridge
    for k in range(8): t = math.pi * (k + 0.5) / 8; it.add(rbox(0.0007, 0.0040, 0.0005, 0.0001, 1), coral, T(0.0 + math.cos(t) * 0.0130, -0.1620 + math.sin(t) * 0.0130, top + 0.0001) @ RZ(t - math.pi / 2), 0.7)
    a = np.linspace(0, math.pi, 20); it.add(plate([(math.cos(t) * 0.0085, math.sin(t) * 0.0085) for t in a], 0.0006, 0, 1), coral, T(0, -0.1620, top + 0.0001))
    for y in (-0.1650, -0.1690): it.add(sweep([v3(x, y + 0.0012 * math.sin(x * 330), top) for x in np.linspace(-0.018, 0.018, 30)], 0.0006, 5), sea, None, 0.7)
    # ---- head with four pegs through it
    H = T(0, N + 0.003, -0.0050) @ RX(-0.20); th = 0.0125; q = smooth([v3(0.0185, 0.0, 0), v3(0.0215, 0.0180, 0), v3(0.0290, 0.0320, 0), v3(0.0300, 0.0600, 0), v3(0.0325, 0.0920, 0), v3(0.0290, 0.1060, 0), v3(0.0180, 0.1040, 0), v3(0.0090, 0.1110, 0), v3(0.0, 0.1130, 0)], 40)
    P = np.vstack([q, (q * (-1, 1, 1))[::-1][1:]]); it.add(plate([(p[0], p[1]) for p in P], th, 0.0014, 2), maho, H @ T(0, 0, -th / 2)); it.add(plate([(p[0] * 0.95, 0.056 + (p[1] - 0.056) * 0.965) for p in P], 0.0012, 0.0004, 1), koa, H @ T(0, 0, 0.0003))
    it.add(lathe([(0.0050, 0), (0.0050, 0.0005), (0, 0.0009)], 26).at(RX(math.pi / 2)), pearl, H @ T(0, 0.0900, 0.0008)); pegs = []
    for i, (s, y) in enumerate(((-1, 0.0420), (-1, 0.0740), (1, 0.0740), (1, 0.0420))):
        X = H @ T(s * 0.0175, y, 0); it.add(lathe([(0.0046, 0.0008), (0.0046, 0.0022), (0.0034, 0.0030), (0.0024, 0.0034), (0.0022, 0.0080), (0.0026, 0.0095), (0.0026, 0.0115), (0, 0.0120)], 20).at(RX(math.pi / 2)), steel_, X)
        it.add(rbox(0.0130, 0.0180, 0.0060, 0.0014, 2), steel_, X @ T(0, 0, -th - 0.0030)); it.add(sweep([v3(0, 0, 0), v3(s * 0.0190, 0, 0)], 0.0018, 8), steel_, X @ T(s * 0.0050, 0, -th - 0.0030)); button(bone, X @ T(s * 0.0225, 0, -th - 0.0030) @ (RZ(math.pi) if s < 0 else np.eye(4)), it, 0.85)
        p = X @ np.array([-s * 0.0022, 0, 0.0070, 1.0]); pegs.append([round(float(c), 5) for c in p[:3]])
    it.extras['neck'] = json.dumps(dict(nut=N, bridge=B, tail=[-0.0085, -0.0030], gauge=[0.00036, 0.00046, 0.00042, 0.00034], wide=[0.0090, 0.0125], pegs=pegs, back=-0.0217, depth=0.060 + 0.010))
    it.dot('rest', 0, -0.1950, -0.040)


def stand(name, high, wide, deep, catch, foot_y, half_deep, neck_back):
    """A folding stand of bent ash: two legs in front with padded pegs that carry the body, one behind, a cradle for the neck. Foot at y = 0,
    the instrument leans back in it, its front to +Z. `seat`: where its origin comes to be and how far it leans."""
    it = item(name, 'music', 0.8, 42); ash, brass, felt, cord = M.wood('#a9713a', '#dba764', 0.36, 2, 0.6), M.gold('#c8963c', 0.28), M.felt('#5b2a22'), M.rope('#d9c597', '#8c6c3c', 260, 3, 0.0006); lean = 0.24
    tip = v3(0, high, -math.tan(lean) * high)
    for s in (-1, 1):
        foot = v3(s * wide * 1.25, 0, deep * 0.55); leg = smooth([foot, foot * 0.62 + tip * 0.38 + (s * 0.012, 0, 0.004), tip + (s * 0.016, -0.03, 0)], 26); it.add(sweep(leg, np.linspace(0.0115, 0.0085, 26), 12), ash); it.add(drum(0.0135, 0.0100, 0.0030, 18), M.rubber('#2b2420'), T(foot[0], 0.0045, foot[2]))
        a = leg[int(26 * catch / high * 1.0)]; e = a + (0, 0.004, deep * 0.80); it.add(sweep(smooth([a, a * 0.5 + e * 0.5 + (0, -0.004, 0), e, e + (0, 0.030, 0.004)], 22), 0.0080, 12), ash); it.add(sweep(smooth([a + (0, 0.0032, 0.014), a * 0.5 + e * 0.5, e + (0, 0.004, -0.006)], 12), 0.0112, 12), felt); it.add(sphere(0.0098, 14, 9), brass, T(*(e + (0, 0.034, 0.004)))); it.add(drum(0.0125, 0.0080, 0.002, 18), brass, T(*a) @ RX(math.pi / 2))
    back = v3(0, 0, -deep * 1.05 - math.tan(lean) * high); it.add(sweep(smooth([back, back * 0.5 + tip * 0.5 + (0, 0, -0.012), tip + (0, -0.02, -0.012)], 22), np.linspace(0.0115, 0.0090, 22), 12), ash); it.add(drum(0.0135, 0.0100, 0.0030, 18), M.rubber('#2b2420'), T(back[0], 0.0045, back[2]))
    k = 0.40; A = v3(-wide * 1.25 * (1 - k), k * high, deep * 0.55 * (1 - k) + tip[2] * k); C = back * (1 - k) + tip * k; D = A * (-1, 1, 1)
    for a, b in ((A, D), (A, C), (D, C)): it.add(sweep([a + (b - a) * t + (0, -0.030 * 4 * t * (1 - t), 0) for t in np.linspace(0, 1, 16)], 0.0022, 7), cord, None, 0.8)
    it.add(rbox(0.0560, 0.0440, 0.0300, 0.0080, 3), ash, T(*(tip + (0, -0.018, -0.004)))); it.add(sweep([v3(-0.030, high - 0.018, tip[2] - 0.004), v3(0.030, high - 0.018, tip[2] - 0.004)], 0.0050, 14), brass)
    U = smooth([tip + (-0.046, 0.026, 0.040), tip + (-0.042, 0.004, 0.022), tip + (-0.020, -0.004, 0.010), tip + (0.020, -0.004, 0.010), tip + (0.042, 0.004, 0.022), tip + (0.046, 0.026, 0.040)], 36); it.add(sweep(U, 0.0075, 12), felt); [it.add(sphere(0.0088, 14, 9), brass, T(*q)) for q in (U[0], U[-1])]
    c, d = math.cos(lean), math.sin(lean); cradle = tip + (0, 0.0035, 0.0100); y = catch + 0.0120 - foot_y * c - half_deep * d; along = (cradle[1] - y - neck_back * d) / c; z = cradle[2] + along * d - neck_back * c
    print('STAND', name, 'neck held at', round(along, 3), 'body stands at z', round(z - foot_y * d + half_deep * c, 3), 'pegs from', round(a[2], 3), 'to', round(e[2], 3)); it.extras['seat'] = json.dumps(dict(y=round(y, 4), z=round(z, 4), lean=lean))


def pick():
    """A plectrum of horn, kept between the strings at the head when nobody plays."""
    it = item('pick', 'music', 1.6, 40); q = smooth([v3(0, -0.0150, 0), v3(0.0090, 0.0020, 0), v3(0.0125, 0.0110, 0), v3(0.0, 0.0145, 0), v3(-0.0125, 0.0110, 0), v3(-0.0090, 0.0020, 0)], 40, closed=True); it.add(plate([(p[0], p[1]) for p in q], 0.0010, 0.0003, 1), M.shell_('#8a4a1c', '#3a1a0c', 3, 0.15))


def build():
    guitar(); ukulele(); stand('guitar_stand', 0.62, 0.150, 0.150, 0.105, -0.334, -0.060, -0.0275); stand('uke_stand', 0.36, 0.090, 0.110, 0.075, -0.195, -0.040, -0.0235)
