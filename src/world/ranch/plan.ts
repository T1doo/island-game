/**
 * 云坡牧场, the riding stable on the saddle between the hills above 长浪滩, as numbers: world metres, x to the east, z to the
 * south. The path from the cable car comes in from the north; the yard with its stable lies in the east, the paddock in the
 * west with the course round it, and a bridle path leads down to the beach. The models of tools/blender/wood_ranch.py repeat
 * HX, BOXES, DOOR and the jumps' half width: change both.
 */
export type P2 = [number, number];

/** Height of the yard, and how far it is level. */
export const YARD = { y: 11.25, x0: 376, x1: 403, z0: -66.5, z1: -43 } as const;

/** The stable, its front to the south; everything in it is measured from its middle. */
export const STABLE = { x: 391, z: -61.6, yaw: 0 } as const;
export const BOXES = [-5.675, -2.825, 0.025, 2.875] as const;
/** The front wall of the boxes, half a doorway, the edge of the flagged walk; the brackets of the saddles in the tack room. */
export const FRONT = 1.0, DOOR = 0.63, WALK = 3.05;
export const TACK = { x0: 4.3, x1: 7.1, z0: -2.9, brackets: [[4.66, 0.98, -1.55], [4.66, 0.98, -0.35], [4.66, 1.74, -1.55], [4.66, 1.74, -0.35]] } as const;

/** Where horses are tied up in the yard: the rail lies along x, two stand at it with their noses to the north. */
export const HITCH = { x: 389.4, z: -51.2, yaw: 0 } as const;
export const TIED: readonly { x: number; z: number; yaw: number }[] = [{ x: HITCH.x - 1.15, z: HITCH.z + 1.62, yaw: Math.PI }, { x: HITCH.x + 1.15, z: HITCH.z + 1.62, yaw: Math.PI }];

export const TROUGH = { x: 399.6, z: -55.4, yaw: -Math.PI / 2 } as const;
export const BLOCK = { x: 384.2, z: -49.2, yaw: Math.PI / 2 } as const;
export const BALES = { x: 400.6, z: -61.2, yaw: 0.12 } as const;
export const BARROW = { x: 380.6, z: -58.6, yaw: 2.5 } as const;
export const TRAY = { x: 392.5, z: -51.3 } as const;

/** The way in, facing north and south; the paved path ends under it. */
export const ENTRY = { x: 379, z: -66.6 } as const;

/** The paddock: its fence, corner after corner. The gate is in the east side. */
export const PADDOCK: readonly P2[] = [[370, -46.2], [370, -48.4], [367, -51.2], [349, -51.2], [346, -48.2], [346, -37.2], [349, -34.2], [367, -34.2], [370, -37.2], [370, -43]];
export const GATE = { x: 370, z: -44.6, half: 1.6 } as const;
export const RACK = { x: 351.6, z: -46.4, yaw: 0.5 } as const;
/** The fence of the yard, in pieces: between them lie the way in, the stable, the gate to the bridle path, and the open side to the course. */
export const YARD_FENCE: readonly (readonly P2[])[] = [
  [[376, -58.4], [376, -66.6], [377.1, -66.6]],
  [[380.9, -66.6], [383.4, -66.6], [383.7, -64.7]],
  [[398.4, -64.7], [403, -64.7], [403, -51.6]],
  [[403, -48.4], [403, -45.6], [400.2, -43], [382.4, -43]],
];
export const BEACH_GATE = { x: 403, z: -50, half: 1.6 } as const;

/** The course: once round the paddock with the sun, from the start to the finish. */
export const LOOP: readonly P2[] = [[374.6, -55.4], [368, -56.6], [358, -57.2], [346, -55.8], [335.5, -51.6], [327.6, -44.6], [325.6, -36.6], [330.6, -30], [341, -27.8], [354, -28.2], [367, -29.6], [374.4, -34], [376.8, -40.6]];
export const TRACK = { half: 2.6 } as const;
/** What stands on it, metres along the line. `top`: how high it has to be cleared. */
export type JumpKind = 'logs' | 'rails' | 'wall' | 'brush' | 'oxer' | 'barrels';
export const JUMPS: readonly { kind: JumpKind; at: number; top: number }[] = [
  { kind: 'logs', at: 15, top: 0.66 }, { kind: 'rails', at: 30, top: 0.73 }, { kind: 'brush', at: 44, top: 0.7 }, { kind: 'wall', at: 60, top: 0.62 },
  { kind: 'barrels', at: 78, top: 0.59 }, { kind: 'oxer', at: 94, top: 0.73 }, { kind: 'rails', at: 107, top: 0.73 },
];
/** Half a jump between its stands, and how far the two rails of the oxer stand apart. */
export const HALF = 1.75, OXER = 0.9;
export const BELL = { x: 374.4, z: -49.6, yaw: Math.PI / 2 } as const;

/** Down to the beach on trodden earth, from the gate in the east of the yard to the tying post above the sand. */
export const BRIDLE: readonly P2[] = [[403, -50], [410, -49.6], [419, -47.4], [429, -47.6], [439, -45], [449, -41.6], [459, -41.4], [468, -41], [474.6, -39.6]];
export const BEACH_POST = { x: 477.6, z: -38.4, yaw: 1.25 } as const;

/** The four horses. `box`: whose door is whose. */
export const HORSES = [
  { id: 'chestnut', name: '栗子', coat: 0, box: 0 }, { id: 'grey', name: '海盐', coat: 1, box: 1 },
  { id: 'black', name: '墨团', coat: 2, box: 2 }, { id: 'pinto', name: '云朵', coat: 3, box: 3 },
] as const;

/** Metres outside a rectangle. */
export const beyond = (x: number, z: number, o: { x0: number; x1: number; z0: number; z1: number }): number => Math.hypot(Math.max(0, o.x0 - x, x - o.x1), Math.max(0, o.z0 - z, z - o.z1));
/** Whether a point lies inside a closed line of corners. */
export function within(p: readonly P2[], x: number, z: number): boolean {
  let on = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) on = !on;
  return on;
}

export interface Point { x: number; z: number; /** heading along the line */ dx: number; dz: number; s: number }
/** A smooth line through the corners, a point about every half metre, with the way it runs and how far it is. */
export function along(p: readonly P2[], step = 0.5): Point[] {
  const dense: P2[] = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
    const at = (t: number, k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
    for (let q = 0; q < 40; q++) dense.push([at(q / 40, 0), at(q / 40, 1)]);
  }
  dense.push(p[p.length - 1]);
  const out: Point[] = []; let s = 0, next = 0;
  for (let i = 0; i + 1 < dense.length; i++) {
    const [ax, az] = dense[i], [bx, bz] = dense[i + 1], l = Math.hypot(bx - ax, bz - az) || 1e-6;
    while (next <= s + l) { const t = (next - s) / l; out.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx: (bx - ax) / l, dz: (bz - az) / l, s: next }); next += step; }
    s += l;
  }
  return out;
}
let course: Point[] | null = null, bridle: Point[] | null = null;
export const loopLine = (): Point[] => course ??= along(LOOP);
export const bridleLine = (): Point[] => bridle ??= along(BRIDLE);
/** The nearest point of a line, and how far off it is. */
export function nearest(line: readonly Point[], x: number, z: number): { p: Point; d: number } {
  let p = line[0], d = Infinity;
  for (const q of line) { const e = (q.x - x) ** 2 + (q.z - z) ** 2; if (e < d) { d = e; p = q; } }
  return { p, d: Math.sqrt(d) };
}
/** Where a jump stands: its middle and the heading one comes at it with. */
export function jumpAt(j: { at: number }): { x: number; z: number; yaw: number } { const L = loopLine(), p = L[Math.min(L.length - 1, Math.round(j.at / 0.5))]; return { x: p.x, z: p.z, yaw: Math.atan2(p.dx, p.dz) }; }

/** Meadow kept free of trees: yard, paddock and course with room beside them. */
export function open(x: number, z: number): number {
  return Math.min(beyond(x, z, YARD), beyond(x, z, { x0: 346, x1: 377, z0: -52, z1: -34 }), nearest(loopLine(), x, z).d - 4.2);
}
export const STALLS = HORSES.map((h, i) => ({ ...h, x: [388.25, 390.55, 356, 361][i], z: [-49.58, -49.58, -44, -38][i], yaw: [Math.PI, Math.PI, 1, -2][i] }));
