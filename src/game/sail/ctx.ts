import * as THREE from 'three';
import type { AudioSystem } from '../../audio';
import type { PropPart } from '../../core/Assets';
import type { CameraRig } from '../../player/CameraRig';
import type { Player } from '../../player/Player';
import type { Anim } from '../../player/character/Animator';
import type { World } from '../../world/World';
import type { Store } from '../play/kit';
import type { Synth } from '../play/Synth';
import type { Puffs } from '../vehicles/fx';
import type { SailMaterials } from './materials';

/** What everything that sails is handed. */
export interface SailCtx {
  world: World;
  player: Player;
  rig: CameraRig;
  audio: AudioSystem;
  synth: Synth;
  props: Map<string, PropPart[]>;
  mats: SailMaterials;
  group: THREE.Group;
  puffs: Puffs;
  store: Store;
  notify: (text: string) => void;
  hour: () => number;
  openMap: () => void;
}

/** Hands on a wheel or tiller; the closest pose there is when the character has none made for it. */
export const helmPose = (p: Player): Anim => (p.character.duration('helm') > 0 ? 'helm' as Anim : 'push');

export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
export const clamp = THREE.MathUtils.clamp;
/** Move `v` towards `to` by the share that a rate per second covers in `dt`. */
export const ease = (v: number, to: number, rate: number, dt: number): number => v + (to - v) * (1 - Math.exp(-dt * rate));
