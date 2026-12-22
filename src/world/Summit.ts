import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { StaticBatch, type BatchItem } from '../render/StaticBatch';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../render/materials';
import type { PeakSpot } from '../game/play/Peak';
import type { LookoutSpot } from '../game/play/Lookout';
import type { BoardSpot } from '../game/play/Gomoku';
import { Carving } from './Carving';
import type { Dressing, PlaceOptions } from './Dressing';
import type { LampSpot } from './LampGlow';
import { Masonry, type P3, type Tone } from './Masonry';
import { SUMMIT_DECK } from './summitGround';
import type { World } from './World';

type P2 = [number, number];
interface Item { asset: string; x: number; z: number; yaw: number; o: PlaceOptions }
export interface PeakSeat { x: number; y: number; z: number; yaw: number; text: string }

/** Outline of the terrace in metres from SUMMIT_DECK, x east and z south, round by way of the north. */
const EDGE: P2[] = [[-3.4, 6.2], [-6.2, 3.6], [-6.2, -4.2], [-3.2, -7.2], [8.6, -7.2], [12, -3.8], [12, 2.6], [8.6, 6.2]];
/** The opening in the south side, where the stone path arrives. */
const DOOR = { x0: -2.3, x1: 0.1 };
/** The side of the terrace where the chain of locks takes the place of the stone railing. */
const LOCKS = { x: -1.12, z: -6.98, half: 2.0 };
/** The pavilion 望海阁: its middle, the heights of its floors, and where its writing goes (tools/blender/scenery_summit.py). */
const TOWER = { x: 5, z: -1, plinth: 0.5, upper: 4.4, half: 4.05 };
/** The keeper's brass lamp upstairs in the pavilion, trained on the lighthouse, and the stool beside it (local metres; `yaw` is where the light goes). */
const SIGNAL = { x: TOWER.x - 2.88, z: TOWER.z + 1.47, yaw: Math.atan2(-451, 555), stool: { x: TOWER.x - 3.1, z: TOWER.z + 0.25, yaw: Math.PI / 2 + 0.12 } };
/** The same in the world: the middle of the lens, and the seat of the stool (see src/game/play/FarLamp.ts). */
export const SIGNAL_LAMP = {
  x: SUMMIT_DECK.x + SIGNAL.x + Math.sin(SIGNAL.yaw) * 0.2, y: SUMMIT_DECK.y + TOWER.upper + 1.36, z: SUMMIT_DECK.z + SIGNAL.z + Math.cos(SIGNAL.yaw) * 0.2, yaw: SIGNAL.yaw,
  floor: SUMMIT_DECK.y + TOWER.upper, stool: { x: SUMMIT_DECK.x + SIGNAL.stool.x, y: SUMMIT_DECK.y + TOWER.upper + 0.46, z: SUMMIT_DECK.z + SIGNAL.stool.z, yaw: SIGNAL.stool.yaw },
} as const;
/** The round of stones in the middle of the court. */
const ROSE = { x: -2.7, z: -0.8, r: 1.75 };
const BED = { x: -4.05, z: -4.75, r: 0.95 };
const STONE = { x: -4.05, z: 3.9 };
const COPING = 0.34, WALL = 0.36, BATTER = 0.05, DETAIL = 120, WARM: [number, number, number] = [1, 0.66, 0.36];
const TONES: Tone[] = [[0.72, 0.75, 0.75], [0.8, 0.79, 0.75], [0.64, 0.68, 0.69], [0.84, 0.79, 0.7], [0.76, 0.74, 0.68], [0.6, 0.63, 0.63], [0.88, 0.85, 0.79]];

/**
 * The top of the island, 望海峰: a paved terrace on high walls that grow out of the rock, with the pavilion 望海阁, the
 * stone with the name of the peak, a greeting pine, seats for sunrise and sunset and the chain of locks. Worked out
 * from the terrain in the constructor, before the plants; put into the world by `build`.
 */
export class Summit {
  readonly lamps: LampSpot[] = [];
  readonly seats: PeakSeat[] = [];
  readonly tables: BoardSpot[] = [];
  readonly lookout: LookoutSpot;
  readonly spot: PeakSpot;
  private items: Item[] = [];
  private seed = 4711;

  /** what is written up here */
  private carving = new Carving();

  constructor(private world: World) {
    const carving = this.carving;
    const { x, y, z } = SUMMIT_DECK, at = (lx: number, lz: number) => ({ x: x + lx, z: z + lz });
    for (let a = -8; a <= 14; a += 3.5) for (let b = -9; b <= 9; b += 3.5) world.keepClear(x + a, z + b, 3.6);
    this.tower(carving);

    // the stone with the name of the peak; both its faces are written on: one greets who comes up, one is for the picture
    this.put('summitStone', STONE.x, STONE.z, 0, { solid: 'low', far: 500 });
    for (const s of [1, -1]) {
      const stone = { on: 'summitStone', ...at(STONE.x, STONE.z), y, yaw: s > 0 ? 0 : Math.PI };
      carving.add({ text: '望海峰', ...stone, up: 1.66 });
      carving.add({ text: '海拔二百零一米', ...stone, up: 0.6 });
    }

    // the pine reaches out over the court from its bed in the corner; others hold on in the rock below the walls
    this.put('greetPine', BED.x, BED.z, -0.5, { y: y + 0.3, solid: 'post', far: 700 });
    for (const [lx, lz, r, kind] of [[0.35, 0.55, 0.62, 'azaleaRed'], [-0.5, 0.35, 0.55, 'azaleaPink'], [0.5, -0.35, 0.55, 'azaleaPink'], [-0.25, -0.55, 0.6, 'azaleaRed']] as const) this.put(kind, BED.x + lx, BED.z + lz, lx * 9, { y: y + 0.3, scale: r, far: 160 });
    for (const [lx, lz, s, kind] of [[-5.1, 3.55, 0.75, 'azaleaPink'], [-3.0, 5.05, 0.7, 'azaleaRed'], [11.15, 2.35, 0.95, 'azaleaRed'], [11.35, 1.45, 0.7, 'azaleaPink'], [11.1, -3.6, 0.9, 'azaleaPink'], [7.5, -6.55, 0.7, 'azaleaRed'], [9.95, -5.2, 0.6, 'azaleaRed']] as const) this.put(kind, lx, lz, lx * 3, { scale: s, far: 160 });
    const wild: [number, number, string, number, number][] = [
      [13.4, -5.5, 'cliffPine', 0.9, 1.15], [14.2, 3.4, 'cliffPine', 1.75, 1.0], [-7.6, 5.6, 'cliffPine', -1.0, 1.2], [6.2, 9.4, 'rockPine', 0.4, 1.15], [3.4, 8.7, 'rockPine', 2.6, 0.8], [11.4, 7.0, 'rockPine', 1.4, 0.95], [-4.6, 8.4, 'rockPine', 4.2, 0.9],
      [2.4, -9.6, 'cliffPine', Math.PI, 1.1], [-7.9, -5.4, 'cliffPine', -2.2, 1.25],
    ];
    for (const [lx, lz, kind, yaw, s] of wild) { const p = at(lx, lz); this.put(kind, lx, lz, yaw, { y: this.low(p.x, p.z, 0.3) + 0.05, scale: s, far: 500 }); }
    for (const [lx, lz, s, red] of [[2.2, 7.4, 1.1, 1], [3.3, 7.8, 0.9, 0], [4.6, 7.5, 1.2, 1], [5.7, 8.1, 1.0, 0], [7.2, 7.7, 1.1, 1], [1.3, 7.9, 0.8, 0], [9.2, 7.6, 1, 1], [8.1, 9.0, 0.9, 0], [4.4, 9.3, 0.8, 1]] as const) {
      const p = at(lx, lz); this.put(red ? 'azaleaRed' : 'azaleaPink', lx, lz, lx * 5, { y: this.low(p.x, p.z, 0.25), scale: s, far: 160 });
    }

    // seats: west for the sunset, east for the sunrise, south with the bay in view
    for (const [lx, lz, yaw, text] of [[-5.25, -0.9, -Math.PI / 2, '坐下看海'], [11.05, -0.7, Math.PI / 2, '坐下看海'], [6.2, 5.35, 0, '坐下看月牙湾']] as const) {
      this.put('stoneBench', lx, lz, yaw, { solid: 'low', far: 170 });
      for (const k of [-0.4, 0.4]) this.seats.push({ ...at(lx + Math.cos(yaw) * k, lz - Math.sin(yaw) * k), y: y + 0.46, yaw, text });
    }
    this.put('summitBook', -5.35, 1.45, Math.PI / 2, { solid: 'mesh', far: 200 });
    this.put('lockRail', LOCKS.x, LOCKS.z, 0, { solid: 'mesh', far: 220 });

    // lanterns of stone where one comes in and in the far corners
    for (const [lx, lz] of [[-2.62, 5.62], [0.44, 5.62], [10.5, -4.4], [8.7, 5.35]] as const) {
      this.put('stoneLantern', lx, lz, 0, { solid: 'tall', far: 240 });
      this.lamps.push({ ...at(lx, lz), y: y + 1.0, r: 5, color: [0.85, 0.5, 0.28], halo: 0.6, floor: y });
    }
    this.lamps.push({ ...at(STONE.x + 0.5, STONE.z - 1.9), y: y + 1.6, r: 3.6, color: [0.8, 0.56, 0.36], halo: 0, floor: y });
    this.lamps.push({ ...at(-3.4, -4.6), y: y + 1.7, r: 4.6, color: [0.8, 0.56, 0.36], halo: 0, floor: y });

    this.lookout = { book: { ...at(-4.75, 1.45), y, yaw: -Math.PI / 2 }, photo: { ...at(STONE.x + 1.62, STONE.z - 0.4), y, yaw: Math.PI, side: 0.82, back: 0.35 } };
    this.spot = {
      locks: { ...at(LOCKS.x, LOCKS.z), y, yaw: 0 },
      dawn: { ...at(11.05, -0.7), y }, dusk: { ...at(-5.25, -0.9), y },
    };
  }

  private put(asset: string, lx: number, lz: number, yaw: number, o: PlaceOptions): void {
    this.items.push({ asset, x: SUMMIT_DECK.x + lx, z: SUMMIT_DECK.z + lz, yaw, o: { y: SUMMIT_DECK.y, ...o } });
  }

  private low(x: number, z: number, r: number): number {
    const w = this.world;
    return Math.min(w.terrainAt(x, z), w.terrainAt(x + r, z), w.terrainAt(x - r, z), w.terrainAt(x, z + r), w.terrainAt(x, z - r));
  }

  // ------------------------------------------------------------------ the pavilion
  private tower(carving: Carving): void {
    const T = TOWER, { x, y, z } = SUMMIT_DECK, cx = x + T.x, cz = z + T.z, o = { solid: 'mesh', far: 1200 } as const;
    this.put('summitTower', T.x, T.z, 0, o);
    for (let k = 0; k < 4; k++) this.put('summitSide', T.x, T.z, k * Math.PI / 2, o);
    for (const k of [0, 3]) this.put('summitFront', T.x, T.z, k * Math.PI / 2, o);
    for (const k of [1, 2]) this.put('summitBack', T.x, T.z, k * Math.PI / 2, o);
    // writing on the two sides with steps: the south one meets whoever arrives, the west one looks on to the court
    const VERSES = { 0: ['天接沧溟浮日月', '楼临绝顶纳烟霞'], 3: ['登高始觉千帆小', '望远方知四海宽'] } as const;
    for (const k of [0, 3] as const) {
      const yaw = k * Math.PI / 2, c = Math.cos(yaw), s = Math.sin(yaw), on = (side: number, out: number) => ({ x: cx + c * side + s * out, z: cz - s * side + c * out, yaw });
      carving.add({ text: '匾 望海阁', ...on(0, 3.25 + 0.14 + 0.046), y: y + 2.98 });
      carving.add({ text: k ? '匾 海天一色' : '匾 气象万千', ...on(0, 2.45 + 0.16 + 0.046), y: y + 7.06 });
      for (const [i, side] of [[0, 1.15], [1, -1.15]] as const) carving.add({ text: VERSES[k][i], ...on(side, 3.25 + 0.2 + 0.046), y: y + 1.72 });
    }
    carving.add({ text: '匾 更上一层楼', x: cx + 1.675, z: cz + 0.39 + 0.046, y: y + 3.7, yaw: 0 });

    // the benches with leaning backs on the north and the east side
    for (const k of [1, 2]) for (const e of [-2.5, -1.85, -0.4, 0.4, 1.85, 2.5]) {
      const yaw = k * Math.PI / 2, c = Math.cos(yaw), s = Math.sin(yaw);
      this.seats.push({ x: cx + c * e + s * 3.1, z: cz - s * e + c * 3.1, y: y + T.plinth + 0.47, yaw: yaw + Math.PI, text: '倚着栏杆坐一会儿' });
    }
    this.put('stoneTable', T.x - 1.0, T.z + 1.0, 0, { y: y + T.plinth, solid: 'mesh', far: 120 });
    this.tables.push({ x: cx - 1.0, z: cz + 1.0, y: y + T.plinth, yaw: 0, who: '海风' });
    this.put('signalLamp', SIGNAL.x, SIGNAL.z, SIGNAL.yaw, { y: y + T.upper, solid: 'mesh', far: 90 });
    this.put('signalStool', SIGNAL.stool.x, SIGNAL.stool.z, SIGNAL.stool.yaw, { y: y + T.upper, solid: 'mesh', far: 60 });

    // red lanterns: the four under the eaves are only seen, the light comes from the middle of both floors and from above the steps
    for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) this.lamps.push({ x: cx + a * 3.72, y: y + 3.05, z: cz + b * 3.72, r: 0, color: [1, 0.36, 0.18], halo: 0.7 });
    this.lamps.push({ x: cx - 1.0, y: y + 3.7, z: cz + 1.0, r: 6, color: [0.85, 0.5, 0.28], halo: 0.5, floor: y + T.plinth });
    this.lamps.push({ x: cx - 0.6, y: y + 7.2, z: cz + 0.7, r: 6.5, color: [0.85, 0.5, 0.28], halo: 0.5, floor: y + T.upper });
    this.lamps.push({ x: cx, y: y + 3.1, z: cz + 4.6, r: 5.5, color: WARM, halo: 0, floor: y });
    this.lamps.push({ x: cx - 4.6, y: y + 3.1, z: cz, r: 5.5, color: WARM, halo: 0, floor: y });
    this.lamps.push({ x: cx + 1.5, y: y + 3.1, z: cz - 4.4, r: 5, color: WARM, halo: 0, floor: y });
  }

  private rnd(): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return (this.seed >>> 0) / 4294967296; }
  private tone(f = 1): Tone { const t = TONES[Math.floor(this.rnd() * TONES.length)], k = f * (0.93 + this.rnd() * 0.14); return [Math.min(1, t[0] * k), Math.min(1, t[1] * k), Math.min(1, t[2] * k)]; }

  // ------------------------------------------------------------------ into the world
  build(assets: GameAssets, dressing: Dressing): void {
    const tex = assets.tex, solids: number[] = [];
    const opts: FoliageOpts = { kind: 'tri-stone', windAmp: 0, barkTex: tex.stone_c, barkNormal: tex.stone_n, barkScale: 0.5, cutaway: false };
    const mat = makePropMaterial(opts), depth = makeDepthMaterial(opts), one = new THREE.Matrix4();
    const far = new Masonry(), near: BatchItem[] = [];
    for (const m of [this.paving(far, solids), ...this.walls(far, solids)]) near.push({ geometry: m.geometry(), matrix: one, far: DETAIL, shade: 60 });
    const rail = this.railing(assets, solids);
    const batch = (items: BatchItem[], shadow: boolean) => {
      const b = new StaticBatch(items, mat, false, ['position', 'normal', 'color']);
      b.customDepthMaterial = depth; b.castShadow = shadow; b.receiveShadow = true;
      dressing.batch(b);
    };
    batch([...near, ...rail], true);
    batch([{ geometry: far.geometry(), matrix: one, far: 1e6, shade: 200 }], true);
    dressing.solid('summitTerrace', solids, true);
    for (const i of this.items) dressing.place(i.asset, i.x, i.z, i.yaw, i.o);
    for (const m of this.carving.meshes(assets)) dressing.adopt(m, new THREE.Vector3(SUMMIT_DECK.x, SUMMIT_DECK.y + 3, SUMMIT_DECK.z), 10, 260);
  }

  /** Slabs in courses inside the coping, fitted to the slanting corners; the round of stones in the court; the bed of the pine. */
  private paving(far: Masonry, solids: number[]): Masonry {
    const m = new Masonry(), { x: X, y: Y, z: Z } = SUMMIT_DECK, w3 = (p: P2, y = 0): P3 => [X + p[0], Y + y, Z + p[1]];
    const inner = inset(EDGE, COPING + 0.006);
    const south = Math.max(...inner.map((p) => p[1])), north = Math.min(...inner.map((p) => p[1]));
    for (let z = north; z < south - 0.02;) {
      let d = 0.5 + this.rnd() * 0.24;
      if (south - z - d < 0.4) d = south - z;
      for (let x = -6.4 + this.rnd() * 0.5; x < 12.2;) {
        const l = 0.62 + this.rnd() * 0.62, q: P2[] = [[x + 0.006, z + 0.006], [x + l - 0.006, z + 0.006], [x + l - 0.006, z + d - 0.006], [x + 0.006, z + d - 0.006]];
        x += l;
        const T = TOWER.half - 0.1;
        if (q.every(([a, b]) => Math.abs(a - TOWER.x) < T && Math.abs(b - TOWER.z) < T) || q.every(([a, b]) => Math.hypot(a - ROSE.x, b - ROSE.z) < ROSE.r - 0.12)) continue;
        const cut = clip(q, inner);
        if (cut.length < 3 || area(cut) < 0.02) continue;
        const up = (this.rnd() - 0.5) * 0.006;
        m.slab(cut.map((p) => w3(p, up)), 0.07, this.tone(), 0.011, 0.42);
      }
      z += d;
    }
    // the coping round the edge
    for (let i = 0; i < EDGE.length; i++) {
      const a = EDGE[i], b = EDGE[(i + 1) % EDGE.length], a1 = inner[i], b1 = inner[(i + 1) % EDGE.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 1.0);
      const lip = inset(EDGE, -0.09), a0 = lip[i], b0 = lip[(i + 1) % EDGE.length];
      for (let k = 0; k < n; k++) {
        const t0 = k / n + (k ? 0.005 / L : 0), t1 = (k + 1) / n - (k < n - 1 ? 0.005 / L : 0), on = (p: P2, q: P2, t: number): P2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
        const rim = [on(a0, b0, t0), on(a0, b0, t1), on(a1, b1, t1), on(a1, b1, t0)], mid = (rim[0][0] + rim[1][0]) / 2;
        const door = i === EDGE.length - 1 && mid > DOOR.x0 - 0.35 && mid < DOOR.x1 + 0.35;
        m.slab(rim.map((p) => w3(p, door ? 0 : 0.05)), 0.2, this.tone(1.04), 0.018, 0.6);
      }
    }
    // a low step from the last slab of the path
    { const s = 6.2, r: P2[] = [[DOOR.x0 + 0.1, s - 0.05], [DOOR.x1 - 0.1, s - 0.05], [DOOR.x1 - 0.1, s + 0.42], [DOOR.x0 + 0.1, s + 0.42]];
      m.slab(r.map((p) => w3(p, -0.15)), 0.3, this.tone(1.03), 0.018, 0.5);
      const box = new Masonry(); box.slab(r.map((p) => w3(p, -0.15)), 0.5, [1, 1, 1], 0.001); box.solids(solids); }
    // rings of wedge-shaped stones round a middle one, eight of them longer and paler: the points of the compass
    const wedge = (r0: number, r1: number, a0: number, a1: number, y: number, tone: Tone) => {
      const n = Math.max(1, Math.round((a1 - a0) * r1 / 0.3)), rim: P2[] = [];
      for (let k = 0; k <= n; k++) { const a = a0 + (a1 - a0) * k / n; rim.push([ROSE.x + Math.sin(a) * r1, ROSE.z + Math.cos(a) * r1]); }
      for (let k = r0 > 0.02 ? n : -1; k >= 0; k--) { const a = a0 + (a1 - a0) * k / n; rim.push([ROSE.x + Math.sin(a) * r0, ROSE.z + Math.cos(a) * r0]); }
      m.slab(rim.map((p) => w3(p, y)), 0.09, tone, 0.012, 0.45);
    };
    { const rim: P2[] = []; for (let k = 0; k < 20; k++) rim.push([ROSE.x + Math.sin(k * Math.PI / 10) * 0.33, ROSE.z + Math.cos(k * Math.PI / 10) * 0.33]); m.slab(rim.map((p) => w3(p, 0.045)), 0.09, [0.95, 0.93, 0.86], 0.02, 0.45); }
    for (const [r0, r1, n, f] of [[0.345, 0.8, 8, 1.06], [0.812, 1.28, 16, 0.86], [1.292, ROSE.r, 24, 1.08]] as const) for (let k = 0; k < n; k++) {
      const g = 0.006 / r1, a = k / n * Math.PI * 2 - Math.PI / n, warm: Tone = [0.95, 0.83, 0.66], point = n === 16 && k % 2 === 0;
      wedge(r0, r1, a + g, a + Math.PI * 2 / n - g, 0.03, n === 8 ? (k % 2 ? [0.52, 0.57, 0.6] : warm) : point ? (k % 4 ? [0.5, 0.55, 0.58] : warm) : this.tone(f));
    }
    // the bed of the pine: a ring of rough stones filled with earth
    for (let k = 0; k < 11; k++) {
      const a = k / 11 * Math.PI * 2, b = a + Math.PI * 2 / 11 - 0.02, h = 0.3 + this.rnd() * 0.12, r = BED.r + this.rnd() * 0.08, i = BED.r - 0.26;
      m.slab([[Math.sin(a) * r, Math.cos(a) * r], [Math.sin(b) * r, Math.cos(b) * r], [Math.sin(b) * i, Math.cos(b) * i], [Math.sin(a) * i, Math.cos(a) * i]].map(([p, q]) => w3([BED.x + p, BED.z + q], h)), h + 0.03, this.tone(0.95), 0.045, 0.5);
    }
    const disc = (r: number, y: number, into: Masonry, tone: Tone) => { for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2, b = (k + 1) / 10 * Math.PI * 2; into.quad(w3([BED.x, BED.z], y), w3([BED.x + Math.sin(a) * r, BED.z + Math.cos(a) * r], y), w3([BED.x + Math.sin((a + b) / 2) * r, BED.z + Math.cos((a + b) / 2) * r], y), w3([BED.x + Math.sin(b) * r, BED.z + Math.cos(b) * r], y), tone); } };
    disc(BED.r - 0.2, 0.27, m, [0.3, 0.24, 0.17]);
    { const b = new Masonry(), rim: P2[] = []; for (let k = 0; k < 11; k++) rim.push([BED.x + Math.sin(k / 11 * Math.PI * 2) * BED.r, BED.z + Math.cos(k / 11 * Math.PI * 2) * BED.r]); b.slab(rim.map((p) => w3(p, 0.36)), 0.5, [1, 1, 1], 0.001); b.solids(solids); }
    // the bed under the slabs, which is also the floor one walks on and all there is of the paving from afar
    const c: P2 = [3, 0];
    for (let i = 0; i < EDGE.length; i++) {
      const a = EDGE[i], b = EDGE[(i + 1) % EDGE.length], k: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      far.quad(w3(c, -0.05), w3(b, -0.05), w3(k, -0.05), w3(a, -0.05), [0.42, 0.41, 0.37]);
      for (const p of [c, b, a]) solids.push(...w3(p));
    }
    return m;
  }

  /** The walls: courses of squared stone from the rock up to the coping, leaning in a little, longer stones at the corners. */
  private walls(far: Masonry, solids: number[]): Masonry[] {
    const { x: X, y: Y, z: Z } = SUMMIT_DECK, w = this.world, out: Masonry[] = [], n = EDGE.length;
    const at = (i: number, t: number, depth: number, back = 0): P3 => {       // a point of side i, `t` 0..1 along it, `depth` below the floor
      const ring = inset(EDGE, 0.02 + back - depth * BATTER), a = ring[i], b = ring[(i + 1) % n];
      return [X + a[0] + (b[0] - a[0]) * t, Y - depth, Z + a[1] + (b[1] - a[1]) * t];
    };
    for (let i = 0; i < n; i++) {
      const a = EDGE[i], b = EDGE[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ox = (b[1] - a[1]) / L, oz = -(b[0] - a[0]) / L;
      // (which of the two is outwards)
      const s = ox * ((a[0] + b[0]) / 2 - 3) + oz * ((a[1] + b[1]) / 2) > 0 ? 1 : -1, nx = ox * s, nz = oz * s;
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

  /** Posts and carved panels on the coping all the way round, but for the way in and the chain of locks. */
  private railing(assets: GameAssets, solids: number[]): BatchItem[] {
    const { x: X, y: Y, z: Z } = SUMMIT_DECK, line = inset(EDGE, 0.12), out: BatchItem[] = [], posts: P2[] = [], PANEL = 1.5;
    const models = (name: string, m: THREE.Matrix4) => {
      for (const p of assets.props.get(name) ?? []) {
        out.push({ geometry: p.lods[0], matrix: m, far: p.lods[2] ? 22 : 300, shade: 50 });
        if (p.lods[2]) out.push({ geometry: p.lods[2], matrix: m, near: 22, far: 300, shade: 50 });
      }
    };
    const post = (p: P2) => { if (posts.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.3)) return; posts.push(p); };
    for (let i = 0; i < line.length; i++) {
      const a = line[i], b = line[(i + 1) % line.length];
      // (sides four and eight are the ones with a gap)
      const runs: [P2, P2][] = i === line.length - 1 ? [[a, [DOOR.x1, a[1]]], [[DOOR.x0, a[1]], b]] : i === 3 ? [[[LOCKS.x + LOCKS.half + 0.1, a[1]], b]] : [[a, b]];
      if (i === 3) post(a);
      for (const [p, q] of runs) {
        const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(L / PANEL)), yaw = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
        for (let k = 0; k <= n; k++) post([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]);
        if (L < 0.35) continue;
        for (let k = 0; k < n; k++) {
          const o = new THREE.Vector3(X + p[0] + (q[0] - p[0]) * k / n, Y + 0.05, Z + p[1] + (q[1] - p[1]) * k / n);
          models('summitPanel', new THREE.Matrix4().compose(o, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(L / n / PANEL, 1, 1)));
        }
        const m = new Masonry(), nx = -(q[1] - p[1]) / L * 0.07, nz = (q[0] - p[0]) / L * 0.07;
        m.slab([[p[0] + nx, p[1] + nz], [q[0] + nx, q[1] + nz], [q[0] - nx, q[1] - nz], [p[0] - nx, p[1] - nz]].map(([u, v]): P3 => [X + u, Y + 0.94, Z + v]), 0.95, [1, 1, 1], 0.001);
        m.solids(solids);
      }
    }
    for (const p of posts) {
      models('summitPost', new THREE.Matrix4().makeTranslation(X + p[0], Y + 0.05, Z + p[1]));
      const m = new Masonry(); m.slab([[-0.1, -0.1], [0.1, -0.1], [0.1, 0.1], [-0.1, 0.1]].map(([u, v]): P3 => [X + p[0] + u, Y + 1.2, Z + p[1] + v]), 1.2, [1, 1, 1], 0.001); m.solids(solids);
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
