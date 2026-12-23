import { track } from './track';

/**
 * 鲸歌游乐园, the amusement park on the sandy cape between the lagoon and 湾景别墅, as numbers. The sizes repeat those of
 * tools/blender/scenery_park.py; the way of the roller coaster comes from tools/park/coaster.py (track.gen.ts).
 */
/** A place with a direction: `at` turns the model's own x and z (it looks along +z) into the island's. */
export interface Site { x: number; y: number; z: number; yaw: number; at(x: number, z: number): [number, number] }
export const site = (x: number, y: number, z: number, yaw: number): Site => { const c = Math.cos(yaw), n = Math.sin(yaw); return { x, y, z, yaw, at: (a, b) => [x + a * c + b * n, z - a * n + b * c] }; };
/** From the island's axes into those of a site. */
export const within = (s: Site, x: number, z: number): [number, number] => { const c = Math.cos(s.yaw), n = Math.sin(s.yaw), a = x - s.x, b = z - s.z; return [a * c - b * n, a * n + b * c]; };

export const GATE = site(-241, 3.6, 214, -0.13);
/** The paved round with the carousel in its middle; masts with lamps stand on a circle outside it. */
export const PLAZA = { ...site(-244, 2.5, 233, 0), r: 10.6, masts: 11.6 };
export const CAROUSEL = { x: PLAZA.x, y: PLAZA.y, z: PLAZA.z, deck: 0.36, r: 5.95 } as const;
/** The Ferris wheel turns about its own z: the platform is on the side of the plaza, the other side looks over the bay. */
export const WHEEL = { ...site(-214.5, 2.5, 225, -1.044), hub: 19.6, r: 16.6, cabins: 16, floor: -2.42, stage: 0.345 };
/** The hall of the bumper cars, its way in towards the plaza. */
export const ARENA = { ...site(-264, 1.85, 257, Math.PI), floor: 0.12, w: 9, d: 6 };
/** The coaster's station: the rails run along its x, the platform is on the side of the land. */
export const STATION = (() => { const t = track.at(track.marks.station); return { ...site(t.p.x, t.p.y - track.heart, t.p.z, Math.PI), stage: 0.38, w: 9.5, d0: 0.92, d1: 5.12 }; })();
/** Where the steps up to the station begin. */
export const STEPS = STATION.at(-5.4, STATION.d1 + 2.35);
export const STALL = site(-257.6, 2.35, 230.5, 1.45), CART = site(-232.6, 2.5, 242.6, -2.5);

/** Ground that is made level: middle, size as a circle or a box in the site's own axes, height, how far it runs out. */
export const PADS: readonly { s: Site; r?: number; x0?: number; x1?: number; z0?: number; z1?: number; y: number; out: number }[] = [
  { s: PLAZA, r: 13.2, y: PLAZA.y - 0.03, out: 6 }, { s: GATE, x0: -5.3, x1: 5.3, z0: -2, z1: 2, y: GATE.y - 0.03, out: 5 },
  { s: WHEEL, x0: -10, x1: 10, z0: -5.6, z1: 6, y: WHEEL.y - 0.06, out: 5 }, { s: ARENA, x0: -9.8, x1: 9.8, z0: -6.8, z1: 7.6, y: ARENA.y - 0.02, out: 4 },
  { s: STATION, x0: -7, x1: -3.8, z0: 5.6, z1: 8.4, y: STATION.y + STATION.stage - 1.22, out: 3 }, { s: STALL, x0: -2, x1: 2, z0: -1.4, z1: 2, y: STALL.y - 0.01, out: 2 },
];
/** The ways through the park: from the lagoon path through the gate to the plaza, and from there to the rides. */
export const GATE_WAY: [number, number][] = [[-239.2, 201.7], [-240, 206.5], [-241, 214], GATE.at(0.1, 5), [PLAZA.x + 0.6, PLAZA.z - PLAZA.r + 0.05]];
const rim = (x: number, z: number): [number, number] => { const l = Math.hypot(x - PLAZA.x, z - PLAZA.z), k = (PLAZA.r - 0.05) / l; return [PLAZA.x + (x - PLAZA.x) * k, PLAZA.z + (z - PLAZA.z) * k]; };
export const RIDE_WAYS: readonly { id: string; pts: [number, number][]; y: number }[] = [
  { id: 'parkWheel', pts: [rim(...WHEEL.at(0, 9)), WHEEL.at(0, 9), WHEEL.at(0, 5.55)], y: WHEEL.y },
  { id: 'parkArena', pts: [rim(...ARENA.at(-6, 12)), ARENA.at(-2.5, 10.4), ARENA.at(0, 8.4), ARENA.at(0, 6.62)], y: ARENA.y + 0.06 },
  { id: 'parkCoaster', pts: [rim(STEPS[0], STEPS[1] - 8), [STEPS[0] - 0.8, STEPS[1] - 7], [STEPS[0], STEPS[1] - 2], [STEPS[0], STEPS[1] + 0.05]], y: STATION.y + STATION.stage - 1.19 },
];
