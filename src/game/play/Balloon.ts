import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Block } from '../../world/World';
import type { Offer } from '../Interact';
import { seat, type PlayCtx, type Toy } from './kit';

export interface BalloonSpot { x: number; z: number; yaw: number; tint: number }

/** The basket of scenery_play.py: floor 0.12 m up, 0.8 m to each side, rim at 1.15 m. */
const FLOOR = 0.12, HALF = 0.8, PAD = 0.25;
const CEILING = 285, RISE = 4.2, SINK = 1.3, VENT = 5, CRUISE = 7.5;
const E = new THREE.Euler();

/**
 * The hot-air balloon of the forest clearing. Step into the basket and it is yours: the jump key fires the burner
 * and the balloon climbs, let go and it sinks slowly, the vent key brings it down fast, and the stick leans it into
 * the wind so it drifts where you want. It can set down anywhere, on land or on the sea, and you can also jump out
 * in mid-air (bring the paraglider). Left alone away from its deck, it flies home by itself.
 */
export class Balloon implements Toy {
  private mesh: THREE.Group;
  private flame: THREE.Group;
  private x: number; private y: number; private z: number;
  private yaw: number;
  private vx = 0; private vy = 0; private vz = 0;
  private lean = new THREE.Vector2();
  private riding = false;
  private burn = 0;
  private roarAt = 0;
  private alone = 0;
  private landed = true;
  private block: Block;
  private home: { x: number; y: number; z: number; yaw: number };
  private said = false;
  private face = 0;

  constructor(private ctx: PlayCtx, spot: BalloonSpot) {
    const w = ctx.world, y = w.terrainAt(spot.x, spot.z) + PAD;
    this.home = { x: spot.x, y, z: spot.z, yaw: spot.yaw };
    this.x = spot.x; this.y = y; this.z = spot.z; this.yaw = spot.yaw;
    this.mesh = ctx.models.spawn('balloon', spot.tint);
    // the flame grows out of the burner, so it is scaled about the burner's mouth
    const flame = ctx.models.spawn('balloonFlame');
    flame.position.y = -2.62;
    this.flame = new THREE.Group();
    this.flame.position.y = 2.62; this.flame.add(flame);
    this.mesh.add(this.flame);
    ctx.group.add(this.mesh);
    // the basket is in the way while it stands on its deck
    this.block = w.addBlock({ minX: spot.x - HALF - 0.1, maxX: spot.x + HALF + 0.1, minZ: spot.z - HALF - 0.1, maxZ: spot.z + HALF + 0.1, y0: y - 1, y1: y + 1.2 });
    this.place(0);
  }

  get busy(): boolean { return this.riding; }
  /** the balloon, while the player stands in its basket */
  get basket(): THREE.Object3D { return this.mesh; }
  get ridden(): THREE.Object3D | null { return this.riding ? this.mesh : null; }
  /** where the balloon is, for the map and for tests */
  get position(): { x: number; y: number; z: number } { return { x: this.x, y: this.y, z: this.z }; }

  offer(player: Player): Offer | null {
    if (this.riding) return null;
    const p = player.pos;
    if (Math.hypot(this.x - p.x, this.z - p.z) > 2.3 || Math.abs(p.y - this.y) > 1.8 || !this.landed) return null;
    return { text: '登上热气球', act: () => this.board() };
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.riding) return;
    hint('空格 点火上升 · C 放气下降 · W A S D 顺风飘 · 按 E 离开吊篮');
    offer(this.landed ? '走出吊篮' : '从吊篮跳下去', () => this.leave());
  }

  private board(): void {
    const pl = this.ctx.player;
    pl.startPose('idle', { x: this.x, z: this.z, y: this.y + FLOOR, yaw: this.yaw, lock: true });
    if (pl.state !== 'pose') return;
    this.riding = true; this.alone = 0; this.face = pl.yaw;
    this.block.off = true;
    this.ctx.audio.playAt('step_wood', this.x, this.y, this.z, 0.8, 4, 30);
    if (!this.said) { this.said = true; this.ctx.notify('按住跳跃键点火，热气球就升起来了'); }
  }

  private leave(): void {
    const pl = this.ctx.player, w = this.ctx.world;
    if (!this.riding) return;
    this.riding = false; this.alone = 0;
    const a = this.face, fx = Math.sin(a), fz = Math.cos(a);
    if (this.landed) {
      // out over the rim onto the ground beside the basket (or into the water when it sits on the sea)
      let best: [number, number, number] | null = null;
      for (let k = 0; k < 8 && !best; k++) {
        const b = a + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * Math.PI / 4, x = this.x + Math.sin(b) * 1.75, z = this.z + Math.cos(b) * 1.75;
        const g = w.groundAt(x, z, this.y + 1.2);
        if (Math.abs(g - this.y) < 1.3 && !w.blocked(x, z, 0.3, g)) best = [x, z, g];
      }
      if (best) pl.endPose(best[0], best[1], best[2]); else pl.endPose(this.x + fx * 1.75, this.z + fz * 1.75);
    } else {
      pl.pos.set(this.x + fx * 1.2, this.y + 1.3, this.z + fz * 1.2);
      pl.launch(this.vx + fx * 3.2, 3.4, this.vz + fz * 3.2);
      this.ctx.audio.play('whoosh', { volume: 0.5, rate: 0.9 });
    }
  }

  /** The lowest the basket can be at a spot: the ground, a deck, or the sea. */
  private floorAt(x: number, z: number): number {
    const w = this.ctx.world;
    let g = w.terrainAt(x, z);
    if (Math.hypot(x - this.home.x, z - this.home.z) < 2.2) g = Math.max(g, this.home.y);
    const sea = w.waterAt(x, z, 0);
    return Math.max(g, sea > -1e8 ? sea - 0.1 : -1e9);
  }

  update(dt: number, time: number, input: Input | null): void {
    const pl = this.ctx.player;
    if (this.riding && (pl.state !== 'pose' || !pl.poseLock)) this.riding = false;
    let burn = false, vent = false, sx = 0, sz = 0;
    const atHome = Math.hypot(this.x - this.home.x, this.z - this.home.z) < 0.3 && Math.abs(this.y - this.home.y) < 0.05;
    if (this.riding) {
      if (input) {
        burn = input.down('Space'); vent = input.down('KeyC');
        const f = Math.max(-1, Math.min(1, input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY));
        const s = Math.max(-1, Math.min(1, input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX));
        // the camera looks along (-sin, -cos) of its yaw
        const cy = this.ctx.camYaw(), fx = -Math.sin(cy), fz = -Math.cos(cy);
        sx = fx * f + -fz * s; sz = fz * f + fx * s;
      }
    } else if (!atHome) {
      // nobody aboard: wait a while where it was left, then fly back to the deck
      const near = Math.hypot(pl.pos.x - this.x, pl.pos.z - this.z) < 30 && this.landed;
      this.alone = near ? Math.min(this.alone, 20) + dt * 0.25 : this.alone + dt;
      if (this.alone > 25) {
        const dx = this.home.x - this.x, dz = this.home.z - this.z, d = Math.hypot(dx, dz);
        const cruise = Math.max(this.floorAt(this.x, this.z), this.home.y) + 40;
        if (d > 1.5) { sx = dx / d * Math.min(1, d / 12); sz = dz / d * Math.min(1, d / 12); burn = this.y < cruise; vent = this.y > cruise + 8; }
        else { this.x += dx * Math.min(1, dt * 2); this.z += dz * Math.min(1, dt * 2); this.vx = this.vz = 0; vent = this.y > this.home.y + 6; }
      }
    }
    // up and down
    const wantV = burn && this.y < CEILING ? RISE : vent ? -VENT : this.landed && !burn ? 0 : -SINK;
    this.vy += (wantV - this.vy) * (1 - Math.exp(-dt * (burn ? 0.9 : 0.6)));
    // sideways: only once it is off the ground, and slowly, as a balloon answers
    const aloft = !this.landed;
    const k = 1 - Math.exp(-dt * 0.55);
    this.vx += ((aloft ? sx * CRUISE : 0) - this.vx) * (aloft ? k : 1 - Math.exp(-dt * 4));
    this.vz += ((aloft ? sz * CRUISE : 0) - this.vz) * (aloft ? k : 1 - Math.exp(-dt * 4));
    let nx = this.x + this.vx * dt, nz = this.z + this.vz * dt;
    const r = Math.hypot(nx, nz);
    if (r > 900) { nx *= 900 / r; nz *= 900 / r; }
    this.x = nx; this.z = nz;
    this.y += this.vy * dt;
    const floor = this.floorAt(this.x, this.z);
    if (this.y <= floor) {
      // touching down, or the hillside coming up under the basket
      if (!this.landed && this.vy < -1.5) this.ctx.audio.playAt('step_wood', this.x, this.y, this.z, 0.9, 5, 40);
      this.y = floor; this.vy = Math.max(0, this.vy);
      this.landed = !burn;
    } else this.landed = this.y - floor < 0.04 && !burn;
    if (this.y > CEILING) { this.y = CEILING; this.vy = Math.min(0, this.vy); }
    this.block.off = this.riding || !atHome;

    // the burner
    this.burn += ((burn ? 1 : 0) - this.burn) * (1 - Math.exp(-dt * (burn ? 14 : 7)));
    if (burn && time > this.roarAt) { this.roarAt = time + 0.95; this.ctx.synth.roar(this.x, this.y + 2.3, this.z, 1.15); }
    this.place(time);

    if (this.riding) {
      // the passenger stands in the basket and turns to look where the camera looks
      const want = this.ctx.camYaw() + Math.PI;
      let d = (want - this.face) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
      this.face += d * (1 - Math.exp(-dt * 5));
      seat(pl, this.x, this.y + FLOOR, this.z, this.face);
    }
  }

  private place(time: number): void {
    // leans a little the way it is pushed, and breathes
    this.lean.x += (this.vx * 0.012 - this.lean.x) * 0.05; this.lean.y += (this.vz * 0.012 - this.lean.y) * 0.05;
    const sway = this.landed ? 0.004 : 0.014;
    this.mesh.position.set(this.x, this.y, this.z);
    this.mesh.quaternion.setFromEuler(E.set(this.lean.y + Math.sin(time * 0.6) * sway, this.yaw, -this.lean.x + Math.cos(time * 0.47) * sway, 'XZY'));       // turned first, then tipped in the world's axes
    const f = this.burn;
    this.flame.visible = true;
    this.flame.scale.set(0.001 + f * (0.9 + 0.15 * Math.sin(time * 31)), 0.001 + f * (1 + 0.25 * Math.sin(time * 23)), 0.001 + f * (0.9 + 0.15 * Math.cos(time * 27)));
  }
}
