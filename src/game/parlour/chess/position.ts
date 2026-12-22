/** What the search and the table need to know about a game of two sides on a grid. Nothing here knows about the island. */
export type Side = 0 | 1;
/** from | to << 8 | the kind a pawn turns into << 16 */
export type Move = number;
export const from = (m: Move): number => m & 255;
export const to = (m: Move): number => m >> 8 & 255;
export const promoted = (m: Move): number => m >> 16;
export const move = (a: number, b: number, promo = 0): Move => a | b << 8 | promo << 16;

/** How a game ended: who won (-1: nobody) and the words for it. */
export interface End { winner: Side | -1; why: string }

export abstract class Position {
  /** pieces: side 0 above zero, side 1 below, the kind as the number; 0 is an empty cell */
  abstract readonly cells: Int8Array;
  turn: Side = 0;
  /** how much better side 0 stands, in hundredths of a pawn */
  value = 0;
  /** two halves of a number that stands for the position */
  h1 = 0; h2 = 0;
  readonly past: Move[] = [];
  /** the kind of the king, and what the kinds are worth, for looking at the best captures first */
  abstract readonly worth: readonly number[];

  /** a side without any move has lost, also when its king is safe (Chinese chess) */
  abstract readonly stuckLoses: boolean;

  abstract reset(): void;
  /** Moves by the rules of each piece, whether or not they leave the own king in danger. */
  abstract gen(out: Move[], capturesOnly?: boolean): void;
  abstract play(m: Move): void;
  abstract undo(): void;
  /** The king of this side is attacked. */
  abstract checked(side: Side): boolean;
  /** Has the game ended before the side to move moves? */
  abstract end(): End | null;
  /** The position came up before, or can no longer be won: a draw for the search. */
  abstract drawn(): boolean;

  /** All moves that are allowed. */
  legal(): Move[] {
    const all: Move[] = [], side = this.turn;
    this.gen(all);
    return all.filter((m) => { this.play(m); const ok = !this.checked(side); this.undo(); return ok; });
  }
}

/** Two random halves for every kind of piece on every cell. */
export function zobrist(n: number, seed: number): Int32Array {
  const out = new Int32Array(n * 2);
  let s = seed | 0;
  for (let i = 0; i < out.length; i++) { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; out[i] = t ^ t >>> 14; }
  return out;
}
