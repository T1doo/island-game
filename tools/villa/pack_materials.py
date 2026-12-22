"""Packs the material library for the game: python tools/villa/pack_materials.py

For every textured entry of materials.py writes public/villa/mat/<name>_c.webp (colour) and <name>_n.webp
(normal in red/green, roughness in blue), plus materials.json describing every material by name.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from materials import MATS  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'villa', 'mat')
CACHE = os.environ.get('ASSET_CACHE', os.path.join(ROOT, '.cache', 'assets'))


def acg(asset, kind):
    return os.path.join(CACHE, 'acg', asset, '1K-JPG', f'{asset}_1K-JPG_{kind}.jpg')


def boards(im, n, normal=False):
    """Saws a plain wood texture (grain running up) into n boards: each strip slides along its grain and differs a
    little in tone; the joint between two boards is a dark V-groove."""
    a = np.asarray(im).astype(np.float32).copy()
    h, w = a.shape[:2]
    rng = np.random.default_rng(7)
    xs = np.round(np.linspace(0, w, n + 1)).astype(int)
    groove = max(2, round(w / 260))
    for i in range(n):
        x0, x1 = xs[i], xs[i + 1]
        src = int(rng.integers(0, w - (x1 - x0)))
        strip = np.roll(np.asarray(im).astype(np.float32)[:, src:src + x1 - x0], int(rng.integers(0, h)), axis=0)
        if not normal:
            strip = strip * float(rng.uniform(0.88, 1.08))
        a[:, x0:x1] = strip
        for k in range(groove):
            f = 1 - k / groove
            if normal:                 # the groove's two flanks lean towards its middle
                a[:, x0 + k, 0] = a[:, x0 + k, 0] * (1 - f) + 45 * f
                a[:, x1 - 1 - k, 0] = a[:, x1 - 1 - k, 0] * (1 - f) + 210 * f
            else:
                a[:, x0 + k] *= 1 - 0.62 * f
                a[:, x1 - 1 - k] *= 1 - 0.62 * f
    a = a.clip(0, 255).astype(np.uint8)
    return a if normal else Image.fromarray(a)


def main():
    os.makedirs(OUT, exist_ok=True)
    only = set(sys.argv[1:])
    table = {}
    avgs = {}
    old = {}
    if os.path.exists(os.path.join(OUT, 'materials.json')):
        old = json.load(open(os.path.join(OUT, 'materials.json')))
    for name, m in MATS.items():
        e = {'color': [round(c, 4) for c in m.get('tint', m.get('color', (1, 1, 1)))], 'rough': m.get('rough', 0.8)}
        for k in ('metal', 'alpha', 'emit', 'double', 'art'):
            if k in m:
                e[k] = m[k]
        if 'game' in m:                    # a picture the island itself uses out of doors: only the roughness is added
            e['tex'] = name
            if not only or name in only:
                col, nrm = (Image.open(os.path.join(ROOT, 'public', 'textures', f"{m['game']}_{k}.webp")).convert('RGB') for k in 'cn')
                col.save(os.path.join(OUT, f'{name}_c.webp'), quality=84, method=6)
                avgs[name] = [round(float(c) / 255, 4) for c in np.asarray(col.resize((8, 8))).reshape(-1, 3).mean(axis=0)]
                n = np.asarray(nrm)
                Image.fromarray(np.dstack([n[..., 0], n[..., 1], np.full(n.shape[:2], 222, np.uint8)])).save(os.path.join(OUT, f'{name}_n.webp'), quality=88, method=6)
        if 'acg' in m:
            e['tex'] = m.get('share', name)
            if 'share' not in m and (not only or name in only):
                size = m.get('size', 1024)
                def load(kind, mode):
                    im = Image.open(acg(m['acg'], kind)).convert(mode)
                    if m.get('stack'):
                        two = Image.new(mode, (im.width, im.height * 2))
                        two.paste(im, (0, 0))
                        two.paste(im, (0, im.height))
                        im = two
                    return im.resize((size, size), Image.LANCZOS)
                col = load('Color', 'RGB')
                if 'sat' in m:
                    from PIL import ImageEnhance
                    col = ImageEnhance.Color(col).enhance(m['sat'])
                if 'boards' in m:
                    col = boards(col, m['boards'])
                col.save(os.path.join(OUT, f'{name}_c.webp'), quality=84, method=6)
                avgs[name] = [round(float(c) / 255, 4) for c in np.asarray(col.resize((8, 8))).reshape(-1, 3).mean(axis=0)]
                nrm = np.asarray(load('NormalGL', 'RGB'))
                if 'boards' in m:
                    nrm = boards(Image.fromarray(nrm), m['boards'], True)
                rp = acg(m['acg'], 'Roughness')
                rough = np.asarray(load('Roughness', 'L')) if os.path.exists(rp) else np.full((size, size), 200, np.uint8)
                out = np.dstack([nrm[..., 0], nrm[..., 1], rough])
                Image.fromarray(out.astype(np.uint8)).save(os.path.join(OUT, f'{name}_n.webp'), quality=88, method=6)
        table[name] = e
    for name, e in table.items():          # average colour of the texture, for far-away stand-ins
        if 'tex' in e:
            e['avg'] = avgs.get(e['tex']) or old.get(e['tex'], {}).get('avg') or old.get(name, {}).get('avg') or [0.7, 0.7, 0.7]
    with open(os.path.join(OUT, 'materials.json'), 'w') as f:
        json.dump(table, f, separators=(',', ':'))
    total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print(f'{len(table)} materials, {total / 1e6:.1f} MB in {OUT}')


if __name__ == '__main__':
    main()
