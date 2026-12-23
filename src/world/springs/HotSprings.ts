import * as THREE from 'three';
import type { GameAssets } from '../../core/Assets';
import { GLSL_COMMON, allUniforms, pickUniforms } from '../../render/globals';
import { LAMP_GLSL, lampLit, lampUniforms } from '../../render/lamps';
import { makeDepthMaterial, makePropMaterial, ROCK_SIDES, type FoliageOpts } from '../../render/materials';
import { StaticBatch } from '../../render/StaticBatch';
import { WET_GLSL } from '../../render/wet';
import type { Dressing } from '../Dressing';
import { Carving } from '../Carving';
import type { LampSpot } from '../LampGlow';
import { Masonry, type P3, type Tone } from '../Masonry';
import { sharedLayers } from '../../sea/stone';
import { SPRAY_LIGHT } from '../Waterworks';
import type { World } from '../World';
import { BASINS, BENCHES, COURT, EGG_HOLE, fork, from, fromPath, HUT, LOOKOUT, RIM_LIGHTS, SCOOP, shoreAt, SPOUT, STALL, stoneOver } from './ground';

/** Metres from which the plainer model of the terraces is drawn, and beyond which there is nothing of them. */
const NEAR = 62, GONE = 620;
const CENTRE = new THREE.Vector3(322, 12, -204);
const PUFFS = 150;
const WARM: [number, number, number] = [0.85, 0.5, 0.28];

/**
 * The travertine of the terraces. The model carries where water runs over it (uv.x) and where it lies under water (uv.y);
 * the rest is laid on here: the fine steps that the lime leaves behind on every slope, its pores, and the film of hot
 * water that creeps down over it. Below nought uv.x says how old the stone is: no water has come this way for a long time, the
 * lime has weathered to rock like that of the mountain, moss and lichen sit on it, and earth is heaped against its foot.
 */
function travertine(tex: GameAssets['tex']): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
  mat.userData.lampLit = true;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, allUniforms(), pickUniforms('uRoof', 'uRoofBox'), { tLayC: sharedLayers.color, tLayN: sharedLayers.normal }, { tRough: { value: tex.plaster_n }, tFlow: { value: tex.water_n }, tCaustic: { value: tex.caustics } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vOut; varying vec2 vWater;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xyz; vOut = normal; vWater = vec2(uv.x, 1.0 - uv.y);      // (a glTF counts v from the top)');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
      ${GLSL_COMMON}
      uniform highp sampler2DArray tLayC; uniform highp sampler2DArray tLayN;
      ${ROCK_SIDES}
      uniform sampler2D tRough; uniform sampler2D tFlow; uniform sampler2D tCaustic;
      varying vec3 vAt; varying vec3 vOut; varying vec2 vWater;
      ${WET_GLSL}
      vec3 gBump = vec3(0.0); float gFilm = 0.0; float gOld = 0.0;`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      {
        vec3 n = normalize(vOut), w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
        float d = distance(vAt, uCamPos), age = clamp(-vWater.x, 0.0, 1.0), close = smoothstep(26.0, 7.0, d), mid = smoothstep(70.0, 22.0, d);
        vec3 p = vAt * 0.62, q = vAt * 2.3;
        vec2 ax = texture2D(tRough, p.zy).xy, ay = texture2D(tRough, p.xz).xy, az = texture2D(tRough, p.xy).xy;
        ax += (texture2D(tRough, q.zy).xy - 0.5) * close; ay += (texture2D(tRough, q.xz).xy - 0.5) * close; az += (texture2D(tRough, q.xy).xy - 0.5) * close;
        ax = ax * 2.0 - 1.0; ay = ay * 2.0 - 1.0; az = az * 2.0 - 1.0;
        gBump = (vec3(0.0, ax.y, ax.x) * w.x + vec3(ay.x, 0.0, ay.y) * w.y + vec3(az.x, az.y, 0.0) * w.z) * 0.75;
        // the fine steps: thin rims along the lines of equal height, wandering, wider where the ground is flatter
        vec2 s = vAt.xz; float wob = texture2D(uNoiseTex, s * 0.31).r * 0.34 + texture2D(uNoiseTex, s * 1.7).g * 0.05;
        float slope = 1.0 - n.y, dry = 1.0 - vWater.y, h = vAt.y * mix(26.0, 9.0, smoothstep(0.35, 0.95, slope)) + wob * 14.0, f = fract(h), wide = fwidth(h);
        float shelf = 0.8 * smoothstep(0.03, 0.2, slope) * (1.0 - smoothstep(0.45, 0.8, slope)) * dry * mid * (1.0 - smoothstep(0.05, 0.5, age)) * smoothstep(0.3, 0.6, texture2D(uNoiseTex, s * 0.09 + 0.4).g + 0.12) * (1.0 - smoothstep(0.25, 0.8, wide));
        float rim = smoothstep(0.0, 0.2, f) * smoothstep(0.62, 0.24, f);
        diffuseColor.rgb *= 1.0 + (rim * 0.2 - 0.09) * shelf;
        vec2 out2 = normalize(n.xz + 1e-4);
        gBump += vec3(out2.x, 0.0, out2.y) * (smoothstep(0.16, 0.0, f) - smoothstep(0.24, 0.6, f) * 0.35) * shelf * 0.7; gBump.y += shelf * 0.22 * rim;
        // pores and crumbs
        vec3 grit = texture2D(uNoiseTex, vAt.zy * 3.4).rgb * w.x + texture2D(uNoiseTex, vAt.xz * 3.4).rgb * w.y + texture2D(uNoiseTex, vAt.xy * 3.4).rgb * w.z;
        float pore = grit.b * 0.6 + grit.r * 0.4;
        diffuseColor.rgb *= mix(1.0, mix(0.84, 1.1, smoothstep(0.3, 0.66, pore)), 0.35 + 0.65 * close);
        // ---- old stone: the grain and the cracks of rock, moss on what faces up, lichen, and the ground drifting in at its foot
        if (dry > 0.3) {
          vec3 w6 = pow(abs(n), vec3(6.0)), c, wn; w6 /= w6.x + w6.y + w6.z; float hi, flat_;
          sides(vAt / 1.55, w6, 5.0, c, wn, hi);
          vec2 ob = vAt.xz + vAt.y * vec2(0.71, 0.53);
          vec3 slow = texture2D(uNoiseTex, ob * 0.021 + 0.37).rgb, fine = texture2D(uNoiseTex, ob * 0.19 + 0.11).rgb;
          float grain = dot(c, vec3(0.3, 0.55, 0.15)) / 0.151;
          vec3 stone = diffuseColor.rgb * mix(vec3(1.0), c / max(dot(c, vec3(0.3, 0.55, 0.15)), 0.02), 0.25) * mix(0.42, 1.25, clamp(grain * 0.62, 0.0, 1.2)) * (0.6 + 0.62 * hi) * (0.86 + 0.3 * slow.g);
          float worn = smoothstep(0.08, 0.6, age + ((fine.g - 0.5) * 0.35 + (hi - 0.6) * 0.3) * smoothstep(0.0, 0.2, age));
          vec4 sp = texture2D(uSplatTex, mapUv(vAt.xz)); float shade = texture2D(uAuxTex, mapUv(vAt.xz)).b;
          float moss = smoothstep(0.72, 0.98, n.y + (slow.r - 0.5) * 0.45 + (fine.g - 0.5) * 0.6 + (0.6 - hi) * 0.4 + (age - 0.75) * 0.5 + shade * 0.3) * smoothstep(0.25, 0.8, age);
          vec3 pelt = texture(tLayC, vec3(vAt.xz / 1.9, 7.0)).rgb * vec3(0.78, 0.92, 0.62) * (0.55 + 0.6 * dot(diffuseColor.rgb, vec3(0.33)));
          stone = mix(stone, pelt, moss * 0.9);
          float lich = smoothstep(0.6, 0.72, texture2D(uNoiseTex, ob * 0.83).g * 0.7 + fine.b * 0.3) * smoothstep(0.4, 0.62, slow.g) * (1.0 - moss);
          stone = mix(stone, vec3(0.5, 0.5, 0.42), lich * 0.35);
          float above = groundGap(vAt, flat_), drift = above / 0.16 + (hi - 0.6) * 0.8 + (fine.r - 0.5) * 1.1 + (slow.b - 0.5) * 0.5 - max(n.y, 0.0) * 0.3;
          float soiled = 1.0 - smoothstep(0.15, 0.45, drift);
          vec2 lie = w6.y > 0.5 ? vAt.xz : w6.x > w6.z ? vAt.zy : vAt.xy;
          vec3 turf = texture(tLayC, vec3(lie / 1.7, 7.0)).rgb * vec3(0.62, 0.74, 0.5), dirt = texture(tLayC, vec3(lie / 1.7, 4.0)).rgb * 0.8;
          stone *= mix(0.6, 1.0, smoothstep(0.0, 0.3, above));      // (its foot stands in its own shade)
          stone = mix(stone, mix(turf, dirt, smoothstep(0.42, 0.8, sp.g + shade * 0.4 + (fine.g - 0.5) * 0.6)) * (0.75 + 0.4 * fine.b), soiled * 0.92);
          // (young lime has a grain as well, only finer and paler)
          diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.0, 0.72 + 0.42 * hi * min(grain, 1.3), 0.75 * dry), stone, worn);
          gBump = mix(gBump + wn * 0.55 * dry, wn * (1.35 - 0.6 * max(moss, soiled)), worn); gOld = worn;
        }
        // ---- the water that runs over it, quicker where it is steep
        float run = uTime * mix(0.35, 1.5, smoothstep(0.1, 0.8, slope)), side = vAt.x * 0.73 + vAt.z * 1.13, way = mix(length(vAt.xz - vec2(290.0, -204.0)) - run * 0.6, vAt.y + run, smoothstep(0.2, 0.7, slope));
        float strand = texture2D(uNoiseTex, vec2(side * 0.42, way * 0.11)).r * 0.6 + texture2D(uNoiseTex, vec2(side * 1.3, way * 0.31)).g * 0.45;
        float runs = max(vWater.x, 0.0); gFilm = clamp(smoothstep(0.62 - 0.5 * runs, 0.86 - 0.42 * runs, strand) * smoothstep(0.03, 0.3, runs) * dry, 0.0, 1.0);
        vec2 fl = texture2D(tFlow, vec2(side * 0.7, way * 0.5)).xy * 2.0 - 1.0;
        gBump = mix(gBump, gBump * 0.35 + vec3(fl.x * 0.2, fl.y * 0.16, fl.x * 0.2), gFilm * 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.83, 0.82), gFilm * 0.8);
        float glint = smoothstep(0.78, 0.98, strand) * gFilm * smoothstep(0.25, 0.7, slope);      // where it comes down in beads
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.97, 0.98), glint * 0.5);
        // under water light dances over the floor
        if (vWater.y > 0.02 && d < 46.0) {
          float c = texture2D(tCaustic, vAt.xz * 0.42 + uTime * 0.021).r * texture2D(tCaustic, vAt.xz * 0.36 - uTime * vec2(0.017, 0.023)).r;
          diffuseColor.rgb *= 1.0 + c * 1.9 * vWater.y * max(uSunDir.y, 0.0) * smoothstep(46.0, 20.0, d);
        }
      }`)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `float roughnessFactor = mix(mix(0.9, 0.95, gOld), 0.42, gFilm);
      float gRainy = 0.0;
      if (uRain.y > 0.0) { gRainy = uRain.y * openAbove(vAt) * (1.0 - vWater.y); diffuseColor.rgb *= 1.0 - 0.2 * gRainy * (1.0 - gFilm); roughnessFactor = mix(roughnessFactor, 0.34, gRainy * 0.8); }`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(normalize(vOut) + gBump * 0.62), 0.0)).xyz);')
      .replace('#include <opaque_fragment>', /* glsl */ `
      {
        vec3 V = normalize(uCamPos - vAt), N = normalize(normalize(vOut) + gBump * 0.4);
        float fr = 0.03 + 0.97 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
        outgoingLight += mix(uSkyHorizon, uSkyZenith, 0.45) * fr * max(gFilm * 0.4, gRainy * 0.35);
        // lime lets some light through: thin rims and drops never turn black in the shade
        outgoingLight += diffuseColor.rgb * uAmbient * vec3(0.13, 0.11, 0.08);
      }
      #include <opaque_fragment>`);
    lampLit(shader);
  };
  mat.customProgramCacheKey = () => 'travertine';
  return mat;
}

/** The water in the pools: milky with dissolved lime, bluer the hotter it is, with rims of orange at the source. uv: depth and way to the shore, colour: heat, whether water comes down a wall there, size of the pool. */
function hotWater(tex: GameAssets['tex']): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...allUniforms(), ...lampUniforms(), tNormal: { value: tex.water_n }, tFoam: { value: tex.foam } },
    vertexShader: /* glsl */ `
      attribute vec3 color; varying vec3 vWPos; varying vec2 vIn; varying vec3 vKind;
      void main() { vIn = vec2(uv.x, 1.0 - uv.y); vKind = color; vec4 w = modelMatrix * vec4(position, 1.0); vWPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      ${WET_GLSL}
      ${SPRAY_LIGHT}
      ${LAMP_GLSL}
      uniform sampler2D tNormal; uniform sampler2D tFoam;
      varying vec3 vWPos; varying vec2 vIn; varying vec3 vKind;
      void main() {
        vec3 toCam = uCamPos - vWPos; float dist = length(toCam); vec3 V = toCam / dist;
        float depth = max(vIn.x, 0.0), shore = max(vIn.y, 0.0), heat = vKind.x, wall = vKind.y, big = vKind.z;
        vec2 p = vWPos.xz;
        vec2 n1 = texture2D(tNormal, p * 0.27 + uTime * vec2(0.021, 0.013)).xy * 2.0 - 1.0, n2 = texture2D(tNormal, p * 0.71 - uTime * vec2(0.026, -0.031)).xy * 2.0 - 1.0;
        float drip = wall * smoothstep(1.3, 0.0, shore), boil = smoothstep(0.9, 1.0, heat) * smoothstep(0.5, 1.5, depth);
        vec2 nn = (n1 * 0.6 + n2 * 0.4) * (0.1 + 0.3 * drip + 0.3 * boil);
        // where the pool is fed, rings run out from the wall
        nn += normalize(n1 + 1e-3) * sin(shore * 11.0 - uTime * 5.0 + n2.x * 3.0) * 0.05 * wall * smoothstep(1.6, 0.1, shore);
        // hot water wells up in slow domes
        float well = texture2D(uNoiseTex, p * 0.36 + vec2(0.0, uTime * 0.035)).r * texture2D(uNoiseTex, p * 0.29 - vec2(uTime * 0.028, 0.0)).g;
        if (boil > 0.0) {
          vec2 a = p * 0.36 + vec2(0.0, uTime * 0.035), e = vec2(0.012, 0.0);
          nn += (vec2(texture2D(uNoiseTex, a + e.xy).r, texture2D(uNoiseTex, a + e.yx).r) - texture2D(uNoiseTex, a).r) * 3.2 * boil * smoothstep(30.0, 10.0, dist);
        }
        if (uRain.x > 0.02 && dist < 34.0) nn += rainRings(p, uTime) * 0.28 * smoothstep(34.0, 14.0, dist) * min(uRain.x * 1.5, 1.0);
        vec3 N = normalize(vec3(nn.x, 1.0, nn.y));
        if (dot(N, V) < 0.0) N = -N;
        vec3 light = uSunColor * max(uSunDir.y, 0.0) * 0.3 + uAmbient * 0.3;
        light = mix(light, vec3(dot(light, vec3(0.3, 0.55, 0.15))) * vec3(0.88, 1.03, 1.08), 0.7 - 0.7 * uDay);
        vec3 lamps = uLampLevel > 0.0 ? uLampLevel * lampLight(vWPos, vec3(0.0, 1.0, 0.0)) * 0.6 : vec3(0.0);
        // ---- the body
        float through = depth / max(0.4, abs(V.y));
        vec3 shallow = vec3(0.62, 0.86, 0.83), milky = mix(vec3(0.33, 0.72, 0.75), vec3(0.2, 0.62, 0.76), heat), deep = mix(vec3(0.12, 0.5, 0.58), vec3(0.015, 0.2, 0.46), smoothstep(0.82, 1.0, heat));
        vec3 body = mix(shallow, milky, 1.0 - exp(-through * 3.2)); body = mix(body, deep, 1.0 - exp(-max(through - 0.35, 0.0) * 1.15));
        // the rims of the hottest water: mats of yellow, orange and rust
        float ring = (shore + (texture2D(uNoiseTex, p * 0.5).r - 0.5) * 0.5 * min(1.0, big * 1.6)) / clamp(big * 1.6, 0.15, 1.0), hot = smoothstep(0.86, 0.98, heat);
        vec3 mat_ = mix(vec3(0.72, 0.3, 0.08), vec3(0.86, 0.66, 0.16), smoothstep(0.05, 0.4, ring)); mat_ = mix(mat_, vec3(0.35, 0.72, 0.45), smoothstep(0.4, 0.75, ring));
        body = mix(body, mat_, hot * smoothstep(1.0, 0.45, ring) * 0.85);
        body *= light + lamps;
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        float shade = texture2D(uAuxTex, mapUv(p)).b, fres = 0.02 + 0.98 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
        vec3 env = mix(vec3(0.42, 0.44, 0.36), vec3(0.2, 0.3, 0.19), 0.5) * (uSunColor * 0.2 + uAmbient * 0.4);
        vec3 refl = mix(env, skyGradient(R), smoothstep(0.02, 0.42, R.y) * (1.0 - 0.3 * shade));
        vec3 H = normalize(V + uSunDir);
        refl += uSunColor * pow(max(dot(N, H), 0.0), 320.0) * 4.0 * smoothstep(0.0, 0.1, uSunDir.y);
        vec3 col = mix(body, refl, clamp(fres * 0.9, 0.0, 1.0));
        float alpha = clamp(0.2 + 0.72 * (1.0 - exp(-through * 2.1)) + fres * 0.5 + hot * smoothstep(1.0, 0.4, ring) * 0.4, 0.0, 0.97) * smoothstep(0.0, 0.05, depth + 0.02);
        // froth where water falls in, and strings of bubbles over the source
        float f = texture2D(tFoam, p * 0.9 + n1 * 0.05).r * 0.6 + texture2D(tFoam, p * 2.3 - uTime * 0.05).r * 0.5;
        float white = smoothstep(0.98 - 0.42 * drip, 1.25 - 0.42 * drip, f + 0.25 * drip) * smoothstep(0.02, 0.4, drip);
        white = max(white, boil * smoothstep(0.34, 0.46, well) * smoothstep(0.55, 0.9, f) * 0.6);
        col = mix(col, (sprayLight(1.0) + lamps * 0.6) * vec3(0.95, 1.0, 1.0), white * 0.75); alpha = max(alpha, white * 0.8);
        col = applyMist(applyFog(col, dist), vWPos);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
  });
}

/** Steam over the pools: soft puffs that rise, drift with the wind and thin out. Little of it on a warm day, a lot at night, at dawn and in the rain. All of it is worked out in the shader. */
function steam(): THREE.Mesh {
  const rnd = (k: number): number => { const s = Math.sin(k * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
  const weight = BASINS.map((b) => b.r * b.r * (0.25 + b.heat ** 2)), total = weight.reduce((s, v) => s + v, 0), at: number[] = [], seed: number[] = [];
  for (let i = 0; i < PUFFS; i++) {
    let k = 0;
    if (i < 12) { at.push(EGG_HOLE.x, EGG_HOLE.y, EGG_HOLE.z, 0.3); seed.push(rnd(i), rnd(i + 0.3), 0.55, 0); continue; }
    for (let v = (i - 12 + 0.5) / (PUFFS - 12) * total; k < BASINS.length - 1 && v > weight[k]; k++) v -= weight[k];
    const b = BASINS[k];
    at.push(b.x, b.y, b.z, b.r * 0.75); seed.push(rnd(i), rnd(i + 0.3), 0.7 + 0.6 * rnd(i + 0.6) + 0.25 * b.r, i / PUFFS);
  }
  const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
  g.index = quad.index; g.setAttribute('position', quad.getAttribute('position')); g.setAttribute('uv', quad.getAttribute('uv'));
  g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seed), 4));
  g.instanceCount = PUFFS;
  g.boundingSphere = new THREE.Sphere(CENTRE.clone(), 34);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...allUniforms(), ...lampUniforms() },
    vertexShader: /* glsl */ `
      attribute vec4 at; attribute vec4 seed; uniform float uTime; uniform vec3 uWind; uniform float uDay; uniform vec4 uRain; uniform vec4 uSky; uniform vec3 uCamPos;
      varying vec2 vQ; varying float vA; varying vec3 vC; varying float vTurn;
      void main() {
        float much = clamp(0.34 + 0.66 * (1.0 - uDay) + 0.5 * uRain.y + 0.3 * uSky.y, 0.0, 1.0);
        float t = fract(uTime * (0.055 + 0.03 * seed.y) + seed.x), n = floor(uTime * (0.055 + 0.03 * seed.y) + seed.x);
        vec2 r = fract(sin(vec2(n * 12.9 + seed.x * 78.2, n * 39.3 + seed.y * 41.7)) * 4375.85); float a = r.x * 6.2832;
        vec3 c = at.xyz + vec3(cos(a), 0.0, sin(a)) * at.w * sqrt(r.y);
        float high = t * (1.3 + 1.6 * seed.z);
        c.y += 0.12 + high; c.xz += uWind.xz * uWind.y * high * 0.42 + vec2(sin(high * 2.1 + seed.x * 30.0), cos(high * 1.7 + seed.y * 30.0)) * 0.16 * high;
        float size = seed.z * (0.45 + 1.15 * t);
        vec3 X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        float d = distance(c, uCamPos);
        vA = smoothstep(0.0, 0.16, t) * pow(1.0 - t, 1.4) * much * smoothstep(0.7, 3.2, d) * smoothstep(210.0, 120.0, d) * step(seed.w, 0.25 + 0.75 * much);
        vQ = position.xy; vC = c; vTurn = seed.x * 6.28 + t * (seed.y - 0.5) * 1.6;
        if (vA < 0.004) size = 0.0;
        gl_Position = projectionMatrix * viewMatrix * vec4(c + (X * position.x + Y * position.y) * size, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      ${SPRAY_LIGHT}
      ${LAMP_GLSL}
      varying vec2 vQ; varying float vA; varying vec3 vC; varying float vTurn;
      void main() {
        float d = length(vQ); if (d > 1.0) discard;
        float c = cos(vTurn), s = sin(vTurn); vec2 q = mat2(c, -s, s, c) * vQ;
        float n = texture2D(uNoiseTex, q * 0.17 + vC.xz * 0.05).r * 0.6 + texture2D(uNoiseTex, q * 0.41 + vTurn * 0.1).g * 0.5;
        float a = smoothstep(1.0, 0.1, d + (n - 0.5) * 0.7); a *= smoothstep(0.24, 0.78, n);
        vec3 col = sprayLight(0.75); col = mix(col, vec3(dot(col, vec3(0.3, 0.55, 0.15))), 0.4) * 1.05;
        if (uLampLevel > 0.0) col += uLampLevel * lampLight(vC, vec3(0.0, 1.0, 0.0)) * 0.16;
        gl_FragColor = vec4(applyFog(col, distance(vC, uCamPos)), a * vA * 0.42);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, fog: false,
  }));
  m.renderOrder = 11; m.matrixAutoUpdate = false;
  return m;
}

/** 山涧温泉: terraces of travertine with hot pools, one above the other, from the source on the plateau down to a big one to swim in. */
export class HotSprings {
  readonly group = new THREE.Group();
  readonly lamps: LampSpot[] = [];
  private things: { asset: string; x: number; y: number; z: number; yaw: number; solid?: 'low' | 'tall' | 'mesh'; far: number }[] = [];
  private words = new Carving();
  private near: THREE.Mesh; private shade: THREE.Mesh; private far: THREE.Mesh; private water: THREE.Mesh; private steam: THREE.Mesh;
  private signs: THREE.Mesh[] = []; private tub: THREE.Mesh | null = null;
  private seed = 9107;

  constructor(private world: World, private assets: GameAssets) {
    const parts = assets.props.get('hotSprings')!, stone = parts.find((p) => p.key === 'trav')!, hot = parts.find((p) => p.key === 'hot')!, mat = travertine(assets.tex);
    this.near = new THREE.Mesh(stone.lods[0], mat); this.far = new THREE.Mesh(stone.lods[1], mat);
    // close by the plain model throws the shadow, drawn in a little so that it never darkens the fine one
    const thin = stone.lods[1].clone(), p = thin.getAttribute('position').clone() as THREE.BufferAttribute, q = thin.getAttribute('normal');
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) - q.getX(i) * 0.05, p.getY(i) - q.getY(i) * 0.05, p.getZ(i) - q.getZ(i) * 0.05);
    thin.setAttribute('position', p);
    this.shade = new THREE.Mesh(thin, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    this.shade.castShadow = this.far.castShadow = true;
    this.near.receiveShadow = this.far.receiveShadow = true;
    this.water = new THREE.Mesh(hot.lods[0], hotWater(assets.tex)); this.water.renderOrder = 8;
    this.steam = steam();
    for (const m of [this.near, this.shade, this.far, this.water, this.steam]) { m.matrixAutoUpdate = false; this.group.add(m); }

    // nothing grows on the stone or on the paved places, but it comes up between the last blocks
    for (let x = 293; x <= 355; x += 0.8) for (let z = -219; z <= -191; z += 0.8) if (stoneOver(x, z) > 0.35) world.keepClear(x, z, 0.75);
    for (const c of [COURT, LOOKOUT]) world.keepClear(c.x, c.z, c.r + 0.7);
    for (const b of BASINS) {
      const r = b.r * 1.4 + 0.4;
      world.pools.push({ minX: b.x - r, maxX: b.x + r, minZ: b.z - r, maxZ: b.z + r, level: b.y, bottom: b.y - b.deep - 0.5, within: (x, z) => shoreAt(b, x, z) < 0.05 });
    }
    this.furnish();
  }

  /** What people have put up here: the hut, the stall for the eggs, a tub under a hollowed log, benches, lanterns and the stone with the name. */
  private furnish(): void {
    const put = (asset: string, x: number, y: number, z: number, yaw: number, solid: 'low' | 'tall' | 'mesh' | undefined, far: number, clear: number): void => {
      this.things.push({ asset, x, y, z, yaw, solid, far }); if (clear) this.world.keepClear(x, z, clear);
    };
    const lamp = (o: { x: number; z: number; yaw: number }, x: number, y: number, z: number, r: number, floor: number): void => { this.lamps.push({ ...from(o, x, z), y, r, color: WARM, halo: 0.6, floor }); };
    put('spaHut', HUT.x, HUT.y, HUT.z, HUT.yaw, 'mesh', 420, 3.4);
    for (const k of [-1, 1]) lamp(HUT, 2.3 * k, HUT.y + 2.33, 1.3, 5, HUT.y);
    lamp(HUT, 0, HUT.y + 2.48, -0.1, 3.6, HUT.y + 0.36);
    this.words.add({ text: '匾 暖泉小憩', ...from(HUT, 0, 1.409), y: HUT.y + 2.74, yaw: HUT.yaw });

    put('eggStall', STALL.x, STALL.y, STALL.z, STALL.yaw, 'low', 200, 1.2);
    lamp(STALL, 0.8, STALL.y + 1.5, 0.3, 3.4, STALL.y);
    this.words.add({ text: '匾 温泉蛋', ...from(STALL, 0, -0.282), y: STALL.y + 1.5, yaw: STALL.yaw });
    const f = fork(); put('netRest', f.x, f.y, f.z, SCOOP.yaw, undefined, 60, 0);

    put('springSpout', SPOUT.x, SPOUT.y, SPOUT.z, SPOUT.yaw, 'low', 160, 1.4);
    { const t = from(SPOUT, 0, 1.6); this.world.keepClear(t.x, t.z, 2.1); }
    for (const b of BENCHES) put('stoneBench', b.x, b.y, b.z, b.yaw, 'low', 170, 0);
    // two lanterns where the steps begin, one on the look-out
    for (const [x, z, y] of [[COURT.x - 2.0, COURT.z + 4.1, COURT.y], [COURT.x - 3.1, COURT.z + 0.75, COURT.y], [299.1, -194.55, LOOKOUT.y]]) {
      put('stoneLantern', x, y, z, 0.6, 'tall', 240, 0);
      this.lamps.push({ x, y: y + 1, z, r: 5.5, color: WARM, halo: 0.6, floor: y });
    }
    // small ones on the rims of the pools, so that the terraces glow after dark
    for (const l of RIM_LIGHTS) {
      put('poolLight', l.x, l.y, l.z, l.yaw, undefined, 150, 0);
      this.lamps.push({ x: l.x, y: l.y + 0.42, z: l.z, r: 4.6, color: WARM, halo: 0.32, floor: l.y });
    }
    // the stone with the name meets whoever comes along the coast
    const x = 361.4, z = -196.9, yaw = Math.atan2(0.62, 0.78), y = this.world.terrainAt(x, z) - 0.14;
    put('wordRockA', x, y, z, yaw, 'low', 260, 1.4);
    this.words.add({ text: '山涧温泉', on: 'wordRockA', x, y, z, yaw, side: 0.08, up: 0.76 });
    this.world.keepClear(x + Math.sin(yaw) * 1.5, z + Math.cos(yaw) * 1.5, 1.3);
  }

  build(dressing: Dressing): void {
    // what the feet meet is the plainer of the two models
    const g = (this.assets.props.get('hotSprings')!.find((p) => p.key === 'trav')!).lods[1], p = g.getAttribute('position'), index = g.index!, tris = new Array<number>(index.count * 3);
    for (let i = 0; i < index.count; i++) { const v = index.getX(i); tris[i * 3] = p.getX(v); tris[i * 3 + 1] = p.getY(v); tris[i * 3 + 2] = p.getZ(v); }
    dressing.solid('hotSprings', tris);
    this.places(dressing);
    this.greenery(dressing);
    for (const t of this.things) dressing.place(t.asset, t.x, t.z, t.yaw, { y: t.y, solid: t.solid, far: t.far });
    this.signs = this.words.meshes(this.assets);
    // the water in the tub: as warm as the pool it comes from, frothing where the log pours into it
    const tub = from(SPOUT, 0, 0.66), N = 24, pos = [tub.x, SPOUT.y + 0.4, tub.z], uv = [0.36, 0.7], col = [0.16, 0.85, 0.3], idx: number[] = [];
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2;
      pos.push(tub.x + Math.cos(a) * 0.3, SPOUT.y + 0.4, tub.z + Math.sin(a) * 0.3); uv.push(0.36, 1); col.push(0.16, 0.85, 0.3); idx.push(0, 1 + (i + 1) % N, 1 + i);
    }
    const disc = new THREE.BufferGeometry();
    disc.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); disc.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); disc.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); disc.setIndex(idx);
    this.tub = new THREE.Mesh(disc, this.water.material); this.tub.renderOrder = 8; this.tub.matrixAutoUpdate = false;
    this.group.add(this.tub, ...this.signs);
  }

  private rnd(): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return (this.seed >>> 0) / 4294967296; }

  /** Ferns in the damp between the last blocks and along the outer side of the steps, daisies in the sun between them; in groups, not in a row. */
  private greenery(dressing: Dressing): void {
    const ferns = ['fernA', 'fernB', 'fernC', 'fernD'], S = 0.8;
    for (let x = 293; x < 356; x += S) for (let z = -219; z < -188; z += S) {
      const px = x + this.rnd() * S, pz = z + this.rnd() * S, kind = this.rnd(), size = this.rnd(), yaw = this.rnd() * 6.3, off = Math.abs(fromPath(px, pz));
      if (off < 1.5 || stoneOver(px, pz) > 0.4 || [COURT, LOOKOUT, { ...HUT, r: 3 }, { ...STALL, r: 1.3 }, { ...from(SPOUT, 0, 0.9), r: 2.1 }, { ...from(SPOUT, 0, 2.6), r: 1.6 }].some((c) => Math.hypot(px - c.x, pz - c.z) < c.r + 0.5)) continue;
      const beside = Math.max(stoneOver(px + 0.8, pz), stoneOver(px - 0.8, pz), stoneOver(px, pz + 0.8), stoneOver(px, pz - 0.8)) > 0.55, steps = px < 341 && off < 2.1 && fromPath(px, pz) * fromPath(330, -188) > 0;
      if (!beside && !steps) continue;
      const crowd = Math.sin(px * 0.83 + pz * 0.41) + Math.sin(pz * 1.07 - px * 0.37 + 2);      // -2 .. 2: thick here, nothing there
      if (kind > 0.34 + crowd * 0.26) continue;
      const daisy = !steps && crowd < 0.3, y = this.world.terrainAt(px, pz) - 0.04;
      dressing.place(daisy ? 'bloomDaisy' : ferns[Math.floor(size * 97) % 4], px, pz, yaw, { y, scale: daisy ? 0.55 + size * 0.3 : 0.65 + size * 0.6, pitch: 0.12, far: 90 });
    }
  }

  /** The forecourt and the look-out: big flat stones in rings, fitted as they came, with a rim of field stones. */
  private places(dressing: Dressing): void {
    const tex = this.assets.tex, opts: FoliageOpts = { kind: 'tri-stone', windAmp: 0, barkTex: tex.stone_c, barkNormal: tex.stone_n, barkScale: 0.5, cutaway: false }, one = new THREE.Matrix4();
    const items = [COURT, LOOKOUT].map((c) => {
      const m = new Masonry(), tone = (k = 1): Tone => { const f = k * (0.76 + this.rnd() * 0.26), w = this.rnd() * 0.08; return [Math.min(1, f), Math.min(1, f * (0.98 - w * 0.5)), f * (0.92 - w)]; };
      const rings = [0, 0.42, 1.12, 1.85, 2.55, c.r - 0.3];
      for (let k = 0; k + 1 < rings.length; k++) {
        const a = rings[k], b = Math.min(rings[k + 1], c.r - 0.3), n = k ? Math.max(5, Math.round(Math.PI * (a + b) / 0.86)) : 1, turn = this.rnd() * 6;
        if (b - a < 0.2) continue;
        const cut = Array.from({ length: n }, (_, i) => turn + (i + (this.rnd() - 0.5) * 0.42) / n * Math.PI * 2);
        for (let i = 0; i < n; i++) {
          const y = c.y + (this.rnd() - 0.5) * 0.012, rim: P3[] = [], P = (r: number, t: number): void => { rim.push([c.x + Math.cos(t) * r, y, c.z + Math.sin(t) * r]); };
          if (!k) { for (let q = 0; q < 7; q++) P(b - 0.03 + this.rnd() * 0.04, q / 7 * Math.PI * 2); }
          else {
            const s = cut[i], e = i + 1 < n ? cut[i + 1] : cut[0] + Math.PI * 2, g0 = 0.018 / Math.max(a, 0.4), g1 = 0.018 / b, half = (s + e) / 2;
            P(a + 0.02 + this.rnd() * 0.05, s + g0); P(a + 0.02 + this.rnd() * 0.03, half); P(a + 0.02 + this.rnd() * 0.05, e - g0); P(b - 0.02 - this.rnd() * 0.05, e - g1); P(b - 0.01, half); P(b - 0.02 - this.rnd() * 0.05, s + g1);
          }
          m.slab(rim, 0.07, tone(), 0.018, 0.4);
        }
      }
      const n = Math.round(c.r * 2 * Math.PI / 0.46);
      for (let i = 0; i < n; i++) {
        const t0 = i / n * Math.PI * 2 + 0.02, t1 = (i + 1) / n * Math.PI * 2 - 0.02, y = c.y + 0.03 + this.rnd() * 0.05, r0 = c.r - 0.26 + this.rnd() * 0.04, r1 = c.r + this.rnd() * 0.06, P = (r: number, t: number): P3 => [c.x + Math.cos(t) * r, y, c.z + Math.sin(t) * r];
        m.slab([P(r0, t0 + 0.02), P(r0, t1 - 0.02), P(r1 - 0.05, t1), P(r1, (t0 + t1) / 2), P(r1 - 0.05, t0)], 0.42, tone(0.92), 0.035, 0.5);
      }
      // the bed that shows in the joints
      m.slab(Array.from({ length: 24 }, (_, i): P3 => [c.x + Math.cos(i / 24 * Math.PI * 2) * (c.r - 0.2), c.y - 0.035, c.z + Math.sin(i / 24 * Math.PI * 2) * (c.r - 0.2)]), 0.3, [0.16, 0.17, 0.08], 0.01, 1);
      return { geometry: m.geometry(), matrix: one, far: 260, shade: 40 };
    });
    const b = new StaticBatch(items, makePropMaterial(opts), false, ['position', 'normal', 'color']);
    b.customDepthMaterial = makeDepthMaterial(opts); b.castShadow = b.receiveShadow = true;
    dressing.batch(b);
    for (const c of [COURT, LOOKOUT]) {
      const tris: number[] = [], N = 20;
      for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, e = (i + 1) / N * Math.PI * 2; tris.push(c.x, c.y, c.z, c.x + Math.cos(e) * c.r, c.y, c.z + Math.sin(e) * c.r, c.x + Math.cos(a) * c.r, c.y, c.z + Math.sin(a) * c.r); }
      dressing.solid('springPlace', tris);
    }
  }

  update(cam: THREE.Vector3): void {
    const d = cam.distanceTo(CENTRE), near = d < NEAR, on = d < GONE;
    this.near.visible = this.shade.visible = near;
    this.far.visible = !near && on;
    for (const m of this.signs) m.visible = d < 90;
    if (this.tub) this.tub.visible = d < 90;
    this.water.visible = on; this.steam.visible = d < 240;
  }
}
