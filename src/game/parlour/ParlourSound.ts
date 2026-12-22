import { Synth } from '../play/Synth';

/** Balls, cushions, pockets, little boots and darts. */
export class ParlourSound extends Synth {
  /** Two billiard balls: a short bright click, duller when they only kiss. */
  balls(x: number, y: number, z: number, force: number): void {
    const f = Math.min(1, force / 4), a = this.at(x, y, z, 0.12 + 0.75 * f, 3, 30);
    if (!a) return;
    const p = 0.96 + Math.random() * 0.08;
    this.tone(a.ctx, a.out, a.t, 2350 * p, 0.5, 0.045, 'sine', 0, 0.001);
    this.tone(a.ctx, a.out, a.t, 3900 * p, 0.22, 0.03, 'sine', 0, 0.001);
    this.burst(a.ctx, a.out, a.t, 0.35, 0.014, 'bandpass', 3000, 0.8);
  }
  cue(x: number, y: number, z: number, force: number): void {
    const a = this.at(x, y, z, 0.3 + 0.5 * force, 3, 30);
    if (!a) return;
    this.tone(a.ctx, a.out, a.t, 620, 0.5, 0.05, 'triangle', 380, 0.001);
    this.burst(a.ctx, a.out, a.t, 0.45, 0.03, 'bandpass', 1500, 0.7);
  }
  cushion(x: number, y: number, z: number, force: number): void {
    const a = this.at(x, y, z, Math.min(0.6, 0.08 + force * 0.14), 3, 25);
    if (!a) return;
    this.tone(a.ctx, a.out, a.t, 135, 0.8, 0.09, 'sine', 90);
    this.burst(a.ctx, a.out, a.t, 0.3, 0.05, 'lowpass', 500, 0.6);
  }
  /** Down into the leather and along the rail under the table. */
  pocket(x: number, y: number, z: number): void {
    const a = this.at(x, y, z, 0.75, 4, 35);
    if (!a) return;
    this.tone(a.ctx, a.out, a.t, 210, 0.7, 0.1, 'triangle', 120);
    this.burst(a.ctx, a.out, a.t, 0.5, 0.06, 'lowpass', 700, 0.7);
    this.tone(a.ctx, a.out, a.t + 0.13, 320, 0.35, 0.08, 'triangle', 200);
    this.burst(a.ctx, a.out, a.t + 0.17, 0.12, 0.55, 'bandpass', 420, 1.6, 260);
  }
  /** The little ball against a boot, a wall. */
  knock(x: number, y: number, z: number, force: number, wood = false): void {
    const a = this.at(x, y, z, 0.1 + Math.min(0.75, force * 0.16), 3, 25);
    if (!a) return;
    const p = 0.94 + Math.random() * 0.12;
    this.tone(a.ctx, a.out, a.t, (wood ? 520 : 940) * p, 0.55, 0.05, 'triangle', 0, 0.001);
    this.burst(a.ctx, a.out, a.t, 0.35, 0.02, 'bandpass', wood ? 1100 : 2200, 0.8);
  }
  /** A steel point going into sisal. */
  thud(x: number, y: number, z: number): void {
    const a = this.at(x, y, z, 0.7, 4, 30);
    if (!a) return;
    this.tone(a.ctx, a.out, a.t, 180, 0.8, 0.07, 'sine', 100, 0.001);
    this.burst(a.ctx, a.out, a.t, 0.6, 0.035, 'bandpass', 900, 0.8);
  }
}
