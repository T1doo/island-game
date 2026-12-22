import * as THREE from 'three';
import { G } from '../../render/globals';

/**
 * Sailcloth. Every sail is a four-cornered patch that the vertex shader fills with wind, flutters, brails up in swags
 * while it is being set or taken in, and rolls into a bundle on its spar when it is furled. All sails of one vessel are
 * one mesh; the vessel's own numbers (how much is set, which way it is braced, how full it stands) are uniforms.
 */
export interface SailSpec {
  /** square: hangs from a yard that is braced round its mast; stay: runs along a stay; boom: swings with the boom */
  kind: 'square' | 'stay' | 'boom';
  /** top left, top right, bottom right, bottom left (left = +X for a square sail; for the others: luff, then leech) */
  corners: readonly (readonly number[])[];
  /** mast the sail turns about (z) */
  pivot: number;
  /** how deep the wind blows it, in metres */
  depth: number;
  /** 0..1: later sails wait their turn while sail is being made */
  delay?: number;
  /** picture on the cloth: 1 = the sun of the ship's stern */
  emblem?: boolean;
  /** cloths across the width, for the seams */
  cloths?: number;
}

const PARS = /* glsl */ `
attribute vec3 sA; attribute vec3 sB; attribute vec3 sC; attribute vec3 sD;
attribute vec4 sInfo;       // kind (0 square, 1 stay, 2 boom), pivot z, depth, delay
uniform float uTime; uniform float uSet; uniform float uBrace; uniform float uBoom; uniform float uFill; uniform float uSide; uniform float uLuff;
varying vec2 vSailUv; varying float vSetHere;
vec3 sailPoint(vec2 q, float s) {
  float u = q.x, v = q.y, kind = sInfo.x;
  float ph = sInfo.y * 1.7 + sA.y;
  vec3 top = mix(sA, sB, u), flatP = mix(top, mix(sD, sC, u), v), p;
  float belly = pow(max(sin(3.14159 * u), 0.0), 0.75);
  float flap = sin(uTime * 7.0 + v * 6.0 + u * 5.0 + ph) * 0.35 + sin(uTime * 11.3 - u * 9.0 + ph) * 0.2;
  if (kind < 0.5) {
    float down = sin(1.5708 * min(1.0, v * 1.45)) * (1.0 - 0.42 * v * v);
    flatP.y = mix(top.y, flatP.y + belly * v * v * 0.16 * abs(top.y - flatP.y) , s);      // the foot is cut in an arch, and comes up as sail is taken in
    float swag = s * (1.0 - s) * 4.0;
    flatP.y -= swag * 0.5 * abs(sin(u * 12.566)) * smoothstep(0.1, 1.0, v);
    p = flatP;
    p.z += sInfo.z * down * belly * mix(0.25, 1.0, s) * uFill + flap * uLuff * v * belly * 0.6 + sin(uTime * 1.3 + ph) * 0.05 * down * belly;
    p.z += swag * 0.35 * abs(sin(u * 12.566 + 0.6)) * v;
    // furled: a roll lying on the fore side of the yard, pinched by its gaskets
    float a = v * 6.2832, r = (0.2 + 0.015 * sin(u * 40.0)) * (1.0 - 0.28 * pow(abs(cos(u * 21.99)), 14.0)) * (0.55 + 0.45 * belly);
    vec3 roll = vec3(top.x * 0.97, top.y + 0.02 - r * cos(a), top.z + 0.1 + r * sin(a));
    p = mix(roll, p, smoothstep(0.0, 0.22, s));
    p.z -= sInfo.y;
    float c = cos(uBrace), n = sin(uBrace);
    p.xz = vec2(p.x * c + p.z * n, -p.x * n + p.z * c);
    p.z += sInfo.y;
  } else {
    // u runs from the luff (stay or mast) to the leech, v from head to tack
    float bow = sin(1.5708 * min(1.0, u * 1.9)) * (1.0 - 0.55 * u * u) * sin(3.14159 * clamp(v * 0.92 + 0.05, 0.0, 1.0));
    p = flatP;
    p.x += sInfo.z * bow * uSide + flap * uLuff * u * 0.4 + sin(uTime * 1.7 + ph + v * 3.0) * 0.03 * u;
    vec3 luff = kind < 1.5 ? mix(sA, sD, mix(v * 0.35 + 0.62, v, s)) : mix(sD, sC, u);
    float a = (kind < 1.5 ? u : v) * 6.2832, r = kind < 1.5 ? 0.13 * sin(3.14159 * clamp(v, 0.02, 0.98)) + 0.02 : 0.1 * (0.6 + 0.4 * belly);
    vec3 roll = luff + vec3(r * sin(a), r * 1.2 * (1.0 - cos(a)) * (kind < 1.5 ? 0.6 : 1.0), kind < 1.5 ? r * cos(a) : 0.0);
    if (kind > 1.5) { p.y = mix(mix(sD, sC, u).y, p.y, s); }
    else p = mix(luff, p, s);
    p = mix(roll, p, smoothstep(0.0, 0.25, s));
    if (kind > 1.5) {
      p.z -= sInfo.y;
      float c = cos(uBoom), n = sin(uBoom);
      p.xz = vec2(p.x * c + p.z * n, -p.x * n + p.z * c);
      p.z += sInfo.y;
    }
  }
  return p;
}
`;
const HERE = 'float sHere = clamp((uSet * 1.5 - sInfo.w) * 1.0, 0.0, 1.0); sHere = sHere * sHere * (3.0 - 2.0 * sHere);';

export class Sails {
  readonly mesh: THREE.Mesh;
  /** 0 furled … 1 everything set */
  readonly set = { value: 0 };
  /** yards turned about their masts, and the boom about its own (radians, + = clockwise seen from below) */
  readonly brace = { value: 0 };
  readonly boom = { value: 0 };
  /** how full the square sails stand (1 = drawing well, below 0 = aback) and which side the others belly to (-1..1) */
  readonly fill = { value: 0.6 };
  readonly side = { value: 0.6 };
  /** 0..1: shaking because the bow points at the wind */
  readonly luff = { value: 0 };

  constructor(specs: readonly SailSpec[], colors: { cloth: THREE.ColorRepresentation; accent: THREE.ColorRepresentation; stripes?: boolean }, bounds: THREE.Sphere) {
    const NU = 14, NV = 14, per = (NU + 1) * (NV + 1);
    const n = specs.length * per, arr = (k: number) => new Float32Array(n * k);
    const pos = arr(3), A = arr(3), B = arr(3), C = arr(3), D = arr(3), info = arr(4), look = arr(2), index: number[] = [];
    specs.forEach((s, si) => {
      const [a, b, c, d] = s.corners;
      for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
        const k = si * per + j * (NU + 1) + i;
        pos[k * 3] = i / NU; pos[k * 3 + 1] = j / NV;
        A.set(a, k * 3); B.set(b, k * 3); C.set(c, k * 3); D.set(d, k * 3);
        info.set([s.kind === 'square' ? 0 : s.kind === 'stay' ? 1 : 2, s.pivot, s.depth, s.delay ?? 0], k * 4);
        look.set([s.cloths ?? 8, s.emblem ? 1 : 0], k * 2);
        if (i < NU && j < NV) { const q = k, r = k + 1, t = k + NU + 1; index.push(q, t, r, r, t, t + 1); }
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(arr(3).fill(0.577), 3));
    for (const [name, data, size] of [['sA', A, 3], ['sB', B, 3], ['sC', C, 3], ['sD', D, 3], ['sInfo', info, 4], ['sLook', look, 2]] as const) geo.setAttribute(name, new THREE.BufferAttribute(data, size));
    geo.setIndex(index);
    geo.boundingSphere = bounds; geo.boundingBox = new THREE.Box3().setFromCenterAndSize(bounds.center, new THREE.Vector3().setScalar(bounds.radius * 2));

    const uniforms = {
      uTime: G.uTime, uSunDir: G.uSunDir, uSunColor: G.uSunColor, uSet: this.set, uBrace: this.brace, uBoom: this.boom, uFill: this.fill, uSide: this.side, uLuff: this.luff,
      uCloth: { value: new THREE.Color(colors.cloth) }, uAccent: { value: new THREE.Color(colors.accent) }, uStripes: { value: colors.stripes ? 1 : 0 },
    };
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0, side: THREE.DoubleSide });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\n${PARS}\nattribute vec2 sLook; varying vec2 vLook; varying vec3 vSailW;`)
        .replace('#include <beginnormal_vertex>', /* glsl */ `
          ${HERE}
          vec2 sq = position.xy;
          vec3 sp0 = sailPoint(sq, sHere);
          float eu = sq.x > 0.5 ? -0.02 : 0.02, ev = sq.y > 0.5 ? -0.02 : 0.02;
          vec3 sn = cross(sailPoint(sq + vec2(0.0, ev), sHere) - sp0, sailPoint(sq + vec2(eu, 0.0), sHere) - sp0) * (eu * ev > 0.0 ? 1.0 : -1.0);
          vec3 objectNormal = length(sn) > 1e-7 ? normalize(sn) : vec3(0.0, 0.0, 1.0);
          vSailUv = sq; vSetHere = sHere; vLook = sLook;`)
        .replace('#include <begin_vertex>', 'vec3 transformed = sp0; vSailW = (modelMatrix * vec4(sp0, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', /* glsl */ `#include <common>
          uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uCloth; uniform vec3 uAccent; uniform float uStripes;
          varying vec2 vSailUv; varying float vSetHere; varying vec2 vLook; varying vec3 vSailW;`)
        .replace('#include <color_fragment>', /* glsl */ `
          {
            vec3 cloth = uCloth;
            float cu = vSailUv.x * vLook.x, w = fwidth(cu);
            float seam = (1.0 - smoothstep(0.02, 0.05 + w, abs(fract(cu + 0.5) - 0.5))) * (1.0 - smoothstep(0.15, 0.5, w));
            float cloths = fract(sin(floor(cu) * 91.7 + vLook.x) * 4375.5);
            cloth *= 0.95 + 0.07 * cloths;
            if (uStripes > 0.5) {
              // a small boat's sail: broad coloured panels
              float band = step(0.5, fract(vSailUv.y * 2.5 + 0.28));
              cloth = mix(cloth, uAccent, band);
              float sy = abs(fract(vSailUv.y * 5.0 + 0.06) - 0.5) * 2.0;
              seam = max(seam * 0.0, smoothstep(0.95, 1.0, sy) * 0.8);
            } else {
              // reef bands with their points, a rope along the edges
              float rb = min(abs(vSailUv.y - 0.22), abs(vSailUv.y - 0.4));
              float band = 1.0 - smoothstep(0.006, 0.012, rb);
              cloth *= 1.0 - 0.1 * band;
              float pt = (1.0 - smoothstep(0.05, 0.12, abs(fract(cu * 1.0) - 0.5))) * step(0.0, vSailUv.y - 0.22) * step(vSailUv.y, 0.27);
              cloth *= 1.0 - 0.3 * pt * (1.0 - smoothstep(0.1, 0.3, w));
              if (vLook.y > 0.5) {
                vec2 q = (vSailUv - vec2(0.5, 0.52)) * vec2(1.35, 1.0) / 0.3;
                float r = length(q), a = atan(q.y, q.x);
                float ray = 0.62 + 0.3 * pow(abs(cos(a * 8.0)), 0.6);
                float sun = max(1.0 - smoothstep(0.4, 0.43, r), smoothstep(0.47, 0.49, r) * (1.0 - smoothstep(ray, ray + 0.03, r)));
                sun = max(sun, smoothstep(0.985, 1.0, r) * (1.0 - smoothstep(1.05, 1.07, r)));
                cloth = mix(cloth, uAccent, sun * 0.92);
              }
            }
            float ex = min(vSailUv.x, 1.0 - vSailUv.x), ey = min(vSailUv.y, 1.0 - vSailUv.y);
            float hem = 1.0 - smoothstep(0.006, 0.014, min(ex, ey));
            cloth *= (1.0 - 0.22 * seam) * (1.0 - 0.28 * hem);
            cloth *= mix(0.86, 1.0, vSetHere);
            diffuseColor.rgb = cloth;
          }`)
        // cloth lets the sun through: the shaded side glows
        .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
          {
            vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
            float through = max(0.0, -dot(wn, uSunDir)) * smoothstep(-0.02, 0.1, uSunDir.y);
            reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.93, 0.78) * uSunColor * through * 0.2 * mix(0.25, 1.0, vSetHere);
          }`);
    };
    mat.customProgramCacheKey = () => 'sailcloth';
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    depth.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PARS}`).replace('#include <begin_vertex>', `${HERE}\nvec3 transformed = sailPoint(position.xy, sHere);`);
    };
    depth.customProgramCacheKey = () => 'sailcloth-depth';
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.customDepthMaterial = depth;
    this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.mesh.name = 'sails';
  }
}

/** Where the wind blows to, as a unit vector (the same wind that moves the palms). */
export function windDir(out: { x: number; z: number }): { x: number; z: number } {
  const w = G.uWind.value, l = Math.hypot(w.x, w.z) || 1;
  out.x = w.x / l; out.z = w.z / l;
  return out;
}
