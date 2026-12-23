"""Builds public/models/phoenix.glb: the old flame tree of 凤凰花谷 and its swing (forest_phoenix.py). Half a minute.

Run:  python tools/blender/build_phoenix.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/phoenix.glb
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


from forest_phoenix import build_phoenix  # noqa: E402

build_phoenix(emit)
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'phoenix.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
