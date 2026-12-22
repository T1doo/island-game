// Takes models out of a pack in place, once another pack brings them: node tools/assets/drop.mjs public/models/props.glb treeA,treeB
// Needs the same packages as tools/blender/squeeze.mjs (or ASSET_TOOLS=<dir with node_modules>).
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const need = (m) => { try { return require(m); } catch { return require(path.join(process.env.ASSET_TOOLS || '.', 'node_modules', m)); } };
const { NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = need('@gltf-transform/extensions');
const { prune } = need('@gltf-transform/functions');
const { MeshoptDecoder, MeshoptEncoder } = need('meshoptimizer');

const [file, names] = process.argv.slice(2), gone = new Set(names.split(','));
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(file);
let n = 0;
for (const node of doc.getRoot().listNodes()) if (gone.has(node.getName().split('__')[0])) { node.dispose(); n++; }
await doc.transform(prune({ keepAttributes: true }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(file, doc);
console.log(`${path.basename(file)}: ${n} parts taken out`);
