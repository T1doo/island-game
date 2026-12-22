import type { AudioEngine } from '../../audio/AudioEngine';
import { LOOPS, type LoopName } from '../../audio/sounds.gen';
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
 * Engine sounds. The engines are recordings (an idling jeep, a motor, an outboard, a helicopter in the hover; see
 * tools/audio/build_audio.py) looped and played faster or slower with the throttle; tyres, spray and wind are filtered
 * noise on top. Each vehicle that has been started gets one voice; a voice that has been silent for a while is taken
 * down again. Everything goes to the effects bus and stays under the music and the sea.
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
    return ctx ? new EngineVoice(ctx, this.engine, kind, this.noiseBuffer(ctx)) : null;
  }

  /** The car's horn is a recording, the boat's a deep two-tone one. */
  horn(kind: VehicleKind, volume = 1): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (kind === 'car') { this.engine.play('horn', { volume: 0.55 * volume }); return; }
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

/** One recorded loop of an engine: how loud and how fast it plays follows the revs. */
interface Layer { gain: GainNode; src: AudioBufferSourceNode | null }

/** The loops each vehicle is made of. */
const LAYERS: Record<VehicleKind, LoopName[]> = { car: ['car_idle', 'car_run'], boat: ['boat_idle', 'boat_run'], heli: ['heli'] };
/** blades passing per second in the helicopter recording */
const BLADES = 12.9;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** One running engine. Call `set` every frame; `stop` when the vehicle has gone quiet for good. */
export class EngineVoice {
  private out: GainNode;
  private tone: BiquadFilterNode;
  private layers: Layer[];
  private rushGain: GainNode; private rushFilter: BiquadFilterNode;
  private rush: AudioBufferSourceNode;
  private stopped = false;
  private started = false;
  /** seconds this voice has been inaudible */
  silent = 0;

  constructor(private ctx: AudioContext, private engine: AudioEngine, private kind: VehicleKind, noise: AudioBuffer) {
    const bus = engine.bus('sfx');
    const out = this.out = ctx.createGain();
    out.gain.value = 0;
    out.connect(bus);
    const tone = this.tone = ctx.createBiquadFilter();
    tone.type = 'lowpass'; tone.frequency.value = 1500; tone.Q.value = 0.4;
    tone.connect(out);
    this.layers = LAYERS[kind].map((name) => {
      const layer: Layer = { gain: ctx.createGain(), src: null };
      layer.gain.gain.value = 0;
      layer.gain.connect(tone);
      void engine.loadLoop(name).then((sample) => {
        if (!sample || this.stopped) return;
        const src = layer.src = ctx.createBufferSource(), lead = 0.12;      // the encoder's padding stays outside the loop
        src.buffer = sample.buffer; src.loop = true; src.loopStart = lead; src.loopEnd = lead + LOOPS[name];
        src.connect(layer.gain);
        src.start(0, lead + Math.random() * LOOPS[name] * 0.9);
      });
      return layer;
    });
    const src = this.rush = ctx.createBufferSource();
    src.buffer = noise; src.loop = true;
    const rf = this.rushFilter = ctx.createBiquadFilter();
    rf.type = 'bandpass'; rf.frequency.value = 900; rf.Q.value = 0.5;
    const rg = this.rushGain = ctx.createGain();
    rg.gain.value = 0;
    src.connect(rf); rf.connect(rg); rg.connect(bus);
    src.start(0, Math.random());
  }

  private play(i: number, level: number, rate: number): void {
    const l = this.layers[i], t = this.ctx.currentTime;
    l.gain.gain.setTargetAtTime(level, t, 0.08);
    l.src?.playbackRate.setTargetAtTime(rate, t, 0.07);
  }

  set(s: EngineState, dt: number): void {
    const t = this.ctx.currentTime, near = 9 / (9 + Math.max(0, s.distance - 6)), fall = near * near;
    let level: number, rush: number, air: number;
    if (this.kind === 'heli') {
      // revs = rotor speed: slow blades thump apart, fast ones run together, in step with the rotor on screen
      this.play(0, 1, Math.max(0.2, (1.5 + s.revs * 11.5) / BLADES));
      level = (0.07 + s.revs * 0.35) * clamp01(s.revs * 3) * fall;
      rush = s.rush * 0.1 * s.revs * fall; air = 500 + s.rush * 900;
    } else {
      if (s.on > 0.05 && !this.started) { this.started = true; this.engine.play('ignition', { volume: 0.4 * fall, rate: this.kind === 'boat' ? 0.85 : 1 }); }
      else if (s.on < 0.04) this.started = false;
      // the idle recording hands over to the running one as the revs come up
      const r = clamp01(s.revs), run = clamp01((r - 0.08) / 0.4), a = Math.cos(run * Math.PI / 2), b = Math.sin(run * Math.PI / 2);
      if (this.kind === 'car') {
        this.play(0, a, 0.9 + r * 0.9); this.play(1, b, 0.8 + r * 1.25);
        level = (0.12 + r * 0.19) * s.on * fall;
        rush = s.rush * 0.11 * s.on * fall; air = 700 + s.rush * 900;
      } else {
        this.play(0, a, 0.9 + r * 0.8); this.play(1, b, 0.75 + r * 0.7);
        level = (0.12 + r * 0.19) * s.on * fall;
        rush = s.rush * 0.16 * fall; air = 500 + s.rush * 1300;
      }
    }
    // farther away it is duller, and an engine under load is brighter
    this.tone.frequency.setTargetAtTime((900 + 4600 * clamp01(s.revs)) * (0.25 + 0.75 * near), t, 0.1);
    this.rushFilter.frequency.setTargetAtTime(air, t, 0.12);
    this.rushGain.gain.setTargetAtTime(rush, t, 0.12);
    this.out.gain.setTargetAtTime(level, t, 0.08);
    this.silent = level < 0.002 && rush < 0.002 ? this.silent + dt : 0;
  }

  stop(): void {
    const t = this.ctx.currentTime;
    this.stopped = true;
    this.out.gain.setTargetAtTime(0, t, 0.05); this.rushGain.gain.setTargetAtTime(0, t, 0.05);
    for (const s of [this.rush, ...this.layers.map((l) => l.src)]) s?.stop(t + 0.3);
    setTimeout(() => { this.out.disconnect(); this.rushGain.disconnect(); }, 500);
  }
}
