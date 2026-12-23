import type { Dressing } from './Dressing';
import type { World } from './World';

/**
 * 大网滩: the sand east of the hamlet, where the big net is hauled in (src/game/haul/). The sea is to +Z. Two ropes come out
 * of the water, `half` to either side of the middle; those who pull stand along them, the first `front` from the sea's side.
 */
export const HAUL = {
  x: 302, half: 4.5,
  /** where the first pair of hands is on each rope, how far apart the people stand, and the posts behind them */
  front: 298, step: 1.45, stake: 291.4,
  /** the mouth of the net from `front`: out in the sea, and once it is on the sand */
  out: 35, in: 10.6,
  /** its board looks to those who come along the path from the hamlet */
  post: { x: 302, z: 292.6, yaw: -2.3 },
  boat: { x: 290.4, z: 299.2, yaw: 0.22 },
} as const;

/** What stands on the beach all the time. */
export class HaulBeach {
  constructor(private world: World) {
    for (const x of [-4.5, 0, 4.5]) for (const z of [292, 296, 300, 304, 308, 312]) world.keepClear(HAUL.x + x, z, 2.6);
    for (const z of [-2, 0, 2]) world.keepClear(HAUL.boat.x, HAUL.boat.z + z, 1.8);
  }

  build(dressing: Dressing): void {
    const w = this.world, { x, half, stake, post, boat } = HAUL, y = w.terrainAt(post.x, post.z);
    for (const s of [-1, 1]) dressing.place('haulStake', x + s * half, stake, 0, { solid: 'mesh', far: 160 });
    dressing.place('haulPost', post.x, post.z, post.yaw, { y, solid: 'post', far: 220 });
    dressing.label('大网滩', post.x + 0.117 * Math.sin(post.yaw), y + 1.64, post.z + 0.117 * Math.cos(post.yaw), post.yaw, 0.62, 0.2, { color: '#f3ead6', sub: '吹响海螺 · 众人拉网' });
    // level with the sand under both rollers
    const c = Math.cos(boat.yaw), s = Math.sin(boat.yaw), a = w.terrainAt(boat.x + s * 1.05, boat.z + c * 1.05), b = w.terrainAt(boat.x - s * 1.45, boat.z - c * 1.45), pitch = Math.atan2(b - a, 2.5);
    dressing.place('haulBoat', boat.x, boat.z, boat.yaw, { y: a + (b - a) * 0.42 - 0.03, pitch, solid: 'mesh', far: 420 });
  }
}
