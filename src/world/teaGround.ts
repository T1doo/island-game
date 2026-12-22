import type { GameAssets } from '../core/Assets';
import { VILLAS } from '../villa/sites';
import { FineGround } from './isles/ground';
import type { IsleSquare } from './isles/data';
import type { Station } from './routePlan';
import { digBed, drawIn, groundOf } from './trailGround';
import { BRANCHES, fine as smoothLine, forestWays, grade, type Joint } from './waysGround';

/**
 * The tea hill in the east: six terraces that step down from the tea house to the railway, held by dry-stone walls, and
 * the two stone paths that lead to the house. Here is where everything lies and how the ground is shaped for it (on the
 * loaded data, before the world is built); TeaHill.ts builds the walls, the paths and the rows of tea.
 *
 * The terraces are bands round the tea house. `RINGS[k]` is the distance of wall k from its middle, one number for every
 * two degrees (0 = east, 90 = south); wall k holds the level above it, and at its foot begins terrace k with the height TOPS[k].
 */
export const TEA = { x: 384, z: 118, court: 19.9 };
export const TOPS = [18.75, 17.7, 16.65, 15.6, 14.55, 13.5];
const RING0 = -24, RING_STEP = 2;
const RINGS: number[][] = [
  [12.83, 12.69, 12.54, 12.41, 12.29, 12.18, 12.08, 12.00, 11.93, 11.88, 11.85, 11.82, 11.82, 11.82, 11.85, 11.88, 11.93, 12.00, 12.08, 12.18, 12.29, 12.43, 12.58, 12.75, 12.94, 13.15, 13.38, 13.64, 13.92, 14.22, 14.55, 14.90, 15.26, 15.64, 16.03, 16.40, 16.75, 17.06, 17.30, 17.47, 17.56, 17.57, 17.51, 17.39, 17.24, 17.06, 16.87, 16.68, 16.51, 16.34, 16.20, 16.07, 15.96, 15.88, 15.81, 15.76, 15.73, 15.72, 15.73, 15.76, 15.81, 15.88, 15.96, 16.07, 16.20, 16.35, 16.52, 16.70, 16.90, 17.10, 17.31, 17.51, 17.68, 17.81, 17.89, 17.89, 17.82, 17.66, 17.43, 17.15, 16.82, 16.46, 16.11],
  [16.20, 16.09, 16.00, 15.93, 15.87, 15.83, 15.81, 15.83, 15.88, 15.98, 16.11, 16.29, 16.51, 16.76, 17.02, 17.30, 17.58, 17.85, 18.11, 18.34, 18.55, 18.73, 18.87, 18.98, 19.07, 19.15, 19.22, 19.29, 19.37, 19.48, 19.61, 19.76, 19.94, 20.13, 20.33, 20.52, 20.69, 20.80, 20.85, 20.83, 20.73, 20.57, 20.35, 20.10, 19.82, 19.55, 19.28, 19.05, 18.84, 18.66, 18.53, 18.42, 18.35, 18.31, 18.29, 18.28, 18.29, 18.31, 18.34, 18.39, 18.44, 18.52, 18.62, 18.75, 18.91, 19.09, 19.31, 19.54, 19.78, 20.02, 20.23, 20.42, 20.57, 20.68, 20.75, 20.78, 20.77, 20.73, 20.66, 20.57, 20.47, 20.37, 20.26],
  [21.46, 21.45, 21.46, 21.50, 21.55, 21.62, 21.70, 21.79, 21.89, 22.02, 22.17, 22.35, 22.56, 22.80, 23.06, 23.36, 23.68, 24.02, 24.38, 24.75, 25.12, 25.47, 25.80, 26.09, 26.34, 26.54, 26.69, 26.79, 26.85, 26.89, 26.90, 26.90, 26.89, 26.87, 26.84, 26.78, 26.69, 26.55, 26.35, 26.09, 25.78, 25.43, 25.04, 24.63, 24.21, 23.81, 23.43, 23.08, 22.79, 22.54, 22.34, 22.20, 22.11, 22.06, 22.04, 22.04, 22.04, 22.06, 22.07, 22.10, 22.14, 22.21, 22.32, 22.47, 22.67, 22.93, 23.24, 23.57, 23.92, 24.25, 24.55, 24.80, 25.00, 25.14, 25.25, 25.31, 25.35, 25.37, 25.38, 25.40, 25.42, 25.45, 25.50],
  [26.84, 26.99, 27.17, 27.36, 27.52, 27.66, 27.75, 27.82, 27.88, 27.95, 28.05, 28.21, 28.45, 28.76, 29.15, 29.59, 30.05, 30.50, 30.90, 31.25, 31.53, 31.74, 31.91, 32.04, 32.13, 32.20, 32.23, 32.23, 32.20, 32.13, 32.03, 31.89, 31.73, 31.55, 31.36, 31.15, 30.93, 30.67, 30.37, 30.03, 29.63, 29.19, 28.72, 28.23, 27.75, 27.29, 26.86, 26.48, 26.16, 25.91, 25.72, 25.59, 25.53, 25.52, 25.54, 25.59, 25.64, 25.69, 25.75, 25.81, 25.90, 26.02, 26.18, 26.40, 26.68, 27.02, 27.40, 27.82, 28.23, 28.61, 28.95, 29.22, 29.45, 29.63, 29.79, 29.95, 30.15, 30.39, 30.72, 31.14, 31.67, 32.29, 32.98],
  [33.37, 33.49, 33.67, 33.91, 34.18, 34.46, 34.72, 34.96, 35.18, 35.37, 35.54, 35.71, 35.87, 36.02, 36.17, 36.30, 36.42, 36.53, 36.62, 36.71, 36.77, 36.83, 36.88, 36.93, 36.96, 36.99, 37.00, 36.99, 36.95, 36.87, 36.74, 36.57, 36.36, 36.12, 35.85, 35.55, 35.23, 34.87, 34.47, 34.02, 33.53, 33.00, 32.44, 31.87, 31.32, 30.79, 30.32, 29.90, 29.56, 29.28, 29.10, 28.99, 28.97, 29.02, 29.14, 29.30, 29.50, 29.74, 30.00, 30.30, 30.61, 30.94, 31.28, 31.62, 31.97, 32.33, 32.71, 33.11, 33.51, 33.90, 34.26, 34.59, 34.90, 35.21, 35.54, 35.91, 36.33, 36.80, 37.29, 37.78, 38.23, 38.61, 38.91],
  [38.89, 39.05, 39.25, 39.47, 39.68, 39.87, 40.03, 40.16, 40.28, 40.41, 40.55, 40.71, 40.88, 41.06, 41.23, 41.39, 41.53, 41.64, 41.71, 41.76, 41.77, 41.76, 41.73, 41.69, 41.65, 41.61, 41.56, 41.51, 41.44, 41.34, 41.21, 41.04, 40.84, 40.60, 40.32, 40.01, 39.65, 39.23, 38.76, 38.22, 37.62, 36.97, 36.30, 35.63, 34.99, 34.41, 33.90, 33.50, 33.20, 33.02, 32.96, 33.01, 33.17, 33.41, 33.71, 34.03, 34.36, 34.65, 34.92, 35.14, 35.33, 35.51, 35.69, 35.90, 36.18, 36.54, 37.00, 37.56, 38.19, 38.88, 39.58, 40.26, 40.89, 41.45, 41.91, 42.26, 42.52, 42.68, 42.77, 42.80, 42.81, 42.79, 42.77],
  [43.94, 44.03, 44.19, 44.37, 44.56, 44.73, 44.86, 44.97, 45.07, 45.18, 45.29, 45.41, 45.54, 45.67, 45.77, 45.86, 45.92, 45.95, 45.98, 45.99, 46.00, 46.00, 46.00, 45.99, 45.98, 45.96, 45.93, 45.87, 45.78, 45.66, 45.49, 45.28, 45.03, 44.74, 44.41, 44.05, 43.63, 43.17, 42.64, 42.06, 41.43, 40.74, 40.03, 39.32, 38.64, 38.02, 37.49, 37.08, 36.80, 36.68, 36.71, 36.88, 37.18, 37.55, 37.97, 38.37, 38.72, 38.99, 39.20, 39.35, 39.48, 39.63, 39.84, 40.14, 40.57, 41.14, 41.84, 42.61, 43.40, 44.14, 44.76, 45.23, 45.56, 45.77, 45.89, 45.95, 45.98, 45.99, 46.00, 46.00, 46.00, 46.00, 46.00],
];
for (let k = 0; k < RINGS[0].length; k++) RINGS[1][k] = Math.max(RINGS[1][k], RINGS[0][k] + 2.95);
export const WALLS = RINGS.length;
/** Where the terraces are whole, and over how many degrees they run out into the natural slope. */
export const FROM = -12, TO = 128, FADE = 7;
/** The walk along the edge of every terrace is this wide; under it the ground already falls to the next one. */
export const WALK = 1.05;

export const ring = (k: number, deg: number): number => {
  const f = Math.min(RINGS[k].length - 1.001, Math.max(0, (deg - RING0) / RING_STEP)), i = f | 0;
  return RINGS[k][i] + (RINGS[k][i + 1] - RINGS[k][i]) * (f - i);
};
const smooth = (t: number) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };
/** 1 where the terraces are whole, 0 where there are none. */
export const whole = (deg: number): number => smooth((deg - FROM + FADE) / FADE) * smooth((TO + FADE - deg) / FADE);
export const polar = (x: number, z: number): [number, number] => [Math.hypot(x - TEA.x, z - TEA.z), Math.atan2(z - TEA.z, x - TEA.x) * 180 / Math.PI];
export const at = (r: number, deg: number): [number, number] => [TEA.x + Math.cos(deg * Math.PI / 180) * r, TEA.z + Math.sin(deg * Math.PI / 180) * r];

/** Height of the ground, `nat` being that of the slope as it was. */
function shaped(x: number, z: number, nat: number): number {
  const [r, deg] = polar(x, z), w = whole(deg);
  if (w <= 0 || r > ring(WALLS - 1, deg) + 5) return nat;
  let y = TEA.court;
  for (let k = 0; k < WALLS; k++) {
    const R = ring(k, deg), t = Math.min(1, Math.max(0, (r - R + 0.75) / 0.4));
    if (t <= 0) break;
    const low = k < TOPS.length ? TOPS[k] : Math.min(nat, TOPS[k - 1] - 0.3 + Math.max(0, r - R - 0.6) * 0.55);
    y += (low - y) * t;
  }
  return nat + (y - nat) * w;
}

export interface TeaPath { id: string; stations: Station[]; joints: Joint[]; wild: boolean }
let paths: TeaPath[] = [];
export const teaPaths = (): readonly TeaPath[] => paths;
/** The heights before and after `applyTeaHill`, so that what others dig later is kept. */
let before: Float32Array | null = null, mine: Float32Array | null = null;
const BOX = { i0: 0, i1: 0, j0: 0, j1: 0 };

/** From the gate of the court down through the terraces to the station of the little railway. */
const MAIN: [number, number][] = [[384, 130.8], [384, 134], [385, 140], [387.6, 150], [389.5, 160], [391.6, 170], [393.7, 178.1]];
const STATION_Y = 9.65, HALF = 1.15;
/** From the gate round the west side of the house up to the path along the east coast. */
const NORTH: [number, number][] = [[384, 132.4], [379, 132.3], [373.6, 130.6], [369, 126], [367.6, 118], [368.6, 109], [373, 101], [379.5, 92], [385, 80], [388.2, 66], [387.7, 54], [389.9, 45.9]];

/** Shapes the terraces on the grid of the whole island, plans the two paths and adds them to the paths of the map. */
export function applyTeaHill(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height, m = assets.mapSize, px = size / m, sp = assets.splat;
  before = h.slice() as Float32Array;
  Object.assign(BOX, { i0: Math.floor((335 + half) / cell), i1: Math.ceil((435 + half) / cell), j0: Math.floor((95 + half) / cell), j1: Math.ceil((170 + half) / cell) });
  for (let j = BOX.j0; j <= BOX.j1; j++) for (let i = BOX.i0; i <= BOX.i1; i++) h[j * n + i] = shaped(-half + i * cell, -half + j * cell, h[j * n + i]);
  const ground = groundOf(assets);
  paths = [main(ground), north(ground)];
  for (const p of paths) {
    digBed(assets, p.stations); drawIn(assets, p.stations, [], 1.5);
    assets.meta.paths = [...assets.meta.paths.filter((q) => q.id !== p.id), { ...assets.meta.paths[0], id: p.id, pts: p.stations.filter((_, i) => i % 4 === 0 || i === p.stations.length - 1).map((s) => [s.x, s.y, s.z]) }];
  }
  // hoed earth: no wild grass between the rows
  for (let b = Math.floor((95 + half) / px); b <= (170 + half) / px; b++) for (let a = Math.floor((335 + half) / px); a <= (435 + half) / px; a++) {
    const x = -half + (a + 0.5) * px, z = -half + (b + 0.5) * px, [r, deg] = polar(x, z), w = whole(deg), o = (b * m + a) * 4;
    if (w < 0.25 || r < ring(0, deg) - 1.2 || r > ring(WALLS - 1, deg) + 0.9) continue;
    sp[o] = 0; sp[o + 1] = Math.max(sp[o + 1], 236); sp[o + 2] = 0;
  }
  mine = h.slice() as Float32Array;
}

const stations = (pts: [number, number][], ground: (x: number, z: number) => number, half: number): Station[] => {
  let dist = 0;
  return pts.map(([x, z], i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    if (i) dist += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
    return { x, z, y: 0, ground: ground(x, z), dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l, dist, kind: 0 as const, half };
  });
};
/** Paving lies this far over the level of a terrace, and a flight between two of them is this long. */
const OVER = 0.07, FLIGHT = 1.85;

/** Level across every terrace, a flight of steps at every wall, then with the slope down to the railway. */
function main(ground: (x: number, z: number) => number): TeaPath {
  const line = smoothLine(MAIN), cut: [number, number][] = [], y: number[] = [];
  const add = (p: [number, number], h: number) => { cut.push(p); y.push(h); };
  let k = 0, since = 0;                                                  // the next wall, and metres walked since the last point that was set
  add(line[0], TEA.court + OVER);
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 0.05);
    for (let q = 1; q <= n; q++) {
      const x = ax + (bx - ax) * q / n, z = az + (bz - az) * q / n, [r, deg] = polar(x, z);
      since += len / n;
      const level = k ? TOPS[k - 1] : TEA.court, down = k < WALLS ? r - ring(k, deg) + 0.12 : 0;
      if (k < WALLS && down >= 0) {                                      // the top step lies on the wall
        add([x, z], level + OVER); since = 0;
        const c = Math.cos(Math.atan2(bz - az, bx - ax)), s = Math.sin(Math.atan2(bz - az, bx - ax)), low = k < TOPS.length ? TOPS[k] : 0;
        if (k === WALLS - 1) { k++; continue; }
        add([x + c * FLIGHT * 0.5, z + s * FLIGHT * 0.5], (level + low) / 2 + OVER);
        add([x + c * FLIGHT, z + s * FLIGHT], low + OVER);
        since = -FLIGHT; k++;
      } else if (since > 1) { add([x, z], k < WALLS ? level + OVER : NaN); since = 0; }
    }
  }
  if (Math.hypot(cut[cut.length - 1][0] - line[line.length - 1][0], cut[cut.length - 1][1] - line[line.length - 1][1]) > 0.4) add(line[line.length - 1], NaN);
  const S = stations(cut, ground, HALF), last = S.length - 1, free = y.findIndex((v) => Number.isNaN(v));
  S.forEach((s, i) => { s.y = y[i]; });
  grade(ground, S, free - 1, last, y[free - 1], STATION_Y, false);
  return { id: 'teaHill', stations: S, joints: [], wild: false };
}

function north(ground: (x: number, z: number) => number): TeaPath {
  const S = stations(smoothLine(NORTH), ground, 0.98), end = S[S.length - 1], joints: Joint[] = [{ x: 384 - HALF + 0.012, z: 132.4, nx: -1, nz: 0 }];
  // it runs into the side of the stone road to the east coast: at its height, up to its edge, where that has no edging stones
  const road = forestWays().find((w) => w.id === 'east')?.stations, near = (s: Station) => Math.hypot(s.x - end.x, s.z - end.z);
  let y = ground(end.x, end.z) + 0.03;
  if (road) {
    const m = road.reduce((a, s) => (near(s) < near(a) ? s : a)), out = m.dx * (S[0].z - m.z) - m.dz * (S[0].x - m.x) > 0 ? 1 : -1, nx = -m.dz * out, nz = m.dx * out;
    joints.push({ x: m.x + nx * (m.half + 0.012), z: m.z + nz * (m.half + 0.012), nx, nz }); BRANCHES.push({ x: m.x + nx * m.half, z: m.z + nz * m.half, r: 1.25 });
    y = m.y;
  }
  grade(ground, S, 0, S.length - 1, TEA.court + OVER, y, false);
  for (const s of S) if (s.dist < 5) s.y = TEA.court + OVER;            // level before the gate
  return { id: 'teaNorth', stations: S, joints, wild: true };
}

/**
 * The same ground four times as fine, so that a terrace is level right up to its wall. Call it after everything that digs
 * near the hill (the bed of the railway is taken over as it is).
 */
export function refineTeaHill(assets: GameAssets): void {
  const fine = assets.fine!, { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height, fc = fine.cell, fn = fine.n, tile = fine.tile;
  const base = before!.slice();                                          // the old slope with what others have dug since
  for (let k = 0; k < base.length; k++) if (h[k] !== mine![k]) base[k] += h[k] - mine![k];
  const old = groundOf({ meta: assets.meta, height: base }), now = groundOf(assets), house = VILLAS.find((v) => v.id === 'teahill');
  const squares: IsleSquare[] = [];
  for (let sz = 100; sz < 200; sz += tile) for (let sx = 300; sx < 500; sx += tile) squares.push({ x: sx, z: sz, h: new Float32Array(fn * fn) } as IsleSquare);
  const S = paths.flatMap((p) => p.stations.map((s, i): [Station, Station] | null => p.stations[i + 1] ? [s, p.stations[i + 1]] : null).filter((q) => q !== null));
  for (const s of squares) for (let j = 0; j < fn; j++) for (let i = 0; i < fn; i++) {
    const x = s.x + i * fc, z = s.z + j * fc, edge = Math.min(inside(x, 300, 500), inside(z, 100, 200)) / fc, [r, deg] = polar(x, z), rough = now(x, z);
    let y = rough;
    if (whole(deg) > 0 && r < ring(WALLS - 1, deg) + 5) y = shaped(x, z, old(x, z));
    if (house && Math.abs(x - 382) < 13.5 && z > 110 && z < 131) y = Math.min(y, TEA.court);
    for (const [a, b] of S) {                                            // nothing stands out of the paving
      if (Math.abs(a.x - x) > 4 || Math.abs(a.z - z) > 4) continue;
      const vx = b.x - a.x, vz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz || 1))), d = Math.hypot(a.x + vx * t - x, a.z + vz * t - z);
      y = Math.min(y, a.y + (b.y - a.y) * t - (a.y - b.y > 0.3 ? 0.3 : 0.06) + Math.max(0, d - a.half - 0.3) * 1.1);
    }
    s.h[j * fn + i] = edge > 8 ? y : rough + (y - rough) * edge / 8;
  }
  assets.fine = new FineGround([...fine.squares, ...squares], fc, tile, fn, half);
}
/** How far inside a span. */
const inside = (v: number, a: number, b: number): number => Math.min(v - a, b - v);
