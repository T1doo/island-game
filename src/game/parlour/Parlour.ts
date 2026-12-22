import * as THREE from 'three';
import type { AudioSystem } from '../../audio';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Villa } from '../../villa/Villa';
import type { Villas } from '../../villa/Villas';
import type { Offer } from '../Interact';
import type { Store } from '../play/kit';
import { Billiards } from './Billiards';
import { BoardGame } from './BoardGame';
import { Eyes, type ParlourCtx, type ParlourGame } from './common';
import { Darts } from './Darts';
import { Foosball } from './Foosball';
import { ParlourHud } from './ParlourHud';
import { ParlourSound } from './ParlourSound';
import type { RivalHost } from './rival';

export interface ParlourHost {
  player: Player; camera: THREE.PerspectiveCamera; audio: AudioSystem; villas: Villas; store: Store; rivals: RivalHost;
  notify: (text: string) => void; first: () => boolean; fov: () => number; camYaw: () => number;
  /** turn the camera rig (or the eyes) this way, for when it takes over again */
  look: (yaw: number, pitch: number) => void;
  /** a potter's wheel, for the furniture item `pot_wheel` */
  wheel: (c: ParlourCtx, v: Villa, item: { p: number[]; r: number }) => ParlourGame;
}

const SEEN = 24;

/**
 * The games in people's houses: billiards, table football, darts, board games. They are found by the furniture of each building as it
 * loads (`billiard_table`, `table_football`, `dartboard`, `xiangqi_table`, `xiangqi_stone`, `chess_table`, `gomoku_table`), so a new building gets them by placing the item. While one is
 * being played (`busy`) it has the keys, the pointer and the camera, the same in both views: through the player's eyes.
 */
export class Parlour {
  readonly games: ParlourGame[] = [];
  private left: ParlourGame | null = null;
  private on: ParlourGame | null = null;
  private eyes = new Eyes();
  private ctx: ParlourCtx;
  private took = false;

  constructor(private host: ParlourHost) {
    const { player, camera, store, notify, first, fov, villas, rivals } = host;
    this.ctx = { player, camera, store, notify, first, fov, rivals, sound: new ParlourSound(host.audio), hud: new ParlourHud(), clip: (o, d, m) => villas.clipCamera(o, d, m) };
    villas.dressers.push((v) => this.furnish(v));
  }

  private async furnish(v: Villa): Promise<void> {
    const make: Record<string, (item: { p: number[]; r: number }) => Promise<ParlourGame>> = {
      billiard_table: (i) => Billiards.make(this.ctx, v, i), table_football: (i) => Foosball.make(this.ctx, v, i), dartboard: (i) => Darts.make(this.ctx, v, i),
      xiangqi_table: (i) => BoardGame.make(this.ctx, v, i, 'xiangqi'), xiangqi_stone: (i) => BoardGame.make(this.ctx, v, i, 'xiangqi'),
      chess_table: (i) => BoardGame.make(this.ctx, v, i, 'chess'), gomoku_table: (i) => BoardGame.make(this.ctx, v, i, 'gomoku'),
      pot_wheel: async (i) => this.host.wheel(this.ctx, v, i),
    };
    for (const item of v.data?.items ?? []) if (make[item.n]) this.games.push(await make[item.n](item).catch((e) => { console.warn('parlour', item.n, e); throw e; }));
  }

  get busy(): boolean { return !!this.on; }
  /** the camera is not the rig's (also while it glides back) */
  get filming(): boolean { return this.eyes.on; }
  get ride(): string { return this.on?.ride ?? ''; }
  get button(): string { return this.on?.button ?? ''; }
  /** what the phone's second button (R) does now: the part of the cue ball the cue meets, a move taken back, the clay thrown afresh; '' for nothing */
  get tip(): string { return this.on instanceof BoardGame ? (this.on.undoable ? '悔棋' : '') : this.on instanceof Billiards && this.on.aiming ? this.on.tipName : this.on?.ride === 'wheel' && this.on.button === '提拉' ? '重来' : ''; }

  offer(): Offer | null {
    if (this.on) return null;
    const p = this.host.player.pos;
    for (const g of this.games) {
      if (g.centre.distanceToSquared(p) > 16) continue;
      const text = g.offer(p);
      if (text) return { text, act: () => this.start(g) };
    }
    return null;
  }

  private start(g: ParlourGame): void {
    if (this.left === g) this.tidy();
    g.start();
    if (g.active) this.on = g;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    const g = this.on;
    if (!g) return;
    offer(g.leave, () => this.stop());
    hint(g.hint());
  }

  /** Once the picture is back with the player, the table they left is laid out for the next game. */
  private tidy(): void { this.left?.tidy(); this.left = null; }

  private stop(): void {
    const g = this.on;
    if (!g) return;
    const s = g.view, dx = s.to.x - s.at.x, dz = s.to.z - s.at.z;
    g.stop(); this.on = null; this.left = g;
    this.host.look(Math.atan2(-dx, -dz), 0.2);
    this.host.player.yaw = Math.atan2(dx, dz);
  }

  update(dt: number, input: Input | null): void {
    const cam = this.host.camera.position, g = this.on;
    this.ctx.sound.listen(cam.x, cam.y, cam.z, this.host.camYaw());
    if (g && this.host.player.state !== 'pose') { g.active = false; g.stop(); this.on = null; this.left = g; }          // carried off by something else
    if (this.on) this.on.update(dt, input);
    for (const o of this.games) {
      const near = o === this.on || o.centre.distanceToSquared(cam) < SEEN * SEEN;
      o.group.visible = near;
      if (o !== this.on) o.rest(dt, near);
    }
    this.eyes.update(dt, this.on ? this.on.view : null);
    if (this.left && !this.eyes.on) this.tidy();
  }

  /** Once a frame after the camera rig. */
  view(): void {
    const { camera, fov } = this.host;
    if (!this.eyes.on) {
      if (this.took) { this.took = false; camera.near = 0.05; camera.fov = fov(); camera.updateProjectionMatrix(); }
      return;
    }
    this.eyes.apply(camera, fov());
    this.took = true;
  }

  /** Where the picture begins. */
  get near(): number { return this.host.camera.near; }
}
