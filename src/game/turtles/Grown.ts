import * as THREE from 'three';
import { addInstanceAnim, seaDepth, seaMaterial } from '../../sea/material';
import { turtle } from '../../sea/faunaModels';
import type { World } from '../../world/World';

/** The two big ones: the mother on the beach, the turtle in the tub. */
export const MOTHER = 0, GUEST = 1;
/** Where the sand is in the model, below its origin. */
export const BELLY = 0.045;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), T = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/** How one lies this frame: the point under its belly, which way it heads, and what its limbs do (see 'crawl' in sea/material.ts). */
export interface Lie { x: number; y: number; z: number; yaw: number; pitch?: number; roll?: number; size: number; stroke: number; row: number; dig?: number; head?: number; /** lies on the slope of the ground */ slope?: boolean }

export class Grown {
  readonly mesh: THREE.InstancedMesh;
  private anim: THREE.InstancedBufferAttribute; private marks: THREE.InstancedBufferAttribute;
  private shown = [false, false];

  constructor(private world: World) {
    this.mesh = new THREE.InstancedMesh(turtle(true), seaMaterial({ motion: 'crawl', twoSided: true, sheen: 0.1, caustics: 0.8, pattern: 'scutes', marked: true }), 2);
    this.anim = addInstanceAnim(this.mesh, () => [0, 0, 0, 0]);
    this.mesh.geometry.setAttribute('aMark', this.marks = new THREE.InstancedBufferAttribute(new Float32Array([-1, -1]), 1));
    this.mesh.customDepthMaterial = seaDepth('crawl'); this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    for (const i of [0, 1]) this.mesh.setMatrixAt(i, ZERO);
  }

  lay(i: number, o: Lie): void {
    Q.setFromEuler(E.set(o.pitch ?? 0, o.yaw, o.roll ?? 0));
    if (o.slope) { this.world.normalAt(o.x, o.z, N); T.setFromUnitVectors(UP, N); Q.premultiply(T); }
    this.mesh.setMatrixAt(i, M.compose(P.set(o.x, o.y + BELLY * o.size, o.z), Q, S.setScalar(o.size)));
    this.anim.setXYZW(i, o.stroke, o.row, o.dig ?? 0, o.head ?? 0);
    this.anim.needsUpdate = true; this.mesh.instanceMatrix.needsUpdate = true; this.shown[i] = true;
    this.mesh.visible = true;
  }
  /** The drawing on its shell (see `marked` in sea/material.ts). */
  mark(i: number, which: number): void { if (this.marks.getX(i) !== which) { this.marks.setX(i, which); this.marks.needsUpdate = true; } }
  hide(i: number): void {
    if (!this.shown[i]) return;
    this.shown[i] = false; this.mesh.setMatrixAt(i, ZERO); this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = this.shown.some(Boolean);
  }
}
