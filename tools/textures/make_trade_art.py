"""Paints public/textures/art.webp: the pictures on the furniture that the merchant's boat brings
(tools/blender/trade_items.py): the map on the globe, the landscape on the folding screen, the blue and white of the vase,
the label of the record, the cloth on the tea table and the cane of the rocking chair.

Run:  python tools/textures/make_trade_art.py [ne_110m_land.geojson]
The coastlines are Natural Earth's (public domain), https://github.com/nvkelso/natural-earth-vector.
Where each picture lies is ART in tools/blender/trade_items.py, in pixels of the 1024 sheet from its upper left corner.
"""
import json
import math
import os
import random
import sys

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
K = 4                                                    # everything is drawn four times as large
sheet = Image.new('RGB', (1024, 1024), '#d8c8a0')


def noise(w, h, cell, seed, octaves=4, wrap=True):
    """Soft noise in 0..1; it closes on itself from left to right."""
    rng = np.random.default_rng(seed)
    out, amp, total = np.zeros((h, w), np.float32), 1.0, 0.0
    for o in range(octaves):
        c = max(2, cell >> o)
        nx, ny = max(1, round(w / c)), max(1, round(h / c)) + 1
        g = rng.random((ny + 1, nx)).astype(np.float32)
        x, y = np.arange(w) * nx / w, np.arange(h) * (ny - 1) / h
        x0, y0 = x.astype(int), y.astype(int)
        fx, fy = x - x0, y - y0
        fx, fy = fx * fx * (3 - 2 * fx), (fy * fy * (3 - 2 * fy))[:, None]
        a, b = g[y0][:, x0 % nx], g[y0][:, (x0 + 1) % nx]
        c0, c1 = g[y0 + 1][:, x0 % nx], g[y0 + 1][:, (x0 + 1) % nx]
        out += amp * ((a * (1 - fx) + b * fx) * (1 - fy) + (c0 * (1 - fx) + c1 * fx) * fy)
        total += amp
        amp *= 0.5
    return out / total


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)


def lay(img, box):
    x, y, w, h = box
    sheet.paste(img.resize((w, h), Image.LANCZOS), (x, y))


# ------------------------------------------------------------------ globe
def globe(path, box):
    w, h = box[2] * K // 2, box[3] * K // 2
    land = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(land)
    for f in json.load(open(path))['features']:
        g = f['geometry']
        for poly in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']):
            for i, ring in enumerate(poly):
                d.polygon([((x + 180) / 360 * w, (90 - y) / 180 * h) for x, y in ring], fill=0 if i else 255)
    L = np.asarray(land.filter(ImageFilter.GaussianBlur(1.2)), np.float32)[..., None] / 255
    shelf = np.asarray(land.filter(ImageFilter.GaussianBlur(14)), np.float32)[..., None] / 255
    n1, n2 = noise(w, h, 160, 3)[..., None], noise(w, h, 40, 5)[..., None]
    lat = np.abs(np.linspace(90, -90, h, dtype=np.float32))[:, None, None]
    sea = rgb('#2f6a7c') * (1 - shelf) + rgb('#78aaa2') * shelf
    sea = sea * (0.9 + 0.2 * n1)
    warm = np.clip(1 - np.abs(lat - 24) / 14, 0, 1) * np.clip(n1 * 2.4 - 0.7, 0, 1)
    ground = rgb('#8f9a5a') * (1 - warm) + rgb('#d2ab66') * warm
    ground = ground * (1 - 0.45 * np.clip(n2 * 2.6 - 1.2, 0, 1)) + rgb('#a5794a') * 0.45 * np.clip(n2 * 2.6 - 1.2, 0, 1)
    cold = np.clip((lat - 58) / 12, 0, 1)
    ground = ground * (1 - cold) + rgb('#efece0') * cold
    img = sea * (1 - L) + ground * L
    coast = np.clip(1 - np.abs(L - 0.5) * 2.4, 0, 1)
    img = img * (1 - 0.75 * coast) + rgb('#4a3422') * 0.75 * coast
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    lines = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(lines)
    for a in range(0, 360, 15):
        d.line([(a / 360 * w, h * 0.06), (a / 360 * w, h * 0.94)], fill=70, width=2)
    for a in range(15, 180, 15):
        d.line([(0, a / 180 * h), (w, a / 180 * h)], fill=170 if a == 90 else 70, width=4 if a == 90 else 2)
    for x, y, r in ((0.095, 0.62, 40), (0.385, 0.66, 34), (0.70, 0.62, 34)):       # wind roses out at sea
        x, y = x * w, y * h
        d.ellipse([x - r * 0.62, y - r * 0.62, x + r * 0.62, y + r * 0.62], outline=220, width=2)
        for k in range(16):
            a, q = k * math.tau / 16, r if k % 4 == 0 else r * 0.7 if k % 2 == 0 else r * 0.45
            d.polygon([(x + math.sin(a) * q, y - math.cos(a) * q), (x + math.sin(a + 0.35) * r * 0.16, y - math.cos(a + 0.35) * r * 0.16), (x + math.sin(a - 0.35) * r * 0.16, y - math.cos(a - 0.35) * r * 0.16)], fill=230)
    im.paste(Image.new('RGB', (w, h), '#ecdcae'), (0, 0), lines)
    lay(im, box)


# ------------------------------------------------------------------ screen: hills, water and pines in washes of green
def landscape(box):
    w, h = box[2] * K // 2, box[3] * K // 2
    yy = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
    paper = noise(w, h, 14, 8, 3)[..., None]
    img = (rgb('#eee3c8') * (1 - yy) + rgb('#e6d9b6') * yy) * (0.955 + 0.09 * paper) * np.ones((h, w, 1), np.float32)
    wash = noise(w, h, 300, 21)[..., None]
    img = img * (1 - 0.18 * wash * (1 - yy)) + rgb('#c9b98d') * 0.18 * wash * (1 - yy)
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    sun = Image.new('L', (w, h), 0)
    ImageDraw.Draw(sun).ellipse([w * 0.665, h * 0.12, w * 0.665 + h * 0.17, h * 0.29], fill=235)
    im.paste(Image.new('RGB', (w, h), '#c23f2b'), (0, 0), sun.filter(ImageFilter.GaussianBlur(2)))
    a = np.asarray(im, np.float32).copy()
    xs = np.arange(w)
    Y = np.arange(h, dtype=np.float32)[:, None]

    def ridge(base, rise, cell, seed, sharp=1.6):
        n = noise(w, 2, cell, seed, 6)[0]
        n = np.clip((n - n.min()) / (n.max() - n.min()), 0, 1) ** sharp
        return (base - rise * n) * h
    tops = []
    for base, rise, cell, seed, col, dark, fade in ((0.60, 0.36, 430, 31, '#a9bba9', '#7f9a8c', 0.34), (0.70, 0.40, 520, 37, '#7ea392', '#4d7b6d', 0.36), (0.80, 0.30, 380, 44, '#54897a', '#24564c', 0.34)):
        top = ridge(base, rise, cell, seed)
        tops.append(top)
        inside = np.clip((Y - top) / 2.0, 0, 1)
        deep = np.clip((Y - top) / (fade * h), 0, 1)                     # the wash thins out downwards into mist
        fold = noise(w, h, 90, seed + 1, 5)
        tex = np.clip(1.25 - np.abs(np.sin((fold * 7 + (Y - top) / h * 5) * 3.1)) * 1.6, 0, 1)       # ink along the folds of the rock
        body = rgb(col)[None, None] * (1 - tex[..., None] * 0.55) + rgb(dark)[None, None] * tex[..., None] * 0.55
        edge = np.exp(-np.clip(Y - top, 0, None) / 9)[..., None]
        body = body * (1 - 0.6 * edge) + rgb(dark) * 0.6 * edge
        k = (inside * (1 - deep) ** 1.15)[..., None] * 0.95
        a = a * (1 - k) + body * k
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    rng = random.Random(3)
    for _ in range(150):                                                 # water: short strokes that thin out into the distance
        y = 0.80 + 0.19 * rng.random() ** 0.8
        x, l = rng.random() * w, (12 + 90 * (y - 0.78) / 0.2) * rng.uniform(0.6, 1.5)
        pts = [(x + l * t / 6, y * h + math.sin(t * 1.3 + x) * 1.6) for t in range(7)]
        d.line(pts, fill=rng.choice(['#8fb0a8', '#a9c0b2', '#6f9990']), width=rng.choice([1, 2, 2]))

    def pine(x, y, s):
        for q in range(3):
            d.line([(x + q, y), (x + s * 0.05 + q, y - s * 0.4), (x - s * 0.06 + q, y - s * 0.7), (x + s * 0.04, y - s)], fill='#3a2c24', width=max(2, int(s * 0.035)))
        for t, r in ((0.98, 0.2), (0.82, 0.3), (0.62, 0.36), (0.45, 0.26)):
            for sg in (-1, 1):
                cx, cy = x + sg * r * s * rng.uniform(0.4, 0.75), y - s * t + rng.uniform(-3, 3)
                d.line([(x, y - s * t + s * 0.05), (cx, cy)], fill='#3a2c24', width=max(1, int(s * 0.02)))
                for _ in range(26):
                    b = rng.uniform(-math.pi, 0)
                    px = cx + rng.gauss(0, r * s * 0.32)
                    d.line([(px, cy), (px + math.cos(b) * s * 0.055, cy + math.sin(b) * s * 0.06)], fill=rng.choice(['#1f4a3f', '#2b5d4e', '#163a33']), width=2)

    def bank(x0, y0, t):
        return y0 - 0.04 + 0.125 * (t if x0 == 0 else 1 - t) ** 2.6
    for x0, x1, y0 in ((0.0, 0.2, 0.93), (0.76, 1.0, 0.95)):                # the near bank with its pines
        pts = [(x0 * w, h)] + [(w * (x0 + (x1 - x0) * t / 14), h * bank(x0, y0, t / 14) + 3 * math.sin(t * 2.1)) for t in range(15)] + [(x1 * w, h)]
        d.polygon(pts, fill='#3e6a5b')
        for _ in range(130):
            t = rng.random()
            px, py = w * (x0 + (x1 - x0) * t), h * bank(x0, y0, t) + rng.random() * 26
            d.line([(px, py), (px + rng.uniform(-3, 3), py - rng.uniform(5, 13))], fill=rng.choice(['#27503f', '#5c8a70', '#1f4438']), width=2)
    for x, y, s in ((0.05, 0.895, 235), (0.105, 0.9, 165), (0.87, 0.915, 250), (0.93, 0.915, 180), (0.832, 0.945, 120)):
        pine(x * w, y * h, s)
    # a pavilion on the second ridge
    x = int(w * 0.40); y = float(tops[2][x]) + 6
    for k in range(3):
        s = 40 - 9 * k
        d.rectangle([x - s * 0.55, y - 22, x + s * 0.55, y], fill='#b5533a'); d.rectangle([x - s * 0.2, y - 18, x + s * 0.2, y], fill='#f0ddae')
        y -= 22
        d.polygon([(x - s, y + 5), (x - s * 0.55, y - 9), (x + s * 0.55, y - 9), (x + s, y + 5), (x, y + 1)], fill='#2f3b3a')
        y -= 8
    d.line([(x, y), (x, y - 16)], fill='#2f3b3a', width=3)
    for bx, by, s in ((0.30, 0.865, 1.0), (0.56, 0.90, 1.5), (0.645, 0.835, 0.7)):   # junks with ribbed sails
        x, y, s = bx * w, by * h, s * 34
        d.polygon([(x - s * 1.1, y - s * 0.18), (x - s * 0.8, y + s * 0.12), (x + s * 0.75, y + s * 0.12), (x + s * 1.2, y - s * 0.26), (x + s * 0.7, y - s * 0.1), (x - s * 0.7, y - s * 0.1)], fill='#3a291f')
        for mx, hh, ww in ((-0.1, 1.75, 0.62), (0.62, 1.2, 0.4)):
            sail = [(x + s * mx, y - s * 0.15), (x + s * (mx - 0.05), y - s * hh), (x + s * (mx + ww * 0.75), y - s * (hh - 0.22)), (x + s * (mx + ww), y - s * 0.6), (x + s * (mx + ww * 0.86), y - s * 0.17)]
            d.polygon(sail, fill='#b84d33')
            for k in range(1, 5):
                t = k / 5
                d.line([(x + s * (mx - 0.05 * t), y - s * (0.15 + (hh - 0.15) * t)), (x + s * (mx + ww * (0.97 - 0.15 * t)), y - s * (0.17 + (hh - 0.42) * t))], fill='#7c2d1e', width=2)
        for k in range(4):
            d.line([(x - s * rng.uniform(0.3, 1.0), y + s * (0.22 + 0.09 * k)), (x + s * rng.uniform(0.2, 0.9), y + s * (0.22 + 0.09 * k))], fill='#8a9f92', width=2)
    for k in range(9):                                                   # cranes crossing before the sun
        x, y, s = w * (0.50 + 0.021 * k), h * (0.27 - 0.012 * k + 0.02 * (k % 2)), 15 - 0.6 * k
        d.line([(x - s, y - s * 0.5), (x - s * 0.35, y - s * 0.55), (x, y), (x + s * 0.4, y - s * 0.6), (x + s, y - s * 0.35)], fill='#33302b', width=3)
    d.rectangle([w * 0.955, h * 0.08, w * 0.955 + 26, h * 0.08 + 34], fill='#b8382a'); d.rectangle([w * 0.955 + 6, h * 0.08 + 6, w * 0.955 + 20, h * 0.08 + 28], outline='#f0e0c0', width=3); d.line([(w * 0.955 + 13, h * 0.08 + 6), (w * 0.955 + 13, h * 0.08 + 28)], fill='#f0e0c0', width=2)
    lay(im, box)


# ------------------------------------------------------------------ vase: half way round, foot below
def vase(box):
    w, h = box[2] * K, box[3] * K
    im = Image.new('RGB', (w, h), '#f1f4f3')
    deep, mid_, pale = '#17398c', '#4a6fbe', '#a9bfe4'
    big = Image.new('RGB', (w * 3, h), '#f1f4f3')                          # drawn three times over so that it closes
    d = ImageDraw.Draw(big)
    Y = lambda v: h * (1 - v)

    def leaf(x, y, a, l, b, fill=deep, vein='#f1f4f3'):
        """A pointed leaf from (x, y) in the direction a, with a pale vein."""
        pts = []
        for sg in (1, -1):
            r = range(0, 11) if sg > 0 else range(10, -1, -1)
            for k in r:
                t = k / 10
                q = sg * b * math.sin(math.pi * t ** 0.8)
                bend = a + 0.5 * t
                pts.append((x + math.cos(bend) * l * t - math.sin(bend) * q, y + math.sin(bend) * l * t + math.cos(bend) * q))
        d.polygon(pts, fill=fill)
        d.line([(x + math.cos(a + 0.5 * t) * l * t, y + math.sin(a + 0.5 * t) * l * t) for t in (0.1, 0.35, 0.6, 0.85)], fill=vein, width=3)

    def scroll(x, y, r, turn, sg, width=9):
        """A tendril that rolls up."""
        pts = []
        for k in range(40):
            t = k / 39
            a, q = turn + sg * t * 7.2, r * (1 - t) ** 0.9
            pts.append((x + math.cos(a) * q, y + math.sin(a) * q))
        d.line(pts, fill=deep, width=width, joint='curve')
        d.ellipse([pts[-1][0] - 9, pts[-1][1] - 9, pts[-1][0] + 9, pts[-1][1] + 9], fill=deep)

    def peony(x, y, r):
        for ring, n, q, col, edge in ((1.0, 9, 0.44, pale, deep), (0.72, 8, 0.36, mid_, deep), (0.44, 6, 0.27, pale, deep)):
            for k in range(n):
                a = k * math.tau / n + ring * 2
                cx, cy, e = x + math.cos(a) * r * ring * 0.62, y + math.sin(a) * r * ring * 0.62, r * q
                pts = []
                for m in range(25):
                    b = m * math.tau / 24
                    f = 1 + 0.09 * math.cos(3 * (b - a)) * (math.cos(b - a) > 0)
                    pts.append((cx + math.cos(b) * e * f, cy + math.sin(b) * e * f))
                d.polygon(pts, fill=col)
                d.line(pts, fill=edge, width=7, joint='curve')
                for s in (-0.35, 0, 0.35):                                # strokes along the petal
                    d.line([(cx + math.cos(a + s) * e * 0.1, cy + math.sin(a + s) * e * 0.1), (cx + math.cos(a + s * 0.7) * e * 0.7, cy + math.sin(a + s * 0.7) * e * 0.7)], fill=mid_ if col == pale else pale, width=4)
        d.ellipse([x - r * 0.2, y - r * 0.2, x + r * 0.2, y + r * 0.2], fill=deep)
        for k in range(8):
            a = k * math.tau / 8
            d.ellipse([x + math.cos(a) * r * 0.12 - 6, y + math.sin(a) * r * 0.12 - 6, x + math.cos(a) * r * 0.12 + 6, y + math.sin(a) * r * 0.12 + 6], fill='#f1f4f3')
    for rep in range(3):
        o = rep * w
        # the big band: two peonies in each half, one high and one low, on a running stem
        stem = [(o + w * t / 60, Y(0.375 + 0.085 * math.sin(math.tau * t / 60 + 0.9))) for t in range(61)]
        d.line(stem, fill=deep, width=13, joint='curve')
        for fx, fy, sg in ((0.25, 0.43, 1), (0.75, 0.315, -1)):
            x, y = o + w * fx, Y(fy)
            for k in range(9):
                a = k * math.tau / 9 + 0.2
                leaf(x + math.cos(a) * w * 0.135, y + math.sin(a) * w * 0.135, a - 0.3, w * 0.13, w * 0.03, deep if k % 2 else mid_)
            peony(x, y, w * 0.155)
        for fx, fv, r, t, sg in ((0.02, 0.50, 0.062, 1.2, 1), (0.52, 0.53, 0.058, 2.2, -1), (0.46, 0.235, 0.062, 4.2, 1), (0.98, 0.225, 0.055, 5.4, -1), (0.5, 0.40, 0.045, 0.4, 1), (0.0, 0.345, 0.05, 3.4, -1)):
            scroll(o + w * fx, Y(fv), w * r, t, sg)
            leaf(o + w * fx + w * 0.03 * sg, Y(fv) + w * 0.05, 0.9 * sg, w * 0.085, w * 0.02, mid_)
            leaf(o + w * fx - w * 0.045 * sg, Y(fv) - w * 0.03, 3.6 * sg, w * 0.085, w * 0.02, deep)
        # foot: upright lotus panels
        for k in range(8):
            x, q = o + w * (k + 0.5) / 8, w / 16 - 6
            for s, col in ((1.0, deep), (0.8, '#f1f4f3'), (0.6, pale)):
                pts = [(x - q * s, Y(0.035)), (x - q * s, Y(0.085)), (x - q * s * 0.75, Y(0.108 + 0.004 * s)), (x, Y(0.112 + 0.016 * s)), (x + q * s * 0.75, Y(0.108 + 0.004 * s)), (x + q * s, Y(0.085)), (x + q * s, Y(0.035))]
                d.polygon(pts, fill=col)
            d.ellipse([x - 13, Y(0.075) - 13, x + 13, Y(0.075) + 13], fill=deep); d.line([(x, Y(0.075)), (x, Y(0.042))], fill=deep, width=8)
        # shoulder: waves between two lines
        for k in range(8):
            x = o + w * (k + 0.5) / 8
            for r in (0.058, 0.042, 0.026):
                d.arc([x - w * r, Y(0.632) - w * r, x + w * r, Y(0.632) + w * r], 180, 360, fill=deep if r != 0.042 else mid_, width=9)
        for k in range(16):
            x = o + w * (k + 0.5) / 16
            d.ellipse([x - 12, Y(0.695) - 12, x + 12, Y(0.695) + 12], fill=deep)
        # neck: banana leaves
        for k in range(6):
            x, q = o + w * (k + 0.5) / 6, w / 12 - 4
            d.polygon([(x - q, Y(0.745)), (x - q * 0.72, Y(0.85)), (x, Y(0.952)), (x + q * 0.72, Y(0.85)), (x + q, Y(0.745))], fill=deep)
            d.polygon([(x - q * 0.7, Y(0.745)), (x - q * 0.5, Y(0.84)), (x, Y(0.93)), (x + q * 0.5, Y(0.84)), (x + q * 0.7, Y(0.745))], fill=pale)
            d.line([(x, Y(0.745)), (x, Y(0.92))], fill=deep, width=9)
            for s in range(5):
                v = 0.76 + 0.03 * s
                for sg in (-1, 1):
                    d.line([(x, Y(v)), (x + sg * q * (0.58 - 0.09 * s), Y(v + 0.018))], fill=deep, width=5)
    for v, t in ((0.012, 26), (0.03, 8), (0.133, 12), (0.147, 26), (0.6, 24), (0.615, 8), (0.712, 10), (0.728, 22), (0.965, 12), (0.99, 34)):
        d.line([(0, Y(v)), (w * 3, Y(v))], fill=deep, width=t)
    im = big.crop((w, 0, 2 * w, h))
    # cobalt pools and thins under the glaze
    a = np.asarray(im, np.float32)
    n = noise(w // 4, h // 4, 40, 9)
    n = np.asarray(Image.fromarray((n * 255).astype(np.uint8)).resize((w, h)), np.float32)[..., None] / 255
    ink = np.clip((235 - a[..., :1]) / 200, 0, 1)
    a = a + ink * (n - 0.42) * 95
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.2))
    lay(im, box)


def label(box):
    w = box[2] * K
    im = Image.new('RGB', (w, w), '#9c2c25')
    d = ImageDraw.Draw(im)
    c = w / 2
    d.ellipse([c * 0.06, c * 0.06, w - c * 0.06, w - c * 0.06], outline='#e2b45c', width=9); d.ellipse([c * 0.16, c * 0.16, w - c * 0.16, w - c * 0.16], outline='#e2b45c', width=4)
    for k in range(24):
        a = k * math.tau / 24
        d.line([(c + math.cos(a) * c * 0.36, c + math.sin(a) * c * 0.36), (c + math.cos(a) * c * 0.74, c + math.sin(a) * c * 0.74)], fill='#e2b45c' if k % 2 else '#c1713c', width=10)
    d.ellipse([c * 0.68, c * 0.68, w - c * 0.68, w - c * 0.68], fill='#e2b45c'); d.ellipse([c * 0.88, c * 0.88, w - c * 0.88, w - c * 0.88], fill='#6b1c18')
    lay(im, box)


def cloth(box):
    w, h = box[2] * K, box[3] * K
    im = Image.new('RGB', (w, h), '#2f5f78')
    d = ImageDraw.Draw(im)
    for m in (0.05, 0.08):
        d.rectangle([w * m, h * m, w * (1 - m), h * (1 - m)], outline='#e9e2cc', width=8)
    r = w * 0.1
    for j in range(-1, 24):
        for i in range(-1, 8):
            x, y = w * 0.1 + (i + 0.5 * (j % 2)) * r * 1.8, h * 0.1 + j * r * 0.72
            for q in (1, 0.72, 0.44):
                d.pieslice([x - r * q, y - r * q, x + r * q, y + r * q], 180, 360, fill='#2f5f78', outline='#dfe4d6', width=7)
    keep = Image.new('L', (w, h), 0)
    ImageDraw.Draw(keep).rectangle([w * 0.1, h * 0.1, w * 0.9, h * 0.9], fill=255)
    plain = Image.new('RGB', (w, h), '#2f5f78')
    e = ImageDraw.Draw(plain)
    e.rectangle([w * 0.045, h * 0.04, w * 0.955, h * 0.96], outline='#e9e2cc', width=10)
    plain.paste(im, (0, 0), keep)
    weave = Image.fromarray(np.tile(np.array([[255, 236], [236, 255]], np.uint8), (h // 2, w // 2)).repeat(1, 0)).convert('RGB').resize((w, h))
    lay(ImageChops.multiply(plain, weave), box)


def cane(box):
    """Woven cane: pairs of strands up and across, one strand each way on the slant, holes between them."""
    w = box[2] * K
    im = Image.new('RGB', (w, w), '#5a4128')
    d = ImageDraw.Draw(im)
    c = w / 14
    for k in range(-15, 30):
        for sg in (1, -1):
            x = k * c
            line = [(x, 0), (x + sg * w, w)] if sg > 0 else [(x, 0), (x - w, w)]
            d.line(line, fill='#7a5a34', width=int(c * 0.3)); d.line(line, fill='#c99d5e', width=int(c * 0.19))
    for k in range(15):
        for o in (0.36, 0.64):
            y = (k + o) * c
            d.line([(0, y), (w, y)], fill='#7a5a34', width=int(c * 0.24)); d.line([(0, y), (w, y)], fill='#ddb878', width=int(c * 0.15))
    for k in range(15):
        for o in (0.36, 0.64):
            x = (k + o) * c
            d.line([(x, 0), (x, w)], fill='#7a5a34', width=int(c * 0.24)); d.line([(x, 0), (x, w)], fill='#e6c78c', width=int(c * 0.15))
            for m in range(15):                                         # every other crossing goes underneath
                y = (m + (0.36 if (k + (o > 0.5)) % 2 else 0.64)) * c
                d.line([(x - c * 0.14, y), (x + c * 0.14, y)], fill='#ddb878', width=int(c * 0.15))
    lay(im, box)


if __name__ == '__main__':
    src = sys.argv[1] if len(sys.argv) > 1 else 'ne_110m_land.geojson'
    globe(src, (0, 0, 1024, 448))
    landscape((0, 456, 640, 328))
    vase((648, 456, 376, 560))
    label((0, 792, 176, 176))
    cloth((184, 792, 160, 216))
    cane((352, 792, 224, 224))
    out = os.path.join(ROOT, 'public', 'textures', 'art.webp')
    sheet.save(out, quality=88, method=6)
    print(out, os.path.getsize(out) // 1024, 'KB')
