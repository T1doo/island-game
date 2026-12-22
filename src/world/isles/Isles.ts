import * as THREE from 'three';
import type { GameAssets } from '../../core/Assets';
import { type Hull, hullOf } from '../Hull';
import type { SolidShape } from '../Solids';
import type { World } from '../World';
import type { IsleArch, IsleData } from './data';

/** An island as upright columns of stone, for whoever only needs to know what stands in the way of a view: x, z, radius. */
export const ISLE_COLUMNS: number[][] = [
  [57, 579, 17], [40, 579, 14], [22, 577, 13], [2, 577, 12], [-28, 578, 13], [-49, 584, 6], [72, 573, 14], [88, 574, 12], [102, 570, 9], [74, 552, 9],
  [-103, 546, 12], [-116, 548, 11], [-83, 537, 9], [-74, 533, 6], [-60, 541, 4], [211, 544, 9], [221, 541, 7],
];

/**
 * What the islands off Crescent Bay have besides ground and plants: the stone arch over the passage, drawn with the
 * material of the ground so that it grows out of it, and solid as it is drawn. Its piers are rock to climb on; what hangs
 * over the water is a hull; the way across is a walkway (World.addDeck).
 */
export class Isles {
  readonly group = new THREE.Group();
  /** The islands by id (gate, horns, skerry): their footpaths, and the places on them. */
  readonly at: Record<string, Pick<IsleData, 'paths' | 'spots'>> = {};

  constructor(world: World, assets: GameAssets, ground: THREE.Material) {
    for (const { id, paths, spots } of assets.isles.isles) this.at[id] = { paths, spots };
    for (const isle of assets.isles.isles) {
      if (!isle.arch) continue;
      const mesh = new THREE.Mesh(archGeometry(isle.arch), ground);
      mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
      const { pos, index, origin: [ox, , oz] } = isle.arch, cx = ox + 18, cz = oz + 16, tris = new Float32Array(index.length * 3);
      for (let k = 0; k < index.length; k++) { const v = index[k] * 3; tris[k * 3] = pos[v] - cx; tris[k * 3 + 1] = pos[v + 1]; tris[k * 3 + 2] = pos[v + 2] - cz; }
      const hull = hullOf(tris);
      if (hull) {
        world.addSolid(piers(hull, isle.arch.x - cx, isle.arch.half), cx, 0, cz, 0, 1);
        world.addHull('isleArch', hull, cx, 0, cz, 0);
      }
      const way = isle.paths.find((p) => p.id === 'arch')!.pts.filter(([x]) => x > ox && x < ox + 2 * (cx - ox));
      for (let k = 0; k + 1 < way.length; k++) { const a = way[k], b = way[k + 1]; world.addDeck(a[0], a[2], a[1] + 0.02, b[0], b[2], b[1] + 0.02, 1.1, undefined, undefined, 0.15, 0.15); }
    }
  }
}

/**
 * Takes the two piers out of the hull and returns them as rock with a height, which can be climbed. `x`: the middle of
 * the opening in the hull's own space, `half`: half its width at the water.
 */
function piers(hull: Hull, x: number, half: number): SolidShape {
  const { nx, nz, cell, start: from, spans: all } = hull, every = 2, n = Math.ceil(Math.max(nx, nz) / every) + 1, h = new Float32Array(n * n).fill(-Infinity);
  const foot = (c: number): boolean => from[c] < from[c + 1] && all[from[c] * 2] < 0.5;
  const start = new Uint32Array(from.length), spans: number[] = [], mid = (x - hull.minX) / cell, inner = new Int32Array(nz * 2).fill(-1);
  // where each row of columns meets the water on either side of the opening
  for (let j = 0; j < nz; j++) for (const side of [0, 1]) for (let i = Math.floor(mid); i >= 0 && i < nx; i += side ? 1 : -1) if (foot(j * nx + i)) { inner[j * 2 + side] = i; break; }
  const first = new Int32Array(nx).fill(nz), last = new Int32Array(nx).fill(-1);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (foot(j * nx + i)) { first[i] = Math.min(first[i], j); last[i] = Math.max(last[i], j); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const c = j * nx + i, a = from[c], b = from[c + 1], z = hull.minZ + j * cell, out = Math.abs(i - mid) * cell - half * (1 + Math.min(0.13, 0.0016 * z * z)),      // (wider at both mouths, as it was carved)
      edge = inner[j * 2 + (i > mid ? 1 : 0)];
    start[c] = spans.length / 2;
    if (a === b) continue;
    if (out > 0.3 || foot(c) || (out > -2 && edge >= 0 && (i > mid ? i >= edge : i <= edge) && j >= first[i] && j <= last[i])) {
      const k = Math.round((j + 0.5) / every) * n + Math.round((i + 0.5) / every);
      h[k] = Math.max(h[k], all[b * 2 - 1]);
    } else for (let q = a * 2; q < b * 2; q++) spans.push(all[q]);
  }
  start[start.length - 1] = spans.length / 2;
  hull.start = start; hull.spans = new Float32Array(spans);
  return { n, minX: hull.minX, minZ: hull.minZ, cell: cell * every, h, radius: hull.radius, camera: true, rock: true };
}

function archGeometry(a: IsleArch): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a.pos, 3));
  g.setIndex(new THREE.BufferAttribute(a.index, 1));
  g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
