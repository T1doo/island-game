import * as THREE from 'three';
import { pass } from './passes';
import { layoutOf, StaticBatch, type BatchItem } from './StaticBatch';

type Part = THREE.Mesh & Partial<Pick<THREE.InstancedMesh, 'isInstancedMesh' | 'instanceMatrix' | 'instanceColor' | 'count'>>;

/**
 * Things that move, or may be hidden, and share a material: a hundred swings, boats, bells and doors in one draw call.
 * The meshes themselves stay where the game put them and are moved, tinted, shown and hidden as before; they are only no
 * longer drawn. Before each picture the batch looks up where they are.
 */
export class MovingBatch extends StaticBatch {
  /** which mesh a copy belongs to, and how many copies each mesh has */
  private readonly starts: number[] = [];
  private readonly at: Float32Array; private readonly turns: Int32Array; private readonly paints: Int32Array;
  /** the shape each mesh had when the batch was made, and the edition of its points */
  private readonly shapes: THREE.BufferGeometry[]; private readonly editions: number[];

  constructor(private readonly parts: Part[], material: THREE.Material, private readonly scene: THREE.Scene, still: boolean) {
    const items: BatchItem[] = [], starts: number[] = [];
    for (const p of parts) {
      starts.push(items.length);
      for (let i = 0; i < sizeOf(p); i++) items.push({ geometry: p.geometry, matrix: place(p, i, new THREE.Matrix4()), tint: p.instanceColor ? new THREE.Color().fromBufferAttribute(p.instanceColor, i) : undefined, far: Infinity, shade: 0 });
    }
    super(items, material, true, null, still);
    this.starts = starts;
    this.shapes = parts.map((p) => p.geometry); this.editions = this.shapes.map(edition);
    this.at = new Float32Array(parts.length * 16); this.turns = new Int32Array(parts.length).fill(-1); this.paints = new Int32Array(parts.length).fill(-1);
    this.name = 'moving';
    this.receiveShadow = true; this.castShadow = parts.some((p) => p.castShadow);
    if (parts[0].customDepthMaterial) this.customDepthMaterial = parts[0].customDepthMaterial;
    for (const p of parts) p.layers.mask = 0;
  }

  override intersectsFrustum(frustum: THREE.Frustum): boolean {
    if (frustum !== pass.shadow) this.follow();         // (the view is asked first, then the shadow map)
    return super.intersectsFrustum(frustum);
  }

  private follow(): void {
    this.parts.forEach((p, k) => {
      const from = this.starts[k], n = sizeOf(p);
      let on = true, top: THREE.Object3D = p;
      for (let o: THREE.Object3D | null = p; o; o = o.parent) { top = o; if (!o.visible) { on = false; break; } }
      if (on && top !== this.scene) on = false;           // taken out of the world
      if (p.geometry !== this.shapes[k] || edition(p.geometry) !== this.editions[k]) { on = false; p.layers.mask = 1; }       // bent, cut into pieces or exchanged: it is drawn by itself again
      const count = on ? (p.isInstancedMesh ? p.count! : 1) : 0;
      for (let i = 0; i < n; i++) this.gone[from + i] = i < count ? 0 : 1;
      if (!count) return;
      const m = p.matrixWorld.elements, was = this.at, turn = p.instanceMatrix?.version ?? 0;
      let same = turn === this.turns[k];
      for (let e = 0, q = k * 16; e < 16 && same; e++) if (was[q + e] !== Math.fround(m[e])) same = false;
      if (!same) {
        was.set(m, k * 16); this.turns[k] = turn;
        for (let i = 0; i < n; i++) {
          this.setMatrixAt(from + i, place(p, i, _m));
          _s.copy(this.shapes[k].boundingSphere!).applyMatrix4(_m);
          this.spheres.set([_s.center.x, _s.center.y, _s.center.z, _s.radius], (from + i) * 4);
        }
      }
      // a shadow smaller than a speck is not drawn, as for any other mesh
      for (let i = 0; i < n; i++) this.shades[from + i] = p.castShadow ? this.spheres[(from + i) * 4 + 3] / Math.max(pass.speck, 1e-5) : -Infinity;
      const paint = p.instanceColor?.version ?? 0;
      if (paint !== this.paints[k] && p.instanceColor) { this.paints[k] = paint; for (let i = 0; i < n; i++) this.setColorAt(from + i, _c.fromBufferAttribute(p.instanceColor, i)); }
    });
  }
}

const edition = (g: THREE.BufferGeometry): number => (g.getAttribute('position') as THREE.BufferAttribute).version ?? 0;
const sizeOf = (p: Part): number => (p.isInstancedMesh ? p.instanceMatrix!.count : 1);
const place = (p: Part, i: number, to: THREE.Matrix4): THREE.Matrix4 => {
  if (!p.isInstancedMesh) return to.copy(p.matrixWorld);
  to.fromArray(p.instanceMatrix!.array, i * 16);
  return to.premultiply(p.matrixWorld);
};
const _m = new THREE.Matrix4(), _s = new THREE.Sphere(), _c = new THREE.Color();

/**
 * Join everything under `root` that can be drawn together. Call it once all of it is built, before the warm-up. Left
 * alone: cloth and rope whose points move, what is see-through or glows (order and size matter there), skinned and very numerous things, materials that are used
 * only once or twice, and everything in `skip`. Later changes to a mesh's place, colour, `visible`, `count` and `castShadow`
 * are followed; its material must stay.
 */
export function joinMoving(scene: THREE.Scene, root: THREE.Object3D, skip: readonly (THREE.Object3D | undefined)[] = []): void {
  const lots = new Map<string, Part[]>();
  root.updateWorldMatrix(true, true);
  const walk = (o: THREE.Object3D): void => {
    if (skip.includes(o)) return;
    const p = o as Part, m = p.material as THREE.MeshStandardMaterial;
    if (p.isMesh && !Array.isArray(p.material) && m.isMeshStandardMaterial && !m.transparent && !(p as unknown as THREE.SkinnedMesh).isSkinnedMesh && !(p as unknown as THREE.BatchedMesh).isBatchedMesh
      && p.layers.mask === 1 && p.renderOrder === 0 && p.receiveShadow && p.onBeforeRender === THREE.Object3D.prototype.onBeforeRender && sizeOf(p) <= 64
      && (p.geometry.getAttribute('position') as THREE.BufferAttribute).usage !== THREE.DynamicDrawUsage) {
      const key = `${m.uuid}|${p.customDepthMaterial?.uuid ?? ''}|${layoutOf(p.geometry)}`, lot = lots.get(key);
      if (lot) lot.push(p); else lots.set(key, [p]);
    }
    o.children.forEach(walk);
  };
  walk(root);
  for (const lot of lots.values()) {
    if (lot.length < 3) continue;
    for (const p of lot) if (!p.geometry.boundingSphere) p.geometry.computeBoundingSphere();
    root.add(new MovingBatch(lot, lot[0].material as THREE.Material, scene, lot.every((p) => p.userData.rigid)));
  }
}
