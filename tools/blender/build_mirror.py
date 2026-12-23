"""Builds public/models/mirror.glb: what stands on 镜海滩 (wood_mirror.py). Half a minute.


Run:  python tools/blender/build_mirror.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/mirror.glb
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


from wood_mirror import build_wood_mirror  # noqa: E402

build_wood_mirror(emit)
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'mirror.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
