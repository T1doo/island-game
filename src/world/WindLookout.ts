import type { Dressing } from './Dressing';
import type { Landmarks } from './Landmarks';
import type { Sites } from './Sites';
import type { World } from './World';

/** 风之崖观景亭 (tools/blender/scenery_wind.py): the middle of its deck and the height of the boards. It looks west, over the cliffs to the sea. */
export const WIND_LOOKOUT = { x: -426, z: -225, yaw: -Math.PI / 2, y: 51.05 };
/** The deck in the model's coordinates, and where its telescope stands. */
const DECK = { half: 3.8, back: -3.4, front: 5.2 }, SCOPE = [-0.5, 4.2] as const;

/** The lookout at the edge of the windy cliffs. Made before the plants, so that they leave the view open. */
export class WindLookout {
  readonly scope: { x: number; z: number; yaw: number; y: number };

  constructor(world: World, sites: Sites, landmarks: Landmarks) {
    const { yaw, y } = WIND_LOOKOUT, at = (a: number, b: number) => this.at(a, b);
    const p = at(-DECK.half, DECK.back), q = at(DECK.half, DECK.front);
    const box = { minX: Math.min(p.x, q.x), maxX: Math.max(p.x, q.x), minZ: Math.min(p.z, q.z), maxZ: Math.max(p.z, q.z) };
    world.platforms.push({ ...box, y });
    for (let b = -6; b <= 6; b += 3) for (const a of [-3, 0, 3]) { const c = at(a, b); world.keepClear(c.x, c.z, 3.4); }
    // down the slope the trees stand back on both sides of the view
    for (const [b, r] of [[11, 8], [20, 10], [31, 12]]) { const c = at(0, b); world.keepClear(c.x, c.z, r); }
    for (let x = box.minX; x < box.maxX; x += 0.6) for (let z = box.minZ; z < box.maxZ; z += 0.6) sites.floors.push({ minX: x - 0.1, maxX: x + 0.7, minZ: z - 0.1, maxZ: z + 0.7 });
    const seat = (a: number, b: number, turn: number) => sites.rests.push({ ...at(a, b), y: y + 0.45, yaw: yaw + turn, pose: 'chair', text: '坐下看海', r: 0.8 });
    for (const a of [-2.45, -1.25, 1.25, 2.45]) seat(a, 1.15, 0);
    for (const b of [-1.4, 0.2]) seat(-3.25, b, Math.PI / 2);
    landmarks.lamps.push({ ...at(0, -0.98), y: y + 2.29, r: 5, color: [0.72, 0.45, 0.23], floor: y }, { ...at(0, 3.12), y: y + 2.55, r: 5, color: [0.72, 0.45, 0.23], floor: y });
    for (const a of [-2.3, 2.3]) landmarks.spots.chimes.push({ ...at(a, 4.35), y: y + 3.42, floor: y });
    this.scope = { ...at(...SCOPE), yaw, y };
  }

  /** From the model's coordinates to the island's. */
  private at(a: number, b: number): { x: number; z: number } {
    const { x, z, yaw } = WIND_LOOKOUT, c = Math.cos(yaw), s = Math.sin(yaw);
    return { x: x + c * a + s * b, z: z - s * a + c * b };
  }

  build(dressing: Dressing): void {
    const { x, z, yaw, y } = WIND_LOOKOUT;
    dressing.place('windPavilion', x, z, yaw, { y, solid: 'mesh', far: 700 });
  }
}
