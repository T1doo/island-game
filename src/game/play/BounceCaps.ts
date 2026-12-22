import * as THREE from 'three';
import type { Input } from '../../core/Input';
import { Mushrooms, type Giant } from '../../world/Mushrooms';
import { mulberry, type PlayCtx, type Toy } from './kit';

/** One note for each cap, low to high (C major without its half steps). */
const NOTES = [261.6, 293.7, 329.6, 392, 440, 523.3, 659.3];
const FALL = 22;                        // the player's weight (Player.ts)
const LEAST = 4.2, TOP = 12.6;          // m/s: a softer landing just lands; nobody is thrown higher than this
const RISE = 7, PUFF = 70;              // seconds a spore drifts, and spores thrown up by a landing
const OPEN = 16;                        // seconds the whole forest stays lit after all seven

/**
 * The giant mushrooms of the hollow: come down on a cap and it throws you up again, higher with the jump key held. Each
 * has its note, sends a ring of light through the forest and puffs out spores. All seven in turn, lowest first, without
 * touching the ground, and every mushroom on the island's west side lights up. Spores also rise from the small ones at night.
 */
export class BounceCaps implements Toy {
  private sag: { k: number; v: number }[];
  private hop = -1; private next = 0; private glow = 0; private told = false; private pressed = -9; private now = 0;
  private spores: THREE.Points;
  private u = { uTime: { value: 0 }, uNight: { value: 0 }, uScale: { value: 600 }, uPuff: { value: new THREE.Vector4(0, -99, 0, 99) }, uPuffTint: { value: new THREE.Color() }, uPuffR: { value: 1 } };

  constructor(private ctx: PlayCtx, private shrooms: Mushrooms) {
    this.sag = shrooms.giants.map(() => ({ k: 1, v: 0 }));
    ctx.player.springy = (speed) => this.land(speed);
    const rnd = mulberry(88), pos: number[] = [], col: number[] = [], seed: number[] = [], T = shrooms.tufts;
    for (let i = 0; i < T.length; i += 6) for (let k = 0; k < 3; k++) { pos.push(T[i] + (rnd() - 0.5) * 0.7, T[i + 1], T[i + 2] + (rnd() - 0.5) * 0.7); col.push(T[i + 3], T[i + 4], T[i + 5]); seed.push(rnd(), rnd(), 0); }
    for (const g of shrooms.giants) for (let k = 0; k < 9; k++) { const a = rnd() * 6.283, r = g.r * (0.4 + 0.6 * rnd()); pos.push(g.x + Math.cos(a) * r, g.y + g.top - 0.5, g.z + Math.sin(a) * r); col.push(g.tint.r, g.tint.g, g.tint.b); seed.push(rnd(), rnd(), 0); }
    for (let k = 0; k < PUFF; k++) { const a = rnd() * 6.283; pos.push(Math.cos(a), rnd(), Math.sin(a)); col.push(1, 1, 1); seed.push(rnd(), rnd(), 1); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 3));
    this.spores = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: /* glsl */ `
        attribute vec3 seed; uniform float uTime; uniform float uNight; uniform float uScale; uniform vec4 uPuff; uniform vec3 uPuffTint; uniform float uPuffR; varying vec3 vColor;
        void main() {
          vec3 p; float on, size = 0.055 + 0.05 * seed.y;
          if (seed.z > 0.5) {
            // thrown out from under the rim, then hanging in the air
            float t = uPuff.w, go = 1.0 - exp(-t * (1.6 + seed.x));
            p = uPuff.xyz + vec3(position.x, 0.0, position.z) * uPuffR * (0.95 + go * (0.5 + 0.9 * seed.x)) + vec3(0.0, go * (0.2 + 1.5 * position.y) - 0.05 * t * t, 0.0);
            on = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.9, 2.2 + seed.x, t)) * (0.35 + 0.65 * uNight); vColor = uPuffTint; size *= 1.25;
          } else {
            float t = fract(uTime / ${RISE.toFixed(1)} * (0.7 + 0.6 * seed.x) + seed.y), k = t * 6.283;
            p = position + vec3(sin(k + seed.x * 9.0) * 0.35, t * (0.9 + 1.1 * seed.x), cos(k * 0.8 + seed.y * 9.0) * 0.35);
            on = smoothstep(0.0, 0.2, t) * (1.0 - smoothstep(0.55, 1.0, t)) * uNight; vColor = color;
          }
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float d = -mv.z;
          gl_Position = projectionMatrix * mv;
          on *= (1.0 - smoothstep(26.0, 40.0, d)) * smoothstep(0.4, 1.4, d);
          gl_PointSize = on < 0.01 ? 0.0 : clamp(size * uScale / max(d, 0.3), 1.5, 40.0);
          vColor *= on;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() {
          float d = clamp(1.0 - length(gl_PointCoord - 0.5) * 2.0, 0.0, 1.0);
          gl_FragColor = vec4(vColor * (d * d * 0.35 + pow(d, 8.0) * 0.9), 1.0);
        }`,
      vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false,
    }));
    this.spores.frustumCulled = false; this.spores.renderOrder = 12;
    ctx.group.add(this.spores);
  }

  private under(p: THREE.Vector3): number {
    return this.shrooms.giants.findIndex((g: Giant) => Math.hypot(g.x - p.x, g.z - p.z) < g.r + 0.12 && p.y > g.y + g.top - 0.75 && p.y < g.y + g.top + 0.3);
  }

  /** The player comes down at this speed: how fast the cap throws them up again (0: it does not). */
  private land(speed: number): number {
    const p = this.ctx.player.pos, i = this.under(p);
    if (i < 0) return 0;
    const g = this.shrooms.giants[i], push = this.ctx.input.down('Space') || this.now - this.pressed < 0.3;
    if (speed < 2) return 0;
    const up = push ? Math.min(TOP, Math.max(9.2, speed * 0.98 + 1.5)) : speed * 0.8, hit = Math.min(1, speed / 11);
    this.sag[i].v = -2.2 - 3.4 * hit;
    if (up < LEAST) return 0;
    const f = NOTES[i], y = g.y + g.top;
    this.ctx.synth.spring(g.x, y, g.z, 0.25 + 0.3 * hit);
    this.ctx.synth.phrase(g.x, y, g.z, [{ at: 0, f, v: 0.55, d: 1.1, wave: 'sine' }, { at: 0, f: f * 2, v: 0.2, d: 0.7, wave: 'sine' }, { at: 0, f: f * 4, v: 0.1, d: 0.16, wave: 'sine' }, { at: 0.02, f: f * 1.004, v: 0.22, d: 1.5, wave: 'sine', soft: true }], 0.8 + 0.4 * hit);
    this.shrooms.ripple(g.x, g.z, 0.7 + 0.8 * hit);
    this.u.uPuff.value.set(g.x, y - 0.45, g.z, 0); this.u.uPuffTint.value.copy(g.tint); this.u.uPuffR.value = g.r;
    if (!this.told) { this.told = true; this.ctx.notify('蘑菇伞弹力十足，按住跳跃弹得更高；试试从最矮的一朵依次跳到最高的'); }
    this.hop = i;
    if (i === this.next) { if (++this.next === NOTES.length) this.all(); }
    else if (i !== this.next - 1) this.next = i === 0 ? 1 : 0;
    return up;
  }

  /**
   * From cap to cap: whoever steers towards a neighbour is carried so far that they come down on it, and whoever lets go
   * of the keys comes down on the cap below. Steering away from the ring is left alone.
   */
  private steer(dt: number): void {
    const { pos: p, vel: v, wish } = this.ctx.player, w = Math.hypot(wish.x, wish.z);
    let to: Giant | null = null, best = w > 0.2 ? 0.72 : -1.3;
    for (const g of this.shrooms.giants) {
      const dx = g.x - p.x, dz = g.z - p.z, d = Math.hypot(dx, dz), top = g.y + g.top;
      if (v.y * v.y / (2 * FALL) + p.y < top + 0.1 && v.y > 0 || v.y <= 0 && p.y < top) continue;       // too high to reach on this jump
      const fit = w > 0.2 ? (d < 0.5 ? 0.73 : d < 5.6 ? (dx * wish.x + dz * wish.z) / d / w : -1) : -d;
      if (fit > best) { best = fit; to = g; }
    }
    if (!to) return;
    const drop = p.y - to.y - to.top, t = Math.max(0.08, (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * FALL * drop))) / FALL), k = 1 - Math.exp(-dt * 11), fast = 7.5;
    let vx = (to.x - p.x) / t, vz = (to.z - p.z) / t; const l = Math.hypot(vx, vz);
    if (l > fast) { vx *= fast / l; vz *= fast / l; }
    v.x += (vx - v.x) * k; v.z += (vz - v.z) * k;
  }

  /** All seven, one after the other. */
  private all(): void {
    const g = this.shrooms.giants[6], first = this.ctx.store.add('caps.all', 1) === 1;
    this.next = 0; this.glow = OPEN;
    this.ctx.synth.phrase(g.x, g.y + g.top, g.z, [0, 2, 4, 5, 6].map((n, k) => ({ at: 0.25 + k * 0.13, f: NOTES[n] * 2, v: 0.32, d: 1.6, wave: 'sine' as const })), 1.2);
    this.shrooms.ripple(g.x, g.z, 2.4);
    this.ctx.notify(first ? '七个音连成了一首歌，整片林子的蘑菇都亮了！' : '又是一首完整的蘑菇歌，林子亮起来了！');
  }

  update(dt: number, time: number, input: Input | null): void {
    const { player: pl, camera, viewHeight, hour } = this.ctx, p = pl.pos;
    this.now = time;
    if (input?.hit('Space')) this.pressed = time;
    // back on the ground: the tune begins anew
    if (this.next && pl.state !== 'air' && this.under(p) < 0) this.next = 0;
    if (pl.state !== 'air' || pl.gliding) this.hop = -1;
    if (this.hop >= 0) this.steer(dt);
    this.glow = Math.max(0, this.glow - dt);
    this.sag.forEach((s, i) => {
      if (s.k === 1 && s.v === 0) return;
      // a stiff spring that soon comes to rest
      for (let n = 0; n < 2; n++) { s.v += ((1 - s.k) * 190 - s.v * 7.5) * dt / 2; s.k = Math.min(1.14, Math.max(0.72, s.k + s.v * dt / 2)); }
      if (Math.abs(1 - s.k) < 0.002 && Math.abs(s.v) < 0.02) { s.k = 1; s.v = 0; }
      this.shrooms.squash(i, s.k);
    });
    const u = this.u, night = Math.max(Mushrooms.night(hour()), Math.min(1, this.glow / 3));
    u.uTime.value = time; u.uNight.value = night; u.uPuff.value.w += dt;
    u.uScale.value = viewHeight() / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    this.spores.visible = night > 0.004 || u.uPuff.value.w < 4;
    this.boost = Math.min(1, this.glow / 3) * 1.5;
  }
  /** light to give all mushrooms, whatever the hour */
  boost = 0;
}
