import * as THREE from 'three';
import { LAKE_POOL } from './Lake';
import { River } from './River';
import type { GameAssets, WorldMeta } from '../core/Assets';
import { fillHull, hullAhead, hullColumn, hullAt, hullCeiling, hullFloor, hullOf, hullTouch, type Hull, type HullInst } from './Hull';
import type { Leaf } from './Leaf';
import { shapeTop, type SolidShape } from './Solids';
import type { FineGround } from './isles/ground';
import { filmAt, tideRise } from './mirror/plan';
import { seaHeight } from './waves';

interface SolidInst { shape: SolidShape; x: number; y: number; z: number; cos: number; sin: number; inv: number; sy: number }

/** How high the player steps up without jumping. */
export const STEP = 0.5;
/** Tops at or above this are pillars (trunks, posts): never stood on, never climbed over. */
const PILLAR = 1e3;

export interface Platform { minX: number; maxX: number; minZ: number; maxZ: number; y: number }

/**
 * A solid axis-aligned box: floors, stair treads, walls, furniture. Its top is ground once the feet are within
 * a step of it; its sides stop a body whenever the top is more than a step up and the underside is below the head.
 * Stairs are a run of blocks rising less than STEP each; make walls at least 0.3 m thick so nothing tunnels through.
 */
export interface Block {
  minX: number; maxX: number; minZ: number; maxZ: number; y0: number; y1: number;
  /** set at any time to take the block out of play (an open door) */
  off?: boolean;
  /** the camera boom should stay out of this block too (read by whoever clips the camera; see World.blocks) */
  cam?: boolean;
  /** of glass: solid, but one sees through it */
  clear?: boolean;
}

/** A still body of water above the terrain (a swimming pool): its level wins inside the rectangle. */
export interface Pool { minX: number; maxX: number; minZ: number; maxZ: number; level: number; /** height of its floor: what is further down (the sea under a roof with a tub on it) is not in it */ bottom?: number; /** the shape of the shore, where it is no rectangle */ within?: (x: number, z: number) => boolean; /** running water: its level from place to place */ levelAt?: (x: number, z: number) => number }

/** A hull in the world; `camera`: the camera boom stays out of it. */
export type PlacedHull = HullInst & { name: string; camera: boolean; /** boards laid along a smooth walkway: see addTimber */ boards?: boolean };

/** Body height used against the underside of blocks (door lintels, beams). */
const HEAD = 1.7;
/** A hull's walls come out a little thicker than drawn (see Hull.CELL): take that off the body so that doorways keep their width. */
const HULL_SLIM = 0.03;
/** How thick a platform or a walkway is taken to be when something comes at it from below. */
const SLAB = 0.22;
/** Timber built in world coordinates is cut into tiles of this size, each a hull of its own. */
const TILE = 8;

/**
 * A sloping walkway (stairs, plank road, one span of a bridge): a strip from a to b, `half` wide to each side,
 * rising evenly from ya to yb. `lift` and `side` move it while the game runs (a rope bridge that sways).
 */
export interface Deck {
  ax: number; az: number; ya: number; bx: number; bz: number; yb: number; half: number;
  lift?: (t: number) => number; side?: (t: number) => number;
  /** how far it reaches past a and past b, so that a bend between two decks leaves no gap */
  lapA: number; lapB: number;
  ux: number; uz: number; len: number; minX: number; maxX: number; minZ: number; maxZ: number;
  /** masonry: solid down to the ground, not a slab with air under it */
  solid?: boolean;
  /** boards, not stone: what a footstep on it sounds like */
  wood?: boolean;
}
const DECK_LAP = 0.4;

/**
 * The ground inside the mountain (see src/cave/Underground.ts). The island is a height field, so it has no
 * underneath: while `active`, the questions below are answered from the cave's shape instead of the terrain.
 */
export interface Under {
  active: boolean;
  /** Is a body with its feet here underground? */
  covers(x: number, y: number, z: number): boolean;
  floorAt(x: number, z: number): number;
  groundAt(x: number, z: number, feetY: number): number;
  blocked(x: number, z: number, radius: number, feetY: number): boolean;
  resolve(pos: THREE.Vector3, radius: number, feetY: number, prevX: number, prevZ: number, climbing: boolean): void;
  waterAt(x: number, z: number): number;
  steepAt(x: number, z: number): number;
  /** How far a point is inside the air of a passage (negative: in the rock, or nowhere near one), wherever the player is. */
  airAt(x: number, y: number, z: number): number;
  /** See World.ahead and World.roomFor. */
  ahead(x: number, z: number, dx: number, dz: number, max: number, y0: number, y1: number): number;
  roomFor(x: number, z: number, r: number, y0: number, y1: number): boolean;
  /** Floor of the passage under a point in its air. */
  floorUnder(x: number, y: number, z: number): number;
  levelAt(x: number, z: number, floor: number): number;
}

/** A solid thing that moves (a ship): boxes in its own space, carried by `matrix`. */
export interface Mover {
  /** own space to world, and back. Kept up to date by the owner. */
  readonly matrix: THREE.Matrix4;
  readonly inverse: THREE.Matrix4;
  /** nothing of it lies further than this from its origin, seen from above */
  readonly radius: number;
  /** the boxes near a point of its own space */
  near(x: number, z: number): readonly Block[];
  /** a point of its own space that lies over the hull, between the keel and the mast tops */
  covers(p: THREE.Vector3): boolean;
  /** a covered point where feet and cameras stay dry although the sea stands around the hull */
  dry(p: THREE.Vector3): boolean;
}

/** CPU-side view of the baked island: heights, zones, water, colliders. */
export class World {
  readonly meta: WorldMeta;
  readonly n: number;
  readonly size: number;
  readonly half: number;
  readonly cell: number;
  readonly height: Float32Array;
  /** Parts of the ground that are known more closely: the islands off the bay. */
  readonly fine: FineGround | null;
  readonly heightTex: THREE.DataTexture;
  readonly splatTex: THREE.DataTexture;
  readonly auxTex: THREE.DataTexture;
  readonly platforms: Platform[] = [];
  readonly decks: Deck[] = [];
  private readonly clearGrid = new Map<number, number[]>();   // circles kept free of plants and rocks
  private readonly aux: Uint8ClampedArray;
  private readonly mapSize: number;
  private readonly zones: Uint8Array;
  private readonly grid = new Map<number, number[]>(); // spatial hash → [x, z, r, x, z, r, ...]
  private static readonly HASH = 8;
  private static readonly RING = [1, 0, 0.707, 0.707, 0, 1, -0.707, 0.707, -1, 0, -0.707, -0.707, 0, -1, 0.707, -0.707, 0, 0];
  private readonly solidGrid = new Map<number, SolidInst[]>();
  private readonly deckGrid = new Map<number, Deck[]>();
  private readonly blockGrid = new Map<number, Block[]>();
  private readonly hullGrid = new Map<number, PlacedHull[]>();
  /** every hull registered with addHull; `camera`: the boom stays out of it */
  readonly hulls: PlacedHull[] = [];
  /** every block registered with addBlock, in order */
  readonly blocks: Block[] = [];
  readonly pools: Pool[] = [LAKE_POOL];
  /** the lower river, where rafts go */
  readonly river: River;
  /** the middle of the water from the plunge pool to the sea as it is drawn (Waterworks.ts): x, height, z, one after another */
  brook: number[] = [];
  /** Rooms below the level of the sea: no water inside. `sees`: they look out into it through glass. */
  readonly dryRooms: (Block & { sees: boolean })[] = [];
  /** Set when the player has a house from an earlier visit: is (x, z) under it? No tree or rock may stand there. */
  builtOver: ((x: number, z: number) => boolean) | null = null;
  /** Set before the plants are placed: here no tall tree stands in the view of a house. */
  opened: ((x: number, z: number, type?: string, scale?: number) => boolean) | null = null;
  /** The cave, once it is built. While it is `active` the player is underground. */
  under: Under | null = null;

  constructor(assets: GameAssets) {
    this.meta = assets.meta;
    this.n = assets.meta.n; this.size = assets.meta.size; this.half = this.size / 2;
    this.cell = this.size / (this.n - 1);
    this.height = assets.height; this.fine = assets.fine ?? null;
    this.aux = assets.aux; this.mapSize = assets.mapSize; this.zones = assets.zones;

    const half = new Uint16Array(this.n * this.n);
    for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(this.height[i]);
    for (const [k, y] of assets.waterline ?? []) half[k] = THREE.DataUtils.toHalfFloat(y);
    this.heightTex = new THREE.DataTexture(half, this.n, this.n, THREE.RedFormat, THREE.HalfFloatType);
    this.heightTex.magFilter = this.heightTex.minFilter = THREE.LinearFilter;
    this.heightTex.needsUpdate = true;

    const mk = (data: Uint8ClampedArray) => {
      const t = new THREE.DataTexture(new Uint8Array(data.buffer), this.mapSize, this.mapSize, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
      t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
      return t;
    };
    this.splatTex = mk(assets.splat);
    this.auxTex = mk(assets.aux);
    const river = this.river = new River(this.meta.river, (x, z) => this.terrainAt(x, z));
    this.pools.push({ ...river.bounds, level: 0, within: river.wet, levelAt: (x, z) => river.find(x, z)!.level });
  }

  /**
   * Set once the rocks are placed. From then on boulders count as ground: the player walks over the low ones and
   * climbs the steep sides of the big ones exactly as on a cliff, instead of being stopped by an invisible wall.
   */
  rocksAreGround = false;

  /** The ground the game plays on: the terrain, plus the tops of big rocks once they are in place. */
  heightAt(x: number, z: number): number {
    if (this.under?.active) return this.under.floorAt(x, z);
    let g = this.surfaceTerrainAt(x, z);
    if (!this.rocksAreGround) return g;
    const list = this.solidGrid.get(this.key(x, z));
    if (list) for (const s of list) {
      if (!s.shape.ground) continue;
      const top = this.topOf(s, x, z);
      if (top > g) g = top;
    }
    return g;
  }

  /** The bare heightfield, without rocks (underground: the floor of the cave). */
  terrainAt(x: number, z: number): number {
    return this.under?.active ? this.under.floorAt(x, z) : this.surfaceTerrainAt(x, z);
  }

  /** The island's own surface, whether or not the player is in the cave under it. */
  surfaceTerrainAt(x: number, z: number): number {
    const square = this.fine?.squareAt(x, z);
    if (square) return this.fine!.heightIn(square, x, z);
    const n = this.n;
    let fx = (x + this.half) / this.cell, fz = (z + this.half) / this.cell;
    fx = fx < 0 ? 0 : fx > n - 1.001 ? n - 1.001 : fx;
    fz = fz < 0 ? 0 : fz > n - 1.001 ? n - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j;
    // same two triangles per cell as the terrain mesh, so feet and plants sit exactly on what is drawn
    const h = this.height, k = j * n + i;
    return u + v <= 1 ? h[k] + (h[k + 1] - h[k]) * u + (h[k + n] - h[k]) * v
      : h[k + n + 1] + (h[k + n] - h[k + n + 1]) * (1 - u) + (h[k + 1] - h[k + n + 1]) * (1 - v);
  }

  normalAt(x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const e = 0.8;
    out.set(this.heightAt(x - e, z) - this.heightAt(x + e, z), 2 * e, this.heightAt(x, z - e) - this.heightAt(x, z + e));
    return out.normalize();
  }

  private auxAt(x: number, z: number, ch: number): number {
    const s = this.mapSize;
    let i = ((x + this.half) / this.size * s) | 0, j = ((z + this.half) / this.size * s) | 0;
    i = i < 0 ? 0 : i >= s ? s - 1 : i; j = j < 0 ? 0 : j >= s ? s - 1 : j;
    return this.aux[(j * s + i) * 4 + ch] / 255;
  }

  /** wave exposure 0..1 (sheltered lagoon → open ocean) */
  exposureAt(x: number, z: number): number { return this.auxAt(x, z, 1); }

  zoneAt(x: number, z: number): number {
    const s = this.meta.zonesN;
    let i = ((x + this.half) / this.size * s) | 0, j = ((z + this.half) / this.size * s) | 0;
    i = i < 0 ? 0 : i >= s ? s - 1 : i; j = j < 0 ? 0 : j >= s ? s - 1 : j;
    return this.zones[j * s + i];
  }

  /** Like normalAt, on the bare heightfield. */
  terrainNormalAt(x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const e = 0.8;
    out.set(this.terrainAt(x - e, z) - this.terrainAt(x + e, z), 2 * e, this.terrainAt(x, z - e) - this.terrainAt(x, z + e));
    return out.normalize();
  }

  /**
   * Walkable ground for a body on its feet: terrain, or the top of a platform, rock or log when the feet are
   * near/above it. A rock that stands more than a step above the feet is not ground yet: it has to be climbed.
   */
  groundAt(x: number, z: number, feetY: number): number {
    if (this.under?.active) return this.under.groundAt(x, z, feetY);
    let g = Math.max(this.terrainAt(x, z), this.floorAt(x, z, feetY));
    const list = this.solidGrid.get(this.key(x, z));
    if (list) for (const s of list) {
      const top = this.topOf(s, x, z);
      if (top > g && feetY > top - STEP) g = top;
    }
    return g;
  }

  /** The highest floor somebody built (platform, walkway, block, drawn boards) that feet at `feetY` can stand on here, or -Infinity. */
  floorAt(x: number, z: number, feetY: number): number {
    let g = -Infinity;
    if (this.under?.active) return g;
    for (const p of this.platforms) {
      if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ && feetY > p.y - 0.75 && p.y > g) g = p.y;
    }
    const deck = this.deckAt(x, z, feetY);
    if (deck > g) g = deck;
    const smooth = g;
    const blocks = this.blockGrid.get(this.key(x, z));
    if (blocks) for (const b of blocks) {
      if (!b.off && b.y1 > g && feetY > b.y1 - STEP && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) g = b.y1;
    }
    if (this.movers.length) g = Math.max(g, this.moverGround(x, z, feetY));
    const hulls = this.hullGrid.get(this.key(x, z));
    if (hulls) for (const s of hulls) {
      const top = hullFloor(s, x, z, feetY + STEP);
      // the treads and nails of a walkway do not count where its smooth surface already carries the feet
      if (top > g && !(s.boards && top < smooth + 0.6)) g = top;
    }
    return g;
  }

  /** Height of the highest walkway that feet at `feetY` can stand on here, or -Infinity. */
  deckAt(x: number, z: number, feetY: number): number {
    let top = -Infinity;
    this.onBoards = false;
    const list = this.under?.active ? undefined : this.deckGrid.get(this.key(x, z));
    if (list) for (const d of list) {
      if (x < d.minX || x > d.maxX || z < d.minZ || z > d.maxZ) continue;
      const rx = x - d.ax, rz = z - d.az, along = rx * d.ux + rz * d.uz;
      if (along < -d.lapA || along > d.len + d.lapB) continue;
      const t = along < 0 ? 0 : along > d.len ? 1 : along / d.len;
      const across = rz * d.ux - rx * d.uz - (d.side ? d.side(t) : 0);
      if (across > d.half || across < -d.half) continue;
      const y = d.ya + (d.yb - d.ya) * t + (d.lift ? d.lift(t) : 0);
      if (feetY > y - 0.75 && y > top) { top = y; this.onBoards = !!d.wood; }
    }
    return top;
  }

  /** Is the walkway that `deckAt` found last one of boards? */
  onBoards = false;

  addDeck(ax: number, az: number, ya: number, bx: number, bz: number, yb: number, half: number, lift?: (t: number) => number, side?: (t: number) => number, lapA = DECK_LAP, lapB = DECK_LAP): Deck {
    const len = Math.hypot(bx - ax, bz - az) || 1e-3, pad = half + Math.max(lapA, lapB) + 0.5;
    const d: Deck = {
      ax, az, ya, bx, bz, yb, half, lift, side, lapA, lapB, ux: (bx - ax) / len, uz: (bz - az) / len, len,
      minX: Math.min(ax, bx) - pad, maxX: Math.max(ax, bx) + pad, minZ: Math.min(az, bz) - pad, maxZ: Math.max(az, bz) + pad,
    };
    this.decks.push(d);
    const H = World.HASH;
    for (let a = Math.floor((d.minX - 1) / H); a <= Math.floor((d.maxX + 1) / H); a++) for (let b = Math.floor((d.minZ - 1) / H); b <= Math.floor((d.maxZ + 1) / H); b++) {
      const key = (a + 512) * 2048 + (b + 512), list = this.deckGrid.get(key);
      if (list) list.push(d); else this.deckGrid.set(key, [d]);
    }
    return d;
  }

  /** Solid things that move: ships. Their blocks are in their own space and are tested there (see Mover). */
  readonly movers: Mover[] = [];
  /** the doors of the houses, solid where they are drawn at the moment */
  readonly leaves = new Set<Leaf>();
  private mp = new THREE.Vector3();

  /** The ship whose hull (seen from above) covers this point, with the feet somewhere between keel and mast top; or null. */
  aboard(x: number, y: number, z: number): Mover | null {
    for (const m of this.movers) {
      const dx = x - m.matrix.elements[12], dz = z - m.matrix.elements[14];
      if (dx * dx + dz * dz > m.radius * m.radius) continue;
      if (m.covers(this.mp.set(x, y, z).applyMatrix4(m.inverse))) return m;
    }
    return null;
  }

  /** Can something solid be this high? Trunks and buildings end near the ground, but a ship may float far above the sea floor. */
  mayTouch(p: THREE.Vector3): boolean {
    if (p.y < this.heightAt(p.x, p.z) + 16) return true;
    for (const m of this.movers) if (Math.hypot(p.x - m.matrix.elements[12], p.z - m.matrix.elements[14]) < m.radius) return true;
    return false;
  }

  private moverGround(x: number, z: number, feetY: number): number {
    let g = -Infinity;
    for (const m of this.movers) {
      const e = m.matrix.elements, dx = x - e[12], dz = z - e[14];
      if (dx * dx + dz * dz > m.radius * m.radius) continue;
      const q = this.mp.set(x, feetY, z).applyMatrix4(m.inverse);
      let top = -Infinity;
      for (const b of m.near(q.x, q.z)) if (!b.off && b.y1 > top && q.y > b.y1 - STEP && q.x >= b.minX && q.x <= b.maxX && q.z >= b.minZ && q.z <= b.maxZ) top = b.y1;
      if (top > -Infinity) g = Math.max(g, feetY + (top - q.y) / Math.max(0.5, e[5]));      // straight up or down from the feet to a slightly tilted deck
    }
    return g;
  }

  /** Underside of the lowest deck of a ship that hangs over a head here (see ceilingAt). */
  private moverCeiling(x: number, z: number, radius: number, feetY: number): number {
    let low = Infinity;
    for (const m of this.movers) {
      const e = m.matrix.elements, dx = x - e[12], dz = z - e[14];
      if (dx * dx + dz * dz > m.radius * m.radius) continue;
      const q = this.mp.set(x, feetY, z).applyMatrix4(m.inverse), up = Math.max(0.5, e[5]);
      const look = (list: readonly Block[]) => {
        for (const b of list) if (!b.off && b.y0 >= q.y + 1.2 && q.x + radius > b.minX && q.x - radius < b.maxX && q.z + radius > b.minZ && q.z - radius < b.maxZ) low = Math.min(low, feetY + (b.y0 - q.y) / up);
      };
      // a head reaches a little way into what is listed for its neighbours
      const here = m.near(q.x, q.z), fore = m.near(q.x, q.z + radius), aft = m.near(q.x, q.z - radius);
      look(here); if (fore !== here) look(fore); if (aft !== here) look(aft);
    }
    return low;
  }

  private moverWall(x: number, z: number, feetY: number): boolean {
    for (const m of this.movers) {
      const dx = x - m.matrix.elements[12], dz = z - m.matrix.elements[14];
      if (dx * dx + dz * dz > m.radius * m.radius) continue;
      const q = this.mp.set(x, feetY, z).applyMatrix4(m.inverse);
      for (const b of m.near(q.x, q.z)) if (!b.off && b.y1 > q.y + STEP && b.y0 < q.y + HEAD && q.x >= b.minX && q.x <= b.maxX && q.z >= b.minZ && q.z <= b.maxZ) return true;
    }
    return false;
  }

  /** Keep a circle free of plants and rocks. Call before the vegetation is placed. */
  keepClear(x: number, z: number, r: number): void {
    const H = World.HASH;
    for (let a = Math.floor((x - r) / H); a <= Math.floor((x + r) / H); a++) for (let b = Math.floor((z - r) / H); b <= Math.floor((z + r) / H); b++) {
      const key = (a + 512) * 2048 + (b + 512);
      let list = this.clearGrid.get(key);
      if (!list) { list = []; this.clearGrid.set(key, list); }
      list.push(x, z, r);
    }
  }

  /** `except`: a circle [x, z, r] that does not count. */
  isClear(x: number, z: number, margin = 0, except?: readonly number[]): boolean {
    const list = this.clearGrid.get(this.key(x, z));
    if (list) for (let k = 0; k < list.length; k += 3) if (!(except && except[0] === list[k] && except[1] === list[k + 1] && except[2] === list[k + 2]) && Math.hypot(x - list[k], z - list[k + 1]) < list[k + 2] + margin) return true;
    return false;
  }

  /** Slope of the bare terrain: 1 = flat, 0 = vertical. Matches the rock that the terrain shader paints on steep faces. */
  steepAt(x: number, z: number): number {
    const e = 1.0;
    const dx = this.heightAt(x + e, z) - this.heightAt(x - e, z), dz = this.heightAt(x, z + e) - this.heightAt(x, z - e);
    return (2 * e) / Math.hypot(dx, 2 * e, dz);
  }

  /** Slope of the bare heightfield, without rocks: 1 = flat, 0 = vertical. */
  terrainSteepAt(x: number, z: number): number {
    if (this.under?.active) return this.under.steepAt(x, z);
    const e = 1.0;
    const dx = this.terrainAt(x + e, z) - this.terrainAt(x - e, z), dz = this.terrainAt(x, z + e) - this.terrainAt(x, z - e);
    return (2 * e) / Math.hypot(dx, 2 * e, dz);
  }

  /**
   * Water surface height at a point, or -Infinity when there is no water body there. With `y` given, the answer is for
   * something at that height: inside a ship's hull and on its decks there is no water.
   */
  waterAt(x: number, z: number, time: number, y?: number, hulls = true): number {
    if (y !== undefined && this.dryRooms.length && this.dryRoom(x, y, z)) return -Infinity;
    if (hulls && y !== undefined && this.movers.length) { const m = this.aboard(x, y, z); if (m && m.dry(this.mp)) return -Infinity; }
    if (this.under?.active) return this.under.waterAt(x, z);
    for (const q of this.pools) if (x >= q.minX && x <= q.maxX && z >= q.minZ && z <= q.maxZ && (!q.within || q.within(x, z)) && (q.bottom === undefined || (y ?? Infinity) > q.bottom - 0.4)) return q.levelAt ? q.levelAt(x, z) : q.level;
    const pool = this.meta.landmarks.pool;
    const dx = x - pool.x, dz = z - pool.z;
    if (dx * dx + dz * dz < (pool.r + 3) * (pool.r + 3)) return pool.level;
    const ground = this.terrainAt(x, z);      // the sea runs around and under rocks
    if (ground > 1.5) return -Infinity;
    // (time 0: asked how deep the still water is; on the flat of 镜海滩 the tide stands higher, or leaves a film of water)
    return Math.max(filmAt(x, z), seaHeight(x, z, time, this.waveAtten(x, z, ground)) + tideRise(x, z) + (time === 0 ? 0 : this.breakers(x, z, time)));
  }

  /** The room below sea level that holds a point, if any. */
  dryRoom(x: number, y: number, z: number): (Block & { sees: boolean }) | null {
    for (const b of this.dryRooms) if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && y > b.y0 && y < b.y1) return b;
    return null;
  }

  /** Extra height of waves that are not part of the swell: the surf break puts its breakers here, and everything afloat rides them. */
  breakers: (x: number, z: number, time: number) => number = () => 0;

  /** The sea without those breakers. */
  seaAt(x: number, z: number, time: number): number { return seaHeight(x, z, time, this.waveAtten(x, z)); }

  waveAtten(x: number, z: number, ground = this.terrainAt(x, z)): number {
    const depth = -ground;
    const d = Math.min(1, Math.max(0.05, depth / 7));
    return d * this.exposureAt(x, z);
  }

  addCollider(x: number, z: number, r: number): void {
    const H = World.HASH;
    const key = (Math.floor(x / H) + 512) * 2048 + (Math.floor(z / H) + 512);
    let list = this.grid.get(key);
    if (!list) { list = []; this.grid.set(key, list); }
    list.push(x, z, r);
  }

  private key(x: number, z: number): number {
    return (Math.floor(x / World.HASH) + 512) * 2048 + (Math.floor(z / World.HASH) + 512);
  }

  /** Register a model instance as solid. `sc` scales the footprint, `sy` the height. */
  addSolid(shape: SolidShape, x: number, y: number, z: number, rot: number, sc: number, sy = sc): void {
    const inst: SolidInst = { shape, x, y, z, cos: Math.cos(rot), sin: Math.sin(rot), inv: 1 / sc, sy };
    const H = World.HASH, r = shape.radius * sc;
    for (let a = Math.floor((x - r) / H); a <= Math.floor((x + r) / H); a++) for (let b = Math.floor((z - r) / H); b <= Math.floor((z + r) / H); b++) {
      const key = (a + 512) * 2048 + (b + 512);
      let list = this.solidGrid.get(key);
      if (!list) { list = []; this.solidGrid.set(key, list); }
      list.push(inst);
    }
  }

  /** Register a solid box (see Block). Returns it, so the caller can switch it `off` later. */
  addBlock(b: Block): Block {
    const H = World.HASH;
    this.blocks.push(b);
    for (let a = Math.floor(b.minX / H); a <= Math.floor(b.maxX / H); a++) for (let c = Math.floor(b.minZ / H); c <= Math.floor(b.maxZ / H); c++) {
      const key = (a + 512) * 2048 + (c + 512);
      let list = this.blockGrid.get(key);
      if (!list) { list = []; this.blockGrid.set(key, list); }
      list.push(b);
    }
    return b;
  }

  /** Register a model whose collision is its own drawn shape (see Hull): walls, posts, floors, stairs and ceilings. */
  addHull(name: string, hull: Hull, x: number, y: number, z: number, rot: number, scale = 1, camera = true): PlacedHull {
    const inst: PlacedHull = { name, hull, x, y, z, cos: Math.cos(rot), sin: Math.sin(rot), scale, camera };
    this.hulls.push(inst);
    const H = World.HASH, r = hull.radius * scale + 0.4;
    for (let a = Math.floor((x - r) / H); a <= Math.floor((x + r) / H); a++) for (let b = Math.floor((z - r) / H); b <= Math.floor((z + r) / H); b++) {
      const key = (a + 512) * 2048 + (b + 512);
      let list = this.hullGrid.get(key);
      if (!list) { list = []; this.hullGrid.set(key, list); }
      list.push(inst);
    }
    return inst;
  }

  /**
   * Timber drawn in world coordinates (scaffolds, plank roads, ladders): nine numbers for each triangle. It is cut into
   * tiles, so that a long road does not become one enormous grid.
   */
  addTimber(name: string, tris: ArrayLike<number>, masonry = false): void {
    const tiles = new Map<string, number[]>();
    for (let t = 0; t < tris.length; t += 9) {
      const i = Math.floor((tris[t] + tris[t + 3] + tris[t + 6]) / 3 / TILE), j = Math.floor((tris[t + 2] + tris[t + 5] + tris[t + 8]) / 3 / TILE);
      const key = `${i},${j}`;
      let list = tiles.get(key);
      if (!list) { list = []; tiles.set(key, list); }
      const ox = (i + 0.5) * TILE, oz = (j + 0.5) * TILE;
      for (let k = 0; k < 9; k += 3) list.push(tris[t + k] - ox, tris[t + k + 1], tris[t + k + 2] - oz);
    }
    const made: PlacedHull[] = [];
    for (const [key, list] of tiles) {
      const [i, j] = key.split(',').map(Number), hull = hullOf(list);
      if (hull) { const h = this.addHull(name, hull, (i + 0.5) * TILE, 0, (j + 0.5) * TILE, 0, 1, false); h.boards = true; made.push(h); }
    }
    if (!masonry) return;
    // the edge of the coping sticks out over the wall: what lies less than a hand's breadth in from the outline stays as drawn
    const has = (x: number, z: number) => { for (const h of made) if (Math.abs(x - h.x) < TILE && Math.abs(z - h.z) < TILE && hullColumn(h, x, z) >= 0) return true; return false; };
    for (const h of made) fillHull(h, (x, z) => { for (let a = 0; a < 8; a++) if (!has(x + Math.cos(a * Math.PI / 4) * 0.22, z + Math.sin(a * Math.PI / 4) * 0.22)) return false; return true; }, (x, z) => this.terrainAt(x, z) - 0.5);
  }

  /** Take a hull out of the world again (a piece of a house that was pulled down). */
  removeHull(inst: PlacedHull): void {
    const at = this.hulls.indexOf(inst);
    if (at < 0) return;
    this.hulls.splice(at, 1);
    const H = World.HASH, r = inst.hull.radius * inst.scale + 0.4;
    for (let a = Math.floor((inst.x - r) / H); a <= Math.floor((inst.x + r) / H); a++) for (let b = Math.floor((inst.z - r) / H); b <= Math.floor((inst.z + r) / H); b++) {
      const key = (a + 512) * 2048 + (b + 512), list = this.hullGrid.get(key), k = list ? list.indexOf(inst) : -1;
      if (!list || k < 0) continue;
      list.splice(k, 1);
      if (!list.length) this.hullGrid.delete(key);
    }
  }

  /** The hull that this point is inside of, or null; `accept` can leave some out. */
  hullAt(x: number, y: number, z: number, accept?: (hull: PlacedHull) => boolean): PlacedHull | null {
    const hulls = this.hullGrid.get(this.key(x, z));
    if (hulls) for (const s of hulls) if ((!accept || accept(s)) && hullAt(s, x, y, z)) return s;
    return null;
  }

  /** Does a solid block (a floor, a wall or a piece of furniture made by hand) reach into this box? */
  blockIn(minX: number, maxX: number, minZ: number, maxZ: number, y0: number, y1: number): boolean {
    const H = World.HASH;
    for (let a = Math.floor(minX / H); a <= Math.floor(maxX / H); a++) for (let c = Math.floor(minZ / H); c <= Math.floor(maxZ / H); c++) {
      const list = this.blockGrid.get((a + 512) * 2048 + (c + 512));
      if (list) for (const b of list) if (!b.off && b.maxX > minX && b.minX < maxX && b.maxZ > minZ && b.minZ < maxZ && b.y1 > y0 && b.y0 < y1) return true;
    }
    return false;
  }

  /** The building whose floor carries the feet here (see Dressing for the names), or null. */
  hullUnder(x: number, z: number, feetY: number): string | null {
    for (const s of this.hulls) if (Math.hypot(s.x - x, s.z - z) < s.hull.radius * s.scale + 0.1 && hullFloor(s, x, z, feetY + 0.12) > feetY - 0.25) return s.name;
    return null;
  }

  /**
   * How much of an upright slice of a body (a disc of radius `r` between the heights y0 and y1) is inside something
   * built: 0 when it is clear, up to `r` once its middle is in. A climber is tested slice by slice along the body, because
   * the body lies against the rock instead of standing upright.
   */
  insideBuilt(x: number, z: number, r: number, y0: number, y1: number): number {
    if (this.under?.active) return 0;
    let worst = 0;
    const box = (minX: number, maxX: number, minZ: number, maxZ: number) => {
      const dx = Math.max(minX - x, x - maxX), dz = Math.max(minZ - z, z - maxZ);
      const d = r - (dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz));
      if (d > worst) worst = d;
    };
    for (const p of this.platforms) if (p.y - SLAB < y1 && p.y > y0) box(p.minX, p.maxX, p.minZ, p.maxZ);
    const decks = this.deckGrid.get(this.key(x, z));
    if (decks) for (const d of decks) {
      if (x < d.minX || x > d.maxX || z < d.minZ || z > d.maxZ) continue;
      const rx = x - d.ax, rz = z - d.az, along = rx * d.ux + rz * d.uz, t = Math.min(1, Math.max(0, along / d.len));
      const y = d.ya + (d.yb - d.ya) * t + (d.lift ? d.lift(t) : 0);
      if ((!d.solid && y - SLAB >= y1) || y <= y0) continue;
      const across = rz * d.ux - rx * d.uz - (d.side ? d.side(t) : 0);
      worst = Math.max(worst, r - Math.max(Math.abs(across) - d.half, -d.lapA - along, along - d.len - d.lapB));
    }
    const blocks = this.blockGrid.get(this.key(x, z));
    if (blocks) for (const b of blocks) if (!b.off && b.y0 < y1 && b.y1 > y0) box(b.minX, b.maxX, b.minZ, b.maxZ);
    const hulls = this.hullGrid.get(this.key(x, z)), t = this.slice;
    if (hulls) for (const s of hulls) if (hullTouch(s, x, z, r - HULL_SLIM, y0, y1, t) && t.depth > worst) worst = t.depth;
    return Math.min(r, worst);
  }
  private slice = { x: 0, z: 0, depth: 0 };

  /** Calls `fn` for the look-up cells that a level stretch from (x, z) to (ex, ez), `pad` wide, runs over. */
  private cells(x: number, z: number, ex: number, ez: number, pad: number, fn: (key: number) => void): void {
    const H = World.HASH, a1 = Math.floor((Math.max(x, ex) + pad) / H), c1 = Math.floor((Math.max(z, ez) + pad) / H);
    for (let a = Math.floor((Math.min(x, ex) - pad) / H); a <= a1; a++) for (let c = Math.floor((Math.min(z, ez) - pad) / H); c <= c1; c++) fn((a + 512) * 2048 + (c + 512));
  }

  /** What `ahead` met last: a wall that turns with its building knows its own directions (cos, sin); a door is not for climbing. */
  readonly met = { cos: 1, sin: 0, squared: false, door: false };
  private readonly near = new Set<object>();
  /**
   * The upright surface in front of a climber: how far along the level unit vector (dx, dz) something solid fills some
   * height between y0 and y1, `max` when nothing does. Walls, floors seen from the edge, posts, doors, the ground and the
   * rocks on it; inside the mountain, the rock of the cave. `half`: how far to each side it looks.
   */
  ahead(x: number, z: number, dx: number, dz: number, max: number, y0: number, y1: number, half = 0): number {
    const met = this.met, n = half > 0.15 ? 5 : half > 0 ? 3 : 1;
    met.squared = met.door = false; met.cos = 1; met.sin = 0;
    let best = max;
    if (this.under?.active) {
      for (let k = 0; k < Math.min(n, 3); k++) { const s = n === 1 ? 0 : (k - 1) * half; best = Math.min(best, this.under.ahead(x - dz * s, z + dx * s, dx, dz, best, y0, y1)); }
      return best;
    }
    for (let k = 0; k < n; k++) {
      const s = n === 1 ? 0 : (k / (n - 1) * 2 - 1) * half, ox = x - dz * s, oz = z + dx * s;
      const slab = (minX: number, maxX: number, minZ: number, maxZ: number) => {
        let t0 = 0, t1 = best;
        if (Math.abs(dx) < 1e-9) { if (ox < minX || ox > maxX) return; } else { const a = (minX - ox) / dx, b = (maxX - ox) / dx; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
        if (Math.abs(dz) < 1e-9) { if (oz < minZ || oz > maxZ) return; } else { const a = (minZ - oz) / dz, b = (maxZ - oz) / dz; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
        if (t0 <= t1 && t0 < best) { best = t0; met.squared = true; met.door = false; met.cos = 1; met.sin = 0; }
      };
      for (const p of this.platforms) if (p.y - SLAB < y1 && p.y > y0) slab(p.minX, p.maxX, p.minZ, p.maxZ);
      const decks = this.deckGrid.get(this.key(ox, oz));       // (listed a good metre beyond their edges)
      if (decks) for (const d of decks) if (d.solid) {
        const rx = ox - d.ax, rz = oz - d.az, along = rx * d.ux + rz * d.uz, across = rz * d.ux - rx * d.uz, da = dx * d.ux + dz * d.uz, dc = dz * d.ux - dx * d.uz;
        let t0 = 0, t1 = best;
        for (const [o, v, lo, hi] of [[along, da, -d.lapA, d.len + d.lapB], [across, dc, -d.half, d.half]]) {
          if (Math.abs(v) < 1e-9) { if (o < lo || o > hi) t1 = -1; } else { const a = (lo - o) / v, b = (hi - o) / v; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
        }
        if (t0 > t1 || t0 >= best || d.ya + (d.yb - d.ya) * Math.min(1, Math.max(0, (along + da * t0) / d.len)) <= y0) continue;
        best = t0; met.squared = true; met.door = false; met.cos = d.ux; met.sin = -d.uz;
      }
      this.near.clear();
      this.cells(ox, oz, ox + dx * max, oz + dz * max, 0, (key) => {
        const blocks = this.blockGrid.get(key), hulls = this.hullGrid.get(key);
        if (blocks) for (const b of blocks) if (!b.off && b.y0 < y1 && b.y1 > y0) slab(b.minX, b.maxX, b.minZ, b.maxZ);
        if (hulls) for (const h of hulls) if (!this.near.has(h)) {
          this.near.add(h);
          const t = hullAhead(h, ox, oz, dx, dz, best, y0, y1);
          if (t < best) { best = t; met.squared = true; met.door = false; met.cos = h.cos; met.sin = h.sin; }
        }
      });
      for (const l of this.leaves) {
        if (l.y0 >= y1 || l.y1 <= y0 || Math.abs(ox - l.ax) > max + 3 || Math.abs(oz - l.az) > max + 3) continue;
        const ex = l.bx - l.ax, ez = l.bz - l.az, den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-6) continue;
        const t = ((l.ax - ox) * ez - (l.az - oz) * ex) / den - l.half, u = ((l.ax - ox) * dz - (l.az - oz) * dx) / den;
        if (u >= 0 && u <= 1 && t > -2 * l.half && t < best) { best = Math.max(0, t); met.squared = false; met.door = true; }
      }
      if (this.terrainAt(ox + dx * best, oz + dz * best) > y0 || this.solidGrid.has(this.key(ox, oz)) || this.solidGrid.has(this.key(ox + dx * best, oz + dz * best)))
        for (let t = 0; t < best; t += 0.08) if (this.climbAt(ox + dx * t, oz + dz * t) > y0) { best = t; met.squared = met.door = false; break; }
    }
    return best;
  }

  /** Is there room for an upright body of radius r between the heights y0 and y1, clear of everything solid (the ground too)? */
  roomFor(x: number, z: number, r: number, y0: number, y1: number): boolean {
    if (this.under?.active) return this.under.roomFor(x, z, r, y0, y1);
    if (this.climbAt(x, z) > y0 + 0.02) return false;
    if (this.insideBuilt(x, z, r, y0, y1) > 0.005) return false;
    // (blocks are only listed for the cells they lie in, and the edge of the body may be over the next one)
    let free = true;
    const here = this.key(x, z);
    this.cells(x, z, x, z, r, (key) => {
      if (key === here || !free) return;
      const blocks = this.blockGrid.get(key);
      if (blocks) for (const b of blocks) if (!b.off && b.y0 < y1 && b.y1 > y0 && Math.hypot(Math.max(0, b.minX - x, x - b.maxX), Math.max(0, b.minZ - z, z - b.maxZ)) < r) { free = false; return; }
    });
    if (!free) return false;
    for (const l of this.leaves) {
      if (l.y0 >= y1 || l.y1 <= y0 || Math.abs(x - l.ax) > 3 || Math.abs(z - l.az) > 3) continue;
      this.leafSpot.x = x; this.leafSpot.z = z;
      if (l.push(this.leafSpot, r)) return false;
    }
    return true;
  }

  /** Is this spot under the open sky, or can the open sky be reached from it going straight out along (nx, nz), at most `max` away? */
  outdoors(x: number, z: number, nx: number, nz: number, y: number, max: number): boolean {
    for (let s = 0; s <= max; s += 0.3) {
      if (s > 0 && this.ahead(x + nx * (s - 0.3), z + nz * (s - 0.3), nx, nz, 0.3, y + 0.9, y + 1.4) < 0.3) return false;
      if (this.ceilingAt(x + nx * s, z + nz * s, 0.15, y) === Infinity) return true;
    }
    return false;
  }

  /** The lowest thing over the head of a body whose feet are at `feetY`: the underside of a floor, beam, roof or slab. Infinity in the open. */
  ceilingAt(x: number, z: number, radius: number, feetY: number): number {
    const from = feetY + 1.2;
    let low = Infinity;
    if (!this.under?.active) for (const p of this.platforms) {
      if (p.y - SLAB >= from && p.y - SLAB < low && x + radius > p.minX && x - radius < p.maxX && z + radius > p.minZ && z - radius < p.maxZ) low = p.y - SLAB;
    }
    const blocks = this.blockGrid.get(this.key(x, z));
    if (blocks) for (const b of blocks) {
      if (!b.off && b.y0 >= from && b.y0 < low && x + radius > b.minX && x - radius < b.maxX && z + radius > b.minZ && z - radius < b.maxZ) low = b.y0;
    }
    const hulls = this.hullGrid.get(this.key(x, z));
    if (hulls) for (const s of hulls) low = Math.min(low, hullCeiling(s, x, z, radius, from));
    if (this.movers.length) low = Math.min(low, this.moverCeiling(x, z, radius, feetY));
    return low;
  }

  /** How far one can see from `o` along the unit vector `dir`, at most `max`, before something built is in the way (not nets, cloth or walls that open by themselves; `glass` = false: nor panes marked `clear`). */
  sight(o: THREE.Vector3, dir: THREE.Vector3, max: number, glass = true): number {
    if (this.under?.active) return max;
    const H = World.HASH, ex = o.x + dir.x * max, ez = o.z + dir.z * max;
    for (let a = Math.floor(Math.min(o.x, ex) / H); a <= Math.floor(Math.max(o.x, ex) / H); a++) for (let c = Math.floor(Math.min(o.z, ez) / H); c <= Math.floor(Math.max(o.z, ez) / H); c++) {
      const list = this.blockGrid.get((a + 512) * 2048 + (c + 512));
      if (list) for (const b of list) if (!b.off && (glass || !b.clear)) {
        let t0 = 0, t1 = max;
        const cut = (from: number, d: number, lo: number, hi: number) => {
          if (Math.abs(d) < 1e-6) { if (from < lo || from > hi) t1 = -1; return; }
          const p = (lo - from) / d, q = (hi - from) / d;
          t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
        };
        cut(o.x, dir.x, b.minX, b.maxX); cut(o.y, dir.y, b.y0, b.y1); cut(o.z, dir.z, b.minZ, b.maxZ);
        if (t0 <= t1 && t0 < max) max = t0;
      }
    }
    const mx = o.x + dir.x * max / 2, my = o.y + dir.y * max / 2, mz = o.z + dir.z * max / 2;
    for (const s of this.hulls) {
      if (!s.camera || Math.hypot(s.x - mx, s.z - mz) > max / 2 + s.hull.radius * s.scale) continue;
      if (my - max / 2 > s.y + s.hull.maxY * s.scale || my + max / 2 < s.y + s.hull.minY * s.scale) continue;
      for (let d = 0.05; d < max; d += 0.06) if (hullAt(s, o.x + dir.x * d, o.y + dir.y * d, o.z + dir.z * d)) { max = d; break; }
    }
    return max;
  }

  private topOf(s: SolidInst, x: number, z: number): number {
    const dx = (x - s.x) * s.inv, dz = (z - s.z) * s.inv;
    const t = shapeTop(s.shape, dx * s.cos - dz * s.sin, dx * s.sin + dz * s.cos);
    return t === -Infinity ? t : s.y + t * s.sy;
  }

  /** Highest solid top at a point (-Infinity when there is none). */
  solidTopAt(x: number, z: number, cameraOnly = false): number {
    let top = -Infinity;
    if (this.under?.active) return top;
    const list = this.solidGrid.get(this.key(x, z));
    if (list) for (const s of list) {
      if (cameraOnly && !s.shape.camera) continue;
      const t = this.topOf(s, x, z);
      if (t > top) top = t;
    }
    return top;
  }

  /** Terrain or rock surface, whichever is higher. Used to keep the camera out of both. */
  surfaceAt(x: number, z: number): number {
    return Math.max(this.heightAt(x, z), this.solidTopAt(x, z, true));
  }

  // ---- for the camera. It can be on the other side of a cave mouth from the player, so it asks about its own place.
  /** Run a question against the island as it is outside, even while the player is underground. */
  private outside<T>(ask: () => T): T {
    const u = this.under;
    if (!u?.active) return ask();
    u.active = false;
    try { return ask(); } finally { u.active = true; }
  }
  /** Room round a camera at a point: metres to the rock of a passage it is in, or above the open ground; below 0 it is in the ground. */
  lensRoom(x: number, y: number, z: number): number {
    const air = this.under ? this.under.airAt(x, y, z) : -1;
    return air > 1.5 ? air : Math.max(air, y - this.outside(() => this.surfaceAt(x, z)));
  }
  /** The ground a camera at a point must stay above: the floor of the passage it is in, or the open ground. */
  lensFloor(x: number, y: number, z: number): number {
    if (this.under && this.under.airAt(x, y, z) > 0.1) return this.under.floorUnder(x, y, z);
    return this.outside(() => this.surfaceAt(x, z));
  }
  /** Level of the water at a camera, or -Infinity. */
  lensWater(x: number, y: number, z: number, time: number): number {
    if (this.under && this.under.airAt(x, y, z) > 0.1 && y < this.surfaceTerrainAt(x, z)) return this.under.levelAt(x, z, y);
    return this.outside(() => this.waterAt(x, z, time, y));
  }

  /** What a climber holds on to: terrain or the top of a rock, log or root, whichever is higher. Trunks and posts do not count. */
  climbAt(x: number, z: number): number {
    if (this.under?.active) return this.under.floorAt(x, z);
    let g = this.terrainAt(x, z);
    const list = this.solidGrid.get(this.key(x, z));
    if (list) for (const s of list) {
      const t = this.topOf(s, x, z);
      if (t > g && t < PILLAR) g = t;
    }
    return g;
  }

  /** Like normalAt, on the climbing surface. */
  climbNormalAt(x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const e = 0.8;
    out.set(this.climbAt(x - e, z) - this.climbAt(x + e, z), 2 * e, this.climbAt(x, z - e) - this.climbAt(x, z + e));
    return out.normalize();
  }

  /** Like steepAt, on the climbing surface, measured over `e` metres each way. */
  climbSteepAt(x: number, z: number, e: number): number {
    if (this.under?.active) return this.under.steepAt(x, z);
    const dx = this.climbAt(x + e, z) - this.climbAt(x - e, z), dz = this.climbAt(x, z + e) - this.climbAt(x, z - e);
    return (2 * e) / Math.hypot(dx, 2 * e, dz);
  }

  /** True when a standing body of this radius would be stopped here by something higher than a step. */
  blocked(x: number, z: number, radius: number, feetY: number): boolean {
    if (this.under?.active) return this.under.blocked(x, z, radius, feetY);
    const R = World.RING;
    for (let k = 0; k < R.length; k += 2) if (this.wallAt(x + R[k] * radius, z + R[k + 1] * radius, feetY)) return true;
    return this.touchHulls(x, z, radius, feetY) || this.atLeaf(x, z, radius * 0.85, feetY);
  }

  private leafSpot = { x: 0, z: 0 };
  /** Does a body standing here touch a door? `but`: not counting this one. */
  atLeaf(x: number, z: number, radius: number, feetY: number, but?: Leaf): boolean {
    for (const l of this.leaves) {
      if (l === but || !l.level(feetY) || Math.abs(x - l.ax) > 3 || Math.abs(z - l.az) > 3) continue;
      this.leafSpot.x = x; this.leafSpot.z = z;
      if (l.push(this.leafSpot, radius)) return true;
    }
    return false;
  }

  /** Can a door nudge somebody to this spot? */
  roomBeside(x: number, z: number, radius: number, feetY: number, door: Leaf): boolean {
    const R = World.RING;
    for (let k = 0; k < R.length; k += 2) if (this.wallAt(x + R[k] * radius, z + R[k + 1] * radius, feetY)) return false;
    return !this.touchHulls(x, z, radius, feetY) && !this.atLeaf(x, z, radius, feetY, door) && this.groundAt(x, z, feetY) > feetY - 0.6;
  }

  private touch = { x: 0, z: 0, depth: 0 };
  /** Does a body standing here touch a hull? The deepest contact is left in `touch`. */
  private touchHulls(x: number, z: number, radius: number, feetY: number): boolean {
    const hulls = this.hullGrid.get(this.key(x, z));
    if (!hulls) return false;
    const t = { x: 0, z: 0, depth: 0 }, best = this.touch;
    let tread = NaN;
    best.depth = 0;
    for (const s of hulls) if (hullTouch(s, x, z, radius - HULL_SLIM, (s.boards ? (tread = Number.isNaN(tread) ? this.treadBy(x, z, radius, feetY) : tread) : feetY) + STEP, feetY + HEAD, t) && t.depth > best.depth) { best.x = t.x; best.z = t.z; best.depth = t.depth; }
    return best.depth > 0;
  }

  /** Height of the walkway just around the feet: the next treads of a steep stair are no wall. */
  private treadBy(x: number, z: number, radius: number, feetY: number): number {
    const R = World.RING;
    let top = feetY;
    for (let k = 0; k < R.length; k += 2) top = Math.max(top, this.deckAt(x + R[k] * (radius + 0.12), z + R[k + 1] * (radius + 0.12), feetY));
    return top;
  }

  /** Keep a body out of the hulls: pushed out of the deepest contact, a few times over for corners, else back where it came from. */
  private resolveHulls(pos: THREE.Vector3, radius: number, feetY: number, prevX: number, prevZ: number): void {
    if (!this.hullGrid.has(this.key(pos.x, pos.z))) return;
    for (let k = 0; k < 6; k++) {
      if (!this.touchHulls(pos.x, pos.z, radius, feetY) || this.touch.depth < 0.002) return;
      pos.x += this.touch.x * this.touch.depth; pos.z += this.touch.z * this.touch.depth;
    }
    if (this.touchHulls(pos.x, pos.z, radius, feetY) && this.touch.depth > 0.01 && !this.touchHulls(prevX, prevZ, radius, feetY)) { pos.x = prevX; pos.z = prevZ; }
  }

  private rockHit = -Infinity;

  private wallAt(x: number, z: number, feetY: number, climbing = false): boolean {
    if (this.movers.length && this.moverWall(x, z, feetY)) return true;
    const blocks = this.blockGrid.get(this.key(x, z));
    if (blocks) for (const b of blocks) {
      if (!b.off && b.y1 > feetY + STEP && b.y0 < feetY + HEAD && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return true;
    }
    const list = this.solidGrid.get(this.key(x, z));
    if (!list) return false;
    // a step up from the feet, or from the terrain there when that is higher (on a slope the ground itself rises that much)
    const floor = Math.max(feetY, this.terrainAt(x, z)) + STEP;
    let hit = false;
    for (const s of list) {
      const t = this.topOf(s, x, z);
      if (t > floor && (!climbing || t >= PILLAR)) { hit = true; if (s.shape.rock && t > this.rockHit) this.rockHit = t; }
    }
    return hit;
  }

  /**
   * Keep a body of the given radius out of anything that stands more than a step above its feet.
   * Slides along the obstacle; falls back to the previous position when squeezed between two.
   * A climber (`climbing`) is only stopped by trunks, posts and buildings: rocks, logs and roots are part of what is climbed.
   * Returns the top of the highest rock that stopped it, or -Infinity.
   */
  resolveSolids(pos: THREE.Vector3, radius: number, feetY: number, prevX: number, prevZ: number, climbing = false): number {
    if (this.under?.active) { this.rockHit = -Infinity; this.under.resolve(pos, radius, feetY, prevX, prevZ, climbing); return -Infinity; }
    let beside = false;
    for (const l of this.leaves) if (Math.abs(pos.x - l.ax) < 3 && Math.abs(pos.z - l.az) < 3 && l.level(feetY) && l.push(pos, radius)) beside = true;
    const rock = this.resolveFixed(pos, radius, feetY, prevX, prevZ, climbing);
    // between a door and a wall: stay where one was, rather than being squeezed through either
    if (beside && this.atLeaf(pos.x, pos.z, radius - 0.03, feetY) && !this.atLeaf(prevX, prevZ, radius - 0.03, feetY)) { pos.x = prevX; pos.z = prevZ; }
    return rock;
  }

  private resolveFixed(pos: THREE.Vector3, radius: number, feetY: number, prevX: number, prevZ: number, climbing: boolean): number {
    if (!climbing) this.resolveHulls(pos, radius, feetY, prevX, prevZ);         // a climber's body is kept out of them by Player.clear
    this.rockHit = -Infinity;
    if (!this.solidGrid.size && !this.blockGrid.size && !this.movers.length) return -Infinity;
    const R = World.RING;
    for (let iter = 0; iter < 14; iter++) {
      let px = 0, pz = 0, hit = false;
      for (let k = 0; k < R.length; k += 2) {
        if (this.wallAt(pos.x + R[k] * radius, pos.z + R[k + 1] * radius, feetY, climbing)) { px -= R[k]; pz -= R[k + 1]; hit = true; }
      }
      if (!hit) return this.rockHit;
      const len = Math.hypot(px, pz);
      if (len < 0.2) break;
      pos.x += (px / len) * 0.025; pos.z += (pz / len) * 0.025;
    }
    const rock = this.rockHit;
    // still inside something: only step back if that actually frees us (never trap a player who started inside)
    let free = true;
    for (let k = 0; k < R.length && free; k += 2) free = !this.wallAt(prevX + R[k] * radius, prevZ + R[k + 1] * radius, feetY, climbing);
    if (free) { pos.x = prevX; pos.z = prevZ; return rock; }
    // already inside something (let go of a trunk, respawned in a rock): ease straight out of it
    const list = this.solidGrid.get(this.key(pos.x, pos.z));
    if (list) for (const s of list) {
      const t = this.topOf(s, pos.x, pos.z);
      if (t <= feetY + STEP || (climbing && t < PILLAR)) continue;
      let dx = pos.x - s.x, dz = pos.z - s.z;
      const l = Math.hypot(dx, dz);
      if (l < 1e-3) { dx = 1; dz = 0; } else { dx /= l; dz /= l; }
      pos.x += dx * 0.12; pos.z += dz * 0.12;
      break;
    }
    return rock;
  }

  /** Push a circle out of static colliders (tree trunks, boulders). Mutates pos. */
  resolveColliders(pos: THREE.Vector3, radius: number): void {
    if (this.under?.active) return;
    const H = World.HASH;
    const cx = Math.floor(pos.x / H), cz = Math.floor(pos.z / H);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const list = this.grid.get((cx + a + 512) * 2048 + (cz + b + 512));
      if (!list) continue;
      for (let k = 0; k < list.length; k += 3) {
        const dx = pos.x - list[k], dz = pos.z - list[k + 1], rr = list[k + 2] + radius;
        const d2 = dx * dx + dz * dz;
        if (d2 < rr * rr && d2 > 1e-6) {
          const d = Math.sqrt(d2), push = (rr - d) / d;
          pos.x += dx * push; pos.z += dz * push;
        }
      }
    }
  }
}
