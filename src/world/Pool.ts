/**
 * The plunge pool under the mountain's waterfall: where the leaning tree with the rope, its deck and the jumping rock stand.
 * Measures in the tree's own space (+Z is the way one swings) are repeated from tools/blender/forest_pool.py.
 */
export const POOL_LEVEL = 41.75;
export const POOL = { x: 14, z: -54 };
const yaw = 1.94, knot = { x: 2.5, y: 49.7, z: -49.5 };
/** The tree and the deck: origin, way of the swing, the knot of the rope above the origin, hands below the knot, where one stands on the deck, its height, the peg. */
export const ROPE = {
  x: knot.x - Math.sin(yaw) * 7.2, y: knot.y - 6.3, z: knot.z - Math.cos(yaw) * 7.2, yaw,
  knot: { y: 6.3, z: 7.2 }, hold: 5.28, stand: 3.6, deck: 0.45, peg: { x: 0.68, y: 1.6, z: 3.65 },
} as const;
/** The jumping rock: middle of its level top, and the way one jumps. */
export const ROCK = { x: -0.9, y: 46.4, z: -57, yaw: 1.342, edge: 1.0 } as const;

/** Room to keep free of planted stones, ferns and bushes: how far (x, z) is outside of it. */
export function poolRoom(x: number, z: number): number {
  const along = (ox: number, oz: number, a: number, from: number, to: number) => {
    const dx = x - ox, dz = z - oz, f = dx * Math.sin(a) + dz * Math.cos(a), s = dx * Math.cos(a) - dz * Math.sin(a), t = Math.min(to, Math.max(from, f));
    return Math.hypot(s, f - t);
  };
  return Math.min(
    along(ROPE.x, ROPE.z, ROPE.yaw, -1.5, 15) - 1.9,          // the deck and the way of the rope
    along(ROCK.x, ROCK.z, ROCK.yaw, -5.5, 8) - 2.3,           // steps, rock, and where one lands
    Math.hypot(x - 6, z + 38) - 3.2,                          // where the path arrives
    Math.hypot(x - 26, z + 40) - 4,                           // the way out of the river, the fishing rod
    Math.hypot(x - 20.6, z + 71) - 5.2,                       // the fall, and what is behind it
  );
}
