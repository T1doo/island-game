/** The dartboard as numbers: what a dart scores, 301 down to nothing, and what a good player would aim at. Metres from the bull, y up. */
export const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
export const RING = { bull: 0.0065, outer: 0.016, t0: 0.099, t1: 0.107, d0: 0.162, d1: 0.17 };
export interface Hit { points: number; name: string }

export function score(x: number, y: number): Hit {
  const r = Math.hypot(x, y), n = ORDER[((Math.round(Math.atan2(x, y) / (Math.PI / 10)) % 20) + 20) % 20];
  if (r > RING.d1) return { points: 0, name: '脱靶' };
  if (r < RING.bull) return { points: 50, name: '红心' };
  if (r < RING.outer) return { points: 25, name: '外圈红心' };
  if (r > RING.t0 && r < RING.t1) return { points: n * 3, name: `三倍 ${n}` };
  if (r > RING.d0) return { points: n * 2, name: `双倍 ${n}` };
  return { points: n, name: `${n}` };
}

/** The middle of a field: `n` 1 to 20 or 25, times 1, 2 or 3. */
export function field(n: number, times: number): [number, number] {
  if (n === 25) return [0, 0];
  const a = ORDER.indexOf(n) * Math.PI / 10, r = times === 3 ? (RING.t0 + RING.t1) / 2 : times === 2 ? (RING.d0 + RING.d1) / 2 : 0.134;
  return [Math.sin(a) * r, Math.cos(a) * r];
}

/** Where to throw with this much left. */
export function aimFor(left: number): [number, number] {
  if (left <= 20) return field(left, 1);
  if (left === 50 || left === 25) return field(25, 1);
  if (left <= 40 && left % 2 === 0) return field(left / 2, 2);
  if (left <= 60 && left % 3 === 0) return field(left / 3, 3);
  if (left <= 60) return field(Math.min(20, Math.max(1, left - 32)), 1);          // leaves a double
  return field(20, 3);
}
