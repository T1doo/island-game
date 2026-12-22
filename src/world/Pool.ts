/**
 * The plunge pool under the mountain's waterfall: where the leaning tree with the rope, its deck and the jumping rock stand.
 * Measures in the tree's own space (+Z is the way one swings) are repeated from tools/blender/wood_pool.py.
 */
export const POOL_LEVEL = 41.75;
export const POOL = { x: 14, z: -54 };
const yaw = 1.94, knot = { x: 2.5, y: 49.7, z: -49.5 };
/** The tree and the deck: origin, way of the swing, the knot of the rope above the origin, hands below the knot, where one stands on the deck, its height, the peg. */
export const ROPE = {
  x: knot.x - Math.sin(yaw) * 7.2, y: knot.y - 6.3, z: knot.z - Math.cos(yaw) * 7.2, yaw,
  knot: { y: 6.3, z: 7.2 }, hold: 5.28, stand: 3.6, deck: 0.45, peg: { x: 0.68, y: 1.6, z: 3.65 },
} as const;
/**
 * The bathing deck about the foot of the tree, in the tree's space (as in tools/blender/wood_pool.py): height of the lower
 * deck, where one sits (x, height, z), lies, and what gives light (x, height, z, radius, height of the floor under it, halo).
 */
export const BATH = {
  low: -1.25, stairs: { x: -3.7, z: 4.9 },
  bench: [[-0.05, 0.9, 0.38], [0.68, 0.9, 0.38], [1.4, 0.9, 0.38]], brim: [[-3.75, -1.28, 8.08], [-2.95, -1.28, 8.08]], mat: [-2.2, -1.13, 7.1],
  lamps: [[0.665, 2.67, 0.72, 2.2, 0.45, 0.55], [0.665, 2.75, 2.0, 1.3, 0.45, 0], [-1.585, 0.01, 8.115, 1.6, -1.25, 0.55]], name: [0.665, 2.54, 1.515],
} as const;
/** A place of the tree's space in the world. */
export const byTree = (x: number, z: number): { x: number; z: number } => ({ x: ROPE.x + x * Math.cos(ROPE.yaw) + z * Math.sin(ROPE.yaw), z: ROPE.z - x * Math.sin(ROPE.yaw) + z * Math.cos(ROPE.yaw) });
/** The jumping rock: middle of its level top, and the way one jumps. */
export const ROCK = { x: -0.9, y: 46.4, z: -57, yaw: 1.342, edge: 1.0 } as const;

/** Room to keep free of planted stones, ferns and bushes: how far (x, z) is outside of it. */
export function poolRoom(x: number, z: number): number {
  const along = (ox: number, oz: number, a: number, from: number, to: number) => {
    const dx = x - ox, dz = z - oz, f = dx * Math.sin(a) + dz * Math.cos(a), s = dx * Math.cos(a) - dz * Math.sin(a), t = Math.min(to, Math.max(from, f));
    return Math.hypot(s, f - t);
  };
  return Math.min(
    along(ROPE.x, ROPE.z, ROPE.yaw, -1.5, 15) - 1.9,          // the way of the rope
    along(byTree(-1.1, 0).x, byTree(-1.1, 0).z, ROPE.yaw, 0.6, 2.8) - 3.5,      // the upper deck
    along(byTree(-3.2, 0).x, byTree(-3.2, 0).z, ROPE.yaw, 5, 8) - 2.4,          // the stairs, the lower deck and its steps
    along(ROCK.x, ROCK.z, ROCK.yaw, -5.5, 8) - 2.3,           // steps, rock, and where one lands
    Math.hypot(x - 6, z + 38) - 3.2,                          // where the path arrives
    Math.hypot(x - 26, z + 40) - 4,                           // the way out of the river, the fishing rod
    Math.hypot(x - 20.6, z + 71) - 5.2,                       // the fall, and what is behind it
  );
}
