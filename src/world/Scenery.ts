import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../render/materials';
import { BUILDINGS } from './buildings.gen';
import { buildHull } from './Hull';
import type { World } from './World';

const TRI_SCALE: Record<string, number> = { 'tri-thatch': 0.62, 'tri-bamboo': 0.8, 'tri-planks': 0.66, 'tri-wood': 1.05 };

/**
 * Buildings and scanned set pieces: thatched stilt hut at the camp, lookout pavilion on the cliffs, beach bar
 * on the surf beach, shed by the pier (all of them walk-in, with stairs and furniture), plus barrels, crates,
 * lanterns and a cannon.
 * (Treasure chests are not scenery: see src/game/items/Chests.ts.)
 * Buildings are axis aligned (their textures are projected in object space) and face +Z, the sea side.
 */
export class Scenery {
  readonly group = new THREE.Group();
  private mats = new Map<string, { mat: THREE.Material; depth: THREE.MeshDepthMaterial }>();

  /** Every building stood by `building`: its name in buildings.gen.ts and where its origin is (for sitting on its furniture). */
  readonly placed: { name: string; x: number; y: number; z: number }[] = [];

  constructor(private world: World, private assets: GameAssets) {
    const lm = world.meta.landmarks;

    // --- camp hut on stilts: a room and a porch you walk into, up the front steps
    {
      const x = lm.camp.x - 9, z = lm.camp.z - 8;
      const y = this.building('hut', x, z, 2.8, 2.6);
      this.spawn('lantern', x - 2.25, y + 0.6, z + 0.75, 0.6);
      this.spawn('bucket', x + 1.2, y + 0.6, z + 2.05, 1.1);
      this.prop('barrel', x + 3.7, z + 0.6, 0.4, 0.45);
      this.prop('crate', x + 3.9, z - 0.9, 1.1, 0.5);
    }

    // --- lookout pavilion on the windy cliffs, with an old cannon watching the sea
    {
      const x = lm.cliffs.x, z = lm.cliffs.z;
      const y = this.building('pavilion', x, z, 2.7, 2.7);
      this.spawn('lantern', x + 2.1, y + 0.3, z + 2.1, 2.2);
      this.prop('cannon', x - 7, z - 5, -2.2, 1.0);
      this.prop('barrel', x + 4.2, z + 1.5, 1.0, 0.45);
    }

    // --- tiki bar behind the surf beach
    {
      const x = lm.surf.x - 17, z = lm.surf.z - 9;
      if (world.heightAt(x, z) > 0.9) {
        const y = this.building('beachBar', x, z, 2.2, 1.4);
        this.spawn('lantern', x + 1.35, y + 1.19, z + 0.72, 1.0);
        this.prop('barrel', x - 3.4, z - 0.8, 2.0, 0.45);
        this.prop('crate', x + 3.5, z - 1.4, 0.3, 0.5);
      }
    }

    // --- fisherman's shed at the foot of the pier, with cargo on the pier head
    {
      const p = lm.pier;
      const x = p.x - 6.5, z = p.z - 7;
      this.building('shed', x, z, 2.0, 1.7);
      this.prop('barrel', x + 2.9, z + 0.9, 0.7, 0.45);
      this.prop('barrel', x + 3.5, z + 0.1, 2.1, 0.45);
      this.prop('crate', x - 2.9, z - 0.6, 0.5, 0.5);
      this.prop('bucket', x + 1.6, z + 2.6, 0.2, 0);
      const ex = p.x, ez = p.z + p.len + 3.2;
      this.spawn('barrel', ex - 2.2, p.deck, ez + 1.2, 0.3); world.addCollider(ex - 2.2, ez + 1.2, 0.45);
      this.spawn('crate', ex + 2.1, p.deck, ez + 1.5, 1.2); world.addCollider(ex + 2.1, ez + 1.5, 0.5);
      this.spawn('bucket', ex + 2.3, p.deck, ez - 0.6, 2.4);
      this.spawn('lantern', ex - 2.6, p.deck, ez - 1.6, 0.9);
    }

  }

  /**
   * Stand a building from tools/blender/buildings.py on the highest ground under its footprint and make it solid:
   * its floors, stair treads, walls and furniture are registered as blocks (see World.addBlock), its floors also as
   * wooden platforms for the footstep sounds. Returns the height of the building's ground line.
   */
  private building(name: string, x: number, z: number, hx: number, hz: number): number {
    const y = this.flatY(x, z, hx, hz);
    this.placed.push({ name, x, y, z });
    this.spawn(name, x, y, z);
    const def = BUILDINGS[name], parts = this.assets.props.get(name), hull = parts && buildHull(parts, () => true);
    if (hull) this.world.addHull(name, hull, x, y, z, 0);          // everything as drawn: roof, beams, rails, frames
    if (def) {
      for (const b of def.blocks) this.world.addBlock({ minX: x + b[0], maxX: x + b[1], minZ: z + b[2], maxZ: z + b[3], y0: y + b[4], y1: y + b[5] });
      for (const f of def.floors) this.world.platforms.push({ minX: x + f[0], maxX: x + f[1], minZ: z + f[2], maxZ: z + f[3], y: y + f[4] });
    }
    return y;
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
