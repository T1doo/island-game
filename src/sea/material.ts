import * as THREE from 'three';
import { G } from '../render/globals';
import { SKIN_GAIN } from './skins';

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
  | 'clam'       // the upper shell opens and closes
  | 'crawl'      // turtles on land: aInst = stroke (radians), how hard they row, how much the hind flippers dig, head up
  | 'stroke';    // a turtle that swims where it wants: aInst = stroke (radians), how hard it rows, head to its left, head up (radians)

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
  /** a pattern drawn over the colour: the winding grooves of brain coral, the pores of sponges and plate corals, the plates of a turtle's shell and skin, or the grain of a crab's armour */
  pattern?: 'brain' | 'pores' | 'scutes' | 'armour';
  /** every animal has a pale drawing of its own on the shell, by which it is known again (with 'scutes'; `aMark` per instance: 0 … 7, or -1 for none) */
  marked?: boolean;
  /** a painted skin (needs texture coordinates); its colours are stored at 1/1.4 of their value */
  skin?: THREE.Texture;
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
  // aSway.y: 0 front flipper, 2 hind flipper, 4 head and neck; half a one more = half a stroke behind
  crawl: /* glsl */ `
    float part = floor(aSway.y + 0.01), ph = aInst.x + fract(aSway.y + 0.01) * 6.283, k = aSway.x, out1 = abs(position.x), side = sign(position.x);
    if (part < 1.0) {          // up and forward through the air, down and back through the sand
      transformed.z += sin(ph) * aInst.y * k * out1 * 0.36;
      transformed.y += (max(cos(ph), 0.0) * 0.3 - 0.03) * aInst.y * k * out1;
      transformed.x -= side * abs(sin(ph)) * aInst.y * k * out1 * 0.08;
    } else if (part < 3.0) {
      transformed.z -= sin(ph) * aInst.y * k * 0.1;
      transformed.y += max(-cos(ph), 0.0) * aInst.y * k * 0.07 - aInst.z * k * (0.1 + 0.3 * max(sin(ph), 0.0));
      transformed.x -= side * aInst.z * k * (0.08 + 0.1 * cos(ph));
      transformed.z -= aInst.z * k * 0.05;
    } else {
      transformed.y += aInst.w * k * 0.16;
      transformed.z -= abs(aInst.w) * k * 0.03;
    }`,
  // the same parts, under water: both front flippers beat together like wings, the tips after the rest, and trail along the
  // shell between two strokes; the hind ones steer; the head turns on its neck
  stroke: /* glsl */ `
    float part = floor(aSway.y + 0.01), k = aSway.x, out1 = abs(position.x), side = sign(position.x), lag = aInst.x - k * 0.9;
    if (part < 1.0) {
      float idle = 1.0 - aInst.y;
      transformed.y += (sin(lag) * 0.62 * aInst.y - 0.12 * idle) * k * out1;
      transformed.z += (-cos(lag) * 0.3 * aInst.y - 0.34 * idle) * k * out1;
      transformed.x -= side * (abs(sin(lag)) * 0.12 * aInst.y + 0.16 * idle) * k * out1;
      transformed.y += (position.z - 0.12) * cos(lag) * 0.35 * aInst.y * k;      // the blade turns with the beat
    } else if (part < 3.0) {
      transformed.y += sin(aInst.x * 0.5 + fract(aSway.y + 0.01) * 3.0) * 0.05 * k;
      transformed.x += (aInst.z * 0.12 - side * 0.05 * aInst.y) * k;
    } else {
      float a = aInst.z * k, b = aInst.w * k, dz = transformed.z - 0.42;
      vec3 q = vec3(transformed.x * cos(a) + dz * sin(a), transformed.y, dz * cos(a) - transformed.x * sin(a));
      transformed = vec3(q.x, q.y + q.z * sin(b), 0.42 + q.z * cos(b) - (q.y - 0.07) * sin(b));
    }`,
};

/**
 * The drawings on the shells of the turtles somebody has nursed, one for each of their names (NAMES in game/turtles/Guest.ts):
 * bubbles, a square rice cake, the coil of a snail, two rounds, a scallop, a flower, a biscuit with a bite out of it, the moon.
 * Above 0 inside; q runs from -1 to 1 over the middle of the shell, the head towards +y.
 */
const MARKS = /* glsl */ `
  varying float vMark;
  float seaMark(int m, vec2 q) {
    float r = length(q), a = atan(q.x, q.y);
    if (m == 0) return max(max(0.42 - length(q - vec2(-0.18, -0.38)), 0.3 - length(q - vec2(0.36, 0.2))), 0.2 - length(q - vec2(-0.12, 0.62)));
    if (m == 1) { vec2 d = abs(q) - 0.42; return 0.2 - length(max(d, 0.0)) - min(max(d.x, d.y), 0.0); }
    if (m == 2) { float turn = fract(a / 6.2832 - r * 1.75 + 0.5); return r > 0.9 ? 0.9 - r : (0.27 - abs(turn - 0.5)) * 0.55; }
    if (m == 3) return max(0.34 - length(q - vec2(0.0, 0.0)), 0.13 - abs(r - 0.68));
    if (m == 4) { vec2 p = q + vec2(0.0, 0.62); float l = length(p), b = atan(p.x, p.y); return min(1.12 + 0.05 * cos(b * 14.0) - l, min((0.82 - abs(b)) * l, 0.11 - 0.2 * smoothstep(0.55, 1.0, cos(b * 14.0)) * step(0.3, l))); }
    if (m == 5) return max(0.16 - r, min(0.56 + 0.26 * cos(a * 5.0) - r, r - 0.24));
    if (m == 6) { float d = min(0.72 - r, length(q - vec2(0.62, 0.5)) - 0.36); d = min(d, length(q - vec2(-0.28, 0.2)) - 0.1); d = min(d, length(q - vec2(0.18, -0.3)) - 0.1); return min(d, length(q - vec2(-0.2, -0.36)) - 0.08); }
    return min(0.76 - r, length(q - vec2(0.34, 0.16)) - 0.58);
  }`;

/** The shadow of something that moves in the vertex shader. */
export function seaDepth(motion: Motion): THREE.MeshDepthMaterial {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: G.uTime });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; attribute vec2 aSway; attribute vec4 aInst;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvec3 seaOrigin = vec3(0.0);\n${MOVE[motion]}`);
  };
  mat.customProgramCacheKey = () => `seaDepth-${motion}`;
  return mat;
}

const cache = new Map<string, THREE.MeshLambertMaterial>();

/**
 * The material of everything that lives in the sea: plain diffuse light with shadows and fog like the rest of the
 * world, plus what water does to light (see `seaLight` in render/globals.ts) and the caustic net of the surface
 * playing over it. Movement runs in the vertex shader. Materials with the same options are shared.
 */
export function seaMaterial(o: SeaMaterialOptions = {}): THREE.MeshLambertMaterial {
  const motion = o.motion ?? 'still', key = JSON.stringify([motion, !!o.twoSided, o.glow ?? 0, o.opacity ?? 1, o.caustics ?? 1, o.translucent ?? 0, o.sheen ?? 0, o.pattern ?? '', o.skin ? 'skin' : '', !!o.marked]), own = key + (o.skin?.uuid ?? '');
  const hit = cache.get(own);
  if (hit) return hit;
  const animal = motion === 'fish' || motion === 'legs' || motion === 'flipper' || motion === 'wing' || motion === 'jelly' || motion === 'clam' || motion === 'crawl' || motion === 'stroke';
  const mat = new THREE.MeshLambertMaterial({
    vertexColors: true, map: o.skin ?? null, side: o.twoSided ? THREE.DoubleSide : THREE.FrontSide,
    transparent: (o.opacity ?? 1) < 1, opacity: o.opacity ?? 1, depthWrite: (o.opacity ?? 1) >= 1,
  });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: G.uTime, uCamDepth: G.uCamDepth, uSunDir: G.uSunDir, uSunColor: G.uSunColor, uDay: G.uDay, uCamPos: G.uCamPos, tCaustics: sharedCaustics, uNoiseTex: G.uNoiseTex });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform float uTime;
        attribute vec2 aSway;
        ${animal ? 'attribute vec4 aInst;' : ''}
        ${o.marked ? 'attribute float aMark; varying float vMark;' : ''}
        varying vec3 vSeaPos; varying vec3 vSeaObj; varying vec3 vSeaFace;
        varying vec3 vSeaNormal;`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        vSeaObj = position; vSeaFace = normal;${o.marked ? ' vMark = aMark;' : ''}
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
        varying vec3 vSeaPos; varying vec3 vSeaObj; varying vec3 vSeaFace;
        varying vec3 vSeaNormal;
        const vec3 SEA_ABSORB = vec3(0.052, 0.016, 0.0085);
        ${o.marked ? MARKS : ''}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        // (at the edge of a tiny triangle the colour is extrapolated and can fall below zero, which ends up as a black dot)
        ${o.skin ? `diffuseColor.rgb *= ${SKIN_GAIN.toFixed(1)};` : ''}
        diffuseColor.rgb = clamp(diffuseColor.rgb, 0.0, 1.8);
        ${o.pattern === 'brain' ? `{
          // a surface that winds through space (a gyroid), bent by noise: where it cuts the coral run the grooves
          vec3 warp = texture2D(uNoiseTex, vSeaObj.xz * 0.1 + vSeaObj.y * 0.07).rgb - 0.5;
          vec3 gp = vSeaObj * 46.0 + warp * 11.0;
          float gy = dot(sin(gp), cos(gp.yzx)), ridge = smoothstep(0.05, 0.75, abs(gy));
          diffuseColor.rgb *= (0.42 + 0.72 * ridge) * (0.9 + 0.35 * warp.g) * (1.0 - 0.18 * smoothstep(0.35, 0.05, abs(abs(gy) - 1.0)));
        }` : o.pattern === 'pores' ? `{
          // broad patches of lighter and darker growth, and close up the polyps: rows of little cups with pale rims
          vec3 mott = texture2D(uNoiseTex, vSeaPos.xz * 0.37 + vSeaPos.y * vec2(0.29, 0.41)).rgb;
          diffuseColor.rgb *= 0.72 + 0.5 * mott.r;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.34, 0.45, 0.21))) * vec3(1.06, 1.0, 0.88), 0.18 + 0.4 * smoothstep(0.42, 0.7, mott.b));
          float close = 1.0 - smoothstep(7.0, 15.0, distance(vSeaPos, uCamPos));
          if (close > 0.01) {
            vec3 fa = abs(vSeaFace);                  // laid on from the side the surface faces, so the cups stay round
            vec2 sp = (fa.y > fa.x && fa.y > fa.z ? vSeaObj.xz : fa.x > fa.z ? vSeaObj.zy : vSeaObj.xy) * 42.0, ip = floor(sp), fp = fract(sp);
            float d1 = 9.0;
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
              vec2 g = vec2(float(i), float(j));
              vec2 q = fract(sin(vec2(dot(ip + g, vec2(127.1, 311.7)), dot(ip + g, vec2(269.5, 183.3)))) * 43758.5453) * 0.6 + 0.2;
              d1 = min(d1, length(g + q - fp));
            }
            diffuseColor.rgb *= mix(1.0, 0.7 + 0.42 * smoothstep(0.1, 0.36, d1) - 0.16 * smoothstep(0.45, 0.75, d1), close);
          }
        }` : o.pattern === 'scutes' ? `{
          // The shell is laid with the plates every sea turtle has: five down the middle, four on each side, a row of small
          // ones round the rim. Head and flippers have small dark scales with pale seams.
          vec2 e = vSeaObj.xz / vec2(0.345, 0.47); float rho = length(e);
          float grain = texture2D(uNoiseTex, vSeaObj.xz * 1.9).r;
          if (rho < 1.0 && vSeaObj.y > 0.035) {
            vec2 q = vec2(abs(vSeaObj.x), vSeaObj.z); float d1 = 9.0, d2 = 9.0; vec2 near = vec2(0.0);
            for (int k = 0; k < 9; k++) {
              vec2 c = k < 5 ? vec2(0.0, 0.315 - 0.158 * float(k)) : vec2(0.2 - 0.02 * abs(float(k) - 6.4), 0.24 - 0.155 * float(k - 5));
              float d = length((q - c) * (k < 5 ? vec2(1.15, 1.0) : vec2(0.95, 1.0)));
              if (d < d1) { d2 = d1; d1 = d; near = q - c; } else if (d < d2) d2 = d;
            }
            float seam = smoothstep(0.004, 0.018, d2 - d1), rim = smoothstep(0.8, 0.825, rho);
            float an = atan(e.y, e.x) * 3.98, cell = abs(fract(an) - 0.5) * 2.0;
            seam = mix(seam, smoothstep(1.0, 0.86, cell), rim) * smoothstep(0.0, 0.018, abs(rho - 0.812));
            // rays of honey and dark brown running out from the middle of each plate
            float g2 = texture2D(uNoiseTex, vSeaObj.xz * 4.7 + 0.3).g, th = atan(near.y, near.x);
            float ray = 0.5 + 0.3 * sin(th * 13.0 + grain * 14.0) + 0.28 * sin(th * 29.0 + g2 * 9.0) + (g2 - 0.5) * 0.7;
            float amber = mix(smoothstep(0.1, 0.95, ray * (0.5 + 5.0 * d1)) * 0.8 + 0.08, smoothstep(0.3, 0.9, cell) * 0.4 + grain * 0.5, rim);
            vec3 shell = mix(vec3(0.13, 0.055, 0.02), vec3(0.56, 0.27, 0.07), clamp(amber, 0.0, 1.0)) * (0.75 + 0.6 * grain);
            ${o.marked ? `if (vMark > -0.5) {
              // grown into the horn, not painted on: ragged at the edge, the rays of the plate faintly through it
              float inside = seaMark(int(vMark + 0.5), (vSeaObj.xz - vec2(0.0, 0.075)) / 0.15 + (texture2D(uNoiseTex, vSeaObj.xz * 3.1).rg - 0.5) * 0.2);
              float k = smoothstep(-0.03, 0.05, inside) * (0.72 + 0.28 * g2);
              shell = mix(shell, vec3(0.74, 0.52, 0.25) * (0.72 + 0.3 * grain + 0.18 * ray), k); seam = mix(seam, 1.0, k * 0.75);
            }` : ''}
            diffuseColor.rgb = mix(vec3(0.16, 0.12, 0.05), shell, seam) * (0.75 + 0.35 * smoothstep(0.03, 0.2, vSeaObj.y));
          } else {
            vec2 sp = (abs(vSeaObj.z) > 0.5 && abs(vSeaObj.x) < 0.14 ? vec2(vSeaObj.x + vSeaObj.y, vSeaObj.z) * 26.0 : vSeaObj.xz * 17.0), ip = floor(sp), fp = fract(sp);
            float d1 = 9.0, d2 = 9.0;
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
              vec2 g = vec2(float(i), float(j));
              vec2 q = fract(sin(vec2(dot(ip + g, vec2(127.1, 311.7)), dot(ip + g, vec2(269.5, 183.3)))) * 43758.5453) * 0.6 + 0.2;
              float d = length(g + q - fp);
              if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
            }
            float pale = step(0.62, dot(diffuseColor.rgb, vec3(0.4)));
            diffuseColor.rgb *= mix(mix(1.75, 0.5 + 0.35 * grain, smoothstep(0.05, 0.16, d2 - d1)), 0.95 + 0.1 * grain, pale);
          }
        }` : o.pattern === 'armour' ? `{
          // hard shell: fine grain, pale speckles, darker blotches
          vec2 sp = (vSeaObj.xz + vSeaObj.y * vec2(0.7, 0.4)) * 1.0;
          vec3 g1 = texture2D(uNoiseTex, sp * 1.1).rgb, g2 = texture2D(uNoiseTex, sp * 5.3 + 0.4).rgb;
          diffuseColor.rgb *= 0.62 + 0.6 * g1.r;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.6 + vec3(0.42, 0.36, 0.28), smoothstep(0.6, 0.74, g2.g) * 0.55);
          diffuseColor.rgb *= 0.86 + 0.28 * g2.r;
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
          vec2 cuv = (vSeaPos.xz - uSunDir.xz * (vSeaPos.y / max(uSunDir.y, 0.35))) * 0.09;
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
  cache.set(own, mat);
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
