import * as THREE from 'three';
import type { Input } from '../core/Input';
import type { World } from '../world/World';
import { Character, type Anim } from './Character';

const GRAVITY = 22;
const JUMP_V = 7.4;
const WALK = 4.6, SPRINT = 8.0, SWIM = 2.7, SWIM_FAST = 4.3;

export type MoveState = 'ground' | 'air' | 'swim';

export class Player {
  readonly character = new Character();
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  yaw = Math.PI;
  state: MoveState = 'ground';
  anim: Anim = 'idle';
  dive = 0;                // metres below the surface while swimming
  speed = 0;
  private airTime = 0;
  private floatOffset = 1.15;
  private normal = new THREE.Vector3();
  private move = new THREE.Vector3();
  /** set by Game for scripted screenshots / tests */
  autoMove: { x: number; z: number; sprint?: boolean } | null = null;

  constructor(private world: World) {}

  teleport(x: number, z: number, y?: number): void {
    this.pos.set(x, y ?? Math.max(this.world.heightAt(x, z), 0), z);
    this.vel.set(0, 0, 0);
    this.state = 'ground';
  }

  update(dt: number, input: Input, camYaw: number, time: number): void {
    const w = this.world, p = this.pos;
    // ---- desired direction (camera relative)
    let ix = input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']);
    let iz = input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']);
    let sprint = input.down('ShiftLeft') || input.down('ShiftRight');
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    this.move.set(fx * iz + -fz * ix, 0, fz * iz + fx * ix);
    if (this.autoMove) { this.move.set(this.autoMove.x, 0, this.autoMove.z); sprint = !!this.autoMove.sprint; }
    const moving = this.move.lengthSq() > 0.001;
    if (moving) this.move.normalize();

    const water = w.waterAt(p.x, p.z, time);
    let ground = w.groundAt(p.x, p.z, p.y);
    const depth = water - ground;

    // ---- state transitions
    if (this.state !== 'swim' && depth > 1.25 && p.y < water - 0.95) { this.state = 'swim'; this.vel.y *= 0.3; this.dive = Math.max(0, water - 1.15 - p.y); }
    else if (this.state === 'swim' && depth < 1.0) { this.state = 'ground'; this.dive = 0; }

    // ---- horizontal velocity
    let maxSpeed: number;
    if (this.state === 'swim') maxSpeed = sprint ? SWIM_FAST : SWIM;
    else {
      maxSpeed = sprint ? SPRINT : WALK;
      const wade = THREE.MathUtils.clamp((water - p.y) / 1.2, 0, 1);
      maxSpeed *= 1 - 0.5 * wade;
    }
    w.normalAt(p.x, p.z, this.normal);
    const onTerrain = this.state === 'ground' && ground - w.heightAt(p.x, p.z) < 0.05;
    const steep = onTerrain && this.normal.y < 0.62;
    if (onTerrain && moving) {
      // slow down when heading uphill
      const uphill = -(this.move.x * this.normal.x + this.move.z * this.normal.z);
      if (uphill > 0) maxSpeed *= 1 - THREE.MathUtils.clamp((uphill - 0.25) * 1.1, 0, 0.65);
    }
    const accel = this.state === 'ground' ? 30 : this.state === 'swim' ? 7 : 9;
    const tx = this.move.x * (moving ? maxSpeed : 0), tz = this.move.z * (moving ? maxSpeed : 0);
    const k = 1 - Math.exp(-dt * accel / Math.max(maxSpeed, 1) * 1.6);
    this.vel.x += (tx - this.vel.x) * k;
    this.vel.z += (tz - this.vel.z) * k;
    if (steep) {      // too steep to stand on: slide downhill
      this.vel.x += this.normal.x * 16 * dt; this.vel.z += this.normal.z * 16 * dt;
      const up = -(this.vel.x * this.normal.x + this.vel.z * this.normal.z);
      if (up > 0) { this.vel.x += this.normal.x * up; this.vel.z += this.normal.z * up; }
    }

    // ---- integrate horizontally, collide, stay in the world
    p.x += this.vel.x * dt; p.z += this.vel.z * dt;
    w.resolveColliders(p, 0.32);
    const r = Math.hypot(p.x, p.z);
    if (r > 770) { p.x *= 770 / r; p.z *= 770 / r; }

    // ---- vertical
    ground = w.groundAt(p.x, p.z, p.y);
    const water2 = w.waterAt(p.x, p.z, time);
    if (this.state === 'swim') {
      const diving = input.down('KeyC') || input.down('ControlLeft');
      const maxDive = Math.max(0, water2 - 1.2 - (ground + 0.25));
      this.dive = THREE.MathUtils.clamp(this.dive + (diving ? 2.6 : -2.2) * dt, 0, Math.min(6, maxDive));
      const targetOffset = moving ? 0.78 : 1.15;
      this.floatOffset += (targetOffset - this.floatOffset) * (1 - Math.exp(-dt * 4));
      const targetY = water2 - this.floatOffset - this.dive;
      p.y += (targetY - p.y) * (1 - Math.exp(-dt * 7));
      this.vel.y = 0;
      if (p.y < ground) p.y = ground;
      this.airTime = 0;
    } else if (this.state === 'ground') {
      if (input.hit('Space') && !steep) { this.vel.y = JUMP_V; this.state = 'air'; this.airTime = 0; }
      else if (p.y - ground > 0.5) { this.state = 'air'; this.airTime = 0; }
      else { p.y += (ground - p.y) * (1 - Math.exp(-dt * 28)); this.vel.y = 0; }
    }
    if (this.state === 'air') {
      this.vel.y -= GRAVITY * dt;
      p.y += this.vel.y * dt;
      this.airTime += dt;
      if (p.y <= ground && this.vel.y <= 0) { p.y = ground; this.vel.y = 0; this.state = 'ground'; }
    }

    // ---- facing + animation
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    if (moving && this.speed > 0.2) {
      const want = Math.atan2(this.vel.x, this.vel.z);
      let d = want - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * (1 - Math.exp(-dt * (this.state === 'swim' ? 5 : 12)));
    }
    if (this.state === 'swim') this.anim = this.speed > 0.5 ? 'swim' : 'tread';
    else if (this.state === 'air' && this.airTime > 0.1) this.anim = this.vel.y > 0 ? 'jump' : 'fall';
    else this.anim = this.speed > 0.35 ? (this.speed > 5.6 ? 'run' : 'walk') : 'idle';

    const c = this.character;
    c.root.position.copy(p);
    c.root.rotation.y = this.yaw;
    c.update(dt, this.anim, this.speed, this.vel.y, time);
  }
}
