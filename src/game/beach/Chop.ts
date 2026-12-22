import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Spot } from '../../world/Beaches';
import { smooth, type PlayCtx } from '../play/kit';
import type { Clods } from './Sand';
import { Flock, local, type BeachToy, type Near } from './kit';

/** Where the chopping block stands beside a woodpile, in the model's own axes, and how high it is. */
const BLOCK: [number, number] = [1.6, 0.2], TOP = 0.426, LOG = 0.3;
const REACH = 1.0;                     // from the feet to the middle of the block
const SWING = 0.92, HIT = 0.6;         // seconds of a stroke, and when the edge meets the wood
const FETCH = 1.15;                    // seconds to stand the next piece on the block
const HALVES = 14;

const A = new THREE.Vector3(), B = new THREE.Vector3(), S = new THREE.Vector3(), K = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), X = new THREE.Vector3();
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);
const lerp = THREE.MathUtils.lerp;

/** How the axe is held: height and distance of the hand in front of the feet, and how far the handle is tipped forward (radians from upright). */
type Hold = [y: number, z: number, tip: number, bow: number];
const READY: Hold = [0.98, 0.36, 0.72, 0.06], HIGH: Hold = [1.62, 0.14, -1.0, -0.12], OVER: Hold = [1.5, 0.42, 0.35, 0.06], DOWN: Hold = [0.88, 0.42, 1.95, 0.92];
const blend = (a: Hold, b: Hold, k: number): Hold => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k)];

interface Half { x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; tip: number; spin: number; life: number }

/** Splitting firewood on the block beside a woodpile: one press, one stroke, and the next piece is stood up. */
export class Chop implements BeachToy {
  private axe: THREE.Group; private round: THREE.Group;
  private rounds: Flock; private axes: Flock;
  private halves: THREE.InstancedMesh[];
  private bits: Half[] = [];
  private on = -1;
  private t = -1;                      // seconds into a stroke, -1 between them
  private fetch = 0;                   // seconds left until the next piece stands
  private hold: Hold = [...READY];
  private count = 0;
  private x = 0; private z = 0; private y = 0;

  constructor(private ctx: PlayCtx, private spots: Spot[], private clods: Clods) {
    this.axe = ctx.models.spawn('axe'); this.round = ctx.models.spawn('logRound');
    this.axe.visible = this.round.visible = false;
    ctx.group.add(this.axe, this.round);
    const blocks = spots.map((s) => { const [x, z] = local(s.x, s.z, s.yaw, BLOCK[0], BLOCK[1]); return { x, y: s.y, z }; });
    this.axes = new Flock(ctx, 'axe', blocks, undefined, 160, 2); this.rounds = new Flock(ctx, 'logRound', blocks, undefined, 160, 2);
    spots.forEach((_, i) => this.idle(i));
    this.halves = ctx.models.spawnMany('logHalf', HALVES);
    for (const m of this.halves) { m.visible = false; m.frustumCulled = false; ctx.group.add(m); }
  }

  get ride(): string { return this.on >= 0 ? 'chop' : ''; }

  private block(i: number): { x: number; y: number; z: number } { const s = this.spots[i], [x, z] = local(s.x, s.z, s.yaw, BLOCK[0], BLOCK[1]); return { x, y: s.y + TOP, z }; }

  /** Nobody is there: the axe leans against the block, with a piece standing ready. */
  private idle(i: number): void {
    const s = this.spots[i], b = this.block(i), out = s.yaw + Math.PI / 2;
    this.rounds.set(i, M.compose(P.set(b.x, b.y, b.z), Q.setFromAxisAngle(A.set(0, 1, 0), i), ONE));
    // on its head beside the block, the end of the handle against the edge
    this.axes.set(i, M.compose(P.set(b.x + Math.sin(out + 0.9) * 0.46, s.y + 0.44, b.z + Math.cos(out + 0.9) * 0.46), Q.setFromEuler(E.set(0.36, out + 0.9, 0, 'YXZ')).multiply(Q2.setFromAxisAngle(A.set(0, 0, 1), Math.PI)), ONE));
  }

  near(player: Player): Near | null {
    if (this.on >= 0) return null;
    const p = player.pos;
    for (let i = 0; i < this.spots.length; i++) {
      const b = this.block(i), d = Math.hypot(b.x - p.x, b.z - p.z);
      if (d < 1.6 && Math.abs(p.y - b.y + TOP) < 1) return { d: d * 0.8, text: '拿起斧头劈柴', at: { x: b.x, y: b.y + 0.2, z: b.z }, act: () => this.begin(i) };
    }
    return null;
  }

  private begin(i: number): void {
    const s = this.spots[i], b = this.block(i), pl = this.ctx.player, yaw = s.yaw - Math.PI / 2;
    [this.x, this.z] = local(b.x, b.z, yaw, 0, -REACH);
    this.y = this.ctx.world.groundAt(this.x, this.z, s.y + 0.6);
    pl.startPose('idle', { x: this.x, z: this.z, y: this.y, yaw, lock: true });
    if (pl.state !== 'pose') return;
    this.on = i; this.t = -1; this.fetch = 0; this.count = 0; this.hold = [...READY];
    this.axes.hide(i); this.rounds.hide(i);
    this.axe.visible = this.round.visible = true;
    this.ctx.audio.playAt('bag', b.x, b.y, b.z, 0.4, 3, 20, 1.3);
    this.ctx.face(yaw, 0.24, 0.9);
  }

  private end(): void {
    const i = this.on, pl = this.ctx.player;
    if (i < 0) return;
    this.on = -1; this.axe.visible = this.round.visible = false; this.idle(i);
    pl.gaze = null;
    if (pl.state === 'pose') pl.endPose();
    if (this.count) this.ctx.notify(`劈好了 ${this.count} 块柴，码进柴棚里了`);
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.on < 0) return;
    hint(this.count ? `劈开 ${this.count} 块 · 空格 放下斧头` : '对准木头劈下去 · 空格 放下斧头');
    if (this.t < 0 && this.fetch <= 0) offer('劈下去', () => { this.t = 0; });
  }

  private split(i: number): void {
    const b = this.block(i), yaw = this.ctx.player.yaw, sx = Math.cos(yaw), sz = -Math.sin(yaw);
    this.count++; this.ctx.store.add('wood');
    this.round.visible = false;
    for (const q of [1, -1]) {
      this.bits.push({ x: b.x + sx * q * 0.012, y: b.y, z: b.z + sz * q * 0.012, vx: sx * q * (0.95 + Math.random() * 0.5) + Math.sin(yaw) * 0.25, vz: sz * q * (0.95 + Math.random() * 0.5) + Math.cos(yaw) * 0.25, vy: 1.1 + Math.random() * 0.5, yaw: yaw + (q > 0 ? 0 : Math.PI), tip: 0, spin: 3.2 + Math.random(), life: 14 });
      if (this.bits.length > HALVES) this.bits.shift();
    }
    this.ctx.audio.playAt('crack', b.x, b.y, b.z, 0.9, 6, 70, 0.8);
    this.ctx.audio.playAt('knock', b.x, b.y, b.z, 1, 6, 70, 0.6);
    this.clods.burst(A.set(b.x, b.y + 0.05, b.z), B.set(0, 1.5, 0), 5, 1.6);
  }

  update(dt: number, _time: number, input: Input | null): void {
    const cam = this.ctx.camera.position;
    this.axes.cull(cam); this.rounds.cull(cam);
    this.tumble(dt);
    const i = this.on, pl = this.ctx.player;
    if (i < 0) return;
    if (pl.state !== 'pose' || !pl.poseLock || input?.hit('Space')) { this.end(); return; }
    const b = this.block(i), ch = pl.character, h = ch.height / 1.7;
    let want: Hold = READY, quick = 7;
    if (this.t >= 0) {
      const was = this.t; this.t += dt;
      const t = this.t;
      if (t < 0.42) { want = blend(READY, HIGH, smooth(0, 0.42, t)); quick = 30; }
      else if (t < 0.5) { want = HIGH; quick = 30; }
      else if (t < 0.55) { want = blend(HIGH, OVER, (t - 0.5) / 0.05); quick = 60; }
      else if (t < HIT) { want = blend(OVER, DOWN, (t - 0.55) / (HIT - 0.55)); quick = 60; }
      else { want = DOWN; quick = 60; }
      if (was < 0.44 && t >= 0.44) this.ctx.audio.playAt('whoosh', b.x, b.y + 1, b.z, 0.35, 4, 30, 1.5);
      if (was < HIT && t >= HIT) this.split(i);
      if (t > SWING) { this.t = -1; this.fetch = FETCH; }
    }
    const k = 1 - Math.exp(-dt * quick);
    this.hold = blend(this.hold, want, k);
    const [hy, hz, tip, bow] = this.hold;
    // the next piece is stood on the block with the left hand
    let left = 1;
    if (this.fetch > 0) {
      this.fetch = Math.max(0, this.fetch - dt);
      const f = 1 - this.fetch / FETCH, up = smooth(0.25, 0.75, f), [gx, gz] = local(b.x, b.z, pl.yaw, 0.44, -0.4);
      left = smooth(0.25, 0, f) + smooth(0.85, 1, f);
      this.round.visible = f > 0.2;
      this.round.position.set(lerp(gx, b.x, up), lerp(this.y + 0.34, b.y, up) + 0.2 * Math.sin(Math.PI * up), lerp(gz, b.z, up));
      this.round.rotation.set(0, this.count * 1.7 + pl.yaw, 0);
      if (f > 0.75 && this.fetch + dt > FETCH * 0.25) this.ctx.audio.playAt('knock', b.x, b.y, b.z, 0.35, 4, 30, 1);
    } else if (this.t < HIT) { this.round.visible = true; this.round.position.set(b.x, b.y, b.z); this.round.rotation.set(0, this.count * 1.7 + pl.yaw, 0); }
    pl.gaze = (pl.gaze ?? new THREE.Vector3()).set(b.x, b.y + 0.12, b.z);
    const down = this.fetch > 0 ? Math.max(bow, 0.95 * smooth(0, 0.3, 1 - this.fetch / FETCH) * smooth(0, 0.3, this.fetch / FETCH)) : bow;
    ch.bow(down);
    // the axe: +Y up the handle, +Z the edge, which leads the stroke
    const fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw), sy = Math.cos(tip), sf = Math.sin(tip);
    Y.set(fx * sf, sy, fz * sf); Z.set(fx * sy, -sf, fz * sy); X.crossVectors(Y, Z);
    A.set(this.x + fx * hz * h, this.y + hy * h, this.z + fz * hz * h);
    if (this.fetch > 0) A.addScaledVector(X, -0.16);
    this.axe.matrixAutoUpdate = true;
    this.axe.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z)); this.axe.position.copy(A);
    const lift = smooth(0.7, 1.5, hy);
    S.copy(Y);
    ch.reach('R', B.copy(A).addScaledVector(Y, -0.01 + 0.24 * lift), { stick: S, knuckles: K.copy(Z).addScaledVector(X, 0.5), bend: P.set(-Math.cos(pl.yaw), -0.7, Math.sin(pl.yaw)) });
    ch.fingers('R', 0.95);
    if (left > 0.02) { ch.reach('L', B.copy(A).addScaledVector(Y, -0.13), { stick: S, knuckles: K.copy(Z).addScaledVector(X, -0.5), bend: P.set(Math.cos(pl.yaw), -0.7, -Math.sin(pl.yaw)), weight: left }); ch.fingers('L', 0.95, left); }
    else { ch.reach('L', B.copy(this.round.position).setY(this.round.position.y + LOG * 0.62).addScaledVector(P.set(Math.cos(pl.yaw), 0, -Math.sin(pl.yaw)), 0.1), { palm: true }); ch.fingers('L', 0.45); }
  }

  /** The halves fall to both sides of the block and lie there for a while. */
  private tumble(dt: number): void {
    const far = !this.bits.length;
    for (const m of this.halves) m.visible = !far;
    if (far) return;
    for (const b of this.bits) {
      b.life -= dt;
      const g = this.ctx.world.terrainAt(b.x, b.z) + 0.05;
      if (b.y > g || b.vy > 0) {
        b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.tip = Math.min(Math.PI / 2, b.tip + b.spin * dt);
        if (b.y <= g) { if (b.vy < -1) { this.ctx.audio.playAt('knock', b.x, b.y, b.z, 0.3, 4, 30, 1.2); b.vy *= -0.22; b.vx *= 0.4; b.vz *= 0.4; b.y = g + 0.001; } else { b.y = g; b.vy = 0; } }
      } else b.tip += (Math.PI / 2 - b.tip) * (1 - Math.exp(-dt * 14));
    }
    this.bits = this.bits.filter((b) => b.life > 0);
    for (const m of this.halves) {
      for (let k = 0; k < HALVES; k++) {
        const b = this.bits[k];
        if (!b) { m.setMatrixAt(k, M.makeScale(0, 0, 0)); continue; }
        // bark side first, over the lower edge
        Q.setFromEuler(E.set(0, b.yaw, -b.tip, 'YXZ'));
        m.setMatrixAt(k, M.compose(P.set(b.x, b.y, b.z), Q, S.setScalar(Math.min(1, b.life * 2))));
      }
      m.instanceMatrix.needsUpdate = true;
    }
  }
}
const Q2 = new THREE.Quaternion();
