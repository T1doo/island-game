"""Builds public/models/cable.glb: the cable car (scenery_cable.py). Under a minute.

Run:  python tools/blender/build_cable.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/cable.glb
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


from scenery_cable import build_cable  # noqa: E402

build_cable(emit)
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'cable.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
