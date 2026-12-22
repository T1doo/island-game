import * as THREE from 'three';
import { G } from '../render/globals';

/** Everything in the cave that moves by itself: embers, dust in the lamplight, drips, the waterfall into the lake. All of it runs in shaders. */

const OUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

/** uniform shared by all point effects: pixels per metre at one metre from the camera */
export const pointScale = { value: 600 };

function points(position: Float32Array, info: Float32Array, vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform> = {}): THREE.Points {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4));
  const p = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uTime: G.uTime, uCamPos: G.uCamPos, uScale: pointScale, ...uniforms }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader, fragmentShader }));
  p.frustumCulled = false; p.renderOrder = 4;
  return p;
}

/** Embers that climb from the torches and go out. `flames`: x, y, z each. */
export function embers(flames: number[]): THREE.Points {
  const per = 7, n = (flames.length / 3) * per, pos = new Float32Array(n * 3), info = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const f = Math.floor(i / per) * 3;
    pos.set([flames[f], flames[f + 1], flames[f + 2]], i * 3);
    info.set([(i * 0.618) % 1, (i * 0.7548) % 1, (i * 0.5698) % 1, 0.35 + ((i * 0.33) % 0.4)], i * 4);
  }
  return points(pos, info, /* glsl */ `
    attribute vec4 aInfo; uniform float uTime; uniform float uScale; varying float vA;
    void main() {
      float t = fract(uTime * aInfo.w + aInfo.x), k = floor(uTime * aInfo.w + aInfo.x);
      vec2 dir = vec2(sin(k * 12.9 + aInfo.y * 6.3), cos(k * 7.7 + aInfo.z * 6.3));
      vec3 p = position + vec3(dir.x, 0.0, dir.y) * (0.03 + t * 0.2) + vec3(sin(uTime * 5.0 + aInfo.y * 40.0) * 0.035 * t, 0.12 + t * (0.55 + aInfo.z * 0.6), cos(uTime * 4.3 + aInfo.z * 40.0) * 0.035 * t);
      vec4 mv = viewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      float size = 0.02 * uScale / max(-mv.z, 0.4);
      vA = (1.0 - t) * smoothstep(0.0, 0.1, t) * step(0.35, fract(k * 0.37 + aInfo.y)) * clamp(size, 0.0, 1.0);
      gl_PointSize = max(size, 1.5);
    }`, /* glsl */ `
    varying float vA;
    void main() {
      float r = length(gl_PointCoord - 0.5) * 2.0;
      gl_FragColor = vec4(vec3(1.0, 0.42, 0.1) * 2.4, max(1.0 - r, 0.0) * vA);${OUT}
    }`);
}

/** Dust hanging in the air round the camera, seen where the lamp reaches. */
export function motes(lamp: { uLampPos: THREE.IUniform; uLampColor: THREE.IUniform }): THREE.Points {
  const n = 260, pos = new Float32Array(n * 3), info = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    pos.set([((i * 0.8191725) % 1) * 12, ((i * 0.6710436) % 1) * 12, ((i * 0.5497005) % 1) * 12], i * 3);
    info.set([(i * 0.618) % 1, (i * 0.7548) % 1, (i * 0.5698) % 1, 0], i * 4);
  }
  return points(pos, info, /* glsl */ `
    attribute vec4 aInfo; uniform float uTime; uniform float uScale; uniform vec3 uCamPos; uniform vec3 uLampPos; uniform vec3 uLampColor; varying vec3 vC;
    void main() {
      vec3 drift = vec3(sin(uTime * 0.13 + aInfo.x * 40.0), sin(uTime * 0.17 + aInfo.y * 40.0) * 0.6 - uTime * 0.02, cos(uTime * 0.11 + aInfo.z * 40.0)) * 0.7;
      vec3 p = uCamPos + mod(position + drift - uCamPos, 12.0) - 6.0;
      vec4 mv = viewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      vec3 L = uLampPos - p;
      float size = (0.008 + 0.010 * aInfo.z) * uScale / max(-mv.z, 0.4);
      float tw = 0.5 + 0.5 * sin(uTime * (0.6 + aInfo.y) + aInfo.x * 50.0);
      vC = uLampColor * (0.32 / (1.0 + dot(L, L) * 0.32)) * tw * smoothstep(0.4, 1.4, -mv.z) * clamp(size / 1.5, 0.2, 1.0);
      gl_PointSize = clamp(size, 1.5, 9.0);
    }`, /* glsl */ `
    varying vec3 vC;
    void main() {
      float r = length(gl_PointCoord - 0.5) * 2.0;
      gl_FragColor = vec4(vC, max(1.0 - r, 0.0));${OUT}
    }`, { uLampPos: lamp.uLampPos, uLampColor: lamp.uLampColor });
}

/** Water dripping from stalactites. `drops`: x, y of the tip, z, y where it lands. */
export function drips(drops: number[]): THREE.Points {
  const n = drops.length / 4, pos = new Float32Array(n * 3), info = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const o = i * 4; pos.set([drops[o], drops[o + 1], drops[o + 2]], i * 3); info.set([(i * 0.618) % 1, 2.2 + ((i * 0.7548) % 1) * 3.5, drops[o + 3], 0], i * 4); }
  return points(pos, info, /* glsl */ `
    attribute vec4 aInfo; uniform float uTime; uniform float uScale; varying float vA; varying float vRing;
    void main() {
      float t = fract(uTime / aInfo.y + aInfo.x) * aInfo.y, h = position.y - aInfo.z, fall = sqrt(h / 4.9);
      vec3 p = position; vRing = 0.0;
      float size = 0.045;
      if (t < fall) { p.y -= 4.9 * t * t; vA = 0.8; }
      else { p.y = aInfo.z + 0.03; float s = (t - fall) / 0.35; vRing = 1.0; vA = max(1.0 - s, 0.0) * 0.6; size = 0.05 + 0.22 * min(s, 1.0); }
      vec4 mv = viewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      float px = size * uScale / max(-mv.z, 0.4);
      vA *= clamp(px / 1.6, 0.0, 1.0) * step(-mv.z, 26.0);
      gl_PointSize = clamp(px, 1.6, 60.0);
    }`, /* glsl */ `
    varying float vA; varying float vRing;
    void main() {
      vec2 q = (gl_PointCoord - 0.5) * 2.0;
      float a = vRing > 0.5 ? smoothstep(0.35, 0.0, abs(length(q * vec2(1.0, 2.6)) - 0.75)) : max(1.0 - length(q * vec2(2.2, 1.0)), 0.0);
      gl_FragColor = vec4(vec3(0.62, 0.86, 0.95) * 0.75, a * vA);${OUT}
    }`);
}

/** A fall out of a hole in the roof: `top` just inside the rock, `level` of the water below, `r` its radius up there. */
export function cascade(top: THREE.Vector3, level: number, r: number, lamp: Record<string, THREE.IUniform>): THREE.Group {
  const group = new THREE.Group(), H = top.y - level, across = 36, down = 24;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const layer of [0, 1]) {
    const base = pos.length / 3;
    for (let j = 0; j <= down; j++) {
      const t = j / down;
      for (let i = 0; i <= across; i++) {
        const a = (i / across) * Math.PI * 2, k = r * (1 - layer * 0.42) * (0.8 + 0.2 * Math.sin(a * 3 + layer * 2) * Math.cos(a * 2 + 1) + 0.12 * t);
        pos.push(top.x + Math.cos(a) * k, top.y - H * t, top.z + Math.sin(a) * k * 0.7);
        uv.push((i / across) * 3 + layer * 0.37, t);
      }
    }
    for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) { const a = base + j * (across + 1) + i, b = a + across + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const common = { uTime: G.uTime, uNoiseTex: G.uNoiseTex, uLampPos: lamp.uLampPos, uLampColor: lamp.uLampColor };
  const sheet = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...common, uH: { value: H } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uH; uniform sampler2D uNoiseTex; uniform vec3 uLampPos; uniform vec3 uLampColor;
      varying vec2 vUv; varying vec3 vW;
      void main() {
        float t = sqrt(vUv.y + 0.02);
        float a = texture2D(uNoiseTex, vec2(vUv.x, t * uH * 0.06 - uTime * 0.36)).r;
        float b = texture2D(uNoiseTex, vec2(vUv.x * 3.0 + 0.3, t * uH * 0.11 - uTime * 0.55)).g;
        float strand = smoothstep(0.46, 0.84, a * 0.6 + b * 0.55);
        vec3 L = uLampPos - vW;
        vec3 col = mix(vec3(0.03, 0.14, 0.16), vec3(0.4, 0.78, 0.82), strand) * (0.22 + 0.5 * vUv.y * vUv.y) + uLampColor * (0.16 / (1.0 + dot(L, L) * 0.05)) * strand;
        gl_FragColor = vec4(col, (0.07 + 0.6 * strand) * smoothstep(0.0, 0.05, vUv.y) * (1.0 - 0.6 * smoothstep(0.93, 1.0, vUv.y)));${OUT}
      }`,
  }));
  sheet.renderOrder = 3; sheet.frustumCulled = false;
  group.add(sheet);
  // white water and spray where it lands
  const n = 150, p = new Float32Array(n * 3), info = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const a = ((i * 0.618) % 1) * Math.PI * 2, k = r * (0.6 + ((i * 0.37) % 1) * 0.45);
    p.set([top.x + Math.cos(a) * k, level, top.z + Math.sin(a) * k * 0.7], i * 3);
    info.set([(i * 0.7548) % 1, (i * 0.5698) % 1, (i * 0.8191) % 1, i % 3 === 0 ? 1 : 0], i * 4);
  }
  const spray = points(p, info, /* glsl */ `
    attribute vec4 aInfo; uniform float uTime; uniform float uScale; varying float vA;
    void main() {
      float mist = aInfo.w, t = fract(uTime * mix(1.15, 0.16, mist) + aInfo.x), an = aInfo.y * 6.283;
      vec3 v = vec3(cos(an), 0.0, sin(an)) * mix(0.75, 1.5, mist) * (0.3 + aInfo.z);
      vec3 q = position + v * t + vec3(0.0, mix(1.5 * aInfo.z * t * (1.0 - t) * 4.0 * 0.45, 0.25 + 1.1 * t, mist), 0.0);
      vec4 mv = viewMatrix * vec4(q, 1.0);
      gl_Position = projectionMatrix * mv;
      float px = mix(0.05, 1.5 + t, mist) * uScale / max(-mv.z, 0.5);
      vA = mix(0.75, 0.05, mist) * sin(t * 3.1416) * clamp(px / 1.5, 0.0, 1.0);
      gl_PointSize = clamp(px, 1.5, 260.0);
    }`, /* glsl */ `
    varying float vA;
    void main() {
      float r = length(gl_PointCoord - 0.5) * 2.0;
      gl_FragColor = vec4(vec3(0.5, 0.85, 0.9) * 0.9, pow(max(1.0 - r, 0.0), 1.5) * vA);${OUT}
    }`);
  group.add(spray);
  return group;
}
