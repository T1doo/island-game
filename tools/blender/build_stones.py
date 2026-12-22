"""Builds public/models/stones.glb, every natural and carved stone of the island (stonework.py, stone.py). About a minute.

Run:  python tools/blender/build_stones.py && ASSET_TOOLS=<dir> node tools/blender/squeeze.mjs public/models/stones.glb
      ... build_stones.py <file.glb> boulders,spring     only these, into another file, to look at them
"""
import os
import pickle
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor

for k in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS'):
    os.environ.setdefault(k, '1')                 # the groups share the processors, one each
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from kit import export_glb, reset_scene  # noqa: E402

reset_scene()
import stonework  # noqa: E402

if sys.argv[1:2] == ['--part']:                   # one group of stones, in a process of its own
    got = []
    stonework.PARTS[sys.argv[2]](lambda name, kind, lod, mb, **kw: got.append((name, kind, lod, vars(mb), kw)) if mb.f else None)
    with open(sys.argv[3], 'wb') as f:
        pickle.dump(got, f)
    sys.exit()

t0, objects = time.time(), []
path = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(HERE, '..', '..', 'public', 'models', 'stones.glb')
parts = sys.argv[2].split(',') if len(sys.argv) > 2 else list(stonework.PARTS)
with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor(os.cpu_count()) as pool:
    for part, _ in zip(parts, pool.map(lambda q: subprocess.run([sys.executable, __file__, '--part', q, f'{tmp}/{q}'], check=True), parts)):
        with open(f'{tmp}/{part}', 'rb') as f:
            made = pickle.load(f)
        for name, kind, lod, mesh, kw in made:
            mb = stonework.MB()
            vars(mb).update(mesh)
            objects.append(mb.to_object(f'{name}__{kind}__lod{lod}', **kw))
            print(f'  {name} {kind} {lod}: {mb.tris()} tris', ' '.join(f'{min(a):.2f}..{max(a):.2f}' for a in zip(*mb.v)), f'{time.time() - t0:.0f} s', flush=True)
export_glb(path, objects)
print('exported', len(objects), 'objects', os.path.getsize(path) // 1024, 'KB')
