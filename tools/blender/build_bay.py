"""Builds what stands round the starting point in Crescent Bay, and exports public/models/bay.glb.
The islands out at sea have their own pack, see build_isles.py.

Run:  python tools/blender/build_bay.py      (needs `pip install bpy numpy`)
      with a file and names behind it, only those models go into that file (to look at them)
then: node tools/blender/squeeze.mjs public/models/bay.glb
Placement is in src/world/Bay.ts.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import export_glb, reset_scene  # noqa: E402

reset_scene()
OBJECTS, TOTAL = [], {}


def emit(name, kind, lod, mb, **kw):
    if not mb.f or (len(sys.argv) > 1 and name not in sys.argv[2:]):
        return
    mb.v = [tuple(round(float(q) * 1024) / 1024 for q in p) for p in mb.v]        # whole millimetres pack small
    OBJECTS.append(mb.to_object(f'{name}__{kind}__lod{lod}', **kw))
    TOTAL.setdefault(name, []).append(f'{kind} {mb.tris()}')


from bay_dig import build_dig  # noqa: E402
from bay_dolphin import dolphin  # noqa: E402
from bay_garden import build_garden  # noqa: E402
from bay_gate import trail_gate  # noqa: E402
from bay_hut import hut  # noqa: E402
from bay_shore import build_shore  # noqa: E402
from bay_signs import arm, finger_post, map_board  # noqa: E402

build_shore(emit)
trail_gate(emit)
hut(emit)
map_board(emit)
finger_post(emit)
arm(emit)
build_garden(emit)
dolphin(emit)
build_dig(emit)
for name, parts in TOTAL.items():
    print(f'  {name}: {", ".join(parts)}')
export_glb(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'bay.glb'), OBJECTS)
