import type { GameAssets } from '../core/Assets';
import { JETTY } from './Lake';
import type { Station } from './routePlan';
import { digBed, drawIn, groundOf, trailPlan } from './trailGround';

/**
 * The paths of the western rainforest, laid out for building: field-stone paving with steps where they climb, and a
 * boardwalk round the lake. Planned on the loaded ground after `applyWest` and `applyTrail`, which is then cut for them
 * (`applyWays`); ForestWays.ts builds what is planned here.
 */

/** Everything of a way beyond this line belongs to the path it leaves: a point on the edge, and the direction away from it. */
export interface Joint { x: number; z: number; nx: number; nz: number }
export interface Way { id: string; kind: 'stone' | 'wood'; stations: Station[]; joints: Joint[]; /** first and last station that carries boards */ boards: [number, number] | null; /** middle of the place where the way meets the path it leaves */ mouths: { x: number; z: number; r: number }[] }

/** Half the width with its edging; paths that are not listed here are left as they are. */
const WAYS: Record<string, { kind: Way['kind']; half: number }> = {
  cliffs: { kind: 'stone', half: 1.08 }, forest: { kind: 'stone', half: 0.94 }, lake: { kind: 'stone', half: 0.94 }, lakeside: { kind: 'wood', half: 0.86 },
};
/** Carries on where `cliffs` ends. */
const GOES_ON = ['cliffTop'];
/** The plank bridge over the brook (see `brook_bridge` in forest_lake.py), from its low end to its high end. */
const BRIDGE = { way: 'lake', from: [-212.8, -96.66, 30.85], to: [-212.8, -101.34, 31.6] } as const;
/** How far the way is cut into the ground, the steepest a flight gets, and how far a boardwalk stands over the ground. */
const CUT = 0.3, STEEPEST = 0.8, OVER = 0.24;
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

type P2 = [number, number];

/** A smooth line through the points, one point every metre. */
function fine(p: P2[]): P2[] {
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
/** The nearest point in the middle of what is planned already. */
function meet(x: number, z: number): Meeting | null {
  let best: Meeting | null = null;
  const look = (S: readonly Station[], kerb: boolean) => {
    for (let i = 0; i + 1 < S.length; i++) {
      const a = S[i], b = S[i + 1];
      if (!a.half || !b.half) continue;
      const vx = b.x - a.x, vz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz || 1))), px = a.x + vx * t, pz = a.z + vz * t, d = Math.hypot(px - x, pz - z);
      if (!best || d < best.d) best = { x: px, z: pz, y: a.y + (b.y - a.y) * t, dx: a.dx, dz: a.dz, half: a.half, d, kerb };
    }
  };
  look(trailPlan().stations, true);
  for (const w of ways) look(w.stations, w.kind === 'wood');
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
    if (id === BRIDGE.way) {
      const [ax, az] = BRIDGE.from, [bx, bz] = BRIDGE.to, near = (p: P2) => Math.min(Math.hypot(p[0] - ax, p[1] - az), Math.hypot(p[0] - bx, p[1] - bz), Math.hypot(p[0] - (ax + bx) / 2, p[1] - (az + bz) / 2)) < 2.6;
      const first = pts.findIndex(near), rest = pts.filter((p) => !near(p));
      rest.splice(first, 0, [ax, az + 1.4], [ax, az], [bx, bz], [bx, bz - 1.4]);
      pts = rest;
    }
    // both ends run on to the middle of the path they belong to, square to it as far as that goes
    const joints: Joint[] = [], mouths: Way['mouths'] = [], ends: (Meeting | null)[] = [];
    for (const end of [0, 1]) {
      const p = end ? pts[pts.length - 1] : pts[0], q = end ? pts[pts.length - 2] : pts[1], m = meet(p[0], p[1]);
      if (!m || m.d > 4) { ends.push(null); continue; }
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
    const pieces: [number, number, number | null, number | null][] = [];
    if (id === BRIDGE.way) {
      const near = (p: readonly number[]) => S.reduce((k, s, i) => Math.hypot(s.x - p[0], s.z - p[1]) < Math.hypot(S[k].x - p[0], S[k].z - p[1]) ? i : k, 0), a = near(BRIDGE.from), b = near(BRIDGE.to);
      for (const [i, p] of [[a, BRIDGE.from], [b, BRIDGE.to]] as const) { S[i].x = p[0]; S[i].z = p[1]; S[i].dx = 0; S[i].dz = -1; }
      for (let i = a + 1; i < b; i++) { S[i].half = 0; S[i].kind = 3; S[i].y = BRIDGE.from[2] + (BRIDGE.to[2] - BRIDGE.from[2]) * (i - a) / (b - a); }
      pieces.push([0, a, ends[0]?.y ?? null, BRIDGE.from[2]], [b, S.length - 1, BRIDGE.to[2], ends[1]?.y ?? null]);
    } else pieces.push([0, S.length - 1, ends[0]?.y ?? null, ends[1]?.y ?? null]);
    for (const [a, b, ya, yb] of pieces) grade(at, S, a, b, ya, yb, o.kind === 'wood');
    ways.push({ id, kind: o.kind, stations: S, joints, mouths, boards: o.kind === 'wood' ? boards(S) : null });
    digBed(assets, S, o.kind === 'wood' ? 0.2 : 0.1);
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
export function layWay(assets: GameAssets, id: string, pts: [number, number][], ya: number | null, yb: number | null, half: number): void {
  const at = groundOf(assets), flat = fine(pts);
  let dist = 0;
  const S: Station[] = flat.map((p, i) => {
    const a = flat[Math.max(0, i - 1)], b = flat[Math.min(flat.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    if (i) dist += Math.hypot(p[0] - flat[i - 1][0], p[1] - flat[i - 1][1]);
    return { x: p[0], z: p[1], y: 0, ground: at(p[0], p[1]), dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l, dist, kind: 0, half };
  });
  grade(at, S, 0, S.length - 1, ya, yb, false);
  ways.push({ id, kind: 'stone', stations: S, joints: [], mouths: [], boards: null });
  digBed(assets, S, 0.1);
  drawIn(assets, S, [], 1.45);
  assets.meta.paths.push({ ...assets.meta.paths[0], id, pts: S.map((s) => [s.x, s.y, s.z]) as (typeof assets.meta.paths)[0]['pts'] });
}

/** One even grade over the ground between two stations; the ends keep the heights they are given. */
function grade(at: (x: number, z: number) => number, S: Station[], a: number, b: number, ya: number | null, yb: number | null, wood: boolean): void {
  const n = b - a + 1, dist = (i: number) => S[a + i].dist, high: number[] = [];
  let t: number[] = [];
  for (let i = 0; i < n; i++) {
    const s = S[a + i];
    let hi = -Infinity, mid = 0;
    for (const o of [-1, -0.5, 0, 0.5, 1]) { const y = at(s.x - s.dz * s.half * o, s.z + s.dx * s.half * o); hi = Math.max(hi, y); mid += y / 5; }
    high.push(hi); t.push(wood ? hi + OVER : Math.max(mid + 0.05, hi - CUT));
  }
  const even = (width: number) => { t = t.map((_, i) => { let v = 0, k = 0; for (let j = Math.max(0, i - 12); j <= Math.min(n - 1, i + 12); j++) { const q = Math.exp(-(((dist(j) - dist(i)) / width) ** 2) / 2); v += t[j] * q; k += q; } return v / k; }); };
  const bound = () => {
    for (let i = 0; i < n; i++) t[i] = Math.max(t[i], high[i] - (wood ? 0.12 : CUT));
    if (ya !== null) t[0] = ya;
    if (yb !== null) t[n - 1] = yb;
    for (let i = 1; i < n; i++) t[i] = Math.max(t[i], t[i - 1] - STEEPEST * (dist(i) - dist(i - 1)));
    for (let i = n - 2; i >= 0; i--) t[i] = Math.max(t[i], t[i + 1] - STEEPEST * (dist(i + 1) - dist(i)));
    if (ya !== null) t[0] = ya;
    if (yb !== null) t[n - 1] = yb;
    // the first two metres are level with what they come from
    for (let k = 1; k <= 2 && k < n - 2; k++) { if (ya !== null) t[k] += (ya - t[k]) * (1 - k / 3); if (yb !== null) t[n - 1 - k] += (yb - t[n - 1 - k]) * (1 - k / 3); }
  };
  even(3); bound(); even(1.6); bound(); even(1); bound();
  for (let i = 0; i < n; i++) S[a + i].y = t[i];
}
