"""Builds public/models/teahouse.glb, the tea house on the summit of 石门岛 with its furniture and the armillary sphere (scenery_teahouse.py). About twenty seconds.

Run:  python tools/blender/build_teahouse.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/teahouse.glb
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


from scenery_teahouse import build_teahouse  # noqa: E402

build_teahouse(emit)
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'teahouse.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
