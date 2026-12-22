"""Pack the pictures of shoot.mjs into the stamp sheets of the travel journal: python3 tools/journal/pack.py

Writes public/journal/<sheet>.webp and src/ui/journal/art.gen.ts. Pictures that are not in raw are taken over from the sheets as they
are, except those of places that views.mjs no longer has: a new place needs only its own picture. Cut-outs are trimmed and set in the middle of a square cell
(people stand on its lower edge); views fill a 4:3 cell."""
import glob, os, re
from PIL import Image, ImageEnhance, ImageStat

RAW, OUT = 'tools/journal/raw', 'public/journal'
SHEETS = {                     # name: (prefix of the ids, cell, columns, room left at the edges)
    'places': (None, (240, 180), 8, 0),
    'people': ('who-', (168, 168), 8, 5), 'animals': ('animal-', (168, 168), 5, 12),
    'fish': ('fish-', (168, 168), 6, 8), 'finds': (('dig-', 'chest', 'tide-'), (168, 168), 4, 18),
}
os.makedirs(OUT, exist_ok=True)
sheets, art = [], []


def view(path, cell):
    im = ImageEnhance.Color(Image.open(path).convert('RGB').resize(cell, Image.LANCZOS)).enhance(1.05)
    # a small picture needs more light than a large one, the ones from the forest and from the deep most of all
    light = ImageStat.Stat(im.convert('L')).mean[0]
    gamma = min(1.0, max(0.68, (light / 118) ** 0.55))
    return im.point([round(255 * (v / 255) ** gamma) for v in range(256)] * 3)


def person(im, cell, rim):
    box = im.getchannel('A').point(lambda a: 255 if a > 24 else 0).getbbox()
    solid = im.getchannel('A').load()
    # the head decides the frame, not whatever a hand or a guitar adds at the side: a square from above the hair to the chest
    top, side = box[1], min(im.width, int((im.height - box[1]) * 0.93))
    row = [x for x in range(im.width) if solid[x, min(im.height - 1, top + int(side * 0.3))] > 24]
    mid = (row[0] + row[-1]) // 2
    side = max(side, int((max(x for x in range(im.width) if solid[x, top + side // 4] > 24) - min(x for x in range(im.width) if solid[x, top + side // 4] > 24)) * 1.04))
    left = max(0, min(im.width - side, mid - side // 2))
    inner = cell[0]
    tile = Image.new('RGBA', cell)
    piece = im.crop((left, top, left + side, min(im.height, top + side))).resize((inner - rim, int((inner - rim) * (min(im.height, top + side) - top) / side)), Image.LANCZOS)
    tile.paste(piece, ((cell[0] - piece.width) // 2, cell[1] - piece.height))
    return tile


def thing(im, cell, rim):
    im = im.crop(im.getchannel('A').point(lambda a: 255 if a > 12 else 0).getbbox())
    k = min((cell[0] - 2 * rim) / im.width, (cell[1] - 2 * rim) / im.height)
    im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    tile = Image.new('RGBA', cell)
    tile.paste(im, ((cell[0] - im.width) // 2, (cell[1] - im.height) // 2))
    return tile


def kept(name, cell, cols, fresh):
    """The pictures already on this sheet, without those that were taken anew."""
    if not os.path.exists(f'{OUT}/{name}.webp'):
        return {}
    ids = re.findall(rf"'([^']+)': \['{name}', (\d+)\]", before)
    views = open('tools/journal/views.mjs').read()
    old = Image.open(f'{OUT}/{name}.webp').convert('RGB' if name == 'places' else 'RGBA')
    at = lambda i: (i % cols * cell[0], i // cols * cell[1])
    return {k: old.crop((*at(int(i)), at(int(i))[0] + cell[0], at(int(i))[1] + cell[1])) for k, i in ids if k not in fresh and (name != 'places' or re.search(rf"\b{k}'?: \[", views))}


before = open('src/ui/journal/art.gen.ts').read()
for name, (prefix, cell, cols, rim) in SHEETS.items():
    files = sorted(glob.glob(f'{RAW}/*.jpg' if prefix is None else f'{RAW}/*.png'))
    files = [f for f in files if prefix is None or os.path.basename(f).startswith(prefix)]
    fresh = {os.path.splitext(os.path.basename(f))[0]: f for f in files}
    old = kept(name, cell, cols, fresh)
    ids = sorted([*fresh, *old])
    if not ids:
        raise SystemExit(f'nothing for "{name}" in {RAW}: run tools/journal/shoot.mjs first')
    if not fresh and len(old) == before.count(f"['{name}', "):          # nothing new: the sheet stays as it is
        art += [f"  '{k}': ['{name}', {i}]," for i, k in enumerate(ids)]
        sheets.append(f"  {name}: {{ cols: {cols}, rows: {-(-len(ids) // cols)}, view: {'true' if prefix is None else 'false'} }},")
        continue
    rows = -(-len(ids) // cols)
    sheet = Image.new('RGB' if prefix is None else 'RGBA', (cols * cell[0], rows * cell[1]))
    for i, k in enumerate(ids):
        tile = old[k] if k in old else view(fresh[k], cell) if prefix is None else (person if name == 'people' else thing)(Image.open(fresh[k]).convert('RGBA'), cell, rim)
        sheet.paste(tile, (i % cols * cell[0], i // cols * cell[1]))
        art.append(f"  '{k}': ['{name}', {i}],")
    sheet.save(f'{OUT}/{name}.webp', quality=80 if prefix is None else 86, method=6)
    print(name, len(ids), sheet.size, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')
    sheets.append(f"  {name}: {{ cols: {cols}, rows: {rows}, view: {'true' if prefix is None else 'false'} }},")

with open('src/ui/journal/art.gen.ts', 'w') as f:
    f.write('/** Made by tools/journal/pack.py: which picture stands where on which sheet (public/journal/<sheet>.webp). */\n')
    f.write('export const SHEETS: Record<string, { cols: number; rows: number; view: boolean }> = {\n' + '\n'.join(sheets) + '\n};\n')
    f.write('export const ART: Record<string, [sheet: string, cell: number]> = {\n' + '\n'.join(art) + '\n};\n')
