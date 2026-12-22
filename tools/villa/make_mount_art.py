"""Paints the scrolls, screens, boards and papers of the houses on the mountain: python tools/villa/make_mount_art.py

Everything goes on one sheet, public/villa/mat/artmt_atlas.webp; REGIONS says where (mount_items.py reads it). All of it is
drawn here; the writing uses two fonts under the Open Font License, fetched as in make_signs.py.
"""
import math
import os
import random
import sys

SIZE = 2048
# name: x, y, width, height in pixels
REGIONS = {
    'land': (40, 40, 420, 1000), 'poem': (480, 40, 300, 1000), 'couplet_r': (800, 40, 150, 1000), 'couplet_l': (970, 40, 150, 1000),
    'scr_plum': (1140, 40, 280, 760), 'scr_bamboo': (1440, 40, 280, 760), 'scr_lotus': (1740, 40, 280, 760),
    'sign_perch': (1140, 820, 520, 170), 'sheet_ink': (1680, 820, 340, 220),
    'sign_study': (40, 1060, 560, 180), 'sign_spring': (620, 1060, 560, 180), 'sign_star': (1200, 1060, 480, 180), 'fan': (1700, 1060, 320, 180),
    'menu_tea': (40, 1260, 300, 420), 'chart': (360, 1260, 640, 640), 'land_wide': (1020, 1260, 1000, 380), 'noren': (1020, 1660, 480, 380), 'tea_poem': (1520, 1660, 500, 240),
}


def uv(name, grow=0):
    """u0, v0, u1, v1 of a region (v up)."""
    x, y, w, h = REGIONS[name]
    return x / SIZE, 1 - (y + h) / SIZE, (x + w) / SIZE, 1 - y / SIZE


if __name__ == '__main__':
    import numpy as np
    from PIL import Image, ImageDraw
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import make_signs
    make_signs.SRC['xing'] = ('ZhiMangXing-Regular.ttf', 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/zhimangxing/ZhiMangXing-Regular.ttf')

    PAPER, INK, RED = (236, 227, 205), (30, 28, 30), (176, 38, 30)

    def noise(w, h, cells, seed, octaves=5):
        """Cloudy noise 0..1."""
        r = np.random.RandomState(seed)
        out, amp = np.zeros((h, w), np.float32), 1.0
        for o in range(octaves):
            c = cells * 2 ** o
            n = r.rand(max(2, round(c * h / w)) + 1, c + 1).astype(np.float32)
            out += amp * np.asarray(Image.fromarray((n * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(np.float32) / 255
            amp *= 0.5
        return (out - out.min()) / (out.max() - out.min())

    def paper(w, h, base=PAPER, seed=1):
        n = noise(w, h, 5, seed)[..., None]
        f = np.random.RandomState(seed).normal(0, 2.2, (h, w, 1))
        return np.clip(np.array(base, np.float32) * (0.93 + 0.09 * n) + f, 0, 255)

    def lay(a, mask, col, k=1.0):
        """Ink of a colour laid on the paper through a mask 0..1."""
        m = np.clip(mask * k, 0, 1)[..., None]
        return a * (1 - m) + a * (np.array(col, np.float32) / 255) * m

    def paint(a, mask, col, k=1.0):
        """Opaque colour, for writing that is lighter than its ground."""
        m = np.clip(mask * k, 0, 1)[..., None]
        return a * (1 - m) + np.array(col, np.float32) * m

    def text(w, h, chars, size, kind, col=1.0, vertical=True, gap=1.0, x=None, y0=None, seed=3):
        """Mask of brush writing, one column (or a line), a little dry and uneven."""
        im = Image.new('L', (w * 2, h * 2), 0)
        d, f = ImageDraw.Draw(im), make_signs.font(kind, size * 2)
        n = len(chars)
        for i, c in enumerate(chars):
            if vertical:
                p = ((x if x is not None else w / 2) * 2, ((y0 if y0 is not None else (h - n * size * gap) / 2) + (i + 0.5) * size * gap) * 2)
            else:
                p = (((x if x is not None else (w - n * size * gap) / 2) + (i + 0.5) * size * gap) * 2, (y0 if y0 is not None else h / 2) * 2)
            d.text(p, c, font=f, fill=255, anchor='mm')
        m = np.asarray(im.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255
        dry = noise(w, h, 24, seed)
        return m * (0.78 + 0.22 * np.clip(dry * 1.6, 0, 1))

    def seal(a, x, y, s, chars, kind='brush'):
        """A red seal with white characters."""
        im = Image.new('L', (s * 4, s * 4), 0)
        d = ImageDraw.Draw(im)
        d.rounded_rectangle((4, 4, s * 4 - 4, s * 4 - 4), s * 0.5, fill=235)
        f = make_signs.font(kind, int(s * 1.8 if len(chars) > 1 else s * 3.2))
        for i, c in enumerate(chars):
            q = ((3 - i // 2 * 2) * s if len(chars) > 1 else s * 2, (1 + i % 2 * 2) * s if len(chars) > 2 else (2 if len(chars) == 1 else 1 + 2 * i) * s)
            if len(chars) == 2:
                q = (s * 2, (1 + 2 * i) * s)
            d.text(q, c, font=f, fill=0, anchor='mm')
        m = np.asarray(im.resize((s, s), Image.LANCZOS)).astype(np.float32) / 255
        b = a[y:y + s, x:x + s]
        a[y:y + s, x:x + s] = b * (1 - m[..., None]) + np.array(RED, np.float32) * m[..., None]

    def ridge(w, base, amp, seed, rough=0.55):
        """A mountain skyline: heights along x."""
        r = np.random.RandomState(seed)
        y = np.zeros(w)
        for o in range(7):
            c = 2 * 2 ** o + 1
            y += amp * rough ** o * np.interp(np.linspace(0, c - 1, w), np.arange(c), r.uniform(-1, 1, c)) * (1.2 if o == 0 else 1)
        return base - y

    def mountains(w, h, layers, seed):
        """Peaks one behind the other in mist, dark along the skyline and fading out downwards."""
        a = paper(w, h, seed=seed)
        Y = np.arange(h)[:, None]
        for i, (base, amp, dark, col, fade) in enumerate(layers):
            sky = ridge(w, base * h, amp * h, seed * 10 + i)[None, :]
            d = Y - sky
            tex = noise(w, h, 10, seed + i * 3)
            crag = np.clip((noise(w, h, 30, seed + 50 + i, 3) - 0.48) * 5, 0, 1)
            m = (d > 0) * np.exp(-np.maximum(d, 0) / (fade * h)) * (0.55 + 0.6 * tex) * dark
            m += (d > 0) * crag * np.exp(-np.maximum(d, 0) / (fade * h * 0.7)) * dark * 0.45
            a = lay(a, m, col)
        return a, None

    def strokes(w, h, fn):
        """What `fn(draw, scale)` draws at double size, as a mask."""
        im = Image.new('L', (w * 2, h * 2), 0)
        fn(ImageDraw.Draw(im))
        return np.asarray(im.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255

    def pine(d, x, y, s, r):
        """A leaning pine: trunk and flat clouds of needles."""
        pts = [(x, y)]
        for i in range(5):
            pts.append((pts[-1][0] + s * r.uniform(-0.05, 0.16), pts[-1][1] - s * 0.17))
        for i, (p, q) in enumerate(zip(pts, pts[1:])):
            d.line([p, q], fill=235, width=max(2, int(s * 0.05 * (1 - i / 7))))
        for i, p in enumerate(pts[2:]):
            for side in (-1, 1):
                L = s * (0.42 - 0.06 * i) * r.uniform(0.7, 1.1)
                q = (p[0] + side * L, p[1] - s * 0.02)
                d.line([p, q], fill=200, width=max(1, int(s * 0.018)))
                for k in range(26):
                    t = r.uniform(0.25, 1.1)
                    c = (p[0] + (q[0] - p[0]) * t, p[1] - s * 0.03 + r.uniform(-0.03, 0.02) * s)
                    for j in range(7):
                        an = math.pi * (1 + j / 6)
                        d.line([c, (c[0] + math.cos(an) * s * 0.05, c[1] + math.sin(an) * s * 0.05)], fill=r.choice((130, 170, 210)), width=max(1, int(s * 0.007)))

    def pavilion(d, x, y, s):
        d.polygon([(x - s, y), (x - s * 0.55, y - s * 0.32), (x, y - s * 0.75), (x + s * 0.55, y - s * 0.32), (x + s, y)], fill=230)
        for q in (-0.6, -0.2, 0.2, 0.6):
            d.line([(x + q * s, y), (x + q * s, y + s * 0.75)], fill=220, width=max(1, int(s * 0.08)))
        d.line([(x - s * 0.8, y + s * 0.75), (x + s * 0.8, y + s * 0.75)], fill=230, width=max(2, int(s * 0.12)))

    def landscape(w, h, seed, wide=False):
        L = [(0.3, 0.1, 0.3, (120, 135, 140), 0.13), (0.42, 0.13, 0.5, (92, 108, 112), 0.13), (0.58, 0.1, 0.75, (70, 84, 82), 0.12), (0.86, 0.06, 1.0, (40, 48, 46), 0.1)]
        if wide:
            L = [(0.45, 0.17, 0.32, (120, 135, 140), 0.2), (0.6, 0.2, 0.55, (90, 106, 110), 0.2), (0.8, 0.1, 0.95, (48, 58, 56), 0.2)]
        a, _ = mountains(w, h, L, seed)
        Y, X = np.mgrid[0:h, 0:w]
        cx, cy, R = w * 0.72, h * (0.13 if not wide else 0.24), w * (0.085 if not wide else 0.035)
        a = lay(a, np.clip(R - np.hypot(X - cx, Y - cy), 0, 1.5) / 1.5, (214, 92, 62), 0.85)
        r = random.Random(seed)

        def fn(d):
            k = 2
            if wide:
                pine(d, w * 0.1 * k, h * 0.93 * k, h * 0.5 * k, r)
                pine(d, w * 0.17 * k, h * 0.98 * k, h * 0.34 * k, r)
                pavilion(d, w * 0.63 * k, h * 0.7 * k, h * 0.07 * k)
            else:
                pine(d, w * 0.2 * k, h * 0.93 * k, w * 0.62 * k, r)
                pine(d, w * 0.38 * k, h * 0.965 * k, w * 0.4 * k, r)
                pavilion(d, w * 0.72 * k, h * 0.62 * k, w * 0.075 * k)
            for i in range(7):                                                # a skein of geese
                x, y = (w * (0.2 + 0.035 * i)) * k, (h * (0.2 + 0.006 * abs(i - 2))) * k
                d.line([(x - 9, y - 5), (x, y), (x + 9, y - 5)], fill=190, width=3)
        return lay(a, strokes(w, h, fn), INK, 0.95)

    def mount(a, silk=(150, 158, 140), m=(26, 90, 26, 90)):
        """The silk a scroll is mounted on."""
        h, w = a.shape[:2]
        l, t, r, b = m
        s = paper(w, h, silk, 9)
        yy, xx = np.mgrid[0:h, 0:w]
        s *= (1 + 0.05 * np.sin(xx / 3.1) * np.sin(yy / 3.1))[..., None]
        s[t:h - b, l:w - r] = a[t:h - b, l:w - r]
        for (x0, y0, x1, y1) in ((l - 3, t - 3, w - r + 3, t), (l - 3, h - b, w - r + 3, h - b + 3), (l - 3, t, l, h - b), (w - r, t, w - r + 3, h - b)):
            s[y0:y1, x0:x1] = (196, 170, 112)
        return s

    def plum(w, h, seed):
        a, r = paper(w, h, (232, 222, 196), seed), random.Random(seed)
        tips = []

        def grow(d, x, y, an, L, wd):
            for i in range(int(L / 26)):
                an += r.uniform(-0.32, 0.32)
                x2, y2 = x + math.cos(an) * 26, y + math.sin(an) * 26
                d.line([(x, y), (x2, y2)], fill=230, width=max(2, int(wd)))
                x, y, wd = x2, y2, wd * 0.94
                if wd < 13 and 20 < x < w * 2 - 20 and 30 < y < h * 1.75:
                    tips.append((x / 2, y / 2))
                if i > 3 and i % 5 == 0 and L > 150:
                    grow(d, x, y, an + r.choice((-1, 1)) * r.uniform(0.5, 0.9), L * 0.42, wd * 0.6)
        a = lay(a, strokes(w, h, lambda d: grow(d, w * 0.1, h * 2.0, -1.15, h * 2.1, 40)), (54, 40, 34))
        for (col, n) in (((214, 70, 76), 46), ((236, 140, 140), 34)):
            def fl(d):
                for _ in range(n):
                    x, y = r.choice(tips)
                    x, y, R = (x + r.uniform(-9, 9)) * 2, (y + r.uniform(-9, 9)) * 2, r.uniform(7, 11)
                    for k in range(5):
                        q = k * math.tau / 5 + x * 7
                        d.ellipse((x + math.cos(q) * R - R * .8, y + math.sin(q) * R - R * .8, x + math.cos(q) * R + R * .8, y + math.sin(q) * R + R * .8), fill=230)
            m = strokes(w, h, fl)[..., None]
            a = a * (1 - m) + np.array(col, np.float32) * m
        return a

    def bamboo(w, h, seed):
        a, r = paper(w, h, (232, 222, 196), seed), random.Random(seed)
        for (n, col, k) in ((3, (120, 140, 120), 0.6), (3, (44, 66, 48), 1.0)):
            def fn(d):
                for i in range(n):
                    x, wd, lean = r.uniform(0.15, 0.85) * w * 2, r.uniform(9, 17), r.uniform(-0.05, 0.05)
                    y = h * 2 + 20
                    while y > r.uniform(-60, 200):
                        s = r.uniform(110, 160)
                        d.line([(x, y), (x - lean * s, y - s + 7)], fill=215, width=int(wd))
                        x, y = x - lean * s, y - s
                        if r.random() < 0.75 and y < h * 1.7:
                            b = r.choice((-1, 1))
                            bx, by = x + b * r.uniform(30, 90), y - r.uniform(20, 60)
                            d.line([(x, y), (bx, by)], fill=200, width=3)
                            for _ in range(r.randint(4, 7)):
                                q, L = math.pi / 2 + r.uniform(-1.0, 1.0) - b * 0.3, r.uniform(50, 95)
                                e, p = (bx + math.cos(q) * L, by + math.sin(q) * L), (bx + math.cos(q) * L * .4, by + math.sin(q) * L * .4)
                                nn = (-math.sin(q) * L * .085, math.cos(q) * L * .085)
                                d.polygon([(bx, by), (p[0] + nn[0], p[1] + nn[1]), e, (p[0] - nn[0], p[1] - nn[1])], fill=240)
            a = lay(a, strokes(w, h, fn), col, k)
        return a

    def lotus(w, h, seed):
        a, r = paper(w, h, (232, 222, 196), seed), random.Random(seed)
        for i in range(6):
            x, y, R = r.uniform(.15, .85) * w, h * (0.42 + 0.09 * i), r.uniform(48, 78)
            a = lay(a, strokes(w, h, lambda d: d.line([(x * 2, y * 2), ((x + r.uniform(-20, 20)) * 2, h * 2)], fill=200, width=6)), (58, 84, 60))
            Y, X = np.mgrid[0:h, 0:w]
            q = np.hypot(X - x, (Y - y) * 2.1)
            an = np.arctan2((Y - y) * 2.1, X - x)
            m = np.clip((R * (1 + 0.05 * np.sin(an * 9)) - q) / 2, 0, 1) * (0.55 + 0.35 * np.clip(np.sin(an * 11), 0, 1) + 0.3 * noise(w, h, 9, seed + i))
            a = lay(a, m, (60, 96, 70), 0.95)
        for (x, y, R) in ((0.36, 0.25, 58), (0.7, 0.36, 44)):
            x, y = x * w, y * h
            a = lay(a, strokes(w, h, lambda d: d.line([(x * 2, y * 2), (x * 2 + 8, h * 2)], fill=200, width=6)), (58, 84, 60))
            for k in range(9):
                q = -math.pi * (0.04 + 0.92 * ((k * 5) % 9) / 8)
                e = (x + math.cos(q) * R, y + math.sin(q) * R)
                nn = (-math.sin(q) * R * .3, math.cos(q) * R * .3)
                p = (x + math.cos(q) * R * .55, y + math.sin(q) * R * .55)
                m = strokes(w, h, lambda d: d.polygon([(2 * u, 2 * t) for u, t in ((x, y), (p[0] + nn[0], p[1] + nn[1]), e, (p[0] - nn[0], p[1] - nn[1]))], fill=255))[..., None]
                g = np.clip(np.hypot(np.arange(w)[None, :] - x, np.arange(h)[:, None] - y) / R, 0, 1)[..., None]
                col = np.array((246, 226, 220), np.float32) * (1 - g) + np.array((222, 104, 128), np.float32) * g
                a = a * (1 - m * .92) + col * m * .92
        return a

    def board(w, h, chars, back=(24, 20, 20), gold=(214, 170, 84), size=None, kind='brush'):
        """Lacquered board with gilded writing, for over a door."""
        a = paper(w, h, back, 7)
        m = text(w, h, chars, size or int(h * 0.68), kind, vertical=False, gap=1.0)
        sh = np.roll(np.roll(m, 3, 0), 2, 1)[..., None]
        a = a * (1 - sh * 0.8)
        sheen = 0.86 + 0.28 * noise(w, h, 12, 5)[..., None]
        a = a * (1 - m[..., None]) + np.array(gold, np.float32) * sheen * m[..., None]
        for q in (7, 12):
            for (x0, y0, x1, y1) in ((q, q, w - q, q + 2), (q, h - q - 2, w - q, h - q), (q, q, q + 2, h - q), (w - q - 2, q, w - q, h - q)):
                a[y0:y1, x0:x1] = np.array(gold) * 0.8
        return np.clip(a, 0, 255)

    def column(w, h, chars, back, gold):
        a = paper(w, h, back, 8)
        m = text(w, h, chars, int(min(w * 0.72, h / len(chars) * 0.92)), 'brush', gap=h * 0.93 / len(chars) / int(min(w * 0.72, h / len(chars) * 0.92)))
        sh = np.roll(np.roll(m, 3, 0), 2, 1)[..., None]
        return np.clip(a * (1 - sh * 0.8) * (1 - m[..., None]) + np.array(gold, np.float32) * m[..., None], 0, 255)

    S = np.zeros((SIZE, SIZE, 3), np.float32) + np.array(PAPER, np.float32)

    def put(name, a):
        x, y, w, h = REGIONS[name]
        assert a.shape[:2] == (h, w), (name, a.shape)
        S[y:y + h, x:x + w] = a
        for k in range(1, 9):                                                # the edge runs on, so that nothing bleeds in from next door
            S[y - k, x:x + w], S[y + h - 1 + k, x:x + w] = a[0], a[-1]
            S[y - 8:y + h + 8, x - k], S[y - 8:y + h + 8, x + w - 1 + k] = S[y - 8:y + h + 8, x], S[y - 8:y + h + 8, x + w - 1]

    def dims(n):
        return REGIONS[n][2:]
    w, h = dims('land')
    a = landscape(w, h, 6)
    a = lay(a, text(w, h, '云深不知处', 34, 'brush', x=60, y0=150), INK)
    seal(a, 46, 332, 28, '栖云')
    put('land', mount(a))
    w, h = dims('poem')
    a = paper(w, h, seed=3)
    a = lay(a, text(w, h, '行到水穷处', 128, 'xing', x=w * 0.68, y0=110, gap=1.18), INK)
    a = lay(a, text(w, h, '坐看云起时', 122, 'xing', x=w * 0.33, y0=130, gap=1.18, seed=8), INK)
    seal(a, 34, 868, 36, '望海')
    put('poem', mount(a, (138, 120, 96)))
    put('couplet_r', column(*dims('couplet_r'), '推窗云满袖', (26, 22, 22), (214, 170, 84)))
    put('couplet_l', column(*dims('couplet_l'), '倚槛海当门', (26, 22, 22), (214, 170, 84)))
    for n, f in (('scr_plum', plum), ('scr_bamboo', bamboo), ('scr_lotus', lotus)):
        put(n, np.clip(f(*dims(n), 12), 0, 255))
    put('sign_perch', board(*dims('sign_perch'), '栖云小筑', size=112))
    put('sign_study', board(*dims('sign_study'), '听松书屋', size=122))
    put('sign_spring', board(*dims('sign_spring'), '云汤山居', size=122))
    put('sign_star', board(*dims('sign_star'), '观星台', size=122))
    w, h = dims('sheet_ink')
    a = landscape(w, h, 15, True)
    put('sheet_ink', a)
    w, h = dims('land_wide')
    a = landscape(w, h, 21, True)
    a = lay(a, text(w, h, '海上生明月', 34, 'xing', x=w * 0.93, y0=30, gap=1.05), INK)
    seal(a, int(w * 0.93) - 14, 216, 28, '海岛')
    put('land_wide', a)
    # indigo curtain of the bath house: steam over a basin, and the word for hot water
    w, h = dims('noren')
    a = paper(w, h, (34, 48, 82), 31)
    weave = 0.93 + 0.07 * np.sin(np.arange(w) * 1.6)[None, :, None] * np.sin(np.arange(h) * 1.6)[:, None, None]
    a = a * weave

    def basin(d):
        for s in (-1, 0, 1):
            x = w * 1.5 + s * 72
            d.line([(x + 20 * math.sin(t / 26 + s), h * 1.12 - t) for t in range(0, 210, 4)], fill=255, width=20, joint='curve')
        d.arc((w * 1.5 - 170, h * 0.62, w * 1.5 + 170, h * 1.66), 15, 165, fill=255, width=24)
    a = paint(a, strokes(w, h, basin), (236, 232, 220), 0.95)
    a = paint(a, text(w, h, '汤', 215, 'brush', x=w * 0.25, y0=h * 0.5 - 108), (240, 236, 224))
    put('noren', a)

    # chart of the northern sky: rings, lines of right ascension, the Milky Way and the old Chinese star groups
    w, h = dims('chart')
    a = paper(w, h, (20, 30, 56), 41)
    cx, cy, R = w / 2, h / 2, w * 0.45
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    q = ((xx - cx) * 0.6 + (yy - cy) * 0.8 + 46 * np.sin(xx / 88)) / 62
    disc = (np.hypot(xx - cx, yy - cy) < R).astype(np.float32)
    milky = np.exp(-q * q) * (0.35 + 0.9 * noise(w, h, 22, 42)) * disc
    a = a * (1 - 0.45 * milky[..., None]) + np.array((150, 168, 205), np.float32) * 0.45 * milky[..., None]
    GOLD = (216, 178, 104)

    def rings(d):
        cx, cy, R = w, h, w * 0.9                                            # (drawn at double size)
        for f in (0.22, 0.5, 0.78, 1.0, 1.06):
            d.ellipse((cx - R * f, cy - R * f, cx + R * f, cy + R * f), outline=255, width=7 if f > 0.9 else 3)
        for i in range(28):
            t = math.tau * i / 28
            d.line([(cx + R * 0.22 * math.cos(t), cy + R * 0.22 * math.sin(t)), (cx + R * math.cos(t), cy + R * math.sin(t))], fill=120, width=2)
        for i in range(140):
            t = math.tau * i / 140
            d.line([(cx + R * math.cos(t), cy + R * math.sin(t)), (cx + R * 1.06 * math.cos(t), cy + R * 1.06 * math.sin(t))], fill=255, width=5 if i % 5 == 0 else 2)
    a = paint(a, strokes(w, h, rings), GOLD, 0.8)
    groups = {
        'dipper': [(-0.30, -0.20), (-0.36, -0.10), (-0.25, -0.05), (-0.19, -0.14), (-0.07, -0.17), (0.02, -0.22), (0.11, -0.19)],
        'cassiopeia': [(0.16, 0.24), (0.22, 0.31), (0.29, 0.25), (0.35, 0.33), (0.43, 0.29)],
        'swan': [(0.42, -0.42), (0.50, -0.34), (0.58, -0.26), (0.68, -0.18)], 'wing': [(0.42, -0.24), (0.50, -0.34), (0.60, -0.42)],
        'hunter': [(-0.62, 0.42), (-0.54, 0.47), (-0.50, 0.53), (-0.46, 0.59), (-0.42, 0.72), (-0.30, 0.66), (-0.46, 0.59)],
        'lion': [(-0.72, -0.18), (-0.66, -0.28), (-0.58, -0.32), (-0.52, -0.44), (-0.68, -0.48), (-0.72, -0.18)],
        'scorpion': [(0.12, -0.86), (0.18, -0.78), (0.24, -0.70), (0.34, -0.68), (0.42, -0.74), (0.44, -0.82)],
        'lyre': [(0.30, -0.52), (0.35, -0.58), (0.40, -0.55), (0.35, -0.49), (0.30, -0.52)],
    }

    def stars(d):
        cx, cy, R = w, h, w * 0.9
        rnd = random.Random(8)
        for _ in range(620):
            t, r = rnd.uniform(0, math.tau), R * math.sqrt(rnd.random()) * 0.98
            s = rnd.choice((1, 1, 2, 2, 3, 4))
            d.ellipse((cx + r * math.cos(t) - s, cy + r * math.sin(t) - s, cx + r * math.cos(t) + s, cy + r * math.sin(t) + s), fill=rnd.randint(110, 230))
        for g in groups.values():
            P = [(cx + x * R, cy + y * R) for (x, y) in g]
            d.line(P, fill=150, width=4)
            for (x, y) in P:
                d.ellipse((x - 9, y - 9, x + 9, y + 9), fill=255)
        d.ellipse((cx - 10, cy - 10, cx + 10, cy + 10), fill=255)
    a = paint(a, strokes(w, h, stars), (246, 240, 220))
    for (t, x, y) in (('北斗', -0.12, -0.33), ('天鹅', 0.62, -0.5), ('参宿', -0.68, 0.6), ('天蝎', 0.22, -0.97), ('仙后', 0.38, 0.40), ('狮子', -0.84, -0.42), ('织女', 0.22, -0.66)):
        a = paint(a, text(w, h, t, 26, 'xing', vertical=False, x=cx + x * R, y0=cy + y * R), GOLD)
    put('chart', a)

    # card of teas
    w, h = dims('menu_tea')
    a = paper(w, h, (226, 212, 180), 51)
    for (x, t, z) in ((0.83, '听松茶单', 46), (0.58, '云雾茶', 38), (0.42, '茉莉香片', 34), (0.27, '桂花糕', 36), (0.12, '酒酿圆子', 34)):
        a = lay(a, text(w, h, t, z, 'brush' if x > 0.8 else 'xing', x=w * x, y0=h * 0.1, gap=1.12), INK)
    a = lay(a, strokes(w, h, lambda d: [d.line([(w * x * 2, h * 0.16), (w * x * 2, h * 1.8)], fill=150, width=4) for x in (0.71, 0.5, 0.345, 0.195)]), RED, 0.6)
    seal(a, int(w * 0.76), int(h * 0.76), 38, '听松')
    put('menu_tea', a)
    w, h = dims('tea_poem')
    a = paper(w, h, PAPER, 61)
    for i, t in enumerate(('半壁见海日', '空中闻天鸡')):
        a = lay(a, text(w, h, t, 56, 'xing', vertical=False, y0=76 + i * 88), INK)
    seal(a, w - 66, h - 66, 34, '海岛')
    put('tea_poem', a)
    w, h = dims('fan')
    a = landscape(w, h, 77, True)
    put('fan', a)
    img = Image.fromarray(np.clip(S, 0, 255).astype(np.uint8))
    out = os.path.join(make_signs.OUT, 'artmt_atlas.webp')
    img.save(out, quality=86, method=5)
    if len(sys.argv) > 1:
        img.save(sys.argv[1])
    print(os.path.getsize(out) // 1024, 'KB')
