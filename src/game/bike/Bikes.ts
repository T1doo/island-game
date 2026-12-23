import * as THREE from 'three';
import type { AudioEngine } from '../../audio/AudioEngine';
import type { Input } from '../../core/Input';
import type { CameraRig } from '../../player/CameraRig';
import type { Player } from '../../player/Player';
import { handDark, handLamp } from '../../render/lamps';
import type { TouchControls } from '../../ui/Touch';
import { STAND, type BikeStands } from '../../world/BikeStands';
import type { World } from '../../world/World';
import type { Interact } from '../Interact';
import type { Vehicles } from '../vehicles/Vehicles';
import type { Controls } from '../vehicles/sim';
import { AXIS, loadBikes, SPEC, type BikePack, type Paint, type Parked, type Rig } from './model';
import { BikeSim, LEAN_STAND } from './sim';
import { BikeSounds } from './sound';

interface Bike { id: string; paint: Paint; place: string; home: { x: number; y: number; z: number; yaw: number }; sim: BikeSim; parked: Parked | null; /** it stands where it is kept */ in: boolean }

export const BIKE_HINT = 'W S 骑行刹车 · A D 转弯 · 空格 跳一下 · Shift 用力蹬 · Q 车铃 · L 车灯';
const NEAR = 13, SIGHT = 260;
/** seconds that getting on and getting off take */
const ON = 0.55, OFF = 0.42;
/** the folded kick stand */
const FOLDED = 1.48;
const V = new THREE.Vector3(), W = new THREE.Vector3(), U = new THREE.Vector3(), T = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Quaternion(), QS = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), GLOW = new THREE.Color();
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (t: number) => t * t * (3 - 2 * t);

/**
 * The bicycles of the island: two at every stand, left wherever one gets off, called back at their stand. The one that is ridden is a jointed
 * model of its own (`rig`) that takes the paint of whichever is mounted; those that stand are one mesh each.
 * Like the vehicles it owns the player while riding: `update` runs after `player.update`, `hold` puts hands and feet on once the body is in its pose.
 */
export class Bikes {
  readonly group = new THREE.Group();
  readonly list: Bike[] = [];
  riding: Bike | null = null;
  readonly ready: Promise<void>;
  onNotice: (text: string) => void = () => {};
  /** What the ground is made of there. */
  ground: (at: THREE.Vector3) => string = () => '';
  /** Somebody rings: whoever is near may look round. */
  onBell: (x: number, z: number) => void = () => {};
  private rig: Rig | null = null; private pack: BikePack | null = null;
  private sounds: BikeSounds;
  private c: Controls = { throttle: 0, steer: 0, up: 0, boost: false, brake: false };
  /** getting on: 0 to 1; getting off: 1 to 0 */
  private seat = 0; private off = 0;
  private from = new THREE.Vector3(); private fromQ = new THREE.Quaternion(); private to = new THREE.Vector3();
  private boom = 1; private kick = 0; private swing = false; private idle = 0;
  private said = -9; private ring = 0; private owed = 0; private lean = 0;
  private lamp = false; private lampSet = false;

  constructor(private world: World, private player: Player, audio: AudioEngine, private stands: BikeStands, private vehicles: Vehicles) {
    this.group.name = 'bikes';
    this.sounds = new BikeSounds(audio);
    for (const s of stands.at) STAND.slots.forEach((side, i) => {
      const sin = Math.sin(s.yaw), cos = Math.cos(s.yaw), home = { x: s.x + cos * side + sin * STAND.out, z: s.z - sin * side + cos * STAND.out, y: s.y + STAND.floor, yaw: s.yaw };
      const b: Bike = { id: `${s.id}${i + 1}`, paint: s.bikes[i] as Paint, place: s.place, home, sim: new BikeSim(world), parked: null, in: true };
      this.list.push(b); this.home(b);
    });
    this.ready = loadBikes().then((pack) => {
      this.pack = pack; this.rig = pack.rig();
      this.rig.root.rotation.order = 'YXZ'; this.rig.root.visible = false; this.group.add(this.rig.root);
      for (const b of this.list) { b.parked = pack.parked(b.paint); b.parked.root.rotation.order = 'YXZ'; this.group.add(b.parked.root); this.stand(b); }
    }).catch((err) => { console.error('[bikes] could not load the model', err); });
  }

  /** What carries the player, for the animals that come along. */
  get carrier(): THREE.Object3D | null { return this.riding && this.rig && this.seat > 0.6 && !this.off ? this.rig.root : null; }
  get touchState(): string | null { return this.riding ? 'bike' : null; }

  /** Put it back where it is kept. */
  private home(b: Bike): void { const h = b.home; b.sim.place(h.x, h.z, h.yaw, h.y); b.sim.y = h.y; b.sim.pitch = 0; b.sim.roll = LEAN_STAND * 0.4; b.in = true; this.stand(b); }
  private stand(b: Bike): void {
    const p = b.parked, s = b.sim;
    if (!p) return;
    p.root.position.set(s.x, s.y, s.z); p.root.rotation.set(-s.pitch, s.yaw, s.roll); p.root.updateMatrixWorld(true);
  }

  attach(interact: Interact): void {
    interact.overlays.push((offer, hint) => {
      const b = this.riding, p = this.player;
      if (b) {
        if (this.off || this.seat < 1) { hint(''); return; }
        if (b.sim.speed < 3) offer('下车', () => this.leave());
        hint(BIKE_HINT);
        return;
      }
      if (p.frozen || p.busy || p.state !== 'ground' || p.crouching) return;
      const near = this.near();
      if (near) offer('骑自行车', () => this.enter(near));
    });
    interact.providers.push((p) => {
      for (const b of this.list) {
        if (b.in || b === this.riding || Math.hypot(p.pos.x - b.home.x, p.pos.z - b.home.z) > 2.6 || Math.hypot(b.sim.x - b.home.x, b.sim.z - b.home.z) < 12) continue;
        return { text: '把自行车叫回这里', act: () => { this.home(b); this.sounds.bell(); this.onNotice(`自行车回到${b.place}的驿站了`); } };
      }
      return null;
    });
  }

  addTouch(touch: TouchControls): void {
    touch.addButton({ id: 'bike-bell', label: '车铃', code: 'KeyQ', show: () => !!this.riding });
    touch.addButton({ id: 'bike-lamp', label: () => (this.lamp ? '关灯' : '开灯'), code: 'KeyL', show: () => !!this.riding });
  }

  /** For the map: the stands, and the bicycles that were left somewhere. */
  sites(): { id: string; name: string; kind: 'bike'; x: number; z: number; blurb: string }[] {
    const out = this.stands.at.map((s) => ({ id: `bikes-${s.id}`, name: `单车驿站·${s.place}`, kind: 'bike' as const, x: s.x, z: s.z, blurb: '走到自行车旁边按 E 就能骑，骑到哪儿停哪儿，回来还能把车叫回驿站' }));
    for (const b of this.list) if (!b.in) out.push({ id: `bike-${b.id}`, name: '自行车', kind: 'bike', x: b.sim.x, z: b.sim.z, blurb: b === this.riding ? '你正骑着它' : `停在这里的自行车，平时在${b.place}的驿站` });
    return out;
  }

  /** Metres from a bicycle's middle line, seen from above; `out` = to its left, ahead. */
  private gap(b: Bike, x: number, z: number, out?: THREE.Vector2): number {
    const s = b.sim, fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), dx = x - s.x, dz = z - s.z, ahead = dx * fx + dz * fz, left = dx * fz - dz * fx;
    out?.set(left, ahead);
    return Math.hypot(left, Math.max(0, Math.abs(ahead - 0.05) - 0.72));
  }
  private near(): Bike | null {
    const p = this.player.pos;
    let best: Bike | null = null, d = 1.25;
    for (const b of this.list) if (b.parked && Math.abs(b.sim.y - p.y) < 1.1) { const g = this.gap(b, p.x, p.z); if (g < d) { d = g; best = b; } }
    return best;
  }

  enter(b: Bike): void {
    const rig = this.rig, p = this.player, c = p.character;
    if (this.riding || !rig || !b.parked) return;
    this.riding = b; this.seat = 0; this.off = 0; this.lean = 0;
    rig.paint(b.paint); rig.root.visible = true; b.parked.root.visible = false;
    this.from.copy(c.root.position); this.fromQ.copy(c.root.quaternion);
    b.sim.loose = b.in; b.in = false;
    p.startRide('bike');
    this.swing = true; this.idle = 0;
    this.sounds.stand();
    this.pose(0);
  }

  /** Get off to the left, or wherever there is room beside it. */
  leave(): void {
    const b = this.riding;
    if (!b || this.off) return;
    const s = b.sim, w = this.world, fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    let found = false;
    for (const [a, l] of [[0.62, -0.15], [-0.62, -0.15], [0.62, 0.4], [-0.62, 0.4], [0.62, -0.7], [-0.62, -0.7], [0, -1.35], [0, 1.45], [0.95, 0], [-0.95, 0]]) {
      V.set(s.x + fz * a + fx * l, 0, s.z - fx * a + fz * l); V.y = w.groundAt(V.x, V.z, s.y + 0.6);
      if (Math.abs(V.y - s.y) > 0.7 || w.blocked(V.x, V.z, 0.3, V.y)) continue;
      W.copy(V); w.resolveColliders(W, 0.3);
      if (Math.hypot(W.x - V.x, W.z - V.z) > 0.05) continue;
      found = true; break;
    }
    if (!found) V.set(s.x, s.y + 0.1, s.z);
    this.to.copy(V);
    this.off = 1e-4; this.from.copy(this.player.character.root.position); this.fromQ.copy(this.player.character.root.quaternion);
    this.player.setRideAnim('idle');
    this.sounds.stand(); this.sounds.rest();
  }

  private done(): void {
    const b = this.riding!, s = b.sim;
    this.riding = null; this.off = 0; this.seat = 0;
    this.rig!.root.visible = false; b.parked!.root.visible = true;
    s.vx = s.vy = s.vz = 0; s.roll = LEAN_STAND;
    this.stand(b);
    const h = b.home;      // ridden back into its place: it stands in the cradle again
    if (Math.hypot(s.x - h.x, s.z - h.z) < 0.9) this.home(b);
    this.player.stopRide(this.to.x, this.to.y, this.to.z, s.yaw);
  }

  /** After `player.update` and the vehicles. Returns how high the camera looks, or null when nobody rides. */
  update(dt: number, input: Input | null, time: number, rig: CameraRig, camera: THREE.PerspectiveCamera, hour: number, fov: number): { eye: number } | null {
    const b = this.riding, p = this.player, cam = camera.position, night = hour < 5.9 || hour > 18.4;
    this.ring = Math.max(0, this.ring - dt);
    const far = Math.tan(camera.fov * 0.00873) / 0.466;
    for (const o of this.list) {
      const m = o.parked;
      if (!m || o === b) continue;
      const d = Math.hypot(o.sim.x - cam.x, o.sim.y - cam.y, o.sim.z - cam.z) * far, near = d < (m.near.visible ? NEAR + 1 : NEAR);
      m.root.visible = d < SIGHT; m.near.visible = near; m.far.visible = !near; m.shade.visible = near;
    }
    let kick = 0;
    if (b && this.rig) {
      const s = b.sim, c = this.c;
      c.throttle = c.steer = c.up = 0; c.boost = false;
      if (input && !p.frozen && !this.off && this.seat > 0.7) {
        c.throttle = THREE.MathUtils.clamp(input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY, -1, 1);
        c.steer = THREE.MathUtils.clamp(input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX, -1, 1);
        if (Math.abs(c.throttle) < 0.12) c.throttle = 0;
        if (input.hit('Space')) c.up = 1;
        c.boost = input.down('ShiftLeft') || input.down('ShiftRight');
        if (input.hit('KeyQ') && this.ring <= 0) { this.ring = 0.45; this.sounds.bell(); this.onBell(s.x, s.z); }
        if (input.hit('KeyL')) { this.lamp = !this.lamp; this.lampSet = true; }
      }
      if (input && (input.lookX || input.lookY)) { this.idle = 0; this.swing = false; } else this.idle = Math.min(5, this.idle + dt);
      if (!this.lampSet) this.lamp = night;
      const n = dt > 0.02 ? Math.min(4, Math.ceil(dt / 0.017)) : 1;
      let landed = 0, bump = 0;
      for (let k = 0; k < n; k++) {
        s.step(dt / n, c, time); c.up = 0;
        landed = Math.max(landed, s.landed); bump = Math.max(bump, s.bump);
        this.fend(s);
      }
      if (s.loose && Math.hypot(s.x - b.home.x, s.z - b.home.z) > 1.5) s.loose = false;
      if (bump > 2 || landed > 2.4) this.sounds.thump(Math.min(1, Math.max(bump, landed) / 9));
      if (s.stuck && time - this.said > 4) { this.said = time; this.onNotice(s.stuck); }
      const treading = c.throttle > 0 && s.forward > 0.1;
      if (!this.off) this.sounds.ride(dt, s.forward, treading, s.braking, s.grounded, s.wade);
      this.dust(s, dt);

      if (this.off) { this.off += dt / OFF; if (this.off >= 1) { this.done(); return this.view(dt, rig, camera, 0, fov); } }
      else this.seat = Math.min(1, this.seat + dt / ON);
      this.lean += ((treading ? 0.05 + 0.16 * s.effort * (c.boost ? 1.4 : 0.6) : 0) + (s.grounded ? 0 : 0.1) - this.lean) * (1 - Math.exp(-dt * 3.5));
      p.pos.set(s.x, s.y, s.z); p.yaw = s.yaw; p.vel.set(s.vx, s.vy, s.vz); p.speed = s.speed;
      this.pose(dt);
      if (this.swing || (this.idle > 1.2 && s.forward > 1.5)) {
        const d = wrap(s.yaw + Math.PI - rig.yaw);
        rig.yaw += d * (1 - Math.exp(-dt * (this.swing ? 4.5 : 2.2)));
        if (this.swing && Math.abs(d) < 0.05) this.swing = false;
        if (s.forward > 1.5) rig.pitch += ((rig.inside ? 0.32 : 0.17) - s.pitch * 0.5 - rig.pitch) * (1 - Math.exp(-dt * 0.6));
      }
      kick = THREE.MathUtils.smoothstep(s.speed, 5.5, 13) * 7;
      if (this.pack) this.pack.lamp.emissiveIntensity = this.lamp ? 3.2 : 0.2;
      if (this.pack) this.pack.tail.emissiveIntensity = this.lamp || s.braking > 0.2 ? 2.4 : 0.25;
    } else { this.shove(); this.lampSet = false; }
    return this.view(dt, rig, camera, kick, fov);
  }

  private view(dt: number, rig: CameraRig, camera: THREE.PerspectiveCamera, kick: number, fov: number): { eye: number } | null {
    const on = !!this.riding && !this.off;
    this.boom += ((on ? 0.92 : 1) - this.boom) * (1 - Math.exp(-dt * 3));
    if (Math.abs(this.boom - 1) > 0.004) rig.boom = this.boom;
    this.kick += (kick - this.kick) * (1 - Math.exp(-dt * 2.5));
    if (this.kick > 0.03) { camera.fov = fov + this.kick; camera.updateProjectionMatrix(); }
    else if (this.kick > 0) { this.kick = 0; camera.fov = fov; camera.updateProjectionMatrix(); }
    return this.riding ? { eye: 1.5 } : null;
  }

  /** The model where the simulation says, and the rider's root on its saddle. */
  private pose(dt: number): void {
    const r = this.rig!, s = this.riding!.sim, c = this.player.character.root;
    r.root.position.set(s.x, s.y + s.jolt, s.z); r.root.rotation.set(-s.pitch, s.yaw, s.roll);
    r.steer.quaternion.setFromAxisAngle(AXIS, -s.steer);
    r.front.rotation.x = r.rear.rotation.x = s.spin; r.crank.rotation.x = s.crank;
    for (const p of r.pedals) p.rotation.x = -s.crank;
    const up = this.off ? 1 - this.off : this.seat, want = FOLDED * ease(Math.min(1, up * 1.4));
    r.stand.rotation.x = dt ? r.stand.rotation.x + (want - r.stand.rotation.x) * (1 - Math.exp(-dt * 22)) : 0;
    r.root.updateMatrixWorld(true);
    V.set(0, 0, SPEC.saddle[2]).applyMatrix4(r.root.matrixWorld); Q.copy(r.root.quaternion);
    if (this.off) {
      // off to the side: over the frame first, then down
      const t = ease(this.off), a = QS.setFromAxisAngle(UP, s.yaw);
      c.position.lerpVectors(this.from, this.to, t); c.position.y += Math.sin(t * Math.PI) * 0.06;
      c.quaternion.copy(this.fromQ).slerp(a, t);
    } else if (this.seat < 1) {
      const t = ease(this.seat);
      c.position.lerpVectors(this.from, V, t); c.position.y += Math.sin(t * Math.PI) * 0.09;
      c.quaternion.copy(this.fromQ).slerp(Q, t);
    } else { c.position.copy(V); c.quaternion.copy(Q); }
  }

  /** Hands on the grips and feet on the pedals, or one on the ground. After the first-person view has hung the body from the eyes. `free` hands are busy with something else (an umbrella). */
  hold(free: { L?: boolean; R?: boolean } = {}): void {
    const b = this.riding, r = this.rig;
    if (!b || !r) return;
    const c = this.player.character, s = b.sim, w = this.off ? 1 - ease(Math.min(1, this.off * 2.2)) : ease(THREE.MathUtils.clamp((this.seat - 0.35) / 0.65, 0, 1));
    if (w <= 0) return;
    if (this.lean > 0.002) c.bow(this.lean * w);
    const [gx, gy, gz] = SPEC.grip, m = r.steer.matrixWorld;
    r.steer.getWorldQuaternion(QS);
    for (const side of ['L', 'R'] as const) {
      if (free[side]) continue;
      const k = side === 'L' ? 1 : -1;
      V.set(k * gx, gy - SPEC.steer[1], gz - SPEC.steer[2]).applyMatrix4(m);
      c.reach(side, V, { stick: U.set(-k * 0.42, 0.12, 0.9).normalize().applyQuaternion(QS), knuckles: T.set(k * 0.3, -0.8, 0.5).normalize().applyQuaternion(QS), weight: w, bend: B.set(k * 0.9, -1, -0.5).applyQuaternion(r.root.quaternion), idle: true });
      c.fingers(side, 0.95, w);
    }
    const root = r.root.matrixWorld, rq = r.root.quaternion;
    for (const side of ['L', 'R'] as const) {
      const k = side === 'L' ? 1 : -1, a = s.crank + (side === 'L' ? 0 : Math.PI), y = -SPEC.crank * Math.cos(a), z = -SPEC.crank * Math.sin(a);
      // the foot rocks a little with the turn: toes down at the back, heel down at the front
      const dip = -0.16 + 0.2 * Math.sin(a) * (0.4 + 0.6 * s.effort), cd = Math.cos(dip), sd = Math.sin(dip);
      T.set(k * 0.08, sd, cd).normalize().applyQuaternion(rq); U.set(0, cd, -sd).applyQuaternion(rq);
      V.set(k * (SPEC.pedal + 0.004), SPEC.bracket + y + 0.012, z).applyMatrix4(root).addScaledVector(U, 0.094).addScaledVector(T, -0.115);
      if (side === 'L' && s.foot > 0.01) {
        // the left foot comes down beside the bicycle, flat on the ground
        const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), out = 0.31, on = -0.06, f = ease(s.foot);
        W.set(s.x + fz * out + fx * on, 0, s.z - fx * out + fz * on);
        W.y = Math.min(this.world.groundAt(W.x, W.z, s.y + 0.3), s.y + 0.16) + 0.092;
        V.lerp(W, f); V.y += Math.sin(f * Math.PI) * 0.05;
        T.lerp(B.set(fx + fz * 0.22, 0, fz - fx * 0.22), f).normalize(); U.lerp(UP, f).normalize();
      }
      c.reachFoot(side, V, T, U, w, B.set(k * 0.12, 0.35, 1).applyQuaternion(rq));
    }
  }

  /** After the lantern: at night the lamp lights the way, if no lantern burns. */
  light(): void {
    const b = this.riding, r = this.rig;
    if (!b || !r || !this.lamp || this.off || !handDark()) return;
    V.set(0, 0.95, 3.1).applyMatrix4(r.root.matrixWorld);
    handLamp(V, 13, GLOW.setRGB(1, 0.86, 0.6).multiplyScalar(1.5));
  }

  /** Not through the parked cars, nor through the other bicycles. */
  private fend(s: BikeSim): void {
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    let mx = 0, mz = 0;
    for (const at of [SPEC.front, SPEC.rear]) {
      V.set(s.x + fx * at, s.y, s.z + fz * at);
      this.vehicles.fend(V, 0.3);
      if (!s.loose) this.aside(V, 0.16);
      mx += V.x - (s.x + fx * at); mz += V.z - (s.z + fz * at);
    }
    const d = Math.hypot(mx, mz);
    if (d < 1e-5) return;
    s.x += mx; s.z += mz;
    const into = (s.vx * mx + s.vz * mz) / d;
    if (into < 0) { s.vx -= mx / d * into; s.vz -= mz / d * into; if (into < -2) s.bump = -into; }
  }

  /** Out of the bicycles that stand. */
  private aside(p: THREE.Vector3, r: number): void {
    for (const b of this.list) {
      if (!b.parked || b === this.riding || Math.abs(b.sim.x - p.x) + Math.abs(b.sim.z - p.z) > 3 || p.y > b.sim.y + 0.95 || p.y < b.sim.y - 1.5) continue;
      this.gap(b, p.x, p.z, OUT);
      const s = b.sim, fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), ox = 0.13 + r - Math.abs(OUT.x), oz = 0.82 + r - Math.abs(OUT.y);
      if (ox <= 0 || oz <= 0) continue;
      if (ox < oz) { const d = ox * (Math.sign(OUT.x) || 1); p.x += fz * d; p.z -= fx * d; } else { const d = oz * (Math.sign(OUT.y) || 1); p.x += fx * d; p.z += fz * d; }
    }
  }
  private shove(): void { const p = this.player; if (p.state === 'ground' || p.state === 'air') this.aside(p.pos, 0.2); }

  /** A little sand from the rear wheel, drops in the shallows. */
  private dust(s: BikeSim, dt: number): void {
    const wet = s.wade > 0.05, rate = !s.grounded || s.speed < 1.5 ? 0 : wet ? s.speed * 3.4 : Math.max(0, s.speed - 4.5) * 1.1 + s.braking * 9;
    this.owed = Math.min(3, this.owed + rate * dt);
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), rnd = Math.random, soft = this.ground(V.set(s.x, s.y, s.z)) === 'sand';
    while (this.owed >= 1) {
      this.owed--;
      const x = s.x + fx * (SPEC.rear - 0.15), z = s.z + fz * (SPEC.rear - 0.15);
      if (wet) this.vehicles.puffs.emit(x, s.y + s.wade * 0.4 + 0.05, z, s.vx * 0.25 + (rnd() - 0.5) * 1.6, 1 + rnd() * 1.4, s.vz * 0.25 + (rnd() - 0.5) * 1.6, 0.14, 0.7, 0.5, 0.9, 0.96, 1, 0.5, 1.4, 9);
      else if (soft) this.vehicles.puffs.emit(x, s.y + 0.06, z, s.vx * 0.15 + (rnd() - 0.5) * 0.6, 0.3 + rnd() * 0.5, s.vz * 0.15 + (rnd() - 0.5) * 0.6, 0.16, 0.7, 0.8 + rnd() * 0.3, 0.76, 0.67, 0.52, 0.17, 1.6);
    }
  }
}
const OUT = new THREE.Vector2();
