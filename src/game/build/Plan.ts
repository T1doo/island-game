import { H, ITEMS, KINDS, ITEM_KINDS, PITCH, RISE, ROOF_LOOKS, U, WALL_LOOKS, hangs, type ItemKind, type Kind } from './catalog';

/**
 * A piece of a house on the grid. `s` is the side of the cell it belongs to or the way it faces: 0 +z, 1 +x, 2 -z,
 * 3 -x. `y` is the floor it stands on; for a roof, the top of the walls that carry it.
 */
export interface Piece { k: Kind; i: number; j: number; s: number; y: number; l: number; open?: boolean; /** floors: rests on the ground, not on walls */ ground?: boolean }
export interface Item { k: ItemKind; x: number; y: number; z: number; a: number; l: number; on?: boolean; /** the pictures in a frame, by slot */ f?: (Shot | null)[] }
/** A picture in a frame: which print (src/game/home/Prints.ts), the point of it in the middle (0..1), and how much it is enlarged (1: as large as fills the frame). */
export interface Shot { p: string; u: number; v: number; s: number }
/** One model to draw: which, where, and which piece it belongs to. */
export interface Placed { name: string; x: number; y: number; z: number; yaw: number; tint: number; of: Piece | Item | null }

export const DIR: readonly (readonly [number, number])[] = [[0, 1], [1, 0], [0, -1], [-1, 0]];
export const mid = (i: number): number => (i + 0.5) * U;
export const cellOf = (x: number): number => Math.floor(x / U);
export const floorCell = (t: { x: number; z: number }): [number, number] => [cellOf(t.x), cellOf(t.z)];
export const round2 = (v: number): number => Math.round(v * 100) / 100;
const round3 = (v: number): number => Math.round(v * 1000) / 1000;
export const isWall = (k: Kind): boolean => k === 'wall' || k === 'window' || k === 'door';
export const isRoof = (k: Kind): boolean => k === 'slope' || k === 'gable' || k === 'hip';
const onEdge = (k: Kind): boolean => isWall(k) || k === 'rail';
const Y = (y: number): number => Math.round(y * 100);
const cellKey = (i: number, j: number, y: number): string => `${i},${j},${Y(y)}`;
/** The same key for an edge from whichever of its two cells it is named. */
export function edgeKey(i: number, j: number, s: number, y: number): string {
  if (s === 2) { j--; s = 0; } else if (s === 3) { i--; s = 1; }
  return `${i},${j},${s},${Y(y)}`;
}
const COS = [1, 0, -1, 0], SIN = [0, 1, 0, -1];

/** Height of a roof's under side over its base, at (dx, dz) from the middle of its cell. */
function roofAt(r: Piece, dx: number, dz: number): number {
  const c = COS[r.s], n = SIN[r.s], lx = dx * c - dz * n, lz = dx * n + dz * c, half = U / 2;
  return PITCH * (r.k === 'slope' ? half - lz : r.k === 'gable' ? half - Math.abs(lz) : Math.min(half - lz, half - lx));
}

/** A roof's outline over side d of its cell, from the local -x end to the +x end of that edge, in world heights. */
export function outline(r: Piece, d: number): [number, number, number] {
  const cx = DIR[d][0] * U / 2, cz = DIR[d][1] * U / 2, tx = COS[d] * U / 2, tz = -SIN[d] * U / 2;
  return [r.y + roofAt(r, cx - tx, cz - tz), r.y + roofAt(r, cx, cz), r.y + roofAt(r, cx + tx, cz + tz)];
}
const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.03;
export const isEave = (r: Piece, d: number): boolean => { const o = outline(r, d); return near(o[0], r.y) && near(o[1], r.y) && near(o[2], r.y); };

/** How far the back of something that hangs is from the middle of its wall, and how close to the ends, the foot and the head of a wall it may come. */
export const HUNG = 0.053;
const SIDE = 1.39, FOOT = 0.16, HEAD = 2.62, DOORWAY = 0.73;

/** The pieces and furniture of everything that has been built, and the rules by which they hold together. */
export class Plan {
  pieces: Piece[] = [];
  items: Item[] = [];
  readonly floors = new Map<string, Piece>();
  readonly edges = new Map<string, Piece>();
  readonly roofs = new Map<string, Piece[]>();       // by "i,j"
  readonly stairs = new Map<string, Piece>();
  readonly steps = new Map<string, Piece>();

  constructor(pieces: Piece[] = [], items: Item[] = []) { this.pieces = pieces; this.items = items; this.index(); }

  /** Call after changing `pieces`. */
  index(): void {
    for (const m of [this.floors, this.edges, this.roofs, this.stairs, this.steps]) m.clear();
    for (const p of this.pieces) {
      if (p.k === 'floor') this.floors.set(cellKey(p.i, p.j, p.y), p);
      else if (onEdge(p.k)) this.edges.set(edgeKey(p.i, p.j, p.s, p.y), p);
      else if (p.k === 'stairs') this.stairs.set(cellKey(p.i, p.j, p.y), p);
      else if (p.k === 'steps') this.steps.set(edgeKey(p.i, p.j, p.s, p.y), p);
      else { const k = `${p.i},${p.j}`, l = this.roofs.get(k); if (l) l.push(p); else this.roofs.set(k, [p]); }
    }
  }

  floor(i: number, j: number, y: number): Piece | undefined { return this.floors.get(cellKey(i, j, y)); }
  edge(i: number, j: number, s: number, y: number): Piece | undefined { return this.edges.get(edgeKey(i, j, s, y)); }
  wall(i: number, j: number, s: number, y: number): Piece | undefined { const e = this.edge(i, j, s, y); return e && isWall(e.k) ? e : undefined; }
  roof(i: number, j: number, y: number): Piece | undefined { return this.roofs.get(`${i},${j}`)?.find((r) => near(r.y, y)); }
  stair(i: number, j: number, y: number): Piece | undefined { return this.stairs.get(cellKey(i, j, y)); }

  /** Where on this wall something hangs: metres along it from its middle (to the right as one looks at that face), and up from the floor. */
  static onWall(p: Piece, t: { x: number; y: number; z: number; a: number }): [number, number] {
    const x = mid(p.i) + DIR[p.s][0] * U / 2, z = mid(p.j) + DIR[p.s][1] * U / 2;
    return [(t.x - x) * Math.cos(t.a) - (t.z - z) * Math.sin(t.a), t.y - p.y];
  }

  /** Is there room on this wall for a thing of this shape at `x`, `y` (see onWall)? Beside a doorway there is a little. */
  static carries(p: Piece, k: ItemKind, x: number, y: number): boolean {
    const w = ITEMS[k].wall;
    if (!w || (p.k !== 'wall' && p.k !== 'door')) return false;
    if (Math.abs(x) + w[0] > SIDE + 0.002 || y - w[1] < FOOT - 0.002 || y + w[2] > HEAD + 0.002) return false;
    return p.k === 'wall' || Math.abs(x) - w[0] > DOORWAY || y - w[1] > 2.26;
  }

  /** The wall that something hangs on. */
  wallOf(t: Item): Piece | undefined {
    const d = ((Math.round(t.a / (Math.PI / 2)) % 4) + 4) % 4, side = d % 2 === 1, at = side ? t.x : t.z, line = Math.round(at / U);
    const [i, j, s] = side ? [line - 1, cellOf(t.z), 1] : [cellOf(t.x), line - 1, 0];
    for (const p of this.pieces) {
      if ((p.k !== 'wall' && p.k !== 'door') || t.y < p.y || t.y > p.y + H || edgeKey(p.i, p.j, p.s, p.y) !== edgeKey(i, j, s, p.y)) continue;
      const [x, y] = Plan.onWall(p, t);
      if (Plan.carries(p, t.k, x, y)) return p;
    }
    return undefined;
  }

  /** Does this stand on a floor of the house, or hang on one of its walls? */
  housed(t: Item): boolean { return hangs(t.k) ? !!this.wallOf(t) : !!this.floor(cellOf(t.x), cellOf(t.z), t.y); }

  /** Can walls stand around this cell at height y: it has a floor there, or is the well of a stair that comes up from below. */
  storey(i: number, j: number, y: number): boolean { return !!this.floor(i, j, y) || !!this.stair(i, j, y - H); }

  /** Does this cell have a floor or a roof that starts at height y? */
  private cover(i: number, j: number, y: number): boolean { const f = this.floor(i, j, y); return (!!f && !f.ground) || !!this.roof(i, j, y); }

  // ------------------------------------------------------------------ what is allowed where
  /** Something under this cell carries a floor or roof at height y. */
  private carried(i: number, j: number, y: number): boolean {
    if (this.floor(i, j, y - H)) return true;
    for (let s = 0; s < 4; s++) if (this.wall(i, j, s, y - H)) return true;
    return false;
  }

  /** Would a floor or roof at height y hold here: carried from below, next to one that is, or on the ridge of a slope? */
  holds(p: Piece): boolean {
    if (p.k === 'floor' && p.ground) return true;
    if (this.carried(p.i, p.j, p.y)) return true;
    for (let s = 0; s < 4; s++) {
      const i = p.i + DIR[s][0], j = p.j + DIR[s][1];
      if (this.cover(i, j, p.y) && this.carried(i, j, p.y)) return true;
      if (isRoof(p.k)) {      // a second course of roof goes on where a slope ends high
        const r = this.roof(i, j, p.y - RISE);
        if (r && outline(r, (s + 2) % 4).every((h) => near(h, p.y))) return true;
        const beside = this.roof(i, j, p.y);
        if (beside && beside.k === p.k && !this.carried(i, j, p.y)) return this.lifted(beside);
      }
    }
    return false;
  }

  /** A roof that stands on the ridges of others. */
  private lifted(r: Piece): boolean {
    for (let s = 0; s < 4; s++) {
      const o = this.roof(r.i + DIR[s][0], r.j + DIR[s][1], r.y - RISE);
      if (o && outline(o, (s + 2) % 4).every((h) => near(h, r.y))) return true;
    }
    return false;
  }

  /** Storeys of one house, and of houses wall to wall, share their heights: otherwise walls and roofs of the two run through each other. */
  private uneven(p: Piece): boolean {
    const level = (r: Piece) => (isRoof(r.k) && this.lifted(r) ? r.y - RISE : r.y), y = level(p);
    return this.pieces.some((q) => {
      if ((q.k !== 'floor' && !isRoof(q.k)) || Math.abs(q.i - p.i) > 1 || Math.abs(q.j - p.j) > 1) return false;
      const d = Math.abs(level(q) - y) / H;
      return Math.abs(d - Math.round(d)) * H > 0.03;
    });
  }

  /** Steps that lead down over this cell from a floor at a height where they would meet one at `y`. */
  private stepsOver(i: number, j: number, y: number): boolean {
    for (const t of this.steps.values()) {
      const [a, b] = DIR[t.s];
      if (t.i + a === i && t.j + b === j && y < t.y + H - 0.05) return true;
      if (t.i + 2 * a === i && t.j + 2 * b === j && y < t.y - 0.5) return true;      // the last treads reach into the next cell
    }
    return false;
  }

  /** Why this piece cannot go here as far as the rest of the house is concerned; null when it can. */
  clash(p: Piece): string | null {
    if (p.k === 'floor') {
      if (this.floor(p.i, p.j, p.y)) return '这里已经有地板了';
      if (this.stair(p.i, p.j, p.y - H)) return '楼梯口上面要留空';
      if (this.roofs.get(`${p.i},${p.j}`)?.some((r) => p.y > r.y - H + 0.3 && p.y < r.y + RISE + 0.3)) return '这里已经有屋顶了';
      for (const f of this.pieces) if (f.k === 'floor' && f.i === p.i && f.j === p.j && Math.abs(f.y - p.y) < H - 0.05) return '和旁边的地板高度对不上';
      for (let s = 0; s < 4; s++) { const r = this.roof(p.i + DIR[s][0], p.j + DIR[s][1], p.y); if (r && !p.ground && isEave(r, (s + 2) % 4)) return '会撞到旁边的屋檐'; }
      if (this.stepsOver(p.i, p.j, p.y)) return '这里是台阶，要留空';
      if (!this.holds(p)) return '下面需要墙或地板撑着';
      return this.uneven(p) ? '和旁边的房子高度对不上，隔开一格再盖' : null;
    }
    if (onEdge(p.k)) {
      const n = DIR[p.s];
      if (!this.storey(p.i, p.j, p.y) && !this.storey(p.i + n[0], p.j + n[1], p.y)) return '要先铺地板';
      if (this.steps.get(edgeKey(p.i, p.j, p.s, p.y)) && p.k !== 'door') return '台阶上面只能装门';
      if (isWall(p.k)) for (const [i, j, d] of [[p.i, p.j, p.s], [p.i + n[0], p.j + n[1], (p.s + 2) % 4]]) { const r = this.roof(i, j, p.y); if (r && isEave(r, d)) return '会撞到旁边的屋檐'; }
      if (p.k === 'door' && (this.stair(p.i, p.j, p.y) || this.stair(p.i + n[0], p.j + n[1], p.y))) return '楼梯挡着，这里开不了门';
      const old = this.edge(p.i, p.j, p.s, p.y);
      return old && old.k === p.k && old.l === p.l ? '这里已经有了' : null;
    }
    if (p.k === 'steps') {
      const n = DIR[p.s], f = this.floor(p.i, p.j, p.y);
      if (!f || !f.ground) return '台阶要接在一楼的地板边上';
      if (this.floor(p.i + n[0], p.j + n[1], p.y)) return '台阶外面不能有地板';
      const e = this.edge(p.i, p.j, p.s, p.y);
      if (e && e.k !== 'door') return '这里有墙或栏杆挡着';
      if (this.steps.get(edgeKey(p.i, p.j, p.s, p.y))) return '这里已经有台阶了';
      for (const t of this.steps.values()) if (t.i + DIR[t.s][0] === p.i + n[0] && t.j + DIR[t.s][1] === p.j + n[1]) return '会和旁边的台阶撞在一起';
      return this.pieces.some((q) => q.k === 'floor' && q.y < p.y - 0.5 && q.i === p.i + 2 * n[0] && q.j === p.j + 2 * n[1]) ? '台阶前面有东西挡着' : null;
    }
    if (p.k === 'stairs') {
      if (!this.floor(p.i, p.j, p.y)) return '楼梯要放在地板上';
      if (this.stair(p.i, p.j, p.y)) return '这里已经有楼梯了';
      if (this.roof(p.i, p.j, p.y + H)) return '上面有屋顶，楼梯出不去';
      if (this.wall(p.i, p.j, (p.s + 2) % 4, p.y)) return '楼梯口对着墙了，按旋转换个方向';
      for (let s = 0; s < 4; s++) {
        if (this.edge(p.i, p.j, s, p.y)?.k === 'door') return '会挡住旁边的门';
        const r = this.roof(p.i + DIR[s][0], p.j + DIR[s][1], p.y + H);
        if (r && s === p.s) return '上面有屋顶，楼梯出不去';
        if (r && isEave(r, (s + 2) % 4)) return '会撞到旁边的屋檐';
      }
      return null;
    }
    // roofs
    if (this.floor(p.i, p.j, p.y)) return '这里已经是楼上的地板';
    if (this.stair(p.i, p.j, p.y - H)) return '楼梯口上面要留空';
    if (this.roofs.get(`${p.i},${p.j}`)?.some((r) => Math.abs(r.y - p.y) < H - 0.05)) return '这里已经有屋顶了';
    for (const f of this.pieces) if (f.k === 'floor' && f.i === p.i && f.j === p.j && f.y > p.y - H + 0.3 && f.y < p.y + RISE + 0.3) return '和楼板撞在一起了';
    for (let s = 0; s < 4; s++) {
      const i = p.i + DIR[s][0], j = p.j + DIR[s][1], o = this.roof(i, j, p.y), low = isEave(p, s), t = this.stair(i, j, p.y - H);
      if (t && (low || t.s === (s + 2) % 4)) return '楼梯口旁边要留空';
      if (low && (this.floor(i, j, p.y) || o || this.wall(p.i, p.j, s, p.y))) return '屋檐这边要空着，按旋转换个方向';
      if (o && isEave(o, (s + 2) % 4)) return '会撞到旁边的屋檐';
    }
    if (!this.holds(p)) return '下面需要墙或地板撑着';
    return this.uneven(p) ? '和旁边的房子高度对不上，隔开一格再盖' : null;
  }

  /** Pieces that nothing holds any longer. Takes them out of the plan and returns them. */
  prune(): Piece[] {
    const gone: Piece[] = [];
    for (;;) {
      const loose = this.pieces.filter((p) => {
        if (p.k === 'floor' || isRoof(p.k)) return !this.holds(p);
        if (onEdge(p.k)) return !this.storey(p.i, p.j, p.y) && !this.storey(p.i + DIR[p.s][0], p.j + DIR[p.s][1], p.y);
        return !this.floor(p.i, p.j, p.y);
      });
      if (!loose.length) return gone;
      gone.push(...loose);
      const out = new Set(loose);
      this.pieces = this.pieces.filter((p) => !out.has(p));
      this.index();
    }
  }

  // ------------------------------------------------------------------ what is drawn
  /** Every model of the house: the pieces themselves and what closes the joints between them. */
  derive(): Placed[] {
    const out: Placed[] = [], posts = new Map<string, { x: number; z: number; y: number }>(), stilts = new Map<string, { x: number; z: number; y: number }>();
    const put = (name: string, x: number, y: number, z: number, yaw: number, tint: number, of: Piece | null) => out.push({ name, x, y, z, yaw, tint, of });
    const corner = (map: typeof posts, a: number, b: number, y: number) => map.set(cellKey(a, b, y), { x: a * U, z: b * U, y });
    /** the two corners at the ends of side s of a cell, as grid points */
    const ends = (i: number, j: number, s: number): [number, number][] => (s === 0 ? [[i, j + 1], [i + 1, j + 1]] : s === 1 ? [[i + 1, j], [i + 1, j + 1]] : s === 2 ? [[i, j], [i + 1, j]] : [[i, j], [i, j + 1]]);
    const edgeAt = (i: number, j: number, s: number): [number, number] => [mid(i) + DIR[s][0] * U / 2, mid(j) + DIR[s][1] * U / 2];
    const beams = new Set<string>(), ridges = new Set<string>(), fills = new Set<string>(), newels = new Map<string, { a: number; b: number; y: number }>();

    for (const p of this.pieces) {
      const x = mid(p.i), z = mid(p.j), yaw = p.s * Math.PI / 2;
      if (p.k === 'floor') {
        put('bFloor', x, p.y, z, 0, 0xffffff, p);
        if (p.ground) for (const [a, b] of [[p.i, p.j], [p.i + 1, p.j], [p.i, p.j + 1], [p.i + 1, p.j + 1]]) corner(stilts, a, b, p.y);
      } else if (p.k === 'stairs') put('bStairs', x, p.y, z, yaw, 0xffffff, p);
      else if (p.k === 'steps') { const [ex, ez] = edgeAt(p.i, p.j, p.s); put('bSteps', ex, p.y, ez, yaw, 0xffffff, p); }
      else if (p.k === 'rail') {
        const [ex, ez] = edgeAt(p.i, p.j, p.s);
        put('bRail', ex, p.y, ez, yaw, 0xffffff, p);
        for (const [a, b] of ends(p.i, p.j, p.s)) newels.set(cellKey(a, b, p.y), { a, b, y: p.y });
      } else if (isWall(p.k)) {
        const look = WALL_LOOKS[p.l] ?? WALL_LOOKS[0], [ex, ez] = edgeAt(p.i, p.j, p.s);
        put(`${p.k === 'wall' ? 'bWall' : p.k === 'window' ? 'bWindow' : 'bDoorway'}_${look.f}`, ex, p.y, ez, yaw, look.c, p);
        for (const [a, b] of ends(p.i, p.j, p.s)) corner(posts, a, b, p.y);
      }
      // a floor or roof that is held up: a beam and posts wherever no wall is under its rim
      if ((p.k === 'floor' && !p.ground) || (isRoof(p.k) && !this.lifted(p))) for (let s = 0; s < 4; s++) {
        const y = p.y - H, key = edgeKey(p.i, p.j, s, y);
        if (this.cover(p.i + DIR[s][0], p.j + DIR[s][1], p.y) || this.wall(p.i, p.j, s, y) || beams.has(key)) continue;
        beams.add(key);
        const [ex, ez] = edgeAt(p.i, p.j, s);
        put('bBeam', ex, y, ez, s * Math.PI / 2, 0xffffff, p);
        for (const [a, b] of ends(p.i, p.j, s)) corner(posts, a, b, y);
      }
      if (isRoof(p.k)) this.dress(p, put, ridges, fills);
    }
    for (const [key, c] of posts) {
      put('bPost', c.x, c.y, c.z, 0, 0xffffff, null);
      const a = Math.round(c.x / U), b = Math.round(c.z / U);
      if (!stilts.has(key) && ![[a - 1, b - 1], [a, b - 1], [a - 1, b], [a, b]].some(([i, j]) => this.floor(i, j, c.y))) stilts.set(key, c);
    }
    for (const c of stilts.values()) put('bStilt', c.x, c.y, c.z, 0, 0xffffff, null);
    for (const [key, n] of newels) if (!posts.has(key)) put('bNewel', n.a * U, n.y, n.b * U, 0, 0xffffff, null);
    return out;
  }

  /** The verges, ridge caps and gables of one roof piece. */
  private dress(r: Piece, put: (name: string, x: number, y: number, z: number, yaw: number, tint: number, of: Piece | null) => void, ridges: Set<string>, fills: Set<string>): void {
    const look = ROOF_LOOKS[r.l] ?? ROOF_LOOKS[0], x = mid(r.i), z = mid(r.j), model = r.k === 'slope' ? 'bSlope' : r.k === 'gable' ? 'bGable' : 'bHip';
    put(`${model}_${look.f}`, x, r.y, z, r.s * Math.PI / 2, look.c, r);
    const up = this.lifted(r), verge: boolean[] = [false, false, false, false], high: number[] = [];
    for (let d = 0; d < 4; d++) {
      const o = outline(r, d), i = r.i + DIR[d][0], j = r.j + DIR[d][1], ex = x + DIR[d][0] * U / 2, ez = z + DIR[d][1] * U / 2;
      if (o.every((h) => near(h, r.y))) continue;                    // the eave
      const flat = near(o[0], o[2]) && near(o[0], o[1]);             // the high end of a slope
      const joined = [r.y, r.y + RISE, r.y - RISE].some((y) => { const n = this.roof(i, j, y); if (!n) return false; const q = outline(n, (d + 2) % 4); return near(q[0], o[2]) && near(q[1], o[1]) && near(q[2], o[0]); });
      const going = flat && !!this.roof(i, j, r.y + RISE);           // the roof goes on rising there
      const blocked = !!this.floor(i, j, r.y) || !!this.wall(r.i, r.j, d, r.y);
      if (flat && !going) {
        high.push(d);
        const key = edgeKey(r.i, r.j, d, r.y);
        if (!ridges.has(key)) { ridges.add(key); put(`bRidge_${look.f}`, ex, r.y, ez, d * Math.PI / 2, look.c, r); }
      }
      if (!flat && !joined && !blocked) {
        verge[d] = true;
        if (r.k === 'gable') put(`bVergeM_${look.f}`, ex, r.y, ez, d * Math.PI / 2, look.c, r);
        else if (r.k === 'slope') put(`${d === (r.s + 1) % 4 ? 'bVergeE' : 'bVergeW'}_${look.f}`, x, r.y, z, r.s * Math.PI / 2, look.c, r);
        else if (d === (r.s + 3) % 4) put(`bVergeW_${look.f}`, x, r.y, z, r.s * Math.PI / 2, look.c, r);
        else put(`bVergeE_${look.f}`, x, r.y, z, (r.s + 1) * Math.PI / 2, look.c, r);
      }
      // boards between the wall below and the roof
      const base = up ? r.y - RISE : r.y, w = this.wall(r.i, r.j, d, base - H);
      if (!w || blocked || going) continue;
      const wl = WALL_LOOKS[w.l] ?? WALL_LOOKS[0], out = w.i === r.i && w.j === r.j && w.s === d ? d : (d + 2) % 4;      // the good side of the boards goes with the wall's
      const flip = out !== d, shape = flat ? 'H' : near(o[0], o[2]) ? 'M' : (o[0] < o[2]) !== flip ? 'L' : 'R';
      const key = edgeKey(r.i, r.j, d, r.y);
      if (fills.has(key)) continue;
      fills.add(key);
      put(`bFill${shape}_${wl.f}`, ex, r.y, ez, out * Math.PI / 2, wl.c, r);
      if (up) put(`bFillH_${wl.f}`, ex, base, ez, out * Math.PI / 2, wl.c, r);
    }
    // the ridge runs out over a verge
    for (const d of high) for (const e of [(d + 1) % 4, (d + 3) % 4]) {
      const key = `end:${edgeKey(r.i, r.j, d, r.y)}:${e}`;
      if (!verge[e] || ridges.has(key)) continue;
      ridges.add(key);
      put(`bRidgeEnd_${look.f}`, x + (DIR[d][0] + DIR[e][0]) * U / 2, r.y + RISE, z + (DIR[d][1] + DIR[e][1]) * U / 2, (e - 1) * Math.PI / 2, look.c, r);
    }
  }

  // ------------------------------------------------------------------ saving
  toJSON(): unknown {
    const shots = this.items.flatMap((t, n) => (t.f ?? []).flatMap((s, slot) => (s ? [[n, slot, s.p, round3(s.u), round3(s.v), round3(s.s)]] : [])));
    return {
      v: 1,
      p: this.pieces.map((p) => [KINDS.indexOf(p.k), p.i, p.j, p.s, p.y, p.l, (p.open ? 1 : 0) + (p.ground ? 2 : 0)]),
      d: this.items.map((t) => [ITEM_KINDS.indexOf(t.k), round2(t.x), round2(t.y), round2(t.z), Math.round(t.a * 1000) / 1000, t.l, t.on === false ? 0 : 1]),
      // pictures in frames: which thing of the list above, which slot, the print and how it is cut. An older version of the game passes over this
      ...(shots.length ? { f: shots } : {}),
    };
  }

  /** Reads a save; null when the text is damaged. Nothing that was built is ever thrown out here, whatever the rules say by now. */
  static parse(text: string): Plan | null {
    try {
      const o = JSON.parse(text) as { v: number; p: number[][]; d: number[][]; f?: unknown } | null;
      if (!o || o.v !== 1 || !Array.isArray(o.p) || !Array.isArray(o.d)) return null;
      const ok = (a: number[]) => Array.isArray(a) && a.length >= 7 && a.every((n) => Number.isFinite(n) && Math.abs(n) < 1e4), whole = (n: number) => Number.isInteger(n);
      const pieces = o.p.filter((a) => ok(a) && KINDS[a[0]] && whole(a[1]) && whole(a[2])).map((a): Piece => ({ k: KINDS[a[0]], i: a[1], j: a[2], s: a[3] & 3, y: a[4], l: Math.abs(a[5] | 0), open: !!(a[6] & 1), ground: !!(a[6] & 2) }));
      const all = o.d.map((a): Item | null => (ok(a) && ITEM_KINDS[a[0]] ? { k: ITEM_KINDS[a[0]], x: a[1], y: a[2], z: a[3], a: a[4], l: Math.abs(a[5] | 0), on: a[6] !== 0 } : null));
      if (Array.isArray(o.f)) for (const q of o.f) {
        const [n, slot, p, u, v, s] = Array.isArray(q) ? q : [], t = all[n as number];
        if (!t || !Number.isInteger(slot) || slot < 0 || slot > 9 || typeof p !== 'string' || ![u, v, s].every((x) => Number.isFinite(x))) continue;
        t.f ??= [];
        while (t.f.length <= slot) t.f.push(null);
        t.f[slot] = { p, u, v, s: Math.max(1, s) };
      }
      return new Plan(pieces, all.filter((t): t is Item => !!t));
    } catch { return null; }
  }
}
