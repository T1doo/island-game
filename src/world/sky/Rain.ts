import * as THREE from 'three';
import { G, GLSL_COMMON, allUniforms } from '../../render/globals';
import { WET_GLSL } from '../../render/wet';
import type { Weather } from '../Weather';

/** The air around the camera that is filled with drops, in metres; what leaves it on one side comes in on the other. */
const NEAR = [24, 14, 24] as const, FAR = [104, 40, 104] as const, SPLASH = 26;

/** Where a drop at `w` ends: the ground, the sea, or the roof over that spot. `cover`: how much of it the leaves catch. */
const LANDS = /* glsl */ `
  uniform vec4 uBrolly;
  float landing(vec3 w) {
    float y = max(terrainHeight(w.xz), 0.0);
    vec2 uv = (w.xz - uRoofBox.xy) / max(uRoofBox.z, 1.0);
    if (uRoofBox.z > 1.0 && uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0) { vec4 r = texture2D(uRoof, uv); if (r.a > 0.5) y = max(y, r.r + uRoofBox.w); }
    // the player's umbrella (its top, and the radius it keeps dry)
    float out_ = distance(w.xz, uBrolly.xz);
    if (out_ < uBrolly.w) y = max(y, uBrolly.y - 0.3 * out_);
    return y;
  }
  float leaves(vec2 xz) { return smoothstep(0.35, 0.75, texture2D(uAuxTex, clamp(mapUv(xz), 0.0, 1.0)).b); }
`;

function drops(count: number, seed0: number): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  let s = seed0;
  const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, (_, i) => (i % 4 === 3 ? (Math.floor(i / 4) + 0.5) / count : rand())), 4));
  g.instanceCount = count;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}

/**
 * Falling rain, its splashes, and the drops that the forest lets go for a while afterwards. Every drop is placed by the
 * shader, which knows the ground, the sea and the roofs (render/roofs.ts), so none falls indoors, under a parasol or in the cave.
 */
export class Rain {
  readonly group = new THREE.Group();
  private readonly fall = { value: new THREE.Vector3() };
  private readonly fallFar = { value: new THREE.Vector3() };
  /** the way the drops go, seen from the moving camera */
  private readonly way = { value: new THREE.Vector3(0, -1, 0) };
  /** x: rain, y: drips from leaves, z: radius around the camera that stays free (inside a car) */
  /** x, y, z of the top of the player's umbrella, w the radius it covers: 0 while it is folded */
  readonly brolly = { value: new THREE.Vector4() };
  private readonly amount = { value: new THREE.Vector3() };
  private readonly meshes: { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; full: number }[] = [];
  private readonly was = new THREE.Vector3(1e9, 0, 0);
  private readonly drift = new THREE.Vector3();

  constructor(mobile: boolean) {
    const uniforms = { ...allUniforms(), uFall: this.fall, uWay: this.way, uAmount: this.amount, uBrolly: this.brolly };
    const common = `${GLSL_COMMON}\n${WET_GLSL}\nuniform vec3 uFall; uniform vec3 uWay; uniform vec3 uAmount; attribute vec4 aSeed;\n${LANDS}`;
    const light = /* glsl */ `vec3 rainLight = uAmbient * 0.42 + uSunColor * 0.1 + vec3(0.5, 0.56, 0.75) * uSky.z;`;
    const make = (name: string, geo: THREE.InstancedBufferGeometry, full: number, u: Record<string, THREE.IUniform>, vertexShader: string, fragmentShader: string) => {
      const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ name, uniforms: u, vertexShader, fragmentShader, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }));
      mesh.frustumCulled = false; mesh.renderOrder = 14; mesh.name = name;
      this.meshes.push({ mesh, geo, full });
      this.group.add(mesh);
    };
    const falling = (far: boolean) => {
      const box = far ? FAR : NEAR;
      return /* glsl */ `
        ${common}
        varying vec2 vQ; varying float vA; varying vec3 vL; varying float vS;
        void main() {
          const vec3 BOX = vec3(${box.map((v) => v.toFixed(1)).join(', ')});
          vec3 w = uCamPos + mod(aSeed.xyz * BOX + uFall - uCamPos, BOX) - BOX * 0.5;
          float d = distance(w, uCamPos), cover = leaves(w.xz);
          // under trees most of it is caught; what drips through comes in fewer, heavier drops, also after the rain
          float rain = uAmount.x * (1.0 - 0.72 * cover), drip = ${far ? '0.0' : 'uAmount.y * cover * 0.11'};
          bool heavy = aSeed.w >= rain;
          float land = landing(w);
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; vQ = vec2(0.0); vL = vec3(0.0); vS = aSeed.x;
          if (aSeed.w < rain + drip && w.y > land + 0.04 && d > uAmount.z) {
            ${far ? /* glsl */ `
            float wide = 3.4, len = 7.5;
            vA = smoothstep(9.0, 17.0, d) * (1.0 - smoothstep(38.0, 50.0, d)) * 0.34;` : /* glsl */ `
            float wide = max(heavy ? 0.013 : 0.009, d * 0.0017), len = (heavy ? 0.16 : 0.62) * (0.75 + 0.5 * aSeed.x);
            vA = smoothstep(0.9, 3.4, d) * (1.0 - smoothstep(8.5, 11.8, d)) * (heavy ? 0.7 : 0.5);`}
            vec3 side = normalize(cross(uWay, uCamPos - w));
            vec3 p = w - uWay * position.y * len + side * position.x * wide;
            ${far ? 'p.y = max(p.y, land);' : ''}
            ${light}
            // through a telescope the drops close by are far out of focus: hardly more than a haze
            vA *= 1.0 - ${far ? '0.6' : '1.0'} * smoothstep(4.0, 9.0, projectionMatrix[1][1]);
            vL = rainLight; vQ = vec2(position.x + 0.5, position.y);
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }
        }`;
    };
    make('rain', drops(mobile ? 2800 : 7600, 7), mobile ? 2800 : 7600, uniforms, falling(false), /* glsl */ `
      varying vec2 vQ; varying float vA; varying vec3 vL; varying float vS;
      void main() {
        float a = vA * smoothstep(0.0, 0.5, vQ.x) * smoothstep(1.0, 0.5, vQ.x) * 1.7 * smoothstep(0.0, 0.12, vQ.y) * smoothstep(1.0, 0.25, vQ.y);
        gl_FragColor = vec4(vL * (1.05 + 0.5 * vS), a);
      }`);
    make('rain-far', drops(mobile ? 90 : 230, 23), mobile ? 90 : 230, { ...uniforms, uFall: this.fallFar }, falling(true), /* glsl */ `
      varying vec2 vQ; varying float vA; varying vec3 vL; varying float vS;
      float h(float n) { return fract(sin(n * 91.345 + vS * 17.0) * 47453.5453); }
      void main() {
        // a curtain of thin threads
        float x = vQ.x * 34.0, c = floor(x), f = fract(x) - 0.5, r = h(c);
        float y = vQ.y * (1.6 + r) + h(c + 40.0) * 7.0, seg = fract(y);
        float a = smoothstep(0.5, 0.05, abs(f)) * step(0.35, r) * smoothstep(0.0, 0.15, seg) * smoothstep(0.75, 0.3, seg);
        a *= smoothstep(0.0, 0.2, vQ.x) * smoothstep(1.0, 0.8, vQ.x) * smoothstep(0.0, 0.2, vQ.y) * smoothstep(1.0, 0.6, vQ.y);
        gl_FragColor = vec4(vL * 1.1, a * vA);
      }`);
    make('rain-splash', drops(mobile ? 550 : 1500, 41), mobile ? 550 : 1500, uniforms, /* glsl */ `
      ${common}
      varying vec2 vQ; varying float vA; varying vec3 vL; varying float vAge; varying float vS;
      void main() {
        float t = uTime * (2.3 + aSeed.y) + aSeed.z * 9.0, n = floor(t); vAge = fract(t); vS = aSeed.x;
        vec2 hop = fract(sin(vec2(n * 12.9898 + aSeed.x * 78.2, n * 39.346 + aSeed.z * 11.1)) * 43758.5453);
        vec2 xz = uCamPos.xz + mod((aSeed.xz + hop) * ${SPLASH.toFixed(1)} - uCamPos.xz, vec2(${SPLASH.toFixed(1)})) - ${(SPLASH / 2).toFixed(1)};
        vec3 w = vec3(xz.x, 0.0, xz.y);
        float ground = terrainHeight(xz);
        w.y = landing(w);
        float d = distance(w, uCamPos);
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; vQ = vec2(0.0); vL = vec3(0.0);
        // (on the sea the water itself draws the rings)
        if (aSeed.w < uAmount.x * (1.0 - 0.72 * leaves(xz)) && (ground > 0.05 || w.y > 0.2) && d > max(0.5, uAmount.z)) {
          vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), uCamPos - w));
          float size = 0.055 + 0.05 * aSeed.y;
          vec3 p = w + side * position.x * size * 1.5 + vec3(0.0, position.y * size, 0.0);
          p += normalize(uCamPos - w) * 0.05;
          ${light}
          vL = rainLight; vQ = vec2(position.x * 2.0, position.y);
          vA = (1.0 - smoothstep(9.0, 12.5, d)) * 0.6;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }
      }`, /* glsl */ `
      varying vec2 vQ; varying float vA; varying vec3 vL; varying float vAge; varying float vS;
      void main() {
        // a crown of a few drops thrown up and falling back
        float a = 0.0;
        for (int i = 0; i < 5; i++) {
          float k = float(i) - 2.0, up = 0.55 + 0.4 * fract(sin(float(i) * 7.3 + vS * 31.0) * 91.7);
          vec2 c = vec2(k * 0.42 * (0.25 + vAge), 4.0 * vAge * (1.0 - vAge) * up);
          a += smoothstep(0.17, 0.02, length((vQ - c) * vec2(0.75, 1.0)));
        }
        a += smoothstep(0.1, 0.0, abs(vQ.y - 0.03)) * smoothstep(0.35 + 0.6 * vAge, 0.1, abs(vQ.x)) * (1.0 - vAge) * 0.7;
        gl_FragColor = vec4(vL * 1.2, min(a, 1.0) * vA * (1.0 - vAge * vAge));
      }`);
    this.setDetail(1);
    this.group.matrixAutoUpdate = false;
  }

  /** Fewer drops on the lower levels of quality (they are ordered so that any share of them is spread evenly). */
  setDetail(f: number): void { for (const m of this.meshes) m.geo.instanceCount = Math.round(m.full * Math.min(1, 0.3 + 0.7 * f)); }

  /** `dry`: radius around the camera without rain (the cab of a car); `shut` 0..1: how far inside the mountain. */
  update(dt: number, w: Weather, camera: THREE.Vector3, dry: number, shut: number): void {
    const under = G.uUnderwater.value > 0.5 || shut > 0.95, rain = w.air.rain;
    const drip = Math.min(1, w.wet * 1.4) * (rain > 0.3 ? 1 : 0.75);
    this.amount.value.set(under ? 0 : Math.min(1, rain * 1.05), under ? 0 : drip, dry);
    const on = !under && (rain > 0.01 || w.wet > 0.1);
    this.meshes[0].mesh.visible = on;
    this.meshes[1].mesh.visible = this.meshes[2].mesh.visible = !under && rain > 0.01;
    if (!on) { this.was.copy(camera); return; }
    // the wind slants it; the storm more so
    const lean = 0.7 + 2.6 * w.air.storm + 0.8 * rain, speed = 9.5 + 4.5 * rain, gust = 1 + 0.25 * Math.sin(G.uTime.value * 0.9);
    this.drift.set(G.uWind.value.x * lean * gust, -speed, G.uWind.value.z * lean * gust);
    const f = this.fall.value.addScaledVector(this.drift, dt), g = this.fallFar.value.addScaledVector(this.drift, dt * 1.15);
    f.set(f.x % NEAR[0], f.y % NEAR[1], f.z % NEAR[2]); g.set(g.x % FAR[0], g.y % FAR[1], g.z % FAR[2]);
    // driving, it comes from ahead
    const step = _v.copy(camera).sub(this.was); this.was.copy(camera);
    if (dt > 0 && step.length() < 3) this.drift.addScaledVector(step, -0.75 / dt);
    this.way.value.lerp(this.drift.normalize(), 1 - Math.exp(-dt * 10)).normalize();
  }
}
const _v = new THREE.Vector3();
