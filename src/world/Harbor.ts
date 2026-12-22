import * as THREE from 'three';
import type { Dressing } from './Dressing';
import type { Landmarks } from './Landmarks';
import type { Route } from './Route';
import type { Sites } from './Sites';
import type { World } from './World';

/** 老栈桥 in its own coordinates (tools/blender/scenery_pier.py): it runs along +Z from the shore. */
const PIER = { deck: 1.55, half: 1.75, back: -2.05, head: 46, front: 52.93, wide: 3.7, ladder: 2.2, lamp: 3.72 };
/** The fisherman's house: where it stands, the height of its floor, how far its front wall and its steps are from the middle. */
export const FISH_HOUSE = { x: 244.6, z: 288, floor: 0.36, wall: 1.9, steps: 4.4 };
const WARM: [number, number, number] = [0.8, 0.5, 0.26];

/**
 * The harbour of the fishing hamlet: the old pier with its shelter and the fisherman's house at its foot. Made before the
 * plants; seats, lamps, boats and rods are handed to the systems that bring them to life.
 */
export class Harbor {
  private house = { ...FISH_HOUSE, y: 0 };
  private readonly at: { x: number; z: number };

  constructor(private world: World, route: Route, sites: Sites, landmarks: Landmarks) {
    const w = world, { x, z } = w.meta.landmarks.pier, D = PIER.deck, L = landmarks.lamps;
    this.at = { x, z };
    w.platforms.push({ minX: x - PIER.half, maxX: x + PIER.half, minZ: z + PIER.back, maxZ: z + PIER.head, y: D },
      { minX: x - PIER.wide, maxX: x + PIER.wide, minZ: z + PIER.head, maxZ: z + PIER.front, y: D });
    for (const [lx, lz] of [[1.12, 8.8], [-1.12, 21.1], [1.12, 33.4]]) L.push({ x: x + lx, y: PIER.lamp, z: z + lz, r: 6.5, color: WARM, floor: D });
    L.push({ x, y: D + 1.95, z: z + 49.25, r: 5.5, color: [0.5, 0.32, 0.17], halo: 0.7, floor: D }, { x, y: 5.8, z: z + 49.25, r: 0, color: WARM, halo: 1.7 });
    for (const s of [-1, 1]) for (const lz of [47.75, 50.6]) sites.rests.push({ x: x + s * 2.69, y: D + 0.45, z: z + lz, yaw: -s * Math.PI / 2, pose: 'chair', text: '在桥头凉亭坐坐', r: 1 });
    const V = (a: number, b: number, c: number) => new THREE.Vector3(a, b, c), lx = x + PIER.ladder, lz = z + PIER.front + 0.11;
    route.setRungs(route.addLadder(V(lx, -1.35, lz), V(lx, D, lz), V(lx, D + 0.05, lz - 1), Math.PI / 2), 0.05, 0.3, 0.6, 0.7);
    // rods over both sides and off the end, and a boat to row in the lee of the pier on either side
    const rod = (rx: number, rz: number, yaw: number) => landmarks.spots.fishing.push({ x: rx, z: rz, yaw, water: 'sea', y: D });
    rod(x + 1.1, 322, Math.PI / 2); rod(x - 1.1, 336, -Math.PI / 2); rod(x + 1.25, z + PIER.front - 0.65, 0);
    let bz = 312;
    while (bz < 335 && w.terrainAt(x - 5.6, bz - 1.6) > -0.62) bz += 1;
    landmarks.spots.boats.push({ x: x - 5.6, z: bz, yaw: Math.PI, tint: 0xe8a33a }, { x: x + 5.4, z: z + 41, yaw: 0.25, tint: 0xc8553d });

    // the house stands level, on a foundation that reaches down to the ground on every side
    const h = this.house;
    for (const a of [-2.5, 0, 2.5]) for (const b of [-1.9, 0.7, 3.4]) h.y = Math.max(h.y, w.terrainAt(h.x + a, h.z + b));
    h.y -= 0.12;
    const F = h.y + h.floor;
    for (const a of [-1.6, 1.6]) for (const b of [-0.8, 2.6]) w.keepClear(h.x + a, h.z + b, 2.6);
    L.push({ x: h.x, y: h.y + 2.3, z: h.z + 2.8, r: 5, color: WARM, floor: F }, { x: h.x - 0.1, y: h.y + 2.15, z: h.z + 0.1, r: 3.4, color: [0.6, 0.38, 0.2], halo: 0.5, floor: F });
    sites.rests.push({ x: h.x - 1.45, y: F + 0.45, z: h.z + 2.32, yaw: 0, pose: 'chair', text: '坐在屋檐下的长凳上', r: 1 },
      { x: h.x + 2.02, y: F + 0.53, z: h.z + 0.4, yaw: Math.PI, pose: 'lie', text: '在小床上躺一会儿', r: 1 });
    for (let a = -2.3; a <= 2.31; a += 0.46) for (let b = -1.7; b <= 3.9; b += 0.46) sites.floors.push({ minX: h.x + a - 0.3, maxX: h.x + a + 0.3, minZ: h.z + b - 0.3, maxZ: h.z + b + 0.3 });
  }

  build(dressing: Dressing): void {
    const h = this.house, { x, z } = this.at;
    dressing.place('pier', x, z, 0, { y: 0, solid: 'mesh', far: 900 });
    dressing.place('fishHouse', h.x, h.z, 0, { y: h.y, solid: 'mesh', far: 500 });
  }
}
