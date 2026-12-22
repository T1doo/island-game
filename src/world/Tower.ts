import type { World } from './World';

/** Measures of the watchtower model, the same as in tools/blender/scenery_tower.py. */
const IN = 1.42, OUT = 2.45, LEG = 2.6, FLIGHT = 1.6, FLIGHTS = 6, HALF = 3.0, BASE = 3.2;
export const TOWER_DECK = FLIGHT * FLIGHTS;
/** The gangway on its -X side: how far out it reaches and the middle of it along Z. */
export const TOWER_GANGWAY = { x: -4.5, z: -1.95 };
/** Where the zip line is tied under the roof. */
export const TOWER_TIE = { x: 2.3, y: TOWER_DECK + 2.4, z: 0 };
const CORNERS = [[-1, -1], [-1, 1], [1, 1], [1, -1]];

/**
 * Floors, stairs and railings of the watchtower, whose foot platform has its middle at (x, y, z). Stairs are sloping
 * decks, everything else is blocks: six flights go round inside the four posts and come out through a gap in the
 * top deck above the fifth and sixth.
 */
export function towerCollision(w: World, x: number, y: number, z: number): void {
  const block = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) =>
    w.addBlock({ minX: x + Math.min(x0, x1), maxX: x + Math.max(x0, x1), minZ: z + Math.min(z0, z1), maxZ: z + Math.max(z0, z1), y0: y + y0, y1: y + y1 });
  const floor = (x0: number, x1: number, z0: number, z1: number, h: number) => {
    block(x0, x1, z0, z1, h - 0.16, h);
    w.platforms.push({ minX: x + x0, maxX: x + x1, minZ: z + z0, maxZ: z + z1, y: y + h });       // (also tells the footsteps that it is wood)
  };
  const T = 0.3, RAIL = 1.0;
  for (const [cx, cz] of CORNERS) w.addCollider(x + cx * LEG, z + cz * LEG, 0.17);

  // ---- foot platform and gangway
  floor(-BASE, BASE, -BASE, BASE, 0);
  floor(TOWER_GANGWAY.x, -BASE, -2.55, -1.35, 0);
  const b = BASE - 0.12;
  block(b, b + T, -BASE, BASE, 0, RAIL); block(-BASE, BASE, b, b + T, 0, RAIL); block(-BASE, BASE, -b - T, -b, 0, RAIL);
  block(-b - T, -b, -1.38, BASE, 0, RAIL); block(-b - T, -b, -BASE, -2.52, 0, RAIL);

  // ---- six flights, a landing at every corner, a rail on both sides
  const mid = (IN + OUT) / 2, half = (OUT - IN) / 2, PARTS = 4;
  for (let k = 0; k < FLIGHTS; k++) {
    const [ax, az] = CORNERS[k % 4], [bx, bz] = CORNERS[(k + 1) % 4];
    const ox = (ax + bx) / 2, oz = (az + bz) / 2, dx = (bx - ax) / 2, dz = (bz - az) / 2;           // outwards, and along the flight
    const y0 = FLIGHT * k, at = (s: number, r: number): [number, number] => [ox * r + dx * s, oz * r + dz * s];
    const [px, pz] = at(-IN, mid), [qx, qz] = at(IN, mid);
    w.addDeck(x + px, z + pz, y + y0, x + qx, z + qz, y + y0 + FLIGHT, half, undefined, undefined, 0.1, 0.1);
    for (let i = 0; i < PARTS; i++) {
      const s0 = -IN + 2 * IN * i / PARTS, s1 = -IN + 2 * IN * (i + 1) / PARTS;
      // the first two flights are boarded in underneath, the others can be walked under
      const lo = k < 2 ? 0 : y0 + FLIGHT * i / PARTS - 0.25, hi = y0 + FLIGHT * (i + 1) / PARTS + 0.85;
      for (const [r0, r1] of [[IN - T, IN], [OUT, OUT + T]]) { const [cx, cz] = at(s0, r0), [ex, ez] = at(s1, r1); block(cx, ex, cz, ez, lo, hi); }
    }
    if (k < FLIGHTS - 1) {
      const h = y0 + FLIGHT, e = OUT + T;
      floor(Math.min(bx * IN, bx * OUT), Math.max(bx * IN, bx * OUT), Math.min(bz * IN, bz * OUT), Math.max(bz * IN, bz * OUT), h);
      block(bx * OUT, bx * e, bz * IN, bz * e, h - 0.2, h + RAIL); block(bx * IN, bx * e, bz * OUT, bz * e, h - 0.2, h + RAIL);
    }
  }
  block(IN - T, IN, IN, OUT, 0, 2.8);                        // the end wall of the store under the stairs

  // ---- the top deck round the stairwell
  const D = TOWER_DECK, WELL = 0.35;
  floor(-HALF, HALF, -HALF, WELL, D);
  floor(-IN, HALF, WELL, IN, D);
  floor(IN, HALF, IN, HALF, D);
  floor(-HALF, -OUT, WELL, HALF, D); floor(-OUT, IN, OUT, HALF, D);
  const r = HALF - 0.12;
  block(-HALF, HALF, -r - T, -r, D, D + RAIL); block(-HALF, HALF, r, r + T, D, D + RAIL); block(-r - T, -r, -HALF, HALF, D, D + RAIL);
  block(r, r + T, -HALF, -0.72, D, D + RAIL); block(r, r + T, 0.82, HALF, D, D + RAIL);          // open where the zip line leaves
  block(-HALF, -IN + 0.05, 0.05, WELL, D, D + RAIL);
  block(-IN - 0.05, -IN + 0.25, 0.05, IN, D, D + RAIL); block(-IN, IN - 0.05, IN - T, IN - 0.05, D, D + RAIL);
  block(IN, IN + T, OUT, HALF, D, D + RAIL);
  block(-2.67, -1.43, -2.62, -1.78, D, D + 0.82); block(1.97, 2.73, -2.76, -1.24, D, D + 0.45);  // chart table, locker
}
