import * as THREE from 'three';
import type { Character } from '../../player/Character';
import { FIST } from '../../player/character/poses';
import { Strings } from '../music/strings';
import { smooth } from './kit';

// The guqin as modelled in tools/villa/study_items.py: it lies along x on its table, the player sits at +z and looks to -z.
// The strings end at the bridge on the right; the first and thickest lies farthest from the player. They sink towards the nut.
export const BRIDGE = 0.5, NUT = -0.58;
const HIGH = 0.793, LOW = 0.775, FAR = -0.062, STEP = 0.0205, TAPER = 0.86;
/** how far a finger pushes a string down on to the wood */
const SINK = 0.007;
export const OPEN = [36, 38, 41, 43, 45, 48, 50];          // C2 D2 F2 G2 A2 C3 D3
/** Where a string can be touched for a harmonic: how much of it sounds from the bridge, and which partial rings. */
export const NODES: [number, number][] = [[1 / 2, 2], [1 / 3, 3], [2 / 3, 3], [1 / 4, 4], [3 / 4, 4], [1 / 5, 5], [2 / 5, 5], [3 / 5, 5], [4 / 5, 5]];

const along = (part: number) => BRIDGE - (BRIDGE - NUT) * part;
/** Where a string runs, in the space of the instrument. */
export const stringY = (x: number) => HIGH + (LOW - HIGH) * ((BRIDGE - x) / (BRIDGE - NUT));
export const stringZ = (i: number, x: number) => (FAR + STEP * i) * (1 + (TAPER - 1) * ((BRIDGE - x) / (BRIDGE - NUT)));

type Finger = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';
const ALL: Finger[] = ['thumb', 'index', 'middle', 'ring', 'pinky'];
/** From the knuckle to the tip of a finger that is at work, and of one that waits, in the same three ways. */
type Bent = Record<Finger, [number, number, number]>;
const WORK: Record<'L' | 'R', Bent> = {
  R: { thumb: [0.036, 0.040, 0.016], index: [0.048, 0.024, 0], middle: [0.051, 0.021, 0], ring: [0.047, 0.024, 0], pinky: [0.036, 0.026, 0] },
  L: { thumb: [0.024, 0.044, 0.046], index: [0.038, 0.050, 0], middle: [0.041, 0.050, 0], ring: [0.041, 0.046, 0], pinky: [0.032, 0.042, 0] },
};
const REST: Record<'L' | 'R', Bent> = {
  R: { thumb: [0.030, 0.056, 0.012], index: [0.043, 0.034, 0], middle: [0.044, 0.034, 0], ring: [0.040, 0.037, -0.001], pinky: [0.029, 0.041, -0.003] },
  L: { thumb: [0.020, 0.054, 0.030], index: [0.034, 0.051, 0.001], middle: [0.037, 0.050, 0], ring: [0.037, 0.046, -0.001], pinky: [0.030, 0.043, -0.002] },
};
/** A hand's three ways in the space of the instrument: along the fingers, towards the thumb, out of the palm. */
interface Way { k: THREE.Vector3; s: THREE.Vector3; n: THREE.Vector3 }
const way = (f: [number, number, number], t: [number, number, number], side: 1 | -1): Way => {
  const k = new THREE.Vector3(...f).normalize(), s = new THREE.Vector3(...t); s.addScaledVector(k, -s.dot(k)).normalize();
  return { k, s, n: new THREE.Vector3().crossVectors(k, s).multiplyScalar(side) };
};
const WAYS = { R: way([-0.16, -0.42, -0.9], [-1, 0.05, 0.1], -1), L: way([0.1, -0.24, -0.95], [1, 0.04, 0], 1) };
const POLE = { R: new THREE.Vector3(0.95, -0.5, 0.35), L: new THREE.Vector3(-0.95, -0.55, 0.35) };

/** One moment of a hand: what each of its fingers does. Right: `dir` is the way the string is plucked (1: towards the player). */
interface Pluck { finger: Finger; string: number; dir: 1 | -1 }
interface Press { finger: Finger; string: number; x: number; from: number; bell: boolean }
interface Moment<T> { t: number; end: number; does: T[] }
export interface QinTouch { key: number; slide: number; bell: boolean }

const P = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), H = new THREE.Vector3(), H2 = new THREE.Vector3(), W = new THREE.Vector3(), S = new THREE.Vector3(), K = new THREE.Vector3(), N = new THREE.Vector3();

/** Which string a key is stopped on, and how much of it sounds: the thickest one that has it within easy reach of the left hand. */
export function place(key: number, taken: number[] = []): { string: number; part: number } {
  for (let i = OPEN.length - 1; i >= 0; i--) if (OPEN[i] === key && !taken.includes(i)) return { string: i, part: 1 };
  for (let i = 0; i < OPEN.length; i++) { const part = 2 ** ((OPEN[i] - key) / 12); if (part < 0.95 && part > 0.36 && (i > 2 || key < 48) && !taken.includes(i)) return { string: i, part }; }
  return { string: 6, part: Math.min(0.95, 2 ** ((OPEN[6] - key) / 12)) };
}
/** All the marks where a harmonic can be touched, on the side of the board the left hand is on. */
const bells = (key: number): { string: number; part: number }[] => OPEN.flatMap((open, string) => NODES.filter(([part, partial]) => part >= 0.5 && Math.abs(open + 12 * Math.log2(partial) - key) < 0.2).map(([part]) => ({ string, part })));

/** Two hands at a guqin: the right one plucks beside the bridge, the left one holds the strings down, and each string swings when it sounds. */
export class QinHands {
  readonly strings: Strings;
  private right: Moment<Pluck>[] = [];
  private left: Moment<Press>[] = [];
  /** the clock the notes are given in */
  time = 0;
  private fresh = true;
  private hand = { L: new THREE.Vector3(), R: new THREE.Vector3() };
  /** where the fingers of this body grow from: out of the palm, along the fingers, towards the thumb */
  private base = { L: ALL.map(() => new THREE.Vector3()), R: ALL.map(() => new THREE.Vector3()) };
  private tips = { L: ALL.map(() => new THREE.Vector3()), R: ALL.map(() => new THREE.Vector3()) };

  constructor() {
    // the strings know a neck: up is the way to the nut, across from their first string to their last, here from the player's side to the far one
    const long = Math.hypot(BRIDGE - NUT, HIGH - LOW), mid = FAR + STEP * 3;
    this.strings = new Strings({
      bridge: 0, nut: long, tail: [-0.05, -0.012], gauge: OPEN.map((_, i) => 0.0008 + 0.0001 * i), wide: [STEP * TAPER, STEP], sink: SINK,
      pegs: OPEN.map((_, i) => [(i - 3) * STEP * TAPER, long + 0.044, -0.019]), back: 0, depth: 0,
    }, []);
    const y = new THREE.Vector3(NUT - BRIDGE, LOW - HIGH, 0).normalize(), x = new THREE.Vector3(0, 0, -1), z = new THREE.Vector3().crossVectors(x, y);
    this.frame = new THREE.Matrix4().makeBasis(x, y, z).setPosition(BRIDGE, HIGH, mid);
    this.strings.matrixAutoUpdate = false;
  }
  private frame: THREE.Matrix4;
  /** Along the strings: halfway between the two hands. */
  get middle(): number { return (this.tips.L[2].x + this.tips.R[1].x) / 2; }
  /** Lay the strings on the instrument that stands at `at`. */
  lie(at: THREE.Matrix4): void { this.strings.matrix.multiplyMatrices(at, this.frame); this.strings.matrixWorldNeedsUpdate = true; }

  /** What was still to come is not played any more: the hands stay where they are. */
  clear(): void {
    const t = this.time;
    this.right = this.right.filter((m) => m.t <= t); this.left = this.left.filter((m) => m.t <= t);
    for (const m of this.left) m.end = Math.min(m.end, t);
  }
  /** The player sits down anew. */
  arrive(): void { this.right = []; this.left = []; this.fresh = true; this.strings.rest(); }

  /** Everything that sounds at `t`, in the order of time. */
  add(t: number, notes: QinTouch[]): void {
    const used: number[] = [], plucks: Pluck[] = [], presses: Press[] = [], one = notes.map((n) => ({ ...n, marks: n.bell ? bells(n.key) : [] }));
    let near = this.left[this.left.length - 1]?.does[0]?.x ?? -0.2;
    // the note with the least choice is placed first; a second harmonic goes to the mark beside it
    for (const n of one.sort((a, b) => a.marks.length - b.marks.length || a.key - b.key)) {
      const free = n.marks.filter((m) => !used.includes(m.string)), { string, part } = free.length ? free.reduce((a, b) => (Math.abs(along(b.part) - near) < Math.abs(along(a.part) - near) - 0.01 ? b : a)) : place(n.key, used);
      if (used.includes(string)) continue;
      used.push(string); plucks.push({ finger: 'middle', string, dir: 1 });
      if (part < 0.97) { const x = along(part); near = x; presses.push({ finger: 'ring', string, x, from: n.slide ? along(Math.min(0.95, part * 2 ** (n.slide / 12))) : x, bell: n.bell }); }
    }
    this.moment(t, plucks, presses);
  }
  /** One string by oneself: `part` of it sounds. */
  strike(string: number, part: number, bell: boolean): void {
    const x = Math.min(0.14, along(part));
    this.moment(this.time, [{ finger: 'middle', string, dir: 1 }], part < 0.97 ? [{ finger: 'ring', string, x, from: x, bell }] : []);
    if (this.right.length > 40) this.right.splice(0, 20);
    if (this.left.length > 40) this.left.splice(0, 20);
  }
  /** The finger that holds a string slides along it. */
  bend(part: number): void { const p = this.left[this.left.length - 1]?.does[0]; if (p) p.x = p.from = Math.min(0.14, along(part)); }

  private moment(t: number, plucks: Pluck[], presses: Press[]): void {
    // the right hand: low strings are pulled with the middle finger, high ones pushed with the index, two at once squeezed between thumb and middle finger
    plucks.sort((a, b) => a.string - b.string);
    const last = this.right[this.right.length - 1], again = last?.does.length === 1 && last.does[0].string === plucks[0].string && t - last.t < 0.7 && last.does[0].finger === 'index';
    if (plucks.length === 1) { if (plucks[0].string > 3 && !again) Object.assign(plucks[0], { finger: 'index', dir: -1 }); }
    else { const top = plucks[plucks.length - 1]; Object.assign(top, top.string - plucks[0].string > 2 ? { finger: 'thumb', dir: -1 } : { finger: 'index', dir: -1 }); if (plucks.length > 2) { top.finger = 'thumb'; plucks[1].finger = 'index'; } }
    this.right.push({ t, end: t, does: plucks });
    // the left hand: the ring finger far down the board, the thumb nearer the middle, two at once with both
    presses.sort((a, b) => a.string - b.string);
    if (presses.length === 1) presses[0].finger = presses[0].bell ? 'middle' : presses[0].x > -0.13 ? 'thumb' : 'ring';
    else if (presses.length > 1) { presses.length = 2; presses[0].finger = 'middle'; presses[1].finger = 'thumb'; }
    // a string that sounds open has to be let go before
    const held = this.left[this.left.length - 1];
    if (held && held.end > t && plucks.some((p) => held.does.some((h) => h.string === p.string) && !presses.some((q) => q.string === p.string))) held.end = t - 0.05;
    if (presses.length) this.left.push({ t, end: t + (presses[0].bell ? 0.07 : 3.2), does: presses });
  }

  // ---------------------------------------------------------------- every frame
  /** `at`: where the instrument stands. */
  update(dt: number, body: Character, at: THREE.Matrix4, weight: number): void {
    const was = this.time, t = (this.time += dt);
    for (const m of this.right) if (m.t >= was && m.t < t) for (const p of m.does) this.strings.pluck(6 - p.string, 0.0042 - p.string * 0.0003);
    this.strings.update(dt);
    const size = body.scale / 0.94;
    if (!body.headless) body.bow(0.12 * weight);          // the back leans over the instrument (one's own eyes stay where they are)
    for (const side of ['L', 'R'] as const) ALL.forEach((f, i) => body.knuckle(side, f, this.base[side][i]));
    this.rightHand(dt, t, body, at, weight, size); this.leftHand(dt, t, body, at, weight, size);
    this.fresh = false;
  }

  /** Where the hand has to be for one finger's tip to come to `tip`. */
  private from(side: 'L' | 'R', f: Finger, tip: THREE.Vector3, size: number, out: THREE.Vector3): THREE.Vector3 {
    const w = WAYS[side], b = this.base[side][ALL.indexOf(f)], o = WORK[side][f];
    return out.copy(tip).addScaledVector(w.n, -b.x - o[0] * size).addScaledVector(w.k, -b.y - o[1] * size).addScaledVector(w.s, -b.z - o[2] * size);
  }
  /** The tip of a finger with nothing to do: bent over the strings, never through them. */
  private idle(side: 'L' | 'R', f: Finger, size: number, over: number, out: THREE.Vector3): THREE.Vector3 {
    const w = WAYS[side], b = this.base[side][ALL.indexOf(f)], o = REST[side][f];
    out.copy(this.hand[side]).addScaledVector(w.n, b.x + o[0] * size).addScaledVector(w.k, b.y + o[1] * size).addScaledVector(w.s, b.z + o[2] * size);
    out.y = Math.max(out.y, stringY(out.x) + over);
    return out;
  }
  private bring(side: 'L' | 'R', body: Character, at: THREE.Matrix4, weight: number, size: number): void {
    const w = WAYS[side];          // `reach` wants the middle of the fist
    W.copy(this.hand[side]).addScaledVector(w.n, FIST.off * 0.94 * size).addScaledVector(w.k, FIST.along * 0.94 * size).applyMatrix4(at);
    body.reach(side, W, { stick: S.copy(w.s).transformDirection(at), knuckles: K.copy(w.k).transformDirection(at), weight, bend: N.copy(POLE[side]).transformDirection(at) });
  }
  private point(side: 'L' | 'R', i: number, to: THREE.Vector3, rate: number, dt: number, body: Character, at: THREE.Matrix4, weight: number): void {
    const tip = this.tips[side][i].lerp(to, this.fresh ? 1 : 1 - Math.exp(-dt * rate));
    body.fingerTo(side, ALL[i], W.copy(tip).applyMatrix4(at), weight);
  }

  private rightHand(dt: number, t: number, body: Character, at: THREE.Matrix4, weight: number, size: number): void {
    const m = this.right, PX = 0.395;
    let k = m.length;
    while (k > 0 && m[k - 1].t > t) k--;
    const last = m[k - 1], next = m[k], home: Pluck = { finger: 'middle', string: 3, dir: 1 };
    // each finger has its own place along the strings, side by side
    const x = (f: Finger) => PX - (f === 'thumb' ? 0.052 : f === 'index' ? 0.024 : 0) * size;
    const spot = (p: Pluck, out: THREE.Vector3) => { const px = x(p.finger); return out.set(px, stringY(px) + 0.004, stringZ(p.string, px)); };
    const stand = (does: Pluck[], out: THREE.Vector3) => {          // (the short thumb decides more than the long fingers)
      let sum = 0; out.set(0, 0, 0);
      for (const p of does) { const w = p.finger === 'thumb' ? 2.5 : 1; sum += w; out.addScaledVector(this.from('R', p.finger, spot(p, P), size, B), w); }
      return out.divideScalar(sum);
    };
    const since = last ? t - last.t : 9, until = next ? next.t - t : 9, gap = next ? next.t - (last?.t ?? next.t - 1) : 1;
    stand(last?.does ?? (next && until < 1 ? next.does : [home]), H);
    if (next) H.lerp(stand(next.does, H2), smooth(next.t - Math.min(0.26, gap * 0.62), next.t - 0.02, t));
    // between far notes it breathes up, and comes down again for the next; at rest it lies on the strings
    H.y += 0.012 * smooth(0.12, 0.5, since) * smooth(0.14, 0.5, until) * (next ? 1 : 0);
    this.hand.R.lerp(H, this.fresh ? 1 : 1 - Math.exp(-dt * 22));
    this.bring('R', body, at, weight, size);
    ALL.forEach((f, i) => {
      let was: { t: number; p: Pluck } | null = null, will: { t: number; p: Pluck } | null = null;
      for (let j = k - 1; j >= 0 && !was && t - m[j].t < 0.6; j--) for (const p of m[j].does) if (p.finger === f) was = { t: m[j].t, p };
      for (let j = k; j < m.length && !will && m[j].t - t < 0.4; j++) for (const p of m[j].does) if (p.finger === f) will = { t: m[j].t, p };
      this.idle('R', f, size, next || since < 1 ? 0.012 : 0.004, A);
      if (was || will) {
        const ago = was ? t - was.t : 9, soon = will ? will.t - t : 9, p = was && (ago < 0.13 || !will) ? was.p : will!.p;
        // through the string, off it, and back above the next one in time
        const out = was ? smooth(-0.012, 0.05, ago) * (1 - smooth(0.13, 0.3, ago)) * smooth(0.03, 0.1, soon) : 0;
        spot(p, B); B.z += (was ?? will)!.p.dir * 0.020 * out; B.y += 0.009 * out - 0.003 * (1 - smooth(0.02, 0.07, Math.min(ago, soon)));
        A.lerp(B, Math.max(1 - smooth(0.2, 0.45, ago), 1 - smooth(0.12, 0.3, soon)));
      }
      this.point('R', i, A, 48, dt, body, at, weight);
    });
  }

  private leftHand(dt: number, t: number, body: Character, at: THREE.Matrix4, weight: number, size: number): void {
    const m = this.left;
    let k = m.length;
    while (k > 0 && m[k - 1].t > t) k--;
    const last = m[k - 1], next = m[k], gap = next ? next.t - (last?.t ?? next.t - 1) : 1, over = next ? smooth(next.t - Math.min(0.36, gap * 0.6), next.t - 0.025, t) : 0;
    const home: Press = { finger: 'ring', string: 3, x: -0.24, from: -0.24, bell: true };
    /** Where along its string a finger is: pulled up to its note after the pluck, and trembling a little on a long one. */
    const place = (p: Press, since: number) => p.from + (p.x - p.from) * smooth(0.12, 0.3, since) + (p.bell || since > 3 ? 0 : 0.0035 * smooth(0.45, 0.9, since) * Math.sin((since - 0.45) * 28.9));
    const spot = (p: Press, since: number, out: THREE.Vector3) => { const px = place(p, since); return out.set(px, stringY(px) + (p.bell ? 0.0045 : 0.0055 - SINK), stringZ(p.string, px)); };
    const stand = (does: Press[], since: number, out: THREE.Vector3) => { out.set(0, 0, 0); for (const p of does) out.add(this.from('L', p.finger, spot(p, since, P), size, B)); return out.divideScalar(does.length); };
    const since = last ? t - last.t : 9, off = last ? smooth(last.end, last.end + 0.22, t) : 1, idle = !next && (!last || t > last.end + 1.2);
    const from = last?.does ?? [home], lift = idle ? 0 : 0.013;
    stand(from, since, H); H.y += lift * off;
    // on the same string it slides without letting go
    const slides = last && next && off < 0.5 && !next.does[0].bell && last.does[0].string === next.does[0].string;
    if (next) { H.lerp(stand(next.does, -1, H2), over); if (!slides) H.y += 0.010 * Math.sin(Math.PI * over); }
    this.hand.L.lerp(H, this.fresh ? 1 : 1 - Math.exp(-dt * 26));
    this.bring('L', body, at, weight, size);
    ALL.forEach((f, i) => {
      const a = from.find((p) => p.finger === f), b = over > 0 ? next!.does.find((p) => p.finger === f) : undefined;
      this.idle('L', f, size, idle ? 0.004 : 0.010, A);
      if (a && (last || idle)) { spot(a, since, B); B.y += lift * off + (idle ? 0.001 : 0); A.copy(B); }
      if (over > 0) {
        if (b) spot(b, -1, B); else this.idle('L', f, size, 0.010, B);
        if (a || b) { A.lerp(B, over); if (!(slides && a && b)) A.y += 0.012 * Math.sin(Math.PI * over); }
      }
      this.point('L', i, A, 44, dt, body, at, weight);
    });
    // the strings under the fingers
    for (let s = 0; s < 7; s++) {
      const p = over > 0.93 ? next!.does.find((q) => q.string === s) : last && off < 0.3 && over < (slides ? 1 : 0.25) ? last.does.find((q) => q.string === s) : undefined;
      this.strings.press(6 - s, p && !p.bell ? -12 * Math.log2((BRIDGE - place(p, over > 0.93 ? -1 : since)) / (BRIDGE - NUT)) : 0);
    }
  }
}
