// usage: node tools/shots/near.mjs <type> <x> <z>  → nearest instances of a vegetation type
import fs from 'fs';
const w = JSON.parse(fs.readFileSync('public/data/world.json'));
const b = fs.readFileSync('public/data/veg.bin');
const f = new Float32Array(b.buffer, b.byteOffset, b.length / 4);
const [type, x, z] = [process.argv[2], +process.argv[3], +process.argv[4]];
const { offset, count } = w.veg[type];
const o = offset / 4, out = [];
for (let i = 0; i < count; i++) out.push([f[o + i * 4], f[o + i * 4 + 1], f[o + i * 4 + 3]]);
out.sort((a, c) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(c[0] - x, c[1] - z));
console.log(out.slice(0, 4).map((p) => p.map((v) => +v.toFixed(1)).join(',')).join('  '));
