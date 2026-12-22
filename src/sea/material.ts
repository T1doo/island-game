import * as THREE from 'three';
import { G } from '../render/globals';

/**
 * How a mesh moves by itself in the vertex shader. `aSway` (x = how free the vertex is, y = a phase) comes from
 * the geometry (see geo.ts); animals also get `aInst` per instance (x = phase, y = how fast the body works).
 */
export type Motion =
  | 'still'
  | 'plant'      // sways with the swell, tips most
  | 'kelp'       // long strands: a slow wave travelling up the stalk
  | 'tentacle'   // anemones and soft corals: quicker, each arm for itself
  | 'fish'       // the body bends from side to side, the tail most (the fish faces +Z)
  | 'legs'       // crabs, shrimps and lobsters: free vertices step up and down and to and fro
  | 'flipper'    // turtles: the flippers beat up and down, further out more
  | 'wing'       // rays: a wave runs out along the wings
  | 'jelly'      // the bell pulses, the tentacles trail
  | 'clam';      // the upper shell opens and closes

export interface SeaMaterialOptions {
  motion?: Motion;
  /** both sides are drawn (fins, leaves, fans) */
  twoSided?: boolean;
  /** extra light of its own, for things that glow in the deep (multiplies the vertex colour) */
  glow?: number;
  /** see-through (jellyfish): 0..1 */
  opacity?: number;
  /** the colour is the instance's alone, without the white of the vertex colours being tinted by caustics as strongly (0..1, default 1) */
  caustics?: number;
  /** light shining through from behind (kelp blades, fins): 0..1 */
  translucent?: number;
  /** a mother-of-pearl sheen that changes with the viewing angle (fish scales, shells): 0..1 */
  sheen?: number;
  /** a pattern drawn over the colour: the winding grooves of brain coral, the pores of sponges and plate corals, or the plates of a turtle's shell and skin */
  pattern?: 'brain' | 'pores' | 'scutes';
}

const MOVE: Record<Motion, string> = {
  still: '',
  plant: /* glsl */ `
    float ph = uTime * 0.9 + seaOrigin.x * 0.31 + seaOrigin.z * 0.27 + aSway.y;
    transformed.x += (sin(ph) + 0.4 * sin(ph * 2.3 + 1.0)) * 0.09 * aSway.x;
    transformed.z += cos(ph * 0.8 + 0.6) * 0.07 * aSway.x;`,
  kelp: /* glsl */ `
    float ph = uTime * 0.55 + seaOrigin.x * 0.19 + seaOrigin.z * 0.23 + aSway.y - transformed.y * 0.32;
    float w = aSway.x * aSway.x;
    transformed.x += (sin(ph) * 0.95 + sin(ph * 1.9 + 2.0) * 0.3) * w;
    transformed.z += (cos(ph * 0.83 + 1.3) * 0.7) * w;
    transformed.y -= 0.22 * w * (1.0 + sin(ph));`,
  tentacle: /* glsl */ `
    float ph = uTime * 1.7 + seaOrigin.x * 0.7 + seaOrigin.z * 0.9 + aSway.y * 6.283;
    transformed.x += sin(ph) * 0.05 * aSway.x + sin(uTime * 0.8 + seaOrigin.x) * 0.04 * aSway.x;
    transformed.z += cos(ph * 1.13) * 0.05 * aSway.x;
    transformed.y += sin(ph * 0.7 + 1.0) * 0.015 * aSway.x;`,
  fish: /* glsl */ `
    float ph = uTime * (5.0 + 9.0 * aInst.y) + aInst.x - transformed.z * aInst.z;
    transformed.x += sin(ph) * aSway.x * aSway.x * aInst.w;`,
  legs: /* glsl */ `
    float ph = uTime * 10.0 + aInst.x + aSway.y * 6.283;
    float go = aSway.x * aInst.y;
    transformed.y += max(sin(ph), -0.2) * 0.2 * go;
    transformed.x += cos(ph) * 0.2 * go * aInst.z + sin(uTime * 1.3 + aInst.x + aSway.y * 9.0) * 0.035 * aSway.x;
    transformed.z += cos(ph) * 0.2 * go * (1.0 - aInst.z);`,
  flipper: /* glsl */ `
    float ph = uTime * (1.2 + 2.2 * aInst.y) + aInst.x + aSway.y;
    float beat = sin(ph) * aSway.x;
    transformed.y += beat * abs(transformed.x) * 0.55;
    transformed.z -= cos(ph) * aSway.x * abs(transformed.x) * 0.22;`,
  wing: /* glsl */ `
    float ph = uTime * (1.0 + 1.6 * aInst.y) + aInst.x - abs(transformed.x) * 1.1;
    transformed.y += sin(ph) * aSway.x * abs(transformed.x) * 0.34;
    transformed.x += sin(uTime * 1.3 + aInst.x - transformed.z * 0.9) * aSway.y * 0.25;`,
  jelly: /* glsl */ `
    float ph = uTime * 1.5 + aInst.x;
    float beat = sin(ph);
    float open = 1.0 + 0.16 * beat * aSway.x;
    transformed.xz *= mix(1.0, open, step(aSway.y, 0.5));
    transformed.y += 0.05 * cos(ph) * aSway.x * step(aSway.y, 0.5);
    // tentacles trail behind the pulse
    float tp = ph - transformed.y * 2.5 + aSway.y * 6.283;
    transformed.x += sin(tp) * 0.07 * aSway.x * step(0.5, aSway.y);
    transformed.z += cos(tp * 0.9) * 0.07 * aSway.x * step(0.5, aSway.y);`,
  clam: /* glsl */ `
    float gape = (0.5 + 0.5 * sin(uTime * 0.5 + seaOrigin.x * 1.7 + seaOrigin.z)) * aInst.y;
    transformed.y += aSway.x * gape * (0.5 + max(transformed.z, -0.5)) * 0.42;`,
};

const cache = new Map<string, THREE.MeshLambertMaterial>();

/**
 * The material of everything that lives in the sea: plain diffuse light with shadows and fog like the rest of the
 * world, plus what water does to light (see `seaLight` in render/globals.ts) and the caustic net of the surface
 * playing over it. Movement runs in the vertex shader. Materials with the same options are shared.
 */
export function seaMaterial(o: SeaMaterialOptions = {}): THREE.MeshLambertMaterial {
  const motion = o.motion ?? 'still', key = JSON.stringify([motion, !!o.twoSided, o.glow ?? 0, o.opacity ?? 1, o.caustics ?? 1, o.translucent ?? 0, o.sheen ?? 0, o.pattern ?? '']);
  const hit = cache.get(key);
  if (hit) return hit;
  const animal = motion === 'fish' || motion === 'legs' || motion === 'flipper' || motion === 'wing' || motion === 'jelly' || motion === 'clam';
  const mat = new THREE.MeshLambertMaterial({
    vertexColors: true, side: o.twoSided ? THREE.DoubleSide : THREE.FrontSide,
    transparent: (o.opacity ?? 1) < 1, opacity: o.opacity ?? 1, depthWrite: (o.opacity ?? 1) >= 1,
  });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: G.uTime, uCamDepth: G.uCamDepth, uSunDir: G.uSunDir, uSunColor: G.uSunColor, uDay: G.uDay, uCamPos: G.uCamPos, tCaustics: sharedCaustics, uNoiseTex: G.uNoiseTex });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform float uTime;
        attribute vec2 aSway;
        ${animal ? 'attribute vec4 aInst;' : ''}
        varying vec3 vSeaPos; varying vec3 vSeaObj;
        varying vec3 vSeaNormal;`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        vSeaObj = position;
        #ifdef USE_INSTANCING
          vec3 seaOrigin = instanceMatrix[3].xyz;
        #else
          vec3 seaOrigin = modelMatrix[3].xyz;
        #endif
        ${MOVE[motion]}`)
      .replace('#include <fog_vertex>', /* glsl */ `#include <fog_vertex>
        #ifdef USE_INSTANCING
          vSeaPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
          vSeaNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
        #else
          vSeaPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vSeaNormal = normalize(mat3(modelMatrix) * objectNormal);
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform float uTime; uniform float uCamDepth; uniform float uDay;
        uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uCamPos;
        uniform sampler2D tCaustics; uniform sampler2D uNoiseTex;
        varying vec3 vSeaPos; varying vec3 vSeaObj;
        varying vec3 vSeaNormal;
        const vec3 SEA_ABSORB = vec3(0.052, 0.016, 0.0085);`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        // (at the edge of a tiny triangle the colour is extrapolated and can fall below zero, which ends up as a black dot)
        diffuseColor.rgb = clamp(diffuseColor.rgb, 0.0, 1.8);
        ${o.pattern === 'brain' ? `{
          // contour lines of a soft noise wind about like the grooves of brain coral
          float n = texture2D(uNoiseTex, vSeaObj.xz * 0.33 + vSeaObj.y * 0.21).r + 0.5 * texture2D(uNoiseTex, vSeaObj.zy * 0.71 + 0.3).g;
          float groove = abs(fract(n * 9.0) - 0.5) * 2.0;
          diffuseColor.rgb *= 0.5 + 0.62 * smoothstep(0.12, 0.6, groove);
        }` : o.pattern === 'pores' ? `{
          // broad patches of lighter and darker growth, and close up the polyps: rows of little cups with pale rims
          vec3 mott = texture2D(uNoiseTex, vSeaPos.xz * 0.37 + vSeaPos.y * vec2(0.29, 0.41)).rgb;
          diffuseColor.rgb *= 0.72 + 0.5 * mott.r;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.34, 0.45, 0.21))) * vec3(1.06, 1.0, 0.88), 0.18 + 0.4 * smoothstep(0.42, 0.7, mott.b));
          float close = 1.0 - smoothstep(7.0, 15.0, distance(vSeaPos, uCamPos));
          if (close > 0.01) {
            vec2 sp = vec2(vSeaObj.x + vSeaObj.y * 0.6, vSeaObj.z - vSeaObj.y * 0.7) * 24.0, ip = floor(sp), fp = fract(sp);
            float d1 = 9.0;
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
              vec2 g = vec2(float(i), float(j));
              vec2 q = fract(sin(vec2(dot(ip + g, vec2(127.1, 311.7)), dot(ip + g, vec2(269.5, 183.3)))) * 43758.5453) * 0.6 + 0.2;
              d1 = min(d1, length(g + q - fp));
            }
            diffuseColor.rgb *= mix(1.0, 0.62 + 0.62 * smoothstep(0.1, 0.42, d1) - 0.2 * smoothstep(0.5, 0.8, d1), close);
          }
        }` : o.pattern === 'scutes' ? `{
          // plates with dark seams between them: the nearest and second nearest of scattered points
          vec2 sp = vSeaObj.xz * 7.5 + vSeaObj.y * 2.0, ip = floor(sp), fp = fract(sp);
          float d1 = 9.0, d2 = 9.0;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 q = fract(sin(vec2(dot(ip + g, vec2(127.1, 311.7)), dot(ip + g, vec2(269.5, 183.3)))) * 43758.5453) * 0.7 + 0.15;
            float d = length(g + q - fp);
            if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
          }
          diffuseColor.rgb *= mix(0.4, 1.0, smoothstep(0.03, 0.17, d2 - d1)) * (0.86 + 0.3 * (1.0 - d1));
        }` : ''}`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        {
          vec3 sN = vSeaNormal / max(length(vSeaNormal), 1e-4) * (gl_FrontFacing ? 1.0 : -1.0);
          vec3 sV = normalize(uCamPos - vSeaPos);
          ${o.translucent ? `outgoingLight += diffuseColor.rgb * uSunColor * ${o.translucent.toFixed(2)} * 0.3 * clamp(dot(-sN, uSunDir) * 0.6 + 0.4, 0.0, 1.0);` : ''}
          ${o.sheen ? `{
            float nv = clamp(dot(sN, sV), 0.0, 1.0);
            vec3 pearl = 0.5 + 0.5 * cos(6.283 * (nv * 1.4 + vec3(0.0, 0.33, 0.67)));
            float glint = pow(clamp(dot(sN, normalize(sV + uSunDir)), 0.0, 1.0), 24.0);
            outgoingLight += (pearl * 0.1 * (1.0 - nv) + glint * 0.5) * ${o.sheen.toFixed(2)} * (uSunColor * 0.3 + 0.15);
          }` : ''}
          float under = step(vSeaPos.y, 0.0);
          float deep = max(-vSeaPos.y, 0.0);
          // the bright net the waves throw on everything near the surface, along the sun's rays
          vec2 cuv = (vSeaPos.xz - uSunDir.xz * (vSeaPos.y / max(uSunDir.y, 0.35))) * 0.11 / (1.0 + deep * 0.035);
          float c1 = texture2D(tCaustics, cuv + vec2(uTime * 0.021, uTime * 0.013)).r;
          float c2 = texture2D(tCaustics, cuv * 1.3 - vec2(uTime * 0.017, -uTime * 0.019)).g;
          float ca = min(c1, c2) * 2.6 + c1 * c2;
          outgoingLight *= 1.0 + under * ca * ${(0.8 * (o.caustics ?? 1)).toFixed(2)} * exp(-deep * 0.07) * uDay * clamp(dot(sN, uSunDir) * 0.7 + 0.5, 0.0, 1.0);
          outgoingLight *= mix(vec3(1.0), exp(-clamp(deep - uCamDepth, -12.0, 90.0) * SEA_ABSORB), under);
          ${o.glow ? `outgoingLight += diffuseColor.rgb * ${o.glow.toFixed(2)};` : ''}
        }
        outgoingLight = max(outgoingLight, vec3(0.0));
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `sea-${key}`;
  cache.set(key, mat);
  return mat;
}

/** Set once by the game: the caustics texture every sea material shares. */
export const sharedCaustics: { value: THREE.Texture | null } = { value: null };

/** Per-instance animation data for animals: [phase, pace, shape, strength] (what the last two mean depends on the motion). */
export function addInstanceAnim(mesh: THREE.InstancedMesh, fill: (i: number) => [number, number, number, number]): THREE.InstancedBufferAttribute {
  const n = mesh.instanceMatrix.count, a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) a.set(fill(i), i * 4);
  const attr = new THREE.InstancedBufferAttribute(a, 4);
  mesh.geometry.setAttribute('aInst', attr);
  return attr;
}
