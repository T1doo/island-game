import * as THREE from 'three';
import { pass } from './passes';

/** A mesh that exists only for the shadow map. */
class ShadowMesh extends THREE.Mesh {
  /** the parts it stands in for */
  of: THREE.Mesh[] = [];
  override intersectsFrustum(frustum: THREE.Frustum): boolean { return frustum === pass.shadow && super.intersectsFrustum(frustum); }
}

// (nothing of it reaches the picture even when everything is drawn once at the start, see Game.prewarm)
const unseen = (side: THREE.Side) => { const m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side }); m.name = 'shadow-only'; return m; };
const ONE = unseen(THREE.FrontSide), BOTH = unseen(THREE.DoubleSide);
const made = new Map<string, THREE.BufferGeometry>();

/**
 * A model is drawn once per material, but its shadow is one colour: give it a single mesh for the shadow map in place
 * of one per part. A car went from 22 shadow draws to 6.
 *
 * Without `still`, only sibling meshes that sit exactly at their parent are joined, so anything under a group of its
 * own (a wheel, a rotor) keeps moving. With `still`, everything under `root` is joined as it stands now, except the
 * branches in `skip`.
 * Cloth that sways, plants and skinned bodies are left alone. Call it when materials and `castShadow` are settled.
 */
export function joinShadows(root: THREE.Object3D, still = false, skip?: ReadonlySet<THREE.Object3D>): void {
  if (still) {
    const list: THREE.Mesh[] = [];
    const walk = (o: THREE.Object3D) => { if (skip?.has(o)) return; if (casts(o)) list.push(o as THREE.Mesh); o.children.forEach(walk); };
    root.updateMatrixWorld(true);
    walk(root);
    const inv = root.matrixWorld.clone().invert();
    join(root, list, (m) => new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    return;
  }
  const parents: THREE.Object3D[] = [];
  root.traverse((o) => { if (o.children.length > 1) parents.push(o); });
  for (const p of parents) join(p, p.children.filter((c): c is THREE.Mesh => { if (!casts(c)) return false; c.updateMatrix(); return c.matrix.equals(IDENTITY); }), null);
}

/** A mesh that throws the shadow of `geo` and is not seen itself. */
export function shadowOnly(geo: THREE.BufferGeometry): THREE.Mesh {
  const m = new ShadowMesh(geo, BOTH);
  m.name = 'shadow'; m.castShadow = true;
  return m;
}

/** Undo it for the direct children of `g`: before a model is taken apart. */
export function splitShadows(g: THREE.Object3D): void {
  for (const c of [...g.children]) if (c instanceof ShadowMesh) { for (const m of c.of) m.castShadow = true; g.remove(c); }
}

function casts(o: THREE.Object3D): boolean {
  const m = o as THREE.InstancedMesh & THREE.SkinnedMesh;
  if (!m.isMesh || !m.castShadow || !m.visible || m.isSkinnedMesh || (m as unknown as THREE.BatchedMesh).isBatchedMesh || Array.isArray(m.material) || m instanceof ShadowMesh) return false;
  if (m.isInstancedMesh && (m.count !== 1 || m.instanceMatrix.count !== 1 || !_m.fromArray(m.instanceMatrix.array).equals(IDENTITY))) return false;
  const mat = m.material as THREE.Material;
  // (a depth material of its own means wind or cut-out leaves, unless the mesh says it is rigid)
  return !(m.customDepthMaterial && !m.userData.rigid) && !(mat.alphaTest > 0) && mat.visible;
}

function join(parent: THREE.Object3D, list: THREE.Mesh[], at: ((m: THREE.Mesh) => THREE.Matrix4) | null): void {
  for (const both of [false, true]) {
    const some = list.filter((m) => { const s = (m.material as THREE.Material); return ((s.shadowSide ?? s.side) === THREE.DoubleSide) === both; });
    if (some.length < 2) continue;
    const key = at ? '' : some.map((m) => m.geometry.uuid).join();
    let geo = key ? made.get(key) : undefined;
    if (!geo) { geo = outline(some, at); if (key) made.set(key, geo); }
    const mesh = new ShadowMesh(geo, both ? BOTH : ONE);
    mesh.name = 'shadow'; mesh.castShadow = true;
    for (const m of some) m.castShadow = false;
    mesh.of = some;
    parent.add(mesh);
  }
}

/** The bare surface of several meshes as one. */
function outline(list: THREE.Mesh[], at: ((m: THREE.Mesh) => THREE.Matrix4) | null): THREE.BufferGeometry {
  let nv = 0, ni = 0;
  for (const m of list) { const p = m.geometry.getAttribute('position'); nv += p.count; ni += m.geometry.index?.count ?? p.count; }
  const pos = new Float32Array(nv * 3), index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const v = new THREE.Vector3();
  let iv = 0, ii = 0;
  for (const m of list) {
    const p = m.geometry.getAttribute('position'), idx = m.geometry.index, mat = at?.(m), flip = !!mat && mat.determinant() < 0;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (mat) v.applyMatrix4(mat); v.toArray(pos, (iv + i) * 3); }
    const n = idx?.count ?? p.count, from = ii;
    for (let i = 0; i < n; i++) index[ii++] = iv + (idx ? idx.getX(i) : i);
    if (flip) for (let i = from; i < ii; i += 3) { const t = index[i]; index[i] = index[i + 1]; index[i + 1] = t; }
    iv += p.count;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeBoundingSphere();
  return geo;
}

/** Plainly coloured meshes that never move against each other as one mesh, their colours in the vertices (for a building seen from afar). */
export function joinPlain(root: THREE.Object3D): THREE.Mesh | null {
  const list: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>[] = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) list.push(o as (typeof list)[number]); });
  if (!list.length) return null;
  const inv = root.matrixWorld.clone().invert();
  const at = (m: THREE.Mesh) => new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
  const geo = outline(list, at), n = geo.getAttribute('position').count, nor = new Float32Array(n * 3), col = new Float32Array(n * 3), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  let k = 0;
  for (const m of list) {
    const a = m.geometry.getAttribute('normal'), c = m.material.color;
    nm.getNormalMatrix(at(m));
    for (let i = 0; i < a.count; i++, k++) { v.fromBufferAttribute(a, i).applyMatrix3(nm).normalize().toArray(nor, k * 3); c.toArray(col, k * 3); }
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

const IDENTITY = new THREE.Matrix4(), _m = new THREE.Matrix4();
