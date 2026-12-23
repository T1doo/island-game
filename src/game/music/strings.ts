import * as THREE from 'three';
import { polished } from '../held/materials';
import { mirroring } from '../held';

/** Where strings run, in the space of their instrument: +Y to the head, +X from the lowest string to the highest, z = 0 on the strings (tools/held/strings.py). */
export interface NeckPlan { nut: number; bridge: number; tail: [number, number]; gauge: number[]; wide: [number, number]; pegs: [number, number, number][]; back: number; depth: number; /** how far a finger pushes a string down */ sink?: number }

const SEG = 26, RIM = 5, RINGS = SEG + 4;
let material: THREE.MeshStandardMaterial | null = null;
const stuff = () => { if (!material) { material = polished('strings', { vertexColors: true, roughness: 0.32, metalness: 0.4 }); mirroring(material); } return material; };
const P = new THREE.Vector3(), D = new THREE.Vector3(), S = new THREE.Vector3(), U = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);

/** The strings of one instrument, drawn as thin tubes: they run over bridge and nut to their pegs, bend down where a finger holds them, and swing when plucked. */
export class Strings extends THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  readonly count: number;
  private swing: Float32Array;
  private stop: Float32Array;
  private dirty = true;
  private clock = 0;
  readonly scaleLength: number;

  constructor(readonly plan: NeckPlan, wound: number[]) {
    super(new THREE.BufferGeometry(), stuff());
    this.name = 'strings';
    const n = (this.count = plan.gauge.length), verts = n * RINGS * RIM, idx: number[] = [], color = new Float32Array(verts * 3), c = new THREE.Color();
    this.swing = new Float32Array(n); this.stop = new Float32Array(n); this.scaleLength = plan.nut - plan.bridge;
    for (let s = 0; s < n; s++) {
      c.set(wound.includes(s) ? 0xb9a27c : 0xe9e4d4);
      for (let v = 0; v < RINGS * RIM; v++) c.toArray(color, (s * RINGS * RIM + v) * 3);
      for (let r = 0; r < RINGS - 1; r++) for (let k = 0; k < RIM; k++) { const a = (s * RINGS + r) * RIM + k, b = (s * RINGS + r) * RIM + ((k + 1) % RIM); idx.push(a, b, b + RIM, a, b + RIM, a + RIM); }
    }
    const g = this.geometry;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    g.setIndex(idx);
    this.castShadow = false; this.receiveShadow = true;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (plan.nut + plan.bridge) / 2, 0), this.scaleLength);
    this.draw();
  }

  /** Where a string lies, across the neck, at a height along it. */
  x(string: number, y: number): number {
    const { nut, bridge, wide } = this.plan, t = (nut - y) / (nut - bridge);
    return (string - (this.count - 1) / 2) * (wide[0] + (wide[1] - wide[0]) * t);
  }
  /** How far up the neck a fret is (0: the nut). */
  fretY(fret: number): number { return this.plan.nut - this.scaleLength * (1 - 2 ** (-fret / 12)); }

  /** Plucked: it swings this wide (metres) and dies away. */
  pluck(string: number, wide: number): void { this.swing[string] = wide; this.dirty = true; }
  /** Held down at a fret, 0: open. */
  press(string: number, fret: number): void { if (this.stop[string] !== fret) { this.stop[string] = fret; this.dirty = true; } }
  rest(): void { this.swing.fill(0); this.stop.fill(0); this.dirty = true; }

  update(dt: number): void {
    this.clock += dt;
    let on = false;
    for (let s = 0; s < this.count; s++) if (this.swing[s] > 0) { this.swing[s] *= Math.exp(-dt * (2.2 + s * 0.35)); if (this.swing[s] < 0.0001) this.swing[s] = 0; on = true; }
    if (on || this.dirty) { this.draw(); this.dirty = false; }
  }

  private draw(): void {
    const { nut, bridge, tail, pegs, gauge } = this.plan, pos = this.geometry.getAttribute('position') as THREE.BufferAttribute, nor = this.geometry.getAttribute('normal') as THREE.BufferAttribute;
    for (let s = 0; s < this.count; s++) {
      const stop = this.stop[s] ? this.fretY(this.stop[s]) : nut, r = gauge[s];
      // it swings faster than the eye: what one sees is its two outer places by turns
      const side = this.swing[s] * Math.sin(this.clock * (170 + s * 23)), lift = this.swing[s] * 0.35 * Math.sin(this.clock * (131 + s * 17));
      for (let i = 0; i < RINGS; i++) {
        const at = (k: number, out: THREE.Vector3) => {
          if (k <= 0) return out.set(this.x(s, bridge), bridge + tail[0], tail[1]);
          if (k >= RINGS - 1) return out.fromArray(pegs[s]);
          if (k === RINGS - 2) return out.set(this.x(s, nut), nut + 0.0005, 0.0002);
          const u = (k - 1) / SEG;
          // two thirds of the rings on the part that sounds
          const y = this.stop[s] ? (u <= 0.8 ? bridge + (stop - bridge) * (u / 0.8) : stop + (nut - stop) * ((u - 0.8) / 0.2)) : bridge + (nut - bridge) * u;
          out.set(this.x(s, y), y, 0);
          if (this.stop[s]) out.z = -(this.plan.sink ?? 0.0012) * (y <= stop ? 1 - (stop - y) / (stop - bridge) : (nut - y) / Math.max(1e-4, nut - stop));
          if (y < stop) { const w = Math.sin(Math.PI * (y - bridge) / (stop - bridge)); out.x += side * w; out.z += lift * w; }
          return out;
        };
        at(i, P); at(Math.min(RINGS - 1, i + 1), D).sub(at(Math.max(0, i - 1), S)).normalize();
        S.crossVectors(D, Z).normalize(); U.crossVectors(S, D);
        for (let k = 0; k < RIM; k++) {
          const a = (k / RIM) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), v = (s * RINGS + i) * RIM + k;
          const nx = S.x * c + U.x * q, ny = S.y * c + U.y * q, nz = S.z * c + U.z * q;
          pos.setXYZ(v, P.x + nx * r, P.y + ny * r, P.z + nz * r); nor.setXYZ(v, nx, ny, nz);
        }
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
  }
}
