/**
 * Plans the marked trail from the beach to the summit: where the path can simply be walked, where it needs
 * boards (plank road on stilts, stairs), where a ladder, and where the rope bridge hangs.
 * Pure arithmetic on the height field, no three.js, so `tools/route/check.mjs` can run it under node.
 */
export interface Ground {
  heightAt(x: number, z: number): number;
  /** 1 = flat, 0 = vertical; below 0.72 the ground can only be climbed */
  steepAt(x: number, z: number): number;
}

export interface Station {
  x: number; z: number;
  /** walking surface: the ground, or the boards above it */
  y: number;
  ground: number;
  /** unit direction of travel and metres walked from the start */
  dx: number; dz: number; dist: number;
  /** 0 on the ground, 1 on boards, 2 hanging on a ladder between two landings, 3 on the rope bridge */
  kind: 0 | 1 | 2 | 3;
  /** paved with stone (kind 0; see layStone): half the width of the path with its kerbs. 0 where there is no paving. */
  half: number;
}

export interface LadderPlan { foot: number; head: number }      // station indices, foot is the lower end
export interface RoutePlan {
  stations: Station[];
  /** runs of boards as [first, last] station index */
  runs: [number, number][];
  ladders: LadderPlan[];
  /** station indices of the two bridge heads */
  bridge: [number, number];
  /** station under the stone gate at the trailhead, and the middle of the landing where three ways meet */
  gate: number; fork: number;
  length: number;
}

export const STEP_LEN = 1.0;          // metres between stations
export const HALF_WIDTH = 0.8;        // of the boards
export const BRIDGE_SAG = 1.3;
/** Where the paths to the pool and to the east coast leave the trail. */
export const FORK: [number, number] = [-30, -14];

/** The last part of the way is not on the baked trail: along a ledge to the east rim of the gorge, across, and up the ridge. */
export const APPROACH: [number, number][] = [[112, -155], [106.5, -151.6], [103, -150.4], [99, -150], [95, -150], [91, -150], [87, -150.4]];
export const BRIDGE_EAST: [number, number] = [83.4, -151.2];
export const BRIDGE_WEST: [number, number] = [48.7, -152.0];
export const RIDGE: [number, number][] = [[47.2, -153.2], [47.8, -156], [49.4, -158.2], [50.5, -160.2], [51.2, -162.6], [51.8, -166], [52, -170], [52, -176], [52, -182], [52, -188], [51.6, -192], [50.4, -195.4]];
/** How many points of the baked summit trail are used before the approach takes over. */
const SUMMIT_PTS = 77;
/** Where the baked trail climbs straight over a knoll, walk round it instead: [first point replaced, last point replaced, detour]. */
export const DETOURS: [number, number, [number, number][]][] = [
  // round the corner of the hillside villa's pool garden
  [3, 4, [[-69.6, -68.4], [-72.2, -73.5], [-73.6, -79]]],
  [52, 54, [[88, -314], [96, -315.5], [103, -315], [107.5, -311], [108, -304.5]]],
];

function catmull(p: [number, number][], spacing: number): [number, number][] {
  const out: [number, number][] = [];
  let carry = 0;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
    const len = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const at = (t: number, k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
    let s = carry;
    for (; s < len; s += spacing) out.push([at(s / len, 0), at(s / len, 1)]);
    carry = s - len;
  }
  out.push(p[p.length - 1]);
  return out;
}

function section(g: Ground, line: [number, number][], out: Station[], dist0: number): number {
  let dist = dist0;
  const first = out.length;
  line.forEach((p, i) => {
    const q = line[Math.min(line.length - 1, i + 1)], o = line[Math.max(0, i - 1)];
    const l = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1;
    if (i > 0) dist += Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]);
    const y = g.heightAt(p[0], p[1]);
    out.push({ x: p[0], z: p[1], y, ground: y, dx: (q[0] - o[0]) / l, dz: (q[1] - o[1]) / l, dist, kind: 0, half: 0 });
  });
  // which stations need boards: too steep to walk at the centre or half a metre to either side
  const n = out.length;
  const need: boolean[] = [];
  for (let i = first; i < n; i++) {
    const s = out[i], nx = -s.dz, nz = s.dx;
    let ok = g.steepAt(s.x, s.z) >= 0.77;
    for (const o of [-0.55, 0.55]) ok &&= g.steepAt(s.x + nx * o, s.z + nz * o) >= 0.75;
    need.push(!ok);
  }
  // close short gaps and let every run start and end on ground that can be walked
  for (let i = 0; i < need.length; i++) {
    if (need[i]) continue;
    let a = i; while (a < need.length && !need[a]) a++;
    if (i > 0 && a < need.length && a - i < 5) for (let k = i; k < a; k++) need[k] = true;
    i = a;
  }
  const grown = need.slice();
  for (let i = 0; i < need.length; i++) if (need[i]) for (let k = -2; k <= 2; k++) if (i + k >= 0 && i + k < need.length) grown[i + k] = true;
  for (let i = 0; i < grown.length; i++) {
    if (!grown[i]) continue;
    const s = out[first + i], nx = -s.dz, nz = s.dx;
    const edge = (i === 0 || !grown[i - 1]) || (i === grown.length - 1 || !grown[i + 1]);
    let top = s.ground;
    if (!edge) for (const o of [-HALF_WIDTH, -HALF_WIDTH / 2, HALF_WIDTH / 2, HALF_WIDTH]) top = Math.max(top, g.heightAt(s.x + nx * o, s.z + nz * o));
    s.y = top + (edge ? 0.04 : 0.14);
    s.kind = 1;
  }
  // boards never dip between two higher neighbours by more than a step: fill the hollows so stairs run evenly
  for (let pass = 0; pass < 3; pass++) for (let i = first + 1; i < n - 1; i++) {
    const s = out[i];
    if (s.kind === 1 && out[i - 1].kind === 1 && out[i + 1].kind === 1) s.y = Math.max(s.y, (out[i - 1].y + out[i + 1].y) / 2 - 0.12);
  }
  return dist;
}

/** Highest ground under a bridge head, so the landing sits on the rim and not in it. */
function rim(g: Ground, x: number, z: number): number {
  let top = -Infinity;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) top = Math.max(top, g.heightAt(x + a * 0.7, z + b * 0.7));
  return top;
}

/** Lift boards wherever the ground between two stations would poke through them. */
function clearGround(g: Ground, S: Station[], fixed: Set<number>): void {
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < S.length - 1; i++) {
    const a = S[i], b = S[i + 1];
    if (a.kind !== 1 || b.kind !== 1) continue;
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len;
    let need = 0;
    for (const t of [0.25, 0.5, 0.75]) for (const o of [-0.65, 0, 0.65]) {
      need = Math.max(need, g.heightAt(a.x + (b.x - a.x) * t + nx * o, a.z + (b.z - a.z) * t + nz * o) + 0.08 - (a.y + (b.y - a.y) * t));
    }
    if (need <= 0) continue;
    if (!fixed.has(i)) a.y += need;
    if (!fixed.has(i + 1)) b.y += need;
  }
}

/** The paving begins behind the gate on the beach. */
export const FIRST_STONE = 6;
/** Half the width of the paving with its kerbs: on the broad way through the lowland, and on the mountain. */
const BROAD = 1.12, NARROW = 0.95;
/** Two level places, wider than the way: the forecourt of the gate, and the landing where the paths to the pool and the east coast leave. */
const FORECOURT = 2.35, LANDING = 2.05;
interface Place { from: number; to: number; half: number; y: number }
/** The steepest a flight of stone steps gets, how deep the way is cut into the slope, and the tallest wall that carries it. */
const STEEPEST = 1.05, CUT = 0.6, WALL = 5;

/**
 * Turns the way into a stone path: one even grade through the hollows and over the humps, cut into the slope where it
 * stands in the way (applyTrail does the digging) and carried by a wall where it falls away. Boards are left only where
 * no wall could stand, ladders only where no steps could climb.
 */
function layStone(g: Ground, S: Station[], ladders: LadderPlan[], e: number, w: number, gate: number, fork: number): void {
  const keep = ladders.filter((l) => Math.abs(S[l.head].y - S[l.foot].y) > 10);
  ladders.length = 0; ladders.push(...keep);
  const cuts = keep.map((l) => [Math.min(l.foot, l.head), Math.max(l.foot, l.head)]).sort((a, b) => a[0] - b[0]);
  cuts.push([e, w]); cuts.sort((a, b) => a[0] - b[0]);
  let trailhead = 0;
  while (S[trailhead].dist < 300) trailhead++;
  const mean = (a: number, b: number) => { let y = 0; for (let i = a; i <= b; i++) y += S[i].ground / (b - a + 1); return y; };
  const places: Place[] = [{ from: gate - 8, to: gate + 1, half: FORECOURT, y: mean(gate - 6, gate + 1) + 0.12 }, { from: fork - 3, to: fork + 2, half: LANDING, y: mean(fork - 2, fork + 1) + 0.12 }];
  const halfAt = (i: number) => {
    let h = NARROW + (BROAD - NARROW) * Math.min(1, Math.max(0, (trailhead - i) / 20));
    for (const p of places) { const out = Math.max(p.from - i, i - p.to, 0), t = Math.max(0, 1 - out / 3); h += (p.half - h) * t * t * (3 - 2 * t); }
    return h;
  };
  let from = FIRST_STONE;
  for (const [a, b] of [...cuts, [S.length - 1, S.length - 1]]) {
    if (a > from) grade(from, a, from === FIRST_STONE ? null : S[from].y, S[a].y);
    from = b;
  }

  function grade(a: number, b: number, ya: number | null, yb: number): void {
    const n = b - a + 1, dist = (i: number) => S[a + i].dist, high: number[] = [], low: number[] = [], base: number[] = [];
    for (let i = 0; i < n; i++) {
      const s = S[a + i], h = Math.min(BROAD, halfAt(a + i));      // where the way widens into a place the slope is dug away, however deep
      let hi = -Infinity, mid = 0, m = 0;
      for (const o of [-1, -0.5, 0, 0.5, 1]) for (const t of [-0.4, 0, 0.4]) { const y = g.heightAt(s.x - s.dz * h * o + s.dx * t, s.z + s.dx * h * o + s.dz * t); hi = Math.max(hi, y); if (Math.abs(o) < 0.6) { mid += y; m++; } }
      high.push(hi); base.push(Math.max(mid / m, hi - CUT) + 0.05);
      low.push(Math.min(...[-1, 1].map((k) => g.heightAt(s.x - s.dz * (h + 0.25) * k, s.z + s.dx * (h + 0.25) * k))));
    }
    let t = base.slice();
    const even = (width: number) => { t = t.map((_, i) => { let v = 0, k = 0; for (let j = Math.max(0, i - 9); j <= Math.min(n - 1, i + 9); j++) { const q = Math.exp(-(((dist(j) - dist(i)) / width) ** 2) / 2); v += t[j] * q; k += q; } return v / k; }); };
    const level = () => { for (const p of places) for (let i = Math.max(0, p.from - a); i <= Math.min(n - 1, p.to - a); i++) t[i] = p.y; };
    const bound = () => {
      for (let i = 0; i < n; i++) t[i] = Math.max(t[i], high[i] - CUT);
      level();
      if (ya !== null) t[0] = ya;
      t[n - 1] = yb;
      for (let i = 1; i < n; i++) t[i] = Math.max(t[i], t[i - 1] - STEEPEST * (dist(i) - dist(i - 1)));
      for (let i = n - 2; i >= 0; i--) t[i] = Math.max(t[i], t[i + 1] - STEEPEST * (dist(i + 1) - dist(i)));
      if (ya !== null) t[0] = ya;
      t[n - 1] = yb;
    };
    even(2.4); bound(); even(1.2); bound(); even(0.8); bound();
    // boards where a wall would have to be taller than a wall can be; never a short piece of one between two of the other
    const wood = t.map((y, i) => y - low[i] > WALL);
    const close = (what: boolean, len: number) => { for (let i = 0; i < n; i++) { if (wood[i] === what) continue; let k = i; while (k + 1 < n && wood[k + 1] !== what) k++; if (i > 0 && k < n - 1 && k - i + 1 < len) for (let q = i; q <= k; q++) wood[q] = what; i = k; } };
    close(true, 5); close(false, 4);
    if (b === e) { let k = n - 1; while (k > 0 && !wood[k - 1] && n - k < 8) k--; if (wood[k - 1]) for (; k < n; k++) wood[k] = true; }      // boards right up to the bridge, not a scrap of paving
    for (let i = 0; i < n; i++) {
      const s = S[a + i];
      if (a + i === e || a + i === w) { s.kind = 1; continue; }      // the bridge heads stay as they are
      s.y = t[i]; s.kind = wood[i] ? 1 : 0; s.half = wood[i] ? 0 : halfAt(a + i);
    }
  }
}

export function planRoute(g: Ground, main: number[][], summit: number[][]): RoutePlan {
  const pts: [number, number][] = [];
  for (const p of main) pts.push([p[0], p[2]]);
  for (let i = 1; i < SUMMIT_PTS; i++) {
    const d = DETOURS.find((q) => i >= q[0] && i <= q[1]);
    if (!d) pts.push([summit[i][0], summit[i][2]]);
    else if (i === d[0]) pts.push(...d[2]);
  }
  for (const p of APPROACH) pts.push(p);
  pts.push(BRIDGE_EAST);
  const stations: Station[] = [];
  let dist = section(g, catmull(pts, STEP_LEN), stations, 0);

  // rope bridge: straight between the two heads, sagging in the middle
  const e = stations.length - 1;
  const span = Math.hypot(BRIDGE_WEST[0] - BRIDGE_EAST[0], BRIDGE_WEST[1] - BRIDGE_EAST[1]);
  const ye = Math.max(stations[e].y, rim(g, BRIDGE_EAST[0], BRIDGE_EAST[1]) + 0.12);
  const yw = rim(g, BRIDGE_WEST[0], BRIDGE_WEST[1]) + 0.12;
  stations[e].y = ye; stations[e].kind = 1;
  const nb = Math.round(span / STEP_LEN);
  const bx = (BRIDGE_WEST[0] - BRIDGE_EAST[0]) / span, bz = (BRIDGE_WEST[1] - BRIDGE_EAST[1]) / span;
  for (let i = 1; i <= nb; i++) {
    const t = i / nb, x = BRIDGE_EAST[0] + (BRIDGE_WEST[0] - BRIDGE_EAST[0]) * t, z = BRIDGE_EAST[1] + (BRIDGE_WEST[1] - BRIDGE_EAST[1]) * t;
    stations.push({ x, z, y: ye + (yw - ye) * t - BRIDGE_SAG * 4 * t * (1 - t), ground: g.heightAt(x, z), dx: bx, dz: bz, dist: dist + span * t, kind: i < nb ? 3 : 1, half: 0 });
  }
  dist += span;
  const w = stations.length - 1;

  const ridge = catmull([BRIDGE_WEST, ...RIDGE], STEP_LEN).slice(1);
  dist += Math.hypot(ridge[0][0] - BRIDGE_WEST[0], ridge[0][1] - BRIDGE_WEST[1]);
  dist = section(g, ridge, stations, dist);
  // the whole ridge is on boards, starting level with the bridge head
  for (let i = w + 1; i < stations.length - 2; i++) if (stations[i].kind === 0) { stations[i].kind = 1; stations[i].y = stations[i].ground + 0.14; }
  stations[w + 1].y = Math.max(stations[w + 1].y, yw - 0.1);
  clearGround(g, stations, new Set([e, w]));

  // ladders: where the boards would have to rise or fall faster than stairs can
  const ladders: LadderPlan[] = [];
  const MAX = 1.8;
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i], b = stations[i + 1];
    if (a.kind !== 1 || b.kind !== 1) continue;
    const run = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    if (Math.abs(b.y - a.y) / run <= MAX) continue;
    const up = b.y > a.y;
    let k = i + 1;
    while (k < stations.length - 1 && stations[k + 1].kind === 1) {
      const c = stations[k], d = stations[k + 1], r2 = Math.hypot(d.x - c.x, d.z - c.z) || 1;
      const steepOn = (d.y - c.y) / r2 * (up ? 1 : -1) > MAX * 0.8;
      if (!steepOn) break;
      k++;
    }
    if (Math.abs(stations[k].y - a.y) >= 3) {
      ladders.push(up ? { foot: i, head: k } : { foot: k, head: i });
      for (let q = i + 1; q < k; q++) stations[q].kind = 2;
    }
    i = k - 1;
  }

  const near = (x: number, z: number) => stations.reduce((b, s, i) => (Math.hypot(s.x - x, s.z - z) < Math.hypot(stations[b].x - x, stations[b].z - z) ? i : b), 0);
  const gate = near(summit[0][0], summit[0][2]) - 3, fork = near(FORK[0], FORK[1]);
  layStone(g, stations, ladders, e, w, gate, fork);

  const runs: [number, number][] = [];
  for (let i = 0; i < stations.length; i++) {
    if (stations[i].kind !== 1 && stations[i].kind !== 3) continue;
    let k = i;
    while (k + 1 < stations.length && (stations[k + 1].kind === 1 || stations[k + 1].kind === 3)) k++;
    if (k > i) runs.push([i, k]);
    i = k;
  }
  return { stations, runs, ladders, bridge: [e, w], gate, fork, length: dist };
}
