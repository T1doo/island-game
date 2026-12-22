/**
 * The archery range in the western forest. One shoots from `STAND` towards +x, over a strip of level ground, at straw butts, a target
 * that slides to and fro and a row of gourds; bales of straw close the far end. Positions are metres ahead of and to the right of the archer.
 */
export const STAND = { x: -226, z: -211 };
/** The level strip: half its length between the round ends, and their radius. */
const STRIP = { x: -212, z: -210, half: 12, r: 9 };
/** The shed behind the line; its own +Z looks down the range. */
export const SHED = { x: STAND.x - 2.4, z: STAND.z, yaw: Math.PI / 2 };
export const BUTTS = [{ ahead: 12, right: 5.2, bonus: 0 }, { ahead: 20, right: -0.8, bonus: 2 }, { ahead: 30, right: -3.4, bonus: 5 }] as const;
export const RAIL = { ahead: 23, right: 5.5, height: 1.95, travel: 2.9 };
export const GOURDS = { ahead: 15, right: -4.4, height: 2.1, xs: [-1.12, -0.56, 0, 0.56, 1.12] } as const;
export const BANK = { ahead: 34, rights: [-6.6, -3.6, -0.6, 2.4, 5.4, 8.4] } as const;

/** Metres outside the level strip (negative on it). */
export const rangeEdge = (x: number, z: number): number => Math.hypot(Math.max(0, Math.abs(x - STRIP.x) - STRIP.half), z - STRIP.z) - STRIP.r;
/** For the ground: centre, radius, width of the slope round it, half length. */
export const RANGE_PAD = [STRIP.x, STRIP.z, STRIP.r, 4.5, STRIP.half] as const;
