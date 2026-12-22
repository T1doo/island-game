import type * as THREE from 'three';
import type { PropPart } from '../core/Assets';

/**
 * Collision straight from what is drawn. A hull divides the footprint of a model into small square columns and keeps,
 * for every column, the stretches of height that the model fills there: a wall is one tall stretch, a table top a
 * short one with room underneath, a tower's deck a stretch high up. So floors, stairs, posts, railings, walls,
 * door openings and ceilings all collide where they are seen, with nothing to write by hand, and a remodelled
 * building brings its new collision along.
 */
export interface Hull {
  nx: number; nz: number; cell: number; minX: number; minZ: number;
  /** column k fills spans[2 * start[k]] .. spans[2 * start[k + 1]]: pairs of (bottom, top), lowest first */
  start: Uint32Array;
  spans: Float32Array;
  minY: number; maxY: number;
  /** footprint radius around the model's origin */
  radius: number;
}

/** Edge of a column in metres. Every column that a triangle touches counts, so walls come out up to this much thicker. */
const CELL = 0.05;
/** Gaps lower than this between two surfaces are filled: nobody fits in, and hollow walls become solid ones. */
const FILL = 0.42;

/** Cut the polygon in `src` (x, y, z triples) along one side of a column; returns the number of points written to `dst`. */
function cut(src: Float64Array, n: number, dst: Float64Array, axis: 0 | 2, at: number, keepAbove: boolean): number {
  let m = 0;
  for (let i = 0; i < n; i++) {
    const a = i * 3, b = ((i + 1) % n) * 3;
    const da = keepAbove ? src[a + axis] - at : at - src[a + axis], db = keepAbove ? src[b + axis] - at : at - src[b + axis];
    if (da >= 0) { dst[m * 3] = src[a]; dst[m * 3 + 1] = src[a + 1]; dst[m * 3 + 2] = src[a + 2]; m++; }
    if ((da >= 0) !== (db >= 0)) {
      const u = da / (da - db);
      for (let k = 0; k < 3; k++) dst[m * 3 + k] = src[a + k] + (src[b + k] - src[a + k]) * u;
      m++;
    }
  }
  return m;
}

/** Build the hull of a model from the parts that `solid` accepts. Null when none of them has any triangles. */
export function buildHull(parts: PropPart[], solid: (part: PropPart) => boolean): Hull | null {
  const tris: number[] = [];
  for (const p of parts) {
    if (!solid(p)) continue;
    const g = p.lods[0], pos = g.attributes.position as THREE.BufferAttribute, idx = g.index, count = idx ? idx.count : pos.count;
    for (let i = 0; i < count; i++) {
      const v = idx ? idx.getX(i) : i;
      tris.push(pos.getX(v), pos.getY(v), pos.getZ(v));
    }
  }
  return hullOf(tris);
}

/** The same from bare triangles (nine numbers each). */
export function hullOf(tris: ArrayLike<number>): Hull | null {
  if (!tris.length) return null;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, minY = Infinity, maxY = -Infinity, radius = 0;
  for (let i = 0; i < tris.length; i += 3) {
    const x = tris[i], y = tris[i + 1], z = tris[i + 2];
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    radius = Math.max(radius, Math.hypot(x, z));
  }
  // never more than about 400 columns a side: a very large model gets coarser ones
  const cell = Math.max(CELL, (maxX - minX) / 400, (maxZ - minZ) / 400);
  const nx = Math.floor((maxX - minX) / cell) + 1, nz = Math.floor((maxZ - minZ) / cell) + 1;
  const cols: (number[] | undefined)[] = new Array(nx * nz);
  const a = new Float64Array(48), b = new Float64Array(48);
  const poly = new Float64Array(48);
  for (let t = 0; t < tris.length; t += 9) {
    const x0 = Math.min(tris[t], tris[t + 3], tris[t + 6]), x1 = Math.max(tris[t], tris[t + 3], tris[t + 6]);
    const z0 = Math.min(tris[t + 2], tris[t + 5], tris[t + 8]), z1 = Math.max(tris[t + 2], tris[t + 5], tris[t + 8]);
    const i0 = Math.floor((x0 - minX) / cell), i1 = Math.min(nx - 1, Math.floor((x1 - minX) / cell));
    const j0 = Math.floor((z0 - minZ) / cell), j1 = Math.min(nz - 1, Math.floor((z1 - minZ) / cell));
    const small = i0 === i1 && j0 === j1;
    for (let j = j0; j <= j1; j++) {
      // the slice of the triangle over this row of columns
      let n = 3;
      for (let k = 0; k < 9; k++) poly[k] = tris[t + k];
      let row = poly;
      if (!small) {
        n = cut(poly, 3, a, 2, minZ + j * cell, true); if (!n) continue;
        n = cut(a, n, b, 2, minZ + (j + 1) * cell, false); if (!n) continue;
        row = b;
      }
      for (let i = i0; i <= i1; i++) {
        let lo = Infinity, hi = -Infinity;
        if (small) { for (let k = 1; k < 9; k += 3) { lo = Math.min(lo, row[k]); hi = Math.max(hi, row[k]); } } else {
          let m = cut(row, n, a, 0, minX + i * cell, true); if (!m) continue;
          m = cut(a, m, poly, 0, minX + (i + 1) * cell, false); if (!m) continue;
          for (let k = 0; k < m; k++) { lo = Math.min(lo, poly[k * 3 + 1]); hi = Math.max(hi, poly[k * 3 + 1]); }
        }
        const c = j * nx + i;
        (cols[c] ??= []).push(lo, hi);
      }
    }
  }
  const start = new Uint32Array(nx * nz + 1), out: number[] = [];
  for (let c = 0; c < cols.length; c++) {
    start[c] = out.length / 2;
    const list = cols[c];
    if (!list) continue;
    const order: [number, number][] = [];
    for (let k = 0; k < list.length; k += 2) order.push([list[k], list[k + 1]]);
    order.sort((p, q) => p[0] - q[0]);
    let [lo, hi] = order[0];
    for (const [l, h] of order) {
      if (l <= hi + FILL) hi = Math.max(hi, h);
      else { out.push(lo, hi); lo = l; hi = h; }
    }
    out.push(lo, hi);
  }
  start[cols.length] = out.length / 2;
  return { nx, nz, cell, minX, minZ, start, spans: new Float32Array(out), minY, maxY, radius };
}

/** The column over a point of the world, -1 where the hull has nothing. */
export function hullColumn(s: HullInst, x: number, z: number): number {
  const h = s.hull, k = 1 / s.scale, dx = (x - s.x) * k, dz = (z - s.z) * k;
  const i = Math.floor((dx * s.cos - dz * s.sin - h.minX) / h.cell), j = Math.floor((dx * s.sin + dz * s.cos - h.minZ) / h.cell);
  if (i < 0 || j < 0 || i >= h.nx || j >= h.nz) return -1;
  const c = j * h.nx + i;
  return h.start[c + 1] > h.start[c] ? c : -1;
}

/**
 * Masonry is drawn as a skin, but it is solid down to the ground: every column that `inside` accepts (world position) becomes
 * one stretch from `foot` up to its top. The hull must not be turned or scaled.
 */
export function fillHull(s: HullInst, inside: (x: number, z: number) => boolean, foot: (x: number, z: number) => number): void {
  const h = s.hull, out: number[] = [], start = new Uint32Array(h.start.length);
  for (let c = 0; c < h.nx * h.nz; c++) {
    start[c] = out.length / 2;
    const a = h.start[c], b = h.start[c + 1];
    if (a === b) continue;
    const x = s.x + h.minX + (c % h.nx + 0.5) * h.cell, z = s.z + h.minZ + (Math.floor(c / h.nx) + 0.5) * h.cell;
    if (inside(x, z)) { const lo = Math.min(h.spans[a * 2], foot(x, z) - s.y); h.minY = Math.min(h.minY, lo); out.push(lo, h.spans[b * 2 - 1]); }
    else for (let q = a * 2; q < b * 2; q++) out.push(h.spans[q]);
  }
  start[h.nx * h.nz] = out.length / 2;
  h.start = start; h.spans = new Float32Array(out);
}

/** A hull standing in the world: turned about the vertical and scaled evenly. */
export interface HullInst { hull: Hull; x: number; y: number; z: number; cos: number; sin: number; scale: number }

/** The top of the highest surface that feet at `feetY` can stand on or step up to, -Infinity when there is none. */
export function hullFloor(s: HullInst, x: number, z: number, reachY: number): number {
  const h = s.hull, k = 1 / s.scale, dx = (x - s.x) * k, dz = (z - s.z) * k;
  const i = Math.floor((dx * s.cos - dz * s.sin - h.minX) / h.cell), j = Math.floor((dx * s.sin + dz * s.cos - h.minZ) / h.cell);
  if (i < 0 || j < 0 || i >= h.nx || j >= h.nz) return -Infinity;
  const reach = (reachY - s.y) * k, c = j * h.nx + i;
  for (let q = h.start[c + 1] - 1; q >= h.start[c]; q--) if (h.spans[q * 2 + 1] < reach) return s.y + h.spans[q * 2 + 1] * s.scale;
  return -Infinity;
}

/** The lowest underside above `fromY` over a disc of radius r, Infinity when there is none. */
export function hullCeiling(s: HullInst, x: number, z: number, r: number, fromY: number): number {
  let low = Infinity;
  const from = (fromY - s.y) / s.scale;
  visit(s, x, z, r, (h, c) => {
    for (let q = h.start[c]; q < h.start[c + 1]; q++) if (h.spans[q * 2] >= from) { low = Math.min(low, h.spans[q * 2]); break; }
    return false;
  });
  return low === Infinity ? low : s.y + low * s.scale;
}

/**
 * How a standing disc is touched by whatever fills the heights between y0 and y1. Writes the direction out of the
 * nearest column (world space) and how deep the disc overlaps it into `out`; false when nothing is touched.
 */
export function hullTouch(s: HullInst, x: number, z: number, r: number, y0: number, y1: number, out: { x: number; z: number; depth: number }): boolean {
  const k = 1 / s.scale, lo = (y0 - s.y) * k, hi = (y1 - s.y) * k;
  if (lo >= s.hull.maxY || hi <= s.hull.minY) return false;
  const dx = (x - s.x) * k, dz = (z - s.z) * k, lx = dx * s.cos - dz * s.sin, lz = dx * s.sin + dz * s.cos, rr = r * k;
  let best = rr * rr, bx = 0, bz = 0, hit = false, inside = 0, ix = 0, iz = 0;
  visit(s, x, z, r, (h, c, i, j) => {
    let full = false;
    for (let q = h.start[c]; q < h.start[c + 1]; q++) if (h.spans[q * 2] < hi && h.spans[q * 2 + 1] > lo) { full = true; break; }
    if (!full) return false;
    const x0 = h.minX + i * h.cell, z0 = h.minZ + j * h.cell;
    const nx = lx - Math.min(x0 + h.cell, Math.max(x0, lx)), nz = lz - Math.min(z0 + h.cell, Math.max(z0, lz)), d = nx * nx + nz * nz;
    if (d === 0) { inside++; }
    ix += lx - (x0 + h.cell / 2); iz += lz - (z0 + h.cell / 2);
    if (d < best) { best = d; bx = nx; bz = nz; hit = true; }
    return false;
  });
  if (!hit) return false;
  let depth: number;
  if (inside) {           // the middle itself is in the wall: out towards the side with less of it
    const l = Math.hypot(ix, iz) || 1;
    bx = ix / l; bz = iz / l; depth = rr;
  } else { const d = Math.sqrt(best); bx /= d; bz /= d; depth = rr - d; }
  out.x = bx * s.cos + bz * s.sin; out.z = -bx * s.sin + bz * s.cos; out.depth = depth * s.scale;
  return true;
}

/** Is this point inside the model? */
export function hullAt(s: HullInst, x: number, y: number, z: number): boolean {
  const h = s.hull, k = 1 / s.scale, dx = (x - s.x) * k, dz = (z - s.z) * k, ly = (y - s.y) * k;
  if (ly < h.minY || ly > h.maxY) return false;
  const i = Math.floor((dx * s.cos - dz * s.sin - h.minX) / h.cell), j = Math.floor((dx * s.sin + dz * s.cos - h.minZ) / h.cell);
  if (i < 0 || j < 0 || i >= h.nx || j >= h.nz) return false;
  const c = j * h.nx + i;
  for (let q = h.start[c]; q < h.start[c + 1]; q++) if (ly >= h.spans[q * 2] && ly <= h.spans[q * 2 + 1]) return true;
  return false;
}

/** How far along the level direction (dx, dz) the model first fills some height between y0 and y1; `max` when it does not. */
export function hullAhead(s: HullInst, x: number, z: number, dx: number, dz: number, max: number, y0: number, y1: number): number {
  const h = s.hull, k = 1 / s.scale, lo = (y0 - s.y) * k, hi = (y1 - s.y) * k;
  if (lo >= h.maxY || hi <= h.minY) return max;
  const ox = (x - s.x) * k, oz = (z - s.z) * k, px = ox * s.cos - oz * s.sin - h.minX, pz = ox * s.sin + oz * s.cos - h.minZ;
  const ux = (dx * s.cos - dz * s.sin) * k, uz = (dx * s.sin + dz * s.cos) * k, w = h.nx * h.cell, d = h.nz * h.cell;
  // only the part of the way that is over the footprint
  let t0 = 0, t1 = max;
  for (const [p, u, size] of [[px, ux, w], [pz, uz, d]]) {
    if (Math.abs(u) < 1e-9) { if (p < 0 || p >= size) return max; continue; }
    const a = -p / u, b = (size - p) / u;
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
  }
  let last = -1;
  for (let t = t0; t <= t1; t += 0.02) {
    const i = Math.floor((px + ux * t) / h.cell), j = Math.floor((pz + uz * t) / h.cell);
    if (i < 0 || j < 0 || i >= h.nx || j >= h.nz) continue;
    const c = j * h.nx + i;
    if (c === last) continue;
    last = c;
    for (let q = h.start[c]; q < h.start[c + 1]; q++) if (h.spans[q * 2] < hi && h.spans[q * 2 + 1] > lo) return t;
  }
  return max;
}

/** Calls `fn` for every column that a disc touches, until it returns true. */
function visit(s: HullInst, x: number, z: number, r: number, fn: (h: Hull, c: number, i: number, j: number) => boolean): void {
  const h = s.hull, k = 1 / s.scale, dx = (x - s.x) * k, dz = (z - s.z) * k, rr = r * k;
  const lx = dx * s.cos - dz * s.sin - h.minX, lz = dx * s.sin + dz * s.cos - h.minZ;
  const i0 = Math.max(0, Math.floor((lx - rr) / h.cell)), i1 = Math.min(h.nx - 1, Math.floor((lx + rr) / h.cell));
  const j0 = Math.max(0, Math.floor((lz - rr) / h.cell)), j1 = Math.min(h.nz - 1, Math.floor((lz + rr) / h.cell));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const c = j * h.nx + i;
    if (h.start[c] === h.start[c + 1]) continue;
    const ex = Math.max(i * h.cell - lx, 0, lx - (i + 1) * h.cell), ez = Math.max(j * h.cell - lz, 0, lz - (j + 1) * h.cell);
    if (ex * ex + ez * ez > rr * rr) continue;
    if (fn(h, c, i, j)) return;
  }
}
