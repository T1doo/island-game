import * as THREE from 'three';
import type { World } from '../../world/World';

const CELL = 0.5, RADIUS = 0.3, STEP = 0.42;
/** How steep a flight of laid steps (a deck) may climb, rise over run. */
const STAIRS = 1.12;

/** Ground covered by something the player built. */
export interface Rect { minX: number; maxX: number; minZ: number; maxZ: number }

/** One search in progress. */
export interface Route { points: THREE.Vector3[]; done: boolean; failed: boolean }

interface Node { i: number; j: number; y: number; g: number; f: number; from: Node | null; closed: boolean }

/**
 * Finds ways for people on foot: A* over a half-metre grid that is only looked at where a search passes. It knows what
 * the player's own feet know (ground, decks, blocks, posts, slopes, water), so whatever is built on the island later is
 * walked round without being told about. Searches are spread over frames.
 */
export class Nav {
  private queue: { route: Route; to: THREE.Vector3; heap: Node[]; seen: Map<number, Node>; left: number; goalI: number; goalJ: number; welcome: boolean }[] = [];
  private p = new THREE.Vector3();
  private kept = new Map<string, THREE.Vector3[]>();

  private houses: Rect[] = [];

  constructor(private world: World) {}

  /** The player's houses changed: nobody walks through them, open doors or not. Whoever has a way or is waiting for one must ask again. */
  rebuilt(houses: Rect[]): void {
    this.houses = houses.map((r) => ({ ...r }));
    this.forget();
  }
  /** Something large was set up or cleared away: the ways that are remembered may lead through it. */
  forget(): void {
    this.kept.clear();
    this.queue.length = 0;
  }

  /** Is this inside a house of the player's (or within `more` of it)? */
  built(x: number, z: number, more = 0): boolean { return this.houses.some((r) => x > r.minX - more && x < r.maxX + more && z > r.minZ - more && z < r.maxZ + more); }

  /** Does the straight line from a to b touch one? */
  crosses(a: THREE.Vector3, b: THREE.Vector3): boolean {
    if (!this.houses.length) return false;
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5));
    for (let k = 0; k <= n; k++) if (this.built(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n, RADIUS)) return true;
    return false;
  }

  /** Height to stand at, or null where a person cannot (or should not) stand, coming from a place of height `y`. */
  stand(x: number, z: number, y: number, radius = RADIUS, run = 0): number | null {
    const w = this.world, reach = run * STAIRS;
    let g = w.groundAt(x, z, y + 0.05);
    if (reach > STEP) { const s = w.deckAt(x, z, y + 0.05); if (s > g && s - y < reach) g = s; }
    if (Math.abs(g - y) > STEP && !(Math.abs(g - y) < reach && Math.abs(w.deckAt(x, z, g + 0.05) - g) < 0.02)) return null;
    if (g < 0.35 && g < w.waterAt(x, z, 0) + 0.12) return null;
    if (g - w.terrainAt(x, z) < 0.05 && w.terrainSteepAt(x, z) < 0.76) return null;
    if (w.blocked(x, z, radius, g)) return null;
    this.p.set(x, g, z);
    w.resolveColliders(this.p, radius);
    if (Math.abs(this.p.x - x) + Math.abs(this.p.z - z) > 0.02) return null;
    return g;
  }

  /** Is the ground there just out of reach for one stride, as on a flight of steps? */
  private flight(x: number, z: number, y: number): boolean {
    const up = Math.abs(this.world.groundAt(x, z, y + 0.35) - y);
    return up > STEP && up < CELL * Math.SQRT2 * STAIRS;
  }

  /** The nearest free place to (x, z) at about the height `y`, for spots that turned out to be taken. `welcome`: in the player's house, too. */
  free(x: number, z: number, y: number, reach = 3, welcome = false): THREE.Vector3 | null {
    for (let r = 0; r <= reach; r += 0.25) {
      const n = r === 0 ? 1 : Math.ceil(r * 14);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, g = this.stand(px, pz, y);
        if (g !== null && (welcome || !this.built(px, pz, RADIUS))) return new THREE.Vector3(px, g, pz);
      }
    }
    return null;
  }

  /** Is the straight line from a to b free to walk? */
  private clear(a: THREE.Vector3, b: THREE.Vector3, welcome: boolean): boolean {
    const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / 0.25);
    let y = a.y;
    for (let k = 1; k <= n; k++) {
      const t = k / n, g = this.stand(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, y);
      if (g === null) return false;
      y = g;
    }
    if (!welcome && this.crosses(a, b)) return false;
    return Math.abs(y - b.y) < STEP;
  }

  /**
   * Ask for a way. The answer fills itself in over the next frames (see `update`). Ways between the same two places are remembered.
   * `welcome`: for a guest of the player's, who may walk into the house. Such a way is short, and never remembered: doors open and shut.
   */
  find(from: THREE.Vector3, to: THREE.Vector3, welcome = false): Route {
    const route: Route = { points: [], done: false, failed: false };
    const key = `${from.x.toFixed(1)},${from.y.toFixed(0)},${from.z.toFixed(1)}>${to.x.toFixed(1)},${to.y.toFixed(0)},${to.z.toFixed(1)}`, known = welcome ? undefined : this.kept.get(key);
    if (known) { route.points = known; route.done = true; return route; }
    const start: Node = { i: Math.round(from.x / CELL), j: Math.round(from.z / CELL), y: from.y, g: 0, f: 0, from: null, closed: false };
    const seen = new Map<number, Node>([[this.id(start.i, start.j, start.y), start]]);
    this.queue.push({ route, to: to.clone(), heap: [start], seen, left: welcome ? 9000 : 120000, welcome, goalI: Math.round(to.x / CELL), goalJ: Math.round(to.z / CELL) });
    route.points = [from.clone()];
    if (!welcome) (route as Route & { key?: string }).key = key;
    return route;
  }

  /** A place is known by its cell and its storey: rooms lie above one another. */
  private id(i: number, j: number, y: number): number { return ((i + 4096) * 8192 + (j + 4096)) * 256 + Math.max(0, Math.min(255, Math.floor(y / 2) + 20)); }

  /** Work on the oldest search for about `steps` places. */
  update(steps: number): void {
    const s = this.queue[0];
    if (!s) return;
    const { heap, seen } = s;
    while (steps-- > 0) {
      const n = this.pop(heap);
      if (!n || s.left-- <= 0) { s.route.failed = true; s.route.done = true; this.queue.shift(); return; }
      if (n.closed) { steps++; continue; }
      n.closed = true;
      if (Math.abs(n.i - s.goalI) <= 1 && Math.abs(n.j - s.goalJ) <= 1 && Math.abs(n.y - s.to.y) < 0.8) { this.finish(s.route, n, s.to, s.welcome); this.queue.shift(); return; }
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const i = n.i + di, j = n.j + dj, known = seen.get(this.id(i, j, n.y));
        if (known?.closed && Math.abs(known.y - n.y) < 1) continue;                  // most of them, without looking at the ground again
        let y = this.stand(i * CELL, j * CELL, n.y, RADIUS, di && dj ? CELL * Math.SQRT2 : CELL);
        if (y === null && this.flight(i * CELL, j * CELL, n.y)) {                     // up or down the stairs of a house: in two strides
          const half = this.stand((n.i + i) / 2 * CELL, (n.j + j) / 2 * CELL, n.y);
          if (half !== null) y = this.stand(i * CELL, j * CELL, half);
        }
        if (y === null || (!s.welcome && this.built(i * CELL, j * CELL, RADIUS) && !this.built(n.i * CELL, n.j * CELL, RADIUS))) continue;
        const id = this.id(i, j, y), old = seen.get(id);
        if (old?.closed) continue;
        const len = di && dj ? Math.SQRT2 : 1, g = n.g + len * CELL + Math.abs(y - n.y) * 1.2;
        if (old && old.g <= g) continue;
        const f = g + Math.hypot(i - s.goalI, j - s.goalJ) * CELL * 1.25;
        const node: Node = { i, j, y, g, f, from: n, closed: false };
        if (old) old.closed = true;               // the dearer entry stays in the heap and is skipped
        seen.set(id, node);
        this.push(heap, node);
      }
    }
  }

  /** Pull the string tight: leave out every corner that can be cut. */
  private finish(route: Route, end: Node, to: THREE.Vector3, welcome: boolean): void {
    const raw: THREE.Vector3[] = [to.clone()];
    for (let n: Node | null = end; n; n = n.from) raw.push(new THREE.Vector3(n.i * CELL, n.y, n.j * CELL));
    raw.reverse();
    raw[0] = route.points[0].clone();
    const out = [raw[0]];
    let at = 0;
    while (at < raw.length - 1) {
      let next = at + 1;
      for (let k = Math.min(raw.length - 1, at + 24); k > at + 1; k--) if (this.clear(raw[at], raw[k], welcome)) { next = k; break; }
      out.push(raw[next]); at = next;
    }
    route.points = out; route.done = true;
    if (!welcome) this.kept.set((route as Route & { key: string }).key, out);
  }

  private push(h: Node[], n: Node): void {
    let k = h.length;
    h.push(n);
    while (k > 0) { const p = (k - 1) >> 1; if (h[p].f <= n.f) break; h[k] = h[p]; k = p; }
    h[k] = n;
  }
  private pop(h: Node[]): Node | null {
    if (!h.length) return null;
    const top = h[0], n = h.pop()!;
    if (!h.length) return top;
    let k = 0;
    for (;;) {
      let c = k * 2 + 1;
      if (c >= h.length) break;
      if (c + 1 < h.length && h[c + 1].f < h[c].f) c++;
      if (h[c].f >= n.f) break;
      h[k] = h[c]; k = c;
    }
    h[k] = n;
    return top;
  }
}
