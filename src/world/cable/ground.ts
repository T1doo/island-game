import type { GameAssets } from '../../core/Assets';
import { beside, GROUND, HANG, LENGTH, PLINTH, ropeAt, STATIONS, WAYS_THERE, type StationId } from './line';

const step = (t: number): number => { const v = Math.min(1, Math.max(0, t)); return v * v * (3 - 2 * v); };
/** How far the levelled ground reaches past the plinth: beside it, in front and behind, where one arrives. */
const SIDE = 0.8, FRONT = 0.6, BACK = 3.2;

/** How far outside the levelled yard of a station a point is. */
function outside(id: StationId, x: number, z: number): number {
  const f = STATIONS[id], c = Math.cos(f.yaw), n = Math.sin(f.yaw), dx = x - f.x, dz = z - f.z, a = dx * c - dz * n, b = dx * n + dz * c;
  return Math.hypot(Math.max(0, Math.abs(a) - PLINTH.half - SIDE), Math.max(0, b - PLINTH.front - FRONT, PLINTH.back - BACK - b));
}

/** Levels the ground for the two stations and lays out the paths to them. Works on the loaded data, before the paths are paved. */
export function applyCable(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height, m = assets.mapSize, px = size / m, sp = assets.splat, R = 17;
  for (const id of ['top', 'low'] as const) {
    const f = STATIONS[id], y = GROUND[id];
    for (let j = Math.ceil((f.z - R + half) / cell); j <= (f.z + R + half) / cell; j++) for (let i = Math.ceil((f.x - R + half) / cell); i <= (f.x + R + half) / cell; i++) {
      const k = j * n + i;
      h[k] += (y - h[k]) * (1 - step((outside(id, i * cell - half, j * cell - half) - cell * 0.5) / 4));
    }
    // trodden earth round the plinth
    for (let b = Math.floor((f.z - R + half) / px); b < (f.z + R + half) / px; b++) for (let a = Math.floor((f.x - R + half) / px); a < (f.x + R + half) / px; a++) {
      const o = (b * m + a) * 4, bare = 1 - step((outside(id, (a + 0.5) * px - half, (b + 0.5) * px - half) + 0.4) / 1.4);
      if (bare > 0) { sp[o + 1] = Math.max(sp[o + 1], 215 * bare); sp[o + 2] *= 1 - bare; sp[o] *= 1 - 0.8 * bare; }
    }
  }
  // nothing sticks up into the way of the cabins: where they come in low, the slope is taken down under them
  const [ox, oz] = beside(0), [ex, ez] = beside(1), ux = ex - ox, uz = ez - oz;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const dx = i * cell - half - ox, dz = j * cell - half - oz, s = dx * ux + dz * uz, off = Math.abs(dz * ux - dx * uz);
    if (s < 2 || s > LENGTH - 2 || off > 9) continue;
    const top = ropeAt(s) - HANG - 1.5 + Math.max(0, off - 4.2) * 0.9, k = j * n + i;
    if (h[k] > top) h[k] = top;
  }
  const ground = (x: number, z: number) => h[Math.round((z + half) / cell) * n + Math.round((x + half) / cell)];
  for (const id of ['top', 'low'] as const) assets.meta.paths.push({ id: id === 'top' ? 'cableTop' : 'cableLow', pts: WAYS_THERE[id].map(([x, z]) => [x, ground(x, z), z]) });
}

/** Whether a small square of ground lies under a station: no grass there. */
export function cableFloors(): { minX: number; maxX: number; minZ: number; maxZ: number }[] {
  const out: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [], d = 0.5;
  for (const id of ['top', 'low'] as const) { const f = STATIONS[id]; for (let x = Math.floor((f.x - 11) / d) * d; x < f.x + 11; x += d) for (let z = Math.floor((f.z - 11) / d) * d; z < f.z + 11; z += d) if (outside(id, x + d / 2, z + d / 2) === 0) out.push({ minX: x, maxX: x + d, minZ: z, maxZ: z + d }); }
  return out;
}
