import * as THREE from 'three';

const CELL = 0.034;

/** Average colour of a texture around a point, read from a small copy of it. */
class Swatch {
  private data: Uint8ClampedArray | null = null;
  constructor(tex: THREE.Texture | null, private n = 128) {
    const img = tex?.image as CanvasImageSource & { width: number } | undefined;
    if (!img || !img.width) return;
    const c = document.createElement('canvas');
    c.width = c.height = n;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, n, n);
    this.data = g.getImageData(0, 0, n, n).data;
  }
  /** the same colour everywhere: what a small print looks like from afar */
  flatten(): this {
    const d = this.data;
    if (d) {
      const sum = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += d[i + k];
      for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) d[i + k] = (sum[k] * 4) / d.length;
    }
    return this;
  }
  at(u: number, v: number, out: THREE.Color): THREE.Color {
    if (!this.data) return out.setRGB(1, 1, 1);
    const x = Math.min(this.n - 1, Math.floor((u - Math.floor(u)) * this.n)), y = Math.min(this.n - 1, Math.floor((v - Math.floor(v)) * this.n)), k = (y * this.n + x) * 4;
    return out.setRGB(this.data[k] / 255, this.data[k + 1] / 255, this.data[k + 2] / 255, THREE.SRGBColorSpace);
  }
}

let material: THREE.MeshStandardMaterial | null = null;

/**
 * One light mesh in place of a dressed character's nine: everything that is visible of it, thinned out to a tenth of
 * the triangles, the colours of skin, cloth and hair painted on the vertices. It hangs on the same skeleton, so it moves
 * the same. Drawn instead of the real thing from about twenty metres, and in the shadow map at any distance.
 */
export function farModel(model: THREE.Object3D): THREE.SkinnedMesh {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], ski: number[] = [], skw: number[] = [], idx: number[] = [];
  const cells = new Map<string, number>(), count: number[] = [];
  const v = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color(), q = new THREE.Vector2();
  let skeleton: THREE.Skeleton | null = null, bind: THREE.Matrix4 | null = null;
  const seen = (o: THREE.Object3D | null): boolean => !o || o === model || (o.visible && seen(o.parent));
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || !seen(m)) return;
    const mat = m.material as THREE.MeshStandardMaterial, g = m.geometry, name = m.name + (m.parent?.name ?? '');
    if (/Brows|Lens|Frame|Glasses/.test(name)) return;
    skeleton ??= m.skeleton; bind ??= m.bindMatrix;
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, I = g.attributes.skinIndex, S = g.attributes.skinWeight, index = g.index!;
    const swatch = new Swatch(mat.map);
    if (mat.map && mat.map.repeat.x > 1) swatch.flatten();
    const own = new Map<number, number>();
    const tone = mat.color.clone();
    const key = m.uuid.slice(0, 6);
    const vertex = (i: number): number => {
      const known = own.get(i);
      if (known !== undefined) return known;
      v.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i);
      // the two sides of a thin piece must not melt into one
      const id = `${key}|${Math.round(v.x / CELL)}|${Math.round(v.y / CELL)}|${Math.round(v.z / CELL)}|${n.z > 0 ? 1 : 0}`;
      let at = cells.get(id);
      if (at === undefined) {
        at = count.length;
        cells.set(id, at); count.push(0);
        pos.push(0, 0, 0); nor.push(0, 0, 0); col.push(0, 0, 0);
        for (let k = 0; k < 4; k++) { ski.push(I.getComponent(i, k)); skw.push(S.getComponent(i, k)); }
      }
      if (U) { q.fromBufferAttribute(U as THREE.BufferAttribute, i); if (mat.map) q.applyMatrix3(mat.map.matrix); swatch.at(q.x, q.y, c); } else c.setRGB(1, 1, 1);
      c.multiply(tone);
      pos[at * 3] += v.x; pos[at * 3 + 1] += v.y; pos[at * 3 + 2] += v.z;
      nor[at * 3] += n.x; nor[at * 3 + 1] += n.y; nor[at * 3 + 2] += n.z;
      col[at * 3] += c.r; col[at * 3 + 1] += c.g; col[at * 3 + 2] += c.b;
      count[at]++;
      own.set(i, at);
      return at;
    };
    for (let k = 0; k < index.count; k += 3) {
      const a = vertex(index.getX(k)), b = vertex(index.getX(k + 1)), d = vertex(index.getX(k + 2));
      if (a !== b && b !== d && a !== d) idx.push(a, b, d);
    }
  });
  for (let i = 0; i < count.length; i++) for (let k = 0; k < 3; k++) { pos[i * 3 + k] /= count[i]; col[i * 3 + k] = Math.min(1, col[i * 3 + k] / count[i]); }
  for (let i = 0; i < count.length; i++) { n.fromArray(nor, i * 3).normalize().toArray(nor, i * 3); }
  // clustering folds many small triangles onto the same three corners: keep one of each
  const once = new Set<string>(), kept: number[] = [];
  for (let k = 0; k < idx.length; k += 3) {
    const [a, b, d] = [idx[k], idx[k + 1], idx[k + 2]], id = [a, b, d].sort((x, y) => x - y).join('_');
    if (!once.has(id)) { once.add(id); kept.push(a, b, d); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ski, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skw, 4));
  geo.setIndex(kept);
  material ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  const mesh = new THREE.SkinnedMesh(geo, material);
  mesh.name = 'far';
  mesh.bind(skeleton!, bind!);
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
