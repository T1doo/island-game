import type { Landmarks } from '../Landmarks';
import type { World } from '../World';
import { ofHouse, HOUSES, onSquare, TREE, VILLAGE, type Rect } from './plan';

/** The lamp posts of the square and the lanes (`outdoors` in tools/villa/villa_village_rooms.py): x, z, height of the ground, village metres. */
export const POST_LAMPS: [number, number, number][] = [[-1.6, -6.6, 0], [7.4, 3.2, 0], [-9.6, -4.2, 0], [-8.6, 9.6, -0.3], [7.6, 10.6, -0.75], [11.2, -5.2, 0]];
const WARM: [number, number, number] = [0.8, 0.5, 0.26];

/** What the rest of the island needs to know about the ground of 半山村: where its lamps light it, and where nothing grows. */
export class VillageGround {
  constructor(world: World, landmarks: Landmarks) {
    const V = VILLAGE;
    for (const [x, z, y] of POST_LAMPS) landmarks.lamps.push({ x: V.x + x, y: V.y + y + 2.05, z: V.z + z, r: 7, color: WARM, floor: V.y + y });
    // the square, but for the tree in the middle of it
    for (let x = -13; x <= 13; x += 1.5) for (let z = -8; z <= 8; z += 1.5) if (onSquare(x, z, 0) && Math.hypot(x - TREE.x, z - TREE.z) > 3) world.keepClear(V.x + x, V.z + z, 1.4);
    // vegetable beds and the like lie under the open sky but on no path: the grass keeps off them by `bare`, everything else by this
    for (const h of HOUSES) for (const r of h.bare as Rect[]) { const [x, z] = ofHouse(h, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2); world.keepClear(V.x + x, V.z + z, Math.max(r[2] - r[0], r[3] - r[1]) / 2 + 0.3); }
  }
}
