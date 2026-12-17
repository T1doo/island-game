import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { G } from '../render/globals';
import type { World } from '../world/World';
import { sharedCaustics } from './material';
import { SeaFlora } from './SeaFlora';
import { seaRockAt } from './seabed';

/**
 * Everything under the sea that is not the sea floor itself: plants and corals, fish, crabs and shrimps, the light
 * shafts and drifting specks a diver sees, the air a diver has left.
 */
export class Sea {
  readonly group = new THREE.Group();
  readonly flora: SeaFlora;
  /** 0 = sand, 1 = reef rock (for tests and placement) */
  readonly rockAt = seaRockAt;

  constructor(private world: World, assets: GameAssets) {
    sharedCaustics.value = assets.tex.caustics;
    this.flora = new SeaFlora(world);
    this.group.add(this.flora.group);
  }

  /** 0.4 … 1 from the graphics setting: how much is placed and how many animals are about. */
  setDetail(detail: number): void { this.flora.density = detail; }

  update(dt: number, time: number, cam: THREE.Vector3): void {
    const underwater = G.uUnderwater.value > 0.5 && G.uCamDepth.value > 0;
    this.flora.update(cam, underwater, time);
  }
}
