import * as THREE from 'three';

/** The triangles of one leaf card as the Blender scripts write them: base pair, middle pair, tip pair. */
const CARD = [0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4];

/**
 * A simpler model for foliage made of leaf cards, for use at a distance: every second card, flat instead of
 * folded and a little larger, so the plant keeps its outline and most of its cover with a quarter of the triangles.
 * Returns null when the geometry is not built from such cards.
 */
export function thinCards(geo: THREE.BufferGeometry, grow = 1.3): THREE.BufferGeometry | null {
  const index = geo.index, pos = geo.getAttribute('position');
  if (!index || index.count % 12 !== 0 || pos.count % 6 !== 0 || index.count / 12 !== pos.count / 6) return null;
  const cards = pos.count / 6;
  for (let c = 0; c < cards; c++) for (let k = 0; k < 12; k++) if (index.getX(c * 12 + k) !== c * 6 + CARD[k]) return null;
  const keep: number[] = [];
  for (let c = 0; c < cards; c += 2) keep.push(c);
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(geo.attributes) as [string, THREE.BufferAttribute][]) {
    const size = attr.itemSize, src = attr.array;
    const dst = new (src.constructor as new (n: number) => THREE.TypedArray)(keep.length * 4 * size);
    keep.forEach((c, i) => {
      // corners only: the base pair and the tip pair
      [0, 1, 4, 5].forEach((v, j) => { for (let k = 0; k < size; k++) dst[(i * 4 + j) * size + k] = src[(c * 6 + v) * size + k]; });
      if (name === 'position') {
        for (let k = 0; k < 3; k++) {
          const mid = (dst[i * 12 + k] + dst[i * 12 + 3 + k] + dst[i * 12 + 6 + k] + dst[i * 12 + 9 + k]) / 4;
          for (let j = 0; j < 4; j++) dst[(i * 4 + j) * 3 + k] = mid + (dst[(i * 4 + j) * 3 + k] - mid) * grow;
        }
      }
    });
    out.setAttribute(name, new THREE.BufferAttribute(dst, size, attr.normalized));
  }
  const idx = new Uint16Array(keep.length * 6);
  keep.forEach((_, i) => idx.set([i * 4, i * 4 + 1, i * 4 + 3, i * 4, i * 4 + 3, i * 4 + 2], i * 6));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}
