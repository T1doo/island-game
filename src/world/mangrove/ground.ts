import type { GameAssets } from '../../core/Assets';
import { FineGround } from '../isles/ground';
import type { IsleSquare } from '../isles/data';
import { mulberry, noise } from '../West';
import { edge, FLAT, inLagoon, into, LANDING, LEVEL, out, PLOTS, POND, RAMP, rampY, room } from './plan';

const step = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Height of the mud and of the bed of the channels at (u, w). */
function mud(u: number, w: number, x: number, z: number): number {
  const e = edge(u, w);
  // (a gentle slope through the water's edge: a sharp one shows the triangles of the ground as teeth)
  if (e < 0) { const t = Math.min(1, -e); return -0.34 * t - (LEVEL.deep - 0.34) * step(0.25, 2.1, -e) + 0.09 * (noise(x, z, 3.2, 41) - 0.5) * t; }
  const open = u > FLAT.u0 - 1 && u < FLAT.u1 + 1 && w > FLAT.w0 - 1 && w < FLAT.w1 + 1, plot = u < LANDING.u0 && u > -33 && w < -22;
  return (LEVEL.bank + (open || plot ? 0.1 * noise(x, z, 2.6, 43) : 0.3 * noise(x, z, 7.5, 42) + 0.1 * noise(x, z, 2.1, 43) - 0.06)) * (1 - Math.exp(-1.7 * e));
}

/** How much of the lagoon there is at (u, w): none under the paths behind it. */
function share(u: number, w: number, x: number, z: number, paths: { pts: number[][] }[]): number {
  let k = inLagoon(u, w);
  if (k > 0 && w < -20) for (const { pts } of paths) for (let i = 1; i < pts.length; i++) {
    const [ax, , az] = pts[i - 1], dx = pts[i][0] - ax, dz = pts[i][2] - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    k = Math.min(k, step(1.6, 4.2, Math.hypot(ax + dx * t - x, az + dz * t - z)));
  }
  return k;
}
/** The ground is cut away under the gangway. */
function under(u: number, w: number, y: number): number {
  if (w < RAMP.w0 - 1 || w > RAMP.w1 + 1) return y;
  return y + Math.min(0, rampY(w) - 0.34 - y) * step(3.2, 1.5, Math.abs(u - RAMP.u)) * step(RAMP.w0 - 0.6, RAMP.w0 + 1, w);
}

/** Where the lagoon lies on the island's grid. */
const SPAN = { x0: 375, x1: 525, z0: -250, z1: -75 } as const;

/** Digs the channels between banks of mud, paints them and plants the mangroves. Works on the loaded data, before the paths are paved. */
export function applyMangrove(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height, paths = assets.meta.paths.filter((p) => p.id === 'springs' || p.id === 'cableLow');
  for (let j = Math.ceil((SPAN.z0 + half) / cell); j < (SPAN.z1 + half) / cell; j++) for (let i = Math.ceil((SPAN.x0 + half) / cell); i < (SPAN.x1 + half) / cell; i++) {
    const x = i * cell - half, z = j * cell - half, [u, w] = into(x, z), k = share(u, w, x, z, paths);
    if (k > 0) h[j * n + i] += (mud(u, w, x, z) - h[j * n + i]) * k;
    h[j * n + i] = under(u, w, h[j * n + i]);
  }
  // silt: earth under the trees, sand and silt on the bed of the water; still water, and shade under the crowns
  const m = assets.mapSize, px = size / m, sp = assets.splat, aux = assets.aux;
  for (let b = Math.floor((SPAN.z0 + half) / px); b < (SPAN.z1 + half) / px; b++) for (let a = Math.floor((SPAN.x0 + half) / px); a < (SPAN.x1 + half) / px; a++) {
    const x = (a + 0.5) * px - half, z = (b + 0.5) * px - half, [u, w] = into(x, z), k = share(u, w, x, z, paths), o = (b * m + a) * 4;
    if (k <= 0) continue;
    const e = edge(u, w), bed = step(-0.2, -1.6, e);
    sp[o] += (130 * bed - sp[o]) * k; sp[o + 1] += (250 - 130 * bed - sp[o + 1]) * k; sp[o + 2] *= 1 - k;
    aux[o + 1] *= 1 - 0.85 * k;                                       // no swell gets in here
    aux[o + 2] += ((room(u, w) < 1 ? 235 : 150) - aux[o + 2]) * k * (1 - bed);
    aux[o + 3] = Math.min(aux[o + 3], 255 - 150 * k * (1 - bed));     // wet
  }
  plant(assets);
  const ground = (x: number, z: number) => h[Math.round((z + half) / cell) * n + Math.round((x + half) / cell)];
  assets.meta.paths.push({ id: 'mangrove', pts: [-38, RAMP.w0, RAMP.w1, -27].map((w) => { const [x, z] = out(RAMP.u, w); return [x, ground(x, z), z]; }) });
}

/** The same ground finer, after everything else that digs near it. */
export function refineMangrove(assets: GameAssets): void {
  const fine = assets.fine!, { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height, paths = assets.meta.paths.filter((p) => p.id === 'springs' || p.id === 'cableLow'), { tile, n: fn, cell: fc } = fine, squares: IsleSquare[] = [];
  const rough = (x: number, z: number): number => {
    const fx = (x + half) / cell, fz = (z + half) / cell, i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, k = j * n + i;
    return a + b <= 1 ? h[k] + (h[k + 1] - h[k]) * a + (h[k + n] - h[k]) * b : h[k + n + 1] + (h[k + n] - h[k + n + 1]) * (1 - a) + (h[k + 1] - h[k + n + 1]) * (1 - b);
  };
  const touched = (sx: number, sz: number) => { for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) if (inLagoon(...into(sx + a * tile / 4, sz + b * tile / 4)) > 0) return true; return false; };
  for (let sz = Math.floor(SPAN.z0 / tile) * tile; sz < SPAN.z1; sz += tile) for (let sx = Math.floor(SPAN.x0 / tile) * tile; sx < SPAN.x1; sx += tile) {
    if (!touched(sx, sz) || fine.squareAt(sx + 1, sz + 1)) continue;
    const s = { x: sx, z: sz, h: new Float32Array(fn * fn) } as IsleSquare;
    for (let j = 0; j < fn; j++) for (let i = 0; i < fn; i++) {
      const x = sx + i * fc, z = sz + j * fc, [u, w] = into(x, z), k = share(u, w, x, z, paths), r = rough(x, z);
      // (at the rim of the lagoon the coarse ground takes over, so nothing gapes where the fine squares end)
      s.h[j * fn + i] = under(u, w, r + (mud(u, w, x, z) - r) * step(0.75, 1, k));
    }
    squares.push(s);
  }
  assets.fine = new FineGround([...fine.squares, ...squares], fc, tile, fn, half);
}

/** Takes away what grew on the old beach, and plants the banks. */
function plant(assets: GameAssets): void {
  const meta = assets.meta, lists: Record<string, number[]> = {}, rnd = mulberry(2212), trees: [number, number, number][] = [];
  for (const [type, info] of Object.entries(meta.veg)) {
    const l: number[] = lists[type] = [], start = info.offset / 4;
    for (let k = 0; k < info.count; k++) {
      const o = start + k * 4, x = assets.veg[o], z = assets.veg[o + 1];
      if (x > SPAN.x0 && x < SPAN.x1 && z > SPAN.z0 && z < SPAN.z1) { const [u, w] = into(x, z); if (inLagoon(u, w) > 0.12 || room(u, w) < 0.6) continue; }
      l.push(x, z, assets.veg[o + 2], assets.veg[o + 3]);
    }
  }
  // big ones first, a stride back from the water with their crowns over it; smaller ones between, down to the edge
  for (const [type, tries, apart, from, to, free, lo, hi] of [['mangroveA', 2600, 5.6, 1.5, 9, 2.6, 0.85, 1.12], ['mangroveB', 2600, 3.9, 0.9, 9, 1.8, 0.8, 1.15], ['mangroveC', 2400, 2.3, 0.15, 6, 0.9, 0.7, 1.2]] as const) for (let q = 0; q < tries; q++) {
    const u = -72 + rnd() * 101, w = -29 + rnd() * 55, e = edge(u, w), size = lo + rnd() * (hi - lo), yaw = rnd() * Math.PI * 2, dice = rnd(), [x, z] = out(u, w);
    if (e < from || e > to || inLagoon(u, w) < 0.8 || room(u, w) < free) continue;
    if (type === 'mangroveA' && Math.hypot(u - POND.u, w - POND.w) < POND.r + 3 && w < POND.w) continue;                   // the hide sees over the pond
    if (w > 16 && dice < 0.35) continue;                                                                              // thinner towards the sea
    if (PLOTS.some(([a, b]) => Math.hypot(a - u, b - w) < 1.6)) continue;
    if (trees.some(([a, b, r]) => Math.hypot(a - u, b - w) < (r + apart) / 2)) continue;
    trees.push([u, w, apart]); (lists[type] ??= []).push(x, z, yaw, size);
  }
  const total = Object.values(lists).reduce((s, l) => s + l.length, 0), veg = new Float32Array(total), info: typeof meta.veg = {};
  let o = 0;
  for (const [type, l] of Object.entries(lists)) { veg.set(l, o); info[type] = { ...meta.veg[type], offset: o * 4, count: l.length / 4 }; o += l.length; }
  assets.veg = veg; meta.veg = info;
  if (import.meta.env.DEV) console.info('[mangrove]', ['mangroveA', 'mangroveB', 'mangroveC'].map((t) => (lists[t]?.length ?? 0) / 4).join(' '), 'trees');
}
