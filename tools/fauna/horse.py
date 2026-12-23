"""The four small horses of the ranch: one body in four coats, with mane, tail, eyes and fetlocks of our own.

The body is BlueMesh's draft horse (CC BY 4.0, see CREDITS.md), brought down to a pony of 1.28 m; its hair of 175 000
triangles is replaced by locks that hang by themselves, and the four coats are painted from where a point lies on the
horse, over the fine drawing of the original picture.

    python tools/fauna/horse.py [--look]     -> tools/fauna/.cache/horse.glb and horse-tack.glb, then pack.mjs horse horse-tack
"""
import os
import sys

import bpy  # noqa: F401
import numpy as np
from scipy.ndimage import gaussian_filter, distance_transform_edt
from scipy.spatial import cKDTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from animals import even, fetch, from_blender, heat, reduce, rigid_parts, split, weld
from geo import Mesh, mix, norm, occlusion, png, smooth, spline, srgb, to_srgb, vertex_normals, write_glb
from source import CACHE, load, place

S = 1024                       # one coat
HAIR = (916, 408, 1016, 1016)   # the free corner of the author's picture where the hair is painted (x0, y0, x1, y1)
EYE_PIC = (12, 440, 120, 610)   # the author's own eye picture, painted over with ours
R = np.random.default_rng(11)


# ------------------------------------------------------------------------------------------------ shape

def pony(P):
    """Draft horse to pony: shorter legs, a slightly larger head."""
    P = P.copy()
    head = smooth(.60, .80, P[:, 2]) * smooth(1.18, 1.42, P[:, 1] + (P[:, 2] - .7) * .9)
    c = np.array([0, 1.60, .70])
    P = P + (P - c) * (.07 * head)[:, None]
    y = P[:, 1]; k = .92
    P[:, 1] = np.where(y < .74, y * k, y - .74 * (1 - k))
    return P


LEG = lambda y: y * .92 if y < .74 else y - .0592
J0 = [('root', None, (0, 0, 0)), ('hips', 'root', (0, 1.17, -.52)), ('chest', 'hips', (0, 1.10, .06)),
      ('neck', 'chest', (0, 1.20, .36)), ('neck2', 'neck', (0, 1.40, .53)), ('head', 'neck2', (0, 1.585, .715)), ('jaw', 'head', (0, 1.47, .765)),
      ('tail1', 'hips', (0, 1.27, -.93)), ('tail2', 'tail1', (0, 1.04, -1.07)), ('tail3', 'tail2', (0, .74, -1.10)),
      ('mane1', 'neck', (0, 1.48, .30)), ('mane2', 'neck2', (0, 1.70, .58))]
for s_, n_ in ((1, 'l'), (-1, 'r')):
    J0 += [('ear_' + n_, 'head', (s_ * .075, 1.69, .765)),
           ('f1_' + n_, 'chest', (s_ * .150, 1.00, .40)), ('f2_' + n_, 'f1_' + n_, (s_ * .155, .775, .265)), ('f3_' + n_, 'f2_' + n_, (s_ * .150, .455, .300)), ('f4_' + n_, 'f3_' + n_, (s_ * .165, .085, .315)),
           ('h1_' + n_, 'hips', (s_ * .130, 1.08, -.72)), ('h2_' + n_, 'h1_' + n_, (s_ * .165, .865, -.545)), ('h3_' + n_, 'h2_' + n_, (s_ * .150, .540, -.965)), ('h4_' + n_, 'h3_' + n_, (s_ * .165, .085, -.945))]
JOINTS = [(n, p, tuple(pony(np.array([q], float))[0])) for n, p, q in J0]
AT = {n: np.array(q) for n, _, q in JOINTS}
SOFT = ('tail1', 'tail2', 'tail3', 'mane1', 'mane2')          # joints of the hair


def gelding(P, F):
    """Smooths the belly between the hind legs."""
    k = (np.abs(P[:, 0]) < .085) & (P[:, 2] > -.72) & (P[:, 2] < -.36) & (P[:, 1] < .97) & (P[:, 1] > .70)
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    from scipy.sparse import coo_matrix, diags
    A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(P),) * 2).tocsr(); A.data[:] = 1
    D = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1))
    P = P.copy()
    for _ in range(400):
        P[k] = (D @ (A @ P))[k]
    return P


def shut_mouth(P, W):
    """The author's horse stands with its mouth open."""
    a = -.105; c = AT['jaw']; w = W[:, [j[0] for j in JOINTS].index('jaw')]; print('   jaw', w.max(), (w > .5).sum())
    q = P - c; r = np.stack([q[:, 0], q[:, 1] * np.cos(a) - q[:, 2] * np.sin(a), q[:, 1] * np.sin(a) + q[:, 2] * np.cos(a)], 1) + c
    return P + (r - P) * w[:, None]


# ------------------------------------------------------------------------------------------------ hair

def lock(m, path, width, up, bones, thick=.22, u=None, across=3, taper=2.6, start=.55, spot=None):
    """One lock along `path` (n, 3): a leaf with a raised middle. `up` (n, 3) points away from the skin."""
    n = len(path); t = np.linspace(0, 1, n)
    d = norm(np.gradient(path, axis=0)); side = norm(np.cross(up, d)); out = norm(np.cross(d, side))
    w = width * (start + (1 - start) * smooth(0, .35, t)) * np.maximum(1 - t ** taper, .03)
    s = np.linspace(-1, 1, across)
    P = path[:, None] + side[:, None] * (w[:, None] * s)[..., None] * .5 + out[:, None] * (w[:, None] * thick * (1 - s ** 2))[..., None]
    N = norm(out[:, None] + side[:, None] * (s * .75)[None, :, None])
    u = R.random() * .7 if u is None else u
    x0, y0, x1, y1 = HAIR
    uv = np.stack([np.broadcast_to((x0 + 3 + (x1 - x0 - 6) * (u + .3 * (s + 1) / 2)), (n, across)), np.broadcast_to((y0 + 4 + (y1 - y0 - 8) * t)[:, None], (n, across))], -1) / S
    if spot is not None:
        uv = np.broadcast_to(spot, uv.shape)                            # coloured like the skin it grows from
    shade = mix(.72, 1.05, smooth(0, .5, t))
    W = {k: np.repeat(np.asarray(v), across) for k, v in bones(t).items()}
    m.grid(P, uv, np.repeat(np.repeat(shade[:, None, None], across, 1), 3, 2), W, N=N, ao=False)


def hang(tree, P, N, root, first, length, n, gap, stiff=.5, wind=(0, 0, 0)):
    """A line of hair of this length from `root`: starts along `first`, falls, and lies on the skin."""
    ds = length / (n - 1) / 4; p = np.array(root, float); d = norm(np.array(first, float)); out = [p.copy()]; ups = []
    for i in range((n - 1) * 4 + 1):
        dist, k = tree.query(p, k=6); w = 1 / np.maximum(dist, 1e-5); w /= w.sum(); q = (P[k] * w[:, None]).sum(0); nn = norm((N[k] * w[:, None]).sum(0))
        if i % 4 == 0:
            ups.append(nn)
        h = (p - q) @ nn
        g = np.array([0, -1.0, 0]) + np.array(wind)
        d = norm(d + g * ds * 26 * (1 - stiff))
        if h < gap:
            d = norm(d - nn * min(0, d @ nn)); p = p + nn * (gap - h) * .6
        p = p + d * ds
        if i % 4 == 3:
            out.append(p.copy())
    return np.array(out[:n]), np.array(ups[:n])


def hair(m, P, N, F, UV, fine=True):
    k = P[:, 1] > .7; tree = cKDTree(P[k]); Q, NQ = P[k], N[k]
    z = np.linspace(.05, .735, 60)                                      # the crest of the neck, front to back
    top = np.array([[0, Q[(np.abs(Q[:, 2] - a) < .035) & (np.abs(Q[:, 0]) < .05)][:, 1].max(), a] for a in z]); top[:, 1] = gaussian_filter(top[:, 1], 2)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(top, axis=0), axis=1))]; s /= s[-1]
    crest = lambda t: np.array([np.interp(t, s, top[:, i]) for i in range(3)])
    seg = 7 if fine else 4

    def mane_bones(at, sway):
        zc = at[2]; w2 = smooth(.34, .58, zc); wc = 1 - smooth(.06, .24, zc)

        def f(t):
            a = sway * smooth(.08, 1, t)
            return {'chest': wc * np.ones_like(t), 'neck': (1 - wc) * (1 - w2) * (1 - a), 'neck2': (1 - wc) * w2 * (1 - a), 'mane1': (1 - wc) * (1 - w2) * a, 'mane2': (1 - wc) * w2 * a}
        return f
    rows = [(-1, 30, .50, .062, .012), (-1, 26, .43, .064, .030), (1, 26, .40, .060, .012), (1, 20, .32, .056, .026)] if fine else [(-1, 11, .48, .12, .014), (1, 10, .38, .12, .012)]
    for side, count, long, wide, gap in rows:
        for i in range(count):
            t = (i + .5 + (R.random() - .5) * .7) / count; c = crest(t)
            L = long * (.62 + .38 * np.sin(np.pi * np.clip(t * .9 + .18, 0, 1))) * (.86 + .28 * R.random())
            c = c + np.array([side * .004, .004, 0])
            path, up = hang(tree, Q, NQ, c, (side * (.75 + .3 * R.random()), .55 + .3 * R.random(), -.25 + .35 * (R.random() - .5)), L * mix(.55, 1, smooth(.05, .30, c[2])), seg, gap, .45, (0, 0, mix(.12, -.18, smooth(.08, .34, c[2])) + .22 * (R.random() - .5)))
            up = up * .8 + np.array([side * .5, .15, 0]) * .6
            lock(m, path, wide * (.8 + .4 * R.random()), norm(up), mane_bones(c, .75))
    # ---- forelock, between the ears and down the forehead
    pol = np.array([0, top[-1, 1] + .012, .745])
    for i in range(9 if fine else 3):
        a = (i - (4 if fine else 1)) / (4 if fine else 1)
        path, up = hang(tree, Q, NQ, pol + [a * .028, 0, .01], (a * .45, .5, 1.0), .27 * (.75 + .35 * R.random()) * (1 - .18 * abs(a)), seg, .012, .5, (a * .15, 0, .25))
        lock(m, path, (.044 if fine else .09) * (.85 + .3 * R.random()), norm(up + [a * .3, .1, .5]), lambda t: {'head': np.ones_like(t)})
    # ---- tail: a full brush round a line that leaves the croup and falls
    line = np.array([[0, 0, 1.262, -.915], [.08, 0, 1.262, -.985], [.22, 0, 1.14, -1.050], [.5, 0, .88, -1.090], [.75, 0, .60, -1.100], [1, 0, .30, -1.085]])
    line[:, 2] -= .0592 * smooth(.2, .8, line[:, 2])
    y = [AT[n][1] for n in ('tail1', 'tail2', 'tail3')]

    def tail_bones(t):
        return lambda _: {'hips': 1 - smooth(-.02, .04, t), 'tail1': smooth(-.02, .04, t) * (1 - smooth(.16, .36, t)), 'tail2': smooth(.16, .36, t) * (1 - smooth(.42, .66, t)), 'tail3': smooth(.42, .66, t)}
    for ring, (count, r0, r1, long, wide) in enumerate([(13, .024, .088, .92, .080), (9, .020, .058, 1.0, .075), (5, .010, .025, 1.04, .07)] if fine else [(6, .03, .085, .95, .17)]):
        for i in range(count):
            a = (i + .5 * (ring % 2) + .3 * (R.random() - .5)) / count * 2 * np.pi; n = 10 if fine else 5
            end = long * (.84 + .2 * R.random()); t = np.linspace(0, 1, n) * min(end, 1.05)
            c = spline(line, np.clip(t, 0, 1)); c[:, 1] -= np.maximum(t - 1, 0) * .9
            r = r0 + (r1 - r0) * np.sin(np.pi * np.clip(t * .85 + .06, 0, 1)) ** 1.1 * (1 - .45 * t)
            out = np.stack([np.cos(a) * np.ones(n), 0 * t, np.sin(a) * np.ones(n)], 1); out = norm(out + np.array([0, .5, -.2]) * (1 - smooth(0, .25, t))[:, None])
            wave = np.sin(t * 7 + a * 3)[:, None] * np.array([.010, 0, .007])
            lock(m, c + out * r[:, None] + wave * smooth(.2, .7, t)[:, None], wide * (.85 + .3 * R.random()), out, tail_bones(t), taper=3.2, start=.45)
    # ---- fetlocks
    for leg in ('f4_l', 'f4_r', 'h4_l', 'h4_r') if fine else ():
        b = AT[leg]; sgn = np.sign(b[0]); hind = leg[0] == 'h'; low = P[(np.abs(P[:, 1] - .15) < .03) & (np.sign(P[:, 0]) == sgn) & ((P[:, 2] < 0) == hind)]
        c0 = low.mean(0); high = P[F].mean(1); skin_uv = lambda q: UV[np.linalg.norm(high - q, axis=1).argmin()].mean(0)
        rad = np.abs(low - c0).max(0)
        for i in range(13):
            a = np.pi * (1.5 + (i - 6) / 6 * .62); o = np.array([np.cos(a), 0, np.sin(a)]); p0 = c0 + o * rad * [.86, 0, .86] + [0, .035, 0]
            t = np.linspace(0, 1, 4)[:, None]; path = p0 + o * (.016 * np.sin(t * 2.2)) + np.array([0, -.095 * (.8 + .4 * R.random()), .004]) * t
            path[:, 1] = np.maximum(path[:, 1], .012)
            lock(m, path, .034 * (.8 + .4 * R.random()), np.repeat((o + [0, .35, 0])[None], 4, 0), lambda t, leg=leg: {leg[0] + '3' + leg[2:]: 1 - smooth(.0, .8, t) * .7, leg: smooth(.0, .8, t) * .7}, taper=3, start=.8, spot=skin_uv(p0 + [0, .02, 0]))


# ------------------------------------------------------------------------------------------------ eyes

def eyes(m, at, r, out):
    for sgn in (1, -1):
        c = at * [sgn, 1, 1]; ax = norm(np.array([sgn * out[0], out[1], out[2]])); ux = norm(np.cross([0, 1, 0], ax)); uy = np.cross(ax, ux)
        t = np.linspace(0, 1.45, 8)[:, None]; a = np.linspace(0, 2 * np.pi, 19)[None]
        P = c + (ax * np.cos(t)[..., None] + ux * (np.sin(t) * np.cos(a))[..., None] + uy * (np.sin(t) * np.sin(a))[..., None]) * r * [1, 1, 1]
        k = np.sin(t) * .485; x0, y0, x1, y1 = EYE_PIC; n = x1 - x0
        uv = np.stack([x0 + n * (.5 + k * np.cos(a)), y0 + n * (.5 - k * np.sin(a))], -1) / S
        m.grid(P, uv, bones='head', N=norm(P - c), ao=False)


def eye_picture():
    x0, y0, x1, y1 = EYE_PIC; n = x1 - x0
    y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1; r = np.hypot(x, y)
    e = mix(srgb(0x5a3216), srgb(0x1c0e07), smooth(.25, .95, r)[..., None]) * (1 + .5 * smooth(-.1, .7, y)[..., None])
    pupil = smooth(1.0, .82, np.hypot(x / .62, y / .30)); e = e * (1 - pupil[..., None]) + np.array([.004, .004, .006]) * pupil[..., None]      # a horse's pupil lies flat
    sky = smooth(1, .5, np.hypot((x + .20) / .30, (y + .44) / .17)) * .62 + smooth(1, .3, np.hypot((x - .34) / .13, (y + .30) / .10)) * .3
    e = e + sky[..., None] * np.array([.75, .88, 1.0]); e *= (1 - .75 * smooth(.88, 1.0, r))[..., None]
    return to_srgb(e)


# ------------------------------------------------------------------------------------------------ the four coats

def rasterize(P, F, UV):
    """Where on the horse each point of the picture lies; the margins take the nearest one."""
    pos = np.full((S, S, 3), np.nan); T = UV * S; T[..., 1] = UV[..., 1] * S
    for t, q in zip(T, P[F]):
        lo = np.maximum(np.floor(t.min(0)).astype(int) - 1, 0); hi = np.minimum(np.ceil(t.max(0)).astype(int) + 1, S)
        if (hi <= lo).any():
            continue
        gx, gy = np.meshgrid(np.arange(lo[0], hi[0]) + .5, np.arange(lo[1], hi[1]) + .5)
        a, b, c = t; d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9:
            continue
        v = ((gx - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (gy - a[1])) / d; w = ((b[0] - a[0]) * (gy - a[1]) - (gx - a[0]) * (b[1] - a[1])) / d; u = 1 - v - w
        k = (u > -.02) & (v > -.02) & (w > -.02)
        pos[lo[1]:hi[1], lo[0]:hi[0]][k] = (u[k][:, None] * q[0] + v[k][:, None] * q[1] + w[k][:, None] * q[2])
    gone = np.isnan(pos[..., 0]); i = distance_transform_edt(gone, return_distances=False, return_indices=True)
    return pos[i[0], i[1]], gone


def noise(p, scale, seed):
    """Smooth noise in space, about -1..1."""
    q = p * scale + seed * 17.3; i = np.floor(q).astype(np.int64); f = q - i; f = f * f * (3 - 2 * f)
    h = lambda a: np.modf(np.abs(np.sin(a[..., 0] * 127.1 + a[..., 1] * 311.7 + a[..., 2] * 74.7 + seed) * 43758.5453))[0]
    o = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                o = o + h(i + [dx, dy, dz]) * (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
    return o * 2 - 1


def cells(p, scale, seed):
    """Distance to the nearest of scattered points: the dapples of a grey."""
    g = np.random.default_rng(seed); pts = g.random((4200, 3)) * [.7, 1.9, 2.4] - [.35, 0, 1.2]
    d, _ = cKDTree(pts * scale).query(p.reshape(-1, 3) * scale, k=2)
    return d[:, 0].reshape(p.shape[:-1]), d[:, 1].reshape(p.shape[:-1])


def coats(img, pos):
    """Four pictures: chestnut with a flaxen mane, dapple grey, black, pinto."""
    lin = srgb_image(img); L = lin @ [.3, .59, .11]; sat = (lin.max(-1) - lin.min(-1)) / np.maximum(lin.max(-1), 1e-4)
    white = smooth(.10, .28, L) * smooth(.62, .40, sat)
    broad = gaussian_filter(L * (1 - white), 26) / np.maximum(gaussian_filter(1 - white, 26), 1e-3); fine = gaussian_filter(L, 1.0)
    d = np.where(white > .5, 1, np.clip(L / np.maximum(broad, 1e-3), .62, 1.5)) ** .7                 # the drawing of the hair and folds
    muscle = np.clip(broad / np.median(broad), .5, 1.5) ** .24
    x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]
    n1, n2, n3 = noise(pos, 5, 1), noise(pos, 14, 2), noise(pos, 45, 3)
    n = n1 * .55 + n2 * .3 + n3 * .15
    leg = y < .72; hind = z < -.2
    hoof = smooth(.088, .078, y + .006 * n3); belly = smooth(.98, .74, y) * smooth(.62, .74, y)
    nose = smooth(1.02, 1.09, z + .02 * n) * (y > 1.05); face = z > .70
    # white on the face: a blaze widening at the brow; `star` a small one
    ridge = smooth(.052, .034, np.abs(x + .006 * n2) + .02 * smooth(1.60, 1.45, y) - .010) * smooth(.78, .82, z + .01 * n2) * (y > 1.22) * smooth(1.66, 1.62, y + .02 * n2)
    star = smooth(1, .75, np.hypot(x / .030, (y - 1.545) / .042) + .25 * n2) * (z > .8)
    snip = smooth(1, .7, np.hypot(x / .026, (z - 1.13) / .05) + .3 * n2) * (y > 1.15)
    sock = lambda h, m: smooth(h + .015, h - .015, y + .035 * n1 + .03 * n2) * m
    left, right = x > 0, x < 0; skin = srgb(0xc98f86); dark = srgb(0x2b2320)

    def finish(c, muzzle, under, flat=0.0):
        c = c * (d * muscle)[..., None] ** (1 - flat)
        c = mix(c, c * .62 + muzzle * .38, (nose * under)[..., None])
        return c

    def shod(c, h):
        return mix(c, h * (1 + .10 * np.sin(y * 420 + n2 * 2) + .12 * n3)[..., None], hoof[..., None])

    def wear(c, w, tone=0xf0ebe2):
        return mix(c, srgb(tone) * (.90 + .10 * d[..., None] + .05 * n3[..., None]), w[..., None])
    horn, slate = srgb(0xb9a78c), srgb(0x4a4340)
    out = []
    # 1 chestnut with a flaxen mane
    c = mix(srgb(0xa65f2c), srgb(0xc98a4f), np.clip(belly * .8 + .16 * n + smooth(.55, .30, y) * .35, 0, 1)[..., None])
    c = finish(c, srgb(0x8a5a4a), .9); w = np.maximum.reduce([ridge, sock(.30, leg & hind), sock(.17, leg & ~hind & left)])
    out.append((shod(mix(wear(c, w), wear(c, w) * .55 + skin * .45, (nose * ridge)[..., None]), horn), hair_picture(0xd9b779, 0xf4e3b8, 0xb98a4a)))
    # 2 dapple grey
    a, b = cells(pos, 1, 5); ring = gaussian_filter(smooth(.014, .060, a), 2.2); where = smooth(.62, .85, y) * (1 - smooth(.42, .72, z) * .75)
    g = mix(srgb(0xd8d7d3), srgb(0x9a9ca1), np.clip(ring * where * (.62 + .5 * n1), 0, 1)[..., None]); g = mix(g, srgb(0x5b5a5f), np.clip(smooth(.70, .34, y) * .85, 0, 1)[..., None])
    g = mix(g, srgb(0xe9e7e2), (smooth(.55, .85, z) * .75)[..., None])
    out.append((shod(finish(g, srgb(0x3d3a3d), 1.7, .25), slate), hair_picture(0xa9aaad, 0xe6e5e2, 0x6f7074)))
    # 3 black with a star and one white foot
    k = mix(srgb(0x2c2320), srgb(0x4a3527), np.clip(belly * .5 + .22 * n + smooth(1.0, 1.1, z) * .3, 0, 1)[..., None])
    k = finish(k, srgb(0x3a2c28), .5, .1)
    out.append((shod(wear(k, np.maximum.reduce([star, snip * .9, sock(.21, leg & hind & left)])), slate), hair_picture(0x211b1a, 0x3a302d, 0x120e0e)))
    # 4 pinto: large patches with a clean edge, brown head, white legs
    f = noise(pos * [1.25, 1, 1], 2.15, 9) + .32 * noise(pos, 5.5, 12) + .05 * n2; f = f + 1.1 * smooth(.66, .78, z + .1 * (y - 1.4)) - 1.0 * smooth(.66, .52, y) - .05
    p = smooth(-.035, .035, f); b_ = mix(srgb(0x7d4526), srgb(0x99603a), np.clip(.5 + .5 * n, 0, 1)[..., None])
    halo = smooth(-.16, -.04, f) * (1 - p) * .28
    c = finish(b_, srgb(0x6a4236), .8); w = np.maximum(1 - p, ridge); c = wear(c, np.clip(w - halo, 0, 1), 0xf3eee4)
    out.append((shod(mix(c, c * .55 + skin * .45, (nose * ridge)[..., None]), horn), hair_picture(0xe9e0cf, 0xfaf5ea, 0xc4b49a, 0x8a5230)))
    e = eye_picture(); x0, y0, x1, y1 = EYE_PIC; hx0, hy0, hx1, hy1 = HAIR; done = []
    for c, h in out:
        c = to_srgb(c); c[y0:y0 + len(e), x0:x1] = e; c[hy0:hy1, hx0:hx1] = h; done.append(c)
    big = np.concatenate([np.concatenate(done[:2], 1), np.concatenate(done[2:], 1)], 0)
    return (np.clip(big, 0, 1) * 255 + .5).astype('u1')


def srgb_image(a):
    a = np.clip(a[..., :3], 0, 1)
    return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)


def hair_picture(base, light, deep, patch=None):
    """Strands down the picture, darker at the root, paler at the tip."""
    x0, y0, x1, y1 = HAIR; w, h = x1 - x0, y1 - y0; g = np.random.default_rng(3)
    s = gaussian_filter(g.random((h, w)), (90, .55), mode='wrap'); s = (s - s.mean()) / s.std(); c = gaussian_filter(g.random((h, w)), (140, 2.6), mode='wrap'); c = (c - c.mean()) / c.std()
    t = np.linspace(0, 1, h)[:, None]; k = np.clip(.5 + .24 * s + .22 * c, 0, 1)[..., None]
    o = mix(mix(srgb(deep), srgb(base), np.clip(k * 2, 0, 1)), srgb(light), np.clip(k * 2 - 1, 0, 1) * .9)
    if patch:
        q = smooth(.52, .60, (np.arange(w)[None] / w + .03 * s)); o = mix(o, srgb(patch) * (.75 + .5 * k), q[..., None])
    return to_srgb(o * (.80 + .24 * smooth(0, .6, t))[..., None])


# ------------------------------------------------------------------------------------------------ putting it together

def body():
    s = place(load(fetch('72506539'), skip=('Mesh', 'Sphere')), height=1.80, fwd=(0, 0, -1))
    P, F, UV = s['P'], s['F'], s['UV'].copy(); UV[..., 1] = 1 - UV[..., 1]
    P, F, ok = weld(P, F, 2e-5); UV = UV[ok]
    P = gelding(pony(P), F)
    from PIL import Image
    im = s['images'][0]; im = np.asarray(Image.fromarray((np.clip(im[..., :3], 0, 1) * 255).astype('u1')).resize((S, S), Image.LANCZOS), 'f4') / 255
    return P, F, UV, im


def skin(P, F):
    stiff = [j for j in JOINTS if j[0] not in SOFT and j[0] != 'jaw']; W = heat(P, F, stiff)
    if W is None:
        raise SystemExit('bone heat found nothing')
    full = np.zeros((len(P), len(JOINTS))); names = [j[0] for j in JOINTS]
    for i, j in enumerate(stiff):
        full[:, names.index(j[0])] = W[:, i]
    full = even(P, F, full, 6)
    # the lower jaw: what lies under the line of the mouth, sharply at the lips and softly at the cheeks
    z, y = P[:, 2], P[:, 1]; line = np.interp(z, [.74, .80, 1.00, 1.030, 1.048, 1.060], [1.365, 1.335, 1.207, 1.178, 1.155, 1.00]); soft = np.interp(z, [.80, .97], [.045, .003])
    w = smooth(-soft, soft, line - y) * smooth(.72, .84, z) * (y > 1.08); h, j = names.index('head'), names.index('jaw')
    full[:, j] = full[:, h] * w; full[:, h] *= 1 - w
    return full


EYE = np.array([.0755, 1.5195, .8885]); EYE_R = .0275; EYE_OUT = (.90, .10, .42)


def build():
    P0, F0, UV0, img = body()
    pos, _ = rasterize(P0, F0, UV0.copy())
    sheet = coats(img, pos)
    W0 = skin(P0, F0); P0 = shut_mouth(P0, W0); N0 = vertex_normals(P0, F0); tree = cKDTree(P0); meshes = {}
    for lod, target in enumerate((8800, 1500)):
        p, f, uv = reduce(P0, F0, UV0, target); p, f, ok = weld(p, f, 2e-5); uv = uv[ok]
        used = np.unique(f); ren = np.full(len(p), -1); ren[used] = np.arange(len(used)); p, f = p[used], ren[f]
        d, i = tree.query(p, k=3); k = 1 / np.maximum(d, 1e-6); k /= k.sum(1, keepdims=True); w = (W0[i] * k[..., None]).sum(1)
        n = vertex_normals(p, f); h = Mesh(JOINTS); global R; R = np.random.default_rng(11)
        hair(h, P0, N0, F0, UV0, lod == 0); eyes(h, EYE, EYE_R, EYE_OUT)
        a = h.arrays(); q = a['P'][a['F']]; turned = (np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]) * a['N'][a['F']].sum(1)).sum(1) < 0
        a['F'][turned] = a['F'][turned][:, ::-1]
        ap = np.concatenate([p, a['P']]); af = np.concatenate([f, a['F'] + len(p)])
        an = np.concatenate([n, a['N']]); mine = np.arange(len(ap)) < len(p)
        ao = np.clip(1 - (1 - occlusion(ap, an, af, rays=32, reach=.30, lift=.006, only=mine)[mine]) * .72, .32, 1)
        b = split(p, f, uv, w, n, ao, JOINTS)
        soft = np.clip(1 - (1 - occlusion(ap, an, af, rays=24, reach=.10, lift=.006, only=~mine)[~mine]) * .45, .5, 1)
        a['C'] = a['C'] * np.where(a['AO'] < .5, soft, 1)[:, None]
        m = {q: np.concatenate([b[q], a[q]]) for q in ('P', 'N', 'UV', 'C', 'J', 'W')}; m['F'] = np.concatenate([b['F'], a['F'] + len(b['P'])])
        m['UV'] = m['UV'] * .5                                         # the first of the four coats
        meshes[f'horse__lod{lod}'] = (m, 0); print('lod', lod, 'body', len(f), 'hair and eyes', len(a['F']))
    write_glb(os.path.join(CACHE, 'horse.glb'), JOINTS, meshes, [dict(name='horse', png=png(sheet), roughness=.62, doubleSided=True)])
    return sheet


# ------------------------------------------------------------------------------------------------ saddle and bridle

T = 512                                                       # one set of tack
LEATHER, DARK, WOVEN, METAL, ROPE = (0, 0, 250, 250), (0, 262, 250, 380), (262, 0, 512, 380), (0, 392, 120, 512), (132, 392, 512, 512)


class Tack:
    """Straps and pads laid on the body of the horse."""

    def __init__(self, P, F, W):
        from mathutils.bvhtree import BVHTree
        self.m = Mesh(JOINTS); self.tree = BVHTree.FromPolygons(P.tolist(), F.tolist()); self.near = cKDTree(P); self.W = W

    def hit(self, c, d, gap, reach=.9):
        """The outermost skin from `c` in the direction `d`."""
        from mathutils import Vector
        c, d = np.asarray(c, float), norm(np.asarray(d, float)); far = c + d * reach
        h = self.tree.ray_cast(Vector(far), Vector(-d), reach)
        p = np.array(h[0]) if h[0] is not None else c + d * .1; n = np.array(h[1]) if h[0] is not None else d
        n = n if n @ d > 0 else -n
        return p + n * gap, n

    def soft(self, P):
        """The joints of the skin beneath."""
        d, i = self.near.query(P, k=6); k = 1 / np.maximum(d, 1e-5); k /= k.sum(1, keepdims=True); w = (self.W[i] * k[..., None]).sum(1)
        w[:, [j for j, (n, _, _) in enumerate(JOINTS) if n in ('ear_l', 'ear_r', 'jaw')]] = 0
        return {n: w[:, i] for i, (n, _, _) in enumerate(JOINTS) if w[:, i].max() > 0}

    def uv(self, box, u, v):
        x0, y0, x1, y1 = box
        return np.stack([x0 + 2 + (x1 - x0 - 4) * np.asarray(u, float), y0 + 2 + (y1 - y0 - 4) * np.asarray(v, float)], -1) / T

    def strap(self, P, N, width, thick=.004, box=LEATHER, bones=None, closed=False, scale=3.0, row=.2, color=(1, 1, 1)):
        """A flat strap along P with its outside towards N: five sides, rounded shoulders."""
        P, N = np.asarray(P, float), norm(np.asarray(N, float))
        if closed:
            P = np.concatenate([P, P[:1]]); N = np.concatenate([N, N[:1]])
        d = np.gradient(P, axis=0)
        if closed:
            d[0] = d[-1] = P[1] - P[-2]
        side = norm(np.cross(N, norm(d))); w = np.broadcast_to(np.asarray(width, float), (len(P),))[:, None, None] / 2
        prof = np.array([(-1, 0), (-.93, .8), (-.6, 1), (.6, 1), (.93, .8), (1, 0)]); G = P[:, None] + side[:, None] * prof[None, :, :1] * w + N[:, None] * prof[None, :, 1:] * thick
        NN = norm(N[:, None] * np.array([.15, .8, 1, 1, .8, .15])[None, :, None] + side[:, None] * np.array([-1, -.6, 0, 0, .6, 1])[None, :, None])
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))] * scale; v = np.linspace(0, .16, 6)
        uv = self.uv(box, np.abs((s[:, None] + .001) % 2 - 1) * np.ones(6), row + v[None] * np.ones((len(P), 1)))
        W = bones if isinstance(bones, (str, dict)) and not callable(bones) else self.soft(G.reshape(-1, 3))
        self.m.grid(G, uv, color, W, N=NN)

    def tube(self, P, r, box=METAL, bones='head', seg=6, closed=False, u=(.1, .9), color=(1, 1, 1)):
        P = np.asarray(P, float)
        if closed:
            P = np.concatenate([P, P[:1]])
        d = norm(np.gradient(P, axis=0))
        if closed:
            d[0] = d[-1] = norm(P[1] - P[-2])
        a = np.linspace(0, 2 * np.pi, seg + 1); up = np.array([.13, .97, .2]); x = norm(np.cross(d, up)); y = np.cross(x, d); r = np.broadcast_to(np.asarray(r, float), (len(P),))
        N = x[:, None] * np.cos(a)[None, :, None] + y[:, None] * np.sin(a)[None, :, None]
        uv = self.uv(box, np.linspace(*u, len(P))[:, None] * np.ones(seg + 1), np.linspace(.05, .95, seg + 1)[None] * np.ones((len(P), 1)))
        self.m.grid(P[:, None] + N * r[:, None, None], uv, color, bones, N=N, closed=True)

    def ring(self, c, axis, R_, r, bones='head', seg=14, squash=1.0):
        a = np.linspace(0, 2 * np.pi, seg, endpoint=False); x = norm(np.cross(axis, [0, 1, .01])); y = norm(np.cross(axis, x))
        self.tube(np.asarray(c) + R_ * (np.cos(a)[:, None] * x + squash * np.sin(a)[:, None] * y), r, bones=bones, closed=True)


SEAT = {'hips': .5, 'chest': .5}                                # what the saddle, and the rider, go along with
STIRRUP = np.array([.315, .640, .035])                          # the tread under the left foot (kept in src/game/horse/rider.ts)


def saddle(t):
    m = t.m
    # ---- the blanket: a square of weaving bent over the back
    zs = np.linspace(-.47, .13, 15); an = np.linspace(-1.92, 1.92, 33); G = np.zeros((15, 33, 3)); N = np.zeros_like(G)
    for i, z in enumerate(zs):
        for j, a in enumerate(an):
            G[i, j], N[i, j] = t.hit((0, .98, z), (np.sin(a), np.cos(a), 0), .013)
    for _ in range(2):
        G[1:-1, 1:-1] = .5 * G[1:-1, 1:-1] + .125 * (G[:-2, 1:-1] + G[2:, 1:-1] + G[1:-1, :-2] + G[1:-1, 2:])
    u, v = np.meshgrid(np.linspace(0, 1, 33), np.linspace(0, 1, 15))
    m.grid(G, t.uv(WOVEN, v, u), bones=t.soft(G.reshape(-1, 3)), flip=True)
    rim = np.concatenate([G[0], G[1:, -1], G[-1, ::-1][1:], G[::-1, 0][1:-1]]); rn = np.concatenate([N[0], N[1:, -1], N[-1, ::-1][1:], N[::-1, 0][1:-1]])
    t.tube(rim - rn * .003, .007, WOVEN, t.soft(np.repeat(np.concatenate([rim, rim[:1]]), 7, 0)), closed=True, u=(.02, .06), color=(.8, .78, .75))
    # ---- the seat, lofted from front to back: half width, height of the middle over the back, how far the edge hangs
    back = lambda z: t.hit((0, .98, z), (0, 1, 0), 0)[0][1]
    rows = np.array([  # z, half width, middle, edge
        [.065, .050, .128, .020], [.045, .085, .135, .012], [.015, .110, .105, .010], [-.03, .125, .078, .010], [-.10, .148, .060, .012], [-.18, .172, .062, .014], [-.25, .182, .082, .018], [-.30, .172, .118, .040], [-.330, .145, .146, .080], [-.352, .110, .140, .110]])
    z = np.linspace(.065, -.352, 26); q = spline(np.c_[-rows[:, 0], rows[:, 1:]], -z); s = np.linspace(-1, 1, 19); G = np.zeros((26, 19, 3))
    for i in range(26):
        w, mid, edge = q[i]; y0 = back(z[i]) + .012
        x = w * s; under = np.array([t.hit((0, .98, z[i]), (xx, .27, 0), .016)[0] for xx in x]); low = np.interp(np.abs(x), np.abs(under[9:, 0]), under[9:, 1])
        mid = mid - .030; top = y0 + mid - (mid - edge) * np.abs(s) ** 2.6
        G[i] = np.stack([x, np.maximum(np.where(np.abs(s) > .55, np.minimum(top, low + edge + (1 - np.abs(s)) * .25), top), low + .006), np.full(19, z[i]) - .018 * np.abs(s) ** 2 * (1 if i > 18 else -1 if i < 5 else 0)], 1)
    u, v = np.meshgrid(np.linspace(0, 1, 19), np.linspace(0, 1, 26)); m.grid(G, t.uv(LEATHER, u * .9, v * .9), bones=SEAT, flip=True)
    edge = np.concatenate([G[:, 0], G[-1, 1:], G[::-1, -1][1:], G[0, ::-1][1:-1]]); t.tube(edge, .0075, DARK, SEAT, closed=True)
    low = np.array([[e[0] * .96, min(e[1] - .012, t.hit((0, .98, e[2]), (e[0], e[1] - .98, 0), .008)[0][1]), e[2]] for e in edge]); E = np.stack([edge, low], 1); E = np.concatenate([E, E[:1]]); m.grid(E, t.uv(DARK, np.linspace(0, 6, len(E))[:, None] % 1 * np.ones(2), np.array([[.1, .5]]) * np.ones((len(E), 1))), bones=SEAT)
    # ---- the horn to hold on to
    b = np.array([0, back(.05) + .135, .052]); b[1] -= .030; t.tube(b + np.array([[0, -.03, -.004], [0, .012, .002], [0, .040, .010], [0, .055, .014]]), [.024, .017, .016, .020], LEATHER, SEAT, 10)
    c = b + [0, .064, .017]; a = np.linspace(0, 2 * np.pi, 15); prof = [(.001, .010), (.022, .009), (.031, .002), (.030, -.007), (.018, -.011)]
    m.grid(np.array([[c + [r_ * np.cos(k), h + .25 * -r_ * np.sin(k), r_ * np.sin(k)] for k in a] for r_, h in prof]), t.uv(DARK, *np.meshgrid(np.linspace(0, 1, 15), np.linspace(.1, .9, 5))), bones=SEAT, flip=False, closed=True)
    # ---- skirts, fenders with the stirrup leathers, stirrups
    for sg in (1, -1):
        for (z0, z1, zm0, zm1, a0, a1, gap, rnd) in ((.055, -.355, .070, -.385, .34, 1.22, .024, .30), (.060, -.075, .080, -.045, .50, 2.0, .036, .14)):
            n, k = 12, 9; G = np.zeros((n, k, 3)); Q = np.zeros_like(G)
            for i, f in enumerate(np.linspace(0, 1, n)):
                for j, g in enumerate(np.linspace(0, 1, k)):
                    shrink = rnd * .2 * max(0, f - .6) ** 2 / .16; zz = mix(mix(z0, zm0, f), mix(z1, zm1, f), shrink + g * (1 - 2 * shrink)); aa = mix(a0, a1, f)
                    G[i, j], Q[i, j] = t.hit((0, .98, zz), (sg * np.sin(aa), np.cos(aa), 0), gap)
            G[1:-1, 1:-1] = .5 * G[1:-1, 1:-1] + .125 * (G[:-2, 1:-1] + G[2:, 1:-1] + G[1:-1, :-2] + G[1:-1, 2:])
            u, v = np.meshgrid(np.linspace(0, .9, k), np.linspace(0, .9, n)); m.grid(G, t.uv(LEATHER, u, v), bones=SEAT, flip=sg < 0)
            rim = np.concatenate([G[:, 0], G[-1, 1:], G[::-1, -1][1:]]); t.tube(rim, .005, DARK, SEAT)
        S0 = STIRRUP * [sg, 1, 1]; top = t.hit((0, .86, .02), (sg, 0, 0), .044)[0]
        t.strap(np.linspace(top, S0 + [0, .150, 0], 5), np.repeat([[sg, 0, 0]], 5, 0), .030, .006, bones=SEAT)
        a = np.linspace(-.18, np.pi + .18, 11); bow = np.stack([S0[0] + .066 * np.cos(a), S0[1] + .012 + .125 * np.sin(a).clip(-.05), np.full(11, S0[2])], 1)
        t.tube(bow, .0085, DARK, SEAT, 7); t.tube(np.stack([np.linspace(S0[0] - .068, S0[0] + .068, 3), np.full(3, S0[1] - .012), np.full(3, S0[2])], 1), [.016, .016, .016], DARK, SEAT, 7)
        t.strap([S0 + [-.062, .004, 0], S0 + [0, .006, 0], S0 + [.062, .004, 0]], [[0, 1, 0]] * 3, .050, .006, DARK, SEAT)
        # a row of tie strings and a round silver boss behind the seat
        p, n_ = t.hit((0, back(-.33) - .05, -.335), (sg, .25, 0), .034); t.ring(p, n_, .014, .006, SEAT, 10); t.tube(np.array([p, p - [0, .05, .004], p - [-.006 * sg, .10, .012]]), .0035, DARK, SEAT, 5)
    # ---- the girth round the belly, the breast collar
    a = np.linspace(-2.05, 2.05, 21) + np.pi; P = np.array([t.hit((0, .98, .035), (np.sin(k), np.cos(k), 0), .010) for k in a]); t.strap(P[:, 0], P[:, 1], .085, .008, ROPE, scale=2.2, row=.1)
    for sg in (1, -1):
        p, n_ = t.hit((0, .93, .035), (sg, 0, 0), .018); t.ring(p, n_, .026, .005, t.soft(np.repeat(np.repeat(p[None], 15, 0), 7, 0)))
    P = []
    for k in np.linspace(0, 1, 23):
        a = mix(-2.05, 2.05, k); d = np.array([np.sin(a), -.02, np.cos(a) * 1.15]); P.append(t.hit((0, mix(1.045, .985, np.cos(a * 1.05) ** 2), .20), d, .010))
    P = np.array(P); t.strap(P[:, 0], P[:, 1], .034, .005)
    return t


def bridle(t):
    A, B = np.array([0, 1.575, .735]), np.array([0, 1.235, 1.075]); ax = norm(B - A); up = norm(np.array([0, 1, 0]) - ax * ax[1])
    X = np.array([1.0, 0, 0])

    def at(f, a, gap=.007):
        """Skin of the head: f = share of the way from the poll to the nose, a = angle from the ridge of the nose to the left."""
        return t.hit(A + (B - A) * f, X * np.sin(a) + up * np.cos(a), gap, .21)

    def band(f, a0, a1, n, width, closed=False, **k):
        q = [at(f(a) if callable(f) else f, a) for a in np.linspace(a0, a1, n, endpoint=not closed)]; t.strap([p for p, _ in q], [x for _, x in q], width, bones='head', closed=closed, **k)
    band(lambda a: .72 - .05 * np.cos(a), -np.pi, np.pi, 22, .024, True)                       # noseband
    band(lambda a: .14 + .03 * np.cos(a), -1.15, 1.15, 13, .024)                                # browband
    for sg in (1, -1):                                                                             # cheek pieces, down to the ring of the bit
        q = [at(f, sg * a, .008) for f, a in ((.04, .62), (.10, 1.02), (.20, 1.22), (.34, 1.34), (.50, 1.44), (.64, 1.52), (.80, 1.66))]; t.strap([p for p, _ in q], [x for _, x in q], .021, bones='head')
        p, n_ = at(.875, sg * 1.80, .010); t.ring(p, n_, .030, .0045); RINGS.append(p)
        p, n_ = at(.36, sg * 1.35, .013); t.ring(p, n_, .011, .003, seg=8)
        p, n_ = at(.13, sg * 1.02, .013); t.m.add(*disc(p, n_, .019), uv=t.uv(METAL, .5 + .35 * np.r_[0, np.cos(np.linspace(0, 2 * np.pi, 13))], .5 + .35 * np.r_[0, np.sin(np.linspace(0, 2 * np.pi, 13))]), bones='head')
    # over the poll behind the ears, and the throat lash
    q = [t.hit((0, 1.50, .705), (np.sin(a), np.cos(a), -.02), .010) for a in np.linspace(-1.25, 1.25, 13)]; t.strap([p for p, _ in q], [x for _, x in q], .026, bones='head')
    q = [t.hit((0, 1.475, .755), (np.sin(a), np.cos(a), .10), .010, .24) for a in np.linspace(1.25, 2 * np.pi - 1.25, 15)]; t.strap([p for p, _ in q], [x for _, x in q], .016, bones='head')


RINGS = []


def disc(c, n, r):
    x = norm(np.cross(n, [0, 1, .01])); y = np.cross(n, x); a = np.linspace(0, 2 * np.pi, 13)
    P = np.concatenate([[c + n * r * .55], c + r * (np.cos(a)[:, None] * x + np.sin(a)[:, None] * y)]); F = np.array([(0, i, i + 1) for i in range(1, 13)])
    return P, F


def tack_picture():
    """Four sets: saddle leather and four woven blankets."""
    g = np.random.default_rng(8); out = []
    sets = [(0xa8662f, 0x1f6f78, 0xf0e3c4, 0xe08a3c, 0xb5442f), (0x8a5436, 0xb8433a, 0xf3e6cc, 0x2f5f8a, 0xe7b04a), (0xb98148, 0x2b8a86, 0xf4ead2, 0xe9b93f, 0xd9603b), (0x7d4a30, 0x274a7d, 0xf2e7d0, 0xc9483c, 0x6fae9a)]
    for leather, a, b, c, d in sets:
        im = np.zeros((T, T, 3)) + srgb(leather); y, x = np.mgrid[0:T, 0:T]
        grain = gaussian_filter(g.random((T, T)), 1.0, mode='wrap'); grain = (grain - grain.mean()) / grain.std(); blot = gaussian_filter(g.random((T, T)), 22, mode='wrap'); blot = (blot - blot.mean()) / blot.std()
        im = im * (1 + .09 * grain + .16 * blot)[..., None]
        x0, y0, x1, y1 = DARK; im[y0:y1, x0:x1] *= .6
        for x0, y0, x1, y1 in (LEATHER,):                       # a line of stitches along the edges
            for k in (12, x1 - x0 - 14):
                q = (np.arange(y0, y1) % 9 < 5); im[y0:y1, x0 + k:x0 + k + 2] = np.where(q[:, None, None], srgb(0xe2c793), im[y0:y1, x0 + k:x0 + k + 2] * .7)
        x0, y0, x1, y1 = WOVEN; w, h = x1 - x0, y1 - y0; u, v = (x[y0:y1, x0:x1] - x0) / w, (y[y0:y1, x0:x1] - y0) / h       # u from front to back, v from side to side
        cols = [srgb(k) for k in (a, b, c, d)]; p = np.zeros((h, w, 3)) + cols[0]; e = np.minimum(v, 1 - v)
        for lo, hi, k in ((.03, .045, 1), (.06, .10, 2), (.10, .112, 1), (.125, .135, 3), (.26, .272, 1), (.272, .30, 3), (.30, .312, 1)):
            p[(e > lo) & (e < hi)] = cols[k]
        z = np.abs((u * 9) % 1 - .5) * 2; q = (e - .19) / .055; k = np.abs(q) + z; p[k < 1] = cols[1]; p[k < .62] = cols[2]; p[k < .28] = cols[1]                # a row of diamonds
        z2 = np.abs((u * 18) % 1 - .5) * 2; p[(np.abs((e - .08) / .02) + z2) < .8] = cols[1]
        weave = .86 + .14 * np.sin(x[y0:y1, x0:x1] * 2.1) * np.sin(y[y0:y1, x0:x1] * 2.1); im[y0:y1, x0:x1] = p * (weave + .06 * grain[y0:y1, x0:x1])[..., None]
        x0, y0, x1, y1 = METAL; r = np.hypot((x[y0:y1, x0:x1] - (x0 + x1) / 2) / 60, (y[y0:y1, x0:x1] - (y0 + y1) / 2) / 60); im[y0:y1, x0:x1] = (srgb(0xc9ccd0) * (.75 + .4 * np.cos(r * 9))[..., None])
        x0, y0, x1, y1 = ROPE; im[y0:y1, x0:x1] = srgb(0xe6d8ba) * (.70 + .30 * np.abs(np.sin((y[y0:y1, x0:x1] - y0) * .42)) + .06 * grain[y0:y1, x0:x1])[..., None]
        out.append(to_srgb(im))
    return (np.clip(np.concatenate([np.concatenate(out[:2], 1), np.concatenate(out[2:], 1)], 0), 0, 1) * 255 + .5).astype('u1')


def build_tack():
    P, F, UV, _ = body(); W = skin(P, F); P = shut_mouth(P, W); t = Tack(P, F, W); saddle(t); bridle(t); a = t.m.arrays()
    q = a['P'][a['F']]; turned = (np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]) * a['N'][a['F']].sum(1)).sum(1) < 0; a['F'][turned] = a['F'][turned][:, ::-1]
    ap = np.concatenate([a['P'], P]); af = np.concatenate([a['F'], F + len(a['P'])]); an = np.concatenate([a['N'], vertex_normals(P, F)]); mine = np.arange(len(ap)) < len(a['P'])
    a['C'] = a['C'] * np.clip(1 - (1 - occlusion(ap, an, af, rays=28, reach=.12, lift=.003, only=mine)[mine]) * .6, .4, 1)[:, None]
    a['UV'] = a['UV'] * .5; pf, ff, uf = reduce(a['P'], a['F'], a['UV'][a['F']], 1500)
    # the plain one for further off, with everything else taken from the nearest point of the fine one
    v = ff.reshape(-1); i = cKDTree(a['P']).query(pf[v])[1]; far = dict(P=pf[v], N=a['N'][i], UV=uf.reshape(-1, 2), C=a['C'][i], J=a['J'][i], W=a['W'][i], F=np.arange(len(v)).reshape(-1, 3))
    print('tack', len(a['F']), 'rings of the bit', [r.round(3).tolist() for r in RINGS])
    write_glb(os.path.join(CACHE, 'horse-tack.glb'), JOINTS, {'tack__lod0': (a, 0), 'tack__lod1': (far, 0)}, [dict(name='tack', png=png(tack_picture()), roughness=.6, doubleSided=True)])


if __name__ == '__main__':
    from PIL import Image
    if '--tack' not in sys.argv:
        Image.fromarray(build()).save(os.path.join(CACHE, 'horse-coats.png'))
    build_tack()
