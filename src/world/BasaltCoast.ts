import * as THREE from 'three';
import type { GameAssets, PropPart } from '../core/Assets';
import { StaticBatch, type BatchItem } from '../render/StaticBatch';
import { GLSL_COMMON, allUniforms } from '../render/globals';
import { blowhole, columnAt, columns, stoneSeat, tidePools, type Column } from './basalt';
import type { Dressing } from './Dressing';
import { sharedCaustics } from '../sea/material';
import { dressMaterial } from './dressMaterials';
import type { Hull } from './Hull';
import type { Sites } from './Sites';
import type { World } from './World';

type C3 = [number, number, number];

/** Beyond this the columns are plain prisms; the pavement is drawn in squares of this size. */
const FAR = 46, TILE = 13;
/** Side of a square of collision, and of one of its columns. */
const BLOCK = 8, CELL = 0.1;
/** How far the sides go on below what hides them. */
const UNDER = 0.22;

class Mesh {
  pos: number[] = []; nor: number[] = []; col: number[] = []; idx: number[] = [];
  v(x: number, y: number, z: number, n: C3, c: C3): number { this.pos.push(x, y, z); this.nor.push(...n); this.col.push(...c); return this.pos.length / 3 - 1; }
  quad(a: number, b: number, c: number, d: number): void { this.idx.push(a, b, c, a, c, d); }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    return g;
  }
}

const fract = (v: number): number => v - Math.floor(v);
/** Its own random numbers, by the column's number and a place on it. */
const rnd = (id: number, k: number): number => fract(Math.sin(id * 12.9898 + k * 78.233) * 43758.5453);
const times = (c: C3, f: number): C3 => [c[0] * f, c[1] * f, c[2] * f];

/** The stone of one column: no two alike, rusty where iron runs out of it, rosy with crusts of algae under water. */
function tone(c: Column, id: number): C3 {
  const f = 0.88 + 0.46 * rnd(id, 1), rust = rnd(id, 2) > 0.86 ? 0.5 : 0.12 * rnd(id, 3);
  if (c.pool >= 0) { const pink = rnd(id, 4), g = 0.62 + 0.5 * rnd(id, 5); return pink > 0.55 ? [0.62 * g, 0.4 * g, 0.42 * g] : pink > 0.3 ? [0.42 * g, 0.44 * g, 0.26 * g] : [0.5 * g, 0.48 * g, 0.42 * g]; }
  return [0.42 * f * (1 + 0.5 * rust), 0.42 * f * (1 + 0.1 * rust), 0.43 * f * (1 - 0.25 * rust)];
}

/**
 * One column: a slightly hollow top with a worn rim, and its sides wherever a neighbour stands lower. Tall sides are
 * parted by the cross joints along which such columns break, each length a little out of line with the next.
 */
function raise(m: Mesh, c: Column, id: number, fine: boolean, below: number): void {
  const n = c.ring.length, base = tone(c, id), y = c.y, top = times(base, 1.08), rim = times(base, 1.32);
  const mx = c.ring.reduce((s, p) => s + p[0], 0) / n, mz = c.ring.reduce((s, p) => s + p[1], 0) / n;
  // tops lean a hair's breadth, each its own way
  const lx = (rnd(id, 7) - 0.5) * 0.07, lz = (rnd(id, 8) - 0.5) * 0.07, at = (x: number, z: number) => y + (x - mx) * lx + (z - mz) * lz;
  const nrm = new THREE.Vector3(-lx, 1, -lz).normalize(), up: C3 = [nrm.x, nrm.y, nrm.z], bowl = rnd(id, 9) > 0.3 ? -0.035 : 0.02;
  const inset = (k: number, f: number): [number, number] => [mx + (c.ring[k][0] - mx) * f, mz + (c.ring[k][1] - mz) * f];
  const outward = (k: number): C3 => { const a = c.ring[k], b = c.ring[(k + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [dz / l, 0, -dx / l]; };
  const X = c.x, Z = c.z;
  if (c.y < -1.5 && fine && id === blowhole.column) return;      // an open shaft: only the sides of its neighbours
  if (fine) {
    const gap: number[] = [], mid = m.v(X + mx, y + bowl, Z + mz, up, times(top, bowl < 0 ? 0.88 : 1.04)), inner: number[] = [], edge: number[] = [];
    for (let k = 0; k < n; k++) {
      const [ax, az] = inset(k, 0.8), [bx, bz] = inset(k, 0.99), chip = rnd(id, 20 + k) > 0.86 ? 0.05 : 0;
      const d = new THREE.Vector3(c.ring[k][0] - mx, 0, c.ring[k][1] - mz).normalize();
      inner.push(m.v(X + ax, at(ax, az), Z + az, up, top));
      edge.push(m.v(X + bx, at(bx, bz) - 0.032 - chip, Z + bz, [d.x * 0.62, 0.78, d.z * 0.62], rim));
      gap.push(m.v(X + mx + (c.ring[k][0] - mx) * 1.005, y - 0.13, Z + mz + (c.ring[k][1] - mz) * 1.005, up, times(base, 0.3)));
    }
    for (let k = 0; k < n; k++) { const q = (k + 1) % n; m.idx.push(mid, inner[q], inner[k]); m.quad(inner[k], inner[q], edge[q], edge[k]); const o = c.beside[k]; if (o >= 0 && columns[o].y > y - 0.03) m.quad(edge[k], edge[q], gap[q], gap[k]); }
  } else {
    const first = m.pos.length / 3;
    for (let k = 0; k < n; k++) { const [x, z] = c.ring[k]; m.v(X + x, y - 0.01, Z + z, up, top); }
    for (let k = 1; k + 1 < n; k++) m.idx.push(first, first + k + 1, first + k);
  }
  // cross joints, at the same heights all round
  const tall = c.wall || c.stack ? 1.7 : 1, lowest = Math.min(...c.beside.map((k) => (k < 0 ? below : k === blowhole.column ? -2.4 : columns[k].y))), joints: number[] = [];
  if (fine && y - lowest > 0.75) for (let q = y - (0.38 + 0.6 * rnd(id, 40)) * tall, k = 41; q > lowest + 0.1; q -= (0.45 + 0.75 * rnd(id, k++)) * tall) joints.push(q);
  for (let k = 0; k < n; k++) {
    const other = c.beside[k], floor = other < 0 ? below : other === blowhole.column ? -2.4 : columns[other].y;
    if (c.stack && other >= 0) {       // the slit between two columns that stand free: what one sees in it is the dark side of a third
      const q = (k + 1) % n, nn = outward(k), [ax, az] = inset(k, 0.985), [bx, bz] = inset(q, 0.985), hi = Math.min(y - 0.12, floor), dark = times(base, 0.2);
      if (hi > below) m.quad(m.v(X + ax, hi, Z + az, nn, dark), m.v(X + bx, hi, Z + bz, nn, dark), m.v(X + bx, below, Z + bz, nn, dark), m.v(X + ax, below, Z + az, nn, dark));
    }
    if (floor > y + 0.03) continue;
    const q = (k + 1) % n, nn = outward(k), o = fine ? 0.99 : 1, foot = floor - UNDER, [ax, az] = inset(k, o), [bx, bz] = inset(q, o), yt = y - (fine ? 0.03 : 0.01);
    // darker towards the bottom of the gap: less sky gets there
    const shade = (h: number): number => { const up = Math.min(1, Math.max(0, h - floor) / 0.9); return 0.42 + 0.58 * Math.sqrt(up); };
    // the corners are worn round and hold the dark
    const round = fine && y - floor > 0.5, before = outward((k + n - 1) % n), after = outward(q), soft = (o: C3): C3 => { const x = nn[0] + o[0] * 0.8, z = nn[2] + o[2] * 0.8, l = Math.hypot(x, z) || 1; return [x / l, 0, z / l]; };
    const L: [number, C3, number][] = round ? [[0, soft(before), 0.5], [0.13, nn, 0.98], [0.87, nn, 0.98], [1, soft(after), 0.5]] : [[0, nn, 1], [1, nn, 1]];
    const row = (h: number, f: number, dark: number, sx = 0, sz = 0): number[] => L.map(([t, nor, d]) => {
      const x = ax + (bx - ax) * t, z = az + (bz - az) * t, bulge = round && d > 0.9 ? 1.012 : 1;
      return m.v(X + mx + (x - mx) * f * bulge + sx, h, Z + mz + (z - mz) * f * bulge + sz, nor, times(base, shade(h) * dark * d));
    });
    const span = (a: number[], b: number[]) => { for (let i = 0; i + 1 < a.length; i++) m.quad(a[i], a[i + 1], b[i + 1], b[i]); };
    let last = row(yt, 1, 1.12), sx = 0, sz = 0;
    joints.forEach((j, i) => {
      if (j < foot + 0.1) return;
      span(last, row(j + 0.028, 1, 1, sx, sz));
      const gap = row(j, 0.97, 0.55, sx, sz), over = row(j + 0.028, 1, 0.9, sx, sz);
      span(over, gap);
      sx = (rnd(id, 60 + i) - 0.5) * 0.045; sz = (rnd(id, 80 + i) - 0.5) * 0.045;
      const next = row(j - 0.028, 1, 0.95, sx, sz);
      span(gap, next); last = row(j - 0.028, 1, 0.95, sx, sz);
    });
    if (fine && yt - foot > 1.3) { const h = Math.min(floor + 0.6, yt - 0.3); const mid = row(h, 1, 1, sx, sz); if (m.pos[last[0] * 3 + 1] > h + 0.05) { span(last, mid); last = mid; } }
    span(last, row(foot, 1, 1, sx, sz));
  }
}

/** The shore of basalt columns: made before the plants (it keeps them off), drawn with the dressing. */
export class BasaltCoast {
  readonly meshes: THREE.Object3D[] = [];

  constructor(private world: World, sites: Sites) {
    sites.rests.push({ ...stoneSeat, pose: 'chair', text: '坐在石柱上看海', r: 1 });
    const seen = new Set<string>();
    for (const c of columns) {        // nothing grows on it, nor right behind the edge of the wall
      const k = `${Math.round(c.x / 1.5)},${Math.round(c.z / 1.5)}`;
      if (seen.has(k)) continue;
      seen.add(k); world.keepClear(c.x, c.z, c.wall ? 2.6 : 1.7);
    }
    this.solid();
    for (const [k, p] of tidePools.entries()) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const id of p.cells) { const c = columns[id]; minX = Math.min(minX, c.x - 0.7); maxX = Math.max(maxX, c.x + 0.7); minZ = Math.min(minZ, c.z - 0.7); maxZ = Math.max(maxZ, c.z + 0.7); }
      world.pools.push({ minX, maxX, minZ, maxZ, level: p.level, bottom: p.level - p.depth - 0.5, within: (x, z) => { const c = columnAt(x, z); return c >= 0 && columns[c].pool === k; } });
    }
  }

  /** Collision straight from the plan: under every ten centimetres stands one column, solid from below the ground to its top. */
  private solid(): void {
    const tiles = new Set<string>();
    for (const c of columns) for (const dx of [-0.6, 0.6]) for (const dz of [-0.6, 0.6]) tiles.add(`${Math.floor((c.x + dx) / BLOCK)},${Math.floor((c.z + dz) / BLOCK)}`);
    const n = BLOCK / CELL;
    for (const t of tiles) {
      const [i, j] = t.split(',').map(Number), x0 = i * BLOCK, z0 = j * BLOCK, start = new Uint32Array(n * n + 1), spans: number[] = [];
      let maxY = -Infinity;
      for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
        start[b * n + a] = spans.length / 2;
        const id = columnAt(x0 + (a + 0.5) * CELL, z0 + (b + 0.5) * CELL);
        if (id < 0) continue;
        // (the hole is narrower than a stride: whoever stands on it stands astride)
        const y = id === blowhole.column ? blowhole.y - 0.05 : columns[id].y;
        spans.push(-4, y); maxY = Math.max(maxY, y);
      }
      start[n * n] = spans.length / 2;
      if (!spans.length) continue;
      const half = BLOCK / 2, hull: Hull = { nx: n, nz: n, cell: CELL, minX: -half, minZ: -half, start, spans: new Float32Array(spans), minY: -4, maxY, radius: half * Math.SQRT2 };
      this.world.addHull('basalt', hull, x0 + half, 0, z0 + half, 0, 1, true);
    }
  }

  build(assets: GameAssets, dressing: Dressing): void {
    const tiles = new Map<string, { near: Mesh; far: Mesh }>();
    columns.forEach((c, id) => {
      const k = `${Math.floor(c.x / TILE)},${Math.floor(c.z / TILE)}`;
      let t = tiles.get(k);
      if (!t) tiles.set(k, t = { near: new Mesh(), far: new Mesh() });
      const below = c.stack || c.beside.some((q) => q < 0) ? Math.min(c.y - 0.6, this.world.terrainAt(c.x, c.z), ...c.ring.map(([x, z]) => this.world.terrainAt(c.x + x * 1.8, c.z + z * 1.8))) - 0.4 : c.y;
      raise(t.near, c, id, true, below); raise(t.far, c, id, false, below);
    });
    const items: BatchItem[] = [], M = new THREE.Matrix4();
    let a = 0, b = 0;
    for (const { near, far } of tiles.values()) {
      items.push({ geometry: near.geometry(), matrix: M, far: FAR, shade: 40 }, { geometry: far.geometry(), matrix: M, near: FAR, far: 1500, shade: 90 });
      a += near.idx.length / 3; b += far.idx.length / 3;
    }
    const dm = dressMaterial({ key: 'rock-live-basalt', kind: 'rock', lods: [items[0].geometry] } as unknown as PropPart, assets.tex);
    const batch = new StaticBatch(items, dm.mat, false, ['position', 'normal', 'color']);
    if (dm.depth) batch.customDepthMaterial = dm.depth;
    batch.castShadow = batch.receiveShadow = true;
    dressing.batch(batch); this.meshes.push(batch);
    const water = this.water(assets); dressing.group.add(water); this.meshes.push(water);
    if (import.meta.env.DEV) console.info(`[basalt] ${columns.length} columns, ${a} triangles near, ${b} far, ${tiles.size} squares`);
  }

  /** The still, clear water of the pools: one mesh, each pool the outline of the columns that are missing. */
  private water(assets: GameAssets): THREE.Mesh {
    const pos: number[] = [], deep: number[] = [], idx: number[] = [];
    for (const p of tidePools) for (const id of p.cells) {
      const c = columns[id], first = pos.length / 3, depth = (k: number) => (k < 0 ? 0 : Math.max(0, p.level - columns[k].y));
      pos.push(c.x, p.level, c.z); deep.push(depth(id));
      c.ring.forEach(([x, z], k) => {
        const n = c.ring.length, a = c.beside[k], b = c.beside[(k + n - 1) % n];
        const e = a >= 0 && columns[a].pool >= 0 && b >= 0 && columns[b].pool >= 0 ? 1 : 1.05;
        pos.push(c.x + x * e, p.level, c.z + z * e); deep.push((depth(id) + depth(a) + depth(b)) / 3);
        idx.push(first, first + 1 + ((k + 1) % n), first + 1 + k);
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('deep', new THREE.Float32BufferAttribute(deep, 1)); geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...allUniforms(), tNormal: { value: assets.tex.water_n }, tCaustics: sharedCaustics, uTouch: this.touch },
      transparent: true, depthWrite: false, fog: false,
      vertexShader: /* glsl */ `
        attribute float deep; varying float vDeep; varying vec3 vP;
        void main() { vDeep = deep; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        ${GLSL_COMMON}
        uniform sampler2D tNormal; uniform sampler2D tCaustics; uniform vec4 uTouch;
        varying float vDeep; varying vec3 vP;
        void main() {
          vec3 toCam = uCamPos - vP; float dist = length(toCam); vec3 V = toCam / dist;
          vec2 r1 = texture2D(tNormal, vP.xz * 0.11 + uTime * vec2(0.011, 0.017)).xy, r2 = texture2D(tNormal, vP.xz * 0.23 - uTime * vec2(0.019, 0.008)).xy;
          vec2 rip = (r1 + r2 - 1.0) * 0.05;
          // rings from a finger, or a drop of spray
          vec2 off = vP.xz - uTouch.xy; float far = length(off), ring = far - uTouch.z * 0.55;
          rip += off / max(far, 0.02) * sin(ring * 34.0) * exp(-ring * ring * 26.0) * exp(-uTouch.z * 1.3) * uTouch.w * 0.5;
          vec3 N = normalize(vec3(rip.x, 1.0, rip.y));
          float fres = 0.02 + 0.98 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
          vec3 R = reflect(-V, N); R.y = abs(R.y);
          float sunny = smoothstep(-0.02, 0.08, uSunDir.y);
          vec3 sky = skyGradient(R) + uSunColor * pow(max(dot(N, normalize(V + uSunDir)), 0.0), 420.0) * 5.0 * sunny;
          vec3 light = uSunColor * max(uSunDir.y, 0.0) * 0.3 + uAmbient * 0.42;
          float way = vDeep / max(0.25, V.y), thick = 1.0 - exp(-way * 0.62);
          vec3 body = mix(vec3(0.16, 0.5, 0.46), vec3(0.03, 0.3, 0.34), smoothstep(0.1, 1.2, way)) * light;
          // the net of light on the floor shows through
          float c1 = texture2D(tCaustics, vP.xz * 0.16 + uTime * vec2(0.013, 0.009)).r, c2 = texture2D(tCaustics, vP.xz * 0.21 - uTime * vec2(0.011, -0.012)).g;
          float net = (min(c1, c2) * 2.2 + c1 * c2) * smoothstep(0.05, 0.3, vDeep) * sunny * uDay;
          float a = thick * 0.62;
          vec3 col = mix(body, sky, fres / max(fres + a * (1.0 - fres), 0.001));
          float alpha = fres + a * (1.0 - fres);
          col += uSunColor * net * 0.04 / max(alpha, 0.2); alpha = max(alpha, net * 0.1);
          float lip = smoothstep(0.09, 0.02, vDeep);
          alpha *= 1.0 - lip * 0.6;
          col = applyFog(col, dist);
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 11; mesh.matrixAutoUpdate = false;
    return mesh;
  }
  /** where the water of a pool was touched last: x, z, seconds since, how hard */
  readonly touch = { value: new THREE.Vector4(0, 0, 99, 0) };
}
