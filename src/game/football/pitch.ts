/**
 * Measures of the hall and its pitch, in the building's own space (x east, y up, z south, floor at 0).
 * They repeat the constants of tools/villa/villa_foot.py: change them together.
 */
export const SITE = 'foot';
/** half length of the pitch, its north and south edges, and the turf's height */
export const PX = 14, PN = -4.5, PS = 10.5, TURF = 0.02;
/** goals: middle (z), clear width and height, radius of the posts, depth of the net */
export const GZ = 3, GW = 4, GH = 2.2, POST = 0.05, DEPTH = 1.1;
/** height of the rebound boards, and of the nets above them */
export const BOARD = 1, NET_TOP = 4.6;
/** gates in the long sides: half width, height, and where they stand */
export const GATE = 0.75, GATE_H = 2.45, GATES_N = [-9.6, 9.6], GATES_S = [-8.25, 8.25];
/** the hall round the pitch */
export const HX = 16.3, HN = -12.75, HS = 12.0;
/** the stand: half length, front edge, tiers */
export const STAND = 8, STAND_Z = -6.5, TIER_RISE = 0.45, TIER_RUN = 0.72, TIERS = 8;
/** distance of the penalty spots from the goal line */
export const SPOT = 6;
export const BALL = 0.13;

export const roofAt = (z: number): number => 7 + 3.5 * (1 - ((z + 0.4) / 13) ** 2);

/** What a ball lands on at a place in the hall. */
export function floorAt(x: number, z: number, y: number): number {
  if (z < STAND_Z) {
    if (Math.abs(x) < STAND) return Math.min(TIERS, Math.ceil((STAND_Z - z) / TIER_RUN)) * TIER_RISE;
    return y > 3.4 ? 3.6 : 0;
  }
  return Math.abs(x) < PX && z > PN && z < PS ? TURF : 0;
}

/** On the turf (with a margin inwards)? */
export const onPitch = (x: number, z: number, margin = 0): boolean => Math.abs(x) < PX - margin && z > PN + margin && z < PS - margin;
/** Inside the goal's mouth? */
export const inMouth = (z: number, y: number): boolean => Math.abs(z - GZ) < GW / 2 && y < GH;
/** How far behind the goal line the net hangs at a height. */
export const netDepth = (y: number): number => (y < 1.5 ? DEPTH : DEPTH - (DEPTH - 0.6) * Math.min(1, (y - 1.5) / (GH - 0.08 - 1.5)));
