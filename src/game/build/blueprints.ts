import { H, U, type ItemKind, type Kind } from './catalog';
import { DIR, HUNG, mid, round2, type Item, type Piece } from './Plan';

/** A whole house that goes up piece by piece. Cells count from the back left corner; the front is towards +z (side 0). */
export interface Blueprint { id: string; label: string; wall: number; roof: number; pieces: Piece[]; items: Item[]; w: number; d: number }

/** Small helper: collects pieces floor by floor. */
class Draft {
  pieces: Piece[] = [];
  items: Item[] = [];
  constructor(private wall: number, private roof: number) {}
  add(k: Kind, i: number, j: number, s = 0, level = 0, l = 0): this {
    this.pieces.push({ k, i, j, s, y: level * H, l, open: false, ground: k === 'floor' && level === 0 });
    return this;
  }
  floors(i0: number, i1: number, j0: number, j1: number, level = 0, skip?: (i: number, j: number) => boolean): this {
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!skip?.(i, j)) this.add('floor', i, j, 0, level);
    return this;
  }
  /** `spec`: one letter per edge, from the left as seen from outside: w wall, o window, d door, r railing, - nothing */
  side(s: number, from: [number, number], spec: string, level = 0): this {
    // walking to the right as seen from outside is the local +x direction
    const rx = DIR[(s + 1) % 4][0], rz = DIR[(s + 1) % 4][1];
    [...spec].forEach((c, n) => {
      const k = ({ w: 'wall', o: 'window', d: 'door', r: 'rail' } as Record<string, Kind>)[c];
      if (k) this.add(k, from[0] + rx * n, from[1] + rz * n, s, level, k === 'rail' ? 0 : this.wall);
    });
    return this;
  }
  roofs(k: Kind, cells: [number, number, number][], level = 1): this { for (const [i, j, s] of cells) this.add(k, i, j, s, level, this.roof); return this; }
  /** Furniture by metres from the back left corner. */
  put(k: ItemKind, x: number, z: number, turn: number, level = 0, l = 0): this { this.items.push({ k, x, y: level * H, z, a: turn * Math.PI / 2, l, on: true }); return this; }
  /** On the inner face of the wall at side `s` of a cell: `along` metres to the right of its middle, as one looks at it, and `up` from the floor. */
  hang(k: ItemKind, i: number, j: number, s: number, up: number, along = 0, level = 0, l = 0): this {
    const a = (s + 2) * Math.PI / 2, d = U / 2 - HUNG;
    this.items.push({ k, x: round2(mid(i) + DIR[s][0] * d + Math.cos(a) * along), y: round2(level * H + up), z: round2(mid(j) + DIR[s][1] * d - Math.sin(a) * along), a, l, on: true });
    return this;
  }
  done(id: string, label: string, w: number, d: number): Blueprint { return { id, label, wall: this.wall, roof: this.roof, pieces: this.pieces, items: this.items, w, d }; }
}

const cabin = new Draft(0, 0)
  .floors(0, 0, 0, 2)
  .side(2, [0, 0], 'o').side(3, [0, 0], 'wo').side(1, [0, 1], 'ow').side(0, [0, 1], 'd')
  .side(3, [0, 2], 'r').side(1, [0, 2], 'r').add('steps', 0, 2, 0)
  .roofs('gable', [[0, 0, 1], [0, 1, 1], [0, 2, 1]])
  .put('bed', 1.5, 1.2, 0, 0, 0).put('lamp', 2.68, 0.5, 2).put('rug', 1.5, 4.0, 0, 0, 1).put('shelf', 0.32, 4.2, 1).put('armchair', 0.75, 7.6, 1, 0, 1).put('plant', 2.6, 8.5, 0)
  .hang('photoLine', 0, 0, 3, 1.75).hang('frame', 0, 0, 1, 1.6).put('mailbox', 2.62, 6.6, 3)
  .done('cabin', '小木屋', 1, 3);

const cottage = new Draft(2, 1)
  .floors(0, 1, 0, 2)
  .side(2, [1, 0], 'wo').side(3, [0, 0], 'oo').side(1, [1, 1], 'ow').side(0, [0, 1], 'do')
  .side(3, [0, 2], 'r').side(1, [1, 2], 'r').side(0, [1, 2], 'r').add('steps', 0, 2, 0)
  .roofs('slope', [[0, 0, 3], [0, 1, 3], [0, 2, 3], [1, 0, 1], [1, 1, 1], [1, 2, 1]])
  .put('bed', 1.35, 1.25, 0, 0, 1).put('dresser', 4.55, 0.42, 0, 0, 0).put('rug', 3.1, 3.3, 0, 0, 0).put('kitchen', 5.55, 3.4, 3, 0, 1).put('table', 3.4, 4.5, 0)
  .put('chair', 2.95, 3.72, 0).put('chair', 3.85, 5.28, 2).put('lamp', 2.75, 0.5, 2).put('shelf', 0.32, 4.55, 1)
  .put('armchair', 4.0, 7.5, 0, 0, 0).put('armchair', 5.15, 7.5, 0, 0, 0).put('plant', 5.6, 6.5, 0)
  .hang('frameBig', 1, 0, 1, 1.6, 0, 0, 2).put('mailbox', 0.38, 6.5, 1, 0, 1)
  .done('cottage', '海边小屋', 2, 3);

const house = new Draft(1, 2)
  .floors(0, 1, 0, 3).add('stairs', 0, 1, 2)
  .side(2, [1, 0], 'oo').side(3, [0, 0], 'owo').side(1, [1, 2], 'wwo').side(0, [0, 2], 'do')
  .side(3, [0, 3], 'r').side(1, [1, 3], 'r').side(0, [1, 3], 'r').add('steps', 0, 3, 0)
  .floors(0, 1, 0, 3, 1, (i, j) => i === 0 && j === 1)
  .side(2, [1, 0], 'oo', 1).side(3, [0, 0], 'owo', 1).side(1, [1, 2], 'oww', 1).side(0, [0, 2], 'od', 1)
  .side(3, [0, 3], 'r', 1).side(1, [1, 3], 'r', 1).side(0, [0, 3], 'rr', 1)
  .add('rail', 0, 1, 1, 1).add('rail', 0, 1, 0, 1)
  .roofs('slope', [[0, 0, 3], [0, 1, 3], [0, 2, 3], [1, 0, 1], [1, 1, 1], [1, 2, 1]], 2)
  .put('kitchen', 4.5, 0.45, 0, 0, 2).put('table', 4.4, 2.6, 0).put('chair', 3.95, 1.82, 0).put('chair', 4.85, 3.38, 2).put('shelf', 5.68, 4.6, 3)
  .put('rug', 3.9, 6.9, 0, 0, 3).put('armchair', 5.2, 6.4, 3, 0, 3).put('armchair', 5.2, 7.9, 3, 0, 3).put('lamp', 5.55, 5.7, 2).put('plant', 0.45, 0.5, 0)
  .put('bed', 4.35, 1.25, 0, 1, 2).put('lamp', 5.6, 0.5, 2, 1).put('dresser', 5.55, 4.5, 3, 1, 2).put('rug', 4.3, 4.2, 0, 1, 2).put('shelf', 1.5, 0.35, 0, 1)
  .put('armchair', 1.2, 8.0, 1, 1, 4).put('plant', 2.6, 8.5, 0, 1).put('armchair', 1.4, 10.5, 0, 1, 0).put('plant', 5.5, 9.6, 0, 1).put('armchair', 4.6, 10.5, 0, 0, 3)
  .hang('frameBig', 1, 2, 1, 1.72, 0, 0, 1).hang('frameTall', 1, 0, 1, 1.55, -0.5, 1).hang('frameTall', 1, 0, 1, 1.55, 0.2, 1).put('mailbox', 0.4, 9.5, 1, 0, 1)
  .done('house', '两层木屋', 2, 4);

const pavilion = new Draft(0, 0)
  .floors(0, 1, 0, 1)
  .side(2, [1, 0], 'rr').side(3, [0, 0], 'rr').side(1, [1, 1], '-r').side(0, [0, 1], '-r').add('steps', 0, 1, 0).add('steps', 1, 1, 1)
  .roofs('hip', [[0, 0, 2], [1, 0, 1], [1, 1, 0], [0, 1, 3]])
  .put('rug', 3, 3, 0, 0, 0).put('table', 3, 3, 0).put('chair', 2.55, 2.22, 0).put('chair', 3.45, 2.22, 0).put('chair', 2.55, 3.78, 2).put('chair', 3.45, 3.78, 2)
  .put('lamp', 0.45, 0.6, 0).put('plant', 5.55, 0.45, 0)
  .done('pavilion', '凉亭', 2, 2);

export const BLUEPRINTS: Blueprint[] = [cabin, cottage, house, pavilion];

/**
 * The blueprint turned by quarter turns and moved so that its middle comes to the cells around (i, j), standing at
 * height y, in the finishes that were picked.
 */
export function lay(b: Blueprint, quarter: number, ci: number, cj: number, y: number, wall = b.wall, roof = b.roof): { pieces: Piece[]; items: Item[] } {
  const q = ((quarter % 4) + 4) % 4, c = [1, 0, -1, 0][q], n = [0, 1, 0, -1][q];
  const turn = (x: number, z: number): [number, number] => [x * c + z * n, -x * n + z * c];
  // where the turned plan starts, so that cells stay whole numbers
  const corners = [turn(0, 0), turn(b.w, 0), turn(0, b.d), turn(b.w, b.d)], i0 = Math.min(...corners.map((p) => p[0])), j0 = Math.min(...corners.map((p) => p[1]));
  const w = q % 2 ? b.d : b.w, d = q % 2 ? b.w : b.d, oi = ci - Math.floor(w / 2) - i0, oj = cj - Math.floor(d / 2) - j0;
  const isRoof = (k: Kind) => k === 'slope' || k === 'gable' || k === 'hip', isWall = (k: Kind) => k === 'wall' || k === 'window' || k === 'door';
  return {
    pieces: b.pieces.map((p) => {
      const [x, z] = turn(p.i + 0.5, p.j + 0.5);
      return { ...p, i: Math.round(x + oi - 0.5), j: Math.round(z + oj - 0.5), s: (p.s + q) % 4, y: Math.round((p.y + y) * 100) / 100, l: isRoof(p.k) ? roof : isWall(p.k) ? wall : p.l };
    }),
    items: b.items.map((t) => { const [x, z] = turn(t.x, t.z); return { ...t, x: x + oi * U, z: z + oj * U, y: t.y + y, a: t.a + q * Math.PI / 2 }; }),
  };
}
