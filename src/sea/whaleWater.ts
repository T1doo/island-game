import * as THREE from 'three';
import { allUniforms, GLSL_COMMON } from '../render/globals';
import { WAVES_GLSL } from '../world/waves';

/** Fine spray and drops: soft discs that are thrown once and then fly by themselves in the vertex shader. */
export class Spray {
  readonly mesh: THREE.Mesh;
  private at: THREE.InstancedBufferAttribute; private go: THREE.InstancedBufferAttribute; private how: THREE.InstancedBufferAttribute;
  private next = 0; private touched = false;

  /** `near`: seen from close by, so drops are drawn out along their way and mist is torn finer. */
  constructor(private cap: number, near = false) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2);
    g.index = q.index; g.setAttribute('position', q.attributes.position);
    const make = (name: string) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.at = make('aAt'); this.go = make('aGo'); this.how = make('aHow');
    for (let i = 0; i < cap; i++) this.at.setW(i, -1e6);
    g.instanceCount = cap;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...allUniforms(), uNear: { value: near ? 1 : 0 } }, transparent: true, depthWrite: false, fog: false,
      vertexShader: /* glsl */ `
        uniform float uTime; uniform vec3 uWind; uniform float uNear;
        attribute vec4 aAt;      // where, when
        attribute vec4 aGo;      // how fast, for how long
        attribute vec4 aHow;     // size, growth, weight (0 = hangs in the air, 1 = falls), strength
        varying vec2 vQ; varying vec3 vP; varying vec4 vK;
        void main() {
          float t = uTime - aAt.w, k = t / aGo.w;
          vQ = position.xy; vK = vec4(clamp(k, 0.0, 1.0), aHow.z, aHow.w, fract(aAt.w * 7.31 + aAt.x * 3.7));
          if (t < 0.0 || k > 1.0) { vP = vec3(0.0); gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float drag = mix(1.55, 0.12, aHow.z);
          vec3 p = aAt.xyz + aGo.xyz * (1.0 - exp(-drag * t)) / drag;
          p.y -= mix(0.045, 4.9, aHow.z) * t * t;
          p.xz += uWind.xz * (1.0 - aHow.z) * 0.85 * t * smoothstep(0.0, 2.5, t);
          vP = p;
          vec4 v = viewMatrix * vec4(p, 1.0);
          float size = aHow.x + aHow.y * (1.0 - exp(-1.1 * t));
          vec2 fly = (viewMatrix * vec4(aGo.xyz * exp(-drag * t) - vec3(0.0, mix(0.09, 9.8, aHow.z) * t, 0.0), 0.0)).xy; float quick = length(fly);
          vec2 along = quick > 0.01 ? fly / quick : vec2(0.0, 1.0);
          v.xy += uNear * aHow.z > 0.5 ? (along.yx * vec2(1.0, -1.0) * position.x * 0.5 + along * position.y * (1.0 + min(quick * 0.22, 2.2))) * size : position.xy * size;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        ${GLSL_COMMON}
        uniform float uNear;
        varying vec2 vQ; varying vec3 vP; varying vec4 vK;
        void main() {
          float r = length(vQ);
          if (r > 1.0) discard;
          vec2 uv = vQ * mix(0.16, 0.42, uNear) + vec2(vK.w * 7.0, vK.w * 3.0);
          float n = texture2D(uNoiseTex, uv + vK.x * 0.05).r * 0.65 + texture2D(uNoiseTex, uv * 2.7 - vK.x * 0.08).g * 0.35;
          // mist comes apart as it hangs; drops stay round
          float puff = max(0.0, 1.0 - r * r), body = mix(puff * puff * smoothstep(0.3 + (0.32 + 0.12 * uNear) * vK.x, 0.72 + 0.2 * vK.x, n + (0.3 - 0.14 * uNear) * puff), smoothstep(1.0, 0.5, r), vK.y);
          float life = smoothstep(0.0, 0.05, vK.x) * pow(1.0 - vK.x, mix(1.4, 0.7, vK.y));
          vec3 ray = vP - uCamPos; float dist = length(ray); ray /= dist;
          // seen against the sun, spray glows
          float into = max(dot(ray, uSunDir), 0.0);
          vec3 c = mix(uAmbient * 0.62, uSkyHorizon * (0.25 + 0.6 * uDay), 0.55) + uSunColor * (0.14 + 0.55 * pow(into, 6.0) + 0.9 * pow(into, 40.0));
          gl_FragColor = vec4(applyFog(c, dist), clamp(body * life * vK.z, 0.0, 1.0));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 12; this.mesh.name = 'spray-far';
  }

  /** `heavy`: 0 mist … 1 drops of water. */
  throw(x: number, y: number, z: number, time: number, vx: number, vy: number, vz: number, life: number, size: number, grow: number, heavy: number, strength: number): void {
    const i = this.next; this.next = (i + 1) % this.cap;
    this.at.setXYZW(i, x, y, z, time); this.go.setXYZW(i, vx, vy, vz, life); this.how.setXYZW(i, size, grow, heavy, strength);
    this.touched = true;
  }
  flush(): void { if (this.touched) { this.touched = false; this.at.needsUpdate = this.go.needsUpdate = this.how.needsUpdate = true; } }
  clear(): void { for (let i = 0; i < this.cap; i++) this.at.setW(i, -1e6); this.at.needsUpdate = true; }
}

/** Marks on the sea that ride its waves: white water, and the smooth round pools a big tail leaves behind. */
export class Marks {
  readonly mesh: THREE.Mesh;
  private at: THREE.InstancedBufferAttribute; private how: THREE.InstancedBufferAttribute;
  private next = 0; private touched = false;

  /** `fine`: how much finer the pattern of the foam is, for things seen from close by. */
  constructor(private cap: number, foam: THREE.Texture, fine = 1) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2, 6, 6);
    g.index = q.index; g.setAttribute('position', q.attributes.position);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.how = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    for (const a of [this.at, this.how]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aAt', this.at); g.setAttribute('aHow', this.how);
    for (let i = 0; i < cap; i++) this.at.setZ(i, -1e6);
    g.instanceCount = cap;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...allUniforms(), tFoam: { value: foam }, uFine: { value: fine } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      vertexShader: /* glsl */ `
        ${GLSL_COMMON}
        ${WAVES_GLSL}
        attribute vec4 aAt;      // x, z, when, for how long
        attribute vec4 aHow;     // size at first, growth, smooth pool (1) or white water (0), strength
        varying vec2 vQ; varying vec3 vP; varying vec3 vN; varying vec4 vK;
        void main() {
          float t = uTime - aAt.z, k = t / aAt.w;
          vQ = position.xy; vK = vec4(clamp(k, 0.0, 1.0), aHow.z, aHow.w, t);
          if (t < 0.0 || k > 1.0) { vP = vec3(0.0); vN = vec3(0.0, 1.0, 0.0); gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec2 w = aAt.xy + position.xy * (aHow.x + aHow.y * (1.0 - exp(-0.55 * t)));
          vec4 ax = texture2D(uAuxTex, clamp(mapUv(w), 0.0, 1.0));
          float atten = clamp(-terrainHeight(w) / 7.0, 0.05, 1.0) * ax.g * (1.0 - 0.7 * smoothstep(900.0, 3000.0, distance(w, uCamPos.xz)));
          vP = vec3(w.x, 0.0, w.y) + gerstner(w, uTime, atten, vN);
          vP.y += 0.05;
          gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${GLSL_COMMON}
        uniform sampler2D tFoam; uniform float uFine;
        varying vec2 vQ; varying vec3 vP; varying vec3 vN; varying vec4 vK;
        void main() {
          float r = length(vQ), dist = distance(vP, uCamPos);
          if (r > 1.0) discard;
          vec2 uv = vP.xz;
          float f = texture2D(tFoam, uv * 0.11 * uFine + uTime * vec2(0.012, 0.007)).r * 0.6 + texture2D(tFoam, uv * 0.27 * uFine - uTime * vec2(0.015, 0.004)).r * 0.55;
          vec3 white = uSunColor * max(uSunDir.y, 0.05) * 0.34 + mix(uAmbient * 0.6, uSkyHorizon * (0.2 + 0.55 * uDay), 0.5), c; float a;
          float wob = texture2D(uNoiseTex, uv * 0.021 * uFine).r - 0.5;
          if (vK.y > 0.5) {
            // still water: no ripples, so it mirrors the sky in one piece, with a thin seam of foam where it wells outwards
            float e = r + wob * 0.55, ring = smoothstep(0.1, 0.0, abs(e - 0.74)) * smoothstep(0.42, 0.8, f + 0.16) * (1.0 - smoothstep(0.1, 0.6, vK.x));
            vec3 V = normalize(uCamPos - vP), N = normalize(mix(vec3(0.0, 1.0, 0.0), vN, 0.35)), R = reflect(-V, N); R.y = abs(R.y);
            float fres = 0.09 + 0.91 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
            c = mix(vec3(0.02, 0.13, 0.19) * (uAmbient * 0.6 + uSunColor * 0.12), skyGradient(R), fres);
            a = smoothstep(0.86, 0.55, e) * 0.62 * (1.0 - smoothstep(0.45, 1.0, vK.x)) * smoothstep(0.0, 0.05, vK.x);
            c = mix(c, white, ring); a = max(a, ring * 0.8);
          } else {
            c = white;
            a = smoothstep(1.0, uFine > 1.0 ? 0.0 : 0.25, r + wob * (uFine > 1.0 ? 1.5 : 0.8)) * smoothstep(0.22 + 0.55 * vK.x, 0.62 + 0.42 * vK.x + (uFine > 1.0 ? 0.3 : 0.0), f + 0.2) * (1.0 - vK.x) * smoothstep(0.0, 0.04, vK.x);
          }
          gl_FragColor = vec4(applyFog(c, dist), clamp(a * vK.z, 0.0, 0.96));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 11; this.mesh.name = 'marks-far';
  }

  add(x: number, z: number, time: number, life: number, size: number, grow: number, pool: boolean, strength = 1): void {
    const i = this.next; this.next = (i + 1) % this.cap;
    this.at.setXYZW(i, x, z, time, life); this.how.setXYZW(i, size, grow, pool ? 1 : 0, strength); this.touched = true;
  }
  flush(): void { if (this.touched) { this.touched = false; this.at.needsUpdate = this.how.needsUpdate = true; } }
  clear(): void { for (let i = 0; i < this.cap; i++) this.at.setZ(i, -1e6); this.at.needsUpdate = true; }
}
