/** One shovelful, from the heap to the fire (or from the stage up onto the tender). Seconds. */
export const SHOVEL = { length: 2.75 };

/** Where the shovel is: turn of the body from the way to the fire, the right hand (metres ahead of the feet and above the floor), the shaft's angle over the level, its roll, coal on it. */
export interface Toss { yaw: number; out: number; high: number; lift: number; roll: number; load: boolean }
type Key = [t: number, yaw: number, out: number, high: number, lift: number, roll: number];
const PI = Math.PI;
const CAB: Key[] = [[0, 0, 0.12, 0.66, -0.55, 0], [0.6, PI, 0.05, 0.7, -0.1, 0], [0.92, PI, 0.42, 0.58, -0.12, 0], [1.2, PI, 0.02, 0.72, 0.35, 0], [1.75, 0, -0.02, 0.62, 0.28, 0], [2.02, 0, 0.3, 0.52, -0.08, 0], [2.2, 0, 0.32, 0.55, -0.1, 2.6], [2.75, 0, 0.12, 0.66, -0.5, 0]];
const STAGE: Key[] = [[0, PI, 0.12, 0.7, -0.5, 0], [0.45, PI, 0.05, 0.72, -0.22, 0], [0.8, PI, 0.34, 0.6, -0.14, 0], [1.15, PI, 0.04, 0.78, 0.35, 0], [1.7, 0, 0.0, 0.95, 0.75, 0], [2.0, 0, 0.16, 1.22, 0.85, 0], [2.18, 0, 0.2, 1.25, 0.7, 2.4], [2.75, PI, 0.12, 0.7, -0.4, 0]];
const NOW: Toss = { yaw: 0, out: 0, high: 0, lift: 0, roll: 0, load: false };

export function shovelAt(t: number, cab: boolean): Toss {
  const keys = cab ? CAB : STAGE;
  let k = 1;
  while (k < keys.length - 1 && keys[k][0] < t) k++;
  const a = keys[k - 1], b = keys[k], u = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))), s = u * u * (3 - 2 * u), at = (i: number) => a[i] + (b[i] - a[i]) * s;
  NOW.yaw = at(1); NOW.out = at(2); NOW.high = at(3); NOW.lift = at(4); NOW.roll = at(5);
  NOW.load = t > (cab ? 0.88 : 0.76) && t < (cab ? 2.12 : 2.1);
  return NOW;
}
