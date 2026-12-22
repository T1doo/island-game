import * as THREE from 'three';
import { G } from '../render/globals';

const VERTEX = /* glsl */ `
  attribute vec4 seed;
  uniform float uTime; uniform vec3 uWind; uniform vec2 uHalf; uniform vec3 uCamPos;
  varying vec2 vO; varying float vA; varying float vS; varying vec3 vW;
  void main() {
    float life = fract(uTime * mix(0.055, 0.1, seed.w) + seed.z);
    // more of it along the edges, where the water is stirred
    vec3 p = vec3((seed.x * 2.0 - 1.0) * uHalf.x, 0.06 + life * (1.1 + seed.w * 0.9), (seed.y * 2.0 - 1.0) * uHalf.y);
    vec3 w = (modelMatrix * vec4(p, 1.0)).xyz;
    w.xz += uWind.xz * uWind.y * life * life * 0.9 + 0.14 * vec2(sin(uTime * 0.7 + seed.z * 40.0), cos(uTime * 0.6 + seed.x * 40.0)) * life;
    float r = mix(0.34, 1.15, life) * (0.7 + 0.6 * seed.w);
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vO = position.xy; vS = seed.z * 17.0 + life; vW = w + (right * position.x + up * position.y) * r;
    // a puff right in front of the eyes would be one flat pane
    vA = smoothstep(0.0, 0.18, life) * (1.0 - smoothstep(0.45, 1.0, life)) * smoothstep(0.5, 2.2, distance(uCamPos, w));
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }`;
const FRAGMENT = /* glsl */ `
  uniform sampler2D uNoiseTex; uniform vec3 uSunColor; uniform vec3 uSunDir; uniform vec3 uAmbient; uniform float uLampOn; uniform float uBase; uniform float uFogDensity; uniform vec3 uCamPos;
  varying vec2 vO; varying float vA; varying float vS; varying vec3 vW;
  void main() {
    float d = length(vO), n = texture2D(uNoiseTex, vO * 0.16 + vec2(vS * 0.13, vS * 0.37)).r;
    float a = smoothstep(1.0, 0.1, d + (n - 0.5) * 0.9);
    a *= a * vA * smoothstep(0.0, 0.3, vW.y - uBase);          // fades towards the water instead of being cut off by it
    vec3 col = uAmbient * 0.75 + uSunColor * 0.16 * max(uSunDir.y, 0.0) + vec3(1.0, 0.72, 0.45) * 0.16 * uLampOn;
    gl_FragColor = vec4(col, a * 0.2 * exp(-pow(distance(vW, uCamPos) * uFogDensity, 2.0)));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** Steam that curls up from a hot pool. `rect`: x0, z0, x1, z1 and `level` in the space of the building it is added to; `base`: the same level in the world. */
export function makeSteam(rect: number[], level: number, base: number, lampOn: { value: number }): THREE.Mesh {
  const [x0, z0, x1, z1] = rect, n = Math.round(Math.min(26, 8 + (x1 - x0) * (z1 - z0) * 0.45));
  const g = new THREE.InstancedBufferGeometry(), seed = new Float32Array(n * 4);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (let i = 0; i < n * 4; i++) seed[i] = (Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1 * 0.5 + 0.5;
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
  g.instanceCount = n;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, vertexShader: VERTEX, fragmentShader: FRAGMENT,
    uniforms: {
      uTime: G.uTime, uWind: G.uWind, uCamPos: G.uCamPos, uSunColor: G.uSunColor, uSunDir: G.uSunDir, uAmbient: G.uAmbient, uNoiseTex: G.uNoiseTex, uFogDensity: G.uFogDensity,
      uLampOn: lampOn, uBase: { value: base }, uHalf: { value: new THREE.Vector2((x1 - x0) / 2, (z1 - z0) / 2) },
    },
  }));
  mesh.position.set((x0 + x1) / 2, level, (z0 + z1) / 2);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), Math.hypot(x1 - x0, z1 - z0) / 2 + 2.5);
  mesh.renderOrder = 13;
  return mesh;
}

/** Water that runs from a spout (at `x, y, z`, pointing along `yaw`) in a thin arc down to `level`. */
export function makeSpout(x: number, y: number, z: number, yaw: number, level: number): THREE.Mesh {
  const N = 14, K = 6, pos: number[] = [], uv: number[] = [], idx: number[] = [], drop = y - level, reach = 0.42 * Math.sqrt(drop);
  for (let i = 0; i <= N; i++) {
    const t = i / N, r = 0.034 * (1 - 0.35 * t), out = reach * t, h = -drop * t * t;
    for (let k = 0; k <= K; k++) {
      const a = k / K * Math.PI * 2, across = Math.cos(a) * r * 1.15, lift = Math.sin(a) * r;
      pos.push(Math.sin(yaw) * (out + lift * t) + Math.cos(yaw) * across, h + lift * (1 - t), Math.cos(yaw) * (out + lift * t) - Math.sin(yaw) * across); uv.push(k / K, t);
    }
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) { const a = i * (K + 1) + k, b = a + K + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  // rings where it lands
  const at = pos.length / 3, ex = Math.sin(yaw) * reach, ez = Math.cos(yaw) * reach;
  for (const [px, pz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(ex + px * 0.42, -drop + 0.012, ez + pz * 0.42); uv.push(2 + px * 0.5 + 0.5, pz * 0.5 + 0.5); }
  idx.push(at, at + 2, at + 1, at, at + 3, at + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: G.uTime, uAmbient: G.uAmbient, uSunColor: G.uSunColor, uNoiseTex: G.uNoiseTex },
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uAmbient; uniform vec3 uSunColor; uniform sampler2D uNoiseTex; varying vec2 vUv;
      void main() {
        vec3 lit = uAmbient * 0.7 + uSunColor * 0.2; float a;
        if (vUv.x > 1.5) {
          vec2 q = (vUv - vec2(2.0, 0.0)) * 2.0 - 1.0; float d = length(q);
          float ring = 0.5 + 0.5 * sin(d * 26.0 - uTime * 11.0);
          a = (1.0 - smoothstep(0.35, 1.0, d)) * (0.16 * ring + 0.75 * smoothstep(0.26, 0.05, d + 0.1 * texture2D(uNoiseTex, q * 0.4 + uTime * 0.6).r));
        } else {
          float s = texture2D(uNoiseTex, vec2(vUv.x * 0.7, vUv.y * 0.5 - uTime * 1.5)).r;
          a = mix(0.4, 0.95, smoothstep(0.35, 0.75, s + vUv.y * 0.25)) * smoothstep(0.0, 0.04, vUv.y);
        }
        gl_FragColor = vec4(lit, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.position.set(x, y, z); mesh.renderOrder = 12;
  return mesh;
}
