import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { StaticBatch, type BatchItem } from '../render/StaticBatch';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../render/materials';
import type { Dressing } from './Dressing';
import { Masonry, type P3, type Tone } from './Masonry';
import type { RoutePlan, Station } from './routePlan';
import type { World } from './World';

/** Slopes gentler than this are paved as a ramp, steeper ones have steps. */
const RAMP = 0.1;
const KERB = 0.18, JOINT = 0.012;
/** Beyond this the single stones are no longer drawn, only the ribbon under them. */
const DETAIL = 120;
const SECTION = 12;

/** Granite as it is quarried for paths like this: mostly blue-grey, some warmer, some paler. */
const TONES: Tone[] = [[0.72, 0.75, 0.75], [0.8, 0.79, 0.75], [0.62, 0.66, 0.67], [0.84, 0.78, 0.69], [0.76, 0.74, 0.68], [0.56, 0.59, 0.59], [0.88, 0.85, 0.79], [0.7, 0.68, 0.62]];

/** One level tread of a flight: from `d0` to `d1` metres along the way, at the height `y`. */
interface Tread { d0: number; d1: number; y: number; rise: number }

/**
 * The stone path from the beach to the summit: slabs laid in courses between kerbs on the easy stretches, steps with
 * sloping side stones where it climbs, dry-stone walls where it leaves the ground, and stone posts with iron chains
 * along the drops. The way itself (where it runs and how steeply) comes from routePlan.ts.
 */
export class Trail {
  /** first and last station of every paved stretch */
  readonly stretches: [number, number][] = [];
  private seed = 77;

  constructor(private world: World, private plan: RoutePlan) {
    const S = plan.stations;
    for (let i = 0; i < S.length; i++) {
      if (!S[i].half) continue;
      let k = i;
      while (k + 1 < S.length && S[k + 1].half) k++;
      // up against the first board or the ladder's landing
      const a = i > 0 && S[i - 1].kind === 1 ? i - 1 : i, b = k + 1 < S.length && S[k + 1].kind === 1 ? k + 1 : k;
      this.stretches.push([a, b]);
      i = k;
    }
    for (const [a, b] of this.stretches) {
      for (let i = a; i < b; i++) {
        const p = S[i], q = S[i + 1], half = Math.max(p.half, q.half);
        world.addDeck(p.x, p.z, p.y, q.x, q.z, q.y, half - 0.03, undefined, undefined, this.lap(i), this.lap(i + 1));
      }
      for (let i = a; i <= b; i++) world.keepClear(S[i].x, S[i].z, (S[i].half || 1) + 0.35);
    }
  }

  private lap(i: number): number {
    const S = this.plan.stations;
    if (i <= 0 || i >= S.length - 1) return 0.1;
    const turn = Math.acos(THREE.MathUtils.clamp(((S[i].x - S[i - 1].x) * (S[i + 1].x - S[i].x) + (S[i].z - S[i - 1].z) * (S[i + 1].z - S[i].z)) / ((Math.hypot(S[i].x - S[i - 1].x, S[i].z - S[i - 1].z) * Math.hypot(S[i + 1].x - S[i].x, S[i + 1].z - S[i].z)) || 1), -1, 1));
    return Math.min(1, 0.1 + (S[i].half || 0.9) * Math.tan(Math.min(turn, 2) / 2));
  }

  private rnd(): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return (this.seed >>> 0) / 4294967296; }
  private tone(f = 1): Tone {
    const t = TONES[Math.floor(this.rnd() * TONES.length)], k = f * (0.93 + this.rnd() * 0.14);
    return [Math.min(1, t[0] * k), Math.min(1, t[1] * k), Math.min(1, t[2] * k)];
  }

  build(assets: GameAssets, dressing: Dressing): void {
    const tex = assets.tex;
    const opts: FoliageOpts = { kind: 'tri-stone', windAmp: 0, barkTex: tex.stone_c, barkNormal: tex.stone_n, barkScale: 0.5, cutaway: false };
    const mat = makePropMaterial(opts), depth = makeDepthMaterial(opts);
    const near: BatchItem[] = [], far = new Masonry(), walls = new Masonry();
    for (const [a, b] of this.stretches) this.pave(a, b, near, far, walls);
    const add = (items: BatchItem[], shadow: boolean) => {
      const m = new StaticBatch(items, mat, false, ['position', 'normal', 'color']);
      m.customDepthMaterial = depth; m.castShadow = shadow; m.receiveShadow = true;
      dressing.batch(m);
    };
    add(near, true);
    add([{ geometry: far.geometry(), matrix: new THREE.Matrix4(), far: 1e6, shade: 0 }], false);
    dressing.solid('stonePath', walls.solids());
    const verts = near.reduce((n, i) => n + i.geometry.getAttribute('position').count, 0), tris = near.reduce((n, i) => n + i.geometry.index!.count / 3, 0);
    if (import.meta.env.DEV) console.info(`[trail] ${this.stretches.length} stretches, ${near.length} sections, ${verts} vertices, ${tris} triangles, ribbon ${far.tris}`);
  }

  // ------------------------------------------------------------------ one stretch
  private pave(ia: number, ib: number, near: BatchItem[], far: Masonry, walls: Masonry): void {
    const S = this.plan.stations, w = this.world, d0 = S[ia].dist, d1 = S[ib].dist;
    if (d1 - d0 < 0.5) return;
    let at = ia;
    const find = (d: number): [Station, Station, number] => {
      while (at > ia && S[at].dist > d) at--;
      while (at < ib - 1 && S[at + 1].dist <= d) at++;
      const p = S[at], q = S[at + 1];
      return [p, q, THREE.MathUtils.clamp((d - p.dist) / (q.dist - p.dist || 1), 0, 1)];
    };
    const halfOf = (s: Station) => s.half || (S[ia].half || S[ia + 1].half);
    /** a point of the way: `d` metres along it, `l` metres to the right */
    const pt = (d: number, l: number, y: number): P3 => {
      const [p, q, t] = find(d);
      let dx = p.dx + (q.dx - p.dx) * t, dz = p.dz + (q.dz - p.dz) * t; const k = Math.hypot(dx, dz) || 1; dx /= k; dz /= k;
      return [p.x + (q.x - p.x) * t - dz * l, y, p.z + (q.z - p.z) * t + dx * l];
    };
    const Y = (d: number) => { const [p, q, t] = find(d); return p.y + (q.y - p.y) * t; };
    const H = (d: number) => { const [p, q, t] = find(d); return halfOf(p) + (halfOf(q) - halfOf(p)) * t; };
    const slope = (d: number) => { const [p, q] = find(d); return (q.y - p.y) / (q.dist - p.dist || 1); };

    // ---- where it climbs
    const flights: { d0: number; d1: number }[] = [];
    for (let i = ia; i < ib; i++) {
      const g = (S[i + 1].y - S[i].y) / (S[i + 1].dist - S[i].dist || 1);
      if (Math.abs(g) < RAMP) continue;
      let k = i, sum = 0;
      while (k < ib) {
        const m = (S[k + 1].y - S[k].y) / (S[k + 1].dist - S[k].dist || 1);
        if (m * g < 0) break;
        if (Math.abs(m) < RAMP && (k + 2 > ib || Math.abs((S[k + 2].y - S[k + 1].y) / (S[k + 2].dist - S[k + 1].dist || 1)) < RAMP || (S[k + 2].y - S[k + 1].y) * g < 0)) break;
        sum += Math.abs(S[k + 1].y - S[k].y); k++;
      }
      if (sum > 0.1) flights.push({ d0: S[i].dist, d1: S[k].dist });
      i = Math.max(i, k - 1);
    }

    // sections of about twelve metres are the pieces that are drawn or left out
    const sections = Math.max(1, Math.round((d1 - d0) / SECTION)), len = (d1 - d0) / sections;
    const parts = Array.from({ length: sections }, () => new Masonry());
    const part = (d: number) => parts[THREE.MathUtils.clamp(Math.floor((d - d0) / len), 0, sections - 1)];
    /** how high the side stones stand over the line through the middle of the steps */
    const lift = new Map<number, number>();

    /** one course of slabs across the path, between the kerbs, from `a` to `b` metres */
    let last: number[] = [];
    const course = (a: number, b: number, yOf: (d: number) => number, drop: number, count: number, worn: number, foot: number) => {
      const inner = H((a + b) / 2) - KERB - JOINT, m = part((a + b) / 2);
      let cuts: number[] = [];
      for (let tries = 0; tries < 6; tries++) {      // no joint runs on into the next course
        cuts = [];
        for (let k = 1; k < count; k++) cuts.push(-inner + 2 * inner * (k + (this.rnd() - 0.5) * 0.55) / count);
        if (cuts.every((c) => last.every((q) => Math.abs(c - q) > 0.1))) break;
      }
      last = cuts;
      const ls = [-inner, ...cuts, inner], j = JOINT / 2;
      for (let k = 0; k < ls.length - 1; k++) {
        const wob = () => (this.rnd() - 0.5) * 0.012, up = (this.rnd() - 0.5) * 0.008, tip = (this.rnd() - 0.5) * 0.008;
        const l0 = ls[k] + j, l1 = ls[k + 1] - j, A = a + j, B = b - j, long = l1 - l0 > 0.85;
        const rim: P3[] = [];
        const corner = (d: number, l: number, dy: number) => rim.push(pt(d + wob(), l + wob(), yOf(d) + up + dy));
        corner(A, l0, tip); if (long) corner(A, (l0 + l1) / 2, 0); corner(A, l1, -tip); corner(B, l1, -tip); if (long) corner(B, (l0 + l1) / 2, 0); corner(B, l0, tip);
        m.slab(rim, drop, this.tone(), worn, foot);
      }
    };

    // ---- paving between the flights, steps in them
    const flat = (a: number, b: number) => {
      if (b - a < 0.12) return;
      let d = a;
      while (b - d > 0.02) {
        let dep = 0.36 + this.rnd() * 0.26;
        if (b - d - dep < 0.3) dep = b - d;
        course(d, d + dep, Y, 0.07, this.rnd() < 0.3 ? 5 : this.rnd() < 0.6 ? 4 : 3, 0.012, 0.42);
        d += dep;
      }
    };
    const treads: Tread[] = [];
    let done = d0;
    for (const f of flights) {
      if (f.d0 < done) f.d0 = done;
      if (f.d1 - f.d0 < 0.4) continue;
      const y0 = Y(f.d0), y1 = Y(f.d1), dir = Math.sign(y1 - y0), total = Math.abs(y1 - y0);
      // the rise follows the slope: low broad steps where it is gentle, high ones where it is steep
      const levels: number[] = [0];
      for (let d = f.d0, y = 0; y < total - 1e-3;) {
        while (d < f.d1 && Math.abs(Y(d) - y0) < y) d += 0.05;
        const r = THREE.MathUtils.clamp(0.29 * Math.abs(slope(Math.min(d + 0.2, f.d1))), 0.15, 0.25);
        y += r; levels.push(y);
      }
      if (levels.length > 2 && levels[levels.length - 1] - total > 0.1) levels.pop();
      const k = total / levels[levels.length - 1];
      const dist: number[] = [f.d0];
      for (let i = 1, d = f.d0; i < levels.length; i++) {      // a riser stands where the slope passes the middle between two levels
        const mid = (levels[i - 1] + levels[i]) / 2 * k;
        while (d < f.d1 && Math.abs(Y(d) - y0) < mid) d += 0.01;
        dist.push(d);
      }
      dist.push(f.d1);
      flat(done, dist[0]);
      for (let i = 0; i < levels.length; i++) {
        const y = y0 + dir * levels[i] * k, rise = (dir > 0 ? (i ? levels[i] - levels[i - 1] : 0) : (i < levels.length - 1 ? levels[i + 1] - levels[i] : 0)) * k;
        if (dist[i + 1] - dist[i] < 0.02) continue;
        treads.push({ d0: dist[i], d1: dist[i + 1], y, rise });
        const a = dist[i], b = dist[i + 1], run = b - a, deep = Math.min(run, 0.42), Yt = () => y;
        const nose = dir > 0 ? [a, a + deep] : [b - deep, b], rest = dir > 0 ? [a + deep, b] : [a, b - deep];
        const cutNose = run > 0.62 ? nose : [a, b];
        course(cutNose[0], cutNose[1], Yt, rise + 0.07, this.rnd() < 0.55 ? 2 : 3, 0.02, 0.38);
        if (run > 0.62) {      // behind the edge stone a broad step is paved like the rest
          const n = Math.max(1, Math.round((rest[1] - rest[0]) / 0.48));
          for (let q = 0; q < n; q++) course(rest[0] + (rest[1] - rest[0]) * q / n, rest[0] + (rest[1] - rest[0]) * (q + 1) / n, Yt, 0.07, this.rnd() < 0.5 ? 4 : 3, 0.012, 0.42);
        }
        for (let d = Math.floor(a * 4); d <= Math.ceil(b * 4); d++) lift.set(d, Math.max(lift.get(d) ?? 0, (levels[Math.min(i + 1, levels.length - 1)] - levels[Math.max(0, i - 1)]) * k / 4));
      }
      done = f.d1;
    }
    flat(done, d1);

    // ---- kerbs: long stones, sloping with the way; beside steps they run along the noses
    const over = (d: number) => { let m = 0; for (let k = -2; k <= 2; k++) m = Math.max(m, lift.get(Math.round(d * 4) + k) ?? 0); return m; };
    const kerbTop = (d: number) => Y(d) + 0.045 + over(d);
    for (const sd of [-1, 1]) {
      let d = d0;
      while (d1 - d > 0.02) {
        let l = 0.75 + this.rnd() * 0.45;
        if (d1 - d - l < 0.45) l = d1 - d;
        const a = d + 0.005, b = d + l - 0.005, mid = (a + b) / 2, j = 0.003, rim: P3[] = [];
        const o = (q: number, k: number) => pt(q, sd * (H(q) - KERB * k), kerbTop(q));
        rim.push(o(a, 0), o(mid, 0), o(b, 0), o(b, 1), o(mid, 1), o(a, 1)); void j;
        part(mid).slab(rim, 0.3, this.tone(0.96), 0.018, 0.5);
        d += l;
      }
    }

    // ---- the bed under the slabs, dark, so that the joints read; and the ribbon that stands for all of it from afar
    const STEP = 0.5, m = Math.ceil((d1 - d0) / STEP), EARTH: Tone = [0.2, 0.19, 0.14], FAR: Tone = [0.68, 0.67, 0.63];
    for (let i = 0; i < m; i++) {
      const a = d0 + (d1 - d0) * i / m, b = d0 + (d1 - d0) * (i + 1) / m, mid = (a + b) / 2, ha = H(a) - 0.02, hb = H(b) - 0.02;
      const sink = (d: number) => over(d) * 2 + 0.035;
      part(mid).quad(pt(a, -ha, Y(a) - sink(a)), pt(a, ha, Y(a) - sink(a)), pt(b, hb, Y(b) - sink(b)), pt(b, -hb, Y(b) - sink(b)), EARTH);
    }
    for (let i = ia; i < ib; i++) {
      const a = S[i].dist, b = S[i + 1].dist, ha = H(a) - 0.03, hb = H(b - 1e-3) - 0.03, f = 0.92 + this.rnd() * 0.12, tone: Tone = [FAR[0] * f, FAR[1] * f, FAR[2] * f];
      const ya = Y(a) - 0.05 - over(a) * 2, yb = Y(b) - 0.05 - over(b) * 2;
      const c = [pt(a, -ha, ya), pt(a, ha, ya), pt(b, hb, yb), pt(b, -hb, yb)];
      far.quad(c[0], c[1], c[2], c[3], tone);
      const low = (p: P3): P3 => [p[0], Math.min(p[1] - 0.05, w.surfaceTerrainAt(p[0], p[2]) - 0.3), p[2]];
      if (c[0][1] - low(c[0])[1] > 0.35 || c[3][1] - low(c[3])[1] > 0.35) far.quad(low(c[0]), c[0], c[3], low(c[3]), [tone[0] * 0.8, tone[1] * 0.8, tone[2] * 0.8]);
      if (c[1][1] - low(c[1])[1] > 0.35 || c[2][1] - low(c[2])[1] > 0.35) far.quad(low(c[2]), c[2], c[1], low(c[1]), [tone[0] * 0.8, tone[1] * 0.8, tone[2] * 0.8]);
    }

    // ---- walls: level courses of rough stone from the ground up to the kerb, wherever the path stands above the ground
    const COURSE = 0.25;
    for (const sd of [-1, 1]) {
      const out = (d: number) => H(d) - 0.015;
      const ground = (d: number) => { const p = pt(d, sd * (out(d) + 0.06), 0); return w.surfaceTerrainAt(p[0], p[2]); };
      const roof = (d: number) => kerbTop(d) - 0.26;
      const n = Math.ceil((d1 - d0) / 0.25), g: number[] = [], r: number[] = [], D = (i: number) => d0 + (d1 - d0) * i / n;
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i <= n; i++) { g.push(ground(D(i))); r.push(roof(D(i))); if (r[i] > g[i]) { lo = Math.min(lo, g[i]); hi = Math.max(hi, r[i]); } }
      if (hi === -Infinity) continue;
      const val = (a: number[], d: number) => { const q = THREE.MathUtils.clamp((d - d0) / (d1 - d0) * n, 0, n - 1e-6), i = Math.floor(q); return a[i] + (a[i + 1] - a[i]) * (q - i); };
      for (let c = Math.floor(lo / COURSE) - 1; c * COURSE < hi; c++) {
        const y0 = c * COURSE, y1 = y0 + COURSE;
        for (let d = d0 - (c & 1) * 0.2; d < d1 - 0.01;) {
          const l = 0.32 + this.rnd() * 0.36, a = Math.max(d0, d), b = Math.min(d1, d + l);
          d += l;
          if (b - a < 0.05) continue;
          const ra = Math.min(y1, val(r, a)), rb = Math.min(y1, val(r, b));
          if (Math.max(ra, rb) < y0 + 0.02 || Math.max(ra, rb) < Math.min(val(g, a), val(g, b)) - 0.12) continue;
          const j = 0.007, A = pt(a + j, sd * out(a), y0 + j), B = pt(b - j, sd * out(b), y0 + j), Cc = pt(b - j, sd * out(b), Math.max(y0 + 0.015, rb - j)), Dd = pt(a + j, sd * out(a), Math.max(y0 + 0.015, ra - j));
          const p = pt((a + b) / 2, 0, 0), e = pt((a + b) / 2, sd, 0), ox = e[0] - p[0], oz = e[2] - p[2], proud = 0.02 + this.rnd() * 0.035, t = this.tone(0.9);
          if (sd > 0) part((a + b) / 2).face(A, B, Cc, Dd, ox, oz, proud, t); else part((a + b) / 2).face(B, A, Dd, Cc, ox, oz, proud, t);
        }
      }
      // behind them one dark face, which is also what a body runs into
      for (let i = 0; i < n; i += 2) {
        const a = D(i), b = D(Math.min(n, i + 2)), k = Math.min(n, i + 2);
        if (r[i] < g[i] + 0.05 && r[k] < g[k] + 0.05) continue;
        const A = pt(a, sd * out(a), Math.min(g[i], r[i]) - 0.3), B = pt(b, sd * out(b), Math.min(g[k], r[k]) - 0.3), C = pt(b, sd * out(b), r[k] + 0.05), E = pt(a, sd * out(a), r[i] + 0.05);
        for (const to of r[i] - g[i] > 0.4 || r[k] - g[k] > 0.4 ? [part((a + b) / 2), walls] : [part((a + b) / 2)]) if (sd > 0) to.quad(A, B, C, E, EARTH); else to.quad(B, A, E, C, EARTH);
      }
    }

    for (const p of parts) if (!p.empty) near.push({ geometry: p.geometry(), matrix: new THREE.Matrix4(), far: DETAIL, shade: 45 });
  }
}
