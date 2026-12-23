import * as THREE from 'three';
import { Leg, Skeleton } from './Pose';
import { Mover } from './motion';

const T = new THREE.Vector3(), F = new THREE.Quaternion(), A = new THREE.Quaternion(), B = new THREE.Quaternion(), E = new THREE.Euler();
const sin = Math.sin, cos = Math.cos, PI2 = Math.PI * 2;
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, step = THREE.MathUtils.smoothstep;
const frac = (x: number) => x - Math.floor(x);
const turn = (q: THREE.Quaternion, pitch: number, yaw = 0, roll = 0) => q.setFromEuler(E.set(pitch, yaw, roll, 'YXZ'));
const now = (t: number, every: number, long: number, seed: number) => { const n = Math.floor(t / every), r = frac(sin((n + seed * 7.3) * 127.1) * 43758.5), u = (t - n * every - r * (every - long)) / long; return u > 0 && u < 1 ? sin(u * Math.PI) ** 2 : 0; };

// ================================================================================================= on the ground

export interface WalkerSpec {
  /** length of a step pair in leg lengths, standing start and per unit of speed */
  stride: [number, number]; lift: number;
  /** how far body, neck and head turn down to feed */
  down: [number, number, number];
  /** bends of the further neck joints when feeding (flamingos) */
  curl?: [number, number];
  /** height of the beak when feeding: flamingos stand in water */
  dip?: number;
  /** how far the head jerks back and forth with the steps */
  nod: number;
  /** pecks quickly and looks up again (hens), or keeps the beak down and sweeps it about (flamingos) */
  peck?: boolean;
  /** turning angles of the lifted leg of one that rests on the other */
  rest?: [number, number];
  crouch: number;
}

export class Walker extends Mover {
  protected legs: Leg[]; protected j: Record<string, number>; protected len: number;
  /** how far the feeding pose has to be taken for the beak to touch the ground */
  private full = 1;

  constructor(skel: Skeleton, mouth: THREE.Vector3, seed: number, private spec: WalkerSpec) {
    super(skel, mouth, seed);
    this.j = Object.fromEntries(skel.names.map((n, i) => [n, i]));
    this.legs = ['l', 'r'].map((s) => new Leg(skel, [`leg_${s}`, `shin_${s}`, `foot_${s}`], [-1, 0], false, 2.3));
    this.len = skel.pos(this.j.leg_l).y; this.eyes = skel.pos(this.j.head).y;
    for (this.full = 0.5; this.full < 1.6; this.full += 0.02) {
      const { q } = this.pose, d = spec.down, k = this.full, c = spec.curl;
      this.pose.t[this.j.body].y = -this.len * spec.crouch * 0.25 * k;
      turn(q[this.j.body], d[0] * k); turn(q[this.j.neck], d[1] * k); turn(q[this.j.head], d[2] * k); if (c) { turn(q[this.j.neck2], c[0] * k); turn(q[this.j.neck3], c[1] * k); }
      this.pose.solve();
      if (this.pose.point(this.j.head, mouth, T).y < (spec.dip ?? 0) + 0.01 * this.eyes) break;
    }
  }

  protected move(dt: number, v: number, w: number): void {
    const { pose, spec, j, len: L, mood: k, time: t, seed } = this, q = pose.q;
    const speed = Math.max(Math.abs(v), Math.abs(w) * L * 0.45), s = speed / Math.sqrt(9.81 * L);
    this.going += ((speed > 0.01 ? 1 : 0) - this.going) * (1 - Math.exp(-dt * 9));
    const g = this.going, run = step(s, 0.7, 1.4) * g, stride = L * (spec.stride[0] + spec.stride[1] * s), rate = speed / stride, before = this.phase;
    this.phase = frac(this.phase + rate * dt); if (g < 0.02) this.phase = 0.1;
    const p = this.phase, a = p * PI2, duty = mix(0.62, 0.42, run), one = k.oneLeg * (1 - g), low = Math.max(k.lie, k.sit) * (1 - one);
    const awake = 1 - k.sleep, breathe = sin(t * 1.9 + seed * 9);

    // pecking: down in a flash, up again to look about; a flamingo keeps its head down
    const tap = spec.peck ? k.eat * (0.35 + 0.65 * Math.max(0, sin(t * 2.1 + seed)) ** 0.4) * (0.72 + 0.28 * Math.sign(sin(t * 13)) * Math.abs(sin(t * 13)) ** 0.5) * this.full : k.eat * this.full;
    const y = g * L * (-0.03 + 0.035 * cos(2 * a + 0.4)) - L * (spec.crouch * 0.25 * tap + low * spec.crouch);
    pose.t[j.body].set(one * -this.legs[0].foot.x * 0.55, y + breathe * 0.002 * L, 0);
    const bp = spec.down[0] * tap - 0.10 * k.alert + 0.16 * run + low * 0.05, roll = g * 0.06 * (1 - run) * sin(a) - one * 0.02;
    turn(q[j.body], bp, g * 0.05 * cos(a), roll);
    pose.s[j.body] = 1 + 0.006 * breathe + 0.05 * k.happy * Math.abs(sin(t * 20)) * 0.4;
    // the head stays where it is while the body walks on under it, then jerks ahead: twice a stride
    const saw = frac(p * 2 + 0.2), nod = g * (1 - run) * spec.nod * (saw < 0.3 ? mix(-1, 1, step(saw, 0, 0.3)) : mix(1, -1, (saw - 0.3) / 0.7));
    // birds look about in little jerks, one eye at a time
    const beat = Math.floor(t * 0.9 + seed * 13), jerk = (n: number) => frac(sin((n + seed * 31) * 91.7) * 9631.3) * 2 - 1, u = step(frac(t * 0.9 + seed * 13), 0, 0.12), glance = mix(jerk(beat - 1), jerk(beat), u) * 0.75 * (1 - tap) * (1 - g * 0.7) * (this.look ? 0.25 : 1) * awake;
    const doze = k.sleep, yaw = this.yaw * awake * (1 - tap) + glance + doze * (spec.curl ? 2.2 : 0.4), pitch = this.pitch * awake * (1 - tap) - bp * (1 - tap);
    const sweep = spec.peck ? 0 : k.eat * 0.35 * sin(t * 0.9 + seed);
    const seg = spec.curl ? 3 : 1;
    turn(q[j.neck], spec.down[1] * tap + pitch * 0.4 + (spec.curl ? nod * 0.3 : nod) + doze * (spec.curl ? 0.2 : -0.35), yaw * 0.45 / seg + sweep, 0);
    if (spec.curl) {
      turn(q[j.neck2], spec.curl[0] * tap - nod * 0.5 + 0.03 * sin(t * 0.7 + seed) + doze * 0.35, yaw * 0.3, 0); turn(q[j.neck3], spec.curl[1] * tap + nod * 0.4 + doze * 0.5, yaw * 0.3, 0);
      turn(q[j.head], spec.down[2] * tap + pitch * 0.5 - nod * 0.2 + k.eat * 0.05 * sin(t * 9), yaw * 0.35, 0);
    } else {
      pose.t[j.head].z = nod * 0.10 * L; pose.t[j.neck].z = nod * 0.05 * L; pose.t[j.head].y = -doze * 0.16 * L;
      turn(q[j.head], spec.down[2] * tap + pitch * 0.6 - nod * 0.8 + doze * 0.45, yaw * 0.55, now(t, 4.7, 1.4, seed) * 0.3 * jerk(beat + 5) * awake);
    }
    if (j.tail !== undefined) turn(q[j.tail], -0.10 * tap + 0.05 * sin(2 * a) * g + 0.03 * sin(t * 1.1 + seed), 0.05 * sin(a) * g + now(t, 9, 0.7, seed) * 0.25 * sin(t * 26), 0);
    if (j.tail2 !== undefined) turn(q[j.tail2], 0.07 * sin(2 * a - 0.8) * g + 0.04 * sin(t * 1.4 + seed), 0.07 * sin(a - 0.6) * g, 0);
    if (j.fold_l !== undefined) for (const [n, m] of [['fold_l', 1], ['fold_r', -1]] as const) turn(q[j[n]], 0, 0, m * (0.05 * run + 0.35 * k.spread * (0.6 + 0.4 * sin(t * 24)) + 0.12 * now(t, 13, 0.5, seed)));
    pose.solve();

    this.stepped = false;
    for (let i = 0; i < 2; i++) {
      const leg = this.legs[i], f = leg.foot, u = frac(p + (i ? 0.5 : 1));
      if (g > 0.3 && frac(before + (i ? 0.5 : 1)) > u) this.stepped = true;
      let along: number, raise = 0, toe = 0;
      if (u < duty) { const c = u / duty; along = 0.5 - c; toe = step(c, 0.7, 1) * 0.6; }
      else { const c = (u - duty) / (1 - duty); along = -0.5 + c - sin(c * PI2) / PI2; raise = sin(Math.min(1, c * 1.1) * Math.PI) * (1 - 0.2 * c); toe = mix(1.1, -0.1, step(c, 0.25, 0.9)) * (1 - step(c, 0.9, 1)); }
      const hold = speed > 1e-4 ? duty / rate : 0;
      T.set(f.x * (1 - 0.35 * g) + w * f.z * along * hold * g, f.y + raise * spec.lift * L * (1 + 0.5 * run) * g, f.z + (v - w * f.x) * along * hold * g);
      if (i === 0 && one > 0.001 && spec.rest) {
        // folded up under the body, by angles rather than by a place to reach
        leg.reach(pose, T, turn(F, 0));
        q[leg.chain[0]].slerp(turn(A, spec.rest[0]), one); q[leg.chain[1]].slerp(turn(A, spec.rest[1]), one); q[leg.chain[2]].slerp(turn(A, 0.9), one);
      } else leg.reach(pose, T, turn(F, toe * g));
    }
    pose.solve();
  }
}

// ================================================================================================= the blue-footed booby

const ALONG = new THREE.Vector3(0, 0.62, 0.78), OUTWARD = new THREE.Vector3(0, 0.78, -0.62);

/**
 * A booby: waddles, lifts its blue feet one after the other to show them (`raise`, or in time with a dance), and points
 * to the sky with beak, tail and wing tips (`spread`). In the air it beats its long wings or glides, and folds them
 * back for the plunge (`tuck`). It has a folded and an open pair of wings, like the macaw.
 */
export class BoobyMover extends Walker {
  /** how high each foot is held, left and right, 0..1 */
  readonly raise: [number, number] = [0, 0];
  /** wings laid back for a dive, 0..1; nose up or down and lean in flight; how hard the wings work; how far the beak is open */
  tuck = 0; climb = 0; bank = 0; effort = 1; call = 0;
  /** shakes its head (-1..1), nods (0..1) */
  shake = 0; nod = 0;
  private beat = 0; private open = 0;

  /** Where the tip of its beak is in the world. */
  beak(out: THREE.Vector3): THREE.Vector3 { return this.pose.toWorld(this.pose.point(this.j.head, this.mouth, out)); }

  protected move(dt: number, v: number, w: number): void {
    super.move(dt, v, w);
    const { pose, j, mood: k, time: t, seed } = this, q = pose.q, fly = k.fly, ground = 1 - fly, sky = k.spread * ground;
    const still = 1 - this.going, dance = k.groove * ground * still;
    // the dance: a foot on every beat, held a moment at the top
    const n = Math.floor(this.beats), u = this.beats - n, up = step(u, 0, 0.35) * (1 - step(u, 0.55, 0.95)) * dance, left = ((n % 2) + 2) % 2 === 0;
    const l = Math.max(this.raise[0] * ground, left ? up : 0), r = Math.max(this.raise[1] * ground, left ? 0 : up), lean = l - r;
    pose.t[j.body].x -= lean * 0.030; pose.t[j.body].y += (0.006 * Math.max(l, r) - 0.004 * sky);
    const pitch = 0.30 * sky + fly * (0.86 + 0.1 * this.tuck - this.climb), waddle = this.going * ground * 0.11 * sin(this.phase * PI2);
    q[j.body].multiply(turn(A, pitch, 0, lean * 0.15 + waddle));
    if (fly > 0.001) q[j.body].premultiply(about(A, FORWARD, this.bank * fly));
    // neck and head: proud in the dance, straight up when it points to the sky, stretched out ahead in flight
    const proud = 0.16 * Math.max(l, r, dance), nod = proud * lean * 0.6;
    q[j.neck].multiply(turn(A, -0.55 * sky + 0.20 * fly - proud, 0, -lean * 0.10)); q[j.neck2].multiply(turn(A, -0.50 * sky + 0.28 * fly - proud * 0.4 + 0.10 * k.eat, 0, -lean * 0.06 + nod));
    q[j.head].multiply(turn(A, -0.72 * sky - 1.22 * fly + proud * 1.9 * (1 - sky) + 0.5 * this.nod, 0.55 * this.shake, lean * 0.12));
    turn(q[j.jaw], this.call * 0.34 + 0.04 * now(t, 9, 0.5, seed));
    q[j.tail].multiply(turn(A, 0.80 * sky + 0.16 * fly + this.climb * fly * 0.3));

    // ---- wings
    const wings = Math.max(fly, k.spread);
    this.open += ((wings > 0.25 ? 1 : 0) - this.open) * (1 - Math.exp(-dt * 14));
    const o = this.open, work = (1 - k.glide) * (1 - this.tuck) * fly;
    this.beat = frac(this.beat + mix(2.6, 3.6, clamp(this.effort - 0.6, 0, 1)) * dt * (work > 0.05 ? 1 : 0.3));
    const a = this.beat * PI2, down = cos(a), draw = Math.max(0, sin(a)) * work, shiver = sky * 0.03 * sin(t * 21), back = 0.95 * this.tuck * fly;
    pose.t[j.body].y += work * 0.03 * sin(a + 2.4);
    for (const [s, m] of [['_l', 1], ['_r', -1]] as const) {
      const w1 = j['wing1' + s], w2 = j['wing2' + s], w3 = j['wing3' + s];
      pose.s[j['fold' + s]] = Math.max(1e-4, 1 - o); pose.s[w1] = Math.max(1e-4, step(o, 0.05, 0.8));
      const lift = 0.06 + 0.60 * down * work + 0.10 * k.glide * fly, half = 0.35 * (1 - wings);
      about(q[w1], ALONG, m * (lift * fly + (0.55 + shiver) * sky)).multiply(about(A, OUTWARD, m * (0.12 * draw + back * 0.9 + 0.35 * sky + half))).multiply(about(B, SIDE, -0.20 * sin(a) * work - 0.75 * sky));
      about(q[w2], ALONG, m * (0.34 * cos(a - 0.8) * work - 0.05 * fly + 0.10 * sky)).multiply(about(A, OUTWARD, m * -(0.26 * draw + back * 0.5 + 0.55 * sky + half)));
      about(q[w3], ALONG, m * (0.42 * cos(a - 1.4) * work + 0.28 * sky)).multiply(about(A, OUTWARD, m * (0.55 * draw + back * 1.3 + 0.75 * sky + half * 2)));
    }
    pose.solve();

    // ---- feet: put down where they stand, held up with the web spread towards whoever looks, or drawn up under the tail
    for (let i = 0; i < 2; i++) {
      const leg = this.legs[i], f = leg.foot, h = i ? r : l, m = i ? -1 : 1;
      if ((this.going < 0.3 && k.oneLeg < 0.02) || h > 0.01) {
        T.set(f.x + m * 0.020 * h, f.y + 0.085 * h, f.z + 0.050 * h);
        leg.reach(pose, T, turn(F, -0.95 * h, m * 0.42 * h, m * 0.12 * h));
      }
      if (fly > 0.001) { q[leg.chain[0]].slerp(turn(A, 0.95), fly); q[leg.chain[1]].slerp(turn(A, 0.35), fly); q[leg.chain[2]].slerp(turn(A, 0.95), fly); }
    }
    pose.solve();
  }
}

// ================================================================================================= the macaw

/** the way the body points when it sits, and the back of it; flying, the body is tipped forward by `LEVEL` */
const FORE = new THREE.Vector3(0, 0.9, 0.43).normalize(), BACK = new THREE.Vector3(0, 0.43, -0.9).normalize(), SIDE = new THREE.Vector3(1, 0, 0);
const LEVEL = Math.atan2(0.9, 0.43);
const about = (q: THREE.Quaternion, ax: THREE.Vector3, a: number) => q.setFromAxisAngle(ax, a);

/**
 * A macaw: sits and looks about, climbs from foot to foot, tidies its feathers, nods and calls; flies with deep quick
 * beats and long glides. The model carries folded and open wings; one pair is shrunk away while the other shows.
 */
export class MacawMover extends Mover {
  private j: Record<string, number>;
  /** where in the wing beat it is, 0..1, and set for a frame at each downstroke */
  beat = 0; flapped = false;
  /** how hard it works its wings */
  effort = 1;
  /** nose up or down and lean in flight, for the body to follow */
  climb = 0; bank = 0;
  /** how much of the mouth is open: calling */
  call = 0;
  private climbNow = 0; private bankNow = 0; private open = 0;

  constructor(skel: Skeleton, mouth: THREE.Vector3, seed: number) {
    super(skel, mouth, seed);
    this.j = Object.fromEntries(skel.names.map((n, i) => [n, i])); this.eyes = skel.pos(this.j.head).y;
  }

  protected move(dt: number, v: number, w: number): void {
    const { pose, j, mood: k, time: t, seed } = this, q = pose.q;
    const fly = k.fly, wings = Math.max(fly, k.spread), awake = 1 - k.sleep, sitting = 1 - fly;
    this.climbNow += (this.climb - this.climbNow) * (1 - Math.exp(-dt * 5)); this.bankNow += (this.bank - this.bankNow) * (1 - Math.exp(-dt * 4));
    const rate = mix(4.6, 6.4, clamp(this.effort - 0.6, 0, 1)), before = this.beat;
    this.beat = frac(this.beat + rate * dt * (1 - 0.8 * k.glide)); this.flapped = wings > 0.5 && k.glide < 0.5 && this.beat < before;
    const a = this.beat * PI2, power = (1 - k.glide) * mix(0.75, 1.15, clamp(this.effort - 0.5, 0, 1));

    // walking along a branch or on the ground: a waddle
    const speed = Math.abs(v) + Math.abs(w) * 0.05; this.going += ((speed > 0.01 && fly < 0.3 ? 1 : 0) - this.going) * (1 - Math.exp(-dt * 8));
    this.phase = frac(this.phase + speed / 0.13 * dt); const g = this.going, p = this.phase * PI2;

    // ---- the body
    const breathe = sin(t * 2.1 + seed * 9), shift = now(t, 8, 1.6, seed) * sitting * awake * (1 - k.groove), dip = k.groove * sitting * (0.5 + 0.5 * cos(this.beats * PI2)), sway = k.groove * sitting * cos(this.beats * Math.PI), bobbing = k.happy * sitting;
    const preen = k.preen * sitting * (0.85 + 0.15 * sin(t * 7)), side = sin(Math.floor(t / 6.5) * 2.4 + seed * 5) > 0 ? 1 : -1;
    pose.t[j.body].set((0.006 * sin(t * 0.9 + seed) + 0.010 * shift + g * 0.010 * sin(p)) * sitting, breathe * 0.0008 + (0.012 * bobbing * sin(t * 9) + 0.010 * k.groove - 0.022 * dip - 0.010 * k.sleep - 0.008 * k.sit) * sitting + wings * (1 - k.glide) * 0.016 * sin(a + 2.4) * power, 0);
    const pitch = (LEVEL + this.climbNow - 0.05) * fly + sitting * (0.05 * k.eat + 0.55 * k.eat * k.eat + 0.10 * bobbing * sin(t * 9 + 1) + 0.26 * dip - 0.06 * k.alert + 0.35 * k.spread + g * 0.14);
    turn(q[j.body], pitch + 0.05 * sin(a + 1) * fly * power, g * 0.12 * cos(p), (g * 0.13 * sin(p) + shift * 0.09 + sway * 0.13) * sitting);
    if (fly > 0.001) q[j.body].premultiply(about(A, FORWARD, this.bankNow * fly));
    const fluff = Math.max(k.sleep * 0.6, k.preen * 0.5, now(t, 17, 0.9, seed) * (1 + 0.4 * sin(t * 40)));
    pose.s[j.body] = 1 + 0.006 * breathe + 0.035 * fluff * sitting;

    // ---- neck and head: level in flight, looking about in jerks when sitting
    const beatN = Math.floor(t * 0.75 + seed * 13), jerk = (n: number) => frac(sin((n + seed * 31) * 91.7) * 9631.3) * 2 - 1, u = step(frac(t * 0.75 + seed * 13), 0, 0.13);
    const free = sitting * awake * (1 - k.preen) * (1 - k.eat) * (1 - 0.8 * k.groove), look = mix(jerk(beatN - 1), jerk(beatN), u), cock = mix(jerk(beatN + 40), jerk(beatN + 41), u);
    const yaw = this.yaw * free + (this.look ? 0.2 : 0.95) * look * free + preen * side * 2.0, roll = (cock * 0.28 + k.pet * 0.5 * sin(t * 1.3 + seed)) * free - sway * 0.34;
    const np = -LEVEL * 0.42 * fly - pitch * sitting * 0.35 + this.pitch * 0.35 * free + preen * 0.15 + 0.45 * k.eat - 0.1 * k.alert + 0.25 * k.sleep;
    const hp = -LEVEL * 0.42 * fly - pitch * sitting * 0.3 + this.pitch * 0.55 * free + preen * 0.55 + 0.35 * k.eat * (1 + 0.25 * sin(t * 10)) + 0.35 * k.sleep + 0.16 * bobbing * sin(t * 9 - 0.8) + 0.42 * dip - 0.16 * k.groove * sitting - this.call * 0.22 + 0.10 * look * free + k.pet * 0.28;
    turn(q[j.neck], np, yaw * 0.45, roll * 0.3); turn(q[j.head], hp, yaw * 0.55, roll);
    turn(q[j.jaw], this.call * 0.55 + k.eat * 0.22 * Math.max(0, sin(t * 10 + 1)) + preen * 0.12 * Math.max(0, sin(t * 17)) + 0.05 * now(t, 9, 0.5, seed));

    // ---- tail: hangs when sitting, streams behind in flight and steers
    turn(q[j.tail], fly * (0.30 - 0.06 * this.climbNow - 0.05 * sin(a + 0.4) * power) + sitting * (0.08 * bobbing * sin(t * 9) - 0.16 * dip - 0.30 * k.eat + 0.05 * shift), sitting * (now(t, 7, 0.6, seed + 3) * 0.22 * sin(t * 24)) , fly * this.bankNow * 0.35);

    // ---- wings
    this.open += ((wings > 0.35 ? 1 : 0) - this.open) * (1 - Math.exp(-dt * 16));
    const o = this.open, tuck = 1 - step(wings, 0.35, 0.95);
    // a beat: the arm leads, the hand follows; on the way up the wing is drawn in and half folded, on the way down stretched
    const down = cos(a), updraw = Math.max(0, sin(a)) * power;
    for (const [s, m] of [['_l', 1], ['_r', -1]] as const) {
      const fold = j['fold' + s], w1 = j['wing1' + s], w2 = j['wing2' + s], w3 = j['wing3' + s];
      pose.s[fold] = Math.max(1e-4, 1 - o); pose.s[w1] = Math.max(1e-4, mix(0.55, 1, 1 - tuck) * step(o, 0.05, 0.75));
      turn(q[fold], 0, 0, m * (0.05 * fluff + 0.16 * k.alert * k.happy * Math.abs(sin(t * 8)) + (preen > 0.1 && m === side ? 0.16 * preen : 0)));
      // raising a wing on the left turns it about the fore axis by a negative angle seen from behind; `lift` is up for both
      const lift = 0.10 + 0.62 * down * power + 0.16 * k.glide, wrist = (0.42 * cos(a - 0.9) - 0.10) * power + 0.06 * k.glide, tip = 0.5 * cos(a - 1.5) * power + 0.10 * k.glide;
      const back = 0.10 * k.glide + 0.42 * updraw + tuck * 0.9, twist = -0.22 * sin(a) * power;
      about(q[w1], FORE, m * lift).multiply(about(A, BACK, m * (back * 0.35 - 0.05))).multiply(about(B, SIDE, twist));
      about(q[w2], FORE, m * wrist * 0.6).multiply(about(A, BACK, m * -(back * 0.55)));
      about(q[w3], FORE, m * tip * 0.8).multiply(about(A, BACK, m * (back * 1.1)));
      // ---- feet: gripping when sitting, drawn up under the tail in flight
      const leg = j['leg' + s], shin = j['shin' + s], foot = j['foot' + s], step1 = g * Math.max(0, sin(p + (m > 0 ? 0 : Math.PI)));
      if (sitting > 0.001) {      // the feet stay on the perch while the body moves over them
        turn(q[leg], -pitch * sitting * 0.75 - step1 * 0.5, 0, 0); turn(q[shin], -pitch * sitting * 0.25 + step1 * 0.7, 0, 0);
      }
      turn(A, 1.0, 0, 0); q[leg].slerp(A, fly); turn(A, 0.75, 0, 0); q[shin].slerp(A, fly); turn(A, 0.9, 0, 0); q[foot].slerp(A, fly);
    }
    pose.solve();
  }
}
const FORWARD = new THREE.Vector3(0, 0, 1);
