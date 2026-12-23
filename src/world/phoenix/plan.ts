import { HANG, LENGTH, ropeAt, TOP_AT, LOW_AT, TOWERS } from '../cable/line';

/**
 * 凤凰花谷, the valley of flame trees and golden trees under the cable car, as numbers only: which trees blossom, where the path
 * runs, where the old tree with the swing stands. Metres, +x east, +z south.
 */
const UX = (LOW_AT.x - TOP_AT.x) / LENGTH, UZ = (LOW_AT.z - TOP_AT.z) / LENGTH;
/** Metres along the cable from its upper end, and metres to the right of somebody riding down. */
export const byCable = (x: number, z: number): { s: number; off: number } => { const dx = x - TOP_AT.x, dz = z - TOP_AT.z; return { s: dx * UX + dz * UZ, off: dz * UX - dx * UZ }; };

/** As many trees as had to make room for the path and the old tree stand again under the cabins, on the bare strip the cable car needs: metres along the cable and beside it, size. */
export const UNDER: readonly { x: number; z: number; scale: number; gold: boolean }[] = ([[104, -6, 0.85, 1], [118, 8, 0.95, 1], [129, 2, 0.92, 1], [142, 1, 0.97, 0], [153, 7, 1.02, 0], [163, 2, 0.9, 0], [170, -6, 1.12, 0], [186, -6, 0.9, 0], [196, -6, 0.8, 0]] as const)
  .map(([s, off, scale, gold]) => ({ x: TOP_AT.x + UX * s - UZ * off, z: TOP_AT.z + UZ * s + UX * off, scale, gold: !!gold }));

/** The stone path from the lower station (the end of `cableLow`), up under the cabins, round the old tree to the bench at the top. */
export const WAY: readonly (readonly [number, number])[] = [
  [407.5, -101.6], [404.5, -98], [398.5, -93.6], [391, -90], [383, -89.6], [375, -91.6], [367, -95.4], [359, -101.6], [351, -109.4], [342.5, -115.8], [333, -119.6], [323.5, -120.8], [314.5, -118.6], [308.6, -112.6], [305.4, -104.8], [301, -97.4], [294.4, -91.6], [288.6, -88],
];
/** Where the path to the ranch leaves it. */
export const FORK = { x: 391, z: -90 } as const;
/** The old flame tree (`phoenixTree`, tools/blender/forest_phoenix.py): its big limb points along the model's +X, turned here to the north. The swing hangs `out` metres along it, tied at the height `limb`. */
export const OLD = { x: 319.4, z: -109.4, turn: Math.PI / 2 - 0.1, out: 4.1, limb: 4.72 } as const;
export const SWING = { x: OLD.x + Math.cos(OLD.turn) * OLD.out, z: OLD.z - Math.sin(OLD.turn) * OLD.out, yaw: OLD.turn } as const;
/** The bench at the end of the path, and which way it looks: down over the crowns to the sea. */
export const BENCH = { x: 285.4, z: -86.6, yaw: Math.PI / 2 + 0.22 } as const;

const step = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Metres to the middle of the path. */
export function toWay(x: number, z: number): number {
  let d = Infinity;
  for (let i = 1; i < WAY.length; i++) {
    const [ax, az] = WAY[i - 1], dx = WAY[i][0] - ax, dz = WAY[i][1] - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    d = Math.min(d, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return d;
}

/** 1 where every tree blossoms, falling to 0 where the green forest begins. The meadow of the ranch south of it is not touched. */
export function valley(x: number, z: number): number {
  const { s, off } = byCable(x, z), along = step(56, 78, s) * (1 - step(204, 222, s)), band = along * (1 - step(31, 47, Math.abs(off - 5)));
  const way = (1 - step(15, 30, toWay(x, z))) * (1 - step(374, 390, x)), south = -84 + (395 - x) * 22 / 95;
  return Math.max(band, way) * (1 - step(-6, 0, z - Math.min(south, -62)));
}
/** 0 where the trees are red, 1 where they are golden: red below, golden towards the mountain. */
export const golden = (x: number, z: number): number => 1 - step(112, 172, byCable(x, z).s);

/** How high the crowns reach at scale 1 (with the tallest stretch Vegetation gives them). */
const TOPS: Record<string, number> = { flameTree: 8.4, goldTree: 11.4 };
/** Whether a blossoming tree may stand in the lane of the cable car: its crown stays well below the cabins, and clear of the towers. */
export function underCabins(type: string | undefined, x: number, z: number, ground: number, scale: number): boolean {
  const top = TOPS[type ?? ''];
  if (!top) return false;
  const { s, off } = byCable(x, z);
  if (TOWERS.some((t) => Math.hypot(t.s - s, off) < 3.4 + 5.6 * scale)) return false;
  let floor = Infinity;
  for (let d = -6; d <= 6; d += 2) floor = Math.min(floor, ropeAt(s + d * scale) - HANG);
  return ground + top * scale < floor - 1.7;
}

/** Lanterns in the old tree: where, and how much higher than the swing's limb their cords are tied. */
export const LAMPS: readonly { x: number; z: number; up: number }[] = [{ x: 317.2, z: -115.6, up: 0.6 }, { x: 324, z: -106.6, up: 1.1 }, { x: 314.6, z: -107.4, up: 1 }];
/** Where the wind sweeps petals into heaps one can put one's hands into, beside the path and round the old tree. */
export const HEAPS: readonly { x: number; z: number; scale: number; gold?: true }[] = [
  { x: 323.4, z: -110.6, scale: 1.05 }, { x: 316.9, z: -112.4, scale: 0.95 }, { x: 350.4, z: -105.8, scale: 1 }, { x: 369.6, z: -97.2, scale: 0.9 }, { x: 303.2, z: -107.6, scale: 1, gold: true }, { x: 288.6, z: -84.9, scale: 1.05, gold: true },
];
