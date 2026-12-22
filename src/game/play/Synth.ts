import type { AudioSystem } from '../../audio';

/**
 * The sounds of the playthings. The tuned ones are made on the spot from a handful of oscillators and noise bursts
 * (the bell, the chimes, the fog horn, the humming statues, the radio, whistles), placed in the world like the other
 * one-shots (quieter and duller with distance, panned by direction). The ones a recording does better are recordings
 * (tools/audio/build_audio.py): drums, fireworks, the cannon, the burner, creaking wood, paddles, gulls, wood on wood.
 */
export class Synth {
  private noiseBuf: AudioBuffer | null = null;
  /** where the listener is and which way is right: set once a frame */
  private ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };

  constructor(private audio: AudioSystem) {}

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

  /** how far a place is from the listener, in metres */
  protected far(x: number, y: number, z: number): number { return Math.hypot(x - this.ear.x, y - this.ear.y, z - this.ear.z); }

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

  /** A chord across the four nylon strings of a ukulele, a string at a time; `up` strums from the high side. */
  strum(x: number, y: number, z: number, chord: readonly number[], volume = 1, up = false): void {
    const a = this.at(x, y, z, volume, 4, 38);
    if (!a) return;
    chord.forEach((_, i) => {
      const f = chord[up ? chord.length - 1 - i : i], t = a.t + i * (up ? 0.011 : 0.018);
      this.tone(a.ctx, a.out, t, f, 0.12, 0.85, 'triangle', 0, 0.003);
      this.tone(a.ctx, a.out, t, f * 2.003, 0.035, 0.4, 'sine', 0, 0.002);
      this.burst(a.ctx, a.out, t, 0.018, 0.02, 'highpass', 2600);
    });
  }

  /** A big bronze bell: a deep hum under a cluster of partials that are not quite in tune, ringing for seconds. */
  bell(x: number, y: number, z: number, pitch = 1, volume = 1): void {
    const a = this.at(x, y, z, 0.5 * volume, 14, 520);
    if (!a) return;
    const f = 110 * pitch;
    for (const [mul, level, decay] of [[0.5, 0.5, 7.5], [1, 0.9, 6.5], [1.19, 0.5, 5.0], [1.5, 0.35, 4.2], [2.0, 0.5, 3.6], [2.51, 0.22, 2.4], [3.0, 0.16, 1.8], [4.2, 0.1, 1.1]]) {
      this.tone(a.ctx, a.out, a.t, f * mul, level * 0.34, decay, 'sine');
      this.tone(a.ctx, a.out, a.t, f * mul * 1.006, level * 0.2, decay * 0.9, 'sine');       // the slow beating of a real bell
    }
    this.burst(a.ctx, a.out, a.t, 0.5, 0.09, 'bandpass', 700, 0.8);                        // the knock of the log
  }

  /** A bronze gong: the soft thud of the mallet, then a low hum with a shimmer that swells after the stroke and dies away slowly. */
  gong(x: number, y: number, z: number, volume = 1): void {
    const a = this.at(x, y, z, 0.5 * volume, 12, 380);
    if (!a) return;
    for (const [f, level, decay] of [[92, 0.9, 6.5], [93.1, 0.5, 6], [139, 0.45, 5], [187, 0.4, 4.4], [248, 0.3, 3.6], [331, 0.2, 2.8]]) this.tone(a.ctx, a.out, a.t, f, level * 0.34, decay, 'sine');
    for (const [f, level, late] of [[437, 0.13, 0.09], [563, 0.1, 0.13], [712, 0.075, 0.18], [951, 0.05, 0.22]]) this.tone(a.ctx, a.out, a.t + late, f, level * 0.34, 2.6, 'sine');
    this.burst(a.ctx, a.out, a.t, 0.4, 0.12, 'lowpass', 420, 0.7);
  }

  /** A bowstring let go. */
  twang(x: number, y: number, z: number, volume = 1): void {
    const a = this.at(x, y, z, 0.42 * volume, 4, 45);
    if (!a) return;
    this.tone(a.ctx, a.out, a.t, 164, 0.5, 0.22, 'triangle', 118); this.tone(a.ctx, a.out, a.t, 331, 0.16, 0.1, 'triangle', 240);
    this.burst(a.ctx, a.out, a.t, 0.5, 0.05, 'bandpass', 1500, 0.8);
  }

  /** An arrow going into straw. */
  thunk(x: number, y: number, z: number, volume = 1): void {
    const a = this.at(x, y, z, 0.6 * volume, 9, 90);
    if (!a) return;
    this.tone(a.ctx, a.out, a.t, 150, 0.7, 0.1, 'sine', 70);
    this.burst(a.ctx, a.out, a.t, 0.8, 0.07, 'lowpass', 900, 0.8);
  }

  /** The fog horn: three long low blasts, two reeds a little apart, heard over half the island. */
  horn(x: number, y: number, z: number): void {
    const a = this.at(x, y, z, 0.42, 22, 900);
    if (!a) return;
    const { ctx, out } = a;
    for (let k = 0; k < 3; k++) {
      const t = a.t + 0.35 + k * 1.45, len = k === 2 ? 1.9 : 1.05, lp = ctx.createBiquadFilter(), g = ctx.createGain();
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(180, t); lp.frequency.linearRampToValueAtTime(620, t + 0.18); lp.frequency.linearRampToValueAtTime(260, t + len);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.12); g.gain.setValueAtTime(0.5, t + len - 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      lp.connect(g); g.connect(out);
      const reeds = [73.4, 74.1, 110.3].map((f) => {
        const o = ctx.createOscillator();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.96, t); o.frequency.linearRampToValueAtTime(f, t + 0.15);
        o.connect(lp); o.start(t); o.stop(t + len + 0.05);
        return o;
      });
      reeds[0].onended = () => { for (const o of reeds) o.disconnect(); lp.disconnect(); g.disconnect(); };
    }
  }

  /** A statue humming: a low voice with its mouth closed, swelling and dying away over four seconds. */
  hum(x: number, y: number, z: number, pitch = 1, volume = 1): void {
    const a = this.at(x, y, z, 0.5 * volume, 10, 260);
    if (!a) return;
    const { ctx, out, t } = a, f = 98 * pitch, len = 4.2, lp = ctx.createBiquadFilter(), g = ctx.createGain(), sway = ctx.createOscillator(), depth = ctx.createGain();
    lp.type = 'lowpass'; lp.Q.value = 2.5; lp.frequency.setValueAtTime(240, t); lp.frequency.linearRampToValueAtTime(620, t + 1.3); lp.frequency.linearRampToValueAtTime(260, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.34, t + 0.7); g.gain.setValueAtTime(0.34, t + 1.9); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    sway.frequency.value = 4.6; depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(f * 0.012, t + 1.6);
    sway.connect(depth); lp.connect(g); g.connect(out);
    const voices = ([[1, 'sawtooth'], [1.004, 'sawtooth'], [0.5, 'triangle'], [1.5, 'sine']] as [number, OscillatorType][]).map(([mul, type]) => {
      const o = ctx.createOscillator();
      o.type = type; o.frequency.setValueAtTime(f * mul * 0.97, t); o.frequency.linearRampToValueAtTime(f * mul, t + 0.5);
      depth.connect(o.frequency); o.connect(lp); o.start(t); o.stop(t + len + 0.05);
      return o;
    });
    sway.start(t); sway.stop(t + len + 0.05);
    voices[0].onended = () => { for (const o of voices) o.disconnect(); sway.disconnect(); depth.disconnect(); lp.disconnect(); g.disconnect(); };
  }

  /** A small bell or wind chime. */
  ding(x: number, y: number, z: number, pitch = 1, volume = 1): void {
    const a = this.at(x, y, z, 0.3 * volume, 5, 90);
    if (!a) return;
    const f = 880 * pitch;
    for (const [mul, level, decay] of [[1, 0.6, 1.8], [2.76, 0.3, 1.0], [5.4, 0.16, 0.5]]) this.tone(a.ctx, a.out, a.t, f * mul, level * 0.4, decay);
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
    const a = this.at(x, y, z, 0.55 * volume, dull ? 40 : 5, dull ? 200 : 70);
    if (!a) return;
    let out: AudioNode = a.out;
    if (dull) { const f = a.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = dull; f.Q.value = 0.5; f.connect(a.out); out = f; }
    const p = 0.94 + Math.random() * 0.12;
    this.burst(a.ctx, out, a.t, 0.5, 0.018, 'bandpass', 2600 * p, 0.8);
    this.burst(a.ctx, out, a.t + 0.009, 1.1, 0.05, 'bandpass', 1250 * p, 1.4);
    this.burst(a.ctx, out, a.t + 0.012, 0.35, dull ? 0.22 : 0.11, 'bandpass', 900 * p, 0.7);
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
