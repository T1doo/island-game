import type { AudioEngine } from '../../audio/AudioEngine';

const PITCHES = [65.4, 98, 146.8, 220, 330, 494];
/** A sounding string that can still be slid along. */
export interface Ringing { bend(freq: number, seconds: number): void; stop(): void }

/** A guqin: seven silk strings over a hollow board. Made here string by string (Karplus and Strong), so it needs no file. */
export class QinSound {
  private strings: { buffer: AudioBuffer; hz: number }[] | null = null;
  private body: GainNode | null = null;

  constructor(private engine: AudioEngine) {}

  /** Makes the strings before they are needed. */
  prepare(): void { const c = this.engine.ctx; if (c && !this.strings) this.strings = this.make(c); }

  private make(ctx: AudioContext): { buffer: AudioBuffer; hz: number }[] {
    const sr = ctx.sampleRate;
    return PITCHES.map((want, q) => {
      const n = Math.round(sr / want - 0.5), hz = sr / (n + 0.5), len = Math.floor(sr * (5.5 - q * 0.5)), buffer = ctx.createBuffer(1, len, sr), d = buffer.getChannelData(0), fall = 10 ** (-3 / (hz * (8 - q)));
      // plucked near its end with nail and flesh: a corner, rounded, and a breath of roughness
      let mean = 0, r = 7 + q;
      for (let i = 0; i < n; i++) { const u = i / n; r = (r * 16807) % 2147483647; d[i] = (u < 0.13 ? u / 0.13 : (1 - u) / 0.87) - 0.5 + 0.2 * (r / 1073741823 - 1); }
      for (let pass = 0; pass < 5; pass++) for (let i = 0, was = d[n - 1]; i < n; i++) { const is = d[i]; d[i] = (is + was) / 2; was = is; }
      for (let i = 0; i < n; i++) mean += d[i] / n;
      for (let i = 0; i < n; i++) d[i] -= mean;
      for (let i = n; i < len; i++) d[i] = fall * 0.5 * (d[i - n] + (i > n ? d[i - n - 1] : 0));
      let sum = 0;
      const first = Math.floor(sr * 0.2);
      for (let i = 0; i < first; i++) sum += d[i] * d[i];
      const k = 0.16 / Math.sqrt(sum / first);
      for (let i = 0; i < len; i++) d[i] *= k * Math.min(1, i / (sr * 0.002)) * Math.min(1, (len - i) / (sr * 0.8));
      return { buffer, hz };
    });
  }

  /** The board under the strings gives them their low, woody voice; around it the quiet of a pavilion. */
  private out(ctx: AudioContext): AudioNode | null {
    const bus = this.engine.output('sfx');
    if (!bus) return null;
    if (!this.body) {
      this.body = ctx.createGain();
      const wood = ctx.createBiquadFilter(), box = ctx.createBiquadFilter(), soft = ctx.createBiquadFilter(), hall = ctx.createConvolver(), wet = ctx.createGain(), n = Math.floor(ctx.sampleRate * 2.2), tail = ctx.createBuffer(2, n, ctx.sampleRate);
      wood.type = 'peaking'; wood.frequency.value = 210; wood.Q.value = 1.1; wood.gain.value = 5;
      box.type = 'peaking'; box.frequency.value = 620; box.Q.value = 1.4; box.gain.value = 2.5;
      soft.type = 'lowpass'; soft.frequency.value = 3400; soft.Q.value = 0.3;
      for (let c = 0; c < 2; c++) { const d = tail.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.4; }
      hall.buffer = tail; wet.gain.value = 0.2;
      this.body.connect(wood); wood.connect(box); box.connect(soft); soft.connect(bus); soft.connect(hall); hall.connect(wet); wet.connect(bus);
    }
    return this.body;
  }

  /** Pluck a string that sounds `freq`, `delay` seconds from now; `from`: the pitch it is pulled up from. */
  pluck(freq: number, v: number, delay = 0, from = 0): Ringing | null {
    const ctx = this.engine.ctx, out = ctx && this.out(ctx);
    if (!ctx || !out) return null;
    this.prepare();
    const s = this.strings!.reduce((a, b) => (Math.abs(Math.log(b.hz / freq)) < Math.abs(Math.log(a.hz / freq)) ? b : a)), t = ctx.currentTime + Math.max(0, delay), src = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), g = ctx.createGain(), rate = src.playbackRate;
    src.buffer = s.buffer; tone.type = 'lowpass'; tone.frequency.value = 900 + 3400 * v; tone.Q.value = 0.4; g.gain.value = 0.62 * v ** 1.2;
    rate.setValueAtTime((from || freq) / s.hz, t);
    if (from) { rate.setValueAtTime(from / s.hz, t + 0.12); rate.linearRampToValueAtTime(freq / s.hz, t + 0.3); }
    // a slow tremble of the finger on the long notes
    const shake = ctx.createOscillator(), deep = ctx.createGain();
    shake.frequency.value = 4.6; deep.gain.setValueAtTime(0, t); deep.gain.setValueAtTime(0, t + 0.45); deep.gain.linearRampToValueAtTime((freq / s.hz) * 0.0045, t + 1.0); deep.gain.linearRampToValueAtTime(0, t + 2.4);
    shake.connect(deep); deep.connect(rate); shake.start(t); shake.stop(t + 2.5);
    src.connect(tone); tone.connect(g); g.connect(out); src.start(t);
    src.onended = () => { src.disconnect(); tone.disconnect(); g.disconnect(); deep.disconnect(); };
    return {
      bend: (f, seconds) => { rate.cancelScheduledValues(ctx.currentTime); rate.setTargetAtTime(f / s.hz, ctx.currentTime, seconds); },
      stop: () => { g.gain.setTargetAtTime(0, ctx.currentTime, 0.12); src.stop(ctx.currentTime + 0.8); },
    };
  }

  /** A harmonic: the string barely touched, clear as a small bell. */
  bell(freq: number, v: number, delay = 0): void {
    const ctx = this.engine.ctx, out = ctx && this.out(ctx);
    if (!ctx || !out) return;
    const t = ctx.currentTime + Math.max(0, delay);
    for (const [k, level, long] of [[1, 0.2, 2.6], [2, 0.07, 1.5], [3, 0.025, 0.8]] as const) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = freq * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level * v, t + 0.006); g.gain.setTargetAtTime(0, t + 0.01, long / 4);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + long * 1.6); o.onended = () => { o.disconnect(); g.disconnect(); };
    }
  }

  /** Notes that were ordered ahead fall silent with everything else that rings. */
  hush(): void {
    const ctx = this.engine.ctx, b = this.body;
    if (!ctx || !b) return;
    b.gain.setTargetAtTime(0, ctx.currentTime, 0.1); this.body = null;
    setTimeout(() => b.disconnect(), 900);
  }
}
