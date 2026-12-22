/**
 * The bamboo maze in the western forest: a square of N × N cells round an open court with a gong. One way in; a
 * straight passage out, behind two gates that the gong opens. The plan is the same every time, worked out from a seed.
 */
export const N = 9, CELL = 2.6, MAZE_AT = { x: -225, z: 89 }, WALL = 2.45, THICK = 0.34;
const HALF = N * CELL / 2, LO = 3, HI = 5, OUT_ROW = 4, IN_COL = 0;

/** A stretch of wall one cell long; `along`: it runs along x. */
export interface MazeWall { x: number; z: number; along: boolean }
export interface MazeCell { i: number; j: number; x: number; z: number }

/** Metres outside the maze's square (negative inside). */
export const mazeEdge = (x: number, z: number): number => Math.max(Math.abs(x - MAZE_AT.x), Math.abs(z - MAZE_AT.z)) - HALF;
export const cellAt = (i: number, j: number): MazeCell => ({ i, j, x: MAZE_AT.x - HALF + (i + 0.5) * CELL, z: MAZE_AT.z - HALF + (j + 0.5) * CELL });

const inCourt = (i: number, j: number) => i >= LO && i <= HI && j >= LO && j <= HI, inExit = (i: number, j: number) => j === OUT_ROW && i > HI;

function plan() {
  let a = 90210;
  const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // open[k]: the wall between a cell and its neighbour towards +x (even k) or +z (odd k) is missing
  const open = new Set<number>(), at = (i: number, j: number, z: number) => (j * N + i) * 2 + z;
  const seen = new Set<number>(), free = (i: number, j: number) => i >= 0 && j >= 0 && i < N && j < N && !inCourt(i, j) && !inExit(i, j) && !seen.has(j * N + i);
  // a depth-first walk through all cells of the ring, from the one inside the entrance
  const stack = [[IN_COL, N - 1]];
  seen.add((N - 1) * N + IN_COL);
  while (stack.length) {
    const [i, j] = stack[stack.length - 1], next = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([di, dj]) => free(i + di, j + dj));
    if (!next.length) { stack.pop(); continue; }
    const [di, dj] = next[Math.floor(rnd() * next.length)];
    open.add(at(Math.min(i, i + di), Math.min(j, j + dj), dj ? 1 : 0));
    seen.add((j + dj) * N + i + di); stack.push([i + di, j + dj]);
  }
  for (let i = LO; i <= HI; i++) for (let j = LO; j <= HI; j++) { if (i < HI) open.add(at(i, j, 0)); if (j < HI) open.add(at(i, j, 1)); }
  open.add(at(HI + 1, OUT_ROW, 0)); open.add(at(HI + 2, OUT_ROW, 0));
  const dist = () => {
    const d = new Map<number, number>([[(N - 1) * N + IN_COL, 0]]), q = [[IN_COL, N - 1]];
    for (const [i, j] of q) for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = (j + dj) * N + i + di;
      if (i + di < 0 || j + dj < 0 || i + di >= N || j + dj >= N || d.has(k) || !open.has(at(Math.min(i, i + di), Math.min(j, j + dj), dj ? 1 : 0))) continue;
      d.set(k, d.get(j * N + i)! + 1); q.push([i + di, j + dj]);
    }
    return d;
  };
  // the door of the court: where the walk from the entrance is longest, but not from its last dead end
  const d = dist(), doors: [number, number, number][] = [];
  for (let k = LO; k <= HI; k++) for (const [i, j, wi, wj, z] of [[LO - 1, k, LO - 1, k, 0], [k, LO - 1, k, LO - 1, 1], [k, HI + 1, k, HI, 1]]) doors.push([d.get(j * N + i)!, at(wi, wj, z), j * N + i]);
  doors.sort((p, q) => q[0] - p[0]);
  open.add(doors[1][1]);
  const walls: MazeWall[] = [];
  for (let j = -1; j < N; j++) for (let i = -1; i < N; i++) {
    const c = cellAt(i, j);
    if (j >= 0 && !open.has(at(i, j, 0)) && !(j === OUT_ROW && (i === HI || i === N - 1))) walls.push({ x: c.x + CELL / 2, z: c.z, along: false });
    if (i >= 0 && !(j >= 0 && open.has(at(i, j, 1))) && !(j === N - 1 && i === IN_COL)) walls.push({ x: c.x, z: c.z + CELL / 2, along: true });
  }
  // dead ends, the most out of the way first
  const ways = (i: number, j: number) => (i > 0 && open.has(at(i - 1, j, 0)) ? 1 : 0) + (open.has(at(i, j, 0)) ? 1 : 0) + (j > 0 && open.has(at(i, j - 1, 1)) ? 1 : 0) + (open.has(at(i, j, 1)) ? 1 : 0);
  const ends: (MazeCell & { far: number; yaw: number })[] = [], full = dist();
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (!inCourt(i, j) && !inExit(i, j) && !(i === IN_COL && j === N - 1) && ways(i, j) === 1) {
    const yaw = i > 0 && open.has(at(i - 1, j, 0)) ? -Math.PI / 2 : open.has(at(i, j, 0)) ? Math.PI / 2 : open.has(at(i, j, 1)) ? 0 : Math.PI;
    ends.push({ ...cellAt(i, j), far: full.get(j * N + i) ?? 0, yaw });
  }
  return { walls, ends, steps: doors[1][0] + 1 };
}

export const MAZE_PLAN = plan();
/** Where one goes in (facing -z) and where one comes out (facing +x); the gates stand at the court's end and at the outer end of the passage. */
export const MAZE_IN = { x: cellAt(IN_COL, 0).x, z: MAZE_AT.z + HALF }, MAZE_OUT = { x: MAZE_AT.x + HALF, z: cellAt(0, OUT_ROW).z };
export const MAZE_GATES = [{ x: cellAt(HI, 0).x + CELL / 2, z: MAZE_OUT.z }, MAZE_OUT];
/** Dead ends with a stone panda in them: far from the way in and from each other. */
export const PANDAS = (() => {
  const out: typeof MAZE_PLAN.ends = [];
  for (const e of [...MAZE_PLAN.ends].sort((a, b) => b.far - a.far)) if (out.length < 3 && out.every((o) => Math.hypot(o.x - e.x, o.z - e.z) > 8.5)) out.push(e);
  return out;
})();
