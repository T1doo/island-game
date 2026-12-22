import type * as THREE from 'three';
import { Builder, mixRgb, rgb, type RGB, type V3 } from './geo';
import { cellRandom } from './noise';

// Everything that grows or sits on the sea bed, modelled in code: metres, y up, standing on the origin.
// Most come in two versions of the same shape: `fine` for the ones close to the diver, and a light one for the rest; both draw the
// same random numbers in the same order. Vertex colours are mostly light greys and whites: the species' colour comes from the instance (see SeaFlora.ts).

const grey = (v: number): RGB => [v, v, v];

const TAU = Math.PI * 2;
const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Points on a smooth curve through `p`, `per` steps between each pair. */
function curve(p: V3[], per: number): V3[] {
  const out: V3[] = [], g = (i: number) => p[Math.max(0, Math.min(p.length - 1, i))];
  for (let i = 0; i < p.length - 1; i++) for (let q = 0; q < per; q++) {
    const f = q / per, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2);
    out.push([0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)) as V3);
  }
  out.push(p[p.length - 1]);
  return out;
}
/** A hollow vessel: level rings one after another, up the outside, over the lip and down the inside. */
function vessel(b: Builder, sides: number, rings: { c: V3; r: number; v: number }[], rib: (a: number, j: number) => number = () => 1, tone: (a: number, j: number) => number = () => 1): void {
  b.sheet(rings.length, sides + 1, (j, i) => { const a = (-i / sides) * TAU, g = rings[j], k = g.r * rib(a, j); return b.vert([g.c[0] + Math.cos(a) * k, g.c[1], g.c[2] + Math.sin(a) * k], grey(g.v * tone(a, j))); }, false, true);
}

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
    for (let k = 0; k <= 22; k++) path.push(at(k / 22));
    const sw = (t: number) => (t * H) / 10;
    b.tube(path, (t) => 0.05 - 0.028 * t, 6, (t) => mixRgb(stalkLo, stalkHi, t), sw, ph, false);
    // blades, alternating round the stalk; each hangs out and a little down from a small float
    const n = Math.round(H * 2.1);
    for (let k = 1; k <= n; k++) {
      const t = 0.08 + 0.9 * (k / n), p = at(t), a = k * 2.4 + a0, len = (0.75 + r() * 0.55) * (0.6 + 0.6 * Math.sin(Math.PI * Math.min(1, t * 1.15))), w = 0.085 + r() * 0.05;
      const dx = Math.cos(a), dz = Math.sin(a), L: V3[] = [], R: V3[] = [];
      for (let q = 0; q <= 6; q++) {
        const u = q / 6, out = len * u, y = p[1] + len * (0.34 * u - 0.5 * u * u), ww = w * Math.sin(Math.PI * (0.12 + 0.82 * u)) * 1.25;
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

/** Branching stony coral (staghorn): antlers that fork three times, rough with little cups, pale at the growing tips. */
export function branchCoral(seed: number, fine = false): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 3, 103);
  const grow = (p: V3, dir: V3, len: number, rad: number, depth: number) => {
    const bend: V3 = [dir[0] + (r() - 0.5) * 0.35, dir[1] + 0.12, dir[2] + (r() - 0.5) * 0.35];
    const bl = Math.hypot(...bend), mid: V3 = [p[0] + dir[0] * len * 0.5, p[1] + dir[1] * len * 0.5, p[2] + dir[2] * len * 0.5];
    const end: V3 = [mid[0] + (bend[0] / bl) * len * 0.5, mid[1] + (bend[1] / bl) * len * 0.5, mid[2] + (bend[2] / bl) * len * 0.5];
    const last = depth === 0, start: V3 = depth === 3 ? p : [p[0] - dir[0] * rad * 0.5, p[1] - dir[1] * rad * 0.5, p[2] - dir[2] * rad * 0.5];      // rooted inside its parent
    const path = fine ? curve([start, mid, end], last ? 4 : 3) : [start, mid, end], tip: V3 = [end[0] + (bend[0] / bl) * rad * 0.35, end[1] + (bend[1] / bl) * rad * 0.35, end[2] + (bend[2] / bl) * rad * 0.35];
    if (last) path.push(tip);
    b.tube(path, (t) => { const e = last ? 1 - 0.5 * t : 1 - 0.27 * t; return rad * e * (last && t > 0.99 ? 0.35 : 1) * (depth === 3 ? (t < 0.2 ? 1.35 - 1.7 * t : 1) : t < 0.05 ? 0.55 : 1); }, fine ? 9 : 5,
      (t) => grey((last ? 0.74 + 0.62 * t * t : 0.6 + 0.16 * t) * (0.55 + 0.45 * Math.min(1, mid[1] / 0.35))), undefined, 0, last);
    if (last) return;
    b.blob(end, [rad * 0.8, rad * 0.8, rad * 0.8], fine ? 10 : 6, () => grey(0.74 * (0.55 + 0.45 * Math.min(1, mid[1] / 0.35))));      // the fork is a knob, so no edge shows
    const kids = depth === 3 ? 5 : r() < 0.5 ? 3 : 2, a0 = r() * 6.28;
    for (let k = 0; k < kids; k++) {
      const a = a0 + (k / kids) * 6.28 + (r() - 0.5) * 0.7, spread = 0.55 + r() * 0.45;
      const d: V3 = [bend[0] / bl + Math.cos(a) * spread, bend[1] / bl + 0.25, bend[2] / bl + Math.sin(a) * spread], dl = Math.hypot(...d);
      grow(end, [d[0] / dl, d[1] / dl, d[2] / dl], len * (0.78 + r() * 0.2), rad * 0.74, depth - 1);
    }
  };
  grow([0, -0.03, 0], [0, 1, 0], 0.17, 0.062, 3);
  return b.build();
}

/** A boulder of brain coral; its grooves are drawn by the material. */
export function brainCoral(seed: number, fine = false): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 4, 104), p1 = r() * 6, p2 = r() * 6;
  b.blob([0, 0.08, 0], [0.55, 0.42, 0.5], fine ? 44 : 20, (d) => grey(0.42 + 0.6 * ease(-0.3, 0.7, d[1])), (d) => 1 + 0.07 * Math.sin(d[0] * 4 + p1) * Math.cos(d[2] * 3.4 + p2) + 0.03 * Math.sin(d[1] * 7 + p1), 0, 0, -0.3);
  return b.build();
}

/** Table coral: a wide plate of short upright twigs on a stem, its edge turned up a little. */
export function tableCoral(seed: number, fine = false): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 5, 105), seg = fine ? 60 : 26, R = 0.8, ph = r() * 6, tilt = (r() - 0.5) * 0.3;
  const rim = (a: number) => R * (1 + 0.11 * Math.sin(a * 3 + ph) + 0.05 * Math.sin(a * 7 + ph * 2) + 0.022 * Math.sin(a * 17 + ph));
  const yAt = (x: number, q: number, a: number) => 0.36 + 0.1 * q * q + x * tilt + 0.02 * q * Math.sin(a * 5 + ph);
  // underside and stem in one sweep, then over the edge and in across the top
  const rows: [number, number, number][] = [[0.17, -0.42, 0.3], [0.13, -0.3, 0.36], [0.13, -0.2, 0.36], [0.2, -0.12, 0.34], [0.4, -0.085, 0.32], [0.75, -0.055, 0.36], [0.97, -0.035, 0.46], [1.0, -0.012, 0.9], [0.985, 0, 1.16], [0.9, 0, 1.04], [0.7, 0, 0.92], [0.45, 0, 0.82], [0.2, 0, 0.74], [0.002, 0, 0.7]];
  b.sheet(rows.length, seg + 1, (j, i) => {
    const [q, dy, v] = rows[j], a = (i / seg) * TAU, rr = (q < 0.21 && j < 5 ? q * R : rim(a) * q), x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    return b.vert([x, dy < -0.15 ? 0.36 + dy : yAt(x, q, a) + dy, z], grey(v * (fine ? 0.93 + 0.09 * Math.sin(a * 23 + ph + q * 6) : 1)));
  }, true, true);
  if (fine) for (let k = 0; k < 210; k++) {                         // the twigs
    const q = Math.sqrt((k + 0.5) / 210) * 0.99, a = k * 2.39996 + 0.12 * Math.sin(k * 7.3), rr = rim(a) * q, x = Math.cos(a) * rr, z = Math.sin(a) * rr, y = yAt(x, q, a), h = 0.034 + 0.03 * ((k * 0.618) % 1), out = 0.25 + 0.75 * q * q;
    b.tube([[x, y - 0.01, z], [x + Math.cos(a) * h * out * 0.6, y + h * 0.75, z + Math.sin(a) * h * out * 0.6], [x + Math.cos(a) * h * out * 0.8, y + h, z + Math.sin(a) * h * out * 0.8]], (t) => (t > 0.9 ? 0.006 : 0.015), 5, (t) => grey(0.66 + 0.2 * q + 0.55 * t));
  }
  return b.build();
}

/** A cluster of tube sponges: open pipes of different heights with round lips. */
export function tubeSponge(seed: number, fine = false): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 6, 106), n = 4 + Math.floor(r() * 3), sides = fine ? 20 : 9;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 6.28 + r(), d = k === 0 ? 0 : 0.1 + r() * 0.1, h = 0.3 + r() * 0.5, rad = 0.055 + r() * 0.035, lx = Math.cos(a) * (0.05 + r() * 0.12), lz = Math.sin(a) * (0.05 + r() * 0.12);
    const x = Math.cos(a) * d, z = Math.sin(a) * d, at = (t: number): V3 => [x + lx * t * t, h * t - 0.03, z + lz * t * t], rings: { c: V3; r: number; v: number }[] = [];
    const m = fine ? 9 : 4;
    for (let q = 0; q <= m; q++) { const t = (q / m) * 0.96; rings.push({ c: at(t), r: rad * (0.72 + 0.42 * t + 0.07 * Math.sin(t * 8 + k) + (t < 0.08 ? 0.25 : 0)), v: 0.42 + 0.55 * t }); }
    rings.push({ c: at(0.99), r: rad * 1.13, v: 1.12 }, { c: at(1.005), r: rad * 1.04, v: 1.2 }, { c: at(0.99), r: rad * 0.88, v: 0.85 }, { c: at(0.9), r: rad * 0.78, v: 0.3 }, { c: at(0.72), r: rad * 0.7, v: 0.07 }, { c: at(0.7), r: 0.002, v: 0.03 });
    vessel(b, sides, rings, fine ? (e, j) => 1 + (j < 9 ? 0.03 * Math.sin(e * 7 + j * 0.9 + k) : 0) : undefined);
  }
  return b.build();
}

/** A barrel sponge: a deeply ribbed vase as tall as a child. */
export function barrelSponge(seed: number, fine = false): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 7, 107), lean = (r() - 0.5) * 0.2, m = fine ? 14 : 6, rings: { c: V3; r: number; v: number }[] = [];
  const at = (t: number): V3 => [lean * t, t * 1.05 - 0.04, lean * 0.5 * t], girth = (t: number) => 0.2 + 0.26 * Math.sin(Math.PI * (0.1 + 0.62 * t));
  for (let k = 0; k <= m; k++) { const t = (k / m) * 0.97; rings.push({ c: at(t), r: girth(t), v: 0.42 + 0.45 * t }); }
  rings.push({ c: at(1), r: girth(1) - 0.02, v: 1.05 }, { c: at(1.005), r: girth(1) - 0.06, v: 1.0 }, { c: at(0.96), r: girth(1) - 0.1, v: 0.6 }, { c: at(0.75), r: 0.24, v: 0.16 }, { c: at(0.45), r: 0.13, v: 0.03 }, { c: at(0.44), r: 0.002, v: 0.02 });
  const N = 15, wave = (a: number, j: number) => Math.cos(a * N + Math.sin(j * 0.7) * 0.5);
  vessel(b, fine ? N * 5 : 16, rings, fine ? (a, j) => (j <= m + 1 ? 1 + 0.055 * wave(a, j) + 0.02 * Math.sin(j * 2.3 + a * 4) : 1) : undefined, fine ? (a, j) => (j <= m ? 0.82 + 0.2 * wave(a, j) : 1) : undefined);
  return b.build();
}

/** A sea fan: a flat lace of branches standing across the current. */
export function seaFan(seed: number, fine = false): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 8, 108);
  const grow = (x: number, y: number, ang: number, len: number, w: number, depth: number) => {
    const bend = (r() - 0.5) * 0.35, mx = x + Math.sin(ang) * len * 0.5, my = y + Math.cos(ang) * len * 0.5;
    const ex = mx + Math.sin(ang + bend) * len * 0.5, ey = my + Math.cos(ang + bend) * len * 0.5;
    const px = Math.cos(ang) * w, py = -Math.sin(ang) * w, tw = depth === 0 ? 0.35 : 0.7;
    const zz = (yy: number) => 0.04 * Math.sin(yy * 4 + x * 3), tone = (t: number) => grey(0.55 + 0.5 * Math.min(1, (y + (ey - y) * t) / 1.1)), free = (t: number) => Math.pow(Math.max(0, y + (ey - y) * t), 1.5) * 0.9;
    if (fine) {                                    // round twigs, with short side shoots that knit the lace together
      b.tube([[x, y, zz(y)], [mx, my, zz(my)], [ex, ey, zz(ey)]], (t) => w * (1 - (1 - tw) * t), depth > 3 ? 7 : 5, tone, free, 0, depth === 0);
      if (depth < 4) for (const [t, s] of [[0.35, 1], [0.7, -1]]) {
        const bx = x + (ex - x) * t, by = y + (ey - y) * t, l = 0.035 + 0.012 * depth, q = ang + s * 0.95;
        b.tube([[bx, by, zz(by)], [bx + Math.sin(q) * l, by + Math.cos(q) * l, zz(by)]], (u) => w * 0.5 * (1 - 0.5 * u), 4, () => tone(t), () => free(t), 0, false);
      }
    } else b.ribbon([[x - px, y - py, zz(y)], [mx - px * 0.85, my - py * 0.85, zz(my)], [ex - px * tw, ey - py * tw, zz(ey)]],
      [[x + px, y + py, zz(y)], [mx + px * 0.85, my + py * 0.85, zz(my)], [ex + px * tw, ey + py * tw, zz(ey)]], tone, free, 0);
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
export function seaWhips(seed: number, fine = false): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 9, 109), n = 7 + Math.floor(r() * 5);
  for (let k = 0; k < n; k++) {
    const a = r() * 6.28, h = 0.5 + r() * 0.75, lean = 0.1 + r() * 0.32, ph = r() * 6, path: V3[] = [];
    for (let s = 0; s <= 5; s++) { const t = s / 5; path.push([Math.cos(a) * (0.04 + lean * t * t) + 0.03 * Math.sin(t * 9 + ph), h * t - 0.02, Math.sin(a) * (0.04 + lean * t * t) + 0.03 * Math.cos(t * 8 + ph)]); }
    b.tube(fine ? curve(path, 4) : path, (t) => (0.022 - 0.012 * t) * (fine ? 1 + 0.12 * Math.sin(t * 70 + k) : 1), fine ? 7 : 4, (t) => grey((0.55 + 0.55 * t) * (fine ? 0.92 + 0.1 * Math.sin(t * 70 + k) : 1)), (t) => t * t * 1.8, r());
  }
  return b.build();
}

/** A sea anemone: a stout column, a mouth, and rings of soft arms with pale knobs. Clownfish live in them. */
export function anemone(seed: number, fine = false): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 10, 110);
  const foot = rgb(0x8a4a3a), disc = rgb(0xc9a27a), S = fine ? 32 : 12;
  const rows: [number, number, RGB][] = [[0.2, -0.05, mixRgb(foot, [0.1, 0.05, 0.04], 0.4)], [0.165, 0.0, foot], [0.165, 0.06, mixRgb(foot, disc, 0.2)], [0.2, 0.105, mixRgb(foot, disc, 0.5)], [0.235, 0.128, disc], [0.2, 0.135, disc], [0.08, 0.12, mixRgb(disc, foot, 0.3)], [0.03, 0.118, mixRgb(disc, foot, 0.7)], [0.002, 0.095, [0.12, 0.05, 0.05]]];
  b.sheet(rows.length, S + 1, (j, i) => { const [q, y, c] = rows[j], a = (-i / S) * TAU, k = 1 + (fine && j < 4 ? 0.035 * Math.cos(a * 16) : 0); return b.vert([Math.cos(a) * q * k, y, Math.sin(a) * q * k], c); }, false, true);
  for (let ringNo = 0; ringNo < 4; ringNo++) {
    const count = 9 + ringNo * 5, rad = 0.07 + ringNo * 0.055;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * 6.283 + ringNo * 0.4 + r() * 0.2, len = 0.15 + r() * 0.09 + ringNo * 0.012, out = 0.25 + ringNo * 0.2 + r() * 0.15;
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad, dx = Math.cos(a) * out, dz = Math.sin(a) * out, ph = r(), curl = (r() - 0.5) * 0.05;
      // a slim arm that ends in a pale round bulb
      const at = (q: number): V3 => [x + dx * len * q - Math.sin(a) * curl * Math.sin(q * 3), 0.12 + len * (1.15 * q - (0.2 + out * 0.25) * q * q), z + dz * len * q + Math.cos(a) * curl * Math.sin(q * 3)];
      const Q = fine ? [0, 0.2, 0.4, 0.6, 0.76, 0.83, 0.9, 0.96, 0.99, 1] : [0, 0.45, 0.8, 0.93, 1], R = fine ? [0.0135, 0.012, 0.0108, 0.0096, 0.0088, 0.0112, 0.0138, 0.0118, 0.0075, 0.002] : [0.013, 0.0105, 0.009, 0.0135, 0.004], L = Q.length - 1;
      b.tube(Q.map(at), (t) => R[Math.round(t * L)], fine ? 8 : 4, (t) => { const q = Q[Math.round(t * L)]; return q > 0.85 ? [1.3, 1.24, 1.12] : q > 0.79 ? [1.0, 0.92, 0.85] : grey(0.5 + 0.5 * q); }, (t) => Q[Math.round(t * L)], ph, false);
    }
  }
  return b.build();
}

/** A starfish lying on the bottom: five round arms set with rows of beads. */
export function starfish(_seed = 1, fine = false): THREE.BufferGeometry {
  const b = new Builder(), per = fine ? 16 : 6, n = per * 5, rows = fine ? 7 : 4;
  const reach = (a: number) => 0.042 + 0.13 * Math.pow(0.5 + 0.5 * Math.cos(a * 5), fine ? 1.9 : 1.6);
  const high = (d: number, a: number) => { const R = reach(a), q = Math.min(1, d / R); return 0.004 + (0.036 - 0.1 * d) * Math.sqrt(Math.max(0, 1 - q * q * q)); };
  b.sheet(rows + 1, n + 1, (j, i) => { const a = (i / n) * TAU, d = reach(a) * Math.max(0.004, Math.sin((j / rows) * Math.PI / 2)); return b.vert([Math.cos(a) * d, j === rows ? 0 : high(d, a), Math.sin(a) * d], grey(j === rows ? 0.5 : 0.92 - 0.25 * (j / rows) + 0.2 * Math.cos(a * 5) * (d / 0.17))); }, false, true);
  if (fine) for (let k = 0; k < 5; k++) for (let q = 0; q < 9; q++) for (const s of q ? [-1, 0, 1] : [0]) {
    const d = 0.012 + q * 0.0165, a = (k / 5) * TAU + s * (0.016 - 0.0009 * q) / Math.max(0.02, d) * 0.95;
    b.blob([Math.cos(a) * d, high(d, a) + 0.0005, Math.sin(a) * d], [0.0048 - 0.0003 * q, 0.0042, 0.0048 - 0.0003 * q], 5, () => [1.45, 1.35, 1.2]);
  }
  return b.build();
}

/** A sea urchin: a dark ball of spines, long ones and short ones between. */
export function urchin(seed: number, fine = false): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 12, 112), N = 34;
  b.blob([0, 0.05, 0], [0.065, 0.05, 0.065], fine ? 20 : 8, (d) => grey(0.5 + 0.3 * d[1] + (fine ? 0.15 * Math.cos(Math.atan2(d[2], d[0]) * 10) : 0)));
  const spine = (k: number, of: number, len: number, w: number) => {
    const y = 1 - (k + 0.5) / of * 1.25, cr = Math.sqrt(Math.max(0, 1 - y * y)), a = k * 2.39996, d: V3 = [cr * Math.cos(a), y, cr * Math.sin(a)];
    b.tube([[d[0] * 0.055, 0.05 + d[1] * 0.042, d[2] * 0.055], [d[0] * (0.05 + len), 0.05 + d[1] * (0.04 + len), d[2] * (0.05 + len)]], (t) => w * (1 - t) + 0.0004, fine ? 5 : 3, (t) => grey(0.5 + 0.75 * t), undefined, 0, false);
  };
  for (let k = 0; k < N; k++) spine(k, N, 0.1 + r() * 0.07, 0.0062);
  if (fine) for (let k = 0; k < 90; k++) spine(k, 90, 0.035 + 0.045 * ((k * 0.618) % 1), 0.0036);
  return b.build();
}

/** A giant clam: two deeply folded shells whose lips fit into one another, the upper one free to open, and the bright mantle between them. */
export function giantClam(_seed = 1, fine = false): THREE.BufferGeometry {
  const b = new Builder(), seg = fine ? 90 : 30, F = 5, rows = fine ? 12 : 5, shell = rgb(0xd6cdb8), stain = rgb(0x7f8a6a);
  // the folds run out from the hinge at the back and grow towards the front
  const fold = (a: number) => Math.cos((a - Math.PI / 2) * F), front = (a: number) => 0.35 + 0.65 * ease(-0.7, 0.4, Math.sin(a));
  const edge = (a: number, q: number): [number, number] => { const f = 1 + 0.13 * fold(a) * front(a) * q * q; return [Math.cos(a) * 0.42 * q * f, Math.sin(a) * 0.29 * q * f - 0.03 * (1 - q)]; };
  const lip = (a: number, q: number) => 0.06 * fold(a) * front(a) * Math.pow(q, 2.5);
  for (const up of [0, 1]) {
    const s = up ? 1 : -1, lift = up ? 0.055 : 0;
    // outside from the crown to the lip, then back in along the inside
    b.sheet(rows * 2, seg + 1, (j, i) => {
      const inside = j >= rows, k = inside ? rows * 2 - 1 - j : j, q = 0.004 + 0.996 * Math.sin((k / (rows - 1)) * Math.PI / 2), a = (i / seg) * TAU, [x, z] = edge(a, q * (inside ? 0.965 : 1));
      const dome = 0.21 * Math.sqrt(Math.max(0, 1 - Math.pow(q, 2.6))), frill = fine && !inside ? 0.009 * Math.max(0, Math.sin(q * 30)) * (0.5 + 0.5 * fold(a)) : 0;
      const y = s * (dome * (inside ? 0.82 : 1) + 0.008 + frill) + lip(a, q) + lift;
      const growth = 0.82 + 0.2 * Math.sin(q * 30), c: RGB = inside ? [1.12, 1.08, 1.0] : mixRgb(mixRgb(shell, stain, 0.5 * (1 - q) + 0.25 * (0.5 - 0.5 * fold(a))), [1.1, 1.06, 0.95], 0.6 * ease(0.86, 1, q));
      return b.vert([x, y, z], inside ? c : [c[0] * growth, c[1] * growth, c[2] * growth], up, 0);
    }, up === 1, true);
  }
  // the mantle: a frilled band of living colour just inside the lips, spotted, and the pale flesh sinking in the middle
  const M = 6;
  b.sheet(M, seg + 1, (j, i) => {
    const a = (i / seg) * TAU, t = j / (M - 1), q = 0.95 - 0.72 * t, [x, z] = edge(a, q), y = 0.03 + lip(a, q) * 0.9 + (1 - t) * 0.012 * Math.cos(a * 15) - 0.055 * t * t;
    const spot = 0.5 + 0.5 * Math.sin(a * 30 + j * 2.1), c: RGB = j === 0 ? [0.08, 0.5, 0.95] : mixRgb(mixRgb([0.06, 0.34, 1.15], [0.18, 1.0, 0.95], spot), [0.75, 0.45, 0.85], 0.75 * ease(0.4, 1, t));
    return b.vert([x, y, z], c, 0.35 * (1 - t), 0);
  }, false, true);
  { const c = b.vert([0, -0.03, 0.0], [0.9, 0.7, 0.8]), k0 = c - (seg + 1); for (let i = 0; i < seg; i++) b.tri(c, k0 + i + 1, k0 + i); }
  // the pearl, seen when the shell stands open
  b.blob([0, 0.015, 0.03], [0.045, 0.045, 0.045], fine ? 20 : 8, (d) => [1.5 + 0.2 * d[1], 1.45 + 0.2 * d[1], 1.4 + 0.25 * d[1]]);
  return b.build();
}

/** A scallop shell lying open side down: a ribbed fan with two little ears at the hinge. */
export function scallop(_seed = 1, fine = false): THREE.BufferGeometry {
  const b = new Builder(), ribs = 9, n = fine ? ribs * 6 : ribs * 2, rows = fine ? 9 : 4;
  b.sheet(rows + 1, n + 1, (j, i) => {
    const u = i / n * 2 - 1, a = u * 1.32, q = j / rows, wave = Math.cos(u * ribs * Math.PI), R = 0.118 * (1 - 0.1 * u * u + 0.022 * wave) * q;
    const y = 0.046 * Math.sin(Math.PI * Math.pow(Math.min(1, q * 0.97 + 0.03), 0.72)) * (1 - 0.72 * u * u) + 0.0045 * wave * q + 0.002;
    const band = 0.86 + 0.18 * Math.sin(q * 22) * ease(0.1, 0.4, q);
    return b.vert([Math.sin(a) * R, Math.max(0.001, y), Math.cos(a) * R - 0.058], grey((0.82 + 0.26 * wave * 0.5) * band * (0.75 + 0.4 * q)));
  }, false);
  for (const s of [-1, 1]) { const e = b.count; b.vert([0, 0.012, -0.062], grey(0.9)); b.vert([s * 0.042, 0.006, -0.064], grey(0.8)); b.vert([s * 0.036, 0.007, -0.04], grey(0.75)); b.vert([0, 0.016, -0.045], grey(0.95)); if (s > 0) b.quad(e, e + 3, e + 2, e + 1); else b.quad(e, e + 1, e + 2, e + 3); }
  return b.build();
}

/** A whelk: a whorl that winds up to a point, with a wide mouth. */
export function spiralShell(_seed = 1, fine = false): THREE.BufferGeometry {
  const b = new Builder(), path: V3[] = [], turns = 4.6, n = fine ? 110 : 34, size = (t: number) => Math.exp(-2.9 * t);
  for (let k = 0; k <= n; k++) { const t = k / n, a = t * turns * TAU, e = size(t); path.push([Math.cos(a) * 0.036 * e, 0.17 * (1 - e), Math.sin(a) * 0.036 * e]); }
  b.tube(path, (t) => { const e = size(t), mouth = t < 0.05 ? 1 + 0.35 * (1 - t / 0.05) : 1; return [0.041 * e * mouth * (1 + (fine ? 0.05 * Math.sin(t * turns * TAU * 9) : 0)), 0.06 * e * mouth]; }, fine ? 16 : 7, (t, a) => {
    if (t < 0.012) return [1.15, 0.72, 0.6];
    const spot = Math.sin(t * turns * TAU * 7 + Math.floor(a * 8) * 1.9) > 0.35 && Math.sin(a * TAU * 2) > -0.2;
    const c = grey(0.78 + 0.22 * Math.sin(a * TAU + 1)); return spot ? [c[0] * 0.62, c[1] * 0.42, c[2] * 0.32] : c;
  });
  b.transform(0, { tiltX: 1.25, y: 0.045 });
  return b.build();
}

/** A low crust of coral: a few knobbly lumps grown together. It fills the rock between the bigger pieces. */
export function coralMound(seed: number, fine = false): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 14, 114), n = 3 + Math.floor(r() * 3);
  for (let k = 0; k < n; k++) {
    const a = r() * 6.28, d = k ? 0.12 + r() * 0.2 : 0, R = 0.16 + r() * 0.16, p = r() * 6, tall = 0.55 + r() * 0.4;
    // knobs crowded over the top
    const knob = (dd: V3) => { let h = 0; for (let q = 0; q < 26; q++) { const y = 1 - (q + 0.5) / 26 * 1.2, c = Math.sqrt(Math.max(0, 1 - y * y)), e = q * 2.39996 + p, dot = dd[0] * c * Math.cos(e) + dd[1] * y + dd[2] * c * Math.sin(e); h = Math.max(h, ease(0.93, 1, dot)); } return h; };
    b.blob([Math.cos(a) * d, R * 0.25, Math.sin(a) * d], [R, R * tall, R], fine ? 30 : 12, (dd) => grey((0.45 + 0.5 * Math.max(0, dd[1])) * (0.82 + 0.42 * knob(dd))),
      (dd) => 0.95 + 0.1 * Math.sin(dd[0] * 4 + p) * Math.sin(dd[2] * 4.5 + p) + 0.13 * knob(dd), 0, 0, -0.35);
  }
  return b.build();
}

/** Finger coral: a clump of stubby upright fingers on a common foot. */
export function fingerCoral(seed: number, fine = false): THREE.BufferGeometry {
  const b = new Builder(), r = cellRandom(seed, 15, 115), n = 11 + Math.floor(r() * 6);
  b.blob([0, 0.01, 0], [0.24, 0.075, 0.24], fine ? 24 : 9, () => grey(0.46), (d) => 1 + 0.12 * Math.sin(d[0] * 7 + seed) * Math.sin(d[2] * 6), 0, 0, -0.4);
  for (let k = 0; k < n; k++) {
    const a = r() * 6.28, d = Math.sqrt((k + 0.4) / n) * 0.2, h = (0.16 + r() * 0.2) * (1.15 - d * 1.8), lean = 0.3 + r() * 0.5, e = k * 2.39996 + (a - 3.14) * 0.12;
    const x = Math.cos(e) * d, z = Math.sin(e) * d, w = 0.9 + 0.35 * ((k * 0.618) % 1);
    const Q = fine ? [0, 0.15, 0.32, 0.5, 0.67, 0.8, 0.89, 0.95, 0.985, 1] : [0, 0.5, 0.84, 0.95, 1], R = fine ? [0.04, 0.036, 0.039, 0.044, 0.046, 0.044, 0.038, 0.028, 0.016, 0.003] : [0.038, 0.044, 0.04, 0.027, 0.006], L = Q.length - 1;
    const bend = Math.sin(k * 5.1) * 0.03;
    b.tube(Q.map((q): V3 => [x + Math.cos(e) * h * lean * 0.6 * q * q - Math.sin(e) * bend * Math.sin(q * 3), h * q, z + Math.sin(e) * h * lean * 0.6 * q * q + Math.cos(e) * bend * Math.sin(q * 3)]), (t) => R[Math.round(t * L)] * w, fine ? 12 : 6, (t) => grey(0.46 + 0.74 * Math.pow(Q[Math.round(t * L)], 1.3)));
  }
  return b.build();
}
