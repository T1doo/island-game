// Bakes the three islands off Crescent Bay: ground on a grid of 0.39 m (four times finer than the big island's), what
// grows on it, the footpaths, and the rock arch, which is the one thing a height field cannot hold.
// Run: node tools/terrain/isles.mjs [--look]     → public/data/isles.png   (--look also writes shaded maps to shots/)
// The game reads it in src/world/isles/. World coordinates: +x east, +z south, away from the bay; y = 0 is the sea.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { makeNoise, mulberry32, clamp, lerp, smoothstep, smin, smax, resample, edt } from './noise.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const HALF = 800, BASE = 1600 / 1024, SUB = 4, D = BASE / SUB;      // the island's grid, and how much finer this one is
const TILE = 32 * BASE;                                            // fine ground comes in squares of 50 m
const PX = 1600 / 1024;                                            // one pixel of the splat map
const SEA_FLOOR = -46;

/**
 * An island is a net of ridges. A ridge is a line of points [x, z, height, steepness to the north, to the south, half width
 * of the crest]; steepness is rise over run. `cove`: a beach that opens to the bay: middle x, the line where the sand ends
 * inland, half width, how strongly the ends of it curve forward, the slope of the ground behind it; `wall`: so many metres
 * further in, the ground may rise by so much more.
 */
const ISLES = [
  {
    id: 'gate', seed: 41, box: [-100, 450, 200, 700], reach: 88,
    ridges: [
      [[-29, 578, 33, 2.2, 2.6, 5], [-20, 577, 29, 3.6, 3.6, 3.8], [0, 577, 28, 3.6, 3.6, 3.8], [12, 577, 28, 1.6, 3, 4], [27, 578, 29, 0.8, 2.3, 4], [41, 580, 37, 0.9, 2.6, 3], [57, 579, 58, 1.35, 3, 3], [69, 576, 45, 1.25, 2.8, 2.4], [84, 576, 30, 0.95, 2.4, 3.5], [99, 572, 18, 0.8, 2, 3.5], [113, 566, 8, 0.75, 1.4, 3]],
      [[60, 574, 46, 1.4, 1.5, 2.4], [71, 559, 27, 1.3, 1.3, 3], [76, 545, 16, 1.25, 1.25, 3.5], [79, 533, 7, 1.1, 1.2, 3]],      // the arms of the cove
      [[16, 573, 24, 1.7, 1.7, 3], [11, 561, 16, 1.7, 1.7, 3], [7, 549, 11, 1.7, 1.7, 2.6], [5, 540, 5, 1.2, 1.2, 2.2]],
      [[-49, 584, 20, 3.4, 3.4, 2], [-54, 586, 14, 3.4, 3.4, 1.6]],                                                           // a stack off the west head
      [[52, 592, 24, 2.2, 2.6, 2.4], [59, 601, 10, 1.6, 1.8, 2]],
      [[20, 566, 15, 0.7, 0.9, 6], [48, 564, 17, 0.75, 0.9, 6]],                                                             // the green slope behind the beach
    ],
    cove: { x: 39, z: 547, half: 35, curve: 0.01, rise: 0.56, slope: 0.1, wall: (x) => [20, lerp(1.5, 4.5, smoothstep(42, 56, x))] },
    arch: { x: -10, z: 577, half: 9.2, top: 16.2, reach: 19 },
    paths: [
      { id: 'climb', pts: [[36, 541], [28, 549], [24, 557], [31, 562], [42, 562], [48, 566], [41, 570.5], [32, 573], [26, 577.5]], slope: 0.52 },
      { id: 'top', pts: [[26, 577.5], [34, 579], [43, 577], [49, 571.5], [57, 568.5], [65, 567.5], [71, 571], [69, 575.5], [63, 574], [57, 578.5]], slope: 0.72, peak: true },
      { id: 'arch', pts: [[26, 577.5], [14, 576.5], [2, 577], [-10, 577], [-21, 577], [-28, 578]], slope: 0.4 },
    ],
  },
  {
    id: 'horns', seed: 77, box: [-200, 450, 0, 650], reach: 80,
    ridges: [
      [[-127, 552, 10, 1.3, 1.8, 2.5], [-115, 549, 22, 0.9, 2.6, 3], [-103, 547, 42, 1.7, 3.2, 2.2], [-97, 544, 36, 1.8, 3, 2], [-90, 541, 19, 1.2, 2.4, 3], [-82, 537, 27, 1.8, 2.8, 2], [-75, 533, 13, 1.4, 1.8, 2.5], [-68, 530, 5, 1, 1.2, 2.5]],
      [[-116, 547, 17, 1.1, 1.3, 3], [-122, 536, 8, 1, 1.3, 3]],
      [[-108, 541, 11, 0.7, 0.9, 5], [-94, 537, 11, 0.7, 0.9, 5]],
      [[-60, 541, 11, 3, 3, 1.8]],
    ],
    cove: { x: -101, z: 529, half: 22, curve: 0.014, rise: 0.56, slope: 0.1, wall: (x) => [lerp(8, 13, smoothstep(-107, -115, x)), 3.5] },
    paths: [{ id: 'horn', pts: [[-101, 526], [-105, 533], [-111, 539], [-114, 545], [-111, 548.5]], slope: 0.62 }],
  },
  {
    id: 'skerry', seed: 19, box: [100, 450, 300, 650], reach: 55,
    ridges: [
      [[202, 545, 6, 0.8, 1.6, 3], [211, 544, 14, 0.9, 2.4, 3], [220, 541, 10, 0.8, 2, 3], [230, 537, 4.5, 0.7, 1.3, 3]],
      [[237, 546, 7, 2.2, 2.2, 1.8]],
      [[195, 535, 3, 0.7, 0.8, 3]],
    ],
    cove: { x: 213, z: 533, half: 17, curve: 0.018, rise: 0.45, slope: 0.09 },
    paths: [],
  },
];

const look = process.argv.includes('--look');
const out = { isles: [], veg: {}, base: BASE, sub: SUB, tile: TILE };
const chunks = [];                                                  // the bytes behind the head of the file
let used = 0;
const store = (bytes) => { const at = used; chunks.push(bytes); used += bytes.length; return at; };

/** Sixteen-bit numbers as differences from what their neighbours suggest, low bytes and high bytes apart: packs small. */
function pack16(v, w) {
  const n = v.length, b = Buffer.alloc(n * 2);
  for (let k = 0; k < n; k++) {
    const i = k % w, l = i ? v[k - 1] : 0, u = k >= w ? v[k - w] : 0, c = i && k >= w ? v[k - w - 1] : 0;
    const guess = k < w ? l : i ? l + u - c : u, d = (v[k] - guess) & 65535, z = d < 32768 ? d * 2 : (65535 - d) * 2 + 1;
    b[k] = z & 255; b[n + k] = z >> 8;
  }
  return b;
}
function pack8(v, w) { const b = Buffer.alloc(v.length); for (let k = 0; k < v.length; k++) b[k] = (v[k] - (k % w ? v[k - 1] : k >= w ? v[k - w] : 0)) & 255; return b; }

for (const isle of ISLES) {
  const noise = makeNoise(isle.seed), rnd = mulberry32(isle.seed * 7 + 1);
  const [X0, Z0, X1, Z1] = isle.box, W = Math.round((X1 - X0) / D) + 1, T = Math.round((Z1 - Z0) / D) + 1;
  const wx = (i) => X0 + i * D, wz = (j) => Z0 + j * D;
  let H = new Float32Array(W * T);
  const at = (A, x, z) => {
    const fx = clamp((x - X0) / D, 0, W - 1.001), fz = clamp((z - Z0) / D, 0, T - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * W + i;
    return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + W] * (1 - u) + A[k + W + 1] * u) * v;
  };
  const each = (fn) => { for (let j = 0; j < T; j++) for (let i = 0; i < W; i++) fn(j * W + i, wx(i), wz(j), i, j); };
  const { cove, arch } = isle;
  /** how much a point belongs to the cove, and the height its sand would have there */
  const inCove = (x) => smoothstep(cove.half, cove.half - 13, Math.abs(x - cove.x));
  const backLine = (x) => cove.z - cove.curve * (x - cove.x) ** 2 + 1.6 * noise.simplex(x / 13, 4.4);
  const sandAt = (x, z) => 1.75 - 3.4 * (1 - inCove(x + 1.5 * noise.simplex(z / 8, 6))) ** 2 - cove.slope * Math.max(0, backLine(x) - z) - 0.012 * Math.max(0, backLine(x) - z - 14) ** 1.5;

  // ---- 1. the ridges, with their sides broken into spurs and gullies
  const RID = isle.ridges;
  each((k, x, z) => {
    const px = x + 3.4 * noise.fbm(x / 23, z / 23, 3) + 1.1 * noise.simplex(x / 6.5, z / 6.5 + 7), pz = z + 3.4 * noise.fbm(x / 23 + 50, z / 23, 3) + 1.1 * noise.simplex(x / 6.5 + 31, z / 6.5);
    let h = -60;
    for (const line of RID) {
      let one = -60;
      const m = Math.max(1, line.length - 1);
      for (let q = 0; q < m; q++) {
        const a = line[q], b = line[Math.min(q + 1, line.length - 1)], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
        const t = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / l2, 0, 1), s = t * t * (3 - 2 * t);
        const ox = px - a[0] - dx * t, oz = pz - a[1] - dz * t, d = Math.hypot(ox, oz);
        const south = smoothstep(-0.7, 0.7, oz / (d || 1)), st = lerp(lerp(a[3], b[3], s), lerp(a[4], b[4], s), south), c = lerp(a[5], b[5], s);
        // a rounded crest, then an even fall
        one = Math.max(one, lerp(a[2], b[2], s) - st * (Math.sqrt(Math.max(0, d - c * 0.55) ** 2 + c * c * 0.35) - c * 0.59));
      }
      h = smax(h, one, 2.2);
    }
    const high = smoothstep(-4, 12, h);
    // gullies run down the sides, crags stand between them
    h += high * (4.6 * (noise.ridged(x / 25 + 3, z / 25, 4) - 0.42) + 1.5 * noise.fbm(x / 9, z / 9, 3));
    H[k] = h;
  });

  // ---- 2. the cove: a floor of sand, and behind it ground that rises gently enough to walk up
  each((k, x, z) => {
    const m = inCove(x + 2 * noise.simplex(z / 11, 9));
    if (m <= 0) return;
    const back = z - backLine(x), cap = back < 0 ? sandAt(x, z) : 1.75 + cove.rise * back * smoothstep(-2, 9, back) + (cove.wall ? cove.wall(x)[1] * Math.max(0, back - cove.wall(x)[0]) : 0) + 0.9 * noise.fbm(x / 12, z / 12, 3) * smoothstep(2, 12, back);
    if (back > -3 && back < 24) H[k] = Math.max(H[k], lerp(-60, Math.min(cap, 1.75 + 0.3 * back) - 0.4, smoothstep(0, 0.6, m)) - 30 * smoothstep(12, 24, back));
    H[k] = lerp(H[k], smin(H[k], cap, 1.6), m);
    if (back < 7 && back > -60) H[k] = Math.max(H[k], lerp(-60, Math.min(cap, 2.2), smoothstep(0, 0.35, m)) - smoothstep(1.5, 7, back) * 40);
  });

  // ---- 3. beds of stone: hard ones stand out as ledges, soft ones fall back. They dip to the east.
  const bedOf = (x, y, z) => y + 0.17 * (x - X0) - 0.07 * (z - Z0) + 1.9 * noise.fbm(x / 34 + 9, z / 34, 2);
  const steepOf = (A, k, i, j) => { const l = A[k - (i > 0 ? 1 : 0)], r = A[k + (i < W - 1 ? 1 : 0)], u = A[k - (j > 0 ? W : 0)], d = A[k + (j < T - 1 ? W : 0)]; return Math.hypot(r - l, d - u) / (2 * D); };
  const layBeds = (much) => {
    const from = H.slice();
    each((k, x, z, i, j) => {
      const y = from[k];
      if (y < -3) return;
      const s = smoothstep(0.62, 1.15, steepOf(from, k, i, j)) * smoothstep(-1.5, 2.5, y);
      if (s <= 0) return;
      let dy = 0;
      for (const [thick, share, sharp] of [[5.2, 0.62, 0.3], [1.7, 0.42, 0.34]]) {
        const b = bedOf(x, y, z) / thick, f = b - Math.floor(b), hard = 0.55 + 0.45 * noise.simplex(Math.floor(b) * 3.7, thick + x / 60);
        const g = f < sharp ? smoothstep(0, 1, f / sharp) * 0.86 : 0.86 + 0.14 * (f - sharp) / (1 - sharp);      // a riser, then a tread
        dy += (g - f) * thick * share * hard;
      }
      H[k] = y + dy * s * much;
    });
  };
  layBeds(0.7);

  // ---- 4. rain: drops that carry rock down and lay it at the foot
  {
    const R = 4, drops = Math.round(W * T * 0.55), brush = [];
    let sum = 0;
    for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) { const w = Math.max(0, R - Math.hypot(a, b)); if (w > 0) { brush.push([a, b, w]); sum += w; } }
    for (const b of brush) b[2] /= sum;
    for (let n = 0; n < drops; n++) {
      let x = 2 + rnd() * (W - 5), z = 2 + rnd() * (T - 5), dx = 0, dz = 0, v = 1, water = 1, load = 0;
      if (H[(z | 0) * W + (x | 0)] < 1) continue;
      for (let life = 0; life < 46; life++) {
        const i = x | 0, j = z | 0, u = x - i, w = z - j, k = j * W + i, a = H[k], b = H[k + 1], c = H[k + W], d = H[k + W + 1];
        const gx = (b - a) * (1 - w) + (d - c) * w, gz = (c - a) * (1 - u) + (d - b) * u, y = (a * (1 - u) + b * u) * (1 - w) + (c * (1 - u) + d * u) * w;
        dx = dx * 0.12 - gx * 0.88; dz = dz * 0.12 - gz * 0.88;
        const l = Math.hypot(dx, dz);
        if (l < 1e-5) break;
        dx /= l; dz /= l; x += dx; z += dz;
        if (x < 4 || z < 4 || x > W - 6 || z > T - 6) break;
        const i2 = x | 0, j2 = z | 0, u2 = x - i2, w2 = z - j2, k2 = j2 * W + i2;
        const y2 = (H[k2] * (1 - u2) + H[k2 + 1] * u2) * (1 - w2) + (H[k2 + W] * (1 - u2) + H[k2 + W + 1] * u2) * w2, fall = y2 - y;
        const can = Math.max(-fall, 0.01) * v * water * 5;
        if (load > can || fall > 0) {
          const put = fall > 0 ? Math.min(fall, load) : (load - can) * 0.25;
          load -= put;
          H[k] += put * (1 - u) * (1 - w); H[k + 1] += put * u * (1 - w); H[k + W] += put * (1 - u) * w; H[k + W + 1] += put * u * w;
        } else {
          const take = Math.min((can - load) * 0.16, -fall);
          for (const [p, q, s] of brush) H[(j + q) * W + i + p] -= take * s;
          load += take;
        }
        v = Math.sqrt(Math.max(0, v * v - fall * 2.4)); water *= 0.97;
        if (y2 < 0.2) break;
      }
    }
    // loose ground settles: what is neither rock face nor sand is smoothed a little
    for (let pass = 0; pass < 3; pass++) {
      const from = H.slice();
      each((k, x, z, i, j) => {
        if (i < 1 || j < 1 || i > W - 2 || j > T - 2) return;
        const soft = 1 - smoothstep(0.55, 0.95, steepOf(from, k, i, j)), mean = (from[k - 1] + from[k + 1] + from[k - W] + from[k + W]) / 4;
        H[k] = lerp(from[k], mean, 0.34 + 0.4 * soft);
      });
    }
  }

  // rills cut side by side into a cliff look like a curtain: on steep rock only the broad ones stay
  for (let pass = 0; pass < 14; pass++) {
    const from = H.slice();
    each((k, x, z, i, j) => {
      if (i < 1 || j < 1 || i > W - 2 || j > T - 2 || from[k] < -2) return;
      const s = smoothstep(1.0, 1.7, steepOf(from, k, i, j));
      if (s > 0) H[k] = lerp(from[k], (from[k - 1] + from[k + 1] + from[k - W] + from[k + W]) / 4, 0.85 * s);
    });
  }
  layBeds(0.9);                                                    // the rain has softened them: the hard ones stand out again
  { let b = 0; each((k) => { if (H[k] > H[b]) b = k; }); console.log(`  highest ${H[b].toFixed(1)} at ${wx(b % W).toFixed(1)}, ${wz(Math.floor(b / W)).toFixed(1)}`); }
  // ---- 5. the footpaths: evenly rising, cut into the slope on one side and built up on the other
  const trail = new Float32Array(W * T), paths = [];
  const alongPath = (s, radius, fn) => {
    const best = new Map(), r = Math.ceil(radius / D) + 1;
    s.forEach((p, n) => {
      const ci = Math.round((p.x - X0) / D), cj = Math.round((p.z - Z0) / D);
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        const d = Math.hypot(wx(i) - p.x, wz(j) - p.z), key = j * W + i, b = best.get(key);
        if (d <= radius && (!b || d < b[0])) best.set(key, [d, n]);
      }
    });
    for (const [key, [d, n]] of best) fn(key, d, s[n]);
  };
  const ends = new Map();                                          // where paths meet they are at one height
  for (const def of isle.paths) {
    const s = resample(def.pts, 0.4), n = s.length - 1;
    let e = s.map((p) => at(H, p.x, p.z));
    const fix = (p) => { for (const [q, y] of ends) if (Math.hypot(q.x - p.x, q.z - p.z) < 0.6) return y; return null; };
    const head = fix(s[0]), foot = def.peak ? e[n] : fix(s[n]);
    for (let it = 0; it < 60; it++) e = e.map((v, k) => (e[Math.max(0, k - 1)] + v * 2 + e[Math.min(n, k + 1)]) / 4);
    for (let it = 0; it < 1500; it++) {                               // no piece steeper than it may be, cut and fill in balance
      if (head !== null) e[0] = head;
      if (foot !== null) e[n] = foot;
      for (let k = 1; k <= n; k++) { const run = def.slope * (s[k].s - s[k - 1].s), over = Math.abs(e[k] - e[k - 1]) - run; if (over > 0) { const g = Math.sign(e[k] - e[k - 1]) * over / 2; e[k - 1] += g; e[k] -= g; } }
      for (let k = n; k > 0; k--) { const run = def.slope * (s[k].s - s[k - 1].s), over = Math.abs(e[k] - e[k - 1]) - run; if (over > 0) { const g = Math.sign(e[k] - e[k - 1]) * over / 2; e[k - 1] += g; e[k] -= g; } }
    }
    s.forEach((p, k) => { p.y = e[k]; });
    for (const k of [0, n]) if (fix(s[k]) === null) ends.set(s[k], s[k].y);
    for (let k = 0; k <= n; k += 5) ends.set(s[k], s[k].y);
    const steepest = Math.max(...e.map((v, k) => (k ? Math.abs(v - e[k - 1]) / (s[k].s - s[k - 1].s) : 0)));
    console.log(`  path ${def.id}: ${s[n].s.toFixed(0)} m, ${e[0].toFixed(1)} → ${e[n].toFixed(1)} m, steepest ${(Math.atan(steepest) * 57.3).toFixed(0)}°`);
    alongPath(s, 4.4, (k, d, p) => {
      const x = X0 + (k % W) * D, z = Z0 + Math.floor(k / W) * D, wob = 0.3 * noise.simplex(x / 3.1, z / 3.1), y = p.y + 0.05 * noise.simplex(x / 1.3, z / 1.3);
      const gap = Math.abs(H[k] - y), blend = clamp(0.9 + gap * 0.55, 1, 3.2);
      H[k] = lerp(H[k], y, smoothstep(1.0 + blend, 0.95, d));
      trail[k] = Math.max(trail[k], smoothstep(1.35, 0.55, d + wob));
    });
    paths.push({ id: def.id, pts: s.filter((_, k) => k % 6 === 0 || k === n).map((p) => [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)]) });
  }

  // ---- 6. the summit is a place to stand on
  const flatten = (x0, z0, r, y0) => each((k, x, z) => { if (trail[k] > 0.02 && Math.hypot(x - x0, z - z0) > r * 0.6) return; const d = Math.hypot(x - x0, z - z0) + 0.4 * noise.simplex(x / 2, z / 2); if (d < r + 2) H[k] = lerp(H[k], y0, smoothstep(r + 2, r * 0.7, d)); });
  const spots = {};
  if (isle.id === 'gate') {
    const top = paths[1].pts.at(-1), west = paths[2].pts.at(-1);
    // what the levelling and the path leave standing are blades of stone: the weather has rounded them
    const ease = (x0, z0, r, passes) => {
      for (let pass = 0; pass < passes; pass++) {
        const from = H.slice();
        each((k, x, z, i, j) => { const w = smoothstep(r, r * 0.55, Math.hypot(x - x0, z - z0)) * (1 - 0.85 * trail[k]); if (w > 0) H[k] = lerp(from[k], (from[k - 1] + from[k + 1] + from[k - W] + from[k + W]) / 4, 0.85 * w); });
      }
    };
    flatten(top[0], top[2], 3.1, top[1]); flatten(west[0], west[2], 3, west[1]);
    ease(top[0], top[2], 7, 10); ease(west[0], west[2], 9, 14);
    spots.top = top; spots.west = west; spots.saddle = paths[0].pts.at(-1);
  }

  // ---- 7. the sea has broken through the ridge: the ground opens, the stone above it becomes a mesh (below)
  const whole = H.slice();
  if (arch) each((k, x, z) => {
    const u = Math.abs(x - arch.x + 1.3 * noise.simplex(z / 7, 3)) - arch.half + 0.7 * noise.simplex(x / 3, z / 3), floor = -3.4 + 0.5 * noise.fbm(x / 5, z / 5, 2);
    H[k] = smin(H[k], floor + Math.max(0, u) * 6 + Math.max(0, Math.abs(z - arch.z) - 17) * 3, 0.8);
  });

  // ---- 8. the shore: metres to the nearest coast, then the sea's own work
  const land = new Uint8Array(W * T); each((k) => { land[k] = H[k] > 0 ? 1 : 0; });
  const far = (want) => {
    const n = Math.max(W, T), f = new Uint8Array(n * n), A = new Float32Array(W * T);
    each((k, x, z, i, j) => { if (land[k] === want) f[j * n + i] = 1; });
    const d = edt(f, n);
    each((k, x, z, i, j) => { A[k] = Math.min(1e4, d[j * n + i]); });
    return A;
  };
  let off = far(1);
  const inland = far(0);
  const sandy = new Float32Array(W * T);
  each((k, x, z) => {
    const m = inCove(x), back = backLine(x) - z;
    sandy[k] = m * smoothstep(-3.2, -0.6, back + 1.1 * noise.fbm(x / 6, z / 6, 2)) * smoothstep(3.4, 2.3, H[k]);
    const s = sandy[k], w = noise.fbm(x / 26, z / 26, 2) * 0.6 + 0.4 * noise.simplex(x / 9, z / 9);
    if (land[k]) {
      // a bench at the waterline, cut by the waves, with the foot of the rock worn back behind it
      const c = inland[k] * D;
      if (s < 1 && H[k] < 7) { const wide = 2.6 + 1.8 * noise.simplex(x / 14 + 5, z / 14), bench = 0.28 + 0.4 * noise.ridged(x / 5, z / 5, 2) + 0.1 * c; if (c < wide + 2) H[k] = lerp(H[k], Math.min(H[k], bench), (1 - s) * smoothstep(wide + 1.6, wide, c)); }
      return;
    }
    // under water: a rough shelf of rock and sand, a slope, then down to the plain
    const d = Math.max(0, off[k] * D) * 90 / isle.reach, d2 = Math.max(0, d + w * 3);
    const shelf = -0.35 - 0.13 * Math.min(d2, 26) - 9 * smoothstep(20, 46, d2) - 44 * smoothstep(38, 92, d2);
    const crag = (1 - smoothstep(9, 20, d)) * Math.max(0, noise.fbm(x / 7, z / 7, 3) + 0.05) * 3.4;
    const beach = m > 0 ? sandAt(x, z) : -99;
    let y = Math.min(shelf + crag, -0.12);
    if (arch) { const g = smoothstep(arch.half + 3, arch.half - 3, Math.abs(x - arch.x)) * smoothstep(30, 14, Math.abs(z - arch.z)); y = lerp(y, Math.min(y, -3.2 + 0.5 * noise.fbm(x / 5, z / 5, 2)), g); }
    H[k] = lerp(y, Math.max(y - 40 * (1 - m), Math.min(-0.02, Math.max(beach, shelf))), smoothstep(0, 0.5, m) * smoothstep(-6, 2, back) * smoothstep(46, 30, back));
  });
  { // the edge between bench and shelf is broken, not cut with a knife
    const from = H.slice();
    each((k, x, z, i, j) => { if (i < 1 || j < 1 || i > W - 2 || j > T - 2 || Math.abs(from[k]) > 1.6) return; H[k] = lerp(from[k], (from[k - 1] + from[k + 1] + from[k - W] + from[k + W]) / 4, 0.55); });
  }
  each((k) => { land[k] = H[k] > 0 ? 1 : 0; });
  off = far(1); const inside = far(0);

  // ---- 9. what the ground is made of
  const rock = new Float32Array(W * T), shade = new Float32Array(W * T), steep = new Float32Array(W * T);
  each((k, x, z, i, j) => {
    const R = 2, l = H[k - Math.min(R, i)], r = H[k + Math.min(R, W - 1 - i)], u = H[k - Math.min(R, j) * W], d = H[k + Math.min(R, T - 1 - j) * W];
    steep[k] = Math.hypot(r - l, d - u) / (2 * R * D);
    const y = H[k], n = 0.5 * noise.fbm(x / 7, z / 7, 3);
    let b = smoothstep(0.8, 1.15, steep[k] + n * 0.4);
    b = Math.max(b, smoothstep(2.6, 1.1, y + n * 1.6) * (1 - sandy[k]));                       // bare where the spray reaches
    if (y < 0) b = (1 - sandy[k]) * smoothstep(22, 9, off[k] * D + 9 * n) * smoothstep(-0.25, 0.2, n + 0.25);
    b = Math.max(b, smoothstep(30, 44, y + n * 8) * 0.55);                                     // and thin turf at the top
    rock[k] = clamp(b, 0, 1) * (1 - sandy[k]);
  });

  // ---- 10. what grows: roots only where there is soil, thick in the hollow behind the beach, low and wind-bent higher up
  const taken = [], veg = {};
  const plant = (type, x, z, sc, room) => { (veg[type] ??= []).push(+x.toFixed(2), +z.toFixed(2), +(rnd() * 6.283).toFixed(2), +sc.toFixed(2)); taken.push([x, z, room]); };
  const free = (x, z, room) => taken.every(([a, b, r]) => (a - x) ** 2 + (b - z) ** 2 > (r + room) ** 2);
  const offPath = (x, z) => { let d = 99; for (const p of paths) for (const q of p.pts) d = Math.min(d, Math.hypot(q[0] - x, q[2] - z)); for (const q of Object.values(spots)) d = Math.min(d, Math.hypot(q[0] - x, q[2] - z) - 2.6); return d; };
  const uneven = (x, z, r) => { let lo = 1e9, hi = -1e9; for (let a = 0; a < 8; a++) { const y = at(H, x + Math.cos(a * 0.785) * r, z + Math.sin(a * 0.785) * r); lo = Math.min(lo, y); hi = Math.max(hi, y); } return (hi - lo) / (2 * r); };
  const scatter = (type, tries, room, lo, hi, ok) => {
    for (let n = 0; n < tries; n++) {
      const x = X0 + rnd() * (X1 - X0), z = Z0 + rnd() * (Z1 - Z0), y = at(H, x, z);
      if (y < 0.05 || Math.abs(x) + Math.abs(z) > 4000) continue;
      if (arch && Math.abs(x - arch.x) < arch.reach && Math.abs(z - arch.z) < 14 && y > 3) continue;
      const s = { x, y, z, st: at(steep, x, z), rock: at(rock, x, z), sand: at(sandy, x, z), path: offPath(x, z), sea: at(inside, x, z) * D };
      if (ok(s) && free(x, z, room)) plant(type, x, z, lo + rnd() * (hi - lo), room);
    }
  };
  const K = (X1 - X0) * (Z1 - Z0) / 90000, soil = (s) => s.rock < 0.45 && s.sand < 0.4;
  scatter('palm', 9000 * K, 1.7, 0.72, 1.02, (s) => s.y > 1.25 && s.y < 9 && s.st < 0.62 && s.path > 1.6 && s.rock < 0.4 && uneven(s.x, s.z, 1) < 0.7 && rnd() < (s.y < 5 ? 0.5 : 0.12));
  scatter('palmB', 5000 * K, 1.8, 0.7, 1, (s) => s.y > 1.4 && s.y < 14 && s.st < 0.66 && s.path > 1.7 && s.rock < 0.4 && uneven(s.x, s.z, 1) < 0.7 && rnd() < 0.12);
  scatter('treeA', 9000 * K, 2.7, 0.42, 0.66, (s) => s.y > 6 && s.y < 32 && s.st < 0.72 && s.path > 2.4 && soil(s) && uneven(s.x, s.z, 1) < 0.75 && rnd() < 0.3);
  scatter('treeB', 6000 * K, 2.6, 0.42, 0.62, (s) => s.y > 5 && s.y < 26 && s.st < 0.72 && s.path > 2.4 && soil(s) && uneven(s.x, s.z, 1) < 0.75 && rnd() < 0.3);
  scatter('rockC', 16000 * K, 3.2, 0.5, 0.95, (s) => s.y > 0.12 && s.y < 1.4 && s.sea < 5 && s.sand < 0.05 && s.st < 0.8 && rnd() < 0.22);         // fallen from the cliffs, washed by the sea
  scatter('rockB', 22000 * K, 1.5, 0.55, 1.25, (s) => s.y > 0.08 && s.y < 2.2 && s.st < 0.9 && s.path > 2 && (s.sand < 0.1 ? rnd() < 0.3 : rnd() < 0.03));
  scatter('rockB', 5000 * K, 1.8, 0.45, 0.9, (s) => s.y > 6 && s.st < 0.75 && s.path > 2 && s.st > 0.3 && rnd() < 0.12);
  scatter('bush', 26000 * K, 0.95, 0.5, 0.95, (s) => s.y > 2.1 && s.st < 1.05 && s.path > 1.5 && s.rock < 0.7 && rnd() < 0.34);
  scatter('flowerBush', 9000 * K, 0.95, 0.5, 0.85, (s) => s.y > 2.1 && s.st < 0.85 && s.path > 1.4 && soil(s) && rnd() < 0.12);
  scatter('shrub', 16000 * K, 0.7, 0.6, 1.05, (s) => s.y > 2 && s.st < 1.05 && s.path > 1.2 && s.rock < 0.75 && rnd() < 0.2);
  scatter('fern', 26000 * K, 0.42, 0.6, 1.15, (s) => s.y > 2.4 && s.st < 1.1 && s.path > 0.95 && s.rock < 0.8 && rnd() < 0.34);
  scatter('tropic', 9000 * K, 0.5, 0.7, 1.1, (s) => s.y > 2.2 && s.y < 15 && s.st < 0.7 && s.path > 1 && soil(s) && rnd() < 0.3);
  scatter('rockA', 20000 * K, 0.5, 0.6, 1.5, (s) => s.y > 0.05 && s.st < 0.9 && s.path > 1 && (s.y < 2.4 ? s.sand < 0.6 : s.rock > 0.3) && rnd() < 0.2);
  scatter('flower', 14000 * K, 0.35, 0.8, 1.2, (s) => s.y > 2.2 && s.st < 0.7 && s.path > 0.85 && soil(s) && rnd() < 0.3);
  scatter('weed', 14000 * K, 0.35, 0.8, 1.3, (s) => s.y > 1.9 && s.st < 0.8 && s.path > 0.8 && s.rock < 0.6 && rnd() < 0.3);
  scatter('driftwood', 1500 * K, 2, 0.8, 1.1, (s) => s.sand > 0.8 && s.y > 0.7 && s.y < 1.5 && s.path > 3 && rnd() < 0.12);
  scatter('conch', 2500 * K, 1, 0.9, 1.2, (s) => s.sand > 0.8 && s.y > 0.15 && s.y < 1.1 && rnd() < 0.15);
  // shade under the crowns: the lawn thins there and leaves lie on the ground
  for (const [type, r] of [['treeA', 4.2], ['treeB', 4], ['palm', 2.4], ['palmB', 2.4]]) for (let n = 0; n < (veg[type]?.length ?? 0); n += 4) {
    const x = veg[type][n], z = veg[type][n + 1], c = Math.ceil(r / D), ci = Math.round((x - X0) / D), cj = Math.round((z - Z0) / D);
    for (let j = cj - c; j <= cj + c; j++) for (let i = ci - c; i <= ci + c; i++) if (i >= 0 && j >= 0 && i < W && j < T) { const k = j * W + i; shade[k] = Math.max(shade[k], (type[0] === 't' ? 0.62 : 0.34) * smoothstep(r, r * 0.3, Math.hypot(wx(i) - x, wz(j) - z))); }
  }
  for (const [type, list] of Object.entries(veg)) (out.veg[type] ??= []).push(...list);

  // ---- 11. on the lawn the coarse grid is what the grass shader knows: there the fine ground keeps to it
  each((k, x, z, i, j) => {
    const lawn = (1 - smoothstep(0.35, 0.7, steep[k])) * (1 - rock[k]) * (H[k] > 0.6 ? 1 : 0);
    if (lawn <= 0) return;
    const a = Math.min(i - (i % SUB), W - 1 - SUB), b = Math.min(j - (j % SUB), T - 1 - SUB), u = (i - a) / SUB, v = (j - b) / SUB, o = b * W + a, q = (di, dj) => whole2(o + di * SUB + dj * SUB * W);
    H[k] = lerp(H[k], u + v <= 1 ? q(0, 0) + (q(1, 0) - q(0, 0)) * u + (q(0, 1) - q(0, 0)) * v : q(1, 1) + (q(0, 1) - q(1, 1)) * (1 - u) + (q(1, 0) - q(1, 1)) * (1 - v), lawn * 0.85);
  });
  function whole2(k) { return H[k]; }

  // ---- write it down
  const q16 = (y) => clamp(Math.round((y + 60) * 400), 0, 65535);
  const rec = { id: isle.id, box: isle.box, reach: isle.reach, paths, spots, tiles: [] };
  const cw = Math.round((X1 - X0) / BASE) + 1, ct = Math.round((Z1 - Z0) / BASE) + 1, coarse = new Uint16Array(cw * ct);
  for (let j = 0; j < ct; j++) for (let i = 0; i < cw; i++) coarse[j * cw + i] = q16(Math.max(SEA_FLOOR - 8, H[j * SUB * W + i * SUB]));
  rec.coarse = { at: store(pack16(coarse, cw)), w: cw, h: ct };
  // fine ground only where some of it is dry, always for whole chunks of the terrain (four squares, 100 m)
  const S = 32 * SUB, squares = [], dry = new Set(), chunkOf = (t) => `${Math.floor((t.x + HALF + 1) / 100)},${Math.floor((t.z + HALF + 1) / 100)}`;
  for (let tj = 0; tj * S < T - 1; tj++) for (let ti = 0; ti * S < W - 1; ti++) {
    const f = new Uint16Array((S + 1) * (S + 1)), t = { x: X0 + ti * TILE, z: Z0 + tj * TILE, f };
    for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) { const y = H[(tj * S + j) * W + ti * S + i]; f[j * (S + 1) + i] = q16(y); if (y > 0.15) dry.add(chunkOf(t)); }
    squares.push(t);
  }
  for (const t of squares) if (dry.has(chunkOf(t))) rec.tiles.push({ x: t.x, z: t.z, at: store(pack16(t.f, S + 1)) });
  const mw = Math.round((X1 - X0) / PX), mt = Math.round((Z1 - Z0) / PX), layers = ['sand', 'path', 'rock', 'shore', 'shade'].map(() => new Uint8Array(mw * mt));
  for (let j = 0; j < mt; j++) for (let i = 0; i < mw; i++) {
    const x = X0 + (i + 0.5) * PX, z = Z0 + (j + 0.5) * PX, k = j * mw + i, y = at(H, x, z), r = at(rock, x, z), t = at(trail, x, z) * (y > 0.4 ? 1 : 0) * (1 - 0.9 * at(sandy, x, z));
    const bridge = arch && Math.abs(x - arch.x) < arch.reach - 2 && Math.abs(z - arch.z) < 12;          // the stone of the arch reads the map from above
    const s = bridge ? 0 : y < 0 ? 1 - r : at(sandy, x, z);
    layers[0][k] = 255 * clamp(s, 0, 1) * (1 - t); layers[1][k] = 255 * t; layers[2][k] = bridge ? 255 : 255 * r * (1 - t);
    layers[3][k] = clamp(128 + 2 * D * (at(inside, x, z) - at(off, x, z)), 0, 255);
    layers[4][k] = 255 * at(shade, x, z);
  }
  rec.map = { w: mw, h: mt, at: layers.map((l) => store(pack8(l, mw))) };

  if (arch) {
    // the top of the arch: the ridge without its thin blades, and a way across that is as wide as a path
    const way = paths.find((p) => p.id === 'arch').pts, wayAt = (x) => { let q = 1; while (q < way.length - 1 && way[q][0] > x) q++; const [a, b] = [way[q - 1], way[q]], t = clamp((x - a[0]) / (b[0] - a[0]), 0, 1); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };
    const crest = (x, z) => {
      let sum = 0, n = 0;
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const w = 1 / (1 + a * a + b * b); sum += w * at(whole, x + a * 0.8, z + b * 0.8); n += w; }
      const [y, mid] = wayAt(x), d = Math.abs(z - mid);
      const free = 40 * smoothstep(arch.half, arch.half + 4, Math.abs(x - arch.x));
      return lerp(clamp(sum / n, y - 2.5 - free - Math.max(0, d - 2.5) * 3, y + 2.2 + free), y, smoothstep(2.4, 1.3, d));
    };
    rec.arch = bakeArch(isle, noise, crest, (x, z) => at(H, x, z));
  }
  out.isles.push(rec);
  console.log(`${isle.id}: top ${H.reduce((a, b) => Math.max(a, b), -99).toFixed(1)} m, ${rec.tiles.length} fine squares, plants ${Object.entries(veg).map(([t, l]) => `${t} ${l.length / 4}`).join(', ')}`);

  if (look) {
    const png = new PNG({ width: W, height: T });
    each((k, x, z, i, j) => {
      const l = H[k - (i ? 1 : 0)], r = H[k + (i < W - 1 ? 1 : 0)], u = H[k - (j ? W : 0)], d = H[k + (j < T - 1 ? W : 0)], nx = (l - r) / (2 * D), nz = (u - d) / (2 * D), n = Math.hypot(nx, 1, nz);
      const lit = clamp((nx * -0.5 + 0.7 + nz * -0.5) / n, 0.08, 1), o = k * 4, y = H[k];
      const c = y < 0 ? [60, 150 + y * 3, 190 + y * 2] : trail[k] > 0.4 ? [190, 130, 80] : sandy[k] > 0.5 ? [240, 220, 170] : rock[k] > 0.5 ? [170, 140, 115] : [95, 150, 60];
      for (let q = 0; q < 3; q++) png.data[o + q] = clamp(c[q] * (0.35 + 0.8 * lit), 0, 255); png.data[o + 3] = 255;
    });
    for (const [type, col] of [['palm', [0, 90, 0]], ['palmB', [0, 90, 0]], ['treeA', [0, 60, 20]], ['treeB', [0, 60, 20]], ['rockC', [60, 40, 40]], ['bush', [40, 110, 20]]]) for (let n = 0; n < (veg[type]?.length ?? 0); n += 4) {
      const i = Math.round((veg[type][n] - X0) / D), j = Math.round((veg[type][n + 1] - Z0) / D);
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const o = ((j + b) * W + i + a) * 4; col.forEach((c, q) => { png.data[o + q] = c; }); }
    }
    fs.mkdirSync(path.join(ROOT, 'shots'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, `shots/isle-${isle.id}.png`), PNG.sync.write(png));
  }
}

/** The stone over the passage: everything under the old crest of the ridge and outside the opening, as a mesh (surface nets). */
function bakeArch(isle, noise, crest, ground) {
  const a = isle.arch, V = 0.55, lo = [a.x - a.reach - 1, -4.4, a.z - 16], n = [Math.ceil((a.reach * 2 + 2) / V) + 1, Math.ceil(33 / V) + 1, Math.ceil(32 / V) + 1];
  const n3 = (x, y, z) => (noise.simplex(x + z * 0.31, y - z * 0.27) + noise.simplex(z + y * 0.37 + 40, x - y * 0.29) + noise.simplex(y + x * 0.23 + 80, z + x * 0.33)) / 1.9;
  const field = (x, y, z) => {
    const u = x - a.x, side = Math.abs(u);
    const over = Math.max(smoothstep(a.reach - 3, a.reach, side) * 3, smoothstep(a.half + 0.5, a.half + 4, side) * 0.35);      // dives under the ground on both sides
    // the walls are straighter than a height field could hold them
    const c = crest(x, z), wz = z - a.z + 1.1 * n3(x / 9, y / 9, z / 9), wall = Math.abs(wz) - 4.1 - 0.085 * Math.max(0, 22 - y) ;
    let d = Math.max((y - (c - over)) * 0.72, wall * 0.9 - smoothstep(a.half - 1.5, a.half + 3.5, side) * 12);
    // the opening: a pointed vault, wider at both mouths, its springing worn back by the tide
    const flare = 1 + Math.min(0.13, 0.0016 * wz * wz), hw = a.half * flare + 0.5 * n3(z / 6, y / 5, x / 6), hy = a.top * flare;
    const q = Math.sqrt((u / hw) ** 2 + Math.max(0, (y + 1.5) / (hy + 1.5)) ** 2.3) - 1;
    d = Math.max(d, -q * hw * 0.8);
    // beds of stone, and the rough skin of it
    const b = (y + 0.17 * x - 0.07 * z) / 1.7, f = b - Math.floor(b);
    const calm = smoothstep(-0.1, -1.2, y - c), skin = calm * 0.34 * (smoothstep(0, 0.3, f) - f) + 0.55 * n3(x / 4.2, y / 3.1, z / 4.2) * smoothstep(-0.4, -3, y - c) + 0.2 * n3(x / 1.5, y / 1.2, z / 1.5) * smoothstep(-0.3, -2, y - c);
    return d + skin;
  };
  const F = new Float32Array(n[0] * n[1] * n[2]), id = (i, j, k) => (k * n[1] + j) * n[0] + i;
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
    const edge = i === 0 || k === 0 || i === n[0] - 1 || k === n[2] - 1 || j === n[1] - 1;
    F[id(i, j, k)] = edge ? 1 : field(lo[0] + i * V, lo[1] + j * V, lo[2] + k * V);
  }
  const vert = new Int32Array(F.length).fill(-1), pos = [], idx = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let x = 0, y = 0, z = 0, c = 0;
    const edge = (i0, j0, k0, i1, j1, k1) => { const p = F[id(i + i0, j + j0, k + k0)], q = F[id(i + i1, j + j1, k + k1)]; if (p < 0 === q < 0) return; const t = p / (p - q); x += i0 + (i1 - i0) * t; y += j0 + (j1 - j0) * t; z += k0 + (k1 - k0) * t; c++; };
    for (const p of [0, 1]) for (const q of [0, 1]) { edge(0, p, q, 1, p, q); edge(p, 0, q, p, 1, q); edge(p, q, 0, p, q, 1); }
    if (c) { vert[id(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / c) * V, lo[1] + (j + y / c) * V, lo[2] + (k + z / c) * V); }
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const p = F[id(i, j, k)] < 0;
    const quad = (o, A, B, C, E) => { if (p === F[o] < 0) return; if (p) idx.push(A, B, C, A, C, E); else idx.push(A, C, B, A, E, C); };
    quad(id(i + 1, j, k), vert[id(i, j - 1, k - 1)], vert[id(i, j, k - 1)], vert[id(i, j, k)], vert[id(i, j - 1, k)]);
    quad(id(i, j + 1, k), vert[id(i - 1, j, k - 1)], vert[id(i - 1, j, k)], vert[id(i, j, k)], vert[id(i, j, k - 1)]);
    quad(id(i, j, k + 1), vert[id(i - 1, j - 1, k)], vert[id(i, j - 1, k)], vert[id(i, j, k)], vert[id(i - 1, j, k)]);
  }
  // what lies deep in the ground is never seen
  const hidden = (v) => pos[v * 3 + 1] < ground(pos[v * 3], pos[v * 3 + 2]) - 0.9, keep = [];
  for (let t = 0; t < idx.length; t += 3) if (!(hidden(idx[t]) && hidden(idx[t + 1]) && hidden(idx[t + 2]))) keep.push(idx[t], idx[t + 1], idx[t + 2]);
  // leave out crumbs that float free
  const root = Int32Array.from({ length: pos.length / 3 }, (_, k) => k), find = (k) => { while (root[k] !== k) k = root[k] = root[root[k]]; return k; };
  for (let t = 0; t < keep.length; t += 3) { root[find(keep[t])] = find(keep[t + 1]); root[find(keep[t + 1])] = find(keep[t + 2]); }
  const size = new Map(); for (const v of keep) size.set(find(v), (size.get(find(v)) ?? 0) + 1);
  const main = [...size].sort((p, q) => q[1] - p[1])[0][0], map = new Map(), P = [], I = [];
  for (const v of keep) if (find(v) === main) { if (!map.has(v)) { map.set(v, P.length / 3); for (let q = 0; q < 3; q++) P.push(Math.round((pos[v * 3 + q] - lo[q]) * 256)); } I.push(map.get(v)); }
  console.log(`  arch: ${I.length / 3} triangles`);
  // corners in three planes, indices as steps from the one before
  const m = P.length / 3, planes = new Uint16Array(m * 3); for (let v = 0; v < m; v++) for (let q = 0; q < 3; q++) planes[q * m + v] = P[v * 3 + q];
  return { x: a.x, half: a.half, origin: lo, verts: m, tris: I.length / 3, pos: store(pack16(planes, m * 3)), idx: store(pack16(Uint16Array.from(I), I.length)) };
}

// ---- one picture that is a parcel: length of the head, the head as text, then the numbers, three bytes to a pixel
const head = Buffer.from(JSON.stringify(out)), size = Buffer.alloc(4); size.writeUInt32LE(head.length);
const body = Buffer.concat([size, head, ...chunks]), width = 1024, height = Math.ceil(body.length / 3 / width), rgb = Buffer.alloc(width * height * 3);
body.copy(rgb);
const file = path.join(ROOT, 'public/data/isles.png');
fs.writeFileSync(file, PNG.sync.write(Object.assign(new PNG({ width, height, colorType: 2, inputColorType: 2, inputHasAlpha: false }), { data: rgb }), { colorType: 2, inputColorType: 2, inputHasAlpha: false, filterType: 0, deflateLevel: 9 }));
console.log(`isles.png: ${(fs.statSync(file).size / 1024).toFixed(0)} KB (${(body.length / 1024).toFixed(0)} KB unpacked)`);
