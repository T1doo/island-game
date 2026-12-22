/**
 * The little railway from the fishing hamlet over the tea hill to the surf beach, as numbers only: where the track runs,
 * how high it lies, where it stops. Ground, track, stations and train are all laid out from here.
 *
 * `s` is the distance in metres from the buffer at the hamlet. "Right" is the right hand of somebody riding away from it.
 */

/** Corners of the line and the radius that rounds each. */
const CORNERS: readonly [number, number, number][] = [
  [231, 257.6, 0], [271, 257.6, 70], [322, 268.4, 60], [357, 262, 48], [386, 231, 46], [391.5, 198.5, 80], [402.6, 165.5, 36], [432, 147, 44], [446.5, 121, 60], [454.5, 101, 40], [470, 86, 40], [505, 80.5, 0],
];
/** Height of the top of the rails at some distances; between them it climbs evenly, and the bends are smoothed over `EASE` metres. */
const GRADES: readonly [number, number][] = [[0, 2.4], [31, 2.4], [78, 5.6], [104, 5.8], [205, 9.3], [235, 9.3], [290, 6.7], [346, 3.45], [380, 3.45]];
const EASE = 5, STEP = 0.5;

/** Between the inner edges of the rails; how far the ballast, the ground and the top of a platform lie from the top of the rail. */
export const GAUGE = 0.75, BALLAST = 0.15, GROUND = 0.35, PLATFORM = 0.36;
/** The nearest a platform comes to the middle of the track. */
export const EDGE = 1.12;

export interface Spot { x: number; y: number; z: number; /** where the line is heading */ dx: number; dz: number; /** rise per metre */ grade: number }

const xs: number[] = [], zs: number[] = [], ys: number[] = [];
(() => {
  const fine: [number, number][] = [], unit = (a: readonly number[], b: readonly number[]): [number, number] => { const x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z); return [x / l, z / l]; };
  fine.push([CORNERS[0][0], CORNERS[0][1]]);
  for (let k = 1; k < CORNERS.length - 1; k++) {
    const b = CORNERS[k], r = b[2], u = unit(CORNERS[k - 1], b), v = unit(b, CORNERS[k + 1]), turn = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]);
    const t = r * Math.tan(Math.abs(turn) / 2), side = Math.sign(turn), cx = b[0] - u[0] * t - u[1] * side * r, cz = b[1] - u[1] * t + u[0] * side * r;
    const n = Math.max(2, Math.ceil(Math.abs(turn) * r / 0.25)), ox = u[1] * side * r, oz = -u[0] * side * r;
    for (let i = 0; i <= n; i++) { const a = turn * i / n, c = Math.cos(a), s = Math.sin(a); fine.push([cx + ox * c - oz * s, cz + ox * s + oz * c]); }
  }
  fine.push([CORNERS[CORNERS.length - 1][0], CORNERS[CORNERS.length - 1][1]]);
  let walked = 0, next = 0;
  for (let i = 1; i < fine.length; i++) {
    const [ax, az] = fine[i - 1], [bx, bz] = fine[i], l = Math.hypot(bx - ax, bz - az);
    while (next <= walked + l) { const t = (next - walked) / (l || 1); xs.push(ax + (bx - ax) * t); zs.push(az + (bz - az) * t); next += STEP; }
    walked += l;
  }
  const rough = xs.map((_, i) => { const s = i * STEP; let k = 1; while (k < GRADES.length - 1 && GRADES[k][0] < s) k++; const [a, p] = GRADES[k - 1], [b, q] = GRADES[k]; return p + (q - p) * Math.min(1, (s - a) / (b - a)); });
  for (let i = 0; i < rough.length; i++) {
    let sum = 0, all = 0;
    for (let k = -24; k <= 24; k++) { const w = Math.exp(-((k * STEP / EASE) ** 2) / 2); sum += w * rough[Math.min(rough.length - 1, Math.max(0, i + k))]; all += w; }
    ys.push(sum / all);
  }
})();

export const LENGTH = (xs.length - 1) * STEP;

/** The track at `s` metres; beyond its ends it runs straight on. */
export function railAt(s: number, out: Spot = { x: 0, y: 0, z: 0, dx: 1, dz: 0, grade: 0 }): Spot {
  const f = Math.min(xs.length - 1.001, Math.max(0, s / STEP)), i = f | 0, t = s / STEP - i;
  const at = (a: number[], k: number) => a[Math.min(a.length - 1, Math.max(0, k))];
  // the heading turns evenly from one point to the next
  const px = at(xs, i + 1) - at(xs, i - 1), pz = at(zs, i + 1) - at(zs, i - 1), qx = at(xs, i + 2) - at(xs, i), qz = at(zs, i + 2) - at(zs, i), lp = Math.hypot(px, pz) || 1, lq = Math.hypot(qx, qz) || 1, k = Math.min(1, Math.max(0, t));
  let dx = px / lp + (qx / lq - px / lp) * k, dz = pz / lp + (qz / lq - pz / lp) * k; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  out.x = xs[i] + (xs[i + 1] - xs[i]) * t; out.z = zs[i] + (zs[i + 1] - zs[i]) * t; out.y = ys[i] + (ys[i + 1] - ys[i]) * k;
  out.dx = dx; out.dz = dz; out.grade = (ys[i + 1] - ys[i]) / STEP;
  return out;
}

/** A point beside the track: `l` metres to the right of its middle and `up` over the rails. */
export function beside(s: number, l: number, up = 0): [number, number, number] { const p = railAt(s, _spot); return [p.x - p.dz * l, p.y + up, p.z + p.dx * l]; }
const _spot: Spot = { x: 0, y: 0, z: 0, dx: 1, dz: 0, grade: 0 };

/** The nearest place on the line: how far along, and how far to the right of it (negative: left). Null when further than `reach`. */
export function railNear(x: number, z: number, reach = 12): { s: number; off: number } | null {
  if (x < 231 - reach || x > 505 + reach || z < 80 - reach || z > 268 + reach) return null;
  let best = reach * reach, at = -1;
  for (let i = 0; i < xs.length; i++) { const d = (xs[i] - x) ** 2 + (zs[i] - z) ** 2; if (d < best) { best = d; at = i; } }
  if (at < 0) return null;
  const p = railAt(at * STEP, _spot), along = (x - p.x) * p.dx + (z - p.z) * p.dz;
  return { s: at * STEP + along, off: -(x - p.x) * p.dz + (z - p.z) * p.dx };
}

export type StopId = 'hamlet' | 'tea' | 'surf';
/** A station: the stretch of its platform, on which side of the track it lies (1 right, -1 left), how far out it reaches, and where the front of the engine comes to rest. */
export interface Stop { id: StopId; name: string; from: number; to: number; side: 1 | -1; out: number; nose: number }
export const STOPS: readonly Stop[] = [
  { id: 'hamlet', name: '渔村', from: 2.5, to: 19.5, side: 1, out: 4.1, nose: 26.6 },
  { id: 'tea', name: '茶山', from: 206, to: 222, side: -1, out: 3.6, nose: 225.6 },
  { id: 'surf', name: '长浪滩', from: 352.5, to: 369.5, side: -1, out: 4.1, nose: 372.6 },
];

/** Where one comes up onto a platform from behind: metres from its middle in the direction of the line, half the width of the opening. */
export const GATES: Record<StopId, [number, number]> = { hamlet: [-2.75, 1], tea: [6.6, 1], surf: [3.55, 0.95] };
/** Beside the engine at the hamlet: the water tank on the right, the coal stage on the left (distance along the line, metres from its middle). */
export const TANK = { s: 20.85, off: 3.05 }, COAL = { s: 20.7, off: -2.5 };

/** The timber trestle, and the two piers that stand on either bank of the river. */
export const TRESTLE = { from: 58, to: 135, piers: [80.6, 92] as readonly [number, number], /** no bent stands between these two: the path along the river goes through under the rails */ gate: [71.4, 80.6] as readonly [number, number] };
/** The rails end here, at a buffer on either end. */
export const ENDS: readonly [number, number] = [0.9, 374.2];
