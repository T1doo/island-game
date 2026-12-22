import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { G } from './globals';

/**
 * One pixel can come out of a material as "not a number" or brighter than the frame buffer can hold (a mirror-like
 * glint of a light a few centimetres away, a division by zero). Bloom then smears that single pixel over a third of
 * the screen, and the colour grade turns it black: a large black rectangle that flashes for a frame.
 * Everything that reads the scene image passes it through this first.
 */
// (written as comparisons: a value that is not a number fails every comparison, and some phone drivers have no working isnan)
const SANE = /* glsl */ `vec3 sane(vec3 c) { return vec3(c.r > 0.0 ? min(c.r, 24.0) : 0.0, c.g > 0.0 ? min(c.g, 24.0) : 0.0, c.b > 0.0 ? min(c.b, 24.0) : 0.0); }`;

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: G.uTime, uUnderwater: G.uUnderwater,
    uSaturation: { value: 1.12 }, uContrast: { value: 1.04 }, uVignette: { value: 0.32 }, uWarmth: { value: 0.015 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uUnderwater;
    uniform float uSaturation; uniform float uContrast; uniform float uVignette; uniform float uWarmth;
    varying vec2 vUv;
    ${SANE}
    void main() {
      vec2 uv = vUv;
      if (uUnderwater > 0.5) {
        uv += vec2(sin(uv.y * 26.0 + uTime * 2.2), cos(uv.x * 22.0 + uTime * 1.9)) * 0.0028;
      }
      vec3 c = sane(texture2D(tDiffuse, uv).rgb);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSaturation);
      c = (c - 0.18) * uContrast + 0.18;
      c *= vec3(1.0 + uWarmth, 1.0, 1.0 - uWarmth);
      if (uUnderwater > 0.5) {
        c = mix(c, c * vec3(0.35, 0.8, 0.95) + vec3(0.0, 0.03, 0.05), 0.75);
      }
      vec2 q = vUv - 0.5;
      c *= 1.0 - uVignette * smoothstep(0.25, 0.95, dot(q, q) * 2.2);
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }`,
};

export class Post {
  readonly composer: EffectComposer;
  readonly bloom: UnrealBloomPass;

  /** `samples` is the multisampling of the scene pass: 4 on computers, fewer on phones. */
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, samples = 4) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.22, 0.7, 0.92);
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
    this.composer.addPass(this.bloom);
    this.composer.addPass(new ShaderPass(GradeShader));
    this.composer.addPass(new OutputPass());
  }

  setSize(w: number, h: number, pixelRatio: number): void {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(w, h);
  }

  render(dt: number): void { this.composer.render(dt); }
}
