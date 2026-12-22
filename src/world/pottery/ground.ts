import type { GameAssets } from '../../core/Assets';
import type { Station } from '../routePlan';
import { digBed, drawIn, groundOf } from '../trailGround';
import { BRANCHES, fine, forestWays, grade, type Joint } from '../waysGround';

/**
 * The ground of 溪山窑, the pottery beside the river: an even slope for the dragon kiln that climbs the hill, and the
 * stone way that leaves the river path, goes over the water on an arch and ends at the gate of the court. The house
 * and the kiln themselves are tools/villa/villa_pottery.py; Pottery.ts builds the way and its bridge.
 */
export const POTTERY = { x: 232, z: 104, court: 10.95 };
/** The dragon kiln in the world: its middle, its fire mouth, its chimney, and how it climbs (KZ, K0, K1, RISE in villa_pottery.py). */
export const KILN = { x: 221, foot: 84, top: 57, rise: 0.2 };
/** Height of the slope it lies on. */
export const kilnGround = (z: number): number => POTTERY.court + Math.max(0, KILN.foot - z) * KILN.rise;

/** Where the way crosses the river: a point of the river in the middle, the direction of the bridge (towards the pottery), and the heights that matter. */
export const BRIDGE = { x: 202.17, z: 113.72, dx: 0.485, dz: -0.875, water: 8.73, crown: 12.24, west: 9.72, east: 11.36, half: 1.3 };
/** Half the span of its arch, where the arch springs, and how far it rises. */
export const ARCH = { span: 3.95, spring: BRIDGE.water - 0.25, rise: 3.2 };
/** Height of the paving `t` metres past the middle (negative on the side of the river path). */
export const deckOf = (t: number): number => {
  const b = BRIDGE, flat = 1.15, d = Math.max(0, Math.abs(t) - flat);
  return Math.max(t < 0 ? b.west : b.east, b.crown - d * 0.5);
};
/** Beyond this the bridge ends, on either side. */
export const REACH = { west: -6.5, east: 4.3 };

export interface PotteryWay { stations: Station[]; joints: Joint[]; /** first and last station on the bridge */ over: [number, number] }
let way: PotteryWay | null = null;
export const potteryWay = (): PotteryWay | null => way;

const smooth = (t: number): number => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };

export function applyPottery(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height;
  const FLAT = 4.4, FADE = 7, i0 = Math.floor((KILN.x - FLAT - FADE + half) / cell), i1 = Math.ceil((KILN.x + FLAT + FADE + half) / cell);
  for (let j = Math.floor((KILN.top - 8 + half) / cell); j <= (KILN.foot + 3 + half) / cell; j++) for (let i = i0; i <= i1; i++) {
    const x = -half + i * cell, z = -half + j * cell, side = Math.max(0, Math.abs(x - KILN.x) - FLAT) / FADE, end = Math.max(0, KILN.top - 2 - z) / 6, w = smooth(1 - Math.hypot(side, end));
    if (z > KILN.foot + 1.2 || w <= 0) continue;                         // from there on lies the levelled ground of the house
    const k = j * n + i;
    h[k] += (kilnGround(z) - 0.12 - h[k]) * w;
  }
  way = plan(assets);
  if (!way) return;
  const { stations: S, over: [a, b] } = way;
  for (const part of [S.slice(0, a + 1), S.slice(b)]) { digBed(assets, part); drawIn(assets, part, [], 1.45); }
  assets.meta.paths = [...assets.meta.paths, { ...assets.meta.paths[0], id: 'pottery', pts: S.map((s) => [s.x, s.y, s.z]) as (typeof assets.meta.paths)[0]['pts'] }];
}

function plan(assets: GameAssets): PotteryWay | null {
  const road = forestWays().find((w) => w.id === 'river')?.stations, B = BRIDGE;
  if (!road) return null;
  const at = (t: number): [number, number] => [B.x + B.dx * t, B.z + B.dz * t], foot = at(-8.2);
  const m = road.reduce((p, s) => (Math.hypot(s.x - foot[0], s.z - foot[1]) < Math.hypot(p.x - foot[0], p.z - foot[1]) ? s : p));
  const side = Math.sign((B.x - m.x) * -m.dz + (B.z - m.z) * m.dx) || 1, nx = -m.dz * side, nz = m.dx * side;
  const joints: Joint[] = [{ x: m.x + nx * (m.half + 0.012), z: m.z + nz * (m.half + 0.012), nx, nz }];
  BRANCHES.push({ x: m.x + nx * m.half, z: m.z + nz * m.half, r: 1.55 });
  // straight over the bridge in steps of a metre, then in a bend to the gate
  const flat: [number, number][] = [[m.x, m.z]], ts: number[] = [NaN];
  for (let t = REACH.west - 0.4; t <= REACH.east + 0.01; t += 0.5) if ((at(t)[0] - m.x) * nx + (at(t)[1] - m.z) * nz > m.half + 0.35) { flat.push(at(t)); ts.push(t); }
  const last = flat.length - 1, gate: [number, number] = [POTTERY.x - 17.75, POTTERY.z];
  for (const p of fine([at(REACH.east), at(REACH.east + 2.2), [gate[0] - 4.6, gate[1] + 0.05], gate]).slice(1)) { flat.push(p); ts.push(NaN); }
  const ground = groundOf(assets);
  let dist = 0;
  const S: Station[] = flat.map(([x, z], i) => {
    const p = flat[Math.max(0, i - 1)], q = flat[Math.min(flat.length - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    if (i) dist += Math.hypot(x - flat[i - 1][0], z - flat[i - 1][1]);
    return { x, z, y: Number.isNaN(ts[i]) ? 0 : deckOf(ts[i]), ground: ground(x, z), dx: (q[0] - p[0]) / l, dz: (q[1] - p[1]) / l, dist, kind: 0 as const, half: B.half };
  });
  S[0].y = m.y;
  const first = 1;
  for (let i = first; i < last && S[i].y <= B.west + 0.01; i++) S[i].y = m.y + (B.west - m.y) * Math.min(1, i / 3);
  grade(ground, S, last, S.length - 1, S[last].y, POTTERY.court + 0.012, false);
  return { stations: S, joints, over: [first, last] };
}
