import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { G, GLSL_COMMON, allUniforms } from '../render/globals';
import type { World } from './World';

const CHUNK = 64;                         // cells per chunk side
const STRIDES = [1, 2, 4, 8];
const LOD_DIST = [150, 330, 660];

interface Chunk { cx: number; cz: number; lods: THREE.Mesh[]; current: number; center: THREE.Vector3; radius: number }

export class Terrain {
  readonly group = new THREE.Group();
  readonly material: THREE.MeshStandardMaterial;
  private chunks: Chunk[] = [];

  constructor(private world: World, assets: GameAssets) {
    this.material = this.makeMaterial(assets);
    const n = world.n, per = (n - 1) / CHUNK;
    const indexCache = new Map<number, THREE.BufferAttribute>();
    for (let cz = 0; cz < per; cz++) for (let cx = 0; cx < per; cx++) {
      let maxH = -1e9, minH = 1e9;
      for (let j = 0; j <= CHUNK; j += 4) for (let i = 0; i <= CHUNK; i += 4) {
        const h = world.height[(cz * CHUNK + j) * n + cx * CHUNK + i];
        if (h > maxH) maxH = h; if (h < minH) minH = h;
      }
      if (maxH < -14) continue; // deep sea floor is never visible
      const lods: THREE.Mesh[] = [];
      for (let l = 0; l < STRIDES.length; l++) {
        const mesh = new THREE.Mesh(this.buildGeometry(cx, cz, STRIDES[l], indexCache), this.material);
        mesh.receiveShadow = true;
        mesh.castShadow = false;
        mesh.visible = false;
        mesh.matrixAutoUpdate = false;
        this.group.add(mesh);
        lods.push(mesh);
      }
      const x0 = -world.half + cx * CHUNK * world.cell, z0 = -world.half + cz * CHUNK * world.cell, s = CHUNK * world.cell;
      this.chunks.push({ cx, cz, lods, current: -1, center: new THREE.Vector3(x0 + s / 2, (maxH + minH) / 2, z0 + s / 2), radius: s * 0.75 });
    }
  }

  private buildGeometry(cx: number, cz: number, stride: number, cache: Map<number, THREE.BufferAttribute>): THREE.BufferGeometry {
    const w = this.world, n = w.n, H = w.height;
    const m = CHUNK / stride + 1;               // verts per side
    const skirt = 4 * (m - 1);
    const pos = new Float32Array((m * m + skirt * 2) * 3);
    const nor = new Float32Array((m * m + skirt * 2) * 3);
    const hAt = (i: number, j: number) => H[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];
    let p = 0;
    const put = (gi: number, gj: number, drop: number) => {
      const h = hAt(gi, gj);
      pos[p] = -w.half + gi * w.cell; pos[p + 1] = h - drop; pos[p + 2] = -w.half + gj * w.cell;
      const nx = hAt(gi - 1, gj) - hAt(gi + 1, gj), nz = hAt(gi, gj - 1) - hAt(gi, gj + 1), ny = 2 * w.cell;
      const l = Math.hypot(nx, ny, nz);
      nor[p] = nx / l; nor[p + 1] = ny / l; nor[p + 2] = nz / l;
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
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setIndex(index);
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }

  private makeMaterial(assets: GameAssets): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
    const t = assets.tex;
    const uniforms: Record<string, THREE.IUniform> = {
      ...allUniforms(),
      tSand: { value: t.sand }, tGrass: { value: t.grass }, tDirt: { value: t.dirt }, tRock: { value: t.rock },
      tSandN: { value: t.sand_n }, tGrassN: { value: t.grass_n }, tDirtN: { value: t.dirt_n }, tRockN: { value: t.rock_n },
      tCaustics: { value: t.caustics },
    };
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNormal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = position;\nvWNormal = normal;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', /* glsl */ `#include <common>
          ${GLSL_COMMON}
          uniform sampler2D tSand, tGrass, tDirt, tRock, tSandN, tGrassN, tDirtN, tRockN, tCaustics;
          varying vec3 vWPos;
          varying vec3 vWNormal;
          vec3 gTerrainN;
          float gWet;
          vec4 triRock(sampler2D tex, vec3 p, vec3 n, float sc) {
            vec3 w = pow(abs(n), vec3(5.0)); w /= (w.x + w.y + w.z);
            return texture2D(tex, p.zy * sc) * w.x + texture2D(tex, p.xz * sc) * w.y + texture2D(tex, p.xy * sc) * w.z;
          }`)
        .replace('#include <map_fragment>', /* glsl */ `
          vec2 muv = mapUv(vWPos.xz);
          vec4 sp = texture2D(uSplatTex, muv);
          vec4 ax = texture2D(uAuxTex, muv);
          float camDist = distance(vWPos, uCamPos);
          float nearW = 1.0 - smoothstep(35.0, 120.0, camDist);
          vec3 macro = texture2D(uNoiseTex, vWPos.xz * 0.0031).rgb;
          vec3 macro2 = texture2D(uNoiseTex, vWPos.xz * 0.021 + 0.37).rgb;

          float wSand = sp.r, wDirt = sp.g, wRock = sp.b;
          // sharpen blends with fine noise so edges look natural instead of blurry
          float edgeN = (macro2.g - 0.5) * 0.55;
          wRock = smoothstep(0.32, 0.68, wRock + edgeN);
          // anything too steep to walk on is bare rock, so climbing faces read at a glance (see STEEP_ENTER in Player.ts)
          wRock = max(wRock, smoothstep(0.79, 0.71, normalize(vWNormal).y + edgeN * 0.06));
          wSand = smoothstep(0.3, 0.7, wSand + edgeN * 0.6) * (1.0 - wRock);
          wDirt = smoothstep(0.25, 0.75, wDirt + edgeN) * (1.0 - wRock) * (1.0 - wSand);
          float wGrass = max(0.0, 1.0 - wSand - wDirt - wRock);

          vec2 uvS = vWPos.xz * 0.31, uvG = vWPos.xz * 0.27, uvD = vWPos.xz * 0.29;
          vec3 cSand = mix(texture2D(tSand, uvS * 0.11).rgb, texture2D(tSand, uvS).rgb, 0.35 + 0.65 * nearW);
          vec3 cGrass = mix(texture2D(tGrass, uvG * 0.09).rgb, texture2D(tGrass, uvG).rgb, 0.3 + 0.7 * nearW);
          vec3 cDirt = mix(texture2D(tDirt, uvD * 0.13).rgb, texture2D(tDirt, uvD).rgb, 0.4 + 0.6 * nearW);
          vec3 wn = normalize(vWNormal);
          vec3 cRock = mix(triRock(tRock, vWPos, wn, 0.021).rgb, triRock(tRock, vWPos, wn, 0.14).rgb, 0.35 + 0.4 * nearW);

          // grass: lush & dark under the jungle canopy, sunny yellow-green on open meadows
          float shadeF = ax.b;
          cGrass *= mix(vec3(0.74, 0.72, 0.56), vec3(0.4, 0.55, 0.42), shadeF);
          cGrass *= 0.82 + 0.4 * macro.r;
          cGrass = mix(cGrass, cGrass * vec3(1.15, 1.08, 0.7), smoothstep(0.55, 0.8, macro.b) * (1.0 - shadeF) * 0.6);
          cDirt *= mix(vec3(1.0), vec3(0.62, 0.6, 0.58), shadeF * 0.8);
          cSand *= 0.93 + 0.14 * macro.g;
          // rock: warm cliffs low down, cooler grey near the summit, darker strata
          cRock *= mix(vec3(1.06, 0.98, 0.88), vec3(0.9, 0.93, 1.0), smoothstep(40.0, 150.0, vWPos.y));
          cRock *= 0.78 + 0.45 * macro.g;
          // moss creeping onto flat rock in the lowlands
          float moss = smoothstep(0.78, 0.95, wn.y) * smoothstep(0.45, 0.7, macro2.r) * (1.0 - smoothstep(60.0, 110.0, vWPos.y)) * step(0.5, vWPos.y);
          // hanging moss and fern streaks on shaded lowland cliffs
          float hang = smoothstep(0.42, 0.7, texture2D(uNoiseTex, vec2((vWPos.x + vWPos.z) * 0.03, vWPos.y * 0.005)).r + macro2.g * 0.25 - 0.1);
          hang *= (1.0 - smoothstep(70.0, 125.0, vWPos.y)) * step(0.5, vWPos.y) * (0.45 + 0.55 * shadeF) * smoothstep(0.1, 0.45, wn.y + 0.25);
          cRock = mix(cRock, cGrass * 0.8, moss * 0.7);
          cRock = mix(cRock, vec3(0.13, 0.22, 0.06) * (0.7 + 0.6 * macro.g), hang * 0.5);

          vec3 albedo = cSand * wSand + cGrass * wGrass + cDirt * wDirt + cRock * wRock;

          // wet sand along the waterline + darker seabed
          float waterline = 0.12 + 0.07 * sin(uTime * 0.55 + vWPos.x * 0.021 + vWPos.z * 0.017);
          gWet = (1.0 - smoothstep(waterline, waterline + 0.55, vWPos.y)) * step(-900.0, vWPos.y);
          gWet *= 1.0 - smoothstep(1.2, 3.0, abs(vWPos.y - 0.2)) * 0.0;
          float seaMask = 1.0 - smoothstep(1.4, 1.6, vWPos.y);
          gWet *= seaMask;
          albedo *= mix(1.0, 0.62, gWet * (wSand + wDirt * 0.5));
          // underwater caustics
          if (vWPos.y < waterline + 0.05) {
            float depth = waterline - vWPos.y;
            vec2 cuv = vWPos.xz * 0.11;
            float c1 = texture2D(tCaustics, cuv + vec2(uTime * 0.021, uTime * 0.013)).r;
            float c2 = texture2D(tCaustics, cuv * 1.3 - vec2(uTime * 0.017, -uTime * 0.019)).g;
            float ca = min(c1, c2) * 2.6 + c1 * c2;
            albedo *= 1.0 + ca * 0.9 * smoothstep(0.0, 0.5, depth) * exp(-depth * 0.16) * uDay;
          }
          diffuseColor.rgb = albedo;
          gTerrainN = vec3(0.0);
          {
            vec3 nS = mix(texture2D(tSandN, uvS * 0.11).xyz, texture2D(tSandN, uvS).xyz, 0.4 + 0.6 * nearW) * 2.0 - 1.0;
            vec3 nG = texture2D(tGrassN, uvG).xyz * 2.0 - 1.0;
            vec3 nD = texture2D(tDirtN, uvD).xyz * 2.0 - 1.0;
            vec3 nR = mix(triRock(tRockN, vWPos, wn, 0.021).xyz, triRock(tRockN, vWPos, wn, 0.14).xyz, 0.5) * 2.0 - 1.0;
            vec3 nb = nS * wSand * 0.55 + nG * wGrass * 0.5 * nearW + nD * wDirt * 0.8 + nR * wRock * 1.5;
            gTerrainN = vec3(nb.x, 0.0, nb.y);
          }
          float gRough = wSand * 0.92 + wGrass * 0.95 + wDirt * 0.95 + wRock * 0.82;
          gRough = mix(gRough, 0.28, gWet * wSand * 0.85);
        `)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
        .replace('#include <normal_fragment_maps>', /* glsl */ `
          {
            vec3 wN = normalize(normalize(vWNormal) + gTerrainN * 0.9);
            normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);
          }`);
    };
    mat.customProgramCacheKey = () => 'terrain-v2';
    return mat;
  }

  update(camPos: THREE.Vector3): void {
    for (const c of this.chunks) {
      const d = Math.max(0, Math.hypot(camPos.x - c.center.x, camPos.z - c.center.z, (camPos.y - c.center.y) * 0.5) - c.radius * 0.6);
      let l = 0;
      while (l < LOD_DIST.length && d > LOD_DIST[l]) l++;
      if (l !== c.current) {
        if (c.current >= 0) c.lods[c.current].visible = false;
        c.lods[l].visible = true;
        c.current = l;
      }
    }
  }
}
// keep the tree-shaker from dropping the shared uniform module in dev builds
void G;
