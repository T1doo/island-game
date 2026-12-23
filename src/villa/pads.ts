import type { GameAssets } from '../core/Assets';
import { layRock } from '../sea/seabed';
import { fbm, noise2 } from '../sea/noise';
import type { World } from '../world/World';
import { VILLAS, toLocal, toWorld, type VillaSite } from './sites';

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
    if (!s.ground) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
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
    if (s.bowl) digBowl(assets, s);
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

/** A hollow in the sea floor with a garden of reef rock on its sides: corals and fish settle on what is marked as rock (src/sea). */
function digBowl(assets: GameAssets, s: VillaSite): void {
  const [x0, z0, x1, z1, deep, wide] = s.bowl!, { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height;
  const m = assets.mapSize, px = size / m, sp = assets.splat, reach = wide + 4;
  const smooth = (t: number) => t * t * (3 - 2 * t), clamp = (t: number) => Math.min(1, Math.max(0, t));
  /** how far outside the flat bottom, and how much rock there is */
  const at = (lx: number, lz: number, x: number, z: number): { d: number; rock: number } => {
    const d = Math.hypot(Math.max(x0 - lx, 0, lx - x1), Math.max(z0 - lz, 0, lz - z1)) + 1.6 * noise2(x / 6, z / 6, 501);
    // nothing right against the glass, most of it on the slope, thinning out on the sand above
    const patch = smooth(clamp((fbm(x / 7, z / 7, 2, 503) + 0.32) / 0.3)), edge = Math.min(lx - x0, x1 - lx, lz - z0, z1 - lz);
    return { d, rock: patch * smooth(clamp((d > 0.3 ? 1 : (2.6 - edge) / 1.6))) * (1 - smooth(clamp((d - wide * 0.75) / (wide * 0.5)))) };
  };
  const [ax, az] = toWorld(s, x0 - reach, z0 - reach), [bx, bz] = toWorld(s, x1 + reach, z1 + reach);
  const lo = [Math.min(ax, bx), Math.min(az, bz)], hi = [Math.max(ax, bx), Math.max(az, bz)];
  for (let j = Math.ceil((lo[1] + half) / cell); j <= (hi[1] + half) / cell; j++) for (let i = Math.ceil((lo[0] + half) / cell); i <= (hi[0] + half) / cell; i++) {
    const x = -half + i * cell, z = -half + j * cell, [lx, lz] = toLocal(s, x, z), q = at(lx, lz, x, z), k = j * n + i;
    const t = smooth(clamp(1 - q.d / wide)), floor = s.pad - deep + 0.12 * Math.sin((x * 0.78 + z * 0.62) / 1.4) * (1 - q.rock);
    h[k] = Math.min(h[k], h[k] + (floor - h[k]) * t) + q.rock * (0.35 + 0.75 * clamp(noise2(x / 3.3, z / 3.3, 505) + 0.5));
    layRock(k, Math.round(q.rock * 255));
  }
  for (let b = Math.ceil((lo[1] + half) / px); b <= (hi[1] + half) / px; b++) for (let a = Math.ceil((lo[0] + half) / px); a <= (hi[0] + half) / px; a++) {
    const x = -half + (a + 0.5) * px, z = -half + (b + 0.5) * px, [lx, lz] = toLocal(s, x, z), o = (b * m + a) * 4;
    sp[o + 2] = Math.max(sp[o + 2], Math.round(at(lx, lz, x, z).rock * 255));
  }
}

/** Keeps the baked trees, bushes and rocks off the pads. Call before the vegetation is placed. */
export function clearVillaPads(world: World): void {
  const step = 4, r = 3.6;
  for (const s of VILLAS) {
    for (const f of [...(s.ground ? [] : [s.flat]), ...(s.clear ?? [])]) {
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
