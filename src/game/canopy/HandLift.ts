import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Contact } from '../../player/Touch';
import type { Player } from '../../player/Player';
import { LIFT } from '../../world/canopy/plan';
import type { Offer } from '../Interact';
import { seat, smooth, type PlayCtx, type Toy } from '../play/kit';
import { Walkup } from '../play/walkup';

const RISE = LIFT.high - LIFT.low, UP = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(0, 0, -1);
/** The rope runs through the hands between these heights over the floor; a full round of both hands takes two such lengths. */
const TOP = 1.6, STROKE = 0.62;
const PULL = 1.05, LET = 1.35, CALL = 1.7;
/** Seconds for the step in or out, and the way one looks in the basket. */
const STEP = 0.75, YAW = Math.PI;
const mix = THREE.MathUtils.lerp, turn = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

type Mode = 'free' | 'in' | 'ride' | 'out';

/**
 * The basket under the third tree of the canopy walk. A stone in a net balances it, so one pulls oneself up hand over hand on
 * a rope that hangs through it. Forward pulls, back lets out; the prompt goes on by itself. From either end it can be fetched.
 */
export class HandLift implements Toy {
  private basket: THREE.Group; private lines: THREE.InstancedMesh[]; private weight: THREE.Group; private walk: Walkup;
  /** height of the floor over the lower end, its speed, where it goes by itself, and how far the rope has run */
  private h = 0; private v = 0; private goal: number | null = null; private run = 0;
  private mode: Mode = 'free'; private t = 0; private end = 0; private ticked = 0; private sway = 0; private side = 1;

  constructor(private ctx: PlayCtx) {
    const m = ctx.models;
    this.basket = m.spawn('hoistBasket'); this.weight = m.spawn('hoistWeight'); this.lines = m.spawnMany('hoistRope', 2);
    for (const l of this.lines) { l.frustumCulled = true; l.boundingSphere = new THREE.Sphere(new THREE.Vector3(LIFT.x, (LIFT.low + LIFT.high) / 2 + 1.5, LIFT.z + 0.6), RISE / 2 + 2.5); }
    // the rope to pull on, from the frame to the ground: it never moves
    const n = Math.ceil(LIFT.high + 3.06 - LIFT.ground), hand = m.spawnMany('hoistRope', n), M = new THREE.Matrix4().makeScale(1.4, 1, 1.4);
    for (const l of hand) { for (let i = 0; i < n; i++) l.setMatrixAt(i, M.setPosition(LIFT.x, LIFT.high + 3.06 - 1 - i, LIFT.z + LIFT.rope)); l.computeBoundingSphere(); l.frustumCulled = true; }
    ctx.group.add(this.basket, this.weight, ...this.lines, ...hand);
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
    this.place(0);
  }

  get busy(): boolean { return this.mode !== 'free' || this.walk.busy; }

  private place(time: number): void {
    const y = LIFT.low + this.h, b = this.basket, s = this.sway * 0.012, M = new THREE.Matrix4();
    b.position.set(LIFT.x, y, LIFT.z); b.rotation.set(s * Math.sin(time * 1.7), 0, s * Math.sin(time * 1.3 + 1));
    const top = LIFT.high + 2.88, w = LIFT.high + 0.35 - this.h * (RISE - 0.9) / RISE;
    this.weight.position.set(LIFT.x, w, LIFT.z + LIFT.weight);
    const line = (i: number, z: number, from: number) => { M.makeScale(1, top - from, 1).setPosition(LIFT.x, from, z); for (const l of this.lines) l.setMatrixAt(i, M); };
    line(0, LIFT.z, y + 2.38); line(1, LIFT.z + LIFT.weight, w);
    for (const l of this.lines) l.instanceMatrix.needsUpdate = true;
  }

  /** Where one steps in and out: at the deck's rim, or on the ground at the end of the path. */
  private edge(top: number): { x: number; z: number; y: number } { return top ? { x: LIFT.x + 1.08, z: LIFT.z, y: LIFT.high } : { x: LIFT.x - 1.05, z: LIFT.z, y: LIFT.ground }; }

  offer(player: Player): Offer | null {
    const p = player.pos;
    for (const top of [0, 1]) {
      const e = this.edge(top);
      if (Math.hypot(p.x - e.x, p.z - e.z) > 1.35 || Math.abs(p.y - e.y) > 1.1) continue;
      if (Math.abs(this.h - top * RISE) < 0.01) return { text: '站进吊篮', at: null, act: () => this.enter(top) };
      if (this.goal === top * RISE) return { text: '吊篮正在过来', at: null, act: () => undefined };
      return { text: '拉绳子，把吊篮叫过来', knob: true, at: { x: LIFT.x + (top ? 0.3 : -0.3), y: e.y + 1.35, z: LIFT.z + LIFT.rope }, act: () => { this.goal = top * RISE; } };
    }
    return null;
  }

  private enter(top: number): void {
    const e = this.edge(top);
    this.walk.start({ x: e.x, z: e.z, yaw: top ? -Math.PI / 2 : Math.PI / 2, y: e.y }, () => { this.mode = 'in'; this.t = 0; this.end = top; this.v = 0; this.goal = null; this.ctx.player.startPose('walk', { yaw: this.ctx.player.yaw, lock: true }); });
  }

  private leave(top: number): void {
    this.mode = 'out'; this.t = 0; this.end = top; this.v = 0; this.goal = null;
    this.ctx.player.touch.stop(); this.ctx.player.startPose('walk', { yaw: YAW, lock: true });
  }

  /** Both hands take the rope and go over one another as it runs. */
  private grip(): void {
    const hand = (off: number, side: number) => (_: number, c: Contact) => {
      if (this.mode !== 'ride') return false;
      const u = (((this.run / (2 * STROKE) + off) % 1) + 1) % 1, y = LIFT.low + this.h + TOP;
      let k = 0;
      if (u < 0.5) c.at.set(LIFT.x, y - STROKE * u * 2, LIFT.z + LIFT.rope);
      else { k = Math.sin((u - 0.5) * 2 * Math.PI); c.at.set(LIFT.x - side * 0.09 * k, y - STROKE * (1 - smooth(0.5, 1, u)), LIFT.z + LIFT.rope + 0.05 * k); }      // (the free hand goes round the other)
      c.fist = true; c.curl = 1 - 0.55 * k; c.into.copy(UP); c.fingers.copy(AHEAD).setX(side * 0.45);
    };
    this.ctx.player.touch.start({ seconds: 1e6, eyes: null, bow: 0.12, R: hand(0, -1), L: hand(0.5, 1) });
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.mode !== 'ride') return;
    const low = this.h < 0.01, high = this.h > RISE - 0.01;
    if ((low && this.side < 0) || (high && this.side > 0)) { offer('走出吊篮', () => this.leave(high ? 1 : 0)); hint(high ? '到树上了 · 往后是放绳子下去' : '到地面了 · 往前是拉绳子上去'); return; }
    if (this.goal === null) offer(this.side > 0 ? '一把一把往上拉' : '慢慢放绳子下去', () => { this.goal = this.side > 0 ? RISE : 0; });
    hint(`离地 ${Math.round(this.h)} 米 · 往前 拉绳上升 · 往后 放绳下降`);
  }

  update(dt: number, time: number, input: Input | null): void {
    this.walk.update(dt);
    const pl = this.ctx.player;
    if (this.mode !== 'free' && pl.state !== 'pose') { this.mode = 'free'; pl.touch.stop(); }
    let want = 0;
    if (this.mode === 'ride' && input) {
      const k = THREE.MathUtils.clamp(input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY, -1, 1);
      if (Math.abs(k) > 0.25) { this.goal = null; want = k > 0 ? PULL : -LET; this.side = Math.sign(k); }
    }
    if (this.goal !== null) {
      const d = this.goal - this.h, max = this.mode === 'ride' ? (d > 0 ? PULL : LET) : CALL;
      want = Math.sign(d) * Math.min(max, Math.abs(d) * 2.2 + 0.08);
      if (Math.abs(d) < 0.004) { this.h = this.goal; this.goal = null; want = this.v = 0; }
    }
    // each pull gives a little more way than the reach in between
    const beat = this.mode === 'ride' ? 0.82 + 0.36 * Math.abs(Math.sin(this.run / STROKE * Math.PI)) : 1;
    this.v += (want * beat - this.v) * (1 - Math.exp(-dt * (want ? 6 : 9)));
    const was = this.h;
    if (Math.abs(this.v) > 0.004) this.h = THREE.MathUtils.clamp(this.h + this.v * dt, 0, RISE);
    if (this.h === was) this.v = 0;
    if (this.goal !== null && (this.goal - was) * (this.goal - this.h) < 0) this.h = this.goal;
    const d = this.h - was;
    if (d) {
      this.run += d; this.ticked += Math.abs(d);
      if (this.ticked > STROKE) { this.ticked = 0; this.ctx.synth.creak(LIFT.x, LIFT.high + 2.9, LIFT.z, 1.5, 0.35); if (this.h < 0.02 || this.h > RISE - 0.02) this.ctx.synth.thunk(LIFT.x, LIFT.low + this.h, LIFT.z, 0.4); }
      if (this.mode === 'ride' && (this.h === 0 || this.h === RISE)) this.side = this.h ? 1 : -1;
    } else if (this.mode === 'ride' && !want) { const s = Math.round(this.run / STROKE) * STROKE; this.run += (s - this.run) * (1 - Math.exp(-dt * 5)); }      // at rest both hands hold on
    this.sway += ((d ? 1 : 0.35) * (this.h > 0.05 && this.h < RISE - 0.05 ? 1 : 0.15) - this.sway) * (1 - Math.exp(-dt * 2));
    this.place(time);
    if (this.mode === 'free') return;
    // ---- the rider: a step in, the ride, a step out
    const y = LIFT.low + this.h, b = this.basket, e = this.edge(this.end), into = this.end ? -Math.PI / 2 : Math.PI / 2;
    if (this.mode === 'ride') { seat(pl, LIFT.x, y, LIFT.z + 0.03, YAW, -b.rotation.x, -b.rotation.z); return; }
    this.t += dt;
    const k = Math.min(1, this.t / STEP), inside = this.mode === 'in' ? k : 1 - k;
    pl.poseSpeed = 1.4 * (1 - 0.7 * k);
    seat(pl, mix(e.x, LIFT.x, inside), mix(e.y, y, smooth(0.15, 0.5, inside)), LIFT.z + 0.03 * inside, this.mode === 'in' ? turn(into, YAW, smooth(0.5, 1, k)) : turn(YAW, into + Math.PI, smooth(0, 0.4, k)));
    if (k < 1) return;
    if (this.mode === 'in') { this.mode = 'ride'; this.side = this.end ? -1 : 1; pl.startPose('idle', { yaw: YAW, lock: true }); this.ctx.face(YAW, 0.25, 0.9); this.grip(); }
    else { this.mode = 'free'; pl.endPose(e.x, e.z, e.y); }
  }
}
