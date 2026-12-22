"""Paints the sixteen billiard balls: python tools/villa/make_balls.py  ->  public/villa/mat/artgm_balls.webp

A sheet of 4 x 4 tiles (0 the cue ball, then 1 to 15, row by row). Each tile is half a ball seen along the axis its number
sits on, equal distances on the sphere being equal distances on the tile, the rim a little inside the tile's edge. Both
halves of a ball use the same tile (src/game/parlour/balls.ts).
"""
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
FONT = os.path.join(os.environ.get('ATLAS_FONT_CACHE', '/tmp/fonts'), 'LXGWWenKaiTC-Bold.ttf')
TILE, OVER, RIM = 256, 4, 0.96
COLOURS = [None, 0xf2b90c, 0x1642a8, 0xc92a1e, 0x4d2a86, 0xe8681c, 0x12703f, 0x7c1d22, 0x15161a]
IVORY = (244, 238, 222)


def tile(n):
    s = TILE * OVER
    y, x = np.mgrid[0:s, 0:s]
    u, v = (x + 0.5) / s * 2 - 1, 1 - (y + 0.5) / s * 2
    r = np.hypot(u, v)
    a = np.minimum(r / RIM, 1.06) * np.pi / 2                                      # angle from the axis
    up = np.sin(a) * v / np.maximum(r, 1e-6)
    img = np.empty((s, s, 3), np.uint8)
    img[:] = IVORY
    if n:
        h = COLOURS[n if n < 9 else n - 8]
        c = ((h >> 16) & 255, (h >> 8) & 255, h & 255)
        img[np.abs(up) < 0.56 if n > 8 else np.ones_like(up, bool)] = c
        img[a < 0.5] = IVORY
    im = Image.fromarray(img)
    if n:
        d = ImageDraw.Draw(im)
        f = ImageFont.truetype(FONT, int(s * (0.24 if n < 10 else 0.2)))
        d.text((s / 2, s / 2), str(n), fill=(22, 22, 26), font=f, anchor='mm', stroke_width=int(s * 0.004), stroke_fill=(22, 22, 26))
        if n in (6, 9):
            d.line([(s * 0.455, s * 0.615), (s * 0.545, s * 0.615)], fill=(22, 22, 26), width=int(s * 0.016))
    else:
        d = ImageDraw.Draw(im)          # the red spot that shows how it spins
        d.ellipse([s * 0.46, s * 0.46, s * 0.54, s * 0.54], fill=(201, 42, 30))
    return im.resize((TILE, TILE), Image.LANCZOS)


out = Image.new('RGB', (TILE * 4, TILE * 4))
for i in range(16):
    out.paste(tile(i), (i % 4 * TILE, i // 4 * TILE))
path = os.path.join(ROOT, 'public', 'villa', 'mat', 'artgm_balls.webp')
out.save(path, quality=90)
print(path, os.path.getsize(path))
