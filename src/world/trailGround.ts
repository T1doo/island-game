import type { GameAssets } from '../core/Assets';
import { planRoute, type RoutePlan, type Station } from './routePlan';

/** The trail as it was planned on the natural ground, before the ground was cut for it. */
let plan: RoutePlan | null = null;
export const trailPlan = (): RoutePlan => plan!;

/** Height of the ground as it is drawn: every square of the grid is two triangles. */
export function groundOf(assets: Pick<GameAssets, 'meta' | 'height'>): (x: number, z: number) => number {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height;
  return (x: number, z: number) => {
    const fx = (x + half) / cell, fz = (z + half) / cell, i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i;
    return u + v <= 1 ? h[k] + (h[k + 1] - h[k]) * u + (h[k + n] - h[k]) * v
      : h[k + n + 1] + (h[k + n] - h[k + n + 1]) * (1 - u) + (h[k + 1] - h[k + n + 1]) * (1 - v);
  };
}

/** The ground lies this far under the top of the paving. */
const UNDER = 0.1;

/**
 * Digs the bed of the stone path: wherever the ground would stand above the paving it is cut away, no further than it has
 * to be. And the broad band of bare earth that the old footpath had worn is drawn in, so that grass and leaves come
 * up to the kerb. Works on the loaded data, after everything else that shapes the ground near the trail.
 */
export function applyTrail(assets: Pick<GameAssets, 'meta' | 'height' | 'splat' | 'mapSize'>): void {
  const heightAt = groundOf(assets);
  const steepAt = (x: number, z: number) => { const dx = heightAt(x + 1, z) - heightAt(x - 1, z), dz = heightAt(x, z + 1) - heightAt(x, z - 1); return 2 / Math.hypot(dx, 2, dz); };
  const pts = (id: string) => assets.meta.paths.find((p) => p.id === id)!.pts;
  plan = planRoute({ heightAt, steepAt }, pts('main'), pts('summit'));
  const S = plan.stations;

  digBed(assets, S);
  // other paths keep their earth where they join
  const others: [number, number][] = [];
  for (const p of assets.meta.paths) if (p.id !== 'main' && p.id !== 'summit') for (let i = 1; i < Math.min(p.pts.length, 6); i++) {
    const [ax, , az] = p.pts[i - 1], [bx, , bz] = p.pts[i];
    for (let k = 0; k < 6; k++) others.push([ax + (bx - ax) * k / 6, az + (bz - az) * k / 6]);
  }
  drawIn(assets, S, others);
}

type Ground = Pick<GameAssets, 'meta' | 'height' | 'splat' | 'mapSize'>;
type Bed = Pick<Station, 'x' | 'y' | 'z' | 'dx' | 'dz' | 'half'>;

/** Cuts the ground away under a line of paved stations (`half` > 0), and lays the banks beside it back. */
export function digBed(assets: Ground, S: readonly Bed[], under = UNDER): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height;
  const heightAt = groundOf(assets);
  const before = h.slice();
  // a point that stands too high pulls down the three corners of its triangle, each by its share
  for (let pass = 0; pass < 6; pass++) for (let i = 0; i < S.length - 1; i++) {
    const a = S[i], b = S[i + 1];
    if (!a.half || !b.half) continue;
    for (const t of [0, 0.25, 0.5, 0.75]) for (let o = -1; o <= 1; o += 0.2) {
      const w = (a.half + 0.04) * o, x = a.x + (b.x - a.x) * t - a.dz * w, z = a.z + (b.z - a.z) * t + a.dx * w, top = a.y + (b.y - a.y) * t - under;
      const over = heightAt(x, z) - top;
      if (over <= 0.002) continue;
      const fx = (x + half) / cell, fz = (z + half) / cell, ci = fx | 0, cj = fz | 0, u = fx - ci, v = fz - cj, k = cj * n + ci;
      const [p, q, r, wp, wq, wr] = u + v <= 1 ? [k, k + 1, k + n, 1 - u - v, u, v] : [k + n + 1, k + n, k + 1, u + v - 1, 1 - u, 1 - v];
      const f = over / (wp * wp + wq * wq + wr * wr);
      h[p] -= wp * f; h[q] -= wq * f; h[r] -= wr * f;
    }
  }

  // what is left standing beside a deep cut would be a thin blade of earth: the bank is laid back, a little less with every vertex
  const dug = new Map<number, number>(), level = new Map<number, [number, number]>();
  for (const s of S) if (s.half) { const a = Math.round((s.x + half) / cell), b = Math.round((s.z + half) / cell); for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const k = (b + j) * n + a + i, d = Math.hypot((a + i) * cell - half - s.x, (b + j) * cell - half - s.z), l = level.get(k); dug.set(k, before[k] - h[k]); if (!l || d < l[0]) level.set(k, [d, s.y]); } }
  for (let pass = 0; pass < 3; pass++) {
    const next: [number, number][] = [];
    for (const [k, d] of dug) {
      const m = Math.max(...[1, -1, n, -n].map((o) => dug.get(k + o) ?? 0)) * 0.62, r = [n + 1, n - 1, 1 - n, -1 - n].reduce((t, o) => Math.max(t, dug.get(k + o) ?? 0), 0) * 0.5;
      if (Math.max(m, r) > d) next.push([k, Math.max(m, r)]);
    }
    for (const [k, d] of next) dug.set(k, d);
  }
  for (const [k, d] of dug) if (d > 0) h[k] = Math.min(h[k], Math.max(before[k] - d, level.get(k)![1] - 0.25));
}

/** The band of bare earth along a paved path shrinks to a hand's breadth beyond its edge, except near the points `others`. */
export function drawIn(assets: Ground, S: readonly Bed[], others: readonly [number, number][] = [], reach = 1.9): void {
  const half = assets.meta.size / 2;
  const m = assets.mapSize, px = assets.meta.size / m, sp = assets.splat;
  const REACH = 6, near = new Map<number, number>();
  for (const s of S) {
    if (!s.half) continue;
    const a0 = Math.floor((s.x - REACH + half) / px), a1 = Math.ceil((s.x + REACH + half) / px), b0 = Math.floor((s.z - REACH + half) / px), b1 = Math.ceil((s.z + REACH + half) / px);
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      const d = Math.hypot(-half + (a + 0.5) * px - s.x, -half + (b + 0.5) * px - s.z), key = b * m + a;
      if (d < REACH && d < (near.get(key) ?? 99)) near.set(key, d);
    }
  }
  for (const [key, d] of near) {
    const x = -half + (key % m + 0.5) * px, z = -half + (Math.floor(key / m) + 0.5) * px, o = key * 4;
    if (d < 1.15) { if (sp[o] < 128) sp[o + 1] = Math.max(sp[o + 1], 235); continue; }
    if (d < reach || others.some((q) => Math.hypot(q[0] - x, q[1] - z) < 3.2)) continue;
    sp[o + 1] *= Math.min(1, 0.35 + Math.max(0, (d - 4) / (REACH - 4)) * 0.65);
  }
}
