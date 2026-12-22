"""Builds public/models/summit.glb, everything on top of the island (scenery_summit.py). About twenty seconds.

Run:  python tools/blender/build_summit.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/summit.glb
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
        print(f'  {name} {kind}: {mb.tris()} tris')


from scenery_summit import build_summit  # noqa: E402

build_summit(emit)
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'summit.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
