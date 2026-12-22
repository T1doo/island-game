"""Paints the boards of the pottery: python tools/villa/make_pottery_art.py

Writes public/villa/mat/art60..63.webp (sign_kiln, kiln_chart, glaze_chart, noren_kiln in materials.py) with the fonts
and helpers of make_signs.py and make_tea_art.py.
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from make_signs import CHALK, board, centred, font, grain
from make_tea_art import INK, down, save, seal, silk

GLAZES = (('青釉', '雨后的竹林', (97, 143, 112)), ('天青', '云破处的天', (115, 168, 189)), ('白釉', '像月光', (237, 237, 230)), ('铁釉', '盏里有兔毫', (22, 12, 8)),
          ('青花', '先画再上釉', (22, 40, 110)), ('窑变红', '出窑才知道', (124, 14, 18)))


def sign():
    w, h = 1024, 312
    im = board(w, h, (92, 62, 42), 12, 26)
    d = ImageDraw.Draw(im)
    f = font('brush', 214)
    for dx, dy, c in ((5, 6, (38, 23, 14)), (0, 0, (240, 230, 208))):                 # cut into the wood and whitened
        centred(d, (w / 2 - 34 + dx, h / 2 + dy), '溪山窑', f, c, spacing=38)
    seal(d, w - 150, h - 150, 92, '泥火成器')
    save(grain(im, 3, 4), 60, 90)


def chart():
    """Blackboard with the curve of a firing."""
    w, h = 768, 576
    im = board(w, h, (38, 46, 43), 5, 8)
    d = ImageDraw.Draw(im)
    k = lambda s: font('kai', s)                                                      # noqa: E731
    centred(d, (w / 2, 56), '龙窑烧成记', font('brush', 62), CHALK, 8)
    x0, y0, x1, y1 = 104, 470, 706, 120
    d.line((x0, y1, x0, y0, x1, y0), fill=CHALK, width=4)
    for t, name in ((600, '六百'), (900, '九百'), (1300, '一千三')):
        y = y0 - (y0 - y1) * t / 1400
        d.line((x0 - 8, y, x0, y), fill=CHALK, width=3)
        d.text((x0 - 14, y), name, font=k(22), fill=CHALK, anchor='rm')
        for x in range(x0 + 10, x1, 16):
            d.line((x, y, x + 6, y), fill=(96, 104, 100), width=2)
    p = [(0, 0), (0.22, 430), (0.42, 820), (0.55, 980), (0.7, 1230), (0.8, 1300), (0.88, 1300), (1, 900)]
    q = np.linspace(0, 1, 80)
    y = np.interp(q, [a for a, _ in p], [b for _, b in p])
    pts = [(x0 + (x1 - x0) * a, y0 - (y0 - y1) * b / 1400) for a, b in zip(q, y)]
    d.line(pts, fill=(238, 164, 96), width=7, joint='curve')
    for x, s in ((0.17, '小火'), (0.46, '中火'), (0.72, '大火'), (0.95, '封窑')):
        d.text((x0 + (x1 - x0) * x, y0 + 32), s, font=k(30), fill=CHALK, anchor='mm')
    d.text((x0 + 250, y1 + 24), '火要稳，柴要匀', font=k(30), fill=(238, 200, 130), anchor='mm')
    im = im.filter(ImageFilter.GaussianBlur(0.6))
    save(grain(im, 7, 7), 61)


def glazes():
    w, h = 1024, 512
    im = Image.fromarray(silk(w, h, (228, 219, 199), 9).clip(0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    centred(d, (w / 2, 52), '六种釉', font('brush', 64), INK, 14)
    for i, (n, note, c) in enumerate(GLAZES):
        x = 92 + i * 168
        d.rounded_rectangle((x - 62, 104, x + 62, 338), 14, fill=(148, 104, 78))
        d.rounded_rectangle((x - 62, 104, x + 62, 300), 14, fill=c)
        for q in range(-60, 61, 6):                                                   # the glaze ends in drops
            r = 9 + (q * 7 + i * 13) % 17
            d.ellipse((x + q - 5, 292, x + q + 5, 296 + r), fill=c)
        lite = tuple(min(255, int(v * 0.6 + 100)) for v in c)
        d.rounded_rectangle((x - 48, 120, x - 38, 250), 5, fill=lite)
        d.text((x, 376), n, font=font('kai', 40), fill=INK, anchor='mm')
        d.text((x, 422), note, font=font('kai', 25), fill=(92, 80, 66), anchor='mm')
    save(grain(im, 4, 3), 62)


def noren():
    w, h = 1024, 432
    a = silk(w, h, (52, 74, 104), 6)
    im = Image.fromarray(a.clip(0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    for x, ch in ((w * 0.25, '泥'), (w * 0.75, '火')):
        d.ellipse((x - 140, 76, x + 140, 356), outline=(232, 226, 210), width=10)
        d.text((x, 214), ch, font=font('brush', 210), fill=(236, 230, 214), anchor='mm')
    save(grain(im, 8, 6), 63)


if __name__ == '__main__':
    sign()
    chart()
    glazes()
    noren()
