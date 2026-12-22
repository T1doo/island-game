import { Chess } from './chess';
import type { Move, Position } from './position';
import { LEVELS, Search } from './search';
import { Xiangqi } from './xiangqi';

/** A game as far as it has gone, for the other side to answer. `id` comes back with the move. */
export interface Ask { id: number; game: 'xiangqi' | 'chess'; moves: Move[]; level: number; ms?: number }

export const position = (game: Ask['game']): Position => (game === 'chess' ? new Chess() : new Xiangqi());

export function think(a: Ask): Move | null {
  const p = position(a.game), level = LEVELS[Math.min(LEVELS.length - 1, a.level)];
  for (const m of a.moves) p.play(m);
  return new Search(p).choose(a.ms ? { ...level, ms: Math.min(a.ms, level.ms) } : level);
}

/** Asks a worker; where there is none, the main thread answers after a shorter look. */
export class Thinker {
  private worker: Worker | null = null;
  private id = 0;
  private broken = false;
  private got: ((m: Move | null) => void) | null = null;
  private open: Ask | null = null;

  ask(game: Ask['game'], moves: Move[], level: number, done: (m: Move | null) => void): void {
    this.got = done;
    this.open = { id: ++this.id, game, moves: [...moves], level };
    if (!this.worker && !this.broken) {
      try {
        this.worker = new Worker(new URL('./think.worker.ts', import.meta.url), { type: 'module' });
        this.worker.onmessage = (e: MessageEvent<{ id: number; move: Move | null }>) => { if (e.data.id === this.id) this.answer(e.data.move); };
        this.worker.onerror = () => { this.broken = true; this.worker = null; if (this.open) this.alone(this.open); };
      } catch { this.broken = true; }
    }
    if (this.worker) this.worker.postMessage(this.open); else this.alone(this.open);
  }

  private answer(m: Move | null): void { const f = this.got; this.got = null; this.open = null; f?.(m); }
  private alone(a: Ask): void { setTimeout(() => { if (a.id === this.id && this.got) this.answer(think({ ...a, ms: 120 })); }, 30); }

  /** Forget the question: the game was left, or moves were taken back. */
  drop(): void { this.id++; this.got = null; this.open = null; }
  stop(): void { this.drop(); this.worker?.terminate(); this.worker = null; }
}
