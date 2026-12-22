"""
Speaks the lines of the islanders (lines.json, from lines.mjs) with an openly licensed speech model, VoxCPM2 (OpenBMB,
Apache 2.0), and writes public/audio/voice/<person>/<key>.mp3 and index.json. The voices are made up: `design` has the
model invent one from the description in cast.json, nobody's recording is used. The chosen ones are kept in refs/, and
every line is spoken in that voice, in the tone styles.json gives for it.

  python -m venv v && v/bin/pip install voxcpm faster-whisper pypinyin librosa soundfile   (torch for the CPU is enough)
  MODELS=<dir for the models> v/bin/python say.py design [person,…]    whoever has no voice in refs/ yet
  MODELS=… v/bin/python say.py speak [person,…] [--part 2/8]           whatever is not recorded yet
                                              (--but <older lines.json>: nor being recorded elsewhere)
  v/bin/python say.py join <dir> …                                     put the parts together; prints what is doubtful
  MODELS=… v/bin/python say.py again <doubts.json>                     new takes of those
  MODELS=… v/bin/python say.py count daliu,…                           the countdown of whoever leads it

Every recording is written down again by a speech recogniser; what it does not understand is spoken anew. One second of
speech takes about four on four cores that know bfloat16, about three times that on others: `.github/workflows/voices.yml`
shares the work between several machines.
"""
import difflib, glob, json, os, re, shutil, subprocess, sys, time
import numpy as np, soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__)); MODELS = os.environ.get('MODELS', '/tmp/voices'); WORK = os.environ.get('WORK', '/tmp/voices/work')
OUT = os.environ.get('OUT', os.path.join(HERE, '../../public/audio/voice'))
CAST = json.load(open(os.path.join(HERE, 'cast.json')))
KBPS, RATE = 56, 32000


def fetch(repo, name):
    path = f'{MODELS}/{name}'
    if not os.path.exists(path):
        from huggingface_hub import snapshot_download
        snapshot_download(repo, local_dir=path)
    return path


def model():
    import torch
    torch.set_num_threads(os.cpu_count())
    if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f=None, *a, **k: f      # gone from newer versions, only a hint here
    import voxcpm.model.voxcpm2 as inner
    flags = open('/proc/cpuinfo').read()
    inner.pick_runtime_dtype = lambda *_: 'bfloat16' if 'amx_bf16' in flags or 'avx512_bf16' in flags else 'float32'
    from voxcpm import VoxCPM
    return VoxCPM.from_pretrained(fetch('openbmb/VoxCPM2', 'VoxCPM2'), load_denoiser=False, optimize=False, device='cpu')


def generate(m, text, seed, ref=None):
    import torch
    torch.manual_seed(seed)
    x = m.generate(text=text, cfg_value=2.0, inference_timesteps=10, **({'reference_wav_path': ref} if ref else {}))
    return np.asarray(x, 'float32'), m.tts_model.sample_rate


def pitch(x, sr):
    """The middle pitch of the voiced parts, in hertz."""
    n = int(.06 * sr); win = np.hanning(n); r = []; own = np.fft.irfft(abs(np.fft.rfft(win, 16384)) ** 2)[:sr // 60]
    for i in range(0, len(x) - n, sr // 50):
        c = np.fft.irfft(abs(np.fft.rfft(x[i:i + n] * win, 16384)) ** 2)[:sr // 60]; loud = c[0]; c = c / own; c /= max(c[0], 1e-9); a = sr // 500; k = a + np.argmax(c[a:]); r.append((loud, c[k], sr / k))
    if not r: return 0.0
    r = np.array(r); g = (r[:, 0] > r[:, 0].max() * .05) & (r[:, 1] > .7)
    return float(np.median(r[g, 2])) if g.any() else 0.0


def design(who, takes=5):
    m = model()
    for w in who:
        path = f'{HERE}/refs/{w}.flac'
        if os.path.exists(path): continue
        lo, hi = CAST[w]['hz']; best = None
        for k in range(takes):
            x, sr = generate(m, f"({CAST[w]['d']}){CAST[w]['t']}", 900 + k * 13); hz = pitch(x, sr); off = max(lo - hz, hz - hi, 0)
            print(w, k, round(hz), flush=True)
            if best is None or off < best[0]: best = (off, x)
            if not off: break
        keep(best[1], sr, path)


def keep(x, sr, path):
    """A voice to speak from; the model listens at 16 kHz."""
    import librosa
    sf.write(path, librosa.resample(x, orig_sr=sr, target_sr=16000), 16000)


# ---------------------------------------------------------------- does it say what it should?
class Ear:
    """A quick listener first; what it does not understand is given to a better one."""
    def __init__(self):
        from pypinyin import lazy_pinyin
        self.py = lazy_pinyin; self.quick = self.open('Systran/faster-whisper-small', 'whisper-small'); self.good = None

    def open(self, repo, name):
        from faster_whisper import WhisperModel
        return WhisperModel(fetch(repo, name), device='cpu', compute_type='int8', cpu_threads=os.cpu_count())

    def write(self, w, x):
        seg, _ = w.transcribe(x, language='zh', beam_size=2, initial_prompt='以下是普通话的句子。', condition_on_previous_text=False)
        return ''.join(s.text for s in seg)

    def score(self, text, x, sr):
        import librosa
        y = librosa.resample(np.concatenate([x, np.zeros(sr // 3, 'float32')]).astype('float32'), orig_sr=sr, target_sr=16000)
        heard = self.write(self.quick, y); s = self.like(text, heard)
        if s < 0.9:
            self.good = self.good or self.open('deepdml/faster-whisper-large-v3-turbo-ct2', 'whisper')
            again = self.write(self.good, y); t = self.like(text, again)
            if t > s: s, heard = t, again
        return s, heard

    def like(self, text, heard):
        heard = re.sub('[0-9]', lambda m: '零一二三四五六七八九'[int(m[0])], heard.replace('10', '十'))      # a number may come back in figures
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


def told(m, ear, w, t, tone, usual, takes, enough=None):
    """The best of several takes: (score, what was heard, sound, seconds), its rate, and how many it took."""
    words = t.strip('…—♪ ').replace('♪', ''); n = len(re.sub(r'[^\u4e00-\u9fff]', '', t)); best = None; enough = enough or (0.99 if n < 4 else 0.86)
    for i, take in enumerate(takes):
        # one that keeps going wrong is said more plainly
        x, sr = generate(m, f'({tone if i < 2 else tone.split("，")[0]}){words}', 7 + 1000 * take, f'{HERE}/refs/{w}.flac')
        x = trim(x, sr); sec = len(x) / sr
        s, heard = ear.score(words, x, sr) if sec > 0.15 else (0, '')
        if sec > 1.4 + n * 0.45 or sec < n * 0.09: s -= 0.3                      # drawn out, or swallowed
        hz = pitch(x, sr); far = abs(np.log2(hz / usual)) if hz and usual else 0
        s -= max(0, far - 0.45) * 0.5                                            # somebody else's voice
        if best is None or s > best[0]: best = (s, heard, x, sec)
        if best[0] >= enough: break
    return best, sr, i + 1


def again(path):
    """The doubtful lines of a doubts.json, up to eight new takes each; the old one stays where none is better."""
    tones = json.load(open(f'{HERE}/styles.json')); index = json.load(open(f'{OUT}/index.json')); left = []; list_ = json.load(open(path))
    m = model(); ear = Ear(); usual = {w: pitch(*sf.read(f'{HERE}/refs/{w}.flac', dtype='float32')) for w in {j[0] for j in list_}}
    for w, k, t, was, heard in list_:
        best, sr, n = told(m, ear, w, t, tones.get(t, '自然，亲切'), usual[w], range(4, 12), 0.95)
        if best[0] > was: mp3(level(best[2], sr, CAST[w].get('gain', 1)), sr, f'{OUT}/{w}/{k}.mp3'); index[w][k] = round(best[3], 2); json.dump(index, open(f'{OUT}/index.json', 'w'), separators=(',', ':'), sort_keys=True)
        print(w, t, was, '->', round(float(best[0]), 2), best[1], 'takes', n, flush=True)
        if max(best[0], was) < 0.86: left.append((w, k, t, round(float(max(best[0], was)), 2), best[1] if best[0] > was else heard))
    json.dump(left, open(f'{WORK}/left.json', 'w'), ensure_ascii=False, indent=0); print('DONE, still doubtful:', len(left), flush=True)


def count(who, takes=12):
    """The countdown is called in one breath and cut between the numbers: a single syllable on its own comes out badly."""
    numbers = '十九八七六五四三二一'; lines = json.load(open(f'{HERE}/lines.json')); index = json.load(open(f'{OUT}/index.json')); m = model(); ear = Ear()
    for w in who:
        names = {t: k for k, t in lines[w].items()}; keys = [names[c + '！'] for c in numbers]; best = None
        for take in range(takes):
            x, sr = generate(m, '(洪亮，兴奋，倒数，一个一个地喊)' + '！'.join(numbers) + '！', 7 + 1000 * take, f'{HERE}/refs/{w}.flac')
            n = sr // 100; e = np.array([np.sqrt(np.mean(x[i:i + n] ** 2)) for i in range(0, len(x) - n, n)]); parts = []
            # quiet for a tenth of a second parts two numbers; try stricter levels until there are ten
            for cut in (0.02, 0.03, 0.05, 0.08, 0.12, 0.17):
                runs = []; last = -99
                for i in np.where(e > e.max() * cut)[0]:
                    if i - last > 9: runs.append([i, i])
                    runs[-1][1] = i; last = i
                runs = [r for r in runs if r[1] - r[0] > 9]
                if len(runs) == 10: parts = [x[max(0, a - 3) * n:(b + 6) * n] for a, b in runs]; break
            s, heard = ear.score(numbers, x, sr); print(w, take, len(parts), round(s, 2), heard, flush=True)
            if parts and (best is None or s > best[0]): best = (s, parts)
            if best and best[0] >= 0.99: break
        if not best: print(w, 'none could be parted', flush=True); continue
        for k, p in zip(keys, best[1]): p = trim(p, sr); mp3(level(p, sr, CAST[w].get('gain', 1)), sr, f'{OUT}/{w}/{k}.mp3'); index.setdefault(w, {})[k] = round(len(p) / sr, 2)
        json.dump(index, open(f'{OUT}/index.json', 'w'), separators=(',', ':'), sort_keys=True); print(w, 'counts', [index[w][k] for k in keys], flush=True)


def speak(who, part=(1, 1), takes=4, minutes=1e9, but=None):
    lines = json.load(open(f'{HERE}/lines.json')); tones = json.load(open(f'{HERE}/styles.json')); began = time.time()
    index = json.load(open(f'{OUT}/index.json')) if os.path.exists(f'{OUT}/index.json') else {}
    who = [w for w in who if os.path.exists(f'{HERE}/refs/{w}.flac')]
    todo = [(w, k, t) for w in who for k, t in lines[w].items() if k not in index.get(w, {}) and k not in (but or {}).get(w, {})]
    # everybody's lines dealt out like cards, long and short alike
    todo = sorted(todo, key=lambda j: (len(j[2]), j[0], j[1]))[part[0] - 1::part[1]]
    print(len(todo), 'lines to speak', flush=True)
    if not todo: return
    m = model(); ear = Ear(); usual = {w: pitch(*sf.read(f'{HERE}/refs/{w}.flac', dtype='float32')) for w in {j[0] for j in todo}}
    doubts = []
    for i, (w, k, t) in enumerate(todo):
        if time.time() - began > minutes * 60: print('time is up', flush=True); break
        t0 = time.time(); best, sr, n = told(m, ear, w, t, tones.get(t, '自然，亲切'), usual[w], range(takes))
        if best[0] < (0.99 if len(re.sub(r'[^\u4e00-\u9fff]', '', t)) < 4 else 0.86): doubts.append((w, k, t, round(float(best[0]), 2), best[1]))
        mp3(level(best[2], sr, CAST[w].get('gain', 1)), sr, f'{OUT}/{w}/{k}.mp3'); index.setdefault(w, {})[k] = round(best[3], 2)
        json.dump(index, open(f'{OUT}/index.json', 'w'), separators=(',', ':'), sort_keys=True)
        json.dump(doubts, open(f'{OUT}/doubts.json', 'w'), ensure_ascii=False, indent=0)
        print(f'{i + 1}/{len(todo)} {w} {t} {best[0]:.2f} {best[3]:.1f} s in {time.time() - t0:.0f}, takes {n}', flush=True)
    print('DONE, doubtful:', len(doubts), flush=True)


def join(parts):
    os.makedirs(OUT, exist_ok=True); os.makedirs(WORK, exist_ok=True)
    index = json.load(open(f'{OUT}/index.json')) if os.path.exists(f'{OUT}/index.json') else {}; doubts = []
    for p in parts:
        for w, mine in json.load(open(f'{p}/index.json')).items():
            for k, sec in mine.items():
                if not os.path.exists(f'{p}/{w}/{k}.mp3'): continue      # was recorded before
                os.makedirs(f'{OUT}/{w}', exist_ok=True); shutil.copy(f'{p}/{w}/{k}.mp3', f'{OUT}/{w}/{k}.mp3'); index.setdefault(w, {})[k] = sec
        if os.path.exists(f'{p}/doubts.json'): doubts += json.load(open(f'{p}/doubts.json'))
    # what nobody says any more goes
    lines = json.load(open(f'{HERE}/lines.json'))
    for f in glob.glob(f'{OUT}/*/*.mp3'):
        w, k = f.split('/')[-2], os.path.basename(f)[:-4]
        if k not in lines.get(w, {}): os.remove(f); index.get(w, {}).pop(k, None)
    json.dump(index, open(f'{OUT}/index.json', 'w'), separators=(',', ':'), sort_keys=True)
    missing = sum(k not in index.get(w, {}) for w, v in lines.items() for k in v)
    print(sum(map(len, index.values())), 'recordings,', missing, 'missing, doubtful:'); print('\n'.join(map(str, doubts)))
    json.dump(doubts, open(f'{WORK}/doubts.json', 'w'), ensure_ascii=False, indent=0)


if __name__ == '__main__':
    args = sys.argv[1:]; part = (1, 1); minutes = 1e9
    if '--part' in args: i = args.index('--part'); part = tuple(map(int, args[i + 1].split('/'))); del args[i:i + 2]
    if '--minutes' in args: i = args.index('--minutes'); minutes = float(args[i + 1]); del args[i:i + 2]
    but = None
    if '--but' in args: i = args.index('--but'); but = json.load(open(args[i + 1])); del args[i:i + 2]
    who = args[1].split(',') if len(args) > 1 and args[0] != 'join' else list(CAST)
    if args[0] == 'design': design(who)
    elif args[0] == 'count': count(who)
    elif args[0] == 'join': join(args[1:])
    elif args[0] == 'again': os.makedirs(WORK, exist_ok=True); again(args[1])
    else: speak(who, part, minutes=minutes, but=but)
