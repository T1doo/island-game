import type { GameAssets } from '../../core/Assets';
import { MID, LOW, REST } from '../garden/plan';
import { layWay } from '../waysGround';
import { LIFT } from './plan';

const step = (t: number): number => { const v = Math.min(1, Math.max(0, t)); return v * v * (3 - 2 * v); };

/** Levels the place where the basket comes down, and lays the path to it from the round place at the end of the orchard. After `applyGarden`. */
export function applyCanopy(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height, R = 5;
  for (let j = Math.ceil((LIFT.z - R + half) / cell); j <= (LIFT.z + R + half) / cell; j++) for (let i = Math.ceil((LIFT.x - R + half) / cell); i <= (LIFT.x + R + half) / cell; i++) {
    const w = 1 - step((Math.hypot(i * cell - half - LIFT.x, j * cell - half - LIFT.z) - 1.6) / (R - 1.6)), k = j * n + i;
    if (w > 0) h[k] += (LIFT.ground - 0.03 - h[k]) * w;
  }
  const x = MID.x + REST.x, z = MID.z + REST.z;
  layWay(assets, 'canopyFoot', [[x + REST.r + 0.1, z], [x + 8, z + 0.5], [x + 15, z + 1.4], [x + 23, z + 3.9], [x + 32, z + 8.4], [LIFT.x - 4, LIFT.z + 0.1], [LIFT.x - 0.75, LIFT.z]], LOW + 0.02, LIFT.ground + 0.02, 0.8);
}
