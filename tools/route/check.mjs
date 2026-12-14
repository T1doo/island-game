// Prints the plan of the summit trail (boards, stairs, ladders, bridge) from the baked height field.
//   node --experimental-strip-types tools/route/check.mjs [-v]
import fs from 'node:fs';
import { planRoute } from '../../src/world/routePlan.ts';

const D = new URL('../../public/data/', import.meta.url);
const meta = JSON.parse(fs.readFileSync(new URL('world.json', D), 'utf8'));
const h16 = new Uint16Array(fs.readFileSync(new URL('height.bin', D)).buffer.slice(0));
const N = meta.n, HALF = meta.size / 2, CELL = meta.size / (N - 1);
const H = new Float32Array(N * N);
for (let i = 0; i < H.length; i++) H[i] = meta.hMin + h16[i] / 65535 * (meta.hMax - meta.hMin);
const heightAt = (x, z) => {
  let fx = (x + HALF) / CELL, fz = (z + HALF) / CELL;
  fx = Math.min(N - 1.001, Math.max(0, fx)); fz = Math.min(N - 1.001, Math.max(0, fz));
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * N + i;
  return u + v <= 1 ? H[k] + (H[k + 1] - H[k]) * u + (H[k + N] - H[k]) * v : H[k + N + 1] + (H[k + N] - H[k + N + 1]) * (1 - u) + (H[k + 1] - H[k + N + 1]) * (1 - v);
};
const steepAt = (x, z) => { const dx = heightAt(x + 1, z) - heightAt(x - 1, z), dz = heightAt(x, z + 1) - heightAt(x, z - 1); return 2 / Math.hypot(dx, 2, dz); };
const path = (id) => meta.paths.find((p) => p.id === id).pts;
const plan = planRoute({ heightAt, steepAt }, path('main'), path('summit'));
const S = plan.stations;
console.log(`route ${plan.length.toFixed(0)} m, ${S.length} stations, ${plan.runs.length} runs of boards, ${plan.ladders.length} ladders, bridge stations ${plan.bridge}`);
let boards = 0;
for (const [a, b] of plan.runs) {
  let maxSlope = 0, stilt = 0;
  for (let i = a; i < b; i++) { if (S[i].kind === 2 || S[i + 1].kind === 2) continue; maxSlope = Math.max(maxSlope, Math.abs(S[i + 1].y - S[i].y) / Math.hypot(S[i + 1].x - S[i].x, S[i + 1].z - S[i].z)); }
  for (let i = a; i <= b; i++) stilt = Math.max(stilt, S[i].y - S[i].ground);
  boards += S[b].dist - S[a].dist;
  console.log(`  boards ${String(a).padStart(4)}–${String(b).padEnd(4)} ${(S[b].dist - S[a].dist).toFixed(0).padStart(3)} m  (${S[a].x.toFixed(0)},${S[a].z.toFixed(0)}) y${S[a].y.toFixed(0)} → (${S[b].x.toFixed(0)},${S[b].z.toFixed(0)}) y${S[b].y.toFixed(0)}  max slope ${maxSlope.toFixed(2)}  above ground ${stilt.toFixed(1)}`);
}
for (const l of plan.ladders) console.log(`  ladder foot ${l.foot} (${S[l.foot].x.toFixed(1)},${S[l.foot].z.toFixed(1)}) y${S[l.foot].y.toFixed(1)} → head ${l.head} y${S[l.head].y.toFixed(1)}: ${(S[l.head].y - S[l.foot].y).toFixed(1)} m ${l.head > l.foot ? 'up' : 'DOWN'}`);
console.log(`boards in total ${boards.toFixed(0)} m`);
if (process.argv.includes('-v')) for (let i = 0; i < S.length; i++) console.log(i, S[i].x.toFixed(1), S[i].z.toFixed(1), 'y', S[i].y.toFixed(1), 'g', S[i].ground.toFixed(1), 'k', S[i].kind);
