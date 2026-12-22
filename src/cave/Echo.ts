import type { Player } from '../player/Player';
import type { Synth } from '../game/play/Synth';
import type { Cave } from './Cave';

/** A clap, or a stroke on a hand drum (its tone as in Synth.drum). */
interface Stroke { clap: boolean; tone: number; volume: number }
interface Return extends Stroke { due: number; x: number; y: number; z: number; dull: number; last: boolean }
/** What the echo needs besides the cave: somewhere to remember, and the music turned down while it is being listened to. */
export interface EchoHost { get: (name: string) => number; add: (name: string) => void; hush: (depth: number, hold: number) => void }

/** The rhythms the cave calls: seconds from the first stroke. The first one is what somebody hears the first time. */
const CALLS = [[0, 0.7, 1.05, 1.4], [0, 0.4, 0.8, 1.6], [0, 0.7, 1.4, 1.75, 2.1], [0, 0.35, 0.7, 1.4, 1.75]];
/** How long it waits for an answer, how long a pause ends one, how many times it calls. */
const PATIENCE = 8, PAUSE = 2.2, TIMES = 3;
/** How far off each stroke may be, as a part of the whole; and the whole may be this much faster or slower. */
const LOOSE = 0.13, FASTEST = 0.5, SLOWEST = 2;
/** After it has been answered once the cave only calls now and then. */
const SELDOM = 0.35, REST = 240;
/** Seconds between a hand on the way and the sound of it. */
const CLAP = { first: 0.13, every: 0.38 };

/**
 * The echo of 回声洞. A clap or a drum comes back from the walls round about, later and softer from each. In 回声大厅 the
 * cave then sometimes calls a rhythm of its own out of the dark; whoever claps or drums it back wakes the crystals.
 */
export class Echo {
  private returns: Return[] = [];
  private time = 0;
  private claps = 0; private clapAt = -1;
  private mine: number[] = [];           // when the player's strokes of this answer fell
  private like: Stroke = { clap: true, tone: 0, volume: 1 };
  private heard = -1;                    // when the last stroke of the player's fell, until the cave has made up its mind
  private call: { beat: number[]; pace: number; next: number; t: number; times: number } | null = null;
  private waits = -1;                    // since when it has been listening for the answer
  private lastWake = -1e9;
  private wakeIn = 0;
  private readonly hall: { x: number; y: number; z: number; r: number };
  private from = { x: 0, y: 0, z: 0 };

  constructor(private cave: Cave, private player: Player, private synth: Synth, private host: EchoHost) {
    this.hall = cave.plan.places.find((p) => p.id === 'hall')!;
    synth.onDrum = (x, y, z, tone, volume) => this.stroke(x, y, z, { clap: false, tone, volume });
    // each crystal has its own note: up a five-note scale and down again as the light runs on
    const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
    cave.sleepers.onLit = (x, y, z, n) => { const k = n % 18, step = scale[k < 10 ? k : 18 - k]; synth.ding(x, y, z, 0.5 * 2 ** (step / 12), 1.1); };
    cave.sleepers.onArrive = (x, y, z) => { host.hush(0.3, 7); [0, 7, 12, 16, 19, 24].forEach((step, i) => synth.later(i * 0.34, () => synth.ding(x + Math.cos(i * 2.4) * 6, y, z + Math.sin(i * 2.4) * 6, 0.375 * 2 ** (step / 12), 1.7))); synth.hum(x, y, z, 1, 0.8); };
  }

  private get inHall(): boolean {
    const p = this.player.pos, h = this.hall;
    return this.cave.under.active && Math.hypot(p.x - h.x, p.z - h.z) < h.r + 3 && Math.abs(p.y - h.y) < 14;
  }

  /** While the cave is listening, a clap is on the E key: one press, one clap. */
  offer(offer: (text: string, act: () => void) => void): void {
    if (this.waits < 0 || this.call || !this.inHall || this.player.state !== 'ground' || this.player.sliding) return;
    offer('拍手', () => { this.player.gesture('e_clap', 0.22); this.clap(); });
  }

  private clap(): void {
    const p = this.player.pos;
    this.synth.clap(p.x, p.y + 1.2, p.z, 1);
    this.stroke(p.x, p.y + 1.2, p.z, { clap: true, tone: 0, volume: 1 });
  }

  /** The player has made a sound. */
  private stroke(x: number, y: number, z: number, s: Stroke): void {
    if (!this.cave.under.active || Math.hypot(x - this.player.pos.x, z - this.player.pos.z) > 3) return;
    this.like = s;
    const listening = this.waits >= 0;
    this.throwBack(x, y, z, s, listening);
    if (listening) {
      this.mine.push(this.time);
      if (this.answered()) { this.waits = -1; this.call = null; this.mine.length = 0; this.heard = -1; this.lastWake = this.time; this.wakeIn = 0.9; }
    } else if (!this.call) this.heard = this.time;
  }

  /** Off every wall that is far enough away to be heard apart from the sound itself, and once more out of the passages. */
  private throwBack(x: number, y: number, z: number, s: Stroke, softly: boolean): void {
    // listened for from above the sound: drums are solid, and a ray that begins inside them gets nowhere
    const F = this.cave.field, from = y + 1, walls: { d: number; x: number; y: number; z: number }[] = [];
    for (let i = 0; i < 8; i++) {
      const a = i * 0.7854 + 0.3, up = i % 2 ? 0.35 : 0.08, l = Math.hypot(1, up), dx = Math.cos(a) / l, dy = up / l, dz = Math.sin(a) / l, d = F.ray(x, from, z, dx, dy, dz, 45, 0.05);
      if (d > 4) walls.push({ d, x: x + dx * d, y: from + dy * d, z: z + dz * d });
    }
    walls.sort((a, b) => a.d - b.d);
    // two that come back almost together are heard as one
    const apart = walls.filter((w, i) => i === 0 || w.d - walls[i - 1].d > 1.2).slice(0, softly ? 1 : 5), big = this.inHall ? 1 : 0.7;
    apart.forEach((w, i) => this.returns.push({ ...s, x: w.x, y: w.y, z: w.z, due: this.time + 0.24 + w.d * 0.042 + i * 0.1, volume: s.volume * big * (softly ? 0.3 : 0.62 * 0.74 ** i), dull: 5200 * 0.72 ** i, last: false }));
    const far = apart[apart.length - 1];
    if (far && !softly) for (const [more, v] of [[0.55, 0.2], [1.25, 0.11]]) this.returns.push({ ...s, x: x * 2 - far.x, y: far.y, z: z * 2 - far.z, due: this.time + 0.4 + far.d * 0.045 + apart.length * 0.1 + more, volume: s.volume * big * v, dull: 950, last: true });
    if (this.returns.length > 90) this.returns.splice(0, this.returns.length - 90);
  }

  private sound(s: Stroke, x: number, y: number, z: number, dull: number): void {
    if (s.clap) this.synth.clap(x, y, z, s.volume, dull); else this.synth.drumEcho(x, y, z, s.tone, s.volume, dull);
  }

  /** Whether the player's last strokes have the rhythm of the call, whatever their speed. */
  private answered(): boolean {
    const beat = this.beat, m = this.mine, n = beat.length;
    if (m.length < n) return false;
    const t0 = m[m.length - n], whole = m[m.length - 1] - t0, want = beat[n - 1] * this.pace;
    if (whole < want * FASTEST || whole > want * SLOWEST) return false;
    return beat.every((b, i) => Math.abs((m[m.length - n + i] - t0) / whole - b / beat[n - 1]) < LOOSE);
  }
  private beat = CALLS[0]; private pace = 1; private times = 0;

  private begin(slower: number): void {
    this.pace *= slower; this.times++; this.waits = -1; this.mine.length = 0;
    this.call = { beat: this.beat, pace: this.pace, next: 0, t: -0.2, times: this.times };
    this.host.hush(0.3, this.beat[this.beat.length - 1] * this.pace + PATIENCE);
  }

  update(dt: number): void {
    this.time += dt;
    if (this.wakeIn > 0 && (this.wakeIn -= dt) <= 0) { this.host.hush(0.25, 9); this.host.add('cave.answered'); this.cave.sleepers.wake(); }
    // the hands of whoever claps on the action wheel meet eight times
    if (this.player.posing === 'e_clap') {
      this.clapAt = this.clapAt < 0 ? 0 : this.clapAt + dt;
      if (this.claps < 8 && this.clapAt >= CLAP.first + this.claps * CLAP.every) { this.claps++; this.clap(); }
    } else { this.clapAt = -1; this.claps = 0; }

    for (let i = this.returns.length - 1; i >= 0; i--) if (this.returns[i].due <= this.time) { const r = this.returns.splice(i, 1)[0]; this.sound(r, r.x, r.y, r.z, r.dull); }

    if (!this.inHall) { this.call = null; this.waits = -1; this.heard = -1; this.mine.length = 0; return; }

    // when everything has died away, the cave makes up its mind
    if (this.heard >= 0 && !this.returns.length && this.time - this.heard > 2.4) {
      this.heard = -1;
      const before = this.host.get('cave.answered');
      if (!this.cave.sleepers.awake && (before < 1 || (this.time - this.lastWake > REST && Math.random() < SELDOM))) {
        this.beat = CALLS[before % CALLS.length]; this.pace = 1.1; this.times = 0;
        // from the far side of the hall, out of the dark
        const p = this.player.pos, h = this.hall, a = Math.atan2(h.z - p.z, h.x - p.x) + (Math.random() - 0.5) * 0.8, d = this.cave.field.ray(p.x, p.y + 1.8, p.z, Math.cos(a), 0.12, Math.sin(a), 40, 0.05);
        this.from = { x: p.x + Math.cos(a) * d, y: p.y + 2 + 0.12 * d, z: p.z + Math.sin(a) * d };
        this.begin(1);
      }
    }
    const c = this.call;
    if (c) {
      c.t += dt;
      while (c.next < c.beat.length && c.t >= c.beat[c.next] * c.pace) {
        const f = this.from, s = { ...this.like, tone: c.next === 0 ? 0 : 1, volume: 0.85 };
        this.sound(s, f.x, f.y, f.z, 2600); this.returns.push({ ...s, x: f.x * 0.4 + this.hall.x * 0.6, y: f.y + 4, z: f.z * 0.4 + this.hall.z * 0.6, due: this.time + 0.16, volume: 0.2, dull: 1200, last: false });
        c.next++;
      }
      if (c.next >= c.beat.length) { this.call = null; this.waits = 0; }
    } else if (this.waits >= 0) {
      this.waits += dt;
      const m = this.mine, silent = m.length ? this.time - m[m.length - 1] : this.waits;
      if (silent > (m.length ? PAUSE : PATIENCE)) { if (this.times < TIMES) this.begin(1.12); else { this.waits = -1; m.length = 0; } }
    }
  }
}
