"""The cliff of the 海崖瀑布 on the north-east coast: public/models/seafall.glb and src/world/seafall/shape.json.

One distance function (see stone.py) in the cliff's own axes, u out to sea, w along the shore towards the hot springs: the
mountain as it is (public/data/height.bin), with three chambers that the water has worn into it one below the other, the lips
it leaps from, the pools it falls into, and the ledge that leads round behind the last curtain. All places are in
src/world/seafall/plan.json. Where the rock meets the old slope it dives under it; the island's ground is lowered beneath it.

Run:  python tools/blender/build_seafall.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/seafall.glb
      ... build_seafall.py /tmp/x.glb coarse        quicker, for a first look
"""
import json
import math
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from kit import MB, export_glb, reset_scene  # noqa: E402

reset_scene()
from stone import Rock, at, fbm, field, grad, net, smax, smin, thin, value  # noqa: E402

ROOT = os.path.join(HERE, '..', '..')
PLAN = json.load(open(os.path.join(ROOT, 'src', 'world', 'seafall', 'plan.json')))
META = json.load(open(os.path.join(ROOT, 'public', 'data', 'world.json')))
N, SIZE = META['n'], META['size']
CELL, HALF = SIZE / (N - 1), SIZE / 2
LAND = np.fromfile(os.path.join(ROOT, 'public', 'data', 'height.bin'), '<u2').reshape(N, N) / 65535 * (META['hMax'] - META['hMin']) + META['hMin']
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'public', 'models', 'seafall.glb')
COARSE = 'coarse' in sys.argv
STEP = 0.24 if COARSE else 0.13
TRIS = (40000, 9000) if COARSE else (150000, 26000)
A = PLAN['axes']
OX, OZ, (DX, DZ), (TX, TZ) = A['x'], A['z'], A['out'], A['along']
# w, y, u: wide enough for the rock to have gone under the ground on every side before the box ends
LO, HI = np.array([-30.0, -3.2, -45.0]), np.array([25.0, 60.0, 19.0])


def world(w, u):
    return OX + u * DX + w * TX, OZ + u * DZ + w * TZ


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def land(x, z, h=LAND):
    """The ground as it is drawn: two flat triangles to a square."""
    fx, fz = (x + HALF) / CELL, (z + HALF) / CELL
    i, j = fx.astype(int), fz.astype(int)
    u, v = fx - i, fz - j
    a, b, c, d = h[j, i], h[j, i + 1], h[j + 1, i], h[j + 1, i + 1]
    return np.where(u + v <= 1, a + (b - a) * u + (c - a) * v, d + (c - d) * (1 - u) + (b - d) * (1 - v))


# the old slope with its corners taken off, on a fine grid in the cliff's axes, and how square to it one metre up is
G = 0.25
_w, _u = np.arange(LO[0] - 2, HI[0] + 2, G), np.arange(LO[2] - 2, HI[2] + 2, G)
_raw = land(*world(*[a.ravel() for a in np.meshgrid(_w, _u)])).reshape(len(_u), len(_w))


def blur(a, s):
    r = int(s * 3)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2)
    k /= k.sum()
    a = np.pad(a, r, 'edge')
    a = np.apply_along_axis(lambda m: np.convolve(m, k, 'valid'), 0, a)
    return np.apply_along_axis(lambda m: np.convolve(m, k, 'valid'), 1, a)


_soft = blur(_raw, 1.2 / G)
_gu, _gw = np.gradient(blur(_raw, 2.0 / G), G)
_flat = 1 / np.sqrt(1 + _gu ** 2 + _gw ** 2)


def grid(a, w, u):
    fx, fz = np.clip((w - _w[0]) / G, 0, len(_w) - 1.001), np.clip((u - _u[0]) / G, 0, len(_u) - 1.001)
    i, j = fx.astype(int), fz.astype(int)
    s, t = fx - i, fz - j
    return (a[j, i] * (1 - s) + a[j, i + 1] * s) * (1 - t) + (a[j + 1, i] * (1 - s) + a[j + 1, i + 1] * s) * t


def along(line, w, u):
    """Distance on the map from a line of points (u, w, y, ...), its height there and its width (if it has one)."""
    best, hgt, wid = np.full(len(w), 1e9), np.zeros(len(w)), np.zeros(len(w))
    for a, b in zip(line, line[1:]):
        du, dw = b[0] - a[0], b[1] - a[1]
        t = np.clip(((u - a[0]) * du + (w - a[1]) * dw) / (du * du + dw * dw), 0, 1)
        d = np.hypot(a[0] + du * t - u, a[1] + dw * t - w)
        m = d < best
        best = np.where(m, d, best)
        hgt = np.where(m, a[2] + (b[2] - a[2]) * t, hgt)
        if len(a) > 3:
            wid = np.where(m, a[3] + (b[3] - a[3]) * t, wid)
    return best, hgt, wid


# chambers: floor, back wall at the floor, how far it leans back for every metre up, middle, half width, how it opens to the sea
ROOMS = [(31.95, -22.8, 0.075, 0.1, 4.5, 0.34), (17.25, -11.6, 0.085, 0.7, 4.9, 0.4), (2.75, -6.1, 0.09, -0.4, 6.5, 0.45)]
FALLS, POOLS, LEDGE, TOP = PLAN['falls'], PLAN['pools'], PLAN['ledge'], PLAN['top']


def room(p, r):
    floor, back, lean, mid, half, wide = r
    w, y, u = p.T
    s = (w - mid) / half
    wall = back - lean * (y - floor) + 1.9 * np.abs(s) ** 3 + 0.5 * value(np.stack([w * 0.33, y * 0.11, np.full_like(w, floor)], 1))
    side = np.abs(w - mid) - half - wide * np.maximum(u - back, 0) + 0.5 * value(np.stack([u * 0.3, y * 0.13, np.full_like(w, floor + 9.0)], 1))
    return smax(smax(wall - u, side, 1.6), (floor - y) * 1.0, 0.5)


def foot():
    """Blocks that lie where the rock goes into the sand, sunk to half their height and more: w, u, half sizes, turn."""
    lie = [(14.9, 12.4, (0.55, 0.42, 0.7), 0.4), (12.9, 13.6, (0.95, 0.75, 0.75), 1.2), (11.6, 14.6, (0.5, 0.4, 0.45), 2.1), (7.4, 13.6, (0.7, 0.55, 0.9), 0.8), (5.9, 14.9, (0.5, 0.42, 0.6), 0.1), (4.2, 13.2, (1.0, 0.8, 0.8), 2.4), (1.9, 14.0, (0.6, 0.5, 0.5), 1.0),
           (-7.6, 13.4, (0.95, 0.8, 1.15), 0.5), (-9.4, 14.7, (0.6, 0.5, 0.6), 1.9), (-10.9, 11.9, (0.6, 0.5, 0.8), 0.2), (-13.2, 9.6, (1.05, 0.85, 0.85), 1.1), (-14.9, 10.9, (0.5, 0.42, 0.55), 2.6), (-17.3, 7.4, (0.8, 0.62, 0.65), 0.7), (-19.6, 5.4, (0.5, 0.4, 0.6), 1.6), (-20.4, 2.2, (0.9, 0.7, 0.7), 0.3), (-18.9, 0.6, (0.6, 0.5, 0.55), 2.2)]
    return [(w, float(grid(_raw, np.array([w]), np.array([u]))[0]) - h[1] * 0.1, u, (h[0], h[1] * 1.3, h[2]), yaw) for w, u, h, yaw in lie]


FOOT = foot()


def boulders():
    """Blocks that came down with the cliff: round the pool, on the sill and at the edge of the sand; big ones first."""
    rng, made = np.random.default_rng(31), []
    for w, y, u, h, yaw in [(6.6, 2.0, 5.2, (1.5, 1.25, 1.2), 0.4), (7.6, 1.6, 8.0, (1.1, 0.95, 1.35), 1.3), (3.6, 1.55, 9.7, (1.35, 1.0, 0.95), 0.2), (0.6, 1.7, 10.0, (0.95, 0.9, 1.1), 0.9),
                            (-6.6, 1.55, 9.2, (1.45, 1.15, 1.05), 0.6), (-8.4, 2.0, 5.8, (1.3, 1.3, 1.6), 1.7), (-8.9, 2.2, 2.6, (0.9, 1.0, 1.0), 0.3), (-1.9, 1.15, 8.6, (0.55, 0.75, 0.6), 0.5),
                            (-6.2, 1.9, 4.6, (0.8, 0.85, 0.9), 2.2), (9.7, 1.0, 6.0, (0.7, 0.7, 0.8), 0.7), (-17.2, 2.2, 3.4, (1.5, 1.7, 1.3), 0.9), (-12.2, 1.6, 5.4, (1.2, 1.05, 1.4), 0.2),
                            (-3.3, 32.1, -15.4, (0.8, 0.8, 0.7), 0.4), (4.4, 17.3, -7.2, (0.75, 0.8, 0.9), 1.1), (-3.6, 17.2, -8.2, (0.6, 0.6, 0.8), 0.1), (3.9, 32.0, -18.8, (0.6, 0.65, 0.9), 0.8),
                            (2.6, 0.8, 5.4, (0.9, 1.5, 0.8), 0.7), (-3.4, 0.6, 1.4, (0.8, 1.55, 1.0), 1.5)] + FOOT:
        made.append((np.array([w, y, u]), max(h) * 1.75, at(Rock(int(rng.integers(1 << 20)), h, wear=0.16, joints=6, chips=4, cracks=2, rough=0.05), (w, y, u), yaw, rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12))))
    return made


STONES = boulders()


def corbel(p, f, back, thick, half):
    """The hard bed the water leaps from: it stands out from the wall, thinner and narrower towards its edge."""
    w, y, u = p.T
    t = np.clip((u - back) / (f['u'] - back), 0, 1.3)
    under = f['y'] + 0.42 - thick * (1 - 0.62 * t) - 0.35 * value(np.stack([w * 0.6, np.full_like(w, thick), u * 0.6], 1))
    return smax(smax(u - f['u'] - 0.12 + 0.05 * (w - f['w']) ** 2, np.abs(w - f['w']) - half * (1.25 - 0.4 * t), 0.5), smax(y - f['y'] - 0.42, under - y, 0.35), 0.4)


def blocks(s, size, warp, off):
    """The rock has come apart along beds and joints: how far each block stands in or out (-0.5..0.5), and the way to the nearest joint."""
    q = s / size
    c = q + warp * np.stack([value(q * 0.7 + off + o) for o in (1.3, 8.9, 17.1)], 1)
    c[:, 1] += 0.36 * np.sin(c[:, 1] * 2.3 + off)                                     # no two beds are equally thick
    row = np.floor(c[:, 1])
    c[:, 0] = c[:, 0] * (0.75 + 0.5 * np.modf(np.abs(np.sin(row * 4.7 + off)) * 97.3)[0]) + 0.37 * np.sin(row * 7.1)
    c[:, 2] += 0.37 * np.sin(row * 5.3 + 1)
    i = np.floor(c)
    h = np.modf(np.abs(np.sin(i @ np.array([12.99, 78.23, 37.72]) + off)) * 43758.5)[0]
    bed = np.modf(np.abs(np.sin(row * 17.3 + 2.0 + off)) * 9137.7)[0]
    return 0.6 * (h - 0.5) + 0.4 * (bed - 0.5), (np.minimum(c - i, 1 - c + i) * size).min(1)


def shape(p, calm=False, opened=False):
    w, y, u = p.T
    old, up = grid(_soft, w, u), grid(_flat, w, u)
    dw, fw, _ = along(PLAN['way'], w, u)
    db, fb, wb = along(PLAN['brook'], w, u)
    C, L = POOLS[2], LEDGE
    # ---- what is missing
    hollow = room(p, ROOMS[0])
    for r in ROOMS[1:]:
        hollow = np.minimum(hollow, room(p, r))
    # the hollow behind the last curtain, worn out by the spray
    g = np.sqrt(((w + 0.4) / 6.4) ** 2 + ((y - 4.3) / 3.3) ** 2 + ((u + 6.4) / 3.1) ** 2)
    hollow = smin(hollow, smax((g - 1) * 2.6, 2.75 - y, 0.4), 0.5)
    # head room over the ledge that leads round behind it, and over the place of the birds (out on the sand it needs none)
    hollow = smin(hollow, smax(dw - 1.35 + 3.5 * step(12.4, 14.4, w), np.maximum(fw - y, y - fw - 2.9 - 14 * step(5.2, 7.6, np.abs(w + 0.4)) - 0.5 * value(np.stack([w * 0.4, u * 0.4, y * 0], 1))), 0.4), 0.6)
    e = np.hypot(u - L['u'] - 0.6, (w - L['w']) * 0.82) - L['r']
    hollow = smin(hollow, smax(e - 0.24 * np.maximum(y - L['y'], 0), L['y'] - y, 0.4), 0.7)
    # the gully of the brook
    gully = smax(db - wb * 0.5 - 0.35 - 0.75 * np.maximum(y - fb, 0), fb - 0.12 - y, 0.3)
    dry = np.minimum(hollow, gully)
    gone = dry
    # ---- what is there: the slope, standing a little proud round the hollows and diving under itself further out
    n = 1.2 * value(np.stack([w * 0.21, y * 0.21, u * 0.21], 1)) + 0.6 * value(np.stack([w * 0.6, y * 0.6, u * 0.6], 1))
    beach = step(4.2, 2.6, old)
    far = np.maximum(step(5.2, 8.2, hollow + 0.7 * n) * (1 - beach) + step(1.5, 4.2, hollow + 0.8 * n) * beach, beach * step(13.6, 16.6, w))
    proud = np.where(hollow < gully + 1.5, 0.5 - 2.5 * far, 0.22 - 1.6 * step(1.9, 3.4, gully + 0.4 * n))
    # a buttress beside the falls, for the rope
    b = np.exp(-(((w - PLAN['buttress']) / 2.6) ** 4)) * step(-29.0, -26.0, u) * step(1.0, -2.5, u)
    proud = np.maximum(proud, -1.8 + (2.3 + 0.55 * value(np.stack([w * 0.3 + 5, y * 0.24, u * 0], 1))) * b)
    d = (y - old) * up - proud
    # the shelf of rock that holds the lowest pool, and what carries the ledge and the birds
    q = np.sqrt(((u - C['u']) / (C['ru'] + 2.3)) ** 2 + ((w - C['w']) / (C['rw'] + 2.3)) ** 2)
    shelf = smax((q - 1) * 5.0 + 0.9 * n * 0.4 - 0.5 * np.maximum(1.9 - y, 0), (y - 2.32 + 0.12 * n) * 0.95, 0.35)
    d = smin(d, shelf, 0.5)
    for P in POOLS[:2]:                                            # the two upper ones lie in basins of their own, hung on the wall like a font
        r = np.sqrt(((u - P['u']) / P['ru']) ** 2 + ((w - P['w']) / P['rw']) ** 2)
        under = np.maximum(P['y'] - y, 0)
        d = smin(d, smax((r - 1) * min(P['ru'], P['rw']) - 1.0 + 0.42 * under + 0.3 * n, y - P['y'] - 0.34, 0.3), 0.5)
    d = smin(d, smax(dw - 1.5 - 0.35 * np.maximum(fw - y, 0) - 0.2 * n, y - fw + 2.6 * step(13.8, 16.8, w), 0.2), 0.3)
    d = smin(d, smax(e - 0.35 - 0.5 * np.maximum(L['y'] - y, 0) - 0.3 * n, y - L['y'] + 0.06 * n, 0.25), 0.4)
    # the walk ends beside the rope: level rock to stand on
    t = np.hypot(u - TOP['u'], w - TOP['w']) - TOP['r']
    ty = TOP['y'] - 0.62 * step(9.5, 11.2, w)                                         # (sloping down to meet the path)
    d = smin(d, smax(t - 0.5 * np.maximum(ty - y, 0) - 0.2 * n, y - ty, 0.25), 0.4)
    d = smax(d, -smax(t - 0.7 * np.maximum(y - ty, 0), ty - y, 0.2), 0.3)
    d = smax(d, -dry, 0.45)
    for f, back, thick, half in ((FALLS[0], -26.5, 2.4, 1.9), (FALLS[1], -16.0, 3.0, 2.1), (FALLS[2], -8.4, 2.7, 2.7)):
        d = smin(d, corbel(p, f, back, thick, half), 0.5)
    for c, r, f in STONES:
        m = ((p - c) ** 2).sum(1) < (r + 1.2) ** 2
        if m.any():
            d[m] = smin(d[m], f(p[m]), 0.12)
    # ---- weather: the rock parts along beds and joints, each block a little further out or in than the next
    walk = np.minimum(np.where(np.abs(y - fw) < 0.7, dw, 9.0), np.minimum(np.where(np.abs(y - ty) < 0.6, t + 1.2, 9.0), np.where(np.abs(y - L['y']) < 0.6, e + 1.0, 9.0)))
    rough = 0.12 + 0.88 * step(0.9, 1.7, walk)
    near = np.abs(d) < 1.6
    s, k = p[near], rough[near]
    if len(s):
        tilt = s @ np.array([[1, 0.06, 0.1], [-0.05, 1, 0.09], [-0.1, -0.08, 1]]).T
        a1, _ = blocks(tilt, np.array([6.2, 3.7, 4.8]), 0.34, 0.0)
        a2, g2 = blocks(tilt, np.array([2.6, 1.15, 2.1]), 0.42, 5.0)
        much = 0.35 + 0.65 * step(-0.35, 0.35, value(s * 0.23 + 21))                 # broken small here, massive there
        d[near] += k * (0.75 * a1 + much * (0.42 * a2 + 0.1 * np.exp(-(g2 / 0.1) ** 2)) + 0.4 * fbm(s, 0.27, 2, 3.0) + 0.2 * fbm(s, 1.2, 3, 8.0) + (0 if calm else 0.05 * fbm(s, 5.0, 2, 1.0)))
    # ---- the water has the last word: its bowls and the notches it leaves them by are worn smooth
    for P in POOLS:
        r = np.sqrt(((u - P['u']) / P['ru']) ** 2 + ((w - P['w']) / P['rw']) ** 2) * (1 + 0.12 * value(np.stack([u * 0.5, w * 0.5, np.full_like(u, P['y'])], 1)))
        m = min(P['ru'], P['rw'])
        bed = P['y'] + 0.12 - (P['deep'] + 0.12) * np.sqrt(np.clip(1 - r ** 2.6, 0, 1))
        air = np.maximum(np.maximum((bed - y) * 0.7, (r - 1) * m * 0.8 - 0.5 * np.maximum(y - P['y'], 0)), y - P['y'] - 1.0)
        gone = np.minimum(gone, air)
        d = smax(d, -air - 0.08 * value(p * 0.9), 0.18)
    for line in (PLAN['brook'], [[-15.5, 0.8, 31.3, 1.9], [-14, 1.2, 31.28, 2.1], [-12.2, 1.3, 31.25, 2.1]], [[-7, 0, 16.6, 2.8], [-4.2, -0.3, 16.55, 3.0]], PLAN['outlet'][:4]):
        a, f, wd = along(line, w, u)
        if line is PLAN['brook'] or line[0][0] > 0:
            f = f - 0.22
        air = smax(a - wd * 0.5 - 0.25 - 0.5 * np.maximum(y - f, 0), f + 0.5 * (a / np.maximum(wd * 0.5, 0.2)) ** 2 * 0.3 - y, 0.12)
        gone = np.minimum(gone, air)
        d = smax(d, -air, 0.14)
    if opened:                                                     # air, and only where something has been taken away
        return np.where(d > 0.02, gone, 9.0)
    return d


def sdf(p):
    return shape(np.asarray(p, float)) * 0.8


def sink(w, u, y0, down=70.0, tol=0.01):
    """Straight down from y0 to where the stone is met."""
    y, left = np.array(y0, float), np.ones(len(w), bool)
    end = y - down
    for _ in range(160):
        k = np.where(left)[0]
        if not len(k):
            break
        v = sdf(np.stack([w[k], y[k], u[k]], 1))
        y[k] -= np.maximum(v * 0.95, 0.004)
        left[k[(v < tol) | (y[k] < end[k])]] = False
    return y


t0 = time.time()
# ------------------------------------------------------------------ how far the island's ground has to go down to stay under the rock
s = 0.2
ws, us = np.arange(LO[0] + 0.5, HI[0] - 0.5, s), np.arange(LO[2] + 0.5, HI[2] - 0.5, s)
XW, XU = [q.ravel() for q in np.meshgrid(ws, us)]
old = land(*world(XW, XU))
# the lowest place in every column where there is air under the old ground (the hollow behind the curtain has a roof)
low = np.full(len(XW), 1e3)
todo = np.arange(len(XW))
for y in np.arange(-1.4, 58.0, 0.2):
    todo = todo[(low[todo] > 1e2) & (old[todo] > y - 0.2)]
    v = shape(np.stack([XW[todo], np.full(len(todo), y), XU[todo]], 1), opened=True)
    low[todo[v < 1.0]] = y
low = low.reshape(len(us), len(ws))
cut, REACH = [], CELL * 1.45
cx, cz = world(np.array([LO[0], HI[0], LO[0], HI[0]]), np.array([LO[2], LO[2], HI[2], HI[2]]))
for j in range(int((cz.min() + HALF) / CELL), int((cz.max() + HALF) / CELL) + 1):
    for i in range(int((cx.min() + HALF) / CELL), int((cx.max() + HALF) / CELL) + 1):
        x, z = i * CELL - HALF - OX, j * CELL - HALF - OZ
        u, w = x * DX + z * DZ, x * TX + z * TZ
        # everything the triangles that meet in this point pass under
        a, b = np.searchsorted(ws, [w - REACH, w + REACH]); c, e = np.searchsorted(us, [u - REACH, u + REACH])
        m = low[c:e, a:b][np.hypot(*np.meshgrid(ws[a:b] - w, us[c:e] - u)) < REACH]
        if m.size and m.min() < 1e2 and LAND[j, i] > m.min() - 0.35:
            cut.append([int(j * N + i), round(float(m.min() - 0.35), 2)])
print(len(cut), 'cuts', f'{time.time() - t0:.0f} s', flush=True)
# ------------------------------------------------------------------ the net
D, org = field(sdf, LO, HI, STEP)
# the hollows cut into each other leave sills of stone thin as a shell hanging over the floors down here: away with them
for w in range(D.shape[0]):
    for u in range(max(0, int((-7.0 - org[2]) / STEP)), D.shape[2]):
        c = D[w, :int((5.6 - org[1]) / STEP), u]
        e = np.flatnonzero(np.diff((c < 0).astype(int)))
        for a, b in zip(e, e[1:]):
            if c[b] < 0 and (b - a) * STEP < 0.62 and D[w, b + 1, u] > 0:
                D[w, a + 1:b + 1, u] = 0.05
V, F = net(D, org, STEP)
print('net', len(V), 'points', len(F), 'quads', f'{time.time() - t0:.0f} s', flush=True)
WX, WZ = world(V[:, 0], V[:, 2])
LOWER = LAND.copy()
for k, y in cut:
    LOWER.flat[k] = y
hid = (V[:, 1] < land(WX, WZ, LOWER) - np.where(V[:, 2] > -5, 1.5, 0.7)) | (V[:, 1] < -2.0)      # (on the beach the pool and its run-off dig deeper still)
if 'why' in sys.argv:
    for y in range(-2, 60, 4):
        m = (V[:, 1] >= y) & (V[:, 1] < y + 4)
        print(y, m.sum(), hid[m].sum())
F = F[~hid[F].all(1)]
# only what hangs together with the falls: no crumbs in the air
used, back = np.unique(F, return_inverse=True)
V, F = V[used], back.reshape(-1, 4)
lab = np.arange(len(V))
while True:
    low = lab[F].min(1)
    new = lab.copy()
    np.minimum.at(new, F.ravel(), np.repeat(low, 4))
    new = new[new]
    if (new == lab).all():
        break
    lab = new
ids, count = np.unique(lab, return_counts=True)
if 'why' in sys.argv:
    for q in np.argsort(-count)[:12]:
        print(count[q], V[lab == ids[q]].min(0).round(1), V[lab == ids[q]].max(0).round(1))
rests = np.zeros(len(ids), bool)                                                    # (but a block that sits in the ground is no crumb)
np.logical_or.at(rests, np.searchsorted(ids, lab), V[:, 1] < land(*world(V[:, 0], V[:, 2]), LOWER) - 0.1)
F = F[np.isin(lab[F[:, 0]], ids[(count > 4000 * (0.13 / STEP) ** 2) | rests & (count > 40) & (count < 3000)])]
used, back = np.unique(F, return_inverse=True)
V, F = V[used], back.reshape(-1, 4)
n = grad(sdf, V, STEP * 0.7)
V = V - n * np.clip(sdf(V), -STEP * 0.5, STEP * 0.5)[:, None]
print('kept', len(F), 'quads', f'{time.time() - t0:.0f} s', flush=True)


def wetness(V):
    """How much of the falling water reaches a place: beside and under the falls, round the pools, down the walls behind."""
    w, y, u = V.T
    wet = np.zeros(len(V))
    for f, P in zip(FALLS, POOLS):
        spread = 1.2 + 0.32 * np.clip(f['y'] - y, 0, 20)
        a = np.abs(w - f['w']) / spread
        wet = np.maximum(wet, step(1.25, 0.45, a) * step(f['y'] + 0.7, f['y'] - 0.2, y) * step(P['y'] - 2.4, P['y'] - 1.6, y) * step(f['u'] - 6, f['u'] - 4, u))
        r = np.hypot((u - P['u']) / (P['ru'] + 1.8), (w - P['w']) / (P['rw'] + 1.8))
        wet = np.maximum(wet, step(1.25, 0.85, r) * step(P['y'] + 1.6, P['y'] + 0.3, y) * step(P['y'] - 3.4, P['y'] - 3, y))
    # the outside of the lowest basin only gets what the wind carries over
    C = POOLS[2]
    wet = wet * (1 - 0.72 * step(0.98, 1.2, np.hypot((u - C['u']) / C['ru'], (w - C['w']) / C['rw'])) * step(-3.5, 0.5, u) * step(6, 4, y))
    d, f, wd = along(PLAN['brook'], w, u)
    return np.maximum(wet, step(wd + 0.7, wd * 0.5, d) * step(f + 0.9, f + 0.2, y))


def body(tris):
    v, f = thin(V, F, tris)
    n = grad(sdf, v, STEP)
    occ = np.ones(len(v))
    for e, k in ((0.12, 0.28), (0.4, 0.36), (1.1, 0.36)):
        occ -= k * (1 - np.clip(sdf(v + n * e) / (0.8 * e), 0, 1))
    edge = np.clip(sdf(v - n * 0.2) / 0.16 + 1, 0, 1)
    c = (0.5 + 0.5 * np.clip(occ, 0, 1)) * (1 + 0.28 * edge)
    big, mid = fbm(v, 0.3, 3, 4.0), fbm(v * np.array([1, 0.16, 1]), 1.1, 3, 9.0)
    wet = np.clip(wetness(v) * (1 + 0.35 * big) + 0.0, 0, 1)
    tone = np.ones((len(v), 3)) * (1 + 0.12 * big)[:, None]
    tone = tone * (1 - wet[:, None]) + np.array([0.40, 0.43, 0.42]) * wet[:, None] * (1 + 0.75 * step(-4.6, -6.6, v[:, 2]) * step(8.5, 6.5, v[:, 1]))[:, None]      # (behind the curtain it is dim enough)
    # algae and moss run down in streaks where it stays damp without being washed
    damp = step(0.15, 0.55, wetness(v + np.array([0, 0.4, 0]) - n * 0.0) * 0.6 + 0.5 * mid + 0.18) * step(0.95, 0.5, wet) * step(1.2, 2.6, v[:, 1])
    tone = tone * (1 - 0.8 * damp[:, None]) + np.array([0.46, 0.66, 0.30]) * 0.8 * damp[:, None]
    # where the boobies sit the rock is limed white, and it has run down the front
    L = LEDGE
    r = np.hypot(v[:, 2] - L['u'], (v[:, 0] - L['w']) * 0.8)
    lime = step(3.4, 1.6, r) * step(L['y'] - 1.5, L['y'] - 0.1, v[:, 1]) * step(L['y'] + 1.0, L['y'] + 0.4, v[:, 1]) * step(-0.1, 0.35, mid + 0.3 * big) * 0.75
    tone = tone * (1 - lime[:, None]) + np.array([1.75, 1.7, 1.55]) * lime[:, None]
    col = np.clip(c[:, None] * tone * 0.72, 0, 1)
    mb = MB()
    x, z = world(v[:, 0], v[:, 2])
    mb.v = [tuple(a) for a in np.stack([x, v[:, 1], z], 1).tolist()]
    nx, nz = n[:, 2] * DX + n[:, 0] * TX, n[:, 2] * DZ + n[:, 0] * TZ
    mb.n = [tuple(a) for a in np.stack([nx, n[:, 1], nz], 1).tolist()]
    mb.c = [tuple(a) for a in col.tolist()]
    mb.uv = [(0.0, 0.0)] * len(v); mb.w = [(0.0, 0.0)] * len(v); mb.g = [(0.0, 0.0)] * len(v); mb.fix = [False] * len(v)
    mb.f = [tuple(a) for a in f[:, ::-1].tolist()]              # (the cliff's own axes are a mirror image of the island's)
    return mb


objs = []
for lod, tris in enumerate(TRIS):
    mb = body(tris)
    objs.append(mb.to_object(f'seaFall__rock-live-wet__lod{lod}'))
    print('lod', lod, mb.tris(), f'{time.time() - t0:.0f} s', flush=True)
export_glb(OUT, objs)

# ------------------------------------------------------------------ what the game needs to know of it
beds = {}
for P in POOLS:
    S, R = 0.3, 1.45
    nw, nu = int(2 * P['rw'] * R / S) + 1, int(2 * P['ru'] * R / S) + 1
    a, b = np.arange(nw) * S + P['w'] - P['rw'] * R, np.arange(nu) * S + P['u'] - P['ru'] * R
    X, Y = [q.ravel() for q in np.meshgrid(a, b)]
    y = sink(X, Y, np.full(len(X), P['y'] + 0.75), P['deep'] + 1.6)
    # the water that hangs together with the middle; what lies lower outside the rim is not part of it
    y = y.reshape(nu, nw)
    r = np.hypot((Y.reshape(nu, nw) - P['u']) / P['ru'], (X.reshape(nu, nw) - P['w']) / P['rw'])
    may, got = (y < P['y']) & (r < 1.3), np.zeros((nu, nw), bool)
    got[int(round((P['u'] - b[0]) / S)), int(round((P['w'] - a[0]) / S))] = True
    while True:
        more = got.copy()
        more[1:] |= got[:-1]; more[:-1] |= got[1:]; more[:, 1:] |= got[:, :-1]; more[:, :-1] |= got[:, 1:]
        more &= may
        if (more == got).all():
            break
        got = more
    y = np.where(got | (y >= P['y']), y, P['y'] + 0.75).ravel()
    print('pool', P['id'], got.sum() * S * S, 'm2')
    beds[P['id']] = {'w0': round(float(a[0]), 2), 'u0': round(float(b[0]), 2), 'step': S, 'nw': nw, 'nu': nu, 'y': [int(round(v * 100)) for v in y.tolist()]}


def bedline(line, over=1.2):
    """The rock under a stream, finely: u, w, height, width."""
    out = []
    for a, b in zip(line, line[1:]):
        k = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / 0.3))
        for q in range(k):
            out.append([a[i] + (b[i] - a[i]) * q / k for i in range(4)])
    out.append(list(line[-1]))
    o = np.array(out)
    y = sink(o[:, 1], o[:, 0], o[:, 2] + over, 3.0)
    return [[round(float(q[0]), 2), round(float(q[1]), 2), round(float(v), 2), round(float(q[3]), 2)] for q, v in zip(o, y)]


# damp places where ferns and moss find a hold: height, and how steep it is there
rng = np.random.default_rng(12)
k = rng.permutation(len(V))
v = V[k]
n = grad(sdf, v, STEP)
wet = wetness(v)
d, f, wd = along(PLAN['brook'], v[:, 0], v[:, 2])
pool = np.min([np.where(np.abs(v[:, 1] - P['y']) < 0.6, np.hypot((v[:, 2] - P['u']) / P['ru'], (v[:, 0] - P['w']) / P['rw']), 9) for P in POOLS], 0)
air = sdf(v + n * 0.5) > 0.3
ok = (n[:, 1] > 0.25) & air & (pool > 1.12) & (d > wd * 0.5 + 0.3) & (v[:, 1] > 2.4) & (along(PLAN['way'], v[:, 0], v[:, 2])[0] + 9 * (np.abs(along(PLAN['way'], v[:, 0], v[:, 2])[1] - v[:, 1]) > 2.5) > 1.7) \
    & (np.hypot(v[:, 2] - TOP['u'], v[:, 0] - TOP['w']) > TOP['r'] + 0.2) & (np.hypot(v[:, 2] - LEDGE['u'], v[:, 0] - LEDGE['w']) > LEDGE['r'] + 0.5) & (np.abs(v[:, 0] - PLAN['rope']['w']) > 1.3)
for F_ in FALLS:
    ok &= ~((np.abs(v[:, 0] - F_['w']) < F_['width'] * 0.75 + 0.05 * (F_['y'] - v[:, 1])) & (v[:, 1] < F_['y'] + 1) & (v[:, 1] > F_['y'] - 17) & (v[:, 2] > F_['u'] - 0.8) & (v[:, 2] < F_['u'] + 5))
ferns = []
for q in np.where(ok)[0]:
    if len(ferns) >= 220:
        break
    if any((v[q, 0] - a[0]) ** 2 + (v[q, 1] - a[1]) ** 2 + (v[q, 2] - a[2]) ** 2 < 0.85 ** 2 for a in ferns):
        continue
    if rng.uniform() > 0.12 + 0.88 * wet[q]:
        continue
    ferns.append([round(float(a), 2) for a in (*v[q], *n[q], wet[q])])
json.dump({'cut': cut, 'beds': beds, 'brook': bedline(PLAN['brook']), 'outlet': bedline(PLAN['outlet'][:4]), 'ferns': ferns},
          open(os.path.join(ROOT, 'src', 'world', 'seafall', 'shape.json') if len(sys.argv) < 2 else OUT.replace('.glb', '.json'), 'w'), separators=(',', ':'))
print('exported', os.path.getsize(OUT) // 1024, 'KB', len(cut), 'cuts', len(ferns), 'ferns', f'{time.time() - t0:.0f} s')
