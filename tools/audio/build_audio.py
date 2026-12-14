#!/usr/bin/env python3
"""Build the game's audio from CC0 sources.

Downloads every source listed below (Freesound previews, OpenGameArt files), cuts and
cleans them, makes seamless loops, levels everything and writes MP3s to public/audio/
plus the typed table src/audio/sounds.gen.ts and the credits table docs/AUDIO_CREDITS.md.

    pip install numpy py7zr        # ffmpeg must be on PATH
    python tools/audio/build_audio.py [--only amb|sfx|music]

Downloads are cached in tools/audio/.cache (not committed). Every source is CC0; the
script refuses a Freesound sound whose page does not say so.
"""
import concurrent.futures as cf
import html
import json
import os
import re
import subprocess
import sys
import urllib.parse
import urllib.request

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CACHE = os.path.join(ROOT, 'tools', 'audio', '.cache')
OUT = os.path.join(ROOT, 'public', 'audio')
SR = 44100
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) audio-build'}

# ---------------------------------------------------------------------------------------
# Sources. fs = Freesound sound id.
# ---------------------------------------------------------------------------------------
FS = {
    'shore': 578524, 'lap': 518669, 'surf': 659001, 'wind_trees': 546759, 'wind_high': 135193,
    'jungle': 423711, 'birds': 214676, 'crickets': 175020, 'frogs': 135561, 'waterfall': 383732,
    'river': 446019, 'underwater': 504641, 'fire': 637523, 'cave': 234554, 'swim': 438845,
    'gull_a': 510917, 'gull_b': 166703, 'gull_c': 166707, 'owl': 465697,
    'st_grass': 521587, 'st_wood': 521589, 'st_water': 861369, 'st_dirt': 264474,
    'splash_big': 9508, 'splash_mid': 436792, 'splash_small': 398032,
    'whoosh': 496188, 'bubbles': 539823, 'rustle_bush': 106114, 'rustle_tree': 540278,
    'pop': 824189, 'click': 528561, 'chime': 878249,
}
FANTOZZI = 'https://opengameart.org/sites/default/files/Fantozzi-footsteps.7z'
FANTOZZI_PAGE = 'https://opengameart.org/content/fantozzis-footsteps-grasssand-stone'

# Looping ambience: name → (source, start s, loop length s, crossfade s, channels, high-pass Hz, level dB, peak dB)
LOOPS = {
    'shore':      ('shore', 10, 46, 3.0, 2, 60, -23, -3),
    'lap':        ('lap', 3, 36, 3.0, 2, 90, -25, -4),
    'surf':       ('surf', 20, 48, 3.0, 2, 45, -21, -2),
    'wind_trees': ('wind_trees', 1, 25, 3.0, 2, 90, -25, -4),
    'wind_high':  ('wind_high', 22, 40, 4.0, 2, 60, -23, -3),
    'jungle':     ('jungle', 1, 34, 3.0, 2, 160, -24, -3),
    'birds':      ('birds', 4, 56, 3.0, 2, 300, -27, -4),
    'crickets':   ('crickets', 2, 38, 3.0, 2, 600, -26, -5),
    'frogs':      ('frogs', 2, 40, 3.0, 2, 180, -26, -4),
    'waterfall':  ('waterfall', 0.5, 21, 3.0, 2, 35, -20, -2),
    'river':      ('river', 24, 26, 3.0, 1, 120, -24, -4),
    'underwater': ('underwater', 2, 30, 4.0, 2, 25, -22, -3),
    'fire':       ('fire', 2, 28, 2.0, 1, 90, -27, -3),
    'cave':       ('cave', 1, 28, 2.0, 1, 150, -32, -5),
    'swim':       ('swim', 22.5, 15, 2.0, 2, 90, -24, -3),
}

# One-shots: name → list of (source, start s, length s) ; None start/length = whole file.
# fade-out length and level are per group.
SHOTS = {
    'step_grass': dict(src='st_grass', cuts=[(0.08, 0.30), (0.78, 0.26), (1.47, 0.24), (2.26, 0.24), (3.04, 0.28), (3.78, 0.24)], hp=110, peak=-5, fade=0.08),
    'step_wood':  dict(src='st_wood', cuts=[(0.08, 0.24), (0.51, 0.22), (0.91, 0.24), (1.38, 0.24), (1.80, 0.26), (2.24, 0.24)], hp=70, peak=-5, fade=0.08),
    'step_water': dict(src='st_water', cuts=[(0.10, 0.46), (0.70, 0.44), (1.23, 0.44), (2.21, 0.52), (2.82, 0.48), (7.28, 0.42)], hp=120, peak=-5, fade=0.12),
    'step_dirt':  dict(src='st_dirt', cuts=[(13.09, 0.34), (13.93, 0.36), (14.86, 0.34), (15.77, 0.34), (16.69, 0.36), (8.65, 0.42)], hp=110, peak=-5, fade=0.08),
    'gull':       dict(cuts=[('gull_a', 0.5, 4.4), ('gull_a', 4.6, 4.6), ('gull_a', 8.8, 4.0), ('gull_b', 0.0, 7.2), ('gull_c', 0.0, 5.5)], hp=500, peak=-4, fade=0.5, fade_in=0.25),
    'owl':        dict(cuts=[('owl', 0.0, 4.35)], hp=200, peak=-4, fade=0.3, fade_in=0.05),
    'splash_big':   dict(cuts=[('splash_big', 0.0, 2.0)], hp=50, peak=-2, fade=0.4),
    'splash_mid':   dict(cuts=[('splash_mid', 0.0, 1.8)], hp=70, peak=-3, fade=0.4),
    'splash_small': dict(cuts=[('splash_small', 0.0, 1.3)], hp=120, peak=-4, fade=0.3),
    'whoosh':     dict(cuts=[('whoosh', 0.0, 0.5)], hp=120, peak=-6, fade=0.12, fade_in=0.02),
    'bubbles':    dict(cuts=[('bubbles', 0.55, 3.6)], hp=120, peak=-4, fade=0.8, fade_in=0.03),
    'rustle':     dict(cuts=[('rustle_bush', 0.0, 2.6), ('rustle_tree', 0.0, 1.3)], hp=150, peak=-4, fade=0.3),
    'pop':        dict(cuts=[('pop', 0.0, 0.55)], hp=60, peak=-5, fade=0.1),
    'click':      dict(cuts=[('click', 0.0, 0.2)], hp=60, peak=-6, fade=0.03),
    'chime':      dict(cuts=[('chime', 0.0, 1.0)], hp=60, peak=-6, fade=0.25),
}

# Music: name → (file url, page url, title, author)
MUSIC = {
    'sunset_plains':   ('https://opengameart.org/sites/default/files/sunset_plains_0.mp3', 'https://opengameart.org/content/sunset-plains', 'Sunset Plains', 'Yoiyami'),
    'meadow_thoughts': ('https://opengameart.org/sites/default/files/Meadow%20Thoughts.ogg', 'https://opengameart.org/content/meadow-thoughts', 'Meadow Thoughts', 'Écrivain'),
    'seaside_village': ('https://opengameart.org/sites/default/files/Sea%20side%20Village.mp3', 'https://opengameart.org/content/seaside-village', 'Seaside Village', 'KarateStudios'),
    'another_august':  ('https://opengameart.org/sites/default/files/013_Another_August.mp3', 'https://opengameart.org/content/another-august', 'Another August', 'cynicmusic (The Cynic Project)'),
    'midnight_sands':  ('https://opengameart.org/sites/default/files/midnight_sands_no_sfx.mp3', 'https://opengameart.org/content/midnight-sands', 'Midnight Sands', 'Tsorthan Grove'),
}
MUSIC_LUFS = -20.0


# ---------------------------------------------------------------------------------------
def fetch(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90).read()


def cached(name, getter):
    path = os.path.join(CACHE, name)
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        data = getter()
        with open(path, 'wb') as f:
            f.write(data)
    return path


def freesound(key):
    """Return (path, meta) for a Freesound sound: the HQ Ogg preview, after checking the licence."""
    sid = FS[key]
    meta_path = os.path.join(CACHE, 'fs', f'{sid}.json')
    ogg_path = os.path.join(CACHE, 'fs', f'{sid}.ogg')
    if os.path.exists(meta_path) and os.path.exists(ogg_path):
        return ogg_path, json.load(open(meta_path))
    page = fetch(f'https://freesound.org/s/{sid}/').decode('utf8', 'replace')
    if 'creativecommons.org/publicdomain/zero/1.0' not in page:
        raise SystemExit(f'Freesound {sid} ({key}) is not CC0, refusing to use it')
    title = html.unescape(re.search(r'<meta property="og:audio:title" content="([^"]*)"', page).group(1))
    user = re.search(rf'/people/([^/]+)/sounds/{sid}/', page).group(1)
    m = re.search(rf'https://cdn\.freesound\.org/previews/\d+/{sid}_\d+-[a-z]+\.(?:ogg|mp3)', page)
    url = re.sub(r'-[a-z]+\.(ogg|mp3)$', '-hq.ogg', m.group(0))
    os.makedirs(os.path.dirname(ogg_path), exist_ok=True)
    with open(ogg_path, 'wb') as f:
        f.write(fetch(url))
    meta = {'id': sid, 'title': title, 'user': user, 'url': f'https://freesound.org/people/{user}/sounds/{sid}/'}
    json.dump(meta, open(meta_path, 'w'), ensure_ascii=False)
    return ogg_path, meta


def fantozzi():
    """Extract the Fantozzi footsteps pack, return {name: flac path}."""
    import py7zr
    d = os.path.join(CACHE, 'fantozzi')
    if not os.path.isdir(os.path.join(d, 'Fantozzi-footsteps')):
        arc = cached('fantozzi.7z', lambda: fetch(FANTOZZI))
        with py7zr.SevenZipFile(arc) as z:
            z.extractall(d)
    flac = os.path.join(d, 'Fantozzi-footsteps', 'flac')
    return {f[len('Fantozzi-'):-len('.flac')]: os.path.join(flac, f) for f in sorted(os.listdir(flac)) if f.endswith('.flac')}


def decode(path, channels, start=None, length=None, hp=None):
    cmd = ['ffmpeg', '-v', 'error']
    if start is not None:
        cmd += ['-ss', f'{start}']
    if length is not None:
        cmd += ['-t', f'{length}']
    cmd += ['-i', path]
    if hp:
        cmd += ['-af', f'highpass=f={hp}:poles=2']
    cmd += ['-f', 'f32le', '-ac', str(channels), '-ar', str(SR), '-']
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, channels).astype(np.float64)


def db(x):
    return 10 ** (x / 20)


def level(a, rms_db=None, peak_db=-3.0):
    """Scale to the target RMS, but never let the 99.9th percentile peak pass peak_db; soft-clip the rest."""
    peak = np.percentile(np.abs(a), 99.9) + 1e-9
    gain = db(peak_db) / peak
    if rms_db is not None:
        rms = np.sqrt((a ** 2).mean()) + 1e-9
        gain = min(gain, db(rms_db) / rms)
    a = a * gain
    knee = db(peak_db)
    over = np.abs(a) > knee
    a[over] = np.sign(a[over]) * (knee + (1 - knee) * np.tanh((np.abs(a[over]) - knee) / (1 - knee)))
    return a


def encode(a, out, quality):
    os.makedirs(os.path.dirname(out), exist_ok=True)
    ch = a.shape[1]
    cmd = ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', str(ch), '-ar', str(SR), '-i', '-',
           '-c:a', 'libmp3lame', '-q:a', str(quality), '-map_metadata', '-1', out]
    subprocess.run(cmd, input=a.astype(np.float32).tobytes(), check=True)


# Extra audio after the loop point. The file's content repeats with period = loop length, so the
# player can loop any window of that length and never touch the encoder padding at either end.
LOOP_TAIL = 0.5


def build_loops():
    table = {}
    for name, (src, start, length, xf, ch, hp, rms_db, peak_db) in LOOPS.items():
        path, _ = freesound(src)
        a = decode(path, ch, start, length + xf + 0.05, hp)
        n, x = int(length * SR), int(xf * SR)
        if len(a) < n + x:
            raise SystemExit(f'{name}: source too short ({len(a) / SR:.1f}s)')
        t = np.linspace(0, 1, x)[:, None]
        loop = a[:n].copy()
        # equal-power crossfade of the material just past the loop end into the loop start
        loop[:x] = a[:x] * np.sin(t * np.pi / 2) + a[n:n + x] * np.cos(t * np.pi / 2)
        loop = level(loop, rms_db, peak_db)
        out = np.concatenate([loop, loop[:int(LOOP_TAIL * SR)]])
        encode(out, os.path.join(OUT, 'amb', f'{name}.mp3'), 6)
        table[name] = length
        print(f'  loop {name:11s} {length:5.1f}s {ch}ch')
    return table


def fades(a, fade_in, fade_out):
    a = a.copy()
    i, o = max(1, int(fade_in * SR)), max(1, int(fade_out * SR))
    a[:i] *= np.linspace(0, 1, i)[:, None]
    a[-o:] *= (np.linspace(1, 0, o) ** 2)[:, None]
    return a


def build_shots():
    table = {}
    fz = fantozzi()
    groups = dict(SHOTS)
    files = []
    for name, g in groups.items():
        for i, cut in enumerate(g['cuts']):
            src, start, length = (g['src'],) + cut if len(cut) == 2 else cut
            path, _ = freesound(src)
            a = decode(path, 1, start, length, g.get('hp'))
            a = fades(level(a, None, g['peak']), g.get('fade_in', 0.004), g['fade'])
            files.append((name, i, a))
    for surface, key in (('step_sand', 'Sand'), ('step_rock', 'Stone')):
        for i, side in enumerate(['L1', 'R1', 'L2', 'R2', 'L3', 'R3']):
            a = decode(fz[key + side], 1, hp=90)
            a = fades(level(a, None, -5), 0.003, 0.06)
            files.append((surface, i, a))
    # match loudness inside each footstep group so no single step sticks out
    by = {}
    for name, i, a in files:
        by.setdefault(name, []).append((i, a))
    for name, items in by.items():
        if name.startswith('step_'):
            rms = [np.sqrt((a ** 2).mean()) for _, a in items]
            target = float(np.median(rms))
            items = [(i, np.clip(a * min(1.6, target / r), -0.98, 0.98)) for (i, a), r in zip(items, rms)]
        for i, a in items:
            encode(a, os.path.join(OUT, 'sfx', f'{name}_{i + 1}.mp3'), 5)
        table[name] = len(items)
        print(f'  shot {name:13s} x{len(items)}')
    return table


def build_music():
    table = {}
    for name, (url, _page, title, _author) in MUSIC.items():
        ext = url.rsplit('.', 1)[1]
        src = cached(f'music/{name}.{ext}', lambda: fetch(url))
        log = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', src, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
        lufs = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', log)[-1])
        gain = MUSIC_LUFS - lufs
        dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src], capture_output=True, text=True).stdout)
        out = os.path.join(OUT, 'music', f'{name}.mp3')
        os.makedirs(os.path.dirname(out), exist_ok=True)
        af = f'volume={gain:.2f}dB,alimiter=limit=0.89:level=false,afade=t=in:d=1.5,afade=t=out:st={dur - 4:.2f}:d=4'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-af', af, '-ar', str(SR), '-ac', '2', '-c:a', 'libmp3lame', '-q:a', '5', '-map_metadata', '-1', out], check=True)
        table[name] = {'title': title, 'duration': round(dur, 1)}
        print(f'  music {name:16s} {dur:6.1f}s  {lufs:.1f} LUFS → {gain:+.1f} dB')
    return table


def write_tables(loops, shots, music):
    ts = ['// Generated by tools/audio/build_audio.py — do not edit by hand.',
          '/** looping ambience: file public/audio/amb/<name>.mp3, value = loop length in seconds */',
          'export const LOOPS = {']
    ts += [f"  {k}: {v}," for k, v in loops.items()]
    ts += ['} as const;', '', '/** one-shots: files public/audio/sfx/<name>_<1..n>.mp3, value = number of variations */', 'export const SHOTS = {']
    ts += [f"  {k}: {v}," for k, v in shots.items()]
    ts += ['} as const;', '', '/** music: file public/audio/music/<name>.mp3 */', 'export const MUSIC = {']
    ts += [f"  {k}: {{ title: {json.dumps(v['title'])}, duration: {v['duration']} }}," for k, v in music.items()]
    ts += ['} as const;', '', 'export type LoopName = keyof typeof LOOPS;', 'export type ShotName = keyof typeof SHOTS;', 'export type MusicName = keyof typeof MUSIC;', '']
    with open(os.path.join(ROOT, 'src', 'audio', 'sounds.gen.ts'), 'w') as f:
        f.write('\n'.join(ts))

    used = {}
    for name, spec in LOOPS.items():
        used.setdefault(spec[0], []).append(f'amb/{name}')
    for name, g in SHOTS.items():
        for cut in g['cuts']:
            used.setdefault(g['src'] if len(cut) == 2 else cut[0], []).append(f'sfx/{name}')
    md = ['# 音频素材来源', '', '游戏里的全部声音都来自 CC0（公共领域）素材，由 `tools/audio/build_audio.py` 下载、剪辑、做成无缝循环并统一响度。', '',
          '## 音效与环境音', '', '| 用在 | 原素材 | 作者 | 来源 | 许可 |', '| --- | --- | --- | --- | --- |']
    for src, uses in used.items():
        _, m = freesound(src)
        md.append(f"| {', '.join(sorted(set(uses)))} | {m['title']} | {m['user']} | [Freesound #{m['id']}]({m['url']}) | CC0 |")
    md.append(f'| sfx/step_sand, sfx/step_rock | Fantozzi\'s Footsteps (Grass/Sand & Stone) | Fantozzi（由 qubodup 提交） | [OpenGameArt]({FANTOZZI_PAGE}) | CC0 |')
    md += ['', '## 音乐', '', '| 曲目 | 作者 | 来源 | 许可 |', '| --- | --- | --- | --- |']
    for name, (_url, page, title, author) in MUSIC.items():
        md.append(f'| {title} | {author} | [OpenGameArt]({page}) | CC0 |')
    md.append('')
    with open(os.path.join(ROOT, 'docs', 'AUDIO_CREDITS.md'), 'w') as f:
        f.write('\n'.join(md))


def main():
    only = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
    # warm the download cache in parallel
    with cf.ThreadPoolExecutor(4) as ex:
        list(ex.map(freesound, FS.keys()))
    state_path = os.path.join(CACHE, 'tables.json')
    state = json.load(open(state_path)) if os.path.exists(state_path) else {}
    if only in (None, 'amb'):
        state['loops'] = build_loops()
    if only in (None, 'sfx'):
        state['shots'] = build_shots()
    if only in (None, 'music'):
        state['music'] = build_music()
    json.dump(state, open(state_path, 'w'))
    write_tables(state.get('loops', {}), state.get('shots', {}), state.get('music', {}))
    total = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(OUT) for f in fs)
    print(f'public/audio: {total / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
