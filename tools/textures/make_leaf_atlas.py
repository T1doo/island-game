"""Builds the branch-card atlas for trees and bushes from photographed leaves (ambientCG LeafSets, CC0).

Each 1024 px cell is a spray of a branch seen face-on: a main shoot grows from the bottom centre (where the card is
attached), side shoots leave it in turn and carry rows of real leaves. On a card of 2.4 m a leaf is about a quarter of
a metre long, so a crown reads as foliage and not as a few giant leaves. Writes leaves2.webp into public/textures/.

Cells (the models choose them by number, see tools/blender/forest_trees.py):
  0 glossy middle green    1 broad, light green    2 small and dark    3 heart-shaped, with flowers at the tips

Run: python tools/textures/make_leaf_atlas.py [preview.png]   (needs numpy, pillow, scipy; ASSET_CACHE with the LeafSets
as tools/assets/fetch.mjs acg <id> 2K-JPG leaves them)
"""
import math
import os
import random
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

CACHE = os.environ.get('ASSET_CACHE', '.cache/assets')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/textures')
CELL = 1024
MARGIN = 14


def load_set(name, target, keep=0.75):
    """The leaves of one set, tips up. Their colour is drawn towards `target`, spotted and brown ones most of all."""
    d = os.path.join(CACHE, 'acg', name, '2K-JPG')
    col = Image.open(os.path.join(d, f'{name}_2K-JPG_Color.jpg')).convert('RGB')
    op = Image.open(os.path.join(d, f'{name}_2K-JPG_Opacity.jpg')).convert('L')
    lab, _ = ndimage.label(np.asarray(op) > 110)
    target = np.array(target, np.float32)
    leaves = []
    for sl in ndimage.find_objects(lab):
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if h * w < 120 * 120:
            continue
        box = (sl[1].start, sl[0].start, sl[1].stop, sl[0].stop)
        a = np.asarray(op.crop(box)).astype(np.float32)
        c = np.asarray(col.crop(box)).astype(np.float32)
        lum = c @ np.array([0.3, 0.55, 0.15], np.float32)
        inside = a > 110
        mean = lum[inside].mean()
        detail = np.clip(lum / mean, 0.72, 1.3)[..., None]             # veins and folds stay, stains do not
        own = c / max(1.0, c[inside].mean())
        ref = target / target.mean()
        rgb = (own * (1 - keep) + ref * keep * detail) * target.mean()
        im = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.where(inside, 255, 0)]).astype(np.uint8), 'RGBA')
        im.putalpha(im.getchannel('A').filter(ImageFilter.GaussianBlur(0.8)))
        if w > h * 1.15:
            im = im.rotate(90, expand=True)
        leaves.append(im)
    return leaves


def paste_leaf(col, leaf, x, y, length, ang, shade, tint, thin=1.0):
    """Pastes a leaf whose stalk end sits at (x, y), pointing along `ang` (0 = up, counter-clockwise)."""
    s = length / leaf.height
    c = leaf.resize((max(2, int(leaf.width * s * thin)), max(2, int(leaf.height * s))), Image.LANCZOS)
    pad = Image.new('RGBA', (c.width, c.height * 2), (0, 0, 0, 0)); pad.paste(c, (0, 0))
    a = np.asarray(pad.rotate(ang, expand=True, resample=Image.BICUBIC)).astype(np.float32)
    # each leaf is a little darker at its stalk, where the next one lies over it
    a[..., :3] = np.clip(a[..., :3] * shade * np.array(tint), 0, 255)
    im = Image.fromarray(a.astype(np.uint8), 'RGBA')
    px, py = int(x - im.width / 2), int(y - im.height / 2)
    if px < MARGIN or py < MARGIN or px + im.width > CELL - MARGIN or py + im.height > CELL - 4:
        return False
    col.alpha_composite(im, (px, py))
    return True


def shoot(rng, start, ang, length, bend, step=18):
    pts, a = [start], ang
    for _ in range(max(2, int(length / step))):
        a += rng.uniform(-0.05, 0.05) + bend
        x, y = pts[-1][0] + math.sin(a) * step, pts[-1][1] - math.cos(a) * step
        if not (90 < x < CELL - 90 and y > 95):          # room for the leaves at its end
            break
        pts.append((x, y))
    return pts


def spray(rng, leaves, leaf_len, spacing, shoots=9, reach=0.55, open_=(38, 66), stem=(86, 70, 44), flowers=None, tuft=0):
    """One cell: the main shoot with side shoots to both sides, longest a third of the way up."""
    col = Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0))
    d = ImageDraw.Draw(col)
    main = shoot(rng, (CELL / 2, CELL - 6), rng.uniform(-0.05, 0.05), CELL * 0.8, rng.uniform(-0.006, 0.006))
    lines, jobs = [(main, 11)], []
    for k in range(shoots):
        for side in (-1, 1):
            t = 0.1 + 0.78 * (k + (0.25 if side > 0 else 0.6) + rng.uniform(-0.15, 0.15)) / shoots
            i = min(len(main) - 2, int(t * len(main)))
            L = CELL * reach * (0.42 + 1.05 * math.sin(math.pi * min(1, 0.2 + t * 0.86)) ** 1.2) * 0.72 * rng.uniform(0.72, 1.08)
            a = side * math.radians(rng.uniform(46, 66) * (1 - 0.35 * t))
            lines.append((shoot(rng, main[i], a, L, -side * rng.uniform(0.004, 0.02)), 6))
    for pts, w in lines:
        for k in range(len(pts) - 1):
            d.line([pts[k], pts[k + 1]], fill=stem + (255,), width=max(2, int(w * (1 - 0.7 * k / len(pts)))))
        L, at, side = (len(pts) - 1) * 18, spacing * 0.8, rng.choice((-1, 1))
        if w > 8:
            at = L * 0.35
        while at < L:
            k = min(len(pts) - 2, int(at / 18)); t = at / L
            x, y = pts[k]
            base = math.degrees(math.atan2(-(pts[k + 1][0] - x), -(pts[k + 1][1] - y)))
            jobs.append((rng.random() * 0.7 + t * 0.6, x, y, leaf_len * rng.uniform(0.72, 1.12) * (1 - 0.22 * t), base + side * rng.uniform(*open_) * (1 - 0.25 * t)))
            side = -side; at += spacing * rng.uniform(0.75, 1.2)
        x, y = pts[-1]
        base = math.degrees(math.atan2(-(x - pts[-2][0]), -(y - pts[-2][1])))
        jobs.append((1.35, x, y, leaf_len * 0.95, base + rng.uniform(-10, 10)))
        for q in range(tuft):
            jobs.append((1.2 + rng.random() * 0.2, x, y, leaf_len * rng.uniform(0.7, 1), base + rng.uniform(-75, 75)))
    jobs.sort(key=lambda j: j[0])
    placed = 0
    for i, (_, x, y, ln, ang) in enumerate(jobs):
        depth = i / max(1, len(jobs) - 1)
        warm = rng.uniform(-0.06, 0.09)
        placed += paste_leaf(col, rng.choice(leaves), x, y, ln, ang, 0.68 + 0.4 * depth + rng.uniform(-0.07, 0.07), (1 + warm, 1.0, 1 - warm), rng.uniform(0.72, 1.0))
    if flowers:
        # clusters at the ends of the shoots, so that no flower hangs in the air
        for pts, w in lines:
            for _ in range(rng.choice((3, 4, 5)) if w < 8 else 6):
                x, y = pts[-1 - int(rng.random() * 3)]
                bloom(col, rng, x + rng.gauss(0, 20), y + rng.gauss(0, 18), rng.uniform(17, 25), flowers)
    print(f'  {placed} leaves of {len(jobs)}')
    return col


def bloom(col, rng, x, y, r, petal):
    if not (MARGIN + 2 * r < x < CELL - MARGIN - 2 * r and MARGIN + 2 * r < y < CELL - 2 * r):
        return
    S = 4
    im = Image.new('RGBA', (int(r * 3 * S),) * 2, (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    m, rot, f = im.width / 2, rng.uniform(0, math.tau), rng.uniform(0.84, 1.0)
    for ring, k in ((1.0, 0.9), (0.62, 1.0)):
        c = tuple(int(min(255, v * f * k + (1 - k) * -20)) for v in petal)
        for p in range(5):
            a = rot + p * math.tau / 5
            cx, cy, q = m + math.cos(a) * r * 0.6 * S * ring, m + math.sin(a) * r * 0.6 * S * ring, r * 0.52 * S * (0.6 + 0.4 * ring)
            d.ellipse([cx - q, cy - q, cx + q, cy + q], fill=c + (255,))
    q = r * 0.2 * S
    d.ellipse([m - q, m - q, m + q, m + q], fill=(252, 220, 96, 255))
    im = im.resize((im.width // S, im.height // S), Image.LANCZOS)
    col.alpha_composite(im, (int(x - im.width / 2), int(y - im.height / 2)))


def main():
    rng = random.Random(11)
    glossy = load_set('LeafSet022', (82, 142, 48))
    broad = load_set('LeafSet018', (108, 160, 48))
    small = load_set('LeafSet004', (66, 124, 40))
    heart = load_set('LeafSet023', (96, 146, 46))
    print('leaves per set:', len(glossy), len(broad), len(small), len(heart))
    cells = [
        spray(rng, glossy, 124, 38, shoots=8, tuft=2),
        spray(rng, broad, 140, 43, shoots=7, reach=0.58, tuft=1),
        spray(rng, small, 100, 32, shoots=9, reach=0.56, tuft=2),
        spray(rng, heart, 114, 38, shoots=8, flowers=(240, 84, 128)),
    ]
    atlas = Image.new('RGBA', (CELL * 2, CELL * 2), (0, 0, 0, 0))
    for i, c in enumerate(cells):
        atlas.paste(c, ((i % 2) * CELL, (i // 2) * CELL))
    # bleed leaf colour into the transparent texels so mip-mapping does not pull in black fringes
    a = np.asarray(atlas)
    known = a[..., 3] > 60
    idx = ndimage.distance_transform_edt(~known, return_distances=False, return_indices=True)
    out = np.dstack([a[..., :3][idx[0], idx[1]], a[..., 3]])
    print('cover per cell:', [round(float((np.asarray(c)[..., 3] > 107).mean()), 2) for c in cells])
    # `exact`: without it the encoder throws away the colour of see-through texels
    Image.fromarray(out, 'RGBA').save(os.path.join(OUT, 'leaves2.webp'), quality=80, method=6, exact=True)
    print('wrote leaves2.webp', os.path.getsize(os.path.join(OUT, 'leaves2.webp')) // 1024, 'KB')
    if len(sys.argv) > 1:
        bg = Image.new('RGBA', atlas.size, (150, 170, 190, 255)); bg.alpha_composite(atlas); bg.convert('RGB').resize((1100, 1100), Image.LANCZOS).save(sys.argv[1])


main()
