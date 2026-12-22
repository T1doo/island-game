import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { seat, type PlayCtx } from '../play/kit';
import { stick, type BeachToy, type Near } from './kit';

interface FloatSpot { kind: string; x: number; y: number; z: number; yaw: number; tint: number }
interface Float { spot: FloatSpot; mesh: THREE.Group; x: number; y: number; z: number; yaw: number; speed: number; turn: number; dip: number; phase: number; away: number }

const SEAT_Y = 0.26, SEAT_Z = -0.33;   // where one sits on the flamingo, in its own axes
const RANGE = 45;                      // as far as it goes from where it is moored

/** Big inflatables that bob in the shallows: climb on, drift, paddle a little with the hands. */
export class Floats implements BeachToy {
  private all: Float[];
  private on: Float | null = null;
  private stroke = 0;

  constructor(private ctx: PlayCtx, spots: FloatSpot[]) {
    this.all = spots.map((s) => {
      const mesh = ctx.models.spawn(s.kind, s.tint);
      ctx.group.add(mesh);
      return { spot: s, mesh, x: s.x, y: 0, z: s.z, yaw: s.yaw, speed: 0, turn: 0, dip: 0, phase: s.x, away: 0 };
    });
  }

  get ride(): string { return this.on ? 'float' : ''; }

  private find(player: Player): { f: Float; d: number } | null {
    const p = player.pos;
    for (const f of this.all) { const d = Math.hypot(f.x - p.x, f.z - p.z); if (d < 1.9 && Math.abs(p.y - f.y) < 1.8) return { f, d }; }
    return null;
  }

  near(player: Player): Near | null {
    const n = this.on ? null : this.find(player);
    return n && { d: n.d * 0.6, text: '坐上火烈鸟', act: () => this.board(n.f) };
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    const pl = this.ctx.player;
    if (this.on) { hint('随浪漂着 · W S 用手划水 · A D 转向 · 按 E 下水'); offer('从火烈鸟上下来', () => this.leave()); return; }
    if (pl.state !== 'swim') return;
    const n = this.find(pl);
    if (n) offer('坐上火烈鸟', () => this.board(n.f));
  }

  private board(f: Float): void {
    const pl = this.ctx.player;
    if (pl.state === 'swim') { pl.state = 'ground'; pl.dive = 0; }
    pl.startPose('chair', { x: f.x, z: f.z, y: f.y, yaw: f.yaw, lock: true });
    if (pl.state !== 'pose') return;
    this.on = f; f.dip = 0.16; this.stroke = 0;
    this.ctx.audio.playAt('splash_small', f.x, f.y, f.z, 0.7, 4, 40);
    this.ctx.synth.creak(f.x, f.y, f.z, 2.4, 0.6);          // rubber on wet skin
  }

  private leave(): void {
    const f = this.on, pl = this.ctx.player;
    if (!f) return;
    this.on = null; f.away = 0;
    pl.endPose(f.x + Math.cos(f.yaw) * 1.05, f.z - Math.sin(f.yaw) * 1.05);
    this.ctx.audio.playAt('splash_mid', pl.pos.x, f.y, pl.pos.z, 0.6, 5, 50);
  }

  private free(x: number, z: number, f: Float): boolean {
    return -this.ctx.world.terrainAt(x, z) > 0.36 && Math.hypot(x - f.spot.x, z - f.spot.z) < RANGE;
  }

  update(dt: number, time: number, input: Input | null): void {
    const pl = this.ctx.player, w = this.ctx.world, cam = this.ctx.camera.position;
    if (this.on && (pl.state !== 'pose' || !pl.poseLock)) this.on = null;
    for (const f of this.all) {
      const ridden = f === this.on, far = Math.hypot(f.x - cam.x, f.z - cam.z);
      f.mesh.visible = far < 260;
      if (!ridden && far > 200) continue;
      if (ridden && input?.hit('Space')) { this.leave(); continue; }
      const k = ridden ? stick(input) : { x: 0, y: 0 };
      let push = k.y * (k.y < 0 ? 0.6 : 1.15);
      if (!ridden) {
        // left alone it drifts back to where it was
        f.away += dt;
        const dx = f.spot.x - f.x, dz = f.spot.z - f.z, d = Math.hypot(dx, dz);
        if (f.away > 12 && d > 1.5) { const want = Math.atan2(dx, dz); f.turn += (THREE.MathUtils.clamp(Math.atan2(Math.sin(want - f.yaw), Math.cos(want - f.yaw)), -0.5, 0.5) - f.turn) * dt; push = 0.5; }
      }
      f.speed += (push - f.speed) * (1 - Math.exp(-dt * 0.9));
      f.turn += (-k.x * 0.8 + 0.05 * Math.sin(time * 0.3 + f.phase) - f.turn) * (1 - Math.exp(-dt * 1.6));
      f.yaw += f.turn * dt;
      // the waves nudge it about
      const nx = f.x + (Math.sin(f.yaw) * f.speed + 0.07 * Math.sin(time * 0.5 + f.phase)) * dt, nz = f.z + (Math.cos(f.yaw) * f.speed + 0.07 * Math.cos(time * 0.4 + f.phase)) * dt;
      if (this.free(nx, nz, f)) { f.x = nx; f.z = nz; }
      else if (this.free(nx, f.z, f)) f.x = nx; else if (this.free(f.x, nz, f)) f.z = nz; else f.speed *= Math.exp(-dt * 5);
      const h = (dx: number, dz: number) => w.waterAt(f.x + dx, f.z + dz, time);
      const level = Math.max(-0.4, h(0, 0)), sn = Math.sin(f.yaw) * 0.6, cs = Math.cos(f.yaw) * 0.6;
      const pitch = Math.atan2(h(-sn, -cs) - h(sn, cs), 1.2), roll = Math.atan2(h(cs, -sn) - h(-cs, sn), 1.2);
      f.dip += ((ridden ? 0.09 : 0) - f.dip) * (1 - Math.exp(-dt * 4));
      const y = level - f.dip + 0.02 * Math.sin(time * 1.9 + f.phase);
      f.y += (y - f.y) * (1 - Math.exp(-dt * 7));
      f.mesh.position.set(f.x, f.y, f.z);
      f.mesh.rotation.set(THREE.MathUtils.clamp(pitch, -0.3, 0.3) * 0.8, f.yaw, THREE.MathUtils.clamp(roll, -0.3, 0.3) * 0.8 - f.turn * 0.12, 'YXZ');
      if (!ridden) continue;
      if (Math.abs(k.x) + Math.abs(k.y) > 0.2) { this.stroke -= dt; if (this.stroke <= 0) { this.stroke = 0.75; this.ctx.synth.swash(f.x, f.y, f.z, 0.6); } }
      // hips on the back of the ring, shins through the hole
      const height = pl.character.height, back = SEAT_Z + 0.2 * height;
      seat(pl, f.x + Math.sin(f.yaw) * back, f.y + SEAT_Y - 0.285 * height, f.z + Math.cos(f.yaw) * back, f.yaw, f.mesh.rotation.x, f.mesh.rotation.z);
    }
  }
}
