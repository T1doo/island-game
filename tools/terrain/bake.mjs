// Bakes the island: heightmap, splat/aux maps, zones, vegetation placement, landmarks, minimap.
// Run: npm run bake   → writes public/data/*
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { makeNoise, mulberry32, clamp, lerp, smoothstep, smin, smax, resample, edt } from './noise.mjs';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../public/data');
fs.mkdirSync(OUT, { recursive: true });

const N = 1025;            // height samples per side
const SIZE = 1600;         // world metres per side
const HALF = SIZE / 2;
const CELL = SIZE / (N - 1);
const H_MIN = -40, H_MAX = 200;
const noise = makeNoise(20261213);
const noiseB = makeNoise(777);
const rnd = mulberry32(4242);

const idx = (i, j) => j * N + i;
const wx = (i) => -HALF + i * CELL;
const wz = (j) => -HALF + j * CELL;
const gi = (x) => (x + HALF) / CELL;

// ---------------------------------------------------------------- authored layout
const PEAK = { x: 60, z: -200, h: 178, r: 305 };
const PLATEAU = { x: -350, z: -190, r: 215, h: 40 };
const BAY = { x: -20, z: 388, rx: 250, rz: 165 };
const LAGOON = { x: -440, z: 265, r: 115 };
const CLEARING = { x: -80, z: 95, r: 42 };
const POOL0 = { x: 15, z: -55, r: 17 };

const ell = (x, z, cx, cz, rx, rz) => 1 - ((x - cx) / rx) ** 2 - ((z - cz) / rz) ** 2;
const ang = (dx, dz) => { let a = Math.atan2(dz, dx) * 180 / Math.PI; if (a < 0) a += 360; return a; };

function landMask(x, z) {
  let m = ell(x, z, 0, -20, 480, 360);
  m = smax(m, ell(x, z, 330, 60, 230, 262), 0.18);
  m = smax(m, ell(x, z, -330, -180, 245, 200), 0.18);
  m = smin(m, -ell(x, z, BAY.x, BAY.z, BAY.rx, BAY.rz) * 0.9, 0.12);
  m += 0.07 * noise.fbm(x / 210, z / 210, 4) + 0.022 * noise.fbm(x / 48 + 40, z / 48, 3);
  // lagoon sandbar (arc) and islet
  const dx = x - LAGOON.x, dz = z - LAGOON.z, r = Math.hypot(dx, dz), a = ang(dx, dz);
  if (a > 52 && a < 304) {
    const endFade = smoothstep(52, 66, a);
    const w = (7.5 + 3.5 * noise.simplex(a / 23, 3.3)) * endFade;
    const rr = LAGOON.r + 7 * noise.simplex(a / 40, 9.1);
    m = Math.max(m, (w - Math.abs(r - rr)) / 60);
  }
  m = Math.max(m, ell(x, z, LAGOON.x + 12, LAGOON.z - 8, 15, 12) * 0.2);
  return m;
}

console.time('mask+sdf');
const land = new Uint8Array(N * N), sea = new Uint8Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const l = landMask(wx(i), wz(j)) > 0 ? 1 : 0;
  land[idx(i, j)] = l; sea[idx(i, j)] = 1 - l;
}
const dSea = edt(sea, N), dLand = edt(land, N);
const coast = new Float32Array(N * N); // +inland metres, -offshore metres
for (let k = 0; k < N * N; k++) coast[k] = land[k] ? (dSea[k] - 0.5) * CELL : -(dLand[k] - 0.5) * CELL;
console.timeEnd('mask+sdf');

function bilinear(arr, x, z) {
  const fx = clamp(gi(x), 0, N - 1.001), fz = clamp(gi(z), 0, N - 1.001);
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  const a = arr[idx(i, j)], b = arr[idx(i + 1, j)], c = arr[idx(i, j + 1)], d = arr[idx(i + 1, j + 1)];
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

// ---------------------------------------------------------------- zone weights used by several stages
const bayW = (x, z) => smoothstep(-0.9, 0.1, ell(x, z, BAY.x, BAY.z - 30, BAY.rx + 60, BAY.rz + 60));
const eastW = (x, z) => smoothstep(330, 520, x) * smoothstep(330, 200, Math.abs(z - 70));
const lagoonW = (x, z) => smoothstep(LAGOON.r + 25, LAGOON.r - 15, Math.hypot(x - LAGOON.x, z - LAGOON.z));
const plateauW = (x, z) => smoothstep(1, 0.25, Math.hypot(x - PLATEAU.x, z - PLATEAU.z) / PLATEAU.r);
const northW = (x, z) => smoothstep(-200, -330, z) * smoothstep(-260, -120, x);

function beachWidth(x, z) {
  let bw = 17 + 6 * noise.fbm(x / 120, z / 120, 2);
  bw = lerp(bw, 40, bayW(x, z));
  bw = lerp(bw, 58, eastW(x, z));
  bw = lerp(bw, 5, plateauW(x, z));
  bw = lerp(bw, 6, northW(x, z));
  return bw;
}

function mountain(x, z) {
  const dx = x - PEAK.x, dz = z - PEAK.z, r = Math.hypot(dx, dz);
  const R = PEAK.r * (1 + 0.16 * noise.fbm(x / 260 + 5, z / 260, 3));
  const t = clamp(1 - r / R, 0, 1);
  if (t <= 0) return 0;
  const ridge = noise.ridged(x / 150 + 3.1, z / 150 - 1.7, 5);
  let h = PEAK.h * Math.pow(t, 1.5) * (0.8 + 0.5 * ridge);
  h += 13 * noise.fbm(x / 70, z / 70, 4) * Math.pow(t, 0.8);
  h += 2.2 * noise.fbm(x / 14, z / 14, 3) * smoothstep(0.25, 0.7, t); // craggy detail high up
  // summit: guarantee a single small flat top
  const top = PEAK.h * 1.0 + 8;
  h = lerp(h, top, smoothstep(30, 5, r) * 0.9);
  return h;
}

function naturalHeight(x, z, c) {
  const bw = beachWidth(x, z);
  if (c < 0) {
    const d = -c;
    const bw_ = bayW(x, z), lw = lagoonW(x, z);
    const s1 = lerp(0.07, 0.04, bw_);        // near-shore slope
    const shelf = lerp(26, 55, bw_);
    let depth = d < shelf ? s1 * d : s1 * shelf + (d - shelf) * 0.13;
    depth = 38 * (1 - Math.exp(-depth / 38));
    depth += 0.5 * noise.fbm(x / 35, z / 35, 3) * smoothstep(6, 40, d);
    depth += 0.12 * noise.simplex(x / 6, z / 6) * smoothstep(1, 8, d); // sand ripples
    if (lw > 0) depth = lerp(depth, Math.min(depth, 1.5 + 0.7 * noise.fbm(x / 30, z / 30, 2)), lw);
    return -Math.max(0.02, depth);
  }
  // beach
  const tb = clamp(c / bw, 0, 1);
  const beachTop = 0.9 + bw * 0.03;
  let h = beachTop * (1 - (1 - tb) ** 1.6);
  h += 0.10 * noise.simplex(x / 7, z / 7) * tb;
  if (c > bw) {
    const ci = c - bw;
    const pw = plateauW(x, z), nw = northW(x, z);
    const inland = smoothstep(0, 120, ci);
    h += 10.5 * inland + ci * 0.014;
    h += 10 * noise.fbm(x / 170 + 9, z / 170, 4) * smoothstep(10, 150, ci);
    h += 1.3 * noise.fbm(x / 38, z / 38, 3) * smoothstep(0, 50, ci);
    h += 0.35 * noise.fbm(x / 9, z / 9, 2) * smoothstep(0, 20, ci);
    // windy cliffs plateau: rises sharply right behind the shore
    h += PLATEAU.h * pw * smoothstep(0, 26, ci) * (0.85 + 0.25 * noise.fbm(x / 90, z / 90, 3));
    // northern sea cliffs
    h += 14 * nw * smoothstep(0, 18, ci);
    h += mountain(x, z) * smoothstep(0, 30, ci);
    // clearing: gently flatten
    const cl = smoothstep(CLEARING.r + 25, CLEARING.r - 10, Math.hypot(x - CLEARING.x, z - CLEARING.z));
    if (cl > 0) h = lerp(h, 11 + 0.4 * noise.fbm(x / 30, z / 30, 2), cl * 0.85);
  }
  return h;
}

console.time('height');
const H = new Float32Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[idx(i, j)] = naturalHeight(wx(i), wz(j), coast[idx(i, j)]);
console.timeEnd('height');
const hAt = (x, z) => bilinear(H, x, z);
const cAt = (x, z) => bilinear(coast, x, z);

// ---------------------------------------------------------------- helpers to stamp along polylines
// calls fn(i, j, dist, sample) for each grid cell within `radius` of the polyline (nearest sample wins)
function alongPath(samples, radius, fn) {
  const best = new Map();
  const rc = Math.ceil(radius / CELL) + 1;
  for (let k = 0; k < samples.length; k++) {
    const p = samples[k];
    const ci = Math.round(gi(p.x)), cj = Math.round(gi(p.z));
    for (let j = Math.max(0, cj - rc); j <= Math.min(N - 1, cj + rc); j++) for (let i = Math.max(0, ci - rc); i <= Math.min(N - 1, ci + rc); i++) {
      const d = Math.hypot(wx(i) - p.x, wz(j) - p.z);
      if (d > radius) continue;
      const key = idx(i, j), b = best.get(key);
      if (!b || d < b.d) best.set(key, { d, k });
    }
  }
  for (const [key, b] of best) fn(key % N, Math.floor(key / N), b.d, samples[b.k], b.k);
}

// ---------------------------------------------------------------- waterfall pool + river
console.time('river');
const riverCtl = [[POOL0.x + 4, POOL0.z + 10], [38, -22], [72, 2], [118, 22], [160, 62], [196, 110], [232, 158], [276, 206], [314, 262], [338, 312], [352, 360]];
let river = resample(riverCtl, 2);
// bed elevation: monotone descent, slope-limited
{
  const nat = river.map((p) => hAt(p.x, p.z));
  const e = new Float32Array(river.length);
  e[0] = nat[0] - 11;                       // pool is cut into the mountain foot
  for (let k = 1; k < e.length; k++) e[k] = Math.min(e[k - 1] - 0.012 * (river[k].s - river[k - 1].s), nat[k] - 1.3);
  for (let k = e.length - 2; k >= 0; k--) e[k] = Math.min(e[k], e[k + 1] + 0.16 * (river[k + 1].s - river[k].s));
  river.forEach((p, k) => { p.y = e[k]; });
  // cut the polyline where it reaches the sea
  const end = river.findIndex((p) => p.y < -0.6);
  if (end > 0) river = river.slice(0, end + 1);
}
const POOL = { x: POOL0.x, z: POOL0.z, r: POOL0.r, level: 0 };
POOL.level = river[0].y + 0.55;
const riverWidth = (p) => 4.2 + 2.6 * smoothstep(0, 400, p.s) + 0.8 * noise.simplex(p.s / 30, 1.5);
river.forEach((p) => { p.w = riverWidth(p); });

// rock bench behind the pool so the fall is tall regardless of the noise there
{
  const dxp = PEAK.x - POOL.x, dzp = PEAK.z - POOL.z, lp = Math.hypot(dxp, dzp), ux = dxp / lp, uz = dzp / lp;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = wx(i), z = wz(j), dx = x - POOL.x, dz = z - POOL.z;
    const f = dx * ux + dz * uz, sd = Math.abs(-dx * uz + dz * ux);
    if (f < 4 || f > 120 || sd > 80) continue;
    const a = smoothstep(6, 22, f) * smoothstep(78, 22, sd) * smoothstep(120, 60, f);
    const target = POOL.level + 31 + 2.5 * noise.fbm(x / 26, z / 26, 3) + f * 0.06;
    const k = idx(i, j);
    if (target > H[k]) H[k] = lerp(H[k], target, a);
  }
}
// pool amphitheatre: steep wall to the north (towards the peak), open valley to the south-east
{
  const toPeak = Math.atan2(PEAK.z - POOL.z, PEAK.x - POOL.x);
  const R = 110;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = wx(i), z = wz(j), dx = x - POOL.x, dz = z - POOL.z, r = Math.hypot(dx, dz);
    if (r > R) continue;
    const a = Math.atan2(dz, dx);
    const cosN = Math.cos(a - toPeak);
    const wall = smoothstep(-0.35, 0.45, cosN);
    const rim = POOL.r * (1 + 0.12 * noise.simplex(Math.cos(a) * 1.7 + 4, Math.sin(a) * 1.7));
    const k = H[idx(i, j)];
    let allowed;
    if (r < rim) {
      const t = r / rim;
      allowed = POOL.level - 0.35 - 2.6 * (1 - t * t) + 0.25 * noise.simplex(x / 4, z / 4);
    } else {
      const slope = lerp(0.42, 5.5, wall);
      allowed = POOL.level - 0.35 + (r - rim) * slope + 1.2 * noise.fbm(x / 11, z / 11, 3) * smoothstep(0, 8, r - rim) * wall;
    }
    H[idx(i, j)] = smin(k, allowed, 1.2);
  }
}
const lipDir = (() => { const dx = PEAK.x - POOL.x, dz = PEAK.z - POOL.z, l = Math.hypot(dx, dz); return { x: dx / l, z: dz / l }; })();
// river valley
alongPath(river, 48, (i, j, d, p) => {
  const half = p.w / 2;
  const x = wx(i), z = wz(j);
  let allowed;
  if (d < half) allowed = p.y - 0.85 * (1 - (d / half) ** 2) + 0.12 * noise.simplex(x / 2.5, z / 2.5);
  else allowed = p.y + (d - half) * 0.5 + 0.9 * (d - half) * 0.04 * noise.simplex(x / 13, z / 13) + 80 * smoothstep(32, 48, d);
  if (p.y < 0.3 && d >= half) return; // at the mouth let the beach be
  if ((x - POOL.x) * lipDir.x + (z - POOL.z) * lipDir.z > -2 && Math.hypot(x - POOL.x, z - POOL.z) < 110) return; // the pool wall is shaped separately
  H[idx(i, j)] = smin(H[idx(i, j)], allowed, 0.8);
});

// upper stream feeding the waterfall
const lipPos = (() => {
  // walk from the pool towards the peak until the wall top is reached
  for (let r = POOL.r; r < 60; r += 0.5) {
    const x = POOL.x + lipDir.x * r, z = POOL.z + lipDir.z * r;
    const x2 = POOL.x + lipDir.x * (r + 2), z2 = POOL.z + lipDir.z * (r + 2);
    if (hAt(x2, z2) - hAt(x, z) < 1.2 && hAt(x, z) > POOL.level + 12) return { x, z, r };
  }
  return { x: POOL.x + lipDir.x * 26, z: POOL.z + lipDir.z * 26, r: 26 };
})();
const side = { x: -lipDir.z, z: lipDir.x };
const upperCtl = [
  [lipPos.x + lipDir.x * 78 + side.x * 22, lipPos.z + lipDir.z * 78 + side.z * 22],
  [lipPos.x + lipDir.x * 52 + side.x * 14, lipPos.z + lipDir.z * 52 + side.z * 14],
  [lipPos.x + lipDir.x * 30 - side.x * 4, lipPos.z + lipDir.z * 30 - side.z * 4],
  [lipPos.x + lipDir.x * 12, lipPos.z + lipDir.z * 12],
  [lipPos.x - lipDir.x * 3.6, lipPos.z - lipDir.z * 3.6],
];
let upper = resample(upperCtl, 1.5);
{
  const nat = upper.map((p) => hAt(p.x, p.z));
  const e = new Float32Array(upper.length);
  e[0] = nat[0] - 0.8;
  for (let k = 1; k < e.length; k++) e[k] = Math.min(e[k - 1] - 0.03 * (upper[k].s - upper[k - 1].s), nat[k] - 0.9);
  // keep the last stretch gentle so there is a clear lip
  e[e.length - 1] = Math.min(e[e.length - 1], POOL.level + 31);
  for (let k = e.length - 2; k >= 0; k--) e[k] = Math.min(e[k], e[k + 1] + 0.42 * (upper[k + 1].s - upper[k].s));
  upper.forEach((p, k) => { p.y = e[k]; p.w = 3.2; });
}
alongPath(upper, 14, (i, j, d, p) => {
  const half = p.w / 2;
  const allowed = d < half ? p.y - 0.55 * (1 - (d / half) ** 2) : p.y + (d - half) * 0.8;
  H[idx(i, j)] = smin(H[idx(i, j)], allowed, 0.5);
});
const FALL = { x: upper[upper.length - 1].x, z: upper[upper.length - 1].z, top: upper[upper.length - 1].y, bottom: POOL.level, dirX: -lipDir.x, dirZ: -lipDir.z, width: 4.6 };
console.timeEnd('river');

// ---------------------------------------------------------------- trails
console.time('paths');
function searchShore(x, z, dx, dz, target = 0, max = 400) {
  // march until coast distance crosses `target`
  let prev = cAt(x, z);
  for (let s = 1; s < max; s++) {
    const c = cAt(x + dx * s, z + dz * s);
    if ((prev - target) * (c - target) <= 0) return { x: x + dx * s, z: z + dz * s };
    prev = c;
  }
  return { x, z };
}
const bayShore = searchShore(BAY.x, 330, 0, -1, 0);
const SPAWN = { x: bayShore.x, z: bayShore.z - 17 };
const CAMP = { x: SPAWN.x - 42, z: SPAWN.z - 30 };
const pierShore = searchShore(252, 240, 0, 1, 0);
const PIER = { x: pierShore.x, z: pierShore.z - 7, len: 46, width: 3.2, deck: 1.55, yaw: 0 };
const surfShore = searchShore(420, 70, 1, 0, 0);
const SURF = { x: surfShore.x - 20, z: surfShore.z };

// small sandy abutment so you can step onto the pier deck
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const d = Math.hypot(wx(i) - PIER.x, wz(j) - (PIER.z - 1.5));
  if (d < 9) { const k = idx(i, j); H[k] = Math.max(H[k], lerp(H[k], PIER.deck - 0.03, smoothstep(9, 3.2, d))); }
}
// summit trail: spiral around the peak
const spiral = [];
{
  const a0 = 128, a1 = 128 + 440, r0 = 186, r1 = 10;
  for (let t = 0; t <= 1.0001; t += 1 / 40) {
    const a = (a0 + (a1 - a0) * t) * Math.PI / 180;
    const r = r0 + (r1 - r0) * Math.pow(t, 0.85);
    spiral.push([PEAK.x + Math.cos(a) * r, PEAK.z + Math.sin(a) * r]);
  }
  spiral.push([PEAK.x, PEAK.z]);
}
const trailStart = spiral[0];
const pathDefs = [
  { id: 'summit', w: 2.6, blend: 6.5, maxSlope: 0.38, pts: spiral },
  { id: 'main', w: 2.4, blend: 5, maxSlope: 0.3, pts: [[SPAWN.x - 6, SPAWN.z - 12], [CAMP.x + 8, CAMP.z - 6], [-72, 172], [-92, 138], [CLEARING.x + 6, CLEARING.z + 10], [-70, 60], [-48, 22], [-30, -14], [-28, -42], trailStart] },
  { id: 'pool', w: 2.0, blend: 4.5, maxSlope: 0.3, pts: [[-30, -14], [-12, -20], [4, -30], [POOL.x - 9, POOL.z + 16]] },
  { id: 'pier', w: 2.2, blend: 4.5, maxSlope: 0.3, pts: [[CAMP.x + 8, CAMP.z - 6], [30, CAMP.z - 14], [110, 205], [185, 232], [PIER.x - 4, PIER.z - 22], [PIER.x, PIER.z - 4]] },
  { id: 'cliffs', w: 2.2, blend: 5, maxSlope: 0.32, pts: [[CLEARING.x - 10, CLEARING.z - 8], [-150, 62], [-215, 20], [-262, -40], [-300, -100], [-338, -150], [-372, -196]] },
  { id: 'east', w: 2.2, blend: 4.5, maxSlope: 0.3, pts: [[-30, -14], [20, 8], [70, 30], [130, -4], [220, -12], [320, 18], [410, 52], [SURF.x - 30, SURF.z]] },
  { id: 'lagoon', w: 2.0, blend: 4.5, maxSlope: 0.3, pts: [[-92, 138], [-160, 170], [-235, 200], [-300, 226], [-335, 240]] },
];
const pathMask = new Float32Array(N * N); // 0..1 dirt
const paths = [];
for (const def of pathDefs) {
  const s = resample(def.pts, 1.6);
  let e = s.map((p) => hAt(p.x, p.z));
  // smooth then slope-limit
  for (let it = 0; it < 6; it++) e = e.map((v, k) => (e[Math.max(0, k - 1)] + v * 2 + e[Math.min(e.length - 1, k + 1)]) / 4);
  for (let k = 1; k < e.length; k++) e[k] = Math.min(e[k], e[k - 1] + def.maxSlope * (s[k].s - s[k - 1].s));
  for (let k = e.length - 2; k >= 0; k--) e[k] = Math.min(e[k], e[k + 1] + def.maxSlope * (s[k + 1].s - s[k].s));
  s.forEach((p, k) => { p.y = e[k]; });
  alongPath(s, def.w / 2 + def.blend, (i, j, d, p) => {
    const k = idx(i, j);
    if (coast[k] < 2) return;
    const wob = 0.5 * noise.simplex(wx(i) / 9, wz(j) / 9);
    const t = smoothstep(def.w / 2 + def.blend, def.w / 2, d + wob);
    // do not fill river beds: only blend when the path is not far above the ground
    const target = Math.max(p.y, H[k] - 6);
    if (p.y - H[k] < 1.6) H[k] = lerp(H[k], target, t);
    pathMask[k] = Math.max(pathMask[k], smoothstep(def.w / 2 + 1.4, def.w / 2 - 0.3, d + wob));
  });
  paths.push({ id: def.id, pts: s.filter((_, k) => k % 5 === 0).map((p) => [+p.x.toFixed(1), +hAt(p.x, p.z).toFixed(2), +p.z.toFixed(1)]) });
}
// trails must not dam the streams: cut the channels again where a trail crosses (these become fords)
alongPath(river, 8, (i, j, d, p) => {
  const half = p.w / 2;
  if (p.y < 0.3) return;
  const allowed = d < half ? p.y - 0.85 * (1 - (d / half) ** 2) : p.y + (d - half) * 0.5;
  H[idx(i, j)] = smin(H[idx(i, j)], allowed, 0.6);
});
alongPath(upper, 6, (i, j, d, p) => {
  const half = p.w / 2;
  const allowed = d < half ? p.y - 0.55 * (1 - (d / half) ** 2) : p.y + (d - half) * 0.8;
  H[idx(i, j)] = smin(H[idx(i, j)], allowed, 0.5);
});
console.timeEnd('paths');

// landmarks that depend on final terrain
let peakK = 0;
for (let k = 0; k < N * N; k++) if (H[k] > H[peakK]) peakK = k;
const SUMMIT = { x: wx(peakK % N), z: wz(Math.floor(peakK / N)), y: H[peakK] };
// cave mouth: on the summit trail, west flank
const CAVE = (() => {
  const s = resample(spiral, 2);
  let best = s[0], bd = 1e9;
  for (const p of s) { const a = ang(p.x - PEAK.x, p.z - PEAK.z); const d = Math.abs(a - 196); if (d < bd && p.s < 260) { bd = d; best = p; } }
  const dx = PEAK.x - best.x, dz = PEAK.z - best.z, l = Math.hypot(dx, dz);
  return { x: best.x + dx / l * 6.5, z: best.z + dz / l * 6.5, dirX: -dx / l, dirZ: -dz / l };
})();
// carve a small forecourt + vertical face for the cave portal
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = wx(i), z = wz(j), dx = x - CAVE.x, dz = z - CAVE.z;
  const f = -(dx * CAVE.dirX + dz * CAVE.dirZ);            // metres into the mountain
  const sd = Math.abs(dx * -CAVE.dirZ + dz * CAVE.dirX);  // sideways
  if (f < -9 || f > 16 || sd > 15) continue;
  const base = hAt(CAVE.x + CAVE.dirX * 6.5, CAVE.z + CAVE.dirZ * 6.5);
  const k = idx(i, j);
  if (f <= 0.6) { const t = smoothstep(9, 5.5, sd) * smoothstep(-9, -5, f); H[k] = lerp(H[k], base, t); }
  else { const t = smoothstep(11, 5, sd) * smoothstep(16, 9, f); H[k] = lerp(H[k], Math.max(H[k], base + Math.min(9, (f - 0.6) * 6)), t); }
}
CAVE.y = hAt(CAVE.x, CAVE.z);

// ---------------------------------------------------------------- normals / slope
console.time('splat');
const slope = new Float32Array(N * N); // 0 flat .. 1 vertical (1 - ny)
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const hl = H[idx(Math.max(0, i - 1), j)], hr = H[idx(Math.min(N - 1, i + 1), j)];
  const hd = H[idx(i, Math.max(0, j - 1))], hu = H[idx(i, Math.min(N - 1, j + 1))];
  const nx = (hl - hr) / (2 * CELL), nz = (hd - hu) / (2 * CELL);
  slope[idx(i, j)] = 1 - 1 / Math.sqrt(nx * nx + 1 + nz * nz);
}
// distance to river / pool for wetness + exclusion
const riverDist = new Float32Array(N * N).fill(99);
alongPath(river, 30, (i, j, d, p) => { riverDist[idx(i, j)] = Math.min(riverDist[idx(i, j)], d - p.w / 2); });
alongPath(upper, 12, (i, j, d, p) => { riverDist[idx(i, j)] = Math.min(riverDist[idx(i, j)], d - p.w / 2); });
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const d = Math.hypot(wx(i) - POOL.x, wz(j) - POOL.z) - POOL.r;
  if (d < 30) riverDist[idx(i, j)] = Math.min(riverDist[idx(i, j)], d);
}

// ---------------------------------------------------------------- vegetation density fields
function fields(x, z) {
  const fx = clamp(gi(x), 0, N - 1), fz = clamp(gi(z), 0, N - 1);
  const k = idx(Math.round(fx), Math.round(fz));
  const c = coast[k], h = H[k], sl = slope[k], bw = beachWidth(x, z);
  const ci = c - bw;
  const pw = plateauW(x, z);
  const clear = smoothstep(CLEARING.r + 12, CLEARING.r - 6, Math.hypot(x - CLEARING.x, z - CLEARING.z));
  const campClear = smoothstep(20, 10, Math.hypot(x - CAMP.x, z - CAMP.z));
  const flat = smoothstep(0.33, 0.17, sl);
  const lowland = smoothstep(128, 88, h);
  const n1 = noise.fbm(x / 95 + 31, z / 95 - 7, 3);
  let jungle = smoothstep(26, 70, ci) * lowland * flat * (1 - clear) * (1 - pw * 0.93) * (0.72 + 0.5 * n1);
  jungle *= 1 - campClear;
  let palm = smoothstep(-bw * 0.45, 2, ci) * smoothstep(64, 22, ci) * flat * (1 - pw) * (1 - northW(x, z)) * (1 - campClear) * (0.55 + 0.6 * noise.fbm(x / 60, z / 60, 2));
  if (h < 0.9) palm = 0;
  const meadow = Math.max(pw * smoothstep(10, 40, ci), clear) * flat;
  return { x, z, c, h, sl, bw, ci, jungle: clamp(jungle, 0, 1), palm: clamp(palm, 0, 1), meadow, clear, pw, k };
}

// ---------------------------------------------------------------- vegetation placement
console.time('veg');
const VEG = {
  palm: { minD: 5.2, items: [] }, palmB: { minD: 5.2, items: [] },
  treeA: { minD: 7.0, items: [] }, treeB: { minD: 6.2, items: [] }, treeC: { minD: 8.5, items: [] },
  banana: { minD: 3.4, items: [] }, bush: { minD: 2.2, items: [] }, fern: { minD: 1.5, items: [] },
  rockA: { minD: 2.5, items: [] }, rockB: { minD: 3.5, items: [] }, rockC: { minD: 6, items: [] },
  flowerBush: { minD: 2.6, items: [] }, driftwood: { minD: 9, items: [] },
  // scanned set dressing (tools/assets/models.config.mjs)
  tropic: { minD: 1.3, items: [] }, shrub: { minD: 2.6, items: [] }, sapling: { minD: 4.5, items: [] }, flower: { minD: 0.55, items: [] },
  weed: { minD: 0.8, items: [] }, stump: { minD: 7, items: [] }, log: { minD: 10, items: [] }, branch: { minD: 2.5, items: [] },
  conch: { minD: 6, items: [] }, cliff: { minD: 6.5, items: [] },
};
const hashCell = 4;
const occ = new Map();
const key2 = (x, z) => `${Math.floor(x / hashCell)},${Math.floor(z / hashCell)}`;
function free(x, z, r, cls) {
  const n = Math.ceil(r / hashCell);
  const cx = Math.floor(x / hashCell), cz = Math.floor(z / hashCell);
  for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) {
    const list = occ.get(`${cx + a},${cz + b}`);
    if (!list) continue;
    for (const o of list) { if (o.cls !== cls && cls !== 'big' && o.cls !== 'big') continue; const rr = Math.max(r, o.r) * (o.cls === cls ? 1 : 0.6); if ((o.x - x) ** 2 + (o.z - z) ** 2 < rr * rr) return false; }
  }
  return true;
}
function put(type, x, z, scale, cls, rot = rnd() * Math.PI * 2) {
  VEG[type].items.push(x, z, rot, scale);
  const k = key2(x, z); if (!occ.has(k)) occ.set(k, []);
  occ.get(k).push({ x, z, r: VEG[type].minD, cls });
}
const blocked = (f, x, z, pathClear = 2.6, riverClear = 2.5) => pathMask[f.k] > 0.02 || riverDist[f.k] < riverClear || Math.hypot(x - SPAWN.x, z - SPAWN.z) < 9 || (Math.abs(x - PIER.x) < 5 && Math.abs(z - PIER.z) < 14)
  || Math.hypot(x - CAVE.x, z - CAVE.z) < 9;
function scatter(type, tries, density, scaleFn, cls, opts = {}) {
  for (let t = 0; t < tries; t++) {
    const x = (rnd() * 2 - 1) * 640, z = (rnd() * 2 - 1) * 520;
    const f = fields(x, z);
    if (!opts.sea && f.c < 1) continue;
    const d = density(f, x, z);
    if (d <= 0 || rnd() > d) continue;
    if (!opts.onPath && blocked(f, x, z)) continue;
    if (cls !== 'small' && !type.startsWith('rock') && Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + (cls === 'big' ? 19 : 9)) continue;
    if (!free(x, z, VEG[type].minD, cls)) continue;
    put(type, x, z, scaleFn(f), cls);
  }
}
const sc = (a, b) => () => a + rnd() * (b - a);
// big trees first
scatter('treeC', 26000, (f) => f.jungle * 0.5 * smoothstep(0.1, 0.5, noise.fbm(f.c / 80, f.h / 9, 2) + 0.4), sc(0.95, 1.5), 'big');
scatter('treeA', 60000, (f) => f.jungle * 0.95, sc(0.8, 1.35), 'big');
scatter('treeB', 60000, (f) => f.jungle * 0.85 + f.meadow * 0.035 * (1 - f.clear), sc(0.75, 1.3), 'big');
scatter('palm', 52000, (f) => f.palm * 0.9, sc(0.85, 1.3), 'big');
scatter('palmB', 30000, (f) => f.palm * 0.6, sc(0.8, 1.2), 'big');
scatter('banana', 30000, (f) => (f.jungle * 0.45 + smoothstep(14, 3, riverDist[f.k]) * 0.5 * smoothstep(40, 80, f.c)) * smoothstep(0.2, 0.1, f.sl), sc(0.8, 1.25), 'mid');
scatter('bush', 90000, (f) => (f.jungle * 0.8 + f.palm * 0.25 + f.meadow * 0.05 + smoothstep(165, 120, f.h) * smoothstep(90, 125, f.h) * 0.35) * smoothstep(0.34, 0.2, f.sl), sc(0.7, 1.5), 'mid');
scatter('flowerBush', 26000, (f) => f.meadow * 0.5 + f.jungle * 0.08 + f.palm * 0.06, sc(0.7, 1.3), 'mid');
scatter('fern', 220000, (f) => (f.jungle * 0.95 + smoothstep(10, 2, riverDist[f.k]) * 0.6) * smoothstep(0.3, 0.15, f.sl), sc(0.7, 1.45), 'small');
// rocks: steep & high ground, shores, river banks
const rockDensity = (f, x, z) => {
  const mount = (smoothstep(100, 150, f.h) * 0.3 + smoothstep(0.2, 0.36, f.sl) * 0.2) * smoothstep(0.5, 0.3, f.sl);
  const shore = smoothstep(9, 0, Math.abs(f.c - 2)) * (northW(x, z) * 0.9 + f.pw * 0.5 + 0.08 + headland(x, z) * 0.8);
  const bank = smoothstep(7, 1.5, riverDist[f.k]) * 0.55;
  return mount + shore + bank;
};
function headland(x, z) { return Math.max(smoothstep(60, 20, Math.hypot(x - (BAY.x - BAY.rx - 5), z - 318)), smoothstep(60, 20, Math.hypot(x - (BAY.x + BAY.rx + 5), z - 318))); }
scatter('rockC', 9000, (f, x, z) => rockDensity(f, x, z) * 0.5 * smoothstep(0.3, 0.15, f.sl), sc(0.7, 1.4), 'big', { sea: true });
scatter('rockB', 30000, (f, x, z) => rockDensity(f, x, z) * 0.8 * smoothstep(0.62, 0.42, f.sl), sc(0.6, 1.5), 'mid', { sea: true });
scatter('rockA', 60000, (f, x, z) => (rockDensity(f, x, z) + 0.01) * smoothstep(0.7, 0.5, f.sl), sc(0.5, 1.6), 'small', { sea: true });
scatter('driftwood', 9000, (f) => smoothstep(0.3, 0.6, f.c / f.bw) * smoothstep(1.0, 0.7, f.c / f.bw) * 0.5 * smoothstep(12, 30, f.bw), sc(0.8, 1.3), 'mid');
// hand-placed: palm on the islet, lone tree in the clearing, palms flanking spawn
put('palm', LAGOON.x + 12, LAGOON.z - 8, 1.15, 'big');
put('palmB', LAGOON.x + 16, LAGOON.z - 5, 0.9, 'big');
put('treeC', CLEARING.x + 14, CLEARING.z - 12, 1.7, 'big');
// scanned set dressing: understorey plants, flowers, dead wood, shells, and rock outcrops on the steep faces
scatter('cliff', 90000, (f) => smoothstep(0.3, 0.46, f.sl) * (f.h > 2.5 ? 1 : 0) * (Math.hypot(f.x - POOL.x, f.z - POOL.z) > POOL.r + 26 ? 1 : 0), sc(0.75, 1.7), 'cliff');
scatter('sapling', 30000, (f) => (f.jungle * 0.3 + f.meadow * 0.03 * (1 - f.clear)) * smoothstep(0.22, 0.12, f.sl), sc(0.9, 1.6), 'mid');
scatter('shrub', 60000, (f) => (f.jungle * 0.45 + f.palm * 0.2 + f.meadow * 0.04 * (1 - f.clear)) * smoothstep(0.28, 0.16, f.sl), sc(0.8, 1.4), 'mid');
scatter('stump', 7000, (f) => f.jungle * 0.2 * smoothstep(0.16, 0.08, f.sl), sc(0.8, 1.3), 'mid');
scatter('log', 6000, (f) => f.jungle * 0.16 * smoothstep(0.12, 0.05, f.sl), sc(0.8, 1.25), 'mid');
scatter('tropic', 200000, (f) => (f.jungle * 0.85 + smoothstep(12, 2, riverDist[f.k]) * 0.6 + f.palm * 0.12) * smoothstep(0.3, 0.15, f.sl), sc(0.8, 1.6), 'small');
scatter('flower', 260000, (f, x, z) => (f.meadow * 0.9 + f.palm * 0.1 + f.jungle * 0.03) * smoothstep(0.42, 0.62, noise.fbm(x / 9 + 5, z / 9, 2) * 0.5 + 0.5) * smoothstep(0.25, 0.12, f.sl), sc(0.8, 1.7), 'tiny');
scatter('weed', 120000, (f) => (f.meadow * 0.45 + f.palm * 0.3 + f.jungle * 0.12) * smoothstep(0.25, 0.12, f.sl), sc(0.8, 1.5), 'tiny');
scatter('branch', 40000, (f) => (f.jungle * 0.3 + f.palm * 0.14) * smoothstep(0.2, 0.1, f.sl), sc(0.7, 1.4), 'tiny');
scatter('conch', 9000, (f) => smoothstep(0.15, 0.4, f.c / f.bw) * smoothstep(0.9, 0.6, f.c / f.bw) * 0.5 * smoothstep(10, 24, f.bw), sc(0.8, 1.5), 'tiny');
console.timeEnd('veg');

// ---------------------------------------------------------------- rocks and trees settle in
// (run after the scatter and after the last terrain carve, with its own random stream, so nothing else on the
// island moves.) Rocks and big trees are kept to ground that can carry them, and every big rock gets growth
// around its foot: ferns and broad leaves against the uphill side, now and then a bush, so the stone looks grown
// in, not dropped.
/** How much the ground rises and falls around a footprint of radius r. */
function footing(x, z, r) {
  let lo = 1e9, hi = -1e9;
  for (let a = 0; a < 8; a++) { const h = hAt(x + Math.cos(a * 0.785) * r, z + Math.sin(a * 0.785) * r); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  return hi - lo;
}
function settleIn() {
  const r3 = mulberry32(7331);
  // Boulders bedded in the steep faces never sat right: whatever the stone, a lump on a wall reads as stuck on.
  // The faces stay clean, and rocks are kept to ground that can carry them.
  const C = VEG.cliff.items;
  VEG.cliff.items = [];
  const dropped = {};
  for (const [type, r, maxDrop] of [['rockC', 2.6, 1.5], ['rockB', 1.1, 0.95], ['rockA', 0.45, 0.42]]) {
    const src = VEG[type].items, out = [];
    for (let i = 0; i < src.length; i += 4) {
      const byPool = Math.hypot(src[i] - POOL.x, src[i + 1] - POOL.z) < POOL.r + 12;      // the hand-set stones of the outlet
      // (two rings: a rock on a knife-edge ridge or a saddle has level ground under its middle and nothing beyond)
      if (!byPool && hAt(src[i], src[i + 1]) > 1 && (footing(src[i], src[i + 1], r * src[i + 3]) > maxDrop * src[i + 3] || footing(src[i], src[i + 1], r * src[i + 3] * 1.8) > maxDrop * src[i + 3] * 1.7)) continue;
      out.push(src[i], src[i + 1], src[i + 2], src[i + 3]);
    }
    dropped[type] = (src.length - out.length) / 4;
    VEG[type].items = out;
  }
  // a tree whose root flare would hang over a gully edge or a gorge wall does not grow there
  for (const [type, r, maxDrop] of [['treeC', 2.0, 2.6], ['treeA', 0.9, 1.5], ['treeB', 0.85, 1.5], ['palm', 0.5, 1.0], ['palmB', 0.5, 1.0]]) {
    const src = VEG[type].items, out = [];
    for (let i = 0; i < src.length; i += 4) {
      if (footing(src[i], src[i + 1], r * src[i + 3]) > maxDrop * src[i + 3]) continue;
      out.push(src[i], src[i + 1], src[i + 2], src[i + 3]);
    }
    dropped[type] = (src.length - out.length) / 4;
    VEG[type].items = out;
  }
  const dress = (items, reach, nMin, nMax, bushP) => {
    for (let i = 0; i < items.length; i += 4) {
      const x = items[i], z = items[i + 1], scl = items[i + 3], f = fields(x, z);
      const n = nMin + Math.floor(r3() * (nMax - nMin + 1)), bush = r3() < bushP, a0 = r3() * 6.28;
      if (f.h < 2.2 || f.h > 135 || f.ci < 3) continue;       // beaches, sea rocks and the bare summit stay bare
      // uphill direction: plants gather where soil collects behind the rock
      const e = CELL * 1.5, gx = hAt(x + e, z) - hAt(x - e, z), gz = hAt(x, z + e) - hAt(x, z - e), gl = Math.hypot(gx, gz);
      for (let k = 0; k < n; k++) {
        let a = a0 + (k / n) * 6.28 + (r3() - 0.5) * 0.9;
        if (gl > e * 0.5 && r3() < 0.7) a = Math.atan2(gz, gx) + (r3() - 0.5) * 2.6;
        const d = reach * scl * (0.82 + r3() * 0.35), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        const g = fields(px, pz), type = r3() < 0.6 ? 'fern' : 'tropic', s = 0.8 + r3() * 0.7;
        if (pathMask[g.k] > 0.02 || riverDist[g.k] < 1.2 || g.sl > 0.75) continue;
        VEG[type].items.push(px, pz, r3() * 6.28, s);
      }
      if (bush) {
        const a = gl > e * 0.5 ? Math.atan2(gz, gx) + (r3() - 0.5) * 1.6 : r3() * 6.28, d = reach * scl * 1.05, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, g = fields(px, pz);
        if (pathMask[g.k] <= 0.02 && riverDist[g.k] > 2 && g.sl < 0.6) VEG.bush.items.push(px, pz, r3() * 6.28, 0.7 + r3() * 0.5);
      }
    }
  };
  dress(VEG.rockC.items, 3.0, 3, 6, 0.6);
  dress(VEG.rockB.items, 1.25, 1, 3, 0.12);
  console.log('outcrops removed', C.length / 4, 'rocks on bad footing removed', JSON.stringify(dropped));
}

// ---------------------------------------------------------------- building pads
// (after the scatter, like everything below.) The stilt hut at the camp and the lookout pavilion stand on level
// ground: a pad at the mean height of the site, eased into the hillside around it, and cleared of plants.
// Positions match src/world/Scenery.ts.
{
  const pads = [
    { x: CAMP.x - 9, z: CAMP.z - 8 + 1.2, r: 6, blend: 6 },
    { x: -372, z: -196 + 1.0, r: 5.5, blend: 7 },
  ];
  for (const pad of pads) {
    let sum = 0, n = 0;
    const R = pad.r + pad.blend, i0 = Math.floor(gi(pad.x - R)), i1 = Math.ceil(gi(pad.x + R)), j0 = Math.floor(gi(pad.z - R)), j1 = Math.ceil(gi(pad.z + R));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (Math.hypot(wx(i) - pad.x, wz(j) - pad.z) < pad.r * 0.7) { sum += H[idx(i, j)]; n++; }
    const level = sum / n;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(wx(i) - pad.x, wz(j) - pad.z);
      if (d < R) H[idx(i, j)] = lerp(H[idx(i, j)], level, smoothstep(R, pad.r, d));
    }
    for (const [type, v] of Object.entries(VEG)) {
      const clear = pad.r + (/^(tree|palm|banana|bush|flowerBush|shrub|sapling|rock[BC]|stump|log)/.test(type) ? 1.5 : -0.5), it = v.items, kept = [];
      for (let k = 0; k < it.length; k += 4) if (Math.hypot(it[k] - pad.x, it[k + 1] - pad.z) >= clear) kept.push(it[k], it[k + 1], it[k + 2], it[k + 3]);
      v.items = kept;
    }
    console.log('  pad at', pad.x.toFixed(0), pad.z.toFixed(0), 'level', level.toFixed(2));
  }
}

// ---------------------------------------------------------------- pool outlet and river banks
// (after the scatter, like the cascade below.) The river used to start inside the pool, half a metre under its
// surface, and drain away through a notch, so the pool's water hung in the air above it. Now the pool ends at a
// rock sill on its rim and the water tumbles down a short chute to the old river bed. Along the rest of the river
// the bank is made up wherever the hillside dips below the water, so the surface never lies on top of the grass.
{
  const dPool = (p) => Math.hypot(p.x - POOL.x, p.z - POOL.z);
  const SILL_IN = POOL.r - 3, SILL_OUT = POOL.r + 1.5, FOOT = POOL.r + 9;
  // finer samples through the outlet
  const fine = [];
  for (let k = 0; k < river.length; k++) {
    const a = river[k], b = river[k + 1];
    fine.push(a);
    if (b && dPool(a) < FOOT + 4) fine.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, s: (a.s + b.s) / 2, y: (a.y + b.y) / 2, w: (a.w + b.w) / 2 });
  }
  river = fine.filter((p) => dPool(p) >= SILL_IN);
  const foot = river.find((p) => dPool(p) >= FOOT), sillY = POOL.level - 0.07;
  for (const p of river) {
    const d = dPool(p);
    if (d > FOOT) break;
    p.outlet = true;
    if (d <= SILL_OUT) { p.y = sillY; p.w = lerp(6.5, 3.4, smoothstep(SILL_IN, SILL_OUT, d)); p.depth = 0.32; }
    else { const t = (d - SILL_OUT) / (FOOT - SILL_OUT); p.y = lerp(sillY, foot.y, t ** 1.15); p.w = lerp(3.4, foot.w, t); p.depth = 0.3; }
  }
  alongPath(river, 9, (i, j, d, p) => {
    if (p.y < 0.5) return;
    const k = idx(i, j), half = p.w / 2, dd = d - half, x = wx(i), z = wz(j);
    const fromPool = Math.hypot(x - POOL.x, z - POOL.z);
    if (p.outlet) {
      if (fromPool < POOL.r - 1.5) return;                                    // the basin itself keeps its depth
      if (dd < 0) H[k] = Math.max(H[k], p.y - p.depth * (1 - (d / half) ** 2));  // fill the old notch up to the sill and the chute
      else if (dd < 5) H[k] = Math.max(H[k], p.y + 0.12 + Math.min(dd, 1.3) * 0.5 - Math.max(0, dd - 3) * 0.3);
    } else if (dd > 0 && dd < 2.6 && fromPool > POOL.r + 4) H[k] = Math.max(H[k], p.y + 0.14 + Math.min(dd, 1) * 0.4);
  });
  // boulders the water squeezes between at the sill, and a few in the chute
  const r3o = mulberry32(5521);
  const sill = river.findIndex((p) => dPool(p) >= SILL_OUT - 0.5), dirAt = (k) => { const a = river[Math.max(0, k - 1)], b = river[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z); return [(b.x - a.x) / l, (b.z - a.z) / l]; };
  const [tx, tz] = dirAt(sill), ps = river[sill];
  for (const [al, ac, sc, type] of [[0, 3.1, 1.25, 'rockB'], [0.4, -3.0, 1.1, 'rockB'], [2.5, 2.2, 1.4, 'rockA'], [4.0, -1.8, 1.2, 'rockA'], [5.5, 0.6, 1.0, 'rockA'], [1.2, 0.3, 0.9, 'rockA']])
    VEG[type].items.push(ps.x + tx * al - tz * ac, ps.z + tz * al + tx * ac, r3o() * 6.28, sc);
}

// ---------------------------------------------------------------- cascade above the waterfall
// Shaped after the scatter, and only ever lowering the ground, so the planting on the rest of the island is
// not reshuffled. The stream that feeds the fall becomes a spring pool under a pile of boulders, quiet pools
// joined by short white chutes, and a brim pool that spills over the lip. `y` is the bank line: the water
// surface sits just above it, as for the river.
const BRIM = 10, CHUTE = 3, POOL_RUN = 9, HEAD = 2.5, PERIOD = CHUTE + POOL_RUN;
let CASC_STEPS = 0;
const cascade = (() => {
  const pts = resample(upperCtl, 0.75);
  const L = pts[pts.length - 1].s, Lold = upper[upper.length - 1].s;
  const bedAt = (u) => {   // the old smooth bed, u metres upstream of the lip
    const so = clamp((L - u) / L, 0, 1) * Lold;
    let k = 0; while (k < upper.length - 2 && upper[k + 1].s < so) k++;
    const a = upper[k], b = upper[k + 1];
    return lerp(a.y, b.y, clamp((so - a.s) / Math.max(1e-6, b.s - a.s), 0, 1));
  };
  const period = PERIOD, steps = CASC_STEPS = Math.floor((L - BRIM - HEAD) / period), U0 = BRIM + period * steps;
  const level = (i) => (i < 0 ? FALL.top : bedAt(BRIM + CHUTE + period * i));   // pool i, counted upstream from the brim
  const out = [];
  for (const p of pts) {
    const u = L - p.s;
    if (u > U0 + HEAD + 0.01) continue;                              // above the spring the old bed stays as a dry gully
    let y, w, depth;
    if (u > U0) {
      // the spring itself: a rill that comes out from under the boulders and runs down the back wall into the first pool
      const t = (u - U0) / HEAD;
      y = lerp(level(steps - 1) + 0.012 * POOL_RUN, bedAt(U0 + HEAD), t ** 0.8); w = 1.3; depth = 0.2;
    } else if (u < BRIM) {
      const t = u / BRIM;
      y = FALL.top + 0.012 * u; depth = 0.85 * Math.sin(Math.PI * clamp(t * 0.9 + 0.1, 0, 1)) + 0.3;
      w = Math.min(lerp(3.2, 7.4, smoothstep(0.02, 0.4, t)), lerp(7.4, 2.3, smoothstep(0.62, 1, t)));
    } else {
      const i = Math.floor((u - BRIM) / period), v = u - BRIM - i * period;
      if (v < CHUTE) { const t = v / CHUTE; y = lerp(level(i - 1) + 0.012 * (i ? POOL_RUN : BRIM), level(i), t ** 1.25); w = 2.3; depth = 0.28; }
      else {
        const t = (v - CHUTE) / POOL_RUN, last = i === steps - 1;
        y = level(i) + 0.012 * (v - CHUTE); depth = 0.25 + 0.75 * Math.sin(Math.PI * t) ** 0.7;
        const wide = last ? 6.4 : 4.6 + 1.1 * noise.simplex(i * 3.7, 2.2);
        w = last && t > 0.5 ? wide * Math.sqrt(Math.max(0.04, 1 - ((t - 0.5) / 0.5) ** 2)) : lerp(2.3, wide, Math.sin(Math.PI * clamp(t, 0, 1)) ** 0.6);
      }
    }
    out.push({ x: p.x, z: p.z, s: p.s, u, y, w, depth });
  }
  return out;
})();
const cascDist = new Float32Array(N * N).fill(99);
{
  const upstream = (x, z) => (x - FALL.x) * lipDir.x + (z - FALL.z) * lipDir.z;
  alongPath(cascade, 16, (i, j, d, p) => {
    const half = p.w / 2, k = idx(i, j), dd = d - half;
    cascDist[k] = dd;
    // rock ledges beside the water, easing into the old valley sides
    const allowed = dd < 0 ? p.y - p.depth * (1 - (d / half) ** 2) : p.y + Math.min(dd, 1.6) * 1.5 + Math.max(0, dd - 1.6) * 0.75;
    H[k] = smin(H[k], allowed, 0.45);
    // a low rim wherever the hillside falls away, so no pool hangs in the air
    if (dd > 0 && dd < 3.2 && upstream(wx(i), wz(j)) > 1.2) H[k] = Math.max(H[k], p.y + 0.12 + Math.min(dd, 1.2) * 0.5);
  });
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const hl = H[idx(Math.max(0, i - 1), j)], hr = H[idx(Math.min(N - 1, i + 1), j)];
    const hd = H[idx(i, Math.max(0, j - 1))], hu = H[idx(i, Math.min(N - 1, j + 1))];
    const nx = (hl - hr) / (2 * CELL), nz = (hd - hu) / (2 * CELL);
    slope[idx(i, j)] = 1 - 1 / Math.sqrt(nx * nx + 1 + nz * nz);
    riverDist[idx(i, j)] = Math.min(riverDist[idx(i, j)], cascDist[idx(i, j)]);
  }
  // plants that now stand in the water or on the ledges go; small ones may stay close
  const keepOut = { treeA: 3, treeB: 3, treeC: 3.5, palm: 3, palmB: 3, banana: 2, bush: 1.6, flowerBush: 1.6, shrub: 1.6, sapling: 2, rockC: 2, cliff: 3, stump: 1.5, log: 2.5 };
  for (const [type, v] of Object.entries(VEG)) {
    const clear = keepOut[type] ?? 0.5, it = v.items, kept = [];
    for (let k = 0; k < it.length; k += 4) {
      const c = cascDist[idx(Math.round(clamp(gi(it[k]), 0, N - 1)), Math.round(clamp(gi(it[k + 1]), 0, N - 1)))];
      if (c >= clear) kept.push(it[k], it[k + 1], it[k + 2], it[k + 3]);
    }
    v.items = kept;
  }
  settleIn();
  // boulders: flanking the lip, at the head of every chute, and piled over the spring
  const r2 = mulberry32(9917);
  let unsteady = 0;
  const rock = (type, x, z, scale, edge = 0.02) => {
    const rot = r2() * Math.PI * 2;
    // the summit trail passes the head of the gully: nothing is dropped on it
    const reach = (type === 'rockC' ? 3 : type === 'rockB' ? 1.5 : 0.5) * (edge > 0.02 ? 0.6 : 1);
    for (const [dx, dz] of [[0, 0], [reach, 0], [-reach, 0], [0, reach], [0, -reach]]) if (pathMask[idx(Math.round(clamp(gi(x + dx), 0, N - 1)), Math.round(clamp(gi(z + dz), 0, N - 1)))] > edge) { console.log('  skipped', type, 'on the trail at', x.toFixed(1), z.toFixed(1)); return; }
    // nor on a wall of the gorge, where it would only cling and overhang
    const drop = footing(x, z, (type === 'rockC' ? 2.6 : type === 'rockB' ? 1.1 : 0.45) * scale);
    if (drop > (type === 'rockC' ? 2.2 : type === 'rockB' ? 1.7 : 0.95) * scale) { unsteady++; return; }
    VEG[type].items.push(x, z, rot, scale);
  };
  const frame = (k) => {
    const a = cascade[Math.max(0, k - 1)], b = cascade[Math.min(cascade.length - 1, k + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { tx: (b.x - a.x) / l, tz: (b.z - a.z) / l };
  };
  const at = (k, along, across) => { const p = cascade[k], f = frame(k); return [p.x + f.tx * along - f.tz * across, p.z + f.tz * along + f.tx * across]; };
  const kAt = (u) => { let best = 0; for (let k = 0; k < cascade.length; k++) if (Math.abs(cascade[k].u - u) < Math.abs(cascade[best].u - u)) best = k; return best; };
  const lip = kAt(0.8);
  // the brink has to read from the pool far below: big boulders on the rim, rock buttresses on the face, green hanging over
  // (kept back from the edge: a boulder set on the very lip hangs out over the drop)
  rock('rockB', ...at(lip, -2.6, 4.2), 1.25); rock('rockB', ...at(lip, -3.0, -4.4), 1.15);
  r2(); r2();
  VEG.bush.items.push(...at(lip, -2.2, 5.8), r2() * 6.28, 1.2); VEG.bush.items.push(...at(lip, -2.6, -6.2), r2() * 6.28, 1.1);
  for (const sgn of [-1, 1]) for (let n = 0; n < 3; n++) VEG.fern.items.push(...at(lip, -0.5 - r2() * 2, sgn * (4.6 + r2() * 2.4)), r2() * 6.28, 1.1 + r2() * 0.6);
  rock('rockA', ...at(lip, -1.2, 3.6), 1.3); rock('rockA', ...at(lip, -1.4, -3.7), 1.2); rock('rockA', ...at(kAt(2.2), 0, 0.9), 1.1);
  const period = PERIOD, steps = CASC_STEPS;
  // bank rocks look for the flattest footing nearby that is not in the water
  const settle = ([x, z]) => {
    let best = [x, z], bs = 9;
    for (const dx of [-1.5, 0, 1.5]) for (const dz of [-1.5, 0, 1.5]) {
      const k = idx(Math.round(clamp(gi(x + dx), 0, N - 1)), Math.round(clamp(gi(z + dz), 0, N - 1)));
      const sc = slope[k] + (dx || dz ? 0.02 : 0);
      if (cascDist[k] > 0.2 && sc < bs) { bs = sc; best = [x + dx, z + dz]; }
    }
    return best;
  };
  for (let i = 0; i < steps; i++) {
    const top = kAt(BRIM + period * i + CHUTE + 0.4), foot = kAt(BRIM + period * i - 0.6);
    rock('rockB', ...settle(at(top, 0.3, 2.3 + r2() * 0.5)), 0.85 + r2() * 0.45);
    rock('rockB', ...settle(at(top, -0.2, -2.4 - r2() * 0.5)), 0.8 + r2() * 0.45);
    rock('rockA', ...at(top, 0.9, (r2() - 0.5) * 1.2), 0.9 + r2() * 0.5);
    for (let n = 0; n < 3; n++) rock('rockA', ...at(foot, -r2() * 2.5, (r2() < 0.5 ? -1 : 1) * (cascade[foot].w / 2 - 0.4 + r2() * 1.1)), 0.7 + r2() * 0.8);
    const mid = kAt(BRIM + period * i + CHUTE + POOL_RUN * 0.5), side = r2() < 0.5 ? -1 : 1, hw = cascade[mid].w / 2;
    rock('rockB', ...settle(at(mid, (r2() - 0.5) * 3, side * (hw + 1.2))), 0.7 + r2() * 0.5);
    for (let n = 0; n < 3; n++) VEG.fern.items.push(...at(mid, (r2() - 0.5) * 6, (r2() < 0.5 ? -1 : 1) * (hw + 0.9 + r2() * 1.6)), r2() * 6.28, 0.9 + r2() * 0.6);
    for (let n = 0; n < 2; n++) VEG.tropic.items.push(...at(mid, (r2() - 0.5) * 7, (r2() < 0.5 ? -1 : 1) * (hw + 1.2 + r2() * 2)), r2() * 6.28, 1 + r2() * 0.7);
  }
  // the spring: the rill comes out from under a boulder pile just below the summit trail
  // capstones the water comes out from under; small enough to sit on the trail's lower verge without blocking it
  { const [hx, hz] = at(0, 0, 0); console.log('  trail mask at the spring head', pathMask[idx(Math.round(gi(hx)), Math.round(gi(hz)))].toFixed(2), 'and 2 m below', pathMask[idx(Math.round(gi(cascade[3].x)), Math.round(gi(cascade[3].z)))].toFixed(2)); }
  rock('rockA', ...at(0, 0.25, 0.0), 1.9, 0.75); rock('rockA', ...at(0, 0.7, 1.0), 1.5, 0.75); rock('rockA', ...at(0, 0.6, -1.0), 1.4, 0.75);
  rock('rockB', ...at(0, 1.6, 2.3), 0.95, 0.3); rock('rockB', ...at(0, 1.4, -2.2), 0.9, 0.3);
  rock('rockC', ...at(0, 0.4, 4.8), 0.58); rock('rockC', ...at(0, 0.6, -4.8), 0.5);
  for (let n = 0; n < 8; n++) rock('rockA', ...at(0, -1 + r2() * 4, (r2() - 0.5) * 7), 0.8 + r2() * 0.9);
  for (let n = 0; n < 6; n++) VEG.fern.items.push(...at(0, -0.5 + r2() * 4, (r2() < 0.5 ? -1 : 1) * (1.5 + r2() * 3)), r2() * 6.28, 1 + r2() * 0.6);
  let worst = 0;
  for (let k = 0; k < cascade.length; k++) for (const sgn of [-1, 1]) { const p = cascade[k], [x, z] = at(k, 0, sgn * (p.w / 2 + 1.0)); if (upstream(x, z) > 1.5) worst = Math.max(worst, p.y + 0.08 - hAt(x, z)); }
  console.log('cascade', cascade.length, 'pts,', steps, 'steps, top', cascade[0].y.toFixed(1), 'lip', cascade[cascade.length - 1].y.toFixed(1), 'water above bank by', worst.toFixed(2), 'unsteady rocks left out', unsteady);
}

// forest shade map (canopy footprint splat)
const shade = new Float32Array(N * N);
const stamp = (x, z, r, amt) => {
  const rc = Math.ceil(r / CELL), ci = Math.round(gi(x)), cj = Math.round(gi(z));
  for (let j = Math.max(0, cj - rc); j <= Math.min(N - 1, cj + rc); j++) for (let i = Math.max(0, ci - rc); i <= Math.min(N - 1, ci + rc); i++) {
    const d = Math.hypot(wx(i) - x, wz(j) - z) / r;
    if (d < 1) shade[idx(i, j)] += amt * (1 - d * d) ** 2;
  }
};
for (const [t, r, a] of [['treeA', 7.5, 0.55], ['treeB', 6.5, 0.5], ['treeC', 10, 0.7], ['palm', 4, 0.18], ['palmB', 4, 0.18], ['banana', 3, 0.2], ['bush', 2, 0.15]]) {
  const it = VEG[t].items; for (let k = 0; k < it.length; k += 4) stamp(it[k], it[k + 1], r * it[k + 3], a);
}

// ---------------------------------------------------------------- splat + aux + zones
const splat = new PNG({ width: 1024, height: 1024, colorType: 2 });
const aux = new PNG({ width: 1024, height: 1024, colorType: 2 });
const ZN = 256;
const zones = new Uint8Array(ZN * ZN);
const ZONE = { sea: 0, bay: 1, camp: 2, lagoon: 3, palms: 4, clearing: 5, jungle: 6, pool: 7, peak: 8, cave: 9, cliffs: 10, surf: 11, pier: 12, coast: 13 };
function zoneAt(x, z) {
  const k = idx(Math.round(clamp(gi(x), 0, N - 1)), Math.round(clamp(gi(z), 0, N - 1)));
  const c = coast[k], h = H[k], bw = beachWidth(x, z);
  const dL = Math.hypot(x - LAGOON.x, z - LAGOON.z);
  if (dL < LAGOON.r + 18) return ZONE.lagoon;
  if (Math.hypot(x - PIER.x, z - (PIER.z + PIER.len / 2)) < 42) return ZONE.pier;
  if (c < -70) return ZONE.sea;
  if (Math.hypot(x - CAVE.x, z - CAVE.z) < 20) return ZONE.cave;
  if (Math.hypot(x - POOL.x, z - POOL.z) < 46) return ZONE.pool;
  if (Math.hypot(x - CAMP.x, z - CAMP.z) < 17) return ZONE.camp;
  if (Math.hypot(x - CLEARING.x, z - CLEARING.z) < CLEARING.r + 4) return ZONE.clearing;
  if (c < bw + 6) {
    if (bayW(x, z) > 0.5) return ZONE.bay;
    if (eastW(x, z) > 0.4) return ZONE.surf;
    if (plateauW(x, z) > 0.3) return ZONE.cliffs;
    return c < -1 ? ZONE.sea : ZONE.coast;
  }
  if (Math.hypot(x - PEAK.x, z - PEAK.z) < 260 && h > 58) return ZONE.peak;
  if (plateauW(x, z) > 0.3) return ZONE.cliffs;
  if (c < bw + 75 && h < 14) return ZONE.palms;
  return ZONE.jungle;
}
for (let j = 0; j < ZN; j++) for (let i = 0; i < ZN; i++) zones[j * ZN + i] = zoneAt(-HALF + (i + 0.5) / ZN * SIZE, -HALF + (j + 0.5) / ZN * SIZE);

const sandW = new Float32Array(N * N), rockW = new Float32Array(N * N), dirtW = new Float32Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const k = idx(i, j), x = wx(i), z = wz(j), c = coast[k], h = H[k], sl = slope[k];
  const bw = beachWidth(x, z);
  const n = noise.fbm(x / 22, z / 22, 3), n2 = noiseB.fbm(x / 7, z / 7, 2);
  let sand = smoothstep(bw + 5 + n * 5, bw - 3 + n * 5, c);
  if (h < 0.4) sand = 1;
  let rock = smoothstep(0.24 + n2 * 0.035, 0.38 + n2 * 0.035, sl);
  rock = Math.max(rock, smoothstep(135, 172, h + n * 16) * 0.85);
  rock = Math.max(rock, smoothstep(1.2, -0.6, riverDist[k]) * 0.55 * (h > 0.6 ? 1 : 0));        // gravel river bed
  rock = Math.max(rock, smoothstep(0.1, 0.22, sl) * (h < -0.5 ? 0.8 : 0));                       // underwater rock
  const underCanopy = clamp(shade[k], 0, 1);
  let dirt = Math.max(pathMask[k] * 0.95, underCanopy * 0.33 * (0.6 + 0.5 * n2));
  dirt = Math.max(dirt, smoothstep(3.5, 0.5, riverDist[k]) * 0.6);
  dirt = Math.max(dirt, smoothstep(0.13, 0.22, sl) * 0.5);
  dirt = Math.max(dirt, smoothstep(6, 3, Math.hypot(x - CAMP.x, z - CAMP.z)) * 0.8);
  rock = clamp(rock, 0, 1);
  sand = clamp(sand * (1 - rock), 0, 1);
  dirt = clamp(dirt * (1 - rock) * (1 - sand), 0, 1);
  sandW[k] = sand; rockW[k] = rock; dirtW[k] = dirt;
}
for (let j = 0; j < 1024; j++) for (let i = 0; i < 1024; i++) {
  // texel centres map onto the height grid (1024 texels cover the same 1600 m)
  const x = -HALF + (i + 0.5) / 1024 * SIZE, z = -HALF + (j + 0.5) / 1024 * SIZE;
  const o = (j * 1024 + i) * 4;
  splat.data[o + 3] = 255; aux.data[o + 3] = 255;
  splat.data[o] = Math.round(bilinear(sandW, x, z) * 255);
  splat.data[o + 1] = Math.round(bilinear(dirtW, x, z) * 255);
  splat.data[o + 2] = Math.round(bilinear(rockW, x, z) * 255);
  const c = bilinear(coast, x, z);
  aux.data[o] = Math.round(clamp(c / 64 * 0.5 + 0.5, 0, 1) * 255);
  let expo = 0.62 + 0.38 * eastW(x, z);
  expo = lerp(expo, 0.36, bayW(x, z));
  expo = lerp(expo, 0.05, smoothstep(LAGOON.r + 30, LAGOON.r - 5, Math.hypot(x - LAGOON.x, z - LAGOON.z)));
  aux.data[o + 1] = Math.round(expo * 255);
  aux.data[o + 2] = Math.round(clamp(bilinear(shade, x, z), 0, 1) * 255);
}
console.timeEnd('splat');

// ---------------------------------------------------------------- write outputs
const h16 = new Uint16Array(N * N);
for (let k = 0; k < N * N; k++) h16[k] = Math.round(clamp((H[k] - H_MIN) / (H_MAX - H_MIN), 0, 1) * 65535);
fs.writeFileSync(path.join(OUT, 'height.bin'), Buffer.from(h16.buffer));
fs.writeFileSync(path.join(OUT, 'splat.png'), PNG.sync.write(splat, { colorType: 2 }));
fs.writeFileSync(path.join(OUT, 'aux.png'), PNG.sync.write(aux, { colorType: 2 }));
fs.writeFileSync(path.join(OUT, 'zones.bin'), Buffer.from(zones.buffer));

const vegMeta = {}; let off = 0; const chunks = [];
for (const [name, v] of Object.entries(VEG)) {
  const arr = new Float32Array(v.items);
  vegMeta[name] = { offset: off, count: arr.length / 4 };
  off += arr.byteLength; chunks.push(Buffer.from(arr.buffer));
}
fs.writeFileSync(path.join(OUT, 'veg.bin'), Buffer.concat(chunks));

const r3 = (p) => [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.w.toFixed(2)];
const yAt = (p) => ({ ...p, y: +hAt(p.x, p.z).toFixed(2) });
const world = {
  version: 1, size: SIZE, n: N, hMin: H_MIN, hMax: H_MAX, zonesN: ZN,
  zoneNames: ['大海', '月牙湾', '海滩营地', '翡翠泻湖', '椰林', '林间空地', '热带雨林', '瀑布潭', '望海峰', '回声洞', '风之崖', '长浪滩', '老栈桥', '海岸'],
  landmarks: {
    spawn: yAt(SPAWN), camp: yAt(CAMP), clearing: yAt(CLEARING), pool: POOL, summit: SUMMIT, cave: CAVE,
    pier: { ...PIER, y: PIER.deck }, surf: yAt(SURF), lagoon: LAGOON, islet: yAt({ x: LAGOON.x + 12, z: LAGOON.z - 8 }),
    cliffs: yAt({ x: -372, z: -196 }), fall: FALL, spring: (() => { const p = cascade.find((q) => q.u <= BRIM + PERIOD * CASC_STEPS - POOL_RUN * 0.45); return { x: +p.x.toFixed(2), z: +p.z.toFixed(2), y: +p.y.toFixed(2) }; })(),
  },
  river: river.filter((_, k) => k % 2 === 0 || k === river.length - 1).map(r3),
  upper: cascade.map(r3),
  paths, veg: vegMeta,
};
fs.writeFileSync(path.join(OUT, 'world.json'), JSON.stringify(world));

// minimap (also a handy debug view)
{
  const M = 768, img = new PNG({ width: M, height: M, colorType: 2 });
  const sun = [-0.55, 0.65, -0.52];
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const x = -HALF + (i + 0.5) / M * SIZE, z = -HALF + (j + 0.5) / M * SIZE;
    const h = hAt(x, z), e = 2.2;
    const nx = hAt(x - e, z) - hAt(x + e, z), nz = hAt(x, z - e) - hAt(x, z + e), ny = 2 * e;
    const l = Math.hypot(nx, ny, nz);
    const lam = clamp((nx * sun[0] + ny * sun[1] + nz * sun[2]) / l, 0, 1);
    const sh = 0.55 + 0.75 * lam;
    let col;
    if (h < 0) {
      const d = clamp(-h / 14, 0, 1);
      col = [lerp(120, 22, d), lerp(222, 96, d), lerp(214, 160, d)];
      const c = cAt(x, z); if (c > -3.5) col = [235, 248, 244];
    } else {
      const s = bilinear(sandW, x, z), r = bilinear(rockW, x, z), d = bilinear(dirtW, x, z), g = clamp(1 - s - r - d, 0, 1);
      const shd = clamp(bilinear(shade, x, z), 0, 1);
      const grass = [lerp(132, 58, shd), lerp(190, 128, shd), lerp(92, 62, shd)];
      col = [0, 1, 2].map((q) => ([238, 222, 178][q] * s + [146, 138, 128][q] * r + [150, 118, 82][q] * d + grass[q] * g) * sh);
      if (bilinear(riverDist, x, z) < 0.5 && h > 0.2) col = [96, 190, 214];
    }
    const o = (j * M + i) * 4;
    img.data[o + 3] = 255;
    img.data[o] = clamp(col[0], 0, 255); img.data[o + 1] = clamp(col[1], 0, 255); img.data[o + 2] = clamp(col[2], 0, 255);
  }
  fs.writeFileSync(path.join(OUT, 'map.png'), PNG.sync.write(img, { colorType: 2 }));
}

let total = 0; for (const [n, v] of Object.entries(vegMeta)) { total += v.count; }
console.log('veg counts', Object.fromEntries(Object.entries(vegMeta).map(([n, v]) => [n, v.count])), 'total', total);
console.log('summit', SUMMIT, 'pool', POOL, 'fall', FALL, 'spawn', world.landmarks.spawn, 'pier', PIER, 'cave', CAVE, 'river pts', river.length, 'river end', river[river.length - 1]);
