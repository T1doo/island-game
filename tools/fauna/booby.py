"""The blue-footed booby of the sea-cliff waterfall: a white and brown body, a long pointed beak, large webbed feet of
a blue nobody believes, and two pairs of wings, folded and open, of which the animation shows one or the other.
Stands about 0.55 m tall. The shared parts (feathers, tubes, eyes) come from macaw.py.

    python tools/fauna/booby.py && node tools/fauna/pack.mjs booby
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from geo import Mesh, mix, norm, png, smooth, spline, srgb, to_srgb, write_glb
from macaw import OUT, SIDE, UV_PLAIN, body_grid, ellipsoid, eye, feather, feather_paint, finish, plumes, sdf_grad, smin, tube

# along the body as it stands, and out of its back; the open wings lie in the plane of FORE and SIDE
FORE = norm([0, 0.62, 0.78]); BACK = norm([0, 0.78, -0.62])
SHOULDER = np.array([0.070, 0.338, 0.030])
ELBOW, WRIST, HAND = (0.15, -0.05), (0.34, 0.03), (0.50, 0.0)


def open_wing(x, f, d):
    """A point of the open left wing: x out from the shoulder, f towards the head, d above the wing."""
    x, f, d = np.broadcast_arrays(np.asarray(x, float), f, d)
    return SHOULDER + x[..., None] * SIDE + f[..., None] * FORE + d[..., None] * BACK


JOINTS = [('root', None, (0, 0, 0)), ('body', 'root', (0, 0.235, -0.030)), ('neck', 'body', (0, 0.355, 0.062)), ('neck2', 'neck', (0, 0.425, 0.092)),
          ('head', 'neck2', (0, 0.488, 0.108)), ('jaw', 'head', (0, 0.486, 0.140)), ('tail', 'body', (0, 0.165, -0.165))]
for _s, _m in (('_l', 1), ('_r', -1)):
    JOINTS += [('fold' + _s, 'body', (0.080 * _m, 0.345, 0.040)), ('wing1' + _s, 'body', tuple(SHOULDER * [_m, 1, 1])),
               ('wing2' + _s, 'wing1' + _s, tuple(open_wing(*ELBOW, 0) * [_m, 1, 1])), ('wing3' + _s, 'wing2' + _s, tuple(open_wing(*WRIST, 0) * [_m, 1, 1])),
               ('leg' + _s, 'body', (0.048 * _m, 0.165, -0.040)), ('shin' + _s, 'leg' + _s, (0.050 * _m, 0.092, -0.022)), ('foot' + _s, 'shin' + _s, (0.050 * _m, 0.022, -0.030))]

WHITE, CREAM, BROWN, DARK, EDGE = srgb(0xF4F1EA), srgb(0xD9C6A6), srgb(0x6B4E38), srgb(0x3B2B21), srgb(0xB79B78)
BLUE, BLUE_DARK = srgb(0x2FB0DE), srgb(0x1C7FB4)
BEAK, BEAK_DARK, SKIN, IRIS = srgb(0x7E9DB0), srgb(0x43586A), srgb(0x3E5262), srgb(0xF6E07A)


def sdf(p):
    d = ellipsoid(p, (0, 0.248, -0.040), (0.088, 0.165, 0.080), 0.92)
    d = smin(d, ellipsoid(p, (0, 0.312, 0.035), (0.080, 0.095, 0.072), 0.65), 0.04)
    d = smin(d, ellipsoid(p, (0, 0.178, -0.150), (0.044, 0.095, 0.036), 1.05), 0.04)
    d = smin(d, ellipsoid(p, (0, 0.405, 0.080), (0.041, 0.095, 0.043), 0.30), 0.045)
    d = smin(d, ellipsoid(p, (0, 0.500, 0.112), (0.036, 0.036, 0.048), 0.0), 0.028)
    return smin(d, ellipsoid(p, (0, 0.492, 0.150), (0.024, 0.024, 0.034), 0.0), 0.02)      # to the root of the beak


SPINE = [(0, 0.115, -0.235), (0.14, 0.172, -0.150), (0.32, 0.238, -0.055), (0.5, 0.302, 0.030), (0.64, 0.365, 0.070), (0.8, 0.435, 0.094), (0.9, 0.490, 0.110), (1, 0.560, 0.128)]


def body_paint(P):
    p, ang, f, noise = plumes(P, lambda y: mix(0.024, 0.0085, smooth(0.30, 0.44, y)), seed=8)
    x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
    back = (1 - np.cos(ang)) / 2
    neck = smooth(0.375, 0.425, y + 0.02 * back)
    # brown above with a pale hem on every feather, white below, the line between them ragged
    col = mix(np.ones(3) * WHITE, WHITE * 0.96, np.clip(noise(20), 0, 1)[..., None])
    mantle = smooth(0.50, 0.60, back + 0.02 * noise(6) + 0.02 * (f['jitter'] - 0.5))
    hem = np.exp(-f['edge'] * 6)
    brown = mix(mix(BROWN, DARK, (0.6 * f['jitter'])[..., None]), EDGE, (0.75 * hem)[..., None])
    col = mix(col, brown, (mantle * (1 - neck))[..., None])
    # a white patch where the neck leaves the back, another on the rump
    nape = np.exp(-((y - 0.398 + 0.004 * noise(8)) / 0.020) ** 2) * smooth(0.6, 0.8, back)
    rump = np.exp(-((z + 0.150) / 0.022) ** 2) * smooth(0.6, 0.8, back)
    col = mix(col, WHITE, np.clip(nape + 0.8 * rump, 0, 1)[..., None])
    # head and neck: pale cinnamon with dark streaks along the feathers
    streak = smooth(0.45, 0.95, 0.5 + 0.5 * np.sin(ang * 34 + 2.2 * noise(7) + 5 * np.sin(y * 120))) * smooth(0.02, 0.5, f['edge'])
    head = mix(CREAM * 1.05, BROWN * 0.95, (streak * (0.35 + 0.5 * back) + 0.10 * smooth(0.47, 0.53, y))[..., None])
    head = mix(head, WHITE, (0.75 * smooth(0.55, 0.15, back) * smooth(0.47, 0.43, y))[..., None])
    col = mix(col, head, neck[..., None])
    lum = 1 + 0.10 * (f['jitter'] - 0.5) + 0.07 * f['barb'] * (1 - 0.6 * neck) + 0.06 * hem - 0.26 * f['under'] * (0.45 + 0.55 * np.maximum(mantle, neck))
    col = np.maximum(col * np.clip(lum, 0.4, 1.4)[..., None], 0)
    # bare dark skin round the beak, reaching back to the eye
    face = smooth(-0.0015, 0.0035, z - 0.1475 - 0.016 * np.exp(-((y - 0.503) / 0.011) ** 2) * -1 + 0.0008 * noise(4))
    return np.clip(mix(col, SKIN * (1 + 0.06 * noise(3))[..., None], face[..., None]), 0, 1)


def atlas(P):
    img = np.ones((1024, 1024, 3))
    img[:512] = body_paint(P)
    f = lambda k, s: np.repeat(feather_paint(256, 512, k, s)[..., None], 3, 2)
    img[512:, :256] = f('flight', 15); img[512:, 256:512] = f('contour', 16)
    return (to_srgb(img) * 255 + 0.5).astype(np.uint8)


def loft(m, hi, top, bot, wid, colour, bones):
    """A beak half: closed rings between an upper and a lower line (parameter, y, z) of the given half width."""
    n, ns = (13, 13) if hi else (5, 7)
    s = np.linspace(0, 1, n); ph = np.linspace(0, 2 * np.pi, ns)
    t, b, w = spline(top, s), spline(bot, s), spline(wid, s)[:, 0]
    c, h = (t + b) / 2, (t - b) / 2
    B = np.stack([w[:, None] * np.sin(ph)[None], c[:, :1] + h[:, :1] * np.cos(ph)[None], c[:, 1:] + h[:, 1:] * np.cos(ph)[None]], -1)
    m.grid(B, np.full((n, ns, 2), UV_PLAIN), colour(s[:, None], np.cos(ph)[None]), bones, closed=True, flip=True)


def foot(m, hi, sfx, mir):
    """Four toes in one web, the hind one swung round to the inside."""
    toes = [(-2.05, 0.050), (-0.52, 0.086), (0.06, 0.104), (0.58, 0.098)]
    ta, tl = np.array([t[0] for t in toes]), np.array([t[1] for t in toes])
    na, nr = (31, 9) if hi else (10, 4)
    a = np.unique(np.concatenate([np.linspace(ta[0], ta[-1], na), ta])); r = np.linspace(0, 1, nr)
    k = np.clip(np.searchsorted(ta, a, side='right') - 1, 0, 2); u = (a - ta[k]) / (ta[k + 1] - ta[k])
    L = (tl[k] * (1 - u) + tl[k + 1] * u) * (1 - 0.20 * np.sin(np.pi * u) ** 0.8)
    o = np.array([0.050, 0, -0.030])
    A, R = np.meshgrid(a, r)
    D = R * L[None]
    ridge = np.exp(-(np.min(np.abs(A[..., None] - ta), -1) * np.maximum(D, 0.01) / 0.0042) ** 2)
    knuckle = 0.85 + 0.15 * np.cos(R * 4 * 2 * np.pi)
    y = 0.0035 + 0.0200 * (1 - smooth(0, 0.26, R)) + ridge * 0.0072 * (1 - 0.5 * R) * knuckle * smooth(0, 0.2, R)
    T = np.stack([o[0] + np.sin(A) * D, y, o[2] + np.cos(A) * D], -1)
    fold = 0.5 + 0.5 * np.cos(R * 26 + 3 * np.sin(A * 9))
    c = mix(mix(BLUE, BLUE_DARK, ((0.25 + 0.45 * fold) * (1 - ridge))[..., None]), mix(BLUE, WHITE, 0.22), (0.6 * ridge)[..., None])
    sg = mir[0] > 0
    m.grid(T * mir, np.full(T.shape[:2] + (2,), UV_PLAIN), c, 'foot' + sfx, flip=not sg, ao=0.5)
    U = T.copy(); U[..., 1] = 0.0012
    m.grid(U * mir, np.full(T.shape[:2] + (2,), UV_PLAIN), BLUE * 0.9, 'foot' + sfx, flip=sg, ao=False)
    for ang, l in toes:                                   # claws
        d = np.array([np.sin(ang), 0, np.cos(ang)]); e = o + d * l * 0.97 + [0, 0.0048, 0]
        tube(m, np.array([e, e + d * 0.007 + [0, 0.001, 0], e + d * 0.013 + [0, -0.0035, 0]]) * mir, [0.0030, 0.0022, 0.0004], 6 if hi else 4, DARK * 0.8, 'foot' + sfx)


def folded_wing(m, hi, g, sfx, mir):
    """A sheet laid over the side of the body with the feathers on it; the long primaries cross over the tail."""
    K = [(0, 0.070, 0.362, 0.052), (0.12, 0.088, 0.336, 0.030), (0.3, 0.096, 0.290, -0.026), (0.5, 0.086, 0.236, -0.096), (0.75, 0.054, 0.172, -0.182), (1.0, 0.020, 0.118, -0.272), (1.12, 0.012, 0.097, -0.305)]
    W = [(0, 0.020), (0.10, 0.046), (0.28, 0.064), (0.5, 0.058), (0.75, 0.037), (1.0, 0.017), (1.12, 0.011)]

    def sheet(al, b, lift):
        al = np.asarray(al, float); b = np.broadcast_to(np.asarray(b, float), al.shape)
        c = spline(K, al.ravel()).reshape(al.shape + (3,)); w = spline(W, al.ravel()).reshape(al.shape)
        t = norm(spline(K, np.minimum(al.ravel() + 0.02, 1.12)) - spline(K, al.ravel() - 0.02)).reshape(al.shape + (3,))
        out = norm(np.stack([np.ones_like(al), 0.30 + 0 * al, -0.12 - 0.3 * smooth(0.5, 1, al)], -1))
        out = norm(out - (out * t).sum(-1, keepdims=True) * t)
        sd = np.cross(out, t); sd *= np.sign(sd[..., 1:2])                                  # towards the back
        p = c + sd * (b * w)[..., None] - out * (0.30 * w * b * b)[..., None]
        rim = np.maximum(np.clip(np.abs(b), 0, 1) ** 3, 1 - smooth(0.0, 0.11, al))
        gap = mix(0.0085, -0.005, rim); hold = (1 - smooth(0.45, 0.70, al)) * np.where(b < 0, 1.0, 0.85)
        for _ in range(4):
            d = sdf(p); e = gap - d
            p = p + sdf_grad(p, field=sdf) * np.where(e > 0, e * np.maximum(hold, 1 - rim), e * hold)[..., None]
        n = norm(norm(out + sd * (0.55 * b)[..., None]) * (1 - 0.55 * hold[..., None]) + sdf_grad(p, field=sdf) * 0.55 * hold[..., None])
        return (p + n * (np.asarray(lift) * (1 - 0.7 * rim * hold))[..., None]) * mir, sd * mir, n * mir

    def laid(a0, a1, b0, b1, w, l0, l1, kind, c0, c1, segs):
        f = lambda s: sheet(a0 + (a1 - a0) * s, b0 + (b1 - b0) * s, l0 + (l1 - l0) * s)
        feather(m, lambda s: f(s)[0], lambda s: f(s)[1], lambda s: f(s)[2], w, kind, c0, c1, 'fold' + sfx, segs=segs, camber=0.10, tint=g.uniform(0.86, 1.10))

    al, bb = np.meshgrid(np.linspace(0.0, 0.86, 12 if hi else 6), np.linspace(-0.90, 0.90, 7 if hi else 4), indexing='ij')
    U, _, UN = sheet(al, bb, 0 * al)
    m.grid(U, np.full(U.shape[:2] + (2,), UV_PLAIN), mix(DARK, BROWN, 0.6), 'fold' + sfx, N=UN, flip=mir[0] < 0)
    n = 7 if hi else 3
    for i in range(n):                                    # primaries
        f = i / (n - 1)
        laid(0.50, 0.86 + 0.26 * (1 - f) ** 0.8, -0.78 + 0.9 * f, -0.62 + 0.95 * f, 0.015 if hi else 0.028, 0.0014 + 0.0005 * i, 0.0014 + 0.0006 * i, 'prim', mix(DARK, BROWN, 0.45), DARK * 0.65, 5 if hi else 3)
    for (a0, a1, slope, n, w, lift, c) in ([(0.34, 0.80, -0.13, 9, 0.0165, 0.0040, DARK * 1.15), (0.22, 0.55, -0.05, 9, 0.0160, 0.0072, BROWN * 0.92), (0.13, 0.41, -0.03, 9, 0.0155, 0.0098, BROWN), (0.055, 0.29, 0, 8, 0.0155, 0.0116, BROWN), (0.0, 0.185, 0, 7, 0.0150, 0.0128, BROWN * 1.08)]
                                           if hi else [(0.34, 0.78, -0.12, 3, 0.044, 0.0040, DARK * 1.15), (0.15, 0.50, -0.04, 3, 0.044, 0.0080, BROWN * 0.95), (0.0, 0.28, 0, 3, 0.042, 0.0115, BROWN)]):
        for i in range(n):                                # secondaries and coverts, each with its pale hem
            f = i / (n - 1); b = -0.92 + 1.84 * f
            laid(a0, a1 + slope * f + g.uniform(-0.01, 0.01), b, b * 0.97, w, lift, lift + 0.0012, 'contour', c, mix(c, EDGE, 0.8), 4 if hi else 2)


def spread_wing(m, hi, g, sfx, mir):
    """The open wing, long and narrow; brown above, below brown with white along the arm."""
    ow = lambda x, f, d: open_wing(x, f, d) * mir
    spanx = np.array([-0.020, 0.05, ELBOW[0], 0.25, WRIST[0], 0.43, HAND[0] + 0.015])
    lead = np.array([0.030, 0.034, 0.034, 0.042, 0.052, 0.034, 0.004]); chord = np.array([0.110, 0.112, 0.110, 0.094, 0.066, 0.044, 0.014]); thick = np.array([0.020, 0.019, 0.016, 0.012, 0.010, 0.006, 0.002])
    k = np.linspace(0, 2 * np.pi, 11 if hi else 7)
    pf, pd = (np.cos(k) - 1) / 2, np.sin(k) * np.where(np.sin(k) > 0, 1.0, 0.55) * (0.6 + 0.4 * np.cos(k))

    def arm(x):
        w3 = smooth(WRIST[0] - 0.03, WRIST[0] + 0.03, x); w2 = smooth(ELBOW[0] - 0.05, ELBOW[0] + 0.05, x) * (1 - w3)
        return {'wing3' + sfx: w3, 'wing2' + sfx: w2, 'wing1' + sfx: np.clip(1 - w3 - w2, 0, 1)}
    A = ow(spanx[:, None], lead[:, None] + pf[None] * chord[:, None], pd[None] * thick[:, None])
    m.grid(A, np.full(A.shape[:2] + (2,), UV_PLAIN), np.where((pd < 0)[None, :, None], WHITE * 0.8, BROWN * 0.9), {n: np.repeat(v, len(k)) for n, v in arm(spanx).items()}, closed=True, flip=mir[0] < 0, ao=0.5)

    def fly(x, f, d, ang, L, w, kind, c, under, segs, bend=0.05, below=False):
        dr, nx = (np.sin(ang), -np.cos(ang)), (np.cos(ang), np.sin(ang))
        line = lambda s: ow(x + dr[0] * s * L - nx[0] * bend * L * s * s, f + dr[1] * s * L - nx[1] * bend * L * s * s, d + 0.012 * L * np.sin(s * 3))
        sd = norm(SIDE * nx[0] + FORE * nx[1]) * mir; up = (BACK * mir) * (-1 if below else 1)
        feather(m, line, lambda s: np.repeat(sd[None], len(s), 0), lambda s: np.repeat(up[None], len(s), 0), w, kind, c[0], c[1], arm(np.array(x)), segs=segs, under=under, camber=0.14, tint=g.uniform(0.88, 1.08), ao=0.5)

    under = (BROWN * 0.9, DARK)
    n = 10 if hi else 4
    for i in range(n):                                    # primaries
        f = i / (n - 1)
        fly(WRIST[0] + 0.006 + (HAND[0] - WRIST[0]) * f ** 0.9, 0.004 - 0.004 * f, 0.0007 * (n - i), 0.12 + 1.27 * f ** 1.1, 0.165 + 0.085 * f ** 0.8, 0.0185 if hi else 0.045, 'prim', (DARK * 0.95, DARK * 0.65), under, 5 if hi else 3)
    n = 14 if hi else 5
    for i in range(n):                                    # secondaries
        f = i / (n - 1)
        fly(0.006 + (WRIST[0] - 0.006) * f, -0.040 + 0.038 * f ** 2, 0.0005 * (n - i) + 0.003, -0.05 + 0.16 * f, 0.120 + 0.045 * f, 0.0185 if hi else 0.050, 'flight', (DARK * 1.1, DARK * 0.85), under, 4 if hi else 2, bend=0.02)
    span = HAND[0] - 0.004
    for (nn, back, L, w, lift, c) in ([(17, 0.026, 0.080, 0.0190, 0.0105, BROWN * 0.92), (16, 0.002, 0.060, 0.0180, 0.0135, BROWN), (15, -0.020, 0.046, 0.0175, 0.0165, BROWN * 1.08)] if hi else [(5, 0.022, 0.078, 0.056, 0.0105, BROWN * 0.92), (5, -0.014, 0.060, 0.056, 0.0150, BROWN)]):
        for i in range(nn):                               # coverts above
            x = -0.006 + span * i / (nn - 1); out = 1 - 0.45 * smooth(WRIST[0], HAND[0], x)
            fly(x, np.interp(x, spanx, lead) - (0.050 + back) * out, lift * (0.35 + 0.65 * np.interp(x, spanx, thick) / 0.02), -0.05 + 1.05 * smooth(WRIST[0] - 0.08, HAND[0] + 0.05, x), L * (0.75 + 0.25 * out), w, 'contour', (c, mix(c, EDGE, 0.7)), None, 4 if hi else 2, bend=0)
    for (nn, back, L, w, lift) in ([(13, 0.020, 0.078, 0.0225, -0.0070), (12, -0.010, 0.056, 0.0215, -0.0100)] if hi else [(5, 0.008, 0.085, 0.060, -0.0085)]):
        for i in range(nn):                               # and below
            x = (span - 0.03) * i / (nn - 1)
            fly(x, np.interp(x, spanx, lead) - 0.046 - back, lift, -0.05 + 1.0 * smooth(WRIST[0] - 0.08, HAND[0] + 0.05, x), L, w, 'contour', (WHITE * 0.9, mix(WHITE, BROWN, smooth(0.1, 0.45, x) * 0.6)), None, 3 if hi else 2, bend=0, below=True)


def build(detail=1.0):
    g = np.random.default_rng(5); hi = detail >= 1
    m = Mesh(JOINTS)
    P, _ = body_grid(48 if hi else 18, 33 if hi else 13, SPINE, sdf)
    rows, cols = P.shape[:2]
    uv = np.stack(np.broadcast_arrays(np.linspace(0, 1, cols)[None], np.linspace(0.002, 0.498, rows)[:, None]), -1)
    along = P[..., 1] + 0.25 * P[..., 2]
    wh, w2, w1 = smooth(0.485, 0.520, along), smooth(0.425, 0.475, along), smooth(0.335, 0.420, along)
    wt = (1 - smooth(-0.19, -0.13, P[..., 2])) * 0.8
    m.grid(P, uv, (1, 1, 1), {'head': wh.ravel(), 'neck2': (w2 * (1 - wh)).ravel(), 'neck': (w1 * (1 - w2)).ravel(), 'tail': wt.ravel(), 'body': ((1 - w1) * (1 - wt)).ravel()}, closed=True)

    # ---- tail: a long wedge
    root = np.array([0, 0.172, -0.178]); down = norm([0, -0.50, -0.86]); up = norm([0, 0.86, -0.50])
    L = [0.195, 0.180, 0.160, 0.138, 0.112]
    for i in ([4, 3, 2, 1, 0] if hi else [4, 2, 0]):
        for sg in (-1, 1):
            d = norm(down * np.cos(0.10 * i + 0.03) + SIDE * sg * np.sin(0.10 * i + 0.03)); sd = norm(np.cross(up, d))
            o = root + SIDE * sg * (0.006 + 0.0045 * i) + up * (0.008 - 0.0020 * i + (0.0009 if sg > 0 else 0))
            c = mix(BROWN * 0.9, EDGE, 0.12 * (4 - i))
            feather(m, lambda s, o=o, d=d, l=L[i]: o + d * (s * l)[:, None], lambda s, sd=sd: np.repeat(sd[None], len(s), 0), lambda s: np.repeat(up[None], len(s), 0), 0.0165 if hi else 0.026, 'tail', c, c * 0.75, 'tail', segs=5 if hi else 3,
                    under=(BROWN * 0.9, DARK), camber=0.2, tint=g.uniform(0.92, 1.05))
    for u, col, n in ((1, WHITE * 0.9, 7), (-1, WHITE, 7)):   # coverts over and under its root
        for i in range(n if hi else 3):
            f = (i / ((n if hi else 3) - 1) - 0.5) * 2; d = norm(down + SIDE * f * 0.16); v = up * u
            o = root + SIDE * f * 0.020 + v * (0.013 - 0.008 * f * f) - down * 0.030
            feather(m, lambda s, o=o, d=d, v=v: o + d * (s * 0.098)[:, None] + v * (0.004 * np.sin(s * np.pi))[:, None], lambda s, d=d, v=v: np.repeat(norm(np.cross(v, d))[None], len(s), 0), lambda s, v=v, f=f: np.repeat(norm(v + SIDE * f * 0.7)[None], len(s), 0),
                    0.016 if hi else 0.026, 'contour', col, mix(col, BROWN, 0.35 if u > 0 else 0), 'tail', segs=4 if hi else 3, tint=g.uniform(0.94, 1.04))

    for sg, sfx in ((1, '_l'), (-1, '_r')):
        mir = np.array([sg, 1, 1])
        folded_wing(m, hi, g, sfx, mir)
        spread_wing(m, hi, g, sfx, mir)
        # ---- leg: white trousers, a short blue shank
        th = np.array([[0.045, 0.205, -0.045], [0.049, 0.170, -0.038], [0.051, 0.135, -0.030], [0.050, 0.105, -0.025], [0.050, 0.088, -0.0235]]) * mir
        ns = 10 if hi else 6
        rep = lambda v: np.repeat(v, ns + 1)
        tube(m, th, [0.040, 0.038, 0.029, 0.0175, 0.0085], ns, WHITE * 0.93, {'leg' + sfx: rep([1, 1, 0.75, 0.3, 0]), 'shin' + sfx: rep([0, 0, 0.25, 0.7, 1])})
        sh = np.array([[0.050, 0.095, -0.0225], [0.050, 0.070, -0.026], [0.050, 0.045, -0.030], [0.050, 0.022, -0.031], [0.050, 0.012, -0.030], [0.050, 0.004, -0.029], [0.050, 0.0014, -0.028]]) * mir
        tube(m, sh, [0.0080, 0.0074, 0.0076, 0.0098, 0.0118, 0.0105, 0.0030], 9 if hi else 5, mix(BLUE, BLUE_DARK, 0.25), {'shin' + sfx: np.repeat([1, 1, 1, 0.5, 0, 0, 0], (9 if hi else 5) + 1), 'foot' + sfx: np.repeat([0, 0, 0, 0.5, 1, 1, 1], (9 if hi else 5) + 1)})
        foot(m, hi, sfx, mir)
        eye(m, hi, np.array([0.030, 0.506, 0.139]), 0.0064, sg, IRIS, SKIN * 0.7, sdf)

    # ---- the beak: a long blunt dagger, the edges cut like a fine saw
    tip = lambda s, c: mix(np.broadcast_to(BEAK, np.broadcast_shapes(np.shape(s), np.shape(c)) + (3,)), BEAK_DARK, np.clip(0.9 * smooth(0.82, 1.0, s) + 0.55 * smooth(-0.1, -1.0, c) + 0.35 * (1 - smooth(0, 0.12, s)), 0, 1)[..., None])
    loft(m, hi, [(0, 0.5125, 0.166), (0.2, 0.5085, 0.186), (0.5, 0.4985, 0.217), (0.8, 0.4865, 0.248), (1, 0.4745, 0.268)], [(0, 0.4845, 0.160), (0.2, 0.4835, 0.182), (0.5, 0.4815, 0.215), (0.8, 0.4775, 0.247), (1, 0.4725, 0.267)],
         [(0, 0.0178), (0.2, 0.0140), (0.5, 0.0100), (0.8, 0.0062), (1, 0.0012)], tip, 'head')
    loft(m, hi, [(0, 0.4855, 0.156), (0.2, 0.4835, 0.182), (0.5, 0.4810, 0.215), (0.8, 0.4770, 0.246), (1, 0.4735, 0.262)], [(0, 0.4680, 0.150), (0.2, 0.4700, 0.180), (0.5, 0.4725, 0.214), (0.8, 0.4730, 0.245), (1, 0.4725, 0.261)],
         [(0, 0.0165), (0.2, 0.0128), (0.5, 0.0088), (0.8, 0.0052), (1, 0.0010)], lambda s, c: tip(s, c) * 0.82, 'jaw')
    return m.arrays(), P


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    (a, P), (b, _) = build(1.0), build(0.4)
    a, b = finish(a, joints=JOINTS, reach=0.08), finish(b, False, joints=JOINTS, reach=0.08)
    write_glb(os.path.join(OUT, 'booby.glb'), JOINTS, {'booby__lod0': (a, 0), 'booby__lod1': (b, 0)}, [dict(name='booby', png=png(atlas(P)), roughness=0.66)])
    print('booby triangles', len(a['F']), len(b['F']))
