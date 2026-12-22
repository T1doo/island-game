import type { GameAssets } from '../core/Assets';
import type { World } from '../world/World';
import { HOMES } from './table';

/** How far the ground is worn round a home: 1 is a bare yard, less a lawn cropped short. Small animals would be lost in tall grass. */
const WORN: Record<string, number> = { hen: 0.85, piglet: 0.8, rabbit: 0.42 };
const yards = HOMES.filter((h) => WORN[h.kind] && !h.wild).map((h) => ({ x: h.x, z: h.z, r: Math.min(h.r, 7), worn: WORN[h.kind] }));

/** Scratched and nibbled ground: more bare earth in the splat map, with ragged edges. Before the terrain and the grass are built. */
export function applyYards(assets: GameAssets): void {
  const m = assets.mapSize, half = assets.meta.size / 2, px = assets.meta.size / m, sp = assets.splat;
  for (const y of yards) {
    const reach = y.r * 1.35, at = (v: number) => Math.min(m - 1, Math.max(0, Math.round((v + half) / px)));
    for (let b = at(y.z - reach); b <= at(y.z + reach); b++) for (let a = at(y.x - reach); a <= at(y.x + reach); a++) {
      const x = -half + (a + 0.5) * px - y.x, z = -half + (b + 0.5) * px - y.z, ang = Math.atan2(z, x);
      const edge = y.r * (1 + 0.16 * Math.sin(ang * 3 + y.x) + 0.1 * Math.sin(ang * 5 + y.z)), t = Math.min(1, Math.max(0, (edge - Math.hypot(x, z)) / (y.r * 0.45)));
      const o = (b * m + a) * 4, earth = y.worn * t * t * (3 - 2 * t) * 255;
      if (sp[o] < 90 && sp[o + 1] < earth) sp[o + 1] = earth;
    }
  }
}

/** No bushes and trees in them. Before the vegetation is placed. */
export function clearYards(world: World): void {
  for (const y of yards) { world.keepClear(y.x, y.z, y.r * 0.6); for (let i = 0; i < 6; i++) world.keepClear(y.x + Math.cos(i * 1.047) * y.r * 0.62, y.z + Math.sin(i * 1.047) * y.r * 0.62, y.r * 0.4); }
}
