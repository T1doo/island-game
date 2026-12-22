"""Builds the jungle's trees and bushes (forest_trees.py) into public/models/trees.glb.

Run:  python tools/blender/build_trees.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/trees.glb
(needs `pip install bpy numpy`; about ten seconds)
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import export_glb, reset_scene  # noqa: E402
from forest_trees import build_trees  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'trees.glb')
reset_scene()
OBJECTS = []


def emit(name, kind, lod, mb, **kw):
    if mb.f:
        OBJECTS.append(mb.to_object(f'{name}__{kind}__lod{lod}', **kw))


build_trees(emit)
export_glb(OUT, OBJECTS)
