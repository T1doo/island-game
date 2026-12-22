import type { P2 } from '../Terrace';
import type { FineGround } from './ground';

/**
 * The terrace on the summit of 石门岛: its middle, the height of its floor, and the way it faces (+Z of its own space
 * looks across the bay to where the journey began, +X to the west). Everything on it is given in this space.
 */
export const TOP = { x: 58.3, y: 51.0, z: 577.6, yaw: -2.934 };
/** Its outline, the side where the path arrives first. */
export const TOP_EDGE: P2[] = [[-5.2, 4.0], [-5.2, -2.3], [-3.0, -4.5], [4.5, -4.5], [5.4, -3.6], [5.4, 2.7], [2.8, 5.2], [-4.0, 5.2]];
/** Where on that side the path comes in: the middle of the opening and half its width. */
export const TOP_DOOR = { x: -5.2, z: 2.25, half: 1.02 };

const C = Math.cos(TOP.yaw), S = Math.sin(TOP.yaw);
/** A point of the terrace in the world. */
export const onTop = (x: number, z: number): { x: number; z: number } => ({ x: TOP.x + x * C + z * S, z: TOP.z + z * C - x * S });
/** A point of the world as the terrace sees it. */
export const fromTop = (x: number, z: number): P2 => [(x - TOP.x) * C - (z - TOP.z) * S, (x - TOP.x) * S + (z - TOP.z) * C];

/** Metres from the outline to a point outside it, negative inside. */
export function offTop(x: number, z: number): number {
  let d = -Infinity;
  TOP_EDGE.forEach((a, i) => {
    const b = TOP_EDGE[(i + 1) % TOP_EDGE.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l, k = nx * a[0] + nz * a[1] > 0 ? 1 : -1;
    d = Math.max(d, (nx * (x - a[0]) + nz * (z - a[1])) * k);
  });
  return d;
}

/** Takes the needle off the summit, down to the bed of the paving, and lays back what stands higher beside the walls. */
export function levelTop(fine: FineGround): void {
  const { cell, n } = fine, reach = 9;
  for (const s of fine.squares) {
    const i0 = Math.max(0, Math.ceil((TOP.x - reach - s.x) / cell)), i1 = Math.min(n - 1, Math.floor((TOP.x + reach - s.x) / cell));
    const j0 = Math.max(0, Math.ceil((TOP.z - reach - s.z) / cell)), j1 = Math.min(n - 1, Math.floor((TOP.z + reach - s.z) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const [x, z] = fromTop(s.x + i * cell, s.z + j * cell), d = offTop(x, z), top = TOP.y - 0.2 + Math.max(0, d - 0.5) * 1.3, k = j * n + i;
      if (d < 3.5 && s.h[k] > top) s.h[k] = top;
    }
  }
}
