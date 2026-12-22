// Checks the cave layout against the island: rock cover, slopes, passages that come too close, the mouths.
//   node --experimental-strip-types tools/cave/check.mjs [-v] [--map out.png]
import fs from 'node:fs';
import { CaveField } from '../../src/cave/field.ts';
import { buildCavePlan } from '../../src/cave/plan.ts';
import { heightAt } from './terrain.mjs';

const plan = buildCavePlan();
const field = new CaveField(plan.tubes, plan.rooms, plan.solids);
const verbose = process.argv.includes('-v');
let total = 0, warn = 0;
const deg = (r) => (Math.atan(r) * 180 / Math.PI).toFixed(0);
for (const p of plan.paths) {
  let len = 0, maxSlope = 0, minCover = 1e9, coverAt = null, out = 0, narrow = 1e9, low = 1e9, lost = 0;
  for (let i = 0; i < p.pts.length; i++) {
    const a = p.pts[i];
    if (i) {
      const b = p.pts[i - 1], run = Math.hypot(a.x - b.x, a.z - b.z);
      len += Math.hypot(run, a.y - b.y);
      maxSlope = Math.max(maxSlope, Math.abs(a.y - b.y) / Math.max(run, 0.01));
    }
    const t = heightAt(a.x, a.z), cover = t - (a.y + a.h);
    if (t < a.y + 0.4) { out++; continue; }          // out in the open (beyond a mouth)
    if (cover < minCover) { minCover = cover; coverAt = a; }
    // what the walker finds: floor, headroom, width
    const f = field.floorBelow(a.x, a.y + 1.6, a.z, 6);
    if (Number.isNaN(f)) { lost++; continue; }
    const c = field.ceilAbove(a.x, f + 0.3, a.z);
    low = Math.min(low, c - f);
    if (verbose) console.log(`   ${p.id} ${i} (${a.x.toFixed(1)},${a.z.toFixed(1)}) y${a.y.toFixed(1)} floor ${f.toFixed(2)} head ${(c - f).toFixed(1)} cover ${cover.toFixed(1)}`);
  }
  total += len;
  const flags = [];
  if (maxSlope > 0.62) flags.push('STEEP');
  if (minCover < 3 && cover(p) ) flags.push('THIN');
  if (low < 2.6) flags.push('LOW');
  if (lost) flags.push(`LOST×${lost}`);
  if (flags.length) warn++;
  console.log(`${p.id.padEnd(12)} L${p.level} ${len.toFixed(0).padStart(4)} m  max slope ${deg(maxSlope)}°  least cover ${minCover.toFixed(1)}${coverAt ? ` at (${coverAt.x.toFixed(0)},${coverAt.z.toFixed(0)})` : ''}  headroom ≥ ${low.toFixed(1)}  ${out ? `${out} pts outside ` : ''}${flags.join(' ')}`);
}
function cover() { return true; }
console.log(`total ${total.toFixed(0)} m of passage, ${plan.tubes.length} tubes, ${plan.rooms.length} rooms`);

// passages of different paths that pass close to each other without being meant to meet
const close = new Map();
for (let i = 0; i < plan.paths.length; i++) for (let j = i + 1; j < plan.paths.length; j++) {
  const A = plan.paths[i], B = plan.paths[j];
  let best = 1e9, at = null;
  for (const a of A.pts) for (const b of B.pts) {
    const dh = Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r;
    const dv = a.y > b.y ? a.y - (b.y + b.h) : b.y - (a.y + a.h);       // rock between the upper floor and the lower roof
    const gap = Math.max(dh, dv);
    if (gap < best) { best = gap; at = [a, b]; }
  }
  if (best < 3 && best > -0.5 + 1e-9 === false) continue;
  if (best < 3) close.set(`${A.id}/${B.id}`, `${best.toFixed(1)} m of rock at (${at[0].x.toFixed(0)},${at[0].z.toFixed(0)}) y${at[0].y.toFixed(0)} / y${at[1].y.toFixed(0)}`);
}
for (const [k, v] of close) console.log('close:', k, v);

// the mouths: where the passage floor meets the open ground
for (const m of plan.mouths) {
  let pts = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let x = m.x - 12; x <= m.x + 12; x += 0.25) for (let z = m.z - 12; z <= m.z + 12; z += 0.25) {
    if (field.sdf(x, heightAt(x, z), z) < -0.12) { pts++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  }
  console.log(`mouth ${m.id.padEnd(6)} hole ${(pts / 16).toFixed(1)} m²  x ${x0.toFixed(1)}..${x1.toFixed(1)}  z ${z0.toFixed(1)}..${z1.toFixed(1)}  chunk ${Math.floor((m.x + 800) / 100)},${Math.floor((m.z + 800) / 100)}${pts ? '' : '  NO HOLE'}`);
}
// holes anywhere else: the cave must not break through the surface except at its mouths
let stray = 0;
for (const t of plan.tubes) for (let s = 0; s <= 1; s += 0.25) {
  const x = t.ax + (t.bx - t.ax) * s, z = t.az + (t.bz - t.az) * s;
  for (let a = 0; a < 6.28; a += 0.8) for (const r of [0, 2, 4]) {
    const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    if (field.sdf(px, heightAt(px, pz), pz) < 0.4 && !plan.mouths.some((m) => Math.hypot(m.x - px, m.z - pz) < 14)) { if (stray++ < 8) console.log(`STRAY hole near (${px.toFixed(0)},${pz.toFixed(0)}) ground ${heightAt(px, pz).toFixed(0)}`); }
  }
}
for (const q of plan.rooms) for (let a = 0; a < 6.28; a += 0.3) for (const r of [0, 0.5, 1]) {
  const px = q.x + Math.cos(a) * r * q.rx, pz = q.z + Math.sin(a) * r * q.rz, g = heightAt(px, pz);
  if (g < q.y + q.h + 2.5) { if (stray++ < 16) console.log(`THIN roof over room at (${q.x},${q.z}): ground ${g.toFixed(0)} roof ${(q.y + q.h).toFixed(0)}`); break; }
}
console.log(stray ? `${stray} stray samples` : 'no stray holes');

const mapArg = process.argv.indexOf('--map');
if (mapArg > 0) {
  const { PNG } = await import('pngjs');
  const X0 = -140, X1 = 250, Z0 = -390, Z1 = -55, S = 4, W = (X1 - X0) * S, Hh = (Z1 - Z0) * S;
  const png = new PNG({ width: W, height: Hh });
  const COL = [[40, 130, 220], [30, 170, 120], [230, 150, 30], [220, 60, 60], [160, 60, 200]];
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    const x = X0 + i / S, z = Z0 + j / S, g = heightAt(x, z), k = (j * W + i) * 4;
    let c = g <= 0 ? [150, 190, 220] : [Math.min(255, 215 - g * 0.45), Math.min(255, 220 - g * 0.5), Math.min(255, 200 - g * 0.5)];
    if (g > 0 && Math.floor(g / 20) !== Math.floor(heightAt(x + 0.5, z) / 20)) c = [150, 150, 140];
    png.data[k] = c[0]; png.data[k + 1] = c[1]; png.data[k + 2] = c[2]; png.data[k + 3] = 255;
  }
  // air at each level's typical height, drawn from the field itself (lowest level first)
  const order = plan.paths.slice().sort((a, b) => a.level - b.level);
  for (const p of order) for (const a of p.pts) {
    for (let dx = -a.r - 12; dx <= a.r + 12; dx += 1 / S) for (let dz = -a.r - 12; dz <= a.r + 12; dz += 1 / S) {
      const x = a.x + dx, z = a.z + dz;
      if (Math.hypot(dx, dz) > a.r + 12) continue;
      if (field.sdf(x, a.y + 1.2, z) > 0) continue;
      const i = Math.round((x - X0) * S), j = Math.round((z - Z0) * S);
      if (i < 0 || j < 0 || i >= W || j >= Hh) continue;
      const k = (j * W + i) * 4, c = COL[p.level];
      png.data[k] = c[0]; png.data[k + 1] = c[1]; png.data[k + 2] = c[2];
    }
  }
  fs.writeFileSync(process.argv[mapArg + 1], PNG.sync.write(png));
}
