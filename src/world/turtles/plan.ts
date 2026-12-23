import { railAt } from '../rail/line';

/**
 * 海龟沙滩, the turtle beach on the south-east shore, as numbers. Laid out in the beach's own axes: `u` runs along the shore
 * towards 长浪滩, `w` down to the sea, metres from MID; the water's edge is at about w = 28. The models of
 * tools/blender/wood_turtles.py are built in the same axes, x = u and z = w: change both.
 */
export const MID = { x: 436, z: 262 } as const;
const L = Math.hypot(0.51, 0.86), SX = 0.51 / L, SZ = 0.86 / L;            // the way down to the sea
export const YAW = Math.atan2(SX, SZ);
/** From the beach's axes to the island's, and back. */
export const out = (u: number, w: number): [number, number] => [MID.x + u * SZ + w * SX, MID.z - u * SX + w * SZ];
export const into = (x: number, z: number): [number, number] => { const a = x - MID.x, b = z - MID.z; return [a * SZ - b * SX, a * SX + b * SZ]; };

/** The boards from the end of the path towards the sea, with an arm to the steps of the hut and one to the gate of the hatchery. */
export const WALK = { u: 1, w0: -12.3, w1: -2.6, half: 0.8, y: 2.12, cross: -4.6, arm: 0.65, hut: -4.9, pen: 5.4 } as const;
/** 守龟小屋: the middle of its floor, the ground it stands on, the floor over that, half its length and where it begins and ends towards the sea. */
export const HUT = { u: -9, w: -6.46, ground: 1.9, floor: 0.46, half: 3.1, back: -2.5, wall: 0.9, front: 2.9, /** the steps, on the side of the boards */ step: { w: 1.86, half: 0.62 } } as const;
/** The hatchery: a fence round levelled sand, its gate on the side of the boards. */
export const PEN = { u0: 5.6, u1: 17.2, w0: -9.2, w1: -0.2, y: 1.85, gate: -4.6 } as const;
export const NESTS: readonly (readonly [number, number])[] = [-1.65, -4.6, -7.55].flatMap((w) => [8.6, 11, 13.4, 15.8].map((u) => [u, w] as const));
/** Where the flat baskets lie, in which eggs and hatchlings are carried. */
export const TABLE = { u: 3.6, w: -6.55 } as const;
/** The tub where a turtle gets well again: its middle, radius, height of the rim and of the water over the sand. */
export const TUB = { u: -2.3, w: -8.2, r: 1.2, rim: 0.58, water: 0.47 } as const;
/** Mother turtles dig between these lines, above the reach of the waves. */
export const DIG = { u0: -14, u1: 22, w0: 9, w1: 13.5 } as const;
/** Where the water begins, roughly. */
export const SHORE = 28;

/** The boards over the rails beside 茶山站: how far along the line, half their length along it, and how far they reach to either side. */
export const CROSSING = { s: 228.3, half: 1.15, reach: 1.75, drop: 0.1 } as const;
/** From the way down the tea hill over the line and through the palms to the sand. */
export function pathPoints(): { west: [number, number][]; east: [number, number][] } {
  const r = railAt(CROSSING.s), nx = -r.dz, nz = r.dx, at = (l: number): [number, number] => [r.x + nx * l, r.z + nz * l];      // to the right of the line: down to the sea
  return {
    west: [[393.2, 175.6], [394.7, 175.3], [396.6, 173.8], at(-CROSSING.reach - 1), at(-CROSSING.reach + 0.03)],
    east: [at(CROSSING.reach - 0.03), at(CROSSING.reach + 1.4), [407.5, 178.6], [411.6, 186.5], [414, 196], [417.6, 205.5], [424.6, 214], [429.6, 223], [430.8, 233], [429, 242], out(WALK.u, WALK.w0 - 1.6), out(WALK.u, WALK.w0)],
  };
}
