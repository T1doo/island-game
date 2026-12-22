import type { AudioEngine } from '../../audio/AudioEngine';
import type { VehicleKind } from './models';

/** What a vehicle sounds like right now. */
export interface EngineState {
  /** 0 off … 1 running */
  on: number;
  /** 0 idle … 1 flat out */
  revs: number;
  /** 0 … 1: tyres on gravel, water rushing past the hull, air through the rotor */
  rush: number;
  /** metres from the listener */
  distance: number;
}

/**
 * Engine sounds made on the spot from oscillators and filtered noise, so pitch and tone can follow the throttle
 * (the game's recorded loops cannot change pitch). Each vehicle that has been started gets one voice; a voice that has
 * been silent for a while is taken down again. Everything goes to the effects bus and stays well under the ambience.
 */
export class VehicleSounds {
  private noise: AudioBuffer | null = null;
  constructor(private engine: AudioEngine) {}

  private get ctx(): AudioContext | null { return this.engine.ctx && this.engine.ctx.state === 'running' ? this.engine.ctx : null; }

  private noiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noise) return this.noise;
    const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = last * 0.6 + w * 0.4; d[i] = last; }      // slightly soft noise
    return (this.noise = b);
  }

  /** A voice for one vehicle, or null while sound is off. */
  voice(kind: VehicleKind): EngineVoice | null {
    const ctx = this.ctx;
    return ctx ? new EngineVoice(ctx, this.engine.bus('sfx'), kind, this.noiseBuffer(ctx)) : null;
  }

  /** Two-tone horn. */
  horn(kind: VehicleKind, volume = 1): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime, len = kind === 'boat' ? 0.9 : 0.34;
    const out = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = kind === 'boat' ? 900 : 2200;
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.11 * volume, t + 0.02);
    out.gain.setValueAtTime(0.11 * volume, t + len);
    out.gain.linearRampToValueAtTime(0, t + len + 0.09);
    lp.connect(out); out.connect(this.engine.bus('sfx'));
    for (const f of kind === 'boat' ? [174, 220] : kind === 'heli' ? [520, 655] : [392, 494]) {
      const o = ctx.createOscillator();
      o.type = kind === 'boat' ? 'sawtooth' : 'square'; o.frequency.value = f;
      o.connect(lp); o.start(t); o.stop(t + len + 0.12);
    }
    setTimeout(() => out.disconnect(), (len + 0.4) * 1000);
  }

  /** A dull knock (running into something), a splash of noise (landing in water). */
  thud(volume: number, bright = false): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime, v = Math.min(1, volume);
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noiseBuffer(ctx);
    f.type = 'lowpass'; f.frequency.setValueAtTime(bright ? 1800 : 420, t); f.frequency.exponentialRampToValueAtTime(bright ? 500 : 90, t + 0.25);
    g.gain.setValueAtTime(0.28 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + (bright ? 0.5 : 0.3));
    src.connect(f); f.connect(g); g.connect(this.engine.bus('sfx'));
    src.start(t, Math.random()); src.stop(t + 0.6);
    if (!bright) {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
      og.gain.setValueAtTime(0.3 * v, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      o.connect(og); og.connect(this.engine.bus('sfx')); o.start(t); o.stop(t + 0.25);
    }
  }
}

/** One running engine. Call `set` every frame; `stop` when the vehicle has gone quiet for good. */
export class EngineVoice {
  private out: GainNode;
  private tone: BiquadFilterNode;
  private osc: OscillatorNode[] = [];
  private rushGain: GainNode; private rushFilter: BiquadFilterNode;
  private chop: OscillatorNode | null = null;
  private chopDepth: GainNode | null = null;
  private body: GainNode;
  private sources: AudioScheduledSourceNode[] = [];
  /** seconds this voice has been inaudible */
  silent = 0;

  constructor(private ctx: AudioContext, bus: AudioNode, private kind: VehicleKind, noise: AudioBuffer) {
    const out = this.out = ctx.createGain();
    out.gain.value = 0;
    out.connect(bus);
    const tone = this.tone = ctx.createBiquadFilter();
    tone.type = 'lowpass'; tone.frequency.value = 400; tone.Q.value = 0.7;
    const body = this.body = ctx.createGain();
    body.gain.value = 1;
    tone.connect(body); body.connect(out);
    const add = (type: OscillatorType, gain: number) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; g.gain.value = gain;
      o.connect(g); g.connect(tone); o.start();
      this.osc.push(o); this.sources.push(o);
    };
    if (kind === 'car') { add('sawtooth', 0.5); add('square', 0.22); add('sawtooth', 0.3); }
    else if (kind === 'boat') { add('sawtooth', 0.45); add('sawtooth', 0.4); add('square', 0.16); }
    else { add('sine', 0.5); add('triangle', 0.05); }                     // rotor thump, turbine whine
    const src = ctx.createBufferSource();
    src.buffer = noise; src.loop = true;
    const rf = this.rushFilter = ctx.createBiquadFilter();
    rf.type = 'bandpass'; rf.frequency.value = kind === 'heli' ? 260 : 900; rf.Q.value = kind === 'heli' ? 0.9 : 0.5;
    const rg = this.rushGain = ctx.createGain();
    rg.gain.value = 0;
    src.connect(rf); rf.connect(rg);
    src.start(0, Math.random());
    this.sources.push(src);
    if (kind === 'heli') {
      // blades: the air noise and the thump are chopped at the rate the blades pass
      const chopped = ctx.createGain();
      chopped.gain.value = 0.55;
      rg.connect(chopped); chopped.connect(out);
      const lfo = this.chop = ctx.createOscillator(), depth = this.chopDepth = ctx.createGain();
      lfo.type = 'sawtooth'; lfo.frequency.value = 4; depth.gain.value = 0.45;
      lfo.connect(depth); depth.connect(chopped.gain); depth.connect(body.gain);
      lfo.start(); this.sources.push(lfo);
    } else rg.connect(out);
  }

  set(s: EngineState, dt: number): void {
    const t = this.ctx.currentTime, k = 0.06;
    const near = 9 / (9 + Math.max(0, s.distance - 6));
    const on = s.on * near * near;
    let level: number;
    if (this.kind === 'car') {
      const f = 46 + s.revs * 96 + Math.sin(t * 31) * 0.6;
      this.osc[0].frequency.setTargetAtTime(f, t, k); this.osc[1].frequency.setTargetAtTime(f * 0.5, t, k); this.osc[2].frequency.setTargetAtTime(f * 1.503, t, k);
      this.tone.frequency.setTargetAtTime(260 + s.revs * 1250, t, k);
      this.rushFilter.frequency.setTargetAtTime(700 + s.rush * 900, t, 0.1);
      this.rushGain.gain.setTargetAtTime(s.rush * 0.11 * on, t, 0.1);
      level = (0.05 + s.revs * 0.075) * on;
    } else if (this.kind === 'boat') {
      const f = 52 + s.revs * 118;
      this.osc[0].frequency.setTargetAtTime(f, t, k); this.osc[1].frequency.setTargetAtTime(f * 1.006, t, k); this.osc[2].frequency.setTargetAtTime(f * 2.0, t, k);
      this.tone.frequency.setTargetAtTime(300 + s.revs * 1100, t, k);
      this.rushFilter.frequency.setTargetAtTime(500 + s.rush * 1300, t, 0.15);
      this.rushGain.gain.setTargetAtTime(s.rush * 0.16 * near * near, t, 0.15);
      level = (0.04 + s.revs * 0.07) * on;
    } else {
      // revs = rotor speed here: slow blades thump apart, fast ones run together
      const blades = 1.5 + s.revs * 11.5;
      this.chop!.frequency.setTargetAtTime(blades, t, k);
      this.chopDepth!.gain.setTargetAtTime(0.5 - 0.12 * s.revs, t, 0.2);
      this.osc[0].frequency.setTargetAtTime(48 + s.revs * 26, t, k);
      this.osc[1].frequency.setTargetAtTime(300 + s.revs * 620, t, 0.3);
      this.tone.frequency.setTargetAtTime(900 + s.revs * 1200, t, k);
      this.rushGain.gain.setTargetAtTime((0.25 + s.rush * 0.3) * s.revs, t, 0.1);
      level = (0.03 + s.revs * 0.13) * Math.min(1, s.revs * 3) * near * near * Math.max(s.on, Math.min(1, s.revs * 2));
    }
    this.out.gain.setTargetAtTime(level, t, 0.08);
    this.silent = level < 0.002 ? this.silent + dt : 0;
  }

  stop(): void {
    const t = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(0, t, 0.05);
    for (const s of this.sources) { try { s.stop(t + 0.3); } catch { /* already stopped */ } }
    setTimeout(() => this.out.disconnect(), 500);
  }
}
