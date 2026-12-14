import * as THREE from 'three';
import type { GameAssets, PropPart } from '../core/Assets';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../render/materials';
import type { World } from './World';

export interface TypeDef {
  asset: string;              // model name (the first variant when there are several)
  variants?: string[];        // models picked at random per instance; each also gets its own TYPES entry for collision
  tint2?: number;             // material colour multiplier (scanned assets)
  bark?: 'jungle' | 'palm';   // photographed bark for the trunk
  lod1At: number;        // distance where LOD1 takes over (0 = no LOD1)
  cullAt: number;        // distance where the cell is hidden (0 = never)
  collider: number;      // trunk radius at scale 1 (0 = walk-through)
  sink: number;          // metres pushed into the ground
  shadow: boolean;
  tint: number;          // per-instance colour variation
  windAmp: number;
  yScale?: [number, number];
}

export const TYPES: Record<string, TypeDef> = {
  palm: { bark: 'palm', asset: 'palm', lod1At: 105, cullAt: 0, collider: 0.36, sink: 0.1, shadow: true, tint: 0.14, windAmp: 1 },
  palmB: { bark: 'palm', asset: 'palmB', lod1At: 105, cullAt: 0, collider: 0.34, sink: 0.1, shadow: true, tint: 0.14, windAmp: 1 },
  treeA: { bark: 'jungle', asset: 'treeA', lod1At: 150, cullAt: 0, collider: 0.5, sink: 0.25, shadow: true, tint: 0.2, windAmp: 0.8 },
  treeB: { bark: 'jungle', asset: 'treeB', lod1At: 150, cullAt: 0, collider: 0.45, sink: 0.25, shadow: true, tint: 0.2, windAmp: 0.8 },
  treeC: { bark: 'jungle', asset: 'treeC', lod1At: 190, cullAt: 0, collider: 1.1, sink: 0.3, shadow: true, tint: 0.16, windAmp: 0.7 },
  banana: { asset: 'banana', lod1At: 70, cullAt: 260, collider: 0.22, sink: 0.05, shadow: true, tint: 0.16, windAmp: 0.6 },
  bush: { asset: 'bush', lod1At: 0, cullAt: 210, collider: 0, sink: 0.12, shadow: true, tint: 0.22, windAmp: 0.35 },
  flowerBush: { asset: 'flowerBush', lod1At: 0, cullAt: 190, collider: 0, sink: 0.1, shadow: true, tint: 0.12, windAmp: 0.35 },
  fern: { asset: 'fernA', variants: ['fernA', 'fernB', 'fernC', 'fernD'], lod1At: 28, cullAt: 95, collider: 0, sink: 0.04, shadow: false, tint: 0.2, windAmp: 0.4 },
  rockA: { asset: 'rockS1', variants: ['rockS1', 'rockS2', 'rockS3'], lod1At: 45, cullAt: 170, collider: 0, sink: 0.08, shadow: true, tint: 0.12, windAmp: 0 },
  rockB: { asset: 'rockM1', variants: ['rockM1', 'rockM2', 'rockM3', 'rockM4'], lod1At: 80, cullAt: 420, collider: 1.05, sink: 0.3, shadow: true, tint: 0.12, windAmp: 0 },
  rockC: { asset: 'rockL1', variants: ['rockL1', 'rockL2', 'rockL3'], lod1At: 150, cullAt: 0, collider: 2.6, sink: 0.7, shadow: true, tint: 0.1, windAmp: 0 },
  tropic: { asset: 'calatheaA', variants: ['calatheaA', 'calatheaB', 'calatheaC', 'anthuriumA', 'anthuriumB', 'anthuriumC'], lod1At: 26, cullAt: 85, collider: 0, sink: 0.02, shadow: false, tint: 0.12, windAmp: 0.35 },
  shrub: { asset: 'shrubA', variants: ['shrubA', 'shrubB', 'shrubC'], lod1At: 45, cullAt: 200, collider: 0, sink: 0.05, shadow: true, tint: 0.14, windAmp: 0.4 },
  sapling: { asset: 'saplingA', variants: ['saplingA', 'saplingB'], lod1At: 55, cullAt: 240, collider: 0.1, sink: 0.05, shadow: true, tint: 0.12, windAmp: 0.5 },
  flower: { tint2: 0xffffff, asset: 'flowerA', variants: ['flowerA', 'flowerB', 'flowerC', 'flowerD', 'flowerE'], lod1At: 14, cullAt: 48, collider: 0, sink: 0.0, shadow: false, tint: 0.08, windAmp: 0.5 },
  weed: { asset: 'weedA', variants: ['weedA', 'weedB'], lod1At: 14, cullAt: 50, collider: 0, sink: 0.0, shadow: false, tint: 0.12, windAmp: 0.4 },
  stump: { asset: 'stumpA', lod1At: 40, cullAt: 170, collider: 0.6, sink: 0.05, shadow: true, tint: 0.1, windAmp: 0 },
  log: { asset: 'logA', lod1At: 50, cullAt: 200, collider: 0, sink: 0.12, shadow: true, tint: 0.1, windAmp: 0 },
  branch: { asset: 'branchA', lod1At: 20, cullAt: 60, collider: 0, sink: 0.02, shadow: false, tint: 0.1, windAmp: 0 },
  conch: { asset: 'conch', lod1At: 12, cullAt: 45, collider: 0, sink: 0.0, shadow: false, tint: 0.06, windAmp: 0 },
  cliff: { asset: 'cliffA', variants: ['cliffA', 'cliffB', 'cliffC', 'cliffD'], lod1At: 170, cullAt: 0, collider: 2.6, sink: 0, shadow: true, tint: 0.1, windAmp: 0 },
  driftwood: { asset: 'driftwood', lod1At: 0, cullAt: 170, collider: 0, sink: 0.03, shadow: true, tint: 0.1, windAmp: 0 },
};
// every variant is also a type of its own, so collision shapes and interactions can look it up by name
for (const def of Object.values(TYPES)) for (const v of def.variants ?? []) if (!TYPES[v]) TYPES[v] = { ...def, asset: v, variants: undefined };

const CELL = 100;

interface CellPart { lod0: THREE.InstancedMesh; lod1?: THREE.InstancedMesh }
interface Cell { cx: number; cz: number; y: number; parts: { def: TypeDef; meshes: CellPart[] }[] }

export class Vegetation {
  readonly group = new THREE.Group();
  private cells: Cell[] = [];
  private materials = new Map<string, { mat: THREE.Material; depth: THREE.MeshDepthMaterial }>();
  drawDistanceScale = 1;
  /** Every placed instance per type as [x, baseY, z, rot, scale, yScale, ...]; used for collision and interactions. */
  readonly instances: Record<string, number[]> = {};

  constructor(private world: World, private assets: GameAssets) {
    const buckets = new Map<string, Map<string, number[]>>(); // cellKey → type → [x,z,rot,scale...]
    for (const [type, info] of Object.entries(assets.meta.veg)) {
      if (!TYPES[type]) continue;
      const start = info.offset / 4;
      for (let k = 0; k < info.count; k++) {
        const x = assets.veg[start + k * 4], z = assets.veg[start + k * 4 + 1];
        const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
        if (!buckets.has(key)) buckets.set(key, new Map());
        const m = buckets.get(key)!;
        if (!m.has(type)) m.set(type, []);
        m.get(type)!.push(x, z, assets.veg[start + k * 4 + 2], assets.veg[start + k * 4 + 3]);
      }
    }
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const normal = new THREE.Vector3();
    let seed = 12345;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

    for (const [key, types] of buckets) {
      const [cx, cz] = key.split(',').map(Number);
      const cell: Cell = { cx: (cx + 0.5) * CELL, cz: (cz + 0.5) * CELL, y: world.heightAt((cx + 0.5) * CELL, (cz + 0.5) * CELL), parts: [] };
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
          const matrices = new Float32Array(count * 16);
          const colors = new Float32Array(count * 3);
          const isRock = type.startsWith('rock');
          for (let k = 0; k < count; k++) {
            const x = list[k * 4], z = list[k * 4 + 1], rot = list[k * 4 + 2], sc = list[k * 4 + 3];
            let y = world.heightAt(x, z);
            if (isRock && y < 0.3) y = Math.max(y, -1.2 * sc);
            dummy.position.set(x, y - def.sink * sc, z);
            dummy.rotation.set(0, rot, 0);
            const ys = isRock ? 0.85 + rand() * 0.35 : 0.92 + rand() * 0.2;
            dummy.scale.set(sc, sc * ys, sc);
            if (type === 'cliff') {
              // rock outcrop: lean with the slope and sink in so only the downhill face shows
              world.normalAt(x, z, normal);
              dummy.position.set(x - normal.x * 1.6 * sc, y - (1.2 + 1.6 * (1 - normal.y)) * sc, z - normal.z * 1.6 * sc);
              dummy.rotation.set(Math.atan2(normal.z, normal.y) * 0.55, rot, -Math.atan2(normal.x, normal.y) * 0.55, 'YXZ');
              dummy.scale.set(sc, sc * (0.8 + rand() * 0.5), sc);
            } else if (type === 'driftwood' || type === 'log' || type === 'branch' || type === 'conch' || isRock) {       // lie along the slope
              world.normalAt(x, z, normal);
              const f = type === 'rockC' ? 0.35 : 0.8;
              dummy.rotation.set(Math.atan2(normal.z, normal.y) * f, rot, -Math.atan2(normal.x, normal.y) * f, 'YXZ');
            }
            dummy.updateMatrix();
            dummy.matrix.toArray(matrices, k * 16);
            const v = 1 - def.tint + rand() * def.tint * 2;
            color.setRGB(v * (1 + (rand() - 0.5) * def.tint), v, v * (1 + (rand() - 0.5) * def.tint * 1.4));
            color.toArray(colors, k * 3);
            // [x, baseY, z, rot, scale, yScale] under the model's own name: collision and interactions read these
            (this.instances[names.length > 1 ? name : type] ??= []).push(dummy.position.x, dummy.position.y, dummy.position.z, rot, dummy.scale.x, dummy.scale.y / dummy.scale.x);
          }
          const meshes: CellPart[] = [];
          for (const part of parts) {
            const mk = (geo: THREE.BufferGeometry, shadow: boolean) => {
              const { mat, depth } = this.materialFor(type, def, part);
              const im = new THREE.InstancedMesh(geo, mat, count);
              im.instanceMatrix = new THREE.InstancedBufferAttribute(matrices, 16);
              im.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
              im.castShadow = shadow; im.receiveShadow = true;
              im.customDepthMaterial = depth;
              im.matrixAutoUpdate = false;
              im.frustumCulled = true;
              im.computeBoundingSphere();
              im.visible = false;
              this.group.add(im);
              return im;
            };
            const cp: CellPart = { lod0: mk(part.lods[0], def.shadow) };
            if (def.lod1At > 0 && part.lods[1]) cp.lod1 = mk(part.lods[1], false);
            meshes.push(cp);
          }
          cell.parts.push({ def, meshes });
        });
      }
      this.cells.push(cell);
    }
  }

  private materialFor(type: string, def: TypeDef, part: PropPart) {
    const key = `${type}:${part.key}`;
    let m = this.materials.get(key);
    if (!m) {
      const opts: FoliageOpts = {
        // scanned parts keep the plain kind (rock, leaf, solid) for collision; their textured material is `tex-<kind>`
        kind: (part.src ? `tex-${part.kind}` : part.kind) as FoliageOpts['kind'], map: this.assets.tex.leaves, fadeFar: def.cullAt, windAmp: def.windAmp,
        rockTex: this.assets.tex.rock, rockNormal: this.assets.tex.rock_n, src: part.src, tint: def.tint2,
        barkTex: def.bark ? this.assets.tex[`bark_${def.bark}_c`] : undefined, barkNormal: def.bark ? this.assets.tex[`bark_${def.bark}_n`] : undefined,
        barkScale: def.bark === 'palm' ? 0.75 : 0.42,
      };
      m = { mat: makePropMaterial(opts), depth: makeDepthMaterial(opts) };
      this.materials.set(key, m);
    }
    return m;
  }

  update(camPos: THREE.Vector3): void {
    const s = this.drawDistanceScale;
    for (const c of this.cells) {
      const d = Math.max(0, Math.hypot(camPos.x - c.cx, camPos.z - c.cz, camPos.y - c.y) - CELL * 0.71);
      for (const p of c.parts) {
        const hidden = p.def.cullAt > 0 && d > p.def.cullAt * s;
        const far = p.def.lod1At > 0 && d > p.def.lod1At * s;
        for (const m of p.meshes) {
          m.lod0.visible = !hidden && !(far && m.lod1);
          if (m.lod1) m.lod1.visible = !hidden && far;
        }
      }
    }
  }
}
