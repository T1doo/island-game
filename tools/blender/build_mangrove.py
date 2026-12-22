"""Builds public/models/mangrove.glb: trees, seedlings, timber and animals of 红树湾 (forest_mangrove.py, wood_mangrove.py,
mangrove_life.py). Under a minute.

Run:  python tools/blender/build_mangrove.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/mangrove.glb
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


from forest_mangrove import build_mangroves  # noqa: E402
from wood_mangrove import build_wood_mangrove  # noqa: E402
from mangrove_life import build_life  # noqa: E402

build_mangroves(emit)
build_wood_mangrove(emit)
build_life(emit)
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'mangrove.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
