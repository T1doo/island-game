import type * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from '../play/kit';
import { Bumpers } from './Bumpers';
import { Carousel } from './Carousel';
import { Coaster } from './Coaster';
import type { ParkCtx } from './kit';
import { ParkSound } from './ParkSound';
import { Wheel } from './Wheel';

/** 鲸歌游乐园: everything in it that turns, drives and flies. What stands still is in world/park. */
export class Fair implements Toy {
  readonly coaster: Coaster; readonly wheel: Wheel; readonly carousel: Carousel; readonly bumpers: Bumpers;
  private rides: Toy[]; private sound: ParkSound;

  constructor(private ctx: PlayCtx) {
    this.sound = new ParkSound(ctx.audio);
    const c: ParkCtx = Object.assign(Object.create(ctx) as PlayCtx, { sound: this.sound });
    this.rides = [this.coaster = new Coaster(c), this.wheel = new Wheel(c), this.carousel = new Carousel(c), this.bumpers = new Bumpers(c)];
  }
  get busy(): boolean { return this.rides.some((r) => r.busy); }
  /** For the buttons on the phone and the eyes in first person. */
  get ride(): string { return this.coaster.busy ? (this.coaster.moving ? 'coaster' : 'coasterStand') : this.wheel.busy ? 'ferris' : this.carousel.busy ? 'carousel' : this.bumpers.busy ? 'bumper' : ''; }
  /** What the pets ride in. */
  get carriage(): { kind: 'coaster' | 'gondola' | 'carousel'; object: THREE.Object3D } | null {
    return this.coaster.busy ? { kind: 'coaster', object: this.coaster.car } : this.wheel.busy ? { kind: 'gondola', object: this.wheel.cabin } : this.carousel.busy ? { kind: 'carousel', object: this.carousel.beside } : null;
  }
  offer(player: Player, time: number): Offer | null { for (const r of this.rides) { const o = r.offer?.(player, time); if (o) return o; } return null; }
  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void { for (const r of this.rides) r.overlay?.(offer, hint); }
  /** Before the player moves: the carousel's platform takes along whoever stands on it. */
  before(dt: number, rig: { carry(x: number, y: number, z: number, turn: number): void }): void { const m = this.carousel.before(dt); if (m) rig.carry(m.x, m.y, m.z, m.turn); }
  update(dt: number, time: number, input: Input | null): void {
    const e = this.ctx.camera.position; this.sound.listen(e.x, e.y, e.z, this.ctx.camYaw());
    for (const r of this.rides) r.update(dt, time, input);
  }
}
