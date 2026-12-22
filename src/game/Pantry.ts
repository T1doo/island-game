import { fishName, isFish } from './play/fishes';

/** How a fish has been over the fire. `perfect`: golden on both sides. */
export type Cook = 'half' | 'done' | 'perfect' | 'burnt';
export interface Fish { id: string; cm: number; /** missing: as it came out of the water */ cook?: Cook }

const KEY = 'island.pantry.v1';
/** As many fish as go into the basket. */
export const ROOM = 20;
export const COOKED: Record<Cook, string> = { half: '半生的', done: '烤', perfect: '香烤', burnt: '烤焦的' };
/** The two flanks of it, as CookedFish.setCook has them. */
export const COOKED_LOOK: Record<Cook, [number, number]> = { half: [0.75, 0.3], done: [0.85, 0.65], perfect: [1.05, 1.0], burnt: [1.95, 1.7] };
/** 「香烤石斑鱼」, 「石斑鱼」 */
export const callIt = (f: Fish): string => (f.cook ? COOKED[f.cook] : '') + fishName(f.id);

/** All the food the player carries: fruit by number, and the fish in the basket one by one. Saved in the browser. */
export class Pantry {
  private fruit = { coconut: 0, banana: 0 };
  private list: Fish[] = [];
  private listeners: (() => void)[] = [];

  constructor(private persist = true) {
    if (!persist) return;
    try {
      const d = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { v?: number; coconut?: number; banana?: number; fish?: Fish[] } | null;
      if (d?.v !== 1) return;
      this.fruit = { coconut: Math.max(0, Number(d.coconut) || 0), banana: Math.max(0, Number(d.banana) || 0) };
      this.list = (d.fish ?? []).filter((f) => isFish(f.id) && f.cm > 0).slice(0, ROOM);
    } catch { /* private mode or corrupt data: start empty */ }
  }

  onChange(fn: () => void): void { this.listeners.push(fn); }
  private commit(): void {
    if (this.persist) try { localStorage.setItem(KEY, JSON.stringify({ v: 1, ...this.fruit, fish: this.list })); } catch { /* lasts for this visit only */ }
    for (const fn of this.listeners) fn();
  }

  get coconut(): number { return this.fruit.coconut; }
  set coconut(n: number) { this.fruit.coconut = n; this.commit(); }
  get banana(): number { return this.fruit.banana; }
  set banana(n: number) { this.fruit.banana = n; this.commit(); }

  // ---- the basket
  get fish(): readonly Fish[] { return this.list; }
  get full(): boolean { return this.list.length >= ROOM; }
  get raw(): Fish[] { return this.list.filter((f) => !f.cook); }
  get cooked(): Fish[] { return this.list.filter((f) => f.cook); }
  /** Returns false when the basket is full. */
  put(f: Fish): boolean {
    if (this.full) return false;
    this.list.push(f); this.commit();
    return true;
  }
  /** Take this very fish out. */
  take(f: Fish): boolean {
    const i = this.list.indexOf(f);
    if (i < 0) return false;
    this.list.splice(i, 1); this.commit();
    return true;
  }
  /** One of each kind, the biggest first: what one would pick from. */
  best(of: Fish[] = this.list): Fish[] {
    const by = new Map<string, Fish>();
    for (const f of of) { const k = `${f.id}:${f.cook ?? ''}`, b = by.get(k); if (!b || f.cm > b.cm) by.set(k, f); }
    return [...by.values()].sort((a, b) => b.cm - a.cm);
  }
}
