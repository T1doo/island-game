"""Builds what lies and stands on the beaches as public/models/strand.glb: strand_shells.py (shells, starfish, wrack, driftwood) and
strand_gear.py (racks, trampoline, slackline post, gulls, easel, book, broom). The pack is loaded last and takes over the names it shares with older packs.

Run:  python tools/blender/build_strand.py [name …]     then node tools/blender/squeeze.mjs public/models/strand.glb
With names, only those are built, into /tmp/strand.glb, for a look.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import export_glb, reset_scene  # noqa: E402

ONLY = set(sys.argv[1:])
reset_scene()
OBJECTS, TOTAL = [], {}


def emit(name, kind, lod, mb, **kw):
    if not mb.f or (ONLY and name not in ONLY):
        return
    OBJECTS.append(mb.to_object(f'{name}__{kind}__lod{lod}', **kw))
    TOTAL[name] = TOTAL.get(name, 0) + mb.tris()


from strand_shells import build_shells  # noqa: E402

build_shells(emit)
from strand_gear import build_gear  # noqa: E402
build_gear(emit)
from shore_beach import canoe, clothesline, kayak  # noqa: E402
from scenery_props import woodpile  # noqa: E402
canoe(emit, loose=True)
kayak(emit, loose=True)
clothesline(emit, loose=True)
woodpile(emit, axe=False)
for name, tris in TOTAL.items():
    print(f'  {name}: {tris} tris')
path = '/tmp/strand.glb' if ONLY else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'strand.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
