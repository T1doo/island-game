import * as THREE from 'three';
import type { GameAssets } from '../../core/Assets';
import { hullOf } from '../Hull';
import type { World } from '../World';
import type { IsleArch } from './data';

/** An island as upright columns of stone, for whoever only needs to know what stands in the way of a view: x, z, radius. */
export const ISLE_COLUMNS: number[][] = [
  [57, 579, 17], [40, 579, 14], [22, 577, 13], [2, 577, 12], [-28, 578, 13], [-49, 584, 6], [72, 573, 14], [88, 574, 12], [102, 570, 9], [74, 552, 9],
  [-103, 546, 12], [-116, 548, 11], [-83, 537, 9], [-74, 533, 6], [-60, 541, 4], [211, 544, 9], [221, 541, 7],
];

/**
 * What the islands off Crescent Bay have besides ground and plants: the stone arch over the passage, drawn with the
 * material of the ground so that it grows out of it, and solid as it is drawn. The way over it is a walkway (World.addDeck).
 */
export class Isles {
  readonly group = new THREE.Group();

  constructor(world: World, assets: GameAssets, ground: THREE.Material) {
    for (const isle of assets.isles.isles) {
      if (!isle.arch) continue;
      const mesh = new THREE.Mesh(archGeometry(isle.arch), ground);
      mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
      const { pos, index, origin: [ox, , oz] } = isle.arch, cx = ox + 18, cz = oz + 16, tris = new Float32Array(index.length * 3);
      for (let k = 0; k < index.length; k++) { const v = index[k] * 3; tris[k * 3] = pos[v] - cx; tris[k * 3 + 1] = pos[v + 1]; tris[k * 3 + 2] = pos[v + 2] - cz; }
      const hull = hullOf(tris);
      if (hull) world.addHull('isleArch', hull, cx, 0, cz, 0);
    }
  }
}

function archGeometry(a: IsleArch): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a.pos, 3));
  g.setIndex(new THREE.BufferAttribute(a.index, 1));
  g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
