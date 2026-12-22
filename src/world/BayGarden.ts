import type { Beaches } from './Beaches';
import type { Dressing, PlaceOptions } from './Dressing';
import type { Route } from './Route';
import type { World } from './World';

/**
 * The way from the flower gate at the water up to the trail gate: planks laid in the sand under strings of lights, low
 * lanterns beside them, beds of flowers with a frangipani tree in each, and two painted boats drawn up on the beach.
 * Models: tools/blender/bay_garden.py. The plants in the beds are those of the forest.
 */
interface Queued { asset: string; x: number; z: number; yaw: number; o: PlaceOptions }

/** The bends of the plank way, from the water inland (nothing taller than a lantern stands beside its first metres, which are in the first picture of the game); it ends at the sill of the trail gate. */
const WAY: [number, number][] = [[-20, 210.2], [-20.2, 206.4], [-21.4, 201.6], [-23.6, 196.8]];
/** x, z, turn, scale of the flower beds. */
const BEDS = [[-26.9, 198.4, 0.5, 0.95], [-16.2, 196.3, -0.35, 0.95], [-11, 196.2, 0.2, 0.78]];
/** Plants of a bed in its own axes: model, x, z, scale. */
const PLANTS: [string, number, number, number][] = [
  ['plumeria', 0, -0.1, 0.74], ['heliconia', -1.02, -0.2, 0.72], ['heliconia', 0.98, -0.3, 0.66], ['bloomCosmos', 0.55, 0.45, 0.85], ['bloomCosmos', -0.55, 0.5, 0.8], ['bloomDaisy', 1.2, 0.25, 0.8],
  ['bloomDaisy', -1.3, 0.25, 0.8], ['bloomPoppy', 0.05, 0.62, 0.8], ['bloomPoppy', -0.4, -0.66, 0.8], ['bloomDaisy', 0.45, -0.68, 0.75],
];
const LAMP = [1, 0.7, 0.38];

export class BayGarden {
  private items: Queued[] = [];

  /** Before the plants, so that they keep off. */
  constructor(private world: World, private beaches: Beaches, route: Route) {
    const w = world, gate = route.plan.stations[5];
    this.way([...WAY, [gate.x - gate.dx * 0.6, gate.z - gate.dz * 0.6]]);
    for (const [x, z, yaw, k] of BEDS) {
      const c = Math.cos(yaw), s = Math.sin(yaw), y = w.terrainAt(x, z);
      this.put('gardenBed', x, z, yaw, { scale: k, solid: 'low', kinds: ['rock-lime'], far: 200 }, 2.3 * k);
      PLANTS.forEach(([asset, lx, lz, size], i) => this.put(asset, x + (lx * c + lz * s) * k, z + (lz * c - lx * s) * k, yaw + i * 2.4,
        { y: y + 0.12 * k, scale: size * (0.6 + 0.4 * k), solid: i ? undefined : 'post', kinds: ['bark'], far: i ? 110 : 260 }));
    }
    for (const [x, z, yaw, tint] of [[-8.4, 219.4, 0.62, 0x2b8c94], [-47.5, 216.6, -0.5, 0xd9603f]]) {
      const c = Math.cos(yaw), s = Math.sin(yaw), y = w.terrainAt(x, z) - 0.16;
      this.put('bayBoat', x, z, yaw, { y, pitch: Math.atan2(w.terrainAt(x - s, z - c) - w.terrainAt(x + s, z + c), 2), tint, solid: 'mesh', kinds: ['paint', 'tri-wood'], far: 320 }, 2.6);
      beaches.spots.rests.push({ x: x - s * 0.1, y: y + 0.63, z: z - c * 0.1, yaw, pose: 'chair', text: '坐进小船里', r: 1.7 });
    }
  }

  private put(asset: string, x: number, z: number, yaw: number, o: PlaceOptions, clear = 0): void {
    this.items.push({ asset, x, z, yaw, o });
    if (clear > 0) this.world.keepClear(x, z, clear);
  }

  private lamp(x: number, y: number, z: number, r: number, power: number, halo: number): void {
    this.beaches.lamps.push({ x, y, z, r, color: [LAMP[0] * power, LAMP[1] * power, LAMP[2] * power], halo });
  }

  private way(bends: [number, number][]): void {
    // a smooth line through the bends, walked in short steps
    const line: [number, number, number][] = [];          // x, z, metres from the start
    const at = (i: number) => bends[Math.min(bends.length - 1, Math.max(0, i))];
    for (let i = 0; i < bends.length - 1; i++) for (let k = 0; k < 40; k++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], t = k / 40;
      const f = (q: 0 | 1) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3);
      const p: [number, number] = [f(0), f(1)], last = line[line.length - 1];
      line.push([p[0], p[1], last ? last[2] + Math.hypot(p[0] - last[0], p[1] - last[1]) : 0]);
    }
    const length = line[line.length - 1][2], w = this.world;
    /** Where one is after `s` metres, `side` metres to the right. */
    const spot = (s: number, side = 0) => {
      let k = 1;
      while (k < line.length - 1 && line[k][2] < s) k++;
      const [ax, az, as] = line[k - 1], [bx, bz, bs] = line[k], t = (s - as) / (bs - as), d = bs - as, dx = (bx - ax) / d, dz = (bz - az) / d;
      return { x: ax + (bx - ax) * t - dz * side, z: az + (bz - az) * t + dx * side, yaw: Math.atan2(dx, dz) };
    };
    for (let s = 0.1, i = 0; s < length - 0.05; s += 0.212, i++) {
      const odd = Math.sin(i * 12.9898) * 43758.5453 % 1, p = spot(s, odd * 0.05);
      const ahead = spot(Math.min(length, s + 0.4)), back = spot(Math.max(0, s - 0.4));
      this.put(i % 3 ? 'boardA' : 'boardB', p.x, p.z, p.yaw + odd * 0.03 + (i % 2) * Math.PI, { y: w.terrainAt(p.x, p.z) + 0.03, pitch: Math.atan2(w.terrainAt(back.x, back.z) - w.terrainAt(ahead.x, ahead.z), 0.8) * (i % 2 ? -1 : 1), far: 120 });
      if (i % 5 === 0) w.keepClear(p.x, p.z, 1.5);
    }
    // poles in pairs, and strings of lights that cross over the way
    const pairs = 3, first = 7.6, gap = (length - first - 2.2) / (pairs - 1), tops: { x: number; y: number; z: number }[][] = [];
    for (let i = 0; i < pairs; i++) tops.push([-1, 1].map((side) => {
      const p = spot(first + i * gap, side * 1.5), y = w.terrainAt(p.x, p.z);
      this.put('lightPole', p.x, p.z, p.yaw + side, { solid: 'post', kinds: ['solid'], far: 220 }, 0.7);
      return { x: p.x, y: y + 3.15, z: p.z };
    }));
    for (let i = 0; i < pairs - 1; i++) {
      for (const side of [0, 1]) {
        const a = tops[i][side], b = tops[i + 1][1 - side], d = Math.hypot(b.x - a.x, b.z - a.z);
        this.put('stringLights', (a.x + b.x) / 2, (a.z + b.z) / 2, Math.atan2(b.x - a.x, b.z - a.z), { y: (a.y + b.y) / 2, pitch: -Math.atan2(b.y - a.y, d), scale: d / 5, far: 240 });
      }
      const m = spot(first + (i + 0.5) * gap), y = w.terrainAt(m.x, m.z);
      this.lamp(m.x, y + 2.65, m.z, 5.5, 0.4, 0);
      const l = spot(first + (i + 0.5) * gap, i % 2 ? 1.25 : -1.25);
      this.put('pathLamp', l.x, l.z, l.yaw, { solid: 'post', far: 130 }, 0.6);
      this.lamp(l.x, w.terrainAt(l.x, l.z) + 0.52, l.z, 2.6, 0.4, 0.5);
    }
  }

  build(dressing: Dressing): void {
    for (const i of this.items) dressing.place(i.asset, i.x, i.z, i.yaw, i.o);
  }
}
