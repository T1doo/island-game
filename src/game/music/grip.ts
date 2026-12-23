import * as THREE from 'three';
import type { Character } from '../../player/Character';
import { FIST } from '../../player/character/poses';

/** How a hand is laid on an instrument. Everything is given in the space of the instrument; `at` takes it into the world. */
export type Finger = 'index' | 'middle' | 'ring' | 'pinky' | 'thumb';
export const FOUR: Finger[] = ['index', 'middle', 'ring', 'pinky'];
/** Knuckles as seen from the hand bone: out of the palm, along the fingers, towards the thumb (metres on a grown body). */
export const BASE: Record<Finger, [number, number, number]> = { index: [0.007, 0.110, 0.038], middle: [0.007, 0.108, 0.014], ring: [0.007, 0.103, -0.012], pinky: [0.007, 0.093, -0.033], thumb: [0.026, 0.032, 0.039] };

/** The three ways of a hand: along the fingers, towards the thumb, out of the palm. */
export interface Way { fingers: THREE.Vector3; thumb: THREE.Vector3; palm: THREE.Vector3 }
/** From the way of the fingers and roughly that of the thumb; `s` 1 for a left hand, -1 for a right one. */
export const way = (fx: number, fy: number, fz: number, tx: number, ty: number, tz: number, s: 1 | -1): Way => {
  const fingers = new THREE.Vector3(fx, fy, fz).normalize(), thumb = new THREE.Vector3(tx, ty, tz).addScaledVector(fingers, -(tx * fingers.x + ty * fingers.y + tz * fingers.z)).normalize();
  return { fingers, thumb, palm: new THREE.Vector3().crossVectors(fingers, thumb).multiplyScalar(s) };
};

const W = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), E = new THREE.Vector3(), Q = new THREE.Quaternion();

/** The bone of a hand to `h`, its fingers along `k`, its thumb towards `s`, its palm facing `n`; the elbow goes `bend` (left, up, forward). */
export function bring(body: Character, side: 'L' | 'R', h: THREE.Vector3, k: THREE.Vector3, s: THREE.Vector3, n: THREE.Vector3, at: THREE.Matrix4, weight: number, size: number, bend: [number, number, number]): void {
  // `reach` wants the middle of the fist
  W.copy(h).addScaledVector(n, FIST.off * 0.94 * size).addScaledVector(k, FIST.along * 0.94 * size).applyMatrix4(at);
  body.root.getWorldQuaternion(Q);
  body.reach(side, W, { stick: A.copy(s).transformDirection(at), knuckles: B.copy(k).transformDirection(at), weight, bend: E.fromArray(bend).applyQuaternion(Q) });
}
/** A point as seen from the hand bone: out of the palm, along the fingers, towards the thumb. */
export function from(h: THREE.Vector3, w: Way, palm: number, along: number, thumb: number, size: number, out: THREE.Vector3): THREE.Vector3 {
  return out.copy(h).addScaledVector(w.palm, palm * size).addScaledVector(w.fingers, along * size).addScaledVector(w.thumb, thumb * size);
}
