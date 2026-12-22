import * as THREE from 'three';
import { pass } from './passes';

/**
 * Which things are drawn into the shadow map. three.js draws every caster in the 170 m square around the player, also
 * those whose shadow falls behind the camera or is a dot in the distance; at the bay that was half of all draw calls.
 * A caster counts only if the way its shadow takes (its bounding sphere swept away from the sun) touches what the
 * camera sees, and if it is not tiny on the screen.
 */
export class ShadowCull {
  /** Radius over distance under which a caster is left out: about four pixels of a 1080-line picture. */
  static readonly SMALL = 0.0045;
  private readonly view = new THREE.Frustum();
    private readonly eye = new THREE.PerspectiveCamera();
  private readonly dir = new THREE.Vector3();
  private low = 0;
  private cap = 0;

  constructor(private readonly sun: THREE.DirectionalLight) {
    // the shadow pass asks this frustum about every mesh it meets
    const map = sun.shadow.getFrustum(), inMap = map.intersectsSphere.bind(map);
    pass.shadow = map;
    map.intersectsSphere = (s) => inMap(s) && this.matters(s);
  }

  /** Call before the shadow map is drawn. `slack` widens the view, for when the map is kept for another frame. */
  begin(camera: THREE.Camera, slack: boolean): void {
    let c = camera as THREE.PerspectiveCamera;
    camera.updateMatrixWorld();
    if (slack && c.isPerspectiveCamera) {
      const e = this.eye;
      e.fov = Math.min(150, c.fov + 16); e.aspect = c.aspect * 1.08; e.near = 0.01; e.far = c.far; e.updateProjectionMatrix();
      e.matrixWorld.copy(c.matrixWorld); e.matrixWorldInverse.copy(c.matrixWorldInverse);
      c = e;
    }
    this.view.setFromProjectionMatrix(_m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    this.dir.copy(this.sun.target.position).sub(this.sun.position).normalize();
    this.low = Math.min(pass.eye.y, this.sun.target.position.y) - 12;
    this.cap = 2.9 * this.sun.shadow.camera.right / Math.max(0.05, Math.hypot(this.dir.x, this.dir.z));      // across the whole map
  }

  /** Can the shadow of what is inside this sphere be seen? */
  matters(s: THREE.Sphere): boolean {
    const c = s.center, r = s.radius, cam = pass.eye, d = this.dir;
    const dx = c.x - cam.x, dy = c.y - cam.y, dz = c.z - cam.z;
    if (r * r < ShadowCull.SMALL * ShadowCull.SMALL * (dx * dx + dy * dy + dz * dz)) return false;
    const t = Math.min(this.cap, Math.max(2 * r + 12, c.y + r - this.low) / Math.max(-d.y, 0.05));
    const ex = c.x + d.x * t, ey = c.y + d.y * t, ez = c.z + d.z * t;
    for (const p of this.view.planes) {
      const n = p.normal, k = p.constant + r;
      if (n.x * c.x + n.y * c.y + n.z * c.z + k < 0 && n.x * ex + n.y * ey + n.z * ez + k < 0) return false;
    }
    return true;
  }
}
const _m = new THREE.Matrix4();
