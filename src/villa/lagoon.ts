import { slideLine } from '../world/slides';
import { VILLAS, floorY, toLocal, toWorld } from './sites';

/**
 * 泻湖水上屋 stands in the sea, and its lowest rooms on the bottom of it. What the water and its animals need to know
 * about the house is here; the shapes repeat tools/villa/villa_e.py (local space: y 0 is the deck).
 */
const SITE = VILLAS.find((s) => s.id === 'e')!, Y = floorY(SITE);

/** The water slide from the sky deck into the lagoon (SLIDE in villa_e.py). */
const LINE: [number, number, number][] = [[-8.0, 7.42, 3.4], [-9.6, 7.2, 3.4], [-13.0, 6.1, 3.2], [-16.6, 4.7, 5.2], [-18.4, 3.4, 9.4], [-17.0, 2.1, 13.4], [-14.6, 0.7, 16.2], [-14.0, -0.7, 19.6], [-14.4, -1.25, 22.4], [-14.6, -1.36, 24.0]];
const [gx, gz] = toWorld(SITE, -7.3, 3.4);
export const LAGOON_SLIDE = { ...slideLine(LINE.map(([x, y, z]) => { const [wx, wz] = toWorld(SITE, x, z); return [wx, Y + y, wz] as [number, number, number]; }), 0.52, [gx, gz, Y + 7.2, 1.7]), toss: 3.4 };

/** The stone core with the stairs and the cellar: [x0, z0, x1, z1]. */
const CORE = [-8.15, -10.65, 1.15, -2.05];
/** The glass vaults: middle line, half width, from z to z, height of the crown. */
const VAULTS = [[-6.9, 3.6, 3.2, 18.6, -3.7], [-6.9, 1.4, -2.05, 3.2, -4.5]];

/** The house as the fish see it: height of the glass (or of the stone, far above the water) over a point of the bottom. */
function roofOf(x: number, z: number): number {
  const [lx, lz] = toLocal(SITE, x, z);
  if (lx < -14 || lx > 5 || lz < -14 || lz > 22) return -Infinity;
  if (lx > CORE[0] - 0.3 && lx < CORE[2] + 0.3 && lz > CORE[1] - 0.3 && lz < CORE[3] + 0.3) return 5;
  let top = -Infinity;
  for (const [cx, hw, z0, z1, crown] of VAULTS) {
    // a wider and rounder hill than the glass itself, so that a fish begins to rise before it gets there
    const u = Math.max(Math.abs(lx - cx) / (hw + 1.6), z0 - lz > 0 ? 1 + z0 - lz : 0, (lz - (z1 - 1.8)) / 3.4);
    if (u < 1) top = Math.max(top, Y - 7.2 + (crown + 7.2 + 0.15) * Math.pow(1 - Math.pow(Math.max(u, 0), 3.2), 0.6));
  }
  return top;
}

interface SeaLike {
  flora: { keepBare(x: number, z: number, r: number): void };
  fauna: { roofAt: ((x: number, z: number) => number) | null; homes: { kind: string; x: number; y: number; z: number }[] };
}

/** Call once, after the sea is made and before its first frame. */
export function settleLagoonHouse(sea: SeaLike, ocean: { dryHouse(x0: number, z0: number, x1: number, z1: number): void }): void {
  const [ax, az] = toWorld(SITE, CORE[0], CORE[1]), [bx, bz] = toWorld(SITE, CORE[2], CORE[3]);
  ocean.dryHouse(Math.min(ax, bx) + 0.05, Math.min(az, bz) + 0.05, Math.max(ax, bx) - 0.05, Math.max(az, bz) - 0.05);
  // nothing grows inside
  const bare = (x: number, z: number, r: number) => { const [wx, wz] = toWorld(SITE, x, z); sea.flora.keepBare(wx, wz, r); };
  for (let z = 3.2; z <= 18.4; z += 1.9) bare(-6.9, z, 4.5);
  for (let z = -2; z < 3; z += 1.5) bare(-6.9, z, 2.4);
  for (let x = -7; x <= 0.5; x += 2.4) for (let z = -9.5; z <= -3; z += 2.2) bare(x, z, 2.6);
  // and the reef's fish keep the people in the glass hall company
  sea.fauna.roofAt = roofOf;
  const home = (kind: string, x: number, y: number, z: number) => { const [wx, wz] = toWorld(SITE, x, z); sea.fauna.homes.push({ kind, x: wx, y: Y + y, z: wz }); };
  home('chromis', -12.6, -5.4, 7); home('chromis', -11.6, -4.6, 15.5); home('chromis', -1.2, -5.6, 9.5); home('chromis', -7.5, -5.2, 22.5);
  home('sergeant', -7, -4.4, 12); home('sergeant', -6.5, -5, 21.5);
  home('yellowTang', -6.8, -4.6, 9); home('yellowTang', -12, -5.8, 12); home('blueTang', -6, -4.6, 15); home('blueTang', -2, -5.8, 14);
  home('butterfly', -11.8, -6, 9); home('butterfly', -2.2, -6, 6); home('butterfly', -8.5, -6, 21);
  home('angel', -7, -5.2, 14); home('angel', -12, -5.6, 5); home('parrot', -7, -4.8, 14); home('turtle', -8, -3.2, 13);
}
