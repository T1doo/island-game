import type { GameAssets } from '../core/Assets';
import { TYPES } from '../world/Vegetation';
import { BROOK } from '../world/Lake';
import { springBrook } from '../world/springs/ground';
import type { World } from '../world/World';

export type Surface = 'sand' | 'grass' | 'leaves' | 'dirt' | 'mud' | 'gravel' | 'pebble' | 'rock' | 'wood' | 'water';

/** What is under the feet at a point. */
export interface GroundProbe {
  surface: Surface;
  /** metres of water over the feet, 0 when dry */
  depth: number;
  /** 0..1: sand darkened by the last wave */
  wet: number;
  /** 0..1: how thick the lawn is here */
  lawn: number;
}

// what a placed model sounds like: soft plants are brushed through, twigs snap, rocks and logs are stood on
export const P_GRASS = 0, P_FERN = 1, P_BUSH = 2, P_TWIG = 3, P_ROCK = 4, P_WOOD = 5;
/** buildings with stone underfoot; every other floor that is drawn is made of boards */
const STONE_FLOORS = new Set(['stonePath', 'hexPavilion', 'bellTower', 'shrine', 'torii', 'stoneArch', 'dolmen', 'well']);
const KINDS: [RegExp, number, number, number][] = [
  // name pattern, kind, share of the model's footprint that counts, footprint when the model is missing
  [/^(bush|flowerBush|shrub|sapling)/, P_BUSH, 0.72, 0.9],
  [/^banana/, P_BUSH, 0.45, 0.8],
  [/^(fern|calathea|anthurium)/, P_FERN, 0.7, 0.5],
  [/^(flower|weed)/, P_GRASS, 0.8, 0.3],
  [/^branch/, P_TWIG, 0.75, 0.5],
  [/^(rock|cliff)/, P_ROCK, 1, 1.2],
  [/^(log|stump|driftwood)/, P_WOOD, 1, 0.8],
];

const CELL = 4;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const sstep = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/**
 * Reads the ground the way the terrain shader paints it (sand, lawn, leaf litter, dirt paths, pebbles, bare rock),
 * plus the things placed on it: decks, rocks and logs to stand on, and the plants a body pushes through.
 */
export class Ground {
  private readonly splat: Uint8ClampedArray; private readonly aux: Uint8ClampedArray; private readonly mapSize: number;
  // placed models: x, y, z, radius per instance, and the kind
  private px: Float32Array = new Float32Array(0); private py: Float32Array = new Float32Array(0); private pz: Float32Array = new Float32Array(0);
  private pr: Float32Array = new Float32Array(0); private pk: Uint8Array = new Uint8Array(0);
  private readonly cells = new Map<number, number[]>();
  private readonly streams: number[][][];

  constructor(private world: World, assets: GameAssets, plants?: Record<string, number[]>) {
    this.splat = assets.splat; this.aux = assets.aux; this.mapSize = assets.mapSize;
    // the part of the river that is on land, and the stream above the waterfall
    this.streams = [(world.meta.river ?? []).filter((p) => p[1] > -0.2), world.meta.upper ?? [], BROOK.map(([x, z, w]) => [x, world.terrainAt(x, z) + 0.24, z, w]), springBrook().map(([x, y, z, w]) => [x, y - 0.06, z, w])].filter((s) => s.length > 1);
    if (plants) this.indexPlants(assets, plants);
  }

  private indexPlants(assets: GameAssets, plants: Record<string, number[]>): void {
    let total = 0;
    const use: [number[], number, number][] = [];
    for (const [name, list] of Object.entries(plants)) {
      const kind = KINDS.find((k) => k[0].test(name));
      if (!kind) continue;
      // footprint of the model itself
      let r = 0;
      for (const part of assets.props.get(TYPES[name]?.asset ?? name) ?? []) {
        const g = part.lods[0];
        if (!g.boundingBox) g.computeBoundingBox();
        const b = g.boundingBox!;
        r = Math.max(r, -b.min.x, b.max.x, -b.min.z, b.max.z);
      }
      use.push([list, kind[1], (r > 0.05 ? r : kind[3]) * kind[2]]);
      total += list.length / 6;
    }
    this.px = new Float32Array(total); this.py = new Float32Array(total); this.pz = new Float32Array(total);
    this.pr = new Float32Array(total); this.pk = new Uint8Array(total);
    let n = 0;
    for (const [list, kind, radius] of use) for (let k = 0; k < list.length; k += 6, n++) {
      const x = list[k], z = list[k + 2], r = radius * list[k + 4];
      this.px[n] = x; this.py[n] = list[k + 1]; this.pz[n] = z; this.pr[n] = r; this.pk[n] = kind;
      for (let a = Math.floor((x - r) / CELL); a <= Math.floor((x + r) / CELL); a++) for (let b = Math.floor((z - r) / CELL); b <= Math.floor((z + r) / CELL); b++) {
        const key = (a + 2048) * 4096 + (b + 2048);
        let cell = this.cells.get(key);
        if (!cell) { cell = []; this.cells.set(key, cell); }
        cell.push(n);
      }
    }
  }

  kindOf(id: number): number { return this.pk[id]; }
  radiusOf(id: number): number { return this.pr[id]; }

  /** Soft plants and twigs whose footprint a body at this point is inside. Fills `out` with their ids. */
  touching(x: number, y: number, z: number, reach: number, out: number[]): number[] {
    out.length = 0;
    const cell = this.cells.get((Math.floor(x / CELL) + 2048) * 4096 + (Math.floor(z / CELL) + 2048));
    if (cell) for (const id of cell) {
      if (this.pk[id] > P_TWIG) continue;
      const r = this.pr[id] + reach, dx = this.px[id] - x, dz = this.pz[id] - z;
      if (dx * dx + dz * dz < r * r && y - this.py[id] > -1 && y - this.py[id] < 1.2) out.push(id);
    }
    return out;
  }

  /** Is the rock or log under the feet stone or wood? */
  private solidKind(x: number, z: number): number {
    let best = 1.5, kind = P_ROCK;
    const cell = this.cells.get((Math.floor(x / CELL) + 2048) * 4096 + (Math.floor(z / CELL) + 2048));
    if (cell) for (const id of cell) {
      if (this.pk[id] < P_ROCK) continue;
      const d = Math.hypot(this.px[id] - x, this.pz[id] - z) / this.pr[id];
      if (d < best) { best = d; kind = this.pk[id]; }
    }
    return kind;
  }

  private mapAt(data: Uint8ClampedArray, x: number, z: number, ch: number): number {
    const s = this.mapSize, w = this.world;
    const i = clamp(((x + w.half) / w.size * s) | 0, 0, s - 1), j = clamp(((z + w.half) / w.size * s) | 0, 0, s - 1);
    return data[(j * s + i) * 4 + ch] / 255;
  }

  /** Surface height of the stream at a point, or -Infinity away from one. `margin` widens the search onto the banks. */
  streamAt(x: number, z: number, margin = 0): number {
    let best = Infinity, level = -Infinity;
    for (const pts of this.streams) for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k], b = pts[k + 1];
      const abx = b[0] - a[0], abz = b[2] - a[2];
      const t = clamp(((x - a[0]) * abx + (z - a[2]) * abz) / (abx * abx + abz * abz || 1), 0, 1);
      const d = Math.hypot(a[0] + abx * t - x, a[2] + abz * t - z) - ((a[3] + (b[3] - a[3]) * t) / 2 + 0.7 + margin);
      if (d < 0 && d < best) { best = d; level = a[1] + (b[1] - a[1]) * t + 0.06; }
    }
    return level;
  }

  /** Water surface over a point: sea, pool or stream. */
  waterAt(x: number, z: number, time: number): number {
    return Math.max(this.world.waterAt(x, z, time), this.streamAt(x, z));
  }

  /** What the feet are on. feetY tells decks, rocks and shallow water apart from the terrain below. */
  probe(x: number, z: number, feetY: number, time: number, out: GroundProbe = { surface: 'grass', depth: 0, wet: 0, lawn: 0 }): GroundProbe {
    const w = this.world, h = w.heightAt(x, z);
    out.depth = 0; out.wet = 0; out.lawn = 0;
    if (w.under?.active) {        // in the cave: grit on rock, or its lakes; nothing of what grows on the mountain above
      out.depth = Math.max(0, w.under.waterAt(x, z) - feetY);
      out.surface = out.depth > 0.03 ? 'water' : 'gravel';
      return out;
    }
    // ---- standing on something built or placed
    if (w.groundAt(x, z, feetY) > h + 0.05 && feetY > h + 0.05) {
      for (const p of w.platforms) if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ && Math.abs(feetY - p.y) < 0.5) { out.surface = 'wood'; return out; }
      if (w.aboard(x, feetY, z)) { out.surface = 'wood'; return out; }
      if (w.deckAt(x, z, feetY) > feetY - 0.12 && w.onBoards) { out.surface = 'wood'; return out; }
      const hull = w.hullUnder(x, z, feetY);
      if (hull) { out.surface = STONE_FLOORS.has(hull) ? 'rock' : 'wood'; return out; }
      out.surface = this.solidKind(x, z) === P_WOOD ? 'wood' : 'rock';
      return out;
    }
    // ---- wading
    const water = w.aboard(x, feetY, z) || w.dryRoom(x, feetY + 0.1, z) ? -Infinity : this.waterAt(x, z, time);
    out.depth = Math.max(0, water - feetY);
    const stream = out.depth > 0 && water > this.world.waterAt(x, z, time);
    // ankle-deep in the stream the stones of its bed are still what is heard
    if (out.depth > (stream ? 0.3 : 0.1)) { out.surface = 'water'; return out; }
    if (stream) { out.surface = 'pebble'; return out; }

    // ---- the terrain's own layers, with the same rules as the terrain shader
    const r = this.mapAt(this.splat, x, z, 0), g = this.mapAt(this.splat, x, z, 1), b = this.mapAt(this.splat, x, z, 2);
    const shade = this.mapAt(this.aux, x, z, 2);
    const ny = w.steepAt(x, z);
    let rock = Math.max(sstep(0.3, 0.7, b), 1 - sstep(0.71, 0.79, ny));
    const sand = sstep(0.3, 0.7, r) * (1 - rock);
    const dirt = sstep(0.42, 0.8, g) * (1 - rock) * (1 - sand);
    const green = Math.max(0, 1 - sand - dirt - rock);
    const litter = green * sstep(0.22, 0.6, shade + g * 0.9), grass = green - litter;
    const loose = rock * sstep(0.86, 0.96, ny) * (1 - sstep(100, 135, feetY));
    rock -= loose;
    const m = Math.max(sand, dirt, grass, litter, loose, rock);
    out.lawn = h > 0.7 ? sstep(0.3, 0.75, 1 - r - 1.5 * g - 1.7 * b) * (1 - shade * 0.6) * sstep(0.73, 0.82, ny) : 0;

    // fresh water close by: the pool's rim and the stream's banks
    const pool = w.meta.landmarks.pool;
    const byPool = Math.hypot(x - pool.x, z - pool.z) < pool.r + 7 && feetY - pool.level < 0.55;
    const bank = byPool ? pool.level : this.streamAt(x, z, 1.6);
    const damp = bank > -Infinity && feetY - bank < 0.55;
    const bySea = h < 1.6 && water > -Infinity;

    if (m === rock) out.surface = 'rock';
    else if (m === loose) out.surface = damp || bySea ? 'pebble' : 'gravel';
    else if (m === sand) {
      out.surface = 'sand';
      if (bySea) out.wet = 1 - sstep(0.12, 0.7, feetY - Math.max(water, 0));
    } else if (damp) out.surface = 'mud';
    // where rock breaks up into soil there is rubble underfoot
    else if (rock + loose > 0.26) out.surface = 'gravel';
    else out.surface = m === dirt ? 'dirt' : m === litter ? 'leaves' : 'grass';
    if (out.surface !== 'grass') out.lawn *= 0.5;
    return out;
  }
}
