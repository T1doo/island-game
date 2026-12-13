"""Builds the branch-card atlas for trees and bushes from photographed leaves (ambientCG LeafSets, CC0).

Each 1024 px cell is a twig seen face-on: stems fan out from the bottom centre (where the card is
attached to a branch) and carry rows of real leaves.  Writes leaves2.webp (colour + alpha) and
leaves2_n.webp (normals) into public/textures/.

Run: python tools/textures/make_leaf_atlas.py   (needs numpy, pillow, scipy; ASSET_CACHE with the LeafSets)
"""
import math
import os
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

CACHE = os.environ.get('ASSET_CACHE', '.cache/assets')
OUT = os.path.join(os.path.dirname(__file__), '../../public/textures')
CELL = 1024


def load_set(name):
    d = os.path.join(CACHE, 'acg', name, '2K-JPG')
    col = Image.open(os.path.join(d, f'{name}_2K-JPG_Color.jpg')).convert('RGB')
    op = Image.open(os.path.join(d, f'{name}_2K-JPG_Opacity.jpg')).convert('L')
    nor = Image.open(os.path.join(d, f'{name}_2K-JPG_NormalGL.jpg')).convert('RGB')
    mask = np.asarray(op) > 110
    lab, n = ndimage.label(mask)
    leaves = []
    for sl in ndimage.find_objects(lab):
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if h * w < 120 * 120:
            continue
        box = (sl[1].start, sl[0].start, sl[1].stop, sl[0].stop)
        a = op.crop(box).point(lambda v: 255 if v > 110 else 0).filter(ImageFilter.GaussianBlur(0.8))
        c = col.crop(box).convert('RGBA'); c.putalpha(a)
        nn = nor.crop(box).convert('RGBA'); nn.putalpha(a)
        # leaves in the sets point up or sideways: make every cut-out point up (tip at the top)
        if w > h * 1.15:
            c, nn = c.rotate(90, expand=True), rot_normal(nn, 90)
        leaves.append((c, nn))
    return leaves


def rot_normal(img, deg):
    """Rotates a normal-map image and its encoded xy vectors by the same angle (counter-clockwise)."""
    r = img.rotate(deg, expand=True, resample=Image.BICUBIC)
    a = np.asarray(r).astype(np.float32)
    x, y = a[..., 0] / 127.5 - 1, a[..., 1] / 127.5 - 1
    t = math.radians(deg)
    a[..., 0] = ((x * math.cos(t) - y * math.sin(t)) + 1) * 127.5
    a[..., 1] = ((x * math.sin(t) + y * math.cos(t)) + 1) * 127.5
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')


def paste_leaf(col, nor, leaf, x, y, length, ang, shade, tint):
    """Pastes a leaf whose stalk end sits at (x, y), pointing along `ang` (0 = up, counter-clockwise)."""
    c, n = leaf
    s = length / c.height
    c2 = c.resize((max(2, int(c.width * s)), max(2, int(c.height * s))), Image.LANCZOS)
    n2 = n.resize(c2.size, Image.LANCZOS)
    # pad so the stalk end (bottom centre) is the rotation centre
    pad = Image.new('RGBA', (c2.width, c2.height * 2), (0, 0, 0, 0)); pad.paste(c2, (0, 0))
    padn = Image.new('RGBA', pad.size, (128, 128, 255, 0)); padn.paste(n2, (0, 0))
    cr = pad.rotate(ang, expand=True, resample=Image.BICUBIC)
    nr = rot_normal(padn, ang)
    a = np.asarray(cr).astype(np.float32)
    a[..., :3] = np.clip(a[..., :3] * shade * np.array(tint), 0, 255)
    cr = Image.fromarray(a.astype(np.uint8), 'RGBA')
    px, py = int(x - cr.width / 2), int(y - cr.height / 2)
    col.alpha_composite(cr, (px, py)) if 0 <= px and 0 <= py and px + cr.width <= col.width and py + cr.height <= col.height else col.paste(cr, (px, py), cr)
    nor.paste(nr, (px, py), cr)


def twig_cell(rng, leaves, stems, leaf_len, spacing, spread, tint=(1, 1, 1), droop=0.0, stem_col=(74, 58, 36)):
    col = Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0))
    nor = Image.new('RGBA', (CELL, CELL), (128, 128, 255, 0))
    dc, dn = ImageDraw.Draw(col), ImageDraw.Draw(nor)
    root = (CELL / 2, CELL - 40)
    jobs = []  # (depth, x, y, length, angle, leaf)
    for si in range(stems):
        a0 = (si - (stems - 1) / 2) / max(1, stems - 1) * spread + rng.uniform(-0.08, 0.08)
        L = CELL * rng.uniform(0.6, 0.78) * (1 - 0.42 * (abs(a0) / max(0.3, spread / 2)) ** 1.5)
        pts, a = [root], a0
        steps = int(L / 26)
        for k in range(steps):
            a += rng.uniform(-0.05, 0.05) + droop * (1 if a0 >= 0 else -1) * 0.012
            x, y = pts[-1]
            pts.append((x + math.sin(a) * 26, y - math.cos(a) * 26))
        w = 9
        for k in range(len(pts) - 1):
            t = k / len(pts)
            dc.line([pts[k], pts[k + 1]], fill=stem_col + (255,), width=max(2, int(w * (1 - t * 0.75))))
            dn.line([pts[k], pts[k + 1]], fill=(128, 128, 255, 255), width=max(2, int(w * (1 - t * 0.75))))
        d, side = spacing * rng.uniform(0.5, 1.0), 1
        while d < L - 10:
            k = min(len(pts) - 2, int(d / 26)); t = d / L
            x, y = pts[k]; dirx, diry = pts[k + 1][0] - x, pts[k + 1][1] - y
            base_ang = math.degrees(math.atan2(-dirx, -diry))
            ang = base_ang + side * rng.uniform(38, 72) * (1 - 0.3 * t)
            jobs.append((rng.random() + t, x, y, leaf_len * rng.uniform(0.7, 1.15) * (1 - 0.3 * t), ang, rng.choice(leaves)))
            side = -side; d += spacing * rng.uniform(0.35, 0.65)
        x, y = pts[-1]
        jobs.append((2, x, y, leaf_len * 0.9, math.degrees(-a) + rng.uniform(-12, 12), rng.choice(leaves)))
    jobs.sort(key=lambda j: j[0])
    for i, (_, x, y, ln, ang, leaf) in enumerate(jobs):
        depth = i / max(1, len(jobs) - 1)
        paste_leaf(col, nor, leaf, x, y, ln, ang, 0.62 + 0.42 * depth + rng.uniform(-0.05, 0.05), tint)
    return col, nor


def blossom_cell(rng, leaves, petal):
    col, nor = twig_cell(rng, leaves, 5, 150, 60, 1.45)
    d = ImageDraw.Draw(col)
    for _ in range(34):
        x, y = rng.uniform(190, CELL - 190), rng.uniform(150, CELL - 300)
        r = rng.uniform(18, 30); rot = rng.uniform(0, math.tau)
        c = tuple(int(v * rng.uniform(0.85, 1.0)) for v in petal)
        for p in range(5):
            a = rot + p * math.tau / 5
            cx, cy = x + math.cos(a) * r * 0.55, y + math.sin(a) * r * 0.55
            d.ellipse([cx - r * 0.5, cy - r * 0.5, cx + r * 0.5, cy + r * 0.5], fill=c + (255,))
        d.ellipse([x - r * 0.2, y - r * 0.2, x + r * 0.2, y + r * 0.2], fill=(250, 214, 80, 255))
    return col, nor


def main():
    rng = random.Random(5)
    glossy, heart, oval, broad = load_set('LeafSet022'), load_set('LeafSet023'), load_set('LeafSet004'), load_set('LeafSet018')
    print('leaves per set:', len(glossy), len(heart), len(oval), len(broad))
    cells = [
        twig_cell(rng, glossy, 5, 225, 78, 1.45, tint=(0.92, 1.0, 0.88)),            # 0 dense glossy jungle twig
        twig_cell(rng, broad, 5, 205, 80, 1.5, tint=(0.8, 0.95, 0.72)),             # 1 broad leaves
        twig_cell(rng, oval, 6, 175, 62, 1.6, tint=(0.95, 1.0, 0.9), droop=0.4),    # 2 lighter small-leaved twig
        blossom_cell(rng, heart, (238, 92, 128)),                                    # 3 flowering twig
    ]
    atlas = Image.new('RGBA', (CELL * 2, CELL * 2), (0, 0, 0, 0))
    natlas = Image.new('RGBA', (CELL * 2, CELL * 2), (128, 128, 255, 0))
    for i, (c, n) in enumerate(cells):
        atlas.paste(c, ((i % 2) * CELL, (i // 2) * CELL)); natlas.paste(n, ((i % 2) * CELL, (i // 2) * CELL))
    # bleed leaf colour into the transparent texels so mip-mapping does not pull in black fringes
    a = np.asarray(atlas).astype(np.float32)
    rgb, alpha = a[..., :3].copy(), a[..., 3]
    known = alpha > 8
    idx = ndimage.distance_transform_edt(~known, return_distances=False, return_indices=True)
    rgb = rgb[idx[0], idx[1]]
    out = np.dstack([rgb, alpha]).astype(np.uint8)
    Image.fromarray(out, 'RGBA').save(os.path.join(OUT, 'leaves2.webp'), quality=84, method=6)
    nn = np.asarray(natlas).astype(np.float32)[..., :3]
    nn[~known] = (128, 128, 255)
    Image.fromarray(nn.astype(np.uint8), 'RGB').save(os.path.join(OUT, 'leaves2_n.webp'), quality=84, method=6)
    Image.fromarray(out, 'RGBA').resize((768, 768)).save('/tmp/work/leaves2_preview.png')
    print('wrote leaves2.webp', os.path.getsize(os.path.join(OUT, 'leaves2.webp')) // 1024, 'KB')


main()
