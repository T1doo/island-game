import { DRUMS_OUTDOORS } from '../game/play/drumSpots';
import type { BalloonSpot } from '../game/play/Balloon';
import { RAFT } from '../game/npc/newYear';
import { CELL, MAZE_AT, MAZE_IN, MAZE_OUT, MAZE_PLAN, PANDAS, THICK, WALL } from './Maze';
import { BANK, BUTTS, FLOOR, GOURDS, PAVE, RAIL, SHED, STAND } from './Range';
import { BATH, byTree, POOL, POOL_LEVEL, poolRoom, ROCK, ROPE } from './Pool';
import { GIANT, WEST_BENCHES, WEST_PATHS } from './West';
import type { BoatSpot } from '../game/play/Boats';
import type { CupSpot } from '../game/play/Cups';
import type { GullSpot } from '../game/play/Gulls';
import type { MillSpot } from '../game/play/Sights';
import type { WalkSpot, ZipSpot } from '../game/play/Zipline';
import type { FishingSpot } from '../game/play/Fishing';
import type { HutSpot } from '../game/play/Huts';
import type { ChimeSpot } from '../game/play/Chimes';
import type { PotSpot } from '../game/play/CrabPots';
import type { PadSpot } from '../game/play/Helipads';
import type { RackSpot } from '../game/play/FishRack';
import { LIGHTHOUSE, type LighthouseSpot } from '../game/play/Lighthouse';
import type { TentSpot } from '../game/play/Naps';
import type { BoardSpot } from '../game/play/Gomoku';
import type { GateSpot } from '../game/play/FlowerGate';
import type { LookoutSpot, PhotoSpot } from '../game/play/Lookout';
import type { PeakSpot } from '../game/play/Peak';
import type { BellSpot, DeckBellSpot, DrumSpot } from '../game/play/Instruments';
import type { PointSpot } from '../game/play/kit';
import type { StallSpot, WellSpot, ShrineSpot } from '../game/play/Sundries';
import type { SwingSpot } from '../game/play/Swings';
import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import type { Offer } from '../game/Interact';
import type { Player } from '../player/Player';
import type { Dressing, PlaceOptions } from './Dressing';
import { Carving } from './Carving';
import { BELLS, bellFoot, DOCK, DOCK_AT, ROCKS, STAGE, STAGE_AT, TRUNK } from './RiverTrip';
import { BROOK, BROOK_SPRING, JETTY, LAKE_BENCHES, LAKE_LEVEL, SLIDE, SLIDE_WAY } from './Lake';
import { SPRING } from './Streams';
import type { LampSpot } from './LampGlow';
import type { Route } from './Route';
import type { StoneSpot } from './Sites';
import { TOWER_DECK, TOWER_TIE } from './Tower';
import { Summit } from './Summit';
import type { TeaSpot } from './isles/TeaHouse';
import { coastTaken } from './coast/plan';
import { sevenDays } from './SevenDays';
import type { World } from './World';

interface Item { asset: string; x: number; z: number; yaw: number; o: PlaceOptions }
/** A seat: the middle of it, the height of its top and the way the sitter faces. */
interface Seat { x: number; y: number; z: number; yaw: number; text: string; lie?: boolean }

const STRIPES = [0xd9534a, 0x2f8fa3, 0xe8a33a, 0x3f9a6b, 0xd96a8c];
/** height of the raft's deck in its model */
const FLOOR_OF_RAFT = 0.62;
const WARM: [number, number, number] = [1, 0.66, 0.34];

/** Where the things to play with stand. Worked out here with the scenery, handed to `Play` to bring to life. */
/** The evening fireworks: the raft in the bay (origin on the waterline) and the table with the sparklers */
export interface FeastSpot { raft: { x: number; y: number; z: number; yaw: number; scale: number }; table: { x: number; y: number; z: number } }
export interface PlaySpots {
  swings: SwingSpot[]; bells: BellSpot[]; deckBells: DeckBellSpot[]; drums: DrumSpot[]; stalls: StallSpot[]; wells: WellSpot[]; boards: PointSpot[];
  fishing: FishingSpot[]; boats: BoatSpot[]; huts: HutSpot[]; fireworks: PointSpot[]; balloon: BalloonSpot | null; feast: FeastSpot | null;
  mills: MillSpot[]; walks: WalkSpot[]; zips: ZipSpot[]; gulls: GullSpot[]; wrecks: PointSpot[];
  chimes: ChimeSpot[]; racks: RackSpot[]; pots: PotSpot[]; pads: PadSpot[]; lighthouse: LighthouseSpot | null; shrines: ShrineSpot[];
  statues: StoneSpot[]; ring: StoneSpot[]; dolmen: { x: number; z: number; yaw: number } | null; tents: TentSpot[]; tables: BoardSpot[];
  lookout: LookoutSpot | null; /** beside things worth a picture, but for the summit's stone */ photos: PhotoSpot[]; gate: GateSpot | null; peak: PeakSpot | null; cups: CupSpot | null; tea: TeaSpot | null;
}

/**
 * The second layer of hand-set places, on top of Sites: what makes the villages feel lived in (plank walks, strings
 * of lamps, benches, wells, goods on the quay), the lamp posts along the trails, and everything that can be played
 * with (swings, boats, fishing rods, the bell, drums, fireworks, the balloon). Like Sites it is worked out from the
 * terrain in the constructor, before the plants, and placed in `build`.
 */
export class Landmarks {
  private names: { x: number; z: number; yaw: number; text: string; sub: string; y?: number; w?: number; h?: number }[] = [];
  readonly spots: PlaySpots = { racks: [], pots: [], pads: [], swings: [], bells: [], deckBells: [], drums: [], stalls: [], wells: [], boards: [], fishing: [], boats: [], huts: [], fireworks: [], balloon: null, mills: [], walks: [], zips: [], gulls: [], wrecks: [], chimes: [], lighthouse: null, shrines: [], statues: [], ring: [], dolmen: null, tents: [], tables: [], lookout: null, photos: [], gate: null, feast: null, peak: null, cups: null, tea: null };
  /** every lamp that should throw a pool of light at night */
  readonly lamps: LampSpot[] = [];
  private items: Item[] = [];
  /** plank walks: [minX, maxX, minZ, maxZ, top] */
  private walks: [number, number, number, number, number][] = [];
  readonly riverNames = new Carving();
  readonly seats: Seat[] = [];
  /** seats somebody else (an islander) sits on are not offered */
  taken: (x: number, z: number) => boolean = () => false;
  private seed = 20261217;
  /** the terrace and the pavilion on the summit */
  readonly peak: Summit;

  /** `lanterns`: lamps that Sites has already set out (stone lanterns), which get a pool of light as well; `tower`: where it put the watchtower. */
  constructor(private world: World, private route: Route, lanterns: { x: number; z: number }[], tower: { x: number; y: number; z: number }, lighthouse: LighthouseSpot) {
    for (const l of lanterns) this.lamps.push({ x: l.x, y: world.terrainAt(l.x, l.z) + 1.0, z: l.z, r: 5, color: [0.85, 0.46, 0.25], halo: 0.6 });
    this.peak = new Summit(world);
    this.bay();
    this.camp();
    for (const d of DRUMS_OUTDOORS) {
      this.spots.drums.push(d);
      if (d.y === undefined) { world.keepClear(d.x + Math.sin(d.yaw) * 0.5, d.z + Math.cos(d.yaw) * 0.5, 1.5); world.keepClear(d.x - Math.sin(d.yaw) * 0.9, d.z - Math.cos(d.yaw) * 0.9, 0.9); }
    }
    this.clearing();
    this.rainforest();
    this.banyan();
    this.maze();
    this.range();
    this.lake();
    this.pier();
    this.surf();
    this.lagoon();
    this.heights();
    this.sights();
    this.summit();
    for (const s of this.spots.stalls) {                   // the lantern on the front beam of each stall, the coals of each grill
      const c = Math.cos(s.yaw), n = Math.sin(s.yaw), y = world.terrainAt(s.x, s.z), [lx, ly, lz] = s.kind === 'grill' ? [0, 0.95, 0] : [1.1, 1.9, 0.62];
      this.lamps.push({ x: s.x + c * lx + n * lz, y: y + ly, z: s.z - n * lx + c * lz, r: s.kind === 'grill' ? 2.4 : 4.2, color: s.kind === 'grill' ? [1, 0.42, 0.16] : WARM, halo: s.kind === 'grill' ? 0.25 : 0.8 });
    }
    this.watchtower(tower);
    this.lighthouse(lighthouse);
    this.crossroads();
    this.trailLamps(lanterns);
    this.pool();
    this.springs();
    this.river();
  }

  private rnd(): number {
    let t = (this.seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  private put(asset: string, x: number, z: number, yaw = 0, o: PlaceOptions = {}, clear = 1.2): void {
    this.items.push({ asset, x, z, yaw, o });
    if (clear > 0) this.world.keepClear(x, z, clear);
  }

  /** A lamp post whose lantern hangs towards `yaw`. */
  private lamp(x: number, z: number, yaw: number, r = 7.5): void {
    const w = this.world, corners = [[0.22, 0.22], [-0.22, 0.22], [0.22, -0.22], [-0.22, -0.22]].map(([a, b]) => w.terrainAt(x + a, z + b));
    // on a slope its stone foot goes down to the low side; where that is not enough it stands on a squared footing
    const hi = Math.max(...corners), lo = Math.min(...corners), sloping = hi - lo > 0.26, y = sloping ? hi + 0.04 : Math.max(lo, w.terrainAt(x, z) - 0.24);
    if (sloping) this.route.trail.side.piers.push({ x, z, y, low: lo - 0.5, yaw, half: 0.26 });
    this.put('lampPost', x, z, yaw, { y, solid: 'post', far: 320 }, 0.8);
    this.lamps.push({ x: x + Math.sin(yaw) * 0.6, y: y + 2.55, z: z + Math.cos(yaw) * 0.6, r, color: WARM });
  }

  /** A lamp post on the edge of the stone path at station `i`, level with it; false where there is no room. */
  private stoneLamp(i: number, sd: number, r = 7.5): boolean {
    const T = this.route.trail.side, at = T.stand(i, sd, 0.26, 0.24);
    if (!at) return false;
    T.take(at.x, at.z, 0.3);
    this.put('lampPost', at.x, at.z, at.yaw, { y: at.y, solid: 'post', far: 320 }, 0.8);
    this.lamps.push({ x: at.x + Math.sin(at.yaw) * 0.6, y: at.y + 2.55, z: at.z + Math.cos(at.yaw) * 0.6, r, color: WARM, floor: this.route.plan.stations[i].y });
    return true;
  }

  /** A string of lamps between two posts, 9 m along its own X. */
  private festoon(x: number, z: number, yaw: number): void {
    this.put('festoon', x, z, yaw, { far: 320 }, 0);
    const c = Math.cos(yaw), s = Math.sin(yaw), w = this.world;
    for (const e of [-4.5, 4.5]) { w.addCollider(x + c * e, z - s * e, 0.1); w.keepClear(x + c * e, z - s * e, 0.8); }
    this.lamps.push({ x, y: w.terrainAt(x, z) + 3.0, z, r: 7.5, color: [0.8, 0.56, 0.36], halo: 0 });
  }

  private bench(x: number, z: number, yaw: number): void {
    this.put('bench', x, z, yaw, { solid: 'low' }, 1.3);
    const c = Math.cos(yaw), s = Math.sin(yaw), y = this.world.terrainAt(x, z) + 0.46;
    for (const e of [-0.42, 0.42]) this.seats.push({ x: x + c * e, y, z: z - s * e, yaw, text: '在长椅上坐下' });
  }

  private picnic(x: number, z: number, yaw: number): void {
    this.put('lunchTable', x, z, yaw, { solid: 'low' }, 2.2);
    const c = Math.cos(yaw), s = Math.sin(yaw), y = this.world.terrainAt(x, z) + 0.45;
    // two places on each bench, facing the table
    for (const side of [-1, 1]) for (const e of [-0.45, 0.45])
      this.seats.push({ x: x + c * e + s * 0.78 * side, y, z: z - s * e + c * 0.78 * side, yaw: side > 0 ? yaw + Math.PI : yaw, text: '在野餐桌旁坐下' });
  }

  /** A notice board beside a path of the western forest, turned towards it, with the name of the place on it. */
  private sign(x: number, z: number, text: string, sub: string): void {
    let yaw = 0, near = Infinity;
    for (const p of WEST_PATHS) for (const [a, b] of p.pts) { const d = Math.hypot(a - x, b - z); if (d < near) { near = d; yaw = Math.atan2(a - x, b - z); } }
    this.put('noticeBoard', x, z, yaw, { solid: 'post', far: 160 }, 1.4);
    this.names.push({ x, z, yaw, text, sub });
    this.spots.boards.push({ x, z });
  }

  private swing(x: number, z: number, yaw: number, frame = 'swingFrame'): void {
    const w = this.world, c = Math.cos(yaw), s = Math.sin(yaw);
    this.put(frame, x, z, yaw, { far: 320 }, 2.6);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) w.addCollider(x + c * 1.25 * sx + s * 1.15 * sz, z - s * 1.25 * sx + c * 1.15 * sz, 0.1);
    this.spots.swings.push({ x, z, yaw });
  }

  /** The most level spot for a footprint of radius `r` within `search` metres, that `ok` accepts. */
  private flat(cx: number, cz: number, search: number, r: number, ok: (x: number, z: number) => boolean = () => true): { x: number; z: number; top: number; low: number } {
    const w = this.world;
    let best = { x: cx, z: cz, top: w.terrainAt(cx, cz), low: w.terrainAt(cx, cz) }, cost = Infinity;
    for (let x = cx - search; x <= cx + search; x += 1.5) for (let z = cz - search; z <= cz + search; z += 1.5) {
      if (!ok(x, z)) continue;
      let lo = Infinity, hi = -Infinity;
      for (let a = 0; a < 8; a++) for (const k of [0.5, 1]) {
        const h = w.terrainAt(x + Math.cos(a * Math.PI / 4) * r * k, z + Math.sin(a * Math.PI / 4) * r * k);
        lo = Math.min(lo, h); hi = Math.max(hi, h);
      }
      const c = hi - lo + Math.hypot(x - cx, z - cz) * 0.05;
      if (c < cost) { cost = c; best = { x, z, top: hi, low: lo }; }
    }
    return best;
  }

  /** Distance to the nearest path of the island (all of them, not only the summit trail). */
  private offPaths(x: number, z: number): number {
    let d = 1e9;
    for (const path of this.world.meta.paths) {
      const P = path.pts.map((p) => [p[0], p[2]]);
      for (let i = 1; i < P.length; i++) {
        const ax = P[i - 1][0], az = P[i - 1][1], dx = P[i][0] - ax, dz = P[i][1] - az;
        const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        d = Math.min(d, Math.hypot(ax + dx * t - x, az + dz * t - z));
      }
    }
    return d;
  }

  private offTrail(x: number, z: number): number {
    let d = 1e9;
    for (const s of this.route.plan.stations) d = Math.min(d, Math.hypot(s.x - x, s.z - z));
    return d;
  }

  // ------------------------------------------------------------------ Crescent Bay: the market and the beach
  private bay(): void {
    const w = this.world;
    // a plank walk in front of the stalls, strings of lamps over it
    for (let i = 0; i < 8; i++) {
      const x = -3 + i * 4, z = 197.3, y = w.terrainAt(x, z);
      this.put('boardwalk', x, z, 0, { y: y - 0.02, far: 260 }, 2.4);
      w.addBlock({ minX: x - 2, maxX: x + 2, minZ: z - 1.2, maxZ: z + 1.2, y0: y - 1, y1: y + 0.12 });
      this.walks.push([x - 2, x + 2, z - 1.2, z + 1.2, y + 0.12]);
    }
    for (const x of [1.5, 10.5, 19.5]) this.festoon(x, 198.75, 0);
    this.festoon(-1.5, 192.2, Math.PI / 2 - 0.25);
    // one more stall: fish from the grill
    this.put('grill', -4.2, 191.2, 0.3, { solid: 'tall', far: 260 }, 2);
    this.spots.stalls.push({ x: 6, z: 190.5, yaw: 0.08, kind: 'fruit' }, { x: 12.4, z: 190.5, yaw: 0, kind: 'drinks' }, { x: 18.8, z: 190.5, yaw: -0.08, kind: 'fish' }, { x: -4.2, z: 191.2, yaw: 0.3, kind: 'grill' });
    // goods between and beside the stalls
    this.put('basketSet', 9.2, 189.9, 0.4, { solid: 'low' }, 1);
    this.put('sackPile', 15.6, 189.9, -0.3, { solid: 'low' }, 1);
    this.put('crateStack', 22.4, 191.6, 0.5, { solid: 'tall' }, 1.2);
    this.put('potSet', 26.2, 193.2, 1.1, { solid: 'low' }, 1);
    this.put('barrelTable', -1.4, 200.2, 0.2, { solid: 'low' }, 1.2);
    this.put('barrelTable', 27.6, 200.6, 1.3, { solid: 'low' }, 1.2);
    for (const [x, z] of [[-5.6, 195.7], [29.6, 196.0], [-5.6, 198.9], [29.6, 198.9]]) this.put('flowerPlanter', x, z, this.rnd() * 6, { solid: 'low' }, 0.8);
    // benches looking out to sea, lamps at both ends of the walk
    for (const [x, z, yaw] of [[4.2, 200.6, 0.06], [12.5, 200.9, 0], [20.8, 200.6, -0.06]]) this.bench(x, z, yaw);
    this.lamp(-7.2, 197.3, Math.PI / 2);
    this.lamp(31.2, 197.3, -Math.PI / 2);
    this.spots.drums.push({ x: 26.6, z: 203.6, yaw: 2.6 });
    this.spots.boards.push({ x: 12.6, z: 195.4 });
    // the changing huts: square to the beach so their doors can open (Huts gives them walls and a door)
    [-36, -39.6, -43.2, -46.8, -50.4].forEach((x, i) => {
      const tint = STRIPES[(i + 1) % STRIPES.length], z = 186.6 + (i % 2) * 0.25;
      this.put('beachHut', x, z, 0, { tint, solid: 'mesh', far: 300 }, 2.2);
      this.lamps.push({ x: x + 0.68, y: w.terrainAt(x, z) + 1.78, z: z + 1.08, r: 3.2, color: [0.3, 0.21, 0.115], halo: 0.6 });
      this.spots.huts.push({ x, z, tint });
    });
    this.lamp(-33.2, 189.2, 0.6);
    this.lamp(-53.4, 189.4, -0.6);
    // along the back of the beach
    this.swing(-31.4, 200.8, 0, 'flowerSwing');
    for (const s of [-1, 1]) this.lamps.push({ x: -31.4 + s * 1.62, y: w.terrainAt(-31.4, 200.8) + 2.56, z: 200.8, r: 4.5, color: [0.36, 0.25, 0.14], halo: 0.7 });
    this.bench(-14.5, 199.6, 0.1);
    this.picnic(38, 204.6, 0.5);
    this.put('bunting', 56.4, 199.9, 0.03, { far: 260 }, 0);
    this.put('bunting', 63.6, 199.9, -0.03, { far: 260 }, 0);
    for (const x of [52.9, 60, 67.1]) w.addCollider(x, 199.9, 0.08);
    this.lamp(49.5, 199.6, 1.2);
    this.lamp(70.5, 201, -1.2);
    this.put('fireworkCrate', 14.5, 212.2, 0.4, { solid: 'low' }, 1.2);
    this.spots.fireworks.push({ x: 14.5, z: 212.2 });
    this.feast();
    sevenDays(w, (asset, x, z, yaw, o, clear) => this.put(asset, x, z, yaw, o, clear), this.lamps);
    // rowing boats lying in the shallows, and a rod on the bathing platform
    this.spots.boats.push({ x: -34, z: 240.5, yaw: 0.5, tint: 0x2f8fa3 }, { x: 8, z: 241.5, yaw: -0.35, tint: 0xd9534a });
    this.spots.fishing.push({ x: -18.6, z: 263.2, yaw: Math.PI / 2, water: 'sea', y: 0.9 });
  }

  /** For the fireworks in the evening: the raft with the countdown out in the bay, and on the sand a ring of red lanterns and a table with sparklers. */
  private feast(): void {
    const w = this.world, raft = { ...RAFT, y: 0, yaw: Math.atan2(12 - RAFT.x, 218 - RAFT.z), scale: 1.35 }, table = { x: 17.6, z: 214.9, y: w.terrainAt(17.6, 214.9) };
    const s = Math.sin(raft.yaw), c = Math.cos(raft.yaw), red: [number, number, number] = [1, 0.34, 0.16];
    this.put('feastRaft', raft.x, raft.z, raft.yaw, { y: raft.y, scale: raft.scale, solid: 'mesh', far: 900 }, 0);
    for (const k of [-4.1, 4.1]) this.lamps.push({ x: raft.x + (k * c + 0.55 * s) * raft.scale, y: 5.02 * raft.scale, z: raft.z + (0.55 * c - k * s) * raft.scale, r: 9, color: red, floor: FLOOR_OF_RAFT * raft.scale });
    this.put('sparklerTable', table.x, table.z, 0.15, { solid: 'low' }, 1.2);
    for (const [x, z] of [[0.6, 214.2], [0.9, 220.6], [6.2, 223], [6.4, 212.6], [19.8, 223.2], [20.8, 213], [26.4, 215], [26.6, 220.8]]) {
      const yaw = Math.atan2(13 - x, 218 - z);
      this.put('feastLantern', x, z, yaw, { solid: 'post', far: 420 }, 0.6);
      this.lamps.push({ x: x + Math.sin(yaw) * 0.62, y: w.terrainAt(x, z) + 2.62, z: z + Math.cos(yaw) * 0.62, r: 6.5, color: red });
    }
    this.spots.feast = { raft, table };
  }

  // ------------------------------------------------------------------ the camp behind the beach
  private camp(): void {
    // the fire in its ring of stone, before the steps of 篝火木屋 (benches and paving belong to the house: tools/villa/villa_camp.py)
    this.festoon(-68.8, 176.8, 1.35); this.festoon(-57.6, 174.6, 1.75);
    this.spots.chimes.push({ x: -70.4, y: 7.5, z: 165.05, floor: 4.05 });
    this.put('crateStack', -49.2, 176.8, 0.8, { solid: 'tall' }, 1.2);
    this.put('potSet', -57.6, 178.4, 2.2, { solid: 'low' }, 0.9);
    this.put('sackPile', -50.6, 183.4, 0.2, { solid: 'low' }, 1);
    this.spots.drums.push({ x: -69.9, z: 170.4, yaw: 1.05 });
    this.lamp(-77.5, 174.5, 1.4);
  }

  // ------------------------------------------------------------------ the forest clearing: balloon field and picnic ground
  private clearing(): void {
    const w = this.world, c = w.meta.landmarks.clearing;
    // the balloon stands on a round deck on the west side, with room for the envelope
    const b = this.flat(c.x - 13, c.z - 5, 5, 3.4, (x, z) => this.offTrail(x, z) > 9);
    this.put('balloonPad', b.x, b.z, 0, { y: b.top - 0.05, solid: 'low', far: 400 }, 9);
    w.addBlock({ minX: b.x - 2.3, maxX: b.x + 2.3, minZ: b.z - 2.3, maxZ: b.z + 2.3, y0: b.low - 1, y1: b.top + 0.2 });
    this.spots.balloon = { x: b.x, z: b.z, yaw: 0.4, tint: 0xd9534a };
    this.put('crateStack', b.x + 3.9, b.z + 2.6, 0.7, { solid: 'tall' }, 1.2);
    this.put('sackPile', b.x + 4.4, b.z + 0.6, 1.9, { solid: 'low' }, 1);
    this.put('bunting', b.x + 1, b.z - 6.5, 0.12, { far: 260 }, 0);
    for (const e of [-3.5, 3.5]) w.addCollider(b.x + 1 + e, b.z - 6.5, 0.08);
    // the lawn in front of 林风阁: picnic tables under strings of lamps on both sides of its pergola, a grill
    this.picnic(c.x - 4.5, c.z + 17, 0.35);
    this.picnic(c.x - 5, c.z + 5, -0.5);
    this.festoon(c.x - 2.4, c.z + 14.4, 0.06);
    this.festoon(c.x - 2.4, c.z + 7.6, -0.06);
    this.put('grill', c.x - 2.6, c.z + 0.6, 0.15, { solid: 'tall', far: 260 }, 2);
    this.spots.stalls.push({ x: c.x - 2.6, z: c.z + 0.6, yaw: 0.15, kind: 'grill' });
    // a well, a swing, benches round the edge
    this.put('well', c.x + 14.5, c.z - 4, 0.6, { solid: 'tall', far: 300 }, 2.2);
    this.spots.wells.push({ x: c.x + 14.5, z: c.z - 4, yaw: 0.6 });
    this.swing(c.x + 17, c.z + 12, -1.9);
    this.bench(c.x + 11.5, c.z + 3.4, -1.75);
    this.bench(c.x + 2.5, c.z - 17, 0.15);
    for (const [dx, dz] of [[9.4, 7.2], [12.2, -0.4], [-2.2, -12.5]]) this.put('flowerPlanter', c.x + dx, c.z + dz, this.rnd() * 6, { solid: 'low' }, 0.8);
    this.spots.boards.push({ x: -69.8, z: 100.7 });
    for (const [dx, dz, yaw] of [[4.6, 2, -1.2], [-1.6, 20.5, 2.4], [3.6, -14.5, -0.7], [-9.5, 0.5, 1.2]]) this.lamp(c.x + dx, c.z + dz, yaw);
  }

  // ------------------------------------------------------------------ the glades of the western rainforest (see West.ts)
  private rainforest(): void {
    const w = this.world;
    // the flower meadow: a swing with the whole of it in view, a picnic table under lamps, benches by the path
    this.swing(-357, 22, 1.2);
    this.picnic(-349, 52, 0.5);
    this.festoon(-349, 55.4, 0.5);
    this.sign(-313.5, 48.8, '花海草甸', '东 竹林 · 南 林中湖 · 北 许愿大榕树');
    // where the glowing trail to the giant mushrooms leaves the path
    this.sign(-309, -17.6, '萤菇谷', '跟着蘑菇走 · 天黑后更好看');
    // the pink glade on the way to the bamboo
    this.picnic(-216, 62.5, -0.4);
    this.festoon(-216.5, 66.5, -0.4);
    // small glades: somewhere to sit in each
    for (const [x, z, yaw] of WEST_BENCHES) this.bench(x, z, yaw);
    this.put('hammock', -259, 13.5, 0.7, { solid: 'mesh', tint: 0x2f9c8a, far: 220 }, 2.6);
    this.seats.push({ x: -259, y: w.terrainAt(-259, 13.5) + 0.66, z: 13.5, yaw: 0.7 + Math.PI / 2, text: '躺到吊床上', lie: true });
    for (const [x, z] of [[-354, 27.5], [-326.4, 48.1]] as const) this.put('flowerPlanter', x, z, this.rnd() * 6, { solid: 'low' }, 0.8);
  }

  // ------------------------------------------------------------------ the giant banyan
  private banyan(): void {
    const w = this.world, { x, z } = GIANT, y = w.terrainAt(x, z);
    this.put('banyan', x, z, 0, { solid: 'mesh', far: 900 }, 0);
    this.put('banyanTrim', x, z, 0, { far: 160 }, 0);
    for (let a = 0; a < 12; a++) w.keepClear(x + Math.cos(a / 6 * Math.PI) * 6, z + Math.sin(a / 6 * Math.PI) * 6, 3.4);
    for (const [a, r, h] of GIANT.swings) this.spots.swings.push({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, yaw: -a, limb: y + h });
    for (const [a, r, h] of GIANT.lamps) this.lamps.push({ x: x + Math.cos(a) * r, y: y + h, z: z + Math.sin(a) * r, r: 5, color: WARM });
    this.sign(-275.2, 74.6, '许愿大榕树', '荡秋千 · 系红丝带');
  }

  // ------------------------------------------------------------------ the bamboo maze
  private maze(): void {
    const w = this.world, y = w.terrainAt(MAZE_AT.x, MAZE_AT.z), posts = new Map<string, [number, number]>();
    for (const [i, s] of MAZE_PLAN.walls.entries()) {
      const c = s.along ? CELL / 2 : 0, d = s.along ? 0 : CELL / 2, t = THICK / 2;
      this.put(i % 2 ? 'mazeWallA' : 'mazeWallB', s.x, s.z, (s.along ? 0 : Math.PI / 2) + (this.rnd() < 0.5 ? Math.PI : 0), { y, far: 200 }, 0);
      w.addBlock({ minX: s.x - c - t, maxX: s.x + c + t, minZ: s.z - d - t, maxZ: s.z + d + t, y0: y - 1, y1: y + WALL });
      for (const e of [-1, 1]) posts.set(`${Math.round((s.x + c * e) * 10)},${Math.round((s.z + d * e) * 10)}`, [s.x + c * e, s.z + d * e]);
    }
    for (const [x, z] of posts.values()) this.put('mazePost', x, z, this.rnd() * 6, { y, far: 200 }, 0);
    for (const [g, yaw, name] of [[MAZE_IN, 0, '竹林迷宫'], [MAZE_OUT, Math.PI / 2, '出口']] as const) {
      const sx = Math.sin(yaw), cz = Math.cos(yaw), x = g.x + sx * 0.75, z = g.z + cz * 0.75;
      this.put('mazeArch', x, z, yaw, { y, far: 260 }, 2.2);
      for (const a of [-1.31, 1.31]) for (const b of [-0.32, 0.32]) w.addCollider(x + cz * a + sx * b, z - sx * a + cz * b, 0.09);
      this.names.push({ x: x + sx * 0.4, z: z + cz * 0.4, yaw, text: name, sub: '', y: y + 2.86, w: 1.5, h: 0.34 });
      for (const a of [-0.82, 0.82]) this.lamps.push({ x: x + cz * a + sx * 0.36, y: y + 2.2, z: z - sx * a + cz * 0.36, r: 4, color: [1, 0.38, 0.2] });
    }
    // the court with the gong; benches to rest on, lamps in its corners and in the dead ends that hide nothing
    const { x, z } = MAZE_AT;
    this.put('gongStand', x - 2, z, Math.PI / 2, { y, solid: 'mesh', far: 160 }, 0);
    for (const s of [-1, 1]) this.bench(x + 1.4, z + s * 3.1, s > 0 ? Math.PI : 0);
    for (const a of [-1, 1]) for (const b of [-1, 1]) this.lamp(x + a * 3.35, z + b * 3.35, Math.atan2(-a, -b), 5);
    for (const e of MAZE_PLAN.ends) if (!PANDAS.includes(e)) this.lamp(e.x - Math.sin(e.yaw) * 0.85, e.z - Math.cos(e.yaw) * 0.85, e.yaw, 4.5);
    // (the pandas themselves belong to game/play/PandaTea.ts)
    for (const e of PANDAS) this.put('pandaBlock', e.x - Math.sin(e.yaw) * 0.45, e.z - Math.cos(e.yaw) * 0.45, e.yaw, { y, solid: 'mesh', far: 90 }, 0);
    this.sign(-241.2, 96.6, '竹林迷宫', '找到铜锣，敲响它');
  }

  // ------------------------------------------------------------------ the plunge pool on the mountain
  private springs(): void {
    const w = this.world, brook = w.terrainAt(BROOK[0][0], BROOK[0][1]) + 0.3;
    for (const [s, y, scale] of [[SPRING, SPRING.basin.level, 1], [BROOK_SPRING, brook, BROOK_SPRING.scale]] as const) {
      this.put('springRocks', s.x, s.z, s.yaw, { y, scale, solid: 'mesh', far: 260 }, 0);
      // ferns in the wet joints and over the capstone: [across, forward, height, size, turn]
      const c = Math.cos(s.yaw), q = Math.sin(s.yaw);
      ([[-1.0, 0.45, 0.35, 0.75, 0.4], [1.05, 0.55, 0.3, 0.8, -0.5], [-0.75, -0.1, 2.25, 0.9, 0.2], [0.85, -0.2, 2.2, 0.8, -0.3], [-2.5, 0.5, 0.2, 1.1, 0.7], [2.6, 0.6, 0.2, 1.05, -0.8], [0.1, -1.1, 2.3, 1.0, 3]] as const)
        .forEach(([a, f, h, z, t], i) => this.put(['fernA', 'fernB', 'fernC', 'fernD'][i % 4], s.x + (c * a + q * f) * scale, s.z + (-q * a + c * f) * scale, s.yaw + t, { y: y + h * scale, scale: z * scale, pitch: h > 1 ? 0.35 : 0.15, far: 110 }, 0));
    }
  }

  private pool(): void {
    const w = this.world, rnd = () => this.rnd(), solid = { solid: 'mesh', far: 320 } as const;
    this.put('poolTree', ROPE.x, ROPE.z, ROPE.yaw, { y: ROPE.y, ...solid }, 0.8);
    this.put('poolDeck', ROPE.x, ROPE.z, ROPE.yaw, { y: ROPE.y, ...solid }, 1);
    for (const [x, z, r] of [[-1.1, 1.8, 3.6], [-3.2, 6.4, 2.8], [-5.6, 0.6, 1.6]]) { const q = byTree(x, z); w.keepClear(q.x, q.z, r); }
    for (const [x, y, z] of BATH.bench) this.seats.push({ ...byTree(x, z), y: ROPE.y + y, yaw: ROPE.yaw, text: '坐下看瀑布' });
    for (const [x, y, z] of BATH.brim) this.seats.push({ ...byTree(x, z), y: ROPE.y + y, yaw: ROPE.yaw, text: '坐到水边，把脚伸进水里' });
    { const [x, y, z] = BATH.mat; this.seats.push({ ...byTree(x, z), y: ROPE.y + y, yaw: ROPE.yaw, text: '躺到浴巾上', lie: true }); }
    for (const [x, y, z, r, floor, halo] of BATH.lamps) this.lamps.push({ ...byTree(x, z), y: ROPE.y + y, r, color: WARM, halo, floor: ROPE.y + floor });
    { const [x, y, z] = BATH.name; this.route.trail.side.carving.add({ text: '听瀑台', ...byTree(x, z), y: ROPE.y + y, yaw: ROPE.yaw }); }
    this.put('jumpRock', ROCK.x, ROCK.z, ROCK.yaw, { y: ROCK.y, ...solid }, 1.6);
    // creepers and ferns on the cliff: from the middle of the pool outwards until there is rock at that height
    const wall = (a: number, y: number): number => { for (let d = 6; d < 34; d += 0.2) if (w.terrainAt(POOL.x + Math.sin(a) * d, POOL.z + Math.cos(a) * d) > y) return d; return 0; };
    for (let k = 0; k < 130; k++) {
      const a = Math.PI + (rnd() - 0.48) * 3.8, big = rnd() < 0.55, y = POOL_LEVEL + (big ? 6.5 + rnd() * 13 : 3 + rnd() * 11), top = wall(a, y), L = big ? 4.6 : 2.8;
      const x = POOL.x + Math.sin(a) * top, z = POOL.z + Math.cos(a) * top, foot = wall(a, y - L);
      if (!top || !foot || top - foot > L * 0.75 || poolRoom(x, z) < 0.6) continue;
      // the way the rock faces
      const e = 0.8, gx = w.terrainAt(x - e, z) - w.terrainAt(x + e, z), gz = w.terrainAt(x, z - e) - w.terrainAt(x, z + e), yaw = Math.atan2(gx, gz);
      if (Math.hypot(gx, gz) < 1.8) continue;
      if (k % 3) this.put(big ? 'creeperA' : 'creeperB', x + Math.sin(yaw) * 0.1, z + Math.cos(yaw) * 0.1, yaw, { y: y + 0.3, pitch: -Math.atan2(top - foot, L), scale: 0.85 + rnd() * 0.4, far: 240 }, 0);
      else for (let q = 0; q < 3; q++) {
        const b = a + (rnd() - 0.5) * 0.14, h = y + (rnd() - 0.5) * 2.4, d = wall(b, h);
        if (d) this.put(['fernA', 'fernB', 'fernC', 'fernD'][q], POOL.x + Math.sin(b) * d, POOL.z + Math.cos(b) * d, yaw, { y: h - 0.05, pitch: 0.55, scale: 1 + rnd() * 0.7, far: 120 }, 0);
      }
    }
  }

  // ------------------------------------------------------------------ the raft trip down the river
  private river(): void {
    const w = this.world, R = w.river, solid = { solid: 'mesh', far: 320 } as const;
    for (const [asset, D, A, text] of [['raftLanding', DOCK, DOCK_AT, '听竹渡'], ['raftStage', STAGE, STAGE_AT, '潮音渡']] as const) {
      const p = R.beside(D.s, D.off), yaw = p.yaw + Math.PI / 2, c = Math.cos(yaw), s = Math.sin(yaw), on = (x: number, z: number) => ({ x: p.x + c * x + s * z, z: p.z - s * x + c * z });
      this.put(asset, p.x, p.z, yaw, { y: p.y, ...solid }, 0);
      for (const x of [-D.x + 1, 0, D.x - 1]) for (const z of [-2.4, 0]) { const q = on(x, z); w.keepClear(q.x, q.z, 1.9); }
      for (const [x, z] of A.bench) this.seats.push({ ...on(x, z), y: p.y + A.sit, yaw: D === DOCK ? yaw : yaw - Math.PI / 2, text: '坐下看水' });
      for (const [x, y, z, r, halo] of A.lamps) this.lamps.push({ ...on(x, z), y: p.y + y, r, color: WARM, halo, floor: p.y + D.top });
      const [x, y, z] = A.name;
      this.riverNames.add({ text, ...on(x, z), y: p.y + y, yaw });
      if (D === STAGE) this.riverNames.add({ text, ...on(x, z - 0.05), y: p.y + y, yaw: yaw + Math.PI });          // (read from the shore as well)
    }
    ROCKS.forEach(([s, off, r], i) => {
      const p = R.beside(s, off), kind = r > 1.15 ? ['rockM1', 'rockM3', 'rockM4'][i % 3] : ['rockM2', 'rockM4', 'rockM1', 'rockM3'][i % 4];
      this.put(kind, p.x, p.z, i * 2.4, { y: p.y - 0.18, scale: r / 1.15, solid: 'mesh', far: 260 }, r + 0.4);
    });
    for (const [s, side] of BELLS) {
      const half = R.at(s).half, p = R.beside(s, side * bellFoot(half));
      this.put('bellPole', p.x, p.z, p.yaw + side * Math.PI / 2, { y: p.y, solid: 'post', far: 180 }, 1.2);
    }
    { const p = R.beside(TRUNK.s, 0); this.put('riverTrunk', p.x, p.z, p.yaw + Math.PI, { y: p.y, ...solid }, 0); for (const o of [-6, -4.6, 4.6, 6]) { const q = R.beside(TRUNK.s, o); w.keepClear(q.x, q.z, 1.8); } }
  }

  // ------------------------------------------------------------------ the archery range
  private range(): void {
    const w = this.world, at = (ahead: number, right: number) => [STAND.x + ahead, STAND.z + right] as const, y = w.terrainAt(STAND.x, STAND.z), back = -Math.PI / 2;
    this.put('archeryShed', SHED.x, SHED.z, SHED.yaw, { y, solid: 'mesh', far: 260 }, 3.4);
    w.platforms.push({ minX: SHED.x - 1.46, maxX: SHED.x + 1.46, minZ: SHED.z - 2.66, maxZ: SHED.z + 2.66, y: y + FLOOR }, { minX: SHED.x + 1.46, maxX: SHED.x + 2.86, minZ: SHED.z - 1.9, maxZ: SHED.z + 1.9, y: y + PAVE });
    w.keepClear(STAND.x - 0.1, STAND.z - 1, 1.2); w.keepClear(STAND.x - 0.1, STAND.z + 1, 1.2);
    this.route.trail.side.carving.add({ text: '百步穿杨', x: SHED.x + 1.354, y: y + 2.3, z: SHED.z, yaw: SHED.yaw });
    for (const x of [-1.93, -1.45]) this.seats.push({ x: SHED.x - 0.68, y: y + FLOOR + 0.45, z: SHED.z - x, yaw: SHED.yaw, text: '坐下看射箭' });
    this.lamps.push({ x: SHED.x + 0.1, y: y + 2.22, z: SHED.z, r: 4.2, color: WARM, halo: 0.5, floor: y + FLOOR });
    for (const b of BUTTS) this.put('strawButt', ...at(b.ahead, b.right), back, { solid: 'mesh', far: 220 }, 1);
    this.put('slideRail', ...at(RAIL.ahead, RAIL.right), back, { solid: 'mesh', far: 220 }, 0);
    this.put('gourdFrame', ...at(GOURDS.ahead, GOURDS.right), back, { solid: 'mesh', far: 220 }, 0);
    this.put('strawBank', ...at(BANK.ahead, BANK.right), back, { solid: 'mesh', far: 300 }, 0);
    for (let r = -6; r <= 8.4; r += 1.8) w.keepClear(...at(BANK.ahead, r), 1.7);
    this.lamp(SHED.x + 1.2, SHED.z - 3.2, 0.8, 6); this.lamp(SHED.x + 1.2, SHED.z + 3.2, Math.PI - 0.8, 6);
    this.sign(-229.5, -203.6, '林间射箭场', '在棚子前按提示拿弓');
  }

  // ------------------------------------------------------------------ the lake in the forest
  private lake(): void {
    const w = this.world, D = JETTY.deck, pad = JETTY.pad;
    this.put('lakeJetty', JETTY.x, JETTY.shore, 0, { y: LAKE_LEVEL, solid: 'mesh', far: 320 }, 2);
    w.platforms.push({ minX: JETTY.x - JETTY.half, maxX: JETTY.x + JETTY.half, minZ: JETTY.end, maxZ: JETTY.shore + 0.4, y: D }, { ...pad, y: D });
    this.lamps.push({ x: JETTY.x - 2.2, y: LAKE_LEVEL + 2.38, z: JETTY.shore - 10.5, r: 3.4, color: WARM, floor: D }, { x: JETTY.x + 2.2, y: LAKE_LEVEL + 2.38, z: JETTY.shore - 7.12, r: 3.4, color: WARM, floor: D });
    // feet in the water, the fall straight ahead
    this.seats.push({ x: pad.minX + 0.12, y: D, z: -79.4, yaw: -Math.PI / 2, text: '坐在栈台边' }, { x: -188.2, y: D, z: pad.minZ + 0.12, yaw: Math.PI, text: '坐在栈台边' });
    const carving = this.route.trail.side.carving, [ax, ay, az] = SLIDE[0], along = Math.atan2(SLIDE_WAY.x, SLIDE_WAY.z);
    carving.add({ text: '映月渡', x: JETTY.x, y: LAKE_LEVEL + 2.99, z: JETTY.shore - 0.41, yaw: 0 });
    carving.add({ text: '飞花滑道', x: ax - SLIDE_WAY.x * 2.707, y: ay + 2.26, z: az - SLIDE_WAY.z * 2.707, yaw: along + Math.PI });
    this.put('brookBridge', -212.8, -99, 0, { y: 31.22, solid: 'mesh', far: 260 }, 2.6);
    this.put('waterSlide', SLIDE[0][0], SLIDE[0][2], 0, { y: SLIDE[0][1], solid: 'mesh', far: 420 }, 0);
    for (const [x, z, yaw] of LAKE_BENCHES) this.bench(x, z, yaw);
    this.lamp(-186.4, -65.6, Math.PI); this.lamp(-214.6, -112, 1.2);
    this.sign(-193.2, -69.2, '林中湖', '竹筏 · 水滑道 · 荷花灯');
  }

  // ------------------------------------------------------------------ the fishing hamlet at the old pier
  private pier(): void {
    const w = this.world;
    this.put('crateStack', 248.9, 287.2, 0.3, { solid: 'tall' }, 1.2);
    this.put('potSet', 240.8, 284.6, 0.4, { solid: 'low' }, 0.9);
    this.bench(254.9, 280.4, 0.25);
    this.put('grill', 231.5, 281, 0.15, { solid: 'tall', far: 260 }, 2);
    this.spots.stalls.push({ x: 231.5, z: 281, yaw: 0.15, kind: 'grill' }, { x: 243, z: 282, yaw: 0, kind: 'fish' });
    this.put('well', 265.5, 271.5, 0.3, { solid: 'tall', far: 300 }, 2.2);
    this.spots.wells.push({ x: 265.5, z: 271.5, yaw: 0.3 });
    this.festoon(240, 277.6, 0.12);
    this.lamp(248.4, 294.2, 0.9);
    this.lamp(255.6, 294.2, -0.9);
    this.lamp(246, 271, 0.5);
    this.lamp(270.5, 284, -1.2);
  }

  // ------------------------------------------------------------------ the surf beach
  private surf(): void {
    this.world.keepClear(541, 74, 3.4);          // the board rack of src/game/surf
    this.festoon(518.5, 79.6, 0.05);
    this.festoon(518.5, 85.4, -0.05);
    this.spots.drums.push({ x: 513.6, z: 87.6, yaw: 1.3 });
    this.bench(519.5, 99.5, Math.PI / 2);
    this.swing(525.5, 88.2, Math.PI / 2);
    this.put('fireworkCrate', 536.5, 84, 1.1, { solid: 'low' }, 1.2);
    this.spots.fireworks.push({ x: 536.5, z: 84 });
    this.put('flowerPlanter', 508.8, 73.2, 0, { solid: 'low' }, 0.8);
    this.put('flowerPlanter', 507.2, 73.4, 0.5, { solid: 'low' }, 0.8);
    this.lamp(506.2, 65.9, 1.4);
    this.lamp(508, 97, 1.7);
    this.lamp(524, 73.6, 0);
  }

  // ------------------------------------------------------------------ the lagoon landing
  private lagoon(): void {
    this.bench(-322.5, 231.5, -1.25);
    this.picnic(-316.5, 226, 0.4);
    this.lamp(-327.5, 235.2, -1.6);
    this.put('crateStack', -337.2, 233.4, 1, { solid: 'tall' }, 1.1);
    this.put('basketSet', -329.4, 233.6, 2.2, { solid: 'low' }, 0.9);
  }

  // ------------------------------------------------------------------ up the mountain: the bell, the pool, the cliffs
  private heights(): void {
    const w = this.world, lm = w.meta.landmarks;
    // the bronze bell beside the half-way pavilion (Sites sets the pavilion on a terrace by the trail near here)
    {
      const S = this.route.plan.stations;
      let near = S[0];
      for (const s of S) if (Math.hypot(s.x + 99, s.z + 122) < Math.hypot(near.x + 99, near.z + 122)) near = s;
      const b = this.flat(near.x, near.z, 17, 2.7, (x, z) => { const off = this.offTrail(x, z); return off > 4.6 && off < 13 && Math.hypot(x + 99, z + 122) > 10.5 && w.terrainSteepAt(x, z) > 0.8; });
      const y = b.top + 0.18;                              // the floor stands clear of the grass; the steps reach down to it
      this.put('bellTower', b.x, b.z, 0, { y, far: 420 }, 4.2);
      this.spots.bells.push({ x: b.x, y, z: b.z, yaw: 0 });
      this.lamp(b.x + 0.3, b.z + 3.6, Math.PI);
    }
    // a rod on the bank of the mountain pool
    {
      const p = lm.pool;
      for (const a of [2.2, 2.9, 1.5, 3.6, 0.8, 4.3, 5, 5.7, 0.1]) {
        let d = 2;
        while (d < p.r + 6 && w.terrainAt(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d) < p.level - 0.05) d += 0.4;
        const x = p.x + Math.sin(a) * (d + 0.5), z = p.z + Math.cos(a) * (d + 0.5), g = w.terrainAt(x, z);
        if (d >= p.r + 6 || g - p.level > 0.9 || w.terrainSteepAt(x, z) < 0.86 || p.level - w.terrainAt(p.x + Math.sin(a) * (d - 3.5), p.z + Math.cos(a) * (d - 3.5)) < 0.4) continue;
        this.spots.fishing.push({ x, z, yaw: a + Math.PI, water: 'fresh' });
        w.keepClear(x, z, 1.6);
        break;
      }
    }
    // a swing on the edge of the windy cliffs, facing out to sea: the most level spot with a drop in front of it
    {
      const c = lm.cliffs, out = Math.atan2(c.x, c.z), ox = Math.sin(out), oz = Math.cos(out);
      let best: { x: number; z: number } | null = null, cost = Infinity;
      for (let x = c.x - 32; x <= c.x + 32; x += 2) for (let z = c.z - 32; z <= c.z + 32; z += 2) {
        const h = w.terrainAt(x, z);
        if (h < 20 || Math.hypot(x - c.x, z - c.z) < 8 || this.offPaths(x, z) < 4.5 || w.terrainSteepAt(x, z) < 0.92) continue;
        let lo = h, hi = h;
        for (let a = 0; a < 8; a++) { const g = w.terrainAt(x + Math.cos(a * Math.PI / 4) * 2.2, z + Math.sin(a * Math.PI / 4) * 2.2); lo = Math.min(lo, g); hi = Math.max(hi, g); }
        if (hi - lo > 0.5) continue;
        const drop = h - Math.min(w.terrainAt(x + ox * 12, z + oz * 12), w.terrainAt(x + ox * 20, z + oz * 20));
        const k = (hi - lo) * 2 - Math.min(drop, 18) * 0.25 + Math.hypot(x - c.x, z - c.z) * 0.03;
        if (k < cost) { cost = k; best = { x, z }; }
      }
      if (best) {
        this.swing(best.x, best.z, out);
        this.lamp(best.x - ox * 2.5 - oz * 3.4, best.z - oz * 2.5 + ox * 3.4, out + 1.2);
      }
    }
  }

  // ------------------------------------------------------------------ the watchtower: its lamps, its bell, and the long zip line to the east shore
  private watchtower(t: { x: number; y: number; z: number }): void {
    const w = this.world, deck = t.y + TOWER_DECK;
    this.lamps.push({ x: t.x, y: t.y + 2.55, z: t.z, r: 1.4, color: WARM, floor: t.y });
    this.lamps.push({ x: t.x, y: deck + 2, z: t.z - 1.2, r: 1.6, color: WARM, floor: deck });
    for (const y of [5, 7.45]) this.lamps.push({ x: t.x, y: t.y + y, z: t.z, r: 0.01, color: WARM, halo: 0.8 });
    this.lamps.push({ x: t.x, y: deck + 4.77, z: t.z, r: 0.01, color: WARM, halo: 1.8 });                 // the beacon on the roof
    this.route.trail.side.carving.add({ text: '瞭望塔', x: t.x - 4.466, y: t.y + 2.13, z: t.z - 1.95, yaw: -Math.PI / 2 });      // over the gate
    this.lamps.push({ x: t.x - 4.34, y: t.y + 1.92, z: t.z - 0.97, r: 1.6, color: WARM, floor: t.y });
    this.spots.deckBells.push({ x: t.x - 1.9, y: deck + 2.34, z: t.z, floor: deck });
    // 260 m of cable from under the roof, over the forest, down to the flat behind the east shore
    const a = 70 * Math.PI / 180, len = 262, ax = t.x + TOWER_TIE.x, ay = t.y + TOWER_TIE.y, az = t.z + TOWER_TIE.z;
    const bx = ax + Math.sin(a) * len, bz = az + Math.cos(a) * len, by = w.terrainAt(bx, bz) + 2.6;
    this.put('zipPost', bx, bz, a - Math.PI, { solid: 'post', far: 520 }, 3);
    this.spots.zips.push({ ax, ay, az, bx, by, bz, board: { x: t.x + 2.5, y: deck, z: t.z + 0.05 }, drag: 0.012 });
    for (let d = 4; d < len; d += 4) {                                                                    // trees under it only where they stay below the rider
      const k = d / len, x = ax + (bx - ax) * k, z = az + (bz - az) * k;
      if (ay + (by - ay) * k - len * 0.044 * k * (1 - k) - w.terrainAt(x, z) < 24) w.keepClear(x, z, 5.5);
    }
    this.lamp(bx - 2.4, bz + 1.8, 2.2);
    this.bench(bx - 1.5, bz - 4.2, 0.4);
  }

  // ------------------------------------------------------------------ sights worth the walk: windmill, tree house, wreck, gulls
  private sights(): void {
    const w = this.world, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    // ---- the windmill on the knoll west of the clearing, sails towards the paths
    {
      const f = 1.35, b = this.flat(-152, 85, 5, 4), x = b.x, z = b.z, yaw = 2.05, s = Math.sin(yaw), c = Math.cos(yaw);
      // `at`: a place in the model (scaled with it); `by`: metres from the middle of the mill
      const by = (lx: number, lz: number): [number, number] => [x + c * lx + s * lz, z - s * lx + c * lz];
      const at = (lx: number, lz: number) => by(lx * f, lz * f);
      const y = w.terrainAt(...at(0, 3.6)) - 0.05;
      this.put('windmill', x, z, yaw, { y, scale: f, solid: 'mesh', far: 1200 }, 10);
      { const [px, pz] = at(0, -5.4); w.addCollider(px, pz, 0.28); w.keepClear(px, pz, 3); }
      for (const lx of [-8, 0, 8]) for (const lz of [6, 12]) { const [px, pz] = by(lx, lz); w.keepClear(px, pz, 6.5); }      // room for the sails to turn
      for (const lz of [18, 24]) { const [px, pz] = by(0, lz); w.keepClear(px, pz, 5); }                                 // and a ride cut to the path, so that it is seen
      { const [px, pz] = at(1.25, 2.88); this.lamps.push({ x: px, y: y + 2.72 * f, z: pz, r: 6, color: WARM }); }
      this.spots.mills.push({ kind: 'wind', x, y, z, yaw, scale: f });
      // a place to sit and look at it, and the miller's things
      { const [px, pz] = by(6.5, 10.2); this.picnic(px, pz, yaw + 0.5); }
      { const [px, pz] = by(-6.8, 9.6); this.bench(px, pz, yaw + Math.PI - 0.5); }
      { const [px, pz] = by(4.1, 5.3); this.put('millCart', px, pz, yaw + 0.9, { solid: 'mesh' }, 1.7); }
      { const [px, pz] = by(-2.7, 4.7); this.put('flowerPlanter', px, pz, yaw, { solid: 'low' }, 0.7); }
      { const [px, pz] = by(3.2, 13); this.lamp(px, pz, yaw + Math.PI); }
      { const [px, pz] = by(1.5, 21); this.lamp(px, pz, yaw + 1.2); }
    }
    // ---- the tree house in the rain forest by the east path: up the ladder, over the rope walk, down the zip line
    {
      const hx = 335, hz = 36, lx = hx + 13, lz = hz;                       // the house and its look-out (both unturned)
      const y = w.terrainAt(hx, hz + 2.95) + 0.02, T = y + 6;
      this.put('treeHouse', hx, hz, 0, { y, solid: 'mesh', far: 520 }, 7.5);
      this.put('treeDeck', lx, lz, 0, { y, solid: 'mesh', far: 520 }, 6);
      w.keepClear(hx, hz + 9, 5);                                             // a glade in front of the ladder
      const up = this.route.addLadder(V(hx, y, hz + 2.95), V(hx, T, hz + 2.42), V(hx, T + 0.05, hz + 1.7));
      up.rungs = { first: 6.6 / 18.5, step: 6.6 / 18.5, last: 17 * 6.6 / 18.5, wide: 0.3, rail: 7 };      // (as in tools/blender/wood_treehouse.py)
      // the rope walk between them
      const sag = 0.38;
      w.addDeck(hx + 2.4, hz, T, lx - 1.6, lz, T, 0.5, (t) => -sag * 4 * t * (1 - t));
      this.spots.walks.push({ ax: hx + 2.4, ay: T, az: hz, bx: lx - 1.6, by: T, bz: lz, sag });
      this.spots.cups = { a: { x: hx + 2.2, y: T + 1.07, z: hz + 0.545 }, b: { x: lx - 1.4, y: T + 1.07, z: lz + 0.545 }, floor: T };
      for (let k = 0; k <= 4; k++) w.keepClear(hx + 2.4 + k * 2.25, hz, 4.5);
      this.route.trail.side.carving.add({ text: '秘密基地', x: hx + 0.7, y: T + 2.17, z: hz - 0.006, yaw: 0 });
      // the bench in the hut, the hammock, the lanterns
      for (const e of [-0.05, 0.95]) this.seats.push({ x: hx + e, y: T + 0.45, z: hz - 3.02, yaw: 0, text: '在树屋里坐下' });
      this.seats.push({ x: hx - 3.61, y: T + 0.64, z: hz + 0.6, yaw: -0.64, text: '躺到吊床上', lie: true });
      this.lamps.push({ x: hx + 0.5, y: T + 2.2, z: hz - 1.95, r: 1.4, color: WARM, halo: 0.7, floor: T });
      this.lamps.push({ x: hx + 0.72, y: T + 1.56, z: hz - 0.5, r: 1.2, color: WARM, halo: 0.5, floor: T });
      this.lamps.push({ x: lx + 1.45, y: T + 2.12, z: lz + 0.52, r: 1.2, color: WARM, halo: 0.5, floor: T });
      // the zip line: from the mast on the look-out east over the path to a post in the next glade
      const ax = lx + 1.45, len = 64, ex = ax + len, ez = lz, eg = w.terrainAt(ex, ez);
      this.put('zipPost', ex, ez, -Math.PI / 2, { y: eg, solid: 'post', far: 520 }, 2.6);
      this.spots.zips.push({ ax, ay: y + 8.4, az: lz, bx: ex, by: eg + 2.6, bz: ez, board: { x: lx + 0.95, y: T, z: lz } });
      for (let k = 1; k < 16; k++) w.keepClear(ax + len * k / 16, lz, 5);
      this.lamp(hx + 1.9, hz + 4.6, -2.4);
      this.lamp(ex - 2.2, ez + 2.6, 2.4);
      this.bench(ex - 4.5, ez - 2.8, 0.5);
    }
    // ---- the wreck on the north cove: bow up on the sand, stern in the surf
    {
      const x = -292, z = -379, yaw = 0.5, s = Math.sin(yaw), c = Math.cos(yaw);
      this.put('shipwreck', x, z, yaw, { y: -0.5, solid: 'mesh', far: 700 }, 0);
      w.keepClear(x + s * 5, z + c * 5, 5);
      this.spots.wrecks.push({ x: x + s * 2.5 + c * 2.4, z: z + c * 2.5 - s * 2.4 });
      // (the castaway's camp in front of it is laid out in Beaches.ts)
      this.spots.fishing.push({ x: -304.5, z: -377.6, yaw: Math.PI, water: 'sea' });
    }
    // ---- the covered bridge where the east path crosses the river, and the water mill upstream of it
    {
      const L = 25.2, ax = 91.8, az = 19.2, yaw = Math.atan2(19.2 - 4.4, 112.2 - 91.8), ux = Math.cos(yaw), uz = -Math.sin(yaw), y = 28.0;
      const rise = (t: number) => t + 0.8 * 4 * t * (1 - t);                    // `deck` in tools/blender/scenery_sights.py
      const at = (d: number, off = 0): [number, number] => [ax + ux * d - uz * off, az + uz * d + ux * off];
      this.put('riverBridge', ax, az, yaw, { y, solid: 'mesh', far: 620 }, 0);
      for (let d = 0; d <= L; d += 2.1) w.keepClear(...at(d), 4.6);
      for (const d of [0.35, L - 0.35]) for (const sd of [-1, 1]) {
        const [px, pz] = at(d, sd * 1.5);
        this.lamps.push({ x: px, y: y + rise(d / L) + 0.93, z: pz, r: 2.6, color: WARM });
      }
      // seats under the roof, facing the other side
      for (const e of [-2.0, 0, 2.0]) for (const sd of [-1, 1]) {
        const [px, pz] = at(L / 2 + e, sd * 0.92);
        this.seats.push({ x: px, y: y + rise(0.5) + 0.47, z: pz, yaw: sd > 0 ? yaw + Math.PI : yaw, text: '在廊桥的长凳上坐下' });
      }
    }
    {
      // the wheel hangs in the river where it runs straight, its axle square to the stream
      const gx = 90.8, gz = 9.75, level = 26.5, yaw = -0.336, s = Math.sin(yaw), c = Math.cos(yaw);
      const x = gx - s * 2.75, z = gz - c * 2.75, y = level + 2.1 - 0.42 + 1.35;
      const at = (lx: number, lz: number): [number, number] => [x + c * lx + s * lz, z - s * lx + c * lz];
      this.put('waterMill', x, z, yaw, { y, solid: 'mesh', far: 620 }, 5.5);
      w.keepClear(gx, gz, 5);
      { const [px, pz] = at(0, -4.5); w.keepClear(px, pz, 4.5); }
      w.addCollider(gx, gz, 1.5);
      { const [px, pz] = at(-0.05, -2.03); this.lamps.push({ x: px, y: y + 1.82, z: pz, r: 4.5, color: WARM }); }
      this.spots.mills.push({ kind: 'water', x, y, z, yaw });
      { const [px, pz] = at(5.2, -4.6); this.bench(px, pz, yaw + 0.5); }
    }
    // ---- gulls over the beaches, the pier and the wreck
    this.spots.gulls.push({ x: -5, y: 17, z: 268, r: 40, n: 7 }, { x: 252, y: 15, z: 326, r: 30, n: 6 }, { x: -292, y: 13, z: -388, r: 26, n: 6 },
      { x: -425, y: 16, z: 275, r: 36, n: 5 }, { x: 548, y: 16, z: 84, r: 38, n: 5 });
  }

  /**
   * 三岔口, where the ways to the pool and to the east coast leave the trail: lamps on both sides of the boards that
   * carry the trail across, and one at the head of each side path.
   */
  private crossroads(): void {
    const w = this.world, f = this.route.plan.fork;
    for (const [k, sd] of [[-6, 1], [0, -1], [6, 1]] as const) this.stoneLamp(f + k, sd, 8) || this.stoneLamp(f + k, -sd, 8);
    for (const id of ['pool', 'east']) {                // and one at the beginning of each of the two paths
      const P = w.meta.paths.find((p) => p.id === id)?.pts;
      if (!P) continue;
      const first = P.findIndex((q) => Math.hypot(q[0] + 30, q[2] + 14) > 6.5), side = id === 'pool' ? 1 : -1;
      place: for (let k = first; k < first + 4 && k < P.length; k++) for (const sd of [side, -side]) {      // the first even spot, not out on the rock
        const [ax, , az] = P[k - 1], [bx, , bz] = P[k], l = Math.hypot(bx - ax, bz - az), x = bx + (bz - az) / l * 1.7 * sd, z = bz - (bx - ax) / l * 1.7 * sd;
        if (w.terrainSteepAt(x, z) < 0.84 || Math.abs(w.terrainAt(x, z) - w.terrainAt(bx, bz)) > 0.7) continue;
        this.lamp(x, z, Math.atan2(-(bz - az) * sd, (bx - ax) * sd), 8);
        break place;
      }
    }
  }

  // ------------------------------------------------------------------ lamp posts along the summit trail and the paths
  private trailLamps(lanterns: { x: number; z: number }[]): void {
    const w = this.world, S = this.route.plan.stations;
    const onPath = (x: number, z: number) => w.meta.paths.some((p) => p.pts.some((q, i) => {
      if (!i) return false;
      const [ax, , az] = p.pts[i - 1], dx = q[0] - ax, dz = q[2] - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(ax + dx * t - x, az + dz * t - z) < 1.5;
    }));
    const taken = (x: number, z: number, r: number) => lanterns.some((l) => Math.hypot(l.x - x, l.z - z) < r) || this.items.some((i) => Math.hypot(i.x - x, i.z - z) < (i.asset === 'lampPost' ? r : 1.6));
    // the way to the summit: one every 22 m or so on alternate sides, closer where steps, boards and bridges begin
    let last = -100, side = 1;
    for (let i = 14; i < S.length - 6; i++) {
      const s = S[i];
      if (!s.half || Math.abs(i - this.route.plan.fork) < 14 || Math.abs(i - this.route.plan.gate) < 5) continue;
      const edge = !S[i + 2].half || !S[i - 2].half;
      if (s.dist - last < (edge ? 9 : 22)) continue;
      for (const sd of [side, -side]) if (!taken(s.x - s.dz * 1.5 * sd, s.z + s.dx * 1.5 * sd, 7) && this.stoneLamp(i, sd)) { last = s.dist; side = -sd; break; }
    }
    // the other paths, more thinly
    for (const path of w.meta.paths) {
      if (path.id === 'main' || path.id === 'summit') continue;
      const P = path.pts.map((p) => [p[0], p[2]]);
      let walked = 0, next = 20, sd = 1;
      for (let i = 1; i < P.length; i++) {
        const ax = P[i - 1][0], az = P[i - 1][1], dx = P[i][0] - ax, dz = P[i][1] - az, len = Math.hypot(dx, dz) || 1;
        while (next < walked + len) {
          const t = (next - walked) / len, px = ax + dx * t, pz = az + dz * t;
          next += 44;
          for (const k of [sd, -sd]) {
            const x = px - dz / len * 2 * k, z = pz + dx / len * 2 * k, g = w.terrainAt(x, z);
            if (g < 0.9 || Math.abs(g - w.terrainAt(px, pz)) > 0.8 || w.terrainSteepAt(x, z) < 0.8 || taken(x, z, 12) || coastTaken(x, z) || onPath(x, z) || this.offTrail(x, z) < 12) continue;
            this.lamp(x, z, Math.atan2(px - x, pz - z));
            sd = -k;
            break;
          }
        }
        walked += len;
      }
    }
  }

  /** The top of the island: see Summit.ts. */
  private summit(): void {
    const p = this.peak;
    this.seats.push(...p.seats);
    this.lamps.push(...p.lamps);
    this.spots.lookout = p.lookout; this.spots.peak = p.spot;
  }

  /** The lighthouse that Sites has set on the spit: its lamp, its horn and the lights on the stair. */
  private lighthouse(t: LighthouseSpot): void {
    const at = (deg: number, r: number): [number, number] => { const a = t.yaw + deg * Math.PI / 180; return [t.x + Math.sin(a) * r, t.z + Math.cos(a) * r]; };
    this.spots.lighthouse = t;
    { const [x, z] = at(0, 3.15); this.lamps.push({ x, y: t.y + 4.0, z, r: 3.2, color: WARM, floor: t.y + 1.0 }); }
    this.lamps.push({ x: t.x, y: t.y + 3.1, z: t.z, r: 2.6, color: WARM, halo: 0, floor: t.y + LIGHTHOUSE.floor });
    this.lamps.push({ x: t.x, y: t.y + LIGHTHOUSE.lens, z: t.z, r: 3.1, color: WARM, halo: 0, floor: t.y + LIGHTHOUSE.gallery });
    for (const [deg, y] of LIGHTHOUSE.stairLamps) { const [x, z] = at(deg, 2.05); this.lamps.push({ x, y: t.y + y, z, r: 0.01, color: WARM, halo: 0.7 }); }
  }

  build(assets: GameAssets, dressing: Dressing): void {
    const w = this.world, NAMES = { fruit: '鲜果铺', drinks: '椰风冰饮', fish: '海味鲜', grill: '' };
    for (const s of this.spots.stalls) if (NAMES[s.kind]) dressing.label(NAMES[s.kind], s.x + Math.sin(s.yaw) * 0.69, w.terrainAt(s.x, s.z) + 2.52, s.z + Math.cos(s.yaw) * 0.69, s.yaw, 1.5, 0.36, { color: '#f6e7c1' });
    for (const n of this.names) dressing.label(n.text, n.x + Math.sin(n.yaw) * 0.06, n.y ?? w.terrainAt(n.x, n.z) + 1.4, n.z + Math.cos(n.yaw) * 0.06, n.yaw, n.w ?? 1.4, n.h ?? 0.95, n.y ? { color: '#f0d9a0' } : { color: '#3a2a1c', sub: n.sub });
    for (const b of this.spots.bells) dressing.label('听涛钟', b.x + Math.sin(b.yaw) * 1.02, b.y + 3.02, b.z + Math.cos(b.yaw) * 1.02, b.yaw, 0.82, 0.3, { color: '#e9c46a' });
    for (const i of this.items) dressing.place(i.asset, i.x, i.z, i.yaw, i.o);
    { const p = this.world.river.at(150); for (const m of this.riverNames.meshes(assets)) dressing.adopt(m, new THREE.Vector3(p.x, p.y, p.z), 150, 120); }
  }

  /** Benches and picnic tables: the E prompt to sit down. */
  offer(player: Player): Offer | null {
    const p = player.pos;
    let best: Seat | null = null, near = 1.15;
    for (const s of this.seats) {
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d < near + (s.lie ? 0.45 : 0) && Math.abs(s.y - p.y) < 1.5 && !this.taken(s.x, s.z)) { best = s; near = d; }
    }
    const s = best;
    return s && { text: s.text, act: () => (s.lie ? player.startPose('lie', { x: s.x, z: s.z, y: s.y, yaw: s.yaw }) : player.sitOn(s.x, s.z, s.y, s.yaw)) };
  }
}
