import * as THREE from 'three';
import type { Character } from '../../player/Character';
import { smooth } from '../play/kit';
import type { Held } from '../held';
import type { Sampler } from './sampler';
import { moved, tones, type Tune } from './tunes';

/** Where a mallet meets a note, and which way that place faces, in the space of the instrument (the player stands at +z). */
export interface Bar { at: THREE.Vector3; up: THREE.Vector3 }
export interface Hit { t: number; key: number; v: number; hand: 'L' | 'R' }
export interface Part { name: string; by: string; hits: Hit[]; length: number }

/** What is special about one instrument: length of its mallets from the grip to the tip, radius of the head, how steeply they come down. */
export interface Stick { long: number; round: number; steep: number; back: number; /** Set: a hammer whose head lies across its handle, for bells struck from the front. */ hammer?: boolean }

/** Melody and bass for two mallets. Long notes are rolled, both mallets by turns, as players do because the wood falls silent so soon. */
export function twoHanded(tune: Tune, by: number, bars: Map<number, Bar>, roll: number): Part {
  const beat = tune.beat, raw: { t: number; key: number; v: number; low?: boolean }[] = [];
  for (const n of tune.melody) {
    const t = n.at * beat, long = n.len * beat, key = n.key + by;
    if (roll && long > roll) { const each = 0.105, times = Math.floor((long - 0.12) / each / 2) * 2; for (let i = 0; i < times; i++) raw.push({ t: t + i * each, key, v: i ? 0.34 + 0.1 * Math.sin((i / times) * Math.PI) : 0.8 }); }
    else raw.push({ t, key, v: 0.8 });
  }
  const sung = raw.map((n) => n.t);
  for (const c of tune.chords) {
    const { root, steps } = tones(moved(c.name, by));
    for (let b = 0; b < c.len - 0.01; b += tune.bar === 3 ? 3 : 2) {
      const t = (c.at + b) * beat, step = b % 4 >= 2 ? steps[2] : 0;
      let key = 36 + root + step;
      while (!bars.has(key)) { key += 12; if (key > 84) break; }
      const top = tune.melody.reduce((m, n) => (n.at * beat <= t + 0.01 && (n.at + n.len) * beat > t ? n.key + by : m), 99);
      // one mallet is needed for the melody: no bass inside a roll or right beside a quick note
      if (!bars.has(key) || key >= top - 2 || sung.filter((s) => Math.abs(s - t) < 0.17 && Math.abs(s - t) > 0.01).length) continue;
      raw.push({ t, key, v: 0.46, low: true });
    }
  }
  raw.sort((a, b) => a.t - b.t || a.key - b.key);
  // which mallet: by turns, but without crossing, and of two together the one further left goes to the left
  const hits: Hit[] = [], busy = { L: -9, R: -9 }, where = { L: -0.15, R: 0.15 };
  raw.forEach((n, i) => {
    const x = bars.get(n.key)!.at.x, pair = raw[i + 1] && raw[i + 1].t - n.t < 0.02 ? 1 : i && n.t - raw[i - 1].t < 0.02 ? -1 : 0;
    const cost = (h: 'L' | 'R') => { const other = h === 'L' ? where.R : where.L, cross = h === 'L' ? x - other : other - x; return Math.max(0, 0.24 - (n.t - busy[h])) * 6 + Math.abs(x - where[h]) * 0.6 + Math.max(0, cross + 0.02) * 5 + (n.t - busy[h] < 0.09 ? 9 : 0); };
    const other = pair ? bars.get(raw[i + pair].key)!.at.x : 0, hand = pair ? (x < other || (x === other && pair === 1) ? 'L' : 'R') : cost('L') < cost('R') ? 'L' : 'R';
    busy[hand] = n.t; where[hand] = x;
    hits.push({ t: n.t, key: n.key, v: n.v, hand });
  });
  return { name: tune.name, by: tune.by, hits, length: tune.length * beat + 1.6 };
}

const HEAD = new THREE.Vector3(), TIP = new THREE.Vector3(), NEXT = new THREE.Vector3(), D = new THREE.Vector3(), G = new THREE.Vector3(), K = new THREE.Vector3(), S = new THREE.Vector3(), P = new THREE.Vector3(), O = new THREE.Vector3(), M = new THREE.Matrix4(), X = new THREE.Vector3(), Z = new THREE.Vector3(), AXIS = new THREE.Vector3();

/** Two mallets over a row of notes. The sound starts when the head arrives. */
export class Mallets {
  private part: Part | null = null;
  private hits: Hit[] = [];
  private next = 0;
  private t = 0;
  private heads = { L: new THREE.Vector3(), R: new THREE.Vector3() };
  private axes = { L: new THREE.Vector3(0, 0, 1), R: new THREE.Vector3(0, 0, 1) };
  private fresh = true;

  constructor(readonly bars: Map<number, Bar>, private sound: Sampler, private stick: Stick) {}

  get playing(): Part | null { return this.part; }
  begin(part: Part): void { this.sound.hush(); this.part = part; this.hits = part.hits; this.next = 0; this.t = -1.2; }
  free(): void { this.part = null; this.hits = []; this.next = 0; this.t = 0; }
  rest(): void { this.free(); this.fresh = true; }

  /** By oneself: the nearer mallet goes there; it needs a moment to come down, and the note sounds when it does. */
  note(key: number, v = 0.8): void {
    const bar = this.bars.get(key);
    if (!bar) return;
    const last = (h: 'L' | 'R') => { for (let i = this.hits.length - 1; i >= 0; i--) if (this.hits[i].hand === h) return this.hits[i].t; return -9; };
    const x = bar.at.x, l = last('L'), r = last('R'), near = (h: 'L' | 'R', at: number) => Math.abs(x - this.heads[h].x) + Math.max(0, 0.16 - (this.t - at)) * 4 + (h === 'L' ? Math.max(0, x - this.heads.R.x) : Math.max(0, this.heads.L.x - x)) * 1.2;
    const hand = near('L', l) < near('R', r) ? 'L' : 'R', soon = 0.035;
    if (this.hits.length > 60) this.hits.splice(0, 40);
    this.hits.push({ t: this.t + soon, key, v, hand });
    this.sound.play(key, v, { delay: soon, pan: x * 0.5 });
  }

  run(dt: number): boolean {
    this.t += dt;
    if (!this.part) return false;
    while (this.next < this.hits.length && this.hits[this.next].t <= this.t + 0.12) { const h = this.hits[this.next++]; this.sound.play(h.key, h.v * (0.93 + Math.random() * 0.12), { delay: h.t - this.t, pan: this.bars.get(h.key)!.at.x * 0.5 }); }
    if (this.t > this.part.length) { this.part = null; this.hits = []; return false; }
    return true;
  }

  /** After `run`: arms and mallets. `at`: the instrument in the world; `props`: the two mallets, placed in the world. */
  hands(dt: number, body: Character, at: THREE.Matrix4, props: Record<'L' | 'R', Held>, weight: number, size: number): void {
    for (const side of ['L', 'R'] as const) {
      const t = this.t, s = side === 'L' ? -1 : 1, st = this.stick;
      let last: Hit | null = null, next: Hit | null = null;
      for (const h of this.hits) { if (h.hand !== side) continue; if (h.t <= t) last = h; else { next = h; break; } }
      // waiting: low over the middle of the notes, a hand's breadth to its side
      const rest = this.bars.get(side === 'L' ? this.low : this.high)!;
      const a = last ? this.bars.get(last.key)! : rest, b = next && next.t - t < 0.9 ? this.bars.get(next.key)! : last && t - last.t < 1.1 ? a : rest;
      const since = last ? t - last.t : 9, until = next ? next.t - t : 9, gap = last && next ? next.t - last.t : 1.2;
      const u = next && next.t - t < 0.9 ? (last ? smooth(last.t + Math.min(0.05, gap * 0.2), next.t - Math.min(0.03, gap * 0.15), t) : smooth(0.5, 0.05, until)) : last && t - last.t < 1.1 ? 1 : smooth(1.1, 1.8, since);
      TIP.lerpVectors(a.at, b.at, u); O.lerpVectors(a.up, b.up, u).normalize();
      const high = Math.min(0.13, 0.025 + gap * 0.24), up = next || last ? high * smooth(0.0, Math.min(0.12, gap * 0.45), since) * smooth(0, Math.min(0.11, gap * 0.45), until) : high;
      if (st.hammer) {          // it comes at the bell from the front, a little from above where the bell hangs low, and falls back from it
        AXIS.copy(O).setY(O.y + THREE.MathUtils.clamp((1.18 - TIP.y) * 1.5, -0.3, 0.75)).normalize();
        HEAD.copy(TIP).addScaledVector(AXIS, st.round + 0.001 + Math.max(up, last || next ? 0 : 0.10) * 1.25);
      } else HEAD.copy(TIP).addScaledVector(O, st.round + 0.001).add(NEXT.set(0, Math.max(up, last || next ? 0 : 0.05), 0));
      const h = this.heads[side].lerp(HEAD, this.fresh ? 1 : 1 - Math.exp(-dt * (until < 0.05 || since < 0.03 ? 90 : 30)));
      // the wrist: behind the head and to its own side, lifting less than the head does
      const lift = h.y - TIP.y, pitch = st.steep - lift * 2.6;
      // (with the two heads close together the sticks come in from the sides, so that the hands keep clear of each other)
      const close = 1 - smooth(0.02, 0.26, (this.heads.R.x - this.heads.L.x));
      D.set(-s * (0.30 + (0.055 / st.long) * 1.5 * close) + (h.x - s * 0.12) * 0.25, 0, -1).normalize().multiplyScalar(Math.cos(pitch)); D.y = -Math.sin(pitch); D.normalize();
      if (st.hammer) { this.axes[side].lerp(AXIS, this.fresh ? 1 : 1 - Math.exp(-dt * 20)); AXIS.copy(this.axes[side]).normalize(); D.set(-s * (0.22 + 0.5 * close), 1, 0).addScaledVector(AXIS, 0); D.addScaledVector(AXIS, -D.dot(AXIS)).normalize(); }
      G.copy(h).addScaledVector(D, -st.long);
      // palm down, the stick across it from the heel of the hand to the forefinger
      X.set(-D.z, 0, D.x).multiplyScalar(-s).normalize();          // inwards
      K.copy(D).multiplyScalar(0.80).addScaledVector(X, -0.60).normalize(); S.copy(D).multiplyScalar(0.60).addScaledVector(X, 0.80); S.addScaledVector(K, -S.dot(K)).normalize();
      // (a hammer stands up out of the fist: the knuckles go to the bell)
      if (st.hammer) { S.copy(D); K.copy(AXIS).negate().addScaledVector(X, 0.45); K.addScaledVector(S, -K.dot(S)).normalize(); }
      const world = P.copy(G).applyMatrix4(at);
      Z.copy(D).transformDirection(at);
      const prop = props[side];
      const stick = S.transformDirection(at), knuckles = K.transformDirection(at);
      O.set(s * -0.75, -0.9, -0.35); body.root.getWorldQuaternion(prop.quaternion); O.applyQuaternion(prop.quaternion);
      body.reach(side, world, { stick, knuckles, weight, bend: O });
      body.fingers(side, 0.92, weight);
      // the mallet itself: its grip in the hand as it came to be, its head where it was meant to be
      body.hand(side, G);
      NEXT.copy(h).applyMatrix4(at);
      if (weight < 0.98) NEXT.lerpVectors(NEXT.copy(G).addScaledVector(Z, st.long), HEAD.copy(h).applyMatrix4(at), weight);
      Z.subVectors(NEXT, G).normalize();
      if (st.hammer) { O.copy(AXIS).transformDirection(at); X.crossVectors(Z, O).normalize(); } else X.crossVectors(Z, knuckles).normalize();
      O.crossVectors(X, Z);
      M.makeBasis(X, Z, O).setPosition(NEXT.addScaledVector(Z, -st.long));
      prop.matrixAutoUpdate = false; prop.matrix.copy(M); prop.matrixWorldNeedsUpdate = true;
    }
    this.fresh = false;
  }
  private get low(): number { return (this.lowKey ??= this.along(0.36)); }
  private get high(): number { return (this.highKey ??= this.along(0.62)); }
  /** The note that far from the left end. */
  private along(part: number): number { const k = [...this.bars.keys()].sort((a, b) => this.bars.get(a)!.at.x - this.bars.get(b)!.at.x); return k[Math.floor(k.length * part)]; }
  private lowKey?: number;
  private highKey?: number;
}
