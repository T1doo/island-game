import { ITEMS, type ItemId, type WearSlot } from './defs';

interface Save {
  v: 1;
  items: Partial<Record<ItemId, number>>;
  /** ids of opened chests */
  opened: string[];
  /** decorations currently worn */
  worn: ItemId[];
  /** pitons left in the rock: x, y, z, normal x, y, z per piton */
  pitons: number[];
}

const KEY = 'island.items.v1';
const EMPTY = (): Save => ({ v: 1, items: {}, opened: [], worn: [], pitons: [] });

/** What the player owns, wears and has done with it. Saved in the browser. */
export class Inventory {
  private data: Save = EMPTY();
  private listeners: (() => void)[] = [];
  /** Tool held in the hand: rope gun, pitons or nothing. Not saved. */
  hand: ItemId | null = null;
  /** Wear the jetpack without having found it (the "flight mode" switch in the menu). */
  freeFlight = false;

  constructor(private persist = true) {
    if (persist) try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Save> | null;
      if (raw && raw.v === 1) this.data = { ...EMPTY(), ...raw, items: { ...raw.items } };
    } catch { /* private mode or corrupt data: start empty */ }
    this.data.worn = this.data.worn.filter((id) => ITEMS[id]?.kind === 'wear' && this.has(id));
    this.gifts();
  }

  /** The parrot belongs to the player from the first day. Whoever opened its old chest gets what lies there now. */
  private gifts(): void {
    const d = this.data;
    if (d.items.parrot === undefined) { d.items.parrot = 1; d.worn.push('parrot'); }
    if (d.opened.includes('cliffs') && d.items.eyepatch === undefined) d.items.eyepatch = 1;
  }

  onChange(fn: () => void): void { this.listeners.push(fn); }

  private commit(): void {
    if (this.persist) try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* storage unavailable: progress lasts for this visit only */ }
    for (const fn of this.listeners) fn();
  }

  count(id: ItemId): number { return this.data.items[id] ?? 0; }
  has(id: ItemId): boolean { return this.count(id) > 0 || (id === 'jetpack' && this.freeFlight); }
  /** True once the item has been found, even when none is left (pitons). */
  known(id: ItemId): boolean { return this.data.items[id] !== undefined || (id === 'jetpack' && this.freeFlight); }

  add(id: ItemId, n = 1): void {
    this.data.items[id] = this.count(id) + n;
    this.commit();
  }

  /** Use one up. Returns false when there is none. */
  spend(id: ItemId): boolean {
    if (this.count(id) <= 0) return false;
    this.data.items[id] = this.count(id) - 1;
    this.commit();
    return true;
  }

  setHand(id: ItemId | null): void {
    if (id && !this.known(id)) return;
    this.hand = this.hand === id ? null : id;
    for (const fn of this.listeners) fn();
  }

  setFreeFlight(on: boolean): void { this.freeFlight = on; for (const fn of this.listeners) fn(); }

  // ---- chests
  isOpened(chest: string): boolean { return this.data.opened.includes(chest); }
  markOpened(chest: string): void { if (!this.isOpened(chest)) { this.data.opened.push(chest); this.commit(); } }
  get openedCount(): number { return this.data.opened.length; }

  // ---- decorations
  get worn(): readonly ItemId[] { return this.data.worn; }
  isWorn(id: ItemId): boolean { return this.data.worn.includes(id); }
  wornIn(slot: WearSlot): ItemId | null { return this.data.worn.find((id) => ITEMS[id].wear === slot) ?? null; }
  /** Put a decoration on (taking off whatever was in its place) or take it off. */
  wear(id: ItemId, on: boolean): void {
    const slot = ITEMS[id].wear;
    if (!slot || !this.has(id)) return;
    this.data.worn = this.data.worn.filter((w) => w !== id && ITEMS[w].wear !== slot);
    if (on) this.data.worn.push(id);
    this.commit();
  }

  // ---- pitons left in the rock
  get pitons(): readonly number[] { return this.data.pitons; }
  addPiton(x: number, y: number, z: number, nx: number, ny: number, nz: number): void {
    this.data.pitons.push(...[x, y, z, nx, ny, nz].map((v) => Math.round(v * 1000) / 1000));
    this.commit();
  }
  removePiton(index: number): void { this.data.pitons.splice(index * 6, 6); this.commit(); }

  /** Forget everything: chests close again and the bag is empty. The parrot stays. */
  reset(): void {
    this.data = EMPTY();
    this.gifts();
    this.hand = null;
    this.commit();
  }
}
