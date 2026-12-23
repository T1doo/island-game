"""Paints what hangs on the walls of the residents' village: python tools/villa/make_village_art.py

Name boards, clock dials, a child's crayon drawings, a painter's canvases, fish prints, a hiker's map, notes and rag rugs, all on
one sheet, public/villa/mat/artvl_atlas.webp; REGIONS says where (village_items.py reads it). Everything is drawn here; the
writing uses fonts under the Open Font License, fetched as in make_signs.py.
"""
import math
import os
import random
import sys

SIZE = 2048
HOMES = {'hai': '海婶家', 'liu': '大刘 小鱼儿', 'mi': '米朵画室', 'tang': '小棠', 'gui': '阿贵 阿音', 'peng': '大鹏', 'shi': '石头', 'zhong': '老钟修钟'}
# name: x, y, width, height in pixels
REGIONS = {'plate_' + n: (20 + (i % 4) * 500, 20 + (i // 4) * 140, 480, 120) for i, n in enumerate(HOMES)}
REGIONS |= {f'dial{i}': (20 + i * 250, 310, 230, 230) for i in range(8)}
REGIONS |= {'crayon_whale': (20, 560, 380, 270), 'crayon_home': (420, 560, 380, 270), 'crayon_sea': (820, 560, 380, 270), 'kite': (1220, 560, 270, 270), 'gingham': (1510, 560, 270, 270), 'note': (1800, 560, 228, 150), 'label': (1800, 730, 228, 100)}
REGIONS |= {'map': (20, 850, 660, 480), 'fish1': (700, 850, 420, 230), 'fish2': (700, 1100, 420, 230), 'music': (1140, 850, 230, 310), 'recipe': (1390, 850, 230, 310), 'board': (1640, 850, 380, 310),
            'photo1': (1140, 1180, 210, 150), 'photo2': (1370, 1180, 210, 150), 'photo3': (1600, 1180, 210, 150), 'photo4': (1830, 1180, 190, 150)}
REGIONS |= {'paint1': (20, 1350, 480, 330), 'paint2': (520, 1350, 330, 330), 'paint3': (870, 1350, 480, 330), 'paint4': (1370, 1350, 260, 330), 'paint5': (1650, 1350, 370, 330)}
REGIONS |= {'rag1': (20, 1700, 500, 330), 'rag2': (540, 1700, 500, 330), 'sign': (1060, 1700, 620, 190), 'sketch': (1700, 1700, 320, 330), 'blank': (1060, 1910, 200, 120), 'swatch': (1280, 1910, 400, 120)}


def uv(name):
    """u0, v0, u1, v1 of a region (v up)."""
    x, y, w, h = REGIONS[name]
    return x / SIZE, 1 - (y + h) / SIZE, (x + w) / SIZE, 1 - y / SIZE


def main():
    import numpy as np
    from PIL import Image, ImageDraw, ImageFilter
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import make_signs
    make_signs.SRC['kai'] = ('LXGWWenKaiTC-Bold.ttf', '')
    make_signs.SRC['brush'] = ('MaShanZheng-Regular.ttf', '')
    from PIL import ImageFont
    fonts = os.environ.get('ATLAS_FONT_CACHE', '')

    def font(kind, size):
        f = {'kai': 'LXGWWenKaiTC-Bold.ttf', 'light': 'LXGWWenKaiTC-Regular.ttf', 'brush': 'MaShanZheng-Regular.ttf'}[kind]
        return ImageFont.truetype(os.path.join(fonts, f), size)

    def noise(w, h, cells, seed, octaves=5):
        r = np.random.RandomState(seed)
        out, amp = np.zeros((h, w), np.float32), 1.0
        for o in range(octaves):
            c = cells * 2 ** o
            n = r.rand(max(2, round(c * h / w)) + 1, c + 1).astype(np.float32)
            out += amp * np.asarray(Image.fromarray((n * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(np.float32) / 255
            amp *= 0.5
        return (out - out.min()) / (out.max() - out.min())

    def paper(w, h, base=(240, 232, 212), seed=1, k=22):
        n = noise(w, h, 5, seed)[..., None]
        a = np.array(base, np.float32) - k * (1 - n) + np.random.RandomState(seed).normal(0, 2.5, (h, w, 1))
        return Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGB')

    def wood(w, h, base=(150, 104, 62), seed=1):
        g = noise(w, h * 6, 3, seed, 4)
        g = np.asarray(Image.fromarray((g * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(np.float32) / 255
        lines = noise(max(8, w // 40), h, 6, seed + 5, 5)
        lines = np.asarray(Image.fromarray((lines * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(np.float32) / 255
        a = np.array(base, np.float32) * (0.62 + 0.36 * g + 0.34 * lines)[..., None]
        return Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGB')

    def centre(d, box, text, f, fill, stroke=0, sfill=None):
        l, t, r, b = d.textbbox((0, 0), text, font=f, stroke_width=stroke)
        d.text(((box[0] + box[2]) / 2 - (l + r) / 2, (box[1] + box[3]) / 2 - (t + b) / 2), text, font=f, fill=fill, stroke_width=stroke, stroke_fill=sfill)

    def dab(im, col, pts, w0, seed=0, a=235, wob=10):
        """A painter's stroke: many bristles with their own shade."""
        r = random.Random(seed)
        d = ImageDraw.Draw(im, 'RGBA')
        n = max(3, int(w0 / 2.2))
        for i in range(n):
            o = (i / (n - 1) - 0.5) * w0
            s = r.uniform(-wob, wob)
            c = tuple(int(max(0, min(255, q + s))) for q in col)
            path = []
            for j, (x, y) in enumerate(pts):
                (x0, y0), (x1, y1) = pts[max(0, j - 1)], pts[min(len(pts) - 1, j + 1)]
                l = math.hypot(x1 - x0, y1 - y0) or 1
                path.append((x - (y1 - y0) / l * o + r.uniform(-0.7, 0.7), y + (x1 - x0) / l * o + r.uniform(-0.7, 0.7)))
            d.line(path, fill=(*c, a), width=3, joint='curve')

    def canvas(w, h, sky, seed, bands):
        """A painted ground of horizontal strokes: `bands` = (from, to, colour a, colour b) in parts of the height."""
        im, r = Image.new('RGB', (w, h), sky), random.Random(seed)
        for (y0, y1, a, b) in bands:
            for _ in range(int((y1 - y0) * h * w / 330)):
                t = r.random()
                y = (y0 + (y1 - y0) * t) * h
                c = [a[i] + (b[i] - a[i]) * min(1, max(0, t + r.uniform(-0.14, 0.14))) for i in range(3)]
                x, l = r.uniform(-30, w), r.uniform(24, 80)
                dab(im, c, [(x, y), (x + l * 0.5, y + r.uniform(-2.5, 2.5)), (x + l, y + r.uniform(-3, 3))], r.uniform(6, 12), r.random(), 215)
        return im

    def crayon(d, pts, col, w, seed=0, close=False):
        r = random.Random(seed)
        pts = pts + pts[:1] if close else pts
        for _ in range(3):
            d.line([(x + r.uniform(-1.8, 1.8), y + r.uniform(-1.8, 1.8)) for x, y in pts], fill=(*col, 190), width=w, joint='curve')

    def scribble(d, box, col, seed=0, w=4, step=7):
        r = random.Random(seed)
        x0, y0, x1, y1 = box
        pts, y, s = [], y0, 0
        while y < y1:
            pts.append(((x0 if s else x1) + r.uniform(-6, 6), y + r.uniform(-2, 2)))
            y += step * r.uniform(0.6, 1.3)
            s ^= 1
        d.line(pts, fill=(*col, 165), width=w, joint='curve')

    sheet = Image.new('RGB', (SIZE, SIZE), (210, 200, 180))
    put = lambda name, im: sheet.paste(im.resize(REGIONS[name][2:], Image.LANCZOS) if im.size != REGIONS[name][2:] else im, REGIONS[name][:2])      # noqa: E731
    size = lambda name: REGIONS[name][2:]                                                                                                       # noqa: E731

    # ---- name boards: painted wood
    tone = {'hai': (232, 240, 242), 'liu': (196, 58, 42), 'mi': (28, 92, 120), 'tang': (222, 158, 50), 'gui': (74, 104, 74), 'peng': (40, 88, 128), 'shi': (120, 86, 54), 'zhong': (64, 40, 28)}
    for i, (n, t) in enumerate(HOMES.items()):
        w, h = size('plate_' + n)
        im = wood(w, h, tone[n], i + 3)
        d = ImageDraw.Draw(im)
        ink = (32, 78, 112) if n == 'hai' else (244, 232, 200)
        d.rounded_rectangle((7, 7, w - 8, h - 8), 16, outline=ink, width=4)
        centre(d, (0, 0, w, h - 4), t, font('kai', 72 if len(t) < 6 else 62), ink)
        put('plate_' + n, im)
    w, h = size('sign')
    im = wood(w, h, (120, 78, 46), 77)
    d = ImageDraw.Draw(im)
    centre(d, (0, 0, w, h - 10), '半山村', font('brush', 150), (30, 18, 10))
    centre(d, (0, -6, w, h - 16), '半山村', font('brush', 150), (246, 226, 176))
    put('sign', im)

    # ---- dials (the hands are models, turned by the game)
    faces = [((244, 238, 222), (40, 34, 30), 'roman'), ((250, 248, 240), (30, 60, 90), 'arabic'), ((40, 52, 62), (236, 214, 150), 'dots'), ((226, 200, 140), (70, 36, 20), 'roman'),
             ((250, 246, 236), (170, 40, 30), 'arabic'), ((196, 214, 200), (34, 56, 44), 'bars'), ((250, 240, 220), (60, 40, 30), 'cn'), ((24, 24, 28), (240, 236, 224), 'bars')]
    roman, cn = 'XII I II III IV V VI VII VIII IX X XI'.split(), '子丑寅卯辰巳午未申酉戌亥'
    for i, (bg, ink, kind) in enumerate(faces):
        s = 460
        im = paper(s, s, bg, i + 20, 12)
        d = ImageDraw.Draw(im)
        c = s / 2
        d.ellipse((8, 8, s - 8, s - 8), outline=ink, width=7)
        d.ellipse((24, 24, s - 24, s - 24), outline=ink, width=2)
        for m in range(60):
            a = m * math.pi / 30
            r0, r1 = (s / 2 - 25, s / 2 - (44 if m % 5 == 0 else 34))
            d.line((c + math.sin(a) * r0, c - math.cos(a) * r0, c + math.sin(a) * r1, c - math.cos(a) * r1), fill=ink, width=6 if m % 5 == 0 else 2)
        for q in range(12):
            a, r = q * math.pi / 6, s / 2 - 80
            x, y = c + math.sin(a) * r, c - math.cos(a) * r
            if kind == 'dots':
                rr = 14 if q % 3 == 0 else 8
                d.ellipse((x - rr, y - rr, x + rr, y + rr), fill=ink)
            elif kind == 'bars':
                d.line((c + math.sin(a) * (r + 18), c - math.cos(a) * (r + 18), c + math.sin(a) * (r - 18), c - math.cos(a) * (r - 18)), fill=ink, width=16 if q % 3 == 0 else 8)
            else:
                t = roman[q] if kind == 'roman' else str(q or 12) if kind == 'arabic' else cn[q]
                centre(d, (x - 40, y - 40, x + 40, y + 40), t, font('kai', 44 if kind != 'roman' else 38), ink)
        put(f'dial{i}', im)

    # ---- 小鱼儿's and 豆豆's crayons
    w, h = size('crayon_whale')
    im = paper(w, h, (250, 248, 240), 31, 8)
    d = ImageDraw.Draw(im, 'RGBA')
    scribble(d, (6, 170, w - 6, h - 6), (64, 140, 205), 1, 6, 6)
    crayon(d, [(60, 170), (80, 110), (150, 78), (235, 92), (290, 140), (318, 110), (352, 92), (345, 132), (330, 165), (280, 190), (170, 200), (90, 196)], (36, 70, 140), 7, 2, True)
    scribble(d, (95, 118, 268, 185), (60, 96, 176), 3, 6, 6)
    d.ellipse((104, 128, 118, 142), fill=(20, 20, 30))
    crayon(d, [(92, 164), (112, 174), (138, 170)], (30, 40, 90), 4, 4)
    for x in (-34, -12, 14, 36):
        crayon(d, [(168, 78), (168 + x * 0.6, 44), (168 + x, 52 - abs(x) * 0.2)], (90, 180, 230), 5, x)
    crayon(d, [(28, 60), (30, 40), (44, 30), (58, 40), (56, 60)], (250, 190, 40), 8, 6)
    scribble(d, (30, 34, 58, 58), (250, 190, 40), 7, 5, 5)
    centre(d, (190, 6, w - 4, 60), '真的有鲸鱼', font('brush', 38), (200, 60, 60))
    put('crayon_whale', im)
    w, h = size('crayon_home')
    im = paper(w, h, (250, 248, 240), 33, 8)
    d = ImageDraw.Draw(im, 'RGBA')
    scribble(d, (4, 205, w - 4, h - 4), (110, 180, 80), 8, 6, 6)
    for x, c, r in ((40, (240, 240, 240), (220, 90, 60)), (150, (220, 70, 60), (130, 90, 60)), (262, (245, 200, 110), (90, 100, 120))):
        crayon(d, [(x, 210), (x, 130), (x + 84, 130), (x + 84, 210)], (60, 60, 80), 5, x, True)
        crayon(d, [(x - 10, 132), (x + 42, 82), (x + 94, 132)], r, 8, x + 1)
        scribble(d, (x + 10, 104, x + 74, 128), r, x + 2, 6, 6)
        crayon(d, [(x + 32, 210), (x + 32, 168), (x + 54, 168), (x + 54, 210)], (150, 90, 50), 5, x + 3)
    for i, x in enumerate((100, 128, 240, 354)):
        d.ellipse((x - 8, 180 + i % 2 * 6, x + 8, 196 + i % 2 * 6), outline=(200, 90, 60, 255), width=3)
        crayon(d, [(x, 197), (x, 222), (x - 7, 236)], (70, 80, 160), 4, i)
        crayon(d, [(x, 222), (x + 7, 236)], (70, 80, 160), 4, i)
    centre(d, (0, 8, w, 60), '我们村', font('light', 44), (60, 110, 190))
    put('crayon_home', im)
    w, h = size('crayon_sea')
    im = paper(w, h, (250, 248, 240), 35, 8)
    d = ImageDraw.Draw(im, 'RGBA')
    scribble(d, (4, 180, w - 4, 236), (70, 160, 210), 9, 6, 6)
    scribble(d, (4, 238, w - 4, h - 4), (238, 205, 130), 10, 7, 6)
    for a, b in (((240, 236), (222, 120)), ((300, 236), (318, 120))):
        crayon(d, [a, b], (200, 60, 50), 7, a[0])
    crayon(d, [(205, 118), (335, 118), (335, 66), (205, 66)], (200, 60, 50), 7, 5, True)
    crayon(d, [(195, 66), (270, 34), (345, 66)], (240, 190, 60), 8, 6)
    d.ellipse((256, 74, 284, 100), outline=(60, 60, 60, 255), width=4)
    crayon(d, [(270, 101), (270, 118)], (60, 60, 60), 5, 7)
    crayon(d, [(252, 106), (288, 106)], (60, 60, 60), 4, 8)
    centre(d, (14, 20, 190, 90), '爸爸上班', font('light', 40), (200, 80, 50))
    put('crayon_sea', im)

    # ---- kite, gingham, notes
    s = 540
    im = Image.new('RGB', (s, s), (222, 66, 48))
    d = ImageDraw.Draw(im)
    d.polygon([(0, 0), (s, 0), (s / 2, s / 2)], fill=(246, 190, 60))
    d.polygon([(0, s), (s, s), (s / 2, s / 2)], fill=(46, 120, 170))
    for q in range(4):
        x, y = s / 2 + (q % 2 * 2 - 1) * 110, s / 2 + (q // 2 * 2 - 1) * 20
        d.ellipse((x - 46, y - 46, x + 46, y + 46), fill=(250, 246, 236), outline=(40, 30, 30), width=8)
        d.ellipse((x - 18, y - 18, x + 18, y + 18), fill=(40, 30, 30))
    put('kite', im)
    s = 270
    a = np.full((s, s, 3), (246, 240, 228), np.float32)
    st = (np.arange(s) // 27 % 2).astype(np.float32)
    a = a * (1 - 0.38 * st[None, :, None] * np.array([0.1, 0.9, 0.9])) * (1 - 0.38 * st[:, None, None] * np.array([0.1, 0.9, 0.9]))
    put('gingham', Image.fromarray(a.clip(0, 255).astype(np.uint8)))
    w, h = size('note')
    im = paper(w, h, (246, 236, 206), 41, 14)
    d = ImageDraw.Draw(im)
    centre(d, (0, 10, w, 78), '人在山上', font('brush', 46), (40, 34, 30))
    centre(d, (0, 74, w, 140), '门没锁', font('brush', 46), (40, 34, 30))
    put('note', im)
    w, h = size('label')
    im = paper(w, h, (240, 224, 190), 43, 14)
    d = ImageDraw.Draw(im)
    d.rectangle((6, 6, w - 7, h - 7), outline=(150, 50, 40), width=4)
    centre(d, (0, 0, w, h - 4), '椰子 蜜瓜', font('kai', 40), (150, 50, 40))
    put('label', im)

    # ---- 石头's map: height lines of an island of his own making, the trails in red
    w, h = size('map')
    im = paper(w, h, (232, 220, 186), 51, 26)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    n = noise(w, h, 4, 52)
    e = 1.35 - np.hypot((xx - w * 0.5) / (w * 0.44), (yy - h * 0.5) / (h * 0.42)) + (n - 0.5) * 0.7
    e += 0.9 * np.exp(-(((xx - w * 0.52) / 90) ** 2 + ((yy - h * 0.36) / 70) ** 2))
    a = np.asarray(im).astype(np.float32)
    sea = e < 0.32
    a[sea] = a[sea] * 0.55 + np.array([120, 168, 178], np.float32) * 0.45
    land = ~sea
    a[land] = a[land] * 0.7 + np.array([176, 190, 128], np.float32) * 0.3 - np.clip(e - 1.1, 0, 1)[land][:, None] * np.array([10, 40, 50])
    lev = np.floor(e / 0.11)
    line = (lev != np.roll(lev, 1, 0)) | (lev != np.roll(lev, 1, 1))
    a[line & land] = a[line & land] * 0.45 + np.array([112, 74, 44], np.float32) * 0.55
    coast = (sea != np.roll(sea, 1, 0)) | (sea != np.roll(sea, 1, 1))
    a[np.asarray(Image.fromarray(coast).convert('L').filter(ImageFilter.MaxFilter(3))) > 0] = (60, 46, 36)
    im = Image.fromarray(a.clip(0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    for trail, c in (([(330, 420), (318, 380), (290, 350), (300, 312), (276, 280), (300, 246), (330, 236), (318, 206), (344, 176)], (190, 40, 30)), ([(330, 390), (390, 366), (440, 330), (470, 280), (520, 250)], (40, 80, 150)), ([(300, 300), (240, 290), (190, 250), (150, 236)], (40, 80, 150))):
        for p, q in zip(trail, trail[1:]):
            L = math.hypot(q[0] - p[0], q[1] - p[1])
            for i in range(int(L / 12)):
                t0, t1 = i * 12 / L, (i * 12 + 7) / L
                d.line((p[0] + (q[0] - p[0]) * t0, p[1] + (q[1] - p[1]) * t0, p[0] + (q[0] - p[0]) * t1, p[1] + (q[1] - p[1]) * t1), fill=c, width=4)
    for (x, y, t) in ((344, 166, '望海峰'), (330, 430, '月牙湾'), (442, 318, '半山村'), (150, 226, '雨林')):
        d.ellipse((x - 5, y - 5, x + 5, y + 5), fill=(190, 40, 30))
        d.text((x + 10, y - 14), t, font=font('kai', 25), fill=(50, 34, 26))
    d.rectangle((8, 8, w - 9, h - 9), outline=(80, 56, 36), width=3)
    for i in range(8):
        q = i * math.pi / 4
        r = 34 if i % 2 == 0 else 16
        d.line((590, 420, 590 + math.sin(q) * r, 420 - math.cos(q) * r), fill=(80, 56, 36), width=3)
    put('map', im)

    # ---- 大鹏's fish prints: ink rubbed from real fish
    for name, seed, stripes in (('fish1', 61, False), ('fish2', 63, True)):
        w, h = size(name)
        im = paper(w, h, (238, 230, 212), seed, 14)
        m = Image.new('L', (w, h), 0)
        d = ImageDraw.Draw(m)
        top = [(60 + i * 9, 112 - 52 * math.sin(math.pi * (i / 26) ** 0.75)) for i in range(27)]
        low = [(60 + i * 9, 116 + 46 * math.sin(math.pi * (i / 26) ** 0.7)) for i in range(27)]
        d.polygon(top + low[::-1], fill=230)
        d.polygon([(288, 112), (350, 66), (336, 114), (352, 162)], fill=210)
        d.polygon([(130, 66), (170, 34), (232, 48), (240, 74)], fill=170)
        d.polygon([(150, 160), (172, 186), (200, 156)], fill=170)
        k = np.asarray(m.filter(ImageFilter.GaussianBlur(1.5))).astype(np.float32) / 255
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        sc = 0.5 + 0.5 * np.cos(xx * 0.72 + np.floor(yy / 7) % 2 * math.pi) * np.cos(yy * 0.9)
        k = k * (0.5 + 0.5 * sc) * (0.55 + 0.6 * noise(w, h, 9, seed + 1))
        if stripes:
            k = k * (0.6 + 0.4 * (np.sin(xx * 0.16 + yy * 0.02) > 0))
        a = np.asarray(im).astype(np.float32) * (1 - 0.92 * k[..., None]) + np.array([30, 38, 52]) * 0.92 * k[..., None]
        im = Image.fromarray(a.clip(0, 255).astype(np.uint8))
        d = ImageDraw.Draw(im)
        d.ellipse((86, 92, 102, 108), fill=(238, 230, 212), outline=(30, 38, 52), width=3)
        d.arc((92, 70, 128, 160), 300, 60, fill=(238, 230, 212), width=3)
        d.text((w - 46, 30), '四\n斤\n二' if not stripes else '六\n斤\n整', font=font('light', 26), fill=(40, 40, 50))
        d.rectangle((w - 44, 140, w - 16, 168), fill=(186, 44, 34))
        put(name, im)

    # ---- papers
    w, h = size('music')
    im = paper(w, h, (248, 242, 226), 71, 10)
    d = ImageDraw.Draw(im)
    centre(d, (0, 6, w, 46), '还没写完的歌', font('brush', 30), (50, 40, 40))
    r = random.Random(4)
    for s in range(5):
        y = 66 + s * 48
        for q in range(5):
            d.line((16, y + q * 6, w - 16, y + q * 6), fill=(90, 80, 76), width=1)
        if s < 4:
            x = 34
            while x < w - 30:
                yy = y + r.randrange(-1, 5) * 6
                d.ellipse((x - 5, yy - 4, x + 5, yy + 4), fill=(30, 26, 30))
                d.line((x + 5, yy, x + 5, yy - 22), fill=(30, 26, 30), width=2)
                x += r.choice((16, 22, 30))
    put('music', im)
    w, h = size('recipe')
    im = paper(w, h, (236, 214, 176), 73, 30)
    d = ImageDraw.Draw(im)
    centre(d, (0, 10, w, 60), '烤鱼秘方', font('kai', 36), (120, 40, 24))
    for i, t in enumerate(('海盐 一撮', '青柠 半颗', '辣椒 看心情', '火候 听声音', '等 最要紧')):
        d.text((26, 76 + i * 44), t, font=font('light', 27), fill=(60, 40, 30))
    put('recipe', im)
    w, h = size('board')
    a = np.array([42, 52, 48], np.float32) * (0.8 + 0.5 * noise(w, h, 4, 75))[..., None]
    im = Image.fromarray(a.clip(0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    centre(d, (0, 10, w, 70), '小棠的实验', font('kai', 40), (246, 226, 160))
    for i, (t, c) in enumerate((('一号 椰子加海盐', (240, 240, 232)), ('二号 百香果气泡', (246, 200, 90)), ('三号 蓝色的那个', (140, 200, 240)), ('四号 不许再试', (240, 130, 110)))):
        d.text((34, 88 + i * 52), t, font=font('light', 33), fill=c)
    put('board', im)

    # ---- photographs
    def photo(name, seed, sky, sea, sand, figures):
        w, h = size(name)
        im = canvas(w * 2, h * 2, sky, seed, [(0, 0.5, sky, tuple(min(255, c + 30) for c in sky)), (0.48, 0.66, sea, sea), (0.64, 1, sand, tuple(int(c * 0.86) for c in sand))])
        im = im.filter(ImageFilter.GaussianBlur(3))
        d = ImageDraw.Draw(im)
        for (x, s, c, hair) in figures:
            x, y, s = x * w * 2, h * 1.76, s * h * 2
            d.rounded_rectangle((x - s * 0.13, y - s * 0.72, x + s * 0.13, y - s * 0.26), s * 0.06, fill=c)
            d.rectangle((x - s * 0.1, y - s * 0.3, x - s * 0.02, y), fill=(70, 70, 90))
            d.rectangle((x + s * 0.02, y - s * 0.3, x + s * 0.1, y), fill=(70, 70, 90))
            d.ellipse((x - s * 0.11, y - s, x + s * 0.11, y - s * 0.74), fill=(224, 176, 140))
            d.pieslice((x - s * 0.125, y - s * 1.02, x + s * 0.125, y - s * 0.76), 180, 360, fill=hair)
        im = im.filter(ImageFilter.GaussianBlur(0.8)).resize((w, h), Image.LANCZOS)
        im = Image.blend(im, Image.merge('RGB', [im.convert('L').point(lambda q, f=f: int(min(255, q * f))) for f in (1.12, 1.0, 0.82)]), 0.45)
        ImageDraw.Draw(im).rectangle((0, 0, w - 1, h - 1), outline=(248, 244, 232), width=8)
        put(name, im)
    K, G = (40, 34, 32), (200, 200, 196)
    photo('photo1', 81, (170, 205, 225), (80, 150, 170), (224, 204, 160), [(0.38, 0.62, (230, 120, 90), K), (0.6, 0.66, (240, 236, 224), K)])
    photo('photo2', 82, (236, 190, 150), (150, 130, 150), (200, 170, 140), [(0.35, 0.6, (230, 180, 70), G), (0.52, 0.34, (90, 170, 200), K), (0.68, 0.64, (120, 140, 120), G)])
    photo('photo3', 83, (180, 215, 230), (70, 150, 180), (230, 210, 165), [(0.42, 0.66, (214, 60, 44), K), (0.62, 0.42, (250, 210, 90), K)])
    photo('photo4', 84, (120, 110, 160), (90, 90, 130), (120, 100, 90), [(0.5, 0.6, (90, 130, 120), K)])

    # ---- 米朵's canvases
    w, h = size('paint1')                                      # the lagoon at sunset
    im = canvas(w, h, (240, 170, 110), 91, [(0, 0.5, (96, 110, 170), (250, 176, 96)), (0.46, 0.92, (240, 160, 110), (54, 96, 132)), (0.88, 1, (60, 60, 70), (40, 44, 56))])
    for i in range(40):
        r = random.Random(i)
        y = h * (0.5 + 0.4 * r.random())
        dab(im, (255, 220, 150), [(w * 0.62 + r.uniform(-26, 26), y), (w * 0.62 + r.uniform(-8, 40), y + 1)], 5, i, 190)
    ImageDraw.Draw(im).ellipse((w * 0.62 - 24, h * 0.41 - 24, w * 0.62 + 24, h * 0.41 + 24), fill=(255, 236, 190))
    for x, s in ((60, 1.0), (104, 0.8), (430, 0.9)):
        dab(im, (38, 44, 50), [(x, h * 0.9), (x + 8 * s, h * 0.6), (x + 22 * s, h * 0.34)], 8, x)
        for q in range(7):
            t = q * math.pi / 6 - 0.2
            dab(im, (34, 60, 56), [(x + 22 * s, h * 0.34), (x + 22 * s + math.cos(t) * 30 * s, h * 0.34 - math.sin(t) * 22 * s), (x + 22 * s + math.cos(t) * 56 * s, h * 0.34 - math.sin(t) * 14 * s + 14)], 8, q)
    put('paint1', im)
    w, h = size('paint2')                                      # a vase of hibiscus
    im = canvas(w, h, (200, 214, 200), 92, [(0, 0.72, (176, 200, 194), (210, 222, 204)), (0.7, 1, (190, 140, 90), (160, 108, 66))])
    d = ImageDraw.Draw(im)
    for q in range(16):
        r = random.Random(q)
        x, y = w / 2 + r.uniform(-80, 80), h * 0.36 + r.uniform(-60, 50)
        dab(im, (60, 110 + r.randrange(30), 70), [(w / 2, h * 0.62), ((w / 2 + x) / 2, (h * 0.6 + y) / 2), (x, y)], 11, q)
    d.polygon([(w / 2 - 36, h * 0.6), (w / 2 + 36, h * 0.6), (w / 2 + 46, h * 0.78), (w / 2 + 26, h * 0.88), (w / 2 - 26, h * 0.88), (w / 2 - 46, h * 0.78)], fill=(58, 96, 140))
    dab(im, (120, 160, 200), [(w / 2 - 24, h * 0.64), (w / 2 - 32, h * 0.76), (w / 2 - 20, h * 0.85)], 10, 2)
    for q, (x, y, s) in enumerate(((110, 90, 1.0), (214, 74, 0.9), (166, 140, 1.15), (92, 158, 0.75), (240, 152, 0.8))):
        for p in range(6):
            t = p * math.pi / 3 + q
            dab(im, (218 - q * 6, 62 + q * 12, 66), [(x, y), (x + math.cos(t) * 18 * s, y + math.sin(t) * 18 * s), (x + math.cos(t + 0.25) * 32 * s, y + math.sin(t + 0.25) * 32 * s)], 20 * s, q * 9 + p)
        d.ellipse((x - 6, y - 6, x + 6, y + 6), fill=(250, 214, 90))
    put('paint2', im)
    w, h = size('paint3')                                      # the bay with the red boat
    im = canvas(w, h, (150, 200, 220), 93, [(0, 0.42, (112, 176, 214), (206, 226, 224)), (0.4, 0.74, (52, 140, 160), (120, 200, 190)), (0.72, 1, (236, 214, 160), (214, 180, 120))])
    dab(im, (92, 130, 110), [(0, h * 0.42), (120, h * 0.3), (210, h * 0.38), (290, h * 0.41)], 34, 3)
    dab(im, (74, 112, 96), [(0, h * 0.44), (90, h * 0.38), (190, h * 0.42)], 22, 4)
    dab(im, (200, 58, 40), [(280, h * 0.62), (320, h * 0.68), (380, h * 0.67), (418, h * 0.58)], 22, 5)
    dab(im, (246, 240, 226), [(282, h * 0.575), (350, h * 0.6), (420, h * 0.55)], 6, 6)
    dab(im, (90, 64, 44), [(346, h * 0.6), (346, h * 0.2)], 5, 7)
    ImageDraw.Draw(im).polygon([(350, h * 0.22), (350, h * 0.52), (410, h * 0.5)], fill=(248, 236, 208))
    for q in range(5):
        dab(im, (250, 250, 244), [(q * 100 - 10, h * 0.735), (q * 100 + 40, h * 0.745), (q * 100 + 80, h * 0.735)], 6, q)
    put('paint3', im)
    w, h = size('paint4')                                      # glowing mushrooms at night
    im = canvas(w, h, (24, 34, 60), 94, [(0, 0.75, (18, 28, 56), (30, 62, 74)), (0.72, 1, (24, 52, 44), (16, 30, 30))])
    for q, (x, y, s) in enumerate(((90, 220, 1.5), (180, 250, 1.0), (140, 280, 0.7), (214, 200, 0.6), (44, 284, 0.6))):
        dab(im, (170, 200, 190), [(x, y), (x + 4, y - 46 * s)], 12 * s, q)
        for p in range(5):
            dab(im, (90 + p * 26, 200 + p * 10, 220), [(x - (36 - p * 6) * s, y - (44 + p * 7) * s), (x + 3, y - (56 + p * 7) * s), (x + (42 - p * 6) * s, y - (44 + p * 7) * s)], 9 * s, q + p)
    r = random.Random(3)
    for _ in range(36):
        x, y = r.uniform(0, w), r.uniform(0, h * 0.7)
        ImageDraw.Draw(im).ellipse((x - 1.5, y - 1.5, x + 1.5, y + 1.5), fill=(246, 246, 200))
    put('paint4', im)
    w, h = size('paint5')                                      # half done: the pencil still shows on the right
    im = canvas(w, h, (246, 242, 230), 95, [])
    full = canvas(w, h, (150, 190, 160), 96, [(0, 0.5, (160, 206, 224), (240, 226, 190)), (0.46, 1, (96, 150, 100), (60, 110, 80))])
    m = (noise(w, h, 5, 97) * 0.6 + np.linspace(0.75, -0.2, w)[None, :] > 0.45).astype(np.uint8) * 255
    im.paste(full, (0, 0), Image.fromarray(m).filter(ImageFilter.GaussianBlur(2)))
    d = ImageDraw.Draw(im, 'RGBA')
    for (x, y, a) in ((60, 150, 1.0), (150, 128, 1.15), (250, 146, 0.95)):
        s = 70 * a
        for _ in range(3):
            j = lambda: random.uniform(-1.4, 1.4)                                                                                               # noqa: E731
            d.line([(x + j(), y + s + j()), (x + j(), y + s * 0.4 + j()), (x + s * 0.5 + j(), y + j()), (x + s + j(), y + s * 0.4 + j()), (x + s + j(), y + s + j()), (x + j(), y + s + j())], fill=(70, 62, 60, 150), width=2)
    put('paint5', im)
    w, h = size('sketch')
    im = paper(w, h, (244, 240, 230), 98, 10)
    d = ImageDraw.Draw(im, 'RGBA')
    P, B = (70, 66, 70), (150, 110, 80)                        # somebody with a ukulele, drawn when they were not looking
    oval = lambda cx, cy, rx, ry, a0=0, a1=360, n=30: [(cx + math.cos(math.radians(a0 + (a1 - a0) * i / n)) * rx, cy + math.sin(math.radians(a0 + (a1 - a0) * i / n)) * ry) for i in range(n + 1)]      # noqa: E731
    crayon(d, oval(162, 96, 40, 48, 20, 160), P, 2, 1)
    for i in range(34):
        t = math.radians(170 + i * 6.2)
        crayon(d, [(162 + math.cos(t) * 48, 92 + math.sin(t) * 52), (162 + math.cos(t + 0.35) * 37, 88 + math.sin(t + 0.35) * 30)], P, 2, i)
    for x in (146, 178):
        crayon(d, oval(x, 94, 7, 3, 180, 360), P, 3, x)
    crayon(d, oval(163, 116, 12, 7, 20, 160), P, 2, 9)
    crayon(d, [(146, 140), (140, 158), (92, 176), (70, 230), (66, 318)], P, 2, 10)
    crayon(d, [(180, 140), (186, 158), (232, 176), (252, 230), (258, 318)], P, 2, 11)
    crayon(d, oval(140, 262, 38, 30), B, 3, 12, True)
    crayon(d, oval(180, 246, 26, 22), B, 3, 13, True)
    d.ellipse((150, 242, 170, 262), outline=(*B, 220), width=3)
    for o in (-5, 5):
        crayon(d, [(202, 236 + o), (284, 196 + o)], B, 3, 14 + o)
    for i in range(18):
        crayon(d, [(100 + i * 8, 236 + i % 5), (92 + i * 8, 284 - i)], (190, 150, 110), 1, i + 40)
    put('sketch', im)

    # ---- rag rugs: rows of plaited cloth
    for name, seed, cols in (('rag1', 101, ((186, 66, 48), (238, 224, 196), (58, 104, 128), (222, 164, 70), (238, 224, 196))), ('rag2', 103, ((74, 112, 88), (236, 226, 200), (190, 120, 80), (236, 226, 200), (110, 140, 160)))):
        w, h = size(name)
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        r = np.random.RandomState(seed)
        row = (yy // 15).astype(int)
        col = np.array([cols[i] for i in np.repeat(r.randint(0, len(cols), 40), 1)], np.float32)
        a = col[row % 40]
        sh = 0.72 + 0.3 * np.abs(np.sin(yy / 15 * math.pi)) * (0.75 + 0.25 * np.sin(xx * 0.42 + row * 1.9))
        a = a * sh[..., None] * (0.86 + 0.24 * noise(w, h, 24, seed))[..., None]
        put(name, Image.fromarray(a.clip(0, 255).astype(np.uint8)))
    put('blank', paper(*size('blank'), (246, 243, 234), 111, 8))
    w, h = size('swatch')                                      # a palette: dabs of colour on wood
    im = wood(w, h, (170, 120, 76), 113)
    for i, c in enumerate(((236, 232, 220), (240, 196, 60), (222, 110, 50), (190, 44, 40), (120, 60, 120), (50, 90, 160), (70, 160, 170), (80, 130, 70), (60, 44, 36))):
        x = 26 + i * 43
        for q in range(4):
            t = q * 1.7 + i
            dab(im, c, [(x - 12 * math.cos(t), 60 - 14 * math.sin(t)), (x, 60), (x + 12 * math.cos(t + 0.6), 60 + 14 * math.sin(t + 0.6))], 14, i * 5 + q)
    put('swatch', im)

    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'villa', 'mat', 'artvl_atlas.webp')
    sheet.save(out, quality=86, method=6)
    sheet.resize((1024, 1024), Image.LANCZOS).save('/tmp/vl.jpg', quality=88)
    print(os.path.getsize(out) // 1024, 'KB')


if __name__ == '__main__':
    main()
