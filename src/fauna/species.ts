import type * as THREE from 'three';
import { MacawMover, Walker, type WalkerSpec } from './birds';
import { Crawler, FourLegs, type CrawlSpec, type FourSpec, type Mover } from './motion';
import type { Skeleton } from './Pose';

const four: Record<string, FourSpec> = {
  goat: { down: [2.2, -0.75], bow: 0.2, reach: 0.16, neck: 0.55, lie: { drop: 0.36, fore: 0.10, hind: 0.14, out: 0.05 }, tail: { up: -0.7, wag: 0.5, sway: 0.18 }, ears: 0.5 },
  pig: { stride: [1.1, 1.1], down: [1.2, 0.2], bow: 0.12, neck: 0.5, lie: { drop: 0.26, fore: 0.12, hind: 0.12, out: 0.05 }, tail: { up: 0.1, wag: 0.5, sway: 0.2 }, ears: 0.5, spine: 0.1 },
  piglet: { stride: [1.1, 1.2], down: [1.2, 0.2], bow: 0.12, neck: 0.5, lie: { drop: 0.085, fore: 0.04, hind: 0.04, out: 0.02 }, tail: { up: 0.2, wag: 0.7, sway: 0.3 }, ears: 0.6, spine: 0.14 },
  cat: { down: [1.4, 0.4], bow: 0.12, neck: 0.5, sit: { lean: 0.72, drop: 0.115, ahead: 0.045, hind: 0.07, out: 0.012 }, lie: { drop: 0.12, fore: 0.06, hind: 0.06, out: 0.02 }, tail: { up: -1.3, wag: 0.25, sway: 0.28 }, ears: 0.5, spine: 0.22 },
  dog: { down: [1.4, 0.4], bow: 0.15, neck: 0.5, sit: { lean: 0.8, drop: 0.165, ahead: 0.08, hind: 0.11, out: 0.02 }, lie: { drop: 0.205, fore: 0.13, hind: 0.11, out: 0.03 }, tail: { up: 0.1, wag: 0.6, sway: 0.1 }, ears: 0.5, spine: 0.2 },
  rabbit: { hop: true, settle: { feet: 0.037, pitch: 0.12 }, stride: [1.7, 1.0], down: [1.1, 0.3], bow: 0.1, neck: 0.4, lie: { drop: 0.07, fore: 0.05, hind: 0.03, out: 0.01 }, tail: { up: 0.2, wag: 0.2, sway: 0.1 }, ears: 0.7, spine: 0.2 },
};
const crawl: Record<string, CrawlSpec> = {
  lizard: { stride: 0.20, lift: 0.028, wave: 0.20, tail: 0.75, down: [0.35, 0.35] },
  tortoise: { stride: 0.24, lift: 0.07, wave: 0.02, tail: 0.3, down: [1.0, 0.8], walk: true },
};
const walk: Record<string, WalkerSpec> = {
  gull: { stride: [1.5, 1.4], lift: 0.35, down: [0.75, 1.1, 0.3], nod: 0.10, peck: true, rest: [0.5, -1.9], crouch: 0.75 },
  flamingo: { stride: [0.9, 0.9], lift: 0.22, down: [0.5, 1.7, 0.35], curl: [0.0, 0.1], dip: 0.16, nod: 0.10, rest: [1.0, -2.3], crouch: 0.3 },
  rooster: { stride: [1.6, 1.3], lift: 0.4, down: [0.75, 1.15, 0.2], nod: 0.22, peck: true, rest: [0.5, -1.9], crouch: 0.6 },
  hen: { stride: [1.7, 1.3], lift: 0.4, down: [0.75, 1.15, 0.2], nod: 0.24, peck: true, rest: [0.5, -1.9], crouch: 0.8 },
  chick: { stride: [1.7, 1.2], lift: 0.4, down: [0.6, 0.7, 0.5], nod: 0.14, peck: true, rest: [0.5, -1.9], crouch: 0.7 },
};

/** The body of an animal of this kind: its joints, and how it moves them. */
export function makeMover(kind: string, skel: Skeleton, mouth: THREE.Vector3, seed: number): Mover {
  if (kind.startsWith('macaw')) return new MacawMover(skel, mouth, seed);
  if (four[kind]) return new FourLegs(skel, mouth, seed, four[kind]);
  if (crawl[kind]) return new Crawler(skel, mouth, seed, crawl[kind]);
  return new Walker(skel, mouth, seed, walk[kind]);
}

export const DOUBLE_SIDED = new Set(['rooster', 'hen']);
