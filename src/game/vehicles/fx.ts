import * as THREE from 'three';
import { G } from '../../render/globals';

const MAX = 520;

/**
 * Soft round puffs for everything the vehicles throw up: dust behind the tyres, spray at the bow, the helicopter's
 * downwash, exhaust. One draw call for all of them; a puff is a point that grows, drifts and fades.
 */
export class Puffs {
  readonly points: THREE.Points;
  private pos = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 4);
  private size = new Float32Array(MAX);
  private vel = new Float32Array(MAX * 3);
  private age = new Float32Array(MAX).fill(1e9);
  private life = new Float32Array(MAX).fill(1);
  private grow = new Float32Array(MAX);
  private base = new Float32Array(MAX * 2);      // starting size, peak alpha
  private drag = new Float32Array(MAX * 2);      // drag, gravity
  private next = 0;
  private live = 0;
  private geo = new THREE.BufferGeometry();

  constructor() {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uSunColor: G.uSunColor, uAmbient: G.uAmbient, uScale: { value: 600 } },
      vertexShader: /* glsl */ `
        attribute vec4 aColor; attribute float aSize;
        uniform float uScale;
        varying vec4 vColor; varying float vSeed;
        void main() {
          vColor = aColor; vSeed = fract(float(gl_VertexID) * 0.618034) * 40.0;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize > 0.0 ? min(aSize * uScale / max(0.3, -mv.z), 420.0) : 0.0;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunColor; uniform vec3 uAmbient;
        varying vec4 vColor; varying float vSeed;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
        void main() {
          vec2 q = gl_PointCoord * 2.0 - 1.0;
          float d = dot(q, q);
          if (d > 1.0) discard;
          // no puff is a ball: dust billows, spray (told by its blue) breaks up into drops
          float billow = noise(q * 1.7 + vSeed) * 0.6 + noise(q * 4.1 - vSeed) * 0.4;
          float wet = step(0.98, vColor.b);
          float drops = smoothstep(0.52, 0.8, noise(q * 8.0 + vSeed * 3.0) * 0.62 + billow * 0.5);
          float soft = (1.0 - d) * (1.0 - d) * smoothstep(0.12, 0.62, billow + 0.25 * (1.0 - d));
          float a = vColor.a * mix(soft, soft * 0.5 + drops * (1.0 - d) * 1.5, wet);
          // lit from above, a little darker underneath, so a cloud of them has some body
          vec3 light = uAmbient * 0.62 + uSunColor * (0.13 + 0.06 * clamp(-q.y, -1.0, 1.0));
          light = mix(light, vec3(dot(light, vec3(0.3, 0.55, 0.15))), wet * 0.75);       // (white water stays white by night)
          gl_FragColor = vec4(vColor.rgb * light, min(a, 1.0));
        }`,
      transparent: true, depthWrite: false,
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 12;
    this.points.name = 'vehicle-puffs';
  }

  /** Pixels per metre at one metre: set from the camera every frame so the puffs keep their size in metres. */
  setScale(pixelsHigh: number, fovDeg: number): void {
    (this.points.material as THREE.ShaderMaterial).uniforms.uScale.value = pixelsHigh / (2 * Math.tan((fovDeg * Math.PI) / 360));
  }

  /**
   * One puff. `size` and `grow` in metres and metres per second (diameter), colour in linear 0..1, `alpha` at its
   * strongest; it fades in over the first tenth of its life and out over the rest.
   */
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, grow: number, life: number, r: number, g: number, b: number, alpha: number, drag = 1.2, gravity = 0): void {
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 4] = r; this.col[i * 4 + 1] = g; this.col[i * 4 + 2] = b; this.col[i * 4 + 3] = 0;
    this.base[i * 2] = size; this.base[i * 2 + 1] = alpha;
    this.drag[i * 2] = drag; this.drag[i * 2 + 1] = gravity;
    this.grow[i] = grow; this.life[i] = life; this.age[i] = 0; this.size[i] = size;
    this.live = Math.max(this.live, 1);
  }

  update(dt: number): void {
    if (!this.live) return;
    let live = 0;
    for (let i = 0; i < MAX; i++) {
      const life = this.life[i];
      if (this.age[i] >= life) { if (this.size[i] !== 0) { this.size[i] = 0; this.col[i * 4 + 3] = 0; } continue; }
      const age = (this.age[i] += dt), t = age / life;
      if (t >= 1) { this.size[i] = 0; this.col[i * 4 + 3] = 0; continue; }
      live++;
      const k = Math.exp(-dt * this.drag[i * 2]);
      this.vel[i * 3] *= k; this.vel[i * 3 + 2] *= k;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * k - this.drag[i * 2 + 1] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] = this.base[i * 2] + this.grow[i] * age;
      this.col[i * 4 + 3] = this.base[i * 2 + 1] * Math.min(1, t * 10) * (1 - t) * (1 - t);
    }
    this.live = live;
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
  }
}

const SEG = 44;

/**
 * The white water a boat leaves behind: a ribbon laid along where the stern has been, widening and fading with age.
 * It lies on the waves (heights are read again every frame), so it rides them like foam does.
 */
export class Wake {
  readonly mesh: THREE.Mesh;
  private pts: { x: number; z: number; lx: number; lz: number; born: number; power: number }[] = [];
  private pos = new Float32Array(SEG * 2 * 3);
  private data = new Float32Array(SEG * 2 * 3);      // across (-1..1), age 0..1, strength
  private geo = new THREE.BufferGeometry();
  private lastX = 1e9; private lastZ = 1e9;

  constructor() {
    const index: number[] = [];
    for (let i = 0; i < SEG - 1; i++) { const a = i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.geo.setIndex(index);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aWake', new THREE.BufferAttribute(this.data, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uSunColor: G.uSunColor, uAmbient: G.uAmbient, uTime: G.uTime },
      vertexShader: /* glsl */ `
        attribute vec3 aWake;
        varying vec3 vWake; varying vec2 vAt;
        void main() { vWake = aWake; vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunColor; uniform vec3 uAmbient; uniform float uTime;
        varying vec3 vWake; varying vec2 vAt;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
        void main() {
          float across = abs(vWake.x), age = vWake.y;
          // two foamy edges that drift apart, churned white water between them close behind the propellers; the foam
          // is a net of thin threads that tears open with age
          vec2 q = vAt + 0.35 * vec2(noise(vAt * 1.3 + uTime * 0.25), noise(vAt * 1.3 - uTime * 0.22 + 7.0));
          float n = noise(q * 1.9) * 0.5 + noise(q * 4.7 - uTime * 0.3) * 0.32 + noise(q * 12.0) * 0.18;
          float net = 1.0 - abs(noise(q * 3.1 + 3.0) * 2.0 - 1.0), net2 = 1.0 - abs(noise(q * 7.3 - 5.0) * 2.0 - 1.0);
          float lace = smoothstep(0.62 + age * 0.22, 0.97, max(net, net2 * 0.93)) * (0.55 + 0.45 * n);
          float edge = smoothstep(0.42, 0.84, across) * (1.0 - smoothstep(0.9, 1.0, across));
          float core = (1.0 - smoothstep(0.1, 0.78, across)) * (1.0 - smoothstep(0.05, 0.62, age));
          float broken = smoothstep(0.36 + age * 0.34, 0.66 + age * 0.28, n);
          float fresh = 1.0 - smoothstep(0.0, 0.13, age);
          float foam = edge * (0.18 + 0.62 * broken + 0.45 * lace);
          foam = max(foam, core * (0.12 + 0.7 * mix(broken, 0.75 + 0.25 * broken, fresh) + 0.5 * lace));
          foam = max(foam, 0.09 * (1.0 - across) * (1.0 - age));       // the smoothed water in between
          float a = clamp(foam, 0.0, 1.0) * vWake.z * pow(1.0 - age, 1.35) * smoothstep(0.0, 0.02, age);
          float thick = 0.72 + 0.28 * smoothstep(0.35, 0.75, n);          // thin foam lets the blue through
          if (a < 0.004) discard;
          gl_FragColor = vec4((uAmbient * 0.82 + uSunColor * 0.27) * mix(vec3(0.72, 0.9, 0.96), vec3(0.96, 0.98, 1.0), thick), min(0.96, a));
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 11;      // after the sea (10), which would paint over it
    this.mesh.name = 'boat-wake';
    this.geo.setDrawRange(0, 0);
  }

  /**
   * @param x,z the stern  @param lx,lz unit vector to the boat's left  @param power 0..1 how much white water it makes now
   * @param height surface height at a point, for laying the ribbon on the waves
   */
  update(time: number, x: number, z: number, lx: number, lz: number, power: number, height: (x: number, z: number) => number): void {
    const LIFE = 5.5;
    while (this.pts.length && time - this.pts[this.pts.length - 1].born > LIFE) this.pts.pop();
    const moved = Math.hypot(x - this.lastX, z - this.lastZ);
    if (power > 0.02 && moved > 0.7) {
      if (moved > 30) this.pts.length = 0;        // the boat was put somewhere else
      this.pts.unshift({ x, z, lx, lz, born: time, power });
      if (this.pts.length > SEG - 1) this.pts.pop();
      this.lastX = x; this.lastZ = z;
    }
    const n = this.pts.length;
    if (n < 2) { this.geo.setDrawRange(0, 0); this.mesh.visible = false; return; }
    this.mesh.visible = true;
    // the newest point follows the stern, so the ribbon stays attached between samples
    const put = (i: number, px: number, pz: number, qx: number, qz: number, age: number, strength: number) => {
      const half = 0.9 + age * 7.5;
      for (let s = 0; s < 2; s++) {
        const side = s ? -1 : 1, vx = px + qx * half * side, vz = pz + qz * half * side, o = (i * 2 + s) * 3;
        this.pos[o] = vx; this.pos[o + 1] = height(vx, vz) + 0.06; this.pos[o + 2] = vz;
        this.data[o] = side; this.data[o + 1] = age; this.data[o + 2] = strength;
      }
    };
    put(0, x, z, lx, lz, 0, power > 0.02 ? power : 0);
    for (let i = 0; i < n; i++) { const p = this.pts[i]; put(i + 1, p.x, p.z, p.lx, p.lz, Math.min(1, (time - p.born) / LIFE), p.power); }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aWake.needsUpdate = true;
    this.geo.setDrawRange(0, n * 6);
  }
}

/** The blur a spinning rotor leaves: a disc with faint blade streaks, shown more the faster it turns. */
export function rotorDisc(radius: number, hub: number): THREE.Mesh {
  const geo = new THREE.RingGeometry(hub, radius, 48, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uAmount: { value: 0 }, uSpin: { value: 0 }, uRadius: { value: radius }, uSunColor: G.uSunColor, uAmbient: G.uAmbient },
    vertexShader: /* glsl */ `varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uAmount; uniform float uSpin; uniform float uRadius; uniform vec3 uSunColor; uniform vec3 uAmbient;
      varying vec2 vP;
      void main() {
        float r = length(vP) / uRadius, a = atan(vP.y, vP.x);
        float streak = 0.55 + 0.45 * cos(a * 3.0 + uSpin);
        float tip = smoothstep(0.93, 0.965, r) * (1.0 - smoothstep(0.985, 1.0, r));
        float body = smoothstep(0.02, 0.2, r) * (1.0 - smoothstep(0.9, 1.0, r));
        vec3 light = uAmbient * 0.8 + uSunColor * 0.25;
        vec3 col = mix(vec3(0.05, 0.055, 0.06), vec3(0.95, 0.72, 0.1), tip) * light;
        float alpha = (body * (0.1 + 0.13 * streak) + tip * 0.3) * uAmount;
        if (alpha < 0.003) discard;
        gl_FragColor = vec4(col, alpha);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 13;
  mesh.name = 'rotor-disc';
  return mesh;
}
