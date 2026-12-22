import * as THREE from 'three';
import { inLagoon, into } from '../mangrove/plan';
import { G, GLSL_COMMON, STIRS, allUniforms } from '../../render/globals';
import type { World } from '../World';
import type { Weather } from '../Weather';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const V = new THREE.Vector3(), W = new THREE.Vector3();

/**
 * What lights up in the sky, and in the sea: the rainbow after a shower, lightning, shooting stars, and the blue glow
 * where the night sea is stirred. (No lights in the sense of three.js: their number must never change.)
 */
export class SkyLights {
  readonly group = new THREE.Group();
  /** brightness of the lightning at this moment, 0..1 */
  flash = 0;
  /** lightning struck: how far away it was, in metres, and where */
  onThunder: (distance: number, at: THREE.Vector3) => void = () => {};
  /** shooting stars since the night began, for whoever counts */
  fallen = 0;
  private bow: THREE.Mesh; private bowOn = { value: 0 };
  private bolts: THREE.Mesh[] = []; private boltOn = { value: 0 };
  private strike = { t: 1e9, near: 0, second: 0 };
  private wait = 5;
  private stars: THREE.InstancedMesh; private falling: { from: THREE.Vector3; way: THREE.Vector3; t: number; life: number; bright: number; long: number }[] = [];
  private starData: THREE.InstancedBufferAttribute; private starWay: THREE.InstancedBufferAttribute;
  private nextStar = 6;
  private glow = 0;
  private stirAt = new THREE.Vector3(1e9, 0, 0); private stirK = 0; private stirIn = 0;

  constructor(private world: World) {
    this.bow = this.makeBow();
    this.makeBolts();
    // ---- shooting stars
    const N = 14, quad = new THREE.PlaneGeometry(1, 1);
    this.starData = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
    this.starWay = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
    this.starData.setUsage(THREE.DynamicDrawUsage); this.starWay.setUsage(THREE.DynamicDrawUsage);
    quad.setAttribute('aStar', this.starData); quad.setAttribute('aWay', this.starWay);
    this.stars = new THREE.InstancedMesh(quad, new THREE.ShaderMaterial({
      name: 'meteors', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide, uniforms: allUniforms(),
      vertexShader: /* glsl */ `
        uniform vec3 uCamPos; attribute vec4 aStar; attribute vec4 aWay; varying vec2 vQ; varying float vB;
        void main() {
          vQ = position.xy + 0.5; vB = aStar.w;
          const float R = 5200.0;
          vec3 head = aStar.xyz, side = normalize(cross(aWay.xyz, head));
          vec3 p = uCamPos + (head - aWay.xyz * aWay.w * (1.0 - vQ.x)) * R + side * position.y * R * 0.0034 * (0.7 + 0.5 * min(aStar.w, 2.0));
          gl_Position = aStar.w > 0.0 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying float vB;
        void main() {
          float y = abs(vQ.y - 0.5) * 2.0, tail = pow(vQ.x, 2.2), thin = smoothstep(0.55 * tail + 0.06, 0.0, y);
          float head = smoothstep(0.06, 0.0, length(vec2(vQ.x - 0.965, (vQ.y - 0.5) * 0.09)));
          vec3 c = mix(vec3(0.25, 0.6, 1.0), vec3(1.0, 0.96, 0.86), tail);
          gl_FragColor = vec4(c * (tail * thin * 1.5 + head * 3.2) * vB, 1.0);
        }`,
    }), N);
    this.stars.frustumCulled = false; this.stars.renderOrder = -900; this.stars.visible = false;
    this.group.add(this.stars);
    this.group.matrixAutoUpdate = false;
  }

  private makeBow(): THREE.Mesh {
    // a ring around the point opposite the sun, from inside the main bow to outside the second one
    const N = 160, pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= N; i++) for (const e of [0, 1]) pos.push((i / N) * Math.PI * 2, e, 0);
    for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'rainbow', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide, uniforms: { ...allUniforms(), uBow: this.bowOn },
      vertexShader: /* glsl */ `
        ${GLSL_COMMON}
        varying float vDeg; varying float vUp;
        void main() {
          vec3 a = -uSunDisc, u = normalize(cross(a, vec3(0.0, 1.0, 0.0))), v = cross(u, a);
          vDeg = mix(30.0, 55.5, position.y);
          float r = radians(vDeg);
          vec3 d = a * cos(r) + (u * cos(position.x) + v * sin(position.x)) * sin(r);
          vUp = d.y;
          // it stands in front of the mountain, as the rain does that it is made of
          gl_Position = projectionMatrix * viewMatrix * vec4(uCamPos + d * 460.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uBow; uniform vec3 uSunColor; varying float vDeg; varying float vUp;
        // the colours of a bow, t = 0 violet (inside) .. 1 red (outside)
        vec3 hues(float t) {
          vec3 c = vec3(smoothstep(0.48, 0.78, t) + 0.35 * smoothstep(0.2, 0.0, abs(t - 0.06)), smoothstep(0.22, 0.48, t) * smoothstep(0.93, 0.64, t), smoothstep(0.52, 0.26, t));
          return c * smoothstep(0.0, 0.16, t) * smoothstep(1.0, 0.86, t);
        }
        void main() {
          vec3 c = hues((vDeg - 40.1) / 2.6) * 0.5 + hues((53.6 - vDeg) / 3.4) * 0.09;
          // faint extra bows under the main one, and the brighter sky inside it
          c += hues(fract((vDeg - 37.9) / 1.1)) * 0.07 * smoothstep(37.9, 39.0, vDeg) * step(vDeg, 40.1);
          c += vec3(0.05) * smoothstep(30.0, 40.0, vDeg) * smoothstep(41.6, 40.2, vDeg);
          gl_FragColor = vec4(c * uBow * smoothstep(-0.015, 0.1, vUp) * (0.4 + 0.2 * uSunColor), 1.0);
        }`,
    }));
    m.frustumCulled = false; m.renderOrder = 12; m.visible = false;
    this.group.add(m);
    return m;
  }

  /** Four different bolts, each a jagged ribbon with branches; one of them is shown when lightning strikes. */
  private makeBolts(): void {
    const mat = new THREE.ShaderMaterial({
      name: 'bolt', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide, uniforms: { uOn: this.boltOn },
      vertexShader: 'attribute vec2 aEdge; varying vec2 vE; void main() { vE = aEdge; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uOn; varying vec2 vE; void main() { float x = abs(vE.x); float a = exp(-x * x * 90.0) * 7.0 + exp(-x * x * 7.0) * 0.5 * (1.0 - x); gl_FragColor = vec4(vec3(0.72, 0.8, 1.0) * a * vE.y * uOn, 1.0); }',
    });
    let s = 5;
    const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    for (let b = 0; b < 4; b++) {
      const pos: number[] = [], edge: number[] = [], idx: number[] = [];
      // in units of the height from cloud to sea
      const run = (x: number, y: number, dx: number, to: number, wide: number, bright: number, depth: number) => {
        let k = 0, bend = 0;
        const n = Math.max(4, Math.round((y - to) * 34)), dy = (y - to) / n;
        for (let i = 0; i <= n; i++) {
          const fade = depth ? 1 - (i / n) * 0.85 : 1;
          const base = pos.length / 3;
          pos.push(x - wide, y, 0, x + wide, y, 0); edge.push(-1, bright * fade, 1, bright * fade);
          if (k++) idx.push(base - 2, base - 1, base, base, base - 1, base + 1);
          if (depth < 2 && i > 2 && i < n - 2 && r() < (depth ? 0.08 : 0.17)) run(x, y, (r() < 0.5 ? -1 : 1) * (0.5 + r()), Math.max(0.02, y - 0.12 - r() * 0.3), wide * 0.6, bright * 0.4 * fade, depth + 1);
          bend = bend * 0.5 + (r() - 0.5) * 0.045;
          x += bend + dx * dy; y -= dy;
        }
      };
      run(0, 1, (r() - 0.5) * 0.4, 0, 0.017, 1, 0);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 2)); g.setIndex(idx);
      const m = new THREE.Mesh(g, mat);
      m.frustumCulled = false; m.renderOrder = 11; m.visible = false;
      this.bolts.push(m); this.group.add(m);
    }
  }

  /** Lightning over the sea, `far` metres away; in front of the camera when `yaw` is given. */
  thunderbolt(eye: THREE.Vector3, far = rand(700, 3200), yaw?: number): void {
    let x = 0, z = 0;
    for (let i = 0; i < 12; i++) {
      const a = yaw ?? Math.random() * Math.PI * 2;
      x = eye.x + Math.sin(a) * far; z = eye.z + Math.cos(a) * far;
      if (Math.abs(x) > this.world.half * 0.95 || Math.abs(z) > this.world.half * 0.95 || this.world.surfaceTerrainAt(x, z) < -1 || yaw !== undefined) break;
    }
    const m = this.bolts[Math.floor(Math.random() * this.bolts.length)], tall = 420 + far * 0.09;
    for (const o of this.bolts) o.visible = o === m;
    m.position.set(x, Math.min(0, this.world.surfaceTerrainAt(x, z)), z); m.scale.set(tall * (Math.random() < 0.5 ? -1 : 1), tall, 1);
    m.rotation.y = Math.atan2(eye.x - x, eye.z - z); m.updateMatrixWorld();
    this.strike = { t: 0, near: 1 - Math.min(1, far / 4600), second: rand(0.16, 0.26) };
    V.set(x - eye.x, 260, z - eye.z).normalize();
    G.uFlash.value.set(V.x, V.y, V.z, 0);
    this.onThunder(far, m.position);
  }

  private lightning(dt: number, w: Weather, eye: THREE.Vector3, shut: number): void {
    if (w.air.storm > 0.55 && (this.wait -= dt) < 0) { this.wait = rand(7, 19); this.thunderbolt(eye); }
    const s = this.strike;
    if (s.t > 2) { if (this.flash) { this.flash = 0; G.uFlash.value.w = 0; for (const b of this.bolts) b.visible = false; } return; }
    s.t += dt;
    // one stroke, a weaker second one, and the clouds glimmer on: never a flicker
    const pulse = (t: number, k: number) => (t < 0 ? 0 : Math.min(1, t / 0.035) * Math.exp(-t * k));
    const f = pulse(s.t, 7) + 0.55 * pulse(s.t - s.second, 5);
    this.boltOn.value = Math.min(1.2, f) * (0.7 + 0.5 * s.near);
    if (s.t > 0.75) for (const b of this.bolts) b.visible = false;
    this.flash = Math.min(1, f) * (0.3 + 0.7 * s.near) * (1 - shut);
    G.uFlash.value.w = Math.min(1, f) * 0.55 * (1 - shut);
  }

  /** A shooting star; `at` puts it in front of somebody who looks that way (tests, wishes). */
  star(at?: { yaw: number; up: number }, bright = rand(0.35, 1.1)): void {
    if (this.falling.length >= this.starData.count) return;
    // all of a shower come from one corner of the sky, high in the north-east
    const a = at ? at.yaw + rand(-0.7, 0.7) : Math.random() * Math.PI * 2, up = at ? at.up + rand(-0.12, 0.25) : rand(0.25, 1.15);
    const from = new THREE.Vector3(Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up));
    W.set(0.45, 0.8, -0.4).normalize();
    const way = from.clone().sub(W).addScaledVector(from, -from.dot(V.copy(from).sub(W))).normalize();
    this.falling.push({ from, way, t: 0, life: rand(0.55, 1.15), bright, long: rand(0.12, 0.3) * (0.7 + 0.5 * bright) });
    this.fallen++;
  }

  private meteors(dt: number, w: Weather, camYaw: number): void {
    const dark = G.uStars.value * (1 - w.air.cloud), shower = w.happening === 'meteors';
    if (dark > 0.6 && (this.nextStar -= dt) < 0) {
      // on their night they come in gusts, on any other a single one now and then; most where somebody looks
      this.nextStar = shower ? (Math.random() < 0.3 ? rand(0.1, 0.4) : rand(0.7, 2.6)) : rand(45, 110);
      this.star(Math.random() < (shower ? 0.6 : 0.8) ? { yaw: camYaw, up: 0.42 } : undefined, shower && Math.random() < 0.12 ? 2.1 : undefined);
    }
    if (dark < 0.3) { if (this.falling.length) this.falling.length = 0; this.fallen = 0; }
    this.stars.visible = this.falling.length > 0;
    if (!this.stars.visible) return;
    this.falling = this.falling.filter((s) => (s.t += dt) < s.life + 0.25);
    const d = this.starData, y = this.starWay;
    for (let i = 0; i < d.count; i++) {
      const s = this.falling[i];
      if (!s) { d.setW(i, 0); continue; }
      const k = s.t / s.life, run = s.long * 1.7 * Math.min(k, 1);
      V.copy(s.from).addScaledVector(s.way, run).normalize();
      d.setXYZW(i, V.x, V.y, V.z, s.bright * dark * Math.min(1, k * 6) * (1 - THREE.MathUtils.smoothstep(k, 0.62, 1.15)));
      y.setXYZW(i, s.way.x, s.way.y, s.way.z, Math.min(s.long, run + 0.004));
    }
    d.needsUpdate = y.needsUpdate = true;
  }

  /** The sea remembers for a few seconds where somebody swam, rowed or waded. */
  private stir(dt: number, body: THREE.Vector3, time: number): void {
    const s = G.uStir.value;
    for (let i = 0; i < STIRS; i++) if (s[i * 4 + 3] > 0 && (s[i * 4 + 2] += dt) > 6) s[i * 4 + 3] = 0;
    this.stirIn -= dt;
    const far = Math.hypot(body.x - this.stirAt.x, body.z - this.stirAt.z), depth = this.world.waterAt(body.x, body.z, time, body.y) - this.world.surfaceTerrainAt(body.x, body.z);
    if (this.stirIn > 0 || this.glow < 0.02 || depth < 0.03 || body.y > 1.6 || this.world.surfaceTerrainAt(body.x, body.z) > 1.2) return;
    if (far < 0.35 && this.stirIn > -1.4) return;             // floating quietly: a slow pulse
    this.stirIn = 0.3;
    const k = this.stirK = (this.stirK + 1) % STIRS;
    s.set([body.x, body.z, 0, far < 0.35 ? 0.35 : Math.min(1.1, 0.5 + far * 0.35)], k * 4);
    this.stirAt.copy(body);
  }

  update(dt: number, w: Weather, camera: THREE.PerspectiveCamera, body: THREE.Vector3, time: number, shut: number): void {
    const eye = camera.position, e = camera.matrixWorld.elements;
    this.bowOn.value = w.rainbow * (1 - shut) * (G.uUnderwater.value > 0.5 ? 0 : 1);
    this.bow.visible = this.bowOn.value > 0.004;
    this.lightning(dt, w, eye, shut);
    this.meteors(dt, w, Math.atan2(-e[8], -e[10]));
    // in the still water between the mangroves it glows every night
    const calm = inLagoon(...into(body.x, body.z)) * 0.7 * (1 - THREE.MathUtils.smoothstep(G.uDay.value, 0.02, 0.2));
    const want = Math.max(w.happening === 'glow' ? 1 - 0.6 * w.air.gloom : 0, calm);
    this.glow += (want - this.glow) * (1 - Math.exp(-dt / (calm > 0 ? 2.5 : 6)));
    if (this.glow < 0.004) this.glow = 0;
    this.stir(dt, body, time);
    const r = G.uRain.value;
    r.set(w.air.rain * (1 - shut), w.wet, THREE.MathUtils.smoothstep(w.wet, 0.35, 1), this.glow);
  }
}
