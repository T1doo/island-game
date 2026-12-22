import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import { handDark, handLamp } from '../../render/lamps';
import { seat, smooth, type PlayCtx, type Toy } from './kit';

/** The deck above the water, and where on it the raftsman stands (the model is `raft` in tools/blender/wood_river.py). */
export const DECK = 0.135, STAND_Z = -1.15;
/** Length of the pole, and how deep it is ever put down. */
const POLE = 3.7, REACH = 2.1;
const LAMP = new THREE.Vector3(), GLOW = new THREE.Color(), E = new THREE.Euler(), FOOT = new THREE.Vector3(), HOLD = new THREE.Vector3(), DIR = new THREE.Vector3(), AT = new THREE.Vector3(), OUT = new THREE.Vector3(), BEND = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion(), P = new THREE.Vector3();

/** A bamboo raft and its pole: how it lies on the water, and how it is punted. Both hands stay on the pole, unless one is wanted elsewhere. */
export class RaftBody {
  readonly pos = new THREE.Vector3();
  yaw = 0; pitch = 0; roll = 0;
  /** how hard the raftsman works, 0..1 */
  effort = 0;
  /** where in a push the pole is: 0..1 pressing, 1..2 coming forward; and on which side (-1: to the right) */
  private stroke = 1.99; private side = -1; private dipped = false;
  readonly mesh: THREE.Group; private pole: THREE.Group;

  constructor(private ctx: PlayCtx) {
    this.mesh = ctx.models.spawn('bambooRaft'); this.pole = ctx.models.spawn('raftPole');
    ctx.group.add(this.mesh, this.pole);
  }

  /** Nobody has pushed yet. */
  rest(): void { this.stroke = 1.99; this.dipped = false; }

  /** One frame of poling; returns how firmly the pole presses, 0..1. */
  work(dt: number, push: number, steer: number, hard: boolean): number {
    const work = Math.min(1, Math.max(Math.abs(push), Math.abs(steer) * 0.8));
    this.effort += (work - this.effort) * (1 - Math.exp(-dt * 5));
    // down and pressing for the first half of a stroke, up and forward in the second; at rest it waits in front
    if (work > 0.05 || this.stroke % 2 > 0.02) this.stroke += dt * (hard ? 1.5 : 1.1) * (this.stroke < 1 ? 1 : 1.5);
    if (this.stroke >= 2) { this.stroke = work > 0.05 ? this.stroke - 2 : 1.999; if (steer !== 0 && Math.abs(push) < 0.3) this.side = steer > 0 ? 1 : -1; else if (work > 0.05 && Math.abs(push) > 0.3) this.side = -1; }
    return this.stroke < 1 ? Math.sin(this.stroke * Math.PI) : 0;
  }

  /** The pole goes into the water. */
  dip(manned: boolean): void {
    const dip = manned && this.stroke < 0.12;
    if (dip && !this.dipped) this.ctx.audio.playAt('splash_small', this.pos.x, this.pos.y, this.pos.z, 0.25 + Math.random() * 0.12, 4, 30);
    this.dipped = dip;
  }

  /** Draw it where it is; `manned` false: the pole lies on the deck. */
  show(manned: boolean): void {
    this.mesh.position.copy(this.pos);
    this.mesh.quaternion.setFromEuler(E.set(this.pitch, this.yaw, this.roll, 'YXZ'));
    if (!manned) { this.lay(); return; }
    // the lantern at the bow lights the way after dark
    const h = this.ctx.hour(), night = Math.max(1 - smooth(5.6, 6.6, h), smooth(17.9, 18.9, h));
    if (night > 0 && handDark()) handLamp(LAMP.set(-0.52, 1.12, 2.08).applyQuaternion(this.mesh.quaternion).add(this.pos), 17, GLOW.setRGB(1, 0.7, 0.4).multiplyScalar(1.5 * night));
  }

  /** The raftsman on his mat; `stoop` leans him into the push. */
  stand(player: Player, stoop: number, low = 0): void {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    seat(player, this.pos.x + s * STAND_Z, this.pos.y + DECK - this.pitch * STAND_Z - low, this.pos.z + c * STAND_Z, this.yaw, this.pitch + 0.1 * stoop, this.roll);
  }

  /** The pole along the deck between the chairs, when nobody holds it. */
  private lay(): void {
    this.pole.quaternion.setFromUnitVectors(UP, P.set(0, 0.012, 1).normalize()).premultiply(this.mesh.quaternion);
    this.pole.position.set(0, 0.168, -1.75).applyQuaternion(this.mesh.quaternion).add(this.pos);
  }

  /** The pole in the hands of the raftsman, over water `deep` metres deep. `free` is a hand that is busy with something else. */
  punt(pressing: number, deep: number, free: 'L' | 'R' | null = null, stoop = 0): void {
    const t = this.stroke, side = this.side, depth = Math.min(REACH, deep);
    // where its foot is, in the raft's own space: planted ahead, passed, lifted and swung forward
    const down = t < 1, u = down ? t : t - 1, ease = u * u * (3 - 2 * u), z = STAND_Z + 0.45 + (down ? 0.75 - 2.1 * ease : -1.35 + 2.1 * ease), lift = down ? 0 : Math.sin(u * Math.PI) * 0.5;
    HOLD.set(side * 0.5, 1.22 + DECK - 0.1 * pressing - 0.5 * stoop, STAND_Z + 0.34 - 0.1 * pressing + (down ? -0.08 : 0.04));
    FOOT.set(side * (0.5 + 0.31 * (HOLD.y + depth - lift)), -depth + lift, z);        // leaning out past the edge of the raft
    DIR.subVectors(HOLD, FOOT).normalize();
    const below = Math.min(POLE - 0.75, HOLD.distanceTo(FOOT));
    FOOT.copy(HOLD).addScaledVector(DIR, -below);
    this.pole.position.copy(FOOT).applyQuaternion(this.mesh.quaternion).add(this.pos);
    DIR.applyQuaternion(this.mesh.quaternion);
    this.pole.quaternion.copy(Q.setFromUnitVectors(UP, DIR));
    HOLD.applyQuaternion(this.mesh.quaternion).add(this.pos);
    const ch = this.ctx.player.character;
    for (const h of ['L', 'R'] as const) {
      if (h === free) continue;
      const near = (h === 'R') === (side < 0);            // the hand on the pole's side holds it lower
      ch.reach(h, AT.copy(HOLD).addScaledVector(DIR, near ? -0.16 : 0.2), {
        stick: DIR, knuckles: OUT.set(side * 0.55, 0, 0.85).applyQuaternion(this.mesh.quaternion), bend: BEND.set(h === 'L' ? 0.7 : -0.7, -0.75, -0.3).applyQuaternion(this.mesh.quaternion),
      });
    }
  }
}

/**
 * The bamboo raft on the forest lake. Step on from the jetty (or climb on from the water) with E and pole it about:
 * W pushes forward, S back, A and D turn, Shift leans into it. The pole is put down on the bed ahead, pushed past and
 * swung forward again; both hands stay on it.
 */
export class Raft implements Toy {
  readonly body: RaftBody; readonly pos: THREE.Vector3;
  yaw: number; speed = 0;
  private turn = 0; private away = 0; private said = false;
  private on = false;

  constructor(private ctx: PlayCtx, private home: { x: number; z: number; yaw: number }) {
    this.body = new RaftBody(ctx); this.pos = this.body.pos;
    this.pos.set(home.x, 0, home.z); this.yaw = home.yaw;
    this.float(0, 1);
  }

  get busy(): boolean { return this.on; }
  /** what the passengers' seats hang on */
  get ridden(): THREE.Object3D | null { return this.on ? this.body.mesh : null; }

  private near(p: THREE.Vector3): boolean {
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return Math.abs(dx * c - dz * s) < 2.3 && Math.abs(dx * s + dz * c) < 3.1 && Math.abs(p.y - this.pos.y) < 2.4;
  }

  offer(player: Player): Offer | null { return !this.on && this.near(player.pos) ? { text: '上竹筏', act: () => this.board() } : null; }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    const pl = this.ctx.player;
    if (this.on) {
      hint('W 撑篙向前 · S 后退 · A D 转向 · Shift 用力撑 · 按 E 下筏');
      offer('下竹筏', () => this.leave());
    } else if (pl.state === 'swim' && this.near(pl.pos)) offer('爬上竹筏', () => this.board());
  }

  private board(): void {
    const pl = this.ctx.player;
    if (pl.state === 'swim') { pl.state = 'ground'; pl.dive = 0; }
    pl.startPose('steer', { x: this.pos.x, z: this.pos.z, y: this.pos.y + DECK, yaw: this.yaw, lock: true });
    if (pl.state !== 'pose') return;
    this.on = true; this.body.rest();
    this.ctx.face(this.yaw);
    this.ctx.audio.playAt('step_wood', this.pos.x, this.pos.y, this.pos.z, 0.8, 4, 30);
    if (!this.said) { this.said = true; this.ctx.notify('撑着竹筏去看看瀑布，荷叶会自己让开'); }
  }

  private leave(): void {
    const pl = this.ctx.player, w = this.ctx.world;
    if (!this.on) return;
    this.on = false; this.speed *= 0.3; this.body.show(false);
    // on to the jetty or the bank when one is a stride away, else into the water
    let best: [number, number, number] | null = null, score = Infinity;
    for (let a = 0; a < 16; a++) for (const d of [1.5, 2.1, 2.8]) {
      const x = this.pos.x + Math.sin(this.yaw + a * Math.PI / 8) * d, z = this.pos.z + Math.cos(this.yaw + a * Math.PI / 8) * d;
      const g = w.groundAt(x, z, this.pos.y + 1.2), depth = w.waterAt(x, z, 0) - g;
      if (g - this.pos.y > 1.2 || depth > 0.8 || w.blocked(x, z, 0.3, g)) continue;
      const sc = Math.max(depth, -0.2) + d * 0.1;
      if (sc < score) { score = sc; best = [x, z, g]; }
    }
    if (best) { pl.endPose(best[0], best[1], best[2]); return; }
    const x = this.pos.x + Math.cos(this.yaw) * 1.35, z = this.pos.z - Math.sin(this.yaw) * 1.35;
    pl.endPose(x, z, this.pos.y - 0.9);
    this.ctx.audio.playAt('splash_mid', x, this.pos.y, z, 0.8, 5, 50);
  }

  update(dt: number, time: number, input: Input | null): void {
    const pl = this.ctx.player, w = this.ctx.world;
    if (this.on && (pl.state !== 'pose' || !pl.poseLock)) { this.on = false; this.body.show(false); }
    if (!this.on) {
      const far = Math.hypot(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z);
      if (far > 160 && Math.abs(this.speed) < 0.02 && this.away === 0) return;
      this.away = far > 90 && Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z) > 2 ? this.away + dt : 0;
      if (this.away > 20) { this.pos.x = this.home.x; this.pos.z = this.home.z; this.yaw = this.home.yaw; this.speed = this.turn = 0; this.away = 0; }      // somebody has brought it back
    }
    let push = 0, steer = 0, hard = false;
    if (this.on && input?.hit('Space')) { this.leave(); return; }
    if (this.on && input) {
      push = THREE.MathUtils.clamp(input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY, -1, 1);
      steer = THREE.MathUtils.clamp(input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX, -1, 1);
      hard = input.down('ShiftLeft') || input.down('ShiftRight');
    }
    const pressing = this.body.work(dt, push, steer, hard);
    const top = push >= 0 ? (hard ? 3.6 : 2.5) : 1.3;
    this.speed += (push * top * (0.72 + 0.5 * pressing) - this.speed) * (1 - Math.exp(-dt * (push !== 0 ? 0.8 : 0.35)));
    this.turn += (-steer * (0.5 + 0.12 * pressing) * (this.speed < -0.2 ? -1 : 1) - this.turn) * (1 - Math.exp(-dt * 1.8));
    if (Math.abs(this.speed) > 0.01 || Math.abs(this.turn) > 0.005) {
      const yaw = this.yaw + this.turn * dt;
      if (this.floats(this.pos.x, this.pos.z, yaw)) this.yaw = yaw; else this.turn *= -0.2;
      const vx = Math.sin(this.yaw) * this.speed * dt, vz = Math.cos(this.yaw) * this.speed * dt;
      if (this.floats(this.pos.x + vx, this.pos.z + vz, this.yaw)) { this.pos.x += vx; this.pos.z += vz; }
      else {
        if (this.floats(this.pos.x + vx, this.pos.z, this.yaw)) this.pos.x += vx; else if (this.floats(this.pos.x, this.pos.z + vz, this.yaw)) this.pos.z += vz;
        if (Math.abs(this.speed) > 0.8) this.ctx.synth.clack(this.pos.x, this.pos.y, this.pos.z, 0.6, 0.35);
        this.speed *= Math.exp(-dt * 7);
      }
    }
    this.body.dip(this.on);
    this.float(time, 1 - Math.exp(-dt * 4), pressing);
    if (this.on) {
      this.body.stand(pl, this.body.effort * pressing);
      this.body.punt(pressing, w.waterAt(this.pos.x, this.pos.z, 0) - w.terrainAt(this.pos.x, this.pos.z));
    }
  }

  /** Room for the whole raft: water under its corners and ends, and nothing built in the way. */
  private floats(x: number, z: number, yaw: number): boolean {
    const w = this.ctx.world, s = Math.sin(yaw), c = Math.cos(yaw);
    for (const [a, b] of [[0, 2.2], [0.65, 1.7], [-0.65, 1.7], [0.7, 0], [-0.7, 0], [0.65, -2], [-0.65, -2]]) {
      const px = x + s * b + c * a, pz = z + c * b - s * a, wl = w.waterAt(px, pz, 0);
      if (wl < -1e8 || wl - w.terrainAt(px, pz) < 0.3) return false;
      for (const p of w.platforms) if (px > p.minX - 0.05 && px < p.maxX + 0.05 && pz > p.minZ - 0.05 && pz < p.maxZ + 0.05 && p.y - wl < 2.2 && p.y > wl) return false;
      if (w.blocked(px, pz, 0.12, wl)) return false;
    }
    return true;
  }

  private float(time: number, k: number, pressing = 0): void {
    const y = this.ctx.world.waterAt(this.pos.x, this.pos.z, time);
    if (y > -1e8) this.pos.y = y + 0.012 * Math.sin(time * 1.1) - (this.on ? 0.03 : 0);
    const b = this.body;
    b.pitch += (0.008 * Math.sin(time * 0.9) - this.speed * 0.006 - 0.012 * pressing * b.effort - b.pitch) * k;
    b.roll += (0.01 * Math.sin(time * 0.7 + 1) + this.turn * 0.05 - b.roll) * k;
    b.yaw = this.yaw;
    b.show(this.on);
  }
}
