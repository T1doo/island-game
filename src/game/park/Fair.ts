import type * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { CameraRig } from '../../player/CameraRig';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from '../play/kit';
import { CART, STALL, within } from '../../world/park/plan';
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
  /** set by the game: something was bought and is eaten now */
  onFood: (what: 'floss' | 'juice' | 'popcorn') => boolean = () => false;

  constructor(private ctx: PlayCtx) {
    this.sound = new ParkSound(ctx.audio);
    const c: ParkCtx = Object.assign(Object.create(ctx) as PlayCtx, { sound: this.sound });
    this.rides = [this.coaster = new Coaster(c), this.wheel = new Wheel(c), this.carousel = new Carousel(c), this.bumpers = new Bumpers(c)];
  }
  get busy(): boolean { return this.rides.some((r) => r.busy); }
  /** For the buttons on the phone and the eyes in first person. */
  get ride(): string { return this.coaster.busy ? (this.coaster.moving ? 'coaster' : 'coasterStand') : this.wheel.busy ? 'ferris' : this.carousel.busy ? 'carousel' : this.bumpers.busy ? 'bumper' : ''; }
  /** What the big button on the phone does, where the ride alone does not say it. */
  get button(): string { return this.bumpers.playing ? '按喇叭' : ''; }
  /** What the pets ride in. */
  get carriage(): { kind: 'coaster' | 'gondola' | 'carousel'; object: THREE.Object3D } | null {
    return this.coaster.busy ? { kind: 'coaster', object: this.coaster.car } : this.wheel.busy ? { kind: 'gondola', object: this.wheel.cabin } : this.carousel.busy ? { kind: 'carousel', object: this.carousel.beside } : null;
  }
  /** The name on the screen for whoever comes in through the gate or over the sand. */
  zoneName(p: THREE.Vector3): string | null { return this.busy || (p.x > -290 && p.x < -200 && p.z > 209 && p.z < 290) ? '鲸歌游乐园' : null; }
  offer(player: Player, time: number): Offer | null { for (const r of this.rides) { const o = r.offer?.(player, time); if (o) return o; } return this.food(player); }
  /** The stall has candy floss on its left and cold coconuts on its right; the cart has popcorn. */
  private food(player: Player): Offer | null {
    if (this.busy) return null;
    const p = player.pos, buy = (what: 'floss' | 'juice' | 'popcorn', yaw: number, line: string) => () => {
      player.yaw = yaw;
      if (!this.onFood(what)) return;
      this.ctx.audio.play('pop', { volume: 0.5 }); this.ctx.store.add(`park.${what}`); this.ctx.notify(line);
    };
    const [x, z] = within(STALL, p.x, p.z);
    if (Math.abs(p.y - STALL.y) < 1 && z > 1 && z < 2.6 && Math.abs(x) < 1.7) return x < 0.1
      ? { text: '来一支棉花糖', at: null, act: buy('floss', STALL.yaw + Math.PI, '一大团粉红色的云，刚从机器里卷出来') }
      : { text: '来一杯冰镇椰子汁', at: null, act: buy('juice', STALL.yaw + Math.PI, '冰镇过的，杯壁上全是水珠') };
    const d = Math.hypot(p.x - CART.x, p.z - CART.z);
    return d < 2 && Math.abs(p.y - CART.y) < 1 ? { text: '来一袋爆米花', at: null, act: buy('popcorn', Math.atan2(CART.x - p.x, CART.z - p.z), '噼噼啪啪，刚爆好的一锅') } : null;
  }
  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void { for (const r of this.rides) r.overlay?.(offer, hint); }
  /** Before the player moves: the carousel's platform takes along whoever stands on it. */
  before(dt: number, rig: CameraRig, first: boolean): void { this.coaster.rig = rig; const m = this.carousel.before(dt); if (m && !(first && this.carousel.busy)) rig.carry(m.x, m.y, m.z, m.turn); }
  update(dt: number, time: number, input: Input | null): void {
    const e = this.ctx.camera.position; this.sound.listen(e.x, e.y, e.z, this.ctx.camYaw());
    for (const r of this.rides) r.update(dt, time, input);
  }
}
