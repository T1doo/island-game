import * as THREE from 'three';
import { Leaf, turnLeaf } from '../../world/Leaf';
import { BEACH_GATE, BOXES, DOOR, FRONT, GATE, STABLE, YARD } from '../../world/ranch/plan';
import type { Player } from '../../player/Player';
import type { World } from '../../world/World';
import type { Models } from '../play/kit';

interface Wing { leaf: Leaf; model: 'ranchDoor' | 'ranchLeaf'; x: number; y: number; z: number; yaw: number; long: number; /** the way it opens: +1 or -1 round the hinge, and how far */ way: 1 | -1; wide: number; at: number; to: number; hold: number; /** middle of the opening, and the way through it */ mx: number; mz: number; through: readonly [number, number] }

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);

/** The half doors of the four boxes (0..3) and the two gates (4: paddock, 5: bridle path). They open by hand and for the horses, and shut again by themselves. */
export class Leaves {
  readonly list: Wing[] = [];
  readonly group = new THREE.Group();
  private meshes: { mesh: THREE.InstancedMesh; wings: Wing[] }[] = [];
  onMove: (w: { mx: number; mz: number; y: number }, opens: boolean, door: boolean) => void = () => {};

  constructor(private world: World, models: Models) {
    for (const bx of BOXES) this.add('ranchDoor', STABLE.x + bx - DOOR + 0.02, YARD.y + 0.05, STABLE.z + FRONT + 0.05, 0, 1.22, -1, 1.75, STABLE.x + bx, STABLE.z + FRONT, [0, 1]);
    for (const g of [GATE, BEACH_GATE]) this.add('ranchLeaf', g.x + 0.02, world.terrainAt(g.x, g.z), g.z + 1.45, Math.PI / 2, 2.9, 1, 1.62, g.x, g.z, [1, 0]);
    for (const name of ['ranchDoor', 'ranchLeaf'] as const) for (const part of models.parts(name)) {
      const wings = this.list.filter((w) => w.model === name), dm = models.look(part), mesh = new THREE.InstancedMesh(part.lods[0], dm.mat, wings.length), white = new THREE.Color(1, 1, 1);
      wings.forEach((_, i) => mesh.setColorAt(i, white));
      mesh.castShadow = dm.shadow; mesh.receiveShadow = true; mesh.frustumCulled = false; if (dm.depth) mesh.customDepthMaterial = dm.depth;
      this.group.add(mesh); this.meshes.push({ mesh, wings });
    }
    this.draw();
  }

  private add(model: Wing['model'], x: number, y: number, z: number, yaw: number, long: number, way: 1 | -1, wide: number, mx: number, mz: number, through: readonly [number, number]): void {
    const w: Wing = { leaf: new Leaf(y - 0.2, y + 1.26, 0.04), model, x, y, z, yaw, long, way, wide, at: 0, to: 0, hold: 0, mx, mz, through };
    this.lay(w, 0); this.world.leaves.add(w.leaf); this.list.push(w);
  }
  private lay(w: Wing, at: number): void { const a = w.yaw + w.way * w.wide * at, c = Math.cos(a), s = Math.sin(a); w.leaf.set(w.x + c * 0.04, w.z - s * 0.04, w.x + c * w.long, w.z - s * w.long); }
  private draw(): void {
    for (const { mesh, wings } of this.meshes) { wings.forEach((w, i) => mesh.setMatrixAt(i, M.compose(P.set(w.x, w.y, w.z), Q.setFromAxisAngle(UP, w.yaw + w.way * w.wide * w.at), ONE))); mesh.instanceMatrix.needsUpdate = true; }
  }

  /** Opens one, for so many seconds at least. A gate swings away from whoever comes (`from`: where they are). */
  open(i: number, hold: number, from?: { x: number; z: number }): void {
    const w = this.list[i];
    if (w.at < 0.02 && from && w.model === 'ranchLeaf') w.way = (from.x - w.mx) * w.through[0] + (from.z - w.mz) * w.through[1] > 0 ? 1 : -1;
    if (w.to === 0) this.onMove(w, true, w.model === 'ranchDoor');
    w.to = 1; w.hold = Math.max(w.hold, hold);
  }
  shut(i: number): void { const w = this.list[i]; if (w.to) { w.to = 0; w.hold = 0; this.onMove(w, false, w.model === 'ranchDoor'); } }
  isOpen(i: number): boolean { return this.list[i].at > 0.7; }
  /** The one within reach of a person, or -1. */
  beside(p: { x: number; y: number; z: number }): number {
    let best = -1, d0 = 1.25;
    this.list.forEach((w, i) => {
      if (Math.abs(w.y - p.y) > 1) return;
      const k = THREE.MathUtils.clamp(((p.x - w.leaf.ax) * (w.leaf.bx - w.leaf.ax) + (p.z - w.leaf.az) * (w.leaf.bz - w.leaf.az)) / w.long ** 2, 0, 1), d = Math.hypot(p.x - w.leaf.ax - (w.leaf.bx - w.leaf.ax) * k, p.z - w.leaf.az - (w.leaf.bz - w.leaf.az) * k);
      if (d < d0) { d0 = d; best = i; }
    });
    return best;
  }
  handle(i: number, from: { x: number; z: number }) { const w = this.list[i]; return w.leaf.handle(from, w.y + 1.0); }

  /** `horses`: the middles of all horses near; none is shut in a gate. */
  update(dt: number, player: Player, horses: readonly { x: number; z: number }[]): void {
    let moved = false;
    this.list.forEach((w, i) => {
      w.hold -= dt;
      const busy = (p: { x: number; z: number }) => Math.hypot(p.x - w.mx, p.z - w.mz) < w.long * 0.5 + 1.5, own = player.state === 'ground' || player.state === 'air';
      if (w.to && w.hold <= 0 && !horses.some(busy) && !(own && busy(player.pos))) this.shut(i);
      if (w.at === w.to) return;
      const was = w.at, step = dt * (w.model === 'ranchDoor' ? 1.5 : 0.95), near = own && Math.hypot(player.pos.x - w.x, player.pos.z - w.z) < 5;
      w.at = turnLeaf(w.leaf, w.at, w.to, step, w.long * w.wide, (at) => this.lay(w, at), near ? player.pos : null, 0.3, (x, z) => !this.world.blocked(x, z, 0.28, player.pos.y), w.through);
      moved ||= w.at !== was;
    });
    if (moved) this.draw();
  }
}
