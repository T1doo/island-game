import * as THREE from 'three';

/**
 * A shirt tucked into a skirt, or a swimsuit into shorts: the cloth below the waistband is left out, and the last few centimetres above it are drawn in to the band.
 * Worked out once per shirt and band and shared by everyone who wears it so.
 */
const tucked = new WeakMap<THREE.BufferGeometry, Map<THREE.BufferGeometry, THREE.BufferGeometry>>();
const BINS = 48, REACH = 0.075;

export function tuckInto(shirt: THREE.BufferGeometry, band: THREE.BufferGeometry): THREE.BufferGeometry {
  let mine = tucked.get(shirt);
  if (!mine) tucked.set(shirt, mine = new Map());
  const known = mine.get(band);
  if (known) return known;
  const b = band.getAttribute('position'), box = new THREE.Box3().setFromBufferAttribute(b as THREE.BufferAttribute), top = box.max.y, cz = (box.max.z + box.min.z) / 2;
  // how wide the band is in each direction
  const r = new Float32Array(BINS), bin = (x: number, z: number) => ((Math.atan2(x, z - cz) / (2 * Math.PI) + 1) % 1) * BINS;
  for (let i = 0; i < b.count; i++) if (b.getY(i) > top - 0.012) { const k = Math.floor(bin(b.getX(i), b.getZ(i))) % BINS; r[k] = Math.max(r[k], Math.hypot(b.getX(i), b.getZ(i) - cz)); }
  const width = (x: number, z: number) => { const u = bin(x, z) - 0.5 + BINS, k = Math.floor(u); return r[k % BINS] + (r[(k + 1) % BINS] - r[k % BINS]) * (u - k); };
  const g = new THREE.BufferGeometry(), p = (shirt.getAttribute('position') as THREE.BufferAttribute).clone(), line = top - 0.014;
  for (const [name, a] of Object.entries(shirt.attributes)) g.setAttribute(name, name === 'position' ? p : a);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i) - cz, d = Math.hypot(x, z), h = p.getY(i) - line;
    if (h > REACH || d < 1e-4) continue;
    const want = width(x, z + cz) - 0.004, t = 1 - THREE.MathUtils.smoothstep(h, 0, REACH), k = 1 + (Math.min(1, want / d) - 1) * t;
    p.setX(i, x * k); p.setZ(i, z * k + cz);
  }
  const src = shirt.index!, kept: number[] = [];
  for (let i = 0; i < src.count; i += 3) { const f = [0, 1, 2].map((e) => src.getX(i + e)); if (f.some((v) => p.getY(v) > line - 0.004)) kept.push(...f); }
  g.setIndex(kept); g.boundingSphere = shirt.boundingSphere; g.boundingBox = shirt.boundingBox;
  mine.set(band, g);
  return g;
}
