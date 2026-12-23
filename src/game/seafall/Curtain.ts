import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { Spray } from '../../sea/whaleWater';
import { out } from '../../world/seafall/ground';
import type { Offer } from '../Interact';
import { smooth, type PlayCtx, type Toy } from '../play/kit';
import { Walkup } from '../play/walkup';

/** Both edges of the curtain, seen from the way behind it: where one stands (u, w), and where a hand meets the falling water. */
const SPOTS: { at: [number, number]; water: [number, number]; near: [number, number]; /** the side the camera comes round to */ side: number }[] = [{ at: [-2.72, -2.92], water: [-2.2, -2.36], near: [-3.4, -3.2], side: 0.95 }, { at: [-2.5, 2.42], water: [-2.2, 1.72], near: [-3.1, 2.7], side: -0.95 }];
/** seconds: the hand is in the water, how long it stays by itself, bringing the wet hands to the face, and back */
const IN = 0.75, STAY = 14, FACE = 1.0, WASH = 1.5, BACK = 0.7;
const H = new THREE.Vector3(), F = new THREE.Vector3();

/** The last fall of the cliff can be touched from the way behind it: a hand held into the water that comes down, and the face washed with what stays in it. */
export class Curtain implements Toy {
  private walk: Walkup;
  private job: { water: THREE.Vector3; t: number; /** when the hand was taken out again, -1: still in */ out: number } | null = null;
  private spray = new Spray(130, true); private wet = -1e9; private due = 0; private spots: { x: number; z: number; water: THREE.Vector3; nx: number; nz: number; side: number }[];

  constructor(private ctx: PlayCtx) {
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
    this.spots = SPOTS.map((s) => { const [x, z] = out(...s.at), [a, b] = out(...s.water), [nx, nz] = out(...s.near); return { x, z, water: new THREE.Vector3(a, 0, b), nx, nz, side: s.side }; });
    this.spray.mesh.visible = false; this.spray.mesh.frustumCulled = false;
    ctx.group.add(this.spray.mesh);
  }

  get busy(): boolean { return !!this.job; }

  offer(player: Player): Offer | null {
    const p = player.pos;
    if (this.job || this.walk.busy || player.state !== 'ground' || p.y > 4) return null;
    const s = this.spots.find((q) => Math.min(Math.hypot(p.x - q.nx, p.z - q.nz), Math.hypot(p.x - q.x, p.z - q.z)) < 1.15);
    return s ? { text: '把手伸进瀑布', act: () => this.begin(s) } : null;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    const j = this.job;
    if (!j || j.out >= 0 || j.t < IN) return;
    offer('捧一把水洗洗脸', () => { j.out = j.t; });
    hint('水从十几米高的地方砸在手心里，又凉又沉');
  }

  private begin(s: Curtain['spots'][number]): void {
    const pl = this.ctx.player, yaw = Math.atan2(s.water.x - s.x, s.water.z - s.z), own = pl.character.headless;
    this.ctx.face(yaw, own ? 0.05 : 0.42, s.side);
    this.walk.start({ x: s.x, z: s.z, yaw }, () => {
      pl.startPose('idle', { y: pl.pos.y, yaw, lock: true });
      if (pl.state !== 'pose') return;
      const j = this.job = { water: s.water.clone().setY(pl.pos.y + 1.32), t: 0, out: -1 };
      const hand = (side: 1 | -1) => (_t: number, c: Parameters<NonNullable<Parameters<Player['touch']['start']>[0]['R']>>[1]): boolean => {
        const fx = Math.sin(yaw), fz = Math.cos(yaw), t = j.t, end = j.out < 0 ? 0 : t - j.out, rise = smooth(0.15, FACE, end) * (1 - smooth(FACE + WASH, FACE + WASH + BACK * 0.8, end));
        // both hands under the water, pushed down by it again and again
        const heavy = 0.02 * Math.sin(t * 17) + 0.014 * Math.sin(t * 29 + side);
        c.at.set(j.water.x - fx * 0.1 + fz * 0.055 * side, j.water.y + heavy, j.water.z - fz * 0.1 - fx * 0.055 * side);
        c.into.set(fz * -0.25 * side, 1, fx * 0.25 * side).normalize(); c.fingers.set(fx, -0.12, fz).normalize();
        if (rise > 0) {
          pl.character.mouth(F); F.x += fx * 0.075 + fz * 0.045 * side; F.z += fz * 0.075 - fx * 0.045 * side; F.y += 0.05 + 0.03 * Math.sin(t * 13) * smooth(FACE, FACE + 0.2, end);
          c.at.lerp(F, rise); H.set(-fx, 0.15, -fz); c.into.lerp(H, rise).normalize(); H.set(fx * 0.1, 1, fz * 0.1); c.fingers.lerp(H, rise).normalize();
        }
        c.curl = 0.32; c.weight = smooth(0.05, IN, t) * (j.out < 0 ? 1 : 1 - smooth(FACE + WASH, FACE + WASH + BACK, end));
        return this.job === j;
      };
      pl.touch.start({ seconds: 1e9, bow: 0.3, eyes: own ? j.water.clone() : null, L: hand(1), R: hand(-1) });
    });
  }

  update(dt: number, _time: number, input: Input | null): void {
    this.walk.update(dt);
    const time = (this.spray.mesh.material as THREE.ShaderMaterial).uniforms.uTime.value as number, j = this.job, pl = this.ctx.player;
    if (j) {
      const was = j.t; j.t += dt;
      const end = j.out < 0 ? 0 : j.t - j.out, before = j.out < 0 ? 0 : was - j.out;
      if (pl.state !== 'pose') { this.job = null; pl.touch.stop(); }
      else if (j.out < 0) {
        const move = input && Math.abs(input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight'])) + Math.abs(input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp'])) + Math.hypot(input.stickX, input.stickY) > 0.5;
        if (j.t > IN * 0.8) this.burst(j.water, dt, time);
        if (j.t > STAY || (move && j.t > IN)) j.out = j.t;
      } else if (end > FACE + WASH + BACK) {
        this.job = null; pl.touch.stop(); pl.endPose(pl.pos.x, pl.pos.z);
        this.ctx.notify(this.ctx.store.add('seafall.wash') === 1 ? '山泉水一直凉到心里，脸上干干净净' : '真凉快，又精神了');
      } else {
        if (before < 0.15 && end >= 0.15) this.ctx.audio.playAt('splash_small', j.water.x, j.water.y, j.water.z, 0.35, 3, 18, 1.2);
        if (before < FACE + 0.1 && end >= FACE + 0.1) this.ctx.audio.playAt('splash_small', pl.pos.x, pl.pos.y + 1.5, pl.pos.z, 0.3, 2, 14, 1.5);
        if (end > FACE && end < FACE + WASH * 0.6) this.drip(pl, dt, time);
        pl.character.face({ blink: smooth(0.6, FACE, end) * (1 - smooth(FACE + WASH, FACE + WASH + 0.3, end)), smile: smooth(FACE + WASH - 0.3, FACE + WASH + 0.3, end) });
      }
    }
    this.spray.flush(); this.spray.mesh.visible = time - this.wet < 2;
  }

  /** The falling water bursts on the hands and springs off all round. */
  private burst(at: THREE.Vector3, dt: number, time: number): void {
    this.wet = time;
    for (this.due += dt * 75; this.due > 1; this.due--) {
      const a = Math.random() * 6.283, r = 0.5 + Math.random() * 1.3, up = 0.3 + Math.random() * 1.5, mist = Math.random() < 0.12;
      this.spray.throw(at.x + Math.cos(a) * 0.07, at.y + 0.04, at.z + Math.sin(a) * 0.07, time, Math.cos(a) * r, up, Math.sin(a) * r, 0.35 + Math.random() * 0.35, mist ? 0.09 : 0.006 + 0.012 * Math.random(), mist ? 0.3 : 0, mist ? 0.1 : 1, mist ? 0.22 : 0.85);
    }
    if (Math.floor(time * 3) !== Math.floor((time - dt) * 3)) this.ctx.audio.playAt('splash_small', at.x, at.y, at.z, 0.16, 2, 14, 1.25 + 0.3 * Math.random());
  }

  private drip(pl: Player, dt: number, time: number): void {
    this.wet = time; pl.character.mouth(F);
    for (this.due += dt * 26; this.due > 1; this.due--) this.spray.throw(F.x + (Math.random() - 0.5) * 0.12, F.y - 0.03, F.z + (Math.random() - 0.5) * 0.12, time, (Math.random() - 0.5) * 0.5, 0.1, (Math.random() - 0.5) * 0.5, 0.5, 0.006 + 0.006 * Math.random(), 0, 1, 0.8);
  }
}
