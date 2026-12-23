import * as THREE from 'three';
import type { Player } from './Player';

type Side = 'L' | 'R';
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;

/** Where a hand is wanted this frame, in world space. A guide fills it in; it comes with what the last frame left in it. */
export interface Contact {
  /** the skin of the palm (or, with `fist`, the middle of the closed fist) */
  readonly at: THREE.Vector3;
  /** the way the palm faces: into the thing. With `fist`: the way a stick in it points out of the thumb side */
  readonly into: THREE.Vector3;
  /** the way the fingers point (with `fist`: the knuckles) */
  readonly fingers: THREE.Vector3;
  /** 0 = flat hand, 1 = closed */
  curl: number;
  fist: boolean;
  /** 0..1, on top of the easing at both ends */
  weight: number;
}

/** Called every frame with the seconds since the start. Returning false lets go before the time is up. */
export type Guide = (t: number, c: Contact) => boolean | void;

/** Something to put a hand on: a place, or a function that gives it anew every frame when it moves (a door leaf, a lever). */
export type Hold = { x: number; y: number; z: number } | ((out: THREE.Vector3) => void);

export interface Errand {
  seconds: number;
  R?: Guide; L?: Guide;
  /** what the eyes turn to in first person when it begins (left out: the hand's first point; null: nothing), and follow if it moves */
  eyes?: THREE.Vector3 | null;
  /** first person: how far down the eyes may turn, for work right below them (radians; 1.15 left out) */
  steep?: number;
  /** only a glance: the eyes move no more than it takes to have the hand in the picture, and come back afterwards */
  glance?: boolean;
  /** how far the back may bow to get there, radians */
  bow?: number;
  /** first person: how the back is held before it bows; negative straightens up a clip that leans forward and would bring the eyes too close */
  back?: number;
  /** when the hands are where they are in this frame: the moment to put into them what they hold */
  held?: () => void;
}

/**
 * The player's hands on real things, in both views: a latch, a lid, a dog's head. Whoever wants something touched calls
 * `point` (reach out to a place and back) or `start` (a guide per hand says where it is each frame, so it can follow what
 * moves). The hand comes and goes softly on top of whatever clip is playing, and the back bows as far as the arm is short.
 * First person looks there by itself, so an action that uses this needs no entry in the tables of FirstPerson.ts.
 */
export class Touch {
  private job: Errand | null = null;
  private t = 0;
  private hands = { L: contact(), R: contact() };
  private held = { L: 0, R: 0 };                 // how far each hand has come
  private lean = 0;
  /** What the eyes are on in first person while it lasts; it follows the hand, calmly. */
  readonly look = new THREE.Vector3();
  /** Whether they are; first person clears it as soon as the player looks elsewhere. */
  looking = false;
  glance = false;
  steep = 1.15;
  /** Whether the ground goes on level to there; set by the game. */
  level: (x: number, z: number) => boolean = () => false;
  /** How far a ray gets before it meets something solid; set by the game. */
  feel: (from: THREE.Vector3, dir: THREE.Vector3, max: number) => number = (_from, _dir, max) => max;

  constructor(private player: Player) {}

  /** A hand is on its way to something, or on it. */
  get busy(): boolean { return !!this.job; }

  /** One step up to the thing, when it is further away than an arm: the way to go and the seconds left. */
  step: { x: number; z: number; left: number } | null = null;

  /** One step up to `near` metres from there, if the ground lets one. Before `start`. */
  approach(x: number, z: number, near: number): void {
    const p = this.player, dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz), way = d - near;
    if (p.state === 'ground' && way > 0.06 && way < 1.4 && this.level(p.pos.x + dx / d * way, p.pos.z + dz / d * way)) this.step = { x: dx / d, z: dz / d, left: way / STEP + 0.05 };
  }

  start(job: Errand): void {
    this.job = job; this.t = 0;
    for (const s of ['L', 'R'] as const) this.guide(s);
    const c = job.R ? this.hands.R : this.hands.L;
    this.looking = job.eyes !== null; this.glance = !!job.glance; this.steep = job.steep ?? 1.15; this.look.copy(job.eyes ?? c.at);
  }

  /**
   * Reach out, put a hand on something and take it back. The palm lands on whatever solid surface comes first on the way to `on`;
   * without `on`, on what stands within an arm's length ahead. False when there is nothing there.
   */
  press(on: Hold | null, o: { seconds?: number; side?: Side; knob?: boolean } = {}): boolean {
    const p = this.player, to = new THREE.Vector3(), from = new THREE.Vector3(), dir = new THREE.Vector3(), up = p.character.height * 0.72;
    const aim = () => {
      from.set(p.pos.x, p.pos.y + up, p.pos.z);
      if (typeof on === 'function') on(to); else if (on) to.set(on.x, on.y, on.z); else to.set(p.pos.x + Math.sin(p.yaw) * AHEAD, from.y - 0.2, p.pos.z + Math.cos(p.yaw) * AHEAD);
      dir.subVectors(to, from);
      const far = Math.min(dir.length(), FAR);
      dir.normalize();
      const free = on && o.knob ? far : this.feel(from, dir, far + 0.02);
      to.copy(from).addScaledVector(dir, Math.min(free, far));
      return free < far;
    };
    let moves = typeof on === 'function';
    if (!aim() && !on) return false;
    if (on && p.state === 'ground') {      // further away than an arm: a step up to it
      const whole = dir.copy(typeof on === 'function' ? (on(to), to) : to.set(on.x, on.y, on.z)).sub(from).length(), flat = Math.hypot(dir.x, dir.z);
      dir.divideScalar(whole);
      const way = Math.min(o.knob ? whole : this.feel(from, dir, whole + 0.02), whole) * flat / whole - NEAR, x = dir.x * whole / flat, z = dir.z * whole / flat;
      if (way > 0.06 && way < 1.4 && this.level(p.pos.x + x * way, p.pos.z + z * way)) { this.step = { x, z, left: way / STEP + 0.05 }; moves = true; }
      aim();
    }
    const seconds = o.seconds ?? 0.75, yaw = Math.atan2(dir.x, dir.z), side = o.side ?? (Math.sin(yaw - p.yaw) > 0.45 ? 'L' : 'R');
    this.start({ seconds, glance: true, bow: p.state === 'swim' ? 0 : to.y < p.pos.y + 0.75 ? 0.8 : p.character.headless ? 0.35 : 0.6, [side]: (t: number, c: Contact) => {
      if (moves) aim();
      // the hand comes open, closes on what it takes or leans on what it lies against, and lets go before it leaves
      const on = smooth(t, 0.2, 0.36) * (1 - smooth(t, seconds - 0.12, seconds + 0.04));
      c.at.copy(to).addScaledVector(dir, o.knob ? 0 : 0.012 * on - 0.012);
      const low = dir.y < -0.75;          // from above the palm lies on it, else it is laid against it
      c.into.set(dir.x, low ? dir.y * 2 : 0, dir.z).normalize();
      c.fingers.set(dir.x * 0.4, low ? 0 : 1, dir.z * 0.4);
      c.curl = o.knob ? 0.16 + 0.6 * on : 0.3 - 0.18 * on;
    } });
    return true;
  }

  /** Let go, softly. */
  stop(): void { this.job = null; }

  private guide(s: Side): boolean {
    const g = this.job?.[s], c = this.hands[s];
    if (!g) return false;
    c.weight = 1; c.fist = false;
    if (g(this.t, c) === false) return false;
    c.fingers.addScaledVector(c.into, -c.fingers.dot(c.into));
    if (c.fingers.lengthSq() < 1e-4) c.fingers.set(Math.sin(this.player.yaw), 0, Math.cos(this.player.yaw)).addScaledVector(c.into, -c.fingers.dot(c.into));
    c.fingers.normalize();
    return true;
  }

  /** After `Player.update`, before first person puts the eyes where the body is. */
  bow(dt: number): void {
    const j = this.job, c = this.player.character;
    if (j) { this.t += dt; if (this.t > j.seconds) this.job = null; }
    const back = c.headless ? j?.back ?? 0 : 0;
    let want = back;
    for (const s of ['L', 'R'] as const) {
      const on = this.guide(s), k = on ? this.hands[s].weight : 0;
      this.held[s] = clamp(this.held[s] + (k > this.held[s] ? Math.min(dt / 0.24, k - this.held[s]) : -Math.min(dt / 0.28, this.held[s] - k)), 0, 1);
      if (on) want = Math.max(want, back + (c.bowFor(s, this.hands[s].at, back, j?.bow ?? 0.8) - back) * k);
    }
    if (!this.job) this.looking = false;
    else if (j?.eyes) this.look.lerp(j.eyes, 1 - Math.exp(-dt * 12));
    else this.look.lerp((j?.R ? this.hands.R : this.hands.L).at, 1 - Math.exp(-dt * 2));
    this.lean += (want - this.lean) * (1 - Math.exp(-dt * 7));
    if (Math.abs(this.lean) > 0.01) c.bow(this.lean);
  }

  /** Once the body hangs where it belongs for this frame. */
  update(): void {
    const ch = this.player.character;
    for (const s of ['L', 'R'] as const) {
      const w = smooth(this.held[s], 0, 1), c = this.hands[s];
      if (w <= 0) continue;
      if (c.fist) THUMB.copy(c.into); else if (s === 'R') THUMB.crossVectors(c.fingers, c.into); else THUMB.crossVectors(c.into, c.fingers);
      ELBOW.set((s === 'L' ? 0.75 : -0.75), -0.7, -0.15).applyQuaternion(ch.root.quaternion);
      // on the way there and back it goes over, not straight at it
      ON.copy(c.at); ON.y += Math.sin(w * Math.PI) * 0.045;
      ch.reach(s, ON, { stick: THUMB, knuckles: c.fingers, palm: !c.fist, weight: w, bend: ELBOW, idle: true });      // (the eyes know already)
      ch.fingers(s, c.curl, w, c.fist || c.curl > 0.6 ? 0 : 0.6);
    }
    this.job?.held?.();
  }
}

/** how far ahead a hand feels for something by itself, and how far it goes for something it was told about */
const AHEAD = 0.85, FAR = 1.3;
/** how near one stands to put a hand on something, and how fast the step up to it is (m/s) */
const NEAR = 0.8;
export const STEP = 2.4;
const contact = (): Contact => ({ at: new THREE.Vector3(), into: new THREE.Vector3(0, -1, 0), fingers: new THREE.Vector3(0, 0, 1), curl: 0.2, fist: false, weight: 1 });
const ON = new THREE.Vector3(), THUMB = new THREE.Vector3(), ELBOW = new THREE.Vector3();
