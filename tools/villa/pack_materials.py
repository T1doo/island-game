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
        if 'acg' in m:
            e['tex'] = m.get('share', name)
            if 'share' not in m and (not only or name in only):
                size = m.get('size', 1024)
                col = Image.open(acg(m['acg'], 'Color')).convert('RGB').resize((size, size), Image.LANCZOS)
                if 'sat' in m:
                    from PIL import ImageEnhance
                    col = ImageEnhance.Color(col).enhance(m['sat'])
                col.save(os.path.join(OUT, f'{name}_c.webp'), quality=84, method=6)
                avgs[name] = [round(float(c) / 255, 4) for c in np.asarray(col.resize((8, 8))).reshape(-1, 3).mean(axis=0)]
                nrm = np.asarray(Image.open(acg(m['acg'], 'NormalGL')).convert('RGB').resize((size, size), Image.LANCZOS))
                rp = acg(m['acg'], 'Roughness')
                rough = np.asarray(Image.open(rp).convert('L').resize((size, size), Image.LANCZOS)) if os.path.exists(rp) else np.full((size, size), 200, np.uint8)
                out = np.dstack([nrm[..., 0], nrm[..., 1], rough])
                Image.fromarray(out.astype(np.uint8)).save(os.path.join(OUT, f'{name}_n.webp'), quality=88, method=6)
        table[name] = e
    for name, e in table.items():          # average colour of the texture, for far-away stand-ins
        if 'tex' in e:
            e['avg'] = avgs.get(e['tex']) or old.get(name, {}).get('avg') or [0.7, 0.7, 0.7]
    with open(os.path.join(OUT, 'materials.json'), 'w') as f:
        json.dump(table, f, separators=(',', ':'))
    total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print(f'{len(table)} materials, {total / 1e6:.1f} MB in {OUT}')


if __name__ == '__main__':
    main()
