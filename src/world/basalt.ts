import type { GameAssets } from '../core/Assets';
import { hash, noise } from './West';

/**
 * 石柱海岸, the shore below the windy cliffs: lava that once cooled into six-sided columns. A wall of them stands in the
 * hillside like the pipes of an organ; in front of it their broken tops go out into the sea as a pavement of steps, with
 * tide pools where columns are missing, a few stacks standing in the surf, and one hole that the sea blows through.
 *
 * This file is the plan: where each column stands and how high it is. `applyBasalt` cuts the hillside for it before the
 * world is made from the heights; BasaltCoast.ts draws it and makes it solid.
 *
 * `u` counts metres from the wall towards the sea, `w` metres across (towards the south).
 */
export interface Column { x: number; z: number; /** height of its top */ y: number; /** outline, counter-clockwise from above, and for each edge the column beyond it (-1: none) */ ring: [number, number][]; beside: number[]; /** in the pool of this number, -1: none */ pool: number; /** 0..1, its own */ r: number; wall: boolean; /** standing alone in the sea */ stack: boolean }
export interface TidePool { x: number; z: number; r: number; level: number; depth: number; cells: number[] }

/** From one column to the next. */
const PITCH = 0.8, ROW = PITCH * Math.sqrt(3) / 2;
const MIDDLE = -245;
/** What the plan covers. */
const AREA = { minX: -612, maxX: -500, minZ: -292, maxZ: -200 };

const smooth = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** A line through [x, y] points. */
const along = (p: readonly (readonly [number, number])[], v: number): number => { let i = 0; while (i < p.length - 2 && v > p[i + 1][0]) i++; return mix(p[i][1], p[i + 1][1], Math.min(1, Math.max(0, (v - p[i][0]) / (p[i + 1][0] - p[i][0])))); };

/** The foot of the wall: a shallow bay in the hillside whose arms reach towards the sea. */
const wallX = (z: number): number => -513 - 0.0062 * (z - MIDDLE) ** 2 + (noise(z, 3, 7, 61) - 0.5) * 2.6;
const axis = (u: number): number => MIDDLE - 0.14 * u;
export const spot = (u: number, w: number): { x: number; z: number } => { const z = axis(u) + w; return { x: -513 - u, z }; };

/** How far the pavement reaches to each side, and how high it lies, on the way out. */
const WIDE = [[0, 34], [20, 26], [42, 18], [62, 11], [78, 5], [84, 1]] as const;
const HIGH = [[0, 2.35], [12, 2.05], [26, 1.55], [44, 1.2], [60, 1.15], [70, 0.7], [78, -0.4], [84, -1.8]] as const;
/** Heaps of columns that stayed taller: u, w, radius, height. */
const KNOLLS = [[12, 15, 5, 1.5], [17, -12, 4.5, 1.1], [35, 13, 4, 0.9], [41, -11, 3.6, 1.2], [53, 5.5, 3.4, 1.0], [27, -1, 3, 0.5], [7, -3, 4, 0.7]] as const;
/** Stacks: u, w, radius, height. The first is the one beside the blowhole. */
export const STACKS = [[65, 3.4, 2.1, 6.4], [89, 5, 2.7, 5.4], [92, -8, 1.9, 3.1], [76, -13, 2.3, 4.3], [60, 18, 1.8, 2.6]] as const;
/** Pools: u, w, radius, depth. */
const POOLS = [[23, -8, 2.7, 0.62], [31, 6, 3.3, 0.75], [38.5, -3.5, 2.3, 0.55], [46, 7.5, 2.5, 0.6], [50, -6, 2.9, 0.7], [28, -17, 3.6, 0.95]] as const;
/** The blowhole, and the seat of stone from which one watches it. */
const HOLE = [62, -1] as const, SEAT = [55.5, -1.6] as const;

export const columns: Column[] = [];
export const tidePools: TidePool[] = [];
export const blowhole = { x: 0, z: 0, y: 0, column: -1 };
export const stoneSeat = { x: 0, z: 0, y: 0, yaw: -Math.PI / 2 };
/** Lattice row and place to the number of the column. */
const index = new Map<number, number>();
const key = (i: number, j: number): number => (j + 100) * 4096 + i + 100;

function site(i: number, j: number): [number, number] {
  const a = hash(i, j, 71) - 0.5, b = hash(i, j, 72) - 0.5;
  return [AREA.minX + (i + (j & 1) * 0.5 + a * 0.42) * PITCH, AREA.minZ + (j + b * 0.42) * ROW];
}

/** The column over a point, -1 where there is none. */
export function columnAt(x: number, z: number): number {
  if (x < AREA.minX || x > AREA.maxX || z < AREA.minZ || z > AREA.maxZ) return -1;
  const j0 = Math.round((z - AREA.minZ) / ROW);
  let best = -1, d = 9;
  for (let j = j0 - 1; j <= j0 + 1; j++) {
    const i0 = Math.round((x - AREA.minX) / PITCH - (j & 1) * 0.5);
    for (let i = i0 - 1; i <= i0 + 1; i++) { const [sx, sz] = site(i, j), q = (sx - x) ** 2 + (sz - z) ** 2; if (q < d) { d = q; best = index.get(key(i, j)) ?? -1; } }
  }
  return best;
}

/** Height of the pavement under a point, -Infinity off it. */
export const basaltAt = (x: number, z: number): number => { const c = columnAt(x, z); return c < 0 ? -Infinity : columns[c].y; };

const poolShape = (k: number, x: number, z: number): number => {
  const [u, w, r] = POOLS[k], p = spot(u, w), dx = x - p.x, dz = z - p.z, a = Math.atan2(dz, dx);
  return Math.hypot(dx, dz * 1.18) / (r * (1 + 0.2 * Math.sin(a * 2 + k * 1.7) + 0.13 * Math.sin(a * 3 + k * 2.9)));
};
/** Half the width at `u`, with coves and points. */
const wide = (u: number, x: number, z: number): number => Math.max(36 * smooth(17, 4, u), along(WIDE, u) + (noise(x, z, 11, 67) - 0.5) * 11 * smooth(2, 20, u) * smooth(86, 70, u) + (noise(x, z, 4, 68) - 0.5) * 3);
/** The even height of the pavement, before each column goes its own way. */
function lie(u: number, w: number, x: number, z: number): number {
  let y = along(HIGH, u) + (noise(x, z, 6.5, 63) - 0.5) * 0.75 + (noise(x, z, 2.6, 64) - 0.5) * 0.35;
  for (const [ku, kw, r, h] of KNOLLS) y += h * (1 - smooth(r * 0.3, r, Math.hypot(u - ku, w - kw)));
  return y;
}

/** The way down from the lookout to the top of the columns' own staircase. */
const WAY_DOWN: [number, number][] = [[-414, -227], [-418.5, -233.5], [-427, -238], [-438, -237], [-448, -231], [-459, -227.5], [-470, -231.5], [-481, -235], [-491, -231], [-500, -222.5], [-507, -214.5], [-511, -212.5], [-514, -213.4]];

/** The way on from the end of the path: a stair of columns down to the pavement, no step higher than a knee. [x, z, height] */
const STAIR: [number, number, number][] = [[-514, -213.4, 12.55], [-518, -212.8, 11.2], [-522.3, -214.5, 9.55], [-523, -219, 7.8], [-521.5, -224, 6], [-520, -229, 4.25], [-520.5, -234, 2.6], [-522, -237.5, 2.05]];
/** Even ways over the pavement from the foot of the stair to the two paths along the coast (coast/ground.ts), so that nobody has to jump: south and north. */
const OVER: [number, number, number][][] = [
  [[-522, -237.5, 2.05], [-526.5, -234.5, 2.0], [-532, -229.5, 1.95], [-537.5, -223.5, 1.95], [-541.5, -217, 2.1]],
  [[-522, -237.5, 2.05], [-521.5, -245, 2.1], [-521, -254, 2.1], [-521.8, -263, 2.0], [-524.5, -271, 1.8], [-528, -277.5, 1.55], [-524.5, -280.6, 1.5], [-520.5, -283.8, 1.45]],
];
/** The nearest point of them: how far away, and how high the way is there. */
function stair(x: number, z: number): { off: number; y: number } {
  let off = Infinity, y = 0;
  for (const line of [STAIR, ...OVER]) for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az, ay] = line[i], [bx, bz, by] = line[i + 1], dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < off) { off = d; y = mix(ay, by, t); }
  }
  return { off, y };
}

export function applyBasalt(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height, old = h.slice();
  const ground = (x: number, z: number): number => {
    const fx = (x + half) / cell, fz = (z + half) / cell, i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, k = j * n + i;
    return mix(mix(old[k], old[k + 1], a), mix(old[k + n], old[k + n + 1], a), b);
  };
  columns.length = tidePools.length = 0; index.clear();
  const levels = POOLS.map(([u, w]) => { const p = spot(u, w); return along(HIGH, u) + (noise(p.x, p.z, 6.5, 63) - 0.5) * 0.4 - 0.12; });
  POOLS.forEach(([u, w, r, depth], k) => tidePools.push({ ...spot(u, w), r, level: levels[k], depth, cells: [] }));

  /** How high the column at (x, z) is, and what it belongs to. Null: there is none. */
  const plan = (x: number, z: number, i: number, j: number): { y: number; pool: number; wall: boolean; stack?: true } | null => {
    const u = wallX(z) - x, w = z - axis(-513 - x), g = ground(x, z), r = hash(i, j, 73), q = hash(i, j, 74);
    let y = -Infinity;
    for (const [su, sw, R, H] of STACKS) { const p = spot(su, sw), d = Math.hypot(x - p.x, z - p.z) * (0.9 + 0.2 * q); if (d < R) y = Math.max(y, H - (su === STACKS[0][0] ? (d < R * 0.62 ? r * 0.22 : 0.8 + r * H * 0.5) : (d / R) ** 2 * H * 0.34 + r * 0.5 + (d > R * 0.72 ? r * H * 0.45 : 0))); }
    if (y > -Infinity) return { y, pool: -1, wall: false, stack: true };
    const way = stair(x, z);
    if (way.off < 1.6) return { y: way.y + (r - 0.5) * 0.12, pool: -1, wall: false };
    // round the ones out in the water stand the stumps of what the sea has broken off
    for (const [su, sw, R] of STACKS.slice(1)) { const p = spot(su, sw), d = Math.hypot(x - p.x, z - p.z) - R * (0.95 + 0.2 * q); if (d < 1.5) return { y: 0.75 - d * 0.95 + (r - 0.5) * 0.9, pool: -1, wall: false, stack: true }; }
    const side = z - MIDDLE;
    if (u < 0) {        // in the hillside: the wall itself, five columns deep
      if (u < -4.6 + r * 1.2 || side < -34 || side > 36 + r) return null;
      const broken = u > -1.7 ? smooth(0.42, 0.72, noise(z, 9, 5, 66)) * (0.25 + 0.75 * q) * (u > -0.85 ? 1 : 0.45) : 0, floor = 2.2;
      return { y: g + 0.22 + (r - 0.5) * 0.45 - Math.max(0, u + 1.2) * 0.5 - broken * Math.max(0, g - floor) * 0.7, pool: -1, wall: true };
    }
    const W = wide(u, x, z), climb = u < 14 ? Math.max(smooth(-22, -34, side), Math.min(1, Math.max(0, (side - 13) / 20))) : 0, edge = smooth(W, W - 6, Math.abs(w));
    if (edge < 0.03 || u > 84) return null;
    for (let k = 0; k < POOLS.length; k++) {
      const s = poolShape(k, x, z), L = levels[k];
      if (s < 1) return { y: L - POOLS[k][3] * (0.3 + 0.7 * smooth(0.95, 0.35, s)) * (0.85 + 0.3 * r), pool: k, wall: false };
      if (s < 1.42) return { y: L + 0.05 + 0.13 * q * q + (s > 1.2 ? r * 0.12 : 0), pool: -1, wall: false };
    }
    y = lie(u, w, x, z) + (Math.round(r * 4) / 4 - 0.5) * 0.3 + (q > 0.95 ? 0.35 : q < 0.05 ? -0.22 : 0);
    // at both ends of the wall the columns climb its whole height like a staircase
    if (climb > 0) y = Math.max(y, Math.min(g + 0.15, mix(2.2, g + 0.2, climb)) + (r - 0.5) * 0.22);
    // cut into the slope they step up to the grass at its rim; out at sea they go down into the water
    if (u < 24) y = Math.max(y, Math.min(g + 0.12, g + 0.12 - 0.85 * (W - Math.abs(w))) + (r - 0.5) * 0.3);
    return { y: y - (1 - edge) * 1.9 * smooth(22, 34, u), pool: -1, wall: false };
  };

  const list: { i: number; j: number }[] = [], I = Math.ceil((AREA.maxX - AREA.minX) / PITCH), J = Math.ceil((AREA.maxZ - AREA.minZ) / ROW);
  for (let j = 0; j <= J; j++) for (let i = 0; i <= I; i++) {
    const [x, z] = site(i, j), p = plan(x, z, i, j);
    if (!p) continue;
    // sand lies over whatever is lower than the beach at the rim
    const u = wallX(z) - x, W = wide(u, x, z), rim = p.wall ? 1 : smooth(W, W - 6, Math.abs(z - axis(-513 - x)));
    if (!p.wall && u > 24 && rim < 0.6 && p.y < ground(x, z) - 0.12) continue;
    index.set(key(i, j), columns.length);
    if (p.pool >= 0) tidePools[p.pool].cells.push(columns.length);
    list.push({ i, j });
    columns.push({ x, z, y: p.y, ring: [], beside: [], pool: p.pool, r: hash(i, j, 75), wall: p.wall, stack: !!p.stack });
  }

  // the outline of each: what lies nearer to it than to any other
  list.forEach(({ i, j }, me) => {
    const c = columns[me];
    let ring: [number, number, number][] = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]];        // x, z, number of the neighbour beyond the edge that starts here
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      if (!di && !dj) continue;
      const [sx, sz] = site(i + di, j + dj), dx = sx - c.x, dz = sz - c.z, m = (dx * dx + dz * dz) / 2, id = index.get(key(i + di, j + dj)) ?? -1;
      const out: [number, number, number][] = [];
      for (let k = 0; k < ring.length; k++) {
        const a = ring[k], b = ring[(k + 1) % ring.length], da = m - a[0] * dx - a[1] * dz, db = m - b[0] * dx - b[1] * dz;
        if (da >= 0) out.push(a);
        if ((da >= 0) !== (db >= 0)) { const t = da / (da - db), p: [number, number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, da >= 0 ? id : a[2]]; out.push(p); }
      }
      ring = out;
    }
    c.ring = ring.map(([x, z]) => [x, z]); c.beside = ring.map((p) => p[2]);
  });

  const near = (u: number, w: number): number => { const p = spot(u, w); return columnAt(p.x, p.z); };
  const hole = near(...HOLE);
  if (hole >= 0) {
    const c = columns[hole], around = c.beside.filter((k) => k >= 0), rim = 1.42;
    for (const k of around) columns[k].y = rim + 0.1 * columns[k].r;
    for (const k of new Set(around.flatMap((q) => columns[q].beside))) if (k >= 0 && k !== hole && !around.includes(k)) columns[k].y = Math.min(columns[k].y, rim - 0.12 - 0.15 * columns[k].r);
    c.y = -2.6;
    Object.assign(blowhole, { x: c.x, z: c.z, y: rim, column: hole });
  }
  const seat = near(...SEAT);
  if (seat >= 0) {
    const c = columns[seat], base = 1.2;
    c.y = base + 0.47;
    for (const k of c.beside) if (k >= 0) { const q = columns[k], ahead = (c.x - q.x) / PITCH; q.y = ahead > 0.35 ? base : ahead < -0.35 ? base + 1.15 + 0.2 * q.r : base + 0.72; }
    for (const k of new Set(c.beside.filter((q) => q >= 0 && columns[q].x < c.x).flatMap((q) => columns[q].beside))) if (k >= 0 && k !== seat && !c.beside.includes(k)) columns[k].y = Math.min(columns[k].y, base + 0.1);
    Object.assign(stoneSeat, { x: c.x, z: c.z, y: c.y });
  }

  // ---- the ground under it all lies a little lower than the lowest column near by, so that it never shows and boats run aground on it
  const wet = assets.waterline ?? new Map<number, number>(), m = assets.mapSize, sp = assets.splat, px = size / m;
  for (let b = Math.floor((AREA.minZ + half) / cell); b <= (AREA.maxZ + half) / cell; b++) for (let a = Math.floor((AREA.minX + half) / cell); a <= (AREA.maxX + half) / cell; a++) {
    const x = a * cell - half, z = b * cell - half, k = b * n + a;
    let low = Infinity, close = Infinity, sum = 0, count = 0, all = 0, wall = false, stack = false;
    for (let dz = -1.6; dz <= 1.61; dz += 0.4) for (let dx = -1.6; dx <= 1.61; dx += 0.4) {
      if (dx * dx + dz * dz > 2.7) continue;
      all++;
      const c = columnAt(x + dx, z + dz);
      if (c < 0) continue;
      low = Math.min(low, columns[c].y); wall ||= columns[c].wall; stack ||= columns[c].stack;
      if (dx * dx + dz * dz < 0.8) close = Math.min(close, columns[c].y);
      if (dx * dx + dz * dz < 0.7) { sum += columns[c].y; count++; }
    }
    if (!count) continue;
    const full = low < Infinity && all > 0 && columnAt(x - 1.5, z) >= 0 && columnAt(x + 1.5, z) >= 0 && columnAt(x, z - 1.5) >= 0 && columnAt(x, z + 1.5) >= 0;
    if (stack) { h[k] = Math.min(h[k], low - 0.35); wet.set(k, Math.min(0.5, sum / count)); continue; }
    // (at the rim it comes right up to them: no ditch between the grass and the first column)
    if (full && (!wall || low - 0.35 < h[k])) h[k] = low - 0.35;
    else if (!full) h[k] = Math.min(h[k], close - 0.12);
    wet.set(k, Math.max(h[k], sum / count));
  }
  assets.waterline = wet;
  assets.meta.paths.push({ id: 'shore', pts: WAY_DOWN.map(([x, z]) => [x, ground(x, z), z]) });
  for (let b = Math.floor((AREA.minZ + half) / px); b <= (AREA.maxZ + half) / px; b++) for (let a = Math.floor((AREA.minX + half) / px); a <= (AREA.maxX + half) / px; a++) {
    const x = (a + 0.5) * px - half, z = (b + 0.5) * px - half, o = (b * m + a) * 4;
    if (columnAt(x, z) < 0) continue;
    sp[o] = 0; sp[o + 1] = 40; sp[o + 2] = 255;
  }
}
