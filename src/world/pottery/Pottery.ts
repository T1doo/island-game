import * as THREE from 'three';
import type { GameAssets } from '../../core/Assets';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../../render/materials';
import { StaticBatch, type BatchItem } from '../../render/StaticBatch';
import type { Dressing } from '../Dressing';
import type { Landmarks } from '../Landmarks';
import { Masonry, greened, type P3, type Tone } from '../Masonry';
import { Paving, TONES } from '../Paving';
import type { World } from '../World';
import { ARCH, BRIDGE, KILN, REACH, deckOf, potteryWay, type PotteryWay } from './ground';

const WARM: [number, number, number] = [0.8, 0.5, 0.26];

/** The stone way to 溪山窑 and the arch that carries it over the river (planned in ground.ts). */
export class Pottery {
  private way: PotteryWay | null = potteryWay();
  private paving: Paving | null = null;
  private posts: { x: number; y: number; z: number; yaw: number }[] = [];
  private seed = 4711;

  constructor(private world: World, landmarks: Landmarks) {
    for (let z = KILN.top - 3; z < KILN.foot + 2; z += 3) for (const o of [-5, -2, 2, 5]) world.keepClear(KILN.x + o, z, 2.6);
    if (!this.way) return;
    const { stations: S, over: [a, b] } = this.way;
    this.paving = new Paving(world, S, false, 6203, this.way.joints);
    this.paving.below = (x, z) => {                                       // over the river it stands on its own walls
      const t = (x - BRIDGE.x) * BRIDGE.dx + (z - BRIDGE.z) * BRIDGE.dz, o = Math.abs((x - BRIDGE.x) * -BRIDGE.dz + (z - BRIDGE.z) * BRIDGE.dx);
      return t > REACH.west && t < REACH.east && o < 2.2 ? deckOf(t) - 0.12 : world.surfaceTerrainAt(x, z);
    };
    for (let i = a; i <= b; i++) for (const o of [-3, 0, 3]) world.keepClear(S[i].x - S[i].dz * o, S[i].z + S[i].dx * o, 2.4);
    // a lamp at either foot of the bridge, one before the gate
    const end = S[S.length - 1].dist, far = (d: number): number => Math.max(0, S.findIndex((s) => s.dist >= d));
    for (const [i, side] of [[a, 1], [b + 1, -1], [far(end - 2.6), 1]] as const) {
      const s = S[i], x = s.x - s.dz * 1.75 * side, z = s.z + s.dx * 1.75 * side, yaw = Math.atan2(s.x - x, s.z - z), y = world.terrainAt(x, z);
      this.posts.push({ x, y, z, yaw });
      landmarks.lamps.push({ x: x + Math.sin(yaw) * 0.6, y: y + 2.55, z: z + Math.cos(yaw) * 0.6, r: 7.5, color: WARM, floor: s.y });
    }
  }

  private rnd(a = 0, b = 1): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return a + (b - a) * ((this.seed >>> 0) / 4294967296); }
  private tone(f = 1, moss = 0): Tone { const t = TONES[Math.floor(this.rnd() * TONES.length)], k = f * this.rnd(0.92, 1.06); return greened([Math.min(1, t[0] * k), Math.min(1, t[1] * k), Math.min(1, t[2] * k)], moss); }

  build(assets: GameAssets, dressing: Dressing): void {
    const way = this.way, paving = this.paving;
    if (!way || !paving) return;
    const tex = assets.tex, opts: FoliageOpts = { kind: 'tri-stone', windAmp: 0, barkTex: tex.stone_c, barkNormal: tex.stone_n, barkScale: 0.5, cutaway: false };
    const mat = makePropMaterial(opts), depth = makeDepthMaterial(opts), near: BatchItem[] = [], far = new Masonry(), sides = new Masonry(), guard: number[] = [], solids: number[] = [];
    const rails = new Uint8Array(way.stations.length);
    paving.rails(rails);
    for (let i = way.over[0] + 1; i <= way.over[1]; i++) rails[i] = 3;
    paving.lay(near, far, sides, rails, guard);
    this.arch(near, far, solids);
    const add = (items: BatchItem[], shadow: boolean) => {
      const m = new StaticBatch(items, mat, false, ['position', 'normal', 'color']);
      m.customDepthMaterial = depth; m.castShadow = shadow; m.receiveShadow = true;
      dressing.batch(m);
    };
    add(near, true);
    add([{ geometry: far.geometry(), matrix: new THREE.Matrix4(), far: 1e6, shade: 0 }], false);
    dressing.solid('stonePath', sides.solids());
    dressing.solid('stoneRail', guard);
    dressing.solid('stonePath', solids);                                 // as drawn, not filled down to the ground: one can wade and swim under the arch
    paving.railing(assets, dressing);
    for (const l of this.posts) dressing.place('lampPost', l.x, l.z, l.yaw, { y: l.y - 0.05, solid: 'post', far: 320 });
  }

  /** The arch: a ring of wedge stones on each face, coursed walls over it up to the paving, and the vault one sees from the raft. */
  private arch(near: BatchItem[], far: Masonry, solids: number[]): void {
    const B = BRIDGE, W = B.half + 0.06, g = new Masonry();
    const P = (t: number, o: number, y: number): P3 => [B.x + B.dx * t - B.dz * o, y, B.z + B.dz * t + B.dx * o];
    const inner = (q: number, grow = 0): [number, number] => [-(ARCH.span + grow) * Math.cos(q), ARCH.spring + (ARCH.rise + grow) * Math.sin(q)];
    /** underside of the wall at t: the back of the ring, or the ground */
    const under = (t: number): number => { const a = ARCH.span + 0.42; return Math.abs(t) < a ? ARCH.spring + (ARCH.rise + 0.42) * Math.sqrt(1 - (t / a) ** 2) : ARCH.spring - 0.9; };
    const n = 19;
    for (const s of [-1, 1]) {
      const ox = -B.dz * s, oz = B.dx * s, face = (a: P3, b: P3, c: P3, d: P3, proud: number, tone: Tone) => (s > 0 ? g.face(b, a, d, c, ox, oz, proud, tone) : g.face(a, b, c, d, ox, oz, proud, tone));
      for (let k = 0; k < n; k++) {                                       // wedge stones, the middle one bigger
        const q0 = Math.PI * k / n + 0.004, q1 = Math.PI * (k + 1) / n - 0.004, key = k === (n - 1) / 2, d = key ? 0.56 : k % 2 ? 0.42 : 0.38;
        const [a0, b0] = inner(q0), [a1, b1] = inner(q1), [c0, d0] = inner(q0, d), [c1, d1] = inner(q1, d), damp = Math.max(0, 0.5 - Math.sin((q0 + q1) / 2)) * 0.8;
        face(P(a0, s * W, b0), P(a1, s * W, b1), P(c1, s * W, d1), P(c0, s * W, d0), key ? 0.12 : 0.07, this.tone(key ? 1.08 : 1, damp * this.rnd(0.4, 1)));
      }
      // walls in courses
      for (let y = B.crown - 0.12, c = 0; y > ARCH.spring - 0.8; c++) {
        const tall = this.rnd(0.24, 0.32), low = y - tall;
        for (let t = REACH.west - 0.05 - (c % 2) * 0.24; t < REACH.east + 0.05;) {
          const w = this.rnd(0.42, 0.82), t0 = Math.max(REACH.west - 0.05, t) + 0.004, t1 = Math.min(REACH.east + 0.05, t + w) - 0.004;
          t += w;
          if (t1 - t0 < 0.08) continue;
          const top = (u: number) => Math.min(y, deckOf(u) - 0.1) - 0.004, foot = (u: number) => Math.max(low, under(u)) + 0.004;
          if (top(t0) - foot(t0) < 0.03 && top(t1) - foot(t1) < 0.03) continue;
          const wet = Math.max(0, 0.6 - (low - B.water) * 0.55) * this.rnd(0.3, 1);
          face(P(t0, s * W, Math.min(foot(t0), top(t0))), P(t1, s * W, Math.min(foot(t1), top(t1))), P(t1, s * W, top(t1)), P(t0, s * W, top(t0)), this.rnd(0.012, 0.045), this.tone(0.94, wet));
        }
        y = low;
      }
    }
    const M = 20;
    for (let k = 0; k < M; k++) {                                         // the vault, in rows of stones
      const q0 = Math.PI * k / M, q1 = Math.PI * (k + 1) / M, [a0, b0] = inner(q0), [a1, b1] = inner(q1), cut = [-W, -W / 3 + this.rnd(-0.2, 0.2), W / 3 + this.rnd(-0.2, 0.2), W];
      for (let i = 0; i < 3; i++) {
        const t = this.tone(0.8, Math.max(0, 0.6 - Math.sin((q0 + q1) / 2)) * this.rnd(0.3, 0.9)), e = 0.006;
        g.quad(P(a0, cut[i] + e, b0), P(a0, cut[i + 1] - e, b0), P(a1, cut[i + 1] - e, b1), P(a1, cut[i] + e, b1), t, 0.85);
        g.quad(P(a1, cut[i] + e, b1), P(a1, cut[i + 1] - e, b1), P(a0, cut[i + 1] - e, b0), P(a0, cut[i] + e, b0), t, 0.85);
      }
    }
    near.push({ geometry: g.geometry(), matrix: new THREE.Matrix4(), far: 170, shade: 90 });
    // what shows in the joints and from far away, and what the raft and a swimmer meet
    const T: Tone = [0.46, 0.46, 0.42], H = new Masonry();
    for (const m of [far, H]) for (const s of [-1, 1]) {
      const O = s * (W - (m === far ? 0.02 : 0));
      for (let t = REACH.west; t < REACH.east - 0.01; t += 0.5) {
        const u = Math.min(REACH.east, t + 0.5), lo = (v: number) => (Math.abs(v) < ARCH.span ? inner(Math.acos(-v / ARCH.span))[1] : ARCH.spring - 0.9), q: [P3, P3, P3, P3] = [P(t, O, lo(t)), P(u, O, lo(u)), P(u, O, deckOf(u) - 0.08), P(t, O, deckOf(t) - 0.08)];
        if (s > 0) m.quad(q[1], q[0], q[3], q[2], T, 0.8, 1); else m.quad(...q, T, 0.8, 1);
      }
      for (let k = 0; k < 12; k++) { const [a0, b0] = inner(Math.PI * k / 12, 0.03), [a1, b1] = inner(Math.PI * (k + 1) / 12, 0.03); if (s > 0) m.quad(P(a1, -W, b1), P(a1, W, b1), P(a0, W, b0), P(a0, -W, b0), T, 0.6); }
    }
    H.solids(solids);
  }
}
