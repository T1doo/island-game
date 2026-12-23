"""Builds public/models/traveller.glb: a small suitcase and what goes with it (scenery_traveller.py). Seconds.

Run:  python tools/blender/build_traveller.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/traveller.glb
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


from scenery_traveller import build_traveller  # noqa: E402

build_traveller(emit)
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'traveller.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
