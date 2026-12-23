"""
The writing on the stones and boards of the trail and the summit, cut and painted.

  pip install numpy scipy pillow
  python tools/textures/make_carvings.py

writes public/textures/carved_c.webp, carved_n.webp (letters cut into rock), boards_c.webp, boards_n.webp (boards,
couplets, distance stones), isles_c.webp, isles_n.webp (the rocks of the islands off the bay) and src/world/carvings.json (where each inscription lies in them, and how large it is).

Running script (Zhi Mang Xing) for the rocks, brush kaishu (Ma Shan Zheng) for whatever is hung or set in rows, both
SIL OFL 1.1. Only pictures of the letters go into the game. To write something new: add it to CARVED, BOARDS or ISLES, run
this, and use its name with `Carving.add`.
"""
import json, os, tempfile, urllib.request
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CACHE = os.path.join(tempfile.gettempdir(), 'atlas-fonts')
FONTS = {
    'xing': ('ZhiMangXing-Regular.ttf', 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/zhimangxing/ZhiMangXing-Regular.ttf'),
    'kai': ('MaShanZheng-Regular.ttf', 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/mashanzheng/MaShanZheng-Regular.ttf'),
    # for characters the other two do not have (they draw an empty box for them)
    'wen': ('LXGWWenKaiTC-Bold.ttf', 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/lxgwwenkaitc/LXGWWenKaiTC-Bold.ttf'),
}
SIZE, SS = 1024, 3                                                       # everything is drawn three times as large first
rng = np.random.default_rng(20261222)

# name: (text, width, height in metres, pixels to the metre, look)
#   tall: written downwards; ink: brushed on paper; sign: a line of small writing and a seal at the end; font; gilt: a lacquered board with gold letters
CARVED = {
    **{t: (t, 1.36 if len(t) < 3 else 1.5, 0.84 if len(t) < 3 else 0.7 if len(t) < 4 else 0.62, 275, dict(sign=True)) for t in ('听涛', '登高望远', '拾级而上', '云深处', '天高海阔')},
    **{t: (t, 0.88, 1.46, 270, dict(tall=True, sign=True)) for t in ('幽径', '慢行', '观海')},
    '望海峰': ('望海峰', 0.9, 1.86, 300, dict(tall=True, sign=True)),
    '海拔二百零一米': ('海拔二百零一米', 0.8, 0.15, 330, dict(font='kai')),
}
# the islands off the bay and the hot springs: a sheet of their own, drawn only when one of them is in sight
ISLES = {
    **{t: (t, 1.5, 0.7 if len(t) < 4 else 0.62, 275, dict(sign=True)) for t in ('石门岛', '双角岛', '椰影礁')},
    # and the two landings of the river raft
    '听竹渡': ('听竹渡', 0.94, 0.25, 300, dict(font='kai')), '潮音渡': ('潮音渡', 0.94, 0.25, 300, dict(font='kai')),
    '瞭望塔': ('瞭望塔', 0.94, 0.25, 300, dict(font='wen')),      # the watchtower's gate
    '映月渡': ('映月渡', 0.94, 0.25, 300, dict(font='kai')), '飞花滑道': ('飞花滑道', 1.04, 0.25, 300, dict(font='kai')),      # jetty and water slide of the lake in the forest
    '百步穿杨': ('百步穿杨', 1.04, 0.25, 300, dict(font='kai')),      # the pavilion of the archery range
    '攀岩小栈': ('攀岩小栈', 1.04, 0.25, 300, dict(font='kai')),      # the climbers' shelter under the north cliff
    '凌波': ('凌波', 0.88, 1.46, 270, dict(tall=True, sign=True)),
    # the hot springs: the stone at the forecourt, the hut, the stall for eggs
    '山涧温泉': ('山涧温泉', 1.5, 0.62, 275, dict(sign=True)),
    '海崖瀑布': ('海崖瀑布', 1.5, 0.62, 200, dict(sign=True)),      # the stone where the path along the shore comes to the falls
    '匾 暖泉小憩': ('暖泉小憩', 1.16, 0.27, 300, dict(gilt=True)), '匾 温泉蛋': ('温泉蛋', 0.78, 0.22, 330, dict(gilt=True)),
    '匾 听潮轩': ('听潮轩', 1.3, 0.38, 290, dict(gilt=True)),
    **{t: (t, 0.25, 1.68, 270, dict(gilt=True, tall=True)) for t in ('一壶新水煎云影', '半壁圆窗纳海潮')},
    # the two paths along the coast
    **{t: (t, 1.5 if len(t) > 2 else 1.04, 0.5, 200, dict(sign=True)) for t in ('落霞步道', '望帆步道', '归帆', '听浪')},
    '听潮': ('听潮', 0.42, 0.88, 300, dict(tall=True, sign=True, ink=True)),
}
DIGITS = '零一二三四五六七八九'


def metres(n):
    t, h = divmod(n // 100, 10)
    return (('' if t == 1 and h == 0 else DIGITS[t]) + '千' if t else '') + (DIGITS[h] + '百' if h else '')


BOARDS = {
    '匾 望海峰': ('望海峰', 1.6, 0.46, 300, dict(gilt=True)), '匾 月牙湾': ('月牙湾', 1.6, 0.46, 300, dict(gilt=True)),
    '匾 望海阁': ('望海阁', 1.5, 0.46, 300, dict(gilt=True)),
    '匾 海天一色': ('海天一色', 1.3, 0.36, 260, dict(gilt=True)), '匾 气象万千': ('气象万千', 1.3, 0.36, 260, dict(gilt=True)),
    '匾 更上一层楼': ('更上一层楼', 1.0, 0.24, 300, dict(gilt=True)),
    **{t: (t, 0.25, 1.75, 270, dict(gilt=True, tall=True)) for t in ('天接沧溟浮日月', '楼临绝顶纳烟霞', '登高始觉千帆小', '望远方知四海宽')},
    **{t: (t, 0.27, 2.0, 250, dict(tall=True, font='kai')) for t in ('一径石阶通碧落', '四围海色入青山', '归路松风随步远', '满湾渔火照人还')},
    '快到了': ('快到了', 0.62, 0.25, 330, {}), '真的快到了': ('真的快到了', 0.68, 0.2, 330, {}), '这次没骗你': ('这次没骗你', 0.68, 0.2, 330, {}), '辛苦啦': ('辛苦啦', 0.52, 0.22, 330, {}),
    '听瀑台': ('听瀑台', 0.94, 0.25, 300, dict(font='kai')),
    '秘密基地': ('秘密基地', 0.98, 0.24, 300, dict(font='kai')),
    **{f'里程 {n}': (('望海峰', metres(n) + '米'), 0.36, 0.56, 270, dict(tall=True, font='kai')) for n in range(100, 1500, 100)},
}


def font(kind, size):
    name, url = FONTS[kind]
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, name)
    if not os.path.exists(path):
        urllib.request.urlretrieve(url, path)
    return ImageFont.truetype(path, size)


def glyph(ch, kind, size):
    """One character as a mask, cut out to its ink, and its size against the em."""
    f = font(kind, int(size))
    im, none = (Image.new('L', (int(size * 1.8),) * 2) for _ in range(2))
    ImageDraw.Draw(im).text((size * 0.4, size * 0.3), ch, font=f, fill=255)
    ImageDraw.Draw(none).text((size * 0.4, size * 0.3), '\ue123', font=f, fill=255)      # what it draws for a character it lacks
    box = im.getbbox()
    if not box or im.tobytes() == none.tobytes():
        raise SystemExit(f'{ch} is not in the {kind} font')
    return im.crop(box)


def noise(h, w, cell, seed):
    """Smooth noise of about -1 to 1 with features `cell` pixels wide."""
    r = np.random.default_rng(seed)
    a = nd.gaussian_filter(r.standard_normal((h, w)).astype(np.float32), cell / 2.5, mode='wrap')
    return a / (a.std() * 1.8)


def row(sheet, chars, kind, box, tall, fill=0.95, uneven=0.0):
    """Sets a line of characters by their ink, so that the gaps look equal and the line stands in the middle of its box."""
    x0, y0, w, h = box
    along, across = (h, w) if tall else (w, h)
    size = 400
    g = [glyph(c, kind, size) for c in chars]
    # a flat character like 一 keeps some room of its own
    ext = [max((i.height if tall else i.width), size * 0.34) for i in g]
    gap = size * (0.13 if tall else 0.12)
    k = min(along * fill / (sum(ext) + gap * (len(g) - 1)), across * fill / max((i.width if tall else i.height) for i in g))
    k = min(k, across * 1.05 / size)
    spare = min((along * fill - k * (sum(ext) + gap * (len(g) - 1))) / max(1, len(g) - 1), size * k * 0.22) if len(g) > 1 else 0
    total = k * (sum(ext) + gap * (len(g) - 1)) + spare * (len(g) - 1)
    at = (y0 if tall else x0) + (along - total) / 2
    for n, (i, e) in enumerate(zip(g, ext)):
        i = i.resize((max(1, round(i.width * k)), max(1, round(i.height * k))), Image.LANCZOS)
        mid = at + e * k / 2
        sway = uneven * across * (1 if n % 2 else -1)
        cx, cy = (x0 + w / 2 + sway, mid) if tall else (mid, y0 + h / 2 + sway)
        sheet.paste(255, (round(cx - i.width / 2), round(cy - i.height / 2)), i)
        at += e * k + gap * k + spare


def sign(sheet, x, y, size):
    """The year in small writing and under it a seal: the ground is cut away and the characters stand."""
    row(sheet, '丙午冬', 'xing', (x - size * 0.6, y, size * 1.2, size * 3.1), True)
    s = round(size * 1.15)
    seal = Image.new('L', (s, s))
    d = ImageDraw.Draw(seal)
    d.rounded_rectangle((0, 0, s - 1, s - 1), s * 0.12, fill=255)
    for k, ch in enumerate('海岛'):
        g = glyph(ch, 'kai', 300).resize((round(s * 0.42), round(s * 0.8)), Image.LANCZOS)
        seal.paste(0, (round(s * (0.53 - 0.45 * k)), round(s * 0.1)), g)       # read from the right
    sheet.paste(seal, (round(x - s / 2), round(y + size * 3.45)))


def layout(text, W, H, tall=False, sign_=False, kind='xing', gilt=False):
    sheet = Image.new('L', (W, H))
    if gilt:
        m = min(W, H) * (0.2 if tall else 0.15)
        row(sheet, text, 'kai', (m * 0.7, m, W - 1.4 * m, H - 2 * m) if tall else (m * 1.6, m, W - 3.2 * m, H - 2 * m), tall)
    elif isinstance(text, tuple):                                       # two columns, the first on the right
        a, b = text
        row(sheet, a, kind, (W * 0.5, 0, W * 0.5, H), True)
        row(sheet, b, kind, (0, H * 0.02, W * 0.5, H * 0.96), True, 0.9)
    elif sign_ and tall:
        row(sheet, text, kind, (W * 0.2, 0, W * 0.8, H), True, uneven=0.012)
        s = W * 0.1
        sign(sheet, W * 0.1, H - s * 5.1, s)
    elif sign_:
        s = H * 0.125
        row(sheet, text, kind, (0, 0, W - s * 2.1, H), False, uneven=0.012)
        sign(sheet, W - s * 0.95, H - s * 5.1, s)
    else:
        row(sheet, text, kind, (0, 0, W, H), tall)
    return np.asarray(sheet, np.float32) / 255


def shrink(a):
    h, w = a.shape[0] // SS, a.shape[1] // SS
    return a[:h * SS, :w * SS].reshape(h, SS, w, SS, -1).mean((1, 3)).squeeze()


def slope(height, k):
    """Normals of a height field, in the picture's frame: x to the right, y up."""
    gy, gx = np.gradient(height)
    n = np.dstack([-gx * k, gy * k, np.ones_like(height)])
    return n / np.linalg.norm(n, axis=2, keepdims=True)


def mix(a, b, t):
    return a + (b - a) * t[..., None]


def hexc(s):
    return np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


def cut(mask, seed, small=False):
    """Letters cut with a chisel: a groove with slanting walls, old vermilion in it that has gone where the weather gets at it."""
    H, W = mask.shape
    fine, mid, wide = noise(H, W, 3 * SS, seed), noise(H, W, 9 * SS, seed + 1), noise(H, W, 40 * SS, seed + 2)
    # the edge has crumbled a little
    m = nd.gaussian_filter(mask, 0.6 * SS) + 0.09 * fine + 0.05 * mid > 0.5
    d = nd.distance_transform_edt(m) / SS                                 # pixels of the finished picture
    floor = 2.6 if small else 5.0                                         # from here on the groove is as deep as it gets
    depth = np.where(d < floor, d - d * d / (2 * floor), floor / 2)
    height = nd.gaussian_filter(-depth * SS * 1.25 + (0.1 * fine + 0.12 * mid) * SS * m, 0.5 * SS)
    n = slope(height, 1.0)
    # less sky reaches the wall under the upper edge
    above = nd.gaussian_filter(np.roll(1 - m.astype(np.float32), round(2.0 * SS), 0), 1.6 * SS)
    shade = 1 - (0.3 if small else 0.45) * np.clip(above * 1.5, 0, 1) - 0.08 * np.clip(depth / (floor / 2), 0, 1)
    old = np.clip(0.5 + 0.35 * wide + 0.25 * mid, 0, 1)
    paint = mix(np.broadcast_to(hexc('#b84f38'), (H, W, 3)), hexc('#8c3525'), old)
    stone = np.broadcast_to(hexc('#5d5a55'), (H, W, 3))
    # worn along the edges and in patches
    worn = np.clip(1.25 - d / 1.3 + 0.35 * fine, 0, 1) * 0.55 + np.clip((0.75 * wide + 0.6 * mid + 0.45 * fine - 0.75) * 1.4, 0, 0.75)
    worn = np.clip(worn, 0, 0.85) * (0.4 if small else 1)
    color = mix(paint, stone, worn) * shade[..., None]
    alpha = m * (0.94 - 0.42 * worn)
    return color, alpha.astype(np.float32), n


def board(mask, seed):
    """A lacquered board with a gilt rim; the letters stand up from it, rounded, in gold leaf."""
    H, W = mask.shape
    grain = nd.gaussian_filter(np.random.default_rng(seed).standard_normal((H, W)).astype(np.float32), (SS * 0.8, SS * 14) if W > H else (SS * 14, SS * 0.8), mode='wrap')
    grain /= grain.std() * 2
    wide = noise(H, W, 30 * SS, seed + 2)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    edge = np.minimum(np.minimum(xx, W - 1 - xx), np.minimum(yy, H - 1 - yy)) / min(W, H)
    rim = (edge < 0.055) | ((edge > 0.085) & (edge < 0.1))
    m = (nd.gaussian_filter(mask, 0.35 * SS) > 0.5) | rim
    d = nd.distance_transform_edt(m) / SS
    r = 4.5
    t = np.clip(d / r, 0, 1)
    up = r * 0.62 * np.sqrt(1 - (1 - t) ** 2)
    n = slope(nd.gaussian_filter(up * SS + 0.12 * grain * SS * ~m, 0.5 * SS), 1.0)
    lacquer = mix(np.broadcast_to(hexc('#141f1e'), (H, W, 3)), hexc('#22322f'), np.clip(0.5 + 0.3 * grain + 0.3 * wide, 0, 1))
    under = nd.gaussian_filter(np.roll(m.astype(np.float32), round(1.8 * SS), 0), 1.4 * SS)
    lacquer = lacquer * (1 - 0.6 * under)[..., None]
    gold = mix(np.broadcast_to(hexc('#b98a35'), (H, W, 3)), hexc('#ecc873'), np.clip(0.25 + 0.75 * t + 0.25 * wide, 0, 1))
    return np.where(m[..., None], gold, lacquer), np.ones((H, W), np.float32), n


def ink(mask):
    """Black ink on paper: no relief, thinner where the brush ran dry."""
    c = np.zeros((*mask.shape, 3), np.float32) + hexc('#1b1a1c')
    n = np.zeros((*mask.shape, 3), np.float32); n[..., 2] = 1
    return c, mask * (0.94 - 0.16 * np.clip(noise(*mask.shape, 22, 5), 0, 1)), n


def lay(boxes):
    """Each piece as high up as it fits; where they lie, or the piece there is no room for."""
    place, G = {}, 4
    for k, w, h in boxes:
        P = place.values()
        spots = sorted({(y, x) for x in {0, *(a + c + G for a, _, c, _ in P)} for y in {0, *(b + d + G for _, b, _, d in P)}})
        spot = next(((x, y) for y, x in spots if x + w <= SIZE and y + h <= SIZE and all(x + w + G <= a or a + c + G <= x or y + h + G <= b or b + d + G <= y for a, b, c, d in P)), None)
        if not spot:
            return None, k
        place[k] = (*spot, w, h)
    return place, None


def atlas(items, name):
    """The tallest pieces first; when the sheet is too full for that, other orders."""
    boxes = [(k, int(round(v[1] * v[3])), int(round(v[2] * v[3]))) for k, v in items.items()]
    for order in (lambda b: (-b[2], -b[1]), lambda b: -b[1] * b[2], lambda b: -max(b[1:]), lambda b: (-b[1], -b[2]), lambda b: -b[1] - b[2]):
        place, left = lay(sorted(boxes, key=order))
        if place:
            break
    else:
        rng = np.random.default_rng(1)
        for _ in range(400):                                                       # a little out of order often does it
            place, left = lay(sorted(boxes, key=lambda b: -b[1] * b[2] * rng.uniform(0.5, 2)))
            if place:
                break
        else:
            raise SystemExit(f'{name}: no room for {left}')
    y = max(b + d for _, b, _, d in place.values())
    C = np.zeros((SIZE, SIZE, 3), np.float32); A = np.zeros((SIZE, SIZE), np.float32); N = np.zeros((SIZE, SIZE, 3), np.float32); N[..., 2] = 1
    C[:] = hexc('#22322f') if name == 'boards' else hexc('#6b2a20')
    rects = {}
    for n, (k, (x, y, w, h)) in enumerate(place.items()):
        text, mw, mh, _, o = items[k]
        mask = layout(text, w * SS, h * SS, o.get('tall', False), o.get('sign', False), o.get('font', 'xing'), o.get('gilt', False))
        c, a, nn = ink(mask) if o.get('ink') else board(mask, 100 * n) if o.get('gilt') else cut(mask, 100 * n + 1, name == 'boards' or not o.get('sign'))
        al = shrink(a)
        # colours weighted by what is seen of them, so that no fringe is left round the letters
        cc = shrink(c * a[..., None]) / np.maximum(al, 1e-4)[..., None]
        C[y:y + h, x:x + w] = np.where(al[..., None] > 0.02, cc, C[y:y + h, x:x + w])
        A[y:y + h, x:x + w] = al
        q = shrink(nn)
        N[y:y + h, x:x + w] = q / np.linalg.norm(q, axis=2, keepdims=True)
        rects[k] = [x, y, w, h, mw, mh]
    # the colour next to the letters runs on into what cannot be seen, for the smaller sizes of the picture
    empty = A < 0.02
    idx = nd.distance_transform_edt(empty, return_distances=False, return_indices=True)
    C = C[tuple(idx)]
    out = os.path.join(ROOT, 'public', 'textures')
    rgba = np.dstack([C, A])
    Image.fromarray((np.clip(rgba, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(f'{out}/{name}_c.webp', quality=88, alpha_quality=95, method=6, exact=True)
    Image.fromarray(((N * 0.5 + 0.5) * 255 + 0.5).astype(np.uint8)).save(f'{out}/{name}_n.webp', quality=88, method=6)
    print(name, f'{y} rows used,', *(f'{os.path.getsize(f"{out}/{name}{s}.webp") // 1024} KB' for s in ('_c', '_n')))
    return rects


if __name__ == '__main__':
    where, only = os.path.join(ROOT, 'src', 'world', 'carvings.json'), sys.argv[1:]              # names of sheets: only those are made anew
    r = json.load(open(where, encoding='utf-8')) if only else {}
    for name, items in (('carved', CARVED), ('boards', BOARDS), ('isles', ISLES)):
        if not only or name in only:
            r[name] = atlas(items, name)
    with open(where, 'w', encoding='utf-8') as f:
        f.write('{\n' + ',\n'.join(f'  "{s}": {{\n' + ',\n'.join(f'    {json.dumps(k, ensure_ascii=False)}: {json.dumps(v)}' for k, v in q.items()) + '\n  }' for s, q in r.items()) + '\n}\n')
