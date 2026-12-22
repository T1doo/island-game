import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { NorthSpots } from '../../world/NorthFace';
import type { Offer } from '../Interact';
import { seat, smooth, type PlayCtx, type Toy } from '../play/kit';

const P = new THREE.Vector3();
const SPEED = 5.5;

/** The basket that is wound up and down the cliff on two cables. It can be called from either station with the bell cord. */
export class Basket implements Toy {
  private basket: THREE.Group;
  /** 0 on the beach, 1 at the rim */
  private at = 0; private goal = 0; private speed = 0;
  private riding = false; private wait = 0; private ticked = 0; private sway = 0;
  private length: number;

  constructor(private ctx: PlayCtx, private spot: NorthSpots['lift']) {
    this.basket = ctx.models.spawn('cliffBasket');
    ctx.group.add(this.basket);
    this.length = spot.low.distanceTo(spot.high);
    this.place();
  }

  get busy(): boolean { return this.riding; }

  private place(): void {
    liftPoint(this.spot, this.at, P);
    this.basket.position.copy(P);
    this.basket.rotation.set(this.sway * 0.02, 0, this.sway * 0.013);
  }

  offer(player: Player): Offer | null {
    const p = player.pos;
    for (const top of [0, 1]) {
      const s = top ? this.spot.highStep : this.spot.lowStep;
      if (Math.hypot(p.x - s.x, p.z - s.z) > 1.7 || Math.abs(p.y - s.y) > 1.1) continue;
      if (Math.abs(this.at - top) < 0.004 && this.speed === 0) return { text: top ? '坐吊篮下到海滩' : '坐吊篮上崖顶', act: () => this.board(1 - top) };
      if (this.goal !== top || this.speed === 0) return { text: '拉铃叫吊篮', knob: true, at: top ? this.spot.highCord : this.spot.lowCord, act: () => { this.goal = top; this.wait = 0.5; this.ctx.synth.bell(this.spot.lowCord.x, s.y + 2.3, s.z, 3.4, 0.35); } };
      return { text: '吊篮正在过来', at: null, act: () => undefined };
    }
    return null;
  }

  private board(goal: number): void {
    this.riding = true; this.goal = goal; this.wait = 0.9;
    liftPoint(this.spot, this.at, P);
    this.ctx.player.startPose('idle', { x: P.x, y: P.y, z: P.z + 0.1, yaw: Math.PI, lock: true });
    this.ctx.synth.bell(P.x, P.y + 2, P.z, 3.4, 0.35);
  }

  overlay(_offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.riding) return;
    hint(`吊篮${this.goal ? '上升' : '下降'}中 · 离地 ${Math.round(this.at * (this.spot.high.y - this.spot.low.y))} 米 · 空格 摇铃`);
  }

  update(dt: number, time: number, input: Input | null): void {
    const pl = this.ctx.player;
    if (this.riding && (pl.state !== 'pose' || !pl.poseLock)) this.riding = false;
    this.wait = Math.max(0, this.wait - dt);
    const d = (this.goal - this.at) * this.length;
    if (Math.abs(d) > 0.01 && this.wait === 0) {
      // the winch starts and stops gently; empty it runs faster
      const max = (this.riding ? 1 : 1.8) * SPEED, want = Math.sign(d) * Math.min(max, Math.sqrt(2 * 1.6 * Math.abs(d)) + 0.12);
      this.speed += THREE.MathUtils.clamp(want - this.speed, -4 * dt, 1.8 * dt * (Math.abs(want) > Math.abs(this.speed) ? 1 : 3));
      if (Math.sign(this.speed) !== Math.sign(d)) this.speed += Math.sign(d) * 2 * dt;
      const step = this.speed * dt;
      if (Math.abs(step) >= Math.abs(d)) { this.at = this.goal; this.speed = 0; } else this.at += step / this.length;
      this.ticked += Math.abs(step);
      if (this.ticked > 1.1) { this.ticked = 0; liftPoint(this.spot, this.at, P); this.ctx.synth.clack(P.x, P.y + 2.9, P.z, 0.9, 0.16); }
    } else if (Math.abs(d) <= 0.01 && this.goal !== this.at) { this.at = this.goal; this.speed = 0; }
    const moving = Math.min(1, Math.abs(this.speed) / 3) * (0.35 + 0.65 * smooth(0, 0.1, Math.min(this.at, 1 - this.at)));
    this.sway = moving * (Math.sin(time * 1.3) + 0.5 * Math.sin(time * 2.1 + 1));
    this.place();
    if (!this.riding) return;
    if (input?.hit('Space')) { this.sway += 0.5; this.ctx.synth.bell(this.basket.position.x, this.basket.position.y + 2.5, this.basket.position.z, 3.4, 0.4); }
    const b = this.basket;
    seat(pl, b.position.x, b.position.y, b.position.z + 0.1, Math.PI, -b.rotation.x, -b.rotation.z);
    if (this.at === this.goal && this.speed === 0) {
      this.riding = false;
      const s = this.at ? this.spot.highStep : this.spot.lowStep;
      pl.endPose(s.x, s.z, s.y);
    }
  }
}

/** Where the basket's floor is, `t` of the way up: the cables hang clear of the rock with the belly their weight gives them. */
export function liftPoint(s: NorthSpots['lift'], t: number, out: THREE.Vector3): THREE.Vector3 {
  out.copy(s.low).lerp(s.high, t); out.z -= s.belly * 4 * t * (1 - t);
  return out;
}
