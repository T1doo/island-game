import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { G } from './globals';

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
    void main() {
      vec2 uv = vUv;
      if (uUnderwater > 0.5) {
        uv += vec2(sin(uv.y * 26.0 + uTime * 2.2), cos(uv.x * 22.0 + uTime * 1.9)) * 0.0028;
      }
      vec3 c = texture2D(tDiffuse, uv).rgb;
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
    // One pixel that is not a number (a shader fed pow() or a division something it cannot take) would be smeared by
    // the bloom's blur into a black block across the screen for that frame. Whatever the cause, it stops here.
    const pick = this.bloom.materialHighPassFilter;
    pick.fragmentShader = pick.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );', `vec4 texel = texture2D( tDiffuse, vUv );
      if ( ! ( texel.r >= 0.0 && texel.g >= 0.0 && texel.b >= 0.0 ) ) texel = vec4( 0.0 );
      texel.rgb = clamp( texel.rgb, 0.0, 24.0 );`);
    pick.needsUpdate = true;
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
