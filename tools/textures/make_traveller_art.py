"""Paints public/textures/post.webp: what is printed on the things of tools/blender/scenery_traveller.py. Five luggage labels, the
lining of the lid, both sides of a postcard and a railway ticket; and public/ui/postcard.webp, the same card large enough to be read.

Run:  python tools/textures/make_traveller_art.py [photo.png]
`photo.png` is the view for the picture side, 3 : 2 (tools/shots, no HUD). Without it the picture of the last run is kept.
Where each picture lies is ART below, in pixels of the 1024 x 512 sheet from its upper left corner; scenery_traveller.py reads it.
Lettering: Ma Shan Zheng and LXGW WenKai, both SIL OFL 1.1.
"""
import math
import os
import random
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
W, H, K = 1024, 512, 4                                    # everything is drawn four times as large
ART = {
    'label1': (0, 0, 160, 160), 'label2': (164, 0, 160, 160), 'label3': (328, 0, 160, 160), 'label4': (492, 0, 160, 160), 'label5': (656, 0, 160, 160),
    'lining': (820, 0, 200, 160), 'front': (0, 168, 336, 224), 'back': (344, 168, 336, 224), 'ticket': (688, 168, 224, 112),
}
CREAM, INK, RED = '#f6ecd2', '#3b3a33', '#c4442f'


def font(kind, size):
    from make_carvings import font as f
    return f(kind, int(size))


def text(d, at, s, kind, size, fill, anchor='mm', **more):
    d.text(at, s, font=font(kind, size), fill=fill, anchor=anchor, **more)


def ring(im, cx, cy, r, s, kind, size, fill, top=True, spread=None):
    """Letters round the rim of a label."""
    step = spread or size * 1.12 / r
    for i, ch in enumerate(s):
        a = (i - (len(s) - 1) / 2) * step
        g = Image.new('RGBA', (int(size * 2),) * 2, (0, 0, 0, 0))
        ImageDraw.Draw(g).text((size, size), ch, font=font(kind, size), fill=fill, anchor='mm')
        g = g.rotate(-math.degrees(a) if top else math.degrees(a), Image.BICUBIC)
        x, y = cx + r * math.sin(a), cy + (-r if top else r) * math.cos(a)
        im.alpha_composite(g, (int(x - size), int(y - size)))


def paper(im, seed, strength=16):
    """Printed long ago: blotches, a crease or two, rubbed at the rim."""
    rng = random.Random(seed)
    w, h = im.size
    n = Image.effect_noise((w // 60 + 2, h // 60 + 2), 50).resize((w, h), Image.BICUBIC)
    n = Image.eval(n, lambda v: 255 - strength + int((v - 128) * strength / 128))
    fine = Image.eval(Image.effect_noise((w // 2, h // 2), 40).resize((w, h)), lambda v: 250 + int((v - 128) / 26))
    out = ImageChops.multiply(ImageChops.multiply(im.convert('RGB'), Image.merge('RGB', (n, n, n))), Image.merge('RGB', (fine,) * 3))
    d = ImageDraw.Draw(out, 'RGBA')
    for _ in range(2):
        x, y, a, l = rng.uniform(0, w), rng.uniform(0, h), rng.uniform(0, 3.1), rng.uniform(.2, .5) * w
        d.line([(x, y), (x + l * math.cos(a), y + l * math.sin(a))], fill=(255, 250, 235, 60), width=5)
    return out


def blank(name, bg):
    x, y, w, h = ART[name]
    im = Image.new('RGBA', (w * K, h * K), bg)
    return im, ImageDraw.Draw(im), w * K, h * K


def wave(d, x0, x1, y, amp, long, fill, width):
    d.line([(x, y + amp * math.sin((x - x0) / long * math.tau)) for x in range(int(x0), int(x1) + 1, 6)], fill=fill, width=width, joint='curve')


# ---------------------------------------------------------------- the five labels: hamlet, cable car, hotel, tea hill, the two peaks
def label1():
    im, d, w, h = blank('label1', '#2f7f94')
    c = w / 2
    d.ellipse([18, 18, w - 18, h - 18], fill=CREAM); d.ellipse([32, 32, w - 32, h - 32], fill='#2b7488'); d.ellipse([120, 120, w - 120, h - 120], fill=CREAM)
    # a fish over two waves
    d.polygon([(c - 128, 300), (c - 60, 250), (c + 30, 240), (c + 92, 292), (c + 30, 345), (c - 60, 338)], fill=RED)
    d.pieslice([c - 130, 236, c + 100, 350], 0, 360, fill=RED); d.polygon([(c - 105, 293), (c - 172, 240), (c - 158, 293), (c - 172, 346)], fill=RED)
    d.ellipse([c + 44, 268, c + 62, 286], fill=CREAM); d.arc([c - 10, 250, c + 50, 336], 110, 250, fill=CREAM, width=6)
    for i in range(4):
        d.arc([c - 80 + i * 22, 270, c - 50 + i * 22, 318], 120, 240, fill='#e98a6d', width=5)
    for k in (0, 1):
        wave(d, c - 150 + 24 * k, c + 150 - 24 * k, 385 + 34 * k, 9, 74, '#2b7488', 11)
    ring(im, c, h / 2, 243, '渔村站', 'wen', 74, CREAM, spread=.42)
    ring(im, c, h / 2, 243, '茶山小火车', 'wen', 46, '#cfe6e4', top=False, spread=.27)
    return im


def label2():
    im, d, w, h = blank('label2', '#e7b54a')
    d.rounded_rectangle([14, 78, w - 14, h - 78], 60, fill=CREAM); d.rounded_rectangle([28, 92, w - 28, h - 92], 48, fill='#e7b54a')
    d.polygon([(28, 430), (180, 250), (270, 340), (420, 178), (w - 28, 420), (w - 28, h - 150), (28, h - 150)], fill='#5c8a5a')
    d.polygon([(420, 178), (520, 322), (440, 300), (400, 350), (330, 275)], fill='#7ba66c')
    d.line([(28, 168), (w - 28, 330)], fill=INK, width=7)
    x, y = 212, 212
    d.line([(x, y), (x, y + 58)], fill=INK, width=9); d.rounded_rectangle([x - 74, y + 56, x + 74, y + 168], 22, fill=RED, outline=CREAM, width=7)
    for k in (-1, 0, 1):
        d.rounded_rectangle([x + k * 44 - 17, y + 74, x + k * 44 + 17, y + 116], 5, fill='#fdf6e2')
    d.rounded_rectangle([28, h - 208, w - 28, h - 92], 40, fill='#254b57'); d.rectangle([28, h - 208, w - 28, h - 160], fill='#254b57')
    text(d, (w / 2, h - 150), '听涛站', 'wen', 92, CREAM)
    return im


def label3():
    im, d, w, h = blank('label3', '#e8795a')
    # an arched window over the surf, as on the hotel's doors
    d.pieslice([40, 20, w - 40, w - 60], 180, 360, fill=CREAM); d.rectangle([40, w / 2 - 20, w - 40, h - 20], fill=CREAM)
    d.pieslice([56, 36, w - 56, w - 76], 180, 360, fill='#f2a57e'); d.rectangle([56, w / 2 - 20, w - 56, h - 200], fill='#f2a57e')
    c = w / 2
    d.ellipse([c - 92, 150, c + 92, 334], fill='#fbe3a2')
    d.rectangle([56, 330, w - 56, h - 200], fill='#2f8fa3')
    for k in range(3):
        wave(d, 56, w - 56, 350 + 30 * k, 8, 90 + 10 * k, '#bfe3df', 8)
    trunk = [(150, 440), (166, 340), (176, 270), (170, 210)]
    d.line(trunk, fill='#6a4630', width=17, joint='curve')
    for a in (-2.9, -2.35, -1.7, -1.05, -.45, .1):
        p = [(170 + t * 122 * math.cos(a), 210 + t * 100 * math.sin(a) + 62 * t * t) for t in [i / 8 for i in range(9)]]
        d.line(p, fill='#2f6b46', width=20, joint='curve')
    d.rectangle([56, h - 200, w - 56, h - 36], fill='#a53c33')
    text(d, (c, h - 145), '长浪滩酒店', 'wen', 82, CREAM); text(d, (c, h - 72), '四层 · 面朝大海', 'wen', 42, '#f6cfa9')
    return im


def label4():
    im, d, w, h = blank('label4', '#5d7f45')
    c = w / 2
    hexa = lambda r: [(c + r * math.cos(math.pi / 6 + i * math.pi / 3), c + r * math.sin(math.pi / 6 + i * math.pi / 3)) for i in range(6)]
    d.polygon(hexa(316), fill=CREAM); d.polygon(hexa(298), fill='#4b6c39'); d.polygon(hexa(282), fill='#dfe5b8')

    def leaf(a, l, b, fill):
        pts = [(t * l, b * math.sin(math.pi * t ** .8)) for t in [i / 16 for i in range(17)]]
        pts += [(x, -y) for x, y in reversed(pts)]
        R = lambda x, y: (c + x * math.cos(a) - y * math.sin(a), 350 + x * math.sin(a) + y * math.cos(a))
        d.polygon([R(*p) for p in pts], fill=fill); d.line([R(0, 0), R(l * .92, 0)], fill='#dfe5b8', width=6)
        for t in (.3, .45, .6, .75):
            for s in (-1, 1):
                d.line([R(l * t, 0), R(l * (t + .13), s * b * .62)], fill='#dfe5b8', width=4)
    leaf(-math.pi / 2 - .75, 200, 48, '#5d8a45'); leaf(-math.pi / 2 + .75, 200, 48, '#5d8a45'); leaf(-math.pi / 2, 232, 46, '#3f6f38')
    d.line([(c, 350), (c, 404)], fill='#3f6f38', width=12)
    text(d, (c, 466), '茶山站', 'wen', 94, '#33502a')
    return im


def label5():
    im, d, w, h = blank('label5', '#254b57')
    c = w / 2
    shield = [(60, 40), (w - 60, 40), (w - 60, 330), (w - 120, 470), (c, h - 24), (120, 470), (60, 330)]
    inner = [(c + (x - c) * .93, 320 + (y - 320) * .93) for x, y in shield]
    d.polygon(shield, fill=CREAM); d.polygon(inner, fill='#8fc7cf')
    mask = Image.new('L', im.size, 0); ImageDraw.Draw(mask).polygon(inner, fill=255)
    s = Image.new('RGBA', im.size, '#8fc7cf'); q = ImageDraw.Draw(s)
    q.ellipse([400, 92, 480, 172], fill='#fbe3a2')
    q.polygon([(90, 400), (188, 200), (228, 180), (262, 252), (300, 300), (372, 132), (400, 126), (446, 236), (560, 410)], fill='#5a5550')
    q.polygon([(372, 132), (400, 126), (446, 236), (560, 410), (440, 400), (396, 260)], fill='#3f3c3a'); q.polygon([(188, 200), (228, 180), (262, 252), (280, 400), (232, 300)], fill='#3f3c3a')
    q.rectangle([0, 392, w, h], fill='#25697c')
    for k in range(2):
        wave(q, 60, w - 60, 404 + 26 * k, 7, 84, '#cbe8e6', 7)
    im.paste(s, (0, 0), mask)
    d = ImageDraw.Draw(im); text(d, (c, 508), '双角岛', 'wen', 88, CREAM)
    return im


# ---------------------------------------------------------------- lining, ticket, postcard
def lining():
    im, d, w, h = blank('lining', '#f3ead3')
    n = 10
    s = w // n
    for i in range(0, n, 2):
        o = Image.new('RGBA', im.size, (0, 0, 0, 0)); q = ImageDraw.Draw(o)
        q.rectangle([i * s, 0, (i + 1) * s - 1, h], fill=(168, 60, 48, 120)); im.alpha_composite(o)
        o = Image.new('RGBA', im.size, (0, 0, 0, 0)); q = ImageDraw.Draw(o)
        q.rectangle([0, i * s, w, (i + 1) * s - 1], fill=(168, 60, 48, 120)); im.alpha_composite(o)
    d = ImageDraw.Draw(im)
    for x in range(0, w, 8):
        d.line([(x, 0), (x, h)], fill=(120, 80, 60, 22), width=2)
    return im


def ticket():
    """The day ticket of the little railway (Gauges.ts prints the same one)."""
    im, d, w, h = blank('ticket', '#f3e6c6')
    d.rectangle([22, 22, w - 22, h - 22], outline='#a8432f', width=7); d.rectangle([36, 36, w - 36, h - 36], outline='#a8432f', width=3)
    text(d, (w / 2, 112), '茶山小火车', 'wen', 104, '#8c3324'); text(d, (w / 2, 196), '全线通票 · 当日有效', 'wen', 46, '#8c3324')
    y, xs = 278, (190, 448, 706)
    d.line([(xs[0], y), (xs[2], y)], fill='#8c3324', width=9)
    for x, s in zip(xs, ('渔村', '茶山', '长浪滩')):
        d.ellipse([x - 24, y - 24, x + 24, y + 24], fill='#f3e6c6', outline='#8c3324', width=9); text(d, (x, y + 72), s, 'wen', 58, '#4a3324')
    return im


def hoof(d, x, y, s, fill):
    """The print of a cloven hoof."""
    for k in (-1, 1):
        pts = []
        for i in range(25):
            t = i / 24 * math.tau
            r = 1 - .16 * math.cos(t)
            pts.append((x + k * s * .30 + s * .25 * r * math.sin(t) - k * s * .06 * math.cos(t), y - s * .52 * math.cos(t) * (1.0 if math.cos(t) > 0 else .86)))
        d.polygon(pts, fill=fill)


def back(scale=1):
    w, h = ART['back'][2] * K * scale, ART['back'][3] * K * scale
    u = w / 1344
    im = Image.new('RGBA', (w, h), '#f7eed8')
    d = ImageDraw.Draw(im)
    d.line([(w * .56, 110 * u), (w * .56, h - 90 * u)], fill='#b9a98a', width=int(5 * u)); text(d, (w * .5, 56 * u), '明 信 片', 'wen', 44 * u, '#8c7a5a')
    for i, s in enumerate(('海很大。', '草一般。', '过几天就回。')):
        text(d, (96 * u, (218 + 138 * i) * u), s, 'kai', 118 * u, '#33506b', anchor='lm')
    blot = Image.new('RGBA', im.size, (0, 0, 0, 0)); q = ImageDraw.Draw(blot)
    hoof(q, 596 * u, 716 * u, 165 * u, (92, 66, 46, 225))
    im.alpha_composite(blot.rotate(-13, Image.BICUBIC, center=(596 * u, 716 * u)))
    d = ImageDraw.Draw(im)
    for i, s in enumerate(('崖顶', '羊群', '收')):
        y = (452 + 124 * i) * u
        text(d, (w * (.62 + .06 * i), y - 12 * u), s, 'kai', 100 * u, '#33506b', anchor='ls'); d.line([(w * .6, y), (w * .95, y)], fill='#b9a98a', width=int(4 * u))
    # the stamp with its perforated edge, and the postmark over it
    x0, y0, x1, y1 = 1076 * u, 84 * u, 1270 * u, 320 * u
    d.rectangle([x0, y0, x1, y1], fill='#fffaf0')
    for i in range(10):
        for x in (x0, x1):
            yy = y0 + (y1 - y0) * i / 9; d.ellipse([x - 7 * u, yy - 7 * u, x + 7 * u, yy + 7 * u], fill='#f7eed8')
    for i in range(9):
        for y in (y0, y1):
            xx = x0 + (x1 - x0) * i / 8; d.ellipse([xx - 7 * u, y - 7 * u, xx + 7 * u, y + 7 * u], fill='#f7eed8')
    st = label5().crop((86, 72, 554, 470)).resize((int(154 * u), int(140 * u)), Image.LANCZOS)
    im.paste(Image.new('RGBA', st.size, '#8fc7cf'), (int(1096 * u), int(106 * u))); im.alpha_composite(st, (int(1096 * u), int(106 * u)))
    text(d, (1173 * u, 280 * u), '八角', 'wen', 40 * u, '#8c3324')
    pm = Image.new('RGBA', im.size, (0, 0, 0, 0)); q = ImageDraw.Draw(pm)
    c, r = (1052 * u, 232 * u), 98 * u
    q.ellipse([c[0] - r, c[1] - r, c[0] + r, c[1] + r], outline=(40, 40, 46, 200), width=int(8 * u)); q.ellipse([c[0] - r * .66, c[1] - r * .66, c[0] + r * .66, c[1] + r * .66], outline=(40, 40, 46, 200), width=int(4 * u))
    text(q, c, '海邮', 'wen', 50 * u, (40, 40, 46, 210))
    for k in range(4):
        wave(q, c[0] + r + 6 * u, c[0] + r + 190 * u, c[1] - 54 * u + 36 * k * u, 9 * u, 78 * u, (40, 40, 46, 170), int(7 * u))
    im.alpha_composite(pm.rotate(9, Image.BICUBIC, center=c))
    return im


def front(photo):
    """The picture, a little faded, with a white rim and the name of the place."""
    w, h = photo.size
    im = photo.convert('RGB')
    warm = Image.blend(im, ImageChops.multiply(im, Image.new('RGB', im.size, (255, 240, 214))), .7)
    lift = Image.eval(warm, lambda v: int(18 + v * .93))
    out = Image.new('RGBA', (w, h), '#fbf5e6')
    b = round(h * .035)
    out.paste(lift.crop((b, b, w - b, h - b)), (b, b))
    u = w / 1344
    shade = Image.new('RGBA', out.size, (0, 0, 0, 0)); text(ImageDraw.Draw(shade), (w - 92 * u, h - 116 * u), '双角岛', 'kai', 150 * u, (20, 30, 40, 170), anchor='rm')
    out.alpha_composite(shade.filter(ImageFilter.GaussianBlur(7 * u)))
    text(ImageDraw.Draw(out), (w - 96 * u, h - 120 * u), '双角岛', 'kai', 150 * u, '#fff6df', anchor='rm')
    return out


if __name__ == '__main__':
    random.seed(7)
    sheet = Image.new('RGB', (W, H), '#f3e6c6')
    card = os.path.join(ROOT, 'public', 'ui', 'postcard.webp')

    def lay(name, im, aged=True):
        x, y, w, h = ART[name]
        sheet.paste((paper(im, name) if aged else im.convert('RGB')).resize((w, h), Image.LANCZOS), (x, y))
    for i, f in enumerate((label1, label2, label3, label4, label5)):
        lay(f'label{i + 1}', f())
    lay('lining', lining()); lay('ticket', ticket())
    # the card to be read: picture above, writing below, 960 x 640 each
    if len(sys.argv) > 1:
        shot = Image.open(sys.argv[1]).convert('RGB'); w, h = shot.size
        w2 = min(w, h * 3 // 2); h2 = w2 * 2 // 3
        face = front(shot.crop(((w - w2) // 2, (h - h2) // 2, (w + w2) // 2, (h + h2) // 2)).resize((1920, 1280), Image.LANCZOS)).convert('RGB')
    else:
        face = Image.open(card).convert('RGB').crop((0, 0, 960, 640))
    behind = paper(back(), 'back', 7)
    both = Image.new('RGB', (960, 1280)); both.paste(face.resize((960, 640), Image.LANCZOS), (0, 0)); both.paste(behind.resize((960, 640), Image.LANCZOS), (0, 640))
    os.makedirs(os.path.dirname(card), exist_ok=True)
    both.save(card, quality=84, method=6)
    lay('front', face, False); lay('back', behind, False)
    out = os.path.join(ROOT, 'public', 'textures', 'post.webp')
    sheet.save(out, quality=90, method=6)
    for p in (out, card):
        print(os.path.relpath(p, ROOT), os.path.getsize(p) // 1024, 'KB')
