import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../render/materials';
import type { World } from './World';

const TRI_SCALE: Record<string, number> = { 'tri-thatch': 0.62, 'tri-bamboo': 0.8, 'tri-planks': 0.66, 'tri-wood': 1.05 };

/**
 * The old cannon on the windy cliffs.
 * (Treasure chests are not scenery: see src/game/items/Chests.ts.)
 */
export class Scenery {
  readonly group = new THREE.Group();
  private mats = new Map<string, { mat: THREE.Material; depth: THREE.MeshDepthMaterial }>();

  constructor(private world: World, private assets: GameAssets) {
    const lm = world.meta.landmarks;

    // --- an old cannon on the windy cliffs, watching the sea (the lookout itself: WindLookout.ts)
    this.prop('cannon', lm.cliffs.x - 7, lm.cliffs.z - 5, -2.2, 1.0);
  }

  private materialFor(kind: string, key: string, src?: THREE.MeshStandardMaterial) {
    let m = this.mats.get(key);
    if (!m) {
      const o: FoliageOpts = { kind: (src ? `tex-${kind}` : kind) as FoliageOpts['kind'], src, windAmp: 0 };
      if (kind === 'solid' && !src) o.surface = this.assets.tex.plaster_n;          // worn paint, as on the set pieces
      if (kind.startsWith('tri-')) {
        const name = kind.slice(4);
        o.barkTex = this.assets.tex[`${name}_c`]; o.barkNormal = this.assets.tex[`${name}_n`]; o.barkScale = TRI_SCALE[kind] ?? 0.7;
      }
      m = { mat: makePropMaterial(o), depth: makeDepthMaterial(o) };
      this.mats.set(key, m);
    }
    return m;
  }

  private spawn(asset: string, x: number, y: number, z: number, yaw = 0, scale = 1): THREE.Group | null {
    const parts = this.assets.props.get(asset);
    if (!parts) return null;
    const g = new THREE.Group();
    for (const p of parts) {
      const { mat, depth } = this.materialFor(p.kind, p.key, p.src);
      const mesh = new THREE.Mesh(p.lods[0], mat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.customDepthMaterial = depth;
      g.add(mesh);
    }
    g.position.set(x, y, z); g.rotation.y = yaw; g.scale.setScalar(scale);
    this.group.add(g);
    return g;
  }

  /** A prop standing on the terrain, with an optional round collider. */
  private prop(asset: string, x: number, z: number, yaw: number, collider: number): void {
    this.spawn(asset, x, this.world.heightAt(x, z) - 0.03, z, yaw);
    if (collider > 0) this.world.addCollider(x, z, collider);
  }
}
