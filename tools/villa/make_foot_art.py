"""Paints the pictures of the football hall: python tools/villa/make_foot_art.py

  artft_atlas.webp  perimeter boards, the name sign, the mural, the tactics board and the house rules on one sheet
  artft_ball.webp   the ball, unrolled (equirectangular)
  artft_net.webp    knotted netting with transparent holes; repeats
Regions of the atlas are in ART (pixels, top-left origin); foot_items.py and villa_foot.py look them up with `uv`.
Fonts: Ma Shan Zheng and ZCOOL XiaoWei (SIL OFL 1.1; simplified glyphs, unlike the WenKai TC of the M atlas), cached in ATLAS_FONT_CACHE.
"""
import math
import os
import tempfile
import urllib.request

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'villa', 'mat'))
CACHE = os.environ.get('ATLAS_FONT_CACHE', os.path.join(tempfile.gettempdir(), 'atlas-fonts'))
SRC = {
    'brush': ('MaShanZheng-Regular.ttf', 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/mashanzheng/MaShanZheng-Regular.ttf'),
    'plain': ('ZCOOLXiaoWei-Regular.ttf', 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/zcoolxiaowei/ZCOOLXiaoWei-Regular.ttf'),
}
SIZE = 2048
ART = {f'ad{i}': (1024 * (i % 2), 256 * (i // 2), 1024, 256) for i in range(8)}
ART.update(sign=(0, 1024, 2048, 320), mural=(0, 1344, 1216, 704), tactics=(1216, 1344, 512, 352), rules=(1216, 1696, 512, 352),
           crest=(1728, 1344, 320, 320), vend=(1728, 1664, 320, 384))

TEAL, DEEP, CORAL, CREAM, GOLD, SAND = (18, 104, 112), (10, 54, 66), (226, 92, 64), (244, 234, 212), (236, 186, 92), (232, 208, 164)


def uv(name, inset=2):
    """(u0, v0, u1, v1) of a region, v upwards."""
    x, y, w, h = ART[name]
    return ((x + inset) / SIZE, 1 - (y + h - inset) / SIZE, (x + w - inset) / SIZE, 1 - (y + inset) / SIZE)


def font(kind, size):
    name, url = SRC[kind]
    path = os.path.join(CACHE, name)
    if not os.path.exists(path):
        os.makedirs(CACHE, exist_ok=True)
        urllib.request.urlretrieve(url, path)
    return ImageFont.truetype(path, size)


def text(d, xy, s, f, fill, spacing=0, anchor='m'):
    widths = [d.textlength(c, font=f) for c in s]
    x = xy[0] - ((sum(widths) + spacing * (len(s) - 1)) / 2 if anchor == 'm' else 0)
    for c, w in zip(s, widths):
        d.text((x, xy[1]), c, font=f, fill=fill, anchor='lm')
        x += w + spacing


def wave(d, w, y, amp, length, fill, bottom, phase=0.0):
    pts = [(x, y + amp * math.sin((x / length + phase) * 2 * math.pi)) for x in range(-4, w + 9, 6)]
    d.polygon(pts + [(w + 8, bottom), (-4, bottom)], fill=fill)


def ball_icon(d, x, y, r, ink, paper):
    d.ellipse((x - r, y - r, x + r, y + r), fill=paper, outline=ink, width=max(2, r // 14))
    pent = [(x + r * 0.36 * math.sin(k * 2 * math.pi / 5), y - r * 0.36 * math.cos(k * 2 * math.pi / 5)) for k in range(5)]
    d.polygon(pent, fill=ink)
    for k in range(5):
        a = k * 2 * math.pi / 5
        p, q = pent[k], (x + r * 0.72 * math.sin(a), y - r * 0.72 * math.cos(a))
        d.line([p, q], fill=ink, width=max(2, r // 16))
        s = [(x + r * m * math.sin(a + o), y - r * m * math.cos(a + o)) for m, o in ((0.72, 0), (0.93, 0.27), (0.965, 0), (0.93, -0.27))]
        d.polygon(s, fill=ink)


def ad(i):
    w, h = 1024, 256
    base, ink, title, sub = [
        (DEEP, CREAM, '海风足球馆', '每一脚都有海风'), (CORAL, CREAM, '望潮餐厅', '踢完球  来吃海鲜'),
        (CREAM, (54, 84, 62), '山茶咖啡馆', '现磨咖啡  手作甜点'), (TEAL, CREAM, '长浪滩冲浪', '追浪的人在这里'),
        (GOLD, (74, 44, 26), '月牙湾集市', '椰子  香蕉  现摘现卖'), ((38, 46, 84), GOLD, '长浪滩酒店', '听着海浪睡一晚'),
        (CORAL, CREAM, '热气球', '飞到望海峰的上面去'), (CREAM, DEEP, '老栈桥钓鱼', '今天会钓到什么'),
    ][i]
    im = Image.new('RGB', (w * 2, h * 2), base)
    d = ImageDraw.Draw(im)
    dark = tuple(int(c * 0.82) for c in base)
    lite = tuple(int(c + (255 - c) * 0.14) for c in base)
    if i % 4 == 0:
        ball_icon(d, 1780, 256, 176, base if base != CREAM else DEEP, CREAM if base != CREAM else SAND)
        wave(d, w * 2, 440, 18, 340, dark, 520, 0.2)
    elif i % 4 == 1:
        for k in range(7):
            d.polygon([(1380 + k * 120, 0), (1440 + k * 120, 0), (1240 + k * 120, 512), (1180 + k * 120, 512)], fill=lite if k % 2 else dark)
    elif i % 4 == 2:
        d.ellipse((1560, 70, 1930, 440), fill=lite if base != CREAM else GOLD)
        wave(d, w * 2, 350, 22, 420, dark, 520)
        wave(d, w * 2, 420, 18, 330, tuple(int(c * 0.7) for c in base), 520, 0.35)
    else:
        for k in range(5):
            wave(d, w * 2, 120 + k * 90, 26, 520, lite if k % 2 else dark, 520, k * 0.23)
    text(d, (700, 212), title, font('brush', 250), ink, spacing=16)
    text(d, (700, 410), sub, font('plain', 84), ink, spacing=10)
    return im.resize((w, h), Image.LANCZOS)


def sign():
    w, h = 2048, 320
    im = Image.new('RGB', (w, h), DEEP)
    d = ImageDraw.Draw(im)
    for y in range(0, h, 40):
        d.line([(0, y), (w, y)], fill=(8, 46, 56), width=3)
    d.rectangle((14, 14, w - 15, h - 15), outline=GOLD, width=5)
    ball_icon(d, 210, 160, 108, DEEP, CREAM)
    ball_icon(d, w - 210, 160, 108, DEEP, CREAM)
    text(d, (w / 2, 134), '海风足球馆', font('brush', 212), GOLD, spacing=44)
    text(d, (w / 2, 268), 'SEA  BREEZE  FOOTBALL  HALL', font('plain', 42), CREAM, spacing=9)
    return im


def mural():
    """Sunset over the bay: a palm, long waves, and a ball that has just been struck."""
    w, h = 1216, 704
    a = np.zeros((h, w, 3), np.float32)
    top, mid, low = np.array((16, 84, 100.)), np.array((242, 142, 92.)), np.array((250, 214, 150.))
    for y in range(h):
        t = min(1, y / (h * 0.62))
        a[y] = top + (mid - top) * min(1, t * 1.55) if t < 0.645 else mid + (low - mid) * ((t - 0.645) / 0.355)
    im = Image.fromarray(a.astype(np.uint8))
    d = ImageDraw.Draw(im)
    d.ellipse((740, 190, 1010, 460), fill=(253, 232, 180))
    for k, c in enumerate([(30, 128, 136), (20, 106, 118), (14, 84, 98), (10, 62, 76), (8, 48, 60)]):
        wave(d, w, 440 + k * 54, 15 + 3 * k, 330 - k * 16, c, h, k * 0.31)
        wave(d, w, 447 + k * 54, 15 + 3 * k, 330 - k * 16, tuple(int(x * 0.9) for x in c), h, k * 0.31)
    # palm
    trunk = [(150 + 46 * math.sin(t * 1.3), 704 - 470 * t) for t in np.linspace(0, 1, 20)]
    for i in range(19):
        d.line([trunk[i], trunk[i + 1]], fill=(28, 38, 40), width=int(26 - 12 * i / 19))
    tx, ty = trunk[-1]
    for ang in (-172, -146, -112, -72, -38, -10, 14, 194):
        r = math.radians(ang)
        pts = [(tx + math.cos(r) * 215 * t, ty + math.sin(r) * 150 * t + 150 * t * t) for t in np.linspace(0, 1, 14)]
        up = [(x, y - 5) for x, y in pts]
        dn = [(x - 6, y + 30 * math.sin(math.pi * min(1, i / 12))) for i, (x, y) in enumerate(pts)]
        d.polygon(up + dn[::-1], fill=(24, 42, 42))
    # the ball and its trail
    for k in range(5):
        d.line([(250 + 40 * k, 620 - 26 * k), (535, 345 + 20 * (k - 2))], fill=(250, 236, 206), width=5)
    ball_icon(d, 590, 300, 92, (16, 44, 54), (250, 244, 230))
    text(d, (760, 612), '向着大海，射门', font('brush', 104), (252, 240, 214), spacing=6)
    return im


def tactics():
    w, h = 512, 352
    im = Image.new('RGB', (w * 2, h * 2), (22, 92, 74))
    d = ImageDraw.Draw(im)
    c = (236, 242, 236)
    d.rectangle((50, 60, w * 2 - 50, h * 2 - 60), outline=c, width=5)
    d.line([(w, 60), (w, h * 2 - 60)], fill=c, width=5)
    d.ellipse((w - 90, h - 90, w + 90, h + 90), outline=c, width=5)
    for s in (0, 1):
        x = 50 if s == 0 else w * 2 - 50
        d.arc((x - 170, h - 170, x + 170, h + 170), -90 if s == 0 else 90, 90 if s == 0 else 270, fill=c, width=5)
    for (x, y, col) in ((190, 352, CORAL), (360, 190, CORAL), (370, 520, CORAL), (560, 330, CORAL), (840, 352, GOLD), (700, 210, GOLD), (690, 500, GOLD)):
        d.ellipse((x - 26, y - 26, x + 26, y + 26), fill=col, outline=c, width=4)

    def arrow(p, q, bend):
        pts = []
        for t in np.linspace(0, 1, 24):
            pts.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + bend * 4 * t * (1 - t)))
        d.line(pts, fill=(255, 248, 220), width=7)
        a = math.atan2(pts[-1][1] - pts[-3][1], pts[-1][0] - pts[-3][0])
        d.polygon([(q[0] + 26 * math.cos(a), q[1] + 26 * math.sin(a)), (q[0] + 18 * math.cos(a + 2.4), q[1] + 18 * math.sin(a + 2.4)), (q[0] + 18 * math.cos(a - 2.4), q[1] + 18 * math.sin(a - 2.4))], fill=(255, 248, 220))
    arrow((390, 170), (650, 130), -40)
    arrow((590, 330), (930, 300), -70)
    arrow((400, 540), (760, 600), 40)
    return im.resize((w, h), Image.LANCZOS)


def rules():
    w, h = 512, 352
    im = Image.new('RGB', (w * 2, h * 2), (246, 238, 220))
    d = ImageDraw.Draw(im)
    d.rectangle((18, 18, w * 2 - 18, h * 2 - 18), outline=TEAL, width=6)
    text(d, (w, 100), '来踢球吧', font('brush', 120), CORAL, spacing=12)
    for i, s in enumerate(['跑到球边，球就跟着你走', '按住射门蓄力，松开出脚', '东边球门：点球大战', '西边球门：限时打靶']):
        y = 236 + i * 108
        ball_icon(d, 120, y, 26, DEEP, (255, 255, 255))
        text(d, (180, y), s, font('plain', 62), DEEP, anchor='l')
    return im.resize((w, h), Image.LANCZOS)


def crest():
    im = Image.new('RGB', (640, 640), TEAL)
    d = ImageDraw.Draw(im)
    d.ellipse((20, 20, 620, 620), fill=CREAM)
    d.ellipse((44, 44, 596, 596), fill=DEEP)
    ball_icon(d, 320, 270, 150, DEEP, CREAM)
    for k in range(3):
        pts = [(x, 440 + k * 46 + 16 * math.sin(x / 34 + k)) for x in range(150 + k * 26, 491 - k * 26, 6)]
        d.line(pts, fill=(GOLD, CORAL, CREAM)[k], width=16)
    return im.resize((320, 320), Image.LANCZOS)


def vend():
    im = Image.new('RGB', (640, 768), (232, 96, 66))
    d = ImageDraw.Draw(im)
    wave(d, 640, 470, 26, 330, (18, 104, 112), 768)
    wave(d, 640, 560, 26, 300, (10, 54, 66), 768, 0.3)
    text(d, (320, 150), '冰爽', font('brush', 230), CREAM, spacing=6)
    text(d, (320, 340), '椰子水', font('brush', 150), GOLD, spacing=6)
    return im.resize((320, 384), Image.LANCZOS)


def ball():
    """Twelve pentagons and twenty hexagons, unrolled: cream leather, teal pentagons, a coral ring in every other hexagon."""
    w, h = 1024, 512
    phi = (1 + 5 ** 0.5) / 2
    ico = np.array([(0, s, t * phi) for s in (1, -1) for t in (1, -1)] + [(s, t * phi, 0) for s in (1, -1) for t in (1, -1)] + [(t * phi, 0, s) for s in (1, -1) for t in (1, -1)], float)
    ico /= np.linalg.norm(ico, axis=1)[:, None]
    hexa = []
    for i in range(12):
        for j in range(i + 1, 12):
            for k in range(j + 1, 12):
                if min(ico[i] @ ico[j], ico[j] @ ico[k], ico[i] @ ico[k]) > 0.4:
                    c = ico[i] + ico[j] + ico[k]
                    hexa.append(c / np.linalg.norm(c))
    hexa = np.array(hexa)
    v, u = np.mgrid[0:h, 0:w]
    th, ph = (v + 0.5) / h * np.pi, (u + 0.5) / w * 2 * np.pi
    p = np.stack([-np.cos(ph) * np.sin(th), np.cos(th), np.sin(ph) * np.sin(th)], axis=-1)      # as THREE.SphereGeometry maps it
    dist = np.concatenate([np.arccos(np.clip(p @ ico.T, -1, 1)) * 1.0 + 0.0635, np.arccos(np.clip(p @ hexa.T, -1, 1))], axis=-1)
    order = np.argsort(dist, axis=-1)
    first = order[..., 0]
    gap = np.take_along_axis(dist, order[..., 1:2], -1)[..., 0] - np.take_along_axis(dist, order[..., :1], -1)[..., 0]
    img = np.empty((h, w, 3), np.float32)
    img[:] = (246, 242, 232)
    pent = first < 12
    img[pent] = (18, 72, 84)
    d0 = np.take_along_axis(dist, order[..., :1], -1)[..., 0]
    ring = (~pent) & (d0 > 0.15) & (d0 < 0.21)
    img[ring] = (228, 96, 66)
    seam = np.clip(1 - gap / 0.03, 0, 1)[..., None]
    img = img * (1 - 0.62 * seam) + np.array((40, 40, 44)) * 0.62 * seam
    img *= (0.97 + 0.03 * np.random.RandomState(3).rand(h, w))[..., None]
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(os.path.join(OUT, 'artft_ball.webp'), quality=90, method=6)


def net():
    n = 256
    im = Image.new('L', (n * 2, n * 2), 0)
    d = ImageDraw.Draw(im)
    step = n * 2 // 8
    for k in range(9):
        d.line([(k * step, 0), (k * step, n * 2)], fill=255, width=7)
        d.line([(0, k * step), (n * 2, k * step)], fill=255, width=7)
        for j in range(9):
            d.ellipse((k * step - 7, j * step - 7, k * step + 7, j * step + 7), fill=255)
    a = im.resize((n, n), Image.LANCZOS)
    rgb = Image.new('RGB', (n, n), (244, 246, 244))
    rgb.putalpha(a)
    rgb.save(os.path.join(OUT, 'artft_net.webp'), quality=92, method=6, exact=True)


def main():
    os.makedirs(OUT, exist_ok=True)
    sheet = Image.new('RGB', (SIZE, SIZE), DEEP)
    for i in range(8):
        sheet.paste(ad(i), ART[f'ad{i}'][:2])
    for name, fn in (('sign', sign), ('mural', mural), ('tactics', tactics), ('rules', rules), ('crest', crest), ('vend', vend)):
        sheet.paste(fn(), ART[name][:2])
    sheet.save(os.path.join(OUT, 'artft_atlas.webp'), quality=90, method=6)
    ball()
    net()
    print('football pictures written to', OUT)


if __name__ == '__main__':
    main()
