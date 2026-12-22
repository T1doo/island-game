import * as THREE from 'three';
import type { GameAssets } from '../../core/Assets';
import { StaticBatch, type BatchItem } from '../../render/StaticBatch';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../../render/materials';
import { Carving, type CarvedText } from '../Carving';
import type { Dressing, PlaceOptions } from '../Dressing';
import { Masonry } from '../Masonry';
import { Terrace } from '../Terrace';
import type { TrailSide } from '../TrailSide';
import type { World } from '../World';
import { onTop, TOP, TOP_DOOR, TOP_EDGE } from './top';

/** The round of stones before the round window, with the armillary sphere on it, and the bed of the pine (metres on the terrace). */
const ROSE = { x: -0.7, z: 2.55, r: 1.75 }, BED = { x: -3.45, z: -2.75, r: 0.95 };
/** The house: its middle on the terrace and the height of its floor (PLINTH in tools/blender/scenery_teahouse.py). */
export const HOUSE = { x: 1.75, z: -1.5, floor: 0.34 };
export interface TeaSpot { x: number; y: number; z: number; yaw: number; sphere: { x: number; y: number; z: number } }
const DETAIL = 120, WARM: [number, number, number] = [0.92, 0.6, 0.32];

/** The summit of 石门岛: a walled terrace in place of the bare needle, with the tea house 听潮轩 on it. */
export class TeaHouse {
  /** For whoever plays here (src/game/play/TeaRoom.ts): the middle of the floor, the way the house looks, the middle of the armillary sphere. */
  readonly spot: TeaSpot = { ...onTop(HOUSE.x, HOUSE.z), y: TOP.y + HOUSE.floor, yaw: TOP.yaw, sphere: { ...onTop(ROSE.x, ROSE.z), y: TOP.y + 1.5 } };
  private terrace: Terrace;
  private carving = new Carving();
  private items: { asset: string; x: number; z: number; yaw: number; o: PlaceOptions }[] = [];

  constructor(private world: World, side: TrailSide) {
    this.terrace = new Terrace(world, TOP, TOP_EDGE, [0, 0], 9127);
    for (let a = -7; a <= 7; a += 3.4) for (let b = -6; b <= 7; b += 3.4) { const p = onTop(a, b); world.keepClear(p.x, p.z, 2.6); }
    const lantern = (x: number, z: number) => { const p = onTop(x, z); side.lantern(p.x, TOP.y, p.z, TOP.yaw); };
    lantern(-4.7, 0.72); lantern(-4.7, 3.78); lantern(4.2, 3.1);
    // the house and what stands in it, the writing over and beside its gate, the scroll on its wall
    this.put('teaHouse', HOUSE.x, HOUSE.z, 0, { solid: 'mesh', far: 1500 });
    this.put('teaRoom', HOUSE.x, HOUSE.z, 0, { solid: 'mesh', far: 70 });
    const write = (text: CarvedText, x: number, y: number, z: number) => { this.carving.add({ text, ...onTop(HOUSE.x + x, HOUSE.z + z), y: TOP.y + HOUSE.floor + y, yaw: TOP.yaw - Math.PI / 2 }); };
    write('匾 听潮轩', -3.026, 2.5, 0);
    write('一壶新水煎云影', -2.982, 1.32, 1.56); write('半壁圆窗纳海潮', -2.982, 1.32, -1.56);
    write('听潮', 2.64, 1.72, 0.3);
    this.put('armillary', ROSE.x, ROSE.z, Math.PI / 2 - TOP.yaw, { solid: 'mesh', far: 260 });
    // a pine by the gate with azaleas at its foot
    this.put('greetPine', BED.x, BED.z, 1.75, { y: TOP.y + 0.3, solid: 'post', scale: 0.54, far: 600 });
    for (const [x, z, s, kind] of [[-3.05, -2.3, 0.55, 'azaleaPink'], [-3.95, -2.45, 0.5, 'azaleaRed'], [-3.2, -3.3, 0.5, 'azaleaRed']] as const) this.put(kind, x, z, x * 7, { y: TOP.y + 0.24, scale: s, far: 120 });
    // light: the lantern in the middle of the room, the two before the gate
    const lamp = (x: number, y: number, z: number, r: number, halo: number, on = HOUSE.floor, dim = 0.7) => { side.lamps.push({ ...onTop(HOUSE.x + x, HOUSE.z + z), y: TOP.y + HOUSE.floor + y, r, color: WARM.map((c) => c * dim) as [number, number, number], halo, floor: TOP.y + on }); };
    lamp(0, 2.3, 0, 5.2, 0.35, HOUSE.floor, 0.42); lamp(-3.24, 2.5, 1.56, 4.2, 0.22, 0, 0.26); lamp(-3.24, 2.5, -1.56, 4.2, 0.22, 0, 0.26);
    { const p = onTop(4.75, 0.9); side.bench(p.x, TOP.y, p.z, TOP.yaw + Math.PI / 2); }       // westwards, for the sunset
  }

  private put(asset: string, x: number, z: number, yaw: number, o: PlaceOptions): void {
    this.items.push({ asset, ...onTop(x, z), yaw: TOP.yaw + yaw, o: { y: TOP.y, ...o } });
  }

  /** For the camera: how far a ray from inside the room gets before it meets a wall or the beams, at most `max`. */
  clip(o: THREE.Vector3, d: THREE.Vector3, max: number): number {
    const s = this.spot, c = Math.cos(s.yaw), n = Math.sin(s.yaw), dx = o.x - s.x, dz = o.z - s.z;
    if (dx * dx + dz * dz > 16) return max;
    let free = max;
    for (const [at, way, lo, hi] of [[dx * c - dz * n, d.x * c - d.z * n, -2.6, 2.6], [dx * n + dz * c, d.x * n + d.z * c, -1.95, 1.9], [o.y - s.y, d.y, 0, 2.75]]) {
      if (at < lo || at > hi) return max;
      if (Math.abs(way) > 1e-4) free = Math.min(free, ((way > 0 ? hi : lo) - at) / way);
    }
    return free;
  }

  build(assets: GameAssets, dressing: Dressing): void {
    const tex = assets.tex, solids: number[] = [], t = this.terrace, one = new THREE.Matrix4();
    const opts: FoliageOpts = { kind: 'tri-stone', windAmp: 0, barkTex: tex.stone_c, barkNormal: tex.stone_n, barkScale: 0.5, cutaway: false };
    const mat = makePropMaterial(opts), depth = makeDepthMaterial(opts), far = new Masonry(), m = new Masonry();
    t.slabs(m, (q) => q.every(([a, b]) => Math.hypot(a - ROSE.x, b - ROSE.z) < ROSE.r - 0.12));
    t.coping(m, (i, [, z]) => i === 0 && Math.abs(z - TOP_DOOR.z) < TOP_DOOR.half + 0.3);
    t.rose(m, ROSE);
    t.bed(m, solids, BED);
    t.floor(far, solids);
    const near: BatchItem[] = [m, ...t.walls(far, solids)].map((g) => ({ geometry: g.geometry(), matrix: one, far: DETAIL, shade: 60 }));
    const rail = t.railing(assets, solids, (i, a, b) => (i === 0 ? [[a, [a[0], TOP_DOOR.z + TOP_DOOR.half]], [[a[0], TOP_DOOR.z - TOP_DOOR.half], b]] : null));
    for (const items of [[...near, ...rail], [{ geometry: far.geometry(), matrix: one, far: 1e6, shade: 200 }]]) {
      const b = new StaticBatch(items, mat, false, ['position', 'normal', 'color']);
      b.customDepthMaterial = depth; b.castShadow = b.receiveShadow = true;
      dressing.batch(b);
    }
    dressing.solid('teaTerrace', solids);
    for (const i of this.items) dressing.place(i.asset, i.x, i.z, i.yaw, i.o);
    for (const c of this.carving.meshes(assets)) dressing.adopt(c, new THREE.Vector3(TOP.x, TOP.y + 2, TOP.z), 8, 160);
  }
}
