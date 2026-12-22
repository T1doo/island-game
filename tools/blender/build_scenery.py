"""Builds the beach and mountain set pieces with headless Blender and exports public/models/scenery.glb,
the remodelled palms, banana plant and camp as public/models/plants.glb (they override props.glb),
the things to play with and village furniture of scenery_play.py as public/models/play.glb,
the surfing gear of scenery_surf.py as public/models/surf.glb,
the climbing cliff and the beach furniture of shore_*.py as public/models/shore.glb,
the house-building kit of scenery_build.py as public/models/build.glb,
what the islanders wear and carry (scenery_npc.py) as public/models/npc.glb,
and the plants of the western rainforest (forest_plants.py) the things at its lake (forest_lake.py) the giant banyan (forest_banyan.py) the bamboo maze (forest_maze.py) the archery range (forest_range.py) the plunge pool (forest_pool.py) and the spring (forest_spring.py) as public/models/forest.glb.

Run:  python tools/blender/build_scenery.py      (needs `pip install bpy numpy`)
Object naming: <asset>__<kind>__lod0, kinds are listed in scenery_beach.py. Placement is in src/world/Dressing.ts.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import export_glb, reset_scene  # noqa: E402

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'public', 'models')
reset_scene()
OBJECTS = []
TOTAL = {}


def emit(name, kind, lod, mb, **kw):
    if not mb.f:
        return
    o = mb.to_object(f'{name}__{kind}__lod{lod}', **kw)
    OBJECTS.append(o)
    TOTAL[name] = TOTAL.get(name, 0) + mb.tris()


from scenery_beach import build_beach  # noqa: E402

build_beach(emit)
from scenery_mountain import build_mountain  # noqa: E402
from scenery_plants import build_plants  # noqa: E402

build_mountain(emit)
from scenery_camp import build_camp  # noqa: E402

build_camp(emit)
from scenery_finery import build_finery  # noqa: E402

build_finery(emit)
from scenery_summit import build_summit  # noqa: E402

build_summit(emit)
from scenery_tower import build_tower  # noqa: E402

build_tower(emit)
from scenery_lighthouse import build_lighthouse  # noqa: E402

build_lighthouse(emit)
SCENERY = list(OBJECTS)
build_plants(emit)
PLANTS = OBJECTS[len(SCENERY):]
N_PLANTS = len(OBJECTS)
from scenery_play import build_play  # noqa: E402

build_play(emit)
from scenery_sights import build_sights  # noqa: E402

build_sights(emit)
PLAY = OBJECTS[N_PLANTS:]
from scenery_surf import build_surf  # noqa: E402

N_PLAY = len(OBJECTS)
build_surf(emit)
SURF = OBJECTS[N_PLAY:]
N_SURF = len(OBJECTS)
from shore_beach import build_lounge  # noqa: E402
from shore_cliff import build_cliff  # noqa: E402
from shore_sport import build_sport  # noqa: E402
from shore_tower import build_tower  # noqa: E402

build_cliff(emit)
build_tower(emit)
build_lounge(emit)
build_sport(emit)
SHORE = OBJECTS[N_SURF:]
N_SHORE = len(OBJECTS)
from scenery_build import build_kit  # noqa: E402

build_kit(emit)
BUILD = OBJECTS[N_SHORE:]
N_BUILD = len(OBJECTS)
from scenery_npc import build_npc  # noqa: E402

build_npc(emit)
NPC = OBJECTS[N_BUILD:]
from forest_plants import build_forest  # noqa: E402

N_NPC = len(OBJECTS)
build_forest(emit)
from forest_banyan import build_banyan  # noqa: E402
from forest_lake import build_lake  # noqa: E402
from forest_maze import build_maze  # noqa: E402
from forest_range import build_range  # noqa: E402
from forest_pool import build_pool  # noqa: E402
from forest_spring import build_spring  # noqa: E402

build_lake(emit)
build_banyan(emit)
build_maze(emit)
build_range(emit)
build_pool(emit)
build_spring(emit)
FOREST = OBJECTS[N_NPC:]
PLANTS = PLANTS[:N_PLANTS - len(SCENERY)]
for name, tris in TOTAL.items():
    print(f'  {name}: {tris} tris')
ONLY = [a for a in sys.argv[1:] if a.endswith('.glb')]          # e.g. `build_scenery.py play.glb` writes just that pack
for file, objs in (('scenery.glb', SCENERY), ('plants.glb', PLANTS), ('play.glb', PLAY), ('surf.glb', SURF), ('shore.glb', SHORE), ('build.glb', BUILD), ('npc.glb', NPC), ('forest.glb', FOREST)):
    if ONLY and file not in ONLY:
        continue
    path = os.path.join(OUT, file)
    export_glb(path, objs)
    print('exported', len(objs), 'objects →', path, os.path.getsize(path) // 1024, 'KB')
