import type { GameAssets } from '../core/Assets';
import type { World } from '../world/World';
import { VILLAS, toLocal, toWorld } from './sites';

/**
 * Levels the ground under every villa before the terrain is built: the pad becomes flat, pool basins are dug out,
 * and a ring around the pad eases back into the natural slope. Also clears the grass from under the floors.
 * Works on the loaded height and splat data, so nothing has to be baked again.
 */
export function applyVillaPads(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height;
  const smooth = (t: number) => t * t * (3 - 2 * t);
  for (const s of VILLAS) {
    const f = s.flat, reach = Math.max(Math.abs(f[0]), Math.abs(f[1]), Math.abs(f[2]), Math.abs(f[3])) * 1.5 + s.blend;
    const i0 = Math.max(0, Math.floor((s.x - reach + half) / cell)), i1 = Math.min(n - 1, Math.ceil((s.x + reach + half) / cell));
    const j0 = Math.max(0, Math.floor((s.z - reach + half) / cell)), j1 = Math.min(n - 1, Math.ceil((s.z + reach + half) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const [lx, lz] = toLocal(s, -half + i * cell, -half + j * cell);
      for (const [cx, cz, r, level, blend] of s.rounds ?? []) {
        const q = Math.hypot(lx - cx, lz - cz) - r;
        if (q < blend) h[j * n + i] += (level - h[j * n + i]) * smooth(1 - Math.max(q, 0) / blend);
      }
      const dx = Math.max(f[0] - lx, 0, lx - f[2]), dz = Math.max(f[1] - lz, 0, lz - f[3]), d = Math.hypot(dx, dz);
      if (d >= s.blend) continue;
      let target = s.pad;
      for (const p of s.pits) if (lx > p[0] && lx < p[2] && lz > p[1] && lz < p[3]) target = s.pad - p[4];
      const k = j * n + i;
      h[k] += (target - h[k]) * smooth(1 - d / s.blend);
    }
    // no grass under the house and the terrace: the splat map's green channel is bare earth
    const m = assets.mapSize, px = size / m, sp = assets.splat;
    const a0 = Math.max(0, Math.floor((s.x - reach + half) / px)), a1 = Math.min(m - 1, Math.ceil((s.x + reach + half) / px));
    const b0 = Math.max(0, Math.floor((s.z - reach + half) / px)), b1 = Math.min(m - 1, Math.ceil((s.z + reach + half) / px));
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      const [lx, lz] = toLocal(s, -half + (a + 0.5) * px, -half + (b + 0.5) * px);
      for (const r of s.bare) {
        if (lx > r[0] - 0.4 && lx < r[2] + 0.4 && lz > r[1] - 0.4 && lz < r[3] + 0.4) {
          const o = (b * m + a) * 4;
          if (sp[o] > 140) { sp[o] = 255; sp[o + 1] = 0; sp[o + 2] = 0; }        // a beach stays sand right up to the walls
          else { sp[o] = 0; sp[o + 1] = 255; sp[o + 2] = 0; }
          break;
        }
      }
    }
  }
}

/** Keeps the baked trees, bushes and rocks off the pads. Call before the vegetation is placed. */
export function clearVillaPads(world: World): void {
  const step = 4, r = 3.6;
  for (const s of VILLAS) {
    for (const f of [s.flat, ...(s.clear ?? [])]) {
      for (let lx = f[0] + 1; lx <= f[2] - 1 + 0.01; lx += step) for (let lz = f[1] + 1; lz <= f[3] - 1 + 0.01; lz += step) {
        const [x, z] = toWorld(s, Math.min(lx, f[2] - 1), Math.min(lz, f[3] - 1));
        world.keepClear(x, z, r);
      }
    }
  }
}

/** Terraces and walks (`bare`) and round yards (as strips from west to east) for the grass to keep off, to the quarter metre: the splat map alone is too coarse for a walk. */
export function pavedGround(): { minX: number; maxX: number; minZ: number; maxZ: number }[] {
  const out: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [], step = 0.25;
  for (const s of VILLAS) for (const [cx, cz, , , , r] of s.rounds ?? []) {
    const [x, z] = toWorld(s, cx, cz);
    for (let d = -r; d < r; d += step) { const m = d + step / 2, w = Math.sqrt(Math.max(0, r * r - m * m)); out.push({ minX: x - w, maxX: x + w, minZ: z + d, maxZ: z + d + step }); }
  }
  for (const s of VILLAS) for (const [x0, z0, x1, z1] of s.bare) {
    const [ax, az] = toWorld(s, x0, z0), [bx, bz] = toWorld(s, x1, z1);
    out.push({ minX: Math.min(ax, bx), maxX: Math.max(ax, bx), minZ: Math.min(az, bz), maxZ: Math.max(az, bz) });
  }
  return out;
}
