import type { CaveField } from './field';
import type { CaveWater } from './plan';

/** Mirrors World.STEP: how high the player steps up without jumping. */
const STEP = 0.5;
const RING = [1, 0, 0.707, 0.707, 0, 1, -0.707, 0.707, -1, 0, -0.707, -0.707, 0, -1, 0.707, -0.707, 0, 0];

/**
 * What the world is made of once the player is inside the mountain. The island is a height field and cannot have
 * anything under it, so while `active` every question World is asked about the ground (how high, how steep, is it
 * water, can a body stand here) is answered from the cave's shape instead: see the `under` hook in World.
 *
 * A mouth needs no door. The player is underground from the moment their body is inside the air of a passage and
 * below the open ground (or standing where a passage has cut the ground away), and back outside when it is not.
 */
export class Underground {
  /** True while the player is in the cave. Set by `track` once a frame. */
  active = false;
  private refY = 0;
  private px = 0;
  private pz = 0;

  constructor(readonly field: CaveField, private readonly surface: (x: number, z: number) => number, private readonly waters: CaveWater[]) {}

  /** Where the passage has cut the open ground away: the surface there is air. */
  holeAt(x: number, z: number): boolean { return this.field.sdf(x, this.surface(x, z), z) < -0.1; }

  /** Decide whether the player is underground. Call once a frame, before anything asks about the ground. */
  track(x: number, y: number, z: number): void {
    this.px = x; this.pz = z; this.refY = y;
    const body = y + 0.9;
    this.active = this.field.sdf(x, body, z) < 0.25 && (body < this.surface(x, z) + 0.3 || this.holeAt(x, z));
  }

  /**
   * The floor at a point, for feet at about `ref`: the highest cave floor a body there could be standing on or
   * climbing to, the open ground where the passage has run out into the daylight, or (inside the rock) `ref` itself.
   */
  private ground(x: number, z: number, ref: number): number {
    const dx = x - this.px, dz = z - this.pz;
    const t = this.surface(x, z);
    if (dx * dx + dz * dz > 1600) return t;        // far from the player: nobody is asking about the cave
    const f = this.field;
    for (let k = 0; k < 3; k++) {
      const y = ref + (k === 0 ? 1.7 : k === 1 ? 0.9 : 0.35);
      if (f.sdf(x, y, z) > -0.04) continue;
      const c = f.floorBelow(x, y, z, 90);
      if (Number.isNaN(c)) continue;
      return c > t + 0.3 ? t : c;                   // a passage floor hanging over open ground: the ground wins
    }
    return ref + 0.9 > t - 0.2 ? t : ref;
  }

  floorAt(x: number, z: number): number { return this.ground(x, z, this.refY); }
  groundAt(x: number, z: number, feetY: number): number { return this.ground(x, z, feetY); }

  /**
   * How level the floor is (1 = flat, 0 = sheer). Of the slopes to either side the gentler counts, so the edge of a
   * gallery or of the stone bridge is still firm ground to stand on, not a cliff to slide off.
   */
  steepAt(x: number, z: number): number {
    const e = 0.7, c = this.floorAt(x, z);
    const gx = Math.min(Math.abs(this.floorAt(x + e, z) - c), Math.abs(this.floorAt(x - e, z) - c)), gz = Math.min(Math.abs(this.floorAt(x, z + e) - c), Math.abs(this.floorAt(x, z - e) - c));
    return e / Math.hypot(gx, e, gz);
  }

  /** Rock at shoulder or shin height (but not the open air outside a mouth). */
  private wallAt(x: number, z: number, feetY: number, climbing: boolean): boolean {
    const f = this.field;
    if (climbing) return f.sdf(x, feetY + 1.0, z) > -0.02 && feetY + 1.0 < this.surface(x, z) + 0.3;
    if (f.sdf(x, feetY + STEP + 0.12, z) <= -0.02 && f.sdf(x, feetY + 1.5, z) <= -0.02) return false;
    return feetY + STEP + 0.12 < this.surface(x, z) + 0.3;
  }

  blocked(x: number, z: number, radius: number, feetY: number): boolean {
    for (let k = 0; k < RING.length; k += 2) if (this.wallAt(x + RING[k] * radius, z + RING[k + 1] * radius, feetY, false)) return true;
    return false;
  }

  /** Keep a body of the given radius out of the rock: slide along it, or step back to where it came from. */
  resolve(pos: { x: number; z: number }, radius: number, feetY: number, prevX: number, prevZ: number, climbing: boolean): void {
    for (let iter = 0; iter < 16; iter++) {
      let px = 0, pz = 0, hit = false;
      for (let k = 0; k < RING.length; k += 2) {
        if (this.wallAt(pos.x + RING[k] * radius, pos.z + RING[k + 1] * radius, feetY, climbing)) { px -= RING[k]; pz -= RING[k + 1]; hit = true; }
      }
      if (!hit) return;
      const len = Math.hypot(px, pz);
      if (len < 0.2) break;
      pos.x += (px / len) * 0.025; pos.z += (pz / len) * 0.025;
    }
    let free = true;
    for (let k = 0; k < RING.length && free; k += 2) free = !this.wallAt(prevX + RING[k] * radius, prevZ + RING[k + 1] * radius, feetY, climbing);
    if (free) { pos.x = prevX; pos.z = prevZ; }
  }

  /** Level of the underground water at a point, or -Infinity. */
  waterAt(x: number, z: number): number {
    for (const w of this.waters) {
      if (Math.abs(this.refY - w.level) > 8) continue;
      const c = Math.cos(w.yaw), s = Math.sin(w.yaw), dx = x - w.x, dz = z - w.z;
      const lx = (dx * c + dz * s) / w.rx, lz = (dz * c - dx * s) / w.rz;
      if (lx * lx + lz * lz < 1) return w.level;
    }
    return -Infinity;
  }

  /** Level of the water over a floor at a point, or -Infinity (wherever the player is). */
  levelAt(x: number, z: number, floor: number): number {
    const was = this.refY; this.refY = floor;
    const l = this.waterAt(x, z);
    this.refY = was;
    return l;
  }

  /** True where a camera would be inside (or right against) the rock. */
  solid(x: number, y: number, z: number): boolean {
    return this.field.sdf(x, y, z) > -0.3 && y < this.surface(x, z) + 0.2;
  }

  /** How far a camera can pull back from `o` along the unit vector d before it meets the rock (at most `max`). */
  clipCamera(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, max: number): number {
    if (!this.active) return max;
    const f = this.field;
    let t = 0;
    for (let i = 0; i < 40 && t < max; i++) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      const s = f.sdf(x, y, z);
      if (s > -0.28) return y < this.surface(x, z) + 0.2 || t === 0 ? t : max;       // out through a mouth: free
      t += Math.max(0.06, -(s + 0.28) * 0.8);
    }
    return max;
  }

  /** Bring a head that has gone into the roof (a jump, a jetpack) back under it. Returns true when it had to. */
  underRoof(pos: { x: number; y: number; z: number }, height = 1.75): boolean {
    if (!this.active) return false;
    let moved = false;
    for (let i = 0; i < 24 && this.field.sdf(pos.x, pos.y + height, pos.z) > 0 && pos.y + height < this.surface(pos.x, pos.z); i++) { pos.y -= 0.05; moved = true; }
    return moved;
  }
}
