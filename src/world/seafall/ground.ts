import type { GameAssets } from '../../core/Assets';
import PLAN from './plan.json';
import SHAPE from './shape.json';

/**
 * 海崖瀑布 on the north-east coast: where everything lies, and what the ground needs for it. All numbers are in plan.json, in
 * the cliff's own axes: u out to sea, w along the shore towards the hot springs. tools/blender/build_seafall.py builds the rock
 * from it and writes back what the game has to know of the rock (shape.json): how far the island's ground goes down to stay
 * under it, the beds of the pools and streams, where ferns find a hold.
 */
export interface FallPlan { u: number; w: number; y: number; width: number; /** how fast the water leaves the edge */ v: number }
export interface PoolPlan { id: string; u: number; w: number; ru: number; rw: number; y: number; deep: number }
interface Bed { w0: number; u0: number; step: number; nw: number; nu: number; y: number[] }
type P3 = readonly [number, number, number];

const { axes: AXES } = PLAN;
export const FALLS: readonly FallPlan[] = PLAN.falls;
export const POOLS: readonly PoolPlan[] = PLAN.pools;
export const BEDS = SHAPE.beds as Record<string, Bed>;
/** Places on the damp rock: w, y, u, the way it faces there, how wet it is. */
export const HOLDS = SHAPE.ferns as number[][];
/** The rock under the brook and under the run-off of the lowest pool: u, w, height, width of the water. */
export const BROOK_BED = SHAPE.brook as number[][];
export const OUTLET_BED = SHAPE.outlet as number[][];
/** The way round behind the last curtain: u, w, height. */
export const WAY = PLAN.way as unknown as readonly P3[];
/** Level rock at the top, where the path ends and the rope begins (its pins at ROPE.u); and the ledge where the boobies live. */
export const TOP = PLAN.top, LEDGE = PLAN.ledge, SPRING = PLAN.spring, ROPE = { u: -27.1, w: PLAN.rope.w };

/** From the cliff's axes to the island's, and back. */
export const out = (u: number, w: number): [number, number] => [AXES.x + u * AXES.out[0] + w * AXES.along[0], AXES.z + u * AXES.out[1] + w * AXES.along[1]];
export const into = (x: number, z: number): [number, number] => { const dx = x - AXES.x, dz = z - AXES.z; return [dx * AXES.out[0] + dz * AXES.out[1], dx * AXES.along[0] + dz * AXES.along[1]]; };
/** Out to sea and along the shore, as directions on the island. */
export const OUT = { x: AXES.out[0], z: AXES.out[1] } as const, ALONG = { x: AXES.along[0], z: AXES.along[1] } as const;

/** From the forecourt of the hot springs over their brook and along the foot of the slope to the lowest pool. */
const PATH: readonly (readonly [number, number])[] = [
  [351.6, -203.2], [351.9, -205.6], [352, -207.4], [351.8, -209.4], [350.4, -213.5], [347.4, -219.5], [343, -227], [338, -235.6], [332.6, -243.6], [326, -251.2], [318.4, -258.6], [310.4, -265.6], [302.4, -272.8], [295, -280.2], [288.4, -287.4], [282.6, -294.4], [279.6, -298], [277.9, -300],
];
/** From the steps above the hot springs up over the meadow to the edge of the cliff. */
const UPPER: readonly (readonly [number, number])[] = [
  [306.4, -194], [303.6, -190.9], [299, -189.6], [295.2, -191.4], [293.4, -196], [293, -202], [293.2, -208.5], [292, -215], [289.4, -221.4], [286.4, -227.6], [283, -234], [279.2, -240.4], [275, -246.6], [270.6, -252.6], [266.2, -258.6], [261.8, -264.6], [257.4, -270.2], [252.8, -275.4], [248.6, -279.6], [246.6, -281.4],
];

/** The slope up to the level rock: along the cliff from w0 to w1, from one height to the other. */
const RAMP = { u: -26.4, w0: 27, y0: 43, w1: 11.6, y1: 46.78 };

const step = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Height of the rock under a pool, or the pool's own rim outside of what is known of it. */
export function bedAt(p: PoolPlan, u: number, w: number): number {
  const b = BEDS[p.id], fx = (w - b.w0) / b.step, fz = (u - b.u0) / b.step;
  if (fx < 0 || fz < 0 || fx >= b.nw - 1 || fz >= b.nu - 1) return p.y + 0.75;
  const i = fx | 0, j = fz | 0, s = fx - i, t = fz - j, k = j * b.nw + i;
  return ((b.y[k] * (1 - s) + b.y[k + 1] * s) * (1 - t) + (b.y[k + b.nw] * (1 - s) + b.y[k + b.nw + 1] * s) * t) / 100;
}
/** The pool that holds (x, z), if there is water there. */
export function inPool(p: PoolPlan, x: number, z: number): boolean { const [u, w] = into(x, z); return Math.hypot((u - p.u) / p.ru, (w - p.w) / p.rw) < 1.35 && bedAt(p, u, w) < p.y - 0.03; }

/** What the lowest pool gives away runs over the sand to the sea: u, w, level, width. */
export const RUN = PLAN.outlet as unknown as readonly (readonly [number, number, number, number])[];

/** Lowers the ground under the rock, paints it, lets the run-off find its way over the sand and lays out the two paths. Works on the loaded data, before the paths are paved. */
export function applySeaFall(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height, was = h.slice();
  const ground = (x: number, z: number): number => was[Math.round((z + half) / cell) * n + Math.round((x + half) / cell)];
  for (const [k, y] of SHAPE.cut) h[k] = Math.min(h[k], y);
  // the last stretch of the upper path climbs to the level rock on top: a ramp for its steps, sloping off on both sides
  for (let k = 0; k < h.length; k++) {
    const x = (k % n) * cell - half, z = Math.floor(k / n) * cell - half;
    if (x < 235 || x > 275 || z < -295 || z > -255) continue;
    const [u, w] = into(x, z), side = Math.max(0, Math.abs(u - RAMP.u) - 2.2), y = RAMP.y1 + (RAMP.y0 - RAMP.y1) * step(0, 1, (w - RAMP.w1) / (RAMP.w0 - RAMP.w1)) - Math.max(0, RAMP.w1 - w) * 1.5;
    // (steeper than the slope itself on the side of the sea, or it would never meet the ground again before the beach)
    if (w < RAMP.w0 && side < 10) h[k] = Math.max(h[k], y - side * (u > RAMP.u ? 1.9 : 0.85));
  }
  // the run-off, from where it leaves the rock
  const sand = RUN.slice(2), near = (u: number, w: number): [number, number, number] => {
    let best: [number, number, number] = [99, 0, 1];
    for (let i = 1; i < sand.length; i++) {
      const a = sand[i - 1], b = sand[i], du = b[0] - a[0], dw = b[1] - a[1], t = Math.min(1, Math.max(0, ((u - a[0]) * du + (w - a[1]) * dw) / (du * du + dw * dw))), d = Math.hypot(a[0] + du * t - u, a[1] + dw * t - w);
      if (d < best[0]) best = [d, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
    }
    return best;
  };
  const [cx, cz] = out(13, -4), R = 11;
  for (let j = Math.ceil((cz - R + half) / cell); j < (cz + R + half) / cell; j++) for (let i = Math.ceil((cx - R + half) / cell); i < (cx + R + half) / cell; i++) {
    const [u, w] = into(i * cell - half, j * cell - half), [d, y, wide] = near(u, w), k = j * n + i;
    h[k] += (Math.min(h[k], y - 0.32) - h[k]) * (1 - step(wide * 0.35, wide * 0.5 + 1.5, d));
  }
  // bare rock under the rock, so that no blade of grass comes through; wet stone and shade in the hollows; wet sand by the run-off
  const m = assets.mapSize, px = size / m, sp = assets.splat, aux = assets.aux, cut = new Set(SHAPE.cut.map((c) => c[0]));
  const [x0, z0] = [215, -335], [x1, z1] = [300, -262];
  for (let b = Math.floor((z0 + half) / px); b < (z1 + half) / px; b++) for (let a = Math.floor((x0 + half) / px); a < (x1 + half) / px; a++) {
    const x = (a + 0.5) * px - half, z = (b + 0.5) * px - half, o = (b * m + a) * 4, i = Math.floor((x + half) / cell), j = Math.floor((z + half) / cell), k = j * n + i;
    if (cut.has(k) || cut.has(k + 1) || cut.has(k + n) || cut.has(k + n + 1)) {
      // down on the beach the rock stands in sand, and the sand goes on under it
      const low = 1 - step(2.6, 4.2, was[k] + 0.7 * Math.sin(x * 1.3 + z * 0.7) * Math.sin(z * 1.1 - x * 0.4));
      sp[o] = 255 * low; sp[o + 1] = 0; sp[o + 2] = 255 * (1 - low); aux[o + 3] = Math.min(aux[o + 3], 120 + 70 * low);
    }
    // the bank under the ramp is too steep for grass on the side of the sea
    const [u, w] = into(x, z), bare = step(1, 2.6, u - RAMP.u - 1.6 + 0.8 * Math.sin(x * 0.9 + z * 1.7)) * step(-13, -16, u) * step(RAMP.w0 + 4, RAMP.w0 - 2, w) * step(RAMP.w1 - 6, RAMP.w1 - 2, w);
    if (bare > 0) { sp[o] *= 1 - bare; sp[o + 1] *= 1 - bare; sp[o + 2] += (255 - sp[o + 2]) * bare; }
    const [d, , wide] = near(u, w), wet = 1 - step(wide * 0.5, wide * 0.5 + 1.6, d);
    if (wet > 0) aux[o + 3] = Math.min(aux[o + 3], 255 - 190 * wet);
  }
  assets.meta.paths.push({ id: 'seaFall', pts: PATH.map(([x, z]) => [x, ground(x, z), z]) }, { id: 'seaFallTop', pts: UPPER.map(([x, z]) => [x, h[Math.round((z + half) / cell) * n + Math.round((x + half) / cell)], z]) });
}

/** Where the ground was taken away for the rock: nothing is planted there. */
export function* covered(meta: GameAssets['meta']): Generator<[number, number]> {
  const cell = meta.size / (meta.n - 1);
  for (const [k] of SHAPE.cut) yield [(k % meta.n) * cell - meta.size / 2, Math.floor(k / meta.n) * cell - meta.size / 2];
}
