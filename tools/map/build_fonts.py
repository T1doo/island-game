"""
Builds the two web fonts of the M atlas into public/fonts/.

  pip install fonttools brotli
  python tools/map/build_fonts.py

  atlas-kai.woff2    LXGW WenKai TC Bold (SIL OFL 1.1): every label on the map. Holds the 3755 everyday
                     characters of GB 2312 level 1 plus whatever else the game's sources use, so a new place
                     name never needs a rebuild.
  atlas-brush.woff2  Ma Shan Zheng (SIL OFL 1.1): the brushed region names and the title. Only holds the
                     characters found in src/world/plan.ts, public/data/world.json and BRUSH_EXTRA below:
                     run this again after adding a region name (a missing character falls back to the kai font).

The source fonts are downloaded from the Google Fonts repository into a cache folder next to this script's
temp dir; they are not committed.
"""
import os, re, sys, tempfile, urllib.request
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'fonts')
CACHE = os.environ.get('ATLAS_FONT_CACHE', os.path.join(tempfile.gettempdir(), 'atlas-fonts'))
SRC = {
    'kai': ('LXGWWenKaiTC-Bold.ttf', 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/lxgwwenkaitc/LXGWWenKaiTC-Bold.ttf'),
    'brush': ('MaShanZheng-Regular.ttf', 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/mashanzheng/MaShanZheng-Regular.ttf'),
}
LATIN = ''.join(chr(c) for c in range(0x20, 0x7F)) + '·×—…“”‘’、。，：；！？（）《》「」°'
BRUSH_EXTRA = '海岛全图探索手册东南西北中大小山水林湖湾滩崖洞桥村港'
CJK = re.compile(r'[㐀-鿿]')


def fetch(key):
    name, url = SRC[key]
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, name)
    if not os.path.exists(path):
        print('downloading', name)
        urllib.request.urlretrieve(url, path)
    return path


def gb2312_level1():
    out = []
    for hi in range(0xB0, 0xD8):
        for lo in range(0xA1, 0xFF):
            try:
                out.append(bytes([hi, lo]).decode('gb2312'))
            except UnicodeDecodeError:
                pass
    return ''.join(out)


def chars_in(paths):
    found = set()
    for p in paths:
        if os.path.isdir(p):
            for base, _, files in os.walk(p):
                found |= chars_in([os.path.join(base, f) for f in files if f.endswith(('.ts', '.json', '.html', '.css'))])
        elif os.path.exists(p):
            with open(p, encoding='utf-8') as f:
                found |= set(CJK.findall(f.read()))
    return found


def build(key, text, out_name):
    font = TTFont(fetch(key))
    cmap = font.getBestCmap()
    missing = sorted(c for c in set(text) if ord(c) not in cmap and CJK.match(c))
    opt = subset.Options()
    opt.flavor = 'woff2'
    opt.layout_features = []
    opt.hinting = False
    opt.desubroutinize = True
    opt.name_IDs = [1, 2]
    opt.drop_tables += ['meta']
    s = subset.Subsetter(opt)
    s.populate(text=text + LATIN)
    s.subset(font)
    font.flavor = 'woff2'
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, out_name)
    font.save(path)
    print(f'{out_name}: {len(set(text))} characters, {os.path.getsize(path) // 1024} KB' + (f', not in the font: {"".join(missing)}' if missing else ''))


if __name__ == '__main__':
    game = chars_in([os.path.join(ROOT, 'src'), os.path.join(ROOT, 'public', 'data', 'world.json'), os.path.join(ROOT, 'island.html')])
    build('kai', gb2312_level1() + ''.join(sorted(game)), 'atlas-kai.woff2')
    names = chars_in([os.path.join(ROOT, 'src', 'world', 'plan.ts'), os.path.join(ROOT, 'public', 'data', 'world.json'), os.path.join(ROOT, 'src', 'ui', 'atlas')])
    build('brush', ''.join(sorted(names)) + BRUSH_EXTRA, 'atlas-brush.woff2')
    sys.exit(0)
