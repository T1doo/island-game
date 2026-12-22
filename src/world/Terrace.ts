import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import type { BatchItem } from '../render/StaticBatch';
import { Masonry, type P3, type Tone } from './Masonry';
import type { World } from './World';

export type P2 = [number, number];
/** A round place in the paving: its middle and its radius. */
export interface Round { x: number; z: number; r: number }

/** Width of the coping round the edge, height of a course of the walls, how far they lean in for every metre down. */
const RIM = 0.34, WALL = 0.36, BATTER = 0.05;
const TONES: Tone[] = [[0.72, 0.75, 0.75], [0.8, 0.79, 0.75], [0.64, 0.68, 0.69], [0.84, 0.79, 0.7], [0.76, 0.74, 0.68], [0.6, 0.63, 0.63], [0.88, 0.85, 0.79]];

/**
 * A paved terrace on high walls that grow out of the rock: the one on top of the island (Summit.ts) and the one the tea
 * house stands on (isles/TeaHouse.ts). All its work in stone is done in metres from its middle, `edge` being the outline, in the
 * order of the first: down the left side, round by the back. Every part is asked for by itself, so that each terrace can
 * leave out what it does not have.
 */
export class Terrace {
  /** a point well inside the outline */
  readonly mid: P2;
  private yaw: number; private c: number; private s: number;

  constructor(private world: World, readonly o: { x: number; y: number; z: number; yaw?: number }, readonly edge: P2[], mid: P2 = [0, 0], private seed = 4711) {
    this.mid = mid; this.yaw = o.yaw ?? 0; this.c = Math.cos(this.yaw); this.s = Math.sin(this.yaw);
  }

  /** A direction of the terrace in the world. */
  turn(x: number, z: number): P2 { return this.yaw ? [x * this.c + z * this.s, z * this.c - x * this.s] : [x, z]; }
  /** A point of the terrace in the world, `y` metres above its floor. */
  at(p: P2, y = 0): P3 { const [x, z] = this.turn(p[0], p[1]); return [this.o.x + x, this.o.y + y, this.o.z + z]; }

  rnd(): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return (this.seed >>> 0) / 4294967296; }
  tone(f = 1): Tone { const t = TONES[Math.floor(this.rnd() * TONES.length)], k = f * (0.93 + this.rnd() * 0.14); return [Math.min(1, t[0] * k), Math.min(1, t[1] * k), Math.min(1, t[2] * k)]; }

  /** Slabs in courses inside the coping, fitted to the slanting corners, but for those that `hidden` says something else covers. */
  slabs(m: Masonry, hidden: (q: P2[]) => boolean = () => false): void {
    const inner = inset(this.edge, RIM + 0.006);
    const west = Math.min(...this.edge.map((p) => p[0])), east = Math.max(...this.edge.map((p) => p[0]));
    const south = Math.max(...inner.map((p) => p[1])), north = Math.min(...inner.map((p) => p[1]));
    for (let z = north; z < south - 0.02;) {
      let d = 0.5 + this.rnd() * 0.24;
      if (south - z - d < 0.4) d = south - z;
      for (let x = west - 0.2 + this.rnd() * 0.5; x < east + 0.2;) {
        const l = 0.62 + this.rnd() * 0.62, q: P2[] = [[x + 0.006, z + 0.006], [x + l - 0.006, z + 0.006], [x + l - 0.006, z + d - 0.006], [x + 0.006, z + d - 0.006]];
        x += l;
        if (hidden(q)) continue;
        const cut = clip(q, inner);
        if (cut.length < 3 || area(cut) < 0.02) continue;
        const up = (this.rnd() - 0.5) * 0.006;
        m.slab(cut.map((p) => this.at(p, up)), 0.07, this.tone(), 0.011, 0.42);
      }
      z += d;
    }
  }

  /** The coping round the edge; where `way(side, point)` is true it lies level with the floor. */
  coping(m: Masonry, way: (side: number, p: P2) => boolean): void {
    const inner = inset(this.edge, RIM + 0.006);
    for (let i = 0; i < this.edge.length; i++) {
      const a = this.edge[i], b = this.edge[(i + 1) % this.edge.length], a1 = inner[i], b1 = inner[(i + 1) % this.edge.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 1.0);
      const lip = inset(this.edge, -0.09), a0 = lip[i], b0 = lip[(i + 1) % this.edge.length];
      for (let k = 0; k < n; k++) {
        const t0 = k / n + (k ? 0.005 / L : 0), t1 = (k + 1) / n - (k < n - 1 ? 0.005 / L : 0), on = (p: P2, q: P2, t: number): P2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
        const rim = [on(a0, b0, t0), on(a0, b0, t1), on(a1, b1, t1), on(a1, b1, t0)];
        m.slab(rim.map((p) => this.at(p, way(i, [(rim[0][0] + rim[1][0]) / 2, (rim[0][1] + rim[1][1]) / 2]) ? 0 : 0.05)), 0.2, this.tone(1.04), 0.018, 0.6);
      }
    }
  }

  /** Rings of wedge-shaped stones round a middle one, eight of them longer and paler: the points of the compass. */
  rose(m: Masonry, o: Round): void {
    const wedge = (r0: number, r1: number, a0: number, a1: number, y: number, tone: Tone) => {
      const n = Math.max(1, Math.round((a1 - a0) * r1 / 0.3)), rim: P2[] = [];
      for (let k = 0; k <= n; k++) { const a = a0 + (a1 - a0) * k / n; rim.push([o.x + Math.sin(a) * r1, o.z + Math.cos(a) * r1]); }
      for (let k = r0 > 0.02 ? n : -1; k >= 0; k--) { const a = a0 + (a1 - a0) * k / n; rim.push([o.x + Math.sin(a) * r0, o.z + Math.cos(a) * r0]); }
      m.slab(rim.map((p) => this.at(p, y)), 0.09, tone, 0.012, 0.45);
    };
    { const rim: P2[] = []; for (let k = 0; k < 20; k++) rim.push([o.x + Math.sin(k * Math.PI / 10) * 0.33, o.z + Math.cos(k * Math.PI / 10) * 0.33]); m.slab(rim.map((p) => this.at(p, 0.045)), 0.09, [0.95, 0.93, 0.86], 0.02, 0.45); }
    for (const [r0, r1, n, f] of [[0.345, 0.8, 8, 1.06], [0.812, 1.28, 16, 0.86], [1.292, o.r, 24, 1.08]] as const) for (let k = 0; k < n; k++) {
      const g = 0.006 / r1, a = k / n * Math.PI * 2 - Math.PI / n, warm: Tone = [0.95, 0.83, 0.66], point = n === 16 && k % 2 === 0;
      wedge(r0, r1, a + g, a + Math.PI * 2 / n - g, 0.03, n === 8 ? (k % 2 ? [0.52, 0.57, 0.6] : warm) : point ? (k % 4 ? [0.5, 0.55, 0.58] : warm) : this.tone(f));
    }
  }

  /** The bed of a tree: a ring of rough stones filled with earth. */
  bed(m: Masonry, solids: number[], o: Round): void {
    for (let k = 0; k < 11; k++) {
      const a = k / 11 * Math.PI * 2, b = a + Math.PI * 2 / 11 - 0.02, h = 0.3 + this.rnd() * 0.12, r = o.r + this.rnd() * 0.08, i = o.r - 0.26;
      m.slab([[Math.sin(a) * r, Math.cos(a) * r], [Math.sin(b) * r, Math.cos(b) * r], [Math.sin(b) * i, Math.cos(b) * i], [Math.sin(a) * i, Math.cos(a) * i]].map(([p, q]) => this.at([o.x + p, o.z + q], h)), h + 0.03, this.tone(0.95), 0.045, 0.5);
    }
    const disc = (r: number, y: number, into: Masonry, tone: Tone) => { for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2, b = (k + 1) / 10 * Math.PI * 2; into.quad(this.at([o.x, o.z], y), this.at([o.x + Math.sin(a) * r, o.z + Math.cos(a) * r], y), this.at([o.x + Math.sin((a + b) / 2) * r, o.z + Math.cos((a + b) / 2) * r], y), this.at([o.x + Math.sin(b) * r, o.z + Math.cos(b) * r], y), tone); } };
    disc(o.r - 0.2, 0.27, m, [0.3, 0.24, 0.17]);
    { const b = new Masonry(), rim: P2[] = []; for (let k = 0; k < 11; k++) rim.push([o.x + Math.sin(k / 11 * Math.PI * 2) * o.r, o.z + Math.cos(k / 11 * Math.PI * 2) * o.r]); b.slab(rim.map((p) => this.at(p, 0.36)), 0.5, [1, 1, 1], 0.001); b.solids(solids); }
  }

  /** The bed under the slabs, which is also the floor one walks on and all there is of the paving from afar. */
  floor(far: Masonry, solids: number[]): void {
    const c = this.mid;
    for (let i = 0; i < this.edge.length; i++) {
      const a = this.edge[i], b = this.edge[(i + 1) % this.edge.length], k: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      far.quad(this.at(c, -0.05), this.at(b, -0.05), this.at(k, -0.05), this.at(a, -0.05), [0.42, 0.41, 0.37]);
      for (const p of [c, b, a]) solids.push(...this.at(p));
    }
  }

  /** The walls: courses of squared stone from the rock up to the coping, leaning in a little, longer stones at the corners. */
  walls(far: Masonry, solids: number[]): Masonry[] {
    const Y = this.o.y, w = this.world, out: Masonry[] = [], n = this.edge.length, [mx, mz] = this.mid;
    const at = (i: number, t: number, depth: number, back = 0): P3 => {       // a point of side i, `t` 0..1 along it, `depth` below the floor
      const ring = inset(this.edge, 0.02 + back - depth * BATTER), a = ring[i], b = ring[(i + 1) % n];
      return this.at([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], -depth);
    };
    for (let i = 0; i < n; i++) {
      const a = this.edge[i], b = this.edge[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ox = (b[1] - a[1]) / L, oz = -(b[0] - a[0]) / L;
      // (which of the two is outwards)
      const s = ox * ((a[0] + b[0]) / 2 - mx) + oz * ((a[1] + b[1]) / 2 - mz) > 0 ? 1 : -1, [nx, nz] = this.turn(ox * s, oz * s);
      const m = new Masonry(), deep = (t: number) => { let d = 0.4; for (let k = 0; k < 5; k++) { const p = at(i, t, d); d = Math.max(0.3, Y - w.surfaceTerrainAt(p[0], p[2])); } return d; };
      const N = Math.ceil(L / 0.5), D = Array.from({ length: N + 1 }, (_, k) => deep(k / N)), most = Math.max(...D);
      for (let c = 0, d = 0.14; d < most + 0.3; c++, d += WALL) {
        for (let l = 0; l < L - 0.02;) {
          let len = 0.55 + this.rnd() * 0.6;
          if (l === 0) len = c & 1 ? 0.95 : 0.5;                                // the bond at the corner
          if (L - l - len < 0.35) len = L - l;
          const t0 = (l + (l ? 0.006 : 0)) / L, t1 = (l + len - 0.006) / L;
          l += len;
          const ground = Math.max(D[Math.floor(t0 * N)], D[Math.min(N, Math.ceil(t1 * N))]);
          if (d > ground + 0.25) continue;
          const q = [at(i, t0, d + WALL - 0.008), at(i, t1, d + WALL - 0.008), at(i, t1, d + 0.004), at(i, t0, d + 0.004)] as const;
          const proud = 0.02 + this.rnd() * 0.035, t = this.tone(0.88);
          if (s < 0) m.face(q[0], q[1], q[2], q[3], nx, nz, proud, t); else m.face(q[1], q[0], q[3], q[2], nx, nz, proud, t);
        }
      }
      out.push(m);
      for (let k = 0; k < N; k += 2) {                                          // behind the stones, and what a body runs into
        const k1 = Math.min(N, k + 2), base = Math.max(D[k], D[Math.min(N, k + 1)], D[k1]) + 0.6, f = 0.5 + this.rnd() * 0.08, tone: Tone = [f, f * 0.98, f * 0.92];
        const q = [at(i, k / N, base, 0.03), at(i, k1 / N, base, 0.03), at(i, k1 / N, 0.1, 0.03), at(i, k / N, 0.1, 0.03)] as const;
        if (s < 0) far.quad(q[0], q[1], q[2], q[3], tone, 0.75, 1); else far.quad(q[1], q[0], q[3], q[2], tone, 0.75, 1);
        solids.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
      }
    }
    return out;
  }

  /** Posts and carved panels on the coping all the way round. `open(i, a, b)`: the stretches of side `i` that have them, where that is not the whole of it. */
  railing(assets: GameAssets, solids: number[], open: (i: number, a: P2, b: P2) => [P2, P2][] | null = () => null): BatchItem[] {
    const line = inset(this.edge, 0.12), out: BatchItem[] = [], posts: P2[] = [], PANEL = 1.5;
    const models = (name: string, m: THREE.Matrix4) => {
      for (const p of assets.props.get(name) ?? []) {
        out.push({ geometry: p.lods[0], matrix: m, far: p.lods[2] ? 22 : 300, shade: 50 });
        if (p.lods[2]) out.push({ geometry: p.lods[2], matrix: m, near: 22, far: 300, shade: 50 });
      }
    };
    const post = (p: P2) => { if (posts.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.3)) return; posts.push(p); };
    for (let i = 0; i < line.length; i++) {
      const a = line[i], b = line[(i + 1) % line.length];
      const runs = open(i, a, b);
      if (runs) post(a);
      for (const [p, q] of runs ?? [[a, b]] as [P2, P2][]) {
        const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(L / PANEL)), yaw = Math.atan2(-(q[1] - p[1]), q[0] - p[0]) + this.yaw;
        for (let k = 0; k <= n; k++) post([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]);
        if (L < 0.35) continue;
        for (let k = 0; k < n; k++) {
          const o = new THREE.Vector3(...this.at([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n], 0.05));
          models('summitPanel', new THREE.Matrix4().compose(o, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(L / n / PANEL, 1, 1)));
        }
        const m = new Masonry(), nx = -(q[1] - p[1]) / L * 0.07, nz = (q[0] - p[0]) / L * 0.07;
        m.slab([[p[0] + nx, p[1] + nz], [q[0] + nx, q[1] + nz], [q[0] - nx, q[1] - nz], [p[0] - nx, p[1] - nz]].map(([u, v]) => this.at([u, v], 0.94)), 0.95, [1, 1, 1], 0.001);
        m.solids(solids);
      }
    }
    for (const p of posts) {
      models('summitPost', new THREE.Matrix4().makeRotationY(this.yaw).setPosition(...this.at(p, 0.05)));
      const m = new Masonry(); m.slab([[-0.1, -0.1], [0.1, -0.1], [0.1, 0.1], [-0.1, 0.1]].map(([u, v]) => this.at([p[0] + u, p[1] + v], 1.2)), 1.2, [1, 1, 1], 0.001); m.solids(solids);
    }
    return out;
  }
}

/** The outline moved inwards by `d` metres (outwards where `d` is negative). */
function inset(ring: P2[], d: number): P2[] {
  const n = ring.length, sg = Math.sign(signed(ring));
  return ring.map((p, i) => {
    const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n];
    const e = (u: P2, v: P2): P2 => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]); return [-(v[1] - u[1]) / l * sg, (v[0] - u[0]) / l * sg]; };
    const m = e(a, p), q = e(p, b), k = d / (1 + m[0] * q[0] + m[1] * q[1]);
    return [p[0] + (m[0] + q[0]) * k, p[1] + (m[1] + q[1]) * k];
  });
}
const signed = (r: P2[]) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const area = (r: P2[]) => Math.abs(signed(r));

/** What of `poly` lies inside the convex `ring`. */
function clip(poly: P2[], ring: P2[]): P2[] {
  const sg = Math.sign(signed(ring));
  let out = poly;
  for (let i = 0; i < ring.length && out.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], d = (p: P2) => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) * sg;
    const next: P2[] = [];
    out.forEach((p, k) => {
      const q = out[(k + 1) % out.length], dp = d(p), dq = d(q);
      if (dp >= 0) next.push(p);
      if ((dp >= 0) !== (dq >= 0)) { const t = dp / (dp - dq); next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    });
    out = next;
  }
  return out;
}
