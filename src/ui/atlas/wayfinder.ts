type P2 = [number, number];

/** Metres between two points of a path, how near two paths have to come to be one crossing, and how far the end of a path reaches for the next one. */
const STEP = 4, CROSS = 4.5, REACH = 15;
/** What a metre beside the paths counts for on the sand (lower than `BEACH`), in the woods, in water, for every bit of slope over `EASY`, and where it is a rock face. */
const SAND = 1.2, BEACH = 2.8, ROUGH = 4, WET = 14, STEEP = 14, EASY = 0.45, FACE = 1.1, WALL = 200;
/** The open country between the paths is a grid: its corner, the size of a square and how many there are. Water deeper than `DEEP` is left out. */
const X0 = -624, Z0 = -424, CELL = 8, NX = 152, NZ = 103, GRID = NX * NZ, DEEP = -2.6;
/** The four neighbours a square knows the way to (the other four know it themselves). */
const NEXT = [[1, 0], [0, 1], [1, 1], [-1, 1]] as const;

export interface Walk { /** from the walker to the goal */ pts: P2[]; length: number }

/**
 * Finds the way to a place: along the paths of the island where they lead there, and over beaches and easy ground where none
 * does. The points of the paths and a grid of the land between them form one net. It is measured once from the goal;
 * after that the way from wherever the walker is costs next to nothing.
 */
export class Wayfinder {
  /** points of the paths; in the net they are counted on from GRID */
  private x: number[] = []; private z: number[] = [];
  private to: { n: number; d: number }[][] = [];
  private land = new Uint8Array(GRID);
  /** cost to each of NEXT */
  private edge = new Float32Array(GRID * 4).fill(Infinity);
  /** the points of the paths that lie in a square */
  private within = new Map<number, { n: number; d: number }[]>();
  private dist = new Float64Array(0); private next = new Int32Array(0);
  private job: Generator<void> | null;
  private goal: P2 | null = null;

  constructor(lines: readonly number[][][], private height: (x: number, z: number) => number) { this.job = this.build(lines); }

  /** Knots the net for so many milliseconds; true once it is whole. */
  work(ms: number): boolean {
    for (const t = performance.now(); this.job && performance.now() - t < ms;) if (this.job.next().done) this.job = null;
    return !this.job;
  }

  private *build(lines: readonly number[][][]): Generator<void> {
    const line: number[] = [], isEnd = new Set<number>();
    lines.forEach((pts, k) => {
      const first = this.x.length;
      const add = (x: number, z: number) => { const n = this.x.length; this.x.push(x); this.z.push(z); this.to.push([]); line.push(k); if (n > first) this.join(n - 1, n); };
      add(pts[0][0], pts[0][2]);
      for (let i = 1, run = 0; i < pts.length; i++) {
        const [ax, , az] = pts[i - 1], [bx, , bz] = pts[i], l = Math.hypot(bx - ax, bz - az);
        for (let t = STEP - run; t < l; t += STEP) add(ax + (bx - ax) * t / l, az + (bz - az) * t / l);
        run = (run + l) % STEP;
        if (i === pts.length - 1) add(bx, bz);
      }
      isEnd.add(first).add(this.x.length - 1);
    });
    const n = this.x.length;
    for (let a = 0; a < n; a++) {
      if (a % 60 === 0) yield;
      let best = -1, bd = REACH;
      for (let b = 0; b < n; b++) {
        if (line[a] === line[b]) continue;
        const d = Math.hypot(this.x[a] - this.x[b], this.z[a] - this.z[b]);
        if (d < CROSS && a < b) this.join(a, b);
        if (d < bd) { bd = d; best = b; }
      }
      if (best >= 0 && bd >= CROSS && isEnd.has(a) && this.cross(this.x[a], this.z[a], this.x[best], this.z[best]) < REACH * 3) this.join(a, best);
    }
    for (let c = 0; c < GRID; c++) { if (c % 900 === 0) yield; this.land[c] = this.height(...this.middle(c)) > DEEP ? 1 : 0; }
    for (let c = 0; c < GRID; c++) {
      if (c % 150 === 0) yield;
      if (this.land[c]) NEXT.forEach(([i, j], k) => {
        const o = this.beside(c, i, j);
        if (o >= 0) this.edge[c * 4 + k] = this.cross(...this.middle(c), ...this.middle(o));
      });
    }
    for (let a = 0; a < n; a++) {
      const c = this.square(this.x[a], this.z[a]);
      if (c < 0 || !this.land[c]) continue;
      const list = this.within.get(c) ?? [];
      list.push({ n: GRID + a, d: this.cross(this.x[a], this.z[a], ...this.middle(c)) });
      this.within.set(c, list);
    }
    this.dist = new Float64Array(GRID + n); this.next = new Int32Array(GRID + n);
  }

  private join(a: number, b: number): void {
    const d = Math.hypot(this.x[a] - this.x[b], this.z[a] - this.z[b]);
    this.to[a].push({ n: GRID + b, d }); this.to[b].push({ n: GRID + a, d });
  }

  private middle(c: number): P2 { return [X0 + (c % NX) * CELL, Z0 + Math.floor(c / NX) * CELL]; }
  private square(x: number, z: number): number { const i = Math.round((x - X0) / CELL), j = Math.round((z - Z0) / CELL); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i; }
  private beside(c: number, i: number, j: number): number { const a = (c % NX) + i, b = Math.floor(c / NX) + j, o = b * NX + a; return a < 0 || b < 0 || a >= NX || b >= NZ || !this.land[o] ? -1 : o; }
  private at(n: number): P2 { return n < GRID ? this.middle(n) : [this.x[n - GRID], this.z[n - GRID]]; }

  /** What it costs to walk straight from one point to another where no path is. `limit`: give up beyond it. */
  private cross(ax: number, az: number, bx: number, bz: number, limit = Infinity): number {
    const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / 4)), s = l / n;
    let was = this.height(ax, az), sum = 0;
    for (let i = 1; i <= n && sum < limit; i++) {
      const h = this.height(ax + (bx - ax) * i / n, az + (bz - az) * i / n), slope = Math.abs(Math.max(h, -0.5) - Math.max(was, -0.5)) / (s || 1);
      sum += s * (h < -0.6 ? WET : (h < BEACH ? SAND : ROUGH) + (slope > FACE ? WALL : Math.max(0, slope - EASY) * STEEP));
      was = h;
    }
    return sum;
  }

  /** The points of the net round a place: the squares about it and the paths close by. */
  private round(x: number, z: number, found: (n: number, cost: number) => void): void {
    const c = this.square(x, z);
    if (c >= 0) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const o = this.beside(c, i, j); if (o >= 0) found(o, this.cross(x, z, ...this.middle(o))); }
    for (let i = 0; i < this.x.length; i++) if (Math.hypot(this.x[i] - x, this.z[i] - z) < 24) found(GRID + i, this.cross(x, z, this.x[i], this.z[i]));
  }

  /** Measures the whole net from the goal. */
  aim(x: number, z: number): void {
    const { dist, next } = this, heap: number[] = [], cost: number[] = [];
    this.goal = [x, z];
    dist.fill(Infinity); next.fill(-1);
    const put = (n: number, d: number, from: number) => {
      if (d >= dist[n]) return;
      dist[n] = d; next[n] = from;
      let i = heap.length;
      for (heap.push(n), cost.push(d); i > 0;) { const u = (i - 1) >> 1; if (cost[u] <= d) break; heap[i] = heap[u]; cost[i] = cost[u]; i = u; }
      heap[i] = n; cost[i] = d;
    };
    this.round(x, z, (n, d) => put(n, d, -1));
    while (heap.length) {
      const a = heap[0], d = cost[0], n = heap.pop()!, c = cost.pop()!, size = heap.length;
      if (size) {
        let i = 0;
        for (;;) { let u = 2 * i + 1; if (u >= size) break; if (u + 1 < size && cost[u + 1] < cost[u]) u++; if (cost[u] >= c) break; heap[i] = heap[u]; cost[i] = cost[u]; i = u; }
        heap[i] = n; cost[i] = c;
      }
      if (d > dist[a]) continue;
      if (a >= GRID) {
        for (const e of this.to[a - GRID]) put(e.n, d + e.d, a);
        const q = this.square(this.x[a - GRID], this.z[a - GRID]), own = this.within.get(q)?.find((e) => e.n === a);
        if (own) put(q, d + own.d, a);
        continue;
      }
      NEXT.forEach(([i, j], k) => {
        const o = this.beside(a, i, j), back = this.beside(a, -i, -j);
        if (o >= 0) put(o, d + this.edge[a * 4 + k], a);
        if (back >= 0) put(back, d + this.edge[back * 4 + k], a);
      });
      for (const e of this.within.get(a) ?? []) put(e.n, d + e.d, a);
    }
  }

  /** The way from (x, z) to the goal, or null where only a straight line can say it: over the open sea. */
  from(x: number, z: number): Walk | null {
    if (!this.goal) return null;
    const { dist, next, goal } = this;
    let best = Infinity, at = -1;
    this.round(x, z, (n, d) => { if (dist[n] + d < best) { best = dist[n] + d; at = n; } });
    if (at < 0) return null;
    if (Math.hypot(goal[0] - x, goal[1] - z) < 60 && this.cross(x, z, ...goal) <= best) return { pts: [[x, z], goal], length: Math.hypot(goal[0] - x, goal[1] - z) };
    const chain: { p: P2; left: number; open: boolean }[] = [{ p: [x, z], left: best, open: true }];
    for (let n = at; n >= 0; n = next[n]) chain.push({ p: this.at(n), left: dist[n], open: n < GRID });
    chain.push({ p: goal, left: 0, open: true });
    // over open country it goes straight for as far as that is no worse than from square to square
    const pts: P2[] = [chain[0].p];
    for (let i = 0; i < chain.length - 1;) {
      let j = i + 1;
      for (let k = i + 2; k < chain.length && k < i + 16 && chain[k - 1].open; k++) if (this.cross(...chain[i].p, ...chain[k].p) <= (chain[i].left - chain[k].left) * 1.03 + 1) j = k;
      pts.push(chain[j].p); i = j;
    }
    let length = 0;
    for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return { pts, length };
  }
}

/** The point `ahead` metres along the way. */
export function along(w: Walk, ahead: number): P2 {
  for (let i = 1; i < w.pts.length; i++) {
    const [ax, az] = w.pts[i - 1], [bx, bz] = w.pts[i], l = Math.hypot(bx - ax, bz - az);
    if (l >= ahead) return [ax + (bx - ax) * ahead / l, az + (bz - az) * ahead / l];
    ahead -= l;
  }
  return w.pts[w.pts.length - 1];
}
