import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../render/materials';
import type { Dressing } from './Dressing';
import { Batch } from './Route';

export type RGB = [number, number, number];
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const BAMBOO: RGB = [1.55, 1.42, 0.98], BAMBOO_D: RGB = [1.08, 0.92, 0.6], NODE: RGB = [0.66, 0.52, 0.32];
const ROPE: RGB = [0.5, 0.38, 0.2], IRON: RGB = [0.075, 0.075, 0.08];
const PLANK: RGB[] = [[1, 0.95, 0.86], [0.94, 0.88, 0.78], [0.86, 0.8, 0.7], [1, 0.98, 0.92], [0.78, 0.72, 0.62]];
export const DARK: RGB = [0.74, 0.68, 0.62];

/** The materials every timber structure shares, so ten scaffolds are still three shaders. */
export class TimberKit {
  readonly planks: THREE.Material; readonly plain: THREE.Material; readonly cloth: THREE.Material;
  readonly depth: Record<'planks' | 'plain', THREE.MeshDepthMaterial>;
  constructor(assets: GameAssets) {
    const t = assets.tex;
    const planks: FoliageOpts = { kind: 'tri-wood', windAmp: 0, barkTex: t.wood_c, barkNormal: t.wood_n, barkScale: 1.05 };
    const plain: FoliageOpts = { kind: 'solid', windAmp: 0 };
    this.planks = makePropMaterial(planks); this.plain = makePropMaterial(plain);
    this.cloth = makePropMaterial({ kind: 'frond', cloth: true, windAmp: 0.9 });
    this.depth = { planks: makeDepthMaterial(planks), plain: makeDepthMaterial(plain) };
  }
}

/**
 * Builds one stretch of rough carpentry into three meshes: boards, logs and bamboo poles with their nodes, everything
 * painted plainly (rope, iron, lashings) and cloth that moves in the wind. All coordinates are world coordinates.
 */
export class Timber {
  readonly planks = new Batch(); readonly plain = new Batch(); readonly cloth = new Batch();
  private n = 0;

  constructor(private seed = 1) {}

  /** Seeded noise in 0..1, a new value on every call. */
  rnd(): number { const s = Math.sin((this.seed * 12.9898 + this.n++ * 78.233)) * 43758.5453; return s - Math.floor(s); }

  /** A bamboo pole with a raised ring at every node, a little thinner at the top. */
  pole(a: THREE.Vector3, b: THREE.Vector3, r = 0.05, dark = false): void {
    const col = dark ? BAMBOO_D : BAMBOO, len = a.distanceTo(b);
    if (len < 0.05) return;
    const k = 0.88 + this.rnd() * 0.2, c: RGB = [col[0] * k, col[1] * k, col[2] * k];
    this.planks.pole(a, b, r, r * 0.88, 8, c);
    const d = b.clone().sub(a).divideScalar(len);
    this.planks.thin(() => {
      for (let s = 0.25 + this.rnd() * 0.2; s < len - 0.1; s += 0.42 + this.rnd() * 0.08) {
        const p = a.clone().addScaledVector(d, s), rr = r * (1.1 - 0.12 * s / len);
        this.planks.pole(p.clone().addScaledVector(d, -0.013), p.addScaledVector(d, 0.013), rr, rr, 8, NODE);
      }
    });
  }

  /** Rope wound round a joint, along `axis`. */
  lash(p: THREE.Vector3, axis: THREE.Vector3, r = 0.062, h = 0.11): void {
    const d = axis.clone().normalize().multiplyScalar(h / 2);
    this.plain.thin(() => {
      for (let i = 0; i < 3; i++) {
        const o = (i - 1) * 0.66;
        this.plain.pole(p.clone().addScaledVector(d, o - 0.3), p.clone().addScaledVector(d, o + 0.3), r, r, 7, i % 2 ? ROPE : [0.42, 0.31, 0.16]);
      }
    });
  }

  /** A sawn board from a to b with its own shade and a hair of unevenness. `up` is the way its face looks. */
  board(a: THREE.Vector3, b: THREE.Vector3, w: number, h: number, up = V(0, 1, 0), dark = false): void {
    const d = b.clone().sub(a), len = d.length();
    if (len < 0.02) return;
    d.divideScalar(len);
    const side = V().crossVectors(up, d).normalize(), top = V().crossVectors(d, side);
    const tone = dark ? DARK : PLANK[Math.floor(this.rnd() * PLANK.length)], k = 0.92 + this.rnd() * 0.12;
    const tilt = (this.rnd() - 0.5) * 0.03;
    side.addScaledVector(top, tilt).normalize(); top.crossVectors(d, side);
    this.planks.box(a.clone().add(b).multiplyScalar(0.5).addScaledVector(top, (this.rnd() - 0.5) * 0.008), side.multiplyScalar(w / 2), top.multiplyScalar(h / 2), d.multiplyScalar(len / 2), [tone[0] * k, tone[1] * k, tone[2] * k]);
  }

  /** A log or squared post, dark timber. */
  log(a: THREE.Vector3, b: THREE.Vector3, r = 0.07): void { this.planks.pole(a, b, r, r * 0.92, 8, DARK); }

  /** A rope that sags `sag` metres in the middle. Thin ones do not collide: they give way. */
  rope(a: THREE.Vector3, b: THREE.Vector3, sag = 0, r = 0.016, col: RGB = ROPE): void {
    const n = sag > 0.01 ? Math.max(4, Math.min(24, Math.round(a.distanceTo(b) / 0.5))) : 1;
    let p = a;
    const draw = () => {
      for (let i = 1; i <= n; i++) {
        const t = i / n, q = a.clone().lerp(b, t); q.y -= sag * 4 * t * (1 - t);
        this.plain.pole(p, q, r, r, 5, col);
        p = q;
      }
    };
    if (r < 0.02) this.plain.thin(draw); else draw();
  }

  iron(a: THREE.Vector3, b: THREE.Vector3, r = 0.014): void { this.plain.pole(a, b, r, r, 6, IRON); }

  /** Little flags on a sagging line. */
  bunting(a: THREE.Vector3, b: THREE.Vector3, sag: number, colors: RGB[]): void {
    this.rope(a, b, sag, 0.008);
    const n = Math.max(3, Math.round(a.distanceTo(b) / 0.5)), at = (t: number) => { const q = a.clone().lerp(b, t); q.y -= sag * 4 * t * (1 - t); return q; };
    for (let i = 0; i < n; i++) {
      const p = at((i + 0.14) / n), q = at((i + 0.86) / n);
      this.cloth.tri(p, q, p.clone().lerp(q, 0.5).add(V(0, -0.34, 0)), colors[i % colors.length], 0.9);
    }
  }

  /** A cloth panel between four corners (a tarpaulin): a grid, bellied by `sag` metres, stripes along u. */
  sheet(p00: THREE.Vector3, p10: THREE.Vector3, p01: THREE.Vector3, p11: THREE.Vector3, col: (u: number, v: number) => RGB, sag = 0.2, flutter = 0.25, nu = 8, nv = 6): void {
    const at = (u: number, v: number) => {
      const p = p00.clone().lerp(p10, u).lerp(p01.clone().lerp(p11, u), v);
      p.y -= sag * 16 * u * (1 - u) * v * (1 - v); return p;
    };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = at(i / nu, j / nv), b = at((i + 1) / nu, j / nv), c = at(i / nu, (j + 1) / nv), d = at((i + 1) / nu, (j + 1) / nv);
      const cc = col((i + 0.5) / nu, (j + 0.5) / nv), f = flutter * Math.sin(Math.PI * (i + 0.5) / nu);
      this.cloth.tri(a, b, d, cc, f); this.cloth.tri(a, d, c, cc, f);
    }
  }

  /** A timber ladder: two rails and round rungs from foot to head, standing `proud` metres above the head. */
  ladder(foot: THREE.Vector3, head: THREE.Vector3, side: THREE.Vector3, proud = 1.0, w = 0.27): void {
    const d = head.clone().sub(foot), len = d.length(); d.divideScalar(len);
    const lo = foot.clone().addScaledVector(d, -0.15), hi = head.clone().addScaledVector(d, proud);
    for (const s of [-w, w]) this.pole(lo.clone().addScaledVector(side, s), hi.clone().addScaledVector(side, s), 0.042);
    for (let s = 0.22; s < len + proud - 0.15; s += 0.3) {
      const c = foot.clone().addScaledVector(d, s);
      this.planks.pole(c.clone().addScaledVector(side, -w - 0.04), c.clone().addScaledVector(side, w + 0.04), 0.022, 0.022, 6, BAMBOO_D);
      for (const k of [-w, w]) this.plain.pole(c.clone().addScaledVector(side, k).addScaledVector(d, -0.03), c.clone().addScaledVector(side, k).addScaledVector(d, 0.03), 0.052, 0.052, 6, ROPE);
    }
  }

  /**
   * Hand the meshes to the scenery, which hides them beyond `far` metres (the thin things much sooner). Boards, posts and
   * rails collide as drawn unless `solid` is false (things fixed flat to the rock that a climber moves over).
   */
  finish(kit: TimberKit, dressing: Dressing, far = 420, solid = true): void {
    if (solid) dressing.solid('timber', this.plain.solids(this.planks.solids()));
    const add = (b: Batch, mat: THREE.Material, depth: THREE.Material | null, reach: number, wind = false) => {
      if (b.empty) return;
      const g = b.geometry(wind), mesh = new THREE.Mesh(g, mat), s = g.boundingSphere!;
      mesh.castShadow = !!depth; mesh.receiveShadow = true;
      if (depth) mesh.customDepthMaterial = depth;
      dressing.adopt(mesh, s.center.clone(), s.radius, reach);
    };
    add(this.planks, kit.planks, kit.depth.planks, far);
    add(this.plain, kit.plain, kit.depth.plain, far * 0.55);
    add(this.cloth, kit.cloth, null, far, true);
  }
}
