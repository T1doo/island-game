import { POOL, POOL_LEVEL, poolRoom } from './Pool';
import { RANGE_PAD, rangeEdge } from './Range';
import { MAZE_AT, MAZE_IN, MAZE_OUT, mazeEdge } from './Maze';
import type { GameAssets } from '../core/Assets';
import { BROOK, FALL, JETTY, LAKE_BENCHES, LAKE_CENTRE, LAKE_LEVEL, SLIDE, SLIDE_TOP, lakeEdge } from './Lake';

/**
 * The western rainforest, opened up: glades, two loop paths, groves of flowering trees, bamboo, a flower meadow.
 * `applyWest` reworks the loaded data (heights, ground, canopy shade, plants, paths) before anything is built from it, so
 * nothing has to be baked again. What stands in the glades is placed in Landmarks.rainforest().
 * Coordinates are metres, +x east, +z south.
 */

export interface Glade { x: number; z: number; r: number; /** flowering trees round the rim */ trees: string[]; /** flowers in the grass */ blooms: string[]; /** share of the open ground that is in flower */ bloom: number }

/** The four big openings, then small ones beside the paths and a few to be found off them. */
export const MEADOW = { x: -338, z: 34, r: 38 }, LAKE = { ...LAKE_CENTRE, r: 25 }, BANYAN = { x: -284, z: 80, r: 22 }, RANGE = { x: -210, z: -200, r: 30 };
/** 萤菇谷: the dark hollow of the giant mushrooms (see Mushrooms.ts), and where the trail to it leaves the path. */
export const GROVE = { x: -300, z: 5, r: 9, from: [-312.5, -20] } as const;
export const GLADES: Glade[] = [
  { ...MEADOW, trees: ['flameTree', 'goldTree', 'violetTree', 'pinkTree'], blooms: ['bloomLavender', 'bloomPoppy', 'bloomDaisy', 'bloomCosmos', 'bloomSun'], bloom: 0.8 },
  { ...LAKE, trees: ['pinkTree', 'plumeria', 'treeFern'], blooms: ['bloomDaisy', 'bloomCosmos'], bloom: 0.42 },
  { ...BANYAN, trees: ['flameTree', 'traveller'], blooms: ['bloomPoppy', 'bloomDaisy'], bloom: 0.18 },
  { ...RANGE, trees: ['goldTree', 'flameTree'], blooms: ['bloomDaisy', 'bloomPoppy', 'bloomLavender'], bloom: 0.3 },
  { x: -252, z: -36, r: 10, trees: ['violetTree'], blooms: ['bloomLavender'], bloom: 0.45 },
  { x: -170, z: 45, r: 9.5, trees: ['flameTree', 'plumeria'], blooms: ['bloomPoppy'], bloom: 0.35 },
  { x: -326, z: -121, r: 11, trees: ['plumeria', 'pinkTree'], blooms: ['bloomCosmos'], bloom: 0.4 },
  { x: -212, z: 64, r: 12, trees: ['pinkTree'], blooms: ['bloomCosmos', 'bloomDaisy'], bloom: 0.35 },
  { x: -232, z: -141, r: 12, trees: ['goldTree'], blooms: ['bloomSun', 'bloomDaisy'], bloom: 0.4 },
  { x: -254, z: 10, r: 11, trees: ['treeFern', 'traveller'], blooms: ['bloomDaisy'], bloom: 0.2 },
  { x: -276, z: -173, r: 12, trees: ['pinkTree', 'violetTree'], blooms: ['bloomLavender', 'bloomCosmos'], bloom: 0.45 },
  { x: -262, z: 124, r: 10.5, trees: ['flameTree'], blooms: ['bloomPoppy', 'bloomDaisy'], bloom: 0.4 },
  { x: -314, z: -74, r: 10, trees: ['traveller', 'plumeria'], blooms: ['bloomDaisy'], bloom: 0.3 },
  { x: -168, z: -157, r: 15, trees: ['goldTree', 'violetTree'], blooms: ['bloomDaisy', 'bloomLavender'], bloom: 0.45 },
  { x: -156, z: -9, r: 13, trees: ['pinkTree', 'plumeria'], blooms: ['bloomCosmos'], bloom: 0.4 },
  { x: -366, z: 92, r: 13, trees: ['flameTree', 'goldTree'], blooms: ['bloomSun', 'bloomPoppy'], bloom: 0.45 },
  { x: -300, z: 148, r: 13, trees: ['violetTree', 'pinkTree'], blooms: ['bloomLavender', 'bloomDaisy'], bloom: 0.4 },
  { x: -385, z: -6, r: 13, trees: ['goldTree'], blooms: ['bloomCosmos', 'bloomSun'], bloom: 0.4 },
];

/** New footpaths, as [x, z] every 4.5 m. Both start and end on the trail to the windy cliffs. */
/** A line through the given points with a corner every few metres rounded off. */
function smoothLine(p: [number, number][], step = 4): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    const at = (t: number, k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
    for (let q = 0; q < n; q++) out.push([at(q / n, 0), at(q / n, 1)]);
  }
  out.push(p[p.length - 1]);
  return out;
}

export const WEST_PATHS: { id: string; pts: [number, number][] }[] = [
  { id: 'forest', pts: [[-177.5, 47], [-179.2, 51.2], [-180.5, 55.5], [-182.5, 59.6], [-185.2, 63.2], [-188, 66.7], [-190.8, 70.3], [-193.8, 73.7], [-197, 76.9], [-200.3, 80], [-203.9, 82.8], [-206.5, 86.3], [-207.4, 90.8], [-208.4, 95.2], [-210, 99.4], [-212.5, 103.2], [-215.8, 106.3], [-219.4, 109.1], [-223.5, 110.7], [-227.9, 109.7], [-231.7, 107.2], [-235, 104.1], [-238.6, 101.3], [-242.2, 98.7], [-245.6, 95.6], [-248.6, 92.2], [-252, 89.3], [-255.9, 87], [-260.2, 87.3], [-263.8, 89.9], [-268.2, 90.3], [-271.9, 87.8], [-274.9, 84.4], [-277.1, 80.5], [-278.6, 76.2], [-280.4, 72.1], [-282.6, 68.1], [-284.5, 64], [-286.7, 60], [-289.7, 56.6], [-293.3, 54], [-297.6, 52.6], [-302.1, 52.6], [-306.6, 53.1], [-311.1, 52.6], [-315.5, 51.6], [-319.8, 50.2], [-323.8, 48.1], [-327.4, 45.3], [-330.3, 41.8], [-332.2, 37.8], [-332.3, 33.3], [-331.5, 28.9], [-332.6, 24.5], [-335.1, 20.8], [-334, 16.6], [-332.2, 12.4], [-331.4, 8], [-331.6, 3.5], [-332.4, -1], [-331.3, -5.3], [-329.5, -9.5], [-327.5, -13.5], [-324.2, -16.5], [-320.1, -18.6], [-315.8, -19.7], [-311.2, -20.1], [-306.8, -20.6], [-302.5, -22.3], [-298.8, -24.7], [-295.6, -27.9], [-293.1, -31.8], [-290.8, -35.6], [-287.8, -39], [-284.5, -42.2], [-281.5, -45.5], [-278.3, -48.7], [-274.9, -51.7], [-271, -54]] },
  { id: 'lake', pts: [[-248, -20], [-243.8, -21.7], [-239.6, -23.4], [-235.8, -25.8], [-233.1, -29.4], [-232.3, -33.9], [-232.7, -38.4], [-233.5, -42.8], [-234.2, -47.3], [-234.7, -51.8], [-233.4, -55.9], [-229.1, -57.1], [-224.8, -58.5], [-221.5, -61.5], [-218.9, -65.2], [-216.5, -69.1], [-214.5, -73.2], [-214.9, -77.5], [-218.1, -80.5], [-219.9, -83.3], [-218.1, -87.5], [-216.1, -91.6], [-214.1, -95.6], [-212.6, -99.9], [-212.1, -104.4], [-212.2, -108.9], [-213.1, -113.3], [-214.8, -117.5], [-216.8, -121.6], [-218.5, -125.8], [-219.3, -130.2], [-218.8, -134.7], [-218.2, -139.2], [-217.7, -143.7], [-216.7, -148.1], [-215.2, -152.4], [-214.3, -156.8], [-214, -161.3], [-213.7, -165.8], [-213.1, -170.3], [-212.8, -174.8], [-213.3, -179.3], [-214, -183.8], [-214.4, -188.3], [-216.8, -192.1], [-220, -195.3], [-223.6, -198], [-227.5, -200.2], [-231.9, -201.2], [-236.2, -200], [-239.6, -197], [-242.5, -193.5], [-245.4, -190.1], [-248.3, -186.6], [-251.8, -183.7], [-256, -182], [-260.1, -180.2], [-263.6, -177.3], [-266.8, -174.1], [-269.6, -170.5], [-272.5, -167], [-276.4, -164.8], [-280.7, -163.6], [-284.7, -161.4], [-288.1, -158.6], [-292.6, -158.7], [-297, -157.5], [-301.2, -155.9], [-305.3, -154], [-308.5, -151], [-309.3, -146.5], [-310.4, -142.2], [-313.6, -139], [-317.1, -136.2], [-321, -133.9], [-324, -131]] },
  // round the lake, and up behind the water slide back to its top
  { id: 'lakeside', pts: smoothLine([[-215.3, -73], [-210, -70.2], [-203, -68], [-195, -67], [-186, -67.6], [-177.5, -70.2], [-170.5, -75], [-166, -81.5], [-164.6, -90], [-166.3, -98], [-171, -104.5], [-176, -110], [-180, -117], [-185.5, -123.5], [-193, -127.5], [-201, -129.3], [-209, -128.6], [-218.9, -127]]) },
  // from the end of the trail to the windy cliffs up to the lookout at their edge
  { id: 'cliffTop', pts: smoothLine([[-369.7, -192.9], [-371.5, -201], [-377, -211], [-388, -219], [-398, -221.9], [-405.5, -226], [-413, -226.6], [-421.6, -225]]) },
];

/** Where each flowering tree grows in the depth of the forest: [x, z, radius, kind]. */
const GROVES: [number, number, number, string][] = [
  [-196, 78, 30, 'pinkTree'], [-305, 12, 34, 'violetTree'], [-300, 62, 26, 'flameTree'], [-236, -96, 40, 'goldTree'], [-262, -184, 36, 'pinkTree'], [-296, -146, 30, 'violetTree'],
  [-226, -14, 30, 'flameTree'], [-352, -30, 34, 'goldTree'], [-150, -60, 34, 'plumeria'], [-250, 146, 32, 'goldTree'], [-385, 60, 34, 'flameTree'], [-180, -186, 30, 'violetTree'],
];
/** Stands of bamboo: [x, z, radius]. */
const BAMBOO: [number, number, number][] = [[-216, 106, 27], [-236, -68, 13], [-212, -118, 12], [-268, 98, 10], [-318, -36, 13], [-176, 118, 15]];

/** Ground that stays as it is: villa plots, the windmill, the building plot, the helipad, the cave mouth. */
const LEAVE: [number, number, number][] = [[-200, -30, 27], [-152, 85, 20], [-105, 66, 22], [-80, 95, 30], [-414, -180, 48], [-398, -140, 24], [-119.5, -126.5, 14], [-154, 197, 50]];

/** 1 inside the reworked part of the forest, falling to 0 at its rim. */
function region(x: number, z: number): number {
  const d = Math.min(x + 428, -118 - x, z + 226, 172 - z);
  let k = Math.min(1, Math.max(0, d / 26));
  for (const [a, b, r] of LEAVE) k = Math.min(k, Math.max(0, Math.min(1, (Math.hypot(x - a, z - b) - r) / 8)));
  return k;
}

/** A small repeatable random source. */
export function mulberry(seed: number): () => number {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const hash = (x: number, z: number, k = 0) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
/** Smooth noise, 0..1, with patches about `size` metres across. */
export function noise(x: number, z: number, size: number, k = 0): number {
  const u = x / size, v = z / size, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b);
  return (hash(i, j, k) * (1 - s) + hash(i + 1, j, k) * s) * (1 - t) + (hash(i, j + 1, k) * (1 - s) + hash(i + 1, j + 1, k) * s) * t;
}

/** How far a point is outside a glade's edge (negative inside). The edge wanders in and out, so no glade is a circle. */
export function gladeEdge(g: { x: number; z: number; r: number }, x: number, z: number): number {
  const dx = x - g.x, dz = z - g.z, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
  return d - g.r * (1 + 0.13 * Math.sin(a * 3 + g.x) + 0.08 * Math.sin(a * 5 + g.z));
}

/** Distance to the nearest path, on a hash grid. */
function pathField(paths: readonly { pts: readonly (readonly number[])[] }[]): (x: number, z: number) => number {
  const C = 12, grid = new Map<number, number[]>(), key = (i: number, j: number) => (i + 200) * 1000 + j + 200;
  for (const p of paths) for (let k = 1; k < p.pts.length; k++) {
    const a = p.pts[k - 1], b = p.pts[k], n = a.length - 1, i0 = Math.floor(Math.min(a[0], b[0]) / C) - 1, i1 = Math.floor(Math.max(a[0], b[0]) / C) + 1;
    for (let i = i0; i <= i1; i++) for (let j = Math.floor(Math.min(a[n], b[n]) / C) - 1; j <= Math.floor(Math.max(a[n], b[n]) / C) + 1; j++) {
      const l = grid.get(key(i, j)); if (l) l.push(a[0], a[n], b[0], b[n]); else grid.set(key(i, j), [a[0], a[n], b[0], b[n]]);
    }
  }
  return (x, z) => {
    const l = grid.get(key(Math.floor(x / C), Math.floor(z / C)));
    let d = 99;
    if (l) for (let k = 0; k < l.length; k += 4) {
      const dx = l[k + 2] - l[k], dz = l[k + 3] - l[k + 1], t = Math.min(1, Math.max(0, ((x - l[k]) * dx + (z - l[k + 1]) * dz) / (dx * dx + dz * dz || 1)));
      d = Math.min(d, Math.hypot(l[k] + dx * t - x, l[k + 1] + dz * t - z));
    }
    return d;
  };
}

/** How far each kind of plant keeps from a path and from the edge of a glade; kinds left out may grow in both. */
const ROOM: Record<string, [number, number]> = {
  treeA: [2.8, 2], treeB: [2.6, 2], treeC: [4.2, 5], sapling: [2, 0.5], banana: [2.2, 1], palm: [2.4, 2], palmB: [2.4, 2], bush: [1.9, 0], flowerBush: [1.8, -2], shrub: [1.7, -1],
  fern: [1.1, -1.5], tropic: [1.1, -1.5], rockB: [2.6, -99], rockC: [5, 4], rockA: [1.5, -99], log: [2.2, -99], stump: [2, -99], branch: [1.2, 0], flower: [0.9, -99], weed: [0.9, -99],
};
/** Kinds with a trunk or a big crown, and the space they need round them. */
const SPACE: Record<string, number> = { treeA: 3, treeB: 2.6, treeC: 5.2, palm: 2, palmB: 2, banana: 1.6, sapling: 1, rockB: 1.6, rockC: 4 };

export function applyWest(assets: GameAssets): void {
  carveLake(assets);
  shapePaths(assets);
  carveBrook(assets);
  paintGround(assets);
  replant(assets);
}

const lineDist = (pts: readonly (readonly number[])[], ix: number, iz: number) => (x: number, z: number): [number, number] => {
  let best = 99, at = 0;
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k], dx = b[ix] - a[ix], dz = b[iz] - a[iz], t = Math.min(1, Math.max(0, ((x - a[ix]) * dx + (z - a[iz]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(a[ix] + dx * t - x, a[iz] + dz * t - z);
    if (d < best) { best = d; at = k - 1 + t; }
  }
  return [best, at];
};
/** Distance to the brook, and to the ground under the water slide. */
const brookAt = lineDist(BROOK, 0, 1), slideAt = lineDist(SLIDE, 0, 2);
const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Distance to the few steps from the path to the maze's way in, and from its way out back to the path. */
const mazeWay = (() => {
  const a = lineDist([[MAZE_IN.x, MAZE_IN.z], [-235, 104.4]], 0, 1), b = lineDist([[MAZE_OUT.x, MAZE_OUT.z], [-206.8, 91]], 0, 1);
  return (x: number, z: number) => Math.min(a(x, z)[0], b(x, z)[0]);
})();

/**
 * The lake in the hollow: its bed, gentle banks on three sides, and on the west side the plateau drawn out to a cliff
 * that the brook falls over.
 */
function carveLake(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height, old = h.slice();
  const was = (x: number, z: number) => old[Math.round((z + half) / cell) * n + Math.round((x + half) / cell)];
  for (let b = Math.floor((-126 + half) / cell); b < (-54 + half) / cell; b++) for (let a = Math.floor((-222 + half) / cell); a < (-146 + half) / cell; a++) {
    const x = a * cell - half, z = b * cell - half, e = lakeEdge(x, z), k = b * n + a;
    // the height the plateau has a few steps back from the edge, carried out to it
    const high = step(-119, -111, z) * (1 - step(-92, -84, z)) * (1 - step(-203.5, -202, x)), top = was(-214, z) - Math.max(0, x + 214) * 0.09;
    let y = old[k];
    if (high > 0 && x > -214) y += (Math.max(y, top) - y) * high;
    if (e < 0) y = LAKE_LEVEL - Math.min(2.9, 0.14 + -e * (0.4 + 0.5 * high) + 0.25 * noise(x, z, 5, 21) * Math.min(1, -e / 3));
    else {
      const bank = LAKE_LEVEL + 0.1 + e * 0.2, soft = Math.max(bank, y + (bank - y) * (1 - step(0.5, 9, e)));
      const sheer = Math.max(bank, bank + (y - bank) * step(0.2, 2.5, e));
      y = soft + (sheer - soft) * high;
    }
    h[k] = y;
  }
}

/** The brook's bed across the plateau (after the path, which it crosses under a plank bridge), and the level top of the slide. */
function carveBrook(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height, g = h.slice();
  const [tx, tz, tr, ty] = SLIDE_TOP, ground = (x: number, z: number) => g[Math.round((z + half) / cell) * n + Math.round((x + half) / cell)];
  // the bed lies under the lower of its two banks, and never climbs on its way to the edge
  const bed: number[] = [];
  BROOK.forEach(([x, z, w], i) => {
    const a = BROOK[Math.max(0, i - 1)], b = BROOK[Math.min(BROOK.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
    let low = Infinity;
    for (const d of [-w / 2 - 1.3, -w / 2, 0, w / 2, w / 2 + 1.3]) low = Math.min(low, ground(x + nx * d, z + nz * d));
    bed.push(Math.min(low - 0.42, i > 0 ? bed[i - 1] - 0.05 : Infinity));
  });
  for (let b = Math.floor((-120 + half) / cell); b < (-92 + half) / cell; b++) for (let a = Math.floor((-232 + half) / cell); a < (-204 + half) / cell; a++) {
    const x = a * cell - half, z = b * cell - half, k = b * n + a, [d, at] = brookAt(x, z), i = Math.min(BROOK.length - 2, Math.floor(at)), w = BROOK[i][2] + (BROOK[i + 1][2] - BROOK[i][2]) * (at - i);
    if (lakeEdge(x, z) > 2.4 && d < w + 1.5) h[k] += (bed[i] + (bed[i + 1] - bed[i]) * (at - i) - h[k]) * (1 - step(w * 0.5 + 0.1, w * 0.5 + 1.5, d));
    const q = Math.hypot(x - tx, z - tz);
    if (q < tr + 3) h[k] += (ty - h[k]) * (1 - step(tr, tr + 3, q));
  }
}

/** The giant banyan: its trunk, and what hangs from it, as built by tools/blender/forest_banyan.py (angle from +X towards +Z, distance, height of the limb). */
export const GIANT = { x: -293, z: 86, swings: [[0.25, 6.4, 5.66], [2.2, 6.0, 5.66], [4.25, 6.6, 5.66]], line: [[3.5, -1.46], [2.93, -5.28], [4.57, -8.71]], lamps: [[1.15, 5.0, 3.5], [3.2, 4.7, 3.4], [5.2, 5.2, 3.5], [0.25, 8.6, 3.9], [2.2, 8.5, 3.7], [4.75, 3.6, 3.6]] } as const;

/** Benches beside the paths and in the small glades: [x, z, yaw]. Landmarks puts them there. */
export const WEST_BENCHES = [
  [-329.6, 27, -1.6], [-341.5, 12, 1.35], [-256, -42, 0.7], [-331, -126, 0.8], [-267, 126.5, 1.9], [-318.5, -78, 0.9], [-280.5, -178, 0.6],
  [-237, -146, 0.8], [-164, -161, -0.7], [-152, -13, -0.8], [-370, 96, 2.4], [-304, 152, 2.5], [-389, -10, 0.8],
] as const;
/** Level ground under what stands in the forest: [x, z, radius, width of the slope round it (2.4), half its length along x (0)]. */
const PADS: (readonly number[])[] = [[GROVE.x, GROVE.z, 6.6, 4], [GIANT.x, GIANT.z, 10, 7], [MAZE_AT.x, MAZE_AT.z, 16.6, 4], RANGE_PAD, ...[...WEST_BENCHES, ...LAKE_BENCHES].map(([x, z]) => [x, z, 1.7]), [-357, 22, 2.8], [-349, 52, 2.4], [-216, 62.5, 2.4], [-259, 13.5, 2.4], [-341.5, 50, 1.8], [-205.5, -105.5, 1.8], [-33.4, -312.9, 1.5, 1.6]];

/** Adds the paths to the island's own and levels the ground across them, so that they lie in the slope and not on it. */
function shapePaths(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height;
  const at = (x: number, z: number) => {
    const u = (x + half) / cell, v = (z + half) / cell, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * n + i;
    return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + n] * (1 - a) + h[k + n + 1] * a) * b;
  };
  const near = new Map<number, [number, number]>();
  for (const p of WEST_PATHS) {
    const raw = p.pts.map(([x, z]) => at(x, z)), last = raw.length - 1;
    // the ends stay at the height of the trail they join
    const y = raw.map((v, i) => { if (i === 0 || i === last) return v; let s = 0, w = 0; for (let k = -2; k <= 2; k++) { const q = 3 - Math.abs(k); s += raw[Math.min(last, Math.max(0, i + k))] * q; w += q; } return s / w; });
    for (let i = 1; i <= last; i++) {
      const [ax, az] = p.pts[i - 1], [bx, bz] = p.pts[i], dx = bx - ax, dz = bz - az, R = 4.2;
      for (let b = Math.floor((Math.min(az, bz) - R + half) / cell); b <= Math.ceil((Math.max(az, bz) + R + half) / cell); b++) for (let a = Math.floor((Math.min(ax, bx) - R + half) / cell); a <= Math.ceil((Math.max(ax, bx) + R + half) / cell); a++) {
        const x = a * cell - half, z = b * cell - half, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))), d = Math.hypot(ax + dx * t - x, az + dz * t - z), k = b * n + a, had = near.get(k);
        if (d < R && (!had || d < had[0])) near.set(k, [d, y[i - 1] + (y[i] - y[i - 1]) * t]);
      }
    }
  }
  for (const [k, [d, y]] of near) { const t = Math.min(1, Math.max(0, 1 - (d - 1.3) / 2.9)); h[k] += (y - h[k]) * t * t * (3 - 2 * t); }
  const pads = PADS.map(([x, z, r, soft = 2.4, half = 0]) => { let sum = 0; for (let a = 0; a < 12; a++) sum += at(x + Math.cos(a * Math.PI / 6) * (r * 0.7 + half), z + Math.sin(a * Math.PI / 6) * r * 0.7); return { x, z, r, soft, long: half, y: sum / 12 }; });
  for (const p of pads) for (let b = Math.floor((p.z - p.r - p.soft - 1 + half) / cell); b <= (p.z + p.r + p.soft + 1 + half) / cell; b++) for (let a = Math.floor((p.x - p.long - p.r - p.soft - 1 + half) / cell); a <= (p.x + p.long + p.r + p.soft + 1 + half) / cell; a++) {
    const k = b * n + a, d = Math.hypot(Math.max(0, Math.abs(a * cell - half - p.x) - p.long), b * cell - half - p.z), way = Math.min(1, Math.max(0, ((near.get(k)?.[0] ?? 9) - 0.8) / 1));      // (the path itself stays as it is)
    const t = Math.min(1, Math.max(0, 1 - (d - p.r) / p.soft)) * way;
    h[k] += (p.y - h[k]) * t * t * (3 - 2 * t);
  }
  for (const p of WEST_PATHS) if (!assets.meta.paths.some((q) => q.id === p.id)) assets.meta.paths.push({ id: p.id, pts: p.pts.map(([x, z]) => [x, at(x, z), z]) });
}

/** Trodden earth along the paths; sunlight, and so grass instead of leaf litter, in the glades. */
function paintGround(assets: GameAssets): void {
  const m = assets.mapSize, half = assets.meta.size / 2, px = assets.meta.size / m, sp = assets.splat, aux = assets.aux, off = pathField(WEST_PATHS);
  for (let b = Math.floor((-232 + half) / px); b < (180 + half) / px; b++) for (let a = Math.floor((-434 + half) / px); a < (-112 + half) / px; a++) {
    const x = (a + 0.5) * px - half, z = (b + 0.5) * px - half, k = region(x, z), o = (b * m + a) * 4;
    const d = off(x, z);
    if (d < 3) { const w = Math.min(1, Math.max(0, 1.75 - d + (noise(x, z, 2.4, 3) - 0.5) * 0.9)); sp[o + 1] = Math.max(sp[o + 1], 235 * w); sp[o + 2] *= 1 - w; }
    const e = Math.abs(x - LAKE.x) < 40 && Math.abs(z - LAKE.z) < 36 ? lakeEdge(x, z) : 99;
    if (e < 2.4) {          // sand and silt under the water, a narrow strip of damp earth along it
      const w = 1 - step(-0.2, 1, e + (noise(x, z, 3, 17) - 0.5) * 1.2), land = step(-0.9, 0.1, e);
      sp[o] = Math.max(sp[o] * (1 - w), (e < -3 ? 170 : 225 - 135 * land) * w); sp[o + 1] = sp[o + 1] * (1 - w) + (e < -3 ? 60 : 20 + 170 * land) * w; sp[o + 2] *= 1 - w;
    }
    if (x > -232 && x < -204 && z > -112 && z < -90) { const w = 1 - step(0.7, 1.7, brookAt(x, z)[0]); sp[o + 1] = sp[o + 1] * (1 - w) + 90 * w; sp[o] = sp[o] * (1 - w) + 120 * w; }
    if (x > -214 && x < -186 && z > -122 && z < -96 && (x < -203 || z > -105)) { const w = 1 - step(0.7, 1.4, slideAt(x, z)[0]); if (e > 0.5) sp[o + 1] = Math.max(sp[o + 1], 210 * w); }        // no blades of grass up through the slide where it lies low
    const g = Math.hypot(x - GIANT.x, z - GIANT.z);
    if (g < 12) {           // bare, trodden earth among the roots and where feet drag under the swings
      let w = 1 - step(3.2, 5.4, g + (noise(x, z, 2.6, 23) - 0.5) * 2.4);
      for (const [a, r] of GIANT.swings) { const u = (x - GIANT.x) * Math.cos(a) + (z - GIANT.z) * Math.sin(a) - r, t = -(x - GIANT.x) * Math.sin(a) + (z - GIANT.z) * Math.cos(a); w = Math.max(w, 1 - step(0.5, 1, Math.hypot(u * 1.5, t * 0.55) + (noise(x, z, 1.3, 29) - 0.5) * 0.4)); }
      sp[o + 1] = Math.max(sp[o + 1], 215 * w); sp[o + 2] *= 1 - w;
      if (w > 0.4) continue;
    }
    const q = mazeEdge(x, z);
    if (q < 9) {            // the floor of the maze, and the few steps from the path to its way in and from its way out
      const w = Math.max(1 - step(0.1, 0.9, q + (noise(x, z, 2.2, 31) - 0.5) * 0.8), 1 - step(0.8, 1.7, mazeWay(x, z) + (noise(x, z, 2, 33) - 0.5) * 0.7));
      sp[o + 1] = Math.max(sp[o + 1], (205 + 30 * noise(x, z, 3, 35)) * w); sp[o + 2] *= 1 - w; sp[o] *= 1 - w;
      if (w > 0.3) { aux[o + 2] *= 1 - 0.6 * k; continue; }
    }
    if (k <= 0) continue;
    let shade = 0.55 + 0.35 * noise(x, z, 34, 1);
    for (const g of GLADES) if (Math.abs(x - g.x) < g.r + 12 && Math.abs(z - g.z) < g.r + 12) shade = Math.min(shade, Math.max(0.02, (gladeEdge(g, x, z) + 1) / 9));
    shade = Math.min(shade, 0.25 + Math.min(1, d / 7) * 0.7);
    aux[o + 2] *= 1 - k + k * shade;
    if (shade < 0.4 && sp[o] < 60 && d > 2) sp[o + 1] *= 1 - k * (1 - shade / 0.4) * 0.8;          // grass closes over bare earth
  }
}

/** Thins the forest, keeps the glades and paths open, and plants what makes the difference. */
function replant(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height, meta = assets.meta;
  const at = (x: number, z: number) => h[Math.round((z + half) / cell) * n + Math.round((x + half) / cell)];
  const flat = (x: number, z: number) => 1 / Math.hypot(1, (at(x + 1.6, z) - at(x - 1.6, z)) / (2 * cell), (at(x, z + 1.6) - at(x, z - 1.6)) / (2 * cell));
  const off = pathField(meta.paths), rnd = mulberry(1729);
  const edge = (x: number, z: number) => { let e = 99; for (const g of GLADES) if (Math.abs(x - g.x) < g.r + 14 && Math.abs(z - g.z) < g.r + 14) e = Math.min(e, gladeEdge(g, x, z)); return e; };
  /** In the maze, or with a stem so near that the plant would lean over its walls. */
  const inMaze = (x: number, z: number, gap: number) => mazeEdge(x, z) < 0.7 + gap || mazeWay(x, z) < 1.6 + gap * 0.7;
  /** Under the giant banyan: nothing with a trunk reaches into its crown, nothing but low ferns stands by its roots. */
  /** In the mushroom hollow: open ground in the middle, dark trees close round it. The trail to it is kept free too. */
  const trail = lineDist([GROVE.from, [GROVE.x, GROVE.z]], 0, 1);
  const hollow = (x: number, z: number, gap: number) => Math.hypot(x - GROVE.x, z - GROVE.z) < GROVE.r + gap * 0.7 || trail(x, z)[0] < 1.6 + gap * 0.5;
  const lane = (x: number, z: number, gap: number) => rangeEdge(x, z) < 0.4 + gap;
  const giant = (x: number, z: number, gap: number) => Math.hypot(x - GIANT.x, z - GIANT.z) < (gap > 1.2 ? 13.5 + gap : 9);
  /** In the lake or the brook, or (for what has a trunk) in the way of the water slide. */
  const wet = (x: number, z: number, gap: number) => Math.abs(x - LAKE.x) < 48 && Math.abs(z - LAKE.z) < 40
    && (lakeEdge(x, z) < 0.5 + gap || brookAt(x, z)[0] < 1.3 + gap * 0.6 || slideAt(x, z)[0] < 1.1 + gap * 1.5 || Math.hypot(x - SLIDE_TOP[0], z - SLIDE_TOP[1]) < 2.2 + gap);

  // an arch of flowers over the path where it enters the meadow and where it leaves
  const lists: Record<string, number[]> = {}, arches: number[] = [];
  for (const p of WEST_PATHS) for (let k = 1; k < p.pts.length; k++) {
    const [ax, az] = p.pts[k - 1], [bx, bz] = p.pts[k];
    if (gladeEdge(MEADOW, ax, az) > 0.5 !== gladeEdge(MEADOW, bx, bz) > 0.5) arches.push((ax + bx) / 2, (az + bz) / 2, Math.atan2(bx - ax, bz - az), 1);
  }
  const byArch = (x: number, z: number) => { for (let k = 0; k < arches.length; k += 4) if (Math.hypot(arches[k] - x, arches[k + 1] - z) < 4) return true; return false; };
  const big = new Map<number, number[]>(), C = 8, key = (x: number, z: number) => Math.floor(x / C + 200) * 1000 + Math.floor(z / C + 200);
  const claim = (x: number, z: number, r: number) => { const k = key(x, z), l = big.get(k); if (l) l.push(x, z, r); else big.set(k, [x, z, r]); };
  const taken = (x: number, z: number, r: number) => {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = big.get(key(x + a * C, z + b * C)); if (l) for (let q = 0; q < l.length; q += 3) if (Math.hypot(l[q] - x, l[q + 1] - z) < l[q + 2] + r) return true; }
    return false;
  };
  // ---- what is there already
  for (const [type, info] of Object.entries(meta.veg)) {
    const list: number[] = lists[type] = [], start = info.offset / 4, room = ROOM[type], space = SPACE[type];
    for (let k = 0; k < info.count; k++) {
      const x = assets.veg[start + k * 4], z = assets.veg[start + k * 4 + 1], q = region(x, z);
      if (wet(x, z, space ?? 0) || giant(x, z, space ?? 0) || inMaze(x, z, (space ?? 0) * 0.8) || lane(x, z, space ?? 0) || hollow(x, z, space ?? 0) || (Math.abs(x - POOL.x) < 30 && poolRoom(x, z) < (space ?? 0))) continue;
      if (q > 0 && room) {
        if (off(x, z) < room[0] || edge(x, z) < room[1] || byArch(x, z)) continue;
        const dice = hash(x, z, 5);
        // light and dense parts of the forest; the giants stay
        if (type === 'treeA' || type === 'treeB') { if (dice < q * (0.3 + 0.55 * noise(x, z, 46, 2))) continue; }
        else if (type === 'treeC') { if (dice < q * 0.22) continue; }
        else if (type === 'banana' || type === 'bush') { if (dice < q * 0.3) continue; }
        
      }
      list.push(x, z, assets.veg[start + k * 4 + 2], assets.veg[start + k * 4 + 3]);
      if (space && x < -100 && x > -440) claim(x, z, space * 0.62);
    }
  }
  const plant = (type: string, x: number, z: number, scale: number) => (lists[type] ??= []).push(x, z, rnd() * Math.PI * 2, scale);
  const HALF: Record<string, number> = { flameTree: 3.1, goldTree: 2.6, violetTree: 2.9, pinkTree: 2.5, plumeria: 1.6, treeFern: 1.5, treeFernB: 1.3, traveller: 1.6, bambooA: 1.3, bambooB: 1.0, heliconia: 0.7, bougain: 1.1 };
  const grow = (type: string, x: number, z: number, lo: number, hi: number, path: number, gap = HALF[type]) => {
    if (region(x, z) < 0.35 || off(x, z) < path || byArch(x, z) || flat(x, z) < 0.8 || at(x, z) < 1.5 || wet(x, z, gap) || giant(x, z, gap) || inMaze(x, z, gap) || lane(x, z, gap) || hollow(x, z, gap) || taken(x, z, gap) || (type.startsWith('bamboo') && slideAt(x, z)[0] < 4.8)) return false;
    plant(type === 'treeFern' && rnd() < 0.35 ? 'treeFernB' : type, x, z, lo + rnd() * (hi - lo));
    claim(x, z, gap);
    return true;
  };
  // ---- flowering trees round the glades, close enough to be seen, and shrubs in the gaps
  for (const g of GLADES) {
    const round = Math.PI * 2 * (g.r + 3), steps = Math.round(round / 3.1);
    for (let k = 0; k < steps; k++) {
      const a = (k + rnd() * 0.7) / steps * Math.PI * 2, wob = 1 + 0.13 * Math.sin(a * 3 + g.x) + 0.08 * Math.sin(a * 5 + g.z), d = g.r * wob + 1.2 + rnd() * 3.4, x = g.x + Math.cos(a) * d, z = g.z + Math.sin(a) * d;
      const roll = rnd();
      if (roll < 0.6) grow(g.trees[Math.floor(rnd() * g.trees.length)], x, z, 0.85, 1.2, 3.2);
      else grow(roll < 0.75 ? 'bougain' : roll < 0.9 ? 'heliconia' : 'treeFern', x, z, 0.8, 1.25, 2.4);
    }
  }
  // ---- groves deeper in, thickest in the middle
  for (const [gx, gz, r, type] of GROVES) for (let k = 0; k < r * 1.5; k++) {
    const a = rnd() * Math.PI * 2, d = r * Math.sqrt(rnd()) * (0.5 + 0.5 * rnd()), x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d;
    if (edge(x, z) > 2) grow(type, x, z, 0.85, 1.25, 3.2);
  }
  // ---- round the mushroom hollow: a close ring of tree ferns and dark crowns
  for (let k = 0; k < 90; k++) {
    const a = rnd() * Math.PI * 2, d = GROVE.r + 1.2 + rnd() * 6, x = GROVE.x + Math.cos(a) * d, z = GROVE.z + Math.sin(a) * d;
    if (k % 3 === 0) { if (off(x, z) > 3 && !hollow(x, z, 2.6) && !taken(x, z, 2)) { plant('treeC', x, z, 0.8 + rnd() * 0.25); claim(x, z, 3.2); } } else grow('treeFern', x, z, 0.9, 1.35, 2.4);
  }
  // ---- bamboo
  for (const [gx, gz, r] of BAMBOO) for (let k = 0; k < r * r * 0.42; k++) {
    const a = rnd() * Math.PI * 2, d = r * Math.sqrt(rnd()), x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d;
    if (edge(x, z) > 0.5) grow(rnd() < 0.6 ? 'bambooA' : 'bambooB', x, z, 0.85, 1.2, 2.6);
  }
  // ---- the undergrowth: tree ferns in the damp hollows, travellers' palms, heliconias and climbers along the paths
  for (let k = 0; k < 2600; k++) {
    const x = -428 + rnd() * 310, z = -226 + rnd() * 398, e = edge(x, z), p = off(x, z), damp = noise(x, z, 40, 7), roll = rnd();
    if (e < 1) continue;
    if (p < 9) { if (roll < 0.5) grow('heliconia', x, z, 0.75, 1.2, 1.9); else if (roll < 0.62) grow('bougain', x, z, 0.7, 1.05, 2.4); else if (roll < 0.86) grow('treeFern', x, z, 0.8, 1.15, 2.4); else if (roll < 0.92) grow('traveller', x, z, 0.85, 1.1, 2.8); }
    else if (damp > 0.55 && roll < 0.3) grow('treeFern', x, z, 0.8, 1.25, 2.4);
    else if (roll < 0.05) grow('traveller', x, z, 0.85, 1.15, 2.8);
    else if (roll < 0.14) grow('heliconia', x, z, 0.8, 1.2, 2);
  }
  // ---- round the lake: boulders in the cliff and along the shore, ferns in the spray and among the stones
  const byFall = (x: number, z: number) => { const dx = x - FALL.x, dz = z - FALL.z, a = dx * FALL.dirX + dz * FALL.dirZ; return a > -5 && a < 7 ? Math.abs(dz * FALL.dirX - dx * FALL.dirZ) : 99; };
  const busy = (x: number, z: number) => (Math.abs(x - JETTY.x) < 2.6 && z > JETTY.end) || Math.hypot(x - SLIDE[9][0], z - SLIDE[9][2]) < 3 || off(x, z) < 1.7 || LAKE_BENCHES.some((q) => Math.hypot(q[0] - x, q[1] - z) < 2.4);
  const crags: number[] = [], stones: number[] = [];
  for (let k = 0; k < 2600; k++) {
    const x = -216 + rnd() * 34, z = -122 + rnd() * 38, e = lakeEdge(x, z), f = flat(x, z);
    if (e < 0.6 || e > 9 || f > 0.72 || byFall(x, z) < 2.7 || off(x, z) < 3.2 || slideAt(x, z)[0] < 2.3) continue;
    let apart = 99;
    for (let q = 0; q < crags.length; q += 2) apart = Math.min(apart, Math.hypot(crags[q] - x, crags[q + 1] - z));
    if (apart > 2.5 && crags.length < 44) { crags.push(x, z); plant('crag', x, z, 0.5 + rnd() * 0.36); }
  }
  for (let k = 0; k < 900; k++) {
    const a = rnd() * Math.PI * 2, d = 12 + rnd() * 14, x = LAKE.x + Math.cos(a) * d, z = LAKE.z + Math.sin(a) * d, e = lakeEdge(x, z), clump = noise(x, z, 6, 29), fall = byFall(x, z);
    if (e < -1.5 || e > 1.8 || busy(x, z) || (clump > 0.47 && fall > 6) || fall < 2.4 || slideAt(x, z)[0] < 1.6) continue;
    const big = rnd() < 0.3, r = big ? 1.3 : 0.55;
    let apart = 99;
    for (let q = 0; q < stones.length; q += 3) apart = Math.min(apart, Math.hypot(stones[q] - x, stones[q + 1] - z) - stones[q + 2]);
    if (apart < r) continue;
    stones.push(x, z, r); plant(big ? 'rockB' : 'rockA', x, z, big ? 0.45 + rnd() * 0.4 : 0.7 + rnd() * 0.6);
  }
  for (let k = 0; k < 1100; k++) {
    const a = rnd() * Math.PI * 2, d = 13 + rnd() * 20, x = LAKE.x + Math.cos(a) * d, z = LAKE.z + Math.sin(a) * d, e = lakeEdge(x, z), clump = noise(x, z, 6, 29), west = x < -196 && z < -84;
    if (e < 0.25 || e > (west ? 11 : 4) || busy(x, z) || (!west && clump > 0.5) || slideAt(x, z)[0] < 1.1 || brookAt(x, z)[0] < 1.4 || byFall(x, z) < 2.2 || Math.hypot(x - SLIDE_TOP[0], z - SLIDE_TOP[1]) < 2.6) continue;
    plant(rnd() < 0.62 ? 'fern' : 'tropic', x, z, 0.7 + rnd() * 0.55);
  }
  // ---- round the plunge pool on the mountain: outcrops in the cliff, wet stones at the water's edge, ferns in the spray
  {
    const crags: number[] = [], stones: number[] = [];
    const apart = (l: number[], x: number, z: number) => { let d = 99; for (let q = 0; q < l.length; q += 3) d = Math.min(d, Math.hypot(l[q] - x, l[q + 1] - z) - l[q + 2]); return d; };
    for (let k = 0; k < 4200; k++) {
      const x = POOL.x - 25 + rnd() * 50, z = POOL.z - 21 + rnd() * 42, d = at(x, z) - POOL_LEVEL, f = flat(x, z), room = poolRoom(x, z);
      if (room < 0.4 || d > 16 || (x > 22 && z > -40)) continue;
      if (f < 0.6 && d > 0.6) { if (crags.length < 72 && apart(crags, x, z) > 2.6 && rnd() < 0.5) { crags.push(x, z, 0); plant('crag', x, z, 0.42 + rnd() * 0.42); } }
      if (d > -0.95 && d < 0.55 && noise(x, z, 5, 31) < 0.56) {
        const big = rnd() < 0.34, r = big ? 1.25 : 0.5;
        if (apart(stones, x, z) > r && room > r) { stones.push(x, z, r); plant(big ? 'rockB' : 'rockA', x, z, big ? 0.42 + rnd() * 0.45 : 0.65 + rnd() * 0.7); }
      } else if (d > 0.25 && d < 5 && f > 0.62 && noise(x, z, 5, 37) < 0.55) {
        const roll = rnd();
        if (roll < 0.5) plant('fern', x, z, 0.75 + rnd() * 0.6);
        else if (roll < 0.72) plant('tropic', x, z, 0.7 + rnd() * 0.5);
        else if (roll < 0.8 && room > 1.2 && !taken(x, z, 1.6)) { plant(rnd() < 0.6 ? 'treeFern' : 'treeFernB', x, z, 0.75 + rnd() * 0.4); claim(x, z, 1.6); }
        else if (roll < 0.86 && room > 0.8 && !taken(x, z, 0.8)) { plant('heliconia', x, z, 0.8 + rnd() * 0.35); claim(x, z, 0.8); }
      }
    }
  }
  // ---- flowers: long drifts of one kind in the meadow, small ones in the glades
  for (const g of GLADES) {
    const step = g.r > 35 ? 0.98 : 1.05, R = g.r * 1.2;
    for (let i = -R; i < R; i += step) for (let j = -R; j < R; j += step) {
      const x = g.x + i + rnd() * step, z = g.z + j + rnd() * step, e = gladeEdge(g, x, z), p = off(x, z);
      if (e > -0.6 || p < 1.7 || flat(x, z) < 0.78 || wet(x, z, 0.4) || taken(x, z, 0.35) || rangeEdge(x, z) < -2.6) continue;
      const patch = noise(x, z, 7.5, 11);
      if (patch > g.bloom + (g.r > 35 ? 0.05 : 0.12)) continue;
      const drift = (x * 0.62 + z * 0.78) / 6.4 + noise(x, z, 19, 13) * 2.6, kind = g.blooms[((Math.floor(drift) % g.blooms.length) + g.blooms.length) % g.blooms.length];
      if (kind === 'bloomSun' && (rnd() < 0.5 || p < 2.6)) continue;
      plant(kind, x, z, 0.82 + rnd() * 0.4);
    }
  }
  lists.flowerArch = arches;
  // ---- pack it the way the rest of the game reads it
  const total = Object.values(lists).reduce((s, l) => s + l.length, 0), veg = new Float32Array(total), info: typeof meta.veg = {};
  let o = 0;
  for (const [type, l] of Object.entries(lists)) { veg.set(l, o); info[type] = { ...meta.veg[type], offset: o * 4, count: l.length / 4 }; o += l.length; }
  assets.veg = veg; meta.veg = info;
}
