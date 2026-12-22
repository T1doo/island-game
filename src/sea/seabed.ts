import type { GameAssets } from '../core/Assets';
import { fbm, lerp, nearestPoint, noise2, ridged, smoothstep } from './noise';

/**
 * The sea floor. The baked island only has a smooth ramp of sand running out to sea. Before anything reads the
 * heights, this reshapes everything deeper than a few metres into a real sea bed:
 *
 *   shore … 4 m      untouched (beaches, the pier, the lagoon, everything that stands in the shallows)
 *   4 … 12 m         the reef terrace: rock spurs with sand channels between them, coral heads
 *   the drop-off     a rock wall with a ledge, falling to about 34 m
 *   beyond           the deep plain: dunes, rock pinnacles, and a trench off the south coast
 *
 * plus one blue hole in Crescent Bay. It works on the loaded height and splat data, like the villa pads,
 * so the terrain does not have to be baked again and nothing on land moves.
 */

/** Places in the sea that other systems refer to (the map, creatures that live there). */
export const SEA_SITES = {
  ruins: { x: -76, z: 386, r: 17, depth: 12 },
  arch: { x: -40, z: 437 },
  /** a round sinkhole in the bay's reef: sheer sides, dark blue from above */
  blueHole: { x: -196, z: 392, r: 21, depth: 44 },
  /** the trench off the south coast, as a line along its floor */
  trench: [[-250, 588], [-130, 640], [10, 668], [150, 642], [255, 590]] as [number, number][],
};

/** Where reef rock breaks through the sand: 0 = open sand, 1 = solid reef. Large patches, a few hundred metres apart at most. */
export function reefPatch(x: number, z: number): number {
  return smoothstep(-0.12, 0.22, fbm(x / 90, z / 90, 3, 11) + 0.1 * noise2(x / 21, z / 21, 5));
}

/** Kelp grows in stands on the deep side of the reef: 0..1. */
export function kelpPatch(x: number, z: number): number {
  return smoothstep(0.12, 0.42, fbm(x / 70 + 40, z / 70 - 13, 2, 77));
}

function distToLine(x: number, z: number, pts: [number, number][]): number {
  let best = 1e9;
  for (let k = 0; k < pts.length - 1; k++) {
    const ax = pts[k][0], az = pts[k][1], bx = pts[k + 1][0], bz = pts[k + 1][1];
    const dx = bx - ax, dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best) best = d;
  }
  return best;
}

const out = { depth: 0, rock: 0 };
/**
 * The new depth (metres below sea level, positive) and how rocky the bottom is (0..1) at a point whose baked depth is `d0`.
 * The returned object is reused.
 */
export function shapeSeabed(x: number, z: number, d0: number): { depth: number; rock: number } {
  const blend = smoothstep(4, 9, d0);
  if (blend <= 0) { out.depth = d0; out.rock = 0; return out; }
  const e = d0 + 2.4 * fbm(x / 75, z / 75, 2, 3);                    // the reef edge meanders instead of following the shore exactly
  // ---- the profile from the shore outwards
  const s = Math.min(1, Math.max(0, (e - 13) / 1.9));                  // 0 at the top of the wall, 1 at its foot
  const ledge = s < 0.5 ? 0.5 * smoothstep(0, 0.42, s) : 0.5 + 0.5 * smoothstep(0.56, 1, s);
  const wall = lerp(smoothstep(0, 1, s), ledge, 0.65);
  const terraceD = 4 + (Math.min(e, 13) - 4) * 0.9;
  const plainD = 34 + Math.max(0, e - 14.9) * 1.3;
  let D = lerp(terraceD, plainD, wall);
  let rock = 0;
  const onWall = 4 * wall * (1 - wall), below = smoothstep(0.75, 1, s), above = 1 - smoothstep(0, 0.3, s);

  // ---- reef terrace: spurs of rock with sand channels between them
  const patch = reefPatch(x, z) * smoothstep(4.5, 7, d0);
  if (patch > 0 && below < 1) {
    const spur = ridged(x / 27, z / 27, 3, 21);
    const up = patch * (0.5 + 2.9 * smoothstep(0.3, 0.85, spur)) * (1 - below);
    D -= up;
    rock = Math.max(rock, patch * smoothstep(0.25, 0.6, spur) * (1 - below));
  }
  // coral heads standing on their own
  if (above > 0 && d0 > 6) {
    const b = nearestPoint(x / 21, z / 21, 0.4, 31);
    if (b) {
      const r = 4.5 + 5.5 * b.id, d = b.d * 21;
      if (d < r) {
        const t = 1 - (d / r) * (d / r);
        D -= (2.2 + 3.4 * b.id) * t * (0.8 + 0.3 * noise2(x / 3.1, z / 3.1, 33)) * above * smoothstep(6, 8.5, d0);
        rock = Math.max(rock, smoothstep(0.02, 0.3, t) * above);
      }
    }
  }
  // sand between the reefs lies in long low waves
  D += (1 - rock) * 0.28 * Math.sin((x * 0.78 + z * 0.62) / 5.5 + 2.2 * noise2(x / 31, z / 31, 8)) * (1 - onWall);

  // ---- the wall: broken rock, overhung by nothing (a height field cannot), but far from smooth
  if (onWall > 0) {
    D += onWall * (1.9 * fbm(x / 8.5, z / 8.5, 3, 41) + 1.1 * (ridged(x / 15, z / 15, 2, 43) - 0.5));
    rock = Math.max(rock, smoothstep(0.08, 0.5, onWall));
  }

  // ---- the deep plain
  if (below > 0) {
    D += below * (0.9 * fbm(x / 46, z / 46, 3, 51) + 0.45 * Math.sin((x * 0.5 - z * 0.86) / 9 + 2.5 * noise2(x / 44, z / 44, 52)));
    // rock pinnacles rising from the sand
    const b = nearestPoint(x / 64, z / 64, 0.42, 61);
    if (b) {
      const r = 13 + 13 * b.id, d = b.d * 64 * (1 + 0.22 * noise2(x / 11, z / 11, 62));
      if (d < r) {
        const t = Math.pow(1 - d / r, 1.55);
        D -= below * (8 + 13 * b.id) * t * (0.82 + 0.3 * ridged(x / 9, z / 9, 2, 63));
        rock = Math.max(rock, smoothstep(0.03, 0.2, t) * below);
      }
    }
    // the trench
    const td = distToLine(x, z, SEA_SITES.trench) + 7 * noise2(x / 26, z / 26, 71);
    if (td < 60) {
      const t = smoothstep(46, 15, td);
      D += below * (31 * t + 2.2 * t * fbm(x / 7, z / 7, 2, 72));
      rock = Math.max(rock, smoothstep(0.1, 0.4, t) * (1 - smoothstep(0.9, 1, t)) * below);
    }
  }

  // ---- the blue hole
  const h = SEA_SITES.blueHole, hd = Math.hypot(x - h.x, z - h.z);
  if (hd < h.r + 14) {
    const edge = hd + 2.2 * noise2(Math.atan2(z - h.z, x - h.x) * 3, hd / 9, 81);
    const t = smoothstep(h.r + 2.4, h.r - 2.4, edge);
    D -= 0.9 * smoothstep(h.r + 12, h.r + 3, hd) * (1 - t);                                 // a low rim of reef around the mouth
    D = lerp(D, h.depth + 1.6 * fbm(x / 6, z / 6, 2, 82) - 3 * smoothstep(0, h.r, hd), t);    // the floor is a sand cone
    rock = Math.max(rock, smoothstep(h.r + 13, h.r + 4, hd) * (1 - smoothstep(0.92, 1, t)));
  }

  // ---- the sunken temple stands on a level floor of sand at the edge of the drop-off
  const u = SEA_SITES.ruins, ud = Math.hypot(x - u.x, z - u.z);
  if (ud < u.r + 9) {
    const t = smoothstep(u.r + 9, u.r, ud + 1.5 * noise2(x / 7, z / 7, 91));
    D = lerp(D, u.depth + 0.12 * Math.sin((x * 0.78 + z * 0.62) / 1.9) + 0.25 * noise2(x / 9, z / 9, 92), t);
    rock *= 1 - t;
  }

  out.depth = lerp(d0, Math.max(D, 2.6), blend);
  out.rock = rock * blend;
  return out;
}

/** How rocky the sea floor is at each height sample (0..255); empty until `applySeabed` has run. */
let rockMap: Uint8Array | null = null;
let mapN = 0, mapHalf = 0, mapCell = 1;

/** 0 = sand, 1 = reef rock, on the reshaped sea floor. */
export function seaRockAt(x: number, z: number): number {
  if (!rockMap) return 0;
  const i = Math.round((x + mapHalf) / mapCell), j = Math.round((z + mapHalf) / mapCell);
  if (i < 0 || j < 0 || i >= mapN || j >= mapN) return 0;
  return rockMap[j * mapN + i] / 255;
}

/** Reef rock laid by hand in shallow water (0..255), on top of what `applySeabed` found. `k`: index of the height sample. */
export function layRock(k: number, v: number): void { if (rockMap) rockMap[k] = Math.max(rockMap[k], v); }

/** Reshape the loaded heights below the sea. Call once, before the world is built from them. */
export function applySeabed(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height;
  rockMap = new Uint8Array(n * n); mapN = n; mapHalf = half; mapCell = cell;
  for (let j = 0; j < n; j++) {
    const z = -half + j * cell;
    for (let i = 0; i < n; i++) {
      const k = j * n + i, d0 = -h[k];
      if (d0 <= 4) continue;
      const r = shapeSeabed(-half + i * cell, z, d0);
      h[k] = -r.depth;
      rockMap[k] = Math.round(r.rock * 255);
    }
  }
  // rock shows through the sand where the reef is: the splat map's blue channel is rock, red is sand.
  // The edge is softened over a few cells first, or the shader's threshold draws it in metre-and-a-half steps.
  // Steep ground counts as rock too, and the cells next to it, so that no sheer triangle is left half sand.
  const soft = new Float32Array(n * n), tmp = new Float32Array(n * n);
  for (let j = 1; j < n - 1; j++) for (let i = 1, k = j * n + 1; i < n - 1; i++, k++) {
    if (h[k] > -4) { soft[k] = rockMap[k]; continue; }
    const c = h[k], drop = Math.max(Math.abs(h[k - 1] - c), Math.abs(h[k + 1] - c), Math.abs(h[k - n] - c), Math.abs(h[k + n] - c)) / cell;
    tmp[k] = Math.max(rockMap[k], 255 * smoothstep(0.55, 0.8, drop));
  }
  for (let j = 1; j < n - 1; j++) for (let i = 1, k = j * n + 1; i < n - 1; i++, k++) if (h[k] <= -4) soft[k] = Math.max(tmp[k], tmp[k - 1], tmp[k + 1], tmp[k - n], tmp[k + n]);
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < n; j++) for (let i = 0, k = j * n; i < n; i++, k++) tmp[k] = (soft[i > 0 ? k - 1 : k] + 2 * soft[k] + soft[i < n - 1 ? k + 1 : k]) * 0.25;
    for (let j = 0; j < n; j++) for (let i = 0, k = j * n; i < n; i++, k++) soft[k] = (tmp[j > 0 ? k - n : k] + 2 * tmp[k] + tmp[j < n - 1 ? k + n : k]) * 0.25;
  }
  const m = assets.mapSize, sp = assets.splat, px = size / m;
  for (let b = 0; b < m; b++) {
    const fj = Math.min(n - 1.001, ((b + 0.5) * px) / cell), j = Math.floor(fj), tj = fj - j;
    for (let a = 0; a < m; a++) {
      const fi = Math.min(n - 1.001, ((a + 0.5) * px) / cell), i = Math.floor(fi), ti = fi - i, k = j * n + i;
      const r = (soft[k] * (1 - ti) + soft[k + 1] * ti) * (1 - tj) + (soft[k + n] * (1 - ti) + soft[k + n + 1] * ti) * tj;
      if (r < 1) continue;
      const o = (b * m + a) * 4;
      sp[o + 2] = Math.max(sp[o + 2], Math.round(r));
    }
  }
}
