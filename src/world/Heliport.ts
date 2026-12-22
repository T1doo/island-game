import type { Dressing } from './Dressing';
import type { Landmarks } from './Landmarks';
import type { Sites } from './Sites';
import type { World } from './World';

/** Where the two helicopters are kept: the middle of the pad, the way the machine faces, the side the steps are on, the turn from there to the mast. */
export const HELIPADS = [
  { x: 36, z: 214, yaw: Math.PI * 0.75, entry: [-1, 0] as [number, number], mast: 2.5 },
  { x: -398, z: -140, yaw: -Math.PI * 0.6, entry: [0, -1] as [number, number], mast: -2.4 },
];
/** Radius of the wall, and how far outside it the mast stands (clear of the rotor). */
export const PAD_R = 5.6;
const MAST_OUT = 1.9, MAST_TOP = 5.3;
/** The switch box stands on the rim, this far to the side of the steps. */
const BOX = { r: 5.36, side: 2.05 };

/** The landing pads (tools/blender/scenery_heliport.py): a stone plinth with steps, a painted deck, the lamp switch, the mast with the wind sock. */
export class Heliport {
  private pads: { x: number; z: number; y: number; yaw: number; box: { x: number; z: number; yaw: number }; mast: { x: number; z: number; y: number } }[] = [];

  /** Before the plants are placed. */
  constructor(world: World, sites: Sites, landmarks: Landmarks) {
    for (const { x, z, yaw, entry: [ex, ez], entry, mast } of HELIPADS) {
      let top = -Infinity, low = Infinity;
      for (let a = 0; a < 24; a++) for (const r of [0, 2, 4, PAD_R]) {
        const h = world.terrainAt(x + Math.cos(a / 24 * 6.2832) * r, z + Math.sin(a / 24 * 6.2832) * r);
        top = Math.max(top, h); if (r === PAD_R) low = Math.min(low, h);
      }
      const y = top + 0.2, out = Math.atan2(ex, ez), d = Math.sqrt(BOX.r ** 2 - BOX.side ** 2);
      sites.plinth(x, z, PAD_R, y, low, entry);
      world.keepClear(x, z, PAD_R + 5);
      const box = { x: x + ex * d + ez * BOX.side, z: z + ez * d - ex * BOX.side, yaw: out + Math.PI };
      const a = out + mast, m = { x: x + Math.sin(a) * (PAD_R + MAST_OUT), z: z + Math.cos(a) * (PAD_R + MAST_OUT) };
      const foot = { ...m, y: world.terrainAt(m.x, m.z) };
      this.pads.push({ x, z, y, yaw, box, mast: foot });
      landmarks.spots.pads.push({ x, z, y, yaw, box, sock: { x: m.x, y: foot.y + MAST_TOP, z: m.z } });
    }
  }

  build(dressing: Dressing): void {
    for (const p of this.pads) {
      dressing.place('helipadDeck', p.x, p.z, p.yaw, { y: p.y + 0.006, kinds: [], far: 420 });
      dressing.place('padPost', p.box.x, p.box.z, p.box.yaw, { y: p.y, solid: 'mesh', far: 120 });
      dressing.place('windMast', p.mast.x, p.mast.z, p.yaw, { y: p.mast.y, solid: 'mesh', far: 300 });
    }
  }
}
