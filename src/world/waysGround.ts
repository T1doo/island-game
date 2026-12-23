import type { GameAssets } from '../core/Assets';
import { BALCONY, COAST, DECK, DIAL, local } from './coast/plan';
import { JETTY } from './Lake';
import type { Station } from './routePlan';
import { digBed, drawIn, groundOf, trailPlan } from './trailGround';

/**
 * All paths but the way to the summit, the one along the river included, laid out for building: field-stone paving with steps where they climb, boards round
 * the lake and over the sand of the beaches. Planned on the loaded ground after `applyWest` and `applyTrail`, which is then cut for them
 * (`applyWays`); ForestWays.ts builds what is planned here.
 */

/** Everything of a way beyond this line belongs to the path it leaves: a point on the edge, and the direction away from it. */
export interface Joint { x: number; z: number; nx: number; nz: number }
export interface Way { id: string; kind: 'stone' | 'wood'; stations: Station[]; joints: Joint[]; /** first and last station of every stretch of boards */ boards: [number, number][]; /** middle of the place where the way meets the path it leaves */ mouths: { x: number; z: number; r: number }[] }

type P2 = [number, number];

/** Half the width with its edging; paths that are not listed here are left as they are. */
const WAYS: Record<string, { kind: Way['kind']; half: number }> = {
  cliffs: { kind: 'stone', half: 1.08 }, shore: { kind: 'stone', half: 0.98 }, forest: { kind: 'stone', half: 0.94 }, lake: { kind: 'stone', half: 0.94 }, lakeside: { kind: 'wood', half: 0.86 },
  pier: { kind: 'stone', half: 1.08 }, lagoon: { kind: 'stone', half: 1.08 }, east: { kind: 'stone', half: 1.08 }, pool: { kind: 'stone', half: 0.94 },
  springs: { kind: 'stone', half: 0.94 }, seaFall: { kind: 'stone', half: 0.94 }, seaFallTop: { kind: 'stone', half: 0.94 }, cableTop: { kind: 'stone', half: 0.94 }, cableLow: { kind: 'stone', half: 0.94 }, flowers: { kind: 'stone', half: 0.94 },
  coastWest: { kind: 'stone', half: 0.98 }, coastNorth: { kind: 'stone', half: 0.98 },
  river: { kind: 'stone', half: 0.94 },        // last: it leaves `east` and ends on `pier`
};
/** Paths that end on the sand: from `from` on they are boards laid on it, along `line` to the deck they lead to (at the height `y`). */
const BEACH: Record<string, { from: P2; line: P2[]; y: number | null; /** ends on another path, not at a deck */ meets?: boolean }> = {
  pier: { from: [221.5, 255.6], line: [[234, 265.3], [244.5, 273.6], [250.4, 281.5], [252, 289], [252, 296.9]], y: 1.55 },
  lagoon: { from: [-281, 218.4], line: [[-298, 224.6], [-311, 228.4], [-322, 229.2], [-329.5, 228.4], [-333.3, 230.2], [-334, 233.75]], y: 0.62 },
  east: { from: [498.5, 68.2], line: [[504.5, 68.9], [510.5, 69.4]], y: null },
  river: { from: [306, 288.6], line: [[299, 285.2], [290, 281.4], [281, 279.2], [271, 278.1], [262, 277.8], [254.5, 278.3], [249, 279.6]], y: null, meets: true },
};
/**
 * How two of them leave the landing at the fork (LANDING in routePlan.ts): side by side with room between, straight out over
 * its edge, and up between the rocks. The first `deep` metres are cut further into the hump than a path usually is.
 */
const START: Record<string, { line: P2[]; deep: number }> = {
  east: { line: [[-30.85, -11.3], [-28.5, -10.6], [-25.6, -10.1], [-22.4, -9.8]], deep: 17 },
  pool: { line: [[-29.85, -14.5], [-27.4, -13.9], [-24.6, -15.2], [-21, -17]], deep: 17 },
};
/** Where a path that is built elsewhere leaves one of these: the edging stays open round (x, z), `r` metres to each side. */
export const BRANCHES: { x: number; z: number; r: number }[] = [{ x: 493.4, z: 67.6, r: 1.6 }, { x: 412.7, z: -153.4, r: 1.1 },      // to the station at 长浪滩, and to the mangroves
  { x: DECK.x + 6.9, z: DECK.z, r: 1.05 }, { x: DIAL.x + 3.1, z: DIAL.z - 1.8, r: 2.1 }, ...[-2, 0, 2].map((a) => ({ ...local(BALCONY, a, 0), r: 1.5 }))];      // to the places along the coast
/** Carries on where `cliffs` ends. */
const GOES_ON = ['cliffTop'];
/**
 * Bridges that carry a way, in the direction it runs: the plank bridge over the brook (`brook_bridge` in forest_lake.py) and
 * the covered bridge over the river (`riverBridge` in scenery_sights.py).
 */
const BRIDGES: Record<string, { from: [number, number, number]; to: [number, number, number] }> = {
  lake: { from: [-212.8, -96.66, 30.85], to: [-212.8, -101.34, 31.6] },
  east: { from: [91.8, 19.2, 28], to: [112.2, 4.4, 29] },
  seaFall: { from: [351.95, -206, 4.02], to: [351.9, -208.9, 3.98] },      // two slabs over the brook of the hot springs (SeaFall.ts)
};
/** How far the way is cut into the ground, the steepest a flight gets, and how far a boardwalk stands over the ground, in the forest and on the sand. */
const CUT = 0.3, STEEPEST = 0.8, OVER = 0.24, LAID = 0.1;
/** Width of the edging stones of a paved path (KERB in Paving.ts): where another one leaves, they are left out. */
const EDGE = 0.18;

/** A boardwalk begins and ends with so many metres of stone. */
const APRON = 3;

const STEEP = 0.26;
/** Where the boards begin and end: past the aprons, and past the flights of steps next to them. */
function boards(S: readonly Station[]): [number, number] {
  let a = APRON, b = S.length - 1 - APRON;
  const steep = (i: number) => Math.abs(S[i + 1].y - S[i].y) / (S[i + 1].dist - S[i].dist || 1) > STEEP;
  for (let i = a; i < a + 16; i++) if (steep(i)) a = i + 2;
  for (let i = b; i > b - 16; i--) if (steep(i - 1)) b = i - 2;
  return [a, b];
}

let ways: Way[] = [];
/** The steps from the lake walk (z0, y0) down to the jetty (z1, y1), straight along z. */
export interface Landing { x: number; z0: number; y0: number; z1: number; y1: number; half: number }
let landing: Landing | null = null;
export const lakeLanding = (): Landing | null => landing;
export const forestWays = (): readonly Way[] => ways;

/** A smooth line through the points, one point every metre. */
export function fine(p: P2[]): P2[] {
  const dense: P2[] = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
    const at = (t: number, k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
    for (let q = 0; q < 20; q++) dense.push([at(q / 20, 0), at(q / 20, 1)]);
  }
  dense.push(p[p.length - 1]);
  let total = 0;
  for (let i = 1; i < dense.length; i++) total += Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]);
  const n = Math.max(2, Math.round(total)), out: P2[] = [dense[0]];
  let walked = 0;
  for (let i = 1; i < dense.length && out.length < n; i++) {
    const l = Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]);
    while (out.length < n && out.length * total / n <= walked + l) { const t = (out.length * total / n - walked) / (l || 1); out.push([dense[i - 1][0] + (dense[i][0] - dense[i - 1][0]) * t, dense[i - 1][1] + (dense[i][1] - dense[i - 1][1]) * t]); }
    walked += l;
  }
  out.push(dense[dense.length - 1]);
  return out;
}

interface Meeting { x: number; z: number; y: number; dx: number; dz: number; half: number; d: number; kerb: boolean }
/** The nearest point in the middle of what is planned already. `kerb`: it goes on to the very edge (no edging to leave out). */
function meet(x: number, z: number): Meeting | null {
  let best: Meeting | null = null;
  const look = (S: readonly Station[], kerb: (i: number) => boolean) => {
    for (let i = 0; i + 1 < S.length; i++) {
      const a = S[i], b = S[i + 1];
      if (!a.half || !b.half) continue;
      const vx = b.x - a.x, vz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz || 1))), px = a.x + vx * t, pz = a.z + vz * t, d = Math.hypot(px - x, pz - z);
      if (!best || d < best.d) best = { x: px, z: pz, y: a.y + (b.y - a.y) * t, dx: a.dx, dz: a.dz, half: a.half, d, kerb: kerb(i) };
    }
  };
  look(trailPlan().stations, () => true);
  for (const w of ways) look(w.stations, (i) => w.boards.some(([a, b]) => i >= a && i < b));
  return best;
}

export function applyWays(assets: GameAssets): void {
  ways = [];
  const paths = assets.meta.paths, line = (id: string): P2[] | null => { const p = paths.find((q) => q.id === id); return p ? p.pts.map((q): P2 => [q[0], q[2]]) : null; };
  for (const [id, o] of Object.entries(WAYS)) {
    let pts = line(id);
    if (!pts) continue;
    if (id === 'cliffs') for (const more of GOES_ON) { const on = line(more); if (on) pts = [...pts, ...on.slice(Math.hypot(on[0][0] - pts[pts.length - 1][0], on[0][1] - pts[pts.length - 1][1]) < 2 ? 1 : 0)]; }
    if (id === 'cliffs') { const m = meet(pts[0][0], pts[0][1]); if (m && m.d > 4 && m.d < 30) pts = [[m.x, m.z], [m.x + (pts[0][0] - m.x) * 0.5, m.z + (pts[0][1] - m.z) * 0.5 - 0.6], ...pts]; }      // across the clearing to the trail
    const over = BRIDGES[id], beach = BEACH[id], start = START[id];
    if (start) { const [x, z] = start.line[start.line.length - 1], [fx, fz] = start.line[0]; pts = [...start.line, ...pts.filter((p) => Math.hypot(p[0] - fx, p[1] - fz) > Math.hypot(x - fx, z - fz) + 1.5)]; }
    if (beach) {
      const cut = pts.reduce((k, p, i) => Math.hypot(p[0] - beach.from[0], p[1] - beach.from[1]) < Math.hypot(pts![k][0] - beach.from[0], pts![k][1] - beach.from[1]) ? i : k, 0);
      pts = [...pts.slice(0, cut), beach.from, ...beach.line];
    }
    if (over) {
      const [ax, az] = over.from, [bx, bz] = over.to, l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l;
      const near = (p: P2) => { const t = Math.min(l, Math.max(0, (p[0] - ax) * ux + (p[1] - az) * uz)); return Math.hypot(ax + ux * t - p[0], az + uz * t - p[1]) < 2.6; };
      const first = pts.findIndex(near), rest = pts.filter((p) => !near(p));
      rest.splice(first, 0, [ax - ux * 1.4, az - uz * 1.4], [ax, az], [bx, bz], [bx + ux * 1.4, bz + uz * 1.4]);
      pts = rest;
    }
    // both ends run on to the middle of the path they belong to, square to it as far as that goes
    const joints: Joint[] = [], mouths: Way['mouths'] = [], ends: (Meeting | null)[] = [];
    for (const end of [0, 1]) {
      const p = end ? pts[pts.length - 1] : pts[0], q = end ? pts[pts.length - 2] : pts[1], m = meet(p[0], p[1]);
      if (!m || m.d > 4 || (end && beach && !beach.meets)) { ends.push(null); continue; }
      const side = Math.sign((q[0] - m.x) * -m.dz + (q[1] - m.z) * m.dx) || 1, nx = -m.dz * side, nz = m.dx * side, off = m.half - (m.kerb ? -0.012 : EDGE - 0.012);
      joints.push({ x: m.x + nx * off, z: m.z + nz * off, nx, nz });
      mouths.push({ x: m.x + nx * m.half, z: m.z + nz * m.half, r: o.half / Math.max(0.45, Math.abs((q[0] - m.x) * nx + (q[1] - m.z) * nz) / (Math.hypot(q[0] - m.x, q[1] - m.z) || 1)) });
      ends.push(m);
      const middle: P2 = [m.x, m.z];
      // points on the other path, or past it, are not needed
      const on = (v: P2) => (v[0] - m.x) * nx + (v[1] - m.z) * nz < m.half + 0.2;
      while (pts.length > 2 && on(end ? pts[pts.length - 1] : pts[0])) if (end) pts.pop(); else pts.shift();
      if (end) pts.push(middle); else pts.unshift(middle);
    }
    const flat = fine(pts), at = groundOf(assets);
    let dist = 0;
    const S: Station[] = flat.map((p, i) => {
      const a = flat[Math.max(0, i - 1)], b = flat[Math.min(flat.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      if (i) dist += Math.hypot(p[0] - flat[i - 1][0], p[1] - flat[i - 1][1]);
      return { x: p[0], z: p[1], y: 0, ground: at(p[0], p[1]), dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l, dist, kind: 0, half: o.half };
    });
    // where the bridge carries it there is nothing to build
    const pieces: [number, number, number | null, number | null][] = [], last = ends[1]?.y ?? beach?.y ?? null;
    if (over) {
      const { from, to } = over, l = Math.hypot(to[0] - from[0], to[1] - from[1]), near = (p: readonly number[]) => S.reduce((k, s, i) => Math.hypot(s.x - p[0], s.z - p[1]) < Math.hypot(S[k].x - p[0], S[k].z - p[1]) ? i : k, 0), a = near(from), b = near(to);
      for (const [i, p] of [[a, from], [b, to]] as const) { S[i].x = p[0]; S[i].z = p[1]; S[i].dx = (to[0] - from[0]) / l; S[i].dz = (to[1] - from[1]) / l; }
      for (let i = a + 1; i < b; i++) { S[i].half = 0; S[i].kind = 3; S[i].y = from[2] + (to[2] - from[2]) * (i - a) / (b - a); }
      pieces.push([0, a, ends[0]?.y ?? null, from[2]], [b, S.length - 1, to[2], last]);
    } else pieces.push([0, S.length - 1, ends[0]?.y ?? null, last]);
    const sand = beach ? S.reduce((k, s, i) => Math.hypot(s.x - beach.from[0], s.z - beach.from[1]) < Math.hypot(S[k].x - beach.from[0], S[k].z - beach.from[1]) ? i : k, 0) : Infinity;
    // the paths along the coast change from stone to boards and back, and keep above the sand where the plan says so
    const coast = COAST[id], close = ([x, z]: P2) => S.reduce((k, s, i) => Math.hypot(s.x - x, s.z - z) < Math.hypot(S[k].x - x, S[k].z - z) ? i : k, 0), planks = coast?.boards.map(([p, q]): [number, number] => [close(p), close(q)]) ?? [];
    const wooden = coast ? (i: number) => planks.some(([a, b]) => i >= a && i <= b) : o.kind === 'wood';
    for (const [a, b, ya, yb] of pieces) grade(at, S, a, b, ya ?? coast?.start ?? null, yb, wooden, sand, a === 0 && ends[0] ? ends[0].half : 0, start?.deep, coast && leastOf(coast.least, S, close));
    for (const [x, z, y] of coast?.crossed ?? []) {
      const c = close([x, z]), off = y - S[c].y;
      for (const p of S) { const t = Math.min(1, Math.max(0, (Math.abs(p.dist - S[c].dist) - 1.3) / 8)); p.y += off * (1 - t * t * (3 - 2 * t)); }
      for (const k of [-1, 1]) mouths.push({ x: S[c].x - S[c].dz * S[c].half * k, z: S[c].z + S[c].dx * S[c].half * k, r: 1.2 });
    }
    ways.push({ id, kind: o.kind, stations: S, joints, mouths, boards: o.kind === 'wood' ? [boards(S)] : beach ? [[sand, S.length - 1]] : planks });
    digBed(assets, S, o.kind === 'wood' ? 0.2 : 0.1);
    for (const [a, b] of planks) digBed(assets, S.slice(a, b + 1), 0.24);
  }
  // from the lake walk down to the jetty
  const walk = ways.find((w) => w.id === 'lakeside');
  if (walk) {
    const S = walk.stations, i = S.findIndex((s, k) => k > 0 && s.z > -75 && (S[k - 1].x - JETTY.x) * (s.x - JETTY.x) <= 0);
    if (i > 0) {
      const p = S[i - 1], q = S[i], t = (JETTY.x - p.x) / (q.x - p.x || 1), z0 = p.z + (q.z - p.z) * t - walk.stations[i].half + 0.06, y0 = p.y + (q.y - p.y) * t;
      landing = { x: JETTY.x, z0, y0, z1: JETTY.shore, y1: JETTY.deck, half: 0.95 };
      const L = landing, bed: Station[] = [];
      for (let k = 0; k <= 4; k++) bed.push({ x: L.x, z: z0 + (L.z1 - 0.3 - z0) * k / 4, y: y0 + (L.y1 - y0) * k / 4, ground: 0, dx: 0, dz: -1, dist: k, kind: 0, half: L.half });
      digBed(assets, bed, 0.3);
    }
  }
  for (const w of ways) drawIn(assets, w.stations, [], w.kind === 'wood' ? 1.15 : 1.45);
}

/** A short paved way built with the others: through `pts`, its ends at the heights `ya` and `yb` or on the ground. It also joins the paths of the map. */
export function layWay(assets: GameAssets, id: string, pts: [number, number][], ya: number | null, yb: number | null, half: number, joints: Joint[] = []): void {
  const at = groundOf(assets), flat = fine(pts);
  let dist = 0;
  const S: Station[] = flat.map((p, i) => {
    const a = flat[Math.max(0, i - 1)], b = flat[Math.min(flat.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    if (i) dist += Math.hypot(p[0] - flat[i - 1][0], p[1] - flat[i - 1][1]);
    return { x: p[0], z: p[1], y: 0, ground: at(p[0], p[1]), dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l, dist, kind: 0, half };
  });
  grade(at, S, 0, S.length - 1, ya, yb, false);
  ways.push({ id, kind: 'stone', stations: S, joints, mouths: [], boards: [] });
  digBed(assets, S, 0.1);
  drawIn(assets, S, [], 1.45);
  assets.meta.paths.push({ ...assets.meta.paths[0], id, pts: S.map((s) => [s.x, s.y, s.z]) as (typeof assets.meta.paths)[0]['pts'] });
}

/** The height a path keeps at least at each station: straight from one point of `line` (x, z, height) to the next, nothing before the first and after the last. */
function leastOf(line: readonly (readonly [number, number, number])[], S: readonly Station[], close: (p: P2) => number): number[] {
  const out = new Array<number>(S.length).fill(-Infinity), knots = line.map(([x, z, y]) => [close([x, z]), y]);
  for (let k = 0; k + 1 < knots.length; k++) {
    const [a, ya] = knots[k], [b, yb] = knots[k + 1];
    for (let i = a; i <= b; i++) out[i] = ya + (yb - ya) * (i - a) / (b - a || 1);
  }
  return out;
}

/** One even grade over the ground between two stations; the ends keep the heights they are given. From
 * station `sand` on it is boards that lie on the beach. `edge`: half the width of the place it leaves, over which it stays
 * level; `deep`: so many metres from its beginning it may be cut deeper into the ground; `least`: it lies no lower than this. */
export function grade(at: (x: number, z: number) => number, S: Station[], a: number, b: number, ya: number | null, yb: number | null, wooden: boolean | ((i: number) => boolean), sand = Infinity, edge = 0, deep = 0, least?: readonly number[]): void {
  const n = b - a + 1, dist = (i: number) => S[a + i].dist, high: number[] = [];
  const cut = (i: number) => (dist(i) < deep ? 1.1 : CUT), flat = edge > 1.5 ? edge + 0.35 : 0;
  let t: number[] = [];
  for (let i = 0; i < n; i++) {
    const s = S[a + i], wood = typeof wooden === 'function' ? wooden(a + i) : wooden;
    let hi = -Infinity, mid = 0;
    for (const o of [-1, -0.5, 0, 0.5, 1]) { const y = at(s.x - s.dz * s.half * o, s.z + s.dx * s.half * o); hi = Math.max(hi, y); mid += y / 5; }
    high.push(hi); t.push(wood ? hi + OVER : a + i >= sand ? hi + LAID : Math.max(mid + 0.05 - (cut(i) - CUT), hi - cut(i)));
    if (least) t[i] = Math.max(t[i], least[a + i]);
  }
  const even = (width: number) => { t = t.map((_, i) => { let v = 0, k = 0; for (let j = Math.max(0, i - 12); j <= Math.min(n - 1, i + 12); j++) { const q = Math.exp(-(((dist(j) - dist(i)) / width) ** 2) / 2); v += t[j] * q; k += q; } return v / k; }); };
  const bound = () => {
    for (let i = 0; i < n; i++) t[i] = Math.max(t[i], high[i] - ((typeof wooden === 'function' ? wooden(a + i) : wooden) ? 0.12 : a + i >= sand ? 0 : cut(i)));
    if (ya !== null) t[0] = ya;
    if (yb !== null) t[n - 1] = yb;
    for (let i = 1; i < n; i++) t[i] = Math.max(t[i], t[i - 1] - STEEPEST * (dist(i) - dist(i - 1)));
    for (let i = n - 2; i >= 0; i--) t[i] = Math.max(t[i], t[i + 1] - STEEPEST * (dist(i + 1) - dist(i)));
    if (ya !== null) t[0] = ya;
    if (yb !== null) t[n - 1] = yb;
    if (ya !== null && flat) for (let i = 1; i < n && dist(i) - dist(0) < flat + 6; i++) { const d = dist(i) - dist(0); t[i] = d <= flat ? ya : Math.min(t[i], ya + STEEPEST * 1.12 * (d - flat)); }
    // the first two metres are level with what they come from
    for (let k = 1; k <= 2 && k < n - 2; k++) { if (ya !== null && !flat) t[k] += (ya - t[k]) * (1 - k / 3); if (yb !== null) t[n - 1 - k] += (yb - t[n - 1 - k]) * (1 - k / 3); }
  };
  even(3); bound(); even(1.6); bound(); even(1); bound();
  for (let i = 0; i < n; i++) S[a + i].y = t[i];
}
