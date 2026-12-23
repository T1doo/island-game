import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { STATION, within } from '../../world/park/plan';
import { point, track } from '../../world/park/track';
import type { Offer } from '../Interact';
import type { Toy } from '../play/kit';
import { Walkup } from '../play/walkup';
import { clamp, CREW, Fleet, near, Rider, wrap, type ParkCtx } from './kit';

const CARS = 8, PITCH = 1.5, SEAT = 0.33, M = track.marks, L = track.length;
const COLORS = [0x2f9fa4, 0xe2583f];
/** Which of the seats on the far side have a passenger already, and who. */
const MATES: readonly [row: number, who: number][] = [[0, 0], [2, 1], [3, 2], [5, 3], [6, 0]];
const T = point(), V = new THREE.Vector3(), W = new THREE.Vector3(), X = new THREE.Vector3(), Q = new THREE.Quaternion(), QL = new THREE.Quaternion(), QT = new THREE.Quaternion(), E = new THREE.Euler(), M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), LOOK = new THREE.Matrix4();
/** The camera from outside, at the distance most people walk about with: metres behind the player's car, and above it at rest and at speed. */
const BACK = 3.2, OVER = 1.45, FAST = 0.95, USUAL = 6.5;
/** How far a head turns on the shoulders of somebody strapped into a seat; from outside one can look all the way round. */
const NECK = 1.5;
/** After this many seconds without a hand on the camera it glides back to the ride's own angle. */
const REST = 2.5;
const row = (i: number): number => (3.5 - i) * PITCH;

type Mode = 'stand' | 'close' | 'run';

/** 飞鱼号: the train, its way round and whoever sits in it. */
export class Coaster implements Toy {
  /** where the middle of the train is, and how fast it goes */
  s: number = M.station; v = 0;
  mode: Mode = 'stand';
  /** the row the player sits in, or -1 */
  row = -1;
  /** a picture to be taken from beside the track at this moment (Game takes it) */
  wish: { at: THREE.Vector3; to: THREE.Vector3; up: THREE.Vector3 } | null = null;
  /** the player's car, for the pets */
  readonly car = new THREE.Object3D();
  private frames = Array.from({ length: CARS }, () => new THREE.Matrix4());
  private cars: Fleet; private nose: Fleet; private bars: Fleet; private crew: Fleet[];
  private bar = 1; private wait = 0; private idle = 25; private gone = 0; private cheer = 0; private arms = 0; private look = { x: 0, y: 0, t: 0 }; private top = 0; private shot = false; private chain = 0; private wet = 0;
  private walk: Walkup; private rider: Rider;
  private cam = new THREE.Quaternion(); private camAt = new THREE.Vector3(); private live = false; private took = false;
  /** the boom's length on the way to the one that is wanted, and how fast the view is gliding back */
  private reach = USUAL; private homing = 0;
  /** changing between the two views: the lens as seen from the car, and how far the change has come */
  private wasFirst = false; private blend = 1; private lens = new THREE.Vector3(); private lensQ = new THREE.Quaternion(); private from = new THREE.Vector3(); private fromQ = new THREE.Quaternion(); private wide = 0; private fromWide = 0;
  private jolt = new THREE.Vector3(); private g = 0;

  constructor(private ctx: ParkCtx) {
    this.cars = new Fleet(ctx, 'trainCar', CARS, (i) => COLORS[i % 2]); this.nose = new Fleet(ctx, 'trainNose', 1, () => COLORS[0]); this.bars = new Fleet(ctx, 'trainBar', CARS);
    this.crew = CREW.map((name, k) => new Fleet(ctx, name, Math.max(1, MATES.filter((m) => m[1] === k).length)));
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y)); this.rider = new Rider(ctx.player);
    this.car.matrixAutoUpdate = false; ctx.group.add(this.car);
    this.lay();
  }

  /** The camera on its boom: the distance chosen with the wheel or a pinch, and how the player likes the mouse. */
  rig: { dist: number; sensitivity: number; invertY: boolean } = { dist: USUAL, sensitivity: 1, invertY: false };
  /** Set each frame: the player looks through their own eyes. */
  first = false;

  get busy(): boolean { return this.row >= 0; }
  /** Metres gone since the station. */
  private get far(): number { return track.mod(this.s - M.station); }
  get moving(): boolean { return this.mode === 'run'; }

  offer(player: Player): Offer | null {
    if (this.busy || this.walk.busy) return null;
    const p = player.pos, [x, z] = within(STATION, p.x, p.z);
    if (Math.abs(x) > STATION.w || z < 0.5 || z > STATION.d1 || Math.abs(p.y - STATION.y - STATION.stage) > 0.8) return null;
    if (this.mode !== 'stand') { const left = Math.ceil((L - this.far) / 8.5 / 5) * 5; return { text: `飞鱼号在路上，约 ${Math.max(5, left)} 秒后回站`, at: null, act: () => {} }; }
    if (z > 2.9) return null;
    const i = clamp(Math.round(3.5 - x / PITCH), 0, CARS - 1);
    return { text: `坐飞鱼号 · 第 ${i + 1} 排`, hint: '沿站台走可以换一排 · 第一排看得最清楚，最后一排甩得最狠', at: null, act: () => this.board(i) };
  }

  private board(i: number): void {
    const pl = this.ctx.player;
    if (pl.state !== 'ground') return;
    const [x, z] = STATION.at(row(i), 1.35);
    this.idle = 20;
    this.walk.start({ x, z, yaw: STATION.yaw + Math.PI / 2, y: STATION.y + STATION.stage }, () => {
      const at = pl.pos.clone();
      pl.startPose('chair', { x: at.x, z: at.z, y: at.y, lock: true });
      this.row = i; this.rider.board(at, pl.yaw); this.wait = 1.6; this.mode = 'stand'; this.look.x = this.look.y = 0; this.live = false; this.shot = false;
      this.ctx.face(STATION.yaw + Math.PI / 2, 0.1);
      this.ctx.sound.gongs(at.x, at.y + 2, at.z);
      this.go = true;
    });
  }
  private go = false;

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.busy) return;
    if (this.mode === 'stand' && !this.go) { offer('下车', () => this.leave()); hint('空格 再来一圈'); } else hint(this.mode === 'run' ? '空格 举起双手 · 鼠标 转视角 · 滚轮 拉近拉远' : '坐稳啦，压杠放下来了');
  }

  private leave(): void {
    const i = this.row, [x, z] = STATION.at(row(i), 1.75);
    this.row = -1; this.go = false; this.idle = 25;
    this.ctx.player.endPose(x, z, STATION.y + STATION.stage); this.ctx.player.yaw = STATION.yaw; this.ctx.face(STATION.yaw, 0.12);
    this.ctx.player.character.face({});
  }

  /** One of the cars at its place; the train is stiff, so it is one table for all of them. */
  private lay(): void {
    for (let i = 0; i < CARS; i++) {
      track.at(this.s + row(i), T);
      const m = this.frames[i];
      m.makeBasis(X.copy(T.r).negate(), T.u, T.t).setPosition(V.copy(T.p).addScaledVector(T.u, -track.heart));
      this.cars.set(i, m); if (!i) this.nose.set(0, m);
      this.bars.set(i, M4.copy(m).multiply(M5.makeRotationX(-1.95 * this.bar).setPosition(0, 0.72, -0.52)));
    }
    const n = this.crew.map(() => 0), hop = this.mode === 'run' ? clamp(1 - this.g, 0, 1) * 0.05 : 0;
    for (const [r, k] of MATES) {
      const sway = Math.sin(this.s * 0.9 + r * 2) * Math.min(0.12, this.v * 0.006);
      M4.makeRotationZ(sway).setPosition(SEAT, 0.49 + hop, -0.1); if (r === this.row) M4.makeScale(0.001, 0.001, 0.001);        // that seat is kept for the dog
      this.crew[k].set(n[k]++, M5.copy(this.frames[r]).multiply(M4));
    }
    for (const f of [this.cars, this.nose, this.bars, ...this.crew]) f.done();
    if (this.row >= 0) { this.car.matrix.copy(this.frames[this.row]); this.car.matrixWorldNeedsUpdate = true; this.car.updateMatrixWorld(true); }
  }

  update(dt: number, _time: number, input: Input | null): void {
    this.walk.update(dt);
    const pl = this.ctx.player, cam = this.ctx.camera.position, mid = V.set(T.p.x, T.p.y, T.p.z).clone(), away = Math.hypot(cam.x - STATION.x, cam.z - STATION.z);
    if (this.row < 0 && !this.walk.busy && pl.state === 'ground' && away < 40) this.edge(pl);
    if (this.row >= 0 && (pl.state !== 'pose' || !pl.poseLock)) { this.row = -1; this.go = false; }
    if (this.row < 0 && this.mode === 'stand' && away > 420) return;
    this.drive(dt, away, input);
    this.lay();
    track.at(this.s, T); mid.copy(T.p);
    this.noises(dt, mid);
    if (this.row < 0) return;
    // ---- the player
    const f = this.frames[this.row];
    if (input) this.turn(dt, input);
    if (input?.hit('Space')) { if (this.mode === 'stand' && !this.go) { this.go = true; this.wait = 0.6; this.ctx.sound.gongs(pl.pos.x, pl.pos.y + 2, pl.pos.z); } else if (this.mode === 'run') this.cheer = this.cheer > 0.4 ? 0 : 3.2; }
    this.cheer = Math.max(0, this.cheer - dt); this.arms = near(this.arms, this.cheer > 0 ? 1 : 0, 9, dt);
    this.rider.sit(f, -SEAT, 0.49, -0.1, 0, dt);
    const x = -SEAT, w = 1 - this.bar, a = this.arms, shake = Math.sin(this.s * 1.7) * 0.02 * Math.min(1, this.v / 15);
    for (const [side, e] of [['L', 1], ['R', -1]] as const) {
      this.rider.foot(side, f, x + e * 0.1, 0.33, 0.44);
      if (a < 0.98) { const c = Math.cos(-1.95 * this.bar), n = Math.sin(-1.95 * this.bar); this.rider.hand(side, f, x + e * 0.1, 0.72 + 0.155 * c - 0.762 * n, -0.52 + 0.155 * n + 0.762 * c, w * (1 - a)); }
      if (a > 0.02) this.rider.hand(side, f, x + e * 0.27 + shake, 1.93 + shake, 0.02, a, [-e * 0.2, 0, 1], [0, 1, 0.2]);
    }
    const thrill = this.mode === 'run' && this.v > 9 ? 1 : 0.25;
    pl.character.face({ smile: thrill });
  }

  /** Looking about comes on top of the ride's own camera, which it goes back to by itself. */
  private turn(dt: number, input: Input): void {
    const l = this.look, s = this.rig.sensitivity;
    l.x -= input.lookX * 0.0024 * s; l.y += input.lookY * 0.0022 * s * (this.rig.invertY ? -1 : 1);
    l.x = this.first ? clamp(l.x, -NECK, NECK) : wrap(l.x);
    l.y = this.first ? clamp(l.y, -1.2, 1) : clamp(l.y, -1.15, 0.75);
    if (input.lookX || input.lookY || input.wheel) { l.t = REST; this.homing = 0; return; }
    l.t -= dt;
    if (l.t > 0) return;
    this.homing = near(this.homing, 2.2, 1.5, dt);
    l.x = near(l.x, 0, this.homing, dt); l.y = near(l.y, 0, this.homing, dt);
  }

  /** Nobody steps over the edge of the platform on to the rails. */
  private edge(pl: Player): void {
    const [x, z] = within(STATION, pl.pos.x, pl.pos.z), up = pl.pos.y - STATION.y - STATION.stage;
    if (Math.abs(x) > STATION.w || z > 1.12 || z < 0.4 || up < -0.3 || up > 2) return;
    [pl.pos.x, pl.pos.z] = STATION.at(x, 1.12);
  }

  private drive(dt: number, away: number, input: Input | null): void {
    const snd = this.ctx.sound, p = STATION;
    if (this.mode === 'stand') {
      this.v = 0; this.bar = near(this.bar, 1, 5, dt);
      if (this.row >= 0) { if (this.go && this.rider.settled && (this.wait -= dt) <= 0) this.close(); return; }
      // every now and then it goes round with the sailors alone, for whoever is in the park to see
      const pl = this.ctx.player.pos, [x, z] = within(STATION, pl.x, pl.z), here = Math.abs(x) < 11 && z > 0 && z < 9;
      if (this.walk.busy || here) this.idle = Math.max(this.idle, 12); else if (away < 260 && input) this.idle -= dt;
      if (this.idle <= 0) this.close();
      return;
    }
    if (this.mode === 'close') {
      this.bar = Math.max(0, this.bar - dt / 0.8);
      if (this.bar === 0 && (this.wait -= dt) <= 0) { this.mode = 'run'; this.gone = 0; this.top = 0; this.v = 0; snd.hiss(p.x, p.y + 0.3, p.z, 0.7); }
      return;
    }
    const far = this.far, left = L - far, was = this.v;
    let want = far < 34 ? 2.6 : track.at(this.s, T).v;
    if (left < 26) want = Math.min(Math.max(want, 2.2), Math.sqrt(1.7 * left) + 0.04);
    this.v = far < 60 && want > this.v ? Math.min(want, this.v + 1.3 * dt) : want;
    this.g = dt > 0 ? (this.v - was) / dt / 9.8 : 0;
    const step = Math.min(this.v * dt, left);
    this.s = track.mod(this.s + step); this.gone += step; this.top = Math.max(this.top, this.v);
    if (this.row >= 0 && !this.shot && this.gone > 100) {
      const mine = track.mod(this.s + row(this.row));
      if (mine > 27 && mine < 40) {
        this.shot = true; track.at(mine + 6.5, T);
        this.wish = { at: T.p.clone().addScaledVector(T.u, 2.0).addScaledVector(T.r, 1.5), to: track.at(mine, T).p.clone().addScaledVector(T.u, 0.25).addScaledVector(T.r, 0.3), up: T.u.clone() };
      }
    }
    if (left - step < 0.03 || (this.gone > L / 2 && far + step >= L)) this.arrive();
  }

  private close(): void { this.mode = 'close'; this.wait = 0.5; this.go = false; this.ctx.sound.lock(STATION.x, STATION.y + 1, STATION.z); }

  private arrive(): void {
    this.s = M.station; this.v = 0; this.mode = 'stand'; this.idle = 45; this.go = false;
    this.ctx.sound.hiss(STATION.x, STATION.y + 0.4, STATION.z, 0.9);
    if (this.row < 0) return;
    const n = this.ctx.store.add('park.coaster');
    this.ctx.notify(n === 1 ? `最高时速 ${Math.round(this.top * 3.6)} 公里，你挺过来了！俯冲时抓拍的照片在手账相册里` : `最高时速 ${Math.round(this.top * 3.6)} 公里 · 第 ${n} 次坐飞鱼号`);
  }

  private noises(dt: number, mid: THREE.Vector3): void {
    const { sound } = this.ctx, run = this.mode === 'run', v = run ? this.v : 0, k = Math.min(1, v / 28), own = this.row >= 0;
    sound.hold('roar', own ? null : mid, run ? (own ? 0.05 + 0.3 * k * k : 0.07 + 0.55 * k * k) : 0, 130 + 520 * k, 16, 300);
    sound.hold('wind', null, own && run ? 0.42 * k ** 1.6 : 0, 500 + 1500 * k);
    const at = track.mod(this.s);
    if (run && at > M.lift - 4 && at < M.top - 2) { this.chain += this.v * dt; if (this.chain > 0.62) { this.chain = 0; sound.notch(mid.x, mid.y, mid.z, own ? 0.75 : 1); } }
    // spray where it skims the sea
    this.wet -= dt;
    if (run && this.wet < 0 && mid.y < 5.2 && v > 18 && this.ctx.world.terrainAt(mid.x, mid.z) < -0.4) { this.wet = 1.4; this.ctx.audio.playAt('splash_big', mid.x, 0, mid.z, 0.7, 14, 200, 0.85); }
  }

  // ------------------------------------------------------------------ the camera
  /** It has the camera while the player is aboard. */
  get filming(): boolean { return this.row >= 0 && this.rider.settled; }

  /**
   * Their own eyes: with the train through everything, head over heels too. From outside: behind the car and above it on the side of the
   * riders, so that no part of the steelwork comes in between; from there it can be turned all the way round and moved nearer and farther.
   */
  view(cam: THREE.PerspectiveCamera, first: boolean, fov: number, dt: number): void {
    this.first = first;
    if (!this.filming) { if (this.took) { this.took = this.live = false; cam.fov = fov; cam.updateProjectionMatrix(); } return; }
    const k = Math.min(1, this.v / 28), f = this.frames[this.row], c = this.ctx.player.character, mine = this.s + row(this.row);
    Q.setFromRotationMatrix(LOOK.extractRotation(f));
    if (!this.live) { this.cam.copy(Q); this.live = true; this.reach = this.rig.dist; this.blend = 1; this.wasFirst = first; }
    if (first !== this.wasFirst) { this.wasFirst = first; this.blend = 0; this.from.copy(this.lens); this.fromQ.copy(this.lensQ); this.fromWide = this.wide; this.cam.copy(Q); if (!first) this.reach = this.rig.dist; }
    this.took = true;
    this.cam.slerp(Q, 1 - Math.exp(-dt * (first ? 16 : 6)));
    this.reach = near(this.reach, this.rig.dist, 9, dt);
    const rattle = 0.007 * k * k;
    this.jolt.set(Math.sin(this.s * 2.9) + Math.sin(this.s * 4.7), Math.sin(this.s * 3.7) + Math.sin(this.s * 6.1), 0).multiplyScalar(rattle);
    if (first) {
      c.neck(this.camAt);
      QL.setFromEuler(E.set(-this.look.y, Math.PI + this.look.x, 0, 'YXZ'));
      cam.quaternion.copy(this.cam).multiply(QL);
      cam.position.copy(this.camAt).add(V.set(this.jolt.x, 0.23 + this.jolt.y, 0.13).applyQuaternion(Q));
      this.wide = 13 * k;
    } else {
      const far = this.reach / USUAL, at = this.camAt.copy(track.at(mine, T).p);
      track.at(mine - BACK * far, T);
      W.copy(T.u).multiplyScalar(0.72).addScaledVector(UP, 0.28).normalize();
      const out = V.copy(T.p).addScaledVector(T.r, 0.35).addScaledVector(W, (OVER + FAST * THREE.MathUtils.smoothstep(this.v, 0.5, 4)) * far).sub(at);      // (from the car to the lens)
      out.applyAxisAngle(W, this.look.x); X.crossVectors(W, out).normalize(); out.applyAxisAngle(X, -this.look.y);
      cam.position.copy(at).add(out).add(this.jolt);
      const g = Math.max(this.ctx.world.terrainAt(cam.position.x, cam.position.z), 0) + 0.45; if (cam.position.y < g) cam.position.y = g;
      LOOK.lookAt(cam.position, X.copy(at).addScaledVector(W, 0.45), W); cam.quaternion.setFromRotationMatrix(LOOK);
      this.wide = 9 * k;
    }
    // from one view into the other the lens flies, along with the train
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / 0.32);
      const e = THREE.MathUtils.smoothstep(this.blend, 0, 1);
      cam.position.lerpVectors(V.copy(this.from).applyMatrix4(f), W.copy(cam.position), e);
      cam.quaternion.slerpQuaternions(QL.copy(Q).multiply(this.fromQ), QT.copy(cam.quaternion), e);
      this.wide = THREE.MathUtils.lerp(this.fromWide, this.wide, e);
    }
    this.lens.copy(cam.position).applyMatrix4(M4.copy(f).invert()); this.lensQ.copy(Q).invert().multiply(cam.quaternion);
    cam.fov = fov + this.wide;
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
}
