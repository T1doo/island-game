import * as THREE from 'three';
import type { AudioSystem } from '../../audio';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Villa } from '../../villa/Villa';
import type { Villas } from '../../villa/Villas';
import type { Offer } from '../Interact';
import type { Store } from '../play/kit';
import { Billiards } from './Billiards';
import { Eyes, type ParlourCtx, type ParlourGame } from './common';
import { Darts } from './Darts';
import { Foosball } from './Foosball';
import { ParlourHud } from './ParlourHud';
import { ParlourSound } from './ParlourSound';

export interface ParlourHost {
  player: Player; camera: THREE.PerspectiveCamera; audio: AudioSystem; villas: Villas; store: Store;
  notify: (text: string) => void; first: () => boolean; fov: () => number; camYaw: () => number;
  /** turn the camera rig (or the eyes) this way, for when it takes over again */
  look: (yaw: number, pitch: number) => void;
}

const SEEN = 24;

/**
 * The games in people's houses: billiards, table football, darts. They are found by the furniture of each building as it
 * loads (`billiard_table`, `table_football`, `dartboard`), so a new building gets them by placing the item. While one is
 * being played (`busy`) it has the keys, the pointer and the camera, the same in both views: through the player's eyes.
 */
export class Parlour {
  readonly games: ParlourGame[] = [];
  private left: ParlourGame | null = null;
  private on: ParlourGame | null = null;
  private eyes = new Eyes();
  private ctx: ParlourCtx;
  private headless = false; private took = false;
  private at = new THREE.Vector3();

  constructor(private host: ParlourHost) {
    const { player, camera, store, notify, first, fov, villas } = host;
    this.ctx = { player, camera, store, notify, first, fov, sound: new ParlourSound(host.audio), hud: new ParlourHud(), clip: (o, d, m) => villas.clipCamera(o, d, m) };
    villas.dressers.push((v) => this.furnish(v));
  }

  private async furnish(v: Villa): Promise<void> {
    const make: Record<string, (item: { p: number[]; r: number }) => Promise<ParlourGame>> = {
      billiard_table: (i) => Billiards.make(this.ctx, v, i), table_football: (i) => Foosball.make(this.ctx, v, i), dartboard: (i) => Darts.make(this.ctx, v, i),
    };
    for (const item of v.data?.items ?? []) if (make[item.n]) this.games.push(await make[item.n](item).catch((e) => { console.warn('parlour', item.n, e); throw e; }));
  }

  get busy(): boolean { return !!this.on; }
  /** the camera is not the rig's (also while it glides back) */
  get filming(): boolean { return this.eyes.on; }
  get ride(): string { return this.on?.ride ?? ''; }
  get button(): string { return this.on?.button ?? ''; }
  /** which part of the cue ball the cue meets, for the phone's button; '' when that means nothing */
  get tip(): string { return this.on instanceof Billiards && this.on.aiming ? this.on.tipName : ''; }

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
    offer(g.ride === 'pool' ? '放下球杆' : g.ride === 'foos' ? '离开球桌' : '放下飞镖', () => this.stop());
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
    const { camera, player, first, fov } = this.host, ch = player.character;
    if (!this.eyes.on) {
      if (this.took) { this.took = this.headless = false; ch.headless = first(); camera.near = 0.05; camera.fov = fov(); camera.updateProjectionMatrix(); }
      return;
    }
    this.eyes.apply(camera, fov());
    // the head is in the way only where the camera is inside it
    ch.neck(this.at); this.at.y += 0.12;
    const hide = this.at.distanceTo(camera.position) < 0.42;
    if (ch.headless !== hide) ch.headless = hide;
    this.headless = hide;
    this.took = true;
  }

  /** the camera is at the player's own eyes: the bird on the shoulder would fill the picture */
  get close(): boolean { return this.headless; }

  /** Where the picture begins. */
  get near(): number { return this.host.camera.near; }
}
