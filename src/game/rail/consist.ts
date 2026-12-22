import type { Block } from '../../world/World';
import { ENDS, railAt, STOPS } from '../../world/rail/line';
import { CARS, HALF, type CarKind } from './model';
import { SPEC } from './spec.gen';

/** What the train is made of, in numbers: how it hangs together, what one can stand on and bump into, where one sits. */
export const F = SPEC.cab.floor, C = SPEC.coach_floor;
/** half the distance between the bogies (or the outer axles): by these a vehicle is laid on the line */
const BOGIE: Record<CarKind, number> = { loco: 1.1, tender: 0.52, coach: 1.65, obs: 1.65 };
/** how far behind the front beam of the engine the middle of each vehicle is, and the length of it all */
export const BEHIND: number[] = [];
let run = 0;
for (const k of CARS) { BEHIND.push(run + HALF[k]); run += 2 * HALF[k] + SPEC.gap; }
export const LENGTH = run - SPEC.gap;
/** How far the front beam may go either way without touching the buffer stops. */
export const FIRST = ENDS[0] + LENGTH + 0.3, LAST = ENDS[1] - 0.35;
export const nearestStop = (nose: number): number => STOPS.reduce((b, s, i) => (Math.abs(s.nose - nose) < Math.abs(STOPS[b].nose - nose) ? i : b), 0);

const A = { x: 0, y: 0, z: 0, dx: 0, dz: 1, grade: 0 }, B = { ...A };
/** Where a vehicle stands with the front beam at `nose`: its middle on the top of the rails, its yaw and pitch. */
export function layOn(i: number, nose: number, out: { x: number; y: number; z: number; yaw: number; pitch: number }): void {
  const s = nose - BEHIND[i], b = BOGIE[CARS[i]];
  railAt(s + b, A); railAt(s - b, B);
  const dx = A.x - B.x, dy = A.y - B.y, dz = A.z - B.z;
  out.x = (A.x + B.x) / 2; out.y = (A.y + B.y) / 2; out.z = (A.z + B.z) / 2;
  out.yaw = Math.atan2(dx, dz); out.pitch = -Math.atan2(dy, Math.hypot(dx, dz));
}

type Row = [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, cam?: 1];
const both = (r: Row): Row[] => [r, [-r[1], -r[0], r[2], r[3], r[4], r[5], r[6]]];
/** Two treads on either side below a floor that ends at `edge`. They reach further out than they are drawn: a body is 0.3 m thick, and the middle of it must be over one tread before it touches the next. */
const steps = (edge: number, z0: number, z1: number): Row[] => [...both([edge - 0.12, edge + 0.36, 0.2, 0.312, z0, z1]), ...both([edge - 0.12, edge + 0.72, -0.12, -0.008, z0, z1])];
const cab = SPEC.cab, roof = 2.62;
const LOCO: Row[] = [
  [-0.5, 0.5, 0.3, 1.95, -0.62, 2.1], ...both([0.5, 0.84, 0.3, 0.92, -0.62, 2.14]), [-0.8, 0.8, 0.05, 0.74, 2.0, 2.3],
  [-0.86, 0.86, 0.4, F, cab.z1 - 0.2, cab.z0], [-0.42, 0.42, 0.7, F, cab.z1 - 0.5, cab.z1], [-0.5, 0.5, F, 1.95, -0.88, -0.6], [-0.86, 0.86, F, roof + 0.2, -0.65, -0.6],
  ...both([0.83, 0.87, F, 1.82, -1.42, -0.62]), ...both([0.42, 0.86, F, 1.37, cab.z1 - 0.01, cab.z1 + 0.04]), ...steps(0.86, -1.95, -1.53),
  [-0.98, 0.98, roof, roof + 0.28, cab.z1 - 0.12, cab.z0 + 0.16, 1],
];
const TENDER: Row[] = [[-0.86, 0.86, 0.3, 1.46, -SPEC.tender, SPEC.tender]];
const bench = (z: number, f: 1 | -1): Row[] => [...both([0.465, 0.965, C, C + 0.45, Math.min(z, z + f * 0.43), Math.max(z, z + f * 0.43)]), ...both([0.465, 0.965, C, C + 0.98, z - 0.03, z + 0.03])];
function carriage(obs: boolean): Row[] {
  const L = SPEC.coach, za = 1.78, zb = obs ? -0.12 : -1.78, top = C + 2.04;
  const rows: Row[] = [[-1, 1, 0.4, C, -L, L], [-0.4, 0.4, C - 0.08, C, L, L + 0.15], ...both([0.94, 1.0, C, C + 0.83, zb, za]), ...both([0.45, 0.97, C, C + 0.83, za - 0.02, za + 0.02]), ...both([0.45, 0.97, C, C + 0.83, zb - 0.02, zb + 0.02]),
    ...both([0.4, 0.98, C, C + 0.97, L - 0.06, L - 0.02]), ...steps(1, L - 0.78, L - 0.18), [-1.1, 1.1, top, top + 0.22, -L - 0.06, L + 0.06, 1], ...bench(za - 0.03, -1), ...bench(zb + 0.03, 1)];
  if (obs) {
    rows.push(...both([0.95, 0.99, C, C + 1.0, -L + 0.02, zb - 0.92]), [-0.98, 0.98, C, C + 1.0, -L + 0.02, -L + 0.07], ...steps(1, zb - 0.76, zb - 0.16), ...both([0.6, 0.95, C, C + 0.45, -L + 0.2, zb - 1.0]));
  } else rows.push([-0.4, 0.4, C - 0.08, C, -L - 0.15, -L], ...both([0.4, 0.98, C, C + 0.97, -L + 0.02, -L + 0.06]), ...steps(1, -L + 0.18, -L + 0.78), ...bench(0.02, 1), ...bench(-0.02, -1));
  return rows;
}
export const BLOCKS: Record<CarKind, Block[]> = Object.fromEntries(([['loco', LOCO], ['tender', TENDER], ['coach', carriage(false)], ['obs', carriage(true)]] as [CarKind, Row[]][])
  .map(([k, rows]) => [k, rows.map(([minX, maxX, y0, y1, minZ, maxZ, cam]) => ({ minX, maxX, y0, y1, minZ, maxZ, cam: !!cam }))])) as unknown as Record<CarKind, Block[]>;

/** Seats: the middle of the seat, its height, and the way one faces. */
export interface Seat { x: number; y: number; z: number; yaw: number; tail?: boolean }
const pair = (z: number, f: 1 | -1): Seat[] => [0.715, -0.715].map((x) => ({ x, y: C + 0.455, z: z + f * 0.24, yaw: f > 0 ? 0 : Math.PI }));
export const SEATS: Partial<Record<CarKind, Seat[]>> = {
  coach: [...pair(1.75, -1), ...pair(0.02, 1), ...pair(-0.02, -1), ...pair(-1.75, 1)],
  obs: [...pair(1.75, -1), ...pair(-0.09, 1), ...[-1.45, -2.05].flatMap((z): Seat[] => [{ x: 0.76, y: C + 0.455, z, yaw: -Math.PI / 2, tail: true }, { x: -0.76, y: C + 0.455, z, yaw: Math.PI / 2, tail: true }])],
};
