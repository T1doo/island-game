import type { AudioSystem } from '../../audio';

/**
 * The sounds of the playthings, placed in the world (quieter and duller with distance, panned by direction). Most are
 * recordings (tools/audio/build_audio.py): bells, gong, wind chimes, fog horn, drums, fireworks, cannon, burner,
 * creaking wood, paddles, gulls. Made on the spot from oscillators and noise bursts: the humming statues, the radio,
 * the ukulele, whistles, frogs, the bowstring, springs, the shower.
 */
export class Synth {
  private noiseBuf: AudioBuffer | null = null;
  /** where the listener is and which way is right: set once a frame */
  private ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };

  constructor(protected audio: AudioSystem) {}

  listen(x: number, y: number, z: number, camYaw: number): void {
    // the camera looks along (-sin yaw, -cos yaw); its right is (cos yaw, -sin yaw)
    this.ear.x = x; this.ear.y = y; this.ear.z = z; this.ear.rx = Math.cos(camYaw); this.ear.rz = -Math.sin(camYaw);
  }

  /** The output for a sound at a place, or null when it cannot be heard. `ref`: full volume within this distance; `max`: silent beyond. */
  protected at(x: number, y: number, z: number, volume: number, ref: number, max: number): { ctx: AudioContext; out: AudioNode; t: number; d: number } | null {
    const ctx = this.audio.engine.ctx, bus = this.audio.engine.output('sfx');
    if (!ctx || !bus) return null;
    const e = this.ear, d = Math.hypot(x - e.x, y - e.y, z - e.z);
    if (d >= max) return null;
    const fade = Math.min(1, Math.max(0, (max - d) / (max * 0.35)));
    const g = ctx.createGain();
    g.gain.value = volume * (ref / (ref + Math.max(0, d - ref))) * fade;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 18000 * (1800 / 18000) ** Math.min(1, Math.max(0, (d - ref * 2) / (max - ref * 2))); lp.Q.value = 0.4;
    g.connect(lp);
    let tail: AudioNode = lp;
    const pan = this.audio.engine.makePanner((((x - e.x) * e.rx + (z - e.z) * e.rz) / (Math.hypot(x - e.x, z - e.z) || 1)) * Math.min(1, d / (ref * 3)) * 0.8);
    if (pan) { lp.connect(pan); tail = pan; }
    tail.connect(bus);
    setTimeout(() => { g.disconnect(); lp.disconnect(); pan?.disconnect(); }, 9000);
    return { ctx, out: g, t: ctx.currentTime + 0.01, d };
  }

  /** The music steps back for a moment while something big rings close by. */
  private hush(x: number, y: number, z: number, within: number, seconds: number): void { if (this.far(x, y, z) < within) this.audio.duck(0.35, seconds); }

  /** how far a place is from the listener, in metres */
  protected far(x: number, y: number, z: number): number { return Math.hypot(x - this.ear.x, y - this.ear.y, z - this.ear.z); }

  /** -1 (left) .. 1 (right), for a sound that goes on and is steered by whoever made it */
  protected side(x: number, z: number): number { const e = this.ear, d = Math.hypot(x - e.x, z - e.z); return d < 0.01 ? 0 : ((x - e.x) * e.rx + (z - e.z) * e.rz) / d * Math.min(1, d / 6) * 0.8; }

  protected noise(ctx: AudioContext): AudioBuffer {
    if (!this.noiseBuf) {
      const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = b;
    }
    return this.noiseBuf;
  }

  protected tone(ctx: AudioContext, out: AudioNode, t: number, freq: number, level: number, decay: number, type: OscillatorType = 'sine', glideTo = 0, attack = 0.004): void {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (glideTo > 0) o.frequency.exponentialRampToValueAtTime(glideTo, t + decay * 0.6);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + decay + 0.05);
    o.onended = () => { o.disconnect(); g.disconnect(); };
  }

  protected burst(ctx: AudioContext, out: AudioNode, t: number, level: number, decay: number, kind: BiquadFilterType, freq: number, q = 0.7, sweepTo = 0): void {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise(ctx); s.loop = true;
    f.type = kind; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweepTo > 0) f.frequency.exponentialRampToValueAtTime(sweepTo, t + decay);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    s.connect(f); f.connect(g); g.connect(out);
    s.start(t, Math.random()); s.stop(t + decay + 0.05);
    s.onended = () => { s.disconnect(); f.disconnect(); g.disconnect(); };
  }

  /** A whelk held to the ear: one long breath of the sea, hollow and close. */
  shellSea(x: number, y: number, z: number, n = 0): void {
    const s = this.at(x, y, z, 0.6, 1.5, 8);
    if (!s) return;
    const { ctx, out, t } = s, g = ctx.createGain(), src = ctx.createBufferSource();
    src.buffer = this.noise(ctx); src.loop = true;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.9); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    for (const [hz, q, k] of [[420 + 40 * (n % 2), 2.2, 1], [870, 5, 0.6], [1500, 3, 0.22]]) {      // the hollows of the shell hum along
      const f = ctx.createBiquadFilter(), v = ctx.createGain();
      f.type = 'bandpass'; f.frequency.setValueAtTime(hz * 0.8, t); f.frequency.linearRampToValueAtTime(hz * 1.12, t + 1.1); f.frequency.linearRampToValueAtTime(hz * 0.85, t + 2.6); f.Q.value = q; v.gain.value = k;
      src.connect(f); f.connect(v); v.connect(g);
    }
    g.connect(out); src.start(t, Math.random()); src.stop(t + 2.7);
    src.onended = () => { src.disconnect(); g.disconnect(); };
  }

  /** The shutter of the player's camera: the mirror goes up, the curtain runs, the mirror falls back. */
  shutter(): void {
    const e = this.ear, s = this.at(e.x, e.y, e.z, 0.5, 2, 6);
    if (!s) return;
    const { ctx, out, t } = s;
    this.burst(ctx, out, t, 0.5, 0.035, 'bandpass', 2600, 1.1); this.tone(ctx, out, t, 210, 0.22, 0.05, 'triangle', 120);
    this.burst(ctx, out, t + 0.03, 0.22, 0.05, 'highpass', 4200, 0.6);
    this.burst(ctx, out, t + 0.095, 0.42, 0.045, 'bandpass', 1700, 0.9); this.tone(ctx, out, t + 0.095, 160, 0.2, 0.06, 'triangle', 90);
  }

  /** nylon strings at four pitches, plucked once (Karplus and Strong's string), and how high each really sounds */
  private nylon: { buffer: AudioBuffer; hz: number }[] | null = null;
  /** Make the strings before they are needed; a few milliseconds. */
  private strings(ctx: AudioContext): { buffer: AudioBuffer; hz: number }[] { return this.nylon ??= this.plucked(ctx, [262, 392, 587, 880], 1.7, 1.9, 3); }
  /** strings of silk on the old seven-stringed zither: deep, dull and long */
  private silk: { buffer: AudioBuffer; hz: number }[] | null = null;
  /** `ring`: seconds until a string has died away, `soft`: how round the finger leaves its corner. */
  private plucked(ctx: AudioContext, wants: number[], seconds: number, ring: number, soft: number): { buffer: AudioBuffer; hz: number }[] {
    const sr = ctx.sampleRate;
    return wants.map((want) => {
      const n = Math.round(sr / want - 0.5), hz = sr / (n + 0.5), len = Math.floor(sr * seconds), buffer = ctx.createBuffer(1, len, sr), d = buffer.getChannelData(0), fall = 10 ** (-3 / (hz * ring));
      // the pluck: the string drawn aside a fifth of the way along, its corner rounded by the finger, with a trace of roughness
      let mean = 0;
      for (let i = 0; i < n; i++) {
        const u = i / n, drawn = u < 0.2 ? u / 0.2 : (1 - u) / 0.8, edge = u < 0.2 ? 1 : -0.25;
        d[i] = drawn - 0.5 + edge * 0.35 + 0.12 * (Math.sin((i + 1) * 91.7 * want) * 43758.5453 % 1);
      }
      for (let pass = 0; pass < soft; pass++) for (let i = 0, was = d[n - 1]; i < n; i++) { const is = d[i]; d[i] = (is + was) / 2; was = is; }
      for (let i = 0; i < n; i++) mean += d[i] / n;
      for (let i = 0; i < n; i++) d[i] -= mean;
      for (let i = n; i < len; i++) d[i] = fall * 0.5 * (d[i - n] + (i > n ? d[i - n - 1] : 0));
      let sum = 0;
      const first = Math.floor(sr * 0.12);
      for (let i = 0; i < first; i++) sum += d[i] * d[i];
      const k = 0.062 / Math.sqrt(sum / first);
      for (let i = 0; i < len; i++) d[i] *= k * Math.min(1, i / (sr * 0.0012)) * Math.min(1, (len - i) / (sr * 0.2));
      return { buffer, hz };
    });
  }
  private string(ctx: AudioContext, out: AudioNode, t: number, freq: number, level: number): void {
    const all = this.strings(ctx), s = all.reduce((a, b) => (Math.abs(Math.log(b.hz / freq)) < Math.abs(Math.log(a.hz / freq)) ? b : a)), src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = s.buffer; src.playbackRate.value = freq / s.hz; g.gain.value = level;
    src.connect(g); g.connect(out); src.start(t);
    src.onended = () => { src.disconnect(); g.disconnect(); };
  }

  /** A chord across the four nylon strings of a ukulele, a string at a time; `up` strums from the high side, `slow` lets every string be heard by itself. */
  strum(x: number, y: number, z: number, chord: readonly number[], volume = 1, up = false, delay = 0, slow = 1): void {
    const a = this.at(x, y, z, volume, 4, 38);
    if (!a) return;
    chord.forEach((_, i) => {
      const t = a.t + delay + i * (up ? 0.011 : 0.018) * slow;
      this.string(a.ctx, a.out, t, chord[up ? chord.length - 1 - i : i], 1);
      this.burst(a.ctx, a.out, t, 0.012, 0.02, 'highpass', 2600);
    });
  }
  /** One string of it. */
  pluck(x: number, y: number, z: number, freq: number, volume = 1, delay = 0): void {
    const a = this.at(x, y, z, volume, 4, 38);
    if (a) { this.string(a.ctx, a.out, a.t + delay, freq, 1.7); this.burst(a.ctx, a.out, a.t + delay, 0.01, 0.02, 'highpass', 2600); }
  }

  /** A note of the seven-stringed zither. A long one (`hold` seconds) trembles under the finger of the left hand; `slide`: how many semitones below it the finger starts. */
  zither(x: number, y: number, z: number, freq: number, volume = 1, delay = 0, hold = 0, slide = 0): void {
    const a = this.at(x, y, z, volume, 5, 45);
    if (!a) return;
    const all = this.silk ??= this.plucked(a.ctx, [82, 123, 185, 277, 415], 5, 7.5, 9), near = all.reduce((p, q) => (Math.abs(Math.log(q.hz / freq)) < Math.abs(Math.log(p.hz / freq)) ? q : p));
    const src = a.ctx.createBufferSource(), g = a.ctx.createGain(), rate = src.playbackRate, base = freq / near.hz, t = a.t + delay;
    src.buffer = near.buffer; g.gain.value = 2.1;
    if (slide) { rate.setValueAtTime(base * 2 ** (-slide / 12), t); rate.setValueAtTime(base * 2 ** (-slide / 12), t + 0.09); rate.exponentialRampToValueAtTime(base, t + 0.24); } else rate.setValueAtTime(base, t);
    if (hold > 1) for (let k = 0; k * 0.09 < Math.min(hold, 2.4) - 0.45; k++) rate.linearRampToValueAtTime(base * (1 + (k % 2 ? 0.0045 : -0.0045) * Math.min(1, k / 4)), t + 0.45 + k * 0.09);
    src.connect(g); g.connect(a.out); src.start(t);
    src.onended = () => { src.disconnect(); g.disconnect(); };
    this.burst(a.ctx, a.out, t, 0.02, 0.03, 'bandpass', 900);
  }

  /** The great bell in the bell house, struck with its log (a Japanese temple bell, recorded): a clear stroke, then a long ring over half the island. */
  temple(x: number, y: number, z: number, volume = 1): void {
    this.audio.playAt('temple_bell', x, y, z, 1.5 * volume, 18, 520);
    this.hush(x, y, z, 30, 5);
  }

  /** A brass bell with a clapper (a ship's bell, recorded): `pitch` 1 is a ship's big one, 4 a small one on a rope. */
  bell(x: number, y: number, z: number, pitch = 1, volume = 1): void {
    this.audio.playAt('ship_bell', x, y, z, 0.5 + 0.8 * volume, 14, 420, Math.min(1.35, Math.max(0.6, 0.68 * pitch ** 0.4)));
  }

  /** A bronze gong (recorded): the soft stroke of the mallet, then the shimmer that swells and dies away slowly. */
  gong(x: number, y: number, z: number, volume = 1): void {
    this.audio.playAt('gong', x, y, z, 1.4 * volume, 14, 380);
    this.hush(x, y, z, 25, 3.5);
  }

  /** A great breath, far out on the water: a rush of air that opens and falls, with a hollow note in it. */
  blow(x: number, y: number, z: number): void {
    const a = this.at(x, y, z, 0.5, 150, 1300);
    if (!a) return;
    this.burst(a.ctx, a.out, a.t, 0.34, 0.5, 'bandpass', 950, 0.6, 1900);
    this.burst(a.ctx, a.out, a.t + 0.08, 0.5, 1.9, 'bandpass', 1500, 0.5, 340);
    this.burst(a.ctx, a.out, a.t + 0.05, 0.3, 1.2, 'lowpass', 420, 0.8, 160);
    this.tone(a.ctx, a.out, a.t + 0.06, 132, 0.05, 1.1, 'sine', 92, 0.12);
    this.burst(a.ctx, a.out, a.t + 2.3, 0.07, 1.1, 'bandpass', 520, 0.9, 900);        // and in again
  }
  /** A dolphin breathes: one quick burst of air. */
  puff(x: number, y: number, z: number, strength = 1): void {
    const a = this.at(x, y, z, 0.4 * strength, 9, 90);
    if (!a) return;
    this.burst(a.ctx, a.out, a.t, 0.5, 0.16, 'bandpass', 1500, 0.7, 2600);
    this.burst(a.ctx, a.out, a.t + 0.03, 0.32, 0.36, 'bandpass', 2300, 0.6, 700);
    this.burst(a.ctx, a.out, a.t + 0.42, 0.1, 0.2, 'bandpass', 900, 1.1, 1700);
  }
  /** Dolphins calling: a few whistles that bend up and over, and a rattle of clicks. */
  chirp(x: number, y: number, z: number, strength = 1): void {
    const a = this.at(x, y, z, 0.11 * strength, 12, 110);
    if (!a) return;
    let t = a.t;
    for (let i = 0, n = 2 + ((Math.random() * 3) | 0); i < n; i++) {
      const f = 2300 + Math.random() * 1500, d = 0.13 + Math.random() * 0.16;
      this.tone(a.ctx, a.out, t, f, 0.5, d, 'sine', f * (1.45 + Math.random() * 0.5), 0.03);
      this.tone(a.ctx, a.out, t + d * 0.72, f * 1.75, 0.34, d * 0.9, 'sine', f * 1.05, 0.02);
      t += d * 1.7 + 0.03 + Math.random() * 0.12;
    }
    for (let i = 0; i < 9; i++) this.burst(a.ctx, a.out, t + i * (0.034 - i * 0.0016), 0.24, 0.012, 'bandpass', 3400, 3);
  }
  /** A blue-footed booby: the males whistle through their teeth, long and thin; the females (`pitch` below 0.8) honk twice. */
  booby(x: number, y: number, z: number, pitch = 1, volume = 1): void {
    const a = this.at(x, y, z, 0.13 * volume, 5, 70);
    if (!a) return;
    if (pitch < 0.8) {
      for (let i = 0; i < 2; i++) { const t = a.t + i * 0.24; this.tone(a.ctx, a.out, t, 520 * pitch, 0.3, 0.17, 'sawtooth', 400 * pitch, 0.02); this.burst(a.ctx, a.out, t, 0.5, 0.16, 'bandpass', 1150 * pitch, 3.2, 850 * pitch); }
      return;
    }
    this.tone(a.ctx, a.out, a.t, 2050 * pitch, 0.34, 0.62, 'sine', 2500 * pitch, 0.09);
    this.burst(a.ctx, a.out, a.t, 0.55, 0.6, 'bandpass', 2150 * pitch, 7, 2500 * pitch);
  }
  /** Something heavy and flat comes down on the sea, far away. */
  slap(x: number, y: number, z: number): void {
    const a = this.at(x, y, z, 0.5, 150, 1300);
    if (!a) return;
    this.burst(a.ctx, a.out, a.t, 0.55, 0.32, 'lowpass', 700, 0.7, 140);
    this.burst(a.ctx, a.out, a.t + 0.05, 0.2, 1.5, 'bandpass', 1300, 0.5, 600);
    this.tone(a.ctx, a.out, a.t, 74, 0.3, 0.4, 'sine', 40);
  }

  /** A bowstring let go. */
  twang(x: number, y: number, z: number, volume = 1): void {
    const a = this.at(x, y, z, 0.42 * volume, 4, 45);
    if (!a) return;
    this.tone(a.ctx, a.out, a.t, 164, 0.5, 0.22, 'triangle', 118); this.tone(a.ctx, a.out, a.t, 331, 0.16, 0.1, 'triangle', 240);
    this.burst(a.ctx, a.out, a.t, 0.5, 0.05, 'bandpass', 1500, 0.8);
  }

  /** An arrow going into straw (recorded). */
  thunk(x: number, y: number, z: number, volume = 1): void {
    this.audio.playAt('arrow_hit', x, y, z, 0.7 * volume, 9, 90);
  }

  /** The fog horn (recorded): two long low blasts and a longer third, heard over half the island. */
  horn(x: number, y: number, z: number): void {
    setTimeout(() => this.audio.playAt('foghorn', x, y, z, 0.6, 22, 900, 0.95, 1), 350);
  }

  /** A statue humming: a low voice with its mouth closed, swelling and dying away over four seconds, or as long as `len` says. */
  hum(x: number, y: number, z: number, pitch = 1, volume = 1, len = 4.2): void {
    const a = this.at(x, y, z, 0.5 * volume, 10, 260);
    if (!a) return;
    const { ctx, out, t } = a, f = 98 * pitch, k = len / 4.2, lp = ctx.createBiquadFilter(), g = ctx.createGain(), sway = ctx.createOscillator(), depth = ctx.createGain();
    lp.type = 'lowpass'; lp.Q.value = 2.5; lp.frequency.setValueAtTime(240, t); lp.frequency.linearRampToValueAtTime(620, t + k * 1.3); lp.frequency.linearRampToValueAtTime(260, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.34, t + k * 0.7); g.gain.setValueAtTime(0.34, t + k * 1.9); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    sway.frequency.value = 4.6; depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(f * 0.012, t + k * 1.6);
    sway.connect(depth); lp.connect(g); g.connect(out);
    const voices = ([[1, 'sawtooth'], [1.004, 'sawtooth'], [0.5, 'triangle'], [1.5, 'sine']] as [number, OscillatorType][]).map(([mul, type]) => {
      const o = ctx.createOscillator();
      o.type = type; o.frequency.setValueAtTime(f * mul * 0.97, t); o.frequency.linearRampToValueAtTime(f * mul, t + k * 0.5);
      depth.connect(o.frequency); o.connect(lp); o.start(t); o.stop(t + len + 0.05);
      return o;
    });
    sway.start(t); sway.stop(t + len + 0.05);
    voices[0].onended = () => { for (const o of voices) o.disconnect(); sway.disconnect(); depth.disconnect(); lp.disconnect(); g.disconnect(); };
  }

  /** A bar of old bone struck with the knuckles, like the low end of a marimba: a dry knock, a round note that dies quickly. */
  bone(x: number, y: number, z: number, freq: number, volume = 1): void {
    const a = this.at(x, y, z, 0.9 * volume, 5, 70);
    if (!a) return;
    this.tone(a.ctx, a.out, a.t, freq, 0.42, 0.95, 'sine');
    this.tone(a.ctx, a.out, a.t, freq * 3.93, 0.1, 0.16, 'sine');
    this.tone(a.ctx, a.out, a.t, freq * 9.6, 0.035, 0.05, 'triangle');
    this.burst(a.ctx, a.out, a.t, 0.09, 0.035, 'bandpass', 1100);
  }

  /** The voice of a whale far out: one long note that climbs and sinks away, with its own echo from the deep. */
  whale(x: number, y: number, z: number, pitch = 1, len = 3): void {
    const a = this.at(x, y, z, 0.9, 40, 420);
    if (!a) return;
    const { ctx, out, t } = a, f = 210 * pitch, lp = ctx.createBiquadFilter(), g = ctx.createGain(), echo = ctx.createDelay(1), back = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 900; echo.delayTime.value = 0.46; back.gain.value = 0.42;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + len * 0.3); g.gain.setValueAtTime(0.3, t + len * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    lp.connect(g); g.connect(out); g.connect(echo); echo.connect(back); back.connect(echo); back.connect(out);
    const voices = ([[1, 0.8, 'sine'], [2, 0.22, 'triangle'], [3.01, 0.08, 'sine']] as [number, number, OscillatorType][]).map(([mul, level, type]) => {
      const o = ctx.createOscillator(), v = ctx.createGain();
      o.type = type; v.gain.value = level;
      o.frequency.setValueAtTime(f * mul * 0.72, t); o.frequency.exponentialRampToValueAtTime(f * mul * 1.18, t + len * 0.42); o.frequency.exponentialRampToValueAtTime(f * mul * 0.62, t + len);
      o.connect(v); v.connect(lp); o.start(t); o.stop(t + len + 0.05);
      return o;
    });
    setTimeout(() => { for (const n of [...voices, lp, g, echo, back]) n.disconnect(); }, (len + 3.5) * 1000);
  }

  /** A small bronze bell (recorded): prizes, scores, a coin in the well. `pitch` tunes it, so a run of them makes a tune. */
  ding(x: number, y: number, z: number, pitch = 1, volume = 1): void {
    this.audio.playAt('windbell', x, y, z, 0.95 * volume, 6, 90, Math.max(0.4, 0.71 * pitch), undefined, true);
  }

  /** One tube of a metal wind chime (recorded), tuned by `pitch`. */
  tube(x: number, y: number, z: number, pitch = 1, volume = 1): void {
    this.audio.playAt('chime_tube', x, y, z, 1.1 * volume, 6, 90, 0.7 * pitch, undefined, true);
  }

  /** A hand drum, recorded: `tone` 0 is the deep middle of the skin, 1 the open edge, 2 a slap on the rim. */
  drum(x: number, y: number, z: number, tone: number, volume = 1, delay = 0): void {
    const hit = () => { this.onDrum?.(x, y, z, tone, volume); this.audio.playAt('drum', x, y, z, 0.85 * volume, 6, 140, 1, tone < 1 ? 0 : tone < 2 ? 1 : 2); };
    if (delay > 0) setTimeout(hit, delay * 1000); else hit();
  }

  /** Told of every stroke on a hand drum (the echo in the cave listens). */
  onDrum: ((x: number, y: number, z: number, tone: number, volume: number) => void) | null = null;
  /** The same stroke coming back off a wall: `dull` is the highest pitch, in Hz, that is left of it. */
  drumEcho(x: number, y: number, z: number, tone: number, volume: number, dull: number): void {
    const e = this.ear, d = this.far(x, y, z), side = ((x - e.x) * e.rx + (z - e.z) * e.rz) / (d || 1);
    this.audio.engine.play('drum', { volume: 0.6 * volume, rate: 0.97, pan: side * 0.8, lowpass: dull, variant: tone < 1 ? 0 : tone < 2 ? 1 : 2 });
  }

  /** Two hands: the flat smack of the palms and the little hollow of air between them. */
  clap(x: number, y: number, z: number, volume = 1, dull = 0): void {
    const a = this.at(x, y, z, 2.3 * volume, dull ? 40 : 5, dull ? 200 : 70);
    if (!a) return;
    let out: AudioNode = a.out;
    if (dull) { const f = a.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = dull; f.Q.value = 0.5; f.connect(a.out); out = f; }
    const p = 0.94 + Math.random() * 0.12;
    this.burst(a.ctx, out, a.t, 0.5, 0.018, 'bandpass', 2600 * p, 0.8);
    this.burst(a.ctx, out, a.t + 0.009, 1.1, 0.05, 'bandpass', 1250 * p, 1.4);
    this.burst(a.ctx, out, a.t + 0.012, 0.35, dull ? 0.22 : 0.11, 'bandpass', 900 * p, 0.7);
  }

  /** One stroke of a shaker: ice and juice thrown from one end to the other. */
  shake(x: number, y: number, z: number, volume = 1, delay = 0): void {
    const o = this.at(x, y, z, 0.34 * volume, 2.5, 34);
    if (!o) return;
    this.burst(o.ctx, o.out, o.t + delay, 0.5, 0.05, 'highpass', 5200, 0.8);
    this.burst(o.ctx, o.out, o.t + delay + 0.022, 0.34, 0.085, 'bandpass', 3100, 1.3);
    this.tone(o.ctx, o.out, o.t + delay + 0.012, 2350, 0.05, 0.05, 'triangle');
  }

  /** Something a little later, on the clock on the wall. */
  later(seconds: number, what: () => void): void { setTimeout(what, seconds * 1000); }

  /** A rocket leaving the ground: a rising whistle. */
  whistle(x: number, y: number, z: number, seconds: number): void {
    const a = this.at(x, y, z, 0.16, 10, 260);
    if (!a) return;
    this.burst(a.ctx, a.out, a.t, 0.5, seconds, 'bandpass', 900, 9, 3200);
    this.burst(a.ctx, a.out, a.t, 0.35, 0.25, 'highpass', 3000, 0.5);
  }

  /** A shell bursting high up (a recording): the thump arrives late when it is far away, then the crackle. */
  boom(x: number, y: number, z: number, size = 1, crackle = false): void {
    const late = Math.min(1.2, this.far(x, y, z) / 340) * 1000;
    setTimeout(() => this.audio.playAt('firework', x, y, z, Math.min(1, 0.9 * size), 60, 1400, size > 1.1 ? 0.88 : 1), late);
    if (crackle) setTimeout(() => this.audio.playAt('crackle', x, y, z, 0.6, 60, 1400), late + 350);
  }

  /** A ship's gun going off (a recording), heard across the bay. */
  cannon(x: number, y: number, z: number, volume = 1): void {
    setTimeout(() => this.audio.playAt('cannon', x, y, z, volume, 40, 1400), Math.min(1.2, this.far(x, y, z) / 340) * 1000);
  }

  /** The balloon's burner: a second of roaring gas (a recording of a gas flame). */
  roar(x: number, y: number, z: number, seconds = 1.1): void {
    this.audio.playAt('burner', x, y, z, 0.55, 8, 160, Math.min(1.3, Math.max(0.8, 1.25 / seconds)));
  }


  /** A third of a second of fish skin over embers: a thin hiss with fat popping in it. `heat` 0 to 1, more for a drop in the fire. */
  sizzle(x: number, y: number, z: number, heat: number): void {
    const s = this.at(x, y, z, 0.5, 2, 16);
    if (!s) return;
    const { ctx, out, t } = s;
    this.burst(ctx, out, t, 0.05 + 0.09 * heat, 0.5, 'bandpass', 5200 + Math.random() * 1500, 0.6, 4200);
    this.burst(ctx, out, t + 0.05, 0.02 + 0.03 * heat, 0.42, 'highpass', 8200, 0.5);
    for (let i = 0; i < 1 + heat * 4; i++) this.burst(ctx, out, t + Math.random() * 0.34, (0.06 + 0.2 * Math.random()) * heat, 0.012 + Math.random() * 0.02, 'bandpass', 1500 + Math.random() * 3800, 2.5);
  }

  /** Water slapping a paddle and running off it (recorded strokes). */
  swash(x: number, y: number, z: number, volume = 1): void {
    this.audio.playAt('paddle', x, y, z, 0.6 * volume, 6, 90);
  }

  /** A gull calling (the same recordings as the gulls along the shore). */
  gull(x: number, y: number, z: number, volume = 1): void {
    this.audio.playAt('gull', x, y, z, 0.16 * volume, 30, 260);
  }

  /** A frog: three or four short croaks, the throat opening a little on each. */
  croak(x: number, y: number, z: number, pitch = 1, volume = 1): void {
    const a = this.at(x, y, z, 0.13 * volume, 5, 60);
    if (!a) return;
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) for (let q = 0; q < 4; q++) {
      const t = a.t + i * 0.34 + q * 0.028;
      this.tone(a.ctx, a.out, t, (290 + q * 26) * pitch, 0.42 * (0.6 + q * 0.13), 0.05, 'triangle', (250 + q * 26) * pitch);
      this.tone(a.ctx, a.out, t, (860 + q * 60) * pitch, 0.12, 0.035, 'sine');
    }
  }

  /** Wood on wood, a creak (recorded): a door, a swing, an oar in its rowlock. A low `pitch` is a big timber, a high one a small squeak. */
  creak(x: number, y: number, z: number, pitch = 1, volume = 1): void {
    this.audio.playAt('creak', x, y, z, 0.4 * volume, 3, 40, Math.min(1.8, Math.max(0.5, pitch ** 0.6)));
  }

  /** Wood knocking on wood (recorded): a ring on its peg, a pulley, beads on a frame. */
  clack(x: number, y: number, z: number, pitch = 1, volume = 1): void {
    this.audio.playAt('clack', x, y, z, 0.45 * volume, 3, 50, Math.min(1.8, Math.max(0.6, pitch ** 0.6)));
  }

  /** A run of notes played by one instrument case (a radio): each `at` seconds from now; `f` 0 is a tick of a shaker. */
  phrase(x: number, y: number, z: number, notes: Note[], volume = 1): void {
    const a = this.at(x, y, z, 0.3 * volume, 4, 55);
    if (!a) return;
    for (const n of notes) {
      if (n.f <= 0) this.burst(a.ctx, a.out, a.t + n.at, n.v, n.d, 'highpass', 6500, 0.6);
      else this.tone(a.ctx, a.out, a.t + n.at, n.f, n.v, n.d, n.wave ?? 'triangle', n.glide ?? 0, n.soft ? 0.05 : 0.004);
    }
  }

  /** A lifeguard's pea whistle: one short blast and a long one, fluttering. */
  pea(x: number, y: number, z: number): void {
    const a = this.at(x, y, z, 0.22, 12, 220);
    if (!a) return;
    for (const [from, len] of [[0, 0.16], [0.26, 0.62]]) for (let t = 0; t < len; t += 0.034) {
      this.tone(a.ctx, a.out, a.t + from + t, 2850 + (Math.round(t / 0.034) % 2) * 190, 0.4, 0.05, 'square');
      this.burst(a.ctx, a.out, a.t + from + t, 0.12, 0.04, 'bandpass', 3000, 5);
    }
  }

  /** Half a second of a shower falling on wet pebbles. */
  patter(x: number, y: number, z: number): void {
    const a = this.at(x, y, z, 0.2, 3, 32);
    if (!a) return;
    this.burst(a.ctx, a.out, a.t, 0.35, 0.75, 'bandpass', 3400 + Math.random() * 500, 0.5);
    for (let i = 0; i < 5; i++) this.burst(a.ctx, a.out, a.t + Math.random() * 0.5, 0.22, 0.03, 'bandpass', 1200 + Math.random() * 1600, 4);
  }

  /** Springs giving and pushing back. */
  spring(x: number, y: number, z: number, force = 1): void {
    const a = this.at(x, y, z, 0.35, 4, 45);
    if (!a) return;
    this.tone(a.ctx, a.out, a.t, 95 + 25 * force, 0.6 * Math.min(1, 0.4 + force * 0.5), 0.32, 'sine', 190 + 60 * force, 0.01);
    this.tone(a.ctx, a.out, a.t + 0.05, 420, 0.06, 0.25, 'triangle', 610);
    this.burst(a.ctx, a.out, a.t, 0.16, 0.12, 'lowpass', 700);
  }
}

export interface Note { at: number; f: number; v: number; d: number; wave?: OscillatorType; glide?: number; soft?: boolean }
