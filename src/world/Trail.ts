import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { StaticBatch, type BatchItem } from '../render/StaticBatch';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../render/materials';
import type { Dressing } from './Dressing';
import { dressMaterial } from './dressMaterials';
import { Masonry, type P3, type Tone } from './Masonry';
import type { RoutePlan, Station } from './routePlan';
import { TrailSide } from './TrailSide';
import type { World } from './World';

/** Another path laid in the same stone, away from the trail: see `lay`. */
interface Way { S: Station[]; ground: (x: number, z: number) => number; rails: Uint8Array; /** ends in a terrace: kerb, wall and railing across the end */ closed: boolean }

/** Slopes gentler than this are paved as a ramp, steeper ones have steps. */
const RAMP = 0.1;
const KERB = 0.18, JOINT = 0.012;
/** Beyond this the single stones are no longer drawn, only the ribbon under them. */
const DETAIL = 120;
const SECTION = 12;

/** Granite as it is quarried for paths like this: mostly blue-grey, some warmer, some paler. */
export const TONES: Tone[] = [[0.72, 0.75, 0.75], [0.8, 0.79, 0.75], [0.62, 0.66, 0.67], [0.84, 0.78, 0.69], [0.76, 0.74, 0.68], [0.56, 0.59, 0.59], [0.88, 0.85, 0.79], [0.7, 0.68, 0.62]];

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
  /** what stands beside it */
  readonly side: TrailSide;
  private seed = 77;
  /** the first metres of the paths that leave it, laid in stone down (or up) to the ground they run on */
  private spurs: { station: number; sd: number; at: P3[] }[] = [];
  private posts: THREE.Matrix4[] = [];
  private chains: THREE.Matrix4[] = [];
  private ways: Way[] = [];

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
      this.floor(S, a, b);
    }
    for (const p of world.meta.paths) if (p.id !== 'main' && p.id !== 'summit') for (const pts of [p.pts, p.pts.slice().reverse()]) this.spur(pts.map((q) => [q[0], q[2]]));
    this.side = new TrailSide(world, plan);
  }

  /** What one walks on between the stations `a` and `b`. */
  private floor(S: Station[], a: number, b: number): void {
    for (let i = a; i < b; i++) {
      const p = S[i], q = S[i + 1], half = Math.max(p.half, q.half);
      this.world.addDeck(p.x, p.z, p.y, q.x, q.z, q.y, half - 0.03, undefined, undefined, lap(S, i), lap(S, i + 1));
    }
    for (let i = a; i <= b; i++) this.world.keepClear(S[i].x, S[i].z, (S[i].half || 1) + 0.35);
  }

  /**
   * Lay another path in the same stone (the islands off the bay). It is drawn together with the trail and costs no draw
   * call of its own. `ground`: what its walls stand on; `bridge`: the stations with a railing on both sides in any case;
   * `open`: places [x, z, r] where something joins and no railing stands; `closed`: it ends in a terrace with a railing
   * all round. Call before the plants are placed.
   */
  lay(S: Station[], ground: Way['ground'], bridge: [number, number] | null, open: number[][] = [], closed = false): void {
    const rails = new Uint8Array(S.length), last = S.length - 1;
    this.floor(S, 0, last);
    this.railsAlong(S, 0, last, ground, rails);
    if (bridge) for (let i = bridge[0]; i <= bridge[1]; i++) rails[i] = 3;
    for (const [x, z, r] of open) S.forEach((s, i) => { if (Math.hypot(x - s.x, z - s.z) < r) rails[i] &= ~((z - s.z) * s.dx - (x - s.x) * s.dz > 0 ? 2 : 1); });
    if (closed) { let k = last; while (k > 0 && S[k - 1].half > S[last].half - 0.05) k--; for (; k <= last; k++) rails[k] = 3; }
    this.ways.push({ S, ground, rails, closed });
  }

  /** A path that begins on the trail: slabs from the kerb out to where the ground has come level with them. */
  spur(line: [number, number][], whole = false): void {
    const S = this.plan.stations, w = this.world;
    let i = 0;
    for (let k = 0; k < S.length; k++) if (Math.hypot(S[k].x - line[0][0], S[k].z - line[0][1]) < Math.hypot(S[i].x - line[0][0], S[i].z - line[0][1])) i = k;
    const s = S[i];
    if (!s.half || Math.hypot(s.x - line[0][0], s.z - line[0][1]) > 2.5 || line.length < 2) return;
    const fine: P3[] = [];
    let from = Infinity, walked = 0;
    for (let k = 0; k + 1 < line.length && walked < 9; k++) {
      const [ax, az] = line[k], [bx, bz] = line[k + 1], l = Math.hypot(bx - ax, bz - az) || 1;
      for (let t = 0; t < l && walked < 9; t += 0.12, walked += 0.12) {
        const x = ax + (bx - ax) * t / l, z = az + (bz - az) * t / l, off = Math.abs((x - s.x) * -s.dz + (z - s.z) * s.dx);
        if (off < s.half - 0.04 && from === Infinity) continue;
        if (from === Infinity) from = walked;
        fine.push([x, w.terrainAt(x, z), z]);
      }
    }
    if (fine.length < (whole ? 5 : 12)) return;
    let n = whole ? fine.length - 1 : 10;
    while (!whole && n < fine.length - 1 && (Math.abs(fine[n][1] + 0.04 - s.y) > 0.3 * n * 0.12)) n++;
    if (n > 58) return;
    const end = Math.max(fine[n][1] + 0.05, whole ? s.y - 0.18 : -Infinity), at = fine.slice(0, n + 1).map(([x, g, z], k): P3 => [x, Math.max(s.y + (end - s.y) * k / n, k > 2 ? g + 0.03 : -Infinity), z]);
    const keep = at.filter((_, k) => k % 4 === 0 || k === n);
    for (let k = 0; k + 1 < keep.length; k++) { const a = keep[k], b = keep[k + 1]; w.addDeck(a[0], a[2], a[1], b[0], b[2], b[1], 0.74, undefined, undefined, 0.1, 0.1); w.keepClear(b[0], b[2], 1.2); }
    this.spurs.push({ station: i, sd: Math.sign((at[n][0] - s.x) * -s.dz + (at[n][2] - s.z) * s.dx) || 1, at: keep });
  }

  private laySpur(at: P3[]): BatchItem {
    const m = new Masonry(), dir = (k: number) => { const a = at[Math.max(0, k - 1)], b = at[Math.min(at.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [(b[0] - a[0]) / l, (b[2] - a[2]) / l]; };
    const p = (k: number, l: number, f = 0): P3 => { const [dx, dz] = dir(k), q = at[k]; return [q[0] - dz * l + dx * f, q[1], q[2] + dx * l + dz * f]; };
    for (let k = 0; k + 1 < at.length; k++) {
      const c = (this.rnd() - 0.5) * 0.4, cuts = this.rnd() < 0.4 ? [-0.8, -0.27 + c * 0.4, 0.27 + c * 0.4, 0.8] : [-0.8, c, 0.8];
      for (let q = 0; q + 1 < cuts.length; q++) m.slab([p(k, cuts[q] + 0.006, 0.006), p(k, cuts[q + 1] - 0.006, 0.006), p(k + 1, cuts[q + 1] - 0.006, -0.006), p(k + 1, cuts[q] + 0.006, -0.006)], q === 0 || q === cuts.length - 2 ? 0.8 : 0.1, this.tone(), 0.014, 0.45);
    }
    return { geometry: m.geometry(), matrix: new THREE.Matrix4(), far: DETAIL, shade: 30 };
  }

  /** Which paved stations need a railing: bit 0 on the left, bit 1 on the right. Where the ground drops away, and along steep flights. */
  rails(out: Uint8Array): void {
    const S = this.plan.stations, w = this.world;
    for (const [a, b] of this.stretches) this.railsAlong(S, a, b, (x, z) => w.terrainAt(x, z), out);
    for (const p of this.spurs) for (let i = Math.max(0, p.station - 5); i <= p.station + 5; i++) {
      const s = S[i];
      if (p.at.slice(0, 3).some((q) => Math.abs((q[0] - s.x) * s.dx + (q[2] - s.z) * s.dz) < 1.35)) out[i] &= ~(p.sd > 0 ? 2 : 1);
    }
  }

  private railsAlong(S: Station[], a: number, b: number, ground: Way['ground'], out: Uint8Array): void {
    for (const k of [0, 1]) {
      const sg = k ? 1 : -1, on: boolean[] = [];
      for (let i = a; i <= b; i++) {
        const s = S[i], h = s.half || 0.9, at = (l: number) => ground(s.x - s.dz * l * sg, s.z + s.dx * l * sg);
        const near = s.y - at(h + 0.6), wide = s.y - Math.min(at(h + 1.1), at(h + 1.8));
        const slope = Math.abs(S[Math.min(b, i + 1)].y - S[Math.max(a, i - 1)].y) / ((Math.min(b, i + 1) - Math.max(a, i - 1)) || 1);
        on.push(near > 0.95 || (wide > 1.5 && near > 0.4) || (slope > 0.62 && near > -0.35));
      }
      const fill = (what: boolean, len: number) => { for (let i = 0; i < on.length; i++) { if (on[i] === what) continue; let q = i; while (q + 1 < on.length && on[q + 1] !== what) q++; if (i > 0 && q < on.length - 1 && q - i + 1 < len || (!what && q - i + 1 < len)) for (let j = i; j <= q; j++) on[j] = what; i = q; } };
      fill(true, 5); fill(false, 5);
      on.forEach((v, i) => { if (v) out[a + i] |= 1 << k; });
    }
  }

  private rnd(): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return (this.seed >>> 0) / 4294967296; }
  private tone(f = 1): Tone {
    const t = TONES[Math.floor(this.rnd() * TONES.length)], k = f * (0.93 + this.rnd() * 0.14);
    return [Math.min(1, t[0] * k), Math.min(1, t[1] * k), Math.min(1, t[2] * k)];
  }

  build(assets: GameAssets, dressing: Dressing, rails: Uint8Array): void {
    const tex = assets.tex;
    const opts: FoliageOpts = { kind: 'tri-stone', windAmp: 0, barkTex: tex.stone_c, barkNormal: tex.stone_n, barkScale: 0.5, cutaway: false };
    const mat = makePropMaterial(opts), depth = makeDepthMaterial(opts);
    const near: BatchItem[] = [], far = new Masonry(), walls = new Masonry(), guard: number[] = [], w = this.world;
    for (const [a, b] of this.stretches) this.pave(this.plan.stations, a, b, near, far, walls, rails, guard, (x, z) => w.surfaceTerrainAt(x, z));
    const ribbons = [far];
    for (const o of this.ways) { const ribbon = new Masonry(); this.pave(o.S, 0, o.S.length - 1, near, ribbon, walls, o.rails, guard, o.ground, o.closed); ribbons.push(ribbon); }
    for (const p of this.spurs) near.push(this.laySpur(p.at));
    // footings of lamps and distance stones on the slope below the path
    for (const p of this.side.piers) {
      const m = new Masonry(), c = Math.cos(p.yaw), n = Math.sin(p.yaw), rim = (h: number, y: number): P3[] => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => [p.x + c * a * h + n * b * h, y, p.z - n * a * h + c * b * h]);
      m.slab(rim(p.half + 0.03, p.y), 0.11, this.tone(1.05), 0.016, 0.7);
      for (let y = p.y - 0.115; y > p.low; y -= 0.26) m.slab(rim(p.half - this.rnd() * 0.015, y), 0.25, this.tone(0.95), 0.02, 0.5);
      near.push({ geometry: m.geometry(), matrix: new THREE.Matrix4(), far: DETAIL, shade: 30 });
      const box = new Masonry(); box.slab(rim(p.half, p.y), p.y - p.low, [1, 1, 1], 0.001);
      walls.absorb(box);
    }
    const add = (items: BatchItem[], shadow: boolean) => {
      const m = new StaticBatch(items, mat, false, ['position', 'normal', 'color']);
      m.customDepthMaterial = depth; m.castShadow = shadow; m.receiveShadow = true;
      dressing.batch(m);
    };
    add(near, true);
    add(ribbons.map((r) => ({ geometry: r.geometry(), matrix: new THREE.Matrix4(), far: 1e6, shade: 0 })), false);
    dressing.solid('stonePath', walls.solids());
    dressing.solid('stoneRail', guard);
    this.railing(assets, dressing);
    for (const i of this.side.items) dressing.place(i.asset, i.x, i.z, i.yaw, i.o);
    for (const m of this.side.carving.meshes(assets)) dressing.adopt(m, new THREE.Vector3(), 1, 1e9);
    const verts = near.reduce((n, i) => n + i.geometry.getAttribute('position').count, 0), tris = near.reduce((n, i) => n + i.geometry.index!.count / 3, 0);
    if (import.meta.env.DEV) console.info(`[trail] ${this.stretches.length} stretches, ${near.length} sections, ${verts} vertices, ${tris} triangles, ribbon ${far.tris}`);
  }

  /** Posts and hanging chains. The chain of the model is two metres long: every span stretches it and slants it to fit. */
  private railing(assets: GameAssets, dressing: Dressing): void {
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
    if (import.meta.env.DEV) console.info(`[trail] ${this.posts.length} posts, ${this.chains.length} chains, ${this.side.items.length} things beside the path, ${this.side.piers.length} footings`);
  }

  // ------------------------------------------------------------------ one stretch
  private pave(S: Station[], ia: number, ib: number, near: BatchItem[], far: Masonry, walls: Masonry, rails: Uint8Array, guard: number[], below: Way['ground'], closed = false): void {
    const d0 = S[ia].dist, d1 = S[ib].dist;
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
      count = Math.max(2, Math.round(count * inner / 0.85));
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
        const a = d + 0.005, b = d + l - 0.005, mid = (a + b) / 2, rim: P3[] = [];
        const o = (q: number, k: number) => pt(q, sd * (H(q) - KERB * k), kerbTop(q));
        rim.push(o(a, 0), o(mid, 0), o(b, 0), o(b, 1), o(mid, 1), o(a, 1));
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
    if (closed) {
      const m = parts[sections - 1], h = H(d1), y = kerbTop(d1), [, e] = find(d1), n = Math.max(2, Math.round(h * 2 / 0.9)), at = (k: number) => -h + 2 * h * k / n;
      for (let k = 0; k < n; k++) m.slab([pt(d1, at(k) + 0.005, y), pt(d1, at(k + 1) - 0.005, y), pt(d1, at(k + 1) - 0.005, y), pt(d1, at(k) + 0.005, y)].map((p, q): P3 => { const f = q < 2 ? 0.02 : KERB; return [p[0] + e.dx * f, p[1], p[2] + e.dz * f]; }), 0.3, this.tone(0.96), 0.018, 0.5);
      const out = KERB - 0.015, foot = (l: number) => { const p = pt(d1, l, 0); return below(p[0] + e.dx * (out + 0.06), p[2] + e.dz * (out + 0.06)); }, low = Math.min(...[-1, -0.5, 0, 0.5, 1].map((k) => foot(h * k)));
      const face = (l: number, v: number): P3 => { const p = pt(d1, l, v); return [p[0] + e.dx * out, v, p[2] + e.dz * out]; }, top = y - 0.26;
      for (let c = Math.floor(low / COURSE) - 1; c * COURSE < top; c++) for (let l = -h - (c & 1) * 0.2; l < h - 0.01;) {
        const w = 0.32 + this.rnd() * 0.36, a = Math.max(-h, l), b = Math.min(h, l + w), y0 = c * COURSE, y1 = Math.min(top, y0 + COURSE);
        l += w;
        if (b - a < 0.05 || y1 < Math.min(foot(a), foot(b)) - 0.12 || y1 - y0 < 0.02) continue;
        m.face(face(b - 0.007, y0 + 0.007), face(a + 0.007, y0 + 0.007), face(a + 0.007, y1 - 0.007), face(b - 0.007, y1 - 0.007), e.dx, e.dz, 0.02 + this.rnd() * 0.035, this.tone(0.9));
      }
      for (const to of [m, walls]) to.quad(face(h, low - 0.3), face(-h, low - 0.3), face(-h, y), face(h, y), EARTH);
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

    for (const p of parts) if (!p.empty) near.push({ geometry: p.geometry(), matrix: new THREE.Matrix4(), far: DETAIL, shade: 45 });
  }
}

/** How far the floor of one piece reaches into the next, so that the outside of a bend is filled. */
function lap(S: Station[], i: number): number {
  if (i <= 0 || i >= S.length - 1) return 0.1;
  const turn = Math.acos(THREE.MathUtils.clamp(((S[i].x - S[i - 1].x) * (S[i + 1].x - S[i].x) + (S[i].z - S[i - 1].z) * (S[i + 1].z - S[i].z)) / ((Math.hypot(S[i].x - S[i - 1].x, S[i].z - S[i - 1].z) * Math.hypot(S[i + 1].x - S[i].x, S[i + 1].z - S[i].z)) || 1), -1, 1));
  return Math.min(1, 0.1 + (S[i].half || 0.9) * Math.tan(Math.min(turn, 2) / 2));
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
