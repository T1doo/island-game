import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import { mulberry, type PlayCtx, type PointSpot, type Toy } from './kit';

const MAX = 3000;
const PALETTES: [number, number][] = [
  [0xff5a4a, 0xffd27a], [0x58c8ff, 0xffffff], [0xffc94a, 0xff7a3a], [0x7dff9a, 0xeaffc8], [0xd98cff, 0xff9ad2], [0xffffff, 0xffe9a8], [0xff8a3a, 0x58d8ff],
];

interface Rocket { x: number; y: number; z: number; vx: number; vy: number; vz: number; fuse: number; kind: number; pal: number }
interface Show { x: number; y: number; z: number; t: number; next: number; left: number }

/**
 * Fireworks: a crate of rockets on the beach. E lights a volley; each rocket climbs on a trail of sparks and bursts
 * into a shell, a ring or a weeping willow. The sparks are one cloud of points that is always in the scene (nothing
 * is built or compiled when the fuse is lit), and no lights are involved: the glow is the bloom of the picture.
 */
export class Fireworks implements Toy {
  private pos = new Float32Array(MAX * 3);
  private vel = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 3);
  private base = new Float32Array(MAX * 3);
  private size = new Float32Array(MAX);
  private life = new Float32Array(MAX);
  private span = new Float32Array(MAX);
  private drag = new Float32Array(MAX);
  private fall = new Float32Array(MAX);
  private twinkle = new Float32Array(MAX);
  private head = 0;
  private live = 0;
  private points: THREE.Points;
  private rockets: Rocket[] = [];
  private shows: Show[] = [];
  private rnd = mulberry(77);
  private lit = 0;

  constructor(private ctx: PlayCtx, private spots: PointSpot[]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.pos.fill(-9999);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 } },
      vertexShader: /* glsl */ `
        attribute float aSize; uniform float uScale; varying vec3 vColor;
        void main() {
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(aSize * uScale / max(0.5, -mv.z), 0.0, 64.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = clamp(1.0 - d, 0.0, 1.0);
          gl_FragColor = vec4(vColor * a * a, 1.0);
        }`,
      vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 20;
    ctx.group.add(this.points);
  }

  offer(player: Player): Offer | null {
    const p = player.pos;
    for (const s of this.spots) {
      if (Math.hypot(s.x - p.x, s.z - p.z) > 1.7) continue;
      const y = this.ctx.world.terrainAt(s.x, s.z);
      if (Math.abs(p.y - y) > 1.5) continue;
      if (this.shows.some((sh) => sh.x === s.x && sh.z === s.z)) return null;
      return {
        text: '放烟花', act: () => {
          player.gesture('interact', 0.6);
          this.shows.push({ x: s.x, y: y + 0.6, z: s.z, t: 0, next: 0.7, left: 7 });
          this.ctx.audio.playAt('match', s.x, y + 0.5, s.z, 0.6, 2, 20);
          const h = this.ctx.hour();
          this.lit++;
          if (h > 6.5 && h < 17.5 && this.lit === 1) this.ctx.notify('点着了！天黑以后放更好看');
          this.ctx.store.add('fireworks');
        },
      };
    }
    return null;
  }

  private spark(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: THREE.Color, bright: number, size: number, span: number, drag: number, fall: number, twinkle = 0): void {
    const i = this.head; this.head = (this.head + 1) % MAX;
    const k = i * 3;
    this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z;
    this.vel[k] = vx; this.vel[k + 1] = vy; this.vel[k + 2] = vz;
    this.base[k] = color.r * bright; this.base[k + 1] = color.g * bright; this.base[k + 2] = color.b * bright;
    this.size[i] = size; this.life[i] = span; this.span[i] = span; this.drag[i] = drag; this.fall[i] = fall; this.twinkle[i] = twinkle;
  }

  private burst(r: Rocket): void {
    const rnd = this.rnd, [a, b] = PALETTES[r.pal], ca = new THREE.Color(a), cb = new THREE.Color(b), c = new THREE.Color();
    const big = r.kind === 2 ? 1.25 : 1;
    const n = r.kind === 1 ? 130 : r.kind === 2 ? 190 : 240;
    // a tilted ring for kind 1
    const tilt = rnd() * Math.PI, lean = 0.4 + rnd() * 0.9;
    for (let i = 0; i < n; i++) {
      let dx: number, dy: number, dz: number;
      if (r.kind === 1) {
        const t = i / n * Math.PI * 2, rx = Math.cos(t), rz = Math.sin(t);
        dx = rx * Math.cos(tilt) - rz * Math.sin(tilt) * Math.cos(lean); dz = rx * Math.sin(tilt) + rz * Math.cos(tilt) * Math.cos(lean); dy = rz * Math.sin(lean);
      } else {
        const u = rnd() * 2 - 1, t = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u);
        dx = s * Math.cos(t); dy = u; dz = s * Math.sin(t);
      }
      const sp = (r.kind === 1 ? 15 : r.kind === 2 ? 9 + rnd() * 5 : 12 + rnd() * 7) * big;
      c.copy(ca).lerp(cb, r.kind === 0 ? (i % 3 === 0 ? 1 : 0) : rnd() * 0.5);
      if (r.kind === 2) this.spark(r.x, r.y, r.z, dx * sp, dy * sp + 3, dz * sp, c, 7, 0.8, 3.2 + rnd() * 1.2, 1.1, 4.2, 0.5);
      else this.spark(r.x, r.y, r.z, dx * sp, dy * sp, dz * sp, c, 10, 0.95, 1.6 + rnd() * 0.9, 1.9, 2.6, r.kind === 0 && i % 4 === 0 ? 1 : 0);
    }
    // the white flash at the heart
    c.set(0xffffff);
    for (let i = 0; i < 6; i++) this.spark(r.x, r.y, r.z, (rnd() - 0.5) * 2, (rnd() - 0.5) * 2, (rnd() - 0.5) * 2, c, 16, 3.2, 0.25, 1, 0);
    this.ctx.synth.boom(r.x, r.y, r.z, r.kind === 2 ? 1.2 : 1, r.kind === 0);
  }

  update(dt: number): void {
    const rnd = this.rnd, c = new THREE.Color();
    for (let i = this.shows.length - 1; i >= 0; i--) {
      const s = this.shows[i];
      s.t += dt;
      if (s.t < s.next) continue;
      s.next = s.t + 0.45 + rnd() * 0.9;
      const a = rnd() * 6.28, lean = 2 + rnd() * 5;
      this.rockets.push({ x: s.x + (rnd() - 0.5) * 0.4, y: s.y, z: s.z + (rnd() - 0.5) * 0.4, vx: Math.cos(a) * lean, vy: 30 + rnd() * 8, vz: Math.sin(a) * lean, fuse: 1.35 + rnd() * 0.45, kind: Math.floor(rnd() * 3) % 3, pal: Math.floor(rnd() * PALETTES.length) % PALETTES.length });
      this.ctx.synth.whistle(s.x, s.y, s.z, 1.3);
      if (--s.left <= 0) this.shows.splice(i, 1);
    }
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.vy -= 9 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; r.fuse -= dt;
      c.set(0xffc27a);
      for (let k = 0; k < 2; k++) this.spark(r.x, r.y, r.z, (rnd() - 0.5) * 1.6 - r.vx * 0.1, -2 - rnd() * 3, (rnd() - 0.5) * 1.6 - r.vz * 0.1, c, 4.5, 0.45, 0.4 + rnd() * 0.35, 1, 3);
      if (r.fuse <= 0) { this.burst(r); this.rockets.splice(i, 1); }
    }
    // the sparks themselves
    let live = 0;
    const { pos, vel, col, base, life, span } = this;
    for (let i = 0; i < MAX; i++) {
      if (life[i] <= 0) continue;
      const k = i * 3;
      life[i] -= dt;
      if (life[i] <= 0) { pos[k + 1] = -9999; col[k] = col[k + 1] = col[k + 2] = 0; continue; }
      live++;
      const d = Math.exp(-this.drag[i] * dt);
      vel[k] *= d; vel[k + 1] = vel[k + 1] * d - this.fall[i] * dt; vel[k + 2] *= d;
      pos[k] += vel[k] * dt; pos[k + 1] += vel[k + 1] * dt; pos[k + 2] += vel[k + 2] * dt;
      const t = life[i] / span[i];
      let f = Math.min(1, t * 2.2);
      f *= f;
      if (this.twinkle[i] > 0 && t < 0.6) f *= rnd() < 0.5 ? 0.15 : 1.5;
      col[k] = base[k] * f; col[k + 1] = base[k + 1] * f; col[k + 2] = base[k + 2] * f;
    }
    if (live || this.live) {
      const g = this.points.geometry;
      g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.attributes.aSize.needsUpdate = true;
    }
    this.live = live;
    (this.points.material as THREE.ShaderMaterial).uniforms.uScale.value = this.ctx.viewHeight() / (2 * Math.tan(THREE.MathUtils.degToRad(this.ctx.camera.fov) / 2));
  }
}
