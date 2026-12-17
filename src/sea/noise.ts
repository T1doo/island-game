// Small deterministic noise set for the sea: the same numbers on every machine, so the sea floor, the reefs
// and everything that lives on them are in the same place for everybody.

/** Hash of two integers and a seed, 0..1. */
export function hash2(i: number, j: number, seed = 0): number {
  let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(seed | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** A random number generator seeded by a cell and a seed: returns a function giving 0..1. */
export function cellRandom(i: number, j: number, seed = 0): () => number {
  let s = (Math.imul(i | 0, 73856093) ^ Math.imul(j | 0, 19349663) ^ Math.imul(seed | 0, 83492791)) >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth value noise, -1..1. */
export function noise2(x: number, z: number, seed = 0): number {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j;
  const su = u * u * u * (u * (u * 6 - 15) + 10), sv = v * v * v * (v * (v * 6 - 15) + 10);
  const a = hash2(i, j, seed), b = hash2(i + 1, j, seed), c = hash2(i, j + 1, seed), d = hash2(i + 1, j + 1, seed);
  return (a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv) * 2 - 1;
}

/** Fractal noise, roughly -1..1. */
export function fbm(x: number, z: number, octaves: number, seed = 0): number {
  let sum = 0, amp = 0.5, norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise2(x, z, seed + o * 17);
    norm += amp; amp *= 0.5; x = x * 2.03 + 11.7; z = z * 2.03 - 5.3;
  }
  return sum / norm;
}

/** Ridged fractal noise, 0..1: sharp crests, smooth valleys. */
export function ridged(x: number, z: number, octaves: number, seed = 0): number {
  let sum = 0, amp = 0.5, norm = 0;
  for (let o = 0; o < octaves; o++) {
    const r = 1 - Math.abs(noise2(x, z, seed + o * 31));
    sum += amp * r * r;
    norm += amp; amp *= 0.5; x = x * 2.1 + 3.1; z = z * 2.1 + 7.9;
  }
  return sum / norm;
}

export interface Bump { d: number; x: number; z: number; id: number }
const _bump: Bump = { d: 0, x: 0, z: 0, id: 0 };
/**
 * Scattered points, one per cell at most (`chance` of a cell having one): returns the nearest within reach,
 * with its distance in cells, or null. The returned object is reused.
 */
export function nearestPoint(x: number, z: number, chance: number, seed = 0): Bump | null {
  const ci = Math.floor(x), cj = Math.floor(z);
  let best = 9;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const i = ci + a, j = cj + b;
    if (hash2(i, j, seed) > chance) continue;
    const px = i + 0.15 + 0.7 * hash2(i, j, seed + 1), pz = j + 0.15 + 0.7 * hash2(i, j, seed + 2);
    const d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; _bump.d = d; _bump.x = px; _bump.z = pz; _bump.id = hash2(i, j, seed + 3); }
  }
  return best < 9 ? _bump : null;
}

export const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
