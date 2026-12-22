import * as THREE from 'three';
import type { RGB } from './geo';

/** The brightest value a skin can hold; the shader multiplies it back. */
export const SKIN_GAIN = 1.4;
const byte = (x: number) => { const c = Math.min(1, Math.max(0, x / SKIN_GAIN)); return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)); };

/**
 * An animal's skin, painted once when the game loads by asking `paint` for the colour at every point (u, v in 0..1).
 * Four samples per texel keep stripes smooth. A band around v = 0.735 stays white for parts that bring their own colour.
 */
export function paintSkin(w: number, h: number, paint: (u: number, v: number) => RGB): THREE.DataTexture {
  const data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let r = 0, g = 0, b = 0;
    const v0 = (j + 0.5) / h, o = (j * w + i) * 4;
    if (v0 > 0.71 && v0 < 0.76) r = g = b = 4;
    else for (const [du, dv] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) { const c = paint((i + du) / w, (j + dv) / h); r += Math.max(0, c[0]); g += Math.max(0, c[1]); b += Math.max(0, c[2]); }
    data[o] = byte(r / 4); data[o + 1] = byte(g / 4); data[o + 2] = byte(b / 4); data[o + 3] = 255;
  }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
