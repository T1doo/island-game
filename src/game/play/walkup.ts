import * as THREE from 'three';
import type { Player } from '../../player/Player';

/** Where the player stands to use something, and which way they face. */
export interface Stand { x: number; z: number; yaw: number; /** height to look for the floor from (default: where the player is) */ y?: number }

const PACE = 2.3, TURN = 9;
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The last steps up to a plaything: walks the player to the right place and turns them, then calls `then`. */
export class Walkup {
  private to: Stand | null = null;
  private then: () => void = () => {};
  private left = 0;

  constructor(private player: Player, private ground: (x: number, z: number, y: number) => number) {}

  get busy(): boolean { return this.to !== null; }

  start(to: Stand, then: () => void): void {
    this.to = to; this.then = then; this.left = 2;
    const p = this.player, d = Math.hypot(to.x - p.pos.x, to.z - p.pos.z);
    p.startPose(d > 0.12 ? 'walk' : 'idle', { y: p.pos.y, lock: true });
  }

  update(dt: number): void {
    const to = this.to, pl = this.player;
    if (!to) return;
    if (pl.state !== 'pose') { this.to = null; return; }
    const p = pl.pos, dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz), far = d > 0.03;
    this.left -= dt;
    // backwards over a short way, else facing where the feet go; the last half metre turns to the thing itself
    const way = Math.atan2(dx, dz), back = Math.abs(angle(way - to.yaw)) > 1.9 && d < 0.8, want = far && d > 0.5 && !back ? way : to.yaw;
    pl.yaw += angle(want - pl.yaw) * (1 - Math.exp(-dt * TURN));
    if (far) {
      const step = Math.min(d, PACE * THREE.MathUtils.clamp(d / 0.35, 0.35, 1) * dt);
      p.x += dx / d * step; p.z += dz / d * step;
      p.y = this.ground(p.x, p.z, (to.y ?? p.y) + 0.5);
      pl.poseSpeed = step / Math.max(dt, 1e-4);
    } else if (pl.posing === 'walk') pl.poseSwap('idle');
    if ((!far && Math.abs(angle(to.yaw - pl.yaw)) < 0.12) || this.left <= 0) {
      p.x = to.x; p.z = to.z; pl.yaw = to.yaw;
      this.to = null;
      this.then();
    }
  }
}
