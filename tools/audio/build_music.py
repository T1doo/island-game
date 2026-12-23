"""The notes of the instruments one can play (src/game/music): python3 tools/audio/build_music.py [guitar ukulele marimba pan harmonica dizi erhu pipa bells]

Real notes, each in a slot of its own in one file per instrument, public/audio/notes/<name>.mp3, and the table of them,
src/game/music/notes.gen.ts. The game plays the notes in between a little faster or slower.

  guitar, marimba   University of Iowa Musical Instrument Samples (Lawrence Fritts): free for any use, without restrictions
  ukulele, erhu,
  dizi, pipa        Freesound, CC0 (the lowest notes of the pipa are a guzheng's)
  bells             made here: a bianzhong's partials and how fast each of them dies away
  pan, harmonica    FluidR3 GM (Frank Wen), CC BY 3.0, by way of https://gleitz.github.io/midi-js-soundfonts/

Everything is tuned (each note is measured and put right), cut, faded and brought to the same loudness. Notes that go on as long
as they are blown or bowed get a stretch in the middle that joins on to itself (`loop`). Needs numpy and ffmpeg.
"""
import concurrent.futures as cf
import json
import math
import os
import re
import subprocess
import sys
import urllib.parse
import urllib.request

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CACHE = os.path.join(ROOT, 'tools', 'audio', '.cache', 'music')
OUT = os.path.join(ROOT, 'public', 'audio', 'notes')
TABLE = os.path.join(ROOT, 'src', 'game', 'music', 'notes.gen.ts')
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) audio-build'}
SR, LEAD = 44100, 0.12
IOWA = 'https://theremin.music.uiowa.edu/sound files/MIS/'
FLUID = 'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/'
STEP = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def key(name):
    m = re.match(r'([A-G])([#b]?)(\d)$', name)
    return 12 * (int(m[3]) + 1) + STEP[m[1]] + {'#': 1, 'b': -1, '': 0}[m[2]]


def hz(k):
    return 440 * 2 ** ((k - 69) / 12)


def fetch(url, name):
    path = os.path.join(CACHE, name)
    if not os.path.exists(path):
        os.makedirs(CACHE, exist_ok=True)
        data = urllib.request.urlopen(urllib.request.Request(urllib.parse.quote(url, safe=':/'), headers=UA), timeout=170).read()
        with open(path + '.part', 'wb') as f:
            f.write(data)
        os.rename(path + '.part', path)
    return path


def freesound(sid):
    path = os.path.join(CACHE, f'fs_{sid}.ogg')
    if not os.path.exists(path):
        page = urllib.request.urlopen(urllib.request.Request(f'https://freesound.org/s/{sid}/', headers=UA), timeout=60).read().decode('utf8', 'replace')
        if 'creativecommons.org/publicdomain/zero/1.0' not in page:
            sys.exit(f'{sid} is not CC0')
        url = re.sub(r'-[a-z]+\.(ogg|mp3)$', '-hq.ogg', re.search(rf'https://cdn\.freesound\.org/previews/\d+/{sid}_\d+-[a-z]+\.(?:ogg|mp3)', page).group(0))
        fetch(url, f'fs_{sid}.ogg')
    return path


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.float32).astype(np.float64)
    return a - a.mean()


def envelope(a, hop=441):
    n = len(a) // hop
    return np.sqrt(np.mean(a[:n * hop].reshape(n, hop) ** 2, 1) + 1e-12)


def strokes(a, least=0.35):
    """Where notes begin: the loudness jumps up out of what was before."""
    e = 20 * np.log10(envelope(a)); top = e.max(); out = []
    for i in range(6, len(e) - 6):
        if e[i:i + 5].max() > top - 26 and e[i:i + 5].max() - e[max(0, i - 6):i].max() > 9 and (not out or (i - out[-1]) * 0.01 > least):
            out.append(i)
    return [max(0, int((i - 1) * 441)) for i in out]


def attack(a, share=0.03):
    """The first sample of the note proper."""
    return max(0, int(np.argmax(np.abs(a) > share * np.abs(a).max())) - int(0.003 * SR))


def pitch(a, near, wide=1.5):
    """Hz of a note expected near `near`: the comb of harmonics that gathers the most."""
    n = min(len(a), int(1.2 * SR)); w = a[:n] * np.hanning(n); N = 1 << 19
    s = np.abs(np.fft.rfft(w, N)); f = SR / N; best, at = -1, near
    for c in np.arange(-wide * 100, wide * 100 + 1, 2):
        h = near * 2 ** (c / 1200); v = 0
        for k in range(1, 7):
            q = h * k / f
            if q > len(s) - 4: break
            i = int(round(q)); v += s[max(0, i - 2):i + 3].max() / k ** 0.5
        if v > best: best, at = v, h
    return at


def shift(a, ratio):
    """Played `ratio` times as fast."""
    if abs(ratio - 1) < 1e-4: return a
    x = np.arange(0, len(a) - 1, ratio); i = x.astype(int); t = x - i
    return a[i] * (1 - t) + a[i + 1] * t


def seam(a, start, length, fade=0.35):
    """A stretch that joins on to itself: what follows its end is blended into its beginning, moved to where the waves fit best."""
    s, n, f = int(start * SR), int(length * SR), int(fade * SR)
    best, at = -2, n; ref = a[s:s + f]
    for d in range(-1500, 1500, 2):
        q = a[s + n + d:s + n + d + f]
        if len(q) < f: break
        c = float(np.dot(ref, q) / (np.linalg.norm(ref) * np.linalg.norm(q) + 1e-9))
        if c > best: best, at = c, n + d
    t = np.linspace(0, 1, f); tail = a[s + at:s + at + f]; body = a[s:s + at].copy()
    k = 1 / np.sqrt(np.clip(t * t + (1 - t) ** 2 + 2 * t * (1 - t) * max(0, best), 0.3, None))          # the same loudness all through
    body[:f] = (ref * t + tail * (1 - t)) * k
    return np.concatenate([a[:s], a[s:s + at], body, body[:int(0.05 * SR)]]), (s + at) / SR, (s + 2 * at) / SR, best


# ------------------------------------------------------------------------------- where the notes come from: {key: samples}
def iowa(folder, files, pick, names):
    """Files of notes going up by half steps, from the first name to the last."""
    out = {}
    with cf.ThreadPoolExecutor(6) as ex: paths = list(ex.map(lambda f: fetch(IOWA + folder + f[0], os.path.basename(f[0])), files))
    for (f, lo, hi), p in zip(files, paths):
        a = load(p); at = strokes(a); lo, hi = key(lo), key(hi)
        loud = [np.abs(a[s:s + SR // 5]).max() for s in at]; at = [s for s, l in zip(at, loud) if l > 0.14 * max(loud)]          # not the squeaks and the hand on the strings
        want = hi - lo + 1; ends = at[1:] + [len(a)]
        found = {}; last = None
        for s, e in zip(at, ends):          # each note is recognised by itself: a stroke more or less does no harm
            seg = a[s:e]; best = max(range(lo, hi + 1), key=lambda k: score(seg, hz(k)))
            if last and last[0] == best and np.abs(seg).max() < 0.8 * np.abs(a[last[1]:s]).max(): seg = a[last[1]:e]          # still the same note, a noise fell into it
            else: last = (best, s)
            if best not in found or len(seg) > len(found[best]): found[best] = seg
        print(f'  {f}: {len(at)} strokes, {len(found)} of {want} notes')
        for k, seg in found.items():
            if k in pick and k not in out: out[k] = seg
    return out


def score(a, h):
    """How well a note at `h` explains the sound."""
    n = min(len(a), int(0.8 * SR)); w = a[:n] * np.hanning(n); s = np.abs(np.fft.rfft(w, 1 << 18)); f = SR / (1 << 18); v = 0
    s = np.sqrt(s)
    for k in range(1, 7):
        i = int(round(h * k / f)); r = max(2, int(i * 0.012)); v += s[i - r:i + r].max() / k ** 0.35 if i + r < len(s) else 0
        j = int(round(h * (k - 0.5) / f)); r = max(2, int(j * 0.012)); v -= 0.8 * s[max(0, j - r):j + r].max() / k ** 0.35 if j + r < len(s) else 0
    return v


def guitar():
    G = 'Piano_Other/guitar/Guitar.mf.'
    files = [(G + f + '.mono.aif', lo, hi) for f, lo, hi in (('sulE.E2B2', 'E2', 'B2'), ('sulA.C3B3', 'C3', 'B3'), ('sulD.D3B3', 'D3', 'B3'), ('sulG.C4B4', 'C4', 'B4'), ('sulB.C4B4', 'C4', 'B4'), ('sul_E.E4B4', 'E4', 'B4'), ('sul_E.C5B5', 'C5', 'B5'))]
    want = {key(n) for n in ('E2', 'G2', 'Bb2', 'C#3', 'E3', 'G3', 'Bb3', 'C#4', 'E4', 'G4', 'Bb4', 'C#5', 'E5', 'G5')}
    return iowa('', files, want, None), dict(slot=3.6, fade=1.3, rate=96)


def marimba():
    M = 'Percussion/Marimba/Marimba.yarn.ff.'
    files = [(M + f + '.aif', f[:2], f[2:]) for f in ('C3B3', 'C4B4', 'C5B5', 'C6B6')]
    want = {key(n) for n in ('C3', 'E3', 'G#3', 'C4', 'E4', 'G#4', 'C5', 'E5', 'G#5', 'C6', 'E6')}
    return iowa('', files, want, None), dict(slot=2.0, fade=0.8, rate=80)


def fluid(inst, names, **o):
    with cf.ThreadPoolExecutor(8) as ex: paths = list(ex.map(lambda n: fetch(f'{FLUID}{inst}-mp3/{n}.mp3', f'{inst}_{n}.mp3'), names))
    return {key(n): load(p) for n, p in zip(names, paths)}, o


def pan():
    return fluid('steel_drums', ['C4', 'Eb4', 'Gb4', 'A4', 'C5', 'Eb5', 'Gb5', 'A5', 'C6', 'Eb6'], slot=2.2, fade=0.7, rate=80)


def harmonica():
    return fluid('harmonica', ['C4', 'E4', 'Ab4', 'C5', 'E5', 'Ab5', 'C6', 'E6'], slot=3.0, fade=0.1, rate=80, loop=(0.7, 0.9))


def ukulele():
    ids = {'C4': 723352, 'E4': 723353, 'G4': 723355, 'G#4': 723354, 'A4': 723349, 'A#4': 723347, 'B4': 723350}
    out = {key(n): load(freesound(i)) for n, i in ids.items()}
    high = iowa('', [('Piano_Other/guitar/Guitar.mf.sul_E.C5B5.mono.aif', 'C5', 'B5')], {key('D5'), key('F5'), key('G#5')}, None)          # nobody recorded those: nylon strings too
    return out | high, dict(slot=2.6, fade=1.0, rate=96)


def track(a, near, hop=0.01, wide=2.5):
    """The key of a held note every `hop` seconds, from how well the wave fits on itself one period later."""
    n = 2048; out = []; lo, hi = int(SR / hz(near + wide)), int(SR / hz(near - wide)) + 1
    for s in range(0, len(a) - 2 * n, int(hop * SR)):
        w = a[s:s + n]; q = a[s:s + n + hi + 2]; c = np.array([np.dot(w, q[d:d + n]) / (np.linalg.norm(q[d:d + n]) + 1e-9) for d in range(lo - 1, hi + 2)]); i = int(np.argmax(c[1:-1])) + 1
        u, v, z = c[i - 1], c[i], c[i + 1]; d = lo - 1 + i + 0.5 * (u - z) / (u - 2 * v + z - 1e-12); out.append(69 + 12 * math.log2(SR / d / 440))
    return np.array(out)


def steady(a, near, attack_=0.12):
    """A held note without its player's vibrato and swelling, so that a stretch of it can go round; the game puts the vibrato back, as it likes."""
    for smooth in (5, 3, 3):
        k = track(a, near, 0.005); k = np.convolve(np.pad(np.clip(k, near - 0.8, near + 0.8), smooth // 2, mode='edge'), np.ones(smooth) / smooth, 'valid'); at = np.arange(len(k)) * int(0.005 * SR) + 1024 + SR / hz(near) / 2
        ratio = 2 ** ((near - np.interp(np.arange(len(a)), at, k)) / 12); x = np.concatenate([[0], np.cumsum(ratio)[:-1]]); x = x[x < len(a) - 2]; i = x.astype(int); t = x - i; a = a[i] * (1 - t) + a[i + 1] * t
    e = envelope(a); e = np.convolve(np.pad(e, 6, mode='edge'), np.hanning(13) / np.hanning(13).sum(), 'valid'); mid = np.median(e[len(e) // 5:len(e) * 4 // 5]); g = np.clip(mid / e, 0.3, 4.0); g[:int(attack_ * 100)] = np.minimum(g[:int(attack_ * 100)], g[int(attack_ * 100)])
    return a * np.interp(np.arange(len(a)), np.arange(len(g)) * 441 + 220, g)


def cut(sid, start, long): return load(freesound(sid))[int(start * SR):int((start + long) * SR)]


def dizi():
    """Three notes of one player (Carlos Carty). The held stretch of each is made steady."""
    parts = {76: (339357, 14.55, 3.6), 84: (339357, 5.66, 2.7), 88: (339357, 2.82, 2.2)}
    return {k: steady(cut(*p), k) for k, p in parts.items()}, dict(slot=3.4, fade=0.1, rate=80, loop=(0.45, 0.85))


def erhu():
    parts = {62: (569841, 0.05, 4.1, (0.6, 0.95)), 72: (477169, 31.7, 1.42, (0.42, 0.42)), 77: (467482, 0.12, 5.0, (0.6, 0.95))}
    return {k: steady(cut(*p[:3]), k, 0.2) for k, p in parts.items()}, dict(slot=3.4, fade=0.1, rate=80, loop=(0.6, 0.95), loops={72: (0.40, 0.45)}, seam=0.3)


def ringing(a, near, at=0.09, over=0.26, long=1.7, least=0.16):
    """A plucked note that was cut off by the next one: its partials are measured while it lasts and go on dying away as they did."""
    n = int(over * SR); s = int(at * SR); w = a[s:s + n]; h = pitch(a[int(0.03 * SR):s + n], hz(near), 0.6); t = np.arange(n) / SR; T_ = np.arange(int((long - at) * SR)) / SR; out = np.zeros(len(T_)); rest = w.copy(); parts = []
    for k in range(1, 26):
        f = h * k * math.sqrt(1 + 0.00012 * k * k)
        if f > 9000: break
        best = None
        for d in (1.5, 2.5, 4, 6, 9, 13, 19, 27):
            for c in range(-24, 25, 4):
                q = f * 2 ** (c / 1200); E = np.exp(-d * t); A = np.stack([E * np.cos(TAU * q * t), E * np.sin(TAU * q * t)], 1); x, *_ = np.linalg.lstsq(A, rest, rcond=None); r = rest - A @ x; v = float(r @ r)
                if best is None or v < best[0]: best = (v, d, q, x, r)
        _, d, q, x, rest = best; parts.append([max(d, 1.2 + 0.25 * k), q, x])
    parts[0][0] = min(parts[0][0], parts[1][0], 3.5)          # (the low ones sing longest)
    for d, q, x in parts: out += np.exp(-d * T_) * (x[0] * np.cos(TAU * q * T_) + x[1] * np.sin(TAU * q * T_))
    y = np.zeros(int(long * SR)); m = int(0.10 * SR); y[:s + m] = a[:s + m]; f = np.linspace(0, 1, m); y[s:s + m] = y[s:s + m] * (1 - f) + out[:m] * f; y[s + m:] = out[m:len(y) - s]
    return y


TAU = 2 * math.pi


def pipa():
    P, G = 569572, 847157
    parts = {48: (G, 7.5, 0.85), 57: (G, 0.05, 0.95), 62: (P, 4.07, 0.39), 66: (P, 1.52, 0.75), 69: (P, 0.97, 0.55)}
    out = {}
    for k, p in parts.items(): a = cut(p[0], p[1], p[2]); a = a[attack(a, 0.12):]; out[k] = ringing(a, k, over=min(0.26, len(a) / SR - 0.11))
    return out, dict(slot=1.9, fade=0.7, rate=96)


def bells():
    """Bianzhong: an almond-shaped bell has no strike note and no long hum. Its partials lie wide apart and the high ones are gone at once."""
    out = {}; rng = np.random.default_rng(7)
    for k in range(43, 92, 6):
        f = hz(k); n = int(3.7 * SR); t = np.arange(n) / SR; a = np.zeros(n); low = (72 - k) / 30
        for r, amp, d in ((1.0, 1.0, 1.05), (1.0035, 0.35, 1.2), (1.21, 0.05, 1.6), (1.62, 0.10, 2.6), (2.03, 0.30, 2.4), (2.58, 0.22, 3.4), (3.02, 0.15, 4.6), (3.81, 0.12, 6.5), (4.67, 0.08, 9.0), (5.6, 0.06, 13.0), (7.1, 0.04, 19.0)):
            if f * r > 15000: continue
            a += amp * np.exp(-t * d * (1 - 0.35 * low)) * np.sin(TAU * f * r * t + rng.random() * 0.6)
        knock = rng.standard_normal(n) * np.exp(-t * 190); s = np.fft.rfft(knock); q = np.fft.rfftfreq(n, 1 / SR); s *= np.exp(-((np.log2(np.maximum(q, 1) / (420 + f * 0.6))) / 0.9) ** 2); a = a * (1 - np.exp(-t * 1400)) + np.fft.irfft(s, n) * 1.1
        out[k] = a
    return out, dict(slot=4.0, fade=1.6, rate=96)


KINDS = dict(guitar=guitar, marimba=marimba, pan=pan, harmonica=harmonica, ukulele=ukulele, dizi=dizi, erhu=erhu, pipa=pipa, bells=bells)


def build(name):
    notes, o = KINDS[name](); slot = o['slot']; keys = sorted(notes); n = int(slot * SR)
    out = np.zeros(n * len(keys)); loops = []
    for i, k in enumerate(keys):
        a = notes[k]; a = a[attack(a):]; f = pitch(a[int(0.05 * SR):], hz(k)); cents = 1200 * math.log2(f / hz(k)); a = shift(a, hz(k) / f)
        room = slot - LEAD - 0.12; joined = ''
        if 'loop' in o:
            a, la, lb, fit = seam(a, *o.get('loops', {}).get(k, o['loop']), o.get('seam', 0.35)); loops.append([round(la, 4), round(lb, 4)]); joined = f' loop {la:.2f} to {lb:.2f} fit {fit:.2f}'
            if len(a) > room * SR: sys.exit(f'{name}: the slot is too short')
        else:
            a = a[:int(room * SR)].copy(); m = min(int(o['fade'] * SR), int(len(a) * 0.6)); a[-m:] *= np.linspace(1, 0, m) ** 1.5
        a = a * (0.13 / np.sqrt(np.mean(a[:int(0.35 * SR)] ** 2))); a *= min(1.0, 0.95 / np.abs(a).max())
        at = i * n + int(LEAD * SR); out[at:at + len(a)] = a
        print(f'  {name} {k}: {cents:+.0f} cents, {len(a) / SR:.2f} s, peak {np.abs(a).max():.2f}{joined}')
    os.makedirs(OUT, exist_ok=True); path = os.path.join(OUT, f'{name}.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', f"{o['rate']}k", path], input=out.astype(np.float32).tobytes(), check=True)
    print(f'{name}: {len(keys)} notes, {os.path.getsize(path) // 1024} KB', flush=True)
    return dict(slot=slot, keys=keys, **({'loops': loops} if loops else {}))


if __name__ == '__main__':
    table = {}
    if os.path.exists(TABLE): table = json.loads(re.search(r'= (\{.*\});', open(TABLE).read(), re.S)[1])
    for name in sys.argv[1:] or list(KINDS): table[name] = build(name)
    os.makedirs(os.path.dirname(TABLE), exist_ok=True)
    rows = ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in sorted(table.items()))
    with open(TABLE, 'w') as f:
        f.write('/** Written by tools/audio/build_music.py: the recorded notes of each instrument (MIDI keys), one to a slot of `slot` seconds; `loops`: seconds after the attack between which a note can go round. */\n'
                'export interface Notes { slot: number; keys: number[]; loops?: [number, number][] }\nexport const NOTES: Record<string, Notes> = {\n' + rows + '\n};\n')
