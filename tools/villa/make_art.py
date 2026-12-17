"""Paints the pictures on the villa walls and the book spines: python tools/villa/make_art.py

Writes public/villa/mat/art<N>.webp. All of it is drawn here from scratch (no outside images).
"""
import math
import os
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'villa', 'mat'))
CREAM = (238, 230, 214)
NAVY = (28, 44, 70)
TEAL = (40, 122, 128)
SAGE = (140, 160, 128)
TERRA = (196, 108, 72)
MUSTARD = (214, 164, 74)
CORAL = (226, 128, 104)
SAND = (214, 190, 152)
INK = (34, 36, 40)
GOLD = (190, 150, 80)


def canvas(img, seed=0, amount=7):
    """Paper grain so flat colour does not look like plastic."""
    rs = np.random.RandomState(seed)
    a = np.asarray(img).astype(np.int16)
    n = rs.normal(0, amount, a.shape[:2])
    n = np.asarray(Image.fromarray(np.clip(n + 128, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))).astype(np.int16) - 128
    return Image.fromarray(np.clip(a + n[..., None] * 2, 0, 255).astype(np.uint8))


def save(img, n, size):
    img = img.resize(size, Image.LANCZOS)
    canvas(img, n).save(os.path.join(OUT, f'art{n}.webp'), quality=88, method=6)


def seascape():
    w, h = 2048, 1408
    rs = np.random.RandomState(1)
    stops = [(0.0, (236, 226, 208)), (0.3, (232, 212, 190)), (0.44, (214, 222, 214)), (0.5, (86, 150, 152)), (0.68, (30, 92, 108)), (0.82, (150, 180, 170)), (0.86, (224, 204, 168)), (1.0, (206, 180, 140))]
    ys = np.linspace(0, 1, h)
    col = np.stack([np.interp(ys, [p for p, _ in stops], [c[k] for _, c in stops]) for k in range(3)], axis=1)
    img = np.repeat(col[:, None, :], w, axis=1)
    # dry-brush streaks
    streak = rs.normal(0, 1, (h // 4, w // 64))
    streak = np.asarray(Image.fromarray(((streak - streak.min()) / (streak.max() - streak.min()) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(float) / 255 - 0.5
    img = np.clip(img + streak[..., None] * 34, 0, 255)
    im = Image.fromarray(img.astype(np.uint8))
    d = ImageDraw.Draw(im, 'RGBA')
    d.ellipse((1380, 250, 1620, 490), fill=(246, 214, 170, 235))
    for i in range(26):          # foam lines
        yy = int(h * (0.52 + 0.3 * (i / 26) ** 1.4))
        x0 = rs.randint(0, w - 400)
        d.line([(x0, yy), (x0 + rs.randint(200, 800), yy + rs.randint(-3, 4))], fill=(240, 244, 238, 120), width=rs.randint(2, 5))
    save(im.filter(ImageFilter.GaussianBlur(1.2)), 1, (1024, 704))


def leaf(d, cx, cy, ang, L, col, n=15):
    """Palm frond: a stem with paired leaflets."""
    ca, sa = math.cos(ang), math.sin(ang)
    pts = [(cx + ca * L * t - sa * L * 0.12 * math.sin(t * 2.2), cy + sa * L * t + ca * L * 0.12 * math.sin(t * 2.2)) for t in [i / 30 for i in range(31)]]
    d.line(pts, fill=col, width=7)
    for i in range(2, n + 2):
        t = i / (n + 2)
        px, py = pts[int(t * 30)]
        ll = L * 0.36 * math.sin(math.pi * t) ** 0.7 + 14
        for side in (-1, 1):
            a2 = ang + side * (1.0 - 0.35 * t)
            tip = (px + math.cos(a2) * ll, py + math.sin(a2) * ll)
            mid = ((px + tip[0]) / 2, (py + tip[1]) / 2)
            nx, ny = -math.sin(a2) * ll * 0.09, math.cos(a2) * ll * 0.09
            d.polygon([(px, py), (mid[0] + nx, mid[1] + ny), tip, (mid[0] - nx, mid[1] - ny)], fill=col)


def botanical():
    w, h = 1456, 2048
    im = Image.new('RGB', (w, h), CREAM)
    d = ImageDraw.Draw(im)
    leaf(d, 300, 1900, -1.25, 1500, (38, 82, 58))
    leaf(d, 1150, 1960, -1.95, 1300, (70, 112, 78))
    leaf(d, 740, 2000, -1.55, 950, (24, 60, 48))
    leaf(d, 80, 1300, -0.5, 700, (108, 140, 100))
    save(im, 2, (728, 1024))


def geometric():
    s = 2048
    im = Image.new('RGB', (s, s), (240, 232, 218))
    d = ImageDraw.Draw(im)
    d.pieslice((200, 760, 1100, 1660), 180, 360, fill=TERRA)
    d.rectangle((200, 1210, 1100, 1800), fill=TERRA)
    d.pieslice((420, 980, 880, 1440), 180, 360, fill=(240, 232, 218))
    d.rectangle((420, 1210, 880, 1800), fill=(240, 232, 218))
    d.ellipse((1050, 260, 1650, 860), fill=MUSTARD)
    d.pieslice((1000, 1000, 1900, 1900), 180, 270, fill=NAVY)
    d.rectangle((1180, 1100, 1840, 1800), outline=None, fill=None)
    d.ellipse((1320, 1240, 1760, 1680), fill=SAGE)
    for i in range(5):
        d.arc((260 - i * 0, 240 + i * 60, 860, 840 + i * 60), 200, 340, fill=NAVY, width=14)
    d.line([(200, 1800), (1848, 1800)], fill=INK, width=10)
    save(im, 3, (1024, 1024))


def ink():
    w, h = 2048, 1216
    im = Image.new('RGB', (w, h), (244, 240, 232))
    d = ImageDraw.Draw(im, 'RGBA')
    rnd = random.Random(4)
    for k in range(7):
        base = h * (0.34 + 0.085 * k)
        amp = 120 - k * 9
        ph = rnd.uniform(0, 6.28)
        f1, f2 = rnd.uniform(1.2, 2.4), rnd.uniform(3.5, 6)
        pts = [(x, base - amp * (0.6 * math.sin(x / w * f1 * math.pi + ph) + 0.4 * math.sin(x / w * f2 * math.pi + ph * 1.7)) ** 2) for x in range(0, w + 16, 16)]
        shade = int(205 - k * 26)
        col = (max(18, shade - 150), max(26, shade - 128), max(40, shade - 100), 255) if k > 1 else (200, 208, 212, 255)
        d.polygon(pts + [(w, h), (0, h)], fill=col)
        if k in (2, 4):
            d.line([(x, y - 6) for x, y in pts], fill=(*GOLD, 255), width=7)
    d.ellipse((1500, 130, 1700, 330), outline=(*GOLD, 255), width=9)
    save(im.filter(ImageFilter.GaussianBlur(0.8)), 4, (1024, 608))


def sun_waves():
    w, h = 1504, 2048
    im = Image.new('RGB', (w, h), (240, 228, 206))
    d = ImageDraw.Draw(im)
    d.ellipse((352, 300, 1152, 1100), fill=CORAL)
    for k in range(9):
        y0 = 980 + k * 118
        pts = [(x, y0 + 46 * math.sin(x / 150 + k * 0.9)) for x in range(-20, w + 40, 20)]
        d.polygon(pts + [(w, h), (0, h)], fill=(240, 228, 206) if k % 2 == 0 else NAVY)
    save(im, 6, (752, 1024))


def contours():
    w, h = 1536, 1024
    rs = np.random.RandomState(7)
    f = np.zeros((h, w))
    yy, xx = np.mgrid[0:h, 0:w]
    for _ in range(9):
        cx, cy, s, a = rs.uniform(0.1, 0.9) * w, rs.uniform(0.15, 0.85) * h, rs.uniform(110, 300), rs.uniform(0.5, 1.2)
        f += a * np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * s * s))
    f /= f.max()
    lines = np.abs(((f * 15) % 1.0) - 0.5) < (0.035 + 0.02 * (f * 15 % 3 < 1))
    img = np.empty((h, w, 3), np.uint8)
    img[:] = (236, 230, 214)
    img[f > 0.2] = (226, 226, 208)
    img[f > 0.5] = (214, 222, 202)
    img[lines & (f > 0.07)] = TEAL
    save(Image.fromarray(img).filter(ImageFilter.GaussianBlur(0.7)), 7, (1024, 683))


def arcs():
    w, h = 1488, 2048
    im = Image.new('RGB', (w, h), (236, 226, 208))
    d = ImageDraw.Draw(im)
    cols = [TERRA, MUSTARD, SAGE, TEAL, NAVY]
    for i, c in enumerate(cols):
        r = 620 - i * 110
        d.pieslice((w / 2 - r, 1250 - r, w / 2 + r, 1250 + r), 180, 360, fill=c)
        d.rectangle((w / 2 - r, 1250, w / 2 + r, 1700), fill=c)
    r = 70
    d.pieslice((w / 2 - r, 1250 - r, w / 2 + r, 1250 + r), 180, 360, fill=(236, 226, 208))
    d.rectangle((w / 2 - r, 1250, w / 2 + r, 1700), fill=(236, 226, 208))
    d.ellipse((1080, 240, 1260, 420), fill=CORAL)
    save(im, 8, (744, 1024))


def books():
    w, h = 2048, 256
    rnd = random.Random(11)
    im = Image.new('RGB', (w, h), (24, 20, 18))
    d = ImageDraw.Draw(im)
    pal = [NAVY, (232, 224, 208), TERRA, SAGE, MUSTARD, INK, (246, 244, 238), TEAL, (120, 60, 50), (70, 86, 70), SAND, (150, 160, 170), CORAL]
    x = 0
    while x < w:
        bw = rnd.randint(16, 54)
        top = rnd.randint(4, 46)
        c = rnd.choice(pal)
        d.rectangle((x + 1, top, x + bw - 1, h), fill=c)
        d.line([(x + 1, top), (x + 1, h)], fill=tuple(max(0, v - 30) for v in c), width=2)
        d.line([(x + bw - 2, top), (x + bw - 2, h)], fill=tuple(min(255, v + 18) for v in c), width=1)
        ink_c = GOLD if sum(c) < 380 else INK
        style = rnd.randint(0, 3)
        if style == 0:
            d.rectangle((x + 4, top + 26, x + bw - 4, top + 30), fill=ink_c)
            d.rectangle((x + 4, h - 40, x + bw - 4, h - 36), fill=ink_c)
        elif style == 1:
            d.rectangle((x + bw // 2 - 2, top + 40, x + bw // 2 + 2, h - 70), fill=ink_c)
        elif style == 2:
            d.rectangle((x + 5, top + 34, x + bw - 5, top + 80), fill=tuple(min(255, v + 40) for v in c))
            d.rectangle((x + bw // 2 - 1, top + 44, x + bw // 2 + 1, top + 70), fill=ink_c)
        if rnd.random() < 0.3:
            d.ellipse((x + bw // 2 - 4, h - 26, x + bw // 2 + 4, h - 18), fill=ink_c)
        x += bw
    im = canvas(im, 5, 4)
    im.save(os.path.join(OUT, 'art5.webp'), quality=88, method=6)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for fn in (seascape, botanical, geometric, ink, sun_waves, contours, arcs, books):
        fn()
    print('art written to', OUT)
