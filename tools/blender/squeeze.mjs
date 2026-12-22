// Compresses a model pack written by build_scenery.py in place: node tools/blender/squeeze.mjs public/models/shore.glb
// Meshopt compression. Positions stay floats, so the nodes keep identity matrices and geometry can be used as it is.
// Needs: npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
// (or ASSET_TOOLS=<dir with node_modules>).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const need = (m) => { try { return require(m); } catch { return require(path.join(process.env.ASSET_TOOLS || '.', 'node_modules', m)); } };
const { NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = need('@gltf-transform/extensions');
const { quantize, reorder, weld } = need('@gltf-transform/functions');
const { MeshoptEncoder } = need('meshoptimizer');

const file = process.argv[2];
const before = fs.statSync(file).size;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(file);
// a tenth of a millimetre is plenty for positions, a thousandth for the wood grain: rounded floats pack much tighter
const steps = { POSITION: 8192, TEXCOORD_0: 1024, TEXCOORD_1: 1024 };
for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) for (const [name, step] of Object.entries(steps)) {
  const a = prim.getAttribute(name)?.getArray();
  if (a) for (let i = 0; i < a.length; i++) a[i] = Math.round(a[i] * step) / step;
}
await doc.transform(weld(), reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^(NORMAL|COLOR_0)$/, quantizeNormal: 10, quantizeColor: 12 }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(file, doc);
console.log(`${path.basename(file)}: ${(before / 1024).toFixed(0)} KB -> ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
