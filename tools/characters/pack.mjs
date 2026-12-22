// Makes the character files small: node tools/characters/pack.mjs <in.glb> <out.glb>   (run by build_characters.py when it finds the tools)
// Points stay floats in metres, because the game measures faces and clothes on them; they are rounded to 1/16 mm, which is what lets them pack well.
// Needs: npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
// (or ASSET_TOOLS=<dir with node_modules>).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const need = (m) => { try { return require(m); } catch { return require(path.join(process.env.ASSET_TOOLS || '.', 'node_modules', m)); } };
const { NodeIO, VertexLayout } = need('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = need('@gltf-transform/extensions');
const { weld, quantize, reorder } = need('@gltf-transform/functions');
const { MeshoptEncoder } = need('meshoptimizer');

const [src, dst] = process.argv.slice(2);
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).setVertexLayout(VertexLayout.SEPARATE);
const doc = await io.read(src), before = fs.statSync(src).size, STEP = 16384;
for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) for (const name of ['POSITION', 'TEXCOORD_0']) {
  const a = prim.getAttribute(name);
  if (a) a.setArray(a.getArray().map((v) => Math.round(v * STEP) / STEP));
}
await doc.transform(weld(), reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^(NORMAL|WEIGHTS_0)$/, quantizeNormal: 10, quantizeWeight: 8 }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(dst, doc);
console.log(`${path.basename(dst)}: ${(before / 1024).toFixed(0)} KB -> ${(fs.statSync(dst).size / 1024).toFixed(0)} KB`);
