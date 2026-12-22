// Compresses public/models/vehicles.glb in place after build_vehicles.py: node tools/vehicles/pack.mjs [in.glb] [out.glb]
// Meshopt compression; positions stay floats, because quantising them would move the pivots of the turning parts.
// Needs: npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
// (or ASSET_TOOLS=<dir with node_modules>).
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const need = (m) => { try { return require(m); } catch { return require(path.join(process.env.ASSET_TOOLS || '.', 'node_modules', m)); } };
const { NodeIO, PropertyType } = need('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = need('@gltf-transform/extensions');
const { dedup, prune, weld, quantize, reorder } = need('@gltf-transform/functions');
const { MeshoptEncoder } = need('meshoptimizer');

const FILE = 'public/models/vehicles.glb';
const [src = FILE, dst = src] = process.argv.slice(2);
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const fs = await import('node:fs');
const before = fs.statSync(src).size;
const doc = await io.read(src);
// positions to an eighth of a millimetre: the low bytes of the floats become zero and pack well
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const a = p.getAttribute('POSITION'), v = a.getArray(); for (let i = 0; i < v.length; i++) v[i] = Math.round(v[i] * 8192) / 8192; a.setArray(v); }
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const a = p.getAttribute('_AO'); if (!a) continue; const v = a.getArray(); for (let i = 0; i < v.length; i++) v[i] = Math.round(v[i] * 64) / 64; a.setArray(v); }
await doc.transform(
  dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH] }), weld(), prune({ keepAttributes: true, keepLeaves: true, propertyTypes: [PropertyType.ACCESSOR, PropertyType.BUFFER] }),
  reorder({ encoder: MeshoptEncoder }),
  quantize({ pattern: /^NORMAL$/, quantizeNormal: 10 }),
);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(dst, doc);
console.log(`${path.basename(dst)}: ${(before / 1024).toFixed(0)} KB -> ${(fs.statSync(dst).size / 1024).toFixed(0)} KB`);
