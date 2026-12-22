import { SLIDE, SLIDE_BORE, SLIDE_TOP, slidePoint } from './Lake';

/** The line of a water slide: a half pipe one rides down (game/play/WaterSlide.ts), with a skin of water on it (Waterworks.ts). */
export interface SlideLine {
  /** lowest line of the half pipe, top to bottom, in the world */
  points: readonly (readonly [number, number, number])[];
  /** radius of the pipe */
  bore: number;
  /** where one gets on: x, z, height of the floor there, and from how far away */
  gate: readonly [number, number, number, number];
  /** a point of the smooth line; `s` counts the points */
  at: (s: number, out: { x: number; y: number; z: number }) => void;
  /** thrown clear of the end instead of slipping in: metres per second upwards (default 1.6) */
  toss?: number;
}

/** A smooth curve through `points`. */
export function slideLine(points: SlideLine['points'], bore: number, gate: SlideLine['gate']): SlideLine {
  const n = points.length;
  return {
    points, bore, gate,
    at(s, out) {
      const i = Math.max(0, Math.min(n - 2, Math.floor(s))), t = s - i;
      const a = points[Math.max(0, i - 1)], b = points[i], c = points[i + 1], d = points[Math.min(n - 1, i + 2)];
      const f = (k: 0 | 1 | 2) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
      out.x = f(0); out.y = f(1); out.z = f(2);
    },
  };
}

/** The bamboo slide into the forest lake. */
export const LAKE_SLIDE: SlideLine = { points: SLIDE, bore: SLIDE_BORE, gate: [SLIDE_TOP[0] + 0.9, SLIDE_TOP[1], SLIDE_TOP[3], 2], at: slidePoint };
