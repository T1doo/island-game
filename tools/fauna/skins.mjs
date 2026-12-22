// Unpacks the bodies of the dog and the cat for tools/held/pals.py, which lays straps and collars on them.
//   node tools/fauna/skins.mjs      public/models/fauna/{dog,cat}.glb -> tools/fauna/.cache/skin-{dog,cat}.json
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const name of ['dog', 'cat']) {
  const root = (await io.read(`public/models/fauna/${name}.glb`)).getRoot();
  const p = root.listNodes().find((n) => n.getMesh() && n.getName().endsWith('lod0')).getMesh().listPrimitives()[0];
  const at = new Map(), joints = root.listSkins()[0].listJoints();
  for (const j of joints) { const o = at.get(j.getParentNode?.()) ?? [0, 0, 0]; at.set(j, j.getTranslation().map((v, i) => v + o[i])); }
  fs.writeFileSync(`tools/fauna/.cache/skin-${name}.json`, JSON.stringify({ v: Array.from(p.getAttribute('POSITION').getArray()), f: Array.from(p.getIndices().getArray()), joints: Object.fromEntries(joints.map((j) => [j.getName(), at.get(j)])) }));
}
