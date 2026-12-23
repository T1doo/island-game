import * as THREE from 'three';
import type { Player } from '../player/Player';
import type { Offer } from './Interact';

const NOISE = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { return vnoise(p) * 0.55 + vnoise(p * 2.1 + 3.7) * 0.3 + vnoise(p * 4.3 + 9.1) * 0.15; }
`;

/** Where a body sits on one of the logs round the fire, in the campfire model's own space. */
const LOG_SEATS: [number, number][] = [[2.2, 0.4], [-1.6, 1.7]];
const LOG_TOP = 0.47;

/**
 * The fire at the camp: the player lights it and puts it out, and it burns with flames, sparks, smoke,
 * a flickering light and a crackle. Everything animates in the shaders; only the light is driven from here.
 */
export class Campfire {
  readonly group = new THREE.Group();
  lit = false;
  /** How high the fire burns, 0..1: follows `lit` over a couple of seconds. */
  level = 0;
  /** Fat has dripped into it: the flames leap for a moment (set to 1, it dies down by itself). */
  flare = 0;
  /** Called when the fire is lit (true) or put out (false). */
  onChange: (lit: boolean) => void = () => {};
  private readonly light = new THREE.PointLight(0xff9440, 0, 18, 1.7);
  private readonly uniforms = { uTime: { value: 0 }, uLevel: { value: 0 }, uDay: { value: 1 }, uThick: { value: 1 }, uTint: { value: new THREE.Vector4(1, 1, 1, 0) } };
  /** Something thrown in colours the flames for a while: r, g, b and how much of it (0: a plain wood fire). */
  get tint(): THREE.Vector4 { return this.uniforms.uTint.value; }
  /** seats somebody else (an islander) sits on are not offered */
  taken: (x: number, z: number) => boolean = () => false;
  readonly seats: { x: number; y: number; z: number }[] = [];
  private igniteAt = -1;

  /** `lamp`: false for a fire that casts no light of its own (every real light costs something in every shader); `thick`: how much smoke it gives. */
  constructor(readonly at: { x: number; y: number; z: number }, yaw: number, lamp = true, thick = 1) {
    this.uniforms.uThick.value = thick;
    this.group.position.set(at.x, at.y, at.z);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const [x, z] of LOG_SEATS) this.seats.push({ x: at.x + x * c + z * s, y: at.y + LOG_TOP, z: at.z - x * s + z * c });
    this.light.position.set(0, 0.85, 0);
    if (lamp) this.group.add(this.light);
    this.group.add(this.flames(), this.embers(), this.smoke(), this.bed());
    this.group.traverse((o) => { o.frustumCulled = false; });
    this.group.children.forEach((o) => { if (o !== this.light) o.visible = false; });
  }

  // ---------------------------------------------------------------- what the player can do here
  /** What leans beside the fire (the guitar): offered before a seat to whoever stands right in front of it. */
  beside: ((player: Player) => Offer | null) | null = null;

  offer(player: Player, time: number): Offer | null {
    const p = player.pos, f = this.at, d = Math.hypot(p.x - f.x, p.z - f.z);
    if (d > 4.6 || Math.abs(p.y - f.y) > 2) return null;
    if (d < 1.75) {
      const face = Math.atan2(f.x - p.x, f.z - p.z);
      if (!this.lit) return { text: '生火', hint: '火堆还没点着', act: () => { player.startPose('kneel', { yaw: face, duration: 1.9 }); this.igniteAt = time + 1.1; } };
      return { text: '把火熄灭', act: () => { player.startPose('kneel', { yaw: face, duration: 1.2 }); this.set(false); } };
    }
    const beside = this.beside?.(player);
    if (beside) return beside;
    for (const s of this.seats) {
      if (Math.hypot(p.x - s.x, p.z - s.z) < 1.25 && !this.taken(s.x, s.z)) {
        return { text: '坐到木头上', act: () => player.sitOn(s.x, s.z, s.y, Math.atan2(f.x - s.x, f.z - s.z)) };
      }
    }
    if (d < 3.8) {
      return {
        text: '在火堆旁坐下', act: () => {
          const r = 1.8, ux = (p.x - f.x) / (d || 1), uz = (p.z - f.z) / (d || 1);
          player.startPose('sit', { x: f.x + ux * r, z: f.z + uz * r, yaw: Math.atan2(-ux, -uz), align: 0.6 });
        },
      };
    }
    return null;
  }

  /** True when the player rests close enough to feel the fire. */
  warms(player: Player): boolean {
    return this.lit && player.state === 'pose' && Math.hypot(player.pos.x - this.at.x, player.pos.z - this.at.z) < 3.6;
  }

  set(lit: boolean): void {
    if (lit === this.lit) return;
    this.lit = lit; this.igniteAt = -1;
    this.onChange(lit);
  }

  /** `day` is 1 in full daylight and 0 at night: smoke is lit by the sky, flames by themselves. */
  update(dt: number, time: number, day: number, rain = 0): void {
    if (this.igniteAt >= 0 && time >= this.igniteAt) this.set(true);
    const target = this.lit ? 1 - 0.55 * rain : 0;      // the rain beats it down, but it does not go out
    this.level += (target - this.level) * (1 - Math.exp(-dt * (this.lit ? 0.9 : 1.6)));
    if (!this.lit && this.level < 0.004) this.level = 0;
    this.flare *= Math.exp(-dt * 3.2);
    const on = this.level > 0;
    this.group.children.forEach((o) => { if (o !== this.light) o.visible = on; });
    this.uniforms.uTime.value = time; this.uniforms.uLevel.value = this.level * (1 + 0.22 * this.flare); this.uniforms.uDay.value = day;
    // firelight: two slow swells and a fast flutter, stronger after dark when the eye is open to it
    const flick = 0.78 + 0.13 * Math.sin(time * 9.3) + 0.07 * Math.sin(time * 23.1 + 1.3) + 0.06 * Math.sin(time * 4.1 + 0.7);
    this.light.intensity = this.level * (1 + 0.35 * this.flare) * flick * (26 - 10 * day);
    this.light.position.set(0.06 * Math.sin(time * 7.1), 0.85 + 0.05 * Math.sin(time * 11.3), 0.06 * Math.cos(time * 5.7));
  }

  // ---------------------------------------------------------------- parts
  /** Sheets of flame that always face the camera, cut out of rising noise. */
  private flames(): THREE.Mesh {
    // [x, y, z, width, height, seed]
    const sheets = [[0, 0.1, 0, 1.15, 1.75, 0.13], [0.16, 0.08, 0.1, 0.8, 1.25, 0.57], [-0.14, 0.08, -0.08, 0.85, 1.35, 0.81], [0.02, 0.06, -0.17, 0.7, 1.0, 0.36], [-0.05, 0.06, 0.17, 0.65, 0.95, 0.94]];
    const pos: number[] = [], uv: number[] = [], data: number[] = [], idx: number[] = [];
    sheets.forEach(([x, y, z, w, h, seed], q) => {
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(x, y, z); uv.push(u, v); data.push(w, h, seed); }
      idx.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('aData', new THREE.Float32BufferAttribute(data, 3));
    geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec3 aData; uniform float uLevel; uniform float uTime;
        varying vec2 vUv; varying float vSeed;
        void main() {
          vUv = uv; vSeed = aData.z;
          float grow = uLevel * (0.92 + 0.08 * sin(uTime * 3.1 + aData.z * 20.0));
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vec3 up = (modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
          float size = length(up); up /= size;      // a bigger fire: the whole group is scaled
          vec3 right = normalize(cross(up, vec3(0.0, 0.0, 1.0)));
          mv.xyz += size * (right * (uv.x - 0.5) * aData.x * (0.55 + 0.45 * grow) + up * uv.y * aData.y * grow);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uLevel; uniform vec4 uTint; varying vec2 vUv; varying float vSeed;
        ${NOISE}
        void main() {
          float t = uTime * 1.9 + vSeed * 31.0;
          vec2 p = vUv;
          // the flame leans and wavers more the higher it gets
          float sway = (fbm(vec2(p.y * 2.3 - t * 0.9, vSeed * 9.0)) - 0.5) * 0.55 * p.y;
          float x = (p.x - 0.5) * 2.0 + sway;
          float n = fbm(vec2(x * 2.6 + vSeed * 5.0, p.y * 3.2 - t * 1.25));
          float n2 = fbm(vec2(x * 5.5, p.y * 6.5 - t * 2.3));
          float width = mix(0.8, 0.05, pow(clamp(p.y, 0.0, 1.0), 0.75));
          float body = 1.0 - abs(x) / width;
          // tongues: noise eats the flame away towards the top
          float f = body - p.y * (0.35 + 1.25 * n) + (n2 - 0.5) * 0.35;
          f *= smoothstep(0.0, 0.07, p.y);
          float a = smoothstep(0.0, 0.42, f);
          if (a < 0.004) discard;
          float heat = clamp(f * 1.5 + (1.0 - p.y) * 0.35, 0.0, 1.0);
          vec3 col = mix(vec3(0.9, 0.13, 0.02), vec3(1.0, 0.48, 0.07), smoothstep(0.0, 0.45, heat));
          col = mix(col, vec3(1.0, 0.86, 0.42), smoothstep(0.45, 0.95, heat));
          // the salts of herbs burn from the tips downwards; the heart stays white hot
          col = mix(col, mix(uTint.rgb, vec3(1.0, 0.95, 0.85), smoothstep(0.6, 1.0, heat) * 0.6), uTint.w * smoothstep(0.0, 0.3, p.y + 0.15));
          gl_FragColor = vec4(col * a * 0.5 * min(1.0, uLevel * 2.5), a);
        }`,
    });
    const m = new THREE.Mesh(geo, mat); m.renderOrder = 6;
    return m;
  }

  /** Sparks that swirl up out of the flames and die. */
  private embers(): THREE.Points {
    const n = 46, pos = new Float32Array(n * 3), seed = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) seed[i] = Math.random();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aSeed; uniform float uTime; uniform float uLevel; varying float vA;
        void main() {
          float life = fract(uTime * (0.22 + 0.2 * aSeed.x) + aSeed.y * 7.0);
          float ang = aSeed.z * 6.283 + life * (2.0 + 3.0 * aSeed.x);
          float r = 0.1 + 0.34 * aSeed.y + life * (0.25 + 0.5 * aSeed.z);
          vec3 p = vec3(cos(ang) * r + sin(uTime * 1.3 + aSeed.x * 9.0) * 0.12 * life, 0.25 + life * (1.6 + 2.2 * aSeed.x) * (0.4 + 0.6 * uLevel), sin(ang) * r);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vA = (1.0 - life) * smoothstep(0.0, 0.08, life) * uLevel * step(aSeed.z, 0.25 + 0.75 * uLevel);
          gl_PointSize = max(1.5, (1.3 + 2.4 * aSeed.y) * (1.0 - 0.5 * life) * 12.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.2, d) * vA;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vec3(1.0, 0.55, 0.14) * a * 1.8, a);
        }`,
    });
    const pts = new THREE.Points(geo, mat); pts.renderOrder = 7;
    return pts;
  }

  /** Thin smoke: soft puffs that rise, spread and drift off. */
  private smoke(): THREE.Points {
    const n = Math.round(16 * this.uniforms.uThick.value), pos = new Float32Array(n * 3), seed = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { seed[i * 3] = Math.random(); seed[i * 3 + 1] = (i + Math.random() * 0.6) / n; seed[i * 3 + 2] = Math.random(); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec3 aSeed; uniform float uTime; uniform float uLevel; uniform float uThick; varying float vA; varying float vLife;
        void main() {
          float life = fract(uTime * 0.085 + aSeed.y);
          vLife = life;
          float h = 1.1 + life * 6.5;
          vec3 p = vec3((aSeed.x - 0.5) * 0.3 + life * life * 2.6 + sin(uTime * 0.6 + aSeed.z * 6.0) * 0.25 * life, h, (aSeed.z - 0.5) * 0.3 + life * 0.9 * (aSeed.x - 0.3));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vA = smoothstep(0.0, 0.12, life) * (1.0 - life) * (1.0 - life) * uLevel;
          gl_PointSize = min(200.0 + 40.0 * uThick, (0.7 + life * 2.6) * sqrt(uThick) * 620.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uDay; uniform float uThick; varying float vA; varying float vLife;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.0, d); a *= a * vA * 0.2 * sqrt(uThick);
          if (a < 0.004) discard;
          // grey in daylight; after dark only the underside catches the fire
          vec3 col = mix(vec3(0.16, 0.12, 0.1) + vec3(0.5, 0.2, 0.05) * (1.0 - vLife) * (1.0 - vLife), vec3(0.62, 0.61, 0.6), uDay);
          gl_FragColor = vec4(col, a);
        }`,
    });
    const pts = new THREE.Points(geo, mat); pts.renderOrder = 5;
    return pts;
  }

  /** The glowing heart of the fire on the ash bed. */
  private bed(): THREE.Mesh {
    const geo = new THREE.CircleGeometry(0.62, 20); geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uLevel; varying vec2 vUv;
        ${NOISE}
        void main() {
          float d = length(vUv - 0.5) * 2.0;
          float n = fbm(vUv * 9.0 + vec2(0.0, uTime * 0.25));
          float pulse = 0.75 + 0.25 * sin(uTime * 2.3 + n * 8.0);
          float a = smoothstep(1.0, 0.1, d) * smoothstep(0.3, 0.75, n + 0.25 * (1.0 - d)) * pulse * uLevel;
          gl_FragColor = vec4(vec3(1.0, 0.36, 0.06) * a * 0.7, a);
        }`,
    });
    const m = new THREE.Mesh(geo, mat); m.position.y = 0.12; m.renderOrder = 4;
    return m;
  }
}
