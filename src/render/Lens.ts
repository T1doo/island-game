import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';

/**
 * What the player's camera adds to the picture: a lens that is sharp at one distance only, and colour filters.
 * Both passes are off outside the camera and then cost nothing.
 */

/** Blur radius at full opening, as a share of the height of the view. */
const WIDEST = 0.021;

/**
 * Takes the place of the ordinary scene pass while the lens is open: the scene is drawn with its depth kept, then every
 * point is spread over a disc that grows with its distance from the plane in focus.
 */
export class LensPass extends Pass {
  /** 0 = everything sharp … 1 = wide open. */
  opening = 0;
  /** Metres to the plane that is sharp. */
  focus = 5;
  /** A long lens blurs more than a wide one. */
  reach = 1;
  /** How many points each disc is made of. */
  samples = 80;
  /** Height of the whole view divided by the height of the part being drawn (the photo is a part of the view). */
  part = 1;
  private target: THREE.WebGLRenderTarget | null = null;
  private quad: FullScreenQuad;
  private u = {
    tColor: { value: null as THREE.Texture | null }, tDepth: { value: null as THREE.Texture | null }, uPixel: { value: new THREE.Vector2() },
    uNear: { value: 0.1 }, uFar: { value: 1000 }, uFocus: { value: 5 }, uGain: { value: 0 }, uMost: { value: 10 }, uStep: { value: 1 },
  };

  constructor(private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, private msaa: number) {
    super();
    this.needsSwap = false;            // it leaves the picture where the scene pass would have left it
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      name: 'lens', uniforms: this.u, depthTest: false, depthWrite: false,
      vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      // after Dennis Gustafsson's single pass depth of field: walk outwards in a golden spiral, let each point count where its own disc reaches
      fragmentShader: /* glsl */ `
        uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 uPixel;
        uniform float uNear, uFar, uFocus, uGain, uMost, uStep;
        varying vec2 vUv;
        vec3 sane(vec3 c) { return vec3(c.r > 0.0 ? min(c.r, 24.0) : 0.0, c.g > 0.0 ? min(c.g, 24.0) : 0.0, c.b > 0.0 ? min(c.b, 24.0) : 0.0); }
        float dist(vec2 uv) { float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
        float disc(float z) { return clamp(abs(1.0 / uFocus - 1.0 / z) * uGain - 0.04, 0.0, 1.0) * uMost; }
        void main() {
          float here = dist(vUv), size = disc(here), total = 1.0, r = uStep, a = 0.0;
          vec3 sum = sane(texture2D(tColor, vUv).rgb);
          for (int i = 0; i < 400; i++) {
            if (r >= uMost) break;
            vec2 uv = vUv + vec2(cos(a), sin(a)) * uPixel * r;
            vec3 c = sane(texture2D(tColor, uv).rgb);
            float z = dist(uv), s = disc(z);
            if (z > here) s = min(s, size * 2.0);          // what lies behind never spills over a sharp edge
            sum += mix(sum / total, c, smoothstep(r - 0.5, r + 0.5, s));
            total += 1.0; a += 2.39996323; r += uStep / r;
          }
          gl_FragColor = vec4(sum / total, 1.0);
        }`,
    }));
    this.enabled = false;
  }

  render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget): void {
    const w = read.width, h = read.height, u = this.u, cam = this.camera;
    if (!this.target) this.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.msaa, depthTexture: new THREE.DepthTexture(w, h) });
    else if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, cam);
    const most = Math.max(1, WIDEST * this.opening * h * this.part);
    u.tColor.value = this.target.texture; u.tDepth.value = this.target.depthTexture;
    u.uPixel.value.set(1 / w, 1 / h); u.uNear.value = cam.near; u.uFar.value = cam.far;
    u.uFocus.value = Math.max(0.2, this.focus); u.uGain.value = 3.2 * this.reach * Math.max(1, (this.focus / 2) ** 0.72);      // kinder than a real lens to somebody a few steps away
    u.uMost.value = most;
    u.uStep.value = Math.max(0.5, (most * most) / (2 * this.samples));
    renderer.setRenderTarget(read);
    this.quad.render(renderer);
    renderer.autoClear = auto;
  }

  /** Give the memory back (the camera has been put away). */
  release(): void { this.target?.depthTexture?.dispose(); this.target?.dispose(); this.target = null; }
}

type RGB = [number, number, number];
/** A colour filter: a few strokes on the finished picture. Every number is a uniform, so all of them share one shader. */
export interface Filter {
  id: string; name: string;
  gain?: RGB; lift?: RGB; gamma?: number; sat?: number; con?: number;
  /** added to the dark and to the bright parts */
  shade?: RGB; light?: RGB;
  grain?: number; vignette?: number;
  /** how much the bright parts glow (the bloom of the whole picture; 0.22 is the game's own) */
  glow?: number;
}

export const FILTERS: Filter[] = [
  { id: 'none', name: '原片' },
  { id: 'sea', name: '晴海', gain: [0.97, 1.02, 1.06], sat: 1.14, con: 1.06, shade: [-0.012, 0.006, 0.03], light: [0.0, 0.006, 0.01], gamma: 1.03 },
  { id: 'sun', name: '暖阳', gain: [1.07, 1.01, 0.9], sat: 1.06, con: 1.02, shade: [0.03, 0.008, -0.006], light: [0.02, 0.008, -0.02], gamma: 1.05, glow: 0.3 },
  { id: 'film', name: '胶片', gain: [1.0, 0.99, 0.93], lift: [0.045, 0.055, 0.05], sat: 0.88, con: 0.98, shade: [-0.012, 0.012, 0.02], light: [0.022, 0.008, -0.022], grain: 0.055, vignette: 0.2 },
  { id: 'peach', name: '蜜桃', gain: [1.05, 0.99, 0.99], lift: [0.05, 0.03, 0.045], sat: 0.98, con: 0.95, gamma: 1.1, light: [0.025, 0.0, 0.008], glow: 0.42 },
  { id: 'jungle', name: '雨林', gain: [0.95, 1.02, 0.94], sat: 0.94, con: 1.1, shade: [-0.018, 0.012, 0.01], light: [0.02, 0.014, -0.02], gamma: 0.96, vignette: 0.22 },
  { id: 'old', name: '旧时光', gain: [1.05, 0.98, 0.82], lift: [0.08, 0.06, 0.035], sat: 0.5, con: 0.92, shade: [0.02, 0.006, -0.012], grain: 0.075, vignette: 0.42 },
  { id: 'mono', name: '黑白', sat: 0, con: 1.16, gamma: 1.03, lift: [0.012, 0.012, 0.014], grain: 0.06, vignette: 0.24 },
  { id: 'dream', name: '梦境', gain: [1.0, 0.97, 1.07], lift: [0.05, 0.04, 0.075], sat: 1.05, con: 0.9, gamma: 1.12, shade: [0.012, -0.008, 0.045], light: [0.012, 0.004, 0.0], glow: 0.62 },
];
export const filterOf = (id: string): Filter => FILTERS.find((f) => f.id === id) ?? FILTERS[0];

const NONE: RGB = [0, 0, 0], ONE: RGB = [1, 1, 1];

export class FilterPass extends Pass {
  strength = 1;
  private quad: FullScreenQuad;
  private u = {
    tDiffuse: { value: null as THREE.Texture | null }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uLift: { value: new THREE.Vector3() }, uShade: { value: new THREE.Vector3() }, uLight: { value: new THREE.Vector3() },
    uGamma: { value: 1 }, uSat: { value: 1 }, uCon: { value: 1 }, uGrain: { value: 0 }, uVig: { value: 0 }, uAmount: { value: 1 }, uSeed: { value: 0 }, uSize: { value: new THREE.Vector2(1, 1) },
  };
  private chosen = FILTERS[0];

  constructor() {
    super();
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      name: 'filter', uniforms: this.u, depthTest: false, depthWrite: false,
      vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      // keep in step with `tone` below, which does the same on the small samples in the filter tray
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse; uniform vec3 uGain, uLift, uShade, uLight; uniform vec2 uSize;
        uniform float uGamma, uSat, uCon, uGrain, uVig, uAmount, uSeed;
        varying vec2 vUv;
        const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
        float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        void main() {
          vec3 from = clamp(texture2D(tDiffuse, vUv).rgb, 0.0, 1.0);
          vec3 c = pow(from, vec3(1.0 / uGamma)) * uGain;
          c = mix(vec3(dot(c, LUMA)), c, uSat);
          c = (c - 0.5) * uCon + 0.5;
          c = c * (1.0 - uLift) + uLift;
          float l = dot(c, LUMA);
          c += uShade * (1.0 - smoothstep(0.0, 0.62, l)) + uLight * smoothstep(0.38, 1.0, l);
          vec2 q = vUv - 0.5;
          c *= 1.0 - uVig * smoothstep(0.12, 0.62, dot(q, q));
          // the grain is as coarse in a small picture as in a large one
          vec2 cell = floor(vUv * uSize / max(1.0, uSize.y / 900.0));
          c += (hash(cell + uSeed) + hash(cell + uSeed + 17.0) - 1.0) * uGrain * (1.0 - 0.55 * l);
          gl_FragColor = vec4(clamp(mix(from, c, uAmount), 0.0, 1.0), 1.0);
        }`,
    }));
    this.enabled = false;
  }

  set(f: Filter): void {
    const u = this.u;
    this.chosen = f;
    u.uGain.value.fromArray(f.gain ?? ONE); u.uLift.value.fromArray(f.lift ?? NONE); u.uShade.value.fromArray(f.shade ?? NONE); u.uLight.value.fromArray(f.light ?? NONE);
    u.uGamma.value = f.gamma ?? 1; u.uSat.value = f.sat ?? 1; u.uCon.value = f.con ?? 1; u.uGrain.value = f.grain ?? 0; u.uVig.value = f.vignette ?? 0;
  }
  get glow(): number { const own = 0.22; return own + ((this.chosen.glow ?? own) - own) * this.strength; }

  render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget): void {
    const u = this.u;
    u.tDiffuse.value = read.texture; u.uAmount.value = this.strength; u.uSize.value.set(read.width, read.height); u.uSeed.value = (u.uSeed.value + 7.31) % 211;
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.quad.render(renderer);
  }
}

/** The filter on plain pixels (without grain), for the samples shown in the tray. */
export function tone(px: Uint8ClampedArray, f: Filter): void {
  const g = f.gain ?? ONE, up = f.lift ?? NONE, sh = f.shade ?? NONE, li = f.light ?? NONE, inv = 1 / (f.gamma ?? 1), sat = f.sat ?? 1, con = f.con ?? 1, c = [0, 0, 0];
  const luma = () => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < px.length; i += 4) {
    for (let k = 0; k < 3; k++) c[k] = (px[i + k] / 255) ** inv * g[k];
    let l = luma();
    for (let k = 0; k < 3; k++) c[k] = ((l + (c[k] - l) * sat) - 0.5) * con + 0.5;
    for (let k = 0; k < 3; k++) c[k] = c[k] * (1 - up[k]) + up[k];
    l = luma();
    for (let k = 0; k < 3; k++) px[i + k] = 255 * (c[k] + sh[k] * (1 - step(0, 0.62, l)) + li[k] * step(0.38, 1, l));
  }
}
