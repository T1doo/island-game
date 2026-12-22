/**
 * The lower river, from the raft landing under the forest to the sea, as numbers: where its bends, pools and steps are and
 * what stands in it. Streams.ts digs the bed from this, Waterworks.ts draws the water over it, World.ts asks it how high
 * the water stands, and the raft rides along it.
 */

/** A point of a water course: x, level, z, width. */
type Pt = number[];

/** The stretch that is laid anew, in metres along the baked river; above and below it nothing changes. */
export const NEW_BED = { from: 196, to: 432, /** from here on every metre counts */ rapids: 380 };
/** Level of the water: it glides down to the rapids, goes over four steps with a pool below each, and runs out over the beach. */
const LEVELS: readonly [number, number][] = [
  [196, 10.08], [212, 9.86], [217, 9.62], [223, 9.12], [230, 8.86], [262, 8.44], [300, 7.93], [340, 7.44], [372, 7.05], [386, 6.4],
  [387, 6.3], [390, 5.3], [398, 4.95], [401, 3.95], [409.5, 3.75], [412.5, 2.85], [421, 2.72], [424, 1.96], [432, 1.6],
];
/** The steps of the rapids: from and to. */
const STEPS: readonly [number, number][] = [[387, 390], [398, 401], [409.5, 412.5], [421, 424]];

const ease = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const level = (a: number): number => { let k = 1; while (k < LEVELS.length - 1 && LEVELS[k][0] < a) k++; const [p, u] = LEVELS[k - 1], [q, v] = LEVELS[k]; return u + (v - u) * Math.min(1, Math.max(0, (a - p) / (q - p))); };
/** How far the river swings out to the side at `a` metres: three bends, none like the other. */
const swing = (a: number): number => {
  const e = ease(212, 232, a) * (1 - ease(362, 384, a)), t = (a - 214) / 56 + 0.09 * Math.sin((a - 214) / 31);
  return e * (5.6 + 1.3 * Math.sin(a / 23 + 1)) * Math.sin(t * Math.PI * 2);
};
/** Wide and deep in the bends, drawn together between them and where it goes over a step. */
const width = (a: number): number => {
  const bend = Math.abs(swing(a)) / 6.6, step = Math.max(0, ...STEPS.map(([p, q]) => ease(p - 2.5, p + 0.5, a) * (1 - ease(q, q + 3, a))));
  return 6.3 + 2.7 * bend * bend + 0.9 * ease(378, 386, a) * (1 - ease(424, 432, a)) - 1.5 * step;
};

export interface Bend { /** first and last point of the new bed */ from: number; to: number; /** the river as it was in between, to be filled up */ old: Pt[]; /** -1..1: which side of the bed is worn deeper */ lean: number[]; deep: number[] }

/** Lays the new course into the baked one (points one metre apart). The points keep their numbers. */
export function bendRiver(was: readonly Pt[]): { line: Pt[]; bend: Bend } {
  const line = was.map((p) => [...p]), old: Pt[] = [], lean = was.map(() => 0), deep = was.map(() => 0.9), { from, to } = NEW_BED;
  for (let i = from; i <= to; i++) {
    const a = was[Math.max(0, i - 4)], b = was[Math.min(was.length - 1, i + 4)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, o = swing(i);
    old.push([...was[i]]);
    line[i] = [was[i][0] - (b[2] - a[2]) / l * o, level(i), was[i][2] + (b[0] - a[0]) / l * o, width(i) + (was[i][3] - width(i)) * (1 - ease(from, from + 8, i) * (1 - ease(to - 5, to, i)))];
    lean[i] = Math.max(-1, Math.min(1, o / 5.5)); deep[i] = 0.92 + 0.42 * lean[i] * lean[i];
  }
  return { line, bend: { from, to, old, lean, deep } };
}

/** One place on the river: its middle, the way it runs, half the width of the water, and how steeply it falls. */
export interface Reach { s: number; x: number; y: number; z: number; dx: number; dz: number; half: number; fall: number; /** how it turns, radians a metre (positive: to the left of somebody going down) */ turn: number }
const STEP = 0.5;
/** From the top of the new bed to where the sea begins: a table with one row every half metre. */
export class River {
  readonly rows: Reach[] = [];
  readonly length: number;
  private near: Int16Array;
  private box = { x: 0, z: 0, w: 0, h: 0 };

  constructor(line: readonly Pt[], ground: (x: number, z: number) => number) {
    // the same curve that Waterworks draws, from the raft landing on
    const start = line.reduce((k, p, i) => Math.abs(p[2] - 76) < Math.abs(line[k][2] - 76) && p[2] < 90 ? i : k, 0), pts = line.slice(start).filter((p) => p[2] < 317), raw: number[][] = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
      for (let q = 0; q < 8; q++) { const t = q / 8; raw.push(b.map((v, k) => k === 1 ? v + (c[1] - v) * t : 0.5 * (2 * v + (c[k] - a[k]) * t + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * t * t + (3 * v - a[k] - 3 * c[k] + d[k]) * t * t * t))); }
    }
    let walked = 0, next = 0;
    for (let i = 1; i < raw.length; i++) {
      const a = raw[i - 1], b = raw[i], l = Math.hypot(b[0] - a[0], b[2] - a[2]);
      while (next <= walked + l) { const t = (next - walked) / (l || 1), v = a.map((u, k) => u + (b[k] - u) * t); this.rows.push({ s: next, x: v[0], y: v[1], z: v[2], half: v[3] / 2, dx: 0, dz: 1, fall: 0, turn: 0 }); next += STEP; }
      walked += l;
    }
    const R = this.rows, n = R.length, y = R.map((r) => r.y);
    this.length = (n - 1) * STEP;
    for (let i = 0; i < n; i++) {
      let sum = 0, all = 0;
      for (let k = -2; k <= 2; k++) { const w = 3 - Math.abs(k); sum += y[Math.min(n - 1, Math.max(0, i + k))] * w; all += w; }
      const a = R[Math.max(0, i - 2)], b = R[Math.min(n - 1, i + 2)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      R[i].y = sum / all + 0.05; R[i].dx = (b.x - a.x) / l; R[i].dz = (b.z - a.z) / l;
    }
    for (let i = 0; i < n; i++) {
      const a = R[Math.max(0, i - 2)], b = R[Math.min(n - 1, i + 2)], l = (b.s - a.s) || 1;
      R[i].fall = Math.max(0, (a.y - b.y) / l);
      const p = R[Math.max(0, i - 4)], q = R[Math.min(n - 1, i + 4)];
      R[i].turn = Math.atan2(p.dz * q.dx - p.dx * q.dz, p.dx * q.dx + p.dz * q.dz) / ((q.s - p.s) || 1);
    }
    // which row is nearest to every square metre beside the water
    const xs = R.map((r) => r.x), zs = R.map((r) => r.z), b = this.box;
    b.x = Math.floor(Math.min(...xs)) - 12; b.z = Math.floor(Math.min(...zs)) - 12; b.w = Math.ceil(Math.max(...xs)) + 13 - b.x; b.h = Math.ceil(Math.max(...zs)) + 13 - b.z;
    this.near = new Int16Array(b.w * b.h).fill(-1);
    const best = new Float32Array(b.w * b.h).fill(1e9);
    R.forEach((r, i) => {
      const reach = Math.ceil(r.half + 3);
      for (let q = -reach; q <= reach; q++) for (let p = -reach; p <= reach; p++) {
        const cx = Math.floor(r.x - b.x) + p, cz = Math.floor(r.z - b.z) + q;
        if (cx < 0 || cz < 0 || cx >= b.w || cz >= b.h) continue;
        const k = cz * b.w + cx, d = (cx + 0.5 + b.x - r.x) ** 2 + (cz + 0.5 + b.z - r.z) ** 2;
        if (d < best[k]) { best[k] = d; this.near[k] = i; }
      }
    });
    this.wet = (x, z) => { const q = this.find(x, z); return !!q && Math.abs(q.off) < q.row.half + 1.2 && q.level > ground(x, z); };
  }

  get bounds(): { minX: number; maxX: number; minZ: number; maxZ: number } { const b = this.box; return { minX: b.x, maxX: b.x + b.w, minZ: b.z, maxZ: b.z + b.h }; }
  /** Does water stand over the ground here? */
  readonly wet: (x: number, z: number) => boolean;

  at(s: number, out: Reach = { s: 0, x: 0, y: 0, z: 0, dx: 0, dz: 1, half: 3, fall: 0, turn: 0 }): Reach {
    const f = Math.min(this.rows.length - 1.001, Math.max(0, s / STEP)), i = Math.floor(f), t = f - i, a = this.rows[i], b = this.rows[i + 1];
    for (const k of ['x', 'y', 'z', 'dx', 'dz', 'half', 'fall', 'turn'] as const) out[k] = a[k] + (b[k] - a[k]) * t;
    const l = Math.hypot(out.dx, out.dz) || 1; out.dx /= l; out.dz /= l; out.s = f * STEP;
    return out;
  }

  /** Where a point lies: metres down the river, metres to the right of its middle, and the level there. Null away from it. */
  find(x: number, z: number): { s: number; off: number; level: number; row: Reach } | null {
    const b = this.box, cx = Math.floor(x - b.x), cz = Math.floor(z - b.z);
    if (cx < 0 || cz < 0 || cx >= b.w || cz >= b.h) return null;
    const i = this.near[cz * b.w + cx];
    if (i < 0) return null;
    const r = this.rows[i], along = (x - r.x) * r.dx + (z - r.z) * r.dz, n = this.rows[Math.max(0, Math.min(this.rows.length - 1, i + Math.sign(along)))];
    return { s: r.s + along, off: (z - r.z) * r.dx - (x - r.x) * r.dz, level: r.y + (n.y - r.y) * Math.min(1, Math.abs(along) / STEP), row: r };
  }

  /** The point `off` metres to the right of the middle. */
  beside(s: number, off: number): { x: number; z: number; y: number; yaw: number } { const r = this.at(s); return { x: r.x - r.dz * off, z: r.z + r.dx * off, y: r.y, yaw: Math.atan2(r.dx, r.dz) }; }
}
