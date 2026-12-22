import type { GameAssets } from '../core/Assets';
import { APPROACH, BRIDGE_EAST, BRIDGE_WEST, DETOURS, RIDGE } from './routePlan';

/** The look-out deck: its middle and its floor. Its stilts were measured on the ground this file makes (GROUND in tools/blender/scenery_summit.py). */
export const SUMMIT_DECK = { x: 51.5, y: 200.3, z: -201.75 };

/** The height field is touched only on the mountain above this height and within this distance of the summit. */
const LOW = 88, REACH = 190, TOP = { x: 48.4, z: -196.9 };
/** Rock thinner than about four cells of 1.6 m (twice `DISC`) is worn down, down to `STUB` metres above what is left. */
const DISC = 2, STUB = 1.7, PROUD = 1.3;

/**
 * Wears the needles off the mountain. The baked ridges run out into points one or two cells wide, which look like torn
 * paper from close by. A morphological opening finds them: what a disc of rock cannot fill is cut back to a low,
 * rounded stub. Slopes and broad shoulders are left as they were, and so is the ground along the trail
 * and at the mouths of the cave, which were fitted to it. Works on the loaded data, before anything reads the heights.
 */
export function applySummit(assets: Pick<GameAssets, 'meta' | 'height' | 'cave'>): void {
  const keep: [number, number, number][] = assets.cave.holes.map((o) => [o.centre[0], o.centre[2], 16]);
  const lines: [number, number][][] = [[...APPROACH, BRIDGE_EAST], [BRIDGE_WEST, ...RIDGE], ...DETOURS.map((q) => q[2])];
  for (const p of assets.meta.paths) if (p.id === 'summit' || p.id === 'main') lines.push(p.pts.map((q) => [q[0], q[2]]));
  for (const l of lines) for (let i = 1; i < l.length; i++) {
    const [ax, az] = l[i - 1], [bx, bz] = l[i], m = Math.ceil(Math.hypot(bx - ax, bz - az) / 3);
    for (let k = 0; k <= m; k++) keep.push([ax + (bx - ax) * k / m, az + (bz - az) * k / m, 5]);
  }
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height;
  const i0 = Math.max(DISC * 2, Math.floor((TOP.x - REACH + half) / cell)), j0 = Math.max(DISC * 2, Math.floor((TOP.z - REACH + half) / cell));
  const w = Math.min(n - DISC * 2 - i0, Math.ceil(2 * REACH / cell)), d = Math.min(n - DISC * 2 - j0, Math.ceil(2 * REACH / cell));
  const at = (i: number, j: number) => h[(j0 + j) * n + i0 + i];
  const disc: [number, number][] = [];
  for (let b = -DISC; b <= DISC; b++) for (let a = -DISC; a <= DISC; a++) if (Math.hypot(a, b) <= DISC + 0.3) disc.push([a, b]);
  const low = new Float32Array(w * d), open = new Float32Array(w * d);
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { let v = Infinity; for (const [a, b] of disc) v = Math.min(v, at(i + a, j + b)); low[j * w + i] = v; }
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
    let v = -Infinity;
    for (const [a, b] of disc) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < w && y < d) v = Math.max(v, low[y * w + x]); }
    open[j * w + i] = v;
  }
  /** 0 where the ground has to stay as it is, 1 where the weather may have it */
  const loose = new Float32Array(w * d);
  for (let j = DISC; j < d - DISC; j++) for (let i = DISC; i < w - DISC; i++) {
    const v = at(i, j);
    if (v < LOW) continue;
    const x = (i0 + i) * cell - half, z = (j0 + j) * cell - half;
    let free = Math.min(1, (REACH - Math.hypot(x - TOP.x, z - TOP.z)) / 20, (v - LOW) / 12);
    for (const [kx, kz, r] of keep) { if (free <= 0) break; free = Math.min(free, (Math.hypot(kx - x, kz - z) - r) / 5); }
    if (free > 0) loose[j * w + i] = free * free * (3 - 2 * free);
  }
  const put = (cut: Float32Array) => { for (let j = 1; j < d - 1; j++) for (let i = 1; i < w - 1; i++) h[(j0 + j) * n + i0 + i] -= cut[j * w + i] * loose[j * w + i]; };
  // the more stands out, the more goes; the stub that stays is rounded over, and the edge of a cut eased into what is round it
  const cut = new Float32Array(w * d), eased = new Float32Array(w * d);
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const over = at(i, j) - open[j * w + i]; if (over > STUB * 0.5) cut[j * w + i] = over - STUB * (1 - Math.exp(-over / STUB)); }
  for (let j = 1; j < d - 1; j++) for (let i = 1; i < w - 1; i++) { const k = j * w + i; eased[k] = Math.max(cut[k], (cut[k] * 2 + cut[k - 1] + cut[k + 1] + cut[k - w] + cut[k + w]) * 0.1); }
  put(eased);
  // then the sharp corners that are left: nothing stands more than so far above the middle of what surrounds it
  for (let pass = 0; pass < 6; pass++) {
    cut.fill(0);
    for (let j = 3; j < d - 3; j++) for (let i = 3; i < w - 3; i++) {
      if (!loose[j * w + i]) continue;
      const round = (at(i - 2, j) + at(i + 2, j) + at(i, j - 2) + at(i, j + 2) + at(i - 2, j - 2) + at(i + 2, j - 2) + at(i - 2, j + 2) + at(i + 2, j + 2)) / 8;
      cut[j * w + i] = Math.max(0, at(i, j) - round - PROUD) * 0.5;
    }
    put(cut);
  }
}
