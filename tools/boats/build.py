"""Builds public/models/sail.glb (the three-master, dinghies, jetty, buoys) and src/game/sail/ship.gen.ts.

    python3 tools/boats/build.py [--draft]        (pip install bpy numpy; --draft skips the baked light)
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bkit  # noqa: E402
import ship  # noqa: E402
import small  # noqa: E402
from kit import reset_scene  # noqa: E402

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
DRAFT = '--draft' in sys.argv
reset_scene()
# Things that are placed or moved by the game stand in the light of a lantern near them, in their own space.
_TABLE, _DECK = [(0.25, 0.75, 0.3, 0.75), (-0.5, 0.9, -0.4, 0.45)], [(0.5, 1.7, -1.5, 0.75), (-0.6, 1.7, -1.3, 0.75)]
LIT = {'dice_mat': _TABLE, 'dice_cup': _TABLE, 'die': _TABLE, 'ship_carriage': _DECK, 'ship_barrel': _DECK}
P = bkit.Pack()
ship.build(P)
blocks_ship = list(P.blocks)
small.build(P)
bkit.tessellate(P, ['ship_hull', 'ship_in', 'ship_rig', 'ship_mess', 'jetty_bay', 'jetty_head'], 1.0, ('wood', 'spar', 'paint'))
if not DRAFT:
    big = ['ship_hull', 'ship_in', 'ship_rig', 'ship_fine', 'ship_mess']
    bkit.bake(P, big, ship.LAMPS)
    for a in sorted({a for a, _ in P.parts} - set(big)):
        bkit.bake(P, [a], LIT.get(a, ()), sky_far=0.5)
else:
    for m in P.parts.values():
        m.w = [(0.0, 1.0)] * len(m.v)
glb = os.path.join(ROOT, 'public', 'models', 'sail.glb')
bkit.write(P, glb)

r = lambda v: round(float(v), 3)
blocks = [[r(a), r(b), r(c), r(d), r(e), r(f), int(g)] for a, b, c, d, e, f, g in blocks_ship]
with open(os.path.join(ROOT, 'src', 'game', 'sail', 'ship.gen.ts'), 'w') as f:
    f.write('// Written by tools/boats/build.py: do not edit. Ship space: +Z bow, +X port, y 0 at the waterline.\n')
    f.write('/** Solid boxes: x0, x1, y0, y1, z0, z1, and 1 when the camera must stay on this side of it. */\n')
    f.write('export const SHIP_BLOCKS: readonly (readonly number[])[] = ' + json.dumps(blocks, separators=(',', ':')).replace('],[', '],\n[') + ';\n')
    f.write('/** Yards that carry square sails: mast z, height, half length. */\n')
    f.write('export const SHIP_YARDS: Record<string, readonly [number, number, number]> = ' + json.dumps({k: [ship.MASTS[m][0] + 0.55, y, h] for k, (m, y, h) in ship.YARDS.items()}) + ';\n')
    f.write('/** Half breadth of the hull at deck height every metre from z = -19 to 19. */\n')
    f.write('export const SHIP_HALF: readonly number[] = ' + json.dumps([r(max(ship.half_z(z, 3.3), ship.half_z(z, 1.0))) if -18.4 < z < 18 else 0 for z in range(-19, 20)]) + ';\n')
    f.write('/** Half breadth at the waterline, every metre from z = -19 to 19. */\n')
    f.write('export const SHIP_WATER: readonly number[] = ' + json.dumps([r(ship.half_z(z, 0.05)) if -18.4 < z < 18 else 0 for z in range(-19, 20)]) + ';\n')
    f.write('/** Lanterns: x, y, z and how strong they are. */\n')
    f.write('export const SHIP_LAMPS: readonly (readonly [number, number, number, number])[] = ' + json.dumps([[r(v) for v in l] for l in ship.LAMPS]) + ';\n')
    f.write('/** Shrouds of the main mast that can be climbed: foot and head, by side (1 port, -1 starboard). */\n')
    f.write('export const SHIP_SHROUDS = ' + json.dumps({str(k): v for k, v in P.shroud.items()}) + ' as Record<string, number[][]>;\n')
print(len(blocks), 'blocks')
print('now compress it, with ASSET_TOOLS=<dir>: node tools/villa/pack.mjs public/models/sail.glb public/models/sail.glb && node tools/blender/squeeze.mjs public/models/sail.glb')
