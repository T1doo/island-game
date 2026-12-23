import * as THREE from 'three';
import type { World } from '../../world/World';
import type { Canopy } from './canopy';
import { SPECS } from './specs.gen';

/** What the driver asks for this frame. */
export interface Controls {
  /** forward 1 … back -1 */
  throttle: number;
  /** right 1 … left -1 */
  steer: number;
  /** helicopter: climb 1 … descend -1 */
  up: number;
  boost: boolean;
  /** car: handbrake */
  brake: boolean;
}

const G = 9.81;
const exp = (dt: number, k: number) => 1 - Math.exp(-dt * k);
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
const EDGE = 775;
const P0 = new THREE.Vector3(), P1 = new THREE.Vector3();

/** Shared by the vehicles and the horses (`C`: what theirs is told): where it is and which way it points. Heading 0 looks along +Z; +X is its left. */
export abstract class Sim<C = Controls> {
  x = 0; y = 0; z = 0; yaw = 0;
  /** nose up, radians */
  pitch = 0;
  /** left side up, radians */
  roll = 0;
  vx = 0; vy = 0; vz = 0;
  /** signed speed along the heading, m/s */
  forward = 0;
  /** hardest knock this step, m/s (0 when nothing was hit) */
  bump = 0;
  /** set when the vehicle cannot go on: the reason, for a notice */
  stuck = '';
  constructor(protected world: World) {}
  get speed(): number { return Math.hypot(this.vx, this.vz); }
  abstract step(dt: number, c: C | null, time: number): void;
  place(x: number, z: number, yaw: number): void { this.x = x; this.z = z; this.yaw = yaw; this.vx = this.vy = this.vz = 0; this.forward = 0; }

  /** Keep two circles along the body (at `ahead` and `-ahead` metres from the middle) out of trunks, rocks and walls. */
  protected collide(ahead: number, r: number, feetY: number, prev: { x: number; z: number; yaw: number }): void {
    const w = this.world;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), pfx = Math.sin(prev.yaw), pfz = Math.cos(prev.yaw);
    P0.set(this.x + fx * ahead, 0, this.z + fz * ahead); P1.set(this.x - fx * ahead, 0, this.z - fz * ahead);
    const a0x = P0.x, a0z = P0.z, a1x = P1.x, a1z = P1.z;
    w.resolveColliders(P0, r); w.resolveSolids(P0, r, feetY, prev.x + pfx * ahead, prev.z + pfz * ahead);
    w.resolveColliders(P1, r); w.resolveSolids(P1, r, feetY, prev.x - pfx * ahead, prev.z - pfz * ahead);
    const dx = (P0.x - a0x + P1.x - a1x) / 2, dz = (P0.z - a0z + P1.z - a1z) / 2, d = Math.hypot(dx, dz);
    if (d < 1e-5 && Math.abs(P0.x - a0x) + Math.abs(P1.x - a1x) + Math.abs(P0.z - a0z) + Math.abs(P1.z - a1z) < 1e-5) return;
    this.x = (P0.x + P1.x) / 2; this.z = (P0.z + P1.z) / 2;
    if (Math.hypot(P0.x - P1.x, P0.z - P1.z) > ahead) {
      const want = Math.atan2(P0.x - P1.x, P0.z - P1.z), turn = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
      this.yaw += clamp(turn, -0.06, 0.06);
    }
    if (d > 1e-5) {
      const nx = dx / d, nz = dz / d, into = this.vx * nx + this.vz * nz;
      if (into < 0) { this.vx -= nx * into * 1.15; this.vz -= nz * into * 1.15; this.bump = Math.max(this.bump, -into); }
    }
  }

  protected bound(): void {
    const r = Math.hypot(this.x, this.z);
    if (r > EDGE) { this.x *= EDGE / r; this.z *= EDGE / r; const nx = this.x / EDGE, nz = this.z / EDGE, out = this.vx * nx + this.vz * nz; if (out > 0) { this.vx -= nx * out; this.vz -= nz * out; } }
  }
}

// ------------------------------------------------------------------------------------------------ car
const WHEELS = SPECS.car.wheels, WB = WHEELS[0][2] - WHEELS[2][2], TRACK = WHEELS[0][0] * 2;

/**
 * The off-road car: an arcade model on the island's height field. The four wheels read the ground (terrain, low rocks,
 * boards, stairs) and the body lies on them; engine force fights the slope, so it climbs about 35 degrees and no cliff;
 * sideways grip drops with the handbrake, which makes it drift. It wades through shallows and stops where the water is deep.
 */
export class CarSim extends Sim {
  /** steering angle of the front wheels, radians, positive = right */
  steer = 0;
  /** how far each wheel is pushed up into its arch, metres (negative: hanging) */
  readonly travel = [0, 0, 0, 0];
  grounded = true;
  /** wheel rotation, radians */
  spin = 0;
  /** 0 idle … 1 flat out, for the engine sound */
  revs = 0;
  /** sideways slip, m/s: dust and tyre noise */
  slip = 0;
  /** metres of water over the ground under the car */
  wade = 0;
  private gPitch = 0; private gRoll = 0;
  private prev = { x: 0, z: 0, yaw: 0 };
  private h = [0, 0, 0, 0];
  private lastGround = 0;
  private squat = 0; private lean = 0;

  override place(x: number, z: number, yaw: number): void {
    super.place(x, z, yaw);
    this.y = this.world.groundAt(x, z, this.world.heightAt(x, z) + 0.3);
    this.prev = { x, z, yaw };
    this.read(); this.y = this.lastGround = this.ground(); this.pitch = this.gPitch; this.roll = this.gRoll;
  }

  private read(): void {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), lx = fz, lz = -fx;
    for (let i = 0; i < 4; i++) {
      const wx = WHEELS[i][0], wz = WHEELS[i][2];
      this.h[i] = this.world.groundAt(this.x + lx * wx + fx * wz, this.z + lz * wx + fz * wz, this.y + 0.25);
    }
    const h = this.h;
    this.gPitch = Math.atan2((h[0] + h[1]) / 2 - (h[2] + h[3]) / 2, WB);
    this.gRoll = Math.atan2((h[0] + h[2]) / 2 - (h[1] + h[3]) / 2, TRACK);
  }
  private ground(): number { const h = this.h; return (h[0] + h[1] + h[2] + h[3]) / 4; }

  step(dt: number, c: Controls | null, time: number): void {
    const w = this.world;
    const thr = c?.throttle ?? 0, hand = c ? c.brake : true;
    this.bump = 0; this.stuck = '';
    let fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    let vf = this.vx * fx + this.vz * fz, vl = this.vx * fz - this.vz * fx;
    this.steer += ((c?.steer ?? 0) * 0.6 / (1 + Math.abs(vf) * 0.1) - this.steer) * exp(dt, 7);
    let acc = 0;
    if (this.grounded) {
      const top = c?.boost ? 31 : 19;
      if (thr > 0) acc = vf < -0.5 ? 17 : 8.5 * thr * Math.max(0, 1 - vf / top);
      else if (thr < 0) acc = vf > 0.5 ? -17 : 5.5 * thr * Math.max(0, 1 + vf / 7);
      const slope = -12.5 * Math.sin(this.gPitch);
      acc += slope - vf * 0.05 * (1 + this.wade * 10);
      const hold = (hand ? 15 : thr === 0 ? 1.4 : 0.3) + this.wade * 4;       // brakes, engine braking, rolling
      const dv = (acc + (Math.abs(vf) > 0.05 ? -Math.sign(vf) * hold : 0)) * dt;
      // standing still on a slope the brakes can hold: stay put instead of creeping
      if (Math.abs(vf) < 0.25 && thr === 0 && Math.abs(slope) < hold + 2) vf = 0;
      else if (Math.abs(vf) > 0.05 && Math.sign(vf + dv) !== Math.sign(vf) && Math.abs(acc) < hold) vf = 0;
      else vf += dv;
      vl *= Math.exp(-dt * (hand ? 1.8 : 7.5 / (1 + Math.abs(vf) * 0.03)));
      if (Math.abs(this.gRoll) > 0.5) vl -= 12 * Math.sin(this.gRoll) * dt;     // too steep across: slides down sideways
      this.yaw -= (vf * Math.tan(this.steer) / WB) * dt;
      fx = Math.sin(this.yaw); fz = Math.cos(this.yaw);
    }
    this.vx = fx * vf + fz * vl; this.vz = fz * vf - fx * vl;
    this.forward = vf; this.slip = Math.abs(vl);
    this.revs += ((Math.min(1, Math.abs(vf) / 30) * 0.75 + Math.abs(thr) * 0.25) - this.revs) * exp(dt, 5);

    const px = this.x, pz = this.z;
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.collide(1.15, 0.95, this.y, this.prev);
    this.bound();
    // water: wade the shallows, stop at the deep
    const water = w.waterAt(this.x, this.z, 0), depth = water - w.terrainAt(this.x, this.z);
    if (depth > 1.05 && this.y < water) {
      const was = w.waterAt(px, pz, 0) - w.terrainAt(px, pz);
      if (depth > was) { this.x = px; this.z = pz; this.vx *= -0.2; this.vz *= -0.2; this.stuck = '水太深了，越野车过不去'; }
    }
    this.read();
    const ground = this.ground();
    this.wade = clamp((w.waterAt(this.x, this.z, time) - ground) / 1.1, 0, 1);

    // vertical: ride the ground, leave it over a crest
    this.vy -= G * 2.2 * dt;
    this.y += this.vy * dt;
    if (this.y <= ground + 0.02) {
      if (!this.grounded && this.vy < -5) this.bump = Math.max(this.bump, -this.vy * 0.5);
      const rise = clamp((ground - this.lastGround) / Math.max(dt, 1e-3), -40, 9);
      this.y = ground; this.vy = this.grounded ? rise : 0; this.grounded = true;
    } else this.grounded = this.y - ground < 0.12;
    this.lastGround = ground;

    // body: lies on the wheels, squats under power, leans out of bends
    this.squat += (clamp(acc * 0.006, -0.05, 0.05) - this.squat) * exp(dt, 6);
    this.lean += (clamp(-vf * vf * Math.tan(this.steer) / WB * 0.0045, -0.09, 0.09) - this.lean) * exp(dt, 5);
    const k = exp(dt, this.grounded ? 11 : 1.2);
    this.pitch += (clamp(this.gPitch, -0.8, 0.8) + this.squat - this.pitch) * k;
    this.roll += (clamp(this.gRoll, -0.7, 0.7) + this.lean - this.roll) * k;
    const cp = Math.cos(this.pitch);
    for (let i = 0; i < 4; i++) {
      const at = this.y + Math.sin(this.pitch) * WHEELS[i][2] * cp + Math.sin(this.roll) * WHEELS[i][0];
      this.travel[i] += (clamp(this.grounded ? this.h[i] - at : -0.14, -0.14, 0.13) - this.travel[i]) * exp(dt, 16);
    }
    this.spin += (hand && Math.abs(vf) > 1 ? 0 : vf / SPECS.car.wheelRadius) * dt;
    this.prev.x = this.x; this.prev.z = this.z; this.prev.yaw = this.yaw;
  }
}

// ------------------------------------------------------------------------------------------------ boat
/**
 * The speedboat: floats on the waves at bow, stern and both sides, lifts its bow as it gets on the plane, leans into
 * turns, slides a little sideways, and runs aground where the water is less than half a metre deep.
 */
export class BoatSim extends Sim {
  /** engine setting -1 … 1, following the throttle with a little lag */
  power = 0;
  /** outboards turned by this angle, radians, positive = steering right */
  helm = 0;
  yawRate = 0;
  revs = 0;
  aground = false;
  private prev = { x: 0, z: 0, yaw: 0 };

  override place(x: number, z: number, yaw: number): void {
    super.place(x, z, yaw);
    this.y = Math.max(0, this.world.waterAt(x, z, 0));
    this.prev = { x, z, yaw };
  }

  /** Pushes a point out of a big ship's side and says whether it had to (set by the manager). */
  offShip: ((p: THREE.Vector3, r: number) => boolean) | null = null;

  /** Slide along a ship instead of going through it: bow, middle and stern are kept off its side. */
  private alongside(fx: number, fz: number): void {
    if (!this.offShip) return;
    for (const s of [2.5, 0, -2.5]) {
      P0.set(this.x + fx * s, this.y, this.z + fz * s);
      const ox = P0.x, oz = P0.z;
      let n = 0;
      while (n < 12 && this.offShip(P0, 1.15)) n++;
      if (!n) continue;
      const dx = P0.x - ox, dz = P0.z - oz, d = Math.hypot(dx, dz) || 1, into = (this.vx * dx + this.vz * dz) / d;
      this.x += dx; this.z += dz;
      if (into < 0) { this.vx -= (dx / d) * into * 1.25; this.vz -= (dz / d) * into * 1.25; this.bump = Math.max(this.bump, -into * 0.7); }
      // the end that touches is turned away
      this.yawRate += clamp((fz * dx - fx * dz) * Math.sign(s), -0.2, 0.2);
    }
  }

  private depth(x: number, z: number): number {
    const water = this.world.waterAt(x, z, 0);
    return water === -Infinity ? -1 : water - this.world.terrainAt(x, z);
  }

  step(dt: number, c: Controls | null, time: number): void {
    const w = this.world;
    this.bump = 0; this.stuck = '';
    const thr = c?.throttle ?? 0;
    this.power += (thr - this.power) * exp(dt, 2.6);
    this.helm += ((c?.steer ?? 0) * 0.5 - this.helm) * exp(dt, 5);
    let fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    let vf = this.vx * fx + this.vz * fz, vl = this.vx * fz - this.vz * fx;
    const top = c?.boost ? 28 : 17;
    let acc = this.power > 0 ? 7.5 * this.power * Math.max(0, 1 - vf / top) : 4.5 * this.power * Math.max(0, 1 + vf / 6);
    acc -= vf * (0.04 + 0.3 * (1 - Math.min(1, Math.abs(this.power)))) + Math.sign(vf) * vf * vf * 0.003;      // the hull drags most when the engines are off
    vf += acc * dt;
    vl *= Math.exp(-dt * 1.7);
    const bite = clamp(Math.abs(vf) / 3.5 + Math.abs(this.power) * 0.3, 0, 1) * (vf < -0.3 ? -1 : 1);
    this.yawRate += (-(this.helm / 0.5) * (0.5 + 0.7 * clamp(Math.abs(vf) / 9, 0, 1)) * bite - this.yawRate) * exp(dt, 3);
    this.yaw += this.yawRate * dt;
    fx = Math.sin(this.yaw); fz = Math.cos(this.yaw);
    this.vx = fx * vf + fz * vl; this.vz = fz * vf - fx * vl;
    const px = this.x, pz = this.z, pyaw = this.yaw - this.yawRate * dt;
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.collide(1.7, 1.05, this.y - 0.2, this.prev);
    this.alongside(fx, fz);
    this.bound();
    // the shore, and the pier's deck overhead
    let deck = false;
    let blocked = Math.min(this.depth(this.x + fx * 2.9, this.z + fz * 2.9), this.depth(this.x, this.z), this.depth(this.x - fx * 2.9, this.z - fz * 2.9)) < 0.55;
    for (const p of w.platforms) {
      if (p.y < this.y + 0.3 || p.y > this.y + 2.3) continue;
      for (const s of [2.4, 0, -2.4]) { const qx = this.x + fx * s, qz = this.z + fz * s; if (qx > p.minX - 0.9 && qx < p.maxX + 0.9 && qz > p.minZ - 0.9 && qz < p.maxZ + 0.9) { blocked = true; deck = true; } }
    }
    this.aground = false;
    if (blocked) {
      const hit = Math.hypot(this.vx, this.vz);
      // back to where it floated; if that spot is bad too (pushed there), let it move so it can work free
      const back = Math.min(this.depth(px + Math.sin(pyaw) * 2.9, pz + Math.cos(pyaw) * 2.9), this.depth(px, pz), this.depth(px - Math.sin(pyaw) * 2.9, pz - Math.cos(pyaw) * 2.9)) >= 0.5;
      if (back || hit < 0.5) { this.x = px; this.z = pz; this.yaw = pyaw; }
      this.vx *= -0.2; this.vz *= -0.2; this.yawRate *= 0.3;
      if (hit > 1.5) this.bump = Math.max(this.bump, hit * 0.6);
      this.aground = true;
      if (c && Math.abs(thr) > 0.2) this.stuck = deck ? '前面是栈桥，倒一下船再绕开' : '水太浅了，快艇过不去';
    }
    this.forward = this.vx * fx + this.vz * fz;
    this.revs += ((Math.min(1, Math.abs(this.forward) / 28) * 0.6 + Math.abs(this.power) * 0.4) - this.revs) * exp(dt, 4);

    // afloat
    const hb = w.waterAt(this.x + fx * 2.4, this.z + fz * 2.4, time), hs = w.waterAt(this.x - fx * 2.4, this.z - fz * 2.4, time);
    const hl = w.waterAt(this.x + fz * 0.9, this.z - fx * 0.9, time), hr = w.waterAt(this.x - fz * 0.9, this.z + fx * 0.9, time);
    const ok = (v: number) => (v === -Infinity ? this.y : v);
    const sp = Math.max(0, this.forward);
    const level = (ok(hb) + ok(hs) + ok(hl) + ok(hr)) / 4 + 0.1 * smooth(sp, 5, 16);
    this.vy += ((level - this.y) * 46 - this.vy * 7.5) * dt;
    this.y += this.vy * dt;
    const bowUp = 0.085 * smooth(sp, 1.5, 9) - 0.045 * smooth(sp, 10, 24) + clamp(acc * 0.006, -0.03, 0.04);
    this.pitch += (clamp(Math.atan2(ok(hb) - ok(hs), 4.8) * 0.85, -0.3, 0.3) + bowUp - this.pitch) * exp(dt, 4.5);
    this.roll += (clamp(Math.atan2(ok(hl) - ok(hr), 1.8) * 0.7, -0.3, 0.3) + clamp(-this.yawRate * sp * 0.02, -0.38, 0.38) - this.roll) * exp(dt, 4);
    this.prev.x = this.x; this.prev.z = this.z; this.prev.yaw = this.yaw;
  }
}

// ------------------------------------------------------------------------------------------------ helicopter
/**
 * The helicopter: the rotor spools up once someone sits in it, then it flies like a calm arcade machine. Forward and back
 * tilt it, left and right turn it, up and down are their own controls. It settles on any level ground, a deck or a roof.
 */
export class HeliSim extends Sim {
  /** 0 stopped … 1 flying speed */
  rotor = 0;
  /** rotor angle, radians */
  spin = 0;
  landed = true;
  yawRate = 0;
  /** metres above whatever is underneath (ground or water) */
  clearance = 0;
  /** tree tops: flying fast it rises over them by itself, and it does not sink into them from above */
  canopy: Canopy | null = null;
  /** true when the surface underneath is water */
  overWater = false;
  private prev = { x: 0, z: 0, yaw: 0 };
  private tiltP = 0; private tiltR = 0;

  override place(x: number, z: number, yaw: number): void {
    super.place(x, z, yaw);
    this.y = this.floor(this.world.heightAt(x, z) + 3);
    this.prev = { x, z, yaw };
    this.landed = true; this.rotor = 0;
  }

  /** Highest thing the skids would rest on. */
  private floor(from: number): number {
    const w = this.world, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), s = SPECS.heli.skid;
    let g = w.groundAt(this.x, this.z, from);
    for (const [a, b] of [[s, 1.4], [-s, 1.4], [s, -1.4], [-s, -1.4]]) g = Math.max(g, w.groundAt(this.x + fz * a + fx * b, this.z - fx * a + fz * b, from));
    return g;
  }

  step(dt: number, c: Controls | null, time: number): void {
    const w = this.world;
    this.bump = 0; this.stuck = '';
    this.rotor = clamp(this.rotor + (c ? dt / 3.2 : -dt / 8), 0, 1);
    this.spin += this.rotor * 34 * dt;
    const power = smooth(this.rotor, 0.7, 1);
    const up = c ? c.up : 0, thr = c?.throttle ?? 0;
    let fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);

    if (this.landed) {
      this.vx = this.vy = this.vz = 0; this.forward = 0; this.yawRate = 0;
      const g = this.floor(this.y + 0.5);
      this.y += (g - this.y) * exp(dt, 10);
      // lie on the ground it stands on
      const e = 1.4, s = SPECS.heli.skid;
      const gp = Math.atan2(w.groundAt(this.x + fx * e, this.z + fz * e, this.y + 0.5) - w.groundAt(this.x - fx * e, this.z - fz * e, this.y + 0.5), 2 * e);
      const gr = Math.atan2(w.groundAt(this.x + fz * s, this.z - fx * s, this.y + 0.5) - w.groundAt(this.x - fz * s, this.z + fx * s, this.y + 0.5), 2 * s);
      this.pitch += (clamp(gp, -0.3, 0.3) - this.pitch) * exp(dt, 6); this.roll += (clamp(gr, -0.3, 0.3) - this.roll) * exp(dt, 6);
      this.clearance = 0; this.overWater = false;
      if (c && up > 0 && power > 0.6) { this.landed = false; this.vy = 1.5; }
      this.prev.x = this.x; this.prev.z = this.z; this.prev.yaw = this.yaw;
      return;
    }

    let vf = this.vx * fx + this.vz * fz, vl = this.vx * fz - this.vz * fx;
    const want = thr >= 0 ? thr * (c?.boost ? 42 : 23) : thr * 11;
    const before = vf;
    vf += (want * power - vf) * exp(dt, thr === 0 ? 0.55 : 0.95);
    vl += (0 - vl) * exp(dt, 1.3);
    this.yawRate += (-(c?.steer ?? 0) * (1.35 - 0.45 * clamp(Math.abs(vf) / 40, 0, 1)) * power - this.yawRate) * exp(dt, 4);
    this.yaw += this.yawRate * dt;
    fx = Math.sin(this.yaw); fz = Math.cos(this.yaw);
    this.vx = fx * vf + fz * vl; this.vz = fz * vf - fx * vl;
    this.vy += (up * (c?.boost ? 11 : 7) * power - this.vy) * exp(dt, 2.6);
    if (power < 1) this.vy -= (1 - power) * 9 * dt;                // nobody flying it: it comes down
    let crowns = -Infinity;
    if (this.canopy) {
      crowns = this.canopy.at(this.x, this.z) + 1.5;
      const pace = Math.hypot(this.vx, this.vz);
      if (pace > 6 && power > 0.9) for (let t = 0; t <= 2.4; t += 0.2) {
        const over = Math.max(this.canopy.at(this.x + this.vx * t, this.z + this.vz * t) + 3.5, w.heightAt(this.x + this.vx * t, this.z + this.vz * t) + 2.5) - this.y;
        if (over > 0) this.vy = Math.max(this.vy, Math.min(24, over / Math.max(0.35, t)));
      }
    }
    const above = this.y;
    this.x += this.vx * dt; this.z += this.vz * dt; this.y += this.vy * dt;
    if (above >= crowns - 0.5 && this.y < crowns && power > 0.9) {
      this.y = Math.max(this.y, Math.min(above, crowns)); this.vy = Math.max(0, this.vy);
      if (up < 0) this.stuck = '下面是树林，找块空地再降落';
    }
    if (this.y < w.heightAt(this.x, this.z) + 15) this.collide(1.3, 1.25, this.y, this.prev);
    this.bound();
    if (this.y > 480) { this.y = 480; this.vy = Math.min(0, this.vy); }

    const g = this.floor(this.y + 0.5), water = w.waterAt(this.x, this.z, time);
    this.overWater = water > g + 0.25;
    const floor = this.overWater ? water + 0.55 : g;
    this.clearance = this.y - (this.overWater ? water : g);
    if (this.y <= floor) {
      const hard = -this.vy;
      this.y = floor; this.vy = Math.max(0, this.vy);
      if (this.overWater) { if (up < 0) this.stuck = '直升机不能降在水面上，找块平地'; }
      else {
        if (hard > 5) this.bump = hard * 0.6;
        const k = Math.exp(-dt * 5); this.vx *= k; this.vz *= k;                 // skids drag
        if (up <= 0 && Math.hypot(this.vx, this.vz) < 1.2) this.landed = true;
      }
    }
    this.forward = this.vx * fx + this.vz * fz;
    // attitude: nose down to go forward, bank into turns
    this.tiltP += (clamp(-this.forward * 0.0085 - (vf - before) / Math.max(dt, 1e-3) * 0.02, -0.42, 0.3) - this.tiltP) * exp(dt, 3);
    this.tiltR += (clamp(-this.yawRate * Math.max(4, this.forward) * 0.016 - vl * 0.02, -0.55, 0.55) - this.tiltR) * exp(dt, 3);
    this.pitch = this.tiltP; this.roll = this.tiltR;
    this.prev.x = this.x; this.prev.z = this.z; this.prev.yaw = this.yaw;
  }
}
