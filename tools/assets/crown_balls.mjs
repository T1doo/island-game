// Finds dark or green balls inside the crowns of plants. They were put there to stop one looking through the leaves, and showed
// as balls from close by and from below (Tido: "这种球形穿模"). A crown is filled with leaves instead: `filling` in
// tools/blender/forest_plants.py, `camellia_crown` in tools/villa/cafe_items.py.
//   ASSET_TOOLS=<dir> node tools/assets/crown_balls.mjs [files…]     lists them in all packs (or the files named) and fails if there are any
// squeeze.mjs and tools/villa/pack.mjs run the same check on what they pack.
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LEAFY = /leaf|frond|blade|petal/i, FRUIT = /palm|fruit|lemon|stall|table/i;          // coconuts and fruit are round, and may be green

/** Names of the parts of `doc` (a gltf-transform document) that hold such balls. */
export function crownBalls(doc) {
  const parts = [], leafy = new Set();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue;
    const name = node.getName(), asset = name.split('__')[0].replace(/_\d+$/, '');
    for (const prim of mesh.listPrimitives()) {
      const mat = prim.getMaterial()?.getName() ?? '';
      if (LEAFY.test(name.split('__')[1] ?? '') || LEAFY.test(mat)) leafy.add(asset);
      parts.push({ asset, name, mat, prim, m: node.getWorldMatrix() });
    }
  }
  const found = [];
  for (const { asset, name, mat, prim, m } of parts) {
    if (!leafy.has(asset) || FRUIT.test(name) || /__(tex-|rock|bark|tri-)/.test(name)) continue;      // tex-: scans of real plants
    const n = count(prim, mat, [0, 4, 8].map((k) => Math.hypot(m[k], m[k + 1], m[k + 2])));
    if (n) found.push(`${name}${mat && !name.includes('__') ? ` (${mat})` : ''}: ${n}`);
  }
  return found;
}

/** How many separate pieces of a mesh are ellipsoids more than 14 cm across that are green or nearly black, or of any colour from 80 cm on. */
function count(prim, mat, scale) {
  const P = prim.getAttribute('POSITION'), C = prim.getAttribute('COLOR_0'), I = prim.getIndices()?.getArray();
  if (!P || !I) return 0;
  const N = P.getCount(), up = Int32Array.from({ length: N }, (_, i) => i), v = [0, 0, 0], at = new Map();
  const top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < N; i++) { const k = P.getElement(i, v).map((x) => x.toFixed(4)).join(); if (at.has(k)) up[top(i)] = top(at.get(k)); else at.set(k, i); }
  for (let i = 0; i < I.length; i += 3) { const a = top(I[i]); up[top(I[i + 1])] = a; up[top(I[i + 2])] = a; }
  const pieces = new Map();
  for (let i = 0; i < N; i++) { const r = top(i); if (!pieces.has(r)) pieces.set(r, []); pieces.get(r).push(i); }
  let n = 0;
  for (const piece of pieces.values()) {
    if (piece.length < 14) continue;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], c = [], col = [0, 0, 0], q = [];
    for (const i of piece) { P.getElement(i, v); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v[k]); hi[k] = Math.max(hi[k], v[k]); } }
    const r = lo.map((x, k) => (hi[k] - x) / 2), size = r.map((x, k) => x * scale[k]);
    for (let k = 0; k < 3; k++) c[k] = (lo[k] + hi[k]) / 2;
    if (Math.max(...size) < 0.07 || Math.min(...size) < 0.12 * Math.max(...size)) continue;
    let round = 0;
    for (const i of piece) { P.getElement(i, v); const d = Math.hypot(...v.map((x, k) => (x - c[k]) / r[k])); if (d > 0.8 && d < 1.2) round++; }
    if (round < piece.length * 0.9) continue;
    if (/leaf/i.test(mat)) { n++; continue; }                // villa kits: the colour is the material's
    if (!C) continue;
    for (const i of piece) { C.getElement(i, q); for (let k = 0; k < 3; k++) col[k] += q[k] / piece.length; }
    if (Math.max(...size) > 0.4 || Math.max(...col) < 0.1 || (col[1] > col[0] * 1.05 && col[1] > col[2] * 1.05)) n++;
  }
  return n;
}

/** Stops a packing script when a plant it packs has such a ball. */
export function refuseBalls(doc) {
  const found = crownBalls(doc);
  if (found.length) throw new Error(`dark balls inside plants, fill the crown with leaves instead (see tools/assets/crown_balls.mjs):\n  ${found.join('\n  ')}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const require = createRequire(import.meta.url), need = (m) => { try { return require(m); } catch { return require(path.join(process.env.ASSET_TOOLS || '.', 'node_modules', m)); } };
  const { NodeIO } = need('@gltf-transform/core'), { ALL_EXTENSIONS } = need('@gltf-transform/extensions'), { MeshoptDecoder } = need('meshoptimizer');
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const files = process.argv.slice(2);
  if (!files.length) for (const dir of ['public/models', 'public/villa']) files.push(...readdirSync(dir).filter((f) => f.endsWith('.glb')).map((f) => `${dir}/${f}`));
  let bad = 0;
  for (const f of files) for (const line of crownBalls(await io.read(f))) { console.log(`${f}  ${line}`); bad++; }
  console.log(bad ? `${bad} parts with balls inside a crown` : `no balls in ${files.length} packs`);
  process.exit(bad ? 1 : 0);
}
