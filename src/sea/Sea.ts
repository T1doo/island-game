import type { OfferNow } from '../game/Interact';
import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { G } from '../render/globals';
import type { Player } from '../player/Player';
import type { World } from '../world/World';
import type { Input } from '../core/Input';
import { Dive } from './Dive';
import { Crumbs } from './Crumbs';
import { Rides } from './Rides';
import { Ruins } from './Ruins';
import { Vents } from './Vents';
import { BowRiders, type BowHost } from './BowRiders';
import { Whale, type WhaleHost } from './Whale';
import { OldFriend, type FriendHost } from './OldFriend';
import { sharedLayers } from './stone';
import { sharedCaustics } from './material';
import { SeaFauna } from './SeaFauna';
import { SeaFlora } from './SeaFlora';
import { seaRockAt } from './seabed';

/**
 * Everything under the sea that is not the sea floor itself: plants and corals, fish, crabs and shrimps, the light
 * shafts and drifting specks a diver sees, the air a diver has left.
 */
export class Sea {
  readonly group = new THREE.Group();
  readonly flora: SeaFlora;
  readonly fauna: SeaFauna;
  readonly dive: Dive;
  readonly ruins: Ruins;
  readonly vents: Vents;
  readonly rides: Rides;
  /** something far out, on some evenings */
  whale: Whale | null = null;
  /** company for a fast boat */
  pod: BowRiders | null = null;
  /** somebody who remembers the player */
  friend: OldFriend | null = null;
  private crumbs = new Crumbs();
  /** the fruit in the bag; bananas feed fish */
  bag: { banana: number } = { banana: 0 };
  /** 0 = sand, 1 = reef rock (for tests and placement) */
  readonly rockAt = seaRockAt;

  constructor(private world: World, private assets: GameAssets, private player: Player) {
    sharedCaustics.value = assets.tex.caustics;
    this.flora = new SeaFlora(world);
    this.fauna = new SeaFauna(world, assets, this.flora);
    this.dive = new Dive(world, this.flora);
    sharedLayers.color.value = assets.terrain.color; sharedLayers.normal.value = assets.terrain.normal;
    this.ruins = new Ruins(world, this.flora, this.fauna, this.dive);
    this.vents = new Vents(world);
    this.rides = new Rides(world, this.fauna, player);
    this.group.add(this.flora.group, this.fauna.group, this.dive.group, this.ruins.group, this.vents.group, this.crumbs.mesh);
  }

  /** Once the places with a view of the sea are there. */
  lookOut(host: WhaleHost): void { this.whale = new Whale(this.world, this.assets.tex.foam, host); this.group.add(this.whale.group); }
  /** Once there are boats. */
  company(host: BowHost): void { this.pod = new BowRiders(this.world, this.assets.tex.foam, host); this.group.add(this.pod.group); }

  /** Once there is a place where turtles are nursed. */
  remember(host: FriendHost): void { this.friend = new OldFriend(this.world, this.flora, this.dive, this.player, host); this.group.add(this.friend.mesh); }

  /** 0.4 … 1 from the graphics setting: how much is placed and how many animals are about. */
  setDetail(detail: number): void { this.flora.density = detail; this.fauna.density = detail; }

  /**
   * For the load-time warm-up: every kind of plant and animal is drawn once, so that no shader is first built in the
   * middle of a dive. Returns what puts things back.
   */
  warm(): () => void {
    const was: [THREE.InstancedMesh, number, boolean][] = [];
    this.group.traverse((o) => {
      const m = o as THREE.InstancedMesh;
      if (m.isInstancedMesh) { was.push([m, m.count, m.visible]); m.count = Math.max(m.count, 1); m.visible = true; }
    });
    return () => { for (const [m, n, v] of was) { m.count = n; m.visible = v; } };
  }

  /** The size of bubbles and specks follows the height of the picture. */
  setViewport(heightPx: number, fovDeg: number): void { this.vents.setScale(this.dive.setViewport(heightPx, fovDeg)); }

  /** What E does under water, ahead of everything else. */
  offers(offer: OfferNow, hint: (text: string) => void, time: number): void {
    this.rides.offer(offer, hint);
    if (this.player.towed) return;
    if (this.player.state === 'swim') this.ruins.offer(this.player.pos, time, offer);
    this.dive.offer(this.player, time, offer);
    if (this.canFeed) hint('潜水中 · W 朝镜头看的方向游 · 空格 上浮 · C 下潜 · Shift 加速 · 2 撒香蕉喂鱼');
  }

  /** There is a banana to share and somebody to share it with. */
  get canFeed(): boolean { return this.player.state === 'swim' && this.player.dive > 0.3 && !this.player.towed && this.bag.banana > 0; }

  /** Before the player moves: the animal that carries them, and food for the fish. */
  steer(dt: number, input: Input | null, camYaw: number, camPitch: number, time: number): void {
    this.rides.step(dt, input, camYaw, camPitch, time);
    if (input && (input.hit('Digit2') || input.hit('Numpad2')) && this.player.state === 'swim' && this.player.dive > 0.3 && !this.player.towed) {
      const p = this.player;
      if (this.bag.banana <= 0) { this.dive.onNotice('包里没有香蕉了 · 香蕉树上可以摘'); return; }
      this.bag.banana--;
      const x = p.pos.x + Math.sin(p.yaw) * 1.5, z = p.pos.z + Math.cos(p.yaw) * 1.5, y = p.pos.y + 1.1;
      this.crumbs.scatter(x, y, z, time);
      this.fauna.lure = { x, y, z, from: time, until: time + 16, reach: 26, ring: 1.25 };
      this.dive.onSound('bubbles', 0.3, 1.4); this.dive.onNotice('撒了一把香蕉碎 · 小鱼围过来了');
    }
  }

  update(dt: number, time: number, cam: THREE.Vector3, player: Player): void {
    const underwater = G.uUnderwater.value > 0.5 && G.uCamDepth.value > 0;
    this.flora.update(cam, underwater, time);
    this.fauna.update(time, cam, underwater, player.pos);
    this.ruins.update(dt, time, cam, underwater);
    this.vents.update(cam, underwater);
    this.crumbs.update(time);
    this.dive.fed = player.state === 'swim' && this.vents.inside(player.pos);
    this.dive.update(dt, time, cam, player, underwater && G.uWet.value > 0.5);
    this.whale?.update(dt, time, cam);
    this.pod?.update(dt, time);
    this.friend?.update(dt, time);
  }
}
