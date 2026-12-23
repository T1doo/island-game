import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { GLSL_COMMON, STIRS, allUniforms } from '../render/globals';
import { WET_GLSL } from '../render/wet';
import { BOX, MID, YAW } from './mangrove/plan';
import { FLAT, LEVEL, RIM_GLSL, TIDE } from './mirror/plan';
import { WAVES_GLSL } from './waves';

/** Camera-centred ocean surface with Gerstner waves, depth colouring, shoreline foam and sky reflection. */
export class Ocean {
  readonly mesh: THREE.Mesh;
  private readonly snap = 4;
  /**
   * Hulls that keep the sea out: world to boat space. Inside them the surface is not drawn, so waves never wash through
   * a deck. The first is the big ship, the others small open boats near the camera; park unused ones with `dry(i, null)`.
   */
  /** 0..1: how much white water she throws up */
  readonly shipSpeed = { value: 0 };
  private readonly hulls = [0, 1, 2].map(() => new THREE.Matrix4());

  constructor(assets: GameAssets) {
    // polar grid: dense near the viewer, sparse towards the horizon
    const rings = 150, segs = 192;
    const pos: number[] = [], idx: number[] = [];
    for (let r = 0; r <= rings; r++) {
      const t = r / rings;
      const rad = 1.5 + 7000 * Math.pow(t, 3.4) + 260 * t;
      for (let s = 0; s < segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        pos.push(Math.cos(a) * rad, 0, Math.sin(a) * rad);
      }
    }
    pos.push(0, 0, 0);
    const center = (rings + 1) * segs;
    for (let s = 0; s < segs; s++) idx.push(center, (s + 1) % segs, s);
    for (let r = 0; r < rings; r++) for (let s = 0; s < segs; s++) {
      const a = r * segs + s, b = r * segs + ((s + 1) % segs), c = a + segs, d = b + segs;
      idx.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        ...allUniforms(),
        tNormal: { value: assets.tex.water_n }, tFoam: { value: assets.tex.foam },
        uTide: TIDE, uHulls: { value: this.hulls }, uShip: { value: new Float32Array(39) }, uShipSpeed: this.shipSpeed, uHouse: { value: new THREE.Vector4(1e6, 1e6, 1e6, 1e6) },
        uShallow: { value: new THREE.Color(0x35e0c8) }, uMid: { value: new THREE.Color(0x0e9fc0) }, uDeep: { value: new THREE.Color(0x05386e) },
      },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      vertexShader: /* glsl */ `
        ${GLSL_COMMON}
        ${WAVES_GLSL}
        ${RIM_GLSL}
        uniform float uTide;
        varying vec3 vWPos;
        varying vec3 vNrm;
        varying float vAtten;
        varying float vCrest;
        void main() {
          vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
          float ground = terrainHeight(wp.xz);
          vec4 ax = texture2D(uAuxTex, clamp(mapUv(wp.xz), 0.0, 1.0));
          float depth = -ground;
          float far = smoothstep(900.0, 3000.0, distance(wp.xz, uCamPos.xz));
          vAtten = clamp(depth / 7.0, 0.05, 1.0) * ax.g * (1.0 - far * 0.7);
          vec3 n;
          vec3 d = gerstner(wp.xz, uTime, vAtten, n);
          wp += d;
          // the tide on the flat of the mirror beach
          if (uTide > 0.0 && abs(wp.x - ${FLAT.x.toFixed(1)}) < ${(FLAT.rx * 1.8).toFixed(1)} && abs(wp.z - ${FLAT.z.toFixed(1)}) < ${(FLAT.rz * 1.8).toFixed(1)}) wp.y += ${LEVEL.rise.toFixed(2)} * uTide * (1.0 - smoothstep(1.05, 1.6, mirrorRim(wp.xz)));
          vCrest = d.y;
          vNrm = n;
          vWPos = wp;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${GLSL_COMMON}
        ${WET_GLSL}
        uniform vec4 uShoal;
        uniform vec4 uStir[${STIRS}];
        ${RIM_GLSL}
        uniform float uTide;
        uniform sampler2D tNormal;
        uniform sampler2D tFoam;
        uniform vec3 uShallow;
        uniform vec3 uMid;
        uniform vec3 uDeep;
        uniform float uUnderwater;
        uniform mat4 uHulls[3];
        uniform float uShip[39];
        uniform float uShipSpeed;
        uniform vec4 uHouse;
        varying vec3 vWPos;
        varying vec3 vNrm;
        varying float vAtten;
        varying float vCrest;

        bool inShip(vec3 p) {
          if (abs(p.z) > 17.0 || abs(p.x) > 4.6 || p.y < -2.4 || p.y > 3.0) return false;
          float f = p.z + 19.0; int i = int(f);
          return abs(p.x) < mix(uShip[i], uShip[i + 1], fract(f)) - 0.12;
        }
        bool inBoat(vec3 p) {
          float t = (p.z + 2.3) / 4.62;
          if (t < 0.03 || t > 0.97 || abs(p.x) > 1.0) return false;
          float b = 0.74 + 0.22 * sin(3.14159 * min(1.0, min(t, 0.62) * 1.15 + 0.12));
          if (t > 0.62) b *= pow(1.0 - pow((t - 0.62) / 0.38, 2.1), 0.8);
          float y = clamp((p.y + 0.24) / 0.72, 0.0, 1.0);
          return p.y < 0.6 && abs(p.x) < b * pow(1.0 - pow(1.0 - y, 2.6 - 1.1 * t), 0.62 + 0.35 * t) - 0.018;
        }

        void main() {
          if (vWPos.x > uHouse.x && vWPos.x < uHouse.z && vWPos.z > uHouse.y && vWPos.z < uHouse.w) discard;
          if (inShip((uHulls[0] * vec4(vWPos, 1.0)).xyz) || inBoat((uHulls[1] * vec4(vWPos, 1.0)).xyz) || inBoat((uHulls[2] * vec4(vWPos, 1.0)).xyz)) discard;
          vec3 toCam = uCamPos - vWPos;
          float dist = length(toCam);
          vec3 V = toCam / dist;
          vec2 muv = mapUv(vWPos.xz);
          float inMap = step(0.0, muv.x) * step(muv.x, 1.0) * step(0.0, muv.y) * step(muv.y, 1.0);
          float ground = terrainHeight(vWPos.xz);
          float depth = max(vWPos.y - ground, 0.0);
          vec4 ax = texture2D(uAuxTex, clamp(muv, 0.0, 1.0));
          float coast = mix(-40.0, (ax.r - 0.5) * 128.0, inMap);     // metres, negative offshore

          // detail normals: two scrolling layers, fading with distance
          vec2 uv = vWPos.xz;
          vec3 n1 = texture2D(tNormal, uv * 0.045 + uTime * vec2(0.012, 0.007)).xyz * 2.0 - 1.0;
          vec3 n2 = texture2D(tNormal, uv * 0.13 - uTime * vec2(0.016, -0.011)).xyz * 2.0 - 1.0;
          vec3 n3 = texture2D(tNormal, uv * 0.011 + uTime * vec2(-0.004, 0.006)).xyz * 2.0 - 1.0;
          float detail = (0.25 + 0.75 * smoothstep(0.0, 0.5, vAtten + 0.15)) / (1.0 + dist * 0.004);
          vec3 N = normalize(vNrm + vec3(n1.x + n2.x * 0.6, 0.0, n1.y + n2.y * 0.6) * 0.28 * detail + vec3(n3.x, 0.0, n3.y) * 0.1);
          if (uRain.x > 0.02) {      // drops: rings close by, a rough skin further out
            float near = smoothstep(34.0, 14.0, dist) * min(uRain.x * 1.5, 1.0);
            if (near > 0.0) { vec2 rr = rainRings(vWPos.xz, uTime); N = normalize(N + vec3(rr.x, 0.0, rr.y) * 0.3 * near); }
            N = normalize(N + vec3(n2.y - n1.x, 0.0, n1.y - n2.x) * 0.1 * uRain.x);
          }
          bool under = !gl_FrontFacing;
          if (under) N = -N;

          // water body colour by depth (looking down through the water)
          float viewDepth = depth / max(0.18, abs(V.y));
          float a1 = 1.0 - exp(-viewDepth * 0.22);
          float a2 = 1.0 - exp(-viewDepth * 0.045);
          // among the mangroves the water stands still and is as brown and green as tea
          vec2 lq = vWPos.xz - vec2(${MID.x.toFixed(1)}, ${MID.z.toFixed(1)});
          lq = vec2(lq.x * ${Math.cos(YAW).toFixed(4)} - lq.y * ${Math.sin(YAW).toFixed(4)}, lq.x * ${Math.sin(YAW).toFixed(4)} + lq.y * ${Math.cos(YAW).toFixed(4)});
          float still = 1.0 - smoothstep(0.0, 13.0, length(max(abs(lq - vec2(${((BOX.u0 + BOX.u1) / 2).toFixed(1)}, ${((BOX.w0 + BOX.w1) / 2 - 3).toFixed(1)})) - vec2(${((BOX.u1 - BOX.u0) / 2 - 4).toFixed(1)}, ${((BOX.w1 - BOX.w0) / 2 - 3).toFixed(1)}), 0.0)));
          vec3 body = mix(mix(uShallow, vec3(0.2, 0.36, 0.15), still * 0.92), mix(uMid, vec3(0.05, 0.165, 0.075), still * 0.92), a1);
          body = mix(body, uDeep, a2 * (1.0 - 0.95 * still));
          vec3 lightCol = uSunColor * max(uSunDir.y, 0.0) * 0.32 + uAmbient * 0.42;
          body *= lightCol;
          // light scattering through wave crests
          float sss = pow(max(dot(V, -uSunDir) * 0.5 + 0.5, 0.0), 3.0) * smoothstep(0.1, 0.9, vCrest + 0.25) * vAtten;
          body += uShallow * uSunColor * sss * 0.16 * (1.0 - still);

          // reflection
          float fres = 0.02 + 0.98 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);      // clamp: looking straight down, N.V can come out a hair over 1
          vec3 R = reflect(-V, N);
          R.y = abs(R.y);
          vec3 refl = skyGradient(R);
          vec3 H = normalize(V + uSunDir);
          float spec = pow(max(dot(N, H), 0.0), 420.0) * 9.0 + pow(max(dot(N, H), 0.0), 60.0) * 0.35;
          refl += uSunColor * spec * smoothstep(-0.02, 0.08, uSunDir.y);

          vec3 col = mix(body, refl, fres);
          float alpha = clamp(0.42 + a1 * 0.7 + fres * 0.6, 0.0, 0.985);
          alpha *= smoothstep(0.0, 0.14, depth);                   // soft shoreline edge

          // ---- foam
          vec3 fm1 = texture2D(tFoam, uv * 0.075 + uTime * vec2(0.01, 0.006)).rgb;
          vec3 fm2 = texture2D(tFoam, uv * 0.19 - uTime * vec2(0.013, 0.004)).rgb;
          float fpat = fm1.r * 0.6 + fm2.r * 0.55;
          float off = -coast;                                       // metres from the shore
          float foam = 0.0;
          // surf lines rolling in to the beach
          float band = sin(off * 0.42 - uTime * 0.9 + fm1.g * 3.0);
          float lines = smoothstep(0.55, 0.98, band) * smoothstep(26.0, 3.0, off) * smoothstep(0.0, 1.5, off) * (1.0 - still);
          foam += lines * (0.35 + 0.65 * ax.g) * smoothstep(0.35, 0.75, fpat + 0.25);
          // lapping edge
          float lap = smoothstep(0.55, 0.0, depth) * (0.55 + 0.45 * sin(uTime * 1.3 + off * 2.0 + fm1.b * 6.0));
          // the tide over the flat of the mirror beach lies still, with a thin seam of foam where it touches the sand
          if (uTide > 0.0 && abs(uv.x - ${FLAT.x.toFixed(1)}) < ${(FLAT.rx * 1.6).toFixed(1)} && abs(uv.y - ${FLAT.z.toFixed(1)}) < ${(FLAT.rz * 1.6).toFixed(1)}) {
            float edge = uv.x > ${FLAT.x.toFixed(1)} ? 1.5 : 1.12;
            lap = mix(lap, smoothstep(0.09, 0.0, depth) * 0.5 * (0.6 + 0.4 * sin(uTime * 1.3 + fm1.b * 6.0)), 1.0 - smoothstep(edge - 0.2, edge, mirrorRim(uv)));
          }
          foam += lap * smoothstep(0.25, 0.6, fpat + 0.3) * (1.0 - 0.88 * still);
          // whitecaps on steep crests in open water
          foam += smoothstep(0.62, 1.0, vCrest) * vAtten * smoothstep(0.55, 0.8, fpat) * 0.8;
          foam *= inMap;
          // the big ship: a lace of foam all along her side, a curling wave at the bow that spreads as it runs aft
          vec3 sp = (uHulls[0] * vec4(vWPos, 1.0)).xyz;
          if (abs(sp.z) < 19.0 && abs(sp.x) < 13.0 && abs(sp.y) < 6.0) {
            float fz = clamp(sp.z + 19.0, 0.0, 37.99); int iz = int(fz);
            float side = abs(sp.x) - mix(uShip[iz], uShip[iz + 1], fract(fz)), run = max(0.0, 16.5 - sp.z);
            float churn = texture2D(tFoam, vec2(sp.z * 0.11 + uTime * (0.1 + uShipSpeed * 0.9), sp.x * 0.16)).r * 0.6 + texture2D(tFoam, vec2(sp.z * 0.27 + uTime * (0.12 + uShipSpeed * 1.7), sp.x * 0.33)).r * 0.55;
            float lace = smoothstep(0.35 + 1.3 * uShipSpeed, 0.0, side) * smoothstep(0.38, 0.72, churn + 0.12 + 0.2 * uShipSpeed) * (0.3 + 0.7 * uShipSpeed);
            float crest = 0.35 + run * 0.2, wide = 0.35 + run * 0.045;
            float bow = smoothstep(wide, 0.0, abs(side - crest)) * smoothstep(0.42, 0.78, churn + 0.34 - run * 0.012) * uShipSpeed * smoothstep(36.0, 8.0, run);
            foam += (lace + bow) * step(-0.2, side) * smoothstep(19.0, 17.5, abs(sp.z));
          }
          foam = clamp(foam, 0.0, 1.0);
          vec3 foamCol = (uSunColor * max(uSunDir.y, 0.0) * 0.3 + uAmbient * 0.55) * vec3(1.0);
          col = mix(col, foamCol, foam * 0.92);
          alpha = max(alpha, foam * smoothstep(0.0, 0.05, depth) * 0.95);
          if (uRain.w > 0.0) {
            // tiny lives in the water flash blue wherever something stirs it: breaking waves, the shore, whoever swims
            float grain = texture2D(uNoiseTex, uv * 0.37 + uTime * 0.013).r * 0.55 + texture2D(uNoiseTex, uv * 1.13 - uTime * 0.021).g * 0.55;
            float spark = smoothstep(0.55, 0.8, grain);
            float stir = foam * (0.45 + 0.8 * spark) + smoothstep(0.2, 0.75, vCrest) * vAtten * (0.07 + 0.4 * spark) + lines * 0.5 * smoothstep(0.35, 0.7, fpat);
            stir += lap * 0.4 * (0.3 + spark);
            if (dist < 90.0) for (int i = 0; i < ${STIRS}; i++) {
              vec4 q = uStir[i];
              if (q.w <= 0.0) continue;
              float r = distance(uv, q.xy), ring = q.z * 0.9;
              stir += q.w * exp(-q.z * 0.75) * (smoothstep(0.9 + q.z * 0.9, 0.1, r) * (0.35 + 1.1 * spark) + smoothstep(0.35, 0.0, abs(r - ring)) * 0.4);
            }
            if (uShoal.w > 0.0) {
              // long streaks that drift, brightest on the backs of the waves, and its edge moves outwards
              vec2 q = uv - uShoal.xy;
              float r = length(q), in_ = smoothstep(uShoal.z, uShoal.z * 0.45, r + 14.0 * (grain - 0.5));
              vec2 a = mat2(0.8, 0.6, -0.6, 0.8) * uv, b = mat2(0.94, -0.34, 0.34, 0.94) * uv;
              float drift = texture2D(uNoiseTex, a * vec2(0.0071, 0.019) + uTime * 0.0035).r * 0.6 + texture2D(uNoiseTex, b * vec2(0.031, 0.052) - uTime * 0.005).g * 0.45;
              float glint = smoothstep(0.42, 0.74, drift * 0.55 + texture2D(uNoiseTex, a * 0.137 + uTime * 0.011).g * 0.3 + texture2D(uNoiseTex, b * 0.29 - uTime * 0.017).r * 0.24 * smoothstep(110.0, 25.0, dist));
              float rim = smoothstep(9.0, 0.0, abs(r - uShoal.z * 0.86)) * 0.35;
              stir += uShoal.w * in_ * (0.09 + (rim + 0.7 * smoothstep(0.34, 0.66, drift)) * (0.14 + 0.85 * glint) * (0.5 + 0.7 * smoothstep(-0.12, 0.3, vCrest)));
            }
            vec3 blue = mix(vec3(0.01, 0.16, 0.75), vec3(0.12, 0.85, 1.25), smoothstep(0.1, 1.2, stir));
            col += blue * stir * uRain.w * inMap;
            alpha = max(alpha, clamp(stir, 0.0, 1.0) * smoothstep(0.0, 0.05, depth) * uRain.w * 0.9);
          }

          if (under) {
            // seen from below: bright window overhead, dark total reflection at grazing angles
            // Seen from below. Straight up there is a round window onto the sky, bent by the waves, with the sun
            // dancing in it; outside that window the surface is a mirror showing the water underneath.
            float up = clamp(dot(N, V), 0.0, 1.0);
            vec3 T = refract(-V, N, 1.333);
            float through = step(0.001, dot(T, T));
            T = through > 0.5 ? normalize(T) : vec3(0.0, 1.0, 0.0);
            T.y = abs(T.y);
            float window = smoothstep(0.62, 0.75, up) * through;
            // (the sky through the window is far brighter than anything below: pale, almost white towards the sun)
            vec3 sky = mix(skyGradient(T), vec3(0.66, 0.92, 1.0) * (0.2 + 0.95 * uDay), 0.6) * 1.25;
            float sd = clamp(dot(T, uSunDisc), 0.0, 1.0);
            sky += uSunColor * (pow(sd, 260.0) * 9.0 + pow(sd, 24.0) * 0.4 + pow(sd, 5.0) * 0.3) * smoothstep(-0.02, 0.08, uSunDisc.y);
            vec3 mirror = uFogColor * (0.5 + 0.35 * up) + foamCol * foam * 0.25;
            col = mix(mirror, sky, window);
            col = applyFog(col, dist * 0.8);
            alpha = 1.0;
          } else {
            col = applyMist(applyFog(col, dist), vWPos);
          }
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    for (const h of this.hulls) h.makeTranslation(0, 1e5, 0);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
  }

  /** Half breadths of the big ship, one per metre from z = -19 to 19. */
  shipShape(half: readonly number[]): void { ((this.mesh.material as THREE.ShaderMaterial).uniforms.uShip.value as Float32Array).set(half); }

  /** Keep the sea out of the cellar of a house that stands in it. */
  dryHouse(x0: number, z0: number, x1: number, z1: number): void { ((this.mesh.material as THREE.ShaderMaterial).uniforms.uHouse.value as THREE.Vector4).set(x0, z0, x1, z1); }

  /** Keep the sea out of a boat. `inverse` turns world into boat space; null when there is none. */
  dry(i: 0 | 1 | 2, inverse: THREE.Matrix4 | null): void { if (inverse) this.hulls[i].copy(inverse); else this.hulls[i].makeTranslation(0, 1e5, 0); }

  update(camPos: THREE.Vector3): void {
    this.mesh.position.set(Math.round(camPos.x / this.snap) * this.snap, 0, Math.round(camPos.z / this.snap) * this.snap);
  }
}
