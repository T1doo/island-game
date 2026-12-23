import * as THREE from 'three';
import type { GameAssets } from '../../core/Assets';

const CELL = 4, HALF = 800, N = (HALF * 2) / CELL;

/**
 * How high the tree tops reach, on a 4 m grid. Trees only have solid trunks; the helicopter uses this to skim over
 * the forest instead of flying through the leaves.
 */
export class Canopy {
  private top = new Float32Array(N * N).fill(-Infinity);

  /** @param instances six numbers per plant: x, y, z, turn, scale, height factor (see Vegetation.instances) */
  constructor(assets: GameAssets, types: Record<string, { asset: string }>, instances: Record<string, number[]>) {
    const box = new THREE.Box3();
    for (const type of ['palm', 'palmB', 'treeA', 'treeB', 'treeC', 'flameTree', 'goldTree', 'phoenixTree', 'violetTree', 'pinkTree', 'bambooA', 'bambooB']) {
      const list = instances[type], parts = assets.props.get(types[type].asset);
      if (!list || !parts) continue;
      box.makeEmpty();
      for (const p of parts) { const g = p.lods[0]; g.computeBoundingBox(); box.union(g.boundingBox!); }
      const crown = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * 0.42;
      for (let k = 0; k < list.length; k += 6) {
        const x = list[k], z = list[k + 2], s = list[k + 4], top = list[k + 1] + box.max.y * s * list[k + 5], r = crown * s;
        for (let j = Math.max(0, Math.floor((z - r + HALF) / CELL)); j <= Math.min(N - 1, Math.floor((z + r + HALF) / CELL)); j++) {
          for (let i = Math.max(0, Math.floor((x - r + HALF) / CELL)); i <= Math.min(N - 1, Math.floor((x + r + HALF) / CELL)); i++) {
            const dx = (i + 0.5) * CELL - HALF - x, dz = (j + 0.5) * CELL - HALF - z;
            if (dx * dx + dz * dz < r * r && top > this.top[j * N + i]) this.top[j * N + i] = top;
          }
        }
      }
    }
  }

  /** Height of the tree tops at a point, -Infinity where the sky is open. */
  at(x: number, z: number): number {
    const i = Math.floor((x + HALF) / CELL), j = Math.floor((z + HALF) / CELL);
    return i < 0 || j < 0 || i >= N || j >= N ? -Infinity : this.top[j * N + i];
  }
}
