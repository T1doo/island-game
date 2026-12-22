import type { Beaches } from './Beaches';
import type { Dressing, PlaceOptions } from './Dressing';
import type { Landmarks } from './Landmarks';
import type { World } from './World';

/**
 * What one sees from the starting point in Crescent Bay: the flower gate and two palms leaning out over the sand frame
 * the picture, creepers in flower, lilies and shells lie at one's feet. (The islands out at sea are ground: see isles/.)
 * Models: tools/blender/build_bay.py.
 */

interface Queued { asset: string; x: number; z: number; yaw: number; o: PlaceOptions }

const GLOW: [number, number, number] = [1, 0.7, 0.38];

export class Bay {
  private items: Queued[] = [];

  /** Before the plants, so that they keep off. */
  constructor(private world: World, beaches: Beaches, landmarks: Landmarks) {
    const w = world, E = Math.PI / 2;
    // the gate one looks and walks through down to the water; its lanterns light up at dusk
    const gx = -20, gz = 212.6, gy = w.terrainAt(gx, gz);
    this.put('bayGate', gx, gz, 0, { solid: 'mesh', far: 300 }, 2.6);
    for (const [lx, up, k] of [[0, 2.0, 0.42], [-0.72, 2.12, 0.14], [0.76, 2.14, 0.14]]) beaches.lamps.push({ x: gx + lx, y: gy + up, z: gz, r: lx ? 2.5 : 5, color: [GLOW[0] * k, GLOW[1] * k, GLOW[2] * k], halo: 0.8 });

    landmarks.spots.gate = { x: gx, y: gy, z: gz };          // its flowers can be picked: game/play/FlowerGate.ts

    // two old palms that the wind has bent out over the sand, each with a younger one behind it. Their trunks are seats.
    for (const [x, z, yaw] of [[-29.5, 215.5, E], [-4.5, 212.3, -E]]) {
      this.put('bayPalmA', x, z, yaw, { solid: 'mesh', far: 520 }, 2.2);
      const sx = x + Math.sin(yaw) * 2, sz = z + Math.cos(yaw) * 2;
      w.keepClear(x + Math.sin(yaw) * 3, sz, 2.6);
      beaches.spots.rests.push({ x: sx, y: w.terrainAt(x, z) + 1.1, z: sz, yaw: 0.1, pose: 'chair', text: '坐到歪脖子椰树上', r: 1.5 });
    }
    this.put('bayPalmB', -32.4, 217, E - 0.6, { solid: 'mesh', far: 520 }, 2);
    this.put('bayPalmB', -1.4, 210.6, -E - 0.5, { solid: 'mesh', far: 520, scale: 0.94 }, 2);
    // a swing hangs from a beam lashed to the first palm, over the sand by the water
    const sx = -29.5 + 5.25, sy = w.terrainAt(-29.5, 215.5);
    this.put('baySwingBeam', -29.5, 215.5, E, { far: 200 });
    w.keepClear(sx, 215.5, 2.4);
    landmarks.spots.swings.push({ x: sx, z: 215.5, yaw: 0, limb: sy + 2.98, short: true });

    // flowers, grass and shells: thick at the edges of the picture, bare sand where people walk
    for (const [asset, x, z, yaw, k] of [
      ['bayCreeperA', -23.6, 208.2, 0.4, 1], ['bayCreeperA', -25.4, 206.4, 2.1, 1], ['bayCreeperB', -21.6, 206.9, 1.1, 1], ['bayCreeperB', -22.9, 213.6, 4, 1],
      ['bayCreeperA', -11.3, 208.8, 3.4, 0.95], ['bayCreeperB', -10.6, 210.8, 0.2, 0.9], ['bayCreeperB', -13.4, 207.6, 5, 1],
      ['bayCreeperA', -30.6, 214.2, 1.2, 0.9], ['bayCreeperA', -3.6, 213.6, 5.2, 1], ['bayCreeperB', -33, 216.4, 0.3, 1],
      ['bayLily', -24.6, 207.3, 0.3, 1.05], ['bayLily', -23.1, 212.9, 2, 0.9], ['bayLily', -23.5, 206.6, 4.1, 0.85], ['bayLily', -11.6, 207.6, 1, 0.95], ['bayLily', -3.2, 212.6, 2.6, 1],
      ['bayGrassA', -25.8, 208, 0, 1], ['bayGrassB', -22.6, 207.7, 1, 1], ['bayGrassA', -30.2, 216.8, 2, 1], ['bayGrassB', -31.4, 215.6, 3, 1.1], ['bayGrassB', -10.4, 209.6, 4, 1], ['bayGrassA', -3.2, 211.4, 5, 1], ['bayGrassB', -2.2, 212.2, 0.6, 1.1], ['bayGrassA', -33.6, 217.6, 1.4, 0.9],
      ['bayShellsA', -21.4, 210.2, 0.7, 1.25], ['bayShellsB', -13.6, 213.8, 2.4, 1.25], ['bayShellsA', -15.2, 219.2, 0.1, 1.4], ['bayShellsB', -22.4, 218.6, 3.3, 1.4], ['bayShellsB', -8.4, 218.9, 1.2, 1.4], ['bayShellsA', -27.5, 219.6, 2.7, 1.3],
    ] as [string, number, number, number, number][]) this.put(asset, x, z, yaw, { scale: k, far: asset.startsWith('bayShells') ? 45 : 130, pitch: this.lean(x, z, yaw) }, asset.startsWith('bayGrass') ? 0.7 : 1.5 * k);
  }

  private put(asset: string, x: number, z: number, yaw: number, o: PlaceOptions, clear = 0): void {
    this.items.push({ asset, x, z, yaw, o });
    if (clear > 0) this.world.keepClear(x, z, clear);
  }

  /** How far the sand tips forward along `yaw`. */
  private lean(x: number, z: number, yaw: number): number {
    const sx = Math.sin(yaw), sz = Math.cos(yaw);
    return Math.atan2(this.world.terrainAt(x - sx, z - sz) - this.world.terrainAt(x + sx, z + sz), 2);
  }

  build(dressing: Dressing): void {
    for (const i of this.items) dressing.place(i.asset, i.x, i.z, i.yaw, i.o);
  }
}
