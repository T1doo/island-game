import type * as THREE from 'three';
import { Builder, mixRgb, rgb, type RGB } from './geo';
import { hash2, noise2 } from './noise';
import { paintSkin } from './skins';

// A common dolphin, two metres and a third. Like the whale it lies along -Z with the tip of the beak at z = 0, so that
// `-z` is the distance behind the beak: the vertex shader bends the body by that number (see Dolphins.ts).
// `aSway.x` is how far out on a flipper a vertex sits, `aSway.y` which one (1 or -1).

export const DOLPHIN = { length: 2.36, /** it turns about this place */ middle: 1.02, blowhole: 0.49, fluke: 2.12 };

const TAU = Math.PI * 2, W: RGB = [1, 1, 1];
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const sm = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Half width, height of the back and of the belly at points behind the beak. The beak sits low, the forehead rises steeply over it. */
const SHAPE: [s: number, wide: number, back: number, belly: number][] = [
  [0, 0.008, -0.046, -0.058], [0.012, 0.022, -0.032, -0.07], [0.05, 0.03, -0.024, -0.079], [0.14, 0.036, -0.016, -0.087], [0.235, 0.049, -0.004, -0.099], [0.275, 0.066, 0.022, -0.108], [0.32, 0.09, 0.066, -0.12],
  [0.39, 0.12, 0.108, -0.138], [0.5, 0.15, 0.143, -0.165], [0.68, 0.182, 0.178, -0.198], [0.9, 0.202, 0.205, -0.222], [1.12, 0.203, 0.21, -0.222], [1.35, 0.176, 0.186, -0.192], [1.58, 0.128, 0.147, -0.147],
  [1.8, 0.078, 0.107, -0.102], [1.98, 0.044, 0.074, -0.068], [2.12, 0.025, 0.043, -0.041], [2.21, 0.016, 0.016, -0.016], [2.235, 0.004, 0.004, -0.004],
];
/** Smooth through the points of SHAPE; `k` picks the column. */
function shape(s: number, k: 1 | 2 | 3): number {
  let i = 0;
  while (i < SHAPE.length - 2 && s > SHAPE[i + 1][0]) i++;
  const p = (n: number) => SHAPE[Math.min(SHAPE.length - 1, Math.max(0, n))], a = p(i), b = p(i + 1), h = b[0] - a[0], u = clamp01((s - a[0]) / h);
  const slope = (n: number) => { const q = p(n - 1), r = p(n + 1); return (r[k] - q[k]) / (r[0] - q[0] || 1); };
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * h * slope(i) + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * h * slope(i + 1);
}
/** How high the line of the mouth runs (-1 belly … 1 back): straight along the beak, with the little smile at its end. */
const mouth = (s: number) => -0.02 - 0.3 * sm(0.2, 0.3, s) + 0.2 * sm(0.3, 0.37, s);
const EYE = { s: 0.425, v: -0.2 };

/** A point of the skin of the body at angle `a`; `v` runs from the belly (-1) to the back (1). */
function hide(s: number, a: number): { x: number; y: number; v: number } {
  const c = Math.cos(a), v = -Math.sin(a), top = shape(s, 2), low = shape(s, 3), mid = (top + low) / 2, half = Math.max(0.003, (top - low) / 2);
  const stock = sm(1.5, 1.95, s);                                    // the tail stock is a blade on edge
  let x = Math.sign(c) * Math.pow(Math.abs(c), 1 + 0.35 * stock) * Math.max(0.003, shape(s, 1));
  // the crease of the mouth, and the one where the beak meets the forehead
  if (s < 0.4) x *= 1 - 0.13 * Math.exp(-Math.pow((v - mouth(s)) / 0.09, 2)) * sm(0.005, 0.04, s) * (1 - sm(0.34, 0.39, s));
  return { x, y: mid + v * half, v };
}

/** Half the span of the flukes; leading and trailing edge behind the beak, u = 0 middle … 1 tip. */
const SPAN = 0.29;
const lead = (u: number) => 2.08 + 0.17 * Math.pow(u, 1.15) + 0.06 * Math.pow(u, 5);
const trail = (u: number) => 2.268 + 0.05 * Math.pow(clamp01(u / 0.3), 0.8) - 0.02 * u + 0.02 * u * u * u - 0.04 * Math.exp(-u * 18);

export function dolphin(): THREE.BufferGeometry {
  const b = new Builder(), R = 62, S = 36;
  const strip = (part: number, u: number, k: number): [number, number] => [(part + 0.03 + 0.94 * clamp01(u)) / 4, 0.775 + 0.21 * clamp01(k)];
  const wing = (q: number) => Math.pow(Math.sin(Math.PI * Math.pow(q * 0.985 + 0.0075, 0.6)), 0.8);          // round in front, thin behind
  // ---- the body, with more rings along beak and head
  b.sheet(R + 1, S + 1, (j, i) => {
    const s = 2.235 * Math.pow(j / R, 1.45), h = hide(s, (i / S) * TAU);
    return b.skinned([h.x, h.y, -s], W, s / DOLPHIN.length, 0.35 + 0.33 * h.v);
  }, false, true);
  // ---- the eyes, just above the corners of the smile
  for (const s of [-1, 1]) {
    const e = hide(EYE.s, s > 0 ? Math.asin(-EYE.v) : Math.PI - Math.asin(-EYE.v));
    b.blob([e.x - s * 0.007, e.y, -EYE.s], [0.013, 0.015, 0.02], 12, (d) => (s * d[0] > 0.2 ? [0.02, 0.014, 0.012] : rgb(0x23282e)));
    b.blob([e.x + s * 0.0045, e.y + 0.005, -EYE.s + 0.005], [0.0028, 0.0035, 0.0035], 6, () => [1.3, 1.3, 1.3]);
  }
  // ---- the blowhole: one crescent on top of the head
  b.tube([-0.034, -0.02, 0, 0.02, 0.034].map((x) => [x, shape(DOLPHIN.blowhole, 2) + 0.0005 - x * x * 2.2, -DOLPHIN.blowhole - 4.5 * x * x]), (t) => [0.0065 * Math.sin(Math.PI * (0.1 + 0.8 * t)), 0.0035], 6, () => [0.008, 0.008, 0.01]);
  // ---- the fin on the back, a sickle
  for (const side of [1, -1]) b.sheet(13, 13, (j, i) => {
    const k = j / 12, q = i / 12, front = 0.97 + 0.3 * Math.pow(k, 0.82) + 0.05 * k * k * k, back = 1.335 - 0.075 * Math.sin(Math.PI * Math.min(1, k * 1.05)) + 0.055 * k * k, s = front + (Math.max(front + 0.004, back) - front) * q;
    return b.skinned([side * 0.021 * wing(q) * (1 - 0.72 * k) , shape(1.1 + 0.4 * (s - 1.1), 2) - 0.016 + 0.245 * k - 0.035 * (s - 1.1) * (1 - k), -s], W, ...strip(3, k, q));
  }, side < 0);
  // ---- the flippers: broad at the root, curved back to a point
  for (const side of [1, -1]) for (const face of [1, -1]) b.sheet(15, 10, (j, i) => {
    const u = j / 14, q = i / 9, z0 = 0.6 + 0.19 * Math.pow(u, 1.3) + 0.035 * Math.pow(u, 4), wide = 0.135 * Math.pow(Math.max(0, 1 - Math.pow(u, 2.3)), 0.75) * (1 - 0.22 * u) + 0.004;
    const x = 0.135 + 0.275 * u * (1 - 0.12 * u), y = -0.118 - 0.15 * u + 0.018 * u * u + face * 0.017 * (1 - 0.7 * u) * wing(q);
    return b.skinned([side * x, y, -(z0 + q * wide)], W, ...strip(2, u, q), u, side);
  }, side * face > 0);
  // ---- the flukes
  for (const face of [1, -1]) b.sheet(2 * 16 + 1, 10, (j, i) => {
    const t = j / 16 - 1, u = Math.abs(t), q = i / 9, a = lead(u), z = a + (Math.max(a + 0.003, trail(u)) - a) * q;
    return b.skinned([t * SPAN, face * (0.02 * Math.exp(-u * 4) + 0.009 * (1 - u)) * wing(q), -z], W, ...strip(face > 0 ? 0 : 1, 0.5 + t * 0.5, q));
  }, face > 0);
  return b.build();
}

/** A dark cape that dips to a point under the fin, a sand-coloured patch in front of it and a grey one behind, crossed like an hourglass; white below. */
export function dolphinSkin(): THREE.DataTexture {
  const cape = rgb(0x1f262e), sand = rgb(0xcdb98c, 1.02), ash = rgb(0x8f9ca6, 1.02), white: RGB = [0.96, 0.97, 0.96], ink = rgb(0x10151a);
  const cloud = (x: number, y: number, k: number) => noise2(x, y, k) * 0.62 + noise2(x * 2.7, y * 2.7, k + 1) * 0.38;
  return paintSkin(512, 256, (u, v) => {
    if (v < 0.72) {
      const s = u * DOLPHIN.length, w = clamp01((v - 0.02) / 0.66) * 2 - 1, n = cloud(s * 5, w * 2.4, 5) - 0.5;
      // the lower edge of the cape: high on the head, down to its point below the fin, up again to the tail
      const dip = 1 - Math.abs(s - 1.17) / (s < 1.17 ? 0.62 : 0.52), edge = 0.42 - 0.6 * Math.pow(clamp01(dip), 1.25) + 0.05 * n - 0.3 * (1 - sm(0.26, 0.42, s)) + 0.12 * sm(1.7, 2.0, s);
      const belly = -0.46 + 0.1 * sm(0.5, 1, s) - 0.12 * sm(1.1, 1.5, s) + 0.08 * n - 0.25 * sm(1.75, 2.05, s);
      const front = 1 - sm(1.1, 1.25, s + 0.18 * w + 0.05 * n);
      let c = mixRgb(mixRgb(ash, rgb(0x6d7a85), 0.5 * clamp01(0.4 + w)), sand, front * sm(0.3, 0.46, s));
      c = mixRgb(c, white, 0.94 * (1 - sm(belly - 0.05, belly + 0.09, w)));
      c = mixRgb(c, mixRgb(cape, rgb(0x343e48), clamp01(0.35 + n)), sm(edge - 0.035, edge + 0.035, w));
      c = mixRgb(c, rgb(0x5d6a75), 0.75 * sm(1.78, 2.06, s) * sm(-0.75, -0.2, w));                     // the tail stock goes grey all round
      // from the corner of the mouth to the flipper runs a dark band, from the eye to the beak a fine one
      const band = -0.44 - 0.12 * sm(0.35, 0.62, s);
      c = mixRgb(c, rgb(0x39434d), 0.85 * (1 - sm(0.05, 0.12, Math.abs(w - band))) * sm(0.3, 0.38, s) * (1 - sm(0.6, 0.72, s)));
      const toEye = -0.2 + 0.1 * (1 - sm(0.27, 0.4, s));
      c = mixRgb(c, ink, 0.8 * (1 - sm(0.025, 0.07, Math.abs(w - toEye))) * sm(0.25, 0.29, s) * (1 - sm(0.41, 0.44, s)));
      const ex = (s - EYE.s) / 0.036, ey = (w - EYE.v) / 0.17; c = mixRgb(c, ink, 0.92 * (1 - sm(0.55, 1, Math.hypot(ex, ey))));
      // the beak: dark above and at the tip, pale along the jaw, the line of the mouth
      if (s < 0.37) {
        const on = 1 - sm(0.25, 0.3, s), m = mouth(s);
        c = mixRgb(c, mixRgb(mixRgb(ash, white, 0.35), cape, clamp01(sm(m - 0.02, m + 0.12, w) + (1 - sm(0.03, 0.09, s)) * 0.8 + 0.5 * (1 - sm(-0.95, -0.6, w)))), on);
        c = mixRgb(c, ink, 0.95 * (1 - sm(0.03, 0.085, Math.abs(w - m))) * sm(0.004, 0.02, s) * (1 - sm(0.35, 0.37, s)));
      }
      // faint rake marks of other dolphins' teeth
      const i = Math.floor(s * 5), q = hash2(i, 3, 40);
      if (q > 0.45) { const y = (w - (hash2(i, 5, 41) * 0.9 - 0.2)) * 9 + (s * 5 - i - 0.5) * 2.2; if (Math.abs(y) < 1.6) c = mixRgb(c, rgb(0xaab4bb), 0.13 * hash2(i, Math.floor(y * 1.91 + 0.5), 42) * Math.pow(Math.abs(Math.cos(y * 6)), 14) * sm(0.5, 0.3, Math.abs(s * 5 - i - 0.5))); }
      return c;
    }
    const part = Math.min(3, Math.floor(u * 4)), t = clamp01((u * 4 - part - 0.03) / 0.94), k = clamp01((v - 0.775) / 0.21), n = cloud(t * 6 + part * 9, k * 2, 30 + part) - 0.5;
    if (part === 3) return mixRgb(mixRgb(cape, rgb(0x343e48), clamp01(0.4 + n)), rgb(0x8a949b), 0.55 * sm(0.62, 0.3, Math.hypot((t - 0.42) * 2, (k - 0.55) * 1.7) + 0.4 * n));      // a pale thumbprint on the fin
    const under = part === 1 ? 0.45 * (1 - sm(0.4, 0.9, Math.abs(t * 2 - 1))) : 0;
    return mixRgb(mixRgb(cape, rgb(0x3b4650), clamp01(0.45 + n)), rgb(0x9aa5ad), under + 0.2 * sm(0.93, 1, k));
  });
}
