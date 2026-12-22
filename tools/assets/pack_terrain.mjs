// Packs terrain PBR layers (Poly Haven, CC0) into two WebP files per layer:
//   <slot>_c.webp  rgb = albedo (sRGB) with half-strength ambient occlusion folded in
//   <slot>_n.webp  rg = normal xy (OpenGL), b = height
// Run: node tools/assets/pack_terrain.mjs [layer …]   → public/textures/terrain/
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { acg, phTexture } from './fetch.mjs';

const require = createRequire(import.meta.url);
const sharp = require(process.env.SHARP_PATH || 'sharp');

// Order = layer index in the texture arrays (see src/world/Terrain.ts).
export const TERRAIN_LAYERS = [
  { slot: 'sand', src: 'acg', id: 'Ground054' },
  { slot: 'ripple', src: 'acg', id: 'Ground033' },
  { slot: 'grass', src: 'acg', id: 'Grass004' },
  { slot: 'litter', src: 'ph', id: 'brown_mud_leaves_01' },
  { slot: 'dirt', src: 'ph', id: 'forest_ground_04' },
  { slot: 'cliff', src: 'ph', id: 'rock_face_03' },
  { slot: 'summit', src: 'ph', id: 'marble_cliff_05' },
  { slot: 'moss', src: 'ph', id: 'mossy_rock' },
  { slot: 'pebbles', src: 'ph', id: 'river_small_rocks' },
  { slot: 'crag', src: 'ph', id: 'marble_cliff_03' },      // the build of whole cliffs: laid over the rock at 40 m and more
];
const SIZE = 1024;
const OUT = path.resolve('public/textures/terrain');

const raw = async (file, channels) => {
  const img = sharp(file).resize(SIZE, SIZE, { kernel: 'lanczos3' });
  const { data } = await (channels === 1 ? img.greyscale() : img.removeAlpha().toColourspace('srgb')).raw().toBuffer({ resolveWithObject: true });
  return data;
};

if (import.meta.url === `file://${process.argv[1]}`) {
  fs.mkdirSync(OUT, { recursive: true });
  const meta = {};
  const only = process.argv.slice(2);          // names of the layers to make; none = all
  for (const { slot, src, id } of TERRAIN_LAYERS) {
    if (only.length && !only.includes(slot)) continue;
    let diff, nor, arm, disp;
    if (src === 'ph') {
      const f = await phTexture(id, '1k', ['diff', 'nor_gl', 'arm', 'disp']);
      [diff, nor, arm, disp] = await Promise.all([raw(f.diff, 3), raw(f.nor_gl, 3), raw(f.arm, 3), raw(f.disp, 1)]);
    } else {
      const dir = await acg(id, '1K-JPG'), f = (m) => path.join(dir, `${id}_1K-JPG_${m}.jpg`);
      let ao, rough;
      [diff, nor, ao, rough, disp] = await Promise.all([raw(f('Color'), 3), raw(f('NormalGL'), 3), raw(f('AmbientOcclusion'), 1), raw(f('Roughness'), 1), raw(f('Displacement'), 1)]);
      arm = Buffer.alloc(SIZE * SIZE * 3);
      for (let i = 0; i < SIZE * SIZE; i++) { arm[i * 3] = ao[i]; arm[i * 3 + 1] = rough[i]; }
    }
    const n = SIZE * SIZE;
    let rough = 0;
    // stretch the height map to the full range so height blending has contrast
    let lo = 255, hi = 0;
    for (let i = 0; i < n; i++) { if (disp[i] < lo) lo = disp[i]; if (disp[i] > hi) hi = disp[i]; }
    const c = Buffer.alloc(n * 3), nr = Buffer.alloc(n * 3);
    for (let i = 0; i < n; i++) {
      const ao = 0.55 + 0.45 * (arm[i * 3] / 255);       // fold half of the ambient occlusion into the albedo
      c[i * 3] = Math.round(diff[i * 3] * ao); c[i * 3 + 1] = Math.round(diff[i * 3 + 1] * ao); c[i * 3 + 2] = Math.round(diff[i * 3 + 2] * ao);
      nr[i * 3] = nor[i * 3]; nr[i * 3 + 1] = nor[i * 3 + 1];
      nr[i * 3 + 2] = Math.round(((disp[i] - lo) / Math.max(1, hi - lo)) * 255);
      rough += arm[i * 3 + 1];
    }
    meta[slot] = { source: id, roughness: +(rough / n / 255).toFixed(3) };
    await sharp(c, { raw: { width: SIZE, height: SIZE, channels: 3 } }).webp({ quality: 82, effort: 6 }).toFile(path.join(OUT, `${slot}_c.webp`));
    await sharp(nr, { raw: { width: SIZE, height: SIZE, channels: 3 } }).webp({ quality: 86, effort: 6, smartSubsample: false }).toFile(path.join(OUT, `${slot}_n.webp`));
    console.log(slot, id, (fs.statSync(path.join(OUT, `${slot}_c.webp`)).size / 1024) | 0, 'KB', (fs.statSync(path.join(OUT, `${slot}_n.webp`)).size / 1024) | 0, 'KB');
  }
  console.log(JSON.stringify(meta));
}
