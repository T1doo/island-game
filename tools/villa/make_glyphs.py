"""Outlines of the characters one can trace in the study: ATLAS_FONT_CACHE=<folder with the font> python tools/villa/make_glyphs.py

Reads Ma Shan Zheng (SIL Open Font License, google/fonts ofl/mashanzheng) and writes src/ui/study/glyphs.ts: for every
character an SVG path in a square of 1000 units, y down, set in the middle of the square.
A second hand, Zhi Mang Xing (SIL Open Font License, ofl/zhimangxing), goes into src/ui/study/replyGlyphs.ts the same way.
"""
import os

from fontTools.misc.transform import Transform
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
TRACE = '松海山云月风静福寿和乐安春梦鹤永茶泉花竹雪喜心家'
OTHER = '听书屋一二三四五六七'          # the seal, the names of the strings


REPLIES = ['好字。墨再浓一点。', '这回手不抖了。', '比我年轻时强。', '收笔再慢半分。', '夜里又来看了一遍。', '有风，好。']


def outlines(font, chars, height=780):
    f = TTFont(os.path.join(os.environ['ATLAS_FONT_CACHE'], font))
    gs, cmap, out = f.getGlyphSet(), f.getBestCmap(), []
    for c in dict.fromkeys(chars):
        g = gs[cmap[ord(c)]]
        b = BoundsPen(gs)
        g.draw(b)
        x0, y0, x1, y1 = b.bounds
        k = height / max(x1 - x0, y1 - y0, 0.8 * f['head'].unitsPerEm)
        pen = SVGPathPen(gs, ntos=lambda v: str(round(v)))
        g.draw(TransformPen(pen, Transform(k, 0, 0, -k, 500 - k * (x0 + x1) / 2, 500 + k * (y0 + y1) / 2)))
        out.append(f"  '{c}': '{pen.getCommands()}',")
    return '{\n' + '\n'.join(out) + '\n};\n'


def main():
    study = os.path.join(ROOT, 'src', 'ui', 'study')
    with open(os.path.join(study, 'replyGlyphs.ts'), 'w', encoding='utf-8') as h:
        h.write('// Written by tools/villa/make_glyphs.py from Zhi Mang Xing (SIL Open Font License 1.1). Paths in a square of 1000 units.\n'
                'export const REPLIES = [' + ', '.join(f"'{r}'" for r in REPLIES) + '];\n'
                'export const REPLY_GLYPHS: Record<string, string> = ' + outlines('ZhiMangXing-Regular.ttf', ''.join(REPLIES)))
    if not os.path.exists(os.path.join(os.environ['ATLAS_FONT_CACHE'], 'MaShanZheng-Regular.ttf')):
        return
    with open(os.path.join(study, 'glyphs.ts'), 'w', encoding='utf-8') as h:
        h.write('// Written by tools/villa/make_glyphs.py from Ma Shan Zheng (SIL Open Font License 1.1). Paths in a square of 1000 units.\n'
                f"/** The characters one can trace, in the order they are offered. */\nexport const TRACE = '{TRACE}';\n"
                'export const GLYPHS: Record<string, string> = ' + outlines('MaShanZheng-Regular.ttf', TRACE + OTHER))


if __name__ == '__main__':
    main()
