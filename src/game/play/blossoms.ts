import * as THREE from 'three';
import { Builder, mixRgb, rgb, type RGB, type V3 } from '../../sea/geo';

// The two flowers that can be picked from the driftwood gate in the bay, and a petal that comes off. They open towards +Y; the
// origin is where the flower sits on its stem. Metres.

const TAU = Math.PI * 2;
const { smoothstep } = THREE.MathUtils;
const WHITE: RGB = rgb(0xfffaf0), GOLD: RGB = rgb(0xf6a81a), BLUSH: RGB = rgb(0xf3c6c4), LEAF: RGB = rgb(0x4d8a35), DEEP: RGB = rgb(0x2c5a26);
const MAGENTA: RGB = rgb(0xe0218a), WINE: RGB = rgb(0x9c1465), CREAM: RGB = rgb(0xfdf0c4);

/** A petal has two sides: the surface twice, a hair apart. `at(u, v)`: u along it, v across from -1 to 1. */
function petal(b: Builder, at: (u: number, v: number) => V3, color: (u: number, v: number, under: boolean) => RGB, rows = 12, places = 9): void {
  for (const under of [false, true]) {
    b.sheet(rows, places, (j, i) => {
      const u = j / (rows - 1), v = i / (places - 1) * 2 - 1, p = at(u, v);
      return b.vert([p[0], p[1] - (under ? 0.0005 : 0), p[2]], color(u, v, under));
    }, under);
  }
}

/** Frangipani: five thick white petals laid over each other like the blades of a windmill, yellow in the middle. */
function frangipani(): THREE.BufferGeometry {
  const b = new Builder();
  b.tube([[0.004, -0.095, 0.002], [0.001, -0.05, 0], [0, -0.012, 0], [0, 0.014, 0]], (t) => 0.0021 + 0.0015 * t, 9, (t) => mixRgb(LEAF, CREAM, smoothstep(t, 0.6, 1)));
  for (let k = 0; k < 5; k++) {
    const a = k / 5 * TAU, turn = 0.12 * Math.sin(k * 2.3);
    petal(b, (u, v) => {
      const wide = 0.0172 * Math.sin(Math.PI * (0.13 + 0.83 * u) ** 1.12) ** 0.62, r = 0.002 + 0.041 * u - 0.004 * v * v * u;
      // the petals curve to one side as they go out; one edge lies over the next petal and rolls back
      const about = a + 0.42 * u + turn * u, x = r, y = v * wide;
      const up = 0.013 + 0.0135 * Math.sin(u * 2.1) - 0.007 * u * u * u + 0.0042 * v * (1 - 0.45 * u) - 0.0045 * smoothstep(v, 0.5, 1) * u - 0.0022 * (1 - v * v) * u;
      return [Math.cos(about) * x - Math.sin(about) * y, up, Math.sin(about) * x + Math.cos(about) * y];
    }, (u, v, under) => {
      const c = mixRgb(GOLD, WHITE, smoothstep(u + 0.06 * Math.cos(v * 5), 0.14, 0.56));
      return under ? mixRgb(c, BLUSH, 0.75 * smoothstep(v, -0.1, 0.8)) : mixRgb(c, BLUSH, 0.3 * smoothstep(v, 0.72, 1));
    });
  }
  return b.build();
}

/** Bougainvillea: a sprig of three, each of three papery bracts round tiny cream flowers, with two leaves. */
function bougainvillea(): THREE.BufferGeometry {
  const b = new Builder();
  b.tube([[-0.004, -0.095, 0.003], [0.002, -0.05, 0.001], [0.001, 0, 0.001], [0, 0.012, 0]], () => 0.0017, 7, () => DEEP);
  for (let n = 0; n < 4; n++) {
    const from = b.count, out = n < 3, a = n / 3 * TAU + 0.4;
    for (let k = 0; k < 3; k++) {
      const c = k / 3 * TAU + n * 0.7, tone = 0.86 + 0.14 * Math.sin(n * 3.1 + k * 1.9);
      petal(b, (u, v) => {
        const wide = 0.0128 * Math.sin(Math.PI * Math.min(1, 0.1 + 0.9 * u) ** 0.86) ** 0.8, r = 0.0015 + 0.0245 * u, s = v * wide;
        const up = 0.006 + 0.0165 * u ** 0.75 - 0.0075 * u * u + 0.0042 * v * v * Math.sin(u * 3) + 0.0011 * Math.sin(u * 13 + k * 2 + v * 4);
        return [Math.cos(c) * r - Math.sin(c) * s, up, Math.sin(c) * r + Math.cos(c) * s];
      }, (u, v, under) => {
        const vein = Math.exp(-((v * 7) ** 2)) * 0.4 + 0.16 * Math.max(0, Math.cos((Math.abs(v) - u * 0.9) * 26)) ** 6;
        const m = mixRgb(mixRgb(MAGENTA, WINE, vein + (under ? 0.12 : 0)), LEAF, 0.35 * smoothstep(u, 0.16, 0));
        return [m[0] * tone, m[1] * tone, m[2] * tone];
      }, 9, 7);
      b.tube([[Math.cos(c) * 0.002, 0.004, Math.sin(c) * 0.002], [Math.cos(c) * 0.004, 0.013, Math.sin(c) * 0.004], [Math.cos(c) * 0.0052, 0.0175, Math.sin(c) * 0.0052]], (t) => 0.0011 + 0.0014 * smoothstep(t, 0.75, 1), 7, (t) => mixRgb(MAGENTA, CREAM, smoothstep(t, 0.4, 0.85)));
    }
    b.transform(from, out ? { x: Math.cos(a) * 0.016, y: 0.006, z: Math.sin(a) * 0.016, tiltX: Math.sin(a) * 0.62, tiltZ: -Math.cos(a) * 0.62, scale: 0.95 } : { y: 0.013, scale: 0.9 });
  }
  for (const a of [1.5, 4.4]) petal(b, (u, v) => {
    const s = v * 0.0125 * Math.sin(Math.PI * (0.06 + 0.94 * u) ** 0.8), r = 0.006 + 0.04 * u;
    return [Math.cos(a) * r - Math.sin(a) * s, 0.002 + 0.006 * u - 0.012 * u * u + 0.004 * Math.abs(v), Math.sin(a) * r + Math.cos(a) * s];
  }, (u, v) => mixRgb(LEAF, DEEP, 0.55 * Math.exp(-((v * 8) ** 2)) + 0.25 * (1 - u)), 8, 5);
  return b.build();
}

/** One loose petal, white, to be given its colour. */
function loose(): THREE.BufferGeometry {
  const b = new Builder();
  petal(b, (u, v) => [v * 0.011 * Math.sin(Math.PI * (0.1 + 0.88 * u)), 0.006 * Math.sin(u * 2.6) + 0.003 * v * v, (u - 0.5) * 0.034], () => WHITE, 7, 5);
  return b.build();
}

export const BLOSSOMS: Record<string, () => THREE.BufferGeometry> = { earFrangipani: frangipani, earBougainvillea: bougainvillea, loosePetal: loose };
