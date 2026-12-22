"""Builds public/models/trail.glb, what stands along the stone path up the mountain (scenery_trail.py). About ten seconds.

Run:  python tools/blender/build_trail.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/trail.glb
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


from scenery_trail import build_trail  # noqa: E402

build_trail(emit)
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'trail.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
