import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../render/materials';
import { StaticBatch, type BatchItem } from '../render/StaticBatch';
import type { Dressing } from './Dressing';
import { dressMaterial } from './dressMaterials';
import type { Landmarks } from './Landmarks';
import { Masonry, greened, type P3, type Tone } from './Masonry';
import { Paving, TONES } from './Paving';
import type { Route } from './Route';
import { FROM, TEA, TO, TOPS, WALK, WALLS, at, polar, ring, teaPaths, whole, type TeaPath } from './teaGround';
import { BRANCHES } from './waysGround';
import type { World } from './World';

/** One length of a tea row: its middle on the ground, which way it runs (rotation about y), the terrace it grows on. */
export interface Bush { x: number; y: number; z: number; yaw: number; terrace: number; flip: boolean }

const JOINT = 0.014, COPING = 0.42, LIP = 0.07, THICK = 0.17;
/** Distance of the first row from the wall behind it, from row to row, half the width of a row, length of one piece of it. */
const FIRST = 0.88, ROW = 1.27, HALF_ROW = 0.47, PIECE = 1.16;
/** A gap to walk through, every so many degrees. */
const LANE = 1.7, LANES = 24;
/** The little pavilion on the fourth terrace (villa_teahill.py) */
const PAVILION = { x: 416.4, z: 119, r: 3.7 };
/** Seen from the house: from which degree to which one looks out to sea. */
const VIEW = [-14, 74];
const WARM: [number, number, number] = [0.8, 0.5, 0.26];

/**
 * The tea hill (teaGround.ts has its plan): dry-stone walls with a flagged walk along the top of each, stones that stick
 * out of the walls as steps, the two stone paths, and the rows of tea that follow the curves of the terraces.
 */
export class TeaHill {
  readonly bushes: Bush[] = [];
  /** everything drawn, for measuring what it costs */
  readonly meshes: THREE.Object3D[] = [];
  private stone: { paving: Paving; path: TeaPath }[] = [];
  private lampPosts: { x: number; z: number; y: number; yaw: number }[] = [];
  private seed = 9157;

  constructor(private world: World, route: Route, landmarks: Landmarks) {
    for (const [n, path] of teaPaths().entries()) this.stone.push({ path, paving: new Paving(world, path.stations, path.wild, 811 + n * 61, path.joints) });
    this.stone[0].paving.gaps.push(...BRANCHES);              // the way to the turtle beach leaves it
    for (let deg = FROM - 6; deg <= TO + 6; deg += 2.4) for (let r = Math.min(15, ring(0, deg) - 1); r < ring(WALLS - 1, deg) + 2; r += 2.2) { const [x, z] = at(r, deg); world.keepClear(x, z, 2); }
    this.plant();
    // the view from the house down to the sea: the giants of the forest stay out of it, of the smaller trees one in five is left
    world.opened = (x, z) => { const [r, deg] = polar(x, z); return r > 20 && r < 118 && deg > VIEW[0] && deg < VIEW[1] && Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453 % 1) > 0.2; };
    this.light(landmarks);
    void route;
  }

  private rnd(a = 0, b = 1): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return a + (b - a) * ((this.seed >>> 0) / 4294967296); }
  private tone(f = 1, moss = 0): Tone {
    const t = TONES[Math.floor(this.rnd() * TONES.length)], k = f * this.rnd(0.9, 1.06);
    return greened([Math.min(1, t[0] * k * 1.03), Math.min(1, t[1] * k), Math.min(1, t[2] * k * 0.94)], moss);
  }
  private lane(k: number, deg: number): number { const off = (k * 8.3) % LANES, d = ((deg - FROM - off) % LANES + LANES) % LANES; return Math.min(d, LANES - d) * Math.PI / 180 * ring(k, deg); }

  /** Metres from the middle of the nearest path of the hill. */
  private fromPath(x: number, z: number): number {
    let d = Infinity;
    for (const { path } of this.stone) for (const s of path.stations) if (Math.abs(s.x - x) < d && Math.abs(s.z - z) < d) d = Math.min(d, Math.hypot(s.x - x, s.z - z));
    return d;
  }

  // ------------------------------------------------------------------ the rows
  private plant(): void {
    for (let k = 0; k < TOPS.length; k++) {
      // a bed runs from gap to gap; it has as many rows as fit at its narrowest, spread over the whole width
      const beds: number[][] = [[]];
      for (let deg = FROM + 1; deg < TO - 1; deg += PIECE / ring(k, deg) * 180 / Math.PI) {
        const [x, z] = at(ring(k, deg) + 2, deg);
        if (this.lane(k, deg) < LANE / 2 + 0.1 || this.fromPath(x, z) < 1.7) { if (beds[beds.length - 1].length) beds.push([]); } else beds[beds.length - 1].push(deg);
      }
      const room = (deg: number) => ring(k + 1, deg) - WALK + 0.04 - HALF_ROW - ring(k, deg) - FIRST;
      for (const bed of beds) {
        if (bed.length < 2) continue;
        const n = Math.floor(Math.max(0, Math.min(...bed.map(room))) / ROW) + 1, from = bed[0], end = bed[bed.length - 1];
        for (let row = 0; row < n; row++) {
          const radius = (deg: number) => ring(k, deg) + FIRST + (n > 1 ? row * Math.min(1.75, room(deg) / (n - 1)) : 0.2);
          const pieces = Math.max(1, Math.round((end - from) * Math.PI / 180 * radius((from + end) / 2) / PIECE)), step = (end - from) / pieces;
          for (let i = 0; i < pieces; i++) {
            const d0 = from + step * i, [ax, az] = at(radius(d0), d0), [bx, bz] = at(radius(d0 + step), d0 + step), x = (ax + bx) / 2, z = (az + bz) / 2;
            if (this.fromPath(x, z) < 1.95 || Math.hypot(x - PAVILION.x, z - PAVILION.z) < PAVILION.r) continue;
            this.bushes.push({ x, y: TOPS[k], z, yaw: Math.atan2(-(bz - az), bx - ax), terrace: k, flip: this.rnd() < 0.5 });
          }
        }
      }
    }
  }

  /** Lamp posts beside the main path, one on every second terrace, and further apart on the way through the forest; on alternate sides. */
  private light(landmarks: Landmarks): void { this.stone.forEach(({ path }) => this.row(landmarks, path.stations, path.wild ? 19 : 8.5)); }
  private row(landmarks: Landmarks, S: TeaPath['stations'], apart: number): void {
    let side = 1, last = apart > 10 ? -4 : -9;
    S.forEach((s, i) => {
      if (s.dist - last < apart || i < 1 || i > S.length - 3 || Math.abs(S[i + 1].y - s.y) > 0.05 || Math.abs(S[i - 1].y - s.y) > 0.05) return;
      const x = s.x - s.dz * 1.52 * side, z = s.z + s.dx * 1.52 * side, y = this.world.terrainAt(x, z);
      if (Math.abs(y - s.y) > 0.5) return;
      const yaw = Math.atan2(s.x - x, s.z - z);
      this.lampPosts.push({ x, z, y, yaw });
      landmarks.lamps.push({ x: x + Math.sin(yaw) * 0.6, y: y + 2.55, z: z + Math.cos(yaw) * 0.6, r: 7, color: WARM, floor: s.y });
      last = s.dist; side = -side;
    });
  }

  // ------------------------------------------------------------------ the walls
  /** Points along wall k about half a metre apart, with the height of its top and of the ground before it; broken where there is no wall. */
  private runs(k: number): { deg: number; s: number; top: number; low: number }[][] {
    const w = this.world, out: { deg: number; s: number; top: number; low: number }[][] = [[]], level = k ? TOPS[k - 1] : TEA.court;
    for (let deg = FROM - 7, s = 0; deg <= TO + 7;) {
      const R = ring(k, deg), whole1 = whole(deg), [ax, az] = at(R - WALK, deg), [bx, bz] = at(R + 0.42, deg);
      const top = whole1 > 0.995 ? level : w.terrainAt(ax, az) + 0.02, low = Math.min(w.terrainAt(bx, bz), top);
      if (top - low > 0.2 && whole1 > 0.02) out[out.length - 1].push({ deg, s, top, low });
      else if (out[out.length - 1].length) out.push([]);
      const d = 0.5 / R * 180 / Math.PI;
      deg += d; s += 0.5;
    }
    return out.filter((r) => r.length > 3);
  }

  private walls(near: BatchItem[], core: Masonry, solids: number[]): void {
    const M = new THREE.Matrix4();
    for (let k = 0; k < WALLS; k++) for (const run of this.runs(k)) {
      const first = run[0].s, end = run[run.length - 1].s, sections = Array.from({ length: Math.max(1, Math.round((end - first) / 13)) }, () => new Masonry());
      const pick = (s: number) => sections[Math.min(sections.length - 1, Math.max(0, Math.floor((s - first) / (end - first) * sections.length)))];
      const where = (s: number) => { const i = Math.min(run.length - 2, Math.max(0, Math.floor((s - first) / 0.5))), t = Math.min(1, Math.max(0, (s - run[i].s) / 0.5)), a = run[i], b = run[i + 1]; return { deg: a.deg + (b.deg - a.deg) * t, top: a.top + (b.top - a.top) * t, low: a.low + (b.low - a.low) * t }; };
      const P = (s: number, out: number, y: number): P3 => { const { deg } = where(s), [x, z] = at(ring(k, deg) + out, deg); return [x, y, z]; };
      const cut = (lo: number, hi: number): number[] => { const at = [first]; while (end - at[at.length - 1] > hi) at.push(at[at.length - 1] + this.rnd(lo, hi)); at.push(end); return at; };
      const paved = (s: number, out: number) => { const q = where(s), p = P(s, out, 0); return this.fromPath(p[0], p[2]) < 1.05 && this.world.deckAt(p[0], p[2], q.top + 0.4) > q.top - 0.02; };
      // courses from the coping down: the stones get bigger towards the foot, no two courses are of one height
      for (let d = THICK, c = 0; d < 1.9; c++) {
        const tall = this.rnd(0.2, 0.3) + Math.min(0.1, c * 0.03), joints = cut(0.32 + c * 0.04, 0.86 + c * 0.07);
        for (let i = 1; i < joints.length; i++) {
          const a = joints[i - 1] + 0.004, b = joints[i] - 0.004, A = where(a), B = where(b);
          if (A.top - d < A.low - 0.02 && B.top - d < B.low - 0.02) continue;
          const mid = where((a + b) / 2), c1 = at(1, mid.deg), ox = c1[0] - TEA.x, oz = c1[1] - TEA.z, moss = Math.max(0, 0.42 - (mid.top - d - mid.low) * 0.6) * this.rnd(0.2, 1);
          pick(a).face(P(b, 0, B.top - d - tall), P(a, 0, A.top - d - tall), P(a, 0, A.top - d), P(b, 0, B.top - d), ox, oz, this.rnd(0.015, 0.055), this.tone(0.95, moss));
        }
        d += tall;
      }
      // the coping with its lip, then two courses of flags that make the walk along the edge
      const flat = (joints: number[], out: number, inner: number, drop: number, up: number, rough: number, f: number) => {
        for (let i = 1; i < joints.length; i++) {
          const a = joints[i - 1] + JOINT / 2, b = joints[i] - JOINT / 2, A = where(a), B = where(b), y = up + this.rnd(-0.004, 0.006), m = (out + inner) / 2;
          if (paved((a + b) / 2, m)) continue;
          pick(a).slab([P(a, out, A.top + y), P(b, out, B.top + y), P(b, inner - this.rnd(0, rough), B.top + y), P(a, inner - this.rnd(0, rough), A.top + y)], drop, this.tone(f, this.rnd() < 0.3 ? this.rnd(0, 0.22) : 0), 0.016, 0.5);
        }
      };
      flat(cut(0.6, 1.15), LIP, -COPING, THICK, 0.012, 0, 1.04);
      flat(cut(0.42, 0.85), -COPING - JOINT, -0.74, 0.1, 0.006, 0, 0.98);
      flat(cut(0.35, 0.8), -0.74 - JOINT, -WALK + 0.05, 0.1, 0.002, 0.09, 0.95);
      sections.forEach((g) => { if (!g.empty) near.push({ geometry: g.geometry(), matrix: M, far: 150, shade: 45 }); });
      // what the joints show, and all that is seen from far away; and what a body meets
      const T: Tone = [0.5, 0.49, 0.44];
      for (let i = 0; i + 1 < run.length; i += 2) {
        const a = run[i].s, b = run[Math.min(run.length - 1, i + 2)].s, A = where(a), B = where(b);
        core.quad(P(b, -0.03, B.low - 0.4), P(a, -0.03, A.low - 0.4), P(a, -0.03, A.top - 0.03), P(b, -0.03, B.top - 0.03), T, 0.75, 1);
        core.quad(P(a, -0.03, A.top - 0.03), P(a, -WALK, A.top - 0.03), P(b, -WALK, B.top - 0.03), P(b, -0.03, B.top - 0.03), T);
        const q = [P(a, LIP * 0.5, A.low - 0.5), P(b, LIP * 0.5, B.low - 0.5), P(b, LIP * 0.5, B.top + 0.01), P(a, LIP * 0.5, A.top + 0.01), P(a, -WALK, A.top + 0.01), P(b, -WALK, B.top + 0.01), P(b, -WALK, B.top - 0.5), P(a, -WALK, A.top - 0.5)];
        for (const [e, f, g] of [[1, 0, 3], [1, 3, 2], [3, 4, 5], [3, 5, 2], [4, 7, 6], [4, 6, 5]]) solids.push(...q[e], ...q[f], ...q[g]);
      }
      this.stepping(k, where, P, first, end, near, solids);
    }
  }

  /** Long stones that stick out of the wall, one above the other, in every gap between the rows: the pickers' way up. */
  private stepping(k: number, where: (s: number) => { deg: number; top: number; low: number }, P: (s: number, out: number, y: number) => P3, first: number, end: number, near: BatchItem[], solids: number[]): void {
    if (k === 0 || k > TOPS.length - 1) return;
    let last = -99;
    for (let s = first + 1; s < end - 2.2; s += 0.25) {
      const w = where(s + 0.75);
      if (this.lane(k, w.deg) > 0.2 || s - last < 5 || whole(w.deg) < 1) continue;
      const p = P(s + 0.75, 0.3, 0);
      if (this.fromPath(p[0], p[2]) < 3.4) continue;
      last = s;
      const g = new Masonry(), n = 4, rise = (w.top - w.low) / (n + 1);
      for (let i = 0; i < n; i++) {
        const a = s + i * 0.37, b = a + 0.46 + this.rnd(-0.03, 0.03), y = w.low + rise * (i + 1), out = 0.44 + this.rnd(-0.03, 0.03);
        const rim: P3[] = [P(a, -0.05, y), P(b, -0.05, y), P(b, out, y), P(a, out, y)];
        g.slab(rim, 0.14, this.tone(1.03, 0.08), 0.022, 0.55);
        g.quad(P(a, out, y - 0.14), P(b, out, y - 0.14), P(b, 0, y - 0.14), P(a, 0, y - 0.14), [0.4, 0.4, 0.37], 0.5);
      }
      g.solids(solids);
      near.push({ geometry: g.geometry(), matrix: new THREE.Matrix4(), far: 110, shade: 30 });
    }
  }

  // ------------------------------------------------------------------
  build(assets: GameAssets, dressing: Dressing): void {
    const tex = assets.tex, opts: FoliageOpts = { kind: 'tri-stone', windAmp: 0, barkTex: tex.stone_c, barkNormal: tex.stone_n, barkScale: 0.5, cutaway: false };
    const mat = makePropMaterial(opts), depth = makeDepthMaterial(opts), near: BatchItem[] = [], far = new Masonry(), sides = new Masonry(), guard: number[] = [], solids: number[] = [];
    for (const { paving, path } of this.stone) {
      const rails = new Uint8Array(path.stations.length);
      paving.rails(rails);
      if (!path.wild) rails.fill(0);                                     // the steps through the tea are open to both sides
      paving.lay(near, far, sides, rails, guard);
      if (paving !== this.stone[0].paving) this.stone[0].paving.adoptRails(paving);
    }
    this.walls(near, far, solids);
    const add = (items: BatchItem[], shadow: boolean) => {
      const m = new StaticBatch(items, mat, false, ['position', 'normal', 'color']);
      m.customDepthMaterial = depth; m.castShadow = shadow; m.receiveShadow = true;
      dressing.batch(m); this.meshes.push(m);
    };
    add(near, true);
    add([{ geometry: far.geometry(), matrix: new THREE.Matrix4(), far: 1e6, shade: 0 }], false);
    dressing.solid('stonePath', sides.solids());
    dressing.solid('stoneRail', guard);
    dressing.solid('stonePath', solids, true);
    this.stone[0].paving.railing(assets, dressing);
    for (const l of this.lampPosts) dressing.place('lampPost', l.x, l.z, l.yaw, { y: l.y - 0.05, solid: 'post', far: 320 });
    this.rows(assets, dressing);
    if (import.meta.env.DEV) console.info(`[tea] ${this.bushes.length} lengths of tea, walls and paths ${near.reduce((n, i) => n + i.geometry.index!.count / 3, 0)} triangles near, ${far.tris} far`);
  }

  private rows(assets: GameAssets, dressing: Dressing): void {
    const models = ['teaRowA', 'teaRowB'].map((n) => assets.props.get(n)!), lots = new Map<string, BatchItem[]>(), d = new THREE.Object3D();
    this.bushes.forEach((b, i) => {
      d.position.set(b.x, b.y - 0.02, b.z); d.rotation.set(0, b.yaw + (b.flip ? Math.PI : 0), 0); d.scale.set(1, 0.94 + 0.12 * ((i * 0.618) % 1), 1); d.updateMatrix();
      const matrix = d.matrix.clone();
      for (const part of models[i % 2]) {
        const items = lots.get(part.key) ?? lots.set(part.key, []).get(part.key)!;
        if (part.key === 'leaf') items.push({ geometry: part.lods[0], matrix, far: 15, shade: 15 }, { geometry: part.lods[1], matrix, near: 15, far: 52, shade: 30 }, { geometry: part.lods[2], matrix, near: 52, far: 520, shade: 0 });
        else items.push({ geometry: part.lods[0], matrix, far: 9, shade: 0 });
      }
    });
    for (const part of models[0]) {
      const dm = dressMaterial(part, assets.tex), b = new StaticBatch(lots.get(part.key)!, dm.mat);
      if (dm.depth) b.customDepthMaterial = dm.depth;
      b.castShadow = part.key === 'leaf'; b.receiveShadow = true; b.speck = false;
      dressing.batch(b); this.meshes.push(b);
    }
    // one does not walk through a clipped row: a low core along each piece
    const tris: number[] = [];
    for (const b of this.bushes) {
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), q = [[-0.58, -0.2, 0], [0.58, -0.2, 0], [0.58, 0.2, 0], [-0.58, 0.2, 0], [-0.58, -0.2, 0.62], [0.58, -0.2, 0.62], [0.58, 0.2, 0.62], [-0.58, 0.2, 0.62]].map(([u, v, h]) => [b.x + c * u + s * v, b.y + h, b.z - s * u + c * v]);
      for (const f of [[0, 1, 5], [0, 5, 4], [2, 3, 7], [2, 7, 6], [1, 2, 6], [1, 6, 5], [3, 0, 4], [3, 4, 7], [4, 5, 6], [4, 6, 7]]) for (const i of f) tris.push(...q[i]);
    }
    dressing.solid('teaRow', tris);
  }

  /** The terrace somebody stands on, or -1. */
  terraceAt(x: number, z: number): number {
    const [r, deg] = polar(x, z);
    if (whole(deg) < 0.5) return -1;
    for (let k = TOPS.length - 1; k >= 0; k--) if (r > ring(k, deg)) return r < ring(k + 1, deg) ? k : -1;
    return -1;
  }
}
