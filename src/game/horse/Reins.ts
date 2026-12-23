import * as THREE from 'three';

const SEG = 11, STRANDS = 3, W = 0.0085, T = 0.0025;
const A = new THREE.Vector3(), B = new THREE.Vector3(), S = new THREE.Vector3(), U = new THREE.Vector3(), P = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/**
 * The reins of all horses in one mesh: flat straps from the rings of the bit to the hands (or to where they lie on the neck),
 * and the loop of leather hanging between. They hang by their own length, so they go slack when the head comes up.
 */
export class Reins {
  readonly mesh: THREE.Mesh;
  private pos: Float32Array; private nor: Float32Array; private n = 0;
  private geo = new THREE.BufferGeometry();
  private readonly each = (SEG + 1) * 8;

  constructor(private horses: number) {
    const verts = this.each * STRANDS * horses, idx: number[] = [];
    this.pos = new Float32Array(verts * 3); this.nor = new Float32Array(verts * 3);
    for (let s = 0; s < STRANDS * horses; s++) for (let i = 0; i < SEG; i++) for (let f = 0; f < 4; f++) {
      const a = s * this.each + i * 8 + f * 2, b = a + 8;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    this.geo.setIndex(idx);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); this.geo.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshStandardMaterial({ color: 0x6b3d1f, roughness: 0.62, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.name = 'reins';
  }

  begin(): void { this.n = 0; }

  /** One strap from `a` to `b`, `long` metres of it; `out` pushes its middle aside (round the neck). */
  strand(a: THREE.Vector3, b: THREE.Vector3, long: number, out?: THREE.Vector3): void {
    if (this.n >= STRANDS * this.horses) return;
    const d = a.distanceTo(b), sag = Math.sqrt(Math.max(0, 0.375 * d * Math.max(0, long - d)));         // a shallow curve that is this much longer than the straight way
    const at = (t: number, o: THREE.Vector3) => { o.lerpVectors(a, b, t); const k = 4 * t * (1 - t); o.y -= sag * k; if (out) o.addScaledVector(out, k); return o; };
    let o = this.n++ * this.each * 3;
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG; at(t, P); at(Math.max(0, t - 0.04), A); at(Math.min(1, t + 0.04), B); S.subVectors(B, A).normalize();
      // the flat of the strap hangs upright
      U.copy(UP).addScaledVector(S, -S.y); if (U.lengthSq() < 0.02) U.set(1, 0, 0).addScaledVector(S, -S.x); U.normalize(); A.crossVectors(S, U);
      for (const [u, v, nu, nv] of FACES) {
        this.pos[o] = P.x + U.x * u + A.x * v; this.pos[o + 1] = P.y + U.y * u + A.y * v; this.pos[o + 2] = P.z + U.z * u + A.z * v;
        this.nor[o] = U.x * nu + A.x * nv; this.nor[o + 1] = U.y * nu + A.y * nv; this.nor[o + 2] = U.z * nu + A.z * nv; o += 3;
      }
    }
  }

  end(): void {
    this.mesh.visible = this.n > 0;
    this.geo.setDrawRange(0, this.n * SEG * 24);
    if (this.n) { this.geo.attributes.position.needsUpdate = true; this.geo.attributes.normal.needsUpdate = true; }
  }
}
/** the four sides of a strap, two corners each: along its width and its thickness, and the way the side faces */
const FACES: [number, number, number, number][] = [[-W, T, 0, 1], [W, T, 0, 1], [W, T, 1, 0], [W, -T, 1, 0], [W, -T, 0, -1], [-W, -T, 0, -1], [-W, -T, -1, 0], [-W, T, -1, 0]];
