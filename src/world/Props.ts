import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../render/materials';
import { buildShape, type SolidShape } from './Solids';
import type { World } from './World';

/** One-off set pieces: camp, summit cairn, beach decorations. */
export class Props {
  readonly group = new THREE.Group();
  private mats = new Map<string, { mat: THREE.Material; depth: THREE.MeshDepthMaterial }>();
  private shapes = new Map<string, SolidShape | null>();
  /** Beach loungers the player can lie on. */
  /** Where the campfire burns. */
  readonly campfire: { x: number; y: number; z: number };

  constructor(private world: World, private assets: GameAssets) {
    const lm = world.meta.landmarks;
    this.campfire = { x: lm.camp.x, y: world.heightAt(lm.camp.x, lm.camp.z), z: lm.camp.z };

    // (the mouth of 回声洞 is a real opening now: see src/cave)

    // cairn and pennant on the very top of the peak
    this.place('summitMarker', lm.summit.x + 0.6, lm.summit.z + 0.4, 0.8, 1.15, 'tall');

    // camp
    this.place('campfire', lm.camp.x, lm.camp.z, 0.4, 1, 'low');
    world.addCollider(lm.camp.x, lm.camp.z, 0.7);

    // (what stands on the beaches is laid out in Beaches.ts and Bay.ts, the signposts in Signposts.ts and BaySigns.ts)

    // starfish and shells along the sandy beaches
    this.scatterBeach('starfish', 110, 1);
    this.scatterBeach('shell', 160, 2);
  }

  private materialFor(kind: string) {
    let m = this.mats.get(kind);
    if (!m) {
      const tex = this.assets.tex;
      // a suffix after a dash keeps parts apart (solid-deco is left out of the collision shape); logs get the photographed bark
      const base = kind.split('-')[0] as FoliageOpts['kind'];
      const o: FoliageOpts = {
        kind: base, map: tex.leaves, windAmp: base === 'frond' ? 0.25 : 0, rockTex: tex.rock, rockNormal: tex.rock_n,
        barkTex: base === 'bark' ? tex.bark_jungle_c : undefined, barkNormal: base === 'bark' ? tex.bark_jungle_n : undefined, barkScale: 1.1,
      };
      m = { mat: makePropMaterial(o), depth: makeDepthMaterial(o) };
      this.mats.set(kind, m);
    }
    return m;
  }

  private spawn(asset: string, x: number, y: number, z: number, yaw: number, scale = 1): THREE.Group | null {
    const parts = this.assets.props.get(asset);
    if (!parts) return null;
    const g = new THREE.Group();
    for (const p of parts) {
      const { mat, depth } = this.materialFor(p.kind);
      const mesh = new THREE.Mesh(p.lods[0], mat);
      mesh.castShadow = p.kind !== 'dark'; mesh.receiveShadow = p.kind !== 'dark';
      mesh.customDepthMaterial = depth;
      g.add(mesh);
    }
    g.position.set(x, y, z); g.rotation.y = yaw; g.scale.setScalar(scale);
    this.group.add(g);
    return g;
  }

  /**
   * Put a model on the ground. `solid` makes it collide with its real outline:
   * 'tall' blocks everywhere it stands, 'low' can be stepped on where it is low enough, 'post' is a thin pole.
   */
  private place(asset: string, x: number, z: number, yaw: number, scale = 1, solid?: 'tall' | 'low' | 'post'): THREE.Group | null {
    const y = this.world.heightAt(x, z);
    if (solid === 'post') this.world.addCollider(x, z, 0.12);
    else if (solid) {
      const key = `${asset}:${solid}`;
      if (!this.shapes.has(key)) {
        const parts = this.assets.props.get(asset);
        this.shapes.set(key, parts ? buildShape(parts, { kinds: ['solid', 'rock', 'bark'], tall: solid === 'tall', below: solid === 'tall' ? 1.6 : undefined }) : null);
      }
      const shape = this.shapes.get(key);
      if (shape) this.world.addSolid(shape, x, y, z, yaw, scale);
    }
    return this.spawn(asset, x, y, z, yaw, scale);
  }

  private scatterBeach(asset: string, count: number, seed0: number): void {
    const parts = this.assets.props.get(asset);
    if (!parts) return;
    let seed = seed0 * 7919;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const dummy = new THREE.Object3D(), n = new THREE.Vector3();
    const mats: THREE.Matrix4[] = [];
    let guard = 0;
    while (mats.length < count && guard++ < 60000) {
      const x = (rand() * 2 - 1) * 620, z = (rand() * 2 - 1) * 480;
      const h = this.world.heightAt(x, z);
      if (h < 0.25 || h > 1.3) continue;
      const zone = this.world.zoneAt(x, z);
      if (zone !== 1 && zone !== 11 && zone !== 3 && zone !== 13) continue;
      this.world.normalAt(x, z, n);
      dummy.position.set(x, h + 0.005, z);
      dummy.rotation.set(Math.atan2(n.z, n.y), rand() * 6.28, -Math.atan2(n.x, n.y), 'YXZ');
      dummy.scale.setScalar(0.7 + rand() * 0.9);
      dummy.updateMatrix();
      mats.push(dummy.matrix.clone());
    }
    for (const p of parts) {
      const { mat } = this.materialFor(p.kind);
      const im = new THREE.InstancedMesh(p.lods[0], mat, mats.length);
      mats.forEach((m, i) => im.setMatrixAt(i, m));
      im.receiveShadow = true; im.castShadow = false;
      im.frustumCulled = false;
      this.group.add(im);
    }
  }
}
