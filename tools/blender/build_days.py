"""Builds 七日滩, the place where every day of the week is another one, as public/models/days.glb.

Run:  python tools/blender/build_days.py      (needs `pip install bpy numpy`), then tools/blender/squeeze.mjs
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


from scenery_days import build_days  # noqa: E402
from scenery_days2 import build_days2  # noqa: E402

build_days(emit)
build_days2(emit)
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'days.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
