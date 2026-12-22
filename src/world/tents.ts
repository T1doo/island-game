import type { GameAssets } from '../core/Assets';

/** The tents of the island (model: tools/blender/scenery_tent.py). The veranda looks along `yaw`. `walk`: the way to its step is laid with flat stones from here. */
export interface TentSite { id: 'camp' | 'clearing' | 'trail' | 'lagoon'; x: number; z: number; yaw: number; tint: number; blend: number; walk?: [number, number] }
export const TENTS: TentSite[] = [
  { id: 'camp', x: -52, z: 180.5, yaw: -2.2, tint: 0xd9a94e, blend: 1.6 },
  { id: 'clearing', x: -94, z: 120, yaw: 2.05, tint: 0x7f9a63, blend: 1.6 },
  { id: 'trail', x: -66.5, z: -49.5, yaw: 1.5, tint: 0xb5633c, blend: 3.4, walk: [-55.6, -51.4] },     // where the trail guide lives, looking at the stairs
  { id: 'lagoon', x: -303.4, z: 236.2, yaw: -1.2, tint: 0x3f7f9c, blend: 2 },                           // the painter's, on open sand
];
/** Half the width of the levelled ground, and how far it reaches behind and before the middle of the tent. */
const FLAT = { a: 2.7, back: -3, front: 4.4 };

/** The ground under a tent is made level, at its own average height. Works on the loaded data, before the world is built from it. */
export function applyTents(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height;
  for (const t of TENTS) {
    const c = Math.cos(t.yaw), s = Math.sin(t.yaw), reach = 6 + t.blend, hit: [number, number][] = [];
    let sum = 0, m = 0;
    for (let j = Math.ceil((t.z - reach + half) / cell); j <= (t.z + reach + half) / cell; j++) for (let i = Math.ceil((t.x - reach + half) / cell); i <= (t.x + reach + half) / cell; i++) {
      const dx = -half + i * cell - t.x, dz = -half + j * cell - t.z, a = dx * c - dz * s, b = dx * s + dz * c;
      const off = Math.hypot(Math.max(0, Math.abs(a) - FLAT.a), Math.max(FLAT.back - b, 0, b - FLAT.front));
      if (off < t.blend) hit.push([j * n + i, off / t.blend]);
      if (off === 0) { sum += h[j * n + i]; m++; }
    }
    for (const [k, d] of hit) { const w = 1 - d * d * (3 - 2 * d); h[k] += (sum / m - h[k]) * w; }
  }
}
