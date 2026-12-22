// Compresses the GLBs written by the Blender scripts: node tools/villa/pack.mjs <in.glb> <out.glb> [small]
// Meshopt compression; positions and normals are quantised, UVs stay floats (they tile far outside 0..1).
// Needs: npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
// (or ASSET_TOOLS=<dir with node_modules>).
import { createRequire } from 'node:module';
import path from 'node:path';
import { refuseBalls } from '../assets/crown_balls.mjs';

const require = createRequire(import.meta.url);
const need = (m) => { try { return require(m); } catch { return require(path.join(process.env.ASSET_TOOLS || '.', 'node_modules', m)); } };
const { NodeIO, PropertyType } = need('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = need('@gltf-transform/extensions');
const { dedup, prune, weld, quantize, reorder } = need('@gltf-transform/functions');
const { MeshoptEncoder } = need('meshoptimizer');

const [src, dst, small] = process.argv.slice(2);          // `small`: coarser steps, for models no bigger than a plate
const [posBits, normalBits] = small === 'small' ? [12, 8] : [14, 10];
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src);
refuseBalls(doc);
await doc.transform(
  dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH] }), weld(), prune({ keepAttributes: true, keepLeaves: true, propertyTypes: [PropertyType.ACCESSOR, PropertyType.BUFFER] }),
  reorder({ encoder: MeshoptEncoder }),
  quantize({ pattern: /^(POSITION|NORMAL|COLOR_0)$/, quantizePosition: posBits, quantizeNormal: normalBits, quantizeColor: 8 }),
);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(dst, doc);
const fs = await import('node:fs');
console.log(`${path.basename(dst)}: ${(fs.statSync(src).size / 1024).toFixed(0)} KB -> ${(fs.statSync(dst).size / 1024).toFixed(0)} KB`);
