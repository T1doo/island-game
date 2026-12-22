"""Builds public/models/junk.glb: the merchant's boat, its stall and the bell post (tools/boats/junk.py).

    python3 tools/boats/build_junk.py [--draft]        (pip install bpy numpy; --draft skips the baked light)
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bkit  # noqa: E402
import junk  # noqa: E402
from kit import reset_scene  # noqa: E402

DRAFT = '--draft' in sys.argv
reset_scene()
P = bkit.Pack()
junk.build(P)
boat = ['junk', 'junk_sail', 'junk_plank']
if DRAFT:
    for m in P.parts.values():
        m.w = [(0.0, 1.0)] * len(m.v)
else:
    bkit.tessellate(P, ['junk'], 0.8, ('wood', 'spar', 'paint'))
    bkit.bake(P, ['junk'], [(x, y, z, *r) for x, y, z, *r in junk.LAMPS if y > 1.0 and abs(x) < 1.3])
    for a in sorted({a for a, _ in P.parts} - {'junk'}):
        bkit.bake(P, [a], sky_far=0.8)
glb = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'junk.glb')
bkit.write(P, glb)
print('now compress it: ASSET_TOOLS=<dir> node tools/villa/pack.mjs public/models/junk.glb public/models/junk.glb')
