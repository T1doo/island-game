import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Colour (linear) and grain of a part: grain 1 = wood, 0 = iron or cloth. */
export interface Stuff { r: number; g: number; b: number; grain: number }
export const WOOD: Stuff = { r: 0.3, g: 0.185, b: 0.1, grain: 1 };
export const OLD_WOOD: Stuff = { r: 0.22, g: 0.14, b: 0.082, grain: 1 };
export const IRON: Stuff = { r: 0.07, g: 0.066, b: 0.064, grain: 0 };
export const ROPE: Stuff = { r: 0.36, g: 0.27, b: 0.15, grain: 0.35 };
export const CLOTH: Stuff = { r: 0.12, g: 0.085, b: 0.06, grain: 0.35 };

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

/** Torch in an iron holder on a wall at the origin, leaning out along +z; the flame sits at (0, 0.56, 0.4). */
export function torch(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const lean = 0.62, at = (d: number) => v(0, Math.cos(lean) * d, Math.sin(lean) * d);
  // back plate with two nail heads, and the arm that carries the ring
  parts.push(part(new THREE.BoxGeometry(0.1, 0.34, 0.025).translate(0, 0.09, 0), IRON));
  for (const y of [-0.04, 0.22]) parts.push(part(new THREE.SphereGeometry(0.017, 6, 4).translate(0, y, 0.016), IRON));
  parts.push(bar(v(0, 0.2, 0), v(0, 0.255, 0.155), 0.013, IRON, 6), bar(v(0, 0.0, 0), at(0.1), 0.013, IRON, 6));
  const ring = (d: number, r: number, t: number) => part(new THREE.TorusGeometry(r, t, 5, 12).rotateX(Math.PI / 2 + lean).translate(0, Math.cos(lean) * d, Math.sin(lean) * d), IRON);
  parts.push(ring(0.31, 0.046, 0.011), ring(0.1, 0.04, 0.011));
  // shaft, wound cloth, basket
  parts.push(bar(at(-0.02), at(0.56), 0.026, OLD_WOOD, 8, 0.034));
  const wrap = new THREE.LatheGeometry([[0.034, 0], [0.052, 0.02], [0.05, 0.045], [0.06, 0.06], [0.057, 0.09], [0.065, 0.105], [0.06, 0.135], [0.045, 0.16], [0, 0.168]].map(([x, y]) => new THREE.Vector2(x, y)), 9);
  parts.push(part(wrap.translate(0, 0.5, 0).rotateX(lean), CLOTH));
  parts.push(ring(0.52, 0.062, 0.009), ring(0.62, 0.088, 0.01));
  const e1 = v(1, 0, 0), e2 = v(0, -Math.sin(lean), Math.cos(lean));
  for (let k = 0; k < 6; k++) {
    const c = Math.cos(k * 1.0472), s = Math.sin(k * 1.0472), p = (d: number, r: number) => at(d).addScaledVector(e1, c * r).addScaledVector(e2, s * r);
    parts.push(bar(p(0.45, 0.036), p(0.62, 0.088), 0.0075, IRON, 4), bar(p(0.62, 0.088), p(0.7, 0.098), 0.0075, IRON, 4, 0.002));
  }
  return mergeGeometries(parts)!;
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

/** Signpost: a stake wedged in stones, with a pointed board per direction. Boards' faces go to `text` for lettering. */
export function signpost(x: number, y: number, z: number, dirs: { x: number; z: number; row: number }[], rows: number, text: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], top = 1.15 + dirs.length * 0.27;
  parts.push(bar(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(0.015, top, 0.01), 0.062, WOOD, 9, 0.05));
  parts.push(part(new THREE.ConeGeometry(0.055, 0.08, 9).translate(0.015, top + 0.04, 0.01), OLD_WOOD));
  const STONE: Stuff = { r: 0.2, g: 0.18, b: 0.16, grain: 0.3 };
  for (let k = 0; k < 7; k++) {
    const a = k * 0.9 + x, r = 0.15 + 0.05 * Math.sin(k * 5), g = new THREE.DodecahedronGeometry(0.1 + 0.035 * Math.sin(k * 3.7 + z), 0);
    parts.push(part(g.scale(1.2, 0.8, 1).rotateY(k * 1.3).translate(Math.cos(a) * r, 0.02, Math.sin(a) * r), STONE));
  }
  const W = 1.14, H = 0.215, T = 0.035;
  const outline = new THREE.Shape([[-0.2, -H / 2], [W - 0.32, -H / 2], [W - 0.2, 0], [W - 0.32, H / 2], [-0.2, H / 2], [-0.16, 0.02]].map(([a, b]) => new THREE.Vector2(a, b)));
  dirs.forEach((d, i) => {
    const h = top - 0.17 - i * 0.27, yaw = Math.atan2(-d.z, d.x), tilt = Math.sin(i * 4.1 + x) * 0.025;
    const place = (g: THREE.BufferGeometry) => g.rotateZ(tilt).rotateY(yaw).translate(0, h, 0);
    const board = new THREE.ExtrudeGeometry(outline, { depth: T, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1 });
    // the board is nailed to the side of the stake
    parts.push(part(place(board.translate(0, 0, 0.055)), i % 2 ? OLD_WOOD : WOOD));
    parts.push(part(place(new THREE.SphereGeometry(0.014, 6, 4).translate(0, 0.05, 0.1)), IRON), part(place(new THREE.SphereGeometry(0.014, 6, 4).translate(0, -0.05, 0.1)), IRON));
    for (const back of [false, true]) {
      const q = new THREE.PlaneGeometry(0.76, 0.162), uv = q.attributes.uv;
      for (let n = 0; n < 4; n++) uv.setY(n, 1 - (d.row + 1 - uv.getY(n)) / rows);
      if (back) q.rotateY(Math.PI);
      text.push(place(q.translate(0.46, 0, back ? 0.044 : 0.101)).translate(x, y, z));
    }
  });
  return mergeGeometries(parts)!.translate(x, y, z);
}

/** One stalactite, base at y 0 and tip at y 1, about a unit in radius: flared at the root, ringed and fluted, a little bent. */
export function dripstone(seed: number): THREE.BufferGeometry {
  const sides = 9, rows = 8, pos: number[] = [], idx: number[] = [];
  for (let j = 0; j < rows; j++) {
    const t = (j / rows) ** 1.25;
    const r = (1 - t) ** 0.8 * 0.66 + 0.5 * Math.exp(-t * 9) + 0.05 * Math.sin(t * 31 + seed);
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2, k = r * (1 + 0.15 * Math.sin(a * 3 + seed + t * 2) * (1 - t) + 0.07 * Math.sin(a * 5 - seed * 2));
      pos.push(Math.cos(a) * k + 0.13 * Math.sin(t * 3.6 + seed) * t, t, Math.sin(a) * k + 0.11 * Math.sin(t * 2.9 + seed * 2) * t);
    }
  }
  pos.push(0.13 * Math.sin(3.6 + seed), 1, 0.11 * Math.sin(2.9 + seed * 2));
  for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) {
    const a = j * sides + i, b = j * sides + ((i + 1) % sides);
    if (j === rows - 1) idx.push(a, rows * sides, b); else idx.push(a, a + sides, b, b, a + sides, b + sides);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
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
