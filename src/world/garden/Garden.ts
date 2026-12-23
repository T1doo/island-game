import * as THREE from 'three';
import type { GameAssets } from '../../core/Assets';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../../render/materials';
import { StaticBatch, type BatchItem } from '../../render/StaticBatch';
import type { Dressing } from '../Dressing';
import type { Landmarks } from '../Landmarks';
import { greened, Masonry, type P3, type Tone } from '../Masonry';
import { TONES } from '../Paving';
import type { Sites } from '../Sites';
import type { World } from '../World';
import { ARBOUR, at, BEDS, GATE, HIVES, LOW, LOWER, MID, REST, SHED, STEPS, STOVE, TOP, TREES, TROUGH, UPPER, WALL } from './plan';

const JOINT = 0.014, COPING = 0.12, LIP = 0.05;
const WARM: [number, number, number] = [0.8, 0.5, 0.26];

/** What stands in 半亩园: the dry-stone wall with its walk and steps, the fence and gate, the beds, shed, trough, stove, arbour and the fruit trees. What can be done there is in src/game/garden. */
export class Garden {
  private seed = 4127;

  constructor(private world: World, sites: Sites, landmarks: Landmarks) {
    for (const [o, z0, z1] of [[UPPER, UPPER.z0 - 0.6, UPPER.z1], [LOWER, LOWER.z0, LOWER.z1 + 0.4]] as const) for (let X = -o.x - 0.6; X <= o.x + 0.7; X += 2) for (let Z = z0; Z <= z1; Z += 2) world.keepClear(...at(X, Z), 2.1);
    for (const [X, Z, r] of [[0, -21.5, 5], [-1, -26, 4.5], [-2, -31, 4]]) world.keepClear(...at(X, Z), r);      // the way in
    const lamp = (X: number, y: number, Z: number, r: number, floor: number) => { const [x, z] = at(X, Z); landmarks.lamps.push({ x, y, z, r, color: WARM, floor, halo: 0.8 }); };
    for (const s of [-1, 1]) lamp(s * 1.29, TOP + 1.93, GATE.z - 0.2, 5, TOP);
    lamp(ARBOUR.x, TOP + 2.22, ARBOUR.z, 7, TOP);
    lamp(STOVE.x + 0.1, TOP + 2.1, STOVE.z + 1.2, 5, TOP);
    lamp(SHED.x + 1.1, TOP + 2.4, SHED.z, 5, TOP);
    const rest = (X: number, y: number, Z: number, yaw: number, text: string) => { const [x, z] = at(X, Z); sites.rests.push({ x, y, z, yaw, pose: 'chair', text, r: 0.85 }); };
    for (const s of [-1, 1]) for (const e of [-0.45, 0.45]) rest(ARBOUR.x + e, TOP + 0.45, ARBOUR.z + s * 0.86, s > 0 ? Math.PI : 0, '坐到葡萄架下');
  }

  private rnd(a = 0, b = 1): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return a + (b - a) * ((this.seed >>> 0) / 4294967296); }
  private tone(f = 1, moss = 0): Tone {
    const t = TONES[Math.floor(this.rnd() * TONES.length)], k = f * this.rnd(0.9, 1.06);
    return greened([Math.min(1, t[0] * k * 1.03), Math.min(1, t[1] * k), Math.min(1, t[2] * k * 0.94)], moss);
  }
  private cuts(a: number, b: number, lo: number, hi: number): number[] { const r = [a]; while (b - r[r.length - 1] > hi) r.push(r[r.length - 1] + this.rnd(lo, hi)); r.push(b); return r; }

  /** The wall between the terraces with the breast wall on its edge, the flagged walk behind it, and the steps down through the middle. */
  private wall(core: Masonry, solids: number[]): BatchItem[] {
    const P = (X: number, y: number, Z: number): P3 => [MID.x + X, y, MID.z + Z], W = WALL, S = STEPS, items: BatchItem[] = [], brim = TOP + W.rail, inner = W.z - W.thick, M = new THREE.Matrix4();
    const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
      const q = [P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)];
      for (const [a, b, c, d] of [[4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]) solids.push(...q[a], ...q[b], ...q[c], ...q[a], ...q[c], ...q[d]);
    };
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? -W.x : S.half, x1 = s < 0 ? -S.half : W.x;
      for (const [a, b] of s < 0 ? [[x0, -9], [-9, x1]] : [[x0, 9], [9, x1]]) {
        const g = new Masonry();
        for (let y = brim - COPING, c = 0; y > LOW - 0.12; c++) {                                      // outside: bigger stones towards the foot
          const tall = this.rnd(0.15, 0.27) + Math.min(0.1, c * 0.02), j = this.cuts(a, b, 0.2 + c * 0.03, 0.72 + c * 0.05), low = y - tall;
          // no course lies level: its joint wanders up and down with the stones, and the ones above and below fit into it
          const sway = (X: number, q: number) => (q ? 0.032 * Math.sin(X * 2.3 + q * 2.1) + 0.022 * Math.sin(X * 5.7 - q * 4.3) : 0);
          for (let i = 1; i < j.length; i++) {
            const l = j[i - 1] + 0.006, r = j[i] - 0.006, lean = c % 2 ? 0.02 : -0.02, moss = this.rnd() < 0.4 ? this.rnd(0.15, 0.55) : Math.max(0, 0.4 - (low - LOW) * 0.5) * this.rnd(0.2, 1);
            g.face(P(l + lean, low + sway(l, c + 1), W.z), P(r + lean, low + sway(r, c + 1), W.z), P(r - lean, y - 0.008 + sway(r, c), W.z), P(l - lean, y - 0.008 + sway(l, c), W.z), 0, 1, this.rnd(0.01, 0.07), this.tone(this.rnd(0.78, 1.04), moss));
          }
          y = low;
        }
        for (const [y0, y1] of [[TOP + 0.16, brim - COPING], [TOP - 0.02, TOP + 0.16]]) {              // and the low inside of the breast wall
          const j = this.cuts(a, b, 0.35, 0.8);
          for (let i = 1; i < j.length; i++) g.face(P(j[i] - 0.004, y0, inner), P(j[i - 1] + 0.004, y0, inner), P(j[i - 1] + 0.004, y1, inner), P(j[i] - 0.004, y1, inner), 0, -1, this.rnd(0.01, 0.035), this.tone(0.96, this.rnd() < 0.3 ? 0.2 : 0));
        }
        const flat = (j: number[], z0: number, z1: number, y: number, drop: number, f: number) => { for (let i = 1; i < j.length; i++) { const h = y + this.rnd(-0.004, 0.006), l = j[i - 1] + JOINT / 2, r = j[i] - JOINT / 2; g.slab([P(l, h, z0), P(r, h, z0), P(r, h, z1), P(l, h, z1)], drop, this.tone(f, this.rnd() < 0.3 ? this.rnd(0, 0.22) : 0), 0.02); } };
        flat(this.cuts(a, b, 0.6, 1.1), inner - LIP, W.z + LIP, brim, COPING, 1.04);
        flat(this.cuts(a, b, 0.45, 0.9), W.walk + 0.62, inner - 0.01, TOP + 0.012, 0.1, 0.98);
        flat(this.cuts(a, b, 0.4, 0.85), W.walk + this.rnd(0, 0.04), W.walk + 0.62 - JOINT, TOP + 0.01, 0.1, 0.95);
        items.push({ geometry: g.geometry(), matrix: M, far: 160, shade: 45 });
      }
      const [l, r] = [x0, x1], dark: Tone = [0.5, 0.49, 0.44];
      core.quad(P(l, LOW - 0.4, W.z - 0.03), P(r, LOW - 0.4, W.z - 0.03), P(r, brim - 0.02, W.z - 0.03), P(l, brim - 0.02, W.z - 0.03), dark, 0.75, 1);
      core.quad(P(l, brim - 0.03, W.z - 0.03), P(r, brim - 0.03, W.z - 0.03), P(r, brim - 0.03, inner + 0.03), P(l, brim - 0.03, inner + 0.03), dark);
      core.quad(P(r, TOP - 0.03, inner + 0.03), P(l, TOP - 0.03, inner + 0.03), P(l, brim - 0.03, inner + 0.03), P(r, brim - 0.03, inner + 0.03), dark);
      core.quad(P(l, TOP - 0.02, inner + 0.03), P(r, TOP - 0.02, inner + 0.03), P(r, TOP - 0.02, W.walk), P(l, TOP - 0.02, W.walk), dark);
      box(l, LOW - 0.5, inner, r, brim, W.z + LIP * 0.5); box(l, TOP - 0.5, W.walk, r, TOP + 0.012, inner);
    }
    // the ends: a pier at each end of the breast wall, by the steps and outside
    const piers = new Masonry(), pier = (X: number, half: number, foot: number) => {
      const top = brim + 0.2, z0 = inner - 0.06, z1 = W.z + 0.07, a = X - half, b = X + half;
      for (let y = top - COPING; y > foot;) {
        const t = this.rnd(0.24, 0.32);
        for (const [p, q, ox, oz] of [[[a, z1], [b, z1], 0, 1], [[b, z1], [b, z0], 1, 0], [[b, z0], [a, z0], 0, -1], [[a, z0], [a, z1], -1, 0]] as const) piers.face(P(p[0], y - t, p[1]), P(q[0], y - t, q[1]), P(q[0], y - 0.006, q[1]), P(p[0], y - 0.006, p[1]), ox, oz, this.rnd(0.008, 0.02), this.tone(1, 0.1));
        y -= t;
      }
      piers.slab([P(a - 0.05, top, z0 - 0.05), P(b + 0.05, top, z0 - 0.05), P(b + 0.05, top, z1 + 0.05), P(a - 0.05, top, z1 + 0.05)], COPING, this.tone(1.06), 0.03);
      box(a, foot, z0, b, top, z1);
    };
    for (const s of [-1, 1]) { pier(s * (S.half + 0.2), 0.2, LOW - 0.1); pier(s * (W.x + 0.1), 0.24, LOW - 0.6); }
    // the steps, two or three stones to a tread, between stepped cheeks
    const rise = (TOP - LOW) / S.n;
    for (let i = 0; i < S.n; i++) {
      const y = TOP + 0.012 - rise * i, z0 = i ? W.z + S.going * (i - 1) - 0.03 : W.walk, z1 = W.z + S.going * i, j = this.cuts(-S.half, S.half, 0.6, 1.1);
      for (let q = 1; q < j.length; q++) piers.slab([P(j[q - 1] + JOINT / 2, y, z0), P(j[q] - JOINT / 2, y, z0), P(j[q] - JOINT / 2, y, z1), P(j[q - 1] + JOINT / 2, y, z1)], 0.21, this.tone(1.03, 0.1 * this.rnd()), 0.022, 0.5);
      if (i) box(-S.half, LOW - 0.5, z0, S.half, y, z1);
      else box(-S.half, TOP - 0.5, W.walk, S.half, y, W.z);
      if (i) for (const s of [-1, 1]) {
        const a = s * S.half, b = s * (S.half + 0.3), top = y + 0.15, zz = z1 + 0.02;
        piers.slab([P(a, top, z0 + 0.03), P(b, top, z0 + 0.03), P(b, top, zz), P(a, top, zz)], 0.36, this.tone(0.98, 0.2 * this.rnd()), 0.025, 0.5);
        const o = P(b - s * 0.01, LOW - 0.1, z0), e = P(b - s * 0.01, LOW - 0.1, zz), u = P(b - s * 0.01, top - 0.34, zz), v = P(b - s * 0.01, top - 0.34, z0);
        if (top - 0.34 > LOW) if (s > 0) piers.face(e, o, v, u, 1, 0, 0.02, this.tone(0.9, 0.35)); else piers.face(o, e, u, v, -1, 0, 0.02, this.tone(0.9, 0.35));
        box(Math.min(a, b), LOW - 0.5, z0, Math.max(a, b), top, zz);
      }
    }
    items.push({ geometry: piers.geometry(), matrix: M, far: 160, shade: 45 });
    return items;
  }

  build(assets: GameAssets, dressing: Dressing): void {
    const tex = assets.tex, opts: FoliageOpts = { kind: 'tri-stone', windAmp: 0, barkTex: tex.stone_c, barkNormal: tex.stone_n, barkScale: 0.5, cutaway: false };
    const mat = makePropMaterial(opts), depth = makeDepthMaterial(opts), core = new Masonry(), solids: number[] = [], items = this.wall(core, solids);
    items.push({ geometry: core.geometry(), matrix: new THREE.Matrix4(), far: 500, shade: 60 });
    const m = new StaticBatch(items, mat, false, ['position', 'normal', 'color']);
    m.customDepthMaterial = depth; m.castShadow = m.receiveShadow = true;
    dressing.batch(m);
    dressing.solid('stonePath', solids, true);

    const put = (name: string, o: { x: number; z: number; yaw?: number }, y: number, far: number, more: Parameters<Dressing['place']>[4] = {}) => { if (dressing.has(name)) dressing.place(name, ...at(o.x, o.z), o.yaw ?? 0, { y, far, solid: 'mesh', ...more }); };
    BEDS.forEach(([x, z], i) => put('farmBed', { x, z, yaw: i % 2 ? Math.PI : 0 }, TOP, 160));
    put('farmShed', SHED, TOP, 300); put('farmTrough', TROUGH, TOP, 200); put('farmStove', STOVE, TOP, 300); put('farmArbour', ARBOUR, TOP, 300);
    put('farmGate', { x: 0, z: GATE.z }, TOP, 300);
    for (const p of this.fence()) put('farmHurdle', p, p.y, 180);
    // (round posts as wide as the lowest limbs: between those of the real tree one gets caught)
    for (const t of TREES) { put(`${t.kind}Tree`, t, LOW - 0.03, 500, { scale: t.size, solid: undefined }); this.world.addCollider(...at(t.x, t.z), 0.4); }
    put('farmHives', HIVES, LOW, 200); put('farmLadder', { x: TREES[5].x, z: TREES[5].z, yaw: 2.2 }, LOW, 120); put('farmCrates', { x: -6.4, z: 10.9, yaw: 0.35 }, LOW, 120);
    put('stoneTable', { x: REST.x, z: REST.z, yaw: 0 }, LOW + 0.62, 200);
    if (dressing.has('farmGate')) for (const s of [-1, 1]) { const [x, z] = at(0, GATE.z + s * 0.05); dressing.label('半亩园', x, TOP + 2.36, z, s < 0 ? Math.PI : 0, 0.98, 0.3, { color: '#fff6e0' }); }
  }

  /** Where the hurdles of the fence stand: round three sides of the upper terrace, the gate left open. */
  private fence(): { x: number; z: number; yaw: number; y: number }[] {
    const out: { x: number; z: number; yaw: number; y: number }[] = [], w = this.world;
    const run = (x0: number, z0: number, x1: number, z1: number) => {
      const l = Math.hypot(x1 - x0, z1 - z0), n = Math.round(l / 1.8), yaw = Math.atan2(-(z1 - z0), x1 - x0);
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; out.push({ x, z, yaw, y: w.terrainAt(...at(x, z)) }); }
    };
    run(-1.35, GATE.z, -15.75, GATE.z); run(15.75, GATE.z, 1.35, GATE.z);
    run(-15.75, GATE.z, -15.75, GATE.z + 16.2); run(15.75, GATE.z + 16.2, 15.75, GATE.z);
    return out;
  }
}

/** Floors of stone and trodden earth where no grass comes through. */
export const gardenFloors = (): { minX: number; maxX: number; minZ: number; maxZ: number }[] => {
  const box = (o: { x: number; z: number }, hx: number, hz: number) => { const [x, z] = at(o.x, o.z); return { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz }; };
  // (shed, trough and stove stand turned by a quarter: their depth lies along X)
  return [box(SHED, 1.25, 1.85), box({ x: STOVE.x - 0.15, z: STOVE.z }, 1.4, 1.85), box({ x: TROUGH.x + 0.35, z: TROUGH.z }, 0.95, 1.15), box(ARBOUR, 1.7, 1.25), box({ x: 0, z: GATE.z }, 1.3, 0.5), box(REST, 1.5, 1.5), ...BEDS.map(([x, z]) => box({ x, z }, 2.15, 0.7))];
};
