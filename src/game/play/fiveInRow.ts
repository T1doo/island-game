/** The rules of five in a row on a 15 × 15 board, and an opponent. Nothing here knows about the island. */
export const SIZE = 15;
export type Side = 1 | 2;

const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]] as const;
/** All 572 lines of five cells, and for every cell the lines that run through it. */
const LINES: number[][] = [], THROUGH: number[][] = Array.from({ length: SIZE * SIZE }, () => []);
for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) for (const [dx, dy] of DIRS) {
  const ex = x + dx * 4, ey = y + dy * 4;
  if (ex >= SIZE || ey >= SIZE || ey < 0) continue;
  const line = [0, 1, 2, 3, 4].map((k) => (y + dy * k) * SIZE + x + dx * k);
  for (const c of line) THROUGH[c].push(LINES.length);
  LINES.push(line);
}
/** What a stone is worth in a line that already holds this many of one's own, or of the other side's (stopping them). */
const OWN = [7, 35, 800, 15000, 800000], STOP = [0, 15, 400, 1800, 100000];

export class Board {
  readonly cells = new Uint8Array(SIZE * SIZE);
  readonly moves: number[] = [];

  clear(): void { this.cells.fill(0); this.moves.length = 0; }
  free(c: number): boolean { return c >= 0 && c < this.cells.length && this.cells[c] === 0; }
  play(c: number, side: Side): void { this.cells[c] = side; this.moves.push(c); }
  undo(): number { const c = this.moves.pop()!; this.cells[c] = 0; return c; }
  get full(): boolean { return this.moves.length === this.cells.length; }

  /** The five (or more) stones in a row that run through this cell, or null. */
  five(c: number): number[] | null {
    const side = this.cells[c], x = c % SIZE, y = (c / SIZE) | 0;
    if (!side) return null;
    for (const [dx, dy] of DIRS) {
      const run = [c];
      for (const s of [1, -1]) {
        for (let k = 1; ; k++) {
          const nx = x + dx * k * s, ny = y + dy * k * s;
          if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE || this.cells[ny * SIZE + nx] !== side) break;
          run.push(ny * SIZE + nx);
        }
      }
      if (run.length >= 5) return run.sort((a, b) => a - b);
    }
    return null;
  }

  /** How good a free cell is for `side`. */
  worth(c: number, side: Side): number {
    let sum = 0;
    for (const l of THROUGH[c]) {
      let own = 0, other = 0;
      for (const k of LINES[l]) { const v = this.cells[k]; if (v === side) own++; else if (v) other++; }
      if (!other) sum += OWN[own]; else if (!own) sum += STOP[other];
    }
    return sum;
  }

  /** The free cells near the stones, best first. */
  private ranked(side: Side, n: number): { c: number; w: number }[] {
    const out: { c: number; w: number }[] = [];
    for (let c = 0; c < this.cells.length; c++) {
      if (this.cells[c]) continue;
      const x = c % SIZE, y = (c / SIZE) | 0;
      let near = false;
      for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < SIZE && ny < SIZE && this.cells[ny * SIZE + nx]) { near = true; break; }
      }
      if (near) out.push({ c, w: this.worth(c, side) + (7 - Math.max(Math.abs(x - 7), Math.abs(y - 7))) });
    }
    return out.sort((a, b) => b.w - a.w).slice(0, n);
  }

  /**
   * The opponent's move. `level` 0 plays carelessly, 1 plainly, 2 also weighs the answers to its best moves.
   * It never misses a five of its own, and from level 1 on never one of the other side.
   */
  choose(side: Side, level: number, rnd: () => number = Math.random): number {
    if (!this.moves.length) return 7 * SIZE + 7;
    const best = this.ranked(side, 12), other = (3 - side) as Side;
    if (!best.length) return this.cells.indexOf(0);
    if (best[0].w >= 100000) { if (best[0].w >= 800000 || level > 0 || rnd() < 0.85) return best[0].c; }
    if (level === 0) {
      // an open three is overlooked now and then, and the choice between fair moves is a whim
      const some = best.slice(0, 4);
      return some[Math.min(some.length - 1, Math.floor(rnd() * rnd() * 5))].c;
    }
    if (level === 1) { const top = best.filter((b) => b.w > best[0].w * 0.93); return top[Math.floor(rnd() * top.length)].c; }
    let pick = best[0].c, top = -Infinity;
    for (const b of best.slice(0, 8)) {
      this.play(b.c, side);
      const answer = this.ranked(other, 1)[0];
      let score = b.w - (answer ? answer.w * 0.9 : 0);
      if (answer) {      // and what is left for this side after that answer
        this.play(answer.c, other);
        const then = this.ranked(side, 1)[0];
        if (then) score += then.w * 0.75;
        this.undo();
      }
      this.undo();
      if (score > top) { top = score; pick = b.c; }
    }
    return pick;
  }
}
