import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../render/materials';
import type { World } from './World';

const TRI_SCALE: Record<string, number> = { 'tri-thatch': 0.62, 'tri-bamboo': 0.8, 'tri-planks': 0.66 };

/**
 * Buildings and scanned set pieces: thatched hut at the camp, lookout pavilion on the cliffs, beach bar
 * on the surf beach, shed by the pier, plus barrels, crates, lanterns, a cannon and a buried chest.
 * Buildings are axis aligned (their textures are projected in object space) and face +Z, the sea side.
 */
export class Scenery {
  readonly group = new THREE.Group();
  private mats = new Map<string, { mat: THREE.Material; depth: THREE.MeshDepthMaterial }>();

  constructor(private world: World, private assets: GameAssets) {
    const lm = world.meta.landmarks;

    // --- camp hut on stilts: the deck is walkable, the back and side walls are solid
    {
      const x = lm.camp.x - 9, z = lm.camp.z - 8;
      const y = this.flatY(x, z, 2.2, 1.8);
      this.spawn('hut', x, y, z);
      world.platforms.push({ minX: x - 2.2, maxX: x + 2.2, minZ: z - 1.8, maxZ: z + 1.85, y: y + 0.6 });
      for (let k = -3; k <= 3; k++) world.addCollider(x + k * 0.65, z - 1.65, 0.34);
      for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) world.addCollider(x + sx * 2.05, z - 1.3 + k * 0.6, 0.3);
      this.spawn('lantern', x + 1.7, y + 0.6, z + 1.35, 0.6);
      this.spawn('bucket', x - 1.6, y + 0.6, z + 1.2, 1.1);
      this.prop('barrel', x + 3.2, z + 0.6, 0.4, 0.45);
      this.prop('crate', x + 3.4, z - 0.9, 1.1, 0.5);
      this.prop('firepit', x - 0.5, z + 6.5, 0, 0.8);
    }

    // --- lookout pavilion on the windy cliffs, with an old cannon watching the sea
    {
      const x = lm.cliffs.x, z = lm.cliffs.z;
      const y = this.flatY(x, z, 2.5, 2.5);
      this.spawn('pavilion', x, y, z);
      world.platforms.push({ minX: x - 2.55, maxX: x + 2.55, minZ: z - 2.55, maxZ: z + 2.55, y: y + 0.18 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) world.addCollider(x + sx * 2.3, z + sz * 2.3, 0.22);
      for (let k = -2; k <= 2; k++) world.addCollider(x + k * 0.8, z - 2.0, 0.42);
      this.spawn('lantern', x + 1.9, y + 0.18, z - 1.9, 2.2);
      this.prop('cannon', x - 7, z - 5, -2.2, 1.0);
      this.prop('barrel', x + 4.0, z + 1.5, 1.0, 0.45);
    }

    // --- tiki bar behind the surf beach
    {
      const x = lm.surf.x - 17, z = lm.surf.z - 9;
      const y = world.heightAt(x, z);
      if (y > 0.9) {
        this.spawn('beachBar', x, y, z);
        for (let k = -2; k <= 2; k++) world.addCollider(x + k * 0.8, z + 0.5, 0.45);
        for (const sx of [-1, 1]) world.addCollider(x + sx * 1.8, z - 0.9, 0.2);
        this.spawn('lantern', x + 1.3, y + 1.12, z + 0.5, 1.0);
        this.prop('barrel', x - 2.6, z - 0.4, 2.0, 0.45);
        this.prop('crate', x + 2.9, z - 0.7, 0.3, 0.5);
      }
    }

    // --- fisherman's shed at the foot of the pier, with cargo on the pier head
    {
      const p = lm.pier;
      const x = p.x - 6.5, z = p.z - 7;
      const y = this.flatY(x, z, 1.6, 1.4);
      this.spawn('shed', x, y, z);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) world.addCollider(x + sx * 0.8, z + sz * 0.7, 1.0);
      this.prop('barrel', x + 2.3, z + 0.9, 0.7, 0.45);
      this.prop('barrel', x + 2.9, z + 0.1, 2.1, 0.45);
      this.prop('crate', x - 2.4, z + 0.6, 0.5, 0.5);
      this.prop('bucket', x + 1.0, z + 2.0, 0.2, 0);
      const ex = p.x, ez = p.z + p.len + 3.2;
      this.spawn('barrel', ex - 2.2, p.deck, ez + 1.2, 0.3); world.addCollider(ex - 2.2, ez + 1.2, 0.45);
      this.spawn('crate', ex + 2.1, p.deck, ez + 1.5, 1.2); world.addCollider(ex + 2.1, ez + 1.5, 0.5);
      this.spawn('bucket', ex + 2.3, p.deck, ez - 0.6, 2.4);
      this.spawn('lantern', ex - 2.6, p.deck, ez - 1.6, 0.9);
    }

    // --- something to find: a chest half buried on the lagoon islet
    {
      const x = lm.islet.x + 2.5, z = lm.islet.z + 1.5;
      const g = this.spawn('chest', x, world.heightAt(x, z) - 0.14, z, 0.7);
      if (g) g.rotation.z = 0.12;
      world.addCollider(x, z, 0.5);
    }
  }

  /** Highest ground under a rectangular footprint, so floors never dip below the terrain. */
  private flatY(x: number, z: number, hx: number, hz: number): number {
    let y = -1e9;
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 0, 1]) y = Math.max(y, this.world.heightAt(x + sx * hx, z + sz * hz));
    return y;
  }

  private materialFor(kind: string, key: string, src?: THREE.MeshStandardMaterial) {
    let m = this.mats.get(key);
    if (!m) {
      const o: FoliageOpts = { kind: (src ? `tex-${kind}` : kind) as FoliageOpts['kind'], src, windAmp: 0 };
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
