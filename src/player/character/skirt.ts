import * as THREE from 'three';

/** What a body's skirt needs to know, worked out once: its points (one per place, however often the mesh repeats it) and how thick the thighs are. */
interface Pattern { of: Int32Array; at: Float32Array; weight: Float32Array; free: Float32Array; out: Float32Array; links: Int32Array; from: Int32Array; thigh: Float32Array }
const patterns = new WeakMap<THREE.BufferGeometry, Pattern>();
const BONES = ['pelvis', 'thigh_l', 'thigh_r'] as const, BINS = 10;

function pattern(meshes: THREE.SkinnedMesh[], body: THREE.SkinnedMesh, rest: (name: string) => THREE.Vector3): Pattern {
  const known = patterns.get(meshes[0].geometry);
  if (known) return known;
  const key = new Map<string, number>(), at: number[] = [], weight: number[] = [], of: number[] = [], near: Set<number>[] = [], v = new THREE.Vector3();
  const ids = BONES.map((b) => meshes[0].skeleton.bones.findIndex((x) => x.name === b));
  for (const m of meshes) {
    const p = m.geometry.getAttribute('position'), si = m.geometry.getAttribute('skinIndex'), sw = m.geometry.getAttribute('skinWeight'), base = of.length;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`;
      let n = key.get(k);
      if (n === undefined) { n = key.size; key.set(k, n); at.push(v.x, v.y, v.z); near.push(new Set()); const w = [0, 0, 0]; for (let c = 0; c < 4; c++) { const b = ids.indexOf(si.getComponent(i, c)); if (b >= 0) w[b] += sw.getComponent(i, c); } weight.push(...w); }
      of.push(n);
    }
    const ix = m.geometry.index!;
    for (let t = 0; t < ix.count; t += 3) for (let e = 0; e < 3; e++) { const a = of[base + ix.getX(t + e)], b = of[base + ix.getX(t + (e + 1) % 3)]; if (a !== b) { near[a].add(b); near[b].add(a); } }
  }
  const box = new THREE.Box3().setFromArray(at), mid = box.getCenter(new THREE.Vector3()), y0 = box.max.y - 0.03, n = key.size, free: number[] = [], out: number[] = [];
  for (let i = 0; i < n; i++) {
    const dx = at[i * 3] - mid.x, dz = at[i * 3 + 2] - mid.z, r = Math.hypot(dx, dz) || 1;
    free.push(THREE.MathUtils.clamp((y0 - at[i * 3 + 1]) / (y0 - box.min.y), 0, 1) ** 1.5); out.push(dx / r, dz / r);
  }
  // the thighs, as thick as they are on the outside at each tenth of the way to the knee
  const hip = rest('thigh_l'), axis = rest('calf_l').sub(hip), len = axis.length(), p = body.geometry.getAttribute('position'), seen: number[][] = Array.from({ length: BINS + 1 }, () => []);
  axis.divideScalar(len);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).sub(hip);
    const s = v.dot(axis) / len;
    if (p.getX(i) < 0.004 || s < 0 || s > 1.02) continue;
    seen[Math.min(BINS, Math.round(s * BINS))].push(v.addScaledVector(axis, -s * len).length());
  }
  const thigh = seen.map((d) => { d.sort((a, b) => a - b); return (d[Math.floor(d.length * 0.8)] ?? 0.08) + 0.01; });
  const links: number[] = [], from = [0];
  for (const s of near) { links.push(...s); from.push(links.length); }
  const made = { of: new Int32Array(of), at: new Float32Array(at), weight: new Float32Array(weight), free: new Float32Array(free), out: new Float32Array(out), links: new Int32Array(links), from: new Int32Array(from), thigh: new Float32Array(thigh) };
  patterns.set(meshes[0].geometry, made);
  return made;
}

const P = new THREE.Vector3(), D = new THREE.Vector3(), AX = new THREE.Vector3(), M = new THREE.Matrix4(), M3 = new THREE.Matrix3();

/**
 * The skirt of one character. The graphics card bends it with the hips and thighs like any other garment; before that, this
 * moves its points so that it swings, lies down on a raised thigh, and never lets a leg through.
 */
export class Skirt {
  private p: Pattern;
  private push: Float32Array; private next: Float32Array;
  private bones: THREE.Bone[]; private inverse: THREE.Matrix4[];
  private hips: THREE.Vector3[]; private knees: THREE.Vector3[];

  constructor(private meshes: THREE.SkinnedMesh[], body: THREE.SkinnedMesh) {
    const sk = meshes[0].skeleton, index = (n: string) => sk.bones.findIndex((b) => b.name === n);
    this.bones = BONES.map((b) => sk.bones[index(b)]);
    this.inverse = BONES.map((b) => sk.boneInverses[index(b)]);
    const rest = (n: string) => new THREE.Vector3().setFromMatrixPosition(M.copy(sk.boneInverses[index(n)]).invert());
    this.p = pattern(meshes, body, rest);
    this.hips = ['thigh_l', 'thigh_r'].map(rest); this.knees = ['calf_l', 'calf_r'].map(rest);
    this.push = new Float32Array(this.p.at.length); this.next = new Float32Array(this.p.at.length);
    // this character's own copy of the points
    for (const m of meshes) {
      const src = m.geometry, g = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(src.attributes)) g.setAttribute(name, name === 'position' ? (a.clone() as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage) : a);
      g.setIndex(src.index); g.boundingSphere = src.boundingSphere; g.boundingBox = src.boundingBox;
      m.geometry = g;
    }
  }

  /** `x`, `z`: how far the hem swings to the left and forwards, `wide`: how far it spreads (metres). The bones' world matrices are up to date. */
  update(x: number, z: number, wide: number): void {
    const { of, at, weight, free, out, links, from, thigh } = this.p, n = free.length, push = this.push;
    // thighs as seen from the hips: identity while standing
    const back = M.multiplyMatrices(this.bones[0].matrixWorld, this.inverse[0]).invert();
    const T = [1, 2].map((i) => new THREE.Matrix4().multiplyMatrices(back, this.bones[i].matrixWorld).multiply(this.inverse[i]));
    const knees = this.knees.map((k, i) => k.clone().applyMatrix4(T[i])), lens = knees.map((k, i) => k.distanceTo(this.hips[i]));
    const raised = knees.map((k, i) => THREE.MathUtils.smoothstep((k.z - this.hips[i].z) / lens[i], 0.3, 0.9));
    const a = T[0].elements, b = T[1].elements;
    for (let i = 0; i < n; i++) {
      const j = i * 3, f = free[i], wp = weight[j], wl = weight[j + 1], wr = weight[j + 2];
      const spread = wide - 0.09 * (raised[0] * wl + raised[1] * wr);
      const px = at[j] + (x + out[i * 2] * spread) * f, py = at[j + 1] + Math.max(0, wide) * 0.25 * f, pz = at[j + 2] + (z + out[i * 2 + 1] * spread) * f;
      P.set(
        px * wp + (a[0] * px + a[4] * py + a[8] * pz + a[12]) * wl + (b[0] * px + b[4] * py + b[8] * pz + b[12]) * wr,
        py * wp + (a[1] * px + a[5] * py + a[9] * pz + a[13]) * wl + (b[1] * px + b[5] * py + b[9] * pz + b[13]) * wr,
        pz * wp + (a[2] * px + a[6] * py + a[10] * pz + a[14]) * wl + (b[2] * px + b[6] * py + b[10] * pz + b[14]) * wr,
      );
      let mx = 0, my = 0, mz = 0;
      for (let s = 0; s < 2; s++) {
        AX.subVectors(knees[s], this.hips[s]).divideScalar(lens[s]);
        D.subVectors(P, this.hips[s]);
        const t = D.dot(AX) / lens[s];
        if (t < 0 || t > 1) continue;
        D.addScaledVector(AX, -t * lens[s]);
        const u = t * BINS, k = Math.min(BINS - 1, Math.floor(u)), r = (thigh[k] + (thigh[k + 1] - thigh[k]) * (u - k)) * Math.min(1, 0.75 + t * 2), d = D.length();
        if (d > r || d < 1e-5) continue;
        const g = (r - d) / d; mx += D.x * g; my += D.y * g; mz += D.z * g;
      }
      // back into the frame the points are kept in
      if (mx || my || mz) {
        M3.set(wp + a[0] * wl + b[0] * wr, a[4] * wl + b[4] * wr, a[8] * wl + b[8] * wr, a[1] * wl + b[1] * wr, wp + a[5] * wl + b[5] * wr, a[9] * wl + b[9] * wr, a[2] * wl + b[2] * wr, a[6] * wl + b[6] * wr, wp + a[10] * wl + b[10] * wr);
        if (Math.abs(M3.determinant()) > 0.15) { D.set(mx, my, mz).applyMatrix3(M3.invert()); if (D.lengthSq() < 0.04) { mx = D.x; my = D.y; mz = D.z; } else mx = my = mz = 0; } else mx = my = mz = 0;
      }
      push[j] = px - at[j] + mx; push[j + 1] = py - at[j + 1] + my; push[j + 2] = pz - at[j + 2] + mz;
    }
    // the cloth spreads what pushes it
    const next = this.next;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) {
        let s = 0; for (let k = from[i]; k < from[i + 1]; k++) s += push[links[k] * 3 + c];
        next[i * 3 + c] = push[i * 3 + c] * 0.6 + (s / (from[i + 1] - from[i])) * 0.4;
      }
      push.set(next);
    }
    let o = 0;
    for (const m of this.meshes) {
      const q = m.geometry.getAttribute('position') as THREE.BufferAttribute, arr = q.array as Float32Array;
      for (let i = 0; i < q.count; i++, o++) { const j = of[o] * 3; arr[i * 3] = at[j] + push[j]; arr[i * 3 + 1] = at[j + 1] + push[j + 1]; arr[i * 3 + 2] = at[j + 2] + push[j + 2]; }
      q.needsUpdate = true;
    }
  }

  dispose(): void { for (const m of this.meshes) m.geometry.dispose(); }
}
