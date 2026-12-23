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
import { Masonry } from './Masonry';
import { SUMMIT_DECK } from './summitGround';
import { Terrace, type P2 } from './Terrace';
import type { World } from './World';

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
const DETAIL = 120, WARM: [number, number, number] = [1, 0.66, 0.36];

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
  private terrace: Terrace;

  /** what is written up here */
  private carving = new Carving();

  constructor(private world: World) {
    const carving = this.carving;
    this.terrace = new Terrace(world, SUMMIT_DECK, EDGE, [3, 0]);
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

    this.lookout = { book: { ...at(-4.75, 1.45), y, yaw: -Math.PI / 2 }, photo: { ...at(STONE.x + 1.62, STONE.z - 0.4), y, yaw: Math.PI, side: 0.82, back: 0.35, frame: { half: 1.72, mid: 1.42, wide: 1.75 }, near: 1.25, ask: '和望海峰的石头合张影', print: { words: '望海峰 · 201 米', file: '望海峰', then: 'book' } } };
    this.spot = {
      locks: { ...at(LOCKS.x, LOCKS.z), y, yaw: 0 },
      dawn: { ...at(11.05, -0.7), y }, dusk: [{ ...at(-5.25, -0.9), y }],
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

  // ------------------------------------------------------------------ into the world
  build(assets: GameAssets, dressing: Dressing): void {
    const tex = assets.tex, solids: number[] = [];
    const opts: FoliageOpts = { kind: 'tri-stone', windAmp: 0, barkTex: tex.stone_c, barkNormal: tex.stone_n, barkScale: 0.5, cutaway: false };
    const mat = makePropMaterial(opts), depth = makeDepthMaterial(opts), one = new THREE.Matrix4();
    const far = new Masonry(), near: BatchItem[] = [];
    for (const m of [this.paving(far, solids), ...this.terrace.walls(far, solids)]) near.push({ geometry: m.geometry(), matrix: one, far: DETAIL, shade: 60 });
    // (sides four and eight are the ones with a gap)
    const rail = this.terrace.railing(assets, solids, (i, a, b) => (i === EDGE.length - 1 ? [[a, [DOOR.x1, a[1]]], [[DOOR.x0, a[1]], b]] : i === 3 ? [[[LOCKS.x + LOCKS.half + 0.1, a[1]], b]] : null));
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

  /** Slabs, coping and the step up from the path; the round of stones in the court; the bed of the pine. */
  private paving(far: Masonry, solids: number[]): Masonry {
    const m = new Masonry(), t = this.terrace, T = TOWER.half - 0.1;
    t.slabs(m, (q) => q.every(([a, b]) => Math.abs(a - TOWER.x) < T && Math.abs(b - TOWER.z) < T) || q.every(([a, b]) => Math.hypot(a - ROSE.x, b - ROSE.z) < ROSE.r - 0.12));
    t.coping(m, (i, [x]) => i === EDGE.length - 1 && x > DOOR.x0 - 0.35 && x < DOOR.x1 + 0.35);
    // a low step from the last slab of the path
    { const s = 6.2, r: P2[] = [[DOOR.x0 + 0.1, s - 0.05], [DOOR.x1 - 0.1, s - 0.05], [DOOR.x1 - 0.1, s + 0.42], [DOOR.x0 + 0.1, s + 0.42]];
      m.slab(r.map((p) => t.at(p, -0.15)), 0.3, t.tone(1.03), 0.018, 0.5);
      const box = new Masonry(); box.slab(r.map((p) => t.at(p, -0.15)), 0.5, [1, 1, 1], 0.001); box.solids(solids); }
    t.rose(m, ROSE);
    t.bed(m, solids, BED);
    t.floor(far, solids);
    return m;
  }
}
