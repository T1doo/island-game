/**
 * 林中湖, the lake in the western rainforest: its shape, and where everything round it stands. The ground is carved to
 * this in West.ts, the water is drawn in Waterworks.ts, the models are placed in Landmarks.ts and brought to life in
 * game/play/Lake.ts. The slide's line is repeated in tools/blender/wood_lake.py: change both.
 * Coordinates are metres, +x east, +z south.
 */
export const LAKE_LEVEL = 21.5;
const CX = -187, CZ = -89, RX = 20, RZ = 16.5;

/** How far a point is outside the shore (negative over the water). */
export function lakeEdge(x: number, z: number): number {
  const dx = x - CX, dz = z - CZ, d = Math.hypot(dx, dz) || 1e-6, c = dx / d, s = dz / d, a = Math.atan2(dz, dx);
  return d - (1 / Math.hypot(c / RX, s / RZ) + 1.1 * Math.sin(a * 3 + 1) + 0.7 * Math.sin(a * 5 + 2));
}
/** The lake as a body of water (World.pools). */
export const LAKE_POOL = { minX: CX - 24, maxX: CX + 24, minZ: CZ - 21, maxZ: CZ + 21, level: LAKE_LEVEL, within: (x: number, z: number) => lakeEdge(x, z) < 1.2 };
export const LAKE_CENTRE = { x: CX, z: CZ };

/** The brook over the plateau, from its spring to the edge of the cliff: [x, z, width]. */
export const BROOK: [number, number, number][] = [[-228, -106, 1.2], [-224.5, -104.6, 1.7], [-221, -102, 1.8], [-217.5, -100, 1.9], [-214, -99, 2], [-210.8, -98.2, 2.6], [-207.6, -97.4, 3.4]];
/** The stones it wells up between: x, z, the way the water leaves them, size. */
export const BROOK_SPRING = { x: -228.5, z: -106.2, yaw: 1.19, scale: 0.72 };
/** The fall: the edge of the cliff and the way it faces. */
export const FALL = { x: -207.4, z: -97.3, dirX: 0.93, dirZ: 0.368, width: 4 };

/** The jetty: a walk out from the south shore and a platform at its end. */
export const JETTY = { x: -189, shore: -70.6, end: -77.6, half: 1.05, deck: LAKE_LEVEL + 0.55, pad: { minX: -191.9, maxX: -186.1, minZ: -81.2, maxZ: -77.6 } };
/** Benches on the shore, looking over the water: [x, z, yaw]. */
export const LAKE_BENCHES = [[-167.6, -76.4, -2.2], [-163.8, -96.5, -1.4], [-201.6, -70.6, 2.6]] as const;
/** Where the raft is moored. */
export const RAFT = { x: -184.85, z: -79.7, yaw: Math.PI };

/** The water slide, from the edge of the plateau to just above the water. */
export const SLIDE: [number, number, number][] = [
  [-210.6, 33.1, -114.8], [-208.6, 32.85, -115.9], [-204, 31.7, -118.3], [-197.5, 30, -119.6], [-191.4, 28.1, -117], [-188.2, 26.2, -112], [-190.2, 24.3, -107], [-193.6, 22.75, -102.9], [-195.2, 22.15, -99.4], [-195.4, 22.05, -97.6],
];
/** Level ground at the top of it: [x, z, radius, height]. */
export const SLIDE_TOP: [number, number, number, number] = [-212, -114.2, 2.6, 33];

/** A point of the slide's middle line (the lowest line of the half pipe); `s` counts the points of SLIDE. */
export function slidePoint(s: number, out: { x: number; y: number; z: number }): void {
  const i = Math.max(0, Math.min(SLIDE.length - 2, Math.floor(s))), t = s - i;
  const a = SLIDE[Math.max(0, i - 1)], b = SLIDE[i], c = SLIDE[i + 1], d = SLIDE[Math.min(SLIDE.length - 1, i + 2)];
  const at = (k: 0 | 1 | 2) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
  out.x = at(0); out.y = at(1); out.z = at(2);
}
/** Inner radius of its half pipe. */
export const SLIDE_BORE = 0.52;

/** The level direction in which it leaves its house. */
export const SLIDE_WAY = (() => { const a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 }; slidePoint(0, a); slidePoint(1 / 6, b); const l = Math.hypot(b.x - a.x, b.z - a.z); return { x: (b.x - a.x) / l, z: (b.z - a.z) / l }; })();
