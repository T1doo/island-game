import type { World } from '../../world/World';
import { U, hangs } from './catalog';
import type { Ground } from './HouseView';
import { Plan, cellOf, round2, type Item, type Piece } from './Plan';

/** Where houses are kept, the copy from the last visit, and a text that could not be read (nobody's work is thrown away). */
const SAVE = 'island.build.v1', BACKUP = `${SAVE}.bak`, DAMAGED = `${SAVE}.bad`;

/** The houses in the browser's storage. Every call copes with storage that is full, switched off or damaged. */
export class HouseSave {
  /** what storage holds as far as this page knows */
  private last: string | null = null;
  private warned = false;
  /** something the player should hear about the save, or '' */
  news = '';

  constructor(private on: boolean, private notify: (text: string) => void) {}

  load(): Plan {
    if (!this.on) return new Plan();
    let text: string | null = null, copy: string | null = null;
    try { text = localStorage.getItem(SAVE); copy = localStorage.getItem(BACKUP); } catch { return new Plan(); }
    const plan = text === null ? null : Plan.parse(text);
    if (plan) {
      this.last = text;
      if (plan.pieces.length + plan.items.length && text !== copy) try { localStorage.setItem(BACKUP, text!); } catch { /* no room for a copy */ }
      return plan;
    }
    const older = copy === null ? null : Plan.parse(copy);
    if (text !== null) {
      try { localStorage.setItem(DAMAGED, text); } catch { /* no room */ }
      this.news = older ? '房子的存档坏了，已经换回上次进游戏时的样子' : '房子的存档坏了，读不出来';
    }
    return text !== null && older ? older : new Plan();
  }

  store(plan: Plan): void {
    if (!this.on) return;
    const text = JSON.stringify(plan);
    const put = () => { localStorage.setItem(SAVE, text); this.last = text; this.warned = false; };
    try { put(); } catch {
      // full: the copies go before the house itself does
      try { localStorage.removeItem(DAMAGED); localStorage.removeItem(BACKUP); put(); } catch {
        if (!this.warned) this.notify('浏览器的存储空间满了，这次盖的房子没能存下来');
        this.warned = true;
      }
    }
  }

  /** The game is open in another tab as well and something was built there: `then` gets those houses, so that this tab does not save over them. */
  follow(then: (plan: Plan) => void): void {
    if (!this.on) return;
    window.addEventListener('storage', (e: StorageEvent) => {
      if (e.key !== SAVE || e.newValue === null || e.newValue === this.last) return;
      const plan = Plan.parse(e.newValue);
      if (plan) { this.last = e.newValue; then(plan); }
    });
  }
}

/** The ground a saved house stands on, for the plants: an update of the game may have planted a tree there. Call before the vegetation is placed. */
export function keepSavedHouses(world: World): void {
  let text: string | null = null;
  try { text = localStorage.getItem(SAVE); } catch { return; }
  const cells = new Set((text && Plan.parse(text)?.pieces || []).filter((p) => p.k === 'floor').map((p) => `${p.i},${p.j}`));
  if (!cells.size) return;
  const e = 0.25;
  world.builtOver = (x, z) => cells.has(`${cellOf(x - e)},${cellOf(z - e)}`) || cells.has(`${cellOf(x + e)},${cellOf(z + e)}`) || cells.has(`${cellOf(x - e)},${cellOf(z + e)}`) || cells.has(`${cellOf(x + e)},${cellOf(z - e)}`);
}

/**
 * The island may have changed under a saved house: each house is lifted, or let down, as a whole until it stands on its
 * ground again. True when something moved.
 */
export function settle(plan: Plan, ground: Ground, legs: number): boolean {
  const columns = new Map<string, Piece[]>(), seen = new Set<string>();
  for (const p of plan.pieces) { const k = `${p.i},${p.j}`, l = columns.get(k); if (l) l.push(p); else columns.set(k, [p]); }
  const risen = new Set<Item>();
  let moved = false;
  for (const start of columns.keys()) {
    if (seen.has(start)) continue;
    const house: string[] = [start];
    seen.add(start);
    for (let n = 0; n < house.length; n++) {
      const [i, j] = house[n].split(',').map(Number);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = `${i + a},${j + b}`; if (columns.has(k) && !seen.has(k)) { seen.add(k); house.push(k); } }
    }
    const pieces = house.flatMap((k) => columns.get(k)!);
    let up = -Infinity, down = Infinity;      // how far it must rise to clear the ground, and how far it may stay above it
    for (const p of pieces) if (p.k === 'floor' && p.ground) { const [lo, hi] = ground.range(p.i, p.j); up = Math.max(up, hi + 0.05 - p.y); down = Math.min(down, lo + legs - p.y); }
    const by = round2(up > 0 ? up + 0.1 : down < -0.3 ? Math.max(down, up) : 0);
    if (!Number.isFinite(by) || !by) continue;
    const cells = new Set(house);
    for (const p of pieces) p.y = round2(p.y + by);
    // (what hangs on the outside of a wall belongs to the house as well)
    const in_ = (t: Item, d: number) => cells.has(`${Math.floor((t.x - Math.sin(t.a) * d) / U)},${Math.floor((t.z - Math.cos(t.a) * d) / U)}`);
    for (const t of plan.items) if (!risen.has(t) && (in_(t, 0) || (hangs(t.k) && in_(t, 0.2)))) { risen.add(t); t.y = round2(t.y + by); }
    moved = true;
  }
  if (moved) plan.index();
  return moved;
}
