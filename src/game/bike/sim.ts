import { SPEC } from './spec.gen';
import { Sim, type Controls } from '../vehicles/sim';

const G = 9.81, WB = SPEC.front - SPEC.rear;
const exp = (dt: number, k: number) => 1 - Math.exp(-dt * k);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** How the bicycle leans when it stands: on its kick stand, and with the rider's left foot down. */
export const LEAN_STAND = -0.075, LEAN_FOOT = -0.13;
/** Cruising and sprinting on the level, metres a second. */
export const CRUISE = 6.2, SPRINT = 10.4;

/**
 * The bicycle: two wheels that read the ground, one after the other, so that a kerb or a stair comes through as two knocks. It leans into its
 * bends as far as the speed asks for, slows down uphill and runs by itself downhill; standing, the rider puts the left foot down.
 */
export class BikeSim extends Sim {
  /** the bars, radians, positive = right */
  steer = 0;
  /** turn of the wheels and of the cranks, radians */
  spin = 0; crank = 0;
  /** 0 to 1: how hard the rider treads */
  effort = 0;
  grounded = true;
  /** 1 with a foot on the ground, 0 when riding */
  foot = 1;
  /** metres of water over the ground */
  wade = 0;
  /** the brakes are on, 0 to 1 */
  braking = 0;
  /** seconds off the ground, and how hard the last landing was */
  air = 0; landed = 0;
  /** what the frame feels of the ground: a short knock that dies away, metres */
  jolt = 0;
  /** it is just being rolled out of its stand, whose posts and hoops do not hold it */
  loose = false;
  private joltV = 0;
  private front = 0; private rear = 0; private last = 0;
  private gPitch = 0;
  private prev = { x: 0, z: 0, yaw: 0 };

  override place(x: number, z: number, yaw: number, y?: number): void {
    super.place(x, z, yaw);
    this.y = y ?? this.world.groundAt(x, z, this.world.heightAt(x, z) + 0.3);
    this.prev = { x, z, yaw }; this.steer = 0; this.foot = 1; this.jolt = this.joltV = 0;
    this.read(); this.y = this.last = this.level(); this.pitch = this.gPitch; this.roll = LEAN_STAND; this.grounded = true;
  }

  private read(): void {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), w = this.world;
    this.front = w.groundAt(this.x + fx * SPEC.front, this.z + fz * SPEC.front, this.y + 0.32);
    this.rear = w.groundAt(this.x + fx * SPEC.rear, this.z + fz * SPEC.rear, this.y + 0.32);
    this.gPitch = Math.atan2(this.front - this.rear, WB);
  }
  /** the ground under the pedals, between the wheels */
  private level(): number { return this.rear + (this.front - this.rear) * (-SPEC.rear / WB); }

  step(dt: number, c: Controls | null, _time: number): void {
    const w = this.world, thr = c?.throttle ?? 0;
    this.bump = 0; this.stuck = ''; this.landed = 0;
    let fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), v = this.vx * fx + this.vz * fz;
    const a = Math.abs(v);
    // ---- the bars turn as far as the bend may be sharp at this speed
    const most = Math.min(0.78, Math.atan((WB * 6.4) / Math.max(1.2, v * v)));
    this.steer += ((c?.steer ?? 0) * most - this.steer) * exp(dt, a < 2 ? 5 : 6.5);
    this.effort += ((thr > 0 ? thr * (c?.boost ? 1 : 0.62) : 0) - this.effort) * exp(dt, 5);
    this.braking += ((thr < 0 && v > 0.3 ? -thr : 0) - this.braking) * exp(dt, 12);
    if (this.grounded) {
      const top = c?.boost ? SPRINT : CRUISE, up = Math.sin(this.gPitch);
      let acc = -G * 0.82 * up - Math.sign(v) * (0.16 + 0.011 * v * v) * (1 + this.wade * 7);
      if (thr > 0) acc += Math.max(0, (c?.boost ? 4.6 : 3.5) * (1 - v / top)) * thr + Math.max(0, up) * (c?.boost ? 6.2 : 5.4) * thr;      // (standing on the pedals uphill)
      else if (thr < 0) acc = v > 0.3 ? -8.5 * -thr - 0.5 : v > -1.1 ? -2.2 : 0;                                                       // brakes, then pushed back with the feet
      const held = thr === 0 && a < 0.35 && Math.abs(up) < 0.42;
      if (held) v *= Math.exp(-dt * 9); else if (thr === 0 && Math.sign(v + acc * dt) !== Math.sign(v) && Math.abs(up) < 0.05) v = 0; else v += acc * dt;
      if (!c) v *= Math.exp(-dt * 4);
      this.yaw -= ((v * Math.tan(this.steer)) / WB) * dt;
      if (thr > 0 && up > 0.3 && v < 0.35) this.stuck = '坡太陡了，骑不上去';
      if (c && c.up > 0 && this.air === 0) { this.vy = 3.6; this.grounded = false; this.y += 0.02; }           // a hop
      fx = Math.sin(this.yaw); fz = Math.cos(this.yaw);
    }
    this.vx = fx * v; this.vz = fz * v; this.forward = v;

    const px = this.x, pz = this.z, was = this.level();
    this.x += this.vx * dt; this.z += this.vz * dt;
    if (!this.loose) this.collide(0.52, 0.3, this.y, this.prev);
    this.bound();
    const deep = (x: number, z: number) => w.waterAt(x, z, 0) - w.groundAt(x, z, this.y + 0.3), d1 = deep(this.x, this.z);
    if (d1 > 0.42 && d1 > deep(px, pz)) { this.x = px; this.z = pz; this.vx *= -0.15; this.vz *= -0.15; this.stuck = '水深了，自行车过不去'; }
    this.read();
    // a bank as steep as a wall: up against it, not up it
    const gone = Math.hypot(this.x - px, this.z - pz);
    if (this.grounded && gone > 1e-4 && v * this.gPitch > 0 && Math.abs(this.gPitch) > 0.66 && (this.level() - was) / gone > 0.7) {
      this.bump = Math.max(this.bump, a); this.x = px; this.z = pz; this.vx = this.vz = 0; this.stuck = '坡太陡了，骑不上去'; this.read();
    }
    const ground = this.level();
    this.wade = clamp((w.waterAt(this.x, this.z, 0) - ground) / 0.42, 0, 1);

    // ---- up and down
    this.vy -= G * 1.6 * dt; this.y += this.vy * dt;
    if (this.y <= ground + 0.015) {
      const rise = (ground - this.last) / Math.max(dt, 1e-3);
      if (!this.grounded) { this.landed = -this.vy; this.joltV -= Math.min(1.1, -this.vy * 0.16); this.vy = 0; }
      else {
        // a step is a knock; a slope is not
        const knock = rise - clamp(rise, this.vy - 1.6, this.vy + 1.6);
        if (Math.abs(knock) > 0.3) this.joltV += clamp(knock * 0.05, -0.5, 0.5);
        this.vy = clamp(rise, -12, 4.5);
      }
      this.y = ground; this.grounded = true; this.air = 0;
    } else { this.grounded = this.y - ground < 0.06 && this.vy <= 0; this.air = this.grounded ? 0 : this.air + dt; }
    this.last = ground;
    this.joltV += (-this.jolt * 900 - this.joltV * 26) * dt; this.jolt = clamp(this.jolt + this.joltV * dt, -0.05, 0.05);

    // ---- balance: into the bend, and over to the foot when it stands
    const now = Math.abs(this.forward);
    this.foot += ((now < 0.75 ? 1 : 0) - this.foot) * exp(dt, now < 0.75 ? 6 : 9);
    const turn = Math.atan((this.forward * this.forward * Math.tan(this.steer)) / (WB * G)) * 0.92;
    const sway = (1 - smooth(now, 1, 4)) * smooth(now, 0.4, 1.2) * 0.035 * Math.sin(this.crank);      // slow: a little from side to side
    const want = c ? clamp(turn, -0.55, 0.55) + sway + LEAN_FOOT * this.foot : LEAN_STAND;
    this.roll += (want - this.roll) * exp(dt, 7);
    this.pitch += (clamp(this.grounded ? this.gPitch : clamp(this.vy * 0.05, -0.2, 0.16), -0.75, 0.75) - this.pitch) * exp(dt, this.grounded ? 16 : 3);
    this.spin += (this.forward / SPEC.wheel) * dt;
    if (thr > 0 && this.forward > 0.05) this.crank += (this.forward / SPEC.wheel / 2.35) * dt;
    else if (now > 0.75) {      // coasting: the cranks come level
      const level = Math.round((this.crank - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2;
      this.crank += (level - this.crank) * exp(dt, 5);
    } else { const low = Math.round((this.crank - 0.7) / (2 * Math.PI)) * 2 * Math.PI + 0.7; this.crank += (low - this.crank) * exp(dt, 4); }      // the right pedal up and ahead, ready to start
    this.prev.x = this.x; this.prev.z = this.z; this.prev.yaw = this.yaw;
  }
}
