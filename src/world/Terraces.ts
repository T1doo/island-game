import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import { makeDepthMaterial, makePropMaterial, type FoliageOpts } from '../render/materials';
import { StaticBatch } from '../render/StaticBatch';
import type { Dressing } from './Dressing';
import { Masonry, type P3, type Tone } from './Masonry';
import { TONES } from './Paving';
import type { World } from './World';

/** A square stone platform. `inner`: the building on it covers this much, `rail`: a stone balustrade, `quay`: it stands in the sea and has bollards. */
export interface Terrace { x: number; z: number; half: number; top: number; low: number; entry?: [number, number]; shift: number; inner: number; rail?: boolean; quay?: boolean }
/** The round plinth of a landing pad: its wall at radius `r`, inside the rim a deck of its own is laid. */
export interface Plinth { x: number; z: number; r: number; top: number; low: number }
/** One step of the flight that leads up to a terrace; (ex, ez) points down the flight. */
export interface Stair { x: number; z: number; hx: number; hz: number; top: number; low: number; ex: number; ez: number }

/** The two on the mountain have fixed places, so that the ground can be cut back for them before the world is built. */
export const HALFWAY = { x: -99, z: -117.5, half: 4.6, top: 76.78, low: 74.19 };
export const STONE_GAME = { x: -10.5, z: -315.7, half: 2.4, top: 87.02, low: 82 };

/** How far in the rim of a round plinth reaches; the deck inside it (`helipadDeck`) begins there. */
const PLINTH_IN = 5.1;
const COPING = 0.42, LIP = 0.08, THICK = 0.17, JOINT = 0.012;

/** Takes away the ground that would stand out of a terrace, with a slope up from its edge. Works on the loaded data. */
export function applyTerraces(assets: GameAssets): void {
  const { n, size } = assets.meta, half = size / 2, cell = size / (n - 1), h = assets.height;
  for (const t of [HALFWAY, STONE_GAME]) {
    const reach = t.half + 4;
    for (let j = Math.ceil((t.z - reach + half) / cell); j <= (t.z + reach + half) / cell; j++) for (let i = Math.ceil((t.x - reach + half) / cell); i <= (t.x + reach + half) / cell; i++) {
      const off = Math.hypot(Math.max(0, Math.abs(-half + i * cell - t.x) - t.half - cell * 0.6), Math.max(0, Math.abs(-half + j * cell - t.z) - t.half - cell * 0.6));
      h[j * n + i] = Math.min(h[j * n + i], t.top - 0.22 + off * 0.95);
    }
  }
}

/** Lays the terraces stone by stone: walls in courses, a coping with a lip, paving, steps between sloping side stones. */
export class TerraceMason {
  private seed = 4711;
  private m = new Masonry();
  private wet = false;
  constructor(private world: World) {}

  private rnd(a = 0, b = 1): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return a + (b - a) * ((this.seed >>> 0) / 4294967296); }
  private tone(f = 1, y = 9): Tone {
    const t = TONES[Math.floor(this.rnd() * TONES.length)], k = f * this.rnd(0.93, 1.07), c: Tone = [t[0] * k, t[1] * k, t[2] * k];
    if (this.wet) {                                     // the quay is of a warmer stone, green where the sea reaches it
      const g = 1 - THREE.MathUtils.smoothstep(y, 0.05, 0.55);
      c[0] = c[0] * 1.12 * (1 - g) + 0.34 * k * g; c[1] = c[1] * 1.02 * (1 - g) + 0.4 * k * g; c[2] = c[2] * 0.88 * (1 - g) + 0.27 * k * g;
    }
    return [Math.min(1, c[0]), Math.min(1, c[1]), Math.min(1, c[2])];
  }

  /** Cuts a length into pieces between lo and hi long. */
  private cut(from: number, to: number, lo: number, hi: number): number[] {
    const at = [from];
    while (to - at[at.length - 1] > hi) { const l = this.rnd(lo, hi), rest = to - at[at.length - 1] - l; at.push(rest < lo ? (at[at.length - 1] + to) / 2 : at[at.length - 1] + l); }
    at.push(to);
    return at;
  }

  private round(x: number, z: number, r: number, y: number, drop: number, tone: Tone, n = 10): void {
    this.m.slab(Array.from({ length: n }, (_, k): P3 => [x + Math.cos(k / n * Math.PI * 2) * r, y, z + Math.sin(k / n * Math.PI * 2) * r]), drop, tone, 0.02, 0.6);
  }

  terrace(t: Terrace): Masonry {
    const m = this.m = new Masonry(), w = this.world, H = t.half;
    this.wet = !!t.quay;
    for (const [ox, oz] of [[0, 1], [1, 0], [0, -1], [-1, 0]] as const) {
      const ux = oz, uz = -ox, P = (s: number, y: number, out: number): P3 => [t.x + ox * (H + out) + ux * s, y, t.z + oz * (H + out) + uz * s];
      const ground = (s: number) => { const p = P(s, 0, 0.12); return w.terrainAt(p[0], p[2]); };
      // the wall
      for (let y = t.top - THICK, k = 0; y > t.low - 1; k++) {
        const y0 = y - this.rnd(0.26, 0.4), joints = this.cut(-H, H, 0.5, 1.05);
        for (let i = 1; i < joints.length; i++) {
          const a = joints[i - 1], b = joints[i];
          if (Math.min(ground(a), ground(b)) > y + 0.05) continue;
          m.face(P(a, y0, 0), P(b, y0, 0), P(b, y, 0), P(a, y, 0), ox, oz, this.rnd(0.012, 0.04), this.tone(0.98, (y + y0) / 2));
        }
        y = y0;
      }
      // the coping: on two sides it runs through to the corners
      const end = ox ? H - COPING : H + LIP, c = this.cut(-end, end, 0.8, 1.25);
      for (let i = 1; i < c.length; i++) {
        const a = c[i - 1] + JOINT / 2, b = c[i] - JOINT / 2, y = t.top + this.rnd(0.002, 0.008);
        m.slab([P(a, y, LIP), P(b, y, LIP), P(b, y, -COPING), P(a, y, -COPING)], THICK, this.tone(1.06, t.top), 0.018, 0.5);
      }
      if (t.rail) this.balustrade(t, ox, oz, P);
    }
    // paving
    const I = H - COPING - JOINT, rows = this.cut(-I, I, 0.55, 0.85);
    for (let r = 1; r < rows.length; r++) {
      const c = this.cut(-I, I, 0.65, 1.3);
      for (let i = 1; i < c.length; i++) {
        const x0 = c[i - 1] + JOINT / 2, x1 = c[i] - JOINT / 2, z0 = rows[r - 1] + JOINT / 2, z1 = rows[r] - JOINT / 2, y = t.top - this.rnd(0, 0.006);
        if (Math.hypot(Math.max(Math.abs(x0), Math.abs(x1)), Math.max(Math.abs(z0), Math.abs(z1))) < t.inner) continue;
        m.slab([[t.x + x0, y, t.z + z0], [t.x + x1, y, t.z + z0], [t.x + x1, y, t.z + z1], [t.x + x0, y, t.z + z1]], 0.05, this.tone(1, t.top), 0.012, 0.35);
      }
    }
    if (t.quay) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const x = t.x + a * (H - 0.45), z = t.z + b * (H - 0.45);
      this.round(x, z, 0.21, t.top + 0.1, 0.1, this.tone(0.95)); this.round(x, z, 0.155, t.top + 0.46, 0.38, this.tone(1.05)); this.round(x, z, 0.2, t.top + 0.56, 0.11, this.tone(1.1));
    }
    return m;
  }

  /** A round wall in courses, with a rim of long curved stones that leaves the middle open. */
  plinth(t: Plinth): Masonry {
    const m = this.m = new Masonry(), w = this.world, TAU = Math.PI * 2, P = (a: number, y: number, r: number): P3 => [t.x + Math.sin(a) * r, y, t.z + Math.cos(a) * r];
    this.wet = false;
    const ground = (a: number) => w.terrainAt(t.x + Math.sin(a) * (t.r + 0.12), t.z + Math.cos(a) * (t.r + 0.12));
    for (let y = t.top - THICK; y > t.low - 0.6;) {
      const y0 = y - this.rnd(0.24, 0.34), shift = this.rnd(0, 1), joints = this.cut(0, TAU, 0.5 / t.r, 0.95 / t.r).map((a) => a + shift);
      for (let i = 1; i < joints.length; i++) {
        const a = joints[i - 1], b = joints[i], c = (a + b) / 2;
        if (Math.min(ground(a), ground(b)) > y + 0.05) continue;
        m.face(P(a, y0, t.r), P(b, y0, t.r), P(b, y, t.r), P(a, y, t.r), Math.sin(c), Math.cos(c), this.rnd(0.012, 0.04), this.tone(0.98, y));
      }
      y = y0;
    }
    const n = Math.round(TAU * t.r / 0.88), gap = JOINT / 2 / t.r;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + gap, b = (i + 1) / n * TAU - gap, c = (a + b) / 2, y = t.top + this.rnd(0.001, 0.006), out = t.r + LIP, inn = PLINTH_IN;
      m.slab([P(a, y, out), P(c, y, out), P(b, y, out), P(b, y, inn), P(c, y, inn), P(a, y, inn)], THICK, this.tone(1.06, t.top), 0.018, 0.5);
    }
    return m;
  }

  /** Posts with a bud on top, a panel and a handrail between them; open where the steps come up. */
  private balustrade(t: Terrace, ox: number, oz: number, P: (s: number, y: number, out: number) => P3): void {
    const m = this.m, w = this.world, H = t.half, IN = -0.17, E = H + IN, open = !!t.entry && t.entry[0] === ox && t.entry[1] === oz;
    const box = (a: number, b: number, y: number, half: number, drop: number, tone: Tone) => m.slab([P(a, y, IN + half), P(b, y, IN + half), P(b, y, IN - half), P(a, y, IN - half)], drop, tone, 0.014, 0.75);
    const mid = open ? t.shift * (ox ? -ox : oz) : 0;
    for (const [from, to] of open ? [[-E, mid - 1.45], [mid + 1.45, E]] : [[-E, E]]) {
      const n = Math.max(1, Math.round((to - from) / 1.45)), step = (to - from) / n;
      for (let i = 0; i <= n; i++) {
        const s = from + step * i;
        if (i < n) {
          const a = s + 0.09, b = s + step - 0.09, c = (a + b) / 2, tone = this.tone(1.02);
          box(a, b, t.top + 0.6, 0.05, 0.6, tone); box(c - 0.09, c + 0.09, t.top + 0.75, 0.045, 0.16, tone);
          box(a, b, t.top + 0.86, 0.075, 0.12, this.tone(1.08));
          m.quad(P(a, t.top + 0.74, IN - 0.075), P(b, t.top + 0.74, IN - 0.075), P(b, t.top + 0.74, IN + 0.075), P(a, t.top + 0.74, IN + 0.075), tone, 0.5);
        }
        if (s >= E - 0.01) continue;                     // the next side begins with this post
        const tone = this.tone(1.05), p = P(s, 0, IN);
        box(s - 0.1, s + 0.1, t.top + 0.98, 0.1, 0.98, tone); box(s - 0.125, s + 0.125, t.top + 1.05, 0.125, 0.08, this.tone(1.1));
        this.round(p[0], p[2], 0.07, t.top + 1.11, 0.07, tone, 8); this.round(p[0], p[2], 0.1, t.top + 1.2, 0.1, tone, 8); this.round(p[0], p[2], 0.055, t.top + 1.27, 0.08, tone, 8);
      }
      const a = P(from, 0, IN - 0.1), b = P(to, 0, IN + 0.1);
      w.addBlock({ minX: Math.min(a[0], b[0]), maxX: Math.max(a[0], b[0]), minZ: Math.min(a[2], b[2]), maxZ: Math.max(a[2], b[2]), y0: t.top - 0.1, y1: t.top + 0.9 });
    }
  }

  /** The flight of a terrace: every tread of two or three stones, a sloping stone on either side. */
  flight(steps: Stair[]): Masonry {
    const m = this.m = new Masonry(), first = steps[0], last = steps[steps.length - 1], { ex, ez } = first;
    this.wet = first.top < 2;
    const run = ex ? first.hx : first.hz, wide = ex ? first.hz : first.hx, ux = Math.abs(ez), uz = Math.abs(ex);
    for (const s of steps) {
      const c = this.cut(-wide, wide, 0.7, 1.4), y = s.top;
      for (let i = 1; i < c.length; i++) {
        const a = c[i - 1] + JOINT / 2, b = c[i] - JOINT / 2, Q = (u: number, d: number): P3 => [s.x + ux * u + ex * d, y, s.z + uz * u + ez * d];
        m.slab([Q(a, -run - 0.03), Q(b, -run - 0.03), Q(b, run + 0.015), Q(a, run + 0.015)], 0.36, this.tone(1.04, y), 0.018, 0.5);
      }
    }
    const len = Math.hypot(last.x - first.x, last.z - first.z) + run * 2, fall = steps.length > 1 ? (first.top - last.top) / (len - run * 2) : 0.7, deep = first.top - last.low;
    for (const side of [-1, 1]) {
      const at = this.cut(0, len + 0.1, 0.7, 1.2), Q = (o: number, d: number): P3 => [first.x + ux * side * (wide + o) + ex * (d - run), first.top + 0.2 - Math.max(0, d - run * 0.6) * fall, first.z + uz * side * (wide + o) + ez * (d - run)];
      for (let i = 1; i < at.length; i++) m.slab([Q(0.01, at[i - 1] + JOINT / 2), Q(0.27, at[i - 1] + JOINT / 2), Q(0.27, at[i] - JOINT / 2), Q(0.01, at[i] - JOINT / 2)], Math.min(deep, 1.6), this.tone(1.02, last.top), 0.018, 0.8);
    }
    return m;
  }

  build(terraces: Terrace[], plinths: Plinth[], flights: Stair[][], assets: GameAssets, dressing: Dressing): void {
    const tex = assets.tex, opts: FoliageOpts = { kind: 'tri-stone', windAmp: 0, barkTex: tex.stone_c, barkNormal: tex.stone_n, barkScale: 0.5, cutaway: false };
    const core = new Masonry(), one = new THREE.Matrix4(), near = [];
    for (const t of terraces) {
      const h = t.half - 0.02, y = t.top - 0.045;       // what the joints show, and all that is seen from afar
      core.slab([[t.x - h, y, t.z - h], [t.x + h, y, t.z - h], [t.x + h, y, t.z + h], [t.x - h, y, t.z + h]], t.top - t.low + 1, [0.56, 0.55, 0.51], 0.01, 0.8);
      near.push({ geometry: this.terrace(t).geometry(), matrix: one, far: 260, shade: 90 });
    }
    for (const t of plinths) {
      core.slab(Array.from({ length: 36 }, (_, k): P3 => [t.x + Math.sin(k / 18 * Math.PI) * (t.r - 0.03), t.top - 0.05, t.z + Math.cos(k / 18 * Math.PI) * (t.r - 0.03)]), t.top - t.low + 1, [0.56, 0.55, 0.51], 0.01, 0.8);
      near.push({ geometry: this.plinth(t).geometry(), matrix: one, far: 200, shade: 60 });
    }
    for (const f of flights) near.push({ geometry: this.flight(f).geometry(), matrix: one, far: 260, shade: 60 });
    const mat = makePropMaterial(opts), depth = makeDepthMaterial(opts);
    for (const [items, shadow] of [[near, true], [[{ geometry: core.geometry(), matrix: one, far: 1e6, shade: 60 }], true]] as const) {
      const b = new StaticBatch([...items], mat, false, ['position', 'normal', 'color']);
      b.customDepthMaterial = depth; b.castShadow = shadow; b.receiveShadow = true;
      dressing.batch(b);
    }
  }
}
