import * as THREE from 'three';
import type { StoryCtx } from './kit';

/** Movements that leave both hands free to carry something carefully. */
const FREE = new Set(['idle', 'walk', 'run', 'crouch', 'jump', 'fall']);
/** from between the shoulders (up, forward), in metres of a grown body, and half as wide as what is carried */
const AT = { up: -0.27, ahead: 0.35 }, HALF = 0.056;
const A = new THREE.Vector3(), B = new THREE.Vector3(), S = new THREE.Vector3(), K = new THREE.Vector3(), E = new THREE.Vector3();

/**
 * A drink carried in both hands to somebody else. Whoever swims, climbs or drives has it stowed away meanwhile: nothing
 * can be spilled. Call `update` once the body is in its pose.
 */
export class Tray {
  on = false;
  private hold = 0;
  private tilt = new THREE.Vector2(); private was = new THREE.Vector3(); private speed = new THREE.Vector2();

  constructor(private ctx: StoryCtx, readonly thing: THREE.Object3D) { thing.visible = false; ctx.group.add(thing); }

  /** both hands are at it */
  get busy(): boolean { return this.hold > 0.1; }

  update(dt: number): void {
    const { player: p } = this.ctx, c = p.character;
    const want = this.on && (p.state === 'ground' || p.state === 'air') && !p.gliding && !p.touch.busy && !p.busy && FREE.has(p.anim) ? 1 : 0;
    this.hold += (want - this.hold) * (1 - Math.exp(-dt * 9));
    if (this.hold < 0.01) { this.hold = 0; this.thing.visible = false; this.was.copy(p.pos); return; }
    const s = c.scale, k = this.hold * this.hold * (3 - 2 * this.hold), yaw = this.ctx.inside() ? this.ctx.camYaw() + Math.PI : p.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
    c.shoulder('L', A); c.shoulder('R', B); A.add(B).multiplyScalar(0.5);
    // the lower it is held the less it hides in first person
    A.x += fx * (AT.ahead + (this.ctx.inside() ? 0.13 : 0)) * s; A.z += fz * (AT.ahead + (this.ctx.inside() ? 0.13 : 0)) * s; A.y += (AT.up + (this.ctx.inside() ? 0.195 : 0)) * s;
    for (const side of ['L', 'R'] as const) {
      const e = side === 'L' ? 1 : -1;
      B.set(A.x + fz * e * HALF, A.y - 0.012, A.z - fx * e * HALF);
      c.reach(side, B, { palm: true, idle: true, weight: k, stick: S.set(-fx * 0.25, 1, -fz * 0.25).normalize(), knuckles: K.set(fx - fz * e * 0.22, 0.12, fz + fx * e * 0.22).normalize(), bend: E.set(fz * e * 0.8, -1, -fx * e * 0.8) });
      c.fingers(side, 0.34, k);
    }
    // it stands on the hands and leans back when they set off
    const vx = (p.pos.x - this.was.x) / Math.max(dt, 1e-3), vz = (p.pos.z - this.was.z) / Math.max(dt, 1e-3), f = 1 - Math.exp(-dt * 5);
    this.was.copy(p.pos);
    if (Math.hypot(vx, vz) < 12) { this.tilt.x += ((vx - this.speed.x) * 0.05 - this.tilt.x) * f; this.tilt.y += ((vz - this.speed.y) * 0.05 - this.tilt.y) * f; this.speed.x += (vx - this.speed.x) * f; this.speed.y += (vz - this.speed.y) * f; }
    c.hand('L', A, true); c.hand('R', B, true);
    this.thing.position.addVectors(A, B).multiplyScalar(0.5); this.thing.position.y += 0.012;
    this.thing.rotation.set(THREE.MathUtils.clamp(-this.tilt.y, -0.12, 0.12), yaw, THREE.MathUtils.clamp(this.tilt.x, -0.12, 0.12), 'XZY');
    this.thing.visible = true;
  }
}
