import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Spot } from '../../world/Beaches';
import { seat, smooth, type PlayCtx } from '../play/kit';
import { Flock, local, pose, stick, type BeachToy, type Near } from './kit';

const MAT = 0.5, R = 1.42;             // height and radius of the mat
const G = 13;                          // a little lighter than walking about: more time in the air
const IDLE = 3.4, TOP = 9.4;           // m/s off the mat when nobody pushes, and at the very best
const PRESS = 0.36;                    // seconds the mat takes to give and throw back
const TURN = 0.74;                     // seconds for a somersault
const MIDDLE = 0.88;                   // the body turns about its middle, this far above the feet
const M = new THREE.Matrix4();

/**
 * The sand trampoline. It bounces by itself; the jump key at the moment of landing pushes off harder, forwards or
 * back in the air turns a somersault, and coming down half way round is a flop.
 */
export class Trampoline implements BeachToy {
  private mats: Flock;
  private on = -1;
  private y = 0; private v = 0;        // feet above the mat, and their speed
  private press = -1;                  // seconds into the mat, or -1 in the air
  private hit = 0;                     // speed it was hit with
  private pushAt = -9;                 // when the jump key was last pressed
  private turn = 0; private spin = 0; private flips = 0; private run = 0;
  private flop = 0;
  private x = 0; private z = 0; private yaw = 0;
  private apex = 0;
  private record = 0;                  // a new best during this turn, told at the end of it
  private sag: number[];

  constructor(private ctx: PlayCtx, private spots: Spot[]) {
    this.mats = new Flock(ctx, 'trampMat', spots, undefined, 220, 2);
    this.sag = spots.map(() => 0);
    spots.forEach((_, i) => this.mat(i, 0.045));
  }

  get ride(): string { return this.on >= 0 ? 'trampoline' : ''; }

  private mat(i: number, deep: number): void { const s = this.spots[i]; this.mats.set(i, pose(M, s.x, s.y + MAT, s.z, 0, 0, 0, 1, Math.max(0.02, deep), 1)); }

  near(player: Player): Near | null {
    const p = player.pos;
    for (let i = 0; i < this.spots.length; i++) {
      const s = this.spots[i], d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d < 2.9 && Math.abs(p.y - s.y) < 1) return { d: Math.max(0, d - 1.7), text: '跳上蹦床', act: () => this.begin(i, IDLE + 0.6) };
    }
    return null;
  }

  private begin(i: number, v: number, fall = false): void {
    const pl = this.ctx.player, s = this.spots[i], p = pl.pos;
    if (pl.state === 'air') pl.state = 'ground';
    const d = Math.hypot(p.x - s.x, p.z - s.z), k = fall ? Math.min(1, 0.9 / (d || 1)) : 0;
    this.x = s.x + (p.x - s.x) * k; this.z = s.z + (p.z - s.z) * k; this.yaw = pl.yaw;
    pl.startPose('jump', { x: this.x, z: this.z, y: s.y + MAT, yaw: this.yaw, lock: true });
    if (pl.state !== 'pose') return;
    this.on = i; this.y = 0; this.turn = this.spin = this.flips = this.run = 0; this.flop = 0; this.apex = 0; this.record = 0;
    if (fall) { this.hit = v; this.press = 0; } else { this.v = v; this.press = -1; this.ctx.synth.spring(s.x, s.y + MAT, s.z, 0.5); }
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.on < 0) return;
    const best = this.ctx.store.get('beach.bounce'), now = this.apex > 0.2 ? `这一跳 ${this.apex.toFixed(1)} 米 · ` : '';
    hint(`${now}${best ? `最高 ${best.toFixed(1)} 米 · ` : ''}空格 落垫时用力蹬 · W S 空翻 · A D 转身 · 按 E 下来`);
    offer('从蹦床上下来', () => this.leave());
  }

  private leave(): void {
    const s = this.spots[this.on], pl = this.ctx.player;
    this.on = -1;
    const [x, z] = local(s.x, s.z, 0, 0, 2.75);
    pl.endPose(x, z);
    if (this.record > 1.4) this.ctx.notify(`蹦床新纪录：${this.record.toFixed(1)} 米`);
  }

  private land(): void {
    const s = this.spots[this.on], pl = this.ctx.player, st = this.ctx.store;
    const over = Math.abs(Math.atan2(Math.sin(this.turn), Math.cos(this.turn)));
    this.press = 0; this.hit = -this.v; this.y = 0;
    this.ctx.synth.spring(s.x, s.y + MAT, s.z, Math.min(1, this.hit / 8));
    if (over > 0.95) {
      this.flop = 0.5; this.run = 0; this.hit *= 0.45;
      pl.poseSwap('lie'); this.ctx.notify('哎呀，没翻过来！再跳高一点就够时间了');
    } else {
      if (this.flips) {
        this.run += this.flips;
        const total = st.add('beach.flips', this.flips);
        this.ctx.notify(this.run >= 3 ? `连续 ${this.run} 个空翻！` : this.flips > 1 ? `一跳 ${this.flips} 周空翻！` : total === 1 ? '第一个空翻，漂亮！' : '空翻，站稳了！');
        if (this.run >= 3) this.ctx.audio.play('chime', { volume: 0.4 });
      } else this.run = 0;
      if (this.apex > st.get('beach.bounce') + 0.05) { st.set('beach.bounce', this.apex); this.record = this.apex; }
    }
    this.flips = 0; this.turn = 0; this.spin = 0;
  }

  update(dt: number, time: number, input: Input | null): void {
    this.mats.cull(this.ctx.camera.position);
    const pl = this.ctx.player, p = pl.pos;
    if (this.on >= 0 && (pl.state !== 'pose' || !pl.poseLock)) this.on = -1;
    for (let i = 0; i < this.spots.length; i++) if (i !== this.on && this.sag[i] !== 0) {
      // the mat swings out after the last jump
      this.sag[i] = Math.abs(this.sag[i]) < 0.01 ? 0 : this.sag[i] * Math.exp(-dt * 5);
      this.mat(i, 0.045 + Math.abs(this.sag[i] * Math.cos(time * 17)));
    }
    if (this.on < 0) {
      // walked or jumped on to it
      if (pl.state !== 'ground' && pl.state !== 'air') return;
      for (let i = 0; i < this.spots.length; i++) {
        const s = this.spots[i];
        if (Math.hypot(p.x - s.x, p.z - s.z) < R && p.y < s.y + MAT + 0.04 && p.y > s.y - 1.2 && pl.vel.y <= 0.1) { this.begin(i, Math.min(TOP, Math.max(IDLE, -pl.vel.y)), true); return; }
      }
      return;
    }
    const s = this.spots[this.on], k = stick(input);
    if (input?.hit('Space')) this.pushAt = time;
    let feet = 0;
    if (this.press >= 0) {
      // in the mat: down and up again in one half swing; feet and mat move together
      this.press += dt;
      const u = Math.min(1, this.press / PRESS), deep = Math.min(0.42, this.hit * PRESS / Math.PI * 0.42);
      feet = -deep * Math.sin(Math.PI * u);
      this.sag[this.on] = -feet;
      if (this.flop > 0) this.flop -= dt; else pl.poseSwap(u > 0.1 && u < 0.8 ? 'crouch' : 'jump');
      if (u >= 1) {
        const late = this.pushAt - (time - PRESS / 2), good = 1 - smooth(0.12, 0.42, Math.abs(late));      // best pressed as the mat is deepest
        this.v = Math.min(TOP, Math.max(IDLE, this.hit * 0.9) + good * 2.1);
        this.apex = this.v * this.v / 2 / G; this.press = -1; this.y = 0; this.pushAt = -9;
        if (good > 0.5) this.ctx.audio.playAt('whoosh', this.x, s.y + 1, this.z, 0.3 * good, 4, 30);
        pl.poseSwap('jump');
      }
    } else {
      this.v -= G * dt; this.y += this.v * dt;
      feet = Math.max(0, this.y);
      this.sag[this.on] *= Math.exp(-dt * 6);
      // somersaults: one push of the stick is one turn, as long as there is time for it
      if (this.spin === 0 && Math.abs(k.y) > 0.5 && this.apex > 0.55 && this.y > 0.12) { this.spin = Math.sign(k.y); this.turn = 0; pl.poseSwap('surfTuck'); this.ctx.audio.playAt('whoosh', this.x, s.y + 1.5, this.z, 0.25, 4, 30); }
      if (this.spin !== 0) {
        this.turn += this.spin * dt * Math.PI * 2 / TURN;
        if (Math.abs(this.turn) >= Math.PI * 2) { this.turn = 0; this.spin = 0; this.flips++; pl.poseSwap('jump'); }
      }
      if (this.y <= 0 && this.v < 0) { this.land(); feet = 0; }
    }
    this.yaw -= k.x * dt * 3.2;
    // whoever lands off the middle is carried back to it
    this.x += (s.x - this.x) * (1 - Math.exp(-dt * 1.5)); this.z += (s.z - this.z) * (1 - Math.exp(-dt * 1.5));
    this.mat(this.on, 0.045 + Math.max(0, this.sag[this.on]));
    const base = s.y + MAT - 0.03 + feet, t = this.turn, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    if (this.flop > 0) seat(pl, this.x, base + 0.06, this.z, this.yaw);
    else seat(pl, this.x - fx * Math.sin(t) * MIDDLE, base + MIDDLE - Math.cos(t) * MIDDLE, this.z - fz * Math.sin(t) * MIDDLE, this.yaw, t);
    pl.pos.set(this.x, base, this.z);           // what the camera follows does not turn over with the body
  }
}
