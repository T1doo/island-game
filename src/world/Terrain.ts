import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { G, GLSL_COMMON, WET_GLSL, allUniforms } from '../render/globals';
import { putBack, uploadOnly, whenRestored } from '../render/lost';
import type { World } from './World';

const CHUNK = 64;                         // cells per chunk side
const STRIDES = [1, 2, 4, 8];
const LOD_DIST = [150, 330, 660];

interface Chunk { cx: number; cz: number; lods: THREE.Mesh[]; current: number; center: THREE.Vector3; radius: number; deep: boolean }

/**
 * A hole in the ground (a cave mouth). `volume` holds a block of the cave's distance field, 128 = on the rock and
 * 64 steps to the metre; the ground is not drawn where it lies inside the air of the passage.
 */
export interface TerrainHole { cx: number; cz: number; volume: THREE.Data3DTexture; origin: THREE.Vector3; size: THREE.Vector3 }

export class Terrain {
  readonly group = new THREE.Group();
  readonly material: THREE.MeshStandardMaterial;
  private chunks: Chunk[] = [];

  constructor(private world: World, private assets: GameAssets) {
    this.material = this.makeMaterial(assets);
    const shapes: [THREE.BufferGeometry, number, number, number][] = [];
    const n = world.n, per = (n - 1) / CHUNK;
    const indexCache = new Map<number, THREE.BufferAttribute>();
    for (let cz = 0; cz < per; cz++) for (let cx = 0; cx < per; cx++) {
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
      const lods: THREE.Mesh[] = [];
      for (let l = 0; l < STRIDES.length; l++) {
        const geo = this.buildGeometry(cx, cz, STRIDES[l], indexCache);
        const mesh = new THREE.Mesh(geo, this.material);
        shapes.push([geo, cx, cz, STRIDES[l]]);
        mesh.receiveShadow = true;
        mesh.castShadow = false;
        mesh.visible = false;
        mesh.matrixAutoUpdate = false;
        this.group.add(mesh);
        lods.push(mesh);
      }
      this.chunks.push({ cx, cz, lods, current: -1, center: new THREE.Vector3(x0 + s / 2, (maxH + minH) / 2, z0 + s / 2), radius: s * 0.75, deep });
    }
    // 30 MB that nothing in the game reads: it lives on the graphics card, and is worked out again if that is taken away
    for (const [geo] of shapes) uploadOnly(geo);
    whenRestored(() => { for (const [geo, cx, cz, stride] of shapes) putBack(geo, this.buildGeometry(cx, cz, stride, indexCache)); });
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
      const nx = hAt(gi - 1, gj) - hAt(gi + 1, gj), nz = hAt(gi, gj - 1) - hAt(gi, gj + 1), ny = 2 * w.cell;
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
          float gPool = 0.0; float gShine = 0.0;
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
          vec3 gGlow;

          // layer order matches tools/assets/pack_terrain.mjs
          const float L_SAND = 0.0, L_RIPPLE = 1.0, L_GRASS = 2.0, L_LITTER = 3.0, L_DIRT = 4.0, L_CLIFF = 5.0, L_SUMMIT = 6.0, L_MOSS = 7.0, L_PEBBLE = 8.0;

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
          }`)
        .replace('#include <map_fragment>', /* glsl */ `
          #ifdef CAVE_HOLE
          {
            // a cave mouth: nothing is drawn where the ground lies inside the passage (a tenth of a metre in)
            vec3 hq = (vWPos - uHoleOrigin) / uHoleSize;
            if (hq.x > 0.0 && hq.y > 0.0 && hq.z > 0.0 && hq.x < 1.0 && hq.y < 1.0 && hq.z < 1.0 && texture(uHoleVol, hq).r < 0.4769) {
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
          if (subE > 0.0) {
            vec3 fn = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
            if (fn.y < 0.0) fn = -fn;
            triN = normalize(mix(wn, fn, subE));
          }

          // ---- layer weights from the baked splat map
          float edgeN = (macro2.g - 0.5) * 0.3 + (fine.r - 0.5) * 0.16;
          float wRock = smoothstep(0.3, 0.7, sp.b + edgeN);
          // anything too steep to walk on is bare rock, so climbing faces read at a glance (see STEEP_ENTER in Player.ts)
          // (under the sea the splat map already says so, with a soft edge)
          wRock = max(wRock, smoothstep(0.79, 0.71, wn.y + edgeN * 0.06) * (1.0 - subE));
          float wSandAll = smoothstep(0.3, 0.7, sp.r + edgeN * 0.6) * (1.0 - wRock);
          float pathW = smoothstep(0.42, 0.8, sp.g + edgeN * 0.7);
          float wDirt = pathW * (1.0 - wRock) * (1.0 - wSandAll);
          float wGreen = max(0.0, 1.0 - wSandAll - wDirt - wRock);
          // leaf litter under the canopy, grass in the open
          float litterF = smoothstep(0.22, 0.6, shadeF + sp.g * 0.9 + (macro2.b - 0.5) * 0.45 + (fine.g - 0.5) * 0.2);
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
          if (W[3] > TH) { layerFlat(L_LITTER, vWPos.xz, 1.9, C[3], Nn[3]); C[3] *= vec3(0.86, 0.9, 0.78) * (0.78 + 0.4 * macro.r); }
          if (W[4] > TH) { layerFlat(L_DIRT, vWPos.xz, 3.1, C[4], Nn[4]); C[4] *= mix(vec3(1.18, 1.05, 0.92), vec3(0.8, 0.78, 0.74), shadeF * 0.8); }
          if (W[5] > TH) { layerFlat(L_PEBBLE, vWPos.xz, 2.9, C[5], Nn[5]); C[5] *= vec3(1.05, 1.02, 0.98); }
          if (W[6] > TH) {
            float summitF = step(0.5, smoothstep(92.0, 150.0, y + (macro.g - 0.5) * 60.0 + (macro2.r - 0.5) * 22.0));
            float h;
            layerTri(mix(L_CLIFF, L_SUMMIT, summitF), vWPos, triN, mix(4.2, 3.4, summitF), C[6], rockWN, h);
            Nn[6].z = h;
            // warm brown cliffs low down, pale grey towards the summit
            C[6] *= mix(vec3(0.95, 0.9, 0.84), vec3(1.0, 1.04, 1.12), summitF) * (0.78 + 0.42 * macro.g);
            // crevices darker, ledges lighter
            C[6] *= 0.72 + 0.5 * h;
            // moss on flatter rock and in the shade of the lowlands
            float mossW = smoothstep(0.55, 0.9, wn.y + (macro2.r - 0.5) * 0.5 + shadeF * 0.25) * (1.0 - smoothstep(70.0, 120.0, y)) * step(0.6, y);
            mossW *= smoothstep(0.25, 0.6, h + macro2.g * 0.5);
            if (mossW > 0.01) {
              vec3 mc, mn; layerFlat(L_MOSS, vWPos.xz, 3.0, mc, mn);
              C[6] = mix(C[6], mc * vec3(0.8, 0.95, 0.7), mossW * 0.85);
            }
            // hanging moss and fern streaks down shaded lowland cliffs
            float hang = smoothstep(0.42, 0.7, texture2D(uNoiseTex, vec2((vWPos.x + vWPos.z) * 0.03, y * 0.005)).r + macro2.g * 0.25 - 0.1);
            hang *= (1.0 - smoothstep(70.0, 125.0, y)) * step(0.5, y) * (0.45 + 0.55 * shadeF) * smoothstep(0.1, 0.45, wn.y + 0.25);
            C[6] = mix(C[6], vec3(0.11, 0.19, 0.05) * (0.7 + 0.6 * macro.g), hang * 0.45);
          }

          // ---- height blend: the layer that sticks up highest wins near transitions
          float ma = 0.0; float S[7];
          for (int i = 0; i < 7; i++) { S[i] = W[i] > TH ? W[i] + Nn[i].z * 0.55 : -1.0; ma = max(ma, S[i]); }
          ma -= 0.16;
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
            albedo *= 1.0 + ca * 0.9 * smoothstep(0.0, 0.5, depth) * exp(-depth * 0.07) * uDay * clamp(dot(wn, uSunDir) * 1.3, 0.0, 1.0) * smoothstep(0.42, 0.88, triN.y);
          }
          diffuseColor.rgb = albedo;
          gTerrainN = vec3(nb.x, 0.0, nb.y) * 0.85 + rockWN * rockB * 1.7;
          gRough = mix(gRough, 0.22, gWet * sandy * 0.85 * (1.0 - sub));
          if (uRain.y > 0.0 && y > 0.05) {
            // rain: what drinks water turns dark, stone and leaves only shine, and the hollows of paths and flat ground fill up
            float open = openAbove(vWPos) * (1.0 - gWet);
            float wet = uRain.y * open, drinks = clamp(wSandAll * 0.9 + wDirt + wLitter * 0.7 + rockB * 0.62 + pebB * 0.6 + wGrass * 0.3, 0.0, 1.0);
            // it dries in patches
            wet *= smoothstep(0.0, 0.35, wet * 1.35 - macro2.g * 0.35);
            diffuseColor.rgb *= mix(vec3(1.0), vec3(0.56, 0.565, 0.6), drinks * wet);
            gRough = mix(gRough, 0.5, wet * 0.75);
            float hollow = macro2.r * 0.62 + fine.b * 0.2 + macro.g * 0.18 - nb.x * nb.y * 0.2;
            float holds = clamp(wDirt * 1.25 + wPebble * 0.8 + wLitter * 0.45 + wGrass * 0.25 + wSandAll * 0.35, 0.0, 1.0) * smoothstep(0.975, 0.995, wn.y);
            gPool = smoothstep(0.0, 0.045, hollow - mix(0.86, 0.56, uRain.z * holds)) * step(0.001, uRain.z) * open * smoothstep(0.02, 0.2, holds);
            gPool *= 1.0 - smoothstep(60.0, 110.0, camDist);
            diffuseColor.rgb *= 1.0 - 0.5 * gPool;
            gTerrainN *= 1.0 - gPool;
            if (gPool > 0.0 && uRain.x > 0.02 && camDist < 26.0) { vec2 rr = rainRings(vWPos.xz, uTime) * smoothstep(26.0, 12.0, camDist) * min(uRain.x * 1.6, 1.0) * gPool; gTerrainN += vec3(rr.x, 0.0, rr.y) * 0.22; }
            gRough = mix(gRough, 0.07, gPool);
            gShine = max(gPool, wet * (0.3 + 0.25 * drinks));
          }
          // the last of a wave leaves sparks behind in the sand on a glowing night
          gGlow = vec3(0.0);
          if (uRain.w > 0.0 && y < 0.95) {
            float edge = smoothstep(waterline + 0.5, waterline + 0.08, y) * smoothstep(waterline - 0.7, waterline - 0.05, y);
            float spark = smoothstep(0.62, 0.8, texture2D(uNoiseTex, vWPos.xz * 0.83 + uTime * 0.004).r * 0.6 + fine.g * 0.5);
            gGlow = vec3(0.03, 0.5, 1.0) * edge * (0.05 + spark * 0.8) * uRain.w;
          }
          ${hole ? 'if (gMouth > 0.5) { diffuseColor.rgb = vec3(0.014, 0.010, 0.007); gRough = 1.0; }' : ''}
        `)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
        .replace('#include <normal_fragment_maps>', /* glsl */ `
          {
            vec3 wN = normalize(normalize(vWNormal) + gTerrainN);
            normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);
          }`)
        .replace('#include <opaque_fragment>', /* glsl */ `
          if (gShine > 0.0) {      // wet ground mirrors the sky at a low angle, a puddle clearly so
            vec3 wV = normalize(uCamPos - vWPos), wN2 = normalize(mix(normalize(vWNormal), vec3(0.0, 1.0, 0.0), gPool) + gTerrainN * 0.6);
            float fr = 0.03 + 0.97 * pow(1.0 - clamp(dot(wN2, wV), 0.0, 1.0), 5.0);
            vec3 rf = reflect(-wV, wN2); rf.y = abs(rf.y);
            outgoingLight += skyGradient(rf) * fr * gShine * mix(0.35, 0.95, gPool) * (1.0 - 0.6 * texture2D(uAuxTex, mapUv(vWPos.xz)).b);
          }
          outgoingLight += gGlow;
          #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => (hole ? 'terrain-v11-hole' : 'terrain-v11');
    return mat;
  }

  update(camPos: THREE.Vector3): void {
    const diving = G.uUnderwater.value > 0.5;
    for (const c of this.chunks) {
      const d = Math.max(0, Math.hypot(camPos.x - c.center.x, camPos.z - c.center.z, (camPos.y - c.center.y) * 0.5) - c.radius * 0.6);
      if (c.deep && !(diving && d < 170)) {       // under 14 m of water or more: hidden from above, and beyond sight for a diver far away
        if (c.current >= 0) { c.lods[c.current].visible = false; c.current = -1; }
        continue;
      }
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
