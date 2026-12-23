"""Builds public/models/canopy.glb: the canopy walk with its three trees, the lift, the orchids and the leaf boat (wood_canopy.py).

Run:  python tools/blender/build_canopy.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/canopy.glb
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


from wood_canopy import build_canopy  # noqa: E402

build_canopy(emit)
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'canopy.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
