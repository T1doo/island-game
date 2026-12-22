import * as THREE from 'three';

/**
 * What is being drawn right now, for things that decide by themselves whether they are worth a draw call.
 * three.js asks every mesh `intersectsFrustum(frustum)` before each pass; the shadow pass always asks with the sun's
 * own frustum, which tells the two apart.
 */
export const pass = {
  /** the frustum of the shadow map (set once by ShadowCull) */
  shadow: null as THREE.Frustum | null,
  /** where the game's camera is */
  eye: new THREE.Vector3(),
  /** things whose radius over distance is under this are about three pixels wide on a 1080-line picture (0 = draw everything) */
  speck: 0,
  /** how much nearer things look than to the naked eye (1; more through a telescope): plainer models have to wait that much longer */
  zoom: 1,
  /** true while the renderer walks the scene */
  drawing: false,
};

/**
 * While `o` is hidden, leave the positions of everything in it alone when a frame is drawn. For big things that are
 * hidden most of the time (an islander is 150 objects): walking through all of them was a tenth of the script time.
 */
export function restWhenHidden(o: THREE.Object3D): void {
  const update = o.updateMatrixWorld;
  o.updateMatrixWorld = function (force) {
    if (pass.drawing && !this.visible) this.matrixWorldNeedsUpdate = true;       // made up for when it is shown again
    else update.call(this, force);
  };
}

/** Tell where the camera is, right before a frame is drawn. A telescope sees smaller things. */
export function watchFrom(camera: THREE.PerspectiveCamera): void {
  pass.eye.setFromMatrixPosition(camera.matrixWorld);
  pass.zoom = Math.max(1, 0.52 / Math.tan(camera.fov * Math.PI / 360));
  pass.speck = 0.0015 / pass.zoom;
}

/** Lights are seen however small they are: a lamp across the bay at night is a point that glows. */
function shines(m: THREE.Material | THREE.Material[]): boolean {
  if (Array.isArray(m)) return m.some(shines);
  const s = m as THREE.MeshStandardMaterial;
  return !(s.isMeshStandardMaterial || (m as THREE.MeshLambertMaterial).isMeshLambertMaterial) || (s.emissiveIntensity > 0 && s.emissive.getHex() !== 0);
}

// Every mesh on the island passes here: what would be a speck in the distance (a telescope on the far shore, a chest
// across the mountain) is not worth a draw call. Dozens of them were in view from any beach.
THREE.Mesh.prototype.intersectsFrustum = function (this: THREE.Mesh & { boundingSphere?: THREE.Sphere | null; computeBoundingSphere?(): void }, frustum: THREE.Frustum): boolean {
  if (this.boundingSphere !== undefined) {
    if (this.boundingSphere === null) this.computeBoundingSphere!();
    _s.copy(this.boundingSphere!);
  } else {
    if (this.geometry.boundingSphere === null) this.geometry.computeBoundingSphere();
    _s.copy(this.geometry.boundingSphere!);
  }
  _s.applyMatrix4(this.matrixWorld);
  if (pass.speck > 0 && _s.radius * _s.radius < pass.speck * pass.speck * _s.center.distanceToSquared(pass.eye) && !shines(this.material)) return false;
  return frustum.intersectsSphere(_s);
};
const _s = new THREE.Sphere();
