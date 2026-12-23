// Thins a triangle mesh out without losing its colours: node thin.mjs in.bin out.bin <triangles>. Called by sculpt.py.
// in: uint32 vertices, uint32 triangles, float32 x y z nx ny nz r g b per vertex, uint32 corners; out: uint32 corners.
// Needs meshoptimizer (ASSET_TOOLS=<dir with node_modules>), as squeeze.mjs does.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const need = (m) => { try { return require(m); } catch { return require(path.join(process.env.ASSET_TOOLS || '.', 'node_modules', m)); } };
const { MeshoptSimplifier } = need('meshoptimizer');
await MeshoptSimplifier.ready;
const [, , from, to, want] = process.argv, raw = fs.readFileSync(from), buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
const [n, m] = new Uint32Array(buf, 0, 2), v = new Float32Array(buf, 8, n * 9), index = new Uint32Array(buf, 8 + n * 36, m * 3);
const pos = new Float32Array(n * 3), more = new Float32Array(n * 6);
for (let i = 0; i < n; i++) { pos.set(v.subarray(i * 9, i * 9 + 3), i * 3); more.set(v.subarray(i * 9 + 3, i * 9 + 9), i * 6); }
const [less] = MeshoptSimplifier.simplifyWithAttributes(index, pos, 3, more, 6, [0.12, 0.12, 0.12, 0.35, 0.35, 0.35], null, Number(want) * 3, 1, []);
fs.writeFileSync(to, Buffer.from(less.buffer, less.byteOffset, less.byteLength));
