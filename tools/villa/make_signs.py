"""Paints the name boards and menus of the public buildings: python tools/villa/make_signs.py

Writes public/villa/mat/art21..35.webp (materials sign_* and menu_* in materials.py). The lettering uses
Ma Shan Zheng and LXGW WenKai TC (both SIL OFL 1.1, the fonts of the M atlas), downloaded into a cache folder.
The dishes on the menus are the ones the game serves: keep them in step with src/game/dining/menus.ts.
"""
import os
import tempfile
import urllib.request

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'villa', 'mat'))
CACHE = os.environ.get('ATLAS_FONT_CACHE', os.path.join(tempfile.gettempdir(), 'atlas-fonts'))
SRC = {
    'brush': ('MaShanZheng-Regular.ttf', 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/mashanzheng/MaShanZheng-Regular.ttf'),
    'kai': ('LXGWWenKaiTC-Bold.ttf', 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/lxgwwenkaitc/LXGWWenKaiTC-Bold.ttf'),
}
GOLD = (226, 186, 104)
CREAM = (240, 232, 214)
CHALK = (232, 230, 220)


def font(kind, size):
    name, url = SRC[kind]
    path = os.path.join(CACHE, name)
    if not os.path.exists(path):
        os.makedirs(CACHE, exist_ok=True)
        urllib.request.urlretrieve(url, path)
    return ImageFont.truetype(path, size)


def grain(img, seed, amount=5):
    rs = np.random.RandomState(seed)
    a = np.asarray(img).astype(np.int16)
    n = rs.normal(0, amount, a.shape[:2])
    n = np.asarray(Image.fromarray(np.clip(n + 128, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.int16) - 128
    return Image.fromarray(np.clip(a + n[..., None] * 2, 0, 255).astype(np.uint8))


def board(w, h, base, seed, streak=10):
    """Lacquered or painted board with a faint horizontal grain."""
    rs = np.random.RandomState(seed)
    s = rs.normal(0, 1, (h // 3, 8))
    s = np.asarray(Image.fromarray(((s - s.min()) / (s.max() - s.min()) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(float) / 255 - 0.5
    a = np.clip(np.array(base, float)[None, None, :] + s[..., None] * streak, 0, 255)
    return Image.fromarray(a.astype(np.uint8))


def centred(d, xy, text, f, fill, spacing=0):
    """Draw text centred on xy, letter by letter so that wide spacing is possible."""
    widths = [d.textlength(ch, font=f) for ch in text]
    total = sum(widths) + spacing * (len(text) - 1)
    x = xy[0] - total / 2
    for ch, wch in zip(text, widths):
        d.text((x, xy[1]), ch, font=f, fill=fill, anchor='lm')
        x += wch + spacing


def sign(n, text, sub, size, base, ink, seed):
    w, h = size
    im = board(w, h, base, seed)
    d = ImageDraw.Draw(im)
    d.rectangle((10, 10, w - 11, h - 11), outline=ink, width=3)
    d.rectangle((18, 18, w - 19, h - 19), outline=tuple(int(c * 0.7) for c in ink), width=1)
    fs = int(h * 0.56)
    centred(d, (w / 2, h * (0.43 if sub else 0.5)), text, font('brush', fs), ink, spacing=fs * 0.16)
    if sub:
        centred(d, (w / 2, h * 0.82), sub, font('kai', int(h * 0.105)), tuple(int(c * 0.88) for c in ink), spacing=h * 0.03)
    grain(im, n).save(os.path.join(OUT, f'art{n}.webp'), quality=90, method=6)


def menu(n, title, sub, cols, size, base, seed, note=None):
    """Chalkboard menu. `cols` is a list of (heading, [dish, ...])."""
    w, h = size
    im = board(w, h, base, seed, streak=7)
    # chalk dust
    rs = np.random.RandomState(seed)
    dust = Image.new('L', (w, h), 0)
    dd = ImageDraw.Draw(dust)
    for _ in range(40):
        x, y = rs.randint(0, w), rs.randint(0, h)
        dd.ellipse((x - rs.randint(40, 160), y - rs.randint(20, 60), x + rs.randint(40, 160), y + rs.randint(20, 60)), fill=rs.randint(6, 20))
    im = Image.composite(Image.new('RGB', (w, h), CHALK), im, dust.filter(ImageFilter.GaussianBlur(40)))
    d = ImageDraw.Draw(im)
    ft = font('brush', int(h * 0.15))
    centred(d, (w / 2, h * 0.115), title, ft, CHALK, spacing=h * 0.03)
    centred(d, (w / 2, h * 0.215), sub, font('kai', int(h * 0.04)), (214, 190, 120), spacing=h * 0.012)
    d.line([(w * 0.08, h * 0.26), (w * 0.92, h * 0.26)], fill=CHALK, width=3)
    cw = (w * 0.88) / len(cols)
    rows = max(len(c[1]) for c in cols)
    y1 = h * (0.9 if note else 0.95)
    step = min(h * 0.105, (y1 - h * 0.4) / rows)
    fh, fd = font('kai', int(step * 0.62)), font('kai', int(step * 0.56))
    for i, (head, dishes) in enumerate(cols):
        x0 = w * 0.06 + i * cw
        d.text((x0 + cw / 2, h * 0.325), head, font=fh, fill=(236, 190, 110), anchor='mm')
        for j, dish in enumerate(dishes):
            y = h * 0.42 + j * step
            d.ellipse((x0 + cw * 0.08 - 5, y - 5, x0 + cw * 0.08 + 5, y + 5), fill=(226, 128, 104))
            d.text((x0 + cw * 0.14, y), dish, font=fd, fill=CHALK, anchor='lm')
    if note:
        centred(d, (w / 2, h * 0.945), note, font('kai', int(h * 0.036)), (190, 200, 190), spacing=2)
    im = im.filter(ImageFilter.GaussianBlur(0.5))
    grain(im, n, 4).save(os.path.join(OUT, f'art{n}.webp'), quality=90, method=6)


def chart(n, size, seed):
    """Painted board for the surf house: how a wave is ridden, in five little pictures."""
    w, h = size
    im = board(w, h, (238, 230, 208), seed, streak=8)
    d = ImageDraw.Draw(im)
    ink, sea, foam = (32, 78, 92), (60, 146, 160), (250, 250, 244)
    centred(d, (w / 2, h * 0.12), '冲浪五步', font('brush', int(h * 0.15)), ink, spacing=h * 0.03)
    steps = ['看浪', '追浪', '起乘', '转向', '收板']
    cw = w * 0.92 / 5
    for i, name in enumerate(steps):
        x0 = w * 0.04 + i * cw
        x1, base = x0 + cw * 0.94, h * 0.8
        peak = (0.1, 0.17, 0.3, 0.32, 0.14)[i] * h
        top = [(x0 + (x1 - x0) * k / 40, base - peak * np.exp(-((k / 40 - 0.62) / (0.24 if k < 25 else 0.13)) ** 2)) for k in range(41)]
        d.polygon(top + [(x1, h * 0.84), (x0, h * 0.84)], fill=sea)
        d.line(top, fill=foam, width=6)
        k, lean, stand = ((8, 0.0, 0), (13, -0.12, 0), (17, -0.3, 1), (20, -0.5, 1), (8, 0.05, 1))[i]      # the board, and whoever is on it
        bx, by = top[k][0], top[k][1] - 7
        c, sn, L = np.cos(lean), np.sin(lean), cw * 0.17
        d.line([(bx - c * L, by - sn * L), (bx + c * L, by + sn * L)], fill=(222, 104, 74), width=9)
        if stand:
            d.line([(bx - 9, by), (bx - 2, by - 22), (bx + 9, by)], fill=ink, width=6)
            d.line([(bx - 2, by - 22), (bx + 3, by - 46)], fill=ink, width=8)
            d.line([(bx - 22, by - 34), (bx + 2, by - 41), (bx + 26, by - 38)], fill=ink, width=5)
            d.ellipse((bx - 4, by - 62, bx + 12, by - 46), fill=ink)
        else:
            d.line([(bx - 24, by - 7), (bx + 12, by - 10)], fill=ink, width=8)
            d.ellipse((bx + 12, by - 22, bx + 27, by - 7), fill=ink)
        centred(d, ((x0 + x1) / 2, h * 0.92), name, font('kai', int(h * 0.08)), ink, spacing=4)
    grain(im.filter(ImageFilter.GaussianBlur(0.6)), n, 4).save(os.path.join(OUT, f'art{n}.webp'), quality=90, method=6)


def couplet(n, lines, size, ground, ink, seed):
    """A pair of upright boards side by side (right one first, as they are read), one character below the other."""
    w, h = size
    im = Image.new('RGB', (w, h), ground)
    d = ImageDraw.Draw(im)
    for i, line in enumerate(lines):
        x0, x1 = (w / 2, w) if i == 0 else (0, w / 2)
        d.rounded_rectangle((x0 + 12, 12, x1 - 12, h - 12), 14, outline=ink, width=4)
        step = (h - 110) / len(line)
        for k, c in enumerate(line):
            centred(d, ((x0 + x1) / 2, 55 + step * (k + 0.5)), c, font('brush', int(step * 0.92)), ink)
    grain(im.filter(ImageFilter.GaussianBlur(0.6)), seed, 4).save(os.path.join(OUT, f'art{n}.webp'), quality=90, method=6)


def main():
    os.makedirs(OUT, exist_ok=True)
    sign(21, '望潮餐厅', 'TIDEWATCH  ·  海鲜与炭烤', (1024, 256), (22, 52, 62), GOLD, 1)
    sign(22, '山茶咖啡馆', 'CAMELLIA  COFFEE', (1024, 256), (232, 224, 204), (46, 78, 58), 2)
    sign(23, '长浪滩酒店', 'LONG  SWELL  BEACH  HOTEL', (1024, 240), (30, 34, 44), GOLD, 3)
    sign(24, '海岛小店', None, (768, 208), (196, 92, 70), CREAM, 4)
    sign(25, '屋顶酒吧', None, (768, 208), (26, 30, 38), (240, 170, 110), 5)
    hint = '坐到桌边，按 E 点餐'
    menu(26, '今日菜单', '望 潮 餐 厅', [('主菜', ['椰香咖喱虾', '清蒸石斑鱼', '海鲜炒饭', '炭烤牛排']), ('甜品和饮品', ['热带水果沙拉', '芒果冰沙', '冰镇椰子汁', '茉莉花茶'])],
         (1024, 624), (30, 44, 40), 6, hint)
    menu(27, '山茶咖啡', '现 磨 咖 啡 · 手 作 甜 点', [('咖啡', ['拿铁咖啡', '美式咖啡', '抹茶拿铁']), ('冷饮', ['冰柠檬茶', '芒果冰沙']), ('甜点', ['草莓蛋糕', '提拉米苏', '牛角面包'])],
         (1280, 536), (34, 36, 40), 7, hint)
    menu(28, '酒水单', '特 调 无 酒 精', [('', ['落日特调', '蓝色泻湖', '椰林飘香', '鲜榨橙汁', '热带果盘', '炸薯条'])], (640, 800), (26, 28, 36), 8, '坐到吧台边，按 E 点单')
    sign(33, '篝火木屋', 'CAMPFIRE  LODGE', (1024, 256), (92, 62, 38), (244, 226, 188), 12)
    sign(29, '冲浪小屋', 'LONG  SWELL  SURF  HOUSE', (1024, 256), (226, 236, 232), (24, 104, 118), 9)
    sign(30, '浪花吧', None, (768, 208), (24, 104, 118), CREAM, 10)
    menu(31, '浪花吧', '光 脚 也 欢 迎', [('', ['冰镇椰子汁', '芒果冰沙', '椰林飘香', '蓝色泻湖', '热带果盘', '炸薯条'])], (640, 800), (24, 62, 70), 11, '坐到吧台边，按 E 点单')
    chart(32, (1024, 512), 12)
    sign(34, '林风阁', None, (768, 256), (30, 24, 20), GOLD, 13)
    couplet(35, ('林深棋响静', '檐阔海风清'), (400, 1000), (30, 24, 20), GOLD, 14)
    print('signs and menus written to', OUT)


if __name__ == '__main__':
    main()
