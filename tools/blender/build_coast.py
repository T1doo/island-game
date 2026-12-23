"""Builds public/models/coast.glb: what stands along the two coast paths (coast_pieces.py). Half a minute.

Run:  FONT=<MaShanZheng-Regular.ttf> python tools/blender/build_coast.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/coast.glb
The font (Ma Shan Zheng, Open Font License) is the one tools/textures/make_carvings.py fetches.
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


from coast_pieces import build_coast  # noqa: E402

build_coast(emit, os.environ['FONT'])
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'coast.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
