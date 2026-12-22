import * as THREE from 'three';
import type { Contact } from '../../player/Touch';
import type { PickCard } from '../../ui/PickCard';
import type { Villa } from '../../villa/Villa';
import type { TeaHill } from '../../world/TeaHill';
import type { PlayCtx } from '../play/kit';
import type { Puffs } from '../vehicles/fx';
import type { TeaKind } from './shapes';

export interface TeaHost { hill: TeaHill; card: PickCard; puffs: () => Puffs }
/** What the parts of the work with tea share. */
export interface TeaCtx extends TeaHost { play: PlayCtx }

/** Handfuls in the basket, of how many it holds, and how many portions one roasting gives. */
export const FULL = 5, PORTIONS = 3;
export const leaves = (c: TeaCtx): number => c.play.store.get('tea.leaves');
export const tin = (c: TeaCtx, kind: TeaKind): number => c.play.store.get(`tea.tin.${kind}`);

export const smooth = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;

/** Something in the house that has a place of its own: from the item's metres to the island's. */
export function frame(v: Villa, item: { p: number[]; r: number }): THREE.Group {
  const g = new THREE.Group();
  g.position.set(item.p[0], item.p[1], item.p[2]); g.rotation.y = item.r;
  return g;
}

const M = new THREE.Vector3();
/** Lay a hand somewhere: all three in the space of `on`. `into` is the way the palm faces, or the thumb of a fist. */
export function lay(c: Contact, on: THREE.Object3D, at: readonly [number, number, number], into: readonly [number, number, number], fingers: readonly [number, number, number], curl: number, fist = false): void {
  c.at.set(...at); on.localToWorld(c.at);
  c.into.copy(M.set(...into)).transformDirection(on.matrixWorld);
  c.fingers.copy(M.set(...fingers)).transformDirection(on.matrixWorld);
  c.curl = curl; c.fist = fist;
}
