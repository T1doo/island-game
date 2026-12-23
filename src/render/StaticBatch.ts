import * as THREE from 'three';
import { uploadOnly, whenRestored } from './lost';
import { coarser } from './melt';
import { pass } from './passes';

export interface BatchItem {
  geometry: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
  /** colour multiplied in (only when the batch is made with `tinted`) */
  tint?: THREE.Color;
  /** not drawn beyond this many metres (from its surface) */
  far: number;
  /** not drawn closer than this: a plainer model for the distance */
  near?: number;
  /** throws no shadow beyond this many metres */
  shade: number;
}

/**
 * Many different models that stand still and share one material, drawn with a single call. Each copy is still left out
 * by itself when it is out of view, too far away, or (in the shadow map) when its shadow cannot be seen. Finely made
 * models get plainer ones for the distance by themselves (melt.ts), whatever else the pack brings.
 */
export class StaticBatch extends THREE.BatchedMesh {
  /** multiplies every `far`: the draw distance setting */
  drawScale = 1;
  /** leave out copies that are only a dot in the distance (not for lamps) */
  speck = true;
  /** plain shapes that only throw a shadow */
  shadowOnly = false;
  protected readonly spheres: Float32Array;     // x, y, z, r of each item
  protected readonly fars: Float32Array;
  protected readonly nears: Float32Array;
  protected readonly shades: Float32Array;
  /** what the view and the shadow map want to see, and what is switched on at the moment */
  private readonly inView: Uint8Array;
  private readonly inShadow: Uint8Array;
  private readonly shown: Uint8Array;
  protected readonly gone: Uint8Array;
  /** geometry in use, and what else there is for each copy: number of the geometry and the distance it is good from, twice */
  private readonly level: Uint8Array; private readonly levels: Float32Array;

  /** `keep`: the attributes the material needs (all when null); every geometry must have the same ones (see `layoutOf`). */
  constructor(items: BatchItem[], material: THREE.Material, tinted = false, keep: readonly string[] | null = null, still = false) {
    const geos = [...new Set(items.map((i) => i.geometry))];
    const soft = material.alphaTest > 0 || (keep ? keep.includes('uv1') : geos.some((g) => g.getAttribute('uv1') && !still)), reach = new Map<THREE.BufferGeometry, number>();
    for (const it of items) reach.set(it.geometry, Math.max(reach.get(it.geometry) ?? 0, it.far));
    const plainer = new Map(geos.map((g) => [g, soft ? [] : coarser(g).filter((l) => l.from + 20 < reach.get(g)!)]));
    const all = [...geos, ...[...plainer.values()].flat().map((l) => l.geometry)];
    super(items.length, all.reduce((n, g) => n + g.getAttribute('position').count, 0), all.reduce((n, g) => n + (g.index?.count ?? 0), 0), material);
    this.perObjectFrustumCulled = false; this.sortObjects = false;       // both are done here, for the view and the shadow map alike
    const ids = new Map<THREE.BufferGeometry, number>();
    for (const g of all) {
      if (!g.boundingSphere) g.computeBoundingSphere();
      ids.set(g, this.addGeometry(packed(g, keep)));
    }
    const n = items.length, s = new THREE.Sphere();
    this.spheres = new Float32Array(n * 4); this.fars = new Float32Array(n); this.nears = new Float32Array(n); this.shades = new Float32Array(n); this.shown = new Uint8Array(n).fill(1); this.gone = new Uint8Array(n); this.inView = new Uint8Array(n).fill(1); this.inShadow = new Uint8Array(n).fill(1);
    items.forEach((it, i) => {
      this.addInstance(ids.get(it.geometry)!);
      this.setMatrixAt(i, it.matrix);
      if (tinted) this.setColorAt(i, it.tint ?? _white);
      s.copy(it.geometry.boundingSphere!).applyMatrix4(it.matrix);
      this.spheres.set([s.center.x, s.center.y, s.center.z, s.radius], i * 4);
      this.fars[i] = it.far; this.nears[i] = it.near ?? -Infinity; this.shades[i] = it.shade;
    });
    this.level = new Uint8Array(n); this.levels = new Float32Array(n * 5);
    items.forEach((it, i) => {
      const scale = Math.max(1, it.matrix.getMaxScaleOnAxis());
      this.levels.set([ids.get(it.geometry)!, 0, Infinity, 0, Infinity], i * 5);
      plainer.get(it.geometry)!.forEach((l, k) => this.levels.set([ids.get(l.geometry)!, l.from * scale], i * 5 + 1 + k * 2));
    });
    this.computeBoundingSphere();
    this.matrixAutoUpdate = false;
    // the models it was made from stay in memory: no need for a second copy of them here
    const room = [...Object.values(this.geometry.attributes), this.geometry.index!].map((a) => [a as THREE.BufferAttribute, a.array.length] as const);
    whenRestored(() => {
      for (const [a, n] of room) a.array = new (a.array.constructor as Float32ArrayConstructor)(n);
      for (const [g, id] of ids) this.setGeometryAt(id, packed(g, keep));
    });
    for (const [a] of room) a.clearUpdateRanges();
    uploadOnly(this.geometry, true);
  }

  /**
   * The renderer asks this for each pass, but it asks for the view first, then for the shadow map, and only then draws
   * the view. So the answers are kept apart, and `onBeforeRender` and `onBeforeShadow` switch the copies.
   */
  override intersectsFrustum(frustum: THREE.Frustum): boolean {
    const shadow = frustum === pass.shadow, S = this.spheres, cam = pass.eye, speck = this.speck ? pass.speck : 0, to = shadow ? this.inShadow : this.inView, k = this.drawScale, near = k * pass.zoom, L = this.levels, level = this.level;
    if (this.shadowOnly && !shadow) return false;
    let any = false;
    for (let i = 0, o = 0; i < to.length; i++, o += 4) {
      const c = _s.center.set(S[o], S[o + 1], S[o + 2]), r = (_s.radius = S[o + 3]), d = c.distanceTo(cam) - r;
      const see = !this.gone[i] && d < this.fars[i] * k && d >= this.nears[i] * k && (shadow ? d < this.shades[i] : r > speck * d) && frustum.intersectsSphere(_s);
      if (see) {
        any = true;
        const j = i * 5, want = d >= L[j + 4] * near ? 2 : d >= L[j + 2] * near ? 1 : 0;
        if (want !== level[i]) { level[i] = want; this.setGeometryIdAt(i, L[j + (want ? want * 2 - 1 : 0)]); }
      }
      to[i] = see ? 1 : 0;
    }
    return any;
  }

  /** Take one copy out of the picture, or put it back. */
  hide(i: number, hidden = true): void { this.gone[i] = hidden ? 1 : 0; }

  private show(want: Uint8Array): void {
    const shown = this.shown;
    for (let i = 0; i < want.length; i++) if (want[i] !== shown[i]) { shown[i] = want[i]; this.setVisibleAt(i, want[i] === 1); }
  }

  override onBeforeRender: THREE.BatchedMesh['onBeforeRender'] = (...a) => { this.show(this.inView); THREE.BatchedMesh.prototype.onBeforeRender.apply(this, a); };
  override onBeforeShadow: THREE.BatchedMesh['onBeforeShadow'] = (...a) => { this.show(this.inShadow); THREE.BatchedMesh.prototype.onBeforeShadow.apply(this, a); };
}

/** Names and sizes of a geometry's attributes: only equal ones can share a batch. */
export function layoutOf(g: THREE.BufferGeometry, keep: readonly string[] | null = null): string {
  return Object.entries(g.attributes).filter(([n]) => !keep || keep.includes(n)).map(([n, a]) => (n === 'normal' || n === 'color' ? n : `${n}${a.itemSize}`)).sort().join() + (g.index ? '|i' : '');
}

/** The same shape with its attributes in one common format, whatever the pack stored them in: normals and colours take 8 bytes each. */
export function packed(g: THREE.BufferGeometry, keep: readonly string[] | null): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  out.setIndex(g.index); out.boundingSphere = g.boundingSphere; out.boundingBox = g.boundingBox;
  for (const [name, a] of Object.entries(g.attributes)) {
    if (keep && !keep.includes(name)) continue;
    const n = a.count;
    let to: THREE.BufferAttribute;
    if (name === 'normal') {
      to = new THREE.BufferAttribute(new Int16Array(n * 4), 4, true);
      for (let i = 0; i < n; i++) to.setXYZ(i, a.getX(i), a.getY(i), a.getZ(i));
    } else if (name === 'color') {
      to = new THREE.BufferAttribute(new Uint16Array(n * 4), 4, true);
      for (let i = 0; i < n; i++) to.setXYZW(i, a.getX(i), a.getY(i), a.getZ(i), a.itemSize > 3 ? a.getW(i) : 1);
    } else if (a.array instanceof Float32Array && !(a as unknown as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) to = a as THREE.BufferAttribute;
    else {
      to = new THREE.BufferAttribute(new Float32Array(n * a.itemSize), a.itemSize);
      for (let i = 0; i < n; i++) for (let c = 0; c < a.itemSize; c++) to.setComponent(i, c, a.getComponent(i, c));
    }
    out.setAttribute(name, to);
  }
  return out;
}

const _s = new THREE.Sphere(), _white = new THREE.Color(1, 1, 1);
