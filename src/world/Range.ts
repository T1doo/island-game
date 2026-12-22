/**
 * The archery range in the western forest. One shoots from `STAND` towards +x, over a strip of level ground, at straw butts, a target
 * that slides to and fro and a row of gourds; a wall of straw under a long roof closes the far end. Positions are metres ahead of and to the right of the archer.
 */
export const STAND = { x: -226, z: -211 };
/** The level strip: half its length between the round ends, and their radius. */
const STRIP = { x: -212, z: -210, half: 12, r: 9 };
/** The shed behind the line; its own +Z looks down the range. */
export const SHED = { x: STAND.x - 2.4, z: STAND.z, yaw: Math.PI / 2 };
export const BUTTS = [{ ahead: 12, right: 5.2, bonus: 0 }, { ahead: 20, right: -0.8, bonus: 2 }, { ahead: 30, right: -3.4, bonus: 5 }] as const;
export const RAIL = { ahead: 23, right: 5.5, height: 1.95, travel: 2.9 };
export const GOURDS = { ahead: 15, right: -4.4, height: 2.1, xs: [-1.12, -0.56, 0, 0.56, 1.12] } as const;
/** The roofed wall of straw at the far end: its middle, half its length. */
export const BANK = { ahead: 34, right: 1.2, half: 7.2 } as const;
/** The pavilion's floor and the paving at the line, above the ground (tools/blender/wood_range.py). */
export const FLOOR = 0.16, PAVE = 0.03;

/** Metres outside the level strip (negative on it). */
export const rangeEdge = (x: number, z: number): number => Math.hypot(Math.max(0, Math.abs(x - STRIP.x) - STRIP.half), z - STRIP.z) - STRIP.r;
/** For the ground: centre, radius, width of the slope round it, half length. */
export const RANGE_PAD = [STRIP.x, STRIP.z, STRIP.r, 4.5, STRIP.half] as const;
/** No grass here: the pavilion and the paving at the line. */
export const RANGE_FLOORS = [{ minX: SHED.x - 1.5, maxX: SHED.x + 2.9, minZ: SHED.z - 2, maxZ: SHED.z + 2 }, { minX: SHED.x - 1.5, maxX: SHED.x + 1.5, minZ: SHED.z - 2.6, maxZ: SHED.z + 2.6 }];
