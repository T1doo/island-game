// The baked height field, for the cave tools.
import fs from 'node:fs';

const D = new URL('../../public/data/', import.meta.url);
export const meta = JSON.parse(fs.readFileSync(new URL('world.json', D), 'utf8'));
const h16 = new Uint16Array(fs.readFileSync(new URL('height.bin', D)).buffer.slice(0));
export const N = meta.n, HALF = meta.size / 2, CELL = meta.size / (N - 1);
export const H = new Float32Array(N * N);
for (let i = 0; i < H.length; i++) H[i] = meta.hMin + h16[i] / 65535 * (meta.hMax - meta.hMin);
/** Same two triangles per cell as the terrain mesh and World.terrainAt. */
export const heightAt = (x, z) => {
  let fx = (x + HALF) / CELL, fz = (z + HALF) / CELL;
  fx = Math.min(N - 1.001, Math.max(0, fx)); fz = Math.min(N - 1.001, Math.max(0, fz));
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * N + i;
  return u + v <= 1 ? H[k] + (H[k + 1] - H[k]) * u + (H[k + N] - H[k]) * v : H[k + N + 1] + (H[k + N] - H[k + N + 1]) * (1 - u) + (H[k + 1] - H[k + N + 1]) * (1 - v);
};
