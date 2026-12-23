import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { G } from './globals';
import { FilterPass, LensPass } from './Lens';

/**
 * One pixel can come out of a material as "not a number" or brighter than the frame buffer can hold (a mirror-like
 * glint of a light a few centimetres away, a division by zero). Bloom then smears that single pixel over a third of
 * the screen, and the colour grade turns it black: a large black rectangle that flashes for a frame.
 * Everything that reads the scene image passes it through this first.
 */
// (written as comparisons: a value that is not a number fails every comparison, and some phone drivers have no working isnan)
const SANE = /* glsl */ `vec3 sane(vec3 c) { return vec3(c.r > 0.0 ? min(c.r, 24.0) : 0.0, c.g > 0.0 ? min(c.g, 24.0) : 0.0, c.b > 0.0 ? min(c.b, 24.0) : 0.0); }`;

const AX_X = new THREE.Vector3(1, 0, 0), AX_Z = new THREE.Vector3(0, 0, 1), SUN_U = new THREE.Vector3(), SUN_V = new THREE.Vector3(), VIEW = new THREE.Matrix4();

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: G.uTime, uWet: G.uWet, uCamDepth: G.uCamDepth, uLook: { value: new THREE.Vector3(0, 0, 1) },
    uSunU: { value: new THREE.Vector3(1, 0, 0) }, uSunV: { value: new THREE.Vector3(0, 0, 1) }, uSunView: { value: new THREE.Vector3(0, 1, 0) }, uProj: { value: new THREE.Vector2(1, 1) }, uDay: G.uDay, uSky: G.uSky,
    uHole: { value: new THREE.Vector4(2, 2, -1, -1) },
    uSaturation: { value: 1.12 }, uContrast: { value: 1.04 }, uVignette: { value: 0.32 }, uWarmth: { value: 0.015 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uWet; uniform float uCamDepth; uniform vec3 uLook;
    uniform vec3 uSunU; uniform vec3 uSunV; uniform vec3 uSunView; uniform vec2 uProj; uniform float uDay; uniform vec4 uSky;
    uniform vec4 uHole;
    uniform float uSaturation; uniform float uContrast; uniform float uVignette; uniform float uWarmth;
    varying vec2 vUv;
    ${SANE}
    void main() {
      vec2 uv = vUv;
      if (uWet > 0.5) {
        uv += vec2(sin(uv.y * 26.0 + uTime * 2.2), cos(uv.x * 22.0 + uTime * 1.9)) * 0.0016;
      }
      vec4 seen = texture2D(tDiffuse, uv);
      vec3 c = sane(seen.rgb);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSaturation * (1.0 - 0.24 * uSky.y));      // (a grey day has less colour)
      c = (c - 0.18) * uContrast + 0.18;
      c *= vec3(1.0 + uWarmth, 1.0, 1.0 - uWarmth);
      if (uWet > 0.5) {
        // Under the sea: the deeper the camera, the less light is left, red going first (the same numbers as
        // seaLight in render/globals.ts). Looking down it is darker, looking up towards the surface brighter.
        vec3 left = exp(-uCamDepth * vec3(0.052, 0.016, 0.0085));
        float upward = clamp(uLook.x + (vUv.y - 0.5) * uLook.y, -1.0, 1.0);
        c *= left * vec3(0.74, 0.93, 1.0) * (1.0 + 0.3 * upward);
        c += vec3(0.0, 0.012, 0.02) * left;
        // Shafts of sunlight. Each is a sheet of light that holds the sun's direction, so on the screen they fan out
        // from where the sun is; the angle around that direction says which sheet a pixel looks along.
        vec3 ray = normalize(vec3((vUv - 0.5) * uProj, -1.0));
        float su = dot(ray, uSunU), sv = dot(ray, uSunV), ang = atan(sv, su);
        float sh = (0.5 + 0.5 * sin(ang * 23.0 + uTime * 0.31 + 2.0 * sin(ang * 7.0 - uTime * 0.17)))
          * (0.55 + 0.45 * sin(ang * 61.0 + uTime * 0.53 + 1.7 * sin(ang * 13.0 + uTime * 0.21)));
        float lit = smoothstep(0.05, 0.5, length(vec2(su, sv))) * uDay * exp(-uCamDepth * 0.05)
          * clamp(0.3 + 0.8 * upward + 0.45 * dot(ray, uSunView), 0.0, 1.3);
        c += vec3(0.5, 0.93, 1.0) * sh * sh * lit * 0.14;
      }
      vec2 q = vUv - 0.5;
      c *= 1.0 - uVignette * smoothstep(0.25, 0.95, dot(q, q) * 2.2);
      // Solid everywhere, except where a television with a live picture lets the page behind the canvas through (Tv.ts).
      // Only inside that set's rectangle: elsewhere the alpha of the scene image is whatever the materials left there.
      float solid = 1.0;
      if (vUv.x > uHole.x && vUv.y > uHole.y && vUv.x < uHole.z && vUv.y < uHole.w) solid = seen.a > 0.0 ? min(seen.a, 1.0) : 0.0;
      gl_FragColor = vec4(max(c, 0.0), solid);
    }`,
};

const BLOOM = 0.22;

export class Post {
  readonly composer: EffectComposer;
  readonly bloom: UnrealBloomPass;
  /** The player's camera: a lens with a plane of focus (in place of the scene pass) and colour filters. Off outside it. */
  readonly lens: LensPass;
  readonly filter = new FilterPass();
  private plain: RenderPass;
  /** Part of the picture (x0, y0, x1, y1 from the lower left, 0..1) where the scene's alpha counts: see `Tv.place`. Empty when x1 < x0. */
  readonly hole: THREE.Vector4 = GradeShader.uniforms.uHole.value;

  /** `samples` is the multisampling of the scene pass: 4 on computers, fewer on phones. */
  constructor(renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, samples = 4) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples });
    G.uCover.value = Math.max(1, Math.min(samples, renderer.capabilities.maxSamples));
    this.composer = new EffectComposer(renderer, target);
    this.plain = new RenderPass(scene, camera);
    this.lens = new LensPass(scene, camera, samples);
    this.composer.addPass(this.plain);
    this.composer.addPass(this.lens);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), BLOOM, 0.7, 0.92);
    {
      // the bloom starts from a copy of the bright parts of the image: keep broken pixels out of it
      const m = this.bloom.materialHighPassFilter;
      const before = m.fragmentShader;
      m.fragmentShader = before
        .replace('void main() {', `${SANE}\n\t\tvoid main() {`)
        .replace('vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = texture2D( tDiffuse, vUv ); texel.rgb = sane( texel.rgb );');
      if (m.fragmentShader === before || !m.fragmentShader.includes('sane( texel.rgb )')) console.warn('[post] bloom high-pass shader changed; broken pixels are not filtered');
      m.needsUpdate = true;
    }
    {
      // adds light, as before, but leaves the alpha of the scene image alone
      const b = this.bloom.blendMaterial;
      b.blending = THREE.CustomBlending; b.blendSrc = b.blendDst = THREE.OneFactor;
      b.blendSrcAlpha = THREE.ZeroFactor; b.blendDstAlpha = THREE.OneFactor;
    }
    this.composer.addPass(this.bloom);
    // as a material, so that the shared uniforms stay shared (a plain shader object would be copied, and the copies never change)
    this.composer.addPass(new ShaderPass(new THREE.ShaderMaterial({ name: 'grade', uniforms: GradeShader.uniforms, vertexShader: GradeShader.vertexShader, fragmentShader: GradeShader.fragmentShader })));
    this.composer.addPass(new OutputPass());
    this.composer.addPass(this.filter);
  }

  /** Switch the camera's lens and filter on or off. */
  shoot(lens: boolean, filter: boolean): void {
    this.lens.enabled = lens; this.plain.enabled = !lens;
    this.filter.enabled = filter;
    this.bloom.strength = filter ? this.filter.glow : BLOOM;
  }

  /** Compile what only the camera uses, behind the splash: an empty scene goes through both passes once. */
  warm(): void {
    const was = this.scene.visible;
    this.scene.visible = false;
    this.shoot(true, true);
    try { this.composer.render(0); } finally { this.shoot(false, false); this.lens.release(); this.scene.visible = was; }
  }

  setSize(w: number, h: number, pixelRatio: number): void {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(w, h);
  }

  render(dt: number): void {
    // which way the camera looks, for the light falling off downwards under water
    const cam = this.camera, e = cam.matrixWorld.elements;
    GradeShader.uniforms.uLook.value.set(-e[9], 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov ?? 55) / 2) * e[5], 0);
    if (G.uWet.value > 0.5) {
      // the sun's direction as the camera sees it, with two fixed directions across it (for the light shafts)
      const sun = G.uSunDir.value, u = GradeShader.uniforms, ax = Math.abs(sun.x) < Math.abs(sun.z) ? AX_X : AX_Z;
      cam.updateMatrixWorld(); VIEW.copy(cam.matrixWorld).invert();
      SUN_U.crossVectors(sun, ax).normalize(); SUN_V.crossVectors(sun, SUN_U);
      u.uSunU.value.copy(SUN_U).transformDirection(VIEW); u.uSunV.value.copy(SUN_V).transformDirection(VIEW); u.uSunView.value.copy(sun).transformDirection(VIEW);
      const t = Math.tan(THREE.MathUtils.degToRad(cam.fov ?? 55) / 2);
      u.uProj.value.set(2 * t * cam.aspect, 2 * t);
    }
    this.composer.render(dt);
  }
}
