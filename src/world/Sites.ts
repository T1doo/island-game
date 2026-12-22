import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import type { Offer } from '../game/Interact';
import type { Player } from '../player/Player';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../render/materials';
import type { Dressing, PlaceOptions } from './Dressing';
import type { LampSpot } from './LampGlow';
import { Batch, type Route } from './Route';
import { TOWER_DECK, TOWER_GANGWAY } from './Tower';
import type { World } from './World';
import { onVillaPad } from '../villa/sites';

interface Item { asset: string; x: number; z: number; yaw: number; o: PlaceOptions }
/** A carved stone standing at (x, y, z). */
export interface StoneSpot { asset: string; x: number; y: number; z: number; yaw: number; scale: number }
/** Somewhere to rest. For 'chair', (x, z) is the middle of the seat and y the height of its top. */
interface Rest { x: number; y: number; z: number; yaw: number; pose: 'sit' | 'lie' | 'chair'; text: string; r: number }
interface Sign { text: string; x: number; y: number; z: number; yaw: number; w: number; h: number; o: { color?: string; bg?: string; tilt?: number; sub?: string } }
interface Terrace { x: number; z: number; half: number; top: number; low: number }
interface Stair { x: number; z: number; hx: number; hz: number; top: number; low: number }

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const STONE: [number, number, number] = [0.6, 0.55, 0.48], STONE_D: [number, number, number] = [0.48, 0.44, 0.39];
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
  private rests: Rest[] = [];
  /** the long-faced statues, the ring of standing stones with the dolmen in its middle, and the tents: play/Stones.ts and play/Naps.ts wake them */
  readonly statues: StoneSpot[] = [];
  readonly stones: StoneSpot[] = [];
  dolmen: { x: number; z: number; yaw: number } | null = null;
  /** lamps of the shrine and the tents (the stone lanterns are in `lanterns`), and floors on which no grass grows */
  readonly lamps: LampSpot[] = [];
  readonly floors: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
  readonly tents: { x: number; y: number; z: number; yaw: number }[] = [];
  private terraces: Terrace[] = [];
  private stairs: Stair[] = [];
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
  private terrace(x: number, z: number, half: number, top: number, low: number, entry?: [number, number], shift = 0): void {
    const w = this.world;
    this.terraces.push({ x, z, half, top, low });
    w.addBlock({ minX: x - half, maxX: x + half, minZ: z - half, maxZ: z + half, y0: low - 1.5, y1: top });
    w.keepClear(x, z, half * 1.5 + 1);
    if (!entry) return;
    const [ex, ez] = entry, RISE = 0.3, RUN = 0.42, WIDE = 1.3;
    for (let i = 1; i <= 30; i++) {
      const d = half + RUN * (i - 0.5), cx = x + ex * d + Math.abs(ez) * shift, cz = z + ez * d + Math.abs(ex) * shift, y = top - RISE * i;
      const ground = w.terrainAt(cx, cz);
      if (y < ground + 0.12) break;
      const hx = ex ? RUN / 2 : WIDE, hz = ez ? RUN / 2 : WIDE;
      this.stairs.push({ x: cx, z: cz, hx, hz, top: y, low: Math.min(ground, low) - 0.8 });
      w.addBlock({ minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz, y0: Math.min(ground, low) - 0.8, y1: y });
      w.keepClear(cx, cz, 1.6);
    }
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
    // parasol tables beside the market
    for (const [x, z] of [[32, 194], [38.5, 197.5], [31.5, 200.5]]) {
      this.put('tikiParasol', x, z, this.rnd() * 6, { solid: 'post', far: 300 }, 2.6);
      for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5; this.world.addCollider(x + Math.cos(a) * 0.95, z + Math.sin(a) * 0.95, 0.22); }
    }
    // the changing huts west of the trail arch are set out in Landmarks.ts: their doors open
    this.put('boardRack', -56.5, 188, 0.5, { solid: 'tall' }, 2);
    this.put('clothesline', -66, 182.5, 1.2, { solid: 'post', tint: 0xe8e2d0 }, 2);
    // volleyball court
    this.put('volleyNet', 60, 205, 0, { solid: 'post', far: 300 }, 5.5);
    for (const sx of [-1, 1]) this.world.addCollider(60 + sx * 4.6, 205, 0.12);
    // the beach ball here is a live one now (src/game/Toys.ts, at 57.5, 207.2): it can be kicked about
    this.put('logBench', 60, 198.2, 0, { solid: 'low' }, 1.5);
    this.rests.push({ x: 60, y: w.terrainAt(60, 198.2) + 0.495, z: 198.2, yaw: 0, pose: 'chair', text: '坐在长凳上', r: 1.5 });
    // lifeguard tower west of the spawn: the deck can be climbed
    {
      const x = -60, z = 211.5, y = w.terrainAt(x, z);
      this.put('lifeguard', x, z, 0, { far: 340 }, 3);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) w.addCollider(x + sx * 1.45, z + sz * 1.45, 0.14);
      w.platforms.push({ minX: x - 1.5, maxX: x + 1.5, minZ: z - 1.5, maxZ: z + 1.5, y: y + 2.3 });
      this.route.addLadder(V(x, y, z + 1.85), V(x, y + 2.3, z + 1.55), V(x, y + 2.35, z + 0.9));
    }
    // hammocks between their own posts under the palms
    for (const [x, z, yaw] of [[-78, 190, 0.3], [44, 188.5, -0.2], [-86, 205, 1.2]]) {
      this.put('hammock', x, z, yaw, { solid: 'post', tint: this.pick(STRIPES), far: 200 }, 2.4);
      this.rests.push({ x, y: w.terrainAt(x, z) + 0.62, z, yaw: yaw + Math.PI / 2, pose: 'lie', text: '躺到吊床上', r: 1.6 });
    }
    // towels, toys and sandcastles scattered along the dry sand
    const small: [string, number][] = [['towel', 9], ['sandcastle', 4], ['swimRing', 4], ['beachBall', 3], ['cooler', 3]];
    for (const [asset, n] of small) for (let k = 0, tries = 0; k < n && tries < 60; tries++) {
      const x = -105 + this.rnd() * 195, z = 203 + this.rnd() * 14;
      if (!sand(x, z) || Math.abs(x + 20) < 16 || Math.hypot(x - 60, z - 205) < 8 || Math.hypot(x + 60, z - 211.5) < 4 || onVillaPad(x, z, 2)) continue;
      this.put(asset, x, z, this.rnd() * 6.28, { tint: this.pick(STRIPES), far: asset === 'towel' ? 150 : 120 }, 0);
      k++;
    }
    // boats drawn up on the sand at both ends
    this.put('canoe', 84, 219.5, 0.5, { solid: 'low', tint: 0xb8452f, far: 320 }, 3);
    this.put('kayak', 78.5, 217, 0.9, { solid: 'low', tint: 0xe8a33a }, 2);
    this.put('kayak', -96, 217.5, -0.6, { solid: 'low', tint: 0x2f8fa3 }, 2);
    this.put('anchor', 90, 214, 2.1, { solid: 'low' }, 1);
    this.put('buoys', -91, 211, 0.4, { solid: 'low' }, 1.2);
    this.put('netRack', -91.5, 206, 0.9, { solid: 'post' }, 2.4);
    // camp: a bench, a second tent and a wood store round the fire
    this.put('woodpile', -54.5, 170.5, 0.7, { solid: 'low' }, 1.5);
    this.tent(-52, 180.5, -2.2, 0xe6d3a4);
    // bathing platform off the beach
    {
      const x = -20, z = 262;
      this.put('swimPlatform', x, z, 0, { y: 0.05, far: 420 }, 0);
      w.platforms.push({ minX: x - 2, maxX: x + 2, minZ: z - 2, maxZ: z + 2, y: 0.9 });
      w.platforms.push({ minX: x - 0.45, maxX: x + 0.45, minZ: z + 2, maxZ: z + 4.2, y: 0.9 });        // diving board
      w.platforms.push({ minX: x - 3.0, maxX: x - 2, minZ: z - 0.7, maxZ: z + 0.7, y: 0.3 });            // ladder rungs as steps
      w.platforms.push({ minX: x - 3.6, maxX: x - 3.0, minZ: z - 0.7, maxZ: z + 0.7, y: -0.35 });
      this.put('swimRing', x + 1.2, z - 1.1, 0.4, { y: 0.92, tint: 0xd9534a }, 0);
    }
  }

  // ------------------------------------------------------------------ pier, surf beach, lagoon, clearing
  private shores(): void {
    const w = this.world, lm = w.meta.landmarks;
    // fishing hamlet at the landward end of the old pier
    const px = lm.pier.x, pz = lm.pier.z;
    this.put('stallFish', px - 9, pz - 17, 0.5, { solid: 'tall', tint: 0x2f8fa3, far: 300 }, 3.2);
    this.put('netRack', px + 8, pz - 16, -0.4, { solid: 'post' }, 2.4);
    this.put('netRack', px + 13, pz - 13.5, 0.3, { solid: 'post' }, 2.4);
    this.put('fishRack', px - 15, pz - 13, 0.9, { solid: 'post' }, 2);
    this.put('fishRack', px + 5, pz - 21, 0.1, { solid: 'post' }, 2);
    for (let k = 0; k < 6; k++) this.put('crabPot', px + 4 + this.rnd() * 5, pz - 12 - this.rnd() * 4, this.rnd() * 6, { solid: 'low' }, 0.5);
    this.put('buoys', px - 5.5, pz - 12, 1.3, { solid: 'low' }, 1.2);
    this.put('anchor', px + 16, pz - 9, 0.7, { solid: 'low' }, 1);
    this.put('canoe', px - 14, pz - 5.5, 1.9, { solid: 'low', tint: 0x3f9a6b, far: 320 }, 3);
    this.put('canoe', px + 19, pz - 4, 1.2, { solid: 'low', tint: 0xe8a33a, far: 320 }, 3);
    this.put('woodpile', px - 13, pz - 20, 0.2, { solid: 'low' }, 1.5);
    this.put('logBench', px + 1.5, pz - 24, 3.14, { solid: 'low' }, 1.5);
    this.rests.push({ x: px + 1.5, y: w.terrainAt(px + 1.5, pz - 24) + 0.495, z: pz - 24, yaw: 0, pose: 'chair', text: '坐在长凳上', r: 1.5 });
    this.put('tikiTorch', px - 2.2, pz - 9, 0, { solid: 'post', far: 200 }, 0.6);
    this.put('tikiTorch', px + 2.2, pz - 9, 1, { solid: 'post', far: 200 }, 0.6);

    // surf beach: the board shop, racks of boards and a place to lie in the shade
    const sx = lm.surf.x, sz = lm.surf.z;
    this.put('surfShack', sx - 38, sz + 11, 1.45, { solid: 'tall', tint: 0x2f8fa3, far: 340 }, 4.5);
    this.put('boardRack', sx - 33, sz + 18, 1.3, { solid: 'tall' }, 2);
    this.put('boardRack', sx - 34, sz + 3.5, 1.7, { solid: 'tall' }, 2);
    this.put('tikiParasol', sx - 27, sz + 24, 0.3, { solid: 'post', far: 300 }, 2.6);
    this.put('tikiParasol', sx - 24, sz - 22, 2, { solid: 'post', far: 300 }, 2.6);
    this.put('hammock', sx - 41, sz + 24, 0.9, { solid: 'post', tint: 0xe8a33a, far: 200 }, 2.4);
    this.rests.push({ x: sx - 41, y: w.terrainAt(sx - 41, sz + 24) + 0.62, z: sz + 24, yaw: 0.9 + Math.PI / 2, pose: 'lie', text: '躺到吊床上', r: 1.6 });
    for (let k = 0, tries = 0; k < 7 && tries < 50; tries++) {
      const x = sx - 6 - this.rnd() * 22, z = sz - 40 + this.rnd() * 80;
      if (w.terrainAt(x, z) < 0.9 || w.steepAt(x, z) < 0.93 || Math.hypot(x - sx + 17, z - sz + 9) < 7) continue;
      this.put(this.pick(['towel', 'towel', 'swimRing', 'cooler', 'sandcastle']), x, z, this.rnd() * 6.28, { tint: this.pick(STRIPES), far: 140 }, 0);
      k++;
    }
    this.put('tikiTotemA', sx - 30, sz + 9, 1.5, { solid: 'post' }, 1);

    // lagoon: a raft and a canoe on the east shore, the lighthouse on the tip of the spit
    this.put('raft', -339.5, 243.5, 0.7, { y: 0.02, far: 320 }, 0);
    w.platforms.push({ minX: -341, maxX: -338, minZ: 242, maxZ: 245, y: 0.22 });
    this.put('canoe', -329, 237.5, 2.6, { solid: 'low', tint: 0x2f8fa3, far: 320 }, 3);
    this.put('buoys', -326.5, 242, 0.2, { solid: 'low' }, 1.2);
    this.put('tikiTorch', -331.5, 241.5, 0, { solid: 'post', far: 200 }, 0.6);
    {
      const { x, y, z, yaw } = this.lighthouse;
      this.terrace(x, z, 5.4, y, w.terrainAt(x, z) - 0.6, [0, 1], 2.6);
      this.put('lighthouse', x, z, yaw, { y, solid: 'mesh', far: 1500 }, 0);
    }

    // clearing: the notice board beside the trail
    {
      const p = this.beside(-78, 100, 3.2);
      this.put('noticeBoard', p.x, p.z, p.yaw, { solid: 'post', far: 160 }, 1.4);
      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      this.signs.push({ text: '林间空地', x: p.x + fx * 0.06, y: w.terrainAt(p.x, p.z) + 1.4, z: p.z + fz * 0.06, yaw: p.yaw, w: 1.4, h: 0.95, o: { color: '#3a2a1c', sub: '北 望海峰 · 西 风之崖 · 东 长浪滩' } });
    }
  }

  // ------------------------------------------------------------------ the mountain
  private mountain(): void {
    const w = this.world, S = this.route.plan.stations;
    // half-way pavilion on a terrace beside the trail
    {
      const s = this.level(-92, -118, 13, 4.6);
      const top = Math.min(s.top, s.low + 2.6) + 0.02;
      // open sides (+Z / -Z of the model) towards the trail, and steps up from that side
      const e = this.towardsTrail(s.x, s.z), yaw = Math.atan2(e[0], e[1]);
      this.terrace(s.x, s.z, 4.6, top, s.low, e);
      this.put('hexPavilion', s.x, s.z, yaw, { y: top, solid: 'low', kinds: ['rock'], far: 480 }, 0);
      for (let k = 0; k < 6; k++) w.addCollider(s.x + Math.cos(k * Math.PI / 3 + yaw) * 2.6, s.z - Math.sin(k * Math.PI / 3 + yaw) * 2.6, 0.2);
      this.signs.push({ text: '半山亭', x: s.x + Math.sin(yaw) * 2.45, y: top + 3.28, z: s.z + Math.cos(yaw) * 2.45, yaw, w: 1.2, h: 0.44, o: { color: '#e9c46a' } });
      for (const [nx, nz] of [[0.866, 0.5], [0.866, -0.5], [-0.866, 0.5], [-0.866, -0.5]]) {      // the benches along the four closed sides
        const c = Math.cos(yaw), sn = Math.sin(yaw), wx = nx * c + nz * sn, wz = -nx * sn + nz * c;
        this.rests.push({ x: s.x + wx * 2.03, y: top + 1.075, z: s.z + wz * 2.03, yaw: Math.atan2(-wx, -wz), pose: 'chair', text: '在亭子里歇歇脚', r: 1.25 });
      }
      for (const k of [-1, 1]) this.put('stoneLantern', s.x + Math.cos(yaw) * 3.9 * k + Math.sin(yaw) * 3.9, s.z - Math.sin(yaw) * 3.9 * k + Math.cos(yaw) * 3.9, yaw, { y: top, solid: 'tall' }, 0);      // on the front corners of the terrace
      this.grove(s.x - Math.sin(yaw) * 9, s.z - Math.cos(yaw) * 9, 7, 9);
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
    // a tent at the edge of the forest clearing, looking across it
    this.tent(-94, 120, 2.05, 0xa9b886);
    this.put('woodpile', -90.4, 121.8, 0.5, { solid: 'low' }, 1.2);
    this.put('logBench', -88.8, 116.2, 2.05, { solid: 'low' }, 1.5);
    this.rests.push({ x: -88.8, y: w.terrainAt(-88.8, 116.2) + 0.495, z: 116.2, yaw: 2.05, pose: 'chair', text: '坐在长凳上', r: 1.5 });
    // the stone heads of the north shoulder look out to sea
    {
      let n = 0;
      for (let tries = 0; n < 6 && tries < 80; tries++) {
        const x = -20 + (this.rnd() - 0.5) * 34, z = -306 + (this.rnd() - 0.5) * 22;
        if (this.offTrail(x, z) < 3 || w.steepAt(x, z) < 0.8) continue;
        if (this.items.some((i) => i.asset.startsWith('stoneHead') && Math.hypot(i.x - x, i.z - z) < 5)) continue;
        const asset = n % 2 ? 'stoneHeadB' : 'stoneHeadA', yaw = Math.PI + (this.rnd() - 0.5) * 0.5, scale = 0.9 + this.rnd() * 0.5;
        this.put(asset, x, z, yaw, { solid: 'mesh', scale, sink: 0.25, far: 420 }, 2);
        for (const d of [0, 4, 8.5]) w.keepClear(x + Math.sin(yaw) * d, z + Math.cos(yaw) * d, d ? 4 : 5);      // open ground before them: they look at the sea
        this.statues.push({ asset, x, y: w.terrainAt(x, z) - 0.25, z, yaw, scale });
        n++;
      }
      const t = this.level(-12, -306, 14, 1.8);
      if (t.range < 1.0) {
        this.put('stoneTable', t.x, t.z, 0, { solid: 'low' }, 2);
        for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]])      // the four drum stools round the table
          this.rests.push({ x: t.x + sx * 0.693, y: w.terrainAt(t.x, t.z) + 0.44, z: t.z + sz * 0.693, yaw: Math.atan2(-sx, -sz), pose: 'chair', text: '在石凳上坐下', r: 1.0 });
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
    // a wayside shrine below the cave, and a scope on the summit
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
      const top = S[S.length - 1], q = this.level(top.x - 2, top.z - 1, 4, 0.8);
      this.put('spyglass', q.x, q.z, Math.PI * 0.75, { solid: 'post' }, 0.5);
    }
    // along the trail: stone lanterns, cairns at the bends, bamboo groves in the lower forest
    let lastLamp = 300, lastGrove = -200, lastCairn = 0, side = 1;
    for (let i = 330; i < S.length - 40; i++) {
      const s = S[i];
      if (s.kind !== 0) continue;
      const x = s.x - s.dz * 1.9 * side, z = s.z + s.dx * 1.9 * side;
      const ok = Math.abs(w.terrainAt(x, z) - s.y) < 0.7 && w.steepAt(x, z) > 0.85;
      if (ok && s.dist - lastLamp > 58 && S[i - 3].kind === 0 && S[i + 3].kind === 0) {
        this.put('stoneLantern', x, z, Math.atan2(s.x - x, s.z - z), { solid: 'tall', far: 220 }, 0.8);
        lastLamp = s.dist; side = -side;
      } else if (ok && s.dist - lastCairn > 95 && s.dist - lastLamp > 20) {
        this.put(this.rnd() < 0.5 ? 'cairnA' : 'cairnB', x, z, this.rnd() * 6, { solid: 'low', far: 160 }, 0.7);
        lastCairn = s.dist;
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
    if (this.terraces.length) {
      const b = new Batch();
      for (const t of this.terraces) {
        const mid = (t.top + t.low - 1.2) / 2, hh = (t.top - (t.low - 1.2)) / 2;
        b.box(V(t.x, mid - 0.14, t.z), V(t.half + 0.28, 0, 0), V(0, hh - 0.14, 0), V(0, 0, t.half + 0.28), STONE_D);     // footing course
        b.box(V(t.x, mid, t.z), V(t.half, 0, 0), V(0, hh, 0), V(0, 0, t.half), STONE);
      }
      for (const t of this.stairs) b.box(V(t.x, (t.top + t.low) / 2, t.z), V(t.hx, 0, 0), V(0, (t.top - t.low) / 2, 0), V(0, 0, t.hz), STONE);
      const opts: FoliageOpts = { kind: 'rock', windAmp: 0, rockTex: assets.tex.rock, rockNormal: assets.tex.rock_n };
      const g = b.geometry();
      const mesh = new THREE.Mesh(g, makePropMaterial(opts));
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.customDepthMaterial = makeDepthMaterial(opts);
      mesh.frustumCulled = false;
      dressing.adopt(mesh, V(0, 0, 0), 1, 1e9);
    }
  }

  /** A wall tent on its plank floor, level with the highest ground under it; the door looks along `yaw`. */
  private tent(x: number, z: number, yaw: number, tint: number): void {
    const w = this.world, c = Math.cos(yaw), s = Math.sin(yaw);
    let y = -1e9;
    for (const a of [-1.4, 0, 1.4]) for (const b of [-1.8, 0, 1.8, 2.3]) y = Math.max(y, w.terrainAt(x + c * a + s * b, z - s * a + c * b));
    y -= 0.04;
    this.put('tent', x, z, yaw, { y, solid: 'mesh', tint, far: 320 }, 4);
    this.tents.push({ x, y, z, yaw });
    this.lamps.push({ x, y: y + 1.86, z, r: 2.4, color: [0.85, 0.52, 0.28], halo: 0.45, floor: y + 0.17 });
    // no grass through the floor: squares along it, as it lies askew to the map
    for (let a = -1.2; a <= 1.21; a += 0.4) for (let b = -1.6; b <= 2.01; b += 0.4) {
      const px = x + c * a + s * b, pz = z - s * a + c * b;
      this.floors.push({ minX: px - 0.3, maxX: px + 0.3, minZ: pz - 0.3, maxZ: pz + 0.3 });
    }
  }

  /** Benches, stools and hammocks: the E prompt to sit or lie down. */
  offer(player: Player): Offer | null {
    const p = player.pos;
    let best: Rest | null = null, near = 1e9;
    for (const r of this.rests) {
      const d = Math.hypot(r.x - p.x, r.z - p.z);
      if (d < r.r && d < near && Math.abs(r.y - p.y) < 1.6) { best = r; near = d; }
    }
    if (best) {
      const r = best;
      // a seat is given by the middle and the height of its top: Player.sitOn puts the feet in front of it
      return { text: r.text, act: () => (r.pose === 'chair' ? player.sitOn(r.x, r.z, r.y, r.yaw) : player.startPose(r.pose, { x: r.x, z: r.z, y: r.y, yaw: r.yaw })) };
    }
    return null;
  }
}
