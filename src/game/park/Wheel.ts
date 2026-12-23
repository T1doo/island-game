import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { WHEEL, within } from '../../world/park/plan';
import type { Offer } from '../Interact';
import type { Toy } from '../play/kit';
import { Walkup } from '../play/walkup';
import { clamp, Fleet, Rider, TAU, wrap, type ParkCtx } from './kit';

const N = WHEEL.cabins, TURN = TAU / 80, STEP = TAU / N;
const COLORS = [0xe2583f, 0xf2b63a, 0x2f9fa4, 0xf3a6a0, 0x2f7fa6, 0x8fc9a0, 0xef8a4b, 0x9b86c4];
const SEAT = { x: 0.88, y: WHEEL.floor + 0.45 };
const V = new THREE.Vector3(), Q = new THREE.Quaternion(), QS = new THREE.Quaternion(), QY = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), WHEEL.yaw), Z = new THREE.Vector3(0, 0, 1), M4 = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1);

/** 望海摩天轮: sixteen cabins on a slow wheel. It stops for whoever waits on the platform, and at the top for whoever asks. */
export class Wheel implements Toy {
  /** how far it has turned, and how fast it does */
  turn = 0; speed = TURN;
  /** the cabin the player sits in, or -1 */
  aboard = -1;
  /** the player's cabin, for the pets */
  readonly cabin = new THREE.Object3D();
  private bulbs: THREE.Object3D[];
  private rim: THREE.Group; private glow: THREE.Group; private cabins: Fleet; private frame = new THREE.Matrix4();
  private swing = 0; private vs = 0; private side = 1; private hold = 0; private stopped = -1; private skip = -1; private round = 0; private wish = false; private high = false; private creak = 0;
  private walk: Walkup; private rider: Rider;

  constructor(private ctx: ParkCtx) {
    this.rim = ctx.models.spawn('wheelRim'); this.glow = ctx.models.spawn('wheelRimFar');
    for (const g of [this.rim, this.glow]) { g.position.set(WHEEL.x, WHEEL.y + WHEEL.hub, WHEEL.z); g.rotation.order = 'YXZ'; g.rotation.y = WHEEL.yaw; ctx.group.add(g); }
    this.bulbs = this.rim.children.filter((c) => ((c as THREE.Mesh).material as THREE.Material).type === 'MeshBasicMaterial');
    this.cabins = new Fleet(ctx, 'gondola', N, (i) => COLORS[i % 8]);
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y)); this.rider = new Rider(ctx.player);
    this.cabin.matrixAutoUpdate = false; ctx.group.add(this.cabin);
    this.lay(-1);
  }
  get busy(): boolean { return this.aboard >= 0; }
  /** 0 at the platform, ±π at the top. */
  private at(i: number): number { return wrap(this.turn + i * STEP); }
  /** The cabin at the platform, when the wheel stands. */
  private get docked(): number { return this.stopped; }

  private place(i: number, to: THREE.Matrix4): THREE.Matrix4 {
    const a = this.turn + i * STEP, x = Math.sin(a) * WHEEL.r, [wx, wz] = WHEEL.at(x, 0);
    const own = i === this.aboard ? this.swing : this.speed * 0.25 * Math.sin(a * 2 + i) + 0.012 * Math.sin(this.creak * 0.8 + i * 1.7);
    return to.compose(V.set(wx, WHEEL.y + WHEEL.hub - Math.cos(a) * WHEEL.r, wz), Q.copy(QY).multiply(QS.setFromAxisAngle(Z, own)), ONE);
  }
  private lay(far: number): void {
    this.rim.rotation.z = this.glow.rotation.z = this.turn;
    // from far off its bulbs are too small to be seen: bigger ones take over
    this.rim.visible = far < 900; this.glow.visible = far > 120; for (const b of this.bulbs) b.visible = far <= 120;
    for (let i = 0; i < N; i++) this.cabins.set(i, this.place(i, M4));
    this.cabins.done(); this.cabins.visible = far < 900;
    if (this.aboard >= 0) { this.place(this.aboard, this.frame); this.cabin.matrix.copy(this.frame); this.cabin.updateMatrixWorld(true); }
  }

  offer(player: Player): Offer | null {
    if (this.busy || this.walk.busy || !this.waiting(player)) return null;
    if (this.docked < 0) return { text: '等一下，下一节座舱马上停稳', at: null, act: () => {} };
    return { text: '坐摩天轮', at: null, hint: '慢慢转一圈，能看见整个海湾', act: () => this.board() };
  }
  private waiting(p: Player): boolean { const [x, z] = within(WHEEL, p.pos.x, p.pos.z); return Math.abs(x) < 3.2 && z > 1.2 && z < 4.8 && Math.abs(p.pos.y - WHEEL.y - WHEEL.stage) < 0.6; }

  private board(): void {
    const pl = this.ctx.player, i = this.docked;
    if (pl.state !== 'ground' || i < 0) return;
    const [x, z] = WHEEL.at(0, 1.55);
    this.hold = 9;
    this.walk.start({ x, z, yaw: WHEEL.yaw + Math.PI, y: WHEEL.y + WHEEL.stage }, () => {
      const at = pl.pos.clone();
      pl.startPose('chair', { x: at.x, z: at.z, y: at.y, lock: true });
      this.aboard = i; this.side = 1; this.round = 0; this.wish = this.high = false; this.hold = 1.6; this.swing = this.vs = 0;
      this.rider.board(at, pl.yaw); this.ctx.face(this.yaw + 0.5, 0.05);
      this.ctx.sound.lock(at.x, at.y + 0.5, at.z);
    });
  }
  /** Which way the player's bench looks. */
  private get yaw(): number { return WHEEL.yaw - this.side * Math.PI / 2; }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.busy) return;
    if (this.docked === this.aboard && this.round > 0.5) { offer('下来', () => this.leave()); hint('空格 再坐一圈'); return; }
    offer('坐到对面去', () => { this.side = -this.side; this.rider.board(this.ctx.player.pos.clone(), this.ctx.player.yaw); this.vs += 0.12 * this.side; this.ctx.face(this.yaw, 0.05); });
    hint(this.high ? '停在最高处了 · 空格 继续转' : this.wish ? '到最高处会停一会儿' : '移动鼠标看风景 · 空格 到最高处停一会儿');
  }
  private leave(): void {
    const [x, z] = WHEEL.at(0, 2.3);
    this.aboard = -1; this.hold = 1.5; this.skip = this.stopped;
    this.ctx.player.endPose(x, z, WHEEL.y + WHEEL.stage); this.ctx.player.yaw = WHEEL.yaw; this.ctx.face(WHEEL.yaw, 0.15);
  }

  update(dt: number, _time: number, input: Input | null): void {
    this.walk.update(dt);
    const pl = this.ctx.player, cam = this.ctx.camera.position, far = Math.hypot(cam.x - WHEEL.x, cam.z - WHEEL.z);
    if (this.aboard >= 0 && (pl.state !== 'pose' || !pl.poseLock)) this.aboard = -1;
    this.creak += dt;
    const wait = this.aboard < 0 && this.waiting(pl);
    // ---- the next place to stop at: a cabin at the platform, or the player's own at the top
    let left = Infinity, stop = -1;
    const down = (i: number) => { const a = -this.at(i); return a < -0.004 ? a + TAU : Math.max(0, a); };
    if (this.stopped < 0) {
      if (this.aboard >= 0) { if (this.round > 0.5) { left = down(this.aboard); stop = this.aboard; } if (this.wish && !this.high) { const a = wrap(Math.PI - this.turn - this.aboard * STEP), up = a < 0 ? a + TAU : a; if (up < left) { left = up; stop = -2; } } }
      else if (wait || this.walk.busy) for (let i = 0; i < N; i++) { const a = down(i); if (a < left && i !== this.skip) { left = a; stop = i; } }
    }
    const want = this.stopped >= 0 || this.high ? 0 : Math.min(TURN, Math.sqrt(2 * 0.02 * left) + 0.0015);
    this.speed = want < this.speed ? Math.max(want, this.speed - 0.05 * dt - (left < 0.2 ? 1 : 0)) : Math.min(want, this.speed + 0.03 * dt);
    if (left < 0.004) { if (stop === -2) { this.high = true; this.hold = 26; this.speed = 0; } else if (stop >= 0) { this.stopped = stop; this.speed = 0; this.hold = this.aboard >= 0 ? 12 : 14; } }
    this.turn = (this.turn + this.speed * dt) % TAU;
    if (this.aboard >= 0) this.round = this.stopped === this.aboard && this.round < 0.5 ? 0 : this.round + this.speed * dt / TAU;
    if (this.stopped >= 0 || this.high) {
      this.hold -= dt;
      if (this.walk.busy) this.hold = Math.max(this.hold, 1);
      if (this.hold <= 0) { if (this.high) { this.high = this.wish = false; } else { this.skip = this.stopped; this.stopped = -1; if (this.aboard >= 0) this.round = 0.001; } }
    } else if (this.skip >= 0 && Math.abs(this.at(this.skip)) > 0.2) this.skip = -1;
    if (this.aboard >= 0) {
      if (input?.hit('Space')) { if (this.stopped === this.aboard || this.high) { this.hold = 0.01; } else if (!this.wish) this.wish = true; }
      const a = this.at(this.aboard), push = this.speed * this.speed * WHEEL.r / 9.8;
      this.vs += (-2.6 * (this.swing - push * Math.sin(a) - 0.02 * Math.sin(this.creak * 0.61) * Math.sin(this.creak * 0.23)) - 0.35 * this.vs) * dt; this.swing = clamp(this.swing + this.vs * dt, -0.2, 0.2);
    }
    if (far < 1100) this.lay(far);
    if (this.aboard >= 0) {
      const s = this.side, x = -s * SEAT.x;
      this.rider.sit(this.frame, x, SEAT.y, 0, s * Math.PI / 2, dt);
      const p = pl.pos;
      if (this.speed > 0.02 && Math.random() < dt * 0.12) this.ctx.synth.creak(p.x, p.y + 2, p.z, 0.8, 0.16);
      if (this.round > 0.45 && !this.told) { this.told = true; this.ctx.store.add('park.wheel'); if (this.ctx.store.get('park.wheel') === 1) this.ctx.notify('最高的地方到了，左边是泻湖，右边是月牙湾'); }
    } else this.told = false;
  }
  private told = false;
}
