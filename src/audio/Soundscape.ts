import type * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import type { World } from '../world/World';
import { BROOK, FALL, LAKE_LEVEL, lakeEdge } from '../world/Lake';
import { FALLS, out } from '../world/seafall/ground';
import { springBrook } from '../world/springs/ground';
import { AudioEngine, LoopVoice } from './AudioEngine';
import { Ground, P_BUSH, P_FERN, P_GRASS, P_TWIG, type GroundProbe, type Surface } from './Ground';
import { SHOTS, type LoopName, type ShotName } from './sounds.gen';

export type { Surface };

/** What the soundscape needs to know about the game each frame. */
export interface AudioFrame {
  /** player feet position */
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  /** 'ground' | 'air' | 'swim' | 'wall' (rock climbing) | 'tree' (trunk climbing) | 'pose' (sitting, lying) */
  state: string;
  /** horizontal speed, m/s */
  speed: number;
  /** metres below the surface while swimming */
  dive: number;
  /** where the character's walk cycle is (or its climb cycle while climbing), 0..1: a foot or hand lands at 0 and at 0.5 */
  stridePhase?: number;
  camera: THREE.Camera;
  /** hours 0..24 */
  hour: number;
  /** game time in seconds (same clock as the waves) */
  time: number;
  /** 1 when the camera is under water */
  underwater: number;
  /** losing footing on a slope too steep to stand on */
  sliding?: boolean;
  /** 0 outside, 1 well inside the cave */
  deep?: number;
  /** the jetpack's thrust, 0 (off) to 1 */
  jet?: number;
  /** the weather (world/Weather.ts): rain and storm 0..1, how wet the island is, wind and swell with 1 for an ordinary day */
  air?: { rain: number; storm: number; wet: number; wind: number; swell: number };
  /** 0 under the open sky, 1 with a roof overhead */
  cover?: number;
  /** hanging under the open glider */
  glide?: boolean;
}

export interface EmitterOpts {
  /** distance at which the sound is at full volume */
  ref?: number;
  /** distance at which it has faded out completely */
  max?: number;
  /** 0..1 */
  volume?: number;
  /** how fast it falls off past ref (1 = natural, lower = carries further) */
  rolloff?: number;
  /** dull the sound with distance */
  muffle?: boolean;
  /** inside the mountain: only heard in the cave (other sounds are only heard outside it) */
  deep?: boolean;
}

/** A looping sound fixed to a place in the world (waterfall, campfire, …). */
export class Emitter {
  active = true;
  readonly voice: LoopVoice;
  ref: number; max: number; volume: number; rolloff: number; muffle: boolean; deep: boolean;
  constructor(engine: AudioEngine, loop: LoopName, public x: number, public y: number, public z: number, o: EmitterOpts, trim: number) {
    this.ref = o.ref ?? 3; this.max = o.max ?? 40; this.volume = o.volume ?? 1; this.rolloff = o.rolloff ?? 1; this.muffle = o.muffle ?? false; this.deep = o.deep ?? false;
    this.voice = new LoopVoice(engine, loop, trim, 0.35, 'ambience', this.muffle);
  }
  setPosition(x: number, y: number, z: number): void { this.x = x; this.y = y; this.z = z; }
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const sstep = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** static mix level of each layer, tuned against each other */
const TRIM: Record<LoopName, number> = {
  shore: 0.4, lap: 0.28, surf: 0.34, wind_trees: 0.34, wind_high: 0.2, jungle: 0.5, birds: 0.52, crickets: 0.34, frogs: 0.3,
  waterfall: 1.0, river: 0.62, underwater: 0.7, fire: 0.7, cave: 0.8, swim: 0.55, jet: 0.62,
  car_idle: 1, car_run: 1, boat_idle: 1, boat_run: 1, heli: 1,
  rain: 0.5, rain_leaves: 0.55, rain_roof: 0.42, drips: 0.5,
  // levelled in src/game/vehicles/sound.ts
};

const STEP: Record<Surface, ShotName> = {
  sand: 'step_sand', grass: 'step_grass', leaves: 'step_leaves', dirt: 'step_dirt', mud: 'step_mud', gravel: 'step_gravel', pebble: 'step_pebble',
  rock: 'step_rock', wood: 'step_wood', water: 'step_water',
};
const STEP_GAIN: Record<Surface, number> = { sand: 0.5, grass: 0.62, leaves: 0.5, dirt: 0.6, mud: 0.62, gravel: 0.52, pebble: 0.46, rock: 0.42, wood: 0.62, water: 0.55 };
// pushing through plants: sample, level, shortest gap between two of the same kind (s), size the level is tuned for (m)
const BRUSH: Record<number, [ShotName, number, number, number]> = {
  [P_GRASS]: ['brush_grass', 0.3, 0.25, 0.3], [P_FERN]: ['brush_fern', 0.38, 0.45, 0.5], [P_BUSH]: ['brush_bush', 0.46, 0.6, 1.2],
};

const SHORE_N = 256;

/**
 * Turns the state of the world into a mix: where the sea is and how rough, how much jungle is around,
 * the time of day, the waterfall and river, and the player's own footsteps and splashes.
 */
export class Soundscape {
  private readonly bed: Record<'shore' | 'lap' | 'surf' | 'wind_trees' | 'wind_high' | 'jungle' | 'birds' | 'crickets' | 'frogs' | 'underwater' | 'rain' | 'rain_leaves' | 'rain_roof' | 'drips', LoopVoice>;
  private readonly swim: LoopVoice;
  /** the jetpack's flame, and the air rushing past under a glider or in a long fall */
  private readonly jet: LoopVoice; private readonly rush: LoopVoice;
  private readonly emitters: Emitter[] = [];
  private readonly river: Emitter;
  private readonly riverPts: number[][];
  // nearest shoreline cell for every cell of a coarse grid
  private readonly shoreIdx = new Int32Array(SHORE_N * SHORE_N).fill(-1);
  private readonly aux: Uint8ClampedArray; private readonly splat: Uint8ClampedArray; private readonly mapSize: number;
  readonly ground: Ground;
  private readonly at: GroundProbe = { surface: 'grass', depth: 0, wet: 0, lawn: 0 };
  // smoothed environment readings
  private canopy = 0; private green = 0.5; private shorePan = 0;
  private envTimer = 0;
  // foley state
  private prevState = 'ground'; private prevVy = 0; private prevDive = 0; private airTime = 0;
  private stepPhase = 0; private lastStepIndex = 0; private lastStepAt = -1;
  // plants the body is in → metres walked inside each
  private readonly inPlants = new Map<number, number>(); private readonly touchList: number[] = [];
  private readonly brushAt = [-1, -1, -1]; private twigAt = -1; private slideTimer = 0; private scree = 0;
  /** surface of the latest footstep, for tests and debugging */
  lastSurface: Surface | '' = '';
  private gullTimer = rand(6, 16); private owlTimer = rand(20, 50);
  private started = false;
  /** latest mix, for tests and debugging */
  readonly debug: Record<string, number> = {};

  constructor(private engine: AudioEngine, private world: World, assets: GameAssets, plants?: Record<string, number[]>) {
    this.ground = new Ground(world, assets, plants);
    const v = (name: keyof Soundscape['bed'], tau: number) => new LoopVoice(engine, name, TRIM[name], tau);
    this.bed = {
      shore: v('shore', 1.2), lap: v('lap', 0.8), surf: v('surf', 1.4), wind_trees: v('wind_trees', 1.5), wind_high: new LoopVoice(engine, 'wind_high', TRIM.wind_high, 1.5, 'ambience', true),
      jungle: v('jungle', 2.0), birds: v('birds', 2.0), crickets: v('crickets', 2.5), frogs: v('frogs', 2.5), underwater: v('underwater', 0.15),
      rain: new LoopVoice(engine, 'rain', TRIM.rain, 1.0, 'ambience', true), rain_leaves: v('rain_leaves', 1.2), rain_roof: v('rain_roof', 0.7), drips: v('drips', 2.5),
    };
    this.swim = new LoopVoice(engine, 'swim', TRIM.swim, 0.25, 'sfx');
    this.jet = new LoopVoice(engine, 'jet', TRIM.jet, 0.14, 'sfx');
    this.rush = new LoopVoice(engine, 'wind_high', 0.5, 0.45, 'sfx', true);
    this.aux = assets.aux; this.splat = assets.splat; this.mapSize = assets.mapSize;
    this.buildShoreField();

    const lm = world.meta.landmarks;
    this.addEmitter('waterfall', lm.fall.x, lm.fall.bottom + 5, lm.fall.z, { ref: 11, max: 270, rolloff: 0.65, muffle: true });
    this.caveMouth = this.addEmitter('cave', lm.cave.x, lm.cave.y + 1, lm.cave.z, { ref: 4, max: 42, volume: 0.9 });
    this.addEmitter('waterfall', FALL.x + 1, LAKE_LEVEL + 3, FALL.z + 0.4, { ref: 5, max: 95, volume: 0.62, rolloff: 0.8, muffle: true });
    // 海崖瀑布: the last fall on the beach, and the first two up on the cliff
    const [low, high] = [FALLS[2], FALLS[0]], at = (u: number, w: number, y: number): [number, number, number] => { const [x, z] = out(u, w); return [x, y, z]; };
    this.addEmitter('waterfall', ...at(low.u + 2, low.w, 4.5), { ref: 6, max: 150, volume: 0.8, rolloff: 0.75, muffle: true });
    this.addEmitter('waterfall', ...at(high.u + 2, high.w, high.y - 7), { ref: 5, max: 90, volume: 0.45, rolloff: 0.85, muffle: true });
    this.riverPts = [...(world.meta.river ?? []), ...(world.meta.upper ?? []), ...BROOK.map(([x, z]) => [x, world.terrainAt(x, z) + 0.3, z]), ...springBrook().filter((_, i) => i % 4 === 0).map((q) => [...q])];
    this.river = this.addEmitter('river', 0, 0, 0, { ref: 3.5, max: 60, rolloff: 0.85 });
    this.river.active = this.riverPts.length > 0;
  }

  private caveMouth: Emitter;
  /** Add a looping sound at a place. Keep the handle to move it, switch it on/off or change its volume. */
  addEmitter(loop: LoopName, x: number, y: number, z: number, o: EmitterOpts = {}): Emitter {
    const e = new Emitter(this.engine, loop, x, y, z, o, TRIM[loop]);
    this.emitters.push(e);
    return e;
  }
  removeEmitter(e: Emitter): void {
    e.active = false; e.voice.gain = 0;
    setTimeout(() => { const i = this.emitters.indexOf(e); if (i >= 0) this.emitters.splice(i, 1); }, 4000);
  }

  // ------------------------------------------------------------------ world queries
  private buildShoreField(): void {
    const N = SHORE_N, w = this.world, cell = w.size / N, half = w.half;
    const land = new Uint8Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) land[j * N + i] = w.heightAt(-half + (i + 0.5) * cell, -half + (j + 0.5) * cell) > 0.2 ? 1 : 0;
    const idx = this.shoreIdx;
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
      const k = j * N + i;
      if (land[k] && !(land[k - 1] && land[k + 1] && land[k - N] && land[k + N])) idx[k] = k;
    }
    // two sweeps carrying the nearest shoreline cell
    const d2 = (k: number, s: number) => { const dx = (k % N) - (s % N), dy = ((k / N) | 0) - ((s / N) | 0); return dx * dx + dy * dy; };
    const relax = (k: number, n: number) => {
      const s = idx[n];
      if (s >= 0 && (idx[k] < 0 || d2(k, s) < d2(k, idx[k]))) idx[k] = s;
    };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i;
      if (i > 0) relax(k, k - 1);
      if (j > 0) { relax(k, k - N); if (i > 0) relax(k, k - N - 1); if (i < N - 1) relax(k, k - N + 1); }
    }
    for (let j = N - 1; j >= 0; j--) for (let i = N - 1; i >= 0; i--) {
      const k = j * N + i;
      if (i < N - 1) relax(k, k + 1);
      if (j < N - 1) { relax(k, k + N); if (i < N - 1) relax(k, k + N + 1); if (i > 0) relax(k, k + N - 1); }
    }
  }

  /** Nearest point of the coastline: [x, z, distance]. */
  private readonly shoreOut: [number, number, number] = [0, 0, 1e4];
  shoreAt(x: number, z: number): [number, number, number] {
    const N = SHORE_N, w = this.world, cell = w.size / N;
    const i = clamp(((x + w.half) / cell) | 0, 0, N - 1), j = clamp(((z + w.half) / cell) | 0, 0, N - 1);
    const s = this.shoreIdx[j * N + i], o = this.shoreOut;
    if (s < 0) { o[0] = x; o[1] = z; o[2] = 1e4; return o; }
    o[0] = -w.half + ((s % N) + 0.5) * cell; o[1] = -w.half + (((s / N) | 0) + 0.5) * cell;
    o[2] = Math.max(0, Math.hypot(x - o[0], z - o[1]) - cell * 0.5);
    return o;
  }

  private mapAt(data: Uint8ClampedArray, x: number, z: number, ch: number): number {
    const s = this.mapSize, w = this.world;
    const i = clamp(((x + w.half) / w.size * s) | 0, 0, s - 1), j = clamp(((z + w.half) / w.size * s) | 0, 0, s - 1);
    return data[(j * s + i) * 4 + ch] / 255;
  }

  /** What the feet are on at a point. feetY tells decks, rocks and shallow water apart from the terrain below. */
  surfaceAt(x: number, z: number, feetY: number, time: number): Surface {
    return this.ground.probe(x, z, feetY, time, this.at).surface;
  }

  /** Sample the surroundings a few times a second: canopy overhead and how green the ground is. */
  private sampleEnvironment(x: number, z: number): void {
    let canopy = 0, green = 0, n = 0;
    for (let a = 0; a < 9; a++) {
      const r = a === 0 ? 0 : a < 5 ? 14 : 30, th = a * 1.571 + (a < 5 ? 0 : 0.785);
      const px = x + Math.cos(th) * r, pz = z + Math.sin(th) * r;
      canopy += this.mapAt(this.aux, px, pz, 2);
      green += this.world.heightAt(px, pz) > 0.3 ? Math.max(0, 1 - this.mapAt(this.splat, px, pz, 0) - this.mapAt(this.splat, px, pz, 2)) : 0;
      n++;
    }
    this.canopyTarget = canopy / n; this.greenTarget = green / n;
    // the forest further off: a clearing still sits inside the jungle's sound
    let region = 0;
    for (let a = 0; a < 12; a++) {
      const r = a < 6 ? 55 : 100, th = a * 1.047 + (a < 6 ? 0 : 0.52);
      region += this.mapAt(this.aux, x + Math.cos(th) * r, z + Math.sin(th) * r, 2);
    }
    this.regionTarget = region / 12;
  }
  private canopyTarget = 0; private greenTarget = 0.5; private regionTarget = 0; private region = 0;

  private nearestRiver(x: number, y: number, z: number, out: Emitter): void {
    const pts = this.riverPts;
    let best = Infinity, bx = 0, by = 0, bz = 0;
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k], b = pts[k + 1];
      const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
      const len2 = abx * abx + aby * aby + abz * abz;
      if (len2 > 400) continue;            // the join between the two streams is not a river
      const t = clamp(((x - a[0]) * abx + (y - a[1]) * aby + (z - a[2]) * abz) / (len2 || 1), 0, 1);
      const px = a[0] + abx * t, py = a[1] + aby * t, pz = a[2] + abz * t;
      const d = (px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2;
      if (d < best) { best = d; bx = px; by = py; bz = pz; }
    }
    if (best < Infinity) out.setPosition(bx, by, bz);
  }

  // ------------------------------------------------------------------ per frame
  update(dt: number, f: AudioFrame): void {
    const engine = this.engine;
    if (!engine.ctx) return;
    if (!this.started) {
      this.started = true;
      // everything short is fetched up front (about 1 MB), so the first step on a new surface is not silent
      engine.preload((Object.keys(SHOTS) as ShotName[]).filter((n) => n !== 'thunder' && n !== 'rumble'));      // (thunder takes its time anyway)
      this.prevState = f.state;
    }
    const w = this.world, p = f.pos, lm = w.meta.landmarks;
    const cam = f.camera.position;
    // camera right vector on the ground plane, for panning
    const e = f.camera.matrixWorld.elements;
    let rx = e[0], rz = e[2];
    const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
    this.listener.px = p.x; this.listener.py = p.y; this.listener.pz = p.z;
    this.listener.cx = cam.x; this.listener.cz = cam.z; this.listener.rx = rx; this.listener.rz = rz;

    this.envTimer -= dt;
    if (this.envTimer <= 0) { this.envTimer = 0.2; this.sampleEnvironment(p.x, p.z); }
    const ke = 1 - Math.exp(-dt / 1.2);
    this.canopy += (this.canopyTarget - this.canopy) * ke;
    this.green += (this.greenTarget - this.green) * ke;
    const canopy = clamp(this.canopy * 1.25, 0, 1);
    this.region += (this.regionTarget - this.region) * ke;
    // how much forest can be heard: what is overhead, or a quieter version of what surrounds the spot
    const forest = Math.max(canopy, clamp(this.region * 1.25, 0, 1) * 0.7);

    // ---- time of day
    const h = f.hour;
    const day = sstep(5.0, 6.4, h) * (1 - sstep(18.3, 19.7, h));
    const night = 1 - sstep(4.6, 5.8, h) * (1 - sstep(18.6, 20.2, h));
    const dawn = Math.exp(-(((h - 6.7) / 1.1) ** 2));

    // ---- the sea
    const ground = w.heightAt(p.x, p.z);
    const inSea = ground < 0.2;
    const [sx, sz, sd] = this.shoreAt(p.x, p.z);
    // height counts double: from up a hillside the surf is far below and soon out of earshot
    const up = Math.max(0, p.y - 3);
    const d3 = Math.hypot(sd, up * 2);
    const expo = w.exposureAt(sx, sz);
    const rough = sstep(0.3, 0.72, expo);
    const occl = 1 - 0.45 * canopy;
    let near = 1 / (1 + (d3 / 28) ** 1.8), far = 1 / (1 + (d3 / 55) ** 1.7);
    // gone entirely well inland and on the mountain
    const fadeOut = (1 - sstep(220, 420, d3)) * (1 - sstep(25, 130, p.y));
    near *= fadeOut * occl; far *= fadeOut * occl;
    if (inSea) { near = Math.max(near, 0.45); far = Math.max(far, 0.5); }
    const edge = inSea ? 0.6 : (1 - sstep(0, 26, d3)) ** 1.4;
    this.bed.shore.gain = near * (1 - 0.6 * rough);
    this.bed.surf.gain = far * rough;
    this.bed.lap.gain = edge * (1 - 0.55 * rough);
    // the sea is heard from where it is; standing in it, it is all around
    const dx = sx - cam.x, dz = sz - cam.z, dl = Math.hypot(dx, dz) || 1;
    const side = (dx * rx + dz * rz) / dl;
    const panAmt = inSea ? 0 : sstep(4, 40, sd) * 0.7;
    this.shorePan += (side * panAmt - this.shorePan) * (1 - Math.exp(-dt / 0.5));
    this.bed.shore.pan = this.shorePan; this.bed.surf.pan = this.shorePan * 0.8; this.bed.lap.pan = this.shorePan;

    // ---- wind
    const gust = clamp(0.85 + 0.2 * Math.sin(f.time * 0.131) + 0.1 * Math.sin(f.time * 0.37 + 1.3), 0.55, 1.15);
    const gust2 = clamp(0.92 + 0.14 * Math.sin(f.time * 0.09 + 2.1) + 0.1 * Math.sin(f.time * 0.29), 0.7, 1.15);
    const zone = w.meta.zoneNames[w.zoneAt(p.x, p.z)] ?? '';
    const high = sstep(28, 165, p.y);
    this.bed.wind_trees.gain = (0.1 + 0.62 * Math.max(canopy, forest * 0.6)) * gust * (inSea ? 0.4 : 1) * (1 - 0.6 * high);
    this.bed.wind_high.gain = clamp(high * 0.95 + (zone === '风之崖' ? 0.3 : 0) + (inSea && sd > 60 ? 0.14 : 0) + 0.05 * rough * near, 0, 1) * gust2;
    // kept dull so it reads as moving air, not as surf; gusts open it up a little
    this.bed.wind_high.cutoff = 650 + 900 * clamp((gust2 - 0.7) / 0.45, 0, 1);

    // ---- life
    const alt = 1 - sstep(105, 185, p.y);
    const land = inSea ? 0.25 : 1;
    this.bed.jungle.gain = forest ** 0.85 * day * (1 + 0.3 * dawn) * alt * land;
    this.bed.birds.gain = (0.2 + 0.5 * Math.min(1, forest * 1.6)) * day * (1 + 0.45 * dawn) * alt * land * (1 - 0.45 * edge);
    this.bed.crickets.gain = night * (0.28 + 0.6 * this.green) * land * (1 - 0.5 * sstep(120, 195, p.y)) * (1 - 0.35 * edge);
    const poolD = Math.hypot(p.x - lm.pool.x, p.z - lm.pool.z) - lm.pool.r, lakeD = Math.max(0, lakeEdge(p.x, p.z));
    const riverD = Math.hypot(p.x - this.river.x, p.y - this.river.y, p.z - this.river.z);
    const fresh = Math.max(1 - sstep(5, 75, poolD), 1 - sstep(5, 70, lakeD), this.river.active ? 1 - sstep(4, 50, riverD) : 0);
    this.bed.frogs.gain = night * fresh * land;

    // ---- the weather
    const air = f.air, rain = air ? sstep(0, 0.9, air.rain) : 0;
    this.cover += (clamp(f.cover ?? 0, 0, 1) - this.cover) * (1 - Math.exp(-dt / 0.5));
    const cover = this.cover, dry = 1 - 0.8 * rain;
    if (air) {
      // birds and crickets fall silent, frogs love it
      this.bed.jungle.gain *= dry; this.bed.birds.gain *= dry; this.bed.crickets.gain *= dry;
      this.bed.frogs.gain = Math.min(1, this.bed.frogs.gain + 0.35 * fresh * land * air.wet * (1 - rain));
      this.bed.wind_trees.gain *= 0.55 + 0.45 * air.wind; this.bed.wind_high.gain *= 0.6 + 0.4 * air.wind;
      this.bed.surf.gain *= air.swell; this.bed.shore.gain *= 0.5 + 0.5 * air.swell;
    }
    this.bed.rain.gain = rain * (0.55 + 0.45 * (air?.storm ?? 0)) * (1 - 0.45 * forest) * (1 - 0.6 * cover);
    this.bed.rain.cutoff = 16000 * (1400 / 16000) ** cover;
    this.bed.rain_leaves.gain = rain * forest * (1 - 0.65 * cover);
    this.bed.rain_roof.gain = rain * cover * (0.6 + 0.4 * (air?.storm ?? 0));
    this.bed.drips.gain = air ? sstep(0.1, 0.7, air.wet) * (1 - rain) * Math.max(forest, 0.25 * cover) : 0;

    // ---- under water
    engine.setUnderwater(f.underwater);
    this.bed.underwater.gain = f.underwater;

    // ---- in the cave the island is shut out
    const deep = clamp(f.deep ?? 0, 0, 1), open = (1 - deep) ** 1.5;
    for (const [k, v] of Object.entries(this.bed)) { if (k !== 'underwater') v.gain *= open; v.update(dt); }

    // ---- placed sounds
    if (this.river.active) this.nearestRiver(p.x, p.y, p.z, this.river);
    for (const em of this.emitters) {
      const v = em.voice;
      if (!em.active) { v.gain = 0; v.update(dt); continue; }
      const d = Math.hypot(em.x - p.x, em.y - p.y, em.z - p.z);
      v.gain = d >= em.max ? 0 : (em.deep ? deep : em === this.caveMouth ? 1 : open) * em.volume * (em.ref / (em.ref + em.rolloff * Math.max(0, d - em.ref))) * (1 - sstep(em.max * 0.65, em.max, d));
      const ex = em.x - cam.x, ez = em.z - cam.z, el = Math.hypot(ex, ez) || 1;
      v.pan = ((ex * rx + ez * rz) / el) * sstep(em.ref * 0.5, em.ref * 3, d) * 0.8;
      if (em.muffle) v.cutoff = 18000 * (1100 / 18000) ** sstep(em.ref * 1.5, em.max * 0.6, d);
      v.update(dt);
    }

    this.foley(dt, f, rough);
    this.shut = deep;
    if (deep < 0.3 && rain < 0.4) this.wildlife(dt, day, night, sd, forest, inSea, alt);

    const dbg = this.debug;
    for (const [k, v] of Object.entries(this.bed)) dbg[k] = v.level;
    for (const em of this.emitters) dbg[em.voice.name] = em.voice.level;
    dbg.swim = this.swim.level; dbg.shoreDist = sd; dbg.canopy = canopy; dbg.forest = forest; dbg.rough = rough; dbg.day = day; dbg.night = night;
  }

  private readonly listener = { px: 0, py: 0, pz: 0, cx: 0, cz: 0, rx: 1, rz: 0 };
  /** Play a one-shot at a place in the world: quieter, duller and panned by where it is. */
  playAt(name: ShotName, x: number, y: number, z: number, volume = 1, ref = 4, max = 60, rate = 1, variant?: number, tuned = false): void {
    const l = this.listener;
    const d = Math.hypot(x - l.px, y - l.py, z - l.pz);
    if (d >= max) return;
    const gain = volume * (ref / (ref + Math.max(0, d - ref))) * (1 - sstep(max * 0.65, max, d));
    const ex = x - l.cx, ez = z - l.cz, el = Math.hypot(ex, ez) || 1;
    this.engine.play(name, { volume: gain, pan: ((ex * l.rx + ez * l.rz) / el) * sstep(ref * 0.5, ref * 3, d) * 0.8, lowpass: 18000 * (2500 / 18000) ** sstep(ref * 2, max, d), rate: tuned ? rate : rate * rand(0.96, 1.04), variant });
  }

  private cover = 0; private shut = 0;

  /** Thunder from lightning `far` metres away over (x, z): sharp and soon when it is near, late, low and long from afar. */
  thunder(far: number, x: number, z: number): void {
    const l = this.listener, near = far < 1500, ex = x - l.cx, ez = z - l.cz, el = Math.hypot(ex, ez) || 1;
    const inside = Math.max(this.cover * 0.55, this.shut);
    this.engine.play(near ? 'thunder' : 'rumble', {
      delay: Math.min(8, far / 343), bus: 'ambience', pan: ((ex * l.rx + ez * l.rz) / el) * 0.45, rate: rand(0.92, 1.04) - (near ? 0 : 0.06),
      volume: (near ? 0.75 - 0.25 * (far - 600) / 900 : 0.6 - 0.25 * sstep(1500, 3400, far)) * (1 - 0.55 * inside),
      lowpass: (near ? 9000 : 4200) * (500 / 9000) ** inside,
    });
  }

  // ------------------------------------------------------------------ the player's own sounds
  /** Footstep on a named surface. volume 0..1 scales the default level. */
  footstep(surface: Surface, volume = 1, rate = 1): void {
    this.lastSurface = surface;
    this.engine.play(STEP[surface], { volume: STEP_GAIN[surface] * volume * rand(0.82, 1), rate: rate * rand(0.94, 1.07), pan: rand(-0.07, 0.07) });
  }

  /** One foot coming down while walking or running: the surface, and whatever else the spot adds to it. */
  private stride(f: AudioFrame, run: number): void {
    const engine = this.engine, p = f.pos, w = this.world;
    const g = this.ground.probe(p.x, p.z, p.y, f.time, this.at), s = g.surface;
    // how steeply the path climbs or drops under the feet
    const vl = Math.hypot(f.vel.x, f.vel.z) || 1, ux = f.vel.x / vl, uz = f.vel.z / vl;
    const rise = s === 'wood' || s === 'water' ? 0 : (w.heightAt(p.x + ux * 0.6, p.z + uz * 0.6) - w.heightAt(p.x - ux * 0.6, p.z - uz * 0.6)) / 1.2;
    const up = sstep(0.25, 0.7, rise), down = sstep(0.25, 0.7, -rise);
    // legs deep in the water swish rather than splash
    const deep = s === 'water' ? 1 - 0.45 * sstep(0.45, 1.1, g.depth) : 1;
    // uphill steps dig in: heavier and lower
    this.footstep(s, (0.62 + 0.38 * run) * deep * (1 + 0.18 * up), (1 + 0.05 * run) * (0.85 + 0.15 * deep) * (1 - 0.07 * up));

    if (s === 'sand' && g.wet > 0.05) {
      // wet sand at the water's edge: packed and a little squelchy, with a splash when the wave is in
      engine.play('step_mud', { volume: 0.2 * g.wet * (0.7 + 0.3 * run), rate: rand(0.8, 0.92) });
      if (w.waterAt(p.x, p.z, f.time) - p.y > -0.12) engine.play('step_water', { volume: 0.16, rate: 1.25 });
    }
    if (s === 'pebble' && g.depth > 0.02) engine.play('step_water', { volume: 0.14, rate: rand(1.15, 1.3) });
    // blades of the lawn against the legs
    if ((s === 'grass' || s === 'leaves') && Math.random() < (g.lawn - 0.25) * 1.5) engine.play('brush_grass', { volume: (0.07 + 0.16 * g.lawn) * (0.7 + 0.3 * run), rate: rand(1.05, 1.3), pan: rand(-0.1, 0.1) });
    // a dry twig under the leaf litter now and then, and always when treading on a fallen branch
    let twig = s === 'leaves' && Math.random() < 0.07;
    for (const id of this.inPlants.keys()) if (this.ground.kindOf(id) === P_TWIG) twig = true;
    if (twig && f.time - this.twigAt > 1.1) { this.twigAt = f.time; engine.play('twig', { volume: rand(0.3, 0.5), rate: rand(0.9, 1.15), pan: rand(-0.15, 0.15) }); }
    // loose ground on a slope: grit rolls away going up, the feet skid going down
    const looseGround = s === 'gravel' || s === 'pebble' ? 1 : s === 'dirt' || s === 'rock' ? 0.7 : s === 'sand' ? 0.4 : 0;
    if (looseGround > 0) {
      if (Math.random() < up * looseGround * 0.55) engine.play('pebbles', { volume: rand(0.1, 0.18) * looseGround, rate: rand(1.15, 1.45), delay: 0.06, pan: rand(-0.2, 0.2) });
      else if (Math.random() < down * looseGround * 0.6) engine.play('slide', { volume: rand(0.1, 0.16) * looseGround, rate: rand(1.3, 1.6), pan: rand(-0.1, 0.1) });
    }
  }

  /** Leaves and stems brushing past as the body moves through bushes, ferns and flowers. */
  private brush(dt: number, f: AudioFrame): void {
    const g = this.ground, p = f.pos, inside = this.inPlants;
    const soft = f.state === 'ground' || f.state === 'air';
    const list = soft ? g.touching(p.x, p.y, p.z, 0.22, this.touchList) : (this.touchList.length = 0, this.touchList);
    const motion = Math.max(f.speed, soft && f.state === 'air' ? Math.abs(f.vel.y) * 0.6 : 0);
    for (const id of inside.keys()) if (!list.includes(id)) inside.delete(id);
    for (const id of list) {
      const kind = g.kindOf(id), r = g.radiusOf(id);
      const walked = inside.get(id);
      if (walked !== undefined && walked + motion * dt < Math.max(0.8, r * 1.3)) { inside.set(id, walked + motion * dt); continue; }
      // just walked into it, or still wading through a big one
      inside.set(id, 0);
      const b = BRUSH[kind];
      if (!b || motion < 0.5 || f.time - this.brushAt[kind] < b[2]) continue;
      this.brushAt[kind] = f.time;
      const size = clamp(r / b[3], 0.6, 1.25);
      this.engine.play(b[0], { volume: b[1] * size * clamp(0.5 + motion / 7, 0.5, 1.15) * rand(0.8, 1), rate: rand(0.92, 1.1) * (1.14 - 0.14 * size), pan: rand(-0.25, 0.25) });
    }
  }

  private foley(dt: number, f: AudioFrame, rough: number): void {
    const engine = this.engine, p = f.pos, state = f.state;
    const prev = this.prevState;
    const surface = () => this.surfaceAt(p.x, p.z, p.y, f.time);

    this.brush(dt, f);

    // ---- sliding down a face too steep to stand on: scraping, and the stones that come along
    if (f.sliding && state === 'ground') {
      this.slideTimer -= dt; this.scree -= dt;
      if (this.slideTimer <= 0) { this.slideTimer = rand(0.65, 0.95); engine.play('slide', { volume: rand(0.4, 0.52), rate: rand(0.9, 1.08), pan: rand(-0.1, 0.1) }); }
      if (this.scree <= 0) { this.scree = rand(0.8, 1.5); engine.play('pebbles', { volume: rand(0.22, 0.34), rate: rand(0.9, 1.15), pan: rand(-0.3, 0.3) }); }
    } else { this.slideTimer = 0; this.scree = Math.min(this.scree, 0.25); }

    if (state === 'ground') {
      // ---- footsteps: one per half walk cycle, when a foot comes down
      if (f.speed > 0.6 && !f.sliding) {
        const run = clamp((f.speed - 2.6) / 3.2, 0, 1);
        let phase: number;
        if (f.stridePhase !== undefined && isFinite(f.stridePhase)) phase = f.stridePhase;
        else { this.stepPhase = (this.stepPhase + (f.speed * dt) / (1.44 + 1.06 * run)) % 1; phase = this.stepPhase; }
        // the sound starts a touch before the foot is flat
        const index = Math.floor(phase * 2 + 0.06) & 1;
        if (index !== this.lastStepIndex) {
          this.lastStepIndex = index;
          if (f.time - this.lastStepAt > 0.14) {       // never machine-gun, whatever the phase does
            this.lastStepAt = f.time;
            this.stride(f, run);
          }
        }
      }
      if (prev === 'air') {
        // ---- landing
        const impact = clamp(-this.prevVy / 14, 0, 1);
        if (this.airTime > 0.18) {
          const s = surface();
          this.footstep(s, 0.9 + 0.5 * impact, 0.86 - 0.1 * impact);
          engine.play(STEP[s], { volume: STEP_GAIN[s] * (0.6 + 0.4 * impact), rate: 0.8, delay: 0.045 });
          if (s === 'water') engine.play('splash_small', { volume: 0.3 + 0.4 * impact, rate: rand(1.05, 1.2) });
          if ((s === 'gravel' || s === 'pebble') && impact > 0.3) engine.play('pebbles', { volume: 0.2 * impact, rate: rand(1.1, 1.3), delay: 0.05 });
          this.lastStepAt = f.time;
        }
      } else if (prev === 'swim') {
        engine.play('splash_small', { volume: 0.3, rate: rand(0.95, 1.1) });
      } else if (prev === 'wall') {
        this.footstep(surface(), 0.7, 0.95);
      }
    } else if (state === 'air') {
      if (prev === 'ground' && f.vel.y > 3) {
        // ---- jump: push off and a rustle of clothes
        this.footstep(surface(), 0.8, 1.12);
        engine.play('whoosh', { volume: 0.4, rate: rand(0.95, 1.1) });
      }
    } else if (state === 'wall' || state === 'tree') {
      // ---- climbing: a hand finds its hold and a foot follows, each half cycle of the climb animation
      const tree = state === 'tree';
      const hold = (volume: number) => {
        engine.play(tree ? 'climb_bark' : 'climb_rock', { volume: (tree ? 0.42 : 0.6) * volume * rand(0.8, 1), rate: rand(0.92, 1.12), pan: rand(-0.2, 0.2) });
        this.footstep(tree ? 'wood' : 'rock', 0.34 * volume, tree ? 1.25 : 1.15);
      };
      if (prev !== state) { hold(1.1); if (tree) engine.play('rustle', { volume: 0.22, variant: 1, rate: rand(0.9, 1.1) }); }
      if (f.stridePhase !== undefined && isFinite(f.stridePhase)) {
        const index = 2 + (Math.floor(f.stridePhase * 2) & 1);
        if (index !== this.lastStepIndex) {
          const first = this.lastStepIndex < 2;      // just got on: the grab has already been heard
          this.lastStepIndex = index;
          if (!first && f.time - this.lastStepAt > 0.2) {
            this.lastStepAt = f.time;
            hold(0.9);
            // grit knocked loose from the face, leaves shaken on the trunk
            if (!tree && Math.random() < 0.2) engine.play('pebbles', { volume: rand(0.1, 0.18), rate: rand(1.1, 1.4), delay: 0.12, pan: rand(-0.3, 0.3) });
            if (tree && Math.random() < 0.16) engine.play('rustle', { volume: 0.14, variant: 1, rate: rand(1, 1.2), delay: 0.1 });
          }
        }
      }
    } else if (state === 'pose') {
      // ---- settling down to sit or lie
      if (prev === 'ground') {
        const g = this.ground.probe(p.x, p.z, p.y, f.time, this.at);
        this.footstep(g.surface, 0.6, 0.72);
        if (g.lawn > 0.3) engine.play('brush_grass', { volume: 0.22, rate: 0.9, delay: 0.08 });
      }
    } else if (state === 'swim') {
      if (prev !== 'swim') {
        // ---- into the water: the faster the fall, the bigger the splash
        const fall = clamp(-this.prevVy / 12, 0, 1);
        if (prev === 'air' && fall > 0.72) engine.play('splash_big', { volume: 0.55 + 0.45 * fall, rate: rand(0.94, 1.05) });
        else if (prev === 'air') engine.play('splash_mid', { volume: 0.45 + 0.4 * fall, rate: rand(0.95, 1.08) });
        else engine.play('splash_small', { volume: 0.4, rate: rand(0.9, 1.05) });
      }
      // ---- dive and surface
      if (f.dive > 0.55 && this.prevDive <= 0.55) engine.play('bubbles', { volume: 0.5, rate: rand(0.9, 1.1) });
      if (f.dive < 0.25 && this.prevDive >= 0.25) engine.play('splash_small', { volume: 0.3, rate: rand(1.05, 1.2) });
    }
    // strokes and kicks while swimming, calmer when treading water, quiet when submerged
    this.swim.gain = state === 'swim' ? (0.14 + 0.86 * clamp(f.speed / 4.3, 0, 1)) * (f.dive > 0.5 ? 0.35 : 1) + 0.05 * rough : 0;
    this.swim.update(dt);
    // the jetpack roars with its thrust; gliding, flying and long falls bring the wind past the ears
    this.jet.gain = f.jet ? 0.45 + 0.55 * clamp(f.jet, 0, 1) : 0;
    this.jet.update(dt);
    const airborne = f.glide || !!f.jet || (state === 'air' && this.airTime > 0.7);
    const through = airborne ? clamp((Math.hypot(f.vel.x, f.vel.y, f.vel.z) - 5) / 17, 0, 1) : 0;
    this.rush.gain = through * (f.glide ? 0.75 : 0.55); this.rush.cutoff = 900 + 5200 * through;
    this.rush.update(dt);

    this.airTime = state === 'air' ? this.airTime + dt : 0;
    this.prevState = state; this.prevVy = f.vel.y; this.prevDive = f.dive;
  }

  /** Occasional calls: gulls along the coast by day, an owl in the trees at night. */
  private wildlife(dt: number, day: number, night: number, shoreDist: number, canopy: number, inSea: boolean, alt: number): void {
    this.gullTimer -= dt;
    if (this.gullTimer <= 0) {
      this.gullTimer = rand(14, 42);
      const coast = (1 - sstep(40, 190, shoreDist)) * (1 - 0.5 * canopy);
      if (day > 0.6 && coast > 0.1 && alt > 0.5) {
        const far = Math.random();
        this.engine.play('gull', { volume: (0.1 + 0.2 * (1 - far)) * coast, rate: rand(0.92, 1.08), pan: rand(-0.8, 0.8), lowpass: 9000 - 5500 * far, bus: 'ambience' });
      } else this.gullTimer = rand(4, 10);
    }
    this.owlTimer -= dt;
    if (this.owlTimer <= 0) {
      this.owlTimer = rand(45, 120);
      if (night > 0.8 && canopy > 0.3 && !inSea) this.engine.play('owl', { volume: rand(0.1, 0.2) * canopy, rate: rand(0.94, 1.04), pan: rand(-0.8, 0.8), lowpass: 3500, bus: 'ambience' });
      else this.owlTimer = rand(6, 14);
    }
  }
}
