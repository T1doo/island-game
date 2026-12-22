import { from, to, promoted, type Move, type Position } from './position';

/** How far the other side looks: whole moves deep, for how long at most, and how carelessly it judges (hundredths of a pawn). */
export interface Level { depth: number; ms: number; slip: number }
export const LEVELS: Level[] = [
  { depth: 2, ms: 300, slip: 110 }, { depth: 3, ms: 700, slip: 45 }, { depth: 5, ms: 1100, slip: 14 }, { depth: 9, ms: 2000, slip: 0 },
];

const MATE = 30000, SIZE = 1 << 16, MASK = SIZE - 1;
// what is known about positions met before: [half of the number, move, value, depth and kind]
const keys = new Int32Array(SIZE), best = new Int32Array(SIZE), vals = new Int16Array(SIZE), meta = new Uint8Array(SIZE);
class Late extends Error {}

/** Alpha and beta, deeper and deeper until the time is up. */
export class Search {
  private nodes = 0; private until = 0;
  private killers = new Int32Array(128);
  private history = new Int32Array(1 << 16);

  constructor(private p: Position, private now: () => number = () => performance.now()) {}

  choose(level: Level, random: () => number = Math.random): Move | null {
    const p = this.p, moves = p.legal();
    if (moves.length < 2) return moves[0] ?? null;
    keys.fill(0); this.killers.fill(0); this.history.fill(0);
    this.nodes = 0; this.until = this.now() + level.ms;
    const start = p.past.length, list = moves.map((m) => ({ m, v: 0, slip: (random() - 0.5) * 2 * level.slip })).sort(() => random() - 0.5);
    let pick = list[0].m;
    for (let d = 1; d <= level.depth; d++) {
      let top = -Infinity, now = pick;
      try {
        for (const e of list) {
          p.play(e.m);
          // with slips every move needs its true value, without them only the best one does
          e.v = -this.alphaBeta(d - 1, -MATE * 2, level.slip ? MATE * 2 : -top + 1, 1) + e.slip;
          p.undo();
          if (e.v > top) { top = e.v; now = e.m; }
        }
      } catch (e) {
        if (!(e instanceof Late)) throw e;
        while (p.past.length > start) p.undo();
        if (top > -Infinity) pick = now;               // the best of the last round was looked at first
        break;
      }
      pick = now;
      list.sort((a, b) => b.v - a.v);
      if (Math.abs(top) > MATE - 200) break;
    }
    return pick;
  }

  private order(list: Move[], first: Move, ply: number): void {
    const { cells, worth } = this.p, k = this.killers, h = this.history, w = new Map<Move, number>();
    for (const m of list) {
      const got = Math.abs(cells[to(m)]);
      w.set(m, m === first ? 1e9 : got ? 1e7 + worth[got] * 16 - worth[Math.abs(cells[from(m)])] : promoted(m) ? 1e7 : m === k[ply * 2] || m === k[ply * 2 + 1] ? 9e6 : h[m & 0xffff]);
    }
    list.sort((a, b) => w.get(b)! - w.get(a)!);
  }

  private alphaBeta(depth: number, alpha: number, beta: number, ply: number): number {
    if ((++this.nodes & 511) === 0 && this.now() > this.until) throw new Late();
    const p = this.p, side = p.turn;
    if (p.drawn()) return 0;
    const check = p.checked(side);
    if (check && ply < 24) depth++;
    if (depth <= 0) return this.quiet(alpha, beta, ply);
    const slot = p.h1 & MASK;
    let first = 0;
    if (keys[slot] === p.h2 && p.h2) {
      first = best[slot];
      const kind = meta[slot] & 3, v = vals[slot];
      if (meta[slot] >> 2 >= depth && Math.abs(v) < MATE - 500 && (kind === 0 || (kind === 1 && v >= beta) || (kind === 2 && v <= alpha))) return v;
    }
    const list: Move[] = [];
    p.gen(list);
    this.order(list, first, ply);
    const a0 = alpha;
    let top = -Infinity, pick = 0, n = 0;
    for (const m of list) {
      const quiet = !p.cells[to(m)] && !promoted(m);
      p.play(m);
      if (p.checked(side)) { p.undo(); continue; }
      n++;
      let v: number;
      // late quiet moves are first looked at with less care
      if (n > 5 && depth > 2 && quiet && !check) { v = -this.alphaBeta(depth - 2, -alpha - 1, -alpha, ply + 1); if (v > alpha) v = -this.alphaBeta(depth - 1, -beta, -alpha, ply + 1); }
      else v = -this.alphaBeta(depth - 1, -beta, -alpha, ply + 1);
      p.undo();
      if (v > top) { top = v; pick = m; }
      if (v > alpha) alpha = v;
      if (alpha >= beta) {
        if (quiet && ply < 64) { if (this.killers[ply * 2] !== m) { this.killers[ply * 2 + 1] = this.killers[ply * 2]; this.killers[ply * 2] = m; } this.history[m & 0xffff] += depth * depth; }
        break;
      }
    }
    if (!n) return check || p.stuckLoses ? ply - MATE : 0;
    keys[slot] = p.h2; best[slot] = pick; vals[slot] = Math.max(-32000, Math.min(32000, top)); meta[slot] = Math.min(63, depth) << 2 | (top >= beta ? 1 : top <= a0 ? 2 : 0);
    return top;
  }

  /** Captures only, until nothing hangs any more. */
  private quiet(alpha: number, beta: number, ply: number): number {
    if ((++this.nodes & 511) === 0 && this.now() > this.until) throw new Late();
    const p = this.p, side = p.turn, stand = side ? -p.value : p.value;
    if (stand >= beta || ply > 60) return stand;
    if (stand > alpha) alpha = stand;
    let top = stand;
    const list: Move[] = [];
    p.gen(list, true);
    this.order(list, 0, 63);
    for (const m of list) {
      if (stand + p.worth[Math.abs(p.cells[to(m)])] + 200 < alpha && !promoted(m)) continue;
      p.play(m);
      if (p.checked(side)) { p.undo(); continue; }
      const v = -this.quiet(-beta, -alpha, ply + 1);
      p.undo();
      if (v > top) top = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return top;
  }
}
