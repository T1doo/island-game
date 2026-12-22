import { move, from, to, promoted, Position, zobrist, type End, type Move, type Side } from './position';

export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
const WORTH = [0, 100, 320, 330, 500, 900, 20000];
/** Where each kind stands well, as seen by side 0 with its own first rank at the bottom. */
const PLACE = [
  [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
];
const Z = zobrist(14 * 64 + 16 + 65, 20261222);
const at = (kind: number, side: Side, c: number): number => (WORTH[kind] + PLACE[kind - 1][side ? c : c ^ 56]) * (side ? -1 : 1);
const HOPS: readonly (readonly number[][])[] = [[[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]], [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]];
/** cells a knight, a king reaches from each cell */
const REACH = HOPS.map((hops) => Array.from({ length: 64 }, (_, c) => hops.map(([x, y]) => [(c & 7) + x, (c >> 3) + y]).filter(([x, y]) => x >= 0 && y >= 0 && x < 8 && y < 8).map(([x, y]) => y * 8 + x)));
/** the rays from each cell: four straight ones, then four slanting ones */
const RAYS = Array.from({ length: 64 }, (_, c) => HOPS[1].map(([dx, dy]) => { const r: number[] = []; for (let x = (c & 7) + dx, y = (c >> 3) + dy; x >= 0 && y >= 0 && x < 8 && y < 8; x += dx, y += dy) r.push(y * 8 + x); return r; }));
/** what stays of the right to castle when a piece leaves or reaches a cell */
const KEEP = new Uint8Array(64).fill(15); KEEP[0] = 13; KEEP[7] = 14; KEEP[4] = 12; KEEP[56] = 7; KEEP[63] = 11; KEEP[60] = 3;
const FIRST = [ROOK, KNIGHT, BISHOP, QUEEN, KING, BISHOP, KNIGHT, ROOK];

interface Was { got: number; where: number; castle: number; passant: number; still: number; value: number; h1: number; h2: number }

/** Chess with all its rules. Cell = rank * 8 + file; White is side 0 and begins on ranks 0 and 1. */
export class Chess extends Position {
  readonly cells = new Int8Array(64);
  readonly worth = WORTH;
  readonly stuckLoses = false;
  /** 1, 2: White may castle short, long; 4, 8: Black */
  private castle = 15;
  /** the cell a pawn has just jumped over, or 64 */
  private passant = 64;
  private still = 0;
  private kings = [4, 60];
  private was: Was[] = [];

  constructor() { super(); this.reset(); }

  reset(): void {
    this.cells.fill(0);
    FIRST.forEach((k, f) => { this.cells[f] = k; this.cells[8 + f] = PAWN; this.cells[48 + f] = -PAWN; this.cells[56 + f] = -k; });
    this.castle = 15; this.passant = 64; this.still = 0; this.turn = 0;
    this.sum();
  }

  /** Any position: the board as FEN writes it, whose turn, castling and the cell jumped over. */
  set(fen: string): this {
    const [board, turn, castle = '-', passant = '-'] = fen.split(' ');
    this.cells.fill(0);
    board.split('/').forEach((row, i) => { let f = 0; for (const ch of row) { if (ch > '0' && ch < '9') { f += +ch; continue; } const k = ' pnbrqk'.indexOf(ch.toLowerCase()); this.cells[(7 - i) * 8 + f++] = ch === ch.toLowerCase() ? -k : k; } });
    this.turn = turn === 'b' ? 1 : 0;
    this.castle = [...'KQkq'].reduce((s, ch, i) => s | (castle.includes(ch) ? 1 << i : 0), 0);
    this.passant = passant === '-' ? 64 : passant.charCodeAt(0) - 97 + (+passant[1] - 1) * 8;
    this.still = 0;
    this.sum();
    return this;
  }

  private sum(): void {
    this.value = this.h1 = this.h2 = 0; this.past.length = this.was.length = 0;
    this.cells.forEach((v, c) => { if (v) { this.put(c, v); if (Math.abs(v) === KING) this.kings[v < 0 ? 1 : 0] = c; } });
    this.rights();
  }

  /** Count a piece in (or, with the same call, out of) the number of the position, and in its worth. */
  private put(c: number, v: number, s = 1): void {
    const k = Math.abs(v), side: Side = v < 0 ? 1 : 0, i = ((k - 1 + side * 6) * 64 + c) * 2;
    this.value += s * at(k, side, c); this.h1 ^= Z[i]; this.h2 ^= Z[i + 1];
  }
  private rights(): void { const a = (14 * 64 + this.castle) * 2, b = (14 * 64 + 16 + this.passant) * 2; this.h1 ^= Z[a] ^ Z[b]; this.h2 ^= Z[a + 1] ^ Z[b + 1]; }

  gen(out: Move[], capturesOnly = false): void {
    const { cells, turn } = this, s = turn ? -1 : 1;
    for (let c = 0; c < 64; c++) {
      const v = cells[c] * s;
      if (v <= 0) continue;
      if (v === PAWN) {
        const f = c & 7, r = c >> 3, last = r === (turn ? 1 : 6), up = c + 8 * s;
        const push = (t: number) => { if (last) for (const q of [QUEEN, KNIGHT, ROOK, BISHOP]) out.push(move(c, t, q)); else out.push(move(c, t)); };
        if (!cells[up] && (!capturesOnly || last)) { push(up); if (r === (turn ? 6 : 1) && !cells[up + 8 * s] && !capturesOnly) out.push(move(c, up + 8 * s)); }
        if (f > 0 && (cells[up - 1] * s < 0 || up - 1 === this.passant)) push(up - 1);
        if (f < 7 && (cells[up + 1] * s < 0 || up + 1 === this.passant)) push(up + 1);
      } else if (v === KNIGHT || v === KING) {
        for (const t of REACH[v === KING ? 1 : 0][c]) { const o = cells[t] * s; if (o < 0 || (o === 0 && !capturesOnly)) out.push(move(c, t)); }
        if (v === KING && !capturesOnly && this.castle >> turn * 2 & 3 && !this.attacked(c, turn)) {
          const may = this.castle >> turn * 2;
          if (may & 1 && !cells[c + 1] && !cells[c + 2] && !this.attacked(c + 1, turn)) out.push(move(c, c + 2));
          if (may & 2 && !cells[c - 1] && !cells[c - 2] && !cells[c - 3] && !this.attacked(c - 1, turn)) out.push(move(c, c - 2));
        }
      } else for (let i = v === BISHOP ? 4 : 0; i < (v === ROOK ? 4 : 8); i++) for (const t of RAYS[c][i]) {
        const o = cells[t] * s;
        if (o > 0) break;
        if (o < 0 || !capturesOnly) out.push(move(c, t));
        if (o < 0) break;
      }
    }
  }

  /** Can the other side take what stands here on `side`'s behalf? */
  private attacked(c: number, side: Side): boolean {
    const { cells } = this, e = side ? 1 : -1, f = c & 7, down = c - 8 * e;                    // e: the sign of the other side's pieces
    if (f > 0 && down - 1 >= 0 && down - 1 < 64 && cells[down - 1] === e * PAWN) return true;
    if (f < 7 && down + 1 >= 0 && down + 1 < 64 && cells[down + 1] === e * PAWN) return true;
    for (const t of REACH[0][c]) if (cells[t] === e * KNIGHT) return true;
    for (const t of REACH[1][c]) if (cells[t] === e * KING) return true;
    for (let i = 0; i < 8; i++) for (const t of RAYS[c][i]) {
      const v = cells[t] * e;
      if (!v) continue;
      if (v === QUEEN || v === (i < 4 ? ROOK : BISHOP)) return true;
      break;
    }
    return false;
  }
  checked(side: Side): boolean { return this.attacked(this.kings[side], side); }

  play(m: Move): void {
    const { cells, turn } = this, a = from(m), b = to(m), v = cells[a], k = Math.abs(v), s = turn ? -1 : 1;
    const jumped = k === PAWN && b === this.passant, where = jumped ? b - 8 * s : b, got = cells[where];
    this.was.push({ got, where, castle: this.castle, passant: this.passant, still: this.still, value: this.value, h1: this.h1, h2: this.h2 });
    this.past.push(m);
    this.rights();
    if (got) { this.put(where, got, -1); cells[where] = 0; }
    this.put(a, v, -1); cells[a] = 0;
    const now = promoted(m) ? promoted(m) * s : v;
    this.put(b, now); cells[b] = now;
    if (k === KING) {
      this.kings[turn] = b;
      if (Math.abs(b - a) === 2) { const r = b > a ? b + 1 : b - 2, t = (a + b) / 2, w = cells[r]; this.put(r, w, -1); cells[r] = 0; this.put(t, w); cells[t] = w; }
    }
    this.castle &= KEEP[a] & KEEP[b];
    this.passant = k === PAWN && Math.abs(b - a) === 16 && (this.beside(b, -s * PAWN)) ? (a + b) / 2 : 64;
    this.still = got || k === PAWN ? 0 : this.still + 1;
    this.turn = (1 - turn) as Side;
    this.rights();
    this.h1 ^= Z[(14 * 64 + 15) * 2] ^ 0x5bd1e995; this.h2 ^= 0x1b873593;
  }
  private beside(c: number, v: number): boolean { return ((c & 7) > 0 && this.cells[c - 1] === v) || ((c & 7) < 7 && this.cells[c + 1] === v); }

  undo(): void {
    const m = this.past.pop()!, w = this.was.pop()!, { cells } = this, a = from(m), b = to(m);
    this.turn = (1 - this.turn) as Side;
    const v = promoted(m) ? (this.turn ? -PAWN : PAWN) : cells[b];
    cells[b] = 0; cells[a] = v; if (w.got) cells[w.where] = w.got;
    if (Math.abs(v) === KING) {
      this.kings[this.turn] = a;
      if (Math.abs(b - a) === 2) { const r = b > a ? b + 1 : b - 2, t = (a + b) / 2; cells[r] = cells[t]; cells[t] = 0; }
    }
    this.castle = w.castle; this.passant = w.passant; this.still = w.still; this.value = w.value; this.h1 = w.h1; this.h2 = w.h2;
  }

  /** What the last move took, as it stood on the board (0: nothing). */
  get taken(): number { return this.was.length ? this.was[this.was.length - 1].got : 0; }

  private seen(): number { let n = 1; for (let i = this.was.length - 2, k = this.still; i >= 0 && k > 1; i -= 2, k -= 2) if (this.was[i].h1 === this.h1 && this.was[i].h2 === this.h2) n++; return n; }
  /** Too few pieces for a mate: bare kings, or one knight or bishop. */
  private bare(): boolean { let n = 0; for (const v of this.cells) { const k = Math.abs(v); if (k === PAWN || k === ROOK || k === QUEEN) return false; if (k === KNIGHT || k === BISHOP) n++; } return n < 2; }
  drawn(): boolean { return this.still >= 100 || (this.still > 3 && this.seen() > 1) || (this.still > 0 && this.bare()); }

  end(): End | null {
    if (!this.legal().length) return this.checked(this.turn) ? { winner: (1 - this.turn) as Side, why: '将杀' } : { winner: -1, why: '无子可动，逼和' };
    if (this.bare()) return { winner: -1, why: '双方都无法将杀，和棋' };
    if (this.still >= 100) return { winner: -1, why: '五十回合没有吃子，和棋' };
    if (this.seen() >= 3) return { winner: -1, why: '局面重复三次，和棋' };
    return null;
  }
}
