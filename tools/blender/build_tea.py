"""Builds public/models/tea.glb: the clipped rows of the tea hill (tea_rows.py). A few seconds.

Run:  python tools/blender/build_tea.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/tea.glb
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import export_glb, reset_scene  # noqa: E402

reset_scene()
OBJECTS = []


def emit(name, kind, lod, mb, **kw):
    OBJECTS.append(mb.to_object(f'{name}__{kind}__lod{lod}', **kw))
    print(f'  {name} {kind} lod{lod}: {mb.tris()} tris')


from tea_rows import build_tea  # noqa: E402

build_tea(emit)
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'tea.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
