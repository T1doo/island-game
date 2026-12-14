import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../render/materials';
import { buildShape, type SolidShape } from './Solids';
import type { World } from './World';
import { seaHeight } from './waves';

/** One-off set pieces: pier, boat, cave portal, camp, beach furniture, signposts, beach decorations. */
export class Props {
  readonly group = new THREE.Group();
  private boat: THREE.Group | null = null;
  private boatHome = new THREE.Vector3();
  private mats = new Map<string, { mat: THREE.Material; depth: THREE.MeshDepthMaterial }>();
  private shapes = new Map<string, SolidShape | null>();
  /** Beach loungers the player can lie on. */
  readonly seats: { x: number; y: number; z: number; yaw: number }[] = [];
  /** Where the campfire burns. */
  readonly campfire: { x: number; y: number; z: number };

  constructor(private world: World, private assets: GameAssets) {
    const lm = world.meta.landmarks;
    this.campfire = { x: lm.camp.x, y: world.heightAt(lm.camp.x, lm.camp.z), z: lm.camp.z };

    // pier (model runs along +Z from the shore, deck at y = 1.55)
    const pier = this.spawn('pier', lm.pier.x, 0, lm.pier.z, 0);
    if (pier) {
      const hw = lm.pier.width / 2 + 0.15;
      world.platforms.push({ minX: lm.pier.x - hw, maxX: lm.pier.x + hw, minZ: lm.pier.z - 2.2, maxZ: lm.pier.z + lm.pier.len + 0.2, y: lm.pier.deck });
      world.platforms.push({ minX: lm.pier.x - 3.3, maxX: lm.pier.x + 3.3, minZ: lm.pier.z + lm.pier.len, maxZ: lm.pier.z + lm.pier.len + 5.6, y: lm.pier.deck });
    }
    this.boat = this.spawn('boat', lm.pier.x + 5.2, 0, lm.pier.z + lm.pier.len - 7, 1.3);
    if (this.boat) this.boatHome.copy(this.boat.position);

    // cave portal faces away from the mountain
    const yaw = Math.atan2(lm.cave.dirX, lm.cave.dirZ);
    {
      // stand the portal against the rock face: walk into the hill until the ground has risen 2.4 m
      const c = lm.cave;
      const floor = world.heightAt(c.x + c.dirX * 3, c.z + c.dirZ * 3);
      let f = -3;
      for (; f < 8; f += 0.1) if (world.heightAt(c.x - c.dirX * f, c.z - c.dirZ * f) > floor + 2.4) break;
      const back = f - 0.75;
      const px = c.x - c.dirX * back, pz = c.z - c.dirZ * back;
      this.spawn('cave', px, floor - 0.1, pz, yaw);
      const sx = Math.cos(yaw), sz = -Math.sin(yaw);
      for (const s of [-1, 1]) world.addCollider(px + sx * 3.1 * s, pz + sz * 3.1 * s, 1.5);
      for (const s of [-1.5, 0, 1.5]) world.addCollider(px + sx * s, pz + sz * s + 0, 1.0);
    }

    // cairn and pennant on the very top of the peak
    this.place('summitMarker', lm.summit.x + 0.6, lm.summit.z + 0.4, 0.8, 1.15, 'tall');

    // camp
    this.place('campfire', lm.camp.x, lm.camp.z, 0.4, 1, 'low');
    world.addCollider(lm.camp.x, lm.camp.z, 0.7);

    // beach furniture near the spawn, facing the sea (+Z)
    const sp = lm.spawn;
    const sets: [number, number, number][] = [[-9, 1.5, 0.12], [-12.5, 2.2, -0.1], [10, 0.5, -0.2], [13.5, 1.4, 0.15]];
    for (const [dx, dz, r] of sets) {
      this.chair(sp.x + dx, sp.z + dz, r);
    }
    this.place('umbrella', sp.x - 10.8, sp.z + 1.2, 0.3, 1, 'post');
    this.place('umbrella', sp.x + 11.8, sp.z + 0.4, 1.1, 1, 'post');
    this.place('surfboards', lm.surf.x - 6, lm.surf.z + 8, -1.3);
    world.addCollider(lm.surf.x - 6, lm.surf.z + 8, 0.9);
    this.place('surfboards', lm.surf.x - 9, lm.surf.z - 14, -1.9);
    this.chair(lm.surf.x - 4, lm.surf.z - 3, -Math.PI / 2 + 0.2);
    this.place('umbrella', lm.surf.x - 5.2, lm.surf.z - 4.2, 0, 1, 'post');
    for (const [x, z, r] of [[sp.x - 5, sp.z - 13, 0.5], [-30, -14, 2.0], [lm.pier.x - 3, lm.pier.z - 12, -0.8], [lm.clearing.x + 10, lm.clearing.z + 14, 1.2]] as [number, number, number][]) {
      this.place('signpost', x, z, r);
      world.addCollider(x, z, 0.16);
    }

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

  private chair(x: number, z: number, yaw: number): void {
    this.place('chair', x, z, yaw, 1, 'tall');
    this.seats.push({ x, y: this.world.heightAt(x, z), z, yaw });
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

  update(time: number): void {
    if (this.boat) {
      const h = this.boatHome, w = this.world;
      const at = (x: number, z: number) => seaHeight(x, z, time, w.waveAtten(x, z));
      const y = at(h.x, h.z);
      this.boat.position.set(h.x + Math.sin(time * 0.31) * 0.25, y + 0.02, h.z + Math.cos(time * 0.23) * 0.2);
      const fx = Math.sin(1.3), fz = Math.cos(1.3);
      this.boat.rotation.set((at(h.x - fz, h.z + fx) - at(h.x + fz, h.z - fx)) * 0.22, 1.3 + Math.sin(time * 0.17) * 0.08, (at(h.x + fx * 1.6, h.z + fz * 1.6) - at(h.x - fx * 1.6, h.z - fz * 1.6)) * 0.2, 'YXZ');
    }
  }
}
