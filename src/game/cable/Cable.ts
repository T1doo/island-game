import * as THREE from 'three';
import type { AudioSystem } from '../../audio';
import type { CameraRig } from '../../player/CameraRig';
import type { Player } from '../../player/Player';
import { WHEEL } from '../../world/cable/Cableway';
import { APART, beside, DOWN, HANG, LENGTH, NAMES, PLINTH, ropeAt, STATIONS, TOWERS, type StationId } from '../../world/cable/line';
import type { Block, Mover, World } from '../../world/World';
import type { Offer } from '../Interact';
import type { Models, Store } from '../play/kit';
import type { Synth } from '../play/Synth';
import { clamp, ease } from '../sail/ctx';
import { Board } from './Board';

export interface CableHost {
  world: World; player: Player; rig: CameraRig; audio: AudioSystem; synth: Synth; models: Models; store: Store;
  notify: (text: string) => void;
}

/** Metres per second along the line, and how quickly it gets there. */
const CRUISE = 5.4, PULL = 0.75;
/** Seconds at the stations before the cabins change places by themselves; the least there is left when somebody is about to get in. */
const WAIT = 45, HOLD = 14;
/** The pin the cabin hangs from, over its floor. */
const PIN = new THREE.Vector3(0, HANG + 0.12, 0);
/** In the space of a cabin: the handle's joint, how it leans when at rest, under way and halted between the stations; the bell; the gate. */
const LEVER = { x: -0.78, y: 0.88, rest: -0.72, go: 0.72, halt: -0.1 }, BELL = { x: -0.86, y: 1.93, z: 0.36, cord: 0.44 }, GATE = { x: 0.99, open: -1.0 };
const COLORS = [0xd9593f, 0x2b8a90];

type Row = [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, cam?: 1];
const ROWS: Row[] = [
  [-1.08, 1.17, -0.2, 0, -1.54, 1.54], [-1.1, -1.01, 0, 0.97, -1.54, 1.54], [1.01, 1.1, 0, 0.97, 0.53, 1.54], [1.01, 1.1, 0, 0.97, -1.54, -0.53],
  [-1.08, 1.08, 0, 0.97, 1.47, 1.56], [-1.08, 1.08, 0, 0.97, -1.56, -1.47], [-0.93, 0.93, 0, 0.47, 1.07, 1.5], [-0.93, 0.93, 0, 0.47, -1.5, -1.07],
  [LEVER.x - 0.11, LEVER.x + 0.11, 0, 0.95, -0.1, 0.1], [-1.18, 1.18, 2.12, 2.5, -1.7, 1.7, 1],
];
const V = new THREE.Vector3(), W = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1), CO = new THREE.Vector3(), CD = new THREE.Vector3();

/** One of the two cabins: something solid that moves and that one can walk about in. Its door is on +X, the platform's side. */
class Cabin implements Mover {
  readonly matrix = new THREE.Matrix4();
  readonly inverse = new THREE.Matrix4();
  readonly old = new THREE.Matrix4();
  readonly radius = 2.3;
  readonly yaw: number;
  /** distance from the upper station */
  s = 0;
  /** how it swings: along the line and across it, in radians, and how fast */
  pitch = 0; roll = 0; private vp = 0; private vr = 0;
  readonly gate: Block = { minX: 0.97, maxX: 1.04, y0: 0, y1: 0.93, minZ: -0.54, maxZ: 0.54, off: true };
  readonly blocks: Block[];
  /** gate 0 shut to 1 open; the bell's swing */
  open = 1; swing = 0; private vs = 0;
  readonly body = new THREE.Group(); readonly fine = new THREE.Group();
  readonly truck: THREE.Group; readonly leaf: THREE.Group; readonly lever: THREE.Group; readonly cup: THREE.Group;

  constructor(readonly i: 0 | 1, models: Models) {
    this.yaw = DOWN + (i ? Math.PI : 0);
    this.blocks = [...ROWS.map(([minX, maxX, y0, y1, minZ, maxZ, cam]) => ({ minX, maxX, y0, y1, minZ, maxZ, cam: !!cam })), this.gate];
    this.truck = models.spawn('cableTruck'); this.leaf = models.spawn('cableGate', COLORS[i]); this.lever = models.spawn('cableLever'); this.cup = models.spawn('railBellCup');
    this.body.add(models.spawn('cableCabin', COLORS[i]), this.fine); this.fine.add(this.leaf, this.lever, this.cup);
    this.lever.position.set(LEVER.x, LEVER.y, 0); this.cup.position.set(BELL.x, BELL.y, BELL.z); this.cup.scale.setScalar(0.62);
    this.body.matrixAutoUpdate = false; this.truck.rotation.order = 'YXZ';
  }
  near(): readonly Block[] { return this.blocks; }
  covers(p: THREE.Vector3): boolean { return Math.abs(p.x) < 1.17 && Math.abs(p.z) < 1.56 && p.y > -0.3 && p.y < 2.7; }
  dry(): boolean { return true; }
  out(x: number, y: number, z: number, to: THREE.Vector3): THREE.Vector3 { return to.set(x, y, z).applyMatrix4(this.matrix); }

  /** Hang it at its place on the rope. */
  lay(): void {
    this.old.copy(this.matrix);
    const [x, z] = beside(this.s, this.i ? -APART : APART), turn = this.i ? -1 : 1;
    Q.setFromEuler(E.set(this.pitch * turn, this.yaw, this.roll * turn, 'YXZ'));
    W.copy(PIN).applyQuaternion(Q);
    this.matrix.compose(V.set(x - W.x, ropeAt(this.s) + 0.12 - W.y, z - W.z), Q, ONE);
    this.inverse.copy(this.matrix).invert();
  }
  /** A pendulum pushed by `along` and `across` (metres per second squared); in a dock the guides hold it still. */
  sway(dt: number, along: number, across: number, docked: boolean): void {
    const w = 2.1, damp = docked ? 6 : 0.55;
    for (let t = dt; t > 0; t -= 0.02) {
      const h = Math.min(t, 0.02);
      this.vp += (-w * w * this.pitch * (docked ? 4 : 1) + along - damp * this.vp) * h; this.pitch += this.vp * h;
      this.vr += (-w * w * this.roll * (docked ? 4 : 1) + across - damp * this.vr) * h; this.roll += this.vr * h;
    }
    this.pitch = clamp(this.pitch, -0.06, 0.06); this.roll = clamp(this.roll, -0.045, 0.045);
  }
  strike(v: number): void { this.vs += v; }
  draw(dt: number, lever: number): void {
    this.body.matrix.copy(this.matrix); this.body.matrixWorldNeedsUpdate = true;
    this.leaf.position.set(GATE.x, 0, GATE.open * this.open);
    this.lever.rotation.z = ease(this.lever.rotation.z, lever, 7, dt);
    this.vs += (-38 * this.swing - 1.6 * this.vs) * Math.min(dt, 0.03); this.swing += this.vs * Math.min(dt, 0.03);
    this.cup.rotation.x = clamp(this.swing, -0.7, 0.7);
    // the carriage lies on the rope whatever the cabin does
    const [x, z] = beside(this.s, this.i ? -APART : APART), e = 0.4;
    this.truck.position.set(x, ropeAt(this.s) + 0.126, z);
    this.truck.rotation.set((this.i ? -1 : 1) * Math.atan2(ropeAt(this.s - e) - ropeAt(this.s + e), 2 * e), this.yaw, 0);
  }
}

type Mode = 'stand' | 'run' | 'halt';

/**
 * The cable car: two cabins on two ropes that hold each other's weight, so that one goes up while the other comes down. They change
 * places by themselves every now and then; whoever is in one of them starts them with the handle, halts them between the stations for the
 * view, and rings the bell. One can walk about in a cabin while it moves, sit down, and lean out where one likes.
 */
export class Cable {
  readonly group = new THREE.Group();
  readonly cabins: [Cabin, Cabin];
  /** where the first cabin is (the other is as far from the other end), how fast it goes, and which end it is bound for */
  at = 0; speed = 0; goal = LENGTH;
  mode: Mode = 'stand';
  private wait = WAIT; private leaving = 0; private alone = 0; private clock = 0; private greeted = false;
  /** the cabin that carries the player, or -1 */
  aboard = -1;
  private wheels: THREE.Group[] = []; private fly: THREE.Group; private governor: THREE.Group;
  private board = new Board();
  private beat = 0; private said = new Set<string>();

  constructor(private host: CableHost) {
    const { world, models } = host;
    this.group.name = 'cable';
    this.cabins = [new Cabin(0, models), new Cabin(1, models)];
    this.place();
    for (const c of this.cabins) { c.lay(); c.old.copy(c.matrix); world.movers.push(c); this.group.add(c.body, c.truck); c.lever.rotation.z = LEVER.rest; c.draw(0, LEVER.rest); }
    for (const id of ['top', 'low'] as const) {
      const f = STATIONS[id], w = models.spawn('cableWheel');
      w.position.set(...f.at(0, WHEEL.y, WHEEL.z)); w.rotation.y = f.yaw; this.group.add(w); this.wheels.push(w);
    }
    const f = STATIONS.top, stand = new THREE.Group();
    this.fly = models.spawn('cableFly'); this.governor = models.spawn('cableGovernor');
    this.fly.position.set(-3.07, 0.98, -4.45); this.governor.position.set(-2.81, 1.07, -4.45);
    stand.add(this.fly, this.governor); stand.position.set(f.x, f.y, f.z); stand.rotation.y = f.yaw; this.group.add(stand);
  }

  // ------------------------------------------------------------------ for the rest of the game
  /** What the pets ride in while the player is in a cabin. */
  get carriage(): THREE.Object3D | null { return this.aboard >= 0 ? this.cabins[this.aboard].body : null; }
  /** The one that comes the other way. */
  get twin(): THREE.Object3D | undefined { return this.aboard >= 0 ? this.cabins[1 - this.aboard].body : undefined; }
  /** Which station a cabin stands in or is bound for. */
  private bound(i: number): StationId { return (this.goal === LENGTH) === (i === 0) ? 'low' : 'top'; }
  private place(): void { this.cabins[0].s = this.at; this.cabins[1].s = LENGTH - this.at; }

  // ------------------------------------------------------------------ what can be done
  offer(player: Player): Offer | null {
    if (this.aboard >= 0) return this.offerCabin(player, this.cabins[this.aboard]);
    if (this.mode === 'stand') return null;
    for (const id of ['top', 'low'] as const) {      // on the platform while they are on their way
      const f = STATIONS[id], p = player.pos, dx = p.x - f.x, dz = p.z - f.z, c = Math.cos(f.yaw), n = Math.sin(f.yaw), x = dx * c - dz * n, z = dx * n + dz * c;
      if (Math.abs(x) < 1.2 && z > -1.7 && z < PLINTH.front && Math.abs(p.y - f.y) < 1) return { text: `缆车在路上，约 ${Math.max(5, Math.ceil(this.left() / CRUISE / 5) * 5)} 秒后进站`, at: null, act: () => {} };
    }
    return null;
  }

  private offerCabin(player: Player, c: Cabin): Offer | null {
    const l = V.copy(player.pos).applyMatrix4(c.inverse), x = l.x, z = l.z;
    if (player.state !== 'ground') return null;
    if (Math.abs(z) > 0.52 && x > -0.75) {
      const sx = x < 0 ? -0.455 : 0.455, end = Math.sign(z);
      return { text: '坐下看风景', at: null, act: () => { c.out(sx, 0.478, end * 1.24, W); player.sitOn(W.x, W.z, W.y, c.yaw + (end > 0 ? Math.PI : 0)); }, hint: '站到手柄前可以开车和停车' };
    }
    if (z > 0.2) return { text: '拉绳摇铃', at: (o) => { c.out(BELL.x, BELL.y - BELL.cord * Math.cos(c.swing), BELL.z - BELL.cord * Math.sin(c.swing), o); }, knob: true, act: () => this.ring(c.i) };
    const at = (o: THREE.Vector3) => { const a = c.lever.rotation.z; c.out(LEVER.x - Math.sin(a) * 0.3, LEVER.y + Math.cos(a) * 0.3, 0, o); };
    const pull = (text: string, act: () => void, hint?: string): Offer => ({ text, at, knob: true, act, hint });
    if (this.mode === 'stand') return this.leaving > 0 ? null : pull(`推动手柄 · 去${NAMES[c.s < LENGTH / 2 ? 'low' : 'top']}`, () => this.depart(), '半路上可以拉回手柄，停在空中看风景');
    if (this.mode === 'halt') return pull('推动手柄 · 继续走', () => { this.mode = 'run'; this.clack(c); });
    return this.left() > 14 ? pull('拉回手柄 · 停在半空', () => { this.mode = 'halt'; this.clack(c); this.once('halt', '缆车停在半空了，慢慢看，推动手柄就继续走'); }) : null;
  }

  private once(key: string, text: string): void { if (!this.said.has(key)) { this.said.add(key); this.host.notify(text); } }
  private clack(c: Cabin): void { c.out(LEVER.x, 1, 0, W); this.host.synth.clack(W.x, W.y, W.z, 1.15, 0.7); }

  /** Ring the bell of a cabin; when the other one is passing, it answers. */
  private ring(i: number, answer = true): void {
    const c = this.cabins[i], o = this.cabins[1 - i], bell = (k: Cabin, v: number) => { k.strike(2.6); k.out(BELL.x, BELL.y, BELL.z, W); this.host.synth.bell(W.x, W.y, W.z, 2.1, v); };
    bell(c, 0.55); setTimeout(() => bell(c, 0.4), 360);
    if (answer && Math.abs(c.s - o.s) < 45 && this.mode !== 'stand') { this.greeted = true; setTimeout(() => { bell(o, 0.5); setTimeout(() => bell(o, 0.35), 330); }, 1150); }
  }

  /** The gates close, a moment later the wheel begins to turn. */
  private depart(): void {
    if (this.mode !== 'stand' || this.leaving > 0) return;
    this.leaving = 1.5; this.greeted = false;
    if (this.aboard >= 0) this.clack(this.cabins[this.aboard]);
    for (const c of this.cabins) this.ring(c.i, false);
  }

  private arrive(): void {
    this.at = this.goal; this.speed = 0; this.mode = 'stand'; this.wait = WAIT; this.goal = this.goal ? 0 : LENGTH;
    for (const c of this.cabins) { c.out(0, 0.5, 0, W); this.host.synth.clack(W.x, W.y, W.z, 0.7, 0.7); }
    if (this.aboard < 0) return;
    const id: StationId = this.cabins[this.aboard].s < LENGTH / 2 ? 'top' : 'low', first = !this.host.store.get(`cable.${id}`);
    this.host.store.add('cable.rides'); this.host.store.set(`cable.${id}`, 1);
    this.host.notify(first ? (id === 'top' ? '揽云站到了，沿石阶往上走就是登山步道和瞭望塔' : '听涛站到了，顺着石板路走到海边就是长浪滩') : `${NAMES[id]}到了`);
  }

  // ------------------------------------------------------------------ every frame
  private left(): number { return Math.abs(this.goal - this.at); }

  /** Before the player moves: the cabins move, and take along whoever is in one. */
  before(dt: number): void {
    const pl = this.host.player, p = pl.pos;
    this.clock += dt;
    this.aboard = -1;
    if (pl.state !== 'swim' && pl.state !== 'fly' && pl.state !== 'ride') for (const c of this.cabins) {
      const l = V.copy(p).applyMatrix4(c.inverse);
      if (Math.abs(l.x) < 1.12 && Math.abs(l.z) < 1.56 && l.y > -0.25 && l.y < 2) this.aboard = c.i;
    }
    this.run(dt);
    this.place();
    const gust = Math.sin(this.clock * 0.37) * Math.sin(this.clock * 0.91 + 1.3), docked = this.mode === 'stand';
    for (const c of this.cabins) {
      const over = docked ? 0 : TOWERS.reduce((q, t) => q + Math.exp(-(((c.s - t.s) / 2.2) ** 2)), 0);      // the carriage tips over the shoes of a tower
      c.sway(dt, docked ? 0 : (c.i ? -1 : 1) * (this.pull * 0.055 + over * 0.05 * Math.sign(this.speed)), docked ? 0 : 0.045 * gust + over * 0.03, docked);
      c.lay();
    }
    if (this.aboard >= 0) {
      const c = this.cabins[this.aboard];
      M.copy(c.old).invert().premultiply(c.matrix);
      V.copy(p).applyMatrix4(M).sub(p);
      p.add(V); this.host.rig.carry(V.x, V.y, V.z, 0);
    } else this.sweep();
  }

  /** A cabin that comes in low pushes nobody over: whoever stands under it, or in the empty dock, is moved out on the open side. */
  private sweep(): void {
    const pl = this.host.player;
    if (this.mode !== 'run' || (pl.state !== 'ground' && pl.state !== 'pose')) return;
    for (const c of this.cabins) {
      const l = V.copy(pl.pos).applyMatrix4(c.inverse);
      if (Math.abs(l.x) > 1.42 || Math.abs(l.z) > 1.95 || l.y < -1.95 || l.y > -0.25) continue;
      c.out(-1.46, l.y, l.z, W); pl.pos.x = W.x; pl.pos.z = W.z;
      return;
    }
  }

  private pull = 0;
  private run(dt: number): void {
    const was = this.speed;
    if (this.mode === 'stand') {
      if (this.leaving > 0) {
        const at = this.atGate(); if (!at) this.leaving -= dt; else this.leaving = Math.max(this.leaving, 0.8);      // nobody is caught in a gate
        for (const c of this.cabins) c.open = at ? Math.min(1, c.open + dt * 2) : Math.max(0, c.open - dt * 1.5);
        if (this.leaving <= 0 && this.cabins.every((c) => c.open <= 0)) { this.leaving = 0; this.mode = 'run'; if (this.aboard >= 0) this.once('go', '站到窗边看看吧，半路会遇上另一节车厢'); }
        else if (this.leaving <= 0) this.leaving = 0.01;
      } else {
        for (const c of this.cabins) c.open = Math.min(1, c.open + dt * 1.2);
        this.wait -= dt;
        if (this.near() && this.wait < HOLD) this.wait = HOLD;
        if (this.wait <= 0) this.depart();
      }
    } else {
      const dir = Math.sign(this.goal - this.at) || 1, left = this.left();
      const want = this.mode === 'halt' ? 0 : dir * Math.min(CRUISE, Math.sqrt(2 * 0.55 * left) + 0.05);
      this.speed += clamp(want - this.speed, -PULL * (this.mode === 'halt' ? 1.6 : Math.abs(want) < Math.abs(this.speed) ? 4 : 1) * dt, PULL * (this.mode === 'halt' ? 1.6 : Math.abs(want) < Math.abs(this.speed) ? 4 : 1) * dt);
      this.at += this.speed * dt;
      if (left < 0.02 || (this.goal - this.at) * dir <= 0) this.arrive();
      // whoever gets out half way does not leave the others hanging
      if (this.mode === 'halt' && this.aboard < 0) { if ((this.alone += dt) > 6) this.mode = 'run'; } else this.alone = 0;
      if (this.aboard >= 0 && !this.greeted && this.mode === 'run' && Math.abs(this.at - LENGTH / 2) < 9) { this.greeted = true; this.ring(1 - this.aboard, false); }
    }
    for (const c of this.cabins) c.gate.off = c.open > 0.45;
    this.pull = dt > 0 ? (this.speed - was) / dt : 0;
  }
  /** Is the player in the way of a gate? */
  private atGate(): boolean {
    const p = this.host.player.pos;
    return this.cabins.some((c) => { const l = V.copy(p).applyMatrix4(c.inverse); return l.x > 0.66 && l.x < 1.5 && Math.abs(l.z) < 0.85 && Math.abs(l.y) < 1.2; });
  }
  /** Is the player in one of the stations, on foot and not yet in a cabin? */
  private near(): boolean {
    const p = this.host.player.pos;
    return this.aboard < 0 && (['top', 'low'] as const).some((id) => Math.hypot(p.x - STATIONS[id].x, p.z - STATIONS[id].z) < 9 && Math.abs(p.y - STATIONS[id].y) < 2);
  }

  /** After the player has moved. */
  after(dt: number, cam: THREE.Vector3): void {
    const lever = this.mode === 'run' || this.leaving > 0 ? LEVER.go : this.mode === 'halt' ? LEVER.halt : LEVER.rest;
    for (const c of this.cabins) {
      const e = c.matrix.elements, far = Math.hypot(cam.x - e[12], cam.y - e[13], cam.z - e[14]);
      c.body.visible = c.truck.visible = far < 900; c.fine.visible = far < 55; c.truck.visible = far < 260;
      if (far < 900) c.draw(dt, lever);
    }
    const turn = (this.speed * dt) / WHEEL.r;
    (['top', 'low'] as const).forEach((id, i) => { const f = STATIONS[id], w = this.wheels[i]; w.visible = Math.hypot(cam.x - f.x, cam.z - f.z) < 260; w.rotation.y += turn; });
    this.fly.visible = this.governor.visible = Math.hypot(cam.x - STATIONS.top.x, cam.z - STATIONS.top.z) < 50;
    this.fly.rotation.x += turn * 3.4; this.governor.rotation.y += Math.abs(turn) * 5;
    this.noises(cam);
    const c = this.aboard >= 0 ? this.cabins[this.aboard] : null;
    this.board.show(c && { height: c.matrix.elements[13], text: this.mode === 'halt' ? '停在半空' : this.mode === 'stand' ? `${NAMES[c.s < LENGTH / 2 ? 'top' : 'low']} · ${this.leaving > 0 ? '开车了' : `${Math.max(1, Math.ceil(this.wait))} 秒后开`}` : `前往${NAMES[this.bound(c.i)]}`, way: this.mode === 'stand' ? 0 : 1 - this.left() / LENGTH }, dt);
  }

  /** The engine's beat in the upper station, the carriage wheels over the shoes of the towers, the timber working in the wind. */
  private noises(cam: THREE.Vector3): void {
    const beat = Math.floor(this.at / 1.9);
    if (beat !== this.beat) {
      this.beat = beat;
      const f = STATIONS.top; if (Math.hypot(cam.x - f.x, cam.z - f.z) < 40) { const p = f.at(-3, 0.8, -4.4); this.host.synth.clack(p[0], p[1], p[2], 0.6, 0.22); }
      for (const c of this.cabins) if (TOWERS.some((t) => Math.abs(c.s - t.s) < 1.6)) { c.out(0, HANG, 0, W); if (W.distanceTo(cam) < 60) this.host.synth.clack(W.x, W.y, W.z, 0.75, 0.75); }
      if (this.aboard >= 0 && beat % 6 === 0) { this.cabins[this.aboard].out(0, 2.6, 0, W); this.host.synth.creak(W.x, W.y, W.z, 0.8, 0.28); }
    }
  }

  /** Free length of the camera boom under the roof of a cabin. */
  clip(origin: THREE.Vector3, dir: THREE.Vector3, max: number): number {
    if (this.aboard < 0) return max;
    const c = this.cabins[this.aboard], o = CO.copy(origin).applyMatrix4(c.inverse), d = CD.copy(dir).transformDirection(c.inverse);
    let best = max;
    for (const b of c.blocks) {
      if (!b.cam) continue;
      let t0 = 0, t1 = best;
      const s = (p: number, q: number, lo: number, hi: number) => {
        if (Math.abs(q) < 1e-6) { if (p < lo || p > hi) t1 = -1; return; }
        const a = (lo - p) / q, e = (hi - p) / q;
        t0 = Math.max(t0, Math.min(a, e)); t1 = Math.min(t1, Math.max(a, e));
      };
      s(o.x, d.x, b.minX, b.maxX); s(o.y, d.y, b.y0, b.y1); s(o.z, d.z, b.minZ, b.maxZ);
      if (t1 >= t0 && t0 > 0.02) best = Math.min(best, Math.max(0.3, t0 - 0.15));
    }
    return best;
  }
}
