import * as THREE from 'three';
import type { Character } from '../../player/Character';
import { BASE, bring, FOUR, from, way, type Finger, type Way } from './grip';
import type { Sampler, Sounding } from './sampler';
import type { Tune } from './tunes';

export interface Breath { t: number; until: number; key: number; v: number; /** without a new stroke of the tongue */ tied: boolean }
export interface Air { name: string; by: string; notes: Breath[]; length: number }
/** The finger holes of a flute from the mouth on, and its radius; or the holes of a harmonica from low to high. */
export type PipePlan = { holes: number[]; r: number; low: number; high: number } | { holes: number[]; wide: number; deep: number };

/** A melody for the breath: notes of one phrase hang together, and there is time to breathe in between. */
export function blown(tune: Tune, by: number): Air {
  const notes: Breath[] = [], m = tune.melody, beat = tune.beat;
  let since = 0;
  m.forEach((n, i) => {
    const t = n.at * beat, long = n.len * beat, next = m[i + 1], turn = !next || (long > 0.75 && t + long - since > 3) || t + long - since > 7;
    notes.push({ t, until: t + long - (turn ? Math.min(0.26, long * 0.35) : 0), key: n.key + by, v: 0.74 + 0.1 * Math.min(1, long), tied: i > 0 && long < 0.3 && t - notes[i - 1].until < 0.02 && m[i - 1].key !== n.key });
    if (turn) since = t + long;
  });
  return { name: tune.name, by: tune.by, notes, length: tune.length * beat + 1 };
}

/** How many of the six holes are closed, from the mouth on, for the steps above the lowest note; a half: the last finger only half on it. */
const CLOSED = [6, 5.5, 5, 4.5, 4, 3, 2.5, 2, 1.5, 1, 0.5, 0.25];
const LOWEST = 69;
/** The harmonica in C: what each of its ten holes gives blown and drawn. */
const BLOW = [60, 64, 67, 72, 76, 79, 84, 88, 91, 96], DRAW = [62, 67, 71, 74, 77, 81, 83, 86, 89, 93];

const FLUTE: { left: Way; right: Way } = { left: way(0.62, 0.34, 0.70, 0.1, -1, 0.25, 1), right: way(-0.66, 0.30, 0.68, 0.1, -1, 0.3, -1) };
const HARP: { left: Way; right: Way } = { left: way(0.90, 0.22, -0.32, -0.1, 0.86, 0.50, 1), right: way(-0.62, 0.74, -0.22, 0.72, 0.66, 0.1, -1) };
const H = new THREE.Vector3(), W = new THREE.Vector3(), A = new THREE.Vector3(), F = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3(), AXIS = new THREE.Vector3();

/** What is blown into: the flute with its fingers on the holes, the harmonica that slides along the lips between two cupped hands. */
export class Wind {
  private air: Air | null = null;
  private notes: Breath[] = [];
  private next = 0;
  private t = 0;
  private sound: Sounding | null = null;
  private down: Breath | null = null;
  private lifted = FOUR.concat(FOUR).map(() => 0);
  private fan = 0;
  private fresh = true;
  /** where the harmonica is along the lips (metres from its middle) */
  slide = 0;
  /** 0 to 1: how hard the breath goes */
  breath = 0;

  constructor(readonly plan: PipePlan, private sampler: Sampler) {}
  private get flute(): boolean { return 'r' in this.plan; }

  get playing(): Air | null { return this.air; }
  get time(): number { return this.t; }
  begin(air: Air): void { this.sampler.hush(); this.sound = null; this.down = null; this.air = air; this.notes = air.notes; this.next = 0; this.t = -1.2; }
  free(): void { this.sound?.stop(0.05); this.sound = null; this.air = null; this.notes = []; this.next = 0; this.t = 0; this.down = null; }
  rest(): void { this.free(); this.fresh = true; this.slide = 0; this.breath = 0; }

  can(key: number): boolean { return this.flute ? key >= LOWEST && key <= 93 : BLOW.includes(key) || DRAW.includes(key); }
  note(key: number): void {
    const tied = !!this.down, last = this.notes[this.notes.length - 1];
    if (last) last.until = Math.min(last.until, this.t);
    if (this.notes.length > 40) this.notes.splice(0, 30);
    this.down = { t: this.t, until: Infinity, key, v: 0.8, tied };
    this.notes.push(this.down); this.speak(this.down, 0);
  }
  lift(key: number): void { if (this.down?.key !== key) return; this.down.until = this.t; this.down = null; this.sound?.stop(0.05); this.sound = null; }
  private speak(n: Breath, delay: number): void { this.sound?.stop(n.tied ? 0.022 : 0.03, delay); this.sound = this.sampler.play(n.key, n.v * (0.94 + Math.random() * 0.1), { delay, tremble: 0.5 }); }

  run(dt: number): boolean {
    this.t += dt;
    if (this.air) {
      while (this.next < this.notes.length && this.notes[this.next].t <= this.t + 0.1) { const n = this.notes[this.next++]; this.speak(n, Math.max(0, n.t - this.t)); }
      const last = this.notes[this.next - 1], after = this.notes[this.next];
      if (last && this.sound && last.until <= this.t + 0.01 && (!after || after.t > last.until + 0.04)) { this.sound.stop(0.05); this.sound = null; }
      if (this.t > this.air.length) { this.air = null; this.notes = []; this.next = 0; return false; }
    }
    const n = this.current(this.t), on = n && n.until > this.t ? 1 : 0;
    this.breath += (on - this.breath) * (1 - Math.exp(-dt * 14));
    return !!this.air;
  }
  private current(t: number): Breath | undefined { let k = this.notes.length; while (k > 0 && this.notes[k - 1].t > t) k--; return this.notes[k - 1] ?? this.notes[0]; }

  /** Before `hands`: where along the lips the harmonica has to be for the note that comes. */
  seek(dt: number): void {
    if (this.flute) return;
    const n = this.current(this.t + 0.07), key = n?.key ?? 76, all = [...BLOW.map((k, i) => ({ k, i })), ...DRAW.map((k, i) => ({ k, i }))];
    const here = all.reduce((a, b) => (Math.abs(b.k - key) + Math.abs(this.plan.holes[b.i] - this.slide) * 9 < Math.abs(a.k - key) + Math.abs(this.plan.holes[a.i] - this.slide) * 9 ? b : a));
    this.slide += (this.plan.holes[here.i] - this.slide) * (this.fresh ? 1 : 1 - Math.exp(-dt * 24));
  }

  hands(dt: number, body: Character, at: THREE.Matrix4, weight: number, size: number): void {
    if ('r' in this.plan) this.fluteHands(dt, body, at, weight, size, this.plan.holes, this.plan.r); else this.harpHands(dt, body, at, weight, size, this.plan.wide, this.plan.deep);
    this.fresh = false;
  }

  private fluteHands(dt: number, body: Character, at: THREE.Matrix4, weight: number, size: number, holes: number[], r: number): void {
    const n = this.current(this.t + 0.02), step = n ? (n.key - LOWEST + 24) % 12 : 5, closed = n ? CLOSED[step] : 3;
    const lay = (side: 'L' | 'R', w: Way, first: number, bend: [number, number, number]) => {
      // the three middle fingertips over their holes, each from its own knuckle; the hand where that suits all three
      H.set(0, 0, 0);
      for (let i = 0; i < 3; i++) { const b = BASE[FOUR[i]]; H.add(from(A.set(0, holes[first + i], 0.003), w, -(b[0] + 0.043), -(b[1] + 0.024), -b[2], size, A)); }
      H.divideScalar(3);
      bring(body, side, H, w.fingers, w.thumb, w.palm, at, weight, size, bend);
      for (let i = 0; i < 4; i++) {
        const k = first + i, open = i === 3 ? 0.35 : THREE.MathUtils.clamp(k + 1 - closed, 0, 1), slot = (first ? 4 : 0) + i;
        this.lifted[slot] += (open - this.lifted[slot]) * (this.fresh ? 1 : 1 - Math.exp(-dt * 45));
        const up = this.lifted[slot], y = i === 3 ? holes[first + 2] + (first ? 0.030 : 0.017) : holes[k];
        body.fingerTo(side, FOUR[i], W.set(-0.25 * up * 0.016 * (first ? -1 : 1) + (i === 3 && !first ? -0.012 : 0), y, 0.0042 + 0.016 * up).applyMatrix4(at), weight);
      }
      body.fingerTo(side, 'thumb', W.set(first ? 0.003 : -0.003, holes[first + 1] - 0.006, -2 * r - 0.0075).applyMatrix4(at), weight);
    };
    lay('L', FLUTE.left, 0, [0.35, -0.9, 0.5]); lay('R', FLUTE.right, 3, [-0.8, -0.8, -0.1]);
  }

  private harpHands(dt: number, body: Character, at: THREE.Matrix4, weight: number, size: number, wide: number, deep: number): void {
    // the left hand holds it by its low end between thumb and forefinger, the others close the back
    const L = HARP.left, end = -wide / 2, put = (side: 'L' | 'R', f: Finger, x: number, y: number, z: number) => body.fingerTo(side, f, W.set(x, y, z).applyMatrix4(at), weight);
    from(A.set(end + 0.030, 0.012, -deep * 0.72), L, -(BASE.index[0] + 0.010), -(BASE.index[1] + 0.046), -BASE.index[2], size, H);
    bring(body, 'L', H, L.fingers, L.thumb, L.palm, at, weight, size, [0.75, -0.85, 0.2]);
    put('L', 'index', end + 0.048, 0.0185, -deep * 0.66); put('L', 'thumb', end + 0.022, -0.0185, -deep * 0.40);
    put('L', 'middle', end + 0.060, -0.006, -deep - 0.014); put('L', 'ring', end + 0.056, -0.027, -deep - 0.018); put('L', 'pinky', end + 0.046, -0.045, -deep - 0.014);
    // the right one closes over the left and opens again: on a long note that makes it sing
    const n = this.current(this.t), old = n && n.until > this.t ? this.t - n.t : 0, want = old > 0.35 ? 0.5 - 0.5 * Math.cos((old - 0.35) * 15) : old > 0 ? 0.25 : 0.1;
    this.fan += (want - this.fan) * (1 - Math.exp(-dt * 22));
    const R = HARP.right, turn = -0.75 * this.fan; AXIS.set(0.35, 1, 0).normalize();
    F.copy(R.fingers).applyAxisAngle(AXIS, turn); S.copy(R.thumb).applyAxisAngle(AXIS, turn); N.copy(R.palm).applyAxisAngle(AXIS, turn);
    // (the heel of the hand stays at the high end)
    H.set(wide / 2 + 0.014, -0.098, -deep - 0.022).addScaledVector(N, -0.022 * size);
    bring(body, 'R', H, F, S, N, at, weight, size, [-0.75, -0.85, 0.15]);
    FOUR.forEach((f, i) => { const b = BASE[f]; A.copy(H).addScaledVector(N, (b[0] + 0.020) * size).addScaledVector(F, (b[1] + 0.055) * size).addScaledVector(S, b[2] * size * (1 - 0.1 * i)); body.fingerTo('R', f, W.copy(A).applyMatrix4(at), weight); });
    put('R', 'thumb', wide / 2 + 0.007, 0.004, -deep * 0.55);
  }
  /** For the mouth: puckered round a flute's hole, a little open on the harmonica; a short breath between phrases. */
  mood(): { pucker: number; jaw: number } {
    const n = this.current(this.t), gap = this.breath < 0.4 && n && this.notes.some((q) => q.t > this.t && q.t < this.t + 0.4);
    return this.flute ? { pucker: 0.75 * (gap ? 0.3 : 1), jaw: gap ? 0.3 : 0.05 } : { pucker: 0.35, jaw: gap ? 0.3 : 0.16 };
  }
}
