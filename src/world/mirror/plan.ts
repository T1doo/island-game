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

/**
 * What is built here is laid out in axes of its own: `u` south along the shore, `w` out to the sea, metres from MID. The
 * models of tools/blender/wood_mirror.py are built in the same axes, x = u and z = w: change both.
 */
export const MID = { x: -455, z: 44 } as const;
/** The way a model that looks along +w is turned: to the west, into the sunset. */
export const YAW = -Math.PI / 2;
export const out = (u: number, w: number): [number, number] => [MID.x - w, MID.z + u];

/** The boards: half width; level at y0 from w0 to wa, down to y1 at wb, level to wc, then the stage to wd, `stage` half its width, with a broad step (height, depth) round it. */
export const WALK = { half: 0.85, y0: 1.5, y1: 0.64, w0: -6, wa: 0, wb: 12, wc: 31, wd: 35.6, stage: 2.3, step: 0.42, deep: 0.42 } as const;
/** From the boards to the hut: from u to u, at w, half its width. */
export const ARM = { u0: 0.85, u1: 4.75, w: -0.5, half: 0.65 } as const;
/** 赶海小棚: its middle, the sand it stands on, its floor over that, half its length and depth. */
export const HUT = { u: 8, w: -0.5, ground: 1.25, floor: 0.35, hx: 3, hz: 2.1 } as const;
export const FLOOR = HUT.ground + HUT.floor;
/** In the hut's own space (x, z, height over the floor): the bucket on its rack, the hearth, the table, the bench behind it. */
export const RACK = { x: -2.47, z: -0.58, y: 0.452 } as const, STOVE = { x: 2.2, z: -1.18, y: 0.575 } as const, TABLE = { x: -0.1, z: 0.98, y: 0.755 } as const, BENCH = { z: 0.34, y: 0.44, x: [-0.95, -0.1, 0.75] } as const;
/** The tide clock: where it stands, and the middle of its dial over the sand. */
export const CLOCK = { u: -2.1, w: -0.6, y: 2.3, face: 0.14 } as const;
/** The bench on the stage, which looks at the sea. */
export const VIEW = { w: 32.25, y: 1.08 } as const;
/** The swing that stands in the water, and what is left of the old pier. */
export const SWING = { u: 13, w: 30 } as const, PIER = { u: -15, w: 22 } as const;
/** The path from 花海环线 through the palms to the arch. */
export const PATH: readonly (readonly [number, number])[] = [[-335, 31], [-337.5, 31.2], [-346, 32], [-357, 34.5], [-369, 36.5], [-382, 37], [-394, 33.5], [-405, 28], [-416, 25], [-427.5, 27.6], [-433.4, 31.2], [-438.1, 33], [-442.4, 35.4], [-444.8, 39.6], [-446.6, 43], [-449, 44]];
