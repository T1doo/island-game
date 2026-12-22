import * as THREE from 'three';
import * as held from '../game/held';
import { flameMaterial } from '../game/items/models';
import { Collar } from './Collar';
import type { Kind } from './Kind';
import type { Pose } from './Pose';

const M = new THREE.Matrix4(), N = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion();

/** What the player's own dog and cat wear: a collar always, a mini jetpack in the air, and the cat's ring in the water. The models are in tools/held/pals.py. */
export class Gear {
  readonly group = new THREE.Group();
  private collar: Collar; private jet: held.Held; readonly ring: held.Held | null;
  private flames: THREE.Mesh[] = []; private fire: THREE.ShaderMaterial;
  private chest = -1;
  /** 0 … 1: put on, and how hard it burns */
  private jetOn = 0; private ringOn = 0; private power = 0;

  constructor(id: 'dog' | 'cat', kind: Kind) {
    this.collar = new Collar(id, kind); this.jet = held.make(`${id}Jet`); this.ring = id === 'cat' ? held.make('catRing') : null;
    this.fire = flameMaterial(2.6);
    const size = id === 'dog' ? 1 : 0.7;
    for (const side of ['flameL', 'flameR']) {
      const geo = new THREE.ConeGeometry(0.021 * size, 0.27 * size, 14, 6, true).translate(0, -0.13 * size, 0), f = new THREE.Mesh(geo, this.fire);
      f.frustumCulled = false; this.jet.at(side).add(f); this.flames.push(f);
    }
    this.group.add(this.collar.mesh);
    for (const o of [this.jet, this.ring]) if (o) { o.matrixAutoUpdate = false; o.visible = false; this.group.add(o); }
  }

  private fix(o: THREE.Object3D, pose: Pose, joint: number, grow: number): void {
    M.compose(pose.place, pose.turn, S.setScalar(pose.scale));
    N.compose(pose.wp[joint], pose.wq[joint], S.setScalar(pose.ws[joint] * grow));
    o.matrix.multiplyMatrices(M, N); o.matrixWorldNeedsUpdate = true;
  }

  hide(): void { this.collar.mesh.visible = this.jet.visible = false; if (this.ring) this.ring.visible = false; }

  /** Call when the pose is made. `fly` 0 … 1 asks for the jetpack, `power` 0 … 1 is its thrust, `far` metres from the camera. */
  update(dt: number, time: number, pose: Pose, fly: boolean, power: number, float: boolean, far: number): void {
    if (this.chest < 0) this.chest = pose.skel.at('chest');
    const k = (now: number, on: boolean, up: number, down: number) => THREE.MathUtils.clamp(now + (on ? dt * up : -dt * down), 0, 1);
    this.jetOn = k(this.jetOn, fly, 5, 3.5); this.ringOn = k(this.ringOn, float, 4, 4);
    this.power += (power - this.power) * (1 - Math.exp(-dt * 7));
    const pop = (u: number) => u * (1 + 0.35 * Math.sin(u * Math.PI));       // comes on with a little bounce
    this.collar.mesh.visible = far < 45;
    if (far < 45) this.collar.update(pose);
    this.jet.visible = this.jetOn > 0.02 && far < 220;
    if (this.jet.visible) {
      this.fix(this.jet, pose, this.chest, pop(this.jetOn));
      this.fire.uniforms.uTime.value = time; this.fire.uniforms.uPower.value = this.power;
      for (const f of this.flames) f.visible = this.power > 0.03;
    }
    if (this.ring) this.ring.visible = this.ringOn > 0.02 && far < 160;
  }

  /** The ring lies on the water by itself; the cat sits in it. */
  float(x: number, y: number, z: number, turn: THREE.Quaternion): void {
    if (!this.ring) return;
    const u = this.ringOn;
    this.ring.matrix.compose(P.set(x, y, z), Q.copy(turn), S.setScalar(RING * u * (1 + 0.3 * Math.sin(u * Math.PI)))); this.ring.matrixWorldNeedsUpdate = true;
  }
}

/** size of the ring against its model, and how high its floor then is over its middle */
export const RING = 1.3, RING_FLOOR = -0.024 * RING;
