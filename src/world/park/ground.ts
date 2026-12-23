import type { GameAssets } from '../../core/Assets';
import { BRANCHES, forestWays, layWay } from '../waysGround';
import { GATE_WAY, PADS, PLAZA, RIDE_WAYS, within } from './plan';

const step = (t: number): number => { const v = Math.min(1, Math.max(0, t)); return v * v * (3 - 2 * v); };
type Pad = (typeof PADS)[number];
/** How far outside a levelled place a point is. */
function outside(p: Pad, x: number, z: number): number {
  const [a, b] = within(p.s, x, z);
  return p.r ? Math.max(0, Math.hypot(a, b) - p.r) : Math.hypot(Math.max(0, p.x0! - a, a - p.x1!), Math.max(0, p.z0! - b, b - p.z1!));
}

/** Levels the ground of the park and lays the paths through it. After `applyWays`: the first of them leaves the lagoon path. */
export function applyPark(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height, m = assets.mapSize, px = size / m, sp = assets.splat, X0 = -300, X1 = -192, Z0 = 203, Z1 = 292;
  for (let j = Math.ceil((Z0 + half) / cell); j <= (Z1 + half) / cell; j++) for (let i = Math.ceil((X0 + half) / cell); i <= (X1 + half) / cell; i++) {
    const x = i * cell - half, z = j * cell - half;
    let sum = 0, all = 0, most = 0;
    for (const p of PADS) { const k = 1 - step((outside(p, x, z) - cell * 0.5) / p.out); sum += p.y * k ** 3; all += k ** 3; most = Math.max(most, k); }
    if (all > 0) { const k = j * n + i; h[k] += (sum / all - h[k]) * most; }
  }
  // clean, swept sand between the rides
  for (let b = Math.floor((Z0 + half) / px); b < (Z1 + half) / px; b++) for (let a = Math.floor((X0 + half) / px); a < (X1 + half) / px; a++) {
    const x = (a + 0.5) * px - half, z = (b + 0.5) * px - half, o = (b * m + a) * 4;
    const near = Math.min(...PADS.map((p) => outside(p, x, z))) + 0.7 * Math.sin(x * 0.61) + 0.7 * Math.sin(z * 0.53 + 1), k = 1 - step((near - 1.4) / 2.2);
    if (k <= 0) continue;
    sp[o] += (255 - sp[o]) * k; sp[o + 1] *= 1 - k; sp[o + 2] *= 1 - k;
  }
  // the way in leaves the lagoon path square to its edge
  const S = forestWays().find((w) => w.id === 'lagoon')?.stations;
  if (S) {
    const [qx, qz] = GATE_WAY[0], s = S.reduce((a, q) => (Math.hypot(q.x - qx, q.z - qz) < Math.hypot(a.x - qx, a.z - qz) ? q : a)), side = -s.dz * (GATE_WAY[1][0] - s.x) + s.dx * (GATE_WAY[1][1] - s.z) > 0 ? 1 : -1, nx = -s.dz * side, nz = s.dx * side;
    BRANCHES.push({ x: s.x + nx * s.half, z: s.z + nz * s.half, r: 1.2 });
    layWay(assets, 'park', [[s.x, s.z], ...GATE_WAY.slice(1)], s.y, PLAZA.y, 1.08, [{ x: s.x + nx * (s.half + 0.012), z: s.z + nz * (s.half + 0.012), nx, nz }]);
  }
  for (const w of RIDE_WAYS) layWay(assets, w.id, w.pts, PLAZA.y, w.y, 0.94);
}

/** Whether a small square of ground is built over: no grass there. */
export function parkFloors(): { minX: number; maxX: number; minZ: number; maxZ: number }[] {
  const out: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [], d = 1;
  for (const p of PADS) for (let x = Math.floor(p.s.x - 17); x < p.s.x + 17; x += d) for (let z = Math.floor(p.s.z - 17); z < p.s.z + 17; z += d) if (outside(p, x + d / 2, z + d / 2) < 0.6) out.push({ minX: x, maxX: x + d, minZ: z, maxZ: z + d });
  return out;
}
