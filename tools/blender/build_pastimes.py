"""Builds public/models/pastimes.glb: the stand of the bicycles and the sticks for writing in the sand (scenery_bikes.py). A few seconds.

Run:  python tools/blender/build_pastimes.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/pastimes.glb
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


from scenery_bikes import build_bikes  # noqa: E402

build_bikes(emit)
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'pastimes.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
