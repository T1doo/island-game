import * as THREE from 'three';
import type { Pose } from './Pose';

const CAP = 40, M = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3(), LIFT = new THREE.Vector3();

/**
 * The soft dark patch under the feet of an animal near the camera. The sun's shadow map leaves out the last few
 * centimetres above the ground, which is most of a cat's paw: without this they seem to hover.
 */
export class Contact {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;

  constructor() {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -24,
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz * 2.0; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vP; void main() { float k = max(0.0, 1.0 - dot(vP, vP)); gl_FragColor = vec4(0.012, 0.014, 0.02, 0.55 * k * k * (0.45 + 0.55 * k)); }',
    });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, CAP);
    this.mesh.frustumCulled = false; this.mesh.name = 'fauna-contact'; this.mesh.renderOrder = 1; this.mesh.matrixAutoUpdate = false;
    this.mesh.setMatrixAt(0, M.makeScale(1e-4, 1e-4, 1e-4)); this.mesh.count = 1;
  }

  begin(): void { this.n = 0; }

  /** `r`: the size of the animal as in the table. */
  add(pose: Pose, r: number): void {
    if (this.n >= CAP) return;
    const s = r * pose.scale;
    LIFT.set(0, 0.012, 0).applyQuaternion(pose.turn);
    this.mesh.setMatrixAt(this.n++, M.compose(P.copy(pose.place).add(LIFT), pose.turn, S.set(s * 1.7, 1, s * 3)));
  }

  end(): void { this.mesh.count = this.n || 1; this.mesh.visible = this.n > 0; if (this.n) this.mesh.instanceMatrix.needsUpdate = true; }
}
