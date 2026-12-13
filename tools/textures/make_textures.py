"""Generates every texture procedurally (all tileable, no external assets) → public/textures/.

Run: python tools/textures/make_textures.py     (needs numpy + pillow)
"""
import math
import os
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'textures')
os.makedirs(OUT, exist_ok=True)
N = 512
rng = np.random.default_rng(7)


def fft_noise(n, beta, seed, lo=0.0, hi=1e9, aniso=None):
    """Tileable fractal noise: random phases with a 1/f^beta spectrum, band-limited to [lo, hi] cycles."""
    r = np.random.default_rng(seed)
    fx = np.fft.fftfreq(n) * n
    fy = np.fft.fftfreq(n) * n
    kx, ky = np.meshgrid(fx, fy)
    if aniso:
        kx = kx * aniso[0]; ky = ky * aniso[1]
    k = np.sqrt(kx * kx + ky * ky)
    amp = np.where(k > 0, 1.0 / np.maximum(k, 1e-6) ** beta, 0.0)
    amp = amp * (k >= lo) * (k <= hi)
    spec = amp * np.exp(2j * np.pi * r.random((n, n)))
    img = np.real(np.fft.ifft2(spec))
    img -= img.min(); img /= max(1e-9, img.max())
    return img


def worley(n, cells, seed):
    """Tileable Worley noise. Returns (F1, F2) normalised by cell size."""
    r = np.random.default_rng(seed)
    pts = (np.stack(np.meshgrid(np.arange(cells), np.arange(cells)), -1).reshape(-1, 2) + r.random((cells * cells, 2))) / cells
    ys, xs = np.meshgrid(np.arange(n) / n, np.arange(n) / n, indexing='ij')
    f1 = np.full((n, n), 9.0); f2 = np.full((n, n), 9.0)
    for p in pts:
        dx = np.abs(xs - p[0]); dx = np.minimum(dx, 1 - dx)
        dy = np.abs(ys - p[1]); dy = np.minimum(dy, 1 - dy)
        d = np.sqrt(dx * dx + dy * dy)
        nf1 = np.minimum(f1, d)
        f2 = np.minimum(f2, np.maximum(f1, d))
        f1 = nf1
    return f1 * cells, f2 * cells


def normal_from_height(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    nz = np.ones_like(h)
    l = np.sqrt(dx * dx + dy * dy + nz * nz)
    return np.stack([(-dx / l) * 0.5 + 0.5, (-dy / l) * 0.5 + 0.5, (nz / l) * 0.5 + 0.5], -1)


def save_rgb(name, arr):
    Image.fromarray((np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB').save(os.path.join(OUT, name), optimize=True)
    print('  wrote', name)


def colorize(t, stops):
    """t in [0,1] → colour ramp. stops: [(pos, (r,g,b)), ...] in sRGB 0..1"""
    out = np.zeros(t.shape + (3,))
    for i in range(len(stops) - 1):
        (p0, c0), (p1, c1) = stops[i], stops[i + 1]
        m = (t >= p0) & (t <= p1) if i < len(stops) - 2 else (t >= p0)
        if i == 0:
            m = m | (t < p0)
        u = np.clip((t - p0) / max(1e-9, p1 - p0), 0, 1)[..., None]
        out = np.where(m[..., None], np.array(c0) * (1 - u) + np.array(c1) * u, out)
    return out


def hexc(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


# ------------------------------------------------------------------ terrain materials
def make_sand():
    grain = fft_noise(N, 0.2, 1, lo=40)
    soft = fft_noise(N, 1.6, 2, lo=1, hi=12)
    warp = fft_noise(N, 2.0, 3, lo=1, hi=5)
    ys, xs = np.meshgrid(np.arange(N) / N, np.arange(N) / N, indexing='ij')
    ripple = 0.5 + 0.5 * np.sin(2 * math.pi * (9 * ys + 1.0 * xs) + warp * 9.0)
    ripple = ripple ** 1.6
    h = 0.55 * ripple * (0.55 + 0.45 * soft) + 0.25 * soft + 0.2 * grain
    t = np.clip(0.5 + (soft - 0.5) * 0.8 + (grain - 0.5) * 0.5 + (ripple - 0.5) * 0.16, 0, 1)
    col = colorize(t, [(0.0, hexc('#d9c08c')), (0.45, hexc('#ecd9a8')), (0.8, hexc('#f6e8c0')), (1.0, hexc('#fff6da'))])
    specks = (fft_noise(N, 0.0, 4, lo=60) > 0.93)[..., None]
    col = np.where(specks, col * 0.82, col)
    save_rgb('sand.png', col)
    save_rgb('sand_n.png', normal_from_height(h, 2.2))


def make_grass():
    blot = fft_noise(N, 1.8, 11, lo=1, hi=10)
    mid = fft_noise(N, 1.0, 12, lo=6, hi=60)
    blades = fft_noise(N, 0.6, 13, lo=18, aniso=(1.0, 0.22))
    blades2 = fft_noise(N, 0.6, 14, lo=18, aniso=(0.3, 1.0))
    fine = 0.6 * blades + 0.4 * blades2
    t = np.clip(0.5 + (blot - 0.5) * 0.9 + (mid - 0.5) * 0.5 + (fine - 0.5) * 0.85, 0, 1)
    col = colorize(t, [(0.0, hexc('#2f6a26')), (0.35, hexc('#4a8f2d')), (0.65, hexc('#6fb03a')), (1.0, hexc('#a5d14e'))])
    dry = np.clip((fft_noise(N, 1.4, 15, lo=2, hi=20) - 0.62) * 4, 0, 1)[..., None]
    col = col * (1 - dry * 0.25) + np.array(hexc('#b9b85a')) * dry * 0.25
    save_rgb('grass.png', col)
    save_rgb('grass_n.png', normal_from_height(0.6 * fine + 0.4 * mid, 2.8))


def make_dirt():
    blot = fft_noise(N, 1.7, 21, lo=1, hi=12)
    grain = fft_noise(N, 0.4, 22, lo=30)
    f1, f2 = worley(N, 22, 23)
    peb = np.clip(1 - f1 * 2.6, 0, 1) ** 0.7                 # pebbles as bumps
    mask = (np.random.default_rng(24).random((22 * 22,)) > 0.55)
    # only keep some pebbles: modulate by a low-frequency mask
    keep = np.clip((fft_noise(N, 0.6, 25, lo=3, hi=30) - 0.6) * 6, 0, 1)
    peb = peb * keep
    cracks = np.clip(1 - (worley(N, 5, 26)[1] - worley(N, 5, 26)[0]) * 9, 0, 1) ** 3 * 0.18
    t = np.clip(0.45 + (blot - 0.5) * 0.9 + (grain - 0.5) * 0.45 - cracks * 0.35, 0, 1)
    col = colorize(t, [(0.0, hexc('#4f3a28')), (0.4, hexc('#7a5a3c')), (0.75, hexc('#9a7650')), (1.0, hexc('#b8946a'))])
    pc = colorize(np.clip(grain * 0.6 + blot * 0.5, 0, 1), [(0.0, hexc('#8c8478')), (1.0, hexc('#c9c0b0'))])
    col = col * (1 - peb[..., None] * 0.6) + pc * peb[..., None] * 0.6
    litter = (fft_noise(N, 0.2, 27, lo=25, hi=90, aniso=(1, 0.4)) > 0.9)[..., None]
    col = np.where(litter, col * 0.6 + np.array(hexc('#a06a2c')) * 0.4, col)
    h = 0.5 * blot + 0.2 * grain + 0.6 * peb - 0.5 * cracks
    save_rgb('dirt.png', col)
    save_rgb('dirt_n.png', normal_from_height(h, 3.0))


def make_rock():
    big = fft_noise(N, 1.9, 31, lo=1, hi=8)
    mid = fft_noise(N, 1.2, 32, lo=4, hi=40)
    fine = fft_noise(N, 0.5, 33, lo=30)
    ridged = 1 - np.abs(fft_noise(N, 1.5, 34, lo=2, hi=30) * 2 - 1)
    ys, xs = np.meshgrid(np.arange(N) / N, np.arange(N) / N, indexing='ij')
    strata = 0.5 + 0.5 * np.sin(2 * math.pi * (5 * ys + 0.5 * xs) + big * 10 + mid * 3)
    f1, f2 = worley(N, 4, 35)
    cracks = np.clip(1 - (f2 - f1) * 14, 0, 1) ** 2 * 0.55
    crk = np.clip((ridged - 0.9) * 10, 0, 1)
    cracks = np.maximum(cracks * np.clip(mid * 2 - 0.4, 0, 1), crk * 0.5)
    h = 0.4 * big + 0.3 * ridged + 0.2 * strata + 0.2 * mid + 0.1 * fine - 0.4 * cracks
    t = np.clip(0.5 + (big - 0.5) * 0.8 + (mid - 0.5) * 0.55 + (fine - 0.5) * 0.3 + (strata - 0.5) * 0.22 - cracks * 0.45, 0, 1)
    col = colorize(t, [(0.0, hexc('#3f3b38')), (0.3, hexc('#6f6a63')), (0.6, hexc('#928b80')), (0.85, hexc('#b3aa9b')), (1.0, hexc('#cfc6b4'))])
    warm = np.clip((fft_noise(N, 1.6, 37, lo=1, hi=9) - 0.5) * 2.5, 0, 1)[..., None]
    col = col * (1 - warm * 0.22) + np.array(hexc('#a98a64')) * warm * 0.22
    lichen = np.clip((fft_noise(N, 1.0, 38, lo=5, hi=40) - 0.7) * 7, 0, 1)[..., None]
    col = col * (1 - lichen * 0.4) + np.array(hexc('#8f9a5a')) * lichen * 0.4
    save_rgb('rock.png', col)
    save_rgb('rock_n.png', normal_from_height(h, 4.5))


# ------------------------------------------------------------------ water / sky helpers
def make_water():
    a = fft_noise(N, 1.6, 41, lo=2, hi=40)
    b = fft_noise(N, 1.2, 42, lo=6, hi=80)
    save_rgb('water_n.png', normal_from_height(0.65 * a + 0.35 * b, 5.0))
    # foam: bubbly cellular pattern + streaks, packed RGB = (cells, soft noise, fine noise)
    f1, f2 = worley(N, 12, 43)
    cells = np.clip((f2 - f1) * 2.2, 0, 1)
    cells = 1 - np.clip(cells, 0, 1) ** 0.5           # bright on cell borders
    f1b, _ = worley(N, 26, 44)
    bubbles = np.clip(1 - f1b * 1.6, 0, 1)
    foam = np.clip(cells * 0.8 + bubbles * 0.35, 0, 1)
    soft = fft_noise(N, 1.7, 45, lo=1, hi=16)
    fine = fft_noise(N, 0.8, 46, lo=10)
    save_rgb('foam.png', np.stack([foam, soft, fine], -1))
    # generic tileable fbm (R: clouds, G: detail, B: other)
    save_rgb('noise.png', np.stack([fft_noise(N, 1.9, 51, lo=1, hi=64), fft_noise(N, 1.3, 52, lo=3), fft_noise(N, 1.0, 53, lo=8)], -1))
    # caustics
    f1, f2 = worley(N, 9, 54)
    c1 = np.clip(1 - (f2 - f1) * 3.2, 0, 1) ** 3
    f1, f2 = worley(N, 13, 55)
    c2 = np.clip(1 - (f2 - f1) * 3.2, 0, 1) ** 3
    Image.fromarray((np.clip(np.stack([c1, c2, c1 * c2], -1), 0, 1) * 255).astype(np.uint8), 'RGB').filter(ImageFilter.GaussianBlur(1.2)).save(os.path.join(OUT, 'caustics.png'), optimize=True)
    print('  wrote caustics.png')


# ------------------------------------------------------------------ foliage atlas
def leaf_poly(cx, cy, length, width, angle, pointy=1.6, n=14):
    pts = []
    ca, sa = math.cos(angle), math.sin(angle)
    for side in (1, -1):
        rng_ = range(n + 1) if side == 1 else range(n - 1, 0, -1)
        for i in rng_:
            t = i / n
            w = width * (math.sin(math.pi * t) ** (1 / pointy)) * (1 - 0.35 * t)
            x, y = t * length, side * w
            pts.append((cx + x * ca - y * sa, cy + x * sa + y * ca))
    return pts


def make_leaves():
    S = 4
    W = N * S
    img = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    r = random.Random(3)
    cell = W // 2

    def leaf(cx, cy, length, width, angle, base, pointy=1.6):
        v = r.uniform(0.74, 1.0)
        g = (int(base[0] * v), int(base[1] * v), int(base[2] * v), 255)
        d.polygon(leaf_poly(cx, cy, length, width, angle, pointy), fill=g)
        # midrib + lighter half for a little form
        ex, ey = cx + math.cos(angle) * length, cy + math.sin(angle) * length
        hl = leaf_poly(cx, cy, length, width, angle, pointy)
        half = hl[:len(hl) // 2 + 1]
        d.polygon(half + [(cx, cy)], fill=(min(255, int(g[0] * 1.1)), min(255, int(g[1] * 1.08)), min(255, int(g[2] * 1.1)), 255))
        d.line([(cx, cy), (ex, ey)], fill=(int(g[0] * 0.78), int(g[1] * 0.8), int(g[2] * 0.75), 255), width=max(2, int(width * 0.09)))

    specs = [  # (leaves, length range, width ratio, pointy)
        (60, (0.2, 0.3), 0.2, 1.5),      # broad
        (80, (0.15, 0.23), 0.27, 1.1),   # round
        (90, (0.22, 0.33), 0.1, 2.2),    # narrow / long
        (150, (0.09, 0.15), 0.22, 1.3),  # small & dense
    ]
    for ci, (count, lr, wr, pointy) in enumerate(specs):
        ox, oy = (ci % 2) * cell, (ci // 2) * cell
        c = (ox + cell / 2, oy + cell / 2)
        order = []
        for k in range(count):
            a = r.uniform(0, math.tau)
            rad = cell * 0.27 * r.random() ** 0.75
            sx, sy = c[0] + math.cos(a) * rad, c[1] + math.sin(a) * rad
            ang = a + r.uniform(-0.75, 0.75)
            L = min(cell * r.uniform(*lr), cell * 0.46 - rad)
            # keep inside the cell
            ex, ey = sx + math.cos(ang) * L, sy + math.sin(ang) * L
            m = cell * 0.04
            if not (ox + m < ex < ox + cell - m and oy + m < ey < oy + cell - m):
                continue
            order.append((rad, sx, sy, L, ang))
        order.sort(reverse=True)
        for rad, sx, sy, L, ang in order:
            leaf(sx, sy, L, L * wr, ang, (222, 236, 214), pointy)
    img = img.resize((N, N), Image.LANCZOS)
    arr = np.asarray(img).astype(np.float32) / 255
    a = arr[..., 3]
    # dilate colour into transparent texels so mipmaps don't darken the edges
    rgb = arr[..., :3] * a[..., None]
    wsum = a.copy()
    for _ in range(24):
        for sh in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            rgb_s = np.roll(rgb, sh, (0, 1)); w_s = np.roll(wsum, sh, (0, 1))
            grow = (wsum < 1e-4) & (w_s > 1e-4)
            rgb[grow] = rgb_s[grow] / w_s[grow][..., None]
            wsum[grow] = 1.0
        rgb = np.where((a > 0)[..., None], arr[..., :3] * 1.0, rgb)
    rgb = np.where((a > 0.0)[..., None], arr[..., :3], np.where((wsum > 0)[..., None], rgb, np.array([0.8, 0.9, 0.78])))
    out = np.concatenate([rgb, a[..., None]], -1)
    Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(os.path.join(OUT, 'leaves.png'), optimize=True)
    print('  wrote leaves.png')


print('generating textures…')
make_sand(); make_grass(); make_dirt(); make_rock(); make_water(); make_leaves()
