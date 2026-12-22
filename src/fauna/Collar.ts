import * as THREE from 'three';
import * as held from '../game/held';
import type { Kind } from './Kind';
import type { Pose, Skeleton } from './Pose';

const M = new THREE.Matrix4(), V = new THREE.Vector3(), N = new THREE.Vector3(), S = new THREE.Vector3();
/** m: how far around a point of the collar the skin has a say in where that point goes */
const REACH = 0.055;

/** A collar that gives with the neck: every point of it moves as the skin beneath it does. */
export class Collar {
  readonly mesh: THREE.SkinnedMesh;
  private skel: Skeleton | null = null;

  constructor(id: 'dog' | 'cat', private kind: Kind) {
    const model = held.make(`${id}Collar`), parts: { mesh: THREE.Mesh; m: THREE.Matrix4 }[] = [];
    model.updateMatrixWorld(true);
    model.traverse((o) => { if ((o as THREE.Mesh).isMesh) parts.push({ mesh: o as THREE.Mesh, m: o.matrixWorld.clone() }); });
    // the packed model has whole-number points and a transform: made plain here
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], index: number[] = [];
    for (const { mesh, m } of parts) {
      const g = mesh.geometry, p = g.getAttribute('position'), n = g.getAttribute('normal'), t = g.getAttribute('uv'), first = pos.length / 3, nm = new THREE.Matrix3().getNormalMatrix(m);
      for (let i = 0; i < p.count; i++) {
        V.fromBufferAttribute(p, i).applyMatrix4(m); N.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
        pos.push(V.x, V.y, V.z); nor.push(N.x, N.y, N.z); uv.push(t.getX(i), t.getY(i));
      }
      for (let i = 0; i < g.index!.count; i++) index.push(first + g.index!.getX(i));
    }
    const geo = new THREE.BufferGeometry(), count = pos.length / 3, weight = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) weight[i * 4] = 1;
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(count * 4), 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
    geo.setIndex(index);
    // its own copy: one material on skinned and on stiff things would change its shader at every turn
    const src = parts[0].mesh.material as THREE.MeshStandardMaterial, mat = src.clone();
    mat.onBeforeCompile = src.onBeforeCompile; mat.customProgramCacheKey = src.customProgramCacheKey;
    this.mesh = new THREE.SkinnedMesh(geo, mat);
    this.mesh.bind(new THREE.Skeleton([new THREE.Bone()], [new THREE.Matrix4()]), new THREE.Matrix4());
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false; this.mesh.receiveShadow = true; this.mesh.name = `${id}-collar`;
  }

  /** Once the animal is there: takes the weights of the skin around each point, and a bone for every joint. */
  private fit(skel: Skeleton): void {
    this.skel = skel;
    const geo = this.mesh.geometry, p = geo.getAttribute('position'), si = geo.getAttribute('skinIndex'), sw = geo.getAttribute('skinWeight'), neck = skel.pos(skel.at('neck'));
    const body = this.kind.near.geometry, bp = body.getAttribute('position'), bj = body.getAttribute('aJoint'), bw = body.getAttribute('aWeight'), close: number[] = [], sum = new Float64Array(skel.n);
    for (let i = 0; i < bp.count; i++) if (V.fromBufferAttribute(bp, i).distanceToSquared(neck) < 0.09) close.push(i, V.x, V.y, V.z);
    for (let i = 0; i < p.count; i++) {
      V.fromBufferAttribute(p, i).add(neck); p.setXYZ(i, V.x, V.y, V.z);
      let near = 1e9;
      for (let k = 0; k < close.length; k += 4) near = Math.min(near, (close[k + 1] - V.x) ** 2 + (close[k + 2] - V.y) ** 2 + (close[k + 3] - V.z) ** 2);
      const reach = Math.sqrt(near) + REACH;
      sum.fill(0);
      for (let k = 0; k < close.length; k += 4) {
        const d = Math.sqrt((close[k + 1] - V.x) ** 2 + (close[k + 2] - V.y) ** 2 + (close[k + 3] - V.z) ** 2);
        if (d > reach) continue;
        const w = (1 - d / reach) ** 2 + 1e-6, b = close[k];
        for (let c = 0; c < 4; c++) sum[bj.getComponent(b, c)] += w * bw.getComponent(b, c);
      }
      let total = 0;
      const best = [0, 1, 2, 3].map(() => { let j = 0; for (let q = 1; q < sum.length; q++) if (sum[q] > sum[j]) j = q; const w = sum[j]; sum[j] = 0; total += w; return [j, w]; });
      best.forEach(([j, w], c) => { si.setComponent(i, c, j); sw.setComponent(i, c, w / (total || 1)); });
    }
    p.needsUpdate = si.needsUpdate = sw.needsUpdate = true;
    const bones = skel.names.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; });
    this.mesh.bind(new THREE.Skeleton(bones, skel.names.map((_, j) => new THREE.Matrix4().makeTranslation(skel.pos(j).negate()))), new THREE.Matrix4());
  }

  update(pose: Pose): void {
    if (this.skel !== pose.skel) this.fit(pose.skel);
    M.compose(pose.place, pose.turn, S.setScalar(pose.scale));
    this.mesh.skeleton.bones.forEach((b, j) => b.matrixWorld.compose(pose.wp[j], pose.wq[j], S.setScalar(pose.ws[j])).premultiply(M));
  }
}
