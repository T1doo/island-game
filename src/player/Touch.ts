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

export interface Errand {
  seconds: number;
  R?: Guide; L?: Guide;
  /** what the eyes turn to in first person when it begins (left out: the hand's first point; null: nothing) */
  eyes?: THREE.Vector3 | null;
  /** how far the back may bow to get there, radians */
  bow?: number;
  /** first person: how the back is held before it bows; negative straightens up a clip that leans forward and would bring the eyes too close */
  back?: number;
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

  constructor(private player: Player) {}

  /** A hand is on its way to something, or on it. */
  get busy(): boolean { return !!this.job; }

  start(job: Errand): void {
    this.job = job; this.t = 0;
    for (const s of ['L', 'R'] as const) this.guide(s);
    const c = job.R ? this.hands.R : this.hands.L;
    this.looking = job.eyes !== null; this.look.copy(job.eyes ?? c.at);
  }

  /** Reach out to a place and back. `into`: the way the palm faces there (default: ahead); `knob`: close the hand round it. */
  point(at: THREE.Vector3, o: { seconds?: number; into?: THREE.Vector3; side?: Side; knob?: boolean } = {}): void {
    const p = this.player, to = at.clone(), yaw = Math.atan2(to.x - p.pos.x, to.z - p.pos.z), left = Math.sin(yaw - p.yaw) > 0.45, side = o.side ?? (left ? 'L' : 'R');
    const into = o.into?.clone().normalize() ?? new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), low = to.y < p.pos.y + 0.7;
    const fingers = new THREE.Vector3(Math.sin(yaw) * 0.5, low ? 0 : 1, Math.cos(yaw) * 0.5);
    this.start({ seconds: o.seconds ?? 0.7, [side]: (_t: number, c: Contact) => { c.at.copy(to); c.into.copy(into); c.fingers.copy(fingers); c.curl = o.knob ? 0.7 : 0.2; } });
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
    else if (!j?.eyes) this.look.lerp((j?.R ? this.hands.R : this.hands.L).at, 1 - Math.exp(-dt * 2));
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
      ch.reach(s, c.at, { stick: THUMB, knuckles: c.fingers, palm: !c.fist, weight: w, bend: ELBOW });
      ch.fingers(s, c.curl, w);
    }
  }
}

const contact = (): Contact => ({ at: new THREE.Vector3(), into: new THREE.Vector3(0, -1, 0), fingers: new THREE.Vector3(0, 0, 1), curl: 0.2, fist: false, weight: 1 });
const THUMB = new THREE.Vector3(), ELBOW = new THREE.Vector3();
