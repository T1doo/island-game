"""Builds public/models/garden.glb: everything of 半亩园, what is built (wood_garden.py) and what grows (garden_plants.py).

Run:  python tools/blender/build_garden.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/garden.glb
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


from garden_plants import build_garden_plants  # noqa: E402
from wood_garden import build_wood_garden  # noqa: E402

build_wood_garden(emit)
build_garden_plants(emit)
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'garden.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
