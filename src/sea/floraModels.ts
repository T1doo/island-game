import type * as THREE from 'three';
import { Builder, mixRgb, rgb, type RGB, type V3 } from './geo';
import { cellRandom } from './noise';

// Everything that grows or sits on the sea bed, modelled in code: metres, y up, standing on the origin.
// Vertex colours are mostly light greys and whites: the species' colour comes from the instance (see SeaFlora.ts).

const W: RGB = [1, 1, 1];
const grey = (v: number): RGB => [v, v, v];

/** A tuft of sea grass: a dozen narrow blades bending outwards. */
export function seagrass(seed: number): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 1, 101);
  const base = rgb(0x2f5a2c), tip = rgb(0x9fd45a);
  for (let k = 0; k < 11; k++) {
    const a = r() * Math.PI * 2, d = 0.02 + r() * 0.13, h = 0.34 + r() * 0.5, w = 0.014 + r() * 0.012, lean = 0.12 + r() * 0.3;
    const ox = Math.cos(a) * d, oz = Math.sin(a) * d, sx = -Math.sin(a) * w, sz = Math.cos(a) * w;
    const L: V3[] = [], R: V3[] = [];
    for (let s = 0; s <= 4; s++) {
      const t = s / 4, out = lean * t * t * h, taper = 1 - 0.75 * t * t;
      const x = ox + Math.cos(a) * out, z = oz + Math.sin(a) * out, y = h * (t - 0.12 * t * t);
      L.push([x - sx * taper, y, z - sz * taper]); R.push([x + sx * taper, y, z + sz * taper]);
    }
    b.ribbon(L, R, (t) => mixRgb(base, tip, t * (0.7 + 0.3 * r())), (t) => t * t * 1.6, r() * 6);
  }
  return b.build();
}

/** A kelp plant: three stalks from one holdfast, each hung with long blades. Built 10 m tall; instances are scaled. */
export function kelp(seed: number): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 2, 102);
  const stalkLo = rgb(0x4a3d1c), stalkHi = rgb(0x8a7a2c), bladeLo = rgb(0x5a6420), bladeHi = rgb(0xa89a3a);
  for (let s = 0; s < 3; s++) {
    const H = s === 0 ? 10 : 6 + r() * 3.4, a0 = r() * 6.28, lean = 0.3 + r() * 0.5, ph = r() * 3;
    const at = (t: number): V3 => [Math.cos(a0) * (0.12 + lean * t * t) + 0.16 * Math.sin(t * 7 + ph), H * t, Math.sin(a0) * (0.12 + lean * t * t) + 0.16 * Math.cos(t * 6 + ph)];
    const path: V3[] = [];
    for (let k = 0; k <= 11; k++) path.push(at(k / 11));
    const sw = (t: number) => (t * H) / 10;
    b.tube(path, (t) => 0.05 - 0.028 * t, 5, (t) => mixRgb(stalkLo, stalkHi, t), sw, ph, false);
    // blades, alternating round the stalk; each hangs out and a little down from a small float
    const n = Math.round(H * 2.1);
    for (let k = 1; k <= n; k++) {
      const t = 0.08 + 0.9 * (k / n), p = at(t), a = k * 2.4 + a0, len = (0.75 + r() * 0.55) * (0.6 + 0.6 * Math.sin(Math.PI * Math.min(1, t * 1.15))), w = 0.085 + r() * 0.05;
      const dx = Math.cos(a), dz = Math.sin(a), L: V3[] = [], R: V3[] = [];
      for (let q = 0; q <= 3; q++) {
        const u = q / 3, out = len * u, y = p[1] + len * (0.34 * u - 0.5 * u * u), ww = w * Math.sin(Math.PI * (0.12 + 0.82 * u)) * 1.25;
        const cx = p[0] + dx * out, cz = p[2] + dz * out, twist = 0.5 * u;
        L.push([cx + dz * ww, y + ww * twist, cz - dx * ww]); R.push([cx - dz * ww, y - ww * twist, cz + dx * ww]);
      }
      const shade = 0.8 + 0.3 * r();
      b.ribbon(L, R, (u) => { const c = mixRgb(bladeLo, bladeHi, 0.25 + 0.6 * u + 0.25 * t); return [c[0] * shade, c[1] * shade, c[2] * shade]; }, (u) => sw(t) + 0.05 * u, ph + u01(k) * 0.6);
    }
  }
  // the holdfast: a knot of roots gripping the rock
  b.blob([0, 0.06, 0], [0.26, 0.12, 0.26], 8, () => stalkLo, (d) => 0.8 + 0.3 * Math.sin(d[0] * 9) * Math.cos(d[2] * 7));
  return b.build();
}
const u01 = (k: number) => (Math.sin(k * 12.9898) * 43758.5453) % 1;

/** Branching stony coral (staghorn): antlers that fork three times, pale at the growing tips. */
export function branchCoral(seed: number): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 3, 103);
  const grow = (p: V3, dir: V3, len: number, rad: number, depth: number) => {
    const bend: V3 = [dir[0] + (r() - 0.5) * 0.35, dir[1] + 0.12, dir[2] + (r() - 0.5) * 0.35];
    const bl = Math.hypot(...bend), mid: V3 = [p[0] + dir[0] * len * 0.5, p[1] + dir[1] * len * 0.5, p[2] + dir[2] * len * 0.5];
    const end: V3 = [mid[0] + (bend[0] / bl) * len * 0.5, mid[1] + (bend[1] / bl) * len * 0.5, mid[2] + (bend[2] / bl) * len * 0.5];
    const last = depth === 0;
    b.tube([p, mid, end], (t) => rad * (1 - (last ? 0.72 : 0.3) * t), 5, (t) => grey((last ? 0.8 + 0.5 * t : 0.62 + 0.2 * t) * (0.55 + 0.45 * Math.min(1, mid[1] / 0.35))), undefined, 0, last);
    if (last) return;
    const kids = depth === 3 ? 5 : r() < 0.5 ? 3 : 2, a0 = r() * 6.28;
    for (let k = 0; k < kids; k++) {
      const a = a0 + (k / kids) * 6.28 + (r() - 0.5) * 0.7, spread = 0.55 + r() * 0.45;
      const d: V3 = [bend[0] / bl + Math.cos(a) * spread, bend[1] / bl + 0.25, bend[2] / bl + Math.sin(a) * spread], dl = Math.hypot(...d);
      grow(end, [d[0] / dl, d[1] / dl, d[2] / dl], len * (0.78 + r() * 0.2), rad * 0.74, depth - 1);
    }
  };
  grow([0, -0.03, 0], [0, 1, 0], 0.17, 0.075, 3);
  return b.build();
}

/** A boulder of brain coral; its grooves are drawn by the material. */
export function brainCoral(seed: number): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 4, 104), p1 = r() * 6, p2 = r() * 6;
  b.blob([0, 0.1, 0], [0.55, 0.42, 0.5], 16, (d) => grey(0.5 + 0.5 * Math.max(0, d[1])), (d) => 1 + 0.1 * Math.sin(d[0] * 5 + p1) * Math.cos(d[2] * 4 + p2) + 0.06 * Math.sin(d[1] * 9 + p1), 0, 0, -0.3);
  return b.build();
}

/** Table coral: a wide plate on a short stem, edge turned up a little. */
export function tableCoral(seed: number): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 5, 105), seg = 22, R = 0.8, ph = r() * 6, tilt = (r() - 0.5) * 0.3;
  b.tube([[0, -0.05, 0], [0.02, 0.18, 0], [0, 0.34, 0.02]], (t) => 0.1 + 0.1 * t * t, 6, (t) => grey(0.42 + 0.2 * t), undefined, 0, false);
  const rim = (a: number) => R * (1 + 0.13 * Math.sin(a * 3 + ph) + 0.07 * Math.sin(a * 7 + ph * 2));
  const rings = [0.0, 0.35, 0.7, 0.92, 1.0], top: number[][] = [], bot: number[][] = [];
  rings.forEach((q, j) => {
    top.push([]); bot.push([]);
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * 6.283, rr = rim(a) * Math.max(q, 0.02), x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      const y = 0.36 + 0.1 * q * q + x * tilt + 0.02 * q * Math.sin(a * 5 + ph);
      top[j].push(b.vert([x, y, z], grey(0.74 + 0.3 * q), 0, 0));
      bot[j].push(b.vert([x * 0.96, y - 0.05 - 0.07 * (1 - q), z * 0.96], grey(0.3 + 0.12 * q), 0, 0));
    }
  });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) {
    const n = (i + 1) % seg;
    b.quad(top[j][i], top[j][n], top[j + 1][n], top[j + 1][i]);
    b.quad(bot[j][i], bot[j + 1][i], bot[j + 1][n], bot[j][n]);
  }
  const L = rings.length - 1;
  for (let i = 0; i < seg; i++) { const n = (i + 1) % seg; b.quad(top[L][i], top[L][n], bot[L][n], bot[L][i]); }
  return b.build();
}

/** A cluster of tube sponges: open pipes of different heights. */
export function tubeSponge(seed: number): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 6, 106), n = 4 + Math.floor(r() * 3);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 6.28 + r(), d = k === 0 ? 0 : 0.1 + r() * 0.1, h = 0.3 + r() * 0.5, rad = 0.055 + r() * 0.035, lx = Math.cos(a) * (0.05 + r() * 0.12), lz = Math.sin(a) * (0.05 + r() * 0.12);
    const x = Math.cos(a) * d, z = Math.sin(a) * d, path: V3[] = [];
    for (let s = 0; s <= 4; s++) { const t = s / 4; path.push([x + lx * t * t, h * t - 0.03, z + lz * t * t]); }
    b.tube(path, (t) => rad * (0.75 + 0.45 * t + (t > 0.9 ? 0.08 : 0)), 7, (t) => grey(0.5 + 0.55 * t), undefined, 0, false);
    // the dark inside of the mouth
    const top = path[4], rr = rad * 1.12, ring: V3[] = [[top[0], top[1] - 0.07, top[2]]];
    for (let s = 0; s <= 7; s++) { const q = (-s / 7) * 6.283; ring.push([top[0] + Math.cos(q) * rr, top[1] - 0.004, top[2] + Math.sin(q) * rr]); }
    b.fan(ring, (i) => grey(i === 0 ? 0.05 : 0.3));
  }
  return b.build();
}

/** A barrel sponge: a ribbed vase as tall as a child. */
export function barrelSponge(seed: number): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 7, 107), lean = (r() - 0.5) * 0.2;
  const path: V3[] = [];
  for (let s = 0; s <= 6; s++) { const t = s / 6; path.push([lean * t, t * 1.05 - 0.04, lean * 0.5 * t]); }
  b.tube(path, (t) => 0.2 + 0.26 * Math.sin(Math.PI * (0.1 + 0.62 * t)) + (t > 0.95 ? -0.03 : 0), 12, (t, a) => grey((0.45 + 0.4 * t) * (0.82 + 0.18 * Math.sin(a * 6.283 * 6))), undefined, 0, false);
  const top = path[6], ring: V3[] = [[top[0], top[1] - 0.45, top[2]]];
  for (let s = 0; s <= 12; s++) { const q = (-s / 12) * 6.283; ring.push([top[0] + Math.cos(q) * 0.36, top[1] - 0.01, top[2] + Math.sin(q) * 0.36]); }
  b.fan(ring, (i) => grey(i === 0 ? 0.03 : 0.32));
  return b.build();
}

/** A sea fan: a flat lace of branches standing across the current. */
export function seaFan(seed: number): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 8, 108);
  const grow = (x: number, y: number, ang: number, len: number, w: number, depth: number) => {
    const bend = (r() - 0.5) * 0.35, mx = x + Math.sin(ang) * len * 0.5, my = y + Math.cos(ang) * len * 0.5;
    const ex = mx + Math.sin(ang + bend) * len * 0.5, ey = my + Math.cos(ang + bend) * len * 0.5;
    const px = Math.cos(ang) * w, py = -Math.sin(ang) * w, tw = depth === 0 ? 0.35 : 0.7;
    const zz = (yy: number) => 0.04 * Math.sin(yy * 4 + x * 3);
    b.ribbon([[x - px, y - py, zz(y)], [mx - px * 0.85, my - py * 0.85, zz(my)], [ex - px * tw, ey - py * tw, zz(ey)]],
      [[x + px, y + py, zz(y)], [mx + px * 0.85, my + py * 0.85, zz(my)], [ex + px * tw, ey + py * tw, zz(ey)]],
      (t) => grey(0.55 + 0.5 * Math.min(1, (y + (ey - y) * t) / 1.1)), (t) => Math.pow(Math.max(0, y + (ey - y) * t), 1.5) * 0.9, 0);
    if (depth === 0) return;
    const kids = r() < 0.3 && depth > 1 ? 3 : 2;
    for (let k = 0; k < kids; k++) {
      const s = kids === 2 ? (k ? 1 : -1) : k - 1;
      grow(ex, ey, ang + bend + s * (0.34 + r() * 0.22), len * (0.74 + r() * 0.14), w * 0.7, depth - 1);
    }
  };
  grow(0, -0.03, 0, 0.3, 0.022, 5);
  return b.build();
}

/** Soft coral: a bunch of whips rising from one foot. */
export function seaWhips(seed: number): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 9, 109), n = 7 + Math.floor(r() * 5);
  for (let k = 0; k < n; k++) {
    const a = r() * 6.28, h = 0.5 + r() * 0.75, lean = 0.1 + r() * 0.32, ph = r() * 6, path: V3[] = [];
    for (let s = 0; s <= 5; s++) { const t = s / 5; path.push([Math.cos(a) * (0.04 + lean * t * t) + 0.03 * Math.sin(t * 9 + ph), h * t - 0.02, Math.sin(a) * (0.04 + lean * t * t) + 0.03 * Math.cos(t * 8 + ph)]); }
    b.tube(path, (t) => 0.022 - 0.012 * t, 4, (t) => grey(0.55 + 0.55 * t), (t) => t * t * 1.8, r());
  }
  return b.build();
}

/** A sea anemone: a stout column, a mouth, and rings of soft arms with pale knobs. Clownfish live in them. */
export function anemone(seed: number): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 10, 110);
  const foot = rgb(0x7a4a3a), disc = rgb(0xc9a27a);
  b.tube([[0, -0.04, 0], [0, 0.06, 0], [0, 0.13, 0]], (t) => 0.17 + 0.07 * t * t, 10, (t) => mixRgb(foot, disc, t * 0.5), undefined, 0, false);
  const ring: V3[] = [[0, 0.11, 0]];
  for (let s = 0; s <= 10; s++) { const q = (-s / 10) * 6.283; ring.push([Math.cos(q) * 0.24, 0.13, Math.sin(q) * 0.24]); }
  b.fan(ring, (i) => (i === 0 ? rgb(0x6a3a30) : disc));
  for (let ringNo = 0; ringNo < 4; ringNo++) {
    const count = 9 + ringNo * 5, rad = 0.07 + ringNo * 0.055;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * 6.283 + ringNo * 0.4 + r() * 0.2, len = 0.15 + r() * 0.09 + ringNo * 0.012, out = 0.25 + ringNo * 0.2 + r() * 0.15;
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad, dx = Math.cos(a) * out, dz = Math.sin(a) * out, ph = r();
      // a slim arm that ends in a pale round bulb
      const at = (q: number): V3 => [x + dx * len * q, 0.12 + len * (1.15 * q - (0.2 + out * 0.25) * q * q), z + dz * len * q];
      const R = [0.0125, 0.0105, 0.0085, 0.0115, 0.0125, 0.006];
      b.tube([0, 0.4, 0.78, 0.88, 0.96, 1].map(at), (t) => R[Math.round(t * 5)], 5, (t) => (t > 0.5 ? [1.25, 1.2, 1.1] : grey(0.55 + 0.5 * t)), (t) => [0, 0.4, 0.78, 0.88, 0.96, 1][Math.round(t * 5)], ph);
    }
  }
  return b.build();
}

/** A starfish lying on the bottom. */
export function starfish(): THREE.BufferGeometry {
  const b = new Builder(), n = 20;
  const c = b.vert([0, 0.034, 0], grey(1.0));
  const mid: number[] = [], rim: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283, arm = Math.pow(0.5 + 0.5 * Math.cos(a * 5), 1.6), R = 0.045 + 0.125 * arm;
    mid.push(b.vert([Math.cos(a) * R * 0.5, 0.026 + 0.008 * arm, Math.sin(a) * R * 0.5], grey(0.85 + 0.2 * arm)));
    rim.push(b.vert([Math.cos(a) * R, 0.003, Math.sin(a) * R], grey(0.6)));
  }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; b.tri(c, mid[j], mid[i]); b.quad(mid[i], mid[j], rim[j], rim[i]); }
  return b.build();
}

/** A sea urchin: a dark ball of spines. */
export function urchin(seed: number): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 12, 112);
  b.blob([0, 0.05, 0], [0.065, 0.05, 0.065], 8, (d) => grey(0.5 + 0.3 * d[1]));
  for (let k = 0; k < 30; k++) {
    const y = 1 - (k + 0.5) / 30 * 1.25, cr = Math.sqrt(Math.max(0, 1 - y * y)), a = k * 2.39996 + r() * 0.3, len = 0.09 + r() * 0.07;
    const d: V3 = [cr * Math.cos(a), y, cr * Math.sin(a)];
    b.tube([[d[0] * 0.05, 0.05 + d[1] * 0.04, d[2] * 0.05], [d[0] * (0.05 + len), 0.05 + d[1] * (0.04 + len), d[2] * (0.05 + len)]], (t) => 0.007 * (1 - t), 3, (t) => grey(0.55 + 0.6 * t), undefined, 0, false);
  }
  return b.build();
}

/** A giant clam: two fluted shells, the upper one free to open, and the bright mantle between them. */
export function giantClam(): THREE.BufferGeometry {
  const b = new Builder(), seg = 18, shell = rgb(0xcfc6b0), inner = rgb(0xeee6d6);
  const flute = (a: number) => 1 + 0.1 * Math.cos(a * 5);
  for (const up of [0, 1]) {
    const s = up ? 1 : -1, rings = [0.15, 0.55, 0.85, 1.0], idx: number[][] = [];
    const apex = b.vert([0, s * 0.2 + (up ? 0.06 : 0), -0.05], mixRgb(shell, [0.5, 0.48, 0.4], 0.4), up, 0);
    rings.forEach((q, j) => {
      idx.push([]);
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * 6.283, f = flute(a), x = Math.cos(a) * 0.42 * q * f, z = Math.sin(a) * 0.28 * q * f;
        const lip = 0.035 * Math.cos(a * 5) * q * q;
        const y = s * (0.2 * Math.cos(q * 1.45) + 0.012) + lip + (up ? 0.06 : 0);
        idx[j].push(b.vert([x, y, z], mixRgb(shell, [0.62, 0.6, 0.52], 0.5 * (0.5 + 0.5 * Math.cos(a * 5)) + 0.3 * (1 - q)), up, 0));
      }
    });
    for (let i = 0; i < seg; i++) {
      const n = (i + 1) % seg;
      if (up) b.tri(apex, idx[0][n], idx[0][i]); else b.tri(apex, idx[0][i], idx[0][n]);
      for (let j = 0; j < rings.length - 1; j++) { if (up) b.quad(idx[j][i], idx[j][n], idx[j + 1][n], idx[j + 1][i]); else b.quad(idx[j][i], idx[j + 1][i], idx[j + 1][n], idx[j][n]); }
    }
  }
  // the mantle: a wavy band of living colour just inside the lips, and the pale flesh below it
  const band: number[] = [], core: number[] = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * 6.283, f = flute(a);
    band.push(b.vert([Math.cos(a) * 0.38 * f, 0.045 + 0.02 * Math.cos(a * 5), Math.sin(a) * 0.25 * f], [0.2, 0.75 + 0.25 * Math.sin(a * 10), 1.45], 0.35, 0));
    core.push(b.vert([Math.cos(a) * 0.2, 0.0, Math.sin(a) * 0.12], inner, 0, 0));
  }
  const mid = b.vert([0, -0.03, 0], [0.9, 0.75, 0.6], 0, 0);
  for (let i = 0; i < seg; i++) { const n = (i + 1) % seg; b.quad(band[i], band[n], core[n], core[i]); b.tri(mid, core[i], core[n]); }
  // the pearl, seen when the shell stands open
  b.blob([0, 0.02, 0.02], [0.045, 0.045, 0.045], 8, (d) => [1.5 + 0.2 * d[1], 1.45 + 0.2 * d[1], 1.4 + 0.25 * d[1]]);
  return b.build();
}

/** A scallop shell lying open side down: a ribbed fan. */
export function scallop(): THREE.BufferGeometry {
  const b = new Builder(), n = 13;
  const hinge = b.vert([0, 0.012, -0.06], grey(0.8)), crown = b.vert([0, 0.04, 0.0], grey(1.05));
  const rim: number[] = [], mid: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = -1.25 + (i / (n - 1)) * 2.5, rib = i % 2 ? 1 : 0.78;
    mid.push(b.vert([Math.sin(a) * 0.05, 0.03 + 0.006 * rib, Math.cos(a) * 0.05 - 0.01], grey(0.85 + 0.25 * rib)));
    rim.push(b.vert([Math.sin(a) * 0.1, 0.002, Math.cos(a) * 0.1 - 0.02], grey(0.7 + 0.35 * rib)));
  }
  for (let i = 0; i < n - 1; i++) { b.tri(crown, mid[i], mid[i + 1]); b.quad(mid[i], rim[i], rim[i + 1], mid[i + 1]); }
  b.tri(hinge, mid[0], crown); b.tri(hinge, crown, mid[n - 1]); b.tri(hinge, rim[0], mid[0]); b.tri(hinge, mid[n - 1], rim[n - 1]);
  return b.build();
}

/** A spiral shell: a whorl that winds up to a point. */
export function spiralShell(): THREE.BufferGeometry {
  const b = new Builder(), path: V3[] = [], turns = 3.2, n = 22;
  for (let k = 0; k <= n; k++) { const t = k / n, a = t * turns * 6.283, R = 0.06 * (1 - t) ; path.push([Math.cos(a) * R, 0.035 + t * 0.11, Math.sin(a) * R]); }
  b.tube(path, (t) => 0.036 * (1 - t) + 0.004, 6, (t, a) => grey(0.8 + 0.3 * Math.sin(t * 40) * 0.5 + 0.2 * Math.sin(a * 6.283)));
  b.transform(0, { tiltX: 1.1, y: 0.02 });
  return b.build();
}

/** A low crust of coral: a few lumps grown together. It fills the rock between the bigger pieces. */
export function coralMound(seed: number): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 14, 114), n = 3 + Math.floor(r() * 3);
  for (let k = 0; k < n; k++) {
    const a = r() * 6.28, d = k ? 0.12 + r() * 0.2 : 0, R = 0.16 + r() * 0.16, p = r() * 6;
    b.blob([Math.cos(a) * d, R * 0.25, Math.sin(a) * d], [R, R * (0.55 + r() * 0.4), R], 12, (dd) => grey(0.55 + 0.55 * Math.max(0, dd[1])), (dd) => 1 + 0.13 * Math.sin(dd[0] * 5 + p) * Math.sin(dd[2] * 5.5 + p) + 0.06 * Math.sin(dd[1] * 7 + dd[0] * 4 + p), 0, 0, -0.35);
  }
  return b.build();
}

/** Finger coral: a clump of stubby upright fingers. */
export function fingerCoral(seed: number): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 15, 115), n = 9 + Math.floor(r() * 6);
  for (let k = 0; k < n; k++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 0.22, h = 0.16 + r() * 0.22, lean = 0.3 + r() * 0.5;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const Q = [0, 0.5, 0.84, 0.95, 1], R = [0.035, 0.045, 0.038, 0.027, 0.011];      // the last rings close in to a round tip
    b.tube(Q.map((q): V3 => [x + Math.cos(a) * h * lean * 0.6 * q, -0.03 * (1 - q) + h * q, z + Math.sin(a) * h * lean * 0.6 * q]), (t) => R[Math.round(t * 4)], 6, (t) => grey(0.5 + 0.7 * t));
  }
  return b.build();
}
