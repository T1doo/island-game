import type { Dressing } from './Dressing';
import { Shore } from './Swash';
import type { World } from './World';

/** Along Crescent Bay: where the sticks for writing in the wet sand are kept. */
export const SAND_PAGES = [{ x: -24 }, { x: 24 }, { x: 62 }];
/** The page: how wide, how deep, and how far its middle is from the waterline. Its lower lines are taken by every wave, its upper ones only by the longest. */
export const PAGE = { w: 4.4, d: 2.5, up: 3.45 };

/** A piece of wet sand to write on, and its reader: who stands on the land side and looks out to sea. */
export interface SandPage { x: number; z: number; /** the way to the sea */ sea: [number, number]; /** the reader's right */ right: [number, number]; stand: { x: number; z: number; y: number; yaw: number } }

export class SandPages {
  readonly shore: Shore;
  readonly pages: SandPage[];

  /** Before the plants are placed. */
  constructor(world: World) {
    const shore = this.shore = new Shore(world);
    this.pages = SAND_PAGES.map(({ x }) => {
      const slope = (shore.at(x + 3) - shore.at(x - 3)) / 6, n = Math.hypot(1, slope), sea: [number, number] = [-slope / n, 1 / n], right: [number, number] = [-sea[1], sea[0]];
      const z = shore.at(x) - PAGE.up * n, l = -(PAGE.w / 2 + 0.55), b = -(PAGE.d / 2 + 0.75), sx = x + right[0] * l + sea[0] * b, sz = z + right[1] * l + sea[1] * b;
      world.keepClear(x, z, 3); world.keepClear(sx, sz, 1);
      return { x, z, sea, right, stand: { x: sx, z: sz, y: world.terrainAt(sx, sz), yaw: Math.atan2(-sea[0], -sea[1]) - 0.5 } };
    });
  }

  build(dressing: Dressing): void {
    for (const { stand: s } of this.pages) {
      dressing.place('stickStand', s.x, s.z, s.yaw, { y: s.y - 0.02, solid: 'mesh', far: 90 });
      const f = -0.165 + 0.016, h = 0.9;
      dressing.label('写在沙滩上', s.x + Math.sin(s.yaw) * f, s.y - 0.02 + h, s.z + Math.cos(s.yaw) * f, s.yaw, 0.42, 0.25, { color: '#f3efe2', tilt: -0.22, sub: '海浪会替你收信' });
    }
  }
}
