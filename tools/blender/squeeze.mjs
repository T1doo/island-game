// Compresses a model pack written by the Blender scripts in place: node tools/blender/squeeze.mjs public/models/shore.glb
// Every pack goes through this once after it is built (a pack left as Blender writes it is three to four times the size).
// Plants get lighter far models on the way: thinner leaves, and a plain core and plain fruit, which were most of a far tree.
// Meshopt compression. Positions stay floats, so the nodes keep identity matrices and geometry can be used as it is.
// Needs: npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
// (or ASSET_TOOLS=<dir with node_modules>).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { refuseBalls } from '../assets/crown_balls.mjs';

const require = createRequire(import.meta.url);
const need = (m) => { try { return require(m); } catch { return require(path.join(process.env.ASSET_TOOLS || '.', 'node_modules', m)); } };
const { NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = need('@gltf-transform/extensions');
const { compactPrimitive, quantize, reorder, weld } = need('@gltf-transform/functions');
const { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = need('meshoptimizer');

const file = process.argv[2];
const before = fs.statSync(file).size;
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(file);
refuseBalls(doc);
// a tenth of a millimetre is plenty for positions, a thousandth for the wood grain: rounded floats pack much tighter
const strand = path.basename(file) === 'strand.glb', bay = /^(bay|ranch|woodwork|rail|cable|mangrove|turtles|coast|garden|canopy|mirror|haul|park)\.glb$/.test(path.basename(file));             // large things: half a millimetre is fine enough there
const coarse = bay || /^(summit|stones|springs|seafall|days)\.glb$/.test(path.basename(file));   // (as are the pavilion on the summit, the stones, the hot springs and the cliff of the great fall; a whole one for the kitchen garden, which has many small things, and coarser grain in its wood)
const small = /^(ranch|garden|canopy)\.glb$/.test(path.basename(file)), steps = { POSITION: small ? 1024 : coarse ? 2048 : strand ? 4096 : 8192, TEXCOORD_0: 1024, TEXCOORD_1: 1024 };
for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) for (const [name, fine] of Object.entries(steps)) {
  const step = small && name === 'TEXCOORD_0' && mesh.getName().includes('__tri-') ? 128 : fine;
  const a = prim.getAttribute(name)?.getArray();
  if (a) for (let i = 0; i < a.length; i++) a[i] = Math.round(a[i] * step) / step;
}
if (bay || strand) farPieces(doc); else farPlants(doc);        // the bay is set out by hand (Dressing), which has no use for far plants
await doc.transform(weld(), reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^(NORMAL|COLOR_0)$/, quantizeNormal: coarse || strand ? 8 : 10, quantizeColor: coarse || strand ? 8 : 12 }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(file, doc);
console.log(`${path.basename(file)}: ${(before / 1024).toFixed(0)} KB -> ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);

/** Far models for whatever has leaves: `<asset>__<kind>__lod1`, see src/world/Vegetation.ts. Does nothing the second time. */
function farPlants(doc) {
  const root = doc.getRoot(), byName = new Map(root.listNodes().filter((n) => n.getMesh()).map((n) => [n.getName(), n]));
  const leafy = new Set([...byName.keys()].filter((n) => /__(leaf|frond)/.test(n)).map((n) => n.split('__')[0]));
  const buffer = root.listBuffers()[0], scene = root.listScenes()[0];
  for (const [name, node] of byName) {
    const [asset, key, lod] = name.split('__');
    if (lod !== 'lod0' || !leafy.has(asset)) continue;
    const have = byName.get(`${asset}__${key}__lod1`), from = (have ?? node).getMesh().listPrimitives()[0];
    if (have?.getMesh().getExtras().far) continue;
    let far = null;
    if (key === 'leaf' && !have) far = thinCards(doc, buffer, from);
    else if (key.startsWith('solid') && (have || thinnable(byName.get(`${asset}__leaf__lod0`)))) {
      const index = Uint32Array.from(from.getIndices().getArray()), pos = Float32Array.from(from.getAttribute('POSITION').getArray());
      const [less] = MeshoptSimplifier.simplify(index, pos, 3, Math.floor(index.length * 0.3 / 3) * 3, 1, ['Prune']);
      far = from.clone().setIndices(doc.createAccessor().setType('SCALAR').setArray(less).setBuffer(buffer));
      compactPrimitive(far);
    }
    if (!far) continue;
    const tris = (p) => p.getIndices().getCount() / 3;
    console.log(`  ${asset} ${key}: far model ${tris(from)} -> ${tris(far)} triangles`);
    const mesh = doc.createMesh(`${asset}__${key}__lod1`).addPrimitive(far).setExtras({ far: true });
    if (have) have.setMesh(mesh); else scene.addChild(doc.createNode(mesh.getName()).setMesh(mesh));
  }
}

/** Far models for finely made set pieces: `<asset>__<kind>__lod2`, drawn by src/world/Dressing.ts from FAR metres on. */
function farPieces(doc) {
  const root = doc.getRoot(), buffer = root.listBuffers()[0], scene = root.listScenes()[0], has = new Set(root.listNodes().map((n) => n.getName()));
  for (const node of root.listNodes()) {
    const [asset, key, lod] = node.getName().split('__'), from = node.getMesh()?.listPrimitives()[0];
    if (!from || lod !== 'lod0') continue;
    if (!/^(canvas|cloth|leaf|frond|bark)/.test(key) && from.getAttribute('TEXCOORD_1')) from.setAttribute('TEXCOORD_1', null);        // the wind's grip: only plants and cloth have it
    const count = from.getIndices().getCount();
    if (has.has(`${asset}__${key}__lod2`) || /^(canvas|leaf|frond|glow)/.test(key)) continue;
    // what lies on the sand is small and seen by the dozen: a plain far model for every piece of it
    const small = strand && /^(shell[A-Z]|star|sand|urchin|wrack|drift|gull(Body|Wing))/.test(asset) && asset !== 'shellTable';
    if (!small && (count < 3600 || !(strand ? /Rack$|^(trampoline|ringStand|shellTable|castaway|signal)/ : /^(trailGate|ranch(Stable|Entry|Rack)|beachHut|mapBoard|bayGate|bayBoat|flowerSwing|treeHouse|treeDeck|canopy(First|Second|Third)|poolDeck|raftLanding|raftStage|watchtower|climbShelter|strawButt|slideRail|gourdFrame|strawBank|archeryShed|lakeJetty|brookBridge|waterSlide|rail(Hamlet|Tea|Surf|Tower|Coal)|cable(Hall|Top|Low|Tower[A-C]|Cabin)|mangrove(Dock|Hide)|dugout|park(Gate|Plaza|Stall|Cart)|wheelStand|arenaHall|coasterHall|turtle(Hut|Pen|Walk|Tub)|mirrorWalk|clamHut|oldPier|tideClock|sunsetDeck|seaBalcony|boatSeat|flowerVault[A-C]|whaleBones|shadowTerrace|haul(Boat|Pile))$/).test(asset))) continue;
    const index = Uint32Array.from(from.getIndices().getArray()), pos = Float32Array.from(from.getAttribute('POSITION').getArray());
    const [less] = MeshoptSimplifier.simplify(index, pos, 3, Math.floor(count * (/^gull/.test(asset) ? 0.3 : small ? 0.09 : asset === 'ranchStable' ? 0.08 : 0.2) / 3) * 3, small ? 0.06 : asset === 'ranchStable' ? 0.03 : 0.012, ['Prune']);
    const far = from.clone().setIndices(doc.createAccessor().setType('SCALAR').setArray(less).setBuffer(buffer));
    compactPrimitive(far);
    console.log(`  ${asset} ${key}: far model ${count / 3} -> ${less.length / 3} triangles`);
    const mesh = doc.createMesh(`${asset}__${key}__lod2`).addPrimitive(far);
    scene.addChild(doc.createNode(mesh.getName()).setMesh(mesh));
    // the timber of a tree house throws the shadow for everything that stands on it (leaves and bark throw their own)
    if (/^(treeHouse|treeDeck|canopy(First|Second|Third)|poolDeck|raftLanding|raftStage|watchtower)$/.test(asset) && key === 'tri-wood') {
      const [plain] = MeshoptSimplifier.simplify(index, pos, 3, Math.floor(count * 0.14 / 3) * 3, asset.startsWith('canopy') ? 0.05 : 0.02, ['Prune']);
      const shade = from.clone().setIndices(doc.createAccessor().setType('SCALAR').setArray(plain).setBuffer(buffer));
      compactPrimitive(shade);
      const own = doc.createMesh(`${asset}__solid-shade__lod0`).addPrimitive(shade);
      scene.addChild(doc.createNode(own.getName()).setMesh(own));
      console.log(`  ${asset} shade: ${plain.length / 3} triangles`);
    }
  }
}

function thinnable(node) { const p = node?.getMesh().listPrimitives()[0]; return !!p && isCards(p); }

/** Leaves are cards of two folded halves: base pair, middle pair, tip pair (the same test as src/world/thinCards.ts). */
function isCards(p) {
  const CARD = [0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4], index = p.getIndices().getArray(), n = p.getAttribute('POSITION').getCount();
  return index.length % 12 === 0 && n % 6 === 0 && index.length / 12 === n / 6 && index.every((v, i) => v === Math.floor(i / 12) * 6 + CARD[i % 12]);
}

/** Every second card, flat and a little larger: a quarter of the triangles with most of the cover. */
function thinCards(doc, buffer, p, grow = 1.3) {
  if (!isCards(p)) return null;
  const cards = p.getAttribute('POSITION').getCount() / 6, keep = Array.from({ length: Math.ceil(cards / 2) }, (_, i) => i * 2), out = doc.createPrimitive().setMaterial(p.getMaterial());
  for (const semantic of p.listSemantics()) {
    const a = p.getAttribute(semantic), src = a.getArray(), size = a.getElementSize(), dst = new src.constructor(keep.length * 4 * size);
    keep.forEach((c, i) => [0, 1, 4, 5].forEach((v, j) => { for (let k = 0; k < size; k++) dst[(i * 4 + j) * size + k] = src[(c * 6 + v) * size + k]; }));
    if (semantic === 'POSITION') for (let i = 0; i < keep.length; i++) for (let k = 0; k < 3; k++) {
      const mid = (dst[i * 12 + k] + dst[i * 12 + 3 + k] + dst[i * 12 + 6 + k] + dst[i * 12 + 9 + k]) / 4;
      for (let j = 0; j < 4; j++) dst[(i * 4 + j) * 3 + k] = mid + (dst[(i * 4 + j) * 3 + k] - mid) * grow;
    }
    out.setAttribute(semantic, doc.createAccessor().setType(a.getType()).setNormalized(a.getNormalized()).setArray(dst).setBuffer(buffer));
  }
  const idx = new Uint16Array(keep.length * 6);
  keep.forEach((_, i) => idx.set([i * 4, i * 4 + 1, i * 4 + 3, i * 4, i * 4 + 3, i * 4 + 2], i * 6));
  return out.setIndices(doc.createAccessor().setType('SCALAR').setArray(idx).setBuffer(buffer));
}
