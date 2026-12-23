"""
Turns the raw shots of tools/splash/shoot.mjs into the files of the start screen.

  pip install pillow numpy fonttools brotli
  python3 tools/splash/build.py            everything
  python3 tools/splash/build.py font       only the font: after changing words on the start screen

  public/ui/splash/island.webp, island-1600.webp   the picture (computers, phones)
  public/ui/splash/mask.webp                       red = sea, green = sky, blue = where the clouds may drift (away from the land)
  public/ui/splash/ship.webp                       远航号 on her own
  public/icons/icon-*.png, android/…/ic_launcher_foreground.png    the app icon, in the same evening light
  public/fonts/splash.woff2                        LXGW WenKai Medium with only the characters the start screen uses
  island.html                                       the brushed title between the <!-- title --> marks (Ma Shan Zheng)
"""
import os, re, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SHOTS, OUT = os.path.join(ROOT, 'shots', 'splash'), os.path.join(ROOT, 'public', 'ui', 'splash')
sys.path.insert(0, os.path.join(ROOT, 'tools', 'map'))
import build_fonts                                       # noqa: E402  (downloads the source fonts)

HORIZON = 0.5505
W, H = 2560, 1440


def shot(name, size=(W, H)):
    return Image.open(os.path.join(SHOTS, name + '.png')).convert('RGB').resize(size, Image.LANCZOS)


def smooth(a, lo, hi):
    t = np.clip((a - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def masks():
    """Sea and sky by what changes when the game leaves them out."""
    w, h = 1280, 720
    view, nosea, nosky = (np.asarray(shot(n, (w, h)), np.int16) for n in ('view', 'nosea', 'nosky'))
    changed = np.abs(view - nosea).max(2) > 14
    sea = np.zeros((h, w), np.uint8)
    top = int(h * HORIZON) + 1
    for x in range(w):                                   # up from the bottom until the water ends
        y = h - 1
        while y > top and changed[max(top, y - 7):y + 1, max(0, x - 2):x + 3].any():
            y -= 1
        sea[y + (2 if y > top + 2 else 0):, x] = 255
    sea[top:int(h * 0.58), :int(w * 0.35)] = 255         # out there the glare of the sun hides the difference; it is all water
    # the point of the bay: jetties and dark wet sand confuse the difference, so the waterline is given by hand
    for x in range(int(w * 0.36), int(w * 0.46)):
        y = int(h * np.interp(x / w, [0.36, 0.425, 0.4258, 0.4414, 0.457], [0.5605, 0.566, 0.5795, 0.5862, 0.5902]))
        sea[y:, x] = 255; sea[:y, x] = 0
    sky = ((np.abs(view - nosky).max(2) > 46) * 255).astype(np.uint8)
    sky[top - 1:] = 0
    sea = Image.fromarray(sea).filter(ImageFilter.MedianFilter(5))
    sky = Image.fromarray(sky).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MinFilter(3))
    return sea, sky


def picture(sea, sky):
    a = np.asarray(shot('view'), np.uint8)
    full = lambda m: np.asarray(m.resize((W, H), Image.BICUBIC), np.uint8)
    land = 255 - np.maximum(full(sea), full(sky))
    land[:, :int(0.355 * W)] = 0                         # nothing but sea and sky (and the lighthouse, fine as it is)
    ys, xs = np.nonzero(land)
    y0, y1 = ys.min(), ys.max() + 1
    # the land stands against the light: greens go to olive and plum, lit leaves catch the orange of the sky
    part = a[y0:y1].astype(np.float32) / 255
    lum = part @ np.array([0.3, 0.55, 0.15], np.float32)
    dark, mid, lit = (np.array(c, np.float32) / 255 for c in ((34, 12, 34), (98, 50, 38), (246, 150, 78)))
    k = smooth(lum, 0.02, 0.27)[..., None]; k2 = smooth(lum, 0.2, 0.52)[..., None]
    tone = dark * (1 - k) + mid * k
    tone = tone * (1 - k2) + lit * k2
    out = part * 0.42 + tone * 0.62
    # evening haze gathers towards the horizon and the sun
    yy = (np.arange(y0, y1) / H)[:, None]; xx = (np.arange(W) / W)[None]
    haze = np.clip(1 - np.abs(yy - HORIZON) / 0.13, 0, 1) * (0.03 + 0.2 * (1 - smooth(xx, 0.36, 0.95)))
    out = out * (1 - haze[..., None]) + np.array([244, 128, 62], np.float32) / 255 * haze[..., None]
    m = land[y0:y1, :, None].astype(np.float32) / 255
    a = a.copy()
    a[y0:y1] = np.clip((part * (1 - m) + out * m) * 255 + 0.5, 0, 255).astype(np.uint8)
    return Image.fromarray(a)


def lamps(im):
    """The village lights its lamps: warm points under the palms, each with a streak on the water where it is near enough."""
    rng = np.random.default_rng(7)
    q = 4
    glow = Image.new('RGB', (W // q, H // q)); d = ImageDraw.Draw(glow)
    core = Image.new('RGB', (W, H)); c = ImageDraw.Draw(core)
    spots = [(0.4365, 0.5615), (0.4440, 0.5625), (0.4485, 0.5640), (0.4555, 0.5640), (0.4640, 0.5605), (0.4710, 0.5590), (0.4835, 0.5655), (0.4910, 0.5672), (0.5060, 0.5700),
             (0.5205, 0.5745), (0.5530, 0.5795), (0.5960, 0.5830), (0.6640, 0.5850), (0.7730, 0.5885)]
    for x, y in spots:
        x, y = x * W, (y - 0.004) * H
        r = 1.3 + rng.random() * 1.3
        c.ellipse((x - r, y - r, x + r, y + r), fill=(255, 226, 160))
        for s, v in ((5.5, 70), (2.6, 150)):
            d.ellipse(((x / q - s), (y / q - s), (x / q + s), (y / q + s)), fill=(v, int(v * 0.62), int(v * 0.26)))
    glow = glow.filter(ImageFilter.GaussianBlur(3.2)).resize((W, H), Image.BICUBIC)
    core = core.filter(ImageFilter.GaussianBlur(0.9))
    box = (int(0.42 * W), int(0.52 * H), W, int(0.62 * H))
    a, g, k = (np.asarray(i.crop(box), np.uint16) for i in (im, glow, core))
    im.paste(Image.fromarray((255 - (255 - a) * (255 - np.minimum(g + k, 255)) // 255).astype(np.uint8)), box)
    return im


def ship():
    """Her outline is the difference between the shot on black and the one on white; the colours come from the graded view."""
    big = Image.open(os.path.join(SHOTS, 'ship-black.png')).size
    box = (int(0.2 * big[0]), int(0.4 * big[1]), int(0.4 * big[0]), int(0.68 * big[1]))
    b, w, v = (np.asarray(Image.open(os.path.join(SHOTS, n + '.png')).convert('RGB').crop(box), np.float32) / 255 for n in ('ship-black', 'ship-white', 'ship'))
    alpha = np.clip(1 - (w - b).mean(2), 0, 1)
    solid = alpha > 0.03
    ys, xs = np.nonzero(solid)
    # below the water line the hull is under the sea
    water = int(round((0.5996 * big[1]) - box[1]))
    x0, x1, y0, y1 = xs.min() - 4, xs.max() + 5, ys.min() - 4, min(ys.max() + 1, water)
    alpha, b, v = alpha[y0:y1, x0:x1], b[y0:y1, x0:x1], v[y0:y1, x0:x1]
    own = b / np.maximum(alpha, 0.05)[..., None]          # her colour without the sky shining through the thin ropes
    k = smooth(alpha, 0.75, 0.98)[..., None]
    col = v * k + own * 0.5 * (1 - k)
    lum = col @ np.array([0.3, 0.55, 0.15], np.float32)
    h, wd = lum.shape
    # sails with the sun behind them glow; the hull stays dark
    sail = smooth(lum, 0.30, 0.52)[..., None]
    up = 1 - np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
    cloth = np.array([255, 186, 120], np.float32) / 255 * (0.62 + 0.5 * lum[..., None]) * (0.86 + 0.18 * up)
    hull = col * np.array([1.0, 0.72, 0.66], np.float32) + np.array([0.09, 0.02, 0.05], np.float32)
    col = hull * (1 - sail) + (cloth * 0.72 + col * 0.28) * sail
    foot = np.clip((h - np.arange(h)) / 5, 0, 1)[:, None]  # a soft edge where she meets the water
    rgba = np.dstack([np.clip(col, 0, 1), alpha * foot])
    # the shots have hard edges: scaled down with the alpha multiplied in, the ropes and sails come out clean
    small = (int(round(wd * W / big[0])), int(round(h * W / big[0])))
    pre = [Image.fromarray((rgba[..., i] * (rgba[..., 3] if i < 3 else 1)).astype(np.float32)).resize(small, Image.LANCZOS) for i in range(4)]
    pre = np.dstack([np.asarray(c) for c in pre]); pre[..., :3] /= np.maximum(pre[..., 3:], 1e-3)
    im = Image.fromarray((np.clip(pre, 0, 1) * 255 + 0.5).astype(np.uint8))
    left, top = (box[0] + x0) / big[0], (box[1] + y0) / big[1]
    size = (wd / big[0], h / big[1])
    im.save(os.path.join(OUT, 'ship.webp'), quality=88, method=6)
    big_im = Image.fromarray((rgba * 255 + 0.5).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.5))
    print('ship box: left %.2f%%  top %.2f%%  width %.2f%%  height %.2f%%' % (left * 100, top * 100, size[0] * 100, size[1] * 100), im.size)
    return big_im


KAI = 'https://cdn.jsdelivr.net/gh/lxgw/LxgwWenKai@v1.510/fonts/TTF/LXGWWenKai-Medium.ttf'      # SIL OFL 1.1, the mainland forms


def icons(large):
    """The app icon: 远航号 crossing the sun, from the same shots. Drawn once at 1024 with room around the ship, because phones cut icons to a circle."""
    n = 1024
    a = np.asarray(Image.open(os.path.join(SHOTS, 'view.png')).convert('RGB').resize((W, H), Image.LANCZOS))
    # the sky and the sea beside the sun, stretched upwards so that the violet of the upper sky comes in
    y = np.arange(n) / n
    rows = np.interp(y, [0, 0.60, 1.0], [0.02, HORIZON, 0.93]) * H
    cols = (0.30 + 0.045 * np.arange(n) / n) * W
    plain = a[np.clip(rows, 0, H - 1).astype(int)][:, np.clip(cols, 0, W - 1).astype(int)]
    sky = Image.fromarray(plain).filter(ImageFilter.GaussianBlur(9))
    sea = np.asarray(Image.fromarray(a[int(HORIZON * H) + 6:, int(0.23 * W):int(0.345 * W)]).resize((n, n - int(0.60 * n)), Image.LANCZOS))
    im = np.asarray(sky).copy(); im[int(0.60 * n):] = sea
    im = im.astype(np.float32) / 255
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) / n
    d = np.hypot(xx - 0.5, yy - 0.44)
    over = (yy < 0.60)[..., None]
    halo = (np.exp(-(d / 0.30) ** 2) * 0.62)[..., None]
    im = np.where(over, im * (1 - halo) + np.array([1.0, 0.80, 0.46], np.float32) * halo, im)
    disc = smooth(0.236 - d, 0, 0.004)[..., None]
    im = np.where(over, im * (1 - disc) + (np.array([1.0, 0.955, 0.80], np.float32) - (yy[..., None] - 0.2) * np.array([0, 0.24, 0.62], np.float32)) * disc, im)
    # the sun's path on the water, broken into bars
    e = np.clip((yy - 0.60) / 0.40, 0, 1)
    wave = np.sin(yy * 330 / (0.55 + e)) * 0.5 + np.sin(yy * 121 + xx * 9) * 0.5
    path = np.exp(-((xx - 0.5) / (0.10 + 0.13 * e + 0.03 * wave)) ** 4) * np.clip(0.55 + 0.6 * wave, 0, 1) * (1 - e * 0.55)
    path = np.where(yy >= 0.60, path, 0)[..., None] * 0.85
    im = im * (1 - path) + np.array([1.0, 0.86, 0.52], np.float32) * path
    im = Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).convert('RGBA')
    s = large
    w = int(n * 0.60); h = int(s.height * w / s.width)
    s = s.resize((w, h), Image.LANCZOS)
    mirror = s.transpose(Image.FLIP_TOP_BOTTOM).resize((w, int(h * 0.5))).filter(ImageFilter.GaussianBlur(3))
    m = np.asarray(mirror).copy(); m[..., :3] = (m[..., :3] * 0.4).astype(np.uint8)
    m[..., 3] = (m[..., 3] * np.linspace(0.5, 0, m.shape[0])[:, None]).astype(np.uint8)
    foot = int(n * 0.665); left = (n - w) // 2
    im.alpha_composite(Image.fromarray(m), (left, foot - 4)); im.alpha_composite(s, (left, foot - h))
    im = im.convert('RGB')
    # web: a tighter crop; Android's layer is 108 units wide of which a circle of 72 is always seen
    web = im.crop((int(n * 0.13), int(n * 0.11), int(n * 0.87), int(n * 0.85)))
    for px in (180, 192, 512):
        web.resize((px, px), Image.LANCZOS).save(os.path.join(ROOT, 'public', 'icons', 'icon-%d.png' % px), optimize=True)
    for dpi, px in (('mdpi', 108), ('hdpi', 162), ('xhdpi', 216), ('xxhdpi', 324), ('xxxhdpi', 432)):
        im.resize((px, px), Image.LANCZOS).save(os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res', 'mipmap-' + dpi, 'ic_launcher_foreground.png'), optimize=True)


def words():
    text = open(os.path.join(ROOT, 'island.html'), encoding='utf-8').read()
    for f in ('src/ui/splash/Splash.ts', 'src/main.ts', 'src/core/Assets.ts', 'src/app/AppShell.ts', 'src/ui/Touch.ts'):
        body = open(os.path.join(ROOT, f), encoding='utf-8').read()
        text += ''.join(re.findall(r"'[^'\n]*'|`[^`]*`", body))
    build_fonts.SRC['splash'] = ('LXGWWenKai-Medium.ttf', KAI)
    build_fonts.build('splash', ''.join(sorted(set(build_fonts.CJK.findall(text)))), 'splash.woff2')


def title():
    font = TTFont(build_fonts.fetch('brush'))
    glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
    paths, x = [], 0
    for ch in '海岛':
        g = glyphs[cmap[ord(ch)]]
        pen = SVGPathPen(glyphs, ntos=lambda v: str(int(round(v))))
        g.draw(TransformPen(pen, (1, 0, 0, -1, x, 880)))
        paths.append(pen.getCommands())
        x += g.width + 90
    svg = ('<svg viewBox="0 0 %d 1000" aria-hidden="true"><defs><linearGradient id="splash-ink" x1="0" y1="0" x2="0" y2="1"><stop offset="0.35" stop-color="#fffaf0" /><stop offset="1" stop-color="#ffd596" /></linearGradient></defs>'
           '<path fill="url(#splash-ink)" d="%s" /></svg>') % (x - 90, ''.join(paths))
    p = os.path.join(ROOT, 'island.html')
    html = open(p, encoding='utf-8').read()
    html = re.sub(r'<!-- title -->(.*?<!-- /title -->)?', lambda m: '<!-- title -->' + svg + '<!-- /title -->', html, flags=re.S)
    open(p, 'w', encoding='utf-8').write(html)
    print('title:', len(svg), 'characters')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    if 'font' in sys.argv[1:]:
        words(); sys.exit(0)
    sea, sky = masks()
    im = lamps(picture(sea, sky))
    im.save(os.path.join(OUT, 'island.webp'), quality=82, method=6)
    im.resize((1600, 900), Image.LANCZOS).save(os.path.join(OUT, 'island-1600.webp'), quality=80, method=6)
    soft = lambda m, r: m.resize((960, 540), Image.BICUBIC).filter(ImageFilter.GaussianBlur(r))
    calm = sky.resize((320, 180), Image.BICUBIC).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.GaussianBlur(4)).resize((960, 540), Image.BICUBIC)
    Image.merge('RGB', (soft(sea, 1.4), soft(sky, 1.2), calm)).save(os.path.join(OUT, 'mask.webp'), quality=70, method=6)
    icons(ship())
    title()
    words()
    for f in sorted(os.listdir(OUT)):
        print(f, os.path.getsize(os.path.join(OUT, f)) // 1024, 'KB')
    strip = np.asarray(im.resize((1, 40), Image.BOX))[:, 0]
    print('colours down the picture:', ' '.join('%d%%:#%02x%02x%02x' % ((i * 100 + 50) // 40, *strip[i]) for i in range(0, 40, 4)))
