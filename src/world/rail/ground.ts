import type { GameAssets } from '../../core/Assets';
import { layWay } from '../waysGround';
import { beside, ENDS, GATES, GROUND, LENGTH, PLATFORM, railAt, railNear, STOPS, TRESTLE } from './line';

/** Half the width of the level bed, how fast the banks rise out of a cutting and fall from an embankment, and how far they may reach. */
const HALF = 1.75, CUT = 0.82, FILL = 0.62, REACH = 9;

/** Level ground on the platform's side reaches out this far at `s` (0 where there is no station). */
function yard(s: number, side: number): number {
  let out = 0;
  for (const p of STOPS) if (p.side === side) { const off = Math.max(p.from - 0.8 - s, s - p.to - (p.id === 'hamlet' ? 3.4 : 0.8), 0); if (off < 3) out = Math.max(out, (p.out + (p.id === 'tea' ? 0.1 : 0.9)) * (1 - off / 3)); }
  return out;
}

/**
 * The bed of the railway: a cutting where the ground stands too high, an embankment where it lies too low, untouched
 * under the trestle except for what would stand up into it. Bare stony earth beside the ballast, rock in the steep banks.
 * Works on the loaded data, after everything else that shapes the ground.
 */
export function applyRailway(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height;
  const x0 = 220, x1 = 516, z0 = 66, z1 = 280, spot = railAt(0), pad = cell * 0.7;
  /** what the railway wants at a place: how far off the bed it is, and the height of the bed there */
  const bed = (x: number, z: number) => {
    const near = railNear(x, z, REACH + HALF + 4);
    if (!near) return null;
    const s = Math.min(LENGTH, Math.max(0, near.s)), beyond = Math.max(ENDS[0] - 2.4 - near.s, near.s - ENDS[1] - 2.4, 0);
    railAt(s, spot);
    const wide = Math.max(HALF, yard(s, Math.sign(near.off)));
    return { s, y: spot.y - GROUND, out: Math.hypot(Math.max(0, Math.abs(near.off) - wide - pad), beyond), off: near.off };
  };
  const dug: number[] = [];
  for (let j = Math.ceil((z0 + half) / cell); j <= (z1 + half) / cell; j++) for (let i = Math.ceil((x0 + half) / cell); i <= (x1 + half) / cell; i++) {
    const b = bed(-half + i * cell, -half + j * cell), k = j * n + i;
    if (!b || b.out > REACH) continue;
    const was = h[k];
    h[k] = Math.min(was, b.y + b.out * CUT);
    // earth under the ends of the trestle runs out in a slope of its own
    const open = Math.max(0, Math.min(b.s - TRESTLE.from + 0.4, TRESTLE.to + 0.4 - b.s));
    h[k] = Math.max(h[k], b.y - b.out * FILL - open * 0.75);
    if (Math.abs(h[k] - was) > 0.12) dug.push(k);
  }

  const m = assets.mapSize, px = size / m, sp = assets.splat, to = (v: number) => Math.round((v + half) / px);
  const noise = (a: number, b: number) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
  for (let b = to(z0); b <= to(z1); b++) for (let a = to(x0); a <= to(x1); a++) {
    const q = bed(-half + (a + 0.5) * px, -half + (b + 0.5) * px);
    if (!q || q.s > TRESTLE.from + 1 && q.s < TRESTLE.to - 1) continue;
    const o = (b * m + a) * 4, edge = q.out + (noise(a, b) - 0.5) * 0.9;
    if (edge < 0.25) { sp[o] *= 0.6; sp[o + 1] = Math.max(sp[o + 1], 225); sp[o + 2] = Math.min(sp[o + 2], 40); }
    else if (edge < 1.1) sp[o + 1] = Math.max(sp[o + 1], Math.round(150 * (1.1 - edge)));
  }
  // fresh banks are half bare for a while, the steepest show the rock
  const seen = new Set<number>();
  for (const k of dug) {
    const x = -half + (k % n) * cell, z = -half + Math.floor(k / n) * cell, q = bed(x, z)!;
    if (q.out < 0.4) continue;
    const c = to(x - 0.5 * px), d = to(z - 0.5 * px), steep = Math.hypot(h[k + 1] - h[k - 1], h[k + n] - h[k - n]) / (2 * cell);
    const r = Math.ceil(cell / px / 2);
    for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) {
      const key = (d + v) * m + c + u;
      if (seen.has(key)) continue;
      seen.add(key);
      const o = key * 4, t = noise(c + u, d + v);
      if (steep > 0.55) sp[o + 2] = Math.max(sp[o + 2], Math.round(110 * (steep - 0.4) + 60 * t));
      if (t > 0.45) sp[o + 1] = Math.max(sp[o + 1], Math.round(50 + 90 * t * Math.min(1, steep * 1.4)));
    }
  }

  // a short stone path from every platform to the way that passes it
  const at = (s: number, off: number): [number, number] => { const p = beside(s, off); return [p[0], p[2]]; };
  for (const p of STOPS) {
    const s = (p.from + p.to) / 2 + GATES[p.id][0], foot = p.side * p.out;
    if (p.id === 'tea') layWay(assets, 'stationTea', [at(s, foot - 0.02), at(s, foot - 0.6), at(s, foot - 1.4), at(s, foot - 2.6)], railAt(s).y + PLATFORM - 0.01, null, 0.94);
    else layWay(assets, p.id === 'surf' ? 'stationSurf' : 'stationHamlet', p.id === 'surf' ? [at(s, foot - 0.7), at(s, foot - 3), [493.4, 67.6]] : [at(s, foot + 0.7), at(s, foot + 3), [239.6, 269.2]], null, null, 0.9);
  }
}
