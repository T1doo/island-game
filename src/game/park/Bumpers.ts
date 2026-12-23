import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { ARENA, within } from '../../world/park/plan';
import type { Block, Mover } from '../../world/World';
import type { Offer } from '../Interact';
import type { Toy } from '../play/kit';
import { Walkup } from '../play/walkup';
import { clamp, CREW, Fleet, near, Rider, TAU, wrap, type ParkCtx } from './kit';

const COLORS = [0xe2583f, 0x1f9296, 0xffc22e, 0x2f7fa6, 0xf08a7a, 0x7dbb8a, 0xf39a3c, 0x8a76bd];
/** Half the floor as far as the middle of a car may go; half length and half width of a car with its rubber. */
const HX = ARENA.w - 0.98, HZ = ARENA.d - 0.98, R = 0.8, TOP = 3.5, ROUND = 90;
const CEIL = 3.75;
interface Car { x: number; z: number; yaw: number; vx: number; vz: number; spin: number; steer: number; gas: number; who: number; aim: number; back: number; bob: number; block: Block; frame: THREE.Matrix4 }
const V = new THREE.Vector3(), M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1), HIDE = new THREE.Matrix4().makeScale(0.001, 0.001, 0.001);

/** 碰碰海: eight bumper cars. Five are driven by the plush sailors, the others wait near the way in. */
export class Bumpers implements Toy, Mover {
  readonly matrix = new THREE.Matrix4(); readonly inverse = new THREE.Matrix4(); readonly radius = 11.5;
  readonly cars: Car[] = [];
  /** the car the player drives, or -1 */
  mine = -1;
  private bodies: Fleet; private wheels: Fleet; private crew: Fleet[]; private sparks: Fleet; private flash = COLORS.map(() => 0);
  private left = 0; private start = 0; private hits = 0; private best = 0; private rest = 8; private looked = 0; private inside = false; private jolt = 0;
  private walk: Walkup; private rider: Rider; private blocks: Block[];

  constructor(private ctx: ParkCtx) {
    this.matrix.makeRotationY(ARENA.yaw).setPosition(ARENA.x, ARENA.y + ARENA.floor, ARENA.z); this.inverse.copy(this.matrix).invert();
    const spots: [number, number, number, number][] = [[-6.6, -3.2, 0.4, 0], [-2.4, -3.9, 0.1, 1], [2.6, -3.7, -0.2, 2], [6.7, -2.6, -0.7, 3], [-6.9, 1.6, 1.3, 0], [-4.4, 4.3, 2.7, -1], [4.4, 4.3, -2.7, -1], [6.9, 2.4, -1.6, -1]];
    for (const [x, z, yaw, who] of spots) this.cars.push({ x, z, yaw, who, vx: 0, vz: 0, spin: 0, steer: 0, gas: 0, aim: Math.random() * 3, back: 0, bob: 0, block: { minX: 0, maxX: 0, minZ: 0, maxZ: 0, y0: 0, y1: 0.75 }, frame: new THREE.Matrix4() });
    this.blocks = this.cars.map((c) => c.block);
    this.bodies = new Fleet(ctx, 'bumperCar', 8, (i) => COLORS[i]); this.wheels = new Fleet(ctx, 'bumperWheel', 8);
    this.crew = CREW.map((n, k) => new Fleet(ctx, n, spots.filter((s) => s[3] === k).length)); this.sparks = new Fleet(ctx, 'bumperSpark', 8);
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y)); this.rider = new Rider(ctx.player);
    ctx.world.movers.push(this);
    this.lay();
  }
  near(): readonly Block[] { return this.mine >= 0 ? NONE : this.blocks; }
  covers(): boolean { return false; }
  dry(): boolean { return true; }
  get busy(): boolean { return this.mine >= 0; }

  offer(player: Player): Offer | null {
    if (this.busy || this.walk.busy) return null;
    const p = player.pos, [x, z] = within(ARENA, p.x, p.z);
    if (Math.abs(x) > ARENA.w + 0.4 || Math.abs(z) > ARENA.d + 1.6 || Math.abs(p.y - ARENA.y) > 1) return null;
    let i = -1, far = 1.9;
    this.cars.forEach((c, k) => { const d = Math.hypot(c.x - x, c.z - z); if (c.who < 0 && d < far) { far = d; i = k; } });
    if (i < 0) return null;
    return { text: '开这辆碰碰车', at: null, act: () => this.board(i) };
  }
  private board(i: number): void {
    const pl = this.ctx.player, at = pl.pos.clone(), yaw = pl.yaw;
    if (pl.state !== 'ground') return;
    pl.startPose('drive', { x: at.x, z: at.z, y: at.y, lock: true });
    this.mine = i; this.rider.board(at, yaw); this.start = 2.2; this.left = ROUND; this.hits = this.best = 0; this.looked = 0;
    this.ctx.sound.gongs(at.x, at.y + 2, at.z); this.ctx.face(ARENA.yaw + this.cars[i].yaw, 0.38);
  }
  /** The round is on: the big button is the horn. */
  get playing(): boolean { return this.mine >= 0 && this.start <= 0 && this.left > 0; }
  private leave(): void {
    const c = this.cars[this.mine], pl = this.ctx.player;
    // out on the side that is free
    let x = c.x, z = c.z, room = -1;
    for (let k = 0; k < 12; k++) { const a = c.yaw + Math.PI / 2 + k * TAU / 12, qx = c.x + Math.sin(a) * 1.35, qz = c.z + Math.cos(a) * 1.35; if (Math.abs(qx) > ARENA.w - 0.4 || Math.abs(qz) > ARENA.d - 0.4) continue; const r = Math.min(...this.cars.map((o) => (o === c ? 9 : Math.hypot(o.x - qx, o.z - qz)))) - Math.min(k, 12 - k) * 0.02; if (r > room) { room = r; x = qx; z = qz; } }
    const [wx, wz] = ARENA.at(x, z);
    this.mine = -1; c.vx = c.vz = c.spin = 0; this.rest = 10; pl.endPose(wx, wz, ARENA.y + ARENA.floor); pl.character.face({});
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.busy) return;
    offer('下车', () => this.leave());
    hint(this.start > 0 ? '坐稳，铃响就开车' : this.left > 0 ? `W S 前进后退 · A D 转方向 · 空格 按喇叭 · 还有 ${Math.ceil(this.left)} 秒 · 撞了 ${this.hits} 下` : `时间到 · 撞了 ${this.hits} 下 · 空格 再来一局`);
  }

  update(dt: number, _time: number, input: Input | null): void {
    this.walk.update(dt);
    const pl = this.ctx.player, cam = this.ctx.camera.position, away = Math.hypot(cam.x - ARENA.x, cam.z - ARENA.z);
    if (this.mine >= 0 && (pl.state !== 'pose' || !pl.poseLock)) this.mine = -1;
    if (away > 170 && this.mine < 0) { this.sparks.visible = false; return; }
    const [px, pz] = within(ARENA, pl.pos.x, pl.pos.z), driving = this.mine >= 0;
    // somebody on foot on the floor: the current goes off
    this.inside = !driving && Math.abs(px) < ARENA.w + 0.6 && Math.abs(pz) < ARENA.d + 0.9 && Math.abs(pl.pos.y - ARENA.y) < 1.5;
    if (this.inside) this.rest = 4; else if (!driving) this.rest = Math.max(0, this.rest - dt);
    if (driving && this.rider.settled) { if (this.start > 0) { this.start -= dt; if (this.start <= 0) { const p = pl.pos; this.ctx.synth.bell(p.x, p.y + 1, p.z, 3, 0.7); } } else if (this.left > 0) { this.left -= dt; if (this.left <= 0) this.over(); } else if (input?.hit('Space')) { this.left = ROUND; this.start = 1.2; this.hits = 0; } }
    if (driving && this.playing && input?.hit('Space')) this.ctx.sound.honk(pl.pos.x, pl.pos.y + 0.6, pl.pos.z);
    const live = driving ? this.start <= 0 && this.left > 0 : !this.inside && this.rest <= 0 && away < 90;
    for (let t = Math.min(dt, 0.1); t > 0.0001; t -= 0.02) this.step(Math.min(t, 0.02), live, input);
    this.lay();
    let hum = 0; for (const c of this.cars) hum = Math.max(hum, Math.hypot(c.vx, c.vz) / TOP);
    const own = driving ? this.cars[this.mine] : null, v = own ? Math.hypot(own.vx, own.vz) / TOP : hum;
    this.ctx.sound.hold('hum', own ? null : { x: ARENA.x, y: ARENA.y + 1, z: ARENA.z }, live ? (own ? 0.05 : 0.035) * (0.35 + v) : 0, 62 + 70 * v, 8, 60);
    if (!own) return;
    const f = own.frame, turn = own.steer;
    this.rider.sit(f, 0, 0.36, -0.14, 0, dt, true);
    this.rider.foot('L', f, 0.13, 0.27, 0.42); this.rider.foot('R', f, -0.13, 0.27, 0.42 + 0.03 * own.gas);
    // hands on the rim of the wheel, which turns
    for (const [side, e] of [['L', 1], ['R', -1]] as const) { const a = e * 1.25 + turn * 0.75, x = Math.sin(a) * 0.15, u = Math.cos(a) * 0.15; this.rider.hand(side, f, x, 0.74 + u * 0.55, 0.24 + u * 0.83, 1, [Math.cos(a), -Math.sin(a) * 0.55, -Math.sin(a) * 0.83], [e * -0.2, 0.4, 0.8]); }
    this.jolt = Math.max(0, this.jolt - dt * 2.5); pl.character.face({ smile: 0.9, blink: this.jolt > 0.6 ? 1 : 0 });
    this.looked = input && (input.lookX || input.lookY) ? 1.6 : this.looked - dt;
    if (this.looked <= 0 && live) this.ctx.face(pl.yaw);
  }

  private over(): void {
    const n = this.ctx.store.get('park.bumps'), p = this.ctx.player.pos; this.ctx.store.add('park.bumper');
    if (this.hits > n) this.ctx.store.set('park.bumps', this.hits);
    this.ctx.synth.bell(p.x, p.y + 1, p.z, 3, 0.7); this.ctx.notify(this.hits > n && n > 0 ? `时间到！撞了 ${this.hits} 下，破纪录了` : `时间到！一共撞了 ${this.hits} 下`);
  }

  private step(dt: number, live: boolean, input: Input | null): void {
    this.cars.forEach((c, i) => {
      if (i === this.mine) {
        const x = input ? clamp(input.axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']) - input.stickX, -1, 1) : 0, y = input ? clamp(input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY, -1, 1) : 0;
        c.steer = near(c.steer, x, 9, dt); c.gas = near(c.gas, y, 8, dt);
      } else if (c.who >= 0) this.drive(c, i, dt); else c.gas = c.steer = 0;
      const g = live ? c.gas : 0, sx = Math.sin(c.yaw), sz = Math.cos(c.yaw), along = c.vx * sx + c.vz * sz, side = c.vx * sz - c.vz * sx;
      const push = g * 5.2 - along * (g ? 5.2 / TOP : 1.6), grip = -side * 3.4;
      c.vx += (sx * push + sz * grip) * dt; c.vz += (sz * push - sx * grip) * dt;
      const want = live ? c.steer * 2.3 * clamp(0.3 + Math.abs(along) / 2.2, 0, 1) * (along < -0.3 ? -1 : 1) : 0;
      c.spin = near(c.spin, want, 5, dt); c.yaw = wrap(c.yaw + c.spin * dt); c.x += c.vx * dt; c.z += c.vz * dt; c.bob = Math.max(0, c.bob - dt * 3);
      // the rubber along the edge
      const v = Math.max(Math.abs(c.x) > HX ? Math.abs(c.vx) : 0, Math.abs(c.z) > HZ ? Math.abs(c.vz) : 0);
      if (Math.abs(c.x) > HX) { c.x = Math.sign(c.x) * HX; if (c.vx * c.x > 0) c.vx *= -0.55; }
      if (Math.abs(c.z) > HZ) { c.z = Math.sign(c.z) * HZ; if (c.vz * c.z > 0) c.vz *= -0.55; }
      if (v > 0.8) this.bump(c, null, v);
    });
    for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
      const a = this.cars[i], b = this.cars[j]; let dx = b.x - a.x, dz = b.z - a.z; const d = Math.hypot(dx, dz) || 0.01;
      dx /= d; dz /= d;
      const reach = this.span(a, dx, dz) + this.span(b, dx, dz);
      if (d >= reach) continue;
      const push = (reach - d) / 2, shut = (a.vx - b.vx) * dx + (a.vz - b.vz) * dz;
      a.x -= dx * push; a.z -= dz * push; b.x += dx * push; b.z += dz * push;
      if (shut <= 0) continue;
      const k = shut * 0.88 + (shut > 0.5 ? 0.45 : 0);      // rubber gives more back than it got
      a.vx -= dx * k; a.vz -= dz * k; b.vx += dx * k; b.vz += dz * k;
      const twist = (c: Car, s: number) => { c.spin += clamp((Math.sin(c.yaw) * dz - Math.cos(c.yaw) * dx) * s * shut * 1.1, -3, 3); };
      twist(a, 1); twist(b, -1);
      if (shut > 0.7) this.bump(a, b, shut);
    }
  }
  /** How far a car reaches in a direction: it is longer than it is wide. */
  private span(c: Car, dx: number, dz: number): number { const k = Math.abs(dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw)); return 0.7 + 0.27 * k * k + (R - 0.8); }

  private bump(a: Car, b: Car | null, v: number): void {
    const k = clamp(v / 5, 0, 1), i = this.cars.indexOf(a), own = this.mine >= 0 && (i === this.mine || (b && this.cars.indexOf(b) === this.mine)), [x, z] = ARENA.at(b ? (a.x + b.x) / 2 : a.x, b ? (a.z + b.z) / 2 : a.z);
    if (a.bob > 0.7 && !own) return;
    a.bob = 1; if (b) b.bob = 1;
    this.ctx.sound.thump(x, ARENA.y + 0.5, z, k);
    if (v > 1.6) { this.flash[i] = 0.16; if (own) this.ctx.sound.hold('spark', null, 0.05, 3800); }
    if (own) { this.jolt = 1; if (b) this.hits++; }
  }

  /** The sailors: they wander, pick somebody to run into, back out when they are stuck. */
  private drive(c: Car, i: number, dt: number): void {
    c.aim -= dt;
    const slow = Math.hypot(c.vx, c.vz) < 0.35;
    if (c.back > 0) { c.back -= dt; c.gas = -0.8; return; }
    if (slow && c.gas > 0.5 && c.aim < 2.2) { c.back = 0.7 + 0.5 * Math.random(); c.steer = Math.random() < 0.5 ? 1 : -1; c.aim = 3; return; }
    if (c.aim <= 0) { c.aim = 2.5 + 3 * Math.random(); this.goal[i] = Math.random() < 0.55 ? (this.mine >= 0 && Math.random() < 0.45 ? this.mine : Math.floor(Math.random() * 8)) : -1; this.at[i] = [(Math.random() * 2 - 1) * (HX - 1), (Math.random() * 2 - 1) * (HZ - 1)]; if (this.goal[i] === i) this.goal[i] = -1; }
    const g = this.goal[i] ?? -1, [tx, tz] = g >= 0 ? [this.cars[g].x, this.cars[g].z] : this.at[i] ?? [0, 0], off = wrap(Math.atan2(tx - c.x, tz - c.z) - c.yaw);
    c.steer = near(c.steer, clamp(off * 1.6, -1, 1), 5, dt); c.gas = near(c.gas, Math.abs(off) > 1.9 ? 0.45 : 0.86, 4, dt);
    if (Math.hypot(tx - c.x, tz - c.z) < 1 && g < 0) c.aim = 0;
  }
  private goal: number[] = []; private at: [number, number][] = [];

  private lay(): void {
    const n = this.crew.map(() => 0); let lit = false;
    this.cars.forEach((c, i) => {
      const tip = Math.sin(c.bob * 9) * c.bob * 0.05;
      c.frame.compose(V.set(c.x, 0, c.z), Q.setFromEuler(E.set(tip, c.yaw, -c.spin * 0.02, 'YXZ')), ONE).premultiply(this.matrix);
      this.bodies.set(i, c.frame);
      this.wheels.set(i, M4.copy(c.frame).multiply(M5.makeRotationX(0.59).setPosition(0, 0.74, 0.24)).multiply(M5.makeRotationY(c.steer * 0.75)));
      if (c.who >= 0) this.crew[c.who].set(n[c.who]++, M4.copy(c.frame).multiply(M5.makeRotationFromEuler(E.set(-tip * 3, 0, c.spin * 0.06)).setPosition(0, 0.37, -0.2)));
      const h = 0.62, b = c.block; b.minX = c.x - h; b.maxX = c.x + h; b.minZ = c.z - h; b.maxZ = c.z + h;
      const f = this.flash[i] -= 1 / 60;
      if (f > 0) { lit = true; this.sparks.set(i, M4.copy(c.frame).multiply(M5.makeRotationY(f * 90).setPosition(0, CEIL - 0.22, -0.72))); } else this.sparks.set(i, HIDE);
    });
    for (const f of [this.bodies, this.wheels, this.sparks, ...this.crew]) f.done();
    this.sparks.visible = lit;
    if (!lit) this.ctx.sound.hold('spark', null, 0, 3800);
  }
}
const NONE: readonly Block[] = [];
