// Packs the animals for the game: WebP pictures, small attributes, meshopt compression. Positions stay exact, because
// the game moves them with joints of its own.
//   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
//   node tools/fauna/pack.mjs [name ...]      tools/fauna/.cache/<name>.glb -> public/models/fauna/<name>.glb
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { quantize, reorder, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const src = 'tools/fauna/.cache/', out = 'public/models/fauna/';
fs.mkdirSync(out, { recursive: true });
const names = process.argv.length > 2 ? process.argv.slice(2) : fs.readdirSync(src).filter((f) => f.endsWith('.glb') && !f.startsWith('src-')).map((f) => f.slice(0, -4));
await Promise.all(names.map(async (name) => {
  const doc = await io.read(`${src}${name}.glb`);
  await doc.transform(
    textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 86, effort: 60 }),
    reorder({ encoder: MeshoptEncoder }),
    quantize({ pattern: /^(NORMAL|TEXCOORD|COLOR|WEIGHTS)/, quantizeNormal: 10, quantizeTexcoord: 13, quantizeColor: 8, quantizeWeight: 8 }),
  );
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(`${out}${name}.glb`, doc);
  console.log(name, Math.round(fs.statSync(`${src}${name}.glb`).size / 1024), 'KB ->', Math.round(fs.statSync(`${out}${name}.glb`).size / 1024), 'KB');
}));
