import type { Solid } from './field.ts';

/** What stands and hangs in the passages, shared by the bake (tools/cave/bake.mjs), which decides where, and the game. Models: forms.ts, numbered as here. */
export const FORM = {
  stalactite: [0, 1, 2, 3], stalactiteSmall: [4, 5], stalagmite: [6, 7, 8], column: [9, 10], straws: [11], curtain: [12, 13], flow: [14, 15], pool: [16, 17], rock: [18, 19, 20], rubble: [21], roots: [22, 23],
};
/** Plainer models that stand in for stalagmites, columns, curtains, rocks (three) and rubble further off (never in the list itself), and how many models there are. */
export const FAR_STALAGMITE = 24, FAR_COLUMN = 25, FAR_CURTAIN = 26, FAR_ROCK = 27, FAR_RUBBLE = 30, FORM_COUNT = 31;
/**
 * Numbers per entry: 0 model, 1–3 x y z, 4 hangs (1) or stands (0), 5 yaw, 6–8 width, height, depth, 9–11 light r g b, 12 daylight,
 * 13–16 how much of that light comes from +x, -x, +z, -z (1 = the average), 17 light at the tip against the foot.
 */
export const FORM_STRIDE = 18;

/** The solid part of entry `o` of the list: what the player walks into (and, for a pool, onto). Small and high things have none. */
export function formSolids(F: ArrayLike<number>, o: number): Solid[] {
  const m = F[o], x = F[o + 1], y = F[o + 2], z = F[o + 3], w = F[o + 6], h = F[o + 7], d = F[o + 8], c = Math.cos(F[o + 5]), s = Math.sin(F[o + 5]);
  if (FORM.stalagmite.includes(m)) return h > 0.4 ? [{ kind: 'cone', x, y, z, r: w * 0.85, h }] : [];
  if (FORM.column.includes(m)) return [{ kind: 'rod', x, y, z, r: w * 0.55, h: 0, to: [x, y + h, z] }];
  if (FORM.rock.includes(m)) return w > 0.28 ? [{ kind: 'ball', x, y: y + w * 0.3, z, r: w * 0.9, h: w * 0.72 }] : [];
  if (FORM.pool.includes(m)) return [{ kind: 'ball', x, y, z, r: w * 1.15, h: h * 0.8 }];
  // the swelling foot of a flow: a low cone half in the wall
  if (FORM.flow.includes(m)) return [{ kind: 'cone', x: x + s * d * 0.1, y, z: z + c * d * 0.1, r: Math.min(d * 0.85, w), h }];
  // the lower edge of a curtain that comes down to head height (local x runs from the wall into the passage)
  if (FORM.curtain.includes(m)) return [{ kind: 'rod', x: x - c * w * 0.42, y: y - h * 0.62, z: z + s * w * 0.42, r: 0.17, h: 0, to: [x + c * w * 0.12, y - h * 0.34, z - s * w * 0.12] }];
  return [];
}

/**
 * Flowstone lies on its wall like a skin. For each flow, in the order of the list, a grid of COLS × ROWS points, row by row from below:
 * how far the rock is behind (+: into the wall) its flat back, and the light on the rock there. Across it reaches SPAN times its width
 * to either side, upwards from LOW to HIGH times its height. FLOORS more rows say how high the floor is above its foot,
 * at (row + 1) × STEP metres out from the wall.
 */
export const SKIN = { COLS: 21, ROWS: 24, FLOORS: 3, SPAN: 1.35, LOW: -0.2, HIGH: 1.05, STEP: 0.45 };
