import type * as THREE from 'three';
import { Builder, mixRgb, rgb, type RGB } from './geo';
import { hash2, noise2 } from './noise';
import { paintSkin } from './skins';

// A humpback whale, fifteen metres long. The tip of the nose is at z = 0 and the body runs back along -Z, so that
// `-z` is the distance behind the nose: the vertex shader lays the body along a curve by that number (see Whale.ts).
// `aSway.x` is how far out on a flipper a vertex sits, `aSway.y` which one (1 or -1).

export const WHALE = { length: 15, /** where the back is highest when it dives */ hinge: 6.2, blowhole: 2.7, fluke: 13.5, flipper: 4.2 };

const TAU = Math.PI * 2, W: RGB = [1, 1, 1];
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const sm = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Half width, height above and depth below the middle line, at points behind the nose. */
const SHAPE: [s: number, wide: number, up: number, down: number][] = [
  [0, 0.05, 0.05, 0.08], [0.12, 0.42, 0.16, 0.34], [0.5, 0.78, 0.27, 0.62], [1.2, 1.06, 0.4, 0.92], [2.1, 1.26, 0.58, 1.16], [3, 1.4, 0.8, 1.34], [4.2, 1.6, 1.08, 1.52],
  [5.6, 1.68, 1.28, 1.6], [7, 1.56, 1.32, 1.44], [8.4, 1.28, 1.2, 1.12], [9.8, 0.92, 0.98, 0.8], [11.2, 0.56, 0.7, 0.55], [12.4, 0.32, 0.47, 0.4], [13.3, 0.2, 0.3, 0.27], [14, 0.13, 0.14, 0.13], [14.25, 0.03, 0.03, 0.03],
];
/** Smooth through the points of SHAPE; `k` picks the column. */
function shape(s: number, k: 1 | 2 | 3): number {
  let i = 0;
  while (i < SHAPE.length - 2 && s > SHAPE[i + 1][0]) i++;
  const p = (n: number) => SHAPE[Math.min(SHAPE.length - 1, Math.max(0, n))], a = p(i), b = p(i + 1), h = b[0] - a[0], u = clamp01((s - a[0]) / h);
  const slope = (n: number) => { const q = p(n - 1), r = p(n + 1); return (r[k] - q[k]) / (r[0] - q[0] || 1); };
  const u2 = u * u, u3 = u2 * u;
  return Math.max(0.01, (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * h * slope(i) + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * h * slope(i + 1));
}
/** The corner of the mouth and the line that leads to it: how high it runs on the side of the head (-1 belly … 1 back). */
const mouth = (s: number) => 0.2 - 0.05 * Math.sin(clamp01(s / 3.1) * Math.PI) - 0.42 * Math.pow(clamp01((s - 1.7) / 1.5), 2);

/** A point of the skin of the body: `v` runs from the belly (-1) to the back (1), `side` is 1 or -1. */
function hide(s: number, a: number): { x: number; y: number; v: number } {
  const c = Math.cos(a), v = -Math.sin(a), up = v > 0;
  // the top of the head is flat, the belly round, the tail stock a tall ridge
  const flat = up ? 1 - 0.28 * (1 - sm(1.5, 4.5, s)) : 1, keel = 1 - 0.32 * sm(8.5, 12, s) * Math.pow(Math.abs(v), 1.5);
  let x = Math.sign(c) * Math.pow(Math.abs(c), up ? 0.82 * flat : 0.92) * shape(s, 1) * keel, y = v * (up ? shape(s, 2) : shape(s, 3));
  // the lower jaw is broader than the upper and closes over it like the edge of a bowl
  if (s < 3.4) { const m = mouth(s), d = v - m; x *= 1 + (0.085 * (1 - sm(-0.02, 0.05, d)) * sm(-0.9, -0.1, d) - 0.05 * sm(0, 0.08, d) * (1 - sm(0.2, 0.6, d))) * sm(0.05, 0.4, s) * (1 - sm(2.7, 3.4, s)); }
  // the pleats of the throat, from the chin to the navel
  const pleat = sm(0.5, 1.6, s) * (1 - sm(7.2, 8.6, s)) * (1 - sm(-0.45, -0.2, v));
  if (pleat > 0) { const w = Math.pow(0.5 + 0.5 * Math.cos(a * 26), 3); y += 0.05 * pleat * w * Math.abs(v); x -= Math.sign(c) * 0.04 * pleat * w * Math.abs(c); }
  // the ridge of the tail stock has knuckles behind the fin
  if (v > 0.6 && s > 9.4 && s < 13.2) y += 0.07 * Math.sin(Math.PI * clamp01((s - 9.4) / 3.8)) * Math.pow(Math.max(0, Math.cos((s - 9.9) * TAU / 0.62)), 2) * sm(0.6, 1, v);
  return { x, y, v };
}

/** Half the span of the flukes and the outline of one side: leading and trailing edge behind the nose, at u = 0 middle … 1 tip. */
const SPAN = 2.55;
const lead = (u: number) => 13.55 + 0.98 * Math.pow(u, 1.25) + 0.42 * Math.pow(u, 5);
const trail = (u: number) => 14.62 + 0.42 * Math.pow(clamp01(u / 0.24), 0.7) * (1 - 0.32 * u) + 0.1 * Math.pow(u, 3) - 0.3 * Math.exp(-u * 26) + 0.028 * Math.sin(u * 47) * sm(0.1, 0.3, u) * (1 - sm(0.9, 1, u));

export function whale(): THREE.BufferGeometry {
  const b = new Builder(), R = 74, S = 56;
  const strip = (part: number, u: number, k: number): [number, number] => [(part + 0.03 + 0.94 * clamp01(u)) / 4, 0.775 + 0.21 * clamp01(k)];
  // ---- the body, with more rings at the head
  b.sheet(R + 1, S + 1, (j, i) => {
    const s = 14.25 * Math.pow(j / R, 1.18), h = hide(s, (i / S) * TAU);
    return b.skinned([h.x, h.y, -s], W, s / 14.4, 0.35 + 0.33 * h.v);
  }, false, true);
  // ---- knobs on the head, each with a hair in it in life: three rows on the upper jaw, one along the lower
  const knob = (s: number, a: number, r: number) => {
    const p = hide(s, a), q = hide(s, a + 0.05), l = Math.hypot(q.y - p.y, q.x - p.x) || 1, nx = (q.y - p.y) / l, ny = -(q.x - p.x) / l, out = nx * p.x + ny * (p.y + 0.2) > 0 ? 1 : -1;
    b.blob([p.x - nx * out * r * 0.62, p.y - ny * out * r * 0.62, -s], [r * 1.3, r * 1.3, r * 1.45], 10, (d) => mixRgb(rgb(0x262c34), rgb(0x5c6266), 0.35 * sm(0.2, 0.9, d[1]) + 0.25 * hash2(Math.round(s * 40), 7)));
  };
  for (let k = 0; k < 6; k++) knob(0.45 + k * 0.38, -Math.PI / 2, 0.075 - k * 0.004);
  for (const side of [0, 1]) {
    const mir = (a: number) => (side ? Math.PI - a : a);
    for (let k = 0; k < 7; k++) knob(0.4 + k * 0.36, mir(-0.98 + 0.06 * Math.sin(k * 2.4)), 0.07);
    for (let k = 0; k < 6; k++) knob(0.5 + k * 0.4, mir(-0.5 + 0.03 * k), 0.06);
    for (let k = 0; k < 8; k++) knob(0.28 + k * 0.34, mir(0.08 + 0.05 * Math.sin(k * 1.9) + 0.02 * k), 0.065 + 0.012 * hash2(k, side));
  }
  // ---- the blowhole: two slits behind a raised guard
  for (const s of [-1, 1]) b.tube([[s * 0.03, 0.62, -2.38], [s * 0.085, 0.735, -2.55], [s * 0.13, 0.79, -2.74], [s * 0.165, 0.8, -2.94], [s * 0.17, 0.77, -3.12]], (t) => 0.1 * Math.sin(Math.PI * (0.12 + 0.8 * t)) + 0.012, 8, (_t, a) => mixRgb(rgb(0x20262d), rgb(0x3a4149), a > 0.2 && a < 0.6 ? 1 : 0));
  // ---- the eyes, low down behind the corners of the mouth
  for (const s of [-1, 1]) {
    const e = hide(3.32, s > 0 ? 0.2 : Math.PI - 0.2);
    b.blob([e.x - s * 0.07, e.y, -3.32], [0.1, 0.13, 0.19], 12, (d) => (s * d[0] > 0.25 ? rgb(0x14181d) : rgb(0x3a414a)));
    b.blob([e.x + s * 0.005, e.y, -3.31], [0.035, 0.045, 0.055], 10, (d) => (d[1] > 0.45 && d[2] > 0 ? [1.2, 1.2, 1.2] : [0.015, 0.012, 0.012]));
  }
  // ---- the fin on the back, on its hump
  for (const side of [1, -1]) b.sheet(6, 15, (j, i) => {  
    const u = i / 14, k = j / 5, s = 8.35 + 1.75 * u, top = shape(s, 2), h = 0.4 * Math.pow(Math.sin(Math.PI * Math.pow(u * 0.98 + 0.01, 1.9)), 1.1);
    return b.skinned([side * 0.17 * Math.sin(Math.PI * clamp01(u * 0.96 + 0.02)) * (1 - k) * (1 - 0.5 * k), top - 0.12 + (h + 0.1) * k, -(s + 0.55 * k * k)], W, s / 14.4, 0.64);
  }, side < 0);
  // ---- the flippers: a third of the body long, knobbly in front, white below
  for (const side of [1, -1]) for (const face of [1, -1]) b.sheet(25, 11, (j, i) => {
    const u = j / 24, q = i / 10, L = 4.7, wide = (0.58 + 0.42 * sm(0, 0.16, u)) * 1.02 * Math.pow(Math.max(0, 1 - Math.pow(u, 3.2)), 0.6) * (1 - 0.32 * u) + 0.02;
    const bumps = 0.075 * Math.pow(Math.abs(Math.sin(u * 28)), 0.7) * sm(0.05, 0.15, u) * (1 - sm(0.93, 1, u)), z0 = WHALE.flipper - 0.45 + 1.75 * Math.pow(u, 1.35);
    const chord = q * wide, thick = 0.17 * (1 - 0.75 * u) * Math.pow(Math.sin(Math.PI * Math.pow(q * 0.985 + 0.0075, 0.6)), 0.8);
    const x = 1.28 + L * u * 0.95, y = -0.72 - 0.55 * u - 0.2 * u * u + face * thick - 0.06 * q;
    return b.skinned([side * x, y, -(z0 + chord - bumps * Math.pow(1 - q, 6))], W, ...strip(face > 0 ? 2 : 3, u, q), u, side);
  }, side * face > 0);
  // ---- the flukes
  for (const face of [1, -1]) b.sheet(2 * 26 + 1, 11, (j, i) => {
    const t = j / 26 - 1, u = Math.abs(t), q = i / 10, a = lead(u), z = a + (trail(u) - a) * (u > 0.995 ? 0.5 : q);
    const thick = (0.15 * Math.exp(-u * 5) + 0.075 * (1 - u)) * Math.pow(Math.sin(Math.PI * Math.pow(q * 0.985 + 0.0075, 0.6)), 0.8);
    return b.skinned([t * SPAN, face * thick + 0.16 * u * u * (1 - 0.6 * q), -z], W, ...strip(face > 0 ? 0 : 1, 0.5 + t * 0.5, q));
  }, face > 0);
  return b.build();
}

/** Slate black above, white in the pleats of the throat and under the flippers and flukes, with the scars of a long life. */
export function whaleSkin(): THREE.DataTexture {
  const slate = rgb(0x222931, 1.05), pale = rgb(0x3f4953, 1.05), white: RGB = [0.95, 0.96, 0.95], ink = rgb(0x12161b);
  const cloud = (x: number, y: number, k: number) => noise2(x, y, k) * 0.6 + noise2(x * 2.3, y * 2.3, k + 1) * 0.28 + noise2(x * 5.1, y * 5.1, k + 2) * 0.14;
  /** thin pale scratches, a few to a cell */
  const scratch = (x: number, y: number, k: number) => {
    const i = Math.floor(x), j = Math.floor(y); let m = 0;
    for (let n = 0; n < 2; n++) {
      if (hash2(i, j, k + n) > 0.55) continue;
      const cx = 0.3 + 0.4 * hash2(i, j, k + 11 + n), cy = 0.3 + 0.4 * hash2(i, j, k + 21 + n), an = hash2(i, j, k + 31 + n) * 3.14, l = 0.1 + 0.2 * hash2(i, j, k + 41 + n);
      const dx = x - i - cx, dy = y - j - cy, along = dx * Math.cos(an) + dy * Math.sin(an), off = -dx * Math.sin(an) + dy * Math.cos(an) + along * along * 0.4;
      m = Math.max(m, (1 - sm(0.006, 0.022, Math.abs(off))) * (1 - sm(l * 0.7, l, Math.abs(along))));
    }
    return m;
  };
  return paintSkin(640, 320, (u, v) => {
    if (v < 0.72) {
      const s = u * 14.4, w = clamp01((v - 0.02) / 0.66) * 2 - 1, n = cloud(s * 0.8, w * 3.2, 5);
      let c = mixRgb(slate, pale, clamp01(0.32 + 0.6 * n + 0.18 * w));
      // the white of belly and throat, with a ragged edge that climbs behind the flippers
      const edge = -0.46 + 0.34 * n + 0.1 * Math.sin(s * 1.3) - 0.22 * sm(8, 12.5, s) - 0.25 * (1 - sm(0.2, 1.4, s));
      c = mixRgb(c, white, 0.88 * (1 - sm(edge - 0.07, edge + 0.05, w)));
      // dark furrows between the pleats
      const a = Math.asin(clamp01(Math.abs(w))), pleat = sm(0.5, 1.4, s) * (1 - sm(7.3, 8.6, s)) * (1 - sm(-0.45, -0.22, w));
      c = mixRgb(c, mixRgb(ink, [0.42, 0.36, 0.36], 0.35), 0.8 * pleat * Math.pow(0.5 + 0.5 * Math.cos(a * 26), 4));
      // the line of the mouth
      if (s < 3.15) c = mixRgb(c, ink, 0.95 * (1 - sm(0.018, 0.05, Math.abs(w - mouth(s)))) * sm(0.02, 0.2, s));
      c = mixRgb(c, [0.62, 0.66, 0.68], 0.5 * scratch(s * 1.1, w * 4 + 3, 60) * sm(-0.5, 0, w));
      // barnacles on the chin, and pale rings where some have let go
      const q = hash2(Math.floor(s * 9), Math.floor(w * 11), 90), d = Math.hypot((s * 9) % 1 - 0.5, ((w + 2) * 11) % 1 - 0.5);
      if (q < 0.42 * Math.exp(-s * 1.3) * (1 - sm(-0.1, 0.35, w)) + 0.007) c = mixRgb(c, [0.74, 0.71, 0.62], (1 - sm(0.28, 0.45, d)) * (0.45 + 0.55 * sm(0.06, 0.2, d)));
      return c;
    }
    const part = Math.min(3, Math.floor(u * 4)), t = clamp01((u * 4 - part - 0.03) / 0.94), k = clamp01((v - 0.775) / 0.21);
    if (part < 2) {
      const x = Math.abs(t * 2 - 1), n = cloud(x * 5 + (t > 0.5 ? 9 : 0), k * 2.6, 20 + part * 7);
      let c = mixRgb(slate, pale, clamp01(0.3 + 0.7 * n));
      if (part === 1) {          // the pattern under the flukes, no two whales alike
        const field = sm(0.05, 0.2, x + 0.1 * n) * (1 - sm(0.6, 0.86, k + 0.28 * n + 0.16 * x)) * (1 - sm(0.84, 0.97, x)) * sm(0.02, 0.12, k + 0.05 * n);
        c = mixRgb(c, white, 0.93 * field);
        c = mixRgb(c, ink, 0.75 * scratch(x * 7 + (t > 0.5 ? 20 : 0), k * 4, 120) * field);
      }
      return mixRgb(c, [0.6, 0.62, 0.62], 0.45 * scratch(x * 6 + (t > 0.5 ? 20 : 0), k * 4 + 9, 150) * (part ? 0.3 : 1) + 0.25 * sm(0.94, 1, k));
    }
    const n = cloud(t * 6, k * 2, 33 + part * 5);
    const dark = part === 2 ? 1 - sm(0.12, 0.62, t * 0.55 + 0.6 * n + 0.3 * (1 - k) - 0.02) : (1 - sm(0.0, 0.1, t + 0.1 * n)) * 0.8 + 0.7 * sm(0.86, 1, k + 0.12 * n);
    let c = mixRgb(white, mixRgb(slate, pale, clamp01(0.4 + n)), clamp01(dark));
    c = mixRgb(c, [0.66, 0.63, 0.55], 0.7 * (1 - sm(0.02, 0.09, k)) * (hash2(Math.floor(t * 60), 3, 77) > 0.6 ? 1 : 0));      // barnacles on the leading edge
    return mixRgb(c, ink, 0.35 * scratch(t * 9, k * 3, 180));
  });
}
