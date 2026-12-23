"""Builds public/models/ranch.glb: everything of 云坡牧场 (wood_ranch.py).

Run:  python tools/blender/build_ranch.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/ranch.glb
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


from wood_ranch import build_wood_ranch  # noqa: E402

build_wood_ranch(emit)
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'ranch.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
