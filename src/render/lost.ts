import type * as THREE from 'three';

/**
 * Big things the game keeps only on the graphics card. When the system takes the card away (a phone does that to a
 * page in the background) three.js uploads everything again from main memory, so whoever has thrown its copy away
 * puts it back here first.
 */
const refill: (() => void)[] = [];

export function whenRestored(fn: () => void): void { refill.push(fn); }

/** Call once the renderer exists: its own listener has to come first. */
export function watchContext(canvas: HTMLCanvasElement): void {
  canvas.addEventListener('webglcontextrestored', () => { for (const fn of refill) fn(); });
}

/** Free the main memory copies of a geometry's vertices once they are on the graphics card. Pair it with `whenRestored`. */
export function uploadOnly(geometry: THREE.BufferGeometry, index = false): void {
  for (const a of [...Object.values(geometry.attributes), ...(index && geometry.index ? [geometry.index] : [])]) (a as THREE.BufferAttribute).onUpload(function (this: THREE.BufferAttribute) { this.array = this.array.slice(0, 0) as typeof this.array; });
}

/** Give such a geometry its numbers back, from a freshly made twin. */
export function putBack(geometry: THREE.BufferGeometry, twin: THREE.BufferGeometry): void {
  for (const [name, a] of Object.entries(geometry.attributes)) (a as THREE.BufferAttribute).array = (twin.attributes[name] as THREE.BufferAttribute).array;
}
