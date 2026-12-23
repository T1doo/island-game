import type { GameAssets } from '../../core/Assets';
import { noise } from '../West';
import { BRANCHES, forestWays, layWay } from '../waysGround';
import { FLAT, LEVEL, PATH, rim, WALK } from './plan';

const step = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Lays the wide flat of sand before the western shore, with low bars that stand out of the water. Works on the loaded ground. */
export function applyMirror(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height, X0 = FLAT.x - 100, X1 = FLAT.x + 90, Z0 = FLAT.z - 130, Z1 = FLAT.z + 130;
  for (let j = Math.ceil((Z0 + half) / cell); j < (Z1 + half) / cell; j++) for (let i = Math.ceil((X0 + half) / cell); i < (X1 + half) / cell; i++) {
    const x = i * cell - half, z = j * cell - half, r = rim(x, z), k = 1 - step(0.93, 1.42, r), o = j * n + i;
    if (k <= 0) continue;
    // long low bars, more of them towards the rim; the middle is one sheet of water
    const q = 0.62 * noise(x * 0.5 + z * 0.33, z * 0.9 - x * 0.36, 13, 71) + 0.38 * noise(x * 0.4 - z * 0.7, z * 0.55 + x * 0.6, 7.3, 73);
    const bar = step(0.52, 0.68, q) * step(0.45, 0.9, r) * 0.085;
    const sand = LEVEL.sand + 0.018 * (noise(x * 0.8 - z * 0.6, z * 0.8 + x * 0.6, 9, 72) - 0.5) + bar;
    // towards the land the beach simply comes down to it, towards the sea it falls away under water
    if (x > FLAT.x && h[o] > sand) { h[o] = sand + (h[o] - sand) * step(0.8, 1.15, r) * Math.min(1, (h[o] - sand) / 0.35); continue; }
    h[o] += (sand - h[o]) * k;
  }
  // clean sand, no swell on the flat, and the shore line moved out to its rim
  const m = assets.mapSize, px = size / m, sp = assets.splat, aux = assets.aux;
  const land = (x: number, z: number) => h[Math.round((z + half) / cell) * n + Math.round((x + half) / cell)] > 0.05;
  const a0 = Math.floor((X0 + half) / px), a1 = Math.floor((X1 + half) / px), b0 = Math.floor((Z0 + half) / px), b1 = Math.floor((Z1 + half) / px), shore: [number, number][] = [];
  for (let b = b0; b < b1; b++) for (let a = a0; a < a1; a++) { const x = (a + 0.5) * px - half, z = (b + 0.5) * px - half, l = land(x, z); if (l !== land(x + px, z) || l !== land(x, z + px)) shore.push([x, z]); }
  for (let b = b0; b < b1; b++) for (let a = a0; a < a1; a++) {
    const x = (a + 0.5) * px - half, z = (b + 0.5) * px - half, r = rim(x, z), k = 1 - step(1, 1.6, r), o = (b * m + a) * 4;
    if (r < 1.9) {
      let d = 40; for (const [sx, sz] of shore) { const e = Math.abs(sx - x) + Math.abs(sz - z) < 60 ? Math.hypot(sx - x, sz - z) : 99; if (e < d) d = e; }
      const t = (land(x, z) ? d : -d) / 128 + 0.5, w = 1 - step(1.5, 1.9, r); aux[o] += (t * 255 - aux[o]) * w;
    }
    if (k <= 0) continue;
    if (x < FLAT.x + FLAT.rx) { sp[o] += (255 - sp[o]) * k; sp[o + 1] *= 1 - k; sp[o + 2] *= 1 - k; }
    aux[o + 1] *= 1 - 0.75 * k;
  }
}

/** Lays the path from 花海环线 down to the boards. After the other paths. */
export function applyMirrorWay(assets: GameAssets): void {
  const S = forestWays().find((w) => w.id === 'forest')!.stations, pts = PATH.map(([x, z]): [number, number] => [x, z]), [x0, z0] = pts[0];
  const s = S.reduce((a, q) => (Math.hypot(q.x - x0, q.z - z0) < Math.hypot(a.x - x0, a.z - z0) ? q : a)), side = -s.dz * (pts[2][0] - s.x) + s.dx * (pts[2][1] - s.z) > 0 ? 1 : -1, nx = -s.dz * side, nz = s.dx * side;
  pts[0] = [s.x, s.z]; pts[1] = [s.x + nx * 2.6, s.z + nz * 2.6];
  BRANCHES.push({ x: s.x + nx * s.half, z: s.z + nz * s.half, r: 1.1 });
  layWay(assets, 'mirror', pts, s.y, WALK.y0, 0.94, [{ x: s.x + nx * (s.half + 0.012), z: s.z + nz * (s.half + 0.012), nx, nz }]);
}
