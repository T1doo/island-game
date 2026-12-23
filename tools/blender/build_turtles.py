"""Builds public/models/turtles.glb: what stands on 海龟沙滩 (wood_turtles.py). The turtles themselves are modelled in
src/sea/faunaModels.ts. Half a minute.

Run:  python tools/blender/build_turtles.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/turtles.glb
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


from wood_turtles import build_wood_turtles  # noqa: E402

build_wood_turtles(emit)
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'turtles.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
