import * as THREE from 'three';
import type { Dressing } from './Dressing';
import type { Landmarks } from './Landmarks';
import type { Route } from './Route';
import type { Sites } from './Sites';
import type { World } from './World';

/** 老栈桥 in its own coordinates (tools/blender/scenery_pier.py): it runs along +Z from the shore. */
const PIER = { deck: 1.55, half: 1.75, back: -2.05, head: 46, front: 52.93, wide: 3.7, ladder: 2.2, lamp: 3.72 };
/** The gear for catching crabs (tools/blender/scenery_pots.py), at the edge of the pier; from the pier's shore end. */
const POTS = { x: 1.36, z: 30.6 };
/** The fisherman's house: where it stands, the height of its floor, how far its front wall and its steps are from the middle. */
export const FISH_HOUSE = { x: 244.6, z: 288, floor: 0.36, wall: 1.9, steps: 4.4 };
/** 泻湖小码头 (tools/blender/scenery_lagoon.py): the shore end, the height of the deck, the middle of the round pavilion. */
export const LAGOON = { x: -334, z: 235, deck: 0.62, half: 1.05, back: -1.2, mid: 16.5, apothem: 2.95, steps: 19.5, toes: 0.68 };
/** The net mender's yard (tools/blender/scenery_yard.py): the middle of its deck; the drying frames stand on the other side of the house. */
const YARD = { x: 262.2, z: 284.2, half: 4.3, deep: 2.6 }, RACKS = [[236.6, 286.4], [233.3, 286.6]] as const;
const WARM: [number, number, number] = [0.8, 0.5, 0.26];

/**
 * The landings of the island: the old pier of the fishing hamlet with the fisherman's house at its foot, and the round
 * pavilion on the lagoon. Made before the plants; seats, lamps, boats and rods are handed to the systems that bring them to life.
 */
export class Harbor {
  private house = { ...FISH_HOUSE, y: 0 };
  private yardY = -Infinity;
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

    landmarks.spots.pots.push({ x: x + POTS.x, y: D, z: z + POTS.z });

    this.lagoon(sites, landmarks);
    this.yard(sites, landmarks);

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

  /** The deck with the open shed where nets are mended, and the frames for drying fish. */
  private yard(sites: Sites, landmarks: Landmarks): void {
    const w = this.world, { x, z, half, deep } = YARD;
    for (const a of [-1, -0.5, 0, 0.5, 1]) for (const b of [-1, 0, 1]) this.yardY = Math.max(this.yardY, w.terrainAt(x + a * half, z + b * deep));
    const D = this.yardY += 0.06;
    w.platforms.push({ minX: x - half, maxX: x + half, minZ: z - deep, maxZ: z + deep, y: D },
      { minX: x - 2.7, maxX: x + 3.9, minZ: z + deep, maxZ: z + deep + 0.42, y: D - 0.2 }, { minX: x - half - 0.42, maxX: x - half, minZ: z - 0.4, maxZ: z + 2.2, y: D - 0.2 });
    for (const a of [-3.4, 0, 3.4]) for (const b of [-1.4, 1.4]) w.keepClear(x + a, z + b, 2.6);
    const seat = (a: number, b: number, yaw: number, text: string) => sites.rests.push({ x: x + a, y: D + 0.45, z: z + b, yaw, pose: 'chair', text, r: 0.9 });
    for (const a of [-3.1, -2.2]) seat(a, 1.35, 0, '坐在补网的长凳上');
    seat(1.95, 1.05, Math.PI / 2, '在线轴桌旁坐下'); seat(3.55, 1.05, -Math.PI / 2, '在线轴桌旁坐下');
    landmarks.lamps.push({ x: x - 1.4, y: D + 2.28, z: z + 0.05, r: 5.5, color: WARM, floor: D });
    for (const [rx, rz] of RACKS) { w.keepClear(rx, rz, 2.4); landmarks.spots.racks.push({ x: rx, y: w.terrainAt(rx, rz), z: rz, yaw: 0 }); }
  }

  /** The boardwalk to the round pavilion on the lagoon. */
  private lagoon(sites: Sites, landmarks: Landmarks): void {
    const w = this.world, { x, z, deck: D, half, back, mid, apothem: A } = LAGOON, cz = z + mid, L = landmarks.lamps;
    w.platforms.push({ minX: x - half, maxX: x + half, minZ: z + back, maxZ: cz - A, y: D });
    // an octagon out of upright boxes
    for (const [a, b] of [[A, A * 0.42], [A * 0.86, A * 0.56], [A * 0.71, A * 0.71], [A * 0.56, A * 0.86], [A * 0.42, A]]) w.platforms.push({ minX: x - a, maxX: x + a, minZ: cz - b, maxZ: cz + b, y: D });
    for (let i = 0; i < 6; i++) w.platforms.push({ minX: x - 1.16, maxX: x + 1.16, minZ: z + LAGOON.steps + 0.36 * i - 0.06, maxZ: z + LAGOON.steps + 0.36 * (i + 1), y: D - 0.2 * (i + 1) });
    for (let d = -1; d < 6; d += 1.5) w.keepClear(x, z + d, 1.8);
    for (const d of [0.2, 8]) L.push({ x: x + 0.76, y: D + 1.82, z: z + d, r: 5, color: WARM, floor: D });
    L.push({ x, y: D + 2.04, z: cz, r: 5, color: [0.62, 0.38, 0.19], halo: 0.9, floor: D });
    for (const k of [1, 3, 4, 5, 7]) {
      const a = k * Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
      sites.rests.push({ x: x + c * (A - 0.4), y: D + 0.45, z: cz + s * (A - 0.4), yaw: Math.atan2(-c, -s), pose: 'chair', text: '在圆亭里坐坐', r: 0.95 });
    }
    // the open side: a place to sit with the feet over the water
    sites.rests.push({ x: x + A - 0.12, y: D - 0.03, z: cz + LAGOON.toes, yaw: Math.PI / 2, pose: 'chair', text: '坐到水边，把脚伸下去', r: 0.75 });
    landmarks.spots.fishing.push({ x: x + A - 0.6, z: cz, yaw: Math.PI / 2, water: 'lagoon', y: D });
    landmarks.spots.boats.push({ x: x + 2.3, z: cz + 6.2, yaw: 0.15, tint: 0x3f9a6b });
  }

  build(dressing: Dressing): void {
    dressing.place('lagoonDock', LAGOON.x, LAGOON.z, 0, { y: 0, solid: 'mesh', far: 600 });
    const h = this.house, { x, z } = this.at;
    dressing.place('pier', x, z, 0, { y: 0, solid: 'mesh', far: 900 });
    dressing.place('potDavit', x + POTS.x, z + POTS.z, 0, { y: PIER.deck, solid: 'mesh', far: 260 });
    dressing.place('netLoft', YARD.x, YARD.z, 0, { y: this.yardY, solid: 'mesh', far: 420 });
    for (const [rx, rz] of RACKS) dressing.place('fishRack', rx, rz, 0, { solid: 'mesh', far: 260 });
    dressing.place('fishHouse', h.x, h.z, 0, { y: h.y, solid: 'mesh', far: 500 });
  }
}
