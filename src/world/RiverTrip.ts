import type { River } from './River';

/**
 * What stands along the lower river for the raft trip, in the river's own measure (see River.ts: metres down from the
 * landing, metres to the right of the middle). Landmarks.ts sets it out, Streams.ts makes room for it in the ground,
 * Waterworks.ts lets the water break on the boulders, game/play/RiverRaft.ts rides past it.
 * The models are in tools/blender/wood_river.py.
 */

/** 听竹渡, where the raft waits, and 潮音渡 near the sea, where the trip ends: `off` is the middle of the stage. */
export const DOCK = { s: 14, off: 3.4, x: 3.5, z: 1.5, top: 0.5, /** where the raft lies in front of it */ berth: 0.85 };
export const STAGE = { s: 277, off: 3.7, x: 2.7, z: 1.25, top: 0.5, berth: 1.35 };
/** Seats, lamps and the name board in the frame of each stage: x upstream, z towards the river, y over the water. */
export const DOCK_AT = { bench: [[-2.5, -1.04], [-1.77, -1.04], [-1.05, -1.04]], sit: 0.95, lamps: [[-2.75, 1.95, 1.6, 5, 0.9], [-1.785, 2.72, -0.7, 2.6, 0.55]], name: [-1.785, 2.59, 0.095] } as const;
export const STAGE_AT = { bench: [[2.14, -0.4], [2.14, 0.35]], sit: 0.95, lamps: [[1.36, 2.6, -1.16, 5, 0.9]], name: [0, 2.59, -1.126] } as const;

/** Boulders in the current: metres down the river, metres to the right, radius at the water. */
export const ROCKS: readonly [number, number, number][] = [
  // a few to steer round while the water is still kind
  [37, -3.4, 0.9], [47, 3.1, 0.8], [71, -2.9, 1], [103, 2.8, 0.9], [106, -3.2, 0.8], [135, -2.9, 0.9], [169, 3.1, 1], [183, -2.9, 0.8], [194, 3.4, 1.1],
  // the rapids: gates at the head of each step, one in the way below it
  [203.4, 3.4, 1.25], [204.2, -3.5, 1.25], [211.6, 0.9, 0.75], [214.4, -3.3, 1.3], [216, 3.4, 1.05], [222.6, -1.3, 0.8], [226.4, 3.3, 1.3], [228, -3.4, 1.1], [234, 0.7, 0.8], [237.4, -3.4, 1.2], [239, 3.4, 1.3], [245.4, 1.7, 0.75],
];
/** Bent poles with bamboo bells over the water: metres down the river, and the bank they stand on (1: right). */
export const BELLS: readonly [number, 1 | -1][] = [[30, -1], [58, 1], [92, -1], [122, 1], [160, -1], [196, 1], [262, -1]];
/** Where a bell hangs from the foot of its pole: out over the water, and up. */
export const BELL = { out: 2.9, up: 2.95 };
export const bellFoot = (half: number): number => half + 0.75;
/** The old trunk across the water: under it one has to duck. */
export const TRUNK = { s: 147, low: 1.44 };

type P2 = [number, number];
/** The way along the bank, from the covered bridge down to both stages and on to the hamlet at the pier. */
export function riverPath(river: River, upper: readonly number[][]): P2[] {
  const out: P2[] = [[82, 26.5], [88, 29.6], [97, 27.2]], beside = (s: number, off: number): void => { const p = river.beside(s, off); out.push([p.x, p.z]); };
  // above the landing it keeps nine metres from the brook
  const first = upper.reduce((k, p, i) => Math.hypot(p[0] - 108, p[2] - 17) < Math.hypot(upper[k][0] - 108, upper[k][2] - 17) ? i : k, 0), last = upper.reduce((k, p, i) => Math.hypot(p[0] - 164, p[2] - 67) < Math.hypot(upper[k][0] - 164, upper[k][2] - 67) ? i : k, 0);
  for (let i = first; i <= last; i += 3) { const a = upper[Math.max(0, i - 2)], b = upper[i + 2], l = Math.hypot(b[0] - a[0], b[2] - a[2]); out.push([upper[i][0] - (b[2] - a[2]) / l * 9.2, upper[i][2] + (b[0] - a[0]) / l * 9.2]); }
  for (const [s, off] of [[2, 8.4], [8, 7.3], [14, 7.0], [20, 7.2], [28, 8.2]]) beside(s, off);
  for (let s = 36; s <= 244; s += 8) beside(s, 8.7);
  for (const [s, off] of [[251, 8.8], [258, 8.6], [265, 8.0], [271.5, 7.3], [277, 6.6]]) beside(s, off);
  const soft = out.map((p, i): P2 => i < 3 || i > out.length - 4 ? p : [(out[i - 1][0] + 2 * p[0] + out[i + 1][0]) / 4, (out[i - 1][1] + 2 * p[1] + out[i + 1][1]) / 4]);
  const e = soft[soft.length - 1];
  return [...soft, [e[0] - 1.6, e[1] + 3], [e[0] - 6, e[1] + 3.1], [306, 288.6], [299, 285.2], [290, 281.4], [281, 279.2], [271, 278.1], [262, 277.8], [254.5, 278.3], [249, 279.6]];
}
/** Level ground behind the stages: x, z, radius, height. */
export function riverPads(river: River): [number, number, number, number][] {
  return ([[DOCK.s, 7.9, 3.2, 0.86], [DOCK.s - 4, 7.8, 2.6, 0.95], [DOCK.s + 4, 7.8, 2.6, 0.9], [STAGE.s, 7.2, 2.8, 0.26]] as const).map(([s, off, r, up]) => { const p = river.beside(s, off); return [p.x, p.z, r, p.y + up]; });
}
/** The white water round the boulders, 0..1: a collar at the rim and a tail behind. */
export function rockFoam(river: River): (x: number, z: number) => number {
  return (x, z) => {
    const q = river.find(x, z);
    let f = 0;
    if (q) for (const [s, off, r] of ROCKS) {
      const a = q.s - s, b = Math.abs(q.off - off), d = Math.hypot(a, b) - r;
      if (a < -3 || a > 9 || b > 4) continue;
      const power = 0.35 + 0.65 * Math.min(1, Math.max(0, (s - 190) / 12));
      f = Math.max(f, power * Math.max(0, 1 - Math.max(0, d) / 0.9), a > 0 ? power * 0.8 * Math.max(0, 1 - a / (5 * r + 1)) * Math.max(0, 1 - b / (r * 1.3)) : 0);
    }
    return f;
  };
}
