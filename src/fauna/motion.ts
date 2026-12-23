import * as THREE from 'three';
import { ACTS, Extra, type ActId } from './acts';
import { Leg, Pose, Skeleton } from './Pose';

/** What an animal is doing, from 0 to 1 each; they run into one another smoothly, so nothing ever snaps. */
export interface Mood {
  sit: number; lie: number; sleep: number;
  /** head at the ground, feeding */
  eat: number;
  /** head up, ears pricked */
  alert: number;
  /** pleased: the tail wags, a bird fluffs up */
  happy: number;
  /** being stroked: leans into the hand with the eyes on it */
  pet: number;
  /** birds: standing on one leg, dozing */
  oneLeg: number;
  /** in the air (birds with open wings, others stretched out behind a jetpack) */
  fly: number;
  /** paddling at the surface of the water */
  swim: number;
  /** wings spread without flying off (balancing, showing off) */
  spread: number;
  /** wings held still: gliding instead of beating */
  glide: number;
  /** tidying the feathers */
  preen: number;
  /** in time with somebody's dance: `beat` of the mover */
  groove: number;
  /** lying rolled up, nose to tail */
  curl: number;
}
const MOODS = ['sit', 'lie', 'sleep', 'eat', 'alert', 'happy', 'pet', 'oneLeg', 'fly', 'swim', 'spread', 'glide', 'preen', 'groove', 'curl'] as const;
/** how fast each takes over, per second */
const PACE: Mood = { sit: 3.2, lie: 2.4, sleep: 1.2, eat: 3.5, alert: 6, happy: 5, pet: 4, oneLeg: 2, fly: 9, swim: 6, spread: 9, glide: 4, preen: 3, groove: 3, curl: 1.6 };
const none = (): Mood => ({ sit: 0, lie: 0, sleep: 0, eat: 0, alert: 0, happy: 0, pet: 0, oneLeg: 0, fly: 0, swim: 0, spread: 0, glide: 0, preen: 0, groove: 0, curl: 0 });

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const T = new THREE.Vector3(), P = new THREE.Vector3(), R = new THREE.Vector3(), F = new THREE.Quaternion(), A = new THREE.Quaternion(), B = new THREE.Quaternion(), E = new THREE.Euler();
const sin = Math.sin, cos = Math.cos, PI2 = Math.PI * 2;
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, step = THREE.MathUtils.smoothstep;
const frac = (x: number) => x - Math.floor(x);
/** pitch (nose down), yaw (to the left), roll (to the right side) */
const turn = (q: THREE.Quaternion, pitch: number, yaw = 0, roll = 0) => q.setFromEuler(E.set(pitch, yaw, roll, 'YXZ'));
/** a smooth bump that comes round now and then: `every` seconds apart, `long` seconds long */
const now = (t: number, every: number, long: number, seed: number) => { const n = Math.floor(t / every), r = frac(sin((n + seed * 7.3) * 127.1) * 43758.5), u = (t - n * every - r * (every - long)) / long; return u > 0 && u < 1 ? sin(u * Math.PI) ** 2 : 0; };

/** Where the player's camera is held while a picture is being composed: animals close by look into it. */
export const lens: { at: THREE.Vector3 | null } = { at: null };

/** Everything that moves an animal: how fast it goes and turns, what it looks at, its mood. The brain sets these, `update` makes the pose. */
export abstract class Mover {
  readonly pose: Pose;
  /** speed ahead, m/s, and turning to the left, rad/s */
  v = 0; w = 0;
  readonly want: Mood = none(); readonly mood: Mood = none();
  /** a place in the world to look at */
  look: THREE.Vector3 | null = null;
  /** steepness under the animal: nose down, and to the right side */
  readonly slope = { pitch: 0, roll: 0 };
  time: number;
  /** on open ground, where there is room for a tail */
  flat = true;
  /** beats of the dance it moves to, a whole number on every beat */
  beats = 0;
  /** 0..1 round a stride */
  phase = 0;
  /** set for one frame when a foot comes down */
  stepped = false;
  protected yaw = 0; protected pitch = 0; protected going = 0;
  private vNow = 0; private wNow = 0;

  constructor(readonly skel: Skeleton, readonly mouth: THREE.Vector3, readonly seed: number) { this.pose = new Pose(skel); this.time = seed * 97; }

  /** a small thing it does once through (acts.ts), how far into it it is, and to which side */
  act: ActId | null = null; actT = 0; actSide = 1;
  private actFade = 1; private actEnds = false;
  play(id: ActId, side = 1): void { this.act = id; this.actT = 0; this.actSide = side; this.actFade = 1; this.actEnds = false; }
  /** how far it is rolled over, radians */
  over = 0;
  /** Breaks it off, softly. */
  stop(): void { this.actEnds = true; }
  /** how much of the act shows, 0..1 */
  protected acting(): number {
    if (!this.act) return 0;
    const { long, soft = 0.35 } = ACTS[this.act];
    return step(this.actT, 0, soft) * (1 - step(this.actT, long - soft, long)) * step(this.actFade, 0, 1);
  }

  /** what the head is mounted on, for finding out where the look has to go */
  eyes = 0;

  update(dt: number): void {
    this.time += dt;
    if (this.act) { this.actT += dt; if (this.actEnds) this.actFade -= dt * 4; if (this.actFade <= 0 || this.actT >= ACTS[this.act].long) this.act = null; }
    for (const m of MOODS) this.mood[m] += (this.want[m] - this.mood[m]) * (1 - Math.exp(-dt * PACE[m]));
    this.vNow += (this.v - this.vNow) * (1 - Math.exp(-dt * 12)); this.wNow += (this.w - this.wNow) * (1 - Math.exp(-dt * 10));
    let yaw = 0, pitch = 0;
    const eye = lens.at && this.want.sleep < 0.5 && this.want.eat < 0.5 && lens.at.distanceToSquared(this.pose.place) < 64 ? lens.at : this.look;
    if (eye) {
      T.copy(eye).sub(this.pose.place).applyQuaternion(A.copy(this.pose.turn).conjugate());
      T.y -= this.eyes * this.pose.scale;
      yaw = Math.atan2(T.x, T.z); pitch = -Math.atan2(T.y, Math.hypot(T.x, T.z));
      if (Math.abs(yaw) > 2.4) yaw = 0;                       // behind: does not twist its neck
      yaw = clamp(yaw, -1.35, 1.35); pitch = clamp(pitch, -0.9, 0.9);
    }
    const k = 1 - Math.exp(-dt * 6);
    this.yaw += (yaw - this.yaw) * k; this.pitch += (pitch - this.pitch) * k;
    this.pose.reset();
    this.move(dt, this.vNow, this.wNow);
  }

  protected abstract move(dt: number, v: number, w: number): void;
}

// ================================================================================================= four legs

export interface FourSpec {
  /** length of a stride in leg lengths: standing start, and more per unit of speed */
  stride?: [number, number];
  lift?: number;
  /** rabbits: hind feet together, front feet together */
  hop?: boolean;
  /** how far the neck and the head turn down to feed, at most */
  down: [number, number];
  /** how far the shoulders sink to feed, radians of the whole body, and how much the neck is stretched */
  bow?: number; reach?: number;
  /** front feet and nose lowered while standing, for a model that was made in mid hop */
  settle?: { feet: number; pitch: number };
  /** how much of a look the neck takes, the head takes the rest */
  neck?: number;
  /** `tail`: how each part of it is raised and turned aside, so that it lies on the ground */
  sit?: { lean: number; drop: number; ahead: number; hind: number; out?: number; tail?: [number, number][] };
  /** lying: how far the body goes down, how much further the rump does (radians), and where the feet go */
  lie: { drop: number; tilt?: number; fore: number; hind: number; out: number; tail?: [number, number][] };
  /** rolled up asleep: how far hips, chest, neck, head and each part of the tail turn towards each other, the roll onto the outer side, and how far fore and hind feet are drawn in */
  coil?: { hips: number; chest: number; neck: number; head: number; tail: number; roll: number; /** further down, metres */ drop: number; fore: [number, number]; hind: [number, number] };
  /** asleep: how the neck goes down and the head levels out, chin on the ground */
  nap?: [number, number];
  /** how the tail is carried: up when on the move, and how wide it wags */
  tail?: { up: number; wag: number; sway: number };
  ears?: number;
  /** sleeps on its feet, one hind leg at rest: how far neck and head sink */
  stands?: [number, number];
  /** degrees of freedom in the back: how much it bends when galloping */
  spine?: number;
  /** a cat: long and supple */
  feline?: boolean;
  /** lying: how high the middle of the trunk is, and how high it is once rolled onto the back */
  trunk?: [number, number];
}

export class FourLegs extends Mover {
  private legs: Leg[]; private j: Record<string, number>; private len: number; private span: number;
  private feet = [0, 0, 0, 0];
  private gait = 0; private gallop = 0;
  private x = new Extra();
  /** a jump over something: how far through it is (0..1), null on the ground */
  leap: number | null = null;
  /** how far over the ground lies what it eats from (a rack, a trough, a hand), metres */
  floor = 0;
  private off = 0;

  constructor(skel: Skeleton, mouth: THREE.Vector3, seed: number, private spec: FourSpec) {
    super(skel, mouth, seed);
    const chain = (a: string, s: string) => [1, 2, 3, 4].map((k) => `${a}${k}_${s}`);
    // the elbow points back and the knee ahead; the wrist folds back and the hock ahead
    this.legs = [new Leg(skel, chain('h', 'l'), [1, -1]), new Leg(skel, chain('f', 'l'), [-1, 0.45]), new Leg(skel, chain('h', 'r'), [1, -1]), new Leg(skel, chain('f', 'r'), [-1, 0.45])];
    this.j = Object.fromEntries(skel.names.map((n, i) => [n, i]));
    const hip = skel.pos(this.j.h1_l), sh = skel.pos(this.j.f1_l);
    this.len = (hip.y + sh.y) / 2 - (this.legs[0].foot.y + this.legs[1].foot.y) / 2; this.span = sh.z - hip.z;
    this.eyes = skel.pos(this.j.head).y;
  }

  protected move(dt: number, v: number, w: number): void {
    const { pose, spec, len: L, j, mood: k, time: t } = this, q = pose.q;
    const x = this.x, e = this.acting(); if (e > 0) x.set(this.act!, this.actT, e, this.actSide, spec); else x.clear();
    if (k.groove > 0.01) x.groove(this.beats, k.groove, !!spec.feline, this.going);
    const speed = Math.max(Math.abs(v), Math.abs(w) * this.span * 0.75), s = speed / Math.sqrt(9.81 * L);
    const go = 1 - Math.exp(-dt * 7);
    this.going += ((speed > 0.03 ? 1 : 0) - this.going) * go;
    this.gait += (step(s, 0.5, 0.85) - this.gait) * go; this.gallop += (step(s, 1.35, 1.9) - this.gallop) * go;
    const g = this.going, trot = this.gait * (1 - this.gallop), run = spec.hop ? 1 : this.gallop;
    const st = spec.stride ?? [1.25, 1.35], stride = L * (st[0] + st[1] * s), rate = speed / stride;
    const before = this.phase;
    this.phase = frac(this.phase + rate * dt);
    if (g < 0.02) this.phase = 0.1;
    const p = this.phase, a = p * PI2, duty = spec.hop ? 0.42 : mix(mix(0.66, 0.5, this.gait), 0.36, this.gallop);
    // when each foot comes down (hind left, front left, hind right, front right): walk, then trot, then gallop
    const off = spec.hop ? [0, 0.52, 0.03, 0.47] : [0, mix(mix(0.25, 0.5, this.gait), 0.42, this.gallop), mix(0.5, 0.1, this.gallop), mix(mix(0.75, 1, this.gait), 0.55, this.gallop)];

    this.off += ((this.leap === null ? 0 : 1) - this.off) * (1 - Math.exp(-dt * (this.leap === null ? 16 : 12)));

    // ---- the body
    const air = k.fly, afloat = Math.max(air, k.swim), doze = spec.stands ? k.sleep * (1 - k.lie) : 0, lie = Math.max(k.lie, k.sleep - doze) * (1 - afloat), sit = (spec.sit ? k.sit : 0) * (1 - lie) * (1 - afloat), still = (1 - g) * (1 - lie);
    const walkBob = (1 - this.gait) * (1 - run), breathe = sin(t * mix(2.2, 1.3, k.sleep) + this.seed * 9);
    let y = g * L * (-0.02 + 0.014 * walkBob * cos(2 * a) + 0.03 * trot * cos(2 * a + 0.6) + (spec.hop ? 0.16 : 0.07) * run * sin(a - 0.9));
    let pitch = g * (0.012 * walkBob * sin(2 * a) + run * (spec.hop ? 0.16 : 0.085) * cos(a - 0.6)), bend = g * run * (spec.spine ?? 0.16) * sin(a - 0.35);
    const coil = spec.coil, c0 = coil ? k.curl * lie * (this.seed > 0.5 ? 1 : -1) : 0, cu = Math.abs(c0);
    const roll = g * 0.035 * (1 - run) * sin(a) + (this.seed > 0.5 ? 1 : -1) * (spec.lie.tilt ? 0.16 : 0.05) * k.sleep + still * 0.018 * sin(t * 0.7 + this.seed), swing = g * 0.05 * (1 - run) * cos(a);
    const tilt0 = lie * (spec.lie.tilt ?? 0);
    y -= lie * spec.lie.drop + this.span * sin(tilt0); pitch -= tilt0;
    let ahead = 0;
    if (spec.sit) { y -= sit * spec.sit.drop; pitch -= sit * spec.sit.lean; ahead = sit * spec.sit.ahead; }
    pitch += k.eat * (1 - lie) * (spec.bow ?? 0) + (spec.settle?.pitch ?? 0) * (1 - 0.6 * g);
    pitch += air * 0.04 * sin(t * 2.3 + this.seed) + k.swim * 0.05 * sin(t * 8.5);
    y += x.y * L - cu * (coil?.drop ?? 0); pitch += x.pitch;
    const lean = clamp(w * v * 0.05, -0.25, 0.25), curve = clamp(w * 0.16, -0.28, 0.28) * g;
    pose.t[j.hips].set(0, y + breathe * 0.004 * L * (1 - g), ahead);
    turn(q[j.hips], pitch + bend, -swing - curve + x.yaw - c0 * (coil?.hips ?? 0), roll - lean + x.roll - c0 * (coil?.roll ?? 0));
    turn(q[j.chest], -bend * 2 - pitch * 0.15 + k.pet * 0.02 + x.chestP, swing * 2 + curve * 2 + x.chestY + c0 * (coil?.chest ?? 0), -roll * 1.6 + x.chestR + c0 * (coil?.roll ?? 0) * 0.5);
    pose.s[j.chest] = 1 + 0.008 * breathe * (1 + lie);

    // ---- neck and head: level whatever the body does, looking, feeding, asleep
    const level = -(pitch + bend) + bend * 2 - x.chestP, share = spec.neck ?? 0.5, awake = 1 - k.sleep;
    const nod = g * (0.05 * walkBob * sin(2 * a + 0.8) + 0.03 * trot * sin(2 * a) + 0.05 * run * sin(a)) + still * 0.03 * sin(t * 0.9 + this.seed * 3);
    const glance = still * awake * (1 - k.eat) * (this.look ? 0.12 : 0.5) * (sin(t * 0.37 + this.seed * 5) * 0.6 + sin(t * 0.23 + this.seed) * 0.5);
    const up = -0.16 * k.alert * awake - 0.10 * run * g;
    const own = 1 - x.busy, yaw = (this.yaw * awake + glance) * (1 - 0.8 * k.eat) * own, tilt = k.pet * 0.22 * sin(t * 1.7 + this.seed) + k.happy * 0.10 * sin(t * 2.1);
    const down = Math.max(k.eat, k.sleep - doze), chew = k.eat * (0.05 * sin(t * 11) + 0.10 * Math.max(0, sin(t * 1.9 + this.seed)));
    const long = k.eat * (spec.reach ?? 0) * L; pose.t[j.head].copy(R.fromArray(this.skel.off, j.head * 3).normalize()).multiplyScalar(long);
    const ahead0 = -this.slope.pitch * 0.75 * afloat;          // it keeps its eyes on the way when the whole body is tipped
    let np = level * 0.65 + ahead0 * 0.5 + nod + up + this.pitch * share * awake * (1 - down) * own, hp = level * 0.35 + ahead0 * 0.5 - nod * 0.8 + this.pitch * (1 - share) * awake * (1 - down) * own - up * 0.6;
    if (doze > 0.001) { np += doze * spec.stands![0]; hp += doze * spec.stands![1]; }
    pose.solve();
    if (down > 0.01) {
      // turn neck and head down until the mouth is at the ground
      const ground = (k.sleep > k.eat ? 0.10 : 0.012) * L + 0.004 + this.floor, nap = spec.nap ?? [1.5, -1.3], z = (k.sleep - doze) / (k.sleep - doze + k.eat);
      const dn = mix(spec.down[0], nap[0], z), dh = mix(spec.down[1], nap[1], z);
      let lo = 0, hi = 1;
      for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (this.mouthAt(np + m * dn, hp + m * dh) > ground) lo = m; else hi = m; }
      np += lo * dn * down; hp += lo * dh * down;
    }
    // a long neck bends in two places
    const hN = j.neck2 !== undefined ? 0.5 : 1, nP = np - chew * 0.6 + x.neckP, nY = yaw * share + curve * 0.6 + x.neckY + c0 * (coil?.neck ?? 0), nR = tilt * 0.4 + x.neckR;
    turn(q[j.neck], nP * hN, nY * hN, nR * hN); if (j.neck2 !== undefined) turn(q[j.neck2], nP * (1 - hN), nY * (1 - hN), nR * (1 - hN));
    if (j.mane1 !== undefined) this.hair(dt, y, w * v, g * run);
    turn(q[j.head], hp + chew + x.headP, yaw * (1 - share) + curve * 0.4 + x.headY + c0 * (coil?.head ?? 0), tilt + x.headR);
    if (j.jaw !== undefined) turn(q[j.jaw], k.eat * 0.14 * Math.max(0, sin(t * 11 + 1)) + 0.09 * step(s, 1.2, 2) * g + k.happy * 0.10 * (0.6 + 0.4 * sin(t * 13)) + x.jaw);

    pose.shut = Math.max(step(k.sleep, 0.25, 0.85), awake * now(t, 4.3, 0.24, this.seed + 3), (spec.feline ? 0.75 : 0.35) * k.pet);

    // ---- ears and tail
    const ear = spec.ears ?? 0.4, back = air * (0.75 + 0.12 * sin(t * 17)) + k.swim * 0.25 + g * run * 0.5 - k.alert * 0.25 + k.pet * 0.45 + k.sleep * 0.3 + (this.act === 'shake' ? 0 : x.ears), flap = this.act === 'shake' ? x.ears : 0;
    for (const [n, m] of [['ear_l', 1], ['ear_r', -1]] as const) if (j[n] !== undefined) {
      const flick = now(t + m, 5.3, 0.28, this.seed + m) * awake;
      turn(q[j[n]], -(back + g * 0.10 * sin(2 * a + 1)) * ear, m * -flick * 0.8 * ear, -m * (flick * 0.9 + back * 0.5) * ear + flap);
    }
    const laid = (i: number, k: number) => !this.flat ? 0 : (spec.sit?.tail?.[i][k] ?? 0) * sit + (spec.lie.tail?.[i][k] ?? 0) * lie * (1 - Math.min(1, Math.abs(this.over)));
    const tl = spec.tail ?? { up: 0.1, wag: 0.3, sway: 0.12 }, wag = k.happy * tl.wag * sin(t * 15) + (1 - k.happy) * awake * (tl.sway * (0.4 + 0.6 * now(t, 7, 3, this.seed)) * sin(t * 2.4 + this.seed) + g * tl.sway * 0.7 * sin(a));
    const lift = tl.up * (g * 0.6 + k.alert * 0.5 + k.happy * 0.6) * (1 - lie) * (1 - afloat) - (lie + sit) * 0.12 + clamp(tl.up, -0.25, 0.25) * (air + 0.8 * k.swim);
    ['tail1', 'tail2', 'tail3'].forEach((n, i) => { if (j[n] !== undefined) turn(q[j[n]], (lift + x.tailUp * Math.sign(tl.up)) * (i ? 0.7 : 1) + (i ? 0.06 * sin(t * 1.3 - i + this.seed) : 0) + (i === 2 ? x.tip : 0) + laid(i, 0), laid(i, 1) * (1 - Math.min(1, Math.abs(x.tailSide) * 2)) * (1 - cu) - c0 * (coil?.tail ?? 0) + (wag + x.tailSide * (i && x.tailLag ? cos(i * x.tailLag) + 0.3 : 1)) * (i ? 0.8 : 1), 0); });
    pose.solve();

    // ---- the legs: feet stay where they are put
    this.stepped = false;
    const high = L * (spec.lift ?? 1) * (0.10 + 0.09 * this.gait + 0.10 * this.gallop + (spec.hop ? 0.05 : 0)), narrow = 1 - 0.28 * trot * g - 0.35 * run * g * (spec.hop ? 0 : 1);
    for (let i = 0; i < 4; i++) {
      const leg = this.legs[i], f = leg.foot, u = frac(p + 1 - off[i]);
      if (g > 0.3 && frac(before + 1 - off[i]) > u) this.stepped = true;
      let along: number, raise = 0, toe = 0, curl = 0;
      if (u < duty) { const c = u / duty; along = 0.5 - c; toe = step(c, 0.72, 1) * 0.5; }
      else {
        const c = (u - duty) / (1 - duty); along = -0.5 + c - sin(c * PI2) / PI2;
        raise = sin(Math.min(1, c * 1.08) * Math.PI) ** 0.9 * (1 - 0.25 * c); toe = mix(0.5, -0.12, step(c, 0.05, 0.8)) * (1 - step(c, 0.85, 1)); curl = sin(Math.PI * Math.min(1, c * 1.2)) * (leg.hind ? -0.45 : 1.0);
      }
      if (doze > 0.01 && leg.hind && (leg.side > 0) === (this.seed > 0.5)) { raise += doze * 0.42 * (1 - g); toe += doze * 0.85; }       // the tip of the hoof only
      const hold = speed > 1e-4 ? duty / rate : 0;         // seconds on the ground
      const fx = f.x * narrow;
      T.set(fx + w * f.z * along * hold * g, f.y + raise * high * g, f.z + (v - w * f.x) * along * hold * g);
      const rest = lie, sitting = leg.hind ? sit : 0;
      if (rest > 0.001) {
        const z = f.z + (leg.hind ? spec.lie.hind : spec.lie.fore), x = f.x + leg.side * spec.lie.out * (leg.hind ? 1.2 : 0.5);
        T.x = mix(T.x, x, rest); T.y = mix(T.y, f.y, rest); T.z = mix(T.z, z, rest);
      }
      if (cu > 0.001) {
        // rolled up: the feet go round with hips and shoulders, and in towards the belly
        const b = leg.hind ? j.hips : j.chest, yaw = c0 * (leg.hind ? -coil!.hips : coil!.chest - coil!.hips), [ix, iz] = leg.hind ? coil!.hind : coil!.fore, dir = Math.sign(c0);
        R.set(this.skel.rest[b * 3], 0, this.skel.rest[b * 3 + 2]);
        P.set(T.x - R.x, 0, T.z - R.z).applyAxisAngle(Y, yaw); P.x += pose.wp[b].x + dir * ix * cu * L; P.z += pose.wp[b].z + iz * cu * L;
        T.x = P.x; T.z = P.z;
      }
      if (sitting > 0.001) { T.z = mix(T.z, f.z + spec.sit!.hind, sitting); T.x = mix(T.x, f.x + leg.side * (spec.sit!.out ?? 0.02), sitting); T.y = mix(T.y, f.y, sitting); }
      if (!leg.hind && spec.settle) T.y -= spec.settle.feet;
      if (this.off > 0.01) {
        // over a fence: off the hind legs with the knees tucked up, stretched out behind, and the forelegs reach for the ground
        const u = this.leap ?? 1, tuck = leg.hind ? step(u, 0.22, 0.5) * (1 - step(u, 0.75, 1) * 0.5) : step(u, 0, 0.18) * (1 - step(u, 0.55, 0.9)), long = this.len * mix(0.96, leg.hind ? 0.72 : 0.60, tuck), top = leg.chain[0], up = leg.hind ? j.hips : j.chest;
        const swing = leg.hind ? mix(-0.62, -0.42, step(u, 0.4, 0.75)) + 0.5 * step(u, 0.8, 1) : mix(0.62, 0.30, step(u, 0.55, 1));
        R.set(this.skel.off[top * 3], this.skel.off[top * 3 + 1], this.skel.off[top * 3 + 2]).applyQuaternion(pose.wq[up]).add(pose.wp[up]);
        P.set(f.x * 0.9, R.y - long * cos(swing), R.z + long * sin(swing) + (i === 1 || i === 2 ? 0.05 : -0.02) * L);
        T.lerp(P, this.off); leg.reach(pose, T, turn(F, (leg.hind ? 1.1 * (1 - step(u, 0.8, 1)) : mix(0.1, 1.0, tuck)) * this.off), (leg.hind ? -0.2 : 0.7) * tuck * this.off); continue;
      }
      const c = x.feet[i];
      if (c.w > 0) {
        // the foot is wanted elsewhere: a little further on the ground, at the head, or in the air when it is on its back
        if (c.to === 'ground') P.set(T.x + c.x * L, T.y + c.y * L, T.z + c.z * L);
        else if (c.to === 'air') {
          const top = leg.chain[0], up = leg.hind ? j.hips : j.chest;
          P.fromArray(this.skel.off, top * 3).applyQuaternion(pose.wq[up]).add(pose.wp[up]);
          P.x += leg.side * 0.16 * L; P.y -= (0.60 + c.y) * L; P.z += (leg.hind ? -0.22 : 0.20) * L;
        } else { const at = c.to === 'head' ? j.head : j.neck; P.set(c.x * L, c.y * L, c.z * L).applyQuaternion(pose.wq[c.to === 'head' ? j.head : j.chest]).add(pose.wp[at]); }
        T.lerp(P, c.w);
        if (c.to === 'head' || c.to === 'chest') T.x += leg.side * sin(c.w * Math.PI) * 0.3 * L;      // round the trunk, not through it
        leg.reach(pose, T, turn(F, c.toe * c.w), c.curl * c.w); continue;
      }
      if (afloat < 0.001) { leg.reach(pose, T, turn(F, toe * g * (1 - rest)), curl * g * (1 - rest)); continue; }
      // off the ground the feet go with the hips and the shoulders: stretched out in flight, treading in turn in the water
      const top = leg.chain[0], long = this.len * 0.93, kick = t * 9.5 + (i === 1 || i === 2 ? Math.PI : 0) + (leg.hind ? 0.6 : 0), drift = t * 3.1 + i * 1.9;
      R.set(this.skel.off[top * 3], this.skel.off[top * 3 + 1], this.skel.off[top * 3 + 2]).applyQuaternion(pose.wq[leg.hind ? j.hips : j.chest]).add(pose.wp[leg.hind ? j.hips : j.chest]);
      const f1 = air / (air + k.swim), dir = leg.hind ? -1 : 1;
      P.set(f.x * 0.9, R.y - long * mix(0.70 - 0.20 * sin(kick), 0.44 + 0.07 * sin(drift), f1), R.z + long * mix((leg.hind ? -0.22 : 0.26) + 0.36 * cos(kick), dir * (0.80 + 0.06 * cos(drift)), f1));
      T.lerp(P, afloat);
      const point = mix(0.35 - 0.7 * cos(kick), leg.hind ? 1.25 : -0.75, f1);
      leg.reach(pose, T, turn(F, mix(toe * g * (1 - rest), point, afloat)), mix(curl * g * (1 - rest), leg.hind ? 0 : 0.35 * (1 - f1) * Math.max(0, -sin(kick)), afloat));
    }
    this.over = x.over;
    if (x.over && spec.trunk) {
      // over onto its back, about the middle of its trunk
      const [h0, h1] = spec.trunk, h = mix(h0, h1, Math.min(1, Math.abs(x.over) / 2.6));
      q[j.root].setFromAxisAngle(Z, x.over); pose.t[j.root].set(0, -h0, 0).applyQuaternion(q[j.root]); pose.t[j.root].y += h;
    }
    pose.solve();
    this.after();
  }

  private maneV = 0; private maneP = 0; private maneS = 0; private yWas = 0; private vyWas = 0;
  /** The mane: lags behind the rise and fall of the body like a weight on a spring, and leans out in a turn. */
  private hair(dt: number, y: number, sideways: number, run: number): void {
    const { pose, j, time: t } = this, d = Math.max(dt, 1e-3), vy = (y - this.yWas) / d, ay = clamp((vy - this.vyWas) / d, -25, 25);
    this.yWas = y; this.vyWas = vy;
    for (let n = Math.ceil(d / 0.012), h = d / n, i = 0; i < n; i++) { this.maneV += (-ay * 0.9 - this.maneP * 150 - this.maneV * 9) * h; this.maneP += this.maneV * h; }
    this.maneP = clamp(this.maneP, -0.22, 0.35); this.maneS += (clamp(sideways * 0.03, -0.25, 0.25) - this.maneS) * (1 - Math.exp(-dt * 5));
    const breeze = 0.035 * sin(t * 1.9 + this.seed * 5) + 0.02 * sin(t * 3.7), back = run * 0.10;
    turn(pose.q[j.mane1], -back - this.maneP * 0.3, 0, breeze + this.maneS + this.maneP * 0.25); turn(pose.q[j.mane2], -back * 1.4 - this.maneP * 0.4, 0, breeze * 1.2 + this.maneS + this.maneP * 0.3);
    pose.s[j.mane1] = 1 + this.maneP * 0.25; pose.s[j.mane2] = 1 + this.maneP * 0.35;
  }

  /** height of the mouth if neck and head were turned so (the chest is in place already) */
  private mouthAt(neck: number, head: number): number {
    const { pose, j, skel: { off, rest } } = this, c = j.chest, n = j.neck, h = j.head, m = j.neck2;
    P.set(this.mouth.x - rest[h * 3], this.mouth.y - rest[h * 3 + 1], this.mouth.z - rest[h * 3 + 2]).applyAxisAngle(X, head);
    P.x += off[h * 3] + pose.t[h].x; P.y += off[h * 3 + 1] + pose.t[h].y; P.z += off[h * 3 + 2] + pose.t[h].z;
    if (m !== undefined) { P.applyAxisAngle(X, neck * 0.5); P.x += off[m * 3]; P.y += off[m * 3 + 1]; P.z += off[m * 3 + 2]; neck *= 0.5; }
    P.applyAxisAngle(X, neck); P.x += off[n * 3]; P.y += off[n * 3 + 1]; P.z += off[n * 3 + 2];
    return P.applyQuaternion(pose.wq[c]).add(pose.wp[c]).y;
  }

  protected after(): void { /* for kinds with something of their own */ }
}

// ================================================================================================= legs out to the side

export interface CrawlSpec { stride: number; lift: number; wave: number; tail: number; down: [number, number]; walk?: boolean }

/** Lizards and tortoises: the legs stand out sideways, the body winds along or is carried by its shell. */
export class Crawler extends Mover {
  private legs: Leg[]; private j: Record<string, number>; private len: number; private span: number;

  constructor(skel: Skeleton, mouth: THREE.Vector3, seed: number, private spec: CrawlSpec) {
    super(skel, mouth, seed);
    const chain = (a: string, s: string) => [1, 2, 4].map((k) => `${a}${k}_${s}`);
    this.legs = [['h', 'l'], ['f', 'l'], ['h', 'r'], ['f', 'r']].map(([a, s]) => new Leg(skel, chain(a, s), [1, 0], true, 2));
    this.j = Object.fromEntries(skel.names.map((n, i) => [n, i]));
    const hip = skel.pos(this.j.h1_l), sh = skel.pos(this.j.f1_l);
    this.span = sh.z - hip.z; this.len = (hip.y + sh.y) / 2;
    this.eyes = skel.pos(this.j.head).y;
  }

  protected move(dt: number, v: number, w: number): void {
    const { pose, spec, j, mood: k, time: t } = this, q = pose.q;
    const speed = Math.max(Math.abs(v), Math.abs(w) * this.span * 0.8);
    this.going += ((speed > 0.01 ? 1 : 0) - this.going) * (1 - Math.exp(-dt * 8));
    const g = this.going, stride = spec.stride * (1 + Math.min(1, speed / (spec.stride * 5))), rate = speed / stride, before = this.phase;
    this.phase = frac(this.phase + rate * dt);
    const p = this.phase, a = p * PI2, duty = spec.walk ? 0.72 : 0.55, off = spec.walk ? [0, 0.25, 0.5, 0.75] : [0, 0.5, 0.5, 0];
    const wave = spec.wave * g * sin(a + 0.4), rest = Math.max(k.lie, k.sleep), breathe = sin(t * 1.6 + this.seed * 9);
    pose.t[j.hips].set(0, -rest * this.len * 0.32 + breathe * 0.0012 * (1 - g) + (spec.walk ? 0.012 * this.len * sin(2 * a) * g : 0), 0);
    turn(q[j.hips], (spec.walk ? 0.018 * sin(a * 2 + 1) * g : 0), wave, (spec.walk ? 0.035 : 0.02) * sin(a) * g);
    turn(q[j.chest], 0, spec.walk ? 0 : -wave * 2 + clamp(w * 0.12, -0.3, 0.3) * g, 0);
    if (!spec.walk) pose.s[j.chest] = 1 + 0.012 * breathe;
    const yaw = this.yaw * (1 - k.sleep) + (1 - g) * 0.25 * sin(t * 0.31 + this.seed * 4) * (1 - k.sleep), down = Math.max(k.eat, k.sleep * 0.9);
    // a lizard bobs its head up and down when it has noticed something
    const bob = k.alert * now(t, 3.1, 1.2, this.seed) * sin(t * 14) * 0.18, chew = k.eat * 0.12 * sin(t * 5);
    turn(q[j.neck], spec.down[0] * down + this.pitch * 0.4 * (1 - down) - k.alert * 0.12 + bob, yaw * 0.5 + (spec.walk ? 0 : wave * 0.6), 0);
    turn(q[j.head], spec.down[1] * down + this.pitch * 0.4 * (1 - down) - bob * 0.5 + chew, yaw * 0.5 + (spec.walk ? 0 : wave * 0.4), 0);
    if (j.jaw !== undefined) turn(q[j.jaw], -0.30 + k.eat * 0.2 * Math.max(0, sin(t * 6)) + 0.18 * now(t, 11, 2.5, this.seed));
    ['tail1', 'tail2', 'tail3'].forEach((n, i) => { if (j[n] !== undefined) turn(q[j[n]], 0, -wave * spec.tail * (i ? 1 : 1.3) * cos(i * 0.8) + spec.tail * 0.20 * g * sin(a - i * 0.9) + 0.05 * sin(t * 0.8 - i + this.seed) * spec.tail, 0); });
    pose.solve();
    this.stepped = false;
    for (let i = 0; i < 4; i++) {
      const leg = this.legs[i], f = leg.foot, u = frac(p + 1 - off[i]);
      if (g > 0.3 && frac(before + 1 - off[i]) > u) this.stepped = true;
      let along: number, raise = 0;
      if (u < duty) along = 0.5 - u / duty;
      else { const c = (u - duty) / (1 - duty); along = -0.5 + c - sin(c * PI2) / PI2; raise = sin(c * Math.PI); }
      const hold = speed > 1e-4 ? duty / rate : 0;
      T.set(f.x + w * f.z * along * hold * g + leg.side * raise * spec.lift * 0.4 * g + leg.side * rest * this.len * 0.15, f.y + raise * spec.lift * g, f.z + (v - w * f.x) * along * hold * g);
      leg.reach(pose, T, turn(F, -raise * 0.4 * g, (v - w * f.x >= 0 ? 1 : -1) * leg.side * along * -0.3 * g));
    }
    pose.solve();
  }
}
