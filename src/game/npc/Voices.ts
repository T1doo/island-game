import type { AudioSystem } from '../../audio';

/**
 * The voices of the islanders. Every written line has been spoken once by a speech model, in a voice made up for each person
 * (tools/voices), and lies in public/audio/voice as one small file per line; `index.json` there says which lines exist and
 * how long they take. A file is fetched when somebody near the player is about to say it.
 *
 * Only one islander speaks at a time (whoever starts takes the word), and out of earshot a few steps away.
 */

/** What is said aloud of a line: no gesture marks, and nothing in （brackets）, which is only written. */
export const spoken = (line: string): string => line.replace(/\[[^\]]\]/g, '').replace(/（[^）]*）/g, '').trim();
/** The name of the file for a line (tools/voices/lines.ts gives them out). */
export function keyOf(line: string): string {
  let h = 0x811c9dc5;
  for (const c of spoken(line)) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193) >>> 0;
  return h.toString(36);
}

type Place = () => { x: number; y: number; z: number };
interface Speech { who: string; key: string; at: Place; volume: number; duck: number; left: number; node: AudioBufferSourceNode | null; asked: number }
interface Clip { buffer: AudioBuffer | null; done: Promise<void>; used: number }

const BASE = `${import.meta.env.BASE_URL}audio/voice/`;
/** Full volume within CLOSE metres, silent from FAR. */
const CLOSE = 2.6, FAR = 14;
/** How long a line may keep a listener waiting for its file; later than this it is only read. */
const PATIENCE = 1.2;

export class Voices {
  private ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
  private now: Speech | null = null;
  private out: { in: GainNode; dull: BiquadFilterNode; pan: StereoPannerNode | null; bus: AudioNode } | null = null;
  /** seconds of every line there is a recording of, by person and key */
  private index: Record<string, Record<string, number>> = {};
  private clips = new Map<string, Clip>();
  private clock = 0;

  /** `keep`: how many decoded lines stay in memory. */
  constructor(private audio: AudioSystem, private keep = 48) {
    void fetch(`${BASE}index.json`).then((r) => (r.ok ? r.json() : {})).then((x) => { this.index = x; }).catch(() => { /* then they are only read */ });
  }

  listen(x: number, y: number, z: number, camYaw: number): void { const e = this.ear; e.x = x; e.y = y; e.z = z; e.rx = Math.cos(camYaw); e.rz = -Math.sin(camYaw); }

  /** How long somebody takes to say this, or 0 if it was never recorded. */
  seconds(who: string, line: string): number { return this.index[who]?.[keyOf(line)] ?? 0; }

  /** Have these lines at hand soon. */
  prepare(who: string, line: string): void { if (this.seconds(who, line)) this.fetch(who, keyOf(line)); }
  /** Is a line there (or not to be had), so that it can start at once? */
  atHand(who: string, line: string): boolean { return !this.seconds(who, line) || !this.audio.engine.ctx || !!this.fetch(who, keyOf(line))?.buffer; }

  /** Say a line from wherever `at` is at the time. Takes the word from whoever has it. `volume` 1 is talking to somebody. Returns its length in seconds, 0 if there is no recording. */
  say(who: string, line: string, at: Place, volume = 1, duck = 0.6): number {
    this.hush();
    const left = this.seconds(who, line);
    if (left) { this.now = { who, key: keyOf(line), at, volume, duck, left, node: null, asked: 0 }; this.begin(this.now); }
    return left;
  }
  hush(): void {
    const s = this.now, ctx = this.audio.engine.ctx;
    this.now = null;
    if (!s?.node || !ctx || !this.out) return;
    // let go within a blink rather than with a click
    this.out.in.gain.cancelScheduledValues(ctx.currentTime); this.out.in.gain.setTargetAtTime(0, ctx.currentTime, 0.012);
    s.node.stop(ctx.currentTime + 0.07);
    this.out = null;                 // the next one gets a way out of their own
  }
  /** Who is speaking, if anybody. */
  get speaker(): string | null { return this.now?.who ?? null; }
  /** Has somebody the word whose file has not come yet? */
  waits(who: string): boolean { return this.now?.who === who && !this.now.node && this.now.asked > 0 && this.now.asked < PATIENCE; }

  update(dt: number): void {
    this.clock += dt;
    const s = this.now;
    if (!s) return;
    if (!s.node && this.audio.engine.ctx?.state === 'running') {
      s.asked += dt;
      if (s.asked < PATIENCE) { this.begin(s); if (!s.node) return; }         // on its way: their time has not begun yet
    }
    if (s.node) { const near = this.route(s.at(), s.volume); if (near > 0) this.audio.duck(1 - (1 - s.duck) * near, 0.9); }
    if ((s.left -= dt) <= 0) this.now = null;
  }

  private begin(s: Speech): void {
    const engine = this.audio.engine, ctx = engine.ctx, buffer = this.fetch(s.who, s.key)?.buffer;
    if (!ctx || ctx.state !== 'running' || !buffer) return;
    const near = this.route(s.at(), s.volume, true);
    if (!this.out) return;
    const node = ctx.createBufferSource(), way = this.out.in;
    node.buffer = buffer;
    node.connect(way);
    const nodes = this.out;
    node.onended = () => { node.disconnect(); if (this.out !== nodes) { nodes.in.disconnect(); nodes.dull.disconnect(); nodes.pan?.disconnect(); } };
    node.start();
    s.node = node;
    if (near > 0) this.audio.duck(1 - (1 - s.duck) * near, 0.9);
  }

  private fetch(who: string, key: string): Clip | null {
    const ctx = this.audio.engine.ctx, name = `${who}/${key}`;
    let c = this.clips.get(name);
    if (!c) {
      if (!ctx) return null;
      const made: Clip = c = { buffer: null, used: this.clock, done: Promise.resolve() };
      made.done = fetch(`${BASE}${name}.mp3`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((d) => ctx.decodeAudioData(d)).then((b) => { made.buffer = b; }).catch(() => { this.clips.delete(name); });
      this.clips.set(name, made);
      if (this.clips.size > this.keep) {
        let old = '', t = Infinity;
        for (const [k, x] of this.clips) if (x.buffer && x.used < t) { t = x.used; old = k; }
        this.clips.delete(old);
      }
    }
    c.used = this.clock;
    return c;
  }

  /** The way out for the one who speaks, moved along with them. Returns how near they are, 1 to 0. */
  private route(p: { x: number; y: number; z: number }, volume: number, fresh = false): number {
    const engine = this.audio.engine, ctx = engine.ctx, bus = engine.output('voice');
    if (!ctx || !bus) return 0;
    const e = this.ear, d = Math.hypot(p.x - e.x, p.y - e.y, p.z - e.z);
    if (!this.out || this.out.bus !== bus) {
      const gain = ctx.createGain(), dull = ctx.createBiquadFilter(), pan = engine.makePanner(0);
      dull.type = 'lowpass'; dull.Q.value = 0.3;
      gain.connect(dull); if (pan) { dull.connect(pan); pan.connect(bus); } else dull.connect(bus);
      this.out = { in: gain, dull, pan, bus };
    }
    const near = d >= FAR ? 0 : (CLOSE / (CLOSE + Math.max(0, d - CLOSE))) * Math.min(1, (FAR - d) / (FAR * 0.4)), t = ctx.currentTime, o = this.out;
    const cut = 15000 * (3200 / 15000) ** Math.min(1, d / FAR), side = (((p.x - e.x) * e.rx + (p.z - e.z) * e.rz) / (Math.hypot(p.x - e.x, p.z - e.z) || 1)) * Math.min(1, d / 6) * 0.6;
    if (fresh) { o.in.gain.value = volume * near * LOUD; o.dull.frequency.value = cut; if (o.pan) o.pan.pan.value = side; }
    else { o.in.gain.setTargetAtTime(volume * near * LOUD, t, 0.05); o.dull.frequency.setTargetAtTime(cut, t, 0.05); o.pan?.pan.setTargetAtTime(side, t, 0.05); }
    return near;
  }
}
/** The files are evened out to the same loudness; this sets them against everything else. */
const LOUD = 0.9;
