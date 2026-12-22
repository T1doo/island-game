import type { AudioSystem } from '../../audio';
import { Synth } from '../play/Synth';

/** The engine's voice: chuffs, the whistle, steam blowing off, wheels over the joints of the rails. */
export class TrainSound extends Synth {
  constructor(audio: AudioSystem) { super(audio); }
  private held: { gain: GainNode; stop: (t: number) => void; ctx: AudioContext } | null = null;

  /** One beat of the exhaust. `work` 0 to 1: how hard she pulls. */
  chuff(x: number, y: number, z: number, work: number, sharp: number): void {
    const a = this.at(x, y, z, 0.3 + 0.45 * work, 7, 190);
    if (!a) return;
    const long = 0.16 + 0.16 * (1 - sharp);
    this.burst(a.ctx, a.out, a.t, 0.55, long, 'bandpass', 620 + 380 * work, 0.8, 260);
    this.burst(a.ctx, a.out, a.t, 0.16 + 0.16 * work, long * 0.7, 'highpass', 2600, 0.5, 1500);
    this.tone(a.ctx, a.out, a.t, 92, 0.2 * work, 0.12, 'sine', 58);
  }

  /** A wheel over a joint. */
  joint(x: number, y: number, z: number, v: number): void {
    const a = this.at(x, y, z, 0.2 + 0.25 * v, 4, 55);
    if (!a) return;
    this.tone(a.ctx, a.out, a.t, 210, 0.16, 0.07, 'triangle', 120); this.burst(a.ctx, a.out, a.t, 0.22, 0.05, 'bandpass', 1900, 1.4, 900);
  }

  /** Steam let off: at the cylinders when she starts, at the valves when there is too much of it. */
  steam(x: number, y: number, z: number, seconds: number, strength = 1): void {
    const a = this.at(x, y, z, 0.3 * strength, 5, 90);
    if (a) this.burst(a.ctx, a.out, a.t, 0.4, seconds, 'highpass', 2400, 0.4, 3600);
  }

  /** Iron on iron while she brakes. */
  squeal(x: number, y: number, z: number, v: number): void {
    const a = this.at(x, y, z, 0.11 * v, 5, 60);
    if (!a) return;
    this.burst(a.ctx, a.out, a.t, 0.5, 0.4, 'bandpass', 2350 + 500 * Math.random(), 22, 2050);
  }

  /** The whistle: three pipes blown together, breath and all. It sounds as long as it is asked for: call `hush3` to let go. */
  blowing = false;
  blow3(x: number, y: number, z: number): void {
    if (this.held) return;
    const a = this.at(x, y, z, 0.42, 26, 700);
    this.blowing = true;
    if (!a) return;
    const { ctx, out, t } = a, g = ctx.createGain(), lp = ctx.createBiquadFilter(), list: AudioScheduledSourceNode[] = [];
    lp.type = 'lowpass'; lp.frequency.value = 3400;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.09); g.gain.setTargetAtTime(0.4, t + 0.1, 0.4);
    lp.connect(g); g.connect(out);
    const wob = ctx.createOscillator(), depth = ctx.createGain();
    wob.frequency.value = 5.3; depth.gain.value = 2.2; wob.connect(depth); wob.start(t); list.push(wob);
    for (const [f, level] of [[523, 0.2], [659, 0.17], [784, 0.14], [1046, 0.05], [1318, 0.035]] as const) for (const [type, part] of [['sine', 1], ['triangle', 0.35]] as const) {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f * 0.94, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.14); og.gain.value = level * part;
      depth.connect(o.frequency); o.connect(og); og.connect(lp); o.start(t); list.push(o);
    }
    const n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ng = ctx.createGain();      // the breath in it
    n.buffer = this.noise(ctx); n.loop = true; bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.7; ng.gain.value = 0.16;
    n.connect(bp); bp.connect(ng); ng.connect(lp); n.start(t); list.push(n);
    this.held = { gain: g, ctx, stop: (end) => { for (const s of list) s.stop(end); } };
  }
  hush3(): void {
    this.blowing = false;
    const h = this.held;
    if (!h) return;
    const t = h.ctx.currentTime;
    h.gain.gain.cancelScheduledValues(t); h.gain.gain.setTargetAtTime(0.0001, t, 0.07); h.stop(t + 0.5);
    this.held = null;
  }
}
