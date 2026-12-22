import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FAR_COLUMN, FAR_CURTAIN, FAR_STALAGMITE, FORM, FORM_COUNT, FORM_STRIDE, HUG } from './formtable';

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

/** Stone that has run down a wall like wax. Its back is at z 0, it swells towards +z; the foot (y 0) spreads on the floor. */
function flow(seed: number): THREE.BufferGeometry {
  const p = seed * 2.9;
  const rim = (x: number, v: number) => Math.max(0, 1 - Math.abs(x) ** 1.7) ** 0.9 * Math.min(1, v * 2.6);
  return sheet(38, 32, false, 1, (t, u) => {
    const v = 1 - t, x = 1 - u * 2;      // v: 0 at the top … 1 at the foot
    const spread = (0.3 + 0.4 * Math.min(1, v * 2.4) ** 0.7 + 0.4 * v ** 1.6) * (1 + 0.11 * Math.sin(v * 13 + p + (x > 0 ? 2 : 0)) + 0.06 * Math.sin(v * 29 - p));
    // terraces, each with a rounded lip and a fringe of drips beneath it
    const st = v * 6 + 0.55 * Math.sin(x * 2.6 + p) + 0.16 * Math.sin(x * 13 + p), f = st - Math.floor(st), lip = f < 0.72 ? Math.sin((f / 0.72) * 1.5708) : Math.cos(((f - 0.72) / 0.28) * 1.5708);
    const pipes = Math.abs(Math.sin(x * 11 + p + 0.9 * Math.sin(v * 7 + p))) ** 0.7 * 0.12 + 0.05 * Math.abs(Math.sin(x * 25 + v * 5));
    const e = rim(x, v), z = e * (0.12 + 0.36 * v ** 0.9 + 0.2 * lip * (0.35 + 0.65 * v) + pipes);
    return [x * spread, t, z - 0.3 * (1 - e) ** 2];         // the rim goes into the rock
  }, (t, u) => rim(1 - u * 2, 1 - t));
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

function boulder(seed: number, detail: number): THREE.BufferGeometry {
  const src = new THREE.IcosahedronGeometry(1, detail), p = src.getAttribute('position'), rnd = noise(seed + 90), cuts: THREE.Vector4[] = [];
  for (let k = 0; k < 9; k++) { const v = new THREE.Vector3(rnd() - 0.5, rnd() - 0.4, rnd() - 0.5).normalize(); cuts.push(new THREE.Vector4(v.x, v.y, v.z, 0.6 + rnd() * 0.3)); }
  const v = new THREE.Vector3(), pos: number[] = [], form: number[] = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let k = 1;
    for (const c of cuts) { const d = v.x * c.x + v.y * c.y + v.z * c.z; if (d > 0) k = Math.min(k, c.w / d); }       // split faces, as of broken rock
    v.multiplyScalar(k * (1 + 0.04 * Math.sin(v.x * 9 + seed) * Math.sin(v.z * 8 + v.y * 7)));
    pos.push(v.x, v.y * 0.72 + 0.42, v.z); form.push(0, 0.5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aForm', new THREE.Float32BufferAttribute(form, 2));
  g.setIndex(Array.from({ length: p.count }, (_, i) => i));
  g.computeVertexNormals();
  return g;
}
function rubble(): THREE.BufferGeometry {
  const rnd = noise(5), parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 13; k++) { const a = rnd() * TAU, d = Math.sqrt(rnd()), s = 0.09 + rnd() * rnd() * 0.3; parts.push(boulder(k, 1).scale(s, s, s).rotateY(a * 3).translate(Math.cos(a) * d, 0.01, Math.sin(a) * d)); }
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
    boulder(1, 2), boulder(2, 2), boulder(3, 2), rubble(), roots(1), roots(2),
    stalagmite(3, 8, 9), column(1, 9, 10), curtain(1, 4, 16),
  ];
}

const REACH = 64;              // metres: further off the dark has them
/**
 * Draws the thousands of pieces: one instanced mesh per model, filled with those in view each time the camera has moved or
 * turned a little. So there are never more draw calls than models, and nothing behind the camera costs anything.
 */
export class Forms {
  readonly group = new THREE.Group();
  private readonly meshes: { mesh: THREE.InstancedMesh; spike: THREE.InstancedBufferAttribute; side: THREE.InstancedBufferAttribute; tip: THREE.InstancedBufferAttribute; hug: THREE.InstancedBufferAttribute[] }[] = [];
  private readonly count: number;
  private readonly matrices: Float32Array;
  private readonly spheres: Float32Array;       // middle and radius of each piece
  private readonly at = new THREE.Vector3(1e9, 0, 0);
  private readonly look = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private angle = 0;

  private readonly hugAt: Int32Array;

  constructor(private readonly data: number[], private readonly hugs: number[], material: THREE.Material, flowMaterial: THREE.Material) {
    const n = this.count = data.length / FORM_STRIDE;
    this.hugAt = new Int32Array(n);
    let flows = 0;
    this.matrices = new Float32Array(n * 16); this.spheres = new Float32Array(n * 4);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), totals = new Array<number>(FORM_COUNT).fill(0);
    for (let i = 0; i < n; i++) {
      const o = i * FORM_STRIDE, hangs = data[o + 4] === 1, w = data[o + 6], h = data[o + 7], d = data[o + 8], yaw = data[o + 5];
      // hanging pieces are the standing model turned over about its x axis, then turned about the upright
      e.set(hangs ? Math.PI : 0, yaw, 0, 'YXZ');
      m.compose(p.set(data[o + 1], data[o + 2], data[o + 3]), q.setFromEuler(e), s.set(w, h, d)).toArray(this.matrices, i * 16);
      this.spheres.set([p.x, p.y + (hangs ? -h : h) * 0.5, p.z, Math.hypot(h * 0.5, Math.max(w, d) * 1.15)], i * 4);
      totals[data[o]]++;
      if (FORM.flow.includes(data[o])) this.hugAt[i] = flows++ * HUG;
      const far = this.plain(data[o]);
      if (far !== data[o]) totals[far]++;
    }
    buildForms().forEach((geo, k) => {
      const cap = Math.max(1, totals[k]), wall = FORM.flow.includes(k), mesh = new THREE.InstancedMesh(geo, wall ? flowMaterial : material, cap);
      const hug = wall ? [0, 1, 2].map(() => new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4)) : [];
      hug.forEach((a, j) => geo.setAttribute(`aHug${j}`, a));
      const spike = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), side = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), tip = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
      for (const a of [mesh.instanceMatrix, spike, side, tip, ...hug]) a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aSpike', spike); geo.setAttribute('aSide', side); geo.setAttribute('aTip', tip);
      mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.count = 0;
      this.group.add(mesh); this.meshes.push({ mesh, spike, side, tip, hug });
    });
  }
  /** The plainer model that stands in for one further off. */
  private plain(k: number): number { return k < 4 ? FORM.stalactiteSmall[k & 1] : k >= 6 && k <= 8 ? FAR_STALAGMITE : k === 9 || k === 10 ? FAR_COLUMN : k === 12 || k === 13 ? FAR_CURTAIN : k; }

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
      for (let a = 0; a < m.hug.length; a++) for (let b = 0; b < 4; b++) m.hug[a].array[at * 4 + b] = this.hugs[this.hugAt[i] + a * 4 + b];
    }
    this.meshes.forEach((m, k) => {
      m.mesh.count = counts[k];
      for (const [a, size] of [[m.mesh.instanceMatrix, 16], [m.spike, 4], [m.side, 4], [m.tip, 1], ...m.hug.map((a) => [a, 4] as const)] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, counts[k] * size); a.needsUpdate = counts[k] > 0; }
    });
  }
}
