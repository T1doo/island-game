import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Colour (linear) and grain of a part: grain 1 = wood, 0 = iron or cloth. */
export interface Stuff { r: number; g: number; b: number; grain: number }
export const WOOD: Stuff = { r: 0.3, g: 0.185, b: 0.1, grain: 1 };
export const OLD_WOOD: Stuff = { r: 0.22, g: 0.14, b: 0.082, grain: 1 };
export const ROPE: Stuff = { r: 0.36, g: 0.27, b: 0.15, grain: 0.35 };

/** A geometry with only what the cave's props are drawn with: position, normal and `aStuff` (colour, grain). */
export function part(g: THREE.BufferGeometry, s: Stuff): THREE.BufferGeometry {
  const o = g.index ? g.toNonIndexed() : g, n = o.attributes.position.count, a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) a.set([s.r, s.g, s.b, s.grain], i * 4);
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', o.attributes.position); out.setAttribute('normal', o.attributes.normal);
  out.setAttribute('aStuff', new THREE.BufferAttribute(a, 4));
  return out;
}

const Y = new THREE.Vector3(0, 1, 0);
/** A round bar from a to b. */
export function bar(a: THREE.Vector3, b: THREE.Vector3, r: number, s: Stuff, sides = 8, r2 = r): THREE.BufferGeometry {
  const d = b.clone().sub(a), len = d.length(), g = new THREE.CylinderGeometry(r2, r, len, sides, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return part(g, s);
}

/** Turns of rope round a joint: `at` the middle, `axis` the bar it is wound on. */
export function lashing(at: THREE.Vector3, axis: THREE.Vector3, r: number): THREE.BufferGeometry[] {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
  return [-0.022, 0, 0.022].map((o) => {
    const g = new THREE.TorusGeometry(r + 0.004, 0.011, 4, 9);
    g.applyQuaternion(q);
    return part(g.translate(at.x + axis.x * o, at.y + axis.y * o, at.z + axis.z * o), ROPE);
  });
}

/** One of the models of tools/blender/scenery_cave.py, made ready for the cave's light: its uv say how much grain a corner has. `whole` keeps its corners shared (for many of them), otherwise it can be merged with bars and boards. */
export function model(assets: { props: ReadonlyMap<string, { lods: THREE.BufferGeometry[] }[]> }, name: string, whole = false): THREE.BufferGeometry {
  const src = assets.props.get(name)![0].lods[0], g = src.index && !whole ? src.toNonIndexed() : src, p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, uv = g.attributes.uv, N = p.count;
  const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), a = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) { pos.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3); nor.set([n.getX(i), n.getY(i), n.getZ(i)], i * 3); a.set([c.getX(i), c.getY(i), c.getZ(i), uv.getX(i)], i * 4); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('aStuff', new THREE.BufferAttribute(a, 4));
  if (whole) out.setIndex(src.index);
  return out;
}

/** Ladder from foot to head: squared poles that run on above the edge, round rungs, each joint lashed with rope. */
export function ladder(foot: THREE.Vector3, head: THREE.Vector3, side: THREE.Vector3): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], d = head.clone().sub(foot), len = d.length();
  d.divideScalar(len);
  const at = (s: number, o: number) => foot.clone().addScaledVector(d, s).addScaledVector(side, o);
  for (const sg of [-1, 1]) for (let s = -0.3; s < len + 1.05; s += 3.2) {      // poles in lengths, a little out of true
    const e = Math.min(s + 3.3, len + 1.05), w = 0.27 * sg;
    parts.push(bar(at(s, w + Math.sin(s * 3.1 + sg) * 0.008), at(e, w + Math.sin(e * 3.1 + sg) * 0.008), 0.043, WOOD, 8, 0.037));
  }
  let k = 0;
  for (let s = 0.08; s < len + 0.9; s += 0.3, k++) {
    const t = Math.sin(k * 7.3) * 0.012;
    parts.push(bar(at(s - t, -0.33), at(s + t, 0.33), 0.021, OLD_WOOD, 6));
    if (k % 2 === 0) for (const sg of [-1, 1]) parts.push(...lashing(at(s, 0.27 * sg), side, 0.03).slice(0, 2));
  }
  return mergeGeometries(parts)!;
}

/** Signpost: the post (`cavePost`), and an arm (`caveArm`) per direction below its cap. Boards' faces go to `text` for lettering. */
export function signpost(post: THREE.BufferGeometry, arm: THREE.BufferGeometry, x: number, y: number, z: number, dirs: { x: number; z: number; row: number }[], rows: number, text: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  let ax = 0, az = 0;
  dirs.forEach((d, i) => {
    const yaw = Math.atan2(-d.z, d.x);
    ax += d.x; az += d.z;
    const place = (g: THREE.BufferGeometry) => g.rotateY(yaw).translate(0, 1.76 - i * 0.255, 0);
    parts.push(place(arm.clone()));
    for (const back of [false, true]) {
      const q = new THREE.PlaneGeometry(0.76, 0.162), uv = q.attributes.uv;
      for (let n = 0; n < 4; n++) uv.setY(n, 1 - (d.row + 1 - uv.getY(n)) / rows);
      if (back) q.rotateY(Math.PI);
      text.push(place(q.translate(0.6, 0, back ? -0.0235 : 0.0235)).translate(x, y, z));
    }
  });
  // the old lamp hangs on the side no arm points to
  parts.push(post.clone().rotateY(Math.atan2(ax, az)));
  return mergeGeometries(parts)!.translate(x, y, z);
}

/** A six-sided prism with a point on it, from y 0 to 1, a unit in radius; facets stay sharp. `aH` runs from root to tip, `aE` across each facet from edge (-1) to edge (1). */
function prism(h: number, r: number, point: number, lean: number): THREE.BufferGeometry[] {
  const ring = (y: number, k: number, x = 0): THREE.Vector3[] => Array.from({ length: 6 }, (_, i) => new THREE.Vector3(Math.cos(i * 1.0472) * r * k * (i % 2 ? 1 : 0.86) + x, y, Math.sin(i * 1.0472) * r * k));
  const a = ring(0, 0.82), b = ring(h * (1 - point), 1), apex = new THREE.Vector3(r * lean, h, -r * lean * 0.6), pos: number[] = [], up: number[] = [], edge: number[] = [];
  const tri = (e: number[], ...v: THREE.Vector3[]) => { v.forEach((p, k) => { pos.push(p.x, p.y, p.z); up.push(p.y / h); edge.push(e[k]); }); };
  for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; tri([-1, -1, 1], a[i], b[i], a[j]); tri([1, -1, 1], a[j], b[i], b[j]); tri([-1, 0, 1], b[i], apex, b[j]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(up, 1)); g.setAttribute('aE', new THREE.Float32BufferAttribute(edge, 1));
  return [g];
}
export function giantCrystal(): THREE.BufferGeometry { const g = prism(1, 1, 0.11, 0.35)[0]; g.computeVertexNormals(); return g; }

/** A cluster of crystals growing outwards from a rough foot. */
export function crystals(): THREE.BufferGeometry {
  const shards: THREE.BufferGeometry[] = [];
  let s = 7;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let k = 0; k < 13; k++) {
    const main = k === 0, h = main ? 1.4 : 0.35 + rnd() * 0.75, r = main ? 0.17 : 0.07 + rnd() * 0.08, yaw = k * 2.4 + rnd(), tilt = main ? 0.08 : 0.22 + rnd() * 0.55;
    for (const g of prism(h, r, 0.2 + rnd() * 0.12, 0.4)) shards.push(g.rotateZ(-tilt).rotateY(yaw).translate(main ? 0 : Math.cos(yaw) * 0.13, -0.05, main ? 0 : -Math.sin(yaw) * 0.13));
  }
  const g = mergeGeometries(shards)!;
  g.computeVertexNormals();
  return g;
}

/** Mushroom a unit high: bent stem and a cap with a rolled rim. `aH`: 0 stem, 0.5 gills under the cap, 1 top of the cap. */
export function mushroom(): THREE.BufferGeometry {
  const sides = 10, prof: [number, number, number][] = [[0.085, 0, 0], [0.055, 0.25, 0], [0.05, 0.66, 0.15], [0.2, 0.7, 0.5], [0.4, 0.64, 0.55], [0.44, 0.67, 0.8], [0.36, 0.82, 0.9], [0.2, 0.95, 1], [0.0, 1, 1]];
  const pos: number[] = [], up: number[] = [], idx: number[] = [];
  prof.forEach(([r, y, h]) => { for (let i = 0; i < sides; i++) { const a = (i / sides) * 6.2832; pos.push(Math.cos(a) * r + 0.07 * Math.sin(y * 2.4), y, Math.sin(a) * r); up.push(h); } });
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < sides; i++) { const a = j * sides + i, b = j * sides + ((i + 1) % sides); idx.push(a, a + sides, b, b, a + sides, b + sides); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(up, 1)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
