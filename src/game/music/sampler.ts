import type { AudioEngine } from '../../audio/AudioEngine';
import { NOTES } from './notes.gen';

/** A note that sounds: it can be stopped, or bent to another pitch. */
export interface Sounding { stop(fade?: number, delay?: number): void; bend(key: number, seconds?: number): void; readonly over: boolean }

/** How an instrument speaks: loudness, how much duller a soft note is, how fast it is damped, how much of the room answers. */
export interface Temper { gain: number; dull: number; damp: number; room: number }

const HALLS = new WeakMap<BaseAudioContext, AudioBuffer>();
function hall(ctx: BaseAudioContext): AudioBuffer {
  let b = HALLS.get(ctx);
  if (!b) {
    const n = Math.floor(ctx.sampleRate * 1.3);
    b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.4; }
    HALLS.set(ctx, b);
  }
  return b;
}

/** One instrument out of its recorded notes (tools/audio/build_music.py); those in between are played a little faster or slower. */
export class Sampler {
  private buffer: AudioBuffer | null = null;
  private starts: number[] = [];
  private way: GainNode | null = null;
  private asked = false;
  private keys: number[];
  private live = new Set<Sounding>();

  constructor(private engine: AudioEngine, private name: string, private temper: Temper) { this.keys = NOTES[name].keys; }

  get ready(): boolean { return !!this.buffer; }

  /** Fetches the recording, once somebody comes near. */
  prepare(): void {
    if (this.asked || !this.engine.ctx) return;
    this.asked = true;
    void this.engine.load(`audio/notes/${this.name}.mp3`).then((s) => {
      if (!s) { this.asked = false; return; }
      const d = s.buffer.getChannelData(0), rate = s.buffer.sampleRate, slot = NOTES[this.name].slot;
      this.starts = this.keys.map((_, i) => {
        let k = Math.floor(i * slot * rate) + Math.floor(0.03 * rate);          // (the tail of the note before may spill over the edge)
        const end = Math.min(d.length, k + Math.floor(0.4 * rate));
        while (k < end && Math.abs(d[k]) < 0.01) k++;
        return Math.max(0, k / rate - 0.003);
      });
      this.buffer = s.buffer;
    });
  }

  private out(ctx: AudioContext): AudioNode | null {
    const bus = this.engine.output('sfx');
    if (!bus) return null;
    if (!this.way) {
      this.way = ctx.createGain();
      const echo = ctx.createConvolver(), wet = ctx.createGain();
      echo.buffer = hall(ctx); wet.gain.value = this.temper.room;
      this.way.connect(bus); this.way.connect(echo); echo.connect(wet); wet.connect(bus);
    }
    return this.way;
  }

  /** `v` 0 to 1; `seconds` until it is damped (left out: it rings out, or goes on until `stop` if it is blown or bowed); `delay` from now; `pan` -1 to 1; `tremble`: how much a long note comes to vibrate. */
  play(key: number, v: number, o: { seconds?: number; delay?: number; pan?: number; tremble?: number } = {}): Sounding | null {
    const ctx = this.engine.ctx, out = ctx && this.out(ctx);
    if (!ctx || !out || !this.buffer) return null;
    let i = 0;
    this.keys.forEach((k, n) => { if (Math.abs(k - key) < Math.abs(this.keys[i] - key)) i = n; });
    const { slot, loops } = NOTES[this.name], T = this.temper, from = this.keys[i], t = ctx.currentTime + Math.max(0, o.delay ?? 0), rate = (k: number) => 2 ** ((k - from) / 12);
    const src = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), gain = ctx.createGain(), side = ctx.createStereoPanner();
    src.buffer = this.buffer; src.playbackRate.value = rate(key);
    tone.type = 'lowpass'; tone.Q.value = 0.3; tone.frequency.value = Math.min(18000, T.dull + 15000 * v * v + key * 14);
    gain.gain.setValueAtTime(T.gain * v ** 1.35, t); side.pan.value = o.pan ?? 0;
    src.connect(tone); tone.connect(gain); gain.connect(side); side.connect(out);
    const loop = loops?.[i];
    if (loop) { src.loop = true; src.loopStart = this.starts[i] + loop[0]; src.loopEnd = this.starts[i] + loop[1]; src.start(t, this.starts[i]); }
    else src.start(t, this.starts[i], slot - 0.16);
    if (o.tremble) {          // it sets in once the note has stood for a while
      const lfo = ctx.createOscillator(), deep = ctx.createGain();
      lfo.frequency.value = 5.5; deep.gain.setValueAtTime(0, t + 0.28); deep.gain.linearRampToValueAtTime(20 * o.tremble, t + 0.85);
      lfo.connect(deep); deep.connect(src.detune); lfo.start(t);
      src.addEventListener('ended', () => { lfo.stop(); lfo.disconnect(); deep.disconnect(); });
    }
    let over = false;
    const live = this.live;
    const note: Sounding = {
      get over() { return over; },
      stop(fade = T.damp, delay = 0) {
        if (over) return;
        over = true; live.delete(note);
        const at = Math.max(ctx.currentTime + delay, t);
        gain.gain.cancelScheduledValues(at); gain.gain.setTargetAtTime(0, at, fade);
        try { src.stop(at + fade * 7); } catch { /* over already */ }
      },
      bend(k, seconds = 0.05) { if (!over) src.playbackRate.setTargetAtTime(rate(k), Math.max(ctx.currentTime, t), seconds); },
    };
    if (o.seconds !== undefined) { gain.gain.setTargetAtTime(0, t + o.seconds, T.damp); try { src.stop(t + o.seconds + T.damp * 7); } catch { /* fine */ } }
    live.add(note);
    src.onended = () => { over = true; live.delete(note); src.disconnect(); tone.disconnect(); gain.disconnect(); side.disconnect(); };
    return note;
  }

  hush(fade = 0.18): void { for (const n of [...this.live]) n.stop(fade); }
}
