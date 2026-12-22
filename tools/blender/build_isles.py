"""Builds the islands that stand in the sea off Crescent Bay (bay_isles.py) into public/models/isles.glb.

Run:  python tools/blender/build_isles.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/isles.glb
(needs `pip install bpy numpy scipy scikit-image fast-simplification`). Placement is in src/world/Bay.ts.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import export_glb, reset_scene  # noqa: E402
from bay_isles import build_isles  # noqa: E402

reset_scene()
OBJECTS = []


def emit(name, kind, lod, mb, **kw):
    if mb.f:
        OBJECTS.append(mb.to_object(f'{name}__{kind}__lod{lod}', **kw))
        print(f'  {name}: {kind} {mb.tris()}')


build_isles(emit)
export_glb(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'isles.glb'), OBJECTS)
