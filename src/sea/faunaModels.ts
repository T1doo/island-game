import type * as THREE from 'three';
import { Builder, mixRgb, rgb, type RGB, type V3 } from './geo';

// The sea's animals, modelled in code. Swimmers face +Z with the tail at -Z; their bodies carry a weight that
// grows towards the tail (`aSway.x`), which the vertex shader bends from side to side. Model units are metres
// for a fish of the given length; crabs and shrimps are built one unit big and scaled when placed.

const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const band = (t: number, a: number, b: number, soft = 0.012) => sm(a - soft, a + soft, t) * (1 - sm(b - soft, b + soft, t));

export interface FishDef {
  /** length in metres, nose to the root of the tail */
  len: number;
  /** greatest height and width of the body, as shares of the length */
  tall: number; wide: number;
  /** where along the body it is deepest: lower = further forward */
  fore?: number;
  /** how blunt the outline is: lower = rounder, a disc; higher = a torpedo */
  round?: number;
  rings?: number; sides?: number;
  /** colour at a point: t = 0 nose … 1 tail root, v = -1 belly … 1 back */
  paint: (t: number, v: number) => RGB;
  /** fin colours: at k = 0 root … 1 edge */
  fin: (part: 'tail' | 'dorsal' | 'anal' | 'pec', k: number) => RGB;
  tail: { len: number; spread: number; fork: number; upper?: number };
  dorsal: [from: number, to: number, height: number, peakAt?: number];
  anal?: [from: number, to: number, height: number];
  pec?: number;
  eye?: number;
}

/** A fish from its description. */
export function fish(d: FishDef): THREE.BufferGeometry {
  const b = new Builder(), L = d.len, R = d.rings ?? 14, S = d.sides ?? 8, fore = d.fore ?? 0.62, round = d.round ?? 0.8;
  const prof = (t: number, a: number, p: number) => Math.max(Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(Math.min(1, Math.max(0, t)), a))), p), 0.17 * sm(0.55, 1, t));
  const hy = (t: number) => 0.5 * L * d.tall * prof(t * 0.96 + 0.02, fore, round);
  const hx = (t: number) => 0.5 * L * d.wide * prof(t * 0.96 + 0.02, fore * 0.9, round * 0.9) * (1 - 0.55 * sm(0.6, 1, t));
  const zAt = (t: number) => L * (0.5 - t);
  const weight = (t: number) => Math.max(0, t - 0.22) / 0.78;
  const path: V3[] = [];
  for (let k = 0; k <= R; k++) path.push([0, 0, zAt(k / R)]);
  // the tube's sections start at the side (+X) and go over the back: a = 0.25 is the back, 0.75 the belly
  b.tube(path, (t) => [hx(t), hy(t)], S, (t, a) => d.paint(t, Math.sin(a * 2 * Math.PI)), weight, 0, true);
  // (the builder's side vector may come out along Y instead of X for a path along Z; force the layout by rebuilding the frame)
  const tailZ = zAt(1), th = hy(1);
  // ---- tail fin
  { const T = d.tail, l = T.len * L, sp = T.spread * L, up = T.upper ?? 1;
    const pts: V3[] = [[0, 0, tailZ + 0.02 * L], [0, th, tailZ], [0, sp * 0.5 * up, tailZ - l * up], [0, sp * 0.12, tailZ - l * (1 - T.fork) * 0.9], [0, 0, tailZ - l * (1 - T.fork)], [0, -sp * 0.12, tailZ - l * (1 - T.fork) * 0.9], [0, -sp * 0.5, tailZ - l], [0, -th, tailZ]];
    const kk = [0, 0, 1, 0.8, 0.7, 0.8, 1, 0];
    b.fan(pts, (k) => d.fin('tail', kk[k]), (k) => 1 + 0.45 * kk[k]); }
  // ---- dorsal and anal fins: ribbons standing on the back and under the belly
  const ridge = (from: number, to: number, h: number, sign: number, part: 'dorsal' | 'anal', peak = 0.35) => {
    const lo: V3[] = [], hi: V3[] = [], n = 7;
    for (let k = 0; k <= n; k++) {
      const u = k / n, t = from + (to - from) * u, y = sign * hy(t) * 0.94;
      const rise = h * L * Math.pow(Math.sin(Math.PI * Math.pow(u, Math.log(0.5) / Math.log(peak))), 0.7);
      lo.push([0, y, zAt(t)]); hi.push([0, y + sign * rise, zAt(t) - rise * 0.35]);
    }
    const start = b.count;
    for (let k = 0; k <= n; k++) { const t = from + (to - from) * (k / n); b.vert(lo[k], d.fin(part, 0), weight(t)); b.vert(hi[k], d.fin(part, 1), weight(t) * 1.05); }
    for (let k = 0; k < n; k++) b.quad(start + k * 2, start + k * 2 + 1, start + k * 2 + 3, start + k * 2 + 2);
  };
  ridge(d.dorsal[0], d.dorsal[1], d.dorsal[2], 1, 'dorsal', d.dorsal[3] ?? 0.35);
  if (d.anal) ridge(d.anal[0], d.anal[1], d.anal[2], -1, 'anal');
  // ---- pectoral fins
  if (d.pec) for (const s of [-1, 1]) {
    const t = 0.3, x = s * hx(t) * 0.92, y = -hy(t) * 0.25, z = zAt(t), l = d.pec * L;
    b.fan([[x, y, z], [x + s * l * 0.55, y + l * 0.15, z - l * 0.75], [x + s * l * 0.7, y - l * 0.25, z - l * 0.85], [x + s * l * 0.3, y - l * 0.4, z - l * 0.55]], (k) => d.fin('pec', k ? 1 : 0), () => 0.25, s);
  }
  // ---- eyes
  const er = (d.eye ?? 0.035) * L;
  for (const s of [-1, 1]) {
    const t = 0.14, x = s * hx(t) * 0.86, y = hy(t) * 0.28, z = zAt(t);
    b.blob([x, y, z], [er * 0.5, er, er], 6, () => [1.3, 1.25, 1.0]);
    b.blob([x + s * er * 0.3, y, z + er * 0.1], [er * 0.4, er * 0.62, er * 0.62], 6, () => [0.02, 0.02, 0.03]);
  }
  return b.build();
}

const flat = (c: RGB) => () => c;
const dark = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
/** counter-shading: darker on the back, paler below, as almost every fish is */
const shade = (c: RGB, v: number, amount = 0.35): RGB => { const k = 1 - amount * 0.5 + amount * 0.5 * -v; const up = v > 0 ? 1 - amount * 0.6 * v : 1 + amount * 0.5 * -v; return [c[0] * up * (k > 0 ? 1 : 1), c[1] * up, c[2] * up]; };

const ORANGE = rgb(0xf2731c), WHITE: RGB = [1.25, 1.25, 1.22], BLACK: RGB = [0.02, 0.02, 0.025];
export const FISH: Record<string, FishDef> = {
  clown: {
    len: 0.15, tall: 0.42, wide: 0.2, fore: 0.6, round: 0.7, rings: 22,
    paint: (t, v) => {
      const w = band(t, 0.17, 0.27) + band(t, 0.47, 0.6) + band(t, 0.86, 0.95), edge = band(t, 0.15, 0.29) + band(t, 0.45, 0.62) + band(t, 0.84, 0.97);
      return w > 0.5 ? WHITE : edge > 0.5 ? BLACK : shade(ORANGE, v, 0.25);
    },
    fin: (_p, k) => (k > 0.75 ? BLACK : mixRgb(ORANGE, [1.1, 0.5, 0.1], k)),
    tail: { len: 0.24, spread: 0.34, fork: 0.12 }, dorsal: [0.3, 0.9, 0.12, 0.4], anal: [0.62, 0.9, 0.09], pec: 0.18, eye: 0.045,
  },
  blueTang: {
    len: 0.26, tall: 0.5, wide: 0.16, fore: 0.7, round: 0.55, rings: 22,
    paint: (t, v) => {
      const blue = rgb(0x1746e0, 1.15), mark = (v > 0.05 && t > 0.2 && t < 0.86 && v > 0.9 - 2.4 * (t - 0.2) * (0.9 - t) * 4.2) || (Math.abs(v - 0.1) < 0.16 && t > 0.5 && t < 0.9);
      if (t > 0.9) return rgb(0xf7d51d, 1.1);
      return mark ? [0.02, 0.03, 0.1] : shade(blue, v, 0.2);
    },
    fin: (p, k) => (p === 'tail' ? (k > 0.85 ? BLACK : rgb(0xf7d51d, 1.15)) : p === 'pec' ? rgb(0xf7d51d) : mixRgb(rgb(0x1746e0), [0.02, 0.03, 0.12], k)),
    tail: { len: 0.2, spread: 0.36, fork: 0.25 }, dorsal: [0.2, 0.92, 0.09, 0.5], anal: [0.45, 0.92, 0.08], pec: 0.16,
  },
  yellowTang: {
    len: 0.2, tall: 0.58, wide: 0.15, fore: 0.72, round: 0.5, rings: 14,
    paint: (t, v) => shade(mixRgb(rgb(0xffdd18, 1.2), [1.3, 1.3, 1.1], band(t, 0.9, 1.1) * 0.6), v, 0.18),
    fin: (_p, k) => mixRgb(rgb(0xffd400, 1.2), rgb(0xffe860, 1.2), k),
    tail: { len: 0.2, spread: 0.36, fork: 0.2 }, dorsal: [0.16, 0.94, 0.16, 0.6], anal: [0.4, 0.94, 0.14], pec: 0.16,
  },
  butterfly: {
    len: 0.17, tall: 0.6, wide: 0.15, fore: 0.72, round: 0.5, rings: 22,
    paint: (t, v) => {
      if (band(t, 0.1, 0.17) > 0.5) return BLACK;
      if (t > 0.78 && v > 0.45 && t < 0.92) return BLACK;
      return shade(mixRgb(WHITE, rgb(0xffcc18, 1.15), sm(0.25, 0.95, t * 0.6 + (v + 1) * 0.3)), v, 0.12);
    },
    fin: (p, k) => (p === 'tail' ? mixRgb(rgb(0xffcc18), WHITE, k) : mixRgb(rgb(0xffcc18, 1.15), BLACK, sm(0.8, 1, k))),
    tail: { len: 0.18, spread: 0.3, fork: 0.08 }, dorsal: [0.2, 0.94, 0.13, 0.55], anal: [0.45, 0.94, 0.12], pec: 0.15,
  },
  chromis: {
    len: 0.1, tall: 0.42, wide: 0.19, rings: 10, sides: 6,
    paint: (t, v) => shade(mixRgb(rgb(0x2fd2c8, 1.25), rgb(0x2b78e0, 1.2), 0.5 + 0.5 * v), v, 0.2),
    fin: (_p, k) => mixRgb(rgb(0x2fb8d8, 1.1), rgb(0xbff4ff, 1.1), k),
    tail: { len: 0.3, spread: 0.4, fork: 0.5 }, dorsal: [0.28, 0.88, 0.1], anal: [0.6, 0.88, 0.08], pec: 0.16, eye: 0.05,
  },
  sergeant: {
    len: 0.16, tall: 0.5, wide: 0.18, fore: 0.66, round: 0.6, rings: 24,
    paint: (t, v) => {
      const bars = band(t, 0.2, 0.26) + band(t, 0.35, 0.42) + band(t, 0.51, 0.58) + band(t, 0.67, 0.74) + band(t, 0.83, 0.89);
      const base = mixRgb(rgb(0xe9eef0, 1.15), rgb(0xf2dc2c, 1.15), sm(0, 0.9, v));
      return bars > 0.5 && v > -0.75 ? [0.05, 0.06, 0.09] : shade(base, v, 0.1);
    },
    fin: (_p, k) => mixRgb(rgb(0xcfd8dc), [0.1, 0.12, 0.16], k),
    tail: { len: 0.26, spread: 0.4, fork: 0.45 }, dorsal: [0.25, 0.9, 0.11], anal: [0.55, 0.9, 0.1], pec: 0.17,
  },
  parrot: {
    len: 0.46, tall: 0.36, wide: 0.2, fore: 0.55, round: 0.75, rings: 22,
    paint: (t, v) => {
      const scale = 0.5 + 0.5 * Math.sin(t * 60) * Math.sin(v * 9 + t * 12);
      const body = mixRgb(rgb(0x19b8b0, 1.15), rgb(0x3fd88a, 1.15), scale);
      const c = mixRgb(body, rgb(0xff78a8, 1.15), sm(-0.2, -0.75, v) * 0.85 + band(t, 0.0, 0.1) * 0.5);
      return shade(mixRgb(c, rgb(0x2a60d8, 1.1), band(t, 0.84, 1.1) * 0.6), v, 0.15);
    },
    fin: (p, k) => (p === 'tail' ? mixRgb(rgb(0x2a80e0, 1.1), rgb(0xff78a8, 1.1), k) : mixRgb(rgb(0xff78a8, 1.1), rgb(0x2a80e0, 1.1), k)),
    tail: { len: 0.2, spread: 0.32, fork: 0.3 }, dorsal: [0.24, 0.9, 0.07, 0.5], anal: [0.58, 0.9, 0.06], pec: 0.17,
  },
  angel: {
    len: 0.3, tall: 0.56, wide: 0.15, fore: 0.68, round: 0.5, rings: 16, sides: 14,
    paint: (t, v) => {
      if (band(t, 0.09, 0.17) > 0.5) return [0.03, 0.04, 0.14];
      if (t < 0.09) return rgb(0xe8f0f4, 1.1);
      const stripe = Math.sin((v + t * 0.6) * 15) > 0;
      return t > 0.92 ? rgb(0xffd21e, 1.15) : stripe ? rgb(0xffd21e, 1.15) : rgb(0x1b3fc4, 1.1);
    },
    fin: (p, k) => (p === 'tail' ? rgb(0xffd21e, 1.15) : mixRgb(rgb(0x1b3fc4), rgb(0x58c8ff, 1.2), sm(0.7, 1, k))),
    tail: { len: 0.2, spread: 0.32, fork: 0.1 }, dorsal: [0.2, 0.96, 0.14, 0.7], anal: [0.42, 0.96, 0.13], pec: 0.15,
  },
  sardine: {
    len: 0.15, tall: 0.2, wide: 0.11, fore: 0.5, round: 0.9, rings: 8, sides: 6,
    paint: (_t, v) => (v > 0.45 ? rgb(0x30506e) : v > 0.2 ? rgb(0x6fc0d8, 1.1) : [1.35, 1.4, 1.45]),
    fin: flat([0.6, 0.68, 0.74]),
    tail: { len: 0.2, spread: 0.26, fork: 0.6 }, dorsal: [0.42, 0.62, 0.07], pec: 0.1, eye: 0.04,
  },
  jack: {
    len: 0.62, tall: 0.3, wide: 0.13, fore: 0.5, round: 0.8, rings: 14,
    paint: (t, v) => mixRgb(v > 0.5 ? rgb(0x4a6c82) : [1.25, 1.3, 1.32], rgb(0xf2d23a, 1.1), band(t, 0.9, 1.1) * 0.7 + (Math.abs(v - 0.15) < 0.09 ? 0.45 : 0)),
    fin: (p, k) => (p === 'tail' ? mixRgb(rgb(0xf2d23a, 1.15), [0.2, 0.22, 0.2], sm(0.8, 1, k)) : rgb(0xd8c04a)),
    tail: { len: 0.3, spread: 0.42, fork: 0.72 }, dorsal: [0.36, 0.9, 0.08, 0.15], anal: [0.55, 0.9, 0.07], pec: 0.16, eye: 0.03,
  },
  grouper: {
    len: 0.85, tall: 0.36, wide: 0.24, fore: 0.52, round: 0.75, rings: 20, sides: 10,
    paint: (t, v) => {
      const spot = Math.sin(t * 47 + Math.sin(v * 5) * 2) * Math.sin(v * 13 + t * 9) > 0.45;
      return shade(spot ? rgb(0x2a1c14) : mixRgb(rgb(0x9a6a44), rgb(0xc89a6a), 0.5 - 0.5 * v), v, 0.3);
    },
    fin: (_p, k) => mixRgb(rgb(0x7a5236), rgb(0x2a1c14), k),
    tail: { len: 0.16, spread: 0.3, fork: 0.05 }, dorsal: [0.22, 0.9, 0.07, 0.3], anal: [0.6, 0.88, 0.07], pec: 0.16, eye: 0.03,
  },
  shark: {
    len: 1.7, tall: 0.19, wide: 0.15, fore: 0.45, round: 0.85, rings: 18, sides: 10,
    paint: (t, v) => (v > -0.25 ? mixRgb(rgb(0x6a7680), rgb(0x8a959c), 0.5 - 0.5 * v) : [1.1, 1.12, 1.12]),
    fin: (p, k) => (p === 'dorsal' || p === 'tail' ? mixRgb(rgb(0x6a7680), [0.06, 0.07, 0.08], sm(0.65, 1, k)) : rgb(0x6a7680)),
    tail: { len: 0.24, spread: 0.3, fork: 0.55, upper: 1.5 }, dorsal: [0.3, 0.47, 0.13, 0.62], anal: [0.74, 0.82, 0.04], pec: 0.2, eye: 0.012,
  },
};

/** A sea turtle, about a metre long: domed shell, head, and four flippers that the shader beats. */
export function turtle(): THREE.BufferGeometry {
  const b = new Builder();
  const shellA = rgb(0x5a6a2e), shellB = rgb(0x8a7a3a), skin = rgb(0x6f7f4a), pale = rgb(0xd8d0a0);
  const scute = (d: V3) => { const k = 0.5 + 0.5 * Math.sin(d[0] * 7.5) * Math.sin(d[2] * 6.5 + 1.2); return mixRgb(shellA, shellB, sm(0.3, 0.62, k)); };
  b.blob([0, 0.06, 0], [0.34, 0.15, 0.46], 14, (d) => (d[1] < -0.15 ? pale : dark(scute(d), 0.75 + 0.35 * Math.max(0, d[1]))), (d) => 1 - 0.1 * Math.max(0, -d[2]) - 0.25 * Math.max(0, -d[1]));
  // head and neck
  b.tube([[0, 0.04, 0.4], [0, 0.06, 0.56], [0, 0.07, 0.68], [0, 0.055, 0.76]], (t) => [0.075 + 0.02 * Math.sin(Math.PI * t) - 0.03 * t * t, 0.062 + 0.02 * Math.sin(Math.PI * t) - 0.02 * t * t], 8,
    (t, a) => mixRgb(Math.sin(a * 6.283) < -0.3 ? pale : skin, rgb(0x3f4a2a), 0.4 * (Math.sin(t * 20 + a * 19) > 0.3 ? 1 : 0)));
  for (const s of [-1, 1]) {
    b.blob([s * 0.055, 0.085, 0.69], [0.012, 0.016, 0.016], 5, () => BLACK);
    // front flipper: a long blade swept back
    const f: V3[] = [[s * 0.26, 0.04, 0.26], [s * 0.5, 0.05, 0.3], [s * 0.78, 0.04, 0.16], [s * 0.92, 0.03, -0.06], [s * 0.8, 0.03, -0.12], [s * 0.55, 0.035, 0.02], [s * 0.3, 0.04, 0.1]];
    b.fan(f, (k) => mixRgb(skin, rgb(0x3f4a2a), k / 6 * 0.6), (k) => [0, 0.35, 0.8, 1, 0.9, 0.5, 0.05][k], 0);
    // hind flipper: a short paddle
    const h: V3[] = [[s * 0.2, 0.03, -0.34], [s * 0.36, 0.03, -0.44], [s * 0.4, 0.03, -0.6], [s * 0.28, 0.03, -0.62], [s * 0.16, 0.03, -0.44]];
    b.fan(h, () => skin, (k) => [0, 0.2, 0.3, 0.3, 0][k], 1.6);
  }
  b.tube([[0, 0.03, -0.44], [0, 0.03, -0.56]], (t) => 0.025 * (1 - t), 4, () => skin);
  return b.build();
}

/** A manta ray, three and a half metres from tip to tip: dark above, white below. */
export function manta(): THREE.BufferGeometry {
  const b = new Builder(), N = 12, C = 5, top = rgb(0x1c222c), under: RGB = [1.15, 1.17, 1.2];
  const chord = (s: number) => 0.14 + 1.25 * Math.pow(1 - Math.abs(s), 0.85);
  const lead = (s: number) => 0.62 - 0.72 * Math.pow(Math.abs(s), 1.25);
  const thick = (s: number) => 0.015 + 0.15 * Math.pow(1 - Math.abs(s), 1.6);
  for (const side of [1, -1]) {
    const grid: number[][] = [];
    for (let i = 0; i <= N * 2; i++) {
      const s = i / N - 1, x = s * 1.75, c = chord(s), z0 = lead(s), th = thick(s);
      grid.push([]);
      for (let j = 0; j <= C; j++) {
        const u = j / C, bulge = Math.sin(Math.PI * Math.pow(u, 0.6));
        const y = side * th * bulge * 0.5 + 0.1 * Math.abs(s) * Math.abs(s);
        const col = side > 0 ? mixRgb(top, rgb(0x39424e), 0.4 * bulge + (Math.abs(s) < 0.35 && u < 0.3 ? 0.5 : 0)) : mixRgb(under, [0.5, 0.52, 0.56], Math.abs(s) > 0.8 ? 0.5 : 0);
        grid[i].push(b.vert([x, y, z0 - c * u], col, Math.pow(Math.abs(s), 1.2), 0));
      }
    }
    for (let i = 0; i < N * 2; i++) for (let j = 0; j < C; j++) {
      if (side > 0) b.quad(grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]); else b.quad(grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]);
    }
  }
  // the two horns that funnel food to the mouth, and the whip of a tail
  for (const s of [-1, 1]) b.tube([[s * 0.2, 0, 0.55], [s * 0.24, -0.02, 0.76], [s * 0.2, -0.05, 0.9]], (t) => [0.05 * (1 - 0.6 * t), 0.022], 5, () => top);
  const tail: V3[] = [];
  for (let k = 0; k <= 8; k++) tail.push([0, 0.02, -0.7 - k * 0.22]);
  const from = b.count;
  b.tube(tail, (t) => 0.03 * (1 - t) + 0.004, 4, () => top);
  void from;
  return b.build();
}

/** A jellyfish: a clear bell that pulses and a trail of arms. Bell vertices have phase 0, the arms above 0.5. */
export function jellyfish(): THREE.BufferGeometry {
  const b = new Builder();
  b.blob([0, 0, 0], [0.26, 0.2, 0.26], 12, (d) => { const k = 0.55 + 0.6 * Math.max(0, d[1]); return [k * 1.0, k * 0.9, k * 1.2]; }, (d) => 1 + 0.04 * Math.sin(Math.atan2(d[2], d[0]) * 8), 1, 0, -0.12);
  // the frilled arms under the mouth
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * 6.283, L: V3[] = [], R: V3[] = [];
    for (let s = 0; s <= 5; s++) { const t = s / 5, y = -0.02 - t * 0.55, w = 0.05 * (1 - 0.6 * t), x = Math.cos(a) * 0.05, z = Math.sin(a) * 0.05; L.push([x - Math.sin(a) * w, y, z + Math.cos(a) * w]); R.push([x + Math.sin(a) * w, y, z - Math.cos(a) * w]); }
    b.ribbon(L, R, (t) => [1.3 - 0.3 * t, 0.9, 1.2], (t) => t, 0.55 + 0.1 * k);
  }
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * 6.283, path: V3[] = [], len = 0.7 + 0.5 * ((k * 7) % 5) / 5;
    for (let s = 0; s <= 5; s++) path.push([Math.cos(a) * 0.23 * (1 - 0.15 * s / 5), -0.06 - (s / 5) * len, Math.sin(a) * 0.23 * (1 - 0.15 * s / 5)]);
    b.tube(path, (t) => 0.008 * (1 - 0.6 * t), 3, () => [1.1, 1.0, 1.3], (t) => t * 1.4, 0.6 + 0.35 * ((k * 5) % 7) / 7, false);
  }
  return b.build();
}

/** A crab one unit wide: shell, eyes on stalks, two claws and eight legs that the shader walks. It walks along X. */
export function crab(shell: RGB, belly: RGB, claw: RGB): THREE.BufferGeometry {
  const b = new Builder();
  b.blob([0, 0.2, 0], [0.5, 0.15, 0.34], 12, (d) => (d[1] < -0.2 ? belly : dark(shell, 0.75 + 0.35 * d[1] + 0.12 * Math.sin(d[0] * 9) * Math.sin(d[2] * 8))), (d) => 1 + 0.08 * Math.max(0, d[2]) - 0.05 * Math.abs(d[0]));
  for (const s of [-1, 1]) {
    b.tube([[s * 0.16, 0.3, 0.26], [s * 0.18, 0.42, 0.3]], () => 0.022, 4, () => dark(shell, 0.8), undefined, 0, false);
    b.blob([s * 0.18, 0.44, 0.3], [0.04, 0.04, 0.04], 5, () => BLACK);
    // claw: upper arm, forearm, and a pincer of two fingers held in front
    b.tube([[s * 0.36, 0.2, 0.2], [s * 0.56, 0.22, 0.42], [s * 0.42, 0.2, 0.62]], (t) => 0.07 + 0.025 * Math.sin(Math.PI * t), 5, () => dark(claw, 0.9), (t) => 0.12 * t, 0.3 * s);
    b.blob([s * 0.36, 0.2, 0.7], [0.11, 0.09, 0.15], 6, (d) => dark(claw, 0.85 + 0.3 * d[1]), undefined, 0.15, 0.3 * s);
    b.tube([[s * 0.34, 0.22, 0.8], [s * 0.26, 0.24, 0.98]], (t) => 0.045 * (1 - 0.8 * t), 4, (t) => mixRgb(claw, [1.2, 1.15, 1.05], t), () => 0.2, 0.3 * s);
    b.tube([[s * 0.4, 0.15, 0.8], [s * 0.3, 0.14, 0.96]], (t) => 0.035 * (1 - 0.8 * t), 4, (t) => mixRgb(claw, [1.2, 1.15, 1.05], t), () => 0.2, 0.3 * s);
    // four walking legs: up and out from the shell, then down to the ground
    for (let k = 0; k < 4; k++) {
      const z = 0.2 - k * 0.15, reach = 0.78 + 0.1 * Math.sin(k * 1.3), ph = ((k % 2) * 0.5 + (s > 0 ? 0 : 0.5) + k * 0.07) % 1;
      const hip: V3 = [s * 0.42, 0.2, z], knee: V3 = [s * (0.42 + (reach - 0.42) * 0.55), 0.36, z - 0.05 * k], foot: V3 = [s * reach, 0.0, z - 0.09 * k];
      b.tube([hip, knee], () => 0.036, 4, () => dark(shell, 0.85), (t) => 0.35 * t, ph, false);
      b.tube([knee, foot], (t) => 0.032 * (1 - 0.75 * t), 4, (t) => mixRgb(dark(shell, 0.85), [1.1, 1.0, 0.9], t * 0.6), (t) => 0.35 + 0.65 * t, ph, false);
    }
  }
  return b.build();
}

/** A shrimp or lobster one unit long, facing +Z: armoured back, curled tail with a fan, feelers and small legs. */
export function shrimp(o: { body: RGB; stripe?: RGB; stout: number; feelers: number; spots?: boolean }): THREE.BufferGeometry {
  const b = new Builder(), k = o.stout;
  // the back: head shield, then the tail segments curling down
  const spine: V3[] = [[0, 0.2, 0.42], [0, 0.24, 0.3], [0, 0.26, 0.12], [0, 0.25, -0.05], [0, 0.22, -0.2], [0, 0.16, -0.33], [0, 0.09, -0.43], [0, 0.03, -0.5]];
  b.tube(spine, (t) => [(0.075 + 0.045 * Math.sin(Math.PI * Math.pow(t, 0.6))) * k * (1 - 0.5 * t * t), (0.085 + 0.05 * Math.sin(Math.PI * Math.pow(t, 0.6))) * k * (1 - 0.45 * t * t)], 8,
    (t, a) => {
      const top = Math.sin(a * 6.283), seg = t > 0.42 ? 0.82 + 0.18 * Math.abs(Math.sin((t - 0.42) * 27)) : 1;
      let c: RGB = dark(o.body, seg * (0.85 + 0.2 * top));
      if (o.stripe && Math.abs(Math.cos(a * 6.283)) < 0.32 && top > 0) c = o.stripe;
      if (o.spots && Math.sin(t * 40) * Math.sin(a * 25) > 0.6) c = mixRgb(c, [1.2, 1.1, 0.8], 0.7);
      return c;
    }, (t) => (t > 0.6 ? 0.1 * (t - 0.6) : 0));
  // rostrum, eyes, tail fan
  b.tube([[0, 0.24, 0.4], [0, 0.27, 0.6]], (t) => 0.02 * k * (1 - t), 4, () => dark(o.body, 1.1));
  for (const s of [-1, 1]) {
    b.blob([s * 0.065 * k, 0.24, 0.43], [0.022, 0.022, 0.022], 5, () => BLACK);
    b.fan([[0, 0.03, -0.48], [s * 0.04, 0.02, -0.62], [s * 0.13, 0.02, -0.64], [s * 0.15, 0.03, -0.54]], (i) => (i ? mixRgb(o.body, [1.2, 1.1, 1.0], 0.4) : o.body));
    // feelers: two long ones sweeping back, one short pair forward
    const F = o.feelers, path: V3[] = [];
    for (let q = 0; q <= 6; q++) { const t = q / 6; path.push([s * (0.05 + 0.3 * F * t + 0.12 * F * t * t), 0.24 + 0.22 * F * Math.sin(t * 2.2), 0.42 + 0.34 * F * t - 0.5 * F * t * t]); }
    b.tube(path, (t) => (0.011 * k) * (1 - 0.85 * t) + 0.002, 3, () => (o.stripe ?? dark(o.body, 1.2)), (t) => t * t * 0.9, s * 0.25 + 0.3, false);
    b.tube([[s * 0.03, 0.22, 0.44], [s * 0.1, 0.25, 0.62]], (t) => 0.007 * (1 - 0.7 * t) + 0.002, 3, () => dark(o.body, 1.2), (t) => 0.4 * t, 0.7, false);
    // walking legs and the swimmerets under the tail
    for (let q = 0; q < 5; q++) {
      const z = 0.3 - q * 0.085, ph = ((q % 2) * 0.5 + (s > 0 ? 0 : 0.5)) % 1;
      b.tube([[s * 0.05 * k, 0.15, z], [s * (0.13 + 0.03 * k), 0.1, z + 0.02], [s * (0.17 + 0.04 * k), 0.0, z + 0.03]], (t) => 0.012 * k * (1 - 0.6 * t), 3, () => dark(o.body, 0.95), (t) => t, ph, false);
    }
    if (k > 1.2) {      // a lobster's front legs are stout
      b.tube([[s * 0.07, 0.17, 0.34], [s * 0.2, 0.14, 0.48], [s * 0.22, 0.03, 0.56]], (t) => 0.022 * (1 - 0.5 * t), 4, () => dark(o.body, 0.9), (t) => 0.6 * t, s > 0 ? 0.1 : 0.6, false);
    }
  }
  return b.build();
}
