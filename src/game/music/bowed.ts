import * as THREE from 'three';
import type { Character } from '../../player/Character';
import { smooth } from '../play/kit';
import type { Held } from '../held';
import { path, type Stop } from './frets';
import { bring, BASE, FOUR, from, way } from './grip';
import type { Sampler, Sounding } from './sampler';
import type { Strings } from './strings';
import type { Tune } from './tunes';

/** One note under the bow. `slur`: in the same stroke as the note before; `room`: seconds this stroke still has to last. */
export interface Stroke { t: number; until: number; key: number; v: number; stop: Stop; dir: 1 | -1; slur: boolean; room: number }
export interface Line { name: string; by: string; strokes: Stroke[]; length: number }
/** The height at which the bow runs over the sound box, where the neck stands behind the strings and how thick it is (tools/held/court.py). */
export interface BowPlan { y: number; axis: number; rod: number }

const OPEN = [62, 69], TOP = 24;
/** What each finger covers from where the hand lies. */
const SPAN: Record<number, number[]> = { 1: [0], 2: [1, 2], 3: [3, 4], 4: [5] };

export function places(key: number): Stop[] {
  const out: Stop[] = [];
  OPEN.forEach((open, string) => {
    const step = key - open;
    if (step === 0) out.push({ string, finger: 0, step, at: 2, cost: 0.15 });
    if (step > 0 && step <= TOP) for (const [f, spans] of Object.entries(SPAN)) for (const d of spans) { const at = step - d; if (at >= 1) out.push({ string, finger: Number(f), step, at, cost: Math.max(0, at - 2) * 0.12 + (at === 1 ? 0.3 : 0) + (string ? 0 : 0.1 + Math.max(0, step - 7) * 0.25) + (f === '4' ? 0.15 : 0) }); }
  });
  return out;
}

/** A melody for the bow: long notes have a stroke to themselves, quick ones share it in pairs. */
export function bowing(tune: Tune, by: number): Line {
  const m = tune.melody, beat = tune.beat, hand = path(m.map((n, i) => ({ key: n.key + by, gap: i ? (n.at - m[i - 1].at) * beat : 1 })), places);
  const strokes: Stroke[] = [];
  let dir: 1 | -1 = -1, tied = 0;
  m.forEach((n, i) => {
    const t = n.at * beat, long = n.len * beat, last = strokes[i - 1], joined = !!last && Math.abs(last.until - t) < 0.02;
    const slur = joined && long < 0.5 && tied < 3 && (i ? m[i - 1].len * beat : 9) < 0.7;
    if (slur) tied++; else { tied = 0; dir = dir === 1 ? -1 : 1; }
    strokes.push({ t, until: t + long, key: n.key + by, v: 0.72 + 0.12 * Math.min(1, long), stop: hand[i], dir, slur, room: long });
  });
  for (let i = strokes.length - 2; i >= 0; i--) if (strokes[i + 1].slur) strokes[i].room += strokes[i + 1].room;
  return { name: tune.name, by: tune.by, strokes, length: tune.length * beat + 1.2 };
}

const LEFT = way(-0.42, -0.22, 0.88, 0.05, 1, 0.2, 1), RIGHT = way(-0.25, -0.12, -0.95, 0.35, 0.9, -0.2, -1);
/** How much of the hair is used, from its grip. */
const NEAR = 0.10, FAR = 0.52;
const D = new THREE.Vector3(), H = new THREE.Vector3(), T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), W = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), G = new THREE.Vector3(), R = { fingers: new THREE.Vector3(), thumb: new THREE.Vector3(), palm: new THREE.Vector3() };

/** The erhu: two strings with the bow between them. The left hand stops them in the air in front of the neck, the right one leads the bow. */
export class Bowed {
  private line: Line | null = null;
  private strokes: Stroke[] = [];
  private next = 0;
  private t = 0;
  private sound: Sounding | null = null;
  /** where on the hair the strings are, from the grip */
  private hair = 0.3;
  private dir: 1 | -1 = 1;
  private left = new THREE.Vector3();
  private tips = FOUR.map(() => new THREE.Vector3());
  private lean = 0;
  private fresh = true;
  /** the key held down while one plays by oneself */
  private down: Stroke | null = null;

  constructor(readonly strings: Strings, private bow: Held, private plan: BowPlan, private sampler: Sampler) {}

  get playing(): Line | null { return this.line; }
  get time(): number { return this.t; }
  begin(line: Line): void { this.sampler.hush(); this.sound = null; this.down = null; this.line = line; this.strokes = line.strokes; this.next = 0; this.t = -1.3; }
  free(): void { this.sound?.stop(0.06); this.sound = null; this.line = null; this.strokes = []; this.next = 0; this.t = 0; this.down = null; }
  rest(): void { this.free(); this.fresh = true; this.hair = 0.3; this.strings.rest(); }

  /** By oneself: a note as long as the key is down; from one to the next without letting go the finger slides or falls. */
  note(key: number): void {
    const last = this.strokes[this.strokes.length - 1], ways = places(key);
    if (!ways.length) return;
    const from = last?.stop.at ?? 2, stop = ways.reduce((a, b) => (b.cost + Math.abs(b.at - from) * 0.4 < a.cost + Math.abs(a.at - from) * 0.4 ? b : a)), slur = !!this.down;
    if (last) last.until = this.t;
    if (!slur) this.dir = this.dir === 1 ? -1 : 1;
    if (this.strokes.length > 40) this.strokes.splice(0, 30);
    this.down = { t: this.t, until: Infinity, key, v: 0.78, stop, dir: this.dir, slur, room: 1.4 };
    this.strokes.push(this.down); this.speak(this.down, last, 0);
  }
  lift(key: number): void { if (this.down?.key !== key) return; this.down.until = this.t; this.down = null; this.sound?.stop(0.07); this.sound = null; }

  private speak(s: Stroke, last: Stroke | undefined, delay: number): void {
    const near = last && s.slur && last.stop.string === s.stop.string && Math.abs(last.key - s.key) <= 5 && this.sound && !this.sound.over;
    // a slurred note on the same string: the string goes on, only shorter or longer
    if (near) setTimeout(() => this.sound?.bend(s.key, last.stop.finger && s.stop.finger ? 0.028 : 0.012), delay * 1000);
    else { this.sound?.stop(0.035, delay); this.sound = this.sampler.play(s.key, s.v * (0.95 + Math.random() * 0.08), { delay, pan: 0.06, tremble: s.stop.finger ? 1 : 0 }); }
  }

  run(dt: number): boolean {
    this.t += dt;
    if (this.line) {
      while (this.next < this.strokes.length && this.strokes[this.next].t <= this.t + 0.1) { const s = this.strokes[this.next]; this.speak(s, this.strokes[this.next - 1], Math.max(0, s.t - this.t)); this.next++; }
      const last = this.strokes[this.next - 1], after = this.strokes[this.next];
      if (last && this.sound && last.until <= this.t + 0.02 && (!after || after.t > last.until + 0.05)) { this.sound.stop(0.09); this.sound = null; }
      if (this.t > this.line.length) { this.line = null; this.strokes = []; this.next = 0; return false; }
    }
    // the bow: as fast as its hair lasts for the stroke
    const now = this.current();
    if (now && now.until > this.t) {
      if (this.dirOf !== now && !now.slur) { this.dir = now.dir; const room = this.dir > 0 ? FAR - this.hair : this.hair - NEAR; if (room < 0.10) this.dir = this.dir === 1 ? -1 : 1; this.speed = Math.min(0.62, Math.max(0.12, 0.16 + 0.10 / Math.max(0.15, now.room)), (this.dir > 0 ? FAR - this.hair : this.hair - NEAR) / Math.max(0.1, now.room === Infinity ? 1.4 : now.room)); this.dirOf = now; }
      this.hair += this.dir * this.speed * dt;
      if (this.hair > FAR || this.hair < NEAR) { this.hair = Math.min(FAR, Math.max(NEAR, this.hair)); this.dir = this.dir === 1 ? -1 : 1; this.speed = Math.max(0.2, this.speed); }
      this.strings.pluck(now.stop.string, 0.0009);
    }
    return !!this.line;
  }
  private dirOf: Stroke | null = null;
  private speed = 0.3;
  private current(): Stroke | undefined { let k = this.strokes.length; while (k > 0 && this.strokes[k - 1].t > this.t) k--; return this.strokes[k - 1]; }

  private tip(s: Stop, out: THREE.Vector3): THREE.Vector3 { const y = this.strings.fretY(s.step); return out.set(this.strings.x(s.string, y) + 0.0065, y, 0.0015); }
  private place(s: Stop, size: number, out: THREE.Vector3): THREE.Vector3 {
    // by the first finger of the hand as it lies, wherever the note itself is
    const y = this.strings.fretY(s.at), b = BASE.index;
    return from(out.set(0.009, y - 0.012, 0.004), LEFT, -(b[0] + 0.040), -(b[1] + 0.020), -b[2], size, out);
  }

  hands(dt: number, body: Character, at: THREE.Matrix4, weight: number, size: number): void {
    const t = this.t + 0.015;
    let k = this.strokes.length;
    while (k > 0 && this.strokes[k - 1].t > t) k--;
    const now = this.strokes[k - 1], next = this.strokes[k] as Stroke | undefined, gap = next ? next.t - (now?.t ?? next.t - 1) : 1, over = next ? smooth(next.t - Math.min(0.15, gap * 0.6), next.t - 0.01, t) : 0;
    const rest: Stop = { string: 1, finger: 0, step: 0, at: 2, cost: 0 }, a = now?.stop ?? next?.stop ?? rest, b = next?.stop ?? a;
    const hold = (s: Stop, other: Stop) => (s.finger ? s : { ...s, at: other.finger ? other.at : 2 });
    this.place(hold(a, b), size, H).lerp(this.place(hold(b, a), size, T), over);
    // the hand rocks on a long note, and the pitch with it
    const old = now && now.until > t ? t - now.t : 0, rock = old > 0.28 && a.finger ? Math.sin(old * 35) * Math.min(1, (old - 0.28) * 3) : 0;
    H.y += rock * 0.0022;
    this.left.lerp(H, this.fresh ? 1 : 1 - Math.exp(-dt * 26));
    bring(body, 'L', this.left, LEFT.fingers, LEFT.thumb, LEFT.palm, at, weight, size, [0.8, -0.8, -0.1]);
    FOUR.forEach((f, i) => {
      const b0 = BASE[f], wait = (out: THREE.Vector3) => { from(this.left, LEFT, b0[0] + 0.030, b0[1] + 0.030, b0[2], size, out); out.x = Math.max(out.x, 0.020); return out; };
      if (a.finger === i + 1) this.tip(a, A); else wait(A);
      if (over > 0) { if (b.finger === i + 1) this.tip(b, B); else wait(B); const same = a.finger === b.finger && a.string === b.string; A.lerp(B, over); if (!same) A.x += Math.sin(Math.PI * over) * 0.006; }
      if (a.finger === i + 1) A.y += rock * 0.0022;
      const tip = this.tips[i].lerp(A, this.fresh ? 1 : 1 - Math.exp(-dt * 42));
      body.fingerTo('L', f, W.copy(tip).applyMatrix4(at), weight);
    });
    // the thumb on the near side of the neck, pointing up
    body.fingerTo('L', 'thumb', W.set(-this.plan.rod - 0.010, this.left.y + (BASE.index[2] + 0.030) * size, this.plan.axis + 0.012).applyMatrix4(at), weight);
    for (let s = 0; s < this.strings.count; s++) { const p = over > 0.6 ? b : a; this.strings.press(s, p.string === s ? p.step : 0); }

    // ---- the bow: pressed outwards for the outer string, drawn in for the inner one; it slants, so that it passes the neck
    const string = over > 0.5 ? b.string : a.string, sound = now && now.until > t;
    this.lean += ((string ? 1 : -1) - this.lean) * (this.fresh ? 1 : 1 - Math.exp(-dt * 18));
    const slant = 0.275 + 0.055 * this.lean, x0 = this.lean * (sound ? 0.0036 : 0.0022);
    D.set(-Math.sin(slant), 0, -Math.cos(slant));          // from the hand to the tip
    G.set(x0, this.plan.y, 0).addScaledVector(D, -this.hair);
    Y.copy(D); Z.set(Math.cos(slant), 0, -Math.sin(slant)); X.crossVectors(Y, Z);
    this.bow.matrixAutoUpdate = false; this.bow.matrix.makeBasis(X, Y, Z).setPosition(G); this.bow.matrixWorldNeedsUpdate = true;
    // underhand: the stick across the fingers with the thumb on it, two fingers inside on the hair
    R.fingers.copy(RIGHT.fingers); R.thumb.copy(RIGHT.thumb); R.palm.copy(RIGHT.palm);
    const swing = (this.hair - 0.3) * 0.9;          // the wrist leads the bow: bent in at the near end, stretched at the far one
    R.fingers.applyAxisAngle(A.set(0, 1, 0), -swing); R.palm.applyAxisAngle(A, -swing); R.thumb.applyAxisAngle(A, -swing);
    const stick = (up: number, along: number, out: number, o: THREE.Vector3) => o.copy(G).addScaledVector(Y, along).addScaledVector(Z, out).add(B.set(0, up, 0));
    from(stick(-0.004, 0.0, 0.024, T), R, -0.030, -0.100, -0.024, size, H);
    bring(body, 'R', H, R.fingers, R.thumb, R.palm, at, weight, size, [-0.75, -0.75, -0.2]);
    body.fingerTo('R', 'thumb', stick(0.011, 0.028, 0.025, W).applyMatrix4(at), weight);
    body.fingerTo('R', 'index', stick(-0.009, 0.036, 0.022, W).applyMatrix4(at), weight);
    body.fingerTo('R', 'middle', stick(-0.004, 0.022, 0.0045, W).applyMatrix4(at), weight);
    body.fingerTo('R', 'ring', stick(-0.006, 0.004, 0.0045, W).applyMatrix4(at), weight);
    body.fingerTo('R', 'pinky', stick(-0.018, -0.012, 0.006, W).applyMatrix4(at), weight);
    this.fresh = false;
  }
}
