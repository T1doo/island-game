import type { AudioEngine } from '../../audio/AudioEngine';

/** Eleven recorded notes in one file (tools/audio/build_piano.py): C2, F#2, C3 … C7, each in a slot of its own. */
const FILE = 'audio/sfx/piano.mp3', FIRST = 36, EVERY = 6, COUNT = 11, SLOT = 5;

/** A grand piano out of recorded notes; the ones in between are played a little faster or slower. */
export class PianoSound {
  private buffer: AudioBuffer | null = null;
  /** where each recorded note begins, seconds */
  private starts: number[] = [];
  private room: GainNode | null = null;
  private asked = false;
  /** notes that still sound, by key */
  private live = new Map<number, { gain: GainNode; src: AudioBufferSourceNode }>();

  constructor(private engine: AudioEngine) {}

  /** Fetches the recording once somebody comes near a piano. */
  prepare(): void {
    if (this.asked || !this.engine.ctx) return;
    this.asked = true;
    void this.engine.load(FILE).then((s) => {
      if (!s) { this.asked = false; return; }
      const d = s.buffer.getChannelData(0), rate = s.buffer.sampleRate;
      for (let i = 0; i < COUNT; i++) {
        let k = Math.floor(i * SLOT * rate);
        const end = Math.min(d.length, k + rate);
        while (k < end && Math.abs(d[k]) < 0.012) k++;
        this.starts.push(Math.max(0, k / rate - 0.004));
      }
      this.buffer = s.buffer;
    });
  }

  /** The way out: straight to the effects, with a little of a hall around it. */
  private out(ctx: AudioContext): AudioNode | null {
    const bus = this.engine.output('sfx');
    if (!bus) return null;
    if (!this.room) {
      this.room = ctx.createGain();
      const hall = ctx.createConvolver(), wet = ctx.createGain(), n = Math.floor(ctx.sampleRate * 1.5), tail = ctx.createBuffer(2, n, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = tail.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
      hall.buffer = tail; wet.gain.value = 0.16;
      this.room.connect(bus); this.room.connect(hall); hall.connect(wet); wet.connect(bus);
    }
    return this.room;
  }

  /** Strike a key: `delay` seconds from now, held for `seconds` (Infinity until `release`). */
  strike(key: number, v: number, seconds: number, delay = 0): void {
    const ctx = this.engine.ctx, out = ctx && this.out(ctx);
    if (!ctx || !out || !this.buffer) return;
    const i = Math.min(COUNT - 1, Math.max(0, Math.round((key - FIRST) / EVERY))), rate = 2 ** ((key - FIRST - i * EVERY) / 12), t = ctx.currentTime + Math.max(0, delay);
    const src = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = this.buffer; src.playbackRate.value = rate;
    // a soft touch is a dull one
    tone.type = 'lowpass'; tone.Q.value = 0.3; tone.frequency.value = 700 + 9000 * v * v + key * 12;
    gain.gain.setValueAtTime(0.85 * v ** 1.4, t);
    const long = (SLOT - 0.4) / rate, end = Math.min(seconds, long);
    if (seconds < long) gain.gain.setTargetAtTime(0, t + end, 0.14);
    src.connect(tone); tone.connect(gain); gain.connect(out);
    src.start(t, this.starts[i], SLOT - 0.35);
    if (seconds < long) src.stop(t + end + 0.9);
    // the same key again: its first note ends where the next begins
    const old = this.live.get(key);
    if (old) old.gain.gain.setTargetAtTime(0, t, 0.05);
    const note = { gain, src };
    this.live.set(key, note);
    src.onended = () => { src.disconnect(); tone.disconnect(); gain.disconnect(); if (this.live.get(key) === note) this.live.delete(key); };
  }

  /** The key comes up again. */
  release(key: number, fade = 0.12): void {
    const n = this.live.get(key), ctx = this.engine.ctx;
    if (!n || !ctx) return;
    n.gain.gain.cancelScheduledValues(ctx.currentTime);
    n.gain.gain.setTargetAtTime(0, ctx.currentTime, fade);
    this.live.delete(key);
    try { n.src.stop(ctx.currentTime + fade * 6); } catch { /* over already */ }
  }
  /** The foot leaves the pedal: everything dies away. */
  hush(): void { for (const key of [...this.live.keys()]) this.release(key, 0.2); }
}
