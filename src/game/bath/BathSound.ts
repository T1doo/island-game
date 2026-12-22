import type { AudioSystem } from '../../audio';
import { Synth } from '../play/Synth';

type Running = 'shower' | 'tub' | 'tap';
interface Voice { gain: GainNode; tone: BiquadFilterNode; pan: StereoPannerNode | null; stop: () => void }

/** Water running, gurgling and going down the drain; taps, the flush and the rubber duck. */
export class BathSound extends Synth {
  private voices = new Map<Running, Voice>();
  private rain;

  constructor(audio: AudioSystem) {
    super(audio);
    this.rain = audio.addEmitter('rain', 0, -500, 0, { ref: 1.6, max: 14, volume: 0 });
    this.rain.active = false;
  }

  /**
   * Water that goes on running: called every frame with how much of it there is (0 stops it) and, for the tub, how full it is:
   * the note of falling water climbs as what it falls into gets deeper.
   */
  run(what: Running, amount: number, x: number, y: number, z: number, full = 0): void {
    if (what === 'shower') { this.rain.active = amount > 0.02; this.rain.volume = 0.9 * amount; this.rain.setPosition(x, y, z); }
    let v = this.voices.get(what);
    const near = this.far(x, y, z), heard = amount > 0.01 && near < 16;
    if (!heard) { if (v) { v.stop(); this.voices.delete(what); } return; }
    const ctx = this.audio.engine.ctx, bus = this.audio.engine.output('sfx');
    if (!ctx || !bus) return;
    if (!v) {
      const src = ctx.createBufferSource(), low = ctx.createBiquadFilter(), tone = ctx.createBiquadFilter(), body = ctx.createGain(), wob = ctx.createOscillator(), depth = ctx.createGain(), wob2 = ctx.createOscillator(), depth2 = ctx.createGain(), gain = ctx.createGain(), pan = this.audio.engine.makePanner(0);
      src.buffer = this.noise(ctx); src.loop = true;
      low.type = 'highpass'; low.frequency.value = what === 'shower' ? 900 : 180;
      tone.type = 'bandpass'; tone.Q.value = what === 'tub' ? 1.1 : 0.7; tone.frequency.value = 900;
      // it never runs quite evenly: two slow waverings that do not fit together, quicker and deeper where it falls into water
      wob.frequency.value = what === 'tub' ? 7.3 : 11; depth.gain.value = what === 'tub' ? 0.34 : 0.1; wob2.frequency.value = what === 'tub' ? 4.7 : 3.1; depth2.gain.value = what === 'tub' ? 0.26 : 0.08;
      wob.connect(depth); depth.connect(body.gain); wob2.connect(depth2); depth2.connect(body.gain);
      gain.gain.value = 0;
      src.connect(low); low.connect(tone); tone.connect(body); body.connect(gain);
      if (pan) { gain.connect(pan); pan.connect(bus); } else gain.connect(bus);
      src.start(0, Math.random()); wob.start(); wob2.start();
      v = { gain, tone, pan, stop: () => {
        gain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
        for (const o of [src, wob, wob2]) o.stop(ctx.currentTime + 0.6);
        src.onended = () => { for (const n of [src, low, tone, body, wob, depth, wob2, depth2, gain, pan]) n?.disconnect(); };
      } };
      this.voices.set(what, v);
    }
    const level = { shower: 0.05, tub: 0.42, tap: 0.2 }[what], fade = 1.4 / (1.4 + Math.max(0, near - 1.4)) * Math.min(1, (16 - near) / 5);
    v.gain.gain.setTargetAtTime(level * amount * fade, ctx.currentTime, 0.07);
    v.tone.frequency.setTargetAtTime(what === 'shower' ? 4200 : what === 'tap' ? 2100 : 420 + 760 * full, ctx.currentTime, 0.2);
    v.pan?.pan.setTargetAtTime(this.side(x, z), ctx.currentTime, 0.1);
  }

  /** A quarter turn of a tap: brass on brass. */
  tap(x: number, y: number, z: number, shut = false): void {
    const a = this.at(x, y, z, 0.3, 2, 14);
    if (!a) return;
    this.tone(a.ctx, a.out, a.t, shut ? 1250 : 1480, 0.16, 0.05, 'triangle', 900, 0.001);
    this.burst(a.ctx, a.out, a.t, 0.25, 0.03, 'bandpass', 3100, 1.6);
    this.burst(a.ctx, a.out, a.t + 0.09, 0.16, 0.05, 'bandpass', 1700, 1.4);
  }

  /** The button, the rush down round the bowl, the gulp at the end, and the cistern filling again. */
  flush(x: number, y: number, z: number): void {
    const a = this.at(x, y, z, 0.75, 2, 22);
    if (!a) return;
    const { ctx, out, t } = a;
    this.burst(ctx, out, t, 0.3, 0.04, 'bandpass', 1500, 1.2);
    for (let i = 0; i < 9; i++) this.burst(ctx, out, t + 0.12 + i * 0.22, 0.34 * Math.sin(((i + 1.4) / 10.4) * Math.PI), 0.62, 'bandpass', 1500 - i * 95 + Math.random() * 150, 0.6, 520);
    this.burst(ctx, out, t + 0.1, 0.42, 2.5, 'lowpass', 950, 0.5, 260);
    for (let i = 0; i < 7; i++) this.tone(ctx, out, t + 2.05 + i * 0.105 + Math.random() * 0.04, 165 + Math.random() * 130, 0.24, 0.13, 'sine', 330 + Math.random() * 160, 0.015);
    this.burst(ctx, out, t + 2.4, 0.055, 5.2, 'highpass', 3600, 0.5);
  }

  /** Water getting out of the tub: called now and then while it does. `left`: how much is still in it. */
  gurgle(x: number, y: number, z: number, left: number): void {
    const a = this.at(x, y, z, 0.32, 2, 14);
    if (!a) return;
    const n = left < 0.18 ? 5 : 2;
    for (let i = 0; i < n; i++) this.tone(a.ctx, a.out, a.t + Math.random() * 0.4, (left < 0.18 ? 210 : 130) + Math.random() * 120, 0.3, 0.12, 'sine', 300 + Math.random() * 260, 0.02);
    this.burst(a.ctx, a.out, a.t, 0.1, 0.5, 'bandpass', 520, 0.9);
  }

  /** One drop after another falls from the rain head once it is shut off. */
  drip(x: number, y: number, z: number): void {
    const a = this.at(x, y, z, 0.16, 2, 10);
    if (a) this.tone(a.ctx, a.out, a.t, 900 + Math.random() * 700, 0.4, 0.07, 'sine', 2100, 0.002);
  }

  /** The duck: in with a squeak, out with a higher one. */
  squeak(x: number, y: number, z: number): void {
    const a = this.at(x, y, z, 0.3, 2, 18);
    if (!a) return;
    const { ctx, out, t } = a, f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 2300; f.Q.value = 1.4; f.connect(out);
    this.tone(ctx, f, t, 1050, 0.7, 0.16, 'sawtooth', 1650, 0.012); this.burst(ctx, f, t, 0.12, 0.12, 'highpass', 2500);
    this.tone(ctx, f, t + 0.24, 1250, 0.6, 0.2, 'sawtooth', 2050, 0.012); this.burst(ctx, f, t + 0.24, 0.1, 0.16, 'highpass', 2500);
    setTimeout(() => f.disconnect(), 1500);
  }

  /** Somebody gets in, or out again. */
  slosh(x: number, y: number, z: number, out = false): void { this.audio.playAt(out ? 'splash_small' : 'splash_mid', x, y, z, 0.35, 2, 20, out ? 1.1 : 0.85); }
}
