"""Character textures: python tools/characters/make_textures.py   (needs numpy, pillow)

- converts the Quaternius skin / hair / eye textures to compact WebP, packs the roughness with an "underwear" mask
  (so the game can recolour skin and swimwear separately), and makes extra iris colours;
- generates original tileable cloth, straw and print-pattern textures.
Output: public/models/characters/tex/
"""
import os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(os.environ.get('CHAR_SRC', os.path.join(HERE, '.cache')), 'ubc')
OUT = os.path.join(HERE, '..', '..', 'public', 'models', 'characters', 'tex')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)


def save(im, name, q=90):
    path = os.path.join(OUT, name)
    if name.endswith('.webp'):
        im.save(path, 'WEBP', quality=q, method=6)
    else:
        im.save(path)
    print(f'{name:24s} {im.size[0]}x{im.size[1]} {os.path.getsize(path) / 1024:.0f} KB')


def load(name):
    return Image.open(os.path.join(SRC, name)).convert('RGB')


# ---------------------------------------------------------------------------------------------- source conversions
def skins():
    for kind, base, nrm, rough in (('male', 'T_Superhero_Male_Dark.png', 'T_Superhero_Male_Normal.png', 'T_Superhero_Male_Roughness.png'),
                                   ('female', 'T_Superhero_Female_Dark_BaseColor.png', 'T_Superhero_Female_Normal.png', 'T_Superhero_Female_Roughness.png')):
        col = load(base)
        a = np.asarray(col).astype(np.float32) / 255
        mx, mn = a.max(2), a.min(2)
        sat = (mx - mn) / np.maximum(mx, 1e-3)
        rg = np.asarray(load(rough)).astype(np.float32)[..., 1] / 255
        under = ((sat < 0.22) & (mx < 0.42) & (rg > 0.9)).astype(np.float32)          # the painted grey underwear
        under = np.asarray(Image.fromarray((under * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32) / 255
        save(col, f'skin_{kind}.webp', 92)
        save(load(nrm), f'skin_{kind}_n.webp', 90)
        r = np.asarray(load(rough).resize((512, 512), Image.LANCZOS)).astype(np.float32) / 255
        m = np.asarray(Image.fromarray((under * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS)).astype(np.float32) / 255
        packed = np.stack([m, r[..., 1], np.zeros_like(m)], 2)           # R: underwear mask, G: roughness
        save(Image.fromarray((packed * 255).astype(np.uint8)), f'skin_{kind}_r.webp', 92)
        print('   skin mean colour', (a[under < 0.5].mean(0) * 255).round(1))


def hair():
    for i in (1, 2):
        save(load(f'T_Hair_{i}_BaseColor.png'), f'hair{i}.webp', 88)
        save(load(f'T_Hair_{i}_Normal.png'), f'hair{i}_n.webp', 88)


def eyes():
    src = load('T_Eye_Brown.png')
    save(load('T_Eye_Normal.png'), 'eye_n.webp', 90)
    a = np.asarray(src).astype(np.float32) / 255
    n = a.shape[0]
    yy, xx = np.mgrid[0:n, 0:n]
    # the iris is the saturated brown disc near the middle
    hsv = np.asarray(src.convert('HSV')).astype(np.float32) / 255
    d = np.hypot(xx - n / 2, yy - n / 2) / n
    iris = np.clip((0.16 - d) / 0.03, 0, 1) * np.clip((hsv[..., 1] - 0.25) / 0.2, 0, 1)
    lum = (a * [0.3, 0.55, 0.15]).sum(2, keepdims=True)
    for name, tint, gain in (('brown', None, 1), ('hazel', (0.62, 0.52, 0.22), 1.25), ('green', (0.30, 0.58, 0.36), 1.35), ('blue', (0.28, 0.52, 0.80), 1.45), ('grey', (0.52, 0.58, 0.64), 1.35), ('dark', (0.22, 0.14, 0.10), 0.8)):
        out = a.copy()
        if tint:
            col = np.clip(lum * gain * 2.2 * np.array(tint), 0, 1)
            out = a * (1 - iris[..., None]) + col * iris[..., None]
        save(Image.fromarray((out * 255).astype(np.uint8)), f'eye_{name}.webp', 92)


# ---------------------------------------------------------------------------------------------- generated textures
def fbm(n, octaves, base=4, seed=0, stretch=(1, 1)):
    """Tileable value-noise fBm in [0,1]."""
    r = np.random.default_rng(seed)
    out = np.zeros((n, n), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        fy, fx = base * 2 ** o * stretch[0], base * 2 ** o * stretch[1]
        g = r.random((int(fy), int(fx))).astype(np.float32)
        im = Image.fromarray((g * 255).astype(np.uint8))
        # wrap-pad so bicubic upscaling tiles
        gp = np.pad(g, 2, mode='wrap')
        up = np.asarray(Image.fromarray((gp * 255).astype(np.uint8)).resize((int(n * (fx + 4) / fx), int(n * (fy + 4) / fy)), Image.BICUBIC)).astype(np.float32) / 255
        oy, ox = int(2 * n / fy), int(2 * n / fx)
        out += up[oy:oy + n, ox:ox + n] * amp
        tot += amp
        amp *= 0.5
    return out / tot


def normal_from_height(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    nz = np.ones_like(h)
    l = np.sqrt(dx * dx + dy * dy + nz * nz)
    n = np.stack([-dx / l, dy / l, nz / l], 2)
    return Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8))


def cloth():
    n = 1024
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    threads = 128                                   # per tile (one tile = 0.5 m, so about 4 mm thread pitch)
    u, v = xx / n * threads * 2 * np.pi, yy / n * threads * 2 * np.pi
    weave = 0.5 + 0.25 * np.sin(u) * np.cos(v * 0.5) + 0.25 * np.cos(u * 0.5) * np.sin(v)
    folds = fbm(n, 4, base=3, seed=3, stretch=(2, 1)) * 0.7 + fbm(n, 3, base=2, seed=9, stretch=(1, 2)) * 0.3
    h = weave * 0.035 + folds * 1.0
    save(normal_from_height(h, 22.0), 'cloth_n.webp', 88)
    # knit / ribbed variant for trims and swimwear
    rib = 0.5 + 0.5 * np.sin(xx / n * 160 * 2 * np.pi)
    save(normal_from_height(rib * 0.05 + folds * 0.5, 22.0), 'rib_n.webp', 88)


def straw():
    n = 512
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    bands = 32
    # concentric braids: v is the distance from the crown, u goes around
    row = np.floor(yy / n * bands)
    ph = xx / n * 48 * 2 * np.pi + row * np.pi
    strand = 0.5 + 0.5 * np.sin(ph + np.sin(yy / n * bands * 2 * np.pi) * 0.9)
    ridge = np.abs(np.sin(yy / n * bands * np.pi)) ** 0.6
    h = strand * 0.5 * ridge + ridge * 0.5
    noise = fbm(n, 4, base=8, seed=5)
    fine = fbm(n, 3, base=64, seed=6, stretch=(1, 4))
    base = np.array([0.86, 0.72, 0.42], np.float32)
    dark = np.array([0.60, 0.44, 0.22], np.float32)
    t = np.clip(h * 0.75 + noise * 0.3 + fine * 0.2 - 0.12, 0, 1)[..., None]
    col = dark * (1 - t) + base * t
    col *= (0.92 + 0.16 * fbm(n, 2, base=4, seed=8))[..., None]
    save(Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)), 'straw.webp', 90)
    save(normal_from_height(h, 9.0), 'straw_n.webp', 90)


def pattern(name, draw_fn, n=512, ss=3):
    """Tileable white-on-transparent mask: draw_fn(draw, size, ox, oy) is called for the 9 wrap offsets."""
    big = n * ss
    im = Image.new('L', (big, big), 0)
    d = ImageDraw.Draw(im)
    draw_fn(d, big)
    im = im.resize((n, n), Image.LANCZOS)
    out = Image.merge('LA', (Image.new('L', (n, n), 255), im))
    save(out, f'pat_{name}.png')


def wrapped(fn, size):
    for ox in (-size, 0, size):
        for oy in (-size, 0, size):
            fn(ox, oy)


def patterns():
    def stripes(d, s):
        for i in range(4):
            y0 = s * i / 4
            d.rectangle([0, y0 + s * 0.03, s, y0 + s * 0.115], fill=255)
            d.rectangle([0, y0 + s * 0.15, s, y0 + s * 0.17], fill=255)
    pattern('stripes', stripes)

    def dots(d, s):
        k = 6
        for i in range(k):
            for j in range(k):
                cx, cy = (i + 0.5 + 0.5 * (j % 2)) * s / k, (j + 0.5) * s / k
                r = s * 0.032
                wrapped(lambda ox, oy: d.ellipse([cx - r + ox, cy - r + oy, cx + r + ox, cy + r + oy], fill=255), s)
    pattern('dots', dots)

    def petal_poly(cx, cy, r, ang, width=0.5, steps=14):
        pts = []
        for i in range(steps + 1):
            t = i / steps
            w = math.sin(t * math.pi) ** 0.7 * width * (1 + 0.12 * math.sin(t * 9))
            pts.append((cx + math.cos(ang - w) * r * t ** 0.9, cy + math.sin(ang - w) * r * t ** 0.9))
        for i in range(steps, -1, -1):
            t = i / steps
            w = math.sin(t * math.pi) ** 0.7 * width * (1 + 0.12 * math.sin(t * 9))
            pts.append((cx + math.cos(ang + w) * r * t ** 0.9, cy + math.sin(ang + w) * r * t ** 0.9))
        return pts

    def leaf_poly(cx, cy, length, ang, width=0.3, steps=12):
        pts = []
        ca, sa = math.cos(ang), math.sin(ang)
        for sgn in (1, -1):
            rng_ = range(steps + 1) if sgn > 0 else range(steps, -1, -1)
            for i in rng_:
                t = i / steps
                w = math.sin(t * math.pi) ** 0.8 * width * length * sgn
                x, y = t * length, w
                pts.append((cx + x * ca - y * sa, cy + x * sa + y * ca))
        return pts

    def floral(d, s):
        r_ = np.random.default_rng(11)
        spots = []
        tries = 0
        while len(spots) < 7 and tries < 4000:
            tries += 1
            x, y, rad = r_.random() * s, r_.random() * s, s * (0.085 + 0.045 * r_.random())
            if all(min(abs(x - a), s - abs(x - a)) ** 2 + min(abs(y - b), s - abs(y - b)) ** 2 > (rad + c + s * 0.03) ** 2 for a, b, c in spots):
                spots.append((x, y, rad))
        for x, y, rad in spots:
            a0 = r_.random() * 6.28
            def one(ox, oy, x=x, y=y, rad=rad, a0=a0):
                for k in range(3):       # leaves behind
                    d.polygon(leaf_poly(x + ox, y + oy, rad * 1.75, a0 + 0.6 + k * 2.1, 0.2), fill=110)
                for k in range(5):
                    d.polygon(petal_poly(x + ox, y + oy, rad, a0 + k * 2 * math.pi / 5, 0.56), fill=255)
                d.ellipse([x + ox - rad * 0.16, y + oy - rad * 0.16, x + ox + rad * 0.16, y + oy + rad * 0.16], fill=70)
                d.line([x + ox, y + oy, x + ox + math.cos(a0 + 0.3) * rad * 0.55, y + oy + math.sin(a0 + 0.3) * rad * 0.55], fill=70, width=max(2, int(s * 0.006)))
            wrapped(one, s)
    pattern('floral', floral)

    def palms(d, s):
        r_ = np.random.default_rng(23)
        for _ in range(9):
            x, y, L, ang = r_.random() * s, r_.random() * s, s * (0.2 + 0.1 * r_.random()), r_.random() * 6.28
            def one(ox, oy, x=x, y=y, L=L, ang=ang):
                ca, sa = math.cos(ang), math.sin(ang)
                d.line([x + ox, y + oy, x + ox + ca * L, y + oy + sa * L], fill=255, width=max(2, int(s * 0.007)))
                for i in range(1, 12):
                    t = i / 12
                    bx, by = x + ox + ca * L * t, y + oy + sa * L * t
                    ll = L * 0.42 * math.sin(t * math.pi * 0.9 + 0.25)
                    for sgn in (1, -1):
                        a2 = ang + sgn * 1.0
                        d.polygon(leaf_poly(bx, by, ll, a2, 0.13, 6), fill=255)
            wrapped(one, s)
    pattern('palms', palms)

    def waves(d, s):
        rows = 8
        for j in range(rows):
            pts = []
            for i in range(0, 201):
                x = s * i / 200
                y = (j + 0.5) * s / rows + math.sin(i / 200 * 2 * math.pi * 4 + j * 1.3) * s * 0.022
                pts.append((x, y))
            d.line(pts, fill=255, width=int(s * 0.014))
    pattern('waves', waves)

    def check(d, s):
        k = 8
        for i in range(k):
            if i % 2 == 0:
                d.rectangle([i * s / k, 0, (i + 1) * s / k, s], fill=120)
        for j in range(k):
            if j % 2 == 0:
                for i in range(k):
                    d.rectangle([i * s / k, j * s / k, (i + 1) * s / k, (j + 1) * s / k], fill=255 if i % 2 == 0 else 120)
    pattern('check', check)


if __name__ == '__main__':
    skins(); hair(); eyes(); cloth(); straw(); patterns()
