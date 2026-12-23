import * as THREE from 'three';
import type { PropPart } from '../../core/Assets';

/** Plants that are too tall to be cleared away under a house. */
const TALL = ['treeA', 'treeB', 'treeC', 'palm', 'palmB', 'saplingA', 'saplingB', 'banana', 'flameTree', 'goldTree', 'phoenixTree', 'violetTree', 'pinkTree', 'plumeria', 'bambooA', 'bambooB', 'treeFern', 'treeFernB', 'traveller'];
const SQUARE = 16;

/** Where leaves are: trunks are solid, but a crown is not, and a house must not be built up into one. */
export class Crowns {
  private leaves = new Map<string, { at: Float32Array; reach: number; low: number; high: number }>();
  private squares: Map<string, [string, number][]> | null = null;

  constructor(private plants: Record<string, number[]>, private props: Map<string, PropPart[]>) {}

  /** The corners of a model's leaves, from its far model (not the third one of the big trees, which has too few). */
  private points(name: string) {
    let l = this.leaves.get(name);
    if (!l) {
      const pts: number[] = [], v = new THREE.Vector3();
      let reach = 0, low = Infinity, high = -Infinity;
      for (const part of this.props.get(name) ?? []) if (/leaf|frond/.test(part.kind)) {
        const pos = (part.lods[1] ?? part.lods[0]).getAttribute('position'), step = Math.max(1, Math.floor(pos.count / 2500));
        for (let i = 0; i < pos.count; i += step) { v.fromBufferAttribute(pos, i); pts.push(v.x, v.y, v.z); reach = Math.max(reach, Math.hypot(v.x, v.z)); low = Math.min(low, v.y); high = Math.max(high, v.y); }
      }
      this.leaves.set(name, l = { at: Float32Array.from(pts), reach, low, high });
    }
    return l;
  }

  /** Do leaves reach into this box? */
  inside(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number): boolean {
    if (!this.squares) {
      this.squares = new Map();
      for (const name of TALL) { const l = this.plants[name] ?? []; for (let k = 0; k < l.length; k += 6) { const key = `${Math.floor(l[k] / SQUARE)},${Math.floor(l[k + 2] / SQUARE)}`, s = this.squares.get(key); if (s) s.push([name, k]); else this.squares.set(key, [[name, k]]); } }
    }
    for (let a = Math.floor(x0 / SQUARE) - 1; a <= Math.floor(x1 / SQUARE) + 1; a++) for (let b = Math.floor(z0 / SQUARE) - 1; b <= Math.floor(z1 / SQUARE) + 1; b++) for (const [name, k] of this.squares.get(`${a},${b}`) ?? []) {
      const l = this.plants[name], x = l[k], y = l[k + 1], z = l[k + 2], s = l[k + 4], h = s * l[k + 5], m = this.points(name), r = m.reach * s;
      if (x + r < x0 || x - r > x1 || z + r < z0 || z - r > z1 || y + m.low * h > y1 || y + m.high * h < y0) continue;
      const c = Math.cos(l[k + 3]), n = Math.sin(l[k + 3]);
      let hits = 0;
      for (let q = 0; q < m.at.length; q += 3) {
        const wy = y + m.at[q + 1] * h;
        if (wy < y0 || wy > y1) continue;
        const lx = m.at[q] * s, lz = m.at[q + 2] * s, wx = x + lx * c + lz * n, wz = z - lx * n + lz * c;
        if (wx > x0 && wx < x1 && wz > z0 && wz < z1 && ++hits > 2) return true;
      }
    }
    return false;
  }
}
