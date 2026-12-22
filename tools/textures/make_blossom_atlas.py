"""Draws the twig cards of the flowering trees, bamboo and climbers of the western rainforest (src/world/West.ts).

3 x 3 cells, each a twig seen face-on that is attached at the bottom centre (7 hangs from the top instead):
  0 flame tree   1 golden trumpet tree   2 jacaranda
  3 pink blossom 4 feathery green leaves 5 bamboo leaves
  6 frangipani   7 hanging vine          8 bougainvillea
Everything is drawn here, nothing is photographed.
Writes public/textures/blossom.webp.

Run: python tools/textures/make_blossom_atlas.py [preview.jpg]     (needs numpy, pillow)
"""
import math
import os
import random
import sys

import numpy as np
from PIL import Image, ImageDraw

TEX = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/textures')
OUT_CELL = 682
CELL = 1024
rng = random.Random(11)


def flower(size, n, width, inner, outer, eye, notch=0.0, eye_r=0.16, streak=None, pointed=0.0):
    """A flower with n petals as an RGBA sprite: colour runs from `inner` to `outer`, petals overlap like a pinwheel."""
    s = size * 3
    yy, xx = np.mgrid[0:s, 0:s]
    x, y = (xx + 0.5) / s * 2 - 1, (yy + 0.5) / s * 2 - 1
    r, th = np.hypot(x, y), np.arctan2(y, x)
    a, col, best = np.zeros((s, s)), np.zeros((s, s, 3)), np.full((s, s), -1.0)
    for k in range(n):
        d = (th - k * math.tau / n + math.pi) % math.tau - math.pi
        u, v = r * np.cos(d), r * np.sin(d)                              # along and across the petal
        w = width * np.sin(np.clip(u, 0, 1) ** (0.75 + pointed) * math.pi) ** (0.55 + pointed) + 0.02
        end = 0.97 - notch * np.exp(-(v / 0.09) ** 2)
        inside = (u > 0.02) & (u < end) & (np.abs(v) < w)
        lift = 1 - (v / w - 0.35) ** 2                                   # one side of a petal lies over the next
        top = inside & (lift > best)
        shade = 0.72 + 0.3 * np.clip(u, 0, 1) - 0.16 * (v / w) ** 2 + 0.05 * np.sin(v / w * 14) * (u > 0.2)
        c = np.array(inner)[None, None] * (1 - np.clip(u * 1.25, 0, 1))[..., None] + np.array(outer)[None, None] * np.clip(u * 1.25, 0, 1)[..., None]
        if streak is not None and k == 0:
            c = c * 0.35 + np.array(streak)[None, None] * 0.65
        col[top] = (c * shade[..., None])[top]
        best[top] = lift[top]; a[inside] = 255
    core = r < eye_r
    col[core] = (np.array(eye)[None, None] * (1.05 - r / eye_r * 0.35)[..., None])[core]; a[core] = 255
    im = Image.fromarray(np.dstack([np.clip(col, 0, 255), a]).astype(np.uint8), 'RGBA')
    return im.resize((size, size), Image.LANCZOS)


def lum(im, f, tint=(1, 1, 1)):
    a = np.asarray(im).astype(np.float32).copy()
    a[..., :3] = np.clip(a[..., :3] * f * np.array(tint), 0, 255)
    return Image.fromarray(a.astype(np.uint8), 'RGBA')


def stamp(im, sprite, x, y, size, ang, tilt=1.0):
    s = sprite.resize((max(3, int(size)), max(3, int(size * tilt))), Image.LANCZOS).rotate(ang, expand=True, resample=Image.BICUBIC)
    im.paste(s, (int(x - s.width / 2), int(y - s.height / 2)), s)


def twig(im, pts, w0, w1, col):
    d = ImageDraw.Draw(im)
    for k in range(len(pts) - 1):
        t = k / max(1, len(pts) - 1)
        w = w0 + (w1 - w0) * t
        d.line([pts[k], pts[k + 1]], fill=tuple(int(c * (0.85 + 0.2 * t)) for c in col) + (255,), width=max(2, int(w)))
        d.ellipse([pts[k][0] - w / 2, pts[k][1] - w / 2, pts[k][0] + w / 2, pts[k][1] + w / 2], fill=tuple(int(c * 0.9) for c in col) + (255,))


def curve(x, y, ang, length, bend, step=14):
    """Points of a stem from (x, y); ang 0 = up, positive to the right."""
    pts, n = [(x, y)], max(2, int(length / step))
    for k in range(n):
        ang += bend / n + rng.uniform(-0.03, 0.03)
        x += math.sin(ang) * step; y -= math.cos(ang) * step
        pts.append((x, y))
    return pts


def blade(im, x, y, ang, length, width, col, tip=(1, 1, 1), mid=True):
    """A narrow leaf from its stalk end, with a lighter half and a midrib."""
    ux, uy = math.sin(ang), -math.cos(ang); vx, vy = -uy, ux
    prof = [0.0, 0.62, 1.0, 0.86, 0.55, 0.0]; ts = [0.0, 0.14, 0.36, 0.6, 0.82, 1.0]
    d = ImageDraw.Draw(im)
    for side, f in ((1, 1.0), (-1, 0.8)):
        poly = [(x + ux * length * t + vx * side * width * p, y + uy * length * t + vy * side * width * p) for t, p in zip(ts, prof)]
        d.polygon(poly + [(x, y)], fill=tuple(int(min(255, c * f * q)) for c, q in zip(col, tip)) + (255,))
    if mid:
        d.line([(x, y), (x + ux * length * 0.9, y + uy * length * 0.9)], fill=tuple(int(min(255, c * 1.25)) for c in col) + (255,), width=2)


def feather(im, x, y, ang, length, col, pinnae=11, leaflets=13, bend=0.3):
    """A twice-divided leaf, as flame trees and jacarandas have them."""
    pts = curve(x, y, ang, length, bend, 8)
    for k in range(pinnae):
        t = (k + 1.2) / (pinnae + 0.6)
        i = min(len(pts) - 2, int(t * (len(pts) - 1)))
        px, py = pts[i]; a = math.atan2(pts[i + 1][0] - px, -(pts[i + 1][1] - py))
        L = length * 0.36 * math.sin(math.pi * min(1, 0.2 + 0.78 * t)) ** 0.8
        for side in (-1, 1):
            b = a + side * (1.15 - 0.45 * t)
            ex, ey = px + math.sin(b) * L, py - math.cos(b) * L
            f = rng.uniform(0.78, 1.12)
            c = tuple(v * f for v in col)
            ImageDraw.Draw(im).line([(px, py), (ex, ey)], fill=tuple(int(v * 0.9) for v in c) + (255,), width=3)
            for m in range(leaflets):
                q = (m + 0.6) / leaflets
                lx, ly = px + (ex - px) * q, py + (ey - py) * q
                for s2 in (-1, 1):
                    blade(im, lx, ly, b + s2 * 1.05, L * 0.17 * (1.15 - 0.5 * q), 4.6, c, mid=False)
    twig(im, pts, 6, 3, (112, 128, 58))


def new():
    return Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0))


ROOT = (CELL / 2, CELL - 30)
BARKC = (104, 86, 66)


def fan(im, n, spread, lo, hi, bend=0.15, w=13, col=BARKC):
    out = []
    for i in range(n):
        a = (i - (n - 1) / 2) / max(1, n - 1) * spread + rng.uniform(-0.07, 0.07)
        p = curve(*ROOT, a, CELL * rng.uniform(lo, hi) * (1 - 0.16 * abs(a)), bend * (1 if a > 0 else -1))
        twig(im, p, w, 5, col); out.append(p)
    return out


def clusters(im, centres, make, per, radius, size, tilt=(0.6, 1.0), cone=0.0):
    """Balls (or, with `cone`, upright panicles) of flowers; the ones at the back are painted first and darker."""
    jobs = []
    for ci, (cx, cy, k) in enumerate(centres):
        for _ in range(int(per * k)):
            r, a = radius * k * math.sqrt(rng.random()), rng.uniform(0, math.tau)
            x, y = r * math.cos(a), r * math.sin(a) * 0.88
            if cone:
                q = rng.random(); x *= 1 - q * 0.8; y = y * 0.5 - q * radius * cone * k
            jobs.append((ci * 0.06 + rng.random() - y / radius * 0.1, cx + x, cy + y, 0.98 - 0.22 * (y / radius) - 0.12 * r / radius))
    jobs.sort()
    for i, (_, x, y, light) in enumerate(jobs):
        d = i / len(jobs)
        stamp(im, lum(make[rng.randrange(len(make))], (0.84 + 0.26 * d) * light), x, y, size * rng.uniform(0.8, 1.15), rng.uniform(0, 360), rng.uniform(*tilt))


def along(stems, lo, k=(0.8, 1.15), tips=True, step=0.2):
    c = []
    for p in stems:
        t = lo
        while t < 1:
            q = p[min(len(p) - 1, int(t * len(p)))]
            c.append((q[0] + rng.uniform(-34, 34), q[1] + rng.uniform(-20, 20), rng.uniform(*k))); t += step * rng.uniform(0.8, 1.3)
        if tips:
            c.append((p[-1][0], p[-1][1], rng.uniform(*k)))
    return sorted(c, key=lambda v: v[1])


def broad(im, x, y, ang, length, width, col):
    """A broad leaf with side veins."""
    s = 3
    w, h = int(width * 2 * s), int(length * s)
    yy, xx = np.mgrid[0:h, 0:w]
    t, v = 1 - (yy + 0.5) / h, (xx + 0.5) / w * 2 - 1
    prof = np.sin(np.clip(t, 0, 1) ** 0.8 * math.pi) ** 0.75
    a = np.abs(v) < prof
    vein = np.abs(((t * 9 - np.abs(v) * 2.2) % 1) - 0.5) < 0.07
    f = 0.86 + 0.22 * (v > 0) - 0.18 * (np.abs(v) / np.maximum(prof, 0.05)) ** 3 + 0.16 * vein + 0.35 * (np.abs(v) < 0.045)
    c = np.array(col)[None, None] * f[..., None]
    leaf = Image.fromarray(np.dstack([np.clip(c, 0, 255), a * 255]).astype(np.uint8), 'RGBA')
    pad = Image.new('RGBA', (w, h * 2), (0, 0, 0, 0)); pad.paste(leaf, (0, 0))
    pad = pad.resize((max(2, w // s), max(2, h * 2 // s)), Image.LANCZOS).rotate(-math.degrees(ang), expand=True, resample=Image.BICUBIC)
    im.paste(pad, (int(x - pad.width / 2), int(y - pad.height / 2)), pad)


def green(base, lo=0.72, hi=1.12):
    f = rng.uniform(lo, hi)
    return tuple(v * f for v in base)


def cell_flame():
    im = new(); st = fan(im, 5, 1.42, 0.56, 0.72)
    for p in st:
        for t in (0.4, 0.62, 0.8):
            q = p[int(t * (len(p) - 1))]; feather(im, *q, rng.uniform(-1.6, 1.6), rng.uniform(200, 270), green((92, 140, 48)), 9, 10)
    reds = [flower(110, 5, 0.33, (255, 150, 60), c, (255, 214, 120), streak=(255, 224, 170), eye_r=0.1) for c in ((255, 62, 26), (255, 92, 34), (238, 40, 26))]
    clusters(im, along(st, 0.42, step=0.22), reds, 11, 88, 82)
    return lum(im, 1.1)


def cell_gold():
    im = new(); st = fan(im, 6, 1.42, 0.52, 0.76)
    g = [flower(100, 5, 0.36, (255, 198, 30), c, (232, 140, 24), notch=0.12) for c in ((255, 224, 40), (255, 236, 84), (255, 212, 24))]
    clusters(im, along(st, 0.34, step=0.19), g, 17, 80, 62)
    return lum(im, 1.12)


def cell_jacaranda():
    im = new(); st = fan(im, 6, 1.36, 0.46, 0.66)
    for p in st:
        for t in (0.45, 0.75):
            q = p[int(t * (len(p) - 1))]; feather(im, *q, rng.uniform(-1.7, 1.7), rng.uniform(150, 220), green((104, 142, 74)), 8, 9)
    v = [flower(90, 5, 0.34, (206, 196, 250), c, (236, 232, 255), eye_r=0.12) for c in ((134, 104, 226), (156, 124, 240), (112, 84, 204))]
    clusters(im, along(st, 0.42, step=0.24), v, 24, 62, 50, cone=1.9)
    return im


def cell_pink():
    im = new(); st = fan(im, 7, 1.45, 0.52, 0.8, w=10, col=(88, 66, 58))
    for p in st:
        for t in (0.5, 0.7, 0.9):
            q = p[int(t * (len(p) - 1))]; broad(im, *q, rng.uniform(-1.3, 1.3), rng.uniform(70, 100), 17, green((150, 128, 66)))
    k = [flower(100, 5, 0.38, (240, 120, 160), c, (250, 226, 150), notch=0.16, eye_r=0.1) for c in ((255, 190, 212), (252, 168, 198), (255, 214, 228))]
    clusters(im, along(st, 0.26, step=0.14, k=(0.7, 1.1)), k, 9, 62, 58)
    return im


def cell_feather():
    im = new()
    for i in range(9):
        a = (i - 4) / 4 * 0.95
        feather(im, *ROOT, a + rng.uniform(-0.08, 0.08), CELL * rng.uniform(0.5, 0.68) * (1 - 0.3 * abs(a)), green((86, 142, 52)), 13, 15, bend=0.5 * (1 if a > 0 else -1))
    return im


def cell_bamboo():
    im = new(); st = fan(im, 6, 1.1, 0.46, 0.72, bend=0.6, w=7, col=(150, 160, 78))
    jobs = []
    for p in st:
        for i in range(8, len(p), 5):
            a = math.atan2(p[i][0] - p[i - 1][0], -(p[i][1] - p[i - 1][1]))
            for m in range(rng.choice((3, 4, 5))):
                jobs.append((rng.random(), p[i], a + rng.uniform(-1.5, 1.5) + (0.35 if a > 0 else -0.35)))
    jobs.sort(key=lambda j: j[0])
    for d, q, a in jobs:
        # the tips hang
        a2 = a + 0.35 * (1 if a > 0 else -1)
        blade(im, *q, a2, rng.uniform(120, 190), rng.uniform(9, 13), green((118, 162, 56), 0.66 + 0.3 * d, 0.86 + 0.34 * d))
    return im


def cell_frangipani():
    im = new(); st = fan(im, 6, 1.35, 0.26, 0.62, w=20, col=(132, 126, 112))
    for p in st:
        for m in range(11):
            broad(im, *p[-1], rng.uniform(-2.3, 2.3), rng.uniform(170, 250), rng.uniform(32, 42), green((72, 128, 52)))
    w = [flower(130, 5, 0.4, (255, 196, 40), c, (250, 170, 30), eye_r=0.06) for c in ((255, 252, 244), (255, 244, 236), (255, 236, 226))]
    clusters(im, [(p[-1][0], p[-1][1] - 20, 1) for p in st], w, 12, 105, 100)
    return im


def cell_vine():
    im = new()
    for i in range(9):
        x = CELL * (0.1 + 0.8 * (i + rng.uniform(0.2, 0.8)) / 9)
        L = CELL * rng.uniform(0.55, 0.96)
        p = curve(x, 4, math.pi + rng.uniform(-0.05, 0.05), L, rng.uniform(-0.12, 0.12))
        twig(im, p, 7, 3, (96, 92, 52))
        for k in range(3, len(p), 2):
            if rng.random() < 0.88:
                broad(im, *p[k], math.pi + rng.choice((-1, 1)) * rng.uniform(0.3, 1.2), rng.uniform(52, 84), rng.uniform(19, 27), green((92, 148, 54), 0.66, 1.2))
    return im


def cell_bougainvillea():
    im = new(); st = fan(im, 7, 1.35, 0.5, 0.8, bend=0.4, w=8, col=(110, 88, 60))
    for p in st:
        for k in range(8, len(p), 5):
            broad(im, *p[k], rng.uniform(-2, 2), rng.uniform(56, 84), rng.uniform(17, 24), green((84, 138, 58)))
    m = [flower(100, 3, 0.46, (236, 70, 150), c, (255, 246, 214), eye_r=0.07, pointed=0.12) for c in ((226, 36, 132), (240, 62, 150), (204, 26, 124))]
    clusters(im, along(st, 0.24, step=0.13, k=(0.7, 1.1)), m, 9, 66, 62)
    return im


def main():
    cells = [cell_flame(), cell_gold(), cell_jacaranda(), cell_pink(), cell_feather(), cell_bamboo(), cell_frangipani(), cell_vine(), cell_bougainvillea()]
    atlas = Image.new('RGBA', (2048, 2048), (0, 0, 0, 0))
    for i, c in enumerate(cells):
        a = np.asarray(c).astype(np.float32).copy()
        a[:6, :, 3] = 0 if i != 7 else a[:6, :, 3]; a[-6:, :, 3] = 0; a[:, :6, 3] = 0; a[:, -6:, 3] = 0       # nothing reaches into the neighbouring cell
        c = Image.fromarray(a.astype(np.uint8), 'RGBA').resize((OUT_CELL, OUT_CELL), Image.LANCZOS)
        atlas.paste(c, ((i % 3) * OUT_CELL, (i // 3) * OUT_CELL))
    # colour bleeds into the transparent texels, so mip-mapping does not pull in dark fringes
    a = np.asarray(atlas).astype(np.float32)
    rgb, alpha = a[..., :3] * (a[..., 3:] > 40), (a[..., 3] > 40).astype(np.float32)
    fill, weight = rgb.copy(), alpha.copy()
    for r in (1, 2, 4, 8, 16, 32, 64):
        f2, w2 = fill * weight[..., None], weight
        for ax in (0, 1):
            f2 = f2 + np.roll(f2, r, ax) + np.roll(f2, -r, ax); w2 = w2 + np.roll(w2, r, ax) + np.roll(w2, -r, ax)
        hole = (weight == 0) & (w2 > 0)
        fill[hole] = (f2 / np.maximum(w2, 1e-6)[..., None])[hole]; weight[hole] = 1
    out = np.dstack([np.clip(fill, 0, 255), a[..., 3]]).astype(np.uint8)
    path = os.path.join(TEX, 'blossom.webp')
    Image.fromarray(out, 'RGBA').save(path, quality=78, method=6, exact=True)
    print('wrote blossom.webp', os.path.getsize(path) // 1024, 'KB')
    if len(sys.argv) > 1:
        bg = Image.new('RGBA', atlas.size, (128, 140, 150, 255)); bg.alpha_composite(atlas); bg.convert('RGB').resize((1100, 1100)).save(sys.argv[1])


main()
