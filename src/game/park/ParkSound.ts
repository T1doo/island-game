import type { AudioSystem } from '../../audio';
import { Synth } from '../play/Synth';

interface Loop { ctx: AudioContext; gain: GainNode; filter: BiquadFilterNode; pan: StereoPannerNode | null; tone: OscillatorNode | null; level: number }

/** A waltz for the organ of the carousel: [semitones over C5, beats], and the chord of every bar. */
const TUNE: readonly [number, number][] = [
  [4, 2], [7, 1], [12, 3], [11, 1], [9, 1], [7, 1], [9, 3], [2, 2], [5, 1], [11, 3], [9, 1], [7, 1], [5, 1], [4, 3],
  [4, 2], [7, 1], [12, 3], [16, 1], [14, 1], [12, 1], [9, 3], [5, 1], [9, 1], [12, 1], [7, 2], [4, 1], [2, 1], [4, 1], [2, 1], [0, 3],
  [7, 1], [6, 1], [7, 1], [4, 3], [9, 1], [8, 1], [9, 1], [5, 3], [11, 1], [10, 1], [11, 1], [14, 2], [11, 1], [12, 1], [11, 1], [9, 1], [7, 3],
  [7, 1], [6, 1], [7, 1], [4, 2], [12, 1], [9, 1], [8, 1], [9, 1], [5, 2], [14, 1], [12, 2], [4, 1], [2, 2], [11, 1], [12, 3], [12, 3],
];
const CHORDS: Record<string, readonly number[]> = { C: [0, 4, 7], F: [5, 9, 12], D: [2, 5, 9], G: [-1, 2, 5] }, ROOTS: Record<string, number> = { C: 0, F: 5, D: 2, G: -5 };
const BARS = 'CCCFDGGCCCCFFCGCCCFFGGGCCCFDCGCC';
const BEAT = 0.4, BEATS = BARS.length * 3;
const STARTS = (() => { const m = new Map<number, [number, number]>(); let at = 0; for (const [n, b] of TUNE) { m.set(at, [n, b]); at += b; } return m; })();

/** The voices of the amusement park: the coaster's roar and its chain, wind in the ears, thumps of rubber, the organ, the brass ring. */
export class ParkSound extends Synth {
  private loops = new Map<string, Loop>();
  constructor(audio: AudioSystem) { super(audio); }

  /** A sound that goes on: set once a frame. `at` null is right at the ears. */
  hold(name: 'roar' | 'wind' | 'hum' | 'spark', at: { x: number; y: number; z: number } | null, level: number, freq: number, ref = 10, max = 260): void {
    let l = this.loops.get(name);
    if (at) { const d = this.far(at.x, at.y, at.z); level *= (ref / (ref + Math.max(0, d - ref))) * Math.min(1, Math.max(0, (max - d) / (max * 0.35))); }
    if (!l) {
      const ctx = this.audio.engine.ctx, bus = this.audio.engine.output('sfx');
      if (!ctx || !bus || level < 0.004) return;
      const gain = ctx.createGain(), filter = ctx.createBiquadFilter(), pan = this.audio.engine.makePanner(0) as StereoPannerNode | null;
      gain.gain.value = 0;
      filter.type = name === 'wind' || name === 'spark' ? 'bandpass' : 'lowpass'; filter.Q.value = name === 'wind' ? 0.6 : name === 'spark' ? 1.5 : 0.8; filter.frequency.value = freq;
      let tone: OscillatorNode | null = null;
      if (name === 'hum') { tone = ctx.createOscillator(); tone.type = 'sawtooth'; tone.frequency.value = freq; filter.frequency.value = 520; tone.connect(filter); tone.start(); } else { const s = ctx.createBufferSource(); s.buffer = this.noise(ctx); s.loop = true; s.connect(filter); s.start(0, Math.random()); }
      filter.connect(gain); if (pan) { gain.connect(pan); pan.connect(bus); } else gain.connect(bus);
      l = { ctx, gain, filter, pan, tone, level: 0 }; this.loops.set(name, l);
    }
    if (level < 0.002 && l.level < 0.002) return;
    l.level = level;
    const t = l.ctx.currentTime;
    l.gain.gain.setTargetAtTime(level, t, 0.06); (l.tone?.frequency ?? l.filter.frequency).setTargetAtTime(freq, t, 0.08);
    if (l.pan) l.pan.pan.setTargetAtTime(at ? this.side(at.x, at.z) : 0, t, 0.08);
  }

  /** A dog of the lift's ratchet falls into the next notch. */
  notch(x: number, y: number, z: number, volume: number): void {
    const a = this.at(x, y, z, 0.32 * volume, 7, 120);
    if (!a) return;
    this.burst(a.ctx, a.out, a.t, 0.5, 0.035, 'bandpass', 1850, 2.2, 1200); this.tone(a.ctx, a.out, a.t, 330, 0.24, 0.06, 'triangle', 190); this.tone(a.ctx, a.out, a.t, 1240, 0.05, 0.1);
  }
  /** Air let out of the brakes and the bars. */
  hiss(x: number, y: number, z: number, seconds = 0.5): void { const a = this.at(x, y, z, 0.3, 5, 70); if (a) this.burst(a.ctx, a.out, a.t, 0.5, seconds, 'highpass', 2600, 0.5, 4200); }
  /** The bars fall and lock. */
  lock(x: number, y: number, z: number): void {
    const a = this.at(x, y, z, 0.4, 5, 60);
    if (a) for (const [d, f] of [[0, 240], [0.09, 300], [0.2, 180]]) { this.burst(a.ctx, a.out, a.t + d, 0.35, 0.04, 'bandpass', f * 7, 1.6); this.tone(a.ctx, a.out, a.t + d, f, 0.25, 0.09, 'triangle', f * 0.6); }
  }
  /** Rubber on rubber. */
  thump(x: number, y: number, z: number, v: number): void {
    const a = this.at(x, y, z, 0.25 + 0.55 * v, 5, 70);
    if (!a) return;
    this.tone(a.ctx, a.out, a.t, 118 - 30 * v, 0.6, 0.2, 'sine', 48); this.burst(a.ctx, a.out, a.t, 0.45, 0.09, 'lowpass', 700, 0.8, 240);
    this.tone(a.ctx, a.out, a.t + 0.02, 420 + 160 * Math.random(), 0.05 * v, 0.12, 'triangle', 250);
  }
  /** The horn of a bumper car. */
  honk(x: number, y: number, z: number): void {
    const a = this.at(x, y, z, 0.35, 6, 80);
    if (a) for (const [d, l] of [[0, 0.12], [0.17, 0.26]]) for (const f of [392, 494]) { this.tone(a.ctx, a.out, a.t + d, f, 0.2, l, 'square'); this.tone(a.ctx, a.out, a.t + d, f * 2, 0.08, l, 'sawtooth'); }
  }
  /** The brass ring comes off its hook. */
  brass(x: number, y: number, z: number): void {
    const a = this.at(x, y, z, 0.4, 6, 80);
    if (a) [1568, 2093, 2637].forEach((f, i) => { this.tone(a.ctx, a.out, a.t + i * 0.07, f, 0.22, 0.9 - i * 0.1); this.tone(a.ctx, a.out, a.t + i * 0.07, f * 2.76, 0.05, 0.35); });
  }
  /** Three notes of a chime before something begins. */
  gongs(x: number, y: number, z: number): void { const a = this.at(x, y, z, 0.3, 8, 90); if (a) [784, 659, 523].forEach((f, i) => { this.tone(a.ctx, a.out, a.t + i * 0.24, f, 0.4, 0.9); this.tone(a.ctx, a.out, a.t + i * 0.24, f * 2, 0.1, 0.5); }); }

  // ------------------------------------------------------------------ the organ
  private beat = 0; private next = 0;
  /** While the carousel turns; `pace` slows the bellows down with it. */
  organ(x: number, y: number, z: number, pace: number): void {
    const ctx = this.audio.engine.ctx;
    if (!ctx || pace < 0.25) return;
    if (this.next < ctx.currentTime - 0.3) this.next = ctx.currentTime + 0.05;
    while (this.next < ctx.currentTime + 0.25) {
      const a = this.at(x, y, z, 0.17, 9, 75), t = this.next, n = this.beat, chord = BARS[Math.floor(n / 3)], len = BEAT / Math.min(1, pace);
      const hz = (s: number) => 523.25 * 2 ** (s / 12);
      if (a) {
        if (a.d < 24) this.audio.duck(0.25, 1.2);
        const pipe = (f: number, level: number, long: number) => { this.tone(ctx, a.out, t, f, level, long, 'square', 0, 0.02); this.tone(ctx, a.out, t, f * 2.003, level * 0.7, long, 'triangle', 0, 0.02); };
        const note = STARTS.get(n);
        if (note) { pipe(hz(note[0]), 0.1, note[1] * len * 0.96); this.tone(ctx, a.out, t, hz(note[0] + 12), 0.05, note[1] * len * 0.7, 'sine', 0, 0.015); }
        if (n % 3 === 0) { this.tone(ctx, a.out, t, hz(ROOTS[chord] - 24), 0.34, len * 1.1, 'triangle', 0, 0.015); this.burst(ctx, a.out, t, 0.1, 0.08, 'lowpass', 240); }
        else { for (const s of CHORDS[chord]) this.tone(ctx, a.out, t, hz(s - 12), 0.07, len * 0.42, 'square', 0, 0.012); this.burst(ctx, a.out, t, 0.05, 0.04, 'highpass', 5200); }
      }
      this.next += len; this.beat = (n + 1) % BEATS;
    }
  }
}
