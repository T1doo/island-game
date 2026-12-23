import type * as THREE from 'three';

/** Something the player rides that has room for two more. */
export interface Carrier { kind: keyof typeof SEATS; object: THREE.Object3D; /** the other cabin of the cable car */ other?: THREE.Object3D }

/** Where the dog and the cat sit in it: x, y, z and turn in the space of the vehicle (+X left, +Z ahead). */
export const SEATS = {
  car: { dog: [-0.34, 0.875, -0.03, 0], cat: [0, 0.76, 0.0, 0] },
  /** a bicycle: the dog in the crate behind the saddle, the cat in the basket */
  bike: { dog: [0, 0.8, -0.68, 0], cat: [0, 0.755, 0.5, 0] },
  /** a horse: the cat on the rump behind the saddle; the dog runs along */
  horse: { dog: null, cat: [0, 1.30, -0.74, 0] },
  heli: { dog: [0.36, 1.10, 0.72, 0], cat: [0.16, 1.10, -0.42, 0] },
  speedboat: { dog: [0.46, 0.52, 0.1, 0], cat: [-0.1, 0.52, -1.98, 0] },
  rowboat: { dog: [0, 0.38, 0.92, 0], cat: [0, 0.38, -1.12, 0] },
  dinghy: { dog: [0, 0.35, 0.42, 0], cat: [0.12, 0.59, 1.5, 0] },
  train: { dog: [0, 0.72, 1.0, 0], cat: [0.72, 1.17, 0.75, 1.2] },
  /** on the tank of the tender, while the player is in the cab */
  tender: { dog: [0.02, 1.4, -0.82, 0], cat: [0.52, 1.54, -0.8, 0.3] },
  /** a cabin of the cable car: the dog on the floor beside the door, the cat on a cushion */
  cable: { dog: [0.62, 0, -0.72, 1.2], cat: [0.56, 0.475, 1.26, Math.PI] },
  /** the coaster: the dog on the free seat of the row, the cat in the foot well before it */
  coaster: { dog: [0.33, 0.5, -0.08, 0], cat: [0.33, 0.24, 0.42, 0] },
  /** a cabin of the Ferris wheel: the dog on the floor by the door, the cat at the far end of the bench */
  gondola: { dog: [0.0, -2.42, 0.55, 0], cat: [0.0, -2.42, -0.62, Math.PI] },
  /** on the platform of the carousel, beside the animal the player rides */
  carousel: { dog: [0.82, 0.01, -0.35, 0], cat: [-0.78, 0.01, 0.3, 0] },
  /** the two cane chairs at the front */
  raft: { dog: [0.31, 0.47, 0.44, 0], cat: [-0.31, 0.47, 0.44, 0] },
  balloon: { dog: [0.46, 0.14, 0.12, 0.25], cat: [-0.46, 0.14, 0.14, -0.3] },
} satisfies Record<string, Record<'dog' | 'cat', [number, number, number, number] | null>>;

/** On the bonnet of the car: x, y, z, turn, and how far it slopes down to the front. */
export const BONNET = [0.08, 1.135, 1.12, 1.15, 0.075] as const;
