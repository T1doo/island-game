import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { G } from '../render/globals';
import type { Player } from '../player/Player';
import type { World } from '../world/World';
import { Dive } from './Dive';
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
  /** 0 = sand, 1 = reef rock (for tests and placement) */
  readonly rockAt = seaRockAt;

  constructor(private world: World, assets: GameAssets) {
    sharedCaustics.value = assets.tex.caustics;
    this.flora = new SeaFlora(world);
    this.fauna = new SeaFauna(world, assets, this.flora);
    this.dive = new Dive(world, this.flora);
    this.group.add(this.flora.group, this.fauna.group, this.dive.group);
  }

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

  update(dt: number, time: number, cam: THREE.Vector3, player: Player): void {
    const underwater = G.uUnderwater.value > 0.5 && G.uCamDepth.value > 0;
    this.flora.update(cam, underwater, time);
    this.fauna.update(time, cam, underwater, player.pos);
    this.dive.update(dt, time, cam, player, underwater);
  }
}
