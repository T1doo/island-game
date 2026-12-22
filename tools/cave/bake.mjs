// Turns the cave layout (src/cave/plan.ts) into what the game loads: public/data/cave.dat
//   node --experimental-strip-types tools/cave/bake.mjs
// The rock surface is meshed from the same distance field the game collides with (src/cave/field.ts), in 16 m
// chunks, and every vertex is lit here: torches, crystals, glow-worms and the daylight that reaches in through
// the mouths. The file also carries where the torches, stalactites, glow-worms and ladders are, and for each mouth
// a small block of the field that the terrain shader uses to cut the hole.
//
// Needs the meshoptimizer package, which is not in package.json: `npm i --no-save meshoptimizer`, or
// ASSET_TOOLS=<a folder with node_modules>, as for tools/assets.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import zlib from 'node:zlib';
import { CaveField, noise2, noise3 } from '../../src/cave/field.ts';
import { FORM, FORM_STRIDE, formSolids, SKIN } from '../../src/cave/formtable.ts';
import { buildCavePlan } from '../../src/cave/plan.ts';
import { heightAt } from './terrain.mjs';

const require = createRequire(import.meta.url);
const need = (m) => { try { return require(m); } catch { return require(path.join(process.env.ASSET_TOOLS || '.', 'node_modules', m)); } };
const { MeshoptSimplifier, MeshoptEncoder } = need('meshoptimizer');
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;

const plan = buildCavePlan();
const field = new CaveField(plan.tubes, plan.rooms, plan.solids);
const S = 0.5, C = 32, CHUNK = S * C;                 // cell size, cells per chunk side
const UNIT = 1 / 512;                                  // position units of the stored vertices
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);

// deterministic random numbers
let seed = 20261217;
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };

// ---------------------------------------------------------------- lights
/** @type {{x:number,y:number,z:number,r:number,g:number,b:number,r0:number,R:number,sky?:boolean}[]} */
const lights = [];
const torches = [];           // x, y, z (bracket on the wall), nx, nz (pointing into the passage)
const TORCH = [1.0, 0.5, 0.17], TORCH_I = 10;
function addTorch(x, y, z, nx, nz) {
  // on the wall: walk from (x, z) against the normal until the rock
  const d = field.ray(x, y, z, -nx, 0, -nz, 14, 0.05);
  if (d >= 14) return false;
  const wx = x - nx * d, wz = z - nz * d;
  if (heightAt(wx, wz) < y + 1.5) return false;           // out in the open
  for (const t of torches) if (Math.hypot(t[0] - wx, t[1] - y, t[2] - wz) < 7) return false;
  torches.push([wx + nx * 0.08, y, wz + nz * 0.08, nx, nz]);
  lights.push({ x: wx + nx * 0.5, y: y + 0.42, z: wz + nz * 0.5, r: TORCH[0] * TORCH_I, g: TORCH[1] * TORCH_I, b: TORCH[2] * TORCH_I, r0: 2.3, R: 17 });
  return true;
}
{
  // along the passages: one every 15 m or so, on alternating walls
  for (const p of plan.paths) {
    const darkRanges = plan.dark.filter((d) => d[0] === p.id);
    let dist = 0, next = 6, side = 1;
    for (let i = 1; i < p.pts.length - 1; i++) {
      const a = p.pts[i], b = p.pts[i - 1];
      dist += Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      if (dist < next) continue;
      if (darkRanges.some((d) => dist >= d[1] && dist <= d[2])) { next = dist + 6; continue; }
      if (a.h > 12) { next = dist + 6; continue; }       // tall rooms get their own ring below
      const c = p.pts[i + 1];
      let tx = c.x - b.x, tz = c.z - b.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      const f = field.floorBelow(a.x, a.y + 1.6, a.z, 5);
      if (Number.isNaN(f)) { next = dist + 3; continue; }
      if (addTorch(a.x, f + 2.05, a.z, tz * side, -tx * side) || addTorch(a.x, f + 2.05, a.z, -tz * side, tx * side)) { side = -side; next = dist + 15; } else next = dist + 3;
    }
  }
  // round the halls that are lit
  const ring = (x, z, y, n, r, phase = 0) => {
    for (let k = 0; k < n; k++) {
      const a = phase + (k / n) * Math.PI * 2, f = field.floorBelow(x + Math.cos(a) * r, y + 1.6, z + Math.sin(a) * r, 6);
      if (!Number.isNaN(f)) addTorch(x + Math.cos(a) * r, f + 2.3, z + Math.sin(a) * r, -Math.cos(a), -Math.sin(a));
    }
  };
  for (const g of plan.glows) if (g.kind === 'torch') for (const s of [1, -1]) addTorch(g.x, g.y + (s > 0 ? 0 : 1.6), g.z, s, 0);
  ring(-34, -232, 72.8, 9, 6, 0.3); ring(-70, -166, 63, 3, 2, 1); ring(80, -210, 132, 3, 2, 0.5); ring(68, -219, 160, 4, 3, 0.8);
  ring(-15, -354, 2.6, 3, 3, 2); ring(30, -262, 81.4, 2, 1, 1.57); ring(30, -240, 82.5, 2, 1, 1.57);
}
const crystals = [];          // x, y, z, size, hue
for (const g of plan.glows) {
  if (g.kind === 'crystal') {
    const f = field.floorBelow(g.x, g.y + 1.2, g.z, 6);
    if (Number.isNaN(f)) { console.warn('crystal in the rock', g); continue; }
    crystals.push([g.x, f - 0.1, g.z, g.r, g.hue, 0, 1, 0]);
    const [r, gg, b] = hsl(g.hue, 0.75, 0.6);
    lights.push({ x: g.x, y: f + g.r * 0.9, z: g.z, r: r * 5.5 * g.r, g: gg * 5.5 * g.r, b: b * 5.5 * g.r, r0: 1.8, R: 13 });
  }
}
function hsl(h, s, l) {
  const f = (n) => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)].map((v) => Math.pow(v, 2.2));
}
// 晶洞: prisms as long as a house is high, leaning out of the walls and the floor, and smaller clusters all over the rock
const beams = [];             // x, y, z of the root, direction, length, radius, hue
const near = (x, y, z, m) => { let d = 1e9; for (const p of plan.paths) for (const a of p.pts) if (Math.abs(a.x - x) < 9 && Math.abs(a.z - z) < 9 && y > a.y - 1 && y < a.y + 2.7) d = Math.min(d, Math.hypot(a.x - x, a.z - z)); return d < m; };
const Nn = { x: 0, y: 0, z: 0 };
// the colour runs across the room, from sea green through blue to violet
const roomHue = (c, x, z) => 0.505 + 0.235 * Math.min(1, Math.max(0, 0.5 + ((x - c.x) * 0.8 - (z - c.z) * 0.6) / (c.r * 1.7) + (rnd() - 0.5) * 0.22));
for (const c of plan.crystalRooms) {
  for (let k = 0, tries = 0; k < c.beams && tries < 4000; tries++) {
    // a root on the rock, found by looking out from the middle of the room
    const big = k < c.beams * 0.5, a = rnd() * 6.283, e = big ? -0.55 + rnd() * 0.75 : -0.5 + rnd() * 1.35, dx = Math.cos(a) * Math.cos(e), dy = Math.sin(e), dz = Math.sin(a) * Math.cos(e);
    const t = field.ray(c.x, c.y + 3, c.z, dx, dy, dz, 22, 0.02);
    if (t > 20 || t > c.r + 2.5) continue;
    const x = c.x + dx * t, y = c.y + 3 + dy * t, z = c.z + dz * t;
    field.normal(x, y, z, Nn);
    let ux = Nn.x + (rnd() - 0.5) * 1.1, uy = Nn.y * 0.7 + (big ? 0.35 + rnd() * 0.6 : (rnd() - 0.3) * 1.0), uz = Nn.z + (rnd() - 0.5) * 1.1;
    const l = Math.hypot(ux, uy, uz); ux /= l; uy /= l; uz /= l;
    if (ux * Nn.x + uy * Nn.y + uz * Nn.z < 0.45) continue;
    const len = Math.min((big ? 5.5 : 2) + rnd() * (big ? 4.5 : 2.2), field.ray(x + Nn.x * 0.3, y + Nn.y * 0.3, z + Nn.z * 0.3, ux, uy, uz, 12, 0.02) + 0.6), r = (0.17 + len * 0.055) * (0.85 + rnd() * 0.4);
    if (len < 1.6) continue;
    let bad = false;
    for (let s = 0; s <= len && !bad; s += 0.4) bad = near(x + ux * s, y + uy * s, z + uz * s, 1.9 + r);
    for (const b of beams) if (Math.hypot(b[0] - x, b[1] - y, b[2] - z) < 1.5) bad = true;
    if (bad) continue;
    const hue = roomHue(c, x, z);
    beams.push([x - ux * 0.5, y - uy * 0.5, z - uz * 0.5, ux, uy, uz, len + 0.5, r, hue]); k++;
    // a sheaf of shorter ones round its foot, so it grows out of the rock and not just sticks out of it
    for (let j = 0, n = 3 + Math.floor(rnd() * 3), at = rnd() * 6.283; j < n; j++) {
      const sx = Math.cos(at + j * 6.283 / n), sy = Math.sin(at + j * 6.283 / n);
      let ex = -uz, ez = ux; const el = Math.hypot(ex, ez) || 1; ex /= el; ez /= el;
      const fx = uy * ez, fy = uz * ex - ux * ez, fz = -uy * ex;      // u × e
      const off = r * 1.25, px = x + (ex * sx + fx * sy) * off, py = y + fy * sy * off, pz = z + (ez * sx + fz * sy) * off, tilt = 0.25 + rnd() * 0.45;
      let vx = ux + (ex * sx + fx * sy) * tilt, vy = uy + fy * sy * tilt, vz = uz + (ez * sx + fz * sy) * tilt; const vl = Math.hypot(vx, vy, vz); vx /= vl; vy /= vl; vz /= vl;
      const l2 = Math.min(len * (0.16 + rnd() * 0.3), 3), r2 = r * (0.3 + rnd() * 0.3);
      if (near(px, py, pz, 1.7) || near(px + vx * l2, py + vy * l2, pz + vz * l2, 1.7) || field.sdf(px - vx * 0.8, py - vy * 0.8, pz - vz * 0.8) < r2 * 0.6) continue;
      beams.push([px - vx * 0.8, py - vy * 0.8, pz - vz * 0.8, vx, vy, vz, l2 + 0.8, r2, hue + (rnd() - 0.5) * 0.03]);
    }
    const [cr, cg, cb] = hsl(hue, 0.7, 0.62), s = len * 0.55, I = 1.1 + len * 0.42;
    if (k % 2) lights.push({ x: x + ux * s, y: y + uy * s, z: z + uz * s, r: cr * I, g: cg * I, b: cb * I, r0: 2, R: 11 });
    lights.push({ x: x + ux * 0.9 + Nn.x * 0.5, y: y + uy * 0.9 + Nn.y * 0.5, z: z + uz * 0.9 + Nn.z * 0.5, r: cr * 1.5, g: cg * 1.5, b: cb * 1.5, r0: 0.8, R: 5 });
  }
  for (let k = 0, tries = 0; k < c.clusters && tries < 4000; tries++) {
    const a = rnd() * 6.283, e = -1.1 + rnd() * 2.2, dx = Math.cos(a) * Math.cos(e), dy = Math.sin(e), dz = Math.sin(a) * Math.cos(e);
    const t = field.ray(c.x, c.y + 2.5, c.z, dx, dy, dz, 22, 0.02);
    if (t > c.r + 2.5) continue;
    const x = c.x + dx * t, y = c.y + 2.5 + dy * t, z = c.z + dz * t, size = 0.28 + rnd() * rnd() * 1.0;
    if (near(x, y, z, 1.5 + size)) continue;
    field.normal(x, y, z, Nn);
    crystals.push([x - Nn.x * 0.06, y - Nn.y * 0.06, z - Nn.z * 0.06, size, roomHue(c, x, z), Nn.x, Nn.y, Nn.z]); k++;
  }
}
// mushrooms that glow, at the foot of the walls of the passages without torches
const fungi = [];             // x, y, z, size, hue
for (const F of plan.fungi) {
  const pts = plan.paths.find((p) => p.id === F.path).pts;
  let dist = 0, next = F.from, side = 1;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i - 1], c = pts[i + 1];
    dist += Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    if (dist < next || dist > F.to) continue;
    next = dist + F.every * (0.7 + rnd() * 0.6); side = rnd() < 0.7 ? -side : side;
    const l = Math.hypot(c.x - b.x, c.z - b.z) || 1, nx = ((c.z - b.z) / l) * side, nz = (-(c.x - b.x) / l) * side;
    const d = field.ray(a.x, a.y + 0.45, a.z, nx, 0, nz, 9, 0.02);
    if (d > 8.5 || d < 1.2) continue;
    const cx = a.x + nx * (d - 0.25), cz = a.z + nz * (d - 0.25), hue = F.hue + (rnd() - 0.5) * 0.06, n = 5 + Math.floor(rnd() * 8);
    let got = 0, cy = 0;
    for (let k = 0; k < n; k++) {
      const x = cx + (rnd() - 0.5) * 1.0 - nx * rnd() * 0.3, z = cz + (rnd() - 0.5) * 1.0 - nz * rnd() * 0.3;
      const y = field.floorBelow(x, a.y + 1.1, z, 3);
      if (Number.isNaN(y) || waterOver(x, y, z)) continue;
      fungi.push([x, y - 0.02, z, 0.1 + rnd() * rnd() * 0.26, hue]); got++; cy = y;
    }
    if (got) { const [r, g, b2] = hsl(hue, 0.8, 0.55); lights.push({ x: cx - nx * 0.4, y: cy + 0.45, z: cz - nz * 0.4, r: r * 1.6, g: g * 1.6, b: b2 * 1.6, r0: 0.9, R: 6 }); }
  }
}
function waterOver(x, y, z) { return plan.waters.some((w) => { const c = Math.cos(w.yaw), s = Math.sin(w.yaw), dx = x - w.x, dz = z - w.z; return y < w.level + 0.05 && ((dx * c + dz * s) / w.rx) ** 2 + ((dz * c - dx * s) / w.rz) ** 2 < 1; }); }
// glow-worms: points of light on the ceiling
const worms = [];
for (const g of plan.glows) {
  if (g.kind !== 'worms') continue;
  const n = Math.round(g.r * g.r * 7);
  let got = 0;
  for (let k = 0; k < n * 3 && got < n; k++) {
    const a = rnd() * 6.283, r = Math.sqrt(rnd()) * g.r, x = g.x + Math.cos(a) * r, z = g.z + Math.sin(a) * r;
    if (noise2(x * 0.35, z * 0.35) < 0.42) continue;        // in drifts, like the real thing
    let y = g.y;
    if (field.sdf(x, y, z) > -0.3) { y = g.y - 3; if (field.sdf(x, y, z) > -0.3) continue; }
    const c = field.ceilAbove(x, y, z, 40);
    if (Number.isNaN(c)) continue;
    worms.push([x, c - 0.06, z]); got++;
  }
  lights.push({ x: g.x, y: g.y - 1.5, z: g.z, r: 0.06 * g.r * 0.5, g: 0.5 * g.r * 0.5, b: 0.62 * g.r * 0.5, r0: g.r * 0.6, R: g.r * 2.6 });
}
// the spray under the fall in 镜湖 catches the light
lights.push({ x: plan.fall.x + 1, y: plan.fall.level + 1.6, z: plan.fall.z + 1, r: 1.6, g: 3.4, b: 3.6, r0: 1.6, R: 16 });
// the lakes glow faintly from below
for (const w of plan.waters) lights.push({ x: w.x, y: w.level + 0.6, z: w.z, r: 0.5, g: 1.9, b: 2.3, r0: 7, R: 30 });

// daylight: the mouths, as points on the open ground inside each hole
const holes = [];
for (const m of plan.mouths) {
  let n = 0, sx = 0, sy = 0, sz = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
  const pts = [];
  for (let x = m.x - 13; x <= m.x + 13; x += 0.25) for (let z = m.z - 13; z <= m.z + 13; z += 0.25) {
    const y = heightAt(x, z);
    if (field.sdf(x, y, z) < -0.1) { n++; sx += x; sy += y; sz += z; pts.push([x, y, z]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  }
  if (!n) throw new Error(`mouth ${m.id} does not reach the surface`);
  const cx = sx / n, cy = sy / n, cz = sz / n;
  for (let k = 0; k < 5; k++) { const q = k ? pts[Math.floor((k - 0.5) / 4 * pts.length)] : [cx, cy, cz]; lights.push({ x: q[0], y: Math.max(q[1], heightAt(q[0], q[2])) + 0.25, z: q[2], r: 1, g: 1, b: 1, r0: m.shaft ? 12 : 6.5, R: m.shaft ? 60 : 46, sky: true, w: k ? 0.16 : 0.36 }); }
  // the block of the field around the hole, for the terrain shader
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, mz = (z0 + z1) / 2, V = 0.25;
  const nx = Math.min(72, Math.ceil((x1 - x0 + 5) / V / 4) * 4), ny = Math.min(72, Math.ceil((y1 - y0 + 5) / V / 4) * 4), nz = Math.min(72, Math.ceil((z1 - z0 + 5) / V / 4) * 4);
  if (x1 - x0 + 3 > nx * V || y1 - y0 + 3 > ny * V || z1 - z0 + 3 > nz * V) console.warn(`mouth ${m.id}: hole larger than its block`, x1 - x0, y1 - y0, z1 - z0);
  const ox = mx - (nx * V) / 2, oy = my - (ny * V) / 2, oz = mz - (nz * V) / 2;
  const vol = new Uint8Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const d = field.sdf(ox + (i + 0.5) * V, oy + (j + 0.5) * V, oz + (k + 0.5) * V);
    vol[(k * ny + j) * nx + i] = Math.max(0, Math.min(255, Math.round(128 + d * 64)));
  }
  const chunk = [Math.floor((mx + 800) / 100), Math.floor((mz + 800) / 100)];
  if (Math.floor((x0 - 1 + 800) / 100) !== chunk[0] || Math.floor((x1 + 1 + 800) / 100) !== chunk[0] || Math.floor((z0 - 1 + 800) / 100) !== chunk[1] || Math.floor((z1 + 1 + 800) / 100) !== chunk[1]) console.warn(`mouth ${m.id} straddles two terrain chunks`);
  for (const h of holes) if (h.chunk[0] === chunk[0] && h.chunk[1] === chunk[1]) throw new Error(`mouths ${h.id} and ${m.id} share a terrain chunk`);
  holes.push({ id: m.id, chunk, origin: [ox, oy, oz], size: [nx * V, ny * V, nz * V], n: [nx, ny, nz], centre: [cx, cy, cz], area: n / 16, vol });
  log(`mouth ${m.id}: hole ${(n / 16).toFixed(1)} m² at (${cx.toFixed(1)}, ${cy.toFixed(1)}, ${cz.toFixed(1)}), block ${nx}×${ny}×${nz}`);
}
for (const g of plan.glows) if (g.kind === 'sky') lights.push({ x: g.x, y: g.y, z: g.z, r: 1, g: 1, b: 1, r0: 11, R: 60, sky: true, w: 0.5 });
// the bays along the passages: a torch in some, crystals or glowing mushrooms in the others
plan.bays.forEach((q, i) => {
  const lit = i % 5 < 2 && !plan.dark.some((d) => plan.paths.find((p) => p.id === d[0]).pts.some((a) => Math.hypot(a.x - q.x, a.z - q.z) < 6 && Math.abs(a.y - q.y) < 3 && d[1] === 0));
  let home = null;
  for (const p of plan.paths) for (const a of p.pts) if (Math.abs(a.y - q.y) < 3 && (!home || Math.hypot(a.x - q.x, a.z - q.z) < Math.hypot(home.x - q.x, home.z - q.z))) home = a;
  const l = Math.hypot(q.x - home.x, q.z - home.z), nx = (q.x - home.x) / l, nz = (q.z - home.z) / l;        // from the way into the bay
  const f = field.floorBelow(q.x, q.y + 1.4, q.z, 4);
  if (Number.isNaN(f)) return;
  if (lit && addTorch(q.x, f + 2.1, q.z, nz * 0.8 - nx * 0.6, -nx * 0.8 - nz * 0.6)) return;
  const hue = [0.5, 0.74, 0.44, 0.58, 0.9, 0.12][i % 6], d = field.ray(q.x, f + 0.6, q.z, nx, 0, nz, 6, 0.02), cx = q.x + nx * (d - 0.35), cz = q.z + nz * (d - 0.35), [r, g, b] = hsl(hue, 0.78, 0.6);
  if (i % 5 === 4) {
    let n = 0;
    for (let k = 0; k < 34; k++) { const a = rnd() * 6.283, e = Math.sqrt(rnd()), x = q.x + Math.cos(a) * e * q.rx * 0.9 + nx * 0.4, z = q.z + Math.sin(a) * e * q.rz * 0.9 + nz * 0.4, y = field.floorBelow(x, q.y + 1.2, z, 3); if (Number.isNaN(y) || near(x, y, z, 1.5) || waterOver(x, y, z)) continue; fungi.push([x, y - 0.02, z, 0.1 + rnd() * rnd() * 0.34, hue + (rnd() - 0.5) * 0.06]); n++; }
    if (n) lights.push({ x: q.x, y: f + 0.7, z: q.z, r: r * 3.4, g: g * 3.4, b: b * 3.4, r0: 1.2, R: 9 });
    return;
  }
  for (let k = 0; k < 9; k++) {
    const x = cx + (rnd() - 0.5) * 2.2 * -nz + (rnd() - 0.7) * nx * 0.7, z = cz + (rnd() - 0.5) * 2.2 * nx + (rnd() - 0.7) * nz * 0.7, y = field.floorBelow(x, q.y + 1.2, z, 3);
    if (Number.isNaN(y)) continue;
    field.normal(x, y, z, Nn);
    crystals.push([x - Nn.x * 0.06, y - 0.08, z - Nn.z * 0.06, k ? 0.16 + rnd() * 0.36 : 0.75, hue + (rnd() - 0.5) * 0.05, Nn.x * 0.8 - nx * 0.25, Nn.y, Nn.z * 0.8 - nz * 0.25]);
  }
  lights.push({ x: cx - nx * 0.7, y: f + 1.0, z: cz - nz * 0.7, r: r * 5, g: g * 5, b: b * 5, r0: 1.5, R: 11 });
});
// pockets of small crystals in the walls of the long stairs
const geodes = [];
for (const G of plan.geodes) {
  let side = 1;
  for (const a of along(G.path, 0.5)) {
    if (a.s < G.from + geodes.filter((g) => g.path === G.path).length * G.every) continue;
    side = -side;
    const nx = a.tz * side, nz = -a.tx * side, y0 = a.y + 1.5, d = field.ray(a.x, y0, a.z, nx, 0, nz, 6, 0.02);
    if (d > 5 || d < 1.5 || torches.some((t) => Math.hypot(t[0] - a.x - nx * d, t[2] - a.z - nz * d) < 2.2 && Math.abs(t[1] - y0) < 3)) continue;
    const [r, g, b] = hsl(G.hue, 0.78, 0.6);
    geodes.push({ path: G.path, x: a.x + nx * d, y: y0, z: a.z + nz * d });
    for (let k = 0, n = 6 + Math.floor(rnd() * 4); k < n; k++) {
      const off = (rnd() + rnd() - 1) * 1.1, up = (rnd() + rnd() - 1) * 0.8, ox = a.x + a.tx * off, oz = a.z + a.tz * off, t = field.ray(ox, y0 + up, oz, nx, 0, nz, 6, 0.02);
      if (t > 5.5) continue;
      const x = ox + nx * t, y = y0 + up, z = oz + nz * t;
      field.normal(x, y, z, Nn);
      crystals.push([x - Nn.x * 0.05, y - Nn.y * 0.05, z - Nn.z * 0.05, (0.12 + rnd() * 0.24) * (1 - 0.4 * Math.abs(off)), G.hue + (rnd() - 0.5) * 0.05, Nn.x, Nn.y, Nn.z]);
    }
    lights.push({ x: a.x + nx * (d - 0.55), y: y0, z: a.z + nz * (d - 0.55), r: r * 2.6, g: g * 2.6, b: b * 2.6, r0: 1, R: 8 });
  }
}
/** Points every `step` metres along a path: position, direction (level), metres from its start, on the real floor. */
function along(id, step) {
  const pts = plan.paths.find((p) => p.id === id).pts, out = [];
  let s = 0, next = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), lh = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    for (; next <= s + l; next += step) {
      const k = (next - s) / l, x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k, f = field.floorBelow(x, a.y + (b.y - a.y) * k + 1.4, z, 5);
      if (!Number.isNaN(f)) out.push({ x, y: f, z, tx: (b.x - a.x) / lh, tz: (b.z - a.z) / lh, s: next, r: a.r + (b.r - a.r) * k, h: a.h + (b.h - a.h) * k });
    }
    s += l;
  }
  return out;
}
log(`${beams.length} giant crystals, ${fungi.length} mushrooms, ${geodes.length} crystal pockets`);
log(`${torches.length} torches, ${crystals.length} crystals, ${worms.length} glow-worms, ${lights.length} lights`);

// lights by 16 m cell
const lightGrid = new Map();
for (const L of lights) {
  for (let a = Math.floor((L.x - L.R) / 16); a <= Math.floor((L.x + L.R) / 16); a++) for (let b = Math.floor((L.z - L.R) / 16); b <= Math.floor((L.z + L.R) / 16); b++) {
    const key = a * 4096 + b;
    if (!lightGrid.has(key)) lightGrid.set(key, []);
    lightGrid.get(key).push(L);
  }
}
const N = { x: 0, y: 0, z: 0 };
/** Light arriving at a point of the rock with normal n: [r, g, b, sky, ao]. */
function shade(x, y, z, nx, ny, nz) {
  // how open the spot is
  let ao = 0;
  for (const d of [0.35, 0.9, 1.8]) ao += Math.max(0, Math.min(1, -field.sdf(x + nx * d, y + ny * d, z + nz * d) / d));
  ao = 0.25 + 0.75 * Math.min(1, ao / 2.4);
  let r = 0, g = 0, b = 0, sky = 0;
  const list = lightGrid.get(Math.floor(x / 16) * 4096 + Math.floor(z / 16));
  if (list) for (const L of list) {
    const dx = L.x - x, dy = L.y - y, dz = L.z - z, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > L.R * L.R) continue;
    const d = Math.sqrt(d2) || 1e-3, win = 1 - (d2 / (L.R * L.R)) ** 2;
    const att = (win * win) / (1 + d2 / (L.r0 * L.r0));
    if (att < 0.004) continue;
    const ndl = (nx * dx + ny * dy + nz * dz) / d;
    const ox = x + nx * 0.22, oy = y + ny * 0.22, oz = z + nz * 0.22;
    const free = d < 0.6 ? d : field.ray(ox, oy, oz, dx / d, dy / d, dz / d, d - 0.3, 0.03);
    const seen = free >= d - 0.34 ? 1 : 0;
    // direct light, wrapped a little round the form; plus a share that has bounced off the rest of the passage
    const k = att * (seen * Math.max(0, ndl * 0.8 + 0.2) + (seen ? 0.16 : 0.05));
    if (L.sky) sky += k * L.w * 3.2; else { r += L.r * k; g += L.g * k; b += L.b * k; }
  }
  return [r * ao, g * ao, b * ao, Math.min(1, sky) * ao, ao];
}

// ---------------------------------------------------------------- the rock surface
const chunkSet = new Map();
const mark = (x0, x1, y0, y1, z0, z1) => {
  for (let a = Math.floor(x0 / CHUNK); a <= Math.floor(x1 / CHUNK); a++) for (let b = Math.floor(y0 / CHUNK); b <= Math.floor(y1 / CHUNK); b++) for (let c = Math.floor(z0 / CHUNK); c <= Math.floor(z1 / CHUNK); c++) chunkSet.set(`${a},${b},${c}`, [a, b, c]);
};
for (const t of plan.tubes) { const r = Math.max(t.ra, t.rb) + 2.5, up = t.round ? r : Math.max(t.ha, t.hb) + 2.5; mark(Math.min(t.ax, t.bx) - r, Math.max(t.ax, t.bx) + r, Math.min(t.ay, t.by) - 2.5, Math.max(t.ay, t.by) + up, Math.min(t.az, t.bz) - r, Math.max(t.az, t.bz) + r); }
for (const q of plan.rooms) { const r = Math.max(q.rx, q.rz) + 2.5; mark(q.x - r, q.x + r, q.y - 2.5, q.y + q.h + 2.5, q.z - r, q.z + r); }

const M = C + 2, M2 = M * M;                 // samples per side: corners -1..C
const D = new Float32Array(M * M * M);
const CI = new Int32Array((C + 1) ** 3);     // vertex of each cell -1..C-1
const chunks = [];
let totalV = 0, totalT = 0, rawT = 0;
const KEEP = 0.5;                 // share of the triangles kept
for (const [ca, cb, cc] of chunkSet.values()) {
  const bx = ca * C, by = cb * C, bz = cc * C;               // corner indices of the chunk's origin
  // coarse pass first: skip the fine samples where the rock or the air is far
  let near = false;
  const G = 4, NG = C / G + 3, coarse = new Float32Array(NG ** 3);
  for (let k = 0; k < NG; k++) for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) {
    const d = field.sdf((bx + (i - 1) * G) * S, (by + (j - 1) * G) * S, (bz + (k - 1) * G) * S);
    coarse[(k * NG + j) * NG + i] = d;
    if (Math.abs(d) < G * S * 1.8) near = true;
  }
  if (!near) continue;
  for (let k = 0; k < M; k++) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const gi = Math.floor((i - 1) / G) + 1, gj = Math.floor((j - 1) / G) + 1, gk = Math.floor((k - 1) / G) + 1;
    let far = true, v = 0;
    for (let c = 0; c < 8 && far; c++) { v = coarse[((gk + (c >> 2)) * NG + gj + ((c >> 1) & 1)) * NG + gi + (c & 1)]; if (Math.abs(v) < G * S * 1.8) far = false; }
    D[(k * M + j) * M + i] = far ? v : field.sdf((bx + i - 1) * S, (by + j - 1) * S, (bz + k - 1) * S);
  }
  // one vertex in every cell the surface passes through
  const P = [], CM = C + 1;
  CI.fill(-1);
  for (let k = 0; k < CM; k++) for (let j = 0; j < CM; j++) for (let i = 0; i < CM; i++) {
    const o = (k * M + j) * M + i;
    const d = [D[o], D[o + 1], D[o + M], D[o + M + 1], D[o + M2], D[o + M2 + 1], D[o + M2 + M], D[o + M2 + M + 1]];
    let mask = 0;
    for (let c = 0; c < 8; c++) if (d[c] < 0) mask |= 1 << c;
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let c = 0; c < 8; c++) for (const ax of [1, 2, 4]) {
      if (c & ax) continue;
      const e = c | ax;
      if ((d[c] < 0) === (d[e] < 0)) continue;
      const t = d[c] / (d[c] - d[e]);
      sx += (c & 1) + (ax === 1 ? t : 0); sy += ((c >> 1) & 1) + (ax === 2 ? t : 0); sz += ((c >> 2) & 1) + (ax === 4 ? t : 0); n++;
    }
    CI[(k * CM + j) * CM + i] = P.length / 3;
    P.push((bx + i - 1 + sx / n) * S, (by + j - 1 + sy / n) * S, (bz + k - 1 + sz / n) * S);
  }
  // quads round every grid edge that crosses the surface (edges that start at this chunk's own corners)
  const quads = [];
  const cell = (i, j, k) => CI[((k + 1) * CM + j + 1) * CM + i + 1];
  for (let k = 0; k < C; k++) for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
    const o = ((k + 1) * M + j + 1) * M + i + 1, s0 = D[o] < 0;
    if ((D[o + 1] < 0) !== s0) quads.push(cell(i, j - 1, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i, j - 1, k));
    if ((D[o + M] < 0) !== s0) quads.push(cell(i - 1, j, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i - 1, j, k));
    if ((D[o + M2] < 0) !== s0) quads.push(cell(i - 1, j - 1, k), cell(i, j - 1, k), cell(i, j, k), cell(i - 1, j, k));
  }
  // keep what lies under the ground; number the vertices that are used
  const used = new Map(), pos = [], nrm = [], col = [], idx = [];
  const vert = (v) => {
    let n = used.get(v);
    if (n !== undefined) return n;
    n = pos.length / 3; used.set(v, n);
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
    field.normal(x, y, z, N);
    pos.push(x, y, z); nrm.push(N.x, N.y, N.z);
    col.push(...shade(x, y, z, N.x, N.y, N.z));
    return n;
  };
  for (let q = 0; q < quads.length; q += 4) {
    const a = quads[q], b = quads[q + 1], c = quads[q + 2], d = quads[q + 3];
    if (a < 0 || b < 0 || c < 0 || d < 0) continue;
    let out = 0;
    for (const v of [a, b, c, d]) if (P[v * 3 + 1] > heightAt(P[v * 3], P[v * 3 + 2]) + 1.4) out++;
    if (out === 4) continue;
    const ia = vert(a), ib = vert(b), ic = vert(c), id = vert(d);
    // facing the air
    const ux = pos[ic * 3] - pos[ia * 3], uy = pos[ic * 3 + 1] - pos[ia * 3 + 1], uz = pos[ic * 3 + 2] - pos[ia * 3 + 2];
    const vx = pos[id * 3] - pos[ib * 3], vy = pos[id * 3 + 1] - pos[ib * 3 + 1], vz = pos[id * 3 + 2] - pos[ib * 3 + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const dot = fx * (nrm[ia * 3] + nrm[ic * 3]) + fy * (nrm[ia * 3 + 1] + nrm[ic * 3 + 1]) + fz * (nrm[ia * 3 + 2] + nrm[ic * 3 + 2]);
    // split along the shorter diagonal
    const ac = ux * ux + uy * uy + uz * uz, bd = vx * vx + vy * vy + vz * vz;
    if (dot > 0) { if (ac <= bd) idx.push(ia, ib, ic, ia, ic, id); else idx.push(ia, ib, id, ib, ic, id); }
    else if (ac <= bd) idx.push(ia, ic, ib, ia, id, ic); else idx.push(ia, id, ib, ib, id, ic);
  }
  if (!idx.length) continue;
  rawT += idx.length / 3;
  // fewer triangles where the rock is plain; the rim of each chunk stays as it is, so neighbours still meet
  const [slim] = MeshoptSimplifier.simplify(new Uint32Array(idx), new Float32Array(pos), 3, Math.floor(idx.length * KEEP / 3) * 3, 0.07, ['LockBorder', 'ErrorAbsolute']);
  const [remap, nv] = MeshoptEncoder.reorderMesh(slim, true, true);
  if (nv > 65535) throw new Error('chunk too large for 16 bit indices');
  const pos2 = new Array(nv * 3), nrm2 = new Array(nv * 3), col2 = new Array(nv * 5);
  for (let v = 0; v < remap.length; v++) {
    const t = remap[v];
    if (t === 0xffffffff) continue;
    for (let a = 0; a < 3; a++) { pos2[t * 3 + a] = pos[v * 3 + a]; nrm2[t * 3 + a] = nrm[v * 3 + a]; }
    for (let a = 0; a < 5; a++) col2[t * 5 + a] = col[v * 5 + a];
  }
  chunks.push({ origin: [ca * CHUNK, cb * CHUNK, cc * CHUNK], pos: pos2, nrm: nrm2, col: col2, idx: Array.from(slim) });
  totalV += nv; totalT += slim.length / 3;
}
log(`${chunks.length} chunks, ${totalV} vertices, ${totalT} triangles (of ${rawT} meshed)`);

// ---------------------------------------------------------------- ladders: find the edge and the floor below it
const ladders = [];
for (const L of plan.ladders) {
  const [dx, dz] = L.dir, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
  if (L.shaft) {
    const tube = plan.tubes.find((t) => t.round && Math.hypot(t.ax - L.top[0], t.az - L.top[2]) < 1);
    const lx = tube.ax + ux * (tube.ra - 0.42), lz = tube.az + uz * (tube.ra - 0.42);
    const foot = field.floorBelow(lx, tube.ay + 3, lz, 60);
    const ex = tube.ax + ux * (tube.rb + 1.5), ez = tube.az + uz * (tube.rb + 1.5), ey = heightAt(ex, ez);
    ladders.push({ id: L.id, foot: [lx, foot, lz], head: [lx, ey + 0.05, lz], exit: [ex, ey, ez], side: Math.atan2(-uz, -ux) });
    log(`ladder ${L.id}: ${(ey - foot).toFixed(1)} m up the shaft`);
    continue;
  }
  const top = field.floorBelow(L.top[0], L.top[1] + 1.4, L.top[2], 4);
  if (Number.isNaN(top)) throw new Error(`ladder ${L.id}: its top is in the rock`);
  // the floor at a point, looked for from the height of the upper floor downwards
  const floorAt = (x, z) => { for (let y = top + 1.2; y > top - 60; y -= 0.8) if (field.sdf(x, y, z) < -0.05) return field.floorBelow(x, y, z, 80); return NaN; };
  let s = 0, lip = NaN;
  for (; s < 9; s += 0.1) { const f = floorAt(L.top[0] + ux * s, L.top[2] + uz * s), g = floorAt(L.top[0] + ux * (s + 0.3), L.top[2] + uz * (s + 0.3)); if (Number.isNaN(f) || Number.isNaN(g) || g < f - 0.8) { lip = s; break; } }
  if (Number.isNaN(lip)) throw new Error(`ladder ${L.id}: no edge found`);
  // on down the step until the floor levels out
  let fy = NaN;
  for (s = lip + 0.3; s < lip + 8; s += 0.1) {
    const f = floorAt(L.top[0] + ux * s, L.top[2] + uz * s), g = floorAt(L.top[0] + ux * (s + 0.35), L.top[2] + uz * (s + 0.35));
    if (Number.isNaN(f) || Number.isNaN(g)) continue;          // a face too steep to say where the floor is
    if (f - g < 0.12 && f < top - 2) { fy = f; break; }
  }
  if (Number.isNaN(fy)) throw new Error(`ladder ${L.id}: no floor found below the edge`);
  const fx = L.top[0] + ux * (s + 0.15), fz = L.top[2] + uz * (s + 0.15);
  const hx = L.top[0] + ux * (lip + 0.1), hz = L.top[2] + uz * (lip + 0.1), ex = L.top[0] + ux * (lip - 0.9), ez = L.top[2] + uz * (lip - 0.9);
  const hy = floorAt(L.top[0] + ux * (lip - 0.2), L.top[2] + uz * (lip - 0.2));
  ladders.push({ id: L.id, foot: [fx, floorAt(fx, fz), fz], head: [hx, hy + 0.03, hz], exit: [ex, floorAt(ex, ez), ez] });
  log(`ladder ${L.id}: ${(hy - fy).toFixed(1)} m, edge ${lip.toFixed(1)} m from its top, foot ${(s - lip).toFixed(1)} m out`);
}

// ---------------------------------------------------------------- where the old pictures are: a middle on the wall, facing into the passage
const murals = [];
for (const M of plan.murals) {
  let best = null;
  for (const a of along(M.path, 0.5)) {
    if (Math.abs(a.s - M.at) > 9) continue;
    for (const side of [1, -1]) {
      const nx = a.tz * side, nz = -a.tx * side, y = a.y + 1.75;
      let lo = 99, hi = -99, ok = true;
      for (let u = -1; u <= 1 && ok; u += 0.5) for (const v of [-0.8, 0, 0.8]) { const ox = a.x - nz * u * M.w * 0.5, oz = a.z + nx * u * M.w * 0.5; if (field.sdf(ox, y + v, oz) > -0.3) { ok = false; break; } const t = field.ray(ox, y + v, oz, nx, 0, nz, 7, 0.02); if (t > 6.5) { ok = false; break; } lo = Math.min(lo, t); hi = Math.max(hi, t); }
      if (!ok) continue;
      const near = Math.min(9, ...torches.map((t) => Math.hypot(t[0] - a.x - nx * lo, t[1] - y, t[2] - a.z - nz * lo)));
      const score = (hi - lo) + Math.abs(near - 3.6) * 0.18 + (side === M.side ? 0 : 0.1) + (near < M.w / 2 + 0.4 ? 3 : 0) + Math.abs(a.s - M.at) * 0.02;
      if (!best || score < best.score) best = { score, x: a.x + nx * lo, y, z: a.z + nz * lo, nx: -nx, nz: -nz, w: M.w, picture: M.picture, depth: hi - lo };
    }
  }
  if (!best) throw new Error(`no wall for the picture on ${M.path}`);
  log(`picture ${M.picture} on ${M.path} at (${best.x.toFixed(1)}, ${best.y.toFixed(1)}, ${best.z.toFixed(1)}), wall uneven by ${best.depth.toFixed(2)} m`);
  murals.push(best);
}

// ---------------------------------------------------------------- what grows and lies in the passages (drawn as instances; formtable.ts says what is solid)
const forms = [];             // [model, x, y, z, hangs, yaw, width, height, depth]
{
  const pick = (a) => a[Math.floor(rnd() * a.length)], R = (a, b) => a + (b - a) * rnd();
  // ---- where nothing may stand: on the way, in the way of ladders, signs, torches, crystals, mushrooms
  const ways = new Map();
  for (const p of plan.paths) for (let i = 1; i < p.pts.length; i++) {
    const a = p.pts[i - 1], b = p.pts[i], seg = [a.x, a.y, a.z, b.x, b.y, b.z];
    for (let u = Math.floor((Math.min(a.x, b.x) - 8) / 8); u <= Math.floor((Math.max(a.x, b.x) + 8) / 8); u++) for (let v = Math.floor((Math.min(a.z, b.z) - 8) / 8); v <= Math.floor((Math.max(a.z, b.z) + 8) / 8); v++) { const k = u * 4096 + v; if (!ways.has(k)) ways.set(k, []); ways.get(k).push(seg); }
  }
  /** Level distance to the nearest path whose floor is about at height y. */
  const way = (x, y, z) => {
    let d = 99;
    for (const [ax, ay, az, bx, by, bz] of ways.get(Math.floor(x / 8) * 4096 + Math.floor(z / 8)) ?? []) {
      const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
      if (Math.abs(ay + (by - ay) * t - y) < 2.6) d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t));
    }
    return d;
  };
  const inCrystal = (x, y0, y1, z, r) => {
    for (const b of beams) if (Math.hypot(b[0] - x, b[2] - z) < b[6] + r + 1) for (let s = 0; s <= b[6]; s += 0.3) if (Math.hypot(b[0] + b[3] * s - x, b[2] + b[5] * s - z) < b[7] + r + 0.12 && b[1] + b[4] * s > y0 - b[7] - 0.1 && b[1] + b[4] * s < y1 + b[7] + 0.1) return true;
    return crystals.some((c) => Math.hypot(c[0] - x, c[2] - z) < c[3] * 1.1 + r && c[1] > y0 - c[3] && c[1] < y1 + c[3]);
  };
  const busy = (x, y0, y1, z, r) => {
    if (heightAt(x, z) < y1 + 0.8) return true;
    for (const t of torches) if (Math.hypot(t[0] - x, t[2] - z) < r + 0.55 && t[1] + 1.6 > y0 && t[1] - 0.5 < y1) return true;
    for (const L of ladders) if (Math.hypot(L.foot[0] - x, L.foot[2] - z) < r + 1.5 && L.foot[1] - 1 < y1 && L.head[1] + 2.4 > y0) return true;
    for (const L of ladders) if (Math.hypot(L.exit[0] - x, L.exit[2] - z) < r + 1.4 && Math.abs(L.exit[1] - y0) < 3) return true;
    for (const m of fungi) if (Math.hypot(m[0] - x, m[2] - z) < r + 0.2 && m[1] > y0 - 0.6 && m[1] < y1) return true;
    for (const c of plan.clear) if (Math.hypot(c[0] - x, c[2] - z) < r + 1.25 && y0 < c[1] + 2 && y1 > c[1] - 0.5) return true;
    for (const M of murals) if (Math.hypot(M.x - x, M.z - z) < M.w / 2 + r + 0.3 && y1 > M.y - 1.4 && y0 < M.y + 1.4) return true;
    if (Math.hypot(x - plan.fall.x, z - plan.fall.z) < r + 2 && y1 > plan.fall.level && y0 < plan.fall.level + 14) return true;
    return inCrystal(x, y0, y1, z, r);
  };
  // things that must not grow into each other
  const taken = new Map();
  const clash = (x, y0, y1, z, r) => { for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (const t of taken.get((Math.floor(x / 4) + u) * 4096 + Math.floor(z / 4) + v) ?? []) if (Math.hypot(t[0] - x, t[3] - z) < t[4] + r && t[1] < y1 && t[2] > y0) return true; return false; };
  const take = (x, y0, y1, z, r) => { const k = Math.floor(x / 4) * 4096 + Math.floor(z / 4); if (!taken.has(k)) taken.set(k, []); taken.get(k).push([x, y0, y1, z, r]); };

  // ---- one of each. (x, z): where; y: a height in the air there, about a metre above the floor
  const hang = (x, y, z, len, w, small) => {
    if (field.sdf(x, y, z) > -0.1) return null;
    const c = field.ceilAbove(x, y, z, 40), f = field.floorBelow(x, y, z, 40);
    if (Number.isNaN(c) || heightAt(x, z) < c + 1) return null;
    let top = c, low = c;
    for (let k = 0; k < 4; k++) { const q = field.ceilAbove(x + [1, -1, 0, 0][k] * w * 0.6, Math.min(y, c - 0.4), z + [0, 0, 1, -1][k] * w * 0.6, 40); if (Number.isNaN(q)) continue; top = Math.max(top, q); low = Math.min(low, q); }
    if (top - low > Math.max(0.25, len * 0.6)) return null;
    top += 0.04;
    const free = way(x, y - 1, z) < 1.25 + w ? 2.45 : 1.1;
    len = Math.min(len, top - (Number.isNaN(f) ? y - 1 : f) - free);
    if (len < 0.22 || busy(x, top - len, top, z, w * 0.6)) return null;
    forms.push([pick(small || len < 0.55 ? FORM.stalactiteSmall : FORM.stalactite), x, top, z, 1, rnd() * 6.283, w, len, w]);
    return { top, len, f };
  };
  const mite = (x, y, z, len, w) => {
    const f = field.floorBelow(x, y, z, 6);
    if (Number.isNaN(f) || way(x, f, z) < 1.1 + w) return false;
    const c = field.ceilAbove(x, f + 0.3, z, 40);
    len = Math.min(len, c - f - 0.7);
    field.normal(x, f, z, N);
    if (N.y < 0.7 || !(len > 0.22) || busy(x, f, f + len, z, w) || clash(x, f, f + len, z, w * 0.7)) return false;
    forms.push([pick(FORM.stalagmite), x, f - 0.06 - w * 0.3 * Math.sqrt(1 - N.y * N.y), z, 0, rnd() * 6.283, w, len, w]); take(x, f, f + len, z, w * 0.7);
    return true;
  };
  const group = (x, y, z, big) => {
    const w0 = R(0.16, 0.3) * big, n = 4 + Math.floor(rnd() * 8), spread = R(0.35, 0.95) * Math.sqrt(big), first = hang(x, y, z, R(0.9, 2.3) * big, w0, false);
    if (!first) return;
    for (let k = 0; k < n; k++) { const a = rnd() * 6.283, d = w0 * 0.8 + Math.sqrt(rnd()) * spread, near = 1 - d / (spread + w0) * 0.65; hang(x + Math.cos(a) * d, y, z + Math.sin(a) * d, first.len * near * R(0.25, 0.85), w0 * R(0.28, 0.62), rnd() < 0.55); }
    // what drips builds up below
    if (!Number.isNaN(first.f) && rnd() < 0.7) mite(x, y, z, Math.min(first.len * R(0.35, 0.8), 2.2 * big), w0 * R(0.9, 1.5));
  };
  const column = (x, y, z, w) => {
    const f = field.floorBelow(x, y, z, 6), c = field.ceilAbove(x, y, z, 20), h = c - f;
    if (!(h > 1.3 && h < 11) || heightAt(x, z) < c + 1) return false;
    w *= 0.75 + h * 0.09;
    if (way(x, f, z) < 1.2 + w * 0.6 || busy(x, f, c, z, w) || clash(x, f, c, z, w)) return false;
    let y0 = f, y1 = c;
    for (let k = 0; k < 6; k++) { const px = x + Math.cos(k * 1.047) * w * 1.05, pz = z + Math.sin(k * 1.047) * w * 1.05; if (field.sdf(px, y, pz) > -0.05) continue; const g = field.floorBelow(px, y, pz, 6), q = field.ceilAbove(px, y, pz, 20); if (!Number.isNaN(g)) y0 = Math.min(y0, g); if (!Number.isNaN(q)) y1 = Math.max(y1, q); }
    if (y1 - y0 > h + 1.1) return false;
    for (let k = 0; k < 8; k++) { const px = x + Math.cos(k * 0.785) * w * 0.95, pz = z + Math.sin(k * 0.785) * w * 0.95; if (field.sdf(px, y0 - 0.05, pz) < 0 || field.sdf(px, y1 + 0.05, pz) < 0) return false; }
    forms.push([pick(FORM.column), x, y0 - 0.06, z, 0, rnd() * 6.283, w, y1 - y0 + 0.12, w]); take(x, f, c, z, w);
    // a couple of slighter ones keep it company
    for (let k = 0; k < 3; k++) { const a = rnd() * 6.283, d = w * R(1.3, 2.2), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (field.sdf(X, y, Z) < -0.15) { hang(X, y, Z, R(0.4, 1.4), w * R(0.25, 0.4), rnd() < 0.4); mite(X, y, Z, R(0.3, 0.9), w * R(0.35, 0.55)); } }
    return true;
  };
  const straws = (x, y, z, w, len) => {
    if (field.sdf(x, y, z) > -0.1) return;
    const c = field.ceilAbove(x, y, z, 40); if (Number.isNaN(c) || heightAt(x, z) < c + 1) return;
    let top = c, low = c; for (let k = 0; k < 6; k++) { const q = field.ceilAbove(x + Math.cos(k * 1.047) * w * 0.85, c - 0.35, z + Math.sin(k * 1.047) * w * 0.85, 5); if (Number.isNaN(q)) return; top = Math.max(top, q); low = Math.min(low, q); }
    if (top - low > 0.45) return;
    const f = field.floorBelow(x, y, z, 40); len = Math.min(len + top - low, top - (Number.isNaN(f) ? y : f) - 2.35);
    if (len < 0.35 || busy(x, top - len, top, z, w) || clash(x, top - len, top, z, w * 0.8)) return;
    forms.push([FORM.straws[0], x, top + 0.02, z, 1, rnd() * 6.283, w, len, w]); take(x, top - len, top, z, w * 0.8);
  };
  /** (x, y, z) in the air, (nx, nz) level towards a wall */
  const curtain = (x, y, z, nx, nz, w, h) => {
    // where the roof comes down to meet the wall
    const d = field.ray(x, y + 1.2, z, nx, 0, nz, 9, 0.02); if (d > 8.5 || d < 1) return;
    const ix = x + nx * (d - w * 0.95), iz = z + nz * (d - w * 0.95), c = field.ceilAbove(ix, y + 0.6, iz, 14);
    if (Number.isNaN(c) || heightAt(ix, iz) < c + 1) return;
    const mx = ix + nx * w * 0.5, mz = iz + nz * w * 0.5, f = field.floorBelow(ix, y + 0.6, iz, 14), wy = way(ix, f, iz);
    if (Number.isNaN(f)) return;
    h = Math.min(h, (c - f) * 0.8);
    const inner = c - 0.3 * h - f, mid = c - 0.55 * h - f;          // height of the hem above the floor, at its free end and half way
    let top = c; for (const u of [0.15, 0.35, 0.6, 0.85]) { const px = ix + nx * w * u, pz = iz + nz * w * u; if (field.sdf(px, c - 0.35, pz) > -0.05) continue; const q = field.ceilAbove(px, c - 0.35, pz, 5); if (!Number.isNaN(q)) top = Math.max(top, q); }
    if (top - c > 0.4) return;
    h += top - c;
    if (h < 0.8 || inner < 1.9 || (mid < 2.1 && wy < 1.5 - w * 0.5) || (inner < 2.2 && wy < 1.3) || busy(mx, c - h, c, mz, w * 0.55) || clash(mx, c - h, c, mz, w * 0.5)) return;
    for (let u = 0; u <= 1; u += 0.1) if (field.sdf(ix + nx * w * u, top + 0.08, iz + nz * w * u) < 0) return;        // its upper edge must be in the rock
    // local +x runs out of the wall: (cos yaw, -sin yaw) = -(nx, nz)
    forms.push([pick(FORM.curtain), mx, top + 0.1, mz, 1, Math.atan2(nz, -nx), w, h + 0.1, Math.min(1, w)]); take(mx, c - h, c, mz, w * 0.35);
  };
  const hugWall = (x, z, nx, nz, w, h, f, d) => {
    const wall = [];
    for (let v = 0; v < 4; v++) for (let u = -1; u <= 1; u++) {
      // local +x is (-nz, nx) turned to face out of the wall: yaw = atan2(-nx, -nz)
      const ox = x - nz * u * w * 0.8, oz = z + nx * u * w * 0.8, oy = f + 0.15 + (h - 0.2) * v / 3 + (v ? 0 : 0.3);
      if (field.sdf(ox, oy, oz) > -0.05) { if (v > 1) { wall.push(NaN); continue; } return null; }
      wall.push(field.ray(ox, oy, oz, nx, 0, nz, 12, 0.02) - d);
    }
    return wall;
  };
  const flow = (x, y, z, nx, nz, w, h, dep) => {
    const d = field.ray(x, y, z, nx, 0, nz, 9, 0.02); if (d > 8.5) return;
    let f = 1e9; for (const o of [0.35, 0.8, 1.3]) for (const u of [-0.7, 0, 0.7]) { const px = x + nx * (d - o) - nz * u * w, pz = z + nz * (d - o) + nx * u * w; if (field.sdf(px, y, pz) > -0.05) continue; const g = field.floorBelow(px, y, pz, 4); if (!Number.isNaN(g)) f = Math.min(f, g); }
    if (f > 1e8 || f < y - 2.4) return;
    // the wall behind it, at 3 places across and 4 up
    const px = x + nx * d, pz = z + nz * d;
    let wall = [];
    for (let go = 0; go < 6; go++, h *= 0.86) { wall = hugWall(x, z, nx, nz, w, h, f, d); if (!wall || !wall.some(Number.isNaN)) break; }
    if (!wall || h < 1 || wall.some(Number.isNaN)) return;
    if (wall.some((q) => Math.abs(q) > 1.5) || [0, 3, 6].some((r) => Math.abs(wall[r] - wall[r + 1]) > 0.9 || Math.abs(wall[r + 2] - wall[r + 1]) > 0.9)) return;
    const out = dep * 0.8 - Math.min(...wall.slice(0, 6));
    if (way(px - nx * out, f, pz - nz * out) < 1.05 || busy(px, f, f + h, pz, w * 0.75) || clash(px, f, f + h, pz, w * 0.8)) return;
    forms.push([pick(FORM.flow), px, f - 0.15, pz, 0, Math.atan2(-nx, -nz), w, h + 0.15, dep]); take(px, f, f + h, pz, w * 0.8);
  };
  const pool = (x, y, z, w) => {
    const f = field.floorBelow(x, y, z, 4); if (Number.isNaN(f) || waterOver(x, f - 0.1, z) || way(x, f, z) < 0.7 + w * 0.75) return;
    let hi = f, lo = f; for (let k = 0; k < 10; k++) { const r = w * (k % 2 ? 0.95 : 0.5), a = k * 0.628; if (field.sdf(x + Math.cos(a) * r, y, z + Math.sin(a) * r) > 0) continue; const g = field.floorBelow(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 4); if (Number.isNaN(g)) return; hi = Math.max(hi, g); lo = Math.min(lo, g); }
    if (hi - lo > 0.17 || busy(x, lo, hi + 0.3, z, w) || clash(x, lo, hi + 0.3, z, w)) return;
    forms.push([pick(FORM.pool), x, (hi + lo) / 2 - 0.02, z, 0, rnd() * 6.283, w, 0.07 + (hi - lo) * 0.6, w]); take(x, lo - 0.2, hi + 0.3, z, w);
  };
  const rock = (x, y, z, w) => {
    const f = field.floorBelow(x, y, z, 6); if (Number.isNaN(f) || way(x, f, z) < 1.1 + w || busy(x, f, f + w, z, w) || clash(x, f, f + w, z, w * 0.8)) return;
    forms.push([pick(FORM.rock), x, f - w * 0.22, z, 0, rnd() * 6.283, w, w * R(0.8, 1.1), w * R(0.8, 1.2)]); take(x, f, f + w, z, w * 0.8);
  };
  const rubble = (x, y, z, w) => {
    const f = field.floorBelow(x, y, z, 6); if (Number.isNaN(f) || waterOver(x, f, z) || way(x, f, z) < 0.55 + w) return;
    let hi = f, lo = f; for (let k = 0; k < 6; k++) { const px = x + Math.cos(k * 1.047) * w * 0.8, pz = z + Math.sin(k * 1.047) * w * 0.8; if (field.sdf(px, y, pz) > 0) continue; const g = field.floorBelow(px, y, pz, 5); if (!Number.isNaN(g)) { hi = Math.max(hi, g); lo = Math.min(lo, g); } }
    if (hi - lo > w * 0.45 || busy(x, f, f + 0.3, z, w) || clash(x, f, f + 0.3, z, w * 0.8)) return;
    forms.push([FORM.rubble[0], x, (hi + lo) / 2 - 0.02, z, 0, rnd() * 6.283, w, w * 0.8, w]); take(x, f, f + 0.3, z, w * 0.7);
  };
  const roots = (x, y, z, w, len) => {
    if (field.sdf(x, y, z) > -0.1) return;
    const c = field.ceilAbove(x, y, z, 10), f = field.floorBelow(x, y, z, 6), g = heightAt(x, z);
    if (Number.isNaN(c) || Number.isNaN(f) || g < c + 0.35) return;
    len = Math.min(len, c - f - (way(x, f, z) < 1.2 ? 2.15 : 1)); if (len < 0.5 || busy(x, c - len, c - 1.3, z, 0.4) || clash(x, c - len, c, z, w * 0.4)) return;
    forms.push([pick(FORM.roots), x, c + 0.22, z, 1, rnd() * 6.283, w, len + 0.22, w]); take(x, c - len, c, z, w * 0.4);
  };

  // ---- the bays: a small scene in each
  for (const q of plan.bays) {
    const y = q.y + 1.3, c = Math.cos(q.yaw), s = Math.sin(q.yaw), spot = (r) => { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r; return [q.x + (Math.cos(a) * c * q.rx - Math.sin(a) * s * q.rz) * d, q.z + (Math.cos(a) * s * q.rx + Math.sin(a) * c * q.rz) * d]; };
    const kind = rnd();
    if (kind < 0.4) for (let k = 0, n = 0; k < 14 && n < 2; k++) { const [x, z] = spot(0.75); if (column(x, y, z, R(0.45, 0.8))) n++; }
    else if (kind < 0.65) for (let k = 0; k < 6; k++) { const [x, z] = spot(0.35); pool(x, y, z, R(0.8, 1.3)); }
    for (let k = 0; k < 16; k++) { const a = rnd() * 6.283; if (k < 11) flow(q.x, y, q.z, Math.cos(a), Math.sin(a), R(1.1, 2.1), Math.min(q.h * 0.8, R(2.4, 4.2)), R(0.8, 1.4)); else curtain(q.x, y, q.z, Math.cos(a), Math.sin(a), R(0.9, 1.7), R(1.6, 3)); }
    for (let k = 0; k < 7; k++) { const [x, z] = spot(0.85); group(x, y, z, R(0.8, 1.5)); }
    for (let k = 0; k < 9; k++) { const [x, z] = spot(0.95), w = R(0.2, 0.46); mite(x, y, z, w * R(2.2, 4.4), w); }
    for (let k = 0; k < 2; k++) { const [x, z] = spot(0.6); straws(x, y, z, R(0.5, 0.9), R(0.6, 1.5)); }
    for (let k = 0; k < 3; k++) { const [x, z] = spot(0.95); if (k) rubble(x, y, z, R(0.4, 0.8)); else rock(x, y, z, R(0.25, 0.55)); }
  }
  // ---- along the passages, each with its own character (plan.dress)
  const STEP = 0.5;
  for (const T of plan.dress) for (const a of along(T.path, STEP)) {
    if (a.s < T.from || a.s > T.to || heightAt(a.x, a.z) < a.y + 3) continue;
    const y = a.y + 1.2, sx = a.tz, sz = -a.tx, half = [1, -1].map((k) => Math.min(8, field.ray(a.x, y, a.z, sx * k, 0, sz * k, 9, 0.05)));
    const across = (lo, hi) => { const k = rnd() < 0.5 ? 0 : 1, d = half[k] * (lo + (hi - lo) * rnd()) * (k ? -1 : 1), j = (rnd() - 0.5) * STEP; return [a.x + sx * d + a.tx * j, a.z + sz * d + a.tz * j]; };
    const times = (n, fn) => { const m = n * STEP / 10; if (rnd() < m) fn(); }, tall = Math.min(1.6, 0.75 + a.h / 14);
    const drift = 0.45 + 1.1 * noise2(a.x * 0.09 + 40, a.z * 0.09 + 11);        // thick in some places, thin in others
    times(T.column * 3, () => { const [x, z] = across(0.6, 0.95); column(x, y, z, R(0.38, 0.72)); });
    times(T.flow * 6, () => { const k = rnd() < 0.5 ? 1 : -1; flow(a.x, y, a.z, sx * k, sz * k, R(0.9, 2.2), R(1.8, 3.4) * tall, R(0.9, 1.5)); });
    times(T.curtain * 2.2, () => { const k = rnd() < 0.5 ? 1 : -1; for (let i = 0, n = 1 + Math.floor(rnd() * 3); i < n; i++) curtain(a.x + a.tx * i * 0.85, y, a.z + a.tz * i * 0.85, sx * k, sz * k, R(0.7, 1.7), R(1.2, 2.6) * tall); });
    times(T.pool * 3, () => { const [x, z] = across(0.45, 0.8); pool(x, y, z, R(0.55, 1.05)); });
    times(T.hang * drift * 2.4, () => { const [x, z] = across(0, 0.85); group(x, y, z, R(0.7, 1.6) * tall); });
    times(T.straws * drift * 1.6, () => { const [x, z] = across(0, 0.7); straws(x, y, z, R(0.35, 0.75), R(0.5, 1.3)); });
    times(T.mite * 3.4, () => { const [x, z] = across(0.55, 0.95); const w = R(0.16, 0.42); if (mite(x, y, z, w * R(2.2, 4.2), w)) for (let i = 0; i < 3; i++) mite(x + R(-0.7, 0.7), y, z + R(-0.7, 0.7), w * R(1, 2.2), w * R(0.4, 0.7)); });
    times(T.rock * 2, () => { const [x, z] = across(0.65, 0.98); rock(x, y, z, R(0.18, 0.5) * (rnd() < 0.15 ? 1.6 : 1)); });
    times(T.rubble * 2, () => { const [x, z] = across(0.55, 0.92); rubble(x, y, z, R(0.45, 0.95)); });
    // near the open air the forest's roots come through
    if (plan.mouths.some((m) => !m.shaft && m.id !== 'tide' && Math.hypot(m.x - a.x, m.z - a.z) < 26) && heightAt(a.x, a.z) - a.y - a.h < 9) times(9, () => { const [x, z] = across(0, 0.9); roots(x, y, z, R(0.5, 1.1), R(0.8, 2.4)); });
  }
  // ---- and in the halls
  for (const q of plan.rooms) {
    if (plan.bays.includes(q)) continue;
    const n = Math.round(q.rx * q.rz), big = Math.min(2, 0.8 + q.h / 12), at = (r0, r1) => { const an = rnd() * 6.283, r = Math.sqrt(r0 * r0 + (r1 * r1 - r0 * r0) * rnd()); return [q.x + Math.cos(an) * r * q.rx, q.z + Math.sin(an) * r * q.rz, an]; }, y = q.y + 1.4;
    const crystal = plan.crystalRooms.some((c) => Math.hypot(c.x - q.x, c.z - q.z) < 5);
    for (let k = 0; k < n * 0.42; k++) { const [x, z] = at(0, 1); group(x, y, z, R(0.6, 1.3) * big * (crystal ? 0.6 : 1)); }
    for (let k = 0; k < n * 0.06; k++) { const [x, z] = at(0.6, 1); column(x, y, z, R(0.45, 0.8)); }
    for (let k = 0; k < n * 0.14; k++) { const [x, z] = at(0.45, 1); const w = R(0.18, 0.5); mite(x, y, z, w * R(2, 4), w); }
    for (let k = 0; k < n * 0.12; k++) { const [x, z] = at(0, 0.9); straws(x, y, z, R(0.5, 0.95), R(0.7, 1.8)); }
    for (let k = 0; k < n * 0.08; k++) { const [x, z] = at(0.5, 0.95); pool(x, y, z, R(0.6, 1.2)); rock(...((p) => [p[0], y, p[1]])(at(0.7, 1)), R(0.2, 0.6)); rubble(...((p) => [p[0], y, p[1]])(at(0.6, 1)), R(0.5, 1)); }
    for (let k = 0; k < 10 + n * 0.1; k++) { const a = rnd() * 6.283; flow(q.x, y, q.z, Math.cos(a), Math.sin(a), R(1, 2.2), R(2, 4) * Math.sqrt(big), R(0.7, 1.3)); const b = rnd() * 6.283; curtain(q.x, y, q.z, Math.cos(b), Math.sin(b), R(0.9, 2), R(1.6, 3.4) * Math.sqrt(big)); }
  }
}
// loose stones lie on the slope they came to rest on: how it runs there (rise per metre along x and z), and as high as it is
const leans = [];
for (const F of forms) if (FORM.rock.includes(F[0]) || FORM.rubble.includes(F[0])) {
  const [m, x, y, z, , , w] = F, rock = FORM.rock.includes(m), from = y + (rock ? w * 0.22 : 0), R = w * (rock ? 0.6 : 0.75), P = [];
  for (let k = 0; k < 12; k++) {
    const a = k * 0.5236, dx = Math.cos(a) * R, dz = Math.sin(a) * R;
    for (const up of [0.9, 0.5, 0.2, 1.4]) if (field.sdf(x + dx, from + up, z + dz) < -0.03) { const g = field.floorBelow(x + dx, from + up, z + dz, 4); if (!Number.isNaN(g) && Math.abs(g - from) < R * 1.6) P.push([dx, g - from, dz]); break; }
  }
  // the plane through them, by least squares, through the middle's own height
  let xx = 1e-6, zz = 1e-6, xz = 0, xy = 0, zy = 0; for (const [a, b, c] of P) { xx += a * a; zz += c * c; xz += a * c; xy += a * b; zy += c * b; }
  const det = xx * zz - xz * xz, few = P.length < 5 || det < 1e-7; let gx = few ? 0 : (xy * zz - zy * xz) / det, gz = few ? 0 : (zy * xx - xy * xz) / det;
  const s = Math.hypot(gx, gz), k = s > 0.8 ? 0.8 / s : 1; gx *= k; gz *= k;
  let under = 0; for (const [a, b, c] of P) under = Math.min(under, b - a * gx - c * gz);        // where the ground falls away more than that it sinks in a little
  F[2] = y + Math.max(under * 0.7, -w * 0.35); leans.push(gx, gz);
}
// each takes the light of the spot it stands in, and which side it comes from
for (const F of forms) {
  const up = F[4] ? -1 : 1, r = FORM.column.includes(F[0]) ? F[6] * 0.55 : Math.min(F[6], 0.5) * 0.5, wall = FORM.flow.includes(F[0]), ox = wall ? Math.sin(F[5]) * F[8] * 0.7 : 0, oz = wall ? Math.cos(F[5]) * F[8] * 0.7 : 0;
  const side = [0, 0, 0, 0], sum = [0, 0, 0, 0], end = [0, 0];
  for (const [e, t] of [[0, 0.2], [1, 0.8]]) for (const [k, nx, nz] of [[0, 1, 0], [1, -1, 0], [2, 0, 1], [3, 0, -1]]) {
    const y = F[2] + up * (Math.max(F[7] * t, F[4] ? 0.25 : 0.3)), c = shade(F[1] + ox + nx * r, y, F[3] + oz + nz * r, nx * 0.96, up * 0.28, nz * 0.96), a = Math.max(c[4], 0.3);
    for (let i = 0; i < 4; i++) sum[i] += c[i] / a / 8;
    const l = (c[0] * 0.3 + c[1] * 0.5 + c[2] * 0.2 + c[3] * 0.6) / a; side[k] += l; end[e] += l;
  }
  const mean = (side[0] + side[1] + side[2] + side[3]) / 4 + 1e-5;
  F.push(sum[0], sum[1], sum[2], Math.min(1, sum[3]), ...side.map((v) => Math.min(3.2, v / mean)), wall ? 1 : Math.max(0.25, Math.min(4, (end[1] + 1e-4) / (end[0] + 1e-4))));
  if (F.length !== FORM_STRIDE) throw new Error('form entry of the wrong length');
}
// how the rock runs behind each flow of stone, and the light on it, so that its edges lie on the wall and go over into it
const skinDepth = [], skinLight = [];
{
  const { COLS, ROWS, FLOORS, SPAN, LOW, HIGH, STEP } = SKIN;
  let gaps = 0, steps = 0;
  for (const F of forms) if (FORM.flow.includes(F[0])) {
    // out: the direction from the wall into the passage; across: local +x
    const [, x, y, z, , yaw, w, h] = F, ox = Math.sin(yaw), oz = Math.cos(yaw), ax = oz, az = -ox, wide = (2 * SPAN * w) / (COLS - 1), tall = ((HIGH - LOW) * h) / (ROWS - 1);
    const D = new Array(COLS * ROWS).fill(NaN), at = (i, j) => [x + ax * (i * wide - SPAN * w), y + LOW * h + j * tall, z + az * (i * wide - SPAN * w)];
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      const [px, py, pz] = at(i, j);
      for (const s of [1.5, 1.1, 0.75, 0.45, 0.2, 2]) if (field.sdf(px + ox * s, py, pz + oz * s) < -0.06) { D[j * COLS + i] = field.ray(px + ox * s, py, pz + oz * s, -ox, 0, -oz, 4, 0.012) - s; break; }
    }
    // where there is no air in front (under the floor, over the roof, round a corner) it goes on as it does beside
    for (let go = 0; go < COLS + ROWS && D.some(Number.isNaN); go++) { const E = D.slice(); for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) if (Number.isNaN(D[j * COLS + i])) { const near = [[i, j + 1], [i, j - 1], [i - 1, j], [i + 1, j]].filter(([a, b]) => a >= 0 && b >= 0 && a < COLS && b < ROWS).map(([a, b]) => D[b * COLS + a]).filter((v) => !Number.isNaN(v)); if (near.length) { E[j * COLS + i] = near.reduce((a, b) => a + b) / near.length; if (!go) gaps++; } } D.splice(0, D.length, ...E); }
    // and it does not drop into holes in the wall more steeply than stone runs
    for (let go = 0; go < 24; go++) for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) for (const [a, b, l] of [[i - 1, j, wide], [i + 1, j, wide], [i, j - 1, tall], [i, j + 1, tall]]) if (a >= 0 && b >= 0 && a < COLS && b < ROWS && D[j * COLS + i] > D[b * COLS + a] + l * 2.2 + 1e-4) { D[j * COLS + i] = D[b * COLS + a] + l * 2.2; if (!go) steps++; }
    const light = [];
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      const [px, py, pz] = at(i, j), d = D[j * COLS + i] - 0.03, qx = px - ox * d, qz = pz - oz * d, qy = Math.max(py, y + 0.3), E = 0.06;
      let nx = field.sdf(qx - E, qy, qz) - field.sdf(qx + E, qy, qz), ny = field.sdf(qx, qy - E, qz) - field.sdf(qx, qy + E, qz), nz = field.sdf(qx, qy, qz - E) - field.sdf(qx, qy, qz + E);
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (nx * ox + nz * oz < 0) { nx = ox; ny = 0; nz = oz; }
      const c = shade(qx, qy, qz, nx, ny, nz);
      light.push(...[0, 1, 2].map((a) => Math.min(255, Math.round(Math.sqrt(Math.min(1, c[a] / 8)) * 255))), Math.round(c[3] * 255));
    }
    const low = Math.round((0.12 - LOW) * (ROWS - 1) / (HIGH - LOW)), floor = [];
    for (let k = 0; k < FLOORS; k++) for (let i = 0; i < COLS; i++) {
      const [px, , pz] = at(i, low), d = D[low * COLS + i], s = (k + 1) * STEP, qx = px + ox * (s - d), qz = pz + oz * (s - d);
      let g = NaN; for (const up of [1.2, 0.7, 0.35]) if (field.sdf(qx, y + up, qz) < -0.03) { g = field.floorBelow(qx, y + up, qz, 3); break; }
      floor.push(Number.isNaN(g) ? 0.15 : Math.max(-1, Math.min(1.2, g - y)));
    }
    skinDepth.push(...D.map((v) => Math.round(Math.max(-3, Math.min(3, v)) * 1000)), ...floor.map((v) => Math.round(v * 1000)));
    skinLight.push(...light, ...new Array(FLOORS * COLS * 4).fill(0));
  }
  log(`${skinLight.length / 4 / COLS / (ROWS + FLOORS)} flows on the wall, ${gaps} cells carried on, ${steps} softened`);
}
log(`${forms.length} forms: ${Object.entries(FORM).map(([k, m]) => `${k} ${forms.filter((f) => m.includes(f[0])).length}`).join(', ')}`);
// nobody may be stopped on the way: every path is walked with the solid ones in place
{
  const solid = new CaveField(plan.tubes, plan.rooms, plan.solids);
  for (const f of forms) for (const s of formSolids(f, 0)) solid.addSolid(s);
  let bad = 0;
  for (const p of plan.paths) for (const a of along(p.id, 0.4)) for (const h of [0.5, 1.1, 1.75]) if (solid.sdf(a.x, a.y + h, a.z) > -0.55 && field.sdf(a.x, a.y + h, a.z) < -0.6) { if (bad++ < 12) console.warn(`in the way on ${p.id} at ${a.s.toFixed(1)} m (${a.x.toFixed(1)}, ${a.y.toFixed(1)}, ${a.z.toFixed(1)}) +${h}`); }
  log(bad ? `${bad} places in the way` : 'the ways are clear');
}

// ---------------------------------------------------------------- write
const head = {
  version: 5, unit: UNIT, chunk: CHUNK,
  chunks: [], holes: [], torches: torches.flat().map((v) => +v.toFixed(3)), crystals: crystals.flat().map((v) => +v.toFixed(3)),
  beams: beams.flat().map((v) => +v.toFixed(3)), fungi: fungi.flat().map((v) => +v.toFixed(3)),
  worms: worms.flat().map((v) => +v.toFixed(2)), ladders,
  forms: forms.flatMap((f) => f.map((v, i) => +v.toFixed(i > 8 || i === 5 ? 2 : 3))), leans: leans.map((v) => +v.toFixed(2)), skins: null, murals: murals.flatMap((m) => [m.x, m.y, m.z, m.nx, m.nz, m.w, m.picture]).map((v) => +v.toFixed(3)),
  // what lights the air of the cave (not daylight): x, y, z, r, g, b, reach of full strength, reach
  lights: lights.filter((L) => !L.sky).flatMap((L) => [L.x, L.y, L.z, L.r, L.g, L.b, L.r0, L.R]).map((v) => +v.toFixed(2)),
};
const parts = [];
let off = 0;
const put = (arr) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); const at = off; parts.push(b); off += b.length; const pad = (4 - (off % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; } return at; };
for (const c of chunks) {
  const nv = c.pos.length / 3, P16 = new Int16Array(nv * 4), N8 = new Int8Array(nv * 4), C8 = new Uint8Array(nv * 4);
  for (let v = 0; v < nv; v++) {
    for (let a = 0; a < 3; a++) {
      P16[v * 4 + a] = Math.round((c.pos[v * 3 + a] - c.origin[a]) / UNIT);
      N8[v * 4 + a] = Math.round(c.nrm[v * 3 + a] * 127);
      C8[v * 4 + a] = Math.min(255, Math.round(Math.sqrt(Math.min(1, c.col[v * 5 + a] / 8)) * 255));      // light, up to 8, as a square root
    }
    P16[v * 4 + 3] = Math.round(c.col[v * 5 + 4] * 32767);        // how open the spot is
    N8[v * 4 + 3] = Math.round(c.col[v * 5 + 3] * 127);            // daylight
    C8[v * 4 + 3] = 255;
  }
  const enc = (arr, size) => { const e = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(arr.buffer), nv, size); return [put(e), e.length]; };
  const ei = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(new Uint16Array(c.idx).buffer), c.idx.length, 2);
  head.chunks.push({ o: c.origin, nv, ni: c.idx.length, p: enc(P16, 8), n: enc(N8, 4), c: enc(C8, 4), i: [put(ei), ei.length] });
}
for (const h of holes) head.holes.push({ id: h.id, chunk: h.chunk, origin: h.origin.map((v) => +v.toFixed(4)), size: h.size, n: h.n, centre: h.centre.map((v) => +v.toFixed(2)), area: +h.area.toFixed(1), v: put(h.vol) });
head.skins = { n: skinLight.length / 4, d: put(Int16Array.from(skinDepth)), l: put(Uint8Array.from(skinLight)) };
const json = Buffer.from(JSON.stringify(head));
const jsonPad = (4 - (json.length % 4)) % 4;
const lead = Buffer.alloc(8);
lead.writeUInt32LE(0x45564143, 0);            // "CAVE"
lead.writeUInt32LE(json.length, 4);
const raw = Buffer.concat([lead, json, Buffer.alloc(jsonPad), ...parts]);
const packed = zlib.gzipSync(raw, { level: 9 });
fs.writeFileSync(new URL('../../public/data/cave.dat', import.meta.url), packed);
log(`cave.dat ${(packed.length / 1024).toFixed(0)} KB (${(raw.length / 1024).toFixed(0)} KB unpacked)`);
