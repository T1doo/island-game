/** Where the villas stand. Coordinates inside a villa ("local") are metres from its centre: x right, z towards the front. */
export interface VillaSite {
  id: string;
  name: string;
  x: number; z: number;
  /** quarter turns: 0 = the front faces south (+z), 1 = east (+x), 2 = north, 3 = west */
  rot: 0 | 1 | 2 | 3;
  /** ground level after flattening, and how far the ground floor stands above it */
  pad: number; floor: number;
  /** flattened rectangle [x0, z0, x1, z1] (local) and the width of the ring that blends into the hillside */
  flat: [number, number, number, number]; blend: number;
  /** footprints kept free of grass, local [x0, z0, x1, z1] */
  bare: number[][];
  /** sunk parts of the pad (pool basins): local [x0, z0, x1, z1, depth below the pad] */
  pits: number[][];
}

export const VILLAS: VillaSite[] = [
  {
    id: 'a', name: '湾景别墅', x: -170, z: 197, rot: 0, pad: 3.4, floor: 0.42,
    flat: [-19, -14, 19, 26], blend: 9,
    bare: [[-14, -9, 14, 7], [-17, 7, 17, 23.5], [-7.6, -12.5, -1.2, -9]],
    pits: [[-13.7, 11.8, 3.7, 22.2, 1.6]],
  },
];

const COS = [1, 0, -1, 0], SIN = [0, 1, 0, -1];

/** local → world (x, z) */
export function toWorld(s: VillaSite, lx: number, lz: number): [number, number] {
  const c = COS[s.rot], n = SIN[s.rot];
  return [s.x + lx * c + lz * n, s.z - lx * n + lz * c];
}

/** world → local (x, z) */
export function toLocal(s: VillaSite, wx: number, wz: number): [number, number] {
  const c = COS[s.rot], n = SIN[s.rot], dx = wx - s.x, dz = wz - s.z;
  return [dx * c - dz * n, dx * n + dz * c];
}

/** World height of a villa's ground floor. */
export const floorY = (s: VillaSite): number => s.pad + s.floor;

/** True where the baked plants must not grow: on a villa's pad. */
export function villaCleared(x: number, z: number, margin = 1.5): boolean {
  for (const s of VILLAS) {
    if (Math.abs(x - s.x) > 60 || Math.abs(z - s.z) > 60) continue;
    const [lx, lz] = toLocal(s, x, z), f = s.flat;
    if (lx > f[0] - margin && lx < f[2] + margin && lz > f[1] - margin && lz < f[3] + margin) return true;
  }
  return false;
}
