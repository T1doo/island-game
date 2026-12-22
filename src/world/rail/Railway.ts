import * as THREE from 'three';
import type { GameAssets } from '../../core/Assets';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../../render/materials';
import { StaticBatch, type BatchItem } from '../../render/StaticBatch';
import type { Dressing } from '../Dressing';
import { Batch } from '../Route';
import { Timber, TimberKit, V, type RGB } from '../Timber';
import type { Landmarks } from '../Landmarks';
import type { Sites } from '../Sites';
import type { World } from '../World';
import { BALLAST, beside, ENDS, GAUGE, railAt, TRESTLE } from './line';
import { Stations } from './Stations';

/** One piece of track is so long; its small parts are drawn up to `NEAR`, sleepers up to `FAR`. */
const PIECE = 12, NEAR = 42, FAR = 110;
/** Sleepers: from one to the next, width, height, half their length; on the trestle they lie closer and are longer. */
const TIE = { pitch: 0.56, wide: 0.2, high: 0.14, half: 0.66 }, BEAM = { pitch: 0.45, wide: 0.18, high: 0.17, half: 1.02 };
/** Rail: height, half the width of its head and of its foot. */
const RAIL = { high: 0.09, head: 0.021, foot: 0.036 };
/** On the trestle: walkway from `inner` to `outer` metres beside the middle, the truss over the river, its height. */
export const WALK = { inner: 0.98, outer: 1.66, truss: 1.86, high: 1.62 };
const RUST: RGB = [0.23, 0.135, 0.085], SHINE: RGB = [0.56, 0.55, 0.53], IRON: RGB = [0.1, 0.095, 0.095];

const P = (s: number, l = 0, up = 0): THREE.Vector3 => { const p = beside(s, l, up); return V(p[0], p[1], p[2]); };

/** Collects a surface with colours and normals of its own (ballast, rails). */
class Skin {
  private pos: number[] = []; private col: number[] = []; private idx: number[] = [];
  add(p: THREE.Vector3, c: RGB, f = 1): number { this.pos.push(p.x, p.y, p.z); this.col.push(Math.min(1, c[0] * f), Math.min(1, c[1] * f), Math.min(1, c[2] * f)); return this.pos.length / 3 - 1; }
  quad(a: number, b: number, c: number, d: number): void { this.idx.push(a, b, c, a, c, d); }
  tri(a: number, b: number, c: number): void { this.idx.push(a, b, c); }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setIndex(this.idx);
    g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
}

/** A batch keeps colours up to 1: brighter ones are brought down to it with their hue. */
function capped(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const c = g.getAttribute('color').array as Float32Array;
  for (let i = 0; i < c.length; i += 3) { const m = Math.max(1, c[i], c[i + 1], c[i + 2]); c[i] /= m; c[i + 1] /= m; c[i + 2] /= m; }
  return g;
}

/**
 * The track of the little railway: rails on sleepers in a bed of broken stone, the timber trestle through the river
 * valley with a truss over the water, a buffer at either end. The stations are in Stations.ts, the train in src/game/rail.
 */
export class Railway {
  /** everything drawn, for measuring what it costs */
  readonly meshes: THREE.Object3D[] = [];

  readonly stations: Stations;

  constructor(private world: World, sites: Sites, landmarks: Landmarks) {
    const w = world, [a, b] = ENDS;
    this.stations = new Stations(world, sites, landmarks);
    // feet go on the sleepers, and on the trestle over its whole width
    const T = TRESTLE;
    for (const [from, to, half, wood] of [[a - 0.6, T.from, 0.98, false], [T.from, T.to, WALK.outer + 0.06, true], [T.to, b + 0.6, 0.98, false]] as const) {
      const n = Math.ceil((to - from) / 2);
      for (let i = 0; i < n; i++) {
        const p = beside(from + (to - from) * i / n, 0, wood ? -RAIL.high : -0.12), q = beside(from + (to - from) * (i + 1) / n, 0, wood ? -RAIL.high : -0.12);
        w.addDeck(p[0], p[2], p[1], q[0], q[2], q[1], half, undefined, undefined, 0.1, 0.1).wood = wood;
      }
    }
    for (let s = a - 1; s <= b + 1; s += 1.5) { const p = railAt(s), over = s > T.from && s < T.to; w.keepClear(p.x, p.z, over ? 3 : 2.9); }
  }

  build(assets: GameAssets, dressing: Dressing): void {
    const tex = assets.tex, stone: FoliageOpts = { kind: 'tri-gravel', windAmp: 0, barkTex: tex.gravel_c, barkNormal: tex.gravel_n, barkScale: 0.55, cutaway: false };
    const kit = new TimberKit(assets), M = new THREE.Matrix4(), T = TRESTLE;
    const gravel: BatchItem[] = [], boards: BatchItem[] = [], small: BatchItem[] = [], solids: number[] = [];
    const put = (list: BatchItem[], g: THREE.BufferGeometry, far: number, shade: number, near?: number) => list.push({ geometry: capped(g), matrix: M, far, shade, near });
    const rails = (a: number, b: number, bridge: boolean) => {
      const pieces = Math.max(1, Math.round((b - a) / PIECE));
      for (let i = 0; i < pieces; i++) {
        const p = a + (b - a) * i / pieces, q = a + (b - a) * (i + 1) / pieces, t = new Timber(1200 + Math.round(p)), bits = new Batch();
        this.rail(p, q, small);
        this.sleepers(p, q, bridge, t, bits);
        put(boards, t.planks.geometry(), FAR, 26); put(small, bits.geometry(), NEAR, 0);
        if (!bridge) gravel.push({ geometry: this.ballast(p, q, i === 0, i === pieces - 1), matrix: M, far: 1e6, shade: 0 }, { geometry: this.loose(p, q), matrix: M, far: 34, shade: 0 });
      }
    };
    rails(ENDS[0], T.from, false); rails(T.from, T.to, true); rails(T.to, ENDS[1], false);
    this.trestle(boards, small, solids, put);
    for (const [s, d] of [[ENDS[0], -1], [ENDS[1], 1]] as const) this.buffer(s, d, boards, small, solids, put);

    const batch = (items: BatchItem[], mat: THREE.Material, depth: THREE.MeshDepthMaterial, uv: boolean) => {
      const m = new StaticBatch(items, mat, false, uv ? ['position', 'normal', 'color', 'uv'] : ['position', 'normal', 'color']);
      m.customDepthMaterial = depth; m.castShadow = m.receiveShadow = true;
      dressing.batch(m); this.meshes.push(m);
    };
    batch(gravel, makePropMaterial(stone), makeDepthMaterial(stone), false);
    batch(boards, kit.planks, kit.depth.planks, true);
    batch(small, kit.plain, kit.depth.plain, false);
    dressing.solid('railway', solids);
    this.stations.build(dressing);
    if (import.meta.env.DEV) for (const [name, l] of [['gravel', gravel], ['boards', boards], ['small', small]] as const) console.info(`[rail] ${name}: ${l.length} pieces, ${l.reduce((n, i) => n + i.geometry.index!.count / 3, 0)} triangles`);
  }

  // ------------------------------------------------------------------ the track
  /** Both rails from `a` to `b`: rusty flanks, a bright head. */
  private rail(a: number, b: number, out: BatchItem[]): void {
    const g = new Skin(), n = Math.ceil((b - a) / 0.75), { high: H, head: h, foot: f } = RAIL;
    // around the profile, from the inner foot over the head to the outer foot: across, height, bright
    const shape: [number, number, boolean][] = [[-f, 0, false], [-f, 0.012, false], [-0.009, 0.028, false], [-0.009, H - 0.034, false], [-h, H - 0.026, false], [-h, H - 0.006, true], [-h + 0.006, H, true], [h - 0.006, H, true], [h, H - 0.006, true], [h, H - 0.026, false], [0.009, H - 0.034, false], [0.009, 0.028, false], [f, 0.012, false], [f, 0, false]];
    for (const side of [-1, 1]) for (let k = 0; k + 1 < shape.length; k++) {
      const [l0, y0, b0] = shape[k], [l1, y1, b1] = shape[k + 1], c = b0 && b1 ? SHINE : RUST, m = side * (GAUGE / 2 + h);
      let last: [number, number] | null = null;
      for (let i = 0; i <= n; i++) {
        const s = a + (b - a) * i / n, dirt = 0.9 + 0.2 * Math.abs(Math.sin(s * 1.7 + k)), v: [number, number] = [g.add(P(s, m + l0, y0 - H), c, dirt), g.add(P(s, m + l1, y1 - H), c, dirt)];
        if (last) g.quad(last[0], last[1], v[1], v[0]);
        last = v;
      }
    }
    out.push({ geometry: g.geometry(), matrix: new THREE.Matrix4(), far: 190, shade: 12 });
  }

  private sleepers(a: number, b: number, bridge: boolean, t: Timber, bits: Batch): void {
    const S = bridge ? BEAM : TIE, n = Math.round((b - a) / S.pitch), top = -RAIL.high - 0.008;
    for (let i = 0; i < n; i++) {
      const s = a + (b - a) * (i + 0.5) / n, long = bridge && i % 4 === 1, half = (long ? WALK.outer + 0.08 : S.half) + t.rnd() * 0.05, turn = (t.rnd() - 0.5) * (bridge ? 0.01 : 0.05), y = top - S.high / 2;
      t.board(P(s - turn, -half, y), P(s + turn, half, y), S.wide + (t.rnd() - 0.5) * 0.02, S.high, undefined, true);
      const at = railAt(s), f = V(at.dx, 0, at.dz), r = V(-at.dz, 0, at.dx), up = V(0, 1, 0);
      for (const side of [-1, 1]) {
        const c = P(s, side * (GAUGE / 2 + RAIL.head), top + 0.004);
        bits.box(c, r.clone().multiplyScalar(0.085), up.clone().multiplyScalar(0.006), f.clone().multiplyScalar(0.062), RUST);
        // a screw with a clip on either side of the foot, set corner to corner
        for (const k of [-1, 1]) {
          const q = c.clone().addScaledVector(r, k * (RAIL.foot + 0.014)).addScaledVector(f, k * side * 0.03);
          bits.box(q.clone().addScaledVector(r, -k * 0.012).add(V(0, 0.018, 0)), r.clone().multiplyScalar(0.02), up.clone().multiplyScalar(0.005), f.clone().multiplyScalar(0.016), IRON);
          bits.pole(q, q.clone().add(V(0, 0.034, 0)), 0.012, 0.011, 6, IRON);
          bits.box(q.clone().add(V(0, 0.036, 0)), r.clone().multiplyScalar(0.009), up.clone().multiplyScalar(0.006), f.clone().multiplyScalar(0.009), IRON);
        }
      }
    }
    // the rails are bolted together every six metres, the joints of the two sides not opposite each other
    for (const side of [-1, 1]) for (let k = Math.ceil((a - side * 1.5) / 6); k * 6 + side * 1.5 < b; k++) {
      const s = k * 6 + side * 1.5, at = railAt(s), f = V(at.dx, 0, at.dz), r = V(-at.dz, 0, at.dx);
      for (const k2 of [-1, 1]) {
        const c = P(s, side * (GAUGE / 2 + RAIL.head) + k2 * 0.016, -RAIL.high / 2);
        bits.box(c, r.clone().multiplyScalar(0.006), V(0, 0.022, 0), f.clone().multiplyScalar(0.17), RUST);
        for (const e of [-0.12, -0.045, 0.045, 0.12]) bits.box(c.clone().addScaledVector(f, e).addScaledVector(r, k2 * 0.01), r.clone().multiplyScalar(0.007), V(0, 0.009, 0), f.clone().multiplyScalar(0.009), IRON);
      }
    }
  }

  /** Broken stone: heaped up to the top of the sleepers between their ends, falling off to the sides, down into the ground. */
  private ballast(a: number, b: number, first: boolean, last: boolean): THREE.BufferGeometry {
    const g = new Skin(), n = Math.ceil((b - a) / 0.42), rnd = (i: number, k: number) => { const v = Math.sin(i * 12.99 + k * 78.23) * 43758.55; return v - Math.floor(v); };
    const across: [number, number, number][] = [[-1.78, -0.62, 0.62], [-1.42, -0.33, 0.82], [-1.05, -0.16, 1], [-0.72, 0, 1], [-0.43, 0.005, 0.86], [-0.2, -0.012, 0.7], [0, -0.004, 0.62], [0.2, -0.012, 0.7], [0.43, 0.005, 0.86], [0.72, 0, 1], [1.05, -0.16, 1], [1.42, -0.33, 0.82], [1.78, -0.62, 0.62]];
    const rows: number[][] = [];
    for (let i = 0; i <= n; i++) {
      const s = a + (b - a) * i / n, key = Math.round(s * 10);      // the same place gives the same stones on either side of a seam
      rows.push(across.map(([l, y, tone], k) => {
        const edge = Math.abs(l) > 0.8 ? 1 : 0.35, dy = (rnd(key, k) - 0.5) * 0.05 * edge, dl = (rnd(key, k + 40) - 0.5) * 0.16 * (Math.abs(l) > 0.8 ? 1 : 0);
        return g.add(P(s, l + dl, -BALLAST + 0.014 + y + dy - (Math.abs(l) < 0.6 ? 0.012 : 0)), [tone, tone * 0.985, tone * 0.96], 0.86 + rnd(key, k + 80) * 0.14);
      }));
    }
    for (let i = 0; i < n; i++) for (let k = 0; k + 1 < across.length; k++) g.quad(rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]);
    for (const [on, i, out] of [[first, 0, -0.7], [last, n, 0.7]] as const) if (on) {      // the heap runs out at its ends
      const s = i ? b : a, foot = across.map(([l, y], k) => g.add(P(s + out, l, -BALLAST + Math.min(-0.42, y - 0.3)), [0.7, 0.69, 0.67], 0.85 + rnd(k, 7) * 0.15));
      for (let k = 0; k + 1 < across.length; k++) if (i) g.quad(rows[i][k], rows[i][k + 1], foot[k + 1], foot[k]); else g.quad(foot[k], foot[k + 1], rows[i][k + 1], rows[i][k]);
    }
    return g.geometry();
  }

  /** Single stones that have rolled off the heap. */
  private loose(a: number, b: number): THREE.BufferGeometry {
    const g = new Skin(); let n = Math.round(a * 31);
    const rnd = () => { const v = Math.sin(++n * 78.233) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < (b - a) * 9; i++) {
      const s = a + rnd() * (b - a), side = rnd() < 0.5 ? -1 : 1, off = 0.8 + rnd() * rnd() * 1.25, r = 0.022 + rnd() * rnd() * 0.04, c = P(s, side * off), tone = 0.62 + rnd() * 0.38, turn = rnd() * 6.3;
      c.y = off < 1.4 ? c.y - BALLAST - (off < 1.05 ? 0.16 * Math.max(0, (off - 0.72) / 0.33) : 0.16 + 0.17 * (off - 1.05) / 0.37) + r * 0.45 : Math.max(this.world.terrainAt(c.x, c.z), c.y - BALLAST - 0.33 - (off - 1.42) * 0.8) + r * 0.3;
      const v = [[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, 1, 0]].map(([x, y, z]) => { const k = r * (0.7 + rnd() * 0.6), e = y ? 0.75 : 1; return g.add(V(c.x + (x * Math.cos(turn) - z * Math.sin(turn)) * k + (y ? (rnd() - 0.5) * r : 0), c.y + (y * e - (y ? 0 : 0.35)) * k, c.z + (x * Math.sin(turn) + z * Math.cos(turn)) * k), [1, 0.985, 0.96], tone); });
      for (let k = 0; k < 4; k++) g.tri(v[4], v[(k + 1) % 4], v[k]);
    }
    return g.geometry();
  }

  // ------------------------------------------------------------------ the trestle
  private trestle(boards: BatchItem[], small: BatchItem[], solids: number[], put: (list: BatchItem[], g: THREE.BufferGeometry, far: number, shade: number, near?: number) => void): void {
    const w = this.world, T = TRESTLE, [pa, pb] = T.piers, under = -RAIL.high - BEAM.high - 0.008, DEEP = 0.34;
    const ground = (p: THREE.Vector3) => w.terrainAt(p.x, p.z);
    // where the trestle stands: a bent every four metres or so, and the two piers beside the river
    const stands: number[] = [];
    for (const [a, b] of [[T.from + 0.35, T.gate[0]], [pa, pa], [pb, T.to - 0.35]]) { const n = Math.round((b - a) / 4.1); for (let i = 0; i <= n; i++) stands.push(n ? a + (b - a) * i / n : a); }
    const lay = (t: Timber, far: number, solid: boolean) => {
      put(boards, t.planks.geometry(), far, 60);
      if (!t.plain.empty) put(small, t.plain.geometry(), NEAR * 1.4, 0);
      if (solid) t.plain.solids(t.planks.solids(solids));
    };
    for (const s of stands) {
      const t = new Timber(1900 + Math.round(s * 3)), pier = s === pa || s === pb, cap = under - DEEP, at = railAt(s), f = V(at.dx, 0, at.dz), wide = 1.28;
      for (const o of pier ? [-0.42, 0.42] : [0]) {
        t.board(P(s + o, -wide - 0.12, cap - 0.13), P(s + o, wide + 0.12, cap - 0.13), 0.26, 0.26, undefined, true);
        const legs = [-1.08, -0.42, 0.42, 1.08].map((l, i) => {
          const top = P(s + o, l, cap - 0.24), high = Math.max(0.2, top.y - ground(top)), lean = (i === 0 ? -1 : i === 3 ? 1 : 0) * 0.17 * high, foot = P(s + o, l + lean);
          foot.y = ground(foot) - 0.35;
          t.log(foot, top, i % 3 ? 0.115 : 0.13);
          return { top, foot, high };
        });
        const high = (legs[1].high + legs[2].high) / 2;
        if (high > 0.7) {
          // a sill on the ground, girts for every storey, and a cross of planks on either face
          const line = (h: number, d: number): [THREE.Vector3, THREE.Vector3] => { const p = legs.map((q) => { const y = q.top.y - h, k = (y - q.foot.y) / (q.top.y - q.foot.y); return q.foot.clone().lerp(q.top, k); }), r = p[3].clone().sub(p[0]).setY(0).normalize(); return [p[0].addScaledVector(f, d).addScaledVector(r, -0.2), p[3].addScaledVector(f, d).addScaledVector(r, 0.2)]; };
          const low = Math.max(...legs.map((q) => ground(q.foot))), H = Math.min(...legs.map((q) => q.top.y)) - low - 0.12, floors = Math.max(1, Math.round(H / 2.1));
          for (let k = 1; k <= floors; k++) for (const d of k === floors ? [-0.17, 0.17] : [-0.16, 0.16]) { const [a, b] = line(H * k / floors, d); t.board(a, b, 0.075, 0.19, undefined, true); }
          if (H > 1.15) for (let k = 0; k < floors; k++) {
            const [a0] = line(H * k / floors + 0.06, 0.21), [, b1] = line(H * (k + 1) / floors - 0.05, 0.21), [, d0] = line(H * k / floors + 0.06, -0.21), [c1] = line(H * (k + 1) / floors - 0.05, -0.21);
            t.board(a0, b1, 0.17, 0.05, f); t.board(d0, c1, 0.17, 0.05, f);
            t.plain.thin(() => { for (const p of [a0, b1, d0, c1]) { const q = p.clone().lerp(p === a0 ? b1 : p === b1 ? a0 : p === d0 ? c1 : d0, 0.06), e = p === a0 || p === b1 ? 1 : -1; t.plain.pole(q.clone().addScaledVector(f, e * 0.02), q.clone().addScaledVector(f, e * 0.045), 0.022, 0.018, 6, IRON); } });
          }
        }
      }
      if (pier) {      // the pair of bents by the river is one tower: planks along it, and big stones round its feet
        for (const l of [-1.2, 1.2]) {
          const top = P(s - 0.42, l, cap - 0.4), foot = P(s + 0.42, l * 1.2); foot.y = Math.max(ground(foot) + 0.25, cap - 3.4 + at.y);
          t.board(top, foot, 0.05, 0.16, V(at.dz, 0, -at.dx)); const b2 = P(s + 0.42, l, cap - 0.4), f2 = P(s - 0.42, l * 1.2); f2.y = foot.y; t.board(b2, f2, 0.05, 0.16, V(at.dz, 0, -at.dx));
        }
      }
      lay(t, 520, true);
    }
    // bearers from stand to stand, two under each rail, and one under each walkway
    for (let i = 0; i + 1 < stands.length; i++) {
      const a = stands[i], b = stands[i + 1], span = a === pa, t = new Timber(2300 + i), gate = a === T.gate[0], n = span ? 3 : gate ? 2 : 1, mid = span ? 0.3 : DEEP;
      for (let k = 0; k < n; k++) {
        const p = a + (b - a) * k / n, q = a + (b - a) * (k + 1) / n;
        for (const l of [-0.5, -0.28, 0.28, 0.5]) t.board(P(p - 0.08, l, under - mid / 2), P(q + 0.08, l, under - mid / 2), 0.17, mid - 0.01, undefined, true);
        for (const l of [-1.5, 1.5]) t.board(P(p - 0.05, l, under - 0.1), P(q + 0.05, l, under - 0.1), 0.1, 0.2, undefined, true);
      }
      // over the path: struts take the long bearers in their middle, clear of anybody's head
      if (gate) for (const l of [-0.39, 0.39]) for (const [p, d] of [[a, 1], [b - 0.42, -1]]) t.board(P(p + d * 0.08, l, under - 1.5), P(p + d * 1.35, l, under - DEEP + 0.03), 0.15, 0.15, undefined, true);
      lay(t, 520, false);
    }
    // planks to walk on beside the rails and between them; the railing: posts, a hand rail, a rope below
    const n = Math.round((T.to - T.from) / 4), open = (s: number) => s > pa - 0.2 && s < pb + 0.2;
    for (let i = 0; i < n; i++) {
      const a = T.from + (T.to - T.from) * i / n, b = T.from + (T.to - T.from) * (i + 1) / n, t = new Timber(2600 + i), top = -RAIL.high + 0.022;
      for (const l of [-1.55, -1.32, -1.09, -0.12, 0.12, 1.09, 1.32, 1.55]) t.board(P(a + 0.01, l, top - 0.03), P(b - 0.01, l, top - 0.03), 0.215, 0.044);
      put(boards, t.planks.geometry(), FAR * 1.4, 30);
      const r = new Timber(2900 + i);
      for (const side of [-1, 1]) for (const [p, q] of [[a, (a + b) / 2], [(a + b) / 2, b]]) {
        if (open((p + q) / 2)) continue;
        const out = side * (WALK.outer + 0.05);
        r.board(P(p, out, under + 0.02), P(p, out, 0.98), 0.09, 0.09, V(1, 0, 0), true);
        r.board(P(p - 0.02, out, 1.0), P(q + 0.02, out, 1.0), 0.13, 0.05);
        r.board(P(p, out + side * 0.055, 0.52), P(q, out + side * 0.055, 0.52), 0.03, 0.12);
        r.board(P(p, out - side * 0.03, top + 0.06), P(q, out - side * 0.03, top + 0.06), 0.03, 0.12);
        // what a body meets
        const c = [P(p, out, -0.05), P(q, out, -0.05), P(q, out, 0.98), P(p, out, 0.98)];
        for (const k of [0, 1, 2, 0, 2, 3]) solids.push(c[k].x, c[k].y, c[k].z);
      }
      if (!r.planks.empty) put(boards, r.planks.geometry(), 340, 40);
    }
    this.truss(pa, pb, under, solids, lay);
    for (const s of [T.from, T.to]) {      // the ends sit on a wall of old sleepers
      const t = new Timber(3300 + s), d = s === T.from ? -0.1 : 0.1;
      for (let k = 0; k < 6; k++) t.board(P(s + d, -1.95 + (k & 1) * 0.12, -0.34 - k * 0.19), P(s + d, 1.95 - (k & 1) * 0.12, -0.34 - k * 0.19), 0.2, 0.185, undefined, true);
      lay(t, 300, true);
    }
  }

  /** The span over the river hangs from two low trusses, which are also the railing there. */
  private truss(a: number, b: number, under: number, solids: number[], lay: (t: Timber, far: number, solid: boolean) => void): void {
    const PANELS = 6, H = WALK.high;
    for (const side of [-1, 1]) {
      const t = new Timber(3100 + side), from = P(a - 0.5, side * WALK.truss), to = P(b + 0.5, side * WALK.truss), along = to.clone().sub(from).setY(0).normalize(), out = V(-along.z, 0, along.x).multiplyScalar(side);
      const at = (k: number, up: number) => from.clone().lerp(to, k / PANELS).add(V(0, up, 0));
      const low = under + 0.02, iron = (p: THREE.Vector3, q: THREE.Vector3, r: number) => t.plain.pole(p, q, r, r, 7, IRON);
      t.board(at(0, low), at(PANELS, low), 0.2, 0.26, undefined, true);
      t.board(at(1, H), at(PANELS - 1, H), 0.2, 0.2, undefined, true);
      t.board(at(0.02, low + 0.1), at(1, H - 0.02), 0.19, 0.19, undefined, true); t.board(at(PANELS - 0.02, low + 0.1), at(PANELS - 1, H - 0.02), 0.19, 0.19, undefined, true);
      for (let k = 1; k < PANELS; k++) {
        const mid = PANELS / 2;
        if (k < mid) t.board(at(k, H - 0.1), at(k + 1, low + 0.12), 0.13, 0.13, undefined, true); else if (k > mid) t.board(at(k, H - 0.1), at(k - 1, low + 0.12), 0.13, 0.13, undefined, true);
        // hangers of round iron with a plate and a nut at either end
        for (const o of [-0.05, 0.05]) { const p = at(k, low - 0.17).addScaledVector(along, o), q = at(k, H + 0.15).addScaledVector(along, o); iron(p, q, 0.014); }
        for (const y of [low - 0.14, H + 0.11]) { t.plain.box(at(k, y), along.clone().multiplyScalar(0.12), V(0, 0.01, 0), out.clone().multiplyScalar(0.085), IRON); for (const o of [-0.05, 0.05]) iron(at(k, y - 0.03).addScaledVector(along, o), at(k, y + 0.03).addScaledVector(along, o), 0.026); }
        // a beam across under the bearers, from truss to truss
        if (side > 0) { const c = at(k, low - 0.0), s = a - 0.5 + (b - a + 1) * k / PANELS, o = P(s, -WALK.truss); o.y = c.y; t.board(c.clone().add(V(0, -0.2, 0)), o.add(V(0, -0.2, 0)), 0.2, 0.17, undefined, true); }
        // rails between the posts at hand height and knee height keep people on the bridge
      }
      for (const [y, w] of [[0.98, 0.11], [0.5, 0.11]]) t.board(at(0.35 + (y > 0.7 ? 0.35 : 0), y).addScaledVector(out, -0.11), at(PANELS - 0.35 - (y > 0.7 ? 0.35 : 0), y).addScaledVector(out, -0.11), 0.035, w);
      const c = [at(0, -0.05), at(PANELS, -0.05), at(PANELS, 1), at(0, 1)];
      for (const k of [0, 1, 2, 0, 2, 3]) solids.push(c[k].x, c[k].y, c[k].z);
      lay(t, 620, true);
    }
  }

  /** Where the rails end: two raking posts, a beam across them with a pair of buffers, a red disc with a lamp. */
  private buffer(s: number, d: 1 | -1, boards: BatchItem[], small: BatchItem[], solids: number[], put: (list: BatchItem[], g: THREE.BufferGeometry, far: number, shade: number, near?: number) => void): void {
    const t = new Timber(3500 + d), R = (o: number, l: number, up: number) => P(s + d * o, l, up), f = R(1, 0, 0).sub(R(0, 0, 0)).setY(0).normalize();
    for (const l of [-0.42, 0.42]) {
      t.board(R(-0.12, l, -0.5), R(-0.12, l, 0.86), 0.2, 0.2, V(1, 0, 0), true);
      t.board(R(1.05, l, -0.45), R(-0.02, l, 0.62), 0.16, 0.16, undefined, true);
      t.plain.pole(R(-0.35, l, 0.6), R(-0.5, l, 0.6), 0.045, 0.045, 12, IRON); t.plain.pole(R(-0.5, l, 0.6), R(-0.54, l, 0.6), 0.13, 0.125, 16, IRON);
      t.plain.pole(R(-0.25, l, 0.6), R(-0.36, l, 0.6), 0.075, 0.06, 12, IRON);
    }
    t.board(R(-0.26, -0.82, 0.6), R(-0.26, 0.82, 0.6), 0.1, 0.27, undefined, false);
    for (const [a, b] of [[-0.82, -0.62], [-0.2, 0.2], [0.62, 0.82]]) t.plain.box(R(-0.315, (a + b) / 2, 0.6), R(0, 1, 0).sub(R(0, 0, 0)).multiplyScalar((b - a) / 2), V(0, 0.13, 0), f.clone().multiplyScalar(0.004), [0.72, 0.09, 0.06]);
    put(boards, t.planks.geometry(), 260, 40); put(small, t.plain.geometry(), 160, 20);
    t.plain.solids(t.planks.solids(solids));
  }
}
