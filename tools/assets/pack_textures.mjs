// Packs single tiling PBR materials (Poly Haven, CC0) used by props and trees:
//   <name>_c.webp  albedo with half-strength ambient occlusion      <name>_n.webp  normal (OpenGL) + roughness in blue
// Run: node tools/assets/pack_textures.mjs   → public/textures/
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { phTexture } from './fetch.mjs';

const require = createRequire(import.meta.url);
const sharp = require(process.env.SHARP_PATH || 'sharp');

export const MATERIALS = [
  { name: 'bark_jungle', id: 'bark_brown_02', size: 1024 },
  { name: 'bark_palm', id: 'palm_tree_bark', size: 1024 },
  { name: 'thatch', id: 'thatch_roof_angled', size: 1024 },
  { name: 'bamboo', id: 'bamboo_wall', size: 1024 },
  { name: 'planks', id: 'weathered_planks', size: 1024 },
];
const OUT = path.resolve('public/textures');

for (const { name, id, size } of MATERIALS) {
  const f = await phTexture(id, '1k', ['diff', 'nor_gl', 'arm']);
  const raw = async (file) => (await sharp(file).resize(size, size).removeAlpha().toColourspace('srgb').raw().toBuffer());
  const [diff, nor, arm] = await Promise.all([raw(f.diff), raw(f.nor_gl), raw(f.arm)]);
  const n = size * size, c = Buffer.alloc(n * 3), nr = Buffer.alloc(n * 3);
  for (let i = 0; i < n; i++) {
    const ao = 0.5 + 0.5 * (arm[i * 3] / 255);
    for (let k = 0; k < 3; k++) c[i * 3 + k] = Math.round(diff[i * 3 + k] * ao);
    nr[i * 3] = nor[i * 3]; nr[i * 3 + 1] = nor[i * 3 + 1]; nr[i * 3 + 2] = arm[i * 3 + 1];
  }
  await sharp(c, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 82, effort: 6 }).toFile(path.join(OUT, `${name}_c.webp`));
  await sharp(nr, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 86, effort: 6, smartSubsample: false }).toFile(path.join(OUT, `${name}_n.webp`));
  console.log(name, id, (fs.statSync(path.join(OUT, `${name}_c.webp`)).size / 1024) | 0, 'KB', (fs.statSync(path.join(OUT, `${name}_n.webp`)).size / 1024) | 0, 'KB');
}
