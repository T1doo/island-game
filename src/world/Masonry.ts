import * as THREE from 'three';

export type P3 = [number, number, number];
export type Tone = [number, number, number];
/** A stone's colour with moss on it. */
export const greened = (t: Tone, m: number): Tone => [t[0] + (0.21 - t[0]) * m, t[1] + (0.3 - t[1]) * m, t[2] + (0.085 - t[2]) * m];

/**
 * Collects dressed stones into one geometry: slabs with worn edges, sloping kerbs, the faces of walls. Every stone is
 * only what can be seen of it (no underside), its sides darken towards the joints, and it carries no uv: the material
 * (`tri-stone`) is laid on in world space. Colours multiply the photograph, 1 = as it is.
 */
export class Masonry {
  private pos: number[] = []; private nrm: number[] = []; private col: number[] = []; private idx: number[] = [];
  get empty(): boolean { return this.idx.length === 0; }
  get tris(): number { return this.idx.length / 3; }

  private put(p: P3, nx: number, ny: number, nz: number, c: Tone, f: number): number {
    const l = Math.hypot(nx, ny, nz) || 1;
    this.pos.push(p[0], p[1], p[2]); this.nrm.push(nx / l, ny / l, nz / l); this.col.push(c[0] * f, c[1] * f, c[2] * f);
    return this.pos.length / 3 - 1;
  }

  /**
   * A stone seen from above. `rim`: its corners in order (either way round), `drop`: how far its sides go down,
   * `worn`: how far the edge is rounded off, `foot`: how dark the sides are at the bottom.
   */
  slab(rim: P3[], drop: number, tone: Tone, worn = 0.014, foot = 0.4): void {
    const n = rim.length, mid: P3 = [0, 0, 0];
    let area = 0;
    for (let i = 0; i < n; i++) { const a = rim[i], b = rim[(i + 1) % n]; area += a[0] * b[2] - b[0] * a[2]; mid[0] += a[0] / n; mid[1] += a[1] / n; mid[2] += a[2] / n; }
    const pts = area < 0 ? rim : rim.slice().reverse();      // so that the top faces up
    const inner: number[] = [], outer: number[] = [], low: number[] = [];
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
      const e = (q: P3, r: P3): [number, number] => { const x = r[0] - q[0], z = r[2] - q[2], l = Math.hypot(x, z) || 1; return [-z / l, x / l]; };
      let [n1x, n1z] = e(a, p), [n2x, n2z] = e(p, b);
      // outwards, whichever way that is
      if (n1x * (p[0] - mid[0]) + n1z * (p[2] - mid[2]) < 0) { n1x = -n1x; n1z = -n1z; }
      if (n2x * (p[0] - mid[0]) + n2z * (p[2] - mid[2]) < 0) { n2x = -n2x; n2z = -n2z; }
      let ox = n1x + n2x, oz = n1z + n2z; const l = Math.hypot(ox, oz) || 1; ox /= l; oz /= l;
      const k = Math.min(2, 1 / Math.max(0.4, ox * n1x + oz * n1z));
      const slope = (d: number) => ((mid[1] - p[1]) / (Math.hypot(mid[0] - p[0], mid[2] - p[2]) || 1)) * d;
      inner.push(this.put([p[0] - ox * worn * k, p[1] + slope(worn * k), p[2] - oz * worn * k], ox * 0.12, 1, oz * 0.12, tone, 1));
      outer.push(this.put([p[0], p[1] - worn * 0.85, p[2]], ox, 0.62, oz, tone, 0.86));
      low.push(this.put([p[0], p[1] - drop, p[2]], ox, 0.05, oz, tone, foot));
    }
    for (let i = 1; i < n - 1; i++) this.idx.push(inner[0], inner[i], inner[i + 1]);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.idx.push(inner[i], outer[i], outer[j], inner[i], outer[j], inner[j], outer[i], low[i], low[j], outer[i], low[j], outer[j]);
    }
  }

  /** A flagstone lying among others: its top and a worn rim going down into the joint. `rim` in either order, `moss`: how green it is at a point, 0..1. */
  flag(rim: P3[], tone: Tone, worn = 0.02, drop = 0.035, moss: (p: P3) => number = () => 0): void {
    const n = rim.length, mid: P3 = [0, 0, 0];
    let area = 0;
    for (let i = 0; i < n; i++) { const a = rim[i], b = rim[(i + 1) % n]; area += a[0] * b[2] - b[0] * a[2]; mid[0] += a[0] / n; mid[1] += a[1] / n; mid[2] += a[2] / n; }
    const pts = area < 0 ? rim : rim.slice().reverse(), top: number[] = [], low: number[] = [];
    for (const p of pts) {
      const x = p[0] - mid[0], z = p[2] - mid[2], l = Math.hypot(x, z) || 1, k = Math.min(worn / l, 0.4);
      const m = moss(p);
      top.push(this.put([p[0] - x * k, p[1] - (p[1] - mid[1]) * k, p[2] - z * k], x / l * 0.16, 1, z / l * 0.16, greened(tone, m), 1));
      low.push(this.put([p[0], p[1] - drop, p[2]], x / l, 0.75, z / l, greened(tone, 0.45 + 0.55 * m), 0.5));
    }
    for (let i = 1; i < n - 1; i++) this.idx.push(top[0], top[i], top[i + 1]);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.idx.push(top[i], low[i], low[j], top[i], low[j], top[j]); }
  }

  /** A stone in a wall: its four corners (from below left, against the clock, seen from outside) and the way out of the wall. It bulges by `proud`. */
  face(a: P3, b: P3, c: P3, d: P3, ox: number, oz: number, proud: number, tone: Tone): void {
    const q = [a, b, c, d], m: P3 = [(a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4, (a[2] + b[2] + c[2] + d[2]) / 4];
    const out: number[] = [], top: number[] = [];
    for (const p of q) {
      const rx = p[0] - m[0], ry = p[1] - m[1], rz = p[2] - m[2], l = Math.hypot(rx, ry, rz) || 1, k = Math.min(0.03 / l, 0.35);
      out.push(this.put(p, ox + rx / l * 0.9, ry / l * 0.9, oz + rz / l * 0.9, tone, 0.45));
      top.push(this.put([p[0] - rx * k + ox * proud, p[1] - ry * k, p[2] - rz * k + oz * proud], ox + rx / l * 0.25, ry / l * 0.25 + 0.03, oz + rz / l * 0.25, tone, 1));
    }
    this.idx.push(top[0], top[1], top[2], top[0], top[2], top[3]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.idx.push(out[i], out[j], top[j], out[i], top[j], top[i]); }
  }

  /** A plain four-cornered face (the bed under the slabs, the back of a wall), seen from the side its corners turn against the clock. */
  quad(a: P3, b: P3, c: P3, d: P3, tone: Tone, fa = 1, fc = fa): void {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const i = this.put(a, nx, ny, nz, tone, fa); this.put(b, nx, ny, nz, tone, fa); this.put(c, nx, ny, nz, tone, fc); this.put(d, nx, ny, nz, tone, fc);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }

  /** Takes over the stones of another. */
  absorb(m: Masonry): void {
    const base = this.pos.length / 3;
    for (const v of m.pos) this.pos.push(v);
    for (const v of m.nrm) this.nrm.push(v);
    for (const v of m.col) this.col.push(v);
    for (const i of m.idx) this.idx.push(base + i);
  }

  /** Every triangle, nine numbers each: what the masonry collides as. */
  solids(out: number[] = []): number[] {
    for (const i of this.idx) out.push(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
    return out;
  }
}
