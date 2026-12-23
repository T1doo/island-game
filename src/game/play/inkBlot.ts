import type * as THREE from 'three';
import { Builder, rgb } from '../../sea/geo';

/** Ink that would not wash off: a thin cap over the tip of a finger that points along +y from the last joint. Metres. */
export function blobGeo(): THREE.BufferGeometry {
  const b = new Builder(), ink = rgb(0x17161c), thin = rgb(0x3a3436);
  b.tube([[0, 0.006, 0], [0, 0.012, 0], [0, 0.018, 0], [0, 0.0235, 0], [0, 0.0262, 0]], (t) => [0.0112 * (1 - 0.62 * t ** 4), 0.0104 * (1 - 0.62 * t ** 4)], 12, (t) => (t < 0.2 ? thin : ink));
  return b.build();
}
