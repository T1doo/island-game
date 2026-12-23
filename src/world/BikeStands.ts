import type { Dressing } from './Dressing';
import type { World } from './World';

/** Where the bicycles are kept: the middle of the stand and the way it opens (the side one comes from); `bikes` are their paints, from the left. */
export interface BikeStand { id: string; place: string; x: number; z: number; yaw: number; bikes: readonly [string, string] }
export const BIKE_STANDS: BikeStand[] = [
  { id: 'bay', place: '月牙湾', x: -43.5, z: 182, yaw: 2.45, bikes: ['mint', 'coral'] },
  { id: 'hamlet', place: '渔村', x: 229.5, z: 256, yaw: -0.58, bikes: ['sky', 'butter'] },
  { id: 'surf', place: '长浪滩', x: 503.5, z: 74.5, yaw: 3.05, bikes: ['coral', 'cream'] },
  { id: 'forest', place: '雨林路口', x: -68.5, z: 91, yaw: -1.55, bikes: ['moss', 'butter'] },
  { id: 'lagoon', place: '泻湖边', x: -294.5, z: 216.5, yaw: 0.32, bikes: ['sky', 'cream'] },
  { id: 'turtles', place: '海龟沙滩路口', x: 413.5, z: 181, yaw: -1.07, bikes: ['mint', 'moss'] },
];
/** In the space of the stand: where the two bicycles stand (their rear wheels in the cradle, ready to ride out), and the top of its floor. */
export const STAND = { slots: [-0.52, 0.52], out: 0.13, floor: 0.05, board: [0, 1.69, -0.95 + 0.036] } as const;

/** The stands of the bicycles (tools/blender/scenery_bikes.py). */
export class BikeStands {
  readonly at: (BikeStand & { y: number })[] = [];

  /** Before the plants are placed. */
  constructor(world: World) {
    for (const s of BIKE_STANDS) {
      // its floor lies on the highest corner; the slabs reach far enough down for the lowest
      let top = -Infinity;
      for (const [lx, lz] of [[-1.3, -1.1], [1.3, -1.1], [-1.3, 1.1], [1.3, 1.1], [0, 0]]) top = Math.max(top, world.terrainAt(s.x + Math.cos(s.yaw) * lx + Math.sin(s.yaw) * lz, s.z - Math.sin(s.yaw) * lx + Math.cos(s.yaw) * lz));
      this.at.push({ ...s, y: top - 0.02 });
      world.keepClear(s.x, s.z, 2.6); world.keepClear(s.x + Math.sin(s.yaw) * 2.4, s.z + Math.cos(s.yaw) * 2.4, 2.0);
    }
  }

  /** The paved ground of the stands, for the grass: the floors stand at an angle, so in small squares. */
  get floors(): { minX: number; maxX: number; minZ: number; maxZ: number }[] {
    return this.at.flatMap((s) => {
      const out = [], sin = Math.sin(s.yaw), cos = Math.cos(s.yaw), r = 0.25;
      for (let a = -1.3; a <= 1.31; a += 0.26) for (let b = -1.2; b <= 1.21; b += 0.26) { const x = s.x + cos * a + sin * b, z = s.z - sin * a + cos * b; out.push({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r }); }
      return out;
    });
  }

  build(dressing: Dressing): void {
    for (const s of this.at) {
      dressing.place('bikeStand', s.x, s.z, s.yaw, { y: s.y, solid: 'mesh', far: 170 });
      const [, h, d] = STAND.board;
      dressing.label('单车驿站', s.x + Math.sin(s.yaw) * d, s.y + h, s.z + Math.cos(s.yaw) * d, s.yaw, 0.9, 0.24, { color: '#f6e9c8' });
    }
  }
}
