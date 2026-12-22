import { Synth } from '../play/Synth';

/** The sounds of the hall: boot on ball, boards, posts, net, the referee's whistle and a crowd over the loudspeakers. */
export class FootSound extends Synth {
  /** A foot (or a pair of gloves) meeting the ball. `power` 0..1. */
  kick(x: number, y: number, z: number, power: number): void {
    const a = this.at(x, y, z, 0.35 + 0.55 * power, 6, 70);
    if (!a) return;
    this.tone(a.ctx, a.out, a.t, 170 + 40 * power, 0.9, 0.13, 'sine', 62);
    this.burst(a.ctx, a.out, a.t, 0.45 + 0.3 * power, 0.05, 'bandpass', 900 + 700 * power, 0.9);
    this.burst(a.ctx, a.out, a.t, 0.5, 0.09, 'lowpass', 420, 0.6);
  }

  bounce(x: number, y: number, z: number, speed: number): void {
    const a = this.at(x, y, z, Math.min(0.6, speed * 0.07), 4, 45);
    if (!a) return;
    this.tone(a.ctx, a.out, a.t, 150, 0.8, 0.1, 'sine', 80);
    this.burst(a.ctx, a.out, a.t, 0.25, 0.04, 'bandpass', 700, 0.8);
  }

  board(x: number, y: number, z: number, speed: number): void {
    const a = this.at(x, y, z, Math.min(0.9, speed * 0.06), 7, 70);
    if (!a) return;
    this.tone(a.ctx, a.out, a.t, 118, 1, 0.22, 'triangle', 74);
    this.burst(a.ctx, a.out, a.t, 0.6, 0.09, 'bandpass', 520, 0.9);
  }

  /** Aluminium ringing. */
  post(x: number, y: number, z: number, speed: number): void {
    const a = this.at(x, y, z, Math.min(0.75, 0.15 + speed * 0.035), 9, 90);
    if (!a) return;
    for (const [f, l, d] of [[412, 0.5, 1.1], [873, 0.34, 0.9], [1490, 0.3, 0.6], [2380, 0.18, 0.4]]) this.tone(a.ctx, a.out, a.t, f, l, d);
    this.burst(a.ctx, a.out, a.t, 0.5, 0.03, 'highpass', 1800, 0.7);
  }

  net(x: number, y: number, z: number, speed: number): void {
    const a = this.at(x, y, z, Math.min(0.55, speed * 0.035), 6, 50);
    if (!a) return;
    this.burst(a.ctx, a.out, a.t, 0.6, 0.3, 'bandpass', 3400, 0.7, 1500);
    this.burst(a.ctx, a.out, a.t + 0.07, 0.25, 0.22, 'highpass', 4200, 0.5);
  }

  /** A pea whistle: `blasts` are lengths in seconds, one after the other. */
  referee(x: number, y: number, z: number, blasts: number[]): void {
    const a = this.at(x, y, z, 0.2, 14, 120);
    if (!a) return;
    let t = a.t;
    for (const len of blasts) {
      const g = a.ctx.createGain(), lfo = a.ctx.createOscillator(), depth = a.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.015); g.gain.setValueAtTime(0.5, t + len - 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      lfo.frequency.value = 38; depth.gain.value = 130; lfo.connect(depth);
      const os = [2730, 2905].map((f) => { const o = a.ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; depth.connect(o.frequency); o.connect(g); return o; });
      g.connect(a.out);
      for (const o of [...os, lfo]) { o.start(t); o.stop(t + len + 0.02); }
      lfo.onended = () => { g.disconnect(); depth.disconnect(); lfo.disconnect(); for (const o of os) o.disconnect(); };
      this.burst(a.ctx, a.out, t, 0.12, len, 'highpass', 3000, 0.6);
      t += len + 0.09;
    }
  }

  /** The crowd, from the loudspeakers: 'cheer' for a goal, 'ooh' for a near miss or a save, 'clap' for the rest. */
  crowd(x: number, y: number, z: number, kind: 'cheer' | 'ooh' | 'clap', level = 1): void {
    const a = this.at(x, y, z, 0.5 * level, 16, 110);
    if (!a) return;
    const swell = (freq: number, q: number, l: number, rise: number, hold: number, fall: number, to = freq) => {
      const s = a.ctx.createBufferSource(), f = a.ctx.createBiquadFilter(), g = a.ctx.createGain(), t = a.t;
      s.buffer = this.noise(a.ctx); s.loop = true;
      f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.linearRampToValueAtTime(to, t + rise + hold);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(l, t + rise); g.gain.setValueAtTime(l, t + rise + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + rise + hold + fall);
      s.connect(f); f.connect(g); g.connect(a.out);
      s.start(t, Math.random()); s.stop(t + rise + hold + fall + 0.05);
      s.onended = () => { s.disconnect(); f.disconnect(); g.disconnect(); };
    };
    if (kind === 'cheer') { swell(520, 1.4, 0.7, 0.22, 1.1, 2.4, 640); swell(1150, 1.6, 0.55, 0.16, 1.2, 2.1, 1400); swell(2300, 1.2, 0.2, 0.3, 0.8, 1.8); }
    if (kind === 'ooh') { swell(560, 3.2, 0.8, 0.18, 0.25, 0.9, 330); swell(980, 3, 0.4, 0.18, 0.2, 0.8, 640); }
    const claps = kind === 'cheer' ? 46 : kind === 'clap' ? 34 : 0;
    for (let i = 0; i < claps; i++) this.burst(a.ctx, a.out, a.t + 0.15 + Math.random() * (kind === 'cheer' ? 3 : 2), 0.08 + Math.random() * 0.12, 0.025, 'bandpass', 1100 + Math.random() * 1300, 1.4);
  }
}
