import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import { seat, type PlayCtx, type Toy } from './kit';

export interface BoatSpot { x: number; z: number; yaw: number; tint: number }
interface Boat {
  mesh: THREE.Group; oars: THREE.Group[];
  x: number; z: number; y: number; yaw: number; speed: number; turn: number; pitch: number; roll: number;
  home: BoatSpot; stroke: number; away: number; dipped: boolean;
}

/** Keel to waterline, and the least water the boat floats in. */
const DRAUGHT = 0.17, MIN_DEPTH = 0.42;
const SEAT_Y = 0.39, SEAT_Z = -0.15;
/** Where the fists close round an oar, along its shaft from the rowlock. */
const GRIP = -0.58;
const E = new THREE.Euler(), AT = new THREE.Vector3(), SHAFT = new THREE.Vector3(), OUT = new THREE.Vector3(), BEND = new THREE.Vector3();

/**
 * Rowing boats moored in the shallows. Wade (or swim) up to one and E climbs aboard: W rows forward, S backs water,
 * A and D turn, Shift pulls harder; E steps out again wherever the boat is. The boat rides the swell and stays where
 * it was left.
 */
export class Boats implements Toy {
  private boats: Boat[] = [];
  private on: Boat | null = null;
  private said = false;

  constructor(private ctx: PlayCtx, spots: BoatSpot[]) {
    for (const s of spots) {
      const mesh = ctx.models.spawn('rowboat', s.tint);
      const oars = [1, -1].map((side) => {
        const o = ctx.models.spawn('oar');
        o.position.set(side * 0.66, 0.6, 0.2);
        mesh.add(o);
        return o;
      });
      ctx.group.add(mesh);
      const b: Boat = { mesh, oars, x: s.x, z: s.z, y: 0, yaw: s.yaw, speed: 0, turn: 0, pitch: 0, roll: 0, home: s, stroke: 0, away: 0, dipped: false };
      this.boats.push(b);
      this.float(b, 0, 1);
      this.oars(b, 0);
    }
  }

  get busy(): boolean { return !!this.on; }
  /** the boat being rowed */
  get ridden(): THREE.Object3D | null { return this.on?.mesh ?? null; }
  /** For tests: the boats and the one being rowed. */
  get list(): readonly Boat[] { return this.boats; }

  private near(player: Player): Boat | null {
    const p = player.pos;
    for (const b of this.boats) if (Math.hypot(b.x - p.x, b.z - p.z) < 2.3 && Math.abs(p.y - b.y) < 2.2) return b;
    return null;
  }

  offer(player: Player): Offer | null {
    const b = this.on ? null : this.near(player);
    return b && { text: '上船划船', act: () => this.board(b) };
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    const pl = this.ctx.player;
    if (this.on) {
      hint('W 向前划 · S 倒划 · A D 转向 · Shift 用力划 · 按 E 下船');
      offer('下船', () => this.leave());
    } else if (pl.state === 'swim') {
      const b = this.near(pl);
      if (b) offer('爬上小船', () => this.board(b));
    }
  }

  private board(b: Boat): void {
    const pl = this.ctx.player;
    if (pl.state === 'swim') { pl.state = 'ground'; pl.dive = 0; }
    pl.startPose('chair', { x: b.x, z: b.z, y: b.y + SEAT_Y, yaw: b.yaw, lock: true });
    if (pl.state !== 'pose') return;
    this.on = b;
    this.ctx.audio.playAt('step_wood', b.x, b.y, b.z, 0.8, 4, 30);
    if (!this.said) { this.said = true; this.ctx.notify('船在哪里都能下：靠岸、靠栈桥，或者直接跳进海里'); }
  }

  private leave(): void {
    const b = this.on, pl = this.ctx.player, w = this.ctx.world;
    if (!b) return;
    this.on = null;
    b.speed *= 0.3;
    // onto a jetty or raft beside the boat, else onto the shallowest ground within a stride, else over the side to swim
    let best: [number, number, number] | null = null, score = Infinity;
    for (let a = 0; a < 12; a++) for (const d of [1.3, 1.9]) {
      const x = b.x + Math.sin(b.yaw + a * Math.PI / 6) * d, z = b.z + Math.cos(b.yaw + a * Math.PI / 6) * d;
      const g = w.groundAt(x, z, b.y + 1.9), depth = w.waterAt(x, z, 0) - g;
      if (g - b.y > 1.9 || w.blocked(x, z, 0.3, g)) continue;
      const sc = (depth > 0 ? depth : -0.2) + d * 0.05;
      if (depth < 1.0 && sc < score) { score = sc; best = [x, z, g]; }
    }
    if (best) pl.endPose(best[0], best[1], best[2]);
    else {
      const x = b.x + Math.cos(b.yaw) * 1.25, z = b.z - Math.sin(b.yaw) * 1.25;
      pl.endPose(x, z, b.y - 0.9);
      this.ctx.audio.playAt('splash_mid', x, b.y, z, 0.8, 5, 50);
    }
  }

  update(dt: number, time: number, input: Input | null): void {
    const pl = this.ctx.player, w = this.ctx.world;
    if (this.on && (pl.state !== 'pose' || !pl.poseLock)) this.on = null;
    for (const b of this.boats) {
      const ridden = b === this.on;
      let row = 0, steer = 0, hard = false;
      if (ridden && input?.hit('Space')) { this.leave(); continue; }       // the jump key gets out as well (the big button on a phone)
      if (ridden && input) {
        row = Math.max(-1, Math.min(1, input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY));
        steer = Math.max(-1, Math.min(1, input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX));
        hard = input.down('ShiftLeft') || input.down('ShiftRight');
      }
      const moving = Math.abs(b.speed) > 0.02 || Math.abs(b.turn) > 0.01 || row !== 0 || steer !== 0;
      if (moving) {
        const top = row >= 0 ? (hard ? 5.6 : 3.9) : 1.8;
        b.speed += (row * top - b.speed) * (1 - Math.exp(-dt * (row !== 0 ? 0.9 : 0.45)));
        // turning: one oar backs while the other pulls, so the boat also turns on the spot
        b.turn += (-steer * (0.55 + 0.35 * Math.min(1, Math.abs(b.speed) / 2)) * (b.speed < -0.2 ? -1 : 1) - b.turn) * (1 - Math.exp(-dt * 2.4));
        b.yaw += b.turn * dt;
        const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
        const nx = b.x + fx * b.speed * dt, nz = b.z + fz * b.speed * dt;
        if (this.floats(nx, nz, b.yaw, time)) { b.x = nx; b.z = nz; }
        else {
          // aground: slide along the shore if one of the two ways is free, otherwise stop
          if (this.floats(nx, b.z, b.yaw, time)) b.x = nx; else if (this.floats(b.x, nz, b.yaw, time)) b.z = nz;
          if (Math.abs(b.speed) > 1.2) this.ctx.audio.playAt('step_sand', b.x, b.y, b.z, 0.7, 4, 30);
          b.speed *= Math.exp(-dt * 6);
        }
        const r = Math.hypot(b.x, b.z);
        if (r > 760) { b.x *= 760 / r; b.z *= 760 / r; b.speed *= 0.5; }
        // posts, moored boats and rocks standing in the water
        const p = this.tmp.set(b.x, 0, b.z);
        w.resolveColliders(p, 0.8);
        this.ctx.offShip?.(p, 0.9);
        if (p.x !== b.x || p.z !== b.z) { b.x = p.x; b.z = p.z; b.speed *= Math.exp(-dt * 3); }
      }
      // the stroke: quick while pulling, coasting to a stop with the blades out of the water
      const effort = Math.max(Math.abs(row), Math.abs(steer) * 0.7);
      if (effort > 0.05) b.stroke += dt * (hard ? 4.6 : 3.4) * (row < -0.05 ? -1 : 1);
      this.oars(b, effort);
      if (ridden && effort > 0.05) {
        const dip = Math.sin(b.stroke) > 0.2;
        if (dip && !b.dipped) { this.ctx.audio.playAt('splash_small', b.x, b.y, b.z, 0.28 + 0.12 * Math.random(), 4, 30); if (Math.random() < 0.4) this.ctx.synth.creak(b.x, b.y + 0.5, b.z, 0.9 + Math.random() * 0.3, 0.5); }
        b.dipped = dip;
      }
      this.float(b, time, 1 - Math.exp(-dt * 5));
      if (ridden) {
        // the rower sits on the middle thwart and moves with the hull
        const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
        // chair pose: feet at the origin, hips behind and above it (see Player.sitOn)
        const h = pl.character.height, lz = SEAT_Z + 0.2 * h;
        seat(pl, b.x + fx * lz, b.y + SEAT_Y - 0.285 * h - b.pitch * lz, b.z + fz * lz, b.yaw, b.pitch, b.roll);
        this.row(b);
      } else {
        // left far from its mooring with nobody near: it drifts home
        const far = Math.hypot(b.x - b.home.x, b.z - b.home.z) > 12 && Math.hypot(b.x - pl.pos.x, b.z - pl.pos.z) > 220;
        b.away = far ? b.away + dt : 0;
        if (b.away > 30) { b.x = b.home.x; b.z = b.home.z; b.yaw = b.home.yaw; b.speed = 0; b.away = 0; }
      }
    }
  }
  private tmp = new THREE.Vector3();

  /** Both fists round the handles of the oars, wherever the stroke has them. */
  private row(b: Boat): void {
    b.mesh.updateWorldMatrix(true, true);
    b.oars.forEach((o, i) => {
      const side = i === 0 ? 1 : -1;
      o.localToWorld(AT.set(GRIP, 0.01, 0));
      SHAFT.set(-1, 0, 0).transformDirection(o.matrixWorld);
      this.ctx.player.character.reach(i === 0 ? 'L' : 'R', AT, { stick: SHAFT, knuckles: OUT.set(0, -0.35, 1).transformDirection(b.mesh.matrixWorld), bend: BEND.set(side * 0.8, -0.7, -0.5).transformDirection(b.mesh.matrixWorld) });
    });
  }

  /** Enough water under the middle, bow and stern. */
  private floats(x: number, z: number, yaw: number, time: number): boolean {
    const w = this.ctx.world, fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (const d of [0, 1.45, -1.45]) {
      const px = x + fx * d, pz = z + fz * d, wl = w.waterAt(px, pz, time);
      if (wl < -1e8 || wl - w.terrainAt(px, pz) < MIN_DEPTH) return false;
    }
    return true;
  }

  /** Sit the hull on the water: its height from the middle, its trim from the swell at bow, stern and both sides. */
  private float(b: Boat, time: number, k: number): void {
    const w = this.ctx.world, fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    const at = (dx: number, dz: number) => { const h = w.waterAt(b.x + dx, b.z + dz, time); return h < -1e8 ? 0 : h; };
    const mid = at(0, 0), bow = at(fx * 1.4, fz * 1.4), stern = at(-fx * 1.4, -fz * 1.4), port = at(fz * 0.6, -fx * 0.6), star = at(-fz * 0.6, fx * 0.6);
    b.y += ((mid + bow + stern) / 3 - DRAUGHT - b.y) * k;
    b.pitch += (Math.atan2(stern - bow, 2.8) - b.speed * 0.012 - b.pitch) * k;
    b.roll += (Math.atan2(port - star, 1.2) * 0.8 + b.turn * 0.12 - b.roll) * k;
    b.mesh.position.set(b.x, b.y, b.z);
    b.mesh.quaternion.setFromEuler(E.set(b.pitch, b.yaw, b.roll, 'YXZ'));
  }

  /** The oars: shipped along the gunwale when nobody rows; otherwise sweeping back and forth, blades dipping on the pull. */
  private oars(b: Boat, effort: number): void {
    const s = Math.sin(b.stroke), c = Math.cos(b.stroke), on = b === this.on;
    b.oars.forEach((o, i) => {
      const side = i === 0 ? 1 : -1;
      if (!on) { o.rotation.set(0, side > 0 ? -0.2 - 1.2 : Math.PI + 0.2 + 1.2, 0.12 * side, 'YXZ'); return; }
      const sweep = 0.55 * c * Math.min(1, 0.25 + effort), dip = (s > 0 ? -0.2 * s : 0.1) * Math.min(1, 0.3 + effort) - 0.1;
      // the blade's +X points outboard: starboard as built, port turned half round
      o.rotation.set(0, (side > 0 ? 0 : Math.PI) + side * sweep, dip * (side > 0 ? 1 : 1), 'YXZ');
    });
  }
}
