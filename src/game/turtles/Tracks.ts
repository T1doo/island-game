import * as THREE from 'three';
import type { World } from '../../world/World';

const N = 460, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), M = new THREE.Matrix4(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/** One stroke of a turtle in the sand: the drag of the shell in the middle, a comma of a flipper on either side. */
function picture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 64;
  const g = cv.getContext('2d')!;
  const soft = (x: number, y: number, rx: number, ry: number, turn: number, c: string, a: number) => {
    g.save(); g.translate(x, y); g.rotate(turn); g.scale(rx, ry);
    const q = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(0.55, `rgba(${c},${a * 0.8})`); q.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = q; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
  };
  const drag = g.createLinearGradient(74, 0, 182, 0);
  for (const [p, a] of [[0, 0], [0.12, 0.3], [0.5, 0.14], [0.88, 0.3], [1, 0]]) drag.addColorStop(p, `rgba(96,72,40,${a})`);
  g.fillStyle = drag; g.fillRect(74, 0, 108, 64);
  for (const s of [-1, 1]) {
    soft(128 + s * 86, 35, 36, 11, s * 0.5, '84,62,34', 0.62);
    soft(128 + s * 90, 22, 30, 5, s * 0.5, '226,200,156', 0.34);          // the ridge of sand it pushed up
    soft(128 + s * 50, 44, 15, 7, s * 0.9, '84,62,34', 0.45);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** The trails that turtles leave in the sand, big and small. The oldest strokes go first, and the waves take what they reach. */
export class Tracks {
  readonly mesh: THREE.InstancedMesh;
  private next = 0; private used = 0;

  constructor(private world: World) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ map: picture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), N);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.count = 0;
  }

  /** A stroke at (x, z) by something heading along `yaw`, `wide` metres from flipper to flipper. */
  add(x: number, z: number, yaw: number, wide: number, long: number): void {
    const w = this.world, y = w.terrainAt(x, z);
    if (y < 0.22) return;
    const s = Math.sin(yaw), c = Math.cos(yaw), e = wide * 0.45, f = Math.max(0.12, long * 0.5);
    A.set(c * 2 * e, w.terrainAt(x + c * e, z - s * e) - w.terrainAt(x - c * e, z + s * e), -s * 2 * e).normalize();
    C.set(s * 2 * f, w.terrainAt(x + s * f, z + c * f) - w.terrainAt(x - s * f, z - c * f), c * 2 * f).normalize();
    B.crossVectors(C, A).normalize();
    M.makeBasis(A, B, C).scale(new THREE.Vector3(wide, 1, long)).setPosition(x, y + 0.012, z);
    this.mesh.setMatrixAt(this.next, M);
    this.next = (this.next + 1) % N; this.used = Math.min(N, this.used + 1);
    this.mesh.count = this.used; this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear(): void { for (let i = 0; i < N; i++) this.mesh.setMatrixAt(i, ZERO); this.next = this.used = 0; this.mesh.count = 0; }
}
