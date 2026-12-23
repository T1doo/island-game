/**
 * How 半山村 lies: a level yard for each of the eight houses, the paved square with its well and big tree, and the
 * lanes between them. Village metres: x east, z south, y 0 the paving of the square. The houses themselves, with all
 * that stands in their yards, are one building of the villa toolkit; `HOUSES` repeats that of tools/villa/villa_village.py.
 */
export const VILLAGE = { x: 142, z: 118, y: 11.7 };
/** The ground in front of a house lies so far under its floor (YARD in tools/villa/cottage.py). */
export const STEP_DOWN = 0.36;

export type Rect = [number, number, number, number];
export interface House {
  /** who lives there: also the name of its part in villa_village.py */
  id: string; x: number; z: number; /** height of its floor */ y: number; /** quarter turns: 0 its front looks south, 1 east, 2 north, 3 west */ q: 0 | 1 | 2 | 3;
  /** half its width and depth, over the walls */ w: number; d: number;
  /** its level yard, in its own metres (front to +z) */ yard: Rect;
  /** along its front: the gate; and how far out its lowest step reaches */ gate: number; foot: number;
  /** beds and other bare ground besides the house itself */ bare: Rect[];
}
export const HOUSES: House[] = [
  { id: 'hai', x: 0, z: -15, y: 0.95, q: 0, w: 5.03, d: 3.53, yard: [-5.8, -8.4, 5.8, 7.5], gate: -0.9, foot: 6.37, bare: [[-4.3, 3.4, 3.1, 5.8], [2.6, -8, 4.8, -5.5], [3, -4.7, 4.8, -3.4]] },
  { id: 'liu', x: 17, z: -11.6, y: 0.4, q: 0, w: 3.93, d: 3.43, yard: [-5.6, -6.3, 5.7, 7], gate: 0, foot: 5.97, bare: [[-3.5, 3.3, 3.5, 5.4], [-2, -5.9, 2.8, -4.7]] },
  { id: 'mi', x: -15.6, z: -13.2, y: 1.55, q: 0, w: 3.83, d: 3.33, yard: [-5.6, -4.8, 5.9, 7], gate: -1, foot: 4.42, bare: [[1.5, 5.1, 3.7, 6.3], [0.4, 3.3, 3.2, 4.4]] },
  { id: 'tang', x: -19.6, z: 2.2, y: 1.35, q: 1, w: 3.93, d: 3.23, yard: [-5.6, -4.5, 5.6, 6.9], gate: 0, foot: 5.77, bare: [[-2.2, 3.1, 2.2, 5.2], [-4.6, 4.6, -2.4, 5.8], [2.4, 4.6, 4.6, 5.8]] },
  { id: 'gui', x: 17.6, z: 3, y: -0.5, q: 3, w: 4.03, d: 3.33, yard: [-4.9, -5.8, 7.6, 6.6], gate: -0.5, foot: 4.42, bare: [[4, -2.6, 7.4, 4.2], [-2, -5.5, 2.7, -4.3]] },
  { id: 'peng', x: -13.6, z: 17.6, y: -1.15, q: 2, w: 3.83, d: 3.23, yard: [-7.4, -5.8, 5.3, 6.9], gate: -0.4, foot: 5.97, bare: [[-3.6, 3.1, 3.6, 5.4], [-1.7, -5.5, 0.5, -4.3]] },
  { id: 'shi', x: 1, z: 19.6, y: -0.95, q: 2, w: 3.93, d: 3.33, yard: [-6.8, -5.8, 5.5, 7], gate: 0.05, foot: 4.42, bare: [[-6.4, -0.6, -4, 4.4], [-0.7, -5.5, 1.5, -4.3]] },
  { id: 'zhong', x: 15.4, z: 19, y: -0.95, q: 2, w: 3.53, d: 3.13, yard: [-5.6, -4.4, 5, 7], gate: 0, foot: 4.6, bare: [[-1.9, 3, 1.9, 4.7], [1.6, 4.4, 3.8, 5.6]] },
];

const COS = [1, 0, -1, 0], SIN = [0, 1, 0, -1];
/** A place of a house's own metres in village metres. */
export const ofHouse = (h: House, x: number, z: number): [number, number] => [h.x + x * COS[h.q] + z * SIN[h.q], h.z - x * SIN[h.q] + z * COS[h.q]];
const rectOf = (h: House, r: Rect): Rect => { const [ax, az] = ofHouse(h, r[0], r[1]), [bx, bz] = ofHouse(h, r[2], r[3]); return [Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)]; };
/** The yards, and all that is built over or dug up, in village metres. */
export const YARDS: Rect[] = HOUSES.map((h) => rectOf(h, h.yard));
export const BARE: Rect[] = HOUSES.flatMap((h) => [rectOf(h, [-h.w, -h.d, h.w, h.d]), ...h.bare.map((r) => rectOf(h, r))]);

/** The square: paved between x0 and x1, wide in the middle and narrower at both ends; the tree, with a bench round it. */
export const SQUARE = { x0: -9.2, x1: 8.6, z: 0.25, half: 6.6, end: 3.5 };
export const TREE = { x: -4.5, z: 1.5 };
/** Half its width at `x`. */
export const wide = (x: number): number => Math.min(SQUARE.half, SQUARE.end + Math.max(0, Math.min(x - SQUARE.x0, SQUARE.x1 - x)) * 0.95);
/** On the square (village metres), `by` metres in from its edge. */
export const onSquare = (x: number, z: number, by = 0): boolean => x > SQUARE.x0 + by && x < SQUARE.x1 - by && Math.abs(z - SQUARE.z) < wide(x) - by;

/** The ways of the village as they are laid (waysGround.ts); the first is the one from the river. */
export const LANES = ['village', 'villageSquare', 'villageHai', 'villageLiu', 'villageMi', 'villageTang', 'villageGui', 'villagePeng', 'villageShi', 'villageZhong'] as const;
