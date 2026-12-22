import * as THREE from 'three';

/** Which points of a model become one when its fine detail is melted down, and the triangles that are left. */
export interface Clusters { /** new number of each old point */ of: Uint32Array; /** the first old point of each new one */ first: number[]; index: number[] }

const v = new THREE.Vector3(), n = new THREE.Vector3();

/**
 * Points of `g` that lie in the same cube of `cell` metres and face the same way become one. (The two sides of a thin
 * board stay apart, or their light would cancel out.) `uv`: so many steps to one unit of the picture, to keep points apart
 * that lie together in space but not on the picture.
 */
export function clusters(g: THREE.BufferGeometry, cell: number, uv = 0): Clusters {
  const p = g.getAttribute('position'), a = g.getAttribute('normal'), t = uv ? g.getAttribute('uv') : undefined, idx = g.index;
  const at = new Map<number, number>(), of = new Uint32Array(p.count), spot: number[] = [], first: number[] = [], index: number[] = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); n.fromBufferAttribute(a, i);
    const x = Math.round(v.x / cell) + 2048, y = Math.round(v.y / cell) + 2048, z = Math.round(v.z / cell) + 2048, cube = (x * 4096 + y) * 4096 + z;
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z), side = ay >= ax && ay >= az ? (n.y > 0 ? 0 : 1) : ax >= az ? (n.x > 0 ? 2 : 3) : n.z > 0 ? 4 : 5;
    const part = t ? (Math.floor(t.getX(i) * uv) & 7) * 8 + (Math.floor(t.getY(i) * uv) & 7) : 0, key = (cube * 6 + side) * 64 + part;
    let k = at.get(key);
    if (k === undefined) { k = first.length; at.set(key, k); spot.push(cube); first.push(i); }
    of[i] = k;
  }
  const seen = new Set<string>(), count = idx?.count ?? p.count;
  for (let i = 0; i < count; i += 3) {
    const a = of[idx ? idx.getX(i) : i], b = of[idx ? idx.getX(i + 1) : i + 1], c = of[idx ? idx.getX(i + 2) : i + 2];
    if (spot[a] === spot[b] || spot[b] === spot[c] || spot[a] === spot[c]) continue;
    const key = a < b && a < c ? `${a},${b},${c}` : b < c ? `${b},${c},${a}` : `${c},${a},${b}`;
    if (seen.has(key)) continue;
    seen.add(key); index.push(a, b, c);
  }
  return { of, first, index };
}

/** The same model for the distance: every attribute kept, places, normals and colours averaged. */
export function melt(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  const { of, first, index } = clusters(g, cell, tiled(g) ? 0 : 4), out = new THREE.BufferGeometry(), size = first.length, many = new Uint32Array(size);
  for (let i = 0; i < of.length; i++) many[of[i]]++;
  for (const [name, a] of Object.entries(g.attributes)) {
    const w = a.itemSize, to = new Float32Array(size * w);
    if (name === 'position' || name === 'normal' || name === 'color') {
      for (let i = 0; i < of.length; i++) for (let c = 0; c < w; c++) to[of[i] * w + c] += a.getComponent(i, c);
      for (let k = 0; k < size; k++) {
        let by = many[k];
        if (name === 'normal') by = Math.hypot(to[k * w], to[k * w + 1], to[k * w + 2]) || 1;
        for (let c = 0; c < w; c++) to[k * w + c] /= by;
      }
    } else for (let k = 0; k < size; k++) for (let c = 0; c < w; c++) to[k * w + c] = a.getComponent(first[k], c);
    out.setAttribute(name, new THREE.BufferAttribute(to, w));
  }
  out.setIndex(index);
  out.boundingSphere = g.boundingSphere; out.boundingBox = g.boundingBox;
  return out;
}

/** Does a picture repeat across this model (planks, plaster)? Then it matters little which stretch of it a point shows; on a sheet of many pictures it does. */
function tiled(g: THREE.BufferGeometry): boolean {
  const u = g.getAttribute('uv');
  if (!u) return true;
  for (let i = 0; i < u.count; i += 3) if (u.getX(i) < -0.05 || u.getX(i) > 1.05 || u.getY(i) < -0.05 || u.getY(i) > 1.05) return true;
  return false;
}

/** Coarser models of `g`, each good from a distance where its cubes are smaller than a pixel. Empty for things that have little to melt. */
export function coarser(g: THREE.BufferGeometry): { geometry: THREE.BufferGeometry; from: number }[] {
  let list = known.get(g);
  if (list) return list;
  known.set(g, list = []);
  let had = g.index?.count ?? 0;
  if (had < LEAST * 3 || !g.getAttribute('normal')) return list;
  for (const [cell, from] of STEPS) {
    const m = melt(g, cell), now = m.index!.count;
    if (now > had * WORTH || now === 0) continue;
    list.push({ geometry: m, from }); had = now;
  }
  return list;
}
let known = new WeakMap<THREE.BufferGeometry, { geometry: THREE.BufferGeometry; from: number }[]>();
/** Let go of the coarser models once the island is built: every batch has its own copy by then. */
export const forgetCoarser = (): void => { known = new WeakMap(); };
/** Cube, and the distance from which it is used (both metres): a pixel on a 1080-line picture is 5 cm wide at 60 m. */
const STEPS = [[0.05, 60], [0.14, 165]] as const;
/** Models of fewer triangles stay as they are, and a plainer model has to do with this share of the triangles to be worth its memory. */
const LEAST = 300, WORTH = 0.6;
