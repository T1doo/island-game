import * as THREE from 'three';
import type { Character } from '../../player/Character';
import { FIST } from '../../player/character/poses';
import { smooth } from '../play/kit';
import { add, fretOf, type Moment, type Neck, type Press, type Score } from './frets';
import type { Sampler, Sounding } from './sampler';
import type { Strings } from './strings';

/** What differs between a guitar and a ukulele for the two hands. */
export interface Touch {
  /** how far up the neck from the middle of the sound hole the fingers pluck, and where they strum */
  pluckY: number; strumY: number;
  /** fingers of the right hand by string: p thumb, i, m, a */
  by: string;
  /** how wide the lowest and the highest string swing */
  swing: [number, number];
}

type Finger = 'index' | 'middle' | 'ring' | 'pinky';
const FOUR: Finger[] = ['index', 'middle', 'ring', 'pinky'];
/** Knuckles as seen from the hand bone: out of the palm, along the fingers, towards the thumb (metres on a grown body). */
const BASE: Record<Finger | 'thumb', [number, number, number]> = { index: [0.007, 0.110, 0.038], middle: [0.007, 0.108, 0.014], ring: [0.007, 0.103, -0.012], pinky: [0.007, 0.093, -0.033], thumb: [0.026, 0.032, 0.039] };

/** A hand's three ways in the space of the instrument: along the fingers, towards the thumb, out of the palm. */
interface Way { fingers: THREE.Vector3; thumb: THREE.Vector3; palm: THREE.Vector3 }
const way = (fx: number, fy: number, fz: number, tx: number, ty: number, tz: number, s: 1 | -1): Way => {
  const fingers = new THREE.Vector3(fx, fy, fz).normalize(), thumb = new THREE.Vector3(tx, ty, tz).addScaledVector(fingers, -(tx * fingers.x + ty * fingers.y + tz * fingers.z)).normalize();
  return { fingers, thumb, palm: new THREE.Vector3().crossVectors(fingers, thumb).multiplyScalar(s) };
};
const LEFT = way(-0.86, -0.06, 0.5, 0.1, 1, 0, 1), BARRE = way(-0.97, -0.03, 0.22, 0.05, 1, 0, 1), RIGHT = way(0.78, 0.52, -0.3, -0.52, 0.8, 0.12, -1);

const T = new THREE.Vector3(), H = new THREE.Vector3(), H2 = new THREE.Vector3(), W = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), K = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Quaternion();

/** Two hands on a neck: plays a score, or what the player strikes, and shows every note with the finger that makes it. */
export class Fretted {
  private moments: Moment[] = [];
  private next = 0;
  private struck = 0;
  private t = 0;
  private long = 0;
  private score: Score | null = null;
  private ringing: (Sounding | null)[] = [];
  private left = new THREE.Vector3();
  private flat = 0;
  private right = new THREE.Vector3();
  private leftTips = FOUR.map(() => new THREE.Vector3());
  private rightTips = { thumb: new THREE.Vector3(), index: new THREE.Vector3(), middle: new THREE.Vector3(), ring: new THREE.Vector3(), pinky: new THREE.Vector3() };
  private fresh = true;
  /** the chord held while one strums oneself */
  held: Press[] = [];

  constructor(readonly neck: Neck, readonly strings: Strings, private sound: Sampler, private touch: Touch) {}

  get playing(): Score | null { return this.score; }
  get time(): number { return this.t; }

  begin(score: Score): void { this.sound.hush(); this.score = score; this.moments = score.moments; this.next = this.struck = 0; this.t = -1.3; this.long = score.length; }
  /** Turns to playing by oneself, or puts the hands to rest. */
  free(): void { this.score = null; this.moments = [{ t: 0, hold: this.held, plucks: [] }]; this.next = this.struck = 1; this.t = 0; this.sound.hush(); }
  rest(): void { this.free(); this.held = []; this.moments = []; this.next = this.struck = 0; this.fresh = true; this.strings.rest(); }

  /** By oneself: one note, wherever it lies best. */
  note(key: number, v = 0.82): void {
    const got = add(this.neck, [], key);
    if (got) this.now({ hold: got.hold, plucks: [{ string: got.string, key, v }] });
  }
  /** By oneself: one string, with the chord that is held. */
  string(s: number, v = 0.8): void { this.now({ hold: this.held, plucks: [{ string: s, key: this.neck.open[s] + fretOf(this.held, s), v }] }); }
  strum(dir: 'down' | 'up', skip: (s: number) => boolean, v = 0.6): void {
    const all = this.neck.open.map((k, s) => ({ string: s, key: k + fretOf(this.held, s), v })).filter((p) => !skip(p.string));
    this.now({ hold: this.held, strum: dir, plucks: dir === 'down' ? all : all.reverse().slice(0, this.neck.open.length > 4 ? 4 : 4) });
  }
  hold(held: Press[]): void { this.held = held; this.now({ hold: held, plucks: [] }); }
  private now(m: Omit<Moment, 't'>): void {
    if (this.moments.length > 60) { this.moments.splice(0, 40); this.next = this.struck = this.moments.length; }
    const one = { ...m, t: this.t };
    this.moments.push(one); this.next = this.moments.length;
    this.ring(one, 0);
  }

  /** How long one stroke takes from string to string. */
  private spread(m: Moment): number { return m.strum ? (m === this.moments[this.moments.length - 1] && this.score ? 0.07 : 0.013) : 0; }
  private ring(m: Moment, late: number): void {
    const n = this.neck.open.length, step = this.spread(m);
    m.plucks.forEach((p, i) => {
      const delay = Math.max(0, late + i * step);
      this.ringing[p.string]?.stop(0.02, delay);
      this.ringing[p.string] = this.sound.play(p.key, p.v * (0.94 + Math.random() * 0.1), { delay, pan: (p.string / (n - 1) - 0.5) * 0.24 });
    });
  }

  /** The clock. True while there is something to hear. */
  run(dt: number): boolean {
    this.t += dt;
    if (this.score) while (this.next < this.moments.length && this.moments[this.next].t <= this.t + 0.12) { const m = this.moments[this.next++]; this.ring(m, m.t - this.t); }
    while (this.struck < this.moments.length && this.moments[this.struck].t <= this.t) {
      const m = this.moments[this.struck++], [low, high] = this.touch.swing, n = this.neck.open.length - 1;
      for (const p of m.plucks) this.strings.pluck(p.string, (low + (high - low) * (p.string / n)) * (0.4 + p.v));
    }
    if (this.score && this.t > this.long) { this.score = null; return false; }
    return !!this.score;
  }

  // ---------------------------------------------------------------- the hands
  /** After `run`: both hands on the instrument that lies at `at` in the world. `weight` brings the arms there. */
  hands(dt: number, body: Character, at: THREE.Matrix4, weight: number, size: number): void {
    const t = this.t + 0.022;
    let k = this.moments.length;
    while (k > 0 && this.moments[k - 1].t > t) k--;
    const last = this.moments[k - 1], next = this.moments[k], gap = next ? next.t - (last?.t ?? next.t - 1) : 1, lead = Math.min(0.16, gap * 0.62);
    const over = next ? smooth(next.t - lead, next.t - 0.012, t) : 0;
    this.leftHand(dt, last?.hold ?? next?.hold ?? this.held, next?.hold ?? null, over, body, at, weight, size);
    this.rightHand(dt, t, k, body, at, weight, size);
    this.fresh = false;
  }

  private tip(p: Press, out: THREE.Vector3): THREE.Vector3 {
    const y = this.strings.fretY(p.fret), behind = Math.min(0.016, (this.strings.fretY(p.fret - 1) - y) * 0.42);
    return p.to === undefined ? out.set(this.strings.x(p.string, y), y + behind, 0.0052) : out.set(this.strings.x(p.string, y) - 0.006, y + behind, 0.0068);
  }
  /** Where the hand bone has to be so that all that is held lies well under the fingers. Returns how much it is a barre, or -1 when nothing is held. */
  private place(hold: Press[], size: number, out: THREE.Vector3): number {
    if (!hold.length) return -1;
    const bar = hold.some((p) => p.to !== undefined && p.to - p.string > 1) ? 1 : 0;
    out.set(0, 0, 0);
    for (const p of hold) {
      const b = BASE[FOUR[p.finger - 1]], flat = p.to !== undefined, w = flat && bar ? BARRE : LEFT;
      this.tip(p, T);
      out.add(T.addScaledVector(w.palm, -(b[0] + (flat ? 0.012 : 0.047)) * size).addScaledVector(w.fingers, -(b[1] + (flat ? 0.068 : 0.018)) * size).addScaledVector(w.thumb, -b[2] * size));
    }
    out.divideScalar(hold.length);
    return bar;
  }
  private leftHand(dt: number, now: Press[], then: Press[] | null, over: number, body: Character, at: THREE.Matrix4, weight: number, size: number): void {
    let bar = this.place(now, size, H);
    if (bar < 0) { bar = 0; if (this.fresh) this.place([{ finger: 1, string: 2, fret: 1 }, { finger: 3, string: 2, fret: 3 }], size, H); else H.copy(this.left); }
    if (then && over > 0) { const b2 = this.place(then, size, H2); if (b2 >= 0) { H.lerp(H2, over); bar += (b2 - bar) * over; } }
    const ease = this.fresh ? 1 : 1 - Math.exp(-dt * 26);
    this.left.lerp(H, ease); this.flat += (bar - this.flat) * ease;
    K.copy(LEFT.fingers).lerp(BARRE.fingers, this.flat).normalize(); S.copy(LEFT.thumb).lerp(BARRE.thumb, this.flat).normalize(); N.crossVectors(K, S);
    this.bring(body, 'L', at, weight, size);
    FOUR.forEach((f, i) => {
      const a = now.find((p) => p.finger === i + 1), b = then?.find((p) => p.finger === i + 1), b0 = BASE[f];
      // a finger with nothing to do waits, bent, over the strings
      const wait = (out: THREE.Vector3) => { out.copy(this.left).addScaledVector(N, (b0[0] + 0.036) * size).addScaledVector(K, (b0[1] + 0.030) * size).addScaledVector(S, b0[2] * size); out.z = Math.max(out.z, 0.013); return out; };
      if (a) this.tip(a, A); else wait(A);
      if (then && over > 0) {
        if (b) this.tip(b, B); else wait(B);
        const same = a && b && a.string === b.string && a.fret === b.fret;
        if (!same) { A.lerp(B, over); if (a || b) A.z += Math.sin(Math.PI * over) * 0.010; }
      }
      const tip = this.leftTips[i].lerp(A, this.fresh ? 1 : 1 - Math.exp(-dt * 42));
      body.fingerTo('L', f, W.copy(tip).applyMatrix4(at), weight);
    });
    // the thumb behind the neck, across from the middle finger
    const y = this.left.y + (BASE.middle[2] + 0.004) * size;
    body.fingerTo('L', 'thumb', W.set(0.003, y + 0.006, this.strings.plan.back - 0.0085).applyMatrix4(at), weight);
    for (let s = 0; s < this.strings.count; s++) this.strings.press(s, fretOf(over > 0.6 && then ? then : now, s));
  }

  /** The hand bone to `left` or `right` (instrument space, axes in K and S). */
  private bring(body: Character, side: 'L' | 'R', at: THREE.Matrix4, weight: number, size: number): void {
    const h = side === 'L' ? this.left : this.right;
    // `reach` wants the middle of the fist
    W.copy(h).addScaledVector(N, FIST.off * 0.94 * size).addScaledVector(K, FIST.along * 0.94 * size);
    this.fist(body, side, W.applyMatrix4(at), A.copy(S).transformDirection(at), B.copy(K).transformDirection(at), weight);
  }
  private fist(body: Character, side: 'L' | 'R', at: THREE.Vector3, stick: THREE.Vector3, knuckles: THREE.Vector3, weight: number): void {
    body.root.getWorldQuaternion(Q);
    H2.set(side === 'L' ? 0.55 : -0.9, side === 'L' ? -1 : -0.45, side === 'L' ? -0.05 : -0.5).applyQuaternion(Q);
    body.reach(side, at, { stick, knuckles, weight, bend: H2 });
  }

  private rightHand(dt: number, t: number, k: number, body: Character, at: THREE.Matrix4, weight: number, size: number): void {
    const n = this.neck.open.length, st = this.strings, { pluckY, strumY, by } = this.touch, m = this.moments;
    // strumming: the hand swings across all strings, there and back
    let ago: Moment | null = null, soon: Moment | null = null;
    for (let i = k - 1; i >= 0 && t - m[i].t < 0.7; i--) if (m[i].strum) { ago = m[i]; break; }
    for (let i = k; i < m.length && m[i].t - t < 0.45; i++) if (m[i].strum) { soon = m[i]; break; }
    const edge = 0.020, from = (q: Moment) => (q.strum === 'down' ? st.x(0, strumY) - edge : st.x(n - 1, strumY) + edge), to = (q: Moment) => (q.strum === 'down' ? st.x(n - 1, strumY) + edge : st.x(0, strumY) - edge);
    const past = ago ? t - ago.t : 9, ahead = soon ? soon.t - t : 9, takes = ago ? 0.03 + this.spread(ago) * (ago.plucks.length + 1) : 0.1;
    const strumming = Math.max(1 - smooth(0.28, 0.6, past), 1 - smooth(0.12, 0.3, ahead));
    let x = 0, lift = 0.012;
    if (ago && past < takes) { x = THREE.MathUtils.lerp(from(ago), to(ago), past / takes); lift = 0; }
    else if (soon) { const a = ago ? to(ago) : from(soon), u = ago ? smooth(ago.t + takes, soon.t, t) : 1; x = THREE.MathUtils.lerp(a, from(soon), u); lift = a === from(soon) ? 0.006 : 0.022 * Math.sin(Math.PI * u) + 0.003; }
    else if (ago) { x = THREE.MathUtils.lerp(to(ago), 0, smooth(takes, 0.5, past)); lift = 0.014; }
    // home: thumb on the low strings, the fingers each on its own
    const mid = (n - 1) / 2 + (n > 4 ? 1.4 : 1), hx = st.x(mid, pluckY);
    K.copy(RIGHT.fingers); S.copy(RIGHT.thumb); N.copy(RIGHT.palm);
    const b = BASE.middle, y = THREE.MathUtils.lerp(pluckY, strumY, strumming) - 0.004;
    H.set(hx + (x * 0.8 - hx * 0.3) * strumming, y, 0.004 + lift * strumming).addScaledVector(K, -(b[1] + 0.036) * size).addScaledVector(N, -(b[0] + 0.050) * size).addScaledVector(S, -b[2] * size);
    this.right.lerp(H, this.fresh ? 1 : 1 - Math.exp(-dt * (strumming > 0.5 ? 40 : 14)));
    this.bring(body, 'R', at, weight, size);
    const act = (finger: 'thumb' | 'index' | 'middle' | 'ring', letter: string, dy: number) => {
      const own = (s: number) => by[s] === letter;
      let was: { t: number; s: number } | null = null, will: { t: number; s: number } | null = null;
      for (let i = k - 1; i >= 0 && t - m[i].t < 1.2 && !was; i--) if (!m[i].strum) for (const p of m[i].plucks) if (own(p.string)) was = { t: m[i].t, s: p.string };
      for (let i = k; i < m.length && m[i].t - t < 0.5 && !will; i++) if (!m[i].strum) for (const p of m[i].plucks) if (own(p.string)) will = { t: m[i].t, s: p.string };
      const since = was ? t - was.t : 9, until = will ? will.t - t : 9, home = finger === 'thumb' ? by.lastIndexOf('p') - (n > 4 ? 1 : 0) : by.indexOf(letter), dir = finger === 'thumb' ? 1 : -1;
      const s = was && (since < 0.11 || !will) ? was.s : will?.s ?? home;
      // through the string into the palm, and back on to it in time for the next note
      const out = smooth(-0.01, 0.045, since) * (1 - smooth(0.09, 0.24, since)) * smooth(0.02, 0.08, until), ready = 1 - smooth(0.02, 0.10, until);
      if (home < 0) { A.copy(this.right).addScaledVector(N, 0.045 * size).addScaledVector(K, (BASE[finger][1] + 0.040) * size).addScaledVector(S, BASE[finger][2] * size); }
      else A.set(st.x(s, pluckY + dy) + dir * 0.017 * out, pluckY + dy, 0.0055 + 0.013 * out - 0.0035 * ready);
      if (strumming > 0) {
        if (finger === 'index') B.set(x, strumY, 0.002 + lift);          // its nail goes over the strings
        else B.copy(this.right).addScaledVector(N, (BASE[finger][0] + (finger === 'thumb' ? 0.030 : 0.044)) * size).addScaledVector(K, (BASE[finger][1] + (finger === 'thumb' ? 0.062 : 0.022)) * size).addScaledVector(S, (BASE[finger][2] - (finger === 'thumb' ? 0.012 : 0)) * size);
        A.lerp(B, strumming);
      }
      const tip = this.rightTips[finger].lerp(A, this.fresh ? 1 : 1 - Math.exp(-dt * 48));
      body.fingerTo('R', finger, W.copy(tip).applyMatrix4(at), weight);
    };
    act('thumb', 'p', 0.030); act('index', 'i', 0.004); act('middle', 'm', -0.004); act('ring', 'a', -0.010);
    // the little finger keeps the ring finger company
    A.copy(this.right).addScaledVector(N, (BASE.pinky[0] + 0.040) * size).addScaledVector(K, (BASE.pinky[1] + 0.030) * size).addScaledVector(S, BASE.pinky[2] * size);
    body.fingerTo('R', 'pinky', W.copy(this.rightTips.pinky.lerp(A, this.fresh ? 1 : 0.4)).applyMatrix4(at), weight);
  }
}
