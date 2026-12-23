/**
 * 镜海滩, the mirror beach on the west coast, as numbers. A wide flat of sand lies before the shore, a hand's breadth above
 * the sea. Twice a day the tide runs off it, at dawn and at sunset, and leaves a film of still water that mirrors the
 * sky; at noon and at midnight the flat is under water. World coordinates: the sea is to the west (-x), z runs along the shore.
 */
export const FLAT = { x: -505, z: 36, rx: 38, rz: 56 } as const;
/** Height of the sand on the flat, of the film of water that stays on it, and how much the high tide adds to the sea there. */
export const LEVEL = { sand: 0.215, film: 0.262, rise: 0.4 } as const;

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const step = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** How far out of the flat a point is, counted in its radii: 0 in the middle, 1 at the edge. The same sum is in the shaders (RIM_GLSL). */
export const rim = (x: number, z: number): number => {
  const a = (x - FLAT.x) / FLAT.rx, b = (z - FLAT.z) / FLAT.rz;
  return Math.pow(a * a * a * a + b * b * b * b, 0.25) + 0.05 * Math.sin(z * 0.11 + 1) + 0.035 * Math.sin(z * 0.27 + x * 0.13);
};
export const RIM_GLSL = /* glsl */ `float mirrorRim(vec2 p) {
  vec2 q = (p - vec2(${FLAT.x.toFixed(1)}, ${FLAT.z.toFixed(1)})) / vec2(${FLAT.rx.toFixed(1)}, ${FLAT.rz.toFixed(1)}); q *= q; q *= q;
  return pow(q.x + q.y, 0.25) + 0.05 * sin(p.y * 0.11 + 1.0) + 0.035 * sin(p.y * 0.27 + p.x * 0.13);
}`;

/** The tide by the hour of the day, 0 (run off) to 1 (in): off from half past two to half past nine and from half past two in the afternoon to half past nine at night. */
export function tideAt(hour: number): number {
  const h = ((hour % 12) + 12) % 12;                    // 6 is the lowest point, 0 the highest
  return 1 - step(1.3, 2.6, h) * (1 - step(9.4, 10.7, h));
}
/** The tide as everything reads it: written once a frame by Mirror.update. */
export const TIDE = { value: 0 };
/** How much higher than the open sea the water stands at (x, z). */
export const tideRise = (x: number, z: number): number => {
  if (TIDE.value <= 0 || Math.abs(x - FLAT.x) > FLAT.rx * 1.8 || Math.abs(z - FLAT.z) > FLAT.rz * 1.8) return 0;
  return LEVEL.rise * TIDE.value * (1 - step(1.05, 1.6, rim(x, z)));
};
/** The film of water left on the flat, or nothing. */
export const filmAt = (x: number, z: number): number => (TIDE.value < 0.75 && rim(x, z) < 1.12 ? LEVEL.film : -Infinity);
