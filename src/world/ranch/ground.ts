import type { GameAssets } from '../../core/Assets';
import { BRANCHES, forestWays, layWay } from '../waysGround';
import { beyond, bridleLine, ENTRY, GATE, HITCH, loopLine, nearest, open, RACK, STABLE, TRACK, TROUGH, YARD, type P2, type Point } from './plan';

const step = (t: number): number => { const v = Math.min(1, Math.max(0, t)); return v * v * (3 - 2 * v); };
const near = (d: number, r: number, soft: number): number => 1 - step((d - r) / soft);

/** Levels the yard, smooths meadow and course, cuts the bridle path, opens the forest to the sun and lays the way in. After `applyWays`. */
export function applyRanch(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height;
  const box = (x0: number, x1: number, z0: number, z1: number, f: (k: number, x: number, z: number) => void) => {
    for (let j = Math.ceil((z0 + half) / cell); j <= (z1 + half) / cell; j++) for (let i = Math.ceil((x0 + half) / cell); i <= (x1 + half) / cell; i++) f(j * n + i, i * cell - half, j * cell - half);
  };
  const at = (x: number, z: number) => { const a = (x + half) / cell, b = (z + half) / cell, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, k = j * n + i; return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + n] * (1 - u) + h[k + n + 1] * u) * v; };
  // the meadow loses its bumps, not its rise and fall
  for (let pass = 0; pass < 5; pass++) {
    const next: [number, number][] = [];
    box(312, 412, -78, -14, (k, x, z) => { const w = near(open(x, z), 0, 6); if (w > 0) next.push([k, h[k] + ((h[k - 1] + h[k + 1] + h[k - n] + h[k + n] + 0.7 * (h[k - n - 1] + h[k - n + 1] + h[k + n - 1] + h[k + n + 1])) / 6.8 - h[k]) * w]); });
    for (const [k, y] of next) h[k] = y;
  }
  box(YARD.x0 - 12, YARD.x1 + 12, YARD.z0 - 12, YARD.z1 + 12, (k, x, z) => { h[k] += (YARD.y - 0.03 - h[k]) * near(beyond(x, z, YARD), cell * 0.7, 8); });
  // the lines one rides on: level across, their rise evened out along them
  const run = (L: Point[], flat: number, soft: number, wide: number) => {
    const y0 = L.map((p) => at(p.x, p.z)), y = y0.map((_, i) => { let s = 0, w = 0; for (let q = Math.max(0, i - wide); q <= Math.min(L.length - 1, i + wide); q++) { const g = Math.exp(-(((q - i) / wide) ** 2) * 2); s += y0[q] * g; w += g; } return s / w; });
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const p of L) { a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.z); d = Math.max(d, p.z); }
    box(a - 8, b + 8, c - 8, d + 8, (k, x, z) => { const q = nearest(L, x, z), w = near(q.d, flat, soft); if (w > 0) h[k] += (y[Math.min(y.length - 1, Math.round(q.p.s / 0.5))] - h[k]) * w; });
  };
  run(loopLine(), TRACK.half, 4, 9); run(bridleLine(), 1.4, 3.4, 8);

  const m = assets.mapSize, px = size / m, sp = assets.splat, aux = assets.aux, L = loopLine(), B = bridleLine();
  for (let b = Math.floor((-82 + half) / px); b < (-12 + half) / px; b++) for (let a = Math.floor((308 + half) / px); a < (482 + half) / px; a++) {
    const x = (a + 0.5) * px - half, z = (b + 0.5) * px - half, o = (b * m + a) * 4, ragged = 0.8 * Math.sin(x * 0.6 + z * 0.35) + 0.6 * Math.sin(z * 0.95 - x * 0.4);
    const clear = near(open(x, z) + ragged, 0.5, 4.5), way = nearest(B, x, z).d, ride = near(way + ragged * 0.25, 0.9, 1.1);
    if (clear <= 0 && ride <= 0 && way > 5) continue;
    // grass; trodden earth in the yard, where horses stand and wait, and down the middle of the course
    const c = nearest(L, x, z).d, spot = (o: { x: number; z: number }, r: number) => near(Math.hypot(x - o.x, z - o.z) + ragged * 0.5, r, 1.8);
    const yard = near(beyond(x, z, { x0: 377.4, x1: 402, z0: -66, z1: -47.6 }) + ragged * 0.7, 0, 2.4), track = near(c + ragged * 0.35, 1.2, 1.7) * (0.5 + 0.12 * Math.sin(x * 0.9 + z * 0.7));
    const bare = Math.max(yard, track, 0.85 * spot(GATE, 1.6), 0.8 * spot(RACK, 1.3), spot(TROUGH, 2.2), spot(HITCH, 2.6), near(beyond(x, z, { x0: STABLE.x - 7.6, x1: STABLE.x + 7.6, z0: STABLE.z - 3.2, z1: STABLE.z + 3.4 }), 0.4, 1.5));
    if (clear > 0) {
      sp[o] *= 1 - clear; sp[o + 2] *= 1 - clear; sp[o + 1] += (238 * bare - sp[o + 1]) * clear;
      aux[o + 2] *= 1 - clear;                                              // no roof of leaves over it
    }
    if (way < 5 && x > 403) {                                              // the bridle path goes over into the sand by itself
      const sand = sp[o] / 255, shade = near(way, 1.5, 3) * 0.55;
      sp[o + 2] *= 1 - ride; sp[o + 1] = Math.max(sp[o + 1], 222 * ride * (1 - sand)); aux[o + 2] *= 1 - shade;
    }
  }

  // the way in: off the path through the flower trees where that one runs, or on from the cable car
  const from = forestWays().find((w) => w.id === 'flowers')?.stations, cable = forestWays().find((w) => w.id === 'cableLow')?.stations, line: P2[] = [[385.4, -83.6], [380.8, -76.6], [379, -70.6], [ENTRY.x, ENTRY.z], [ENTRY.x, ENTRY.z + 1.9]];
  if (from) {
    const s = from.reduce((p, q) => (Math.hypot(q.x - 391, q.z + 90) < Math.hypot(p.x - 391, p.z + 90) ? q : p)), side = -s.dz * (line[0][0] - s.x) + s.dx * (line[0][1] - s.z) > 0 ? 1 : -1, nx = -s.dz * side, nz = s.dx * side;
    BRANCHES.push({ x: s.x + nx * s.half, z: s.z + nz * s.half, r: 1.15 });
    layWay(assets, 'ranch', [[s.x, s.z], [s.x + nx * 2.4, s.z + nz * 2.4], ...line], s.y, YARD.y + 0.02, 0.94, [{ x: s.x + nx * (s.half + 0.012), z: s.z + nz * (s.half + 0.012), nx, nz }]);
  } else if (cable) {
    const e = cable[cable.length - 1];
    layWay(assets, 'ranch', [[e.x, e.z], [e.x - 2.4, e.z + 1.6], [398.6, -95.4], [391.4, -89.6], ...line], e.y, YARD.y + 0.02, 0.94);
  }
  const P = B.filter((_, i) => i % 4 === 0 || i === B.length - 1);
  assets.meta.paths.push({ ...assets.meta.paths[0], id: 'bridle', pts: P.map((p) => [p.x, at(p.x, p.z), p.z]) as (typeof assets.meta.paths)[0]['pts'] });
}

/** Floors where no grass comes through. */
export const ranchFloors = (): { minX: number; maxX: number; minZ: number; maxZ: number }[] => [{ minX: STABLE.x - 7.4, maxX: STABLE.x + 7.4, minZ: STABLE.z - 3.1, maxZ: STABLE.z + 3.1 }];
