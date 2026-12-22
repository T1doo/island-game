"""Paints the signs and scrolls of the tea house: python tools/villa/make_tea_art.py

Writes public/villa/mat/art50..54.webp (sign_tea, banner_tea, scroll_hills, scroll_words, couplet_tea in materials.py)
with the fonts and helpers of make_signs.py. The two lines of verse were written for this house.
"""
import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from make_signs import GOLD, OUT, board, centred, font, grain

RED = (164, 34, 26)
INK = (30, 29, 28)


def save(im, n, q=88):
    im.save(os.path.join(OUT, f'art{n}.webp'), quality=q, method=6)


def seal(d, x, y, s, text):
    """Red seal with white characters, read from the right."""
    d.rounded_rectangle((x, y, x + s, y + s), s * 0.12, fill=RED)
    f = font('kai', int(s * 0.42))
    for i, ch in enumerate(text[:4]):
        d.text((x + s * (0.73 if i < 2 else 0.27), y + s * (0.28 if i % 2 == 0 else 0.72)), ch, font=f, fill=(246, 236, 222), anchor='mm')


def down(d, x, y, text, f, fill, step):
    for i, ch in enumerate(text):
        d.text((x, y + i * step), ch, font=f, fill=fill, anchor='mm')


def silk(w, h, base, seed):
    """Aged paper or silk: fine threads and slow stains."""
    rs = np.random.RandomState(seed)
    a = np.ones((h, w, 3)) * np.array(base, float)
    small = rs.normal(0, 1, (10, 10))
    small = (small - small.min()) / (small.max() - small.min())
    stain = np.asarray(Image.fromarray((small * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(float) / 255 - 0.5
    a += stain[..., None] * np.array([9, 12, 18])
    a += rs.normal(0, 2.2, (h, 1, 1)) + rs.normal(0, 1.8, (1, w, 1))
    return a


def sign():
    w, h = 1024, 300
    im = board(w, h, (34, 25, 20), 41, 12)
    d = ImageDraw.Draw(im)
    for q, t, c in ((12, 6, GOLD), (26, 2, (150, 118, 62))):
        d.rectangle((q, q, w - 1 - q, h - 1 - q), outline=c, width=t)
    for (x, y) in ((40, 40), (w - 40, 40), (40, h - 40), (w - 40, h - 40)):          # corner frets
        for q in (0, 9):
            d.rectangle((x - 14 + q, y - 14 + q, x + 14 - q, y + 14 - q), outline=(178, 142, 76), width=2)
    f = font('brush', 178)
    centred(d, (w / 2 + 6, h / 2 + 7), '云岫茶舍', f, (12, 8, 6), spacing=34)
    centred(d, (w / 2, h / 2), '云岫茶舍', f, (232, 194, 112), spacing=34)
    save(grain(im, 3, 3), 50, 90)


def banner():
    w, h = 384, 768
    a = silk(w, h, (226, 212, 180), 5)
    im = Image.fromarray(a.clip(0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, w, 70), fill=(38, 58, 82))
    d.rectangle((0, h - 70, w, h), fill=(38, 58, 82))
    d.rectangle((22, 92, w - 23, h - 93), outline=(38, 58, 82), width=6)
    d.ellipse((w / 2 - 140, 190, w / 2 + 140, 470), outline=(38, 58, 82), width=9)
    d.text((w / 2, 326), '茶', font=font('brush', 250), fill=INK, anchor='mm')
    down(d, w / 2, 528, '云岫', font('kai', 62), INK, 74)
    seal(d, w - 112, 590, 62, '云岫茶舍')
    save(grain(im, 9, 4), 51)


def hills():
    """Ink landscape: ranges fading into mist, a waterfall, pines, a small pavilion, a boat."""
    w, h = 640, 1280
    paper = silk(w, h, (233, 224, 203), 8)
    ink = np.zeros((h, w))
    rs = np.random.RandomState(23)
    X = np.arange(w)

    def ridge(seed, base, amp, rough):
        r = np.random.RandomState(seed)
        y = np.zeros(w)
        for o in range(1, 8):
            f, ph = 2 ** o * 0.55, r.uniform(0, 6.28)
            y += np.sin(X / w * f * 3.1 + ph) * amp / (o ** rough)
        return base - y
    Y = np.arange(h)[:, None]
    peaks = [(3, 430, 80, 1.5, 0.2, 260), (11, 560, 120, 1.3, 0.34, 230), (31, 760, 150, 1.25, 0.52, 260), (57, 1010, 120, 1.2, 0.78, 330)]
    for i, (sd, base, amp, rough, dark, fade) in enumerate(peaks):
        top = ridge(sd, base, amp, rough)
        if i in (1, 2):                                                # one steep summit in each middle range
            c = (0.66 if i == 1 else 0.3) * w
            top -= 190 * np.exp(-((X - c) / (70 + 20 * i)) ** 2) + 70 * np.exp(-((X - c - 90) / 45) ** 2)
        depth = (Y - top[None, :])
        body = np.clip(depth / 3, 0, 1) * np.exp(-np.clip(depth, 0, None) / fade)
        streak = rs.normal(0, 1, (h // 14 + 1, w // 5 + 1))           # brush strokes that fall down the slopes
        streak = np.asarray(Image.fromarray(((streak - streak.min()) / np.ptp(streak) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(float) / 255
        edge = np.exp(-np.abs(depth - 2) / 3.0) * (depth > -1)
        lay = body * (0.42 + 0.95 * np.clip(streak - 0.36, 0, 1)) + edge * 0.55
        solid = np.clip(depth / 3, 0, 1)
        ink = ink * (1 - solid * (0.92 - 0.25 * i / 4)) + lay * dark
    ink = np.asarray(Image.fromarray((np.clip(ink, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.9))).astype(float) / 255
    a = paper * (1 - ink[..., None] * (1 - np.array([34, 36, 40]) / 255))
    im = Image.fromarray(a.clip(0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im, 'RGBA')
    fx = int(w * 0.44)                                                 # waterfall
    for k in range(7):
        x = fx + k * 3 - 9
        d.line([(x, 742 + abs(k - 3) * 6), (x + rs.randint(-3, 4), 850), (x + rs.randint(-6, 7), 938)], fill=(238, 232, 216, 210), width=2)

    def pine(x, y, s):
        lean = rs.uniform(-0.2, 0.2)
        d.line([(x, y), (x + lean * s * 0.5, y - s * 0.5), (x + lean * s, y - s)], fill=(26, 26, 26, 255), width=max(2, int(s * 0.05)))
        for q in np.linspace(0.42, 1.0, 5):
            cx, cy, L = x + lean * s * q, y - s * q, s * 0.4 * (1.25 - q * 0.75)
            for sg in (-1, 1):
                for _ in range(26):
                    px, py = cx + sg * rs.uniform(0, L), cy + rs.uniform(-0.05, 0.04) * s
                    for ang in (-0.9, -0.45, 0, 0.45, 0.9):
                        d.line([(px, py), (px + math.sin(ang) * s * 0.055, py - math.cos(ang) * s * 0.055)], fill=(28, 34, 32, 150), width=1)
    for (x, y, s) in ((76, 1010, 150), (128, 1040, 110), (560, 960, 130), (520, 1000, 90), (606, 1000, 100)):
        pine(x, y, s)
    x, y = 404, 1006                                                   # pavilion
    d.polygon([(x - 44, y), (x - 26, y - 17), (x, y - 34), (x + 26, y - 17), (x + 44, y), (x + 24, y - 5), (x - 24, y - 5)], fill=(30, 30, 32, 255))
    for q in (-23, -8, 8, 23):
        d.line([(x + q, y - 5), (x + q, y + 30)], fill=(30, 30, 32, 255), width=3)
    d.line([(x - 32, y + 31), (x + 32, y + 31)], fill=(30, 30, 32, 255), width=4)
    y = 1172                                                           # water and a boat
    for k in range(26):
        q = rs.randint(40, w - 160)
        yy = 1100 + rs.randint(0, 130)
        d.line([(q, yy), (q + rs.randint(30, 130), yy)], fill=(60, 66, 70, 60), width=1)
    d.polygon([(214, y), (330, y), (312, y + 13), (232, y + 13)], fill=(34, 32, 30, 255))
    d.arc((246, y - 26, 300, y + 26), 180, 360, fill=(34, 32, 30, 255), width=5)
    f = font('brush', 46)
    down(d, w - 66, 92, '云出岫', f, (30, 29, 28, 235), 52)
    d.rounded_rectangle((w - 82, 236, w - 50, 268), 4, fill=(*RED, 255))
    save(im, 52, 86)


def words():
    w, h = 512, 1024
    im = Image.fromarray(silk(w, h, (236, 229, 212), 14).clip(0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    down(d, w / 2, 300, '清和', font('brush', 330), INK, 350)
    down(d, 78, 700, '一盏山色', font('kai', 38), INK, 46)
    seal(d, 50, 888, 58, '云岫茶舍')
    save(grain(im, 6, 3), 53)


def couplet():
    """Two boards side by side in one picture: the right half hangs on the right (it is read first)."""
    w, h = 512, 1280
    im = board(w, h, (30, 40, 38), 45, 8)
    d = ImageDraw.Draw(im)
    for x0, line in ((0, '风过松声旧火红'), (w // 2, '云生岫色新茶绿')):
        d.rectangle((x0 + 10, 10, x0 + w // 2 - 11, h - 11), outline=GOLD, width=4)
        d.rectangle((x0 + 22, 22, x0 + w // 2 - 23, h - 23), outline=(150, 118, 62), width=1)
        down(d, x0 + w / 4, 118, line, font('brush', 156), (230, 192, 112), 174)
    save(grain(im, 12, 3), 54)


if __name__ == '__main__':
    sign(); banner(); hills(); words(); couplet()
