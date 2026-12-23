import type { GameAssets } from '../../core/Assets';
import { railAt } from '../rail/line';
import { teaPaths } from '../teaGround';
import { BRANCHES, layWay } from '../waysGround';
import { CROSSING, into, out, pathPoints, PEN, WALK } from './plan';

const step = (t: number): number => { const v = Math.min(1, Math.max(0, t)); return v * v * (3 - 2 * v); };

/** Levels the sand of the hatchery and lays the path from the tea hill over the railway to the beach. After the railway and the tea hill. */
export function applyTurtles(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height, m = assets.mapSize, px = size / m, sp = assets.splat;
  const [cx, cz] = out((PEN.u0 + PEN.u1) / 2, (PEN.w0 + PEN.w1) / 2), R = 16;
  const off = (x: number, z: number) => { const [u, w] = into(x, z); return Math.hypot(Math.max(0, PEN.u0 - 0.4 - u, u - PEN.u1 - 0.4), Math.max(0, PEN.w0 - 0.4 - w, w - PEN.w1 - 0.4)); };
  for (let j = Math.ceil((cz - R + half) / cell); j <= (cz + R + half) / cell; j++) for (let i = Math.ceil((cx - R + half) / cell); i <= (cx + R + half) / cell; i++) {
    const k = j * n + i;
    h[k] += (PEN.y - h[k]) * (1 - step((off(i * cell - half, j * cell - half) - cell * 0.6) / 4));
  }
  // clean sand in the hatchery and round the hut
  for (let b = Math.floor((cz - 30 + half) / px); b < (cz + 20 + half) / px; b++) for (let a = Math.floor((cx - 40 + half) / px); a < (cx + R + half) / px; a++) {
    const [u, w] = into((a + 0.5) * px - half, (b + 0.5) * px - half), o = (b * m + a) * 4;
    const edge = Math.max(-12.4 - w + 0.9 * Math.sin(u * 0.55) + 0.5 * Math.sin(u * 1.3 + 1), -15.5 - u, u - PEN.u1 - 2), k = 1 - step((edge + 1) / 2);
    if (k <= 0 || w > 8) continue;
    sp[o] += (255 - sp[o]) * k; sp[o + 1] *= 1 - k; sp[o + 2] *= 1 - k;
  }
  const { west, east } = pathPoints(), low = railAt(CROSSING.s).y - CROSSING.drop, S = teaPaths()[0].stations, [px0, pz0] = west[0];
  const s = S.reduce((a, q) => (Math.hypot(q.x - px0, q.z - pz0) < Math.hypot(a.x - px0, a.z - pz0) ? q : a)), side = -s.dz * (west[1][0] - s.x) + s.dx * (west[1][1] - s.z) > 0 ? 1 : -1, nx = -s.dz * side, nz = s.dx * side;
  west[0] = [s.x, s.z];
  BRANCHES.push({ x: s.x + nx * s.half, z: s.z + nz * s.half, r: 1.1 });
  layWay(assets, 'turtleUp', west, s.y, low, 0.94, [{ x: s.x + nx * (s.half + 0.012), z: s.z + nz * (s.half + 0.012), nx, nz }]);
  layWay(assets, 'turtles', east, low, WALK.y, 0.94);
}
