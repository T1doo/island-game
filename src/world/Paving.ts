import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { StaticBatch, type BatchItem } from '../render/StaticBatch';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../render/materials';
import type { Dressing } from './Dressing';
import { dressMaterial } from './dressMaterials';
import { Masonry, greened, type P3, type Tone } from './Masonry';
import type { Station } from './routePlan';
import { noise } from './West';
import type { World } from './World';
import type { Joint } from './waysGround';

/** Slopes gentler than this are paved as a ramp, steeper ones have steps. */
const RAMP = 0.1;
const KERB = 0.18, JOINT = 0.012;
/** Beyond this the single stones are no longer drawn, only the ribbon under them. */
export const DETAIL = 120;
const SECTION = 12;

/** Granite as it is quarried for paths like this: mostly blue-grey, some warmer, some paler. */
export const TONES: Tone[] = [[0.72, 0.75, 0.75], [0.8, 0.79, 0.75], [0.62, 0.66, 0.67], [0.84, 0.78, 0.69], [0.76, 0.74, 0.68], [0.56, 0.59, 0.59], [0.88, 0.85, 0.79], [0.7, 0.68, 0.62]];

/** Field stones of the forest: browner and greener, no two alike. The less green in a colour, the more moss settles on it. */
const WILD: Tone[] = [[0.7, 0.68, 0.6], [0.8, 0.75, 0.66], [0.58, 0.59, 0.54], [0.86, 0.8, 0.7], [0.66, 0.6, 0.52], [0.52, 0.52, 0.48], [0.78, 0.76, 0.7], [0.64, 0.66, 0.62], [0.92, 0.86, 0.76]];
/** The same by the sea: bleached and warm, laid in sand, with only a little green on them. */
export const SHORE = { tones: [[0.94, 0.86, 0.73], [0.86, 0.79, 0.67], [1, 0.93, 0.81], [0.79, 0.73, 0.63], [0.9, 0.78, 0.62], [0.73, 0.7, 0.63], [0.97, 0.89, 0.75], [0.83, 0.8, 0.73]] as Tone[], bed: [0.4, 0.33, 0.215] as Tone, far: [0.76, 0.7, 0.58] as Tone, moss: 0.3 };
/** Beyond this the stones of a forest path are only a ribbon. */
export const WILD_DETAIL = 62;
/** Mean distance between two flagstones, and the share of them that make room for a bigger neighbour. */
const FLAG = 0.47, GONE = 0.2;

/** One level tread of a flight: from `d0` to `d1` metres along the way, at the height `y`. */
interface Tread { d0: number; d1: number; y: number; rise: number }

/**
 * A path of dressed stone along a line of stations: slabs in courses between kerbs, steps where it climbs, dry-stone walls
 * where it leaves the ground, posts with chains along the drops. Trail.ts is the way to the summit; the paths of the
 * rainforest (ForestWays.ts) are the same work with field stones in place of squared ones (`wild`).
 */
export class Paving {
  /** first and last station of every paved stretch */
  readonly stretches: [number, number][] = [];
  protected posts: THREE.Matrix4[] = [];
  protected chains: THREE.Matrix4[] = [];
  /** what its walls stand on, where that is not simply the ground (the stone arch between two islands) */
  below: ((x: number, z: number) => number) | null = null;
  /** ends in a terrace: kerb, wall and railing across the end */
  closed = false;
  /** other stone than usual, laid in another ground */
  look: typeof SHORE | null = null;

  constructor(protected world: World, protected S: readonly Station[], protected wild = false, private seed = 77, protected joints: readonly Joint[] = []) {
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
        world.addDeck(p.x, p.z, p.y, q.x, q.z, q.y, half - 0.03, undefined, undefined, this.lap(i), this.lap(i + 1)).solid = true;
      }
      for (let i = a; i <= b; i++) if (S[i].half < 3) world.keepClear(S[i].x, S[i].z, (S[i].half || 1) + 0.35);       // (a square has a tree in it: src/world/village)
    }
  }

  protected lap(i: number): number {
    const S = this.S;
    if (i <= 0 || i >= S.length - 1) return 0.1;
    const turn = Math.acos(THREE.MathUtils.clamp(((S[i].x - S[i - 1].x) * (S[i + 1].x - S[i].x) + (S[i].z - S[i - 1].z) * (S[i + 1].z - S[i].z)) / ((Math.hypot(S[i].x - S[i - 1].x, S[i].z - S[i - 1].z) * Math.hypot(S[i + 1].x - S[i].x, S[i + 1].z - S[i].z)) || 1), -1, 1));
    return Math.min(1, 0.1 + (S[i].half || 0.9) * Math.tan(Math.min(turn, 2) / 2));
  }

  protected rnd(): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return (this.seed >>> 0) / 4294967296; }
  protected tone(f = 1): Tone {
    const list = this.look?.tones ?? (this.wild ? WILD : TONES), t = list[Math.floor(this.rnd() * list.length)], k = f * (0.93 + this.rnd() * 0.14);
    return [Math.min(1, t[0] * k), Math.min(1, t[1] * k), Math.min(1, t[2] * k)];
  }

  /** Which paved stations need a railing: bit 0 on the left, bit 1 on the right. Where the ground drops away, and along steep flights. */
  rails(out: Uint8Array): void {
    const S = this.S, w = this.world, below = this.below ?? ((x: number, z: number) => w.terrainAt(x, z));
    for (const [a, b] of this.stretches) for (const k of [0, 1]) {
      const sg = k ? 1 : -1, on: boolean[] = [];
      for (let i = a; i <= b; i++) {
        const s = S[i], h = s.half || 0.9, at = (l: number) => below(s.x - s.dz * l * sg, s.z + s.dx * l * sg);
        const near = s.y - at(h + 0.6), wide = s.y - Math.min(at(h + 1.1), at(h + 1.8));
        const slope = Math.abs(S[Math.min(b, i + 1)].y - S[Math.max(a, i - 1)].y) / ((Math.min(b, i + 1) - Math.max(a, i - 1)) || 1);
        on.push(near > 0.95 || (wide > 1.5 && near > 0.4) || (slope > 0.62 && near > -0.35));
      }
      const fill = (what: boolean, len: number) => { for (let i = 0; i < on.length; i++) { if (on[i] === what) continue; let q = i; while (q + 1 < on.length && on[q + 1] !== what) q++; if (i > 0 && q < on.length - 1 && q - i + 1 < len || (!what && q - i + 1 < len)) for (let j = i; j <= q; j++) on[j] = what; i = q; } };
      fill(true, 5); fill(false, 5);
      on.forEach((v, i) => { if (v) out[a + i] |= 1 << k; });
    }
  }

  /** Posts and hanging chains. The chain of the model is two metres long: every span stretches it and slants it to fit. */
  railing(assets: GameAssets, dressing: Dressing): void {
    const lots: [string, THREE.Matrix4[], number, number][] = [['railPost', this.posts, 110, 26], ['railChain', this.chains, 55, 14]];
    for (const [asset, at, far, shade] of lots) for (const part of assets.props.get(asset) ?? []) {
      if (!at.length) continue;
      const dm = dressMaterial(part, assets.tex), b = new StaticBatch(at.map((matrix) => ({ geometry: part.lods[0], matrix, far, shade })), dm.mat, false, ['position', 'normal', 'color', 'uv']);
      if (dm.depth) b.customDepthMaterial = dm.depth;
      b.castShadow = true; b.receiveShadow = true;
      dressing.batch(b);
    }
    // from further off a chain is only a line
    if (this.chains.length) {
      const g = thinChain(), o: FoliageOpts = { kind: 'solid', windAmp: 0 }, b = new StaticBatch(this.chains.map((matrix) => ({ geometry: g, matrix, far: 110, shade: 0 })), makePropMaterial(o), false, ['position', 'normal', 'color']);
      b.castShadow = false; b.speck = false;
      dressing.batch(b);
    }
  }

  // ------------------------------------------------------------------ one stretch
  protected pave(ia: number, ib: number, near: BatchItem[], far: Masonry, walls: Masonry, rails: Uint8Array, guard: number[]): void {
    const S = this.S, w = this.world, below = this.below ?? ((x: number, z: number) => w.surfaceTerrainAt(x, z)), d0 = S[ia].dist, d1 = S[ib].dist;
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
      if (this.beyond(pt((a + b) / 2, 0, 0))) return;
      count = this.wild ? 2 + (this.rnd() < 0.25 ? 1 : 0) : Math.max(2, Math.round(count * inner / 0.85));
      let cuts: number[] = [];
      for (let tries = 0; tries < 6; tries++) {      // no joint runs on into the next course
        cuts = [];
        for (let k = 1; k < count; k++) cuts.push(-inner + 2 * inner * (k + (this.rnd() - 0.5) * 0.55) / count);
        if (cuts.every((c) => last.every((q) => Math.abs(c - q) > 0.1))) break;
      }
      last = cuts;
      const ls = [-inner, ...cuts, inner], j = JOINT / 2;
      for (let k = 0; k < ls.length - 1; k++) {
        const wob = () => (this.rnd() - 0.5) * (this.wild ? 0.05 : 0.012), up = (this.rnd() - 0.5) * 0.008, tip = (this.rnd() - 0.5) * 0.008;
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
      if (this.wild) { this.flags(a, b, Y, H, pt, part); return; }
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
        for (let d = Math.floor(a * 4); d <= Math.ceil(b * 4); d++) lift.set(d, Math.max(lift.get(d) ?? 0, (levels[Math.min(i + 1, levels.length - 1)] - levels[Math.max(0, i - 1)]) * k / 4));
        course(cutNose[0], cutNose[1], Yt, rise + 0.07, this.rnd() < 0.55 ? 2 : 3, 0.02, 0.38);
        if (run > 0.62) {      // behind the edge stone a broad step is paved like the rest
          if (this.wild) { this.flags(rest[0], rest[1], Yt, H, pt, part); continue; }
          const n = Math.max(1, Math.round((rest[1] - rest[0]) / 0.48));
          for (let q = 0; q < n; q++) course(rest[0] + (rest[1] - rest[0]) * q / n, rest[0] + (rest[1] - rest[0]) * (q + 1) / n, Yt, 0.07, this.rnd() < 0.5 ? 4 : 3, 0.012, 0.42);
        }
      }
      done = f.d1;
    }
    flat(done, d1);

    // ---- kerbs: long stones, sloping with the way; beside steps they run along the noses
    const over = (d: number) => { let m = 0; for (let k = -2; k <= 2; k++) m = Math.max(m, lift.get(Math.round(d * 4) + k) ?? 0); return m; };
    const kerbTop = (d: number) => Y(d) + 0.045 + over(d);
    if (this.wild) this.edging(d0, d1, kerbTop, H, pt, part);
    else for (const sd of [-1, 1]) {
      let d = d0;
      while (d1 - d > 0.02) {
        let l = 0.75 + this.rnd() * 0.45;
        if (d1 - d - l < 0.45) l = d1 - d;
        const a = d + 0.005, b = d + l - 0.005, mid = (a + b) / 2, rim: P3[] = [];
        const o = (q: number, k: number) => pt(q, sd * (H(q) - KERB * k), kerbTop(q));
        rim.push(o(a, 0), o(mid, 0), o(b, 0), o(b, 1), o(mid, 1), o(a, 1));
        part(mid).slab(rim, 0.3, this.tone(0.96), 0.018, 0.5);
        d += l;
      }
    }

    // ---- the bed under the slabs, dark, so that the joints read; and the ribbon that stands for all of it from afar
    const STEP = 0.5, m = Math.ceil((d1 - d0) / STEP), EARTH: Tone = this.look ? this.look.bed : this.wild ? [0.13, 0.15, 0.055] : [0.2, 0.19, 0.14], FAR: Tone = this.look ? this.look.far : this.wild ? [0.55, 0.54, 0.45] : [0.68, 0.67, 0.63];
    for (let i = 0; i < m; i++) {
      const a = d0 + (d1 - d0) * i / m, b = d0 + (d1 - d0) * (i + 1) / m, mid = (a + b) / 2, ha = H(a) - 0.02, hb = H(b) - 0.02;
      const sink = (d: number) => over(d) * 2 + 0.035;
      this.sheet(part(mid), [pt(a, -ha, Y(a) - sink(a)), pt(a, ha, Y(a) - sink(a)), pt(b, hb, Y(b) - sink(b)), pt(b, -hb, Y(b) - sink(b))], EARTH);
    }
    for (let i = ia; i < ib; i++) {
      const a = S[i].dist, b = S[i + 1].dist, ha = H(a) - 0.03, hb = H(b - 1e-3) - 0.03, f = 0.92 + this.rnd() * 0.12, tone: Tone = [FAR[0] * f, FAR[1] * f, FAR[2] * f];
      const ya = Y(a) - 0.05 - over(a) * 2, yb = Y(b) - 0.05 - over(b) * 2;
      const c = [pt(a, -ha, ya), pt(a, ha, ya), pt(b, hb, yb), pt(b, -hb, yb)];
      this.sheet(far, c, tone);
      if (this.beyond(c[0]) || this.beyond(c[1])) continue;
      const low = (p: P3): P3 => [p[0], Math.min(p[1] - 0.05, below(p[0], p[2]) - 0.3), p[2]];
      if (c[0][1] - low(c[0])[1] > 0.35 || c[3][1] - low(c[3])[1] > 0.35) far.quad(low(c[0]), c[0], c[3], low(c[3]), [tone[0] * 0.8, tone[1] * 0.8, tone[2] * 0.8]);
      if (c[1][1] - low(c[1])[1] > 0.35 || c[2][1] - low(c[2])[1] > 0.35) far.quad(low(c[2]), c[2], c[1], low(c[1]), [tone[0] * 0.8, tone[1] * 0.8, tone[2] * 0.8]);
    }

    // ---- walls: level courses of rough stone from the ground up to the kerb, wherever the path stands above the ground
    const COURSE = 0.25;
    for (const sd of [-1, 1]) {
      const out = (d: number) => H(d) - 0.015;
      const ground = (d: number) => { const p = pt(d, sd * (out(d) + 0.06), 0); return below(p[0], p[2]); };
      const roof = (d: number) => kerbTop(d) - 0.26;
      const n = Math.ceil((d1 - d0) / 0.25), g: number[] = [], r: number[] = [], D = (i: number) => d0 + (d1 - d0) * i / n;
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i <= n; i++) { g.push(ground(D(i))); r.push(roof(D(i))); if (r[i] > g[i]) { lo = Math.min(lo, g[i]); hi = Math.max(hi, r[i]); } }
      if (hi === -Infinity) continue;
      const val = (a: number[], d: number) => { const q = THREE.MathUtils.clamp((d - d0) / (d1 - d0) * n, 0, n - 1e-6), i = Math.floor(q); return a[i] + (a[i + 1] - a[i]) * (q - i); };
      // beside steep field-stone steps level courses would only show as thin crooked plates: there one row of big stones carries
      // the edge, each lying with the slope and sunk deep into it
      const footed = (d: number) => this.wild && Math.abs(kerbTop(Math.min(d1, d + 0.7)) - kerbTop(Math.max(d0, d - 0.7))) > 0.22 && val(r, d) - val(g, d) < 0.75;
      for (let d = d0; d1 - d > 0.12;) {
        const l = Math.min(d1 - d, 0.34 + this.rnd() * 0.42), mid = d + l / 2, a = l / 2 + 0.012, high = val(r, mid) - val(g, mid);
        d += l;
        if (!footed(mid) || high < -0.12) continue;
        const rim: P3[] = [], far = 0.03 + this.rnd() * 0.1, lean = (this.rnd() - 0.5) * 0.06, lift = this.rnd() * 0.05;
        for (const [u, v] of [[-1, 0], [-0.86, 0.8], [-0.2, 1], [0.6, 0.94], [1, 0.4], [1, 0]]) {
          const q = THREE.MathUtils.clamp(mid + a * u, d0, d1);
          rim.push(pt(q, sd * (v ? out(q) + far * v * (0.85 + this.rnd() * 0.2) : out(q) - 0.2), roof(q) + 0.05 + lift + lean * u - 0.05 * v));
        }
        const at = pt(mid, sd * out(mid), 0);
        part(mid).slab(rim, Math.max(0.3, high + 0.45), greened(this.tone(0.86), 0.5 * noise(at[0], at[2], 1.3, 53)), 0.04, 0.3);
      }
      for (let c = Math.floor(lo / COURSE) - 1; c * COURSE < hi; c++) {
        const y0 = c * COURSE, y1 = y0 + COURSE;
        for (let d = d0 - (c & 1) * 0.2; d < d1 - 0.01;) {
          const l = 0.32 + this.rnd() * 0.36, a = Math.max(d0, d), b = Math.min(d1, d + l);
          d += l;
          if (b - a < 0.05 || footed((a + b) / 2)) continue;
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

    // ---- railings: a post about every two metres on the kerb, from the first to the last station that needs one
    for (const [bit, sd] of [[1, -1], [2, 1]] as const) for (let i = ia; i <= ib; i++) {
      if (!(rails[i] & bit)) continue;
      let k = i;
      while (k < ib && rails[k + 1] & bit) k++;
      const a = Math.max(S[i].dist, d0 + 0.12), b = Math.min(S[k].dist, d1 - 0.12), n = Math.max(1, Math.round((b - a) / 2));
      i = k;
      if (b - a < 1.2) continue;
      let prev: P3 | null = null;
      for (let q = 0; q <= n; q++) {
        const d = a + (b - a) * q / n, p = pt(d, sd * (H(d) - KERB / 2 - 0.005), kerbTop(d) - 0.03), e = pt(d + 0.05, sd * (H(d) - KERB / 2), 0), f = pt(d - 0.05, sd * (H(d) - KERB / 2), 0);
        this.posts.push(new THREE.Matrix4().makeRotationY(Math.atan2(-(e[2] - f[2]), e[0] - f[0])).setPosition(p[0], p[1], p[2]));
        fence(guard, [p[0] - 0.08, p[1], p[2]], [p[0] + 0.08, p[1], p[2]], 0, 1.05, 0.08);
        if (prev) {
          const dx = p[0] - prev[0], dy = p[1] - prev[1], dz = p[2] - prev[2], l = Math.hypot(dx, dz);
          this.chains.push(new THREE.Matrix4().set(dx / 2, 0, -dz / l, prev[0], dy / 2, 1, 0, prev[1], dz / 2, 0, dx / l, prev[2], 0, 0, 0, 1));
          fence(guard, prev, p, 0.12, 0.92, 0.035);
        }
        prev = p;
      }
    }

    // ---- the end of a terrace: kerb, wall and railing across it
    if (this.closed) {
      const m = parts[sections - 1], h = H(d1), y = kerbTop(d1), [, e] = find(d1), n = Math.max(2, Math.round(h * 2 / 0.9)), at = (k: number) => -h + 2 * h * k / n;
      for (let k = 0; k < n; k++) m.slab([pt(d1, at(k) + 0.005, y), pt(d1, at(k + 1) - 0.005, y), pt(d1, at(k + 1) - 0.005, y), pt(d1, at(k) + 0.005, y)].map((p, q): P3 => { const f = q < 2 ? 0.02 : KERB; return [p[0] + e.dx * f, p[1], p[2] + e.dz * f]; }), 0.3, this.tone(0.96), 0.018, 0.5);
      const out = KERB - 0.015, wide = h - 0.015, foot = (l: number) => { const p = pt(d1, l, 0); return below(p[0] + e.dx * (out + 0.06), p[2] + e.dz * (out + 0.06)); }, low = Math.min(...[-1, -0.5, 0, 0.5, 1].map((k) => foot(h * k)));
      const face = (l: number, v: number): P3 => { const p = pt(d1, l, v); return [p[0] + e.dx * out, v, p[2] + e.dz * out]; }, top = y - 0.26;
      for (let c = Math.floor(low / COURSE) - 1; c * COURSE < top; c++) for (let l = -wide - (c & 1) * 0.2; l < wide - 0.01;) {
        const w = 0.32 + this.rnd() * 0.36, a = Math.max(-wide, l), b = Math.min(wide, l + w), y0 = c * COURSE, y1 = Math.min(top, y0 + COURSE);
        l += w;
        if (b - a < 0.05 || y1 < Math.min(foot(a), foot(b)) - 0.12 || y1 - y0 < 0.02) continue;
        m.face(face(b - 0.007, y0 + 0.007), face(a + 0.007, y0 + 0.007), face(a + 0.007, y1 - 0.007), face(b - 0.007, y1 - 0.007), e.dx, e.dz, 0.02 + this.rnd() * 0.035, this.tone(0.9));
      }
      // the side walls stop at the last station: a stone in every course closes the corner
      for (const sd of [-1, 1]) {
        const edge = (f: number, v: number): P3 => { const p = pt(d1, sd * wide, v); return [p[0] + e.dx * f, v, p[2] + e.dz * f]; }, o = pt(d1, 0, 0), q = pt(d1, sd, 0), ox = q[0] - o[0], oz = q[2] - o[2];
        for (let c = Math.floor(low / COURSE) - 1; c * COURSE < top; c++) {
          const y0 = c * COURSE + 0.007, y1 = Math.min(top, (c + 1) * COURSE) - 0.007;
          if (y1 - y0 < 0.01) continue;
          const A = edge(0.004, y0), B = edge(out, y0), C = edge(out, y1), D = edge(0.004, y1);
          if (sd > 0) m.face(A, B, C, D, ox, oz, 0.025 + this.rnd() * 0.02, this.tone(0.9)); else m.face(B, A, D, C, ox, oz, 0.025 + this.rnd() * 0.02, this.tone(0.9));
        }
        for (const to of [m, walls]) { const A = edge(-0.01, low - 0.3), B = edge(out, low - 0.3), C = edge(out, top), D = edge(-0.01, top); if (sd > 0) to.quad(A, B, C, D, EARTH); else to.quad(B, A, D, C, EARTH); }
      }
      for (const to of [m, walls]) to.quad(face(wide, low - 0.3), face(-wide, low - 0.3), face(-wide, top), face(wide, top), EARTH);
      const posts = Math.round(h), rail = (l: number): P3 => { const p = pt(d1, l, y - 0.03); return [p[0] + e.dx * KERB / 2, p[1], p[2] + e.dz * KERB / 2]; };
      for (let k = 0; k <= posts; k++) {
        const p = rail(-h + 0.09 + (2 * h - 0.18) * k / posts), q = k ? rail(-h + 0.09 + (2 * h - 0.18) * (k - 1) / posts) : null;
        this.posts.push(new THREE.Matrix4().makeRotationY(Math.atan2(-e.dx, -e.dz)).setPosition(p[0], p[1], p[2]));
        fence(guard, [p[0] - 0.08, p[1], p[2]], [p[0] + 0.08, p[1], p[2]], 0, 1.05, 0.08);
        if (!q) continue;
        const dx = p[0] - q[0], dz = p[2] - q[2], l = Math.hypot(dx, dz);
        this.chains.push(new THREE.Matrix4().set(dx / 2, 0, -dz / l, q[0], 0, 1, 0, q[1], dz / 2, 0, dx / l, q[2], 0, 0, 0, 1));
        fence(guard, q, p, 0.12, 0.92, 0.035);
      }
    }

    for (const p of parts) if (!p.empty) near.push({ geometry: p.geometry(), matrix: new THREE.Matrix4(), far: this.wild ? WILD_DETAIL : DETAIL, shade: this.wild ? 18 : 45 });
  }

  /** Builds every stretch into the lists given: sections of stone, the ribbon for the distance, what collides. */
  lay(near: BatchItem[], far: Masonry, walls: Masonry, rails: Uint8Array, guard: number[]): void { for (const [a, b] of this.stretches) this.pave(a, b, near, far, walls, rails, guard); }
  /** Takes over the posts and chains of another path, so that all of them are drawn together. */
  adoptRails(o: Paving): void { this.posts.push(...o.posts); this.chains.push(...o.chains); o.posts.length = 0; o.chains.length = 0; }

  // ------------------------------------------------------------------ field stones
  /** Is this point past the line where another path begins? */
  protected beyond(p: P3, by = 0): boolean { return this.joints.some((j) => Math.hypot(p[0] - j.x, p[2] - j.z) < 6 && (p[0] - j.x) * j.nx + (p[2] - j.z) * j.nz < by); }

  /** A flat piece of ground cover, as far as it is this path's own. */
  private sheet(m: Masonry, c: P3[], tone: Tone): void {
    let p = c;
    for (const j of this.joints) if (p.length && Math.hypot(p[0][0] - j.x, p[0][2] - j.z) < 6) p = cutOff(p, j);
    for (let i = 1; i + 1 < p.length; i += 2) m.quad(p[0], p[i], p[i + 1], p[i + 2] ?? p[i + 1], tone);
  }

  /** Flagstones as they were found, fitted to each other: every stone reaches half way to its neighbours. */
  private flags(a: number, b: number, yOf: (d: number) => number, H: (d: number) => number, pt: (d: number, l: number, y: number) => P3, part: (d: number) => Masonry): void {
    const JOIN = 0.013, wide = H((a + b) / 2) - KERB - 0.01;
    const seed = (i: number, k: number): [number, number] | null => dice(i, k, 1) < GONE && (i + k) % 2 === 0 ? null : [(i + 0.5 + (dice(i, k, 2) - 0.5) * 0.8) * FLAG, (k + 0.5 + (dice(i, k, 3) - 0.5) * 0.8) * FLAG];
    const across = Math.ceil(wide / FLAG);
    for (let i = Math.floor(a / FLAG) - 3; i <= Math.ceil(b / FLAG) + 2; i++) for (let k = -across - 3; k <= across + 2; k++) {
      const c = seed(i, k);
      if (!c) continue;
      let cell: [number, number][] = [[a + JOIN, -wide], [b - JOIN, -wide], [b - JOIN, wide], [a + JOIN, wide]];
      for (let p = -3; p <= 3 && cell.length; p++) for (let q = -3; q <= 3 && cell.length; q++) {
        const o = p || q ? seed(i + p, k + q) : null;
        if (!o) continue;
        const nx = o[0] - c[0], nz = o[1] - c[1], l = Math.hypot(nx, nz);
        cell = cutBy(cell, nx / l, nz / l, ((o[0] + c[0]) / 2 * nx + (o[1] + c[1]) / 2 * nz) / l - JOIN);
      }
      if (cell.length < 3) continue;
      // sharp corners have long gone
      const blunt: [number, number][] = [];
      cell.forEach((v, n) => {
        const u = cell[(n + cell.length - 1) % cell.length], w = cell[(n + 1) % cell.length], lu = Math.hypot(u[0] - v[0], u[1] - v[1]) || 1, lw = Math.hypot(w[0] - v[0], w[1] - v[1]) || 1;
        const cos = ((u[0] - v[0]) * (w[0] - v[0]) + (u[1] - v[1]) * (w[1] - v[1])) / (lu * lw), r = 0.045;
        if (lu < 0.03) return;
        if (cos > -0.45 && lu > r * 2.2 && lw > r * 2.2) blunt.push([v[0] + (u[0] - v[0]) / lu * r, v[1] + (u[1] - v[1]) / lu * r], [v[0] + (w[0] - v[0]) / lw * r, v[1] + (w[1] - v[1]) / lw * r]);
        else blunt.push(v);
      });
      if (blunt.length < 3) continue;
      let size = 0, md = 0, ml = 0;
      blunt.forEach((v, n) => { const w = blunt[(n + 1) % blunt.length]; size += (v[0] * w[1] - w[0] * v[1]) / 2; md += v[0] / blunt.length; ml += v[1] / blunt.length; });
      if (Math.abs(size) < 0.012) continue;
      const up = (dice(i, k, 4) - 0.5) * 0.012, tx = (dice(i, k, 5) - 0.5) * 0.03, tz = (dice(i, k, 6) - 0.5) * 0.03;
      let rim = blunt.map(([d, l]) => pt(d, l, yOf(d) + up + (d - md) * tx + (l - ml) * tz));
      for (const j of this.joints) if (rim.length && Math.hypot(rim[0][0] - j.x, rim[0][2] - j.z) < 6) rim = cutOff(rim, j);
      if (rim.length > 2) part(md).flag(rim, this.tone(), 0.02, 0.035, (p) => 0.75 * (this.look?.moss ?? 1) * THREE.MathUtils.smoothstep(noise(p[0], p[2], 1.7, 41) * 0.65 + noise(p[0], p[2], 0.45, 43) * 0.35, 0.5, 0.78));
    }
  }

  /** Rounded stones set along both sides, some higher, some lower. */
  private edging(d0: number, d1: number, top: (d: number) => number, H: (d: number) => number, pt: (d: number, l: number, y: number) => P3, part: (d: number) => Masonry): void {
    for (const sd of [-1, 1]) for (let d = d0 + this.rnd() * 0.1; d1 - d > 0.16;) {
      // mostly long low ones, now and then a small one or a stout one
      const roll = this.rnd(), l = Math.min(d1 - d, roll < 0.25 ? 0.16 + this.rnd() * 0.12 : 0.3 + this.rnd() * this.rnd() * 0.5), mid = d + l / 2, deep = 0.13 + this.rnd() * 0.12, h = roll > 0.9 ? 0.06 : -0.02 + this.rnd() * 0.05;
      d += l + 0.008 + this.rnd() * 0.02;
      const c = pt(mid, sd * H(mid), 0);
      if (this.beyond(c, 0.1) || this.gaps.some((g) => Math.hypot(g.x - c[0], g.z - c[2]) < g.r)) continue;
      const rim: P3[] = [], a = l / 2, out = 0.012 + this.rnd() * 0.03, slant = (this.rnd() - 0.5) * 0.05;
      for (const [u, v] of [[-1, 0.2], [-0.7, 0.85], [0.45, 1], [0.97, 0.5], [0.9, -0.55], [0.3, -1], [-0.6, -0.85], [-0.97, -0.4]]) {
        const q = mid + a * u * (0.9 + this.rnd() * 0.1), o = H(mid) - KERB / 2 + (deep / 2) * v * (0.8 + this.rnd() * 0.24) + out;
        rim.push(pt(q, sd * o, top(q) + h + slant * u - 0.03 * v * v * (v > 0 ? 1 : 0.4)));
      }
      const m = 0.6 * (this.look?.moss ?? 1) * THREE.MathUtils.smoothstep(noise(c[0], c[2], 1.3, 47), 0.4, 0.8);
      part(mid).slab(rim, 0.3, greened(this.tone(0.9), m), 0.036, 0.34);
    }
  }

  /** Places where the edging is left out because another path begins there. */
  readonly gaps: { x: number; z: number; r: number }[] = [];
}

/** Repeatable noise, 0..1, for the stone in column `i`, row `k`. */
function dice(i: number, k: number, n: number): number { const s = Math.sin(i * 127.1 + k * 311.7 + n * 74.7) * 43758.5453; return s - Math.floor(s); }

/** What is left of a convex shape on the near side of the line n·p = d. */
function cutBy(p: [number, number][], nx: number, nz: number, d: number): [number, number][] {
  const out: [number, number][] = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], u = a[0] * nx + a[1] * nz - d, v = b[0] * nx + b[1] * nz - d;
    if (u <= 0) out.push(a);
    if (u < 0 !== v < 0 && u !== v) { const t = u / (u - v); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  });
  return out;
}
function cutOff(p: P3[], j: Joint): P3[] {
  const out: P3[] = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], u = (a[0] - j.x) * j.nx + (a[2] - j.z) * j.nz, v = (b[0] - j.x) * j.nx + (b[2] - j.z) * j.nz;
    if (u >= 0) out.push(a);
    if (u < 0 !== v < 0 && u !== v) { const t = u / (u - v); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); }
  });
  return out;
}

/** An upright slab from a to b, between `lo` and `hi` above both, `r` thick to each side: what a railing collides as. */
function fence(out: number[], a: P3, b: P3, lo: number, hi: number, r: number): void {
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = -(b[2] - a[2]) / l * r, nz = (b[0] - a[0]) / l * r;
  const c = [a, b].flatMap((p) => [[1, lo], [1, hi], [-1, hi], [-1, lo]].map(([s, y]) => [p[0] + nx * s, p[1] + y, p[2] + nz * s]));
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; for (const v of [i, j, j + 4, i, j + 4, i + 4]) out.push(...c[v]); }
  for (const v of [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6]) out.push(...c[v]);
}

/** Two plain hanging lines in the middle of the links of `railChain` (scenery_trail.py). */
function thinChain(): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], col: number[] = [], idx: number[] = [], R = 0.007, N = 6;
  for (const [y0, sag] of [[0.78, 0.13], [0.42, 0.1]]) for (let i = 0; i <= N; i++) {
    const t = i / N, x = 0.09 + 1.82 * t, y = y0 - sag * 4 * t * (1 - t), base = pos.length / 3;
    for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2 + Math.PI / 2, c = Math.cos(a), s = Math.sin(a); pos.push(x, y + s * R, c * R); nrm.push(0, s, c); col.push(0.04, 0.035, 0.03); }
    if (i < N) for (let k = 0; k < 3; k++) { const j = (k + 1) % 3; idx.push(base + k, base + k + 3, base + j, base + j, base + k + 3, base + j + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
