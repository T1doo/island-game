// Second half of the held-item pack: puts the baked sheets on the exported meshes, shrinks both and writes
//   public/models/held.glb            everything held, eaten, caught or worn
//   public/models/pals.glb            what the player's dog and cat wear, and the eye patch (build.py pals)
//   public/models/finds.glb           hats, goggles and a necklace from the later chests (build.py finds)
//   public/models/lamp.glb            the hand lantern (build.py lamp)
//   public/models/music.glb           instruments (build.py music)
//   public/models/court.glb           Chinese instruments and the harmonica (build.py court)
//   public/models/catch.glb           roasting stick, fish bones, what the trading boat sells to wear (build.py catch)
//   public/icons/items/<id>.webp      pictures for the hotbar, the bag and the found card
// Run after tools/held/build.py:  node tools/held/pack.mjs   (HELD_OUT: where build.py wrote, default /tmp/held)
// Needs `npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp`, or ASSET_TOOLS=<folder with them>.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const need = (name) => require(process.env.ASSET_TOOLS ? path.join(process.env.ASSET_TOOLS, 'node_modules', name) : name);
const { NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP, KHRMeshQuantization } = need('@gltf-transform/extensions');
const { prune, dedup, weld, reorder, quantize } = need('@gltf-transform/functions');
const { MeshoptEncoder } = need('meshoptimizer');
const sharp = need('sharp');

const OUT = process.env.HELD_OUT ?? '/tmp/held', ROOT = path.resolve(import.meta.dirname, '../..');
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

for (const [from, to] of [['raw_food_gear', 'held'], ['raw_pals', 'pals'], ['raw_finds', 'finds'], ['raw_catch', 'catch'], ['raw_lamp', 'lamp'], ['raw_music', 'music'], ['raw_court', 'court']]) {
  const raw = path.join(OUT, `${from}.glb`);
  if (!fs.existsSync(raw)) continue;
  const doc = await io.read(raw), root = doc.getRoot();
  doc.createExtension(EXTTextureWebP).setRequired(true);
  const picture = async (file, name, size, opts) => {
    const im = sharp(path.join(OUT, file)); if (size) im.resize(size, size, { kernel: 'lanczos3' });
    return doc.createTexture(name).setMimeType('image/webp').setImage(await im.webp({ effort: 6, smartSubsample: true, ...opts }).toBuffer());
  };
  for (const m of root.listMaterials()) {
    const n = m.getName().replace(/\.\d+$/, ''); m.setName(n).setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(1).setRoughnessFactor(1);
    if (n === 'food' || n === 'gear' || n === 'pals' || n === 'finds' || n === 'catch' || n === 'lamp' || n === 'music' || n === 'court') {
      const orm = await picture(`${n}_orm.png`, `${n}_orm`, 1024, { quality: 82 });
      m.setBaseColorTexture(await picture(`${n}_colour.png`, `${n}_colour`, 0, { quality: 88 })).setMetallicRoughnessTexture(orm).setOcclusionTexture(orm).setNormalTexture(await picture(`${n}_normal.png`, `${n}_normal`, 1024, { quality: 88 }));
    } else if (n === 'cloth') m.setBaseColorTexture(await picture('cloth_colour.png', 'cloth_colour', 0, { quality: 86 })).setMetallicFactor(0).setRoughnessFactor(0.75);
    else m.setMetallicFactor(0).setRoughnessFactor(0.1);          // water, lens, glass: finished in src/game/held
  }
  // Positions stay in floats and metres: a quantised position moves its scale to the node, and the nodes carry the grips and hinges.
  // Rounding them to 0.06 mm (the wing to 1 mm) leaves runs of zero bits, which compress to about half.
  const rounded = new Set();
  for (const node of root.listNodes()) for (const p of node.getMesh()?.listPrimitives() ?? []) {
    const at = p.getAttribute('POSITION'), a = at.getArray(), k = node.getName().endsWith('canopy') ? 1024 : 16384; if (rounded.has(at)) continue; rounded.add(at);
    for (let i = 0; i < a.length; i++) a[i] = Math.round(a[i] * k) / k;
    at.setArray(a);
  }
  await doc.transform(dedup({ propertyTypes: ['Accessor', 'Mesh', 'Texture'] }), weld(), prune({ keepLeaves: true, keepExtras: true }), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|TEXCOORD_0)$/, quantizeNormal: 10, quantizeTexcoord: 14 }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const file = path.join(ROOT, `public/models/${to}.glb`); await io.write(file, doc);
  let tris = 0; for (const me of root.listMeshes()) for (const p of me.listPrimitives()) tris += p.getIndices().getCount() / 3;
  console.log(`${to}.glb`, (fs.statSync(file).size / 1e6).toFixed(2), 'MB,', tris, 'triangles;', root.listTextures().map((t) => `${t.getName()} ${(t.getImage().length / 1e3).toFixed(0)}k`).join(', '), root.listExtensionsUsed().map((e) => e.extensionName).join(' '));
}

const icons = path.join(OUT, 'icons'), to = path.join(ROOT, 'public/icons/items');
if (fs.existsSync(icons)) {
  fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(icons).filter((q) => q.endsWith('.png'))) {
    const cut = await sharp(path.join(icons, f)).trim({ threshold: 8 }).toBuffer();
    await sharp(cut).resize(152, 152, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).extend({ top: 4, bottom: 4, left: 4, right: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }).modulate({ brightness: 1.08, saturation: 1.08 }).webp({ quality: 86, alphaQuality: 90, effort: 6 }).toFile(path.join(to, f.replace('.png', '.webp')));
  }
  console.log('icons', fs.readdirSync(to).length);
}
