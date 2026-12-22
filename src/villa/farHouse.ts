import * as THREE from 'three';

/**
 * Light stand-ins for what a house is full of. From across a beach nobody sees the weave of a chair, but its windows must
 * still show furnished, lamp-lit rooms. So all furniture becomes one mesh: colours in the vertices, points closer together than
 * a pixel at that distance joined, and lit by the same baked lamps as the real thing.
 */

/** Points in one cube of this size become one, metres. About a pixel where the stand-in takes over. */
const CELL = 0.05;
/** The page gets a breath after so many milliseconds of building. */
const SLICE = 6;

export interface Lump { pos: Float32Array; nor: Float32Array; col: Float32Array; index: Uint32Array }

const lumps = new WeakMap<THREE.BufferGeometry, Lump>();
const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();

/** One model of a furniture kit with its fine detail melted down. Its colours are the vertex colours (shade), not yet the material's. */
export function lump(g: THREE.BufferGeometry): Lump {
  const known = lumps.get(g);
  if (known) return known;
  const p = g.getAttribute('position'), a = g.getAttribute('normal'), c = g.getAttribute('color'), idx = g.index;
  const at = new Map<number, number>(), of = new Uint32Array(p.count), spot: number[] = [], pos: number[] = [], nor: number[] = [], col: number[] = [], many: number[] = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); n.fromBufferAttribute(a, i);
    const x = Math.round(v.x / CELL) + 2048, y = Math.round(v.y / CELL) + 2048, z = Math.round(v.z / CELL) + 2048, cell = (x * 4096 + y) * 4096 + z;
    // (the sides of a thin board stay apart, or their light would cancel out)
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z), side = ay >= ax && ay >= az ? (n.y > 0 ? 0 : 1) : ax >= az ? (n.x > 0 ? 2 : 3) : n.z > 0 ? 4 : 5;
    const key = cell * 6 + side;
    let k = at.get(key);
    if (k === undefined) { k = many.length; at.set(key, k); spot.push(cell); pos.push(0, 0, 0); nor.push(0, 0, 0); col.push(0, 0, 0); many.push(0); }
    of[i] = k; many[k]++;
    pos[k * 3] += v.x; pos[k * 3 + 1] += v.y; pos[k * 3 + 2] += v.z;
    nor[k * 3] += n.x; nor[k * 3 + 1] += n.y; nor[k * 3 + 2] += n.z;
    col[k * 3] += c ? c.getX(i) : 1; col[k * 3 + 1] += c ? c.getY(i) : 1; col[k * 3 + 2] += c ? c.getZ(i) : 1;
  }
  many.forEach((m, k) => { for (let j = 0; j < 3; j++) { pos[k * 3 + j] /= m; col[k * 3 + j] /= m; } });
  const index: number[] = [], seen = new Set<string>(), count = idx?.count ?? p.count;
  for (let i = 0; i < count; i += 3) {
    const t = [0, 1, 2].map((k) => of[idx ? idx.getX(i + k) : i + k]), s = t.map((k) => spot[k]);
    if (s[0] === s[1] || s[1] === s[2] || s[0] === s[2]) continue;
    const m = Math.min(t[0], t[1], t[2]), r = t.indexOf(m), key = `${m},${t[(r + 1) % 3]},${t[(r + 2) % 3]}`;
    if (seen.has(key)) continue;
    seen.add(key); index.push(...t);
  }
  const out = { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col), index: new Uint32Array(index) };
  lumps.set(g, out);
  return out;
}

/** Many placed models as one geometry. */
export async function gather(list: { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4; colour: THREE.Color }[]): Promise<THREE.BufferGeometry | null> {
  let t0 = performance.now();
  const parts: { l: Lump; matrix: THREE.Matrix4; colour: THREE.Color }[] = [];
  for (const it of list) {
    const l = lump(it.geometry);
    if (l.index.length) parts.push({ l, matrix: it.matrix, colour: it.colour });
    if (performance.now() - t0 > SLICE) { await new Promise((r) => setTimeout(r, 0)); t0 = performance.now(); }
  }
  if (!parts.length) return null;
  const nv = parts.reduce((s, p) => s + p.l.pos.length, 0), ni = parts.reduce((s, p) => s + p.l.index.length, 0);
  const pos = new Float32Array(nv), nor = new Float32Array(nv), col = new Float32Array(nv), index = new Uint32Array(ni);
  let iv = 0, ii = 0;
  for (const { l, matrix, colour } of parts) {
    nm.getNormalMatrix(matrix);
    const flip = matrix.determinant() < 0;
    for (let i = 0; i < l.pos.length; i += 3) {
      v.fromArray(l.pos, i).applyMatrix4(matrix).toArray(pos, iv + i);
      n.fromArray(l.nor, i).applyMatrix3(nm).normalize().toArray(nor, iv + i);
      col[iv + i] = l.col[i] * colour.r; col[iv + i + 1] = l.col[i + 1] * colour.g; col[iv + i + 2] = l.col[i + 2] * colour.b;
    }
    for (let i = 0; i < l.index.length; i++) index[ii + (flip ? i - (i % 3) + 2 - (i % 3) : i)] = iv / 3 + l.index[i];
    iv += l.pos.length; ii += l.index.length;
    if (performance.now() - t0 > SLICE) { await new Promise((r) => setTimeout(r, 0)); t0 = performance.now(); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeBoundingSphere();
  return geo;
}

/** The solid walls and floors of a house that read the baked light maps, as one geometry: nothing is melted, only the pictures on them give way to plain colours. */
export function gatherWalls(root: THREE.Object3D, list: { mesh: THREE.Mesh; colour: THREE.Color }[]): THREE.BufferGeometry | null {
  if (!list.length) return null;
  const inv = root.matrixWorld.clone().invert(), m4 = new THREE.Matrix4();
  let nv = 0, ni = 0;
  for (const { mesh } of list) { const p = mesh.geometry.getAttribute('position'); nv += p.count; ni += mesh.geometry.index?.count ?? p.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), index = new Uint32Array(ni);
  let k = 0, ii = 0;
  for (const { mesh, colour } of list) {
    const g = mesh.geometry, p = g.getAttribute('position'), a = g.getAttribute('normal'), u = g.getAttribute('uv1'), idx = g.index, from = k;
    m4.multiplyMatrices(inv, mesh.matrixWorld); nm.getNormalMatrix(m4);
    for (let i = 0; i < p.count; i++, k++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m4).toArray(pos, k * 3);
      n.fromBufferAttribute(a, i).applyMatrix3(nm).normalize().toArray(nor, k * 3);
      colour.toArray(col, k * 3);
      uv[k * 2] = u.getX(i); uv[k * 2 + 1] = u.getY(i);
    }
    for (let i = 0; i < (idx?.count ?? p.count); i++) index[ii++] = from + (idx ? idx.getX(i) : i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('uv1', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeBoundingSphere();
  return geo;
}

/** What the vertices of a part say about its surface, where its material no longer does (MaterialLibrary.mix). */
export interface Finish { colour: THREE.Color; finish: [number, number] }

/** Copies of several parts as one geometry: with a picture's coordinates (`finish` null), or with colour and finish in the vertices. Nothing is left out. */
export function weld(list: { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4; finish: Finish | null }[]): THREE.BufferGeometry {
  let nv = 0, ni = 0;
  for (const { geometry: g } of list) { const c = g.getAttribute('position').count; nv += c; ni += g.index?.count ?? c; }
  const mixed = !!list[0].finish, pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const uv = mixed ? null : new Float32Array(nv * 2), col = mixed ? new Float32Array(nv * 3) : null, fin = mixed ? new Float32Array(nv * 2) : null;
  let k = 0, ii = 0;
  for (const { geometry: g, matrix, finish } of list) {
    const p = g.getAttribute('position'), a = g.getAttribute('normal'), u = g.getAttribute('uv'), c = g.getAttribute('color'), idx = g.index, from = k, flip = matrix.determinant() < 0;
    nm.getNormalMatrix(matrix);
    for (let i = 0; i < p.count; i++, k++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix).toArray(pos, k * 3);
      n.fromBufferAttribute(a, i).applyMatrix3(nm).normalize().toArray(nor, k * 3);
      if (uv && u) { uv[k * 2] = u.getX(i); uv[k * 2 + 1] = u.getY(i); }
      if (finish) {
        const o = finish.colour;
        col![k * 3] = o.r * (c ? c.getX(i) : 1); col![k * 3 + 1] = o.g * (c ? c.getY(i) : 1); col![k * 3 + 2] = o.b * (c ? c.getZ(i) : 1);
        fin![k * 2] = finish.finish[0]; fin![k * 2 + 1] = finish.finish[1];
      }
    }
    const count = idx?.count ?? p.count;
    for (let i = 0; i < count; i++) { const j = flip ? i - (i % 3) + 2 - (i % 3) : i; index[ii++] = from + (idx ? idx.getX(j) : j); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col) { geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aFinish', new THREE.BufferAttribute(fin!, 2)); }
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeBoundingSphere();
  return geo;
}

/** The parts of a far model (tools/villa/far.py), packed each with its own scale, as one geometry in the order given. */
export function joinFar(parts: THREE.Mesh[]): THREE.BufferGeometry {
  const nv = parts.reduce((s, m) => s + m.geometry.getAttribute('position').count, 0), ni = parts.reduce((s, m) => s + m.geometry.index!.count, 0);
  const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), col = new Uint8Array(nv * 4), light = new Uint8Array(nv * 4), index = new Uint16Array(ni);
  let k = 0, ii = 0;
  for (const m of parts) {
    const g = m.geometry, p = g.getAttribute('position'), a = g.getAttribute('normal'), c = g.getAttribute('color'), l = g.getAttribute('_light'), idx = g.index!, from = k;
    m.updateWorldMatrix(true, false); nm.getNormalMatrix(m.matrixWorld);
    for (let i = 0; i < p.count; i++, k++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).toArray(pos, k * 3);
      n.fromBufferAttribute(a, i).applyMatrix3(nm).normalize();
      nor.set([n.x * 127, n.y * 127, n.z * 127, 0], k * 4);
      col.set([c.getX(i) * 255 + 0.5, c.getY(i) * 255 + 0.5, c.getZ(i) * 255 + 0.5, c.getW(i) * 255], k * 4);
      light.set([l.getX(i) * 255 + 0.5, l.getY(i) * 255 + 0.5, l.getZ(i) * 255 + 0.5, l.getW(i) * 255 + 0.5], k * 4);
    }
    for (let i = 0; i < idx.count; i++) index[ii++] = from + idx.getX(i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); geo.setAttribute('_light', new THREE.BufferAttribute(light, 4, true));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeBoundingSphere();
  return geo;
}
