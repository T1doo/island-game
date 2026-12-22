import type { GameAssets } from '../core/Assets';
import { BROOK } from './Lake';

/**
 * The beds of the mountain stream and of the river, reworked on the loaded data before the world is built from it (after
 * applyWest). The baked beds go down in steps with corners, start out of nowhere on the slope and end behind a bar of
 * sand; here the levels are rounded off, the spring gets its basin and the river its way across the beach into the sea.
 * The water itself is drawn from the same lines in Waterworks.ts.
 */

/** Where the stream wells up: the foot of the spring rocks (`yaw`: the way the water leaves them) and the basin below. */
export const SPRING = { x: 65.0, z: -146.0, yaw: Math.atan2(-0.42, 0.91), lip: 0.62, basin: { x: 64.1, z: -143.9, r: 1.9, level: 107.45 } };

/** A point of a water course: x, level, z, width. */
type Pt = number[];
/** From here on the river runs over the beach: its own line, level and width, down to the swash. */
const BEACH: Pt[] = [
  [319.3, 1.25, 271.3, 6.5], [323.1, 1.0, 278.6, 6.6], [326.4, 0.8, 285.7, 7], [329.2, 0.64, 292.6, 7.6], [331.6, 0.5, 299, 8.6],
  [334.2, 0.36, 304.8, 10.4], [337.4, 0.23, 310.2, 13], [340.6, 0.12, 315, 16.5], [343.4, 0.02, 319.6, 21], [345.6, -0.1, 324, 25],
];

const smooth = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const ripple = (x: number, z: number): number => Math.sin(x * 0.9 + 1.7 * Math.sin(z * 0.37)) * 0.5 + Math.sin(z * 0.61 - x * 0.43 + 2) * 0.5;

/** A curve through all points, one every `step` metres. */
export function resample(p: readonly Pt[], step: number): Pt[] {
  const out: Pt[] = [], last = p.length - 1;
  for (let i = 0; i < last; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(last, i + 2)], n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[2] - b[2]) / step));
    for (let q = 0; q < n; q++) {
      const t = q / n;
      out.push(b.map((v, k) => (k === 1 ? v + (c[1] - v) * t       // (the level may not overshoot)
        : 0.5 * (2 * v + (c[k] - a[k]) * t + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * t * t + (3 * v - a[k] - 3 * c[k] + d[k]) * t * t * t))));
    }
  }
  out.push([...p[last]]);
  return out;
}

/** Averages value `k` of a line over about `reach` metres to both sides. */
export function soften(p: Pt[], k: number, reach: number): void {
  const at = [0];
  for (let i = 1; i < p.length; i++) at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]));
  const was = p.map((q) => q[k]);
  for (let i = 0; i < p.length; i++) {
    const r = Math.min(reach, at[i] - at[0] + 1e-3, at[p.length - 1] - at[i] + 1e-3);
    let sum = 0, n = 0;
    for (let j = i; j >= 0 && at[i] - at[j] <= r; j--) { const w = 1 - (at[i] - at[j]) / (r * 1.001); sum += was[j] * w; n += w; }
    for (let j = i + 1; j < p.length && at[j] - at[i] <= r; j++) { const w = 1 - (at[j] - at[i]) / (r * 1.001); sum += was[j] * w; n += w; }
    p[i][k] = sum / n;
  }
}

/** The brook in the western forest; its bed is dug in West.ts. */
const forest: Pt[] = BROOK.map(([x, z, w]) => [x, 0, z, w + 0.5]);

interface Near { d: number; i: number; t: number }
/** For every cell of a grid (origin -half + off, spacing `unit`) within `reach` of the line: the nearest place on it. */
function alongLine(p: readonly Pt[], half: number, unit: number, off: number, n: number, reach: (i: number) => number): Map<number, Near> {
  const map = new Map<number, Near>();
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = dx * dx + dz * dz || 1, R = reach(i);
    const lo = (v: number) => Math.max(0, Math.floor((v - R + half) / unit - off)), hi = (v: number) => Math.min(n - 1, Math.ceil((v + R + half) / unit - off));
    for (let r = lo(Math.min(a[2], b[2])); r <= hi(Math.max(a[2], b[2])); r++) for (let c = lo(Math.min(a[0], b[0])); c <= hi(Math.max(a[0], b[0])); c++) {
      const x = -half + (c + off) * unit, z = -half + (r + off) * unit, t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[2]) * dz) / l)), d = Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z);
      if (d > R) continue;
      const k = r * n + c, had = map.get(k);
      if (!had || d < had.d) map.set(k, { d, i, t });
    }
  }
  return map;
}
const mixAt = (p: readonly Pt[], q: Near, k: number): number => p[q.i][k] + (p[Math.min(p.length - 1, q.i + 1)][k] - p[q.i][k]) * q.t;

export function applyStreams(assets: GameAssets): void {
  const { meta, height: h } = assets, { n, size } = meta, half = size / 2, cell = size / (n - 1);

  // ---- the river: the same bed, its steps drawn out into slopes; from the edge of the palms on a new, shallow one to the sea
  const was = resample(meta.river.filter((p) => p[1] > -0.2), 1), bend = was.findIndex((p) => p[2] > BEACH[0][2]);
  const river = [...was.slice(0, bend).map((p) => [...p]), ...resample(BEACH, 1)];
  const before = river.map((p, i) => (i < bend ? p[1] : NaN));
  soften(river, 1, 9);
  soften(river, 3, 5);
  const top = river[0][1];
  for (let i = 0; i < river.length; i++) { river[i][1] = Math.min(top, i > 0 ? river[i - 1][1] : top, river[i][1]); }
  for (const [k, q] of alongLine(river, half, cell, 0, n, (i) => river[i][3] / 2 + 8)) {
    const x = -half + (k % n) * cell, z = -half + Math.floor(k / n) * cell, w = mixAt(river, q, 3) / 2, level = mixAt(river, q, 1);
    const beach = smooth(262, 274, z);
    if (beach < 1 && q.i + 1 < bend) h[k] += (level - (before[q.i] + (before[q.i + 1] - before[q.i]) * q.t)) * (1 - smooth(w, w + 4, q.d)) * (1 - beach);
    if (beach > 0) {
      // Across the sand: a flat, braided bed that stays just above the sea, so that the river itself runs over it down to the
      // swash and the sea does not stand in the channel; the banks are worn low.
      const deep = 0.62 - 0.44 * smooth(276, 306, z) - 0.09 * smooth(306, 318, z), u = Math.min(1, q.d / Math.max(w, 1));
      const bed = Math.max(level - deep * (1 - u * u) - 0.07 * ripple(x, z) * smooth(284, 300, z), z < 319 ? 0.045 - 0.05 * smooth(312, 319, z) : -9);
      const out = q.d - w, bank = level + 0.04 + Math.max(0, out) * 0.05 + out * out * 0.028 * (out > 0 ? 1 : 0);
      const y = out < 0 ? bed : Math.min(bank, h[k] + (bank - h[k]) * (1 - smooth(5, 8, out)));
      const was = h[k];
      // (what was dug below the sea before is filled up; past the waterline the shore keeps its own shape)
      h[k] = was + (Math.max(y, out < 0 ? y : Math.min(was, y)) - was) * beach * (1 - smooth(316, 322, z)) * (1 - smooth(6, 8, out));
    }
  }
  meta.river = river.filter((_, i) => i % 3 === 0 || i === river.length - 1);

  // ---- the mountain stream: a basin under the spring; its first chute leaves from there
  const b = SPRING.basin, upper = meta.upper.filter((p) => Math.hypot(p[0] - b.x, p[2] - b.z) > 1.3 && p[2] > b.z - 0.5);
  for (let r = -5; r <= 5; r++) for (let c = -5; c <= 5; c++) {
    const i = Math.round((b.x + half) / cell) + c, j = Math.round((b.z + half) / cell) + r, x = -half + i * cell, z = -half + j * cell, k = j * n + i, d = Math.hypot(x - b.x, z - b.z);
    if (d < b.r + 1.6) h[k] += (Math.min(h[k], b.level - 0.55 * (1 - (d / b.r) ** 2) + 0.12 * Math.max(0, d - b.r)) - h[k]) * (1 - smooth(b.r, b.r + 1.6, d));
  }
  meta.upper = [[SPRING.x - 0.15, b.level, SPRING.z + 0.7, 1.4], [b.x, b.level, b.z, 3.2], [b.x - 0.45, b.level - 0.02, b.z + 0.95, 2.2], ...upper.map((p) => [p[0], Math.min(p[1], b.level - 0.4), p[2], p[3]])];

  // a level sill where it goes over the edge of the big fall, so that it leaves in its full width
  const f = meta.landmarks.fall;
  for (let j = Math.floor((f.z - 8 + half) / cell); j < (f.z + 5 + half) / cell; j++) for (let i = Math.floor((f.x - 7 + half) / cell); i < (f.x + 7 + half) / cell; i++) {
    const dx = -half + i * cell - f.x, dz = -half + j * cell - f.z, along = dx * f.dirX + dz * f.dirZ, side = Math.abs(dz * f.dirX - dx * f.dirZ), k = j * n + i;
    h[k] += (Math.min(h[k], f.top - 0.5) - h[k]) * (1 - smooth(2.1, 3.6, side)) * smooth(-6, -4, along) * (1 - smooth(1.2, 2.6, along));
  }

  paintBed(assets);
  plant(assets);
  moisten(assets);
}

/** The bed of the river, seen through clear water: gravel with tongues of sand in it, all sand towards the beach. */
function paintBed(assets: GameAssets): void {
  const { meta, splat: sp, mapSize: m } = assets, half = meta.size / 2, px = meta.size / m;
  for (const [line, sandy] of [[meta.river, 1], [forest, 0.25]] as const) for (const [k, q] of alongLine(line, half, px, 0.5, m, (i) => line[i][3] / 2 + 1.5)) {
    const x = -half + (k % m + 0.5) * px, z = -half + (Math.floor(k / m) + 0.5) * px, w = 1 - smooth(-0.6, 0.7, q.d - mixAt(line, q, 3) / 2 + 0.35 * ripple(x, z)), o = k * 4;
    const sand = Math.max(sandy * smooth(0.1, 0.75, 0.5 * ripple(x * 0.33, z * 0.33) + 0.5 * ripple(x * 0.8 + 9, z * 0.8)), smooth(228, 262, z + 9 * ripple(x * 0.5, z * 0.5)));
    sp[o] += (235 * sand - sp[o]) * w; sp[o + 1] += (70 * (1 - sand) - sp[o + 1]) * w; sp[o + 2] += (225 * (1 - sand) - sp[o + 2]) * w;
  }
  // the bed of the plunge pool
  const { x: cx, z: cz, r, level } = meta.landmarks.pool, cell = meta.size / (meta.n - 1);
  for (let j = Math.floor((cz - r - 6 + half) / px); j < (cz + r + 6 + half) / px; j++) for (let i = Math.floor((cx - r - 6 + half) / px); i < (cx + r + 6 + half) / px; i++) {
    const x = -half + (i + 0.5) * px, z = -half + (j + 0.5) * px, y = assets.height[Math.round((z + half) / cell) * meta.n + Math.round((x + half) / cell)], w = 1 - smooth(-0.35, 0.12, y - level + 0.1 * ripple(x, z)), o = (j * m + i) * 4;
    const sand = 0.8 * smooth(0.2, 0.8, 0.5 * ripple(x * 0.4, z * 0.4) + 0.5 * ripple(x * 0.9 + 9, z * 0.9));
    sp[o] += (235 * sand - sp[o]) * w; sp[o + 1] += (60 * (1 - sand) - sp[o + 1]) * w; sp[o + 2] += (225 * (1 - sand) - sp[o + 2]) * w;
  }
}

/** Nothing grows in the current any more; stones and ferns gather along it. */
function plant(assets: GameAssets): void {
  const { meta, height: h, veg } = assets, half = meta.size / 2, cell = meta.size / (meta.n - 1), C = 8;
  const at = (x: number, z: number) => h[Math.round((z + half) / cell) * meta.n + Math.round((x + half) / cell)];
  const cells = new Map<number, Pt[]>(), key = (x: number, z: number) => Math.floor(x / C + 200) * 1000 + Math.floor(z / C + 200);
  for (const line of [resample(meta.river, 1.5), resample(meta.upper, 0.8)]) for (const p of line) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = key(p[0] + a * C, p[2] + b * C), l = cells.get(k); if (l) l.push(p); else cells.set(k, [p]); }
  /** Metres to the water's edge, negative in the stream. */
  const edge = (x: number, z: number) => { let e = 99; for (const p of cells.get(key(x, z)) ?? []) e = Math.min(e, Math.hypot(p[0] - x, p[2] - z) - p[3] / 2); return e; };
  let seed = 4711;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  const lists: Record<string, number[]> = {}, stone = /^rock/;
  for (const [type, info] of Object.entries(meta.veg)) {
    const l: number[] = lists[type] = [], start = info.offset / 4;
    for (let k = start; k < start + info.count * 4; k += 4) {
      const x = veg[k], z = veg[k + 1], e = edge(x, z);
      if (e < (stone.test(type) ? (z > 262 ? 0.5 : -0.4) : 0.35) || Math.hypot(x - SPRING.x, z - SPRING.z) < 3.4 && e < 90) continue;
      l.push(x, z, veg[k + 2], veg[k + 3]);
    }
  }
  const scatter = (line: Pt[], stones: number, ferns: number) => {
    for (let i = 0; i < stones + ferns; i++) {
      const p = line[Math.floor(rnd() * (line.length - 1))], q = line[Math.min(line.length - 1, line.indexOf(p) + 1)], l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1, sd = rnd() < 0.5 ? -1 : 1, fern = i >= stones;
      const off = (p[3] / 2 + (fern ? 0.9 + rnd() * 1.6 : -0.25 + rnd() * 0.8)) * sd, x = p[0] - (q[2] - p[2]) / l * off, z = p[2] + (q[0] - p[0]) / l * off, up = at(x, z) - p[1];
      if (p[2] > 262 || Math.hypot(x - 102, z - 12) < 16 || Math.hypot(x - 90, z - 8) < 9 || up > (fern ? 2.2 : 0.7) || up < (fern ? 0.15 : -0.8) || edge(x, z) < (fern ? 0.5 : -0.5)) continue;
      const type = fern ? (rnd() < 0.7 ? 'fern' : 'tropic') : rnd() < 0.7 ? 'rockA' : 'rockB';
      lists[type]?.push(x, z, rnd() * 6.283, fern ? 0.55 + rnd() * 0.5 : type === 'rockA' ? 0.35 + rnd() * 0.55 : 0.16 + rnd() * 0.2);
    }
  };
  scatter(meta.upper, 90, 90);
  scatter(meta.river, 130, 60);
  const packed = new Float32Array(Object.values(lists).reduce((s, l) => s + l.length, 0)), info: typeof meta.veg = {};
  let o = 0;
  for (const [type, l] of Object.entries(lists)) { packed.set(l, o); info[type] = { ...meta.veg[type], offset: o * 4, count: l.length / 4 }; o += l.length; }
  assets.veg = packed; meta.veg = info;
}

/** Wet ground beside running water: the free fourth channel of the aux map (255: dry). Terrain.ts darkens it and lets it shine. */
function moisten(assets: GameAssets): void {
  const { meta, aux, mapSize: m, height: h } = assets, half = meta.size / 2, px = meta.size / m, cell = meta.size / (meta.n - 1);
  const ground = (x: number, z: number) => h[Math.round((z + half) / cell) * meta.n + Math.round((x + half) / cell)];
  for (const line of [meta.river, meta.upper, forest.map(([x, , z, w]) => [x, ground(x, z) + 0.3, z, w])]) for (const [k, q] of alongLine(line, half, px, 0.5, m, (i) => line[i][3] / 2 + 2.6)) {
    const x = -half + (k % m + 0.5) * px, z = -half + (Math.floor(k / m) + 0.5) * px, out = q.d - mixAt(line, q, 3) / 2, up = ground(x, z) - mixAt(line, q, 1);
    const wet = (1 - smooth(0.2, 1.9 + 0.5 * ripple(x * 2, z * 2), out)) * (1 - smooth(0.35, 1.5, up));
    aux[k * 4 + 3] = Math.min(aux[k * 4 + 3], 255 * (1 - wet));
  }
  // the cliff behind the big fall, and round where it lands
  const f = meta.landmarks.fall;
  for (let j = Math.floor((f.z - 6 + half) / px); j < (f.z + 14 + half) / px; j++) for (let i = Math.floor((f.x - 14 + half) / px); i < (f.x + 14 + half) / px; i++) {
    const dx = -half + (i + 0.5) * px - f.x, dz = -half + (j + 0.5) * px - f.z, along = dx * f.dirX + dz * f.dirZ, side = Math.abs(dz * f.dirX - dx * f.dirZ);
    const wide = f.width * 0.5 + 1 + Math.max(0, along) * 0.35 + ripple(dx * 1.3, dz * 1.3) * 0.8, wet = (1 - smooth(wide, wide + 2.4, side)) * smooth(-2.5, 0, along);
    const k = (j * m + i) * 4 + 3;
    aux[k] = Math.min(aux[k], 255 * (1 - wet));
  }
}
