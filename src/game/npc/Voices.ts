import type { AudioSystem } from '../../audio';

/**
 * Cartoon voices: every character of a line is one sung syllable, made on the spot from a buzzing source and three
 * formants, the way a mouth would. No words can be made out, but the vowels of common characters and the tones of the
 * sentence are real, so "哈哈哈" laughs and "真的吗？" asks. Works for any text, also what a language model writes,
 * offline and without a single sound file.
 *
 * Only one islander speaks at a time (whoever starts takes the word), quietly, and out of earshot a few steps away.
 */
export interface Tone {
  /** middle of the voice in Hz */
  hz: number;
  /** length of the throat against a grown man's: small people have a higher `mouth` */
  mouth: number;
  /** how far the melody swings: 0.4 monotonous, 1 ordinary, 1.8 singing */
  lilt: number;
  /** syllables a second */
  pace: number;
  /** breath in the voice, 0..1 */
  air?: number;
  /** a rasp for old or loud throats, 0..1 */
  rasp?: number;
  /** 0 dull and soft … 1 bright and clear */
  bright: number;
  /** slides from syllable to syllable instead of hopping */
  slur?: number;
  /** louder or softer than others, 1 = the same */
  loud?: number;
}

/** What everybody sounds like, after how they talk (see `style` in cast.ts). */
export const TONES: Record<string, Tone> = {
  haishen: { hz: 236, mouth: 1.14, lilt: 1.35, pace: 7.4, rasp: 0.22, bright: 0.8, loud: 1.12 },              // warm and loud
  agui: { hz: 158, mouth: 1.0, lilt: 1.25, pace: 7.6, rasp: 0.18, bright: 0.72 },                 // boasting
  tang: { hz: 312, mouth: 1.24, lilt: 1.7, pace: 8.8, bright: 0.95 },                             // bubbly and fast
  dapeng: { hz: 116, mouth: 0.9, lilt: 0.5, pace: 5.6, bright: 0.38 },                            // slow and low
  chenbo: { hz: 122, mouth: 0.95, lilt: 0.8, pace: 4.9, rasp: 0.6, air: 0.3, bright: 0.42, slur: 0.5 }, // a creaking old boat
  qiuyi: { hz: 222, mouth: 1.12, lilt: 1.05, pace: 8.2, bright: 0.86 },                           // brisk
  doudou: { hz: 372, mouth: 1.4, lilt: 1.8, pace: 8.4, bright: 0.9, rasp: 0.1 },                  // everything is super
  yuer: { hz: 402, mouth: 1.44, lilt: 1.0, pace: 7.2, bright: 0.8 },                              // earnest
  linnainai: { hz: 204, mouth: 1.12, lilt: 0.95, pace: 5.6, rasp: 0.2, air: 0.25, bright: 0.5, slur: 0.6 }, // a gentle teacher
  laozhong: { hz: 104, mouth: 0.9, lilt: 0.45, pace: 4.3, rasp: 0.35, air: 0.35, bright: 0.3, slur: 0.7, loud: 0.85 }, // few words, long ones
  laoqiao: { hz: 150, mouth: 0.98, lilt: 1.5, pace: 6.8, rasp: 0.45, bright: 0.72, loud: 1.08 },              // hearty
  alang: { hz: 138, mouth: 0.96, lilt: 0.8, pace: 5.2, air: 0.3, bright: 0.5, slur: 0.8 },        // no hurry at all
  miduo: { hz: 262, mouth: 1.18, lilt: 0.7, pace: 5.0, air: 0.6, bright: 0.42, slur: 0.5, loud: 0.75 },       // half a whisper
  daliu: { hz: 128, mouth: 0.92, lilt: 0.75, pace: 7.0, rasp: 0.15, bright: 0.85, loud: 1.12 },               // like orders
  ayin: { hz: 178, mouth: 1.05, lilt: 1.55, pace: 5.4, air: 0.25, bright: 0.5, slur: 0.9 },       // half singing
  shitou: { hz: 110, mouth: 0.93, lilt: 0.4, pace: 5.4, bright: 0.36 },                           // steady as a rock
  xiaolin: { hz: 176, mouth: 1.05, lilt: 1.45, pace: 8.8, air: 0.3, bright: 0.66, loud: 0.9 },               // nervous
  xiaoya: { hz: 280, mouth: 1.2, lilt: 1.35, pace: 7.0, bright: 0.78, slur: 0.3 },                // teasing
  alan: { hz: 240, mouth: 1.15, lilt: 1.0, pace: 6.4, bright: 0.68, slur: 0.35 },                 // well-mannered
  aji: { hz: 108, mouth: 0.91, lilt: 0.55, pace: 5.0, air: 0.2, bright: 0.4, slur: 0.6 },         // low and calm
  fushu: { hz: 144, mouth: 0.95, lilt: 1.3, pace: 8.0, rasp: 0.5, bright: 0.92, loud: 1.15 },                 // shouting over the flames
  ache: { hz: 206, mouth: 1.1, lilt: 1.5, pace: 9.2, bright: 0.85 },                              // always on the run
  sumo: { hz: 228, mouth: 1.13, lilt: 0.85, pace: 5.8, air: 0.35, bright: 0.52, slur: 0.5, loud: 0.88 },      // like warm milk
  azhe: { hz: 170, mouth: 1.03, lilt: 1.2, pace: 7.4, bright: 0.62 },                             // hopeful
  maishu: { hz: 126, mouth: 0.91, lilt: 1.1, pace: 5.8, rasp: 0.25, air: 0.15, bright: 0.5 },     // round and soft
  xiaoman: { hz: 330, mouth: 1.26, lilt: 1.6, pace: 8.6, bright: 0.88 },                          // skipping
};
const PLAIN: Tone = { hz: 180, mouth: 1.05, lilt: 1, pace: 6.8, bright: 0.6 };

/** Formants of a grown man's vowels. */
const VOWELS = { a: [760, 1240, 2500], o: [500, 880, 2450], e: [500, 1200, 2450], i: [300, 2200, 2950], u: [340, 760, 2350], v: [300, 1850, 2350], E: [520, 1780, 2500], n: [280, 1150, 2300] } as const;
type V = keyof typeof VOWELS;
/** How a syllable begins: nothing, a hiss, a click, a hum. */
type Start = '' | 's' | 't' | 'm';

/** Finals (from a vowel to a vowel), the ordinary beginnings, and the characters people here use most. A trailing digit is the tone. */
const KNOWN = new Map<string, { from: V; to: V; start: Start; tone: number }>();
const know = (from: V, to: V, sets: Record<string, string>) => { for (const [k, chars] of Object.entries(sets)) for (const c of chars) KNOWN.set(c, { from, to, start: k.replace(/\d/, '') as Start, tone: +k.slice(-1) }); };
know('a', 'a', { 0: '啊呀啦吧吗嘛', 1: '哈', s1: '杀沙', t1: '他她它搭', t3: '打把', t4: '大怕', m1: '妈', m4: '骂' });
know('a', 'i', { 1: '哎', 4: '爱', m3: '买', m4: '卖', t2: '来台白', t3: '海', t4: '太带菜在再', s4: '晒' });
know('a', 'u', { m1: '猫', t1: '包高刀', t3: '好老早宝跑', t4: '到道', s1: '烧', s3: '少' });
know('a', 'n', { 1: '安三山', m4: '慢', t1: '干船', t2: '蓝谈', t3: '晚胆', t4: '看饭半', m2: '忙' });
know('o', 'o', { 0: '哦', 1: '喔', m1: '摸', t1: '波' });
know('o', 'u', { 1: '欧', t1: '偷', t2: '头', t3: '狗走', t4: '都够', s1: '收', s3: '手' });
know('e', 'e', { 0: '了的呢么着个', t1: '哥喝', t2: '得', t4: '热乐', s1: '车', m0: '呃' });
know('e', 'i', { 1: '黑', 0: '嘿诶', m2: '没', m3: '美', t1: '飞杯', t4: '给累', s2: '谁' });
know('e', 'n', { 0: '嗯们', 2: '人', t1: '灯风', t3: '等冷', s1: '身生', s2: '什神', t4: '更', m2: '门' });
know('i', 'i', { 1: '一衣', 0: '咦', 4: '意', m2: '你', t3: '里几起', t4: '地气', s1: '西吃是', s3: '洗水', s4: '事试' });
know('i', 'a', { 1: '呀丫', t1: '家', t4: '下', 4: '亚' });
know('i', 'E', { 0: '耶', 3: '也', 4: '夜叶', t1: '接', t3: '姐', s4: '谢', s1: '些' });
know('i', 'u', { 4: '又', 3: '有', 2: '油游', t3: '九酒', t4: '就', m2: '牛' });
know('i', 'n', { t1: '今天', m2: '年明', 2: '赢', t3: '点', t4: '见', s1: '新星心', s3: '想', s4: '像' });
know('u', 'u', { m4: '不', t3: '虎苦', t1: '出', s1: '书', s4: '树', m2: '湖' });
know('u', 'o', { 3: '我', t1: '多', t4: '过', s1: '说', s3: '所', m4: '错' });
know('u', 'a', { t1: '花', s1: '刷', t4: '话画', 1: '哇' });
know('u', 'i', { t4: '对会', t1: '归', s4: '睡岁', s2: '随' });
know('v', 'v', { 2: '鱼', 3: '雨', t4: '去', s1: '需' });

const FINALS: [V, V][] = [['a', 'a'], ['a', 'i'], ['a', 'u'], ['a', 'n'], ['o', 'u'], ['e', 'e'], ['e', 'i'], ['e', 'n'], ['i', 'i'], ['i', 'n'], ['i', 'a'], ['i', 'u'], ['u', 'u'], ['u', 'o'], ['u', 'a'], ['u', 'n']];
const STARTS: Start[] = ['', 's', 't', 'm', 't', 't', 's', ''];
/** How a tone moves, in semitones: at its start, middle and end. */
const TUNES = [[0, -0.5, -1], [3, 3, 2.8], [-1, 0.5, 4], [-1.5, -3.5, -1], [4.5, 1, -3]];

function syllable(c: string): { from: V; to: V; start: Start; tone: number } {
  const known = KNOWN.get(c);
  if (known) return known;
  const n = Math.imul(c.codePointAt(0)!, 2654435761) >>> 8, [from, to] = FINALS[n % FINALS.length];
  return { from, to, start: STARTS[(n >> 5) % STARTS.length], tone: 1 + ((n >> 9) % 4) };
}

const QUIET = /[\s“”‘’（）()《》♪·"']/, STOP = /[。！？!?…]/, REST = /[，、；：—,;:]/;

/** One line on its way to being said. */
interface Speech { who: string; text: string; i: number; due: number; at: () => { x: number; y: number; z: number }; volume: number; heat: number; duck: number }

export class Voices {
  private ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
  private now: Speech | null = null;
  private out: { in: GainNode; dull: BiquadFilterNode; pan: StereoPannerNode | null; bus: AudioNode } | null = null;
  private noise: AudioBuffer | null = null;
  private wave: PeriodicWave | null = null;
  private letterDue = 0;

  constructor(private audio: AudioSystem) {}

  listen(x: number, y: number, z: number, camYaw: number): void { const e = this.ear; e.x = x; e.y = y; e.z = z; e.rx = Math.cos(camYaw); e.rz = -Math.sin(camYaw); }

  /** Say a whole line, from wherever `at` is at the time. Takes the word from whoever has it. `volume` 1 is talking to somebody. */
  say(who: string, text: string, at: Speech['at'], volume = 1, duck = 0.75): void { this.now = { who, text, i: 0, due: 0, at, volume, heat: heat(text, 0), duck }; }
  hush(): void { this.now = null; }
  /** Who is speaking, if anybody. */
  get speaker(): string | null { return this.now?.who ?? null; }

  /** The words on the panel appear faster than anybody speaks: every now and then one of them is said. */
  letter(who: string, line: string, i: number, at: { x: number; y: number; z: number }): void {
    const ctx = this.audio.engine.ctx, c = line[i];
    this.now = null;
    if (!ctx || !c || QUIET.test(c) || STOP.test(c) || REST.test(c) || ctx.currentTime < this.letterDue) return;
    const tone = TONES[who] ?? PLAIN;
    this.letterDue = ctx.currentTime + 1 / (tone.pace * 1.1) - 0.02;
    this.sing(tone, line, i, at, 1, heat(line, i), 0.5);
  }

  update(dt: number): void {
    const s = this.now;
    if (!s) return;
    s.due -= dt;
    if (s.due > 0) return;
    const c = s.text[s.i], tone = TONES[s.who] ?? PLAIN;
    if (c === undefined) { this.now = null; return; }
    if (STOP.test(c)) { s.due += c === '…' ? 0.2 : 0.26; s.heat = heat(s.text, s.i + 1); }
    else if (REST.test(c)) s.due += 0.16;
    else if (!QUIET.test(c)) s.due += this.sing(tone, s.text, s.i, s.at(), s.volume, s.heat, s.duck);
    s.due = Math.max(s.due, -0.05);
    s.i++;
  }

  /** The way out for the one who speaks: placed anew with every syllable. Null when it cannot be heard. */
  private route(p: { x: number; y: number; z: number }, volume: number): { ctx: AudioContext; out: AudioNode; near: number } | null {
    if (SILENT) return null;
    const engine = this.audio.engine, ctx = engine.ctx, bus = engine.output('voice');
    if (!ctx || !bus) return null;
    const e = this.ear, d = Math.hypot(p.x - e.x, p.y - e.y, p.z - e.z);
    if (d >= FAR) return null;
    if (!this.out || this.out.bus !== bus) {
      this.out?.in.disconnect(); this.out?.dull.disconnect(); this.out?.pan?.disconnect();
      const gain = ctx.createGain(), dull = ctx.createBiquadFilter(), pan = engine.makePanner(0);
      dull.type = 'lowpass'; dull.Q.value = 0.3;
      gain.connect(dull); if (pan) { dull.connect(pan); pan.connect(bus); } else dull.connect(bus);
      this.out = { in: gain, dull, pan, bus };
    }
    const near = (CLOSE / (CLOSE + Math.max(0, d - CLOSE))) * Math.min(1, (FAR - d) / (FAR * 0.4)), t = ctx.currentTime, o = this.out;
    o.in.gain.setTargetAtTime(volume * near, t, 0.015);
    o.dull.frequency.setTargetAtTime(9500 * (2200 / 9500) ** (d / FAR), t, 0.03);
    o.pan?.pan.setTargetAtTime((((p.x - e.x) * e.rx + (p.z - e.z) * e.rz) / (Math.hypot(p.x - e.x, p.z - e.z) || 1)) * Math.min(1, d / 6) * 0.7, t, 0.03);
    return { ctx, out: o.in, near };
  }

  /** One character of a line. Returns how long it takes. */
  private sing(tone: Tone, line: string, i: number, p: { x: number; y: number; z: number }, volume: number, heat: number, duck: number): number {
    const end = i + 1 >= line.length || STOP.test(line[i + 1]) || REST.test(line[i + 1]), asks = end && /[？?]/.test(line[i + 1] ?? ''), trails = line[i + 1] === '…';
    const len = (1 / tone.pace) * (heat > 0 ? 0.92 : 1) * (trails ? 1.6 : end ? 1.3 : 1) * (0.92 + 0.16 * Math.random());
    const r = this.route(p, volume * (1 + 0.3 * heat));
    if (r) {
      this.audio.duck(1 - (1 - duck) * r.near, 1.2);
      voice(r.ctx, r.out, r.ctx.currentTime + 0.012, len, tone, line, i, heat, end, asks, this.source(r.ctx), this.hiss(r.ctx));
    }
    return len;
  }

  private source(ctx: BaseAudioContext): PeriodicWave { return this.wave ??= buzz(ctx); }
  private hiss(ctx: BaseAudioContext): AudioBuffer { return this.noise ??= hiss(ctx); }
}

/** Tido did not like these voices (they sound like aliens): nobody is heard until every line has been recorded in a natural voice. */
const SILENT: boolean = true;
/** Full volume within CLOSE metres, silent from FAR. */
const CLOSE = 2.6, FAR = 14;

/** The mood of the sentence that `i` is in: 1 for a shout, -1 when it trails off, 0 otherwise. */
function heat(text: string, i: number): number { const m = /[。！？!?…]/.exec(text.slice(i)); return m?.[0] === '！' || m?.[0] === '!' ? 1 : m?.[0] === '…' ? -1 : 0; }

const PARTIALS = 28, FALL = 0.85;
/** How loud a vowel comes out for a voice, as ears hear it: low partials count for little. Every syllable is evened out with it. */
function loudness(hz: number, form: readonly number[], q: readonly number[], level: readonly number[]): number {
  let sum = 0;
  for (let k = 1; k < PARTIALS; k++) {
    const f = hz * k, low = f * f / (f * f + 350 * 350);
    let a = 0;
    for (let j = 0; j < 3; j++) a += level[j] / Math.hypot(1, q[j] * (f / form[j] - form[j] / f));
    sum += (a * low / k ** FALL) ** 2;
  }
  return Math.sqrt(sum / 2);
}

/** What vocal cords make: strong low partials that fall off softly. */
export function buzz(ctx: BaseAudioContext): PeriodicWave {
  const n = PARTIALS, re = new Float32Array(n), im = new Float32Array(n);
  for (let k = 1; k < n; k++) im[k] = 1 / k ** FALL;
  return ctx.createPeriodicWave(re, im);
}
export function hiss(ctx: BaseAudioContext): AudioBuffer {
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

/** Builds one syllable at time `t`. */
export function voice(ctx: BaseAudioContext, out: AudioNode, t: number, len: number, tone: Tone, line: string, i: number, heat: number, end: boolean, asks: boolean, wave: PeriodicWave, noise: AudioBuffer): void {
  const s = syllable(line[i]), nodes: AudioNode[] = [];
  const add = <T extends AudioNode>(n: T): T => { nodes.push(n); return n; };
  // the tune: the tone of the syllable on a sentence that sinks, or rises when it asks
  const fall = 1.4 - 2.8 * (i / Math.max(6, line.length)), semi = (x: number) => tone.hz * 2 ** ((x * tone.lilt + fall + 2.2 * heat + (Math.random() - 0.5) * 0.7) / 12);
  const [a, b, c] = TUNES[s.tone], soft = s.tone === 0 || (tone.slur ?? 0) > 0.6 ? 0.7 : 1, o = add(ctx.createOscillator());
  o.setPeriodicWave(wave);
  o.frequency.setValueAtTime(semi(a * soft), t);
  o.frequency.linearRampToValueAtTime(semi(b * soft), t + len * 0.5);
  o.frequency.linearRampToValueAtTime(semi((asks ? 5.5 : c) * soft), t + len);
  const A = VOWELS[s.from], B = VOWELS[s.to], Qs = [3.2, 6, 8], level = [0.8, 0.55 + 0.6 * tone.bright, 0.2 + 0.6 * tone.bright];
  const even = loudness(tone.hz, A.map((v, k) => (v + B[k]) * 0.5 * tone.mouth), Qs, level);
  const env = add(ctx.createGain()), hang = 0.03 + 0.07 * (tone.slur ?? 0), attack = s.start === 't' ? 0.008 : s.start === 'm' ? 0.035 : 0.02, from = s.start === 's' ? t + len * 0.18 : t, loud = (LOUD * (tone.loud ?? 1) * (end ? 0.9 : 1)) / Math.max(0.12, even);
  env.gain.value = 0;               // it would stand at 1 until `from`
  env.gain.setValueAtTime(0.0001, from);
  env.gain.linearRampToValueAtTime(loud, from + attack);
  env.gain.setValueAtTime(loud, Math.max(from + attack, t + len * 0.55));
  env.gain.exponentialRampToValueAtTime(loud * 0.02, t + len + hang);
  // a rasp shakes the loudness fast, as loose cords do
  let source: AudioNode = o;
  if (tone.rasp) {
    const shake = add(ctx.createOscillator()), depth = add(ctx.createGain()), g = add(ctx.createGain());
    shake.type = 'sawtooth'; shake.frequency.value = tone.hz * 0.5; depth.gain.value = tone.rasp * 0.6; g.gain.value = 1 - tone.rasp * 0.4;
    shake.connect(depth); depth.connect(g.gain); o.connect(g); source = g;
    shake.start(t); shake.stop(t + len + hang + 0.02);
  }
  // the mouth
  for (let k = 0; k < 3; k++) {
    const f = add(ctx.createBiquadFilter()), g = add(ctx.createGain());
    f.type = 'bandpass'; f.Q.value = Qs[k]; g.gain.value = level[k];
    f.frequency.setValueAtTime((s.start === 'm' ? VOWELS.n[k] : A[k]) * tone.mouth, t);
    if (s.start === 'm') f.frequency.linearRampToValueAtTime(A[k] * tone.mouth, t + len * 0.3);
    f.frequency.linearRampToValueAtTime(B[k] * tone.mouth, t + len * 0.8);
    source.connect(f); f.connect(g); g.connect(env);
  }
  env.connect(out);
  // breath, and what tongue and lips do before the vowel
  const puff = (at: number, long: number, freq: number, q: number, gain: number) => {
    const n = add(ctx.createBufferSource()), f = add(ctx.createBiquadFilter()), g = add(ctx.createGain());
    n.buffer = noise; n.loop = true; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + Math.min(0.012, long * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    n.connect(f); f.connect(g); g.connect(out); n.start(at, Math.random() * 0.8); n.stop(at + long + 0.02);
  };
  if (tone.air) puff(from, len, 1700 * tone.mouth, 0.8, tone.air * LOUD * 0.8);
  if (s.start === 's') puff(t, len * 0.42, 4600 * Math.sqrt(tone.mouth), 1.1, LOUD * 0.6);
  else if (s.start === 't') puff(t, 0.028, 2600 * tone.mouth, 0.9, LOUD * 0.7);
  o.start(t); o.stop(t + len + hang + 0.02);
  o.onended = () => { for (const n of nodes) n.disconnect(); };
}
const LOUD = 0.13;
