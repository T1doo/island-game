import * as THREE from 'three';

/** A hat as a thing of its own: it stands on its brim at the origin, crown up, front towards +Z, in metres. */
export interface LooseHat {
  readonly obj: THREE.Group;
  /** from the head bone to where `obj` sits when it is worn */
  readonly onHead: THREE.Matrix4;
  /** half its width, and its height */
  readonly r: number; readonly h: number;
}

const V = new THREE.Vector3(), N = new THREE.Vector3(), M = new THREE.Matrix4();

/** The rest frame of the head: from the upright model to the head bone's own axes. */
function headRest(mesh: THREE.SkinnedMesh): THREE.Matrix4 | null {
  const i = mesh.skeleton.bones.findIndex((b) => b.name === 'Head');
  return i < 0 ? null : mesh.skeleton.boneInverses[i];
}

/** Stand what hangs in `inner` (upright model units) on its lowest point. */
function finish(inner: THREE.Object3D, rest: THREE.Matrix4, scale: number): LooseHat {
  const obj = new THREE.Group(), box = new THREE.Box3().setFromObject(inner, true), c = box.getCenter(new THREE.Vector3());
  c.y = box.min.y;
  const shift = new THREE.Group();
  shift.scale.setScalar(scale); shift.position.copy(c).multiplyScalar(-scale);
  shift.add(inner); obj.add(shift);
  const onHead = rest.clone().multiply(M.makeTranslation(c.x, c.y, c.z)).multiply(new THREE.Matrix4().makeScale(1 / scale, 1 / scale, 1 / scale));
  return { obj, onHead, r: (box.max.x - box.min.x) * scale / 2, h: (box.max.y - box.min.y) * scale };
}

/**
 * A copy of a hat from the wardrobe. The worn one is skinned to the head; the copy is skinned to a single bone that
 * never bends, so that it can share the material: one material on skinned and on stiff things would have its shader
 * rebuilt at every change. `material` may swap a material for another (a band of a different colour).
 */
export function looseHat(meshes: THREE.SkinnedMesh[], scale: number, material: (m: THREE.Material) => THREE.Material = (m) => m): LooseHat | null {
  const rest = meshes.length ? headRest(meshes[0]) : null;
  if (!rest) return null;
  const inner = new THREE.Group(), bone = new THREE.Bone(), skeleton = new THREE.Skeleton([bone], [new THREE.Matrix4()]);
  inner.add(bone);
  for (const m of meshes) {
    const src = m.geometry, geo = new THREE.BufferGeometry(), n = src.getAttribute('position').count, turn = new THREE.Matrix3().getNormalMatrix(m.bindMatrix);
    // the packed model has whole-number points and a transform: made plain here
    for (const [name, a] of Object.entries(src.attributes)) {
      if (name.startsWith('_') || name.startsWith('skin')) continue;
      const out = new Float32Array(n * a.itemSize);
      for (let i = 0; i < n; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
      const at = new THREE.BufferAttribute(out, a.itemSize);
      for (let i = 0; i < n; i++) {
        if (name === 'position') { V.fromBufferAttribute(at, i).applyMatrix4(m.bindMatrix); at.setXYZ(i, V.x, V.y, V.z); }
        if (name === 'normal') { N.fromBufferAttribute(at, i).applyMatrix3(turn).normalize(); at.setXYZ(i, N.x, N.y, N.z); }
      }
      geo.setAttribute(name, at);
    }
    const weight = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) weight[i * 4] = 1;
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
    geo.setIndex(src.index);
    const copy = new THREE.SkinnedMesh(geo, material(m.material as THREE.Material));
    copy.bind(skeleton, new THREE.Matrix4());
    copy.castShadow = copy.receiveShadow = true; copy.frustumCulled = false;
    inner.add(copy);
  }
  return finish(inner, rest, scale);
}

/** A copy of a hat out of a chest: `worn` hangs from a slot whose axes are the upright model's, at the head joint. */
export function looseFind(worn: THREE.Object3D, body: THREE.SkinnedMesh, scale: number): LooseHat | null {
  const rest = headRest(body);
  if (!rest) return null;
  // only its meshes: the models themselves are things with a life of their own and cannot be cloned
  const size = (worn.userData.size as number | undefined) ?? worn.scale.x, inner = new THREE.Group(), copy = new THREE.Group();
  copy.position.copy(worn.position).add(V.setFromMatrixPosition(M.copy(rest).invert()));
  copy.quaternion.copy(worn.quaternion); copy.scale.setScalar(size);
  const walk = (o: THREE.Object3D, to: THREE.Object3D): void => {
    for (const c of o.children) {
      const m = c as THREE.Mesh, twin = m.isMesh ? new THREE.Mesh(m.geometry, m.material) : new THREE.Group();
      if (!c.visible) continue;
      twin.position.copy(c.position); twin.quaternion.copy(c.quaternion); twin.scale.copy(c.scale);
      twin.castShadow = c.castShadow; twin.receiveShadow = c.receiveShadow; twin.frustumCulled = false;
      to.add(twin); walk(c, twin);
    }
  };
  walk(worn, copy);
  inner.add(copy);
  return finish(inner, rest, scale);
}
