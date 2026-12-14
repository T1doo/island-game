"""Builds the beach and mountain set pieces with headless Blender and exports public/models/scenery.glb.

Run:  python tools/blender/build_scenery.py      (needs `pip install bpy numpy`)
Object naming: <asset>__<kind>__lod0, kinds are listed in scenery_beach.py. Placement is in src/world/Dressing.ts.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import export_glb, reset_scene  # noqa: E402

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'public', 'models')
reset_scene()
OBJECTS = []
TOTAL = {}


def emit(name, kind, lod, mb, **kw):
    if not mb.f:
        return
    o = mb.to_object(f'{name}__{kind}__lod{lod}', **kw)
    OBJECTS.append(o)
    TOTAL[name] = TOTAL.get(name, 0) + mb.tris()


from scenery_beach import build_beach  # noqa: E402

build_beach(emit)
try:
    from scenery_mountain import build_mountain  # noqa: E402
    build_mountain(emit)
except ImportError as e:
    print('mountain set skipped:', e)
for name, tris in TOTAL.items():
    print(f'  {name}: {tris} tris')
path = os.path.join(OUT, 'scenery.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects,', sum(TOTAL.values()), 'tris →', path, os.path.getsize(path) // 1024, 'KB')
