import * as THREE from 'three';
import type { GameAssets, PropPart } from '../core/Assets';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../render/materials';
import { sharedLayers } from '../sea/stone';
import { melt } from '../render/melt';
import { thinCards } from './thinCards';
import type { World } from './World';

export interface TypeDef {
  asset: string;              // model name (the first variant when there are several)
  variants?: string[];        // models picked at random per instance; each also gets its own TYPES entry for collision
  tint2?: number;             // material colour multiplier (scanned assets)
  bark?: 'jungle' | 'palm';   // photographed bark for the trunk
  atlas?: 'blossom';          // picture of its twig cards when it is not the ordinary one (leaves2)
  climb?: false;              // has a trunk, but not one to climb
  foot?: number;              // radius of the root flare in metres at scale 1 (see the footing rule in the placement loop)
  lod1At: number;        // distance where LOD1 takes over (0 = no LOD1)
  lod2At?: number;       // distance where the simplest model takes over, for the models that have a third one
  cullAt: number;        // distance where the cell is hidden (0 = never)
  collider: number;      // trunk radius at scale 1 (0 = walk-through)
  sink: number;          // metres pushed into the ground
  shadow: boolean;
  /** its shadow is always cast by the simple far model: for plants whose near model is all fine detail */
  plainShade?: true;
  tint: number;          // per-instance colour variation
  windAmp: number;
  yScale?: [number, number];
  /** stands at exactly the size it is modelled in */
  exact?: true;
}

export const TYPES: Record<string, TypeDef> = {
  palm: { bark: 'palm', asset: 'palm', lod1At: 105, cullAt: 0, collider: 0.36, sink: 0.1, shadow: true, tint: 0.14, windAmp: 1 },
  palmB: { bark: 'palm', asset: 'palmB', lod1At: 105, cullAt: 0, collider: 0.34, sink: 0.1, shadow: true, tint: 0.14, windAmp: 1 },
  treeA: { bark: 'jungle', asset: 'treeA', foot: 0.8, lod1At: 75, lod2At: 230, cullAt: 0, collider: 0.5, sink: 0.25, shadow: true, tint: 0.2, windAmp: 0.8 },
  treeB: { bark: 'jungle', asset: 'treeB', foot: 0.75, lod1At: 75, lod2At: 230, cullAt: 0, collider: 0.45, sink: 0.25, shadow: true, tint: 0.2, windAmp: 0.8 },
  treeC: { bark: 'jungle', asset: 'treeC', foot: 2.0, lod1At: 95, lod2At: 270, cullAt: 0, collider: 1.1, sink: 0.3, shadow: true, tint: 0.16, windAmp: 0.7 },
  banana: { asset: 'banana', lod1At: 70, cullAt: 260, collider: 0.22, sink: 0.05, shadow: true, tint: 0.16, windAmp: 0.6 },
  bush: { asset: 'bush', lod1At: 70, cullAt: 210, collider: 0, sink: 0.12, shadow: true, tint: 0.22, windAmp: 0.35 },
  flowerBush: { asset: 'flowerBush', lod1At: 70, cullAt: 190, collider: 0, sink: 0.1, shadow: true, tint: 0.12, windAmp: 0.35 },
  fern: { asset: 'fernA', variants: ['fernA', 'fernB', 'fernC', 'fernD'], lod1At: 28, cullAt: 95, collider: 0, sink: 0.04, shadow: false, tint: 0.2, windAmp: 0.4 },
  rockA: { asset: 'rockS1', variants: ['rockS1', 'rockS2', 'rockS3'], lod1At: 45, cullAt: 170, collider: 0, sink: 0.08, shadow: true, tint: 0.12, windAmp: 0 },
  rockB: { asset: 'rockM1', variants: ['rockM1', 'rockM2', 'rockM3', 'rockM4'], lod1At: 80, cullAt: 420, collider: 1.05, sink: 0.3, shadow: true, tint: 0.12, windAmp: 0 },
  rockC: { asset: 'rockL1', variants: ['rockL1', 'rockL2', 'rockL3'], lod1At: 150, cullAt: 0, collider: 2.6, sink: 1.0, shadow: true, tint: 0.1, windAmp: 0 },
  tropic: { asset: 'calatheaA', variants: ['calatheaA', 'calatheaB', 'calatheaC', 'anthuriumA', 'anthuriumB', 'anthuriumC'], lod1At: 26, cullAt: 85, collider: 0, sink: 0.02, shadow: false, tint: 0.12, windAmp: 0.35 },
  shrub: { asset: 'shrubA', variants: ['shrubA', 'shrubB', 'shrubC'], lod1At: 45, cullAt: 200, collider: 0, sink: 0.05, shadow: true, tint: 0.14, windAmp: 0.4 },
  sapling: { asset: 'saplingA', variants: ['saplingA', 'saplingB'], lod1At: 55, cullAt: 240, collider: 0.1, sink: 0.05, shadow: true, tint: 0.12, windAmp: 0.5 },
  flower: { tint2: 0xffffff, asset: 'flowerA', variants: ['flowerA', 'flowerB', 'flowerC', 'flowerD', 'flowerE'], lod1At: 14, cullAt: 48, collider: 0, sink: 0.0, shadow: false, tint: 0.08, windAmp: 0.5 },
  weed: { asset: 'weedA', variants: ['weedA', 'weedB'], lod1At: 14, cullAt: 50, collider: 0, sink: 0.0, shadow: false, tint: 0.12, windAmp: 0.4 },
  stump: { asset: 'stumpA', lod1At: 40, cullAt: 170, collider: 0.6, sink: 0.05, shadow: true, tint: 0.1, windAmp: 0 },
  log: { asset: 'logA', lod1At: 50, cullAt: 200, collider: 0, sink: 0.12, shadow: true, tint: 0.1, windAmp: 0 },
  branch: { asset: 'branchA', lod1At: 20, cullAt: 60, collider: 0, sink: 0.02, shadow: false, tint: 0.1, windAmp: 0 },
  conch: { asset: 'conch', lod1At: 12, cullAt: 45, collider: 0, sink: 0.0, shadow: false, tint: 0.06, windAmp: 0 },
  // boulder outcrops on the steep faces: the same closed boulders as rockC, bedded to the waist in the slope
  cliff: { asset: 'rockL1', variants: ['rockL1', 'rockL2', 'rockL3'], lod1At: 150, cullAt: 0, collider: 2.6, sink: 0, shadow: true, tint: 0.1, windAmp: 0 },
  // the same in the bank of the forest lake, which is steeper: bedded deeper
  crag: { asset: 'rockL1', variants: ['rockL1', 'rockL2', 'rockL3'], lod1At: 110, cullAt: 320, collider: 2.6, sink: 0, shadow: true, tint: 0.1, windAmp: 0 },
  driftwood: { asset: 'driftwood', lod1At: 0, cullAt: 170, collider: 0, sink: 0.03, shadow: true, tint: 0.1, windAmp: 0 },
  // the mangroves of 红树湾 (tools/blender/forest_mangrove.py, planted by mangrove/ground.ts); a canoe slides off their roots
  mangroveA: { bark: 'jungle', asset: 'mangroveA', lod1At: 22, lod2At: 70, cullAt: 0, collider: 1.05, sink: 0.12, shadow: true, plainShade: true, tint: 0.12, windAmp: 0.5, climb: false },
  mangroveB: { bark: 'jungle', asset: 'mangroveB', lod1At: 24, lod2At: 65, cullAt: 0, collider: 0.8, sink: 0.12, shadow: true, plainShade: true, tint: 0.14, windAmp: 0.5, climb: false },
  mangroveC: { bark: 'jungle', asset: 'mangroveC', lod1At: 20, lod2At: 55, cullAt: 0, collider: 0.45, sink: 0.1, shadow: true, plainShade: true, tint: 0.16, windAmp: 0.4, climb: false },
  // the western rainforest (tools/blender/forest_plants.py, planted by West.ts)
  flameTree: { bark: 'jungle', atlas: 'blossom', asset: 'flameTree', foot: 0.6, lod1At: 90, cullAt: 0, collider: 0.4, sink: 0.12, shadow: true, tint: 0.08, windAmp: 0.8 },
  goldTree: { bark: 'jungle', atlas: 'blossom', asset: 'goldTree', foot: 0.45, lod1At: 90, cullAt: 0, collider: 0.3, sink: 0.12, shadow: true, tint: 0.07, windAmp: 0.8 },
  // the old flame tree of 凤凰花谷 whose limb carries the swing (tools/blender/forest_phoenix.py): never stretched, or the swing would hang beside its limb
  phoenixTree: { bark: 'jungle', atlas: 'blossom', asset: 'phoenixTree', exact: true, lod1At: 60, cullAt: 420, collider: 1, sink: 0.15, shadow: true, tint: 0, windAmp: 0.8 },
  violetTree: { bark: 'jungle', atlas: 'blossom', asset: 'violetTree', foot: 0.5, lod1At: 90, cullAt: 0, collider: 0.34, sink: 0.12, shadow: true, tint: 0.08, windAmp: 0.8 },
  pinkTree: { bark: 'jungle', atlas: 'blossom', asset: 'pinkTree', foot: 0.5, lod1At: 80, cullAt: 0, collider: 0.4, sink: 0.12, shadow: true, tint: 0.07, windAmp: 0.8, climb: false },
  plumeria: { bark: 'jungle', atlas: 'blossom', asset: 'plumeria', foot: 0.3, lod1At: 60, cullAt: 0, collider: 0.25, sink: 0.12, shadow: true, tint: 0.08, windAmp: 0.6, climb: false },
  bougain: { atlas: 'blossom', asset: 'bougain', lod1At: 45, cullAt: 230, collider: 0, sink: 0.1, shadow: true, plainShade: true, tint: 0.14, windAmp: 0.35 },
  bambooA: { atlas: 'blossom', asset: 'bambooA', lod1At: 42, cullAt: 0, collider: 0.9, sink: 0.05, shadow: true, plainShade: true, tint: 0.12, windAmp: 1, climb: false },
  bambooB: { atlas: 'blossom', asset: 'bambooB', lod1At: 42, cullAt: 0, collider: 0.65, sink: 0.05, shadow: true, plainShade: true, tint: 0.14, windAmp: 1, climb: false },
  treeFern: { asset: 'treeFern', lod1At: 45, cullAt: 280, collider: 0.22, sink: 0.05, shadow: true, plainShade: true, tint: 0.14, windAmp: 0.6, climb: false },
  treeFernB: { asset: 'treeFernB', lod1At: 45, cullAt: 260, collider: 0.22, sink: 0.05, shadow: true, plainShade: true, tint: 0.14, windAmp: 0.6, climb: false },
  traveller: { asset: 'traveller', lod1At: 60, cullAt: 330, collider: 0.25, sink: 0.05, shadow: true, plainShade: true, tint: 0.1, windAmp: 0.6, climb: false },
  heliconia: { asset: 'heliconia', lod1At: 32, cullAt: 150, collider: 0, sink: 0.02, shadow: false, tint: 0.12, windAmp: 0.5 },
  bloomPoppy: { asset: 'bloomPoppy', lod1At: 20, cullAt: 150, collider: 0, sink: 0, shadow: false, tint: 0.1, windAmp: 0.8 },
  bloomLavender: { asset: 'bloomLavender', lod1At: 20, cullAt: 150, collider: 0, sink: 0, shadow: false, tint: 0.1, windAmp: 0.8 },
  bloomDaisy: { asset: 'bloomDaisy', lod1At: 20, cullAt: 140, collider: 0, sink: 0, shadow: false, tint: 0.1, windAmp: 0.8 },
  bloomCosmos: { asset: 'bloomCosmos', lod1At: 20, cullAt: 150, collider: 0, sink: 0, shadow: false, tint: 0.1, windAmp: 0.8 },
  bloomSun: { asset: 'bloomSun', lod1At: 20, cullAt: 190, collider: 0, sink: 0, shadow: false, tint: 0.1, windAmp: 0.8 },
  flowerArch: { atlas: 'blossom', asset: 'flowerArch', lod1At: 60, cullAt: 300, collider: 0.1, sink: 0, shadow: true, tint: 0, windAmp: 0.3, climb: false },
};
// every variant is also a type of its own, so collision shapes and interactions can look it up by name
for (const def of Object.values(TYPES)) for (const v of def.variants ?? []) if (!TYPES[v]) TYPES[v] = { ...def, asset: v, variants: undefined };

const CELL = 100;
/** Plants are sorted into squares of ground this wide; a square is drawn in full, simplified or left out as a whole. */
const SQUARE = 16;
/** Small plants keep casting shadows out to this distance even after they have switched to their far model. */
const SHADOW_NEAR = 90;
/** Big things keep further away from cleared ground (World.keepClear): their footprint is wider than their origin. */
const CLEAR_MARGIN: Record<string, number> = { rockB: 1.2, rockC: 3, cliff: 3, crag: 1.6, treeC: 1.6, treeA: 0.6, treeB: 0.6, palm: 0.3, palmB: 0.3, log: 1, stump: 0.5, flameTree: 1, goldTree: 0.8, violetTree: 0.9, pinkTree: 0.9, plumeria: 0.5, bambooA: 1, bambooB: 0.8, traveller: 0.6, treeFern: 0.4, treeFernB: 0.4, bougain: 0.5 };

/** Moves a giant whose buttress roots would lie across a path straight back from it, until its middle is `room` metres away. */
function offThePaths(paths: { pts: number[][] }[], x: number, z: number, room: number): [number, number] {
  for (let pass = 0; pass < 3; pass++) {        // more than once: at a fork the next path may be close as well
    let near = room, nx = 0, nz = 0;
    for (const p of paths) for (let i = 1; i < p.pts.length; i++) {
      const [ax, , az] = p.pts[i - 1], bx = p.pts[i][0], bz = p.pts[i][2];
      if (Math.min(ax, bx) - room > x || Math.max(ax, bx) + room < x || Math.min(az, bz) - room > z || Math.max(az, bz) + room < z) continue;
      const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const ox = x - ax - dx * t, oz = z - az - dz * t, d = Math.hypot(ox, oz);
      if (d < near) { near = d; nx = d > 0.01 ? ox / d : -dz / (Math.hypot(dx, dz) || 1); nz = d > 0.01 ? oz / d : dx / (Math.hypot(dx, dz) || 1); }
    }
    if (near >= room) break;
    x += nx * (room - near + 0.05); z += nz * (room - near + 0.05);
  }
  return [x, z];
}

/** Low growth that disappears under a floor that is built over it. */
/** Still dealt out, so that everything after them stays where it is, but no longer shown: what the sea leaves is laid along the tide line by Strand.ts. */
const RETIRED = new Set(['driftwood', 'conch']);
const LOW = new Set(['bush', 'flowerBush', 'fern', 'tropic', 'shrub', 'flower', 'weed', 'branch', 'conch', 'rockA', 'heliconia', 'bougain', 'bloomPoppy', 'bloomLavender', 'bloomDaisy', 'bloomCosmos', 'bloomSun']);

/** The plants of one model that the bake put in one 100 m cell, as the placement loop made them. */
interface Raw { type: string; name: string; key: string; def: TypeDef; parts: PropPart[]; matrices: Float32Array; colors: Float32Array; first: number; count: number }
/** One level of detail of one model, either for the view or for the shadow map: its meshes share one set of instance buffers. */
interface DrawSet {
  meshes: THREE.InstancedMesh[];
  matrix: THREE.InstancedBufferAttribute; color: THREE.InstancedBufferAttribute | null; fruit: THREE.InstancedBufferAttribute | null;
  list: Int32Array; n: number;          // the squares chosen this frame …
  held: Int32Array; heldN: number;      // … and the ones the buffers hold
}
/** Every plant of one model, ordered by square: group g is the plants [starts[g], starts[g + 1]). */
interface Batch {
  def: TypeDef; matrices: Float32Array; colors: Float32Array; fruit: Float32Array | null; starts: number[];
  view: DrawSet[]; shadow: DrawSet[]; dirty: boolean; fade: THREE.IUniform<number>;
  /** low plants without a trunk: a house may be built over them (see clearUnder) */
  low: boolean;
}
/** Sixty-four squares in one: most of the island is out of view, and is passed over a block at a time. */
interface Block { sphere: THREE.Sphere; seen: boolean; lit: boolean }
interface Square { box: THREE.Box3; sphere: THREE.Sphere; groups: Int32Array; d: number; block: Block }   // groups: [batch, group, batch, group, …]; d: distance at the last sort

export class Vegetation {
  readonly group = new THREE.Group();
  /**
   * What casts the plants' shadows. It is a separate set from what is in view (a tree behind the camera still shades
   * the ground in front), so it is only switched on while the shadow map is drawn: see Game.
   */
  readonly casters = new THREE.Group();
  /** Beyond this distance from the camera a plant's shadow is cast by its simpler model. */
  shadowLodAt = 45;
  /** Instances copied into the draw buffers so far (performance counter). */
  uploads = 0;
  private batches: Batch[] = [];
  private squares: Square[] = [];
  private blocks: Block[] = [];
  private sortedAt = new THREE.Vector3(1e9, 0, 0);
  private fades = new Map<string, THREE.IUniform<number>>();
  private thin = new Map<THREE.BufferGeometry, THREE.BufferGeometry | null>();
  private materials = new Map<string, { mat: THREE.Material; depth: THREE.MeshDepthMaterial }>();
  drawDistanceScale = 1;
  /** Every placed instance per type as [x, baseY, z, rot, scale, yScale, ...]; used for collision and interactions. */
  readonly instances: Record<string, number[]> = {};
  /** [tiltX, tiltZ] per instance, in the same order as `instances`: how far the model leans with the slope (collision needs it). */
  readonly tilts: Record<string, number[]> = {};
  /**
   * For plants whose fruit can be picked (their geometry carries `aPiece`, see game/Fruit.ts): where each instance's
   * share of fruit lives, in the same order as `instances`. Change it with setFruit.
   */
  private fruitSlots: Record<string, { batch: Batch; at: number }[]> = {};

  constructor(private world: World, private assets: GameAssets) {
    const buckets = new Map<string, Map<string, number[]>>(); // cellKey → type → [x,z,rot,scale...]
    const bucket = (type: string, x: number, z: number, rot: number, scale: number) => {
      const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
      if (!buckets.has(key)) buckets.set(key, new Map());
      const m = buckets.get(key)!;
      if (!m.has(type)) m.set(type, []);
      m.get(type)!.push(x, z, rot, scale);
    };
    for (const [type, info] of Object.entries(assets.meta.veg)) {
      if (!TYPES[type]) continue;
      const start = info.offset / 4;
      for (let k = 0; k < info.count; k++) {
        const scale = assets.veg[start + k * 4 + 3];
        const [x, z] = type === 'treeC' ? offThePaths(assets.meta.paths, assets.veg[start + k * 4], assets.veg[start + k * 4 + 1], 1.1 + 2.3 * scale) : [assets.veg[start + k * 4], assets.veg[start + k * 4 + 1]];
        if (world.isClear(x, z, CLEAR_MARGIN[type] ?? 0)) continue;       // boards, bridges and buildings stand here
        if (world.opened && !LOW.has(type) && world.opened(x, z, type, scale)) continue;
        if (world.builtOver && !LOW.has(type) && world.builtOver(x, z)) continue;       // so does a house of the player's own
        bucket(type, x, z, assets.veg[start + k * 4 + 2], scale);
      }
    }
    // the islands off the bay come last: their squares hold nothing else, so every plant of the big island keeps its dice
    for (const [type, list] of Object.entries(assets.isles.veg)) if (TYPES[type]) for (let k = 0; k < list.length; k += 4) {
      if (!world.isClear(list[k], list[k + 1], CLEAR_MARGIN[type] ?? 0)) bucket(type, list[k], list[k + 1], list[k + 2], list[k + 3]);
    }
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const normal = new THREE.Vector3();
    let seed = 12345;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

    const raws: Raw[] = [];
    for (const types of buckets.values()) {
      for (const [type, all] of types) {
        const def = TYPES[type];
        const names = def.variants ?? [def.asset];
        // split the instances between the available variants
        const lists: number[][] = names.map(() => []);
        for (let k = 0; k < all.length; k += 4) {
          const v = names.length === 1 ? 0 : Math.floor(rand() * names.length) % names.length;
          lists[v].push(all[k], all[k + 1], all[k + 2], all[k + 3]);
        }
        names.forEach((name, vi) => {
          const list = lists[vi];
          const parts = assets.props.get(name);
          if (!parts || !list.length) return;
          const count = list.length / 4;
          const first = (this.instances[names.length > 1 ? name : type]?.length ?? 0) / 6;      // index of this batch's first instance
          const matrices = new Float32Array(count * 16);
          const colors = new Float32Array(count * 3);
          const isRock = type.startsWith('rock');
          for (let k = 0; k < count; k++) {
            const x = list[k * 4], z = list[k * 4 + 1], rot = list[k * 4 + 2], sc = list[k * 4 + 3];
            let y = world.heightAt(x, z);
            if (isRock && y < 0.3) y = Math.max(y, -1.2 * sc);
            if (def.foot) {
              // a wide root flare on a slope: stand the tree at the low side of its footprint, so the flare never overhangs
              let low = y;
              for (let a = 0; a < 8; a++) low = Math.min(low, world.heightAt(x + Math.cos(a * 0.785) * def.foot * sc, z + Math.sin(a * 0.785) * def.foot * sc));
              y += (low - y) * 0.85;
            }
            dummy.position.set(x, y - def.sink * sc, z);
            dummy.rotation.set(0, rot, 0);
            const free = isRock ? 0.85 + rand() * 0.35 : 0.92 + rand() * 0.2, ys = def.exact ? 1 : free;
            dummy.scale.set(sc, sc * ys, sc);
            if (type === 'cliff' || type === 'crag') {
              // boulder outcrop: leans with the slope and is bedded deep, so no side of it ever hangs in the air
              world.normalAt(x, z, normal);
              const bs = sc * 0.85, into = type === 'crag' ? 1.55 : 0.8;
              dummy.position.set(x - normal.x * into * bs, y - (0.75 + 1.3 * (1 - normal.y)) * bs, z - normal.z * into * bs);
              dummy.rotation.set(Math.atan2(normal.z, normal.y) * 0.45, rot, -Math.atan2(normal.x, normal.y) * 0.45, 'YXZ');
              dummy.scale.set(bs, bs * (0.85 + rand() * 0.4), bs);
            } else if (type === 'driftwood' || type === 'log' || type === 'branch' || type === 'conch' || isRock) {       // lie along the slope
              world.normalAt(x, z, normal);
              const f = type === 'rockC' ? 0.35 : 0.8;
              // on a steep bank a rock is bedded deeper, so its downhill side does not hang in the air
              if (isRock) dummy.position.y -= (1 - normal.y) * (type === 'rockC' ? 1.2 : type === 'rockB' ? 0.5 : 0.3) * sc;
              dummy.rotation.set(Math.atan2(normal.z, normal.y) * f, rot, -Math.atan2(normal.x, normal.y) * f, 'YXZ');
            }
            dummy.updateMatrix();
            dummy.matrix.toArray(matrices, k * 16);
            const v = 1 - def.tint + rand() * def.tint * 2;
            color.setRGB(v * (1 + (rand() - 0.5) * def.tint), v, v * (1 + (rand() - 0.5) * def.tint * 1.4));
            color.toArray(colors, k * 3);
            if (RETIRED.has(type)) continue;
            // [x, baseY, z, rot, scale, yScale] under the model's own name: collision and interactions read these
            (this.instances[names.length > 1 ? name : type] ??= []).push(dummy.position.x, dummy.position.y, dummy.position.z, rot, dummy.scale.x, dummy.scale.y / dummy.scale.x);
            (this.tilts[names.length > 1 ? name : type] ??= []).push(dummy.rotation.x, dummy.rotation.z);
          }
          raws.push({ type, name, key: names.length > 1 ? name : type, def, parts, matrices, colors, first, count });
        });
      }
    }
    this.build(raws.filter((r) => !RETIRED.has(r.type)));
  }

  /**
   * Sorts every plant into squares of ground and gives each model one set of instanced meshes for the whole island.
   * `update` then fills those meshes each frame with the squares that are in view (or in reach of the shadow map), so
   * the number of draw calls depends on how many different models are on screen, not on how much ground is.
   */
  private build(raws: Raw[]): void {
    const byModel = new Map<string, Raw[]>();
    for (const r of raws) { const k = `${r.type}/${r.name}`; if (!byModel.has(k)) byModel.set(k, []); byModel.get(k)!.push(r); }
    const squares = new Map<number, { box: THREE.Box3; groups: number[] }>();
    const m4 = new THREE.Matrix4(), sphere = new THREE.Sphere(), box = new THREE.Box3();
    for (const list of byModel.values()) {
      const { def, parts, key } = list[0];
      const total = list.reduce((n, r) => n + r.count, 0);
      // the model's own bounds, to know how far each plant reaches out of its square
      const local = new THREE.Box3();
      for (const part of parts) local.union(part.lods[0].boundingBox!);
      const localSphere = local.getBoundingSphere(new THREE.Sphere());
      localSphere.radius += 0.6;                                     // sway in the wind
      // order the plants by square
      const order: { r: Raw; k: number; sq: number }[] = [];
      for (const r of list) for (let k = 0; k < r.count; k++) {
        const sx = Math.floor(r.matrices[k * 16 + 12] / SQUARE) + 512, sz = Math.floor(r.matrices[k * 16 + 14] / SQUARE) + 512;
        order.push({ r, k, sq: sx * 1024 + sz });
      }
      order.sort((p, q) => p.sq - q.sq);
      const fruity = parts.some((part) => part.lods[0].getAttribute('aPiece'));
      const batch: Batch = {
        def, matrices: new Float32Array(total * 16), colors: new Float32Array(total * 3), fruit: fruity ? new Float32Array(total).fill(1) : null,
        starts: [], view: [], shadow: [], dirty: true, fade: this.fadeFor(list[0].type, def), low: LOW.has(list[0].type),
      };
      const index = this.batches.push(batch) - 1;
      const slots = fruity ? (this.fruitSlots[key] ??= []) : null;
      let last = -1;
      order.forEach((o, at) => {
        batch.matrices.set(o.r.matrices.subarray(o.k * 16, o.k * 16 + 16), at * 16);
        batch.colors.set(o.r.colors.subarray(o.k * 3, o.k * 3 + 3), at * 3);
        if (slots) slots[o.r.first + o.k] = { batch, at };
        if (o.sq !== last) {
          last = o.sq;
          if (!squares.has(o.sq)) squares.set(o.sq, { box: new THREE.Box3(), groups: [] });
          squares.get(o.sq)!.groups.push(index, batch.starts.length);
          batch.starts.push(at);
        }
        m4.fromArray(batch.matrices, at * 16);
        sphere.copy(localSphere).applyMatrix4(m4);
        squares.get(o.sq)!.box.union(sphere.getBoundingBox(box));
      });
      batch.starts.push(total);
      const groups = batch.starts.length - 1;
      // the far model of each part: the modelled one, or for leaf cards that have none, a thinned copy made here
      const far = parts.map((part) => part.lods[1] ?? (def.lod1At > 0 && part.kind === 'leaf' ? this.thinned(part.lods[0]) : null));
      const lod1 = far.some((geo) => geo);
      const lod2 = def.lod2At !== undefined && parts.some((part) => part.lods[2]);
      const set = (lod: number, shadow: boolean): DrawSet => {
        const ds: DrawSet = {
          meshes: [], matrix: dynamic(new Float32Array(total * 16), 16), color: shadow ? null : dynamic(new Float32Array(total * 3), 3),
          fruit: fruity ? dynamic(new Float32Array(total), 1) : null, list: new Int32Array(groups), n: 0, held: new Int32Array(groups), heldN: -1,
        };
        parts.forEach((part, pi) => {
          if (lod === 2 && !part.lods[2]) return;           // (the simplest model is leaves only: its trunk is out of sight)
          const { mat, depth } = this.materialFor(list[0].type, def, part);
          let geo = (lod === 2 ? part.lods[2] : lod ? far[pi] : null) ?? part.lods[0];
          if (geo.getAttribute('aPiece')) {
            // pickable fruit: a view of the shared geometry that also carries each plant's share of fruit
            const own = new THREE.BufferGeometry();
            for (const [name, attr] of Object.entries(geo.attributes)) own.setAttribute(name, attr);
            own.setIndex(geo.index);
            own.setAttribute('aFruit', ds.fruit!);
            geo = own;
          }
          const im = new THREE.InstancedMesh(geo, mat, 0);
          im.instanceMatrix = ds.matrix;
          im.instanceColor = ds.color;
          im.castShadow = shadow; im.receiveShadow = true;       // (casters too: the same shader as the view's, nothing extra to compile)
          im.customDepthMaterial = depth;
          im.matrixAutoUpdate = false;
          im.frustumCulled = false;            // `update` has already chosen what to draw
          im.visible = false;
          im.userData.unmirrored = batch.low || !!geo.getAttribute('aFruit');       // low plants and fruit (see Mirror)
          im.renderOrder = shadow ? 0 : lod - 3;       // in the view: before everything else, near models first
          (shadow ? this.casters : this.group).add(im);
          ds.meshes.push(im);
        });
        return ds;
      };
      batch.view.push(set(0, false));
      if (def.lod1At > 0 && lod1) batch.view.push(set(1, false));
      if (lod2 && batch.view.length === 2) batch.view.push(set(2, false));
      if (def.shadow && !(def.plainShade && lod1)) batch.shadow.push(set(0, true));
      if (def.shadow && lod1) batch.shadow.push(set(1, true));
    }
    const blocks = new Map<string, { block: Block; box: THREE.Box3 }>();
    for (const [at, sq] of squares) {
      const b = sq.box, key = `${(at >> 10) >> 3},${(at & 1023) >> 3}`;
      let to = blocks.get(key);
      if (!to) blocks.set(key, to = { block: { sphere: new THREE.Sphere(), seen: true, lit: true }, box: new THREE.Box3() });
      to.box.union(b);
      this.squares.push({ box: b, sphere: b.getBoundingSphere(new THREE.Sphere()), groups: Int32Array.from(sq.groups), d: 0, block: to.block });
    }
    for (const { block, box: b } of blocks.values()) { b.getBoundingSphere(block.sphere); this.blocks.push(block); }
    // tall things first into the shadow map: what stands under a canopy is then rejected by the depth test
    // before its leaves are looked up
    const top = (o: THREE.Object3D) => (o as THREE.Mesh).geometry.boundingBox?.max.y ?? 0;
    this.casters.children.sort((p, q) => top(q) - top(p));
    this.casters.visible = false;
    this.group.add(this.casters);
  }

  private swaps: [THREE.InstancedMesh, THREE.BufferGeometry, THREE.BufferGeometry][] | null = null;
  /** For a picture in the water: while it is drawn the near plants wear their far models, and the largest of those are melted down further. */
  plainer(on: boolean): void {
    if (!this.swaps) {
      const simple = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
      const plain = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
        if (!simple.has(g)) simple.set(g, (g.index?.count ?? 0) > 1200 && !g.getAttribute('aFruit') ? melt(g, 0.5) : g);
        return simple.get(g)!;
      };
      this.swaps = this.batches.flatMap((b) => (b.view.length > 1 && !b.low ? [0, 1].flatMap((l) => b.view[l].meshes.map((m, k): [THREE.InstancedMesh, THREE.BufferGeometry, THREE.BufferGeometry] => [m, m.geometry, plain(b.view[1].meshes[k].geometry)])) : []));
    }
    for (const [m, near, far] of this.swaps) m.geometry = on ? far : near;
  }

  private thinned(geo: THREE.BufferGeometry): THREE.BufferGeometry | null {
    if (!this.thin.has(geo)) this.thin.set(geo, thinCards(geo));
    return this.thin.get(geo)!;
  }

  /** The distance at which a type has shrunk away to nothing; follows the draw distance setting. */
  private fadeFor(type: string, def: TypeDef): THREE.IUniform<number> {
    let u = this.fades.get(type);
    if (!u) { u = { value: def.cullAt }; this.fades.set(type, u); }
    return u;
  }

  /** Show `share` (0..1) of the fruit on one plant: instance `index` of `name`, in the order of `instances`. */
  setFruit(name: string, index: number, share: number): void {
    const slot = this.fruitSlots[name]?.[index];
    if (slot && slot.batch.fruit) { slot.batch.fruit[slot.at] = share; slot.batch.dirty = true; }
  }

  private cleared: { batch: Batch; at: number; m: Float32Array }[] = [];

  /** Take the low plants off these rectangles; whatever an earlier call took away and is no longer covered comes back. */
  clearUnder(rects: { minX: number; maxX: number; minZ: number; maxZ: number }[]): void {
    for (const c of this.cleared) { c.batch.matrices.set(c.m, c.at * 16); c.batch.dirty = true; }
    this.cleared.length = 0;
    if (!rects.length) return;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const r of rects) { x0 = Math.min(x0, r.minX); x1 = Math.max(x1, r.maxX); z0 = Math.min(z0, r.minZ); z1 = Math.max(z1, r.maxZ); }
    for (const sq of this.squares) {
      if (sq.box.max.x < x0 || sq.box.min.x > x1 || sq.box.max.z < z0 || sq.box.min.z > z1) continue;
      for (let g = 0; g < sq.groups.length; g += 2) {
        const batch = this.batches[sq.groups[g]], k = sq.groups[g + 1];
        if (!batch.low) continue;
        for (let at = batch.starts[k]; at < batch.starts[k + 1]; at++) {
          const o = at * 16, x = batch.matrices[o + 12], z = batch.matrices[o + 14];
          if (!rects.some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ)) continue;
          this.cleared.push({ batch, at, m: batch.matrices.slice(o, o + 16) });
          batch.matrices.fill(0, o, o + 12);
          batch.dirty = true;
        }
      }
    }
  }

  private materialFor(type: string, def: TypeDef, part: PropPart) {
    const key = `${type}:${part.key}`;
    let m = this.materials.get(key);
    if (!m) {
      const opts: FoliageOpts = {
        // scanned parts keep the plain kind (rock, leaf, solid) for collision; their textured material is `tex-<kind>`
        kind: (part.src ? `tex-${part.kind}` : part.kind) as FoliageOpts['kind'], map: def.atlas ? this.assets.tex[def.atlas] : this.assets.tex.leaves, fadeFar: def.cullAt, fade: this.fadeFor(type, def), windAmp: def.windAmp,
        rockTex: this.assets.tex.rock, rockNormal: this.assets.tex.rock_n, src: part.src, tint: def.tint2,
        live: part.kind === 'rock' ? { ...sharedLayers, skirt: type === 'rockA' ? 0.12 : type === 'rockB' ? 0.26 : 0.42, small: type === 'rockA' } : undefined,
        barkTex: def.bark ? this.assets.tex[`bark_${def.bark}_c`] : undefined, barkNormal: def.bark ? this.assets.tex[`bark_${def.bark}_n`] : undefined,
        barkScale: def.bark === 'palm' ? 0.75 : 0.42, seeThrough: part.kind !== 'rock', greens: part.kind === 'leaf' ? !part.src && !def.atlas : def.bark === 'jungle',
      };
      m = { mat: makePropMaterial(opts), depth: makeDepthMaterial(opts) };
      if (part.lods[0].getAttribute('aPiece')) for (const mat of [m.mat, m.depth]) {
        // picked fruit: fold away the pieces above this plant's share
        const compile = mat.onBeforeCompile, cacheKey = mat.customProgramCacheKey;
        mat.onBeforeCompile = (shader, renderer) => {
          compile.call(mat, shader, renderer);
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nattribute float aPiece;\nattribute float aFruit;')
            .replace('#include <project_vertex>', 'if (aPiece > aFruit) transformed = vec3(0.0);\n#include <project_vertex>');
        };
        mat.customProgramCacheKey = () => `${cacheKey.call(mat)}-fruit`;
      }
      this.materials.set(key, m);
    }
    return m;
  }

  /**
   * Chooses what is drawn this frame. `sun` is the light that casts the shadows: plants out of view still cast theirs
   * into it, and only those within its reach are drawn into the shadow map.
   */
  update(camera: THREE.Camera, sun: THREE.DirectionalLight): void {
    const s = this.drawDistanceScale;
    for (const b of this.batches) b.fade.value = b.def.cullAt * s;
    camera.updateMatrixWorld();
    _frustum.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const cam = _cam.setFromMatrixPosition(camera.matrixWorld);
    // the shadow map is a square of ground around the light's target, seen along the light
    const sc = sun.shadow.camera, reach = sc.right, f = sun.target.position;
    const e = _m.lookAt(sun.position, f, sc.up).elements;
    const shadows = sun.castShadow;
    const batches = this.batches;
    // Near squares go into the buffers first, so the plants in front are drawn first and hide what is behind them
    // before it is shaded. Sorted again only after the camera has moved a little: a new order means new buffers.
    if (cam.distanceToSquared(this.sortedAt) > 100) {
      this.sortedAt.copy(cam);
      for (const q of this.squares) q.d = q.box.distanceToPoint(cam);
      this.squares.sort((p, q) => p.d - q.d);
    }
    for (const b of this.blocks) {
      const c = b.sphere.center, r = b.sphere.radius, dx = c.x - f.x, dy = c.y - f.y, dz = c.z - f.z;
      b.seen = _frustum.intersectsSphere(b.sphere);
      b.lit = shadows && Math.abs(dx * e[0] + dy * e[1] + dz * e[2]) < reach + r && Math.abs(dx * e[4] + dy * e[5] + dz * e[6]) < reach + r;
    }
    for (const q of this.squares) {
      if (!q.block.seen && !q.block.lit) continue;
      const c = q.sphere.center, r = q.sphere.radius;
      const dx = c.x - f.x, dy = c.y - f.y, dz = c.z - f.z;
      let lit = q.block.lit && Math.abs(dx * e[0] + dy * e[1] + dz * e[2]) < reach + r && Math.abs(dx * e[4] + dy * e[5] + dz * e[6]) < reach + r;
      if (lit) {
        // … and only if its shadow can fall where the camera looks: the square swept away from the sun must touch the view
        const t = Math.min(110, (q.box.max.y - q.box.min.y + 12) / Math.max(e[9], 0.2));       // how far along the light its shadow can reach
        const sx = c.x - e[8] * t, sy = c.y - e[9] * t, sz = c.z - e[10] * t;
        for (const pl of _frustum.planes) {
          const n = pl.normal;
          if (n.x * c.x + n.y * c.y + n.z * c.z + pl.constant < -r && n.x * sx + n.y * sy + n.z * sz + pl.constant < -r) { lit = false; break; }
        }
      }
      const seen = q.block.seen && _frustum.intersectsSphere(q.sphere) && _frustum.intersectsBox(q.box);
      if (!seen && !lit) continue;
      const d = q.box.distanceToPoint(cam);
      const g = q.groups;
      for (let i = 0; i < g.length; i += 2) {
        const b = batches[g[i]], def = b.def;
        if (def.cullAt > 0 && d > def.cullAt * s) continue;
        if (seen) { const set = b.view[b.view.length > 2 && d > def.lod2At! * s ? 2 : b.view.length > 1 && d > def.lod1At * s ? 1 : 0]; set.list[set.n++] = g[i + 1]; }
        // (a plant shown as its far model casts no shadow, unless it is small and close by anyway)
        if (lit && b.shadow.length && !(def.lod1At > 0 && d > Math.max(def.lod1At, SHADOW_NEAR) * s)) { const set = b.shadow[b.shadow.length > 1 && d > this.shadowLodAt ? 1 : 0]; set.list[set.n++] = g[i + 1]; }
      }
    }
    for (const b of batches) {
      for (const set of b.view) this.fill(b, set);
      for (const set of b.shadow) this.fill(b, set);
      b.dirty = false;
    }
  }

  /**
   * For the one frame that compiles and uploads everything (Game.prewarm): give every mesh something to draw,
   * a single plant, whatever the camera looks at. The next `update` puts things right.
   */
  warm(): void {
    for (const b of this.batches) for (const set of [...b.view, ...b.shadow]) {
      (set.matrix.array as Float32Array).set(b.matrices.subarray(0, 16));
      if (set.color) (set.color.array as Float32Array).set(b.colors.subarray(0, 3));
      if (set.fruit) (set.fruit.array as Float32Array)[0] = 1;
      for (const attr of [set.matrix, set.color, set.fruit]) if (attr) { attr.clearUpdateRanges(); attr.needsUpdate = true; }
      for (const m of set.meshes) m.count = 1;
      set.heldN = -1;
    }
  }

  /** Copies the chosen squares of one model into a set's buffers, unless they already hold exactly those. */
  private fill(b: Batch, set: DrawSet): void {
    const n = set.n, list = set.list;
    set.n = 0;
    let same = !b.dirty && n === set.heldN;
    if (same) { const held = set.held; for (let i = 0; i < n; i++) if (list[i] !== held[i]) { same = false; break; } }
    if (same) return;
    const mats = set.matrix.array as Float32Array, cols = set.color?.array as Float32Array | undefined, fruit = set.fruit?.array as Float32Array | undefined;
    let at = 0;
    for (let i = 0; i < n; i++) {
      const from = b.starts[list[i]], to = b.starts[list[i] + 1];
      mats.set(b.matrices.subarray(from * 16, to * 16), at * 16);
      if (cols) cols.set(b.colors.subarray(from * 3, to * 3), at * 3);
      if (fruit) fruit.set(b.fruit!.subarray(from, to), at);
      at += to - from;
    }
    set.list = set.held; set.held = list; set.heldN = n;
    if (at > 0) for (const attr of [set.matrix, set.color, set.fruit]) if (attr) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, at * attr.itemSize);
      attr.needsUpdate = true;
    }
    for (const m of set.meshes) { m.count = at; m.visible = at > 0; }
    this.uploads += at;
  }
}

const _frustum = new THREE.Frustum(), _m = new THREE.Matrix4(), _cam = new THREE.Vector3();
const dynamic = (array: Float32Array, size: number) => {
  const a = new THREE.InstancedBufferAttribute(array, size);
  a.setUsage(THREE.DynamicDrawUsage);
  return a;
};
