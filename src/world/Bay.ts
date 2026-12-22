import type { GameAssets } from '../core/Assets';
import type { Beaches } from './Beaches';
import type { Dressing, PlaceOptions } from './Dressing';
import type { Landmarks } from './Landmarks';
import type { World } from './World';

/**
 * What one sees from the starting point in Crescent Bay: the flower gate and two palms leaning out over the sand frame
 * the picture, creepers in flower, lilies and shells lie at one's feet, and rocky islands of the mountain's own stone stand out at sea.
 * Models: tools/blender/build_bay.py.
 *
 * `rocks`: the stone columns of the model at the waterline, as x, z, radius in its own axes. `gap`: where the sea has broken
 * through. `cove`: the middle and radius of its little beach, with `palms` (x, z, turn). Beyond `reach` metres from the rocks
 * it leaves the sea floor alone.
 */
interface Isle { asset: string; x: number; z: number; yaw: number; rocks: number[][]; gap?: [number, number]; cove: [number, number, number]; reach: number; palms: number[][] }

export const ISLES: Isle[] = [
  // the hole of the big one stands right in the middle of the first picture, between the ship and the flower gate
  { asset: 'isleGate', x: 40, z: 562, yaw: 3.3, reach: 88, gap: [33.5, 7.5], cove: [4, 24, 17],
    rocks: [[-6, 0, 16], [9, -4, 12], [-22, 4, 13], [-36, 0, 8], [22, 0, 9], [33, 1, 8], [44, 0, 8.5], [55, 3, 5]], palms: [[-8, 20, 0.4], [3, 21, 5.9], [15, 19, 0.9]] },
  { asset: 'isleNeedles', x: -104, z: 540, yaw: 2.86, reach: 80, cove: [-2, 15, 11], rocks: [[0, 0, 8.5], [13, 4, 6.5], [-11, 5, 5.5], [20, -5, 3.6]], palms: [[-6, 13, 0.3], [5, 14, 5.8]] },
  { asset: 'isleStump', x: 214, z: 540, yaw: 2.5, reach: 55, cove: [1, 9, 8], rocks: [[0, 0, 6.5], [6.5, 2, 4]], palms: [[-3, 8, 0.2]] },
];

const step = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const ripple = (x: number, z: number): number => Math.sin(x * 0.21 + 1.3 * Math.sin(z * 0.13)) * 0.6 + Math.sin(z * 0.33 + x * 0.11) * 0.4;

/** Metres from an island's rocks (negative inside them) and from the dry sand of its cove, at a point of the world. */
function around(i: Isle, x: number, z: number): { rock: number; sand: number; gap: number } {
  const c = Math.cos(i.yaw), s = Math.sin(i.yaw), dx = x - i.x, dz = z - i.z, lx = c * dx - s * dz, lz = s * dx + c * dz;
  let rock = Infinity;
  for (const [rx, rz, r] of i.rocks) rock = Math.min(rock, Math.hypot(lx - rx, lz - rz) - r);
  const gap = i.gap ? 1 - step(i.gap[1] - 1, i.gap[1] + 2.5, Math.abs(lx - i.gap[0])) : 0;
  return { rock, gap, sand: Math.hypot((lx - i.cove[0]) * 0.72, lz - i.cove[1]) - i.cove[2] * 0.62 };
}

/**
 * Raises a shoal of pale sand under each island, with a small beach on the side of the bay, so that a ring of turquoise
 * water lies round it. Works on the loaded data, after applySeabed and before the world is built from it.
 */
export function applyBay(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height;
  const m = assets.mapSize, px = size / m, sp = assets.splat, aux = assets.aux;
  for (const i of ISLES) {
    const REACH = i.reach, far = REACH + 62;
    const span = (v: number, unit: number, top: number, off: number): [number, number] => [Math.max(0, Math.floor((v - far + half) / unit - off)), Math.min(top, Math.ceil((v + far + half) / unit - off))];
    const [a0, a1] = span(i.x, cell, n - 1, 0), [b0, b1] = span(i.z, cell, n - 1, 0);
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      const x = -half + a * cell, z = -half + b * cell, { rock, sand, gap } = around(i, x, z);
      if (rock > REACH) continue;
      const w = ripple(x, z), d = Math.max(0, rock + w * 2.5) * 90 / REACH;
      // a shelf, a slope of sand, then down to the plain
      let y = -1.1 - 0.075 * Math.min(d, 26) - 9 * step(20, 46, d) - 42 * step(38, 90, d);
      if (rock < 1) y += 5.5 * step(1, -3.5, rock) * (1 - gap);          // inside the stone, out of sight: the map shows land here
      y -= 1.6 * gap * step(12, 0, rock);
      // the beach: a waterline that wanders in and out, sand rising gently from it to a low dune against the rock
      const out = sand - 4.4 + w * 1.5 + 1.1 * Math.sin(x * 0.47 + z * 0.29) + 0.7 * Math.sin(z * 0.71 - x * 0.35);
      y = Math.max(y, out < 0 ? 2.7 * (1 - Math.exp(out * 0.055)) + 0.12 * Math.sin(x * 0.9 + z * 0.4) * step(0, -5, out) : -0.13 * out - (out > 7 ? (out - 7) * 0.4 : 0));
      const k = b * n + a;
      if (y > h[k]) h[k] = y;
    }
    const [c0, c1] = span(i.x, px, m - 1, 0.5), [e0, e1] = span(i.z, px, m - 1, 0.5);
    for (let b = e0; b <= e1; b++) for (let a = c0; a <= c1; a++) {
      const x = -half + (a + 0.5) * px, z = -half + (b + 0.5) * px, { rock, sand } = around(i, x, z);
      if (rock > REACH) continue;
      const o = (b * m + a) * 4, shore = Math.max(0, Math.min(rock, sand - 5));
      const stone = Math.max(step(1.5, -1, rock), 0.55 * step(0.25, 0.8, ripple(x * 1.7 + 40, z * 1.7)) * step(12, 20, rock) * step(6, 12, sand)), keep = step(REACH - 30, REACH, rock);
      sp[o] = Math.max(sp[o] * keep, 255 * (1 - stone)); sp[o + 1] *= keep; sp[o + 2] = Math.max(sp[o + 2] * keep, 255 * stone);
      aux[o] = Math.max(aux[o], 255 * (0.5 - Math.min(60, shore) / 128));
    }
  }
}

interface Queued { asset: string; x: number; z: number; yaw: number; o: PlaceOptions }

const GLOW: [number, number, number] = [1, 0.7, 0.38];

export class Bay {
  private items: Queued[] = [];

  /** Before the plants, so that they keep off. */
  constructor(private world: World, beaches: Beaches, landmarks: Landmarks) {
    const w = world, E = Math.PI / 2;
    for (const i of ISLES) {
      this.put(i.asset, i.x, i.z, i.yaw, { y: 0, solid: 'mesh', kinds: ['rock-crag'], far: 2400 });
      const c = Math.cos(i.yaw), s = Math.sin(i.yaw);
      i.palms.forEach(([lx, lz, turn], k) => {
        const x = i.x + c * lx + s * lz, z = i.z - s * lx + c * lz;
        this.put(k % 2 ? 'bayPalmB' : 'bayPalmA', x, z, i.yaw + turn, { solid: 'mesh', far: 900, scale: 0.9 + 0.1 * k }, 2);
        this.put(k % 2 ? 'bayCreeperB' : 'bayCreeperA', x + 1.5, z + 0.5, turn * 3, { far: 160 }, 1);
        this.put('bayGrassA', x - 1.6, z + 0.8, turn, { far: 160 }, 0.7);
      });
    }

    // the gate one looks and walks through down to the water; its lanterns light up at dusk
    const gx = -20, gz = 212.6, gy = w.terrainAt(gx, gz);
    this.put('bayGate', gx, gz, 0, { solid: 'mesh', far: 300 }, 2.6);
    for (const [lx, up, k] of [[0, 2.0, 0.42], [-0.72, 2.12, 0.14], [0.76, 2.14, 0.14]]) beaches.lamps.push({ x: gx + lx, y: gy + up, z: gz, r: lx ? 2.5 : 5, color: [GLOW[0] * k, GLOW[1] * k, GLOW[2] * k], halo: 0.8 });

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
