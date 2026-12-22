import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';

/** The round of the pod in Crescent Bay: middle, half axes, metres a second. */
const ROUND = { x: -34, z: 302, a: 50, b: 21, speed: 7.2 };
/** One leap: seconds in the air (and just under the surface), seconds from one to the next. */
const AIR = 1.55, BEAT = 9, G = 9.8, BELOW = 0.62;
/** Each dolphin's place in the pod: seconds behind the first, metres to the side, size, when in the beat it leaps. */
const POD = [[0, 0, 1, 0], [0.42, 2.1, 0.94, 0.55], [0.6, -2.3, 1.05, 0.3], [1.15, 0.8, 0.9, 1.35], [1.3, -1.6, 0.66, 1.05]];
const BURSTS = 10, DROPS = 46;

/** A pod of dolphins that circles off the beach and leaps, now two or three together, now one after another. Two draw calls. */
export class Dolphins {
  readonly group = new THREE.Group();
  /** a body goes into or out of the water: place and strength 0..1 */
  onSplash: (x: number, z: number, power: number) => void = () => {};
  private readonly mesh: THREE.InstancedMesh | null = null;
  private readonly bend = new THREE.InstancedBufferAttribute(new Float32Array(POD.length * 2), 2);
  private readonly pitch = POD.map(() => 0);
  private readonly was = POD.map(() => -1);
  private readonly bursts = Array.from({ length: BURSTS }, () => new THREE.Vector4(0, 0, -100, 0));
  private readonly now = { value: 0 };
  private next = 0;
  private clock = 0;
  private readonly o = new THREE.Object3D();

  constructor(assets: GameAssets) {
    const body = assets.props.get('dolphin')?.[0].lods[0];
    if (!body) return;
    const geo = body.clone();
    geo.setAttribute('aBend', this.bend);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0 });
    // the spine is bent by x (radians over the length) and the tail beats by y
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aBend;')
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          float sw = clamp((-position.z - 0.1) / 1.2, 0.0, 1.0), turn = -aBend.x * position.z * 0.75 - aBend.y * sw * 0.9;
          mat2 roll = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
          objectNormal.zy = roll * objectNormal.zy;`)
        .replace('#include <begin_vertex>', `vec3 transformed = position;
          transformed.zy = vec2(position.z, 0.0) + roll * vec2(0.0, position.y);
          transformed.y -= aBend.x * position.z * position.z * 0.375 - aBend.y * sw * sw * 0.5;`);
    };
    mat.customProgramCacheKey = () => 'dolphin';
    this.mesh = new THREE.InstancedMesh(geo, mat, POD.length);
    this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.bend.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.mesh);

    // drops thrown up where a body breaks the surface
    const n = BURSTS * DROPS, dir = new Float32Array(n * 3), which = new Float32Array(n * 2), rnd = (k: number) => { const v = Math.sin(k * 127.1) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < n; i++) {
      const a = rnd(i + 1) * 6.283, out = 0.4 + 1.5 * rnd(i + 0.3) ** 0.7;
      dir.set([Math.cos(a) * out, 1.4 + 3.4 * rnd(i + 0.6), Math.sin(a) * out], i * 3); which.set([Math.floor(i / DROPS), rnd(i + 0.8)], i * 2);
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(dir, 3)); pg.setAttribute('which', new THREE.BufferAttribute(which, 2));
    const drops = new THREE.Points(pg, new THREE.ShaderMaterial({
      uniforms: { uBursts: { value: this.bursts }, uNow: this.now, uLight: { value: new THREE.Color(1, 1, 1) } }, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec2 which; uniform vec4 uBursts[${BURSTS}]; uniform float uNow; varying float vA;
        void main() {
          vec4 b = uBursts[int(which.x)]; float t = uNow - b.z, y = position.y * b.w * t - 4.9 * t * t;
          vec3 p = vec3(b.x + position.x * (0.25 + t * b.w), max(y, -0.4) + 0.05, b.y + position.z * (0.25 + t * b.w));
          vA = step(0.0, t) * step(-0.3, y) * smoothstep(1.3, 0.5, t) * b.w;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = vA > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = clamp((45.0 + 120.0 * which.y) * (0.6 + t) / max(1.0, -mv.z), 1.5, 26.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uLight; varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(uLight, vA * 0.75 * smoothstep(1.0, 0.25, d));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    drops.frustumCulled = false; drops.renderOrder = 12;
    this.group.add(drops);
    this.light = (drops.material as THREE.ShaderMaterial).uniforms.uLight.value as THREE.Color;
  }

  private readonly light: THREE.Color = new THREE.Color();

  update(dt: number, camera: THREE.Vector3, sun: THREE.Color, sunY: number, ambient: THREE.Color): void {
    const mesh = this.mesh;
    if (!mesh) return;
    this.group.visible = Math.hypot(camera.x - ROUND.x, camera.z - ROUND.z) < 420;
    if (!this.group.visible) return;
    this.clock += dt; this.now.value = this.clock;
    this.light.copy(sun).multiplyScalar(Math.max(0, sunY) * 0.33).add(this.tint.copy(ambient).multiplyScalar(0.58));
    const { a, b } = ROUND, o = this.o;
    POD.forEach(([behind, side, size, first], i) => {
      // how far round it is, by metres and not by angle
      const s = (this.clock - behind) * ROUND.speed / ((a + b) / 2) - 1, w = s - 0.21 * Math.sin(2 * s) * (a - b) / a;
      const px = Math.cos(w), pz = Math.sin(w), tx = -a * pz, tz = b * px, l = Math.hypot(tx, tz);
      const x = ROUND.x + a * px + tz / l * side, z = ROUND.z + b * pz - tx / l * side;
      // every other round of the beat only some of them leap
      const beat = this.clock - behind + BEAT - 1.2 - first, k = Math.floor(beat / BEAT), t = beat - k * BEAT, leaps = (k * 7 + i * 3) % 5 !== 0;
      let y: number, vy: number, arch = 0.12;
      if (leaps && t < AIR) { const v0 = G * AIR / 2 * Math.sqrt(size); y = -BELOW + v0 * t - G * Math.sqrt(size) / 2 * t * t; vy = v0 - G * Math.sqrt(size) * t; arch = 0.55; }
      else { const u = leaps ? (t - AIR) / (BEAT - AIR) : t / BEAT; y = -BELOW - 1.1 * Math.sin(Math.PI * u) ** 0.8 + 0.42 * Math.max(0, Math.sin(u * Math.PI * 3)) ** 2; vy = 0; }
      this.pitch[i] += (Math.atan2(vy, ROUND.speed) - this.pitch[i]) * (1 - Math.exp(-dt * (arch > 0.2 ? 9 : 5)));
      const wet = y < 0.05 ? -1 : 1;
      if (wet !== this.was[i]) { this.was[i] = wet; const power = (wet < 0 ? 1 : 0.7) * size; this.bursts[this.next = (this.next + 1) % BURSTS].set(x + tx / l * 0.5, z + tz / l * 0.5, this.clock, power); this.onSplash(x, z, power); }
      o.position.set(x, y, z); o.rotation.set(-this.pitch[i], Math.atan2(tx, tz), 0, 'YXZ'); o.scale.setScalar(size); o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      const was = this.bend.getX(i);
      this.bend.setXY(i, was + (arch - was) * Math.min(1, dt * 5), Math.sin(this.clock * 7.5 + i * 1.7) * (arch > 0.2 ? 0.12 : 0.3));
    });
    mesh.instanceMatrix.needsUpdate = true; this.bend.needsUpdate = true;
  }

  private readonly tint = new THREE.Color();
}
