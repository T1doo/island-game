import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FAR_COLUMN, FAR_CURTAIN, FAR_ROCK, FAR_RUBBLE, FAR_STALAGMITE, FORM, FORM_COUNT, FORM_STRIDE } from './formtable';

/**
 * What grows and lies in the passages: dripstone of every sort, pools behind rims of lime, rubble, roots.
 * Every model has its foot at the origin and runs along +y to 1, one unit wide each way; tools/cave/bake.mjs decides
 * where they stand (the list `forms` in cave.dat) and names them by their number in formtable.ts.
 * `aForm`: x = what it is made of (0 rock, 1 lime, 2 still water, 3 root), y = how far along it is (0 foot, 1 tip), for the growth rings.
 */
type V3 = [number, number, number];
const TAU = Math.PI * 2;
function noise(seed: number): () => number { let s = seed * 7919 + 13; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

/** A surface over a grid of (rows + 1) × (cols + 1) points; `wrap` closes it round the axis. */
function sheet(rows: number, cols: number, wrap: boolean, skin: number, at: (t: number, u: number) => V3, along: (t: number, u: number) => number = (t) => t): THREE.BufferGeometry {
  const n = wrap ? cols : cols + 1, pos: number[] = [], form: number[] = [], idx: number[] = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i < n; i++) { const t = j / rows, u = i / cols; pos.push(...at(t, u)); form.push(skin, along(t, u)); }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * n + i, b = j * n + ((i + 1) % n), c = a + n, d = b + n;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aForm', new THREE.Float32BufferAttribute(form, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Hanging stone: a flared foot, flutes that run out, growth rings that get closer towards the drop at the end. */
function stalactite(seed: number, sides: number, rows: number, fat: number): THREE.BufferGeometry {
  const lobes = 3 + (seed % 3), p = seed * 1.7;
  return sheet(rows, sides, true, 1, (t, u) => {
    const s = t ** 1.15, a = u * TAU, taper = (1 - s) ** (0.72 + fat) * 0.62 + 0.035 * (1 - s);
    const bulge = Math.sin(s * 15 + 2 * Math.sin(s * 5 + p)), ring = (0.075 * bulge + 0.04 * Math.sin(s * 41 + p)) * (1 - s) ** 0.8;
    const flute = 1 + (0.2 * Math.sin(a * lobes + p + s * 1.6) + 0.11 * Math.sin(a * (lobes * 2 + 1) - p)) * (1 - s) ** 0.6;
    const r = t === 1 ? 0.004 : (taper + 0.42 * Math.exp(-s * 11) + ring) * flute, lean = 0.16 * s * s;
    return [Math.cos(a) * r + lean * Math.sin(p) + 0.03 * Math.sin(s * 8 + p), s, Math.sin(a) * r + lean * Math.cos(p) + 0.03 * Math.cos(s * 7 + p)];
  }, (t) => t ** 1.15);
}

/** Standing stone, built up by splashes: stacked, swollen, with a blunt wet top. */
function stalagmite(seed: number, sides = 18, rows = 22): THREE.BufferGeometry {
  const p = seed * 2.3, tiers = 2.3 + (seed % 3) * 0.9;
  return sheet(rows, sides, true, 1, (t, u) => {
    const a = u * TAU, body = seed % 3 === 1 ? 0.5 * (1 - t ** 2.6) ** 0.5 : 0.56 * (1 - t) ** 0.55 * (1 - 0.35 * t) + 0.1 * (1 - t ** 6);
    const swell = Math.sin(t * tiers * 6.283 + 1.4 * Math.sin(a + p) + 0.8 * Math.sin(a * 3 - p)), tier = (0.07 * swell + 0.045 * Math.sin(t * tiers * 13.7 + 2 * Math.sin(a * 2 + p))) * (1 - t * 0.55);
    const flute = 1 + (0.16 * Math.sin(a * 5 + p + t * 3) + 0.07 * Math.sin(a * 9 - p)) * (1 - 0.6 * t);
    const r = t === 1 ? 0.004 : (body + tier + 0.32 * Math.exp(-t * 14)) * flute;
    return [Math.cos(a) * r + 0.07 * Math.sin(t * 3 + p) * t, t, Math.sin(a) * r + 0.07 * Math.cos(t * 2.6 + p) * t];
  });
}

/** Where the two have met: a waist, organ-pipe flutes, a skirt at each end. */
function column(seed: number, sides = 24, rows = 28): THREE.BufferGeometry {
  const p = seed * 3.1;
  return sheet(rows, sides, true, 1, (t, u) => {
    const a = u * TAU, d = Math.abs(t - 0.46) * 2, pipes = Math.abs(Math.sin(a * 4 + p + 0.5 * Math.sin(t * 5))) * 0.19 + 0.08 * Math.sin(a * 3 - p);
    const r = 0.36 + 0.2 * d ** 2.2 + 0.42 * Math.exp(-t * 17) + 0.5 * Math.exp(-(1 - t) * 13) + pipes + 0.06 * Math.sin(t * 34 + 2.4 * Math.sin(a * 2 + t * 6)) + 0.09 * Math.sin(t * 11 + p + Math.sin(a + p));
    return [Math.cos(a) * r + 0.06 * Math.sin(t * 5 + p), t, Math.sin(a) * r + 0.06 * Math.cos(t * 4 + p)];
  });
}

/** Soda straws: thin hollow drips by the dozen. */
function straws(seed: number): THREE.BufferGeometry {
  const rnd = noise(seed), parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 22; k++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * 0.95, len = 0.18 + rnd() ** 1.8 * 0.82, r = 0.014 + rnd() * 0.012, x = Math.cos(a) * d, z = Math.sin(a) * d;
    parts.push(sheet(4, 5, true, 1, (t, u) => { const w = r * (1 + 2.6 * Math.exp(-t * 22) + 0.25 * Math.sin(t * 20 + k)); return [x + Math.cos(u * TAU) * w, t * len, z + Math.sin(u * TAU) * w]; }));
  }
  return mergeGeometries(parts)!;
}

/** A curtain of stone, folded like cloth and banded like bacon. x runs out from the wall (-0.5) into the passage (0.5). */
function curtain(seed: number, rows = 9, cols = 40): THREE.BufferGeometry {
  const p = seed * 1.9;
  const hem = (u: number) => (0.24 + 0.76 * (1 - u) ** 1.3) * (1 - 0.09 * Math.sin(u * 17 + p + 1.2 * Math.sin(u * 5 + p)));
  const face = (side: number) => sheet(rows, cols, false, 1, (t, u) => {
    const drop = t * hem(u), fold = (0.035 + 0.12 * drop) * Math.sin(u * 17 + p + 1.2 * Math.sin(u * 5 + p)) + 0.05 * Math.sin(u * 4 + p) * (0.4 + t);
    return [u - 0.5, drop, fold + side * (0.05 * (1 - t) + 0.02 + 0.03 * t * t)];
  }, (t, u) => t * hem(u));
  const back = face(1), ix = back.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); }
  back.computeVertexNormals();
  return mergeGeometries([face(-1), back])!;
}

/**
 * Stone that has run down a wall like wax. z 0 is the face of the wall (the shader lays it on the real one, see SKIN in formtable.ts), it
 * swells towards +z and thins out to nothing at its edges; the foot spreads and goes on below y 0, under the floor.
 */
function flow(seed: number): THREE.BufferGeometry {
  const p = seed * 2.9, LOW = -0.17, ease = (a: number) => { const k = Math.min(1, Math.max(0, a)); return k * k * (3 - 2 * k); };
  const height = (t: number) => LOW + t * (1 - LOW), rim = (x: number, v: number) => ease((1 - Math.abs(x)) / 0.95) ** 1.15 * ease(v * 1.9);
  const shape = (t: number, u: number): { at: V3; crest: number } => {
    const y = height(t), v = Math.min(1.1, 1 - y), s = 1 - u * 2, x = Math.sign(s) * Math.abs(s) ** 0.85;      // v: 0 at the top … 1 at the foot; more points at the edges
    const spread = (0.3 + 0.42 * Math.min(1, v * 2.4) ** 0.7 + 0.42 * Math.min(1, v) ** 1.6) * (1 + 0.08 * Math.sin(v * 13 + p + (x > 0 ? 2 : 0)) + 0.05 * Math.sin(v * 29 - p));
    // terraces, each with a rounded lip and a fringe of drips beneath it
    const st = v * 6 + 0.55 * Math.sin(x * 2.6 + p) + 0.16 * Math.sin(x * 13 + p), f = st - Math.floor(st), lip = f < 0.72 ? Math.sin((f / 0.72) * 1.5708) : Math.cos(((f - 0.72) / 0.28) * 1.5708);
    const pipes = Math.abs(Math.sin(x * 11 + p + 0.9 * Math.sin(v * 7 + p))) ** 0.7 * 0.12 + 0.05 * Math.abs(Math.sin(x * 25 + v * 5));
    const e = rim(x, v), thick = 0.14 + 0.4 * v ** 0.9 + 0.24 * lip * (0.35 + 0.65 * v) + pipes;
    return { at: [x * spread, y, e * thick - 0.07 * (1 - e) ** 6], crest: Math.min(1, lip * 0.72 + pipes * 1.9) };     // crest: 0 in the hollows … 1 on the lips
  };
  return sheet(56, 44, false, 1, (t, u) => shape(t, u).at, (t, u) => shape(t, u).crest);
}

/** Small terraces of water, each behind its own rim. Width 1 = radius of the whole; heights in y, scaled apart. */
function pool(seed: number): THREE.BufferGeometry {
  const rnd = noise(seed + 40), parts: THREE.BufferGeometry[] = [], spots: [number, number, number, number][] = [[-0.12, -0.3, 0.52, 1], [0.38, 0.12, 0.42, 0.7], [-0.45, 0.24, 0.38, 0.62], [0.02, 0.52, 0.36, 0.4], [0.62, 0.55, 0.24, 0.3], [-0.68, -0.28, 0.24, 0.8]];
  for (const [cx, cz, r, h] of spots) {
    const p = rnd() * 9, wob = (a: number) => r * (1 + 0.13 * Math.sin(a * 2 + p) + 0.08 * Math.sin(a * 5 - p) + 0.035 * Math.sin(a * 13 + p));
    const prof: [number, number][] = [[1.8, -1.6], [1.38, -0.1], [1.14, h * 0.62], [1.05, h * 0.95], [1.0, h], [0.95, h * 0.9], [0.88, h * 0.5]];
    parts.push(sheet(prof.length - 1, 30, true, 1, (t, u) => { const [k, y] = prof[Math.round(t * (prof.length - 1))], a = u * TAU, w = wob(a) * k; return [cx + Math.cos(a) * w, y, cz + Math.sin(a) * w]; }, (t) => t * 0.6));
    parts.push(sheet(1, 30, true, 2, (t, u) => { const a = u * TAU, w = wob(a) * 0.95 * (1 - t); return [cx + Math.cos(a) * w, h * 0.74, cz + Math.sin(a) * w]; }));
  }
  return mergeGeometries(parts)!;
}

/** Smooth noise in space, -1 … 1. */
function lumps(x: number, y: number, z: number, seed: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (a: number) => a * a * (3 - 2 * a), u = f(x - i), v = f(y - j), w = f(z - k);
  const at = (a: number, b: number, c: number) => { let h = Math.imul(i + a, 374761393) ^ Math.imul(j + b, 668265263) ^ Math.imul(k + c + seed * 57, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
  const l = (a: number, b: number, q: number) => a + (b - a) * q;
  return l(l(l(at(0, 0, 0), at(1, 0, 0), u), l(at(0, 1, 0), at(1, 1, 0), u), v), l(l(at(0, 0, 1), at(1, 0, 1), u), l(at(0, 1, 1), at(1, 1, 1), u), v), w);
}

/**
 * A piece of the roof that has come down: split along a few large faces, its edges knocked off and worn round, small chips out of the
 * corners, ledges where the beds of the stone part, and a grain over it all. One skin with shared corners, so no triangle shows.
 */
function boulder(seed: number, detail: number): THREE.BufferGeometry {
  const src = new THREE.IcosahedronGeometry(1, detail); src.deleteAttribute('normal'); src.deleteAttribute('uv');
  const g = mergeVertices(src, 1e-4), p = g.getAttribute('position') as THREE.BufferAttribute, rnd = noise(seed + 90), form = new Float32Array(p.count * 2);
  const cuts: THREE.Vector4[] = [], v = new THREE.Vector3(), q = new THREE.Vector3(), bed = new THREE.Vector3(rnd() - 0.5, 1.6, rnd() - 0.5).normalize(), fine = Math.min(1, detail / 6);
  // the large faces are spread round the stone (golden angle), then shaken; the chips lie anywhere
  for (let k = 0; k < 10; k++) { const y = 1 - (k + 0.5) / 5, a = k * 2.4 + seed; v.set(Math.cos(a) * Math.sqrt(1 - y * y) + (rnd() - 0.5) * 0.7, y + (rnd() - 0.5) * 0.5, Math.sin(a) * Math.sqrt(1 - y * y) + (rnd() - 0.5) * 0.7).normalize(); cuts.push(new THREE.Vector4(v.x, v.y, v.z, 0.56 + rnd() * 0.27)); }
  for (let k = 0; k < 12; k++) { v.set(rnd() - 0.5, rnd() - 0.35, rnd() - 0.5).normalize(); cuts.push(new THREE.Vector4(v.x, v.y, v.z, 0.8 + rnd() * 0.14)); }
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // how far out the faces let it go; the high power is what rounds the edges between them
    let sum = 1; for (const c of cuts) { const d = (v.x * c.x + v.y * c.y + v.z * c.z) / c.w; if (d > 0) sum += d ** 34; }
    v.multiplyScalar(sum ** (-1 / 34));
    q.copy(v).multiplyScalar(2.3); const wide = lumps(q.x, q.y, q.z, seed), small = lumps(q.x * 2.7, q.y * 2.7, q.z * 2.7, seed + 3), grain = lumps(q.x * 6, q.y * 6, q.z * 6, seed + 7);
    const layer = v.dot(bed) * 5.5 + wide * 0.7 + seed, part = layer - Math.floor(layer), groove = Math.exp(-(((part - 0.5) / 0.13) ** 2)) * (0.4 + 0.6 * Math.max(0, lumps(q.x, q.y, q.z, seed + 11)));
    v.multiplyScalar(1 + 0.05 * wide + (0.035 * small + 0.02 * grain - 0.045 * groove) * fine);
    p.setXYZ(i, v.x, v.y * 0.76 + 0.42, v.z); form[i * 2] = 0; form[i * 2 + 1] = Math.min(1, Math.max(0, (v.y * 0.76 + 0.42 - 0.2) / 0.85));
  }
  g.setAttribute('aForm', new THREE.BufferAttribute(form, 2));
  g.computeVertexNormals();
  return g;
}
/** What broke off with it: a few fist-sized pieces and many small ones, thicker towards the middle. */
function rubble(near: boolean): THREE.BufferGeometry {
  const rnd = noise(5), parts: THREE.BufferGeometry[] = [], models = [0, 1, 2, 3, 4].map((k) => [boulder(k + 11, near ? 6 : 2), boulder(k + 11, near ? 3 : 1)]);
  const lie = new THREE.Euler(), m = new THREE.Matrix4(), turn = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3();
  for (let k = 0; k < (near ? 34 : 16); k++) {
    const a = rnd() * TAU, d = rnd() ** 0.65, s = k < 7 ? 0.17 + rnd() * 0.17 : 0.045 + rnd() * rnd() * 0.12;
    lie.set((rnd() - 0.5) * 0.7, rnd() * TAU, (rnd() - 0.5) * 0.7); size.set(s, s * (0.7 + rnd() * 0.5), s * (0.75 + rnd() * 0.4));
    parts.push(models[k % 5][s > 0.13 ? 0 : 1].clone().applyMatrix4(m.compose(at.set(Math.cos(a) * d, -s * 0.12, Math.sin(a) * d), turn.setFromEuler(lie), size)));
  }
  return mergeGeometries(parts)!;
}

/** Roots that have found their way through the roof, feeling downwards. */
function roots(seed: number): THREE.BufferGeometry {
  const rnd = noise(seed + 20), parts: THREE.BufferGeometry[] = [];
  const strand = (x: number, z: number, y0: number, len: number, r: number) => {
    const p = rnd() * 9, dx = (rnd() - 0.5) * 0.5, dz = (rnd() - 0.5) * 0.5, w = 0.03 + rnd() * 0.05;
    const at = (t: number): V3 => [x + dx * t ** 1.5 + w * Math.sin(t * 9 + p), y0 + t * len, z + dz * t ** 1.5 + w * Math.cos(t * 8 + p)];
    parts.push(sheet(10, 5, true, 3, (t, u) => { const c = at(t), k = r * (1 - 0.86 * t) * (1 + 0.2 * Math.sin(t * 25 + p)); return [c[0] + Math.cos(u * TAU) * k, c[1], c[2] + Math.sin(u * TAU) * k]; }));
    return at;
  };
  for (let k = 0; k < 5; k++) {
    const a = rnd() * TAU, d = rnd() * 0.5, len = 0.5 + rnd() * 0.5, at = strand(Math.cos(a) * d, Math.sin(a) * d, 0, len, 0.03 + rnd() * 0.035);
    for (let j = 0; j < 3; j++) { const s = 0.25 + rnd() * 0.5, c = at(s); strand(c[0], c[2], c[1], (1 - c[1]) * (0.4 + rnd() * 0.6), 0.008 + rnd() * 0.01); }
  }
  return mergeGeometries(parts)!;
}

export function buildForms(): THREE.BufferGeometry[] {
  return [
    stalactite(1, 16, 21, 0.1), stalactite(2, 15, 21, 0.35), stalactite(3, 16, 21, -0.1), stalactite(5, 15, 20, 0.6), stalactite(4, 7, 7, 0.2), stalactite(6, 7, 7, 0.5),
    stalagmite(3), stalagmite(1), stalagmite(5), column(1), column(2), straws(1), curtain(1), curtain(2), flow(1), flow(2), pool(1), pool(2),
    boulder(1, 9), boulder(2, 9), boulder(3, 9), rubble(true), roots(1), roots(2),
    stalagmite(3, 8, 9), column(1, 9, 10), curtain(1, 4, 16),
    boulder(1, 3), boulder(2, 3), boulder(3, 3), rubble(false),
  ];
}

const REACH = 64;              // metres: further off the dark has them
/**
 * Draws the thousands of pieces: one instanced mesh per model, filled with those in view each time the camera has moved or
 * turned a little. So there are never more draw calls than models, and nothing behind the camera costs anything.
 */
export class Forms {
  readonly group = new THREE.Group();
  private readonly meshes: { mesh: THREE.InstancedMesh; spike: THREE.InstancedBufferAttribute; side: THREE.InstancedBufferAttribute; tip: THREE.InstancedBufferAttribute; skin: THREE.InstancedBufferAttribute | null }[] = [];
  private readonly count: number;
  private readonly matrices: Float32Array;
  private readonly spheres: Float32Array;       // middle and radius of each piece
  private readonly at = new THREE.Vector3(1e9, 0, 0);
  private readonly look = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private angle = 0;

  /** for a flow of stone, which one it is: its place in the pictures of the walls (Cave.ts) */
  private readonly skinAt: Float32Array;

  constructor(private readonly data: number[], leans: number[], material: THREE.Material, flowMaterial: THREE.Material) {
    const n = this.count = data.length / FORM_STRIDE;
    this.skinAt = new Float32Array(n);
    let flows = 0, stones = 0;
    const up = new THREE.Vector3(0, 1, 0), slope = new THREE.Vector3(), lie = new THREE.Quaternion();
    this.matrices = new Float32Array(n * 16); this.spheres = new Float32Array(n * 4);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), totals = new Array<number>(FORM_COUNT).fill(0);
    for (let i = 0; i < n; i++) {
      const o = i * FORM_STRIDE, hangs = data[o + 4] === 1, w = data[o + 6], h = data[o + 7], d = data[o + 8], yaw = data[o + 5];
      // hanging pieces are the standing model turned over about its x axis, then turned about the upright
      q.setFromEuler(e.set(hangs ? Math.PI : 0, yaw, 0, 'YXZ'));
      if (FORM.rock.includes(data[o]) || FORM.rubble.includes(data[o])) { q.premultiply(lie.setFromUnitVectors(up, slope.set(-leans[stones], 1, -leans[stones + 1]).normalize())); stones += 2; }
      m.compose(p.set(data[o + 1], data[o + 2], data[o + 3]), q, s.set(w, h, d)).toArray(this.matrices, i * 16);
      this.spheres.set([p.x, p.y + (hangs ? -h : h) * 0.5, p.z, Math.hypot(h * 0.5, Math.max(w, d) * 1.15)], i * 4);
      totals[data[o]]++;
      if (FORM.flow.includes(data[o])) this.skinAt[i] = flows++;
      const far = this.plain(data[o]);
      if (far !== data[o]) totals[far]++;
    }
    buildForms().forEach((geo, k) => {
      const cap = Math.max(1, totals[k]), wall = FORM.flow.includes(k), mesh = new THREE.InstancedMesh(geo, wall ? flowMaterial : material, cap);
      const skin = wall ? new THREE.InstancedBufferAttribute(new Float32Array(cap), 1) : null;
      if (skin) { geo.setAttribute('aSkin', skin); skin.setUsage(THREE.DynamicDrawUsage); }
      const spike = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), side = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), tip = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
      for (const a of [mesh.instanceMatrix, spike, side, tip]) a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aSpike', spike); geo.setAttribute('aSide', side); geo.setAttribute('aTip', tip);
      mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.count = 0;
      this.group.add(mesh); this.meshes.push({ mesh, spike, side, tip, skin });
    });
  }
  /** The plainer model that stands in for one further off. */
  private plain(k: number): number { return k < 4 ? FORM.stalactiteSmall[k & 1] : k >= 6 && k <= 8 ? FAR_STALAGMITE : k === 9 || k === 10 ? FAR_COLUMN : k === 12 || k === 13 ? FAR_CURTAIN : k >= 18 && k <= 20 ? FAR_ROCK + k - 18 : k === 21 ? FAR_RUBBLE : k; }

  update(camera: THREE.PerspectiveCamera): void {
    camera.getWorldDirection(this.dir);
    const fov = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * Math.hypot(1, camera.aspect));
    if (this.at.distanceToSquared(camera.position) < 0.8 && this.dir.dot(this.look) > 0.9945 && Math.abs(fov - this.angle) < 0.03) return;
    this.at.copy(camera.position); this.look.copy(this.dir); this.angle = fov;
    const S = this.spheres, D = this.data, M = this.matrices, { x: cx, y: cy, z: cz } = this.at, { x: dx, y: dy, z: dz } = this.look, wide = Math.min(1.5, fov + 0.14), cos = Math.cos(wide), sin = Math.sin(wide), zoom = 0.62 / Math.tan(fov);
    const counts = this.meshes.map(() => 0);
    for (let i = 0; i < this.count; i++) {
      const j = i * 4, x = S[j] - cx, y = S[j + 1] - cy, z = S[j + 2] - cz, d2 = x * x + y * y + z * z, r = S[j + 3] + 0.9;
      if (d2 > REACH * REACH) continue;
      const d = Math.sqrt(d2);
      if (r - 0.9 < (d * 0.008) / zoom) continue;                // too small to be seen from here
      if (d > r) { const f = x * dx + y * dy + z * dz; if (Math.sqrt(Math.max(0, d2 - f * f)) * cos - f * sin > r) continue; }
      const o = i * FORM_STRIDE;
      let k = D[o];
      if (d > 9 + 5 * D[o + 7]) k = this.plain(k);
      const m = this.meshes[k], at = counts[k]++, src = i * 16, dst = at * 16, mat = m.mesh.instanceMatrix.array;
      for (let a = 0; a < 16; a++) mat[dst + a] = M[src + a];
      for (let a = 0; a < 4; a++) { m.spike.array[at * 4 + a] = D[o + 9 + a]; m.side.array[at * 4 + a] = D[o + 13 + a]; }
      m.tip.array[at] = D[o + 17];
      if (m.skin) m.skin.array[at] = this.skinAt[i];
    }
    this.meshes.forEach((m, k) => {
      m.mesh.count = counts[k];
      for (const [a, size] of [[m.mesh.instanceMatrix, 16], [m.spike, 4], [m.side, 4], [m.tip, 1], [m.skin, 1]] as const) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, counts[k] * size); a.needsUpdate = counts[k] > 0; }
    });
  }
}
