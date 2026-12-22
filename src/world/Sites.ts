import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import type { Offer } from '../game/Interact';
import type { Player } from '../player/Player';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../render/materials';
import type { Dressing, PlaceOptions } from './Dressing';
import type { LampSpot } from './LampGlow';
import { Batch, type Route } from './Route';
import { TOWER_DECK, TOWER_GANGWAY } from './Tower';
import { HALFWAY, STONE_GAME, TerraceMason, type Plinth, type Stair, type Terrace } from './Terraces';
import { TENTS } from './tents';
import { toWorld, VILLAS } from '../villa/sites';
import type { World } from './World';

/** The bathing platform in the bay: its middle, half its width, the height of its deck. */
export const SWIM_RAFT = { x: -20, z: 262, half: 2, deck: 0.9 };
interface Item { asset: string; x: number; z: number; yaw: number; o: PlaceOptions }
/** A carved stone standing at (x, y, z). */
export interface StoneSpot { asset: string; x: number; y: number; z: number; yaw: number; scale: number }
/** Somewhere to rest. For 'chair', (x, z) is the middle of the seat and y the height of its top. */
interface Rest { x: number; y: number; z: number; yaw: number; pose: 'sit' | 'lie' | 'chair'; text: string; r: number }
interface Sign { text: string; x: number; y: number; z: number; yaw: number; w: number; h: number; o: { color?: string; bg?: string; tilt?: number; sub?: string } }

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const STRIPES = [0xd9534a, 0x2f8fa3, 0xe8a33a, 0x3f9a6b, 0xd96a8c];

/**
 * Everything that is set out on the island by hand: the beach village of Crescent Bay, the fishing hamlet at the
 * pier, the surf beach, the lagoon, and the sights along the summit trail (pavilion, lookout, stone heads…).
 * Sites are worked out from the terrain in the constructor (so the plants can keep clear of them) and placed in
 * `build`. Coordinates follow the island plan in plan.ts.
 */
export class Sites {
  private items: Item[] = [];
  private signs: Sign[] = [];
  readonly rests: Rest[] = [];
  /** seats somebody else (an islander) sits on are not offered */
  taken: (x: number, z: number) => boolean = () => false;
  /** the long-faced statues, the ring of standing stones with the dolmen in its middle, and the tents: play/Stones.ts and play/Naps.ts wake them */
  readonly statues: StoneSpot[] = [];
  readonly stones: StoneSpot[] = [];
  dolmen: { x: number; z: number; yaw: number } | null = null;
  /** lamps of the shrine and the tents (the stone lanterns are in `lanterns`), and floors on which no grass grows */
  readonly lamps: LampSpot[] = [];
  readonly floors: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
  /** stone tables with a game board: play/Gomoku.ts plays there */
  readonly tables: { x: number; y: number; z: number; yaw: number; who: string }[] = [];
  readonly tents: { x: number; y: number; z: number; yaw: number }[] = [];
  private terraces: Terrace[] = [];
  private stairs: Stair[][] = []; private plinths: Plinth[] = [];
  private seed = 20261214;
  /** the middle of the watchtower's foot platform */
  tower = { x: 0, y: 0, z: 0 };
  /** the wayside shrine, when a level spot was found for it */
  shrine: { x: number; z: number; yaw: number } | null = null;
  /** the lighthouse on the lagoon spit: the top of its terrace and the way its door faces */
  lighthouse = { x: -395, y: 0.85, z: 352, yaw: 0.6 };

  constructor(private world: World, private route: Route) {
    this.beach();
    this.shores();
    this.mountain();
    this.camps();
  }

  private rnd(): number {
    let t = (this.seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  private pick<T>(list: T[]): T { return list[Math.floor(this.rnd() * list.length) % list.length]; }

  /** Where the stone lanterns stand (they get a pool of light at night, see Landmarks and LampGlow). */
  get lanterns(): { x: number; z: number }[] { return this.items.filter((i) => i.asset === 'stoneLantern' && i.o.y === undefined).map((i) => ({ x: i.x, z: i.z })); }

  private put(asset: string, x: number, z: number, yaw = 0, o: PlaceOptions = {}, clear = 1.2): void {
    this.items.push({ asset, x, z, yaw, o });
    if (clear > 0) this.world.keepClear(x, z, clear);
  }

  /** Distance to the summit trail. */
  private offTrail(x: number, z: number): number {
    let d = 1e9;
    for (const s of this.route.plan.stations) d = Math.min(d, Math.hypot(s.x - x, s.z - z));
    return d;
  }

  /** The most level spot for a footprint of radius `r` within `search` metres of (cx, cz), off the trail. */
  private level(cx: number, cz: number, search: number, r: number): { x: number; z: number; top: number; low: number; range: number } {
    const w = this.world;
    let best = { x: cx, z: cz, top: w.terrainAt(cx, cz), low: w.terrainAt(cx, cz), range: 99 }, cost = Infinity;
    for (let x = cx - search; x <= cx + search; x += 1.5) for (let z = cz - search; z <= cz + search; z += 1.5) {
      const off = this.offTrail(x, z);
      if (off < r + 1.6 || off > search + r + 6) continue;
      let lo = Infinity, hi = -Infinity;
      for (let a = 0; a < 8; a++) for (const k of [0.5, 1]) {
        const h = w.terrainAt(x + Math.cos(a * Math.PI / 4) * r * k, z + Math.sin(a * Math.PI / 4) * r * k);
        lo = Math.min(lo, h); hi = Math.max(hi, h);
      }
      const c = hi - lo + Math.hypot(x - cx, z - cz) * 0.06 + off * 0.03;
      if (c < cost) { cost = c; best = { x, z, top: hi, low: lo, range: hi - lo }; }
    }
    return best;
  }

  /**
   * A dry-stone platform that gives a building level ground on a slope. Its top is walkable; where it stands proud
   * of the ground on the `entry` side (a unit step along x or z) a flight of stone steps leads up to it,
   * `shift` metres to the side of the middle.
   */
  private terrace(x: number, z: number, half: number, top: number, low: number, entry?: [number, number], shift = 0, look: { inner: number; rail?: boolean; quay?: boolean } = { inner: 0 }): void {
    const w = this.world;
    this.terraces.push({ x, z, half, top, low, entry, shift, ...look });
    for (let a = -half + 0.3; a < half; a += 0.6) for (let b = -half + 0.3; b < half; b += 0.6) this.floors.push({ minX: x + a - 0.35, maxX: x + a + 0.35, minZ: z + b - 0.35, maxZ: z + b + 0.35 });
    w.addBlock({ minX: x - half, maxX: x + half, minZ: z - half, maxZ: z + half, y0: low - 1.5, y1: top });
    w.keepClear(x, z, half * 1.5 + 1);
    if (entry) this.steps(x, z, half, top, low, entry, shift);
  }

  /** A round stone plinth with steps on one side, for a landing pad. */
  plinth(x: number, z: number, r: number, top: number, low: number, entry: [number, number]): void {
    const w = this.world;
    this.plinths.push({ x, z, r, top, low });
    for (const [a, b] of [[0.98, 0.2], [0.83, 0.55], [0.55, 0.83], [0.2, 0.98]]) {
      const box = { minX: x - r * a, maxX: x + r * a, minZ: z - r * b, maxZ: z + r * b };
      w.addBlock({ ...box, y0: low - 1.5, y1: top });
      this.floors.push(box);
    }
    this.steps(x, z, r - 0.14, top, low, entry, 0);          // the lowest stones of the wall curve away behind the flight
  }

  /** Steps down from the edge of a terrace (`half` from its middle) to the ground. */
  private steps(x: number, z: number, half: number, top: number, low: number, entry: [number, number], shift: number): void {
    const w = this.world, flight: Stair[] = [];
    const [ex, ez] = entry, RISE = 0.3, RUN = 0.42, WIDE = 1.3;
    for (let i = 1; i <= 30; i++) {
      const d = half + RUN * (i - 0.5), cx = x + ex * d + Math.abs(ez) * shift, cz = z + ez * d + Math.abs(ex) * shift, y = top - RISE * i;
      const ground = w.terrainAt(cx, cz);
      if (y < ground + 0.12) break;
      const hx = ex ? RUN / 2 : WIDE, hz = ez ? RUN / 2 : WIDE;
      flight.push({ x: cx, z: cz, hx, hz, top: y, low: Math.min(ground, low) - 0.8, ex, ez });
      w.addBlock({ minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz, y0: Math.min(ground, low) - 0.8, y1: y });
      w.keepClear(cx, cz, 1.6);
    }
    if (flight.length) this.stairs.push(flight);
  }

  /** The axis (unit step along x or z) that points from (x, z) most nearly towards the trail. */
  private towardsTrail(x: number, z: number): [number, number] {
    const b = this.beside(x, z, 0), dx = b.x - x, dz = b.z - z;
    return Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx) || 1, 0] : [0, Math.sign(dz) || 1];
  }

  /** A spot beside the trail near (x, z): `off` metres to the side, with the yaw that faces the trail. */
  private beside(x: number, z: number, off: number): { x: number; z: number; yaw: number } {
    const S = this.route.plan.stations;
    let b = 0;
    for (let i = 0; i < S.length; i++) if (Math.hypot(S[i].x - x, S[i].z - z) < Math.hypot(S[b].x - x, S[b].z - z)) b = i;
    const s = S[b], px = s.x - s.dz * off, pz = s.z + s.dx * off;
    return { x: px, z: pz, yaw: Math.atan2(s.x - px, s.z - pz) };
  }

  // ------------------------------------------------------------------ Crescent Bay
  private beach(): void {
    const w = this.world, sand = (x: number, z: number) => w.terrainAt(x, z) > 0.75 && w.steepAt(x, z) > 0.93;
    // market row on the back of the beach, counters to the sea
    const stalls = ['stallFruit', 'stallDrinks', 'stallFish'];
    stalls.forEach((a, i) => this.put(a, 6 + i * 6.4, 190.5, (i - 1) * -0.08, { solid: 'tall', tint: STRIPES[i], far: 300 }, 3.4));
    this.put('tikiTotemA', 1.2, 189.6, 0.2, { solid: 'post' }, 1);
    this.put('tikiTotemB', 23.8, 189.8, -0.25, { solid: 'post' }, 1);
    for (const [x, z] of [[3, 193.6], [9.3, 194], [15.6, 194], [22, 193.6]]) this.put('tikiTorch', x, z, this.rnd() * 6, { solid: 'post', far: 200 }, 0.6);
    this.put('signBoard', 12.6, 195.4, 0.15, { far: 90 }, 0.6);
    this.signs.push({ text: '椰子 香蕉', x: 12.6 + 0.21 * Math.sin(0.15), y: w.terrainAt(12.6, 195.4) + 0.55, z: 195.4 + 0.21 * Math.cos(0.15), yaw: 0.15, w: 0.5, h: 0.72, o: { color: '#f4ead2', tilt: -0.2, sub: '现摘现卖' } });
    // the changing huts west of the trail arch are set out in Landmarks.ts: their doors open
    // the rest of what stands on the sand is laid out in Beaches.ts
    this.put('hammock', -86, 203, 1.2, { solid: 'mesh', tint: 0xe8a33a, far: 200 }, 2.4);
    this.rests.push({ x: -86, y: w.terrainAt(-86, 203) + 0.66, z: 203, yaw: 1.2 + Math.PI / 2, pose: 'lie', text: '躺到吊床上', r: 1.6 });
    // camp: a wood store by the fire
    this.put('woodpile', -52.1, 174.4, Math.PI + 0.45, { solid: 'low' }, 1.5);
    // bathing platform off the beach
    {
      const { x, z } = SWIM_RAFT;
      this.put('swimPlatform', x, z, 0, { y: 0.05, far: 420 }, 0);
      w.platforms.push({ minX: x - 2, maxX: x + 2, minZ: z - 2, maxZ: z + 2, y: 0.9 });
      w.platforms.push({ minX: x - 0.45, maxX: x + 0.45, minZ: z + 2, maxZ: z + 4.2, y: 0.9 });        // diving board
      const V = (a: number, b: number, c: number) => new THREE.Vector3(a, b, c);
      this.route.setRungs(this.route.addLadder(V(x - 2.3, -1.35, z), V(x - 2.16, 0.9, z), V(x - 1.35, 0.95, z), Math.PI), 0.41, 0.34, 0, 0.72);
      this.put('swimRing', x + 0.3, z - 1.3, 0.4, { y: 0.92, tint: 0xd9534a }, 0);
    }
  }

  // ------------------------------------------------------------------ pier, surf beach, lagoon, clearing
  private shores(): void {
    const w = this.world, lm = w.meta.landmarks;
    // fishing hamlet at the landward end of the old pier
    const px = lm.pier.x, pz = lm.pier.z;
    this.put('stallFish', px - 9, pz - 17, 0.5, { solid: 'tall', tint: 0x2f8fa3, far: 300 }, 3.2);
    // (nets, crab pots, floats and the fish set out to dry: the yard and the pier in Harbor.ts)
    for (let k = 0; k < 18; k++) this.rnd();          // what comes after keeps its place
    this.put('woodpile', px - 13, pz - 20, 0.2, { solid: 'low' }, 1.5);
    this.put('logBench', px + 1.5, pz - 24, 3.14, { solid: 'low' }, 1.5);
    this.rests.push({ x: px + 1.5, y: w.terrainAt(px + 1.5, pz - 24) + 0.495, z: pz - 24, yaw: 0, pose: 'chair', text: '坐在长凳上', r: 1.5 });

    // lagoon: the landing is in Harbor.ts; the lighthouse on the tip of the spit
    {
      const { x, y, z, yaw } = this.lighthouse;
      this.terrace(x, z, 5.4, y, w.terrainAt(x, z) - 0.6, [0, 1], 2.6, { inner: 2.9, quay: true });
      this.put('lighthouse', x, z, yaw, { y, solid: 'mesh', far: 1500 }, 0);
    }

    // clearing: the notice board beside the trail
    {
      const p = this.beside(-78, 100, 3.2);
      this.put('noticeBoard', p.x, p.z, p.yaw, { solid: 'post', far: 160 }, 1.4);
      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      this.signs.push({ text: '林间空地', x: p.x + fx * 0.06, y: w.terrainAt(p.x, p.z) + 1.4, z: p.z + fz * 0.06, yaw: p.yaw, w: 1.4, h: 0.95, o: { color: '#f4ead2', sub: '北 望海峰 · 西 风之崖 · 东 长浪滩' } });
    }
  }

  // ------------------------------------------------------------------ the mountain
  private mountain(): void {
    const w = this.world, S = this.route.plan.stations;
    // half-way pavilion on a terrace beside the trail
    {
      const s = HALFWAY, top = s.top;
      // open sides (+Z / -Z of the model) towards the trail, and steps up from that side
      const e = this.towardsTrail(s.x, s.z), yaw = Math.atan2(e[0], e[1]);
      this.terrace(s.x, s.z, s.half, top, s.low, e, 0, { inner: 2.7, rail: true });
      const foot = this.stairs[this.stairs.length - 1].at(-1)!, way = this.beside(foot.x, foot.z, 0);      // slabs from the path to the lowest step
      this.route.trail.spur([[way.x, way.z], [foot.x + e[0] * 0.1, foot.z + e[1] * 0.1]], true);
      this.route.openRail(foot.x, foot.z, 3);
      this.put('hexPavilion', s.x, s.z, yaw, { y: top, solid: 'low', kinds: ['rock'], far: 480 }, 0);
      for (let k = 0; k < 6; k++) w.addCollider(s.x + Math.cos(k * Math.PI / 3 + yaw) * 2.6, s.z - Math.sin(k * Math.PI / 3 + yaw) * 2.6, 0.2);
      this.signs.push({ text: '半山亭', x: s.x + Math.sin(yaw) * 2.45, y: top + 3.28, z: s.z + Math.cos(yaw) * 2.45, yaw, w: 1.2, h: 0.44, o: { color: '#e9c46a' } });
      for (const [nx, nz] of [[0.866, 0.5], [0.866, -0.5], [-0.866, 0.5], [-0.866, -0.5]]) {      // the benches along the four closed sides
        const c = Math.cos(yaw), sn = Math.sin(yaw), wx = nx * c + nz * sn, wz = -nx * sn + nz * c;
        this.rests.push({ x: s.x + wx * 2.03, y: top + 1.075, z: s.z + wz * 2.03, yaw: Math.atan2(-wx, -wz), pose: 'chair', text: '在亭子里歇歇脚', r: 0.65 });
      }
      // a stone table with a game board in the middle; its stools are low enough to step over
      this.put('stoneTable', s.x, s.z, yaw, { y: top + 0.612, solid: 'mesh' }, 0);
      this.tables.push({ x: s.x, y: top + 0.612, z: s.z, yaw, who: '山风' });
      // six red lanterns hang under the corners of the roof; their light comes from three places: under the roof and over both stairs
      const c = Math.cos(yaw), sn = Math.sin(yaw), at = (lx: number, lz: number) => ({ x: s.x + lx * c + lz * sn, z: s.z - lx * sn + lz * c });
      for (let k = 0; k < 6; k++) this.lamps.push({ ...at(Math.cos(k * Math.PI / 3) * 4.15, Math.sin(k * Math.PI / 3) * 4.15), y: top + 3.35, r: 0, color: [1, 0.36, 0.18], halo: 0.7 });
      this.lamps.push({ x: s.x, y: top + 2.75, z: s.z, r: 5, color: [0.36, 0.2, 0.105], halo: 0, floor: top + 0.6 });
      for (const z of [4.4, -4.4]) this.lamps.push({ ...at(0, z), y: top + 3.2, r: 6, color: [0.8, 0.36, 0.18], halo: 0, floor: top });
      for (const k of [-1, 1]) this.put('stoneLantern', s.x + Math.cos(yaw) * 3.9 * k + Math.sin(yaw) * 3.9, s.z - Math.sin(yaw) * 3.9 * k + Math.cos(yaw) * 3.9, yaw, { y: top, solid: 'tall' }, 0);      // on the front corners of the terrace
      this.grove(s.x - Math.sin(yaw) * 9, s.z - Math.cos(yaw) * 9, 7, 9);
    }
    // garden of the study 听松书屋 (the house itself is src/villa/publicSites.ts): old pines round the terrace, a stone table
    // under bamboo beside the rocks, azaleas; everything in the house's own metres (x along the front, z towards the trail)
    {
      const s = VILLAS.find((v) => v.id === 'study')!, y = s.pad + s.floor - 0.45, yaw = s.rot * Math.PI / 2;
      const put = (asset: string, lx: number, lz: number, turn: number, o: PlaceOptions = {}) => { const [x, z] = toWorld(s, lx, lz); this.put(asset, x, z, yaw + turn, o, 0); };
      put('greetPine', -4.75, 6.25, 2.2, { y: y + 0.24, solid: 'post', far: 500 });
      for (const [lx, lz, r, kind] of [[-5.35, 6.5, 0.5, 'azaleaRed'], [-4.3, 6.85, 0.45, 'azaleaPink'], [-5.2, 5.75, 0.4, 'azaleaPink']] as const) put(kind, lx, lz, lx * 9, { y: y + 0.16, scale: r, far: 120 });
      put('stoneTable', 8.4, -5.5, 0, { y, solid: 'mesh' });
      { const [x, z] = toWorld(s, 8.4, -5.5); this.tables.push({ x, y, z, yaw, who: '松风' }); }
      for (const [lx, lz, k, kind] of [[6.4, -8.5, 0.62, 'bambooA'], [7.9, -8.75, 0.55, 'bambooB'], [10.6, -8.5, 0.66, 'bambooA'], [10.8, -6.6, 0.5, 'bambooB']] as const) put(kind, lx, lz, lx * 3, { y: y - 0.05, scale: k, solid: 'post', far: 220 });
      for (const [lx, lz, k] of [[6.9, -2.3, 0.6], [9.9, -1.3, 0.55], [10.8, -2.6, 0.7]]) put(lx > 10 ? 'azaleaRed' : 'azaleaPink', lx, lz, lz * 5, { y: y - 0.04, scale: k, far: 120 });
      // outside the walls, on the slope
      for (const [lx, lz, turn, k, kind] of [[-9.2, 3.2, -1.2, 1.15, 'cliffPine'], [-9.6, -4.6, -2.0, 1.25, 'cliffPine'], [14.0, 3.6, 1.2, 1.1, 'cliffPine'], [5.6, 11.6, 0.4, 1.05, 'rockPine'], [-4.4, 11.4, 2.6, 0.95, 'rockPine'], [14.2, -5.4, 1.9, 1.2, 'cliffPine'], [3.0, 16.2, 1.0, 0.85, 'rockPine']] as const) {
        const [x, z] = toWorld(s, lx, lz);
        this.put(kind, x, z, yaw + turn, { y: w.terrainAt(x, z) - 0.15, scale: k, solid: 'post', far: 420 }, 1.6);
      }
      const [fx, fz] = toWorld(s, 0, 22.2), way = this.beside(fx, fz, 0);
      this.route.trail.spur([[way.x, way.z], [fx, fz]], true);
      this.route.openRail(fx, fz, 1.9);
    }
    // garden of the hot spring 云汤山居: pines on the rock behind the pool, a flowering tree at the gate, slabs from the trail
    {
      const s = VILLAS.find((v) => v.id === 'spring')!, y = s.pad + s.floor - 0.45, yaw = s.rot * Math.PI / 2;
      const put = (asset: string, lx: number, lz: number, turn: number, o: PlaceOptions = {}) => { const [x, z] = toWorld(s, lx, lz); this.put(asset, x, z, yaw + turn, o, 0); };
      for (const [lx, lz, k, red] of [[7.2, -7.7, 0.7, 1], [8.1, -7.9, 0.55, 0], [8.8, -5.6, 0.6, 0], [1.0, 5.9, 0.5, 1], [8.9, 5.9, 0.6, 1], [5.4, -7.8, 0.5, 0]] as const) put(red ? 'azaleaRed' : 'azaleaPink', lx, lz, lx * 5, { y: y - 0.04, scale: k, far: 120 });
      for (const [lx, lz, k, kind] of [[6.2, -7.8, 0.5, 'bambooB'], [9.0, -6.8, 0.55, 'bambooA'], [-10.3, -8.3, 0.36, 'bambooB'], [-10.1, 5.6, 0.45, 'bambooB']] as const) put(kind, lx, lz, lx * 3, { y: y - 0.05, scale: k, solid: 'post', far: 220 });
      for (const [lx, lz, turn, k, kind] of [[11.6, 1.2, 1.2, 1.15, 'cliffPine'], [11.9, -4.4, 1.7, 1.1, 'cliffPine'], [11.4, 6.2, 0.7, 1.2, 'cliffPine'], [6.6, -11.2, 2.6, 1.05, 'rockPine'], [0.2, -11.4, 3.4, 0.9, 'rockPine'], [1.6, 9.6, 0.2, 1.1, 'cliffPine'], [7.4, 9.2, 0.5, 0.95, 'rockPine']] as const) {
        const [x, z] = toWorld(s, lx, lz);
        this.put(kind, x, z, yaw + turn, { y: w.terrainAt(x, z) - 0.15, scale: k, solid: 'post', far: 420 }, 1.6);
      }
      const [fx, fz] = toWorld(s, 3.4, -10.6), way = this.beside(fx, fz, 0);
      this.route.trail.spur([[way.x, way.z], [fx, fz]], true);
      this.route.openRail(way.x, way.z, 2.2);
    }
    // round the observatory 观星台: pines on the slope, azaleas in the court, slabs from the trail
    {
      const s = VILLAS.find((v) => v.id === 'star')!, y = s.pad + s.floor - 0.45, yaw = s.rot * Math.PI / 2;
      for (const [lx, lz, k, red] of [[8.0, 5.6, 0.55, 1], [7.2, 5.75, 0.42, 0], [5.6, -5.0, 0.5, 0], [8.0, -5.0, 0.45, 1], [-8.6, 5.6, 0.55, 0], [-8.5, 0.6, 0.45, 1]] as const) { const [x, z] = toWorld(s, lx, lz); this.put(red ? 'azaleaRed' : 'azaleaPink', x, z, lx * 5, { y: y - 0.04, scale: k, far: 120 }, 0); }
      for (const [lx, lz, turn, k, kind] of [[-11.9, 2.6, -1.2, 1.15, 'cliffPine'], [-12.2, -3.4, -2, 1.1, 'rockPine'], [11.6, 5.4, 0.9, 1.1, 'cliffPine'], [11.4, -7.6, 2.2, 0.95, 'rockPine'], [3.4, 9.4, 0.2, 1, 'cliffPine']] as const) {
        const [x, z] = toWorld(s, lx, lz);
        this.put(kind, x, z, yaw + turn, { y: w.terrainAt(x, z) - 0.15, scale: k, solid: 'post', far: 420 }, 1.6);
      }
      const [fx, fz] = toWorld(s, 14.7, -2), way = this.beside(fx, fz, 0);
      this.route.trail.spur([[way.x, way.z], [fx, fz]], true);
      this.route.openRail(way.x, way.z, 2.2);
    }
    // the watchtower on the north-east shoulder: stairs up to a deck above the trees, joined to the trail by a gangway
    {
      const S = this.route.plan.stations, zc = -214.4;
      let t = S[0];
      for (const q of S) if (Math.hypot(q.x - 146.4, q.z - (zc + TOWER_GANGWAY.z)) < Math.hypot(t.x - 146.4, t.z - (zc + TOWER_GANGWAY.z))) t = q;
      const x = t.x + 0.6 - TOWER_GANGWAY.x, z = t.z - TOWER_GANGWAY.z, y = t.y + 0.01;
      this.tower = { x, y, z };
      this.put('watchtower', x, z, 0, { y, solid: 'mesh', far: 1400 }, 0);
      w.keepClear(x, z, 9);
      this.route.openRail(x + TOWER_GANGWAY.x, z + TOWER_GANGWAY.z, 1.6);
      this.rests.push({ x: x + 2.35, y: y + TOWER_DECK + 0.45, z: z - 2.0, yaw: -Math.PI / 2, pose: 'chair', text: '坐下歇歇脚', r: 1.1 });
    }
    this.route.openRail(93.9, -149.2, 1.45);          // the porch of 栖云小筑 (src/villa/publicSites.ts)
    // the wood store of the tent at the edge of the clearing
    this.put('woodpile', -89.9, 123.3, 0.5, { solid: 'low' }, 1.2);
    this.put('logBench', -88.8, 116.2, 2.05, { solid: 'low' }, 1.5);
    this.rests.push({ x: -88.8, y: w.terrainAt(-88.8, 116.2) + 0.495, z: 116.2, yaw: 2.05, pose: 'chair', text: '坐在长凳上', r: 1.5 });
    // the stone heads of the north shoulder look out to sea
    {
      const row: [number, number, number, number][] = [
        [-28.8, -298.7, 2.94, 1.09], [-21.5, -320.3, 3.38, 0.98], [-27.5, -316, 3.25, 1.01], [-19.4, -314.9, 3.15, 1.2], [-14.5, -320.4, 3.25, 0.95], [-12.6, -307.3, 2.99, 1.13]];
      row.forEach(([x, z, yaw, scale], k) => {
        const asset = k % 2 ? 'stoneHeadB' : 'stoneHeadA';
        this.put(asset, x, z, yaw, { solid: 'mesh', scale, sink: 0.25, far: 420 }, 2);
        for (const d of [0, 4, 8.5]) w.keepClear(x + Math.sin(yaw) * d, z + Math.cos(yaw) * d, d ? 4 : 5);      // open ground before them: they look at the sea
        this.statues.push({ asset, x, y: w.terrainAt(x, z) - 0.25, z, yaw, scale });
      });
      this.seed = 1139254196900;          // what comes after keeps its place
      // beside them, level with the trail, a stone table on a small terrace over the sea, for whoever dares to play against them
      {
        const t = STONE_GAME, top = t.top;
        this.terrace(t.x, t.z, t.half, top, t.low, [0, 1], 0, { inner: 0, rail: true });
        { const way = this.beside(t.x, t.z, 0); this.route.trail.spur([[way.x, way.z], [t.x, t.z + t.half + 0.1]], true); this.route.openRail(t.x, t.z + t.half + 0.7, 1.6); }
        this.put('stoneTable', t.x, t.z, 0, { y: top, solid: 'mesh' }, 0);
        this.tables.push({ x: t.x, y: top, z: t.z, yaw: 0, who: '石像' });
        this.tableLight(t.x, top, t.z);
        this.put('stoneLantern', t.x - 1.5, t.z - 1.5, 0, { y: top, solid: 'tall' }, 0);
        this.lamps.push({ x: t.x - 1.5, y: top + 1.3, z: t.z - 1.5, r: 2.6, color: [0.85, 0.46, 0.25], halo: 0.6, floor: top });
      }
    }
    // stone circle and a rock arch on the windy cliffs
    {
      const c = this.level(-338, -176, 10, 6);
      for (let k = 0; k < 7; k++) {
        const a = k / 7 * Math.PI * 2 + 0.3, x = c.x + Math.cos(a) * 5.2, z = c.z + Math.sin(a) * 5.2;
        // the signs cut into them look to the middle of the ring
        const asset = ['monolithA', 'monolithB', 'monolithC', 'monolithD'][k % 4], yaw = Math.atan2(c.x - x, c.z - z) + (this.rnd() - 0.5) * 0.3, scale = 0.9 + this.rnd() * 0.4;
        this.put(asset, x, z, yaw, { solid: 'mesh', sink: 0.3, scale, far: 420 }, 1.5);
        this.stones.push({ asset, x, y: w.terrainAt(x, z) - 0.3, z, yaw, scale });
      }
      this.put('dolmen', c.x, c.z, 0.4, { solid: 'mesh', far: 420 }, 2.5);
      w.keepClear(c.x, c.z, 13);
      this.dolmen = { x: c.x, z: c.z, yaw: 0.4 };
      const a = this.level(-398, -222, 10, 5);
      this.put('stoneArch', a.x, a.z, 0.9, { solid: 'tall', sink: 0.5, far: 600 }, 6);
      for (const d of [-9, 9]) w.keepClear(a.x + Math.sin(0.9) * d, a.z + Math.cos(0.9) * d, 6);
    }
    // a wayside shrine below the cave
    {
      // the first level place beside the trail, looking outwards from the stretch below the cave
      const near = S.map((q) => ({ q, d: Math.hypot(q.x + 86, q.z + 230) })).filter((e) => e.d < 110).sort((e, f) => e.d - f.d);
      for (const { q } of near) for (const off of [3.4, -3.4, 4.2, -4.2]) {
        if (this.shrine) break;
        const x = q.x - q.dz * off, z = q.z + q.dx * off, yaw = Math.atan2(q.x - x, q.z - z), h = w.terrainAt(x, z);
        const flat = [0, 1, 2, 3, 4, 5].every((k) => Math.abs(w.terrainAt(x + Math.cos(k * 1.047) * 1.1, z + Math.sin(k * 1.047) * 1.1) - h) < 0.28);
        if (!flat || Math.abs(q.y - h) > 0.6 || w.isClear(x, z, 1) || S.some((o) => Math.hypot(o.x - x, o.z - z) < 2.6)) continue;
        this.shrine = { x, z, yaw };
        this.put('shrine', x, z, yaw, { y: h - 0.03, solid: 'tall', far: 260 }, 2);
        this.lamps.push({ x: x + Math.sin(yaw) * 0.55, y: h + 1.35, z: z + Math.cos(yaw) * 0.55, r: 3.5, color: [0.85, 0.4, 0.22], halo: 0.5 });
      }
    }
    // along the trail: stone lanterns on the kerb's level, two or three cairns up on the bare mountain, bamboo groves in the lower forest
    const T = this.route.trail.side;
    this.lamps.push(...T.lamps);
    this.rests.push(...T.seats.map((t) => ({ ...t, pose: 'chair' as const, text: '坐在石凳上歇歇脚', r: 0.9 })));
    let lastLamp = 300, lastGrove = -200, lastCairn = 420, side = 1;
    for (let i = this.route.plan.gate + 12; i < S.length - 40; i++) {
      const s = S[i];
      if (!s.half) continue;
      if (s.dist - lastLamp > 58) {
        const at = T.stand(i, side, 0.3, 0.3) ?? T.stand(i, -side, 0.3, 0.3);
        if (at) {
          this.put('stoneLantern', at.x, at.z, at.yaw, { y: at.y, solid: 'tall', far: 220 }, 0.8);
          this.lamps.push({ x: at.x, y: at.y + 1.0, z: at.z, r: 5, color: [0.85, 0.46, 0.25], halo: 0.6, floor: s.y });
          T.take(at.x, at.z, 0.4);
          lastLamp = s.dist; side = -side;
        }
      }
      if (s.dist - lastCairn > 190 && s.dist - lastLamp > 14) {
        const at = T.stand(i, side, 0.75, 0.5, false) ?? T.stand(i, -side, 0.75, 0.5, false);
        if (at) { this.put(lastCairn > 421 && s.dist < 800 ? 'cairnB' : 'cairnA', at.x, at.z, s.dist, { y: at.y - 0.05, solid: 'low', far: 160 }, 0.7); T.take(at.x, at.z, 0.6); lastCairn = s.dist; }
      }
      if (s.y < 120 && s.dist - lastGrove > 120) {
        const gx = s.x - s.dz * 7 * side, gz = s.z + s.dx * 7 * side;
        if (w.steepAt(gx, gz) > 0.8) { this.grove(gx, gz, 6, 8); lastGrove = s.dist; }
      }
    }
  }

  /** A stand of bamboo: `n` clumps within `r` metres. */
  private grove(cx: number, cz: number, r: number, n: number): void {
    const w = this.world;
    for (let k = 0, tries = 0; k < n && tries < n * 6; tries++) {
      const a = this.rnd() * 6.28, d = Math.sqrt(this.rnd()) * r, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (w.steepAt(x, z) < 0.72 || this.offTrail(x, z) < 2.6 || w.terrainAt(x, z) < 1.5) continue;
      if (this.terraces.some((t) => Math.abs(t.x - x) < t.half + 1 && Math.abs(t.z - z) < t.half + 1)) continue;
      this.put(this.rnd() < 0.6 ? 'bambooA' : 'bambooB', x, z, this.rnd() * 6.28, { solid: 'post', scale: 0.8 + this.rnd() * 0.5, sink: 0.1, far: 300 }, 1.3);
      k++;
    }
  }

  build(assets: GameAssets, dressing: Dressing): void {
    for (const i of this.items) dressing.place(i.asset, i.x, i.z, i.yaw, i.o);
    for (const s of this.signs) dressing.label(s.text, s.x, s.y, s.z, s.yaw, s.w, s.h, s.o);
    new TerraceMason(this.world).build(this.terraces, this.plinths, this.stairs, assets, dressing);
  }

  /** The tents with their verandas (see tents.ts), standing on ground that has been made level for them. */
  private camps(): void {
    const w = this.world;
    for (const t of TENTS) {
      const c = Math.cos(t.yaw), s = Math.sin(t.yaw), at = (a: number, b: number) => ({ x: t.x + c * a + s * b, z: t.z - s * a + c * b });
      const y = w.terrainAt(t.x, t.z) + 0.02, floor = y + 0.16;
      this.put('tent', t.x, t.z, t.yaw, { y, solid: 'mesh', tint: t.tint, far: 320 }, 4.4);
      { const p = at(0, 3); w.keepClear(p.x, p.z, 3.4); }
      this.tents.push({ x: t.x, y, z: t.z, yaw: t.yaw });
      this.lamps.push({ x: t.x, y: y + 1.86, z: t.z, r: 2.4, color: [0.85, 0.52, 0.28], halo: 0.45, floor });
      for (const a of [-1.15, 1.15]) this.lamps.push({ ...at(a, 2.95), y: y + 1.9, r: 3.2, color: [0.32, 0.2, 0.11], halo: 0.5, floor });
      { const p = at(1.16, 2.42); this.rests.push({ x: p.x, y: floor + 0.43, z: p.z, yaw: t.yaw - 0.35, pose: 'chair', text: '坐到帆布椅上', r: 0.9 }); }
      // no grass through the floor: squares along it, as it lies askew to the map
      for (let a = -1.6; a <= 1.61; a += 0.4) for (let b = -1.7; b <= 3.5; b += 0.4) {
        const p = at(a, b);
        this.floors.push({ minX: p.x - 0.3, maxX: p.x + 0.3, minZ: p.z - 0.3, maxZ: p.z + 0.3 });
      }
      if (!t.walk) continue;
      const from = at(0, 3.95), [tx, tz] = t.walk, dx = tx - from.x, dz = tz - from.z, n = Math.round(Math.hypot(dx, dz) / 0.72);
      for (let i = 0; i <= n; i++) {
        const k = i / n, wind = Math.sin(k * 5) * 0.35 + (i % 2 ? 0.13 : -0.13), l = Math.hypot(dx, dz), x = from.x + dx * k - dz / l * wind, z = from.z + dz * k + dx / l * wind, yaw = Math.atan2(dx, dz);
        // flat in the ground, whichever way that falls
        const fall = (ax: number, az: number) => Math.atan2(w.terrainAt(x - ax * 0.3, z - az * 0.3) - w.terrainAt(x + ax * 0.3, z + az * 0.3), 0.6), sy = Math.sin(yaw), cy = Math.cos(yaw);
        this.put(i % 2 ? 'stepStoneA' : 'stepStoneB', x, z, yaw, { pitch: fall(sy, cy), roll: -fall(cy, -sy), sink: 0.06, far: 110, scale: 0.92 + 0.16 * this.rnd() }, 0.9);
        this.floors.push({ minX: x - 0.3, maxX: x + 0.3, minZ: z - 0.26, maxZ: z + 0.26 });
      }
    }
  }

  /** The lanterns' light on a stone table, so that the board can be read at night. */
  private tableLight(x: number, y: number, z: number): void {
    this.lamps.push({ x, y: y + 1.4, z, r: 0.6, color: [0.4, 0.27, 0.14], halo: 0, floor: y + 0.763 });
  }

  /** Benches, stools and hammocks: the E prompt to sit or lie down. */
  offer(player: Player): Offer | null {
    const p = player.pos;
    let best: Rest | null = null, near = 1e9;
    for (const r of this.rests) {
      const d = Math.hypot(r.x - p.x, r.z - p.z);
      if (d < r.r && d < near && Math.abs(r.y - p.y) < 1.6 && !this.taken(r.x, r.z)) { best = r; near = d; }
    }
    if (best) {
      const r = best;
      // a seat is given by the middle and the height of its top: Player.sitOn puts the feet in front of it
      return { text: r.text, act: () => (r.pose === 'chair' ? player.sitOn(r.x, r.z, r.y, r.yaw) : player.startPose(r.pose, { x: r.x, z: r.z, y: r.y, yaw: r.yaw })) };
    }
    return null;
  }
}
