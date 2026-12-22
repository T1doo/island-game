/**
 * A door leaf that is solid at the angle it is drawn at, all the time it turns: seen from above it is a line with a
 * little thickness. It never sweeps through anybody: it nudges a body out of its way, or waits where there is no room
 * for that. Works in whatever flat frame its owner uses (the island's x and z for houses, a ship's own for her cabins).
 */
export class Leaf {
  /** the two ends */
  ax = 0; az = 0; bx = 0; bz = 0;

  constructor(readonly y0: number, readonly y1: number, readonly half = 0.03) {}

  set(ax: number, az: number, bx: number, bz: number): void { this.ax = ax; this.az = az; this.bx = bx; this.bz = bz; }

  /** Is a body with its feet at this height beside the leaf (and not on the floor above or below)? */
  level(feetY: number): boolean { return feetY < this.y1 && feetY + 1.7 > this.y0; }

  /** Where a hand takes hold of it: near the free end (`slides`: near the end closer to `from`), following the leaf as it moves. */
  handle(from: { x: number; z: number }, y: number, slides = false): (out: { set(x: number, y: number, z: number): unknown }) => void {
    const near = slides && Math.hypot(this.ax - from.x, this.az - from.z) < Math.hypot(this.bx - from.x, this.bz - from.z), k = near ? 0.1 : 0.9;
    return (out) => { out.set(this.ax + (this.bx - this.ax) * k, y, this.az + (this.bz - this.az) * k); };
  }

  /** Moves a round body out of the leaf. True when it was touching. */
  push(p: { x: number; z: number }, radius: number): boolean {
    const dx = this.bx - this.ax, dz = this.bz - this.az, l2 = dx * dx + dz * dz || 1e-6;
    const t = Math.min(1, Math.max(0, ((p.x - this.ax) * dx + (p.z - this.az) * dz) / l2));
    let x = p.x - this.ax - dx * t, z = p.z - this.az - dz * t, d = Math.hypot(x, z);
    const r = radius + this.half;
    if (d >= r) return false;
    if (d < 1e-4) { const l = Math.sqrt(l2); x = -dz / l; z = dx / l; d = 1; p.x += x * r; p.z += z * r; return true; }
    p.x += (x / d) * (r - d); p.z += (z / d) * (r - d);
    return true;
  }
}

/**
 * Turns a door by `dt` towards `to` (0 shut, 1 open) and returns where it got to. `lay(at)` puts the leaf where it is
 * at that moment; `reach` is the longest way its edge can go from 0 to 1. `body` is whoever stands near, or null;
 * `free(x, z)` tells whether they can be nudged there (leave it out for a body that must not be moved: the door waits).
 * `back`: the way through the door ([x, z], either way along it). Somebody a door opens towards then steps back from it
 * instead of being swept behind it.
 */
export function turnLeaf(leaf: Leaf, at: number, to: number, step: number, reach: number, lay: (at: number) => void,
  body: { x: number; y: number; z: number } | null, radius: number, free?: (x: number, z: number) => boolean, back?: readonly [number, number]): number {
  if (!body || !leaf.level(body.y)) { at += Math.sign(to - at) * Math.min(Math.abs(to - at), step); lay(at); return at; }
  // in short moves, so that a quick wide door cannot jump over anybody
  const n = Math.max(1, Math.ceil((Math.min(Math.abs(to - at), step) * reach * 1.5) / 0.08)), s = Math.min(Math.abs(to - at), step) / n, spot = { x: 0, z: 0 };
  for (let k = 0; k < n; k++) {
    const next = Math.abs(to - at) <= s ? to : at + Math.sign(to - at) * s;
    lay(next);
    spot.x = body.x; spot.z = body.z;
    if (leaf.push(spot, radius)) {
      let clear = true;
      if (back && to > at) {
        const side = Math.sign((body.x - leaf.ax) * back[0] + (body.z - leaf.az) * back[1]) || 1;
        clear = false;
        for (let d = 0.02; d < 0.13 && !clear; d += 0.02) {
          spot.x = body.x + back[0] * side * d; spot.z = body.z + back[1] * side * d;
          const x = spot.x, z = spot.z;
          clear = !leaf.push(spot, radius);
          spot.x = x; spot.z = z;
        }
      }
      const room = !!free?.(spot.x, spot.z);
      if (room) { body.x = spot.x; body.z = spot.z; }
      if (!room || !clear) { lay(at); return at; }
    }
    at = next;
  }
  return at;
}
