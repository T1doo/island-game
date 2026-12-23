"""Builds public/models/haul.glb: the boat, posts and gear of 大网滩 (scenery_haul.py). Some seconds.

Run:  python tools/blender/build_haul.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/haul.glb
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


from scenery_haul import build_haul  # noqa: E402

build_haul(emit)
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'haul.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
