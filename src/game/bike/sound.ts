import type { AudioEngine } from '../../audio/AudioEngine';

/** What a bicycle sounds like: its bell, the ratchet in the hub when it rolls, the chain, the tyres on the ground, the brakes. All made here, nothing is loaded. */
export class BikeSounds {
  private noise: AudioBuffer | null = null;
  private roll: { gain: GainNode; tone: BiquadFilterNode; src: AudioBufferSourceNode } | null = null;
  private click = 0;
  constructor(private engine: AudioEngine) {}

  private get ctx(): AudioContext | null { return this.engine.ctx && this.engine.ctx.state === 'running' ? this.engine.ctx : null; }

  private noiseOf(ctx: AudioContext): AudioBuffer {
    if (this.noise) return this.noise;
    const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return (this.noise = b);
  }

  /** Two strokes of the thumb on a brass dome: "ting-ting", each with the little rattle of the hammer. */
  bell(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const out = ctx.createGain();
    out.gain.value = 0.16; out.connect(this.engine.bus('sfx'));
    for (const [when, loud] of [[0, 1], [0.055, 0.5], [0.24, 0.9], [0.295, 0.45], [0.35, 0.22]]) {
      const t = ctx.currentTime + 0.005 + when;
      // the partials of a small dome: the two lowest a hair apart, so that it beats
      for (const [f, a, d] of [[2093, 0.5, 1.5], [2101, 0.42, 1.4], [4310, 0.3, 0.8], [6890, 0.16, 0.42], [9720, 0.07, 0.2]]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = f;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * loud, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0004, t + d);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.02);
      }
    }
    setTimeout(() => out.disconnect(), 2400);
  }

  private tick(ctx: AudioContext, volume: number, pitch: number): void {
    const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noiseOf(ctx); f.type = 'bandpass'; f.frequency.value = pitch; f.Q.value = 5;
    g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.0003, t + 0.018);
    s.connect(f); f.connect(g); g.connect(this.engine.bus('sfx')); s.start(t, Math.random() * 1.9); s.stop(t + 0.03);
    s.onended = () => g.disconnect();
  }

  /** The kick stand snapping up or down. */
  stand(): void { const ctx = this.ctx; if (ctx) { this.tick(ctx, 0.5, 1900); setTimeout(() => { if (this.ctx) this.tick(this.ctx, 0.35, 3100); }, 45); } }

  /** Two wheels coming down, or running up against something: the tyres, and all that is loose rattling. */
  thump(power: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime, src = ctx.createBufferSource(), low = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noiseOf(ctx); low.type = 'lowpass'; low.frequency.setValueAtTime(520, t); low.frequency.exponentialRampToValueAtTime(110, t + 0.16);
    g.gain.setValueAtTime(0.2 * (0.4 + power), t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.2);
    src.connect(low); low.connect(g); g.connect(this.engine.bus('sfx')); src.start(t, Math.random()); src.stop(t + 0.25);
    for (const [ms, f] of [[0, 1500], [28, 2300], [61, 1800], [104, 2900]]) setTimeout(() => { if (this.ctx) this.tick(this.ctx, 0.3 * power, f); }, ms);
  }

  /** Every frame of a ride: speed, whether the feet turn the cranks, the brakes 0 to 1, whether the wheels touch the ground; `wet` in water. */
  ride(dt: number, speed: number, treading: boolean, brake: number, grounded: boolean, wet: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.roll) {
      const src = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), gain = ctx.createGain();
      src.buffer = this.noiseOf(ctx); src.loop = true; tone.type = 'bandpass'; tone.Q.value = 0.45; tone.frequency.value = 500; gain.gain.value = 0;
      src.connect(tone); tone.connect(gain); gain.connect(this.engine.bus('sfx')); src.start(0, Math.random());
      this.roll = { gain, tone, src };
    }
    const t = ctx.currentTime, v = Math.abs(speed);
    this.roll.gain.gain.setTargetAtTime(grounded ? Math.min(0.05, v * 0.0046) * (1 + wet * 2.2) + brake * Math.min(1, v / 4) * 0.03 : 0.004, t, 0.07);
    this.roll.tone.frequency.setTargetAtTime(420 + v * 95 + brake * 1500 + wet * 700, t, 0.09);
    // the ratchet: sixteen teeth, heard only when the wheel runs ahead of the chain; treading there is the soft run of the chain
    this.click += v / 2.08 * (treading ? 5 : 16) * dt;
    if (this.click >= 1) { this.click %= 1; if (v > 0.6) this.tick(ctx, treading ? 0.018 : 0.075, treading ? 2400 : 3600); }
  }

  /** Off the bicycle: silence. */
  rest(): void {
    const r = this.roll, ctx = this.engine.ctx;
    if (!r || !ctx) return;
    this.roll = null;
    r.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.06); r.src.stop(ctx.currentTime + 0.4);
    setTimeout(() => r.gain.disconnect(), 600);
  }
}
