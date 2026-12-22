import * as THREE from 'three';
import type { Character } from '../../player/Character';
import type { PlayCtx } from './kit';
import type { Sparks } from './Sparks';

const GOLD = new THREE.Color(0xffc46a), WHITE = new THREE.Color(0xfff6e2);
const A = new THREE.Vector3(), B = new THREE.Vector3(), AT = new THREE.Vector3(), STICK = new THREE.Vector3(), KNUCKLES = new THREE.Vector3(), V = new THREE.Vector3();
/** how long the powder on the wire is, and where it begins (metres above the grip) */
const FOOT = 0.16, LENGTH = 0.2;

/** A sparkler (仙女棒) in somebody's fist: it burns down from the tip and throws short straight sparks all round. */
export class Sparkler {
  readonly model: THREE.Group;
  /** seconds it still burns */
  left = 0;
  /** seconds until its owner lights the next one */
  rest = Math.random() * 4;
  private span = 1; private raise = 0; private lift = 0; private who: Character | null = null; private side: 'L' | 'R' = 'L';

  constructor(private ctx: PlayCtx, private sparks: Sparks) {
    this.model = ctx.models.spawn('sparkler');
    this.model.visible = false;
    ctx.group.add(this.model);
  }

  /** `raise` 0..1: how far the arm is brought up in front (0: it stays wherever the motion has it). */
  light(who: Character, side: 'L' | 'R', seconds: number, raise: number): void {
    this.who = who; this.side = side; this.left = this.span = seconds; this.raise = raise;
    who.grip(this.model, side === 'L' ? 'handL' : 'handR');
    this.model.visible = true;
  }

  out(): void {
    this.left = 0;
    if (this.who) { this.who.detach(this.model); this.ctx.group.add(this.model); this.who = null; }
    this.model.visible = false;
  }

  update(dt: number, time: number): void {
    const c = this.who;
    if (!c) return;
    this.left -= dt;
    this.lift += ((this.left > 0.4 ? 1 : 0) - this.lift) * (1 - Math.exp(-dt * 5));
    if (this.left < -0.8) { this.out(); this.lift = 0; return; }
    if (this.raise > 0) this.hold(c, time);
    else c.fingers(this.side, 1);
    if (this.left <= 0) return;
    this.model.updateWorldMatrix(true, true);
    const tip = this.model.localToWorld(A.set(0, FOOT + LENGTH * Math.max(0, this.left / this.span), 0)), r = Math.random;
    if (tip.distanceToSquared(this.ctx.camera.position) > 60 * 60) return;
    // close to the eyes the star would be a ball of light
    const near = THREE.MathUtils.clamp(tip.distanceTo(this.ctx.camera.position) / 1.8, 0.3, 1), at = { x: tip.x, y: tip.y, z: tip.z };
    this.sparks.add({ ...at, vx: 0, vy: 0, vz: 0, color: WHITE, bright: 5 + r() * 3, size: 0.1 * near, span: 0.06, drag: 1, fall: 0 });
    this.sparks.add({ ...at, vx: 0, vy: 0, vz: 0, color: GOLD, bright: (0.4 + r() * 0.2) * near, size: 0.9, span: 0.06, drag: 1, fall: 0 });
    const close = near < 0.6;
    for (let n = dt * (close ? 260 : 150) + r(); n >= 1; n--) {
      B.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(2.4 + r() * 3.8);
      this.sparks.add({ ...at, vx: B.x, vy: B.y + 0.4, vz: B.z, color: r() < 0.4 ? WHITE : GOLD, to: GOLD, bright: 15, size: 0.026 * (0.35 + 0.65 * near), span: 0.12 + r() * 0.24, drag: 6, fall: 5, trail: close ? 16 : 7, tail: close ? 0.035 : 0.05 });
    }
  }

  /** The arm up in front of the chest, drawing slow loops in the air. */
  private hold(c: Character, time: number): void {
    const k = c.height / 1.7, s = this.side === 'L' ? 1 : -1, w = this.lift * this.raise / 0.55;
    c.root.updateWorldMatrix(true, false);
    AT.set(s * (0.27 + Math.sin(time * 2.1) * 0.07), 1.28 + Math.sin(time * 4.2) * 0.045, 0.47).multiplyScalar(k);
    c.root.localToWorld(AT);
    c.root.getWorldQuaternion(Q);
    STICK.set(s * (0.12 + Math.sin(time * 2.1 + 0.6) * 0.3), 1, 0.42).normalize().applyQuaternion(Q);
    KNUCKLES.set(0, -0.42, 1).normalize().applyQuaternion(Q);
    KNUCKLES.addScaledVector(STICK, -KNUCKLES.dot(STICK)).normalize();
    c.reach(this.side, AT, { stick: STICK, knuckles: KNUCKLES, weight: Math.min(1, w), bend: V.set(s * 0.6, -1, -0.2).applyQuaternion(Q) });
    c.fingers(this.side, 1, Math.min(1, w));
  }
}
const Q = new THREE.Quaternion();
