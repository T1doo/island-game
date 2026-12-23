import { H, U, hangs } from '../build/catalog';
import { DIR, cellOf, mid, type Item, type Piece, type Plan } from '../build/Plan';

/** A door of the house that one comes to from outside: the middle of its opening, and the way out. */
export interface Entry { p: Piece; x: number; y: number; z: number; nx: number; nz: number }
/** All that hangs together with one floor: rooms, porches and storeys. */
export interface House {
  floors: ReadonlySet<Piece>;
  items: Item[];
  minX: number; maxX: number; minZ: number; maxZ: number;
  /** the doors from outside; none when one can simply walk in (a pavilion) */
  entries: Entry[];
  /** floors on the ground that one gets to without opening a door */
  porch: ReadonlySet<Piece>;
}

/** The floor under somebody standing here. */
export const floorUnder = (plan: Plan, x: number, y: number, z: number): Piece | undefined =>
  [...plan.floors.values()].find((f) => f.i === cellOf(x) && f.j === cellOf(z) && Math.abs(f.y - y) < 0.7);

/** Where in the house a thing belongs: what hangs on a wall counts to the room it looks into. */
const roomOf = (plan: Plan, t: Item): Piece | undefined => {
  if (!hangs(t.k)) return plan.floor(cellOf(t.x), cellOf(t.z), t.y);
  const x = t.x + Math.sin(t.a) * 0.4, z = t.z + Math.cos(t.a) * 0.4;
  for (const f of plan.floors.values()) if (f.i === cellOf(x) && f.j === cellOf(z) && t.y > f.y && t.y < f.y + H) return f;
  return undefined;
};

/** The house that `start` is a floor of. */
export function houseOf(plan: Plan, start: Piece): House {
  const floors = new Set<Piece>([start]), todo = [start];
  const add = (f: Piece | undefined) => { if (f && !floors.has(f)) { floors.add(f); todo.push(f); } };
  while (todo.length) {
    const f = todo.pop()!, up = !!plan.stair(f.i, f.j, f.y);
    for (const [a, b] of DIR) {
      add(plan.floor(f.i + a, f.j + b, f.y));
      if (up) add(plan.floor(f.i + a, f.j + b, f.y + H));
      if (plan.stair(f.i + a, f.j + b, f.y - H)) add(plan.floor(f.i + a, f.j + b, f.y - H));
    }
  }
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const f of floors) { minX = Math.min(minX, f.i * U); maxX = Math.max(maxX, (f.i + 1) * U); minZ = Math.min(minZ, f.j * U); maxZ = Math.max(maxZ, (f.j + 1) * U); }
  // from the open air on to every floor that no wall, railing or door keeps one from
  const porch = new Set<Piece>(), ground = [...floors].filter((f) => f.ground), next: Piece[] = [];
  const free = (f: Piece, s: number) => !plan.edge(f.i, f.j, s, f.y);
  const enter = (f: Piece) => { if (!porch.has(f)) { porch.add(f); next.push(f); } };
  for (const f of ground) for (let s = 0; s < 4; s++) if (free(f, s) && !plan.floor(f.i + DIR[s][0], f.j + DIR[s][1], f.y)) enter(f);
  while (next.length) { const f = next.pop()!; for (let s = 0; s < 4; s++) { const o = plan.floor(f.i + DIR[s][0], f.j + DIR[s][1], f.y); if (o?.ground && free(f, s)) enter(o); } }
  const entries: Entry[] = [];
  for (const f of ground) if (!porch.has(f)) for (let s = 0; s < 4; s++) {
    const p = plan.edge(f.i, f.j, s, f.y), o = plan.floor(f.i + DIR[s][0], f.j + DIR[s][1], f.y);
    if (p?.k === 'door' && (!o || porch.has(o))) entries.push({ p, x: mid(f.i) + DIR[s][0] * U / 2, y: f.y, z: mid(f.j) + DIR[s][1] * U / 2, nx: DIR[s][0], nz: DIR[s][1] });
  }
  // the one with steps before it, or a porch, first
  const easy = (e: Entry) => +([...plan.steps.values()].some((t) => Math.abs(t.y - e.y) < 0.05 && Math.hypot(mid(t.i) + DIR[t.s][0] * U / 2 - e.x, mid(t.j) + DIR[t.s][1] * U / 2 - e.z) < 4.6));
  entries.sort((a, b) => easy(b) - easy(a));
  return { floors, porch, entries, minX, maxX, minZ, maxZ, items: plan.items.filter((t) => { const f = roomOf(plan, t); return !!f && floors.has(f); }) };
}

/** Is this place in the house or on its porch? */
export const inside = (plan: Plan, h: House, p: { x: number; y: number; z: number }): boolean => { const f = floorUnder(plan, p.x, p.y, p.z) ?? floorUnder(plan, p.x, p.y - 0.75, p.z); return !!f && h.floors.has(f); };      // (also on a table)
/** How far a place is from the outline of the house. */
export const away = (h: House, p: { x: number; z: number }): number => Math.hypot(Math.max(0, h.minX - p.x, p.x - h.maxX), Math.max(0, h.minZ - p.z, p.z - h.maxZ));
