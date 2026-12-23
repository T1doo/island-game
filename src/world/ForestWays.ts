import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../render/materials';
import { StaticBatch, type BatchItem } from '../render/StaticBatch';
import type { Dressing } from './Dressing';
import { JETTY, lakeEdge } from './Lake';
import { Masonry } from './Masonry';
import { Paving, SHORE } from './Paving';
import { COAST, PLACES } from './coast/plan';
import type { Station } from './routePlan';
import { COURT, LOOKOUT } from './springs/ground';
import { Timber, TimberKit, V } from './Timber';
import { BRANCHES, forestWays, lakeLanding, type Way } from './waysGround';
import type { World } from './World';

/** Boards of the lake walk: how deep one is, from one to the next, and beyond which distance only a strip stands for them. */
const BOARD = 0.142, PITCH = 0.153, FAR = 78, SECTION = 10;
/** A batch keeps colours up to 1: brighter ones are brought down to it with their hue. */
function capped(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const c = g.getAttribute('color').array as Float32Array;
  for (let i = 0; i < c.length; i += 3) { const m = Math.max(1, c[i], c[i + 1], c[i + 2]); c[i] /= m; c[i + 1] /= m; c[i + 2] /= m; }
  return g;
}
/** From post to post, and how high the ropes hang. */
const BAY = 2, RAIL = 0.96;

/**
 * The footpaths of the island as they are walked: flagstones with moss between them and field stones along the edge, steps
 * where they climb, round the lake a boardwalk with a rope rail towards the water, and boards on the sand of the beaches. Where they run and how
 * high they lie is planned in waysGround.ts.
 */
export class ForestWays {
  /** everything drawn, for measuring what it costs */
  readonly meshes: THREE.Object3D[] = [];
  private stone: { paving: Paving; way: Way; S: Station[] }[] = [];

  constructor(private world: World) {
    const all = forestWays(), mouths = all.flatMap((w) => w.mouths.map((m) => ({ ...m, of: w })));
    all.forEach((way, n) => {
      const B = way.boards, S = way.stations.map((s, i): Station => B.some(([a, b]) => i >= a && i <= b) ? { ...s, half: 0, kind: 1 } : s);
      const paving = new Paving(world, S, true, 301 + n * 57, way.joints);
      if (COAST[way.id]) paving.look = SHORE;
      paving.gaps.push(...mouths.filter((m) => m.of !== way), ...BRANCHES);
      // the paved places by the springs lie open to the path
      if (way.id === 'springs') paving.gaps.push(...[COURT, LOOKOUT].map(({ x, z, r }) => ({ x, z, r: r - 0.15 })));
      this.stone.push({ paving, way, S });
      for (const b of B) this.walkway(way, b);
    });
  }

  /** The boards carry the feet from one apron of stone to the other. */
  private walkway(way: Way, [a, b]: [number, number]): void {
    const S = way.stations, w = this.world;
    for (let i = a; i < b; i++) { const p = S[i], q = S[i + 1]; w.addDeck(p.x, p.z, p.y, q.x, q.z, q.y, p.half - 0.02, undefined, undefined, 0.3, 0.3).wood = true; }
    for (let i = a; i <= b; i++) w.keepClear(S[i].x, S[i].z, 1.35);
    const L = way.id === 'lakeside' ? lakeLanding() : null;
    if (L) { w.addDeck(L.x, L.z0, L.y0, L.x, L.z1, L.y1, L.half, undefined, undefined, 0.3, 0.3).wood = true; w.keepClear(L.x, (L.z0 + L.z1) / 2, 1.9); }
  }

  build(assets: GameAssets, dressing: Dressing): void {
    const tex = assets.tex, opts: FoliageOpts = { kind: 'tri-stone', windAmp: 0, barkTex: tex.stone_c, barkNormal: tex.stone_n, barkScale: 0.5, cutaway: false };
    const mat = makePropMaterial(opts), depth = makeDepthMaterial(opts), near: BatchItem[] = [], far = new Masonry(), walls = new Masonry(), guard: number[] = [];
    for (const { paving, way, S } of this.stone) {
      const rails = new Uint8Array(S.length);
      paving.rails(rails);
      // none on the place it comes from
      for (const j of way.joints) S.forEach((p, i) => { if (Math.hypot(p.x - j.x, p.z - j.z) < 6 && (p.x - j.x) * j.nx + (p.z - j.z) * j.nz < 0.3) rails[i] = 0; });
      if (COAST[way.id]) S.forEach((p, i) => { if (PLACES.some((o) => Math.hypot(p.x - o.x, p.z - o.z) < o.r)) rails[i] = 0; });
      paving.lay(near, far, walls, rails, guard);
      if (paving !== this.stone[0].paving) this.stone[0].paving.adoptRails(paving);
    }
    const add = (items: BatchItem[], shadow: boolean) => {
      const m = new StaticBatch(items, mat, false, ['position', 'normal', 'color']);
      m.customDepthMaterial = depth; m.castShadow = shadow; m.receiveShadow = true;
      dressing.batch(m); this.meshes.push(m);
    };
    add(near, true);
    add([{ geometry: far.geometry(), matrix: new THREE.Matrix4(), far: 1e6, shade: 0 }], false);
    dressing.solid('stonePath', walls.solids());
    dressing.solid('stoneRail', guard);
    this.stone[0]?.paving.railing(assets, dressing);
    const kit = new TimberKit(assets), planks: BatchItem[] = [], thin: BatchItem[] = [], strip: BatchItem[] = [];
    for (const { way } of this.stone) for (const b of way.boards) this.boardwalk(way, b, planks, thin, strip, dressing);
    for (const [items, m, d, shadow] of [[planks, kit.planks, kit.depth.planks, true], [thin, kit.plain, kit.depth.plain, true], [strip, kit.planks, kit.depth.planks, false]] as const) {
      const b = new StaticBatch(items, m, false, ['position', 'normal', 'color', 'uv']);
      b.customDepthMaterial = d; b.castShadow = shadow; b.receiveShadow = true;
      dressing.batch(b); this.meshes.push(b);
    }
    if (import.meta.env.DEV) console.info(`[ways] ${near.length} sections, ${near.reduce((n, i) => n + i.geometry.getAttribute('position').count, 0)} vertices, ${near.reduce((n, i) => n + i.geometry.index!.count / 3, 0)} triangles, ribbon ${far.tris}`);
  }

  // ------------------------------------------------------------------ the boardwalk
  private boardwalk(way: Way, [ia, ib]: [number, number], planks: BatchItem[], thin: BatchItem[], strip: BatchItem[], dressing: Dressing): void {
    const S = way.stations, w = this.world, lake = way.id === 'lakeside', coast = !!COAST[way.id], d0 = S[ia].dist, d1 = S[ib].dist;
    /** a point `d` metres along, `l` to the right, on the boards */
    const pt = (d: number, l = 0, up = 0): THREE.Vector3 => {
      let i = ia;
      const guess = Math.min(ib - 1, Math.max(ia, ia + Math.floor((d - d0) / (d1 - d0) * (ib - ia)) - 1));
      for (i = guess; i > ia && S[i].dist > d; i--);
      while (i < ib - 1 && S[i + 1].dist <= d) i++;
      const p = S[i], q = S[i + 1], t = (d - p.dist) / (q.dist - p.dist || 1), u = THREE.MathUtils.clamp(t, 0, 1);
      let dx = p.dx + (q.dx - p.dx) * u, dz = p.dz + (q.dz - p.dz) * u; const k = Math.hypot(dx, dz) || 1; dx /= k; dz /= k;
      return V(p.x + (q.x - p.x) * t - dz * l, p.y + (q.y - p.y) * u + up, p.z + (q.z - p.z) * t + dx * l);
    };
    const H = S[ia].half, solids: number[] = [];
    const bays = Math.round((d1 - d0) / BAY), bay = (d1 - d0) / bays, ground = (p: THREE.Vector3) => w.terrainAt(p.x, p.z);
    // a rope rail towards the water and wherever the ground falls away, a toe rail on the other side; none where one steps off to the jetty
    const mouths = [...forestWays().filter((o) => o !== way).flatMap((o) => o.mouths), ...way.mouths];
    const roped = (d: number, sd: number) => { if (!lake && !coast) return false; const p = pt(d, sd * (H + 0.9)), q = pt(d, sd * (H + 0.2)); return (lake && lakeEdge(p.x, p.z) < lakeEdge(pt(d).x, pt(d).z) && lakeEdge(p.x, p.z) < 9) || q.y - Math.min(ground(q), ground(p)) > 0.75; };
    const open = (d: number, sd: number) => { if (!lake || !roped(d, sd)) return false; const p = pt(d, sd * H); return Math.hypot(p.x - JETTY.x, p.z - JETTY.shore) < 4.4 && Math.abs(p.x - JETTY.x) < 1.25; };
    const sections = Math.max(1, Math.round((d1 - d0) / SECTION / bay * bay)), per = Math.ceil(bays / sections);
    for (let s = 0; s * per < bays; s++) {
      const t = new Timber(400 + s), low = new Timber(700 + s), from = s * per, to = Math.min(bays, from + per), a = d0 + from * bay, b = d0 + to * bay;
      for (let d = a + PITCH / 2; d < b - 0.01; d += PITCH) {
        const e = H - 0.015 + t.rnd() * 0.05, f = H - 0.015 + t.rnd() * 0.05;
        t.board(pt(d, -e, -0.022), pt(d, f, -0.022), BOARD - t.rnd() * 0.006, 0.044);
        if (d - a < 0.1 || t.rnd() < 1) t.plain.thin(() => { for (const l of [-H + 0.16, H - 0.16]) for (const q of [-0.04, 0.04]) t.plain.box(pt(d + q, l, 0.001), V(0.007, 0, 0), V(0, 0.003, 0), V(0, 0, 0.007), [0.07, 0.06, 0.055]); });
      }
      for (let k = from; k < to; k++) {
        const p = d0 + k * bay, q = p + bay;
        for (const sd of [-1, 1]) {
          // two bearers under the boards, on posts that stand in the ground
          t.board(pt(p - 0.02, sd * (H - 0.16), -0.13), pt(q + 0.02, sd * (H - 0.16), -0.13), 0.09, 0.17, undefined, true);
          const foot = pt(p, sd * (H - 0.16), -0.2);
          if (foot.y > ground(foot) - 0.05) t.log(V(foot.x, ground(foot) - 0.45, foot.z), foot, 0.075);
          const rope = roped(p + bay / 2, sd), here = open(p + bay / 2, sd);
          if (here) continue;
          if (!rope) {      // a pole lying along the edge, but not across the mouth of another path
            const m = pt(p + bay / 2, sd * H);
            if (mouths.some((o) => Math.hypot(o.x - m.x, o.z - m.z) < o.r + bay / 2 - 0.1)) continue;
            t.pole(pt(p + 0.04, sd * (H - 0.08), 0.075), pt(q - 0.04, sd * (H - 0.08), 0.075), 0.042);
            for (const e of [0.25, bay - 0.25]) { const c = pt(p + e, sd * (H - 0.05), 0.02); t.log(V(c.x, c.y - 0.03, c.z), c, 0.03); t.lash(pt(p + e, sd * (H - 0.05), 0.075), pt(p + e + 0.1, sd * (H - 0.05), 0).sub(pt(p + e, sd * (H - 0.05), 0)), 0.05, 0.07); }
            continue;
          }
          for (const at of [p, q]) {
            const other = at === p ? p - bay / 2 : q + bay / 2, done = at === p && k > 0 && roped(other, sd) && !open(other, sd);
            if (done) continue;
            const c = pt(at, sd * (H - 0.03)), g = Math.min(ground(c), c.y - 0.1);
            t.log(V(c.x, g - 0.4, c.z), V(c.x, c.y + RAIL + 0.08, c.z), 0.058);
            t.plain.pole(V(c.x, c.y + RAIL + 0.08, c.z), V(c.x, c.y + RAIL + 0.115, c.z), 0.066, 0.03, 8, [0.3, 0.22, 0.14]);
            for (const h of [RAIL - 0.02, RAIL - 0.46]) t.lash(V(c.x, c.y + h, c.z), V(0, 1, 0), 0.068, 0.1);
          }
          const A = pt(p, sd * (H - 0.03)), B = pt(q, sd * (H - 0.03));
          for (const [h, sag, r] of [[RAIL - 0.02, 0.09, 0.021], [RAIL - 0.46, 0.07, 0.017]]) t.rope(A.clone().add(V(0, h, 0)), B.clone().add(V(0, h, 0)), sag, r);
          // what a body meets: the span as one upright sheet
          const lo = 0.1, hi = RAIL, c = [A.clone().add(V(0, lo, 0)), B.clone().add(V(0, lo, 0)), B.clone().add(V(0, hi, 0)), A.clone().add(V(0, hi, 0))];
          for (const i of [0, 1, 2, 0, 2, 3]) solids.push(c[i].x, c[i].y, c[i].z);
        }
        // from afar: one board for a whole bay
        low.planks.box(pt((p + q) / 2, 0, -0.05), pt((p + q) / 2, 1).sub(pt((p + q) / 2)).multiplyScalar(H), V(0, 0.03, 0), pt(q).sub(pt(p)).multiplyScalar(0.5), [0.86, 0.8, 0.7]);
      }
      const M = new THREE.Matrix4();
      planks.push({ geometry: capped(t.planks.geometry()), matrix: M, far: FAR, shade: 40 });
      thin.push({ geometry: capped(t.plain.geometry()), matrix: M, far: FAR * 0.6, shade: 16 });
      strip.push({ geometry: low.planks.geometry(), matrix: M, near: FAR, far: 420, shade: 0 });
    }
    // steps down to the jetty: broad treads between two strings, a post with a rope on either side
    const L = lake ? lakeLanding() : null;
    if (L) {
      const t = new Timber(431), n = Math.max(2, Math.round((L.y0 - L.y1) / 0.19)), run = (L.z1 - L.z0) / n, rise = (L.y1 - L.y0) / n;
      for (let k = 0; k < n; k++) {
        const y = L.y0 + rise * (k + 0.5), z = L.z0 + run * k;
        for (const e of [0.27, 0.77]) t.board(V(L.x - L.half - 0.02, y - 0.022, z + run * e), V(L.x + L.half + 0.02, y - 0.022, z + run * e), Math.abs(run) * 0.5 - 0.008, 0.044);
        t.board(V(L.x - L.half + 0.06, y + 0.07, z + run * 0.02), V(L.x + L.half - 0.06, y + 0.07, z + run * 0.02), 0.17, 0.022, V(0, 0, 1), true);
      }
      for (const sd of [-1, 1]) {
        const x = L.x + sd * (L.half - 0.02), a = V(x, L.y0, L.z0 + 0.02), b = V(x, L.y1, L.z1 + 0.06);
        t.board(V(x, L.y0 - 0.12, L.z0 + 0.02), V(x, L.y1 - 0.12, L.z1 - 0.02), 0.07, 0.24, undefined, true);
        for (const p of [a, b]) {
          const g = Math.min(w.terrainAt(p.x, p.z), p.y - 0.1);
          t.log(V(p.x + sd * 0.07, g - 0.4, p.z), V(p.x + sd * 0.07, p.y + RAIL + 0.08, p.z), 0.058);
          t.plain.pole(V(p.x + sd * 0.07, p.y + RAIL + 0.08, p.z), V(p.x + sd * 0.07, p.y + RAIL + 0.115, p.z), 0.066, 0.03, 8, [0.3, 0.22, 0.14]);
          for (const h of [RAIL - 0.02, RAIL - 0.46]) t.lash(V(p.x + sd * 0.07, p.y + h, p.z), V(0, 1, 0), 0.068, 0.1);
        }
        for (const [h, sag, r] of [[RAIL - 0.02, 0.09, 0.021], [RAIL - 0.46, 0.07, 0.017]]) t.rope(V(x + sd * 0.07, a.y + h, a.z), V(x + sd * 0.07, b.y + h, b.z), sag, r);
        const c = [V(x + sd * 0.07, a.y + 0.1, a.z), V(x + sd * 0.07, b.y + 0.1, b.z), V(x + sd * 0.07, b.y + RAIL, b.z), V(x + sd * 0.07, a.y + RAIL, a.z)];
        for (const i of [0, 1, 2, 0, 2, 3]) solids.push(c[i].x, c[i].y, c[i].z);
      }
      planks.push({ geometry: capped(t.planks.geometry()), matrix: new THREE.Matrix4(), far: FAR * 2, shade: 40 });
      thin.push({ geometry: capped(t.plain.geometry()), matrix: new THREE.Matrix4(), far: FAR, shade: 16 });
    }
    if (solids.length) dressing.solid('lakeWalk', solids);
  }
}
