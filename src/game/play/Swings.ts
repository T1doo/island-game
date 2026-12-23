import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import { seat, type PlayCtx, type Toy } from './kit';

/** `limb`: a long swing from a limb of the giant banyan, this high above sea level (no frame of its own);
 * `short`: a seat of the ordinary size hangs there instead; `rattan`: the woven seat of 凤凰花谷. */
export interface SwingSpot { x: number; z: number; yaw: number; scale?: number; y?: number; limb?: number; short?: boolean; rattan?: boolean }
interface Swing { x: number; y: number; z: number; yaw: number; len: number; pivotY: number; arm: THREE.Group; half: number; most: number; angle: number; speed: number; phase: number; creaked: number }

const G = 9.8;
/** The swing on its frame and the long one under the banyan: length of the ropes and half the distance between them in the model's own units, and how far out it goes. */
const SHORT = { asset: 'swingSeat', len: 2.35, half: 0.3, most: 1.15 }, LONG = { asset: 'banyanSwing', len: 5.16, half: 0.32, most: 0.82 }, RATTAN = { asset: 'rattanSwing', len: 4.14, half: 0.36, most: 0.86 };
const AT = new THREE.Vector3(), UP = new THREE.Vector3(), OUT = new THREE.Vector3(), BEND = new THREE.Vector3();

/**
 * Swings: sit down with E and the swing starts to move; W (or pushing the stick forward) pumps it higher, S slows it,
 * the jump key lets go at the top of the arc. An empty seat rocks a little in the wind.
 */
export class Swings implements Toy {
  private swings: Swing[] = [];
  private on: Swing | null = null;
  private said = false;

  constructor(private ctx: PlayCtx, spots: SwingSpot[]) {
    for (const s of spots) {
      const kind = s.rattan ? RATTAN : s.limb === undefined || s.short ? SHORT : LONG, k = s.scale ?? 1, y = s.y ?? ctx.world.terrainAt(s.x, s.z), pivotY = s.limb ?? y + 2.9 * k;
      const arm = ctx.models.spawn(kind.asset);
      arm.position.set(s.x, pivotY, s.z); arm.scale.setScalar(k);
      ctx.group.add(arm);
      this.swings.push({ x: s.x, y, z: s.z, yaw: s.yaw, len: kind.len * k, pivotY, arm, half: kind.half, most: kind.most, angle: 0, speed: 0, phase: s.x * 0.7 + s.z, creaked: 0 });
    }
  }

  get busy(): boolean { return !!this.on; }
  /** The rattan swing of 凤凰花谷, while somebody swings on it. */
  get rattan(): { x: number; z: number; pivotY: number; angle: number; speed: number } | null { return this.on?.half === RATTAN.half ? this.on : null; }

  offer(player: Player): Offer | null {
    const p = player.pos;
    for (const s of this.swings) {
      if (Math.hypot(s.x - p.x, s.z - p.z) > 1.5 || Math.abs(p.y - s.y) > 1.2) continue;
      return {
        text: '荡秋千', act: () => {
          this.on = s; s.speed = 0.9; s.angle = -0.12;
          player.startPose('chair', { x: s.x, z: s.z, y: s.pivotY - s.len + 0.03, yaw: s.yaw, lock: true });
          if (!this.said) { this.said = true; this.ctx.notify('往前推是荡高，往后是减速'); }
        },
      };
    }
    return null;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    const s = this.on;
    if (!s) return;
    hint('W 荡高 · S 减速 · 空格 在高处松手跳出去 · 按 E 下来');
    offer('从秋千上下来', () => this.leave(false));
  }

  private leave(jump: boolean): void {
    const s = this.on, pl = this.ctx.player;
    if (!s) return;
    this.on = null;
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    if (jump) {
      // let go: carry on with the seat's own speed, plus a little spring from the legs
      const v = s.speed * s.len, c = Math.cos(s.angle), sn = Math.sin(s.angle);
      pl.launch(fx * v * c * 1.1, v * sn + 2.6, fz * v * c * 1.1);
    } else pl.endPose(s.x + fx * 0.9, s.z + fz * 0.9);
  }

  update(dt: number, time: number, input: Input | null): void {
    const pl = this.ctx.player;
    if (this.on && (pl.state !== 'pose' || !pl.poseLock)) this.on = null;        // taken away by something else (teleport, menu respawn)
    for (const s of this.swings) {
      const ridden = s === this.on;
      if (ridden) {
        const push = input ? Math.max(-1, Math.min(1, input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY)) : 0;
        let acc = -(G / s.len) * Math.sin(s.angle) - 0.12 * s.speed;
        // pumping: lean with the swing as it passes the bottom; braking drags the feet
        if (push > 0.1) acc += push * 1.5 * Math.sign(s.speed || 1) * Math.cos(s.angle) * (Math.abs(s.angle) < s.most ? 1 : 0);
        else if (push < -0.1) acc -= 1.6 * s.speed;
        else if (Math.abs(s.angle) < 0.35 && Math.abs(s.speed) < 0.75) acc += 0.5 * Math.sign(s.speed || 1);      // keeps a gentle swing going by itself
        s.speed += acc * dt; s.angle += s.speed * dt;
        if (Math.abs(s.angle) > s.most + 0.15) { s.angle = Math.sign(s.angle) * (s.most + 0.15); s.speed *= -0.2; }
        const fast = Math.abs(s.speed) > 0.8;
        if (fast && Math.abs(s.angle) < 0.06 && time - s.creaked > 0.5) { s.creaked = time; this.ctx.synth.creak(s.x, s.pivotY, s.z, 0.8 + Math.random() * 0.3, Math.min(1, Math.abs(s.speed) / 2)); }
        if (input?.hit('Space')) { this.place(s); this.leave(true); continue; }
      } else {
        // settle, then rock in the breeze
        s.speed += (-(G / s.len) * Math.sin(s.angle) - 0.5 * s.speed) * dt; s.angle += s.speed * dt;
        if (Math.abs(s.angle) < 0.08 && Math.abs(s.speed) < 0.1) s.angle += (0.05 * Math.sin(time * 1.3 + s.phase) - s.angle) * Math.min(1, dt * 2);
      }
      this.place(s);
    }
  }

  private place(s: Swing): void {
    s.arm.rotation.set(-s.angle, s.yaw, 0, 'YXZ');
    if (s !== this.on) return;
    // the chair pose has its feet at the origin, the hips a little behind and above: put the thighs on the board,
    // and turn the whole body about the bar with the ropes
    const pl = this.ctx.player, h = pl.character.height, ly = -s.len + 0.02 - 0.285 * h, lz = 0.2 * h;
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), sn = Math.sin(s.angle), cs = Math.cos(s.angle);
    const out = -ly * sn + lz * cs, up = ly * cs + lz * sn;
    seat(pl, s.x + fx * out, s.pivotY + up, s.z + fz * out, s.yaw, -s.angle);
    // both hands round the ropes, at the height of the chest
    s.arm.updateWorldMatrix(true, false);
    const k = s.arm.scale.x;
    for (const side of ['L', 'R'] as const) {
      const x = (side === 'L' ? 1 : -1) * s.half;
      s.arm.localToWorld(AT.set(x, (-s.len + 0.37 * h) / k, 0));
      UP.set(0, 1, 0).applyQuaternion(s.arm.quaternion);
      pl.character.reach(side, AT, { stick: UP, knuckles: OUT.set(side === 'L' ? 0.35 : -0.35, 0, 1).applyQuaternion(s.arm.quaternion), bend: BEND.set(side === 'L' ? 0.5 : -0.5, -1, -0.5).applyQuaternion(s.arm.quaternion) });
    }
  }
}
