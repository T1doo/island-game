import * as THREE from 'three';
import type { Input } from '../../core/Input';
import { Contact } from '../../fauna/contact';
import { Kind } from '../../fauna/Kind';
import type { FourLegs } from '../../fauna/motion';
import { DOUBLE_SIDED, LIDS, makeMover } from '../../fauna/species';
import type { CameraRig } from '../../player/CameraRig';
import type { Player } from '../../player/Player';
import type { TouchControls } from '../../ui/Touch';
import type { World } from '../../world/World';
import type { Interact } from '../Interact';
import { Walkup } from '../play/walkup';
import { Puffs } from '../vehicles/fx';
import { HorseSim, PACE, type Aids } from './HorseSim';
import { Reins } from './Reins';
import { lay, Rider } from './rider';

export interface Stall { id: string; name: string; coat: number; x: number; z: number; yaw: number }

export interface Horse {
  stall: Stall; sim: HorseSim; mover: FourLegs | null; saddled: boolean; seed: number;
  /** metres from the camera */
  far: number;
}

type Stage = 'up' | 'ride' | 'down';

const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
const exp = (dt: number, k: number) => 1 - Math.exp(-dt * k);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const V = new THREE.Vector3(), E = new THREE.Euler(), FR = new THREE.Frustum(), PM = new THREE.Matrix4(), BALL = new THREE.Sphere();
const WHITE = new THREE.Color(1, 1, 1);
/** beside the saddle, where one gets on: metres to the side and ahead (as the clip has it) */
const BESIDE = { side: 0.70, ahead: -0.06 };
const LENGTH = { up: 1.72, down: 1.72 * 0.85 };
const HINT = 'W 走和小跑 · Shift 飞奔 · S 慢下来 · A D 转弯 · 空格 跳';

/**
 * The four horses of the ranch, and riding them. A ridden horse owns the player as a vehicle does (Player's state `ride`):
 * this class writes the player's position and the body's transform every frame, after `player.update`.
 */
export class Horses {
  readonly group = new THREE.Group();
  readonly list: Horse[] = [];
  riding: Horse | null = null;
  onNotice: (text: string) => void = () => {};
  /** a hoof comes down at a place: how hard, 0..1 */
  onHoof: (x: number, y: number, z: number, hard: number, mine: boolean) => void = () => {};
  readonly kinds = [new Kind('horse', 4, { double: DOUBLE_SIDED.has('horse'), ...LIDS.horse }), new Kind('horse-tack', 4, { double: true, roughness: 0.6 })] as const;
  readonly reins = new Reins(4);
  private contact = new Contact(); private puffs = new Puffs(); private owed = 0;
  private rider = new Rider(); private walk: Walkup;
  private stage: Stage = 'ride'; private t = 0; private side = 1; private from = new THREE.Vector3(); private fromYaw = 0;
  private lookIdle = 0; private steering = 0; private boom = 1; private kick = 0; private said = -9;
  private aids: Aids = { go: 0, fast: false, back: false, turn: 0, heading: null, jump: false };

  constructor(private world: World, private player: Player, stalls: Stall[]) {
    this.group.name = 'horses'; this.walk = new Walkup(player, (x, z, y) => world.groundAt(x, z, y));
    for (const k of this.kinds) this.group.add(k.near, k.far);
    this.group.add(this.reins.mesh, this.contact.mesh, this.puffs.points);
    stalls.forEach((stall, i) => {
      const sim = new HorseSim(world); sim.place(stall.x, stall.z, stall.yaw);
      this.list.push({ stall, sim, mover: null, saddled: true, seed: (0.31 + i * 0.618034) % 1, far: 1e9 });
    });
  }

  async load(): Promise<void> { for (const k of this.kinds) await k.load().catch((e) => console.warn('[horses]', e)); }

  /** Everything that has to be drawn once before play starts (Game.prewarm); returns what puts it back. */
  warm(): () => void {
    const geos = this.kinds.flatMap((k) => [k.near.geometry, k.far.geometry]) as THREE.InstancedBufferGeometry[], counts = geos.map((g) => g.instanceCount);
    for (const g of geos) g.instanceCount = 1;
    return () => geos.forEach((g, i) => { g.instanceCount = counts[i]; });
  }

  // ------------------------------------------------------------------------------------------ getting on and off
  attach(interact: Interact): void {
    interact.overlays.push((offer, hint) => {
      const r = this.riding, p = this.player;
      if (r) { if (this.stage === 'ride') { if (Math.abs(r.sim.forward) < 2.2 && !r.sim.air) offer('下马', () => this.leave()); hint(HINT); } return; }
      if (p.frozen || p.busy || p.state !== 'ground' || this.walk.busy) return;
      const h = this.near(); if (h) offer(`骑上${h.stall.name}`, () => this.mount(h));
    });
  }

  addTouch(_touch: TouchControls): void { /* the big button jumps and the run button canters: see Touch.ts */ }

  /** The horse beside the player, if there is one they could get on. */
  private near(): Horse | null {
    const p = this.player.pos; let best: Horse | null = null, d0 = 1.15;
    for (const h of this.list) {
      if (!h.mover || !h.saddled || Math.abs(h.sim.y - p.y) > 1) continue;
      const d = Math.hypot(...this.off(h, p.x, p.z)); if (d < d0) { best = h; d0 = d; }
    }
    return best;
  }
  /** How far a point is from the outline of a horse: to the side, along it. */
  private off(h: Horse, x: number, z: number): [number, number] {
    const [a, b] = this.local(h, x, z); return [Math.max(0, Math.abs(a) - 0.3), Math.max(0, Math.abs(b + 0.1) - 0.95)];
  }
  private local(h: Horse, x: number, z: number): [number, number] {
    const s = h.sim, fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), dx = x - s.x, dz = z - s.z; return [dx * fz - dz * fx, dx * fx + dz * fz];
  }
  private beside(h: Horse, side: number, out = BESIDE.side): THREE.Vector3 {
    const s = h.sim, fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), x = s.x + fz * side * out + fx * BESIDE.ahead, z = s.z - fx * side * out + fz * BESIDE.ahead;
    return V.set(x, this.world.groundAt(x, z, s.y + 0.4), z);
  }

  mount(h: Horse): void {
    if (this.riding || !h.mover) return;
    const side = this.local(h, this.player.pos.x, this.player.pos.z)[0] >= 0 ? 1 : -1, at = this.beside(h, side);
    this.walk.start({ x: at.x, z: at.z, yaw: h.sim.yaw - side * 1.35, y: at.y }, () => {
      this.riding = h; this.side = side; this.stage = 'up'; this.t = 0; this.from.copy(this.player.pos); this.fromYaw = this.player.yaw;
      this.player.startRide(side > 0 ? 'rideUp' : 'rideUpR'); this.rider.start(h.mover!); this.lookIdle = 0;
    });
  }

  leave(): void {
    const h = this.riding; if (!h || this.stage !== 'ride') return;
    // on the near side, unless there is no room for it
    const free = (s: number) => { const q = this.beside(h, s, 0.8); return Math.abs(q.y - h.sim.y) < 0.7 && !this.world.blocked(q.x, q.z, 0.3, q.y); };
    this.side = free(1) || !free(-1) ? 1 : -1; this.stage = 'down'; this.t = 0; this.player.setRideAnim(this.side > 0 ? 'rideDown' : 'rideDownR');
  }

  private down(h: Horse): void {
    const at = this.beside(h, this.side); this.riding = null; this.rider.settled = 0;
    this.player.stopRide(at.x, at.y, at.z, h.sim.yaw - this.side * 1.35);
  }

  /** Put down wherever one is (the player is taken somewhere else). */
  drop(): void { if (this.riding) this.down(this.riding); }

  // ------------------------------------------------------------------------------------------ every frame
  /** Run after `player.update`. Returns how the camera should look at the rider, or null on foot. */
  update(dt: number, input: Input | null, time: number, rig: CameraRig, camera: THREE.PerspectiveCamera, fov: number, viewHeight: number): { eye: number } | null {
    this.walk.update(dt);
    const cam = camera.position, r = this.riding, [body, tack] = this.kinds;
    if (!body.skel || !tack.skel) return null;
    FR.setFromProjectionMatrix(PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    body.begin(); tack.begin(); this.reins.begin(); this.contact.begin();
    if (r) this.command(dt, input, time, rig, r);
    for (const h of this.list) {
      const s = h.sim, mine = h === r; h.far = Math.hypot(s.x - cam.x, s.y - cam.y, s.z - cam.z);
      if (h.far > 260 && !mine) continue;
      const m = h.mover ??= makeMover('horse', body.skel, body.mouth, h.seed) as FourLegs;
      if (mine) { s.step(dt, this.aids, time); if (s.refuses && this.aids.go > 0) this.refuse(s.refuses, time); }
      BALL.center.set(s.x, s.y + 0.9, s.z); BALL.radius = 1.7;
      const seen = mine || FR.intersectsSphere(BALL);
      if (!seen && h.far > 14) continue;
      this.pose(h, dt); m.update(dt); this.hooves(h, mine);
      const fine = h.far < 24;
      body.draw(m.pose, fine, WHITE, h.stall.coat); if (h.saddled) tack.draw(m.pose, fine, WHITE, h.stall.coat);
      if (mine) this.seat(dt, h); else if (h.saddled && h.far < 40) lay(m, this.reins);
      if (h.far < 28 && !s.air) this.contact.add(m.pose, 0.42);
    }
    body.end(); tack.end(); this.reins.end(); this.contact.end();
    this.puffs.setScale(viewHeight, camera.fov); this.puffs.update(dt);
    if (!this.riding) this.shove();
    return this.view(dt, rig, camera, fov);
  }

  /** What the player's hands and legs tell it. */
  private command(dt: number, input: Input | null, time: number, rig: CameraRig, h: Horse): void {
    const a = this.aids, s = h.sim, on = input && !this.player.frozen && this.stage === 'ride';
    a.go = a.turn = 0; a.fast = a.back = a.jump = false; a.heading = null;
    if (!on) { a.back = Math.abs(s.forward) > 0.3 && this.stage !== 'ride'; return; }
    const up = input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY, side = clamp(input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX, -1, 1), much = Math.min(1, Math.hypot(up, side));
    a.go = up > 0.12 ? much : 0; a.back = up < -0.35; a.fast = input.down('ShiftLeft') || input.down('ShiftRight');
    a.turn = Math.abs(side) > 0.16 ? Math.sign(side) * ((Math.abs(side) - 0.16) / 0.84) ** 1.3 : 0; a.jump = input.hit('Space');
    if (input.lookX || input.lookY) this.lookIdle = 0; else this.lookIdle = Math.min(5, this.lookIdle + dt);
    this.steering = a.turn ? 0.35 : Math.max(0, this.steering - dt);
    if (!this.steering) a.heading = rig.yaw + Math.PI;
    void time;
  }

  private refuse(why: HorseSim['refuses'], time: number): void {
    if (time - this.said < 5) return; this.said = time;
    this.onNotice(why === 'water' ? '前面水太深，马不肯走了' : why === 'drop' ? '前面是陡坎，马停住了' : '坡太陡，马上不去');
  }

  private pose(h: Horse, dt: number): void {
    const m = h.mover!, s = h.sim, w = m.want, mine = h === this.riding;
    for (const k of Object.keys(w) as (keyof typeof w)[]) w[k] = 0;
    m.v = s.forward; m.w = s.w; m.leap = s.air ? s.leap : null; m.slope.pitch = -s.pitch;
    m.look = null; if (mine) w.alert = Math.abs(s.forward) > PACE.trot + 0.5 || s.refuses ? 0.8 : 0.25;
    m.pose.place.set(s.x, s.y, s.z); m.pose.turn.setFromEuler(E.set(-s.pitch, s.yaw, s.roll, 'YXZ'));
    void dt;
  }

  private hooves(h: Horse, mine: boolean): void {
    const s = h.sim, m = h.mover!, v = Math.abs(s.forward);
    if (s.landed) this.onHoof(s.x, s.y, s.z, clamp(0.5 + s.landed / 9, 0, 1), mine); else if (m.stepped && v > 0.3 && !s.air) this.onHoof(s.x, s.y, s.z, 0.35 + 0.5 * smooth(v, 1.5, 8), mine);
    // dust, or spray in the shallows
    if (h.far > 90) return;
    const wet = s.wade > 0.06, go = (n: number) => { for (let i = 0; i < n; i++) {
      const b = Math.random() < 0.5 ? 0.35 : -0.8, k = (Math.random() - 0.5) * 0.5, fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), x = s.x + fx * b + fz * k, z = s.z + fz * b - fx * k, r = () => Math.random() - 0.5;
      if (wet) this.puffs.emit(x, s.y + s.wade + 0.04, z, s.vx * 0.35 + r() * 2, 1 + Math.random() * 1.6 * Math.min(1, v / 5), s.vz * 0.35 + r() * 2, 0.16, 0.8, 0.55, 0.92, 0.97, 1, 0.5, 1.4, 9);
      else this.puffs.emit(x, s.y + 0.05, z, s.vx * 0.12 + r() * 0.8, 0.3 + Math.random() * 0.5, s.vz * 0.12 + r() * 0.8, 0.2, 1.1, 0.8 + Math.random() * 0.4, 0.78, 0.70, 0.55, 0.15, 1.8);
    } };
    if (s.landed) go(7); else if (m.stepped && v > (wet ? 0.8 : 4.4) && !s.air) go(wet ? 3 : 1);
  }

  private seat(dt: number, h: Horse): void {
    const m = h.mover!, p = this.player, s = h.sim, c = p.character; this.t += dt;
    const long = LENGTH[this.stage === 'down' ? 'down' : 'up'];
    if (this.stage === 'up' && this.t >= long - 0.1) this.stage = 'ride';
    if (this.stage === 'down' && this.t >= long) { this.down(h); return; }
    if (this.stage === 'ride') p.setRideAnim(this.rider.forward ? 'rideLight' : 'ride');
    this.rider.settled += ((this.stage === 'ride' ? 1 : 0) - this.rider.settled) * exp(dt, this.stage === 'ride' ? 7 : 16);
    this.rider.sit(dt, m, s, c); this.rider.limbs(m, s, c, this.reins);
    p.pos.set(s.x, s.y, s.z); p.yaw = s.yaw; p.vel.set(s.vx, s.vy, s.vz); p.speed = Math.abs(s.forward);
    // the camera does not jump over while one gets on
    if (this.stage !== 'ride') { const at = this.beside(h, this.side), k = this.stage === 'up' ? 1 - smooth(this.t, 0.5, long) : smooth(this.t, 0, long - 0.4); p.pos.lerp(this.stage === 'up' ? this.from : at, k); }
  }

  private view(dt: number, rig: CameraRig, camera: THREE.PerspectiveCamera, fov: number): { eye: number } | null {
    const r = this.riding, v = r ? Math.abs(r.sim.forward) : 0; let kick = 0;
    this.boom += ((r ? 1.08 + 0.12 * smooth(v, 4, 10) : 1) - this.boom) * exp(dt, 3); if (r || Math.abs(this.boom - 1) > 0.004) rig.boom = this.boom;
    if (r && this.stage === 'ride') {
      const s = r.sim, want = s.yaw + Math.PI, d = wrap(want - rig.yaw);
      // turning, the picture turns along; otherwise the horse follows where one looks
      if (this.steering) rig.yaw += s.w * dt + d * exp(dt, this.lookIdle > 0.3 ? 2.6 : 0.4);
      if (this.lookIdle > 1.6 && s.forward > 2) rig.pitch += ((rig.inside ? 0.08 : 0.2) - rig.pitch) * exp(dt, 0.5);
      kick = smooth(v, 5, 10.5) * 7;
    }
    this.kick += (kick - this.kick) * exp(dt, 2.5);
    if (this.kick > 0.03) { camera.fov = fov + this.kick; camera.updateProjectionMatrix(); } else if (this.kick > 0) { this.kick = 0; camera.fov = fov; camera.updateProjectionMatrix(); }
    return r ? { eye: this.stage === 'ride' ? 2.05 : 1.3 + 0.75 * (this.stage === 'up' ? smooth(this.t, 0.5, 1.7) : 1 - smooth(this.t, 0, 1.2)) } : null;
  }

  /** On foot one does not walk through a horse. */
  private shove(): void {
    const p = this.player; if (p.state !== 'ground' && p.state !== 'air') return;
    for (const h of this.list) {
      const s = h.sim; if (Math.abs(s.x - p.pos.x) + Math.abs(s.z - p.pos.z) > 4 || Math.abs(s.y - p.pos.y) > 1.3) continue;
      const [a, b] = this.local(h, p.pos.x, p.pos.z), ox = 0.52 - Math.abs(a), oz = 1.25 - Math.abs(b + 0.05); if (ox <= 0 || oz <= 0) continue;
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
      if (ox < oz) { const d = ox * (Math.sign(a) || 1); p.pos.x += fz * d; p.pos.z -= fx * d; } else { const d = oz * (Math.sign(b + 0.05) || 1); p.pos.x += fx * d; p.pos.z += fz * d; }
    }
  }
}
