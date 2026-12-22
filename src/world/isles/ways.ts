import type { GameAssets } from '../../core/Assets';
import type { Station } from '../routePlan';
import type { FineGround } from './ground';
import type { IsleArch } from './data';
import { fromTop, levelTop, offTop, onTop, TOP, TOP_DOOR } from './top';

/** A footpath of the islands as it is laid in stone (Trail.annex). */
export interface IsleWay {
  isle: string; id: string;
  stations: Station[];
  /** what the walls beside it stand on: the ground, or the top of the stone arch */
  ground: (x: number, z: number) => number;
  /** first and last station on the arch: a railing on both sides whatever lies beside it */
  bridge: [number, number] | null;
  /** the middle of the wide places, as station numbers */
  places: Record<string, number>;
}

type P2 = [number, number];
/** Half the width with kerbs; of the landing where the ways part. */
const HALF = 0.95, LANDING = 1.8;
/** The boat landing: its line from the foot of the path out to deep water, half the width of its head, how high it lies. */
const PIER: P2[] = [[37.4, 538.6], [37.9, 534], [37.2, 507.2]], HEAD = 2.3, QUAY = 1.12;
/** How deep the ground may be cut, how far it lies under the paving, and the steepest flight of steps. */
const CUT = 0.45, UNDER = 0.1, STEEPEST = 0.82;

/** The corners of a line rounded off. */
function round(pts: P2[]): P2[] {
  for (let pass = 0; pass < 2; pass++) {
    const out: P2[] = [pts[0]];
    for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]]; out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); }
    out.push(pts[pts.length - 1]);
    pts = out;
  }
  return pts;
}

/** Stations about a metre apart along a line, from `from` metres on. */
function stationsOf(pts: P2[], from = 0): Station[] {
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const length = at[at.length - 1] - from, n = Math.round(length), S: Station[] = [];
  for (let k = 0, i = 0; k <= n; k++) {
    const d = from + length * k / n;
    while (i < pts.length - 2 && at[i + 1] < d) i++;
    const t = (d - at[i]) / (at[i + 1] - at[i] || 1);
    S.push({ x: pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, z: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t, y: 0, ground: 0, dx: 0, dz: 0, dist: length * k / n, kind: 0, half: HALF });
  }
  S.forEach((s, k) => { const a = S[Math.max(0, k - 1)], b = S[Math.min(n, k + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; s.dx = (b.x - a.x) / l; s.dz = (b.z - a.z) / l; });
  return S;
}

/** The upper side of the arch, looked at from above: its height, -Infinity beside it. */
function roofOf(arch: IsleArch): (x: number, z: number) => number {
  const C = 0.25, [ox, , oz] = arch.origin, { pos, index } = arch, nx = 164, nz = 132, h = new Float32Array(nx * nz).fill(-Infinity);
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
    const ax = (pos[a] - ox) / C, az = (pos[a + 2] - oz) / C, bx = (pos[b] - ox) / C, bz = (pos[b + 2] - oz) / C, cx = (pos[c] - ox) / C, cz = (pos[c + 2] - oz) / C;
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(area) < 1e-6) continue;
    for (let j = Math.max(0, Math.ceil(Math.min(az, bz, cz))); j <= Math.min(nz - 1, Math.max(az, bz, cz)); j++) for (let i = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); i <= Math.min(nx - 1, Math.max(ax, bx, cx)); i++) {
      const u = ((i - ax) * (cz - az) - (cx - ax) * (j - az)) / area, v = ((bx - ax) * (j - az) - (i - ax) * (bz - az)) / area;
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
      h[j * nx + i] = Math.max(h[j * nx + i], pos[a + 1] + (pos[b + 1] - pos[a + 1]) * u + (pos[c + 1] - pos[a + 1]) * v);
    }
  }
  return (x, z) => { const i = Math.round((x - ox) / C), j = Math.round((z - oz) / C); return i < 0 || j < 0 || i >= nx || j >= nz ? -Infinity : h[j * nx + i]; };
}

/**
 * Plans the stone paths of the islands on their ground and digs the beds for them, as routePlan.ts and trailGround.ts do
 * for the trail up the mountain. On the big island the way from the beach runs on over the arch in one piece; the way
 * to the summit leaves it at the landing on the saddle and ends at the kerb of the terrace (top.ts).
 */
export function planWays(assets: GameAssets, fine: FineGround): IsleWay[] {
  const ways: IsleWay[] = [];
  for (const isle of assets.isles.isles) {
    const roof = isle.arch ? roofOf(isle.arch) : null, line = (id: string): P2[] => isle.paths.find((p) => p.id === id)!.pts.map(([x, , z]) => [x, z]);
    const land = (x: number, z: number): number => { const s = fine.squareAt(x, z); return s ? fine.heightIn(s, x, z) : -20; };
    const ground = roof ? (x: number, z: number) => Math.max(land(x, z), roof(x, z)) : land;
    const add = (id: string, S: Station[], wide: { name: string; at: number; half: number; reach: number }[], start: number | null, end: number | null = null): IsleWay => {
      const n = S.length, high: number[] = [], t: number[] = [], stone: boolean[] = [];
      for (const w of wide) S.forEach((s, k) => { const u = Math.min(1, Math.max(0, 1 - (Math.abs(k - w.at) - w.reach) / 2.5)); s.half = Math.max(s.half, HALF + (w.half - HALF) * u * u * (3 - 2 * u)); });
      for (const s of S) {
        let hi = -Infinity, mid = 0, on = false;
        for (const o of [-1, -0.5, 0, 0.5, 1]) for (const d of [-0.4, 0, 0.4]) {
          const l = s.half * o, x = s.x - s.dz * l + s.dx * d, z = s.z + s.dx * l + s.dz * d, y = ground(x, z);
          hi = Math.max(hi, y); if (Math.abs(o) < 0.6) mid += y / 9;
          if (roof && y > land(x, z) + 0.02) on = true;
        }
        s.ground = mid; high.push(hi); stone.push(on); t.push(mid + 0.12);
      }
      const even = (width: number) => { const from = t.slice(); for (let i = 0; i < n; i++) { let v = 0, k = 0; for (let j = Math.max(0, i - 7); j <= Math.min(n - 1, i + 7); j++) { const q = Math.exp(-(((j - i) / width) ** 2) / 2); v += from[j] * q; k += q; } t[i] = v / k; } };
      const bound = () => {
        // the arch is stone to its top and cannot be dug
        for (let i = 0; i < n; i++) t[i] = Math.max(t[i], high[i] + (stone[i] ? 0.06 : -CUT));
        for (const w of wide) { let y = 0; const a = Math.max(0, w.at - w.reach), b = Math.min(n - 1, w.at + w.reach); for (let i = a; i <= b; i++) y += t[i] / (b - a + 1); for (let i = a; i <= b; i++) t[i] = y; }
        for (let i = 1; i < n; i++) t[i] = Math.max(t[i], t[i - 1] - STEEPEST);
        for (let i = n - 2; i >= 0; i--) t[i] = Math.max(t[i], t[i + 1] - STEEPEST);
        if (start !== null) { t[0] = start; for (let i = 1; i < n; i++) t[i] = Math.min(Math.max(t[i], start - i * STEEPEST), start + i * STEEPEST); } else t[0] = S[0].ground + 0.1;
        if (end !== null) { t[n - 1] = end; for (let i = n - 2; i >= 0; i--) t[i] = Math.min(Math.max(t[i], end - (n - 1 - i) * STEEPEST), end + (n - 1 - i) * STEEPEST); }
      };
      even(2); bound(); even(1.2); bound(); even(0.7); bound();
      S.forEach((s, i) => { s.y = t[i]; });
      const first = stone.indexOf(true), last = stone.lastIndexOf(true);
      const way: IsleWay = { isle: isle.id, id, stations: S, ground, bridge: first < 0 ? null : [first, last], places: Object.fromEntries(wide.map((w) => [w.name, w.at])) };
      dig(fine, S);
      ways.push(way);
      return way;
    };
    const nearest = (S: Station[], [x, z]: P2): number => S.reduce((b, s, k) => (Math.hypot(s.x - x, s.z - z) < Math.hypot(S[b].x - x, S[b].z - z) ? k : b), 0);
    if (isle.id === 'gate') {
      const climb = line('climb'), over = line('arch').slice(1), top = line('top'), fork = top[0];
      while (over[over.length - 1][0] < -27.4) over.pop();                       // the chest on the far side stands on bare rock
      const S = stationsOf(round([...climb.slice(0, -1), [26.2, 577.2], ...over])), main = add('main', S, [{ name: 'landing', at: nearest(S, fork), half: LANDING, reach: 1 }], null);
      // the way up starts at the kerb of the landing and goes in at the opening of the terrace, straight for the last steps
      const { x, z } = TOP_DOOR, door = onTop(x - 0.1, z), out = onTop(x - 2.4, z);
      while (Math.hypot(top[top.length - 1][0] - door.x, top[top.length - 1][1] - door.z) < 3.4 || offTop(...fromTop(...top[top.length - 1])) < 0.5) top.pop();
      const curve = round([...top, [out.x, out.z], [door.x, door.z]]);
      let from = 0;
      for (const s of stationsOf(curve)) if (s.dist < 8 && S.some((q) => Math.hypot(q.x - s.x, q.z - s.z) < q.half)) from = s.dist;
      levelTop(fine);
      // the landing begins at the lowest slab of the path and comes down over the beach to its own height
      const foot = main.stations[0], P = stationsOf(round([[foot.x - foot.dx * 0.25, foot.z - foot.dz * 0.25], ...PIER])), last = P.length - 1;
      P.forEach((s, k) => {
        const u = Math.min(1, k / 8), v = Math.min(1, Math.max(0, (k - last + 6.5) / 2));
        s.y = foot.y + (QUAY - foot.y) * u * u * (3 - 2 * u); s.ground = Math.max(land(s.x, s.z), -6); s.half = HALF + (HEAD - HALF) * v * v * (3 - 2 * v);
      });
      dig(fine, P);
      ways.push({ isle: isle.id, id: 'pier', stations: P, ground, bridge: null, places: { head: last - 2 } });
      add('top', stationsOf(curve, from + 0.3), [], main.stations[main.places.landing].y, TOP.y);
    } else for (const p of isle.paths) add(p.id, stationsOf(round(line(p.id))), [], null);
  }
  return ways;
}

/** Cuts the ground away wherever it would stand above the bed of the paving, and lays the bank beside it back. */
function dig(fine: FineGround, S: Station[]): void {
  const { cell, n } = fine;
  for (let i = 0; i + 1 < S.length; i++) {
    const a = S[i], b = S[i + 1], half = Math.max(a.half, b.half) + 0.42, reach = half + 1.4, ux = b.x - a.x, uz = b.z - a.z, l2 = ux * ux + uz * uz;
    for (const s of fine.squares) {
      const i0 = Math.max(0, Math.ceil((Math.min(a.x, b.x) - reach - s.x) / cell)), i1 = Math.min(n - 1, Math.floor((Math.max(a.x, b.x) + reach - s.x) / cell));
      const j0 = Math.max(0, Math.ceil((Math.min(a.z, b.z) - reach - s.z) / cell)), j1 = Math.min(n - 1, Math.floor((Math.max(a.z, b.z) + reach - s.z) / cell));
      for (let q = j0; q <= j1; q++) for (let p = i0; p <= i1; p++) {
        const x = s.x + p * cell - a.x, z = s.z + q * cell - a.z, t = Math.min(1, Math.max(0, (x * ux + z * uz) / l2)), d = Math.hypot(x - ux * t, z - uz * t);
        if (d > reach) continue;
        const top = a.y + (b.y - a.y) * t - UNDER + Math.max(0, d - half) * 1.7, k = q * n + p;
        if (s.h[k] > top) s.h[k] = top;
      }
    }
  }
}
