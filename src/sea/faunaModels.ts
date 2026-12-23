import type * as THREE from 'three';
import { Builder, mixRgb, rgb, type RGB, type V3 } from './geo';
import { paintSkin } from './skins';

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
  /** where along the body it is deepest, 0..1 from the nose */
  fore?: number;
  rings?: number; sides?: number;
  /** colour at a point: t = 0 nose … 1 tail root, v = -1 belly … 1 back */
  paint: (t: number, v: number) => RGB;
  /** fin colours: at k = 0 root … 1 edge */
  fin: (part: 'tail' | 'dorsal' | 'anal' | 'pec', k: number, u: number) => RGB;
  tail: { len: number; spread: number; fork: number; upper?: number };
  dorsal: [from: number, to: number, height: number, peakAt?: number];
  anal?: [from: number, to: number, height: number];
  dorsal2?: [from: number, to: number, height: number, peakAt?: number];
  /** the first half of the back fin is held up by spines */
  spiny?: boolean;
  /** how far the standing fins lean back (1 = as usual) */
  sweep?: number;
  pec?: number; pecAt?: number; pecLow?: number; pecWide?: number; pecOut?: number; pecDown?: number;
  pelvic?: number;
  eye?: number; eyeAt?: number; iris?: RGB; rim?: RGB;
  /** roundness of the head's outline: 0.5 = a circle, 1 = pointed */
  blunt?: number;
  /** thickness of the tail's root, as a share of the greatest height */
  stem?: number;
  /** how much of the height lies above the middle line (1 = half) */
  back?: number;
  /** a drawn-out mouth, 0..1 */
  snout?: number;
  mouth?: number;
  /** rows of scales from nose to tail, and how clearly they show */
  scales?: number; scaly?: number;
  /** a shark: five gill slits, mouth below */
  slits?: boolean;
}

const TAU = Math.PI * 2;
const dark = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const BLACK: RGB = [0.02, 0.02, 0.025];
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** where the fins are painted on a skin: four strips side by side, root at v = 0.77, edge at v = 0.99 */
const PARTS = ['tail', 'dorsal', 'anal', 'pec'] as const;

/**
 * An eye looking along X (`s` = 1 or -1): a flat dome with a coloured ring, a black pupil and a spark of light.
 */
function eye(b: Builder, c: V3, r: number, s: number, iris: RGB, rim: RGB, bulge = 0.45): void {
  const rings: [number, number, RGB][] = [[1.12, -0.12, rim], [0.98, 0.1, rim], [0.9, 0.24, iris], [0.6, 0.36, dark(iris, 1.15)], [0.56, 0.37, BLACK], [0.3, 0.43, BLACK]], N = 12, start = b.count;
  for (const [q, x, col] of rings) for (let i = 0; i < N; i++) { const a = (i / N) * TAU; b.vert([c[0] + s * x * r * bulge * 2, c[1] + Math.sin(a) * q * r, c[2] + Math.cos(a) * q * r], col); }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) { const p = start + j * N + i, q = start + j * N + (i + 1) % N; if (s > 0) b.quad(p, p + N, q + N, q); else b.quad(p, q, q + N, p + N); }
  const mid = b.vert([c[0] + s * 0.45 * r * bulge * 2, c[1], c[2]], BLACK), last = start + (rings.length - 1) * N;
  for (let i = 0; i < N; i++) { if (s > 0) b.tri(mid, last + (i + 1) % N, last + i); else b.tri(mid, last + i, last + (i + 1) % N); }
  const g = b.count;                                      // the spark
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.vert([c[0] + s * 0.47 * r * bulge * 2, c[1] + (0.34 + 0.17 * Math.sin(a)) * r, c[2] + (0.22 + 0.17 * Math.cos(a)) * r], [1.7, 1.7, 1.7]); }
  for (let i = 1; i < 5; i++) { if (s > 0) b.tri(g, g + i + 1, g + i); else b.tri(g, g + i, g + i + 1); }
}

/** The outline of a fish: half height above and below the middle line, and half width, at t = 0 nose .. 1 tail root. */
function outline(d: FishDef) {
  const L = d.len, fore = d.fore ?? 0.4, blunt = d.blunt ?? 0.6, stem = d.stem ?? 0.2;
  const shape = (t: number, f: number, p: number, st: number) => {
    if (t < f) { const q = 1 - t / f; return Math.pow(Math.max(0, 1 - q * q), p); }
    const q = (t - f) / (1 - f); return st + (1 - st) * Math.pow(Math.cos(q * Math.PI / 2), 1.25);
  };
  const snout = d.snout ?? 0;                                         // a drawn-out mouth
  const nose = (t: number) => (snout ? 1 - snout * Math.exp(-t * 14) * 0.65 : 1);
  return {
    up: (t: number) => 0.5 * L * d.tall * (d.back ?? 1) * shape(t, fore, blunt, stem) * nose(t),
    down: (t: number) => 0.5 * L * d.tall * (2 - (d.back ?? 1)) * shape(t, fore * 0.95, blunt * 0.95, stem) * nose(t),
    side: (t: number) => 0.5 * L * d.wide * shape(t, fore * 0.85, blunt * 0.85, stem * 0.45),
  };
}

/** A fish from its description. It wears the skin of `fishSkin`. `plain` leaves out what cannot be seen from afar. */
export function fish(d: FishDef, plain = false): THREE.BufferGeometry {
  const b = new Builder(), L = d.len, R = plain ? 7 : d.rings ?? 22, S = plain ? 6 : d.sides ?? 14, o = outline(d), W: RGB = [1, 1, 1];
  const zAt = (t: number) => L * (0.5 - t);
  const weight = (t: number) => Math.max(0, t - 0.22) / 0.78;
  const yOf = (t: number, v: number) => (v > 0 ? v * o.up(t) : v * o.down(t));
  // ---- body: rings crowded towards the nose, where the curve is tightest
  const ts = Array.from({ length: R + 1 }, (_, k) => 0.004 + 0.996 * Math.pow(k / R, 1.35));
  b.sheet(R + 1, S + 1, (j, i) => {
    const t = ts[j], a = (i / S) * TAU, v = -Math.sin(a), keel = 1 - 0.18 * Math.abs(v) * Math.abs(v);
    return b.skinned([Math.cos(a) * o.side(t) * keel, yOf(t, v), zAt(t)], W, t, 0.35 + 0.33 * v, weight(t));
  }, false, true);
  { const m = b.skinned([0, 0, zAt(0) + 0.002 * L], W, 0.005, 0.35), r0 = m - (R + 1) * (S + 1); for (let i = 0; i < S; i++) b.tri(m, r0 + i + 1, r0 + i); }
  const finAt = (part: number, u: number, k: number): [number, number] => [(part + 0.04 + 0.92 * clamp01(u)) / 4, 0.77 + 0.22 * clamp01(k)];
  // ---- tail fin: rays fanning out from the root to a forked edge
  { const T = d.tail, n = plain ? 4 : 12, m = plain ? 2 : 5, h = o.up(1) * 0.92, up = T.upper ?? 1, z0 = zAt(1) + 0.012 * L;
    b.sheet(m, n + 1, (j, i) => {
      const v = (i / n) * 2 - 1, k = j / (m - 1), reach = T.len * L * (1 - T.fork * (1 - Math.pow(Math.abs(v), 1.4))) * (v > 0 ? 1 + (up - 1) * v : 1) * (Math.abs(v) > 0.99 ? 0.94 : 1);
      const y1 = v * T.spread * 0.5 * L * (v > 0 ? up : 1), e = Math.pow(k, 0.8);
      const [u, w] = finAt(0, i / n, k);
      return b.skinned([0.012 * L * k * Math.sin(v * 9), v * h * (1 - e) + y1 * e, z0 - reach * k], W, u, w, 1 + 0.5 * k);
    }); }
  // ---- fins that stand on the back and under the belly
  const ridge = (part: number, [from, to, h, peak = 0.35]: [number, number, number, number?], sign: number) => {
    const n = plain ? 4 : d.rings && d.rings < 14 ? 8 : 16, p = Math.log(0.5) / Math.log(peak);
    b.sheet(3, n + 1, (j, i) => {
      const u = i / n, t = from + (to - from) * u, k = j / 2;
      const rise = h * L * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u * 0.985 + 0.008, p))), 0.6) * (d.spiny && sign > 0 && u < 0.6 && i % 2 ? 0.8 : 1);
      const y0 = sign * (sign > 0 ? o.up(t) : o.down(t)) * 0.95, [uu, w] = finAt(part, u, k);
      return b.skinned([0.008 * L * k * Math.sin(u * 14), y0 + sign * rise * k, zAt(t) - rise * 0.55 * k * (d.sweep ?? 1)], W, uu, w, weight(t) * (1 + 0.08 * k));
    });
  };
  ridge(1, d.dorsal, 1);
  if (d.dorsal2) ridge(1, d.dorsal2, 1);
  if (d.anal) ridge(2, [d.anal[0], d.anal[1], d.anal[2], 0.45], -1);
  // ---- paired fins: breast fins held out to the side, belly fins under them
  const paired = plain ? () => {} : (t: number, v: number, len: number, wide: number, out: number, down: number, back: number) => {
    for (const s of [-1, 1]) {
      const x0 = s * o.side(t) * Math.sqrt(1 - v * v) * 0.9, y0 = yOf(t, v), z0 = zAt(t), l = len * L, n = 6;
      b.sheet(4, n + 1, (j, i) => {
        const k = j / 3, q = (i / n) * 2 - 1, reach = l * (1 - 0.35 * q * q - (q > 0 ? 0.12 * q : 0)), sp = wide * l * (0.22 + 0.78 * Math.pow(k, 0.7)) * q * 0.5, [u, w] = finAt(3, i / n, k);
        const c = Math.sin(k * 1.4) * 0.12 * l;            // curved like a hand
        return b.skinned([x0 + s * (reach * k * out + c), y0 - reach * k * down + sp * (1 - down) + c * 0.3, z0 - reach * k * back + sp * down * 0.9], W, u, w, 0.2 + 0.12 * k, s);
      });
    }
  };
  if (d.pec) paired(d.pecAt ?? 0.29, d.pecLow ?? -0.3, d.pec, d.pecWide ?? 0.85, d.pecOut ?? 0.55, d.pecDown ?? 0.18, 0.8);
  if (d.pelvic) paired(0.34, -0.9, d.pelvic, 0.6, 0.22, 0.72, 0.7);
  // ---- eyes
  if (plain) return b.build();
  const er = (d.eye ?? 0.035) * L, et = d.eyeAt ?? 0.13;
  for (const s of [-1, 1]) { const ev = 0.26; eye(b, [s * (o.side(et) * Math.sqrt(1 - ev * ev) - er * 0.16), yOf(et, ev), zAt(et)], er, s, d.iris ?? [0.9, 0.66, 0.2], d.rim ?? [0.05, 0.05, 0.06]); }
  return b.build();
}

/** The painted skin of a fish: body with scales, gill cover, mouth and side line, and below it the rays of its fins. */
export function fishSkin(d: FishDef): THREE.DataTexture {
  const big = !(d.rings && d.rings < 14), n = d.scales ?? 34;
  return paintSkin(big ? 384 : 128, big ? 192 : 64, (u, v) => {
    if (v > 0.735) {
      const part = Math.min(3, Math.floor(u * 4)), q = (u * 4 - part - 0.04) / 0.92, k = clamp01((v - 0.77) / 0.22);
      const c = d.fin(PARTS[part], k, clamp01(q)), ray = Math.pow(Math.abs(Math.sin(q * Math.PI * (part === 3 ? 9 : 15))), 0.7);
      return dark(c, (0.68 + 0.4 * ray) * (0.82 + 0.25 * k));
    }
    const t = clamp01(u), h = Math.max(-1, Math.min(1, (v - 0.35) / 0.33));
    let c = d.paint(t, h);
    // scales: rows of overlapping half rounds, fading out over the head
    const body = sm(0.24, 0.32, t) * (d.scaly ?? 0.3), row = t * n, col = h * n * d.tall * 0.62 + (Math.floor(row) % 2) * 0.5, sx = row - Math.floor(row), sy = (col - Math.floor(col)) * 2 - 1;
    const arc = sx + 0.45 * sy * sy;
    c = dark(c, 1 - body * (0.85 * (1 - sm(0.03, 0.16, Math.abs(arc - 0.94))) - 0.25 * sm(0.9, 0.3, Math.abs(arc - 0.45) * 2)));
    // the gill cover's edge, and the slits of a shark
    if (d.slits) { for (let k = 0; k < 5; k++) c = dark(c, 1 - 0.6 * band(t, 0.225 + k * 0.014, 0.228 + k * 0.014, 0.003) * (1 - sm(0.3, 0.55, Math.abs(h + 0.1)))); }
    else { const g = 0.255 - 0.075 * h * h; c = dark(c, 1 - 0.5 * band(t, g, g + 0.006, 0.007) * (1 - sm(0.6, 0.85, Math.abs(h + 0.08))) + 0.12 * band(t, g - 0.03, g - 0.004, 0.01) * (1 - sm(0.5, 0.8, Math.abs(h)))); }
    // mouth, and the line along the side
    const mt = d.mouth ?? 0.075, mv = -0.3 - (d.slits ? 0.35 : 0) - 1.6 * (mt - t) * (d.slits ? -1.5 : 0.6);
    if (t < mt) c = dark(c, 1 - 0.72 * (1 - sm(0.03, 0.09, Math.abs(h - mv))));
    if (!d.slits) c = dark(c, 1 - 0.13 * (1 - sm(0.012, 0.035, Math.abs(h - 0.3 + 0.28 * sm(0.3, 0.8, t)))) * sm(0.27, 0.32, t));
    return c;
  });
}

const flat = (c: RGB) => () => c;
/** counter-shading: darker on the back, paler below, as almost every fish is */
const shade = (c: RGB, v: number, amount = 0.35): RGB => { const k = 1 - amount * 0.5 + amount * 0.5 * -v; const up = v > 0 ? 1 - amount * 0.6 * v : 1 + amount * 0.5 * -v; return [c[0] * up * (k > 0 ? 1 : 1), c[1] * up, c[2] * up]; };

const ORANGE = rgb(0xf2731c), WHITE: RGB = [1.25, 1.25, 1.22];
export const FISH: Record<string, FishDef> = {
  clown: {
    len: 0.15, tall: 0.44, wide: 0.22, fore: 0.4, blunt: 0.52, stem: 0.34, scales: 30,
    paint: (t, v) => {
      const bow = 0.03 * (1 - v * v), w = band(t, 0.2 + bow, 0.285 + bow) + band(t, 0.5 + 0.035 * (1 - Math.abs(v)), 0.62 - 0.01 * v) + band(t, 0.88, 0.955), e = 0.016;
      const edge = band(t, 0.2 + bow - e, 0.285 + bow + e) + band(t, 0.5 + 0.035 * (1 - Math.abs(v)) - e, 0.62 - 0.01 * v + e) + band(t, 0.88 - e, 0.955 + e);
      return mixRgb(mixRgb(shade(mixRgb(ORANGE, rgb(0xffa030, 1.1), sm(0, -0.9, v)), v, 0.25), BLACK, clamp01(edge)), WHITE, clamp01(w));
    },
    fin: (_p, k) => mixRgb(mixRgb(ORANGE, rgb(0xff9a28, 1.15), k), BLACK, sm(0.72, 0.84, k) * (1 - 0.8 * sm(0.95, 1, k))),
    tail: { len: 0.25, spread: 0.36, fork: 0.02 }, dorsal: [0.26, 0.9, 0.13, 0.62], spiny: true, anal: [0.6, 0.9, 0.12], pec: 0.24, pecWide: 1.15, pelvic: 0.17, eye: 0.042, iris: [1.0, 0.5, 0.12],
  },
  blueTang: {
    len: 0.26, tall: 0.52, wide: 0.16, fore: 0.42, blunt: 0.56, stem: 0.2, scales: 60, scaly: 0.12,
    paint: (t, v) => {
      const blue = mixRgb(rgb(0x0f3fd8, 1.2), rgb(0x1f6af0, 1.25), 0.5 - 0.5 * v);
      // the black palette: from the eye along the back, round a blue island, down to the tail
      const top = 0.92 - 0.9 * sm(0.75, 0.98, t), low = 0.1 + 0.55 * sm(0.42, 0.16, t) - 0.28 * sm(0.5, 0.95, t);
      let m = sm(low - 0.05, low + 0.03, v) * (1 - sm(top - 0.05, top + 0.03, v)) * sm(0.13, 0.17, t);
      const ix = (t - 0.5) / 0.17, iy = (v - 0.5 + 0.25 * (t - 0.5)) / 0.24; m *= sm(0.85, 1.1, Math.hypot(ix, iy));
      const c = mixRgb(shade(blue, v, 0.18), [0.012, 0.016, 0.05], m);
      return mixRgb(c, rgb(0xffd81c, 1.2), sm(0.82 + 0.13 * Math.abs(v), 0.86 + 0.13 * Math.abs(v), t));
    },
    fin: (p, k, u) => (p === 'tail' ? mixRgb(rgb(0xffd81c, 1.2), BLACK, sm(0.84, 0.97, Math.abs(u * 2 - 1))) : p === 'pec' ? mixRgb(rgb(0x1f6af0, 1.2), rgb(0xffd81c, 1.2), sm(0.2, 0.6, k)) : mixRgb(rgb(0x0f3fd8, 1.2), BLACK, sm(0.7, 0.9, k))),
    tail: { len: 0.2, spread: 0.4, fork: 0.18 }, dorsal: [0.2, 0.93, 0.085, 0.55], anal: [0.42, 0.93, 0.075], pec: 0.2, pelvic: 0.1, eye: 0.034, iris: [0.25, 0.22, 0.3], mouth: 0.05,
  },
  yellowTang: {
    len: 0.2, tall: 0.6, wide: 0.15, fore: 0.45, blunt: 0.62, stem: 0.17, snout: 0.5, scales: 70, scaly: 0.1, rings: 20, sides: 12,
    paint: (t, v) => shade(mixRgb(rgb(0xffc400, 1.3), [1.35, 1.35, 1.2], band(t, 0.93, 0.97) * (1 - sm(0.05, 0.25, Math.abs(v))) + 0.25 * band(t, 0.3, 0.8) * (1 - sm(0.02, 0.1, Math.abs(v - 0.05)))), v, 0.2),
    fin: (_p, k) => mixRgb(rgb(0xffb800, 1.25), rgb(0xffdc50, 1.3), k),
    tail: { len: 0.21, spread: 0.4, fork: 0.12 }, dorsal: [0.17, 0.95, 0.19, 0.62], anal: [0.38, 0.95, 0.16], pec: 0.2, pelvic: 0.12, eye: 0.036, iris: [0.55, 0.42, 0.1], mouth: 0.035,
  },
  butterfly: {
    len: 0.17, tall: 0.64, wide: 0.15, fore: 0.47, blunt: 0.62, stem: 0.17, snout: 0.75, scales: 34, scaly: 0.22,
    paint: (t, v) => {
      let c = shade(mixRgb(WHITE, rgb(0xffc814, 1.2), sm(0.3, 0.95, t * 0.62 + (v + 1) * 0.3)), v, 0.12);
      // fine slanting lines, a dark band through the eye, a spot like a second eye near the tail
      c = dark(c, 1 - 0.42 * sm(0.45, 0.8, Math.sin((t * 1.0 - Math.abs(v - 0.05) * 0.34) * 78)) * band(t, 0.28, 0.82, 0.05));
      c = mixRgb(c, BLACK, band(t, 0.1 + 0.03 * v, 0.17 + 0.03 * v, 0.008));
      const spot = Math.hypot((t - 0.83) / 0.06, (v - 0.55) / 0.2);
      return mixRgb(mixRgb(c, WHITE, 1 - sm(1.2, 1.4, spot)), BLACK, 1 - sm(0.85, 1.05, spot));
    },
    fin: (p, k) => (p === 'tail' ? mixRgb(rgb(0xffc814, 1.2), mixRgb(BLACK, WHITE, sm(0.86, 0.92, k)), sm(0.68, 0.76, k)) : mixRgb(rgb(0xffc814, 1.2), k > 0.93 ? WHITE : BLACK, sm(0.78, 0.86, k))),
    tail: { len: 0.19, spread: 0.32, fork: 0 }, dorsal: [0.2, 0.96, 0.15, 0.66], spiny: true, anal: [0.42, 0.96, 0.14], pec: 0.18, pelvic: 0.15, eye: 0.036, iris: [0.3, 0.22, 0.12], mouth: 0.03,
  },
  chromis: {
    len: 0.1, tall: 0.44, wide: 0.19, fore: 0.38, blunt: 0.55, stem: 0.24, rings: 11, sides: 8, scales: 18, scaly: 0.4,
    paint: (t, v) => shade(mixRgb(rgb(0x38e0d0, 1.3), rgb(0x2a80f0, 1.25), clamp01(0.5 + 0.6 * v + 0.2 * t)), v, 0.2),
    fin: (_p, k) => mixRgb(rgb(0x2fa8e0, 1.15), rgb(0xbff4ff, 1.15), k),
    tail: { len: 0.32, spread: 0.42, fork: 0.55 }, dorsal: [0.28, 0.88, 0.11, 0.5], anal: [0.58, 0.88, 0.1], pec: 0.18, eye: 0.05, iris: [0.3, 0.75, 0.8],
  },
  sergeant: {
    len: 0.16, tall: 0.53, wide: 0.18, fore: 0.4, blunt: 0.55, stem: 0.22, scales: 28, scaly: 0.35,
    paint: (t, v) => {
      const bend = 0.025 * v * v, bars = [0.23, 0.37, 0.52, 0.67, 0.83].reduce((a, c, k) => a + band(t + bend, c, c + 0.062 - k * 0.004, 0.008), 0) * (1 - sm(-0.55, -0.9, v));
      return mixRgb(shade(mixRgb(rgb(0xe6eef2, 1.2), rgb(0xffe020, 1.2), sm(0.1, 0.85, v) * sm(0.15, 0.3, t)), v, 0.12), [0.035, 0.045, 0.08], clamp01(bars));
    },
    fin: (p, k, u) => mixRgb(rgb(0xaab8c2, 1.0), [0.09, 0.11, 0.16], p === 'tail' ? sm(0.5, 0.95, Math.abs(u * 2 - 1)) : k * 0.8),
    tail: { len: 0.28, spread: 0.42, fork: 0.5 }, dorsal: [0.24, 0.9, 0.12, 0.62], spiny: true, anal: [0.55, 0.9, 0.12], pec: 0.22, pelvic: 0.15, eye: 0.04, iris: [0.85, 0.75, 0.35],
  },
  parrot: {
    len: 0.46, tall: 0.37, wide: 0.2, fore: 0.36, blunt: 0.5, stem: 0.36, scales: 20, scaly: 0.55, mouth: 0.055, rings: 24,
    paint: (t, v) => {
      const n = Math.sin(t * 31 + v * 3) * Math.sin(v * 7 - t * 9);
      let c = mixRgb(rgb(0x12b4b4, 1.2), rgb(0x46d890, 1.2), 0.5 + 0.5 * n);
      c = mixRgb(c, rgb(0xff6fa0, 1.15), 0.5 * sm(0.2, 0.7, Math.sin(t * 62)) * sm(0.28, 0.36, t) * (1 - sm(0.3, 0.8, Math.abs(v))));
      c = mixRgb(c, rgb(0x2a64e0, 1.15), sm(0.55, 0.95, v) * 0.7);
      // pink ribbons round mouth and eye, a pale beak
      const face = 1 - sm(0.2, 0.26, t), rib = 1 - sm(0.03, 0.07, Math.min(Math.abs(v + 0.16 + 1.2 * (t - 0.1)), Math.abs(v - 0.5 + 1.5 * Math.abs(t - 0.15)), Math.abs(v + 0.55 + 0.5 * t)));
      c = mixRgb(c, rgb(0xff5f98, 1.2), face * rib);
      c = mixRgb(c, [1.2, 1.18, 1.05], 1 - sm(0.022, 0.034, t));
      return shade(c, v, 0.16);
    },
    fin: (p, k, u) => (p === 'tail' ? mixRgb(rgb(0x1fa8c8, 1.2), rgb(0xff6fa0, 1.2), band(Math.abs(u * 2 - 1), 0.55, 0.8, 0.06) + 0.6 * band(k, 0.75, 0.9, 0.05)) : mixRgb(rgb(0xff78a8, 1.15), rgb(0x2a80f0, 1.25), sm(0.55, 0.8, k) + (1 - sm(0.1, 0.25, k)))),
    tail: { len: 0.21, spread: 0.36, fork: 0.22 }, dorsal: [0.24, 0.92, 0.08, 0.55], anal: [0.55, 0.92, 0.075], pec: 0.21, pelvic: 0.11, eye: 0.024, eyeAt: 0.145, iris: [1.0, 0.55, 0.2],
  },
  angel: {
    len: 0.3, tall: 0.6, wide: 0.15, fore: 0.44, blunt: 0.55, stem: 0.24, scales: 44, scaly: 0.2,
    paint: (t, v) => {
      const bend = v * 0.55 - (t - 0.3) * 0.5 + 0.12 * Math.sin(t * 5);
      let c = mixRgb(rgb(0x1a38c0, 1.2), rgb(0xffd21e, 1.2), sm(-0.12, 0.12, Math.sin(bend * 30)));
      const veil = band(t, 0.1 + 0.05 * v, 0.17 + 0.05 * v, 0.008), rim = band(t, 0.085 + 0.05 * v, 0.185 + 0.05 * v, 0.006);
      const cheek = 1 - sm(0.2, 0.235, t - 0.05 * v);
      c = mixRgb(c, rgb(0x9fb8c8, 1.0), cheek); c = mixRgb(c, rgb(0x2a78ff, 1.3), rim); c = mixRgb(c, [0.02, 0.025, 0.08], veil);
      if (t < 0.075) c = mixRgb(c, WHITE, 0.7);
      return mixRgb(shade(c, v, 0.12), rgb(0xffcf18, 1.2), sm(0.93, 0.95, t));
    },
    fin: (p, k, u) => (p === 'tail' ? rgb(0xffcf18, 1.2) : p === 'pec' ? mixRgb(rgb(0x1a38c0, 1.1), rgb(0xffd21e, 1.1), 0.4 * k) : mixRgb(mixRgb(rgb(0x1a38c0, 1.2), rgb(0xffb018, 1.2), p === 'dorsal' ? sm(0.35, 0.7, u) : 0.5 + 0.5 * Math.sin(k * 24)), rgb(0x48b8ff, 1.3), sm(0.86, 0.92, k))),
    tail: { len: 0.21, spread: 0.36, fork: 0 }, dorsal: [0.2, 0.98, 0.17, 0.74], anal: [0.4, 0.98, 0.15], pec: 0.19, pelvic: 0.15, eye: 0.03, iris: [0.5, 0.4, 0.2], mouth: 0.045,
  },
  sardine: {
    len: 0.15, tall: 0.21, wide: 0.11, fore: 0.36, blunt: 0.72, stem: 0.26, rings: 10, sides: 8, scales: 26, scaly: 0.3,
    paint: (t, v) => mixRgb(mixRgb([1.3, 1.36, 1.4], rgb(0x5fc0dc, 1.15), sm(0.12, 0.3, v)), rgb(0x23445e), sm(0.36, 0.56, v) + 0.7 * (1 - sm(0.0, 0.35, Math.hypot((t % 0.12 - 0.06) / 0.05, (v - 0.12) / 0.14)))),
    fin: flat([0.6, 0.68, 0.74]),
    tail: { len: 0.21, spread: 0.28, fork: 0.68 }, dorsal: [0.42, 0.6, 0.09, 0.3], anal: [0.76, 0.88, 0.04], pec: 0.12, pecLow: -0.6, eye: 0.036, iris: [1.1, 1.1, 1.0],
  },
  jack: {
    len: 0.62, tall: 0.34, wide: 0.13, fore: 0.36, blunt: 0.6, stem: 0.14, scales: 90, scaly: 0.08, rings: 22,
    paint: (t, v) => {
      let c = mixRgb([1.2, 1.26, 1.3], rgb(0x3f6a86, 1.05), sm(0.25, 0.75, v));
      c = mixRgb(c, rgb(0xf6d838, 1.15), 0.5 * (1 - sm(0.05, 0.16, Math.abs(v - 0.16))) * sm(0.2, 0.35, t) + 0.7 * sm(0.92, 0.98, t));
      if (t > 0.62) c = dark(c, 1 - 0.35 * (1 - sm(0.03, 0.07, Math.abs(v))) * (0.5 + 0.5 * Math.sin(t * 240)));      // the row of keels before the tail
      return mixRgb(c, BLACK, 0.8 * (1 - sm(0.5, 1, Math.hypot((t - 0.245) / 0.018, (v - 0.22) / 0.1))));
    },
    fin: (p, k) => (p === 'tail' ? mixRgb(rgb(0xf6d030, 1.2), [0.16, 0.18, 0.18], sm(0.86, 0.98, k)) : rgb(0xe0c848, 1.05)),
    tail: { len: 0.29, spread: 0.48, fork: 0.76 }, dorsal: [0.42, 0.96, 0.14, 0.12], dorsal2: [0.28, 0.41, 0.07, 0.4], anal: [0.52, 0.96, 0.1], pec: 0.26, pecWide: 0.42, pecDown: 0.35, sweep: 1.6, eye: 0.03, iris: [1.0, 0.95, 0.7],
  },
  grouper: {
    len: 0.85, tall: 0.37, wide: 0.25, fore: 0.36, blunt: 0.62, stem: 0.34, scales: 60, scaly: 0.14, mouth: 0.12, rings: 26, sides: 18,
    paint: (t, v) => {
      const cell = (n: number, off: number) => { const x = t * n, y = v * n * 0.2 + off, i = Math.floor(x), j = Math.floor(y); let d = 9; for (let a = -1; a <= 1; a++) for (let e = -1; e <= 1; e++) { const q = Math.sin((i + a) * 127.1 + (j + e) * 311.7) * 43758.5, r = Math.sin((i + a) * 269.5 + (j + e) * 183.3) * 43758.5; d = Math.min(d, Math.hypot(i + a + 0.2 + 0.6 * (q - Math.floor(q)) - x, j + e + 0.2 + 0.6 * (r - Math.floor(r)) - y)); } return d; };
      const blotch = Math.sin(t * 19 + Math.sin(v * 3) * 1.4) * Math.sin(v * 3.2 + t * 6);
      let c = mixRgb(rgb(0xa87850, 1.05), rgb(0xd8b48a, 1.1), clamp01(0.45 - 0.55 * v));
      c = mixRgb(c, rgb(0x5a3a26), sm(0.15, 0.6, blotch) * 0.75);
      return shade(mixRgb(c, rgb(0x7a2c14), (1 - sm(0.2, 0.3, cell(26, 0))) * 0.9), v, 0.3);
    },
    fin: (_p, k, u) => mixRgb(mixRgb(rgb(0x8a5c3c), rgb(0x3a2418), k), rgb(0xd8b48a), 0.45 * sm(0.4, 0.7, Math.sin(u * 34 + k * 9)) + 0.5 * sm(0.93, 1, k)),
    tail: { len: 0.18, spread: 0.36, fork: -0.12 }, dorsal: [0.24, 0.92, 0.1, 0.68], spiny: true, anal: [0.6, 0.9, 0.11], pec: 0.21, pecWide: 1.2, pelvic: 0.13, eye: 0.024, eyeAt: 0.15, iris: [0.85, 0.5, 0.15],
  },
  shark: {
    len: 1.7, tall: 0.185, wide: 0.165, fore: 0.36, blunt: 0.78, stem: 0.2, back: 1.06, scales: 200, scaly: 0, slits: true, mouth: 0.085, rings: 30, sides: 20,
    paint: (t, v) => { const n = 0.94 + 0.08 * Math.sin(t * 43 + v * 6) * Math.sin(v * 11 + t * 17), wave = -0.12 + 0.1 * Math.sin(t * 11); return dark(mixRgb([1.1, 1.13, 1.14], mixRgb(rgb(0x76838c), rgb(0x55626c), clamp01(v)), sm(wave - 0.09, wave + 0.07, v)), n); },
    fin: (p, k) => (p === 'anal' ? rgb(0x8a959c) : mixRgb(rgb(0x687680), [0.04, 0.045, 0.055], p === 'dorsal' || p === 'pec' ? sm(0.78, 0.9, k) : sm(0.88, 0.98, k))),
    tail: { len: 0.2, spread: 0.3, fork: 0.62, upper: 1.55 }, dorsal: [0.34, 0.5, 0.125, 0.55], dorsal2: [0.76, 0.84, 0.035, 0.5], anal: [0.77, 0.85, 0.035], pec: 0.22, pecAt: 0.31, pecLow: -0.55, pecWide: 0.5, pecOut: 0.72, pecDown: 0.28, pelvic: 0.07, sweep: 1.5, eye: 0.0105, eyeAt: 0.085, iris: [0.55, 0.6, 0.55],
  },
};

/**
 * A sea turtle, about a metre long: domed shell with its rim of small plates, beaked head, and four flippers that the shader
 * beats ('flipper'). `ashore`: flippers that rest on the sand and a head that lifts ('crawl'); the sand is then at y = -0.045.
 * `free`: one that swims where it wants, with a head that turns ('stroke').
 */
export function turtle(ashore = false, free = false): THREE.BufferGeometry {
  const b = new Builder(), skin = rgb(0x4e5a34), pale: RGB = [0.92, 0.84, 0.58];
  // the shell: broadest before the middle, drawn out to a blunt point behind, a low keel along the back, the rim turned up a little
  b.blob([0, 0.05, 0], [0.34, 0.165, 0.465], 40, (d) => (d[1] < -0.12 ? pale : [1, 1, 1]), (d) => {
    const rim = Math.max(0, 1 - Math.abs(d[1]) * 4.5), saw = 0.5 + 0.5 * Math.cos(Math.atan2(d[2] / 0.47, d[0] / 0.345) * 25);
    return 1 + 0.03 * d[2] * (1 - Math.abs(d[2])) - 0.07 * Math.max(0, -d[2]) * Math.abs(d[0]) * 2 + rim * (0.035 + 0.018 * saw * Math.max(0, 0.4 - d[2]))
      - (d[1] < 0 ? 0.55 * -d[1] : 0) + (d[1] > 0.3 ? 0.03 * Math.exp(-d[0] * d[0] * 260) : 0);
  });
  // head on a wrinkled neck: a flat crown and a short hooked beak
  const neck: V3[] = [], N = 16;
  for (let k = 0; k <= N; k++) { const t = k / N; neck.push([0, 0.035 + 0.05 * Math.sin(t * 2.2), 0.36 + 0.45 * t]); }
  const headFrom = b.count;
  const prof = (t: number) => (t < 0.45 ? 0.066 + 0.004 * Math.sin(t * 90) : 0.066 + 0.03 * Math.sin((t - 0.45) / 0.55 * Math.PI) - 0.05 * Math.pow(Math.max(0, (t - 0.62) / 0.38), 2.2));
  b.tube(neck, (t) => [prof(t) * (1 - 0.2 * sm(0.8, 1, t)), prof(t) * 0.86], 18, (t, a) => {
    const v = Math.sin(a * TAU);
    if (t > 0.86) return mixRgb([1.15, 1.02, 0.66], rgb(0x6a5030), 0.55 * sm(-0.1, 0.5, v));
    return mixRgb(pale, skin, sm(-0.55, -0.15, v));
  });
  for (const s of [-1, 1]) eye(b, [s * 0.078, 0.108, 0.665], 0.021, s, [0.32, 0.2, 0.06], [0.05, 0.05, 0.035], 0.5);
  const headTo = b.count;
  for (const s of [-1, 1]) {
    // flippers: solid blades, thick in front and thin behind, bent back at the wrist
    const blade = (path: V3[], chord: (t: number) => number, thick: (t: number) => number, sway: (t: number) => number, phase: number) => {
      const M = 14, pts: V3[] = [];
      for (let k = 0; k <= M; k++) { const u = (k / M) * (path.length - 1), i = Math.min(path.length - 2, Math.floor(u)), f = u - i, g = (q: number) => path[Math.max(0, Math.min(path.length - 1, q))];
        pts.push([0, 1, 2].map((c) => { const p0 = g(i - 1)[c], p1 = g(i)[c], p2 = g(i + 1)[c], p3 = g(i + 2)[c]; return 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f); }) as V3); }
      b.sheet(M + 1, 13, (j, i) => {
        const t = j / M, a = (i / 12) * TAU, c = Math.cos(a), p = pts[j], q0 = pts[Math.max(0, j - 1)], q1 = pts[Math.min(M, j + 1)];
        let tx = q1[0] - q0[0], tz = q1[2] - q0[2]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
        const nx = -tz * s, nz = tx * s, ch = chord(t), y = Math.sin(a) * thick(t) * (0.55 + 0.45 * c);          // c = 1: the leading edge
        return b.vert([p[0] + nx * c * ch, p[1] + y, p[2] + nz * c * ch], y < -0.002 ? mixRgb(pale, skin, 0.25) : mixRgb(skin, pale, 0.45 * sm(0.75, 1, Math.abs(c))), sway(t), phase);
      }, s < 0, true);
    };
    if (ashore) {
      blade([[s * 0.2, 0.03, 0.24], [s * 0.42, 0.035, 0.31], [s * 0.63, 0.005, 0.24], [s * 0.82, -0.03, 0.06], [s * 0.91, -0.036, -0.16]], (t) => 0.095 + 0.03 * Math.sin(t * Math.PI) - 0.115 * Math.pow(t, 3), (t) => 0.032 * (1 - 0.72 * t), (t) => t, 0);
      blade([[s * 0.16, 0.01, -0.33], [s * 0.28, 0.0, -0.43], [s * 0.36, -0.022, -0.54], [s * 0.39, -0.034, -0.65]], (t) => 0.05 + 0.045 * Math.sin(t * 2.6) - 0.05 * Math.pow(t, 6), (t) => 0.022 * (1 - 0.7 * t), (t) => t, s > 0 ? 2 : 2.5);
      continue;
    }
    blade([[s * 0.2, 0.03, 0.24], [s * 0.44, 0.035, 0.3], [s * 0.66, 0.035, 0.2], [s * 0.84, 0.03, 0.02], [s * 0.93, 0.025, -0.2]], (t) => 0.095 + 0.03 * Math.sin(t * Math.PI) - 0.115 * Math.pow(t, 3), (t) => 0.032 * (1 - 0.72 * t), (t) => t, 0);
    blade([[s * 0.16, 0.02, -0.33], [s * 0.27, 0.02, -0.43], [s * 0.34, 0.02, -0.55], [s * 0.36, 0.02, -0.66]], (t) => 0.05 + 0.045 * Math.sin(t * 2.6) - 0.05 * Math.pow(t, 6), (t) => 0.022 * (1 - 0.7 * t), (t) => (free ? t : 0.32 * t), free ? (s > 0 ? 2 : 2.5) : 1.6);
  }
  b.tube([[0, 0.02, -0.43], [0, 0.015, -0.5], [0, 0.01, -0.57]], (t) => 0.03 * (1 - t * 0.9), 8, () => skin);
  const g = b.build();
  if (ashore || free) lifts(g, headFrom, headTo, 0.4, 0.68);
  return g;
}
/** The corners from … to belong to the neck and head: free from z0 on, wholly at z1. */
function lifts(g: THREE.BufferGeometry, from: number, to: number, z0: number, z1: number): void {
  const p = g.attributes.position, a = g.attributes.aSway;
  for (let i = from; i < to; i++) a.setXY(i, sm(z0, z1, p.getZ(i)), 4);
}

/** A turtle just out of the egg, modelled a metre long like the grown one: dark, with a pale rim, three keels along the back, a big head and long paddles. */
export function hatchling(): THREE.BufferGeometry {
  const b = new Builder(), dusk = rgb(0x55524a), slate = rgb(0x36342f), pale = rgb(0xd8d2bd), W = 22;
  b.blob([0, 0.075, 0], [0.33, 0.17, 0.42], W, (d) => {
    if (d[1] < -0.25) return pale;
    if (d[1] < 0.12) return mixRgb(pale, dusk, 0.35);
    const keel = Math.max(Math.exp(-d[0] * d[0] * 60), Math.exp(-((Math.abs(d[0]) - 0.5) ** 2) * 90) * 0.7), plate = 0.5 + 0.5 * Math.cos(d[2] * 14);
    return mixRgb(mixRgb(slate, dusk, 0.35 + 0.35 * plate), rgb(0x6a6a5e), 0.5 * keel);
  }, (d) => 1 + (d[1] < 0 ? -0.35 * -d[1] : 0.06 * Math.exp(-d[0] * d[0] * 90)) + 0.05 * Math.max(0, 1 - Math.abs(d[1]) * 5) - 0.05 * Math.max(0, -d[2]) * Math.abs(d[0]));
  const from = b.count, neck: V3[] = [];
  for (let k = 0; k <= 9; k++) { const t = k / 9; neck.push([0, 0.07 + 0.07 * Math.sin(t * 2), 0.33 + 0.4 * t]); }
  const prof = (t: number) => (t < 0.35 ? 0.085 : 0.085 + 0.06 * Math.sin((t - 0.35) / 0.65 * Math.PI) - 0.055 * Math.pow(Math.max(0, (t - 0.65) / 0.35), 2));
  b.tube(neck, (t) => [prof(t), prof(t) * 0.92], 12, (t, a) => mixRgb(pale, mixRgb(slate, dusk, 0.5 + 0.5 * Math.sin(t * 9)), sm(-0.7, -0.25, Math.sin(a * TAU)) * (t > 0.93 ? 0.6 : 1)));
  for (const s of [-1, 1]) eye(b, [s * 0.115, 0.165, 0.575], 0.036, s, [0.05, 0.045, 0.04], [0.09, 0.09, 0.09], 0.6);
  const to = b.count;
  for (const s of [-1, 1]) {
    const blade = (path: V3[], chord: (t: number) => number, phase: number) => {
      const M = 8, at = (t: number): V3 => { const u = t * (path.length - 1), i = Math.min(path.length - 2, Math.floor(u)), f = u - i, g = (q: number) => path[Math.max(0, Math.min(path.length - 1, q))];
        return [0, 1, 2].map((c) => { const p0 = g(i - 1)[c], p1 = g(i)[c], p2 = g(i + 1)[c], p3 = g(i + 2)[c]; return 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f); }) as V3; };
      b.sheet(M + 1, 9, (j, i) => {
        const t = j / M, a = (i / 8) * TAU, c = Math.cos(a), p = at(t), q0 = at(Math.max(0, t - 0.1)), q1 = at(Math.min(1, t + 0.1));
        let tx = q1[0] - q0[0], tz = q1[2] - q0[2]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
        return b.vert([p[0] - tz * s * c * chord(t), p[1] + Math.sin(a) * 0.034 * (1 - 0.7 * t), p[2] + tx * s * c * chord(t)], Math.sin(a) < -0.1 || Math.abs(c) > 0.93 ? mixRgb(pale, dusk, 0.25) : mixRgb(slate, dusk, 0.4), t, phase);
      }, s < 0, true);
    };
    blade([[s * 0.2, 0.05, 0.2], [s * 0.42, 0.055, 0.28], [s * 0.66, 0.02, 0.2], [s * 0.86, -0.02, 0.0], [s * 0.94, -0.03, -0.2]], (t) => 0.1 + 0.03 * Math.sin(t * Math.PI) - 0.105 * t ** 3, s > 0 ? 0 : 0.5);
    blade([[s * 0.15, 0.03, -0.28], [s * 0.28, 0.02, -0.38], [s * 0.37, -0.01, -0.5], [s * 0.4, -0.025, -0.6]], (t) => 0.07 + 0.045 * Math.sin(t * 2.6) - 0.06 * t ** 5, s > 0 ? 2.5 : 2);
  }
  b.tube([[0, 0.03, -0.38], [0, 0.02, -0.5]], (t) => 0.03 * (1 - t * 0.9), 6, () => slate);
  const g = b.build();
  lifts(g, from, to, 0.36, 0.6);
  return g;
}

/** A manta ray, three and a half metres from tip to tip. It wears the skin of `mantaSkin`. */
export function manta(): THREE.BufferGeometry {
  const b = new Builder(), N = 26, C = 14, W: RGB = [1, 1, 1], top = rgb(0x1a222c);
  const ab = (s: number) => Math.abs(s);
  const chord = (s: number) => 0.05 + 1.36 * Math.pow(1 - ab(s), 0.72) * (1 - 0.18 * Math.exp(-ab(s) * 9));
  const lead = (s: number) => 0.62 - 0.1 * Math.exp(-Math.pow(s / 0.1, 2)) - 0.55 * Math.pow(ab(s), 1.5) - 0.3 * Math.pow(ab(s), 5);      // a dent for the mouth, tips swept back
  const thick = (s: number) => 0.012 + 0.2 * Math.pow(1 - ab(s), 2.4) + 0.06 * Math.exp(-Math.pow(s / 0.17, 2));
  for (const side of [1, -1]) b.sheet(N * 2 + 1, C + 1, (i, j) => {
    const s = Math.sign(i / N - 1) * Math.pow(ab(i / N - 1), 1.15), u = Math.pow(j / C, 1.25), c = chord(s), bulge = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.62)), 0.75);
    const x = s * 1.75, y = (side > 0 ? 0.62 : -0.38) * thick(s) * bulge + 0.1 * s * s, z = lead(s) - c * u;
    return b.skinned([x, y, z], W, 0.5 + s * 0.49, (side > 0 ? 0.01 : 0.36) + 0.33 * u, Math.pow(ab(s), 1.2), 0);
  }, side < 0);
  // the two lobes that funnel food to the mouth, broad and rolled inwards, with the eyes at their roots
  for (const s of [-1, 1]) {
    b.tube([[s * 0.24, 0.01, 0.46], [s * 0.27, 0.0, 0.6], [s * 0.275, -0.015, 0.72], [s * 0.25, -0.035, 0.83], [s * 0.21, -0.055, 0.9]], (t) => [0.055 * (1 - 0.35 * t) * Math.sqrt(Math.max(0.05, 1 - Math.pow(t, 6))), 0.028 * (1 - 0.3 * t)], 12, (t, a) => mixRgb(top, [0.75, 0.78, 0.82], 0.7 * sm(0.3, 0.8, -Math.sin(a * TAU)) * t));
    eye(b, [s * 0.318, 0.012, 0.5], 0.024, s, [0.32, 0.34, 0.36], [0.02, 0.025, 0.03]);
  }
  b.sheet(3, 6, (j, i) => { const u = i / 5, k = j / 2, h = 0.09 * Math.sin(Math.PI * Math.pow(u * 0.96 + 0.02, 0.75)); return b.vert([0, 0.05 + h * k, -0.55 - 0.17 * u - 0.09 * k], dark(top, 1 - 0.3 * k)); });
  const tail: V3[] = [];
  for (let k = 0; k <= 14; k++) tail.push([0, 0.03, -0.62 - k * 0.12]);
  b.tube(tail, (t) => 0.034 * Math.pow(1 - t, 1.4) + 0.004, 8, () => top);
  return b.build();
}

/** Upper side: near black with the pale shoulder marks; under side: white with dark spots, gill slits and a grey rim. */
export function mantaSkin(): THREE.DataTexture {
  const noise = (x: number, y: number) => Math.sin(x * 5.1 + Math.sin(y * 3.7) * 1.8) * Math.sin(y * 6.3 + Math.sin(x * 2.9) * 1.5);
  return paintSkin(512, 256, (u, v) => {
    const s = (u - 0.5) / 0.49, a = Math.abs(s);
    if (v < 0.35) {
      const q = clamp01((v - 0.01) / 0.33), n = noise(a * 1.7 + 0.4, q * 1.3);
      let c = mixRgb(rgb(0x18212c, 1.15), rgb(0x2a3643, 1.2), 0.5 + 0.35 * n + 0.15 * noise(s * 4, q * 5));
      // the shoulder marks: two pale hooks behind the head, fading backwards
      const y = q - 0.16 - 0.28 * Math.pow(a, 0.8) - 0.03 * n, m = sm(0.07, 0.12, a) * (1 - sm(0.34, 0.52, a)) * sm(-0.015, 0.02, y) * (1 - sm(0.03, 0.17 + 0.06 * n, y));
      c = mixRgb(c, [0.82, 0.86, 0.9], 0.85 * m);
      return mixRgb(c, [0.5, 0.54, 0.6], 0.35 * sm(0.93, 1, a));
    }
    const q = clamp01((v - 0.36) / 0.33);
    let c: RGB = [1.12, 1.15, 1.18];
    c = mixRgb(c, rgb(0x3a444e), sm(0.86, 0.98, q) * 0.9 + sm(0.8, 0.97, a) * 0.8 + (1 - sm(0.0, 0.035, q)) * 0.95);
    for (let k = 0; k < 5; k++) { const y = 0.2 + k * 0.045, l = (a - 0.1) / 0.085; if (l > 0 && l < 1) c = mixRgb(c, [0.05, 0.05, 0.07], 0.85 * (1 - sm(0.004, 0.011, Math.abs(q - y - 0.03 * l * l)))); }
    for (const [x, y, r] of [[0.02, 0.5, 0.02], [0.05, 0.56, 0.028], [-0.04, 0.6, 0.022], [0.1, 0.62, 0.018], [-0.09, 0.52, 0.02], [0.0, 0.68, 0.03], [-0.14, 0.64, 0.016], [0.16, 0.55, 0.014], [-0.06, 0.72, 0.018]]) c = mixRgb(c, [0.05, 0.06, 0.08], 1 - sm(0.6, 1, Math.hypot(s - x, (q - y) * 0.8) / r));
    if (a < 0.13) c = mixRgb(c, [0.1, 0.1, 0.13], 1 - sm(0.035, 0.07, q));
    return c;
  });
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

/** A crab one unit wide: grooved shell with a toothed rim, eyes on stalks, two pincers and eight jointed legs that the shader walks. It walks along X. */
export function crab(shell: RGB, belly: RGB, claw: RGB): THREE.BufferGeometry {
  const b = new Builder(), tip: RGB = [0.1, 0.05, 0.04], pale: RGB = mixRgb(claw, [1.2, 1.12, 1.0], 0.55);
  // the shell: broad in front, narrow behind, domed, with the furrows that divide it
  b.blob([0, 0.2, 0], [0.46, 0.16, 0.36], 32, (d) => {
    if (d[1] < -0.1) return belly;
    const groove = Math.max(1 - sm(0.02, 0.09, Math.abs(Math.abs(d[0]) - 0.24 - 0.2 * d[2] * d[2])) * 1, 0) * (1 - sm(0.45, 0.7, Math.abs(d[2] + 0.05)));
    return dark(shell, (0.72 + 0.4 * d[1]) * (1 - 0.38 * groove));
  }, (d) => {
    const flat = Math.hypot(d[0], d[2]), an = Math.atan2(d[2], Math.abs(d[0])), rim = sm(0.85, 1, flat);
    const teeth = an > 0.05 && an < 1.0 ? 0.07 * Math.pow(0.5 + 0.5 * Math.cos((an - 0.05) * 26), 3) * rim : 0;
    const brow = an > 1.05 ? 0.03 * Math.cos((an - 1.3) * 20) * rim : 0;
    return 1 + 0.1 * Math.max(0, d[2]) * Math.abs(d[0]) * 2 - 0.16 * Math.max(0, -d[2]) * Math.pow(Math.abs(d[0]), 1.2) + teeth + brow + (d[1] < 0 ? 0.35 * d[1] : 0) + 0.02 * Math.cos(d[0] * 13) * Math.max(0, d[1]);
  });
  // the mouth: two plates that close it like doors
  for (const s of [-1, 1]) b.blob([s * 0.055, 0.15, 0.315], [0.05, 0.06, 0.03], 8, () => dark(shell, 0.7));
  const limb = (path: V3[], radius: (t: number) => [number, number], sides: number, color: (t: number) => RGB, sway: (t: number) => number, ph: number, per = 4) => {
    const pts: V3[] = [], ts: number[] = [];
    for (let k = 0; k < path.length - 1; k++) for (let q = 0; q < per; q++) { const f = q / per; pts.push([0, 1, 2].map((c) => path[k][c] + (path[k + 1][c] - path[k][c]) * f) as V3); ts.push((k + f) / (path.length - 1)); }
    pts.push(path[path.length - 1]); ts.push(1);
    const at = (t: number) => ts[Math.round(t * (ts.length - 1))];
    b.tube(pts, (t) => radius(at(t)), sides, (t) => color(at(t)), (t) => sway(at(t)), ph);
  };
  for (const s of [-1, 1]) {
    b.tube([[s * 0.13, 0.27, 0.27], [s * 0.145, 0.35, 0.32], [s * 0.15, 0.39, 0.335]], (t) => 0.02 + 0.008 * t, 8, () => dark(shell, 0.85));
    b.blob([s * 0.152, 0.415, 0.34], [0.034, 0.04, 0.034], 10, (d) => (d[1] > 0.72 && d[2] > -0.2 ? [0.5, 0.5, 0.55] : BLACK));
    b.tube([[s * 0.05, 0.22, 0.34], [s * 0.07, 0.25, 0.43], [s * 0.1, 0.25, 0.49]], (t) => 0.009 * (1 - 0.7 * t), 4, () => pale);
    // the arm, then the hand: a swollen palm with a fixed finger and a hinged one, both bent and toothed
    const k = s > 0 ? 1 : 0.86, ph = 0.3 * s;
    limb([[s * 0.32, 0.18, 0.2], [s * 0.54, 0.24, 0.32], [s * 0.56, 0.22, 0.44], [s * 0.47, 0.2, 0.52]], (t) => { const j = Math.abs(Math.sin(t * 3 * Math.PI)); return [0.05 + 0.03 * j, 0.05 + 0.022 * j]; }, 10, () => dark(claw, 0.88), (t) => 0.12 * t, ph, 4);
    const from = b.count;
    b.blob([0, 0, 0.13], [0.09, 0.115, 0.17], 18, (d) => mixRgb(dark(claw, 0.85 + 0.25 * d[1]), pale, sm(-0.2, -0.8, d[1])), (d) => 1 + 0.12 * d[1] * (1 - d[2]) - 0.12 * Math.max(0, d[2]), 0.18, ph);
    const finger = (up: number, col: RGB) => {
      const P: V3[] = [], n = 9;
      for (let i = 0; i <= n; i++) { const t = i / n; P.push([0, up * (0.055 + 0.055 * Math.sin(t * 2.7) - 0.05 * t), 0.24 + 0.2 * t]); }
      b.tube(P, (t) => [0.036 * (1 - 0.82 * t * t), 0.042 * (1 - 0.8 * t * t)], 9, (t) => mixRgb(col, tip, sm(0.55, 0.8, t)), () => 0.18, ph);
      for (let i = 2; i < 7; i += 2) b.blob([0, P[i][1] - up * 0.036 * (1 - 0.7 * (i / n)), P[i][2]], [0.012, 0.016, 0.015], 5, () => [1.1, 1.04, 0.9], undefined, 0.18, ph);
    };
    finger(1, dark(claw, 0.95)); finger(-1, mixRgb(claw, pale, 0.5));
    b.transform(from, { x: s * 0.46, y: 0.17, z: 0.5, yaw: -s * 0.55, scale: k, tiltX: 0.1 });
    // four walking legs: a flat thigh out and up, a short knee, then down to a dark point
    for (let q = 0; q < 4; q++) {
      const z = 0.17 - q * 0.115, reach = [0.8, 0.9, 0.88, 0.74][q], fan = [0.12, 0.0, -0.13, -0.26][q], phase = ((q % 2) * 0.5 + (s > 0 ? 0 : 0.5) + q * 0.07) % 1;
      const P = (f: number, y: number): V3 => [s * (0.36 + (reach - 0.36) * f), y, z + fan * f];
      limb([P(0, 0.17), P(0.45, 0.335), P(0.62, 0.32), P(0.85, 0.15), P(1, 0.0)], (t) => {
        const seg = t * 4, f = seg - Math.floor(Math.min(3.999, seg)), i = Math.min(3, Math.floor(seg)), w = [0.05, 0.04, 0.034, 0.02][i] * (0.72 + 0.4 * Math.sin(Math.PI * f)) * (i === 3 ? 1 - 0.85 * f : 1);
        return [w * 0.62 + 0.002, w + 0.002];
      }, 7, (t) => mixRgb(mixRgb(dark(shell, 0.92), pale, 0.35 * sm(0.4, 0.75, t)), tip, sm(0.86, 0.97, t)), (t) => t, phase, 3);
    }
  }
  return b.build();
}

/** A shrimp or lobster one unit long, facing +Z: head shield, six tail rings overlapping like tiles, a fan, feelers and small legs. */
export function shrimp(o: { body: RGB; stripe?: RGB; stout: number; feelers: number; spots?: boolean }): THREE.BufferGeometry {
  const b = new Builder(), k = o.stout, SEG = 6, edge = 0.44;
  // where the back runs: the shield almost level, the tail curling down
  const rib: number[] = [];
  for (let i = 0; i <= 10; i++) rib.push((i / 10) * edge);
  for (let q = 0; q < SEG; q++) { const a = edge + ((1 - edge) * q) / SEG, w = (1 - edge) / SEG; rib.push(a + w * 0.02, a + w * 0.45, a + w * 0.96); }
  const spine = (t: number): V3 => [0, 0.235 + 0.035 * Math.sin(Math.min(1, t * 1.6) * Math.PI) - 0.21 * Math.pow(Math.max(0, (t - 0.42) / 0.58), 1.8), 0.44 - 0.94 * t + 0.05 * Math.pow(t, 3)];
  const girth = (t: number) => {
    if (t < edge) { const f = t / edge; return 0.012 + 0.108 * Math.pow(Math.sin(Math.min(1, f * 1.2 + 0.02) * Math.PI * 0.5), 0.62) - 0.01 * f; }
    const q = Math.min(SEG - 1e-6, ((t - edge) / (1 - edge)) * SEG), f = q - Math.floor(q);
    return (0.108 - 0.058 * (q / SEG)) * (0.9 + 0.13 * f);                                           // each ring widens backwards over the next
  };
  b.tube(rib.map(spine), (u) => { const t = rib[Math.round(u * (rib.length - 1))], g = girth(t) * k; return [g * 0.88, g * 1.06]; }, 16, (u, a) => {
    const t = rib[Math.round(u * (rib.length - 1))], top = -Math.sin(a * TAU), tail = t > edge, f = tail ? (((t - edge) / (1 - edge)) * SEG) % 1 : 0;
    let c: RGB = dark(o.body, (tail ? 0.62 + 0.45 * sm(0, 0.4, f) : 0.95 - 0.2 * band(t, edge * 0.55, edge * 0.62, 0.02)) * (0.88 + 0.2 * top));
    if (top < -0.5) c = mixRgb(c, [1.1, 0.95, 0.8], 0.35);
    if (o.stripe) c = mixRgb(c, o.stripe, 1 - sm(0.2, 0.34, Math.abs(Math.cos(a * TAU))) > 0.5 && top > 0 ? 1 : 0);
    if (o.spots) { if (tail && f > 0.85) c = mixRgb(c, [1.15, 1.0, 0.7], 0.4); }
    return c;
  }, (u) => (u > 0.6 ? 0.1 * (u - 0.6) : 0));
  b.tube([[0, 0.25, 0.36], [0, 0.29, 0.48], [0, 0.32, 0.62]], (t) => [0.012 * k * (1 - t), 0.026 * k * (1 - t)], 6, () => dark(o.body, 1.1));       // the sword between the eyes
  if (k > 1.2) for (let q = 0; q < 14; q++) { const s = q % 2 ? 1 : -1, t = 0.08 + 0.33 * (q / 14), p = spine(t), g = girth(t) * k, h = 0.45 + 0.2 * ((q * 7) % 3); b.tube([[s * g * 0.75 * h, p[1] + g * Math.sqrt(1 - h * h * 0.6), p[2]], [s * g * 0.95 * h, p[1] + g * 1.05 + 0.03, p[2] + 0.045]], (u) => 0.013 * (1 - u) + 0.001, 5, (u) => mixRgb(dark(o.body, 0.9), [1.2, 1.05, 0.8], u)); }
  const blade = (s: number, len: number, wide: number, turn: number, drop: number) => {
    const e = spine(1);
    b.sheet(5, 7, (j, i) => {
      const t = j / 4, q = (i / 6) * 2 - 1, w = wide * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, t - 0.55) / 0.5, 2.2))) * (0.45 + 0.55 * sm(0, 0.5, t)), l = len * (t - 0.12 * q * q * t), x = Math.sin(turn) * l + Math.cos(turn) * q * w, z = -Math.cos(turn) * l + Math.sin(turn) * q * w;
      return b.vert([s * x, e[1] - drop * t + 0.012 * (1 - q * q), e[2] + z], mixRgb(dark(o.body, 0.85 + 0.25 * (i % 2)), [1.2, 1.1, 0.95], 0.55 * sm(0.75, 1, t) + (o.spots && j === 2 ? 0.3 : 0)), 0.08);
    });
  };
  blade(1, 0.15 * Math.sqrt(k), 0.035 * k, 0, 0.0);
  for (const s of [-1, 1]) {
    blade(s, 0.16 * Math.sqrt(k), 0.036 * k, 0.45, 0.012); blade(s, 0.15 * Math.sqrt(k), 0.038 * k, 0.95, 0.022);
    b.tube([[s * 0.035 * k, 0.265, 0.4], [s * 0.06 * k, 0.285, 0.44]], () => 0.012 * Math.sqrt(k), 6, () => dark(o.body, 0.9));
    b.blob([s * 0.068 * k, 0.292, 0.452], [0.022, 0.024, 0.022], 9, (d) => (d[1] > 0.7 ? [0.6, 0.6, 0.65] : BLACK));
    // feelers: two long ones sweeping back, two short pairs forward
    const F = o.feelers, path: V3[] = [];
    for (let q = 0; q <= 14; q++) { const t = q / 14; path.push([s * (0.05 * k + 0.3 * F * t + 0.12 * F * t * t), 0.22 + 0.24 * F * Math.sin(t * 2.2), 0.42 + 0.36 * F * t - 0.52 * F * t * t]); }
    b.tube(path, (t) => ((k > 1.2 ? 0.02 : 0.009) * k) * Math.pow(1 - t, k > 1.2 ? 1.6 : 0.8) + 0.0025, 6, (t) => (o.stripe ? dark(o.stripe, 0.95) : dark(o.body, 1.2 - 0.25 * (Math.floor(t * 14) % 2))), (t) => t * t * 0.9, s * 0.25 + 0.3, false);
    for (const e of [0.7, 1.15]) b.tube([[s * 0.03, 0.23, 0.44], [s * 0.05 * e, 0.27, 0.54], [s * 0.13 * e, 0.29 * e, 0.68]], (t) => 0.006 * (1 - 0.6 * t) + 0.0015, 4, () => dark(o.body, 1.2), (t) => 0.4 * t, 0.7, false);
    // five walking legs with a knee, and the small paddles under the tail
    for (let q = 0; q < 5; q++) {
      const z = 0.31 - q * 0.075, ph = ((q % 2) * 0.5 + (s > 0 ? 0 : 0.5)) % 1, w = 0.012 * k * (q === 0 && k > 1.2 ? 1.6 : 1);
      b.tube([[s * 0.045 * k, 0.17, z], [s * (0.1 + 0.035 * k), 0.17, z + 0.015], [s * (0.135 + 0.045 * k), 0.13, z + 0.02], [s * (0.15 + 0.055 * k), 0.06, z + 0.03], [s * (0.155 + 0.06 * k), 0.0, z + 0.045]], (t) => w * (1 - 0.72 * t) * (1 + 0.25 * Math.sin(t * 12.6)), 6, (t) => (o.stripe && t > 0.55 ? o.stripe : dark(mixRgb(o.body, [1.2, 1.0, 0.8], 0.25 * (Math.floor(t * 5) % 2)), 0.95)), (t) => t, ph, false);
    }
    for (let q = 0; q < 4; q++) { const p = spine(0.52 + q * 0.11), g = girth(0.52 + q * 0.11) * k; b.fan([[s * g * 0.5, p[1] - g * 0.8, p[2]], [s * g * 0.75, p[1] - g * 1.35, p[2] + 0.02], [s * g * 0.6, p[1] - g * 1.65, p[2] - 0.02], [s * g * 0.35, p[1] - g * 1.3, p[2] - 0.035]], (i) => mixRgb(o.body, [1.2, 1.1, 1.0], i ? 0.4 : 0), (i) => (i ? 0.3 : 0), q * 0.2); }
  }
  return b.build();
}
