import * as THREE from 'three';
import { lampLit } from '../render/lamps';
import type { GameAssets } from '../core/Assets';
import { G, GLSL_COMMON, allUniforms } from '../render/globals';
import { ROCK_TONE } from '../render/rockTone';
import { putBack, uploadOnly, whenRestored } from '../render/lost';
import { WET_GLSL, WET_GROUND, WET_GROUND_LIGHT } from '../render/wet';
import type { IsleSquare } from './isles/data';
import type { World } from './World';

const CHUNK = 64;                         // cells per chunk side
const STRIDES = [1, 2, 4, 8];
const LOD_DIST = [150, 330, 660];
/** The same for the squares of finer ground (see isles/ground.ts): 0.39 m from point to point, 0.78, 1.56 as on the big island … */
const FINE_STRIDES = [1, 2, 4, 8, 16], FINE_DIST = [38, 95, 620, 1300];

/** `lods[0]`: the ground close by, a mesh of its own. `far`: the plainer ones, as numbers in the batch that draws them all at once (a chunk with a hole in it has meshes instead). */
interface Chunk { cx: number; cz: number; lods: THREE.Mesh[]; far: number[]; dist: number[]; current: number; center: THREE.Vector3; radius: number; deep: boolean }

/** One of the plainer grounds: its points, whose it is, and how to work it out again. */
type Far = [THREE.BufferGeometry, Chunk, () => THREE.BufferGeometry];

/**
 * A hole in the ground (a cave mouth). `volume` holds a block of the cave's distance field, 128 = on the rock and
 * 64 steps to the metre; the ground is not drawn where it lies inside the air of the passage.
 */
export interface TerrainHole { cx: number; cz: number; volume: THREE.Data3DTexture; origin: THREE.Vector3; size: THREE.Vector3 }

/**
 * A square of `cells` by `cells` with a skirt hanging from its edge, which hides the cracks between levels of detail.
 * `put(i, j, positions, normals, vertex, drop)` writes one corner. Squares of the same size share their index.
 */
function gridGeometry(cells: number, drop: number, cache: Map<number, THREE.BufferAttribute>, put: (i: number, j: number, pos: Float32Array, nor: Int16Array, v: number, drop: number) => void): THREE.BufferGeometry {
  const m = cells + 1, skirt = 4 * cells, count = m * m + skirt * 2, pos = new Float32Array(count * 3), nor = new Int16Array(count * 4);
  let v = 0;
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) put(i, j, pos, nor, v++, 0);
  for (const down of [0, drop]) for (let side = 0; side < 4; side++) for (let k = 0; k < cells; k++) {
    if (side === 0) put(k, 0, pos, nor, v++, down); else if (side === 1) put(cells, k, pos, nor, v++, down);
    else if (side === 2) put(cells - k, cells, pos, nor, v++, down); else put(0, cells - k, pos, nor, v++, down);
  }
  const key = -cells;                        // (the big island's chunks file theirs under the stride)
  let index = cache.get(key);
  if (!index) {
    const idx = new Uint32Array((cells * cells + skirt) * 6);
    let q = 0;
    for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) { const a = j * m + i, b = a + 1, c = a + m, d = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
    for (let k = 0; k < skirt; k++) { const a = m * m + k, b = m * m + ((k + 1) % skirt), c = a + skirt, d = b + skirt; idx[q++] = a; idx[q++] = b; idx[q++] = c; idx[q++] = b; idx[q++] = d; idx[q++] = c; }
    cache.set(key, index = new THREE.BufferAttribute(idx, 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setIndex(index);
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

export class Terrain {
  readonly group = new THREE.Group();
  readonly material: THREE.MeshStandardMaterial;
  private chunks: Chunk[] = [];
  private readonly far: THREE.BatchedMesh;
  private readonly indexCache = new Map<number, THREE.BufferAttribute>();

  constructor(private world: World, private assets: GameAssets) {
    this.material = this.makeMaterial(assets);
    const near: [THREE.BufferGeometry, () => THREE.BufferGeometry][] = [];
    const n = world.n, per = (n - 1) / CHUNK;
    const indexCache = this.indexCache, plain: Far[] = [];
    for (let cz = 0; cz < per; cz++) for (let cx = 0; cx < per; cx++) {
      if (this.fineChunk(cx, cz, near, plain)) continue;
      let maxH = -1e9, minH = 1e9;
      for (let j = 0; j <= CHUNK; j += 4) for (let i = 0; i <= CHUNK; i += 4) {
        const h = world.height[(cz * CHUNK + j) * n + cx * CHUNK + i];
        if (h > maxH) maxH = h; if (h < minH) minH = h;
      }
      // Sea floor deeper than this cannot be seen through the water from above: it is only drawn for a diver nearby.
      // Out past the edge of where anyone can swim it is never seen at all.
      const deep = maxH < -14;
      const x0 = -world.half + cx * CHUNK * world.cell, z0 = -world.half + cz * CHUNK * world.cell, s = CHUNK * world.cell;
      if (deep && Math.hypot(Math.max(Math.abs(x0 + s / 2) - s / 2, 0), Math.max(Math.abs(z0 + s / 2) - s / 2, 0)) > 860) continue;
      const build = (l: number) => () => this.buildGeometry(cx, cz, STRIDES[l], indexCache), geo = build(0)();
      near.push([geo, build(0)]);
      const chunk: Chunk = { cx, cz, lods: [this.tile(geo, this.material)], far: [], dist: LOD_DIST, current: -1, center: new THREE.Vector3(x0 + s / 2, (maxH + minH) / 2, z0 + s / 2), radius: s * 0.75, deep };
      for (let l = 1; l < STRIDES.length; l++) plain.push([build(l)(), chunk, build(l)]);
      this.chunks.push(chunk);
    }
    // everything beyond the first ring in one draw: it was sixty draw calls in any view across the island
    const sum = (f: (g: THREE.BufferGeometry) => number) => plain.reduce((t, [g]) => t + f(g), 0);
    this.far = new THREE.BatchedMesh(plain.length, sum((g) => g.getAttribute('position').count), sum((g) => g.index!.count), this.material);
    this.far.name = 'ground-far';
    this.far.receiveShadow = true; this.far.castShadow = false; this.far.sortObjects = false; this.far.frustumCulled = false;       // (each piece is still asked whether it is in view)
    this.far.matrixAutoUpdate = false;
    const pieces = plain.map(([g, chunk, build]) => {
      const id = this.far.addGeometry(g), i = this.far.addInstance(id);
      this.far.setMatrixAt(i, _one); this.far.setVisibleAt(i, false);
      this.far.getBoundingSphereAt(id, _s);         // worked out now, while the points are still there
      chunk.far.push(i);
      return [id, build] as const;
    });
    this.group.add(this.far);
    {
      const all = [...Object.values(this.far.geometry.attributes), this.far.geometry.index!].map((a) => [a as THREE.BufferAttribute, a.array.length] as const);
      whenRestored(() => {
        for (const [a, n] of all) a.array = new (a.array.constructor as Float32ArrayConstructor)(n);
        for (const [id, build] of pieces) this.far.setGeometryAt(id, build());
      });
      for (const [a] of all) a.clearUpdateRanges();
      uploadOnly(this.far.geometry, true);
    }
    // 30 MB that nothing in the game reads: it lives on the graphics card, and is worked out again if that is taken away
    for (const [geo] of near) uploadOnly(geo);
    whenRestored(() => { for (const [geo, build] of near) putBack(geo, build()); });
  }

  /** A chunk whose ground is known more closely is made of squares with levels of their own. False when it is an ordinary one. */
  private fineChunk(cx: number, cz: number, near: [THREE.BufferGeometry, () => THREE.BufferGeometry][], plain: Far[]): boolean {
    const w = this.world, f = w.fine, s = CHUNK * w.cell, x0 = -w.half + cx * s, z0 = -w.half + cz * s;
    if (!f?.squareAt(x0 + 1, z0 + 1)) return false;
    for (let b = 0; b < s - 1; b += f.tile) for (let a = 0; a < s - 1; a += f.tile) {
      const square = f.squareAt(x0 + a + 1, z0 + b + 1)!;
      let maxH = -1e9, minH = 1e9;
      for (const h of square.h) { if (h > maxH) maxH = h; if (h < minH) minH = h; }
      const first = maxH < 0.15 ? 2 : 0;                      // the bed of the sea needs no such detail
      const build = (l: number) => () => this.buildFine(square, FINE_STRIDES[l], this.indexCache), geo = build(first)();
      near.push([geo, build(first)]);
      const chunk: Chunk = { cx, cz, lods: [this.tile(geo, this.material)], far: [], dist: FINE_DIST.slice(first), current: -1, center: new THREE.Vector3(square.x + f.tile / 2, (maxH + minH) / 2, square.z + f.tile / 2), radius: f.tile * 0.75, deep: maxH < -14 };
      for (let l = first + 1; l < FINE_STRIDES.length; l++) plain.push([build(l)(), chunk, build(l)]);
      this.chunks.push(chunk);
    }
    return true;
  }

  private buildFine(q: IsleSquare, stride: number, cache: Map<number, THREE.BufferAttribute>): THREE.BufferGeometry {
    const f = this.world.fine!, n = f.n, d = f.cell, e = stride * d;
    const hAt = (i: number, j: number) => (i >= 0 && j >= 0 && i < n && j < n ? q.h[j * n + i] : this.world.surfaceTerrainAt(q.x + i * d, q.z + j * d));
    return gridGeometry((n - 1) / stride, stride * 0.35 + 0.5, cache, (i, j, pos, nor, v, drop) => {
      const a = i * stride, b = j * stride;
      if (drop > 0) {      // where the edge runs up a cliff, the square next door, drawn finer or coarser, may lie metres lower: reach down to the lowest it can be
        const reach = Math.max(8, stride * 2), alongX = b === 0 || b === n - 1, alongZ = a === 0 || a === n - 1;
        let low = Infinity;
        for (let k = -reach; k <= reach; k++) { if (alongX) low = Math.min(low, hAt(a + k, b)); if (alongZ) low = Math.min(low, hAt(a, b + k)); }
        drop = Math.max(drop, hAt(a, b) - low + 0.4);
      }
      pos[v * 3] = q.x + a * d; pos[v * 3 + 1] = hAt(a, b) - drop; pos[v * 3 + 2] = q.z + b * d;
      // on steep faces the slope is taken over a metre and a half: point by point, every little rill would be a stripe of light
      let nx = hAt(a - stride, b) - hAt(a + stride, b), nz = hAt(a, b - stride) - hAt(a, b + stride), ny = 2 * e;
      const wide = Math.min(1, Math.max(0, Math.hypot(nx, nz) / ny - 0.9)), r = Math.max(stride, 3);
      if (wide > 0 && r > stride) {
        const k = stride / r * wide;
        nx = nx * (1 - wide) + (hAt(a - r, b) - hAt(a + r, b)) * k; nz = nz * (1 - wide) + (hAt(a, b - r) - hAt(a, b + r)) * k;
      }
      const s = 32767 / Math.hypot(nx, ny, nz);
      nor[v * 4] = nx * s; nor[v * 4 + 1] = ny * s; nor[v * 4 + 2] = nz * s;
    });
  }

  private tile(geo: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true; mesh.castShadow = false; mesh.visible = false; mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
    return mesh;
  }

  private show(c: Chunk, level: number, on: boolean): void {
    if (c.lods[level]) c.lods[level].visible = on; else this.far.setVisibleAt(c.far[level - 1], on);
  }

  private buildGeometry(cx: number, cz: number, stride: number, cache: Map<number, THREE.BufferAttribute>): THREE.BufferGeometry {
    const w = this.world, n = w.n, H = w.height;
    const m = CHUNK / stride + 1;               // verts per side
    const skirt = 4 * (m - 1);
    const pos = new Float32Array((m * m + skirt * 2) * 3);
    const nor = new Int16Array((m * m + skirt * 2) * 4);            // (four 16-bit numbers: a third less memory than floats)
    const hAt = (i: number, j: number) => H[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];
    let p = 0;
    const put = (gi: number, gj: number, drop: number) => {
      const h = hAt(gi, gj);
      pos[p] = -w.half + gi * w.cell; pos[p + 1] = h - drop; pos[p + 2] = -w.half + gj * w.cell;
      let nx = hAt(gi - 1, gj) - hAt(gi + 1, gj), nz = hAt(gi, gj - 1) - hAt(gi, gj + 1);
      const ny = 2 * w.cell, steep = Math.min(1, Math.max(0, Math.hypot(nx, nz) / ny - 1.6));
      if (steep > 0) {
        // a wall that runs askew to the grid goes up in steps, and lit step by step it was striped from top to bottom: take in the neighbours
        let sx = 0, sz = 0;
        for (let k = -2; k <= 2; k++) {
          const f = (3 - Math.abs(k)) / 9;
          sx += f * (hAt(gi - 2, gj + k) - hAt(gi + 2, gj + k)) / 2; sz += f * (hAt(gi + k, gj - 2) - hAt(gi + k, gj + 2)) / 2;
        }
        nx += (sx - nx) * steep; nz += (sz - nz) * steep;
      }
      const l = Math.hypot(nx, ny, nz);
      const k = p / 3 * 4, s = 32767 / l;
      nor[k] = nx * s; nor[k + 1] = ny * s; nor[k + 2] = nz * s;
      p += 3;
    };
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) put(cx * CHUNK + i * stride, cz * CHUNK + j * stride, 0);
    // skirt: perimeter ring duplicated (top) + dropped copy
    const ring: [number, number][] = [];
    for (let i = 0; i < m - 1; i++) ring.push([i, 0]);
    for (let j = 0; j < m - 1; j++) ring.push([m - 1, j]);
    for (let i = m - 1; i > 0; i--) ring.push([i, m - 1]);
    for (let j = m - 1; j > 0; j--) ring.push([0, j]);
    const drop = stride * 1.2 + 0.6;
    for (const [i, j] of ring) put(cx * CHUNK + i * stride, cz * CHUNK + j * stride, 0);
    for (const [i, j] of ring) put(cx * CHUNK + i * stride, cz * CHUNK + j * stride, drop);

    let index = cache.get(stride);
    if (!index) {
      const quads = (m - 1) * (m - 1) + skirt;
      const idx = new Uint32Array(quads * 6);
      let q = 0;
      for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) {
        const a = j * m + i, b = a + 1, c = a + m, d = c + 1;
        idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d;
      }
      const base = m * m;
      for (let k = 0; k < skirt; k++) {
        const a = base + k, b = base + ((k + 1) % skirt), c = a + skirt, d = b + skirt;
        idx[q++] = a; idx[q++] = b; idx[q++] = c; idx[q++] = b; idx[q++] = d; idx[q++] = c;
      }
      index = new THREE.BufferAttribute(idx, 1);
      cache.set(stride, index);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    g.setIndex(index);
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }

  /** Open the ground where a cave mouth is. One hole per terrain chunk (100 m). */
  cutHoles(holes: TerrainHole[]): void {
    for (const h of holes) {
      const chunk = this.chunks.find((c) => c.cx === h.cx && c.cz === h.cz);
      if (!chunk) continue;
      const mat = this.makeMaterial(this.assets, h);
      for (let l = chunk.lods.length; l < STRIDES.length; l++) chunk.lods.push(this.tile(this.buildGeometry(h.cx, h.cz, STRIDES[l], this.indexCache), mat));
      for (const m of chunk.lods) m.material = mat;
    }
  }

  private makeMaterial(assets: GameAssets, hole?: TerrainHole): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
    const t = assets.tex;
    const uniforms: Record<string, THREE.IUniform> = {
      ...allUniforms(),
      tLayC: { value: assets.terrain.color }, tLayN: { value: assets.terrain.normal },
      tCaustics: { value: t.caustics },
    };
    if (hole) {
      uniforms.uHoleVol = { value: hole.volume }; uniforms.uHoleOrigin = { value: hole.origin }; uniforms.uHoleSize = { value: hole.size };
      mat.defines = { ...mat.defines, CAVE_HOLE: '' };
    }
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNormal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = position;\nvWNormal = normal;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', /* glsl */ `#include <common>
          ${GLSL_COMMON}
          ${WET_GLSL}
          uniform highp sampler2DArray tLayC;
          uniform highp sampler2DArray tLayN;
          uniform sampler2D tCaustics;
          #ifdef CAVE_HOLE
          float gMouth = 0.0;
          uniform highp sampler3D uHoleVol;
          uniform vec3 uHoleOrigin;
          uniform vec3 uHoleSize;
          #endif
          varying vec3 vWPos;
          varying vec3 vWNormal;
          vec3 gTerrainN;
          float gWet;
          float gRough;

          // layer order matches tools/assets/pack_terrain.mjs
          const float L_SAND = 0.0, L_RIPPLE = 1.0, L_GRASS = 2.0, L_LITTER = 3.0, L_DIRT = 4.0, L_CLIFF = 5.0, L_SUMMIT = 6.0, L_MOSS = 7.0, L_PEBBLE = 8.0, L_CRAG = 9.0;
          ${ROCK_TONE}

          float gNearW;
          // one layer, flat (xz) mapping; near tile blends into a larger far tile to hide repetition.  c.a / n.z = height
          void layerFlat(float layer, vec2 xz, float tile, out vec3 c, out vec3 n) {
            vec2 uv = xz / tile;
            vec2 dx = dFdx(uv), dy = dFdy(uv);
            c = vec3(0.0); n = vec3(0.0);
            if (gNearW > 0.004) {
              c += textureGrad(tLayC, vec3(uv, layer), dx, dy).rgb * gNearW;
              n += textureGrad(tLayN, vec3(uv, layer), dx, dy).rgb * gNearW;
            }
            if (gNearW < 0.996) {
              const float K = 0.23;
              vec2 uf = uv * K + 0.37;
              c += textureGrad(tLayC, vec3(uf, layer), dx * K, dy * K).rgb * (1.0 - gNearW);
              n += textureGrad(tLayN, vec3(uf, layer), dx * K, dy * K).rgb * (1.0 - gNearW);
            }
            n.xy = n.xy * 2.0 - 1.0;
          }
          // triplanar rock; returns world-space normal offset in wn
          void layerTri(float layer, vec3 p, vec3 nrm, float tile, out vec3 c, out vec3 wn, out float h) {
            vec3 w = pow(abs(nrm), vec3(6.0)); w /= (w.x + w.y + w.z);
            c = vec3(0.0); wn = vec3(0.0); h = 0.0;
            for (int pass = 0; pass < 2; pass++) {
              float k = pass == 0 ? 1.0 : 0.19;
              float pw = pass == 0 ? gNearW : 1.0 - gNearW;
              if (pw < 0.004) continue;
              vec3 q = p / tile * k + float(pass) * 0.41;
              if (w.x > 0.01) {
                vec2 uv = q.zy; vec2 dx = dFdx(uv), dy = dFdy(uv);
                vec3 t = textureGrad(tLayN, vec3(uv, layer), dx, dy).rgb;
                c += textureGrad(tLayC, vec3(uv, layer), dx, dy).rgb * w.x * pw;
                vec2 tn = t.xy * 2.0 - 1.0;
                wn += vec3(0.0, tn.y, tn.x) * w.x * pw; h += t.z * w.x * pw;
              }
              if (w.y > 0.01) {
                vec2 uv = q.xz; vec2 dx = dFdx(uv), dy = dFdy(uv);
                vec3 t = textureGrad(tLayN, vec3(uv, layer), dx, dy).rgb;
                c += textureGrad(tLayC, vec3(uv, layer), dx, dy).rgb * w.y * pw;
                vec2 tn = t.xy * 2.0 - 1.0;
                wn += vec3(tn.x, 0.0, tn.y) * w.y * pw; h += t.z * w.y * pw;
              }
              if (w.z > 0.01) {
                vec2 uv = q.xy; vec2 dx = dFdx(uv), dy = dFdy(uv);
                vec3 t = textureGrad(tLayN, vec3(uv, layer), dx, dy).rgb;
                c += textureGrad(tLayC, vec3(uv, layer), dx, dy).rgb * w.z * pw;
                vec2 tn = t.xy * 2.0 - 1.0;
                wn += vec3(tn.x, tn.y, 0.0) * w.z * pw; h += t.z * w.z * pw;
              }
            }
          }
          // the layer of whole cliffs, at one size; only the two faces that count most
          void cragTri(vec3 p, vec3 nrm, float tile, out vec3 c, out vec3 wn, out float h) {
            vec3 w = pow(abs(nrm), vec3(4.0)); w = max(w - 0.06, 0.0); w /= (w.x + w.y + w.z);
            vec3 q = p / tile; vec3 dx = dFdx(q), dy = dFdy(q);
            c = vec3(0.0); wn = vec3(0.0); h = 0.0;
            if (w.x > 0.0) {
              vec3 t = textureGrad(tLayN, vec3(q.zy, L_CRAG), dx.zy, dy.zy).rgb; vec2 tn = t.xy * 2.0 - 1.0;
              c += textureGrad(tLayC, vec3(q.zy, L_CRAG), dx.zy, dy.zy).rgb * w.x; wn += vec3(0.0, tn.y, tn.x) * w.x; h += t.z * w.x;
            }
            if (w.y > 0.0) {
              vec3 t = textureGrad(tLayN, vec3(q.xz, L_CRAG), dx.xz, dy.xz).rgb; vec2 tn = t.xy * 2.0 - 1.0;
              c += textureGrad(tLayC, vec3(q.xz, L_CRAG), dx.xz, dy.xz).rgb * w.y; wn += vec3(tn.x, 0.0, tn.y) * w.y; h += t.z * w.y;
            }
            if (w.z > 0.0) {
              vec3 t = textureGrad(tLayN, vec3(q.xy, L_CRAG), dx.xy, dy.xy).rgb; vec2 tn = t.xy * 2.0 - 1.0;
              c += textureGrad(tLayC, vec3(q.xy, L_CRAG), dx.xy, dy.xy).rgb * w.z; wn += vec3(tn.x, tn.y, 0.0) * w.z; h += t.z * w.z;
            }
          }`)
        .replace('#include <map_fragment>', /* glsl */ `
          #ifdef CAVE_HOLE
          {
            // a cave mouth: nothing is drawn where the ground lies inside the passage (some centimetres in)
            vec3 hq = (vWPos - uHoleOrigin) / uHoleSize;
            if (hq.x > 0.0 && hq.y > 0.0 && hq.z > 0.0 && hq.x < 1.0 && hq.y < 1.0 && hq.z < 1.0 && texture(uHoleVol, hq).r < 0.4785) {
              // Far off, the passage behind the mouth is not drawn: there the opening is filled with its darkness instead
              // of being left open to the sky behind the island. It changes over grain by grain.
              float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
              if (distance(cameraPosition, vWPos) < mix(72.0, 98.0, grain)) discard;
              gMouth = 1.0;
            }
          }
          #endif
          vec2 muv = mapUv(vWPos.xz);
          vec4 sp = texture2D(uSplatTex, muv);
          vec4 ax = texture2D(uAuxTex, muv);
          float camDist = distance(vWPos, uCamPos);
          gNearW = 1.0 - smoothstep(28.0, 95.0, camDist);
          vec3 macro = texture2D(uNoiseTex, vWPos.xz * 0.0031).rgb;
          vec3 macro2 = texture2D(uNoiseTex, vWPos.xz * 0.021 + 0.37).rgb;
          vec3 fine = texture2D(uNoiseTex, vWPos.xz * 0.13 + 0.11).rgb;
          vec3 wn = normalize(vWNormal);
          float shadeF = ax.b;
          float y = vWPos.y;
          // under the sea the floor has sheer faces only a cell or two wide, where the smoothed normal still points up:
          // there the rock is mapped by the true face of each triangle, or its texture runs down the wall in streaks
          vec3 triN = wn;
          float subE = smoothstep(-0.6, -2.6, y);
          {
            vec3 fn = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
            if (fn.y < 0.0) fn = -fn;
            // (the walls of the gorge do the same: there wherever the two disagree)
            triN = normalize(mix(wn, fn, max(subE, smoothstep(0.08, 0.3, wn.y - fn.y))));
          }

          // ---- layer weights from the baked splat map
          // (three sizes of noise: with the coarse ones alone every border was a smooth blob, and the slopes looked like camouflage)
          vec3 grit = texture2D(uNoiseTex, vWPos.xz * 0.71 + vWPos.y * 0.23).rgb;
          float edgeN = (macro2.g - 0.5) * 0.34 + (fine.r - 0.5) * 0.3 + (grit.g - 0.5) * 0.3 * gNearW;
          float wRock = smoothstep(0.3, 0.7, sp.b + edgeN);
          // anything too steep to walk on is bare rock, so climbing faces read at a glance (see STEEP_ENTER in Player.ts)
          // (under the sea the splat map already says so, with a soft edge)
          wRock = max(wRock, smoothstep(0.8, 0.7, wn.y + edgeN * 0.17) * (1.0 - subE));
          float wSandAll = smoothstep(0.3, 0.7, sp.r + edgeN * 0.6) * (1.0 - wRock);
          float pathW = smoothstep(0.42, 0.8, sp.g + edgeN * 0.7);
          float wDirt = pathW * (1.0 - wRock) * (1.0 - wSandAll);
          float wGreen = max(0.0, 1.0 - wSandAll - wDirt - wRock);
          // leaf litter under the canopy, grass in the open
          float litterF = smoothstep(0.22, 0.6, shadeF + sp.g * 0.9 + (macro2.b - 0.5) * 0.5 + (fine.g - 0.5) * 0.45 + (grit.r - 0.5) * 0.35 * gNearW);
          float wLitter = wGreen * litterF;
          float wGrass = wGreen - wLitter;
          // tidal zone and sea bed use rippled sand
          float rippleF = 1.0 - smoothstep(0.1, 0.75, y + (macro2.r - 0.5) * 0.3);
          float wRipple = wSandAll * rippleF;
          float wSand = wSandAll - wRipple;
          // gravel: rock weight on flat low ground (river beds, shallow reefs), pebble bands on open shores
          float flatRock = smoothstep(0.86, 0.96, wn.y) * (1.0 - smoothstep(0.75, 0.55, triN.y) * subE) * (1.0 - smoothstep(100.0, 135.0, y));
          float wPebble = wRock * flatRock;
          wRock -= wPebble;

          float W[7]; vec3 C[7]; vec3 Nn[7];
          W[0] = wSand; W[1] = wRipple; W[2] = wGrass; W[3] = wLitter; W[4] = wDirt; W[5] = wPebble; W[6] = wRock;
          for (int i = 0; i < 7; i++) { C[i] = vec3(0.0); Nn[i] = vec3(0.0); }
          vec3 rockWN = vec3(0.0);
          const float TH = 0.004;
          if (W[0] > TH) { layerFlat(L_SAND, vWPos.xz, 2.6, C[0], Nn[0]); C[0] *= vec3(1.98, 1.86, 1.66) * (0.94 + 0.12 * macro.g); }
          if (W[1] > TH) { layerFlat(L_RIPPLE, vWPos.xz, 3.4, C[1], Nn[1]); C[1] *= vec3(1.04, 0.98, 0.9) * (0.94 + 0.12 * macro.g); }
          if (W[2] > TH) {
            layerFlat(L_GRASS, vWPos.xz, 2.3, C[2], Nn[2]);
            // lush and dark near the jungle, sunny yellow-green on open meadows
            C[2] *= mix(vec3(1.0, 1.06, 0.8), vec3(0.62, 0.86, 0.62), shadeF) * (0.8 + 0.42 * macro.r);
            C[2] = mix(C[2], C[2] * vec3(1.22, 1.1, 0.7), smoothstep(0.55, 0.8, macro.b) * (1.0 - shadeF) * 0.6);
          }
          if (W[3] > TH) { layerFlat(L_LITTER, vWPos.xz, 1.9, C[3], Nn[3]); C[3] *= vec3(0.86, 0.9, 0.78) * (0.78 + 0.4 * macro.r);
            // seedlings, moss and creepers over the fallen leaves: more of it in patches, and all of it from far away
            float creep = smoothstep(0.35, 0.62, fine.b * 0.6 + macro2.r * 0.4 + (grit.b - 0.5) * 0.3 * gNearW) * mix(0.72, 0.5, gNearW);
            C[3] = mix(C[3], vec3(0.075, 0.125, 0.03) * (0.6 + 1.1 * Nn[3].z) * (0.75 + 0.5 * macro.r), creep);
          }
          if (W[4] > TH) { layerFlat(L_DIRT, vWPos.xz, 3.1, C[4], Nn[4]); C[4] *= mix(vec3(1.18, 1.05, 0.92), vec3(0.8, 0.78, 0.74), shadeF * 0.8); }
          if (W[5] > TH) { layerFlat(L_PEBBLE, vWPos.xz, 2.9, C[5], Nn[5]); C[5] *= vec3(1.05, 1.02, 0.98); }
          if (W[6] > TH) {
            // (the islands off the bay are small mountains of their own: brown at the foot, grey at the top)
            float yRock = mix(y, 92.0 + (y - 15.0) * 1.8, step(455.0, vWPos.z) * step(abs(vWPos.x - 50.0), 280.0));
            // (noise looked up at a slant: seen from above only, it ran down every wall in stripes)
            vec2 ob = vWPos.xz + y * vec2(0.71, 0.53);
            vec3 big = texture2D(uNoiseTex, ob * 0.0043 + 0.19).rgb, mid = texture2D(uNoiseTex, ob * 0.021 + 0.37).rgb;
            float summitF = smoothstep(92.0, 150.0, yRock + (big.g - 0.5) * 60.0 + (mid.r - 0.5) * 30.0);
            float h, hb;
            // the rock is laid askew by slow noise, or its tile shows as a grid on the big bare faces
            float strat = texture2D(uNoiseTex, vec2((vWPos.x + vWPos.z * 0.6) * 0.0047 + big.r * 0.1, y * 0.031 + mid.g * 0.12)).g;
            // (from a coarse level of the noise: its small details would curl the grain of the stone up close)
            vec3 askew = (textureLod(uNoiseTex, vWPos.xz * 0.0047, 4.0).rgb - 0.5 + (textureLod(uNoiseTex, vec2(vWPos.x - vWPos.z, y) * 0.0061, 4.0).gbr - 0.5)) * vec3(9.0, 6.0, 9.0) * (1.0 - subE);
            layerTri(summitF > 0.5 ? L_SUMMIT : L_CLIFF, vWPos + askew, triN, summitF > 0.5 ? 7.5 : 4.2, C[6], rockWN, h);
            // the build of the whole cliff, blocks and ledges metres across, laid over the grain of the stone
            vec3 cb, nB; float dry = 1.0 - subE;
            cragTri(vWPos + askew * 1.6, triN, 34.0, cb, nB, hb);
            rockWN = rockWN * 0.8 + nB * 0.85 * dry;
            Nn[6].z = h;
            C[6] = mix(C[6], rockTone(C[6], summitF, mid.b), dry) * (0.78 + 0.42 * big.g);
            // beds of paler and rustier stone, and grey weathering in patches
            C[6] *= mix(vec3(1.0), mix(vec3(0.72, 0.68, 0.64), vec3(1.2, 1.17, 1.1), smoothstep(0.3, 0.68, strat)), 0.8 * dry);
            C[6] = mix(C[6], vec3(dot(C[6], vec3(0.3, 0.55, 0.15))) * vec3(0.96, 1.0, 1.03), smoothstep(0.42, 0.66, mid.g * 0.6 + big.b * 0.4) * 0.55 * summitF);
            // crevices darker, ledges lighter
            C[6] *= 0.72 + 0.5 * h;
            C[6] *= mix(1.0, clamp(dot(cb, vec3(0.3, 0.55, 0.15)) / CRAG_LUM, 0.3, 1.5) * (0.55 + 0.75 * hb), 0.85 * dry);
            // moss on flatter rock and in the shade of the lowlands
            float mossW = smoothstep(0.55, 0.9, wn.y + (mid.r - 0.5) * 0.5 + shadeF * 0.25) * (1.0 - smoothstep(70.0, 120.0, y)) * step(0.6, y);
            mossW *= smoothstep(0.25, 0.6, h + mid.g * 0.5);
            if (mossW > 0.01) {
              vec3 mc, mn; layerFlat(L_MOSS, vWPos.xz, 3.0, mc, mn);
              C[6] = mix(C[6], mc * vec3(0.8, 0.95, 0.7), mossW * 0.85);
            }
            // hanging moss and fern streaks down shaded lowland cliffs
            float hang = smoothstep(0.42, 0.7, texture2D(uNoiseTex, vec2((vWPos.x + vWPos.z) * 0.03, y * 0.005)).r + mid.g * 0.25 - 0.1);
            hang *= (1.0 - smoothstep(70.0, 125.0, y)) * step(0.5, y) * (0.45 + 0.55 * shadeF) * smoothstep(0.1, 0.45, wn.y + 0.25);
            C[6] = mix(C[6], vec3(0.11, 0.19, 0.05) * (0.7 + 0.6 * big.g), hang * 0.45);
          }

          // ---- height blend: the layer that sticks up highest wins near transitions
          float ma = 0.0; float S[7];
          for (int i = 0; i < 7; i++) { S[i] = W[i] > TH ? W[i] + Nn[i].z * 0.55 : -1.0; ma = max(ma, S[i]); }
          ma -= 0.24;
          vec3 albedo = vec3(0.0); vec2 nb = vec2(0.0); float tot = 0.0; float rockB = 0.0; float pebB = 0.0;
          float ROUGH[7]; ROUGH[0] = 0.9; ROUGH[1] = 0.8; ROUGH[2] = 0.86; ROUGH[3] = 0.92; ROUGH[4] = 0.94; ROUGH[5] = 0.78; ROUGH[6] = 0.86;
          float NSTR[7]; NSTR[0] = 0.9; NSTR[1] = 1.1; NSTR[2] = 0.75; NSTR[3] = 1.0; NSTR[4] = 1.0; NSTR[5] = 1.25; NSTR[6] = 0.0;
          gRough = 0.0;
          for (int i = 0; i < 7; i++) {
            float b = max(S[i] - ma, 0.0);
            albedo += C[i] * b; nb += Nn[i].xy * NSTR[i] * b; gRough += ROUGH[i] * b; tot += b;
            if (i == 6) rockB = b;
            if (i == 5) pebB = b;
          }
          albedo /= tot; nb /= tot; gRough /= tot; rockB /= tot; pebB /= tot;

          // wet sand along the waterline + darker seabed
          float waterline = 0.12 + 0.07 * sin(uTime * 0.55 + vWPos.x * 0.021 + vWPos.z * 0.017);
          gWet = (1.0 - smoothstep(waterline, waterline + 0.55, y)) * (1.0 - smoothstep(1.4, 1.6, y));
          float sandy = wSandAll + wDirt * 0.5 + wPebble * 0.6;
          albedo *= mix(1.0, 0.6, gWet * sandy);
          // rock and earth that running water keeps wet (baked by Streams.ts)
          float damp = smoothstep(0.12, 0.75, 1.0 - ax.a + (fine.b - 0.5) * 0.35 + (macro2.g - 0.5) * 0.3) * (1.0 - gWet);
          albedo *= mix(vec3(1.0), vec3(0.4, 0.43, 0.42), damp);
          // the sea bed proper: reef rock is overgrown with pink and mauve crusts and olive turf, sand pales
          float sub = smoothstep(-0.6, -2.6, y);
          if (sub > 0.0) {
            float rk = clamp(rockB + pebB, 0.0, 1.0) * sub;
            // (noise looked up at a slant, so that it does not run down steep faces in streaks)
            vec2 ob = vWPos.xz + vWPos.y * vec2(0.71, 0.53);
            vec3 on1 = texture2D(uNoiseTex, ob * 0.021 + 0.37).rgb, on2 = texture2D(uNoiseTex, ob * 0.13 + 0.11).rgb;
            float patchA = smoothstep(0.38, 0.62, on1.b + (on2.g - 0.5) * 0.5);
            float patchB = smoothstep(0.42, 0.6, on1.r + (on2.b - 0.5) * 0.4);
            vec3 crust = mix(mix(vec3(1.02, 0.9, 0.74), vec3(1.3, 0.78, 0.92), patchA), vec3(0.8, 0.98, 0.56), patchB * smoothstep(0.5, 0.9, wn.y));
            float lum = dot(albedo, vec3(0.3, 0.5, 0.2));
            albedo = mix(albedo, mix(albedo, vec3(lum), 0.45) * crust * 1.3, rk * 0.85);
            albedo = mix(albedo, albedo * vec3(0.95, 0.99, 1.03), sub * (1.0 - rk));
            albedo *= seaLight(y);
          }
          // underwater caustics: sharp and bright in the shallows, wide and faint in the deep
          if (y < waterline + 0.05) {
            float depth = waterline - y;
            // the net of light leans a little with the sun's rays; followed all the way, it would be drawn out into streaks on slopes that turn away
            // (one size for all depths: a scale that changed with the depth would shear the net on every slope)
            vec2 cuv = (vWPos.xz - uSunDir.xz * 0.5 * (y / max(uSunDir.y, 0.35))) * 0.09;
            float c1 = texture2D(tCaustics, cuv + vec2(uTime * 0.021, uTime * 0.013)).r;
            float c2 = texture2D(tCaustics, cuv * 1.3 - vec2(uTime * 0.017, -uTime * 0.019)).g;
            float ca = min(c1, c2) * 2.6 + c1 * c2;
            albedo *= 1.0 + ca * 0.9 * smoothstep(0.0, 0.5, depth) * exp(-depth * 0.07) * uDay * (1.0 - uSky.y) * clamp(dot(wn, uSunDir) * 1.3, 0.0, 1.0) * smoothstep(0.42, 0.88, triN.y);
          }
          diffuseColor.rgb = albedo;
          gTerrainN = vec3(nb.x, 0.0, nb.y) * 0.85 + rockWN * rockB * 1.7;
          gRough = mix(gRough, 0.22, gWet * sandy * 0.85 * (1.0 - sub));
          gRough = mix(gRough, 0.5, damp);
          ${WET_GROUND}
          ${hole ? 'if (gMouth > 0.5) { diffuseColor.rgb = vec3(0.014, 0.010, 0.007); gRough = 1.0; }' : ''}
        `)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
        .replace('#include <normal_fragment_maps>', /* glsl */ `
          {
            vec3 wN = normalize(normalize(vWNormal) + gTerrainN);
            normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);
          }`)
        .replace('#include <opaque_fragment>', /* glsl */ `
          ${WET_GROUND_LIGHT}
          #include <opaque_fragment>`);
      lampLit(shader);
    };
    mat.userData.lampLit = true;
    mat.customProgramCacheKey = () => (hole ? 'terrain-v14-hole' : 'terrain-v14');
    return mat;
  }

  update(camPos: THREE.Vector3): void {
    const diving = G.uUnderwater.value > 0.5;
    for (const c of this.chunks) {
      const d = Math.max(0, Math.hypot(camPos.x - c.center.x, camPos.z - c.center.z, (camPos.y - c.center.y) * 0.5) - c.radius * 0.6);
      if (c.deep && !(diving && d < 170)) {       // under 14 m of water or more: hidden from above, and beyond sight for a diver far away
        if (c.current >= 0) { this.show(c, c.current, false); c.current = -1; }
        continue;
      }
      let l = 0;
      while (l < c.dist.length && d > c.dist[l]) l++;
      if (l !== c.current) {
        if (c.current >= 0) this.show(c, c.current, false);
        this.show(c, l, true);
        c.current = l;
      }
    }
  }
}
const _one = new THREE.Matrix4(), _s = new THREE.Sphere();
// keep the tree-shaker from dropping the shared uniform module in dev builds
void G;
