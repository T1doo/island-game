import * as THREE from 'three';
import { BALL, DEPTH, GH, GW, GZ, PX, netDepth } from './pitch';

/** One goal's net: back, roof and sides as a cloth that bulges where the ball strikes it and swings back. */
export class GoalNet {
  readonly mesh: THREE.Mesh;
  private rest: Float32Array;
  private pin: Float32Array;
  private at = new THREE.Vector3();
  private dir = new THREE.Vector3();
  private amp = 0;
  private speed = 0;
  private still = true;

  constructor(readonly side: number, material: THREE.Material, tile: number) {
    const pos: number[] = [], uv: number[] = [], pin: number[] = [], index: number[] = [];
    const s = side, half = GW / 2 + 0.03, step = 0.16;
    /** a sheet of the net from a grid of points; `hold` is 0 where it is tied to the frame, 1 where it hangs free */
    const sheet = (nu: number, nv: number, at: (u: number, v: number) => [number, number, number], lu: number, lv: number, hold: (u: number, v: number) => number) => {
      const base = pos.length / 3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, h = hold(u, v), p = at(u, v);
        p[1] -= h * 0.03;                                                   // hangs a little between its ties
        pos.push(...p); uv.push((u * lu) / tile, (v * lv) / tile); pin.push(h);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + nu + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
    };
    const edge = (u: number) => Math.min(1, Math.sin(Math.PI * u) * 1.6);
    const nu = Math.round((GW + 0.06) / step);
    // the profile from the crossbar back and down to the ground, along the bent stanchions
    const prof: [number, number][] = [[0, GH + 0.01], [0.3, GH - 0.03], [0.6, GH - 0.09], [0.85, 1.85], [DEPTH - 0.02, 1.5], [DEPTH, 1.12], [DEPTH, 0.76], [DEPTH, 0.4], [DEPTH + 0.02, 0.03]];
    const lens = [0]; for (let i = 1; i < prof.length; i++) lens.push(lens[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
    const total = lens[lens.length - 1];
    const on = (v: number): [number, number] => {
      const l = v * total; let i = 1; while (i < lens.length - 1 && lens[i] < l) i++;
      const k = (l - lens[i - 1]) / (lens[i] - lens[i - 1]);
      return [prof[i - 1][0] + (prof[i][0] - prof[i - 1][0]) * k, prof[i - 1][1] + (prof[i][1] - prof[i - 1][1]) * k];
    };
    sheet(nu, Math.round(total / step), (u, v) => { const [d, y] = on(v); return [s * (PX + d), y, GZ - half + u * half * 2]; }, half * 2, total, (u, v) => edge(u) * edge(v));
    for (const e of [-1, 1]) sheet(7, 14, (u, v) => { const y = 0.03 + v * (GH - 0.03); return [s * (PX + u * (y > 1.5 ? netDepth(y) : DEPTH)), y, GZ + e * half]; }, DEPTH, GH, (u, v) => edge(u) * edge(v) * 0.8);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    this.rest = new Float32Array(pos); this.pin = new Float32Array(pin);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.renderOrder = 2;
  }

  /** The ball ran into the net at `p`, moving along `v`. */
  hit(p: THREE.Vector3, v: THREE.Vector3): void {
    const s = v.length();
    if (s < 1) return;
    this.at.copy(p); this.dir.copy(v).divideScalar(s);
    this.speed = Math.max(this.speed, Math.min(9, s * 0.42)); this.still = false;
  }

  update(dt: number): void {
    if (this.still) return;
    for (let left = Math.min(dt, 0.1); left > 0; left -= 0.01) { this.speed += (-190 * this.amp - 7 * this.speed) * 0.01; this.amp += this.speed * 0.01; }
    if (Math.abs(this.amp) < 0.002 && Math.abs(this.speed) < 0.05) { this.amp = 0; this.speed = 0; this.still = true; }
    const attr = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute, a = attr.array as Float32Array, r = this.rest, wide = 0.42 + BALL;
    for (let i = 0; i < this.pin.length; i++) {
      const k = i * 3, dx = r[k] - this.at.x, dy = r[k + 1] - this.at.y, dz = r[k + 2] - this.at.z;
      const w = this.pin[i] * this.amp * Math.exp(-(dx * dx + dy * dy + dz * dz) / (wide * wide));
      a[k] = r[k] + this.dir.x * w; a[k + 1] = Math.max(0.03, r[k + 1] + this.dir.y * w); a[k + 2] = r[k + 2] + this.dir.z * w;
    }
    attr.needsUpdate = true;
  }
}
