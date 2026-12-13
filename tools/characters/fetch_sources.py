"""Download the CC0 source packs the character build needs into tools/characters/.cache (not committed).

The packs are by Quaternius (https://quaternius.com), all CC0 1.0:
  - Universal Base Characters [Standard]     https://quaternius.com/packs/universalbasecharacters.html
  - Universal Animation Library [Standard]   https://quaternius.com/packs/universalanimationlibrary.html
  - Universal Animation Library 2 [Standard] https://quaternius.com/packs/universalanimationlibrary2.html

The official downloads sit behind itch.io, so this script reads the same files from public GitHub
projects that bundle them unmodified. If a mirror disappears, download the packs by hand and lay the
files out like this:
  .cache/ubc/       Superhero_{Male,Female}_FullBody.gltf + .bin + their T_*.png textures ("Godot - UE" export)
  .cache/ubc/hair/  Hair_*.gltf, Eyebrows_*.gltf + .bin + T_Hair_*.png ("Rigged to Head Bone" glTF)
  .cache/ual/       UAL1_Standard.glb, UAL2_Standard.glb

Usage: python tools/characters/fetch_sources.py [dest]
"""
import json
import os
import sys
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
DEST = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '.cache')

UBC = ('kirbycope/godot-3d-player-controller-v2', 'assets/universal_base_characters/')
UAL = ('series-ai/jam-ready-assets', '')
SOURCES = [
    (UBC, 'ubc', ['License_Standard.txt', 'Base Characters/Superhero_Male_FullBody.gltf', 'Base Characters/Superhero_Female_FullBody.gltf']),
    (UBC, 'ubc/hair', ['Hairstyles/Rigged/' + n + '.gltf' for n in
                       ('Hair_SimpleParted', 'Hair_Buzzed', 'Hair_BuzzedFemale', 'Hair_Long', 'Hair_Buns', 'Hair_Beard', 'Eyebrows_Regular', 'Eyebrows_Female')]),
    (UAL, 'ual', ['quaternius-universal-animation-library/3D/characters/UAL1_Standard.glb',
                  'quaternius-universal-animation-library-2/3D/characters/UAL2_Standard.glb']),
]


def fetch(repo, path, folder):
    out = os.path.join(folder, os.path.basename(path))
    if os.path.exists(out) and os.path.getsize(out) > 0:
        return out
    for host in ('raw.githubusercontent.com', 'media.githubusercontent.com/media'):      # the second serves git-lfs files
        url = f'https://{host}/{repo}/HEAD/' + urllib.parse.quote(path)
        try:
            data = urllib.request.urlopen(url, timeout=180).read()
        except Exception as e:      # noqa: BLE001 - report and try the next host
            print('  failed', url, e)
            continue
        if data[:40].startswith(b'version https://git-lfs'):
            continue
        with open(out, 'wb') as f:
            f.write(data)
        print(f'{len(data):>10}  {out}')
        return out
    raise SystemExit(f'could not download {path} from {repo}; see the notes at the top of this file')


for (repo, prefix), sub, paths in SOURCES:
    folder = os.path.join(DEST, sub)
    os.makedirs(folder, exist_ok=True)
    for p in paths:
        out = fetch(repo, prefix + p, folder)
        if out.endswith('.gltf'):      # pull in the buffers and textures the file points at
            with open(out) as f:
                g = json.load(f)
            for section in ('buffers', 'images'):
                for item in g.get(section, []):
                    uri = item.get('uri')
                    if uri and not uri.startswith('data:'):
                        fetch(repo, os.path.dirname(prefix + p) + '/' + urllib.parse.unquote(uri), folder)
print('sources ready in', DEST)
