"""Pack the two sheets of emote-icons.mjs into public/ui/emotes.webp: python3 tools/characters/pack_emotes.py /tmp/emotes"""
import sys
from PIL import Image

kai, xia = (Image.open(f'{sys.argv[1]}-{who}.png').convert('RGBA') for who in ('kai', 'xia'))
CELL, COLS, SMALL = 288, 8, 144
rows = open('src/player/character/emotes.ts', encoding='utf-8').read().count("{ page: '")
used = [0, 0]
sheet = Image.new('RGBA', (COLS * SMALL, rows * SMALL))
for i in range(COLS * rows):
    x, y = i % COLS, i // COLS
    who = 1 - (x + y) % 2
    n, used[who] = used[who], used[who] + 1
    u, v = n % COLS, n // COLS
    tile = (kai, xia)[who].crop((u * CELL, v * CELL, (u + 1) * CELL, (v + 1) * CELL)).resize((SMALL - 6, SMALL - 6), Image.LANCZOS)
    sheet.paste(tile, (x * SMALL + 3, y * SMALL + 3))          # clear edges: the browser blends neighbours when it scales the sheet
sheet.save('public/ui/emotes.webp', quality=88, method=6)
