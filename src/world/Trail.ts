import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { StaticBatch, type BatchItem } from '../render/StaticBatch';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../render/materials';
import type { Dressing } from './Dressing';
import { Masonry, type P3 } from './Masonry';
import { DETAIL, Paving } from './Paving';
import type { RoutePlan, Station } from './routePlan';
import { TrailSide } from './TrailSide';
import { forestWays } from './waysGround';
import type { World } from './World';

/**
 * The stone path from the beach to the summit: slabs laid in courses between kerbs on the easy stretches, steps with
 * sloping side stones where it climbs, dry-stone walls where it leaves the ground, and stone posts with iron chains
 * along the drops. The way itself (where it runs and how steeply) comes from routePlan.ts.
 */
export class Trail extends Paving {
  /** what stands beside it */
  readonly side: TrailSide;
  /** the first metres of the paths that leave it, laid in stone down (or up) to the ground they run on */
  private spurs: { station: number; sd: number; at: P3[] }[] = [];
  private others: { paving: Paving; rails: Uint8Array }[] = [];

  constructor(world: World, private plan: RoutePlan) {
    super(world, plan.stations);
    for (const p of world.meta.paths) if (p.id !== 'main' && p.id !== 'summit' && !forestWays().some((w) => w.id === p.id)) for (const pts of [p.pts, p.pts.slice().reverse()]) this.spur(pts.map((q) => [q[0], q[2]]));
    this.side = new TrailSide(world, plan);
  }

  /**
   * Another path in the same stone, away from the trail (the islands off the bay). It is drawn together with the trail and
   * costs no draw call of its own. `ground`: what its walls stand on; `bridge`: the stations with a railing on both
   * sides in any case; `open`: places [x, z, r] where something joins and no railing stands; `closed`: it ends in a
   * terrace with a railing all round. Call before the plants are placed.
   */
  annex(S: Station[], ground: (x: number, z: number) => number, bridge: [number, number] | null, open: number[][] = [], closed = false): void {
    const paving = new Paving(this.world, S, false, 501 + this.others.length * 31), rails = new Uint8Array(S.length), last = S.length - 1;
    paving.below = ground; paving.closed = closed;
    paving.rails(rails);
    if (bridge) for (let i = bridge[0]; i <= bridge[1]; i++) rails[i] = 3;
    for (const [x, z, r] of open) S.forEach((s, i) => { if (Math.hypot(x - s.x, z - s.z) < r) rails[i] &= ~((z - s.z) * s.dx - (x - s.x) * s.dz > 0 ? 2 : 1); });
    if (closed) { let k = last; while (k > 0 && S[k - 1].half > S[last].half - 0.05) k--; for (; k <= last; k++) rails[k] = 3; }
    this.others.push({ paving, rails });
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
    for (let k = 0; k + 1 < keep.length; k++) { const a = keep[k], b = keep[k + 1]; w.addDeck(a[0], a[2], a[1], b[0], b[2], b[1], 0.74, undefined, undefined, 0.1, 0.1).solid = true; w.keepClear(b[0], b[2], 1.2); }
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

  override rails(out: Uint8Array): void {
    super.rails(out);
    const S = this.S;
    for (const p of this.spurs) for (let i = Math.max(0, p.station - 5); i <= p.station + 5; i++) {
      const s = S[i];
      if (p.at.slice(0, 3).some((q) => Math.abs((q[0] - s.x) * s.dx + (q[2] - s.z) * s.dz) < 1.35)) out[i] &= ~(p.sd > 0 ? 2 : 1);
    }
    // and none across the paths that ForestWays.ts lays
    for (const m of forestWays().flatMap((w) => w.mouths)) S.forEach((s, i) => {
      const across = (m.x - s.x) * -s.dz + (m.z - s.z) * s.dx;
      if (Math.abs((m.x - s.x) * s.dx + (m.z - s.z) * s.dz) < m.r + 0.1 && Math.abs(across) < s.half + 0.6) out[i] &= ~(across > 0 ? 2 : 1);
    });
  }

  build(assets: GameAssets, dressing: Dressing, rails: Uint8Array): void {
    const tex = assets.tex;
    const opts: FoliageOpts = { kind: 'tri-stone', windAmp: 0, barkTex: tex.stone_c, barkNormal: tex.stone_n, barkScale: 0.5, cutaway: false };
    const mat = makePropMaterial(opts), depth = makeDepthMaterial(opts);
    const near: BatchItem[] = [], far = new Masonry(), walls = new Masonry(), guard: number[] = [];
    this.lay(near, far, walls, rails, guard);
    const ribbons = [far];
    for (const o of this.others) { const ribbon = new Masonry(); o.paving.lay(near, ribbon, walls, o.rails, guard); this.adoptRails(o.paving); ribbons.push(ribbon); }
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
    if (import.meta.env.DEV) console.info(`[trail] ${this.stretches.length} stretches, ${near.length} sections, ${verts} vertices, ${tris} triangles, ribbon ${far.tris}; ${this.posts.length} posts, ${this.chains.length} chains, ${this.side.items.length} things beside the path, ${this.side.piers.length} footings`);
  }

}
