"""
Speaks the lines of the islanders (lines.json, from lines.mjs) with an openly licensed speech model, Qwen3-TTS (Apache 2.0),
and writes public/audio/voice/<person>/<key>.mp3 and index.json. The voices are made up: `design` lets the model invent
several for every description in cast.json, nobody's recording is used; the chosen ones are kept in refs/ and every line is spoken by them.

  python -m venv v && v/bin/pip install qwen-tts faster-whisper pypinyin   (torch for the CPU is enough: about 1.2 s for 1 s of speech)
  MODELS=<dir with the models> v/bin/python say.py design [person,…]   candidates into work/cast
  MODELS=… v/bin/python say.py speak [person,…]                        whatever is not recorded yet
Every recording is written down again by a speech recogniser; what it does not understand is spoken anew.
"""
import difflib, glob, json, os, re, subprocess, sys, time
import numpy as np, soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__)); MODELS = os.environ.get('MODELS', '/tmp/tts'); WORK = os.environ.get('WORK', '/tmp/tts/work')
OUT = os.path.join(HERE, '../../public/audio/voice')

CAST = json.load(open(os.path.join(HERE, 'cast.json')))
KBPS, RATE = 40, 24000


def model(name):
    import torch
    from qwen_tts import Qwen3TTSModel
    torch.set_num_threads(os.cpu_count())
    return Qwen3TTSModel.from_pretrained(f'{MODELS}/Qwen3-TTS-12Hz-1.7B-{name}', device_map='cpu', dtype=torch.bfloat16, attn_implementation='sdpa')


def design(who, takes=4):
    import torch
    m = model('VoiceDesign'); os.makedirs(f'{WORK}/cast', exist_ok=True)
    jobs = [(w, k) for k in range(takes) for w in who if not os.path.exists(f'{WORK}/cast/{w}.{k}.wav')]
    for i in range(0, len(jobs), 13):
        b = jobs[i:i + 13]; torch.manual_seed(int(time.time()))
        with torch.inference_mode():
            wavs, sr = m.generate_voice_design(text=[CAST[w]['t'] for w, _ in b], language=['Chinese'] * len(b), instruct=[CAST[w]['d'] for w, _ in b])
        for (w, k), x in zip(b, wavs): sf.write(f'{WORK}/cast/{w}.{k}.wav', x, sr)


# ---------------------------------------------------------------- does it say what it should?
class Ear:
    def __init__(self):
        from faster_whisper import WhisperModel
        from pypinyin import lazy_pinyin
        self.w = WhisperModel(f'{MODELS}/whisper', device='cpu', compute_type='int8', cpu_threads=os.cpu_count()); self.py = lazy_pinyin

    def hears(self, x, sr):
        import librosa
        seg, _ = self.w.transcribe(librosa.resample(np.concatenate([x, np.zeros(sr // 3, 'float32')]).astype('float32'), orig_sr=sr, target_sr=16000), language='zh', beam_size=2, initial_prompt='以下是普通话的句子。', condition_on_previous_text=False)
        return ''.join(s.text for s in seg)

    def score(self, text, heard):
        sound = lambda s: [re.sub('^(zh|ch|sh)', lambda m: m[0][0], p) for p in self.py(re.sub(r'[^\u4e00-\u9fff]', '', s))]
        a, b = sound(text), sound(heard)
        return difflib.SequenceMatcher(None, a, b).ratio() if a else 1.0


def trim(x, sr):
    """The silence before and after goes, but a breath of it."""
    n = sr // 100; e = np.array([np.sqrt(np.mean(x[i:i + n] ** 2)) for i in range(0, max(1, len(x) - n), n)]); loud = np.where(e > max(0.004, e.max() * 0.03))[0]
    if not len(loud): return x[:0]
    a, b = max(0, (loud[0] - 3) * n), min(len(x), (loud[-1] + 9) * n)
    y = x[a:b].copy(); f = min(len(y) // 4, sr // 80); y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f)
    return y


def level(x, sr, gain=1.0):
    """Everybody equally loud where they speak; peaks bent rather than cut."""
    n = sr // 20; e = np.array([np.mean(x[i:i + n] ** 2) for i in range(0, max(1, len(x) - n), n)]); r = np.sqrt(np.mean(e[e > e.max() * 0.03]))
    y = x * (0.13 * gain / max(r, 1e-4)); k = 0.6; over = np.abs(y) > k
    y[over] = np.sign(y[over]) * (k + (0.95 - k) * np.tanh((np.abs(y[over]) - k) / (0.95 - k)))
    return y


def mp3(x, sr, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-af', 'highpass=f=70', '-ar', str(RATE), '-c:a', 'libmp3lame', '-b:a', f'{KBPS}k', path], input=x.astype('<f4').tobytes(), check=True)


def speak(who, lines, out, batch=16, tries=4):
    import torch
    index = json.load(open(f'{out}/index.json')) if os.path.exists(f'{out}/index.json') else {}
    todo = [(w, k, t) for w in who for k, t in lines[w].items() if k not in index.get(w, {})]
    print(len(todo), 'lines to speak', flush=True)
    if not todo: return
    m = model('Base'); ear = Ear()
    ref = {}
    for w in {w for w, _, _ in todo}: ref[w] = m.create_voice_clone_prompt(ref_audio=f'{HERE}/refs/{w}.wav', ref_text=CAST[w]['t'])[0]
    best = {}
    for turn in range(tries):
        todo.sort(key=lambda j: len(j[2])); again = []
        for i in range(0, len(todo), batch):
            b = todo[i:i + batch]; t0 = time.time(); torch.manual_seed(1000 * turn + i)
            longest = max(len(t) for _, _, t in b)
            with torch.inference_mode():
                wavs, sr = m.generate_voice_clone(text=[t for _, _, t in b], language=['Chinese'] * len(b), voice_clone_prompt=[ref[w] for w, _, _ in b], max_new_tokens=int(12.5 * (3 + longest * 0.55)))
            t1 = time.time()
            for (w, k, t), x in zip(b, wavs):
                x = trim(np.asarray(x, 'float32'), sr); n = len(re.sub(r'[^\u4e00-\u9fff]', '', t)); sec = len(x) / sr
                heard = ear.hears(x, sr) if sec > 0.15 else ''; s = ear.score(t, heard)
                if sec > 1.2 + n * 0.42 or sec < n * 0.1: s -= 0.3                    # drawn out, or swallowed
                if s > best.get((w, k), (-1,))[0]:
                    best[w, k] = (s, heard)
                    mp3(level(x, sr, CAST[w].get('gain', 1)), sr, f'{out}/{w}/{k}.mp3'); index.setdefault(w, {})[k] = round(sec, 2)
                if best[w, k][0] < (0.99 if n < 4 else 0.86): again.append((w, k, t))
            json.dump(index, open(f'{out}/index.json', 'w'), separators=(',', ':'))
            print(f'{turn}: {i + len(b)}/{len(todo)}  {sum(map(len, wavs)) / sr:.0f} s in {t1 - t0:.0f} + {time.time() - t1:.0f} s, {len(again)} again', flush=True)
        todo = again
        if not todo: break
    json.dump([(w, k, t, *best[w, k]) for w, k, t in todo], open(f'{WORK}/doubtful.json', 'w'), ensure_ascii=False, indent=0)
    print('DONE, doubtful:', len(todo), flush=True)


if __name__ == '__main__':
    who = sys.argv[2].split(',') if len(sys.argv) > 2 else list(CAST)
    if sys.argv[1] == 'design': design(who)
    else: speak(who, json.load(open(os.environ.get('LINES', f'{HERE}/lines.json'))), os.environ.get('OUT', OUT))
