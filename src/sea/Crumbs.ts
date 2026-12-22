import * as THREE from 'three';
import { seaMaterial } from './material';

const N = 26, LIFE = 17;

/** Crumbs of banana sinking slowly through the water, nibbled away one by one. */
export class Crumbs {
  readonly mesh: THREE.InstancedMesh;
  private at = new THREE.Vector3(); private from = -1e9;
  private m = new THREE.Matrix4();

  constructor() {
    const g = new THREE.IcosahedronGeometry(0.022, 1), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([0.95, 0.82, 0.42], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aSway', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    this.mesh = new THREE.InstancedMesh(g, seaMaterial(), N);
    this.mesh.name = 'sea-crumbs'; this.mesh.frustumCulled = false; this.mesh.visible = false;
  }

  scatter(x: number, y: number, z: number, time: number): void { this.at.set(x, y, z); this.from = time; }

  update(time: number): void {
    const t = time - this.from;
    this.mesh.visible = t >= 0 && t < LIFE;
    if (!this.mesh.visible) return;
    for (let i = 0; i < N; i++) {
      const a = i * 2.399, r = (0.12 + 0.75 * Math.sqrt(i / N)) * Math.min(1, t * 1.6), gone = 4 + (i * 0.618 % 1) * (LIFE - 5);
      const s = Math.max(0, Math.min(1, (gone - t) * 2)) * (0.6 + 0.8 * (i * 0.37 % 1));
      this.m.makeScale(s, s, s).setPosition(this.at.x + Math.cos(a + t * 0.12) * r, this.at.y + (i * 0.73 % 1 - 0.4) * 0.8 - t * 0.055, this.at.z + Math.sin(a + t * 0.12) * r);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
