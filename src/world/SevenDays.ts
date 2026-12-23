import type { LampSpot } from './LampGlow';
import type { World } from './World';

/**
 * 七日滩: the round place on the sand in the east of 月牙湾 where every day of the week is another one. What always stands
 * there is placed here (models `dayRing` and `dayBoard` of tools/blender/scenery_days.py); what changes from day to day is in
 * src/game/days.
 */
export const SEVEN = { x: 110, z: 226, rx: 17, rz: 9.2 };
/** A point of the place in the world: `u` metres to the east of its middle, `w` towards the sea. */
export const seven = (u: number, w: number): [number, number] => [SEVEN.x + u, SEVEN.z + w];
/** The board with the seven days, beside the way in; it looks up the beach and to the path. */
export const DAY_BOARD = { x: 104.0, z: 216.0, yaw: -2.42 };

/** the bamboo poles and the lanterns between them, as the model has them (printed by build_days.py) */
const POLES: [number, number][] = [[13.93, 5.28], [16.83, 1.28], [15.97, -3.15], [11.59, -6.73], [4.69, -8.84], [-3.24, -9.03], [-14.57, -4.74], [-16.96, -0.64], [-15.65, 3.59], [-12.43, 6.27]];
const LANTERNS: [number, number, number][] = [[14.68, 3.42, 4.29], [16.14, 3.35, 2.29], [16.65, 3.39, 0.17], [16.22, 3.49, -2.05], [14.91, 3.41, -4.06], [12.71, 3.37, -5.85], [10.46, 3.39, -7.1], [8.15, 3.0, -7.81], [5.85, 3.43, -8.52], [3.37, 3.28, -8.9], [0.72, 3.04, -8.97], [-1.93, 3.35, -9.03], [-15.2, 3.44, -3.73], [-16.39, 3.37, -1.67], [-16.66, 3.39, 0.42], [-16.0, 3.5, 2.54], [-14.87, 3.52, 4.28], [-13.26, 3.48, 5.62]];
const WARM: [number, number, number] = [1, 0.62, 0.32];

/** Lamps that burn only on some days; SevenDay.ts lights them by name. */
export const DAY_LAMPS: Record<string, { at: [number, number, number][]; r: number; color: [number, number, number]; halo?: number }> = {
  fair: { at: [[-9.6, 1.9, 2.2], [-3.4, 1.9, -4.4], [3.9, 1.9, -4.2], [9.6, 1.9, 1.6]], r: 4.6, color: [0.7, 0.46, 0.25], halo: 0.6 },
  stage: { at: [[7.0, 2.4, -0.5]], r: 7, color: [1, 0.6, 0.32], halo: 0 },
  fire: { at: [[0, 1.5, 0]], r: 13, color: [1.3, 0.58, 0.22], halo: 1.6 },
  table: { at: [[-2.4, 2.9, -0.5], [2.4, 2.9, -0.5]], r: 6, color: [0.62, 0.4, 0.21], halo: 0 },
};

type Put = (asset: string, x: number, z: number, yaw: number, o: object, clear: number) => void;

/** Called by Landmarks before the plants are set out. */
export function sevenDays(world: World, put: Put, lamps: LampSpot[]): void {
  const y = world.terrainAt(SEVEN.x, SEVEN.z);
  put('dayRing', SEVEN.x, SEVEN.z, 0, { y, far: 520 }, 0);
  put('dayBoard', DAY_BOARD.x, DAY_BOARD.z, DAY_BOARD.yaw, { far: 420 }, 2.4);
  const c = Math.cos(DAY_BOARD.yaw), s = Math.sin(DAY_BOARD.yaw);
  for (let k = -4; k <= 4; k++) world.addCollider(DAY_BOARD.x + c * k * 0.46, DAY_BOARD.z - s * k * 0.46, k === 4 || k === -4 ? 0.2 : 0.1);
  for (const [u, w] of POLES) world.addCollider(SEVEN.x + u, SEVEN.z + w, 0.22);
  // no plant on the place itself, nor on the last metres of the ways in
  for (let u = -16; u <= 16; u += 2.6) for (let w = -9; w <= 9; w += 2.6) if ((u / 18) ** 2 + (w / 10.5) ** 2 < 1) world.keepClear(SEVEN.x + u, SEVEN.z + w, 2);
  LANTERNS.forEach(([u, h, w], i) => lamps.push({ x: SEVEN.x + u, y: y + h, z: SEVEN.z + w, r: i % 4 ? 0.05 : 9.5, color: WARM, halo: 0.42 }));
  lamps.push({ x: DAY_BOARD.x + s * 0.9, y: world.terrainAt(DAY_BOARD.x, DAY_BOARD.z) + 2.7, z: DAY_BOARD.z + c * 0.9, r: 4.5, color: WARM, halo: 0 });
  for (const [id, l] of Object.entries(DAY_LAMPS)) l.at.forEach(([u, h, w], i) => lamps.push({ x: SEVEN.x + u, y: y + h, z: SEVEN.z + w, r: l.r, color: l.color, halo: l.halo, id: `day:${id}:${i}` }));
}
