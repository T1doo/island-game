/**
 * 树冠栈道, the canopy walk from the deck of the tree house over three great trees to a look-out above the leaves, as numbers.
 * tools/blender/wood_canopy.py repeats HOUSE, TREES (places, `h`, `R`, `r`), STAIR, NET and ORCHIDS: change both. Angles run from +X to +Z.
 */
const RAD = Math.PI / 180;

/** Where the first bridge leaves the deck of the tree house, and the spot whose ground gives that deck its height (as in Landmarks.ts). */
export const HOUSE = { x: 332.6, z: 38.42, foot: [335, 38.95], h: 6.02 } as const;
/** The trees: the middle of the trunk, height of the deck in the world and above the model's origin, how far it reaches, and the trunk's own radius there. */
export const TREES = [
  { model: 'canopyFirst', x: 329.8, z: 51.2, y: 24.9, h: 7.9, R: 2.2, r: 0.52 },
  { model: 'canopySecond', x: 315.5, z: 58.2, y: 26.2, h: 6.5, R: 2.6, r: 0.64 },
  { model: 'canopyThird', x: 301.5, z: 66, y: 27.5, h: 9.65, R: 2.6, r: 0.6 },
] as const;
/** The look-out at the head of the winding stair. */
export const LOOKOUT = { x: TREES[2].x, z: TREES[2].z, y: TREES[2].y + 8.3, R: 2.6 } as const;
/** The net one can lie in, on the south side of the second tree: its direction, half its width, how far it reaches past the deck. */
export const NET = { a: 78 * RAD, half: 0.95, out: 2.3 } as const;
/** The basket one hoists oneself up in: its middle, the ground under it, and the hand rope. */
export const LIFT = { x: TREES[2].x - 3.32, z: TREES[2].z, ground: 17.9, low: 18.05, high: TREES[2].y, rope: -0.36, weight: 1.2 } as const;
/** Baskets with young orchids: tree and direction. Either side of each is room for one plant. */
export const ORCHIDS: readonly { tree: number; a: number }[] = [[0, -150], [0, -20], [1, -110], [1, 165], [2, -140], [2, -70]].map(([tree, a]) => ({ tree, a: a * RAD }));

export interface Span { ax: number; ay: number; az: number; bx: number; by: number; bz: number; sag: number }
/** The three hanging bridges, from rim to rim. `y0`: height of the tree house's deck. */
export function spans(y0: number): Span[] {
  const P = [{ x: HOUSE.x, z: HOUSE.z, y: y0, R: 0 }, ...TREES];
  return [0, 1, 2].map((i) => {
    const a = P[i], b = P[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / l, uz = (b.z - a.z) / l;
    return { ax: a.x + ux * a.R, ay: a.y, az: a.z + uz * a.R, bx: b.x - ux * b.R, by: b.y, bz: b.z - uz * b.R, sag: 0.34 };
  });
}
