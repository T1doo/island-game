import * as THREE from 'three';
import { G, GLSL_COMMON, allUniforms } from '../render/globals';
import { MIST, MIST_COLOR, MIST_SUN } from '../render/mist';
import type { Air } from './Weather';

interface Key {
  s: number;           // sin(sun elevation)
  zenith: number; horizon: number; glow: number;
  sun: number; sunI: number;
  ambSky: number; ambGround: number; ambI: number;
  cloud: number; cloudShade: number; fog: number; fogD: number; stars: number;
}

// Palette keyed by sun height. Values are sRGB hex.
const KEYS: Key[] = [
  { s: -0.45, zenith: 0x1a3484, horizon: 0x3862aa, glow: 0x16224a, sun: 0xa9c4ff, sunI: 0.0, ambSky: 0x4668b8, ambGround: 0x1c2a48, ambI: 1.7, cloud: 0x3e5488, cloudShade: 0x1a2748, fog: 0x12254a, fogD: 0.0005, stars: 1 },
  { s: -0.16, zenith: 0x1d3a8a, horizon: 0x3c68b2, glow: 0x2a2c58, sun: 0xa9c4ff, sunI: 0.0, ambSky: 0x4a6cbc, ambGround: 0x1e2c4a, ambI: 1.75, cloud: 0x40568c, cloudShade: 0x1c2a4c, fog: 0x152a50, fogD: 0.0005, stars: 1 },
  { s: -0.06, zenith: 0x24336e, horizon: 0xdf8f72, glow: 0xff9a5a, sun: 0xff9a5a, sunI: 0.0, ambSky: 0x7272b0, ambGround: 0x3a3040, ambI: 1.35, cloud: 0xf0a08a, cloudShade: 0x4a4470, fog: 0x8a6a7a, fogD: 0.00048, stars: 0.4 },
  { s: 0.02, zenith: 0x2f55a0, horizon: 0xffb478, glow: 0xffa050, sun: 0xffa060, sunI: 1.4, ambSky: 0x9090c4, ambGround: 0x5a4a48, ambI: 1.55, cloud: 0xffc09a, cloudShade: 0x7a6490, fog: 0xe0aa8c, fogD: 0.00046, stars: 0.05 },
  { s: 0.12, zenith: 0x2f68c0, horizon: 0xf6c890, glow: 0xffb05c, sun: 0xffc07a, sunI: 2.3, ambSky: 0x9fb6dd, ambGround: 0x6a5a48, ambI: 1.8, cloud: 0xffe0bd, cloudShade: 0x8f86a8, fog: 0xe6c8a4, fogD: 0.00044, stars: 0 },
  { s: 0.32, zenith: 0x2274d8, horizon: 0xb9dcf2, glow: 0xfff0cf, sun: 0xfff0d8, sunI: 2.95, ambSky: 0xb5d4f5, ambGround: 0x8f9468, ambI: 2.05, cloud: 0xffffff, cloudShade: 0xa9b7cf, fog: 0xc2e0f2, fogD: 0.0004, stars: 0 },
  { s: 1.0, zenith: 0x1668d6, horizon: 0xa8d8f6, glow: 0xffffff, sun: 0xfffaf0, sunI: 3.0, ambSky: 0xb8d9ff, ambGround: 0x9aa070, ambI: 2.2, cloud: 0xffffff, cloudShade: 0xb0bfd6, fog: 0xb9e0f5, fogD: 0.00038, stars: 0 },
];

/** How much brighter the light of the sky falls on the land at dusk and dawn, on top of the palette. */
const TWILIGHT = 1.6;

/** Under cloud the sky loses its colours: these take over (linear, by full daylight) as far as it is gloomy. */
const GREY = { zenith: [0.19, 0.24, 0.31], horizon: [0.35, 0.41, 0.46], cloud: [0.5, 0.545, 0.6], shade: [0.13, 0.16, 0.205], fog: [0.33, 0.385, 0.43], amb: 0xb4c2d0, ground: 0x7c8478 } as const;
const cG = new THREE.Color();
const grey = (out: THREE.Color, c: readonly number[], light: number, share: number) => out.lerp(cG.setRGB(c[0] * light, c[1] * light, c[2] * light), share);

const cA = new THREE.Color(), cB = new THREE.Color();
function lerpHex(out: THREE.Color, a: number, b: number, t: number): THREE.Color {
  cA.setHex(a); cB.setHex(b);
  return out.copy(cA).lerp(cB, t);
}

export class Sky {
  /** hours 0..24 */
  time = 9.0;
  /** real seconds per in-game day */
  dayLength = 20 * 60;
  timeScale = 1;
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly dome: THREE.Mesh;
  readonly sunDir = new THREE.Vector3();
  private readonly fog: THREE.FogExp2;
  private readonly shadowRange = 85;

  constructor(private scene: THREE.Scene, noise: THREE.Texture) {
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    const sh = this.sun.shadow;
    sh.mapSize.set(4096, 4096);
    const r = this.shadowRange;
    sh.camera.left = -r; sh.camera.right = r; sh.camera.top = r; sh.camera.bottom = -r;
    sh.camera.near = 1; sh.camera.far = 600;
    sh.bias = -0.0004; sh.normalBias = 0.06;
    scene.add(this.sun, this.sun.target);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888866, 1);
    scene.add(this.hemi);

    this.fog = new THREE.FogExp2(0xb9e0f5, 0.0004);
    scene.fog = this.fog;

    const mat = new THREE.ShaderMaterial({
      uniforms: { ...allUniforms(), uCloudTex: { value: noise }, uCloudColor: G.uCloudColor, uCloudShade: G.uCloudShade, uStars: G.uStars },
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          vec4 p = modelViewMatrix * vec4(position, 0.0);
          gl_Position = (projectionMatrix * vec4(p.xyz, 1.0)).xyww;
        }`,
      fragmentShader: /* glsl */ `
        ${GLSL_COMMON}
        uniform sampler2D uCloudTex;
        uniform vec3 uCloudColor;
        uniform vec3 uCloudShade;
        uniform float uStars;
        varying vec3 vDir;

        float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }

        float cloudDensity(vec2 uv, float t) {
          float a = texture2D(uCloudTex, uv * 0.6 + vec2(t * 0.6, t * 0.25)).r;
          float b = texture2D(uCloudTex, uv * 1.7 + vec2(-t * 0.9, t * 0.5)).g;
          float c = texture2D(uCloudTex, uv * 4.3 + vec2(t * 1.6, -t)).b;
          return a * 0.62 + b * 0.27 + c * 0.11;
        }

        void main() {
          vec3 d = normalize(vDir);
          vec3 col = skyGradient(d);

          // stars
          if (uStars > 0.01 && d.y > -0.05) {
            vec3 q = d * 190.0;
            vec3 id = floor(q);
            float h = hash(id);
            vec3 f = fract(q) - 0.5;
            float star = smoothstep(0.22, 0.0, length(f)) * step(0.972, h);
            float tw = 0.65 + 0.35 * sin(uTime * (1.5 + h * 4.0) + h * 40.0);
            col += vec3(0.9, 0.95, 1.0) * star * tw * uStars * (0.5 + 2.5 * fract(h * 37.0)) * smoothstep(-0.05, 0.25, d.y);
            // faint milky band
            float band = exp(-pow(dot(d, normalize(vec3(0.35, 0.5, -0.8))) * 3.2, 2.0));
            col += vec3(0.12, 0.14, 0.22) * band * uStars * texture2D(uCloudTex, d.xz * 1.5 + d.y).g * 0.6;
          }

          // sun disc (behind clouds it is gone)
          float open = 1.0 - uSky.y;
          float sd = dot(d, uSunDisc);
          float disc = smoothstep(0.99935, 0.99965, sd);
          col += vec3(1.0, 0.93, 0.78) * disc * 14.0 * smoothstep(-0.06, 0.02, uSunDisc.y) * open * open * open;
          // moon
          float md = dot(d, uMoonDir);
          float moon = smoothstep(0.99955, 0.99975, md);
          vec3 mc = vec3(0.92, 0.95, 1.0) * (0.75 + 0.25 * texture2D(uCloudTex, d.xy * 9.0).g);
          float moonLit = 0.5 - 0.5 * cos(uSky.w * 6.28318);
          if (moon > 0.0) {      // a ball lit from the side: new, half, full and back
            vec3 mr = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonDir)), mu = cross(uMoonDir, mr);
            vec2 mp = vec2(dot(d, mr), dot(d, mu)) / 0.0262;
            float mz = sqrt(max(1.0 - dot(mp, mp), 0.0));
            mc *= 0.035 + 0.965 * smoothstep(-0.05, 0.16, -mp.x * sin(uSky.w * 6.28318) - mz * cos(uSky.w * 6.28318));
          }
          col = mix(col, mc * 1.5, moon * smoothstep(-0.02, 0.06, uMoonDir.y) * (0.25 + 0.75 * uStars) * open);
          col += vec3(0.35, 0.45, 0.7) * pow(max(md, 0.0), 220.0) * 0.5 * uStars * (0.15 + 0.85 * moonLit) * open;

          // clouds on a virtual plane
          if (d.y > 0.012) {
            vec2 uv = d.xz / (d.y + 0.16) * 0.11;
            float t = uTime * 0.0035;
            float dens = cloudDensity(uv, t);
            float cover = smoothstep(0.50 - 0.42 * uSky.x, 0.72 - 0.34 * uSky.x, dens);
            // light the side facing the sun: sample density slightly toward the sun
            vec2 toSun = normalize(uSunDisc.xz + 1e-4) * 0.012;
            float dens2 = cloudDensity(uv + toSun, t);
            float lit = clamp(0.55 + (dens - dens2) * 7.0, 0.0, 1.0);
            // a closed ceiling is lit from above: it is darkest where it is thickest, in long rolls
            lit = mix(lit, clamp(1.28 - 1.3 * texture2D(uCloudTex, uv * 0.21 + vec2(t * 0.5, 0.0)).r - 0.3 * (dens - 0.5) + (dens - dens2) * 1.3, 0.0, 1.0), uSky.y);
            vec3 cc = mix(uCloudShade, uCloudColor, lit);
            cc += vec3(0.62, 0.7, 1.0) * uFlash.w * (0.12 + pow(max(dot(d, uFlash.xyz), 0.0), 9.0) * (0.6 + 2.0 * dens2));
            float sunHalo = pow(max(sd, 0.0), 10.0);
            cc += uSkyGlow * sunHalo * 0.5 * (1.0 - cover * 0.5) * open;
            float fade = smoothstep(0.012, 0.16, d.y);
            col = mix(col, cc, cover * fade * 0.93);
          }
          // soften the horizon into the fog colour
          col = mix(col, uFogColor, max(smoothstep(0.06, -0.02, d.y) * 0.9, step(0.02, uFogDensity)));      // (under water there is only water)
          if (uMist.x > 0.0) col = misty(col, uCamPos, d * 5000.0);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -1000;
    scene.add(this.dome);
    this.update(0, new THREE.Vector3());
  }

  get clock(): string {
    const h = Math.floor(this.time), m = Math.floor((this.time - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  /** `air`: the weather, `moon`: its phase (0.5 = full), `flash`: lightning, `shut` 0..1: how far inside the mountain the camera is. */
  update(dt: number, focus: THREE.Vector3, air: Air | null = null, moon = 0.5, flash = 0, shut = 0): void {
    this.time = (this.time + (dt * this.timeScale * 24) / this.dayLength) % 24;
    // sun path: rises in the east (+x), culminates towards the south (+z)
    const a = ((this.time - 6) / 24) * Math.PI * 2;
    const tilt = 0.5;
    this.sunDir.set(Math.cos(a), Math.sin(a) * Math.cos(tilt), Math.sin(a) * Math.sin(tilt) + 0.12).normalize();
    const s = this.sunDir.y;
    G.uSunDisc.value.copy(this.sunDir);
    G.uMoonDir.value.set(-this.sunDir.x * 0.9 + 0.2, Math.max(-this.sunDir.y, -0.3) * 0.85 + 0.25, -this.sunDir.z * 0.9).normalize();

    let i = 0;
    while (i < KEYS.length - 2 && s > KEYS[i + 1].s) i++;
    const k0 = KEYS[i], k1 = KEYS[i + 1];
    const t = THREE.MathUtils.clamp((s - k0.s) / (k1.s - k0.s), 0, 1);
    lerpHex(G.uSkyZenith.value, k0.zenith, k1.zenith, t).convertSRGBToLinear();
    lerpHex(G.uSkyHorizon.value, k0.horizon, k1.horizon, t).convertSRGBToLinear();
    lerpHex(G.uSkyGlow.value, k0.glow, k1.glow, t).convertSRGBToLinear();
    lerpHex(G.uCloudColor.value, k0.cloud, k1.cloud, t).convertSRGBToLinear();
    lerpHex(G.uCloudShade.value, k0.cloudShade, k1.cloudShade, t).convertSRGBToLinear();
    lerpHex(G.uFogColor.value, k0.fog, k1.fog, t).convertSRGBToLinear();
    G.uStars.value = THREE.MathUtils.lerp(k0.stars, k1.stars, t);
    G.uFogDensity.value = THREE.MathUtils.lerp(k0.fogD, k1.fogD, t);
    G.uDay.value = THREE.MathUtils.smoothstep(s, -0.1, 0.15);

    const sunI = THREE.MathUtils.lerp(k0.sunI, k1.sunI, t);
    const moonUp = G.uMoonDir.value.y > 0.02;
    const moonI = (1 - THREE.MathUtils.smoothstep(s, -0.12, -0.02)) * (moonUp ? 1.1 : 0) * (0.9 - 0.1 * Math.cos(moon * Math.PI * 2));
    if (sunI > 0.02 || s > -0.02) {
      lerpHex(this.sun.color, k0.sun, k1.sun, t);
      this.sun.intensity = sunI;
      G.uSunDir.value.copy(this.sunDir);
    } else {
      this.sun.color.setHex(0xa9c4ff);
      this.sun.intensity = moonI;
      G.uSunDir.value.copy(G.uMoonDir.value);
    }
    const g = air ? air.gloom : 0, low = 1 - THREE.MathUtils.smoothstep(s, -0.14, 0.3), light = (1 - 0.955 * low) * (air ? 1 - 0.42 * air.storm : 1);
    if (air && g > 0) {
      const share = Math.min(1, g * 1.08);
      grey(G.uSkyZenith.value, GREY.zenith, light, share); grey(G.uSkyHorizon.value, GREY.horizon, light, share);
      grey(G.uCloudColor.value, GREY.cloud, light, share); grey(G.uCloudShade.value, GREY.shade, light, share);
      grey(G.uFogColor.value, GREY.fog, light, share);
      G.uStars.value *= 1 - share;
      G.uFogDensity.value += 0.0002 * g + 0.0016 * air.rain + 0.0008 * air.storm;
      this.sun.intensity *= 1 - 0.95 * Math.min(1, g * 1.35);
    }
    G.uSky.value.set(air ? air.cloud : 0, g, flash, moon);
    G.uSunColor.value.copy(this.sun.color).convertSRGBToLinear().multiplyScalar(this.sun.intensity);

    lerpHex(this.hemi.color, k0.ambSky, k1.ambSky, t);
    lerpHex(this.hemi.groundColor, k0.ambGround, k1.ambGround, t);
    this.hemi.intensity = THREE.MathUtils.lerp(k0.ambI, k1.ambI, t);
    if (air && g > 0) {
      this.hemi.color.lerp(cA.setHex(GREY.amb).multiplyScalar(1 - 0.62 * low), g * 0.75); this.hemi.groundColor.lerp(cA.setHex(GREY.ground).multiplyScalar(1 - 0.7 * low), g * 0.6);
      this.hemi.intensity *= 1 + 0.42 * g - 0.42 * air.storm;
    }
    G.uAmbient.value.copy(this.hemi.color).convertSRGBToLinear().multiplyScalar(this.hemi.intensity);
    // Between sunset and moonlight neither the sun nor the moon reaches the ground. The glowing sky still does: without
    // this the land was darker at half past six than at midnight. It comes after uAmbient, so sea and sky keep their look.
    this.hemi.intensity *= 1 + TWILIGHT * THREE.MathUtils.smoothstep(s, -0.5, -0.1) * (1 - THREE.MathUtils.smoothstep(s, -0.04, 0.24));

    if (flash > 0) {      // lightning lights up the whole sky for a moment, and the land from above
      this.hemi.intensity *= 1 + 1.7 * flash; this.hemi.color.lerp(cA.setHex(0xc8d4ff), Math.min(0.7, flash));
      for (const c of [G.uSkyZenith.value, G.uSkyHorizon.value, G.uFogColor.value, G.uCloudShade.value]) { c.r += 0.085 * flash; c.g += 0.1 * flash; c.b += 0.15 * flash; }
    }
    {
      const m = (air ? air.mist : 0) * (1 - shut) * (G.uUnderwater.value > 0.5 ? 0 : 1), c = G.uSkyHorizon.value, y = (c.r * 0.3 + c.g * 0.55 + c.b * 0.15) * 0.98;
      MIST[0] = 0.019 * m; MIST[3] = (MIST[3] + dt * 0.05) % (Math.PI * 200);
      MIST_COLOR[0] = c.r * 0.4 + y * 0.6; MIST_COLOR[1] = c.g * 0.4 + y * 0.6; MIST_COLOR[2] = c.b * 0.4 + y * 0.62;
      MIST_COLOR[3] = 0.75 * THREE.MathUtils.smoothstep(s, -0.05, 0.06) * (1 - THREE.MathUtils.smoothstep(s, 0.45, 0.8)) * (1 - g);
      MIST_SUN[0] = this.sunDir.x; MIST_SUN[1] = this.sunDir.y; MIST_SUN[2] = this.sunDir.z;
    }

    if (G.uUnderwater.value > 0.5) {
      // the colour of the water itself; how dark it gets further down is the colour grade's business (render/Post.ts).
      // Custom shaders fog with the shared uniforms, standard materials with the scene's fog: both get the water.
      G.uFogColor.value.setRGB(0.035, 0.33, 0.47).multiplyScalar(0.22 + 0.78 * G.uDay.value);
      G.uFogDensity.value = 0.03;
      this.fog.color.copy(G.uFogColor.value);
      this.fog.density = G.uFogDensity.value;
    } else {
      this.fog.color.copy(G.uFogColor.value);
      this.fog.density = G.uFogDensity.value;
    }

    // shadow frustum follows the focus point, snapped to texels to avoid shimmer
    const L = G.uSunDir.value;
    const texel = (this.shadowRange * 2) / this.sun.shadow.mapSize.x;
    const right = _r.set(1, 0, 0).cross(L).normalize();
    const up = _u.copy(L).cross(right).normalize();
    const fx = Math.round(focus.dot(right) / texel) * texel, fy = Math.round(focus.dot(up) / texel) * texel, fz = focus.dot(L);
    _f.set(0, 0, 0).addScaledVector(right, fx).addScaledVector(up, fy).addScaledVector(L, fz);
    this.sun.target.position.copy(_f);
    this.sun.position.copy(_f).addScaledVector(L, 300);
    this.sun.target.updateMatrixWorld();
  }

  followCamera(cam: THREE.Camera): void {
    this.dome.position.copy(cam.position);
  }
}
const _r = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3();
