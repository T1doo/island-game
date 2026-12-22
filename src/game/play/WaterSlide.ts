import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { SlideLine } from '../../world/slides';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from './kit';
import { Walkup } from './walkup';

const P = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), T = new THREE.Vector3(), T2 = new THREE.Vector3(), L = new THREE.Vector3(), N = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), HAND = new THREE.Vector3(), BEND = new THREE.Vector3();

/**
 * A water slide: the bamboo one from the plateau into the forest lake, the one from the roof of the lagoon house. E at the gate sits down and lets go; bends carry the
 * rider up the side of the half pipe, A and D lean into them, the jump key throws both arms up. It ends a hand above
 * the water, with a splash.
 */
export class WaterSlide implements Toy {
  private on = false;
  private s = 0; private v = 0; private tilt = 0; private swing = 0; private arms = 0; private cheer = 0; private wash = 0; private looked = 0;

  private walk: Walkup;

  private readonly last: number; private readonly end: number;

  constructor(private ctx: PlayCtx, private line: SlideLine) { this.end = line.points.length - 1; this.last = this.end - 0.02; this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y)); }

  get busy(): boolean { return this.on; }

  offer(player: Player): Offer | null {
    const p = player.pos;
    if (this.on || this.walk.busy || Math.hypot(p.x - this.line.gate[0], p.z - this.line.gate[1]) > this.line.gate[3] || Math.abs(p.y - this.line.gate[2]) > 1.2) return null;
    return { text: '坐水滑道', act: () => { if (player.state === 'ground') { this.frame(0.1); this.walk.start({ x: this.line.points[0][0] - T.x * 0.35, z: this.line.points[0][2] - T.z * 0.35, yaw: Math.atan2(T.x, T.z), y: this.line.gate[2] }, () => this.start()); } } };
  }

  private start(): void {
    const pl = this.ctx.player;
    this.line.at(0, P);
    pl.startPose('lounge', { x: P.x, z: P.z, y: P.y, yaw: pl.yaw, lock: true });
    this.on = true; this.s = 0.12; this.v = 1.4; this.tilt = this.swing = this.arms = this.cheer = this.wash = 0;
    this.frame(this.s);
    this.ctx.face(Math.atan2(T.x, T.z));
  }

  overlay(_offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.on) hint('A D 往两边荡 · 空格 举起双手');
  }

  /** Point, direction, left and up of the half pipe at `s`. */
  private frame(s: number): void {
    this.line.at(s, P); this.line.at(Math.max(0, s - 0.05), A); this.line.at(Math.min(this.end, s + 0.05), B);
    T.subVectors(B, A).normalize(); L.crossVectors(UP, T).normalize(); N.crossVectors(T, L).normalize();
  }

  update(dt: number, _time: number, input: Input | null): void {
    this.walk.update(dt);
    if (!this.on) return;
    const pl = this.ctx.player;
    if (pl.state !== 'pose' || !pl.poseLock) { this.on = false; return; }
    // metres to a step of the parameter, and how sharply the pipe bends here
    this.line.at(Math.max(0, this.s - 0.05), A); this.line.at(Math.min(this.end, this.s + 0.05), B);
    const unit = A.distanceTo(B) / (Math.min(this.end, this.s + 0.05) - Math.max(0, this.s - 0.05));
    this.frame(Math.min(this.last, this.s + 0.35)); T2.copy(T);
    this.frame(this.s);
    const bend = Math.asin(THREE.MathUtils.clamp(T.x * T2.z - T.z * T2.x, -1, 1)) / (0.35 * unit);       // > 0: to the right
    this.v = Math.min(10.5, Math.max(1.4, this.v + (9.8 * -T.y * 0.95 - 0.028 * this.v * this.v - 0.25) * dt));
    this.s += this.v / unit * dt;
    const steer = input ? THREE.MathUtils.clamp(input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX, -1, 1) : 0;
    // like a pendulum across the pipe: pulled to the bottom, thrown outwards in a bend
    const want = THREE.MathUtils.clamp(Math.atan(this.v * this.v * bend / 9.8) - steer * 0.55, -1.05, 1.05);
    this.swing += ((want - this.tilt) * 30 - this.swing * 6) * dt; this.tilt += this.swing * dt;
    if (input?.hit('Space')) { this.cheer = 1.6; this.ctx.synth.whistle(P.x, P.y, P.z, 0.25); }
    this.cheer = Math.max(0, this.cheer - dt);
    this.arms += ((this.cheer > 0 ? 1 : 0) - this.arms) * (1 - Math.exp(-dt * 9));
    this.wash -= dt * this.v;
    if (this.wash < 0) { this.wash = 3.2; this.ctx.synth.swash(P.x, P.y, P.z, 0.25 + this.v * 0.05); }
    if (this.s >= this.last) { this.splash(); return; }
    this.frame(this.s);
    this.place();
    // the camera swings round with the bends unless the rider looks somewhere
    this.looked = input && (input.lookX || input.lookY) ? 1.2 : this.looked - dt;
    if (this.looked <= 0) this.ctx.face(Math.atan2(T2.x, T2.z));
  }

  private place(): void {
    const pl = this.ctx.player, root = pl.character.root, a = this.tilt, c = Math.cos(a), s = Math.sin(a), h = pl.character.height;
    // up of the rider: from the skin of the pipe to its axis
    HAND.copy(N).multiplyScalar(c).addScaledVector(L, -s);
    P.addScaledVector(N, this.line.bore).addScaledVector(HAND, -this.line.bore);
    const side = A.crossVectors(HAND, T).normalize();
    // the reclining pose holds the hips off the ground, as a deck chair does: take that out again
    P.addScaledVector(HAND, SEAT * h).addScaledVector(T, AHEAD * h);
    pl.pos.copy(P); pl.yaw = Math.atan2(T.x, T.z);
    root.position.copy(P);
    root.quaternion.copy(Q.setFromRotationMatrix(M.makeBasis(side, HAND, T)));
    if (this.arms > 0.02) for (const e of [1, -1] as const) {
      B.copy(P).addScaledVector(HAND, 1.02 * h - SEAT * h).addScaledVector(T, -0.42 * h).addScaledVector(side, e * 0.2 * h);
      pl.character.reach(e > 0 ? 'L' : 'R', B, { weight: this.arms, bend: BEND.copy(side).multiplyScalar(e) });
    }
  }

  private splash(): void {
    const pl = this.ctx.player;
    this.on = false;
    pl.pos.addScaledVector(T, 0.4); pl.pos.y += 0.25;
    const up = this.line.toss ?? 1.6, on = this.line.toss ? 1.15 : 0.75;
    pl.launch(T.x * this.v * on, up, T.z * this.v * on);
    if (this.line.toss) this.ctx.face(Math.atan2(T.x, T.z) + 2.6, 0.16);          // and a look back at the slide from the water
    this.ctx.store.add('waterSlide');
    this.ctx.audio.playAt('splash_big', pl.pos.x, pl.pos.y, pl.pos.z, 0.9, 6, 70);
  }
}
/** Offsets of the reclining pose, in body heights. */
const SEAT = -0.2, AHEAD = 0.12;
