"""Builds the tents, the old pier and its houses, the lagoon landing and the dressed-stone terraces
(scenery_harbor.py) with headless Blender and exports them as public/models/harbor.glb.

Run:  python tools/blender/build_harbor.py      (needs `pip install bpy numpy`), then tools/blender/squeeze.mjs
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import export_glb, reset_scene  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'harbor.glb')
reset_scene()
OBJECTS, TOTAL = [], {}


def emit(name, kind, lod, mb, **kw):
    if not mb.f:
        return
    OBJECTS.append(mb.to_object(f'{name}__{kind}__lod{lod}', **kw))
    TOTAL[name] = TOTAL.get(name, 0) + mb.tris()


from scenery_harbor import build_harbor  # noqa: E402
from scenery_cave import build_cave  # noqa: E402
from scenery_pots import build_pots  # noqa: E402
from scenery_heliport import build_heliport  # noqa: E402
from scenery_scope import build_scope  # noqa: E402
from scenery_village import build_village  # noqa: E402
from scenery_yard import build_yard  # noqa: E402

build_harbor(emit)
build_village(emit)
build_yard(emit)
build_pots(emit)
build_heliport(emit)
build_scope(emit)
build_cave(emit)
for name, tris in TOTAL.items():
    print(f'  {name}: {tris} tris')
export_glb(OUT, OBJECTS)
print('exported', len(OBJECTS), 'objects →', OUT, os.path.getsize(OUT) // 1024, 'KB')
