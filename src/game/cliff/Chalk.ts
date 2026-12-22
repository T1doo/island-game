import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from '../play/kit';
import { Walkup } from '../play/walkup';
import { Puffs } from '../vehicles/fx';

/** how long chalked hands grip better, seconds */
const LASTS = 120, GRIP = 1.25;
/** how far from the tub one stands; both hands go in for `DIP` seconds, then they are clapped */
const STAND = 0.52, DIP = 1.5, CLAP = 1.5;
const V = new THREE.Vector3(), N = new THREE.Vector3(), H = new THREE.Vector3();

/** The tub of chalk in the climbers' shelter: rub the hands in it, clap off what is too much, and the rock goes by faster for a while. */
export class Chalk implements Toy {
  private walk: Walkup;
  private puffs = new Puffs();
  /** seconds into the dusting, below 0 when nobody is at it */
  private t = -1; private left = 0; private claps = 0; private step = 0;

  constructor(private ctx: PlayCtx, private tub: { x: number; y: number; z: number; yaw: number }) {
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
    this.puffs.points.visible = false;
    ctx.group.add(this.puffs.points);
  }

  get busy(): boolean { return this.t >= 0 && this.t < DIP; }

  offer(player: Player): Offer | null {
    const s = this.tub;
    if (this.t >= 0 || this.walk.busy || Math.hypot(player.pos.x - s.x, player.pos.z - s.z) > 1.25 || Math.abs(player.pos.y + 0.74 - s.y) > 0.4) return null;
    return {
      text: '给手上抹镁粉', act: () => this.walk.start({ x: s.x - Math.sin(s.yaw) * STAND, z: s.z - Math.cos(s.yaw) * STAND, yaw: s.yaw }, () => {
        player.startPose('drumming', { y: player.pos.y, yaw: s.yaw, lock: true });
        this.ctx.face(s.yaw, player.character.headless ? 1.0 : 0.35, 0.7);      // (their own eyes look down into the tub)
        this.t = 0; this.claps = 0;
      }),
    };
  }

  private cloud(p: THREE.Vector3, n: number, wide: number, size: number, alpha: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, v = wide * (0.4 + Math.random());
      this.puffs.emit(p.x, p.y, p.z, Math.cos(a) * v, 0.05 + Math.random() * wide * 0.8, Math.sin(a) * v, size * (0.6 + Math.random() * 0.8), 0.22, 0.7 + Math.random() * 0.8, 0.9, 0.89, 0.86, alpha, 2.6, -0.12);
    }
  }

  update(dt: number): void {
    const pl = this.ctx.player, c = pl.character, s = this.tub;
    this.walk.update(dt);
    if (this.t >= 0) {
      const was = this.t;
      this.t += dt;
      if (this.t < DIP) {
        if (pl.posing !== 'drumming') { this.t = -1; return; }
        // both hands in the heap, rubbing against each other
        const w = THREE.MathUtils.smoothstep(this.t, 0, 0.35) * (1 - THREE.MathUtils.smoothstep(this.t, DIP - 0.3, DIP)), fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), rub = Math.sin(this.t * 13) * 0.035;
        c.bow(0.3 * w);
        for (const side of ['L', 'R'] as const) {
          const k = side === 'L' ? 1 : -1;
          V.set(s.x - fx * 0.05 + fz * k * 0.06 + fx * rub * k, s.y + 0.055, s.z - fz * 0.05 - fx * k * 0.06 + fz * rub * k);
          c.reach(side, V, { palm: true, weight: w, bend: N.set(fz * k * 0.7, -1, -fx * k * 0.7) });
          c.fingers(side, 0.35, w);
        }
        if (Math.floor(this.t * 5) !== Math.floor(was * 5) && w > 0.7) this.cloud(V.set(s.x, s.y + 0.08, s.z), 2, 0.1, 0.07, 0.3);
      } else {
        if (was < DIP) { pl.endPose(); pl.gesture('e_clap', CLAP); this.left = LASTS; pl.chalk = GRIP; this.ctx.notify('手上有镁粉了，两分钟里爬岩石更快'); }
        const u = this.t - DIP;
        // a puff with every clap
        if (this.claps < 4 && u > 0.22 + this.claps * 0.33) { this.claps++; this.cloud(c.hand('L', H, true).add(c.hand('R', V, true)).multiplyScalar(0.5), 9 - this.claps, 0.42, 0.1, 0.42); }
        if (u > CLAP) this.t = -1;
      }
    }
    if (this.left > 0) {
      this.left -= dt;
      if (this.left <= 0) { this.left = 0; pl.chalk = 1; }
      // now and then a hand leaves a little of it on the rock
      if (pl.state === 'wall' && pl.vel.lengthSq() > 0.02 && (this.step -= dt) < 0) { this.step = 0.55; this.cloud(c.hand(Math.random() < 0.5 ? 'L' : 'R', H), 2, 0.1, 0.06, 0.3); }
    }
    this.puffs.points.visible = this.t >= 0 || this.left > 0;
    if (this.puffs.points.visible) { this.puffs.update(dt); this.puffs.setScale(this.ctx.viewHeight(), this.ctx.camera.fov); }
  }
}
