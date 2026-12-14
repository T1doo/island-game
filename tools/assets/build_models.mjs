// Turns third-party scans (Poly Haven, CC0) into game-ready meshes: picks variants, bakes transforms,
// re-centres, builds LODs with meshoptimizer, shrinks textures to WebP and writes one GLB.
// Run: node tools/assets/build_models.mjs [group]   → public/models/<group>.glb
// Mesh names follow the game convention: <asset>__<material key>__lod<N>
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { phModel } from './fetch.mjs';
import { GROUPS } from './models.config.mjs';

const require = createRequire(import.meta.url);
const need = (name) => require(process.env.ASSET_TOOLS ? path.join(process.env.ASSET_TOOLS, 'node_modules', name) : name);
const { Document, NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } = need('@gltf-transform/extensions');
const { meshopt, prune, dedup } = need('@gltf-transform/functions');
const { MeshoptSimplifier, MeshoptEncoder } = need('meshoptimizer');
const sharp = need('sharp');

await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

const mat4mul = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const mat3mul = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]];

/** Collects the triangles of every primitive under the chosen nodes, in world space, grouped by material name. */
function gather(doc, pick, matFilter) {
  const out = new Map(); // material name → { pos:[], nor:[], uv:[], idx:[], material }
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh || (pick && !pick.test(node.getName()))) continue;
    const M = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const material = prim.getMaterial();
      const mname = material.getName();
      if (matFilter && !matFilter.test(mname)) continue;
      if (!out.has(mname)) out.set(mname, { pos: [], nor: [], uv: [], idx: [], material });
      const g = out.get(mname), base = g.pos.length / 3;
      const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), U = prim.getAttribute('TEXCOORD_0');
      const n = P.getCount(), el = [0, 0, 0];
      for (let i = 0; i < n; i++) {
        g.pos.push(...mat4mul(M, P.getElement(i, el)));
        const nn = N ? mat3mul(M, N.getElement(i, el)) : [0, 1, 0];
        const l = Math.hypot(...nn) || 1;
        g.nor.push(nn[0] / l, nn[1] / l, nn[2] / l);
        const uv = U ? U.getElement(i, [0, 0]) : [0, 0];
        g.uv.push(uv[0], uv[1]);
      }
      const I = prim.getIndices();
      if (I) { const a = I.getArray(); for (let i = 0; i < a.length; i++) g.idx.push(a[i] + base); } else for (let i = 0; i < n; i++) g.idx.push(base + i);
    }
  }
  return out;
}

/** Simplifies to roughly `target` triangles; returns compacted arrays. */
function simplify(g, target, opts = {}) {
  const pos = new Float32Array(g.pos), idx = new Uint32Array(g.idx);
  const nv = pos.length / 3;
  let out = idx;
  if (idx.length / 3 > target * 1.05) {
    const attrs = new Float32Array(nv * 5);
    for (let i = 0; i < nv; i++) { attrs.set([g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2], g.uv[i * 2], g.uv[i * 2 + 1]], i * 5); }
    const flags = opts.cards ? [] : ['LockBorder'].slice(0, 0);
    const res = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, attrs, 5, opts.cards ? [0.2, 0.2, 0.2, 1.2, 1.2] : [0.5, 0.5, 0.5, 0.35, 0.35], null, Math.floor(target) * 3, opts.error ?? 0.2, flags);
    out = res[0];
    if (out.length / 3 > target * 1.6 && !opts.cards) {
      // attribute seams can block the simplifier; fall back to the position-only sloppy pass for far LODs
      const res2 = MeshoptSimplifier.simplify(idx, pos, 3, Math.floor(target) * 3, 0.5, []);
      if (res2[0].length < out.length) out = res2[0];
    }
  }
  const remap = new Int32Array(nv).fill(-1); let m = 0;
  const idx2 = new Uint32Array(out.length);
  for (let i = 0; i < out.length; i++) { const v = out[i]; if (remap[v] < 0) remap[v] = m++; idx2[i] = remap[v]; }
  const p2 = new Float32Array(m * 3), n2 = new Float32Array(m * 3), u2 = new Float32Array(m * 2);
  for (let v = 0; v < nv; v++) {
    const r = remap[v]; if (r < 0) continue;
    p2.set(pos.subarray(v * 3, v * 3 + 3), r * 3);
    n2.set(g.nor.slice(v * 3, v * 3 + 3), r * 3);
    u2.set(g.uv.slice(v * 2, v * 2 + 2), r * 2);
  }
  return { pos: p2, nor: n2, uv: u2, idx: idx2 };
}

/** Welds identical positions first so scans with split vertices simplify cleanly. */
function weld(g) {
  const key = new Map(), remap = new Uint32Array(g.pos.length / 3);
  const pos = [], nor = [], uv = [];
  for (let i = 0; i < remap.length; i++) {
    const k = `${g.pos[i * 3].toFixed(5)},${g.pos[i * 3 + 1].toFixed(5)},${g.pos[i * 3 + 2].toFixed(5)},${g.uv[i * 2].toFixed(4)},${g.uv[i * 2 + 1].toFixed(4)},${g.nor[i * 3].toFixed(1)},${g.nor[i * 3 + 1].toFixed(1)}`;
    let r = key.get(k);
    if (r === undefined) { r = pos.length / 3; key.set(k, r); pos.push(g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]); nor.push(g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2]); uv.push(g.uv[i * 2], g.uv[i * 2 + 1]); }
    remap[i] = r;
  }
  return { ...g, pos, nor, uv, idx: g.idx.map((v) => remap[v]) };
}

const texCache = new Map();
async function texture(out, srcTex, size, kind) {
  if (!srcTex) return null;
  const key = `${srcTex.getURI()}:${size}:${kind}`;
  if (texCache.has(key)) return texCache.get(key);
  let img = sharp(Buffer.from(srcTex.getImage())).resize(size, size, { fit: 'inside', kernel: 'lanczos3' });
  let buf;
  if (kind === 'color') buf = await img.webp({ quality: 80, alphaQuality: 85, effort: 6 }).toBuffer();
  else if (kind === 'normal') buf = await img.removeAlpha().webp({ quality: 84, effort: 6, smartSubsample: false }).toBuffer();
  else buf = await img.removeAlpha().webp({ quality: 74, effort: 6 }).toBuffer();
  const t = out.createTexture(path.basename(srcTex.getURI(), path.extname(srcTex.getURI()))).setImage(buf).setMimeType('image/webp');
  texCache.set(key, t);
  return t;
}

const group = process.argv[2] || Object.keys(GROUPS)[0];
const entries = GROUPS[group];
if (!entries) throw new Error(`unknown group ${group}`);
const out = new Document();
out.createBuffer();
const scene = out.createScene('scene');
const materials = new Map();
let totalTris = 0;
const srcDocs = new Map();

for (const e of entries) {
  if (!srcDocs.has(e.src)) srcDocs.set(e.src, await io.read(await phModel(e.src, e.res || '1k')));
  const doc = srcDocs.get(e.src);
  const groups = gather(doc, e.pick ? new RegExp(e.pick) : null, e.mat ? new RegExp(e.mat) : null);
  if (!groups.size) { console.warn('!! nothing matched for', e.as); continue; }
  // bounds over all material groups → shared pivot and scale
  let min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (const g of groups.values()) for (let i = 0; i < g.pos.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], g.pos[i + k]); max[k] = Math.max(max[k], g.pos[i + k]); }
  const size = max.map((v, k) => v - min[k]);
  const s = e.fit ? e.fit / Math.max(size[0], size[2], e.fitY ? size[1] : 0) : (e.scale || 1);
  // `pivot` pins the origin to a point of the source model (a lid turns about its hinge); otherwise the footprint is centred
  const [cx, y0, cz] = e.pivot ?? [(min[0] + max[0]) / 2, min[1] + (e.sink || 0) * size[1], (min[2] + max[2]) / 2];
  const rot = e.rotY || 0, cr = Math.cos(rot), sr = Math.sin(rot);
  let partIdx = 0; const report = [];
  const totalSrc = [...groups.values()].reduce((a, g) => a + g.idx.length / 3, 0);
  for (const [mname, g0] of groups) {
    for (let i = 0; i < g0.pos.length; i += 3) {
      const x = (g0.pos[i] - cx) * s, y = (g0.pos[i + 1] - y0) * s, z = (g0.pos[i + 2] - cz) * s;
      g0.pos[i] = x * cr + z * sr; g0.pos[i + 1] = y; g0.pos[i + 2] = -x * sr + z * cr;
      const nx = g0.nor[i], nz = g0.nor[i + 2];
      g0.nor[i] = nx * cr + nz * sr; g0.nor[i + 2] = -nx * sr + nz * cr;
    }
    const g = weld(g0);
    const share = g.idx.length / 3 / totalSrc;
    const sm = g.material;
    const alpha = sm.getAlphaMode() !== 'OPAQUE';
    const matKey = `${e.kind || (alpha || /lea(f|ves)/.test(mname) ? 'tex-leaf' : 'tex-solid')}-${e.matKey || e.src}${groups.size > 1 ? '-' + mname.replace(/^.*_/, '') : ''}`;
    if (!materials.has(matKey)) {
      const ts = e.tex || 1024;
      const m = out.createMaterial(matKey).setRoughnessFactor(1).setMetallicFactor(0)
        .setBaseColorTexture(await texture(out, sm.getBaseColorTexture(), ts, 'color'))
        .setNormalTexture(await texture(out, sm.getNormalTexture(), e.texN || ts, 'normal'));
      if (e.arm !== false) {
        const arm = await texture(out, sm.getMetallicRoughnessTexture(), e.texArm || ts / 2, 'arm');
        m.setMetallicRoughnessTexture(arm);
        if (sm.getOcclusionTexture()) m.setOcclusionTexture(arm);
      } else m.setRoughnessFactor(e.rough ?? 0.8);
      if (alpha) m.setAlphaMode('MASK').setAlphaCutoff(0.45);
      if (matKey.startsWith('tex-leaf')) m.setDoubleSided(true);
      materials.set(matKey, m);
    }
    e.lods.forEach((target, lod) => {
      const r = simplify(g, Math.max(8, target * share), { cards: alpha, error: lod === 0 ? 0.05 : 0.3 });
      const prim = out.createPrimitive()
        .setAttribute('POSITION', out.createAccessor().setType('VEC3').setArray(r.pos))
        .setAttribute('NORMAL', out.createAccessor().setType('VEC3').setArray(r.nor))
        .setAttribute('TEXCOORD_0', out.createAccessor().setType('VEC2').setArray(r.uv))
        .setIndices(out.createAccessor().setType('SCALAR').setArray(r.pos.length / 3 > 65535 ? r.idx : new Uint16Array(r.idx)))
        .setMaterial(materials.get(matKey));
      const name = `${e.as}__${matKey}__lod${lod}`;
      scene.addChild(out.createNode(name).setMesh(out.createMesh(name).addPrimitive(prim)));
      report.push(`${matKey.replace(/^tex-/, '')}/lod${lod}=${r.idx.length / 3}`);
      totalTris += r.idx.length / 3;
    });
    partIdx++;
  }
  console.log(`${e.as.padEnd(12)} size ${(size[0] * s).toFixed(2)}×${(size[1] * s).toFixed(2)}×${(size[2] * s).toFixed(2)}  ${report.join('  ')}`);
}

out.createExtension(EXTTextureWebP).setRequired(true);
out.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await out.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const file = path.resolve(`public/models/${group}.glb`);
await io.write(file, out);
console.log(`${file}  ${(fs.statSync(file).size / 1048576).toFixed(2)} MB  ${totalTris} tris total  ${materials.size} materials`);
