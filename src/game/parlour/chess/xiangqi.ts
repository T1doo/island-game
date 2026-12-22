import { move, from, to, Position, zobrist, type End, type Move, type Side } from './position';

export const GENERAL = 1, ADVISOR = 2, ELEPHANT = 3, HORSE = 4, CHARIOT = 5, CANNON = 6, SOLDIER = 7;
const WORTH = [0, 20000, 120, 120, 280, 600, 300, 60];
const FILES = 9, RANKS = 10, N = FILES * RANKS;
const X = (c: number): number => c % FILES, Y = (c: number): number => (c / FILES) | 0;
const on = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < FILES && y < RANKS;
/** the palace of the side that owns this rank */
const palace = (x: number, y: number): boolean => x > 2 && x < 6 && (y < 3 || y > 6);
const mid = (x: number): number => 4 - Math.abs(x - 4);

/** How well a kind stands on file x and its own rank y (0: its base line). */
function place(k: number, x: number, y: number): number {
  switch (k) {
    case GENERAL: return y ? -12 * y : x === 4 ? 0 : -4;
    case ADVISOR: return x === 4 ? 6 : 0;
    case ELEPHANT: return x === 4 ? 8 : x === 0 || x === 8 ? -8 : 0;
    case HORSE: return (y === 0 ? -14 : Math.min(y, 7) * 5) + mid(x) * 5 - (y > 8 ? 12 : 0) - (x === 0 || x === 8 ? 8 : 0);
    case CHARIOT: return (y === 0 ? -10 : y > 4 ? 14 : 6) + mid(x) * 3;
    case CANNON: return (x === 4 ? 12 : 0) + (y === 2 ? 4 : y > 7 ? 10 : 0) + mid(x);
    default: return y < 5 ? (y === 4 ? 6 : 0) + (x === 4 ? 6 : 0) : y === 9 ? 10 : 50 + mid(x) * 9 + (y - 5) * 9;
  }
}
const TABLE = [1, 2, 3, 4, 5, 6, 7].map((k) => Array.from({ length: N }, (_, c) => WORTH[k] + place(k, X(c), Y(c))));
const Z = zobrist(14 * N, 88172645);
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const RAYS = Array.from({ length: N }, (_, c) => DIRS.map(([dx, dy]) => { const r: number[] = []; for (let x = X(c) + dx, y = Y(c) + dy; on(x, y); x += dx, y += dy) r.push(y * FILES + x); return r; }));
/** a horse: where to, and the cell that must be free for it; the other way round, which leg guards a cell it could be taken on */
const JUMPS = Array.from({ length: N }, (_, c) => DIRS.flatMap(([dx, dy]) => [1, -1].map((s) => [X(c) + dx * 2 + dy * s, Y(c) + dy * 2 + dx * s, X(c) + dx, Y(c) + dy])).filter(([x, y]) => on(x, y)).map(([x, y, a, b]) => [y * FILES + x, b * FILES + a]));
const FEARS = Array.from({ length: N }, (_, c) => { const out: number[][] = []; for (let a = 0; a < N; a++) for (const [t, leg] of JUMPS[a]) if (t === c) out.push([a, leg]); return out; });
const SLANTS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const GUARDS = Array.from({ length: N }, (_, c) => SLANTS.map(([dx, dy]) => [X(c) + dx, Y(c) + dy]).filter(([x, y]) => on(x, y) && palace(x, y)).map(([x, y]) => y * FILES + x));
const STRIDES = Array.from({ length: N }, (_, c) => SLANTS.map(([dx, dy]) => [X(c) + dx * 2, Y(c) + dy * 2, X(c) + dx, Y(c) + dy]).filter(([x, y]) => on(x, y) && (y < 5) === (Y(c) < 5)).map(([x, y, a, b]) => [y * FILES + x, b * FILES + a]));
const STEPS = Array.from({ length: N }, (_, c) => DIRS.map(([dx, dy]) => [X(c) + dx, Y(c) + dy]).filter(([x, y]) => on(x, y) && palace(x, y)).map(([x, y]) => y * FILES + x));
const FIRST = [CHARIOT, HORSE, ELEPHANT, ADVISOR, GENERAL, ADVISOR, ELEPHANT, HORSE, CHARIOT];

interface Was { got: number; value: number; h1: number; h2: number; still: number }

/** Chinese chess with all its rules. Cell = rank * 9 + file; Red is side 0 and holds ranks 0 to 4. */
export class Xiangqi extends Position {
  readonly cells = new Int8Array(N);
  readonly worth = WORTH;
  readonly stuckLoses = true;
  private generals = [4, 85];
  private still = 0;
  private was: Was[] = [];

  constructor() { super(); this.reset(); }

  reset(): void {
    const c = this.cells;
    c.fill(0);
    FIRST.forEach((k, f) => { c[f] = k; c[81 + f] = -k; });
    for (const f of [1, 7]) { c[18 + f] = CANNON; c[63 + f] = -CANNON; }
    for (let f = 0; f < 9; f += 2) { c[27 + f] = SOLDIER; c[54 + f] = -SOLDIER; }
    this.turn = 0;
    this.sum();
  }

  /** Any position, as FEN writes it: Black's base line first. */
  set(fen: string): this {
    const [board, turn] = fen.split(' ');
    this.cells.fill(0);
    board.split('/').forEach((row, i) => { let f = 0; for (const ch of row) { if (ch > '0' && ch <= '9') { f += +ch; continue; } const k = ' kabnrcp'.indexOf(ch.toLowerCase()); this.cells[(9 - i) * FILES + f++] = ch === ch.toLowerCase() ? -k : k; } });
    this.turn = turn === 'b' ? 1 : 0;
    this.sum();
    return this;
  }

  private sum(): void {
    this.value = this.h1 = this.h2 = this.still = 0; this.past.length = this.was.length = 0;
    this.cells.forEach((v, c) => { if (v) { this.put(c, v, 1); if (Math.abs(v) === GENERAL) this.generals[v < 0 ? 1 : 0] = c; } });
  }
  private put(c: number, v: number, s: number): void {
    const k = Math.abs(v), side = v < 0 ? 1 : 0, i = ((k - 1 + side * 7) * N + c) * 2;
    this.value += (side ? -s : s) * TABLE[k - 1][side ? N - 1 - c : c]; this.h1 ^= Z[i]; this.h2 ^= Z[i + 1];
  }

  gen(out: Move[], capturesOnly = false): void {
    const { cells, turn } = this, s = turn ? -1 : 1;
    const go = (a: number, b: number) => { const o = cells[b] * s; if (o < 0 || (!o && !capturesOnly)) out.push(move(a, b)); };
    for (let c = 0; c < N; c++) {
      const v = cells[c] * s;
      if (v <= 0) continue;
      if (v === GENERAL) for (const t of STEPS[c]) go(c, t);
      else if (v === ADVISOR) for (const t of GUARDS[c]) go(c, t);
      else if (v === ELEPHANT) { for (const [t, eye] of STRIDES[c]) if (!cells[eye]) go(c, t); }
      else if (v === HORSE) { for (const [t, leg] of JUMPS[c]) if (!cells[leg]) go(c, t); }
      else if (v === SOLDIER) {
        const x = X(c), y = Y(c) + s;
        if (y >= 0 && y < RANKS) go(c, y * FILES + x);
        if (turn ? Y(c) < 5 : Y(c) > 4) { if (x > 0) go(c, c - 1); if (x < 8) go(c, c + 1); }
      } else for (const ray of RAYS[c]) {
        let screen = false;
        for (const t of ray) {
          const o = cells[t] * s;
          if (!screen) { if (!o) { if (!capturesOnly) out.push(move(c, t)); continue; } if (v === CANNON) { screen = true; continue; } if (o < 0) out.push(move(c, t)); break; }
          if (o) { if (o < 0) out.push(move(c, t)); break; }
        }
      }
    }
  }

  checked(side: Side): boolean {
    const { cells } = this, c = this.generals[side], e = side ? 1 : -1;
    for (let i = 0; i < 4; i++) {
      let n = 0;
      for (const t of RAYS[c][i]) {
        const v = cells[t] * e;
        if (!v) continue;
        if (n === 0 && (v === CHARIOT || (v === GENERAL && i % 2 === 1))) return true;             // the two generals may not face each other
        if (n === 1) { if (v === CANNON) return true; break; }
        n++;
      }
    }
    for (const [a, leg] of FEARS[c]) if (cells[a] === e * HORSE && !cells[leg]) return true;
    const x = X(c), ahead = c - e * FILES;
    return (x > 0 && cells[c - 1] === e * SOLDIER) || (x < 8 && cells[c + 1] === e * SOLDIER) || (ahead >= 0 && ahead < N && cells[ahead] === e * SOLDIER);
  }

  play(m: Move): void {
    const { cells } = this, a = from(m), b = to(m), v = cells[a], got = cells[b];
    this.was.push({ got, value: this.value, h1: this.h1, h2: this.h2, still: this.still });
    this.past.push(m);
    if (got) this.put(b, got, -1);
    this.put(a, v, -1); this.put(b, v, 1);
    cells[a] = 0; cells[b] = v;
    if (Math.abs(v) === GENERAL) this.generals[this.turn] = b;
    this.still = got ? 0 : this.still + 1;
    this.turn = (1 - this.turn) as Side;
    this.h1 ^= 0x5bd1e995; this.h2 ^= 0x1b873593;
  }

  undo(): void {
    const m = this.past.pop()!, w = this.was.pop()!, { cells } = this, a = from(m), b = to(m), v = cells[b];
    this.turn = (1 - this.turn) as Side;
    cells[a] = v; cells[b] = w.got;
    if (Math.abs(v) === GENERAL) this.generals[this.turn] = a;
    this.value = w.value; this.h1 = w.h1; this.h2 = w.h2; this.still = w.still;
  }

  get taken(): number { return this.was.length ? this.was[this.was.length - 1].got : 0; }

  private seen(): number { let n = 1; for (let i = this.was.length - 2, k = this.still; i >= 0 && k > 1; i -= 2, k -= 2) if (this.was[i].h1 === this.h1 && this.was[i].h2 === this.h2) n++; return n; }
  drawn(): boolean { return this.still >= 120 || (this.still > 3 && this.seen() > 1); }

  /** Who has given check with every one of the last moves of a repetition: that is not allowed. */
  private nagging(): Side | -1 {
    const back: Move[] = [], all = [true, true];
    for (let i = 0; i < 8 && this.past.length; i++) { const side = (1 - this.turn) as Side; if (!this.checked(this.turn)) all[side] = false; back.push(this.past[this.past.length - 1]); this.undo(); }
    while (back.length) this.play(back.pop()!);
    return all[0] === all[1] ? -1 : all[0] ? 0 : 1;
  }

  end(): End | null {
    if (!this.legal().length) return { winner: (1 - this.turn) as Side, why: this.checked(this.turn) ? '将死' : '困毙' };
    if (this.still >= 120) return { winner: -1, why: '六十回合没有吃子，和棋' };
    if (this.seen() >= 3) { const n = this.nagging(); return n < 0 ? { winner: -1, why: '局面重复三次，和棋' } : { winner: (1 - n) as Side, why: '长将判负' }; }
    if (!this.cells.some((v) => Math.abs(v) > ELEPHANT)) return { winner: -1, why: '双方都没有能进攻的棋子，和棋' };
    return null;
  }
}
