import { fromTop, offTop, TOP } from './top';
import type { GameAssets } from '../../core/Assets';
import type { IsleSquare } from './data';
import { planWays } from './ways';

const smooth = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The height field in squares of finer ground: 0.39 m between points instead of 1.56 m. World asks it first, Terrain draws it. */
export class FineGround {
  /** squares by column and row of the 50 m raster that covers the map */
  private readonly map: Int16Array;
  private readonly side: number;
  private readonly z0: number;
  constructor(readonly squares: IsleSquare[], readonly cell: number, readonly tile: number, readonly n: number, private readonly half: number) {
    this.side = Math.round(half * 2 / tile);
    this.map = new Int16Array(this.side * this.side).fill(-1);
    let z0 = Infinity;
    squares.forEach((s, k) => { this.map[Math.round((s.z + half) / tile) * this.side + Math.round((s.x + half) / tile)] = k; z0 = Math.min(z0, s.z); });
    this.z0 = z0;
  }

  squareAt(x: number, z: number): IsleSquare | null {
    if (z < this.z0) return null;                    // nearly every question is about the big island
    const i = Math.floor((x + this.half) / this.tile), j = Math.floor((z + this.half) / this.tile);
    if (i < 0 || j < 0 || i >= this.side || j >= this.side) return null;
    const k = this.map[j * this.side + i];
    return k < 0 ? null : this.squares[k];
  }

  /** Height inside a square, on the two triangles of each cell as they are drawn. */
  heightIn(s: IsleSquare, x: number, z: number): number {
    const n = this.n, h = s.h;
    let fx = (x - s.x) / this.cell, fz = (z - s.z) / this.cell;
    fx = fx < 0 ? 0 : fx > n - 1.001 ? n - 1.001 : fx; fz = fz < 0 ? 0 : fz > n - 1.001 ? n - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i;
    return u + v <= 1 ? h[k] + (h[k + 1] - h[k]) * u + (h[k + n] - h[k]) * v
      : h[k + n + 1] + (h[k + n] - h[k + n + 1]) * (1 - u) + (h[k + 1] - h[k + n + 1]) * (1 - v);
  }
}

const NAMES: Record<string, string> = { gate: '石门岛', horns: '双角岛', skerry: '椰影礁' };

/**
 * Lets the islands rise out of the sea floor. Works on the loaded data, after applySeabed and before the world is built
 * from it: the island's grid gets the coarse version, `assets.fine` the fine squares, the maps what the ground is made of.
 */
export function applyIsles(assets: GameAssets): void {
  const { isles, cell: fc, tile, n: fn } = assets.isles, { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), H = assets.height;
  const m = assets.mapSize, px = size / m, sp = assets.splat, aux = assets.aux, sub = Math.round(cell / fc);
  const wet = new Map<number, number>(), squares: IsleSquare[] = [];
  for (const isle of isles) {
    const i0 = Math.round((isle.box[0] + half) / cell), j0 = Math.round((isle.box[1] + half) / cell);
    // ---- the maps first: they fade out to where the old floor of the sea is the higher one
    const p0 = Math.round((isle.box[0] + half) / px), q0 = Math.round((isle.box[1] + half) / px), [sand, path, rock, shore, shade] = isle.map.layers;
    for (let q = 0; q < isle.map.h; q++) for (let p = 0; p < isle.map.w; p++) {
      const a = Math.min(isle.w - 1, Math.round((p + 0.5) * px / cell)), b = Math.min(isle.h - 1, Math.round((q + 0.5) * px / cell));
      const over = smooth(-0.5, 1.5, isle.coarse[b * isle.w + a] - H[(j0 + b) * n + i0 + a]), k = q * isle.map.w + p, o = ((q0 + q) * m + p0 + p) * 4;
      if (over <= 0) continue;
      sp[o] += (sand[k] - sp[o]) * over; sp[o + 1] += (path[k] - sp[o + 1]) * over; sp[o + 2] += (rock[k] - sp[o + 2]) * over;
      aux[o] = Math.max(aux[o], shore[k]); aux[o + 2] += (shade[k] - aux[o + 2]) * over;
    }
    // ---- then the heights
    for (let b = 0; b < isle.h; b++) for (let a = 0; a < isle.w; a++) { const k = (j0 + b) * n + i0 + a, y = isle.coarse[b * isle.w + a]; if (y > H[k]) H[k] = y; }
    squares.push(...isle.squares);
  }
  const fine = new FineGround(squares, fc, tile, fn, half);
  const rough = (x: number, z: number): number => {                // the coarse grid between its points
    const fx = (x + half) / cell, fz = (z + half) / cell, i = Math.min(n - 2, fx | 0), j = Math.min(n - 2, fz | 0), u = fx - i, v = fz - j, k = j * n + i;
    return u + v <= 1 ? H[k] + (H[k + 1] - H[k]) * u + (H[k + n] - H[k]) * v : H[k + n + 1] + (H[k + n] - H[k + n + 1]) * (1 - u) + (H[k + 1] - H[k + n + 1]) * (1 - v);
  };
  for (const s of squares) {
    const open = [fine.squareAt(s.x - 1, s.z + 1), fine.squareAt(s.x + tile + 1, s.z + 1), fine.squareAt(s.x + 1, s.z - 1), fine.squareAt(s.x + 1, s.z + tile + 1)].map((t) => !t);
    for (let j = 0; j < fn; j++) for (let i = 0; i < fn; i++) {
      const k = j * fn + i, edge = Math.min(open[0] ? i : 99, open[1] ? fn - 1 - i : 99, open[2] ? j : 99, open[3] ? fn - 1 - j : 99);
      if (edge > 8 && s.h[k] > -2) continue;
      const y = rough(s.x + i * fc, s.z + j * fc);
      if (s.h[k] < -2 && y > s.h[k]) s.h[k] = y;                   // a reef that was there before
      if (edge <= 8) s.h[k] += (y - s.h[k]) * (1 - edge / 8);      // no step where the fine ground ends
    }
  }
  // ---- the footpaths are laid in stone; beside the kerb the bare earth of the old ones gives way to grass
  {
    const ways = (assets.isles.ways = planWays(assets, fine)), near = new Map<number, number>();
    for (const { stations } of ways) for (const s of stations) for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) {
      const p = Math.floor((s.x + half) / px) + a, q = Math.floor((s.z + half) / px) + b, d = Math.hypot((p + 0.5) * px - half - s.x, (q + 0.5) * px - half - s.z) - s.half, key = q * m + p;
      if (d < (near.get(key) ?? 5)) near.set(key, d);
    }
    for (const [key, d] of near) { const o = key * 4; if (d < 0.2) { if (sp[o] < 128) sp[o + 1] = Math.max(sp[o + 1], 235); } else if (d > 1) sp[o + 1] *= 0.4; }
  }
  // ---- under the terrace on the summit: bare rock, and the needle is gone from the coarse grid too, or grass would stand in the air
  {
    const c = Math.ceil(9 / px), p0 = Math.floor((TOP.x + half) / px), q0 = Math.floor((TOP.z + half) / px), g = Math.ceil(9 / cell), i0 = Math.round((TOP.x + half) / cell), j0 = Math.round((TOP.z + half) / cell);
    for (let q = q0 - c; q <= q0 + c; q++) for (let p = p0 - c; p <= p0 + c; p++) if (offTop(...fromTop((p + 0.5) * px - half, (q + 0.5) * px - half)) < 1.2) { const o = (q * m + p) * 4; sp[o] = sp[o + 1] = 0; sp[o + 2] = 255; }
    for (let j = j0 - g; j <= j0 + g; j++) for (let i = i0 - g; i <= i0 + g; i++) if (offTop(...fromTop(i * cell - half, j * cell - half)) < 1.5) H[j * n + i] = Math.min(H[j * n + i], TOP.y - 0.2);
  }
  // The water's edge is drawn from the coarse grid: there it takes the lowest ground nearby, so that the sea always reaches
  // the rock and is cut off by it, instead of ending in a gap before it.
  for (const s of squares) for (let j = 0; j < fn; j += sub) for (let i = 0; i < fn; i += sub) {
    if (s.h[j * fn + i] > 6) continue;
    let low = Infinity;
    for (let b = -sub; b <= sub; b++) for (let a = -sub; a <= sub; a++) low = Math.min(low, s.h[Math.min(fn - 1, Math.max(0, j + b)) * fn + Math.min(fn - 1, Math.max(0, i + a))]);
    if (low < 0.35) wet.set(Math.round((s.z + half) / cell + j / sub) * n + Math.round((s.x + half) / cell + i / sub), low);
  }
  // ---- the name of the place, for whoever stands on one of them
  const zn = assets.meta.zonesN;
  isles.forEach((isle) => {
    const id = assets.meta.zoneNames.push(NAMES[isle.id]) - 1, zone = (v: number): number => Math.floor((v + half) / size * zn);
    for (let b = zone(isle.box[1]); b <= zone(isle.box[3]); b++) for (let a = zone(isle.box[0]); a <= zone(isle.box[2]); a++) {
      const x = (a + 0.5) * size / zn - half, z = (b + 0.5) * size / zn - half;
      if (x > isle.box[0] && x < isle.box[2] && z > isle.box[1] && z < isle.box[3] && rough(x, z) > -0.6) assets.zones[b * zn + a] = id;
    }
  });
  assets.fine = fine; assets.waterline = wet;
}
