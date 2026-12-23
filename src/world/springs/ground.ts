import type { GameAssets } from '../../core/Assets';
import { resample, soften } from '../Streams';
import PLAN from './plan.json';
import SHAPE from './shape.json';

/**
 * 山涧温泉, the hot spring terraces on the north-east slope: where everything lies, and what the ground needs for it.
 * The pools are in plan.json, which tools/blender/build_springs.py builds the travertine from; it writes back the shore of
 * every pool and how far the ground has to go down to stay under the stone (shape.json).
 */
export interface Basin { id: string; x: number; z: number; r: number; y: number; deep: number; heat: number }
export const BASINS: readonly Basin[] = PLAN.basins;
/** The boiling hole beside the source, for eggs. */
export const EGG_HOLE = PLAN.egg;
/** Radius of a pool's shore for every angle, evenly from +X towards +Z. */
export const SHORE = SHAPE.shore as Record<string, number[]>;

/** The way there from 长浪滩, along the coast behind the palms and then up the steps on the south side of the terraces. */
const PATH: readonly (readonly [number, number])[] = [
  [490, 65.7], [486.5, 56], [485.5, 42], [488, 24], [487.5, 6], [484, -12], [480.5, -30], [474.5, -48], [467, -66], [458, -82], [449.5, -97], [440, -113], [429, -129.5], [418.5, -144], [407.5, -158.5],
  [395, -171], [381.5, -182], [367, -190.5], [357, -195.5], [352.5, -197.6], [346.5, -195.8], [340, -193.8], [333, -193.6], [326.5, -194.4], [320, -194.4], [314.5, -192.6], [309.5, -192.8], [305, -195], [301.2, -196.2],
];
/**
 * What the lowest pool gives away runs down to the sea as a narrow warm brook: x, z, width of the water. It winds between the
 * palms, and over the open sand it swings from side to side, grows broad and shallow and fans out where the waves come up.
 */
const BENDS: readonly (readonly [number, number, number])[] = [
  [348.6, -206.4, 0.9], [352, -207.5, 1], [357, -208, 1.1], [361.5, -207.4, 1.1], [366, -206.2, 1.2], [370.5, -205.1, 1.2], [375, -205.6, 1.3], [378.5, -208, 1.3], [382, -209.7, 1.4], [386.5, -211.2, 1.6],
  [391, -210.6, 1.9], [395, -208.4, 2.1], [399, -207.2, 2.1], [403, -208.6, 2.2], [406.8, -211, 2.6], [410.6, -212, 3.4], [414.4, -211.4, 4.6], [418, -211.4, 6.5],
];
/** The same line, a point on every metre. */
export const BROOK: readonly (readonly [number, number, number])[] = resample(BENDS.map(([x, z, w]) => [x, 0, z, w]), 1).map(([x, , z, w]) => [x, z, w]);
/** Paved places: the forecourt at the foot, and the look-out by the source. Middle, radius, height. */
export const COURT = { x: 353.2, z: -199.6, r: 3.3, y: 4.02 } as const;
export const LOOKOUT = { x: 299.6, z: -196.8, r: 2.7, y: 21.62 } as const;
/** The open hut to undress in, looking at the big pool. */
export const HUT = { x: 359.2, z: -202.4, yaw: -Math.PI / 2 - 0.2, y: 3.92 } as const;
/** The stall with the raw eggs, on the look-out; its front looks towards `yaw`. */
export const STALL = { x: 299.35, z: -198.75, yaw: 0.35, y: LOOKOUT.y } as const;
/** Where one stands at the boiling hole. */
export const AT_HOLE = { x: 302.73, z: -198.67 } as const;
/**
 * The scoop hangs in the boiling hole and its long handle lies in a forked stick, like a seesaw: pushed down at the end, the net
 * comes up out of the water. `yaw`: the way from the hole to the stick; the model's own handle climbs by 0.62 on each metre.
 */
export const SCOOP = { yaw: -Math.PI / 2 - 0.05, down: 0.74, up: 0.12, own: Math.atan(0.62), long: 1.02 } as const;
const ALONG = 0.57;
/** A point of the scoop in the model's own space: `s` metres along the handle from the rim of the net. */
const onHandle = (s: number): [number, number] => [0.062 + s * Math.sin(SCOOP.own), 0.075 + s * Math.cos(SCOOP.own)];
const turned = ([y, z]: [number, number], tilt: number): [number, number] => { const a = tilt - SCOOP.own; return [y * Math.cos(a) + z * Math.sin(a), z * Math.cos(a) - y * Math.sin(a)]; };
/** The fork: height above the water, and metres from the middle of the hole. */
const FORK = ((): [number, number] => { const [y, z] = turned(onHandle(ALONG), SCOOP.down); return [y - 0.03, z]; })();
/** The forked stick itself: its model's origin. */
export const fork = (): { x: number; y: number; z: number } => ({ ...from({ ...EGG_HOLE, yaw: SCOOP.yaw }, 0, FORK[1]), y: EGG_HOLE.y + FORK[0] - 0.72 });
/** Where the scoop's model stands when the handle climbs at `tilt`, how far it is pitched, and where the end of the handle is then. */
export function scoopAt(tilt: number): { x: number; y: number; z: number; pitch: number; end: { x: number; y: number; z: number } } {
  const o = { ...EGG_HOLE, yaw: SCOOP.yaw }, [y, z] = turned(onHandle(ALONG), tilt), [ey, ez] = turned(onHandle(SCOOP.long - 0.07), tilt), by = EGG_HOLE.y + FORK[0] - y, bz = FORK[1] - z;
  return { ...from(o, 0, bz), y: by, pitch: SCOOP.own - tilt, end: { ...from(o, 0, bz + ez), y: by + ey } };
}
/** The hollowed log that brings water from a pool's rim to a tub: the model's origin, and the way it runs. */
export const SPOUT = { x: 341.27, z: -198.75, yaw: 1.2, y: 4.76 } as const;
/** From the space of something that stands at `o`, turned by its yaw, to the island's. */
export const from = (o: { x: number; z: number; yaw: number }, x: number, z: number): { x: number; z: number } => ({ x: o.x + x * Math.cos(o.yaw) + z * Math.sin(o.yaw), z: o.z - x * Math.sin(o.yaw) + z * Math.cos(o.yaw) });
/** Stone benches, and the wooden one in the hut: middle of each seat, its height, and the way one looks. */
export const BENCHES = [{ x: 354.1, z: -201.75, y: COURT.y, yaw: Math.atan2(-0.92, -0.38) }, { x: 297.95, z: -196.5, y: LOOKOUT.y, yaw: Math.atan2(0.93, -0.36) }] as const;
export const SEATS: readonly { x: number; y: number; z: number; yaw: number }[] = [
  ...BENCHES.flatMap((b) => [-0.4, 0.4].map((k) => ({ ...from(b, k, 0), y: b.y + 0.46, yaw: b.yaw }))), ...[-1.55, -0.62, 0.3].map((x) => ({ ...from(HUT, x, -0.98), y: HUT.y + 0.785, yaw: HUT.yaw })),
];
/** Level ground: x, z, radius, height, width of the slope round it. */
const PADS: readonly (readonly [number, number, number, number, number])[] = [[COURT.x, COURT.z, COURT.r + 1, COURT.y - 0.1, 2.8], [HUT.x, HUT.z, 3.3, HUT.y - 0.04, 2.4], [LOOKOUT.x, LOOKOUT.z, LOOKOUT.r + 0.7, LOOKOUT.y - 0.1, 2.4]];

const step = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How far outside the shore of a pool a point is (negative: in the water). */
export function shoreAt(b: Pick<Basin, 'id' | 'x' | 'z'>, x: number, z: number): number {
  const s = SHORE[b.id], dx = x - b.x, dz = z - b.z, a = Math.atan2(dz, dx) / (2 * Math.PI) * s.length, i = Math.floor(a), t = a - i, n = s.length;
  return Math.hypot(dx, dz) - (s[((i % n) + n) % n] * (1 - t) + s[(((i + 1) % n) + n) % n] * t);
}
/** The small lanterns on the rims: the generator has looked for a level place and let the lime grow up round their feet (`lights` in plan.json). */
export const RIM_LIGHTS = SHAPE.lights.map(([x, y, z, yaw]) => ({ x, y, z, yaw }));
/** How much of the ground at a point the stone hides, 0 to 1; earth and grass come up between its blocks. */
export function stoneOver(x: number, z: number): number {
  const c = SHAPE.cover, i = Math.floor((x - c.x) / c.s), j = Math.floor((z - c.z) / c.s);
  return i < 0 || j < 0 || i >= c.w || j >= c.rows.length ? 0 : Number(c.rows[j][i]) / 9;
}
/** Distance from the nearest pool's shore, metres. */
export function springEdge(x: number, z: number): number {
  let d = 99;
  for (const b of BASINS) d = Math.min(d, Math.hypot(x - b.x, z - b.z) - b.r > 6 ? 99 : shoreAt(b, x, z));
  return Math.min(d, Math.hypot(x - EGG_HOLE.x, z - EGG_HOLE.z) - EGG_HOLE.r);
}

/** Distance from the middle of the path; positive on its right as one goes up. */
export function fromPath(x: number, z: number): number {
  let best = 99, side = 1;
  for (let k = 1; k < PATH.length; k++) {
    const [ax, az] = PATH[k - 1], [bx, bz] = PATH[k], dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))), d = Math.hypot(ax + dx * t - x, az + dz * t - z);
    if (d < best) { best = d; side = Math.sign(dx * (z - az) - dz * (x - ax)) || 1; }
  }
  return best * side;
}

/** Distance from the brook, and how far along it (in points of BROOK). */
function brookAt(x: number, z: number): [number, number] {
  let best = 99, at = 0;
  for (let k = 1; k < BROOK.length; k++) {
    const a = BROOK[k - 1], b = BROOK[k], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))), d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
    if (d < best) { best = d; at = k - 1 + t; }
  }
  return [best, at];
}

let line: number[][] = [];
/** The surface of the brook: x, height, z, width. */
export const springBrook = (): readonly number[][] => line;

/** Cuts the ground for the stone and the brook, levels what stands there, takes the grass away and lays out the path. Works on the loaded data, before the paths are paved. */
export function applySprings(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height;
  for (const [k, y] of SHAPE.cut) h[k] = Math.min(h[k], y);
  for (const [x, z, r, y, blend] of PADS) for (let j = Math.ceil((z - r - blend + half) / cell); j <= (z + r + blend + half) / cell; j++) for (let i = Math.ceil((x - r - blend + half) / cell); i <= (x + r + blend + half) / cell; i++) {
    const px = i * cell - half, pz = j * cell - half, k = j * n + i;
    if (springEdge(px, pz) < 1.2) continue;
    h[k] += (y - h[k]) * (1 - step(r, r + blend, Math.hypot(px - x, pz - z)));
  }
  // the brook lies a little under the lower of its two banks and never climbs; its bed is a shallow bowl that rises on past the
  // water's edge, so that the ground itself draws the shore
  const was = h.slice(), ground = (x: number, z: number) => was[Math.round((z + half) / cell) * n + Math.round((x + half) / cell)];
  line = BROOK.map(([x, z, w], i) => {
    const a = BROOK[Math.max(0, i - 1)], b = BROOK[Math.min(BROOK.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
    let low = Infinity;
    for (const d of [-w / 2 - 1, -w / 2, 0, w / 2, w / 2 + 1]) low = Math.min(low, ground(x + nx * d, z + nz * d));
    return [x, low - 0.12, z, w];
  });
  const falls = () => { for (let i = 1; i < line.length; i++) line[i][1] = Math.min(line[i][1], line[i - 1][1] - 0.012); };
  falls(); soften(line, 1, 4); falls();
  for (const q of line) q[1] = Math.max(q[1], -0.05);
  const x0 = BROOK[0][0] - 4, x1 = BROOK[BROOK.length - 1][0] + 4;
  /** Distance from the middle of the brook, its level and its width there. */
  const brook = (x: number, z: number): [number, number, number] => { const [d, at] = brookAt(x, z), q = Math.min(line.length - 2, Math.floor(at)), t = at - q; return [d, line[q][1] + (line[q + 1][1] - line[q][1]) * t, line[q][3] + (line[q + 1][3] - line[q][3]) * t]; };
  for (let j = Math.floor((-222 + half) / cell); j < (-198 + half) / cell; j++) for (let i = Math.floor((x0 + half) / cell); i < (x1 + half) / cell; i++) {
    const x = i * cell - half, z = j * cell - half, [d, level, w] = brook(x, z), r = Math.max(1.1, w / 2), k = j * n + i;
    if (d < r + 3) h[k] = Math.min(h[k], level + 0.13 * ((d / r) ** 2 - 1) + 4 * step(r + 1.6, r + 3, d));
  }
  // no grass under the stone (but right up to it), silt and pebbles in the brook
  const m = assets.mapSize, px = size / m, sp = assets.splat;
  for (let b = Math.floor((-222 + half) / px); b < (-184 + half) / px; b++) for (let a = Math.floor((290 + half) / px); a < (x1 + half) / px; a++) {
    const x = (a + 0.5) * px - half, z = (b + 0.5) * px - half, o = (b * m + a) * 4;
    let bare = step(0.35, 0.95, stoneOver(x, z));
    for (const [cx, cz, r] of PADS) bare = Math.max(bare, 1 - step(r - 0.5, r + 0.3, Math.hypot(x - cx, z - cz)));
    if (bare > 0) { sp[o + 1] = Math.max(sp[o + 1], 235 * bare); sp[o + 2] *= 1 - bare; sp[o] *= 1 - bare; }
    if (x < x0) continue;
    const [off, level, w] = brook(x, z), d = 1 - step(w / 2, w / 2 + 1, off);
    // the sand beside it is dark and wet, less so the higher it lies
    const wet = (1 - step(w / 2 - 0.1, w / 2 + 1.1 + 0.4 * Math.sin(x * 1.7 + z) * Math.sin(x * 0.6 - z * 1.3), off)) * (1 - step(0.25, 0.8, assets.height[Math.round((z + half) / cell) * n + Math.round((x + half) / cell)] - level));
    assets.aux[o + 3] = Math.min(assets.aux[o + 3], 255 * (1 - 0.9 * wet));
    if (d > 0 && sp[o] < 150) { const silt = 1 - step(w / 2 - 0.2, w / 2 + 0.5, off); sp[o + 1] = Math.max(sp[o + 1] * (1 - d), 120 * d * (1 - silt * 0.7)); sp[o] = Math.max(sp[o] * (1 - d), 110 * d + 120 * silt); sp[o + 2] *= 1 - d; }
  }
  plant(assets, brook);
  assets.meta.paths.push({ id: 'springs', pts: PATH.map(([x, z]) => [x, was[Math.round((z + half) / cell) * n + Math.round((x + half) / cell)], z]) });
}

/** Nothing grows in the brook; pebbles lie along it, and ferns where it is shady. */
function plant(assets: GameAssets, brook: (x: number, z: number) => [number, number, number]): void {
  const { meta, veg } = assets, lists: Record<string, number[]> = {}, x0 = BROOK[0][0] - 2, x1 = BROOK[BROOK.length - 1][0] + 2;
  const near = (x: number, z: number) => x > x0 && x < x1 && z > -222 && z < -198;
  for (const [type, info] of Object.entries(meta.veg)) {
    const l: number[] = lists[type] = [], gap = type === 'palm' ? 0.4 : /^(bush|tropic|shrub)/.test(type) ? 1 : 0.4;
    for (let k = info.offset / 4; k < info.offset / 4 + info.count * 4; k += 4) {
      if (near(veg[k], veg[k + 1])) { const [d, , w] = brook(veg[k], veg[k + 1]); if (d < w / 2 + gap) continue; }
      l.push(veg[k], veg[k + 1], veg[k + 2], veg[k + 3]);
    }
  }
  let seed = 2207;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 110; i++) {
    const q = Math.floor(rnd() * (BROOK.length - 9)), a = BROOK[q], b = BROOK[q + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), side = rnd() < 0.5 ? -1 : 1, fern = i % 4 === 0;
    if (fern && a[0] > 384) continue;
    const off = side * (a[2] / 2 + (fern ? 0.7 + rnd() * 0.8 : -0.3 + rnd() * rnd() * 1.1)), x = a[0] - (b[1] - a[1]) / l * off, z = a[1] + (b[0] - a[0]) / l * off;
    lists[fern ? 'fern' : 'rockA']?.push(x, z, rnd() * 6.283, fern ? 0.45 + rnd() * 0.4 : 0.14 + rnd() * rnd() * 0.42);
  }
  const packed = new Float32Array(Object.values(lists).reduce((s, l) => s + l.length, 0)), info: typeof meta.veg = {};
  let o = 0;
  for (const [type, l] of Object.entries(lists)) { packed.set(l, o); info[type] = { ...meta.veg[type], offset: o * 4, count: l.length / 4 }; o += l.length; }
  assets.veg = packed; meta.veg = info;
}
