/**
 * The cable car from the palms north of 长浪滩 up to the green shelf below the watchtower, as numbers only: where the line runs,
 * how high the ropes hang, where stations and towers stand. Ground, buildings, ropes and cabins are all laid out from here.
 *
 * `s` is the distance in metres from the middle of the upper dock, seen from above; the line is dead straight. Two cabins hang on two
 * ropes beside each other and hold each other's weight: when one is at the top the other is at the bottom.
 */
export const TOP_AT = { x: 171, z: -190 }, LOW_AT = { x: 398, z: -106 };
export const LENGTH = Math.hypot(LOW_AT.x - TOP_AT.x, LOW_AT.z - TOP_AT.z);
const UX = (LOW_AT.x - TOP_AT.x) / LENGTH, UZ = (LOW_AT.z - TOP_AT.z) / LENGTH;

/** Half the distance between the two ropes; height of the rope over a cabin's floor. The models repeat both (tools/blender/scenery_cable.py). */
export const APART = 2.4, HANG = 4.6;
/** Floors of the stations, and the ground round them. */
export const FLOOR = { top: 103.05, low: 7.35 } as const, GROUND = { top: 102.35, low: 6.65 } as const;
/** The towers: where, and how high the rope lies on them. */
export const TOWERS: readonly { id: 'A' | 'B' | 'C'; s: number; y: number }[] = [{ id: 'A', s: 30, y: 104.7 }, { id: 'B', s: 112, y: 52 }, { id: 'C', s: 178, y: 35.6 }];

/** Where the rope lies on something: along the docks it runs level. */
const HOLDS: readonly (readonly [number, number])[] = [[-8, FLOOR.top + HANG], [4.4, FLOOR.top + HANG], ...TOWERS.map((t) => [t.s, t.y] as const), [LENGTH - 4.4, FLOOR.low + HANG], [LENGTH + 8, FLOOR.low + HANG]];
const rough = (s: number): number => {
  let k = 1;
  while (k < HOLDS.length - 1 && HOLDS[k][0] < s) k++;
  const [a, p] = HOLDS[k - 1], [b, q] = HOLDS[k], t = Math.min(1, Math.max(0, (s - a) / (b - a)));
  return p + (q - p) * t - (b - a > 20 ? (b - a) * 0.014 * 4 * t * (1 - t) : 0);
};
const STEP = 0.5, FROM = -8, ys: number[] = [];
for (let s = FROM; s <= LENGTH + 8 + STEP; s += STEP) {
  let sum = 0, all = 0;
  // over a saddle the rope bends, it does not break
  for (let k = -8; k <= 8; k++) { const w = Math.exp(-((k * 0.45 / 1.5) ** 2) / 2); sum += w * rough(s + k * 0.45); all += w; }
  ys.push(sum / all);
}
/** Height of the ropes at `s`. */
export function ropeAt(s: number): number {
  const i = Math.min(ys.length - 2, Math.max(0, (s - FROM) / STEP)), k = Math.floor(i);
  return ys[k] + (ys[k + 1] - ys[k]) * (i - k);
}
/** A point beside the line, `off` metres to the right of somebody riding down. */
export const beside = (s: number, off = 0): [number, number] => [TOP_AT.x + UX * s - UZ * off, TOP_AT.z + UZ * s + UX * off];
/** The way somebody riding down looks. */
export const DOWN = Math.atan2(UX, UZ);

/** The space of a station's model: y = 0 is its floor, +z looks out along the line, x = 0 lies between the two docks. */
export interface Frame { id: StationId; x: number; y: number; z: number; yaw: number; at(x: number, y: number, z: number): [number, number, number] }
export type StationId = 'top' | 'low';
const frame = (id: StationId): Frame => {
  const o = id === 'top' ? TOP_AT : LOW_AT, yaw = id === 'top' ? DOWN : DOWN + Math.PI, c = Math.cos(yaw), n = Math.sin(yaw), y = FLOOR[id];
  return { id, x: o.x, y, z: o.z, yaw, at: (x, h, z) => [o.x + x * c + z * n, y + h, o.z - x * n + z * c] };
};
export const STATIONS: Record<StationId, Frame> = { top: frame('top'), low: frame('low') };
export const NAMES: Record<StationId, string> = { top: '揽云站', low: '听涛站' };
/** The plinth of a station: half its width, how far it reaches back and forward from the middle of the docks; the docks themselves. */
export const PLINTH = { half: 4.3, back: -7.6, front: 2.6 } as const;
/** The way from each station to the path that passes it. */
export const WAYS_THERE: Record<StationId, readonly (readonly [number, number])[]> = {
  top: [[138.4, -183.4], [143, -180.4], [148.5, -177.6], [154, -177], [158.4, -179.6], [160.2, -184], [160.6, -188.6], [161.2, -192.3], [163.1, -192.95]],
  low: [[442.5, -108.8], [436, -107.2], [428, -105.8], [420, -104.4], [412, -102.4], [406.2, -102.95]],
};
