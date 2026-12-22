import * as THREE from 'three';

/** One spark. Everything it will ever do is known when it is made: the graphics card works out where it is. */
export interface Spark {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  color: THREE.Color;
  /** the colour it turns into half-way */
  to?: THREE.Color;
  bright: number; size: number;
  /** seconds it lives; `wait`: seconds until it lights up */
  span: number; wait?: number;
  /** how quickly the air stops it, and how fast it falls */
  drag: number; fall: number;
  /** 0: burns steadily, 1: glitters */
  twinkle?: number;
  /** a tail: this many more sparks follow on the same path, spread over `tail` seconds */
  trail?: number; tail?: number;
}

const STRIDE = 20;

/**
 * All the sparks of fireworks, fountains and sparklers: one cloud of points with a fixed number of places, always in the
 * scene, so that nothing is built or compiled when a fuse is lit. A second drawing of the same points is their
 * reflection on the sea.
 */
export class Sparks {
  readonly group = new THREE.Group();
  /** seconds since the first spark of the present show; starts again whenever the sky is dark */
  private now = 0;
  private until = 0;
  private head = 0;
  private high = 0;
  private data: Float32Array;
  private buffer: THREE.InterleavedBuffer;
  private geometry = new THREE.BufferGeometry();
  private uniforms = { uScale: { value: 600 }, uNow: { value: 0 } };
  private mirror: THREE.Points;

  constructor(private max: number) {
    this.data = new Float32Array(max * STRIDE);
    const b = this.buffer = new THREE.InterleavedBuffer(this.data, STRIDE);
    b.setUsage(THREE.DynamicDrawUsage);
    const g = this.geometry, at = (name: string, size: number, from: number) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(b, size, from));
    at('position', 3, 0); at('aVel', 3, 3); at('aFrom', 3, 6); at('aTo', 3, 9); at('aLife', 4, 12); at('aLook', 4, 16);
    g.setDrawRange(0, 0);
    const make = (mirrored: boolean): THREE.Points => {
      const mat = new THREE.ShaderMaterial({
        uniforms: this.uniforms, defines: mirrored ? { MIRRORED: 1 } : {},
        vertexShader: /* glsl */ `
          attribute vec3 aVel, aFrom, aTo; attribute vec4 aLife, aLook;
          uniform float uScale, uNow; varying vec3 vColor;
          float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
          void main() {
            float age = uNow - aLife.x - aLook.z, t = age / aLife.y, k = aLife.z, g = aLife.w;
            if (age < 0.0 || t >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vColor = vec3(0.0); return; }
            // thrown out, slowed by the air, falling ever more steadily
            float e = (1.0 - exp(-k * age)) / k;
            vec3 p = position + (aVel + vec3(0.0, g / k, 0.0)) * e - vec3(0.0, g / k * age, 0.0);
            float f = min(1.0, (1.0 - t) * 2.2); f *= f;
            if (aLook.y > 0.0 && t > 0.3) f *= mix(1.0, hash(aLook.w + floor(uNow * 22.0)) < 0.45 ? 0.1 : 1.7, aLook.y);
            vColor = mix(aFrom, aTo, smoothstep(0.32, 0.5, t)) * f + dot(aFrom, vec3(0.33)) * exp(-age * 9.0) * 0.6 * f;
            float grow = 1.0;
            #ifdef MIRRORED
              // where the ray from the eye to the picture of the spark under the sea goes through the surface
              float h = cameraPosition.y - 0.14;
              if (h <= 0.05 || p.y <= 0.14) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vColor = vec3(0.0); return; }
              vec3 q = vec3(p.x, 0.28 - p.y, p.z), ray = q - cameraPosition;
              vec3 s = cameraPosition + ray * (h / (h + p.y - 0.14));
              // the swell pulls it to and fro towards the eye
              vec2 dir = normalize(ray.xz + 1e-4);
              float w = sin(dot(s.xz, vec2(0.9, 1.7)) + uNow * 2.1) + 0.6 * sin(dot(s.xz, vec2(-2.3, 1.1)) - uNow * 3.0);
              float off = length(s.xz - cameraPosition.xz);
              s.xz += dir * w * (0.35 + off * 0.03);
              float up = clamp(-normalize(ray).y, 0.0, 1.0);
              vColor *= 0.12 + 0.5 * pow(1.0 - up, 3.0);
              float whole = length(q - cameraPosition);
              vec4 mv = viewMatrix * vec4(s, 1.0);
              grow = 2.6 * -mv.z / max(1.0, whole);
            #else
              vec4 mv = viewMatrix * vec4(p, 1.0);
            #endif
            gl_Position = projectionMatrix * mv;
            // stars are drawn far larger than they are, to be seen from afar: close by they shrink to sparks
            if (aLook.x > 0.15) grow *= mix(0.22, 1.0, smoothstep(3.0, 48.0, -mv.z));
            float px = aLook.x * grow * uScale / max(0.5, -mv.z);
            // what would be smaller than a pixel is drawn as a fainter pixel: it does not flicker
            float drawn = clamp(px, 1.6, 190.0);
            vColor *= min(1.0, px / drawn);
            gl_PointSize = drawn;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vColor;
          void main() {
            vec2 c = (gl_PointCoord - 0.5) * 2.0;
            #ifdef MIRRORED
              c.x *= 2.4;
            #endif
            float a = clamp(1.0 - length(c), 0.0, 1.0);
            gl_FragColor = vec4(vColor * a * a, 1.0);
          }`,
        blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false,
      });
      const p = new THREE.Points(g, mat);
      p.frustumCulled = false; p.renderOrder = mirrored ? 19 : 20;
      this.group.add(p);
      return p;
    };
    this.mirror = make(true);
    make(false);
  }

  /** Is anything alight? */
  get live(): boolean { return this.until > this.now; }

  add(s: Spark): void {
    const n = 1 + (s.trail ?? 0), d = this.data, to = s.to ?? s.color;
    const first = this.head;
    for (let i = 0; i < n; i++) {
      const o = this.head * STRIDE, lag = n > 1 ? (i / (n - 1)) * (s.tail ?? 0.3) : 0, rest = n > 1 ? 1 - i / n : 1, b = s.bright * (i ? 0.45 * rest * rest : 1);
      d[o] = s.x; d[o + 1] = s.y; d[o + 2] = s.z; d[o + 3] = s.vx; d[o + 4] = s.vy; d[o + 5] = s.vz;
      d[o + 6] = s.color.r * b; d[o + 7] = s.color.g * b; d[o + 8] = s.color.b * b; d[o + 9] = to.r * b; d[o + 10] = to.g * b; d[o + 11] = to.b * b;
      d[o + 12] = this.now + (s.wait ?? 0); d[o + 13] = s.span; d[o + 14] = Math.max(0.05, s.drag); d[o + 15] = s.fall;
      d[o + 16] = s.size * (i ? 0.45 + 0.4 * rest : 1); d[o + 17] = s.twinkle ?? 0; d[o + 18] = lag; d[o + 19] = Math.random() * 97;
      this.until = Math.max(this.until, this.now + (s.wait ?? 0) + s.span + lag);
      if (++this.head >= this.max) { this.head = 0; this.high = this.max; }
    }
    this.high = Math.max(this.high, this.head);
    this.fresh += n;
    if (this.freshFrom < 0) this.freshFrom = first;
  }
  /** where the sparks begin that have not been handed to the graphics card, and how many they are */
  private freshFrom = -1; private fresh = 0;

  /** `eye`: height of the camera; no reflection is drawn from under water. */
  update(dt: number, viewHeight: number, fov: number, eye: number): void {
    if (!this.live) {
      if (this.high) { this.high = this.head = 0; this.now = this.until = 0; this.geometry.setDrawRange(0, 0); }
      return;
    }
    this.now += dt;
    this.uniforms.uNow.value = this.now;
    this.uniforms.uScale.value = viewHeight / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
    this.mirror.visible = eye > 0.3;
    if (this.freshFrom >= 0) {
      const from = this.freshFrom, n = Math.min(this.fresh, this.max), over = Math.max(0, from + n - this.max);
      this.buffer.addUpdateRange(from * STRIDE, (n - over) * STRIDE);
      if (over) this.buffer.addUpdateRange(0, over * STRIDE);
      this.buffer.needsUpdate = true;
      this.freshFrom = -1; this.fresh = 0;
    }
    this.geometry.setDrawRange(0, this.high);
  }
}
