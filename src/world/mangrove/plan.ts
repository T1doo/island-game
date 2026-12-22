/**
 * 红树湾, the mangrove channels on the north-east shore, as numbers. Everything is laid out in the lagoon's own axes: `u` runs
 * along the shore towards the hot springs, `w` out to sea, metres from MID. The models of tools/blender/wood_mangrove.py that
 * belong to the place (landing, walk, bridge, hide) are built in the same axes, x = u and z = w, y = 0 the still water.
 */
export const MID = { x: 437, z: -183 } as const;
const L = Math.hypot(0.814, 0.581), SX = 0.814 / L, SZ = -0.581 / L;       // the way out to sea
export const YAW = Math.atan2(SX, SZ);
/** From the lagoon's axes to the island's, and back. */
export const out = (u: number, w: number): [number, number] => [MID.x + u * SZ + w * SX, MID.z - u * SX + w * SZ];
export const into = (x: number, z: number): [number, number] => { const a = x - MID.x, b = z - MID.z; return [a * SZ - b * SX, a * SX + b * SZ]; };

/** What is reshaped: the box of the lagoon, and over how many metres it goes over into the old shore. */
export const BOX = { u0: -68, u1: 25, w0: -29.5, w1: 21, soft: 6.5 } as const;
export const LEVEL = { bank: 0.2, deep: 1.15 } as const;

type P = readonly [number, number];
interface Channel { id: string; half: number; closed?: true; pts: readonly P[] }
/** The channels: a ring round the islands, a narrow green tunnel across, two ways out to sea, and a side arm into the hidden pond. */
const CHANNELS: readonly Channel[] = [
  { id: 'ring', half: 2.7, closed: true, pts: [[-10, -22], [6, -20], [17, -12], [20, 0], [13, 10], [0, 13], [-14, 9], [-28, 13.5], [-42, 10], [-52, -1], [-50, -14], [-38, -21], [-24, -20]] },
  { id: 'tunnel', half: 2, pts: [[-14, 9], [-11, 0], [-17, -9], [-24, -20]] },
  { id: 'mouthW', half: 3, pts: [[0, 13], [-3, 20], [-2, 32]] },
  { id: 'mouthE', half: 3, pts: [[-52, -1], [-62, 4], [-72, 13], [-80, 22]] },
  { id: 'arm', half: 2.1, pts: [[-42, 10], [-40, 5], [-34, 0]] },
];
/** The pond that nobody sees from outside; the hide looks over it. */
export const POND = { u: -33, w: 0.2, r: 7.2 } as const;

function curve(c: Channel): P[] {
  const p = c.pts, n = p.length, res: P[] = [], at = (i: number): P => (c.closed ? p[((i % n) + n) % n] : p[Math.min(n - 1, Math.max(0, i))]);
  for (let i = 0; i < (c.closed ? n : n - 1); i++) {
    const a = at(i - 1), b = at(i), d = at(i + 1), e = at(i + 2), m = Math.max(2, Math.round(Math.hypot(d[0] - b[0], d[1] - b[1]) / 1.2));
    const f = (t: number, k: 0 | 1) => 0.5 * (2 * b[k] + (d[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * d[k] - e[k]) * t * t + (3 * b[k] - a[k] - 3 * d[k] + e[k]) * t * t * t);
    for (let q = 0; q < m; q++) res.push([f(q / m, 0), f(q / m, 1)]);
  }
  res.push(c.closed ? res[0] : p[n - 1]);
  return res;
}
export const LINES = CHANNELS.map((c) => ({ id: c.id, half: c.half, pts: curve(c) }));

/** How far a point (u, w) is from the water's edge: negative in a channel, positive on the mud. */
export function edge(u: number, w: number): number {
  let d = Math.hypot(u - POND.u, (w - POND.w) * 1.08) - POND.r - 0.5 * Math.sin(Math.atan2(w, u - POND.u) * 3);
  for (const { half, pts } of LINES) for (let k = 1; k < pts.length; k++) {
    const [ax, az] = pts[k - 1], [bx, bz] = pts[k], vx = bx - ax, vz = bz - az;
    if (Math.abs(ax - u) > 14 || Math.abs(az - w) > 14) continue;
    const t = Math.min(1, Math.max(0, ((u - ax) * vx + (w - az) * vz) / (vx * vx + vz * vz || 1))), e = Math.hypot(ax + vx * t - u, az + vz * t - w) - half;
    if (e < d) d = e;
  }
  return d;
}
/** 1 in the lagoon, 0 where the old shore begins. */
export function inLagoon(u: number, w: number): number {
  // (towards the sea its edge runs in and out)
  const sea = BOX.w1 - 1.5 + 2.4 * Math.sin(u * 0.11 + 0.8) + 1.3 * Math.sin(u * 0.29 + 2), side = 2.2 * Math.sin(w * 0.17) + 1.1 * Math.sin(w * 0.41 + 1);
  const a = Math.max(0, BOX.u0 + side - u, u - BOX.u1 - side), b = Math.max(0, BOX.w0 - w, w - sea), t = Math.min(1, Math.hypot(a, b) / BOX.soft);
  return 1 - t * t * (3 - 2 * t);
}

/** What is built, in (u, w). The numbers are repeated in tools/blender/wood_mangrove.py: change both. */
export const DECK = 0.62;
/** From the path (`gate`) down to the landing, along the mud to the bridge, over it to the hide. */
export const RAMP = { u: -10, w0: -36.95, w1: -29.4, half: 0.95, y0: 2.1 } as const;
export const LANDING = { u0: -14.5, u1: -5.5, w0: -29.4, w1: -24.7 } as const;
/** The low float the canoes lie at. */
export const FLOAT = { u0: -13.4, u1: -6.6, w0: -24.7, w1: -23.3, y: 0.24 } as const;
export const WALK = { w: -28.1, u0: -34, u1: -14.5, half: 0.8 } as const;
export const BRIDGE = { u: -34, w0: -27.3, w1: -15.2, rise: 1.16, half: 0.8 } as const;
export const HIDE = { u: -34, w: -12.6, half: 2.5, y: 0.95 } as const;
/** Height of the gangway's boards. */
export const rampY = (w: number): number => RAMP.y0 + (DECK - RAMP.y0) * Math.min(1, Math.max(0, (w - RAMP.w0) / (RAMP.w1 - RAMP.w0)));
/** Height of the bridge's boards. */
export const bridgeY = (w: number): number => { const t = Math.min(1, Math.max(0, (w - BRIDGE.w0) / (BRIDGE.w1 - BRIDGE.w0))); return DECK + (HIDE.y - DECK) * t + BRIDGE.rise * Math.sin(Math.PI * t) ** 1.2; };
/** The canoes on the float: where they lie and where their bows point. */
export const CANOES: readonly { u: number; w: number; turn: number; tint: number }[] = [{ u: -7.6, w: -22.7, turn: Math.PI / 2, tint: 0x2f8d86 }, { u: -12.6, w: -22.7, turn: Math.PI / 2, tint: 0xd98a3d }];
/** The basket with the seedlings, on the landing. */
export const BASKET = { u: -13.6, w: -26.3 } as const;
/** Where they can be planted: two rows on the open mud beside the walk. */
export const PLOTS: readonly P[] = Array.from({ length: 14 }, (_, i): P => [-17.4 - Math.floor(i / 2) * 1.75 - (i % 2) * 0.8, i % 2 ? -24.35 : -25.75]);
/** The open mud where the crabs live. */
export const FLAT = { u0: -3.6, u1: 12, w0: -28, w1: -23.4 } as const;

/** Kept free of trees: boxes in (u, w) with the room round them already in. */
const FREE: readonly (readonly [number, number, number, number])[] = [
  [RAMP.u - 2.6, RAMP.w0 - 3, RAMP.u + 2.6, RAMP.w1], [LANDING.u0 - 1.5, LANDING.w0 - 1, LANDING.u1 + 1.5, -18], [WALK.u0 - 2.2, WALK.w - 1.8, WALK.u1, -22.5], [BRIDGE.u - 2.4, BRIDGE.w0, BRIDGE.u + 2.4, BRIDGE.w1],
  [HIDE.u - 4.2, HIDE.w - 3.4, HIDE.u + 4.2, POND.w - 5], [FLAT.u0 - 1, FLAT.w0 - 1, FLAT.u1 + 1, -19],
];
/** How far a place is from anything that must stay free. */
export function room(u: number, w: number): number { let d = 99; for (const [a, b, c, e] of FREE) d = Math.min(d, Math.hypot(Math.max(0, a - u, u - c), Math.max(0, b - w, w - e))); return d; }
