import type { GameAssets } from '../../core/Assets';
import { BRANCHES, forestWays, layWay } from '../waysGround';
import { at, BEDS, GATE, LOW, LOWER, MID, STEPS, TOP, UPPER, WALL } from './plan';

const step = (t: number): number => { const v = Math.min(1, Math.max(0, t)); return v * v * (3 - 2 * v); };
/** Metres outside a rectangle. */
const beyond = (X: number, Z: number, o: { x: number; z0: number; z1: number }): number => Math.hypot(Math.max(0, Math.abs(X) - o.x), Math.max(0, o.z0 - Z, Z - o.z1));

/** Levels the two terraces of 半亩园 out of the slope, opens the forest floor to the sun, and lays the paths. After `applyWays`. */
export function applyGarden(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height, R = 34;
  for (let j = Math.ceil((MID.z - R + half) / cell); j <= (MID.z + R + half) / cell; j++) for (let i = Math.ceil((MID.x - R + half) / cell); i <= (MID.x + R + half) / cell; i++) {
    const X = i * cell - half - MID.x, Z = j * cell - half - MID.z, k = j * n + i;
    // the row of points under the walk is still above, the next one in front of the wall below: the step between them lies behind the stones
    const up = Z < WALL.z - 0.12, d = beyond(X, Z, up ? { ...UPPER, x: UPPER.x + 1 } : LOWER), w = 1 - step((d - 0.6) / 6.5);
    if (w > 0) h[k] += ((up ? TOP : LOW) - 0.03 - h[k]) * w;
  }
  const m = assets.mapSize, px = size / m, sp = assets.splat, aux = assets.aux;
  for (let b = Math.floor((MID.z - R + half) / px); b < (MID.z + R + half) / px; b++) for (let a = Math.floor((MID.x - R + half) / px); a < (MID.x + R + half) / px; a++) {
    const X = (a + 0.5) * px - half - MID.x, Z = (b + 0.5) * px - half - MID.z, o = (b * m + a) * 4, ragged = 0.7 * Math.sin(X * 0.7 + Z * 0.3) + 0.5 * Math.sin(Z * 1.1 - X * 0.4);
    const d = Math.min(beyond(X, Z, UPPER), beyond(X, Z, LOWER)), k = 1 - step((d + ragged) / 3.5);
    if (k <= 0) continue;
    // grass in the sun, bare trodden earth between the beds and in front of the shed
    const beds = Math.max(...BEDS.map(([x, z]) => 1 - step((Math.hypot(Math.max(0, Math.abs(X - x) - 2.2), Math.max(0, Math.abs(Z - z) - 0.8)) - 0.35 + ragged * 0.25) / 0.7)), 1 - step((Math.hypot(X + 9.3, Z + 13.6) - 1.6 + ragged * 0.4) / 0.9));
    sp[o] *= 1 - k; sp[o + 2] *= 1 - k;
    sp[o + 1] += ((Z < 0 ? 225 * beds : 0) - sp[o + 1]) * k;
    aux[o + 2] *= 1 - k;                                             // no roof of leaves over it
  }

  const road = forestWays().find((w) => w.id === 'east')?.stations;
  if (!road) return;
  const [gx, gz] = at(0, GATE.z), s = road.reduce((p, q) => (Math.hypot(q.x - gx + 3, q.z - gz) < Math.hypot(p.x - gx + 3, p.z - gz) ? q : p));
  const side = (gz - s.z) * s.dx > 0 ? 1 : -1, nx = -s.dz * side, nz = s.dx * side;
  BRANCHES.push({ x: s.x + nx * s.half, z: s.z + nz * s.half, r: 1.15 });
  layWay(assets, 'garden', [[s.x, s.z], [s.x + nx * 3, s.z + nz * 3], [gx - 1.4, gz - 9], [gx, gz - 4], [gx, gz], [gx, gz + 3], [gx, MID.z + WALL.walk + 0.02]], s.y, TOP + 0.02, 0.94, [{ x: s.x + nx * (s.half + 0.012), z: s.z + nz * (s.half + 0.012), nx, nz }]);
  const foot = MID.z + WALL.z + STEPS.n * STEPS.going;
  layWay(assets, 'orchard', [[gx, foot], [gx, foot + 4], [gx, foot + 8], [gx, MID.z + 16.4]], LOW + 0.02, LOW + 0.02, 0.86);
}
