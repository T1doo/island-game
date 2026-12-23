import * as THREE from 'three';
import type { GameAssets } from '../../core/Assets';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../../render/materials';
import { StaticBatch } from '../../render/StaticBatch';
import type { RestSpot } from '../Beaches';
import { Carving } from '../Carving';
import type { Dressing } from '../Dressing';
import { dressMaterial } from '../dressMaterials';
import { Masonry, type P3 } from '../Masonry';
import type { World } from '../World';
import { ALONG, covered, HOLDS, inPool, LEDGE, OUT, out, POOLS, ROPE, SPRING, TOP, WAY } from './ground';

/** Metres from which the plainer model of the cliff is drawn. It is never left out: the ground is open under it. */
const NEAR = 85;
/** Where the shore path steps over the brook of the hot springs: middle, height, and the way it runs. */
const SLABS = { x: 351.93, z: -207.45, y: 4.0, half: 1.02, long: 3.1 } as const;

/** The stone with the name, met by whoever comes along the shore, and two benches: one before the falls, one up at the edge. */
const NAME = { x: 284.3, z: -299.4, yaw: Math.atan2(0.64, 0.77) } as const;
const BENCHES = [{ u: 11.6, w: 9.4, face: [0, 0], text: '坐下看瀑布' }, { u: -29.6, w: 10.6, face: [10, 9], text: '坐在崖顶看海' }] as const;

/** 海崖瀑布: a spring at the foot of the mountain wall whose water goes over the north-east cliff in three falls, down to the beach. The water is in Waterworks.ts. */
export class SeaFall {
  readonly group = new THREE.Group();
  private near: THREE.Mesh; private far: THREE.Mesh; private shade: THREE.Mesh;
  private centre: THREE.Vector3;
  private seed = 6211;
  private words = new Carving();

  constructor(private world: World, private assets: GameAssets) {
    const stone = assets.props.get('seaFall')![0], look = dressMaterial(stone, assets.tex);
    this.near = new THREE.Mesh(stone.lods[0], look.mat); this.far = new THREE.Mesh(stone.lods[1], look.mat);
    // close by the plain model throws the shadow, drawn in a little so that it never darkens the fine one
    const thin = stone.lods[1].clone(), p = thin.getAttribute('position').clone() as THREE.BufferAttribute, q = thin.getAttribute('normal');
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) - q.getX(i) * 0.12, p.getY(i) - q.getY(i) * 0.12, p.getZ(i) - q.getZ(i) * 0.12);
    thin.setAttribute('position', p);
    this.shade = new THREE.Mesh(thin, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    this.shade.castShadow = this.far.castShadow = true;
    this.near.receiveShadow = this.far.receiveShadow = true;
    for (const m of [this.near, this.far, this.shade]) { m.matrixAutoUpdate = false; this.group.add(m); }
    const [cx, cz] = out(-10, 0);
    this.centre = new THREE.Vector3(cx, 22, cz);

    for (const [x, z] of covered(world.meta)) world.keepClear(x, z, 2.4);
    for (const [u, w] of WAY) world.keepClear(...out(u, w), 1.9);
    for (const c of [LEDGE, TOP]) world.keepClear(...out(c.u, c.w), c.r + 1.2);
    world.keepClear(...out(3, -0.6), 9.4); world.keepClear(...out(12, -4), 4.5);
    world.keepClear(SLABS.x, SLABS.z, 2);
    world.keepClear(NAME.x, NAME.z, 1.6);
    for (const b of BENCHES) world.keepClear(...out(b.u, b.w), 1.4);
    for (const b of POOLS) {
      const [x, z] = out(b.u, b.w), r = Math.max(b.ru, b.rw) * 1.4;
      world.pools.push({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, level: b.y, bottom: b.y - b.deep - 0.5, within: (px, pz) => inPool(b, px, pz) });
    }
  }

  private rnd(): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return (this.seed >>> 0) / 4294967296; }

  build(dressing: Dressing, rests: RestSpot[]): void {
    // what the feet and hands meet is the plainer of the two models
    const g = this.assets.props.get('seaFall')![0].lods[1], p = g.getAttribute('position'), index = g.index!, tris = new Array<number>(index.count * 3);
    for (let i = 0; i < index.count; i++) { const v = index.getX(i); tris[i * 3] = p.getX(v); tris[i * 3 + 1] = p.getY(v); tris[i * 3 + 2] = p.getZ(v); }
    dressing.solid('seaFall', tris);
    this.green(dressing);
    this.bridge(dressing);
    this.furnish(dressing, rests);
    const [sx, sz] = out(SPRING.u, SPRING.w);
    dressing.place('springRocks', sx, sz, Math.atan2(OUT.x, OUT.z), { y: this.springLevel(), scale: SPRING.scale, solid: 'mesh', far: 260 });
  }

  /** What people have added: the pins and the coil of the fixed rope, benches, the stone with the name. */
  private furnish(dressing: Dressing, rests: RestSpot[]): void {
    for (const s of [-0.16, 0.16]) { const [x, z] = out(ROPE.u, ROPE.w + s); dressing.place('piton', x, z, Math.atan2(OUT.x, OUT.z), { y: TOP.y - 0.02, scale: 1.3, far: 60 }); }
    const [cx, cz] = out(ROPE.u - 1.3, ROPE.w + 1.5);
    dressing.place('ropeCoils', cx, cz, 0.9, { y: TOP.y - 0.03, solid: 'low', far: 90 });
    for (const b of BENCHES) {
      const [x, z] = out(b.u, b.w), [fx, fz] = out(b.face[0], b.face[1]), yaw = Math.atan2(fx - x, fz - z), y = this.world.groundAt(x, z, b.u < 0 ? TOP.y + 0.3 : 4) - 0.03;
      dressing.place('stoneBench', x, z, yaw, { y, solid: 'low', far: 170 });
      for (const e of [-0.36, 0.36]) rests.push({ x: x + Math.cos(yaw) * e, y: y + 0.46, z: z - Math.sin(yaw) * e, yaw, pose: 'chair', text: b.text, r: 0.9 });
    }
    const y = this.world.terrainAt(NAME.x, NAME.z) - 0.14;
    dressing.place('wordRockA', NAME.x, NAME.z, NAME.yaw, { y, solid: 'low', far: 260 });
    this.words.add({ text: '海崖瀑布', on: 'wordRockA', x: NAME.x, y, z: NAME.z, yaw: NAME.yaw, side: 0.08, up: 0.76 });
    this.group.add(...this.words.meshes(this.assets));
  }

  /** The water at the foot of the spring stones. */
  springLevel(): number { return 56.5; }

  /** Ferns in the wet joints, creepers down the walls between them. */
  private green(dressing: Dressing): void {
    HOLDS.forEach(([w, y, u, nw, ny, nu], i) => {
      const [x, z] = out(u, w), yaw = Math.atan2(OUT.x * nu + ALONG.x * nw, OUT.z * nu + ALONG.z * nw) + (this.rnd() - 0.5) * 0.9, up = Math.min(1, ny);
      dressing.place(['fernA', 'fernB', 'fernC', 'fernD'][i % 4], x, z, yaw, { y: y - 0.06, pitch: 0.15 + 0.75 * (1 - up), scale: 0.62 + this.rnd() * 0.55, far: 130 });
    });
  }

  /** Two long slabs on two blocks, over the brook of the hot springs. */
  private bridge(dressing: Dressing): void {
    const tex = this.assets.tex, opts: FoliageOpts = { kind: 'tri-stone', windAmp: 0, barkTex: tex.stone_c, barkNormal: tex.stone_n, barkScale: 0.5, cutaway: false }, m = new Masonry(), { x, z, y, half, long } = SLABS;
    for (const [a, b, k] of [[-half, -0.03, 0.9], [0.03, half, 0.82]] as const) {
      const r = (): number => (this.rnd() - 0.5) * 0.09, rim: P3[] = [[x + a, y, z - long / 2 + r()], [x + (a + b) / 2, y, z - long / 2 - 0.05 + r()], [x + b, y, z - long / 2 + r()], [x + b, y, z + long / 2 + r()], [x + (a + b) / 2, y, z + long / 2 + 0.05 + r()], [x + a, y, z + long / 2 + r()]];
      m.slab(rim, 0.2, [k, k * 0.97, k * 0.9], 0.04, 0.4);
    }
    for (const s of [-1, 1]) m.slab([[x - half - 0.12, y - 0.19, z + s * 1.18 - 0.28], [x - half - 0.12, y - 0.19, z + s * 1.18 + 0.28], [x + half + 0.12, y - 0.19, z + s * 1.18 + 0.28], [x + half + 0.12, y - 0.19, z + s * 1.18 - 0.28]].map((c) => c as unknown as P3), 0.75, [0.72, 0.7, 0.62], 0.05, 0.6);
    const b = new StaticBatch([{ geometry: m.geometry(), matrix: new THREE.Matrix4(), far: 200, shade: 60 }], makePropMaterial(opts), false, ['position', 'normal', 'color']);
    b.customDepthMaterial = makeDepthMaterial(opts); b.castShadow = b.receiveShadow = true;
    dressing.batch(b);
    this.world.addDeck(x, z - long / 2, y, x, z + long / 2, y, half, undefined, undefined, 0.25, 0.25);
  }

  update(cam: THREE.Vector3): void {
    const near = cam.distanceTo(this.centre) < NEAR;
    this.near.visible = this.shade.visible = near;
    this.far.visible = !near;
  }
}
