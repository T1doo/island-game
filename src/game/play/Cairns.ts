import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import { mulberry, type PlayCtx, type Toy } from './kit';

export interface CairnSpot { x: number; z: number }
interface Stone { mesh: THREE.Group; x: number; z: number; y: number; r: number; h: number; vel?: THREE.Vector3; spin?: THREE.Vector3 }
interface Cairn { x: number; y: number; z: number; stones: Stone[]; fallen: Stone[]; fallT: number }

const MAX = 12;
/** radius and height of the six stone models, largest first (see scenery_play.py) */
const SIZES: [number, number][] = [[0.3, 0.23], [0.25, 0.2], [0.21, 0.18], [0.17, 0.16], [0.135, 0.14], [0.105, 0.12]];

/**
 * Stone stacking: at a flat rock with loose stones round it, E picks one up; it sways over the pile and E sets it down
 * where it hangs at that moment. Set them down true and the pile grows; too far off centre and it all comes down.
 */
export class Cairns implements Toy {
  private cairns: Cairn[] = [];
  private at: Cairn | null = null;
  private held: Stone | null = null;
  private swayT = 0;
  private axis = new THREE.Vector2(1, 0);
  private drop = false;
  private rnd = mulberry(4711);

  constructor(private ctx: PlayCtx, spots: CairnSpot[]) {
    for (const s of spots) {
      const y = ctx.world.terrainAt(s.x, s.z), base = ctx.models.spawn('cairnBase');
      base.position.set(s.x, y, s.z); base.rotation.y = this.rnd() * 6.28;
      ctx.group.add(base);
      ctx.world.addCollider(s.x, s.z, 0.5);
      const c: Cairn = { x: s.x, y: y + 0.2, z: s.z, stones: [], fallen: [], fallT: 0 };
      this.cairns.push(c);
      // somebody has been here before: two or three stones already stand
      const n = 2 + Math.floor(this.rnd() * 2);
      for (let i = 0; i < n; i++) this.settle(c, this.make(c, i), (this.rnd() - 0.5) * 0.05, (this.rnd() - 0.5) * 0.05);
    }
  }

  get busy(): boolean { return !!this.at; }

  private top(c: Cairn): number { const s = c.stones[c.stones.length - 1]; return s ? s.y + s.h : c.y; }

  private make(c: Cairn, i: number): Stone {
    const k = Math.min(i, SIZES.length - 1), shrink = i >= SIZES.length ? 0.93 ** (i - SIZES.length + 1) : 1;
    const mesh = this.ctx.models.spawn(`cairnStone${k}`);
    mesh.scale.setScalar(shrink); mesh.rotation.y = this.rnd() * 6.28;
    this.ctx.group.add(mesh);
    return { mesh, x: c.x, z: c.z, y: c.y, r: SIZES[k][0] * shrink, h: SIZES[k][1] * shrink * 0.86 };
  }

  private settle(c: Cairn, s: Stone, dx: number, dz: number): void {
    const below = c.stones[c.stones.length - 1];
    s.x = (below ? below.x : c.x) + dx; s.z = (below ? below.z : c.z) + dz; s.y = this.top(c);
    s.mesh.position.set(s.x, s.y, s.z);
    c.stones.push(s);
  }

  offer(player: Player): Offer | null {
    if (this.at) return null;
    const p = player.pos;
    for (const c of this.cairns) {
      if (Math.hypot(c.x - p.x, c.z - p.z) > 1.7 || Math.abs(p.y - c.y) > 1.5 || c.fallen.length) continue;
      if (c.stones.length >= MAX) return { text: '石堆已经叠到顶了', act: () => this.ctx.notify(`${MAX} 块！再高就够不着了 · 这是个了不起的石堆`) };
      return { text: `叠石头 · 现在 ${c.stones.length} 块`, act: () => this.begin(c) };
    }
    return null;
  }

  private begin(c: Cairn): void {
    const pl = this.ctx.player, d = Math.hypot(c.x - pl.pos.x, c.z - pl.pos.z) || 1;
    // crouch a step from the pile, facing it; the stone sways across the line of sight
    const nx = (pl.pos.x - c.x) / d, nz = (pl.pos.z - c.z) / d;
    pl.startPose('kneel', { x: c.x + nx * 0.95, z: c.z + nz * 0.95, yaw: Math.atan2(-nx, -nz) });
    this.axis.set(nz, -nx);
    this.at = c;
    this.pick();
  }

  private pick(): void {
    const c = this.at!;
    if (c.stones.length >= MAX) { this.held = null; return; }
    this.held = this.make(c, c.stones.length);
    this.swayT = Math.PI * (0.5 + this.rnd());
    this.drop = false;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    const c = this.at;
    if (!c) return;
    if (this.held) { offer('放下石头', () => { this.drop = true; }); hint(`石头晃到正中时按 E 放下 · 已经叠了 ${c.stones.length} 块 · 最高纪录 ${this.ctx.store.get('cairn.best')} 块 · 按移动键离开`); }
    else hint('按移动键离开');
  }

  update(dt: number, time: number, _input: Input | null): void {
    const ctx = this.ctx;
    for (const c of this.cairns) if (c.fallen.length) this.tumble(c, dt);
    const c = this.at;
    if (!c) return;
    if (ctx.player.state !== 'pose') {            // walked off: the stone in hand goes back on the ground
      if (this.held) { this.held.mesh.removeFromParent(); this.held = null; }
      this.at = null;
      return;
    }
    const s = this.held;
    if (!s) return;
    // the higher the pile, the wider and quicker the sway
    const n = c.stones.length, amp = 0.16 + 0.012 * n, rate = 2.1 + 0.28 * n;
    this.swayT += dt * rate;
    const off = Math.sin(this.swayT) * amp, below = c.stones[n - 1];
    const bx = below ? below.x : c.x, bz = below ? below.z : c.z;
    s.mesh.position.set(bx + this.axis.x * off, this.top(c) + 0.32 + 0.02 * Math.sin(time * 5), bz + this.axis.y * off);
    if (!this.drop) return;
    this.drop = false; this.held = null;
    ctx.player.gesture('interact', 0.5);
    this.settle(c, s, this.axis.x * off, this.axis.y * off);
    ctx.synth.clack(s.x, s.y, s.z, 0.8 + 0.5 * (n / MAX), 0.9);
    if (this.stable(c)) {
      const count = c.stones.length, best = ctx.store.get('cairn.best');
      if (count > best) { ctx.store.set('cairn.best', count); if (count >= 5) ctx.notify(`新纪录：${count} 块！`); }
      if (count >= MAX) { ctx.notify(`叠到了 ${MAX} 块，稳稳当当！`); ctx.audio.play('chime', { volume: 0.7 }); }
      this.pick();
    } else {
      ctx.notify(`哗啦，塌了… 这次叠到 ${c.stones.length - 1} 块`);
      this.collapse(c);
      this.at = null;
      ctx.player.gesture('no', 1.0);
    }
  }

  /** Every stone must carry what lies above it: the combined centre of the stones above has to rest well inside it. */
  private stable(c: Cairn): boolean {
    for (let i = 0; i < c.stones.length - 1; i++) {
      let mx = 0, mz = 0, m = 0;
      for (let j = i + 1; j < c.stones.length; j++) { const s = c.stones[j], w = s.r * s.r * s.h; mx += s.x * w; mz += s.z * w; m += w; }
      const s = c.stones[i];
      if (Math.hypot(mx / m - s.x, mz / m - s.z) > s.r * 0.62) return false;
    }
    const first = c.stones[0];
    return !first || Math.hypot(first.x - c.x, first.z - c.z) < 0.34;
  }

  private collapse(c: Cairn): void {
    c.fallen = c.stones; c.stones = []; c.fallT = 0;
    c.fallen.forEach((s, i) => {
      const a = Math.random() * 6.28, sp = 0.8 + Math.random() * 1.6 + i * 0.12;
      s.vel = new THREE.Vector3(Math.cos(a) * sp, 0.6 + Math.random() * 1.2, Math.sin(a) * sp);
      s.spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(9);
    });
    for (let i = 0; i < 4; i++) setTimeout(() => this.ctx.synth.clack(c.x, c.y, c.z, 0.6 + Math.random() * 0.6, 0.8), 120 + i * 110 + Math.random() * 60);
  }

  private tumble(c: Cairn, dt: number): void {
    const w = this.ctx.world;
    c.fallT += dt;
    for (const s of c.fallen) {
      const v = s.vel!, m = s.mesh;
      v.y -= 14 * dt;
      m.position.addScaledVector(v, dt);
      const g = w.terrainAt(m.position.x, m.position.z);
      if (m.position.y < g) { m.position.y = g; v.y *= -0.25; v.x *= 0.6; v.z *= 0.6; s.spin!.multiplyScalar(0.5); }
      m.rotation.x += s.spin!.x * dt; m.rotation.y += s.spin!.y * dt; m.rotation.z += s.spin!.z * dt;
      if (c.fallT > 3.2) m.scale.multiplyScalar(Math.exp(-dt * 4));
    }
    if (c.fallT > 4.2) {
      for (const s of c.fallen) s.mesh.removeFromParent();
      c.fallen = [];
      this.settle(c, this.make(c, 0), 0, 0);          // one stone is left to start again from
    }
  }
}
