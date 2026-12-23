import type { GameAssets } from '../../core/Assets';
import { hash, noise } from '../West';
import { BENCH, golden, OLD, SWING, UNDER, valley, WAY } from './plan';

/** The trees that give way to blossoming ones, and how much larger than the old one the new one stands: flame trees are low and wide. */
const GROW: Record<string, number> = { treeA: 1.16, treeB: 1.12, treeC: 1.55, palm: 1.05, palmB: 1.05 };

/** Undergrowth that would hide the swing. */
const TALL = new Set(['banana', 'bush', 'flowerBush', 'sapling', 'shrub', 'rockB', 'rockC', 'log', 'stump']);

/** Swaps the forest trees of 凤凰花谷 for flame trees and golden trees, one for one, and lays out its path. Works on the loaded data, before the paths are paved. */
export function applyPhoenix(assets: GameAssets): void {
  const { meta } = assets, lists: Record<string, number[]> = {}, own: Record<string, number[]> = { flameTree: [], goldTree: [], phoenixTree: [OLD.x, OLD.z, OLD.turn, 1] };
  const { n, size } = meta, half = size / 2, cell = size / (n - 1), h = assets.height, ground = (x: number, z: number) => h[Math.round((z + half) / cell) * n + Math.round((x + half) / cell)];
  /** Levels the ground to `y` round a point, `far` metres each way along its axis and `wide` across, running out over `fade` metres. */
  const level = (at: { x: number; z: number; yaw: number }, y: number, far: number, wide: number, fade: number) => {
    const c = Math.cos(at.yaw), s = Math.sin(at.yaw), R = far + fade + cell;
    for (let j = Math.ceil((at.z - R + half) / cell); j <= (at.z + R + half) / cell; j++) for (let i = Math.ceil((at.x - R + half) / cell); i <= (at.x + R + half) / cell; i++) {
      const dx = i * cell - half - at.x, dz = j * cell - half - at.z, along = Math.max(0, Math.abs(dx * s + dz * c) - far), across = Math.max(0, Math.abs(dx * c - dz * s) - wide);
      const t = Math.min(1, Math.max(0, (Math.hypot(along, across) - cell * 0.5) / fade)), k = j * n + i;
      h[k] += (y - h[k]) * (1 - t * t * (3 - 2 * t));
    }
  };
  level(SWING, ground(OLD.x, OLD.z), 3.4, 1.5, 4.6);        // to the foot of the old tree, further along the way it swings than across
  level(BENCH, ground(BENCH.x, BENCH.z), 0.8, 1.1, 2.6);
  /** How large a tree has to be for its lowest twigs to hang over the heads of those on the path beside it. */
  const tall = (x: number, z: number, scale: number) => {
    for (let i = 1; i < WAY.length; i++) for (const t of [0, 0.5]) {
      const px = WAY[i - 1][0] + (WAY[i][0] - WAY[i - 1][0]) * t, pz = WAY[i - 1][1] + (WAY[i][1] - WAY[i - 1][1]) * t;
      if (Math.hypot(px - x, pz - z) < 6.6 * scale) scale = Math.min(1.6, Math.max(scale, (ground(px, pz) + 2.5 - ground(x, z)) / 3.6));
    }
    return scale;
  };
  const near = (x: number, z: number, p: { x: number; z: number }, r: number) => Math.hypot(x - p.x, z - p.z) < r;
  for (const [type, info] of Object.entries(meta.veg)) {
    const l: number[] = lists[type] = [], start = info.offset / 4, grow = GROW[type];
    for (let k = 0; k < info.count; k++) {
      const o = start + k * 4, x = assets.veg[o], z = assets.veg[o + 1], rot = assets.veg[o + 2], scale = assets.veg[o + 3];
      // the old tree has the ground under its crown to itself; nothing grows in the way of the swing or the bench
      if (near(x, z, OLD, grow ? 11.5 : TALL.has(type) ? 8.5 : 2.4) || near(x, z, SWING, 3.6) || near(x, z, BENCH, grow ? 3.4 : 1.8)) continue;
      if (!grow || hash(x, z, 61) >= valley(x, z)) { l.push(x, z, rot, scale); continue; }
      const gold = golden(x, z) + (noise(x, z, 15, 23) - 0.5) * 0.7 > 0.5;
      own[gold ? 'goldTree' : 'flameTree'].push(x, z, rot, gold ? Math.min(1.75, scale * grow * 0.92) : tall(x, z, Math.min(1.7, scale * grow)));
    }
  }
  for (const t of UNDER) own[t.gold ? 'goldTree' : 'flameTree'].push(t.x, t.z, hash(t.x, t.z, 7) * 6.28, t.scale);
  for (const [type, l] of Object.entries(own)) (lists[type] ??= []).push(...l);
  const total = Object.values(lists).reduce((s, l) => s + l.length, 0), veg = new Float32Array(total), info: typeof meta.veg = {};
  let o = 0;
  for (const [type, l] of Object.entries(lists)) { veg.set(l, o); info[type] = { ...meta.veg[type], offset: o * 4, count: l.length / 4 }; o += l.length; }
  assets.veg = veg; meta.veg = info;

  meta.paths.push({ id: 'flowers', pts: WAY.map(([x, z]) => [x, ground(x, z), z]) });
}
