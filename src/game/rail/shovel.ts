/** One shovelful, from the heap to the fire (or from the stage up onto the tender). Seconds. */
export const SHOVEL = { length: 2.75 };

/** Where the shovel is: turn of the body from the way to the fire, a step towards the coal (metres), the right hand (metres ahead of the feet and above the floor), the shaft's angle over the level, its roll, coal on it. */
export interface Toss { yaw: number; step: number; out: number; high: number; lift: number; roll: number; load: boolean }
type Key = [t: number, yaw: number, step: number, out: number, high: number, lift: number, roll: number];
const PI = Math.PI;
const CAB: Key[] = [[0, 0, 0, 0.12, 0.84, -0.7, 0], [0.6, PI, 0.2, 0.05, 0.86, -0.3, 0], [0.92, PI, 0.3, 0.2, 0.84, -0.4, 0], [1.2, PI, 0.24, 0.08, 0.86, 0.2, 0], [1.75, 0, 0.04, 0.04, 0.88, 0.05, 0], [2.02, 0, 0, 0.24, 0.85, -0.55, 0], [2.2, 0, 0, 0.26, 0.87, -0.55, 2.6], [2.75, 0, 0, 0.12, 0.84, -0.7, 0]];
const STAGE: Key[] = [[0, PI, 0, 0.12, 0.84, -0.6, 0], [0.45, PI, 0.05, 0.05, 0.84, -0.3, 0], [0.8, PI, 0.1, 0.22, 0.8, -0.35, 0], [1.15, PI, 0, 0.06, 0.88, 0.3, 0], [1.7, 0, 0, 0.04, 1.0, 0.7, 0], [2.0, 0, -0.1, 0.18, 1.22, 0.85, 0], [2.18, 0, -0.1, 0.2, 1.25, 0.7, 2.4], [2.75, PI, 0, 0.12, 0.84, -0.6, 0]];
const NOW: Toss = { yaw: 0, step: 0, out: 0, high: 0, lift: 0, roll: 0, load: false };

export function shovelAt(t: number, cab: boolean): Toss {
  const keys = cab ? CAB : STAGE;
  let k = 1;
  while (k < keys.length - 1 && keys[k][0] < t) k++;
  const a = keys[k - 1], b = keys[k], u = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))), s = u * u * (3 - 2 * u), at = (i: number) => a[i] + (b[i] - a[i]) * s;
  NOW.yaw = at(1); NOW.step = at(2); NOW.out = at(3); NOW.high = at(4); NOW.lift = at(5); NOW.roll = at(6);
  NOW.load = t > (cab ? 0.88 : 0.76) && t < (cab ? 2.12 : 2.1);
  return NOW;
}
