"""Builds what stands on 七日滩 for the festivals, as public/models/feasts.glb.

Run:  python tools/blender/build_feasts.py      (needs `pip install bpy numpy`), then tools/blender/squeeze.mjs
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
        print(f'  {name}__{kind}: {len(mb.f)} faces')


from scenery_feasts import build_feasts  # noqa: E402

build_feasts(emit)
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'feasts.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
