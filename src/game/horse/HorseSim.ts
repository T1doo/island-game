import * as THREE from 'three';
import type { World } from '../../world/World';
import { Sim } from '../vehicles/sim';

/** What the rider asks of the horse. */
export interface Aids {
  /** 0 nothing … 1 the leg: half a stick is a walk, a whole one a trot */
  go: number;
  /** canter, and after a while gallop */
  fast: boolean;
  /** pull up; from a stand, a step back */
  back: boolean;
  /** right 1 … left -1 */
  turn: number;
  /** the way the rider looks (heading), which the horse follows while nothing else is asked; null: straight on */
  heading: number | null;
  jump: boolean;
}

/** The gaits, m/s. */
export const PACE = { walk: 1.55, trot: 3.7, canter: 6.6, gallop: 10.2, back: -0.8 };
/** Middle of the horse to its front and hind hooves, metres. */
const FRONT = 0.42, HIND = -0.86, G = 9.81;
/** A horse is lighter on its feet here than it should be, but falls like one: this much gravity. */
const FALL = 1.25;
/** It does not go down more than this at one step, nor into water deeper than this. */
const STEP_DOWN = 1.0, WADE = 0.92;
const exp = (dt: number, k: number) => 1 - Math.exp(-dt * k);
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * How a horse gets about under a rider. It has a will of its own: it gathers speed and comes back from it in its own time,
 * turns on the spot when it stands and in wide bends at a gallop, slows down uphill, and stops by itself before a cliff,
 * a wall or deep water. Heading 0 looks along +Z; +X is its left.
 */
export class HorseSim extends Sim<Aids> {
  /** turning, radians a second, left positive */
  w = 0;
  /** off the ground, and how far through the jump it is (0..1) */
  air = false; leap = 0;
  /** it has just taken off or landed (how hard, m/s) */
  tookOff = false; landed = 0;
  /** it will not go on: why */
  refuses: '' | 'steep' | 'drop' | 'water' = '';
  /** how deep it stands in water, metres */
  wade = 0;
  /** how hard it speeds up (+) or pulls up (-), m/s² */
  push = 0;
  /** seconds at a canter: then it lets itself go */
  private warm = 0;
  private prev = { x: 0, z: 0, yaw: 0 };
  private wait = 0; private airTime = 0; private airFor = 1;
  /** how much of its speed the mood and the ground leave it: an own horse at home in the paddock is slower */
  top = 1;

  constructor(world: World) { super(world); }

  override place(x: number, z: number, yaw: number): void {
    super.place(x, z, yaw);
    this.y = this.world.groundAt(x, z, this.world.heightAt(x, z) + 0.4);
    this.prev = { x, z, yaw }; this.w = 0; this.air = false; this.warm = 0; this.refuses = '';
    const a = this.at(FRONT), b = this.at(HIND); this.y = this.under(a, b); this.pitch = Math.atan2(a - b, FRONT - HIND);
  }

  /** The ground under a point of the middle line. */
  private at(ahead: number, from = this.y): number { return this.world.groundAt(this.x + Math.sin(this.yaw) * ahead, this.z + Math.cos(this.yaw) * ahead, from + 0.1); }
  private under(front: number, hind: number): number { return hind + (front - hind) * (-HIND / (FRONT - HIND)); }

  /** on a way of its own in the ranch, which is known to be free: nothing is in its way */
  ghost = false;
  /** seconds it has been asked to go and has not got anywhere */
  stuckFor = 0;
  /** seconds left of scrambling over something low */
  private over = 0;

  /** The side it was going round something on, until it is past it. */
  private past = 0;
  /** A horse does not run into a tree: what stands in its way it goes round by itself, on the side that is nearer to free. Left positive. */
  private around(v: number): number {
    const w = this.world, far = 1.2 + v * 0.62, from = this.y + (this.air ? 0 : 0.42);                  // (what is low enough to be jumped is for the rider to decide)
    const free = (turn: number) => { const s = Math.sin(this.yaw + turn), c = Math.cos(this.yaw + turn); for (let d = 1.0; d <= far; d += 0.55) if (w.blocked(this.x + s * d, this.z + c * d, 0.52, from)) return d; return Infinity; };
    const ahead = free(0); if (ahead === Infinity) { this.past = 0; return 0; }
    for (const a of [0.14, 0.28, 0.42, 0.6]) for (const s of this.past ? [this.past, -this.past] : [1, -1]) if (free(a * s) > ahead + 1.4) { this.past = s; return s * clamp(0.35 + a * 1.3 + (1 - ahead / far) * 0.7, 0, 1.2); }
    return 0;
  }

  /** Metres to the far side of something lying loose ahead that it is to clear (a pole in its cups), told by the course; 0: nothing. */
  beyond = 0;
  /** Metres to the far side of something low and solid right ahead, 0 when there is nothing. */
  private hurdle(): number {
    const w = this.world, s = Math.sin(this.yaw), c = Math.cos(this.yaw); let far = 0;
    for (let d = 0.6; d < 4; d += 0.2) { const x = this.x + s * d, z = this.z + c * d, y = Math.max(w.terrainAt(x, z), this.y - 0.4); if (w.blocked(x, z, 0.1, y) && !w.blocked(x, z, 0.3, y + 1)) far = d; else if (far) break; }
    return far;
  }

  step(dt: number, c: Aids | null, time: number): void {
    const w = this.world, v = this.forward;
    this.bump = 0; this.stuck = ''; this.tookOff = false; this.landed = 0; this.wait = Math.max(0, this.wait - dt);
    // ---- how fast it is asked to go
    let want = 0;
    if (c) {
      if (c.back) want = v > 0.25 ? 0 : PACE.back;
      else if (c.go > 0.05) want = c.fast && c.go > 0.4 ? (this.warm > 2.2 ? PACE.gallop : PACE.canter) : c.go < 0.55 ? PACE.walk : PACE.trot;
    }
    this.warm = want >= PACE.canter ? Math.min(3, this.warm + (v > 5.4 ? dt : 0)) : 0;
    const ahead = this.at(1.5), here = this.y, slope = (ahead - here) / 1.5;
    want *= this.top * (want > 0 ? clamp(1 - Math.max(0, slope - 0.08) * 1.15 - Math.max(0, -slope - 0.2) * 0.7, 0.32, 1) : 1);
    if (this.wade > 0.25 && want > 0) want = Math.min(want, 5.2 - this.wade * 3.6);
    // a tight bend is taken slower
    const bend = Math.abs(this.w) * Math.max(0, v); if (bend > 6 && want > PACE.trot) want *= clamp(1 - (bend - 6) * 0.035, 0.7, 1);
    // ---- what stops it
    this.refuses = '';
    if (!this.air && want > 0) {
      const look = clamp(0.55 + v * 0.16, 0.6, 1.6), far = this.at(FRONT + look, Math.max(here, ahead)), near = this.at(FRONT), front = w.terrainAt(this.x + Math.sin(this.yaw) * (FRONT + look), this.z + Math.cos(this.yaw) * (FRONT + look));
      if (far - near > look * 1.05 + 0.12 || front > here + 2.2) this.refuses = 'steep';
      else if (near - far > Math.max(STEP_DOWN, look * 1.15)) this.refuses = 'drop';
      else {
        const px = this.x + Math.sin(this.yaw) * (FRONT + look), pz = this.z + Math.cos(this.yaw) * (FRONT + look), water = w.waterAt(px, pz, 0), deep = water - Math.max(far, w.terrainAt(px, pz));
        if (water > -1e6 && deep > WADE && deep > this.wade) this.refuses = 'water';
      }
      if (this.refuses) want = 0;
    }
    // ---- speed
    let nv = v;
    if (!this.air) {
      const rate = want > v ? (v < PACE.walk ? 3.2 : v < PACE.canter ? 3.4 : 2.0) : this.refuses ? 14 : c?.back ? 6.2 : c && c.go > 0.05 ? 2.6 : 2.4;
      nv += clamp(want - v, -rate * dt, rate * dt);
      if (this.refuses && nv > 0) nv *= Math.exp(-dt * 5);
      this.push += ((nv - v) / Math.max(dt, 1e-3) - this.push) * exp(dt, 6);
    } else this.push *= Math.exp(-dt * 3);
    // ---- turning: on the spot as fast as it steps round, at speed as tight as it can lean
    const agile = 2.3 / (1 + Math.max(0, Math.abs(nv) - 1.2) * 0.13);
    let turn = 0;
    if (c) {
      if (Math.abs(c.turn) > 0.02) turn = -c.turn * agile * (nv < -0.1 ? -0.7 : 1);
      else if (c.heading !== null && (c.go > 0.05 || nv > 0.8)) turn = clamp(wrap(c.heading - this.yaw) * 3.2, -agile, agile) * (nv > 0.3 || c.go > 0.05 ? 1 : 0);
    }
    if (nv > 1.2 && !this.ghost && !this.air && c && c.go > 0.05) turn = clamp(turn + this.around(nv) * agile, -agile * 1.2, agile * 1.2);
    this.w += (turn * (this.air ? 0.25 : 1) - this.w) * exp(dt, Math.abs(turn) > Math.abs(this.w) ? 5.5 : 8);
    if (Math.abs(this.w) < 0.004) this.w = 0;
    this.yaw += this.w * dt;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    this.vx = fx * nv; this.vz = fz * nv; this.forward = nv;
    // ---- over it
    if (c?.jump && !this.air && this.wait <= 0 && this.wade < 0.5) {
      const edge = Math.max(this.beyond, this.hurdle()), up = edge > 0 ? clamp(w.terrainAt(this.x + fx * edge, this.z + fz * edge) - this.y, 0, 0.5) : 0, h = 0.5 + 0.62 * smooth(nv, 1.0, 4.0) + up;
      this.vy = Math.sqrt(2 * G * FALL * h); this.air = true; this.tookOff = true; this.airTime = 0; this.airFor = 2 * this.vy / (G * FALL);
      // it takes off as hard as it must to come down behind what lies before it
      const need = edge > 0 ? (edge + 1.3) / this.airFor : 0;
      if (need > nv && need < 6.6 && nv > 0.8) { this.forward = need; this.vx = fx * need; this.vz = fz * need; }
      else if (nv > 0.8 && nv < 4.6) { this.forward = Math.min(nv + 1.2, 4.8); this.vx = fx * this.forward; this.vz = fz * this.forward; }
    }
    // it has come down on top of a jump, or stands with its chest against one: up and over, if that is all there is
    if (!this.air && !this.ghost && want > 0.5 && this.stuckFor > 0.45 && c && !c.jump) {
      const free = [0.9, 1.6, 2.2].every((d) => !w.blocked(this.x + fx * d, this.z + fz * d, 0.42, this.y + 0.95));
      this.stuckFor = 0; if (free) { this.vy = 3.9; this.air = true; this.tookOff = true; this.airTime = 0; this.airFor = 0.64; this.forward = 3.2; this.vx = fx * 3.2; this.vz = fz * 3.2; this.over = 0.6; }
    }
    this.over = this.air ? Math.max(0, this.over - dt) : 0;
    // ---- there
    const px = this.x, pz = this.z, was = this.forward;
    const n = Math.max(1, Math.ceil(Math.abs(was) * dt / 0.12));
    for (let i = 0; i < n; i++) {
      this.x += this.vx * dt / n; this.z += this.vz * dt / n;
      if (!this.ghost) this.collide(0.62, 0.40, this.y + (this.over > 0 ? 0.5 : 0), this.prev);
      this.prev.x = this.x; this.prev.z = this.z; this.prev.yaw = this.yaw;
    }
    this.bound();
    this.forward = this.vx * fx + this.vz * fz;
    this.x = Number.isFinite(this.x) ? this.x : px; this.z = Number.isFinite(this.z) ? this.z : pz;
    // walls take the speed out of it, not only what the bump gives back
    const got = Math.hypot(this.x - px, this.z - pz) / Math.max(dt, 1e-4); if (Math.abs(was) > 0.6 && got < Math.abs(was) * 0.6) this.forward = Math.sign(was) * Math.max(got, Math.abs(was) - 30 * dt);

    this.stuckFor = want > 0.5 && got < 0.25 ? this.stuckFor + dt : 0;
    // ---- the ground under its four feet
    const a = this.at(FRONT), b = this.at(HIND), g = this.under(a, b);
    if (this.air) {
      this.airTime += dt; this.vy -= G * FALL * dt; this.y += this.vy * dt; this.leap = clamp(this.airTime / this.airFor, 0, 1);
      if (this.y <= g && this.vy < 0) { this.landed = -this.vy; this.y = g; this.air = false; this.vy = 0; this.wait = 0.28; }
    } else {
      const dy = g - this.y;
      if (dy < -0.45) { this.air = true; this.airTime = 0; this.airFor = 0.6; this.vy = 0; this.wait = 0.2; }        // the edge of a deck
      else { const k = exp(dt, 9 + Math.abs(this.forward) * 1.6); this.y += dy * k; this.vy = 0; if (Math.abs(this.y - g) > 0.3) this.y = g + Math.sign(this.y - g) * 0.3; }
      this.leap = 0;
    }
    const lie = this.air ? clamp(0.30 * this.vy / 4.5, -0.34, 0.3) : clamp(Math.atan2(a - b, FRONT - HIND), -0.6, 0.6);
    this.pitch += (lie - this.pitch) * exp(dt, this.air ? 7 : 10);
    const lx = Math.cos(this.yaw) * 0.3, lz = -Math.sin(this.yaw) * 0.3, side = this.air ? 0 : Math.atan2(w.groundAt(this.x + lx, this.z + lz, this.y + 0.1) - w.groundAt(this.x - lx, this.z - lz, this.y + 0.1), 0.6);
    this.roll += (clamp(side * 0.6, -0.2, 0.2) - this.roll) * exp(dt, 6);
    const water = w.waterAt(this.x, this.z, time), top = water - this.y; this.wade = water > -1e6 ? clamp(top, 0, 2) : 0;
  }
}
