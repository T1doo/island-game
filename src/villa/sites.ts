import { PUBLIC_SITES } from './publicSites';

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
  /** round places levelled as well: local [x, z, radius, height of the ground, width of the ring that blends out, radius of the paving] */
  rounds?: [number, number, number, number, number, number][];
  /** footprints kept free of grass, local [x0, z0, x1, z1] */
  bare: number[][];
  /** sunk parts of the pad (pool basins): local [x0, z0, x1, z1, depth below the pad] */
  pits: number[][];
  /** a hollow in the sea floor with sloping sides and coral growing round it: local [x0, z0, x1, z1, depth below the pad, width of the slope] */
  bowl?: [number, number, number, number, number, number];
  /** more ground kept free of trees and bushes (an open view from the terrace), local [x0, z0, x1, z1] */
  clear?: number[][];
  /** floors that hang in the air or lie below the entrance: local [x0, z0, x1, z1, y] (nothing is done to the ground there) */
  air?: number[][];
  /** how strongly the lamps light the player, 1 = as in a villa's rooms; less in a hall full of floodlights */
  fill?: number;
  /** how bright the lamps are compared with how they were baked (default 1) */
  lamp?: number;
  /** how far daylight reaches into the rooms: the exponent on what the bake saw of the sky (0.36 if not given, smaller is brighter). For rooms of dark timber. */
  daylight?: number;
  /** Furniture indoors is drawn up to this many metres (130 if not given). Only for a house whose windows show little of it, by day and at night. */
  indoors?: number;
  /** The building itself is drawn up to this many metres, then its far model (230 if not given). */
  shown?: number;
  /** Its ground is made elsewhere (`flat` then only says how far the place reaches). */
  ground?: true;
  /** Walls, trim and furniture that differ only in colour become one mesh: for a place of many materials on few draw calls. */
  welded?: true;
  /** Parts whose lamps go on and off by themselves: local [x0, z0, x1, z1] each, at most eight. What lies outside all of them follows the night alone. */
  zones?: [number, number, number, number][];
}

export const VILLAS: VillaSite[] = [
  {
    id: 'a', name: '湾景别墅', x: -170, z: 197, rot: 0, pad: 3.4, floor: 0.42,
    flat: [-19, -14, 19, 26], blend: 9,
    bare: [[-14, -9, 14, 7], [-17, 7, 17, 23.5], [-7.6, -12.5, -1.2, -9]],
    pits: [[-13.7, 11.8, 3.7, 22.2, 1.6]],
  },
  {
    // three storeys on the edge of the north-west cliffs; the pool terrace looks west over the sea
    id: 'b', name: '崖顶别墅', x: -414, z: -180, rot: 3, pad: 52, floor: 0.42,
    flat: [-16, -13.5, 16, 17.3], blend: 9,
    bare: [[-11, -9, 11, 4], [-14, 4, 14, 16.5], [-10.4, -11.6, -4.6, -9]],
    pits: [[-9.3, 10.9, 6.3, 16.5, 1.6]],
    clear: [[-22, 17, 22, 46], [-30, 46, 30, 74]],
  },
  {
    // a timber cabin hung over the north cliff, just off the summit trail: the lower floor and its deck stand in the air
    id: 'c', name: '悬崖小屋', x: 47, z: -331, rot: 2, pad: 93.5, floor: 0.45,
    flat: [-8, -9.5, 8, 12], blend: 6,
    bare: [[-6.2, -6.2, 6.2, 15], [-3.1, -9.4, 2.3, -6], [-1.2, -11.6, 1, -9.4]],
    pits: [[-9.5, 7.4, 9.5, 24, 4.7]],
    clear: [[-16, 10, 16, 34], [-5, -15, 5, -9]],
    air: [[-5.6, 8.7, 5.6, 20.6, -3.3], [-6.2, 15, 6.2, 17.4, 0]],
  },
  {
    // a white house of four levels let into the slope above the bay: the garden level and its pool lie a storey below the hall
    id: 'd', name: '半山别墅', x: -54, z: -90, rot: 0, pad: 77.5, floor: 0.45,
    flat: [-16.5, -15.5, 15, 20], blend: 4,
    bare: [[-13, -16.5, 13, 20], [12, 2, 15.2, 20]],
    pits: [[-10.9, -10.9, 10.9, 5, 4.05], [-13.2, 3.4, 14.3, 25, 4.05], [-8.6, 11.6, 5, 17.6, 5.7], [6, 13.6, 9.8, 17.4, 5.2],
      // west of the garden the ground steps down with the hill instead of standing up beside the terrace
      [-21, 5, -13.2, 25, 0.8], [-21, 6.5, -13.2, 25, 1.8], [-21, 8, -13.2, 25, 2.8], [-21, 9.5, -13.2, 25, 3.7], [-21, 11, -13.2, 25, 4.5], [-21, 12.5, -13.2, 25, 5.2], [-21, 14, -13.2, 25, 5.8], [-21, 15.5, -13.2, 25, 6.3], [-21, 17.5, -13.2, 25, 6.8]],
    clear: [[-14, 19, 15, 46], [-20, 46, 24, 72], [14, -6, 27, 46], [-13, -21, 13, -14]],
    air: [[-10, -9, 10, 8.6, -3.6]],
  },
  {
    // on stilts in the lagoon: the deck stands 1.9 m above the sea, and a glass hall lies on the bottom in front of it
    id: 'e', name: '泻湖水上屋', x: -402, z: 212, rot: 0, pad: -1.8, floor: 3.7,
    flat: [-12, -12, 19, 15], blend: 9,
    bare: [], pits: [],
    clear: [[-5, -46, 1, -12]],
    bowl: [-13.5, -12.5, -1.5, 20.5, 4.4, 8],
    air: [[-12, -12, 19, 15, -7.4], [-12, 15, -2, 19, -7.4]],
  },
  {
    // the indoor football hall at the west end of the bay: main door towards the camp, glass wall and deck to the sea
    id: 'foot', name: '海风足球馆', x: -118, z: 192, rot: 0, pad: 2.4, floor: 0.3,
    flat: [-18.5, -15, 22, 18.5], blend: 8,
    bare: [[-17, -13.5, 17, 17.2], [16.5, -12.6, 21, -6.2]],
    pits: [],
    clear: [[-19, 14, 19, 22]], fill: 0.3, indoors: 70,
  },
  ...PUBLIC_SITES,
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

/** True within `margin` metres of a levelled building plot: beach things and small props keep off it. */
export function onVillaPad(x: number, z: number, margin = 0): boolean {
  return VILLAS.some((s) => {
    const [lx, lz] = toLocal(s, x, z), f = s.flat;
    return lx > f[0] - margin && lx < f[2] + margin && lz > f[1] - margin && lz < f[3] + margin;
  });
}

/** World height of a villa's ground floor. */
export const floorY = (s: VillaSite): number => s.pad + s.floor;
