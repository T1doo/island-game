import * as THREE from 'three';
import type { AudioSystem } from '../../audio';
import type { Input } from '../../core/Input';
import type { CameraRig } from '../../player/CameraRig';
import type { Character } from '../../player/Character';
import type { Player } from '../../player/Player';
import { beside, PLATFORM, railAt, railNear, STOPS, TANK } from '../../world/rail/line';
import { bellAt, HAMLET, spoutHinge, stationFrame, type Frame } from '../../world/rail/Stations';
import type { Block, Mover, World } from '../../world/World';
import type { Offer, OfferNow } from '../Interact';
import type { Models, Store } from '../play/kit';
import { seat } from '../play/kit';
import type { Synth } from '../play/Synth';
import { clamp, ease, wrap } from '../sail/ctx';
import { Puffs } from '../vehicles/fx';
import { BEHIND, BLOCKS, C, F, FIRST, LAST, layOn, LENGTH, nearestStop, SEATS, type Seat } from './consist';
import { Gauges } from './Gauges';
import { AXLES, buildTrain, CARS, HALF, loadTrain, moveRods, setLight, type CarKind, type TrainModel } from './model';
import { SHOVEL, shovelAt, type Toss } from './shovel';
import { TrainSound } from './sound';
import { SPEC } from './spec.gen';

export interface TrainHost {
  world: World; player: Player; rig: CameraRig; audio: AudioSystem; synth: Synth; models: Models; store: Store;
  notify: (text: string) => void;
  hour: () => number;
  /** seen through the player's eyes? */
  first: () => boolean;
  /** Everybody and everything that might stand on the track: called with a function that takes a place and a radius. */
  others: (each: (x: number, y: number, z: number, r: number) => void) => void;
}

/** Metres per second: what the driver runs at, and what she can do flat out in the player's hands. */
const CRUISE = 6.4, TOP = 9.2;
/** Seconds at a station before she goes on. */
const WAIT = 38;
/** Where one stands in the cab for the work there, in the space of the engine. */
const AT = { drive: [-0.54, -1.3], fire: [0.05, -1.72], whistle: [0.45, -1.32] } as const;
const V = new THREE.Vector3(), W = new THREE.Vector3(), D = new THREE.Vector3(), M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** The driver's places in the cab: at the handles, across from the player who drives, out of the way of the shovel. */
const PLACE = [-0.54, -1.28], OTHER = [0.52, -1.16], ASIDE = [-0.6, -1.16], BASE = new THREE.Vector3(), S = new THREE.Vector3();

/** One vehicle as something solid that moves. */
class Wagon implements Mover {
  readonly matrix = new THREE.Matrix4();
  readonly inverse = new THREE.Matrix4();
  readonly old = new THREE.Matrix4();
  readonly radius: number;
  readonly at = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  oldYaw = 0;
  private half: number;
  constructor(readonly i: number, readonly kind: CarKind) { this.half = HALF[kind]; this.radius = this.half + 2; }
  near(): readonly Block[] { return BLOCKS[this.kind]; }
  covers(p: THREE.Vector3): boolean { return Math.abs(p.x) < 1.12 && p.y > 0.15 && p.y < 3.4 && Math.abs(p.z) < this.half + 0.16; }
  dry(): boolean { return true; }
  lay(nose: number): void {
    this.old.copy(this.matrix); this.oldYaw = this.at.yaw;
    layOn(this.i, nose, this.at);
    this.matrix.compose(V.set(this.at.x, this.at.y, this.at.z), Q.setFromEuler(E.set(this.at.pitch, this.at.yaw, 0, 'YXZ')), ONE);
    this.inverse.copy(this.matrix).invert();
  }
  /** its space to the world */
  out(x: number, y: number, z: number, to: THREE.Vector3): THREE.Vector3 { return to.set(x, y, z).applyMatrix4(this.matrix); }
}

type Mode = 'stand' | 'run' | 'hand';
interface Job { kind: 'shovel'; t: number; from: 'tender' | 'stage'; fed: boolean; took: boolean }

/**
 * The little steam train 茶山号: engine, tender and two open carriages. By itself it keeps going to and fro between the three stations
 * with its driver; one can ride along, walk about in it while it runs, feed the fire, blow the whistle, take the regulator, fill the
 * tender with water and coal, and have a ticket stamped.
 */
export class Train {
  readonly group = new THREE.Group();
  readonly wagons = CARS.map((k, i) => new Wagon(i, k));
  model: TrainModel | null = null;
  readonly ready: Promise<void>;
  /** where the front beam is on the line, and how fast it goes (positive: away from the hamlet) */
  nose = STOPS[0].nose; speed = 0;
  mode: Mode = 'stand';
  /** the station she stands at or is on the way to, and which way the round goes on */
  goal = 0; private onward = 1;
  private wait = WAIT;
  /** fire on the grate, steam in the boiler, coal and water in the tender: all 0 to 1 */
  fire = 0.62; steam = 0.8; coal = 0.8; water = 0.8;
  /** the regulator, which way the lever lies, the brake */
  reg = 0; lever: 1 | -1 = 1; brake = 0;
  /** the player has the regulator */
  driving = false;
  private job: Job | null = null;
  private lastFed = -100;
  private clock = 0;
  private turned = 0; private beat = 0; private joints = CARS.map(() => 0);
  private door = 0; private cord = 0; private bellSwing = 0; private bellVel = 0; private leverAt = 0.3; private regAt = 0;
  private tooting = 0; private blow = 0; private squealIn = 0;
  private drops = { smoke: 0, steam: 0 };
  private blockedFor = 0; private warned = 0;
  /** which vehicle carries the player */
  aboard = -1;
  private filling = 0; private hung = 0; private spout: THREE.Group; private hinge: THREE.Vector3;
  private cups: { mesh: THREE.Group; swing: number; vel: number; f: Frame; x: number; z: number }[] = [];
  private stamp: THREE.Group; private stampAt: THREE.Vector3; private stampT = -1;
  private said = new Set<string>();
  readonly puffs = new Puffs();
  readonly sound: TrainSound;
  readonly gauges: Gauges;
  /** the driver's place in the cab, for whoever plays the part: feet, turn and what he is at */
  readonly driver: { pos: THREE.Vector3; yaw: number; hands: ((ch: Character) => void) | null; act: (clip: string | null) => void } = { pos: new THREE.Vector3(), yaw: 0, hands: null, act: () => {} };
  private post = new THREE.Vector2(-0.54, -1.28);

  constructor(private host: TrainHost) {
    const { world, models } = host;
    this.group.name = 'train';
    this.sound = new TrainSound(host.audio);
    this.gauges = new Gauges();
    this.group.add(this.puffs.points);
    this.puffs.points.name = 'train-puffs';
    // she takes up her round where the clock of the last visit left it, more or less: at a station
    for (const w of this.wagons) { w.lay(this.nose); w.old.copy(w.matrix); world.movers.push(w); }
    this.hinge = spoutHinge(world);
    this.spout = models.spawn('railSpout'); this.spout.rotation.order = 'YXZ'; this.spout.position.copy(this.hinge); this.group.add(this.spout);
    { const p = railAt(TANK.s); this.spoutYaw = this.spout.rotation.y = Math.atan2(p.dz * Math.sign(TANK.off), -p.dx * Math.sign(TANK.off)); }
    for (const s of STOPS) {
      const f = stationFrame(s), [bx, bz] = bellAt(s.id), mesh = models.spawn('railBellCup'), p = f.at(bx, PLATFORM + 2.02, bz + 0.3);
      mesh.position.set(...p); mesh.rotation.order = 'YXZ'; mesh.rotation.y = f.yaw; this.group.add(mesh);
      this.cups.push({ mesh, swing: 0, vel: 0, f, x: p[0], z: p[2] });
    }
    this.stamp = models.spawn('railStamp');
    { const f = stationFrame(STOPS[0]), p = f.at(...HAMLET.stamp); this.stampAt = new THREE.Vector3(...p); this.stamp.position.copy(this.stampAt); this.stamp.rotation.y = f.yaw + 0.3; this.group.add(this.stamp); }
    this.ready = loadTrain().then((pack) => { this.model = buildTrain(pack); this.group.add(this.model.root); this.draw(0); });
  }

  // ------------------------------------------------------------------ for the rest of the game
  /** 'footplate' at the regulator, 'stoke' with the shovel, else '' */
  get ride(): '' | 'footplate' | 'stoke' { return this.driving ? 'footplate' : this.job ? 'stoke' : ''; }
  /** Is the player in the cab? */
  get inCab(): boolean { return this.aboard === 0 && this.host.player.pos.y > 0 && V.copy(this.host.player.pos).applyMatrix4(this.wagons[0].inverse).z < -0.6; }
  /** What the pets ride in while the player is on the train: the same carriage, or the tender behind the cab. */
  get carriage(): THREE.Object3D | null { return this.model && this.aboard >= 0 ? this.model.cars[Math.max(1, this.aboard)].root : null; }

  /** Does somebody at this place stand in the way of the train, or in it? For people and animals that walk about. */
  blocks(x: number, z: number, r: number): boolean {
    const n = railNear(x, z, 3 + r);
    return !!n && Math.abs(n.off) < 1.1 + r && n.s < this.nose + 0.5 + r && n.s > this.nose - LENGTH - r;
  }

  // ------------------------------------------------------------------ what can be done
  offer(player: Player): Offer | null {
    const p = player.pos;
    if (!railNear(p.x, p.z, 9)) return null;
    if (this.aboard === 0 && this.inCab) return this.offerCab(player);
    if (this.aboard >= 2) return this.offerSeat(player, this.aboard);
    return this.offerStation(player);
  }

  private offerCab(player: Player): Offer | null {
    const l = V.copy(player.pos).applyMatrix4(this.wagons[0].inverse), x = l.x, z = l.z;
    let best: keyof typeof AT = 'fire', d = 1e9;
    for (const k of ['drive', 'fire', 'whistle'] as const) { const q = Math.hypot(x - AT[k][0], z - AT[k][1]); if (q < d) { d = q; best = k; } }
    const handle = (out: THREE.Vector3) => { this.cordEnd(out); };
    if (best === 'whistle') return { text: '拉汽笛', at: handle, knob: true, act: () => this.toot(1.5), hint: '站到右边可以自己开火车，站到后面可以铲煤' };
    if (best === 'drive') return { text: '我来开火车', at: null, act: () => this.takeOver(), hint: '站到左边可以拉汽笛，站到后面可以铲煤' };
    if (this.coal < 0.04) return { text: '煤用完了，回渔村站装煤', at: null, act: () => {} };
    return { text: '铲煤 · 往炉子里添一锹', at: null, act: () => this.shovel('tender'), hint: this.steam > 0.85 ? '汽压很足' : this.fire < 0.35 ? '炉火小了，快添煤' : undefined };
  }

  private offerSeat(player: Player, i: number): Offer | null {
    const w = this.wagons[i], l = V.copy(player.pos).applyMatrix4(w.inverse), lx = l.x, ly = l.y, lz = l.z;
    if (Math.abs(ly - C) > 0.5) return null;
    let best: Seat | null = null, d = 0.72;
    for (const s of SEATS[CARS[i]] ?? []) { const q = Math.hypot(s.x - lx, s.z + (s.tail ? 0 : Math.cos(s.yaw) * 0.25) - lz); if (q < d) { d = q; best = s; } }
    const s = best;
    return s && { text: s.tail ? '坐到车尾看风景' : '坐到窗边', at: null, act: () => { w.out(s.x, s.y, s.z, W); player.sitOn(W.x, W.z, W.y, w.at.yaw + s.yaw); } };
  }

  private offerStation(player: Player): Offer | null {
    const p = player.pos;
    for (let i = 0; i < STOPS.length; i++) {
      const c = this.cups[i];
      if (Math.hypot(p.x - c.x, p.z - c.z) < 1.15 && Math.abs(p.y - (c.f.y + PLATFORM)) < 0.8) {
        const here = this.mode === 'stand' && this.goal === i, coming = this.mode === 'run' && this.goal === i;
        return { text: here ? '摇铃 · 让火车发车' : coming ? '摇铃' : '摇铃 · 叫小火车过来', at: (o) => { o.set(c.x, c.f.y + PLATFORM + 1.28, c.z); }, knob: true, act: () => this.ring(i) };
      }
    }
    // on the ground beside the cab: two treads lead up to it, or in one go
    if (this.mode === 'stand' || Math.abs(this.speed) < 0.2) {
      const w = this.wagons[0], l = V.copy(p).applyMatrix4(w.inverse);
      if (Math.abs(l.x) > 0.8 && Math.abs(l.x) < 2 && Math.abs(l.z + 1.75) < 0.9 && l.y < 0.7 && l.y > -1) return { text: '上驾驶室', at: null, act: () => { w.out(0.15 * Math.sign(l.x), F, -1.7, W); this.host.player.teleport(W.x, W.z, W.y + 0.02); }, hint: '可以自己开火车、铲煤、拉汽笛' };
    }
    if (p.distanceTo(this.stampAt) < 1.75 && this.stampT < 0 && Math.abs(p.y - (this.stampAt.y - 0.98)) < 0.6) return { text: '盖纪念戳 · 领一张车票', at: this.stampAt, knob: true, act: () => { this.stampT = 0; } };
    // beside the tank and the coal stage, while the tender stands there
    if (!this.atTank) return null;
    const n = railNear(p.x, p.z, 4);
    if (!n || Math.abs(n.s - TANK.s) > 1.5) return null;
    if (n.off > 0.8 && n.off < 3.6) return this.filling > 0 ? null : { text: this.water > 0.97 ? '水已经加满了' : '拉下水鹤 · 给火车加水', at: this.hinge.clone().setY(p.y + 1.5), knob: true, act: () => { if (this.water <= 0.97) { this.filling = 8; this.sound.steam(this.hinge.x, this.hinge.y, this.hinge.z, 0.3, 0.4); } } };
    if (n.off < -0.8 && n.off > -3.2) return this.coal > 0.97 ? { text: '煤已经装满了', at: null, act: () => {} } : { text: '铲煤 · 往煤水车上装', at: null, act: () => this.shovel('stage') };
    return null;
  }
  private get atTank(): boolean { return Math.abs(this.speed) < 0.05 && Math.abs(this.nose - STOPS[0].nose) < 1.2; }

  overlay(offer: OfferNow, hint: (text: string) => void): void {
    if (this.job) { hint(this.job.from === 'tender' ? '一锹煤，稳稳送进炉膛' : '把煤扬到煤水车上'); return; }
    if (!this.driving) return;
    hint('W 开大汽门 · S 关小 · 空格 刹车 · R 换前进后退 · Q 汽笛');
    offer('把火车交还司机', () => this.giveBack());
  }

  // ------------------------------------------------------------------ actions
  private once(key: string, text: string): void { if (!this.said.has(key)) { this.said.add(key); this.host.notify(text); } }

  /** Blow the whistle for so many seconds. */
  toot(seconds: number): void { this.tooting = Math.max(this.tooting, seconds); }

  private takeOver(): void {
    const pl = this.host.player;
    pl.startPose('footplate', { lock: true, yaw: this.wagons[0].at.yaw });
    if (pl.state !== 'pose') return;
    this.driving = true; this.mode = 'hand';
    if (Math.abs(this.speed) > 0.3) this.lever = this.speed > 0 ? 1 : -1; else if (this.nose > LAST - 6) this.lever = -1; else if (this.nose < FIRST + 6) this.lever = 1;
    this.reg = Math.abs(this.speed) > 0.3 ? 0.5 : 0;
    this.host.rig.yaw = this.wagons[0].at.yaw + (this.lever > 0 ? Math.PI : 0); this.host.rig.pitch = 0.22;
    this.host.notify(this.lever > 0 ? '火车交给你了，往长浪滩开' : '火车交给你了，往渔村倒着开');
  }

  private giveBack(): void {
    if (!this.driving) return;
    this.driving = false;
    const p = this.wagons[0].out(-0.1, F, -1.6, W);
    this.host.player.endPose(p.x, p.z, p.y);
    this.resume();
  }

  /** The driver goes on from wherever she is. */
  private resume(): void {
    this.brake = 0;
    const k = nearestStop(this.nose);
    if (Math.abs(this.speed) < 0.4 && Math.abs(STOPS[k].nose - this.nose) < 2.5) { this.goal = k; this.mode = 'stand'; this.wait = 20; this.speed = 0; return; }
    const dir = Math.abs(this.speed) > 0.4 ? Math.sign(this.speed) : this.lever;
    const ahead = STOPS.map((s, i) => ({ i, d: (s.nose - this.nose) * dir })).filter((s) => s.d > this.stopping() + 1).sort((a, b) => a.d - b.d)[0];
    this.goal = ahead ? ahead.i : k; this.mode = 'run'; this.onward = Math.sign(STOPS[this.goal].nose - this.nose) || 1;
  }

  private ring(i: number): void {
    const c = this.cups[i];
    c.vel += 5.5; this.host.synth.bell(c.x, c.f.y + PLATFORM + 1.8, c.z, 1.45, 0.9);
    setTimeout(() => this.host.synth.bell(c.x, c.f.y + PLATFORM + 1.8, c.z, 1.45, 0.7), 420);
    if (this.mode === 'hand') return;
    if (this.mode === 'stand' && this.goal === i) { this.wait = Math.min(this.wait, 4); this.host.notify('小火车准备发车了，快上车'); return; }
    if (this.mode === 'run' && this.goal === i) { this.host.notify('小火车正在往这里开'); return; }
    // she comes straight here, turning round where she has to
    if (this.mode === 'stand') this.wait = Math.min(this.wait, 2);
    this.called = i;
    const d = Math.abs(STOPS[i].nose - this.nose);
    this.host.notify(`小火车听见铃声了，大约 ${Math.max(10, Math.round((d / CRUISE + 9) / 5) * 5)} 秒后进站`);
  }
  private called = -1;

  shovel(from: Job['from']): void {
    const pl = this.host.player;
    pl.startPose(from === 'tender' ? 'shovel' : 'shovelUp', { lock: true, yaw: this.wagons[0].at.yaw });
    if (pl.state !== 'pose') return;
    this.job = { kind: 'shovel', t: 0, from, fed: false, took: false };
  }

  // ------------------------------------------------------------------ every frame
  private stopping(): number { return (this.speed * this.speed) / (2 * 0.62); }

  /** Before the player moves: she moves, and takes along whoever is aboard. */
  before(dt: number, input: Input | null): void {
    const pl = this.host.player;
    this.clock += dt;
    if (this.driving && (pl.state !== 'pose' || !pl.poseLock)) { this.driving = false; this.resume(); }
    if (this.job && (pl.state !== 'pose' || !pl.poseLock)) this.endJob();
    this.aboard = -1;
    if (pl.state !== 'swim' && pl.state !== 'fly' && pl.state !== 'ride' && Math.hypot(pl.pos.x - this.wagons[1].at.x, pl.pos.z - this.wagons[1].at.z) < 22)
      for (const w of this.wagons) if (w.covers(V.copy(pl.pos).applyMatrix4(w.inverse)) && (this.aboard < 0 || Math.abs(V.z) < HALF[w.kind])) this.aboard = w.i;
    this.run(dt, this.driving ? input : null);
    this.nose += this.speed * dt;
    if (this.nose > LAST || this.nose < FIRST) { this.nose = clamp(this.nose, FIRST, LAST); if (Math.abs(this.speed) > 0.6) this.host.synth.clack(this.wagons[0].at.x, this.wagons[0].at.y + 0.6, this.wagons[0].at.z, 0.5, 1); this.speed = 0; }
    this.turned += (this.speed * dt) / SPEC.wheel;
    for (const w of this.wagons) w.lay(this.nose);
    if (this.aboard >= 0) {
      const w = this.wagons[this.aboard], turn = wrap(w.at.yaw - w.oldYaw);
      M.copy(w.old).invert().premultiply(w.matrix);
      V.copy(pl.pos).applyMatrix4(M).sub(pl.pos);
      pl.pos.add(V); pl.yaw += turn;
      this.host.rig.carry(V.x, V.y, V.z, turn);
    } else this.sweep();
    if (input && this.inCab && !this.job) {
      if (input.hit('KeyQ')) this.toot(0.5);
      if (input.down('KeyQ')) this.tooting = Math.max(this.tooting, 0.12);
    }
  }

  /** Nobody is run over: whoever is still on the track when she has come to them is moved aside. */
  private sweep(): void {
    const pl = this.host.player;
    if (Math.abs(this.speed) < 0.05 || (pl.state !== 'ground' && pl.state !== 'pose')) return;
    for (const w of this.wagons) {
      const l = V.copy(pl.pos).applyMatrix4(w.inverse), h = HALF[w.kind] + 0.35;
      if (Math.abs(l.z) > h || Math.abs(l.x) > 1.25 || l.y < -0.9 || l.y > 0.6) continue;
      const side = l.x >= 0 ? 1 : -1;
      w.out(side * 1.32, l.y, l.z, W); pl.pos.x = W.x; pl.pos.z = W.z;
      return;
    }
  }

  private run(dt: number, input: Input | null): void {
    const p = railAt(this.nose - LENGTH / 2);
    // ---- fire, steam, water
    const pull = this.reg * Math.min(1, 0.35 + Math.abs(this.speed) / 8);
    this.fire = clamp(this.fire - dt * (0.0045 + 0.009 * pull), 0, 1);
    this.water = clamp(this.water - dt * pull * 0.0021, 0, 1);
    const dry = this.water < 0.05 ? 0.5 : 1;
    this.steam = clamp(this.steam + dt * (this.fire * 0.045 * dry - pull * 0.03 - 0.0045), 0, 1.02);
    if (this.steam > 1) this.blow = 1; else if (this.steam < 0.94) this.blow = 0;
    if (this.blow) this.steam -= dt * 0.03;
    this.tend(dt);
    // ---- what is wanted
    let want = 0, gain = 0.42;
    const limit = TOP * (0.42 + 0.58 * Math.min(1, this.steam * 1.15));
    if (this.mode === 'hand') {
      let brake = 0;
      if (input) {
        const up = input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY;
        if (Math.abs(up) > 0.2) this.reg = clamp(this.reg + up * dt * 0.55, 0, 1);
        if (input.hit('KeyR')) {
          if (Math.abs(this.speed) < 0.8) { this.lever = -this.lever as 1 | -1; this.host.synth.clack(this.wagons[0].at.x, this.wagons[0].at.y + 1.4, this.wagons[0].at.z, 1.1, 0.7); this.host.notify(this.lever > 0 ? '挂前进：往长浪滩方向' : '挂后退：往渔村方向'); }
          else this.host.notify('先刹车停稳，再换方向');
        }
        if (input.down('Space')) { brake = 1; this.reg = Math.max(0, this.reg - dt * 1.6); }
      }
      this.brake = ease(this.brake, brake, 5, dt);
      // the ends of the line: the driver looks after the brake
      const room = (this.lever > 0 && this.speed >= 0) || this.speed > 0 ? LAST - this.nose : this.nose - FIRST;
      want = this.lever * this.reg * limit * (1 - 0.3 * clamp(p.grade * this.lever * 8, -0.6, 1));
      gain = 0.3 + 0.35 * this.reg;
      if (room < this.stopping() + 1.5) { want = 0; this.brake = Math.max(this.brake, 0.8); if (room > 0.6 && Math.abs(this.speed) > 1.2) this.once(`end${this.lever}`, '前面就是终点，司机帮你带住了刹车'); }
    } else {
      this.brake = ease(this.brake, 0, 3, dt);
      if (this.mode === 'stand') {
        this.reg = 0;
        if ((this.wait -= dt) < 3 && this.wait + dt >= 3) { this.toot(0.9); this.bellVel += 5; this.host.synth.bell(this.wagons[0].at.x, this.wagons[0].at.y + 2, this.wagons[0].at.z, 1.9, 0.5); }
        if (this.wait <= 0) this.depart();
      } else {
        const left = STOPS[this.goal].nose - this.nose, dir = Math.sign(left);
        if (Math.abs(left) < 0.06 && Math.abs(this.speed) < 0.35) this.arrive();
        else {
          const top = Math.min(CRUISE * (0.55 + 0.45 * Math.min(1, this.steam * 1.5)), Math.sqrt(2 * 0.45 * Math.abs(left)) + 0.12);
          want = dir * top; this.lever = dir > 0 ? 1 : -1;
          if (Math.abs(this.speed) > top + 0.05) { this.reg = ease(this.reg, 0, 3, dt); this.brake = Math.max(this.brake, 0.35); gain = 2.4; } else this.reg = ease(this.reg, 0.62, 0.8, dt);
          if (Math.sign(this.speed) === -dir && Math.abs(this.speed) > 0.05) { want = 0; this.brake = Math.max(this.brake, 0.7); }
        }
      }
    }
    // ---- somebody on the track
    const dir = Math.abs(this.speed) > 0.05 ? Math.sign(this.speed) : Math.sign(want);
    if (dir && this.obstructed(dir)) {
      want = 0; this.reg = Math.min(this.reg, 0.02); this.brake = 1; gain = 3.2;
      if ((this.blockedFor += dt) > 0.05 && this.clock - this.warned > 6) { this.warned = this.clock; this.toot(0.45); setTimeout(() => this.toot(0.45), 700); }
    } else this.blockedFor = 0;
    // ---- and she answers
    const change = want - this.speed, slowing = Math.abs(want) < Math.abs(this.speed) || Math.sign(want) !== Math.sign(this.speed);
    const rate = slowing ? 0.22 + this.brake * 1.5 + (gain > 1 ? gain * 0.5 : 0) : gain + 0.1;
    this.speed += clamp(change, -rate * dt, rate * dt);
    if (Math.abs(this.speed) < 0.012 && want === 0) this.speed = 0;
  }

  private depart(): void {
    let to = this.goal + this.onward;
    if (this.called >= 0 && this.called !== this.goal) to = this.called;
    this.called = -1;
    if (to < 0 || to >= STOPS.length) to = this.goal - this.onward;
    this.onward = Math.sign(to - this.goal); this.goal = to; this.mode = 'run';
    const at = this.wagons[0];
    for (const s of [1, -1]) { at.out(s * 0.66, 0.35, 1.85, V); this.sound.steam(V.x, V.y, V.z, 1.6, 0.8); }
    this.cocks = 2.2;
    if (this.aboard >= 0) this.host.notify(`下一站：${STOPS[to].name}`);
  }
  private cocks = 0;

  private arrive(): void {
    this.speed = 0; this.mode = 'stand'; this.wait = WAIT; this.reg = 0;
    if (this.goal === 0) this.onward = 1; else if (this.goal === STOPS.length - 1) this.onward = -1;
    if (this.called === this.goal) this.called = -1;
    const at = this.wagons[0].at; this.sound.steam(at.x, at.y + 0.5, at.z, 0.9, 0.7);
    if (this.aboard >= 0) {
      const s = STOPS[this.goal], id = `rail.${s.id}`, first = !this.host.store.get(id);
      this.host.notify(`${s.name}站到了`);
      if (first) { this.host.store.set(id, 1); if (STOPS.every((q) => this.host.store.get(`rail.${q.id}`))) setTimeout(() => this.host.notify('三个车站都坐到过了，茶山小火车全线走通！'), 2600); }
    }
  }

  /** The driver looks after fire and tender when nobody else does. */
  private feeding = -1;
  private tend(dt: number): void {
    const helped = this.clock - this.lastFed < 25;
    const l = V.copy(this.host.player.pos).applyMatrix4(this.wagons[0].inverse), cab = this.inCab, free = !this.job && !(cab && Math.hypot(l.x - AT.fire[0], l.z - AT.fire[1]) < 0.75);
    if (this.feeding >= 0) {
      const t = (this.feeding += dt);
      if (t >= 2.12 && t - dt < 2.12) { this.fire = Math.min(1, this.fire + 0.3); this.coal = Math.max(0, this.coal - 0.03); this.flare = 1; }
      if (t > SHOVEL.length || this.job) { this.feeding = -1; if (this.model && !this.job) this.model.shovel.visible = false; }
    } else if (this.fire < (cab ? 0.2 : 0.45) && !helped && free && this.coal > 0.02) this.feeding = 0;
    if (this.fire < 0.12) this.fire = 0.12;       // (she never lets it go out)
    if (this.inCab && this.fire < 0.36 && !this.driving) this.once('low', '炉火小了，拿起铲子添点煤吧');
    if (this.mode === 'stand' && this.atTank && this.wait < WAIT - 6) {
      if (this.water < 0.35 && this.filling <= 0) this.filling = 8;
      if (this.coal < 0.3) this.coal = Math.min(0.75, this.coal + dt * 0.06);
    }
  }

  private look = 0; private inWay = false;
  /** Something on the track ahead, close enough to matter? Asked ten times a second. */
  private obstructed(dir: number): boolean {
    if (this.clock < this.look) return this.inWay;
    this.look = this.clock + 0.1;
    const front = dir > 0 ? this.nose + 0.25 : this.nose - LENGTH - 0.2, reach = 3.2 + this.speed * this.speed / 3.4, pl = this.host.player;
    let hit = false;
    const test = (x: number, y: number, z: number, r: number): void => {
      if (hit) return;
      const n = railNear(x, z, 3 + r);
      if (!n || Math.abs(n.off) > 1.02 + r) return;
      const d = (n.s - front) * dir, up = y - railAt(n.s).y;
      if (up > 0.2 && Math.abs(n.off) > 1.05) return;       // on the edge of a platform one is out of the way
      if (d > -0.9 && d < reach + r && Math.abs(up) < 1.6) hit = true;
    };
    if (this.aboard < 0 && pl.state !== 'fly') test(pl.pos.x, pl.pos.y, pl.pos.z, 0.3);
    this.host.others(test);
    return (this.inWay = hit);
  }

  // ------------------------------------------------------------------ after the player has moved
  after(dt: number, cam: THREE.Vector3, camYaw: number, scale: number, fov: number): void {
    this.sound.listen(cam.x, cam.y, cam.z, camYaw);
    const near = Math.hypot(cam.x - this.wagons[1].at.x, cam.z - this.wagons[1].at.z), m = this.model;
    if (m) {
      m.root.visible = near < 900;
      for (const c of m.cars) { const w = this.wagons[CARS.indexOf(c.kind)].at, far = Math.hypot(cam.x - w.x, cam.z - w.z) > 48; c.near.visible = !far; c.far.visible = far; }
      const close = near < 40;
      for (const k of ['door', 'regulator', 'reverser', 'brake', 'needle', 'cord', 'bell', 'fire'] as const) m.parts[k].visible = close;
      this.draw(dt);
    }
    this.work(dt);
    this.driverAt(dt);
    this.fittings(dt);
    this.noises(dt, near);
    if (near < 420) this.vapour(dt, near);
    this.puffs.setScale(scale, fov); this.puffs.update(dt);
    this.gauges.show(this.aboard >= 0 || this.driving ? this : null, dt);
  }

  /** The player at the regulator, or with the shovel. */
  private work(dt: number): void {
    const pl = this.host.player, w = this.wagons[0], m = this.model;
    if (this.driving && m) {
      w.out(AT.drive[0], F, AT.drive[1], V);
      seat(pl, V.x, V.y, V.z, w.at.yaw, w.at.pitch * 0.5, 0);
      this.handles(pl.character, true);
      return;
    }
    const j = this.job;
    if (!j || !m) return;
    j.t += dt;
    const cab = j.from === 'tender', t = shovelAt(j.t, cab);
    let yaw: number;
    if (cab) { w.out(AT.fire[0], F, AT.fire[1], BASE); yaw = w.at.yaw; }
    else { const p = beside(TANK.s, -1.36), r = railAt(TANK.s); BASE.set(p[0], this.host.world.groundAt(p[0], p[2], r.y), p[2]); yaw = Math.atan2(-r.dz, r.dx); }
    BASE.x -= Math.sin(yaw) * t.step; BASE.z -= Math.cos(yaw) * t.step;
    seat(pl, BASE.x, BASE.y, BASE.z, yaw + t.yaw, 0, 0);
    if (this.host.first()) this.host.rig.pitch = ease(this.host.rig.pitch, cab && j.t > 1.45 && j.t < 2.4 ? 0.98 : t.load && t.lift > 0.1 ? 0.35 : 0.62, 6, dt);
    this.swing(pl.character, BASE, yaw, t);
    if (t.load && !j.took) { j.took = true; this.host.audio.playAt('step_gravel', V.x, V.y, V.z, 0.5, 4, 40); this.coal = clamp(this.coal + (cab ? -0.035 : 0), 0, 1); }
    if (j.took && !t.load && !j.fed) {
      j.fed = true;
      if (cab) { this.fire = Math.min(1, this.fire + 0.24); this.lastFed = this.clock; this.flare = 1; const n = this.host.store.add('rail.coal'); if (n === 1) this.host.notify('炉火旺起来了，看看汽压表'); this.host.synth.sizzle(V.x, V.y, V.z, 1); }
      else { this.coal = Math.min(1, this.coal + 0.12); this.host.audio.playAt('step_gravel', V.x, V.y, V.z, 0.6, 4, 40, 0.8); }
    }
    if (j.t >= SHOVEL.length) {
      this.endJob();
      if (cab) { w.out(AT.fire[0], F, AT.fire[1] + 0.12, V); pl.endPose(V.x, V.z, V.y); } else pl.endPose();
    }
  }

  /** The shovel as `t` has it, for somebody who stands at `base` with the fire (or the tender) in the direction `yaw`; and both their hands on it. */
  private swing(ch: Character, base: THREE.Vector3, yaw: number, t: Toss): void {
    const m = this.model!, s = m.shovel, fx = Math.sin(yaw + t.yaw), fz = Math.cos(yaw + t.yaw), ce = Math.cos(t.lift), se = Math.sin(t.lift);
    if (!s.parent) this.group.add(s);
    s.visible = true;
    // the shaft runs from the right hand forward: the shovel's -Y
    D.set(fx * ce, se, fz * ce);
    V.set(base.x + fx * t.out - fz * 0.04, base.y + t.high, base.z + fz * t.out + fx * 0.04);
    Y.copy(D).negate(); Z.copy(UP).addScaledVector(D, -UP.dot(D)).normalize();
    if (t.roll) Z.applyAxisAngle(D, t.roll);
    X.crossVectors(Y, Z);
    s.matrixAutoUpdate = true; s.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z)); s.position.copy(V);
    m.lump.visible = t.load;
    const side = W.set(-fz, 0, fx);      // to the right of the one who shovels
    ch.reach('R', V, { stick: X.copy(side).negate(), knuckles: D }); ch.fingers('R', 0.88);
    // the left hand slides along the shaft as far down as the arm goes
    const l = ch.bone('upperarm_l')!.getWorldPosition(S).sub(V), along = l.dot(D), arm = 0.29 * ch.height, k = along + Math.sqrt(Math.max(0, arm * arm - l.lengthSq() + along * along));
    ch.reach('L', V.addScaledVector(D, clamp(k, 0.13, 0.28)), { stick: D, knuckles: Y.copy(side).addScaledVector(UP, 0.35).normalize() }); ch.fingers('L', 0.88);
  }
  private flare = 0;
  private endJob(): void { this.job = null; if (this.model) this.model.shovel.visible = false; }

  /** Where the driver is: at the regulator, or on the other side while the player drives, or with the shovel. */
  private driverAt(dt: number): void {
    const w = this.wagons[0], d = this.driver, away = this.driving, busy = this.job?.from === 'tender', feeds = this.feeding >= 0;
    const to = feeds ? AT.fire : away ? OTHER : busy ? ASIDE : PLACE, p = this.post, dx = to[0] - p.x, dz = to[1] - p.y, far = Math.hypot(dx, dz), go = Math.min(far, dt * (feeds ? 1.6 : 1.1));
    if (far > 1e-4) { p.x += (dx / far) * go; p.y += (dz / far) * go; }
    w.out(p.x, F, feeds ? p.y - shovelAt(this.feeding, true).step : p.y, d.pos);
    const walks = far > 0.12 && !feeds;
    d.yaw = w.at.yaw + (feeds ? 0 : walks ? Math.atan2(dx, dz) : busy ? 0.4 : away ? -0.25 : this.lever < 0 && Math.abs(this.speed) > 0.5 ? 0.35 : 0);
    if (feeds) {
      const t = shovelAt(this.feeding, true);
      d.act('shovel'); d.hands = (ch) => this.swing(ch, d.pos, w.at.yaw, t); d.yaw += t.yaw;
      if (this.feeding < 0.1 && this.model) this.model.shovel.visible = true;
      return;
    }
    d.act(walks ? 'walk' : away || busy ? 'n_listen' : null);
    d.hands = walks || away || busy ? null : this.atHandles;
  }
  /** her left hand on the regulator, the right on the lever */
  private atHandles = (ch: Character): void => { if (this.model) this.handles(ch, false); };

  private handles(ch: Character, idle: boolean): void {
    const w = this.wagons[0], m = this.model!;
    m.root.updateMatrixWorld();
    const fwd = Z.set(0, 0, 1).transformDirection(w.matrix), up = Y.set(0, 1, 0).transformDirection(w.matrix), left = X.set(1, 0, 0).transformDirection(w.matrix);
    m.parts.regulator.localToWorld(W.set(-0.35, 0.045, -0.05));
    ch.reach('L', W, { stick: left, knuckles: D.copy(fwd).addScaledVector(up, 0.5).normalize(), idle }); ch.fingers('L', 0.88);
    m.parts.reverser.localToWorld(W.set(0, 0.7, 0));
    ch.reach('R', W, { stick: up, knuckles: fwd, idle }); ch.fingers('R', 0.88);
  }

  private cordEnd(out: THREE.Vector3): void { this.wagons[0].out(0.3, 2.2 - this.cord * 0.12, -1.02, out); }

  /** Everything that hangs on her follows. */
  private draw(dt: number): void {
    const m = this.model!, a = this.turned;
    let k = 0;
    for (const w of this.wagons) {
      const g = m.cars[w.i].root;
      g.position.set(w.at.x, w.at.y, w.at.z); g.quaternion.setFromEuler(E.set(w.at.pitch, w.at.yaw, 0, 'YXZ'));
      const { z, r } = AXLES[w.kind];
      for (const q of z) m.axles.setMatrixAt(k++, M.makeRotationX((a * SPEC.wheel) / r).premultiply(M2.makeTranslation(0, r, q)).premultiply(w.matrix));
    }
    m.axles.instanceMatrix.needsUpdate = true;
    moveRods(m, a, this.wagons[0].matrix);
    const P = m.parts, feed = (this.job?.from === 'tender' && this.job.t < SHOVEL.length - 0.25) || this.feeding >= 0;
    this.door = ease(this.door, feed ? 1 : 0, 6, dt); P.door.rotation.y = -1.95 * this.door;
    this.regAt = ease(this.regAt, this.reg, 6, dt); P.regulator.rotation.z = -0.75 * this.regAt;
    this.leverAt = ease(this.leverAt, this.lever * 0.28, 5, dt); P.reverser.rotation.x = this.leverAt;
    P.brake.rotation.y = this.brake * 2.2;
    P.needle.rotation.z = (-135 + 270 * Math.min(1, this.steam * 0.86)) * (Math.PI / 180) + Math.sin(this.clock * 23) * 0.008;
    this.cord = ease(this.cord, this.tooting > 0 ? 1 : 0, 14, dt); P.cord.position.y = 2.62 - 0.12 * this.cord;
    this.bellVel += (-this.bellSwing * 70 - this.bellVel * 1.5) * dt; this.bellSwing = clamp(this.bellSwing + this.bellVel * dt, -0.8, 0.8); P.bell.rotation.x = this.bellSwing;
    P.coal.scale.y = 0.12 + 0.95 * this.coal; P.coal.visible = this.coal > 0.02;
    const h = this.host.hour(), night = this.night = 1 - THREE.MathUtils.smoothstep(h, 5.6, 7.0) * (1 - THREE.MathUtils.smoothstep(h, 17.4, 18.8));
    this.flare = ease(this.flare, 0, 1.1, dt);
    const flick = 0.85 + 0.15 * Math.sin(this.clock * 13) * Math.sin(this.clock * 7.3), glow = (0.35 + 0.65 * this.fire + this.flare * 0.5) * flick;
    setLight(m, night, this.door * glow * (0.55 + 0.6 * night), glow);
  }

  /** Spout, bells and stamp at the stations. */
  private fittings(dt: number): void {
    this.hung = ease(this.hung, this.filling > 0 ? 1 : 0, this.filling > 0 ? 2.6 : 1.8, dt);
    // it swings out over the filler on the right of the tender
    this.wagons[1].out(-0.6, 1.5, -0.8, V).sub(this.hinge);
    const aim = Math.atan2(V.x, V.z);
    this.spout.rotation.y = this.spoutYaw + wrap(aim - this.spoutYaw) * (this.atTank ? this.hung : 0);
    this.spout.rotation.x = -0.12 - 0.96 * this.hung;
    if (this.filling > 0) {
      this.filling -= dt;
      if (this.hung > 0.85) {
        this.water = Math.min(1, this.water + dt * 0.14);
        this.spout.updateMatrixWorld(); this.spout.localToWorld(V.set(0, -1.75, 0.08));
        for (let i = 0; i < 2; i++) this.puffs.emit(V.x + (Math.random() - 0.5) * 0.08, V.y - 0.05 - 0.2 * i, V.z + (Math.random() - 0.5) * 0.08, 0, -2.6, 0, 0.16, 0.12, 0.28, 0.75, 0.9, 1, 0.7, 0.4, 6);
        if ((this.splash -= dt) < 0) { this.splash = 0.35; this.host.synth.swash(V.x, V.y, V.z, 0.55); }
      }
      if (this.water >= 1 || !this.atTank) this.filling = 0;
      if (this.filling <= 0 && this.water > 0.97) this.host.notify('水箱加满了');
    }
    for (const c of this.cups) if (c.vel || c.swing) {
      c.vel += (-c.swing * 60 - c.vel * 1.3) * dt; c.swing = clamp(c.swing + c.vel * dt, -0.7, 0.7);
      if (Math.abs(c.vel) + Math.abs(c.swing) < 0.003) c.vel = c.swing = 0;
      c.mesh.rotation.x = c.swing;
    }
    if (this.stampT >= 0) {
      const t = (this.stampT += dt), down = (a: number) => Math.max(0, 1 - Math.abs(t - a) / 0.16);
      this.stamp.position.copy(this.stampAt).addScaledVector(UP, t < 1.1 ? 0.09 * Math.sin(Math.min(1, t / 0.3) * Math.PI / 2) * (1 - down(0.6)) * (1 - THREE.MathUtils.smoothstep(t, 0.85, 1.1)) : 0);
      if (t - dt < 0.6 && t >= 0.6) { this.host.synth.clack(this.stampAt.x, this.stampAt.y, this.stampAt.z, 0.8, 0.8); const n = this.host.store.add('rail.tickets'); this.gauges.ticket(n, STOPS.map((s) => !!this.host.store.get(`rail.${s.id}`))); }
      if (t > 1.3) { this.stampT = -1; this.stamp.position.copy(this.stampAt); }
    }
  }
  private splash = 0; private spoutYaw = 0;

  private noises(dt: number, near: number): void {
    const w = this.wagons[0], v = Math.abs(this.speed);
    // two beats of the exhaust for each turn of the wheels
    if (this.tooting > 0) {
      this.tooting -= dt;
      if (!this.sound.blowing && near < 700) { w.out(0.2, 2.25, -0.5, V); this.sound.blow3(V.x, V.y, V.z); }
    } else if (this.sound.blowing) this.sound.hush3();
    const beat = Math.floor((this.turned / (Math.PI * 2)) * 2);
    if (beat !== this.beat) {
      this.beat = beat;
      if (near < 190 && v > 0.1) {
        const work = clamp(this.reg * 0.9 + 0.12, 0, 1), sharp = clamp(v / 7, 0, 1);
        w.out(0, 2.75, 1.64, V); this.sound.chuff(V.x, V.y, V.z, work * (1 - 0.35 * sharp), sharp);
      }
      this.drops.smoke += this.reg > 0.05 ? 4.5 : 0.6;
    }
    if (near < 60) for (const q of this.wagons) {      // rails are 6 m long: each bogie knocks over the joint
      const j = Math.floor((this.nose - BEHIND[q.i]) / 6);
      if (j !== this.joints[q.i]) { this.joints[q.i] = j; if (v > 0.4) { this.sound.joint(q.at.x, q.at.y, q.at.z, clamp(v / 8, 0, 1)); setTimeout(() => this.sound.joint(q.at.x, q.at.y, q.at.z, clamp(v / 8, 0, 1) * 0.8), Math.min(400, 700 / v)); } }
    }
    if (near < 60 && this.brake > 0.3 && v > 0.4 && v < 4 && (this.squealIn -= dt) < 0) { this.squealIn = 0.3 + Math.random() * 0.25; this.sound.squeal(w.at.x, w.at.y, w.at.z, this.brake); }
    if (this.blow && (this.hiss -= dt) < 0) { this.hiss = 0.5; w.out(0, 2.2, -0.36, V); this.sound.steam(V.x, V.y, V.z, 0.6, 0.8); }
  }
  private hiss = 0;
  private night = 0;

  /** Smoke from the chimney, steam from whistle, valves and cylinders. */
  private vapour(dt: number, near: number): void {
    const w = this.wagons[0], fx = Math.sin(w.at.yaw) * this.speed, fz = Math.cos(w.at.yaw) * this.speed, r = Math.random, thin = near > 120 ? 0.5 : 1;
    this.drops.smoke += dt * (0.9 + this.flare * 5);
    while (this.drops.smoke >= 1) {
      this.drops.smoke -= 1;
      if (r() > thin) continue;
      w.out((r() - 0.5) * 0.1, 2.74, 1.64 + (r() - 0.5) * 0.1, V);
      const dark = clamp(0.62 - this.flare * 0.32 - (this.feeding >= 0 ? 0.15 : 0) + r() * 0.12, 0.2, 0.8), hard = 0.6 + this.reg;
      // one beat's puffs leave one after the other and at different speeds, so they join up into a plume and are no string of balls
      const late = r() * 0.2, up = (1.4 + hard * 1.5) * (0.55 + r() * 0.75), big = 0.75 + r() * 0.7;
      this.puffs.emit(V.x - fx * late * 0.65, V.y + up * late * 0.9, V.z - fz * late * 0.65, fx * 0.35 + (r() - 0.5) * 0.7, up, fz * 0.35 + (r() - 0.5) * 0.7, (0.4 + 0.16 * hard) * big, 0.8 + r() * 0.5, 2.6 + r() * 2.3, dark * (1.12 + 0.5 * this.night), dark, dark * (0.8 - 0.45 * this.night), (0.3 + 0.15 * hard) * (1 - 0.45 * this.night), 1.1, -0.35);
    }
    const jet = (x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, alpha: number) => {
      w.out(x, y, z, V); D.set(vx, vy, vz).transformDirection(w.matrix); const s = Math.hypot(vx, vy, vz);
      this.puffs.emit(V.x, V.y, V.z, D.x * s + fx, D.y * s, D.z * s + fz, size, 0.9, life, 1.05, 0.97 - 0.2 * this.night, 0.82 - 0.47 * this.night, alpha * (1 - 0.35 * this.night), 2.4, -0.4);
    };
    this.drops.steam += dt * 26 * thin;
    while (this.drops.steam >= 1) {
      this.drops.steam -= 1;
      if (this.tooting > 0) jet(0.2, 2.2, -0.5, (r() - 0.5) * 0.6, 3.2, (r() - 0.5) * 0.6, 0.14, 0.7, 0.4);
      if (this.blow) jet(r() < 0.5 ? 0.042 : -0.042, 2.18, -0.36, (r() - 0.5) * 0.5, 3.8, (r() - 0.5) * 0.5, 0.14, 0.9, 0.34);
      if (this.cocks > 0) for (const s of [1, -1]) jet(s * 0.7, 0.36, 1.78, s * 2.6, 0.2 + r() * 0.5, 0.9, 0.2, 0.9, 0.3);
    }
    this.cocks -= dt;
  }

  /** Free length of the camera boom under the roofs. */
  clip(origin: THREE.Vector3, dir: THREE.Vector3, max: number): number {
    if (this.aboard < 0) return max;
    let best = this.aboard === 0 ? Math.min(max, 3.3) : max;      // in the cab: over the tender, never behind the roof of the first carriage
    for (const w of this.wagons) {
      if (Math.abs(w.i - this.aboard) > 1 && w.i) continue;
      const o = CO.copy(origin).applyMatrix4(w.inverse), d = CD.copy(dir).transformDirection(w.inverse);
      for (const b of this.aboard > 0 && w.kind === 'loco' ? ENGINE : this.aboard > 1 && w.kind === 'tender' ? HEAP : BLOCKS[w.kind]) {
        if (!b.cam) continue;
        let t0 = 0, t1 = best;
        const s = (p: number, q: number, lo: number, hi: number) => {
          if (Math.abs(q) < 1e-6) { if (p < lo || p > hi) t1 = -1; return; }
          const a = (lo - p) / q, c = (hi - p) / q;
          t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c));
        };
        s(o.x, d.x, b.minX, b.maxX); if (t1 < t0) continue;
        s(o.y, d.y, b.y0, b.y1); if (t1 < t0) continue;
        s(o.z, d.z, b.minZ, b.maxZ); if (t1 < t0) continue;
        if (t0 > 0.02) best = Math.min(best, t0);
      }
    }
    return best;
  }

  /** For the map: where the engine is just now. */
  site(): { id: string; name: string; kind: 'train'; x: number; z: number; blurb: string } {
    const a = this.wagons[0].at;
    return { id: 'veh-train', name: '茶山小火车', kind: 'train', x: a.x, z: a.z, blurb: `${this.status}。在站台上摇铃就能叫它过来` };
  }

  /** For the panel: where she is or goes, in words. */
  get status(): string {
    if (this.mode === 'hand') { const k = nearestStop(this.nose), off = STOPS[k].nose - this.nose; return Math.abs(off) < 0.8 && Math.abs(this.speed) < 0.05 ? `停在${STOPS[k].name}站` : this.lever > 0 ? '前进' : '后退'; }
    return this.mode === 'stand' ? `${STOPS[this.goal].name}站 · ${Math.max(1, Math.ceil(this.wait))} 秒后开` : `下一站 ${STOPS[this.goal].name}`;
  }
}
/** The engine as one lump, for the camera of somebody in a carriage. */
const ENGINE: Block[] = [{ minX: -1, maxX: 1, y0: 0.7, y1: 2.95, minZ: -2.3, maxZ: -0.5, cam: true }, { minX: -0.6, maxX: 0.6, y0: 0.6, y1: 2.8, minZ: -0.5, maxZ: 2.2, cam: true }] as Block[];
// (and not on the coal, where half the picture would be tender)
const HEAP: Block[] = [{ minX: -1, maxX: 1, y0: 0.6, y1: 2.0, minZ: -1.4, maxZ: 1.4, cam: true }] as Block[];
const CO = new THREE.Vector3(), CD = new THREE.Vector3();
