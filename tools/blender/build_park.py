"""Builds public/models/park.glb: the amusement park (scenery_park.py, park_sea.py). Under a minute.

Run:  ASSET_TOOLS=<dir> python tools/blender/build_park.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/park.glb
(names after a -- build only those parts, into /tmp/park.glb, to look at them)
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import export_glb, reset_scene  # noqa: E402

reset_scene()
OBJECTS = []


def emit(name, kind, lod, mb, **kw):
    if mb.f:
        OBJECTS.append(mb.to_object(f'{name}__{kind}__lod{lod}', **kw))
        print(f'  {name} {kind} lod{lod}: {mb.tris()} tris')


import scenery_park  # noqa: E402

path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'park.glb')
if '--' in sys.argv:
    path = '/tmp/park.glb'
    for part in sys.argv[sys.argv.index('--') + 1:]:
        getattr(scenery_park, part)(emit)
else:
    scenery_park.build_park(emit)
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
