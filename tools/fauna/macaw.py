"""The macaw: a body lofted from a soft implicit shape, wings and tail built feather by feather, a hooked beak and
clasping feet. Built sitting upright on a perch; it carries both a folded and an open pair of wings, and the animation
shows one or the other. Writes one GLB per plumage.

    python tools/fauna/macaw.py            -> tools/fauna/.cache/macaw.glb, macaw_blue.glb
"""
import os
import sys

import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates

sys.path.insert(0, os.path.dirname(__file__))
from geo import Mesh, mix, norm, occlusion, png, smooth, spline, srgb, to_srgb, vertex_normals, write_glb

OUT = os.path.join(os.path.dirname(__file__), '.cache')

# fore, up (dorsal) and side of the body as it sits; flying, the body is pitched forward until FORE is level
FORE = norm([0, 0.90, 0.43]); BACK = norm([0, 0.43, -0.90]); SIDE = np.array([1.0, 0, 0])
SHOULDER = np.array([0.043, 0.206, 0.006])


def open_wing(x, f, d):
    """A point of the open left wing: x out from the shoulder, f towards the head, d above the wing."""
    x, f, d = np.broadcast_arrays(np.asarray(x, float), f, d)
    return SHOULDER + x[..., None] * SIDE + f[..., None] * FORE + d[..., None] * BACK


ELBOW, WRIST, HAND = (0.085, -0.05), (0.195, 0.03), (0.29, 0.0)
JOINTS = [('root', None, (0, 0, 0)), ('body', 'root', (0, 0.095, -0.02)), ('neck', 'body', (0, 0.205, 0.018)), ('head', 'neck', (0, 0.258, 0.034)),
          ('jaw', 'head', (0, 0.262, 0.062)), ('tail', 'body', (0, 0.066, -0.052))]
for _s, _m in (('_l', 1), ('_r', -1)):
    JOINTS += [('fold' + _s, 'body', tuple(np.array([0.05 * _m, 0.208, 0.012]))),
               ('wing1' + _s, 'body', tuple(SHOULDER * [_m, 1, 1])), ('wing2' + _s, 'wing1' + _s, tuple(open_wing(*ELBOW, 0) * [_m, 1, 1])),
               ('wing3' + _s, 'wing2' + _s, tuple(open_wing(*WRIST, 0) * [_m, 1, 1])),
               ('leg' + _s, 'body', (0.021 * _m, 0.085, -0.014)), ('shin' + _s, 'leg' + _s, (0.024 * _m, 0.042, -0.006)), ('foot' + _s, 'shin' + _s, (0.024 * _m, 0.013, 0.0))]

PLUMAGE = {
    'macaw': dict(
        body=srgb(0xC21A14), body2=srgb(0xD93A1C), belly=srgb(0xB5120F), rump=srgb(0x4AA6DC), face=srgb(0xEDE3D6), lines=srgb(0xB02018), crown=srgb(0xC21A14),
        lesser=(srgb(0xC01812), srgb(0xD0281A)), median=(srgb(0xF0B414), srgb(0xF7C826)), greater=(srgb(0xE9B21A), srgb(0x3F9A58)), second=(srgb(0x1C6FB8), srgb(0x1A4FA6)), prim=(srgb(0x1B4796), srgb(0x14306E)),
        under=(srgb(0xA8361A), srgb(0x7E2A14)), undercov=srgb(0xC8301A), tail=(srgb(0xC01A14), srgb(0x2C62B4)), tailout=(srgb(0x2A74BE), srgb(0x1D4E9E)), tailunder=srgb(0x9A2A18),
        beak=srgb(0xE6D3B0), beakdark=srgb(0x2A2422), iris=srgb(0xEFE3A0)),
    'macaw_blue': dict(
        body=srgb(0x1C74C4), body2=srgb(0x2A8AD6), belly=srgb(0xF2A414), rump=srgb(0x2E96D8), face=srgb(0xF0EAE0), lines=srgb(0x2A3440), crown=srgb(0x3C9C58),
        lesser=(srgb(0x1B72C2), srgb(0x2584D0)), median=(srgb(0x1C74C4), srgb(0x2C90D8)), greater=(srgb(0x1A6CBC), srgb(0x2480C8)), second=(srgb(0x1858A8), srgb(0x173F88)), prim=(srgb(0x173F88), srgb(0x122A62)),
        under=(srgb(0xD08C1C), srgb(0x8E6418)), undercov=srgb(0xEFA616), tail=(srgb(0x1C6CBC), srgb(0x1A4A98)), tailout=(srgb(0x1C64B2), srgb(0x18428C)), tailunder=srgb(0xC8881C),
        beak=srgb(0x34302E), beakdark=srgb(0x1E1C1C), iris=srgb(0xF2EBB8)),
}

# ------------------------------------------------------------------------------------------------- the body


def ellipsoid(p, c, r, lean=0.0):
    """Distance to an ellipsoid leaning `lean` radians forward about X (radii: side, along, depth)."""
    q = p - np.asarray(c)
    cs, sn = np.cos(lean), np.sin(lean)
    y, z = q[..., 1] * cs + q[..., 2] * sn, -q[..., 1] * sn + q[..., 2] * cs
    q = np.stack([q[..., 0], y, z], -1)
    r = np.asarray(r, float)
    k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def sdf(p):
    d = ellipsoid(p, (0, 0.132, -0.008), (0.050, 0.082, 0.047), 0.46)
    d = smin(d, ellipsoid(p, (0, 0.166, 0.014), (0.048, 0.050, 0.043), 0.30), 0.022)
    d = smin(d, ellipsoid(p, (0, 0.074, -0.046), (0.029, 0.046, 0.026), 0.62), 0.026)
    d = smin(d, ellipsoid(p, (0, 0.222, 0.020), (0.0365, 0.050, 0.037), 0.22), 0.030)
    d = smin(d, ellipsoid(p, (0, 0.276, 0.038), (0.0355, 0.0355, 0.0445), 0.12), 0.022)
    for s in (-1, 1):       # cheeks
        d = smin(d, ellipsoid(p, (s * 0.017, 0.262, 0.050), (0.0185, 0.022, 0.026), 0.1), 0.014)
    return d


def sdf_grad(p, e=5e-4, field=None):
    f = field or sdf
    g = np.stack([f(p + e * np.eye(3)[i]) - f(p - e * np.eye(3)[i]) for i in range(3)], -1)
    return norm(g)


SPINE = [(0, 0.020, -0.082), (0.16, 0.070, -0.048), (0.34, 0.125, -0.010), (0.52, 0.175, 0.012), (0.68, 0.222, 0.021), (0.84, 0.268, 0.035), (1, 0.325, 0.046)]


def body_grid(rows, cols, spine=SPINE, sdf=sdf):
    """The skin of a body, unrolled: rings round `spine` (parameter, y, z from the vent to the crown), out to where `sdf` is 0."""
    # the ends of the spine, where it leaves the body
    t = np.linspace(0, 1, 2000)
    inside = sdf(np.concatenate([np.zeros((2000, 1)), spline(spine, t)], 1)) < 0
    t0, t1 = t[inside][0], t[inside][-1]
    u = np.linspace(0, 1, rows)
    v = u + 0.115 * np.sin(2 * np.pi * u) * -1 + 0.0
    v = 0.55 * v + 0.45 * (1 - np.cos(np.pi * u)) / 2
    t = t0 + (t1 - t0) * v
    c = np.concatenate([np.zeros((rows, 1)), spline(spine, t)], 1)
    tan = norm(np.gradient(np.concatenate([np.zeros((rows, 1)), spline(spine, t)], 1), axis=0))
    up = np.cross(tan, SIDE)                       # points to the back of the bird... or its front, whichever: made the back below
    up *= np.sign(-up[:, 2:3] + 1e-9)
    a = np.linspace(0, 2 * np.pi, cols)            # 0 = belly, pi = back
    d = np.sin(a)[None, :, None] * SIDE - np.cos(a)[None, :, None] * up[:, None, :]
    r = np.zeros((rows, cols)); step = 0.0035
    alive = np.ones_like(r, bool)
    for _ in range(40):
        p = c[:, None] + d * (r + step)[..., None]
        alive &= sdf(p) < 0
        r = np.where(alive, r + step, r)
    lo, hi = r, r + step
    for _ in range(18):
        m = (lo + hi) / 2
        ins = sdf(c[:, None] + d * m[..., None]) < 0
        lo, hi = np.where(ins, m, lo), np.where(ins, hi, m)
    r = (lo + hi) / 2
    r[0] = r[-1] = 0
    return c[:, None] + d * r[..., None], a


def plumes(P, size, w=1024, h=512, seed=3):
    """The small feathers of the unrolled body, `size(y)` long: for each point of the picture its place, the angle round the body
    (0 = belly), the light its feather gives, and noise."""
    rows, cols = P.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    gi, gj = (yy + 0.5) / h * (rows - 1), (xx + 0.5) / w * (cols - 1)
    p = np.stack([map_coordinates(P[..., k], [gi, gj], order=1) for k in range(3)], -1)
    ang = (xx + 0.5) / w * 2 * np.pi
    g = np.random.default_rng(seed)
    noise = lambda s: gaussian_filter(g.standard_normal((h, w)), s, mode='wrap') * s * 3.0
    # arc length along the bird, and round it
    mid = P[:, 0]; ds = np.linalg.norm(np.diff(P.mean(1), axis=0), axis=1)
    arc = np.concatenate([[0], np.cumsum(ds)])
    ya = P.mean(1)[:, 1]
    fa = np.concatenate([[0], np.cumsum(ds / size((ya[1:] + ya[:-1]) / 2))])
    A = np.interp(gi, np.arange(rows), fa)
    circ = np.linalg.norm(np.diff(P, axis=1), axis=2).sum(1)
    crow = np.interp(np.arange(int(fa[-1]) + 4), fa, circ); yrow = np.interp(np.arange(int(fa[-1]) + 4), fa, ya)
    per = np.maximum(6, np.round(crow / (size(yrow) * 0.92))).astype(int)
    phase = g.random(len(per)); hue = g.random((len(per), 400))
    shade = np.full((h, w), 0.0); picked = np.zeros((h, w), bool); edge = np.zeros((h, w)); jitter = np.zeros((h, w)); under = np.zeros((h, w)); barb = np.zeros((h, w))
    for k in (2, 1, 0):
        r = np.clip(np.floor(A).astype(int) + k, 0, len(per) - 1)
        b = ang / (2 * np.pi) * per[r] + phase[r]
        i = np.floor(b); db = b - i - 0.5
        tip = r - 1.25 + 1.35 * np.abs(2 * db) ** 2.3 + 0.10 * (hue[r, (i.astype(int) * 7) % 400] - 0.5)
        e = A - tip
        on = (e > 0) & ~picked
        edge = np.where(on, e, edge); jitter = np.where(on, hue[r, i.astype(int) % 400], jitter)
        barb = np.where(on, np.sin((db * 26 + np.abs(db) * 14 + e * 9) * 2.2) * np.minimum(1, np.abs(db) * 8) - 1.6 * np.exp(-(db * 22) ** 2), barb)
        near = (e <= 0) & ~picked
        under = np.where(near, np.maximum(under, np.exp(e * 5.5)), under)
        picked |= on
    return p, ang, dict(edge=edge, jitter=jitter, under=under, barb=barb), noise


def body_paint(P, pal):
    """Colour of the skin and the small feathers, painted on the unrolled body: v runs from the vent to the crown."""
    p, ang, f, noise = plumes(P, lambda y: mix(0.0105, 0.0042, smooth(0.205, 0.265, y)))
    edge, jitter, under, barb = f['edge'], f['jitter'], f['under'], f['barb']
    x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
    back = smooth(0.35, 0.75, (1 - np.cos(ang)) / 2)
    col = mix(pal['body'], pal['body2'], np.clip(0.4 + 0.5 * noise(24) + 0.35 * smooth(0.12, 0.25, y), 0, 1)[..., None])
    belly = smooth(0.42, 0.62, (1 + np.cos(ang)) / 2) if pal['belly'][0] > 0.6 else smooth(0.5, 0.95, (1 + np.cos(ang)) / 2) * 0.6
    if pal['belly'][0] > 0.6:       # yellow from the vent to the throat
        belly = np.maximum(belly, smooth(0.36, 0.5, (1 + np.cos(ang)) / 2) * smooth(0.2, 0.24, y)) * (1 - smooth(0.247, 0.256, y))
    col = mix(col, pal['belly'], belly[..., None])
    crown = smooth(0.283, 0.300, y) * smooth(0.02, 0.05, z)
    col = mix(col, pal['crown'], crown[..., None])
    col = mix(col, pal['rump'], (back * (1 - smooth(0.095, 0.125, y)))[..., None])
    lum = 1 + 0.16 * (jitter - 0.5) + 0.10 * barb * (1 - 0.6 * smooth(0.21, 0.27, y)) + 0.16 * np.exp(-edge * 7) - 0.40 * under
    col = col * np.clip(lum, 0.35, 1.5)[..., None]
    col = np.where(col > 0, col, 0)
    # the bare face: from the beak to behind the eye, with rows of tiny feathers
    ex, ey, ez = x, y - 0.2735, z - 0.058
    face = 1 - np.sqrt((ez / 0.0255) ** 2 + ((ey + 0.10 * (z - 0.058)) / 0.0175) ** 2)
    face = smooth(-0.02, 0.10, face + 0.03 * noise(5)) * smooth(0.010, 0.016, x)
    lines = 0.5 + 0.5 * np.cos((y + 0.35 * (z - 0.06) ** 2 / 0.03 + 0.0004 * noise(9)) / 0.0029 * 2 * np.pi)
    dots = smooth(0.80, 0.97, lines) * smooth(-0.35, 0.3, np.sin(z / 0.0021 * 2 * np.pi + noise(3))) * smooth(0.0085, 0.013, np.hypot(y - 0.2845, z - 0.0575))
    skin = pal['face'] * (1 + 0.05 * noise(4))[..., None] * mix(0.86, 1.0, smooth(0.252, 0.274, y))[..., None]
    if pal['beak'][0] < 0.2:       # black throat of the blue macaw
        throat = smooth(0.46, 0.80, (1 + np.cos(ang)) / 2 + 0.03 * noise(5)) * smooth(0.246, 0.251, y + 0.0006 * noise(4)) * (1 - smooth(0.260, 0.265, y))
        col = mix(col, pal['beakdark'] * 1.3, throat[..., None])
    skin = mix(skin, pal['lines'], (dots * 0.85)[..., None])
    col = mix(col, skin, face[..., None])
    return np.clip(col, 0, 1)


def feather_paint(w, h, kind, seed):
    """A feather seen from above, tip at the bottom row: shaft, barbs, a few splits; multiplies the vertex colour."""
    g = np.random.default_rng(seed)
    y, x = np.mgrid[0:h, 0:w]
    v, u = (y + 0.5) / h, (x + 0.5) / w * 2 - 1
    shaft = 0.10 if kind == 'flight' else 0.0
    d = u - shaft
    a = np.abs(d)
    n = gaussian_filter(g.standard_normal((h, w)), (1.1, 5)) * 5
    barbs = np.sin((v * (74 if kind == 'flight' else 34) - a * (15 if kind == 'flight' else 9)) * 2 * np.pi + n * 1.2)
    lum = 0.93 + 0.075 * barbs + 0.05 * n
    lum += 0.07 * (1 - a) - 0.12 * smooth(0.75, 1.0, a) * (1 if kind == 'flight' else 0.5)
    wline = 0.040 * (1 - 0.75 * v) if kind == 'flight' else 0.028 * (1 - 0.8 * v)
    line = np.exp(-(d / wline) ** 2)
    lum = lum * (1 - 0.55 * line) + 0.18 * np.exp(-((d + wline * 1.3) / (wline * 0.8)) ** 2)
    for _ in range(7 if kind == 'flight' else 3):       # places where the vane has parted
        v0, s, side = g.uniform(0.2, 0.95), g.uniform(0.10, 0.16) * 0.5, g.choice([-1, 1])
        q = v - (v0 + a * 0.16)
        lum -= 0.42 * np.exp(-(q / 0.0045) ** 2) * smooth(0.25, 0.6, a) * (np.sign(d) == side)
    lum *= mix(0.80, 1.0, smooth(0.0, 0.35, v))         # shadow of the row above
    if kind != 'flight':
        lum += 0.10 * smooth(0.86, 1.0, v)
    return np.clip(lum, 0, 1.15) / 1.15


UV_BODY = (0.0, 0.0, 1.0, 0.5)
UV_FLIGHT = (0.004, 0.504, 0.246, 0.996)
UV_CONTOUR = (0.254, 0.504, 0.496, 0.996)
UV_PLAIN = (0.75, 0.75)
FEATHER_GAIN = 1.15


def atlas(P, pal):
    img = np.ones((1024, 1024, 3))
    img[:512] = body_paint(P, pal)
    f = lambda k, s: np.repeat(feather_paint(256, 512, k, s)[..., None], 3, 2)
    img[512:, :256] = f('flight', 5); img[512:, 256:512] = f('contour', 6)
    return (to_srgb(img) * 255 + 0.5).astype(np.uint8)


# ------------------------------------------------------------------------------------------------- feathers

def outline(kind, s):
    """Half width of a feather along its length, 0..1."""
    if kind == 'flight':
        return np.minimum(1, 0.45 + 2.6 * s) * np.sqrt(np.clip(1 - np.clip((s - 0.72) / 0.28, 0, 1) ** 2.0, 0, 1))
    if kind == 'prim':
        return np.minimum(1, 0.42 + 2.2 * s) * np.clip(1 - np.clip((s - 0.45) / 0.55, 0, 1) ** 1.9, 0, 1) ** 0.75
    if kind == 'tail':
        return np.minimum(1, 0.5 + 1.8 * s) * (1 - 0.45 * s) * np.sqrt(np.clip(1 - np.clip((s - 0.86) / 0.14, 0, 1) ** 2, 0, 1))
    return np.minimum(1, 0.55 + 1.9 * s) * np.sqrt(np.clip(1 - np.clip((s - 0.55) / 0.45, 0, 1) ** 2.2, 0, 1))


STOPS = {4: [0, 0.35, 0.72, 0.92, 1], 5: [0, 0.22, 0.5, 0.76, 0.93, 1], 7: [0, 0.14, 0.32, 0.52, 0.72, 0.87, 0.96, 1], 3: [0, 0.45, 0.85, 1], 2: [0, 0.65, 1]}


def feather(m, line, side, up, w, kind, c0, c1, bones, segs=5, camber=0.18, under=None, tint=1.0, ao=True, blend=None, curl=0.0):
    """line(s) -> centre points, side(s)/up(s) -> frames, w = half width. `under`: colours of the lower face, if it is seen."""
    s = np.array(STOPS[segs])
    c, sd, u = line(s), side(s), up(s)
    hw = w * outline(kind, s)
    x = np.array([-1.0, 0.08 if kind in ('flight', 'prim') else 0.0, 1.0])
    P = c[:, None] + sd[:, None] * (x * 1.0)[None, :, None] * hw[:, None, None] - u[:, None] * (np.abs(x) ** 2)[None, :, None] * (camber * hw)[:, None, None]
    r = UV_FLIGHT if kind != 'contour' else UV_CONTOUR
    uv = np.stack(np.broadcast_arrays(r[0] + (x[None] * outline(kind, s)[:, None] * 0.5 + 0.5) * (r[2] - r[0]), r[1] + s[:, None] * (r[3] - r[1])), -1)
    N = np.repeat(u[:, None], 3, 1) + sd[:, None] * x[None, :, None] * 0.42
    if blend is not None:
        N = norm(N) * 0.45 + blend(P.reshape(-1, 3)).reshape(P.shape) * 0.55
    grad = lambda a, b: np.repeat((mix(a, b, smooth(0.15, 0.95, s)[:, None]) * tint)[:, None], 3, 1)
    flip = np.dot(np.cross(P[1, 1] - P[0, 1], P[0, 2] - P[0, 1]), u[0]) > 0
    m.grid(P, uv, grad(c0, c1), bones, flip=flip, N=norm(N), ao=ao)
    if under is not None:
        m.grid(P - u[:, None] * 0.0006, uv, grad(*under), bones, flip=not flip, N=-norm(N), ao=ao)


def tube(m, pts, rad, sides, color, bones, cap=True):
    pts = np.asarray(pts, float); rad = np.asarray(rad, float)
    tan = norm(np.gradient(pts, axis=0))
    n = norm(np.cross(tan, np.where(np.abs(tan[:, :1]) > 0.9, [[0, 0, 1.0]], [[1.0, 0, 0]])))
    b = np.cross(tan, n)
    a = np.linspace(0, 2 * np.pi, sides + 1)
    P = pts[:, None] + rad[:, None, None] * (np.cos(a)[None, :, None] * n[:, None] + np.sin(a)[None, :, None] * b[:, None])
    c = np.asarray(color, float)
    if c.ndim == 2:
        c = np.repeat(c[:, None], sides + 1, 1)
    m.grid(P, np.full(P.shape[:2] + (2,), UV_PLAIN), c, bones, closed=True)


def eye(m, hi, e0, R, sg, iris, skin, field):
    """An eye of radius R on the skin nearest `e0` (left side; `sg` -1 mirrors it): a dome with a dark pupil, a pale iris and a glint, in a ring of bare skin."""
    mir = np.array([sg, 1, 1])
    for _ in range(6):
        gd = sdf_grad(e0[None], field=field)[0]; e0 = e0 - gd * field(e0[None])[0]
    look = norm(gd + [0, 0.02, 0.10]); t1 = norm(np.cross(look, [0, 1, 0])); t2 = np.cross(t1, look)
    rr = np.array([0, 0.32, 0.55, 0.59, 0.76, 0.90, 0.95, 1.16, 1.50]) if hi else np.array([0, 0.48, 0.5, 0.95, 1.2]); na = 17 if hi else 9
    aa = np.linspace(0, 2 * np.pi, na)
    dome = np.where(rr <= 1, 0.62 * np.sqrt(np.clip(1.08 - rr ** 2, 0, 1)), 0.62 * 0.283 * np.clip((1.50 - rr) / 0.50, 0, 1) + 0.06) * R - 0.0004
    E = e0 + (rr * R)[:, None, None] * (np.cos(aa)[None, :, None] * t1 + np.sin(aa)[None, :, None] * t2) + dome[:, None, None] * look
    cols_e = np.array([[0.004] * 3, [0.004] * 3, [0.006] * 3, iris * [0.75, 0.62, 0.35], iris, iris * [0.85, 0.75, 0.5], [0.02, 0.018, 0.016], [0.05, 0.045, 0.045], skin]) if hi else np.array([[0.004] * 3, [0.004] * 3, iris, iris * 0.7, skin])
    m.grid(E * mir, np.full(E.shape[:2] + (2,), UV_PLAIN), np.repeat(cols_e[:, None], na, 1), 'head', flip=(sg < 0), ao=False)
    if hi:      # the glint
        q = e0 + look * (0.62 * R * 0.98) + (t2 * 0.36 + np.array([0, 0, 1]) * 0.30) * R
        d = np.array([[0, 0], [1, 0], [0.5, 0.87], [-0.5, 0.87], [-1, 0], [-0.5, -0.87], [0.5, -0.87]]) * 0.13 * R
        G = q + d[:, :1] * t1 + d[:, 1:] * t2 + look * 0.0002
        F = np.array([[0, i, i % 6 + 1] for i in range(1, 7)])
        m.add(G * mir, F if sg > 0 else F[:, ::-1], N=np.repeat((look * mir)[None], 7, 0), uv=UV_PLAIN, color=(1, 1, 1), bones='head', ao=False)


def build(name, detail=1.0):
    pal = PLUMAGE[name]; g = np.random.default_rng(11)
    m = Mesh(JOINTS); hi = detail >= 1
    # ---- body
    P, a = body_grid(46 if hi else 16, 33 if hi else 13)
    rows, cols = P.shape[:2]
    uv = np.stack(np.broadcast_arrays(np.linspace(0, 1, cols)[None], np.linspace(0.002, 0.498, rows)[:, None]), -1)
    y, z = P[..., 1], P[..., 2]
    along = y * 0.9 + z * 0.43
    wh, wn = smooth(0.244, 0.268, along), smooth(0.180, 0.236, along)
    wt = 1 - smooth(0.030, 0.075, along)
    m.grid(P, uv, (1, 1, 1), {'head': wh.ravel(), 'neck': (wn * (1 - wh)).ravel(), 'tail': (wt * 0.8).ravel(), 'body': ((1 - wn) * (1 - wt * 0.8)).ravel()}, closed=True)

    # ---- tail: long graduated feathers, the middle pair on top
    root = np.array([0, 0.062, -0.060]); down = norm([0, -0.88, -0.47]); tup = norm([0, 0.47, -0.88])
    lengths = [0.40, 0.345, 0.285, 0.225, 0.175, 0.135]
    for i in ([5, 4, 3, 2, 1, 0] if hi else [4, 2, 0]):
        for sg in (-1, 1):
            L = lengths[i]; yaw = sg * (0.012 + 0.030 * i)
            d = norm(down * np.cos(yaw) + SIDE * np.sin(yaw)); sd = norm(np.cross(tup, d))
            o = root + SIDE * sg * (0.004 + 0.0032 * i) + tup * (0.006 - 0.0016 * i + (0.0007 if sg > 0 else 0))
            c0, c1 = (pal['tail'] if i < 3 else pal['tailout']); t = smooth(1, 5, i)
            line = lambda s, o=o, d=d, L=L: o + d * (s * L)[:, None] + tup * (-0.020 * (s * L / 0.4) ** 2 * 0.4)[:, None]
            feather(m, line, lambda s, sd=sd: np.repeat(sd[None], len(s), 0), lambda s: np.repeat(tup[None], len(s), 0), (0.0135 if hi else 0.021) * (1 - 0.05 * i), 'tail', mix(c0, pal['tailout'][0], t * 0.6), c1, 'tail',
                    segs=7 if hi else 3, under=(pal['tailunder'], pal['tailunder'] * 0.7), camber=0.22, tint=g.uniform(0.92, 1.05))
    # coverts over and under the root of the tail
    for up, col, n in ((1, pal['rump'], 9), (-1, pal['rump'] * 0.9, 7)):
        for i in range(n if hi else 3):
            f = (i / ((n if hi else 3) - 1) - 0.5) * 2
            d = norm(down + SIDE * f * 0.10); u = tup * up
            o = root + SIDE * f * 0.0135 + u * (0.0085 - 0.006 * f * f) - down * 0.012
            L = 0.092 * (1 - 0.25 * abs(f)) * (1 if up > 0 else 0.8)
            feather(m, lambda s, o=o, d=d, L=L, u=u: o + d * (s * L)[:, None] + u * (0.004 * np.sin(s * np.pi))[:, None], lambda s, d=d, u=u: np.repeat(norm(np.cross(u, d))[None], len(s), 0),
                    lambda s, u=u, f=f: np.repeat(norm(u + SIDE * f * 0.7)[None], len(s), 0), 0.010 if hi else 0.017, 'contour', col, col * 1.1, 'tail', segs=4 if hi else 3, tint=g.uniform(0.9, 1.08))

    for sg, sfx in ((1, '_l'), (-1, '_r')):
        mir = np.array([sg, 1, 1])
        # ---- folded wing: a sheet laid over the side of the body, its feathers follow it
        K = [(0, 0.0445, 0.224, 0.020), (0.12, 0.0545, 0.203, 0.012), (0.28, 0.0600, 0.172, -0.006), (0.5, 0.0560, 0.118, -0.034), (0.75, 0.0360, 0.052, -0.074), (1.0, 0.0150, -0.022, -0.116), (1.12, 0.008, -0.052, -0.130)]
        W = [(0, 0.012), (0.10, 0.030), (0.28, 0.043), (0.5, 0.0410), (0.75, 0.027), (1.0, 0.0125), (1.12, 0.009)]

        def sheet(al, b, lift):
            al = np.asarray(al, float); b = np.asarray(b, float)
            c = spline(K, al.ravel()).reshape(al.shape + (3,)); w = spline(W, al.ravel()).reshape(al.shape)
            t = norm(spline(K, np.minimum(al.ravel() + 0.02, 1.12)) - spline(K, al.ravel() - 0.02)).reshape(al.shape + (3,))
            out = norm(np.stack([np.ones_like(al) * 1.0, 0.12 + 0 * al, -0.30 - 0.5 * smooth(0.5, 1, al)], -1))
            out = norm(out - (out * t).sum(-1, keepdims=True) * t)
            sd = np.cross(out, t)                         # towards the back
            sd *= np.sign(-sd[..., 2:3])
            p = c + sd * (b * w)[..., None] - out * (0.30 * w * b * b * (1 + 0.5 * (b > 0)))[..., None]
            # it hugs the body: the middle rides on it, the edges sink in between the feathers of the breast and the back
            rim = np.maximum(np.clip(np.abs(b), 0, 1) ** 3, 1 - smooth(0.0, 0.11, al))
            gap = mix(0.0050, -0.0035, rim); hold = (1 - smooth(0.42, 0.66, al)) * np.where(b < 0, 1.0, 0.8)
            for _ in range(4):
                d = sdf(p); gd = sdf_grad(p); e = gap - d
                p = p + gd * np.where(e > 0, e * np.maximum(hold, 1 - rim), e * hold)[..., None]
            n = norm(out - 0.0 + sd * (0.62 * b)[..., None])
            if al.ndim > 0 and np.max(hold) > 0:
                n = norm(n * (1 - 0.55 * hold[..., None]) + sdf_grad(p) * 0.55 * hold[..., None])
            return (p + n * (np.asarray(lift) * (1 - 0.72 * rim * hold))[..., None]) * mir, sd * mir, n * mir

        def laid(a0, a1, b0, b1, w, lift0, lift1, kind, c0, c1, segs, tint):
            f = lambda s: sheet(a0 + (a1 - a0) * s, b0 + (b1 - b0) * s, (lift0 + (lift1 - lift0) * s) * 0.72)
            feather(m, lambda s: f(s)[0], lambda s: f(s)[1], lambda s: f(s)[2], w, kind, c0, c1, 'fold' + sfx, segs=segs, camber=0.10, tint=tint)

        # an underlay so nothing shows through between the feathers
        al, bb = np.meshgrid(np.linspace(0.0, 0.94, 12 if hi else 6), np.linspace(-0.97, 0.97, 7 if hi else 4), indexing='ij')
        U, _, UN = sheet(al, bb, 0 * al)
        lo = mix(pal['lesser'][0], pal['second'][0], smooth(0.22, 0.45, al)[..., None]) * 0.72
        m.grid(U, np.full(U.shape[:2] + (2,), UV_PLAIN), lo, 'fold' + sfx, N=UN, flip=sg > 0)
        n = 8 if hi else 3
        for i in range(n):                                    # primaries: long, narrow, crossing over the tail
            f = i / (n - 1)
            laid(0.50, 0.84 + 0.27 * (1 - f) ** 0.8, -0.80 + 0.9 * f, -0.65 + 0.95 * f, 0.0085 if hi else 0.017, 0.0012 + 0.0004 * i, 0.0012 + 0.0005 * i, 'prim', pal['prim'][0], pal['prim'][1], 7 if hi else 3, g.uniform(0.88, 1.1))
        n = 9 if hi else 3
        for i in range(n):                                    # secondaries
            f = i / (n - 1); b = -0.86 + 1.72 * f
            laid(0.36, 0.78 - 0.13 * f, b, b * 0.92, 0.0095 if hi else 0.024, 0.0030 + 0.0004 * i, 0.0036 + 0.0005 * i, 'flight', pal['second'][0], pal['second'][1], 5 if hi else 3, g.uniform(0.88, 1.1))
        n = 10 if hi else 3
        for i in range(n):                                    # greater coverts
            f = i / (n - 1); b = -0.90 + 1.80 * f
            laid(0.25, 0.545 - 0.05 * f, b, b * 0.97, 0.0092 if hi else 0.026, 0.0062 + 0.0003 * i, 0.0074 + 0.0003 * i, 'contour', pal['greater'][0], pal['greater'][1], 5 if hi else 2, g.uniform(0.9, 1.08))
        n = 10 if hi else 3
        for i in range(n):                                    # median coverts
            f = i / (n - 1); b = -0.92 + 1.84 * f
            laid(0.155, 0.40 - 0.03 * f, b, b * 0.99, 0.0092 if hi else 0.026, 0.0084 + 0.0002 * i, 0.0094 + 0.0002 * i, 'contour', pal['median'][0], pal['median'][1], 5 if hi else 2, g.uniform(0.92, 1.06))
        for r, (a0, a1, n) in enumerate([(0.10, 0.29, 10), (0.055, 0.225, 9), (0.02, 0.165, 8), (0.0, 0.110, 7)] if hi else [(0.04, 0.27, 3), (0.0, 0.15, 3)]):
            for i in range(n):                                # lesser coverts, small and red up to the shoulder
                f = i / (n - 1); b = -0.95 + 1.9 * f + (0.05 if r % 2 else 0)
                laid(a0, a1 + g.uniform(-0.012, 0.012), b, b, 0.0088 if hi else 0.024, 0.0098 + 0.0006 * r + 0.0001 * i, 0.0100 + 0.0006 * r + 0.0001 * i, 'contour', pal['lesser'][0], pal['lesser'][1], 5 if hi else 2, g.uniform(0.9, 1.1))
        if hi:
            # feathers of the breast and flank that lie over the front edge of the folded wing, in loose rows
            for r in range(3):
                for i in range(9):
                    f = (i + 0.5 * (r % 2)) / 9 + g.uniform(-0.02, 0.02)
                    q = np.array([0.036 + 0.016 * f + 0.004 * r, 0.222 - 0.092 * f, 0.040 - 0.012 * f - 0.0075 * r])
                    for _ in range(3):
                        gd = sdf_grad(q[None])[0]; q = q - gd * (sdf(q[None])[0] - 0.0012)
                    d = np.array([0.10, -1, -0.62 + g.uniform(-0.12, 0.12)]); d = norm(d - gd * np.dot(d, gd)); L = 0.026 + g.uniform(0, 0.006)

                    def line(s, q=q, d=d, L=L, r=r):
                        p = q + d * (s * L)[:, None]
                        for _ in range(2):
                            p = p + sdf_grad(p) * (0.0008 + 0.0052 * s + 0.0008 * r - sdf(p))[:, None]
                        return p * mir
                    c = pal['belly'] if pal['belly'][0] > 0.6 else pal['body']
                    feather(m, line, lambda s, d=d, gd=gd: np.repeat((norm(np.cross(gd, d)) * mir)[None], len(s), 0), lambda s, gd=gd: np.repeat((gd * mir)[None], len(s), 0), 0.0072, 'contour', c * 0.97, c * 1.02, 'body',
                            segs=5, tint=g.uniform(0.94, 1.05), blend=lambda p: sdf_grad(p * mir) * mir)

        # ---- open wing
        def ow(x, f, d):
            return open_wing(x, f, d) * mir
        spanx = np.array([-0.012, 0.03, ELBOW[0], 0.14, WRIST[0], 0.245, HAND[0] + 0.01])
        lead = np.array([0.018, 0.026, 0.030, 0.036, 0.046, 0.030, 0.004]); chord = np.array([0.075, 0.082, 0.086, 0.076, 0.052, 0.036, 0.012]); thick = np.array([0.013, 0.013, 0.011, 0.009, 0.0075, 0.005, 0.002])
        k = np.linspace(0, 2 * np.pi, 11 if hi else 7)
        prof_f, prof_d = (np.cos(k) - 1) / 2, np.sin(k) * np.where(np.sin(k) > 0, 1.0, 0.55) * (0.6 + 0.4 * np.cos(k))
        A = ow(spanx[:, None], lead[:, None] + prof_f[None] * chord[:, None], prof_d[None] * thick[:, None])

        def armw(x):
            w3 = smooth(WRIST[0] - 0.02, WRIST[0] + 0.02, x); w2 = smooth(ELBOW[0] - 0.03, ELBOW[0] + 0.03, x) * (1 - w3)
            w0 = 1 - smooth(-0.012, 0.02, x)
            return {'wing3' + sfx: w3, 'wing2' + sfx: w2, 'wing1' + sfx: np.clip(1 - w3 - w2 - w0 * 0.0, 0, 1)}
        m.grid(A, np.full(A.shape[:2] + (2,), UV_PLAIN), np.where((prof_d < 0)[None, :, None], pal['undercov'] * 0.85, pal['lesser'][0] * 0.9), {k2: np.repeat(v, len(k)) for k2, v in armw(spanx).items()}, closed=True, flip=sg < 0, ao=0.5)

        def fly(x, f, d, ang, L, w, kind, c, under, segs, bend=0.05, tint=1.0, dip=0.0):
            """A feather of the open wing: root (x, f, d), pointing `ang` radians out from straight back."""
            dr = (np.sin(ang), -np.cos(ang)); nx = (np.cos(ang), np.sin(ang))
            line = lambda s: ow(x + dr[0] * s * L + nx[0] * bend * L * -s * s, f + dr[1] * s * L + nx[1] * bend * L * -s * s, d - dip * s + 0.012 * L * np.sin(s * 3))
            sd = norm(SIDE * nx[0] + FORE * nx[1]) * mir
            feather(m, line, lambda s: np.repeat(sd[None], len(s), 0), lambda s: np.repeat((BACK * mir)[None], len(s), 0), w, kind, c[0], c[1], armw(np.array(x)), segs=segs, under=under, camber=0.14, tint=tint, ao=0.5)

        n = 10 if hi else 4
        for i in range(n):                                    # primaries fan out from the hand
            f = i / (n - 1)
            x = WRIST[0] + 0.004 + (HAND[0] - WRIST[0]) * f ** 0.9
            fly(x, 0.004 - 0.004 * f, 0.0005 * (n - i), 0.10 + 1.22 * f ** 1.15, 0.178 + 0.055 * np.sin(np.pi * min(1, 0.18 + 0.66 * f)) - 0.012 * f, 0.0150 if hi else 0.032, 'prim', pal['prim'], pal['under'], 7 if hi else 3, bend=0.05, tint=g.uniform(0.9, 1.08))
        n = 11 if hi else 4
        for i in range(n):                                    # secondaries
            f = i / (n - 1)
            x = 0.004 + (WRIST[0] - 0.004) * f
            fly(x, -0.032 + 0.030 * f ** 2, 0.0004 * (n - i) + 0.002, -0.06 + 0.15 * f, 0.118 + 0.052 * f, 0.0140 if hi else 0.034, 'flight', pal['second'], pal['under'], 5 if hi else 2, bend=0.02, tint=g.uniform(0.9, 1.08))
        # coverts above, in rows: greater, median, lesser
        for (nn, back, L, w, c, lift, reach) in ([(17, 0.030, 0.082, 0.0125, pal['greater'], 0.0075, 1.0), (16, 0.012, 0.062, 0.0120, pal['median'], 0.0100, 0.92), (15, -0.004, 0.044, 0.0115, pal['lesser'], 0.0118, 0.86), (14, -0.018, 0.036, 0.0110, pal['lesser'], 0.0128, 0.80), (13, -0.031, 0.030, 0.0100, pal['lesser'], 0.0130, 0.74)]
                                                 if hi else [(5, 0.026, 0.080, 0.036, pal['greater'], 0.0075, 1.0), (5, 0.006, 0.060, 0.034, pal['median'], 0.0100, 0.92), (4, -0.020, 0.048, 0.036, pal['lesser'], 0.0120, 0.80)]):
            for i in range(nn):
                f = i / (nn - 1); x = -0.004 + (HAND[0] - 0.002) * reach * f
                edge = np.interp(x, spanx, lead)
                th = np.interp(x, spanx, thick)
                out = 1 - 0.45 * smooth(WRIST[0], HAND[0], x)
                cc = (mix(c[0], pal['second'][0], smooth(WRIST[0] - 0.012, WRIST[0] + 0.012, x)), mix(c[1], pal['second'][0], smooth(WRIST[0] - 0.012, WRIST[0] + 0.012, x))) if back > 0 else c
                fly(x, edge - (0.040 + back) * out, lift * (0.35 + 0.65 * th / 0.013), -0.05 + 1.05 * smooth(WRIST[0] - 0.05, HAND[0] + 0.03, x), L * (0.75 + 0.25 * out), w, 'contour', cc, None, 4 if hi else 2, bend=0.0, tint=g.uniform(0.92, 1.07), dip=0.004)
        # and below
        for (nn, back, L, w, lift) in ([(14, 0.018, 0.070, 0.0140, -0.0050), (13, -0.006, 0.050, 0.0130, -0.0070)] if hi else [(4, 0.010, 0.075, 0.042, -0.0060)]):
            for i in range(nn):
                f = i / (nn - 1); x = 0.0 + (HAND[0] - 0.02) * f; edge = np.interp(x, spanx, lead)
                ang = -0.05 + 1.0 * smooth(WRIST[0] - 0.05, HAND[0] + 0.03, x)
                dr = np.array([np.sin(ang), -np.cos(ang)]); nx = (np.cos(ang), np.sin(ang)); sd = norm(SIDE * nx[0] + FORE * nx[1]) * mir
                o = (x, edge - 0.036 - back)
                feather(m, lambda s: ow(o[0] + dr[0] * s * L, o[1] + dr[1] * s * L, lift + 0.003 * s), lambda s: np.repeat(sd[None], len(s), 0), lambda s: np.repeat((-BACK * mir)[None], len(s), 0), w, 'contour',
                        pal['undercov'] * 0.95, pal['undercov'], armw(np.array(x)), segs=3 if hi else 2, tint=g.uniform(0.9, 1.05), ao=0.5)

        # ---- leg: a feathered thigh, a short scaly shank, two toes forward and two back with claws
        grey, dark = srgb(0x5A5450), srgb(0x2A2624)
        th = np.array([[0.020, 0.098, -0.010], [0.0235, 0.080, -0.006], [0.0245, 0.060, -0.004], [0.0245, 0.043, -0.004], [0.0240, 0.034, -0.004]]) * mir
        thigh = pal['belly'] if pal['belly'][0] > 0.6 else pal['body'] * 0.88
        tube(m, th, [0.021, 0.0205, 0.0165, 0.0105, 0.0060], 10 if hi else 6, thigh * 0.92, {'leg' + sfx: np.repeat([1, 0.9, 0.6, 0.2, 0], (11 if hi else 7)), 'shin' + sfx: np.repeat([0, 0.1, 0.4, 0.8, 1], (11 if hi else 7))})
        if hi:
            for i in range(9):
                a0 = i / 9 * 2 * np.pi; r = 0.0140
                o = np.array([0.0245 + np.sin(a0) * r, 0.072 - 0.006 * (i % 2), -0.005 + np.cos(a0) * r]); u = np.array([np.sin(a0), 0.25, np.cos(a0)]); d = norm([-np.sin(a0) * 0.22, -1, -np.cos(a0) * 0.22])
                feather(m, lambda s, o=o, d=d, u=u: (o + d * (s * 0.034)[:, None] + u * (0.004 * np.sin(s * 2.8))[:, None]) * mir, lambda s, d=d, u=u: np.repeat((norm(np.cross(u, d)) * mir)[None], len(s), 0), lambda s, u=u: np.repeat((norm(u) * mir)[None], len(s), 0),
                        0.0085, 'contour', thigh, thigh * 1.1, 'shin' + sfx, segs=4, tint=g.uniform(0.9, 1.08))
        tube(m, np.array([[0.024, 0.044, -0.004], [0.024, 0.028, -0.003], [0.024, 0.014, 0.0], [0.024, 0.006, 0.001]]) * mir, [0.0052, 0.0048, 0.0062, 0.0040], 8 if hi else 5, grey, {'shin' + sfx: np.repeat([1, 1, 0.4, 0], 9 if hi else 6), 'foot' + sfx: np.repeat([0, 0, 0.6, 1], 9 if hi else 6)})
        for ang, L in ((0.22, 0.042), (-0.45, 0.034), (np.pi - 0.35, 0.036), (np.pi + 0.55, 0.026)):
            dx, dz = np.sin(ang), np.cos(ang)
            t = np.linspace(0, 1, 7 if hi else 4)
            lin = np.stack([0.024 + dx * t * L, 0.0085 + 0.0045 * np.sin(t * np.pi * 0.9) - 0.0065 * t ** 2, 0.001 + dz * t * L], 1)
            knuckle = 0.0046 * (1 - 0.30 * t) * (1 + 0.10 * np.cos(t * np.pi * 5))
            tube(m, lin * mir, knuckle, 7 if hi else 4, grey, 'foot' + sfx)
            t = np.linspace(0, 1, 5 if hi else 3); e = lin[-1]
            claw = np.stack([e[0] + dx * 0.012 * np.sin(t * 1.5) - dx * 0.001, e[1] + 0.0015 * np.sin(t * 3) - 0.0105 * t ** 1.8, e[2] + dz * 0.012 * np.sin(t * 1.5) - dz * 0.001], 1)
            tube(m, claw * mir, 0.0030 * (1 - t) ** 0.8 + 0.0002, 6 if hi else 4, dark, 'foot' + sfx)

        eye(m, hi, np.array([0.03, 0.2845, 0.0575]), 0.0060, sg, pal['iris'], pal['face'] * 0.80, sdf)

    # ---- beak
    n, ns = (15, 13) if hi else (6, 7)
    s = np.linspace(0, 1, n)
    top = spline([(0, 0.297, 0.070), (0.18, 0.3015, 0.083), (0.38, 0.2975, 0.0975), (0.6, 0.2840, 0.1085), (0.8, 0.2650, 0.1110), (1, 0.2420, 0.1015)], s)
    bot = spline([(0, 0.2600, 0.070), (0.18, 0.2595, 0.078), (0.38, 0.2590, 0.087), (0.6, 0.2560, 0.0945), (0.8, 0.2500, 0.0990), (1, 0.2415, 0.1010)], s)
    wid = spline([(0, 0.0185), (0.18, 0.0172), (0.38, 0.0142), (0.6, 0.0102), (0.8, 0.0058), (1, 0.0006)], s)[:, 0]
    ph = np.linspace(0, 2 * np.pi, ns)
    mid, half = (top + bot) / 2, (top - bot) / 2
    cx = np.sign(np.sin(ph)) * np.abs(np.sin(ph)) ** 0.8
    B = np.stack([np.broadcast_to(wid[:, None] * cx[None], (n, ns)), mid[:, :1] + half[:, :1] * np.cos(ph)[None], mid[:, 1:] + half[:, 1:] * np.cos(ph)[None]], -1)
    dark = np.maximum(smooth(0.90, 1.02, s)[:, None] * 0.5, smooth(0.30, 0.95, (1 - np.cos(ph)) / 2)[None] * (1 - smooth(0.10, 0.50, s))[:, None])
    ridge = 0.93 + 0.07 * np.cos(s * 30)[:, None]
    bc = mix(np.broadcast_to(pal['beak'], (n, ns, 3)) * ridge[..., None], pal['beakdark'], dark[..., None])
    m.grid(B, np.full((n, ns, 2), UV_PLAIN), bc, 'head', closed=True, flip=True)
    outer = spline([(0, 0.2430, 0.060), (0.4, 0.2400, 0.078), (0.75, 0.2440, 0.0905), (1, 0.2530, 0.0955)], s)
    inner = spline([(0, 0.2640, 0.062), (0.4, 0.2610, 0.078), (0.75, 0.2570, 0.088), (1, 0.2545, 0.0945)], s)
    wid = spline([(0, 0.0155), (0.4, 0.0140), (0.75, 0.0092), (1, 0.0030)], s)[:, 0]
    mid, half = (inner + outer) / 2, (inner - outer) / 2
    B = np.stack([np.broadcast_to(wid[:, None] * cx[None], (n, ns)), mid[:, :1] + half[:, :1] * np.cos(ph)[None], mid[:, 1:] + half[:, 1:] * np.cos(ph)[None]], -1)
    m.grid(B, np.full((n, ns, 2), UV_PLAIN), pal['beakdark'], 'jaw', closed=True, flip=True)
    if hi:
        for sg in (-1, 1):      # nostrils
            tube(m, np.array([[sg * 0.0085, 0.2965, 0.0800], [sg * 0.0095, 0.2965, 0.0812]]), [0.0021, 0.0004], 6, (0.03, 0.025, 0.02), 'head')
    return m.arrays(), P, pal


def finish(a, hi=True, joints=JOINTS, reach=0.045):
    """Bake the shade between the feathers into the vertex colours. Folded and open wings must not shade each other."""
    names = [j[0] for j in joints]
    openw = np.isin(a['J'][:, 0], [i for i, n in enumerate(names) if n.startswith('wing')])
    F = a['F']; fo = openw[F].any(1)
    ao = np.ones(len(a['P']))
    ao[~openw] = occlusion(a['P'], a['N'], F[~fo], rays=40 if hi else 20, reach=reach, only=~openw & (a['AO'] > 0))[~openw]
    ao = np.clip(1 - (1 - ao) * a['AO'] * 0.95, 0.25, 1)
    a['C'] = a['C'] * (ao ** 1.15)[:, None]
    # the feather pictures are stored a little dark so that their highlights fit
    img = (a['UV'][:, 1] > 0.5) & (a['UV'][:, 0] < 0.5)
    a['C'][img] *= FEATHER_GAIN
    a['C'] = np.clip(a['C'], 0, 1)
    return a


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name in PLUMAGE:
        a, P, pal = build(name, 1.0)
        b, _, _ = build(name, 0.4)
        a, b = finish(a), finish(b, False)
        write_glb(os.path.join(OUT, name + '.glb'), JOINTS, {f'{name}__lod0': (a, 0), f'{name}__lod1': (b, 0)}, [dict(name=name, png=png(atlas(P, pal)), roughness=0.62)])
        print(name, 'triangles', len(a['F']), len(b['F']))
