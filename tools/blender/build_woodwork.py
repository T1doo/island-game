"""Builds public/models/woodwork.glb: the timber things of the forests (wood_*.py). Under a minute.

Run:  python tools/blender/build_woodwork.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/woodwork.glb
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


from wood_treehouse import build_treehouse  # noqa: E402

build_treehouse(emit)
from wood_pool import build_pool_deck  # noqa: E402

build_pool_deck(emit)
from wood_river import build_river  # noqa: E402

build_river(emit)
from wood_tower import build_watchtower  # noqa: E402

build_watchtower(emit)
from wood_climb import build_climb  # noqa: E402

build_climb(emit)
from wood_range import build_range  # noqa: E402

build_range(emit)
from wood_lake import build_wood_lake  # noqa: E402

build_wood_lake(emit)
from wood_tiny import build_tiny  # noqa: E402

build_tiny(emit)
from wood_pandas import build_pandas  # noqa: E402

build_pandas(emit)
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'woodwork.glb')
export_glb(path, OBJECTS)
print('exported', len(OBJECTS), 'objects', os.path.getsize(path) // 1024, 'KB')
